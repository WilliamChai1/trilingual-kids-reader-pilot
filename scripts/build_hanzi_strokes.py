#!/usr/bin/env python3
"""
Offline Hanzi Stroke-Order Data Builder for TigaTales™.
Scans data/catalog.json for all status=="available" books, collects unique CJK
characters from vocabulary[].zh-CN and vocabulary[].dictionary['zh-CN'].characters,
downloads missing MakeMeAHanzi (hanzi-writer-data) SVG vector paths & medians,
and writes compact data/hanzi-strokes.json.

Strictly verifies that every character's stroke count in story.json matches
both len(strokes) and len(strokeNames).

Usage:
    python3 scripts/build_hanzi_strokes.py
"""

from __future__ import annotations

import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

RAW_BASE = "https://raw.githubusercontent.com/chanind/hanzi-writer-data/master/data"
CDN_BASE = "https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1"


def fetch_char_data(ch: str) -> dict:
    encoded = urllib.parse.quote(ch)
    urls = [f"{RAW_BASE}/{encoded}.json", f"{CDN_BASE}/{encoded}.json"]
    last_err: Exception | None = None
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "TigaTales-StrokeBuilder/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return {
                    "strokes": data["strokes"],
                    "medians": data["medians"],
                    "radStrokes": data.get("radStrokes", []),
                }
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Failed to download stroke data for '{ch}': {last_err}")


def main() -> None:
    repo_root = Path.cwd()
    catalog_path = repo_root / "data" / "catalog.json"
    out_path = repo_root / "data" / "hanzi-strokes.json"

    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    existing: dict = {}
    if out_path.exists():
        try:
            existing = json.loads(out_path.read_text(encoding="utf-8"))
        except Exception:
            existing = {}

    needed_chars: list[str] = []
    meta_checks: list[tuple[str, str, int, int]] = []

    for book in catalog.get("books", []):
        if book.get("status") != "available":
            continue
        story_rel = str(book.get("storyUrl", "")).lstrip("./")
        story_path = repo_root / story_rel
        if not story_path.exists():
            print(f"[WARN] Missing story file for {book['id']}: {story_path}")
            continue

        story = json.loads(story_path.read_text(encoding="utf-8"))
        for vocab in story.get("vocabulary", []):
            zh_word = vocab.get("zh-CN", "")
            for ch in zh_word:
                if "\u4e00" <= ch <= "\u9fff" and ch not in needed_chars:
                    needed_chars.append(ch)
            zh_dict = vocab.get("dictionary", {}).get("zh-CN", {})
            for cm in zh_dict.get("characters", []):
                ch = cm.get("char", "")
                if ch and "\u4e00" <= ch <= "\u9fff" and ch not in needed_chars:
                    needed_chars.append(ch)
                if ch:
                    meta_checks.append(
                        (
                            f"{book['id']}:{vocab['id']}",
                            ch,
                            int(cm.get("strokeCount", -1)),
                            len(cm.get("strokeNames", [])),
                        )
                    )

    print(f"Found {len(needed_chars)} unique Hanzi characters across available books.")

    result: dict = dict(existing)
    downloaded = 0
    for ch in needed_chars:
        if ch not in result or not result[ch].get("strokes") or not result[ch].get("medians"):
            print(f"  [DL] Fetching stroke order for '{ch}'...")
            result[ch] = fetch_char_data(ch)
            downloaded += 1

    # Strict parity assertions
    errors: list[str] = []
    for ctx, ch, declared_count, names_count in meta_checks:
        actual = len(result[ch]["strokes"])
        medians_n = len(result[ch]["medians"])
        if actual != medians_n:
            errors.append(f"{ctx} '{ch}': strokes({actual}) != medians({medians_n})")
        if declared_count != actual:
            errors.append(f"{ctx} '{ch}': strokeCount({declared_count}) != hanzi-writer-data({actual})")
        if names_count != actual:
            errors.append(f"{ctx} '{ch}': len(strokeNames)({names_count}) != hanzi-writer-data({actual})")

    if errors:
        print("STROKE PARITY ERRORS:")
        for e in errors:
            print("  [ERROR]", e)
        sys.exit(1)

    out_path.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Saved {out_path} ({len(result)} total characters, {downloaded} newly downloaded, "
        f"{out_path.stat().st_size / 1024:.1f} KB). All stroke counts & medians verified!"
    )


if __name__ == "__main__":
    main()
