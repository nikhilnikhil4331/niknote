# NikNote — Homepage Redesign: Delivery Report

Branch `arena/7245e967-niknote` · base commit `ce891cc` · 28 November 2026

Everything below was executed in this repository against the real app. Where a
number appears it was measured in this sandbox and the script that produced it
is named, so it can be re-run.

---

## 1. What was built

A new public marketing homepage on `/`, replacing the old centered
blue/purple gradient landing page with a warm editorial "Paper Studio" layout
that has a designed dark counterpart, "Midnight Studio".

| Section | What it is | Why it is honest |
| --- | --- | --- |
| Nav | logo, Product / Features / Playground / Pricing / FAQ, theme control, one black CTA | no links to pages that do not exist; "Sign in" only renders when `SIGNUP_ENABLED` is on |
| Hero | "Type it. **Write it.** Make it yours." | the middle line is set in the editor's own handwriting faces and cycles through them; the words never change, so copy-paste and screen readers get one plain sentence |
| Playground | a real writing surface: 10 handwriting styles, 12 inks, 5 papers, live editing, character counter | the classes are imported from the editor's own catalogue (`siteHandwritingStyles`), so what you see is what the editor renders |
| Bento | 8 asymmetric cards of unequal weight | every claim maps to a shipped feature; no invented metrics |
| Editorial | 4 illustrated cards + the brand-symbol note | illustrations are hand-built SVG with black outlines and the brand's three shapes |
| How it works | 3 steps | matches the real flow: type → choose → export |
| Product tour | 5 real screenshots captured from the running app | includes the actual rendered A4 handwriting page the exporter produces |
| Pricing | Free / Student Pro ₹49·7d / Premium ₹99·30d | identical to `src/pages/Payment.tsx`; Razorpay, one-time, no auto-renewal |
| FAQ | 7 questions | answers describe current behaviour only |
| Final CTA + footer | one page away | keeps privacy, terms, refunds, support, blog and every product route |

### Signature system

* **Yellow marker** — two overlapping hand-angled strokes behind the words, ink
  forced to a high-contrast `--nks-marker-ink` (never the page text colour).
* **Compass star, coral disc, blue writing squiggle** — reused in the logo,
  illustrations, bullets, the loading state and the cursor, so the page reads as
  NikNote with the logo scrolled away.
* **Branded cursor** — compass-star glyph + ring; states `default`,
  `interactive`, `text`, `drag`, `loading`; native cursor hidden only while the
  custom one is armed; arms on a real mouse `pointermove` (so headless and some
  Linux desktops are not locked out); fully disabled for coarse pointers and
  reduced motion; it hides entirely over editable text so the real caret works.
* **Motion** — 100–400 ms, one-shot reveals, marker sweep, paper lift, press
  feedback; everything collapses under `prefers-reduced-motion`.

---

## 2. Files

### New

```
src/pages/SiteHome.tsx                 homepage composition + hand-off wiring
src/design-system/niknote.ts           typed tokens, theme roles, fluid type, catalogues
src/styles/niknote-site.css            the whole scoped `nks-` site system (both themes)
src/styles/niknote-fonts.css           self-hosted @font-face (no Google Fonts request)
src/components/site/SiteNav.tsx        sticky nav, active-section tracking, mobile panel
src/components/site/SiteHero.tsx       hero + living handwriting line
src/components/site/PaperPlayground.tsx interactive paper surface
src/components/site/FeatureBento.tsx   asymmetric bento grid
src/components/site/EditorialShowcase.tsx
src/components/site/HowItWorks.tsx
src/components/site/ProductTour.tsx    real screenshots, lazy-warmed
src/components/site/SitePricing.tsx
src/components/site/SiteFaq.tsx        accessible disclosure
src/components/site/FinalCta.tsx       final CTA + SiteFooter
src/components/site/BrandedCursor.tsx
src/components/site/art.tsx            SVG illustration/icon library
src/components/site/ThemeSwitcher.tsx  radiogroup w/ arrow-key support
src/components/site/useSiteTheme.ts    external store (light/dark/system), no flash
src/components/site/useReveal.ts
src/hooks/useSiteOwnerHandoff.ts       safe playground → editor hand-off
src/test/siteHome.test.tsx             20 behaviour + token-contrast tests
public/fonts/niknote/*.woff2           17 self-hosted faces (444 kB)
public/fonts/OFL-niknote-fonts.txt     licence note
public/images/site/tour-*.jpg          5 captures from the running product
public/images/site/niknote-lockup.png  palette-optimised logo (14 kB vs 188 kB)
public/images/site/niknote-mark.png    palette-optimised mark (9 kB vs 130 kB)
public/downloads/niknote-screenshots.zip  every capture, downloadable
docs/NIKNOTE-SITE-PLAN.md              audit, locked scope, phase plan
docs/NIKNOTE-DELIVERY.md               this report
```

