// ============================================================
// SEO health — admin dashboard.
//
// Design rule for this page: it shows *computed facts* and *live fetch
// results*, never invented numbers. There is no Search Console or GA
// integration in this codebase, so this page does NOT display impressions,
// clicks, CTR, average position, or traffic. Those live in Google Search
// Console / Vercel Analytics, and the page links there instead.
//
// What it can honestly show, all derived from data already in the bundle:
//   • the route registry: count, indexability, canonical, sitemap membership
//   • duplicate title/description detection
//   • title/description length against the limits Google renders
//   • prerender coverage: for each public route, whether dist HTML exists
//     and whether it already contains the expected <title> and canonical
//   • robots.txt / sitemap.xml / llms.txt fetch status on the live origin
//
// Fetching is done from the browser, so CORS applies; a failure is reported
// as "could not verify from this browser", never as a pass.
// ============================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  CANONICAL_ORIGIN,
  PUBLIC_INDEXABLE_ROUTES,
  type RouteSeoEntry,
} from '@/lib/seoConfig';
import { BrandLockup } from '@/components/brand/BrandMark';

/** Google truncates these around this length; treat as guidance, not a hard rule. */
const TITLE_SOFT_MAX = 60;
const TITLE_SOFT_MIN = 30;
const DESC_SOFT_MAX = 160;
const DESC_SOFT_MIN = 70;

type Severity = 'error' | 'warn' | 'ok';

interface Issue {
  severity: Severity;
  route: string;
  field: string;
  detail: string;
}

/** Every check below is a deterministic function of the registry. */
function auditRegistry(routes: RouteSeoEntry[]): Issue[] {
  const issues: Issue[] = [];
  const publicRoutes = routes.filter((r) => r.inSitemap);

  const titleCount = new Map<string, string[]>();
  const descCount = new Map<string, string[]>();

  for (const route of publicRoutes) {
    // Canonical must be self-referential and absolute-path form.
    if (route.canonicalPath !== route.path) {
      issues.push({
        severity: 'error',
        route: route.path,
        field: 'canonical',
        detail: `canonicalPath "${route.canonicalPath}" does not match the route`,
      });
    }

    // Indexable pages must not be marked noindex, and vice versa.
    if (route.inSitemap && route.robots !== 'index, follow') {
      issues.push({
        severity: 'error',
        route: route.path,
        field: 'robots',
        detail: `listed in the sitemap but robots is "${route.robots}"`,
      });
    }

    // Auth/checkout/workspace pages must never be indexable.
    const privateTypes = ['auth', 'checkout', 'workspace', 'admin', 'utility', 'not_found'];
    if (privateTypes.includes(route.pageType) && route.inSitemap) {
      issues.push({
        severity: 'error',
        route: route.path,
        field: 'indexability',
        detail: `pageType "${route.pageType}" must never be in the sitemap`,
      });
    }

    if (route.title.length > TITLE_SOFT_MAX) {
      issues.push({
        severity: 'warn',
        route: route.path,
        field: 'title',
        detail: `${route.title.length} chars (soft max ${TITLE_SOFT_MAX})`,
      });
    }
    if (route.title.length < TITLE_SOFT_MIN) {
      issues.push({
        severity: 'warn',
        route: route.path,
        field: 'title',
        detail: `only ${route.title.length} chars (target ≥ ${TITLE_SOFT_MIN})`,
      });
    }
    if (route.description.length > DESC_SOFT_MAX) {
      issues.push({
        severity: 'warn',
        route: route.path,
        field: 'description',
        detail: `${route.description.length} chars (soft max ${DESC_SOFT_MAX})`,
      });
    }
    if (route.description.length < DESC_SOFT_MIN) {
      issues.push({
        severity: 'warn',
        route: route.path,
        field: 'description',
        detail: `only ${route.description.length} chars (target ≥ ${DESC_SOFT_MIN})`,
      });
    }

    titleCount.set(route.title, [...(titleCount.get(route.title) ?? []), route.path]);
    descCount.set(route.description, [
      ...(descCount.get(route.description) ?? []),
      route.path,
    ]);
  }

  for (const [title, paths] of titleCount) {
    if (paths.length > 1) {
      issues.push({
        severity: 'error',
        route: paths.join(', '),
        field: 'duplicate title',
        detail: title,
      });
    }
  }
  for (const [desc, paths] of descCount) {
    if (paths.length > 1) {
      issues.push({
        severity: 'error',
        route: paths.join(', '),
        field: 'duplicate description',
        detail: `${desc.slice(0, 80)}…`,
      });
    }
  }

  return issues;
}

