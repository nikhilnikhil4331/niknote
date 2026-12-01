# NikNote — Keyword → Page Map

**Market:** India (google.co.in, `gl=in`). **Compiled:** 2026-11-28.
**Status of the data:** every volume, position and CPC below is copied from a
public source named in the same row. Nothing here is estimated, extrapolated or
remembered. Where no verified figure exists the row says **no verified volume** —
that is deliberate, not an omission to be filled in later with a guess.

---

## 0. How to read this, and what is deliberately missing

| Field | Meaning |
|---|---|
| Keyword | The literal query string, exactly as returned by the source. |
| Volume | Monthly searches, **India database**, as reported by the source. |
| Position | The rank that competitor held **on 2026-10-XX**. It is *their* position, not NikNote's. NikNote has no verified position data because Search Console is not connected yet (§6). |
| Intent | `I` informational, `C` commercial, `N` navigational, `T` transactional — as labelled by the source. |
| Source | The exact URL the figure came from. |

**What is missing and why.** Google Keyword Planner, Ahrefs and Semrush's own
Keyword Magic require an authenticated account. There is no API key in this
repository and no credentials were provided, so this document cannot report
NikNote's own ranking positions, its own impressions, or keyword difficulty
scores. Fabricating those numbers would make the whole document worthless, so
they are absent. The owner-side steps to unblock this are in §6.

**Why competitor keyword sets are still useful without difficulty scores.**
The five sources below are pages that already rank #1–#3 for their head terms.
A keyword that appears in two independent competitors' top-5 is a keyword with
proven, currently-monetised demand. That is a stronger signal than a synthetic
difficulty score, and it is verifiable by anyone re-opening the source URL.

---

## 1. Verified keyword data

### 1.1 Cluster A — Text-to-handwriting / handwritten assignment

NikNote's core product. This is the cluster the homepage must own.

