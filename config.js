/**
 * Trilingual Kids Graded-Reader PWA Configuration
 * ------------------------------------------------
 * Central configuration file for subscriber access control and media hosting.
 *
 * ZERO EXTERNAL DRIVE EXPOSURE:
 * Never place raw cloud-drive share URLs here. To move media off GitHub Pages
 * later (e.g. Cloudflare R2 or an authenticated Google Apps Script proxy),
 * update `mediaBaseUrl`, `storyUrl`, or `resolveMediaUrl()` below without
 * rewriting any reader code.
 */
window.READER_CONFIG = Object.freeze({
  appName: 'Little Sprout Reader',
  appTagline: 'Trilingual Graded Reader • Ages 4–6',

  // Pilot subscriber access code (case-insensitive).
  // Edit this string to rotate the pilot access code at any time.
  accessCode: 'READ2026',

  // LocalStorage keys for subscriber session and reading preferences
  storageKeys: {
    auth: 'tkr_pilot_subscriber_v1',
    prefs: 'tkr_pilot_prefs_v1',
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

  // Media hosting abstraction — swap to Cloudflare R2 / Apps Script proxy later
  mediaBaseUrl: '.',
  storyUrl: './data/story.json',

  /**
   * Resolves any relative asset path (image or MP3) against mediaBaseUrl.
   * Example for Cloudflare R2: mediaBaseUrl = 'https://cdn.yourdomain.com/book-01'
   */
  resolveMediaUrl(relativePath) {
    const base = String(this.mediaBaseUrl || '.').replace(/\/+$/, '');
    const cleanPath = String(relativePath || '').replace(/^\/+/, '');
    return `${base}/${cleanPath}`;
  },

  /**
   * Resolves page narration MP3 path: assets/audio/{lang}/page_{01-12}.mp3
   */
  resolvePageAudioUrl(lang, pageNumber) {
    const padded = String(pageNumber).padStart(2, '0');
    return this.resolveMediaUrl(`assets/audio/${lang}/page_${padded}.mp3`);
  },

  /**
   * Resolves cover narration MP3 path: assets/audio/{lang}/cover.mp3
   */
  resolveCoverAudioUrl(lang) {
    return this.resolveMediaUrl(`assets/audio/${lang}/cover.mp3`);
  },

  /**
   * Resolves sight-word flashcard MP3 path: assets/audio/{lang}/word_{id}.mp3
   */
  resolveWordAudioUrl(lang, wordId) {
    return this.resolveMediaUrl(`assets/audio/${lang}/word_${wordId}.mp3`);
  },
});
