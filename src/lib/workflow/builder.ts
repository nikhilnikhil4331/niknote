// ============================================================
// Workflow authoring helpers for the visual builder.
//
// The runtime (src/services/workflow/WorkflowEngine.ts) is untouched. This layer
// only builds, edits and *validates* graphs before handing them to the engine,
// because the engine's failure mode is "run and find out". Validation runs first
// so the UI can explain a problem instead of showing a half-executed run.
//
// `code` nodes are reported as a blocking error on purpose — see Phase 1 audit
// §4.2: evaluating saved JavaScript is remote code execution by design.
// ============================================================

import type { Workflow, WorkflowNode, WorkflowNodeType } from '@/services/workflow/WorkflowEngine';

export interface NodePaletteEntry {
  type: WorkflowNodeType;
  label: string;
  description: string;
  group: 'io' | 'ai' | 'logic' | 'data';
  /** Blocked entries are shown, explained, and cannot be added. */
  blocked?: string;
}

export const NODE_PALETTE: readonly NodePaletteEntry[] = [
  { type: 'start', label: 'Start', description: 'Entry point. One per workflow.', group: 'io' },
  { type: 'end', label: 'End', description: 'Collects the final output.', group: 'io' },
  { type: 'llm', label: 'AI prompt', description: 'Call the AI gateway with a template.', group: 'ai' },
  { type: 'summarize', label: 'Summarise', description: 'Condense the incoming text.', group: 'ai' },
  { type: 'translate', label: 'Translate', description: 'Translate the incoming text.', group: 'ai' },
  { type: 'flashcard', label: 'Flashcards', description: 'Turn text into review cards.', group: 'ai' },
  { type: 'quiz', label: 'Quiz', description: 'Generate practice questions.', group: 'ai' },
  { type: 'ocr', label: 'OCR', description: 'Read text from an uploaded image or PDF.', group: 'data' },
  { type: 'condition', label: 'Condition', description: 'Branch on a safe expression.', group: 'logic' },
  { type: 'loop', label: 'Loop', description: 'Repeat over a list.', group: 'logic' },
  { type: 'variable', label: 'Set variable', description: 'Store a value for later nodes.', group: 'logic' },
  { type: 'comment', label: 'Comment', description: 'Notes for yourself. Never executes.', group: 'data' },
  {
    type: 'code',
    label: 'JavaScript',
    description: 'Disabled: running saved JavaScript in the app origin is unsafe.',
    group: 'logic',
    blocked:
      'JavaScript nodes stay disabled. Executing saved code would be remote code execution in the app origin and is blocked by the CSP.',
  },
] as const;

