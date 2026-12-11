"""Lay out the Mirrorball guide.

Reads MIRRORBALL-GUIDE-REVISED.md (the only source of the words) and writes
MIRRORBALL-GUIDE.html and, when Edge or Chrome is installed, MIRRORBALL-GUIDE.pdf.

    python build-guide.py

Needs: markdown-it-py. For page numbers, bookmarks, and PDF details: PyMuPDF.
Typefaces (DM Sans, Atkinson Hyperlegible) are taken from the Steeping Room page.
"""
import html
import math
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from markdown_it import MarkdownIt

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "MIRRORBALL-GUIDE-REVISED.md"
ROOM = HERE.parent.parent / "steeping-v5-laboratory" / "public" / "steep" / "index.html"
OUT_HTML = HERE / "MIRRORBALL-GUIDE.html"
OUT_PDF = HERE / "MIRRORBALL-GUIDE.pdf"

TITLE = "The Mirrorball Experiential Theory of Life in Industry"
KIND = "An Environmental Design White Paper"
AUTHOR = "Kamau Zuberi Akabueze"
SCHOOL = "THE ÅLïEN SCõÖL for Creative Thinking"


def faces():
    if not ROOM.exists():
        return ""
    return "\n".join(re.findall(r"@font-face\{[^}]*\}", ROOM.read_text(encoding="utf-8")))


def mirrorball(rings=4, size=13.0):
    """The cover mark: hexagonal rings of mirrors, lit from the upper left, with one gold seam."""
    directions = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]
    cells = []
    for k in range(1, rings + 1):
        q, r = 0, -k
        for dq, dr in directions:
            for _ in range(k):
                cells.append((q, r))
                q, r = q + dq, r + dr
    radius = size * math.sqrt(3) * (rings + 0.7)

    def hexagon(x, y, s):
        return " ".join(
            f"{x + s * math.cos(math.radians(60 * i - 90)):.1f},{y + s * math.sin(math.radians(60 * i - 90)):.1f}"
            for i in range(6))

    parts = [f'<svg class="mark" viewBox="{-radius:.0f} {-radius:.0f} {2 * radius:.0f} {2 * radius:.0f}" aria-hidden="true">']
    for i, (q, r) in enumerate(cells):
        x, y = size * math.sqrt(3) * (q + r / 2), size * 1.5 * r
        jitter = ((i * 2654435761) % 997) / 997 - 0.5
        light = max(40, min(90, 66 - 15 * (x + y) / radius - 12 * math.hypot(x, y) / radius + jitter * 20))
        parts.append(f'<polygon points="{hexagon(x, y, size - 0.7)}" fill="hsl(198,{12 + (i * 7) % 12}%,{light:.0f}%)"/>')
        if i == 22:
            parts.append(f'<polyline points="{x - 8},{y - 6} {x - 2},{y - 1} {x - 4},{y + 3} {x + 3},{y + 5} {x + 7},{y + 9}" '
                         'fill="none" stroke="#B08A2E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')
    parts.append(f'<polygon points="{hexagon(0, 0, size - 1.5)}" fill="none" stroke="#8b8f8c" stroke-width="0.9" stroke-dasharray="1.5 2.5"/>'
                 '<circle r="1.8" fill="#14191C"/></svg>')
    return "".join(parts)


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def body_html(source):
    # the title is set on the cover, so it leaves the running text
    source = re.sub(r"\A# [^\n]*\n+", "", source)
    page = MarkdownIt("commonmark", {"breaks": True}).enable("table").render(source)

    sections = []

    def anchor(match):
        level, inner = match.group(1), match.group(2)
        plain = html.unescape(re.sub(r"<[^>]+>", "", inner))
        ident = slug(plain)
        if level == "2":
            sections.append((ident, plain))
        return f'<h{level} id="{ident}">{inner}</h{level}>'

    page = re.sub(r"<h([234])>(.*?)</h\1>", anchor, page, flags=re.S)

    def quote(match):
        inner = match.group(1)
        text = re.sub(r"<[^>]+>", "", inner).strip()
        if text.startswith(("◇", "♪", "▷")) and "<h4" in inner:
            kind = "work"
        elif "Practice card" in text[:40]:
            kind = "card"
        elif text.startswith(("A note of care", "Choose gently")):
            kind = "care"
        elif text.startswith("A wider lineage"):
            kind = "lineage"
        else:
            kind = "key"
        return f'<blockquote class="{kind}">{inner}</blockquote>'

    page = re.sub(r"<blockquote>(.*?)</blockquote>", quote, page, flags=re.S)
    # "You / Are / An / Evolving / Revolving / Masterpiece." stands as a poem
    page = re.sub(r"<p>(<strong>You</strong>.*?<strong>Masterpiece\.</strong>)</p>", r'<p class="poem">\1</p>', page, flags=re.S)
    page = re.sub(r"<p>(<strong>(?:Book Recommendation|Research Insight):</strong>)</p>", r'<p class="label">\1</p>', page)
    page = page.replace("<table>", '<table class="glossary">')
    return page, sections


