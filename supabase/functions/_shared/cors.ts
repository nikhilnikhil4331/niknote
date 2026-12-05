// ============================================================
// Origin allowlist for edge functions.
//
// THE PROBLEM WITH `Access-Control-Allow-Origin: *`
//
// Every function in this directory answered with a wildcard. That is the
// default edge-function snippet, and it is wrong for anything that returns
// data rather than a public asset.
//
// With a wildcard, any page on the internet can call the function from a
// visitor's browser. The user's session is not automatically attached — the
// attacker cannot read `localStorage` — but the attack that matters does not
// need it:
//
//   1. A user is signed in to NikNote (the tab is open somewhere).
//   2. They visit attacker.example, which runs
//        fetch('https://<project>.supabase.co/functions/v1/sales-overview')
//   3. The function sees a request with no `Origin` check, validates the
//      session cookie/token if present, and answers.
//
// With a wildcard the response is readable by the attacker's script. With an
// allowlist the browser refuses to hand the body over. That is the whole
// difference between "the endpoint is public" and "any site can read its
// answers".
//
// WHY THE FUNCTION STILL VALIDATES AUTH
//
// This is defence in depth, not a replacement. CORS is enforced by the
// *browser*; a server-to-server call has no Origin and ignores it entirely.
// Every function must still verify the caller. CORS only stops the browser
// from being used as the confused deputy.
//
// THE ALLOWLIST
//
// The production origins, the Vercel preview domain pattern, and — only when
// the function runs with an explicit dev flag — localhost. Wrong origins get
// no `Access-Control-Allow-Origin` header at all, which the browser treats as
// a failure. The request is still processed when it carries no Origin (cron,
// server-to-server, curl): CORS is a browser control, and pretending it
// blocks curl would be dishonest.
// ============================================================

/** Production origins. `www` and apex both serve the app. */
const PRODUCTION_ORIGINS = [
  'https://www.niknote.online',
  'https://niknote.online',
];

/**
 * Vercel preview deployments for this project look like
 * `niknote-<hash>-<team>.vercel.app` and `niknote-git-<branch>-<team>.vercel.app`.
 * Preview URLs are random per deploy, so they are matched by shape rather than
 * listed. This is narrowly scoped to the project's own name.
 */
const PREVIEW_PATTERN = /^https:\/\/niknote(-[a-z0-9-]+)*\.vercel\.app$/i;

/** Local development, allowed only when explicitly enabled. */
const LOOPBACK_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

function readEnv(name: string): string {
  const runtime = globalThis as unknown as { Deno?: { env?: { get?: (key: string) => string | undefined } } };
  return String(runtime.Deno?.env?.get?.(name) || '').trim();
}

/**
 * Whether this origin may read a cross-origin response from this function.
 *
 * Exported for tests: the decision is pure and worth pinning.
 */
export function isAllowedOrigin(origin: string | null, allowDev = false): boolean {
  if (!origin) return false;
  const value = origin.trim();
  if (!value) return false;
  if (PRODUCTION_ORIGINS.includes(value)) return true;
  if (PREVIEW_PATTERN.test(value)) return true;
  if (allowDev && LOOPBACK_PATTERN.test(value)) return true;
  return false;
}

export interface CorsResult {
  headers: Record<string, string>;
  /** True when the caller sent an Origin we refuse. The handler should 403. */
  rejected: boolean;
  origin: string | null;
}

/**
 * Build the CORS headers for a request.
 *
 * `Vary: Origin` is mandatory whenever the answer depends on the Origin
 * header: without it a CDN or proxy can serve the response cached for one
 * origin to a different one, which turns an allowlist into a wildcard by
 * accident.
 */
export function corsFor(req: Request, options: { allowDev?: boolean } = {}): CorsResult {
  const origin = req.headers.get('origin');
  const allowDev = options.allowDev ?? readEnv('ALLOW_DEV_ORIGINS') === 'true';
  const allowed = isAllowedOrigin(origin, allowDev);

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-admin-token, x-webhook-secret, ' +
      'x-supabase-client-platform, x-supabase-client-platform-version, ' +
      'x-supabase-client-runtime, x-supabase-client-runtime-version, ' +
      'x-larprouter-key, x-groq-key, x-gemini-key, x-openai-key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };

  // Only echo an allow-origin we actually trust. Never '*'.
  if (origin && allowed) headers['Access-Control-Allow-Origin'] = origin;

  return { headers, rejected: Boolean(origin) && !allowed, origin };
}

/**
 * Standard response for a preflight (OPTIONS).
 *
 * A rejected origin gets 403 with no allow-origin header, so the browser fails
 * the preflight and never sends the real request.
 */
export function preflightResponse(result: CorsResult): Response {
  return new Response(null, {
    status: result.rejected ? 403 : 204,
    headers: { ...result.headers, 'Cache-Control': 'no-store' },
  });
}

/**
 * Standard refusal for a disallowed origin on the real request.
 *
 * Deliberately vague: naming the origin in the body would confirm to a
 * probing script which origins are configured.
 */
export function forbiddenOriginResponse(result: CorsResult): Response {
  return new Response(
    JSON.stringify({ ok: false, error: 'origin_not_allowed', message: 'Origin is not allowed to read this response.' }),
    {
      status: 403,
      headers: { ...result.headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    },
  );
}

/**
 * The old shape, kept for the functions that have not been migrated: same
 * keys as the literal object they used to declare, so a call site can switch
 * with a one-line import. It resolves per-request instead of at module load,
 * which is what makes an allowlist possible at all.
 *
 * New code should call `corsFor` and honour `rejected`.
 */
export function corsHeaders(req: Request, allowDev = false): Record<string, string> {
  return corsFor(req, { allowDev }).headers;
}
