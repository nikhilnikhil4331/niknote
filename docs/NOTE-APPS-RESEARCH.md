# How the best note apps are built — and what NikNote took from each

Research note, 28 November 2026. Sources are the vendors' own engineering
writing and documentation; every claim below is tied to a feature that exists
in this repository, or to one this note explicitly says we did **not** copy.

The user's ask was: study what Notion, Apple Notes and Samsung Notes actually
build, learn how they implement it, and implement at that level. What follows
is the study, then the decisions.

---

## 1. Notion — the block model

**What they built.** Every element is a block: a type, a payload, a parent.
A page is a tree of blocks, rendered recursively. Text inside a block is a
sequence CRDT — they wrote publicly about moving from operational transform to
a Replicated Growable Array with Peritext-style range annotations for bold and
links. Splitting a paragraph is a *text-slice* operation: the paragraph's
sequence is cut in two and the second half becomes a new block's sequence. The
block tree itself is ordered by the server, because moves and reparenting are
structural and rare.

**Why the split matters.** Character-level concurrency is a different problem
from "did this move above that". Solving both with one mechanism produces a
data structure that is bad at both. Their text is CRDT, their tree is not.

**What NikNote has.**

- `src/types/block.ts` — `BlockType` covers text, headings, lists, todos,
  quotes, callouts, code, toggle, image, video, audio, bookmark, embed,
  equation, mermaid, table, chart, column, synced, ai-generated, pdf, file,
  breadcrumb, table_of_contents, mention, comment, flashcard — plus the two
  added this week, `sketch` and `sticky`.
- `src/components/editor/NotionEditor.tsx` renders it as a recursive list with
  a slash-command table (`SLASH_COMMANDS`) and per-block context menus.
- The editor is a **local-first flat block array**, synchronised as a whole
  document. That is the honest difference: we do not have a collaborative CRDT,
  and pretending otherwise would be worse than saying so.

**What we deliberately did not copy.** A CRDT. Two users editing one note at the
same time is not a NikNote use case yet; the cost is a data model, a server
protocol and a re-implementation of every block operation. If it becomes one,
the right move is Notion's shape exactly: sequence CRDT for text, server order
for structure.

---

## 2. Apple Notes — ink, and search across it

**What they built.** Notes is built on PencilKit: strokes are cubic uniform
B-splines with force and azimuth, stored as geometry, not pixels. In iOS 27
Apple opened `PKStrokeRecognizer` to third-party apps, and the three APIs it
exposes are the whole design of searchable ink:

1. `recognizedText()` — the single best reading of a drawing.
2. `indexableContent` — **all** candidate readings, concatenated, because
   ambiguous handwriting should still be findable either way.
3. `search()` — where a word appears, with bounds, so the match can be
   highlighted on the drawing.

That third one is the part people notice. Recognition runs on-device, works
offline, and supports 29 languages; the version number on the recogniser exists
so an app can decide to rebuild a stale index.

**What NikNote has.**

- `src/components/editor/SketchPad.tsx` — strokes as normalised polylines
  (`SketchStroke.points` is a flat `[x0,y0,x1,y1,…]` array in 0..1 space), with
  colour, width and a `kind` for highlighter. Same core decision as PencilKit:
  **geometry, not bitmap**, so a drawing can be undone a stroke at a time,
  re-coloured, scaled, and stored compactly.
- Undo/redo/clear operate at stroke level. The eraser removes the nearest
  stroke within a touch radius, which keeps the payload a list — the same
  reason Apple slices strokes rather than rasterising them.
- `readOnly` mode renders the same data as an image for print and preview.

**What we have not built yet.** Handwriting recognition. The browser has no
equivalent of `PKStrokeRecognizer` without a model download, and shipping a
half-working OCR would be worse than a good drawing pad. The shape for it is
already recorded here: recognise on demand, store *all* candidate readings in
the note's search text, and keep bounds so a hit can be highlighted.

---

## 3. Samsung Notes — PDF as a first-class page

**What they built.** Samsung Notes imports a PDF and treats it as note pages you
can write on, with a floating toolbar; it exports back to PDF, Word, PPT and
images. Handwriting converts to text with **align and straighten** — a separate
pass that tidies geometry rather than re-reading it. Audio bookmarks attach
sound to a position. Note covers give a list something to recognise at a glance.
Galaxy AI adds summarise, auto-format, transcript and translate.

