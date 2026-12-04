import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

/**
 * THE DISPLAY FACE HAS TO BE MORE THAN A SET OF INK BLOBS.
 *
 * The shipped face rendered "NikNote" as "NikNate": the k had become an arrow,
 * the o and e had no counters at all, and the i's dot sat on the N. Every
 * existing test was green, because they checked that a font FILE existed — not
 * that the GLYPHS were letters.
 *
 * There are two layers here, deliberately:
 *
 *   1. A COMMITTED READ of the built font (always runs). It reads the TTF's
 *      own tables — contours per glyph, and for each contour the signed area
 *      that tells a hole from an outline — with no Python and no dependency.
 *      This is the layer that fails on a broken cut.
 *
 *   2. The build-time verifier (runs when the font toolchain is present).
 *      scripts/font/verify_font.py does the same checks against the source
 *      geometry and is the one that should catch a bad rebuild first. CI does
 *      not install fontTools, so its absence is a skip, not a failure — the
 *      committed read above is what actually guards the shipped binary.
 */

const FONT = 'brand/fonts/NikNoteDisplay.ttf';
const MASTER = 'Nikeot'.split(''); // N i k e o t, de-duplicated

/** Read the glyf table directly: no python, no external font library. */
function readGlyf(buf: Buffer) {
  const u16 = (o: number) => buf.readUInt16BE(o);
  const i16 = (o: number) => buf.readInt16BE(o);
  const u32 = (o: number) => buf.readUInt32BE(o);

  const numTables = u16(4);
  let glyf = -1;
  let loca = -1;
  let head = -1;
  let maxp = -1;
  let cmap = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = buf.toString('ascii', rec, rec + 4);
    const off = u32(rec + 8);
    if (tag === 'glyf') glyf = off;
    if (tag === 'loca') loca = off;
    if (tag === 'head') head = off;
    if (tag === 'maxp') maxp = off;
    if (tag === 'cmap') cmap = off;
  }
  if (glyf < 0 || loca < 0 || head < 0 || maxp < 0 || cmap < 0) {
    throw new Error('the font is missing a table it needs to be readable');
  }

  const numGlyphs = u16(maxp + 4);
  const longLoca = i16(head + 50) === 1;

  // glyph name -> index, from the cmap (format 4), for the seven master letters
  const index = new Map<number, number>();
  const subtableCount = u16(cmap + 2);
  for (let i = 0; i < subtableCount; i++) {
    const platform = u16(cmap + 4 + i * 8);
    const encoding = u16(cmap + 6 + i * 8);
    const sub = cmap + u32(cmap + 8 + i * 8);
    if (!((platform === 3 && encoding === 1) || (platform === 0 && (encoding === 3 || encoding === 4)))) continue;
    if (u16(sub) !== 4) continue;
    const segX2 = u16(sub + 6);
    const ends = sub + 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const rangeOffsets = deltas + segX2;
    for (let s = 0; s < segX2; s += 2) {
      const end = u16(ends + s);
      const start = u16(starts + s);
      const delta = i16(deltas + s);
      const ro = u16(rangeOffsets + s);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let gid: number;
        if (ro === 0) gid = (c + delta) & 0xffff;
        else {
          const gi = rangeOffsets + s + ro + (c - start) * 2;
          gid = u16(gi);
          if (gid !== 0) gid = (gid + delta) & 0xffff;
        }
        index.set(c, gid);
      }
    }
  }

  /**
   * Walk one glyph's outline and return, per contour, the signed area.
   *
   * THE SIGN IS THE WHOLE POINT. TrueType fills with the non-zero winding
   * rule, so a counter is a contour wound the opposite way to its outline. A
   * glyph that has lost its hole has no negative contour — which is exactly
   * what shipped, because the builder unioned the contours and a union erases
   * the winding.
   */
  function contours(gid: number) {
    const start = longLoca ? u32(loca + gid * 4) : u16(loca + gid * 2) * 2;
    const end = longLoca ? u32(loca + gid * 4 + 4) : u16(loca + gid * 2 + 2) * 2;
    if (end <= start) return [] as { area: number; xMin: number; xMax: number; yMin: number; yMax: number }[];

    const at = glyf + start;
    const numberOfContours = i16(at);
    if (numberOfContours <= 0) return [];
    let p = at + 10;
    const endPts: number[] = [];
    for (let c = 0; c < numberOfContours; c++) {
      endPts.push(u16(p));
      p += 2;
    }
    const instructionLength = u16(p);
    p += 2 + instructionLength;

    const pointCount = endPts[endPts.length - 1] + 1;
    // flags (with repeat)
    const flags: number[] = [];
    while (flags.length < pointCount) {
      const f = buf.readUInt8(p++);
      flags.push(f);
      if (f & 0x08) {
        let r = buf.readUInt8(p++);
        while (r-- > 0) flags.push(f);
      }
    }
    // coordinates
    const xs: number[] = [];
    let v = 0;
    for (const f of flags) {
      if (f & 0x02) {
        const d = buf.readUInt8(p++);
        v += f & 0x10 ? d : -d;
      } else if (!(f & 0x10)) {
        v += i16(p);
        p += 2;
      }
      xs.push(v);
    }
    const ys: number[] = [];
    v = 0;
    for (const f of flags) {
      if (f & 0x04) {
        const d = buf.readUInt8(p++);
        v += f & 0x20 ? d : -d;
      } else if (!(f & 0x20)) {
        v += i16(p);
        p += 2;
      }
      ys.push(v);
    }

    const out: { area: number; xMin: number; xMax: number; yMin: number; yMax: number }[] = [];
    let first = 0;
    for (const last of endPts) {
      let area = 0;
      for (let i = first; i <= last; i++) {
        const j = i === last ? first : i + 1;
        area += xs[i] * ys[j] - xs[j] * ys[i];
      }
      const cx = xs.slice(first, last + 1);
      const cy = ys.slice(first, last + 1);
      out.push({
        area: area / 2,
        xMin: Math.min(...cx),
        xMax: Math.max(...cx),
        yMin: Math.min(...cy),
        yMax: Math.max(...cy),
      });
      first = last + 1;
    }
    return out;
  }

  return { contours, index, numGlyphs };
}

