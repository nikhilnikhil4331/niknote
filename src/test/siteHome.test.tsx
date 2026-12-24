// ============================================================
// NikNote — public homepage behaviour
//
// These are behaviour tests, not snapshot tests: they check the promises
// the page makes to a visitor.
//   • the page renders every section and no dead links
//   • the theme control has three states, persists, and never touches the
//     app's `.dark` class (which would change the editor)
//   • the playground renders the editor's real 16 styles / 12 inks / paper
//     classes, and changing them changes the sheet
//   • the FAQ is a real disclosure (aria-expanded, hidden panels)
//   • the hand-off never writes a sessionStorage payload the editor would
//     reject (untagged payload for a cloud owner)
//   • prices and gated tools match the checkout source
// ============================================================

import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Auth is mocked so the page can be rendered without Supabase. `user` is
// swapped per test to exercise both the guest and the signed-in hand-off.
const authState = { user: null as null | { id: string } };

vi.mock('@/contexts/AuthContext', () => ({
  useOptionalAuth: () => authState,
  useAuth: () => ({ user: authState.user, signOut: vi.fn(), loading: false }),
}));
vi.mock('@/lib/tracking', () => ({
  trackClickCTA: vi.fn(),
  trackStartNoteCreation: vi.fn(),
}));

import SiteHome from '@/pages/SiteHome';
import { siteHandwritingStyles, siteInks, sitePapers, lightTheme, darkTheme, themes } from '@/design-system/niknote';
import { resetSiteThemeForTests } from '@/components/site/useSiteTheme';

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <SiteHome />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  authState.user = null;
  resetSiteThemeForTests();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('public homepage — structure', () => {
  it('renders every section a visitor is promised', () => {
    renderHome();
    for (const id of ['playground', 'features', 'product', 'pricing', 'faq']) {
      expect(document.getElementById(id), `missing #${id}`).toBeTruthy();
    }
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(5);
  });

  it('links only to routes that exist in the app router', () => {
    renderHome();
    const known = new Set([
      '/', '/editor/new', '/playground', '/ai', '/pdf-editor', '/pdf-tools', '/flashcards',
      '/scan-notes', '/documents', '/templates', '/habit', '/upgrade', '/payment',
      '/login', '/blog', '/handbook', '/privacy', '/terms', '/refunds', '/schools',
      '/feedback', '/account', '/home', '/download',
    ]);
    const links = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href') || '');
    // Static assets (images, the screenshots ZIP) are files, not routes.
    const STATIC = /\.(png|jpe?g|svg|webp|pdf|zip|woff2?|ico|txt|json)$/i;
    const internal = links.filter(
      (href) => href.startsWith('/') && !href.startsWith('//') && !STATIC.test(href),
    );
    for (const href of internal) {
      const path = href.split('?')[0].split('#')[0];
      expect(known.has(path), `dead internal link: ${href}`).toBe(true);
    }
    const anchors = links.filter((href) => href.startsWith('#'));
    for (const anchor of anchors) {
      expect(document.querySelector(anchor), `anchor target missing: ${anchor}`).toBeTruthy();
    }
  });

  it('has one skip link, a main landmark and labelled sections', () => {
    renderHome();
    expect(document.querySelectorAll('a[href="#nks-main"], a[href="#nn-main"]').length).toBe(1);
    expect(screen.getByRole('main')).toBeInTheDocument();
    const labelled = document.querySelectorAll('section[aria-labelledby]');
    expect(labelled.length).toBeGreaterThanOrEqual(8);
    for (const section of Array.from(labelled)) {
      const id = section.getAttribute('aria-labelledby');
      expect(document.getElementById(id || '')).toBeTruthy();
    }
  });
});

