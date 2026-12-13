/**
 * Little Sprout Trilingual Graded-Reader PWA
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
      librarySub: 'Graded trilingual books organised by age for growing readers.',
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
      tapWordHint: 'Tap any highlighted word to hear it',
      prev: 'Previous',
      next: 'Next',
      finish: 'Words Review',
      readAgain: 'Read Again',
      coverLabel: 'Cover',
      reviewLabel: 'Review',
      pageOf: (n, total) => `Page ${n} of ${total}`,
      tapToHearShort: 'Listen',
    },
    'ms-MY': {
      libraryHeading: 'Pilih Buku Cerita',
      librarySub: 'Buku bacaan tiga bahasa mengikut peringkat umur kanak-kanak.',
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
      tapWordHint: 'Ketik perkataan yang diserlahkan untuk mendengar sebutannya',
      prev: 'Sebelum',
      next: 'Seterusnya',
      finish: 'Ulang Kaji',
      readAgain: 'Baca Semula',
      coverLabel: 'Kulit',
      reviewLabel: 'Ulang Kaji',
      pageOf: (n, total) => `Halaman ${n} / ${total}`,
      tapToHearShort: 'Dengar',
    },
    'zh-CN': {
      libraryHeading: '选择一本绘本',
      librarySub: '按年龄分级的三语绘本，陪伴孩子快乐阅读。',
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
      tapWordHint: '点击高亮词语，听一听发音',
      prev: '上一页',
      next: '下一页',
      finish: '词语复习',
      readAgain: '再读一遍',
      coverLabel: '封面',
      reviewLabel: '复习',
      pageOf: (n, total) => `第 ${n} / ${total} 页`,
      tapToHearShort: '听发音',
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
    account: null,
    pendingOtpEmail: '',

    story: null,
    currentBookMeta: null,
    pageIndex: 0, // 0 = Cover, 1..12 = Story pages, 13 = Review page
    lang: CONFIG.defaults.language,
    readingMode: CONFIG.defaults.readingMode, // 'auto' | 'manual' | 'silent'
    showPinyin: CONFIG.defaults.showPinyin,
    showSukuKata: CONFIG.defaults.showSukuKata,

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
  };

  let nativeFullscreenActive = false;

  // DOM References
  const dom = {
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
    btnSubscribeLink: document.getElementById('btn-subscribe-link'),
    btnExpiredSignout: document.getElementById('btn-expired-signout'),

    // Library
    libraryShell: document.getElementById('library-shell'),
    libraryHeading: document.getElementById('library-heading'),
    librarySub: document.getElementById('library-sub'),
    libraryToast: document.getElementById('library-toast'),
    ageFilterBar: document.getElementById('age-filter-bar'),
    bookshelfGrid: document.getElementById('bookshelf-grid'),
    accountStatusPill: document.getElementById('account-status-pill'),
    btnLibrarySignout: document.getElementById('btn-library-signout'),
    libLangButtons: Array.from(document.querySelectorAll('.lib-lang-btn')),

    // Reader
    readerShell: document.getElementById('reader-shell'),
    bookStage: document.getElementById('book-stage'),
    btnLibrary: document.getElementById('btn-library'),
    btnHome: document.getElementById('btn-home'),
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

    audio: document.getElementById('narrator-audio'),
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
        // Lightweight throttled 2-device check when returning to app
        if (state.view !== 'gate' && AUTH.isSupabaseMode()) {
          verifyLiveSession(false);
        }
      } else if (document.visibilityState === 'hidden' && state.fallbackVideoEl) {
        try {
          state.fallbackVideoEl.pause();
        } catch {
          // Ignore
        }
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
    dom.btnFullscreen.setAttribute('aria-pressed', String(active));
    dom.iconFsEnter.classList.toggle('hidden', active);
    dom.iconFsExit.classList.toggle('hidden', !active);
  }

  function enterReadingFullscreen() {
    state.immersiveMode = true;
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
      enterReadingFullscreen();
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
      dom.gateSubtitle.textContent = 'Your family trial has ended. Renew to unlock all trilingual storybooks.';
      dom.expiredPanel.classList.remove('hidden');
      if (CONFIG.subscribeUrl) {
        dom.btnSubscribeLink.href = CONFIG.subscribeUrl;
        dom.btnSubscribeLink.classList.remove('hidden');
      } else {
        dom.btnSubscribeLink.classList.add('hidden');
      }
    } else if (isSb) {
      dom.gateKicker.textContent = '7-Day Free Trial • Ages 3–8';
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
      dom.gateFoot.textContent = '1-tap Google Sign-In • Max 2 active devices per account';
    } else {
      dom.gateKicker.textContent = 'Pilot Library • Ages 3–8';
      dom.gateSubtitle.textContent =
        'Graded storybooks in UK English, Bahasa Malaysia, and Mandarin. Parents, enter your access code.';
      dom.pilotGateForm.classList.remove('hidden');
      dom.gateFoot.textContent = 'Pilot streaming edition • Smartphone & Tablet Ready';
    }

    showView('gate');
  }

  async function verifyLiveSession(force = false) {
    const res = await AUTH.checkSession({ force });
    if (res.authorized) {
      if (!res.throttled && !res.offlineFallback) {
        state.account = res;
        syncAccountPill();
      }
      return true;
    }

    stopAudio();
    exitReadingFullscreen();
    releaseScreenWakeLock();

    if (res.reason === 'device_limit_kicked') {
      configureGateView({
        mode: 'supabase',
        notice:
          'You were signed out because your account was opened on a 3rd device (maximum 2 family devices at once). Sign in again anytime.',
      });
    } else if (res.reason === 'subscription_expired') {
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
      const devs = `${state.account.activeDevices || 1}/${state.account.maxDevices || 2} Devices`;
      dom.accountStatusPill.textContent = `${label} • ${devs}`;
    } else {
      dom.accountStatusPill.textContent = 'Pilot Access';
    }
  }

  // -------------------------------------------------------------------------
  // Age-Categorised Bookshelf Rendering
  // -------------------------------------------------------------------------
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

    if (toast) {
      dom.libraryToast.textContent = toast;
      dom.libraryToast.classList.remove('hidden');
    } else {
      dom.libraryToast.classList.add('hidden');
    }

    // Age Filter Tabs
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

    dom.bookshelfGrid.innerHTML = '';
    books.forEach((book) => {
      const isAvail = book.status === 'available';
      const prog = state.progressMap[book.id] || { lastPage: 0, completed: false };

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

      const title = document.createElement('h2');
      title.className = 'book-tile-title';
      title.textContent = book.title[state.lang] || book.title['en-GB'];

      const desc = document.createElement('p');
      desc.className = 'book-tile-desc';
      desc.textContent = book.description[state.lang] || book.description['en-GB'];

      const footer = document.createElement('div');
      footer.className = 'book-tile-footer';

      const progressTag = document.createElement('span');
      progressTag.className = 'book-progress-tag';
      if (isAvail) {
        if (prog.completed) {
          progressTag.textContent = `✓ ${t.completed}`;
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
      body.append(title, desc, footer);
      card.append(cover, body);
      dom.bookshelfGrid.appendChild(card);
    });
  }

  async function openLibrary({ toast = '' } = {}) {
    stopAudio();
    exitReadingFullscreen();
    releaseScreenWakeLock();
    showView('library');

    try {
      await loadCatalog();
      state.progressMap = await AUTH.loadAllProgress();
      renderLibrary({ toast });
    } catch (err) {
      dom.bookshelfGrid.innerHTML = `<p class="gate-error">Could not load library. Please refresh.</p>`;
      console.error(err);
    }
  }

  // -------------------------------------------------------------------------
  // Mobile Audio Unlock & Playback Engine (iOS Safari + Android Chrome)
  // -------------------------------------------------------------------------
  function unlockAudioOnGesture() {
    requestScreenWakeLock();
    if (state.audioUnlocked) return;
    state.audioUnlocked = true;
    try {
      dom.audio.muted = true;
      dom.audio.src = CONFIG.resolveCoverAudioUrl(state.lang);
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
    syncPlayButtonUI();

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch((err) => {
        if (state.playbackNonce !== myNonce) return;
        state.isPlaying = false;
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

    const url = CONFIG.resolvePageAudioUrl(state.lang, state.pageIndex);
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
    syllables.forEach((syl, idx) => {
      const span = document.createElement('span');
      span.className = idx % 2 === 0 ? 'syl-0' : 'syl-1';
      span.textContent = syl;
      frag.appendChild(span);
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
          const url = CONFIG.resolveWordAudioUrl(state.lang, tok.target);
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
      playAudioUrl(CONFIG.resolveCoverAudioUrl(state.lang), { isWord: true, highlightEl: listenBtn });
    });

    actions.append(startBtn, listenBtn);
    body.append(badge, h1, actions);
    card.append(artWrap, body);
    return card;
  }

  function renderStoryPage(pageNum) {
    const t = UI_STRINGS[state.lang];
    const pageObj = state.story.pages[pageNum - 1];

    const card = document.createElement('article');
    card.className = 'page-card story-card-layout';

    const artWrap = document.createElement('div');
    artWrap.className = 'story-art-wrap protected-media';

    const pageBadge = document.createElement('div');
    pageBadge.className = 'page-number-badge';
    pageBadge.textContent = `${pageNum} / ${state.story.pages.length}`;

    const img = document.createElement('img');
    img.src = CONFIG.resolveMediaUrl(pageObj.image);
    img.alt = pageObj.scene || `Story page ${pageNum}`;
    img.draggable = false;

    const shield = document.createElement('div');
    shield.className = 'media-shield';

    artWrap.append(pageBadge, img, shield);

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

    const hint = document.createElement('div');
    hint.className = 'audio-hint';
    hint.textContent = t.tapWordHint;

    textPanel.append(sentenceEl, audioRow, hint);
    card.append(artWrap, textPanel);

    if (pageNum < state.story.pages.length) {
      const nextImg = new Image();
      nextImg.src = CONFIG.resolveMediaUrl(state.story.pages[pageNum].image);
    }

    return card;
  }

  function renderReviewPage() {
    const t = UI_STRINGS[state.lang];
    const review = state.story.reviewPage;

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

      const others = ['en-GB', 'ms-MY', 'zh-CN']
        .filter((l) => l !== state.lang)
        .map((l) => word[l])
        .join(' • ');
      const cross = document.createElement('div');
      cross.className = 'vocab-cross';
      cross.textContent = others;
      tile.appendChild(cross);

      const spk = document.createElement('div');
      spk.className = 'vocab-speaker-icon';
      spk.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        </svg>
        <span>${t.tapToHearShort}</span>
      `;
      tile.appendChild(spk);

      tile.addEventListener('click', () => {
        unlockAudioOnGesture();
        const url = CONFIG.resolveWordAudioUrl(state.lang, word.id);
        playAudioUrl(url, { isWord: true, highlightEl: tile, allowAutoFlip: false });
      });

      grid.appendChild(tile);
    });

    const againBtn = document.createElement('button');
    againBtn.type = 'button';
    againBtn.className = 'primary-cta';
    againBtn.textContent = t.readAgain;
    againBtn.addEventListener('click', () => {
      unlockAudioOnGesture();
      goToPage(1);
    });

    card.append(cel, h1, sub, grid, againBtn);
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

  function goToPage(targetIndex, { triggeredByAutoFlip = false } = {}) {
    if (!state.story) return;
    const lastIndex = getTotalSlides() - 1;
    const clamped = Math.max(0, Math.min(lastIndex, targetIndex));
    stopAudio();
    state.pageIndex = clamped;

    // Persist reading progress (local immediately, cloud on milestone/review to keep Supabase usage tiny)
    if (state.story.bookId && clamped >= 1) {
      const isDone = clamped === lastIndex;
      const savedPage = Math.min(clamped, state.story.pages.length);
      state.progressMap[state.story.bookId] = {
        lastPage: savedPage,
        completed: Boolean((state.progressMap[state.story.bookId] || {}).completed || isDone),
      };
      if (isDone || clamped === 1 || clamped % 4 === 0) {
        AUTH.saveBookProgress(state.story.bookId, savedPage, isDone);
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
  // Swipe Gesture & Keyboard Support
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
      if (state.view !== 'reader') return;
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
    exitReadingFullscreen();
    releaseScreenWakeLock();
    await AUTH.signOut();
    state.account = null;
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
        dom.otpSentHint.textContent = `Check ${res.email} (and Spam/Promotions) and tap the login link to open Little Sprout Reader!`;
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

    // Instant language switch without losing current page number
    dom.langButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang;
        if (!nextLang || nextLang === state.lang) return;
        unlockAudioOnGesture();
        stopAudio();
        state.lang = nextLang;
        savePreferences();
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
    installAntiLeakGuards();
    installVisibilityHandlers();
    installFullscreenListeners();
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
