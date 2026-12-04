/**
 * The approved phone home, pinned as a contract.
 *
 * These assertions read the two files a browser would read: the component that
 * decides what is on the screen, and the stylesheet that decides how it looks.
 * They exist because two classes of bug kept coming back:
 *
 *   1. A tile rendered dark-on-dark. The cause was colour assigned by
 *      nth-child while only some indices were themed. The test below asserts
 *      that every tile fill has a matching pair of {background, colour} in the
 *      same rule, and that each has its own offset shadow.
 *   2. A screen that quietly drifted from the approved reference — six actions
 *      where the drawing had four, a sliding pill under a raised FAB.
 *
 * A DOM test would only prove that the markup compiles. The failure modes were
 * visual, so the assertions are about the rules that produce the visuals.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dailySpend } from '@/lib/trackers';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const home = () => read('src/components/mobile/MobileExperience.tsx');
const css = () => read('src/components/mobile/mobile-brand.css');
const cards = () => read('src/components/mobile/MobileTrackerCards.tsx');
const nav = () => read('src/components/mobile/MobilePrimitives.tsx');

describe('phone home — the four action tiles', () => {
  it('offers exactly the four actions the reference draws', () => {
    const meta = home().slice(home().indexOf('nn-quick-actions'), home().indexOf('nn-quick-actions') + 1600);
    expect(meta).toContain("'Add expense'");
    expect(meta).toContain("'Track habit'");
    expect(meta).toContain("'Review day'");
    expect(meta).toContain("'Journal note'");
    // Six cheap-looking tiles was the thing the reference replaced.
    expect((meta.match(/label:/g) || []).length).toBe(4);
  });

  it('gives every tile a fill, a matching ink, and an offset shadow', () => {
    const sheet = css();
    const fills = ['nth-child(4n + 1)', 'nth-child(4n + 2)', 'nth-child(4n + 3)', 'nth-child(4n + 4)'];
    for (const nth of fills) {
      const at = sheet.indexOf(`.nn-mobile .nn-quick:${nth}`);
      expect(at, `missing rule for ${nth}`).toBeGreaterThan(-1);
      const rule = sheet.slice(at, sheet.indexOf('}', at));
      // Both halves of the pair must be in the same rule: a background without
      // a colour is exactly how dark-on-dark shipped.
      expect(rule, `${nth} needs a background`).toMatch(/background:/);
      expect(rule, `${nth} needs an ink colour`).toMatch(/color:/);
      expect(rule, `${nth} needs an offset shadow`).toMatch(/box-shadow:\s*\d+px\s+\d+px\s+0/);
    }
  });

  it('never paints a tile with a colour that is not one of the brand four', () => {
    const sheet = css();
    const block = sheet.slice(sheet.indexOf('/* ---------- the four tiles ---------- */'), sheet.indexOf('/* ---------- tracker cards'));
    // The tile's own fill (the shorthand on .nn-quick, and the four nth-child
    // rules). The icon well is a translucent white disc on top of the fill, so
    // it is deliberately not in this list — it is not a fifth colour.
    // Only declarations that are the tile's own fill: two-space indent, and
    // not the icon well's !important translucent disc.
    const fills = [...block.matchAll(/^\s{2}background:\s*(var\([^;]+);$/gm)].map((m) => m[1].trim());
    expect(fills.length).toBeGreaterThanOrEqual(4);
    for (const bg of fills) {
      expect(bg).toMatch(/var\(--nn-(blue|coral|yellow|ivory|tile-ink)/);
    }
  });

  it('is a 2x2 grid, not a spreadsheet of six', () => {
    const sheet = css();
    // The concept block's definition, not any narrow-screen override.
    const at = sheet.indexOf('.nn-mobile .nn-quick-actions {', sheet.indexOf('/* ---------- the four tiles ---------- */'));
    const rule = sheet.slice(at, sheet.indexOf('}', at));
    expect(rule).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)/);
  });
});

