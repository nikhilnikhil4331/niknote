// ============================================================
// Persistence contract tests.
//
// The cloud transport is injected (`setCloudStore`), so every "cloud" assertion
// here runs against a deterministic fake. Nothing in this file proves the live
// Supabase path: the migration and its RLS policies were verified against the
// real project separately, and a deployed environment is the only place the
// browser → PostgREST leg is exercised.
// ============================================================

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// The Supabase client is built from the environment. Without these the client
// degrades to a no-op transport, which is exactly what "the cloud is
// unreachable" looks like — but it also makes this file depend on ambient
// config. Pin it so the tests describe one situation rather than whatever the
// machine happens to have exported.
vi.stubEnv('VITE_SUPABASE_URL', 'https://persistence-test.supabase.co');
vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-anon-key');

import {
  loadUserSkills,
  saveUserSkill,
  deleteUserSkill,
  loadUserWorkflows,
  saveUserWorkflow,
  deleteUserWorkflow,
  setCloudStore,
  type CloudStore,
} from '@/lib/skills/persistence';
import { BUILTIN_SKILLS } from '@/lib/skills/builtin';
import { createWorkflow } from '@/lib/workflow/builder';
import type { SkillDefinition } from '@/lib/skills/registry';

const USER_ID = '11111111-2222-3333-4444-555555555555';

const sampleSkill: SkillDefinition = {
  manifest: {
    id: 'test-skill',
    name: 'Test skill',
    description: 'A skill used by the persistence tests.',
    category: 'study',
    version: '1.0.0',
    author: 'Tests',
    inputs: ['input'],
    tools: [],
  },
  body: 'Summarise this:\n\n{{input}}',
};

interface FakeOptions {
  fail?: boolean;
  rows?: Record<string, unknown[]>;
}

function makeFake(options: FakeOptions = {}) {
  const calls: string[] = [];
  const rows: Record<string, unknown[]> = options.rows ?? {};
  const fake: CloudStore = {
    async select(table) {
      calls.push(`select:${table}`);
      if (options.fail) return { data: null, error: { message: 'network down' } };
      return { data: rows[table] ?? [], error: null };
    },
    async upsert(table, row) {
      calls.push(`upsert:${table}`);
      if (options.fail) return { error: { message: 'network down' } };
      rows[table] = [...(rows[table] ?? []).filter((entry) => (entry as { id: string }).id !== row.id), row];
      return { error: null };
    },
    async remove(table, id) {
      calls.push(`remove:${table}`);
      if (options.fail) return { error: { message: 'network down' } };
      rows[table] = (rows[table] ?? []).filter((entry) => (entry as { id: string }).id !== id);
      return { error: null };
    },
  };
  return { fake, calls, rows };
}

