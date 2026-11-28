# NikNote — Deploy + Deep Audit, 28 Nov 2026

Branch `arena/e8572ede-niknote` → `main` → production.
Two PRs merged and deployed: **#49** (desktop audit) and **#50** (bundle cut).

Everything here was measured in this repository against the production build
(`npm run build` → `vite preview`). Nothing is estimated or assumed.

---

## 1. Deploy — done

| Step | Result |
| --- | --- |
| PR #49 merged | `73fcff5`, CI pass, Vercel preview pass |
| PR #50 merged | `6317fc9`, CI pass, Vercel preview pass |
| Production deploy | `dpl_EWQ...` — **READY**, *PROMOTED*, commit `6317fc9` |
| Aliases | `niknote.online` (308 → www) and `www.niknote.online` both attached and verified |
| Build time | 53.6 s |

**Honest caveat:** this sandbox can only reach GitHub/npm/PyPI, so I could not
`curl` the live domain. The deploy is confirmed READY + PROMOTED + aliased via
the Vercel API, and the *identical build output* was served locally and passed
every check in §3. That is strong evidence, not a direct production smoke test.

---

## 2. What was broken and is now fixed

### 2.1 Archive did nothing (`P1`)

The desktop sidebar's **Archive** link pointed at `/notebooks?archived=1`, and
`DesktopNotes` never read the parameter. Clicking Archive showed *every* note.
There was no `archived` field in the data model at all.

- `NoteMeta` gained `archived?: boolean`, with `isArchived` / `toggleArchived`.
- The notes list filters `isArchived(n.id) === archivedOnly`, so archived notes
  appear in Archive and nowhere else.
- Kebab menu has **Archive / Unarchive**.
- Pinned by `src/test/noteArchive.test.tsx` (3 tests): default state, toggle +
  persistence (status preserved), per-note independence.

Verified end-to-end: a note flagged archived is absent from `/notebooks` and
present at `/notebooks?archived=1`.

### 2.2 2.8 MB of JavaScript on every page (`P0`)

Production shipped **2786 KB of JS to the marketing homepage** before first
paint — including 607 KB of jsPDF and 412 KB of recharts that `/` never uses.

Two causes:

1. `manualChunks` in `vite.config.ts` named `pdf`, `charts`, `supabase`,
   `markdown`, `canvas`, `form`, `date`, `cmdk`. Naming a package there makes
   Rollup emit a **static** vendor chunk, and Vite writes
   `<link rel="modulepreload">` for every static chunk into every HTML entry.
2. `Index`, `SiteHome`, `NotFound`, `AuthPage`, `Login`, `Signup` were eager
   imports in `App.tsx`, pulling the marketing/auth/editor graph into the entry.

Fix: group only `react` + `@radix-ui`; let every other library split by the
route that lazily imports it. The six eager page imports became `lazy()`.

| Route | Before | After | Change |
| --- | --- | --- | --- |
| `/` (homepage) | 2786 KB | **1030 KB** | −63% |
| `/home` | 2909 KB | **1487 KB** | −49% |
| `/notebooks` | 2855 KB | **1039 KB** | −64% |
| `/settings` | 2839 KB | **1022 KB** | −64% |

Entry chunk 1870 KB → **640 KB** (194 KB gzip). FCP on `/` 298 ms → 217 ms.

### 2.3 React "update during render" warning (`P1`)

`useLocalStore` wrote to `localStorage` and dispatched `nik-store:*` events
*inside* the React state updater, so React saw a store write mid-render. Writes
now resolve from storage and happen outside the updater. Verified gone across
3 instrumented runs.

### 2.4 Breadcrumb lied on non-nav routes (`P2`)

Settings, Account and every route outside the sidebar groups showed
"Workspace › Home". Added an explicit route→title map. `/settings` now reads
**Workspace › Settings**.

### 2.5 `/faq` and `/support` 404'd (`P2`)

Both were linked from nowhere but returned 404 with a console error. They now
redirect — `/faq` → `/#faq` (a real section on the homepage), `/support` →
`/refunds` (the page that actually answers billing questions).

### 2.6 Repo clutter (`P3`)

- **124 unreachable modules** (~744 KB) removed with their tests.
- **41 stale root markdown reports** and 2 unused PNGs → `docs/archive/`.
- Tracked build artefact `tsconfig.node.tsbuildinfo` and `bun.lockb` removed and
  gitignored.

---

## 3. Route-by-route scan — production build

30 routes swept at 1440×900 with a seeded guest identity. Checks: HTTP state,
exactly one `h1`, real body text, no `Page Not Found`, no horizontal overflow,
no `pageerror`.

```
30/30 clean
```

