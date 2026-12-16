import React, { useState } from 'react';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, supabase } from '@/integrations/supabase/client';
import { downloadProbe } from '@/lib/browserProbe';

/**
 * Standalone connectivity check for the admin edge functions.
 *
 * `/admin-login` reports every transport failure as "could not reach the admin
 * service", which is true but not actionable: a blocked origin, a dead network
 * and a stale build URL all read the same. This page removes the SDK from the
 * equation so the three cases can be told apart in one screenshot.
 *
 * It is deliberately plain: `fetch` with no wrapper, printing the raw status,
 * every response header and the body. Nothing here authenticates, and the
 * publishable key is public by design.
 */

interface ProbeResult {
  label: string;
  ok: boolean;
  status?: number;
  body?: string;
  error?: string;
  headers?: Record<string, string>;
  ms: number;
}

export default function AdminDiagnostics() {
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [busy, setBusy] = useState(false);

  const origin = typeof location === 'undefined' ? '(server)' : location.origin;

  /**
   * Puts the whole table on the clipboard as plain text.
   *
   * A screenshot of a scrolled panel loses the rows that matter, and the point
   * of this page is to be forwarded. Plain text also survives being pasted into
   * a chat window on a phone.
   */
  const copyReport = async () => {
    const lines = [
      `NikNote admin diagnostics — ${new Date().toISOString()}`,
      `origin: ${origin}`,
      `VITE_SUPABASE_URL: ${SUPABASE_URL || '<empty>'}`,
      `publishable key: ${SUPABASE_PUBLISHABLE_KEY ? `${SUPABASE_PUBLISHABLE_KEY.slice(0, 12)}… (${SUPABASE_PUBLISHABLE_KEY.length} chars)` : '<empty>'}`,
      `navigator.onLine: ${navigator.onLine}`,
      `in iframe: ${window.parent !== window}`,
      '',
      ...results.map((r) => {
        const head = `${r.label} -> ${r.status ? `HTTP ${r.status}` : r.ok ? 'OK' : 'NO RESPONSE'} (${r.ms} ms)`;
        const body = [r.error, r.body].filter(Boolean).join('\n');
        return body ? `${head}\n${body}` : head;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // Clipboard can be blocked; the table on screen is still readable.
    }
  };

  async function runProbe(label: string, fn: () => Promise<ProbeResult>) {
    const started = performance.now();
    try {
      const r = await fn();
      setResults((prev) => [...prev, { ...r, ms: Math.round(performance.now() - started) }]);
    } catch (err) {
      setResults((prev) => [
        ...prev,
        {
          label,
          ok: false,
          error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
          ms: Math.round(performance.now() - started),
        },
      ]);
    }
  }

  async function rawFetch(url: string, initWithKey: boolean): Promise<ProbeResult> {
    const endpoint = `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/${url}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(initWithKey ? { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}` } : {}),
      },
      body: JSON.stringify({ probe: true }),
    });
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headers[k] = v;
    });
    const body = await res.text();
    return {
      label: initWithKey ? `raw fetch (with key) → ${url}` : `raw fetch (no key) → ${url}`,
      ok: res.ok,
      status: res.status,
      body: body.slice(0, 1200),
      headers,
      ms: 0,
    };
  }

  async function runAll() {
    setBusy(true);
    setResults([]);

    // 1. The real thing, through the same SDK path /admin-login uses.
    await runProbe('supabase.functions.invoke("admin-auth")', async () => {
      const { data, error } = await supabase.functions.invoke('admin-auth', {
        body: { username: '__probe__', password: '__probe__' },
      });
      const status = (error as { context?: { status?: number } } | null)?.context?.status;
      return {
        label: 'supabase.functions.invoke("admin-auth")',
        ok: !error,
        status,
        body: JSON.stringify(data ?? null).slice(0, 800),
        error: error
          ? `${(error as Error).name}: ${(error as Error).message}${
              status === undefined ? ' (no HTTP status — never reached the server)' : ''
            }`
          : undefined,
        ms: 0,
      };
    });

    // 2. Plain fetch, no SDK. If this works and #1 does not, the SDK is the
    //    problem. If both fail the same way, it is the network or the origin.
    await runProbe('raw fetch (with key) → admin-auth', () => rawFetch('admin-auth', true));

    // 3. Plain POST with no credentials at all: isolates "our key handling" from
    //    "the request cannot leave the browser".
    await runProbe('raw fetch (no key) → admin-auth', () => rawFetch('admin-auth', false));

    // 4. Our own origin. If THIS fails too then nothing is leaving the tab, and
    //    the problem is not Supabase at all.
    await runProbe('GET /api/admin-login (same origin)', async () => {
      const res = await fetch('/api/admin-login', { method: 'GET' });
      return {
        label: 'GET /api/admin-login (same origin)',
        ok: res.ok,
        status: res.status,
        body: (await res.text()).slice(0, 600),
        ms: 0,
      };
    });

    // 5. Is the proxy route even deployed? A 404 handler body is a deployment
    //    fact, not a network one.
    await runProbe('POST /api/admin-login (proxy, dummy creds)', async () => {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: '__diagnostic__', password: '__diagnostic__' }),
      });
      return {
        label: 'POST /api/admin-login (proxy, dummy creds)',
        ok: res.ok,
        status: res.status,
        body: (await res.text()).slice(0, 900),
        ms: 0,
      };
    });

    // 6-8. Hosts that are NOT Supabase. This is the part that settles "blocked
    //      by us" versus "blocked on this machine": Google Fonts is on the same
    //      CSP allowlist and has nothing to do with our project.
    await runProbe('GET fonts.googleapis.com (NOT supabase)', async () => {
      const res = await fetch('https://fonts.googleapis.com/css2?family=Inter', { mode: 'no-cors' });
      return { label: 'GET fonts.googleapis.com (NOT supabase)', ok: true, status: res.status, ms: 0 };
    });

    await runProbe('GET api.github.com (NOT supabase)', async () => {
      const res = await fetch('https://api.github.com/zen', { mode: 'no-cors' });
      return { label: 'GET api.github.com (NOT supabase)', ok: true, status: res.status, ms: 0 };
    });

    // The auth endpoint of the same project, on a different service. If this
    // one answers while functions/v1 does not, the block is path-specific.
    await runProbe('GET /auth/v1/health (same project, other service)', async () => {
      const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/health`, {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      });
      return {
        label: 'GET /auth/v1/health (same project, other service)',
        ok: res.ok,
        status: res.status,
        body: (await res.text()).slice(0, 400),
        ms: 0,
      };
    });

    // 9. Ask Supabase's own runtime to test itself. This runs server-to-server
    //    inside the project, so a failure here is Supabase's problem and a
    //    success here means the block is on the path to the admin's browser.
    await runProbe('server-side self-test (admin-reachability-diag)', async () => {
      const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/admin-reachability-diag`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: '{}',
      });
      return {
        label: 'server-side self-test (admin-reachability-diag)',
        ok: res.ok,
        status: res.status,
        body: (await res.text()).slice(0, 3000),
        ms: 0,
      };
    });

    setBusy(false);
  }

  const configured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Admin login diagnostics</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Temporary page. It tells a blocked network apart from a broken admin service. Nothing here
        signs in or changes data.
      </p>

      <dl className="mt-6 grid gap-2 rounded-xl border p-4 text-sm">
        <div className="flex gap-2">
          <dt className="w-56 shrink-0 font-medium">Page origin</dt>
          <dd className="break-all font-mono">{origin}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-56 shrink-0 font-medium">VITE_SUPABASE_URL</dt>
          <dd className={`break-all font-mono ${SUPABASE_URL ? '' : 'text-red-600'}`}>
            {SUPABASE_URL || '<empty — build env var missing>'}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-56 shrink-0 font-medium">Publishable key</dt>
          <dd className="break-all font-mono">
            {SUPABASE_PUBLISHABLE_KEY
              ? `${SUPABASE_PUBLISHABLE_KEY.slice(0, 12)}… (${SUPABASE_PUBLISHABLE_KEY.length} chars)`
              : '<empty — build env var missing>'}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-56 shrink-0 font-medium">navigator.onLine</dt>
          <dd className="font-mono">{String(navigator.onLine)}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-56 shrink-0 font-medium">in an iframe</dt>
          <dd className="font-mono">{String(window.parent !== window)}</dd>
        </div>
      </dl>

      {!configured && (
        <p className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          A Supabase build variable is missing. That alone would break every function call, and the
          fix is on the deployment side, not in the form.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={runAll}
          disabled={busy}
          className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {busy ? 'Running…' : 'Run all checks'}
        </button>

        <button
          type="button"
          onClick={downloadProbe}
          className="rounded-md border border-blue-700 px-4 py-2 text-sm font-medium text-blue-800"
        >
          Download browser probe
        </button>

        {results.length > 0 && (
          <button
            type="button"
            onClick={copyReport}
            className="rounded-md border px-4 py-2 text-sm font-medium"
          >
            Copy report
          </button>
        )}
      </div>

      <details className="mt-4 rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">How to run the browser probe</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Click <strong>Download browser probe</strong> above.</li>
          <li>Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>I</kbd> (or <kbd>F12</kbd>) to open DevTools.</li>
          <li>Open the <strong>Console</strong> tab and paste the downloaded file's contents.</li>
          <li>Press Enter. It copies the report to your clipboard.</li>
        </ol>
        <p className="mt-2 text-muted-foreground">
          It only reads. It does not sign in and it does not send your password anywhere.
        </p>
      </details>

      {/* The probe reads these, so the page does not have to inject values into
          a string that a user then pastes somewhere. */}
      <div
        className="hidden"
        data-supabase-url={SUPABASE_URL}
        data-supabase-key={SUPABASE_PUBLISHABLE_KEY}
        aria-hidden="true"
      />

      <div className="mt-6 space-y-4">
        {results.map((r, i) => (
          <div key={i} className="rounded-xl border p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-sm">{r.label}</span>
              <span className={`shrink-0 text-xs font-semibold ${r.ok ? 'text-green-700' : 'text-red-700'}`}>
                {r.status ? `HTTP ${r.status}` : r.ok ? 'OK' : 'NO RESPONSE'} · {r.ms} ms
              </span>
            </div>
            {r.error && <pre className="mt-2 whitespace-pre-wrap break-all text-xs text-red-700">{r.error}</pre>}
            {r.body && <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{r.body}</pre>}
            {r.headers && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium">response headers</summary>
                <pre className="mt-1 whitespace-pre-wrap break-all text-xs">
                  {Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}
                </pre>
              </details>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
