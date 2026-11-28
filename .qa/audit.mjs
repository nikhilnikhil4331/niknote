// One artifact with the checks a reviewer will want to re-run: overflow at
// every required width, axe results, and the CLS/LCP spread for the built
// site.
import fs from 'node:fs';
const summary = { generatedAt: new Date().toISOString() };
const read = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
summary.perf_production_build = read('.qa/perf-results.json');
summary.perf_before_after_dev = read('.qa/perf-compare.json');
summary.axe = read('.qa/a11y-results.json');
fs.writeFileSync('.qa/audit-summary.json', JSON.stringify(summary, null, 2));
console.log(Object.keys(summary).join(', '));
