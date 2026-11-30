import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, Copy, Database, Download, FilePlus2, FileUp, Loader2, NotebookPen, Play, Plus, Save,
  Sparkles, Trash2,
  TriangleAlert, Wand2,
} from 'lucide-react';
import {
  BUILTIN_SKILLS,
} from '@/lib/skills/builtin';
import {
  HOST_TOOLS,
  SKILL_CATEGORIES,
  parseSkillFile,
  renderSkillPrompt,
  serializeSkill,
  validateSkill,
  type SkillCategory,
  type SkillDefinition,
} from '@/lib/skills/registry';
import { getAIClient } from '@/lib/ai/client';
import {
  loadUserSkills,
  saveUserSkill,
  deleteUserSkill,
  type StorageSource,
} from '@/lib/skills/persistence';
import { useAuth } from '@/contexts/AuthContext';
import {
  getEditorSelection,
  insertIntoEditor,
  type EditorSelectionSnapshot,
} from '@/lib/editor/contextBridge';
import { cn } from '@/lib/utils';

interface RunState {
  status: 'idle' | 'running' | 'done' | 'error';
  output: string;
  error?: string;
  provider?: string;
  /**
   * True when the AI engine fell back to its offline synthesiser because no
   * provider was reachable. The UI must say so — presenting a local summary as
   * a model answer would be a false claim.
   */
  offline?: boolean;
}

const EMPTY_RUN: RunState = { status: 'idle', output: '' };

