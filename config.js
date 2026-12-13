/**
 * Trilingual Kids Graded-Reader PWA Configuration
 * ------------------------------------------------
 * Central configuration file for authentication, subscription trial, and media hosting.
 *
 * ZERO EXTERNAL DRIVE EXPOSURE:
 * Never place raw cloud-drive share URLs here.
 *
 * SUPABASE ISOLATION & LOW-EGRESS DESIGN:
 * Always use a BRAND-NEW standalone Supabase project (do NOT share with ZentaLog).
 * Leave `supabase.url` and `supabase.anonKey` empty to keep the pilot access code
 * (`READ2026`). Once you paste your new Supabase project's URL and Publishable/Anon key
 * below, the app automatically switches to Parent Email OTP Login + 7-Day Trial +
 * 2-Device Anti-Sharing Enforcement, while keeping heavy WebP/MP3 media off Supabase
 * so your Supabase egress stays near zero!
 */
window.READER_CONFIG = Object.freeze({
  appName: 'Little Sprout Reader',
  appTagline: 'Trilingual Graded Reader • Ages 3–8',

  // Standalone Supabase Trial Project credentials (safe public anon/publishable key).
  // Paste your NEW project values from Supabase Dashboard -> Project Settings -> API.
  supabase: {
    url: '',      // e.g. 'https://your-new-project.supabase.co'
    anonKey: '',  // e.g. 'eyJhbGciOi...' or 'sb_publishable_...'
  },

  // Optional renewal / subscription checkout link shown when a 7-day trial expires
  // (e.g. Stripe Payment Link, Curlec/Billplz link, or WhatsApp parent support link)
  subscribeUrl: '',

  // Fallback pilot subscriber access code (used automatically when supabase.url is empty)
  accessCode: 'READ2026',

  // LocalStorage keys for device identity, fallback auth, and reading preferences
  storageKeys: {
    auth: 'tkr_pilot_subscriber_v1',
    prefs: 'tkr_pilot_prefs_v1',
    deviceId: 'tkr_device_id_v1',
    localProgress: 'tkr_local_progress_v1',
  },

  // Default reading settings
  defaults: {
    language: 'en-GB',     // 'en-GB' | 'ms-MY' | 'zh-CN'
    readingMode: 'auto',   // 'auto' | 'manual' | 'silent'
    showPinyin: true,
    showSukuKata: true,
  },

  // Auto-Flip pause duration after page audio completes (ms)
  autoFlipDelayMs: 1500,

  // Media hosting abstraction — keeps heavy images/MP3s off Supabase's 5 GB egress cap!
  // Swap to Cloudflare R2 / Worker URL later without touching user accounts or reader code.
  mediaBaseUrl: '.',
  catalogUrl: './data/catalog.json',
  storyUrl: './data/story.json',

  resolveMediaUrl(relativePath) {
    const base = String(this.mediaBaseUrl || '.').replace(/\/+$/, '');
    const cleanPath = String(relativePath || '').replace(/^\/+/, '');
    return `${base}/${cleanPath}`;
  },

  resolvePageAudioUrl(lang, pageNumber) {
    const padded = String(pageNumber).padStart(2, '0');
    return this.resolveMediaUrl(`assets/audio/${lang}/page_${padded}.mp3`);
  },

  resolveCoverAudioUrl(lang) {
    return this.resolveMediaUrl(`assets/audio/${lang}/cover.mp3`);
  },

  resolveWordAudioUrl(lang, wordId) {
    return this.resolveMediaUrl(`assets/audio/${lang}/word_${wordId}.mp3`);
  },
});
