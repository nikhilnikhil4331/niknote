import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/pages/home-clean.css';

vi.mock('@/contexts/AuthContext', () => ({
  useOptionalAuth: () => ({ user: null, isGuest: true }),
  useAuth: () => ({ user: null, isGuest: true }),
}));
vi.mock('@/components/desktop/DesktopShell', () => ({
  DesktopShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import DesktopHome from '@/pages/DesktopHome';

afterEach(cleanup);

/**
 * Render proof for the rebuilt home.
 *
 * jsdom does not lay out, so this cannot measure pixels. What it CAN prove is
 * the part that usually breaks: that the stylesheet is actually loaded on the
 * route (a missing import renders unstyled and looks like a design choice),
 * that the three columns are hairline-separated rather than boxed, and that
 * each region has exactly one accent colour instead of a mix.
 */
describe('home render proof', () => {
  const mount = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter><DesktopHome /></MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it('imports its stylesheet from the page itself', async () => {
    // A route that renders markup but never imports its CSS looks like a
    // design choice and is always a bug. Read the source, not the DOM.
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/pages/DesktopHome.tsx', 'utf8');
    expect(src).toContain("import '@/pages/home-clean.css'");
    const css = fs.readFileSync('src/pages/home-clean.css', 'utf8');
    for (const cls of ['.hc-grid', '.hc-display', '.hc-day.is-today', '.hc-col-rail']) {
      expect(css, `${cls} is not defined`).toContain(cls);
    }
  });

  it('separates columns with a hairline, not a card', async () => {
    const fs = await import('node:fs');
    const css = fs.readFileSync('src/pages/home-clean.css', 'utf8');
    const rail = /\.hc-col-rail\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rail).toMatch(/border-left:\s*1px\s+solid/);
    // no radius or shadow on the column: this is one sheet, not three cards
    expect(rail).not.toMatch(/border-radius|box-shadow/);
    // and the panel look belongs to the inner covers only
    expect(css).toMatch(/\.hc-cover\s*\{[^}]*border-radius/);
  });

  it('shows one accent per region and no leftover decoration', () => {
    mount();
    // the primary action is the only element with the hard offset shadow
    expect(document.querySelectorAll('.hc-cta').length).toBe(1);
    // the old page's furniture is gone
    expect(document.querySelector('.nd-hero')).toBeNull();
    expect(document.querySelector('[class*="analytics"]')).toBeNull();
    expect(document.querySelectorAll('[role="tab"]').length).toBe(0);
  });

  it('renders the whole month as a real grid of seven columns', async () => {
    mount();
    const grid = document.querySelector('.hc-grid-days')!;
    const cells = grid.querySelectorAll('.hc-day');
    expect(cells.length % 7).toBe(0);
    const fs = await import('node:fs');
    const css = fs.readFileSync('src/pages/home-clean.css', 'utf8');
    expect(css).toMatch(/\.hc-grid-days[^{]*\{[^}]*grid-template-columns:\s*repeat\(7/);
  });
});
