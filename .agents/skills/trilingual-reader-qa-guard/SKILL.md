---
name: trilingual-reader-qa-guard
description: Mandatory TigaTales™ editorial storyline logic, picture-to-text alignment, strict UK English/KSSR BM/Simplified Mandarin language rules, Ages 3–12 STEM/Society accuracy, creator attribution (Ph. William Chai Yee Sian), back-swipe guard, per-language progress, bedtime audio ducking, version bump, install prompt, wake lock, auto-fullscreen, and mobile/tablet UX QA for trilingual-kids-reader-pilot.
---
# TigaTales™ Editorial, Technical & UX QA Guard (Ages 3–12)

Apply these mandatory gates on **every** new book (`Book #2`, `Book #3`, ...), content edit, or UI/code update in `trilingual-kids-reader-pilot` (**TigaTales™**). **Educational accuracy, factual soundness, and storyline logic ALWAYS outrank artificial word-count stuffing.**

---

## 1. Mandatory Storyline Logic, Chronology, Factual & Picture-to-Text Gate
Before generating illustrations or audio (and again AFTER illustrations are generated), run an independent **Chief-Editor QA Pass** (invoke a dedicated `research` subagent cold to critique all pages):

1. **Strict Chronological Flow:** Every page must follow real-world cause-and-effect order.
2. **Exact Picture-to-Text Alignment:** Visually inspect every illustration against all 3 language sentences — character gaze, action verb, and objects in frame must match verbatim.
3. **STEM & Real-World Factual Accuracy (Ages 3–12):** For Science, Biology, Physics, Chemistry, Mathematics, Society, and Professions books, verify every scientific fact, safety rule, unit (metric / MYR RM & sen), and cause-effect explanation against Malaysian KSSR / DLP / UK KS1–KS2 primary curricula. Never publish oversimplified myths or unsafe experiments.
4. **Creator Attribution:** Every book (`story.json`, `data/catalog.json`, Cover page, Review page, and archival EPUB `dc:creator`) MUST display **`Ph. William Chai Yee Sian`** (`Created by Ph. William Chai Yee Sian` / `Dihasilkan oleh Ph. William Chai Yee Sian` / `作者：Ph. William Chai Yee Sian`).

---

## 2. Strict Educational Language, Dictionary & Hanzi 笔画 Rules (Ages 3–12)
- **UK British English (`en-GB`)**: Strict British spelling (`colour`, `Mummy`, `biscuits`, `favourite`, `metre`, `litre`), British RP IPA, phonics, syllables, and KS1/KSSR definition. Never use American verb-drops (`go play`), `play ball`, or comma splices — even inside `grammarNote` strings (keep guidance purely positive).
  - Ages 3–4 (Pre-Reader): 3–5 words/page, concrete nouns & actions.
  - Ages 4–6 (Level 1): 4–8 words/page, present simple, sight-word repetition.
  - Ages 7–9 (Level 2): 1–2 crisp sentences/page (10–22 words), clear STEM/maths reasoning.
  - Ages 10–12 (Level 3): 2–3 structured sentences/page (22–40 words), accurate academic terminology with accessible definitions.
- **Bahasa Malaysia (`ms-MY`) — Standard KSSR / Kamus Dewan / Tatabahasa Dewan**: Strictly Malaysian BM (zero Indonesianisms), exact active prefixes (`ber-`, `meN-`, `ter-`), accurate *penjodoh bilangan*, standard *suku kata* arrays concatenating cleanly to exact tokens, and exact ***Pola Suku Kata*** where digraphs **`ng`, `ny`, `sy`, `kh`, `gh` count as ONE consonant `K`** (`bintang` = `KVK + KVK`, `kuning` = `KV + KVK`).
- **Simplified Mandarin (`zh-CN`) — Standard SJK(C) KSSR Education**: Natural idiomatic prose (zero translationese), accurate `的/地/得`, measure words, tone sandhi Pinyin (`一起 yì qǐ`, `一个 yí ge`, neutral tones), exact character-to-Pinyin array length parity, plus `vocabulary[].dictionary.zh-CN.characters[]` (`char`, `radical` 部首, `strokeCount` 总笔画, `structure` 结构, `strokeNames` 笔顺名称).
- **Offline Hanzi Stroke Data (`data/hanzi-strokes.json`)**: Run `python3 scripts/build_hanzi_strokes.py` after adding new Hanzi characters. Verify MakeMeAHanzi SVGs render upright via `<g transform="translate(0, 900) scale(1, -1)">` inside `viewBox="0 0 1024 1024"`, and verify `len(strokes) == len(medians) == strokeCount == len(strokeNames)`.
- **Mandatory Validator Pass:** Run `python3 scripts/validate_story.py <story.json> --require-motion` on every newly created book before deployment (plain `validate_story.py <story.json>` for legacy book regression checks).

---