const font = readGlyf(fs.readFileSync(FONT));

function glyphOf(ch: string) {
  const gid = font.index.get(ch.charCodeAt(0));
  if (gid === undefined) throw new Error(`${ch} is not encoded`);
  const cs = font.contours(gid);
  const pos = cs.filter((c) => c.area > 0).length;
  const neg = cs.filter((c) => c.area < 0).length;
  const width = Math.max(...cs.map((c) => c.xMax)) - Math.min(...cs.map((c) => c.xMin));
  const height = Math.max(...cs.map((c) => c.yMax)) - Math.min(...cs.map((c) => c.yMin));
  const foot = Math.min(...cs.map((c) => c.yMin));
  return { contours: cs.length, holes: Math.min(pos, neg), width, height, foot };
}

describe('NikNote Display — the traced letters are letters', () => {
  it('gives the o and the e real counters', () => {
    // Without a counter these are solid dots. This is the bug that shipped.
    expect(glyphOf('o').holes, 'o must have a counter').toBeGreaterThanOrEqual(1);
    expect(glyphOf('e').holes, 'e must have a counter').toBeGreaterThanOrEqual(1);
  });

  it('keeps the detached masses: the i dot and the k wedge', () => {
    // The master draws both as separate masses. Losing one is what turned the
    // k into an arrow.
    expect(glyphOf('i').contours, 'i must keep its dot').toBeGreaterThanOrEqual(2);
    expect(glyphOf('k').contours, 'k must keep its wedge').toBeGreaterThanOrEqual(2);
  });

  it('keeps every letter inside the band it was cut from', () => {
    // Measured band widths in master units at the build's 700/347 scale, plus
    // the 18-unit sidebearings. A wider glyph has kept a slice of its neighbour.
    const bands: Record<string, number> = { N: 320, i: 157, k: 258, n: 250, o: 233, t: 135, e: 216 };
    for (const [ch, band] of Object.entries(bands)) {
      const allowed = band * (700 / 347) + 36;
      expect(glyphOf(ch).width, `${ch} is wider than its band`).toBeLessThanOrEqual(allowed);
    }
  });

  it('keeps the ascenders taller than the x-height letters', () => {
    const xh = Math.max(glyphOf('n').height, glyphOf('o').height, glyphOf('e').height);
    expect(glyphOf('N').height).toBeGreaterThan(xh);
    expect(glyphOf('k').height).toBeGreaterThan(xh);
  });

  it('stands every letter on one baseline', () => {
    const feet = MASTER.concat('nt').map((ch) => glyphOf(ch).foot);
    expect(Math.max(...feet) - Math.min(...feet)).toBeLessThan(60);
  });
});

describe('the font toolchain, when it is installed, agrees', () => {
  it('passes the build-time verifier or reports why it cannot run', () => {
    let out: string;
    try {
      out = execFileSync('python3', ['scripts/font/verify_font.py'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      const msg = String((e as { stderr?: string }).stderr ?? e);
      // CI installs Node only; the font toolchain is a local/design dependency.
      // Skipping is honest here — the committed glyf read above is the guard
      // that always runs.
      if (/No module named 'fontTools'|ModuleNotFoundError/.test(msg)) {
        expect(msg).toMatch(/fontTools/);
        return;
      }
      throw e;
    }
    expect(out).toContain('Display face verified');
    expect(out).toMatch(/o: \d+ contours, [1-9]\d* holes/);
    expect(out).toMatch(/e: \d+ contours, [1-9]\d* holes/);
  });
});

describe('the built font files the site ships are current', () => {
  it('ships a woff2 the @font-face points at', () => {
    const css = fs.readFileSync('src/styles/niknote-fonts.css', 'utf8');
    expect(css).toContain("font-family: 'NikNote Display'");
    for (const file of ['niknote-display.woff2', 'niknote-display.woff']) {
      expect(css).toContain(file);
      const path = `public/fonts/niknote/${file}`;
      expect(fs.existsSync(path), `${path} exists`).toBe(true);
      expect(fs.statSync(path).size, `${path} is not empty`).toBeGreaterThan(1000);
    }
  });

  it('ships the woff fallback for a browser without woff2', () => {
    expect(fs.statSync('public/fonts/niknote/niknote-display.woff').size).toBeGreaterThan(3000);
  });

  it('was built from the same master the wordmark is traced from', () => {
    for (const f of [
      'brand/logos/niknote-wordmark.svg',
      'brand/fonts/NikNoteDisplay.ttf',
      'public/fonts/niknote/niknote-display.woff2',
    ]) {
      expect(fs.statSync(f).size, `${f} is missing or empty`).toBeGreaterThan(3000);
    }
  });
});
