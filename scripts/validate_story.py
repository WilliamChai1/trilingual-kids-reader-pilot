#!/usr/bin/env python3
"""
Automated Storyline, Pedagogy & Trilingual Language-Rules Validator for Little Sprout Graded Readers.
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
    warnings = []

    if len(pages) != 12:
        errors.append(f"Expected 12 story pages, found {len(pages)}.")
    if not (10 <= len(vocab) <= 12):
        errors.append(f"Expected 10–12 target vocabulary words, found {len(vocab)}.")

    vocab_ids = [v["id"] for v in vocab]
    counts = {lang: Counter() for lang in ("en-GB", "ms-MY", "zh-CN")}

    # Strict educational language-rule checks (UK English, KSSR Bahasa Malaysia, Simplified Mandarin)
    us_spellings = re.compile(r"\b(color|mom|mommy|favorite|cookie|cookies|neighborhood)\b", re.I)
    us_verb_drops = re.compile(r"\bgo (play|eat|see|get|find|sit|wash|help|buy|run)\b", re.I)
    us_play_ball = re.compile(r"\bplay ball\b", re.I)
    bm_calques = re.compile(r"\bmain dengan bola\b|\byang kita belajar\b|\bpergi main\b", re.I)
    id_words = re.compile(r"\b(kue|sepeda|mobil|kamar mandi|taman bermain|melihat)\b", re.I)

    review_ms_title = story.get("reviewPage", {}).get("title", {}).get("ms-MY", "")
    if "yang kita belajar" in review_ms_title.lower():
        errors.append("BM review title must use 'Perkataan yang Kita Pelajari' (standard Tatabahasa Dewan).")

    for idx, p in enumerate(pages, start=1):
        pnum = p["page"]
        if pnum != idx:
            errors.append(f"Page numbering out of order at index {idx}: got page={pnum}")

        en = p["text"]["en-GB"]
        ms = p["text"]["ms-MY"]
        zh = p["text"]["zh-CN"]
        scene = p.get("scene", "").strip()

        if len(scene) < 20:
            errors.append(f"Page {pnum} is missing a clear scene description for picture-to-text alignment QA.")

        # 1. UK British English rules
        if ";" in en:
            errors.append(f"Page {pnum} EN contains semicolon (avoid in ages 4–6 readers): {en}")
        if ", then " in en:
            errors.append(f"Page {pnum} EN contains comma splice (', then '): {en}")
        if us_spellings.search(en):
            errors.append(f"Page {pnum} EN contains US English spelling/vocabulary: {en}")
        if us_verb_drops.search(en):
            errors.append(f"Page {pnum} EN contains American 'go <verb>' (use 'go to <verb>'): {en}")
        if us_play_ball.search(en):
            errors.append(f"Page {pnum} EN contains American 'play ball' (use 'play with the ball'): {en}")

        en_words = en.rstrip(".!?").replace(",", "").split()
        if not (4 <= len(en_words) <= 8):
            errors.append(f"Page {pnum} EN word count is {len(en_words)} (must be 4–8): {en}")

        # 2. Bahasa Malaysia (KSSR / Tatabahasa Dewan) rules
        if ";" in ms:
            errors.append(f"Page {pnum} MS contains semicolon: {ms}")
        if bm_calques.search(ms):
            errors.append(f"Page {pnum} MS contains colloquial/calque phrasing: {ms}")
        if id_words.search(ms):
            errors.append(f"Page {pnum} MS contains Indonesian vocabulary: {ms}")

        # 3. Simplified Mandarin rules
        if "带来饼干" in zh and "带来了饼干" not in zh:
            errors.append(f"Page {pnum} ZH missing aspect particle '了': {zh}")
        if "喜欢" in zh and "然后" in zh:
            errors.append(f"Page {pnum} ZH uses illogical '喜欢...然后...': {zh}")
        if "开心的" in zh:
            errors.append(f"Page {pnum} ZH uses attributive '的' instead of adverbial '地' before verb: {zh}")

        # 4. Token, Suku Kata & Pinyin alignment + tone sandhi checks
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

        # Tone sandhi sanity check for 一起 (yì qǐ) and 一个 (yí ge)
        zh_tokens = p["tokens"]["zh-CN"]
        for i in range(len(zh_tokens) - 1):
            if zh_tokens[i]["t"] == "一" and zh_tokens[i + 1]["t"].startswith("起"):
                if zh_tokens[i]["py"] != ["yì"]:
                    errors.append(f"Page {pnum} ZH '一起' should use tone sandhi yì: {zh_tokens[i]}")
            if zh_tokens[i]["t"] == "一" and zh_tokens[i + 1]["t"].startswith("个"):
                if zh_tokens[i]["py"] != ["yí"]:
                    errors.append(f"Page {pnum} ZH '一个' should use tone sandhi yí: {zh_tokens[i]}")

    # Sight-word presence check (story logic & grammar always outrank forced stuffing!)
    high_freq_count = 0
    for vid in vocab_ids:
        for lang in ("en-GB", "ms-MY", "zh-CN"):
            if counts[lang][vid] < 1:
                errors.append(f"Target vocabulary word '{vid}' never appears in {lang}!")
        if min(counts["en-GB"][vid], counts["ms-MY"][vid], counts["zh-CN"][vid]) >= 5:
            high_freq_count += 1
        elif min(counts["en-GB"][vid], counts["ms-MY"][vid], counts["zh-CN"][vid]) < 3:
            warnings.append(f"Vocabulary word '{vid}' appears fewer than 3 times in at least one language.")

    if high_freq_count < 5:
        errors.append(f"Expected at least 5 core sight words repeating >=5 times naturally across all 3 languages (got {high_freq_count}).")

    if errors:
        print("VALIDATION FAILED:")
        for err in errors:
            print(f"  [ERROR] {err}")
        sys.exit(1)

    print(f"VALIDATION PASSED for {story_path}!")
    for vid in vocab_ids:
        print(
            f"  {vid:10s}: EN={counts['en-GB'][vid]:2d}  "
            f"MS={counts['ms-MY'][vid]:2d}  ZH={counts['zh-CN'][vid]:2d}"
        )
    if warnings:
        print("Notes:")
        for w in warnings:
            print(f"  [NOTE] {w}")


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/story.json")
    validate_story(target)
