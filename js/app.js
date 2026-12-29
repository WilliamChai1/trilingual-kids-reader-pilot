/**
 * TigaTales™ Trilingual Graded-Reader PWA
 * Core application controller:
 * - Dual-mode Auth Gate (Supabase Passwordless Email OTP + 2-Device Session Guard,
 *   with automatic READ2026 pilot fallback when Supabase keys are not yet configured)
 * - Age-Categorised Bookshelf (Ages 3–4, Ages 4–6, Ages 6–8) with reading progress sync
 * - 14-slide book engine (Index 0 = Cover, 1..12 = Story Pages, 13 = Words We Learnt)
 * - Instant trilingual switcher (en-GB | ms-MY | zh-CN) without losing page number
 * - Bahasa Malaysia Suku Kata toggle & Mandarin Pinyin Ruby toggle
 * - Three Reading Modes: Read to Me (Auto-Flip 1.5s), With Audio (Manual Flip), Read Myself (Silent)
 * - Dual-layer Screen Wake Lock + Auto Fullscreen on "Start Reading"
 * - Mobile iOS Safari & Xiaomi Android Chrome audio unlock + anti-download guards
 */
(() => {
  'use strict';

  const CONFIG = window.READER_CONFIG;
  const AUTH = window.READER_AUTH;
  if (!CONFIG || !AUTH) {
    console.error('READER_CONFIG or READER_AUTH missing.');
    return;
  }

  // Localized UI micro-copy (verified for UK English, standard KSSR BM, and idiomatic Mandarin)
  const UI_STRINGS = {
    'en-GB': {
      libraryHeading: 'Choose a Storybook',
      librarySub: 'Graded trilingual books for ages 3–12 covering stories, science, maths, and everyday life.',
      createdBy: (name) => `Created by ${name}`,
      readNow: 'Read Now',
      continueAt: (p) => `Continue • Page ${p}`,
      completed: 'Completed',
      comingSoon: 'Coming Soon',
      pagesCount: (n) => `${n} pages`,
      startReading: 'Start Reading',
      listenTitle: 'Hear Title',
      playPage: 'Play Page',
      playing: 'Listening…',
      tapToHear: 'Tap to Hear',
      prev: 'Previous',
      next: 'Next',
      finish: 'Words Review',
      readAgain: 'Read Again',
      coverLabel: 'Cover',
      reviewLabel: 'Review',
      pageOf: (n, total) => `Page ${n} of ${total}`,
      tapToHearShort: 'Dict',
      listenShort: 'Listen',
      backExitToast: 'Swipe back again to exit TigaTales™',
      wbCardTitle: 'Writing Practice Workbooks',
      wbThisWord: 'Practice This Word',
      wbBook: 'Full Book Workbook',
      wbTri: 'All 3 Languages',
      wbPages: (n) => `${n} pages`,
      pauseMotion: 'Pause animation',
      playMotion: 'Play animation',
      whoIsReading: 'Who is reading today?',
      whoIsReadingSub: 'Each child keeps their own books, progress, and class updates.',
      addChild: '+ Add Child Profile',
      maxChildrenNote: 'Maximum of 6 child profiles reached.',
      editChild: 'Edit',
      addChildTitle: 'Add Child Profile',
      editChildTitle: 'Edit Child Profile',
      saveChild: 'Save Profile',
      removeChild: 'Remove',
      cancelChild: 'Cancel',
      childNameReq: 'Please enter a child name.',
      childActiveLabel: 'Reading now',
      childSwitchToast: (name) => `Switched reader to ${name}`,
      agesPrefix: (g) => `Ages ${g}`,
      childRemoveConfirm: (name) => `Remove ${name}'s profile and reading progress?`,
      manageReaders: 'Manage Readers',
      prevWord: 'Previous word',
      nextWord: 'Next word',
    },
    'ms-MY': {
      libraryHeading: 'Pilih Buku Cerita',
      librarySub: 'Buku bacaan tiga bahasa untuk umur 3–12 tahun merangkumi cerita, sains, matematik, dan kehidupan harian.',
      createdBy: (name) => `Dihasilkan oleh ${name}`,
      readNow: 'Baca Sekarang',
      continueAt: (p) => `Sambung • Hal. ${p}`,
      completed: 'Selesai Dibaca',
      comingSoon: 'Akan Datang',
      pagesCount: (n) => `${n} halaman`,
      startReading: 'Mula Membaca',
      listenTitle: 'Dengar Tajuk',
      playPage: 'Mainkan Suara',
      playing: 'Sedang Dibaca…',
      tapToHear: 'Ketik untuk Dengar',
      prev: 'Sebelum',
      next: 'Seterusnya',
      finish: 'Ulang Kaji',
      readAgain: 'Baca Semula',
      coverLabel: 'Kulit',
      reviewLabel: 'Ulang Kaji',
      pageOf: (n, total) => `Halaman ${n} / ${total}`,
      tapToHearShort: 'Kamus',
      listenShort: 'Dengar',
      backExitToast: 'Leret kembali sekali lagi untuk keluar dari TigaTales™',
      wbCardTitle: 'Buku Latihan Menulis',
      wbThisWord: 'Latihan Perkataan Ini',
      wbBook: 'Buku Latihan Penuh',
      wbTri: 'Semua 3 Bahasa',
      wbPages: (n) => `${n} halaman`,
      pauseMotion: 'Jeda animasi',
      playMotion: 'Mainkan animasi',
      whoIsReading: 'Siapa yang membaca hari ini?',
      whoIsReadingSub: 'Setiap anak menyimpan buku, rekod bacaan, dan kemas kini kelas tersendiri.',
      addChild: '+ Tambah Profil Anak',
      maxChildrenNote: 'Had maksimum 6 profil anak telah dicapai.',
      editChild: 'Ubah',
      addChildTitle: 'Tambah Profil Anak',
      editChildTitle: 'Ubah Profil Anak',
      saveChild: 'Simpan Profil',
      removeChild: 'Padam',
      cancelChild: 'Batal',
      childNameReq: 'Sila masukkan nama anak.',
      childActiveLabel: 'Sedang membaca',
      childSwitchToast: (name) => `Profil ditukar kepada ${name}`,
      agesPrefix: (g) => `Umur ${g}`,
      childRemoveConfirm: (name) => `Padam profil ${name} dan rekod bacaannya?`,
      manageReaders: 'Urus Pembaca',
      prevWord: 'Perkataan sebelum',
      nextWord: 'Perkataan seterusnya',
    },
    'zh-CN': {
      libraryHeading: '选择一本绘本',
      librarySub: '适合 3–12 岁的三语分级绘本，涵盖故事、科学、数学与生活百科。',
      createdBy: (name) => `作者：${name}`,
      readNow: '开始阅读',
      continueAt: (p) => `继续阅读 • 第${p}页`,
      completed: '已读完',
      comingSoon: '敬请期待',
      pagesCount: (n) => `共 ${n} 页`,
      startReading: '开始阅读',
      listenTitle: '听书名',
      playPage: '朗读本页',
      playing: '正在朗读…',
      tapToHear: '点击收听',
      prev: '上一页',
      next: '下一页',
      finish: '词语复习',
      readAgain: '再读一遍',
      coverLabel: '封面',
      reviewLabel: '复习',
      pageOf: (n, total) => `第 ${n} / ${total} 页`,
      tapToHearShort: '词典',
      listenShort: '朗读',
      backExitToast: '再返回一次即可退出 TigaTales™',
      wbCardTitle: '练字练习册',
      wbThisWord: '单字练字本',
      wbBook: '全册练字本',
      wbTri: '三语合订本',
      wbPages: (n) => `${n} 页`,
      pauseMotion: '暂停动画',
      playMotion: '播放动画',
      whoIsReading: '今天是谁来阅读呢？',
      whoIsReadingSub: '每位小朋友都有独立的书架、阅读进度和课堂记录。',
      addChild: '+ 添加孩子档案',
      maxChildrenNote: '每个家庭账户最多可添加 6 位孩子档案。',
      editChild: '编辑',
      addChildTitle: '添加孩子档案',
      editChildTitle: '编辑孩子档案',
      saveChild: '保存档案',
      removeChild: '删除',
      cancelChild: '取消',
      childNameReq: '请输入孩子的名字。',
      childActiveLabel: '当前阅读',
      childSwitchToast: (name) => `已切换至 ${name}`,
      agesPrefix: (g) => `${g}岁`,
      childRemoveConfirm: (name) => `确定要删除 ${name} 的档案及阅读记录吗？`,
      manageReaders: '管理孩子档案',
      prevWord: '上一个词',
      nextWord: '下一个词',
    },
  };

  // Tiny silent inline fallback MP4 used ONLY when navigator.wakeLock is unavailable (older iPadOS Safari)
  const SILENT_KEEPALIVE_MP4 =
    'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAu1tZGF0AAACrgYF//+q3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE0OCByMjY0MyA1YzY1NzA0IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlyaWdodCAyMDAzLTIwMTUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcmdhbm5vc2xlZXAgLSBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0yNSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAW5lZ2F0aXZlAAAAAA==';

  // Application State
  const state = {
    view: 'gate', // 'gate' | 'library' | 'reader'
    catalog: null,
    selectedAge: 'all',
    progressMap: {},
    children: [],
    activeChildId: '',
    childDialogOpen: false,
    childFormMode: 'picker', // 'picker' | 'form'
    tuitionUpdates: null,
    account: null,
    pendingOtpEmail: '',

    // Account modal, subscription plans, voucher & 24h claim state
    accountModalOpen: false,
    selectedPlanTab: 'app', // 'app' | 'tuition'
    selectedPlanId: '12m',
    appliedVoucher: null,
    paymentClaim: null,
    claimTimerInterval: null,

    // Teacher Classroom / Projector launch mode (?classroom=1&book=<id>)
    classroomMode: false,
    pendingClassroomBook: '',

    story: null,
    currentBookMeta: null,
    pageIndex: 0, // 0 = Cover, 1..12 = Story pages, 13 = Review page
    lang: CONFIG.defaults.language,
    readingMode: CONFIG.defaults.readingMode, // 'auto' | 'manual' | 'silent'
    showPinyin: CONFIG.defaults.showPinyin,
    showSukuKata: CONFIG.defaults.showSukuKata,
    bedtimeMode: Boolean(CONFIG.defaults.bedtimeMode),

    audioUnlocked: false,
    isPlaying: false,
    autoplayBlocked: false,
    autoFlipTimer: null,
    activeWordPlayback: false,
    playbackNonce: 0,

    wakeLockSentinel: null,
    wakeLockWanted: false,
    fallbackVideoEl: null,
    immersiveMode: false,

    // Back-swipe history protection & PWA install prompt
    lastBackAtMs: 0,
    deferredInstallPrompt: null,
    isIosSafariInstallable: false,

    // Trilingual Dictionary & Chinese 笔画 Interactive Stroke Studio
    hanziStrokes: null,
    hanziStrokesPromise: null,
    wordModalOpen: false,
    activeDictWord: null,
    activeDictLang: 'en-GB',
    activeHanziIdx: 0,
    activeHanziStep: 0,
    strokeAnimToken: 0,
  };

  let nativeFullscreenActive = false;

  // DOM References
  const dom = {
    versionBadges: Array.from(document.querySelectorAll('[data-app-version]')),

    gateScreen: document.getElementById('gate-screen'),
    gateCoverImg: document.getElementById('gate-cover-img'),
    gateKicker: document.getElementById('gate-kicker'),
    gateSubtitle: document.getElementById('gate-subtitle'),
    gateNotice: document.getElementById('gate-notice'),
    gateError: document.getElementById('gate-error'),
    gateFoot: document.getElementById('gate-foot'),

    pilotGateForm: document.getElementById('pilot-gate-form'),
    gateInput: document.getElementById('access-code-input'),

    supabaseAuthPanel: document.getElementById('supabase-auth-panel'),
    btnGoogleSignin: document.getElementById('btn-google-signin'),
    btnGoogleLabel: document.getElementById('btn-google-label'),
    emailFallbackDetails: document.getElementById('email-fallback-details'),
    otpEmailForm: document.getElementById('otp-email-form'),
    parentEmailInput: document.getElementById('parent-email-input'),
    btnSendOtp: document.getElementById('btn-send-otp'),
    otpVerifyForm: document.getElementById('otp-verify-form'),
    otpSentHint: document.getElementById('otp-sent-hint'),
    otpCodeInput: document.getElementById('otp-code-input'),
    btnVerifyOtp: document.getElementById('btn-verify-otp'),
    btnOtpBack: document.getElementById('btn-otp-back'),

    expiredPanel: document.getElementById('expired-panel'),
    expiredClaimBanner: document.getElementById('expired-claim-banner'),
    btnExpiredPlans: document.getElementById('btn-expired-plans'),
    btnSubscribeLink: document.getElementById('btn-subscribe-link'),
    btnExpiredSignout: document.getElementById('btn-expired-signout'),

    // Library
    libraryShell: document.getElementById('library-shell'),
    libraryHeading: document.getElementById('library-heading'),
    librarySub: document.getElementById('library-sub'),
    libraryCreatorByline: document.getElementById('library-creator-byline'),
    libraryToast: document.getElementById('library-toast'),
    ageFilterBar: document.getElementById('age-filter-bar'),
    bookshelfGrid: document.getElementById('bookshelf-grid'),
    tuitionSyncBanner: document.getElementById('tuition-sync-banner'),
    btnTeacherPortal: document.getElementById('btn-teacher-portal'),
    btnAdminConsole: document.getElementById('btn-admin-console'),
    btnChildSwitcher: document.getElementById('btn-child-switcher'),
    childPillAvatar: document.getElementById('child-pill-avatar'),
    childPillName: document.getElementById('child-pill-name'),
    btnOpenAccount: document.getElementById('btn-open-account'),
    accountStatusPill: document.getElementById('account-status-pill'),
    btnLibrarySignout: document.getElementById('btn-library-signout'),
    libLangButtons: Array.from(document.querySelectorAll('.lib-lang-btn')),

    // Child Profile Switcher <dialog>
    childDialog: document.getElementById('child-switcher-dialog'),
    childDialogTitle: document.getElementById('child-dialog-title'),
    childDialogSub: document.getElementById('child-dialog-sub'),
    btnCloseChildDialog: document.getElementById('btn-close-child-dialog'),
    childPickerView: document.getElementById('child-picker-view'),
    childCardsGrid: document.getElementById('child-cards-grid'),
    btnAddChildOpen: document.getElementById('btn-add-child-open'),
    childFormView: document.getElementById('child-form-view'),
    childProfileForm: document.getElementById('child-profile-form'),
    childFormId: document.getElementById('child-form-id'),
    childNameInput: document.getElementById('child-name-input'),
    childFormError: document.getElementById('child-form-error'),
    btnChildFormCancel: document.getElementById('btn-child-form-cancel'),
    btnChildFormDelete: document.getElementById('btn-child-form-delete'),
    btnChildFormSave: document.getElementById('btn-child-form-save'),
    acctChildrenList: document.getElementById('acct-children-list'),
    btnAcctManageChildren: document.getElementById('btn-acct-manage-children'),

    // Reader
    readerShell: document.getElementById('reader-shell'),
    bookStage: document.getElementById('book-stage'),
    btnBackTeacher: document.getElementById('btn-back-teacher'),
    btnLibrary: document.getElementById('btn-library'),
    btnHome: document.getElementById('btn-home'),
    btnBedtime: document.getElementById('btn-bedtime'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    iconFsEnter: document.getElementById('icon-fs-enter'),
    iconFsExit: document.getElementById('icon-fs-exit'),
    btnLock: document.getElementById('btn-lock'),
    btnPrev: document.getElementById('btn-prev'),
    btnNext: document.getElementById('btn-next'),
    labelPrev: document.getElementById('label-prev'),
    labelNext: document.getElementById('label-next'),
    pageCounter: document.getElementById('page-counter'),
    progressBar: document.getElementById('progress-bar'),
    progressFill: document.getElementById('progress-fill'),
    autoFlipBar: document.getElementById('autoflip-bar'),

    langButtons: Array.from(document.querySelectorAll('.lang-btn')),
    modeButtons: Array.from(document.querySelectorAll('.mode-btn')),
    toggleSukuKata: document.getElementById('toggle-sukukata'),
    togglePinyin: document.getElementById('toggle-pinyin'),

    // Account, Plans, Voucher, 24h Countdown & Contact Modal
    accountModal: document.getElementById('account-modal'),
    btnCloseAccount: document.getElementById('btn-close-account'),
    acctEmail: document.getElementById('acct-email'),
    acctPlan: document.getElementById('acct-plan'),
    acctStart: document.getElementById('acct-start'),
    acctEnd: document.getElementById('acct-end'),
    acctDevices: document.getElementById('acct-devices'),
    acctTuitionCard: document.getElementById('acct-tuition-card'),
    claimCountdownCard: document.getElementById('claim-countdown-card'),
    claimTimerDisplay: document.getElementById('claim-timer-display'),
    claimTimerDetail: document.getElementById('claim-timer-detail'),
    btnClaimWhatsapp: document.getElementById('btn-claim-whatsapp'),
    btnClaimRecheck: document.getElementById('btn-claim-recheck'),
    planTabButtons: Array.from(document.querySelectorAll('.plan-mode-btn')),
    tuitionInfoStrip: document.getElementById('tuition-info-strip'),
    proRataCreditBanner: document.getElementById('pro-rata-credit-banner'),
    proRataCreditText: document.getElementById('pro-rata-credit-text'),
    planGrid: document.getElementById('plan-grid'),
    voucherInput: document.getElementById('voucher-input'),
    btnApplyVoucher: document.getElementById('btn-apply-voucher'),
    voucherFeedback: document.getElementById('voucher-feedback'),
    pricePlanName: document.getElementById('price-plan-name'),
    priceOriginal: document.getElementById('price-original'),
    priceDiscountRow: document.getElementById('price-discount-row'),
    priceDiscountLabel: document.getElementById('price-discount-label'),
    priceDiscountVal: document.getElementById('price-discount-val'),
    priceCreditRow: document.getElementById('price-credit-row'),
    priceCreditVal: document.getElementById('price-credit-val'),
    priceFinal: document.getElementById('price-final'),
    btnSubscribeWhatsapp: document.getElementById('btn-subscribe-whatsapp'),
    btnSubmitPaymentClaim: document.getElementById('btn-submit-payment-claim'),
    btnContactWhatsapp: document.getElementById('btn-contact-whatsapp'),
    btnContactEmail: document.getElementById('btn-contact-email'),

    // Trilingual Dictionary, Suku Kata, Chinese 笔画 & 25× PDF Workbook Modal
    wordDictModal: document.getElementById('word-dict-modal'),
    wordDictTitle: document.getElementById('word-dict-title'),
    wordDictPos: document.getElementById('word-dict-pos'),
    wordDictPhonetic: document.getElementById('word-dict-phonetic'),
    btnDictListen: document.getElementById('btn-dict-listen'),
    dictListenLabel: document.getElementById('dict-listen-label'),
    btnCloseWordDict: document.getElementById('btn-close-word-dict'),
    dictTabButtons: Array.from(document.querySelectorAll('.dict-tab-btn')),
    dictWordNav: document.getElementById('dict-word-nav'),
    btnDictPrevWord: document.getElementById('btn-dict-prev-word'),
    btnDictNextWord: document.getElementById('btn-dict-next-word'),
    dictWordCounter: document.getElementById('dict-word-counter'),
    wordDictBody: document.getElementById('word-dict-body'),
    wordDictDownloads: document.getElementById('word-dict-downloads'),

    // Smart PWA Install Banner
    installBanner: document.getElementById('install-banner'),
    installBannerTitle: document.getElementById('install-banner-title'),
    installBannerDesc: document.getElementById('install-banner-desc'),
    btnInstallNow: document.getElementById('btn-install-now'),
    btnInstallDismiss: document.getElementById('btn-install-dismiss'),

    // Audio Players
    audio: document.getElementById('narrator-audio'),
    bedtimeAudio: document.getElementById('bedtime-audio'),
  };

  // -------------------------------------------------------------------------
  // Anti-Leak & Anti-Download Protection
  // -------------------------------------------------------------------------
  function installAntiLeakGuards() {
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('dragstart', (e) => {
      if (e.target && (e.target.tagName === 'IMG' || e.target.closest('.protected-media'))) {
        e.preventDefault();
      }
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && ['s', 'S', 'p', 'P'].includes(e.key)) {
        e.preventDefault();
      }
    });
    dom.audio.setAttribute('controlsList', 'nodownload noplaybackrate');
    dom.audio.removeAttribute('controls');
  }

  // -------------------------------------------------------------------------
  // Screen Wake Lock (Prevents Screen Auto-Off During Reading)
  // -------------------------------------------------------------------------
  function ensureFallbackWakeVideo() {
    if (state.fallbackVideoEl) return state.fallbackVideoEl;
    const v = document.createElement('video');
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    v.setAttribute('loop', '');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.001;pointer-events:none;left:-10px;top:-10px;';
    v.src = SILENT_KEEPALIVE_MP4;
    document.body.appendChild(v);
    state.fallbackVideoEl = v;
    return v;
  }

  async function requestScreenWakeLock() {
    state.wakeLockWanted = true;
    if ('wakeLock' in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
      try {
        if (!state.wakeLockSentinel || state.wakeLockSentinel.released) {
          state.wakeLockSentinel = await navigator.wakeLock.request('screen');
          state.wakeLockSentinel.addEventListener('release', () => {
            state.wakeLockSentinel = null;
          });
        }
        return;
      } catch {
        // Fallback below
      }
    }
    try {
      const vid = ensureFallbackWakeVideo();
      const p = vid.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Non-fatal
    }
  }

  function releaseScreenWakeLock() {
    state.wakeLockWanted = false;
    if (state.wakeLockSentinel) {
      state.wakeLockSentinel.release().catch(() => {});
      state.wakeLockSentinel = null;
    }
    if (state.fallbackVideoEl) {
      try {
        state.fallbackVideoEl.pause();
      } catch {
        // Ignore
      }
    }
  }

  function installVisibilityHandlers() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (state.wakeLockWanted) requestScreenWakeLock();
        if (state.view === 'reader' && state.bedtimeMode) syncBedtimeAudio();
        // Lightweight throttled 2-device check when returning to app
        if (state.view !== 'gate' && AUTH.isSupabaseMode()) {
          verifyLiveSession(false);
        }
      } else if (document.visibilityState === 'hidden') {
        if (state.fallbackVideoEl) {
          try {
            state.fallbackVideoEl.pause();
          } catch {
            // Ignore
          }
        }
        pauseBedtimeAudio();
      }
    });
  }

  // -------------------------------------------------------------------------
  // Auto Fullscreen on Start Reading + Manual Toggle
  // -------------------------------------------------------------------------
  function getNativeFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function syncFullscreenUI() {
    const isNativeFs = Boolean(getNativeFullscreenElement());
    const active = isNativeFs || state.immersiveMode;

    dom.readerShell.classList.toggle('is-reading-fullscreen', active);
    document.body.classList.toggle('is-tv-fullscreen', active);
    dom.btnFullscreen.setAttribute('aria-pressed', String(active));
    dom.iconFsEnter.classList.toggle('hidden', active);
    dom.iconFsExit.classList.toggle('hidden', !active);
  }

  function enterReadingFullscreen({ manual = false } = {}) {
    state.immersiveMode = true;
    const isStandalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;

    // In installed PWA standalone mode, the browser URL bar is already gone.
    // Skipping native requestFullscreen() on auto-start prevents Android Chrome's
    // "to exit full screen, drag from the top..." security toast from popping up!
    if (isStandalone && !manual) {
      syncFullscreenUI();
      return;
    }

    const root = document.documentElement;
    try {
      if (!getNativeFullscreenElement()) {
        if (typeof root.requestFullscreen === 'function') {
          const p = root.requestFullscreen({ navigationUI: 'hide' });
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (typeof root.webkitRequestFullscreen === 'function') {
          root.webkitRequestFullscreen();
        }
      }
    } catch {
      // Immersive CSS fallback stays active
    }
    syncFullscreenUI();
  }

  function exitReadingFullscreen() {
    state.immersiveMode = false;
    nativeFullscreenActive = false;
    try {
      if (getNativeFullscreenElement()) {
        if (typeof document.exitFullscreen === 'function') {
          const p = document.exitFullscreen();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (typeof document.webkitExitFullscreen === 'function') {
          document.webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore
    }
    syncFullscreenUI();
  }

  function toggleReadingFullscreen() {
    if (getNativeFullscreenElement() || state.immersiveMode) {
      exitReadingFullscreen();
    } else {
      enterReadingFullscreen({ manual: true });
    }
  }

  function installFullscreenListeners() {
    const onFsChange = () => {
      const isNowFs = Boolean(getNativeFullscreenElement());
      if (isNowFs) {
        nativeFullscreenActive = true;
      } else if (nativeFullscreenActive) {
        nativeFullscreenActive = false;
        state.immersiveMode = false;
      }
      syncFullscreenUI();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
  }

  // -------------------------------------------------------------------------
  // Preferences Persistence
  // -------------------------------------------------------------------------
  function loadPreferences() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKeys.prefs);
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (['en-GB', 'ms-MY', 'zh-CN'].includes(prefs.lang)) state.lang = prefs.lang;
      if (['auto', 'manual', 'silent'].includes(prefs.readingMode)) state.readingMode = prefs.readingMode;
      if (typeof prefs.showPinyin === 'boolean') state.showPinyin = prefs.showPinyin;
      if (typeof prefs.showSukuKata === 'boolean') state.showSukuKata = prefs.showSukuKata;
      if (typeof prefs.bedtimeMode === 'boolean') state.bedtimeMode = prefs.bedtimeMode;
    } catch {
      // Ignore
    }
  }

  function savePreferences() {
    try {
      localStorage.setItem(
        CONFIG.storageKeys.prefs,
        JSON.stringify({
          lang: state.lang,
          readingMode: state.readingMode,
          showPinyin: state.showPinyin,
          showSukuKata: state.showSukuKata,
          bedtimeMode: state.bedtimeMode,
        })
      );
    } catch {
      // Ignore
    }
  }

  // -------------------------------------------------------------------------
  // View Switching (Gate -> Age-Categorised Library -> Reader)
  // -------------------------------------------------------------------------
  function showView(viewName) {
    state.view = viewName;
    dom.gateScreen.classList.toggle('hidden', viewName !== 'gate');
    dom.libraryShell.classList.toggle('hidden', viewName !== 'library');
    dom.readerShell.classList.toggle('hidden', viewName !== 'reader');
    if (viewName !== 'reader') {
      document.body.classList.remove('bedtime-mode');
      pauseBedtimeAudio({ resetPosition: true });
    } else {
      syncBedtimeUI();
    }
  }

  function configureGateView({ mode = null, notice = '', expired = false } = {}) {
    const isSb = mode ? mode === 'supabase' : AUTH.isSupabaseMode();

    dom.gateError.textContent = '';
    if (notice) {
      dom.gateNotice.textContent = notice;
      dom.gateNotice.classList.remove('hidden');
    } else {
      dom.gateNotice.textContent = '';
      dom.gateNotice.classList.add('hidden');
    }

    dom.pilotGateForm.classList.add('hidden');
    dom.supabaseAuthPanel.classList.add('hidden');
    dom.expiredPanel.classList.add('hidden');

    if (expired) {
      dom.gateKicker.textContent = 'Subscription Required';
      dom.gateSubtitle.textContent = 'Your family trial has ended. Renew to unlock all trilingual storybooks (Ages 3–12).';
      dom.expiredPanel.classList.remove('hidden');
      if (CONFIG.subscribeUrl) {
        dom.btnSubscribeLink.href = CONFIG.subscribeUrl;
        dom.btnSubscribeLink.classList.remove('hidden');
      } else {
        dom.btnSubscribeLink.classList.add('hidden');
      }
      refreshPaymentClaimUI();
    } else if (isSb) {
      dom.gateKicker.textContent = '7-Day Free Trial • Ages 3–12';
      dom.gateSubtitle.textContent =
        'Sign in with Google to unlock the trilingual bookshelf (up to 2 family devices).';
      dom.supabaseAuthPanel.classList.remove('hidden');
      if (dom.btnGoogleSignin) {
        dom.btnGoogleSignin.disabled = false;
      }
      if (dom.btnGoogleLabel) {
        dom.btnGoogleLabel.textContent = 'Continue with Google';
      }
      if (dom.emailFallbackDetails) {
        dom.emailFallbackDetails.open = false;
      }
      dom.otpEmailForm.classList.remove('hidden');
      dom.otpVerifyForm.classList.add('hidden');
      dom.gateFoot.textContent = `© TigaTales™ • Created by ${CONFIG.creatorName}`;
    } else {
      dom.gateKicker.textContent = 'Pilot Library • Ages 3–12';
      dom.gateSubtitle.textContent =
        'Graded storybooks in UK English, Bahasa Malaysia, and Mandarin. Parents, enter your access code.';
      dom.pilotGateForm.classList.remove('hidden');
      dom.gateFoot.textContent = `© TigaTales™ • Created by ${CONFIG.creatorName}`;
    }

    showView('gate');
  }

  async function verifyLiveSession(force = false) {
    const res = await AUTH.checkSession({ force });
    if (res.authorized) {
      if (!res.throttled && !res.offlineFallback) {
        state.account = res;
        // If user's subscription became active, clear any pending 24h verification claim!
        if (res.subscriptionStatus === 'active' && state.paymentClaim) {
          AUTH.clearPaymentClaim();
          state.paymentClaim = null;
          stopClaimCountdown();
        }
        syncAccountPill();
      }
      return true;
    }

    stopAudio();
    pauseBedtimeAudio();
    exitReadingFullscreen();
    releaseScreenWakeLock();

    if (res.reason === 'device_limit_kicked') {
      configureGateView({
        mode: 'supabase',
        notice:
          'You were signed out because your account was opened on a 3rd device (maximum 2 family devices at once). Sign in again anytime.',
      });
    } else if (res.reason === 'subscription_expired') {
      state.account = res;
      state.paymentClaim = await AUTH.loadPaymentClaim();
      configureGateView({ mode: 'supabase', expired: true });
    } else {
      configureGateView();
    }
    return false;
  }

  function syncAccountPill() {
    if (!state.account) return;
    if (state.account.mode === 'supabase') {
      const label = state.account.planName || 'Trial';
      const devs = `${state.account.activeDevices || 1}/${state.account.maxDevices || 2}`;
      dom.accountStatusPill.textContent = `${label} • ${devs}`;
    } else {
      dom.accountStatusPill.textContent = 'Pilot • Account';
    }
  }

  // -------------------------------------------------------------------------
  // Age-Categorised Bookshelf Rendering (Ages 3–12 + Per-Language Dates)
  // -------------------------------------------------------------------------
  function formatShortCompletionDate(isoDate) {
    if (!isoDate) return '';
    try {
      const parts = String(isoDate).split('-').map(Number);
      if (parts.length !== 3) return isoDate;
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const locale = state.lang === 'zh-CN' ? 'zh-CN' : state.lang === 'ms-MY' ? 'ms-MY' : 'en-GB';
      return new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }).format(d);
    } catch {
      return isoDate;
    }
  }

  async function loadCatalog() {
    if (state.catalog) return state.catalog;
    const res = await fetch(CONFIG.catalogUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Could not load catalog (${res.status})`);
    state.catalog = await res.json();
    return state.catalog;
  }

  function syncLibraryLangButtons() {
    dom.libLangButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === state.lang));
    });
    document.documentElement.lang = state.lang;
  }

  function renderLibrary({ toast = '' } = {}) {
    if (!state.catalog) return;
    const t = UI_STRINGS[state.lang];

    syncLibraryLangButtons();
    syncAccountPill();

    dom.libraryHeading.textContent = t.libraryHeading;
    dom.librarySub.textContent = t.librarySub;
    if (dom.libraryCreatorByline) {
      dom.libraryCreatorByline.textContent = t.createdBy(CONFIG.creatorName);
    }

    if (toast) {
      dom.libraryToast.textContent = toast;
      dom.libraryToast.classList.remove('hidden');
    } else {
      dom.libraryToast.classList.add('hidden');
    }

    // Age Filter Tabs (All Ages 3–12, 3–4, 4–6, 7–9, 10–12)
    dom.ageFilterBar.innerHTML = '';
    state.catalog.ageGroups.forEach((group) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'age-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(group.id === state.selectedAge));
      btn.textContent = group.label[state.lang] || group.label['en-GB'];
      btn.addEventListener('click', () => {
        state.selectedAge = group.id;
        renderLibrary();
      });
      dom.ageFilterBar.appendChild(btn);
    });

    // Filtered Books Grid
    const books = state.catalog.books.filter(
      (b) => state.selectedAge === 'all' || b.ageGroup === state.selectedAge
    );

    const langBadgeMeta = [
      { code: 'en-GB', label: 'EN' },
      { code: 'ms-MY', label: 'BM' },
      { code: 'zh-CN', label: '中文' },
    ];

    dom.bookshelfGrid.innerHTML = '';
    books.forEach((book, bookIdx) => {
      const isAvail = book.status === 'available';
      const prog = state.progressMap[book.id] || { lastPage: 0, completed: false, completedLangs: {} };
      const completedLangs = prog.completedLangs || {};

      const card = document.createElement('article');
      card.className = `book-tile ${isAvail ? 'is-available' : 'is-coming-soon'}`;

      const cover = document.createElement('div');
      cover.className = 'book-tile-cover protected-media';
      if (!isAvail && book.coverTint) {
        cover.style.background = book.coverTint;
      }

      const badges = document.createElement('div');
      badges.className = 'book-tile-badges';
      const ageBadge = document.createElement('span');
      ageBadge.className = 'tile-badge';
      const groupObj = state.catalog.ageGroups.find((g) => g.id === book.ageGroup);
      ageBadge.textContent = (groupObj && groupObj.label && groupObj.label[state.lang]) || book.ageBadge;
      const rightBadge = document.createElement('span');
      rightBadge.className = `tile-badge ${isAvail ? 'level-badge' : 'soon-badge'}`;
      rightBadge.textContent = isAvail ? book.level : t.comingSoon;
      badges.append(ageBadge, rightBadge);
      cover.appendChild(badges);

      if (isAvail && book.coverImage) {
        const img = document.createElement('img');
        img.src = CONFIG.resolveMediaUrl(book.coverImage);
        img.alt = book.title[state.lang] || book.title['en-GB'];
        img.draggable = false;
        if (bookIdx >= 2) {
          img.loading = 'lazy';
        }
        const shield = document.createElement('div');
        shield.className = 'media-shield';
        cover.append(img, shield);
      } else {
        const ph = document.createElement('div');
        ph.className = 'book-tile-placeholder';
        ph.setAttribute('aria-hidden', 'true');
        ph.textContent = book.emoji || '📚';
        cover.appendChild(ph);
      }

      const body = document.createElement('div');
      body.className = 'book-tile-body';

      if (book.subject) {
        const subj = document.createElement('span');
        subj.className = 'book-subject-pill';
        subj.textContent = book.subject[state.lang] || book.subject['en-GB'];
        body.appendChild(subj);
      }

      const title = document.createElement('h2');
      title.className = 'book-tile-title';
      title.textContent = book.title[state.lang] || book.title['en-GB'];

      const desc = document.createElement('p');
      desc.className = 'book-tile-desc';
      desc.textContent = book.description[state.lang] || book.description['en-GB'];

      const creatorEl = document.createElement('p');
      creatorEl.className = 'book-creator-credit';
      creatorEl.textContent = t.createdBy(book.creator || CONFIG.creatorName);

      // Per-language completion indicators & completion dates (EN / BM / 中文)
      const langStrip = document.createElement('div');
      langStrip.className = 'lang-progress-strip';
      langStrip.setAttribute('aria-label', 'Language completion status');
      langBadgeMeta.forEach(({ code, label }) => {
        const doneDate = completedLangs[code];
        const chip = document.createElement('span');
        chip.className = `lang-prog-chip${doneDate ? ' is-done' : ''}`;
        chip.textContent = doneDate ? `${label} ✓ ${formatShortCompletionDate(doneDate)}` : `${label} —`;
        chip.title = doneDate ? `Completed in ${label} on ${doneDate}` : `Not yet finished in ${label}`;
        langStrip.appendChild(chip);
      });

      const footer = document.createElement('div');
      footer.className = 'book-tile-footer';

      const progressTag = document.createElement('span');
      progressTag.className = 'book-progress-tag';
      const doneCount = Object.keys(completedLangs).length;
      if (isAvail) {
        if (doneCount === 3) {
          progressTag.textContent = `★ 3/3 ${t.completed}`;
        } else if (doneCount > 0) {
          progressTag.textContent = `✓ ${doneCount}/3 ${t.completed}`;
        } else if (prog.lastPage > 0) {
          progressTag.textContent = t.continueAt(prog.lastPage);
        } else {
          progressTag.textContent = t.pagesCount(book.pageCount);
        }
      } else {
        progressTag.textContent = `${book.level} • ${t.pagesCount(book.pageCount)}`;
      }

      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'book-open-cta';
      cta.disabled = !isAvail;
      cta.textContent = isAvail ? t.readNow : t.comingSoon;

      if (isAvail) {
        const openHandler = (e) => {
          e.stopPropagation();
          unlockAudioOnGesture();
          openBook(book);
        };
        cta.addEventListener('click', openHandler);
        card.addEventListener('click', openHandler);
      }

      footer.append(progressTag, cta);
      body.append(title, desc, creatorEl, langStrip);

      // Show synchronized "Covered in Class" pill strictly for the active child
      const activeNotesByChild =
        state.tuitionUpdates && state.tuitionUpdates.bookClassNotesByChild;
      const activeChildMap =
        activeNotesByChild && state.activeChildId
          ? activeNotesByChild[state.activeChildId]
          : null;
      const classNote =
        (activeChildMap && activeChildMap[book.id]) ||
        (!activeNotesByChild &&
          state.children.length <= 1 &&
          state.tuitionUpdates &&
          state.tuitionUpdates.bookClassNotes &&
          state.tuitionUpdates.bookClassNotes[book.id]);
      if (classNote) {
        const chip = document.createElement('span');
        chip.className = 'book-class-chip';
        const dShort = formatShortCompletionDate(classNote.session_date);
        const prefix =
          state.lang === 'ms-MY' ? 'Kelas' : state.lang === 'zh-CN' ? '课堂' : 'Class';
        const wbSuffix = classNote.workbook_status ? ` • ${classNote.workbook_status}` : '';
        chip.textContent = `${prefix} ${dShort}${wbSuffix}`;
        const tipParts = [];
        if (classNote.teacher_name) tipParts.push(classNote.teacher_name);
        if (classNote.student_note) tipParts.push(classNote.student_note);
        if (classNote.lesson_notes) tipParts.push(classNote.lesson_notes);
        if (tipParts.length) chip.title = tipParts.join(' — ');
        body.appendChild(chip);
      }

      body.append(footer);
      card.append(cover, body);
      dom.bookshelfGrid.appendChild(card);
    });
  }

  function formatTuitionHistoryLine(sess) {
    const dShort = formatShortCompletionDate(sess.session_date);
    const att = sess.present ? 'Present' : 'Absent';
    const parts = [dShort, att];
    if (sess.book_title) parts.push(sess.book_title);
    if (sess.workbook_status) parts.push(`Workbook: ${sess.workbook_status}`);
    if (sess.student_note) parts.push(`“${sess.student_note}”`);
    else if (sess.lesson_notes) parts.push(sess.lesson_notes);
    return parts.join(' • ');
  }

  function getActiveChild() {
    if (!Array.isArray(state.children) || !state.children.length) return null;
    return state.children.find((c) => c.id === state.activeChildId) || state.children[0];
  }

  async function resolveCurrentUid() {
    if (!AUTH.isSupabaseMode()) return 'pilot';
    try {
      const u = await AUTH.getSessionUser();
      return (u && u.id) || 'supabase';
    } catch {
      return 'supabase';
    }
  }

  function syncChildSwitcherPill() {
    const active = getActiveChild();
    if (!dom.btnChildSwitcher) return;
    if (!active) {
      dom.btnChildSwitcher.classList.add('hidden');
      return;
    }
    dom.btnChildSwitcher.classList.remove('hidden');
    if (dom.childPillAvatar) dom.childPillAvatar.textContent = active.avatar_emoji || '🦁';
    if (dom.childPillName) dom.childPillName.textContent = active.child_name || 'Reader 1';
    dom.btnChildSwitcher.title = `${active.child_name} (Ages ${active.age_group})`;
  }

  function getEnrollmentsForActiveChild() {
    const data = state.tuitionUpdates;
    if (!data || !data.enrolled || !Array.isArray(data.enrollments) || !data.enrollments.length) {
      return [];
    }
    if (!state.activeChildId) return data.enrollments;
    const matched = data.enrollments.filter(
      (e) => e.child_id && e.child_id === state.activeChildId
    );
    if (matched.length) return matched;
    // Legacy single-child account fallback where child_id wasn't linked yet
    if (state.children.length <= 1 && data.enrollments.every((e) => !e.child_id)) {
      return data.enrollments;
    }
    return [];
  }

  function getSessionsForEnrollment(enr) {
    const data = state.tuitionUpdates;
    if (!data || !Array.isArray(data.recentSessions)) return [];
    return data.recentSessions.filter((s) => {
      if (s.enrollment_id && enr.id) return s.enrollment_id === enr.id;
      if (s.child_id && enr.child_id) return s.child_id === enr.child_id;
      return !s.enrollment_id && !s.child_id;
    });
  }

  function renderTuitionBanner() {
    if (!dom.tuitionSyncBanner) return;
    const activeEnrollments = getEnrollmentsForActiveChild();
    if (!activeEnrollments.length) {
      dom.tuitionSyncBanner.classList.add('hidden');
      dom.tuitionSyncBanner.innerHTML = '';
      return;
    }

    const enr = activeEnrollments[0];
    const sessions = getSessionsForEnrollment(enr);
    const progLabel = enr.programme_type === 'tuition_2x' ? '2×/Week • 90m' : '1×/Week • 90m';

    dom.tuitionSyncBanner.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'tuition-sync-head';
    const titleEl = document.createElement('div');
    titleEl.className = 'tuition-sync-title';
    titleEl.textContent = enr.student_name ? `${enr.student_name}'s Tuition Class` : 'Tuition Class Updates';
    const pill = document.createElement('span');
    pill.className = 'tuition-sync-pill';
    pill.textContent = progLabel;
    titleEl.appendChild(pill);
    const meta = document.createElement('span');
    meta.className = 'tuition-sync-meta';
    meta.textContent = [enr.class_name, enr.schedule_label, enr.teacher_name].filter(Boolean).join(' • ');
    head.append(titleEl, meta);
    dom.tuitionSyncBanner.appendChild(head);

    if (sessions.length) {
      const latest = document.createElement('div');
      latest.className = 'tuition-sync-latest';
      latest.textContent = `Latest Class: ${formatTuitionHistoryLine(sessions[0])}`;
      dom.tuitionSyncBanner.appendChild(latest);

      if (sessions.length > 1) {
        const det = document.createElement('details');
        det.className = 'tuition-sync-details';
        const sum = document.createElement('summary');
        sum.textContent = `View recent classes (${sessions.length})`;
        det.appendChild(sum);
        const ul = document.createElement('ul');
        ul.className = 'tuition-history-list';
        sessions.slice(0, 6).forEach((s) => {
          const li = document.createElement('li');
          li.className = 'tuition-history-item';
          li.textContent = formatTuitionHistoryLine(s);
          ul.appendChild(li);
        });
        det.appendChild(ul);
        dom.tuitionSyncBanner.appendChild(det);
      }
    } else {
      const empty = document.createElement('div');
      empty.className = 'tuition-sync-meta';
      empty.textContent = 'Connected to your teacher. Class notes and book progress will appear here after each lesson.';
      dom.tuitionSyncBanner.appendChild(empty);
    }

    dom.tuitionSyncBanner.classList.remove('hidden');
  }

  function renderAcctTuitionCard() {
    if (!dom.acctTuitionCard) return;
    const data = state.tuitionUpdates;
    if (!data || !data.enrolled || !Array.isArray(data.enrollments) || !data.enrollments.length) {
      dom.acctTuitionCard.classList.add('hidden');
      dom.acctTuitionCard.innerHTML = '';
      return;
    }

    dom.acctTuitionCard.innerHTML = '';
    const h = document.createElement('h3');
    h.textContent =
      data.enrollments.length > 1
        ? `Tuition Enrolments (${data.enrollments.length} Children)`
        : `Tuition Enrolment • ${data.enrollments[0].student_name || 'Student'}`;
    dom.acctTuitionCard.appendChild(h);

    data.enrollments.forEach((enr) => {
      const block = document.createElement('div');
      block.className = 'acct-tuition-child-block';

      if (data.enrollments.length > 1) {
        const cHead = document.createElement('div');
        cHead.className = 'acct-tuition-child-head';
        cHead.textContent = `${enr.avatar_emoji || '🦁'} ${enr.student_name || 'Student'} (${enr.age_group || '4-6'})`;
        block.appendChild(cHead);
      }

      const info = document.createElement('div');
      info.className = 'tuition-sync-meta';
      const prog = enr.programme_type === 'tuition_2x' ? '2×/Week 90m' : '1×/Week 90m';
      info.textContent = [prog, enr.class_name, enr.schedule_label, enr.teacher_name]
        .filter(Boolean)
        .join(' • ');
      block.appendChild(info);

      const sessions = getSessionsForEnrollment(enr);
      if (sessions.length) {
        const ul = document.createElement('ul');
        ul.className = 'tuition-history-list';
        sessions.slice(0, 4).forEach((s) => {
          const li = document.createElement('li');
          li.className = 'tuition-history-item';
          li.textContent = formatTuitionHistoryLine(s);
          ul.appendChild(li);
        });
        block.appendChild(ul);
      } else {
        const empty = document.createElement('div');
        empty.className = 'tuition-sync-meta';
        empty.textContent = 'No class sessions recorded yet.';
        block.appendChild(empty);
      }
      dom.acctTuitionCard.appendChild(block);
    });

    dom.acctTuitionCard.classList.remove('hidden');
  }

  function renderChildSwitcherDialog() {
    const t = UI_STRINGS[state.lang] || UI_STRINGS['en-GB'];
    if (dom.childDialogTitle) {
      dom.childDialogTitle.textContent =
        state.childFormMode === 'form'
          ? (dom.childFormId && dom.childFormId.value ? t.editChildTitle : t.addChildTitle)
          : t.whoIsReading;
    }
    if (dom.childDialogSub) {
      dom.childDialogSub.textContent = t.whoIsReadingSub;
      dom.childDialogSub.classList.toggle('hidden', state.childFormMode === 'form');
    }
    if (dom.childPickerView) dom.childPickerView.classList.toggle('hidden', state.childFormMode === 'form');
    if (dom.childFormView) dom.childFormView.classList.toggle('hidden', state.childFormMode !== 'form');
    if (dom.btnChildFormSave) dom.btnChildFormSave.textContent = t.saveChild;
    if (dom.btnChildFormCancel) dom.btnChildFormCancel.textContent = t.cancelChild;
    if (dom.btnChildFormDelete) dom.btnChildFormDelete.textContent = t.removeChild;
    if (dom.btnAddChildOpen) {
      const atMax = state.children.length >= 6;
      dom.btnAddChildOpen.disabled = atMax;
      dom.btnAddChildOpen.textContent = atMax ? t.maxChildrenNote : t.addChild;
    }

    if (!dom.childCardsGrid) return;
    dom.childCardsGrid.innerHTML = '';
    state.children.forEach((child) => {
      const isActive = child.id === state.activeChildId;
      const card = document.createElement('div');
      card.className = `child-card${isActive ? ' is-active' : ''}`;

      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'child-card-pick';
      pickBtn.setAttribute('aria-pressed', String(isActive));
      if (isActive) pickBtn.setAttribute('autofocus', '');

      const emoji = document.createElement('span');
      emoji.className = 'child-card-emoji';
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = child.avatar_emoji || '🦁';

      const name = document.createElement('span');
      name.className = 'child-card-name';
      name.textContent = child.child_name;

      const meta = document.createElement('span');
      meta.className = 'child-card-meta';
      meta.textContent = isActive
        ? `${t.agesPrefix(child.age_group)} • ${t.childActiveLabel}`
        : t.agesPrefix(child.age_group);

      pickBtn.append(emoji, name, meta);
      pickBtn.addEventListener('click', () => selectActiveChild(child.id));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'child-card-edit';
      editBtn.textContent = t.editChild;
      editBtn.setAttribute('aria-label', `${t.editChild} ${child.child_name}`);
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openChildForm(child);
      });

      card.append(pickBtn, editBtn);
      dom.childCardsGrid.appendChild(card);
    });
  }

  function openChildForm(child = null) {
    state.childFormMode = 'form';
    if (dom.childFormId) dom.childFormId.value = child ? child.id : '';
    if (dom.childNameInput) {
      dom.childNameInput.value = child ? child.child_name : '';
      dom.childNameInput.removeAttribute('aria-invalid');
    }
    if (dom.childFormError) dom.childFormError.textContent = '';

    const targetAge = (child && child.age_group) || '4-6';
    const ageRadio = dom.childProfileForm
      ? dom.childProfileForm.querySelector(`input[name="age_group"][value="${targetAge}"]`)
      : null;
    if (ageRadio) ageRadio.checked = true;

    const avatars = ['🦁', '🐼', '🦊', '🐰', '🦉', '🐢', '🦋', '🦖'];
    const defaultAv = avatars[state.children.length % avatars.length];
    const targetEmoji = (child && child.avatar_emoji) || defaultAv;
    const avRadio = dom.childProfileForm
      ? dom.childProfileForm.querySelector(`input[name="avatar_emoji"][value="${targetEmoji}"]`)
      : null;
    if (avRadio) avRadio.checked = true;

    if (dom.btnChildFormDelete) {
      const canDelete = Boolean(child && state.children.length > 1);
      dom.btnChildFormDelete.classList.toggle('hidden', !canDelete);
    }

    renderChildSwitcherDialog();
    if (dom.childNameInput) dom.childNameInput.focus();
  }

  function openChildSwitcherDialog({ editChild = null } = {}) {
    if (!dom.childDialog) return;
    if (editChild) {
      openChildForm(editChild);
    } else {
      state.childFormMode = 'picker';
      renderChildSwitcherDialog();
    }
    state.childDialogOpen = true;
    if (!dom.childDialog.open) {
      try {
        dom.childDialog.showModal();
      } catch {
        dom.childDialog.setAttribute('open', '');
      }
      pushNavState({ view: 'child-switcher' });
    }
  }

  let closingChildFromPopState = false;

  function closeChildSwitcherDialog({ fromPopState = false } = {}) {
    if (!dom.childDialog) return;
    state.childDialogOpen = false;
    state.childFormMode = 'picker';
    closingChildFromPopState = Boolean(fromPopState);
    if (dom.childDialog.open) {
      dom.childDialog.close();
      return;
    }
    if (!closingChildFromPopState && window.history.state && window.history.state.view === 'child-switcher') {
      try {
        ignoreNextPopState = true;
        window.history.back();
      } catch {
        ignoreNextPopState = false;
      }
    }
    closingChildFromPopState = false;
  }

  async function selectActiveChild(childId) {
    const target = state.children.find((c) => c.id === childId);
    if (!target) return;
    try {
      sessionStorage.setItem('tkr_child_picked_session_v1', '1');
    } catch {
      // Ignore
    }
    const uid = await resolveCurrentUid();
    state.activeChildId = target.id;
    AUTH.setActiveChildId(uid, target.id);
    syncChildSwitcherPill();

    // Auto-select matching age shelf when switching kids
    if (state.catalog && Array.isArray(state.catalog.ageGroups)) {
      const valid = state.catalog.ageGroups.some((g) => g.id === target.age_group);
      state.selectedAge = valid ? target.age_group : 'all';
    }

    state.progressMap = await AUTH.loadAllProgress(state.activeChildId);
    renderTuitionBanner();
    const t = UI_STRINGS[state.lang] || UI_STRINGS['en-GB'];
    renderLibrary({ toast: t.childSwitchToast(target.child_name) });
    closeChildSwitcherDialog();
  }

  async function openLibrary({ toast = '', fromPopState = false } = {}) {
    stopAudio();
    pauseBedtimeAudio();
    exitReadingFullscreen();
    releaseScreenWakeLock();
    showView('library');
    if (!fromPopState) {
      pushNavState({ view: 'library' }, true);
    }

    try {
      await loadCatalog();

      const uid = await resolveCurrentUid();
      state.children = await AUTH.loadChildProfiles();
      const savedChildId = AUTH.getActiveChildId(uid);
      const validSaved = state.children.find((c) => c.id === savedChildId);
      const chosen = validSaved || state.children.find((c) => c.is_default) || state.children[0] || null;
      state.activeChildId = chosen ? chosen.id : '';
      if (chosen) AUTH.setActiveChildId(uid, chosen.id);
      syncChildSwitcherPill();

      state.progressMap = await AUTH.loadAllProgress(state.activeChildId || null);
      state.paymentClaim = await AUTH.loadPaymentClaim();
      state.tuitionUpdates = typeof AUTH.loadTuitionUpdates === 'function'
        ? await AUTH.loadTuitionUpdates()
        : null;
      renderTuitionBanner();
      renderLibrary({ toast });
      if (dom.btnAdminConsole) {
        AUTH.checkIsAdmin().then((isAdmin) => {
          dom.btnAdminConsole.classList.toggle('hidden', !isAdmin);
        });
      }
      if (dom.btnTeacherPortal) {
        AUTH.checkIsTeacher().then((isTeacher) => {
          dom.btnTeacherPortal.classList.toggle('hidden', !isTeacher);
        });
      }

      // Support 1-click Teacher Portal classroom projector launch (?classroom=1&book=<id>)
      if (state.pendingClassroomBook && state.catalog && Array.isArray(state.catalog.books)) {
        const targetId = state.pendingClassroomBook;
        state.pendingClassroomBook = '';
        const targetBook = state.catalog.books.find(
          (b) => b.id === targetId && b.status === 'available'
        );
        if (targetBook) {
          state.readingMode = 'manual';
          syncHeaderControls();
          if (dom.btnBackTeacher) {
            dom.btnBackTeacher.classList.toggle('hidden', !state.classroomMode);
          }
          await openBook(targetBook);
          return;
        }
      }

      // Automatically prompt "Who is reading?" once per session for multi-child families
      let pickedThisSession = false;
      try {
        pickedThisSession = sessionStorage.getItem('tkr_child_picked_session_v1') === '1';
      } catch {
        pickedThisSession = true;
      }
      if (!state.classroomMode && state.children.length >= 2 && !pickedThisSession) {
        openChildSwitcherDialog();
      }
    } catch (err) {
      dom.bookshelfGrid.innerHTML = `<p class="gate-error">Could not load library. Please refresh.</p>`;
      console.error(err);
    }
  }

  // -------------------------------------------------------------------------
  // Mobile Audio Unlock & Continuous Bedtime Web Audio Engine
  // Uses a single decoded Web Audio API AudioBufferSourceNode + GainNode so
  // switching pages on Android Chrome / iOS Safari NEVER triggers AudioFocus
  // interruption or restarts the music, while smoothly ducking under voice.
  // -------------------------------------------------------------------------
  const bgm = {
    ctx: null,
    gainNode: null,
    buffer: null,
    loadingPromise: null,
    source: null,
    isPlaying: false,
    isStarting: false,
    offsetSec: 0,
    startedAtCtx: 0,
    useHtmlFallback: false,
  };

  function ensureBedtimeAudioContext() {
    if (bgm.useHtmlFallback) return null;
    if (bgm.ctx && bgm.gainNode) return bgm.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      bgm.useHtmlFallback = true;
      return null;
    }
    try {
      bgm.ctx = new AudioCtx();
      bgm.gainNode = bgm.ctx.createGain();
      bgm.gainNode.gain.value = 0.0001;
      bgm.gainNode.connect(bgm.ctx.destination);
      return bgm.ctx;
    } catch {
      bgm.useHtmlFallback = true;
      return null;
    }
  }

  function unlockAudioOnGesture() {
    requestScreenWakeLock();
    // Always resume Web Audio context on gesture so continuous bedtime music never stalls
    if (bgm.ctx && bgm.ctx.state === 'suspended') {
      bgm.ctx.resume().catch(() => {});
    }
    if (state.bedtimeMode && state.view === 'reader' && !bgm.isPlaying && !bgm.isStarting) {
      syncBedtimeAudio();
    }
    if (state.audioUnlocked) return;
    state.audioUnlocked = true;
    ensureBedtimeAudioContext();
    if (bgm.ctx && bgm.ctx.state === 'suspended') {
      bgm.ctx.resume().catch(() => {});
    }
    try {
      dom.audio.muted = true;
      dom.audio.src = CONFIG.resolveCoverAudioUrl(state.lang, state.story || state.currentBookMeta);
      const p = dom.audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          dom.audio.pause();
          dom.audio.currentTime = 0;
          dom.audio.muted = false;
        }).catch(() => {
          dom.audio.muted = false;
        });
      } else {
        dom.audio.muted = false;
      }
    } catch {
      dom.audio.muted = false;
    }
  }

  function decodeAudioDataCompat(ctx, arrayBuffer) {
    return new Promise((resolve, reject) => {
      try {
        const res = ctx.decodeAudioData(
          arrayBuffer,
          (decoded) => resolve(decoded),
          (err) => reject(err)
        );
        if (res && typeof res.then === 'function') {
          res.then(resolve).catch(reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function loadBedtimeBuffer() {
    if (bgm.buffer) return Promise.resolve(bgm.buffer);
    if (bgm.loadingPromise) return bgm.loadingPromise;
    const srcUrl = CONFIG.resolveMediaUrl(CONFIG.bedtimeMusic.path);
    bgm.loadingPromise = fetch(srcUrl)
      .then((resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return resp.arrayBuffer();
      })
      .then((arrBuf) => {
        const ctx = ensureBedtimeAudioContext();
        if (!ctx) return null;
        return decodeAudioDataCompat(ctx, arrBuf);
      })
      .then((decoded) => {
        bgm.buffer = decoded;
        return decoded;
      })
      .catch(() => {
        bgm.useHtmlFallback = true;
        bgm.loadingPromise = null;
        return null;
      });
    return bgm.loadingPromise;
  }

  function syncBedtimeUI() {
    const active = Boolean(state.bedtimeMode && state.view === 'reader');
    document.body.classList.toggle('bedtime-mode', active);
    if (dom.btnBedtime) {
      dom.btnBedtime.setAttribute('aria-pressed', String(state.bedtimeMode));
    }
  }

  function duckBedtimeAudio(isSpeaking) {
    if (!CONFIG.bedtimeMusic) return;
    const targetVol = isSpeaking
      ? CONFIG.bedtimeMusic.duckedVolume
      : CONFIG.bedtimeMusic.idleVolume;

    if (bgm.ctx && bgm.gainNode && !bgm.useHtmlFallback) {
      try {
        const now = bgm.ctx.currentTime;
        bgm.gainNode.gain.cancelScheduledValues(now);
        // Smooth 250ms volume glide — works identically on Android Chrome AND iOS Safari
        bgm.gainNode.gain.setTargetAtTime(targetVol, now, 0.25);
        if (bgm.isPlaying && bgm.ctx.state === 'suspended') {
          bgm.ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore
      }
      return;
    }

    if (!dom.bedtimeAudio) return;
    try {
      dom.bedtimeAudio.volume = targetVol;
    } catch {
      // iOS ignores programmatic volume safely; audio is already mastered softly (-14 dB)
    }
  }

  async function syncBedtimeAudio() {
    syncBedtimeUI();
    if (!CONFIG.bedtimeMusic) return;

    if (!state.bedtimeMode || state.view !== 'reader') {
      pauseBedtimeAudio({ resetPosition: state.view !== 'reader' });
      return;
    }

    // Primary path: Continuous Web Audio API looping buffer (never restarts on page flip)
    const ctx = !bgm.useHtmlFallback ? ensureBedtimeAudioContext() : null;
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      // Already playing continuously — NEVER recreate or restart the source!
      if (bgm.isPlaying && bgm.source) {
        duckBedtimeAudio(state.isPlaying);
        return;
      }

      if (bgm.isStarting) return;
      bgm.isStarting = true;
      try {
        const buffer = await loadBedtimeBuffer();
        bgm.isStarting = false;
        // Re-verify state after async fetch/decode in case user toggled off or exited reader
        if (!state.bedtimeMode || state.view !== 'reader') return;
        if (bgm.isPlaying && bgm.source) return;

        if (buffer && bgm.ctx && bgm.gainNode) {
          if (bgm.ctx.state === 'suspended') {
            bgm.ctx.resume().catch(() => {});
          }
          const src = bgm.ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          src.loopStart = 0;
          src.loopEnd = buffer.duration;
          src.connect(bgm.gainNode);

          const dur = buffer.duration || 32;
          const safeOffset = (((bgm.offsetSec || 0) % dur) + dur) % dur;
          const now = bgm.ctx.currentTime;
          const targetVol = state.isPlaying
            ? CONFIG.bedtimeMusic.duckedVolume
            : CONFIG.bedtimeMusic.idleVolume;

          bgm.gainNode.gain.cancelScheduledValues(now);
          bgm.gainNode.gain.setValueAtTime(0.0001, now);
          bgm.gainNode.gain.setTargetAtTime(targetVol, now, 0.35);

          src.start(0, safeOffset);
          bgm.source = src;
          bgm.startedAtCtx = now;
          bgm.isPlaying = true;
          return;
        }
      } catch {
        bgm.isStarting = false;
        bgm.useHtmlFallback = true;
      }
    }

    // Safe HTML <audio> fallback (only if Web Audio API is unsupported)
    if (!dom.bedtimeAudio) return;
    const srcUrl = CONFIG.resolveMediaUrl(CONFIG.bedtimeMusic.path);
    if (!dom.bedtimeAudio.dataset.loadedSrc) {
      dom.bedtimeAudio.src = srcUrl;
      dom.bedtimeAudio.dataset.loadedSrc = srcUrl;
      dom.bedtimeAudio.loop = true;
    }
    duckBedtimeAudio(state.isPlaying);
    if (dom.bedtimeAudio.paused) {
      const p = dom.bedtimeAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function pauseBedtimeAudio({ resetPosition = false } = {}) {
    if (bgm.isPlaying && bgm.source && bgm.ctx) {
      const elapsed = Math.max(0, bgm.ctx.currentTime - bgm.startedAtCtx);
      const dur = (bgm.buffer && bgm.buffer.duration) || 32;
      bgm.offsetSec = resetPosition ? 0 : (bgm.offsetSec + elapsed) % dur;

      const oldSrc = bgm.source;
      bgm.source = null;
      bgm.isPlaying = false;

      try {
        const now = bgm.ctx.currentTime;
        if (bgm.gainNode) {
          bgm.gainNode.gain.cancelScheduledValues(now);
          bgm.gainNode.gain.setTargetAtTime(0.0001, now, 0.05);
        }
        setTimeout(() => {
          try {
            oldSrc.stop();
            oldSrc.disconnect();
          } catch {
            // Already stopped
          }
        }, 160);
      } catch {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
        } catch {
          // Ignore
        }
      }
    } else if (resetPosition) {
      bgm.offsetSec = 0;
    }

    if (dom.bedtimeAudio) {
      try {
        dom.bedtimeAudio.pause();
        if (resetPosition) dom.bedtimeAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
  }

  function toggleBedtimeMode() {
    unlockAudioOnGesture();
    state.bedtimeMode = !state.bedtimeMode;
    savePreferences();
    syncBedtimeAudio();
  }

  function clearAutoFlipTimer() {
    if (state.autoFlipTimer !== null) {
      clearTimeout(state.autoFlipTimer);
      state.autoFlipTimer = null;
    }
    dom.autoFlipBar.classList.remove('running');
  }

  function stopAudio() {
    state.playbackNonce += 1;
    clearAutoFlipTimer();
    state.isPlaying = false;
    state.activeWordPlayback = false;
    state.autoplayBlocked = false;
    try {
      dom.audio.pause();
      dom.audio.currentTime = 0;
    } catch {
      // Ignore
    }
    duckBedtimeAudio(false);
    syncPlayButtonUI();
    clearSpeakingHighlights();
  }

  function clearSpeakingHighlights() {
    document.querySelectorAll('.speaking').forEach((el) => el.classList.remove('speaking'));
  }

  function playAudioUrl(url, { isWord = false, highlightEl = null, allowAutoFlip = false } = {}) {
    stopAudio();
    const myNonce = state.playbackNonce;
    state.activeWordPlayback = isWord;

    if (highlightEl) {
      highlightEl.classList.add('speaking');
    }

    dom.audio.muted = false;
    dom.audio.src = url;
    dom.audio.load();

    const playPromise = dom.audio.play();
    state.isPlaying = true;
    state.autoplayBlocked = false;
    duckBedtimeAudio(true);
    syncPlayButtonUI();

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch((err) => {
        if (state.playbackNonce !== myNonce) return;
        state.isPlaying = false;
        duckBedtimeAudio(false);
        clearSpeakingHighlights();
        if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
          state.autoplayBlocked = true;
        }
        syncPlayButtonUI();
      });
    }

    dom.audio.onended = () => {
      if (state.playbackNonce !== myNonce) return;
      state.isPlaying = false;
      state.activeWordPlayback = false;
      duckBedtimeAudio(false);
      clearSpeakingHighlights();
      syncPlayButtonUI();

      if (allowAutoFlip && state.readingMode === 'auto' && !isWord) {
        const lastIndex = getTotalSlides() - 1;
        if (state.pageIndex >= 1 && state.pageIndex < lastIndex) {
          scheduleAutoFlip();
        }
      }
    };

    dom.audio.onerror = () => {
      if (state.playbackNonce !== myNonce) return;
      state.isPlaying = false;
      state.activeWordPlayback = false;
      duckBedtimeAudio(false);
      clearSpeakingHighlights();
      syncPlayButtonUI();
    };
  }

  function scheduleAutoFlip() {
    clearAutoFlipTimer();
    void dom.autoFlipBar.offsetWidth;
    dom.autoFlipBar.classList.add('running');

    state.autoFlipTimer = setTimeout(() => {
      state.autoFlipTimer = null;
      dom.autoFlipBar.classList.remove('running');
      if (state.readingMode === 'auto' && state.pageIndex < getTotalSlides() - 1) {
        goToPage(state.pageIndex + 1, { triggeredByAutoFlip: true });
      }
    }, CONFIG.autoFlipDelayMs);
  }

  function playCurrentStoryPage(forcePlay = false) {
    if (!state.story) return;
    if (state.pageIndex < 1 || state.pageIndex > state.story.pages.length) return;
    if (!forcePlay && state.readingMode === 'silent') return;

    const url = CONFIG.resolvePageAudioUrl(state.lang, state.pageIndex, state.story || state.currentBookMeta);
    playAudioUrl(url, {
      isWord: false,
      allowAutoFlip: state.readingMode === 'auto',
    });
  }

  function syncPlayButtonUI() {
    const btn = document.getElementById('btn-play-page');
    if (!btn) return;
    const t = UI_STRINGS[state.lang];
    const labelSpan = btn.querySelector('.play-btn-label');

    btn.classList.toggle('is-playing', state.isPlaying && !state.activeWordPlayback);
    btn.classList.toggle('needs-tap', state.autoplayBlocked);

    if (labelSpan) {
      if (state.isPlaying && !state.activeWordPlayback) {
        labelSpan.textContent = t.playing;
      } else if (state.autoplayBlocked) {
        labelSpan.textContent = t.tapToHear;
      } else {
        labelSpan.textContent = t.playPage;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Storybook Reader Rendering
  // -------------------------------------------------------------------------
  function getTotalSlides() {
    return state.story ? state.story.pages.length + 2 : 14;
  }

  function createSukuKataNodes(syllables) {
    const frag = document.createDocumentFragment();
    let colorIdx = 0;
    syllables.forEach((syl) => {
      if (/^\s+$/.test(syl)) {
        const sp = document.createElement('span');
        sp.className = 'syl-space';
        sp.textContent = syl;
        frag.appendChild(sp);
        return;
      }
      const match = String(syl).match(/^(\s*)(.*?)(\s*)$/);
      const lead = (match && match[1]) || '';
      const core = (match && match[2]) || '';
      const trail = (match && match[3]) || '';
      if (lead) {
        const sp = document.createElement('span');
        sp.className = 'syl-space';
        sp.textContent = lead;
        frag.appendChild(sp);
      }
      if (core) {
        const span = document.createElement('span');
        span.className = colorIdx % 2 === 0 ? 'syl-0' : 'syl-1';
        span.textContent = core;
        colorIdx += 1;
        frag.appendChild(span);
      }
      if (trail) {
        const sp = document.createElement('span');
        sp.className = 'syl-space';
        sp.textContent = trail;
        frag.appendChild(sp);
      }
    });
    return frag;
  }

  function createZhRubyNodes(text, pinyinArr) {
    const frag = document.createDocumentFragment();
    const chars = Array.from(text);
    chars.forEach((ch, idx) => {
      const py = (pinyinArr && pinyinArr[idx]) || '';
      if (!py) {
        frag.appendChild(document.createTextNode(ch));
      } else {
        const ruby = document.createElement('ruby');
        ruby.className = 'zh-ruby';
        ruby.appendChild(document.createTextNode(ch));
        const rt = document.createElement('rt');
        rt.textContent = py;
        ruby.appendChild(rt);
        frag.appendChild(ruby);
      }
    });
    return frag;
  }

  function renderStorySentence(pageObj) {
    const p = document.createElement('p');
    p.className = 'sentence-line';
    if (state.lang === 'zh-CN') p.classList.add('lang-zh');
    p.setAttribute('lang', state.lang);

    const tokens = pageObj.tokens[state.lang] || [];
    tokens.forEach((tok) => {
      if (tok.target) {
        const span = document.createElement('span');
        span.className = 'target-word';
        span.setAttribute('role', 'button');
        span.setAttribute('tabindex', '0');
        span.setAttribute('aria-label', `${tok.t}`);
        span.dataset.wordId = tok.target;

        if (state.lang === 'ms-MY' && state.showSukuKata && Array.isArray(tok.syl)) {
          span.appendChild(createSukuKataNodes(tok.syl));
        } else if (state.lang === 'zh-CN') {
          span.appendChild(createZhRubyNodes(tok.t, tok.py));
        } else {
          span.textContent = tok.t;
        }

        const speakWord = (e) => {
          e.stopPropagation();
          unlockAudioOnGesture();
          const url = CONFIG.resolveWordAudioUrl(state.lang, tok.target, state.story || state.currentBookMeta);
          playAudioUrl(url, { isWord: true, highlightEl: span, allowAutoFlip: false });
        };

        span.addEventListener('click', speakWord);
        span.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            speakWord(e);
          }
        });

        p.appendChild(span);
      } else if (state.lang === 'zh-CN') {
        p.appendChild(createZhRubyNodes(tok.t, tok.py));
      } else {
        p.appendChild(document.createTextNode(tok.t));
      }
    });

    return p;
  }

  function startReadingFromCover() {
    unlockAudioOnGesture();
    requestScreenWakeLock();
    enterReadingFullscreen();
    if (state.bedtimeMode) syncBedtimeAudio();
    goToPage(1);
  }

  function renderCoverPage() {
    const t = UI_STRINGS[state.lang];
    const cover = state.story.cover;

    const card = document.createElement('article');
    card.className = 'page-card cover-card cover-card-layout';

    const artWrap = document.createElement('div');
    artWrap.className = 'cover-art-wrap protected-media';
    const img = document.createElement('img');
    img.src = CONFIG.resolveMediaUrl(cover.image);
    img.alt = cover.title[state.lang];
    img.draggable = false;
    img.fetchPriority = 'high';
    const shield = document.createElement('div');
    shield.className = 'media-shield';
    artWrap.append(img, shield);

    const body = document.createElement('div');
    body.className = 'cover-body';

    const badge = document.createElement('span');
    badge.className = 'cover-badge';
    badge.textContent = cover.subtitle[state.lang];

    const h1 = document.createElement('h1');
    h1.className = 'cover-title' + (state.lang === 'zh-CN' ? ' lang-zh' : '');
    if (state.lang === 'zh-CN' && Array.isArray(cover.titlePinyin)) {
      cover.titlePinyin.forEach((item) => {
        const ruby = document.createElement('ruby');
        ruby.className = 'zh-ruby';
        ruby.appendChild(document.createTextNode(item.char));
        const rt = document.createElement('rt');
        rt.textContent = item.pinyin;
        ruby.appendChild(rt);
        h1.appendChild(ruby);
      });
    } else {
      h1.textContent = cover.title[state.lang];
    }

    const creatorLine = document.createElement('p');
    creatorLine.className = 'cover-creator-credit';
    creatorLine.textContent = t.createdBy(state.story.creator || state.story.author || CONFIG.creatorName);

    const actions = document.createElement('div');
    actions.className = 'cover-actions';

    const startBtn = document.createElement('button');
    startBtn.id = 'btn-start-reading';
    startBtn.type = 'button';
    startBtn.className = 'primary-cta';
    startBtn.innerHTML = `
      <span>${t.startReading}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="9 18 15 12 9 6"></polyline>
      </svg>
    `;
    startBtn.addEventListener('click', startReadingFromCover);

    const listenBtn = document.createElement('button');
    listenBtn.type = 'button';
    listenBtn.className = 'secondary-cta';
    listenBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
      </svg>
      <span>${t.listenTitle}</span>
    `;
    listenBtn.addEventListener('click', () => {
      unlockAudioOnGesture();
      playAudioUrl(CONFIG.resolveCoverAudioUrl(state.lang, state.story || state.currentBookMeta), {
        isWord: true,
        highlightEl: listenBtn,
      });
    });

    actions.append(startBtn, listenBtn);
    body.append(badge, h1, creatorLine, actions);
    card.append(artWrap, body);
    return card;
  }

  function renderStoryPage(pageNum) {
    const t = UI_STRINGS[state.lang];
    const pageObj = state.story.pages[pageNum - 1];

    const card = document.createElement('article');
    card.className = 'page-card story-card-layout';
    if (state.story && (state.story.ageGroup === '10-12' || state.story.ageGroup === '7-9')) {
      card.classList.add('is-upper-grade');
    }

    const artWrap = document.createElement('div');
    artWrap.className = 'story-art-wrap protected-media';

    const pageBadge = document.createElement('div');
    pageBadge.className = 'page-number-badge';
    pageBadge.textContent = `${pageNum} / ${state.story.pages.length}`;

    const img = document.createElement('img');
    img.src = CONFIG.resolveMediaUrl(pageObj.image);
    img.alt = pageObj.scene || `Story page ${pageNum}`;
    img.draggable = false;
    img.fetchPriority = 'high';

    const shield = document.createElement('div');
    shield.className = 'media-shield';

    artWrap.append(pageBadge, img);

    if (pageObj.motion && window.STEM_MOTION) {
      const motionSvg = window.STEM_MOTION.buildOverlay(pageObj.motion);
      if (motionSvg) {
        artWrap.appendChild(motionSvg);

        const prefersReduced =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced) {
          window.STEM_MOTION.setPaused(motionSvg, true);
        }

        const motionBtn = document.createElement('button');
        motionBtn.type = 'button';
        motionBtn.className = 'stem-motion-toggle';

        const PAUSE_ICON =
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4.2" height="16" rx="1.2"></rect><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"></rect></svg>';
        const PLAY_ICON =
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7,4.5 20,12 7,19.5"></polygon></svg>';

        const syncMotionBtn = (paused) => {
          const label = paused ? t.playMotion : t.pauseMotion;
          motionBtn.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
          motionBtn.setAttribute('aria-pressed', String(paused));
          motionBtn.setAttribute('aria-label', label);
          motionBtn.setAttribute('title', label);
        };

        syncMotionBtn(prefersReduced);
        motionBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const nextPaused = !window.STEM_MOTION.isPaused(motionSvg);
          window.STEM_MOTION.setPaused(motionSvg, nextPaused);
          syncMotionBtn(nextPaused);
        });
        motionBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        motionBtn.addEventListener('touchstart', (ev) => ev.stopPropagation(), { passive: true });

        artWrap.appendChild(motionBtn);
      }
    }

    artWrap.appendChild(shield);

    const textPanel = document.createElement('div');
    textPanel.className = 'story-text-panel';

    const sentenceEl = renderStorySentence(pageObj);

    const audioRow = document.createElement('div');
    audioRow.className = 'audio-controls-row';

    const playBtn = document.createElement('button');
    playBtn.id = 'btn-play-page';
    playBtn.type = 'button';
    playBtn.className = 'play-page-btn';
    playBtn.innerHTML = `
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
      </svg>
      <span class="play-btn-label">${t.playPage}</span>
    `;
    playBtn.addEventListener('click', () => {
      unlockAudioOnGesture();
      if (state.isPlaying && !state.activeWordPlayback) {
        stopAudio();
      } else {
        playCurrentStoryPage(true);
      }
    });

    audioRow.appendChild(playBtn);

    textPanel.append(sentenceEl, audioRow);
    card.append(artWrap, textPanel);

    if (pageNum < state.story.pages.length) {
      const nextImg = new Image();
      nextImg.src = CONFIG.resolveMediaUrl(state.story.pages[pageNum].image);
    }

    return card;
  }

  // -------------------------------------------------------------------------
  // Malaysian KSSR Trilingual Dictionary, Suku Kata, Chinese 笔画 & 25× PDF Modal
  // -------------------------------------------------------------------------
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function loadHanziStrokes() {
    if (state.hanziStrokes) return Promise.resolve(state.hanziStrokes);
    if (state.hanziStrokesPromise) return state.hanziStrokesPromise;
    state.hanziStrokesPromise = fetch(CONFIG.hanziStrokesUrl || './data/hanzi-strokes.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        state.hanziStrokes = data;
        return data;
      })
      .catch((err) => {
        console.warn('Could not load hanzi-strokes.json:', err);
        state.hanziStrokesPromise = null;
        return null;
      });
    return state.hanziStrokesPromise;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }

  function buildMedianPathD(points) {
    if (!Array.isArray(points) || points.length === 0) return '';
    return points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt[0]} ${pt[1]}`)
      .join(' ');
  }

  function createMizigeStrokeSvg(strokeObj, upToStep, { highlightLast = true, showGhost = true, animateLast = false, clipPrefix = 'tt-clip' } = {}) {
    const svg = svgEl('svg', {
      class: 'hanzi-mizige-svg',
      viewBox: '0 0 1024 1024',
      'aria-hidden': 'true',
    });

    // Authentic Malaysian SJK(C) 米字格 grid
    svg.appendChild(svgEl('rect', { x: 12, y: 12, width: 1000, height: 1000, fill: '#FFFFFF', stroke: '#C97B7B', 'stroke-width': 24 }));
    svg.appendChild(svgEl('line', { x1: 512, y1: 12, x2: 512, y2: 1012, stroke: '#E5B0B0', 'stroke-width': 10, 'stroke-dasharray': '28,22' }));
    svg.appendChild(svgEl('line', { x1: 12, y1: 512, x2: 1012, y2: 512, stroke: '#E5B0B0', 'stroke-width': 10, 'stroke-dasharray': '28,22' }));
    svg.appendChild(svgEl('line', { x1: 12, y1: 12, x2: 1012, y2: 1012, stroke: '#ECC6C6', 'stroke-width': 8, 'stroke-dasharray': '22,22' }));
    svg.appendChild(svgEl('line', { x1: 1012, y1: 12, x2: 12, y2: 1012, stroke: '#ECC6C6', 'stroke-width': 8, 'stroke-dasharray': '22,22' }));

    if (!strokeObj || !Array.isArray(strokeObj.strokes)) return svg;

    const strokes = strokeObj.strokes;
    const medians = strokeObj.medians || [];
    const total = Math.max(0, Math.min(upToStep, strokes.length));
    const g = svgEl('g', { transform: 'translate(0, 900) scale(1, -1)' });

    if (showGhost) {
      strokes.forEach((d) => {
        g.appendChild(svgEl('path', { d, fill: '#E5EAF0' }));
      });
    }

    for (let i = 0; i < total; i += 1) {
      const isLast = highlightLast && i === total - 1;
      if (isLast && animateLast && medians[i]) {
        const clipId = `${clipPrefix}-${i}-${Math.random().toString(36).slice(2, 7)}`;
        const defs = svgEl('defs');
        const cp = svgEl('clipPath', { id: clipId });
        cp.appendChild(svgEl('path', { d: strokes[i] }));
        defs.appendChild(cp);
        svg.appendChild(defs);

        const medPath = svgEl('path', {
          d: buildMedianPathD(medians[i]),
          fill: 'none',
          stroke: '#D6453A',
          'stroke-width': 140,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'clip-path': `url(#${clipId})`,
        });
        g.appendChild(medPath);

        requestAnimationFrame(() => {
          try {
            const len = medPath.getTotalLength();
            medPath.style.strokeDasharray = String(len);
            medPath.style.strokeDashoffset = String(len);
            medPath.getBoundingClientRect();
            medPath.style.transition = 'stroke-dashoffset 440ms cubic-bezier(0.25, 0.46, 0.45, 0.94)';
            medPath.style.strokeDashoffset = '0';
          } catch {
            // Fallback fill immediately if getTotalLength fails
            g.appendChild(svgEl('path', { d: strokes[i], fill: '#D6453A' }));
          }
        });
      } else {
        g.appendChild(svgEl('path', { d: strokes[i], fill: isLast ? '#D6453A' : '#23201E' }));
      }
    }

    svg.appendChild(g);
    return svg;
  }

  function stopHanziAnimation() {
    state.strokeAnimToken += 1;
  }

  function playWordDictAudio() {
    if (!state.activeDictWord) return;
    unlockAudioOnGesture();
    const url = CONFIG.resolveWordAudioUrl(state.activeDictLang, state.activeDictWord.id, state.story || state.currentBookMeta);
    playAudioUrl(url, { isWord: true, highlightEl: dom.btnDictListen, allowAutoFlip: false });
  }

  function createDictMetaItem(label, value, fullSpan = false) {
    const item = document.createElement('div');
    item.className = 'dict-meta-item' + (fullSpan ? ' full-span' : '');
    const k = document.createElement('span');
    k.className = 'dict-meta-k';
    k.textContent = label;
    const v = document.createElement('span');
    v.className = 'dict-meta-v';
    v.textContent = value;
    item.append(k, v);
    return item;
  }

  function buildDictCrossStrip(wordObj, currentLang) {
    const strip = document.createElement('div');
    strip.className = 'dict-cross-strip dict-panel-cross';
    const labels = {
      'en-GB': 'UK English',
      'ms-MY': 'Bahasa Malaysia',
      'zh-CN': '中文 · 笔画',
    };
    ['en-GB', 'ms-MY', 'zh-CN']
      .filter((l) => l !== currentLang)
      .forEach((langCode) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dict-cross-btn';
        const lSpan = document.createElement('span');
        lSpan.className = 'dict-cross-lang';
        lSpan.textContent = `${labels[langCode]} →`;
        const wSpan = document.createElement('span');
        wSpan.className = 'dict-cross-word';
        wSpan.textContent = langCode === 'zh-CN' ? `${wordObj[langCode]} (${wordObj.zhPinyin})` : wordObj[langCode];
        btn.append(lSpan, wSpan);
        btn.addEventListener('click', () => switchDictLang(langCode));
        strip.appendChild(btn);
      });
    return strip;
  }

  function renderHanziStudio(zhDict, strokesDb) {
    const chars = Array.isArray(zhDict.characters) ? zhDict.characters : [];
    if (!chars.length) return document.createDocumentFragment();

    const safeIdx = Math.max(0, Math.min(chars.length - 1, state.activeHanziIdx));
    state.activeHanziIdx = safeIdx;
    const cm = chars[safeIdx];
    const strokeObj = strokesDb && strokesDb[cm.char];
    const totalStrokes = cm.strokeCount || (strokeObj ? strokeObj.strokes.length : 0);
    if (state.activeHanziStep <= 0 || state.activeHanziStep > totalStrokes) {
      state.activeHanziStep = totalStrokes;
    }

    const card = document.createElement('section');
    card.className = 'hanzi-studio-card dict-panel-studio';

    const head = document.createElement('div');
    head.className = 'hanzi-studio-head';
    const title = document.createElement('span');
    title.className = 'hanzi-studio-title';
    title.textContent = '笔顺与米字格练习 (KSSR 华文规范笔顺)';
    head.appendChild(title);

    if (chars.length > 1) {
      const charTabs = document.createElement('div');
      charTabs.className = 'hanzi-char-tabs';
      chars.forEach((cObj, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hanzi-char-btn';
        b.setAttribute('aria-pressed', String(i === safeIdx));
        b.textContent = cObj.char;
        b.addEventListener('click', () => {
          stopHanziAnimation();
          state.activeHanziIdx = i;
          state.activeHanziStep = cObj.strokeCount || 1;
          renderWordDictModal();
        });
        charTabs.appendChild(b);
      });
      head.appendChild(charTabs);
    }
    card.appendChild(head);

    const stageWrap = document.createElement('div');
    stageWrap.className = 'hanzi-stage-wrap';

    const mizigeWrap = document.createElement('div');
    mizigeWrap.className = 'hanzi-mizige-wrap';
    mizigeWrap.id = 'hanzi-live-stage';
    if (strokeObj) {
      mizigeWrap.appendChild(createMizigeStrokeSvg(strokeObj, state.activeHanziStep, { highlightLast: true, showGhost: true }));
    } else {
      mizigeWrap.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:4.5rem;background:#fff;border:2px solid #c97b7b;color:#23201e;">${cm.char}</div>`;
    }

    const stageInfo = document.createElement('div');
    stageInfo.className = 'hanzi-stage-info';

    const stats = document.createElement('div');
    stats.className = 'hanzi-char-stats';
    stats.innerHTML = `
      <span class="hanzi-stat-pill">拼音：<b>${cm.pinyin}</b></span>
      <span class="hanzi-stat-pill">部首：<b>${cm.radical}</b></span>
      <span class="hanzi-stat-pill">总笔画：<b>${cm.strokeCount} 画</b></span>
      <span class="hanzi-stat-pill">结构：<b>${cm.structure}</b></span>
    `;

    const curLabel = document.createElement('div');
    curLabel.className = 'hanzi-current-stroke';
    curLabel.id = 'hanzi-current-stroke-label';
    const curName = (cm.strokeNames && cm.strokeNames[state.activeHanziStep - 1]) || '';
    curLabel.textContent = curName
      ? `第 ${state.activeHanziStep} / ${totalStrokes} 笔：${curName}`
      : `共 ${totalStrokes} 笔`;

    const ctrls = document.createElement('div');
    ctrls.className = 'hanzi-controls';

    const btnPlay = document.createElement('button');
    btnPlay.type = 'button';
    btnPlay.className = 'hanzi-ctrl-btn play-primary';
    btnPlay.textContent = '▶ 播放笔顺';
    btnPlay.addEventListener('click', () => playHanziAnimation(cm, strokeObj));

    const btnReset = document.createElement('button');
    btnReset.type = 'button';
    btnReset.className = 'hanzi-ctrl-btn';
    btnReset.textContent = '⏮';
    btnReset.title = 'First stroke';
    btnReset.addEventListener('click', () => {
      stopHanziAnimation();
      updateHanziStepLive(cm, strokeObj, 1, false);
    });

    const btnStepPrev = document.createElement('button');
    btnStepPrev.type = 'button';
    btnStepPrev.className = 'hanzi-ctrl-btn';
    btnStepPrev.textContent = '◀';
    btnStepPrev.title = 'Previous stroke';
    btnStepPrev.addEventListener('click', () => {
      stopHanziAnimation();
      updateHanziStepLive(cm, strokeObj, Math.max(1, state.activeHanziStep - 1), false);
    });

    const btnStepNext = document.createElement('button');
    btnStepNext.type = 'button';
    btnStepNext.className = 'hanzi-ctrl-btn';
    btnStepNext.textContent = '▶|';
    btnStepNext.title = 'Next stroke';
    btnStepNext.addEventListener('click', () => {
      stopHanziAnimation();
      updateHanziStepLive(cm, strokeObj, Math.min(totalStrokes, state.activeHanziStep + 1), true);
    });

    ctrls.append(btnPlay, btnReset, btnStepPrev, btnStepNext);
    stageInfo.append(stats, curLabel, ctrls);
    stageWrap.append(mizigeWrap, stageInfo);
    card.appendChild(stageWrap);

    // Progressive step-by-step thumbnails
    if (strokeObj) {
      const strip = document.createElement('div');
      strip.className = 'hanzi-step-strip';
      for (let s = 1; s <= strokeObj.strokes.length; s += 1) {
        const th = document.createElement('button');
        th.type = 'button';
        th.className = 'hanzi-step-thumb' + (s === state.activeHanziStep ? ' is-active' : '');
        th.dataset.step = String(s);
        th.title = `第 ${s} 笔：${(cm.strokeNames && cm.strokeNames[s - 1]) || ''}`;
        const num = document.createElement('span');
        num.className = 'hanzi-step-thumb-num';
        num.textContent = String(s);
        th.appendChild(num);
        th.appendChild(createMizigeStrokeSvg(strokeObj, s, { highlightLast: true, showGhost: false }));
        th.addEventListener('click', () => {
          stopHanziAnimation();
          updateHanziStepLive(cm, strokeObj, s, true);
        });
        strip.appendChild(th);
      }
      card.appendChild(strip);
    }

    // Numbered stroke names list
    if (Array.isArray(cm.strokeNames) && cm.strokeNames.length) {
      const namesDiv = document.createElement('div');
      namesDiv.className = 'hanzi-names-list';
      namesDiv.innerHTML =
        '笔顺名称：' +
        cm.strokeNames.map((nm, i) => `<span><b>${i + 1}.</b>${nm}</span>`).join(' &nbsp;');
      card.appendChild(namesDiv);
    }

    return card;
  }

  function updateHanziStepLive(cm, strokeObj, stepIdx, animateLast = false) {
    const total = cm.strokeCount || (strokeObj ? strokeObj.strokes.length : 1);
    const clamped = Math.max(1, Math.min(total, stepIdx));
    state.activeHanziStep = clamped;
    const stage = document.getElementById('hanzi-live-stage');
    if (stage && strokeObj) {
      stage.innerHTML = '';
      stage.appendChild(
        createMizigeStrokeSvg(strokeObj, clamped, {
          highlightLast: true,
          showGhost: true,
          animateLast,
        })
      );
    }
    const label = document.getElementById('hanzi-current-stroke-label');
    if (label) {
      const nm = (cm.strokeNames && cm.strokeNames[clamped - 1]) || '';
      label.textContent = `第 ${clamped} / ${total} 笔：${nm}`;
    }
    document.querySelectorAll('.hanzi-step-thumb').forEach((el) => {
      el.classList.toggle('is-active', Number(el.dataset.step) === clamped);
    });
  }

  function playHanziAnimation(cm, strokeObj) {
    if (!strokeObj || !Array.isArray(strokeObj.strokes)) return;
    stopHanziAnimation();
    const myToken = state.strokeAnimToken;
    const total = strokeObj.strokes.length;

    const runStep = (s) => {
      if (state.strokeAnimToken !== myToken || !state.wordModalOpen) return;
      updateHanziStepLive(cm, strokeObj, s, true);
      if (s < total) {
        setTimeout(() => runStep(s + 1), 620);
      }
    };
    runStep(1);
  }

  function createDictSpeakSection({ labelText, textContent, textClass, audioUrl, listenLabel, role }) {
    const block = document.createElement('div');
    block.className = 'dict-section-block';

    const head = document.createElement('div');
    head.className = 'dict-section-head';

    const lbl = document.createElement('span');
    lbl.className = 'dict-section-label';
    lbl.textContent = labelText;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dict-inline-speak-btn';
    btn.dataset.dictAudioRole = role;
    btn.setAttribute('aria-label', `${listenLabel}: ${labelText}`);
    btn.textContent = `🔊 ${listenLabel}`;

    const bodyEl = document.createElement('p');
    bodyEl.className = textClass + (audioUrl ? ' is-playable' : '');
    bodyEl.textContent = textContent || '';

    if (audioUrl) {
      const triggerPlay = () => {
        unlockAudioOnGesture();
        playAudioUrl(audioUrl, { isWord: true, highlightEl: btn, allowAutoFlip: false });
      };
      btn.addEventListener('click', triggerPlay);
      bodyEl.addEventListener('click', triggerPlay);
      head.append(lbl, btn);
    } else {
      head.appendChild(lbl);
    }

    block.append(head, bodyEl);
    return block;
  }

  function renderWordDictDownloads(wordObj, lang) {
    if (!dom.wordDictDownloads) return;
    dom.wordDictDownloads.innerHTML = '';
    const t = UI_STRINGS[lang] || UI_STRINGS['en-GB'];
    const ref = state.story || state.currentBookMeta;
    const bookId = (state.story && state.story.bookId) || 'tigatales';

    const wordBtn = document.createElement('a');
    wordBtn.className = 'dict-dl-btn primary';
    wordBtn.href = CONFIG.resolveWordWorkbookUrl(lang, wordObj.id, ref);
    wordBtn.download = `TigaTales-${bookId}-${lang}-${wordObj.id}-25x.pdf`;
    wordBtn.target = '_blank';
    wordBtn.rel = 'noopener';
    wordBtn.textContent = `📥 ${t.wbThisWord}`;

    const bookBtn = document.createElement('a');
    bookBtn.className = 'dict-dl-btn accent';
    bookBtn.href = CONFIG.resolveBookWorkbookUrl(lang, ref);
    bookBtn.download = `TigaTales-${bookId}-${lang}-workbook.pdf`;
    bookBtn.target = '_blank';
    bookBtn.rel = 'noopener';
    bookBtn.textContent = `📘 ${t.wbBook}`;

    const triBtn = document.createElement('a');
    triBtn.className = 'dict-dl-btn';
    triBtn.href = CONFIG.resolveBookWorkbookUrl('trilingual', ref);
    triBtn.download = `TigaTales-${bookId}-trilingual-workbook.pdf`;
    triBtn.target = '_blank';
    triBtn.rel = 'noopener';
    triBtn.textContent = `📚 ${t.wbTri}`;

    dom.wordDictDownloads.append(wordBtn, bookBtn, triBtn);
  }

  function getDictVocabList() {
    return state.story && Array.isArray(state.story.vocabulary)
      ? state.story.vocabulary.filter((w) => w && w.dictionary)
      : [];
  }

  function updateDictWordNav(wordObj, lang) {
    if (!dom.dictWordNav || !dom.dictWordCounter) return;
    const list = getDictVocabList();
    const idx = wordObj ? list.findIndex((w) => w.id === wordObj.id) : -1;
    if (list.length <= 1 || idx < 0) {
      dom.dictWordNav.classList.add('hidden');
      return;
    }
    const t = UI_STRINGS[lang] || UI_STRINGS['en-GB'];
    dom.dictWordNav.classList.remove('hidden');
    dom.dictWordCounter.textContent = `${idx + 1} / ${list.length}`;
    if (dom.btnDictPrevWord) {
      dom.btnDictPrevWord.disabled = idx <= 0;
      dom.btnDictPrevWord.setAttribute('aria-label', t.prevWord);
      dom.btnDictPrevWord.title = t.prevWord;
    }
    if (dom.btnDictNextWord) {
      dom.btnDictNextWord.disabled = idx >= list.length - 1;
      dom.btnDictNextWord.setAttribute('aria-label', t.nextWord);
      dom.btnDictNextWord.title = t.nextWord;
    }
  }

  function navigateDictWord(delta) {
    if (!state.wordModalOpen || !state.activeDictWord) return;
    const list = getDictVocabList();
    const idx = list.findIndex((w) => w.id === state.activeDictWord.id);
    if (idx < 0) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    stopAudio();
    stopHanziAnimation();
    state.activeDictWord = list[nextIdx];
    state.activeHanziIdx = 0;
    state.activeHanziStep = 0;
    renderWordDictModal();
    playWordDictAudio();
  }

  async function renderWordDictModal() {
    const wordObj = state.activeDictWord;
    if (!wordObj || !dom.wordDictModal || !dom.wordDictBody) return;
    const lang = state.activeDictLang;
    const d = (wordObj.dictionary && wordObj.dictionary[lang]) || {};
    const t = UI_STRINGS[lang] || UI_STRINGS['en-GB'];
    const ref = state.story || state.currentBookMeta;
    const defAudioUrl = d.definition ? CONFIG.resolveWordDefAudioUrl(lang, wordObj.id, ref) : '';
    const exAudioUrl = d.example ? CONFIG.resolveWordExAudioUrl(lang, wordObj.id, ref) : '';

    if (dom.dictListenLabel) dom.dictListenLabel.textContent = t.listenShort;
    dom.dictTabButtons.forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.dictLang === lang));
    });
    updateDictWordNav(wordObj, lang);

    // Header
    dom.wordDictTitle.innerHTML = '';
    if (lang === 'ms-MY' && Array.isArray(d.sukuKata || wordObj.msSyllables)) {
      dom.wordDictTitle.appendChild(createSukuKataNodes(d.sukuKata || wordObj.msSyllables));
    } else if (lang === 'en-GB' && Array.isArray(d.syllables)) {
      dom.wordDictTitle.textContent = d.syllables.join(' · ');
    } else {
      dom.wordDictTitle.textContent = wordObj[lang];
    }
    dom.wordDictPos.textContent = d.pos || '';
    if (lang === 'en-GB') {
      dom.wordDictPhonetic.textContent = d.ipa ? `UK RP ${d.ipa}` : '';
    } else if (lang === 'ms-MY') {
      dom.wordDictPhonetic.textContent = d.polaSukuKata ? `Pola Suku Kata: ${d.polaSukuKata}` : '';
    } else {
      const totalSt = Array.isArray(d.characters)
        ? d.characters.reduce((acc, c) => acc + (c.strokeCount || 0), 0)
        : 0;
      dom.wordDictPhonetic.textContent = `${d.pinyin || wordObj.zhPinyin}${totalSt ? ` • 共 ${totalSt} 画` : ''}`;
    }

    dom.wordDictBody.dataset.dictLang = lang;
    dom.wordDictBody.innerHTML = '';
    dom.wordDictBody.scrollTop = 0;

    if (lang === 'en-GB') {
      dom.wordDictBody.classList.remove('no-hanzi-studio');

      const breakdownCard = document.createElement('div');
      breakdownCard.className = 'dict-info-card dict-panel-breakdown';

      const grid = document.createElement('div');
      grid.className = 'dict-meta-grid';
      grid.append(
        createDictMetaItem('British Pronunciation (IPA)', d.ipa || '—'),
        createDictMetaItem('Syllables', Array.isArray(d.syllables) ? `${d.syllables.join(' · ')} (${d.syllables.length})` : '—'),
        createDictMetaItem('Phonics Breakdown', d.phonics || '—', true)
      );
      breakdownCard.appendChild(grid);

      const meaningCard = document.createElement('div');
      meaningCard.className = 'dict-info-card dict-panel-meaning';

      const enStage = state.story && (state.story.ageGroup === '10-12' || state.story.ageGroup === '7-9')
        ? 'KS2 / KSSR'
        : 'KS1 / KSSR';
      const defBlock = createDictSpeakSection({
        labelText: `Definition (${enStage})`,
        textContent: d.definition || '',
        textClass: 'dict-definition',
        audioUrl: defAudioUrl,
        listenLabel: t.listenShort,
        role: 'def',
      });
      const exBlock = createDictSpeakSection({
        labelText: 'Example Sentence',
        textContent: d.example || '',
        textClass: 'dict-example',
        audioUrl: exAudioUrl,
        listenLabel: t.listenShort,
        role: 'ex',
      });

      meaningCard.append(defBlock, exBlock);
      if (d.grammarNote) {
        const noteP = document.createElement('p');
        noteP.className = 'dict-note';
        noteP.textContent = `Grammar Note: ${d.grammarNote}`;
        meaningCard.appendChild(noteP);
      }
      dom.wordDictBody.append(breakdownCard, meaningCard, buildDictCrossStrip(wordObj, lang));
    } else if (lang === 'ms-MY') {
      dom.wordDictBody.classList.remove('no-hanzi-studio');

      const breakdownCard = document.createElement('div');
      breakdownCard.className = 'dict-info-card dict-panel-breakdown';

      const banner = document.createElement('div');
      banner.className = 'dict-sukukata-banner';
      const big = document.createElement('div');
      big.className = 'dict-sukukata-big';
      big.appendChild(createSukuKataNodes(d.sukuKata || wordObj.msSyllables || [wordObj['ms-MY']]));
      const pola = document.createElement('span');
      pola.className = 'dict-pola-badge';
      pola.textContent = `Pola: ${d.polaSukuKata || '—'}`;
      banner.append(big, pola);
      breakdownCard.appendChild(banner);

      const grid = document.createElement('div');
      grid.className = 'dict-meta-grid';
      grid.append(
        createDictMetaItem('Golongan Kata', d.pos || '—'),
        createDictMetaItem('Kata Dasar / Imbuhan', d.kataDasar || '—')
      );
      if (d.penjodohBilangan) {
        grid.appendChild(createDictMetaItem('Penjodoh Bilangan', d.penjodohBilangan, true));
      }
      breakdownCard.appendChild(grid);

      const meaningCard = document.createElement('div');
      meaningCard.className = 'dict-info-card dict-panel-meaning';

      const defBlock = createDictSpeakSection({
        labelText: 'Takrifan (Kamus Dewan / KSSR)',
        textContent: d.definition || '',
        textClass: 'dict-definition',
        audioUrl: defAudioUrl,
        listenLabel: t.listenShort,
        role: 'def',
      });
      const exBlock = createDictSpeakSection({
        labelText: 'Ayat Contoh',
        textContent: d.example || '',
        textClass: 'dict-example',
        audioUrl: exAudioUrl,
        listenLabel: t.listenShort,
        role: 'ex',
      });

      meaningCard.append(defBlock, exBlock);
      dom.wordDictBody.append(breakdownCard, meaningCard, buildDictCrossStrip(wordObj, lang));
    } else {
      const card = document.createElement('div');
      card.className = 'dict-info-card dict-panel-meaning';

      const defBlock = createDictSpeakSection({
        labelText: '华文释义 (SJKC KSSR)',
        textContent: d.definition || '',
        textClass: 'dict-definition',
        audioUrl: defAudioUrl,
        listenLabel: t.listenShort,
        role: 'def',
      });
      const exBlock = createDictSpeakSection({
        labelText: '例句',
        textContent: d.example || '',
        textClass: 'dict-example',
        audioUrl: exAudioUrl,
        listenLabel: t.listenShort,
        role: 'ex',
      });

      card.append(defBlock, exBlock);

      if (Array.isArray(d.collocations) && d.collocations.length) {
        const colBlock = document.createElement('div');
        colBlock.className = 'dict-section-block';
        colBlock.innerHTML = `<span class="dict-section-label">常用组词</span>`;
        const row = document.createElement('div');
        row.className = 'dict-collocations';
        d.collocations.forEach((cw) => {
          const ch = document.createElement('span');
          ch.className = 'dict-colloc-chip';
          ch.textContent = cw;
          row.appendChild(ch);
        });
        colBlock.appendChild(row);
        card.appendChild(colBlock);
      }

      const strokesDb = await loadHanziStrokes();
      if (state.activeDictWord !== wordObj || state.activeDictLang !== 'zh-CN') return;
      const hasHanzi = Array.isArray(d.characters) && d.characters.length > 0;
      dom.wordDictBody.classList.toggle('no-hanzi-studio', !hasHanzi);
      const hanziCard = renderHanziStudio(d, strokesDb);
      dom.wordDictBody.append(card, hanziCard, buildDictCrossStrip(wordObj, lang));
    }

    renderWordDictDownloads(wordObj, lang);
  }

  function switchDictLang(nextLang) {
    if (!nextLang || !state.activeDictWord) return;
    stopHanziAnimation();
    state.activeDictLang = nextLang;
    state.activeHanziIdx = 0;
    state.activeHanziStep = 0;
    renderWordDictModal();
    playWordDictAudio();
  }

  function openWordModal(wordObj, initialLang = state.lang) {
    if (!wordObj || !dom.wordDictModal) return;
    stopHanziAnimation();
    state.activeDictWord = wordObj;
    state.activeDictLang = initialLang || state.lang || 'en-GB';
    state.activeHanziIdx = 0;
    state.activeHanziStep = 0;
    state.wordModalOpen = true;
    dom.wordDictModal.classList.remove('hidden');
    pushNavState({ view: 'word', wordId: wordObj.id });
    renderWordDictModal();
    playWordDictAudio();
  }

  function closeWordModal({ fromPopState = false } = {}) {
    stopAudio();
    stopHanziAnimation();
    state.wordModalOpen = false;
    state.activeDictWord = null;
    if (dom.wordDictModal) dom.wordDictModal.classList.add('hidden');
    if (!fromPopState && window.history.state && window.history.state.view === 'word') {
      try {
        ignoreNextPopState = true;
        window.history.back();
      } catch {
        ignoreNextPopState = false;
      }
    }
  }

  function renderReviewPage() {
    const t = UI_STRINGS[state.lang];
    const review = state.story.reviewPage;
    const ref = state.story || state.currentBookMeta;
    const bookId = (state.story && state.story.bookId) || 'tigatales';

    const card = document.createElement('article');
    card.className = 'page-card review-card';

    const cel = document.createElement('div');
    cel.className = 'review-celebration';
    cel.textContent = review.celebration[state.lang];

    const h1 = document.createElement('h1');
    h1.className = 'review-title';
    h1.textContent = review.title[state.lang];

    const sub = document.createElement('p');
    sub.className = 'review-subtitle';
    sub.textContent = review.subtitle[state.lang];

    const grid = document.createElement('div');
    grid.className = 'vocab-grid';

    state.story.vocabulary.forEach((word) => {
      const d = (word.dictionary && word.dictionary[state.lang]) || {};
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'vocab-tile';

      const main = document.createElement('div');
      main.className = 'vocab-main' + (state.lang === 'zh-CN' ? ' lang-zh' : '');

      if (state.lang === 'ms-MY' && state.showSukuKata && Array.isArray(word.msSyllables)) {
        main.appendChild(createSukuKataNodes(word.msSyllables));
      } else {
        main.textContent = word[state.lang];
      }
      tile.appendChild(main);

      if (state.lang === 'zh-CN' && state.showPinyin) {
        const py = document.createElement('div');
        py.className = 'vocab-pinyin';
        py.textContent = word.zhPinyin;
        tile.appendChild(py);
      }

      if (d.pos) {
        const posBadge = document.createElement('span');
        posBadge.className = 'vocab-pos-mini';
        posBadge.textContent = d.pos;
        tile.appendChild(posBadge);
      }

      const others = ['en-GB', 'ms-MY', 'zh-CN']
        .filter((l) => l !== state.lang)
        .map((l) => word[l])
        .join(' • ');
      const cross = document.createElement('div');
      cross.className = 'vocab-cross';
      cross.textContent = others;
      tile.appendChild(cross);

      const footRow = document.createElement('div');
      footRow.className = 'vocab-tile-footer';

      const spk = document.createElement('span');
      spk.className = 'vocab-speaker-icon';
      spk.innerHTML = `<span>📖 ${t.tapToHearShort}</span>`;

      const audioMini = document.createElement('span');
      audioMini.className = 'vocab-audio-mini';
      audioMini.setAttribute('role', 'button');
      audioMini.setAttribute('tabindex', '0');
      audioMini.setAttribute('aria-label', `${t.listenShort} ${word[state.lang]}`);
      audioMini.textContent = '🔊';
      audioMini.addEventListener('click', (e) => {
        e.stopPropagation();
        unlockAudioOnGesture();
        const url = CONFIG.resolveWordAudioUrl(state.lang, word.id, ref);
        playAudioUrl(url, { isWord: true, highlightEl: tile, allowAutoFlip: false });
      });

      footRow.append(spk, audioMini);
      tile.appendChild(footRow);

      tile.addEventListener('click', () => {
        unlockAudioOnGesture();
        if (word.dictionary) {
          openWordModal(word, state.lang);
        } else {
          const url = CONFIG.resolveWordAudioUrl(state.lang, word.id, ref);
          playAudioUrl(url, { isWord: true, highlightEl: tile, allowAutoFlip: false });
        }
      });

      grid.appendChild(tile);
    });

    // Full-Book Writing Practice Workbooks
    const wbCard = document.createElement('section');
    wbCard.className = 'review-workbooks-card';
    const wbTitle = document.createElement('h2');
    wbTitle.className = 'review-wb-title';
    wbTitle.textContent = `📥 ${t.wbCardTitle}`;

    const wbGrid = document.createElement('div');
    wbGrid.className = 'review-wb-grid';
    const nWords = state.story.vocabulary.length;
    [
      { key: 'en-GB', label: 'UK English', sub: `${nWords + 1} pages` },
      { key: 'ms-MY', label: 'Bahasa Malaysia', sub: `${nWords + 1} halaman` },
      { key: 'zh-CN', label: '中文米字格笔顺', sub: `${nWords + 1} 页` },
      { key: 'trilingual', label: t.wbTri, sub: t.wbPages(1 + 3 * nWords), tri: true },
    ].forEach((item) => {
      const a = document.createElement('a');
      a.className = 'review-wb-btn' + (item.tri ? ' is-trilingual' : '');
      a.href = CONFIG.resolveBookWorkbookUrl(item.key, ref);
      a.download = `TigaTales-${bookId}-${item.key}-workbook.pdf`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.innerHTML = `<span>${item.label}</span><small>${item.sub}</small>`;
      wbGrid.appendChild(a);
    });
    wbCard.append(wbTitle, wbGrid);

    const againBtn = document.createElement('button');
    againBtn.type = 'button';
    againBtn.className = 'primary-cta';
    againBtn.textContent = t.readAgain;
    againBtn.addEventListener('click', () => {
      unlockAudioOnGesture();
      goToPage(1);
    });

    const creatorFoot = document.createElement('p');
    creatorFoot.className = 'review-creator-credit';
    creatorFoot.textContent = t.createdBy(state.story.creator || state.story.author || CONFIG.creatorName);

    card.append(cel, h1, sub, grid, wbCard, againBtn, creatorFoot);
    return card;
  }

  // -------------------------------------------------------------------------
  // Reader State Sync & Navigation
  // -------------------------------------------------------------------------
  function syncHeaderControls() {
    dom.langButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === state.lang));
    });

    dom.modeButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.readingMode));
    });

    dom.toggleSukuKata.classList.toggle('hidden', state.lang !== 'ms-MY');
    dom.toggleSukuKata.setAttribute('aria-pressed', String(state.showSukuKata));

    dom.togglePinyin.classList.toggle('hidden', state.lang !== 'zh-CN');
    dom.togglePinyin.setAttribute('aria-pressed', String(state.showPinyin));

    dom.bookStage.classList.toggle('hide-pinyin', !state.showPinyin);
    document.documentElement.lang = state.lang;
    syncFullscreenUI();
    syncBedtimeUI();
  }

  function syncNavigationBar() {
    const totalSlides = getTotalSlides();
    const lastIndex = totalSlides - 1;
    const totalPages = state.story.pages.length;
    const t = UI_STRINGS[state.lang];

    dom.btnPrev.disabled = state.pageIndex === 0;
    dom.btnNext.disabled = state.pageIndex === lastIndex;

    dom.labelPrev.textContent = t.prev;
    if (state.pageIndex === totalPages) {
      dom.labelNext.textContent = t.finish;
    } else if (state.pageIndex === 0) {
      dom.labelNext.textContent = t.startReading;
    } else {
      dom.labelNext.textContent = t.next;
    }

    if (state.pageIndex === 0) {
      dom.pageCounter.textContent = t.coverLabel;
    } else if (state.pageIndex === lastIndex) {
      dom.pageCounter.textContent = t.reviewLabel;
    } else {
      dom.pageCounter.textContent = t.pageOf(state.pageIndex, totalPages);
    }

    const pct = Math.round((state.pageIndex / lastIndex) * 100);
    dom.progressFill.style.width = `${pct}%`;
    dom.progressBar.setAttribute('aria-valuemax', String(lastIndex));
    dom.progressBar.setAttribute('aria-valuenow', String(state.pageIndex));
  }

  function renderCurrentView({ autoPlay = false } = {}) {
    if (!state.story) return;

    syncHeaderControls();
    syncNavigationBar();

    dom.bookStage.innerHTML = '';
    const lastIndex = getTotalSlides() - 1;

    if (state.pageIndex === 0) {
      dom.bookStage.appendChild(renderCoverPage());
    } else if (state.pageIndex === lastIndex) {
      dom.bookStage.appendChild(renderReviewPage());
    } else {
      dom.bookStage.appendChild(renderStoryPage(state.pageIndex));
      if (autoPlay && (state.readingMode === 'auto' || state.readingMode === 'manual')) {
        playCurrentStoryPage(false);
      }
    }

    syncPlayButtonUI();
  }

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

  function recordCurrentProgress(isDone) {
    if (state.classroomMode) return;
    if (!state.story || !state.story.bookId) return;
    const savedPage = Math.min(state.pageIndex, state.story.pages.length);
    const prev = state.progressMap[state.story.bookId] || { lastPage: 0, completed: false, completedLangs: {} };
    const nextLangs = { ...(prev.completedLangs || {}) };
    if (isDone && state.lang) {
      nextLangs[state.lang] = todayMytIsoDate();
    }
    state.progressMap[state.story.bookId] = {
      lastPage: savedPage,
      completed: Boolean(prev.completed || isDone || Object.keys(nextLangs).length > 0),
      completedLangs: nextLangs,
    };
    AUTH.saveBookProgress(state.story.bookId, savedPage, isDone, state.lang, state.activeChildId || null);
  }

  function goToPage(targetIndex, { triggeredByAutoFlip = false, fromPopState = false } = {}) {
    if (!state.story) return;
    const lastIndex = getTotalSlides() - 1;
    const clamped = Math.max(0, Math.min(lastIndex, targetIndex));
    const prevIndex = state.pageIndex;
    stopAudio();
    state.pageIndex = clamped;

    // Push a browser history guard when advancing forward inside reader so OS back-swipe goes back a page
    if (!fromPopState && clamped > prevIndex) {
      pushNavState({ view: 'reader', page: clamped });
    }

    // Persist reading progress + per-language completion date when finishing the book
    if (state.story.bookId && clamped >= 1) {
      const isDone = clamped === lastIndex;
      if (isDone || clamped === 1 || clamped % 4 === 0) {
        recordCurrentProgress(isDone);
      } else {
        const prev = state.progressMap[state.story.bookId] || { lastPage: 0, completed: false, completedLangs: {} };
        state.progressMap[state.story.bookId] = {
          ...prev,
          lastPage: Math.min(clamped, state.story.pages.length),
        };
      }
    }

    renderCurrentView({
      autoPlay:
        clamped >= 1 &&
        clamped <= state.story.pages.length &&
        (state.readingMode !== 'silent' || triggeredByAutoFlip),
    });
  }

  async function openBook(bookMeta) {
    if (AUTH.isSupabaseMode()) {
      const ok = await verifyLiveSession(false);
      if (!ok) return;
    }

    state.currentBookMeta = bookMeta;
    state.pageIndex = 0;
    showView('reader');
    pushNavState({ view: 'reader', page: 0 });
    if (state.bedtimeMode) syncBedtimeAudio();

    try {
      const storyUrl = (bookMeta && bookMeta.storyUrl) || CONFIG.storyUrl;
      const res = await fetch(storyUrl, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`Could not load story (${res.status})`);
      state.story = await res.json();
      renderCurrentView({ autoPlay: false });
    } catch (err) {
      dom.bookStage.innerHTML = `
        <div class="page-card review-card">
          <h1 class="review-title">Oops! Book could not load.</h1>
          <p class="review-subtitle">Please check your internet connection and refresh the page.</p>
        </div>
      `;
      console.error(err);
    }
  }

  // -------------------------------------------------------------------------
  // Back-Swipe / OS Back Navigation Guard (Android Chrome Gesture-Safe!)
  // Chrome's History Manipulation Intervention skips pushState() entries made
  // without a real user gesture, so we always arm history synchronously on touch/click!
  // -------------------------------------------------------------------------
  let historyGuardArmed = false;
  let ignoreNextPopState = false;

  function buildNavHash(payload) {
    if (payload.view === 'word') return `#word-${payload.wordId || 'info'}`;
    if (payload.view === 'account') return '#account';
    if (payload.view === 'reader') {
      return payload.page > 0 ? `#page-${payload.page}` : '#cover';
    }
    return '#library';
  }

  function pushNavState(payload, replaceIfRoot = false) {
    try {
      const stateObj = { app: 'tigatales', ...payload };
      const hash = buildNavHash(payload);
      if (replaceIfRoot && (!window.history.state || window.history.state.app !== 'tigatales')) {
        window.history.replaceState({ app: 'tigatales', view: 'root-guard' }, document.title, '#home');
        window.history.pushState(stateObj, document.title, hash);
      } else {
        window.history.pushState(stateObj, document.title, hash);
      }
      if (navigator.userActivation && navigator.userActivation.isActive) {
        historyGuardArmed = true;
      }
    } catch {
      // Ignore restricted history contexts
    }
  }

  function installBackNavigationGuard() {
    // Re-arm a trusted user-activated history entry on any real touch/click whenever needed
    const armOnGesture = () => {
      if (state.view === 'gate' || historyGuardArmed || state.wordModalOpen || state.childDialogOpen) return;
      if (state.view === 'reader') {
        pushNavState({ view: 'reader', page: state.pageIndex }, true);
      } else if (state.view === 'library') {
        pushNavState({ view: 'library' }, true);
      }
    };
    document.addEventListener('pointerdown', armOnGesture, { passive: true, capture: true });

    window.addEventListener('popstate', () => {
      if (ignoreNextPopState) {
        ignoreNextPopState = false;
        return;
      }
      historyGuardArmed = false;

      // -1. If native "Who is reading?" dialog is open, back-swipe closes it first
      if (state.childDialogOpen) {
        closeChildSwitcherDialog({ fromPopState: true });
        return;
      }

      // 0. If Word Dictionary & Hanzi Stroke modal is open, back-swipe closes it cleanly first
      if (state.wordModalOpen) {
        closeWordModal({ fromPopState: true });
        return;
      }

      // 1. If Account modal is open, back-swipe closes the modal cleanly
      if (state.accountModalOpen) {
        closeAccountModal({ fromPopState: true });
        return;
      }

      // 2. If inside Storybook Reader: step back 1 page, or Cover -> Library (never close app!)
      if (state.view === 'reader') {
        if (state.pageIndex > 0) {
          goToPage(state.pageIndex - 1, { fromPopState: true });
          pushNavState({ view: 'reader', page: state.pageIndex });
        } else {
          openLibrary({ fromPopState: true });
          pushNavState({ view: 'library' });
        }
        return;
      }

      // 3. If on Library screen: require a deliberate second back-swipe within 2.5s to exit
      if (state.view === 'library') {
        const now = Date.now();
        if (now - state.lastBackAtMs > 2500) {
          state.lastBackAtMs = now;
          pushNavState({ view: 'library' });
          const t = UI_STRINGS[state.lang] || UI_STRINGS['en-GB'];
          if (dom.libraryToast) {
            dom.libraryToast.textContent = t.backExitToast;
            dom.libraryToast.classList.remove('hidden');
            setTimeout(() => {
              if (dom.libraryToast.textContent === t.backExitToast) {
                dom.libraryToast.classList.add('hidden');
              }
            }, 2400);
          }
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // Account, Subscription Dates (12 AM MYT), Plans, Vouchers & 24h Countdown
  // -------------------------------------------------------------------------
  function formatMytDate(isoStr) {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '—';
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kuala_Lumpur',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(d);
    } catch {
      return '—';
    }
  }

  function formatMytEndDateMidnight(isoStr) {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '—';
      if (d.getUTCFullYear() >= 2090) {
        return 'Lifetime (Never Expires)';
      }
      // Always display subscription expiry snapped to 12:00 AM MYT of the end day
      const datePart = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kuala_Lumpur',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(d);
      return `${datePart}, 12:00 AM MYT`;
    } catch {
      return '—';
    }
  }

  function getActivePlanList() {
    if (state.selectedPlanTab === 'tuition') {
      return Array.isArray(CONFIG.tuitionPlans) ? CONFIG.tuitionPlans : [];
    }
    return Array.isArray(CONFIG.plans) ? CONFIG.plans : [];
  }

  function getSelectedPlan() {
    const allPlans = [
      ...(Array.isArray(CONFIG.plans) ? CONFIG.plans : []),
      ...(Array.isArray(CONFIG.tuitionPlans) ? CONFIG.tuitionPlans : []),
    ];
    const tabList = getActivePlanList();
    return (
      tabList.find((p) => p.id === state.selectedPlanId) ||
      allPlans.find((p) => p.id === state.selectedPlanId) ||
      tabList[tabList.length - 1] ||
      allPlans[0] || {
        id: '1m',
        label: '1 Month',
        priceRm: 39,
        days: 30,
        category: 'app',
      }
    );
  }

  function estimateProRataUpgradeCredit(acct) {
    if (!acct) return { eligible: false, remainingDays: 0, originalDays: 0, originalPaidRm: 0, unusedAppCreditRm: 0, existingBalanceRm: 0, totalCreditRm: 0 };
    const existingBal = Math.max(0, Number(acct.appCreditBalanceRm || 0));
    const expiresMs = acct.expiresAt ? new Date(acct.expiresAt).getTime() : 0;
    const isLifetime = expiresMs > 0 && new Date(acct.expiresAt).getUTCFullYear() >= 2090;
    const progType = acct.programmeType || 'app_only';
    let remDays = 0;
    let origDays = Number(acct.lastPaidDays || 0);
    let origPaid = Number(acct.lastPaidAmountRm || 0);
    let unused = 0;

    if (!isLifetime && progType === 'app_only' && acct.subscriptionStatus === 'active' && expiresMs > Date.now()) {
      remDays = Math.max(0, Math.floor((expiresMs - Date.now()) / 86400000));
      if (origPaid <= 0 || origDays <= 0) {
        const pn = String(acct.planName || '');
        if (/12\s*Month/i.test(pn)) { origPaid = 349; origDays = 365; }
        else if (/6\s*Month/i.test(pn)) { origPaid = 199; origDays = 180; }
        else if (/3\s*Month/i.test(pn)) { origPaid = 109; origDays = 90; }
        else if (/1\s*Month|Monthly/i.test(pn)) { origPaid = 39; origDays = 30; }
      }
      if (origPaid > 0 && origDays > 0 && remDays > 0) {
        remDays = Math.min(remDays, origDays);
        unused = Math.round(((remDays / origDays) * origPaid) * 100) / 100;
      }
    }

    const totalCreditRm = Math.round((unused + existingBal) * 100) / 100;
    return {
      eligible: totalCreditRm > 0,
      remainingDays: remDays,
      originalDays: origDays,
      originalPaidRm: origPaid,
      unusedAppCreditRm: unused,
      existingBalanceRm: existingBal,
      totalCreditRm,
    };
  }

  function computeDiscountedPricing(plan, voucher) {
    const original = Number(plan.priceRm || 0);
    let discount = 0;
    let valid = false;
    let reason = '';

    if (voucher) {
      if (original < Number(voucher.minSpendRm || 0)) {
        reason = `Code ${voucher.code} requires minimum RM ${voucher.minSpendRm}.`;
      } else {
        valid = true;
        if (voucher.type === 'percent') {
          discount = Math.round(((original * Number(voucher.value || 0)) / 100) * 100) / 100;
        } else {
          discount = Number(voucher.value || 0);
        }
        if (voucher.maxDiscountRm) {
          discount = Math.min(discount, Number(voucher.maxDiscountRm));
        }
        discount = Math.min(discount, original);
      }
    }

    const afterVoucher = Math.max(0, Math.round((original - discount) * 100) / 100);
    let creditApplied = 0;
    let creditInfo = null;
    if (plan.category === 'tuition') {
      creditInfo = estimateProRataUpgradeCredit(state.account);
      if (creditInfo.eligible) {
        creditApplied = Math.min(afterVoucher, creditInfo.totalCreditRm);
      }
    }
    const finalAmount = Math.max(0, Math.round((afterVoucher - creditApplied) * 100) / 100);
    return { original, discount, afterVoucher, creditApplied, creditInfo, finalAmount, valid, reason };
  }

  function buildWhatsAppLink(message) {
    const num = (CONFIG.support && CONFIG.support.whatsappNumber) || '601110990693';
    return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
  }

  function syncPlanTabUI() {
    if (dom.planTabButtons && dom.planTabButtons.length) {
      dom.planTabButtons.forEach((btn) => {
        btn.setAttribute('aria-selected', String(btn.dataset.planTab === state.selectedPlanTab));
      });
    }
    if (dom.tuitionInfoStrip) {
      dom.tuitionInfoStrip.classList.toggle('hidden', state.selectedPlanTab !== 'tuition');
    }
  }

  function renderPlanSelector() {
    syncPlanTabUI();
    if (!dom.planGrid) return;
    const list = getActivePlanList();
    if (!list.some((p) => p.id === state.selectedPlanId) && list.length) {
      state.selectedPlanId = state.selectedPlanTab === 'tuition' ? list[0].id : list[list.length - 1].id;
    }

    dom.planGrid.innerHTML = '';
    dom.planGrid.classList.toggle('is-tuition-grid', state.selectedPlanTab === 'tuition');

    list.forEach((plan) => {
      const isTuition = plan.category === 'tuition';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `plan-option${isTuition ? ' is-tuition' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(plan.id === state.selectedPlanId));

      const nameEl = document.createElement('span');
      nameEl.className = 'plan-opt-name';
      nameEl.textContent = plan.label;

      const priceEl = document.createElement('span');
      priceEl.className = 'plan-opt-price';
      priceEl.textContent = `RM ${plan.priceRm}${isTuition ? '/mo' : ''}`;

      const subEl = document.createElement('span');
      subEl.className = 'plan-opt-sub';
      subEl.textContent = isTuition
        ? `${plan.shortLabel} • RM ${Number(plan.perSessionRm).toFixed(2).replace(/\.00$/, '')}/session`
        : `RM ${Number(plan.perMonthRm).toFixed(2).replace(/\.00$/, '')}/mo`;

      btn.append(nameEl, priceEl, subEl);

      if (isTuition && plan.includes) {
        const incEl = document.createElement('span');
        incEl.className = 'plan-opt-includes';
        incEl.textContent = plan.includes;
        btn.appendChild(incEl);
      }

      if (plan.badge) {
        const badgeEl = document.createElement('span');
        badgeEl.className = 'plan-opt-badge';
        badgeEl.textContent = plan.badge;
        btn.appendChild(badgeEl);
      }

      btn.addEventListener('click', () => {
        state.selectedPlanId = plan.id;
        renderPlanSelector();
        updatePriceSummary();
      });

      dom.planGrid.appendChild(btn);
    });
  }

  function updatePriceSummary() {
    const plan = getSelectedPlan();
    const isTuition = plan.category === 'tuition';
    const calc = computeDiscountedPricing(plan, state.appliedVoucher);

    if (dom.pricePlanName) {
      dom.pricePlanName.textContent = isTuition
        ? `${plan.label} (${plan.shortLabel})`
        : `${plan.label} Family Pass`;
    }
    if (dom.priceOriginal) dom.priceOriginal.textContent = `RM ${calc.original.toFixed(2)}`;

    if (dom.proRataCreditBanner && dom.proRataCreditText) {
      const showCredit = isTuition && calc.creditInfo && calc.creditInfo.eligible;
      dom.proRataCreditBanner.classList.toggle('hidden', !showCredit);
      if (showCredit) {
        const info = calc.creditInfo;
        const rolloverRm = Math.max(0, Math.round((info.totalCreditRm - calc.creditApplied) * 100) / 100);
        dom.proRataCreditText.textContent =
          `Active App Credit Detected: ${info.remainingDays > 0 ? `${info.remainingDays} unused days` : 'Saved balance'} ` +
          `≈ RM ${info.totalCreditRm.toFixed(2)} offset applied to Month 1` +
          `${rolloverRm > 0 ? ` (RM ${rolloverRm.toFixed(2)} rolls over to Month 2)` : ''}. No cash refunds.`;
      }
    }

    if (state.appliedVoucher && !calc.valid && calc.reason) {
      if (dom.voucherFeedback) {
        dom.voucherFeedback.textContent = calc.reason;
        dom.voucherFeedback.classList.add('is-error');
      }
    } else if (state.appliedVoucher && calc.valid) {
      if (dom.voucherFeedback) {
        dom.voucherFeedback.textContent = `✓ ${state.appliedVoucher.label} applied (-RM ${calc.discount.toFixed(2)})`;
        dom.voucherFeedback.classList.remove('is-error');
      }
    }

    if (dom.priceDiscountRow) {
      dom.priceDiscountRow.classList.toggle('hidden', calc.discount <= 0);
    }
    if (dom.priceDiscountLabel && state.appliedVoucher) {
      dom.priceDiscountLabel.textContent = `Voucher (${state.appliedVoucher.code})`;
    }
    if (dom.priceDiscountVal) {
      dom.priceDiscountVal.textContent = `-RM ${calc.discount.toFixed(2)}`;
    }
    if (dom.priceCreditRow) {
      dom.priceCreditRow.classList.toggle('hidden', calc.creditApplied <= 0);
    }
    if (dom.priceCreditVal) {
      dom.priceCreditVal.textContent = `-RM ${calc.creditApplied.toFixed(2)}`;
    }
    if (dom.priceFinal) {
      dom.priceFinal.textContent = `RM ${calc.finalAmount.toFixed(2)}`;
    }

    const email = (state.account && state.account.email) || '(my Google email)';
    const voucherNote =
      state.appliedVoucher && calc.valid ? `\nVoucher: ${state.appliedVoucher.code} (-RM ${calc.discount.toFixed(2)})` : '';
    const creditNote =
      calc.creditApplied > 0 ? `\nEst. Pro-Rata App Credit: -RM ${calc.creditApplied.toFixed(2)}` : '';
    const waText = isTuition
      ? `Hi TigaTales™! I would like to enrol in Reading & Writing Tuition (App included FREE):\n` +
        `• Email: ${email}\n` +
        `• Programme: ${plan.label} — ${plan.shortLabel} (RM ${calc.original.toFixed(2)}/mo)` +
        `${voucherNote}${creditNote}\n` +
        `• Est. Month 1 Payable: RM ${calc.finalAmount.toFixed(2)}\n` +
        `Please share available class slots and confirm my enrolment.`
      : `Hi TigaTales™! I would like to subscribe:\n` +
        `• Email: ${email}\n` +
        `• Plan: ${plan.label} (RM ${calc.original.toFixed(2)})` +
        `${voucherNote}\n` +
        `• Total Payable: RM ${calc.finalAmount.toFixed(2)}\n` +
        `Please share payment details / activate my family account.`;

    if (dom.btnSubscribeWhatsapp) {
      dom.btnSubscribeWhatsapp.href = buildWhatsAppLink(waText);
    }
  }

  async function applyVoucherCode() {
    if (!dom.voucherInput) return;
    const raw = dom.voucherInput.value.trim().toUpperCase();
    if (!raw) {
      state.appliedVoucher = null;
      if (dom.voucherFeedback) {
        dom.voucherFeedback.textContent = '';
        dom.voucherFeedback.classList.remove('is-error');
      }
      updatePriceSummary();
      return;
    }

    const plan = getSelectedPlan();
    if (dom.btnApplyVoucher) {
      dom.btnApplyVoucher.disabled = true;
      dom.btnApplyVoucher.textContent = 'Checking…';
    }

    try {
      const res = await AUTH.validateVoucher(raw, plan.priceRm);
      if (!res || !res.valid) {
        state.appliedVoucher = null;
        if (dom.voucherFeedback) {
          dom.voucherFeedback.textContent = (res && res.reason) || `Voucher "${raw}" is not valid.`;
          dom.voucherFeedback.classList.add('is-error');
        }
      } else {
        state.appliedVoucher = {
          code: res.code || raw,
          label: res.label || `${raw} Discount`,
          type: res.type || 'percent',
          value: Number(res.value || 0),
          maxDiscountRm: res.maxDiscountRm != null ? Number(res.maxDiscountRm) : null,
          minSpendRm: Number(res.minSpendRm || 0),
        };
      }
    } catch {
      state.appliedVoucher = null;
      if (dom.voucherFeedback) {
        dom.voucherFeedback.textContent = 'Could not verify voucher right now. Please try again.';
        dom.voucherFeedback.classList.add('is-error');
      }
    } finally {
      if (dom.btnApplyVoucher) {
        dom.btnApplyVoucher.disabled = false;
        dom.btnApplyVoucher.textContent = 'Apply';
      }
    }

    updatePriceSummary();
  }

  function formatCountdownHms(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  }

  function stopClaimCountdown() {
    if (state.claimTimerInterval) {
      clearInterval(state.claimTimerInterval);
      state.claimTimerInterval = null;
    }
  }

  function refreshPaymentClaimUI() {
    stopClaimCountdown();
    const claim = state.paymentClaim;

    if (!claim || claim.status !== 'pending') {
      if (dom.claimCountdownCard) dom.claimCountdownCard.classList.add('hidden');
      if (dom.expiredClaimBanner) dom.expiredClaimBanner.classList.add('hidden');
      return;
    }

    const tick = () => {
      const deadlineMs = new Date(claim.approvalDeadlineAt).getTime();
      const remaining = deadlineMs - Date.now();
      const hms = formatCountdownHms(remaining);

      if (dom.claimCountdownCard) dom.claimCountdownCard.classList.remove('hidden');
      if (dom.claimTimerDisplay) {
        dom.claimTimerDisplay.textContent = remaining > 0 ? hms : 'Review Due — Contact WhatsApp';
      }
      if (dom.claimTimerDetail) {
        dom.claimTimerDetail.textContent =
          `Plan: ${claim.planLabel} (RM ${Number(claim.finalAmountRm).toFixed(2)}` +
          `${claim.voucherCode ? ` • Voucher ${claim.voucherCode}` : ''}). ` +
          `Our team is verifying your payment and will activate your account within 24 hours.`;
      }
      if (dom.btnClaimWhatsapp) {
        const email = (state.account && state.account.email) || '';
        dom.btnClaimWhatsapp.href = buildWhatsAppLink(
          `Hi TigaTales™! I have completed payment for ${claim.planLabel} (RM ${Number(claim.finalAmountRm).toFixed(2)}) for account ${email}. Here is my payment receipt:`
        );
      }

      if (dom.expiredClaimBanner) {
        dom.expiredClaimBanner.classList.remove('hidden');
        dom.expiredClaimBanner.textContent =
          remaining > 0
            ? `⏳ Payment submitted (${claim.planLabel} • RM ${Number(claim.finalAmountRm).toFixed(2)}). Approval countdown: ${hms}`
            : `⏳ Payment verification in progress. Tap WhatsApp if you need urgent activation.`;
      }
    };

    tick();
    state.claimTimerInterval = setInterval(tick, 1000);
  }

  async function renderAccountModal() {
    const acct = state.account || {};
    if (dom.acctEmail) dom.acctEmail.textContent = acct.email || 'Pilot Access Mode';
    if (dom.acctPlan) dom.acctPlan.textContent = acct.planName || '7-Day Free Trial';
    if (dom.acctStart) dom.acctStart.textContent = formatMytDate(acct.createdAt);
    if (dom.acctEnd) dom.acctEnd.textContent = formatMytEndDateMidnight(acct.expiresAt);
    if (dom.acctDevices) {
      dom.acctDevices.textContent = `${acct.activeDevices || 1} / ${acct.maxDevices || 2} Devices`;
    }
    if (dom.acctChildrenList) {
      dom.acctChildrenList.textContent =
        Array.isArray(state.children) && state.children.length
          ? state.children.map((c) => `${c.avatar_emoji || '🦁'} ${c.child_name} (${c.age_group})`).join(', ')
          : '—';
    }
    if (dom.btnAcctManageChildren) {
      const t = UI_STRINGS[state.lang] || UI_STRINGS['en-GB'];
      dom.btnAcctManageChildren.textContent = t.manageReaders;
    }

    if (dom.btnContactWhatsapp) {
      dom.btnContactWhatsapp.href = buildWhatsAppLink(
        `Hi TigaTales™ Support! I have an enquiry about my account (${acct.email || 'parent'}).`
      );
    }
    if (dom.btnContactEmail && CONFIG.support && CONFIG.support.email) {
      dom.btnContactEmail.href = `mailto:${CONFIG.support.email}?subject=${encodeURIComponent('TigaTales™ Support Enquiry')}`;
    }

    renderAcctTuitionCard();
    renderPlanSelector();
    updatePriceSummary();
    state.paymentClaim = await AUTH.loadPaymentClaim();
    refreshPaymentClaimUI();
  }

  async function openAccountModal() {
    state.accountModalOpen = true;
    await renderAccountModal();
    if (dom.accountModal) dom.accountModal.classList.remove('hidden');
    pushNavState({ view: 'account' });
  }

  function closeAccountModal({ fromPopState = false } = {}) {
    state.accountModalOpen = false;
    stopClaimCountdown();
    if (dom.accountModal) dom.accountModal.classList.add('hidden');
    if (state.view === 'gate' && state.paymentClaim) {
      refreshPaymentClaimUI();
    }
    if (!fromPopState && window.history.state && window.history.state.view === 'account') {
      try {
        ignoreNextPopState = true;
        window.history.back();
      } catch {
        ignoreNextPopState = false;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Smart PWA "Install App" Banner (Never shown if already installed!)
  // -------------------------------------------------------------------------
  function isAppAlreadyInstalled() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator && window.navigator.standalone === true) return true;
      if (localStorage.getItem(CONFIG.storageKeys.pwaInstalled) === '1') return true;
    } catch {
      // Ignore
    }
    return false;
  }

  function isInstallPromptSnoozed() {
    try {
      const ts = Number(localStorage.getItem(CONFIG.storageKeys.pwaInstallDismissed) || '0');
      return ts > 0 && Date.now() - ts < 7 * 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  }

  function showInstallBannerIfEligible() {
    if (!dom.installBanner) return;
    if (isAppAlreadyInstalled() || isInstallPromptSnoozed()) {
      dom.installBanner.classList.add('hidden');
      return;
    }

    if (state.deferredInstallPrompt) {
      if (dom.installBannerTitle) dom.installBannerTitle.textContent = 'Install TigaTales™ App';
      if (dom.installBannerDesc) {
        dom.installBannerDesc.textContent = 'Add to your home screen for full-screen bedtime reading.';
      }
      if (dom.btnInstallNow) dom.btnInstallNow.textContent = 'Install';
      dom.installBanner.classList.remove('hidden');
    } else if (state.isIosSafariInstallable) {
      if (dom.installBannerTitle) dom.installBannerTitle.textContent = 'Install TigaTales™ on iPad / iPhone';
      if (dom.installBannerDesc) {
        dom.installBannerDesc.textContent = 'Tap the Share button ⬆ then "Add to Home Screen".';
      }
      if (dom.btnInstallNow) dom.btnInstallNow.textContent = 'Got it';
      dom.installBanner.classList.remove('hidden');
    }
  }

  function initInstallPrompt() {
    if (isAppAlreadyInstalled()) return;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      showInstallBannerIfEligible();
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      try {
        localStorage.setItem(CONFIG.storageKeys.pwaInstalled, '1');
      } catch {
        // Ignore
      }
      if (dom.installBanner) dom.installBanner.classList.add('hidden');
    });

    // Detect iOS / iPadOS Safari (which doesn't fire beforeinstallprompt)
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIos && isSafari) {
      state.isIosSafariInstallable = true;
      setTimeout(() => showInstallBannerIfEligible(), 1800);
    }
  }

  // -------------------------------------------------------------------------
  // Swipe Gesture & Keyboard Support (Edge-Swipe Safe Zone for Android Back)
  // -------------------------------------------------------------------------
  function installSwipeAndKeyboard() {
    let touchStartX = 0;
    let touchStartY = 0;

    dom.bookStage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );

    dom.bookStage.addEventListener(
      'touchend',
      (e) => {
        if (e.changedTouches.length !== 1) return;
        if (state.wordModalOpen || state.accountModalOpen || state.childDialogOpen) return;
        // Ignore OS edge-back swipes (< 24px from left/right bezel) so they don't double-fire with popstate
        if (touchStartX < 24 || touchStartX > window.innerWidth - 24) return;

        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;

        if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          unlockAudioOnGesture();
          if (dx < 0 && state.pageIndex < getTotalSlides() - 1) {
            if (state.pageIndex === 0) {
              startReadingFromCover();
            } else {
              goToPage(state.pageIndex + 1);
            }
          } else if (dx > 0 && state.pageIndex > 0) {
            goToPage(state.pageIndex - 1);
          }
        }
      },
      { passive: true }
    );

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.wordModalOpen) {
        closeWordModal();
        return;
      }
      if (e.key === 'Escape' && state.accountModalOpen) {
        closeAccountModal();
        return;
      }
      if (state.wordModalOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const tgt = e.target;
        const inEditable =
          tgt &&
          (tgt.tagName === 'INPUT' ||
            tgt.tagName === 'TEXTAREA' ||
            tgt.tagName === 'SELECT' ||
            tgt.isContentEditable);
        const inTablist = tgt && typeof tgt.closest === 'function' && tgt.closest('.dict-lang-tabs');
        if (!inEditable && !inTablist) {
          e.preventDefault();
          unlockAudioOnGesture();
          navigateDictWord(e.key === 'ArrowLeft' ? -1 : 1);
          return;
        }
      }
      if (state.view !== 'reader' || state.wordModalOpen || state.accountModalOpen || state.childDialogOpen) return;
      if (e.key === 'ArrowRight') {
        unlockAudioOnGesture();
        if (state.pageIndex === 0) {
          startReadingFromCover();
        } else {
          goToPage(state.pageIndex + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        unlockAudioOnGesture();
        goToPage(state.pageIndex - 1);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Event Wiring & Bootstrap
  // -------------------------------------------------------------------------
  async function handleSignOut() {
    stopAudio();
    pauseBedtimeAudio();
    closeChildSwitcherDialog({ fromPopState: true });
    closeWordModal({ fromPopState: true });
    closeAccountModal({ fromPopState: true });
    exitReadingFullscreen();
    releaseScreenWakeLock();
    await AUTH.signOut();
    state.account = null;
    state.children = [];
    state.activeChildId = '';
    state.pageIndex = 0;
    dom.gateInput.value = '';
    dom.parentEmailInput.value = '';
    dom.otpCodeInput.value = '';
    configureGateView();
  }

  function wireEvents() {
    // Mode A: Pilot Access Code Gate
    dom.pilotGateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (AUTH.verifyPilotCode(dom.gateInput.value)) {
        dom.gateError.textContent = '';
        state.account = { mode: 'pilot', planName: 'Pilot Access' };
        unlockAudioOnGesture();
        await openLibrary();
      } else {
        dom.gateError.textContent = 'That access code did not match. Please check with your parent or teacher.';
        dom.gateInput.focus();
        dom.gateInput.select();
      }
    });

    dom.gateInput.addEventListener('input', () => {
      if (dom.gateError.textContent) dom.gateError.textContent = '';
    });

    // Mode B Primary: Continue with Google OAuth (Unlimited, RM 0, zero email rate limits)
    if (dom.btnGoogleSignin) {
      dom.btnGoogleSignin.addEventListener('click', async () => {
        dom.gateError.textContent = '';
        dom.btnGoogleSignin.disabled = true;
        if (dom.btnGoogleLabel) {
          dom.btnGoogleLabel.textContent = 'Opening Google Sign-In…';
        }
        try {
          await AUTH.signInWithGoogle();
        } catch (err) {
          const msg = (err && err.message) || '';
          if (/provider is not enabled/i.test(msg)) {
            dom.gateError.textContent =
              'Google Sign-In is not enabled in Supabase yet. Enable Providers → Google in your Supabase Dashboard.';
          } else {
            dom.gateError.textContent = msg || 'Could not start Google Sign-In. Please try again.';
          }
          dom.btnGoogleSignin.disabled = false;
          if (dom.btnGoogleLabel) {
            dom.btnGoogleLabel.textContent = 'Continue with Google';
          }
        }
      });
    }

    // Mode B Fallback Step 1: Send Magic Link / Login Email
    dom.otpEmailForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = dom.parentEmailInput.value.trim();
      if (!email || !email.includes('@')) {
        dom.gateError.textContent = 'Please enter a valid parent email address.';
        return;
      }

      dom.gateError.textContent = '';
      dom.btnSendOtp.disabled = true;
      dom.btnSendOtp.textContent = 'Sending Email…';

      try {
        const res = await AUTH.sendEmailOtp(email);
        state.pendingOtpEmail = res.email;
        dom.otpSentHint.textContent = `Check ${res.email} (and Spam/Promotions) and tap the login link to open TigaTales™!`;
        dom.otpEmailForm.classList.add('hidden');
        dom.otpVerifyForm.classList.remove('hidden');
        dom.otpCodeInput.value = '';
      } catch (err) {
        dom.gateError.textContent = (err && err.message) || 'Could not send login email. Please try again.';
      } finally {
        dom.btnSendOtp.disabled = false;
        dom.btnSendOtp.textContent = 'Send Login Link to Email';
      }
    });

    // Mode B Step 2: Optional OTP Code Verification
    dom.otpVerifyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = dom.otpCodeInput.value.trim();
      if (code.length < 6) {
        dom.gateError.textContent = 'Tap the link in your email, or enter a 6–8 digit code if shown.';
        return;
      }

      dom.gateError.textContent = '';
      dom.btnVerifyOtp.disabled = true;
      dom.btnVerifyOtp.textContent = 'Verifying…';

      try {
        const res = await AUTH.verifyEmailOtp(state.pendingOtpEmail, code);
        if (res.ok) {
          state.account = {
            mode: 'supabase',
            email: state.pendingOtpEmail,
            planName: res.plan_name || '7-Day Free Trial',
            subscriptionStatus: res.subscription_status || 'trial',
            activeDevices: res.active_devices || 1,
            maxDevices: res.max_devices || 2,
          };
          unlockAudioOnGesture();
          const toast = res.kicked_oldest
            ? 'Signed in! Your oldest device was automatically signed out (2-device family limit).'
            : '';
          await openLibrary({ toast });
        } else if (res.reason === 'subscription_expired') {
          configureGateView({ mode: 'supabase', expired: true });
        } else {
          dom.gateError.textContent = 'Could not verify your subscription status. Please try again.';
        }
      } catch (err) {
        dom.gateError.textContent = (err && err.message) || 'Invalid or expired code. Please try again.';
      } finally {
        dom.btnVerifyOtp.disabled = false;
        dom.btnVerifyOtp.textContent = 'Verify Code';
      }
    });

    dom.btnOtpBack.addEventListener('click', () => {
      dom.gateError.textContent = '';
      dom.otpVerifyForm.classList.add('hidden');
      dom.otpEmailForm.classList.remove('hidden');
      dom.parentEmailInput.focus();
    });

    dom.btnExpiredSignout.addEventListener('click', handleSignOut);
    dom.btnLibrarySignout.addEventListener('click', handleSignOut);
    dom.btnLock.addEventListener('click', handleSignOut);

    // Library language switch
    dom.libLangButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang;
        if (!nextLang || nextLang === state.lang) return;
        state.lang = nextLang;
        savePreferences();
        renderLibrary();
      });
    });

    // Reader top bar controls
    dom.btnLibrary.addEventListener('click', () => {
      openLibrary();
    });

    dom.btnHome.addEventListener('click', () => {
      unlockAudioOnGesture();
      exitReadingFullscreen();
      goToPage(0);
    });

    dom.btnFullscreen.addEventListener('click', () => {
      unlockAudioOnGesture();
      toggleReadingFullscreen();
    });

    // Bedtime Story Mode toggle (soft original lullaby loop — zero AI tokens)
    if (dom.btnBedtime) {
      dom.btnBedtime.addEventListener('click', toggleBedtimeMode);
    }

    // Account, Subscription, Voucher, 24h Countdown & Contact Modal
    if (dom.btnOpenAccount) {
      dom.btnOpenAccount.addEventListener('click', openAccountModal);
    }
    if (dom.btnExpiredPlans) {
      dom.btnExpiredPlans.addEventListener('click', openAccountModal);
    }
    if (dom.btnCloseAccount) {
      dom.btnCloseAccount.addEventListener('click', () => closeAccountModal());
    }
    if (dom.accountModal) {
      dom.accountModal.addEventListener('click', (e) => {
        if (e.target === dom.accountModal) closeAccountModal();
      });
    }

    // Native "Who is reading?" Child Profile Switcher <dialog>
    if (dom.btnChildSwitcher) {
      dom.btnChildSwitcher.addEventListener('click', () => openChildSwitcherDialog());
    }
    if (dom.btnAcctManageChildren) {
      dom.btnAcctManageChildren.addEventListener('click', () => {
        closeAccountModal();
        setTimeout(() => openChildSwitcherDialog(), 0);
      });
    }
    if (dom.btnCloseChildDialog) {
      dom.btnCloseChildDialog.addEventListener('click', () => closeChildSwitcherDialog());
    }
    if (dom.btnAddChildOpen) {
      dom.btnAddChildOpen.addEventListener('click', () => openChildForm(null));
    }
    if (dom.btnChildFormCancel) {
      dom.btnChildFormCancel.addEventListener('click', () => {
        state.childFormMode = 'picker';
        if (dom.childFormError) dom.childFormError.textContent = '';
        renderChildSwitcherDialog();
      });
    }
    if (dom.childNameInput) {
      dom.childNameInput.addEventListener('input', () => {
        if (dom.childFormError) dom.childFormError.textContent = '';
        dom.childNameInput.removeAttribute('aria-invalid');
      });
    }
    if (dom.childDialog) {
      dom.childDialog.addEventListener('close', () => {
        state.childDialogOpen = false;
        state.childFormMode = 'picker';
        try {
          sessionStorage.setItem('tkr_child_picked_session_v1', '1');
        } catch {
          // Ignore
        }
        const fromPop = closingChildFromPopState;
        closingChildFromPopState = false;
        if (!fromPop && window.history.state && window.history.state.view === 'child-switcher') {
          try {
            ignoreNextPopState = true;
            window.history.back();
          } catch {
            ignoreNextPopState = false;
          }
        }
      });

      // Modern Web Guidance Safari fallback for <dialog closedby="any">
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        const outside = (e, dlg) => {
          const r = dlg.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        let pressedOutside = false;
        dom.childDialog.addEventListener('pointerdown', (e) => {
          pressedOutside = outside(e, dom.childDialog);
        });
        dom.childDialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dom.childDialog)) dom.childDialog.close();
        });
      }
    }
    if (dom.childProfileForm) {
      dom.childProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const t = UI_STRINGS[state.lang] || UI_STRINGS['en-GB'];
        const cleanName = dom.childNameInput ? dom.childNameInput.value.trim() : '';
        if (!cleanName) {
          if (dom.childFormError) dom.childFormError.textContent = t.childNameReq;
          if (dom.childNameInput) {
            dom.childNameInput.setAttribute('aria-invalid', 'true');
            dom.childNameInput.focus();
          }
          return;
        }
        const ageInput = dom.childProfileForm.querySelector('input[name="age_group"]:checked');
        const avatarInput = dom.childProfileForm.querySelector('input[name="avatar_emoji"]:checked');
        const editId = dom.childFormId && dom.childFormId.value ? dom.childFormId.value : null;

        if (dom.btnChildFormSave) dom.btnChildFormSave.disabled = true;
        if (dom.childFormError) dom.childFormError.textContent = '';
        try {
          const saved = await AUTH.saveChildProfile({
            id: editId,
            childName: cleanName,
            ageGroup: ageInput ? ageInput.value : '4-6',
            avatarEmoji: avatarInput ? avatarInput.value : '🦁',
          });
          state.children = await AUTH.loadChildProfiles();
          if (saved && saved.id) {
            await selectActiveChild(saved.id);
          } else {
            state.childFormMode = 'picker';
            renderChildSwitcherDialog();
          }
        } catch (err) {
          if (dom.childFormError) {
            dom.childFormError.textContent = (err && err.message) || 'Could not save child profile.';
          }
        } finally {
          if (dom.btnChildFormSave) dom.btnChildFormSave.disabled = false;
        }
      });
    }
    if (dom.btnChildFormDelete) {
      dom.btnChildFormDelete.addEventListener('click', async () => {
        const editId = dom.childFormId && dom.childFormId.value ? dom.childFormId.value : '';
        if (!editId) return;
        const target = state.children.find((c) => c.id === editId);
        const t = UI_STRINGS[state.lang] || UI_STRINGS['en-GB'];
        if (!window.confirm(t.childRemoveConfirm((target && target.child_name) || 'this child'))) {
          return;
        }
        dom.btnChildFormDelete.disabled = true;
        if (dom.childFormError) dom.childFormError.textContent = '';
        try {
          await AUTH.deleteChildProfile(editId);
          state.children = await AUTH.loadChildProfiles();
          const fallback = state.children.find((c) => c.is_default) || state.children[0] || null;
          const uid = await resolveCurrentUid();
          state.activeChildId = fallback ? fallback.id : '';
          if (fallback) AUTH.setActiveChildId(uid, fallback.id);
          syncChildSwitcherPill();
          state.progressMap = await AUTH.loadAllProgress(state.activeChildId || null);
          state.childFormMode = 'picker';
          renderTuitionBanner();
          renderLibrary();
          renderChildSwitcherDialog();
        } catch (err) {
          if (dom.childFormError) {
            dom.childFormError.textContent = (err && err.message) || 'Could not remove child profile.';
          }
        } finally {
          dom.btnChildFormDelete.disabled = false;
        }
      });
    }
    // Word Dictionary & Interactive Hanzi Stroke Studio Modal
    if (dom.btnCloseWordDict) {
      dom.btnCloseWordDict.addEventListener('click', () => closeWordModal());
    }
    if (dom.wordDictModal) {
      dom.wordDictModal.addEventListener('click', (e) => {
        if (e.target === dom.wordDictModal) closeWordModal();
      });
    }
    if (dom.btnDictListen) {
      dom.btnDictListen.addEventListener('click', playWordDictAudio);
    }
    if (dom.dictTabButtons && dom.dictTabButtons.length) {
      dom.dictTabButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const lang = btn.dataset.dictLang;
          if (lang) switchDictLang(lang);
        });
      });
    }
    if (dom.btnDictPrevWord) {
      dom.btnDictPrevWord.addEventListener('click', () => {
        unlockAudioOnGesture();
        navigateDictWord(-1);
      });
    }
    if (dom.btnDictNextWord) {
      dom.btnDictNextWord.addEventListener('click', () => {
        unlockAudioOnGesture();
        navigateDictWord(1);
      });
    }
    if (dom.planTabButtons && dom.planTabButtons.length) {
      dom.planTabButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextTab = btn.dataset.planTab === 'tuition' ? 'tuition' : 'app';
          if (state.selectedPlanTab === nextTab) return;
          state.selectedPlanTab = nextTab;
          const list = getActivePlanList();
          if (list.length) {
            state.selectedPlanId = nextTab === 'tuition' ? list[0].id : list[list.length - 1].id;
          }
          renderPlanSelector();
          updatePriceSummary();
        });
      });
    }
    if (dom.btnApplyVoucher) {
      dom.btnApplyVoucher.addEventListener('click', applyVoucherCode);
    }
    if (dom.voucherInput) {
      dom.voucherInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyVoucherCode();
        }
      });
    }
    if (dom.btnSubmitPaymentClaim) {
      dom.btnSubmitPaymentClaim.addEventListener('click', async () => {
        const plan = getSelectedPlan();
        const calc = computeDiscountedPricing(plan, state.appliedVoucher);
        const claim = await AUTH.submitPaymentClaim({
          planId: plan.id,
          planLabel: plan.label,
          originalAmountRm: calc.original,
          voucherCode: state.appliedVoucher && calc.valid ? state.appliedVoucher.code : '',
          discountRm: calc.valid ? calc.discount : 0,
          creditAppliedRm: calc.creditApplied || 0,
          revenueCategory: plan.category || 'app',
          finalAmountRm: calc.finalAmount,
          email: (state.account && state.account.email) || '',
        });
        state.paymentClaim = claim;
        refreshPaymentClaimUI();
        if (dom.claimCountdownCard) {
          dom.claimCountdownCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }
    if (dom.btnClaimRecheck) {
      dom.btnClaimRecheck.addEventListener('click', async () => {
        dom.btnClaimRecheck.disabled = true;
        dom.btnClaimRecheck.textContent = 'Checking…';
        try {
          const ok = await verifyLiveSession(true);
          if (ok && state.account && state.account.subscriptionStatus === 'active') {
            closeAccountModal({ fromPopState: true });
            await openLibrary({ toast: 'Your TigaTales™ subscription is active! Happy reading!' });
          } else {
            await renderAccountModal();
          }
        } finally {
          dom.btnClaimRecheck.disabled = false;
          dom.btnClaimRecheck.textContent = 'Check Activation Now';
        }
      });
    }

    // Smart PWA Install App Banner
    if (dom.btnInstallNow) {
      dom.btnInstallNow.addEventListener('click', async () => {
        if (state.deferredInstallPrompt) {
          try {
            state.deferredInstallPrompt.prompt();
            const choice = await state.deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
              try {
                localStorage.setItem(CONFIG.storageKeys.pwaInstalled, '1');
              } catch {
                // Ignore
              }
            }
          } catch {
            // Ignore
          }
          state.deferredInstallPrompt = null;
          if (dom.installBanner) dom.installBanner.classList.add('hidden');
        } else {
          // iOS Safari tip acknowledged
          try {
            localStorage.setItem(CONFIG.storageKeys.pwaInstallDismissed, String(Date.now()));
          } catch {
            // Ignore
          }
          if (dom.installBanner) dom.installBanner.classList.add('hidden');
        }
      });
    }
    if (dom.btnInstallDismiss) {
      dom.btnInstallDismiss.addEventListener('click', () => {
        try {
          localStorage.setItem(CONFIG.storageKeys.pwaInstallDismissed, String(Date.now()));
        } catch {
          // Ignore
        }
        if (dom.installBanner) dom.installBanner.classList.add('hidden');
      });
    }

    // Instant language switch without losing current page number
    dom.langButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang;
        if (!nextLang || nextLang === state.lang) return;
        unlockAudioOnGesture();
        stopAudio();
        state.lang = nextLang;
        savePreferences();
        const lastIndex = getTotalSlides() - 1;
        if (state.story && state.pageIndex === lastIndex) {
          recordCurrentProgress(true);
        }
        const isStoryPage = state.story && state.pageIndex >= 1 && state.pageIndex <= state.story.pages.length;
        renderCurrentView({
          autoPlay: isStoryPage && state.readingMode !== 'silent',
        });
      });
    });

    // Three reading modes
    dom.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.mode;
        if (!nextMode || nextMode === state.readingMode) return;
        unlockAudioOnGesture();
        stopAudio();
        state.readingMode = nextMode;
        savePreferences();
        syncHeaderControls();

        const isStoryPage = state.story && state.pageIndex >= 1 && state.pageIndex <= state.story.pages.length;
        if (isStoryPage && (nextMode === 'auto' || nextMode === 'manual')) {
          playCurrentStoryPage(false);
        }
      });
    });

    // Suku Kata & Pinyin toggles
    dom.toggleSukuKata.addEventListener('click', () => {
      state.showSukuKata = !state.showSukuKata;
      savePreferences();
      renderCurrentView({ autoPlay: false });
    });

    dom.togglePinyin.addEventListener('click', () => {
      state.showPinyin = !state.showPinyin;
      savePreferences();
      renderCurrentView({ autoPlay: false });
    });

    // Bottom Previous / Next buttons
    dom.btnPrev.addEventListener('click', () => {
      unlockAudioOnGesture();
      goToPage(state.pageIndex - 1);
    });

    dom.btnNext.addEventListener('click', () => {
      if (state.pageIndex === 0) {
        startReadingFromCover();
      } else {
        unlockAudioOnGesture();
        goToPage(state.pageIndex + 1);
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  async function init() {
    // Detect Teacher Portal classroom launch params (?classroom=1&book=<bookId>)
    try {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('classroom') === '1') {
        state.classroomMode = true;
        state.pendingClassroomBook = qs.get('book') || '';
        document.body.classList.add('classroom-mode');
      }
    } catch {
      // Ignore malformed query string
    }

    // Stamp current version badge across Gate, Library, Reader & Account modal
    if (CONFIG.appVersion) {
      dom.versionBadges.forEach((el) => {
        el.textContent = CONFIG.appVersion;
      });
    }

    installAntiLeakGuards();
    installVisibilityHandlers();
    installFullscreenListeners();
    installBackNavigationGuard();
    initInstallPrompt();
    loadPreferences();
    dom.gateCoverImg.src = CONFIG.resolveMediaUrl('assets/images/cover.webp');
    wireEvents();
    installSwipeAndKeyboard();
    registerServiceWorker();

    const urlErr = AUTH.consumeUrlError();
    if (urlErr) {
      configureGateView({
        mode: 'supabase',
        notice: `Sign-in issue: ${urlErr}. Please try signing in again below.`,
      });
    } else if (AUTH.hasPendingRedirect()) {
      configureGateView({
        mode: 'supabase',
        notice: 'Signing you in and unlocking your family library…',
      });
    }

    AUTH.onSignedIn(async () => {
      if (state.view === 'gate') {
        const res = await AUTH.checkSession({ force: true });
        if (res.authorized) {
          state.account = res;
          const toast = res.kickedOldest
            ? 'Signed in! Your oldest device was automatically signed out (2-device family limit).'
            : '';
          await openLibrary({ toast });
        } else if (res.reason === 'subscription_expired') {
          state.account = res;
          state.paymentClaim = await AUTH.loadPaymentClaim();
          configureGateView({ mode: 'supabase', expired: true });
        }
      }
    });

    if (!urlErr) {
      const ok = await verifyLiveSession(true);
      if (ok) {
        const toast =
          state.account && state.account.kickedOldest
            ? 'Signed in! Your oldest device was automatically signed out (2-device family limit).'
            : '';
        await openLibrary({ toast });
      }
    }
  }

  init();
})();
