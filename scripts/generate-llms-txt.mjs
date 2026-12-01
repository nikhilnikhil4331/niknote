#!/usr/bin/env node
// ============================================================
// Generate public/llms.txt from the SEO registry.
//
// llms.txt is a *convention*, not a standard: a plain-markdown map of a
// site that large language models can read without executing JavaScript.
// It is optional and no engine is obliged to consume it — so it must never
// be described as a ranking factor in docs or marketing.
//
// Two rules this generator follows:
//   1. Content is derived ONLY from `seoConfig.ts` (titles + descriptions
//      that already ship on the pages) and from facts verified on the live
//      site. Nothing is invented, and no statistic, rating or ranking claim
//      is emitted.
//   2. Private routes never appear. The list is exactly the sitemap set.
//
// Runs after `vite build` in the `build` script; also safe to run standalone.
// ============================================================

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const configPath = resolve(root, 'src/lib/seoConfig.ts');
const outPath = resolve(root, 'public/llms.txt');

if (!existsSync(configPath)) {
  console.error('llms.txt: src/lib/seoConfig.ts not found — skipping');
  process.exit(0);
}

const source = readFileSync(configPath, 'utf8');

// ---- Parse the registry ------------------------------------------------
// We deliberately parse the literal rather than importing it: this script
// runs in plain Node (no Vite aliases / no TS), and the registry is a flat
// array of object literals with a stable shape.
const START = 'export const PUBLIC_INDEXABLE_ROUTES';
const startIdx = source.indexOf(START);
if (startIdx === -1) {
  console.error('llms.txt: PUBLIC_INDEXABLE_ROUTES not found — skipping');
  process.exit(0);
}
const endIdx = source.indexOf('\n];', startIdx);
const block = source.slice(startIdx, endIdx === -1 ? undefined : endIdx);

/** Pull every `{ ... }` object literal out of the array block. */
function sliceObjects(text) {
  const out = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        out.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return out;
}

/** Read a single-quoted property, tolerating wrapped/indented values. */
function prop(obj, key) {
  const m = obj.match(new RegExp(`${key}:\\s*\\n?\\s*'((?:[^'\\\\]|\\\\.)*)'`));
  return m ? m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\') : null;
}

const origin = (source.match(/CANONICAL_ORIGIN\s*=\s*'([^']+)'/) || [])[1];
if (!origin) {
  console.error('llms.txt: CANONICAL_ORIGIN not found — skipping');
  process.exit(0);
}

const routes = sliceObjects(block)
  .map((obj) => ({
    path: prop(obj, 'path'),
    title: prop(obj, 'title'),
    description: prop(obj, 'description'),
    robots: prop(obj, 'robots'),
    pageType: prop(obj, 'pageType'),
    inSitemap: /inSitemap:\s*true/.test(obj),
  }))
  .filter((r) => r.path && r.title && r.description);

// llms.txt must describe only publicly indexable pages.
const publicRoutes = routes.filter(
  (r) => r.inSitemap && r.robots === 'index, follow',
);

// ---- Group into the sections an LLM benefits from ----------------------
// `pageType` alone is too coarse: almost every product page is 'feature', so
// grouping by it alone would file the AI study tools under handwriting. The
// explicit map below is the intent; anything unlisted falls through to a
// catch-all section so a newly-added public page is never silently dropped.
const SECTIONS = [
  {
    heading: 'Core product',
    blurb: 'What NikNote is, what it costs, and the top-level feature tour.',
    paths: ['/', '/landing', '/upgrade', '/upgrade/'],
  },
  {
    heading: 'Handwriting & note tools',
    blurb: 'Text-to-handwriting, PDF editing, scanning, and note organization.',
    paths: [
      '/pdf-editor', '/pdf-tools', '/scan-notes', '/documents',
      '/schools', '/templates',
    ],
  },
  {
    heading: 'AI study tools',
    blurb: 'Study assistant, step-by-step solver, flashcards, habits, and the skill/workflow system.',
    paths: [
      '/ai', '/ai-solver', '/flashcards', '/habit',
      '/skills', '/workflows', '/marketplace', '/integrations',
    ],
  },
  {
    heading: 'Guides',
    blurb: 'How-to articles and the product handbook.',
    paths: ['/blog', '/handbook'],
  },
  {
    heading: 'Legal',
    blurb: 'Privacy, terms, and refund policy.',
    paths: ['/privacy', '/terms', '/refunds'],
  },
];

const byPath = new Map(publicRoutes.map((r) => [r.path, r]));
const claimed = new Set();

const grouped = SECTIONS.map((section) => {
  const items = section.paths
    .map((path) => byPath.get(path))
    .filter((r) => r && !claimed.has(r.path));
  for (const r of items) claimed.add(r.path);
  return { ...section, items };
});

const leftover = publicRoutes.filter((r) => !claimed.has(r.path));

// ---- Render ------------------------------------------------------------
const lines = [];
lines.push('# NikNote');
lines.push('');
lines.push(
  '> NikNote is an online notes app with a text-to-handwriting converter: type or paste text, ' +
    'pick a handwriting style, paper and ink, then export a print-ready PDF. It also bundles ' +
    'AI study tools, PDF utilities, scanning (OCR), flashcards and a study habit tracker, with ' +
    'Hindi and English support. Built for students and teachers, primarily in India.',
);
lines.push('');
lines.push(
  'This file is a plain-text map of the public site for language models and AI search ' +
    'crawlers. It is generated from the same registry that produces the XML sitemap, so it ' +
    'never lists a private, transactional or account page. Every description below is the ' +
    'one already displayed on that page.',
);
lines.push('');
lines.push(`Canonical origin: ${origin}`);
lines.push(`Sitemap: ${origin}/sitemap.xml`);
lines.push('');

for (const section of grouped) {
  if (!section.items.length) continue;
  lines.push(`## ${section.heading}`);
  lines.push('');
  lines.push(`_${section.blurb}_`);
  lines.push('');
  for (const item of section.items) {
    lines.push(`- [${item.title}](${origin}${item.path}): ${item.description}`);
  }
  lines.push('');
}

if (leftover.length) {
  lines.push('## Other pages');
  lines.push('');
  for (const item of leftover) {
    lines.push(`- [${item.title}](${origin}${item.path}): ${item.description}`);
  }
  lines.push('');
}

lines.push('## What NikNote does not do');
lines.push('');
lines.push(
  '- It does not rank, score or predict exam results, and it makes no claim to improve grades.',
);
lines.push(
  '- It does not publish ratings, review counts or user totals here; there is no verified ' +
    'public figure to cite.',
);
lines.push(
  '- Private notebooks, account pages, admin tools and checkout are behind authentication ' +
    'and are excluded from this file and from robots-guided crawling.',
);
lines.push('');

// No "## Optional" section: every public page is already listed above, and
// repeating three of them here would list those routes twice — which the
// llms.txt guard test (and any careful reader) treats as a defect.

const body = `${lines.join('\n')}\n`;
writeFileSync(outPath, body, 'utf8');

const bytes = Buffer.byteLength(body, 'utf8');
console.log(
  `llms.txt: wrote ${publicRoutes.length} public pages + ${leftover.length} extra, ${bytes} bytes`,
);
