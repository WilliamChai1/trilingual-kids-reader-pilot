#!/usr/bin/env python3
"""
Builds a private archival EPUB3 with SMIL Media Overlays (trilingual text + illustrations + MP3 narration)
stored strictly inside /archive/ for backup (NEVER linked or deployed in the public PWA).

Usage:
    python3 scripts/build_epub.py --story data/story.json --out archive/book-01-park-with-mummy-trilingual.epub
"""

import argparse
import html
import json
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from mutagen.mp3 import MP3


def fmt_smil_time(seconds: float) -> str:
    hrs = int(seconds // 3600)
    mins = int((seconds % 3600) // 60)
    secs = seconds % 60
    return f"{hrs:02d}:{mins:02d}:{secs:06.3f}"


def mp3_duration(path: Path) -> float:
    return float(MP3(str(path)).info.length)


def build_epub(story_path: Path, repo_root: Path, out_epub: Path) -> None:
    with story_path.open("r", encoding="utf-8") as f:
        story = json.load(f)

    book_uuid = f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_DNS, story['bookId'])}"
    modified = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    title_en = story["cover"]["title"]["en-GB"]
    title_ms = story["cover"]["title"]["ms-MY"]
    title_zh = story["cover"]["title"]["zh-CN"]
    full_title = f"{title_en} / {title_ms} / {title_zh}"

    out_epub.parent.mkdir(parents=True, exist_ok=True)

    manifest_items = []
    spine_items = []
    nav_links = []
    smil_durations = []
    total_duration = 0.0

    css_content = """
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  margin: 0;
  padding: 1.2em;
  background: #fdfbf7;
  color: #2b2623;
  text-align: center;
}
.page-img {
  max-width: 100%;
  max-height: 55vh;
  border-radius: 14px;
  display: block;
  margin: 0 auto 1.2em auto;
}
.lang-block {
  margin: 0.7em auto;
  padding: 0.6em 1em;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #ece3d5;
  max-width: 34em;
}
.lang-label {
  font-size: 0.75em;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #7c6f64;
  margin-bottom: 0.25em;
}
.sentence {
  font-size: 1.35em;
  line-height: 1.5;
  margin: 0;
}
.-epub-media-overlay-active {
  background-color: #fff0b3;
  border-radius: 6px;
}
table.vocab {
  width: 100%;
  max-width: 38em;
  margin: 1em auto;
  border-collapse: collapse;
  background: #ffffff;
}
table.vocab th, table.vocab td {
  border: 1px solid #e6dccb;
  padding: 0.6em;
  font-size: 1.05em;
}
table.vocab th {
  background: #f5efe4;
}
""".strip()

    with zipfile.ZipFile(out_epub, "w") as zf:
        # 1. mimetype MUST be first and stored uncompressed per EPUB3 spec
        zf.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)

        # 2. META-INF/container.xml
        container_xml = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"""
        zf.writestr("META-INF/container.xml", container_xml, compress_type=zipfile.ZIP_DEFLATED)

        # 3. Stylesheet
        zf.writestr("OEBPS/styles/book.css", css_content, compress_type=zipfile.ZIP_DEFLATED)
        manifest_items.append('<item id="css" href="styles/book.css" media-type="text/css"/>')

        # 4. Cover image + cover XHTML
        cover_img_src = repo_root / story["cover"]["image"]
        zf.write(cover_img_src, "OEBPS/images/cover.webp", compress_type=zipfile.ZIP_DEFLATED)
        manifest_items.append(
            '<item id="cover-img" href="images/cover.webp" media-type="image/webp" properties="cover-image"/>'
        )

        creator_name = story.get("creator") or story.get("author") or "Ph. William Chai Yee Sian"
        cover_xhtml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en-GB">
<head>
  <meta charset="utf-8"/>
  <title>{html.escape(title_en)}</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <img class="page-img" src="images/cover.webp" alt="{html.escape(title_en)}"/>
  <h1>{html.escape(title_en)}</h1>
  <p>{html.escape(title_ms)} • {html.escape(title_zh)}</p>
  <p>{html.escape(story['cover']['subtitle']['en-GB'])}</p>
  <p>Created by {html.escape(creator_name)}</p>
</body>
</html>
"""
        zf.writestr("OEBPS/cover.xhtml", cover_xhtml, compress_type=zipfile.ZIP_DEFLATED)
        manifest_items.append('<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>')
        spine_items.append('<itemref idref="cover"/>')
        nav_links.append(f'<li><a href="cover.xhtml">Cover: {html.escape(title_en)}</a></li>')

        # 5. Story pages with SMIL Media Overlays (EN + MS + ZH audio clips per page)
        langs = [("en-GB", "UK English"), ("ms-MY", "Bahasa Malaysia"), ("zh-CN", "中文")]
        audio_base = Path(story.get("audioBasePath", "assets/audio"))

        for page in story["pages"]:
            pnum = int(page["page"])
            pid = f"page_{pnum:02d}"

            # Copy page image
            img_src = repo_root / page["image"]
            zf.write(img_src, f"OEBPS/images/{pid}.webp", compress_type=zipfile.ZIP_DEFLATED)
            manifest_items.append(f'<item id="img-{pid}" href="images/{pid}.webp" media-type="image/webp"/>')

            # Copy audio files & build SMIL <par> entries
            par_entries = []
            page_dur = 0.0
            blocks_html = []

            for lang_code, lang_label in langs:
                audio_src = repo_root / audio_base / lang_code / f"{pid}.mp3"
                audio_href = f"audio/{lang_code}/{pid}.mp3"
                zf.write(audio_src, f"OEBPS/{audio_href}", compress_type=zipfile.ZIP_DEFLATED)
                manifest_items.append(
                    f'<item id="aud-{lang_code}-{pid}" href="{audio_href}" media-type="audio/mpeg"/>'
                )
                dur = mp3_duration(audio_src)
                page_dur += dur
                txt_id = f"txt-{lang_code}-{pid}"
                par_entries.append(
                    f'      <par id="par-{lang_code}-{pid}">\n'
                    f'        <text src="../{pid}.xhtml#{txt_id}"/>\n'
                    f'        <audio src="../{audio_href}" clipBegin="00:00:00.000" clipEnd="{fmt_smil_time(dur)}"/>\n'
                    f'      </par>'
                )
                blocks_html.append(
                    f'  <div class="lang-block">\n'
                    f'    <div class="lang-label">{html.escape(lang_label)}</div>\n'
                    f'    <p class="sentence" id="{txt_id}" xml:lang="{lang_code}">{html.escape(page["text"][lang_code])}</p>\n'
                    f'  </div>'
                )

            total_duration += page_dur
            smil_durations.append((f"smil-{pid}", page_dur))

            page_xhtml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en-GB">
