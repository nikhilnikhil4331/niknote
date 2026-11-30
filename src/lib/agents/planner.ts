// ============================================================
// Deterministic multi-agent planner.
//
// Why deterministic: a planner that calls a model to decide its own plan is
// untestable, costs a request per turn, and can hallucinate steps that the
// executor then has to fake. This planner decomposes by keyword and returns a
// plan whose steps are all real. When nothing matches it returns a single
// general step instead of pretending to have orchestrated something.
// ============================================================

import type { AgentType } from '@/agents/orchestrator';
import type { SkillToolId } from '@/lib/skills/registry';

export type PlanStepKind = 'agent' | 'skill';

export interface PlanStep {
  id: string;
  kind: PlanStepKind;
  /** Agent type for `agent` steps, skill id for `skill` steps. */
  target: string;
  label: string;
  /** What this step consumes from the previous step's output. */
  inputFrom: 'user' | 'previous' | 'none';
  tools: SkillToolId[];
}

export interface Plan {
  goal: string;
  steps: PlanStep[];
  /** True when a rule matched; false means the single-step fallback ran. */
  matched: boolean;
}

interface Rule {
  test: RegExp;
  steps: Array<Omit<PlanStep, 'id'>>;
}

/**
 * Ordered rules. First match wins: the plan is the *shape* of the work, so a
 * "make notes then a quiz" request must not also pick up the generic quiz rule.
 */
const RULES: Rule[] = [
  {
    test: /(notes?|summary|summari[sz]e).*(quiz|test|mcq)|(quiz|test|mcq).*(notes?|summary)/i,
    steps: [
      {
        kind: 'agent',
        target: 'notes' satisfies AgentType,
        label: 'Draft structured notes',
        inputFrom: 'user',
        tools: [],
      },
      {
        kind: 'agent',
        target: 'quiz' satisfies AgentType,
        label: 'Build a quiz from those notes',
        inputFrom: 'previous',
        tools: [],
      },
    ],
  },
  {
    test: /(flashcards?|cards?)/i,
    steps: [
      {
        kind: 'agent',
        target: 'notes' satisfies AgentType,
        label: 'Extract the key facts',
        inputFrom: 'user',
        tools: [],
      },
      {
        kind: 'skill',
        target: 'flashcard-forge',
        label: 'Turn facts into flashcards',
        inputFrom: 'previous',
        tools: ['create_flashcards'],
      },
    ],
  },
  {
    test: /(revis|cheat.?sheet|last.?minute)/i,
    steps: [
      {
        kind: 'agent',
        target: 'revision' satisfies AgentType,
        label: 'Compress into a revision sheet',
        inputFrom: 'user',
        tools: [],
      },
    ],
  },
  {
    test: /(summari[sz]e|tl;?dr|short(en)? it)/i,
    steps: [
      {
        kind: 'skill',
        target: 'tldr',
        label: 'Condense the text',
        inputFrom: 'user',
        tools: ['read_current_note'],
      },
    ],
  },
  {
    test: /(translate|hindi|english|french|spanish|language)/i,
    steps: [
      {
        kind: 'agent',
        target: 'teacher' satisfies AgentType,
        label: 'Translate into the requested language',
        inputFrom: 'user',
        tools: [],
      },
    ],
  },
  {
    test: /(plan|schedule|timetable|routine|strategy)/i,
    steps: [
      {
        kind: 'agent',
        target: 'productivity' satisfies AgentType,
        label: 'Build a study plan',
        inputFrom: 'user',
        tools: [],
      },
    ],
  },
  {
    test: /(research|sources?|references?|cite)/i,
    steps: [
      {
        kind: 'agent',
        target: 'research' satisfies AgentType,
        label: 'Gather and structure research',
        inputFrom: 'user',
        tools: [],
      },
    ],
  },
  {
    test: /(diagram|flowchart|mind.?map|visual)/i,
    steps: [
      {
        kind: 'agent',
        target: 'diagram' satisfies AgentType,
        label: 'Lay out the diagram',
        inputFrom: 'user',
        tools: [],
      },
    ],
  },
  {
    test: /(homework|assignment|project|submit)/i,
    steps: [
      {
        kind: 'agent',
        target: 'assignment' satisfies AgentType,
        label: 'Work the assignment',
        inputFrom: 'user',
        tools: [],
      },
    ],
  },
];

const FALLBACK: Array<Omit<PlanStep, 'id'>> = [
  { kind: 'agent', target: 'teacher' satisfies AgentType, label: 'Explain the request', inputFrom: 'user', tools: [] },
];

/** Builds a plan. Pure: same input always produces the same plan. */
export function buildPlan(request: string): Plan {
  const goal = request.trim();
  const rule = goal ? RULES.find((candidate) => candidate.test.test(goal)) : undefined;
  const rawSteps = rule?.steps ?? FALLBACK;
  return {
    goal,
    matched: Boolean(rule),
    steps: rawSteps.map((step, index) => ({ ...step, id: `step-${index + 1}` })),
  };
}

/** Human-readable summary used by the UI; no claims beyond step count. */
export function describePlan(plan: Plan): string {
  if (!plan.matched) {
    return 'No multi-step rule matched, so this runs as a single explanation step.';
  }
  const labels = plan.steps.map((step) => step.label).join(' → ');
  return `${plan.steps.length}-step plan: ${labels}`;
}

// ============================================================
// Execution
// ============================================================

export interface PlanStepResult {
  stepId: string;
  status: 'completed' | 'failed' | 'skipped';
  output: string;
  error?: string;
  durationMs: number;
}

export interface PlanRunResult {
  goal: string;
  matched: boolean;
  status: 'completed' | 'failed';
  steps: PlanStepResult[];
  /** Which step stopped the run, when one did. */
  failedStepId?: string;
}

export interface RunPlanOptions {
  /** Executes an agent step. Injected so tests never reach a model. */
  runAgent: (agent: string, prompt: string) => Promise<string>;
  /** Executes a skill step. Injected for the same reason. */
  runSkill: (skillId: string, prompt: string) => Promise<string>;
  signal?: AbortSignal;
}

/**
 * Runs a plan in order, feeding each step the previous step's output when the
 * step declares `inputFrom: 'previous'`. Stops at the first failure and reports
 * it — it never fabricates a result for a step that did not run.
 */
export async function runPlan(plan: Plan, options: RunPlanOptions): Promise<PlanRunResult> {
  const results: PlanStepResult[] = [];
  let carry = plan.goal;

  for (const step of plan.steps) {
    if (options.signal?.aborted) {
      results.push({ stepId: step.id, status: 'skipped', output: '', error: 'Aborted', durationMs: 0 });
      continue;
    }

    const prompt = step.inputFrom === 'previous' ? carry : plan.goal;
    const startedAt = Date.now();

    try {
      const output =
        step.kind === 'agent'
          ? await options.runAgent(step.target, prompt)
          : await options.runSkill(step.target, prompt);

      if (typeof output !== 'string' || !output.trim()) {
        throw new Error('Step returned no content.');
      }

      results.push({ stepId: step.id, status: 'completed', output, durationMs: Date.now() - startedAt });
      carry = output;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Step failed.';
      results.push({ stepId: step.id, status: 'failed', output: '', error: message, durationMs: Date.now() - startedAt });
      return {
        goal: plan.goal,
        matched: plan.matched,
        status: 'failed',
        steps: results,
        failedStepId: step.id,
      };
    }
  }

  return { goal: plan.goal, matched: plan.matched, status: 'completed', steps: results };
}
