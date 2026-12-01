# NikNote — SEO, Search Visibility & Website Transformation

**Delivery report.** Branch `arena/48647f84-niknote`, based on `3d85486`.
Every claim below is either verified in the repo, verified against the built
output, or explicitly marked as blocked with the reason.

---

## 1. What was actually wrong

The audit found five real defects. None of them were cosmetic.

| # | Defect | Impact |
|---|---|---|
| 1 | **42 private routes were served an `index, follow` shell.** The prerender step only wrote documents for public routes; everything else fell through to the SPA fallback, which carries the homepage's meta. `/admin/seo`, `/login`, `/payment`, `/account` and 38 others were crawlable. | Private and transactional pages could be indexed. |
| 2 | **11 public routes prerendered to a ~385-character body** — a heading, one description, and three links. `/privacy` was 338 chars. | The exact shape Google treats as thin. |
| 3 | **`/habit` was a complete orphan** — in the sitemap, marked indexable, and linked from no page at all. `/integrations`, `/marketplace` and `/workflows` each had one inbound link. | Unreachable pages cannot rank. |
| 4 | **Brand palette drift in two encodings.** The guard only grepped hex, so 95 off-palette tokens survived in `rgb()` notation and 6 in the bare-HSL token layer. Built CSS carried the retired palette long after the hex check went green. | Invisible inconsistency across the product. |
| 5 | **The no-JS homepage headline did not match the real one.** Prerender said "Turn typed text into handwritten notes"; the hero renders "Type it. Write it. Make it yours." | Crawlers indexed copy no user has ever seen. |

A sixth was found while writing content: a `/blog` guide linked to
`/tools/text-to-handwriting`, which does not exist.

---

## 2. What shipped

### Technical SEO

- **Centralised registry** (`src/lib/seoConfig.ts`) — already present; verified
  for 21 indexable routes, with no duplicate titles or descriptions and
  self-referential canonicals on every one.
- **Real noindex documents for 42 private routes.** `NON_INDEXABLE_ROUTES` is
  now exported and the prerender step writes an actual document for each, so a
  private page never inherits the homepage meta. Build output went 38 → 80
  HTML files.
- **Prerender content depth.** Added route guides for 11 thin pages. The
  thinnest page is now **641 characters** (was 338); no public route is under
  600. All copy is factual and hedged — no capability, ranking or outcome is
  asserted that the product does not have.
- **Crawl files:** `robots.txt` (already correct), `sitemap.xml` (21 + 12
  articles, verified against the registry), and a new `llms.txt`.
- **`llms.txt`** is generated at build time from the same registry the sitemap
  comes from, so it cannot drift. 21 public pages, zero private paths.

### Keyword research

`docs/SEO-KEYWORD-MAP.md`. Five competitor keyword sets from public Semrush
overview pages — every volume, position and CPC carries its source URL.

Headline findings:

- `handwritten assignment` **33,100** + `assignment handwriting` **22,200** +
  `how to make handwritten assignment` **14,800** — three phrasings, one
  intent, ~70K/mo, India. This is the homepage's cluster and it is already the
  homepage's title.
- The two domains holding positions 1–2 there have **Authority Scores of 23 and
  34**. Not an entrenched SERP.
- `jpg to pdf` is **7.48M/mo** and NikNote has no JPG→PDF capability. Flagged
  as a product gap rather than mapped to a page that cannot serve it.
- `gauth` / `gauthmath` (~400K/mo) are **branded navigational** queries.
  Explicitly excluded — optimising for a competitor's brand is impersonation.

**What is not in the document, deliberately:** NikNote's own positions,
impressions, and keyword difficulty. All require Search Console or a paid tool.
Inventing them would invalidate the whole file.

### Search Console

`docs/SEO-GSC-VERIFICATION.md`. Nameserver lookup first (because adding a TXT
record at the wrong provider silently does nothing), then exact per-provider
field values for Cloudflare, Vercel, GoDaddy, Namecheap, Hostinger and
BigRock, then the `dig` command to confirm propagation **before** pressing
Verify, then sitemap submission and URL Inspection checks.

### Admin dashboard

`/admin/seo`, gated by the existing `has_role('admin')` RPC — the same check
the current admin panel uses. It shows registry audits, duplicate/length
checks, and a browser-side live crawl check that fetches each public URL and
confirms the response already contains the expected title and canonical.

It shows **no impressions, clicks, CTR, average position or traffic figures**,
because there is no Search Console or Analytics API wiring. The page says so
in a sentence and links out to the real sources. Inventing numbers would have
been worse than omitting them.

### Brand

The master logo artwork is now the single mark everywhere.

- **Colours sampled, not guessed:** ink `#100C0A`, coral `#FF8884`, ivory
  `#FFFDF5`, blue `#3285ED`, sun `#FFDF72`.
- **`markPaths.ts` is generated** from `public/brand/niknote-mark.svg` by
  `scripts/sync-brand-mark.mjs`, and `BrandMark` renders it. Before this, the
  component had its own hand-maintained copy of the mark — the standard way a
  header logo and a favicon drift apart.
- 11 PWA icons, 2 maskable, Apple touch icon, a 16/32/48 `favicon.ico`, and a
  1024 px transparent master, all rebuilt from the source artwork.
- `og-image.jpg` regenerated from the real mark.
- **346 stale tokens canonicalised** across hex and `rgb()` notation. Built
  CSS now contains zero occurrences of the retired palette in either encoding.

### Regression coverage

Three new suites, all reading real output rather than source:

| Suite | What it proves |
|---|---|
| `seoRegression.test.ts` (13) | Prerendered titles, canonicals, **visible body content**, sitemap↔registry parity, noindex coverage, secret scan of every built HTML file. |
| `orphanPages.test.ts` (6) | Internal link graph crawled from `dist/`: ≥2 inbound links, no dead ends, no self-links, no links to private paths, articles reachable from `/blog`. |
| `llmsTxt.test.ts` (7) | Every public route listed exactly once, no private path leaked, no unverifiable claims. |

