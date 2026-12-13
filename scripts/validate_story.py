#!/usr/bin/env python3
"""
Automated Pedagogy & Trilingual Grammar Validator for Little Sprout Graded Readers.
Run before generating audio or publishing any new book (Book #1, Book #2, ...).

Usage:
    python3 scripts/validate_story.py data/story.json
"""

import json
import re
import sys
from collections import Counter
from pathlib import Path


def validate_story(story_path: Path) -> None:
    with story_path.open("r", encoding="utf-8") as f:
        story = json.load(f)

    pages = story.get("pages", [])
    vocab = story.get("vocabulary", [])
    errors = []

    if len(pages) != 12:
        errors.append(f"Expected 12 story pages, found {len(pages)}.")
    if not (10 <= len(vocab) <= 12):
        errors.append(f"Expected 10–12 target vocabulary words, found {len(vocab)}.")

    vocab_ids = [v["id"] for v in vocab]
    counts = {lang: Counter() for lang in ("en-GB", "ms-MY", "zh-CN")}

    # Common grammar / regionalism checks
    us_spellings = re.compile(r"\b(color|mom|mommy|favorite|cookie|cookies|neighborhood)\b", re.I)
    us_verb_drops = re.compile(r"\bgo (play|eat|see|get|find|sit|wash|help)\b", re.I)
    bm_calques = re.compile(r"\bmain dengan bola\b|\byang kita belajar\b", re.I)
    id_words = re.compile(r"\b(kue|sepeda|mobil|kamar mandi|taman bermain|melihat)\b", re.I)

    review_ms_title = story.get("reviewPage", {}).get("title", {}).get("ms-MY", "")
    if "Yang Kita Belajar" in review_ms_title or "yang kita belajar" in review_ms_title.lower():
        errors.append("BM review title should use 'Perkataan yang Kita Pelajari' (standard Tatabahasa Dewan).")

    for p in pages:
        pnum = p["page"]
        en = p["text"]["en-GB"]
        ms = p["text"]["ms-MY"]
        zh = p["text"]["zh-CN"]

        # UK British English checks
        if ";" in en:
            errors.append(f"Page {pnum} EN contains semicolon (avoid in ages 4–6 readers): {en}")
        if ", then " in en:
            errors.append(f"Page {pnum} EN contains comma splice (', then '): {en}")
        if us_spellings.search(en):
            errors.append(f"Page {pnum} EN contains US English vocabulary/spelling: {en}")
        if us_verb_drops.search(en):
            errors.append(f"Page {pnum} EN contains American 'go <verb>' (use 'go to <verb>'): {en}")

        en_words = en.rstrip(".!?").replace(",", "").split()
        if not (4 <= len(en_words) <= 8):
            errors.append(f"Page {pnum} EN word count is {len(en_words)} (must be 4–8): {en}")

        # Bahasa Malaysia checks
        if ";" in ms:
            errors.append(f"Page {pnum} MS contains semicolon: {ms}")
        if bm_calques.search(ms):
            errors.append(f"Page {pnum} MS contains non-standard calque: {ms}")
        if id_words.search(ms):
            errors.append(f"Page {pnum} MS contains Indonesian vocabulary: {ms}")

        # Mandarin checks
        if "带来饼干" in zh and "带来了饼干" not in zh:
            errors.append(f"Page {pnum} ZH missing aspect particle '了' in '带来了饼干': {zh}")
        if "喜欢" in zh and "然后" in zh:
            errors.append(f"Page {pnum} ZH uses illogical '喜欢...然后...': {zh}")

        # Token & phonetic alignment checks
        for lang in ("en-GB", "ms-MY", "zh-CN"):
            tokens = p["tokens"][lang]
            joined = "".join(tok["t"] for tok in tokens)
            if joined != p["text"][lang]:
                errors.append(f"Page {pnum} {lang} token join mismatch: {joined!r} != {p['text'][lang]!r}")
            for tok in tokens:
                if "target" in tok:
                    counts[lang][tok["target"]] += 1
                if lang == "zh-CN":
                    if len(tok["t"]) != len(tok.get("py", [])):
                        errors.append(f"Page {pnum} ZH pinyin array length mismatch: {tok}")
                if lang == "ms-MY" and "syl" in tok:
                    if "".join(tok["syl"]) != tok["t"]:
                        errors.append(f"Page {pnum} MS suku kata mismatch: {tok}")

    for vid in vocab_ids:
        for lang in ("en-GB", "ms-MY", "zh-CN"):
            if counts[lang][vid] < 5:
                errors.append(f"Target word '{vid}' appears only {counts[lang][vid]} times in {lang} (min 5).")

    if errors:
        print("VALIDATION FAILED:")
        for err in errors:
            print(f"  - {err}")
        sys.exit(1)

    print(f"VALIDATION PASSED for {story_path}!")
    for vid in vocab_ids:
        print(
            f"  {vid:10s}: EN={counts['en-GB'][vid]:2d}  "
            f"MS={counts['ms-MY'][vid]:2d}  ZH={counts['zh-CN'][vid]:2d}"
        )


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/story.json")
    validate_story(target)
