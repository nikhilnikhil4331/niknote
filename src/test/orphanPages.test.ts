// ============================================================
// Orphan-page detection.
//
// An orphan is a page nothing links to: it is in the sitemap, Google can
// fetch it, but no crawl path leads there and it earns almost no authority.
// It is one of the most common ways a new page silently never ranks.
//
// This suite crawls the *built* HTML — the same thing a crawler without
// JavaScript sees — and builds the real internal link graph from it. That
// matters: the React router's <Link>s are not in the no-JS body, only the
// prerendered "Related tools and guides" nav is. Checking the source would
// give a falsely healthy graph.
//
// Requires `npm run build`. Skips (rather than fails) when dist/ is absent so
// the unit-test job can run without a build; CI runs build → test.
// ============================================================

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CANONICAL_ORIGIN, PUBLIC_INDEXABLE_ROUTES } from '@/lib/seoConfig';

const DIST = 'dist';
const built = existsSync(`${DIST}/index.html`);
const read = (p: string) => readFileSync(p, 'utf8');

const publicRoutes = PUBLIC_INDEXABLE_ROUTES.filter(
  (r) => r.inSitemap && r.robots === 'index, follow',
);

/** `/blog/foo` → `dist/blog/foo/index.html`; `/` → `dist/index.html` */
function distFileFor(path: string): string {
  return path === '/' ? `${DIST}/index.html` : `${DIST}${path}/index.html`;
}

/**
 * Extract every internal link target from a built page, normalised to a
 * bare path. Ignores hash links, external origins, and static assets.
 */
function internalLinks(html: string): string[] {
  const hrefs = [...html.matchAll(/<a\s[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
  const paths: string[] = [];

  for (const href of hrefs) {
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;

    let path = href;
    if (href.startsWith(CANONICAL_ORIGIN)) path = href.slice(CANONICAL_ORIGIN.length);
    // Anything still carrying a scheme is external.
    if (/^[a-z]+:\/\//i.test(path) || path.startsWith('//')) continue;
    // Strip query/hash and trailing slash.
    path = path.split('#')[0].split('?')[0];
    if (/\.[a-z0-9]{2,5}$/i.test(path)) continue; // .jpg, .xml, .txt …
    path = path.replace(/\/+$/, '') || '/';
    if (!path.startsWith('/')) continue;
    paths.push(path);
  }
  return [...new Set(paths)];
}

interface Graph {
  outbound: Map<string, string[]>;
  inbound: Map<string, string[]>;
}

function buildGraph(): Graph {
  const outbound = new Map<string, string[]>();
  const inbound = new Map<string, string[]>();

  for (const route of publicRoutes) {
    const file = distFileFor(route.path);
    if (!existsSync(file)) continue;
    const links = internalLinks(read(file)).filter((p) =>
      publicRoutes.some((r) => r.path === p),
    );
    outbound.set(route.path, links);
  }

  for (const [from, tos] of outbound) {
    for (const to of tos) {
      inbound.set(to, [...(inbound.get(to) ?? []), from]);
    }
  }
  return { outbound, inbound };
}

describe.skipIf(!built)('internal linking: no page is an orphan', () => {
  const graph = built ? buildGraph() : { outbound: new Map(), inbound: new Map() };

  it('every public page has at least two internal links pointing at it', () => {
    // Two, not one: a single inbound link means one deleted nav entry orphans
    // the page entirely. The homepage is exempt — it is linked from the logo
    // on every page, which this crawler cannot see.
    const orphans: string[] = [];

    for (const route of publicRoutes) {
      if (route.path === '/') continue;
      const count = (graph.inbound.get(route.path) ?? []).length;
      if (count < 2) {
        const sources = graph.inbound.get(route.path) ?? [];
        orphans.push(
          `${route.path}: ${count} inbound link(s)` +
            (sources.length ? ` from ${sources.join(', ')}` : ' — unreachable from any page'),
        );
      }
    }

    expect(orphans, `pages with too few inbound links:\n${orphans.join('\n')}`).toEqual([]);
  });

  it('every public page links out to at least one other page', () => {
    // A page with no outbound links is a dead end: crawlers reach it and stop.
    const dead: string[] = [];

    for (const route of publicRoutes) {
      if (!existsSync(distFileFor(route.path))) continue;
      const links = graph.outbound.get(route.path) ?? [];
      if (links.length < 1) dead.push(`${route.path}: no internal links out`);
    }

    expect(dead, `dead-end pages:\n${dead.join('\n')}`).toEqual([]);
  });

  it('links are not all one-way — the graph is not a star around the homepage', () => {
    // If every page only links to "/", the graph is a hub with no edges
    // between siblings, and topical clusters never form.
    const siblingLinks = [...graph.outbound.entries()].filter(([from, tos]) =>
      tos.some((to) => to !== '/' && to !== from),
    );

    expect(
      siblingLinks.length,
      'only the homepage is being linked from anywhere — add sibling links',
    ).toBeGreaterThan(publicRoutes.length / 2);
  });

  it('no page links to itself', () => {
    const selfLinks: string[] = [];
    for (const [from, tos] of graph.outbound) {
      if (tos.includes(from)) selfLinks.push(from);
    }
    expect(selfLinks, `pages linking to themselves:\n${selfLinks.join('\n')}`).toEqual([]);
  });

  it('no internal link points at a path that is not a public page', () => {
    // Catches a nav entry pointing at a deleted route, or a link to a private
    // page (which would leak its URL into crawlable HTML).
    const broken: string[] = [];

    for (const route of publicRoutes) {
      const file = distFileFor(route.path);
      if (!existsSync(file)) continue;
      const html = read(file);
      for (const href of [...html.matchAll(/<a\s[^>]*href="(\/[^"#?]*)"/gi)].map((m) => m[1])) {
        const path = href.replace(/\/+$/, '') || '/';
        if (/\.[a-z0-9]{2,5}$/i.test(path)) continue;
        if (path.startsWith('/editor/')) continue; // guest workspace, not a public page
        const known =
          publicRoutes.some((r) => r.path === path) ||
          path.startsWith('/blog/') ||
          ['/editor/new', '/templates'].includes(path);
        if (!known) broken.push(`${route.path} → ${path}`);
      }
    }

    expect(broken, `links to unknown or private paths:\n${broken.join('\n')}`).toEqual([]);
  });
});

describe.skipIf(!built)('blog articles are not orphaned', () => {
  it('every prerendered article is linked from the blog index', () => {
    const indexPath = `${DIST}/blog/index.html`;
    if (!existsSync(indexPath)) return;

    const indexHtml = read(indexPath);
    const articleDirs = existsSync(`${DIST}/blog`)
      ? readdirSync(`${DIST}/blog`, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => `/blog/${e.name}`)
      : [];

    expect(articleDirs.length).toBeGreaterThan(0);

    const unlinked = articleDirs.filter((p) => !indexHtml.includes(`href="${p}"`));
    expect(unlinked, `articles missing from the blog index:\n${unlinked.join('\n')}`).toEqual([]);
  });
});
