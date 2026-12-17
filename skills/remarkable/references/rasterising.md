# Rasterising: extended and landscape pages

Part of the [remarkable](../SKILL.md) skill. Paths under `scripts/` and `templates/` are
relative to the skill's folder.

## Extended pages — the trap that looks like bad handwriting

reMarkable's **extended page** keeps growing downwards as you write, so a single
page can be **ten or more times taller than it is wide**. Scale one of those to fit a
fixed box and the width collapses to a couple of hundred pixels: the render comes
out as an unreadable sliver, and it reads as illegible handwriting rather than as a
rendering mistake. In one real folder, **ten of sixteen** pages in a notebook were
extended pages.

`pdf_to_pages.py` handles this: it caps on **width**, not the long edge, and any page
past a 2.2 aspect ratio is sliced into overlapping horizontal strips
(`page-007-01.png`, `-02`, …). The manifest marks those pages `extended_page: true`
and lists every strip under `images`. **Read all the strips of a page in order** —
the overlap exists so a line cut by a slice boundary is whole in the next one.

The console output names them, so watch for it:

```
page   6/16  1237x1669  [extended page, 7 strips, ratio 7.8]
```

`--no-slice` renders such a page whole, which is almost never what you want.

## Landscape pages

A page written sideways exports rotated. Re-render just that page with
`page.set_rotation(90)` (or 270) before reading rather than trying to read it
turned — a rotated read is noticeably less accurate.

```python
import pymupdf
doc = pymupdf.open("out/architecture/source.pdf")
page = doc[6]                 # page 7; zero-based
page.set_rotation(90)         # or 270
page.get_pixmap(dpi=150).save("out/architecture/pages/page-007-rotated.png")
```
