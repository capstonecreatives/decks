"""Apply the Aura design to pages: link brand/aura/aura.css last in <head>, set <html data-aura="family">,
and add (or replace) an inline <style id="aura-map"> that maps the page's own colour variables to Aura tokens.

Usage: python tools/aura/apply.py <family> <map.css> <page.html> [<page.html> ...]
Idempotent: running it again replaces the previous Aura block. Works on very large files (only the head is edited).
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
START, END = b"<!-- aura:start -->", b"<!-- aura:end -->"

def apply(family: str, mapcss: str, page: Path):
    data = page.read_bytes()
    # drop a previous Aura block
    i = data.find(START)
    if i != -1:
        j = data.find(END, i)
        k = j + len(END)
        if data[k:k + 1] == b"\n":
            k += 1
        data = data[:i] + data[k:]
    head_end = data.lower().find(b"</head>")
    if head_end == -1:
        raise SystemExit(f"{page}: no </head>")
    href = "/decks/brand/aura/aura.css?v=1"
    block = (START + f'\n<link rel="stylesheet" href="{href}">\n<style id="aura-map">\n'.encode()
             + mapcss.strip().encode() + b"\n</style>\n" + END + b"\n")
    data = data[:head_end] + block + data[head_end:]
    # <html ... data-aura="family">
    m = re.search(rb"<html\b[^>]*>", data[:5000], re.I)
    if not m:
        raise SystemExit(f"{page}: no <html> tag")
    tag = re.sub(rb'\sdata-aura="[^"]*"', b"", m.group(0))
    tag = tag[:-1] + f' data-aura="{family}">'.encode()
    data = data[:m.start()] + tag + data[m.end():]
    page.write_bytes(data)

if __name__ == "__main__":
    fam, mp, *pages = sys.argv[1:]
    css = Path(mp).read_text()
    for p in pages:
        apply(fam, css, Path(p)); print("aura:", p)
