// ============================================================
// Workflow builder: save → reload behaviour.
//
// The builder keeps its own draft. This test pins the two things that mattered:
// a saved graph comes back after a remount, and loading the library never
// replaces the canvas the user is already working on.
// ============================================================

import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WorkflowBuilder from '@/pages/WorkflowBuilder';
import { createWorkflow } from '@/lib/workflow/builder';
import { saveUserWorkflow } from '@/lib/skills/persistence';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, isGuest: true, loading: false }),
}));

function renderBuilder() {
  return render(
    <MemoryRouter initialEntries={['/workflows']}>
      <WorkflowBuilder />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('Workflow builder persistence', () => {
  it('says where the draft lives', async () => {
    renderBuilder();
    await waitFor(() => expect(screen.getByText('Not saved yet')).toBeTruthy());
  });

  it('writes the current graph to the device when Save is pressed', async () => {
    renderBuilder();
    await waitFor(() => expect(screen.getByText('Not saved yet')).toBeTruthy());

    await act(async () => {
      screen.getByRole('button', { name: /^Save$/i }).click();
    });

    await waitFor(() => expect(screen.getByText('Saved on this device')).toBeTruthy());

    const stored = JSON.parse(localStorage.getItem('niknote.workflows.v1') ?? '[]') as Array<{
      nodes: unknown[];
    }>;
    expect(stored).toHaveLength(1);
    expect(stored[0].nodes.length).toBeGreaterThan(0);
  });

  it('lists a previously saved workflow without hijacking the open draft', async () => {
    const saved = { ...createWorkflow('Saved earlier'), id: 'wf-saved-earlier' };
    await saveUserWorkflow(saved, null);

    renderBuilder();
    await waitFor(() => expect(screen.getByRole('button', { name: /saved \(1\)/i })).toBeTruthy());

    // The canvas still holds the fresh draft, not the stored workflow.
    expect((screen.getByLabelText(/workflow name/i) as HTMLInputElement).value).toBe('My workflow');

    await act(async () => {
      screen.getByRole('button', { name: /saved \(1\)/i }).click();
    });
    expect(await screen.findByText('Saved earlier')).toBeTruthy();

    await act(async () => {
      screen.getByRole('button', { name: /^Open$/i }).click();
    });
    expect((screen.getByLabelText(/workflow name/i) as HTMLInputElement).value).toBe('Saved earlier');
  });
});
