// True dead-code: files unreachable from the real entry points, following the
// whole import graph (so a file imported only by another dead file counts).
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
const set = new Set(files);
const texts = new Map(files.map((f) => [f, fs.readFileSync(f, 'utf8')]));

const resolve = (from, spec) => {
  if (!spec.startsWith('.') && !spec.startsWith('@/')) return null;
  const base = spec.startsWith('@/') ? path.join('src', spec.slice(2)) : path.normalize(path.join(path.dirname(from), spec));
  const cands = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, `${base}.css`];
  // `@/components/ui/toast` must also match `ui/toast.tsx` when the import omits
  // an extension and the file is a sibling — handled by cands above.
  return cands.find((c) => set.has(c)) || null;
};

const deps = new Map();
for (const f of files) {
  const out = new Set();
  const text = texts.get(f);
  for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
    const r = resolve(f, m[1]);
    if (r) out.add(r);
  }
  deps.set(f, out);
}

// Entry: main.tsx (App.tsx is imported by it). Tests are entry too (they run).
const entries = files.filter((f) =>
  f === 'src/main.tsx' || /\.test\.(ts|tsx)$/.test(f) || f.includes('/test/'),
);
const seen = new Set();
const stack = [...entries];
while (stack.length) {
  const f = stack.pop();
  if (!f || seen.has(f)) continue;
  seen.add(f);
  for (const d of deps.get(f) || []) if (!seen.has(d)) stack.push(d);
}

const dead = files.filter((f) => !seen.has(f) && !/\.d\.ts$/.test(f));
const sizes = dead.map((f) => fs.statSync(f).size);
console.log(`files: ${files.length} · reachable: ${seen.size} · DEAD: ${dead.length}`);
console.log(`dead code size: ${(sizes.reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB\n`);
const byDir = {};
for (const f of dead) byDir[path.dirname(f)] = (byDir[path.dirname(f)] || 0) + 1;
console.log('=== dead files by directory ===');
for (const [d, c] of Object.entries(byDir).sort((a, b) => b[1] - a[1])) console.log(`  ${c.toString().padStart(3)}  ${d}`);
fs.writeFileSync('.qa/deepscan/dead-files.txt', dead.join('\n'));
console.log('\nwrote .qa/deepscan/dead-files.txt');
