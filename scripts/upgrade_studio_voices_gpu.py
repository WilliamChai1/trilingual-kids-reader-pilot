#!/usr/bin/env python3
"""
TigaTales™ Studio GPU Voice Upgrader (Google Colab / CUDA Engine)
=================================================================
Upgrades UK British English (`en-GB`) and Simplified Mandarin (`zh-CN`) narration
to ultra-natural, 100% Apache-2.0 commercial-safe GPU voices while STRICTLY
preserving Bahasa Malaysia (`ms-MY`) on authentic Malaysian `ms-MY-YasminNeural`.

HYBRID STUDIO VOICE MATRIX (100% Commercial-Safe, RM 0 API Cost):
  - UK English (en-GB):          Kokoro-82M (Apache 2.0) -> `bf_emma` (British RP female)
  - Simplified Mandarin (zh-CN): Qwen3-TTS-12Hz-1.7B-CustomVoice (Apache 2.0) -> `Serena`
                                 (auto-fallback: Qwen3-TTS-0.6B -> Kokoro-82M `zf_xiaoxiao`)
  - Bahasa Malaysia (ms-MY):     LOCKED to `edge-tts` `ms-MY-YasminNeural` (NEVER GPU-overridden!)

Usage (typically invoked automatically by colab/TigaTales_Studio_Voice_Upgrader.ipynb):
    python3 scripts/upgrade_studio_voices_gpu.py --book ALL
    python3 scripts/upgrade_studio_voices_gpu.py --book book-01-park-with-mummy
    python3 scripts/upgrade_studio_voices_gpu.py --book ALL --dry-run
"""

from __future__ import annotations

import argparse
import asyncio
import gc
import importlib
import json
import re
import shutil
import subprocess
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# Age-band pacing for Kokoro British English (younger children hear clearer syllable separation)
AGE_SPEED_MAP = {
    "3-4": 0.88,
    "4-6": 0.92,
    "7-9": 0.96,
    "10-12": 0.98,
}

DEFAULT_ZH_INSTRUCT = (
    "用温柔、温暖、清晰、适合给小朋友讲故事的语气朗读，咬字清楚，语速自然稍慢。"
)
DEFAULT_ZH_WORD_INSTRUCT = (
    "用清晰、标准、温柔的普通话慢速朗读这个词语，方便小朋友跟读。"
)

BALL_WORD_RE = re.compile(r"\bballs?\b", re.IGNORECASE)


def _probe_duration(path: Path) -> float:
    """Return audio duration in seconds via ffprobe, or 0.0 on failure."""
    if not shutil.which("ffprobe") or not path.exists():
        return 0.0
    try:
        return float(
            subprocess.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "default=nw=1:nk=1",
                    str(path),
                ],
                text=True,
            ).strip()
        )
    except Exception:
        return 0.0


def _safe_master_mp3_in_place(mp3_path: Path) -> None:
    """Avoid single-pass dynamic loudnorm on clips shorter than 3.0s to prevent onset distortion."""
    if not shutil.which("ffmpeg") or not mp3_path.exists() or mp3_path.stat().st_size <= 500:
        return
    dur = _probe_duration(mp3_path)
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
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0 and tmp_path.exists() and tmp_path.stat().st_size > 500:
        tmp_path.replace(mp3_path)
    elif tmp_path.exists():
        tmp_path.unlink(missing_ok=True)


def synthesize_gtts_uk_mastered(text: str, mp3_path: Path) -> None:
    """Synthesize clean UK British RP audio via gTTS (tld='co.uk') with retry and short-clip-safe mastering."""
    from gtts import gTTS

    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    last_err: Exception | None = None
    for attempt in range(1, 4):
        try:
            tts = gTTS(text=text, lang="en", tld="co.uk", slow=False)
            tts.save(str(mp3_path))
            last_err = None
            break
        except Exception as err:
            last_err = err
            if attempt < 3:
                print(f"    ↻ [gTTS retry {attempt}/3] {mp3_path.name}: {err}")
                time.sleep(1.5 * attempt)
    if last_err is not None:
        raise last_err
    _safe_master_mp3_in_place(mp3_path)


