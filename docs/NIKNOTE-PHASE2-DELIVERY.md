# NikNote — Phase 2+ Delivery: Skills, Connect, Marketplace, Workflow Builder

**Branch:** `arena/7b4daaa3-niknote` (from `d052cdd`)
**Date:** 2026-11-30
**Scope:** the four surfaces the user asked for — Skill system + Studio, multi-agent orchestration, plugin/Connect
ecosystem, marketplace, and the visual workflow builder — built on what already existed rather than beside it.

Design decisions were recorded before implementation in `docs/NIKNOTE-PHASE2-ARCHITECTURE.md`.

---

## 1. What shipped

| Surface | Route | State |
|---|---|---|
| Skill Studio (author, run, import, export) | `/skills` | working |
| Connect hub (GitHub live; 5 providers explained as blocked) | `/integrations` | working |
| Marketplace (20 curated listings) | `/marketplace` | working |
| Visual workflow builder on the existing engine | `/workflows` | working |
| Multi-agent planner with preview-then-run | `/agents/plan` | working |
| Command palette entries for all five | Cmd+K | working |
| Desktop sidebar "Extend" group | sidebar | working |

**New modules**

```
src/lib/skills/registry.ts        skill validation + template runtime (the security boundary)
src/lib/skills/builtin.ts         6 built-in skills
src/lib/ai/client.ts              injectable AI client (gateway in prod, fake in tests)
src/lib/agents/planner.ts         deterministic multi-step planner + executor
src/lib/connect/types.ts          integration contracts + status vocabulary
src/lib/connect/github.ts         GitHub REST adapter (search, read, create issue)
src/lib/connect/registry.ts       6 providers, honesty contract enforced
src/lib/marketplace/registry.ts   20 listings, zero invented social proof
src/lib/workflow/builder.ts       node palette, graph editing, pre-run validation
```

**New tests (76 added, 839 total)**

```
src/test/skillsRuntime.test.ts   25  validation, interpolation, file import/export, injection resistance
src/test/githubConnect.test.ts   24  token shape, every error class, success paths, registry contract
src/test/connectRegistry.test.ts 11  no fabricated social proof, listings resolve to real things
src/test/agentPlanner.test.ts    14  determinism, step chaining, failure stops the run, client injection
src/test/workflowBuilder.test.ts 20  validation rules, graph edits, JavaScript node blocked
```

---

## 2. Security decisions, and why

**The skill runtime is a template engine, not a program.** A skill is untrusted text plus an untrusted manifest.
It never receives a function, `eval`, `new Function`, a dynamic import or `window`. Only three constructs exist:
`{{input}}`, `{{note}}`, and `{{tool:<id>}}` where the id must appear in the host's fixed allowlist of five tools
*and* be declared by the manifest. Anything else — `{{process.env.X}}`, a tool the host does not expose, a slot the
manifest did not declare — is a validation error, tested.

**Injected content stays literal.** A note containing `{{tool:save_note}}` does not become a tool call; it is
substituted after tool resolution and rendered as text. There is a test for exactly that.

**`code` nodes stay dead.** The engine keeps the node type so old saved workflows load, but the builder lists
JavaScript as blocked with the reason shown, and `validateWorkflow` refuses to let a workflow with one run. The
existing engine behaviour (and its Phase 1 test) is untouched.

**No privileged surface was added.** GitHub calls go straight from the browser to `api.github.com` with a
user-supplied fine-grained token. Nothing is proxied, so there is no new place for a credential to sit. The token is
never logged; a test asserts it never appears in a URL.

**The planner is deterministic on purpose.** A planner that calls a model to decide its own plan cannot be tested,
costs a request per turn, and can invent steps the executor then has to fake. Rules are keyword-based, the fallback
is a single honest step, and `runPlan` stops at the first failure rather than reporting a plan it did not complete.

---

## 3. Honesty guarantees (mechanically enforced)

| Rule | Enforced by |
|---|---|
| A provider is `available` only with a real adapter **and** test files that exist on disk | `githubConnect.test.ts` → registry contract |
| A `coming_soon` provider must state a >40-char reason and ship no tests | same file |
| No rating, install, download, review or "verified" field on any listing | `connectRegistry.test.ts`, field-level check |
| No listing description may state a user/install count | `connectRegistry.test.ts`, regex |
| A plugin listing cannot be available while its provider is not | `connectRegistry.test.ts` |
| A listing's `ref` must resolve to a real skill / provider / template | `connectRegistry.test.ts` |
| Marketplace cards for unavailable items render no action, only "Not available" | browser check: 4 coming-soon cards, 0 with an Open button |

There are **no** ratings, install counts, review counts, download numbers or verification badges anywhere in this
phase, because none of that data exists.

---

## 4. Verified in a browser (local production build, `vite preview`)

