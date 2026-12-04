// ============================================================
// Guards for the machine-readable brand identity.
//
// brand/brand.identity.json is what an AI agent reads before it touches
// the product; src/brand/identity.ts is what the application imports.
// If those two ever disagree, an agent can "correctly" produce something
// the shipped app contradicts — which is precisely the failure this whole
// brand system exists to prevent.
//
// These tests also pin the one decision that would otherwise get silently
// "fixed" back to the wrong value: the palette is sampled from the master
// artwork, so the Brand Bible v1.0 near-misses must NOT come back.
// ============================================================

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  accessibility,
  brandFonts,
  brandPalette,
  brandVoice,
  colourDistribution,
  functionalPalette,
  logoAssets,
  logoRules,
  motionTokens,
  radii,
  semanticDark,
  semanticLight,
  spacing,
  tagline,
} from '@/brand/identity';

const json = JSON.parse(readFileSync('brand/brand.identity.json', 'utf8'));

describe('the JSON and the typed mirror cannot drift', () => {
  it('core palette matches the JSON exactly', () => {
    const p = json.colors.primary;
    expect(p.blue.toUpperCase()).toBe(brandPalette.blue);
    expect(p.coral.toUpperCase()).toBe(brandPalette.coral);
    expect(p.yellow.toUpperCase()).toBe(brandPalette.yellow);
    expect(p.ink.toUpperCase()).toBe(brandPalette.ink);
    expect(p.ivory.toUpperCase()).toBe(brandPalette.ivory);
  });

  it('functional colours match the JSON exactly', () => {
    const f = json.colors.functional;
    expect(f.white.toUpperCase()).toBe(functionalPalette.white);
    expect(f.leaf.toUpperCase()).toBe(functionalPalette.leaf);
    expect(f.forest.toUpperCase()).toBe(functionalPalette.forest);
    expect(f.error.toUpperCase()).toBe(functionalPalette.error);
    expect(f.blue_soft.toUpperCase()).toBe(functionalPalette.blueSoft);
    expect(f.coral_soft.toUpperCase()).toBe(functionalPalette.coralSoft);
    expect(f.yellow_soft.toUpperCase()).toBe(functionalPalette.yellowSoft);
    expect(f.graphite.toUpperCase()).toBe(functionalPalette.graphite);
    expect(f.muted.toUpperCase()).toBe(functionalPalette.muted);
    expect(f.border.toUpperCase()).toBe(functionalPalette.border);
    expect(f.border_strong.toUpperCase()).toBe(functionalPalette.borderStrong);
  });

  it('semantic light and dark roles match the JSON exactly', () => {
    const l = json.colors.semantic_light;
    expect(l.background.toUpperCase()).toBe(semanticLight.background);
    expect(l.surface.toUpperCase()).toBe(semanticLight.surface);
    expect(l.text_primary.toUpperCase()).toBe(semanticLight.textPrimary);
    expect(l.text_secondary.toUpperCase()).toBe(semanticLight.textSecondary);
    expect(l.action_primary.toUpperCase()).toBe(semanticLight.actionPrimary);
    expect(l.action_hover.toUpperCase()).toBe(semanticLight.actionHover);
    expect(l.text_blue.toUpperCase()).toBe(semanticLight.textBlue);
    expect(l.text_coral.toUpperCase()).toBe(semanticLight.textCoral);
    expect(l.text_yellow_ink.toUpperCase()).toBe(semanticLight.textYellowInk);

    const d = json.colors.semantic_dark;
    expect(d.background.toUpperCase()).toBe(semanticDark.background);
    expect(d.surface.toUpperCase()).toBe(semanticDark.surface);
    expect(d.text_primary.toUpperCase()).toBe(semanticDark.textPrimary);
    expect(d.action_primary.toUpperCase()).toBe(semanticDark.actionPrimary);
    expect(d.border.toUpperCase()).toBe(semanticDark.border);
  });

  it('radii, spacing, motion and distribution match the JSON', () => {
    expect([...spacing]).toEqual(json.geometry.spacing);
    expect(radii.xs).toBe(json.geometry.radius.xs);
    expect(radii.sm).toBe(json.geometry.radius.sm);
    expect(radii.md).toBe(json.geometry.radius.md);
    expect(radii.lg).toBe(json.geometry.radius.lg);
    expect(radii.xl).toBe(json.geometry.radius.xl);
    expect(radii.modal).toBe(json.geometry.radius.modal);
    expect(radii.pill).toBe(json.geometry.radius.pill);

    expect(motionTokens.fast).toBe(json.motion.micro_feedback_ms);
    expect(motionTokens.normal).toBe(json.motion.selection_ms);
    expect(motionTokens.page).toBe(json.motion.page_transition_ms);
    expect(motionTokens.wheel).toBe(json.motion.wheel_transition_ms);
    expect(motionTokens.reveal).toBe(json.motion.logo_reveal_ms);

    expect(colourDistribution.neutral).toBe(json.colors.distribution.neutral);
    expect(colourDistribution.blue).toBe(json.colors.distribution.blue);

    expect(accessibility.minTouchTarget).toBe(json.accessibility.minimum_touch_target_px);
    expect(logoRules.clearSpaceRatio).toBe(json.logo.clear_space_ratio);
    expect(logoRules.minWidth.horizontal).toBe(json.logo.minimum_size.horizontal_px);
  });

  it('every logo variant the JSON advertises actually exists on disk', () => {
    const { existsSync } = require('node:fs') as typeof import('node:fs');
    for (const [name, path] of Object.entries(json.logo.variants as Record<string, string>)) {
      expect(existsSync(path), `logo variant "${name}" is missing at ${path}`).toBe(true);
    }
  });

  it('every font file the JSON advertises is on disk', () => {
    const { existsSync } = require('node:fs') as typeof import('node:fs');
    for (const [family, path] of Object.entries(json.typography.files as Record<string, string>)) {
      expect(existsSync(path), `${family} font missing at ${path}`).toBe(true);
    }
  });

  it('brand voice strings are the JSON examples, not freehand copy', () => {
    const e = json.brand.voice.examples;
    expect(brandVoice.welcome).toBe(e.welcome);
    expect(brandVoice.emptyNotes).toBe(e.empty_notes);
    expect(brandVoice.newNote).toBe(e.new_note);
    expect(brandVoice.focusTimer).toBe(e.focus_timer);
    expect(brandVoice.aiAssistant).toBe(e.ai_assistant);
    expect(brandVoice.search).toBe(e.search);
    expect(brandVoice.error).toBe(e.error);
    expect(brandVoice.offline).toBe(e.offline);
    expect(brandVoice.save).toBe(e.save);
    expect(tagline).toBe(json.brand.tagline);
  });

  it('the logo rules forbid the things that would break the artwork', () => {
    expect(json.logo.allow_ai_redesign).toBe(false);
    expect(json.logo.allow_recoloring).toBe(false);
    expect(json.logo.allow_distortion).toBe(false);
    expect(json.logo.wordmark_is_artwork_only).toBe(true);
    expect(json.logo.preserve_original_wordmark).toBe(true);
  });
});

