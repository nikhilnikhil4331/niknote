import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildPlan, describePlan, runPlan, type Plan } from '@/lib/agents/planner';
import { createFakeAIClient, setAIClient, resetAIClient, getAIClient, gatewayAIClient } from '@/lib/ai/client';

describe('planner is deterministic', () => {
  it('produces the same plan for the same request', () => {
    const a = buildPlan('make notes and a quiz on thermodynamics');
    const b = buildPlan('make notes and a quiz on thermodynamics');
    expect(a.steps.map((s) => s.target)).toEqual(b.steps.map((s) => s.target));
  });

  it('composes notes → quiz as two ordered steps', () => {
    const plan = buildPlan('Create notes then a quiz on photosynthesis');
    expect(plan.matched).toBe(true);
    expect(plan.steps).toHaveLength(2);
    expect(plan.steps[0].target).toBe('notes');
    expect(plan.steps[1].target).toBe('quiz');
    // The second step consumes the first step's output, not the raw request.
    expect(plan.steps[1].inputFrom).toBe('previous');
  });

  it('routes flashcard requests through a skill step that declares its tool', () => {
    const plan = buildPlan('make flashcards for chapter 4');
    expect(plan.steps.at(-1)).toMatchObject({ kind: 'skill', target: 'flashcard-forge' });
    expect(plan.steps.at(-1)!.tools).toContain('create_flashcards');
  });

  it('falls back to a single explain step instead of over-claiming', () => {
    const plan = buildPlan('hello there');
    expect(plan.matched).toBe(false);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0].target).toBe('teacher');
    expect(describePlan(plan)).toMatch(/single explanation step/);
  });

  it('handles an empty request without inventing steps', () => {
    const plan = buildPlan('   ');
    expect(plan.steps).toHaveLength(1);
    expect(plan.matched).toBe(false);
  });

  it('always assigns stable, unique step ids', () => {
    for (const request of ['notes and quiz', 'flashcards', 'explain this', 'translate to hindi']) {
      const ids = buildPlan(request).steps.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids[0]).toBe('step-1');
    }
  });

  it('every step declares a target the executor can resolve', () => {
    const AGENTS = ['teacher', 'notes', 'quiz', 'revision', 'research', 'diagram', 'productivity', 'assignment'];
    for (const request of ['notes and quiz', 'flashcards', 'revision', 'summarize', 'translate', 'plan', 'research', 'diagram', 'homework']) {
      for (const step of buildPlan(request).steps) {
        if (step.kind === 'agent') expect(AGENTS).toContain(step.target);
        else expect(['tldr', 'flashcard-forge']).toContain(step.target);
      }
    }
  });
});

describe('plan execution', () => {
  it('feeds each step the previous output', async () => {
    const seen: Array<[string, string]> = [];
    const plan = buildPlan('make notes then a quiz on tides');
    const result = await runPlan(plan, {
      runAgent: async (agent, prompt) => {
        seen.push([agent, prompt]);
        return `${agent}-output`;
      },
      runSkill: async () => 'unused',
    });

    expect(result.status).toBe('completed');
    expect(seen).toEqual([
      ['notes', 'make notes then a quiz on tides'],
      ['quiz', 'notes-output'],
    ]);
    expect(result.steps.every((step) => step.status === 'completed')).toBe(true);
  });

  it('stops at the first failure and reports which step failed', async () => {
    const plan = buildPlan('make notes then a quiz on tides');
    const result = await runPlan(plan, {
      runAgent: async (agent) => {
        if (agent === 'quiz') throw new Error('model unavailable');
        return 'notes';
      },
      runSkill: async () => 'unused',
    });

    expect(result.status).toBe('failed');
    expect(result.failedStepId).toBe('step-2');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[1].error).toMatch(/model unavailable/);
    // The failed step must not carry fabricated output.
    expect(result.steps[1].output).toBe('');
  });

  it('treats an empty model response as a failure, not a success', async () => {
    const plan: Plan = buildPlan('revision sheet');
    const result = await runPlan(plan, {
      runAgent: async () => '   ',
      runSkill: async () => 'unused',
    });
    expect(result.status).toBe('failed');
    expect(result.steps[0].error).toMatch(/no content/);
  });

  it('marks remaining steps skipped when aborted', async () => {
    const controller = new AbortController();
    const plan = buildPlan('make notes then a quiz');
    const result = await runPlan(plan, {
      runAgent: async () => {
        controller.abort();
        return 'first';
      },
      runSkill: async () => 'unused',
      signal: controller.signal,
    });
    expect(result.steps[0].status).toBe('completed');
    expect(result.steps[1].status).toBe('skipped');
  });
});

describe('AI client injection', () => {
  afterEach(() => resetAIClient());

  it('defaults to the real gateway client', () => {
    expect(getAIClient()).toBe(gatewayAIClient);
  });

  it('lets a test swap in a deterministic fake and restore cleanly', async () => {
    const fake = createFakeAIClient((request) => `echo:${request.prompt}`);
    const restore = setAIClient(fake);

    const result = await getAIClient().complete({ prompt: 'summarise this' });
    expect(result).toEqual({ content: 'echo:summarise this', provider: 'fake', model: 'fake-model' });
    expect(fake.calls).toHaveLength(1);

    restore();
    expect(getAIClient()).toBe(gatewayAIClient);
  });

  it('a fake client never performs network I/O', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const restore = setAIClient(createFakeAIClient(() => 'offline answer'));
    await getAIClient().complete({ prompt: 'anything' });
    restore();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
