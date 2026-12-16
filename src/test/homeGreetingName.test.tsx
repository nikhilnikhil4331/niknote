import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * The greeting must say a name, not an object.
 *
 * The dashboard called `useAccountName()` and interpolated the result straight
 * into a template string. The hook returns `{ fullName, firstName }`, so the
 * eyebrow rendered "Good Afternoon, [object Object]". Every other call site
 * destructured the hook correctly, which is why it survived: the bug only
 * appears on this one line, and only for a signed-in reader, and the existing
 * home tests all render signed-out.
 *
 * These tests render signed-in and assert on the *text a visitor reads*, so the
 * failure cannot come back as an object anywhere in the line.
 */

const SIGNED_IN_USER = {
  id: 'user-1',
  email: 'evelyn.boyd@example.com',
  user_metadata: { full_name: 'Evelyn Boyd' },
};

vi.mock('@/contexts/AuthContext', () => ({
  useOptionalAuth: () => ({ user: SIGNED_IN_USER, isGuest: false }),
  useAuth: () => ({ user: SIGNED_IN_USER, isGuest: false }),
}));

vi.mock('@/components/desktop/DesktopShell', () => ({
  DesktopShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// The profile row is a network read; stub the client so the name resolves from
// user metadata the way it does for a reader whose profile has not loaded yet.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
      }),
    }),
  },
}));

import DesktopHome from '@/pages/DesktopHome';

const renderHome = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <DesktopHome />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
});

const eyebrow = () => document.querySelector('.hc-eyebrow')?.textContent ?? '';

describe('the dashboard greeting names the reader', () => {
  it('never renders [object Object]', () => {
    renderHome();
    expect(eyebrow()).not.toContain('[object Object]');
    expect(document.body.textContent).not.toContain('[object Object]');
  });

  it('uses the first name from the account', () => {
    renderHome();
    expect(eyebrow()).toMatch(/Good (Morning|Afternoon|Evening), Evelyn$/);
  });

  it('does not trail a bare comma when there is no name to show', () => {
    // the same bug in a quieter form: a greeting that ends ", " is unfinished
    renderHome();
    expect(eyebrow()).not.toMatch(/,\s*$/);
  });
});
