// ============================================================
// Guards for the persistence + wiring work.
//
// These are deliberately brittle in one direction: they fail if a future change
// starts *claiming* more than it does. Source assertions are used because the
// failure they prevent ("the UI says saved to your account when it is on the
// device") is a copy decision, not a runtime one.
// ============================================================

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('persistence module', () => {
  const source = read('src/lib/skills/persistence.ts');

  it('exposes the injected store seam instead of hard-coding Supabase at call sites', () => {
    expect(source).toMatch(/export interface CloudStore/);
    expect(source).toMatch(/export function setCloudStore/);
    // Only the adapter may touch the Supabase client.
    const clientUses = source.match(/supabase\.from\(/g) ?? [];
    expect(clientUses.length).toBeLessThanOrEqual(3);
  });

  it('never silently succeeds: every failure path returns a reason', () => {
    expect(source).toMatch(/degradedReason/);
    // The three cloud failure branches must each explain themselves.
    expect(source).toMatch(/Cloud save failed/);
    expect(source).toMatch(/could not be loaded/);
    expect(source).toMatch(/Cloud delete failed/);
  });

  it('validates a skill before it can reach the database', () => {
    const validateIdx = source.indexOf('validateSkill(skill)');
    const upsertIdx = source.indexOf("store.upsert('user_skills'");
    expect(validateIdx).toBeGreaterThan(-1);
    expect(upsertIdx).toBeGreaterThan(validateIdx);
  });

  it('scopes device fallback keys by owner', () => {
    expect(source).toMatch(/function ownerKey/);
    expect(source).toMatch(/ownerKey\(SKILLS_LOCAL_KEY, userId\)/);
    expect(source).toMatch(/ownerKey\(WORKFLOWS_LOCAL_KEY, userId\)/);
  });
});

describe('Skills Studio honesty', () => {
  const source = read('src/pages/SkillsStudio.tsx');

  it('labels where the library really lives', () => {
    expect(source).toMatch(/Saved to your account/);
    expect(source).toMatch(/Saved on this device/);
    expect(source).toMatch(/Not saved yet/);
  });

  it('does not hydrate before auth settles', () => {
    expect(source).toMatch(/if \(authLoading\) return;/);
  });

  it('treats a guest as a device owner, not an account', () => {
    expect(source).toMatch(/user && !isGuest \? user\.id : null/);
  });

  it('offers insert only through the bridge, and says so when nothing is open', () => {
    expect(source).toMatch(/insertIntoEditor\(run\.output\)/);
    expect(source).toMatch(/No note is open in this tab/);
  });

  it('keeps built-ins visible even when a saved copy exists', () => {
    expect(source).toMatch(/const builtinIds = new Set\(BUILTIN_SKILLS/);
  });
});

describe('Workflow builder persistence', () => {
  const source = read('src/pages/WorkflowBuilder.tsx');

  it('saves, lists and deletes through the persistence module', () => {
    expect(source).toMatch(/saveUserWorkflow\(workflow, ownerId\)/);
    expect(source).toMatch(/loadUserWorkflows\(ownerId\)/);
    expect(source).toMatch(/deleteUserWorkflow\(id, ownerId\)/);
  });

  it('does not auto-open a saved workflow over the draft', () => {
    // Loading sets the library list only; opening is an explicit user action.
    const loadBlock = source.slice(source.indexOf('const result = await loadUserWorkflows'), source.indexOf('async function handleSave'));
    expect(loadBlock).not.toMatch(/setWorkflow\(/);
  });

  it('labels the storage location', () => {
    expect(source).toMatch(/Saved on this device/);
    expect(source).toMatch(/Saved to your account/);
  });
});

describe('editor bridge', () => {
  const bridge = read('src/lib/editor/contextBridge.ts');
  const index = read('src/pages/Index.tsx');

  it('publishes selection and note text from the editor', () => {
    expect(index).toMatch(/publishEditorSelection\(\{/);
    expect(index).toMatch(/noteText: getEditorPlainText\(\)/);
  });

  it('clears the snapshot on unmount', () => {
    expect(index).toMatch(/clearEditorSelection/);
  });

  it('inserts results as a new block after the current one, never over it', () => {
    expect(index).toMatch(/next\.splice\(index \+ 1, 0, block\)/);
    expect(index).toMatch(/STUDIO_INSERT_EVENT/);
  });

  it('marks the insert event cancelable so "no listener" is detectable', () => {
    expect(bridge).toMatch(/cancelable: true/);
    expect(bridge).toMatch(/defaultPrevented/);
  });

  it('keeps the snapshot in memory only — no storage write', () => {
    expect(bridge).not.toMatch(/localStorage/);
    expect(bridge).not.toMatch(/sessionStorage/);
  });
});