<head>
  <meta charset="utf-8"/>
  <title>Page {pnum}</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <img class="page-img" src="images/{pid}.webp" alt="Page {pnum}"/>
{chr(10).join(blocks_html)}
</body>
</html>
"""
            zf.writestr(f"OEBPS/{pid}.xhtml", page_xhtml, compress_type=zipfile.ZIP_DEFLATED)

            smil_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<smil xmlns="http://www.w3.org/ns/SMIL" xmlns:epub="http://www.idpf.org/2007/ops" version="3.0">
  <body>
    <seq id="seq-{pid}" epub:textref="../{pid}.xhtml">
{chr(10).join(par_entries)}
    </seq>
  </body>
</smil>
"""
            zf.writestr(f"OEBPS/smil/{pid}.smil", smil_xml, compress_type=zipfile.ZIP_DEFLATED)

            manifest_items.append(
                f'<item id="{pid}" href="{pid}.xhtml" media-type="application/xhtml+xml" media-overlay="smil-{pid}"/>'
            )
            manifest_items.append(
                f'<item id="smil-{pid}" href="smil/{pid}.smil" media-type="application/smil+xml"/>'
            )
            spine_items.append(f'<itemref idref="{pid}"/>')
            nav_links.append(f'<li><a href="{pid}.xhtml">Page {pnum}: {html.escape(page["text"]["en-GB"])}</a></li>')

        # 6. Review page ("Words We Learnt")
        review_title_en = story["reviewPage"]["title"]["en-GB"]
        vocab_rows = []
        for v in story["vocabulary"]:
            syl_str = "·".join(v["msSyllables"]).replace(" ·", " ")
            vocab_rows.append(
                f"<tr><td><strong>{html.escape(v['en-GB'])}</strong></td>"
                f"<td>{html.escape(v['ms-MY'])} <small>({html.escape(syl_str)})</small></td>"
                f"<td>{html.escape(v['zh-CN'])} <small>({html.escape(v['zhPinyin'])})</small></td></tr>"
            )

        review_xhtml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en-GB">
