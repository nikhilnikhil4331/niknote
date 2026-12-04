import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import {
  BrandLockup,
  BrandWordmark,
  MARK_ASPECT_RATIO,
  WORDMARK_FLOOR,
  wordmarkWidth,
} from '@/components/brand/BrandMark';
import { WORDMARK_ASPECT, WORDMARK_INK, WORDMARK_PATHS } from '@/components/brand/wordmarkPaths';

/**
 * THE WORDMARK IS ARTWORK, NOT TYPE.
 *
 * These tests used to assert `font-size` on a <span> — the logo was typed in a
 * font cut from the same drawing. That is exactly what broke: the master is one
 * connected logotype, so slicing it into glyphs produced a k shaped like an
 * arrow and an o with no counter, and the word set as "NikNate".
 *
 * The contract is now that the wordmark renders the traced paths. So what the
 * tests pin is the artwork: its geometry, its legibility floor, and the fact
 * that no font is involved.
 */
describe('the wordmark is the logo artwork, drawn as vector paths', () => {
  it('renders every traced path, not a string of text', () => {
    const { container } = render(<BrandWordmark />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();

    const paths = svg!.querySelectorAll('path');
    expect(paths.length).toBe(WORDMARK_PATHS.length);
    expect(paths.length).toBeGreaterThan(0);

    // No text node anywhere: a wordmark that contains the characters "NikNote"
    // has been typeset again, which is the bug this file exists to prevent.
    expect(container.textContent).toBe('');
    expect(svg!.querySelector('text')).toBeNull();
  });

  it('crops to the ink box so the lockup has no phantom padding', () => {
    const { container } = render(<BrandWordmark />);
    const svg = container.querySelector('svg')!;
    // The ink box, not the 0 0 1593 405 viewBox the trace carries: 38 units of
    // empty space on the left would push the symbol away from the lettering.
    expect(svg.getAttribute('viewBox')).toBe(
      `${WORDMARK_INK.x} ${WORDMARK_INK.y} ${WORDMARK_INK.width} ${WORDMARK_INK.height}`,
    );
  });

  it('punches the counters — o and e are not ink blots', () => {
    // fill-rule is what makes the holes in the o and e render as holes. Without
    // it the bowls fill solid, which is how the old font shipped.
    const { container } = render(<BrandWordmark />);
    const paths = [...container.querySelectorAll('path')];
    expect(paths.every((p) => p.getAttribute('fill-rule') === 'evenodd')).toBe(true);
  });

  it('keeps the drawing’s own aspect ratio at every size', () => {
    for (const size of [18, 24, 30, 60, 120]) {
      const { container } = render(<BrandWordmark size={size} />);
      const svg = container.querySelector('svg')!;
      const w = Number(svg.getAttribute('width'));
      const h = Number(svg.getAttribute('height'));
      // A logo that can be stretched is a logo that will be stretched.
      expect(w / h).toBeCloseTo(WORDMARK_ASPECT, 6);
      expect(wordmarkWidth(size) / h).toBeCloseTo(WORDMARK_ASPECT, 6);
    }
  });

  it('never renders the lettering below the floor, whatever a caller asks', () => {
    const { container } = render(<BrandWordmark size={4} />);
    const svg = container.querySelector('svg')!;
    // 4px lettering is a smear; the floor wins over the caller.
    expect(Number(svg.getAttribute('height'))).toBe(WORDMARK_FLOOR);
  });

  it('takes the theme ink, so the same drawing works on paper and on dark', () => {
    const light = render(<BrandWordmark />).container.querySelector('svg')!;
    expect(light.getAttribute('fill')).toContain('--nn-ink');

    const dark = render(<BrandWordmark onDark />).container.querySelector('svg')!;
    expect(dark.getAttribute('fill')).toContain('--nn-dark-ink');
  });

  it('is decorative beside the mark and named when it stands alone', () => {
    const decorative = render(<BrandWordmark />).container.querySelector('svg')!;
    expect(decorative.getAttribute('aria-hidden')).toBe('true');
    expect(decorative.getAttribute('aria-label')).toBeNull();

    const alone = render(<BrandWordmark title="NikNote" />).container.querySelector('svg')!;
    expect(alone.getAttribute('role')).toBe('img');
    expect(alone.getAttribute('aria-label')).toBe('NikNote');
    expect(alone.querySelector('title')?.textContent).toBe('NikNote');
  });
});

describe('the lockup matches the two drawings on cap height', () => {
  it('sizes the lettering from the symbol, not the other way round', () => {
    const { container } = render(<BrandLockup size={60} />);
    const [mark, wordmark] = [...container.querySelectorAll('svg')];
    expect(Number(mark.getAttribute('height'))).toBe(60);
    // The disc is 1.35x the lettering's cap height in the master artwork.
    expect(Number(wordmark.getAttribute('height'))).toBe(Math.round(60 / 1.35));
  });

  it('holds the lettering at its floor in a small sidebar', () => {
    const { container } = render(<BrandLockup size={26} />);
    const [, wordmark] = [...container.querySelectorAll('svg')];
    // The sidebar asks for a 26px symbol; 26/1.35 would put the lettering at
    // 19px, which needs a really good dry eye to read.
    expect(Number(wordmark.getAttribute('height'))).toBeGreaterThanOrEqual(WORDMARK_FLOOR);
  });

  it('never draws the symbol smaller than the lettering floor either', () => {
    const { container } = render(<BrandLockup size={8} />);
    const [mark] = [...container.querySelectorAll('svg')];
    expect(Number(mark.getAttribute('height'))).toBeGreaterThanOrEqual(WORDMARK_FLOOR);
  });

  it('drops the wordmark but keeps the mark when asked for the symbol alone', () => {
    const { container } = render(<BrandLockup size={60} wordmark={false} />);
    expect(container.querySelectorAll('svg').length).toBe(1);
    expect(container.textContent).toBe('');
  });

  it('paints the lettering for the theme it is shown on', () => {
    const { container } = render(<BrandLockup onDark />);
    const [, wordmark] = [...container.querySelectorAll('svg')];
    expect(wordmark.getAttribute('fill')).toContain('--nn-dark-ink');
  });
});

describe('the artwork module is generated, and cannot drift', () => {
  it('exposes the aspect ratio the layout maths depends on', () => {
    expect(WORDMARK_ASPECT).toBeCloseTo(MARK_ASPECT_RATIO, 6);
  });

  it('carries four sub-paths: e, n+o, t, N+i+k', () => {
    // The master's white space only exists between k and n, so the trace could
    // only ever produce these four masses. A fifth means someone redrew it.
    expect(WORDMARK_PATHS.length).toBe(4);
    for (const d of WORDMARK_PATHS) {
      expect(d.startsWith('M')).toBe(true);
      expect(d.length).toBeGreaterThan(200);
    }
  });

  it('is regenerated from the same SVG the site ships', async () => {
    const fs = await import('node:fs');
    const svg = fs.readFileSync('brand/logos/niknote-wordmark.svg', 'utf8');
    const fromDisk = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
    // If these differ, someone edited one and not the other. Run
    // `node scripts/sync-brand-wordmark.mjs`.
    expect(WORDMARK_PATHS).toEqual(fromDisk);
  });
});
