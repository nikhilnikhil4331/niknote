import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CircleDashed, Loader2, Route, TriangleAlert, XCircle } from 'lucide-react';
import { buildPlan, describePlan, runPlan, type PlanRunResult } from '@/lib/agents/planner';
import { getAIClient } from '@/lib/ai/client';
import { BUILTIN_SKILLS } from '@/lib/skills/builtin';
import { renderSkillPrompt } from '@/lib/skills/registry';
import { cn } from '@/lib/utils';

const EXAMPLES = [
  'Make notes then a quiz on photosynthesis',
  'Create flashcards for chapter 4',
  'Summarise this and tell me what is missing',
  'Build a two-week revision plan for trigonometry',
];

export default function AgentPlanPage() {
  const navigate = useNavigate();
  const [request, setRequest] = useState('');
  const [plan, setPlan] = useState<ReturnType<typeof buildPlan> | null>(null);
  const [result, setResult] = useState<PlanRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  function previewPlan() {
    setResult(null);
    setError('');
    setPlan(buildPlan(request));
  }

  async function execute() {
    if (!plan) return;
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const outcome = await runPlan(plan, {
        runAgent: async (agent, prompt) => {
          const completion = await getAIClient().complete({ prompt, mode: agentToMode(agent) });
          return completion.content;
        },
        runSkill: async (skillId, prompt) => {
          const skill = BUILTIN_SKILLS.find((candidate) => candidate.manifest.id === skillId);
          if (!skill) throw new Error(`Skill "${skillId}" is not installed.`);
          const rendered = renderSkillPrompt(skill, { input: prompt, note: prompt });
          const completion = await getAIClient().complete({
            prompt: rendered.prompt,
            mode: skill.manifest.mode ?? 'auto',
          });
          return completion.content;
        },
      });
      setResult(outcome);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The plan could not run.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="nik-desktop min-h-screen" style={{ background: 'var(--nd-bg)', color: 'var(--nd-ink)' }}>
      <header className="sticky top-0 z-30 border-b" style={{ background: 'var(--nd-panel)', borderColor: 'var(--nd-line)' }}>
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => navigate('/ai')}
            aria-label="Go back"
            className="grid h-9 w-9 place-items-center rounded-xl hover:bg-black/5"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold">Multi-step planner</h1>
            <p className="truncate text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
              Chains agents and skills into an ordered plan you can inspect before it runs.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-5">
        <section className="nd-card p-4">
          <label className="text-[11px] font-semibold">
            What do you want to do?
            <textarea
              value={request}
              onChange={(event) => setRequest(event.target.value)}
              rows={3}
              placeholder="e.g. make notes then a quiz on cell division"
              className="mt-1 w-full rounded-lg border px-2.5 py-2 text-[13px] font-normal"
              style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setRequest(example);
                  setPlan(buildPlan(example));
                  setResult(null);
                }}
                className="rounded-lg border px-2 py-1 text-[11px]"
                style={{ borderColor: 'var(--nd-line)', color: 'var(--nd-ink-2)' }}
              >
                {example}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={previewPlan}
              disabled={!request.trim()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold disabled:opacity-50"
              style={{ borderColor: 'var(--nd-line)' }}
            >
              <Route className="h-3.5 w-3.5" aria-hidden="true" /> Preview plan
            </button>
            <button
              type="button"
              onClick={execute}
              disabled={!plan || running}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold disabled:opacity-50"
              style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              {running ? 'Running…' : 'Run plan'}
            </button>
          </div>
          {error && (
            <p className="mt-2 rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-[12px] text-rose-800">{error}</p>
          )}
        </section>

        {plan && (
          <section className="nd-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[13.5px] font-bold">Plan</h2>
              <span className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ background: 'var(--nd-soft)', color: 'var(--nd-ink-2)' }}>
                {plan.matched ? 'rule matched' : 'single step'}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--nd-ink-2)' }}>
              {describePlan(plan)}
            </p>
            <ol className="mt-2.5 space-y-1.5">
              {plan.steps.map((step, index) => {
                const outcome = result?.steps.find((entry) => entry.stepId === step.id);
                return (
                  <li
                    key={step.id}
                    className="flex items-start gap-2 rounded-xl border p-2.5"
                    style={{ borderColor: 'var(--nd-line)' }}
                  >
                    <span
                      className={cn(
                        'grid h-5 w-5 flex-none place-items-center rounded-full text-[10px] font-bold',
                        outcome?.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : outcome?.status === 'failed'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-black/5',
                      )}
                    >
                      {outcome?.status === 'completed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : outcome?.status === 'failed' ? (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold">{step.label}</span>
                      <span className="block text-[10.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                        {step.kind} · {step.target}
                        {step.inputFrom === 'previous' && ' · uses the previous output'}
                      </span>
                      {outcome?.error && <span className="mt-0.5 block text-[11px] text-rose-700">{outcome.error}</span>}
                      {outcome?.status === 'completed' && (
                        <span className="mt-0.5 block whitespace-pre-wrap text-[11.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                          {outcome.output}
                        </span>
                      )}
                      {outcome?.status === 'skipped' && (
                        <span className="mt-0.5 flex items-center gap-1 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                          <CircleDashed className="h-3 w-3" aria-hidden="true" /> not run
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
            {result?.status === 'failed' && (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-50 p-2.5 text-[11.5px] text-amber-900">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden="true" />
                The plan stopped at step {result.failedStepId}. Later steps did not run, so no output is shown for them.
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function agentToMode(agent: string) {
  const map: Record<string, 'teacher' | 'notes' | 'deep' | 'quiz' | 'solver' | 'write' | 'auto'> = {
    teacher: 'teacher',
    notes: 'notes',
    doubt: 'deep',
    research: 'deep',
    diagram: 'teacher',
    revision: 'notes',
    quiz: 'quiz',
    assignment: 'solver',
    productivity: 'notes',
    handwriting: 'write',
    document: 'notes',
  };
  return map[agent] ?? 'auto';
}