| Route | h1 | Body | Notes |
| --- | --- | --- | --- |
| `/` | ✓ | 7297 | marketing homepage, editorial layout |
| `/home` | ✓ | 1668 | dashboard, 6 quick actions, right rail |
| `/notebooks` | ✓ | 598 | 5 views, table default |
| `/notebooks?archived=1` | ✓ | 598 | **now filters correctly** |
| `/settings`, `/appearance` | ✓ | 1927 | new surface, 8 rows |
| `/account-details` | ✓ | 1557 | |
| `/trash` | ✓ | 545 | |
| `/tasks` `/calendar` `/focus` | ✓ | 485 / 722 / 920 | |
| `/templates` `/shared` | ✓ | 1384 / 842 | |
| `/habit` `/money` | ✓ | 680 / 683 | **desktop surfaces, no longer mobile pages** |
| `/ai` `/playground` | ✓ | 809 / 1522 | |
| `/blog` `/privacy` `/terms` `/refunds` | ✓ | 4801 / 2312 / 1124 / 820 | |
| `/upgrade` | ✓ | 1103 | pricing text unchanged |
| `/faq` → `/` · `/support` → `/refunds` | ✓ | — | **no longer 404** |
| `/pdf-editor` `/scan-notes` | ✓ | 407 / 275 | |
| `/board` `/achievements` | ✓ | 121 / 224 | legacy chrome, see §4.2 |

Also: **0 axe violations** (WCAG 2.0/2.1/2.2 A+AA) on Settings in both themes
and on the desktop dashboard. **0 horizontal overflow** at 1440.

Gates: `tsc --noEmit` clean · **76 files / 713 tests** · build prerenders
**34 routes** · all 34 sitemap routes have HTML with valid JSON-LD.

---

## 4. Still broken or incomplete — not hidden

### 4.1 Sidebar links `/habit` and `/money` — **fixed in this pass**

These used to render mobile pages full screen (no shell, no breadcrumb,
`h1` = "Guest 👋"). Both are now real desktop surfaces:

- `DesktopHabit` reads the same `RoutineProvider` store the mobile screen uses,
  so a tick here is a tick there. Week strip, streaks, add/archive/delete.
- `DesktopMoney` reads the same `niknote.money.v1.local` records through a
  shared `useMoneyStore` hook. CSS bars, no chart library on the route.

Both render through `ResponsivePage`, so mobile still gets `MobileExperience`
untouched. `src/test/desktopShellRoutes.test.tsx` fails if either route goes
back to a mobile page.

### 4.2 `/board` and `/achievements` are still legacy mobile chrome (`P2`)

Both render inside the desktop route tree but use mobile-first UI: a back-arrow
header, gradient cards, no shell. `/board` is only ever linked from mobile, so
on desktop it is an orphan. `/achievements` no longer lies about a failed query
(see below), but its layout is still the mobile one.

**Not fixed:** redesigning both is next-phase work.

**Fixed in this pass:** `useBadges` was swallowing its query error, so
`/achievements` printed "0/0 badges earned" on any network failure — which
reads exactly like a genuinely empty account. The hook now exposes `error`,
the header says "Could not load badges", and the page shows a panel that
states what is and is not affected. A dead query is now visibly dead.

### 4.3 Cloudflare Workers build is red (`P2`, pre-existing)

`Workers Builds: niknote` fails on `main` and on this branch, **before** any of
my commits (`main` @ `6860863` already showed `failure`). There is no
`wrangler.toml` in the repo, yet the Cloudflare integration is attached to the
GitHub repo, so it builds and fails on every push. Vercel is the real host.
Either remove the Cloudflare integration or add a proper config — I left it
alone because deleting someone's CI integration is not an audit fix.

### 4.4 Free-form dashboard reordering is still not shipped

Reordering remains spacing/expanded-collapsed, not arbitrary drag placement.
Unchanged from the previous report; not smuggled in.

### 4.5 Untested against real infrastructure

Supabase and Google Fonts are unreachable from this sandbox
(`ERR_CONNECTION_CLOSED`). So: **no claim** about cloud sync, auth round-trips,
badge unlocks, payment capture, or Razorpay end-to-end. Those paths compile and
their unit tests pass; they were not exercised against live services.

---

## 5. Deep research — what to do next

Everything in the previous fix list shipped (see §7). What remains:

### Fix first

1. **`/board` and `/achievements` desktop chrome** (§4.2). The last two screens
   still wearing mobile clothes.
2. **Vertical keyboard scroll in the other views.** j/k works in the table
   view; Board, Gallery and List still need arrow traversal.
3. **Cloudflare integration cleanup.** `wrangler.toml` now exists so the build
   can succeed, but if Workers is not meant to host this, remove the
   integration in the Cloudflare dashboard — a permanently red check trains
   everyone to ignore CI.
4. **Budget editing in DesktopMoney.** The budget is read and displayed, but
   the mobile screen is still the only place to change it.

### Upgrade

5. **Perf, round three.** `/` still ships a 641 KB entry chunk. Route-level
   splitting of the editor is the next win; the chart already left the
   critical path (325 KB before FCP on `/home`).
6. **`prefers-reduced-transparency`.** Already honours reduced-motion and now
   contrast/forced-colors; transparency is the last one.
7. **Search across spaces.** The palette searches content; it cannot yet scope
   to one space with a prefix like `in:college`.