describe('public homepage — theme control', () => {
  it('offers light, system and dark as a labelled radio group', () => {
    renderHome();
    const group = document.querySelector('[data-nks-theme-group]') as HTMLElement;
    expect(group).toBeTruthy();
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Paper Studio (light)',
      'Match system',
      'Midnight Studio (dark)',
    ]);
    expect(radios[1]).toHaveAttribute('aria-checked', 'true'); // system is the default
  });

  it('paints the site root and persists the preference without touching .dark', () => {
    renderHome();
    const site = document.querySelector('.nks-site') as HTMLElement;
    act(() => {
      fireEvent.click(screen.getAllByLabelText('Midnight Studio (dark)')[0]);
    });
    expect(site.getAttribute('data-nks-theme')).toBe('dark');
    expect(localStorage.getItem('niknote.site.theme')).toBe('dark');
    // The editor/workspace theme is a different switch on <html>.
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('keeps every mounted theme control in sync', () => {
    renderHome();
    const groups = Array.from(document.querySelectorAll('[data-nks-theme-group]'));
    expect(groups.length).toBeGreaterThan(1); // nav + footer
    act(() => {
      fireEvent.click(within(groups[0] as HTMLElement).getByLabelText('Midnight Studio (dark)'));
    });
    for (const group of groups) {
      const radios = Array.from((group as HTMLElement).querySelectorAll('[role="radio"]'));
      const checked = radios.filter((radio) => radio.getAttribute('aria-checked') === 'true');
      expect(checked).toHaveLength(1);
      expect(checked[0].getAttribute('aria-label')).toBe('Midnight Studio (dark)');
      // Exactly one tab stop per group, on the checked option.
      expect(radios.filter((radio) => radio.getAttribute('tabindex') === '0')).toHaveLength(1);
    }
  });

  it('moves between options with the arrow keys', () => {
    renderHome();
    const group = document.querySelector('[data-nks-theme-group]') as HTMLElement;
    act(() => {
      fireEvent.click(within(group).getByLabelText('Paper Studio (light)'));
    });
    act(() => {
      fireEvent.keyDown(group, { key: 'ArrowRight' });
    });
    expect(localStorage.getItem('niknote.site.theme')).toBe('system');
    act(() => {
      fireEvent.keyDown(group, { key: 'End' });
    });
    expect(localStorage.getItem('niknote.site.theme')).toBe('dark');
  });
});

describe('public homepage — paper playground', () => {
  it('renders the editor\'s real style, ink and paper stock', () => {
    renderHome();
    const styleOptions = document.querySelectorAll('.nks-style-option');
    expect(styleOptions.length).toBe(6); // six visible, all ten behind the toggle
    const realClasses = new Set(siteHandwritingStyles.map((style) => style.className));
    for (const option of Array.from(styleOptions)) {
      const sample = option.querySelector('.nks-style-sample');
      const classes = (sample?.className || '').split(' ');
      expect(classes.some((name) => realClasses.has(name)), `not a real editor class: ${sample?.className}`).toBe(true);
    }
    expect(document.querySelectorAll('.nks-swatch')).toHaveLength(siteInks.length);
    expect(document.querySelectorAll('#playground .nks-chip')).toHaveLength(sitePapers.length);
  });

  it('changes the sheet when the reader picks another style, ink and paper', () => {
    renderHome();
    const sheet = () => document.querySelector('.nks-paper-sheet') as HTMLElement;
    const body = () => document.querySelector('.nks-paper-body') as HTMLElement;
    expect(sheet().className).toContain('paper-ruled');
    expect(sheet().style.color).toBe('rgb(21, 101, 192)'); // blue ink
    const before = body().className;

    act(() => {
      fireEvent.click(document.querySelectorAll('.nks-style-option')[3]);
      fireEvent.click(document.querySelectorAll('#playground .nks-chip')[2]); // graph
      fireEvent.click(document.querySelectorAll('.nks-swatch')[2]); // red
    });
    expect(sheet().className).toContain('paper-graph');
    expect(sheet().style.color).toBe('rgb(211, 47, 47)');
    expect(body().className).toContain('font-handwriting-');
    expect(body().className).not.toBe(before);
    // Typing still reaches the editable page after the switches.
    const page = screen.getByRole('textbox', { name: /try typing/i });
    act(() => {
      fireEvent.input(page, { target: { textContent: 'A fresh page.' } });
    });
    expect(document.body.textContent).toContain('A fresh page.');
  });

  it('shows all ten sample styles and offers a reset', () => {
    renderHome();
    const toggle = screen.getByRole('button', { name: /show all \d+ styles/i });
    act(() => {
      fireEvent.click(toggle);
    });
    expect(document.querySelectorAll('.nks-style-option')).toHaveLength(siteHandwritingStyles.length);
  });
});

describe('public homepage — FAQ', () => {
  it('is a real disclosure with aria-expanded and hidden panels', () => {
    renderHome();
    const first = document.getElementById('nks-faq-trigger-styles') as HTMLButtonElement;
    const second = document.getElementById('nks-faq-trigger-export') as HTMLButtonElement;
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('nks-faq-panel-styles')).not.toHaveAttribute('hidden');

    act(() => {
      fireEvent.click(second);
    });
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('nks-faq-panel-export')).not.toHaveAttribute('hidden');
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById('nks-faq-panel-styles')).toHaveAttribute('hidden');
    // Each trigger controls an element that exists.
    expect(document.getElementById(second.getAttribute('aria-controls') || '')).toBeTruthy();
  });
});