### Modified

```
index.html                                   title/description/OG + font preloads + boot theme
src/App.tsx                                  `/` → SiteHome
src/main.tsx                                 site CSS + pre-paint theme
src/pages/Welcome.tsx                        now aliases the same page
src/types/notes.ts                           + SitePaperStyle
tailwind.config.ts                           site font families
src/components/premium/PricingPopup.tsx      suppressed on `/` (exact match only)
src/test/mobileTouchAndAstaAI.test.tsx       headline expectations moved to the redesign
src/test/pricingPopup.test.tsx               "opens" rules now run on a covered route; `/` added to the suppression matrix
```

Nothing in `/home`, the editor, the PDF tools, auth, Supabase, Razorpay or the
PWA manifest was redesigned or redirected.

---

## 3. Themes

Two fully designed environments from one token set.

* Light — Paper Studio: `#FFFDF5` ivory ground, black display type, warm grey
  body, yellow marker.
* Dark — Midnight Studio: `#101114` ground, `#191B20` surface, `#F5F3ED` text,
  `#A5A8B2` secondary, `#30343C` borders. Not an inversion: the marker stays
  sunshine yellow and switches its ink to near-black; paper sheets keep a warm
  `#E8E4D8` ink; glows drop to low-opacity ambient light.
* System mode follows `prefers-color-scheme`; the choice persists in
  `niknote.site.theme` and is applied before first paint (`data-nks-boot-theme`
  on `<html>`), so there is no flash. The site theme is applied to
  `.nks-site`, **not** to the app's `.dark` class, so the editor's own theme is
  untouched.
* Both theme controls (nav and footer) are bound to one external store, so they
  can never disagree.

---

## 4. Verification

### Automated tests

```
npx vitest run            → 74 files, 879 tests, all passing
node_modules/.bin/tsc -p tsconfig.app.json --noEmit  → clean
npx eslint src/components/site src/pages/SiteHome.tsx …  → 0 errors
npm run build             → vite build + prerender, 34 route HTML files
```

`src/test/siteHome.test.tsx` (20 tests) covers:

1. every promised section exists, one `<h1>`, ≥5 `<h2>`;
2. no dead internal link (every `href` resolves to a known route or anchor);
3. exactly one skip link, a `<main>` landmark, every labelled section has its heading;
4. theme control is a 3-option `radiogroup` with correct labels, persists, never
   sets `.dark`, keeps every mounted group in sync, one tab stop per group,
   arrow/Home/End work;
5. playground renders the real classes, changes paper/ink/style live, still
   typeable, "show all 10" reveals the full catalogue;
6. FAQ is a real disclosure (`aria-expanded`, `hidden` panels, `aria-controls`);
7. prices ₹49 / ₹99 with 7/30-day periods and "no automatic renewal"; paid CTAs
   point at `/payment?plan=weekly|monthly`; no fabricated social proof;
8. the editor hand-off is never a dead button — it delivers a tagged payload
   for a known owner and a guest-safe payload for a newcomer;