| Check | Result |
|---|---|
| axe-core WCAG 2.0/2.1/2.2 A+AA, 5 new routes × light/dark | **10/10 clean** |
| Existing 24 routes × light/dark (regression) | **48/48 clean** — no regression |
| `<h1>` present on every new page | 5/5 |
| Unnamed icon-only buttons | 0 |
| Horizontal scroll at 390×844 | 0 (one real bug found and fixed — see §6) |
| Keyboard: first 4–18 tab stops per page | 0 stops without visible focus, no traps |
| Console/page errors | 0 JavaScript errors (only pre-existing Supabase subscription noise from the sandbox) |
| GitHub: Connect disabled while token empty or shape-invalid | verified |
| GitHub: running with no token → refuses to call the API | verified in unit test |
| Workflow: Run disabled until validation passes | verified |
| Workflow: JavaScript palette entry disabled | verified |
| Marketplace: coming-soon cards without an Open button | verified (4/4) |
| Planner: "notes then a quiz" renders 2 chained steps | verified |
| Skill Studio: run produces output and labels its provider | verified |

---

## 5. Measurements

- **Tests:** 839 / 839 passing, 85 files. `npm run typecheck` clean. `npm run build` clean, 38 prerender outputs.
- **Routes:** 38 prerendered, 38 in the sitemap, 0 drift (new: `/skills`, `/integrations`, `/marketplace`,
  `/workflows`). Each has a `vercel.json` rewrite and a no-store cache rule.
- **Bundle:** the four new pages are lazy-loaded, so they add nothing to first paint on existing routes.

---

## 6. Defects I introduced and fixed (recorded, not hidden)

1. **White text on `--nd-brand` (`#3285f4`)** on the new pages: 3.62:1, failing WCAG AA. Fixed by switching to the
   existing `--nd-primary` / `--nd-primary-fg` token pair, which the app already maintains for both themes. A guard
   test now rejects that pattern on new pages.
2. **`role="button"` canvas nodes containing real buttons** → `nested-interactive` (3) and
   `label-content-name-mismatch` (3). Fixed by making the card a plain div and keeping interaction on real buttons.
3. **`/workflows` had no `<h1>`** (the workflow name is an input). Added an `sr-only` `<h1>`.
4. **Sub-24px icon buttons** in the builder (`target-size`, 6 nodes). Raised to 24px hit areas.
5. **`/skills` panned sideways on a 390px viewport.** Root cause was the grid column in `main` refusing to shrink,
   amplified by the page's own `<pre>` output block. Fixed with `min-w-0` on the grid and its columns plus
   `break-words` on the output. Verified 390/390; `/home` and `/marketplace` were already correct, which is how the
   bug was localised.
6. **My own test asserted against a comment.** `"must not contain 'rating'"` matched the file's header comment
   explaining that ratings are prohibited. Rewritten to check listing *fields*, not file text.
7. **A marketplace listing referenced a workflow template that does not exist** (`notes-to-quiz`). The contract test
   caught it; the listing now points at the real `exam-paper-analyzer` template.

---

## 7. External dependencies and what is NOT claimed

- **Live AI was not exercised.** In this sandbox `/api/ai` is unreachable, so every skill run fell back to the
  engine's offline synthesiser (`provider: 'local'`). The Studio now shows an "Offline result — no AI provider was
  reachable" badge in that case, so a local summary can never be mistaken for a model answer. Real multi-provider
  output is unverified here.
- **GitHub was not exercised against the real API.** Every path is covered by a stubbed transport inside the sandbox.
  A human must connect a real token to confirm the live responses match the shapes assumed in `github.ts`. Until that
  happens, treat the integration as "implemented and error-tested", not "live-verified".
- **OAuth integrations are blocked**, and the UI says exactly why: Notion and Slack need a server-side token
  exchange, Gmail and Drive need Google app verification, and MCP needs a relay because browsers cannot speak stdio.
- **No marketplace publishing.** Community-authored listings do not exist; all 20 are authored by NikNote, and the
  page says so.
- **No install counts or rankings**, because there is no data to base them on.
- **Skill execution does not yet touch the note editor's selection.** Studio takes pasted text. Wiring the reader to
  the live editor selection is follow-up work; the tool contract already models it (`read_selection`).

---

## 8. Remaining work, in dependency order

1. **Verify GitHub live** with a real fine-grained token — confirm the response shapes and the 403 rate-limit
   messaging against the real API.
2. **Verify AI output live** on a machine that can reach `/api/ai`, then decide whether the offline badge should also
   appear when a provider returns a degraded answer.
3. **Wire Studio to the editor selection** so `read_selection` / `create_flashcards` act on the open note.
4. **Persist skills and workflows** (localStorage first, then a Supabase table with RLS) — nothing is saved today
   beyond the current session.
5. **Server-side OAuth relay** — the one piece that unblocks Notion, Slack, Gmail and Drive.
6. **Community publishing + review flow** before any third-party listing can appear.
7. **Workflow scheduling** — the engine supports a `scheduler` node type but nothing triggers it yet.

---

## 9. Deployment

Nothing in this phase requires new environment variables or migrations. Deployment is the normal push to `main`;
Vercel builds and promotes. The four new routes have rewrites and cache rules in `vercel.json`; the sitemap is
regenerated by `prebuild`.
