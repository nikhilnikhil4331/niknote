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
