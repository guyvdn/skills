---
name: remarkable
description: 'Reads, transcribes and summarizes handwritten reMarkable notebooks, and makes templates and cover pages for the tablet. Use when the user asks what is on their reMarkable, what they wrote in a notebook, to transcribe or OCR handwriting, summarize a notebook, pull action items, decisions or open questions out of handwritten meeting notes, search across notebooks, or export one to PDF or Markdown; when the tablet is plugged in but unreachable (10.11.99.1 times out, often behind a VPN); or when asked to make a reMarkable template (standup, meeting, weekly), a notebook cover, or to put a PDF on the tablet. Covers the USB web interface and the cloud (rmapi), rasterising for vision OCR, and the transcription honesty rules.'
compatibility: 'Windows, PowerShell 5.1+ (7+ preferred, for -NoProxy). USB transport needs reMarkable software 3.x with the USB web interface enabled; .rmdoc export needs 3.9+. Cloud transport needs Go and a reMarkable Connect subscription. Page rendering needs Python 3.9+ with pymupdf.'
metadata:
  version: "1.0.0"
---

# reMarkable notebooks: fetch, transcribe, summarize

Handwritten pages are not text anywhere in the pipeline. The tablet stores strokes,
exports strokes, and the PDF contains strokes. **The OCR step is your own vision** —
you read rendered page images. There is no OCR binary in this skill and none is wanted:
handwriting is exactly the case where a general vision model beats Tesseract and friends.

The pipeline:

```
tablet ──► PDF ──► per-page PNG ──► you read them ──► transcript.md + summary.md
        (1)     (2)              (3)                (4)
```

Paths under `scripts/` are relative to this skill's folder: run them by full path, or from
that folder. Output paths (`out/...`) are relative to the current directory.

## About to… → read

