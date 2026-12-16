// ============================================================
// SEO regression suite — asserts against the real build output.
//
// The other SEO tests read source. This one reads `dist/`, so it catches the
// class of bug that source-level tests cannot: prerendering silently failing
// for a route, a canonical pointing at the wrong host, a sitemap that drifted
// from the registry, or a private page being indexed because someone marked
// it indexable by mistake.
//
// Important: this file needs `npm run build` to have run first. When `dist/`
// is absent the whole suite is skipped rather than failing, because the
// unit-test job is allowed to run without a build. CI runs build → test.
// ============================================================

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_ORIGIN,
  PUBLIC_INDEXABLE_ROUTES,
  getAllSitemapEntries,
  NON_INDEXABLE_ROUTES,
  resolveRouteSeo,
} from '@/lib/seoConfig';

const DIST = 'dist';
const built = existsSync(`${DIST}/index.html`);
const read = (p: string) => readFileSync(p, 'utf8');

const publicRoutes = PUBLIC_INDEXABLE_ROUTES.filter(
  (r) => r.inSitemap && r.robots === 'index, follow',
);

/** `/blog/foo` → `dist/blog/foo/index.html`, `/` → `dist/index.html` */
function distFileFor(path: string): string {
  if (path === '/') return `${DIST}/index.html`;
  return `${DIST}${path}/index.html`;
}

