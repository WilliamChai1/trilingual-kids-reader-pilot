#!/usr/bin/env python3
"""
One-time natural MP3 audio generator for the Trilingual Kids Graded-Reader PWA.
Uses Microsoft Edge Neural TTS (edge-tts) at RM 0 cost so zero AI tokens are used at runtime.

Usage:
    python3 scripts/generate_audio.py --story data/story.json --out assets/audio
"""

import argparse
import asyncio
import json
import os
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


async def generate_all(story_path: Path, out_dir: Path) -> None:
    with story_path.open("r", encoding="utf-8") as f:
        story = json.load(f)

    tasks = []

    for lang, cfg in VOICES.items():
        lang_dir = out_dir / lang
        lang_dir.mkdir(parents=True, exist_ok=True)

        # 1. Cover title narration
        cover_text = story["cover"]["title"][lang]
        tasks.append((cover_text, cfg["voice"], cfg["rate"], lang_dir / "cover.mp3"))

        # 2. Story pages 01..12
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
            print(f"  [OK] {path.relative_to(out_dir.parent.parent)} ({path.stat().st_size/1024:.1f} KB)")

    print(f"Generating {len(tasks)} neural MP3 files from {story_path}...")
    await asyncio.gather(*(worker(*t) for t in tasks))
    print(f"Done! All {len(tasks)} MP3 files generated successfully.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate one-time edge-tts MP3 audio from story.json")
    parser.add_argument("--story", default="data/story.json", help="Path to story.json")
    parser.add_argument("--out", default="assets/audio", help="Output directory for audio/{lang}/*.mp3")
    args = parser.parse_args()

    asyncio.run(generate_all(Path(args.story), Path(args.out)))


if __name__ == "__main__":
    main()