9. WCAG contrast is computed independently for 14 text roles in both themes
   (all ≥ 4.5:1) and the brand palette is pinned.

### Accessibility — axe-core 4.10.2

`node .qa/a11y.mjs` → **0 violations, 54 passes** in all four configurations
(light/dark × 1440/390), ruleset `wcag2a, wcag2aa, wcag21aa, wcag22aa,
best-practice`. Fixes made to get there:

* the paper sheet was a scroll container with no focusable content → the
  editable body is now the scroll container, focusable, labelled, with a
  `:focus-visible` ring;
* an inline link in the tour caption measured 90.5 × 23.1 px → all
  `.nks-underline` links now reserve a 24 px target;
* the font-size slider was 22 px tall → 24 px hit area.

Keyboard walk (`node .qa/keyboard.mjs`): 42 stops in visual order, each with a
visible focus ring, no traps; skip link slides in on first Tab and lands on
`<main id="nks-main">`.

### Responsive

`node .qa/responsive-final.mjs` at 320 / 375 / 390 / 768 / 1024 / 1440 / 1920:

| width | scrollWidth | clientWidth | overflow | targets < 24 px |
| --- | --- | --- | --- | --- |
| 320 | 320 | 320 | none | 0 |
| 375 | 375 | 375 | none | 0 |
| 390 | 390 | 390 | none | 0 |
| 768 | 768 | 768 | none | 0 |
| 1024 | 1024 | 1024 | none | 0 |
| 1440 | 1440 | 1440 | none | 0 |
| 1920 | 1920 | 1920 | none | 0 |

The only elements extending past the viewport are the decorative ambient glow
spans, which are `aria-hidden` and clipped by their own container.

### Performance

Production build (`npm run build` → `vite preview`), 1440 × 900, cache disabled,
7 cold runs — `node .qa/perf.mjs`:

| metric | median | p75 | worst |
| --- | --- | --- | --- |
| LCP | **527 ms** | 618 ms | 1421 ms |
| FCP | 173 ms | — | — |
| CLS | **0.0015** | — | 0.0018 |
| Total blocking time | 60 ms | — | — |
| Longest single task | 151 ms | — | — |
| DOMContentLoaded | 250 ms | — | — |
| Click → next paint (2 rAF) | 11 ms | — | — |

LCP element is the `<h1>` (no hero image, so it is text-bound). Cold transfer
for the whole first view is **1.21 MB across 25 requests**, the largest pieces
being the app bundle (320 kB), the PDF vendor chunk (182 kB) and the charts
chunk (110 kB) — all pre-existing, none introduced by the homepage.

Two homepage-specific regressions were found and fixed during this pass:

* the 188 kB logo PNG → a palette-optimised 14 kB copy (same artwork);
* 475 kB of tour screenshots were preloading at first paint → the tab set now
  warms only when the section approaches the viewport, saving four requests and
  ~375 kB on a first view.

Like-for-like against the base commit, both on the dev server
(`node .qa/perf-both.mjs`, 5 runs, CDP `Performance` domain):

| metric | before (ce891cc) | after |
| --- | --- | --- |
| FCP | 594 ms | 750 ms |
| DOMContentLoaded | 533 ms | 484 ms |
| load event | 538 ms | 490 ms |
| script time | 166 ms | 125 ms |
| layout time | 55 ms | 66 ms |
| JS heap used | 35.7 MB | 82.1 MB |
| DOM nodes | 4,150 | 10,621 |

The redesign ships more DOM (a real playground, a 5-tab tour, an illustrated
bento), so heap and node count are higher; script time is lower and the load
event is slightly earlier. These are dev-server numbers and are reported as
such — the production numbers above are the meaningful ones.

**Honest limitation:** LCP, CLS and interaction latency are measured here with
Chrome's own APIs, not with Lighthouse. INP in particular needs field data from
real users; the 11 ms click-to-paint figure is a lab proxy, not an INP score.
No Lighthouse score is claimed anywhere.

