#!/usr/bin/env python3
"""
TigaTales™ Printable A4 Writing Practice Workbook PDF Generator
===============================================================
Generates crisp, print-ready A4 PDF writing workbooks (RM 0 runtime cost) for
every vocabulary word in UK English (`en-GB`), Bahasa Malaysia (`ms-MY`), and
Simplified Mandarin (`zh-CN`), with EXACTLY 25 writing repetitions per word:
  - 10 Tracing slots (#1–#10)
  - 15 Non-Tracing / Independent slots (#11–#25)

Features:
  - UK English: British RP IPA, Phonics, Part of Speech, Definition, Example, Grammar Note + 4-line primary guides
  - Bahasa Malaysia: KSSR/Kamus Dewan Suku Kata (colour-coded), Pola Suku Kata, Kata Dasar, Penjodoh Bilangan, Takrifan + 4-line guides
  - Simplified Mandarin: Pinyin, 词性, 释义, 例句, 常用组词, 部首/总笔画/结构, progressive vector 笔顺示范 & 笔顺名称 + authentic 米字格 vector grids

Outputs per book under `assets/books/<bookId>/workbooks/`:
  - en-GB/word_<id>.pdf        (1 A4 page each)
  - ms-MY/word_<id>.pdf        (1 A4 page each)
  - zh-CN/word_<id>.pdf        (1 A4 page each)
  - workbook-en-GB.pdf         (Cover + N EN pages)
  - workbook-ms-MY.pdf         (Cover + N BM pages)
  - workbook-zh-CN.pdf         (Cover + N ZH pages)
  - workbook-trilingual.pdf    (Cover + 3N trilingual pages)

Usage:
    python3 scripts/generate_workbooks.py --book ALL
    python3 scripts/generate_workbooks.py --book book-01-park-with-mummy
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

CREATOR_NAME = "Ph. William Chai Yee Sian"
BRAND_COLOR = "#1D6F5A"
CORAL_COLOR = "#C84B31"
STROKE_RED = "#D6453A"
INK_DARK = "#23201E"


def esc(text: Any) -> str:
    return html.escape(str(text or ""))


def render_sukukata_html(syllables: list[str]) -> str:
    parts = []
    idx = 0
    for syl in syllables:
        if not syl:
            continue
        if syl.strip() == "":
            parts.append('<span class="sk-space"> </span>')
            continue
        m = re.match(r"^(\s*)(.*?)(\s*)$", syl)
        lead, core, trail = m.group(1), m.group(2), m.group(3)
        if lead:
            parts.append('<span class="sk-space"> </span>')
        if core:
            cls = "sk-a" if idx % 2 == 0 else "sk-b"
            parts.append(f'<span class="{cls}">{esc(core)}</span>')
            idx += 1
        if trail:
            parts.append('<span class="sk-space"> </span>')
    return "".join(parts)


def svg_logo_inline(size: int = 24) -> str:
    return f"""<svg width="{size}" height="{size}" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="120" height="120" rx="28" fill="#1D6F5A"/>
      <path d="M24 38c14-8 28-6 40 2 12-8 26-10 40-2v54c-14-8-28-6-40 2-12-8-26-10-40-2V38z" fill="#FFFDF8"/>
      <path d="M64 40v54" stroke="#E2E8F0" stroke-width="4"/>
      <path d="M36 52l20 4M36 66l20 4M72 56l20-4M72 70l20-4" stroke="#C84B31" stroke-width="5" stroke-linecap="round"/>
      <circle cx="64" cy="30" r="8" fill="#F4C542"/>
    </svg>"""


def hanzi_paths_svg(
    strokes: list[str],
    up_to_step: int,
    highlight_last: bool = False,
    trace_mode: bool = False,
    size_px: str = "100%",
) -> str:
    """Render MakeMeAHanzi vector strokes upright inside a 1024x1024 viewBox."""
    paths = []
    if trace_mode:
        for d in strokes:
            paths.append(f'<path d="{d}" fill="#C7CFD8"/>')
    else:
        total = min(up_to_step, len(strokes))
        for i in range(total):
            if highlight_last and i == total - 1:
                fill = STROKE_RED
            else:
                fill = INK_DARK
            paths.append(f'<path d="{strokes[i]}" fill="{fill}"/>')
    return (
        f'<svg viewBox="0 0 1024 1024" width="{size_px}" height="{size_px}" '
        f'xmlns="http://www.w3.org/2000/svg" style="display:block;">'
        f'<g transform="translate(0, 900) scale(1, -1)">{"".join(paths)}</g>'
        f"</svg>"
    )


def mizige_box_svg(
    strokes: list[str] | None,
    mode: str = "blank",
    up_to_step: int = 0,
    highlight_last: bool = False,
    box_class: str = "mizi-svg",
) -> str:
    """
    Authentic Malaysian SJK(C) 米字格 SVG grid.
    mode: 'blank' | 'trace' | 'demo' | 'step'
    """
    grid = (
        '<rect x="12" y="12" width="1000" height="1000" fill="#FFFFFF" stroke="#C97B7B" stroke-width="24"/>'
        '<line x1="512" y1="12" x2="512" y2="1012" stroke="#E5B0B0" stroke-width="10" stroke-dasharray="28,22"/>'
        '<line x1="12" y1="512" x2="1012" y2="512" stroke="#E5B0B0" stroke-width="10" stroke-dasharray="28,22"/>'
        '<line x1="12" y1="12" x2="1012" y2="1012" stroke="#ECC6C6" stroke-width="8" stroke-dasharray="22,22"/>'
        '<line x1="1012" y1="12" x2="12" y2="1012" stroke="#ECC6C6" stroke-width="8" stroke-dasharray="22,22"/>'
    )
    glyph = ""
    if strokes and mode != "blank":
        paths = []
        if mode == "trace":
            for d in strokes:
                paths.append(f'<path d="{d}" fill="#C8D0D8"/>')
        elif mode == "demo":
            for d in strokes:
                paths.append(f'<path d="{d}" fill="{INK_DARK}"/>')
        elif mode == "step":
            total = min(up_to_step, len(strokes))
            for i in range(total):
                fill = STROKE_RED if (highlight_last and i == total - 1) else INK_DARK
                paths.append(f'<path d="{strokes[i]}" fill="{fill}"/>')
        glyph = f'<g transform="translate(0, 900) scale(1, -1)">{"".join(paths)}</g>'
    return (
        f'<svg class="{box_class}" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">'
        f"{grid}{glyph}</svg>"
    )


def four_line_slot_html(num: int, word_text: str, trace: bool, font_pt: float, slot_height_mm: float) -> str:
    """Authentic 4-line primary handwriting guide slot with numbered badge."""
    # Guide positions (percentages inside guide area): top=16%, midline=42%, baseline=74%, descender=94%
    word_html = ""
    if trace:
        word_html = (
            f'<div class="fl-word" style="font-size:{font_pt}pt;">'
            f'<span class="fl-start-dot"></span>{esc(word_text)}'
            f"</div>"
        )
    return (
        f'<div class="fl-slot" style="height:{slot_height_mm}mm;">'
        f'<span class="slot-num">{num}</span>'
        f'<div class="fl-line fl-top"></div>'
        f'<div class="fl-line fl-mid"></div>'
        f'<div class="fl-line fl-base"></div>'
        f'<div class="fl-line fl-desc"></div>'
        f"{word_html}"
        f"</div>"
    )


BASE_CSS = """
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #FFFFFF;
  color: #23201E;
  font-family: "Noto Sans CJK SC", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "DejaVu Sans", "Liberation Sans", sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.sheet {
  width: 210mm;
  height: 297mm;
  padding: 9mm 10.5mm 8mm;
  position: relative;
  overflow: hidden;
  page-break-after: always;
  display: flex;
  flex-direction: column;
  background: #FFFFFF;
}
.sheet:last-child { page-break-after: auto; }

