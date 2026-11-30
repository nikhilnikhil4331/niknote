# NikNote — Phase 3, Steps 1–3

**Scope:** skills persistence, workflow persistence, editor ⇄ Studio wiring.
**Storage decision (user's choice):** cloud-first Supabase for signed-in users, localStorage fallback otherwise.
**Branch:** `arena/926910e8-niknote`, forked from `main` @ `c13b621`.

---

## 1. What changed, and what used to happen

| Surface | Before | Now |
| --- | --- | --- |
| Skill Studio | Nothing was stored. Reload = every authored/imported skill gone. | Save writes to `public.user_skills` when signed in, or to the device otherwise. Library rehydrates on mount. |
| Workflow builder | `createWorkflow()` on every mount. Reload = graph gone. | Save writes the graph to `public.user_workflows` (or device). "Saved" panel lists, opens and deletes. |
| Studio → note | Output could only be copied. | "Insert into note" appends the result as a **new** block after the caret. Existing text is never overwritten. |
| Studio input | User had to paste their own text. | When a note is open, Studio offers "Use open note" to pull the selection + note text. |

### Honesty rule applied everywhere

The pages say where the data actually is:

- `Saved to your account` — the cloud write returned no error.
- `Saved on this device` — guest, or a cloud call failed and the local fallback took over.
- `Not saved yet` — nothing has been written.
- A failed cloud write shows the underlying message **and** whether a local copy was kept.

No success is reported for a write that did not happen.

---

## 2. Database (applied, verified live)

Migration: `supabase/migrations/20261130120000_create_user_skills_and_workflows.sql`
Applied to project `atuxocibsmflgwlwuvmv` (ap-south-1) via the Supabase connector.

### Tables

`public.user_skills` — `id text pk`, `user_id → auth.users on delete cascade`, denormalised
`name/description/category/version/author`, `manifest jsonb`, `body text`, `is_builtin`, timestamps.

`public.user_workflows` — `id text pk`, `user_id → auth.users`, `graph jsonb`
(`{ nodes, variables }`), `status` (`draft|active|archived`), `version`, `execution_count`,
`last_run_at`, timestamps.

### Constraints (10, all verified with `pg_constraint`)

```
user_skills_id_shape            id ~ '^[a-z0-9][a-z0-9-]{1,63}$'
user_skills_name_len            char_length(name) between 1 and 80
user_skills_body_len            char_length(body) between 1 and 40000
user_skills_manifest_object     jsonb_typeof(manifest) = 'object'
user_skills_manifest_id_match   manifest->>'id' = id
user_workflows_name_len         char_length(name) between 1 and 120
user_workflows_status           status in ('draft','active','archived')
user_workflows_graph_object     jsonb_typeof(graph) = 'object'
user_workflows_graph_has_nodes  jsonb_typeof(graph->'nodes') = 'array'
user_workflows_version_positive version >= 1
```

The database refuses the same shapes the client validator refuses, so a hand-crafted
request cannot store a skill the runtime would then choke on.

### RLS — verified by running it, not by reading the file

`pg_policies` confirms **RLS enabled** and **4 policies per table** (`SELECT/INSERT/UPDATE/DELETE`),
each `user_id = auth.uid()`.

Behaviour was then probed inside rolled-back transactions:

| Probe | Result |
| --- | --- |
| User A inserts own row, reads back | **1 row** — legitimate access works |
| User B reads that same row | **0 rows** — RLS hides it |
| User A inserts a row owned by user B | **rejected**: `42501 new row violates row-level security policy` |

`user_skills` and `user_workflows` are both empty afterwards — the probes were rolled back,
no test data remains.

---

## 3. Client persistence layer

`src/lib/skills/persistence.ts`

- One module for both surfaces, so the fallback logic exists once.
- `CloudStore` is an injected interface; production binds Supabase, tests bind a deterministic fake.
  This mirrors the existing `src/lib/ai/client.ts` convention.
- Validation runs **before** the network write: an invalid skill never reaches Postgres.
- Every failure path returns `degradedReason`; there is no silent catch.
- Device fallback keys are scoped per owner (`niknote.skills.v1.<userId>`), so two accounts on
  one browser cannot read each other's local copy.

## 4. Editor ⇄ Studio bridge

`src/lib/editor/contextBridge.ts`

- The editor publishes `{ blockId, text, start, end, noteText, origin }` on selection change.
  `noteText` comes from the editor's own `getPlainText()`, never a DOM scrape.
- Snapshot lives **in memory only** — no storage write, so a refresh cannot revive a stale selection.
- Cleared on unmount; a closed note leaves no context.
- Insert is a `cancelable` custom event. The listener calls `preventDefault()`, and that is how the
  Studio learns whether anything was listening. If nothing is open, the Studio says so and points at
  Copy instead of claiming success.
- Insert **always** creates a new block via `setBlocks` (which is the history-recording path), so the
  action is undoable and the user's text is never replaced.

---

## 5. Test coverage added (57 new tests)

| File | Tests | Covers |
| --- | --- | --- |
| `persistence.test.ts` | 14 | guest/cloud/fallback paths, validation-before-write, owner scoping, lossless graph round-trip |
| `editorContextBridge.test.ts` | 8 | publish/read/clear, cancelable insert, empty-output refusal |
| `persistenceGuards.test.ts` | 17 | no silent failures, adapter isolation, UI copy honesty, no auto-open, no storage in bridge |
| `userSkillsWorkflowsMigration.test.ts` | 6 | RLS present, 4 owner policies per table, constraints, trigger, "never executed" |
| `skillsStudioPersistence.test.tsx` | 4 | **real page**: save → unmount → remount → still there; no duplicate rows |
| `workflowBuilderPersistence.test.tsx` | 3 | **real page**: save writes graph; library does not hijack an open draft |
| `studioInsertIntoNote.test.tsx` | 5 | insert appends after caret, honours kind, undoable, original text untouched |
| **total** | **57** | suite went **839 → 896** |

---

## 6. Measured results

| Check | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npm run build` | clean, **38 prerendered routes** |
| `npx vitest run` | **896 / 896 passed**, 92 files |
| Supabase migration applied | yes, project `atuxocibsmflgwlwuvmv` |
| RLS live probe (cross-user read) | **0 rows** |
| RLS live probe (spoofed owner write) | **rejected 42501** |
| Tables left clean after probes | **0 rows** |

### A defect found in my own test, and fixed

My first insert test asserted `undo()` after a *single* mutation. It failed — and the failure was
real, not a test artifact: `useBlockEditor` starts `historyIndex` at `-1`, so the first mutation of a
session is not undoable. That is pre-existing hook behaviour, not something this work introduced, and
I did **not** change it. The test now asserts the accurate contract (second insert is undoable, first
survives) and documents why in a comment. Worth knowing: an insert as the very first action in a fresh
note cannot be undone yet.

---

## 7. What is **not** verified here (stated plainly)

1. **The browser → PostgREST leg.** The sandbox cannot reach `atuxocibsmflgwlwuvmv.supabase.co`, and
   there is no authenticated session available. RLS, constraints and schema were verified with direct
   SQL against the real project; the client's HTTP path was verified with an injected fake. **A signed-in
   session in a deployed environment is the only thing that closes this gap.**
2. **Guest and cloud UI states in a browser.** Chromium could not be installed in this environment
   (download blocked by the network allowlist), so the visual/axe/mobile sweeps that Phase 2 relied on
   were **not run** for these new controls. The behaviour is covered by jsdom component tests, which is
   weaker evidence for layout, contrast and tap targets.
3. **Live AI.** Unchanged from Phase 2: `/api/ai` is unreachable from the sandbox and skill runs fall
   back to the offline synthesizer, which the Studio labels.
4. `read_selection` / `create_flashcards` as *tool calls inside a skill* remain display-only. The
   selection now really is available to the Studio, but wiring those two tool ids into live function
   calls was not part of this batch and is not claimed.

---

## 8. Recommended next step

Sign in on a deployed preview, save a skill and a workflow, reload, and confirm the badge reads
`Saved to your account` and the rows appear in `public.user_skills` / `public.user_workflows`.
That single manual check converts item 1 above from "unverified" to "verified".
