# Little Sprout — Trilingual Kids Graded-Reader PWA (Pilot)

A standalone, subscription-ready **Level 1A Trilingual Graded-Reader Progressive Web App (PWA)** for ages **4–6**, optimised for **Xiaomi Android (Chrome)** and **iPad (Safari)**.

- **Live PWA URL:** https://williamchai1.github.io/trilingual-kids-reader-pilot/
- **Pilot Subscriber Access Code:** `READ2026`
- **Languages:** UK British English (`en-GB`), Bahasa Malaysia (`ms-MY` with toggleable *Suku Kata* syllable colour-coding), and Simplified Mandarin (`zh-CN` with toggleable Pinyin ruby annotations)
- **Ongoing AI Cost:** **RM 0** — all 69 neural `.mp3` narration clips (`en-GB-MaisieNeural`, `ms-MY-YasminNeural`, `zh-CN-XiaoxiaoNeural`) are pre-generated once at build time.

---

## 1. How to Change the Subscriber Access Code

Open [`config.js`](config.js) and update `accessCode`:

```js
window.READER_CONFIG = Object.freeze({
  accessCode: 'READ2026', // <-- Change to your new subscriber code
  // ...
});
```

Commit and push to `main`. GitHub Pages redeploys automatically in ~30 seconds. Any device storing an older code in `localStorage` will automatically be prompted for the new code.

### Swapping Media Hosting Later (Cloudflare R2 or Apps Script Proxy)

All image and audio URLs resolve through `config.js`:

```js
mediaBaseUrl: '.', // Swap to e.g. 'https://cdn.yourdomain.com/book-01'
storyUrl: './data/story.json',
```

You can switch media hosting to Cloudflare R2 or an authenticated proxy by updating `mediaBaseUrl` or `resolveMediaUrl()` in [`config.js`](config.js) without rewriting any reader code.

---

## 2. How to Add Book #2 (Same Template & RM 0 Pipeline)

1. **Prepare the new `story.json`:**
   - Copy `data/story.json` as your template (e.g. `data/book-02.json`).
   - Keep the exact schema: `cover`, `vocabulary` (10–12 sight words), `pages` (12 pages with `text` + `tokens` for `en-GB`, `ms-MY` with `syl` arrays, and `zh-CN` with `py` arrays), and `reviewPage`.
   - Follow the Level 1A formula: 4–8 words per sentence, present tense, clear cause-and-effect, and repeat each target sight word at least 5–6 times across the 12 pages.

2. **Add Optimised `.webp` Illustrations:**
   - Generate your consistent character-sheet-anchored cover + 12 scenes (`4:3`, `1024×768`, `.webp` quality `82`) and save them under `assets/images/` (or a book subfolder such as `assets/book-02/images/`).

3. **Validate Trilingual Grammar & Sight-Word Repetitions:**
   ```bash
   python3 scripts/validate_story.py data/book-02.json
   ```

4. **Pre-Generate Neural `.mp3` Narration (One-Time, RM 0):**
   ```bash
   pip install edge-tts mutagen
   python3 scripts/generate_audio.py --story data/book-02.json --out assets/book-02/audio
   ```

5. **Build Your Private Archival EPUB3 with Media Overlays (Optional Backup):**
   ```bash
   python3 scripts/build_epub.py --story data/book-02.json --out archive/book-02-trilingual.epub
   ```
   > `/archive/` is strictly excluded from GitHub Pages deployment by `.github/workflows/deploy-pages.yml` and is never linked anywhere in the PWA.

6. **Point `config.js` (or add a bookshelf picker) to `data/book-02.json`**, bump `CACHE_NAME` in `sw.js`, commit, and push to `main`.

---

## 3. Isolation & Anti-Leak Confirmation

- **Standalone Repository Only:** Created exclusively as `WilliamChai1/trilingual-kids-reader-pilot`. **Zero** other GitHub repositories or existing web apps were touched, merged, or modified.
- **Zero Google Drive Exposure:** There are **zero** `drive.google.com` URLs anywhere in the frontend code, `config.js`, `story.json`, service worker, or network requests.
- **No Raw Downloads / Private Archive Isolation:** The PWA streams pages one-by-one with right-click disabled, image long-press/drag shields (`-webkit-touch-callout: none; user-select: none; pointer-events: none`), `controlsList="nodownload"` on the audio element, and no PDF/EPUB links. The backup EPUB3 inside `/archive/` is explicitly stripped during GitHub Pages builds so it is never served publicly.