/* Header */
.wb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1.5pt solid #1D6F5A;
  padding-bottom: 2.5mm;
  margin-bottom: 3.5mm;
}
.wb-brand { display: flex; align-items: center; gap: 2.5mm; }
.wb-brand-text strong { display: block; font-size: 11pt; color: #1D6F5A; line-height: 1.1; }
.wb-brand-text strong .coral { color: #C84B31; }
.wb-brand-text span { font-size: 6.7pt; color: #64748B; white-space: nowrap; }
.wb-student {
  display: flex;
  align-items: flex-end;
  gap: 4mm;
  font-size: 7.5pt;
  color: #334155;
  flex-shrink: 0;
}
.wb-field { display: flex; align-items: flex-end; gap: 1.2mm; }
.wb-blank {
  display: inline-block;
  border-bottom: 0.9pt solid #64748B;
  height: 3.8mm;
}

/* Dictionary Card */
.dict-box {
  border: 1.1pt solid #DCE4DE;
  border-radius: 3mm;
  background: #FBF9F4;
  padding: 3.2mm 4mm;
  margin-bottom: 3.5mm;
}
.dict-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 3mm;
  margin-bottom: 1.6mm;
}
.dict-word { font-size: 20pt; font-weight: 800; line-height: 1.15; color: #1E293B; }
.dict-word .sk-a { color: #C84B31; }
.dict-word .sk-b { color: #1D6F5A; }
.dict-word .sk-space { display: inline-block; width: 4px; }
.dict-ipa { font-size: 10pt; font-weight: 600; color: #475569; margin-left: 2mm; }
.pos-pill {
  font-size: 7.3pt;
  font-weight: 700;
  color: #1D6F5A;
  background: #E6F4EC;
  border: 0.7pt solid #BBDDCB;
  border-radius: 99px;
  padding: 0.8mm 2.8mm;
  white-space: nowrap;
}
.dict-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5mm 3mm;
  margin-bottom: 1.6mm;
  font-size: 7.8pt;
}
.meta-chip {
  background: #FFFFFF;
  border: 0.7pt solid #E2DDD2;
  border-radius: 1.6mm;
  padding: 0.6mm 2mm;
  color: #334155;
}
.meta-chip b { color: #1D6F5A; font-weight: 700; }
.dict-line {
  font-size: 8.5pt;
  line-height: 1.42;
  color: #23201E;
  margin: 0.7mm 0;
}
.dict-line b { color: #1E293B; }
.dict-cross {
  margin-top: 1.6mm;
  padding-top: 1.4mm;
  border-top: 0.6pt dashed #D6CFC2;
  font-size: 7.6pt;
  color: #475569;
}

/* Section Labels */
.sec-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1D6F5A;
  color: #FFFFFF;
  border-radius: 1.8mm;
  padding: 1.3mm 3mm;
  font-size: 8.2pt;
  font-weight: 700;
  margin-bottom: 2.5mm;
}
.sec-bar.trace-bar { background: #C84B31; }
.sec-bar.stroke-bar { background: #2D4F6C; }
.sec-bar span.sec-sub { font-size: 7pt; font-weight: 400; opacity: 0.92; }

/* 4-Line Primary Handwriting Guides */
.fl-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2.5mm 4mm; margin-bottom: 4mm; }
.fl-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2.5mm 3mm; margin-bottom: 3mm; }
.fl-grid-phrase { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2.1mm 4mm; margin-bottom: 2.5mm; }
.fl-slot {
  position: relative;
  border: 0.65pt solid #E5E7EB;
  border-radius: 1.5mm;
  background: #FFFFFF;
  overflow: hidden;
}
.slot-num {
  position: absolute;
  top: 0.7mm;
  left: 1.2mm;
  font-size: 6.2pt;
  font-weight: 700;
  color: #94A3B8;
  z-index: 3;
}
.fl-line { position: absolute; left: 1.2mm; right: 1.2mm; height: 0; }
.fl-top  { top: 19%; border-top: 0.65pt solid #CBD5E1; }
.fl-mid  { top: 44%; border-top: 0.65pt dashed #94A3B8; }
.fl-base { top: 73%; border-top: 0.9pt solid #E07A5F; }
.fl-desc { top: 92%; border-top: 0.65pt solid #CBD5E1; }
.fl-word {
  position: absolute;
  left: 0;
  right: 0;
  top: 73%;
  transform: translateY(-76%);
  text-align: center;
  font-weight: 600;
  color: #B4BEC8;
  letter-spacing: 0.03em;
  white-space: nowrap;
  z-index: 2;
  padding: 0 3mm;
}
.fl-start-dot {
  display: inline-block;
  width: 1.6mm;
  height: 1.6mm;
  border-radius: 50%;
  background: #1D6F5A;
  margin-right: 1mm;
  vertical-align: middle;
  opacity: 0.55;
}
.done-badge-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1pt dashed #1D6F5A;
  border-radius: 1.5mm;
  background: #F0FAF4;
  color: #1D6F5A;
  font-size: 8.5pt;
  font-weight: 800;
  gap: 2mm;
}

/* Chinese Stroke-Order Strip */
.stroke-panel {
  border: 0.9pt solid #D4DEE7;
  border-radius: 2.5mm;
  background: #F8FAFC;
  padding: 2.2mm 3mm;
  margin-bottom: 3mm;
}
.stroke-char-row {
  display: flex;
  align-items: flex-start;
  gap: 2.5mm;
  padding: 1.3mm 0;
  border-bottom: 0.5pt dashed #CBD5E1;
}
.stroke-char-row:last-child { border-bottom: none; padding-bottom: 0; }
.stroke-char-info {
  width: 24mm;
  flex: 0 0 24mm;
  font-size: 6.7pt;
  line-height: 1.3;
  color: #334155;
}
.stroke-char-head {
  display: flex;
  align-items: center;
  gap: 1.5mm;
  margin-bottom: 0.6mm;
}
.stroke-char-head .big {
  font-size: 15pt;
  font-weight: 800;
  color: #1E293B;
  line-height: 1;
}
.stroke-char-head .py {
  font-size: 7.5pt;
  color: #C84B31;
  font-weight: 700;
}
.stroke-seq-wrap { flex: 1; min-width: 0; }
.stroke-thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 1.1mm;
  margin-bottom: 0.8mm;
}
.stroke-thumb {
  border: 0.5pt solid #CBD5E1;
  background: #FFFFFF;
  border-radius: 0.8mm;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.stroke-thumb .st-idx {
  position: absolute;
  top: 0.2mm;
  left: 0.4mm;
  font-size: 4.5pt;
  color: #64748B;
  line-height: 1;
}
.stroke-names {
  font-size: 6.3pt;
  color: #475569;
  line-height: 1.25;
}
.stroke-names b { color: #D6453A; }

.stroke-panel-compact {
  padding: 1.4mm 2.5mm;
  margin-bottom: 2.0mm;
}
.stroke-panel-compact .stroke-char-row {
  padding: 0.7mm 0;
}
.stroke-panel-compact .stroke-char-info {
  width: 22mm;
  flex: 0 0 22mm;
  font-size: 6.0pt;
  line-height: 1.2;
}
.stroke-panel-compact .stroke-char-head .big {
  font-size: 12.5pt;
}
.stroke-panel-compact .stroke-thumbs {
  gap: 0.8mm;
  margin-bottom: 0.45mm;
}
.stroke-panel-compact .stroke-names {
  font-size: 5.7pt;
  line-height: 1.15;
}

/* Chinese 米字格 Practice Grids */
.zh-grid-1 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3mm 4mm; margin-bottom: 3.5mm; }
.zh-grid-2 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.2mm 2.2mm; margin-bottom: 3mm; }
.zh-grid-3 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.9mm 2.2mm; margin-bottom: 2.2mm; }
.zh-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.4mm 1.8mm; margin-bottom: 1.8mm; }
.zh-unit {
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  padding-top: 2mm;
}
.zh-unit-num {
  position: absolute;
  top: -0.2mm;
  left: 0.5mm;
  font-size: 5.8pt;
  font-weight: 700;
  color: #94A3B8;
}
.zh-py-row {
  display: flex;
  justify-content: center;
  gap: 0.6mm;
  width: 100%;
  margin-bottom: 0.5mm;
}
.zh-py-cell {
  font-size: 6.5pt;
  color: #64748B;
  text-align: center;
  line-height: 1.1;
  min-height: 2.4mm;
}
.zh-box-row {
  display: flex;
  justify-content: center;
  gap: 0.6mm;
}
.mizi-svg { display: block; }
.zh-reward-span {
  grid-column: span 3;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1pt dashed #1D6F5A;
  border-radius: 2mm;
  background: #F0FAF4;
  color: #1D6F5A;
  font-size: 9pt;
  font-weight: 800;
}

/* Footer */
.wb-footer {
  margin-top: auto;
  padding-top: 2mm;
  border-top: 0.7pt solid #E2DDD2;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 6.6pt;
  color: #64748B;
}

/* Workbook Cover Page */
.cover-sheet {
  justify-content: space-between;
  background: linear-gradient(180deg, #FBF7F0 0%, #FFFFFF 48%, #EEF7F2 100%);
  border: 2pt solid #1D6F5A;
  padding: 16mm 14mm;
}
.cov-top { display: flex; align-items: center; gap: 4mm; }
.cov-top h2 { margin: 0; font-size: 20pt; color: #1D6F5A; }
.cov-top h2 .coral { color: #C84B31; }
.cov-top p { margin: 0.8mm 0 0; font-size: 9.5pt; color: #64748B; }
.cov-hero {
  text-align: center;
  padding: 12mm 8mm;
  border-radius: 5mm;
  background: #FFFFFF;
  border: 1.5pt solid #DCE4DE;
  box-shadow: 0 2mm 6mm rgba(29, 111, 90, 0.08);
}
.cov-pill {
  display: inline-block;
  padding: 1.5mm 4.5mm;
  border-radius: 99px;
  background: #FFF3D6;
  color: #9A5B00;
  font-size: 9.5pt;
  font-weight: 800;
  margin-bottom: 4mm;
}
.cov-title { margin: 0 0 3mm; font-size: 24pt; color: #1E293B; line-height: 1.25; }
.cov-sub { margin: 0 0 5mm; font-size: 12pt; color: #1D6F5A; font-weight: 700; }
.cov-features {
  display: flex;
  justify-content: center;
  gap: 3mm;
  flex-wrap: wrap;
  margin-top: 5mm;
}
.cov-feat {
  font-size: 8.6pt;
  font-weight: 700;
  color: #334155;
  background: #F4F7F5;
  border: 0.8pt solid #D4E1D9;
  border-radius: 2mm;
  padding: 1.5mm 3mm;
}
.cov-wordlist {
  margin-top: 6mm;
  text-align: left;
  background: #FBF9F4;
  border: 1pt solid #E6DEC9;
  border-radius: 3mm;
  padding: 4mm 5mm;
}
.cov-wordlist h3 { margin: 0 0 2.5mm; font-size: 10pt; color: #1D6F5A; }
.cov-chips { display: flex; flex-wrap: wrap; gap: 2mm; }
.cov-word-chip {
  background: #FFFFFF;
  border: 0.7pt solid #D9D2C4;
  border-radius: 1.5mm;
  padding: 1mm 2.6mm;
  font-size: 8.5pt;
  font-weight: 600;
}
.cov-student-card {
  border: 1.2pt solid #1D6F5A;
  border-radius: 3.5mm;
  padding: 6mm 8mm;
  background: #FFFFFF;
  font-size: 10.5pt;
}
.cov-student-row {
  display: flex;
  align-items: baseline;
  margin: 3.2mm 0;
  gap: 3mm;
}
.cov-student-row strong { min-width: 42mm; color: #1D6F5A; }
.cov-student-line { flex: 1; border-bottom: 1pt solid #64748B; height: 5mm; }
.cov-foot { text-align: center; font-size: 8.5pt; color: #64748B; }
"""


def build_header_html(book_title: str, level_str: str, lang_mode: str) -> str:
    if lang_mode == "ms-MY":
        name_lbl, date_lbl = "Nama", "Tarikh"
    elif lang_mode == "zh-CN":
        name_lbl, date_lbl = "姓名", "日期"
    else:
        name_lbl, date_lbl = "Name", "Date"
    return f"""
    <div class="wb-header">
      <div class="wb-brand">
        {svg_logo_inline(24)}
        <div class="wb-brand-text">
          <strong>Tiga<span class="coral">Tales</span>™ Writing Workbook</strong>
          <span>{esc(book_title)} • {esc(level_str)}</span>
        </div>
      </div>
      <div class="wb-student">
        <div class="wb-field"><span>{name_lbl}:</span><span class="wb-blank" style="width:42mm;"></span></div>
        <div class="wb-field"><span>{date_lbl}:</span><span class="wb-blank" style="width:22mm;"></span></div>
      </div>
    </div>
    """


def build_footer_html(page_label: str) -> str:
    return f"""
    <div class="wb-footer">
      <span>TigaTales™ Trilingual Workbook • Created by {CREATOR_NAME} • 25× Practice (10 Tracing + 15 Independent)</span>
      <strong>{esc(page_label)}</strong>
    </div>
    """


def build_en_sheet(story: dict, vocab: dict, page_label: str) -> str:
    d = vocab["dictionary"]["en-GB"]
    word_text = vocab["en-GB"]
    syl_disp = " · ".join(d["syllables"])
    is_long = len(word_text) > 10
    font_pt = 16.5 if len(word_text) <= 8 else (14.5 if len(word_text) <= 12 else 11.8)
    trace_h = 16.0 if not is_long else 12.2
    blank_h = 16.0 if not is_long else 11.2
    dict_style = ' style="padding:2.2mm 3.4mm;margin-bottom:2.2mm;"' if is_long else ""
    grid_style = ' style="gap:1.7mm 4mm;margin-bottom:2.0mm;"' if is_long else ""

    trace_slots = "".join(four_line_slot_html(i, word_text, True, font_pt, trace_h) for i in range(1, 11))
    blank_slots = "".join(four_line_slot_html(i, word_text, False, font_pt, blank_h) for i in range(11, 26))
    if is_long:
        blank_slots += f'<div class="done-badge-slot" style="height:{blank_h}mm;">★ 25 / 25 Completed!</div>'
        blank_grid_cls = "fl-grid-phrase"
    else:
        blank_grid_cls = "fl-grid-3"

    grammar_html = f'<div class="dict-line"><b>Grammar Note:</b> {esc(d.get("grammarNote", ""))}</div>' if d.get("grammarNote") else ""

    return f"""
    <section class="sheet">
      {build_header_html(story["cover"]["title"]["en-GB"], f'{story.get("level","")} • Ages {story.get("ageRange","")}', "en-GB")}
      <div class="dict-box"{dict_style}>
        <div class="dict-top">
          <div>
            <span class="dict-word">{esc(syl_disp)}</span>
            <span class="dict-ipa">{esc(d["ipa"])}</span>
          </div>
          <span class="pos-pill">{esc(d["pos"])}</span>
        </div>
        <div class="dict-meta-row">
          <span class="meta-chip"><b>Phonics:</b> {esc(d["phonics"])}</span>
          <span class="meta-chip"><b>Syllables:</b> {len(d["syllables"])}</span>
        </div>
        <div class="dict-line"><b>Definition:</b> {esc(d["definition"])}</div>
        <div class="dict-line"><b>Example:</b> {esc(d["example"])}</div>
        {grammar_html}
        <div class="dict-cross">
          <b>Bahasa Malaysia:</b> {esc(vocab["ms-MY"])} &nbsp;•&nbsp;
          <b>中文:</b> {esc(vocab["zh-CN"])} ({esc(vocab["zhPinyin"])})
        </div>
      </div>

      <div class="sec-bar trace-bar">
        <span>Part 1 — Trace the Word (10 Times)</span>
        <span class="sec-sub">Start at the green dot and rest each letter on the coral line</span>
      </div>
      <div class="fl-grid-2"{grid_style}>{trace_slots}</div>

      <div class="sec-bar">
        <span>Part 2 — Write Independently (15 Times)</span>
        <span class="sec-sub">Write neatly without tracing (#11–#25)</span>
      </div>
      <div class="{blank_grid_cls}"{grid_style}>{blank_slots}</div>

      {build_footer_html(page_label)}
    </section>
    """


def build_ms_sheet(story: dict, vocab: dict, page_label: str) -> str:
    d = vocab["dictionary"]["ms-MY"]
    word_text = vocab["ms-MY"]
    is_long = len(word_text) > 10
    font_pt = 16.5 if len(word_text) <= 8 else (13.8 if len(word_text) <= 12 else (11.2 if len(word_text) <= 14 else 10.2))
    trace_h = 15.8 if not is_long else 12.6
    blank_h = 15.8 if not is_long else 11.4
    dict_style = ' style="padding:2.2mm 3.4mm;margin-bottom:2.2mm;"' if is_long else ""
    grid_style = ' style="gap:1.7mm 4mm;margin-bottom:2.0mm;"' if is_long else ""

    trace_slots = "".join(four_line_slot_html(i, word_text, True, font_pt, trace_h) for i in range(1, 11))
    blank_slots = "".join(four_line_slot_html(i, word_text, False, font_pt, blank_h) for i in range(11, 26))
    if is_long:
        blank_slots += f'<div class="done-badge-slot" style="height:{blank_h}mm;">★ 25 / 25 Selesai!</div>'
        blank_grid_cls = "fl-grid-phrase"
    else:
        blank_grid_cls = "fl-grid-3"

    penjodoh_chip = (
        f'<span class="meta-chip"><b>Penjodoh Bilangan:</b> {esc(d["penjodohBilangan"])}</span>'
        if d.get("penjodohBilangan")
        else ""
    )

    return f"""
    <section class="sheet">
      {build_header_html(story["cover"]["title"]["ms-MY"], f'{story.get("level","")} • Umur {story.get("ageRange","")}', "ms-MY")}
      <div class="dict-box"{dict_style}>
        <div class="dict-top">
          <div>
            <span class="dict-word">{render_sukukata_html(d["sukuKata"])}</span>
          </div>
          <span class="pos-pill">{esc(d["pos"])}</span>
        </div>
        <div class="dict-meta-row">
          <span class="meta-chip"><b>Pola Suku Kata:</b> {esc(d["polaSukuKata"])}</span>
          <span class="meta-chip"><b>Kata Dasar:</b> {esc(d["kataDasar"])}</span>
          {penjodoh_chip}
        </div>
        <div class="dict-line"><b>Takrifan (KSSR):</b> {esc(d["definition"])}</div>
        <div class="dict-line"><b>Ayat Contoh:</b> {esc(d["example"])}</div>
        <div class="dict-cross">
          <b>UK English:</b> {esc(vocab["en-GB"])} &nbsp;•&nbsp;
          <b>中文:</b> {esc(vocab["zh-CN"])} ({esc(vocab["zhPinyin"])})
        </div>
      </div>

      <div class="sec-bar trace-bar">
        <span>Bahagian 1 — Latihan Surih / Menekap (10 Kali)</span>
        <span class="sec-sub">Mula dari titik hijau dan ikut garisan asas</span>
      </div>
      <div class="fl-grid-2"{grid_style}>{trace_slots}</div>

      <div class="sec-bar">
        <span>Bahagian 2 — Latihan Menulis Sendiri (15 Kali)</span>
        <span class="sec-sub">Tulis dengan kemas tanpa garisan surih (#11–#25)</span>
      </div>
      <div class="{blank_grid_cls}"{grid_style}>{blank_slots}</div>

      {build_footer_html(page_label)}
    </section>
    """


def build_zh_sheet(story: dict, vocab: dict, strokes_db: dict, page_label: str) -> str:
    d = vocab["dictionary"]["zh-CN"]
    chars_list = d["characters"]
    word_len = len(chars_list)
    collocations_str = "、".join(d.get("collocations", []))

    # Unique characters for progressive stroke-order demonstration (preserving order)
    unique_chars: list[dict] = []
    seen_counts: dict[str, int] = {}
    for cm in chars_list:
        ch = cm["char"]
        seen_counts[ch] = seen_counts.get(ch, 0) + 1
        if seen_counts[ch] == 1:
            unique_chars.append(cm)

    # Adaptive thumbnail sizing so even 14-17-stroke characters & 4-char words fit cleanly on 1 A4 page
    is_four_plus = len(unique_chars) >= 4 or word_len >= 4
    max_st = max((len(strokes_db[c["char"]]["strokes"]) for c in unique_chars), default=0)
    if is_four_plus:
        thumb_mm = 7.4
    elif max_st >= 17:
        thumb_mm = 7.7
    elif max_st >= 14:
        thumb_mm = 8.4
    elif len(unique_chars) == 1:
        thumb_mm = 11.2
    elif len(unique_chars) == 2:
        thumb_mm = 10.2
    else:
        thumb_mm = 9.4

    stroke_rows = []
    for cm in unique_chars:
        ch = cm["char"]
        sd = strokes_db[ch]["strokes"]
        rep_badge = f' <span style="color:#1D6F5A;font-size:6.5pt;">×{seen_counts[ch]}</span>' if seen_counts[ch] > 1 else ""
        thumbs = []
        for s_idx in range(1, len(sd) + 1):
            svg = hanzi_paths_svg(sd, s_idx, highlight_last=True, size_px="100%")
            thumbs.append(
                f'<div class="stroke-thumb" style="width:{thumb_mm}mm;height:{thumb_mm}mm;">'
                f'<span class="st-idx">{s_idx}</span>{svg}</div>'
            )
        names_html = " ".join(
            f'<span><b>{i}.</b>{esc(nm)}</span>' for i, nm in enumerate(cm["strokeNames"], start=1)
        )
        stroke_rows.append(
            f"""
            <div class="stroke-char-row">
              <div class="stroke-char-info">
                <div class="stroke-char-head">
                  <span class="big">{esc(ch)}</span>{rep_badge}
                  <span class="py">{esc(cm["pinyin"])}</span>
                </div>
                <div>部首: <b>{esc(cm["radical"])}</b> • <b>{cm["strokeCount"]}</b>画</div>
                <div>{esc(cm["structure"])}</div>
              </div>
              <div class="stroke-seq-wrap">
                <div class="stroke-thumbs">{"".join(thumbs)}</div>
                <div class="stroke-names">笔顺：{names_html}</div>
              </div>
            </div>
            """
        )

    # Brief per-character chip summary inside dictionary card
    char_summary = " &nbsp;•&nbsp; ".join(
        f'<b>{esc(cm["char"])}</b>（部首：{esc(cm["radical"])}，{cm["strokeCount"]}画，{esc(cm["structure"])}）'
        for cm in unique_chars
    )

    # Build exact 25 米字格 practice units (10 tracing + 15 blank)
    if word_len == 1:
        box_mm = 21.5
        cm = chars_list[0]
        sd = strokes_db[cm["char"]]["strokes"]
        trace_units = []
        blank_units = []
        for i in range(1, 11):
            trace_units.append(
                f'<div class="zh-unit"><span class="zh-unit-num">{i}</span>'
                f'<div class="zh-py-row"><div class="zh-py-cell" style="width:{box_mm}mm;">{esc(cm["pinyin"])}</div></div>'
                f'<div class="zh-box-row"><div style="width:{box_mm}mm;height:{box_mm}mm;">{mizige_box_svg(sd, "trace")}</div></div></div>'
            )
        for i in range(11, 26):
            blank_units.append(
                f'<div class="zh-unit"><span class="zh-unit-num">{i}</span>'
                f'<div class="zh-py-row"><div class="zh-py-cell" style="width:{box_mm}mm;">&nbsp;</div></div>'
                f'<div class="zh-box-row"><div style="width:{box_mm}mm;height:{box_mm}mm;">{mizige_box_svg(None, "blank")}</div></div></div>'
            )
        practice_html = f"""
        <div class="sec-bar trace-bar">
          <span>第一部分：描红练习（10 遍）</span>
          <span class="sec-sub">先看上方笔顺，再顺着灰色笔画描写</span>
        </div>
        <div class="zh-grid-1">{"".join(trace_units)}</div>
        <div class="sec-bar">
          <span>第二部分：独立书写（15 遍）</span>
          <span class="sec-sub">对照米字格工整书写（第 11–25 遍）</span>
        </div>
        <div class="zh-grid-1">{"".join(blank_units)}</div>
        """
    elif word_len == 2:
        box_mm = 16.0
        trace_units = []
        blank_units = []
        for i in range(1, 11):
            py_cells = "".join(f'<div class="zh-py-cell" style="width:{box_mm}mm;">{esc(c["pinyin"])}</div>' for c in chars_list)
            boxes = "".join(
                f'<div style="width:{box_mm}mm;height:{box_mm}mm;">{mizige_box_svg(strokes_db[c["char"]]["strokes"], "trace")}</div>'
                for c in chars_list
            )
            trace_units.append(
                f'<div class="zh-unit"><span class="zh-unit-num">{i}</span>'
                f'<div class="zh-py-row">{py_cells}</div>'
                f'<div class="zh-box-row">{boxes}</div></div>'
            )
        for i in range(11, 26):
            py_cells = "".join(f'<div class="zh-py-cell" style="width:{box_mm}mm;">&nbsp;</div>' for _ in chars_list)
            boxes = "".join(
                f'<div style="width:{box_mm}mm;height:{box_mm}mm;">{mizige_box_svg(None, "blank")}</div>'
                for _ in chars_list
            )
            blank_units.append(
                f'<div class="zh-unit"><span class="zh-unit-num">{i}</span>'
                f'<div class="zh-py-row">{py_cells}</div>'
                f'<div class="zh-box-row">{boxes}</div></div>'
            )
        practice_html = f"""
        <div class="sec-bar trace-bar">
          <span>第一部分：描红练习（10 遍）</span>
          <span class="sec-sub">每个词语写满一组米字格（第 1–10 遍）</span>
        </div>
        <div class="zh-grid-2">{"".join(trace_units)}</div>
        <div class="sec-bar">
          <span>第二部分：独立书写（15 遍）</span>
          <span class="sec-sub">独立书写，注意字形结构匀称（第 11–25 遍）</span>
        </div>
        <div class="zh-grid-2">{"".join(blank_units)}</div>
        """
    else:
        # 3 chars: box_mm=13.0 in .zh-grid-3; 4+ chars (e.g. 光合作用): box_mm=10.0 in .zh-grid-4
        if word_len >= 4:
            box_mm = 10.0
            grid_cls = "zh-grid-4"
            py_fs = "5.0pt"
        else:
            box_mm = 13.0
            grid_cls = "zh-grid-3"
            py_fs = "5.7pt"
        all_units = []
        for i in range(1, 26):
            is_trace = i <= 10
            py_cells = "".join(
                f'<div class="zh-py-cell" style="width:{box_mm}mm;font-size:{py_fs};">{esc(c["pinyin"]) if is_trace else "&nbsp;"}</div>'
                for c in chars_list
            )
            boxes = "".join(
                f'<div style="width:{box_mm}mm;height:{box_mm}mm;">{mizige_box_svg(strokes_db[c["char"]]["strokes"] if is_trace else None, "trace" if is_trace else "blank")}</div>'
                for c in chars_list
            )
            tag_bg = "#FDEEEB" if is_trace else "#EBF5EF"
            tag_col = "#C84B31" if is_trace else "#1D6F5A"
            all_units.append(
                f'<div class="zh-unit"><span class="zh-unit-num" style="background:{tag_bg};color:{tag_col};padding:0 1mm;border-radius:1mm;">{i}</span>'
                f'<div class="zh-py-row">{py_cells}</div>'
                f'<div class="zh-box-row">{boxes}</div></div>'
            )
        all_units.append('<div class="zh-reward-span">★ 太棒了！已完成 25 遍书写练习！</div>')
        practice_html = f"""
        <div class="sec-bar trace-bar">
          <span>描红练习 #1–#10（浅红标号）&nbsp;•&nbsp;独立书写 #11–#25（绿色标号）</span>
          <span class="sec-sub">共 25 遍米字格书写练习</span>
        </div>
        <div class="{grid_cls}">{"".join(all_units)}</div>
        """

    dict_box_style = "padding:2.0mm 3.2mm;margin-bottom:2.0mm;" if is_four_plus else "padding:2.6mm 3.5mm;margin-bottom:2.8mm;"
    stroke_bar_style = "margin-bottom:1.3mm;" if is_four_plus else "margin-bottom:1.8mm;"
    stroke_panel_cls = "stroke-panel stroke-panel-compact" if is_four_plus else "stroke-panel"

    return f"""
    <section class="sheet">
      {build_header_html(story["cover"]["title"]["zh-CN"], f'{story.get("level","")} • {story.get("ageRange","")}岁', "zh-CN")}
      <div class="dict-box" style="{dict_box_style}">
        <div class="dict-top" style="margin-bottom:1.1mm;">
          <div>
            <span class="dict-word">{esc(vocab["zh-CN"])}</span>
            <span class="dict-ipa" style="color:#C84B31;">{esc(d["pinyin"])}</span>
          </div>
          <span class="pos-pill">{esc(d["pos"])}</span>
        </div>
        <div class="dict-line"><b>释义：</b>{esc(d["definition"])}</div>
        <div class="dict-line"><b>例句：</b>{esc(d["example"])} &nbsp;•&nbsp; <b>常用组词：</b>{esc(collocations_str)}</div>
        <div class="dict-line" style="font-size:7.6pt;color:#334155;">{char_summary}</div>
        <div class="dict-cross">
          <b>UK English:</b> {esc(vocab["en-GB"])} &nbsp;•&nbsp;
          <b>Bahasa Malaysia:</b> {esc(vocab["ms-MY"])}
        </div>
      </div>

      <div class="sec-bar stroke-bar" style="{stroke_bar_style}">
        <span>笔顺示范（KSSR 华文规范笔顺 • 红色为当前笔画）</span>
        <span class="sec-sub">Stroke Order Demonstration</span>
      </div>
      <div class="{stroke_panel_cls}">{"".join(stroke_rows)}</div>

      {practice_html}

      {build_footer_html(page_label)}
    </section>
    """


def build_cover_sheet(story: dict, lang_mode: str) -> str:
    vocab = story["vocabulary"]
    title_en = story["cover"]["title"]["en-GB"]
    title_ms = story["cover"]["title"]["ms-MY"]
    title_zh = story["cover"]["title"]["zh-CN"]
    level = story.get("level", "")
    age = story.get("ageRange", "")

    if lang_mode == "en-GB":
        sub = "UK English Writing Practice Workbook"
        main_title = f"{esc(title_en)}"
        chips_html = "".join(f'<span class="cov-word-chip">{esc(v["en-GB"])}</span>' for v in vocab)
        feats = ["✓ British RP IPA & Phonics", "✓ 10× Tracing per Word", "✓ 15× Independent Writing", "✓ 4-Line Primary Guides"]
        list_heading = f"Included Vocabulary ({len(vocab)} words × 25 repetitions each)"
    elif lang_mode == "ms-MY":
        sub = "Buku Latihan Menulis Bahasa Malaysia (KSSR)"
        main_title = f"{esc(title_ms)}"
        chips_html = "".join(f'<span class="cov-word-chip">{esc(v["ms-MY"])}</span>' for v in vocab)
        feats = ["✓ Pola Suku Kata & Kamus Dewan", "✓ 10× Latihan Surih", "✓ 15× Menulis Sendiri", "✓ Garisan Empat KSSR"]
        list_heading = f"Senarai Perkataan ({len(vocab)} perkataan × 25 kali setiap satu)"
    elif lang_mode == "zh-CN":
        sub = "华文笔顺与米字格书写练习册 (SJKC KSSR)"
        main_title = f"{esc(title_zh)}"
        chips_html = "".join(f'<span class="cov-word-chip">{esc(v["zh-CN"])} ({esc(v["zhPinyin"])})</span>' for v in vocab)
        feats = ["✓ 部首、总笔画与结构", "✓ 逐笔红色笔顺示范", "✓ 10 遍描红 + 15 遍独立写", "✓ 标准米字格"]
        list_heading = f"本册词语清单（共 {len(vocab)} 词 × 每词 25 遍）"
    else:
        sub = "Complete Trilingual Writing Practice Workbook (EN • BM • 中文)"
        main_title = f"{esc(title_en)}<br><span style='font-size:16pt;color:#C84B31;'>{esc(title_ms)}</span><br><span style='font-size:17pt;color:#1D6F5A;'>{esc(title_zh)}</span>"
        chips_html = "".join(
            f'<span class="cov-word-chip">{esc(v["en-GB"])} • {esc(v["ms-MY"])} • {esc(v["zh-CN"])}</span>'
            for v in vocab
        )
        feats = ["✓ All 3 Languages Included", "✓ Kamus & Pola Suku Kata", "✓ 中文部首与笔顺示范", "✓ 25× Writing per Word"]
        list_heading = f"Complete Vocabulary ({len(vocab)} words × 3 languages = {len(vocab)*3} worksheets)"

    feat_html = "".join(f'<span class="cov-feat">{esc(f)}</span>' for f in feats)

    return f"""
    <section class="sheet cover-sheet">
      <div class="cov-top">
        {svg_logo_inline(46)}
        <div>
          <h2>Tiga<span class="coral">Tales</span><sup>™</sup></h2>
          <p>Trilingual Storybooks &amp; KSSR Writing Workbooks • Ages 3–12</p>
        </div>
      </div>

      <div class="cov-hero">
        <div class="cov-pill">{esc(level)} • Ages {esc(age)}</div>
        <h1 class="cov-title">{main_title}</h1>
        <p class="cov-sub">{esc(sub)}</p>
        <div class="cov-features">{feat_html}</div>
        <div class="cov-wordlist">
          <h3>{esc(list_heading)}</h3>
          <div class="cov-chips">{chips_html}</div>
        </div>
      </div>

      <div class="cov-student-card">
        <div class="cov-student-row"><strong>Name / Nama / 姓名:</strong><span class="cov-student-line"></span></div>
        <div class="cov-student-row"><strong>Class / Kelas / 班级:</strong><span class="cov-student-line"></span></div>
        <div class="cov-student-row"><strong>Date / Tarikh / 日期:</strong><span class="cov-student-line"></span></div>
      </div>

      <div class="cov-foot">
        <strong>Created by {CREATOR_NAME}</strong><br>
        TigaTales™ • Printable A4 Edition (100% Vector Guides &amp; Stroke Diagrams)
      </div>
    </section>
    """


def wrap_html_doc(title: str, body_sections: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{esc(title)}</title>
<style>{BASE_CSS}</style>
</head>
<body>
{body_sections}
</body>
</html>"""


def verify_pdf(pdf_path: Path, expected_pages: int) -> None:
    data = pdf_path.read_bytes()
    if not data.startswith(b"%PDF-"):
        raise RuntimeError(f"Invalid PDF header: {pdf_path}")
    if len(data) < 5000:
        raise RuntimeError(f"PDF unexpectedly tiny ({len(data)} bytes): {pdf_path}")
    # Count leaf /Type /Page objects (exclude /Type /Pages)
    count = len(re.findall(rb"/Type\s*/Page(?!s)\b", data))
    if count != expected_pages:
        raise RuntimeError(f"Page count mismatch for {pdf_path}: expected {expected_pages}, got {count}")


def render_pdf(page, tmp_dir: Path, name: str, html_content: str, out_path: Path, expected_pages: int) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    html_file = tmp_dir / f"{name}.html"
    html_file.write_text(html_content, encoding="utf-8")
    page.goto(html_file.as_uri(), wait_until="load")
    page.pdf(
        path=str(out_path),
        format="A4",
        print_background=True,
        margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
    )
    verify_pdf(out_path, expected_pages)


def generate_book_workbooks(page, tmp_dir: Path, book_entry: dict, story: dict, strokes_db: dict) -> tuple[int, int]:
    bid = book_entry["id"]
    wb_rel = story.get("workbookBasePath") or book_entry.get("workbookBasePath") or f"assets/books/{bid}/workbooks"
    wb_root = Path.cwd() / wb_rel
    vocab = story["vocabulary"]
    n = len(vocab)
    files_made = 0
    total_bytes = 0

    en_pages = []
    ms_pages = []
    zh_pages = []

    print(f"\n📚 Generating 25× A4 PDF workbooks for {bid} ({n} words → {wb_rel})...")

    for idx, v in enumerate(vocab, start=1):
        vid = v["id"]

        # 1. Single EN word PDF
        en_sheet = build_en_sheet(story, v, f"EN {idx}/{n} • {v['en-GB']}")
        en_out = wb_root / "en-GB" / f"word_{vid}.pdf"
        render_pdf(page, tmp_dir, f"{bid}_en_{vid}", wrap_html_doc(f"{v['en-GB']} (EN)", en_sheet), en_out, 1)
        en_pages.append(build_en_sheet(story, v, f"Page {idx + 1} of {n + 1}"))
        files_made += 1
        total_bytes += en_out.stat().st_size

        # 2. Single BM word PDF
        ms_sheet = build_ms_sheet(story, v, f"BM {idx}/{n} • {v['ms-MY']}")
        ms_out = wb_root / "ms-MY" / f"word_{vid}.pdf"
        render_pdf(page, tmp_dir, f"{bid}_ms_{vid}", wrap_html_doc(f"{v['ms-MY']} (BM)", ms_sheet), ms_out, 1)
        ms_pages.append(build_ms_sheet(story, v, f"Halaman {idx + 1} / {n + 1}"))
        files_made += 1
        total_bytes += ms_out.stat().st_size

        # 3. Single ZH word PDF
        zh_sheet = build_zh_sheet(story, v, strokes_db, f"中文 {idx}/{n} • {v['zh-CN']}")
        zh_out = wb_root / "zh-CN" / f"word_{vid}.pdf"
        render_pdf(page, tmp_dir, f"{bid}_zh_{vid}", wrap_html_doc(f"{v['zh-CN']} (ZH)", zh_sheet), zh_out, 1)
        zh_pages.append(build_zh_sheet(story, v, strokes_db, f"第 {idx + 1} / {n + 1} 页"))
        files_made += 1
        total_bytes += zh_out.stat().st_size

    # 4. Per-language full-book PDFs (Cover + N word sheets)
    for lang_key, sheets in [("en-GB", en_pages), ("ms-MY", ms_pages), ("zh-CN", zh_pages)]:
        out = wb_root / f"workbook-{lang_key}.pdf"
        doc = wrap_html_doc(f"{bid} {lang_key} Workbook", build_cover_sheet(story, lang_key) + "".join(sheets))
        render_pdf(page, tmp_dir, f"{bid}_full_{lang_key}", doc, out, 1 + n)
        files_made += 1
        total_bytes += out.stat().st_size
        print(f"  ✅ {out} ({1 + n} pages, {out.stat().st_size / 1024:.1f} KB)")

    # 5. All-in-One Trilingual full-book PDF (Cover + 3*N word sheets)
    tri_sheets = []
    p_cursor = 2
    total_tri = 1 + 3 * n
    for v in vocab:
        tri_sheets.append(build_en_sheet(story, v, f"Page {p_cursor} of {total_tri}"))
        p_cursor += 1
        tri_sheets.append(build_ms_sheet(story, v, f"Page {p_cursor} of {total_tri}"))
        p_cursor += 1
        tri_sheets.append(build_zh_sheet(story, v, strokes_db, f"Page {p_cursor} of {total_tri}"))
        p_cursor += 1

    tri_out = wb_root / "workbook-trilingual.pdf"
    tri_doc = wrap_html_doc(f"{bid} Trilingual Workbook", build_cover_sheet(story, "trilingual") + "".join(tri_sheets))
    render_pdf(page, tmp_dir, f"{bid}_full_tri", tri_doc, tri_out, total_tri)
    files_made += 1
    total_bytes += tri_out.stat().st_size
    print(f"  ✅ {tri_out} ({total_tri} pages, {tri_out.stat().st_size / 1024:.1f} KB)")

    print(f"  🎉 {bid}: {files_made} PDFs generated ({total_bytes / 1024 / 1024:.2f} MB total) — ALL page counts verified!")
    return files_made, total_bytes


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate printable 25× A4 writing practice PDF workbooks")
    parser.add_argument("--book", default="ALL", help="Book ID from data/catalog.json or 'ALL'")
    args = parser.parse_args()

    repo_root = Path.cwd()
    catalog = json.loads((repo_root / "data" / "catalog.json").read_text(encoding="utf-8"))
    strokes_path = repo_root / "data" / "hanzi-strokes.json"
    if not strokes_path.exists():
        print("[ERROR] data/hanzi-strokes.json not found. Run scripts/build_hanzi_strokes.py first.", file=sys.stderr)
        sys.exit(1)
    strokes_db = json.loads(strokes_path.read_text(encoding="utf-8"))

    targets = []
    for entry in catalog.get("books", []):
        if entry.get("status") != "available":
            continue
        if args.book.upper() != "ALL" and entry["id"] != args.book:
            continue
        story_path = repo_root / str(entry.get("storyUrl", "")).lstrip("./")
        story = json.loads(story_path.read_text(encoding="utf-8"))
        targets.append((entry, story))

    if not targets:
        raise RuntimeError(f"No available books matched --book={args.book!r}")

    total_files = 0
    total_bytes = 0
    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            for entry, story in targets:
                nf, nb = generate_book_workbooks(page, tmp_dir, entry, story, strokes_db)
                total_files += nf
                total_bytes += nb
            browser.close()

    print(f"\nALL DONE! Generated & verified {total_files} PDFs ({total_bytes / 1024 / 1024:.2f} MB total).")


if __name__ == "__main__":
    main()
