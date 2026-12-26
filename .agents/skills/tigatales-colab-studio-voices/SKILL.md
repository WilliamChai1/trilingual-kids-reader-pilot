---
name: tigatales-colab-studio-voices
description: Hybrid Studio GPU Voice Production Pipeline for TigaTales™ (trilingual-kids-reader-pilot) using Google Colab GPU (Kokoro-82M Apache-2.0 for UK British English and Qwen3-TTS-12Hz-1.7B-CustomVoice Apache-2.0 for Simplified Mandarin) while strictly locking Bahasa Malaysia to authentic Malaysian edge-tts ms-MY-YasminNeural.
---
# TigaTales™ Hybrid Studio Voice Pipeline (Google Colab + Verified UK RP & Mastered edge-tts)

Always enforce this **Commercial-Safe Hybrid Voice Standard** for every book in `trilingual-kids-reader-pilot` (**TigaTales™**).

---

## 1. Strict Hybrid Voice Matrix (100% Commercial-Safe, RM 0 Runtime Cost)

| Language & Clip Type | Mandatory Production Engine | Default Voice / Speaker | License | Rule |
| :--- | :--- | :--- | :--- | :--- |
| **UK British English (`en-GB`) — Story, Words & Dictionary (`cover`, `page_*`, `word_*`, `def_*`, `ex_*`)** | **`gTTS(lang="en", tld="co.uk")` + short-clip-safe `ffmpeg` mastering** | `en-co.uk` (official UK British RP female) | Standard `gTTS` | **CRITICAL LESSONS LEARNED:** (1) Microsoft `edge-tts` silently aliases retired UK voices (`Sonia`, `Libby`, `Maisie`) onto `en-GB-HollieNeural`, which rounds `"ball"` → `"bool"`/`"bull"` and turns bare `"I"` → `"Tai"`. (2) Kokoro-ONNX mispronounces `"ball"` → `"bull"` and prepends hallucinated syllables on short flashcards (`"L'ai"`, `"to triangle"`, `"the mummy"`). `gTTS(tld="co.uk")` pronounces `"ball"`, `"I"`, `"biscuits"`, etc. accurately in British RP natively. |
| **Simplified Mandarin (`zh-CN`) — Story (`cover`, `page_*`)** | **Qwen3-TTS-12Hz-1.7B-CustomVoice** on Google Colab GPU *(fallback: `0.6B` or `zh-CN-XiaoxiaoNeural`)* | `Serena` + storytelling `instruct` | **Apache 2.0** (commercial-safe) | Warm expressive storytelling narration on Colab GPU. |
| **Simplified Mandarin (`zh-CN`) — Flashcards & Dictionary (`word_*`, `def_*`, `ex_*`)** | **`edge-tts` + short-clip-safe `ffmpeg` mastering** | `zh-CN-XiaoxiaoNeural` (`rate: -10%`) | Standard `edge-tts` | Ensures crisp KSSR Tone 3 accuracy on single-character words (e.g., `我`) and cohesive dictionary reading (`word` + `def` + `ex`). `upgrade_studio_voices_gpu.py` auto-routes single-character `zh-CN` flashcards to `zh-CN-XiaoxiaoNeural`. |
| **Bahasa Malaysia (`ms-MY`) — All Clips** | **`edge-tts` + short-clip-safe `ffmpeg` mastering** | `ms-MY-YasminNeural` (`rate: -8%`) | Standard `edge-tts` | **HARD LOCKED — NEVER override `ms-MY` with open-source GPU TTS models** (protects authentic Malaysian KSSR pronunciation). |

> **NEVER use non-commercial (CC-BY-NC) weights** such as Fish Speech or XTTS-v2 for TigaTales™ paid commercial subscriptions.
> **NEVER run single-pass dynamic `loudnorm` on clips shorter than `3.0s`** — it pumps/distorts short word onsets (use `highpass=f=70,adelay=50|50,apad=pad_dur=0.10,alimiter=limit=0.95` for `< 3.0s`, and `highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11` only for `>= 3.0s`).

