-- ============================================================
-- Phase 3 — persistence for the extensibility surfaces.
--
-- Two tables, one RLS model, matching the convention already used by
-- notebooks / pages / knowledge_documents: an owner column plus one
-- policy per command, all keyed on auth.uid().
--
-- Design notes
-- ------------
-- * `user_skills` holds both built-in copies and user-authored skills.
--   Built-ins live in the bundle; a row here means the user edited,
--   imported or overrode one. `is_builtin` is informational, never
--   trusted for authorisation.
-- * The body is capped at 40 000 characters and the manifest must be an
--   object, mirroring the client-side validator in
--   src/lib/skills/registry.ts. The database refuses shapes the app
--   would refuse, so a hand-crafted request cannot store something the
--   runtime would then reject at run time.
-- * `user_workflows` stores the graph as jsonb. There is no server-side
--   execution: the engine runs in the browser, so the column only has to
--   preserve what the builder produced.
-- * `updated_at` is maintained by trigger, not by the client, so clock
--   skew cannot reorder the library.
-- ============================================================

create extension if not exists "pgcrypto";

-- ── Skills ───────────────────────────────────────────────────
create table if not exists public.user_skills (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null default 'study',
  version text not null default '1.0.0',
  author text not null default '',
  -- The whole validated manifest, kept verbatim so a round-trip through the
  -- database cannot lose a field the runtime depends on.
  manifest jsonb not null,
  body text not null,
  is_builtin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint user_skills_id_shape check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  constraint user_skills_name_len check (char_length(name) between 1 and 80),
  constraint user_skills_body_len check (char_length(body) between 1 and 40000),
  constraint user_skills_manifest_object check (jsonb_typeof(manifest) = 'object'),
  -- Defence in depth: the manifest's own id must match the row id, so a
  -- renamed row cannot smuggle a different skill identity.
  constraint user_skills_manifest_id_match check (manifest->>'id' = id)
);

comment on table public.user_skills is
  'User-owned skills. The body is a template; it is never executed as code.';

create index if not exists user_skills_owner_idx
  on public.user_skills (user_id, updated_at desc);

-- ── Workflows ────────────────────────────────────────────────
create table if not exists public.user_workflows (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  -- { nodes: WorkflowNode[], variables: WorkflowVariable[] }
  graph jsonb not null,
  status text not null default 'draft',
  version integer not null default 1,
  execution_count integer not null default 0,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint user_workflows_name_len check (char_length(name) between 1 and 120),
  constraint user_workflows_status check (status in ('draft', 'active', 'archived')),
  constraint user_workflows_graph_object check (jsonb_typeof(graph) = 'object'),
  constraint user_workflows_graph_has_nodes check (jsonb_typeof(graph->'nodes') = 'array'),
  constraint user_workflows_version_positive check (version >= 1)
);

comment on table public.user_workflows is
  'User-authored workflow graphs. Executed in the browser only; never by the database.';

create index if not exists user_workflows_owner_idx
  on public.user_workflows (user_id, updated_at desc);

-- ── updated_at trigger ───────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_skills_touch_updated_at on public.user_skills;
create trigger user_skills_touch_updated_at
  before update on public.user_skills
  for each row execute function public.touch_updated_at();

drop trigger if exists user_workflows_touch_updated_at on public.user_workflows;
create trigger user_workflows_touch_updated_at
  before update on public.user_workflows
  for each row execute function public.touch_updated_at();

-- ── RLS ──────────────────────────────────────────────────────
alter table public.user_skills enable row level security;
alter table public.user_workflows enable row level security;

-- Skills: four explicit policies, one per command.
drop policy if exists user_skills_select_owner on public.user_skills;
create policy user_skills_select_owner on public.user_skills
  for select using (user_id = auth.uid());

drop policy if exists user_skills_insert_owner on public.user_skills;
create policy user_skills_insert_owner on public.user_skills
  for insert with check (user_id = auth.uid());

drop policy if exists user_skills_update_owner on public.user_skills;
create policy user_skills_update_owner on public.user_skills
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists user_skills_delete_owner on public.user_skills;
create policy user_skills_delete_owner on public.user_skills
  for delete using (user_id = auth.uid());

-- Workflows: same shape.
drop policy if exists user_workflows_select_owner on public.user_workflows;
create policy user_workflows_select_owner on public.user_workflows
  for select using (user_id = auth.uid());

drop policy if exists user_workflows_insert_owner on public.user_workflows;
create policy user_workflows_insert_owner on public.user_workflows
  for insert with check (user_id = auth.uid());

drop policy if exists user_workflows_update_owner on public.user_workflows;
create policy user_workflows_update_owner on public.user_workflows
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists user_workflows_delete_owner on public.user_workflows;
create policy user_workflows_delete_owner on public.user_workflows
  for delete using (user_id = auth.uid());
