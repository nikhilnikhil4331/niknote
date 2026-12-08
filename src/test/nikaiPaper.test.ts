import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/components/nikai/nikai.css', 'utf8');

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
 * NikAI became a notebook.
 *
 * The assistant used to open onto the logo's near-black with three live accents
 * — a studio. The chosen design turns it into a page: cream ground, ink type,
 * one coral. These assertions hold the two things that make that read as paper
 * rather than as a light-coloured dashboard: the grid, and the margin.
 */
describe('NikAI is a page, not a studio', () => {
  it('the ground is declared locally, so it cannot inherit a dark shell', () => {
    const block = /\.nn-nikai \{[\s\S]*?\n\}/.exec(css)![0];
    expect(block).toMatch(/--nk-paper:\s*#[0-9A-Fa-f]{6}/);
    expect(block).toMatch(/--nk-ink:\s*#[0-9A-Fa-f]{6}/);
  });

  it('ink on paper clears 12:1, because this is reading text', () => {
    const block = /\.nn-nikai \{[\s\S]*?\n\}/.exec(css)![0];
    const paper = /--nk-paper:\s*(#[0-9A-Fa-f]{6})/.exec(block)![1];
    const ink = /--nk-ink:\s*(#[0-9A-Fa-f]{6})/.exec(block)![1];
    expect(contrast(paper, ink)).toBeGreaterThan(12);
  });

  it('the sheet is ruled, and the grid is the last word on the background', () => {
    const block = /\.nn-nikai \{[\s\S]*?\n\}/.exec(css)![0];
    // exactly one background-image: it used to be declared twice and the grid lost
    const images = block.match(/background-image:/g) ?? [];
    expect(images).toHaveLength(1);
    expect(block).toMatch(/repeating-linear-gradient/);
  });

  it('the stage-light glow is gone', () => {
    // a radial over the answer is a studio backdrop; paper does not glow
    expect(css).not.toMatch(/radial-gradient\(60% 100% at 68% 0%/);
  });

  it('a coral margin rule replaces it', () => {
    const rule = /\.nn-nikai::before \{[\s\S]*?\n\}/.exec(css)![0];
    expect(rule).toContain('var(--nk-coral)');
    expect(rule).toMatch(/width:\s*2px/);
    expect(rule).toMatch(/bottom:\s*0/);
  });

  it('there is one accent, so blue and yellow resolve to coral', () => {
    const block = /\.nn-nikai \{[\s\S]*?\n\}/.exec(css)![0];
    expect(/--nk-blue:\s*var\(--nk-coral\)/.test(block)).toBe(true);
    expect(/--nk-yellow:\s*var\(--nk-coral\)/.test(block)).toBe(true);
  });

  it('the whole old --nn-* vocabulary is bound, not left undefined', () => {
    // every name the stylesheet reaches for must exist inside the scope
    const block = /\.nn-nikai \{[\s\S]*?\n\}/.exec(css)![0];
    for (const name of ['--nn-ink', '--nn-ivory', '--nn-blue', '--nn-yellow', '--nn-coral']) {
      expect(block).toContain(`${name}:`);
    }
  });
});
