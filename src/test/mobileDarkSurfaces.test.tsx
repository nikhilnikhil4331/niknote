import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Mobile dark theme: one warm palette, and no card left behind.
 *
 * Two complaints produced this file, in order.
 *
 * 1. "Some parts are too dark." The cause was the opposite of what it looked
 *    like: the *page* went dark while individual cards kept their light
 *    colours, so text that had switched to ivory landed on a near-white card
 *    and text that had not switched landed on near-black. Those cards were the
 *    dark patches.
 *
 * 2. "The whole thing is far too black." That one was a second palette. This
 *    file used to declare its own dark theme — a cold navy (#151B29 body,
 *    #1B2233 cards, #263A5B rails) — on top of the warm graphite palette in
 *    mobile.css. The navy block came later in the cascade, so it won, and the
 *    phone's dark mode was a midnight-blue slab instead of a warm page.
 *
 * Both are cascade problems, and jsdom cannot resolve `var()` against a
 * `[data-theme]` ancestor, so these tests read the stylesheet the way a
 * browser would: which rules paint which surfaces, in what colour, and in what
 * order.
 */

const mobile = readFileSync('src/components/mobile/mobile.css', 'utf8');
const brand = readFileSync('src/components/mobile/mobile-brand.css', 'utf8');

/**
 * Colour literals that actually paint something.
 *
 * Comments are stripped first. The palette fix is documented in place — a
 * comment that says "this used to be #151B29" is a record of the bug, not a
 * recurrence of it, and a test that cannot tell the difference punishes the
 * explanation and leaves the code unexplained.
 */
function colourLiterals(source: string): string[] {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, ' ');
  return (withoutComments.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? []).map((c) =>
    c.toLowerCase(),
  );
}

/** Body of the rule whose selector contains `selector`, first match. */
function rule(source: string, selectorIncludes: string): string {
  const escaped = selectorIncludes.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`([^{}]*${escaped}[^{}]*)\\{([^}]*)\\}`, 'g');
  const m = re.exec(source);
  return m ? m[2] : '';
}

describe('mobile dark theme uses exactly one palette', () => {
  it('declares the dark tokens in mobile.css and nowhere else', () => {
    // THE ROOT CAUSE, PINNED. Two dark palettes in one product are two brands,
    // and the later one wins. mobile.css owns dark; every other mobile
    // stylesheet may override a single surface, never re-declare the theme.
    const dark = rule(mobile, '.nn-mobile[data-theme=dark]');
    expect(dark).toContain('--nn-surface');
    expect(dark).toContain('--nn-border');
    expect(dark).toContain('--nn-text');
    expect(dark).toContain('--nn-muted');

    // brand.css must not define a second set of dark tokens.
    expect(brand).not.toMatch(/\[data-theme=["']?dark["']?\]\s*\{[^}]*--nn-background\s*:/);
  });

  it('is warm graphite, not cold navy', () => {
    // The specific hues that made the phone look black-blue. Any of these
    // coming back means a second palette has crept in again.
    const coldHues = [
      '#151b29',
      '#191f32',
      '#1b2233',
      '#263a5b',
      '#171d2c',
      '#101827',
      '#202d42',
      '#253852',
      '#25435f',
      '#2a3450',
      '#242039',
    ];
    const both = colourLiterals(mobile + brand);
    const found = coldHues.filter((hue) => both.includes(hue));
    expect(found, 'cold blue-black colours reappeared in the mobile palette').toEqual([]);

    // And the actual body colour is the warm one.
    expect(mobile).toMatch(/linear-gradient\(145deg,#141413,#191918\)/i);
  });

  it('never uses cold blue borders on dark surfaces', () => {
    // The old navy block also rewrote borders to rgba(150,178,222,*), which is
    // what made every card outline look like ice. Dark borders are ivory at
    // low alpha.
    expect(mobile + brand).not.toMatch(/rgba\(\s*150\s*,\s*178\s*,\s*222/);
  });

  it('gives the tracker card a night surface in the warm palette', () => {
    // The card is ivory by day. At night it must not stay near-white while its
    // label follows --nn-text to ivory: that is ivory on ivory.
    const night = brand.match(
      /\[data-theme=["']?dark["']?\][^{]*\.nn-tracker\s*\{([^}]*)\}/,
    );
    expect(night, 'no night rule for .nn-tracker').toBeTruthy();
    expect(night![1]).toMatch(/background:\s*#1E1E1C/i);
  });

  it('paints the ring hollow in the card’s night surface, not in ivory', () => {
    // The conic ring is a coloured arc with a surface-coloured disc punched
    // out of its middle. If that disc stays ivory on a dark card, the ring
    // reads as a solid dot.
    const ring = brand.match(
      /\[data-theme=["']?dark["']?\][^{]*\.nn-tracker-ring::after\s*\{([^}]*)\}/,
    );
    expect(ring, 'no night rule for .nn-tracker-ring::after').toBeTruthy();
    expect(ring![1]).toMatch(/background:\s*#1E1E1C/i);
    expect(brand).toMatch(
      /\[data-theme=["']?dark["']?\][^{]*\.nn-tracker-ring\s*\{[^}]*background-color/,
    );
  });

  it('keeps the hero readable on blue in both themes', () => {
    // The hero is brand blue at full strength in dark mode too, so its text
    // must stay white rather than following --nn-text to ivory-on-blue.
    const heroTitle = rule(brand, '.nn-mobile .nn-hero-copy h1');
    expect(heroTitle).toMatch(/color:\s*#fff/i);
  });
});

describe('mobile dark theme — no surface left light, none turned to a void', () => {
  it('does not paint the tracker card with a literal light colour', () => {
    const tracker = rule(brand, '.nn-mobile .nn-tracker {');
    expect(tracker).not.toMatch(/background:\s*#fff/i);
    expect(tracker).not.toMatch(/background:\s*white/i);
  });

  it('does not use pure black for any dark surface', () => {
    // "Too black" is a real report, not a preference. A pure #000 panel kills
    // the paper feel and makes every ivory label vibrate. The darkest surface
    // in the product is #141413, and even that only appears as a gradient stop.
    const blacks = colourLiterals(mobile + brand).filter(
      (c) => c === '#000' || c === '#000000' || c === '#000000ff' || c === 'rgb(0,0,0)' || c === 'rgb(0, 0, 0)',
    );
    expect(blacks, 'pure black found in the mobile palette').toEqual([]);
  });

  it('keeps every night rule inside the mobile scope', () => {
    // A dark rule without .nn-mobile would repaint desktop cards too.
    const loose = brand
      .split('\n')
      .filter((l) => l.includes('[data-theme="dark"]') && l.trim().endsWith('{') && !l.includes('.nn-mobile'));
    expect(loose).toEqual([]);
  });

  it('does not give the flat hero a second, decorative night treatment', () => {
    // The hero is one flat brand blue in both themes. A night gradient behind
    // the same white type would make the card look muddy rather than calm.
    expect(brand).not.toMatch(/\[data-theme="dark"\]\s+\.nn-dashboard-hero\s*\{[^}]*linear-gradient/);
  });

  it('gives every tile a night shadow that stays visible on the dark page', () => {
    expect(brand).toMatch(/\[data-theme="dark"\]\s+\.nn-quick\s*\{[^}]*box-shadow/);
  });
});
