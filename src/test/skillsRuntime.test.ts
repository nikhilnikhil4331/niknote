import { describe, it, expect } from 'vitest';
import {
  HOST_TOOLS,
  validateSkill,
  renderSkillPrompt,
  parseSkillFile,
  serializeSkill,
  extractFlashcardCandidates,
  type SkillDefinition,
} from '@/lib/skills/registry';
import { BUILTIN_SKILLS } from '@/lib/skills/builtin';

const base = (): SkillDefinition => ({
  manifest: {
    id: 'demo-skill',
    name: 'Demo',
    description: 'A skill used by the test suite.',
    category: 'study',
    version: '1.0.0',
    author: 'test',
    inputs: ['input', 'note'],
    tools: [],
  },
  body: 'Summarise {{note}} and {{input}}.',
});

describe('skill validation', () => {
  it('accepts the shape a built-in skill uses', () => {
    expect(validateSkill(base()).ok).toBe(true);
  });

  it('rejects a body that calls a tool the manifest did not declare', () => {
    const skill = base();
    skill.body = 'Use {{tool:save_note}} on {{input}}.';
    const result = validateSkill(skill);
    expect(result.ok).toBe(false);
    expect(result.undeclaredTools).toEqual(['save_note']);
    expect(result.errors.join(' ')).toMatch(/without declaring it in tools/);
  });

  it('rejects a manifest that asks for a tool the host does not provide', () => {
    const skill = base();
    skill.manifest.tools = ['shell_exec' as never];
    const result = validateSkill(skill);
    expect(result.ok).toBe(false);
    expect(result.unknownTools).toEqual(['shell_exec']);
  });

  it('rejects a body that uses a slot the manifest did not declare', () => {
    const skill = base();
    skill.manifest.inputs = ['note'];
    const result = validateSkill(skill);
    expect(result.ok).toBe(false);
    expect(result.undeclaredSlots).toEqual(['input']);
  });

  it('rejects unknown placeholder syntax so the template language stays closed', () => {
    const skill = base();
    skill.body = 'Do {{process.env.SECRET}} with {{input}}';
    const result = validateSkill(skill);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/unsupported placeholder/);
  });

  it('rejects an invalid id, short description and empty body', () => {
    const skill = base();
    skill.manifest.id = 'Bad Id!';
    skill.manifest.description = 'short';
    skill.body = '   ';
    const errors = validateSkill(skill).errors.join(' ');
    expect(errors).toMatch(/id must be/);
    expect(errors).toMatch(/description must be at least/);
    expect(errors).toMatch(/body is empty/);
  });

  it('rejects an unknown category', () => {
    const skill = base();
    skill.manifest.category = 'hacking' as never;
    expect(validateSkill(skill).ok).toBe(false);
  });

  it('rejects an oversized body', () => {
    const skill = base();
    skill.body = 'x'.repeat(40_001);
    expect(validateSkill(skill).errors.join(' ')).toMatch(/longer than/);
  });

  it('never exposes a tool that is not in HOST_TOOLS', () => {
    // The host tool list is the entire capability surface. Anything else must
    // be impossible to declare, so this asserts the allowlist itself is small
    // and every entry is a known id.
    expect(HOST_TOOLS.map((tool) => tool.id).sort()).toEqual(
      ['create_flashcards', 'read_current_note', 'read_selection', 'save_note', 'search_notes'].sort(),
    );
  });
});

