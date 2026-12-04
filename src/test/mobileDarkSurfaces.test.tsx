import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Mobile dark theme: no surface may keep a light palette.
 *
 * The complaint was "some parts are too dark" on the phone. The cause was the
 * opposite of what it looked like: the *page* went dark while individual
 * cards kept their light colours, so text that had switched to ivory landed on
 * a card that was still near-white, and text that had not switched landed on
 * near-black. Those cards are the dark patches.
 *
 * jsdom cannot resolve `var()` against a `[data-theme]` ancestor, so this test
 * reads the stylesheet the way the browser does: every rule that paints a
 * surface inside `.nn-mobile` must use a token, or the dark block must override
 * it. A hard-coded light value with no dark override is the bug.
 */

const css = readFileSync('src/components/mobile/mobile-brand.css', 'utf8');

/** Body of the rule whose selector contains `selector`, first match. */
function rule(selectorIncludes: string): string {
  const re = new RegExp(`([^{}]*${selectorIncludes.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^{}]*)\\{([^}]*)\\}`, 'g');
  const m = re.exec(css);
  return m ? m[2] : '';
}

describe('mobile dark theme', () => {
  it('redefines every surface token it uses', () => {
    const dark = rule('.nn-mobile[data-theme=dark]');
    expect(dark).toContain('--nn-surface');
    expect(dark).toContain('--nn-border');
    expect(dark).toContain('--nn-text');
    expect(dark).toContain('--nn-muted');
  });

  it('does not paint a tracker card with a literal light colour', () => {
    const tracker = rule('.nn-mobile .nn-tracker {');
    // these cards were #FFFFFF via a fallback, which dark mode never overrode
    expect(tracker).not.toMatch(/background:\s*#fff/i);
    expect(tracker).not.toMatch(/background:\s*white/i);
  });

  it('gives the tracker card itself a night surface', () => {
    // The card is ivory by day. At night it must not stay near-white while its
    // label follows --nn-text to ivory: that is ivory on ivory.
    expect(css).toMatch(/\[data-theme=["']?dark["']?\][^{]*\.nn-tracker\s*\{[^}]*background:\s*#1b2233/);
  });

  it('paints the ring hollow in the card’s night surface, not in ivory', () => {
    // The conic ring is a coloured arc with a surface-coloured disc punched
    // out of its middle. If that disc stays ivory on a dark card, the ring
    // reads as a solid dot.
    expect(css).toMatch(/\[data-theme=["']?dark["']?\][^{]*\.nn-tracker-ring::after\s*\{[^}]*background:\s*#1b2233/);
    expect(css).toMatch(/\[data-theme=["']?dark["']?\][^{]*\.nn-tracker-ring\s*\{[^}]*background-color/);
  });

  it('keeps the hero readable on blue in both themes', () => {
    // the hero is the brand blue at full strength in dark mode too, so its text
    // must stay white rather than following --nn-text to ivory-on-blue
    const heroTitle = rule('.nn-mobile .nn-hero-copy h1');
    expect(heroTitle).toMatch(/color:\s*#fff/i);
  });
});

describe('mobile dark theme — cascade', () => {
  /**
   * Later rules win in CSS. Appending a night block is exactly how a fix
   * silently undoes an earlier one, and it looks fine in a diff. These check
   * the specific collisions that happened while writing it.
   */
  it('does not give the flat hero a second, decorative night treatment', () => {
    // The hero is one flat brand blue in both themes. A night gradient behind
    // the same white type would make the card look muddy rather than calm.
    expect(css).not.toMatch(/\[data-theme="dark"\]\s+\.nn-dashboard-hero\s*\{[^}]*linear-gradient/);
  });

  it('gives every tile a night shadow that stays visible on the dark page', () => {
    expect(css).toMatch(/\[data-theme="dark"\]\s+\.nn-quick\s*\{[^}]*box-shadow/);
  });

  it('keeps every night rule inside the mobile scope', () => {
    // a dark rule without .nn-mobile would repaint desktop cards too
    const loose = css.split('\n').filter((l) => l.includes('[data-theme="dark"]') && l.trim().endsWith('{') && !l.includes('.nn-mobile'));
    expect(loose).toEqual([]);
  });
});
