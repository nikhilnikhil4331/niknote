# NikNote — Phase 2+ Architecture: Skills, Connect, Marketplace, Workflow Builder

**Branch:** `arena/7b4daaa3-niknote` (from `d052cdd`)
**Precondition honoured:** Phase 1 audit + fixes merged (PR #53).

This document records the design *before* the code, because the previous phase proved that ordering matters.

---

## 1. Non-negotiable rules carried into this phase

1. **Never label an integration available until auth, permissions, API behaviour and error handling are tested.**
   Anything untested ships as `coming_soon` or `beta` and the UI must say so.
2. **Never fabricate** ratings, install counts, review counts, user numbers or verification badges. The marketplace
   therefore has **no** ratings, **no** install counters and **no** "verified" badge. It has curated/official listing
   metadata that refers only to facts present in the repository.
3. **Preserve every working feature.** `NotionEditor`, `WorkflowEngine`, `aiEngine`, all 34 routes.
4. **`code` workflow nodes stay disabled.** No `eval`, no `new Function`, no remote script loading. Phase 1 added a
   test that fails the build if `eval` appears in product code; Phase 2 must not break it.
5. **AI stays injectable.** Production uses `aiEngine`; tests use a deterministic fake. No test claims to prove live
   model output.
6. **No new privileged surface.** Skills and plugins run in the browser with no elevated keys. Anything needing a
   server credential goes through an existing edge function or is listed as blocked.

---

## 2. Layers, and what each one is allowed to do

```
Skill (markdown + JSON manifest)          pure text transformation, no host access
  ↓ declared `tools` / `integrations`
Tool (host-provided capability)           runs in the app: read note, insert block, create flashcards…
  ↓ declared provider
Integration (Connect)                     talks to a third party through a declared transport
```

A skill can *only* reach the outside world through tools the host exposes. A manifest that asks for a capability
which does not exist is rejected at load time, not silently ignored. That is the whole extension-security model.

### Status vocabulary (enforced by types, not prose)
| Status | Meaning | Rendered as |
|---|---|---|
| `available` | A real code path exists **and** has a passing test that exercises it | normal, actionable |
| `beta` | Implemented, exercised against a live service by a human, still changing | amber "Beta" chip |
| `coming_soon` | Designed only. Clicking it explains what is missing; no action fires | grey chip, disabled |

A listing may only be `available` if `tests` in its registry entry reference real test files. A CI guard checks that
the referenced files exist.

---

## 3. Skill Studio

Local-first authoring: a skill is a Markdown body with `{{input}}` / `{{note}}` placeholders plus a JSON manifest.
Studio lets the user pick a tool (its selected text or note), run the skill, preview the output, and insert it back
into the editor. Import/export is a single JSON file — no server needed, so it works offline and is trivially
auditable. Every run is validated by the same sandbox that the agent loop uses.

## 4. Multi-agent orchestration

`AgentOrchestrator` already detects an intent and routes to one of 11 agents. Phase 2 adds a **planner** on top:
a request is decomposed into an ordered plan of `(skill | agent)` steps, each step declares its inputs, and the
plan is executed with per-step status. The planner is deterministic (no extra model call) so it is testable and
cheap; if a step fails, the plan stops and reports which step failed rather than fabricating the rest.

## 5. Connect (plugins)

`IntegrationProvider` interface with 4 capabilities: `search`, `read`, `create`, `comment`. Transports:
- `rest` — user-supplied token + declared endpoints
- `mcp` — Model Context Protocol servers, **blocked**: needs a server-side relay because browsers cannot speak
  stdio MCP and the CSP forbids arbitrary script origins. Listed as `coming_soon` with that reason shown.
- `oauth` — needs a registered app per provider; **blocked** in this phase for Gmail/Slack/Notion.

**GitHub is the only `available` integration**, via the public REST API with a user-provided fine-grained token.
It is testable without a server: the token is user-supplied, requests are plain `fetch` to `api.github.com`, and the
sandbox can exercise error paths (401, 404, 403 rate-limit) deterministically with a stubbed transport.

## 6. Workflow builder

`WorkflowEngine` already executes 24 node types. Phase 2 adds the **canvas** that was missing: node palette,
drag positioning, connection editing, validation before run, and a live execution trace. Validation must reject:
no start node, unreachable nodes, cycles where the engine cannot loop, and `code` nodes (with a clear message that
this is a deliberate security decision, not a bug).

## 7. Marketplace

Registry is **local static data** — no network, no user-generated listings, no install counts. Each entry carries
`status`, `category`, `permissions`, `transport` and `tests`. The marketplace page filters by status and category and
links to the real surface (Studio / Connect / Builder) so nothing is a dead end.

## 8. Surface map

| Route | Purpose | New? |
|---|---|---|
| `/skills` | Skill library + Studio (author, run, import/export) | new |
| `/integrations` | Connect hub + GitHub connection + coming-soon providers | new |
| `/marketplace` | Registry browser | new |
| `/workflows` | Visual builder on the existing engine | new |
| `/agents` | Existing ASTRA workspace (untouched) | reuse |
| Command palette | Skills + integrations as commands | extend |
| Note editor | Insert skill output as a block | extend |

Every new route needs a prerender entry in `vercel.json` + `scripts/prerender`, plus SEO metadata; Phase 1 added a
test that fails if sitemap and prerender drift apart.