def synthesize_edge_tts_mastered(text: str, voice: str, rate: str, mp3_path: Path) -> None:
    """Synthesize a clip via edge-tts with retry and short-clip-safe mastering."""
    import edge_tts

    mp3_path.parent.mkdir(parents=True, exist_ok=True)

    async def _run() -> None:
        comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
        await comm.save(str(mp3_path))

    last_err: Exception | None = None
    for attempt in range(1, 4):
        try:
            asyncio.run(_run())
            last_err = None
            break
        except Exception as err:
            last_err = err
            if attempt < 3:
                print(f"    ↻ [edge-tts retry {attempt}/3] {mp3_path.name}: {err}")
                time.sleep(1.5 * attempt)
    if last_err is not None:
        raise last_err
    _safe_master_mp3_in_place(mp3_path)


def discover_books(repo_root: Path, target_book: str) -> list[dict[str, Any]]:
    """Discover available books from data/catalog.json with exact story & audio paths."""
    catalog_path = repo_root / "data" / "catalog.json"
    if not catalog_path.exists():
        raise FileNotFoundError(f"Catalog not found: {catalog_path}")

    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    books = []

    for entry in catalog.get("books", []):
        if entry.get("status") != "available":
            continue
        bid = entry["id"]
        if target_book.upper() != "ALL" and bid != target_book:
            continue

        story_rel = str(entry.get("storyUrl", "./data/story.json")).lstrip("./")
        story_path = repo_root / story_rel
        if not story_path.exists():
            print(f"  [WARN] Skipping {bid}: story file not found at {story_path}")
            continue

        story = json.loads(story_path.read_text(encoding="utf-8"))
        # Book #1 uses legacy assets/audio; Book #2+ uses story.audioBasePath or assets/books/<id>/audio
        if "audioBasePath" in story:
            audio_rel = str(story["audioBasePath"]).strip("/")
        elif story_rel == "data/story.json":
            audio_rel = "assets/audio"
        else:
            audio_rel = f"assets/books/{bid}/audio"

        books.append(
            {
                "id": bid,
                "ageGroup": entry.get("ageGroup", "4-6"),
                "title_en": entry.get("title", {}).get("en-GB", bid),
                "story_path": story_path,
                "story": story,
                "audio_dir": repo_root / audio_rel,
                "archive_epub": repo_root / "archive" / f"{bid}-trilingual.epub",
            }
        )

    if not books:
        raise RuntimeError(
            f"No available books matched --book={target_book!r} in {catalog_path}"
        )
    return books


def collect_items(story: dict[str, Any], lang: str) -> list[tuple[str, str, str]]:
    """Return list of (filename, text, kind) where kind is 'story' | 'word' | 'dict'."""
    items: list[tuple[str, str, str]] = []
    cover_title = story["cover"]["title"][lang]
    items.append(("cover.mp3", cover_title, "story"))

    for page in story["pages"]:
        num = int(page["page"])
        items.append((f"page_{num:02d}.mp3", page["text"][lang], "story"))

    for vocab in story.get("vocabulary", []):
        vid = vocab["id"]
        items.append((f"word_{vid}.mp3", vocab[lang], "word"))
        d_entry = (vocab.get("dictionary") or {}).get(lang) or {}
        def_text = str(d_entry.get("definition") or "").strip()
        ex_text = str(d_entry.get("example") or "").strip()
        if def_text:
            items.append((f"def_{vid}.mp3", def_text, "dict"))
        if ex_text:
            items.append((f"ex_{vid}.mp3", ex_text, "dict"))

    return items


