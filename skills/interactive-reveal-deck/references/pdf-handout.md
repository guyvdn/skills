# PDF handout

Serve the deck, then print `http://localhost:8081/index.html?print-pdf` with
headless Chrome (`--print-to-pdf`) — `agent-browser pdf` is US Letter only.
One page per slide (`pdfSeparateFragments: false`). Accents are stamped per
slide, toolbars are hidden, and every widget with a `showAll()` exports
**finished**, so the handout needs no duplicate static slides. A widget
without one exports in its reset state — give it a `showAll()` rather than a
copy slide.
