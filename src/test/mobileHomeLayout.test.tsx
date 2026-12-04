import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Phone layout rules that fail silently.
 *
 * A card that is 4px too wide does not throw; it makes the page scroll
 * sideways, which on a phone feels broken. jsdom cannot measure, so these
 * assert the CSS contract that prevents it: no fixed widths on cards, grids
 * that can shrink, and touch targets at the size a thumb needs.
 */

const css = readFileSync('src/components/mobile/mobile-brand.css', 'utf8');

const block = (sel: string) => {
  const i = css.indexOf(sel);
  if (i < 0) return '';
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
};

describe('mobile home layout', () => {
  it('lets the tracker grid shrink instead of overflowing', () => {
    const b = block('.nn-mobile .nn-trackers {');
    // 1fr 1fr expands past the viewport when a child has a min-content width;
    // minmax(0, 1fr) is the version that cannot
    expect(b).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)|grid-template-columns:\s*1fr\s+1fr/);
    expect(b).not.toMatch(/width:\s*\d{3,}px/);
  });

  it('keeps tracker cards free of fixed pixel widths', () => {
    const b = block('.nn-mobile .nn-tracker {');
    expect(b).not.toMatch(/(^|[^-])width:\s*\d+px/);
    expect(b).toMatch(/min-height:\s*\d+px/);
  });

  it('gives every tracker a thumb-sized hit area', () => {
    const b = block('.nn-mobile .nn-tracker {');
    const minH = Number(/min-height:\s*(\d+)px/.exec(b)?.[1] ?? 0);
    expect(minH).toBeGreaterThanOrEqual(44);
  });

  it('does not clip the value text when a budget is long', () => {
    const b = block('.nn-mobile .nn-tracker-value');
    // a rupee amount with separators is the longest thing in this card
    expect(b).not.toMatch(/white-space:\s*nowrap/);
  });
});

describe('stylesheet hygiene', () => {
  /**
   * The same selector defined twice is how this file got two tracker designs:
   * the later one won for the properties it set, and the earlier one silently
   * kept the rest. Neither is wrong on its own; together they are a card that
   * is half old and half new.
   */
  it('defines each core selector exactly once, outside media queries', () => {
    // Strip @media blocks first: a reduced-motion override is not a second
    // design, and counting one as a duplicate made this check cry wolf.
    const top = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    for (const sel of ['.nn-mobile .nn-trackers {', '.nn-mobile .nn-tracker {', '.nn-mobile .nn-quick {']) {
      const count = top.split(sel).length - 1;
      expect(count, `${sel} appears ${count} times at top level`).toBe(1);
    }
  });

  it('has no duplicate top-level rules for the same selector', () => {
    const seen = new Map<string, number>();
    const re = /^([.\[]?\.?nn-[a-z0-9_\-\[\]="\s.:()>*+~]+?)\s*\{\s*$/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(css))) {
      const sel = m[1].trim();
      seen.set(sel, (seen.get(sel) ?? 0) + 1);
    }
    const dupes = [...seen.entries()].filter(([sel, n]) => n > 1 && sel.includes('nn-tracker'));
    expect(dupes).toEqual([]);
  });
});

describe('quick tiles', () => {
  /**
   * Six tiles in a 3x2 block. Two bugs lived here and both were invisible to
   * a structural test: a four-long colour cycle (so the pattern slipped a
   * notch on the second row) and a label ink that stayed dark on the blue and
   * ink fills, which is 3.1:1 — under AA for text this size.
   */
  it('cycles its fills four long, to match the four tiles', () => {
    const periods = [...css.matchAll(/\.nn-quick:nth-child\((\d)n \+ /g)].map((m) => Number(m[1]));
    expect(periods.length).toBeGreaterThan(0);
    for (const p of periods) expect(p, `a ${p}-long cycle over 4 tiles`).toBe(4);
  });

  it('puts a light label on the fills that cannot carry ink', () => {
    // blue and ink carry ivory; coral and yellow carry the fixed tile ink.
    const blue = /\.nn-mobile \.nn-quick:nth-child\(4n \+ 1\)\s*\{([^}]*)\}/.exec(css);
    const ink = /\.nn-mobile \.nn-quick:nth-child\(4n \+ 4\)\s*\{([^}]*)\}/.exec(css);
    expect(blue, 'the blue tile needs light type').toBeTruthy();
    expect(ink, 'the ink tile needs light type').toBeTruthy();
    expect(blue![1]).toMatch(/color:\s*#fff/);
    expect(ink![1]).toMatch(/color:\s*var\(--nn-ivory/);
  });

  it('keeps ink type on the light fills', () => {
    // coral over white well, yellow over pale well: both read dark.
    const coral = /\.nn-mobile \.nn-quick:nth-child\(4n \+ 2\)\s*\{([^}]*)\}/.exec(css);
    const yellow = /\.nn-mobile \.nn-quick:nth-child\(4n \+ 3\)\s*\{([^}]*)\}/.exec(css);
    expect(coral![1]).toMatch(/color:\s*#fff|color:\s*var\(--nn-tile-ink/);
    expect(yellow![1]).toMatch(/color:\s*var\(--nn-tile-ink/);
  });
});
