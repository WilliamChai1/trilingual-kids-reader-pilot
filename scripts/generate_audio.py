#!/usr/bin/env python3
"""
One-time natural MP3 audio generator for TigaTales™ Trilingual Kids Graded-Reader PWA.

HYBRID STUDIO VOICE POLICY:
- Bahasa Malaysia (ms-MY): ALWAYS uses `ms-MY-YasminNeural` via edge-tts
  (authentic Malaysian KSSR pronunciation — NEVER override with non-Malaysian GPU voices).
- UK English (en-GB) & Simplified Mandarin (zh-CN):
  - Studio GPU quality: generated on Google Colab GPU via
    `colab/TigaTales_Studio_Voice_Upgrader.ipynb` (Kokoro-82M `bf_emma` + Qwen3-TTS `Serena`, Apache 2.0).
  - Preview / fallback: edge-tts can generate instant previews (`--langs all`) until upgraded on Colab.

Usage:
    # Bahasa Malaysia only (for Hybrid Colab GPU workflow — keeps BM on YasminNeural):
    python3 scripts/generate_audio.py --story data/story.json --langs ms-MY

    # All 3 languages (instant preview before running Colab GPU Studio Upgrade):
    python3 scripts/generate_audio.py --story data/story.json --langs all
"""

import argparse
import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
import edge_tts

VOICES = {
    "en-GB": {"voice": "en-GB-MaisieNeural", "rate": "-8%"},
    "ms-MY": {"voice": "ms-MY-YasminNeural", "rate": "-8%"},
    "zh-CN": {"voice": "zh-CN-XiaoxiaoNeural", "rate": "-10%"},
}


async def synthesize(text: str, voice: str, rate: str, out_path: Path, retries: int = 3) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(1, retries + 1):
        try:
            communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
            await communicate.save(str(out_path))
            if out_path.exists() and out_path.stat().st_size > 500:
                return
        except Exception as exc:
            if attempt == retries:
                raise RuntimeError(f"Failed to synthesize {out_path} after {retries} attempts: {exc}") from exc
            await asyncio.sleep(1.5 * attempt)


def update_manifest(out_dir: Path, selected_langs: list[str]) -> None:
    manifest_path = out_dir / "audio-manifest.json"
    manifest = {}
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for lang in selected_langs:
        cfg = VOICES[lang]
        manifest[lang] = {
            "engine": "edge-tts",
            "voice": cfg["voice"],
            "rate": cfg["rate"],
            "quality": "studio-malaysian-native" if lang == "ms-MY" else "edge-tts-preview",
            "updatedAt": now_iso,
        }
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


async def generate_all(story_path: Path, out_dir: Path | None, langs_arg: str) -> None:
    with story_path.open("r", encoding="utf-8") as f:
        story = json.load(f)

    if out_dir is None:
        out_dir = Path(story.get("audioBasePath", "assets/audio"))

    if langs_arg.strip().lower() == "all":
        selected_langs = list(VOICES.keys())
    else:
        selected_langs = [l.strip() for l in langs_arg.split(",") if l.strip()]
        invalid = [l for l in selected_langs if l not in VOICES]
        if invalid:
            raise ValueError(f"Unsupported language(s): {invalid}. Choose from {list(VOICES.keys())} or 'all'.")

    tasks = []

    for lang in selected_langs:
        cfg = VOICES[lang]
        lang_dir = out_dir / lang
        lang_dir.mkdir(parents=True, exist_ok=True)

        # 1. Cover title narration
        cover_text = story["cover"]["title"][lang]
        tasks.append((cover_text, cfg["voice"], cfg["rate"], lang_dir / "cover.mp3"))

        # 2. Story pages 01..N
        for page in story["pages"]:
            num = int(page["page"])
            page_text = page["text"][lang]
            tasks.append((page_text, cfg["voice"], cfg["rate"], lang_dir / f"page_{num:02d}.mp3"))

        # 3. Review page target vocabulary words (for tap-to-listen flashcards)
        for vocab in story["vocabulary"]:
            vid = vocab["id"]
            word_text = vocab[lang]
            tasks.append((word_text, cfg["voice"], cfg["rate"], lang_dir / f"word_{vid}.mp3"))

    # Run with gentle concurrency to avoid rate limiting
    sem = asyncio.Semaphore(4)

    async def worker(text: str, voice: str, rate: str, path: Path) -> None:
        async with sem:
            await synthesize(text, voice, rate, path)
            print(f"  [OK] {path} ({path.stat().st_size/1024:.1f} KB)")

    print(f"Generating {len(tasks)} neural MP3 files for {selected_langs} from {story_path} -> {out_dir}...")
    await asyncio.gather(*(worker(*t) for t in tasks))
    update_manifest(out_dir, selected_langs)
    print(f"Done! All {len(tasks)} MP3 files generated successfully.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate one-time edge-tts MP3 audio from story.json")
    parser.add_argument("--story", default="data/story.json", help="Path to story.json")
    parser.add_argument("--out", default=None, help="Output directory (defaults to story.audioBasePath or assets/audio)")
    parser.add_argument(
        "--langs",
        default="all",
        help="Comma-separated languages to generate (e.g. 'ms-MY' or 'all')",
    )
    args = parser.parse_args()

    out_path = Path(args.out) if args.out else None
    asyncio.run(generate_all(Path(args.story), out_path, args.langs))


if __name__ == "__main__":
    main()