export default function SkillsStudio() {
  const navigate = useNavigate();
  const { user, isGuest, loading: authLoading } = useAuth();
  const [skills, setSkills] = useState<SkillDefinition[]>(BUILTIN_SKILLS);
  const [activeId, setActiveId] = useState(BUILTIN_SKILLS[0]?.manifest.id ?? '');
  const [category, setCategory] = useState<SkillCategory | 'all'>('all');
  const [selection, setSelection] = useState('');
  const [note, setNote] = useState('');
  const [run, setRun] = useState<RunState>(EMPTY_RUN);
  const [composing, setComposing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [storage, setStorage] = useState<{ source: StorageSource; note?: string }>({ source: 'none' });
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [editorContext, setEditorContext] = useState<EditorSelectionSnapshot | null>(() => getEditorSelection());
  const [inserted, setInserted] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ownerId = user && !isGuest ? user.id : null;

  const active = skills.find((skill) => skill.manifest.id === activeId) ?? skills[0];

  const visible = useMemo(
    () => (category === 'all' ? skills : skills.filter((skill) => skill.manifest.category === category)),
    [skills, category],
  );

  const validation = active ? validateSkill(active) : null;

  // If a note is open in another tab of the app, its last published selection is
  // already in memory. Read it once on mount and refresh when the user returns.
  useEffect(() => {
    const refresh = () => setEditorContext(getEditorSelection());
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  useEffect(() => {
    setRun(EMPTY_RUN);
  }, [activeId]);

  // Hydrate saved skills once auth settles. Built-ins stay first in the library
  // so a saved copy can never hide a shipped skill.
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    void (async () => {
      const result = await loadUserSkills(ownerId);
      if (cancelled) return;
      setStorage({ source: result.source, note: result.degradedReason });
      if (!result.data.length) return;
      setSkills((current) => {
        const builtinIds = new Set(BUILTIN_SKILLS.map((skill) => skill.manifest.id));
        const saved = result.data.filter((skill) => !builtinIds.has(skill.manifest.id));
        const overrides = new Map(result.data.map((skill) => [skill.manifest.id, skill]));
        const merged = current.map((skill) => overrides.get(skill.manifest.id) ?? skill);
        return [...merged, ...saved.filter((skill) => !current.some((c) => c.manifest.id === skill.manifest.id))];
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, ownerId]);

  function handleInsert() {
    if (!run.output) return;
    const ok = insertIntoEditor(run.output);
    if (ok) {
      setInserted(true);
      setTimeout(() => setInserted(false), 1800);
    } else {
      setRun((current) => ({
        ...current,
        error: 'No note is open in this tab. Open a note, then run the skill again — or copy the result.',
      }));
    }
  }

  async function handleSave() {
    if (!active) return;
    setSaveState('saving');
    const result = await saveUserSkill(active, ownerId, BUILTIN_SKILLS.some((s) => s.manifest.id === active.manifest.id));
    setStorage({ source: result.source, note: result.degradedReason });
    setSaveState(result.ok ? 'saved' : 'error');
    if (result.ok) setTimeout(() => setSaveState('idle'), 1800);
  }

  async function handleDeleteSaved() {
    if (!active) return;
    const result = await deleteUserSkill(active.manifest.id, ownerId);
    setStorage({ source: result.source, note: result.degradedReason });
    if (!result.ok) {
      setSaveState('error');
      return;
    }
    setSkills((current) => {
      const next = current.filter((skill) => skill.manifest.id !== active.manifest.id);
      return next.length ? next : BUILTIN_SKILLS;
    });
    setActiveId(BUILTIN_SKILLS[0]?.manifest.id ?? '');
  }

  async function handleRun() {
    if (!active) return;
    let prompt: string;
    try {
      prompt = renderSkillPrompt(active, { input: selection, note }).prompt;
    } catch (error) {
      setRun({ status: 'error', output: '', error: error instanceof Error ? error.message : 'Skill is invalid.' });
      return;
    }

    setRun({ status: 'running', output: '' });
    try {
      const result = await getAIClient().complete({ prompt, mode: active.manifest.mode ?? 'auto', context: note });
      setRun({
        status: 'done',
        output: result.content,
        provider: result.provider,
        offline: result.provider === 'local',
      });
    } catch (error) {
      setRun({
        status: 'error',
        output: '',
        error: error instanceof Error ? error.message : 'The skill could not run. Try again.',
      });
    }
  }

  function handleImport(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseSkillFile(String(reader.result ?? ''));
      if (parsed.ok === false) {
        setRun({ status: 'error', output: '', error: parsed.error });
        return;
      }
      const imported = parsed.skill;
      setSkills((current) => {
        const without = current.filter((skill) => skill.manifest.id !== imported.manifest.id);
        return [...without, imported];
      });
      setActiveId(imported.manifest.id);
      setRun(EMPTY_RUN);
    };
    reader.readAsText(file);
  }

  function handleExport() {
    if (!active) return;
    const blob = new Blob([serializeSkill(active)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${active.manifest.id}.nikskill.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopy() {
    if (!run.output) return;
    try {
      await navigator.clipboard.writeText(run.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setRun((current) => ({ ...current, error: 'Clipboard is blocked in this browser.' }));
    }
  }

  function handleNewSkill() {
    const id = `my-skill-${Date.now().toString(36).slice(-5)}`;
    const draft: SkillDefinition = {
      manifest: {
        id,
        name: 'My skill',
        description: 'Describe what this skill does so you can find it later.',
        category: 'study',
        version: '1.0.0',
        author: 'You',
        inputs: ['input'],
        tools: [],
        mode: 'auto',
      },
      body: 'Rewrite this more clearly:\n\n{{input}}',
    };
    setSkills((current) => [...current, draft]);
    setActiveId(id);
    setComposing(true);
  }

  function updateActive(patch: (skill: SkillDefinition) => SkillDefinition) {
    setSkills((current) => current.map((skill) => (skill.manifest.id === activeId ? patch(skill) : skill)));
  }

  return (
    <div className="nik-desktop min-h-screen" style={{ background: 'var(--nd-bg)', color: 'var(--nd-ink)' }}>
      <header className="sticky top-0 z-30 border-b" style={{ background: 'var(--nd-panel)', borderColor: 'var(--nd-line)' }}>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => navigate('/home')}
            aria-label="Go back"
            className="grid h-9 w-9 place-items-center rounded-xl hover:bg-black/5"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold">Skill Studio</h1>
            <p className="truncate text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
              Author, run and share skills. Nothing runs without your consent.
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) handleImport(file);
                event.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
              style={{ borderColor: 'var(--nd-line)' }}
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" /> Import
            </button>
            <button
              type="button"
              onClick={handleNewSkill}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
              style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New skill
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saveState === 'saving' || !active}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold disabled:opacity-60"
              style={{ borderColor: 'var(--nd-line)' }}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>
        {/* Storage truth: say where this library actually lives. */}
        <div
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-2 text-[11px]"
          style={{ color: 'var(--nd-ink-2)' }}
          role="status"
          aria-live="polite"
        >
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold"
            style={{ borderColor: 'var(--nd-line)' }}
          >
            <Database className="h-3 w-3" aria-hidden="true" />
            {storage.source === 'cloud'
              ? 'Saved to your account'
              : storage.source === 'local'
                ? 'Saved on this device'
                : 'Not saved yet'}
          </span>
          {saveState === 'error' && <span>Last save failed.</span>}
          {storage.note && <span className="min-w-0 break-words">{storage.note}</span>}
        </div>
      </header>

      <main className="mx-auto grid w-full min-w-0 max-w-6xl gap-4 px-4 py-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Library */}
        <aside className="nd-card h-fit min-w-0 p-3">
          <div className="mb-2 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={cn(
                'rounded-lg px-2 py-1 text-[11px] font-semibold',
                category === 'all' ? '' : 'hover:bg-black/5',
              )}
              style={category === 'all' ? { background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' } : undefined}
            >
              All
            </button>
            {SKILL_CATEGORIES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setCategory(entry.id)}
                className={cn(
                  'rounded-lg px-2 py-1 text-[11px] font-semibold',
                  category === entry.id ? '' : 'hover:bg-black/5',
                )}
                style={category === entry.id ? { background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' } : undefined}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <ul className="space-y-1">
            {visible.map((skill) => (
              <li key={skill.manifest.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(skill.manifest.id)}
                  aria-current={skill.manifest.id === activeId ? 'true' : undefined}
                  className={cn(
                    'w-full rounded-xl px-2.5 py-2 text-left',
                    skill.manifest.id === activeId ? 'ring-1' : 'hover:bg-black/5',
                  )}
                  style={skill.manifest.id === activeId ? { background: 'var(--nd-soft)', ['--tw-ring-color' as string]: 'var(--nd-brand)' } : undefined}
                >
                  <span className="block truncate text-[13px] font-semibold">{skill.manifest.name}</span>
                  <span className="block truncate text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                    {skill.manifest.description}
                  </span>
                </button>
              </li>
            ))}
            {visible.length === 0 && (
              <li className="px-2 py-6 text-center text-[12px]" style={{ color: 'var(--nd-ink-2)' }}>
                No skills in this category yet.
              </li>
            )}
          </ul>
        </aside>

        {/* Workspace */}
        <section className="min-w-0 space-y-4">
          {!active && (
            <div className="nd-card p-6 text-sm" style={{ color: 'var(--nd-ink-2)' }}>
              Import a skill or create one to get started.
            </div>
          )}

          {active && (
            <>
              <div className="nd-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold">{active.manifest.name}</h2>
                    <p className="mt-0.5 max-w-prose text-[12.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                      {active.manifest.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setComposing((value) => !value)}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold"
                      style={{ borderColor: 'var(--nd-line)' }}
                    >
                      {composing ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      {composing ? 'Done editing' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={handleExport}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold"
                      style={{ borderColor: 'var(--nd-line)' }}
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export
                    </button>
                    {!BUILTIN_SKILLS.some((skill) => skill.manifest.id === active.manifest.id) && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteSaved()}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold text-rose-600"
                        style={{ borderColor: 'var(--nd-line)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                      </button>
                    )}
                  </div>
                </div>

                {composing && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="text-[11px] font-semibold">
                      Name
                      <input
                        value={active.manifest.name}
                        onChange={(event) =>
                          updateActive((skill) => ({ ...skill, manifest: { ...skill.manifest, name: event.target.value } }))
                        }
                        className="mt-1 w-full rounded-lg border px-2 py-1.5 text-[13px] font-normal"
                        style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                      />
                    </label>
                    <label className="text-[11px] font-semibold">
                      Description
                      <input
                        value={active.manifest.description}
                        onChange={(event) =>
                          updateActive((skill) => ({
                            ...skill,
                            manifest: { ...skill.manifest, description: event.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border px-2 py-1.5 text-[13px] font-normal"
                        style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                      />
                    </label>
                    <label className="text-[11px] font-semibold sm:col-span-2">
                      Prompt template — use {'{{input}}'}, {'{{note}}'} and declared tools
                      <textarea
                        value={active.body}
                        onChange={(event) => updateActive((skill) => ({ ...skill, body: event.target.value }))}
                        rows={8}
                        className="mt-1 w-full rounded-lg border px-2 py-1.5 font-mono text-[12px] font-normal leading-relaxed"
                        style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                      />
                    </label>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {active.manifest.tools.length === 0 ? (
                    <span className="rounded-md px-2 py-0.5 text-[11px]" style={{ background: 'var(--nd-soft)', color: 'var(--nd-ink-2)' }}>
                      No tools — text only
                    </span>
                  ) : (
                    active.manifest.tools.map((toolId) => {
                      const tool = HOST_TOOLS.find((entry) => entry.id === toolId);
                      return (
                        <span
                          key={toolId}
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                          style={{ background: 'var(--nd-soft)', color: 'var(--nd-ink-2)' }}
                          title={tool?.description}
                        >
                          {tool?.label ?? toolId}
                        </span>
                      );
                    })
                  )}
                </div>

                {validation && !validation.ok && (
                  <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[12px] text-amber-900">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> This skill cannot run yet
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {validation.errors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="nd-card p-4">
                {editorContext && (editorContext.text || editorContext.noteText) && (
                  <div
                    className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-2"
                    style={{ borderColor: 'var(--nd-line)' }}
                  >
                    <span className="min-w-0 flex-1 break-words text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                      {editorContext.text
                        ? `Selected in your open note: “${editorContext.text.slice(0, 120)}${editorContext.text.length > 120 ? '…' : ''}”`
                        : 'A note is open in this tab.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (editorContext.text) setSelection(editorContext.text);
                        if (editorContext.noteText) setNote(editorContext.noteText);
                      }}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold"
                      style={{ borderColor: 'var(--nd-line)' }}
                    >
                      <NotebookPen className="h-3 w-3" aria-hidden="true" /> Use open note
                    </button>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-[11px] font-semibold">
                    Selection · {'{{input}}'}
                    <textarea
                      value={selection}
                      onChange={(event) => setSelection(event.target.value)}
                      rows={4}
                      placeholder="Paste or write the text this skill should work on."
                      className="mt-1 w-full rounded-lg border px-2 py-1.5 text-[13px] font-normal"
                      style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                    />
                  </label>
                  <label className="text-[11px] font-semibold">
                    Note context · {'{{note}}'}
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      rows={4}
                      placeholder="Optional: the whole note, if the skill needs it."
                      className="mt-1 w-full rounded-lg border px-2 py-1.5 text-[13px] font-normal"
                      style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                    />
                  </label>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRun}
                    disabled={run.status === 'running' || !validation?.ok}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50"
                    style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
                  >
                    {run.status === 'running' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                    {run.status === 'running' ? 'Running…' : 'Run skill'}
                  </button>
                  {run.provider && !run.offline && (
                    <span className="text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                      via {run.provider}
                    </span>
                  )}
                  {run.offline && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900">
                      Offline result — no AI provider was reachable
                    </span>
                  )}
                </div>

                {run.status === 'error' && (
                  <p className="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-[12px] text-rose-800">
                    {run.error}
                  </p>
                )}

                {run.status === 'done' && (
                  <div className="mt-3">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--nd-ink-2)' }}>
                        Output
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleInsert}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold"
                          style={{ borderColor: 'var(--nd-line)' }}
                        >
                          {inserted ? (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <FilePlus2 className="h-3 w-3" aria-hidden="true" />
                          )}
                          {inserted ? 'Inserted' : 'Insert into note'}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold"
                          style={{ borderColor: 'var(--nd-line)' }}
                        >
                          {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                    <pre
                      className="max-h-80 min-w-0 overflow-auto whitespace-pre-wrap break-words rounded-xl border p-3 text-[13px] leading-relaxed"
                      style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                    >
                      {run.output}
                    </pre>
                  </div>
                )}
              </div>

              <p className="px-1 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                <Sparkles className="mr-1 inline h-3 w-3" aria-hidden="true" />
                Skills are templates. They can only use the tools listed above, and they never receive your AI keys directly.
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
