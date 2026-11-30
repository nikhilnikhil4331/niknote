// ============================================================
// Persistence for the extensibility surfaces (skills + workflows).
//
// Cloud-first with a local fallback, as agreed:
//   1. A signed-in, non-guest user reads and writes `public.user_skills` /
//      `public.user_workflows` (RLS: user_id = auth.uid()).
//   2. A guest — or a signed-in user whose request fails — falls back to
//      localStorage so nothing is silently lost.
//
// The caller is told which store answered via `PersistenceResult.source`, so
// the UI can say "saved on this device" instead of implying a cloud save that
// did not happen.
//
// Validation happens *before* the network: a skill that the runtime would
// reject is never written to the database, so the table cannot accumulate rows
// the app cannot run.
// ============================================================

import { supabase } from '@/integrations/supabase/client';
import { validateSkill, type SkillDefinition, type SkillManifest } from '@/lib/skills/registry';
import type { Workflow } from '@/services/workflow/WorkflowEngine';
import { validateWorkflow } from '@/lib/workflow/builder';

export type StorageSource = 'cloud' | 'local' | 'none';

export interface PersistenceResult<T> {
  ok: boolean;
  data: T;
  source: StorageSource;
  /** Present when the cloud write failed and the local fallback was used. */
  degradedReason?: string;
}

/**
 * The narrow slice of Supabase this module needs. Declaring it explicitly keeps
 * the module testable (a deterministic fake can be substituted) and stops the
 * persistence logic from depending on the whole client surface.
 */
export interface CloudStore {
  select(table: string, columns: string): Promise<{ data: unknown[] | null; error: { message: string } | null }>;
  upsert(table: string, row: Record<string, unknown>, onConflict: string): Promise<{ error: { message: string } | null }>;
  remove(table: string, id: string): Promise<{ error: { message: string } | null }>;
}

const supabaseCloudStore: CloudStore = {
  async select(table, columns) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order('updated_at', { ascending: false });
    return { data: (data as unknown[] | null) ?? null, error: error ? { message: error.message } : null };
  },
  async upsert(table, row, onConflict) {
    const { error } = await supabase.from(table).upsert(row, { onConflict });
    return { error: error ? { message: error.message } : null };
  },
  async remove(table, id) {
    const { error } = await supabase.from(table).delete().eq('id', id);
    return { error: error ? { message: error.message } : null };
  },
};

let store: CloudStore = supabaseCloudStore;

/** Test seam: swap the cloud transport. Returns a restore function. */
export function setCloudStore(next: CloudStore | null): () => void {
  const previous = store;
  store = next ?? supabaseCloudStore;
  return () => {
    store = previous;
  };
}

const SKILLS_LOCAL_KEY = 'niknote.skills.v1';
const WORKFLOWS_LOCAL_KEY = 'niknote.workflows.v1';

function ownerKey(base: string, userId?: string | null): string {
  return userId ? `${base}.${userId}` : base;
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Quota or private mode. The caller reports this rather than pretending.
    return false;
  }
}

function isCloudUser(userId?: string | null): userId is string {
  return Boolean(userId && /^[0-9a-f-]{36}$/i.test(userId));
}

// ── Skills ───────────────────────────────────────────────────

interface SkillRow {
  id: string;
  name: string;
  description: string;
  category: string;
  version: string;
  author: string;
  manifest: SkillManifest;
  body: string;
  is_builtin: boolean;
  updated_at: string;
}

function rowToSkill(row: SkillRow): SkillDefinition {
  // Trust the manifest column as the source of truth; the denormalised columns
  // exist for querying, not for reconstructing the skill.
  return { manifest: row.manifest, body: row.body };
}

function skillToRow(skill: SkillDefinition, userId: string, isBuiltin: boolean) {
  return {
    id: skill.manifest.id,
    user_id: userId,
    name: skill.manifest.name,
    description: skill.manifest.description,
    category: skill.manifest.category,
    version: skill.manifest.version,
    author: skill.manifest.author,
    manifest: skill.manifest,
    body: skill.body,
    is_builtin: isBuiltin,
  };
}

export async function loadUserSkills(userId?: string | null): Promise<PersistenceResult<SkillDefinition[]>> {
  const local = readLocal<SkillDefinition[]>(ownerKey(SKILLS_LOCAL_KEY, userId), []);

  if (!isCloudUser(userId)) {
    return { ok: true, data: local, source: local.length ? 'local' : 'none' };
  }

  const { data, error } = await store.select(
    'user_skills',
    'id,name,description,category,version,author,manifest,body,is_builtin,updated_at',
  );

  if (error) {
    return {
      ok: true,
      data: local,
      source: local.length ? 'local' : 'none',
      degradedReason: `Cloud skills could not be loaded (${error.message}); showing this device's copy.`,
    };
  }

  const cloud = (data ?? []).map((row) => rowToSkill(row as unknown as SkillRow));
  return { ok: true, data: cloud, source: 'cloud' };
}

