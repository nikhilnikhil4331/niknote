/**
 * Downloadable browser-side probe.
 *
 * Everything the in-app `/admin-diagnostics` page can report stops at what
 * `fetch` chooses to tell the page, and a rejected cross-origin request is
 * deliberately opaque: Chromium exposes "Failed to fetch" and nothing else.
 * The DevTools Network panel is the one place that distinguishes a DNS failure
 * from a reset TLS handshake from a CSP refusal, and an admin should not have to
 * know which column to read.
 *
 * This file is served as plain text and meant to be pasted into the console. It
 * prints every fact that separates those cases, in the order that matters:
 *
 *   1. can a TCP connection be made to the project at all (fetch to a host that
 *      is NOT Supabase — if that fails too, nothing is leaving the tab),
 *   2. does the auth service of the same project answer (different path,
 *      different service, same host),
 *   3. does the edge functions path answer, and with which CORS header,
 *   4. what does OUR proxy say (that one is same-origin, no CORS involved).
 *
 * It reads nothing and changes nothing. There is no key in a request it makes
 * that is not already in the page.
 */

export const BROWSER_PROBE = String.raw`(async () => {
  const out = [];
  const say = (k, v) => { out.push(k + ': ' + v); console.log('[probe]', k, v); };

  const base = (document.querySelector('[data-supabase-url]')?.getAttribute('data-supabase-url') || '').replace(/\/+$/, '');
  const key = document.querySelector('[data-supabase-key]')?.getAttribute('data-supabase-key') || '';

  say('page origin', location.origin);
  say('navigator.onLine', navigator.onLine);
  say('secure context', window.isSecureContext);
  say('in iframe', window.parent !== window);
  say('doNotTrack', navigator.doNotTrack || '(unset)');
  say('userAgent', navigator.userAgent);
  say('supabase url from page', base || '(not in DOM)');

  async function step(label, fn) {
    const t0 = performance.now();
    try {
      const r = await fn();
      const ms = Math.round(performance.now() - t0);
      out.push('  [' + ms + 'ms] ' + label + ' -> ' + (typeof r === 'string' ? r : JSON.stringify(r)));
      console.log('[probe]', label, r);
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      out.push('  [' + ms + 'ms] ' + label + ' -> THREW ' + (e && e.name) + ': ' + (e && e.message));
      console.warn('[probe]', label, e);
    }
  }

  // --- 1. A host that is not ours. If this fails, the browser is not letting
  //        ANY request out and the problem has nothing to do with Supabase.
  await step('GET https://api.github.com/zen (not ours)', async () => {
    const r = await fetch('https://api.github.com/zen', { cache: 'no-store' });
    return { status: r.status, text: (await r.text()).slice(0, 40) };
  });

  // --- 2. Same host, different service. auth/v1 is a separate edge service
  //        from functions/v1, so this separates "host unreachable" from
  //        "functions path rejected".
  if (base) {
    await step('GET ' + base + '/auth/v1/health', async () => {
      const r = await fetch(base + '/auth/v1/health', { headers: key ? { apikey: key } : {} });
      return { status: r.status, acao: r.headers.get('access-control-allow-origin'), body: (await r.text()).slice(0, 160) };
    });

    // --- 3. The functions path, unauthenticated, as a simple GET. Supabase
    //        answers 401 for a function that requires a JWT and 200/404
    //        otherwise, but any HTTP status at all proves reachability.
    await step('POST ' + base + '/functions/v1/admin-auth (bad creds)', async () => {
      const r = await fetch(base + '/functions/v1/admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(key ? { apikey: key, Authorization: 'Bearer ' + key } : {}) },
        body: JSON.stringify({ username: '__probe__', password: '__probe__' }),
      });
      return { status: r.status, acao: r.headers.get('access-control-allow-origin'), body: (await r.text()).slice(0, 300) };
    });

    // --- 3b. What a preflight would answer. A browser does this automatically
    //         before the POST above; doing it by hand shows the allow-list
    //         decision without waiting for a failure.
    await step('OPTIONS ' + base + '/functions/v1/admin-auth', async () => {
      const r = await fetch(base + '/functions/v1/admin-auth', {
        method: 'OPTIONS',
        headers: {
          Origin: location.origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'apikey,authorization,content-type,x-client-info',
        },
      });
      return {
        status: r.status,
        acao: r.headers.get('access-control-allow-origin'),
        acah: r.headers.get('access-control-allow-headers'),
      };
    });
  }

  // --- 4. Our own proxy. Same-origin, so no CORS is involved: if the direct
  //        call fails and this succeeds, the fix is already in place.
  await step('POST /api/admin-login (our proxy, bad creds)', async () => {
    const r = await fetch('/api/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '__probe__', password: '__probe__' }),
    });
    return { status: r.status, body: (await r.text()).slice(0, 300) };
  });

  const report = 'NikNote admin probe\n' + new Date().toISOString() + '\n\n' + out.join('\n');
  console.log('%c' + report, 'font-family:monospace');
  try {
    await navigator.clipboard.writeText(report);
    console.log('%c(copied to clipboard)', 'color:green');
  } catch (e) {
    console.log('(clipboard blocked — copy the block above)');
  }
  return report;
})();`;

export function downloadProbe(): void {
  const blob = new Blob([BROWSER_PROBE], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'niknote-admin-probe.js';
  a.click();
  URL.revokeObjectURL(url);
}
