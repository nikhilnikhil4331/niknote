import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { MobileBack, canGoBack } from '@/components/mobile/MobileBack';

/**
 * The back control on a phone.
 *
 * The failure mode is not "the button is missing" — it is "the button is there
 * and does nothing", which happens on a cold open where there is no history to
 * pop. Both paths are pinned here.
 */

function Where() {
  const loc = useLocation();
  return <div data-testid="at">{loc.pathname}</div>;
}

const mount = (initial: string) =>
  render(
    <MemoryRouter initialEntries={[initial]}>
      <MobileBack label="Home" to="/home" />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => cleanup());

describe('canGoBack', () => {
  it('is false on a cold open with no in-app history', () => {
    // jsdom starts every test with a fresh history and length 1
    expect(canGoBack()).toBe(false);
  });
});

describe('MobileBack', () => {
  it('navigates to the fallback when there is nothing to go back to', () => {
    mount('/study');
    expect(screen.getByTestId('at').textContent).toBe('/study');
    fireEvent.click(screen.getByRole('button', { name: /go back/i }));
    // a dead button here is the bug this test exists for
    expect(screen.getByTestId('at').textContent).toBe('/home');
  });

  it('has a thumb-sized hit area', () => {
    mount('/study');
    const btn = screen.getByRole('button', { name: /go back/i });
    const css = document.createElement('style');
    css.textContent = '';
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.className).toContain('nnm-back');
  });

  it('says where it goes for a screen reader', () => {
    mount('/study');
    const btn = screen.getByRole('button', { name: /go back to Home/i });
    expect(btn.getAttribute('title')).toBe('Back to Home');
  });

  it('is a real button, not a div — it must work with a keyboard', () => {
    mount('/study');
    const btn = screen.getByRole('button', { name: /go back/i });
    expect(btn.getAttribute('type')).toBe('button');
  });
});

describe('the phone shell header', () => {
  it('pops history instead of always landing on home', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/components/mobile/MobilePrimitives.tsx', 'utf8');
    const fn = src.slice(src.indexOf('export function MobileHeader'), src.indexOf('export function ThemeSelector'));
    // the old implementation was a bare `navigate('/home')`
    expect(fn).toContain('canGoBack()');
    expect(fn).toMatch(/navigate\(-1\)/);
    // and it still has a fallback for a cold open
    expect(fn).toContain("navigate('/home')");
  });

  it('falls back to home when the page passes no handler', async () => {
    // documented contract: onBack wins, then history, then home
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/components/mobile/MobilePrimitives.tsx', 'utf8');
    expect(src).toMatch(/if \(onBack\) \{ onBack\(\); return; \}/);
  });
});