describe('tiles stay readable in both themes', () => {
  it('does not paint a fill with the text token that the dark theme inverts', () => {
    const sheet = css();
    const block = sheet.slice(sheet.indexOf('/* ---------- the four tiles ---------- */'), sheet.indexOf('/* ---------- tracker cards'));

    // This is the bug that shipped: --nn-ink is #100C0A by day and #f1f3f7 at
    // night, so an "ink" tile keyed to it turned white on white at night.
    const fills = [...block.matchAll(/^\s{2}background:\s*(var\([^;]+);$/gm)].map((m) => m[1]);
    const bad = fills.filter((f) => /var\(--nn-ink\b/.test(f));
    expect(bad, `a tile fill must never come from --nn-ink: ${bad.join(', ')}`).toEqual([]);
  });

  it('defines a theme-stable tile ink and uses it for the ink tile', () => {
    const sheet = css();
    expect(sheet).toMatch(/\.nn-mobile \{[^}]*--nn-tile-ink:\s*#100C0A/s);
    const at = sheet.indexOf('.nn-mobile .nn-quick:nth-child(4n + 4) {');
    const rule = sheet.slice(at, sheet.indexOf('}', at));
    expect(rule).toContain('var(--nn-tile-ink)');
    // …and its label keeps a light ink in both themes.
    expect(rule).toContain('var(--nn-ivory');
  });

  it('keeps a legible label colour on all four fills, day and night', () => {
    const sheet = css();
    const expectations: [string, string][] = [
      ['4n + 1', '#fff'],
      ['4n + 2', '#fff'],
      ['4n + 3', 'var(--nn-tile-ink)'],
      ['4n + 4', 'var(--nn-ivory'],
    ];
    for (const [nth, ink] of expectations) {
      const at = sheet.indexOf(`.nn-mobile .nn-quick:nth-child(${nth}) {`);
      expect(at, nth).toBeGreaterThan(-1);
      const rule = sheet.slice(at, sheet.indexOf('}', at));
      expect(rule, `${nth} label ink`).toContain(`color: ${ink}`);
    }
  });
});

describe('phone home — hero', () => {
  it('draws the plant as line art rather than shipping a photograph', () => {
    expect(home()).toContain('nn-hero-doodle');
    // The old hero used a raster brand photo; the reference's card is flat.
    expect(home()).not.toContain("src=\"/images/brand/niknote-write-it-down.png\"\n                alt=\"\"\n                aria-hidden=\"true\"\n              />\n              </section>");
  });

  it('underlines the greeting with a stroke, not a highlight block', () => {
    const sheet = css();
    const at = sheet.indexOf('.nn-mobile .nn-hero-copy h1 span::after');
    expect(at).toBeGreaterThan(-1);
    const rule = sheet.slice(at, sheet.indexOf('}', at));
    expect(rule).toContain('var(--nn-yellow');
    expect(rule).toMatch(/height:\s*5px/);
    expect(rule).toMatch(/rotate\(/);
  });
});

describe('phone home — the two tracker cards', () => {
  it('charts the week from real rows, never from a hard-coded series', () => {
    const source = cards();
    expect(source).toContain('dailySpend');
    expect(source).toMatch(/week\.map\(/);
    // Bars must be laid out from the data, so no literal heights in the markup.
    expect(source).not.toMatch(/height:\s*`\$\{\d+\}%`/);
  });

  it('shows the habit ring as a real percentage', () => {
    const source = cards();
    expect(source).toMatch(/nn-tracker-ring/);
    expect(source).toMatch(/\{pct\?\.?\}?%|pctLabel\}%/);
    expect(source).toContain('--nn-ring-pct');
  });

  it('renders the ring as a conic gradient sized from the inline custom property', () => {
    const sheet = css();
    const at = sheet.indexOf('.nn-mobile .nn-tracker-ring {');
    const rule = sheet.slice(at, sheet.indexOf('}', at));
    expect(rule).toMatch(/conic-gradient\(/);
    expect(rule).toMatch(/var\(--nn-ring-pct/);
  });
});

describe('bottom navigation', () => {
  it('is the reference’s five destinations in the reference’s order', () => {
    const source = nav();
    const ids = [...source.matchAll(/\{ id: '(\w+)', label: '([^']+)'/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(ids).toEqual(['home:Home', 'track:Track', 'create:Create', 'notes:Notes', 'profile:Profile']);
  });

  it('uses a dot for the current page instead of a sliding highlight', () => {
    expect(css()).toContain('.nn-mobile .nn-nav-item.nn-active::after');
    expect(css()).not.toContain('.nn-nav-highlight');
  });

  it('makes Create a coral disc, not a blue gradient square', () => {
    const sheet = css();
    const at = sheet.indexOf('.nn-mobile .nn-navigation .nn-create {');
    const rule = sheet.slice(at, sheet.indexOf('}', at));
    expect(rule).toContain('var(--nn-coral');
    expect(rule).toMatch(/border-radius:\s*50%/);
  });
});

describe('dailySpend — the series behind the chart', () => {
  const today = new Date(2026, 10, 28); // 28 Nov 2026

  it('returns one bucket per day, oldest first, including empty days', () => {
    const week = dailySpend([], 7, today);
    expect(week).toHaveLength(7);
    expect(week[0].day).toBe('2026-11-22');
    expect(week[6].day).toBe('2026-11-28');
    expect(week.every((d) => d.total === 0)).toBe(true);
  });

  it('sums expenses per day and ignores income and other months', () => {
    const week = dailySpend(
      [
        { kind: 'expense', amount: '120.50', occurred_on: '2026-11-28' },
        { kind: 'expense', amount: 80, occurred_on: '2026-11-28' },
        { kind: 'income', amount: 5000, occurred_on: '2026-11-28' },
        { kind: 'expense', amount: 40, occurred_on: '2026-11-26' },
        { kind: 'expense', amount: 999, occurred_on: '2026-10-30' },
      ],
      7,
      today,
    );
    expect(week.find((d) => d.day === '2026-11-28')?.total).toBe(200.5);
    expect(week.find((d) => d.day === '2026-11-26')?.total).toBe(40);
    expect(week.reduce((sum, d) => sum + d.total, 0)).toBe(240.5);
  });

  it('handles a day with no rows without dropping the bucket', () => {
    const week = dailySpend([{ kind: 'expense', amount: 10, occurred_on: '2026-11-22' }], 7, today);
    expect(week).toHaveLength(7);
    expect(week[1].total).toBe(0);
    expect(week[0].total).toBe(10);
  });
});