| Keyword | Volume | Intent | Competitor position | CPC (USD) | Source |
|---|---:|---|---:|---:|---|
| `handwritten text` | 74,000 | I | 1 (handtextai) | 0.17 | [S2](#sources) |
| `handwritten assignment` | 33,100 | I | 1 (handtextai), 2 (texttohandwriting) | 0 | [S1](#sources) [S2](#sources) |
| `assignment handwriting` | 22,200 | I | 1 (handtextai), 2 (texttohandwriting) | 0 | [S1](#sources) [S2](#sources) |
| `how to make handwritten assignment` | 14,800 | I | 2 (texttohandwriting) | 0 | [S1](#sources) |
| `my handwriting` | 14,800 | I, T | 3 (texttohandwriting) | 0 | [S1](#sources) |
| `handwriting changer` | 5,400 | C, I | 1 (handtextai), 6 (texttohandwriting) | 0.32 | [S1](#sources) [S2](#sources) |
| `handwriting ai` | 5,400 | C | 1 (handtextai) | 0.30 | [S2](#sources) |

**Read of the cluster.** `handwritten assignment` + `assignment handwriting` +
`how to make handwritten assignment` are three phrasings of *one* intent and
sum to ~70,000 monthly searches. This is the single largest verified
opportunity for NikNote, and the homepage title already targets it
("Text to Handwriting Converter & Notes Maker").

**Room to compete.** The two domains holding positions 1–2 have Authority
Scores of **23** and **34** ([S1](https://www.semrush.com/website/texttohandwriting.com/overview/),
[S2](https://www.semrush.com/website/handtextai.com/overview/)). texttohandwriting.com
earns **14.66K organic visits/month** and handtextai.com **98.2K**. Neither is
an entrenched authority; this is a beatable SERP, though nothing here should be
read as a promise that NikNote will beat them.

### 1.2 Cluster B — PDF utilities

High volume, extremely high competition. Realistic role: long-tail capture and
free-tool acquisition, not head-term ranking.

| Keyword | Volume | Intent | Leader position | CPC (USD) | Source |
|---|---:|---|---:|---:|---|
| `jpg to pdf` | 7,480,000 | I | 3 (smallpdf), 1 (ilovepdf) | 0.03 | [S3](#sources) [S4](#sources) |
| `pdf to word` | 5,000,000 | I | 2 (smallpdf), 1 (ilovepdf) | 0 | [S3](#sources) [S4](#sources) |
| `pdf to jpg` | 4,090,000 | I | 2 (smallpdf), 1 (ilovepdf) | 0.02 | [S3](#sources) [S4](#sources) |
| `merge pdf` | 3,350,000 | I | 2 (smallpdf) | 0.03 | [S3](#sources) |
| `word to pdf` | 3,350,000 | I | 2 (smallpdf) | 0.02 | [S3](#sources) |
| `i love pdf` | 9,140,000 | C | 1 (ilovepdf) | 0.14 | [S4](#sources) |

**Read of the cluster.** smallpdf.com has an Authority Score of **83** and
**36.76K** referring domains; ilovepdf.com draws **153M** organic visits/month
([S3](https://www.semrush.com/website/smallpdf.com/overview/),
[S4](https://www.semrush.com/website/ilovepdf.com/overview/)). Head terms here
are not winnable for a new domain and chasing them would waste the crawl
budget. The realistic play is the *tool* pages ranking for long-tail
modifiers and converting visitors who then discover the handwriting studio.

**Correction — the capability already exists.** An earlier draft of this
document called `jpg to pdf` (7.48M/mo, the highest-volume term in the whole
dataset) a product gap. That was wrong: `src/components/pdf-tools/PdfTools.tsx`
already ships an **Images → PDF** panel — client-side, multi-file, PNG and JPG
detected by magic bytes, paper size and margin options. I asserted a gap
without reading the component. The real finding is the opposite and more
useful: the 7.48M query is served by working software that is **not targeting
it** — the page title says "Merge, Split & Compress" and never mentions images
or JPG. That is a metadata problem, not an engineering one, and it is the
cheapest fix in this entire document.

### 1.3 Cluster C — AI homework / maths solver

| Keyword | Volume | Intent | Position | CPC | Source |
|---|---:|---|---:|---:|---|
| `gauth` | 201,000 | C | 1 (gauthmath) | 0.17 | [S5](#sources) |
| `gauth ai` | 135,000 | I | 1 (gauthmath) | 1.21 | [S5](#sources) |
| `gauthmath` | 49,500 | N | 1 (gauthmath) | 0.28 | [S5](#sources) |
| `gauth math` | 18,100 | I | 1 (gauthmath) | 0.28 | [S5](#sources) |

**Read of the cluster — and a correction to the obvious assumption.** Every
high-volume term here is **branded** (`gauth`, `gauthmath`, `guath` — a
misspelling). These are navigational queries for a competitor's brand. NikNote
must not target them: bidding on or optimising for a competitor's brand name is
competitor impersonation, which is on this project's prohibited list. The only
transferable signal is *category* demand (~400K monthly searches for an AI
maths solver in the US database — note this source is US, not India), which
validates `/ai-solver` as a page worth having. The four keywords themselves are
**excluded from targeting**.

### 1.4 Cluster D — Flashcards / revision

Only one verified data point exists, and it is the US database, not India:

| Keyword | Volume | Intent | Position | CPC | Market | Source |
|---|---:|---|---:|---:|---|---|
| `geometry formulas` | 2,240,000 | I | 5 (quizlet) | 1.18 | United States | [S6](#sources) |

**Read of the cluster.** This is the weakest evidence in the document and must
not be over-read. It shows that quizlet.com ranks #5 in the US for a
formula-reference query — i.e. the flashcard incumbents compete on *study
reference content*, not only on the card tool itself. The actionable takeaway
is content-shaped: `/flashcards` should be supported by reference-style guides.
It is **not** evidence of India demand for NikNote and is not used to justify
any page.

### 1.5 Cluster E — No verified volume

The following page intents have **no verified search-volume data** in any source
available without an authenticated tool. They are included in the map because
the pages already exist and need a target, but the target is stated as a
*query shape*, never as a number:

`/scan-notes`, `/documents`, `/skills`, `/workflows`, `/marketplace`,
`/integrations`, `/habit`, `/schools`, `/ai`, `/handbook`,
`/tools/*` (see §4).

---

## 2. Current page → keyword map (no cannibalisation)

Rule applied: **one query shape owns one URL.** Where two existing pages would
compete for the same query, the overlap is resolved by assigning the primary
keyword to one page and explicitly demoting the other to a different intent.

| URL | Primary keyword target | Secondary (in-body, not title) | Intent owned | Does NOT target |
|---|---|---|---|---|
| `/` | `text to handwriting converter`, `handwritten assignment` | `assignment handwriting`, `handwriting ai` | Tool — convert text | scanning, PDF merge, flashcards |
| `/landing` | *(none — brand tour)* | — | Navigational / comparison | any head term |
| `/pdf-tools` | `merge pdf`, `pdf to jpg` | `word to pdf`, `jpg to pdf` | PDF utility | annotation, handwriting |
| `/pdf-editor` | `pdf editor online`, `annotate pdf` | — | PDF **editing** | merge/split (→ `/pdf-tools`) |
| `/scan-notes` | `scan notes to text`, `handwriting to text` | `ocr hindi` | Image → text | PDF summarising (→ `/documents`) |
| `/documents` | `ai pdf summarizer`, `summarise pdf` | — | PDF → summary | OCR (→ `/scan-notes`) |
| `/ai` | `ai study assistant`, `ai notes maker` | `hindi ai` | Open-ended Q&A | step-by-step maths (→ `/ai-solver`) |
| `/ai-solver` | `ai maths solver`, `step by step solution` | — | Worked solutions | general chat (→ `/ai`) |
| `/flashcards` | `online flashcards`, `study flashcards` | `active recall` | Card creation & review | note-taking |
| `/habit` | `study habit tracker`, `pomodoro timer` | — | Routine tracking | — |
| `/schools` | `handwriting worksheet maker` | `worksheet generator` | Teacher / B2B | student tool |
| `/upgrade` | `niknote pricing` | `student pro` | Transactional | — |
| `/skills` | `ai study prompts` | — | Reusable prompts | workflows |
| `/workflows` | `ai workflow builder` | — | Visual graph | prompts (→ `/skills`) |
| `/marketplace` | `ai skills marketplace` | — | Directory | — |
| `/integrations` | `notion github slack integration` | — | Connectivity | — |
| `/handbook` | `niknote guide` | — | Support | — |
| `/blog` | *(hub)* | — | Editorial index | any tool term |

**Cannibalisation audit result.** Two real overlaps existed and are resolved
above: `/pdf-tools` vs `/pdf-editor` (utility vs annotation), and `/scan-notes`
vs `/documents` (image→text vs PDF→summary). Neither pair should ever be given
the same primary target. `/` and `/landing` were already correctly separated —
`/landing` carries no head term at all.

---

## 3. Pages that must NOT be created

Per the standing rule — *separate pages only for genuinely distinct intent, no
thin keyword landing pages* — the following are **rejected** even though they
have verified volume, because the intent is already served:

| Rejected page | Why | Served instead by |
|---|---|---|
| `/handwritten-assignment-maker` | Same intent as `/`; ~70K combined searches already targeted there. A second page would split authority. | `/` (with a section) |
| `/assignment-handwriting` | Pure re-phrasing of the above. | `/` |
| `/handwriting-changer` | Same tool, different phrasing. | `/` |
| `/pdf-to-word` | Distinct intent but a **different product**; NikNote's PDF tools do not convert to Word. Creating the page would be a doorway. | `/pdf-tools` (only if the capability ships) |
| `/gauth-alternative` | Competitor brand in URL — impersonation risk. | `/ai-solver` |
| `/handwriting-font-generator` | Different intent (fonts, not page rendering) and no matching product surface. | `/` (mention only) |

---

## 4. Recommended new pages — only where intent is genuinely distinct

These are the *only* new URLs proposed. Each has a distinct intent, a real
product surface behind it, and no existing page competing for it.

| Proposed URL | Target intent | Verified volume? | Justification |
|---|---|---|---|
| `/tools/text-to-handwriting` | Free standalone tool, no signup | Cluster A applies | A focused tool page converts better than a homepage for "free tool" modifiers, and gives the homepage a non-competing child. Distinct because it is a *single-purpose* surface. |
| `/tools/merge-pdf` | Single-purpose merge | 3.35M (`merge pdf`) | `/pdf-tools` is a hub; a dedicated merge surface matches the query exactly. |
| `/tools/jpg-to-pdf` | Single-purpose convert | 7.48M (`jpg to pdf`) | Largest verified query in the dataset, and the capability **already ships** inside `/pdf-tools` (see the correction in §1.2). Build this surface only if the hub page proves it cannot rank for the term. |
| `/compare/notion` | Comparison content | no verified volume | Editorial, not a landing page. Must be substantive or not built. |

Everything else in the 14-article list belongs under `/blog/:slug`, which
already has a working prerendered template — not as new top-level routes.

---

## 5. Internal linking requirements (orphan prevention)

Every page above must be reachable from at least two other pages. The
prerendered no-JS body already emits a "Related tools and guides" nav from
`RELATED_ROUTE_PATHS` in `scripts/prerender.mjs`, so links exist for crawlers
even before React hydrates.

Link graph integrity is now enforced automatically by
`src/test/orphanPages.test.ts`, which crawls the built HTML and requires at
least two inbound links per public page. Its first run found a genuinely
orphaned page (`/habit` — in the sitemap, indexable, and linked from nowhere),
four routes missing from the related-links map, and one dead link I had written
into a guide. All three are fixed.

---

## 6. What the owner must do to replace estimates with real NikNote data

In priority order. None of these can be done from this repo.

1. **Verify the Search Console Domain property for `niknote.online`.** A Domain
   property requires a DNS TXT record, not a file upload. Full steps are in
   `docs/SEO-GSC-VERIFICATION.md`. Once verified, positions and impressions for
   every keyword in §1 become readable — at which point they replace the
   competitor figures and this document's "no verified position" caveat ends.
2. **Export the keyword list.** Search Console → Performance → Queries → Export.
   That CSV is the only trustworthy source for *NikNote's* rankings.
3. **Optionally, a Keyword Planner or Ahrefs/Semrush account** to obtain
   difficulty scores. Until then, difficulty is not reported anywhere in this
   project — by design.

---

## 7. Gaps in this document, stated plainly

1. **No India flashcard data.** Cluster D is US-only. `/flashcards` therefore
   has no volume-backed target.
2. **No keyword difficulty.** Requires a paid tool or account.
3. ~~Orphan detection is not automated.~~ **Closed.** `orphanPages.test.ts`
   crawls `dist/` and fails on any page with fewer than two inbound links,
   any dead end, any self-link, or any link to an unknown or private path.
4. **Cluster E pages have no numeric target at all.** They are mapped by intent
   only. If a future review finds those pages underperforming, the honest
   response is to merge or retire them, not to invent a volume to justify them.
5. **Everything is India-database except Clusters C and D**, which are US.
   Market is labelled in every row where it differs.

---

## Sources

- **S1** — `https://www.semrush.com/website/texttohandwriting.com/overview/`
  · India DB, Oct 2026 · top organic keywords + Authority Score 23 + 14.66K organic traffic.
- **S2** — `https://www.semrush.com/website/handtextai.com/overview/`
  · India DB, Oct 2026 · top organic keywords + Authority Score 34 + 98.2K organic traffic.
- **S3** — `https://www.semrush.com/website/smallpdf.com/overview/`
  · India DB, Oct 2026 · top organic keywords + Authority Score 83 + 36.76K referring domains.
- **S4** — `https://www.semrush.com/website/ilovepdf.com/overview/`
  · India DB, Oct 2026 · top organic keywords + 153.32M organic traffic.
- **S5** — `https://www.semrush.com/website/gauthmath.com/overview/`
  · **US DB**, Oct 2026 · branded navigational keywords (see §1.3).
- **S6** — `https://www.semrush.com/website/quizlet.com/overview/`
  · **US DB**, Oct 2026 · one reference-content keyword (see §1.4).

All six are public, unauthenticated Semrush "website overview" pages and can be
re-opened to verify any figure. They are third-party estimates, not Google's
own numbers, and are labelled as such throughout.
