#!/usr/bin/env node
// ============================================================
// Rebuild the derived brand logos from the two master SVGs.
//
// The rule this script exists to enforce: the ONLY hand-made artwork is
//   brand/logos/niknote-symbol.svg   (traced from the supplied PNG)
//   brand/logos/niknote-wordmark.svg (traced from the supplied lettering)
// Everything else — horizontal lockup, stacked lockup, monochrome variants —
// is composed from those two by code. That way the wordmark can never be
// re-typed in a font, and a re-trace of the symbol propagates everywhere.
//
// Usage: node scripts/build-brand-assets.mjs
// ============================================================

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const write = (p, body) => {
  writeFileSync(resolve(root, p), body, 'utf8');
  console.log(`  ${p}  ${Buffer.byteLength(body)} B`);
};

const INK = '#100c0a';
const WORD = read('brand/logos/niknote-wordmark.svg');
const MARK = read('brand/logos/niknote-symbol.svg');

const paths = (svg) =>
  [...svg.matchAll(/<path[^>]*?fill="([^"]+)"[^>]*?d="([^"]+)"[\s\S]*?\/>/g)].map((m) => ({
    fill: m[1],
    d: m[2],
  }));
const box = (svg) => {
  const [, , w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  return { w, h };
};

const W = box(WORD);
const M = box(MARK);
const markPaths = paths(MARK);
const wordPaths = paths(WORD);

// The wordmark's real ink box inside its own viewBox (a little padding was
// cropped around the lettering so the trace had clean edges).
const WM_TOP = 19;
const WM_INK_H = 372; // y 19..391

/**
 * Map the wordmark's own coordinate space into a target box.
 * Uses a full matrix: translate-then-scale is wrong here because scale()
 * multiplies around the origin, which pins the glyphs to the top-left and
 * clips them — the exact bug this helper replaced.
 */
function placeWordmark(dx, dy, targetHeight) {
  const s = targetHeight / WM_INK_H;
  return {
    transform: `matrix(${s.toFixed(6)} 0 0 ${s.toFixed(6)} ${dx.toFixed(2)} ${(dy - WM_TOP * s).toFixed(2)})`,
    width: W.w * s,
  };
}

function svgDoc(w, h, desc, body) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="NikNote">`,
    '  <title>NikNote</title>',
    `  <desc>${desc}</desc>`,
    ...body,
    '</svg>',
    '',
  ].join('\n');
}

const markBody = (fillOverride, transform) =>
  markPaths.map(
    (p) =>
      `  <path fill="${fillOverride ?? p.fill}" fill-rule="evenodd" d="${p.d}"` +
      (transform ? ` transform="${transform}"` : '') +
      '/>',
  );

const wordBody = (fill, transform) =>
  wordPaths.map((p) => `  <path fill="${fill}" fill-rule="evenodd" d="${p.d}" transform="${transform}"/>`);

// ---------- horizontal lockup ----------
const GAP = Math.round(M.h * 0.115);
const WM_H = Math.round(M.h * 0.3);
const word = placeWordmark(M.w + GAP, Math.round((M.h - WM_H) / 2), WM_H);
const HW = Math.round(M.w + GAP + word.width);
const HH = M.h;

write(
  'brand/logos/niknote-horizontal.svg',
  svgDoc(
    HW,
    HH,
    'NikNote horizontal lockup: the paper-scroll symbol followed by the original hand-lettered wordmark.',
    [...markBody(), ...wordBody(INK, word.transform)],
  ),
);

write(
  'brand/logos/niknote-horizontal-monochrome-black.svg',
  svgDoc(
    HW,
    HH,
    'NikNote horizontal lockup in a single ink colour, for print and documents.',
    [...markBody(INK), ...wordBody(INK, word.transform)],
  ),
);

// ---------- stacked lockup ----------
const SGAP = Math.round(M.h * 0.09);
const stackW = Math.round(Math.max(M.w, word.width));
const stackH = M.h + SGAP + WM_H;
const markX = Math.round((stackW - M.w) / 2);
const wordX = Math.round((stackW - word.width) / 2);
const stackWord = placeWordmark(wordX, M.h + SGAP, WM_H);

write(
  'brand/logos/niknote-stacked.svg',
  svgDoc(
    stackW,
    stackH,
    'NikNote stacked lockup: the symbol centred above the original hand-lettered wordmark.',
    [...markBody(undefined, `translate(${markX} 0)`), ...wordBody(INK, stackWord.transform)],
  ),
);

// ---------- monochrome symbols ----------
for (const [colour, file, label] of [
  [INK, 'niknote-symbol-monochrome-black.svg', 'ink'],
  ['#fffdf5', 'niknote-symbol-monochrome-white.svg', 'ivory'],
]) {
  write(
    `brand/logos/${file}`,
    svgDoc(M.w, M.h, `NikNote symbol in a single ${label} colour.`, markBody(colour)),
  );
}

// ---------- copy the primary symbol into public/ ----------
// The product loads /brand/niknote-mark.svg; keeping one authored file means
// scripts/sync-brand-mark.mjs and the PWA icon build read the same geometry.
write('public/brand/niknote-mark.svg', read('brand/logos/niknote-symbol.svg'));

console.log('\nhorizontal', `${HW}×${HH}`, 'aspect', (HW / HH).toFixed(3));
console.log('stacked', `${stackW}×${stackH}`);
