import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/direct-writing-workspace.css', 'utf8');

/** Every rule for a selector, in file order. */
const rulesFor = (selector: RegExp) =>
  Array.from(css.matchAll(selector))
    .map((m) => m[0])
    .join('\n');

const luminance = (hex: string) => {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

/**
 * The bug the user photographed.
 *
 * The "screenshot-tuned" block near the end of the stylesheet hard-coded cream
 * surfaces (#fffefa) — the floating insert bar, the insert tiles, the block
 * search field. The dark palette sets `--nn-ink` to a near-white, so every
 * glyph painted on those frozen cream surfaces came out cream on cream: the
 * buttons did not look ugly, they looked *absent*. On the insert tiles it
 * showed up as a black icon on a white tile with a white caption under it.
 *
 * A stylesheet can only be checked for this by reading it, so these assertions
 * read the file and look for the pattern rather than trying to paint pixels.
 */
describe('dark editor chrome is not cream-on-cream', () => {
  it('the floating insert bar follows the surface token', () => {
    const rule = /\.nn-floating-blocks \{[^}]*\}/.exec(css)![0];
    expect(rule).not.toMatch(/#fffefa|#fffdfa/);
    expect(rule).toContain('var(--nn-surface)');
  });

  it('the appearance toggle follows the surface token', () => {
    const rule = /\.nn-appearance-toggle \{[^}]*\}/.exec(css)![0];
    expect(rule).not.toMatch(/#fffefa|#fffdfa/);
  });

  it('insert tiles have no frozen cream background', () => {
    const rule = /\.nn-insert-tile \{[^}]*\}/.exec(css)![0];
    expect(rule).not.toMatch(/#fffefa|#fffdfa/);
  });

  it('insert tile captions carry their own colour, not the panel ink', () => {
    // this was the white-on-white label under each icon
    const rule = /\.nn-insert-tile > span \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(rule).toContain('var(--nn-muted)');
  });

  it('the block search field is a token surface', () => {
    const rule = /\.nn-block-search \{[^}]*\}/.exec(css)![0];
    expect(rule).toContain('var(--nn-surface-soft)');
  });

  it('the AI pill is readable in dark, so it uses ink on a token surface', () => {
    // --nn-surface or --nn-surface-soft: both flip with the theme, the point is
    // that it is a token and not a frozen #fffefa
    const rule = /\.nn-topbar-ai \{[^}]*\}/.exec(css)![0];
    expect(rule).toMatch(/var\(--nn-surface(-soft)?\)/);
    expect(rule).toContain('var(--nn-ink)');
    expect(rule).not.toMatch(/#fffefa/);
  });

  it('text on the dark surface clears 4.5:1', () => {
    // the tokens themselves have to carry the contrast, chrome is derived
    const dark = /\.dark \.nn-writing-workspace \{[^}]*\}/.exec(css)![0];
    const ink = /--nn-ink:\s*(#[0-9a-fA-F]{6})/.exec(dark)![1];
    const surface = /--nn-surface:\s*(#[0-9a-fA-F]{6})/.exec(dark)![1];
    expect(contrast(ink, surface)).toBeGreaterThan(4.5);
  });

  it('muted text on the dark surface still clears 3:1', () => {
    const dark = /\.dark \.nn-writing-workspace \{[^}]*\}/.exec(css)![0];
    const muted = /--nn-muted:\s*(#[0-9a-fA-F]{6})/.exec(dark)![1];
    const surface = /--nn-surface:\s*(#[0-9a-fA-F]{6})/.exec(dark)![1];
    expect(contrast(muted, surface)).toBeGreaterThan(3);
  });
});
