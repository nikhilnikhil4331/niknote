// ============================================================================
// Same-origin door to the admin-auth edge function.
// Endpoint: /api/admin-login
//
// Why this exists
//
// `/admin-login` reaches Supabase straight from the browser. That single hop has
// four independent ways to fail before the function ever runs, and all four
// surface in supabase-js as the same string — "Failed to send a request to the
// Edge Function":
//
//   1. the build's VITE_SUPABASE_URL is stale or empty,
//   2. the browser's Origin is not in the function's allowlist, so the 403
//      arrives without Access-Control-Allow-Origin and the body is withheld,
//   3. a preflight is rejected for a header the allowlist does not list,
//   4. the visitor's network blocks the Supabase host.
//
// Only (4) is the visitor's problem. The rest are ours, and none of them should
// be able to stop the one account that can fix the site from signing in.
//
// So this route repeats the call from the server, where there is no Origin
// header, no preflight and no browser policy: `corsFor` in the function treats a
// missing Origin as non-rejecting, so the request goes through. The browser
// talks to niknote.online (same origin, already allowed by `connect-src
// 'self'`), Vercel talks to Supabase.
//
// It is a fallback, not a replacement: the direct path stays first, because it
// is one hop shorter and keeps the function's own rate limiting honest. This
// only runs when the direct call produced no HTTP response at all.
//
// No credentials are read or stored here. The username and password are
// forwarded as-is and the function's response — including its 401/429 status and
// its Retry-After — is passed straight back to the page.
// ============================================================================

export const config = {
  runtime: 'edge',
};

const PRODUCTION_ORIGINS = ['https://www.niknote.online', 'https://niknote.online'];
const PREVIEW_ORIGIN_PATTERN =
  /^https:\/\/(niknote|nikhilnikhil4331-ink-scri)(-[a-z0-9-]+)*\.vercel\.app$/i;
const LOOPBACK_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

/**
 * CORS for this route specifically.
 *
 * The browser is already on niknote.online when it calls this, so the honest
 * answer is "same-origin only". Vercel previews and localhost are allowed so
 * the fallback can be exercised before it ships. This is deliberately NOT a
 * wildcard: the response carries an admin session token.
 */
function corsFor(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  const allowed =
    !!origin &&
    (PRODUCTION_ORIGINS.includes(origin) ||
      PREVIEW_ORIGIN_PATTERN.test(origin) ||
      // The deployed site itself calls this same-origin; `Origin` is still sent
      // on a same-origin POST, and it equals the request's own host.
      (() => {
        try {
          return new URL(req.url).origin === origin;
        } catch {
          return false;
        }
      })() ||
      LOOPBACK_ORIGIN_PATTERN.test(origin));
  if (allowed) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

/**
 * Read an env var without assuming `process` exists.
 *
 * `api/ai.ts` uses the same guarded read for the same reason: this file is
 * bundled for Vercel's edge runtime, where a bare `process.env` reference is not
 * guaranteed to resolve. A throw here would turn a config problem into a
 * function crash, which is exactly the class of failure this route exists to
 * make visible.
 */
function getEnv(name: string): string {
  try {
    const val = (globalThis as any)?.process?.env?.[name];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export default async function handler(req: Request): Promise<Response> {
  const cors = corsFor(req);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors);

  // Server-side config. Never `VITE_`-only: this runs on the server, so it can
  // also read non-public names if they are ever added.
  const supabaseUrl = (getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL'))
    .replace(/\/+$/, '');
  const apikey = getEnv('SUPABASE_ANON_KEY') || getEnv('VITE_SUPABASE_PUBLISHABLE_KEY');

  if (!supabaseUrl) {
    // This is a deployment fault, and saying so out loud is the whole point of
    // the route: from the browser it was indistinguishable from a bad password.
    return json(
      {
        error: 'admin_login_proxy_not_configured',
        message:
          'The server has no Supabase URL configured, so admin sign-in cannot be forwarded. The deployment environment needs VITE_SUPABASE_URL.',
      },
      500,
      cors,
    );
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400, cors);
  }

  // Forward the caller's real address so the function's per-IP lockout keeps
  // working. Without this every attempt would arrive from one Vercel IP and a
  // single attacker could lock the admin out for everybody.
  const clientIp =
    req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-forwarded-for': clientIp,
    'user-agent': req.headers.get('user-agent') || 'niknote-admin-proxy',
  };
  // Edge functions are gated by an API key even when verify_jwt is off.
  if (apikey) {
    headers.apikey = apikey;
    headers.Authorization = `Bearer ${apikey}`;
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${supabaseUrl}/functions/v1/admin-auth`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Server-to-server, so a rejection here means Supabase is genuinely
    // unreachable — the one case where "try again later" is the right advice.
    return json(
      {
        error: 'admin_auth_unreachable',
        message: 'The server could not reach the admin service.',
        detail: err instanceof Error ? err.message : String(err),
        endpoint: `${supabaseUrl}/functions/v1/admin-auth`,
      },
      502,
      cors,
    );
  }

  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: {
      ...cors,
      'Content-Type': upstream.headers.get('Content-Type') || 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}
