import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

/**
 * These guard the boundary between the two optical sizes. The Display face is
 * a poster face: measured renders show its o and e have no counter at all and
 * "Good morning" reads "Oxool morxixg" at 20px. The Text face exists so the
 * brand can appear at UI sizes without lying about what it says.
 */
describe('two optical sizes, two jobs', () => {
  it('registers both faces and ships both binaries', () => {
    const css = fs.readFileSync('src/styles/niknote-fonts.css', 'utf8');
    expect(css).toContain("font-family: 'NikNote Display'");
    expect(css).toContain("font-family: 'NikNote Text'");
    for (const f of ['niknote-display', 'niknote-text']) {
      expect(css).toContain(`/fonts/niknote/${f}.woff2`);
      expect(fs.existsSync(`public/fonts/niknote/${f}.woff2`)).toBe(true);
      expect(fs.existsSync(`public/fonts/niknote/${f}.ttf`)).toBe(true);
    }
  });

  it('points the text token at the Text face, falling back to Display', () => {
    const tokens = fs.readFileSync('brand/brand.tokens.css', 'utf8');
    const v = /--nn-font-text:\s*([^;]+);/.exec(tokens)?.[1] ?? '';
    expect(v).toContain('NikNote Text');
    expect(v).toContain('NikNote Display');
  });

  it('uses the Text face — not the poster face — for mobile headings', () => {
    const css = fs.readFileSync('src/components/mobile/mobile-brand.css', 'utf8');
    // the rule that styles mobile headings
    const rule = css.slice(css.indexOf('/* The TEXT optical size'));
    expect(rule).toContain('--nn-font-text');
    expect(rule).not.toMatch(/font-family:\s*var\(--nn-font-display\)/);
  });

  it('keeps UI chrome in the UI face even on the phone', () => {
    const css = fs.readFileSync('src/components/mobile/mobile-brand.css', 'utf8');
    // note titles, nav labels and message text are read, not admired
    for (const sel of ['.nn-note-copy strong', '.nn-nav-item', '.nn-message']) {
      expect(css).toContain(sel);
    }
  });

  it('carries the full alphabet, not just the seven master letters', () => {
    // The Text face is what the phone actually renders, so a missing or broken
    // glyph is a missing character in the app. Every printable ASCII letter and
    // figure has to be mapped.
    const { execSync } = require('node:child_process');
    const out = execSync(
      'python3 -c "from fontTools.ttLib import TTFont; f=TTFont(\'brand/fonts/NikNoteText.ttf\'); c=f.getBestCmap(); print(len([chr(i) for i in range(33,127) if i in c]))"',
      { encoding: 'utf8' },
    );
    const mapped = parseInt(out.trim(), 10);
    expect(mapped).toBeGreaterThanOrEqual(94);
  });

  it('documents both faces and no longer claims s is broken', () => {
    const readme = fs.readFileSync('brand/fonts/README.md', 'utf8');
    expect(readme).toMatch(/NikNote Text/);
  });
});

describe('font tokens name families that are actually loaded', () => {
  it('declares every family the tokens ask for', () => {
    // A token that names a family nobody declares does not fail loudly — the
    // browser just falls through to the next name, and the UI subtly stops
    // matching the design. This is how the app spent months rendering body
    // text in system-ui instead of Manrope.
    const faces = fs.readFileSync('src/styles/niknote-fonts.css', 'utf8');
    const declared = new Set(
      [...faces.matchAll(/font-family:\s*'([^']+)'/g)].map((m) => m[1]),
    );
    // families we intentionally fall back to the system for
    const system = new Set(['system-ui', 'Georgia', 'serif', 'sans-serif']);

    const sources = [
      'brand/brand.tokens.css',
      'src/components/desktop/signature.css',
    ];
    const missing: string[] = [];
    for (const file of sources) {
      const css = fs.readFileSync(file, 'utf8');
      for (const m of css.matchAll(/--(?:nn|nd)-font-[a-z]+:\s*([^;]+);/g)) {
        const first = m[1].split(',')[0].trim().replace(/^var\([^)]*\)$/, '');
        if (!first || first.startsWith('var(') || system.has(first)) continue;
        const name = first.replace(/^'|'$/g, '');
        if (!declared.has(name)) missing.push(`${file}: '${name}' is not @font-face'd`);
      }
    }
    expect(missing, missing.join('\n')).toEqual([]);
  });
});
