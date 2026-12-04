// ============================================================
// FeaturesPage — the catalogue as a reader uses it.
//
// The SEO tests check the built HTML, which is the crawler's view. This is the
// other half: the page a person actually operates. Three things can silently
// break here and none of them would show up in the prerender:
//
//   * search that filters by nothing (so typing "video" keeps all 35 items)
//   * an "Open" link that points at a route that no longer exists
//   * a group heading with no list under it, which reads as an empty promise
// ============================================================

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FeaturesPage from '@/pages/FeaturesPage';
import { ALL_FEATURES, FEATURE_GROUPS } from '@/content/features';

function mount() {
  return render(
    <MemoryRouter>
      <FeaturesPage />
    </MemoryRouter>,
  );
}

describe('the feature catalogue page', () => {
  it('lists every feature with a link that opens it', () => {
    const { container } = mount();
    // One article per feature, each naming the tool in a heading.
    for (const feature of ALL_FEATURES) {
      const heading = container.querySelector(`#${CSS.escape(feature.id)} h3`);
      expect(heading, `no heading for ${feature.id}`).toBeTruthy();
      expect(heading!.textContent).toContain(feature.name);

      const links = container.querySelectorAll(`#${CSS.escape(feature.id)} a`);
      const hrefs = [...links].map((a) => a.getAttribute('href'));
      expect(hrefs, `${feature.id} does not link to ${feature.href}`).toContain(feature.href);
    }
  });

  it('states the total up front, because "how much is here" is the first question', () => {
    mount();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
      String(ALL_FEATURES.length),
    );
  });

  it('filters to the tools a search word actually matches', () => {
    mount();
    const input = screen.getByRole('searchbox', { name: /search niknote features/i });
    fireEvent.change(input, { target: { value: 'video' } });

    // The video feature survives...
    expect(screen.getByRole('link', { name: ALL_FEATURES.find((f) => f.id === 'study-video')!.name })).toBeTruthy();
    // ...and something unrelated does not.
    expect(screen.queryByRole('link', { name: 'Money tracker' })).toBeNull();
  });

  it('matches on keywords, not just names', () => {
    // Searching "pomodoro" must find the focus timer: that is the word people
    // type, and it appears only in the keyword list.
    mount();
    const input = screen.getByRole('searchbox', { name: /search niknote features/i });
    fireEvent.change(input, { target: { value: 'pomodoro' } });

    const list = screen.getByRole('heading', { name: 'Plan and organise' }).closest('section')!;
    expect(within(list).getByText('Focus timer')).toBeTruthy();
  });

  it('says so plainly when nothing matches, and offers a way back', () => {
    mount();
    const input = screen.getByRole('searchbox', { name: /search niknote features/i });
    fireEvent.change(input, { target: { value: 'zzzzz-no-such-tool' } });

    expect(screen.getByText(/Nothing matches/i)).toBeTruthy();
    const clear = screen.getByRole('button', { name: /clearing the search/i });
    fireEvent.click(clear);
    // Everything is back.
    expect(screen.getByRole('link', { name: 'Money tracker' })).toBeTruthy();
  });

  it('renders a heading per group in catalogue order', () => {
    const { container } = mount();
    const headings = [...container.querySelectorAll('main section h2')].map((h) => h.textContent);
    expect(headings).toEqual(FEATURE_GROUPS.map((g) => g.name));
  });

  it('is honest about AI and file limits rather than selling', () => {
    // The page makes claims; two of them are corrections. If a rewrite strips
    // the caveats, the page starts overpromising, which is the failure mode
    // that loses readers who actually try the tools.
    mount();
    expect(screen.getByText(/AI output needs a human/i)).toBeTruthy();
    expect(screen.getByText(/Big files have limits/i)).toBeTruthy();
    expect(screen.getByText(/On-device by default/i)).toBeTruthy();
  });
});
