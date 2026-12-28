/**
 * TigaTales™ Trilingual Kids Storybooks Configuration
 * ---------------------------------------------------
 * Central configuration file for app version, authentication, subscription plans,
 * margin-safe vouchers, bedtime lullaby audio, contact links, and media hosting.
 *
 * ZERO EXTERNAL DRIVE EXPOSURE:
 * Never place raw cloud-drive share URLs here.
 *
 * SUPABASE ISOLATION & LOW-EGRESS DESIGN:
 * Always use a BRAND-NEW standalone Supabase project (do NOT share with ZentaLog).
 * Heavy WebP/MP3 media stays off Supabase so database egress stays near zero.
 */
window.READER_CONFIG = Object.freeze({
  appName: 'TigaTales™',
  appVersion: 'v2.8.0',
  appTagline: 'Trilingual Storybooks • Ages 3–12',
  creatorName: 'Ph. William Chai Yee Sian',

  // Standalone Supabase Project credentials (safe public publishable key)
  supabase: {
    url: 'https://ygsfhlhsahjfvmmhpxoe.supabase.co',
    anonKey: 'sb_publishable_NYKHg0EYZkeVMZ4jrf4JcA_lmlAlFQ9',
  },

  // Customer support & direct WhatsApp subscription/enquiry contact
  support: {
    whatsappNumber: '601110990693',
    whatsappDisplay: '+6011-1099 0693',
    email: 'tigatales.support@gmail.com',
  },

  // Subscription plans (MYR) — all paid periods end at 12:00 AM MYT of the next day
  plans: [
    {
      id: '1m',
      label: '1 Month',
      months: 1,
      days: 30,
      priceRm: 30,
      saveRm: 0,
      badge: '',
      perMonthRm: 30,
    },
    {
      id: '3m',
      label: '3 Months',
      months: 3,
      days: 90,
      priceRm: 85,
      saveRm: 5,
      badge: 'Save RM 5',
      perMonthRm: 28.33,
    },
    {
      id: '6m',
      label: '6 Months',
      months: 6,
      days: 180,
      priceRm: 160,
      saveRm: 20,
      badge: 'Save RM 20',
      perMonthRm: 26.67,
    },
    {
      id: '12m',
      label: '12 Months',
      months: 12,
      days: 365,
      priceRm: 300,
      saveRm: 60,
      badge: 'Best Value • Save RM 60',
      perMonthRm: 25,
    },
  ],

  // Fallback voucher codes (live vouchers are managed in your Private Admin Console -> Supabase!)
  vouchers: {
    LAUNCH10: {
      code: 'LAUNCH10',
      type: 'percent',
      value: 10,
      maxDiscountRm: 30,
      minSpendRm: 30,
      label: '10% Launch Discount',
    },
    FAMILY15: {
      code: 'FAMILY15',
      type: 'fixed',
      value: 15,
      maxDiscountRm: 15,
      minSpendRm: 150,
      label: 'RM 15 Off 6M / 12M Plans',
    },
    TIGA25: {
      code: 'TIGA25',
      type: 'fixed',
      value: 25,
      maxDiscountRm: 25,
      minSpendRm: 280,
      label: 'RM 25 Off Annual Plan',
    },
    FOUNDER30: {
      code: 'FOUNDER30',
      type: 'percent',
      value: 30,
      maxDiscountRm: 90,
      minSpendRm: 280,
      label: '30% Founding Family Annual',
    },
  },

  // Optional external online checkout URL (e.g. Dekaixuan ToyyibPay / Billplz / Stripe link)
  subscribeUrl: '',

  // Fallback pilot subscriber access code (used automatically when supabase.url is empty)
  accessCode: 'READ2026',

  // LocalStorage keys for device identity, fallback auth, reading preferences & claims
  storageKeys: {
    auth: 'tkr_pilot_subscriber_v1',
    prefs: 'tkr_pilot_prefs_v1',
    deviceId: 'tkr_device_id_v1',
    localProgress: 'tkr_local_progress_v1',
    paymentClaim: 'tkr_payment_claim_v1',
    pwaInstallDismissed: 'tkr_pwa_install_dismissed_v1',
    pwaInstalled: 'tkr_pwa_installed_v1',
  },

  // Default reading settings
  defaults: {
    language: 'en-GB',     // 'en-GB' | 'ms-MY' | 'zh-CN'
    readingMode: 'auto',   // 'auto' | 'manual' | 'silent'
    showPinyin: true,
    showSukuKata: true,
    bedtimeMode: false,
  },

  // Soft bedtime story lullaby loop (zero AI tokens, pre-rendered MP3, auto-ducks under voice)
  bedtimeMusic: {
    path: 'assets/audio/bedtime-lullaby.mp3',
    idleVolume: 0.14,
    duckedVolume: 0.06,
  },

  // Auto-Flip pause duration after page audio completes (ms)
  autoFlipDelayMs: 1500,

  // Media hosting abstraction — keeps heavy images/MP3s/PDFs off Supabase's 5 GB egress cap!
  // Swap to Cloudflare R2 / Worker URL later without touching user accounts or reader code.
  mediaBaseUrl: '.',
  catalogUrl: './data/catalog.json',
  storyUrl: './data/story.json',
  hanziStrokesUrl: './data/hanzi-strokes.json',

  resolveMediaUrl(relativePath) {
    const base = String(this.mediaBaseUrl || '.').replace(/\/+$/, '');
    const cleanPath = String(relativePath || '').replace(/^\/+/, '');
    return `${base}/${cleanPath}`;
  },

  resolveAudioBasePath(storyOrBook) {
    const custom =
      storyOrBook && typeof storyOrBook === 'object'
        ? storyOrBook.audioBasePath || storyOrBook.audioBase
        : typeof storyOrBook === 'string'
        ? storyOrBook
        : '';
    return String(custom || 'assets/audio').replace(/^\/+|\/+$/g, '');
  },

  resolveWorkbookBasePath(storyOrBook) {
    if (storyOrBook && typeof storyOrBook === 'object') {
      if (storyOrBook.workbookBasePath) {
        return String(storyOrBook.workbookBasePath).replace(/^\/+|\/+$/g, '');
      }
      const id = storyOrBook.bookId || storyOrBook.id;
      if (id) return `assets/books/${id}/workbooks`;
    } else if (typeof storyOrBook === 'string' && storyOrBook.trim()) {
      return String(storyOrBook).replace(/^\/+|\/+$/g, '');
    }
    return 'assets/books/book-01-park-with-mummy/workbooks';
  },

  resolveWordWorkbookUrl(lang, wordId, storyOrBook = null) {
    const wbBase = this.resolveWorkbookBasePath(storyOrBook);
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${wbBase}/${lang}/word_${wordId}.pdf`)}?v=${v}`;
  },

  resolveBookWorkbookUrl(langOrTrilingual = 'trilingual', storyOrBook = null) {
    const wbBase = this.resolveWorkbookBasePath(storyOrBook);
    const key = String(langOrTrilingual || 'trilingual');
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${wbBase}/workbook-${key}.pdf`)}?v=${v}`;
  },

  resolvePageAudioUrl(lang, pageNumber, storyOrBook = null) {
    const padded = String(pageNumber).padStart(2, '0');
    const audioBase = this.resolveAudioBasePath(storyOrBook);
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${audioBase}/${lang}/page_${padded}.mp3`)}?v=${v}`;
  },

  resolveCoverAudioUrl(lang, storyOrBook = null) {
    const audioBase = this.resolveAudioBasePath(storyOrBook);
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${audioBase}/${lang}/cover.mp3`)}?v=${v}`;
  },

  resolveWordAudioUrl(lang, wordId, storyOrBook = null) {
    const audioBase = this.resolveAudioBasePath(storyOrBook);
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${audioBase}/${lang}/word_${wordId}.mp3`)}?v=${v}`;
  },

  resolveWordDefAudioUrl(lang, wordId, storyOrBook = null) {
    const audioBase = this.resolveAudioBasePath(storyOrBook);
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${audioBase}/${lang}/def_${wordId}.mp3`)}?v=${v}`;
  },

  resolveWordExAudioUrl(lang, wordId, storyOrBook = null) {
    const audioBase = this.resolveAudioBasePath(storyOrBook);
    const v = encodeURIComponent(this.appVersion || 'v1');
    return `${this.resolveMediaUrl(`${audioBase}/${lang}/ex_${wordId}.mp3`)}?v=${v}`;
  },
});