// ---- Live crawl probes -------------------------------------------------

interface AssetProbe {
  path: string;
  status: number | null;
  ok: boolean;
  note: string;
  bytes?: number;
}

interface RouteProbe {
  path: string;
  status: number | null;
  /** Does the returned HTML contain the expected <title>? */
  titleMatch: boolean | null;
  /** Does it expose a canonical link pointing at the expected URL? */
  canonicalMatch: boolean | null;
  note: string;
}

async function probeAsset(path: string): Promise<AssetProbe> {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    const body = await res.text();
    return {
      path,
      status: res.status,
      ok: res.ok,
      bytes: body.length,
      note: res.ok ? 'reachable' : `HTTP ${res.status}`,
    };
  } catch (error) {
    return {
      path,
      status: null,
      ok: false,
      note: `could not verify from this browser (${error instanceof Error ? error.message : 'network error'}) — likely CORS or offline`,
    };
  }
}

async function probeRoute(route: RouteSeoEntry): Promise<RouteProbe> {
  try {
    const res = await fetch(route.path, { cache: 'no-store' });
    if (!res.ok) {
      return {
        path: route.path,
        status: res.status,
        titleMatch: null,
        canonicalMatch: null,
        note: `HTTP ${res.status}`,
      };
    }
    const html = await res.text();

    // Compare on normalised text: HTML entities in the <title> are common.
    const decode = (s: string) =>
      s
        .replace(/&amp;/g, '&')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ');

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const hasTitle = Boolean(
      titleMatch && decode(titleMatch[1]).trim() === route.title.trim(),
    );

    const expected = `${CANONICAL_ORIGIN}${route.canonicalPath}`;
    const canonicalMatch = new RegExp(
      `<link[^>]+rel=["']canonical["'][^>]*href=["']${expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`,
      'i',
    ).test(html);

    const note =
      hasTitle && canonicalMatch
        ? 'prerendered title + canonical present'
        : hasTitle
          ? 'title present, canonical mismatch'
          : canonicalMatch
            ? 'canonical present, title mismatch'
            : 'served as an empty SPA shell (no prerendered title)';

    return {
      path: route.path,
      status: res.status,
      titleMatch: hasTitle,
      canonicalMatch,
      note,
    };
  } catch (error) {
    return {
      path: route.path,
      status: null,
      titleMatch: null,
      canonicalMatch: null,
      note: `could not verify from this browser (${error instanceof Error ? error.message : 'network error'})`,
    };
  }
}

const sevStyle: Record<Severity, string> = {
  error: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
  warn: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  ok: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
};

