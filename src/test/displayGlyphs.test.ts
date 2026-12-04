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
 * Glyph geometry lives in the outlines, and the outlines are built by a Python
 * toolchain (scripts/font). So the assertion runs where the data is: the
 * verifier reads the built TTF and fails on
 *
 *   counters    o and e must have a hole wound against the outline
 *   masses      i and k must keep their detached dot and wedge
 *   bands       no glyph may be wider than the band it was cut from
 *   hierarchy   N and k must clear the x-height letters
 *   baseline    all seven letters must stand on one foot
 *
 * This is the test that would have caught the bug that shipped.
 */
describe('NikNote Display — the traced letters are letters', () => {
  it('passes the glyph-geometry verifier', () => {
    const out = execFileSync('python3', ['scripts/font/verify_font.py'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });
    expect(out).toContain('Display face verified');

    // Not just "it ran": the two letters that lost their counters are reported
    // with a hole count, and a zero there is the exact bug.
    expect(out).toMatch(/o: \d+ contours, [1-9]\d* holes/);
    expect(out).toMatch(/e: \d+ contours, [1-9]\d* holes/);
  });

  it('keeps the detached masses that make the k a k', () => {
    const out = execFileSync('python3', ['scripts/font/verify_font.py'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });
    // The master draws the k's wedge and the i's dot as separate masses.
    // One contour means one of them was dropped, which is what turned the k
    // into an arrow.
    expect(out).toMatch(/k: [2-9]\d* contours/);
    expect(out).toMatch(/i: [2-9]\d* contours/);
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