def master_wav_to_mp3(wav_path: Path, mp3_path: Path) -> None:
    """
    Studio-master WAV -> crisp MP3:
    - Gentle high-pass (70 Hz) removes rumble
    - Clips >= 3.0s: EBU R128 loudnorm (-16 LUFS) matches level cleanly above bedtime lullaby
    - Clips < 3.0s: limiter only (avoids single-pass loudnorm onset distortion on short words)
    - 80ms lead-in + 160ms tail padding prevents clipped consonants
    - 44.1 kHz mono 96 kbps MP3 (lightweight for mobile PWA & Cloudflare R2)
    """
    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    dur = _probe_duration(wav_path)
    dyn_filter = "loudnorm=I=-16:TP=-1.5:LRA=11" if dur >= 3.0 else "alimiter=limit=0.95"
    af_chain = (
        "highpass=f=70,"
        "silenceremove=start_periods=1:start_silence=0.06:start_threshold=-48dB,"
        "areverse,silenceremove=start_periods=1:start_silence=0.12:start_threshold=-48dB,areverse,"
        "adelay=80|80,apad=pad_dur=0.16,"
        f"{dyn_filter}"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        str(wav_path),
        "-af",
        af_chain,
        "-ac",
        "1",
        "-ar",
        "44100",
        "-b:a",
        "96k",
        str(mp3_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        # Safe fallback encode without silenceremove in case a single-word clip is very short
        fallback_af = (
            "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11"
            if dur >= 3.0
            else "highpass=f=70,adelay=50|50,apad=pad_dur=0.10,alimiter=limit=0.95"
        )
        fallback_cmd = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-af",
            fallback_af,
            "-ac",
            "1",
            "-ar",
            "44100",
            "-b:a",
            "96k",
            str(mp3_path),
        ]
        subprocess.run(fallback_cmd, check=True)


KOKORO_ONNX_MODEL_URL = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"
)
KOKORO_ONNX_VOICES_URL = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"
)


def ensure_kokoro_onnx_files() -> tuple[Path, Path]:
    """Download & cache official Kokoro-82M ONNX weights + 54-voice pack (Apache-2.0 / MIT)."""
    import urllib.request

    cache_dir = Path.home() / ".cache" / "kokoro-onnx"
    cache_dir.mkdir(parents=True, exist_ok=True)
    model_path = cache_dir / "kokoro-v1.0.onnx"
    voices_path = cache_dir / "voices-v1.0.bin"

    for path, url, label in [
        (model_path, KOKORO_ONNX_MODEL_URL, "kokoro-v1.0.onnx (~310 MB)"),
        (voices_path, KOKORO_ONNX_VOICES_URL, "voices-v1.0.bin (~27 MB)"),
    ]:
        if not path.exists() or path.stat().st_size < 1_000_000:
            print(f"  ⬇️  Downloading {label}...")
            tmp_dl = path.with_suffix(path.suffix + ".part")
            urllib.request.urlretrieve(url, str(tmp_dl))
            tmp_dl.replace(path)
    return model_path, voices_path


def synthesize_en_gb_kokoro(
    books: list[dict[str, Any]],
    voice: str,
    speed_override: float | None,
    auto_age_pacing: bool,
) -> dict[str, dict[str, Any]]:
    """
    Synthesize UK British English (en-GB) using Kokoro-82M (Apache 2.0).
    Uses `kokoro-onnx` first (native Python 3.10–3.13 support on Colab 2026+),
    with automatic fallback to PyTorch `kokoro` on Python <= 3.12.
    """
    import numpy as np
    import soundfile as sf

    use_onnx = False
    kokoro_engine = None
    pt_pipeline = None

    try:
        from kokoro_onnx import Kokoro

        model_path, voices_path = ensure_kokoro_onnx_files()
        print(f"\n🇬🇧 Loading Kokoro-82M ONNX British English engine (voice={voice}, Apache-2.0)...")
        kokoro_engine = Kokoro(str(model_path), str(voices_path))
        use_onnx = True
    except ImportError:
        from kokoro import KPipeline

        print(f"\n🇬🇧 Loading Kokoro-82M PyTorch British English pipeline (voice={voice}, Apache-2.0)...")
        pt_pipeline = KPipeline(lang_code="b")

    results: dict[str, dict[str, Any]] = {}

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        for book in books:
            bid = book["id"]
            base_speed = (
                speed_override
                if speed_override is not None
                else (AGE_SPEED_MAP.get(book["ageGroup"], 0.92) if auto_age_pacing else 0.92)
            )
            items = collect_items(book["story"], "en-GB")
            out_dir = book["audio_dir"] / "en-GB"
            out_dir.mkdir(parents=True, exist_ok=True)

            print(f"  🎙️  [en-GB] {bid} ({len(items)} clips, speed={base_speed:.2f})...")
            for fname, text, kind in items:
                is_word = kind == "word"
                if is_word or BALL_WORD_RE.search(text):
                    synthesize_gtts_uk_mastered(
                        text,
                        mp3_path=out_dir / fname,
                    )
                    continue
                clip_speed = round(base_speed * (0.94 if is_word else 1.0), 2)
                wav_path = tmp / f"{bid}_{fname}.wav"
                if use_onnx and kokoro_engine is not None:
                    samples, sr = kokoro_engine.create(
                        text,
                        voice=voice,
                        speed=clip_speed,
                        lang="en-gb",
                    )
                    sf.write(str(wav_path), np.asarray(samples), int(sr))
                else:
                    chunks = []
                    for _, _, audio in pt_pipeline(text, voice=voice, speed=clip_speed):
                        arr = audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio)
                        chunks.append(arr)
                    if not chunks:
                        raise RuntimeError(f"Kokoro returned empty audio for {bid}/{fname}: {text!r}")
                    sf.write(str(wav_path), np.concatenate(chunks, axis=0), 24000)

                master_wav_to_mp3(wav_path, out_dir / fname)

            print(f"  ✅ [en-GB] {bid} upgraded ({len(items)} studio MP3s)")
            results[bid] = {
                "engine": "kokoro-82m-onnx" if use_onnx else "kokoro-82m-gpu",
                "model": "hexgrad/Kokoro-82M",
                "license": "Apache-2.0",
                "voice": voice,
                "speed": base_speed,
                "quality": "studio-gpu",
            }

    del kokoro_engine, pt_pipeline
    gc.collect()
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass
    return results


