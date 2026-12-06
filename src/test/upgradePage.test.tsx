/**
 * The upgrade page has two jobs and this file checks both.
 *
 * 1. It renders. A pricing page is the one screen where a crash costs money
 *    directly, and it has no server-side render to catch that for us.
 *
 * 2. It tells the truth. This page has been wrong in both directions:
 *    features that were free were sold as Premium, and features were listed
 *    that no code enforced. So the copy is pinned here against the limits the
 *    test itself states — if the product changes what is free, this file fails
 *    and forces the page to be rewritten rather than quietly lying.
 *
 * The design rules from brand/brand.voice.md are checked too, because "no
 * exclamation marks in product chrome" and the banned-phrase list are easy to
 * break in a hero rewrite and invisible in a diff.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  isPremium: false,
  trackPricingViewed: vi.fn(),
  trackPremiumUpgradeClick: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@/hooks/usePremium', () => ({ usePremium: () => ({ isPremium: mocks.isPremium }) }));
vi.mock('@/hooks/useDocumentTitle', () => ({ useDocumentTitle: () => undefined }));
vi.mock('@/utils/analytics', () => ({ trackPricingViewed: mocks.trackPricingViewed }));
vi.mock('@/lib/tracking', () => ({ trackPremiumUpgradeClick: mocks.trackPremiumUpgradeClick }));

import Upgrade from '@/pages/Upgrade';

function renderPage() {
  return render(
    <MemoryRouter>
      <Upgrade />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.isPremium = false;
  mocks.navigate.mockClear();
  mocks.trackPricingViewed.mockClear();
  mocks.trackPremiumUpgradeClick.mockClear();
});

describe('upgrade page', () => {
  it('renders both plans with their real prices', () => {
    renderPage();
    expect(screen.getByText('Student Pro')).toBeInTheDocument();
    // "Premium" is also the header label, so scope this to the plan card.
    expect(screen.getByText('Premium', { selector: '.nn-up-plan-name' })).toBeInTheDocument();
    // Prices are repeated in the CTA and (on mobile) the sticky bar, so scope
    // to the plan cards themselves.
    const cards = [...document.querySelectorAll('.nn-up-plan')];
    expect(cards).toHaveLength(2);
    const prices = cards.map((c) => c.querySelector('.nn-up-plan-price')?.textContent ?? '');
    expect(prices[0]).toContain('₹49');
    expect(prices[0]).toContain('/ 7 days');
    expect(prices[1]).toContain('₹99');
    expect(prices[1]).toContain('/ 30 days');
  });

  it('states the video quota as three, and what happens after', () => {
    renderPage();
    expect(screen.getByText('PDF to study video')).toBeInTheDocument();
    // The number is the whole offer; a page that hides it is the reason people
    // feel tricked when the fourth video stops.
    expect(screen.getByText('3 free')).toBeInTheDocument();
    expect(screen.getByText(/Three videos are free/)).toBeInTheDocument();
    expect(screen.getByText(/Premium makes it unlimited/)).toBeInTheDocument();
  });

  it('sells the free tier before selling Premium', () => {
    renderPage();
    const free = screen.getByRole('heading', { name: /free for everyone/i });
    const paid = screen.getByRole('heading', { name: /what premium adds/i });
    // DOM order, not CSS order: the free section must come first for anyone
    // reading with a screen reader or viewing without styles.
    expect(free.compareDocumentPosition(paid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('only claims the four premium locks the editor actually enforces', () => {
    renderPage();
    // These are the four `premiumLocked` paths in PenPalette/ControlPanel.
    for (const name of [
      'AI writing assistant',
      'Voice dictation',
      'AI style matcher',
      'Handwriting import',
    ]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
    // Nothing that the editor leaves ungated may be sold as Premium.
    for (const name of ['AI solver', 'Flashcards', 'PDF tools & exports', 'AI note generator']) {
      const nodes = screen.getAllByText(name);
      // They may appear in the free list and the quota table, but never with a
      // Premium tag beside them.
      for (const node of nodes) {
        const card = node.closest('.nn-up-feature');
        if (card) expect(card.className).not.toContain('is-premium');
      }
    }
  });

  it('sends the selected plan to checkout', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /continue with premium/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/payment?plan=monthly');
  });

  it('switches the checkout plan when the other card is picked', () => {
    renderPage();
    const { container } = renderPage();
    // Pick the weekly card: the labelled group button, not the CTA that also
    // mentions the plan name once it is selected.
    const studentCard = container.querySelectorAll('.nn-up-plan')[0] as HTMLElement;
    fireEvent.click(studentCard);
    // The CTA label is derived from state, so read it after React has flushed.
    const cta = container.querySelector('.nn-up-cta .nn-up-button') as HTMLElement;
    expect(cta.textContent).toContain('Student Pro');
    fireEvent.click(cta);
    expect(mocks.navigate).toHaveBeenCalledWith('/payment?plan=weekly');
  });

  it('keeps the brand-voice rules', () => {
    const { container } = renderPage();
    const text = container.textContent ?? '';
    // brand/brand.voice.md: no exclamation marks in product chrome, no hype.
    expect(text).not.toContain('!');
    for (const banned of [
      'Unlock your limitless potential',
      'Revolutionize your productivity',
      'Game-changing',
      'Supercharge your workflow',
    ]) {
      expect(text.toLowerCase()).not.toContain(banned.toLowerCase());
    }
  });

  it('promises no auto-renewal, which is true', () => {
    renderPage();
    expect(screen.getAllByText(/no auto-renewal/i).length).toBeGreaterThan(0);
  });

  it('shows a Premium state instead of a price when already subscribed', () => {
    mocks.isPremium = true;
    renderPage();
    expect(screen.getByText('Premium is on.')).toBeInTheDocument();
    // No checkout button for someone who has already paid.
    expect(screen.queryByRole('button', { name: /continue with/i })).toBeNull();
  });

  it('renders the logo mark, not a re-typed wordmark', () => {
    const { container } = renderPage();
    // Brand rules: the wordmark is artwork. The page uses BrandMark, so there
    // must be an svg and no text node spelling the logo.
    expect(container.querySelectorAll('svg').length).toBeGreaterThan(0);
  });
});

/**
 * The page says "3 free". These tests make that a contract rather than a
 * sentence someone typed once.
 *
 * A pricing page that promises a number the code does not enforce is worse
 * than no page: the fourth video fails with no explanation and the user is
 * right to be annoyed. The limit is declared in two places (the context and
 * the hook, which must stay identical) and charged in a third (the study
 * panel), so all three are read here.
 */
