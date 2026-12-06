// ============================================================
// NikAI wears the brand, not a private palette.
//
// The bug this pins: /nikai shipped with its own colour system — #1F5FC4,
// #174B9C, #C83F58, #E2E7F0, #5E5961 and fourteen more — written as Tailwind
// arbitrary values across three components. None of those colours is in the
// logo and none existed in brand/brand.tokens.css, so the assistant rendered
// as a different product wearing the NikNote name. Its root element also
// asked for `'Inter'`, a family this build never loads, so the whole
// workspace fell back to system-ui.
//
// A utility rewrite is easy to undo by copy-pasting a hex from an old branch.
// These tests are the tripwire.
// ============================================================

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const NIKAI_FILES = [
  'src/components/nikai/NikAIWorkspace.tsx',
  'src/components/nikai/NikAIBrand.tsx',
  'src/components/nikai/NikAIThinkingArena.tsx',
];

const read = (p: string) => readFileSync(p, 'utf8');

describe('NikAI — one palette, borrowed from the brand', () => {
  it('no component hard-codes a colour', () => {
    // Zero hex literals, not "few". The arbitrary-value syntax was the door
    // the private palette came in through; leaving it open invites a regression.
    const offenders: string[] = [];
    for (const file of NIKAI_FILES) {
      const body = read(file);
      for (const m of body.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
        offenders.push(`${file}: ${m[0]}`);
      }
    }
    expect(offenders, `hard-coded colours in NikAI:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('no component asks for a family the build does not ship', () => {
    // 'Inter' was never loaded; the workspace silently fell back to system-ui.
    for (const file of NIKAI_FILES) {
      const body = read(file);
      expect(body, `${file} must not request Inter`).not.toMatch(/['"]Inter['"]/);
    }
  });

  it('no component uses a bare white/black utility that cannot invert', () => {
    // `bg-white` is a hard white slab under the Lamplit ramp, and `text-white`
    // on a surface is unreadable there. Both resolve through tokens now.
    const offenders: string[] = [];
    for (const file of NIKAI_FILES) {
      const body = read(file);
      for (const m of body.matchAll(/\b(?:bg|text|border)-(?:white|black)\b/g)) {
        offenders.push(`${file}: ${m[0]}`);
      }
    }
    expect(offenders, `non-inverting colour utilities:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('reads its colours from the brand token layer', () => {
    const body = read('src/components/nikai/NikAIWorkspace.tsx');
    const tokens = new Set([...body.matchAll(/var\((--nn-[a-z-]+)\)/g)].map((m) => m[1]));
    // A representative spread: ink, muted text, the two accent blues, the
    // hairline and a surface. A workspace that references only one of these is
    // still running a private palette with a token or two sprinkled in.
    for (const token of [
      '--nn-text-primary',
      '--nn-text-secondary',
      '--nn-blue',
      '--nn-coral',
      '--nn-border',
      '--nn-surface',
    ]) {
      expect(tokens.has(token), `NikAI must use ${token}`).toBe(true);
    }
  });

  it('gets its shell, type and paper texture from one stylesheet', () => {
    const css = read('src/components/nikai/nikai.css');
    // The root class is applied by the component...
    expect(read('src/components/nikai/NikAIWorkspace.tsx')).toContain('nn-nikai ');
    // ...and styled here, in the UI face, off the primary ink colour.
    expect(css).toMatch(/\.nn-nikai\s*\{[\s\S]*?font-family:\s*var\(--nn-font-ui\)/);
    expect(css).toMatch(/\.nn-nikai\s*\{[\s\S]*?color:\s*var\(--nn-text-primary\)/);
    // Display copy earns the serif; prose does not.
    expect(css).toContain('.nn-nikai-display');
    expect(css).toMatch(/\.nn-nikai-display\s*\{[\s\S]*?var\(--nn-font-display\)/);
    // Motion collapses.
    expect(css).toContain('prefers-reduced-motion');
  });

  it('puts the brand offset shadow on the primary action only', () => {
    const css = read('src/components/nikai/nikai.css');
    const primary = css.slice(css.indexOf('.nn-nikai-primary'), css.indexOf('.nn-nikai-primary:hover'));
    expect(primary).toContain('var(--nn-shadow-brand)');
    // And nowhere else: the offset is a signature, not a default.
    expect(css.match(/var\(--nn-shadow-brand\)/g)?.length).toBe(1);
  });
});
