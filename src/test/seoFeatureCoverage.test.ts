// ============================================================
// SEO must describe the product, not a corner of it.
//
// THE BUG THIS GUARDS.
//
// The SEO build was accurate about one thing — text-to-handwriting — and silent
// about nearly everything else. The PDF studio, OCR, the study video, tasks,
// calendar, focus, habits, the money tracker: all shipped, all reachable, and
// none of them named in a title, a description or structured data. A person
// searching "PDF to video" or "compress PDF under 2 MB" had nothing to land on.
//
// Worse, /study was missing from the route registry, which does not mean
// "unlisted" — an unknown path resolves to the not-found entry, so the single
// most distinctive feature in the product was telling crawlers it did not
// exist.
//
// These tests pin the properties that make the coverage real:
//
//   1. The manifest names every capability the product offers.
//   2. Every manifest href resolves to a route that exists.
//   3. The public site actually carries those words — in the registry, in the
//      prerendered HTML, and in structured data — not just in the manifest.
//   4. No feature is only reachable from the JS bundle.
// ============================================================

import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_FEATURES, FEATURE_GROUPS, PRODUCT_ONE_LINER } from '@/content/features';
import { PUBLIC_INDEXABLE_ROUTES } from '@/lib/seoConfig';

const indexHtml = 'dist/features/index.html';
const studyHtml = 'dist/study/index.html';
const homeHtml = 'dist/index.html';

