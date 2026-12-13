/**
 * Little Sprout Auth, 2-Device Session Guard & Progress Sync
 * ----------------------------------------------------------
 * Supports TWO seamless modes controlled automatically by config.js:
 * 1. Supabase Trial Mode (when config.supabase.url + anonKey are set):
 *    - Passwordless 6-digit Email OTP login (stops casual password sharing)
 *    - Automatic 7-day Trial / Monthly Subscription verification
 *    - 2-device concurrent session limit via register_device_session / verify_device_session RPCs
 *    - Lightweight cloud reading progress sync (< 2 KB per request; zero media egress on Supabase)
 * 2. Pilot Code Fallback Mode (when Supabase keys are empty):
 *    - Works immediately with READ2026 so the live PWA and Bookshelf can be tested right away
 */
(() => {
  'use strict';

  const CONFIG = window.READER_CONFIG;
  let supabaseClient = null;
  let lastVerifyMs = 0;
  let pendingAuthRedirect =
    window.location.hash.includes('access_token=') ||
    window.location.search.includes('code=') ||
    window.location.search.includes('token_hash=');
  const VERIFY_COOLDOWN_MS = 180_000; // Check at most once every 3 min on resume to keep Supabase egress tiny

  function isSupabaseMode() {
    return Boolean(
      CONFIG &&
      CONFIG.supabase &&
      String(CONFIG.supabase.url || '').trim().startsWith('https://') &&
      String(CONFIG.supabase.anonKey || '').trim().length > 20
    );
  }

  function getClient() {
    if (!isSupabaseMode()) return null;
    if (supabaseClient) return supabaseClient;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      throw new Error('Supabase JS client library failed to load.');
    }
    supabaseClient = window.supabase.createClient(
      CONFIG.supabase.url.trim(),
      CONFIG.supabase.anonKey.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }
    );
    return supabaseClient;
  }

  function getOrCreateDeviceId() {
    const key = CONFIG.storageKeys.deviceId;
    try {
      let id = localStorage.getItem(key);
      if (id && id.length >= 12) return id;
      id =
        (window.crypto && typeof window.crypto.randomUUID === 'function'
          ? window.crypto.randomUUID()
          : 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem(key, id);
      return id;
    } catch {
      return 'dev-ephemeral-' + Date.now();
    }
  }

  function getDeviceLabel() {
    const ua = navigator.userAgent || '';
    if (/iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return 'iPad Safari';
    }
    if (/iPhone/i.test(ua)) return 'iPhone Safari';
    if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Android Phone' : 'Android Tablet';
    return 'Desktop Browser';
  }

  // -------------------------------------------------------------------------
  // Pilot Fallback Auth (READ2026)
  // -------------------------------------------------------------------------
  function isPilotAuthorized() {
    try {
      return localStorage.getItem(CONFIG.storageKeys.auth) === CONFIG.accessCode.trim().toUpperCase();
    } catch {
      return false;
    }
  }

  function verifyPilotCode(code) {
    const ok = String(code || '').trim().toUpperCase() === CONFIG.accessCode.trim().toUpperCase();
    if (ok) {
      try {
        localStorage.setItem(CONFIG.storageKeys.auth, CONFIG.accessCode.trim().toUpperCase());
      } catch {
        // Ignore
      }
    }
    return ok;
  }

  function clearPilotAuth() {
    try {
      localStorage.removeItem(CONFIG.storageKeys.auth);
    } catch {
      // Ignore
    }
  }

  // -------------------------------------------------------------------------
  // Supabase Email OTP & 2-Device Session Enforcement
  // -------------------------------------------------------------------------
  async function sendEmailOtp(email) {
    const sb = getClient();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const redirectUrl = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: redirectUrl,
      },
    });
    if (error) throw error;
    return { email: cleanEmail };
  }

  async function verifyEmailOtp(email, token) {
    const sb = getClient();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanToken = String(token || '').replace(/\s+/g, '');

    const { data, error } = await sb.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'email',
    });
    if (error) throw error;

    const sessionRes = await registerCurrentDevice();
    return {
      user: data.user,
      ...sessionRes,
    };
  }

  async function registerCurrentDevice() {
    const sb = getClient();
    const { data, error } = await sb.rpc('register_device_session', {
      p_device_id: getOrCreateDeviceId(),
      p_device_label: getDeviceLabel(),
    });
    if (error) throw error;
    lastVerifyMs = Date.now();
    return data || { ok: false, reason: 'unknown' };
  }

  async function checkSession({ force = false } = {}) {
    if (!isSupabaseMode()) {
      if (isPilotAuthorized()) {
        return {
          authorized: true,
          mode: 'pilot',
          planName: 'Pilot Access',
          subscriptionStatus: 'trial',
          activeDevices: 1,
          maxDevices: 2,
          email: '',
        };
      }
      return { authorized: false, mode: 'pilot', reason: 'unauthenticated' };
    }

    const sb = getClient();
    const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
    if (sessionErr || !sessionData || !sessionData.session) {
      return { authorized: false, mode: 'supabase', reason: 'unauthenticated' };
    }

    const email = sessionData.session.user?.email || '';

    // If returning from a Magic Link / Confirm Signup email redirect, register this device directly
    if (pendingAuthRedirect) {
      pendingAuthRedirect = false;
      const reg = await registerCurrentDevice();
      // Clean sensitive auth tokens out of browser URL bar
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch {
        // Ignore
      }
      if (reg && reg.ok) {
        return {
          authorized: true,
          mode: 'supabase',
          email,
          kickedOldest: Boolean(reg.kicked_oldest),
          planName: reg.plan_name || '7-Day Free Trial',
          subscriptionStatus: reg.subscription_status || 'trial',
          expiresAt: reg.expires_at || null,
          activeDevices: reg.active_devices || 1,
          maxDevices: reg.max_devices || 2,
        };
      }
      return {
        authorized: false,
        mode: 'supabase',
        reason: (reg && reg.reason) || 'subscription_expired',
        email,
      };
    }

    // Throttle background re-checks so Supabase API usage stays minimal
    if (!force && lastVerifyMs > 0 && Date.now() - lastVerifyMs < VERIFY_COOLDOWN_MS) {
      return { authorized: true, mode: 'supabase', throttled: true, email };
    }

    const { data, error } = await sb.rpc('verify_device_session', {
      p_device_id: getOrCreateDeviceId(),
    });

    if (error) {
      // If offline temporarily, let active Supabase session keep reading gracefully
      return { authorized: true, mode: 'supabase', offlineFallback: true, email };
    }

    lastVerifyMs = Date.now();

    if (data && data.valid) {
      return {
        authorized: true,
        mode: 'supabase',
        email,
        planName: data.plan_name || '7-Day Free Trial',
        subscriptionStatus: data.subscription_status || 'trial',
        expiresAt: data.expires_at || null,
        activeDevices: data.active_devices || 1,
        maxDevices: data.max_devices || 2,
      };
    }

    if (data && data.reason === 'device_limit_kicked') {
      await sb.auth.signOut().catch(() => {});
      return {
        authorized: false,
        mode: 'supabase',
        reason: 'device_limit_kicked',
        email,
      };
    }

    if (data && data.reason === 'subscription_expired') {
      return {
        authorized: false,
        mode: 'supabase',
        reason: 'subscription_expired',
        email,
        expiresAt: data.expires_at || null,
      };
    }

    // First-time device on an already logged-in session -> register it once
    const reg = await registerCurrentDevice();
    if (reg && reg.ok) {
      return {
        authorized: true,
        mode: 'supabase',
        email,
        kickedOldest: Boolean(reg.kicked_oldest),
        planName: reg.plan_name || '7-Day Free Trial',
        subscriptionStatus: reg.subscription_status || 'trial',
        expiresAt: reg.expires_at || null,
        activeDevices: reg.active_devices || 1,
        maxDevices: reg.max_devices || 2,
      };
    }

    return {
      authorized: false,
      mode: 'supabase',
      reason: (reg && reg.reason) || 'subscription_expired',
      email,
    };
  }

  async function signOut() {
    lastVerifyMs = 0;
    if (!isSupabaseMode()) {
      clearPilotAuth();
      return;
    }
    try {
      const sb = getClient();
      // Remove this device's slot cleanly before signing out so family keeps full 2 slots
      await sb.from('device_sessions').delete().eq('device_id', getOrCreateDeviceId());
      await sb.auth.signOut();
    } catch {
      // Ignore network issues on sign-out
    }
  }

  // -------------------------------------------------------------------------
  // Reading Progress Sync (Cloud on Supabase, LocalStorage on Pilot)
  // -------------------------------------------------------------------------
  function readLocalProgress() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.storageKeys.localProgress) || '{}');
    } catch {
      return {};
    }
  }

  function writeLocalProgress(map) {
    try {
      localStorage.setItem(CONFIG.storageKeys.localProgress, JSON.stringify(map));
    } catch {
      // Ignore
    }
  }

  async function loadAllProgress() {
    const localMap = readLocalProgress();
    if (!isSupabaseMode()) return localMap;

    try {
      const sb = getClient();
      const { data, error } = await sb
        .from('reading_progress')
        .select('book_id, last_page, completed');
      if (error || !Array.isArray(data)) return localMap;

      const merged = { ...localMap };
      data.forEach((row) => {
        merged[row.book_id] = {
          lastPage: row.last_page || 0,
          completed: Boolean(row.completed),
        };
      });
      writeLocalProgress(merged);
      return merged;
    } catch {
      return localMap;
    }
  }

  async function saveBookProgress(bookId, lastPage, completed = false) {
    if (!bookId) return;
    const localMap = readLocalProgress();
    const prev = localMap[bookId] || { lastPage: 0, completed: false };
    const next = {
      lastPage,
      completed: Boolean(prev.completed || completed),
    };
    localMap[bookId] = next;
    writeLocalProgress(localMap);

    if (!isSupabaseMode()) return;

    try {
      const sb = getClient();
      const { data: sess } = await sb.auth.getSession();
      const uid = sess?.session?.user?.id;
      if (!uid) return;
      await sb.from('reading_progress').upsert(
        {
          user_id: uid,
          book_id: bookId,
          last_page: next.lastPage,
          completed: next.completed,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,book_id' }
      );
    } catch {
      // Non-fatal; local cache preserved
    }
  }

  function onSignedIn(callback) {
    if (!isSupabaseMode() || typeof callback !== 'function') return;
    const sb = getClient();
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        callback(session);
      }
    });
  }

  window.READER_AUTH = Object.freeze({
    isSupabaseMode,
    verifyPilotCode,
    sendEmailOtp,
    verifyEmailOtp,
    checkSession,
    onSignedIn,
    signOut,
    loadAllProgress,
    saveBookProgress,
  });
})();