let restore: (() => void) | null = null;

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  restore?.();
  restore = null;
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('guest persistence (no account)', () => {
  it('saves a skill to this device and reports source=local', async () => {
    const result = await saveUserSkill(sampleSkill, null);
    expect(result.ok).toBe(true);
    expect(result.source).toBe('local');

    const loaded = await loadUserSkills(null);
    expect(loaded.data.map((skill) => skill.manifest.id)).toContain('test-skill');
    expect(loaded.source).toBe('local');
  });

  it('namespaces the fallback by owner so two accounts on one device cannot read each other', async () => {
    await saveUserSkill(sampleSkill, null);
    const other = await loadUserSkills(USER_ID === null ? null : 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    // Guest row is not visible to another owner id; with the cloud unreachable
    // this owner gets their own (empty) local key.
    expect(other.data).toEqual([]);
  });

  it('refuses to save a skill the runtime would reject, and stores nothing', async () => {
    const broken: SkillDefinition = { ...sampleSkill, manifest: { ...sampleSkill.manifest, id: 'X' } };
    const result = await saveUserSkill(broken, null);
    expect(result.ok).toBe(false);
    expect(result.source).toBe('none');
    expect(result.degradedReason).toMatch(/Not saved/);

    const loaded = await loadUserSkills(null);
    expect(loaded.data).toEqual([]);
  });

  it('deletes a device copy', async () => {
    await saveUserSkill(sampleSkill, null);
    const removed = await deleteUserSkill('test-skill', null);
    expect(removed.ok).toBe(true);
    const loaded = await loadUserSkills(null);
    expect(loaded.data).toEqual([]);
  });
});

describe('signed-in persistence (faked cloud transport)', () => {
  it('reads from the cloud and reports source=cloud', async () => {
    const { fake, calls } = makeFake({
      rows: {
        user_skills: [
          {
            id: 'test-skill',
            name: 'Test skill',
            description: '',
            category: 'study',
            version: '1.0.0',
            author: 'Tests',
            manifest: sampleSkill.manifest,
            body: sampleSkill.body,
            is_builtin: false,
            updated_at: new Date().toISOString(),
          },
        ],
      },
    });
    restore = setCloudStore(fake);

    const result = await loadUserSkills(USER_ID);
    expect(result.source).toBe('cloud');
    expect(result.data).toHaveLength(1);
    expect(result.data[0].body).toContain('{{input}}');
    expect(calls).toContain('select:user_skills');
  });

  it('writes to the cloud, including the denormalised columns the table checks', async () => {
    const { fake, rows } = makeFake();
    restore = setCloudStore(fake);

    const result = await saveUserSkill(sampleSkill, USER_ID);
    expect(result.ok).toBe(true);
    expect(result.source).toBe('cloud');

    const stored = (rows.user_skills ?? [])[0] as Record<string, unknown>;
    expect(stored.id).toBe('test-skill');
    expect(stored.user_id).toBe(USER_ID);
    expect(stored.name).toBe('Test skill');
    // The database constraint requires manifest->>'id' to equal the row id.
    expect((stored.manifest as { id: string }).id).toBe(stored.id);
  });

  it('falls back to the device when the cloud write fails, and says so', async () => {
    const { fake } = makeFake({ fail: true });
    restore = setCloudStore(fake);

    const result = await saveUserSkill(sampleSkill, USER_ID);
    expect(result.ok).toBe(true);
    expect(result.source).toBe('local');
    expect(result.degradedReason).toMatch(/Cloud save failed/);

    // The fallback copy survives so a reload is not data loss.
    const loaded = await loadUserSkills(USER_ID);
    expect(loaded.data.map((skill) => skill.manifest.id)).toContain('test-skill');
  });

  it('falls back to the device when the cloud read fails, and says so', async () => {
    const { fake } = makeFake({ fail: true });
    restore = setCloudStore(fake);
    // Seed a device copy first.
    await saveUserSkill(sampleSkill, USER_ID);

    const result = await loadUserSkills(USER_ID);
    expect(result.source).toBe('local');
    expect(result.degradedReason).toMatch(/could not be loaded/);
    expect(result.data).toHaveLength(1);
  });

  it('reports a failed delete instead of pretending it worked', async () => {
    const { fake } = makeFake({ fail: true });
    restore = setCloudStore(fake);

    const result = await deleteUserSkill('test-skill', USER_ID);
    expect(result.ok).toBe(false);
    expect(result.degradedReason).toMatch(/Cloud delete failed/);
  });
});

describe('workflow persistence', () => {
  it('saves a workflow to the device for guests', async () => {
    const workflow = createWorkflow('Essay planner');
    const result = await saveUserWorkflow(workflow, null);
    expect(result.ok).toBe(true);
    expect(result.source).toBe('local');

    const loaded = await loadUserWorkflows(null);
    expect(loaded.data.map((entry) => entry.name)).toContain('Essay planner');
    expect(loaded.data[0].nodes.length).toBeGreaterThan(0);
  });

  it('rejects a nameless workflow before it reaches any store', async () => {
    const workflow = { ...createWorkflow(''), };

    const result = await saveUserWorkflow(workflow, null);
    expect(result.ok).toBe(false);
    expect(result.source).toBe('none');
    expect(result.degradedReason).toMatch(/name/);
    expect(localStorage.length).toBe(0);
  });

  it('keeps graph round-trips lossless through the cloud shape', async () => {
    const { fake, rows } = makeFake();
    restore = setCloudStore(fake);

    const workflow = createWorkflow('Round trip');
    await saveUserWorkflow(workflow, USER_ID);

    const stored = (rows.user_workflows ?? [])[0] as Record<string, unknown>;
    const graph = stored.graph as { nodes: unknown[]; variables: unknown[] };
    // The table constraint requires graph->'nodes' to be an array.
    expect(Array.isArray(graph.nodes)).toBe(true);
    expect(graph.nodes).toHaveLength(workflow.nodes.length);
    expect(stored.status).toBe('draft');
  });

  it('drops a workflow from the device copy when deleted', async () => {
    const workflow = createWorkflow('Disposable');
    await saveUserWorkflow(workflow, null);
    await deleteUserWorkflow(workflow.id, null);

    const loaded = await loadUserWorkflows(null);
    expect(loaded.data).toEqual([]);
  });
});

describe('built-in skills are never mistaken for saved ones', () => {
  it('every built-in id is distinct from the test fixture', () => {
    const ids = BUILTIN_SKILLS.map((skill) => skill.manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(sampleSkill.manifest.id);
  });
});