---

## 5. Before / after

`.qa/before/` holds the base commit's page rendered from a clean checkout of
`ce891cc` (`git archive` into a temp tree, served on port 5199), and
`public/downloads/niknote-screenshots.zip` contains every final capture.

| | before | after |
| --- | --- | --- |
| headline | "Turn Typed Text into Handwritten Notes with NikNote" (blue→purple gradient) | "Type it. Write it. Make it yours." with a yellow marker and a live handwriting demo |
| layout | centered stack, 11 sections, 8,139 px tall | asymmetric editorial grid, 10,000 px of composed sections |
| type | system/generic stack | Bricolage Grotesque + DM Sans + DM Mono + 10 handwriting faces, self-hosted |
| colour | blue/purple gradient glow | ivory paper, black type, sunshine-yellow marker, blue and coral accents |
| dark mode | colour toggle | designed Midnight Studio |
| cursor | native | branded compass star with 5 states and a native fallback |
| product proof | screenshot-ish illustration | 5 real captures, including the rendered A4 export |
| a11y | not audited | 0 axe violations, 4 configurations |

---

## 6. Screenshots

The full set is in the ZIP, served by the app itself:

```
public/downloads/niknote-screenshots.zip     (23 MB, 44 files)
```

Open `/downloads/niknote-screenshots.zip` on the running site to download it.
The same set is committed under `.qa/final/` and `.qa/before/` so it survives
outside the build.

Contents:

* `screenshots/desktop/` — both themes, hero → footer, plus full-page strips, 2×
* `screenshots/mobile/` — 390 px, both themes, plus the open nav panel, 2×
* `screenshots/wide/` — 1920 px hero and features
* `screenshots/before/` — the base commit, desktop and mobile

---

## 7. Known limitations

1. **INP is not a field metric here.** Lab interaction latency is 11 ms; real
   INP needs production traffic. LCP/CLS were measured with Chrome's APIs, not
   Lighthouse.
2. **The homepage route is in the main bundle.** `SiteHome` is imported
   statically in `App.tsx` (it is the landing route, so this is the same
   trade-off the old page made). Moving it behind `React.lazy` would cut the
   first-paint bundle but risks a flash of empty page on the most important
   route; not done.
3. **The PDF/charts vendor chunks still load for the homepage.** They come from
   existing app routes, not the redesign. Splitting them is a larger refactor of
   `App.tsx`.
4. **Screenshot capture is scripted, not manual.** `.qa/tourshots.mjs` drives the
   real editor and exports a real PDF page. If the editor UI changes, re-run it.
5. **The guest hand-off depends on auth settling.** With storage blocked or the
   guest endpoint down, the visitor is still routed to a working editor; the
   paragraph they typed in the playground is not carried across in that case.
6. **Fonts are self-hosted for Latin only.** Hindi/Devanagari text in the app
   still uses the system stack; the site itself is English.
7. **Dark mode is verified by capture and token contrast, not by every
   combination** — e.g. a marker phrase inside a pricing card in dark at 320 px
   is not part of the automated suite.

---

## 8. How to re-run everything

```bash
# dev
npm run dev -- --host 0.0.0.0 --port 5173

# tests / types / build
npx vitest run
node_modules/.bin/tsc -p tsconfig.app.json --noEmit
npm run build

# browser checks (need the headless recipe in .qa/README-headless.md)
node .qa/a11y.mjs            # axe in 4 configurations
node .qa/responsive-final.mjs # 7 widths, overflow + target size
node .qa/keyboard.mjs         # tab order + focus rings
node .qa/perf.mjs             # LCP/CLS/TBT on the production build
node .qa/perf-both.mjs        # before/after on the dev server
node .qa/tourshots.mjs        # regenerate the product screenshots
node .qa/final-shots.mjs      # regenerate the delivery captures
```