Plus the existing `brandConsistency.test.ts`, upgraded from 13 to **14** tests:
it now checks the palette in **three encodings** (hex, `rgb()`, bare HSL) and
verifies `markPaths.ts` matches the SVG path-for-path.

**Suite: 937 tests / 96 files. Typecheck clean. Build: 80 routes.**

---

## 3. Blocked — owner action required

Each of these is impossible from the repository. No credential for any of them
exists in this codebase, and none should.

| Task | Blocker | Owner steps |
|---|---|---|
| Search Console verification | DNS control | `docs/SEO-GSC-VERIFICATION.md` §1–§3 |
| Real ranking / impression data | Same | Export Queries CSV after verification |
| Keyword difficulty | Paid tool account | Keyword Planner or Ahrefs/Semrush |
| Core Web Vitals field data | Needs ~28 days of traffic | Read in Search Console after that |
| Backlink outreach | Requires sending from the owner's identity | Materials are in §4; **no auto-submissions were made** |

**On Core Web Vitals specifically:** targets were LCP ≤ 2.5 s, INP ≤ 200 ms,
CLS ≤ 0.1. This sandbox has no browser — Chromium cannot be downloaded here —
so no Lighthouse or CrUX measurement was possible. What *was* done is
structural: marketing routes are prerendered to real HTML (so LCP is text, not
a hydration gate), fonts are self-hosted with `font-display: swap`, heavy
libraries are split away from first paint, and images carry dimensions. Claiming
a measured score would be fabrication; the honest statement is that the
architecture is built for those targets and the numbers must be read from
Search Console or PageSpeed Insights after deploy.

---

## 4. Ethical link building — materials only

Nothing was submitted, posted, or auto-created anywhere. The following are
drafts the owner can send from their own identity.

**Assets that exist and are worth citing:** the free handwriting tool, the free
PDF tools, and — most citable — the fact that the site publishes which
integrations *do not* work yet. That kind of honesty is what actually earns
editorial links in the Indian edtech review space.

**Where a link is plausible:**

1. **Comparison pieces.** "Notion alternative for Indian students" already
   exists as a blog post; it is the natural asset for roundup inclusion.
2. **Teacher/educator communities.** `/schools` targets worksheet making. A
   genuine post in a teacher forum about building worksheets is legitimate;
   drive-by link dropping is not.
3. **Open-source credit.** The handwriting faces are SIL OFL. If any subset
   tooling is published, upstream contribution is a real link source.

**Do not:** buy links, join PBNs, mass-submit to directories, or generate
"top 10 tools" listicles that include NikNote. All are on the prohibited list.

---

## 5. Roadmap

### Phase 1 — now (done in this branch)
Crawlability, noindex correctness, prerender depth, keyword map, llms.txt,
orphan automation, brand unification.

### Phase 2 — first 30 days
Owner verifies the Domain property and submits the sitemap. Read the first
impressions. **Do not create new pages** until Search Console shows which
existing pages get impressions — the keyword map already rejects six proposed
pages as duplicate intent, and that instinct should not be overridden before
there is data.

Add the one product gap the data actually justifies: JPG/PNG → PDF, behind
`/pdf-tools` first (a 7.48M/mo query with no matching capability today).

### Phase 3 — 30–60 days
With impression data, promote the two or three pages that are ranking at
positions 8–20 by strengthening them rather than creating siblings. Add
`/tools/text-to-handwriting` as a standalone surface **only if** the homepage
is being diluted by the "free tool" modifiers.

### Phase 4 — 60–90 days
Content ecosystem: the 14 article ideas ship as `/blog/:slug` posts, not new
top-level routes — the template is already prerendered and indexed. Each must
be substantive; the existing 12 articles set the bar.

### Phase 5 — ongoing
Re-run `npm run build && npx vitest run` on every change. The three new suites
make regressions loud. Re-read Core Web Vitals monthly.

---

## 6. Post-deploy checklist

1. `npm run build` → confirm `prerender: wrote 80 route HTML files` and
   `llms.txt: wrote 21 public pages`.
2. `npx vitest run` → 937 passing.
3. Deploy, then check `https://www.niknote.online/admin/seo` → sign in as admin
   → **Run live crawl check**. Every public route should read
   "prerendered title + canonical present".
4. `curl -sI https://www.niknote.online/admin/seo | grep -i x-robots-tag` —
   should be absent, but the document itself must contain
   `<meta name="robots" content="noindex, nofollow">`.
5. View source on the homepage: the `<h1>` must be present without JavaScript.
6. Submit `sitemap.xml` in Search Console once verified.
7. Keep `theme-color` at `#3285ED` and the OG image at 1200×630.

---

## 7. Limitations, stated plainly

- **No CWV measurement.** No browser in the sandbox. See §3.
- **No NikNote ranking data.** Search Console not connected. The keyword map
  reports *competitor* positions only, and says so in every row.
- **No India flashcard volume.** The one data point found is US-database and is
  labelled as weak evidence that justifies no new page.
- **Cluster E has no numeric targets.** Ten page intents are mapped by intent
  only. If they underperform, the honest response is to merge or retire them —
  not to invent a volume.
- **The logo is a trace, not a native vector.** It is a faithful 13-path
  reconstruction from the master PNG at 25 KB, indistinguishable from the
  source at 22–48 px, but not hand-drawn Béziers. A designer redraw would be
  cleaner at very large sizes.
- **`llms.txt` is a convention, not a standard.** No engine is obliged to read
  it and it is not a ranking factor. It is documented as such in the script.