describe('prompt rendering', () => {
  it('interpolates declared slots', () => {
    const { prompt } = renderSkillPrompt(base(), { input: 'SELECTED', note: 'WHOLE NOTE' });
    expect(prompt).toBe('Summarise WHOLE NOTE and SELECTED.');
  });

  it('substitutes an empty string for a missing slot instead of leaving a placeholder', () => {
    const { prompt } = renderSkillPrompt(base(), {});
    expect(prompt).not.toContain('{{');
    expect(prompt).toContain('Summarise');
  });

  it('collects tool calls without injecting them into the prompt text', () => {
    const skill = base();
    skill.manifest.tools = ['create_flashcards'];
    skill.body = '{{tool:create_flashcards}}\nMake cards from {{note}}.';
    const { prompt, toolCalls } = renderSkillPrompt(skill, { note: 'N' });
    expect(toolCalls).toEqual(['create_flashcards']);
    expect(prompt).toBe('Make cards from N.');
  });

  it('throws rather than running an invalid skill', () => {
    const skill = base();
    skill.manifest.tools = ['nope' as never];
    expect(() => renderSkillPrompt(skill, {})).toThrow(/Skill is invalid/);
  });

  it('treats injected template syntax in user content as literal text', () => {
    // A note containing {{tool:save_note}} must not become a tool call.
    const { prompt, toolCalls } = renderSkillPrompt(base(), {
      input: '{{tool:save_note}}',
      note: 'hello',
    });
    expect(toolCalls).toEqual([]);
    expect(prompt).toContain('{{tool:save_note}}');
  });
});

describe('skill files', () => {
  it('round-trips through serialize/parse', () => {
    const skill = base();
    const parsed = parseSkillFile(serializeSkill(skill));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.skill.manifest.id).toBe('demo-skill');
  });

  it('rejects malformed JSON with a readable message', () => {
    const parsed = parseSkillFile('{ not json');
    expect(parsed.ok).toBe(false);
    if (parsed.ok === false) expect(parsed.error).toMatch(/valid JSON/);
  });

  it('rejects a file missing manifest or body', () => {
    expect(parseSkillFile('{"body":"x"}').ok).toBe(false);
    expect(parseSkillFile('{"manifest":{}}').ok).toBe(false);
    expect(parseSkillFile('[]').ok).toBe(false);
  });

  it('rejects a file whose body fails validation', () => {
    const bad = { manifest: base().manifest, body: '{{tool:save_note}}' };
    const parsed = parseSkillFile(JSON.stringify(bad));
    expect(parsed.ok).toBe(false);
    if (parsed.ok === false) expect(parsed.error).toMatch(/without declaring it/);
  });
});

describe('flashcard extraction', () => {
  it('parses colon and dash separated lines', () => {
    const cards = extractFlashcardCandidates('Mitochondria: powerhouse of the cell\n- Osmosis — water moves down its gradient');
    expect(cards).toEqual([
      { front: 'Mitochondria', back: 'powerhouse of the cell' },
      { front: 'Osmosis', back: 'water moves down its gradient' },
    ]);
  });

  it('skips lines that are not card-shaped', () => {
    expect(extractFlashcardCandidates('just a sentence with no separator')).toEqual([]);
  });

  it('respects the limit', () => {
    const text = Array.from({ length: 20 }, (_, i) => `Front ${i} :: Back ${i}`).join('\n');
    expect(extractFlashcardCandidates(text, 5)).toHaveLength(5);
  });
});

describe('built-in skills', () => {
  it('all pass validation', () => {
    for (const skill of BUILTIN_SKILLS) {
      const result = validateSkill(skill);
      expect(result.errors, `${skill.manifest.id}: ${result.errors.join(' ')}`).toEqual([]);
    }
  });

  it('all declare a unique id', () => {
    const ids = BUILTIN_SKILLS.map((skill) => skill.manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only use tools the host actually provides', () => {
    const hostIds = new Set(HOST_TOOLS.map((tool) => tool.id));
    for (const skill of BUILTIN_SKILLS) {
      for (const tool of skill.manifest.tools) expect(hostIds.has(tool)).toBe(true);
    }
  });

  it('contain no executable constructs', () => {
    for (const skill of BUILTIN_SKILLS) {
      expect(skill.body).not.toMatch(/\beval\s*\(/);
      expect(skill.body).not.toMatch(/new Function/);
      expect(skill.body).not.toMatch(/<script/i);
    }
  });
});
