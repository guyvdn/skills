# Making templates and cover pages

Part of the [remarkable](../SKILL.md) skill. Paths under `scripts/` and `templates/` are
relative to the skill's folder.

- [Making template PDFs](#making-template-pdfs)
- [Making a cover page](#making-a-cover-page)

## Making template PDFs

The other direction: generate a ruled page — standup, meeting notes, weekly plan —
sized to the device so it fills the screen instead of sitting in grey bands.

```bash
python scripts/make_template.py \
    templates/standup.json -o out/standup.pdf --pages 40 --preview out/p1.png
```

Ships with `standup.json`, `meeting.json`, `weekly.json`. Write a new one by
copying a spec — blocks are `header`, `section` (styles `lines` / `checks` /
`dots` / `grid` / `box`), `row`, `rule`, `spacer`.

**The page is `445 x 594 pt`, measured from the tablet's own exports** — not
computed from the panel spec, and not A4. It is 3:4, which is the ratio of both
the rM2 and the Paper Pro, so it fills either screen edge to edge.

**The pinned toolbar floats over the page**, so the margin on its side must clear
it — about 130 px, which is 41 pt on this page. Specs say `"toolbar": "left"`
(the default), `"right"`, or `"none"`, and the generator widens the correct
margin. Getting this wrong puts your first words under the toolbar.

Two ways to use the result, and they are different things:

- **As a PDF** — supported, no device changes, but a fixed page count.
  `Add-RemarkableFile.ps1` puts it on the tablet.
- **As a real template** — unlimited pages, pickable per page, settable as a
  notebook default. `--template` emits reMarkable's own vector DSL and
  `Install-RemarkableTemplate.ps1` installs it over SSH.

  Two installers, and the choice matters:

  - `Add-RemarkableCustomTemplate.ps1` — **the supported route.** Installs it as
    a library entry, the same way methods.remarkable.com templates install. Lives
    in `/home`, survives firmware updates, syncs. Use this.
  - `Install-RemarkableTemplate.ps1` — the legacy `/usr/share` + `templates.json`
    route every older guide describes. Works, but a firmware update wipes it.

  See [templates.md](templates.md) before running either.

The generator **refuses to overflow**: a spec that needs more room than the page
body fails with the overage in points rather than quietly drawing past the bottom,
because a clipped template reads as a design choice on the device rather than a bug.

Always render `--preview` and look at it before shipping a template. Details —
grey levels for e-ink, line gaps and the spec reference — are in
[templates.md](templates.md).

Put it on the tablet with:

```powershell
pwsh -File scripts/Add-RemarkableFile.ps1 -Path .\Standup.pdf
pwsh -File scripts/Add-RemarkableFile.ps1 -Path .\*.pdf -Folder 'Templates'
```

`-WhatIf` dry-runs it. **It writes to the device, like the two template installers —
confirm with the user before running it**, and note the tablet keeps the
`.pdf` extension in the document's visible name, unlike a notebook.

To prove a template actually loaded, export it straight back: if
`/download/{guid}/pdf` returns the right page count and geometry, the device
parsed and rendered it.

## Making a cover page

The first page of a notebook is what the library shows as its thumbnail, so a bold
drawing there is how you find the right notebook without opening three. Same
generator, a `cover` block:

```bash
python scripts/make_template.py \
    templates/cover.json -o out/dev-leads.pdf \
    --title "Dev leads" --emoji "👥" \
    --template "out/Dev leads.template" --preview out/cover.png
```

A caps title at the top and **one** emoji filling the middle. Nothing else — no frame,
no band, no rules. `cover.json` is the only spec you need; override `--title` and
`--emoji` rather than copying it per notebook. A long title **wraps** over up to three
balanced lines rather than shrinking below the size where it can be read.

That austerity is the design, not laziness. The thumbnail is **118 px wide**, and at
that size a frame costs contrast, a grey title band drops the title to black-on-grey,
a stroked emoji collapses into a scribble, and a second emoji halves both. The
silhouette is what finds the notebook; the word only confirms it.

**Pick an emoji with a solid mass.** Ring shapes — compass, gear, target — all
collapse into the same dark donut and stop being distinguishable from each other,
which is the one thing a navigation aid must not do.

The emoji is drawn in **greyscale** from the font's own COLR colour layers: each
layer's outline is kept and its palette colour mapped to a grey, then given a dark
contour. Still vector, and it keeps the internal detail a flat silhouette throws away.
**Single code points only** — a ZWJ sequence like the technologist emoji has no single
glyph and comes back empty, with a note on stderr. `--icons` is an older hand-drawn library, kept but not preferred — see
[covers.md](covers.md).

**Always look at the preview at thumbnail size, not full size**, since that is where
the design either works or does not:

```python
import pymupdf
pymupdf.open("out/dev-leads.pdf")[0].get_pixmap(matrix=pymupdf.Matrix(118/445, 118/445)).save("thumb.png")
```

Install it as a template (`Add-RemarkableCustomTemplate.ps1`), then apply it to page 1
in the picker. **The PDF output is for previewing only** — an imported PDF is its own
document and cannot be merged into an existing notebook, so the template is the only
route that actually gets a cover onto a notebook's first page.

The title is drawn as **filled glyph outlines, not a `text` item**, so it is the same
Helvetica-Bold in the PDF and on the device, and a cover cannot hit the
non-integer-`fontSize` failure that renders a template blank. See
[covers.md](covers.md) for the drawing conventions before
adding an icon — the angle convention and `rrect_pts` ordering both bite.