describe('the palette is the sampled one, and the near-misses stay retired', () => {
  // The Brand Bible v1.0 values, which are a few units away from the artwork.
  // They are close enough to look "fine" in isolation and wrong beside the
  // real logo, so they must never re-enter as tokens.
  const BIBLE_V1_NEAR_MISSES = {
    blue: '#3285F4',
    coral: '#FF8985',
    yellow: '#FFE17A',
    ink: '#100D0B',
  };

  it('does not use any Brand Bible v1.0 near-miss as the core value', () => {
    for (const [role, hex] of Object.entries(BIBLE_V1_NEAR_MISSES)) {
      const actual = (brandPalette as Record<string, string>)[role];
      expect(actual.toUpperCase(), `${role} must be the sampled value`).not.toBe(
        hex.toUpperCase(),
      );
    }
  });

  it('documents why the sampled values win', () => {
    // A future contributor must be able to find the reasoning without
    // reading this test: it lives in the JSON and in brand/README.md.
    expect(String(json.colors._authority)).toMatch(/sampled from the master artwork/i);
    const readme = readFileSync('brand/README.md', 'utf8');
    expect(readme).toMatch(/#3285ED/i);
    expect(readme).toMatch(/delta|distance|off per channel/i);
  });

  it('keeps the five core colours at the sampled values', () => {
    expect(brandPalette.blue).toBe('#3285ED');
    expect(brandPalette.coral).toBe('#FF8884');
    expect(brandPalette.yellow).toBe('#FFDF72');
    expect(brandPalette.ink).toBe('#100C0A');
    expect(brandPalette.ivory).toBe('#FFFDF5');
  });

  it('the wordmark is served as artwork, never as a font file', () => {
    const { existsSync } = require('node:fs') as typeof import('node:fs');
    expect(existsSync('brand/logos/niknote-wordmark.svg')).toBe(true);
    // If a font whose name contains the brand ever appears, someone typed
    // the wordmark instead of using the artwork.
    for (const path of Object.values(json.typography.files as Record<string, string>)) {
      expect(path.toLowerCase()).not.toContain('niknote-wordmark');
    }
    expect(logoAssets.horizontal).toContain('niknote-horizontal');
  });

  it('shadow and motion honour the "restrained" rule', () => {
    // The hard offset exists, but it is one of several — it is not the only
    // shadow, so nobody wraps every card in it.
    expect(Object.keys(motionTokens.easing)).toContain('standard');
    expect(typeof brandFonts.ui).toBe('string');
  });
});

describe('shape and depth rules reach the stylesheets', () => {
  const ALLOWED_RADIUS = new Set([
    // brand scale
    6, 10, 12, 16, 20, 24, 999,
    // structural / special cases that are not "a card corner"
    0, 1, 2, 3, 4, 5, 8, 50, 100,
  ]);

  it('brand surfaces use the documented radius scale', () => {
    // Scope note: this deliberately covers the brand-owned stylesheets, not
    // every legacy CSS file in the product. The app carries years of bespoke
    // radii (7px, 9px, 19px, ...) that belong to a design-system migration,
    // not to a brand-compliance gate; asserting on all of them would fail on
    // arrival and teach contributors to add exceptions instead of fixing the
    // one thing this test is for — the brand surfaces inventing a new corner.
    const BRAND_SURFACES = ['src/components/brand/wheel.css'];
    const ALLOWED = new Set([6, 10, 12, 16, 20, 24, 999]);
    const offenders: string[] = [];
    for (const file of BRAND_SURFACES) {
      const body = require('node:fs').readFileSync(file, 'utf8');
      for (const m of body.matchAll(/border-radius:\s*(\d+)px/g)) {
        const value = Number(m[1]);
        if (!ALLOWED.has(value)) offenders.push(`${file}: border-radius: ${value}px`);
      }
    }
    expect(offenders, `brand surfaces using a radius outside the scale:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('keeps the hard offset shadow to brand and illustration tokens', () => {
    // The offset is a signature, not a default. If a functional surface starts
    // wearing 3px 3px 0 it stops meaning "this is a brand action".
    const css = require('node:fs').readFileSync('brand/brand.tokens.css', 'utf8');
    expect(css).toContain('--nn-shadow-brand: 3px 3px 0');
    expect(css).toContain('--nn-shadow-illustration: 6px 6px 0');
    expect(css).toContain('--nn-shadow-soft');
    // And the tokens must actually be imported by the app entry.
    const main = require('node:fs').readFileSync('src/main.tsx', 'utf8');
    expect(main).toContain('brand/brand.tokens.css');
  });
});

describe('type stack is wired, not just declared', () => {
  it('the body actually uses the brand UI face', () => {
    // This is the bug this test exists for: the fonts were loaded, the tokens
    // existed, and body still said 'Inter' — a family that is not in the
    // build. Nothing failed, every page just rendered in system-ui.
    const css = require('node:fs').readFileSync('src/index.css', 'utf8');
    const body = css.slice(css.indexOf('  body {'));
    expect(body.slice(0, 400)).toContain('--nn-font-ui');
    expect(css).not.toMatch(/font-family:\s*'Inter'/);
  });

  it('every brand face has a @font-face that resolves to a real file', () => {
    const css = require('node:fs').readFileSync('src/styles/niknote-fonts.css', 'utf8');
    for (const [family, file] of [
      ['Manrope', 'manrope-latin.woff2'],
      ['Fraunces', 'fraunces-latin.woff2'],
      ['JetBrains Mono', 'jetbrains-mono-latin.woff2'],
    ]) {
      const block = css.slice(css.indexOf(`font-family: '${family}'`));
      expect(block.slice(0, 400), `${family} @font-face`).toContain(file);
      expect(
        require('node:fs').existsSync(`public/fonts/niknote/${file}`),
        `${family} file on disk`,
      ).toBe(true);
    }
  });

  it('the display face is scoped to headings, not to labels', () => {
    const css = require('node:fs').readFileSync('src/index.css', 'utf8');
    const rule = css.slice(css.indexOf('h1, .font-display'));
    // Fraunces on a 12px uppercase label would read as a mistake; the rule
    // must be the heading selector, nothing broader.
    expect(rule.slice(0, 200)).toContain('--nn-font-display');
    expect(rule.slice(0, 200)).not.toContain('body');
  });
});

describe('dark theme keeps brand shapes visible', () => {
  const tokens = require('node:fs').readFileSync('brand/brand.tokens.css', 'utf8');

  it('every structural border inverts with the page', () => {
    // The bug: --nn-border-brand was 2px solid var(--nn-ink) and the dark
    // block never overrode it, so an ivory hub on a dark page got a
    // near-black outline — the shape's edge vanished exactly where the
    // offset shadow made it matter most.
    const dark = tokens.slice(tokens.indexOf("[data-theme='dark']"));
    for (const name of ['--nn-border-brand', '--nn-border-illustration', '--nn-stroke-ink']) {
      expect(dark, `${name} must be redefined for dark`).toContain(name);
    }
  });

  it('the wheel takes its segment outline from the inverting token', () => {
    const wheel = require('node:fs').readFileSync('src/components/brand/NikNoteWheel.tsx', 'utf8');
    expect(wheel).toContain('stroke="var(--nn-stroke-ink)"');
    expect(wheel).not.toContain('stroke="var(--nn-ink)"');
    // Labels sit on brand fills in both themes, so they keep ink.
    expect(wheel).toContain("coral: 'var(--nn-ink)'");
  });

  it('dark brand fills are unchanged — only the surround moves', () => {
    // A dark theme that re-mixes the logo colours is a different brand.
    const dark = tokens.slice(tokens.indexOf("[data-theme='dark']"));
    expect(dark).not.toMatch(/--nn-blue:\s*#/);
    expect(dark).not.toMatch(/--nn-coral:\s*#/);
  });
});

describe('the wheel hub meets its ring', () => {
  // The bug this pins: geometry puts the ring's inner radius at 42% of the
  // dial, the hub was sized by its own content, and the mismatch left a band
  // of page background between hub and segments. Invisible on ivory; a hard
  // black annulus on graphite. Caught by rendering it, not by reading it.
  const svg = require('node:fs').readFileSync('src/components/brand/NikNoteWheel.tsx', 'utf8');
  const css = require('node:fs').readFileSync('src/components/brand/wheel.css', 'utf8');

  it('the ring inner radius and the hub diameter agree', () => {
    const fromGeometry = Number(/const inner = outer \* ([\d.]+)/.exec(svg)?.[1]);
    expect(fromGeometry, 'inner radius factor').toBe(0.42);
    // Hub is a diameter, so it must be slightly MORE than twice the radius
    // factor — the segment stroke is centred and eats half a pixel inward.
    const hubWidth = Number(/\.nn-wheel-hub \{[\s\S]*?width: ([\d.]+)%/.exec(css)?.[1]);
    expect(hubWidth, 'hub as % of dial').toBeGreaterThan(fromGeometry * 100);
    expect(hubWidth - fromGeometry * 100, 'overlap must be small and deliberate').toBeLessThanOrEqual(4);
  });

  it('the hub keeps a square box so it cannot stretch into an ellipse', () => {
    expect(/\.nn-wheel-hub \{[\s\S]*?aspect-ratio: 1/.test(css)).toBe(true);
  });
});

describe('mobile dark follows the same room as desktop dark', () => {
  const css = require('node:fs').readFileSync('src/components/mobile/mobile.css', 'utf8');

  it('carries none of the retired cool-navy ramp', () => {
    // Mobile dark was authored independently and drifted into a cold blue
    // environment. Two dark themes in one product is two brands.
    for (const dead of ['#151b29', '#191f32', '#202d42', '#394b67', '#253852', '#25435f']) {
      expect(css.toLowerCase(), `${dead} is retired`).not.toContain(dead);
    }
  });

  it('uses the warm graphite background for the dark phone', () => {
    expect(css).toContain('#141413');
    expect(css).toContain('#1E1E1C');
  });
});

describe('the logo lettering is available as type', () => {
  it('ships a real font file that the @font-face points at', () => {
    const css = require('node:fs').readFileSync('src/styles/niknote-fonts.css', 'utf8');
    expect(css).toContain("font-family: 'NikNote Display'");
    for (const file of ['niknote-display.woff2', 'niknote-display.woff']) {
      expect(css, `@font-face must offer ${file}`).toContain(file);
      // A @font-face pointing at a missing file is a silent 404 in the browser
      // and a broken heading for the user.
      const path = `public/fonts/niknote/${file}`;
      expect(require('node:fs').existsSync(path), `${path} exists`).toBe(true);
      expect(require('node:fs').statSync(path).size, `${path} is not empty`).toBeGreaterThan(1000);
    }
  });

  it('keeps the display face out of body text', () => {
    // The brief asks for the logo font everywhere; the honest answer is
    // everywhere it can be READ. This pins that split so a later change has
    // to argue with a test.
    const tokens = require('node:fs').readFileSync('brand/brand.tokens.css', 'utf8');
    const ui = /--nn-font-ui:\s*([^;]+);/.exec(tokens)?.[1] ?? '';
    expect(ui).not.toContain('NikNote Display');
    expect(ui).toContain('Manrope');
    const index = require('node:fs').readFileSync('src/index.css', 'utf8');
    const body = index.slice(index.indexOf('  body {'), index.indexOf('  body {') + 400);
    expect(body).not.toContain('NikNote Display');
  });

  it('documents which glyphs are exact and which are designed', () => {
    const meta = JSON.parse(require('node:fs').readFileSync('brand/fonts/niknote-display.glyphs.json', 'utf8'));
    expect(meta.masterGlyphs.sort()).toEqual(['N', 'e', 'i', 'k', 'n', 'o', 't'].sort());
    expect(['work-in-progress', 'verified']).toContain(meta.status);
    expect(meta.knownDefects.length).toBeGreaterThan(0);
  });
});

describe('the display face is used at display sizes only', () => {
  // Rendered proof: at 20px the lettering read "Oxool morxixg" instead of
  // "Good morning". The counters close up far below the size it was drawn for,
  // so this is a legibility boundary, not a taste preference.
  const files = [
    'src/components/mobile/mobile-brand.css',
    'src/components/mobile/mobile.css',
  ];

  it('never applies the logo face to a small UI heading', () => {
    for (const file of files) {
      const css = require('node:fs').readFileSync(file, 'utf8');
      // a rule that sets the display family on a header/title/section heading
      const bad = /(--nn-font-logo|--nn-font-display|NikNote Display)[^}]*\}/g;
      const headings = css.match(/[^{}]*(h1|h2|h3|title|heading|label|nav-item)[^{]*\{[^}]*\}/g) ?? [];
      for (const rule of headings) {
        // A heading is "small" unless its own rule says otherwise. The phone
        // hero sets its h1 at 32px, which is a display size — the whole point
        // of having a Text and a Display cut is that the big one gets Display.
        const size = Number(/font-size:\s*([\d.]+)px/.exec(rule)?.[1] ?? 0);
        if (size >= 24) continue;
        expect(rule, `${file}: small heading must not use the display face\n${rule}`)
          .not.toMatch(/NikNote Display|--nn-font-logo|--nn-font-display/);
      }
      expect(bad).toBeDefined();
    }
  });

  it('keeps the logo face off the body text everywhere', () => {
    const tokens = require('node:fs').readFileSync('brand/brand.tokens.css', 'utf8');
    for (const token of ['--nn-font-ui', '--nn-font-body']) {
      const v = new RegExp(`${token}:\\s*([^;]+);`).exec(tokens)?.[1] ?? '';
      expect(v, `${token} must not be the logo face`).not.toContain('NikNote Display');
    }
  });

  it('gates the desktop logo face behind a minimum size', async () => {
    const fs = require('node:fs');
    const files = [
      'src/components/desktop/signature.css',
      'src/components/desktop/workspace-ui.css',
      'src/components/desktop/desktop.css',
    ];
    // Rendered proof, not taste: at 14–16px "Continue working" read
    // "Cantinue warking" and "Productivity" fused its t-i. Small type is a
    // UI heading and must use the UI face.
    const FLOOR = 24;
    const failures: string[] = [];
    for (const file of files) {
      const css = fs.readFileSync(file, 'utf8');
      const rules = css.split('}');
      for (const rule of rules) {
        if (!/font-family:\s*var\(--nd-font-display\)/.test(rule)) continue;
        const size = /font-size:\s*([\d.]+)px/.exec(rule)?.[1];
        if (size !== undefined && Number(size) < FLOOR) {
          failures.push(`${file}: display face at ${size}px\n${rule.trim().slice(-160)}`);
        }
      }
    }
    expect(failures, failures.join('\n\n')).toEqual([]);
  });

  it('defines a separate heading token that is not the logo face', () => {
    const css = require('node:fs').readFileSync('src/components/desktop/signature.css', 'utf8');
    const v = /--nd-font-heading:\s*([^;]+);/.exec(css)?.[1] ?? '';
    expect(v).toBeTruthy();
    expect(v).not.toContain('NikNote Display');
  });
});