**What NikNote has, and where it differs.**

- PDFs are read as **text**, through `src/lib/pdfPipeline.ts`: per-page
  extraction, a scan/written classifier, OCR with a content-hash cache, and a
  per-page retry so one bad page does not fail the document.
- The output is not an annotated PDF — it is a **walkthrough**:
  `src/lib/study/analyse.ts` + `src/lib/study/diagrams.ts` turn the pages into
  a digest, up to five diagram kinds, and a narrated script with pause points.
- That video can be kept inside the note as blocks, and a diagram can be
  seeded into a sketch block to annotate by hand
  (`src/components/editor/StudyPanel.tsx`).

The difference is deliberate. Samsung's PDF is a page you write on; NikNote's
PDF is a lesson you can watch and then write around. Both are honest uses of the
same input.

**What we took directly.** The idea that the PDF, the notes about it and the
drawing of its diagram belong in one document. Samsung solved that by making
the PDF a page type; we solved it by making the walkthrough an insertable block
set.

---

## 4. The three things all four apps agree on

1. **Ink is geometry.** PencilKit stores splines; Samsung stores stroke paths;
   Freeform and Notes share the same model. A bitmap is the one thing none of
   them ship.
2. **A note is a tree of typed blocks, not a rich-text string.** Notion makes
   the tree explicit; Apple and Samsung hide it behind fixed page types, but the
   storage is still typed (text block, drawing block, scan block, audio block).
3. **Search reaches inside everything.** Apple indexes handwriting; Notion
   indexes every block property; Samsung indexes converted text. A note app
   whose search only sees typed text loses the half of the note that was drawn
   or scanned.

NikNote matches 1 and 2. For 3 it indexes text and the text extracted from
PDFs, and the drawing is a known gap with a recorded design (above).

---

## 5. What this produced in the code

| Decision | Where | Why |
| --- | --- | --- |
| Strokes, not pixels | `types/block.ts` `SketchStroke`, `editor/SketchPad.tsx` | undo per line, re-colour, small payload, resolution-independent |
| Normalised 0..1 coordinates | `SketchPad.toSvgPoints`, `nearestStroke` | the same drawing at phone and desktop width, no re-encode |
| Pointer Events only | `SketchPad` handlers | pen, finger and mouse as one path; `touch-action:none` on the board |
| Diagram frames built only when supported | `lib/study/diagrams.ts` | a timeline with no dates is a lie the reader trusts |
| Per-frame narration | `analyse.narrateFrame` | reading labels aloud is not explaining a diagram |
| One sticky store, three surfaces | `lib/stickies.ts`, `components/stickies/StickyWall.tsx` | a thought made in the playground must be on the home screen |
| PDF → blocks, not a separate page | `editor/StudyPanel.tsx` | the step where the reader copies between screens is where the feature dies |

---

## Sources

- Notion, "How Notion handles concurrent editing with CRDTs" —
  notion.com/blog/how-notion-handles-concurrent-editing-with-crdts
  (RGA sequence CRDT, Peritext annotations, text slices and search labels).
- Apple Developer, WWDC26 "Read between the strokes with PencilKit" —
  developer.apple.com/videos/play/wwdc2026/203/ (`PKStrokeRecognizer`:
  `recognizedText`, `indexableContent`, `search`; spline strokes; 29 languages,
  on-device).
- heise online, "iPadOS 27: Apple opens handwriting recognition for third-party
  apps" — heise.de/en/news/iPadOS-27-Apple-opens-handwriting-recognition-for-third-party-apps-11349267.html
  (on-device recognition, version number for index rebuilds).
- Samsung, "Import and export PDFs with Samsung Notes" and "Use Note Assist
  with Galaxy AI" — samsung.com support answers ANS10004548 / ANS10000941
  (PDF import as editable pages, export to PDF/DOC/PPT, handwriting convert +
  align, Note Assist summarize/format/translate).
- Wikipedia, "Samsung Notes" — en.wikipedia.org/wiki/Samsung_Notes
  (audio bookmarks, OneNote sync, Note Covers, Galaxy AI toolset).
- Scrimba, "How to Turn a PDF into a Video [2026]" and Clevera's 2026 survey —
  the competitive bar for PDF→video includes diagrams drawn from the document,
  transcript review before rendering, captions, and human-paced scenes.
  We match the diagram and scene-rate parts; transcript editing is not built.
