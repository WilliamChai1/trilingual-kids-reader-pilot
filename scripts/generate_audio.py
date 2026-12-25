#!/usr/bin/env python3
"""
One-time natural MP3 audio generator for TigaTales™ Trilingual Kids Graded-Reader PWA.

# HYBRID STUDIO VOICE POLICY:
# - UK English (en-GB): `en-GB-HollieNeural` via edge-tts + ffmpeg -16 LUFS mastering
#   (clean British RP across story, flashcards, and dictionary; avoids Kokoro 'ball'/'I' glitches).
# - Bahasa Malaysia (ms-MY): ALWAYS uses `ms-MY-YasminNeural` via edge-tts + -16 LUFS mastering
#   (authentic Malaysian KSSR pronunciation — NEVER override with non-Malaysian GPU voices).
# - Simplified Mandarin (zh-CN):
#   - Story narration: Qwen3-TTS `Serena` on Colab GPU (or XiaoxiaoNeural fallback).
#   - Flashcards & Dictionary (`words-and-dict`): `zh-CN-XiaoxiaoNeural` + -16 LUFS mastering
#     (textbook-clear KSSR Tone 3 accuracy on single characters like 我).
#
# Usage:
#     python3 scripts/generate_audio.py --story data/story.json --langs en-GB --scope all
#     python3 scripts/generate_audio.py --story data/story.json --langs ms-MY --scope dict --no-manifest
#     python3 scripts/generate_audio.py --story data/story.json --langs zh-CN --scope words-and-dict --no-manifest
"""

import argparse
import asyncio
import json
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path
import edge_tts

VOICES = {
    "en-GB": {"engine": "gtts", "lang": "en", "tld": "co.uk", "voice": "en-co.uk"},
    "ms-MY": {"engine": "edge-tts", "voice": "ms-MY-YasminNeural", "rate": "-8%"},
    "zh-CN": {"engine": "edge-tts", "voice": "zh-CN-XiaoxiaoNeural", "rate": "-10%"},
}

# Optional phonetic prompt overrides keyed by (lang, word_id) when a TTS engine misreads an isolated word
WORD_TTS_OVERRIDES: dict[tuple[str, str], str] = {}

VALID_SCOPES = ("all", "story", "words", "dict", "words-and-dict")


def get_audio_duration(mp3_path: Path) -> float:
    """Return audio duration in seconds via ffprobe, or 0.0 on failure."""
    if not shutil.which("ffprobe"):
        return 0.0
    try:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=nw=1:nk=1",
                str(mp3_path),
            ],
            text=True,
        ).strip()
        return float(out)
    except Exception:
        return 0.0


def master_mp3_in_place(mp3_path: Path) -> None:
    """
    Studio-master MP3 safely:
    - Short clips (< 3.0s): NEVER run single-pass dynamic loudnorm (it pumps/clicks short word onsets).
      Apply gentle high-pass, small lead/tail silence padding, and transparent peak limiting.
    - Longer clips (>= 3.0s): Apply -16 LUFS loudnorm so sentences sit cleanly above Bedtime Mode.
    """
    if not shutil.which("ffmpeg"):
        return
    dur = get_audio_duration(mp3_path)
    af_chain = (
        "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11"
        if dur >= 3.0
        else "highpass=f=70,adelay=50|50,apad=pad_dur=0.10,alimiter=limit=0.95"
    )
    tmp_path = mp3_path.with_suffix(".master.mp3")
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        str(mp3_path),
        "-af",
        af_chain,
        "-ac",
        "1",
        "-ar",
        "44100",
        "-b:a",
        "96k",
        str(tmp_path),
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0 and tmp_path.exists() and tmp_path.stat().st_size > 500:
            tmp_path.replace(mp3_path)
        elif tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def synthesize_gtts_sync(text: str, lang: str, tld: str, out_path: Path) -> None:
    from gtts import gTTS

    tts = gTTS(text=text, lang=lang, tld=tld, slow=False)
    tts.save(str(out_path))


