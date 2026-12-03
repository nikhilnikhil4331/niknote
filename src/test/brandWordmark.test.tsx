import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { BrandLockup, BrandWordmark, WORDMARK_FLOOR } from '@/components/brand/BrandMark';

describe('the wordmark is never set below the size it can be read at', () => {
  it('clamps a caller that asks for something too small', () => {
    const { container } = render(<BrandWordmark size={12} />);
    const el = container.firstElementChild as HTMLElement;
    // 12px would render "NikN»te"; the clamp raises it to the floor
    expect(parseFloat(el.style.fontSize)).toBe(WORDMARK_FLOOR);
  });

  it('keeps the lettering at full size inside the header lockup', () => {
    // The sidebar lockup used to ask for 26px, which put the wordmark at 19px
    // and made the logo look like it had never changed. It must not regress.
    const { container } = render(<BrandLockup size={26} />);
    const wordmark = container.querySelector('span[style*="font-size"]') as HTMLElement;
    expect(parseFloat(wordmark.style.fontSize)).toBeGreaterThanOrEqual(WORDMARK_FLOOR);
  });

  it('lets the mark grow with the wordmark instead of shrinking it', () => {
    const { container } = render(<BrandLockup size={88} />);
    const wordmark = container.querySelector('span[style*="font-size"]') as HTMLElement;
    expect(parseFloat(wordmark.style.fontSize)).toBe(WORDMARK_FLOOR);
    // the standalone mark still honours a large explicit size
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('88');
  });

  it('drops the wordmark but keeps the mark when asked for the symbol alone', () => {
    const { container, getByRole } = render(<BrandLockup size={60} wordmark={false} />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.textContent).toBe('');
    expect(getByRole).toBeTruthy();
  });
});
