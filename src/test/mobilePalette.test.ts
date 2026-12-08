import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/components/mobile/mobile-brand.css', 'utf8');
const sheet = css.slice(css.indexOf('.nn-mobile {\n  --nn-ground'));

/**
 * The phone skin was cream on cream.
 *
 * Every surface — shell, cards, nav, editor — was a shade of off-white, so no
 * amount of card styling could make a note stand out from the ground it sat
 * on, and the selected nav label was `--nn-ink` (near-black) on that pale
 * ground, which happened to work. When the shell became charcoal, the same
 * rule produced black text on a black bar.
 *
 * These assertions describe the shape of the palette rather than its hex
 * values: a ground, a card, and text for each that is not the same colour.
 */
describe('the phone has a palette with contrast in it', () => {
  it('defines a ground and a card that are different colours', () => {
    const ground = /--nn-ground:\s*(#[0-9A-Fa-f]{3,8})/.exec(sheet);
    const card = /--nn-card:\s*(#[0-9A-Fa-f]{3,8})/.exec(sheet);
    expect(ground?.[1]).toBeTruthy();
    expect(card?.[1]).toBeTruthy();
    expect(ground![1].toLowerCase()).not.toBe(card![1].toLowerCase());
  });

  it('has text colours for both surfaces', () => {
    expect(sheet).toMatch(/--nn-on-ground:\s*#/);
    expect(sheet).toMatch(/--nn-on-card:\s*#/);
  });

  it('never paints a nav label in ink on the dark ground', () => {
    // the specific regression: selected tab was --nn-ink on charcoal
    const navRule = /\.nn-mobile \.nn-nav-item\.nn-active \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(navRule).not.toContain('--nn-ink');
  });

  it('keeps the note card and its text on the same side of the contrast', () => {
    const noteText = /\.nn-note-copy strong \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(noteText).toContain('--nn-on-card');
  });

  it('the editor stays paper, because you write on paper', () => {
    const editor = /\.nn-mobile\.nn-editor-root \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(editor).toContain('--nn-card');
  });

  it('the coral corner tab exists and is the accent, not a border', () => {
    const tab = /\.nn-note::before \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(tab).toContain('background');
    expect(tab).toMatch(/border-bottom-right-radius/);
  });

  it('the writing surface is ruled rather than blank', () => {
    const canvas = /\.nn-mobile \.nn-editor-canvas \{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(canvas).toMatch(/repeating-linear-gradient/);
  });
});
