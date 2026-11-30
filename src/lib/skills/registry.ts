// ============================================================
// NikNote Skill Runtime — the only place a skill is executed.
//
// Security model
// --------------
// A skill is untrusted text plus an untrusted manifest. It never gets a
// function reference, `eval`, `new Function`, a dynamic import, or access to
// `window`. It is executed as a *template*:
//
//   * `{{input}}` and `{{note}}` are the only interpolation sites, and only
//     when the manifest declares them.
//   * Tool calls are `{{tool:<id>}}`, validated against HOST_TOOLS below.
//     A skill cannot name a tool the host does not expose, so the manifest
//     cannot escalate: unknown ids fail validation at load time.
//   * Output is returned as plain text. The caller decides what to do with it
//     (insert into the editor, show in a preview). Nothing is ever rendered as
//     HTML — the editor path goes through React, so React escapes it.
//
// The manifest is validated structurally (no extra graph evaluation), so a
// malformed or hostile manifest fails closed with a readable reason.
// ============================================================

export type SkillToolId =
  | 'read_current_note'
  | 'read_selection'
  | 'create_flashcards'
  | 'save_note'
  | 'search_notes';

export interface SkillToolDefinition {
  id: SkillToolId;
  label: string;
  description: string;
  /** Tools that read from the workspace need the user to be in an editor context. */
  requiresEditor: boolean;
  /** Tools that write data are surfaced with a warning in Studio. */
  writesData: boolean;
}

export const HOST_TOOLS: readonly SkillToolDefinition[] = [
  {
    id: 'read_current_note',
    label: 'Read current note',
    description: 'Pass the open note text to the skill as {{note}}.',
    requiresEditor: true,
    writesData: false,
  },
  {
    id: 'read_selection',
    label: 'Read selection',
    description: 'Pass the selected text to the skill as {{input}}.',
    requiresEditor: true,
    writesData: false,
  },
  {
    id: 'create_flashcards',
    label: 'Create flashcards',
    description: 'Turn the skill output into flashcards the user can review.',
    requiresEditor: false,
    writesData: true,
  },
  {
    id: 'save_note',
    label: 'Save as note',
    description: 'Save the skill output as a new note.',
    requiresEditor: false,
    writesData: true,
  },
  {
    id: 'search_notes',
    label: 'Search notes',
    description: 'Run the skill prompt as a workspace search query.',
    requiresEditor: false,
    writesData: false,
  },
] as const;

const HOST_TOOL_IDS = new Set<string>(HOST_TOOLS.map((tool) => tool.id));

export type SkillCategory =
  | 'study'
  | 'writing'
  | 'research'
  | 'productivity'
  | 'language'
  | 'organise';

export const SKILL_CATEGORIES: readonly { id: SkillCategory; label: string }[] = [
  { id: 'study', label: 'Study' },
  { id: 'writing', label: 'Writing' },
  { id: 'research', label: 'Research' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'language', label: 'Language' },
  { id: 'organise', label: 'Organise' },
] as const;

export interface SkillManifest {
  id: string;
  name: string;
  description: string;
  category: SkillCategory;
  version: string;
  author: string;
  /** Interpolation slots the body is allowed to use. */
  inputs: Array<'input' | 'note'>;
  /** Host tools this skill may reference with {{tool:<id>}}. */
  tools: SkillToolId[];
  /** Which AI mode the body is meant for. Informational — never trusted for auth. */
  mode?: 'teacher' | 'notes' | 'deep' | 'quiz' | 'solver' | 'write' | 'auto';
  /** One worked example, shown in Studio. Optional and never auto-run. */
  example?: { input: string; output: string };
}

export interface SkillDefinition {
  manifest: SkillManifest;
  /** Markdown/plain-text template. Never HTML. */
  body: string;
}

export interface SkillValidation {
  ok: boolean;
  errors: string[];
  /** Tools declared in the body but not in the manifest's allowlist. */
  undeclaredTools: string[];
  /** Tools declared by the manifest that the host does not expose. */
  unknownTools: string[];
  /** Slots used by the body that the manifest does not declare. */
  undeclaredSlots: string[];
}

const SLOT_PATTERN = /\{\{\s*(input|note)\s*\}\}/g;
const TOOL_PATTERN = /\{\{\s*tool:([a-z_]+)\s*\}\}/g;
const ANY_PLACEHOLDER = /\{\{\s*([^{}]+?)\s*\}\}/g;
const MAX_BODY_LENGTH = 40_000;
const MAX_NAME_LENGTH = 80;

