# NikNote — Phase 1 Audit, Fixes & Measurements

**Date:** 2026-11-28
**Branch:** `arena/f426ea5d-niknote` (branched from `64712ed` on `main`)
**Scope (agreed with the user):** Phase 1 only — repository audit, bug fixes, security, performance, SEO foundations.
Phases covering Skills/Studio, multi-agent orchestration UI, the plugin ecosystem, marketplace, public API/SDK,
visual workflow builder and programmatic SEO pages are **not** started. Their pre-existing building blocks are
inventoried below so the later phases start from facts, not assumptions.

**Honesty rules followed in this document**
- Every number below was measured on this machine against the local production build (`vite preview`, port 4173).
- Anything that needs Supabase, Razorpay, the live AI gateway or the Vercel edge runtime is marked
  **not verified in sandbox**. No live-service result is claimed.
- No ratings, install counts, user numbers, review counts or verification badges are invented.

---

## 1. What already exists (measured, not assumed)

| Area | Reality in the repository |
|---|---|
| Framework | Vite + React 18 + TypeScript SPA; 34 prerendered route HTML files emitted by `scripts/prerender` |
| Public routes | 34, all present in `public/sitemap.xml`; sitemap ⊆ prerender and prerender ⊆ sitemap (0 drift, verified) |
| DB tables in code | 26 `create table` statements across 27 migrations |
| RLS | 26/26 tables have `ENABLE ROW LEVEL SECURITY`. 25 have at least one policy. 7 tables have RLS on but no policy — those are service-role-only by design (`checkout_orders`, `mailflare_config`, `customer_email_logs`, `admin_email_domains`, `admin_mailboxes`, `admin_email_messages`, `anon_ai_limits`) |
| Edge functions | 23 under `supabase/functions/` |
| Secrets in source | 0 matches for `sk-`, `AIza`, `ghp_`, `xox`, `PRIVATE KEY` across `src/`, `api/`, `scripts/` |
| `eval` / `new Function` | 0 in product code; only in `src/test/` Deno-function harnesses |
| AI surface | `runAstaCompletion` / `streamAstaAI` in `src/lib/aiEngine.ts` → `api/ai.ts` gateway (LarpRouter → Groq → Gemini → OpenAI). User-supplied keys live in owner-scoped `localStorage`; server keys are never bundled |
| Orchestrator | `src/agents/orchestrator.ts` (1531 lines, 11 agent types, 200+ topic knowledge base) — wired into `NotionEditor` |
| Workflow engine | `src/services/workflow/WorkflowEngine.ts` (523 lines, 20 node types). **No UI consumer.** `code` nodes intentionally fail closed — `src/test/workflowSecurity.test.ts` pins that saved JS is never evaluated |
| Skill / plugin code | None. No `skill*` or `plugin*` files anywhere. Phase 2+ starts from zero |

---

## 2. Findings and fixes shipped in this phase

### F-01 — `/documents` had no `<h1>` (SEO + accessibility)
`DocumentIntelligence.tsx` opened with an `<h2>`, so the page had no top-level heading. axe reported no
`page-has-heading-one` rule because the rule is best-practice-only, but the SERP/outline impact is real.
**Fixed:** header promoted to `<h1>`; the upload card heading became `<h2>` (it had been `<h3>`, which skipped a level).

### F-02 — Five unnamed icon-only buttons
The back-arrow `Button` on `/upgrade`, `/account-details` (`My Account`), `/history`, `/achievements` and the
`/upgrade` header rendered an SVG with no accessible name. Screen readers announced "button".
**Fixed:** added `aria-label="Go back"` to nine back-navigation controls across `Account`, `Achievements`,
`AgentConsole`, `AuditReports`, `Handbook`, `History`, `MyNotebooks`, `QA`, `Upgrade`; icons marked
`aria-hidden`. A repository-wide static scan now finds 0 icon-only buttons without an accessible name.

> Note on method: my first automated patch corrupted JSX (`onClick={() = aria-label="Go back"> navigate(...)`) by
> matching across an arrow function. I reverted those nine files and re-applied the change with a brace/quote-aware
> tag scanner. `npm run typecheck` and the full suite confirm the corrected version.

### F-03 — Heading levels jumped on three routes
`/focus` (`Focus Stats`, `Recent Sessions`) and `/history` (`Activity Timeline`) went `h1 → h3`; `/documents`
did the same before F-01.
**Fixed:** both focus panels became `<h2>`; `CardTitle` gained an optional `as="h2" | "h3" | "h4"` prop (default
`h3`, so all existing call sites are unchanged) and `History` uses `as="h2"`. Document outline is now sequential
on all 24 audited routes.

### F-04 — Six WCAG 2.2 AA colour-contrast failures
Measured with axe-core 4.x on 24 routes × 2 themes. Every failure was `color-contrast` (`serious` impact):

