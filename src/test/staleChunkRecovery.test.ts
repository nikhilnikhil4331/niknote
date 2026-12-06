// ============================================================
// Stale-chunk recovery — "App update ho raha hai…" must never be a dead end.
//
// Two separate bugs made that screen appear and then trap the reader:
//
// 1. The catch-all rewrite `/(.*) -> /index.html` also matched asset requests.
//    A lazy page asked for a chunk the new deploy no longer has, the CDN
//    answered with HTML, and the browser reported "Failed to fetch dynamically
//    imported module". The route boundary correctly identified that as a chunk
//    error — but the error it reported had a *wrong* cause, which made the
//    recovery path look broken when it was really the routing.
//
// 2. The boundary reloads at most twice per tab (it used to loop forever). Once
//    that budget was spent it still rendered the "Fresh copy load ho rahi hai —
//    ek second do" panel: a spinner, no button, and nothing in flight. Infinite
//    fake progress. Nobody reloads a screen that says it is already loading.
//
// These tests pin both: assets must fall through to the filesystem, and the
// stuck state must offer the reader a way out.
// ============================================================

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
const boundary = fs.readFileSync('src/components/RouteErrorBoundary.tsx', 'utf8');

describe('the catch-all rewrite leaves static assets alone', () => {
  const rewrites: { source: string; destination: string }[] = vercel.rewrites;

  it('does not send every path to index.html', () => {
    // The literal `/(.*)` catch-all is the bug: it cannot tell a route from a
    // missing chunk. Whatever replaces it must be narrower than that.
    const nakedCatchAll = rewrites.some(r => r.source === '/(.*)' && r.destination === '/index.html');
    expect(nakedCatchAll).toBe(false);
  });

  it('excludes the asset directories from the SPA fallback', () => {
    const fallback = rewrites.find(r => r.destination === '/index.html' && r.source !== '/');
    expect(fallback).toBeDefined();
    // A negative lookahead is the only way to express "anything except these"
    // in Vercel's path-to-regexp dialect without listing every extension.
    expect(fallback!.source).toContain('(?!');
    expect(fallback!.source).toContain('assets/');
  });

  it('keeps /assets paths resolvable as real files', () => {
    // Belt and braces: even if the lookahead above is ever edited away, a
    // dedicated asset rewrite keeps `/assets/foo.js` from becoming HTML.
    const assetRule = rewrites.find(r => r.source.startsWith('/assets/'));
    expect(assetRule).toBeDefined();
    expect(assetRule!.destination).toBe('/assets/$1');
  });

  it('still falls back to index.html for ordinary client routes', () => {
    const fallback = rewrites.find(r => r.destination === '/index.html' && r.source !== '/');
    expect(fallback).toBeDefined();
    // The fallback must not accidentally exclude real app routes.
    const excluded = /\(\?!([^)]*)\)/.exec(fallback!.source)?.[1] ?? '';
    expect(excluded).not.toContain('study');
    expect(excluded).not.toContain('nikai');
  });
});

describe('the stale-chunk screen always offers a way out', () => {
  it('tracks whether a reload is actually in flight', () => {
    // Without this flag the panel cannot tell "reloading now" from "gave up",
    // which is exactly how the infinite spinner shipped.
    expect(boundary).toMatch(/reloading/);
    expect(boundary).toMatch(/MAX_AUTO_RELOADS/);
  });

  it('detects the exhausted state instead of assuming progress', () => {
    expect(boundary).toMatch(/reloadsExhausted/);
    // The ceiling must be reached via the same key the reload path writes.
    expect(boundary).toMatch(/niknote:chunk-reloads/);
  });

  it('offers a manual fresh load once the automatic budget is spent', () => {
    // The stuck branch needs its own handler that reloads with a cache buster.
    expect(boundary).toMatch(/handleFresh/);
    expect(boundary).toMatch(/handleResetAndReload/);
    expect(boundary).toMatch(/Fresh copy lo/);
    expect(boundary).toMatch(/Hard reload/);
  });

  it('does not claim a download is happening when none is', () => {
    // "Fresh copy load ho rahi hai" may only appear on the branch that is
    // genuinely reloading. In the source that means it sits behind the
    // `chunk && !stuck` condition.
    const stuckFree = boundary.replace(/\/\/.*$/gm, '');
    expect(stuckFree).toMatch(/chunk && !stuck[\s\S]{0,700}Fresh copy load ho rahi hai/);
    expect(stuckFree).toMatch(/\) : chunk \?/);
    // And it must appear exactly once — if it shows up in the stuck branch too,
    // the reader is being told a reload is happening when none is.
    expect(stuckFree.match(/Fresh copy load ho rahi hai/g)?.length).toBe(1);
  });

  it('warns the reader that their data is safe in the stuck branch', () => {
    // The screen appears on a route the reader chose; the rest of the app has
    // not lost anything, and saying so stops the panic reload-spam.
    expect(boundary).toMatch(/data safe hai/);
  });
});

describe('the service worker never answers a code request with HTML', () => {
  // This was the actual mechanism behind the stuck screen, and it is nastier
  // than the routing bug because it poisons the cache too: a chunk that failed
  // to download got index.html cached *under the chunk's URL*, so the correct
  // chunk could never arrive even after the network came back.
  const sw = fs.readFileSync('public/sw.js', 'utf8');

  it('does not fall back to the app shell for every failed request', () => {
    expect(sw).not.toMatch(/caches\.match\(request\)\.then\(\(r\) => r \|\| caches\.match\('\/'\)/);
  });

  it('limits the shell fallback to navigations', () => {
    expect(sw).toMatch(/request\.mode === 'navigate'[\s\S]{0,200}caches\.match\('\/'\)/);
  });

  it('fails a missing code file with an error status, not a 200 body', () => {
    expect(sw).toMatch(/status:\s*504/);
    // The old behaviour: a 503 with a plain-text body for everything. Also a
    // lie for a .js request, but the silent 200-with-HTML was the bad one.
    expect(sw).not.toMatch(/new Response\('Offline', \{ status: 503 \}\)\);/);
  });

  it('bumps the cache version so broken entries are evicted', () => {
    const version = /CACHE_VERSION = 'v(\d+)\.(\d+)\.(\d+)'/.exec(sw);
    expect(version).toBeDefined();
    const [major, minor] = [Number(version![1]), Number(version![2])];
    // Anything at or below the version that shipped the HTML-for-JS fallback
    // keeps those poisoned entries alive in installed browsers.
    expect(major * 100 + minor).toBeGreaterThanOrEqual(900);
  });
});

describe('hard reload actually clears a poisoned cache', () => {
  it('drops service worker caches before reloading', () => {
    // A chunk cached with the wrong content type cannot be fixed by reloading —
    // the same bad bytes are served again. The purge is the point of the button.
    expect(boundary).toMatch(/caches\.keys\(\)/);
    expect(boundary).toMatch(/caches\.delete/);
    expect(boundary).toMatch(/getRegistrations\(\)/);
    expect(boundary).toMatch(/unregister\(\)/);
  });

  it('leaves localStorage alone', () => {
    // Habits, notes and settings are in localStorage. Losing them to fix a
    // cache would be a worse bug than the one being fixed.
    expect(boundary).not.toMatch(/localStorage\.(clear|removeItem)/);
  });
});