def synthesize_zh_cn_gpu(
    books: list[dict[str, Any]],
    engine: str,
    speaker: str,
    instruct: str,
    word_instruct: str,
) -> dict[str, dict[str, Any]]:
    """
    Synthesize Simplified Mandarin (zh-CN) using Qwen3-TTS-12Hz-1.7B-CustomVoice (Apache 2.0),
    with automatic fallback to Qwen3-TTS-0.6B if VRAM is limited.
    """
    import numpy as np
    import soundfile as sf
    import torch

    results: dict[str, dict[str, Any]] = {}
    use_qwen = engine.lower().startswith("qwen")

    if use_qwen:
        model = None
        chosen_model_id = (
            "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"
            if "0.6b" in engine.lower()
            else "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
        )
        from qwen_tts import Qwen3TTSModel

        dtype = (
            torch.bfloat16
            if (torch.cuda.is_available() and torch.cuda.is_bf16_supported())
            else (torch.float16 if torch.cuda.is_available() else torch.float32)
        )
        device_map = "cuda:0" if torch.cuda.is_available() else "cpu"

        candidates = (
            [chosen_model_id]
            if "0.6b" in chosen_model_id.lower()
            else [chosen_model_id, "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"]
        )
        last_err: Exception | None = None
        for candidate in candidates:
            try:
                print(f"\n🇨🇳 Loading {candidate} (speaker={speaker}, dtype={dtype}, device={device_map}, Apache-2.0)...")
                model = Qwen3TTSModel.from_pretrained(
                    candidate,
                    device_map=device_map,
                    dtype=dtype,
                )
                chosen_model_id = candidate
                break
            except Exception as load_err:
                last_err = load_err
                print(f"  [WARN] Could not load {candidate}: {load_err}")
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
                model = None

        if model is None:
            raise RuntimeError(f"Failed to load Qwen3-TTS models ({candidates}): {last_err}")

        is_17b = "1.7B" in chosen_model_id
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            for book in books:
                bid = book["id"]
                items = collect_items(book["story"], "zh-CN")
                out_dir = book["audio_dir"] / "zh-CN"
                out_dir.mkdir(parents=True, exist_ok=True)

                n_story = sum(1 for _, _, k in items if k == "story")
                n_wd = len(items) - n_story
                print(
                    f"  🎙️  [zh-CN] {bid} ({n_story} story clips via {chosen_model_id} / {speaker}"
                    f" + {n_wd} word/dict clips via zh-CN-XiaoxiaoNeural)..."
                )
                for fname, text, kind in items:
                    clean_text = text.strip()
                    if kind != "story":
                        synthesize_edge_tts_mastered(
                            clean_text,
                            voice="zh-CN-XiaoxiaoNeural",
                            rate="-10%",
                            mp3_path=out_dir / fname,
                        )
                        continue
                    prompt_text = clean_text
                    max_sec = max(12.0, len(clean_text) * 0.55 + 4.0)

                    best_wav = None
                    best_sr = 24000
                    best_dur = 999.0

                    for attempt in range(1, 4):
                        kwargs: dict[str, Any] = {
                            "text": prompt_text,
                            "language": "Chinese",
                            "speaker": speaker,
                        }
                        # On retry 2+, omit long style instruct so EOS triggers crisply
                        if is_17b and attempt == 1:
                            kwargs["instruct"] = instruct
                        wavs, sr = model.generate_custom_voice(**kwargs)
                        wav_arr = wavs[0] if isinstance(wavs, (list, tuple)) else wavs
                        if hasattr(wav_arr, "detach"):
                            wav_arr = wav_arr.detach().cpu().numpy()
                        wav_np = np.asarray(wav_arr)
                        dur = len(wav_np) / float(sr)
                        if dur < best_dur:
                            best_wav, best_sr, best_dur = wav_np, int(sr), dur
                        if dur <= max_sec:
                            break
                        print(f"    ↻ [RETRY {attempt}/3] {bid}/{fname} was {dur:.1f}s > {max_sec:.1f}s cap, regenerating...")

                    wav_path = tmp / f"{bid}_{fname}.wav"
                    sf.write(str(wav_path), best_wav, best_sr)
                    master_wav_to_mp3(wav_path, out_dir / fname)

                print(f"  ✅ [zh-CN] {bid} upgraded ({len(items)} studio MP3s)")
                results[bid] = {
                    "engine": "qwen3-tts-gpu",
                    "model": chosen_model_id,
                    "license": "Apache-2.0",
                    "voice": speaker,
                    "instruct": instruct if is_17b else "",
                    "quality": "studio-gpu",
                }

        del model
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        return results

    raise RuntimeError(
        f"Unsupported zh-CN engine '{engine}' on Python 3.13+. Use 'qwen3-tts-1.7b' or 'qwen3-tts-0.6b'."
    )


