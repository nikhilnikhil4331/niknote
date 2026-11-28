// Package the delivery artefacts into public/downloads/niknote-screenshots.zip.
//
// The screenshots live in docs/screenshots as committed JPEGs; the ZIP is a
// generated artefact and is git-ignored (it is rebuilt on every production
// build, so a deployed site always serves a link to the current set).
//
// Uses only Node APIs plus the system `zip` binary, so it needs no dependency.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(root, 'docs', 'screenshots');
const AUDITS = [
  ['.qa/responsive-final.json', 'audit/responsive.json'],
  ['.qa/a11y-results.json', 'audit/axe.json'],
  ['.qa/perf-results.json', 'audit/perf-production.json'],
  ['.qa/perf-compare.json', 'audit/perf-before-after.json'],
];
const REPORT = join(root, 'docs', 'NIKNOTE-2.0-DELIVERY.md');
const OUT_DIR = join(root, 'public', 'downloads');
const OUT = join(OUT_DIR, 'niknote-screenshots.zip');

if (!existsSync(SHOTS)) {
  console.warn('package-screenshots: docs/screenshots is missing; skipping ZIP');
  process.exit(0);
}

// The 2.0 workspace set is the current deliverable; the older homepage sets stay
// in the repo for history but would only bloat the download a customer gets.
const SETS = ['v2'];

const stage = mkdtempSync(join(tmpdir(), 'niknote-shots-'));
try {
  for (const set of SETS) {
    const from = join(SHOTS, set);
    if (!existsSync(from)) continue;
    // Only the numbered deliverables; `_before` holds the baseline captures the
    // comparison sheets were built from and would just double the download.
    mkdirSync(join(stage, 'screenshots', set), { recursive: true });
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      if (entry.isFile()) cpSync(join(from, entry.name), join(stage, 'screenshots', set, entry.name));
    }
  }
  if (existsSync(REPORT)) cpSync(REPORT, join(stage, 'README.md'));
  mkdirSync(join(stage, 'audit'), { recursive: true });
  for (const [from, to] of AUDITS) {
    const src = join(root, from);
    if (existsSync(src)) cpSync(src, join(stage, to));
  }
  mkdirSync(OUT_DIR, { recursive: true });
  rmSync(OUT, { force: true });
  execFileSync('zip', ['-q', '-9', '-r', OUT, '.'], { cwd: stage });
  const files = readdirSync(join(stage, 'screenshots'), { recursive: true }).length;
  const kb = Math.round(statSync(OUT).size / 1024);
  console.log(`package-screenshots: ${OUT.replace(root + '/', '')} (${kb} kB, ${files} screenshot entries)`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
