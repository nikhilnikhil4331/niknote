// ============================================================
// Prerender integrity guard.
//
// NikNote is a client-rendered SPA. scripts/prerender.mjs writes a real HTML
// file per indexable route so search engines stop seeing 37 identical
// documents. These assertions fail CI if that output regresses.
//
// Requires `npm run build` to have run first (CI does this before tests).
// ============================================================
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');

function readIfExists(p: string): string | null {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

function fileForRoute(routePath: string): string {
  const clean = routePath === '/' ? '' : routePath.replace(/^\//, '');
  return clean ? path.join(dist, clean, 'index.html') : path.join(dist, 'index.html');
}

function sitemapRoutes(): string[] {
  const xml = readIfExists(path.join(root, 'public/sitemap.xml'));
  if (!xml) return [];
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  return locs.map((loc) => new URL(loc).pathname);
}

function h1Count(html: string): number {
  return (html.match(/<h1[\s>]/gi) || []).length;
}

function jsonLdBlocks(html: string): string[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (m) => m[1],
  );
}

describe('prerender output', () => {
  let routes: string[] = [];

  beforeAll(() => {
    routes = sitemapRoutes();
  });

  it('the sitemap actually lists routes', () => {
    expect(routes.length).toBeGreaterThan(10);
  });

  it('every sitemap route has its own HTML file', () => {
    const missing: string[] = [];
    for (const route of routes) {
      if (!fs.existsSync(fileForRoute(route))) missing.push(route);
    }
    expect(missing, `routes without prerendered HTML: ${missing.join(', ')}`).toEqual([]);
  });

  it('every prerendered page has exactly one H1 and one canonical', () => {
    for (const route of routes) {
      const html = readIfExists(fileForRoute(route));
      if (!html) continue;
      expect(h1Count(html), `H1 count on ${route}`).toBe(1);
      const canonicals = html.match(/rel="canonical"/g) || [];
      expect(canonicals.length, `canonical count on ${route}`).toBe(1);
    }
  });

  it('no two pages share a title or a canonical URL', () => {
    const titles = new Map<string, string>();
    const canonicals = new Map<string, string>();

    for (const route of routes) {
      const html = readIfExists(fileForRoute(route));
      if (!html) continue;

      const title = /<title>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() || '';
      expect(title.length, `empty title on ${route}`).toBeGreaterThan(0);
      if (titles.has(title)) {
        throw new Error(`duplicate title "${title}" on ${route} and ${titles.get(title)}`);
      }
      titles.set(title, route);

      const canonical = /<link\s+rel="canonical"\s+href="([^"]+)"/i.exec(html)?.[1] || '';
      expect(canonical, `missing canonical on ${route}`).toMatch(/^https:\/\/www\.niknote\.online/);
      if (canonicals.has(canonical)) {
        throw new Error(`duplicate canonical ${canonical} on ${route} and ${canonicals.get(canonical)}`);
      }
      canonicals.set(canonical, route);
    }
  });

  it('every page carries valid JSON-LD structured data', () => {
    for (const route of routes) {
      const html = readIfExists(fileForRoute(route));
      if (!html) continue;
      const blocks = jsonLdBlocks(html);
      // One primary block per page. The homepage legitimately carries two:
      // WebApplication plus FAQPage, because it is the only page that renders
      // the FAQ. Anything beyond that is a duplicate-graph bug.
      const max = route === '/' ? 2 : 1;
      expect(blocks.length, `JSON-LD count on ${route}`).toBeLessThanOrEqual(max);
      expect(blocks.length, `JSON-LD missing on ${route}`).toBeGreaterThanOrEqual(1);

      for (const block of blocks) {
        const parsed = JSON.parse(block);
        expect(parsed['@context'], `bad @context on ${route}`).toBe('https://schema.org');
        expect(typeof parsed['@type'], `bad @type on ${route}`).toBe('string');
      }
    }
  });

  it('every page keeps the app bundle so the SPA still boots', () => {
    for (const route of routes) {
      const html = readIfExists(fileForRoute(route));
      if (!html) continue;
      expect(html, `missing module script on ${route}`).toMatch(/<script type="module"[^>]+src="\/assets\//);
      expect(html, `missing #root on ${route}`).toMatch(/<div id="root">/);
    }
  });

  it('pages contain real body text, not just a loading shell', () => {
    for (const route of routes) {
      const html = readIfExists(fileForRoute(route));
      if (!html) continue;
      const body = /<div id="root">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? '';
      const text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      expect(text.length, `too little crawlable text on ${route}`).toBeGreaterThan(80);
    }
  });

  it('prerenders useful homepage copy and valid route-specific social preview metadata', () => {
    const home = readIfExists(fileForRoute('/')) || '';
    // The exact wording belongs to the copywriter; the properties are the
    // contract. The homepage used to be titled after one tool, which is why a
    // search for "PDF to video" never reached it.
    const homeTitle = home.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
    expect(homeTitle).toMatch(/handwriting/i);
    expect(homeTitle).toMatch(/PDF/i);
    expect(homeTitle).toMatch(/NikNote/);
    expect(home).toContain('<meta name="description" content="');
    // The description must name the video feature: it is the one capability
    // the site could not previously answer a query for.
    const homeDesc = home.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
    expect(homeDesc).toMatch(/video/i);
    expect(home).toContain('<h1>Type it. Write it. Make it yours.</h1>');
    expect(home).toContain('Create a handwritten-style page');
    expect(home).toContain('https://www.niknote.online/og-image.jpg');
    expect(home).not.toContain('https://www.niknote.online/og-image.png');

    const blogPost = readIfExists(fileForRoute('/blog/how-to-convert-text-to-handwriting')) || '';
    expect(blogPost).toContain('<meta property="og:type" content="article" />');
    expect(blogPost).toContain('<meta property="article:published_time" content="2026-06-29" />');
    expect(blogPost).toContain('<meta name="twitter:image" content="https://www.niknote.online/og-image.jpg" />');
  });

  it('vercel.json routes every prerendered page before the SPA catch-all', () => {
    const cfg = JSON.parse(readIfExists(path.join(root, 'vercel.json')) || '{}');
    const rewrites: { source: string; destination: string }[] = cfg.rewrites || [];

    // The SPA fallback used to be a literal `/(.*)`. It carries a negative
    // lookahead now so that a missing chunk under /assets is answered with a
    // 404 instead of the app shell — serving HTML to a code request is what
    // produced the "App update ho raha hai" trap. What this test cares about is
    // unchanged: a fallback exists, it lands on index.html, and every public
    // route is matched before it.
    const catchAllIndex = rewrites.findIndex(
      (r) => r.destination === '/index.html' && r.source !== '/',
    );
    expect(catchAllIndex, 'SPA catch-all rewrite must exist').toBeGreaterThan(-1);
    // Assets are protected by an earlier rule rather than by narrowing the
    // catch-all: Vercel rejects negative lookaheads in `source` outright.
    const assetIndex = rewrites.findIndex((r) => r.source === '/assets/(.*)');
    expect(assetIndex, '/assets must be matched before the catch-all').toBeGreaterThan(-1);
    expect(assetIndex).toBeLessThan(catchAllIndex);

    const destinations = new Set(rewrites.slice(0, catchAllIndex).map((r) => r.destination));
    const uncovered: string[] = [];

    for (const route of routes) {
      if (route === '/') continue;
      if (route.startsWith('/blog/')) {
        if (!destinations.has('/blog/:slug/index.html')) uncovered.push(route);
        continue;
      }
      if (!destinations.has(`${route}/index.html`)) uncovered.push(route);
    }

    expect(uncovered, `sitemap routes with no rewrite before catch-all: ${uncovered.join(', ')}`).toEqual([]);
  });
});
