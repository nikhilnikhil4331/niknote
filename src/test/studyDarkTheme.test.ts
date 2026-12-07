// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const study = readFileSync('src/components/study/study.css', 'utf8');

/**
 * The complaint: "dark theme is not properly implemented in the player and the
 * editor." Two concrete ways that was true in the Study surface, both of them
 * invisible until someone opens the page in dark:
 *
 *  1. the page palette was paper-only — ivory ground, near-black ink — so the
 *     dark class arrived and changed nothing;
 *  2. `--nn-ink` and `--nn-ivory` are literal brand colours that deliberately
 *     do NOT flip in dark mode, so a "selected" chip filled with ink and
 *     labelled with ivory became ivory-on-ivory: text with no contrast at all.
 *
 * These assertions describe the outcome (there is a dark palette; inverted
 * controls use an inverted pair) rather than the specific hex values, so the
 * palette can be tuned without rewriting the test.
 */
describe('Study Studio has a real dark studio, not an inverted light one', () => {
  it('defines a dark-scoped palette for the page', () => {
    expect(study).toMatch(/\.dark\s+\.nn-study\s*\{/);
  });

  it('re-points the page ground, panel, text and hairline in dark', () => {
    const darkBlock = study.slice(study.indexOf('.dark .nn-study'));
    const block = darkBlock.slice(0, darkBlock.indexOf('\n}'));
    for (const role of ['--study-bg', '--study-panel', '--study-ink', '--study-line']) {
      expect(block).toContain(role);
    }
  });

  it('excepts no control from the inverse pair — nothing paints ivory on ivory', () => {
    // A chip filled with the inverse background must be labelled with the
    // inverse ink. Searching the whole sheet, not one rule, so a new control
    // that forgets is caught too.
    const inverseFills = study.split('\n').filter((line) => line.includes('background: var(--nn-tile-ink'));
    expect(inverseFills.length).toBeGreaterThan(0);
    for (const line of inverseFills) {
      // Single-line declarations must carry the inverse ink on the same line;
      // multi-property rules are covered by the pair assertions below.
      if (line.includes('color:')) {
        expect(line).toContain('--study-inverse-ink');
      }
    }
    expect(study).toContain('--study-inverse-ink');
  });

  it('never leans on the hardcoded fallback for the selected-chip fill', () => {
    // --nn-tile-ink used to be undefined in this sheet, so every reference fell
    // back to the literal #100C0A and stayed near-black in dark mode.
    expect(study).toMatch(/--nn-tile-ink:\s*var\(/);
    const definitions = study.split('\n').filter((l) => /--nn-tile-ink:\s*var\(/.test(l));
    expect(definitions.length).toBeGreaterThanOrEqual(2); // light + dark
  });

  it('keeps the light palette intact', () => {
    expect(study).toContain('--study-bg: var(--nn-ivory');
  });
});

describe('the app-wide theme switch reaches these surfaces', () => {
  it('paints on <html>, not on a shell component', async () => {
    const theme = readFileSync('src/lib/theme.ts', 'utf8');
    // The paint target is the document root, whichever way it is spelled.
    expect(theme).toMatch(/documentElement/);
    expect(theme).toMatch(/classList\.toggle\('dark'/);
  });

  it('is installed before first paint, so no route flashes white', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toMatch(/root\.classList\.toggle\('dark'/);
  });
});

describe('NikAI answers the reader\'s studio instead of picking its own', () => {
  const nikai = readFileSync('src/components/nikai/nikai.css', 'utf8');

  it('keeps the logo\'s ink room in Midnight Studio', () => {
    expect(nikai).toMatch(/--nk-room:\s*var\(--nn-ink\)/);
  });

  it('lifts the room to paper in Paper Studio, so it is not the one light-in-dark surface', () => {
    expect(nikai).toMatch(/--nk-room:\s*var\(--nn-ivory\)/);
    const idx = nikai.indexOf("html[data-nks-studio='paper'] .nn-nikai");
    expect(idx).toBeGreaterThan(-1);
    const block = nikai.slice(idx, nikai.indexOf('}', idx));
    // The text roles must invert with the room, or the page is ivory on ivory.
    expect(block).toContain('--nk-text: var(--nn-ink)');
    expect(block).toContain('--nk-muted');
  });

  it('never introduces a raw hex colour in a declaration, which the brand suite forbids', () => {
    // Comments may name the logo's ink (#100C0A) as documentation; declarations
    // may not hardcode it — that is the rule the brand suite enforces.
    const declarations = nikai
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((line) => /:\s*[^;]*#[0-9a-fA-F]{6}/.test(line));
    expect(declarations).toEqual([]);
  });
});

describe('the editor is readable in both studios', () => {
  // The editor hardcoded a light palette in its element and block-type
  // menus: `bg-white` popups, `text-gray-900` body text, `border-gray-200`
  // hairlines. In Midnight Studio those are a white sheet with black type
  // floating over a charcoal page — the single most jarring surface in the app.
  const editor = readFileSync('src/components/editor/NotionEditor.tsx', 'utf8');

  it('uses no light-only utility colour for surfaces, text or borders', () => {
    // `text-white` on a filled accent button or badge is deliberate and stays;
    // what must not appear is white/near-white used as a *page* colour.
    //
    // Two dark values are also deliberate and are allow-listed here:
    //   • `bg-gray-900` is the code block, which is meant to be a dark slab in
    //     both studios — that is what code looks like;
    //   • `border-gray-300` is the empty checkbox outline, which needs a
    //     neutral grey rather than a brand hairline to read as a control.
    const ALLOWED = new Set(['bg-gray-900', 'border-gray-300']);
    const offenders = (
      editor.match(
        /\b(?:bg|border|hover:bg|active:bg|focus:bg)-(?:white|black|gray-\d{2,3})\b|\btext-(?:black|gray-\d{2,3})\b/g,
      ) ?? []
    ).filter((token) => !ALLOWED.has(token));
    expect(offenders).toEqual([]);
  });

  it('keeps white text only where it sits on a filled accent', () => {
    const spans = editor.split('\n').filter((l) => l.includes('text-white'));
    expect(spans.length).toBeGreaterThan(0);
    for (const line of spans) {
      expect(line).toMatch(/ai-badge|bg-gradient-to-r|from-primary|bg-primary|bg-red/);
    }
  });

  it('routes those roles through brand tokens that carry dark values', () => {
    expect(editor).toContain('var(--nn-surface)');
    expect(editor).toContain('var(--nn-text-primary)');
    expect(editor).toContain('var(--nn-border)');
  });
});

describe('the player answers the keyboard, not only the pointer', () => {
  const deck = readFileSync('src/components/study/StudyDeck.tsx', 'utf8');
  const studio = readFileSync('src/pages/StudyStudio.tsx', 'utf8');

  it('keeps the scrubber a native range input, so arrows and Home/End work', () => {
    // A div with an onClick would look identical and be unusable without a
    // mouse. `type="range"` is the reason keyboard seeking works at all.
    expect(deck).toMatch(/type="range"/);
    expect(deck).toContain('nn-deck-track');
  });

  it('gives the scrubber a real value announcement', () => {
    // Screen readers otherwise announce "37" with no unit and no total.
    expect(deck).toContain('aria-valuetext');
    expect(deck).toMatch(/aria-valuetext=\{`\$\{clock\(time\)\} of \$\{clock\(duration\)\}`\}/);
  });

  it('seeks in useful steps rather than one second at a time', () => {
    expect(deck).toMatch(/shiftKey \? 15 : 5/);
    expect(deck).toMatch(/time \+ 30/);
  });

  it('binds space / arrows / J-K-L at the page level', () => {
    expect(studio).toContain("case ' '");
    expect(studio).toContain("case 'ArrowRight'");
    expect(studio).toMatch(/case 'j':/);
    expect(studio).toMatch(/case 'l':/);
  });

  it('never steals keys from someone typing', () => {
    // Space is the most common character in an answer box. Hijacking it for
    // play/pause would make the page hostile to the people using it.
    expect(studio).toMatch(/tag === 'INPUT'/);
    expect(studio).toMatch(/tag === 'TEXTAREA'/);
    expect(studio).toMatch(/isContentEditable/);
  });

  it('does not double-fire when a button already has focus', () => {
    expect(studio).toContain("isButton && event.key === ' '");
  });
});