<head>
  <meta charset="utf-8"/>
  <title>{html.escape(review_title_en)}</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <h1>{html.escape(review_title_en)}</h1>
  <p>{html.escape(story['reviewPage']['title']['ms-MY'])} • {html.escape(story['reviewPage']['title']['zh-CN'])}</p>
  <table class="vocab">
    <thead>
      <tr><th>UK English</th><th>Bahasa Malaysia</th><th>中文 (Pinyin)</th></tr>
    </thead>
    <tbody>
      {"".join(vocab_rows)}
    </tbody>
  </table>
</body>
</html>
"""
        zf.writestr("OEBPS/review.xhtml", review_xhtml, compress_type=zipfile.ZIP_DEFLATED)
        manifest_items.append('<item id="review" href="review.xhtml" media-type="application/xhtml+xml"/>')
        spine_items.append('<itemref idref="review"/>')
        nav_links.append(f'<li><a href="review.xhtml">{html.escape(review_title_en)}</a></li>')

        # 7. EPUB3 Navigation document
        nav_xhtml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en-GB">
<head>
  <meta charset="utf-8"/>
  <title>Contents</title>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Contents</h1>
    <ol>
      {"".join(nav_links)}
    </ol>
  </nav>
</body>
</html>
"""
        zf.writestr("OEBPS/nav.xhtml", nav_xhtml, compress_type=zipfile.ZIP_DEFLATED)
        manifest_items.append('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>')

        # 8. OEBPS/content.opf
        dur_meta = "\n    ".join(
            f'<meta property="media:duration" refines="#{sid}">{fmt_smil_time(d)}</meta>'
            for sid, d in smil_durations
        )
        content_opf = f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">{book_uuid}</dc:identifier>
    <dc:title>{html.escape(full_title)}</dc:title>
    <dc:language>en-GB</dc:language>
    <dc:language>ms-MY</dc:language>
    <dc:language>zh-CN</dc:language>
    <dc:creator>{html.escape(story['author'])}</dc:creator>
    <meta property="dcterms:modified">{modified}</meta>
    <meta property="media:duration">{fmt_smil_time(total_duration)}</meta>
    <meta property="media:active-class">-epub-media-overlay-active</meta>
    {dur_meta}
  </metadata>
  <manifest>
    {chr(10).join("    " + m for m in manifest_items).strip()}
  </manifest>
  <spine>
    {chr(10).join("    " + s for s in spine_items).strip()}
  </spine>
</package>
"""
        zf.writestr("OEBPS/content.opf", content_opf, compress_type=zipfile.ZIP_DEFLATED)

    print(f"Created EPUB3 with Media Overlays: {out_epub} ({out_epub.stat().st_size/1024/1024:.2f} MB, total audio {total_duration:.1f}s)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build archival EPUB3 with Media Overlays")
    parser.add_argument("--story", default="data/story.json", help="Path to story.json")
    parser.add_argument("--out", default="archive/book-01-park-with-mummy-trilingual.epub", help="Output .epub path")
    args = parser.parse_args()

    repo_root = Path.cwd()
    build_epub(Path(args.story), repo_root, Path(args.out))


if __name__ == "__main__":
    main()
