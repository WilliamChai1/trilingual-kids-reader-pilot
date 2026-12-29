/**
 * TigaTales™ Auth, 2-Device Session Guard & Progress Sync
 * ----------------------------------------------------------
 * Supports TWO seamless modes controlled automatically by config.js:
 * 1. Supabase Trial Mode (when config.supabase.url + anonKey are set):
 *    - Passwordless Email Magic Link (implicit flow so Gmail -> Chrome/Safari always works)
 *      + optional 6–8 digit OTP verification
 *    - Automatic 7-day Trial / Monthly Subscription verification
 *    - 2-device concurrent session limit via register_device_session / verify_device_session RPCs
 *    - Lightweight cloud reading progress sync (< 2 KB per request; zero media egress on Supabase)
 * 2. Pilot Code Fallback Mode (when Supabase keys are empty):
 *    - Works immediately with READ2026
 */
(() => {
  'use strict';

  const CONFIG = window.READER_CONFIG;
  const REGISTERED_UID_KEY = 'tkr_registered_uid_v1';
  const VERIFY_COOLDOWN_MS = 180_000;

  let supabaseClient = null;
  let lastVerifyMs = 0;
  let inflightCheck = null;

  // Capture redirect params BEFORE Supabase SDK consumes/clears the URL hash
  const initialHashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const initialQueryParams = new URLSearchParams(window.location.search);

  let pendingAuthRedirect =
    initialHashParams.has('access_token') ||
    initialQueryParams.has('code') ||
    initialQueryParams.has('token_hash');

  const initialUrlError =
    initialHashParams.get('error_description') ||
    initialQueryParams.get('error_description') ||
    initialHashParams.get('error') ||
    initialQueryParams.get('error') ||
    '';

  function isSupabaseMode() {
    return Boolean(
      CONFIG &&
      CONFIG.supabase &&
      String(CONFIG.supabase.url || '').trim().startsWith('https://') &&
      String(CONFIG.supabase.anonKey || '').trim().length > 20
    );
  }

  function hasPendingRedirect() {
    return pendingAuthRedirect;
  }

  function consumeUrlError() {
    if (!initialUrlError) return '';
    try {
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch {
      // Ignore
    }
    return initialUrlError.replace(/\+/g, ' ');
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
          flowType: 'implicit',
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

  function getRegisteredUid() {
    try {
      return localStorage.getItem(REGISTERED_UID_KEY) || '';
    } catch {
      return '';
    }
  }

  function setRegisteredUid(uid) {
    try {
      if (uid) localStorage.setItem(REGISTERED_UID_KEY, uid);
      else localStorage.removeItem(REGISTERED_UID_KEY);
    } catch {
      // Ignore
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
  // Supabase Google OAuth, Email Link / OTP & 2-Device Session Enforcement
  // -------------------------------------------------------------------------
  async function signInWithGoogle() {
    const sb = getClient();
    const redirectUrl = window.location.origin + window.location.pathname;
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) throw error;
    return data;
  }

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

    const sessionRes = await registerCurrentDevice(data.user?.id || '');
    return {
      user: data.user,
      ...sessionRes,
    };
  }

  async function registerCurrentDevice(uid) {
    const sb = getClient();
    const { data, error } = await sb.rpc('register_device_session', {
      p_device_id: getOrCreateDeviceId(),
      p_device_label: getDeviceLabel(),
    });
    if (error) throw error;
    lastVerifyMs = Date.now();
    if (data && data.ok && uid) {
      setRegisteredUid(uid);
    }
    return data || { ok: false, reason: 'unknown' };
  }

  async function runCheckSession({ force = false } = {}) {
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

    // If arriving via an email link (#access_token=...), give Supabase SDK a moment if needed
    let { data: sessionData, error: sessionErr } = await sb.auth.getSession();
    if ((!sessionData || !sessionData.session) && pendingAuthRedirect) {
      await new Promise((r) => setTimeout(r, 450));
      const retry = await sb.auth.getSession();
      sessionData = retry.data;
      sessionErr = retry.error;
    }

    if (sessionErr || !sessionData || !sessionData.session) {
      return { authorized: false, mode: 'supabase', reason: 'unauthenticated' };
    }

    const user = sessionData.session.user;
    const uid = user?.id || '';
    const email = user?.email || '';

    // CRITICAL FIX:
    // If this is a fresh email-link redirect OR this device has never registered this user yet,
    // ALWAYS call register_device_session first (never treat a fresh login as kicked!).
    const isFirstRegistrationHere = pendingAuthRedirect || getRegisteredUid() !== uid;

    if (isFirstRegistrationHere) {
      pendingAuthRedirect = false;
      try {
        const reg = await registerCurrentDevice(uid);
        if (window.location.hash.includes('access_token=') || window.location.search.includes('code=')) {
          try {
            window.history.replaceState({}, document.title, window.location.pathname);
          } catch {
            // Ignore
          }
        }
        if (reg && reg.ok) {
          return {
            authorized: true,
            mode: 'supabase',
            email,
            kickedOldest: Boolean(reg.kicked_oldest),
            planName: reg.plan_name || '7-Day Free Trial',
            subscriptionStatus: reg.subscription_status || 'trial',
            createdAt: reg.created_at || user?.created_at || null,
            expiresAt: reg.expires_at || null,
            activeDevices: reg.active_devices || 1,
            maxDevices: reg.max_devices || 2,
            childName: reg.child_name || '',
            programmeType: reg.programme_type || 'app_only',
            appCreditBalanceRm: Number(reg.app_credit_balance_rm || 0),
            lastPaidPlanId: reg.last_paid_plan_id || '',
            lastPaidAmountRm: Number(reg.last_paid_amount_rm || 0),
            lastPaidDays: Number(reg.last_paid_days || 0),
          };
        }
        return {
          authorized: false,
          mode: 'supabase',
          reason: (reg && reg.reason) || 'subscription_expired',
          email,
          planName: (reg && reg.plan_name) || '7-Day Free Trial',
          createdAt: (reg && reg.created_at) || user?.created_at || null,
          expiresAt: (reg && reg.expires_at) || null,
          childName: (reg && reg.child_name) || '',
          programmeType: (reg && reg.programme_type) || 'app_only',
          appCreditBalanceRm: Number((reg && reg.app_credit_balance_rm) || 0),
          lastPaidPlanId: (reg && reg.last_paid_plan_id) || '',
          lastPaidAmountRm: Number((reg && reg.last_paid_amount_rm) || 0),
          lastPaidDays: Number((reg && reg.last_paid_days) || 0),
        };
      } catch (err) {
        console.error('Device registration RPC error:', err);
        return {
          authorized: true,
          mode: 'supabase',
          email,
          planName: '7-Day Free Trial',
          createdAt: user?.created_at || null,
          activeDevices: 1,
          maxDevices: 2,
          programmeType: 'app_only',
          appCreditBalanceRm: 0,
        };
      }
    }

    // Throttle background re-checks so Supabase API usage stays minimal
    if (!force && lastVerifyMs > 0 && Date.now() - lastVerifyMs < VERIFY_COOLDOWN_MS) {
      return { authorized: true, mode: 'supabase', throttled: true, email };
    }

    const { data, error } = await sb.rpc('verify_device_session', {
      p_device_id: getOrCreateDeviceId(),
    });

    if (error) {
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
        createdAt: data.created_at || user?.created_at || null,
        expiresAt: data.expires_at || null,
        activeDevices: data.active_devices || 1,
        maxDevices: data.max_devices || 2,
        childName: data.child_name || '',
        programmeType: data.programme_type || 'app_only',
        appCreditBalanceRm: Number(data.app_credit_balance_rm || 0),
        lastPaidPlanId: data.last_paid_plan_id || '',
        lastPaidAmountRm: Number(data.last_paid_amount_rm || 0),
        lastPaidDays: Number(data.last_paid_days || 0),
      };
    }

    if (data && data.reason === 'device_limit_kicked') {
      setRegisteredUid('');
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
        planName: data.plan_name || '7-Day Free Trial',
        createdAt: data.created_at || user?.created_at || null,
        expiresAt: data.expires_at || null,
        childName: data.child_name || '',
        programmeType: data.programme_type || 'app_only',
        appCreditBalanceRm: Number(data.app_credit_balance_rm || 0),
        lastPaidPlanId: data.last_paid_plan_id || '',
        lastPaidAmountRm: Number(data.last_paid_amount_rm || 0),
        lastPaidDays: Number(data.last_paid_days || 0),
      };
    }

    return { authorized: false, mode: 'supabase', reason: 'unauthenticated', email };
  }

  function checkSession(opts = {}) {
    if (inflightCheck) return inflightCheck;
    inflightCheck = runCheckSession(opts).finally(() => {
      inflightCheck = null;
    });
    return inflightCheck;
  }

  async function signOut() {
    lastVerifyMs = 0;
    pendingAuthRedirect = false;
    setRegisteredUid('');
    try {
      sessionStorage.removeItem('tkr_child_picked_session_v1');
    } catch {
      // Ignore
    }
    if (!isSupabaseMode()) {
      clearPilotAuth();
      return;
    }
    try {
      const sb = getClient();
      await sb.from('device_sessions').delete().eq('device_id', getOrCreateDeviceId());
      await sb.auth.signOut();
    } catch {
      // Ignore
    }
  }

  // -------------------------------------------------------------------------
  // Multi-Child Profiles (Per-Parent Sibling & Twin Switcher)
  // -------------------------------------------------------------------------
  const VALID_AGE_GROUPS = new Set(['3-4', '4-6', '7-9', '10-12']);
  const DEFAULT_AVATARS = ['🦁', '🐼', '🦊', '🐰', '🦉', '🐢', '🦋', '🦖'];
  const MAX_CHILDREN = 6;

  function activeChildStorageKey(uid) {
    const base = (CONFIG.storageKeys && CONFIG.storageKeys.activeChildId) || 'tkr_active_child_v1';
    return `${base}_${uid || 'pilot'}`;
  }

  function cachedChildrenStorageKey(uid) {
    const base = (CONFIG.storageKeys && CONFIG.storageKeys.localChildren) || 'tkr_local_children_v1';
    return `${base}_${uid || 'pilot'}`;
  }

  function getActiveChildId(uid) {
    try {
      return localStorage.getItem(activeChildStorageKey(uid)) || '';
    } catch {
      return '';
    }
  }

  function setActiveChildId(uid, childId) {
    try {
      const key = activeChildStorageKey(uid);
      if (childId) localStorage.setItem(key, String(childId));
      else localStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }

  function readCachedChildren(uid) {
    try {
      const raw = JSON.parse(localStorage.getItem(cachedChildrenStorageKey(uid)) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function writeCachedChildren(uid, list) {
    try {
      localStorage.setItem(cachedChildrenStorageKey(uid), JSON.stringify(Array.isArray(list) ? list : []));
    } catch {
      // Ignore
    }
  }

  function normalizeChildRow(row) {
    return {
      id: String(row.id || ''),
      child_name: String(row.child_name || row.childName || 'Reader 1').trim().slice(0, 60) || 'Reader 1',
      age_group: VALID_AGE_GROUPS.has(row.age_group || row.ageGroup) ? (row.age_group || row.ageGroup) : '4-6',
      avatar_emoji: String(row.avatar_emoji || row.avatarEmoji || '🦁'),
      is_default: Boolean(row.is_default ?? row.isDefault),
      created_at: row.created_at || new Date().toISOString(),
    };
  }

  async function loadChildProfiles() {
    if (!isSupabaseMode()) {
      let list = readCachedChildren('pilot').map(normalizeChildRow);
      if (!list.length) {
        list = [
          normalizeChildRow({
            id: 'pilot-child-1',
            child_name: 'Reader 1',
            age_group: '4-6',
            avatar_emoji: '🦁',
            is_default: true,
          }),
        ];
        writeCachedChildren('pilot', list);
      }
      return list;
    }

    let uid = 'supabase';
    try {
      const sb = getClient();
      const { data: sess } = await sb.auth.getSession();
      uid = sess?.session?.user?.id || '';
      if (!uid) return [];

      const { data, error } = await sb
        .from('child_profiles')
        .select('id, child_name, age_group, avatar_emoji, is_default, created_at')
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });

      if (error) {
        const cached = readCachedChildren(uid).map(normalizeChildRow);
        return cached;
      }

      let rows = Array.isArray(data) ? data.map(normalizeChildRow) : [];
      if (!rows.length) {
        const { data: inserted, error: insErr } = await sb
          .from('child_profiles')
          .insert({
            user_id: uid,
            child_name: 'Reader 1',
            age_group: '4-6',
            avatar_emoji: '🦁',
            is_default: true,
          })
          .select('id, child_name, age_group, avatar_emoji, is_default, created_at')
          .single();
        if (!insErr && inserted) {
          rows = [normalizeChildRow(inserted)];
        }
      }
      writeCachedChildren(uid, rows);
      return rows;
    } catch {
      return readCachedChildren(uid).map(normalizeChildRow);
    }
  }

  async function saveChildProfile({ id = null, childName = '', ageGroup = '4-6', avatarEmoji = '🦁' } = {}) {
    const cleanName = String(childName || '').trim().slice(0, 60);
    if (!cleanName) throw new Error('Please enter a child name.');
    const cleanAge = VALID_AGE_GROUPS.has(ageGroup) ? ageGroup : '4-6';
    const cleanEmoji = DEFAULT_AVATARS.includes(avatarEmoji) ? avatarEmoji : '🦁';

    if (!isSupabaseMode()) {
      const list = readCachedChildren('pilot').map(normalizeChildRow);
      if (id) {
        const idx = list.findIndex((c) => c.id === id);
        if (idx === -1) throw new Error('Child profile not found.');
        list[idx] = { ...list[idx], child_name: cleanName, age_group: cleanAge, avatar_emoji: cleanEmoji };
        writeCachedChildren('pilot', list);
        return list[idx];
      }
      if (list.length >= MAX_CHILDREN) {
        throw new Error('Maximum of 6 child profiles per family account.');
      }
      const created = normalizeChildRow({
        id: `pilot-child-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        child_name: cleanName,
        age_group: cleanAge,
        avatar_emoji: cleanEmoji,
        is_default: list.length === 0,
      });
      list.push(created);
      writeCachedChildren('pilot', list);
      return created;
    }

    const sb = getClient();
    const { data: sess } = await sb.auth.getSession();
    const uid = sess?.session?.user?.id;
    if (!uid) throw new Error('Please sign in first.');

    if (id) {
      const { data, error } = await sb
        .from('child_profiles')
        .update({
          child_name: cleanName,
          age_group: cleanAge,
          avatar_emoji: cleanEmoji,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('user_id', uid)
        .select('id, child_name, age_group, avatar_emoji, is_default, created_at')
        .single();
      if (error) throw error;
      const normalized = normalizeChildRow(data);
      const next = readCachedChildren(uid).map((c) => (c.id === normalized.id ? normalized : c));
      writeCachedChildren(uid, next);
      return normalized;
    }

    const existing = readCachedChildren(uid);
    if (existing.length >= MAX_CHILDREN) {
      throw new Error('Maximum of 6 child profiles per family account.');
    }
    const { data, error } = await sb
      .from('child_profiles')
      .insert({
        user_id: uid,
        child_name: cleanName,
        age_group: cleanAge,
        avatar_emoji: cleanEmoji,
        is_default: existing.length === 0,
      })
      .select('id, child_name, age_group, avatar_emoji, is_default, created_at')
      .single();
    if (error) throw error;
    const normalized = normalizeChildRow(data);
    writeCachedChildren(uid, [...existing, normalized]);
    return normalized;
  }

  async function deleteChildProfile(childId) {
    if (!childId) throw new Error('Child profile ID is required.');
    const clearChildProgressCache = () => {
      try {
        const prefix = (CONFIG.storageKeys && CONFIG.storageKeys.localChildProgressPrefix) || 'tkr_child_progress_v1_';
        localStorage.removeItem(`${prefix}${childId}`);
      } catch {
        // Ignore
      }
    };

    if (!isSupabaseMode()) {
      const list = readCachedChildren('pilot').map(normalizeChildRow);
      if (list.length <= 1) {
        throw new Error('Keep at least 1 child profile.');
      }
      const next = list.filter((c) => c.id !== childId);
      if (!next.some((c) => c.is_default) && next.length) next[0].is_default = true;
      writeCachedChildren('pilot', next);
      clearChildProgressCache();
      if (getActiveChildId('pilot') === childId) setActiveChildId('pilot', next[0].id);
      return true;
    }

    const sb = getClient();
    const { data: sess } = await sb.auth.getSession();
    const uid = sess?.session?.user?.id;
    if (!uid) throw new Error('Please sign in first.');

    const { error } = await sb
      .from('child_profiles')
      .delete()
      .eq('id', childId)
      .eq('user_id', uid);
    if (error) throw error;

    clearChildProgressCache();
    const next = readCachedChildren(uid).filter((c) => c.id !== childId);
    writeCachedChildren(uid, next);
    if (getActiveChildId(uid) === childId) {
      setActiveChildId(uid, next[0] ? next[0].id : '');
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Reading Progress Sync (Per-Child + Per-Language Completion Dates)
  // -------------------------------------------------------------------------
  function todayMytIsoDate() {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kuala_Lumpur',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function progressKeyForChild(childId) {
    if (!childId) return CONFIG.storageKeys.localProgress;
    const prefix = (CONFIG.storageKeys && CONFIG.storageKeys.localChildProgressPrefix) || 'tkr_child_progress_v1_';
    return `${prefix}${childId}`;
  }

  function readLocalProgress(childId = null) {
    try {
      const key = progressKeyForChild(childId);
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
      return {};
    } catch {
      return {};
    }
  }

  function writeLocalProgress(map, childId = null) {
    try {
      localStorage.setItem(progressKeyForChild(childId), JSON.stringify(map));
    } catch {
      // Ignore
    }
  }

  function mergeProgressRows(localMap, rows) {
    const merged = { ...localMap };
    rows.forEach((row) => {
      const localRow = localMap[row.book_id] || {};
      const mergedLangs = {
        ...(localRow.completedLangs || {}),
        ...(row.completed_langs && typeof row.completed_langs === 'object' ? row.completed_langs : {}),
      };
      merged[row.book_id] = {
        lastPage: Math.max(row.last_page || 0, localRow.lastPage || 0),
        completed: Boolean(row.completed || localRow.completed || Object.keys(mergedLangs).length > 0),
        completedLangs: mergedLangs,
      };
    });
    return merged;
  }

  async function loadAllProgress(childId = null) {
    const localMap = readLocalProgress(childId);
    if (!isSupabaseMode()) return localMap;

    try {
      const sb = getClient();

      if (childId) {
        const { data, error } = await sb
          .from('child_reading_progress')
          .select('book_id, last_page, completed, completed_langs')
          .eq('child_id', childId);

        if (!error && Array.isArray(data)) {
          const merged = mergeProgressRows(localMap, data);
          writeLocalProgress(merged, childId);
          return merged;
        }
      }

      // Legacy fallback if childId absent or child_reading_progress query fails
      let { data, error } = await sb
        .from('reading_progress')
        .select('book_id, last_page, completed, completed_langs');

      if (error) {
        const fallback = await sb
          .from('reading_progress')
          .select('book_id, last_page, completed');
        data = fallback.data;
        error = fallback.error;
      }

      if (error || !Array.isArray(data)) return localMap;

      const merged = mergeProgressRows(localMap, data);
      writeLocalProgress(merged, childId);
      return merged;
    } catch {
      return localMap;
    }
  }

  async function saveBookProgress(bookId, lastPage, completed = false, lang = 'en-GB', childId = null) {
    if (!bookId) return;
    const localMap = readLocalProgress(childId);
    const prev = localMap[bookId] || { lastPage: 0, completed: false, completedLangs: {} };
    const nextLangs = { ...(prev.completedLangs || {}) };

    if (completed && lang) {
      nextLangs[lang] = todayMytIsoDate();
    }

    const next = {
      lastPage,
      completed: Boolean(prev.completed || completed || Object.keys(nextLangs).length > 0),
      completedLangs: nextLangs,
    };
    localMap[bookId] = next;
    writeLocalProgress(localMap, childId);

    if (!isSupabaseMode()) return;

    try {
      const sb = getClient();
      const { data: sess } = await sb.auth.getSession();
      const uid = sess?.session?.user?.id;
      if (!uid) return;

      if (childId) {
        const childPayload = {
          child_id: childId,
          user_id: uid,
          book_id: bookId,
          last_page: next.lastPage,
          completed: next.completed,
          completed_langs: next.completedLangs,
          updated_at: new Date().toISOString(),
        };
        const { error: cErr } = await sb
          .from('child_reading_progress')
          .upsert(childPayload, { onConflict: 'child_id,book_id' });
        if (!cErr) return;
      }

      // Legacy fallback if childId omitted or table unavailable
      const payload = {
        user_id: uid,
        book_id: bookId,
        last_page: next.lastPage,
        completed: next.completed,
        completed_langs: next.completedLangs,
        updated_at: new Date().toISOString(),
      };

      const { error } = await sb
        .from('reading_progress')
        .upsert(payload, { onConflict: 'user_id,book_id' });

      if (error) {
        delete payload.completed_langs;
        await sb.from('reading_progress').upsert(payload, { onConflict: 'user_id,book_id' });
      }
    } catch {
      // Non-fatal
    }
  }

  // -------------------------------------------------------------------------
  // Post-Payment 24-Hour Approval Claim Tracking
  // -------------------------------------------------------------------------
  function readLocalClaim() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKeys.paymentClaim);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeLocalClaim(claim) {
    try {
      if (claim) localStorage.setItem(CONFIG.storageKeys.paymentClaim, JSON.stringify(claim));
      else localStorage.removeItem(CONFIG.storageKeys.paymentClaim);
    } catch {
      // Ignore
    }
  }

  async function loadPaymentClaim() {
    const localClaim = readLocalClaim();
    if (!isSupabaseMode()) return localClaim;
    try {
      const sb = getClient();
      const { data, error } = await sb
        .from('payment_claims')
        .select('id, plan_id, plan_label, original_amount_rm, voucher_code, discount_rm, final_amount_rm, status, submitted_at, approval_deadline_at')
        .eq('status', 'pending')
        .order('submitted_at', { ascending: false })
        .limit(1);
      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0];
        const normalized = {
          planId: row.plan_id,
          planLabel: row.plan_label,
          originalAmountRm: Number(row.original_amount_rm),
          voucherCode: row.voucher_code || '',
          discountRm: Number(row.discount_rm || 0),
          finalAmountRm: Number(row.final_amount_rm),
          status: row.status,
          submittedAt: row.submitted_at,
          approvalDeadlineAt: row.approval_deadline_at,
        };
        writeLocalClaim(normalized);
        return normalized;
      }
    } catch {
      // Table optional until upgrade_v2.sql is run
    }
    return localClaim;
  }

  async function submitPaymentClaim({
    planId,
    planLabel,
    originalAmountRm,
    voucherCode = '',
    discountRm = 0,
    creditAppliedRm = 0,
    revenueCategory = 'app',
    finalAmountRm,
    email = '',
  }) {
    const now = new Date();
    const deadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const claim = {
      planId,
      planLabel,
      originalAmountRm,
      voucherCode,
      discountRm,
      creditAppliedRm: Number(creditAppliedRm || 0),
      revenueCategory: revenueCategory || 'app',
      finalAmountRm,
      status: 'pending',
      submittedAt: now.toISOString(),
      approvalDeadlineAt: deadline.toISOString(),
    };
    writeLocalClaim(claim);

    if (isSupabaseMode()) {
      try {
        const sb = getClient();
        const { data: sess } = await sb.auth.getSession();
        const uid = sess?.session?.user?.id;
        const userEmail = email || sess?.session?.user?.email || '';
        if (uid) {
          const payload = {
            user_id: uid,
            email: userEmail,
            plan_id: planId,
            plan_label: planLabel,
            original_amount_rm: originalAmountRm,
            voucher_code: voucherCode || null,
            discount_rm: discountRm,
            credit_applied_rm: claim.creditAppliedRm,
            revenue_category: claim.revenueCategory,
            final_amount_rm: finalAmountRm,
            status: 'pending',
            submitted_at: claim.submittedAt,
            approval_deadline_at: claim.approvalDeadlineAt,
          };
          const { error } = await sb.from('payment_claims').insert(payload);
          if (error) {
            // Fallback if tuition_v4.sql columns haven't been run yet
            delete payload.credit_applied_rm;
            delete payload.revenue_category;
            await sb.from('payment_claims').insert(payload);
          }
        }
      } catch {
        // Non-fatal if payment_claims table not created yet
      }
    }
    return claim;
  }

  function clearPaymentClaim() {
    writeLocalClaim(null);
  }

  // -------------------------------------------------------------------------
  // Live Database Voucher Validation (with graceful config.js fallback)
  // -------------------------------------------------------------------------
  async function validateVoucher(code, planAmountRm) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return { valid: false, reason: '' };

    if (isSupabaseMode()) {
      try {
        const sb = getClient();
        const { data, error } = await sb.rpc('validate_voucher_code', {
          p_code: clean,
          p_plan_amount_rm: Number(planAmountRm || 0),
        });
        if (!error && data && typeof data === 'object') {
          return data;
        }
      } catch {
        // Fall back to static config vouchers if admin_v3.sql hasn't been run yet
      }
    }

    const found = CONFIG.vouchers && CONFIG.vouchers[clean];
    if (!found) {
      return { valid: false, reason: `Voucher "${clean}" is not valid. Please check the spelling.` };
    }
    if (Number(planAmountRm || 0) < Number(found.minSpendRm || 0)) {
      return {
        valid: false,
        reason: `Code ${found.code} requires a minimum plan of RM ${found.minSpendRm}.`,
      };
    }
    return {
      valid: true,
      code: found.code,
      label: found.label,
      type: found.type,
      value: found.value,
      maxDiscountRm: found.maxDiscountRm,
      minSpendRm: found.minSpendRm,
    };
  }

  // -------------------------------------------------------------------------
  // Private Admin Helpers (Strictly enforced server-side in Postgres!)
  // -------------------------------------------------------------------------
  async function getSessionUser() {
    if (!isSupabaseMode()) return null;
    try {
      const sb = getClient();
      const { data } = await sb.auth.getSession();
      const u = data?.session?.user;
      return u ? { id: u.id, email: u.email || '' } : null;
    } catch {
      return null;
    }
  }

  async function checkIsAdmin() {
    if (!isSupabaseMode()) return false;
    try {
      const sb = getClient();
      const { data: sess } = await sb.auth.getSession();
      if (!sess?.session) return false;
      const { data, error } = await sb.rpc('is_tigatales_admin');
      return !error && data === true;
    } catch {
      return false;
    }
  }

  async function callAdminRpc(fnName, params = {}) {
    if (!isSupabaseMode()) {
      throw new Error('Supabase mode is required for Admin Console.');
    }
    const sb = getClient();
    const { data, error } = await sb.rpc(fnName, params);
    if (error) throw error;
    return data;
  }

  async function checkIsTeacher() {
    if (!isSupabaseMode()) return false;
    try {
      const sb = getClient();
      const { data: sess } = await sb.auth.getSession();
      if (!sess?.session) return false;
      const { data, error } = await sb.rpc('is_tigatales_teacher');
      return !error && data === true;
    } catch {
      return false;
    }
  }

  async function callTeacherRpc(fnName, params = {}) {
    if (!isSupabaseMode()) {
      throw new Error('Supabase mode is required for Teacher Portal.');
    }
    const sb = getClient();
    const { data, error } = await sb.rpc(fnName, params);
    if (error) throw error;
    return data;
  }

  async function loadTuitionUpdates() {
    const empty = {
      enrolled: false,
      enrollments: [],
      recentSessions: [],
      bookClassNotes: {},
      bookClassNotesByChild: {},
    };
    if (!isSupabaseMode()) return empty;
    try {
      const sb = getClient();
      const { data: sess } = await sb.auth.getSession();
      if (!sess?.session) return empty;
      const { data, error } = await sb.rpc('student_get_tuition_updates');
      if (error || !data || typeof data !== 'object') return empty;
      return {
        enrolled: Boolean(data.enrolled),
        enrollments: Array.isArray(data.enrollments) ? data.enrollments : [],
        recentSessions: Array.isArray(data.recentSessions) ? data.recentSessions : [],
        bookClassNotes: data.bookClassNotes && typeof data.bookClassNotes === 'object' ? data.bookClassNotes : {},
        bookClassNotesByChild:
          data.bookClassNotesByChild && typeof data.bookClassNotesByChild === 'object'
            ? data.bookClassNotesByChild
            : {},
      };
    } catch {
      return empty;
    }
  }

  function onSignedIn(callback) {
    if (!isSupabaseMode() || typeof callback !== 'function') return;
    const sb = getClient();
    sb.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session) {
        callback(session);
      }
    });
  }

  window.READER_AUTH = Object.freeze({
    isSupabaseMode,
    hasPendingRedirect,
    consumeUrlError,
    verifyPilotCode,
    signInWithGoogle,
    sendEmailOtp,
    verifyEmailOtp,
    checkSession,
    onSignedIn,
    signOut,
    getActiveChildId,
    setActiveChildId,
    loadChildProfiles,
    saveChildProfile,
    deleteChildProfile,
    loadAllProgress,
    saveBookProgress,
    loadTuitionUpdates,
    loadPaymentClaim,
    submitPaymentClaim,
    clearPaymentClaim,
    validateVoucher,
    getSessionUser,
    checkIsAdmin,
    callAdminRpc,
    checkIsTeacher,
    callTeacherRpc,
  });
})();