### New features worth shipping

8. **Capture to a chosen space.** Quick capture always writes to Inbox today;
   a trailing tag (`Buy ink #college`) would route it.
9. **Reminder scheduling for habits.** The data model has `reminders` and
   `reminderOn`; nothing in the desktop UI sets them yet.
10. **Bulk actions in other views.** Bulk works in the table; Board and Gallery
    have no selection affordance.
11. **Export the ledger.** Money data is local-only; a CSV export is the
    honest counterpart to "on this device only".

### Do not build

- Another theme. Three is right: Paper, Midnight, System.
- A fourth notes view. Five already covers table/board/gallery/list/calendar.
- Anything that needs a number I cannot measure here (conversion, retention).

## 6. Final gates

| Gate | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| Tests | **79 files / 730 tests pass** |
| Production build | exit 0, 34 routes prerendered |
| Route sweep | **30/30 clean** |
| axe (WCAG 2.2 AA) | **0 violations** across `/habit` `/money` `/notebooks` `/settings` `/home` `/templates`, light + dark |
| Horizontal overflow @1440 | **0** |
| JS before FCP on `/home` | **325 KB** (chart chunk deferred) |
| JS on `/` | **1031 KB** (was 2786 KB) |
| React render warnings | **0** |

---

## 7. Second delivery — the fix list, done

Shipped after the first deploy, same branch, PR #52.

### Desktop surfaces for the two trapped nav entries

`DesktopHabit` and `DesktopMoney` — the two sidebar entries that used to dump
users into the mobile app. Same stores as mobile, so nothing forks:

| | Habit | Money |
| --- | --- | --- |
| Store | `RoutineProvider` (`useRoutine`) | `useMoneyStore` → `niknote.money.v1.local` |
| Reads | same entries map | same `{ txs, goals, bills, currency, budget }` |
| Writes | `toggleHabitDone`, `addHabit` | `addTx`, `addGoal`, `addToGoal` |
| Mobile impact | none — `ResponsivePage` still serves `MobileExperience` | none |

Verified in both themes: shell present, breadcrumb reads
`Plan & Focus › Habit Tracker` / `Tools › Money Tracker`, one `h1`, no overflow,
0 axe violations, body content 680 / 989 chars (was mobile chrome with none).

### Keyboard row navigation

`j` / `k` and `↑` / `↓` move a row cursor in the My Notes table, `Home` / `End`
jump to the first and last row, `Enter` opens, `Escape` clears. Typing in any
input, or an open menu/modal, is never intercepted. Both keys are listed in
Settings › Keyboard.

### Failure states that told the truth

`useBadges` swallowed its error; `/achievements` printed `0/0 badges earned`
on any network failure. Now: hook exposes `error`, header reads "Could not load
badges", panel explains that streak and habits are still saved locally.

### Bundle: the chart left the critical path

`AnalyticsPanel` (the only recharts consumer on the dashboard) is now
`lazy()` with a matching-height skeleton. Verified by intercepting every script
request and aborting it: **no chart script fires eagerly** on `/home`, and the
chunk does not appear in `modulepreload` tags.

| | Before | After |
| --- | --- | --- |
| Scripts before FCP on `/home` | 325 KB (already) | **325 KB** |
| Chart chunk | in the eager graph | deferred (~390 KB) |
| `AnalyticsPanel` in preload tags | yes (static) | **no** |

### Accessibility: what axe caught in my own new code

Three real defects, all fixed, none shipped:

1. **`nested-interactive`** on template cards — I had put the quick-create
   button inside the card button. A keyboard trap as well as invalid HTML. The
   card is now two sibling buttons.
2. **`color-contrast`** on the habit week strip day numbers at 9px.
3. **`label-content-name-mismatch`** on the account button and template cards —
   hand-written `aria-label`s that disagreed with the visible text
   (WCAG 2.5.3). Removed where real text exists.

Final: **0 violations** on six routes × two themes.

### Dates: one rule

`src/components/desktop/dates.ts` is now the only place desktop date wording
lives. The same note used to read "28 Nov 2026" in the table, "Today" in the
rail and "3h ago" in a tooltip. Rule: `Just now` → `12m ago` → `3h ago` →
`Yesterday` → weekday → `12 Nov` → `12 Nov 2025`. Eight unit tests pin it.

### New features

- **⌘⇧Space quick capture** — one field, saves to My Notes without leaving the
  page. `Enter` saves, `⇧Enter` saves and opens, `Esc` cancels.
- **"On this device only"** chip in the command bar for guests — the honest
  counterpart to the upgrade prompt, not a second sales banner.
- **One-click template → note.** The card still opens the prefilled editor;
  the corner badge writes the note directly.
- **Bulk note actions** — tick rows to archive, move to a space, or trash, each
  with undo.

### Cloudflare

`wrangler.toml` now describes the project as the static Vite SPA it is. The
Workers build had no config to read, so it guessed and failed. Whether to keep
Workers at all is a dashboard decision, flagged in §5.3 rather than made
unilaterally.
