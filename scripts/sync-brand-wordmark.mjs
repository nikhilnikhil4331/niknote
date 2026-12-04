#!/usr/bin/env node
// ============================================================
// Regenerate src/components/brand/wordmarkPaths.ts from the traced
// wordmark SVG.
//
// The wordmark is a logotype, not a typeface: one connected drawing in
// which the k runs under the i and every letter is welded to its
// neighbours at the baseline. Rendering it as an <svg> is the only way
// to show the artwork the brief actually asked for. This script exists
// so the module and the .svg cannot drift: edit the SVG, run this, done.
// ============================================================
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = 'brand/logos/niknote-wordmark.svg';
const TARGET = 'src/components/brand/wordmarkPaths.ts';

const svg = readFileSync(SOURCE, 'utf8');

const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1];
if (!viewBox) throw new Error(`${SOURCE}: no viewBox`);

const paths = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
if (paths.length === 0) throw new Error(`${SOURCE}: no paths`);

// Paint order matters: later paths sit on top. The trace already lists
// them in the order the artwork reads, so keep the document order.
const body = paths.map((d) => `  '${d}',`).join('\n');

writeFileSync(
  TARGET,
  `// ============================================================
// NikNote wordmark — the logotype, as vector artwork.
//
// This is NOT a font. The master drawing is one connected logotype:
// the \`k\`'s upper wedge runs UNDER the \`i\`'s stem, the \`N\`'s diagonal
// crosses the \`i\`'s dot, and every letter is welded to its neighbours
// at the baseline. Cutting it into a typeface produced a font whose
// \`k\` was an arrow and whose \`o\` had no counter — which is exactly
// what the product shipped, and why the logo looked broken.
//
// A logotype is drawn once and set once. So it lives here as the traced
// paths, and <BrandWordmark> renders it as an <svg>. Typing "NikNote"
// in the Display face is a different thing and is not how the logo is
// shown anywhere.
//
// GENERATED from ${SOURCE} — do not hand-edit.
// Regenerate with: node scripts/sync-brand-wordmark.mjs
// ============================================================

/** viewBox of the traced wordmark (x-height sits on y≈387, cap top y≈19). */
export const WORDMARK_VIEWBOX = '${viewBox}';

/**
 * Ink box of the drawing, in viewBox units. The trace carries a little
 * air around it, so the component crops to this box: the lockup then has
 * no phantom padding and optical alignment with the symbol beside it is
 * arithmetic rather than eyeballing.
 */
export const WORDMARK_INK = { x: 38, y: 19, width: 1543, height: 372 } as const;

/** Aspect ratio of the inked lettering: 1543 / 372 ≈ 4.148. */
export const WORDMARK_ASPECT = WORDMARK_INK.width / WORDMARK_INK.height;

/**
 * The traced sub-paths, in draw order. \`fillRule: 'evenodd'\` is what
 * punches the counters in \`o\` and \`e\`; without it the bowls fill solid
 * and the wordmark reads as an ink blot.
 */
export const WORDMARK_PATHS: readonly string[] = [
${body}
];
`,
  'utf8',
);

console.log(`${TARGET}: ${paths.length} paths, viewBox ${viewBox}`);