| Route | Element | Cause | Fix |
|---|---|---|---|
| `/landing`, both themes | footer nav + `text-white/20` micro-copy on near-black | 30 %/20 % white on `#0B0B0F` | raised to `/50`–`/55`, hover `/85` |
| `/ai`, both themes | recent-chat metadata `#89838C` on white (3.1:1) | too light | `#6B6570` (4.6:1), 16 references |
| `/blog`, both themes | category badge `text-primary` on `primary/10` | translucent tint moved under text | text switched to `text-foreground` |
| `/flashcards`, both themes | `<kbd>` inside empty state | inherited muted grey | explicit `text-gray-800` on `bg-gray-100` |
| `/playground`, both themes | piece label `opacity: .72`, checked-row `opacity: .58` | opacity over already-muted ink | `1` and `.8` (strikethrough still signals "done") |
| `/history`, both themes | empty state `text-muted-foreground/60` | 60 % muted | full `text-muted-foreground` |

**Result: 48/48 route×theme combinations now report 0 axe violations** (was 42/48).

### F-05 — Flaky, date-dependent test
`src/lib/habit-e2e.test.tsx > keeps calendar check-ins locked for future days` failed on this machine.
Root cause: the file uses `vi.useFakeTimers({ shouldAdvanceTime: true })` but never pins the wall clock, and
`advanceTimersByTime` calls accumulate for the life of the session, so "tomorrow" drifted out of the rendered
month. `beforeEach` now calls `vi.setSystemTime(new Date('2026-06-15T10:00:00'))`.
This makes the calendar test independent of the real date instead of only passing on some days.
**Result: 739/739 tests pass (80 files), stable across three consecutive full runs.**

### F-06 — Weak metadata on the three legal routes
`/privacy`, `/terms`, `/refunds` had 23–24 character titles and, for `/terms`, a 44-character description —
under-using SERP space. `/blog`'s title was 71 characters (truncated in results).
**Fixed:** titles now 42–48 characters, descriptions 118–140 characters, all still truthful descriptions of the
page content. `/blog` title shortened to 55.

### F-07 — Footer links were 16–20 px tall on mobile
`/blog` footer links measured 72×16 and the `/privacy` legal nav 89×20 at 390×844. WCAG 2.5.8 technically passes
because of the spacing exception, but a 16 px row is a poor thumb target.
**Fixed:** footer/legal links are `inline-flex min-h-11 items-center` (44 px rows) with `gap-x` only, so the visual
rhythm is unchanged while the hit area is real. The one remaining sub-24 px control is the inline
`refund policy` link inside a `/upgrade` sentence, which WCAG 2.5.8 explicitly exempts as inline text.

### Verified-clean areas (no change made)
- **XSS surface:** exactly one `dangerouslySetInnerHTML` reference in the repo and it is a *comment* in
  `src/lib/richText.tsx` explaining why the sink was removed. Product code has **zero** HTML-injection sinks;
  `renderBoldSegments` returns React nodes so React escapes every text segment.
- **Webhook auth:** `razorpay-webhook` validates `x-razorpay-signature` with a hex-format check plus HMAC compare
  and returns 401 on mismatch.
- **Edge-function auth:** `ai-writing-assist` requires `Authorization`, verifies the JWT with
  `supabase.auth.getUser(token)`, and forwards the caller's header instead of holding a privileged key in the browser.
- **`api/ai.ts` input bounds:** 8 MB request cap enforced while streaming (not just on `Content-Length`),
  30-message cap, 4 MB image cap, 8 s and 12 s `AbortSignal.timeout` guards on upstream calls.
- **Custom AI keys:** owner-scoped storage key, `cleanClientApiKey` strips `Bearer`/`x-api-key` prefixes and quotes,
  and the code path deliberately does not read `VITE_*` provider keys so server credentials never enter the bundle.
- **Robots / sitemap:** `robots.txt` disallows every authenticated surface and `/api/`; 34/34 sitemap URLs map to a
  prerendered file; 0 prerendered routes missing from the sitemap.
- **Dead CTAs:** 0. A 24-route click probe produced 16 candidates; every one was verified as either a desktop
  sidebar `navigate()` (probe clicked the wrong element by index), a hidden `<input type="file">` picker, or a
  `window.location.reload()` retry. No real no-op button found.

---

## 3. Measurements

### Accessibility (axe-core, WCAG 2.0/2.1/2.2 A+AA, light + dark)

| | Before | After |
|---|---|---|
| Clean route×theme combos | 42 / 48 | **48 / 48** |
| Distinct violations | 6 | **0** |

Routes covered: `/`, `/landing`, `/home`, `/notebooks`, `/settings`, `/habit`, `/money`, `/tasks`, `/calendar`,
`/focus`, `/templates`, `/trash`, `/ai`, `/upgrade`, `/blog`, `/privacy`, `/documents`, `/achievements`,
`/pdf-editor`, `/scan-notes`, `/board`, `/flashcards`, `/playground`, `/history`.

