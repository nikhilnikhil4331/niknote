/**
 * Repo-wide gate: no surface may answer `Access-Control-Allow-Origin: *`.
 *
 * Every edge function and the Vercel AI gateway shipped with the wildcard
 * snippet that Supabase's own docs generate. Individually each looked harmless,
 * but together they meant any website on the internet could read the response
 * of any request made with a visitor's credentials — which is the difference
 * between "this endpoint is public" and "any page can read its answers".
 *
 * Fixing 24 files once is not the hard part. Keeping them fixed is, because the
 * wildcard is the copy-paste default whenever someone adds the next function.
 * So the rule is enforced here, over the source, rather than in review.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.[cm]?[jt]sx?$/.test(entry)) out.push(full);
  }
  return out;
}

/** Every deployed surface: edge functions, the Vercel API, and browser code. */
const surfaces = ['supabase/functions', 'api', 'src']
  .flatMap((dir) => {
    try {
      return walk(join(ROOT, dir));
    } catch {
      return [];
    }
  })
  // Tests may legitimately mention a wildcard while asserting its absence.
  .filter((file) => !/\.test\.[cm]?[jt]sx?$/.test(file));

/** `'Access-Control-Allow-Origin': '*'` in any quoting, spaced either way. */
const WILDCARD = /['"`]Access-Control-Allow-Origin['"`]\s*[:,]\s*['"`]\*['"`]/;

describe('CORS wildcard is banned repo-wide', () => {
  it('finds no literal wildcard allow-origin in any deployed surface', () => {
    const offenders: string[] = [];
    for (const file of surfaces) {
      const source = readFileSync(file, 'utf8');
      source.split('\n').forEach((line, index) => {
        if (WILDCARD.test(line)) offenders.push(`${relative(ROOT, file)}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('every edge function imports the shared allowlist', () => {
    const functions = readdirSync(join(ROOT, 'supabase/functions'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== '_shared')
      .map((entry) => entry.name);

    expect(functions.length).toBeGreaterThan(10);

    // Server-to-server functions have no browser caller, so they legitimately
    // send no allow-origin header at all. They are listed here so that a new
    // function cannot silently join this set.
    const serverToServer = new Set(['razorpay-webhook', 'auth-email-hook']);
    expect(serverToServer.size).toBeLessThan(functions.length);

    const missing: string[] = [];
    for (const name of functions) {
      if (serverToServer.has(name)) continue;
      const file = join(ROOT, 'supabase/functions', name, 'index.ts');
      try {
        const source = readFileSync(file, 'utf8');
        if (!source.includes("../_shared/cors.ts")) missing.push(name);
      } catch {
        // No index.ts: nothing is served, nothing to protect.
      }
    }
    expect(missing).toEqual([]);
  });

  it('builds the allow-origin header only from the request, never a constant', () => {
    const cors = readFileSync(join(ROOT, 'supabase/functions/_shared/cors.ts'), 'utf8');
    // The only place an allow-origin value is written is the echo of a trusted
    // request origin; there is no other assignment that could reintroduce a
    // constant.
    const assignments = cors.match(/Access-Control-Allow-Origin[^\n]*/g) ?? [];
    expect(assignments.length).toBeGreaterThan(0);
    for (const line of assignments) {
      expect(line, line).not.toContain("'*'");
    }
    expect(cors).toContain("if (origin && allowed) headers['Access-Control-Allow-Origin'] = origin;");
    expect(cors).toContain("Vary: 'Origin'");
  });
});