function read(path: string): string {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

/** Strip tags and script bodies so assertions look at visible text only. */
function visibleText(html: string): string {
  const noScripts = html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  const noStyles = noScripts.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  return noStyles
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every public route path, normalised. */
const publicPaths = new Set(PUBLIC_INDEXABLE_ROUTES.map((r) => r.path));

describe('the feature manifest is the product, and the product ships', () => {
  it('names every capability the workspace offers', () => {
    // One assertion per capability the user asked to see covered. If a feature
    // is dropped from the manifest, this fails by name and says which.
    const required = [
      'text-to-handwriting',
      'handwriting-styles',
      'scan-notes',
      'notes-editor',
      'templates',
      'playground',
      'pdf-editor',
      'pdf-tools',
      'pdf-convert',
      'image-to-pdf',
      'pdf-compress',
      'pdf-text',
      'study-video',
      'study-summary',
      'study-diagrams',
      'ai-assistant',
      'ai-solver',
      'flashcards',
      'tasks',
      'calendar',
      'focus',
      'habits',
      'routine',
      'money',
      'workflows',
      'board',
      'qr-share',
      'offline',
    ];
    const ids = ALL_FEATURES.map((f) => f.id);
    for (const id of required) {
      expect(ids, `feature "${id}" is missing from the manifest`).toContain(id);
    }
  });

  it('explicitly covers PDF studio, video and AI-generated video', () => {
    // The three the user named by hand. Kept separate so a regression message
    // says which one broke instead of pointing at a 28-id list.
    const byId = new Map(ALL_FEATURES.map((f) => [f.id, f]));

    expect(byId.has('pdf-tools')).toBe(true);
    expect(byId.has('pdf-editor')).toBe(true);
    expect(byId.has('pdf-convert')).toBe(true);
    expect(byId.has('pdf-compress')).toBe(true);

    const video = byId.get('study-video');
    expect(video, 'the study-video feature must exist').toBeTruthy();
    expect(video!.href).toBe('/study');
    // The words a person actually types have to be in the keyword list, or the
    // manifest is describing the feature in our vocabulary, not theirs.
    const words = video!.keywords.join(' ').toLowerCase();
    expect(words).toContain('pdf to video');
    expect(words).toContain('ai generated study video');
  });

  it('gives every feature a name, a sentence, a route and search terms', () => {
    const problems: string[] = [];
    for (const f of ALL_FEATURES) {
      if (!f.name.trim()) problems.push(`${f.id}: empty name`);
      if (f.summary.length < 40) problems.push(`${f.id}: summary too short to be useful`);
      if (!f.href.startsWith('/')) problems.push(`${f.id}: href must be site-relative`);
      if (f.keywords.length < 2) problems.push(`${f.id}: needs at least two search terms`);
      // A summary is quoted in meta descriptions and JSON-LD. A trailing
      // fragment or a newline breaks both.
      if (/[\n\r]/.test(f.summary)) problems.push(`${f.id}: summary contains a newline`);
    }
    expect(problems).toEqual([]);
  });

  it('points every feature at a route that exists', () => {
    // A dead link in the catalogue is worse than no entry: the search engine
    // follows it, the reader bounces, and the page claiming 35 tools is proven
    // wrong on click. Public routes are in the registry; tool routes are
    // checked against the app's own route table so /tasks and /study count.
    const appSource = readFileSync('src/App.tsx', 'utf8');
    const appRoutes = new Set(
      [...appSource.matchAll(/path="(\/[^"*:]*)"/g)].map((m) =>
        m[1].length > 1 ? m[1].replace(/\/$/, '') : m[1],
      ),
    );
    const dead: string[] = [];
    for (const f of ALL_FEATURES) {
      const path = f.href.replace(/\/$/, '') || '/';
      const known = publicPaths.has(path) || appRoutes.has(path);
      if (!known) dead.push(`${f.id} → ${f.href}`);
    }
    expect(dead, `features pointing at routes that do not exist`).toEqual([]);
  });

  it('groups features without losing or duplicating any', () => {
    const grouped = FEATURE_GROUPS.flatMap((g) => g.features);
    expect(grouped.length).toBe(ALL_FEATURES.length);
    const ids = grouped.map((f) => f.id);
    expect(new Set(ids).size, 'duplicate feature ids').toBe(ids.length);
    // Groups are how a reader scans 35 items; an empty or single-item group is
    // a heading that costs a line and returns nothing.
    for (const g of FEATURE_GROUPS) {
      expect(g.features.length, `group "${g.id}" is too thin`).toBeGreaterThanOrEqual(3);
      expect(g.blurb.length).toBeGreaterThan(20);
    }
  });

  it('has a one-liner that names the breadth in one sentence', () => {
    expect(PRODUCT_ONE_LINER.length).toBeGreaterThan(80);
    const lower = PRODUCT_ONE_LINER.toLowerCase();
    for (const word of ['handwriting', 'pdf', 'video', 'notes']) {
      expect(lower, `the one-liner does not mention ${word}`).toContain(word);
    }
  });

  it('registers /study and /features as indexable', () => {
    // /study was the whole problem: an unregistered path resolves to the
    // not-found entry, so it shipped a noindex shell.
    expect(publicPaths.has('/study')).toBe(true);
    expect(publicPaths.has('/features')).toBe(true);
  });
});

describe('the built site carries the coverage, not just the manifest', () => {
  it('exists — the suite is meaningless without a build', () => {
    // These assertions read generated HTML. A missing dist means `npm run
    // build` has not run in this checkout, and a green run would be a lie.
    expect(existsSync(indexHtml), `${indexHtml} is missing — run: npm run build`).toBe(true);
    expect(existsSync(studyHtml), `${studyHtml} is missing — run: npm run build`).toBe(true);
    expect(existsSync(homeHtml), `${homeHtml} is missing — run: npm run build`).toBe(true);
  });

  it('the feature index names every feature in crawlable HTML', () => {
    const text = visibleText(read(indexHtml));
    const missing = ALL_FEATURES.filter((f) => !text.includes(f.name));
    expect(missing.map((f) => f.name), 'features not present in /features HTML').toEqual([]);
  });

  it('the feature index contains the search phrases, not only the names', () => {
    // This is the difference between a page that lists features and a page
    // that ranks for what people search. "PDF to video" has to be a string in
    // the document.
    const text = visibleText(read(indexHtml)).toLowerCase();
    const phrases = [
      'pdf to video',
      'ai generated study video',
      'compress pdf',
      'merge pdf',
      'pdf to word',
      'images to pdf',
      'handwriting to text',
      'habit tracker',
      'pomodoro',
      'flashcard maker',
      'expense tracker',
      'text to handwriting',
    ];
    const absent = phrases.filter((p) => !text.includes(p));
    expect(absent, 'search phrases missing from /features').toEqual([]);
  });

  it('the feature index declares itself a list of tools in structured data', () => {
    const html = read(indexHtml);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocks.length).toBeGreaterThanOrEqual(1);
    const parsed = blocks.map((m) => JSON.parse(m[1]));
    const list = parsed.find((b) => b['@type'] === 'ItemList');
    expect(list, 'no ItemList on /features').toBeTruthy();
    expect(list.numberOfItems).toBe(ALL_FEATURES.length);
    // Every item needs a URL, or it is a list of names with no way to act.
    for (const item of list.itemListElement) {
      expect(item.url, `item "${item.name}" has no url`).toMatch(/^https:\/\//);
    }
    const app = list.mainEntity;
    expect(app['@type']).toBe('WebApplication');
    expect(app.featureList.length).toBe(ALL_FEATURES.length);
  });

  it('the homepage structured data lists the features too', () => {
    const html = read(homeHtml);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    const webApp = blocks
      .map((m) => JSON.parse(m[1]))
      .find((b) => b['@type'] === 'WebApplication');
    expect(webApp, 'homepage has no WebApplication block').toBeTruthy();
    expect(webApp.featureList, 'homepage featureList missing').toBeTruthy();
    expect(webApp.featureList.length).toBe(ALL_FEATURES.length);
    // The one thing the homepage must never stop claiming.
    expect(webApp.featureList.join(' ')).toMatch(/handwriting/i);
    expect(webApp.featureList.join(' ')).toMatch(/video/i);
    expect(webApp.featureList.join(' ')).toMatch(/PDF/i);
  });

  it('/study is a real page, not the 404 shell', () => {
    const html = read(studyHtml);
    const text = visibleText(html);
    // It must say what it does, and it must not be the not-found copy.
    expect(text).toMatch(/narrated|narration/i);
    expect(text).toMatch(/video/i);
    expect(text).not.toMatch(/Page Not Found/i);
    // Enough text to be a page rather than a title and a link list.
    expect(text.length).toBeGreaterThan(1200);
    // And it must be indexable.
    const robots = html.match(/<meta name="robots" content="([^"]*)"/i);
    expect(robots?.[1] ?? '').toContain('index');
  });

  it('every indexable route names at least one real capability', () => {
    // A page whose title and description could describe any product is a
    // wasted page: it ranks for nothing and reads as filler. This checks that
    // each public route names something concrete from the catalogue.
    //
    // Matching is on a curated vocabulary of capability nouns rather than the
    // full keyword list. The keyword list is written for search engines
    // ("pdf to video", "merge pdf"); a page description writes "PDF editor" —
    // the same capability, different words. Demanding the literal phrase would
    // force every description into keyword-stuffed nonsense, so the test asks
    // the question that matters: does this page say what it is about?
    const CAPABILITY_WORDS = [
      'handwriting',
      'pdf',
      'notes',
      'note',
      'flashcard',
      'video',
      'ocr',
      'scan',
      'summary',
      'summar',
      'study',
      'worksheet',
      'template',
      'task',
      'calendar',
      'focus',
      'habit',
      'workflow',
      'marketplace',
      'integration',
      'skill',
      'money',
      'budget',
      'editor',
      'planner',
      'revision',
      'exam',
      'homework',
      'student',
      'teach',
      'pricing',
    ];
    const silent: string[] = [];
    for (const route of PUBLIC_INDEXABLE_ROUTES) {
      if (route.path.startsWith('/blog') || route.pageType === 'legal') continue;
      const haystack = `${route.title} ${route.description}`.toLowerCase();
      if (!CAPABILITY_WORDS.some((w) => haystack.includes(w))) silent.push(route.path);
    }
    expect(silent, 'public routes that name no capability').toEqual([]);
  });
});