export async function saveUserSkill(
  skill: SkillDefinition,
  userId?: string | null,
  isBuiltin = false,
): Promise<PersistenceResult<SkillDefinition>> {
  const validation = validateSkill(skill);
  if (!validation.ok) {
    return {
      ok: false,
      data: skill,
      source: 'none',
      degradedReason: `Not saved: ${validation.errors.join(' ')}`,
    };
  }

  const key = ownerKey(SKILLS_LOCAL_KEY, userId);
  const local = readLocal<SkillDefinition[]>(key, []);
  const mergedLocal = [...local.filter((entry) => entry.manifest.id !== skill.manifest.id), skill];

  if (!isCloudUser(userId)) {
    const written = writeLocal(key, mergedLocal);
    return {
      ok: written,
      data: skill,
      source: written ? 'local' : 'none',
      degradedReason: written ? undefined : 'This browser refused to store the skill (storage may be full).',
    };
  }

  const { error } = await store.upsert('user_skills', skillToRow(skill, userId, isBuiltin), 'id');

  if (error) {
    const written = writeLocal(key, mergedLocal);
    return {
      ok: written,
      data: skill,
      source: written ? 'local' : 'none',
      degradedReason: `Cloud save failed (${error.message}); ${written ? 'kept a copy on this device.' : 'nothing was stored.'}`,
    };
  }

  // Keep the device copy in step so an offline reload still shows the skill.
  writeLocal(key, mergedLocal);
  return { ok: true, data: skill, source: 'cloud' };
}

export async function deleteUserSkill(id: string, userId?: string | null): Promise<PersistenceResult<null>> {
  const key = ownerKey(SKILLS_LOCAL_KEY, userId);
  const local = readLocal<SkillDefinition[]>(key, []);
  writeLocal(
    key,
    local.filter((entry) => entry.manifest.id !== id),
  );

  if (!isCloudUser(userId)) return { ok: true, data: null, source: 'local' };

  const { error } = await store.remove('user_skills', id);
  if (error) {
    return { ok: false, data: null, source: 'local', degradedReason: `Cloud delete failed: ${error.message}` };
  }
  return { ok: true, data: null, source: 'cloud' };
}

// ── Workflows ────────────────────────────────────────────────

interface WorkflowRow {
  id: string;
  name: string;
  description: string;
  graph: { nodes: Workflow['nodes']; variables?: Workflow['variables'] };
  status: Workflow['status'];
  version: number;
  execution_count: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

function rowToWorkflow(row: WorkflowRow): Workflow {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    nodes: row.graph?.nodes ?? [],
    variables: row.graph?.variables ?? [],
    status: row.status,
    version: row.version,
    executionCount: row.execution_count,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

function workflowToRow(workflow: Workflow, userId: string) {
  return {
    id: workflow.id,
    user_id: userId,
    name: workflow.name,
    description: workflow.description,
    graph: { nodes: workflow.nodes, variables: workflow.variables },
    status: workflow.status,
    version: workflow.version,
    execution_count: workflow.executionCount,
  };
}

export async function loadUserWorkflows(userId?: string | null): Promise<PersistenceResult<Workflow[]>> {
  const local = readLocal<Workflow[]>(ownerKey(WORKFLOWS_LOCAL_KEY, userId), []);

  if (!isCloudUser(userId)) {
    return { ok: true, data: local, source: local.length ? 'local' : 'none' };
  }

  const { data, error } = await store.select(
    'user_workflows',
    'id,name,description,graph,status,version,execution_count,last_run_at,created_at,updated_at',
  );

  if (error) {
    return {
      ok: true,
      data: local,
      source: local.length ? 'local' : 'none',
      degradedReason: `Cloud workflows could not be loaded (${error.message}); showing this device's copy.`,
    };
  }

  return { ok: true, data: (data ?? []).map((row) => rowToWorkflow(row as unknown as WorkflowRow)), source: 'cloud' };
}

export async function saveUserWorkflow(
  workflow: Workflow,
  userId?: string | null,
): Promise<PersistenceResult<Workflow>> {
  // A draft may be invalid (that is what drafting means), but it must still be
  // structurally sane: at least a name and a nodes array. Run-time validation is
  // the builder's job, and it refuses to execute anything invalid.
  if (!workflow.nodes.length) {
    return { ok: false, data: workflow, source: 'none', degradedReason: 'Not saved: this workflow has no nodes.' };
  }
  if (!workflow.name.trim()) {
    return { ok: false, data: workflow, source: 'none', degradedReason: 'Not saved: give the workflow a name.' };
  }

  const key = ownerKey(WORKFLOWS_LOCAL_KEY, userId);
  const local = readLocal<Workflow[]>(key, []);
  const mergedLocal = [...local.filter((entry) => entry.id !== workflow.id), { ...workflow, updatedAt: Date.now() }];

  if (!isCloudUser(userId)) {
    const written = writeLocal(key, mergedLocal);
    return {
      ok: written,
      data: workflow,
      source: written ? 'local' : 'none',
      degradedReason: written ? undefined : 'This browser refused to store the workflow.',
    };
  }

  const { error } = await store.upsert('user_workflows', workflowToRow(workflow, userId), 'id');

  if (error) {
    const written = writeLocal(key, mergedLocal);
    return {
      ok: written,
      data: workflow,
      source: written ? 'local' : 'none',
      degradedReason: `Cloud save failed (${error.message}); ${written ? 'kept a copy on this device.' : 'nothing was stored.'}`,
    };
  }

  writeLocal(key, mergedLocal);
  return { ok: true, data: workflow, source: 'cloud' };
}

export async function deleteUserWorkflow(id: string, userId?: string | null): Promise<PersistenceResult<null>> {
  const key = ownerKey(WORKFLOWS_LOCAL_KEY, userId);
  const local = readLocal<Workflow[]>(key, []);
  writeLocal(
    key,
    local.filter((entry) => entry.id !== id),
  );

  if (!isCloudUser(userId)) return { ok: true, data: null, source: 'local' };

  const { error } = await store.remove('user_workflows', id);
  if (error) {
    return { ok: false, data: null, source: 'local', degradedReason: `Cloud delete failed: ${error.message}` };
  }
  return { ok: true, data: null, source: 'cloud' };
}

/** The same validation the builder runs, re-exported so pages stay consistent. */
export { validateWorkflow };
