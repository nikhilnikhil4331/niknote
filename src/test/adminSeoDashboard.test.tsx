// ============================================================
// /admin/seo dashboard.
//
// Two things must never regress here, and they are not the same thing:
//
//   1. Access. The page gates on the same has_role('admin') RPC the existing
//      admin panel uses. A dashboard that renders SEO state to a signed-out
//      visitor is a leak, however harmless the data looks.
//
//   2. Honesty. The page must not display impressions, clicks, CTR, average
//      position or traffic — there is no Search Console wiring in this
//      codebase, and a plausible-looking number invented for a dashboard is
//      worse than a missing one.
// ============================================================

import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = { current: { user: null as { id: string } | null } };
const rpcMock = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => authMock.current,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));

// The page renders a live crawl check on demand; keep it from firing here.
const fetchMock = vi.fn().mockResolvedValue({
  ok: true,
  status: 200,
  text: async () => '<title>x</title>',
});
vi.stubGlobal('fetch', fetchMock);

import AdminSeo from '@/pages/AdminSeo';

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminSeo />
    </MemoryRouter>,
  );
}

describe('/admin/seo access control', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    authMock.current = { user: null };
  });

  it('does not render the dashboard to a signed-out visitor', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Not available/i)).toBeTruthy();
    });
    expect(screen.queryByText(/Registry audit/i)).toBeNull();
    expect(screen.queryByText(/Live crawl check/i)).toBeNull();
  });

  it('does not render the dashboard when has_role returns false', async () => {
    authMock.current = { user: { id: 'u1' } };
    rpcMock.mockResolvedValue({ data: false, error: null });

    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Not available/i)).toBeTruthy();
    });
    expect(rpcMock).toHaveBeenCalledWith('has_role', { _user_id: 'u1', _role: 'admin' });
  });

  it('does not treat an RPC error as admin', async () => {
    authMock.current = { user: { id: 'u1' } };
    rpcMock.mockResolvedValue({ data: null, error: { message: 'denied' } });

    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Not available/i)).toBeTruthy();
    });
  });

  it('renders the dashboard for a verified admin', async () => {
    authMock.current = { user: { id: 'u1' } };
    rpcMock.mockResolvedValue({ data: true, error: null });

    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Registry audit/i)).toBeTruthy();
    });
    // No crawl has been run, so nothing should have been fetched.
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('/admin/seo shows only measurable things', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ data: true, error: null });
    authMock.current = { user: { id: 'u1' } };
  });

  it('never displays impressions, clicks, CTR, position or traffic', async () => {
    const { container } = renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Registry audit/i)).toBeTruthy();
    });

    const text = container.textContent ?? '';
    // These words must not appear as *metrics*. The page is allowed to mention
    // Search Console — it links there — so assert on the metric vocabulary
    // appearing alongside digits, which is what a fabricated stat looks like.
    const fabricated = [
      /\b\d[\d.,]*\s*(?:impressions?|clicks?)\b/i,
      /\bCTR\s*[:=]?\s*[\d.]+%?/i,
      /\b(?:average\s+)?position\s*[:=]\s*[\d.]+/i,
      /\b[\d.,]+\s*(?:sessions?|visits?|visitors?)\b/i,
    ];
    const hits = fabricated.filter((re) => re.test(text)).map((re) => re.source);

    expect(hits, `fabricated metrics rendered: ${hits.join(', ')}`).toEqual([]);
  });

  it('states plainly that it does not measure those things', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/What this page does and does not measure/i)).toBeTruthy();
    });
    expect(screen.getByText(/no\s+impressions, clicks, CTR, average position or traffic/i)).toBeTruthy();
  });

  it('links out to the real sources of search data', async () => {
    const { container } = renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Where the real search numbers live/i)).toBeTruthy();
    });

    const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://search.google.com/search-console');
    expect(hrefs).toContain('https://www.bing.com/webmasters');
    expect(hrefs).toContain('https://vercel.com/analytics');
  });
});

describe('/admin/seo registry audit is computed, not canned', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ data: true, error: null });
    authMock.current = { user: { id: 'u1' } };
  });

  it('reports the real route count from the registry', async () => {
    const { PUBLIC_INDEXABLE_ROUTES } = await import('@/lib/seoConfig');
    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Routes in registry/i)).toBeTruthy();
    });
    const count = PUBLIC_INDEXABLE_ROUTES.length;
    const cards = screen.getAllByText(String(count));
    expect(cards.length).toBeGreaterThan(0);
  });

  it('does not claim a clean audit unless the registry is actually clean', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/Registry audit/i)).toBeTruthy();
    });

    // Either it lists concrete issues, or it says there are none. It must not
    // silently render an empty section that reads as "all good".
    const clean = screen.queryByText(/No issues found in the registry/i);
    const errors = screen.queryAllByText(/^error$/i);
    const warnings = screen.queryAllByText(/^warn$/i);
    expect(Boolean(clean) || errors.length + warnings.length > 0).toBe(true);
  });
});
