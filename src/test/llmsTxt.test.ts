// ============================================================
// llms.txt guards.
//
// `public/llms.txt` is generated from `seoConfig.ts` by
// `scripts/generate-llms-txt.mjs` during `npm run build`. Because it is a
// generated artifact, it can drift: a page gets added to the registry and is
// missing here, or (worse) a private route leaks into a file that is served
// publicly at /llms.txt.
//
// These tests pin the three properties that actually matter:
//   1. every publicly indexable route appears exactly once;
//   2. no disallowed (private / transactional / auth) path appears at all;
//   3. it parses as the llms.txt convention: an H1, a blockquote summary,
//      and `- [title](url): description` link lines.
// ============================================================

import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CANONICAL_ORIGIN, PUBLIC_INDEXABLE_ROUTES } from '@/lib/seoConfig';

const LLMS_PATH = 'public/llms.txt';
const exists = existsSync(LLMS_PATH);
const body = exists ? readFileSync(LLMS_PATH, 'utf8') : '';

const publicRoutes = PUBLIC_INDEXABLE_ROUTES.filter(
  (r) => r.inSitemap && r.robots === 'index, follow',
);

describe('llms.txt describes the public site and nothing else', () => {
  it('exists', () => {
    expect(exists, `${LLMS_PATH} is missing — run: node scripts/generate-llms-txt.mjs`).toBe(true);
  });

  it('starts with an H1 and a blockquote summary, per the convention', () => {
    const lines = body.split('\n');
    expect(lines[0]).toBe('# NikNote');
    // The summary blockquote must appear before the first section heading.
    const firstHeading = lines.findIndex((l) => l.startsWith('## '));
    const quote = lines.findIndex((l) => l.startsWith('> '));
    expect(quote).toBeGreaterThan(0);
    expect(quote).toBeLessThan(firstHeading);
    expect(lines[quote].length).toBeGreaterThan(120);
  });

  it('lists every publicly indexable route, each exactly once', () => {
    const missing: string[] = [];
    const duplicated: string[] = [];

    for (const route of publicRoutes) {
      const url = `${CANONICAL_ORIGIN}${route.path}`;
      // Match the URL as the link target, e.g. "](https://…/path)"
      const hits = body.split(`](${url})`).length - 1;
      if (hits === 0) missing.push(route.path);
      if (hits > 1) duplicated.push(`${route.path} ×${hits}`);
    }

    expect(missing, `public routes absent from llms.txt:\n${missing.join('\n')}`).toEqual([]);
    expect(duplicated, `routes listed more than once:\n${duplicated.join('\n')}`).toEqual([]);
  });

  it('never leaks a private, transactional or auth path', () => {
    // Mirrors the Disallow set in public/robots.txt. robots.txt is not a
    // privacy mechanism, so these paths must simply not be advertised here.
    const forbidden = [
      '/admin', '/admin-login', '/adminpanelnikhil', '/api/',
      '/account', '/history', '/notebooks', '/achievements', '/onboarding',
      '/payment', '/login', '/signup', '/auth', '/reset-password', '/qa',
      '/editor/',
    ];

    const leaks = forbidden.filter((path) => body.includes(`${CANONICAL_ORIGIN}${path}`));
    expect(leaks, `private paths advertised in llms.txt:\n${leaks.join('\n')}`).toEqual([]);
  });

  it('uses only absolute https links on the canonical origin', () => {
    const links = [...body.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);

    const bad = links.filter((url) => !url.startsWith(`${CANONICAL_ORIGIN}/`));
    expect(bad, `non-canonical links:\n${bad.join('\n')}`).toEqual([]);

    const insecure = links.filter((url) => url.startsWith('http://'));
    expect(insecure).toEqual([]);
  });

  it('makes no unverifiable ranking, rating or growth claim', () => {
    // Standing rule for this project: never assert a position, review score,
    // user count or growth figure that cannot be verified on the live site.
    const banned = [
      /\b#1\b/, /\bnumber one\b/i, /\bbest[- ]in[- ]class\b/i,
      /\b\d+(?:\.\d+)?\s*(?:stars?|reviews?)\b/i,
      /\b\d[\d,.]*\s*(?:million|thousand|lakh|crore)\+?\s*(?:users?|students?|downloads?)\b/i,
      /\bguaranteed\b/i, /\b100%\s*(?:accurate|free|secure)\b/i,
    ];

    const hits = banned
      .filter((re) => re.test(body))
      .map((re) => re.source);

    expect(hits, `unverifiable claims found: ${hits.join(', ')}`).toEqual([]);
  });

  it('lists the sitemap and canonical origin', () => {
    expect(body).toContain(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`);
    expect(body).toContain(`Canonical origin: ${CANONICAL_ORIGIN}`);
  });
});