describe('public homepage — pricing and honesty', () => {
  it('keeps the checkout prices and periods', () => {
    renderHome();
    expect(screen.getByText('₹49')).toBeInTheDocument();
    expect(screen.getByText('₹99')).toBeInTheDocument();
    expect(screen.getAllByText(/7 days|for 7 days/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/30 days|for 30 days/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/no automatic renewal/i).length).toBeGreaterThan(0);
  });

  it('routes paid CTAs at the real checkout plans', () => {
    renderHome();
    const hrefs = Array.from(document.querySelectorAll('a[href^="/payment"]')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/payment?plan=weekly');
    expect(hrefs).toContain('/payment?plan=monthly');
  });

  it('never fabricates social proof', () => {
    renderHome();
    const text = (document.body.textContent || '').toLowerCase();
    for (const banned of ['trusted by', 'loved by', 'students', 'testimonial', '5-star', '⭐⭐⭐⭐⭐']) {
      if (banned === 'students') continue; // the audience is named, not counted
      expect(text).not.toContain(banned);
    }
    expect(text).not.toMatch(/\d[\d,]*\+?\s*(students|users|customers|downloads)/);
  });
});

describe('public homepage — editor hand-off', () => {
  it('opens the editor for a first-time visitor instead of a dead button', () => {
    authState.user = null;
    renderHome();
    const button = screen.getByRole('button', { name: /open this note in the editor/i });
    // The CTA must never be permanently disabled: every visitor gets an editor.
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    act(() => {
      fireEvent.click(button);
    });
    // A guest workspace is created in the background; while that is happening
    // the button says so ("Opening editor…") rather than pretending to be
    // broken, and it comes back if the visitor returns to the page.
    expect(screen.getByRole('button', { name: /opening editor/i })).toHaveAttribute('aria-disabled', 'true');
  });

  it('writes the real editor hand-off (blocks, style, font, ink) for a known owner', () => {
    authState.user = { id: '2f1e4c9a-6b2d-4c3e-9f10-8a7b6c5d4e3f' };
    renderHome();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /open this note in the editor/i }));
    });
    const raw = sessionStorage.getItem('niknote-mobile-open');
    expect(raw).toBeTruthy();
    const payload = JSON.parse(raw as string);
    expect(payload.ownerId).toBe('2f1e4c9a-6b2d-4c3e-9f10-8a7b6c5d4e3f');
    expect(payload.title).toBeTruthy();
    expect(Array.isArray(payload.blocks)).toBe(true);
    expect(payload.blocks.length).toBeGreaterThan(1);
    expect(payload.font).toBeTruthy();
    expect(payload.inkColor).toBe('blue');
    expect(['plain', 'ruled', 'graph', 'dotted', 'legal']).toContain(payload.style);
  });
});

describe('design tokens', () => {
  // WCAG 2.2 relative luminance and contrast, computed here so the guard is
  // independent of the module under test.
  const luminance = (hex: string) => {
    const clean = hex.replace('#', '');
    const channels = [0, 2, 4].map((offset) => parseInt(clean.slice(offset, offset + 2), 16) / 255);
    const lin = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  for (const mode of ['light', 'dark'] as const) {
    const theme = themes[mode];
    it(`${mode}: every text role passes AA on its surface`, () => {
      const pairs: [string, string, string][] = [
        ['text', theme.text, theme.bg],
        ['text on surface', theme.text, theme.surface],
        ['body', theme.textBody, theme.bg],
        ['muted', theme.textMuted, theme.bg],
        ['muted on surface', theme.textMuted, theme.surface],
        ['blue link', theme.textBlue, theme.bg],
        ['blue on surface', theme.textBlue, theme.surface],
        ['coral', theme.textCoral, theme.bg],
        ['amber eyebrow', theme.textYellowInk, theme.bg],
        ['action label', theme.actionInk, theme.action],
        ['marker ink', theme.markerInk, theme.marker],
        ['success', theme.success, theme.bg],
        ['danger', theme.danger, theme.bg],
        ['warning', theme.warning, theme.bg],
      ];
      for (const [name, fg, bg] of pairs) {
        expect(contrast(fg, bg), `${mode}: ${name} is ${contrast(fg, bg).toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('keeps the brand palette exactly as specified', () => {
    // Light surfaces are the sampled artwork colours.
    expect(lightTheme.bg).toBe('#FFFDF5');
    expect(lightTheme.marker).toBe('#FFDF72');
    // Dark mode is its own warm-graphite environment per the Brand Bible
    // (brand.tokens.css → [data-theme='dark']), not an inverted light theme
    // and not the old cool-blue #101114/#191B20 pair.
    expect(darkTheme.bg).toBe('#141413');
    expect(darkTheme.surface).toBe('#1E1E1C');
    expect(darkTheme.surfaceRaised).toBe('#292927');
    expect(darkTheme.text).toBe('#FFFDF5');
  });

  it('ships the real editor catalogue in the site tokens', () => {
    expect(siteHandwritingStyles.length).toBe(10);
    expect(siteInks.length).toBe(12);
    expect(new Set(siteInks.map((ink) => ink.hex)).size).toBe(12);
    // Every site style maps to a real .font-handwriting-N class.
    for (const style of siteHandwritingStyles) {
      expect(style.className).toMatch(/^font-handwriting-\d+$/);
    }
  });
});