| About to… | Read |
|---|---|
| Pick or fix a transport (USB web interface, rmapi cloud) | [references/transports.md](references/transports.md) |
| The tablet is plugged in but unreachable, or a script fails | [references/troubleshooting.md](references/troubleshooting.md) |
| Rasterise a notebook with extended (very tall) or landscape pages | [references/rasterising.md](references/rasterising.md) |
| Read the pages, write the transcript and `summary.md` | [references/reading-pages.md](references/reading-pages.md) |
| Find which notebook mentions something (no search over ink) | [references/reading-pages.md](references/reading-pages.md#searching-across-notebooks) |
| Make a template PDF or a cover page, or put a PDF on the tablet | [references/making-templates-and-covers.md](references/making-templates-and-covers.md) |
| Write a template spec, or install a template (`--template`, the vector DSL) | [references/templates.md](references/templates.md) |
| Draw or change a cover (emoji, title glyphs, icons) | [references/covers.md](references/covers.md) |

## 1. Get the document list

```powershell
pwsh -File scripts/Get-RemarkableDocs.ps1
pwsh -File scripts/Get-RemarkableDocs.ps1 -Match 'sprint' -DocumentsOnly -Json
```

`-Transport auto` (default) tries the USB web interface first, then the cloud.
**Prefer USB and say so when it is not available**: over USB the *tablet* renders the
PDF, so pens, colours, highlighters, template backgrounds and annotations on imported
PDFs all come out exactly as they look on the device. rmapi rasterises the strokes
itself and the result is legible but noticeably less faithful. See
[references/transports.md](references/transports.md).

If nothing is reachable, work through
[references/troubleshooting.md](references/troubleshooting.md) before falling back —
"unreachable" is usually routing or a settings toggle, not a broken transport.

## 2. Export the notebook

```powershell
# one notebook
pwsh -File scripts/Export-RemarkableDoc.ps1 `
    -Name 'Architecture notes' -OutFile out/architecture/source.pdf

# a whole folder — one bad notebook does not abandon the rest
pwsh -File scripts/Export-RemarkableDoc.ps1 `
    -Folder 'Archive/Project X' -OutDir out/_source -SkipExisting
```

`-Name` matches the full path first, then falls back to a substring match, and
**refuses ambiguity** rather than guessing which notebook the user meant. Pass `-Id`
(from step 1) when a name is genuinely duplicated across folders.

`-Folder` flattens the tree below that folder into `-OutDir`, sanitising each title
into a legal filename. `-SkipExisting` makes it resumable.

On-device rendering of a 100-page notebook takes minutes. The default timeout is 600s;
do not shorten it and then report a timeout as a failure.

## 3. Rasterise to pages

```bash
python scripts/pdf_to_pages.py out/architecture/source.pdf \
    --out out/architecture/pages --dpi 150
```

Writes `page-001.png`, … and `manifest.json`. **Read the manifest first.** Every page
carries a `text` field and a `has_text_layer` flag:

- `has_text_layer: true` — the page has a real text layer (Type Folio typing, or the
  body text of an imported PDF the user annotated). **Use that text verbatim.** Only
  look at the image for handwritten margin notes and diagrams on top of it.
- `has_text_layer: false` — handwriting. Read the PNG.

This saves both money and mistakes: never re-transcribe by eye what is already text.

Cost is real and scales with pixel area — doubling `--dpi` quadruples the tokens per
page. Defaults are `--dpi 150` (≈2–3k tokens/page) and a 60-page ceiling.
For a first pass on a long notebook, `--dpi 110 --gray` is a third of the cost and
usually still legible; re-render only the pages that were not.

Pages much taller than wide (extended pages) are sliced into strips that must all be
read, and sideways pages need re-rendering: see
[references/rasterising.md](references/rasterising.md).

## 4. Read the pages

Read the PNGs **in page order** and in batches of about 5–10. Batching matters:
handwriting is far easier to read once you have seen a few pages of the same hand, and
a term that is illegible on page 9 is often written clearly on page 3.

The transcription rules are not optional — they are what makes the output trustworthy.
Read [references/reading-pages.md](references/reading-pages.md) before the first batch.
The short version:

- **Never invent text.** Unreadable words are `[illegible]`, uncertain ones are
  `[best guess?]`. A confident wrong transcription of someone's own notes is worse
  than a gap, because they cannot tell it is wrong.
- Sketches, diagrams, tables and arrows get **described**, not transcribed.
- Preserve structure the user drew: boxes, indentation, arrows between ideas,
  circled or starred items, strikethroughs (they mean "dropped", keep them marked).
- Keep the original language. Dutch notes stay Dutch in the transcript; put the
  summary in the language the user asked in.

## 5. Write the output

Default layout, under `out/NOTEBOOK/` (as in the examples above) unless the user names a
place:

```
source.pdf        the export, kept so nothing has to be re-fetched
pages/            PNGs + manifest.json
transcript.md     page by page, with "## Page N" headings
summary.md        the deliverable
```

Structure `summary.md` as in
[references/reading-pages.md](references/reading-pages.md#the-summarymd-structure): themes,
decisions, actions and open questions, each with page numbers.

## Notes and limits

- The tablet's own **Convert to text** (select strokes → Convert) is excellent but is
  a manual, on-device action. It cannot be scripted, over either transport. When a
  user wants a permanent typed copy of one page, that is the better tool — suggest it.
- `VissibleName` is the tablet's own spelling of the title field. Not a typo to fix.
- The USB web interface is unauthenticated on a link-local network; anything on
  that subnet can read every notebook while it is enabled.
- **Three scripts write to the tablet** — `Add-RemarkableFile.ps1` (uploads a
  document), `Add-RemarkableCustomTemplate.ps1` and `Install-RemarkableTemplate.ps1`
  (install a template over SSH). Everything else is read-only. **Confirm with the
  user before running any of the three.** There is no delete endpoint on the web
  interface — documents have to be removed on the device by hand.