CSS = """
@page{size:letter;margin:0.85in 0.95in 0.9in;
  @bottom-left{content:"The Mirrorball :: THE ÅLïEN SCõÖL";font:8pt "DM Sans",sans-serif;letter-spacing:.06em;color:#6d726e}
  @bottom-right{content:counter(page);font:8.5pt "DM Sans",sans-serif;color:#6d726e}}
@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
:root{--ink:#14191C;--soft:#4f5652;--line:#d9d5ca;--wash:#f6f4ee;--gold:#9a7522;--water:#44606c}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;color:var(--ink);background:#fff;font:10.6pt/1.56 "Atkinson","Atkinson Hyperlegible",system-ui,sans-serif;font-variant-ligatures:none}
h1,h2,h3,h4,.kick,.label,.toc{font-family:"DM Sans",system-ui,sans-serif}
h2{font-size:19pt;font-weight:600;line-height:1.18;margin:30pt 0 11pt;padding-top:13pt;border-top:.75pt solid var(--line);break-after:avoid;letter-spacing:-.005em}
h3{font-size:12.5pt;font-weight:650;line-height:1.3;margin:18pt 0 6pt;break-after:avoid}
h4{font-size:15pt;font-weight:600;line-height:1.25;margin:3pt 0 2pt;break-after:avoid}
p{margin:0 0 8pt;orphans:3;widows:3}
ul,ol{margin:0 0 9pt;padding-left:17pt}
li{margin:0 0 4pt;orphans:2;widows:2}
a{color:var(--water);text-decoration-thickness:.5pt;text-underline-offset:2pt;overflow-wrap:anywhere}
strong{font-weight:700}
blockquote{margin:12pt 0;padding:0;break-inside:avoid}
blockquote p:last-child,blockquote ol:last-child{margin-bottom:0}
.card{border:.75pt solid var(--line);border-left:2.25pt solid var(--water);border-radius:0 8pt 8pt 0;background:var(--wash);padding:11pt 14pt}
.care{border:1.25pt solid var(--ink);border-radius:8pt;padding:11pt 14pt}
.lineage{border-top:.75pt solid var(--gold);border-bottom:.75pt solid var(--gold);padding:12pt 2pt;break-inside:auto}
.lineage p{break-inside:avoid}
.lineage p:first-child{break-after:avoid}
.key{color:var(--soft);font-size:9.6pt}
.work{text-align:center;border:.75pt solid var(--line);border-radius:10pt;padding:12pt 14pt 11pt}
.work>p:first-child{margin:0;color:var(--gold);font-size:13pt;line-height:1}
.work h4 a{color:var(--ink);text-decoration:none}
.work p{color:var(--soft);margin:0}
.label{margin:14pt 0 2pt;font-size:8pt;letter-spacing:.16em;text-transform:uppercase;color:var(--soft)}
.label strong{font-weight:650}
.poem{text-align:center;font:600 21pt/1.3 "DM Sans",system-ui,sans-serif;margin:24pt 0;break-inside:avoid}
.poem strong{font-weight:600}
table.glossary{width:100%;border-collapse:collapse;margin:8pt 0}
.glossary th{text-align:left;font:650 8pt "DM Sans",sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--soft);border-bottom:1pt solid var(--ink);padding:0 8pt 4pt 0}
.glossary td{vertical-align:top;border-bottom:.5pt solid var(--line);padding:5pt 12pt 5pt 0}
.glossary td:first-child{white-space:nowrap}
.glossary tr{break-inside:avoid}
.cover{height:11in;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 1in;break-after:page}
.cover .mark{width:3.4in;height:3.4in;margin-bottom:.45in}
.cover h1{font-size:27pt;font-weight:600;line-height:1.16;margin:0 0 12pt;letter-spacing:-.01em}
.cover .kick{font-size:8.5pt;letter-spacing:.2em;text-transform:uppercase;color:var(--soft);margin:0 0 .5in}
.cover .by{margin:0;font:500 11pt/1.7 "DM Sans",sans-serif}
.contents{break-after:page}
.contents h2{border:0;padding:0;margin-top:0}
.toc{list-style:none;padding:0;margin:0}
.toc li{margin:0;border-bottom:.5pt solid var(--line)}
.toc a{display:flex;justify-content:space-between;gap:14pt;align-items:baseline;padding:6.5pt 0;color:var(--ink);text-decoration:none;font-size:10.8pt}
.toc .n{color:var(--soft);font-variant-numeric:tabular-nums;white-space:nowrap;flex:none}
p:has(+ul),p:has(+ol){break-after:avoid}
#glossary{break-before:page;border:0;padding:0;margin-top:0}
@media screen{
  body{font-size:12.5pt;background:#ece9e1}
  main,.cover,.contents{max-width:8.5in;margin:0 auto;background:#fff;padding-left:clamp(18px,6vw,.95in);padding-right:clamp(18px,6vw,.95in)}
  .cover{height:auto;min-height:100vh}
  .cover .mark{width:min(3.4in,70vw);height:auto}
  .contents{padding-top:40px;padding-bottom:30px}
  main{padding-top:10px;padding-bottom:60px}
  .toc .n{display:none}
}
@media screen and (max-width:520px){.glossary td:first-child{white-space:normal}.cover h1{font-size:21pt}}
"""