def protect_and_verify_ms_my(books: list[dict[str, Any]], ensure_missing: bool) -> None:
    """
    HARD GUARD: NEVER overwrite Bahasa Malaysia (ms-MY) with GPU models!
    Only fill missing ms-MY clips via authentic Malaysian edge-tts `ms-MY-YasminNeural` if requested.
    """
    print("\n🇲🇾 [HYBRID GUARD] Bahasa Malaysia (ms-MY) is STRICTLY LOCKED to ms-MY-YasminNeural.")
    for book in books:
        bid = book["id"]
        ms_dir = book["audio_dir"] / "ms-MY"
        expected = [fname for fname, _, _ in collect_items(book["story"], "ms-MY")]
        missing = [f for f in expected if not (ms_dir / f).exists()]
        if not missing:
            print(f"  🔒 [ms-MY] {bid}: all {len(expected)} authentic YasminNeural MP3s preserved untouched.")
        elif ensure_missing:
            print(f"  🎙️  [ms-MY] {bid}: filling {len(missing)} missing clip(s) via edge-tts ms-MY-YasminNeural...")
            subprocess.run(
                [
                    "python3",
                    "scripts/generate_audio.py",
                    "--story",
                    str(book["story_path"]),
                    "--out",
                    str(book["audio_dir"]),
                    "--langs",
                    "ms-MY",
                ],
                check=True,
            )
        else:
            print(f"  ⚠️  [ms-MY] {bid}: {len(missing)} clip(s) missing (pass --ensure-ms-my to generate via YasminNeural).")


def save_manifests_and_rebuild_epubs(
    repo_root: Path,
    books: list[dict[str, Any]],
    en_meta: dict[str, dict[str, Any]],
    zh_meta: dict[str, dict[str, Any]],
    rebuild_epub: bool,
) -> None:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for book in books:
        bid = book["id"]
        manifest_path = book["audio_dir"] / "audio-manifest.json"
        manifest: dict[str, Any] = {}
        if manifest_path.exists():
            try:
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            except Exception:
                manifest = {}

        if bid in en_meta:
            manifest["en-GB"] = {**en_meta[bid], "updatedAt": now_iso}
        if bid in zh_meta:
            manifest["zh-CN"] = {**zh_meta[bid], "updatedAt": now_iso}
        if "ms-MY" not in manifest:
            manifest["ms-MY"] = {
                "engine": "edge-tts",
                "voice": "ms-MY-YasminNeural",
                "rate": "-8%",
                "quality": "studio-malaysian-native",
                "updatedAt": now_iso,
            }

        manifest_path.parent.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        if rebuild_epub:
            print(f"  📦 Rebuilding archival EPUB3 for {bid}...")
            subprocess.run(
                [
                    "python3",
                    str(repo_root / "scripts" / "build_epub.py"),
                    "--story",
                    str(book["story_path"]),
                    "--out",
                    str(book["archive_epub"]),
                ],
                check=True,
            )


