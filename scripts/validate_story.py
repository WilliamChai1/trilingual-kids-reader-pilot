#!/usr/bin/env python3
"""
Automated Storyline, Pedagogy & Trilingual Language-Rules Validator for TigaTales™ Graded Readers.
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

    level_str = str(story.get("level", "")).lower()
    age_group = str(story.get("ageGroup", "")).strip()
    if age_group == "3-4" or "pre-reader" in level_str:
        band = {"pages": 10, "vocab": (8, 8), "en_words": (3, 5), "min_repeat": 2, "min_core_5x": 0}
    elif age_group == "7-9" or "level 2" in level_str:
        band = {"pages": 14, "vocab": (12, 14), "en_words": (10, 22), "min_repeat": 1, "min_core_5x": 0}
    elif age_group == "10-12" or "level 3" in level_str:
        band = {"pages": 16, "vocab": (14, 16), "en_words": (22, 40), "min_repeat": 1, "min_core_5x": 0}
    else:
        band = {"pages": 12, "vocab": (10, 12), "en_words": (4, 8), "min_repeat": 3, "min_core_5x": 5}

    if len(pages) != band["pages"]:
        errors.append(f"Expected {band['pages']} story pages for {story.get('level', 'Level 1')}, found {len(pages)}.")
    if not (band["vocab"][0] <= len(vocab) <= band["vocab"][1]):
        errors.append(
            f"Expected {band['vocab'][0]}–{band['vocab'][1]} target vocabulary words, found {len(vocab)}."
        )

    expected_creator = "Ph. William Chai Yee Sian"
    if story.get("creator") != expected_creator or story.get("author") != expected_creator:
        errors.append(f"Both 'creator' and 'author' must be set to '{expected_creator}'.")

    vocab_ids = [v["id"] for v in vocab]
    counts = {lang: Counter() for lang in ("en-GB", "ms-MY", "zh-CN")}

    # Strict educational language-rule checks (UK English, KSSR Bahasa Malaysia, Simplified Mandarin)
    us_spellings = re.compile(r"\b(color|colors|mom|mommy|favorite|cookie|cookies|neighborhood|math)\b", re.I)
    us_verb_drops = re.compile(r"\bgo (play|eat|see|get|find|sit|wash|help|buy|run)\b", re.I)
    us_play_ball = re.compile(r"\bplay ball\b", re.I)
    bm_calques = re.compile(r"\bmain dengan bola\b|\byang kita belajar\b|\bpergi main\b", re.I)
    id_words = re.compile(r"\b(kue|sepeda|mobil|kamar mandi|taman bermain|melihat|segitiga)\b", re.I)

    review_ms_title = story.get("reviewPage", {}).get("title", {}).get("ms-MY", "")
    if "yang kita belajar" in review_ms_title.lower():
        errors.append("BM review title must use 'Perkataan yang Kita Pelajari' (standard Tatabahasa Dewan).")

    # Verify cover titlePinyin parity
    cover_zh = story.get("cover", {}).get("title", {}).get("zh-CN", "")
    cover_py = story.get("cover", {}).get("titlePinyin", [])
    if cover_zh and cover_py:
        if "".join(item.get("char", "") for item in cover_py) != cover_zh:
            errors.append("Cover titlePinyin characters do not match cover.title['zh-CN'].")

    # Verify vocabulary msSyllables concatenation & professional Malaysian-curriculum dictionary
    hanzi_strokes_path = Path("data/hanzi-strokes.json")
    hanzi_strokes = None
    if hanzi_strokes_path.exists():
        try:
            hanzi_strokes = json.loads(hanzi_strokes_path.read_text(encoding="utf-8"))
        except Exception:
            hanzi_strokes = None

    for v in vocab:
        vid = v["id"]
        if "msSyllables" in v and "".join(v["msSyllables"]) != v["ms-MY"]:
            errors.append(f"Vocabulary '{vid}' msSyllables mismatch: {v['msSyllables']} != {v['ms-MY']!r}")

        dct = v.get("dictionary")
        if not isinstance(dct, dict):
            errors.append(f"Vocabulary '{vid}' is missing 'dictionary' metadata object (en-GB, ms-MY, zh-CN).")
            continue

        for req_lang in ("en-GB", "ms-MY", "zh-CN"):
            if not isinstance(dct.get(req_lang), dict):
                errors.append(f"Vocabulary '{vid}' dictionary missing '{req_lang}' entry.")

        en_d = dct.get("en-GB", {})
        if isinstance(en_d, dict):
            for field in ("pos", "ipa", "phonics", "definition", "example"):
                if not str(en_d.get(field, "")).strip():
                    errors.append(f"Vocabulary '{vid}' dictionary.en-GB missing '{field}'.")
            if not isinstance(en_d.get("syllables"), list) or not en_d.get("syllables"):
                errors.append(f"Vocabulary '{vid}' dictionary.en-GB.syllables must be a non-empty list.")
            for check_f in ("definition", "example", "grammarNote"):
                txt = str(en_d.get(check_f, ""))
                if us_spellings.search(txt):
                    errors.append(f"Vocabulary '{vid}' dictionary.en-GB.{check_f} contains US spelling: {txt}")
                if us_verb_drops.search(txt):
                    errors.append(f"Vocabulary '{vid}' dictionary.en-GB.{check_f} contains US verb drop: {txt}")

        ms_d = dct.get("ms-MY", {})
        if isinstance(ms_d, dict):
            for field in ("pos", "polaSukuKata", "kataDasar", "definition", "example"):
                if not str(ms_d.get(field, "")).strip():
                    errors.append(f"Vocabulary '{vid}' dictionary.ms-MY missing '{field}'.")
            sk = ms_d.get("sukuKata")
            if not isinstance(sk, list) or "".join(sk) != v["ms-MY"]:
                errors.append(f"Vocabulary '{vid}' dictionary.ms-MY.sukuKata mismatch: {sk} != {v['ms-MY']!r}")
            for check_f in ("definition", "example"):
                txt = str(ms_d.get(check_f, ""))
                if id_words.search(txt):
                    errors.append(f"Vocabulary '{vid}' dictionary.ms-MY.{check_f} contains Indonesian word: {txt}")

        zh_d = dct.get("zh-CN", {})
        if isinstance(zh_d, dict):
            for field in ("pos", "pinyin", "definition", "example"):
                if not str(zh_d.get(field, "")).strip():
                    errors.append(f"Vocabulary '{vid}' dictionary.zh-CN missing '{field}'.")
            if not isinstance(zh_d.get("collocations"), list) or not zh_d.get("collocations"):
                errors.append(f"Vocabulary '{vid}' dictionary.zh-CN.collocations must be a non-empty list.")
            chars = zh_d.get("characters")
            if not isinstance(chars, list) or "".join(str(c.get("char", "")) for c in chars) != v["zh-CN"]:
                errors.append(f"Vocabulary '{vid}' dictionary.zh-CN.characters do not match {v['zh-CN']!r}.")
            else:
                for cm in chars:
                    ch = cm.get("char", "")
                    sc = cm.get("strokeCount")
                    sn = cm.get("strokeNames")
                    for cf in ("radical", "structure"):
                        if not str(cm.get(cf, "")).strip():
                            errors.append(f"Vocabulary '{vid}' char '{ch}' missing '{cf}'.")
                    if not isinstance(sc, int) or sc <= 0:
                        errors.append(f"Vocabulary '{vid}' char '{ch}' invalid strokeCount: {sc}")
                    if not isinstance(sn, list) or len(sn) != sc:
                        errors.append(f"Vocabulary '{vid}' char '{ch}' len(strokeNames) != strokeCount ({sc}).")
                    if hanzi_strokes is not None:
                        if ch not in hanzi_strokes:
                            errors.append(f"Vocabulary '{vid}' char '{ch}' missing from data/hanzi-strokes.json.")
                        elif len(hanzi_strokes[ch].get("strokes", [])) != sc:
                            errors.append(
                                f"Vocabulary '{vid}' char '{ch}' strokeCount({sc}) != hanzi-strokes.json({len(hanzi_strokes[ch].get('strokes', []))})."
                            )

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
            errors.append(f"Page {pnum} EN contains semicolon (avoid in children's readers): {en}")
        if ", then " in en:
            errors.append(f"Page {pnum} EN contains comma splice (', then '): {en}")
        if us_spellings.search(en):
            errors.append(f"Page {pnum} EN contains US English spelling/vocabulary: {en}")
        if us_verb_drops.search(en):
            errors.append(f"Page {pnum} EN contains American 'go <verb>' (use 'go to <verb>'): {en}")
        if us_play_ball.search(en):
            errors.append(f"Page {pnum} EN contains American 'play ball' (use 'play with the ball'): {en}")

        en_words = en.rstrip(".!?").replace(",", "").split()
        min_w, max_w = band["en_words"]
        if not (min_w <= len(en_words) <= max_w):
            errors.append(f"Page {pnum} EN word count is {len(en_words)} (must be {min_w}–{max_w}): {en}")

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

        # Tone sandhi sanity check for 一起 (yì qǐ), 一个 (yí ge), 一颗 (yì kē)
        zh_tokens = p["tokens"]["zh-CN"]
        for i in range(len(zh_tokens) - 1):
            if zh_tokens[i]["t"] == "一" and zh_tokens[i + 1]["t"].startswith("起"):
                if zh_tokens[i]["py"] != ["yì"]:
                    errors.append(f"Page {pnum} ZH '一起' should use tone sandhi yì: {zh_tokens[i]}")
            if zh_tokens[i]["t"] == "一" and zh_tokens[i + 1]["t"].startswith("个"):
                if zh_tokens[i]["py"] != ["yí"]:
                    errors.append(f"Page {pnum} ZH '一个' should use tone sandhi yí: {zh_tokens[i]}")
            if zh_tokens[i]["t"] == "一" and zh_tokens[i + 1]["t"].startswith("颗"):
                if zh_tokens[i]["py"] != ["yì"]:
                    errors.append(f"Page {pnum} ZH '一颗' should use tone sandhi yì: {zh_tokens[i]}")

    # Sight-word presence check (story logic & grammar always outrank forced stuffing!)
    high_freq_count = 0
    for vid in vocab_ids:
        for lang in ("en-GB", "ms-MY", "zh-CN"):
            if counts[lang][vid] < 1:
                errors.append(f"Target vocabulary word '{vid}' never appears in {lang}!")
        if min(counts["en-GB"][vid], counts["ms-MY"][vid], counts["zh-CN"][vid]) >= 5:
            high_freq_count += 1
        elif min(counts["en-GB"][vid], counts["ms-MY"][vid], counts["zh-CN"][vid]) < band["min_repeat"]:
            warnings.append(
                f"Vocabulary word '{vid}' appears fewer than {band['min_repeat']} times in at least one language."
            )

    if band["min_core_5x"] and high_freq_count < band["min_core_5x"]:
        errors.append(
            f"Expected at least {band['min_core_5x']} core sight words repeating >=5 times naturally across all 3 languages (got {high_freq_count})."
        )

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