def document(page, sections, numbers):
    toc = "".join(
        f'<li><a href="#{ident}"><span>{html.escape(name.split(" – ")[0].rstrip(":"))}</span><span class="n">{numbers.get(ident, "")}</span></a></li>'
        for ident, name in sections)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="author" content="{AUTHOR}">
<title>{TITLE}</title>
<style>
{faces()}
{CSS}</style>
</head>
<body>
<header class="cover">
{mirrorball()}
<h1>{TITLE}</h1>
<p class="kick">{KIND}</p>
<p class="by">{AUTHOR}<br>{SCHOOL}</p>
</header>
<nav class="contents" aria-labelledby="contents-h">
<h2 id="contents-h">Contents</h2>
<ol class="toc">{toc}</ol>
</nav>
<main>
{page}</main>
</body>
</html>
"""


def browser():
    # Chrome first: on this machine headless Edge exits without writing a file
    for path in (r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                 r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                 r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"):
        if os.path.exists(path):
            return path
    return shutil.which("chromium") or shutil.which("google-chrome")


def print_pdf(program):
    OUT_PDF.unlink(missing_ok=True)
    # a fresh, throwaway profile, so a browser that is already open is left alone
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        subprocess.run([program, "--headless=new", "--disable-gpu", f"--user-data-dir={profile}",
                        "--no-first-run", "--no-pdf-header-footer", f"--print-to-pdf={OUT_PDF}", OUT_HTML.as_uri()],
                       check=True, timeout=120, capture_output=True)
    if not OUT_PDF.exists():
        raise SystemExit(f"{program} ran but wrote no PDF. Open {OUT_HTML.name} and print it to PDF by hand.")


def squash(text):
    return re.sub(r"[^a-z0-9]", "", text.lower())


def find_pages(pdf, sections):
    """The page on which each section heading is set (the cover and contents come first)."""
    found, start = {}, 2
    for ident, name in sections:
        key = squash(name)[:28]
        for number in range(start, pdf.page_count):
            large = "".join(
                span["text"] for block in pdf[number].get_text("dict")["blocks"] for line in block.get("lines", [])
                for span in line["spans"] if span["size"] > 15)
            if key in squash(large):
                found[ident], start = number + 1, number
                break
    return found


def main():
    page, sections = body_html(SOURCE.read_text(encoding="utf-8"))
    OUT_HTML.write_text(document(page, sections, {}), encoding="utf-8")
    program = browser()
    if not program:
        print("Wrote", OUT_HTML.name, "(no Edge or Chrome found, so no PDF)")
        return
    print_pdf(program)
    try:
        import fitz
    except ImportError:
        print("Wrote", OUT_HTML.name, "and", OUT_PDF.name, "(install PyMuPDF for contents page numbers)")
        return
    with fitz.open(OUT_PDF) as pdf:
        numbers = find_pages(pdf, sections)
    OUT_HTML.write_text(document(page, sections, numbers), encoding="utf-8")
    print_pdf(program)
    with fitz.open(OUT_PDF) as pdf:
        final = find_pages(pdf, sections)
        pdf.set_toc([[1, name.rstrip(":"), final[ident]] for ident, name in sections if ident in final])
        pdf.set_metadata({"title": TITLE, "author": AUTHOR, "subject": KIND, "creator": SCHOOL})
        tidy = OUT_PDF.with_suffix(".tmp.pdf")
        pdf.save(tidy, garbage=3, deflate=True)
        pages = pdf.page_count
    os.replace(tidy, OUT_PDF)
    missing = [name for ident, name in sections if ident not in final]
    print(f"Wrote {OUT_HTML.name} and {OUT_PDF.name}: {pages} pages, {len(final)} of {len(sections)} sections placed")
    if numbers != final or missing:
        print("Check the contents page:", "numbers moved" if numbers != final else "", "missing " + ", ".join(missing) if missing else "")


if __name__ == "__main__":
    main()