async def synthesize(text: str, cfg: dict, out_path: Path, retries: int = 3) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    engine = cfg.get("engine", "edge-tts")
    for attempt in range(1, retries + 1):
        try:
            if engine == "gtts":
                await asyncio.to_thread(
                    synthesize_gtts_sync,
                    text,
                    cfg.get("lang", "en"),
                    cfg.get("tld", "co.uk"),
                    out_path,
                )
            else:
                communicate = edge_tts.Communicate(
                    text=text,
                    voice=cfg["voice"],
                    rate=cfg.get("rate", "-8%"),
                )
                await communicate.save(str(out_path))
            if out_path.exists() and out_path.stat().st_size > 500:
                await asyncio.to_thread(master_mp3_in_place, out_path)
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
    quality_map = {
        "en-GB": "uk-rp-verified",
        "ms-MY": "studio-malaysian-native",
        "zh-CN": "edge-tts-preview",
    }
    for lang in selected_langs:
        cfg = VOICES[lang]
        entry = {
            "engine": cfg.get("engine", "edge-tts"),
            "voice": cfg.get("voice", lang),
            "quality": quality_map.get(lang, "mastered"),
            "updatedAt": now_iso,
        }
        if "rate" in cfg:
            entry["rate"] = cfg["rate"]
        if "tld" in cfg:
            entry["tld"] = cfg["tld"]
        manifest[lang] = entry
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


async def generate_all(
    story_path: Path,
    out_dir: Path | None,
    langs_arg: str,
    scope: str = "all",
    no_manifest: bool = False,
) -> None:
    if scope not in VALID_SCOPES:
        raise ValueError(f"Unsupported scope: {scope!r}. Choose from {VALID_SCOPES}.")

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

    include_story = scope in ("all", "story")
    include_words = scope in ("all", "words", "words-and-dict")
    include_dict = scope in ("all", "dict", "words-and-dict")

    tasks = []

    for lang in selected_langs:
        cfg = VOICES[lang]
        lang_dir = out_dir / lang
        lang_dir.mkdir(parents=True, exist_ok=True)

        # 1. Cover title narration + Story pages 01..N
        if include_story:
            cover_text = story["cover"]["title"][lang]
            tasks.append((cover_text, cfg, lang_dir / "cover.mp3"))

            for page in story["pages"]:
                num = int(page["page"])
                page_text = page["text"][lang]
                tasks.append((page_text, cfg, lang_dir / f"page_{num:02d}.mp3"))

        # 2. Target vocabulary flashcards (`word_{id}.mp3`)
        if include_words:
            for vocab in story.get("vocabulary", []):
                vid = vocab["id"]
                word_text = WORD_TTS_OVERRIDES.get((lang, vid), vocab[lang])
                tasks.append((word_text, cfg, lang_dir / f"word_{vid}.mp3"))

        # 3. Dictionary definitions (`def_{id}.mp3`) and example sentences (`ex_{id}.mp3`)
        if include_dict:
            for vocab in story.get("vocabulary", []):
                vid = vocab["id"]
                d_entry = (vocab.get("dictionary") or {}).get(lang) or {}
                def_text = str(d_entry.get("definition") or "").strip()
                ex_text = str(d_entry.get("example") or "").strip()
                if def_text:
                    tasks.append((def_text, cfg, lang_dir / f"def_{vid}.mp3"))
                if ex_text:
                    tasks.append((ex_text, cfg, lang_dir / f"ex_{vid}.mp3"))

    # Run with gentle concurrency to avoid rate limiting
    sem = asyncio.Semaphore(4)

    async def worker(text: str, cfg: dict, path: Path) -> None:
        async with sem:
            await synthesize(text, cfg, path)
            print(f"  [OK] {path} ({path.stat().st_size/1024:.1f} KB)")

    print(
        f"Generating {len(tasks)} mastered MP3 files "
        f"(langs={selected_langs}, scope={scope}, no_manifest={no_manifest}) "
        f"from {story_path} -> {out_dir}..."
    )
    await asyncio.gather(*(worker(*t) for t in tasks))
    if not no_manifest:
        update_manifest(out_dir, selected_langs)
    print(f"Done! All {len(tasks)} MP3 files generated successfully.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate one-time mastered edge-tts MP3 audio from story.json")
    parser.add_argument("--story", default="data/story.json", help="Path to story.json")
    parser.add_argument("--out", default=None, help="Output directory (defaults to story.audioBasePath or assets/audio)")
    parser.add_argument(
        "--langs",
        default="all",
        help="Comma-separated languages to generate (e.g. 'ms-MY' or 'all')",
    )
    parser.add_argument(
        "--scope",
        default="all",
        choices=VALID_SCOPES,
        help="Which clips to generate: all, story, words, dict, or words-and-dict",
    )
    parser.add_argument(
        "--no-manifest",
        action="store_true",
        help="Do not overwrite audio-manifest.json (useful when refreshing words/dict clips only)",
    )
    args = parser.parse_args()

    out_path = Path(args.out) if args.out else None
    asyncio.run(generate_all(Path(args.story), out_path, args.langs, scope=args.scope, no_manifest=args.no_manifest))


if __name__ == "__main__":
    main()
