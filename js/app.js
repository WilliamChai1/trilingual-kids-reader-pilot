/**
 * Little Sprout Trilingual Graded-Reader PWA
 * Core reader controller:
 * - Subscriber access gate persisted in localStorage
 * - 14-slide book engine (Index 0 = Cover, 1..12 = Story Pages, 13 = Words We Learned)
 * - Instant trilingual switcher (en-GB | ms-MY | zh-CN) without losing page number
 * - Bahasa Malaysia Suku Kata colour-coding toggle & Mandarin Pinyin Ruby toggle
 * - Three Reading Modes: Read to Me (Auto-Flip 1.5s), With Audio (Manual Flip), Read Myself (Silent)
 * - Dual-layer Screen Wake Lock (navigator.wakeLock + silent micro-video fallback) so screen never sleeps while reading
 * - Auto Fullscreen on "Start Reading" (Fullscreen API + immersive full-viewport fallback + toggle button)
 * - Mobile iOS Safari & Xiaomi Android Chrome audio unlock on first user tap
 * - Anti-download / anti-leak guards (context menu, drag, save shortcut, pointer-events shield)
 */
(() => {
  'use strict';

  const CONFIG = window.READER_CONFIG;
  if (!CONFIG) {
    console.error('READER_CONFIG missing. Ensure config.js loads before app.js.');
    return;
  }

  // Localized UI micro-copy (verified for natural UK English, standard KSSR BM, and idiomatic Mandarin)
  const UI_STRINGS = {
    'en-GB': {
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

  // Tiny silent 1x1 WebM/MP4 fallback loop used ONLY when navigator.wakeLock is unavailable (older iPadOS Safari)
  const SILENT_KEEPALIVE_MP4 =
    'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAu1tZGF0AAACrgYF//+q3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE0OCByMjY0MyA1YzY1NzA0IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlyaWdodCAyMDAzLTIwMTUgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcmdhbm5vc2xlZXAgLSBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0yNSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAW5lZ2F0aXZlAAAAAA==';

  // Application State
  const state = {
    story: null,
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

  // DOM References
  const dom = {
    gateScreen: document.getElementById('gate-screen'),
    gateForm: document.getElementById('gate-form'),
    gateInput: document.getElementById('access-code-input'),
    gateError: document.getElementById('gate-error'),
    gateCoverImg: document.getElementById('gate-cover-img'),

    readerShell: document.getElementById('reader-shell'),
    bookStage: document.getElementById('book-stage'),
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
    document.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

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

    // 1. Primary: W3C Screen Wake Lock API (Android Chrome & iPadOS Safari 16.4+)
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
        // Fall through to silent video fallback if Wake Lock denied or unsupported
      }
    }

    // 2. Fallback for older iPadOS Safari < 16.4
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

  function installWakeLockVisibilityHandler() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.wakeLockWanted) {
        requestScreenWakeLock();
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
  let nativeFullscreenActive = false;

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
      // On iOS Safari browser tabs without Fullscreen API, immersiveMode class still maximizes reading view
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
        // User explicitly exited real fullscreen (e.g. Esc key or OS back gesture)
        nativeFullscreenActive = false;
        state.immersiveMode = false;
      }
      syncFullscreenUI();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
  }

  // -------------------------------------------------------------------------
  // Persistence Helpers (Auth & Preferences)
  // -------------------------------------------------------------------------
  function isSubscriberAuthorized() {
    try {
      const saved = localStorage.getItem(CONFIG.storageKeys.auth);
      return saved === CONFIG.accessCode.trim().toUpperCase();
    } catch {
      return false;
    }
  }

  function saveSubscriberAuth() {
    try {
      localStorage.setItem(CONFIG.storageKeys.auth, CONFIG.accessCode.trim().toUpperCase());
    } catch {
      // Ignore private-browsing storage quota issues
    }
  }

  function clearSubscriberAuth() {
    try {
      localStorage.removeItem(CONFIG.storageKeys.auth);
    } catch {
      // Ignore
    }
  }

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
      // Ignore malformed stored prefs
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

      // In Read to Me (Auto-Flip) mode, flip to next page 1.5s after page audio ends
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
  // Rendering Helpers (Tokens, Suku Kata, Pinyin, Highlighted Sight Words)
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
    if (state.lang === 'zh-CN') {
      p.classList.add('lang-zh');
    }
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
      } else {
        if (state.lang === 'zh-CN') {
          p.appendChild(createZhRubyNodes(tok.t, tok.py));
        } else {
          p.appendChild(document.createTextNode(tok.t));
        }
      }
    });

    return p;
  }

  function startReadingFromCover() {
    // Synchronous user gesture: unlock audio, keep screen awake, enter fullscreen, and open Page 1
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

    // Preload next page illustration subtly for instant page turns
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
  // Main UI Synchronisation & Navigation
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
    const clamped = Math.max(0, Math.min(getTotalSlides() - 1, targetIndex));
    stopAudio();
    state.pageIndex = clamped;
    renderCurrentView({
      autoPlay:
        clamped >= 1 &&
        clamped <= state.story.pages.length &&
        (state.readingMode !== 'silent' || triggeredByAutoFlip),
    });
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
      if (dom.readerShell.classList.contains('hidden')) return;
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
  function wireEvents() {
    // Subscriber Access Gate form
    dom.gateForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const entered = dom.gateInput.value.trim().toUpperCase();
      const expected = CONFIG.accessCode.trim().toUpperCase();

      if (entered === expected) {
        dom.gateError.textContent = '';
        saveSubscriberAuth();
        unlockAudioOnGesture();
        openReader();
      } else {
        dom.gateError.textContent = 'That access code did not match. Please check with your parent or teacher.';
        dom.gateInput.focus();
        dom.gateInput.select();
      }
    });

    dom.gateInput.addEventListener('input', () => {
      if (dom.gateError.textContent) dom.gateError.textContent = '';
    });

    // Top bar controls
    dom.btnHome.addEventListener('click', () => {
      unlockAudioOnGesture();
      exitReadingFullscreen();
      goToPage(0);
    });

    dom.btnFullscreen.addEventListener('click', () => {
      unlockAudioOnGesture();
      toggleReadingFullscreen();
    });

    dom.btnLock.addEventListener('click', () => {
      stopAudio();
      exitReadingFullscreen();
      releaseScreenWakeLock();
      clearSubscriberAuth();
      state.pageIndex = 0;
      dom.gateInput.value = '';
      dom.gateError.textContent = '';
      dom.readerShell.classList.add('hidden');
      dom.gateScreen.classList.remove('hidden');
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

    // Suku Kata toggle (BM)
    dom.toggleSukuKata.addEventListener('click', () => {
      state.showSukuKata = !state.showSukuKata;
      savePreferences();
      renderCurrentView({ autoPlay: false });
    });

    // Pinyin toggle (Mandarin)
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

  async function loadStoryData() {
    if (state.story) return state.story;
    const res = await fetch(CONFIG.storyUrl, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`Could not load story data (${res.status})`);
    }
    state.story = await res.json();
    return state.story;
  }

  async function openReader() {
    dom.gateScreen.classList.add('hidden');
    dom.readerShell.classList.remove('hidden');

    try {
      await loadStoryData();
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

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
          // Non-fatal in restricted/local preview environments
        });
      });
    }
  }

  function init() {
    installAntiLeakGuards();
    installWakeLockVisibilityHandler();
    installFullscreenListeners();
    loadPreferences();
    dom.gateCoverImg.src = CONFIG.resolveMediaUrl('assets/images/cover.webp');
    wireEvents();
    installSwipeAndKeyboard();
    registerServiceWorker();

    if (isSubscriberAuthorized()) {
      openReader();
    } else {
      dom.gateScreen.classList.remove('hidden');
      dom.readerShell.classList.add('hidden');
    }
  }

  init();
})();