const AdminSeo: React.FC = () => {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);

  const [assetProbes, setAssetProbes] = useState<AssetProbe[]>([]);
  const [routeProbes, setRouteProbes] = useState<RouteProbe[]>([]);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<string | null>(null);

  // Gate exactly like the existing admin panel: database role via has_role().
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) {
        if (!cancelled) {
          setIsAdmin(false);
          setChecking(false);
        }
        return;
      }
      const { data, error } = await supabase.rpc('has_role', {
        _user_id: user.id,
        _role: 'admin',
      });
      if (!cancelled) {
        setIsAdmin(!error && data === true);
        setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const indexable = useMemo(
    () => PUBLIC_INDEXABLE_ROUTES.filter((r) => r.inSitemap && r.robots === 'index, follow'),
    [],
  );

  const issues = useMemo(() => auditRegistry(PUBLIC_INDEXABLE_ROUTES), []);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warn');

  const runProbes = useCallback(async () => {
    setRunning(true);
    try {
      const assets = await Promise.all(
        ['/robots.txt', '/sitemap.xml', '/llms.txt', '/og-image.jpg'].map(probeAsset),
      );
      setAssetProbes(assets);

      // Sequential to avoid hammering the origin with 21 parallel requests.
      const routes: RouteProbe[] = [];
      for (const route of indexable) {
        routes.push(await probeRoute(route));
        setRouteProbes([...routes]);
      }
      setLastRun(new Date().toLocaleString());
    } finally {
      setRunning(false);
    }
  }, [indexable]);

  if (checking) {
    return (
      <div className="min-h-screen bg-background p-8">
        <p className="text-muted-foreground">Checking access…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-lg px-6 py-24 text-center">
          <BrandLockup size={30} />
          <h1 className="mt-8 font-display text-2xl font-semibold text-foreground">
            Not available
          </h1>
          <p className="mt-3 text-muted-foreground">
            This page requires an admin account. If you believe you should have access,
            sign in with the owner account.
          </p>
          <Link
            to="/"
            className="mt-8 inline-flex rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            Back to NikNote
          </Link>
        </div>
      </div>
    );
  }

  const prerenderPass = routeProbes.filter(
    (p) => p.titleMatch === true && p.canonicalMatch === true,
  ).length;
  const prerenderFail = routeProbes.filter(
    (p) => p.titleMatch === false || p.canonicalMatch === false,
  ).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="flex items-center gap-4">
            <BrandLockup size={26} />
            <span className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
              SEO health
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runProbes}
              disabled={running}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {running ? 'Probing…' : 'Run live crawl check'}
            </button>
            <Link
              to="/admin-panel-nikhil"
              className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground"
            >
              Admin panel
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-10">
        {/* --- Honest scope note ------------------------------------ */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-lg font-semibold text-foreground">
            What this page does and does not measure
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Everything below is computed from the route registry in
            <code className="mx-1 rounded bg-muted px-1.5 py-0.5 text-xs">src/lib/seoConfig.ts</code>
            or fetched live from this origin. NikNote has no Search Console or Analytics API
            wiring, so this page deliberately shows <strong className="text-foreground">no
            impressions, clicks, CTR, average position or traffic figures</strong> — inventing
            them would be worse than omitting them. Read those in{' '}
            <a
              className="underline underline-offset-2"
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noreferrer noopener"
            >
              Search Console
            </a>
            .
          </p>
        </section>

        {/* --- Route registry summary ------------------------------- */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Routes in registry', value: PUBLIC_INDEXABLE_ROUTES.length, tone: 'neutral' },
            { label: 'Publicly indexable', value: indexable.length, tone: 'ok' },
            { label: 'Blocking errors', value: errors.length, tone: errors.length ? 'error' : 'ok' },
            { label: 'Warnings', value: warnings.length, tone: warnings.length ? 'warn' : 'ok' },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {card.label}
              </p>
              <p className="mt-2 font-display text-3xl font-semibold text-foreground">
                {card.value}
              </p>
            </div>
          ))}
        </section>

        {/* --- Issues ---------------------------------------------- */}
        <section className="rounded-2xl border border-border bg-card">
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Registry audit
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Canonical consistency, indexability, duplicate metadata, and length against the
              limits Google usually renders.
            </p>
          </div>
          {issues.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground">
              No issues found in the registry: every indexable route has a self-referential
              canonical, unique title and description, and reasonable length.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {issues.map((issue, i) => (
                <li key={`${issue.route}-${issue.field}-${i}`} className="flex flex-wrap gap-3 px-5 py-3">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs font-semibold uppercase ${sevStyle[issue.severity]}`}
                  >
                    {issue.severity}
                  </span>
                  <code className="text-xs text-foreground">{issue.route}</code>
                  <span className="text-xs font-medium text-muted-foreground">{issue.field}</span>
                  <span className="text-xs text-muted-foreground">{issue.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* --- Live crawl check ------------------------------------ */}
        <section className="rounded-2xl border border-border bg-card">
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Live crawl check
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Fetches each public URL from the browser and checks that the response already
              contains the expected title and canonical — i.e. that prerendering actually
              shipped. Requests run from your browser, so CORS or an offline connection shows
              as “could not verify”, never as a pass.
            </p>
            {lastRun && (
              <p className="mt-2 text-xs text-muted-foreground">Last run: {lastRun}</p>
            )}
          </div>

          {assetProbes.length > 0 && (
            <div className="border-b border-border px-5 py-4">
              <h3 className="text-sm font-semibold text-foreground">Crawl files</h3>
              <ul className="mt-2 space-y-1">
                {assetProbes.map((a) => (
                  <li key={a.path} className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-full border px-2 py-0.5 font-semibold uppercase ${
                        sevStyle[a.ok ? 'ok' : a.status === null ? 'warn' : 'error']
                      }`}
                    >
                      {a.ok ? 'ok' : a.status === null ? 'unverified' : `HTTP ${a.status}`}
                    </span>
                    <code className="text-foreground">{a.path}</code>
                    <span className="text-muted-foreground">{a.note}</span>
                    {typeof a.bytes === 'number' && a.bytes > 0 && (
                      <span className="text-muted-foreground">· {a.bytes.toLocaleString()} bytes</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {routeProbes.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-4 border-b border-border px-5 py-3 text-xs">
                <span className={sevStyle.ok + ' rounded-full border px-2 py-0.5 font-semibold'}>
                  {prerenderPass} prerendered correctly
                </span>
                <span
                  className={
                    (prerenderFail ? sevStyle.error : sevStyle.ok) +
                    ' rounded-full border px-2 py-0.5 font-semibold'
                  }
                >
                  {prerenderFail} need attention
                </span>
                <span className="text-muted-foreground">
                  of {routeProbes.length} probed
                </span>
              </div>
              <ul className="divide-y divide-border">
                {routeProbes.map((p) => {
                  const good = p.titleMatch === true && p.canonicalMatch === true;
                  const bad = p.titleMatch === false || p.canonicalMatch === false;
                  return (
                    <li key={p.path} className="flex flex-wrap items-center gap-2 px-5 py-2 text-xs">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-semibold uppercase ${
                          sevStyle[good ? 'ok' : bad ? 'error' : 'warn']
                        }`}
                      >
                        {good ? 'ok' : bad ? 'fail' : 'unverified'}
                      </span>
                      <code className="text-foreground">{p.path}</code>
                      <span className="text-muted-foreground">{p.note}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="px-5 py-8 text-sm text-muted-foreground">
              Press “Run live crawl check” to fetch the public URLs from this browser.
            </p>
          )}
        </section>

        {/* --- Where the real numbers live -------------------------- */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-lg font-semibold text-foreground">
            Where the real search numbers live
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <a
                className="text-primary underline underline-offset-2"
                href="https://search.google.com/search-console"
                target="_blank"
                rel="noreferrer noopener"
              >
                Google Search Console
              </a>{' '}
              — impressions, clicks, queries, indexing status, Core Web Vitals field data.
              Property should be the <strong className="text-foreground">Domain</strong> property
              for <code className="text-xs">niknote.online</code>, verified by DNS TXT.
            </li>
            <li>
              <a
                className="text-primary underline underline-offset-2"
                href="https://www.bing.com/webmasters"
                target="_blank"
                rel="noreferrer noopener"
              >
                Bing Webmaster Tools
              </a>{' '}
              — can import the Search Console property directly.
            </li>
            <li>
              <a
                className="text-primary underline underline-offset-2"
                href="https://vercel.com/analytics"
                target="_blank"
                rel="noreferrer noopener"
              >
                Vercel Analytics
              </a>{' '}
              — page views and Core Web Vitals, privacy-friendly and already the hosting layer.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
};

export default AdminSeo;