def is_lang_upgraded(book: dict[str, Any], lang: str) -> bool:
    """Return True if audio-manifest.json already records quality='studio-gpu' for lang."""
    mf = book["audio_dir"] / "audio-manifest.json"
    if not mf.exists():
        return False
    try:
        data = json.loads(mf.read_text(encoding="utf-8"))
        return data.get(lang, {}).get("quality") == "studio-gpu"
    except Exception:
        return False


def preflight_dependencies(need_en: bool, need_zh: bool) -> None:
    """Fail fast before downloading model weights if any required package or binary is missing."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError(
            "ffmpeg is required for studio audio mastering. Install it with: apt-get install -y ffmpeg"
        )
    missing_pip: list[str] = []
    for mod, pkg in [
        ("gtts", "gTTS"),
        ("edge_tts", "edge-tts"),
        ("soundfile", "soundfile"),
        ("numpy", "numpy"),
    ]:
        try:
            importlib.import_module(mod)
        except ImportError:
            missing_pip.append(pkg)

    if need_en:
        has_kokoro = False
        for mod in ("kokoro_onnx", "kokoro"):
            try:
                importlib.import_module(mod)
                has_kokoro = True
                break
            except ImportError:
                continue
        if not has_kokoro:
            missing_pip.append("kokoro-onnx")

    if need_zh:
        for mod, pkg in [("torch", "torch"), ("qwen_tts", "qwen-tts")]:
            try:
                importlib.import_module(mod)
            except ImportError:
                missing_pip.append(pkg)

    if missing_pip:
        pkgs = " ".join(missing_pip)
        raise RuntimeError(
            f"Missing required Python package(s): {', '.join(missing_pip)}. "
            f"Re-run Step 3 or install manually with: pip install -q {pkgs}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="TigaTales™ Studio GPU Voice Upgrader (en-GB Kokoro-82M + gTTS UK RP; zh-CN Qwen3-TTS + XiaoxiaoNeural; ms-MY locked to YasminNeural)"
    )
    parser.add_argument("--book", default="ALL", help="Book ID from data/catalog.json or 'ALL'")
    parser.add_argument("--en-voice", default="bf_emma", help="Kokoro British English voice (bf_emma, bf_isabella, bf_alice, bf_lily, bm_george)")
    parser.add_argument("--en-speed", type=float, default=None, help="Override UK English speaking speed (default: auto by age group)")
    parser.add_argument("--no-auto-age-pacing", action="store_true", help="Disable automatic age-band speed tuning")
    parser.add_argument("--zh-engine", default="qwen3-tts-1.7b", choices=["qwen3-tts-1.7b", "qwen3-tts-0.6b", "kokoro-zh"], help="Mandarin GPU engine")
    parser.add_argument("--zh-speaker", default="Serena", help="Qwen3-TTS Mandarin speaker (Serena, Vivian, Uncle_Fu)")
    parser.add_argument("--zh-instruct", default=DEFAULT_ZH_INSTRUCT, help="Qwen3-TTS Mandarin story style prompt")
    parser.add_argument("--ensure-ms-my", action="store_true", help="Fill missing ms-MY clips via edge-tts YasminNeural (never overwrites existing BM)")
    parser.add_argument("--skip-upgraded", action="store_true", help="Per-language skip when audio-manifest.json already shows studio-gpu for that language")
    parser.add_argument("--no-epub", action="store_true", help="Skip rebuilding private archival EPUB3")
    parser.add_argument("--dry-run", action="store_true", help="Print plan without running GPU models")
    args = parser.parse_args()

    repo_root = Path.cwd()
    books = discover_books(repo_root, args.book)

    en_books: list[dict[str, Any]] = []
    zh_books: list[dict[str, Any]] = []
    touched_books: list[dict[str, Any]] = []

    for b in books:
        skip_en = args.skip_upgraded and is_lang_upgraded(b, "en-GB")
        skip_zh = args.skip_upgraded and is_lang_upgraded(b, "zh-CN")
        if skip_en and skip_zh:
            print(f"  [SKIP] {b['id']} already has studio-gpu voices for en-GB & zh-CN.")
            continue
        if skip_en:
            print(f"  [SKIP] {b['id']} en-GB already studio-gpu; queueing zh-CN.")
        else:
            en_books.append(b)
        if skip_zh:
            print(f"  [SKIP] {b['id']} zh-CN already studio-gpu; queueing en-GB.")
        else:
            zh_books.append(b)
        touched_books.append(b)

    if not touched_books:
        print("All matching books are already upgraded to Studio GPU voices!")
        return

    en_ids = {b["id"] for b in en_books}
    zh_ids = {b["id"] for b in zh_books}

    print("=================================================================")
    print("TigaTales™ Hybrid Studio Voice Pipeline")
    print("  🇬🇧 UK English (en-GB):          Kokoro-82M (Apache-2.0) ->", args.en_voice, "+ gTTS(co.uk) on word_*/ball")
    print("  🇨🇳 Simplified Mandarin (zh-CN):", args.zh_engine, "(Apache-2.0) ->", args.zh_speaker, "+ XiaoxiaoNeural on word_*/dict")
    print("  🇲🇾 Bahasa Malaysia (ms-MY):     LOCKED to edge-tts ms-MY-YasminNeural")
    print(f"  📚 Target books ({len(touched_books)}):", ", ".join(b["id"] for b in touched_books))
    print(f"  🎯 Queued en-GB ({len(en_books)}):", ", ".join(b["id"] for b in en_books) if en_books else "none")
    print(f"  🎯 Queued zh-CN ({len(zh_books)}):", ", ".join(b["id"] for b in zh_books) if zh_books else "none")
    print("=================================================================")

    if args.dry_run:
        for b in touched_books:
            bid = b["id"]
            en_items = collect_items(b["story"], "en-GB") if bid in en_ids else []
            zh_items = collect_items(b["story"], "zh-CN") if bid in zh_ids else []
            en_desc = f"{len(en_items)} en-GB" if bid in en_ids else "en-GB SKIP"
            if bid in zh_ids:
                zh_story = sum(1 for _, _, k in zh_items if k == "story")
                zh_wd = len(zh_items) - zh_story
                zh_desc = f"{len(zh_items)} zh-CN ({zh_story} story GPU + {zh_wd} word/dict edge-tts)"
            else:
                zh_desc = "zh-CN SKIP"
            print(f"  [DRY-RUN] {bid} (Age {b['ageGroup']}): {en_desc} | {zh_desc} -> {b['audio_dir']}")
        protect_and_verify_ms_my(touched_books, ensure_missing=False)
        print("\nDry run completed cleanly!")
        return

    preflight_dependencies(need_en=bool(en_books), need_zh=bool(zh_books))

    en_meta: dict[str, dict[str, Any]] = {}
    if en_books:
        en_meta = synthesize_en_gb_kokoro(
            en_books,
            voice=args.en_voice,
            speed_override=args.en_speed,
            auto_age_pacing=not args.no_auto_age_pacing,
        )

    zh_meta: dict[str, dict[str, Any]] = {}
    if zh_books:
        zh_meta = synthesize_zh_cn_gpu(
            zh_books,
            engine=args.zh_engine,
            speaker=args.zh_speaker,
            instruct=args.zh_instruct,
            word_instruct=DEFAULT_ZH_WORD_INSTRUCT,
        )

    protect_and_verify_ms_my(touched_books, ensure_missing=args.ensure_ms_my)
    save_manifests_and_rebuild_epubs(
        repo_root,
        touched_books,
        en_meta,
        zh_meta,
        rebuild_epub=not args.no_epub,
    )
    print("\n🎉 Studio GPU Voice Upgrade Complete! en-GB & zh-CN upgraded; ms-MY YasminNeural preserved.")


if __name__ == "__main__":
    main()
