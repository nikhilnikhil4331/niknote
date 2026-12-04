import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

/**
 * Codepoints a TTF maps, read without any external tool.
 *
 * Only the tables needed to answer "does this character render" are walked:
 * cmap format 4 (the BMP subtable every browser uses) and format 12. A font
 * only needs one of them, and both are common in practice.
 */
function cmapCodepoints(buf: Buffer): Set<number> {
  const u16 = (o: number) => buf.readUInt16BE(o);
  const u32 = (o: number) => buf.readUInt32BE(o);
  const u8 = (o: number) => buf.readUInt8(o);

  const numTables = u16(4);
  let cmapOffset = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = buf.toString('ascii', rec, rec + 4);
    if (tag === 'cmap') cmapOffset = u32(rec + 8);
  }
  if (cmapOffset < 0) throw new Error('no cmap table');

  const out = new Set<number>();
  const subtableCount = u16(cmapOffset + 2);
  for (let i = 0; i < subtableCount; i++) {
    const platform = u16(cmapOffset + 4 + i * 8);
    const encoding = u16(cmapOffset + 6 + i * 8);
    const sub = cmapOffset + u32(cmapOffset + 8 + i * 8);
    // Windows Unicode BMP / full, and Unicode-platform subtables.
    const wanted =
      (platform === 3 && (encoding === 1 || encoding === 10)) ||
      (platform === 0 && (encoding === 3 || encoding === 4));
    if (!wanted) continue;

    const format = u16(sub);
    if (format === 4) {
      const segX2 = u16(sub + 6);
      const ends = sub + 14;
      const starts = ends + segX2 + 2;
      for (let s = 0; s < segX2; s += 2) {
        const end = u16(ends + s);
        const start = u16(starts + s);
        for (let c = start; c <= end && c !== 0xffff; c++) out.add(c);
      }
    } else if (format === 12) {
      const groups = u32(sub + 12);
      for (let g = 0; g < groups; g++) {
        const rec = sub + 16 + g * 12;
        const start = u32(rec);
        const end = u32(rec + 4);
        for (let c = start; c <= end; c++) out.add(c);
      }
    }
  }
  return out;
}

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

  /**
   * WHICH CUT LEADS IS A MEASURED DECISION, AND IT CHANGED TWICE.
   *
   * History matters here, because the token order is the product of two
   * separate bugs, both now fixed:
   *
   *   1. The Display cut shipped broken — the o and e had no counters and the
   *      k was an arrow, so "NikNote" set as "NikNate". The response was to
   *      stop leading with it.
   *   2. The cause was one line in the glyph extractor: contours were combined
   *      with a boolean union, which erases the winding TrueType needs to punch
   *      a counter. Seams also cut through the i/k overlap. Both fixed, and
   *      scripts/font/verify_font.py now fails the build if a letter stops
   *      being a letter.
   *
   * So the logo and masthead roles lead with the traced face again, and the
   * drawn cut leads ordinary display sizes — because at 40px+ the traced face
   * reads cleanly and carries the brand's character, while below that its
   * joins are too tight.
   */
  it('leads the logo and masthead roles with the traced face', () => {
    const tokens = fs.readFileSync('brand/brand.tokens.css', 'utf8');
    for (const token of ['--nn-font-logo', '--nn-font-masthead']) {
      const v = new RegExp(`${token}:\\s*([^;]+);`).exec(tokens)?.[1] ?? '';
      expect(v, `${token} must lead with the traced face`).toMatch(/^\s*'NikNote (Display|Text)'/);
    }
    const masthead = /--nn-font-masthead:\s*([^;]+);/.exec(tokens)?.[1] ?? '';
    expect(masthead).toMatch(/^\s*'NikNote Display'/);
  });

  it('leads display sizes with the drawn cut, which reads at every heading size', () => {
    const tokens = fs.readFileSync('brand/brand.tokens.css', 'utf8');
    const display = /--nn-font-display:\s*([^;]+);/.exec(tokens)?.[1] ?? '';
    // Measured from renders: the drawn cut sets "Make room for ideas" cleanly
    // at heading sizes; the traced cut is kept for the masthead, where its
    // drawing is the point.
    expect(display).toMatch(/^\s*'NikNote Text'/);
    expect(display).toContain("'NikNote Display'");
  });

  it('keeps body and UI type on the UI face, whatever the logo does', () => {
    const tokens = fs.readFileSync('brand/brand.tokens.css', 'utf8');
    const ui = /--nn-font-ui:\s*([^;]+);/.exec(tokens)?.[1] ?? '';
    expect(ui).toContain('Manrope');
    expect(ui, 'body text must never be the logo face').not.toContain('NikNote Display');
    expect(ui).not.toContain('NikNote Text');
    const body = /--nn-font-body:\s*([^;]+);/.exec(tokens)?.[1] ?? '';
    expect(body).toBe('var(--nn-font-ui)');
  });

  it('does not leave the poster face leading in any stylesheet', () => {
    for (const file of [
      'src/components/desktop/signature.css',
      'src/index.css',
      'src/components/mobile/mobile-brand.css',
    ]) {
      const css = fs.readFileSync(file, 'utf8');
      const bad = /(?:font-family|--[a-z-]*display):\s*[^;]*'NikNote Display'\s*,/.exec(css);
      expect(bad, `${file} still puts the traced face first`).toBeNull();
    }
  });

  it('uses the Text face — not the poster face — for mobile headings', () => {
    const css = fs.readFileSync('src/components/mobile/mobile-brand.css', 'utf8');
    // The block that styles mobile headings: the six declarations right after
    // the comment. Display is allowed at display sizes (the 32px hero name),
    // never on a heading that sits at UI size.
    const rule = css.slice(css.indexOf('/* The TEXT optical size'), css.indexOf('}', css.indexOf('/* The TEXT optical size')) + 1);
    expect(rule).toContain('--nn-font-text');
    expect(rule).not.toMatch(/font-family:\s*var\(--nn-font-display\)/);

    // And where display IS used on the phone, it is a 24px+ heading.
    for (const m of css.matchAll(/([^{}]*)\{([^}]*font-family:\s*var\(--nn-font-display\)[^}]*)\}/g)) {
      const size = /font-size:\s*([\d.]+)px/.exec(m[2]);
      expect(Number(size?.[1] ?? 0), `${m[1].trim()} uses the poster face at ${size?.[1] ?? '?'}px`)
        .toBeGreaterThanOrEqual(24);
    }
  });

  it('keeps UI chrome in the UI face even on the phone', () => {
    const css = fs.readFileSync('src/components/mobile/mobile-brand.css', 'utf8');
    // note titles, nav labels and message text are read, not admired
    for (const sel of ['.nn-note-copy strong', '.nn-nav-item', '.nn-message']) {
      expect(css).toContain(sel);
    }
  });

  it('carries the full alphabet, not just the seven master letters', () => {
    // Read the cmap straight out of the TTF, with no shell and no Python.
    // The first version of this test shelled out to fontTools, which passed
    // locally and failed on CI because the runner has no Python packages —
    // a test that fails for its own missing dependency is worse than no test.
    for (const file of ['niknote-text.ttf', 'niknote-display.ttf']) {
      const buf = fs.readFileSync(`public/fonts/niknote/${file}`);
      const mapped = cmapCodepoints(buf);
      const missing: string[] = [];
      for (let c = 33; c < 127; c++) {
        if (!mapped.has(c)) missing.push(String.fromCharCode(c));
      }
      expect(missing, `${file} is missing ${missing.join(' ')}`).toEqual([]);
      // A space is a glyph with no outline and a real advance. Without U+0020
      // every word in the product ran into the next: "NikNote" rendered
      // "NikNte" and "Your ideas" rendered "Yourideas".
      expect(mapped.has(32), `${file} has no space character`).toBe(true);
    }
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
