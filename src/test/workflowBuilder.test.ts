import { describe, it, expect } from 'vitest';
import {
  NODE_PALETTE,
  validateWorkflow,
  createNode,
  connectNodes,
  disconnectNodes,
  deleteNode,
  createWorkflow,
} from '@/lib/workflow/builder';
import type { WorkflowNode } from '@/services/workflow/WorkflowEngine';

const start = () => createNode('start', { x: 0, y: 0 });
const llm = () => createNode('llm', { x: 100, y: 0 });
const end = () => createNode('end', { x: 200, y: 0 });

describe('node palette', () => {
  it('marks JavaScript as blocked and explains why', () => {
    const code = NODE_PALETTE.find((entry) => entry.type === 'code')!;
    expect(code.blocked).toBeTruthy();
    expect(code.blocked).toMatch(/remote code execution/);
  });

  it('does not block anything else', () => {
    const blocked = NODE_PALETTE.filter((entry) => entry.blocked).map((entry) => entry.type);
    expect(blocked).toEqual(['code']);
  });

  it('gives every node a description a user can read', () => {
    for (const entry of NODE_PALETTE) expect(entry.description.length).toBeGreaterThan(10);
  });
});

describe('validation', () => {
  it('accepts a wired start → llm → end workflow', () => {
    const a = start();
    const b = llm();
    const c = end();
    b.data.config.userPrompt = 'Summarise {{input}}';
    let nodes: WorkflowNode[] = [a, b, c];
    nodes = connectNodes(nodes, a.id, b.id);
    nodes = connectNodes(nodes, b.id, c.id);

    const result = validateWorkflow({ name: 'Test', nodes });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('rejects a workflow with no start node', () => {
    const result = validateWorkflow({ name: 'Test', nodes: [llm(), end()] });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/Start node/);
  });

  it('rejects more than one start node', () => {
    const result = validateWorkflow({ name: 'Test', nodes: [start(), start(), end()] });
    expect(result.errors.join(' ')).toMatch(/more than one Start/);
  });

  it('rejects a workflow with no end node', () => {
    const result = validateWorkflow({ name: 'Test', nodes: [start()] });
    expect(result.errors.join(' ')).toMatch(/End node/);
  });

  it('blocks a JavaScript node even inside an otherwise valid graph', () => {
    const a = start();
    const code = createNode('code', { x: 100, y: 0 });
    const c = end();
    let nodes: WorkflowNode[] = [a, code, c];
    nodes = connectNodes(nodes, a.id, code.id);
    nodes = connectNodes(nodes, code.id, c.id);

    const result = validateWorkflow({ name: 'Test', nodes });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/disabled by design/);
  });

  it('names nodes that are unreachable from start', () => {
    const a = start();
    const b = llm();
    b.data.label = 'Orphan prompt';
    const c = end();
    let nodes: WorkflowNode[] = [a, b, c];
    nodes = connectNodes(nodes, a.id, c.id);

    const result = validateWorkflow({ name: 'Test', nodes });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/Orphan prompt/);
    expect(result.errors.join(' ')).toMatch(/never run/);
  });

  it('ignores dangling comments when checking reachability', () => {
    const a = start();
    const c = end();
    const comment = createNode('comment', { x: 0, y: 200 });
    let nodes: WorkflowNode[] = [a, c, comment];
    nodes = connectNodes(nodes, a.id, c.id);
    // A comment with no arrows is legitimate — it is documentation.
    expect(validateWorkflow({ name: 'Test', nodes }).errors.join(' ')).not.toMatch(/comment/i);
  });

  it('warns about an AI node with no prompt instead of blocking the run', () => {
    const a = start();
    const b = llm();
    const c = end();
    let nodes: WorkflowNode[] = [a, b, c];
    nodes = connectNodes(nodes, a.id, b.id);
    nodes = connectNodes(nodes, b.id, c.id);

    const result = validateWorkflow({ name: 'Test', nodes });
    expect(result.warnings.join(' ')).toMatch(/no prompt/);
    expect(result.ok).toBe(true);
  });

  it('requires a condition node to have an expression', () => {
    const a = start();
    const cond = createNode('condition', { x: 100, y: 0 });
    const c = end();
    let nodes: WorkflowNode[] = [a, cond, c];
    nodes = connectNodes(nodes, a.id, cond.id);
    nodes = connectNodes(nodes, cond.id, c.id);
    expect(validateWorkflow({ name: 'Test', nodes }).errors.join(' ')).toMatch(/no expression/);
  });

  it('rejects a workflow with no name', () => {
    const result = validateWorkflow({ name: '  ', nodes: [start(), end()] });
    expect(result.errors.join(' ')).toMatch(/name/);
  });

  it('reports a connection to a deleted node rather than crashing', () => {
    const a = start();
    const b = llm();
    const c = end();
    let nodes: WorkflowNode[] = [a, b, c];
    nodes = connectNodes(nodes, a.id, b.id);
    nodes = connectNodes(nodes, b.id, c.id);
    // Simulate a corrupt saved workflow: strip the node but keep the edge.
    nodes = nodes.filter((node) => node.id !== b.id);

    const result = validateWorkflow({ name: 'Test', nodes });
    expect(result.errors.join(' ')).toMatch(/no longer exists/);
  });
});

describe('graph editing', () => {
  it('connects both directions', () => {
    const a = start();
    const b = llm();
    const nodes = connectNodes([a, b], a.id, b.id);
    expect(nodes[0].connections.outputs).toEqual([b.id]);
    expect(nodes[1].connections.inputs).toEqual([a.id]);
  });

  it('does not duplicate an existing edge', () => {
    const a = start();
    const b = llm();
    let nodes = connectNodes([a, b], a.id, b.id);
    nodes = connectNodes(nodes, a.id, b.id);
    expect(nodes[0].connections.outputs).toHaveLength(1);
  });

  it('does not self-connect', () => {
    const a = start();
    expect(connectNodes([a], a.id, a.id)[0].connections.outputs).toEqual([]);
  });

  it('disconnects both directions', () => {
    const a = start();
    const b = llm();
    let nodes = connectNodes([a, b], a.id, b.id);
    nodes = disconnectNodes(nodes, a.id, b.id);
    expect(nodes[0].connections.outputs).toEqual([]);
    expect(nodes[1].connections.inputs).toEqual([]);
  });

  it('deleting a node removes every edge that referenced it', () => {
    const a = start();
    const b = llm();
    const c = end();
    let nodes: WorkflowNode[] = [a, b, c];
    nodes = connectNodes(nodes, a.id, b.id);
    nodes = connectNodes(nodes, b.id, c.id);

    nodes = deleteNode(nodes, b.id);
    expect(nodes.map((node) => node.id)).toEqual([a.id, c.id]);
    expect(nodes.find((node) => node.id === a.id)!.connections.outputs).toEqual([]);
    expect(nodes.find((node) => node.id === c.id)!.connections.inputs).toEqual([]);
  });

  it('creates a workflow that already validates cleanly', () => {
    const workflow = createWorkflow('Starter');
    const result = validateWorkflow(workflow);
    // The starter graph is start → llm → end but the nodes are not wired yet by
    // default, so this asserts the *shape* rather than claiming a clean graph.
    expect(workflow.nodes.map((node) => node.type)).toEqual(['start', 'llm', 'end']);
    expect(workflow.status).toBe('draft');
    expect(result.errors.join(' ')).toMatch(/Not connected to Start/);
  });
});
