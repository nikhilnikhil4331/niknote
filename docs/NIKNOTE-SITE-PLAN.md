# NikNote — public homepage redesign: verified audit & implementation plan

_Date: 2026-11-28 · Branch: `arena/7245e967-niknote` · Scope confirmed with the owner: new public marketing homepage on `/`; `/home` workspace untouched._

This is the Phase 1 audit required by the brief. Every claim below was checked against
source in this repository, not taken from the prompt or from marketing copy.

## 1. What actually exists (verified)

| Area | Reality in the repository |
|---|---|
| Stack | Vite 5 + React 18 + TypeScript 5.8, Tailwind 3 + shadcn/Radix, framer-motion 11, react-router 7, Supabase (auth + DB), Capacitor 8 (Android). Entry `src/main.tsx` → `src/App.tsx`. |
| Public `/` | `RootRoute` renders `src/pages/Welcome.tsx` → `components/landing/LandingPage.tsx` (12 components, ~1,530 lines) for web visitors. Native shells and legacy deep links redirect to the workspace. |
| `/home` | `pages/DesktopHome.tsx` (590 lines) inside `components/desktop/DesktopShell.tsx` — the signed-in workspace dashboard. Also the PWA `start_url` (`public/manifest.json`). **Not changed by this work.** |
| `/welcome` | Legacy marketing route; canonicalised to `/`. |
| `/landing` | Separate `pages/PremiumLanding.tsx`. Left as is. |
| Auth | Supabase anonymous **guest provisioning is automatic** (`src/config/features.ts`: `AUTO_GUEST = true`, `SIGNUP_ENABLED = false`). Guests get owner-scoped cloud rows, so marketing CTA traffic must not be forced into `/home` or an auth wall. |
| Editor hand-off | `sessionStorage['niknote-mobile-open']` → `/editor/new`. Read by `pages/Index.tsx` `readPendingOpen()`; it accepts an untagged hand-off only for non-cloud owners, so a public demo must **not** write it until the visitor has an owner id. |
| Handwriting | 16 handwriting classes `.font-handwriting-1…16` (Caveat, Kalam, Patrick Hand, Shadows Into Light, Indie Flower, Dancing Script, Architects Daughter, …) in `src/index.css`; the 16-name catalogue lives in `src/types/notes.ts` (`HANDWRITING_FONT_OPTIONS`). |
| Ink | `INK_COLOR_OPTIONS` — exactly **12** inks with hex values (`#1a1a2e`, `#1565c0`, …). |
| Paper | `.paper-plain`, `.paper-ruled`, `.paper-single-line`, `.paper-graph`, `.paper-dotted`, `.paper-college`, `.paper-legal` render real page stock using `--paper` / `--line-color`; `PAGE_STYLE_OPTIONS` lists 29 entries. |
| Export | Client-side, ~300 DPI on desktop (`src/utils/export.ts`: `scale: window.innerWidth < 768 ? 2 : 3.125`). PDF + PNG. |
| Pricing | `pages/Payment.tsx`: **Student Pro ₹49 / 7 days** (`plan=weekly`), **Premium ₹99 / 30 days** (`plan=monthly`), one-time, no auto-renewal, Razorpay. Free tier is real: all styles, AI notes, PDF tools and exports are not gated. Premium gates only four tools: AI writing assistant, voice dictation, AI style matcher, handwriting import. |
| Routes to link | `/editor/new`, `/playground`, `/ai`, `/pdf-tools`, `/pdf-editor`, `/flashcards`, `/scan-notes`, `/documents`, `/templates`, `/habit`, `/upgrade`, `/payment?plan=…`, `/login`, `/blog`, `/handbook`, `/privacy`, `/terms`, `/refunds`, `/schools`, `/home`. |
| Themes | App theme = `.dark` on `<html>` via `hooks/useDarkMode` (localStorage `theme`). Used by the editor and workspace. |
| Fonts | Google Fonts: Caveat, Fredoka, Inter, Kalam, Plus Jakarta Sans (core); 17 handwriting families load on idle from `main.tsx`. |
| SEO | `components/seo/SeoHead.tsx` + `lib/seoConfig.ts` (canonical `/` for the marketing home, `/home` currently `noindex`). `scripts/prerender.mjs` writes per-route HTML with real content; `vercel.json` rewrites and CSP. |
| Copy guards | `src/test/truthfulClaims.test.ts` fails the build when banned claims (fake counts, fake ratings, "priority AI", invented tiers) appear in consumer copy. |
| Tests | vitest + jsdom; `DesktopHome.test.tsx` covers the workspace and must keep passing. |

## 2. Real problems in the current public homepage

1. **Two competing visual languages.** Hero uses purple-blue gradient text, floating blurred orbs and six exam-board pills; the repo's own brand guide says blue leads, coral supports, yellow is a small accent on warm paper.
2. **Copy noise.** Hinglish exclamations, emoji in every heading, "Notion + ChatGPT + GoodNotes = NikNote", "viral ho jao" — the page shouts features instead of showing the product.
3. **No brand ownership.** Nothing on the page except the logo says NikNote: no compass star, no yellow marker, no coral circle, no paper edge. Delete the logo and it is a generic AI-SaaS template.
4. **The product is not shown.** A fake mini-preview ("Type here…") sits where a real, style-accurate preview should be.
5. **Theme handling is binary** and does not persist a System preference.
6. **Duplicated claims.** 14 paper styles / "unlimited" style promises vary between sections and the FAQ.

## 3. Decisions

- **Ship the new homepage on `/`** (confirmed). Workspace, editor, PWA start URL, auth, payments untouched.
- **Guests stay guests.** CTA → `/editor/new` (the editor auto-provisions a guest workspace); no auth wall, no forced `/home`.
- **The playground is real, not a mock.** It reuses the editor's own `.paper-*` classes, the real 16 style classes and the real 12 ink hexes; "Open in editor" is only enabled for visitors with an owner id (never writes a hand-off that `Index.tsx` would reject).
- **Site theme is scoped.** `data-nn-theme` on the site root only; the app's `.dark` class is untouched, so the redesigned marketing page cannot leak a theme change into the editor.
- **Honest copy only.** Prices, gating and limits come from source; the new site files are added to `truthfulClaims.test.ts` so they are guarded like the old landing page.

## 4. Deliverables

| Phase | Output |
|---|---|
| A | `src/design-system/niknote.ts` — typed brand tokens (colour roles, type scale, spacing, motion, cursor states) with WCAG-checked text variants |
| B | `src/styles/niknote-site.css` — scoped Paper Studio / Midnight Studio environments, marker, bento, paper previews, cursor classes, motion with reduced-motion fallbacks |
| C | `src/components/site/*` — site nav, hero, live playground, bento grid, editorial showcase, how-it-works, real product tour, pricing, FAQ, final CTA, footer, theme control, branded cursor, original SVG art system |
| D | Route wiring (`App.tsx`, `/welcome` → `/`), SEO entries, prerender guide, font addition |
| E | Tests: interaction/RTL suite, token-contrast suite, honest-copy guards extended to the new page |
| F | `scripts/site-screenshots.mjs` — real Chromium captures (light/dark, desktop/mobile, hero/bento/playground/theme/cursor), `docs/redesign/` report + screenshots ZIP |

## 5. Out of scope (explicit)

- `pages/DesktopHome.tsx`, `DesktopShell`, editor, PDF studio, flashcards app, habit app, auth, Supabase, Razorpay, `vercel.json` CSP, `public/manifest.json`.
- No new production dependency; screenshot tooling stays a dev-only script.
