---
name: tigatales-curriculum-book-factory
description: Multi-disciplinary trilingual storybook & academic graded-reader production engine for TigaTales™ (Ages 3–12) covering Science, Biology, Physics, Chemistry, Mathematics, Society Common Knowledge, and Daily-Life Professionals in UK English, Bahasa Malaysia, and Simplified Mandarin.
---
# TigaTales™ Multi-Disciplinary Book Factory (Ages 3–12)

Use this skill whenever generating new **TigaTales™** trilingual books across any grade band (Ages 3–4, 4–6, 7–9, 10–12) so unlimited, high-trust, curriculum-aligned books can be produced per grade with zero ongoing AI quota during reading.

---

## 1. Grade Band Matrix (Ages 3–12)

| Age Group | Catalog `ageGroup` | Level | Pages | Sentence Complexity (`en-GB` / `ms-MY` / `zh-CN`) | Target Vocab |
| :--- | :--- | :--- | :---: | :--- | :---: |
| **Ages 3–4** | `3-4` | Pre-Reader | 10 | 1 very short sentence (3–5 words), concrete objects & colours | 8 words |
| **Ages 4–6** | `4-6` | Level 1A–1C | 12 | 1 simple sentence (4–8 words), present tense, sight-word repetition | 10–12 words |
| **Ages 7–9** | `7-9` | Level 2A–2C | 14 | 1–2 clear sentences (10–22 words), KSSR Tahun 1–3 STEM & civic stories | 12–14 terms |
| **Ages 10–12** | `10-12` | Level 3A–3C | 16 | 2–3 structured sentences (22–40 words), KSSR Tahun 4–6 / KS2 concepts | 14–16 terms |

---

## 2. Approved Academic & Real-World Subject Pillars
Every grade can spawn unlimited original books across these 7 pillars (always grounded in warm, relatable Malaysian & universal childhood contexts):

1. **General Science & Nature:** Weather, water cycle, tropical rainforests, solar system, ecosystems, conservation.
2. **Biology & Health:** Human organs, digestion, germs & handwashing, nutrition, photosynthesis, animal life cycles, sleep hygiene.
3. **Physics:** Light & rainbows (refraction/reflection), sound vibrations, forces & friction, magnets, simple machines, safe electricity circuits.
4. **Chemistry (Kid-Safe):** States of matter (solid/liquid/gas), dissolving, safe kitchen acids & bases (lime juice & baking soda), reversible vs irreversible changes, rusting.
5. **Mathematics:** Counting & shapes (3–4), addition/time/patterns (4–6), Malaysian Ringgit & sen, fractions, measurement, perimeter & area (7–9), percentages, ratios, data graphs, volume & speed (10–12).
6. **Society & Common Knowledge:** Road & pedestrian safety, recycling & 3R, digital kindness, financial literacy (saving vs spending), Malaysian festivals & heritage, emergency preparedness.
7. **Daily-Life Professionals:** Community Pharmacist, Doctor, Nurse, Dentist, Firefighter, Civil Engineer, Farmer, Chef, Architect, Veterinarian, Pilot, Teacher, Scientist — showing real tools, daily problem-solving, and how they serve society.

---

## 3. Mandatory Book Creation Workflow
1. **Pedagogy, Fact Outline, Motion Plan & Malaysian Dictionary Metadata First:**
   - **Ages 7–12 STEM / Academic / Society / Professionals books:** First call `lookup_skill("deep-research")` (see Section 4 below) to verify Malaysian KSSR / DLP / UK KS2 facts, safety rules, and metric/MYR units before drafting!
   - Draft the full chronological outline + target vocabulary + scientific/civic fact-check sheet across all 3 languages (`en-GB`, `ms-MY` with `syl`, `zh-CN` with tone-sandhi `py`).
   - **Designate SVG Motion Overlay pages upfront:** Pick **2–3 gentle comprehension pages (Ages 3–6)** or **3–5 mechanism pages (Ages 7–12)** (≤ 6 pages total) right in the outline so artwork & motion reinforce reader understanding.
   - Populate full **`vocabulary[].dictionary`** metadata for EVERY target word across all 3 languages:
     - **`en-GB`**: British RP `ipa`, `phonics`, `syllables`, `pos`, KS1/KSSR `definition`, `example`, and positive UK-only `grammarNote` (never mention US spellings or banned phrases even as counter-examples, so `validate_story.py` stays clean).
     - **`ms-MY`**: Kamus Dewan / Tatabahasa Dewan `sukuKata` (exact match to token), `polaSukuKata` (Malaysian KSSR rule: digraphs `ng`, `ny`, `sy`, `kh`, `gh` count as **ONE consonant `K`**, e.g. `bintang` = `KVK + KVK`, `kuning` = `KV + KVK`), `kataDasar`, `imbuhan` (or `"Tiada (Kata Dasar)"`), `golonganKata`, `penjodohBilangan` (if applicable), `takrifan`, `ayatContoh`.
     - **`zh-CN`**: SJK(C) KSSR `pinyin`, `pos` (词性), `definition` (释义), `example` (例句), `collocations` (常用组词), and **`characters[]`** for every Hanzi character containing `char`, `radical` (部首), `strokeCount` (总笔画), `structure` (结构), and `strokeNames` (笔顺名称 array matching exact MakeMeAHanzi stroke order).
   - Keep `reviewPage.subtitle` friendly and jargon-free (NO `"25×"`, `"PDF"`, or `"Printable"` in visible UI copy!).
