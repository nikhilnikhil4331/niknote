/**
 * The Vercel edge gateway (api/ai.ts) and its CORS policy.
 *
 * This endpoint streams paid model output and is billed to the signed-in user.
 * It used to answer with `Access-Control-Allow-Origin: *`, which lets any page
 * on the internet read those responses from a visitor's browser. The allowlist
 * mirrors supabase/functions/_shared/cors.ts; this test makes sure the two do
 * not drift apart, and that the gateway refuses untrusted browser origins
 * before it touches a provider key.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'api/ai.ts'), 'utf8');
const sharedCors = readFileSync(resolve(process.cwd(), 'supabase/functions/_shared/cors.ts'), 'utf8');

describe('Vercel AI gateway CORS', () => {
  it('never answers with a wildcard origin', () => {
    expect(source).not.toMatch(/['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/);
    // The header must be echoed from the request, not hardcoded.
    expect(source).toContain("headers['Access-Control-Allow-Origin'] = origin");
  });

  it('always varies on Origin', () => {
    expect(source).toMatch(/Vary:\s*'Origin'/);
  });

  it('uses the same production origins as the edge functions', () => {
    const origins = /const PRODUCTION_ORIGINS = \[([^\]]+)\]/.exec(source)?.[1] ?? '';
    for (const origin of ['https://www.niknote.online', 'https://niknote.online']) {
      expect(origins, origin).toContain(origin);
      expect(sharedCors, origin).toContain(origin);
    }
  });

  it('scopes preview deployments to the projects that build this repo', () => {
    // Both Vercel projects that build this repository are named, and nothing
    // else is. `ink-scribe` truncates its own name in preview URLs, so it has
    // its own alternative rather than following the pattern.
    expect(source).toContain('niknote|nikhilnikhil4331-ink-scri');
    expect(source).toMatch(/\(-\[a-z0-9-\]\+\)\*/);
    // A wildcard subdomain (`*.vercel.app`) would let any Vercel customer call
    // the gateway. The literal characters `\.` + `*` before "vercel" are what
    // an escaped wildcard looks like inside a regex in the source.
    expect(source.includes('\\*\\.vercel')).toBe(false);
  });

  it('refuses untrusted browser origins before resolving provider keys', () => {
    const handler = source.slice(source.indexOf('export default async function handler'));
    const guard = handler.indexOf('origin_not_allowed');
    const keys = handler.indexOf('resolveProviderKeys');
    expect(guard).toBeGreaterThan(-1);
    expect(keys).toBeGreaterThan(-1);
    // The 403 must come first: an untrusted page should never make us hold,
    // decrypt or spend a provider key.
    expect(guard).toBeLessThan(keys);
  });

  it('keeps the holder empty by default so no pre-handler response is wildcard', () => {
    expect(source).toMatch(/let CORS_HEADERS: Record<string, string> = \{ Vary: 'Origin' \}/);
    expect(source).toContain('CORS_HEADERS = corsHeadersFor(req);');
  });
});
