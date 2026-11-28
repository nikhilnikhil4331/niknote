// Static link audit: every internal target referenced in src/ and index.html,
// checked against the routes App.tsx actually declares.
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'src';
const walk = (d, acc = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|html)$/.test(e.name)) acc.push(p);
  }
  return acc;
};
const files = walk(SRC).concat(['index.html']);

// Declared routes
const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
const declared = new Set([...appSrc.matchAll(/path="([^"]+)"/g)].map((m) => m[1]));
const isDynamic = (r) => r.includes(':');
const matches = (target) => {
  if (declared.has(target)) return true;
  const t = target.split('?')[0].replace(/\/$/, '') || '/';
  if (declared.has(t)) return true;
  for (const r of declared) {
    if (!isDynamic(r)) continue;
    const re = new RegExp('^' + r.replace(/:[^/]+/g, '[^/]+') + '$');
    if (re.test(t)) return true;
  }
  return false;
};

const found = new Map();
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const patterns = [
    /(?:to|href|action)=["'](\/[^"'`$]{0,80})["']/g,
    /navigate\(\s*['"`](\/[^'"`$]{0,80})['"`]/g,
    /(?:to|href):\s*['"`](\/[^'"`$]{0,80})['"`]/g,
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const raw = m[1];
      if (!raw.startsWith('/') || raw.startsWith('//')) continue;
      if (raw.startsWith('/images') || raw.startsWith('/downloads') || raw.includes('.')) continue;
      const target = raw.split('#')[0].split('?')[0].replace(/\/$/, '') || '/';
      if (!found.has(target)) found.set(target, new Set());
      found.get(target).add(f);
    }
  }
}

const broken = [...found.entries()].filter(([t]) => !matches(t)).sort((a, b) => b[1].size - a[1].size);
console.log(`declared routes: ${declared.size}`);
console.log(`distinct internal targets referenced: ${found.size}`);
console.log(`\n=== BROKEN (${broken.length}) ===`);
for (const [t, fs_] of broken) {
  console.log(`${t}  ← ${[...fs_].slice(0, 4).join(', ')}${fs_.size > 4 ? ` +${fs_.size - 4}` : ''}`);
}