2. **Multi-Book Isolation & Creator Credit:**
   - Store Book #2+ cleanly under `data/books/<bookId>/story.json`, `assets/books/<bookId>/images/`, `assets/books/<bookId>/audio/{lang}/`, and `assets/books/<bookId>/workbooks/`.
   - Set `"audioBasePath": "assets/books/<bookId>/audio"` and `"workbookBasePath": "assets/books/<bookId>/workbooks"` inside both `story.json` and `data/catalog.json` (Cloudflare R2-ready via `config.js`).
   - Set `"creator": "Ph. William Chai Yee Sian"` and `"author": "Ph. William Chai Yee Sian"` in both `story.json` and `data/catalog.json`.
3. **Offline Hanzi Stroke Data & Strict Validator:**
   - Run `python3 scripts/build_hanzi_strokes.py` to pull any newly introduced Hanzi characters into `data/hanzi-strokes.json` (asserts `len(strokes) == len(medians) == strokeCount == len(strokeNames)`).
   - Run `python3 scripts/validate_story.py <path/to/story.json> --require-motion` on all newly created books once `page.motion` overlays are added, and confirm ZERO errors (covers US spellings, Indonesianisms, `sukuKata` concatenation, `zh-CN` collocations, `characters[]` stroke parity, and `page.motion` schema & age-band count).
4. **Independent Chief-Editor Subagent Audit:** Invoke a `research` subagent cold to verify storyline chronology, STEM factual accuracy, UK English grammar, KSSR BM *Tatabahasa Dewan*, dictionary accuracy, and idiomatic Mandarin + Pinyin/笔画 parity.
5. **Consistent Character Sheet, Watercolour Artwork & SVG Motion Overlays:**
   - Lock a character sheet first (or reuse an approved recurring series character sheet); generate full-bleed `1024×768` `.webp` illustrations (zero white vignette borders); inspect EVERY illustration against its 3 sentences for exact verb/gaze/object alignment.
   - For pages designated for `page.motion`, prompt `generate_image` to keep moving cutaway/tube/vein/beam/liquid channels clean of frozen painted droplets or static arrows. After generating artwork, follow `tigatales-svg-motion-overlay` to measure exact pixel landmarks via Python/PIL and author `page.motion` layers in `story.json`.
   - **Ages 7–12 diagram / cutaway / chart / map pages:** Call `lookup_skill("research-visuals")` (see Section 4 below) before generating diagrams, cutaways, anatomy views, maps, or educational charts — use Antigravity's built-in `generate_image` + clean HTML/SVG overlays exported as lightweight `1024×768` `.webp`.
6. **Printable A4 Writing Practice Workbooks (Clean UI):**
   - Run `python3 scripts/generate_workbooks.py --book <bookId>` (Playwright Headless Chromium, `Noto Sans CJK SC`, vector 4-line primary guides, Malaysian SJK(C) 米字格 grids, progressive coral-red 笔顺示范 thumbnails).
   - Every target word MUST internally generate **25 practice repetitions per word** (**10 tracing + 15 independent non-tracing**) across `en-GB`, `ms-MY`, and `zh-CN`, plus per-language full-book PDFs and `workbook-trilingual.pdf` — while keeping visible app UI labels clean and free of `"25×"`, `"PDF"`, or `"Printable"` jargon.
   - Visually inspect sample generated PDFs (including the longest multi-stroke Chinese character) to confirm zero clipping and crisp 1-line layout.
