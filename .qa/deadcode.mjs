// Finds source files that nothing else imports (and are not route entries),
// plus exported symbols that are never imported anywhere.
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'src';
const walk = (d, acc = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|css)$/.test(e.name)) acc.push(p);
  }
  return acc;
};
const files = walk(SRC);
const texts = new Map(files.map((f) => [f, fs.readFileSync(f, 'utf8')]));

// Entry points that are legitimately never imported.
const ENTRY = [
  'src/main.tsx', 'src/App.tsx', 'src/vite-env.d.ts',
  ...files.filter((f) => /\.test\.(ts|tsx)$/.test(f)),
  ...files.filter((f) => /\.d\.ts$/.test(f)),
  ...files.filter((f) => f.includes('/test/')),
  ...files.filter((f) => f.includes('/__mocks__/')),
];

const importedBy = new Map();
for (const [f, text] of texts) {
  if (!/\.(tsx?)$/.test(f)) continue;
  for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)) {
    let spec = m[1];
    if (!spec.startsWith('.') && !spec.startsWith('@/')) continue;
    let resolved;
    if (spec.startsWith('@/')) resolved = path.join('src', spec.slice(2));
    else resolved = path.normalize(path.join(path.dirname(f), spec));
    const cands = [resolved, `${resolved}.ts`, `${resolved}.tsx`, `${resolved}/index.ts`, `${resolved}/index.tsx`];
    const hit = cands.find((c) => texts.has(c));
    if (!hit) continue;
    if (!importedBy.has(hit)) importedBy.set(hit, new Set());
    importedBy.get(hit).add(f);
  }
}

const orphans = files.filter((f) => {
  if (ENTRY.includes(f)) return false;
  if (/\.css$/.test(f)) {
    // CSS counts as used if any file imports it by relative path.
    const base = path.basename(f);
    return ![...texts.entries()].some(([g, t]) => g !== f && t.includes(base));
  }
  return !importedBy.has(f);
});

console.log(`=== ORPHAN FILES (${orphans.length}) ===`);
for (const f of orphans) console.log(`  ${f}  (${fs.statSync(f).size}b)`);

// Unused default/named exports
const unusedExports = [];
for (const [f, text] of texts) {
  if (!/\.(tsx?)$/.test(f) || ENTRY.includes(f)) continue;
  const names = new Set();
  for (const m of text.matchAll(/export\s+(?:const|function|class|enum)\s+([A-Za-z0-9_]+)/g)) names.add(m[1]);
  for (const m of text.matchAll(/export\s+default\s+(?:function|class)\s+([A-Za-z0-9_]+)/g)) names.add(m[1]);
  for (const m of text.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (n && /^[A-Za-z0-9_]+$/.test(n)) names.add(n);
    }
  }
  const unused = [...names].filter((n) => {
    for (const [g, t] of texts) {
      if (g === f) continue;
      if (new RegExp(`\\b${n}\\b`).test(t)) return false;
    }
    return true;
  });
  if (unused.length) unusedExports.push([f, unused]);
}
console.log(`\n=== FILES WITH NEVER-IMPORTED EXPORTS (${unusedExports.length}) ===`);
for (const [f, names] of unusedExports.slice(0, 40)) console.log(`  ${f}: ${names.join(', ')}`);