export interface WorkflowValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Validates a graph without executing it. Pure and synchronous. */
export function validateWorkflow(workflow: Pick<Workflow, 'nodes' | 'name'>): WorkflowValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodes = workflow.nodes ?? [];

  if (!workflow.name?.trim()) errors.push('Give the workflow a name.');

  const starts = nodes.filter((node) => node.type === 'start');
  if (starts.length === 0) errors.push('Add a Start node — a workflow cannot run without one.');
  if (starts.length > 1) errors.push('There is more than one Start node. Keep exactly one.');

  const ends = nodes.filter((node) => node.type === 'end');
  if (ends.length === 0) errors.push('Add an End node so the output has somewhere to land.');

  for (const node of nodes) {
    if (node.type === 'code') {
      errors.push(
        `Node "${node.data.label}" is a JavaScript node. These are disabled by design and will fail the run; remove it or use an AI/transform step.`,
      );
    }
    if (node.type === 'llm' && !String(node.data.config?.userPrompt ?? '').trim()) {
      warnings.push(`Node "${node.data.label}" has no prompt, so it will send an empty request.`);
    }
    if (node.type === 'condition') {
      const expression = String(node.data.config?.expression ?? '').trim();
      if (!expression) errors.push(`Node "${node.data.label}" is a condition with no expression.`);
    }
  }

  // Reachability from start
  if (starts.length === 1) {
    const reachable = new Set<string>();
    const queue = [starts[0].id];
    while (queue.length) {
      const id = queue.shift()!;
      if (reachable.has(id)) continue;
      reachable.add(id);
      const node = nodes.find((candidate) => candidate.id === id);
      for (const next of node?.connections.outputs ?? []) queue.push(next);
    }
    const unreachable = nodes.filter((node) => !reachable.has(node.id) && node.type !== 'comment');
    if (unreachable.length) {
      errors.push(
        `Not connected to Start: ${unreachable.map((node) => `"${node.data.label}"`).join(', ')}. They would never run.`,
      );
    }
  }

  // Dangling connections (pointing at nodes that no longer exist)
  const ids = new Set(nodes.map((node) => node.id));
  for (const node of nodes) {
    for (const target of node.connections.outputs) {
      if (!ids.has(target)) errors.push(`Node "${node.data.label}" points at a node that no longer exists.`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

let nodeCounter = 0;

export function createNode(
  type: WorkflowNodeType,
  position: { x: number; y: number },
  overrides: Partial<WorkflowNode['data']> = {},
): WorkflowNode {
  const entry = NODE_PALETTE.find((candidate) => candidate.type === type);
  nodeCounter += 1;
  return {
    id: `${type}-${Date.now().toString(36)}-${nodeCounter}`,
    type,
    position,
    data: {
      label: entry?.label ?? type,
      description: entry?.description,
      config: defaultConfigFor(type),
      ...overrides,
    },
    connections: { inputs: [], outputs: [] },
  };
}

function defaultConfigFor(type: WorkflowNodeType): Record<string, unknown> {
  switch (type) {
    case 'llm':
      return { userPrompt: '', systemPrompt: 'You are a helpful study assistant.', model: 'auto' };
    case 'condition':
      return { expression: '' };
    case 'variable':
      return { name: 'result', value: '' };
    case 'loop':
      return { variable: 'item', maxIterations: 20 };
    default:
      return {};
  }
}

/** Connects two nodes, refusing to create a duplicate or self edge. */
export function connectNodes(nodes: WorkflowNode[], fromId: string, toId: string): WorkflowNode[] {
  if (fromId === toId) return nodes;
  return nodes.map((node) => {
    if (node.id === fromId) {
      if (node.connections.outputs.includes(toId)) return node;
      return { ...node, connections: { ...node.connections, outputs: [...node.connections.outputs, toId] } };
    }
    if (node.id === toId) {
      if (node.connections.inputs.includes(fromId)) return node;
      return { ...node, connections: { ...node.connections, inputs: [...node.connections.inputs, fromId] } };
    }
    return node;
  });
}

/** Removes an edge in both directions. */
export function disconnectNodes(nodes: WorkflowNode[], fromId: string, toId: string): WorkflowNode[] {
  return nodes.map((node) => {
    if (node.id === fromId) {
      return {
        ...node,
        connections: { ...node.connections, outputs: node.connections.outputs.filter((id) => id !== toId) },
      };
    }
    if (node.id === toId) {
      return {
        ...node,
        connections: { ...node.connections, inputs: node.connections.inputs.filter((id) => id !== fromId) },
      };
    }
    return node;
  });
}

/** Deletes a node and every edge that referenced it. */
export function deleteNode(nodes: WorkflowNode[], nodeId: string): WorkflowNode[] {
  return nodes
    .filter((node) => node.id !== nodeId)
    .map((node) => ({
      ...node,
      connections: {
        inputs: node.connections.inputs.filter((id) => id !== nodeId),
        outputs: node.connections.outputs.filter((id) => id !== nodeId),
      },
    }));
}

export function createWorkflow(name = 'Untitled workflow'): Workflow {
  const now = Date.now();
  return {
    id: `wf-${now.toString(36)}`,
    name,
    description: '',
    nodes: [
      createNode('start', { x: 80, y: 120 }),
      createNode('llm', { x: 320, y: 120 }),
      createNode('end', { x: 560, y: 120 }),
    ],
    variables: [],
    createdAt: now,
    updatedAt: now,
    version: 1,
    status: 'draft',
    executionCount: 0,
  };
}