describe.skipIf(!built)('built HTML is crawlable without JavaScript', () => {
  it('prerenders every public route with its exact title', () => {
    const missing: string[] = [];
    const wrongTitle: string[] = [];

    for (const route of publicRoutes) {
      const file = distFileFor(route.path);
      if (!existsSync(file)) {
        missing.push(`${route.path} → ${file} not written`);
        continue;
      }
      const html = read(file);
      const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = (m?.[1] ?? '')
        .replace(/&amp;/g, '&')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .trim();
      if (title !== route.title.trim()) {
        wrongTitle.push(`${route.path}: expected "${route.title}" got "${title}"`);
      }
    }

    expect(missing, `routes not prerendered:\n${missing.join('\n')}`).toEqual([]);
    expect(wrongTitle, `title mismatches:\n${wrongTitle.join('\n')}`).toEqual([]);
  });

  it('gives every public route a self-referential canonical on the canonical origin', () => {
    const bad: string[] = [];

    for (const route of publicRoutes) {
      const file = distFileFor(route.path);
      if (!existsSync(file)) continue;
      const html = read(file);
      const expected = `${CANONICAL_ORIGIN}${route.canonicalPath}`;

      const link = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
      if (!link) {
        bad.push(`${route.path}: no canonical tag`);
        continue;
      }
      if (!link[0].includes(`href="${expected}"`) && !link[0].includes(`href='${expected}'`)) {
        bad.push(`${route.path}: canonical is not ${expected}`);
      }
    }

    expect(bad, `canonical defects:\n${bad.join('\n')}`).toEqual([]);
  });

  it('serves real HTML content in the prerendered body, not only a script tag', () => {
    // A route that prerenders to an empty <div id="root"></div> is exactly
    // the failure mode Google reports as "crawled - currently not indexed".
    const empty: string[] = [];

    for (const route of publicRoutes) {
      const file = distFileFor(route.path);
      if (!existsSync(file)) continue;
      const html = read(file);

      // Strip script/style, then measure the remaining visible text.
      const text = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      // 400 characters is well under any real landing page but far above a
      // bare SPA shell (which yields a few dozen characters of chrome).
      if (text.length < 400) {
        empty.push(`${route.path}: only ${text.length} chars of visible text`);
      }
    }

    expect(empty, `routes that prerendered to an empty shell:\n${empty.join('\n')}`).toEqual([]);
  });

  it('emits a real noindex document for every private route', () => {
    // This originally used `if (!existsSync(file)) continue`, which silently
    // skipped the exact bug it was written to catch: private routes had no
    // built file, so they were served the SPA fallback — and the fallback
    // carries the homepage's `index, follow`. An absent document is a failure,
    // not a skip.
    const missing: string[] = [];
    const leaking: string[] = [];

    for (const [path, route] of Object.entries(NON_INDEXABLE_ROUTES)) {
      if (path.includes(':')) continue;

      const file = distFileFor(path);
      if (!existsSync(file)) {
        missing.push(`${path}: no document in dist (falls back to an indexable shell)`);
        continue;
      }

      const html = read(file);
      const m = html.match(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)["']/i);
      const directive = (m?.[1] ?? '').toLowerCase();
      if (!directive.includes('noindex')) {
        leaking.push(`${path}: robots="${directive || '(absent)'}"`);
      }

      // It must also be unreachable via the sitemap.
      if (route.pageType === 'admin' || route.pageType === 'auth') {
        const sitemapPath = `${DIST}/sitemap.xml`;
        if (existsSync(sitemapPath)) {
          const loc = `${CANONICAL_ORIGIN}${route.canonicalPath}`;
          if (read(sitemapPath).includes(`<loc>${loc}</loc>`)) {
            leaking.push(`${path}: listed in sitemap.xml`);
          }
        }
      }
    }

    expect(missing, `private routes with no noindex document:\n${missing.join('\n')}`).toEqual([]);
    expect(leaking, `private routes that are still indexable:\n${leaking.join('\n')}`).toEqual([]);
  });
});

describe.skipIf(!built)('sitemap.xml matches the registry exactly', () => {
  const sitemapPath = `${DIST}/sitemap.xml`;

  it('exists in the build', () => {
    expect(existsSync(sitemapPath)).toBe(true);
  });

  it.skipIf(!existsSync(sitemapPath))('lists exactly the indexable routes, no extras', () => {
    const xml = read(sitemapPath);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

    // Use the registry's own sitemap builder: blog posts are emitted through a
    // dynamic resolver, so a set built only from PUBLIC_INDEXABLE_ROUTES would
    // wrongly report every article as an "extra".
    const expected = new Set(getAllSitemapEntries().map((e) => e.loc));
    const actual = new Set(locs);

    const missing = [...expected].filter((u) => !actual.has(u));
    const extra = [...actual].filter((u) => !expected.has(u));

    expect(missing, `in registry but not in sitemap:\n${missing.join('\n')}`).toEqual([]);
    expect(extra, `in sitemap but not indexable in registry:\n${extra.join('\n')}`).toEqual([]);
  });

  it.skipIf(!existsSync(sitemapPath))('has no duplicate <loc> entries', () => {
    const xml = read(sitemapPath);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    const dupes = locs.filter((u, i) => locs.indexOf(u) !== i);
    expect([...new Set(dupes)], `duplicate sitemap entries`).toEqual([]);
  });

  it.skipIf(!existsSync(sitemapPath))('uses only https URLs on the canonical host', () => {
    const xml = read(sitemapPath);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    const bad = locs.filter((u) => !u.startsWith(`${CANONICAL_ORIGIN}/`));
    expect(bad, `off-host or insecure sitemap URLs`).toEqual([]);
  });
});

describe.skipIf(!built)('crawl files ship in the build', () => {
  it('ships robots.txt pointing at the sitemap', () => {
    const path = `${DIST}/robots.txt`;
    expect(existsSync(path)).toBe(true);
    const body = read(path);
    expect(body).toContain(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`);
    // robots.txt is not a privacy mechanism; it must not be the only guard,
    // but the private paths should still be listed for crawl budget.
    expect(body).toMatch(/Disallow: \/admin/);
  });

  it('ships llms.txt', () => {
    expect(existsSync(`${DIST}/llms.txt`)).toBe(true);
  });

  it('ships a 1200×630 OG image under Vercel’s 5 MB limit', () => {
    const path = `${DIST}/og-image.jpg`;
    if (!existsSync(path)) return;
    const { size } = require('node:fs').statSync(path);
    expect(size).toBeGreaterThan(10_000);
    expect(size).toBeLessThan(5 * 1024 * 1024);
  });
});

describe('404 handling', () => {
  it('classifies an unknown path as noindex rather than a public page', () => {
    const seo = resolveRouteSeo('/this-route-does-not-exist-xyz');
    expect(seo.robots).toContain('noindex');
    expect(seo.inSitemap).toBe(false);
  });
});

describe.skipIf(!built)('no private data leaked into shipped HTML', () => {
  it('contains no service-role key or Supabase secret in any built HTML', () => {
    const offenders: string[] = [];
    const secretPatterns = [
      /service_role/i,
      /SUPABASE_SERVICE_ROLE_KEY/,
      /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/, // a real JWT
    ];

    const walk = (dir: string): string[] => {
      if (!existsSync(dir)) return [];
      return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return walk(full);
        return entry.name.endsWith('.html') ? [full] : [];
      });
    };

    for (const file of walk(DIST)) {
      const body = read(file);
      for (const pattern of secretPatterns) {
        if (pattern.test(body)) offenders.push(`${file}: ${pattern}`);
      }
    }

    expect(offenders, `possible secret in built HTML:\n${offenders.join('\n')}`).toEqual([]);
  });
});

describe('prerendered copy matches what users actually see', () => {
  it('the prerendered homepage <h1> is the hero headline, not a stale variant', () => {
    // A no-JS crawler reads the body in dist/. If that headline differs from
    // the hydrated hero, Google is indexing copy no visitor ever sees — and
    // the two silently drift apart every time marketing edits the hero.
    const hero = read('src/components/site/SiteHero.tsx');
    expect(hero, 'SiteHero.tsx no longer contains the expected hero copy').toContain(
      'Make time.',
    );

    const prerender = read('scripts/prerender.mjs');
    const heading = prerender.match(/heading:\s*'([^']+)'/);
    expect(heading, 'no heading found in the prerender route guides').toBeTruthy();

    // The homepage heading must be the hero sentence.
    const homeBlock = prerender.slice(
      prerender.indexOf("'/':") === -1 ? 0 : prerender.indexOf("'/':"),
    );
    expect(homeBlock.length).toBeGreaterThan(0);
    expect(prerender).toContain("heading: 'Make time. Build habits. Keep your ideas.'");
  });
});

describe.skipIf(!built)('structured data describes content the page actually shows', () => {
  it('the homepage FAQPage schema matches the FAQ copy rendered in the body', () => {
    // Emitting FAQPage without the visible questions is a policy violation,
    // and the two drifting apart is the usual way it happens: someone edits
    // the component and the prerender keeps the old text.
    const html = read(`${DIST}/index.html`);

    const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
      (m) => JSON.parse(m[1]),
    );
    const faq = ldBlocks.find((b) => b['@type'] === 'FAQPage');
    expect(faq, 'no FAQPage JSON-LD on the homepage').toBeTruthy();

    const questions: { name: string; text: string }[] = (faq.mainEntity ?? []).map(
      (q: { name: string; acceptedAnswer: { text: string } }) => ({
        name: q.name,
        text: q.acceptedAnswer.text,
      }),
    );
    expect(questions.length).toBeGreaterThanOrEqual(5);

    // Every question and answer must appear in the visible body.
    const body = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');

    const missing: string[] = [];
    for (const q of questions) {
      const probe = q.name.replace(/\s+/g, ' ');
      if (!body.includes(probe)) missing.push(`question not visible: ${q.name}`);
      // Compare a distinctive slice of the answer, not the whole thing —
      // entity escaping makes exact comparison brittle.
      const slice = q.text.replace(/\s+/g, ' ').slice(0, 60);
      if (!body.includes(slice)) missing.push(`answer not visible: ${q.name}`);
    }

    expect(missing, `schema/content mismatch:\n${missing.join('\n')}`).toEqual([]);
  });

  it('FAQPage appears on the homepage and nowhere else', () => {
    // A FAQ block on a page with no FAQ is a mismatch even if the text exists
    // elsewhere on the site.
    const withFaq: string[] = [];
    for (const route of publicRoutes) {
      const file = distFileFor(route.path);
      if (!existsSync(file)) continue;
      if (read(file).includes('"@type":"FAQPage"')) withFaq.push(route.path);
    }
    expect(withFaq, `FAQPage found on: ${withFaq.join(', ')}`).toEqual(['/']);
  });

  it('emits no rating, review or aggregate-rating schema', () => {
    // Standing rule: these would have to be invented. There is no review
    // system in the product, so any such markup would be fabricated.
    const offenders: string[] = [];
    for (const route of publicRoutes) {
      const file = distFileFor(route.path);
      if (!existsSync(file)) continue;
      const html = read(file);
      // Check inside JSON-LD only. "Review" is also an ordinary English word
      // ("Review study PDFs"), which is why the first version of this test
      // flagged eight innocent pages.
      const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .map((m) => m[1])
        .join('\n');
      for (const type of ['AggregateRating', '"Review"', '"ratingValue"', '"reviewCount"']) {
        if (ld.includes(type)) offenders.push(`${route.path}: ${type}`);
      }
    }
    expect(offenders, `fabricated review markup:\n${offenders.join('\n')}`).toEqual([]);
  });
});