7. **Mastered Trilingual Story, Flashcard & Dictionary Audio Pipeline (Follow `tigatales-colab-studio-voices`):**
   - Generate ALL 5 clip families in all 3 languages (`cover.mp3`, `page_{NN}.mp3`, `word_{id}.mp3`, **`def_{id}.mp3`**, and **`ex_{id}.mp3`**), using short-clip-safe mastering (`< 3.0s` padding+limiter, `>= 3.0s` `-16 LUFS` loudnorm):
     - **UK English (`en-GB`):** `python3 scripts/generate_audio.py --story <story.json> --langs en-GB --scope all` using **`gTTS(lang="en", tld="co.uk")`** (clean British RP across story, flashcards, and dictionary).
     - **Bahasa Malaysia (`ms-MY`):** `ms-MY-YasminNeural` via `scripts/generate_audio.py` (strictly locked to authentic Malaysian accent).
     - **Simplified Mandarin (`zh-CN`):** `zh-CN-XiaoxiaoNeural` via `--scope words-and-dict` for crisp KSSR Tone 3 flashcards & dictionary definitions/examples; optionally upgrade story narration (`cover`/`page_*`) on Colab GPU via `Qwen3-TTS-12Hz-1.7B Serena`.
   - Spot-audit actual generated repo MP3s (`word_*`, `def_*`, `ex_*`, and any tricky nouns/tones) before deploying!
   - Remember UX rule: tapping words **inside story reading** plays word audio only; dictionary modal (with Definition & Example Sentence playback) opens **only** from the end-of-book Review Page.
   - Build the private archival EPUB3 inside `/archive/<bookId>-trilingual.epub` using `scripts/build_epub.py --story <story.json> --out archive/<bookId>-trilingual.epub` (never linked in frontend).
8. **Catalog, Cache & Dual-Viewport QA:** Register the book in `data/catalog.json` with `ageGroup`, `subject`, `creator`, `storyUrl`, `audioBasePath`, `workbookBasePath`, `coverImage`, and `status: "available"`; bump `CONFIG.appVersion`, static badges, and `sw.js` `CACHE_NAME` (audio resolvers auto-append `?v=${appVersion}`); run `trilingual-reader-qa-guard` verification AND visually inspect every animated `page.motion` screenshot on both `390×844` and `1024×768`, then deploy to GitHub Pages as `WilliamChai1`.

---

## 4. Mandatory Conditional DemoLab Skill Rules (`google-gemini/demolab`)

| Scenario | Mandatory Action |
| :--- | :--- |
| **Ages 3–6 everyday storybooks** (`3-4`, `4-6`) | Stay on the fast watercolour picture-book pipeline (`tigatales-curriculum-book-factory`, `tigatales-svg-motion-overlay`, `trilingual-reader-qa-guard`, `tigatales-colab-studio-voices`). **Skip DemoLab skills** to preserve warm picture-book style and speed. |
| **Ages 7–12 STEM / Science / Biology / Physics / Chemistry / Maths / Society / Professionals books** (`7-9`, `10-12`) | **MUST** call `lookup_skill("deep-research")` during Step 1 to verify Malaysian KSSR / DLP / UK KS2 facts, safety rules, and units before drafting.<br>**MUST** call `lookup_skill("research-visuals")` for any page needing a science diagram, anatomy view, cutaway, map, or educational chart — using Antigravity's built-in `generate_image` + clean HTML/SVG overlays exported as lightweight `1024×768` `.webp` (no separate `GEMINI_API_KEY` needed unless explicitly running DemoLab's standalone scripts). |
| **PWA UI / Bookshelf / Account / Parent Sales Page redesigns** | **MUST** call `lookup_skill("gemini-frontend-design")` before editing layout, typography, or styling. |
| **`nano-banana-parallax`** | **NEVER use inside regular TigaTales™ graded-reader books** (3× 4K parallax layers bloat repo size and hurt mobile reader loading). Reserve strictly for standalone marketing/promotional microsites if explicitly requested by the founder. |

---

## 5. Mandatory SVG Motion Overlays for All Books (Ages 3–12)
- **MUST call `lookup_skill("tigatales-svg-motion-overlay")`** on **every future book** across ALL age bands (`3-4`, `4-6`, `7-9`, `10-12`), not just STEM books!
- Add lightweight declarative `page.motion` (`"viewBox": "0 0 1024 768"`, `"layers": [...]`, ~3–5 KB/page, 60 fps, RM 0 ongoing cost) rendered by `js/stem-motion.js` on:
  - **2–3 gentle comprehension pages** for **Ages 3–6** (e.g., counting pulse glow, rolling/bouncing paths, soft rain/breeze, pouring/measuring flow).
  - **3–5 mechanism pages** for **Ages 7–12** (e.g., absorption, transport, photosynthesis, refraction, circuits, forces, maths/money flow).
- Never animate every page (cap at ≤ 6 animated pages). Validate every new book with `python3 scripts/validate_story.py <story.json> --require-motion` and visually verify alignment on both `1024×768` and `390×844` before publishing.
