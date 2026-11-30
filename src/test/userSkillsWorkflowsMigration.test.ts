// ============================================================
// Guard for the skills/workflows migration.
//
// The SQL file is the reviewable artefact; this test fails if a later edit
// removes an owner check, drops a policy, or relaxes a constraint that the
// client relies on. It asserts what the file *says* — the live database was
// verified separately with `pg_policies` / `pg_constraint` queries.
// ============================================================

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migrationPath = 'supabase/migrations/20261130120000_create_user_skills_and_workflows.sql';
const migration = readFileSync(migrationPath, 'utf8');

describe('user_skills + user_workflows migration', () => {
  it('creates both tables owned by an auth user', () => {
    expect(migration).toMatch(/create table if not exists public\.user_skills/i);
    expect(migration).toMatch(/create table if not exists public\.user_workflows/i);
    const ownerRefs = migration.match(/user_id uuid not null references auth\.users\(id\) on delete cascade/g) ?? [];
    expect(ownerRefs).toHaveLength(2);
  });

  it('enables RLS and defines exactly four owner policies per table', () => {
    expect(migration).toMatch(/alter table public\.user_skills enable row level security/i);
    expect(migration).toMatch(/alter table public\.user_workflows enable row level security/i);

    for (const table of ['user_skills', 'user_workflows']) {
      for (const command of ['select', 'insert', 'update', 'delete']) {
        expect(migration).toMatch(new RegExp(`create policy ${table}_${command}_owner on public\\.${table}`, 'i'));
      }
      // Every policy must be scoped to the caller.
      const policyBlocks = migration.match(new RegExp(`create policy ${table}_\\w+_owner[^;]+;`, 'gi')) ?? [];
      expect(policyBlocks).toHaveLength(4);
      for (const block of policyBlocks) {
        expect(block).toMatch(/auth\.uid\(\)/);
      }
    }
  });

  it('caps the skill body and requires the manifest id to match the row id', () => {
    expect(migration).toMatch(/user_skills_body_len check \(char_length\(body\) between 1 and 40000\)/i);
    expect(migration).toMatch(/user_skills_manifest_id_match check \(manifest->>'id' = id\)/i);
    expect(migration).toMatch(/user_skills_id_shape check \(id ~ '\^\[a-z0-9\]/i);
  });

  it('requires a workflow graph with a nodes array', () => {
    expect(migration).toMatch(/user_workflows_graph_object check \(jsonb_typeof\(graph\) = 'object'\)/i);
    expect(migration).toMatch(/user_workflows_graph_has_nodes check \(jsonb_typeof\(graph->'nodes'\) = 'array'\)/i);
    expect(migration).toMatch(/user_workflows_status check \(status in \('draft', 'active', 'archived'\)\)/i);
  });

  it('maintains updated_at in the database rather than trusting the client', () => {
    expect(migration).toMatch(/create or replace function public\.touch_updated_at/i);
    expect(migration).toMatch(/create trigger user_skills_touch_updated_at/i);
    expect(migration).toMatch(/create trigger user_workflows_touch_updated_at/i);
  });

  it('says out loud that skill bodies are never executed', () => {
    expect(migration).toMatch(/never executed as code/i);
  });
});