### Keyboard & mobile (measured)

| Check | Result |
|---|---|
| Visible focus on first 25 tab stops (`/`, `/home`, `/notebooks`, `/ai`, `/upgrade`, `/blog`) | 0 stops without a visible outline; no focus traps |
| Horizontal scroll at 390×844, 14 routes | 0 routes |
| Touch targets < 24 px (WCAG 2.5.8) | 0 after F-07, except one inline text link that the rule exempts |

### Core Web Vitals — local production build, headless Chromium, 1366×768, cable-like

| Route | LCP (ms) | FCP (ms) | CLS | Notes |
|---|---|---|---|---|
| `/` | 480 | 112 | 0.003 | 319 KB JS on the critical path |
| `/landing` | 1444 | 92 | 0.000 | prerendered static |
| `/ai` | 448 | 100 | 0.000 | |
| `/blog` | 344 | 116 | 0.000 | |
| `/notebooks` | 368 | 96 | 0.000 | |
| `/home` | 540 | 92 | 0.000 | |
| `/pdf-editor` | 360 | 92 | 0.000 | |
| `/upgrade` | 252 | 100 | 0.000 | |

All audited routes are inside the spec targets (LCP ≤ 2.5 s, CLS ≤ 0.1) **on localhost**. Two caveats that must
travel with these numbers: (1) localhost removes TLS + CDN latency, so field LCP on 4G will be higher;
(2) this sandbox cannot run Lighthouse's throttled mobile profile reliably, so no INP figure is claimed — INP needs
real interaction traces. A field-data check (PageSpeed Insights / CrUX) is listed as follow-up work rather than
asserted here.

### Test suite
`npm run typecheck` clean; `vitest run` → **739 passed / 739**, 80 files, ~120 s
(the +9 are the new `src/test/phase1Guards.test.ts` invariants).
`npm run build` clean, 34 prerender outputs.

---

## 4. Security decisions recorded in this phase

1. **No sanitizer library added.** The only historical HTML sink is already gone. Adding DOMPurify would have added
   ~20 KB to the critical path to defend a code path that no longer exists.
2. **`WorkflowEngine` `code` nodes stay disabled.** The engine can express 20 node types, but `code` fails closed
   because evaluating user-saved JavaScript in the browser is remote code execution by design. The existing test
   pins this; Phase 5's visual builder must keep the invariant.
3. **Service-role-only tables keep zero policies.** Deny-by-default for `anon`/`authenticated` is the intended
   posture for billing and admin mail tables; the audit confirms it is deliberate, not an omission.
4. **Client keys are user-scoped.** Per-owner `localStorage` keys, cleaned on read and write. A future "shared
   device" warning is tracked below rather than invented now.
5. **CORS is `*` on `api/ai.ts`.** Verified as-is and left unchanged: the endpoint is public by design, holds no
   ambient credentials, and enforces its own body/size/time limits. Tying it to an allowlist is follow-up work.

---

## 5. Follow-up work (not done, ranked by user impact)

1. **Field CWV** — run PageSpeed Insights against `www.niknote.online` and record LCP/INP/CLS by URL group.
   Cannot be done from this sandbox.
2. **`/` critical path is 319 KB JS.** Code-split the marketing landing away from the editor bundle.
3. **`api/ai.ts` CORS allowlist** — restrict `Access-Control-Allow-Origin` to `niknote.online` +
   `www.niknote.online` once every calling surface is confirmed same-origin.
4. **Shared-device key warning** on `/settings` when custom AI keys are stored.
5. **Sitemap `lastmod`** — currently static; regenerate from content mtimes at build time.
6. **Blog `BlogPosting` JSON-LD** — blog index emits `WebApplication` + `BreadcrumbList`; individual posts should
   emit `BlogPosting` (post route already builds a richer graph; verify after the next content publish).
7. **`role="status"` on async toasts** — spot-checked as present; a full live-region pass belongs in the next
   accessibility sweep.
8. **GitHub integration** — the only integration this phase is authorised to make real. Not started; needs a token
   and rate-limit handling, and must not be labelled "available" until authentication, permissions, API behaviour
   and error handling are all tested.

---

## 6. Explicitly NOT claimed

- No live Supabase, Razorpay, Vercel-edge or AI-gateway behaviour was exercised from this sandbox.
- No field (real-user) Core Web Vitals. The table above is lab data on localhost.
- No Lighthouse performance score, since scores move with hardware throttling; the underlying metrics are reported
  instead.
- No E2E journey against production accounts; guest-mode flows only.
- No new integration is presented as available. Nothing in this phase's diff advertises a capability that does not
  work.
