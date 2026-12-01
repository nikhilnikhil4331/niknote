#!/usr/bin/env node
// ============================================================
// Regenerate src/components/brand/markPaths.ts from the shipped SVG.
//
// The SVG in public/ is the single source of truth for the mark. The React
// component needs the same path data inline (so it costs no extra request and
// can swap the paper colour on dark backgrounds), so this script copies it
// across rather than anyone hand-maintaining two copies.
//
// Run after editing the SVG:  node scripts/sync-brand-mark.mjs
// The brand consistency test fails if the two ever disagree.
// ============================================================

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SVG = resolve(root, 'public/brand/niknote-mark.svg');
const OUT = resolve(root, 'src/components/brand/markPaths.ts');

if (!existsSync(SVG)) {
  console.error(`sync-brand-mark: ${SVG} not found`);
  process.exit(1);
}

const svg = readFileSync(SVG, 'utf8');

const viewBox = (svg.match(/viewBox="([^"]+)"/) || [])[1];
if (!viewBox) {
  console.error('sync-brand-mark: the SVG has no viewBox');
  process.exit(1);
}

// Every path carries its own fill and an even-odd rule (the ink outline and the
// star have holes, so they must be filled even-odd or they render solid).
const paths = [...svg.matchAll(/<path\s+fill="(#[0-9a-fA-F]+)"[^>]*?d="([^"]+)"/g)].map(
  (m) => ({ fill: m[1].toLowerCase(), d: m[2] }),
);

if (paths.length === 0) {
  console.error('sync-brand-mark: no <path fill="…" d="…"> elements found');
  process.exit(1);
}

const colours = [...new Set(paths.map((p) => p.fill))];

const lines = [
  '// ============================================================',
  '// NikNote mark — shared vector path data.',
  '//',
  '// GENERATED from public/brand/niknote-mark.svg. Do not hand-edit:',
  '// the SVG is the source of truth and this module exists only so the',
  '// React component and the shipped .svg file cannot drift apart.',
  '//',
  '// Regenerate with: node scripts/sync-brand-mark.mjs',
  '// ============================================================',
  '',
  `export const MARK_VIEWBOX = '${viewBox}';`,
  '',
  '/** Draw order matters: paper base, then colour fills, then the ink outline on top. */',
  'export const MARK_PATHS: ReadonlyArray<{ fill: string; d: string }> = [',
  ...paths.map((p) => `  { fill: '${p.fill}', d: '${p.d}' },`),
  '];',
  '',
  'export const MARK_COLORS = {',
  "  blue: '#3285ed',",
  "  coral: '#ff8884',",
  "  sun: '#ffdf72',",
  "  ink: '#100c0a',",
  "  ivory: '#fffdf5',",
  '} as const;',
  '',
];

writeFileSync(OUT, lines.join('\n'), 'utf8');
console.log(`sync-brand-mark: wrote ${paths.length} paths (${colours.length} colours) to markPaths.ts`);
