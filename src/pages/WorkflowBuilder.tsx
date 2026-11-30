import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, ChevronRight, CirclePlay, Database, FolderOpen, Loader2, Lock, Plus, Save, Trash2,
  TriangleAlert, Unlink,
} from 'lucide-react';
import {
  NODE_PALETTE,
  type NodePaletteEntry,
  connectNodes,
  createNode,
  createWorkflow,
  deleteNode,
  disconnectNodes,
  validateWorkflow,
} from '@/lib/workflow/builder';
import {
  WorkflowEngine,
  type Workflow,
  type WorkflowNode,
  type WorkflowNodeType,
} from '@/services/workflow/WorkflowEngine';
import {
  loadUserWorkflows,
  saveUserWorkflow,
  deleteUserWorkflow,
  type StorageSource,
} from '@/lib/skills/persistence';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

const GROUP_LABEL: Record<string, string> = {
  io: 'Input & output',
  ai: 'AI',
  logic: 'Logic',
  data: 'Data',
};

export default function WorkflowBuilder() {
  const navigate = useNavigate();
  const { user, isGuest } = useAuth();
  const ownerId = user && !isGuest ? user.id : null;
  const [workflow, setWorkflow] = useState(() => createWorkflow('My workflow'));
  const [saved, setSaved] = useState<Workflow[]>([]);
  const [storage, setStorage] = useState<{ source: StorageSource; note?: string }>({ source: 'none' });
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const [trace, setTrace] = useState<Array<{ node: string; status: string; detail?: string }>>([]);
  const [running, setRunning] = useState(false);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const selected = workflow.nodes.find((node) => node.id === selectedId) ?? null;
  const validation = useMemo(() => validateWorkflow(workflow), [workflow]);

  const grouped = useMemo(() => {
    const groups = new Map<string, NodePaletteEntry[]>();
    for (const entry of NODE_PALETTE) {
      const list = groups.get(entry.group) ?? [];
      list.push(entry);
      groups.set(entry.group, list);
    }
    return [...groups.entries()];
  }, []);

  const addNode = useCallback(
    (type: WorkflowNodeType) => {
      const entry = NODE_PALETTE.find((candidate) => candidate.type === type);
      if (entry?.blocked) return;
      const node = createNode(type, { x: 120 + workflow.nodes.length * 24, y: 300 + (workflow.nodes.length % 3) * 40 });
      setWorkflow((current) => ({
        ...current,
        nodes: [...current.nodes, node],
        updatedAt: Date.now(),
      }));
      setSelectedId(node.id);
    },
    [workflow.nodes.length],
  );

  const removeNode = useCallback((id: string) => {
    setWorkflow((current) => ({ ...current, nodes: deleteNode(current.nodes, id), updatedAt: Date.now() }));
    setSelectedId(null);
    setLinkingFrom(null);
  }, []);

  const updateNodeData = useCallback((id: string, patch: Partial<WorkflowNode['data']>) => {
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.map((node) => (node.id === id ? { ...node, data: { ...node.data, ...patch } } : node)),
      updatedAt: Date.now(),
    }));
  }, []);

  const updateConfig = useCallback((id: string, key: string, value: unknown) => {
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, config: { ...node.data.config, [key]: value } } } : node,
      ),
      updatedAt: Date.now(),
    }));
  }, []);

  // Load the saved library once the user is known. Nothing is auto-opened:
  // the builder keeps its draft until the user picks a saved workflow.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await loadUserWorkflows(ownerId);
      if (cancelled) return;
      setSaved(result.data);
      setStorage({ source: result.source, note: result.degradedReason });
    })();
    return () => {
      cancelled = true;
    };
  }, [ownerId]);

  async function handleSave() {
    setSaveState('saving');
    const result = await saveUserWorkflow(workflow, ownerId);
    setStorage({ source: result.source, note: result.degradedReason });
    setSaveState(result.ok ? 'saved' : 'error');
    if (result.ok) {
      setSaved((current) => {
        const without = current.filter((entry) => entry.id !== workflow.id);
        return [{ ...workflow, updatedAt: Date.now() }, ...without];
      });
      setTimeout(() => setSaveState('idle'), 1800);
    }
  }

  function handleOpen(next: Workflow) {
    setWorkflow(next);
    setSelectedId(null);
    setLinkingFrom(null);
    setTrace([]);
    setLibraryOpen(false);
  }

  async function handleDelete(id: string) {
    const result = await deleteUserWorkflow(id, ownerId);
    setStorage({ source: result.source, note: result.degradedReason });
    if (!result.ok) {
      setSaveState('error');
      return;
    }
    setSaved((current) => current.filter((entry) => entry.id !== id));
  }

  function handlePointerDown(event: React.PointerEvent, node: WorkflowNode) {
    if ((event.target as HTMLElement).closest('button')) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      id: node.id,
      offsetX: event.clientX - rect.left - node.position.x,
      offsetY: event.clientY - rect.top - node.position.y,
    };
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    setSelectedId(node.id);
  }

  function handlePointerMove(event: React.PointerEvent) {
    if (!dragRef.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const { id, offsetX, offsetY } = dragRef.current;
    const x = Math.max(0, event.clientX - rect.left - offsetX);
    const y = Math.max(0, event.clientY - rect.top - offsetY);
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.map((node) => (node.id === id ? { ...node, position: { x, y } } : node)),
    }));
  }

  function handlePointerUp() {
    dragRef.current = null;
  }

  function handleLink(targetId: string) {
    if (!linkingFrom || linkingFrom === targetId) {
      setLinkingFrom(linkingFrom === targetId ? null : targetId);
      return;
    }
    setWorkflow((current) => ({
      ...current,
      nodes: connectNodes(current.nodes, linkingFrom, targetId),
      updatedAt: Date.now(),
    }));
    setLinkingFrom(null);
  }

  async function handleRun() {
    if (!validation.ok) return;
    setRunning(true);
    setTrace([]);
    const engine = new WorkflowEngine();
    const execution = await engine.execute(workflow, {});
    setRunning(false);
    setTrace(
      execution.nodeExecutions.map((entry) => {
        const node = workflow.nodes.find((candidate) => candidate.id === entry.nodeId);
        return {
          node: node?.data.label ?? entry.nodeId,
          status: entry.status,
          detail: entry.error ?? (typeof entry.output === 'string' ? entry.output.slice(0, 160) : undefined),
        };
      }),
    );
    if (execution.status === 'failed' && execution.error) {
      setTrace((current) => [...current, { node: 'Run', status: 'failed', detail: execution.error }]);
    }
  }

  const palette = (
    <aside className="nd-card w-full flex-none p-3 lg:w-56">
      <p className="text-[11px] font-semibold" style={{ color: 'var(--nd-ink-2)' }}>
        Add a node
      </p>
      {grouped.map(([group, entries]) => (
        <div key={group} className="mt-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--nd-ink-2)' }}>
            {GROUP_LABEL[group] ?? group}
          </p>
          <ul className="mt-1 space-y-1">
            {entries.map((entry) => (
              <li key={entry.type}>
                <button
                  type="button"
                  onClick={() => addNode(entry.type)}
                  disabled={Boolean(entry.blocked)}
                  title={entry.blocked ?? entry.description}
                  className={cn(
                    'flex w-full items-start gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11.5px]',
                    entry.blocked ? 'cursor-not-allowed opacity-60' : 'hover:bg-black/5',
                  )}
                >
                  {entry.blocked ? (
                    <Lock className="mt-0.5 h-3 w-3 flex-none" aria-hidden="true" />
                  ) : (
                    <Plus className="mt-0.5 h-3 w-3 flex-none" aria-hidden="true" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-semibold">{entry.label}</span>
                    <span className="block leading-snug" style={{ color: 'var(--nd-ink-2)' }}>
                      {entry.blocked ?? entry.description}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </aside>
  );

  return (
    <div className="nik-desktop min-h-screen" style={{ background: 'var(--nd-bg)', color: 'var(--nd-ink)' }}>
      <header className="sticky top-0 z-30 border-b" style={{ background: 'var(--nd-panel)', borderColor: 'var(--nd-line)' }}>
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => navigate('/home')}
            aria-label="Go back"
            className="grid h-9 w-9 place-items-center rounded-xl hover:bg-black/5"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="sr-only">Workflow builder</h1>
          <input
            value={workflow.name}
            onChange={(event) => setWorkflow((current) => ({ ...current, name: event.target.value }))}
            aria-label="Workflow name"
            className="min-w-0 flex-1 truncate rounded-lg border-0 bg-transparent px-1 text-base font-bold outline-none focus:ring-1"
            style={{ color: 'var(--nd-ink)' }}
          />
          <button
            type="button"
            onClick={() => setLibraryOpen((open) => !open)}
            aria-expanded={libraryOpen}
            aria-controls="workflow-library"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold"
            style={{ borderColor: 'var(--nd-line)' }}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" /> Saved{saved.length ? ` (${saved.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveState === 'saving'}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold disabled:opacity-60"
            style={{ borderColor: 'var(--nd-line)' }}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Save'}
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={!validation.ok || running}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold disabled:opacity-50"
            style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <CirclePlay className="h-3.5 w-3.5" aria-hidden="true" />}
            {running ? 'Running…' : 'Run'}
          </button>
        </div>
        <div
          className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-2 text-[11px]"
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

      {libraryOpen && (
        <section
          id="workflow-library"
          aria-label="Saved workflows"
          className="mx-auto max-w-7xl px-4 pt-4"
        >
          <div className="nd-card p-3">
            {saved.length === 0 ? (
              <p className="text-[12px]" style={{ color: 'var(--nd-ink-2)' }}>
                No saved workflows yet. Build one on the canvas, then choose Save.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {saved.map((entry) => (
                  <li key={entry.id} className="min-w-0 rounded-xl border p-2" style={{ borderColor: 'var(--nd-line)' }}>
                    <p className="truncate text-[12px] font-semibold">{entry.name}</p>
                    <p className="text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                      {entry.nodes.length} node{entry.nodes.length === 1 ? '' : 's'} · {entry.status} ·{' '}
                      {new Date(entry.updatedAt).toLocaleDateString()}
                    </p>
                    <div className="mt-1.5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpen(entry)}
                        className="inline-flex min-h-8 items-center rounded-lg border px-2.5 text-[11px] font-semibold"
                        style={{ borderColor: 'var(--nd-line)' }}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(entry.id)}
                        aria-label={`Delete ${entry.name}`}
                        className="inline-flex min-h-8 items-center rounded-lg border px-2 text-rose-600"
                        style={{ borderColor: 'var(--nd-line)' }}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:flex-row">
        {palette}

        <div className="min-w-0 flex-1 space-y-4">
          {/* Validation */}
          {!validation.ok && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12px] text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> Fix these before running
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {validation.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
          {validation.ok && validation.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 text-[11.5px] text-amber-900">
              {validation.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          )}

          {/* Canvas */}
          <div
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="nd-card relative h-[460px] overflow-auto"
            style={{
              backgroundImage:
                'radial-gradient(circle, color-mix(in srgb, var(--nd-ink) 12%, transparent) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {workflow.nodes.flatMap((node) =>
                node.connections.outputs.map((targetId) => {
                  const target = workflow.nodes.find((candidate) => candidate.id === targetId);
                  if (!target) return null;
                  const x1 = node.position.x + 168;
                  const y1 = node.position.y + 34;
                  const x2 = target.position.x;
                  const y2 = target.position.y + 34;
                  const midX = (x1 + x2) / 2;
                  return (
                    <path
                      key={`${node.id}->${targetId}`}
                      d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke="var(--nd-brand)"
                      strokeWidth={1.6}
                      opacity={0.65}
                    />
                  );
                }),
              )}
            </svg>

            {workflow.nodes.map((node) => {
              const paletteEntry = NODE_PALETTE.find((entry) => entry.type === node.type);
              const isSelected = node.id === selectedId;
              const isSource = node.id === linkingFrom;
              return (
                <div
                  key={node.id}
                  aria-label={`${node.data.label} node`}
                  onPointerDown={(event) => handlePointerDown(event, node)}
                  onClick={() => setSelectedId(node.id)}
                  className={cn(
                    'absolute w-[168px] cursor-grab select-none rounded-xl border p-2 shadow-sm active:cursor-grabbing',
                    isSelected && 'ring-2',
                    isSource && 'ring-2 ring-dashed',
                  )}
                  style={{
                    left: node.position.x,
                    top: node.position.y,
                    background: 'var(--nd-panel)',
                    borderColor: node.type === 'code' ? '#fca5a5' : 'var(--nd-line)',
                    ['--tw-ring-color' as string]: 'var(--nd-brand)',
                  }}
                >
                  <div className="flex items-start gap-1">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-bold">{node.data.label}</span>
                      <span className="block truncate text-[10px]" style={{ color: 'var(--nd-ink-2)' }}>
                        {paletteEntry?.label ?? node.type}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeNode(node.id)}
                      aria-label={`Delete ${node.data.label}`}
                      className="grid h-6 w-6 flex-none place-items-center rounded hover:bg-black/10"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex gap-1">
                    <button
                      type="button"
                      onClick={() => handleLink(node.id)}
                      className="min-h-6 flex-1 rounded-md border px-1 py-0.5 text-[9.5px] font-semibold"
                      style={{ borderColor: 'var(--nd-line)' }}
                      title="Click, then click another node to connect"
                    >
                      {isSource ? 'Connecting…' : 'Link'}
                    </button>
                    {node.connections.outputs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWorkflow((current) => ({
                            ...current,
                            nodes: current.nodes.reduce(
                              (acc, candidate) =>
                                candidate.id === node.id
                                  ? node.connections.outputs.reduce((inner, target) => disconnectNodes(inner, node.id, target), acc)
                                  : acc,
                              current.nodes,
                            ),
                          }))
                        }
                        aria-label={`Clear links from ${node.data.label}`}
                        className="grid h-6 w-6 place-items-center rounded-md border"
                        style={{ borderColor: 'var(--nd-line)' }}
                      >
                        <Unlink className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Trace */}
          {trace.length > 0 && (
            <div className="nd-card p-3">
              <p className="text-[11px] font-semibold">Run trace</p>
              <ol className="mt-1.5 space-y-1">
                {trace.map((entry, index) => (
                  <li key={`${entry.node}-${index}`} className="flex gap-2 text-[11.5px]">
                    <span
                      className={cn(
                        'mt-1 h-1.5 w-1.5 flex-none rounded-full',
                        entry.status === 'completed'
                          ? 'bg-emerald-500'
                          : entry.status === 'failed'
                            ? 'bg-rose-500'
                            : 'bg-black/20',
                      )}
                      aria-hidden="true"
                    />
                    <span className="font-semibold">{entry.node}</span>
                    <span style={{ color: 'var(--nd-ink-2)' }}>{entry.status}</span>
                    {entry.detail && (
                      <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--nd-ink-2)' }}>
                        — {entry.detail}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Inspector */}
        <aside className="nd-card w-full flex-none p-3 lg:w-64">
          {!selected && (
            <p className="text-[11.5px]" style={{ color: 'var(--nd-ink-2)' }}>
              Select a node to configure it. Drag to move; press <span className="font-semibold">Link</span> on one node and
              then another to connect them.
            </p>
          )}
          {selected && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold" style={{ color: 'var(--nd-ink-2)' }}>
                Node · {selected.type}
              </p>
              <label className="block text-[11px] font-semibold">
                Label
                <input
                  value={selected.data.label}
                  onChange={(event) => updateNodeData(selected.id, { label: event.target.value })}
                  className="mt-0.5 w-full rounded-lg border px-2 py-1 text-[12px] font-normal"
                  style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                />
              </label>

              {selected.type === 'llm' && (
                <>
                  <label className="block text-[11px] font-semibold">
                    Prompt
                    <textarea
                      value={String(selected.data.config.userPrompt ?? '')}
                      onChange={(event) => updateConfig(selected.id, 'userPrompt', event.target.value)}
                      rows={4}
                      placeholder="Summarise {{input}}"
                      className="mt-0.5 w-full rounded-lg border px-2 py-1 text-[12px] font-normal"
                      style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                    />
                  </label>
                  <label className="block text-[11px] font-semibold">
                    System prompt
                    <textarea
                      value={String(selected.data.config.systemPrompt ?? '')}
                      onChange={(event) => updateConfig(selected.id, 'systemPrompt', event.target.value)}
                      rows={2}
                      className="mt-0.5 w-full rounded-lg border px-2 py-1 text-[12px] font-normal"
                      style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                    />
                  </label>
                </>
              )}

              {selected.type === 'condition' && (
                <label className="block text-[11px] font-semibold">
                  Expression
                  <input
                    value={String(selected.data.config.expression ?? '')}
                    onChange={(event) => updateConfig(selected.id, 'expression', event.target.value)}
                    placeholder="inputs.score > 0.5"
                    className="mt-0.5 w-full rounded-lg border px-2 py-1 font-mono text-[11.5px] font-normal"
                    style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                  />
                </label>
              )}

              {selected.type === 'code' && (
                <p className="rounded-lg bg-rose-50 p-2 text-[11px] text-rose-800">
                  JavaScript nodes are disabled. This run will fail by design.
                </p>
              )}

              <div className="border-t pt-2" style={{ borderColor: 'var(--nd-line)' }}>
                <p className="text-[10.5px] font-semibold" style={{ color: 'var(--nd-ink-2)' }}>
                  Connected from
                </p>
                {selected.connections.inputs.length === 0 ? (
                  <p className="text-[10.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                    Nothing yet
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {selected.connections.inputs.map((inputId) => {
                      const source = workflow.nodes.find((node) => node.id === inputId);
                      return (
                        <li key={inputId} className="flex items-center gap-1 text-[10.5px]">
                          <ChevronRight className="h-3 w-3" aria-hidden="true" />
                          {source?.data.label ?? inputId}
                          <button
                            type="button"
                            onClick={() =>
                              setWorkflow((current) => ({
                                ...current,
                                nodes: disconnectNodes(current.nodes, inputId, selected.id),
                              }))
                            }
                            aria-label={`Disconnect ${source?.data.label ?? inputId}`}
                            className="ml-auto grid h-6 w-6 place-items-center rounded hover:bg-black/10"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