---

## 2. Standard Per-Book Production Workflow

1. **Inside Antigravity (during book build — `scripts/generate_audio.py`):**
   - `scripts/generate_audio.py` uses `gTTS(tld="co.uk")` for `en-GB`, `ms-MY-YasminNeural` for `ms-MY`, and `zh-CN-XiaoxiaoNeural` for `zh-CN`, with short-clip-safe mastering (`< 3.0s` padding+limiter, `>= 3.0s` `-16 LUFS loudnorm`), `WORD_TTS_OVERRIDES` hook (e.g. if an isolated word ever requires a homophone prompt like `"Eye."` on `edge-tts`), `--scope all | story | words | dict | words-and-dict`, and `--no-manifest`.
   - Standard commands:
     - `en-GB` full book: `python3 scripts/generate_audio.py --story <story.json> --langs en-GB --scope all`
     - `ms-MY` full book (or dict refresh): `python3 scripts/generate_audio.py --story <story.json> --langs ms-MY --scope all` (or `--scope dict --no-manifest`)
     - `zh-CN` flashcards & dictionary: `python3 scripts/generate_audio.py --story <story.json> --langs zh-CN --scope words-and-dict --no-manifest` (keeps Qwen3-TTS `Serena` story narration intact!)
   - Every book MUST have all 5 clip families in all 3 languages: `cover.mp3`, `page_{NN}.mp3`, `word_{id}.mp3`, **`def_{id}.mp3`**, and **`ex_{id}.mp3`**.
   - **Mandatory Audio Spot-Audit:** Always listen/verify the ACTUAL generated repo MP3s (not just test clips!) including `word_ball`, `word_i`, `zh-CN/word_i`, `def_*`, `ex_*`, and every flashcard BEFORE committing or deploying.
2. **Cache-Busting Rule (`config.js` + `sw.js`):**
   - Always append `?v=${encodeURIComponent(this.appVersion)}` in ALL 5 audio URL resolvers in `config.js` (`resolvePageAudioUrl`, `resolveCoverAudioUrl`, `resolveWordAudioUrl`, `resolveWordDefAudioUrl`, `resolveWordExAudioUrl`), AND bump `sw.js` `CACHE_NAME` whenever audio changes so mobile HTTP disk caches and Service Workers never serve stale MP3s.
3. **Optional Studio GPU Upgrade on Google Colab (`colab/TigaTales_Studio_Voice_Upgrader.ipynb`):**
   - Link: `https://colab.research.google.com/github/WilliamChai1/trilingual-kids-reader-pilot/blob/main/colab/TigaTales_Studio_Voice_Upgrader.ipynb`
   - `scripts/upgrade_studio_voices_gpu.py` automatically:
     - Includes `def_{id}.mp3` and `ex_{id}.mp3` in `collect_items()`.
     - Auto-routes `en-GB` `word_*` and `\bballs?\b` clips to `gTTS(tld="co.uk")` with `< 3.0s` mastering guard.
     - Auto-routes single-character `zh-CN` `word_*` clips to `zh-CN-XiaoxiaoNeural` with `< 3.0s` mastering guard.
     - Preserves `ms-MY/*.mp3` completely untouched (`ms-MY-YasminNeural`).
     - Rebuilds the private archival EPUB3 (`archive/<bookId>-trilingual.epub`) and pushes cleanly as `WilliamChai1`.
4. **Security & Pages Deployment Guard:**
   - `colab/` and `*.ipynb` MUST NEVER be deployed to the public GitHub Pages `_site/` artifact (enforced in `.github/workflows/deploy-pages.yml`).
   - Always read `GITHUB_TOKEN` exclusively via Colab Secrets (`google.colab.userdata.get("GITHUB_TOKEN")`).
