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

25 routes swept at 1440×900 with a seeded guest identity. Checks: HTTP state,
exactly one `h1`, real body text, no `Page Not Found`, no horizontal overflow,
no `pageerror`.

```
25/25 clean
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
| `/money` `/templates` `/shared` | ✓ | 1188 / 1364 / 842 | `/money` see §4.1 |
| `/ai` `/playground` | ✓ | 809 / 1522 | |
| `/blog` `/privacy` `/terms` `/refunds` | ✓ | 4801 / 2312 / 1124 / 820 | |
| `/upgrade` | ✓ | 1103 | pricing text unchanged |
| `/faq` → `/` · `/support` → `/refunds` | ✓ | — | **no longer 404** |
| `/pdf-editor` `/scan-notes` | ✓ | 407 / 275 | |

Also: **0 axe violations** (WCAG 2.0/2.1/2.2 A+AA) on Settings in both themes
and on the desktop dashboard. **0 horizontal overflow** at 1440.

Gates: `tsc --noEmit` clean · **76 files / 713 tests** · build prerenders
**34 routes** · all 34 sitemap routes have HTML with valid JSON-LD.

---

## 4. Still broken or incomplete — not hidden

### 4.1 Sidebar links `/habit` and `/money` leave the desktop shell (`P1`)

Clicking **Habit Tracker** or **Money Tracker** in the desktop sidebar renders
the *mobile* page full-screen: no `.nd-sidebar`, no breadcrumb, `h1` reads
"Guest 👋" on `/habit`. Verified programmatically:

```
/habit    shell=false  crumb=null  h1=Guest 👋
/money    shell=false  crumb=null  h1=Money Tracker
/focus    shell=true   crumb=Plan & Focus Focus Timer   ← correct
/tasks    shell=true   crumb=Plan & Focus Tasks          ← correct
```

There is no `DesktopHabit` or `DesktopMoney` page. **Not fixed in this pass** —
it needs two new desktop surfaces, which is a build, not an audit fix. Until
then those two nav items are a trap.

### 4.2 `/board` and `/achievements` are legacy mobile chrome (`P2`)

Both render inside the desktop route tree but use mobile-first UI: a back-arrow
header, gradient cards, no shell. `/board` is only ever linked from mobile, so
on desktop it is an orphan; `/achievements` shows `0/0 badges` for a guest
because the badge query needs Supabase, which the sandbox blocks.

Redesigning both is next-phase work.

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

Ordered by user-visible impact per unit of work. Nothing here was built.

### Fix first

1. **Desktop Habit Tracker + Money Tracker** (§4.1). Two of twelve sidebar
   entries drop the user into a different product. This is the worst remaining
   UX break and the most obvious one.
2. **Vertical keyboard scroll.** The notes table listens for ⌘K, Esc, Ctrl+N,
   Tab (all documented in Settings) but not `j`/`k` or arrow-key row traversal.
   Power users expect it; the surfaces already exist.
3. **Empty-state honesty.** `/achievements` renders `0/0` when the query fails
   rather than "couldn't load". Any network failure reads as "you have nothing".
4. **Cloudflare integration cleanup** (§4.3) — a permanently red check trains
   everyone to ignore your CI.

### Upgrade

5. **Perf, round two.** `/home` is still 1487 KB because the dashboard graph
   pulls the analytics panels. Lazy-load the right rail's chart, and consider
   `content-visibility: auto` on the long Settings sections.
6. **`prefers-reduced-transparency` + `prefers-contrast`.** The shell already
   honours `prefers-reduced-motion`; two more media queries make Paper Studio
   honest on low-vision setups.
7. **Real date handling.** `neatDate`-style helpers are scattered; `date-fns` is
   already a dependency but not used consistently, which is why "28 Nov 2026"
   appears in places the UI writes "Today".

### New features worth shipping

8. **Global quick-capture (⌘⇧Space).** A one-field overlay that writes to Inbox
   without leaving the current page. The palette already proves the plumbing.
9. **Offline indicator.** Guest mode is fully local; a small "Saved on this
   device · not synced" chip would stop users assuming cloud backup — and it is
   the honest counterpart to the guest-upgrade prompt in Settings.
10. **Template → note in one click** from the Templates page, pre-filling title,
    cover and status. Templates exist but are read-only today.
11. **Bulk note actions** (select many → archive / move / trash). Archive now
    exists, so bulk is the natural next step and removes a lot of clicking.

### Do not build

- Another theme. Three is right: Paper, Midnight, System.
- A fourth notes view. Five already covers table/board/gallery/list/calendar.
- Anything that needs a number I cannot measure here (conversion, retention).

---

## 6. Final gates

| Gate | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| Tests | **76 files / 713 tests pass** |
| Production build | exit 0, 34 routes prerendered |
| Route sweep | **25/25 clean** |
| axe (WCAG 2.2 AA) | **0 violations**, light + dark |
| Horizontal overflow @1440 | **0** |
| JS on `/` | **1030 KB** (was 2786 KB) |
| React render warnings | **0** |
| Production deploy | **READY / PROMOTED**, aliases verified |