/** Structural validation. Pure, synchronous, no side effects. */
export function validateSkill(skill: SkillDefinition): SkillValidation {
  const errors: string[] = [];
  const manifest = skill.manifest;

  if (!manifest || typeof manifest !== 'object') {
    return {
      ok: false,
      errors: ['Manifest is missing or not an object.'],
      undeclaredTools: [],
      unknownTools: [],
      undeclaredSlots: [],
    };
  }

  if (!manifest.id || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(manifest.id)) {
    errors.push('id must be 2–64 characters: lowercase letters, digits and dashes.');
  }
  if (!manifest.name || manifest.name.length > MAX_NAME_LENGTH) {
    errors.push(`name is required and must be at most ${MAX_NAME_LENGTH} characters.`);
  }
  if (!manifest.description || manifest.description.length < 10) {
    errors.push('description must be at least 10 characters so the library is usable.');
  }
  if (!SKILL_CATEGORIES.some((category) => category.id === manifest.category)) {
    errors.push(`category must be one of: ${SKILL_CATEGORIES.map((c) => c.id).join(', ')}.`);
  }
  if (!Array.isArray(manifest.inputs)) {
    errors.push('inputs must be an array.');
  }
  if (!Array.isArray(manifest.tools)) {
    errors.push('tools must be an array (use [] when the skill needs no tools).');
  }

  const body = typeof skill.body === 'string' ? skill.body : '';
  if (!body.trim()) errors.push('body is empty.');
  if (body.length > MAX_BODY_LENGTH) {
    errors.push(`body is longer than ${MAX_BODY_LENGTH} characters.`);
  }

  const declaredTools = new Set<string>(Array.isArray(manifest.tools) ? manifest.tools.map(String) : []);
  const declaredSlots = new Set<string>(Array.isArray(manifest.inputs) ? manifest.inputs.map(String) : []);

  const unknownTools: string[] = [];
  for (const tool of declaredTools) {
    if (!HOST_TOOL_IDS.has(tool)) unknownTools.push(tool);
  }
  if (unknownTools.length) {
    errors.push(
      `tools not provided by the host: ${unknownTools.join(', ')}. Available: ${[...HOST_TOOL_IDS].join(', ')}.`,
    );
  }

  const usedTools = new Set<string>();
  for (const match of body.matchAll(TOOL_PATTERN)) usedTools.add(match[1]);
  const undeclaredTools = [...usedTools].filter((tool) => !declaredTools.has(tool));
  if (undeclaredTools.length) {
    errors.push(`body calls ${undeclaredTools.map((t) => `{{tool:${t}}}`).join(', ')} without declaring it in tools[].`);
  }

  const usedSlots = new Set<string>();
  for (const match of body.matchAll(SLOT_PATTERN)) usedSlots.add(match[1]);
  const undeclaredSlots = [...usedSlots].filter((slot) => !declaredSlots.has(slot));
  if (undeclaredSlots.length) {
    errors.push(`body uses ${undeclaredSlots.map((s) => `{{${s}}}`).join(', ')} without declaring it in inputs[].`);
  }

  // Any other `{{...}}` is not a supported construct. Rejecting it keeps the
  // template language closed: nothing can smuggle a new expression type in.
  for (const match of body.matchAll(ANY_PLACEHOLDER)) {
    const token = match[1];
    if (token === 'input' || token === 'note') continue;
    if (token.startsWith('tool:')) continue;
    errors.push(`unsupported placeholder {{${token}}}. Allowed: {{input}}, {{note}}, {{tool:<id>}}.`);
  }

  return {
    ok: errors.length === 0,
    errors,
    undeclaredTools,
    unknownTools,
    undeclaredSlots,
  };
}

export interface SkillRunContext {
  /** Selected text, when the host has one. */
  input?: string;
  /** Current note body, when the host has one. */
  note?: string;
}

export interface RenderSkillResult {
  /** Fully interpolated prompt, ready to hand to the AI engine. */
  prompt: string;
  /** Tools referenced by the body, in first-use order, for the host to execute. */
  toolCalls: SkillToolId[];
}

/**
 * Interpolates a validated skill into a prompt. Does not call the AI and does
 * not touch the DOM — the caller owns that, which keeps this testable.
 */
export function renderSkillPrompt(skill: SkillDefinition, context: SkillRunContext): RenderSkillResult {
  const validation = validateSkill(skill);
  if (!validation.ok) {
    throw new Error(`Skill is invalid: ${validation.errors.join(' ')}`);
  }

  const toolCalls: SkillToolId[] = [];
  let prompt = skill.body;

  prompt = prompt.replace(TOOL_PATTERN, (_match, id: string) => {
    if (!toolCalls.includes(id as SkillToolId)) toolCalls.push(id as SkillToolId);
    // Tools are executed by the host *before* the prompt is sent; at template
    // time the slot collapses to nothing so the prompt stays clean prose.
    return '';
  });

  prompt = prompt.replace(/\{\{\s*input\s*\}\}/g, () => context.input ?? '');
  prompt = prompt.replace(/\{\{\s*note\s*\}\}/g, () => context.note ?? '');

  return { prompt: prompt.replace(/[ \t]+\n/g, '\n').trim(), toolCalls };
}

/** Parses a `.nikskill.json` export. Returns a discriminated result, never throws. */
export function parseSkillFile(raw: string): { ok: true; skill: SkillDefinition } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'File must contain an object with "manifest" and "body".' };
  }
  const candidate = parsed as Partial<SkillDefinition>;
  if (!candidate.manifest || typeof candidate.body !== 'string') {
    return { ok: false, error: 'File must contain "manifest" and "body".' };
  }
  const skill: SkillDefinition = {
    manifest: candidate.manifest as SkillManifest,
    body: candidate.body,
  };
  const validation = validateSkill(skill);
  if (!validation.ok) {
    return { ok: false, error: validation.errors.join(' ') };
  }
  return { ok: true, skill };
}

export function serializeSkill(skill: SkillDefinition): string {
  return JSON.stringify({ manifest: skill.manifest, body: skill.body }, null, 2);
}

/** Turns a run of prose into flashcards without a model. Used by tool callers. */
export function extractFlashcardCandidates(text: string, limit = 12): Array<{ front: string; back: string }> {
  const cards: Array<{ front: string; back: string }> = [];
  for (const line of text.split('\n')) {
    const trimmed = line.replace(/^[-*•]\s*/, '').trim();
    if (!trimmed) continue;
    const split = trimmed.match(/^(.{3,120}?)\s*(?::|—|–|-{1,2})\s+(.{3,240})$/);
    if (!split) continue;
    cards.push({ front: split[1].trim(), back: split[2].trim() });
    if (cards.length >= limit) break;
  }
  return cards;
}
