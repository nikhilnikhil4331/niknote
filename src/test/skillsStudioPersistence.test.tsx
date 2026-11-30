// ============================================================
// Skills Studio: end-to-end behaviour through the page component.
//
// This exercises the real component (not just the storage module): create a
// skill, press Save, unmount, remount, and check it is still in the library —
// which is exactly the defect this work set out to fix ("nothing survives a
// reload"). The guest path is used on purpose: it is the one that can be proven
// in this environment without a live Supabase session.
// ============================================================

import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SkillsStudio from '@/pages/SkillsStudio';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, isGuest: true, loading: false }),
}));

function renderStudio() {
  return render(
    <MemoryRouter initialEntries={['/skills']}>
      <SkillsStudio />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('Skills Studio persistence', () => {
  it('says plainly that nothing is saved yet', async () => {
    renderStudio();
    await waitFor(() => expect(screen.getByText('Not saved yet')).toBeTruthy());
  });

  it('keeps a new skill after the page is torn down and rebuilt', async () => {
    const first = renderStudio();
    await waitFor(() => expect(screen.getByText('Not saved yet')).toBeTruthy());

    const newSkill = screen.getByRole('button', { name: /new skill/i });
    await act(async () => {
      newSkill.click();
    });

    // The composer gives the draft a name; save it as-is.
    const saveButton = screen.getByRole('button', { name: /^Save$/i });
    await act(async () => {
      saveButton.click();
    });

    await waitFor(() => expect(screen.getByText('Saved on this device')).toBeTruthy());

    first.unmount();

    // Rebuild the page: this is the "reload" the old build lost everything on.
    renderStudio();
    await waitFor(() => expect(screen.getByText('Saved on this device')).toBeTruthy());
    // The saved draft is in the library, next to the six built-ins.
    expect(screen.getAllByText('My skill').length).toBeGreaterThan(0);
  });

  it('survives a second reload without duplicating the entry', async () => {
    for (let pass = 0; pass < 2; pass += 1) {
      const view = renderStudio();
      await waitFor(() => expect(screen.getByText(/Saved on this device|Not saved yet/)).toBeTruthy());
      if (pass === 0) {
        await act(async () => {
          screen.getByRole('button', { name: /new skill/i }).click();
        });
        await act(async () => {
          screen.getByRole('button', { name: /^Save$/i }).click();
        });
        await waitFor(() => expect(screen.getByText('Saved on this device')).toBeTruthy());
      }
      view.unmount();
    }

    // One row on disk, not two.
    const stored = JSON.parse(localStorage.getItem('niknote.skills.v1') ?? '[]') as unknown[];
    expect(stored).toHaveLength(1);
  });

  it('offers the open-note affordance only when a note is actually open', async () => {
    renderStudio();
    await waitFor(() => expect(screen.getByText('Not saved yet')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /use open note/i })).toBeNull();
  });
});