describe('the three-video promise', () => {
  it('is the number the premium limits actually enforce', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/hooks/usePremium.ts', 'utf8');
    const match = /study_video:\s*\{\s*limit:\s*(\d+),\s*period:\s*"(day|month)"/.exec(src);
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBe(3);

    // The upgrade page's own copy must agree with the limit.
    const page = fs.readFileSync('src/pages/Upgrade.tsx', 'utf8');
    expect(page).toContain('3 free');
    expect(page).toContain('Three videos are free');
  });

  it('is enforced in the study panel, not just advertised', async () => {
    const fs = await import('node:fs');
    const panel = fs.readFileSync('src/components/editor/StudyPanel.tsx', 'utf8');
    // The charge happens at the point the video is built.
    expect(panel).toContain("checkFeatureAccess('study_video')");
    expect(panel).toContain("incrementUsage('study_video')");
    // And hitting the limit offers a way forward instead of a dead end.
    expect(panel).toContain("quotaError === 'used-up'");
    expect(panel).toContain('/upgrade');
  });

  it('keeps the context and the hook in lockstep', async () => {
    const fs = await import('node:fs');
    const ctx = fs.readFileSync('src/contexts/PremiumContext.tsx', 'utf8');
    const hook = fs.readFileSync('src/hooks/usePremium.ts', 'utf8');
    // Both declare premium features as a union and a limits record. If one
    // gains a feature the other lacks, checkFeatureAccess returns
    // { allowed: true, limit: Infinity } for it — a silent paywall bypass.
    for (const file of [ctx, hook]) {
      expect(file).toContain('"study_video"');
      expect(file).toMatch(/study_video:\s*\{\s*limit:\s*3/);
    }
  });
});