## 3. Printable A4 Writing Workbook Gate (Clean UI & PDF Copy!)
- Run `python3 scripts/generate_workbooks.py --book <bookId>` (or `--book ALL`) and confirm **zero errors**.
- Internally, every target word in all 3 languages (`en-GB`, `ms-MY`, `zh-CN`) MUST have a downloadable A4 PDF with **exact 25 repetitions (10 tracing + 15 independent non-tracing)**, crisp vector 4-line primary guides (`en-GB`/`ms-MY`) or Malaysian SJK(C) 米字格 grids with progressive coral-red 笔顺示范 thumbnails (`zh-CN`).
- Each book MUST also generate per-language full-book PDFs and `workbook-trilingual.pdf`, and set `"workbookBasePath": "assets/books/<bookId>/workbooks"` in both `story.json` and `data/catalog.json` (resolved through `CONFIG.resolveWorkbookBasePath` with `?v=${appVersion}` cache-busting for future Cloudflare R2 migration).
- **Clean Parent/Child UI & PDF Copy Rule:** NEVER display marketing or technical jargon in visible app UI text, `reviewPage.subtitle`, OR inside PDF workbook covers/headers/footers/bars — specifically no `"25×"`, `"PDF"`, `"Printable A4 Edition"`, `"100% Vector Guides"`, `"10 Tracing + 15 Independent"`, feature check-pills, curriculum jargon like `"(KSSR)"`, or noisy bottom story-page hints (`tapWordHint`). Keep labels warm, concise, and student-focused (`Writing Practice Workbooks` / `Practice This Word` / `Trace the Word` / `Write on Your Own` / `Latihan Surih` / `Menulis Sendiri` / `描红练习` / `独立书写`).
- Visually inspect sample generated PDFs (including the highest-stroke-count Chinese word and the trilingual cover) and confirm HTTP 200 + `application/pdf` header for single-word and full-book links.

---

## 4. Mandatory Mobile/Tablet PWA UX & Regression Checks
On every code update, verify ALL of the following remain intact:
1. **Reading Mode Word Tap = Audio ONLY (Distraction-Free):** Tapping any `.target-word` while reading story pages MUST ONLY play its pronunciation audio (`word_{id}.mp3`) — NEVER open the dictionary modal mid-story. Remove bottom `.audio-hint` clutter from story cards.
2. **End-of-Book Review Page Dictionary & Inline Speak Controls:** The interactive `#word-dict-modal` opens **ONLY** from the end-of-book Review Page (`Words We Learnt`). Inside `#word-dict-modal`, all 3 tabs (`UK English`, `Bahasa Malaysia`, `中文 · 笔画`) MUST include inline tappable `🔊 Listen` / `🔊 Dengar` / `🔊 朗读` controls (plus tappable definition/example text) backed by pre-generated `def_{id}.mp3` and `ex_{id}.mp3`, animated `▶ 播放笔顺` player, and clean workbook download links. Closing `#word-dict-modal` MUST stop active audio.
3. **Back-Swipe / OS Back Protection:** `overscroll-behavior-x: none`, gesture-armed History API `pushState`/`popstate` navigation stepping cleanly through **Word Dictionary Modal (`#word-dict-modal`) → Account Modal → Reader Pages → Cover → Library** (requiring a 2nd back-swipe within 2.5s at Library root), `ignoreNextPopState` on button/backdrop/`Escape` closes, and 24px edge-swipe safe zone.
4. **Per-Language Completion Dates:** Finishing a book records completion date (`YYYY-MM-DD`, MYT) per language (`en-GB`, `ms-MY`, `zh-CN`) and displays all 3 indicators on each book card.
5. **Account, Subscription, Tuition & 24h Countdown:** Shows start date, expiry snapped to **12:00 AM MYT** of next day, App-Only MYR plans (**RM 39 / RM 109 / RM 199 / RM 349**), Physical 90-min Reading & Writing Tuition (**Once-Weekly RM 240/mo**, **Twice-Weekly RM 420/mo**, App + printed A4 workbooks free), live Supabase voucher calculator, **Pro-Rata Credit Offset** preview (no cash refunds, linked to `terms.html#tuition-upgrade`), direct WhatsApp (`+601110990693`) & Email links, and 24-hour verification countdown.
6. **Continuous Bedtime Story Mode via Web Audio API (RM 0 / Zero AI Tokens):** Pre-rendered `assets/audio/bedtime-lullaby.mp3` MUST play via a single decoded Web Audio API `AudioBufferSourceNode` + `GainNode` (`loop = true`, smooth `setTargetAtTime` ducking `0.14` → `0.06`). It MUST play continuously without restarting across all page flips, language switches, mode switches, and `#word-dict-modal` opens until toggled off or exiting the book.
7. **Smart PWA Install Prompt & Standalone Fullscreen:** Shows install banner ONLY when NOT running in `standalone` installed mode; auto-fullscreen skips native `requestFullscreen()` in standalone PWA mode to suppress Android Chrome's fullscreen toast.
8. **App Version, Audio & Workbook Cache-Busting Hygiene:** Bump `CONFIG.appVersion` in `config.js`, static `data-app-version` badges, AND `CACHE_NAME` in `sw.js` (keeping `'./data/hanzi-strokes.json'` in `APP_SHELL` and bypassing `.pdf` downloads) on every release. Every audio and workbook resolver in `config.js` MUST append `?v=${encodeURIComponent(this.appVersion)}` so mobile HTTP disk caches never hold onto stale MP3s or PDFs.
9. **Screen Wake Lock + Dual-Viewport Browser QA:** Verify BOTH **Smartphone Portrait (`390×844`)** (confirming `Bahasa Malaysia` tab does NOT truncate!) AND **Tablet Landscape (`1024×768`)** with zero console errors and zero overflow.
10. **Mandatory SVG Motion Overlays for All New Books (`js/stem-motion.js`) & GIF Caching:** Every newly created book MUST include `page.motion` on **2–3 gentle comprehension pages (Ages 3–6)** or **3–5 mechanism pages (Ages 7–12)** (≤ 6 total animated pages so reading stays calm) per `tigatales-svg-motion-overlay`. Verify `validate_story.py <story.json> --require-motion` passes (valid `viewBox`, valid layer types & particle shapes), `.stem-motion-svg` renders at `z-index: 2` directly under `.media-shield` (`z-index: 3`) using `preserveAspectRatio="xMidYMid meet"` clipped to `viewBox`, only the subtle top-right frosted `.stem-motion-toggle` button appears (`z-index: 4`, zero noisy text labels), `prefers-reduced-motion: reduce` is respected, Bedtime Mode tints smoothly, `js/stem-motion.js` stays in `sw.js` `APP_SHELL` (with `gif` included in `isMedia`), static pages render zero overlay/toggle nodes, and every animated page passes visual alignment inspection on both `390×844` and `1024×768`.
11. **Teacher Portal & Admin Payroll Security / Deploy Hygiene:** Keep `teacher.html` staged in `.github/workflows/deploy-pages.yml` alongside `admin.html` while keeping `admin.html`, `js/admin.js`, `css/admin.css`, `teacher.html`, `js/teacher.js`, and `css/teacher.css` bypassed in `sw.js` (network-only). Confirm every admin & teacher query/mutation enforces `is_tigatales_admin()` / `is_tigatales_teacher()` server-side in PostgreSQL (`supabase/tuition_v4.sql`), and never exposes `supabase/*.sql` on GitHub Pages.

---

## 5. Audio Pronunciation Quality, Anti-Leak & Git Author Hygiene
- **Pronunciation Accuracy Guard (see `tigatales-colab-studio-voices`):**
  - **UK English (`en-GB`):** Use **`gTTS(lang="en", tld="co.uk")`** via `scripts/generate_audio.py` with short-clip-safe mastering (`< 3.0s` padding+limiter, NO single-pass `loudnorm`). Do NOT rely on `edge-tts` UK voices (`Sonia`/`Libby`/`Maisie` silently alias to `en-GB-HollieNeural`, which rounds `"ball"` → `"bool"`/`"bull"` and turns bare `"I"` → `"Tai"`; note `"Eye."` fixes bare `"I"` if ever using `edge-tts`), and never feed `en-GB` flashcards or `\bballs?\b` sentences to Kokoro-ONNX.
  - **Simplified Mandarin (`zh-CN`):** Single-character flashcards (`len == 1`, e.g., `我`) and `words-and-dict` clips MUST use **`zh-CN-XiaoxiaoNeural`** with `< 3.0s` mastering guard to guarantee crisp Tone 3 accuracy; story pages may use Qwen3-TTS `Serena` on Colab GPU.
  - **Bahasa Malaysia (`ms-MY`):** STRICTLY `edge-tts` `ms-MY-YasminNeural` ONLY — NEVER override with non-Malaysian GPU voices.
  - Every book MUST generate `cover.mp3`, `page_{NN}.mp3`, `word_{id}.mp3`, **`def_{id}.mp3`**, and **`ex_{id}.mp3`** in all 3 languages.
  - **Mandatory Audio Audit:** Directly verify all actual repo flashcards (`word_*`), tricky nouns (`ball`, `I`, `我`), `def_*`, and `ex_*` via `view_file` before committing or deploying!
- Confirm zero `drive.google.com` URLs or stale `Little Sprout` references anywhere; ensure `.github/workflows/deploy-pages.yml` excludes `/archive`, `/scripts`, `/supabase`, `/colab`, `.agents`, `GEMINI.md`, `*.epub`, `*.sql`, and `*.ipynb`.
- Always set `git config user.name "WilliamChai1"` and `git config user.email "56224026+WilliamChai1@users.noreply.github.com"` before every commit/push.
