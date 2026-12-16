// ============================================================
// Admin sign-in for the two gates that protect the panel.
//
// WHY THIS FILE HAS NO `esm.sh` IMPORT
//
// It used to start with
//
//     import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
//     import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
//
// On 2026-11-28 every function that carried an `esm.sh` import answered
//
//     503 {"code":"BOOT_ERROR","message":"Function failed to start"}
//
// to *every* request, including the CORS preflight — a stage that runs before
// any of this module's code. The functions in this project that only import
// `../_shared/cors.ts` (customer-email, b2b-lead, resend-inbox-sync) kept
// answering 204 throughout, so the runtime and the env were fine: the remote
// import was the failure. The browser never saw any of it, because the edge
// runtime's 503 for a dead function is not a response the page's `fetch` can
// use, and supabase-js reports it as "Failed to send a request to the Edge
// Function".
//
// The consequence was that the one account able to fix the site could not sign
// in, and nothing recorded it: `admin_login_attempts` stayed empty because the
// handler never ran.
//
// So the client is gone rather than pinned to another CDN. Everything this
// function needs is three REST calls, and `fetch` is the one dependency the
// edge runtime is guaranteed to have. It cannot break this way again.
// ============================================================

import { corsFor, forbiddenOriginResponse } from '../_shared/cors.ts';

// Brute-force protection, backed by the database.
//
// This used to be a module-level Map. On Edge Functions a module-level Map is
// per-isolate: cold starts, concurrent instances and multiple regions each kept
// their own counter, so an attacker sending requests in parallel got roughly
// "5 guesses per isolate" instead of 5 guesses. The counter now lives in
// public.admin_login_attempts and is incremented by a single atomic SQL
// function, so every instance observes the same number.
//
// The identifier is IP + username: counting by IP alone lets an attacker rotate
// usernames, and counting by username alone lets them spray lockouts across a
// victim's account from anywhere.
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

interface LockStatus {
  limited: boolean;
  retryAfter?: number;
}

function env(name: string): string {
  return String(Deno.env.get(name) || '').trim();
}

/** Supabase URL without a trailing slash, or '' when it is not configured. */
function supabaseUrl(): string {
  return env('SUPABASE_URL').replace(/\/+$/, '');
}

/**
 * Headers for the service-role REST calls.
 *
 * Built per call because the key is read at request time: a missing secret then
 * produces a readable 500 from the handler instead of a module that never
 * loads.
 */
function serviceHeaders(): Record<string, string> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
}

/** A REST or RPC failure, carrying enough context to log it honestly. */
class RestError extends Error {
  constructor(
    readonly what: string,
    readonly status: number,
    readonly detail: string,
  ) {
    super(`${what} failed (HTTP ${status}): ${detail}`);
  }
}

async function rest(
  path: string,
  init: { method: string; body?: unknown; headers?: Record<string, string> },
): Promise<unknown> {
  const base = supabaseUrl();
  if (!base) throw new RestError(path, 0, 'SUPABASE_URL is not set');

  const res = await fetch(`${base}/rest/v1/${path}`, {
    method: init.method,
    headers: { ...serviceHeaders(), ...(init.headers || {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  const text = await res.text();
  if (!res.ok) throw new RestError(path, res.status, text.slice(0, 300));
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Calls a SQL function and returns its first row, unwrapped from the array. */
async function rpc(name: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const data = await rest(`rpc/${name}`, { method: 'POST', body: args });
  const row = Array.isArray(data) ? data[0] : data;
  return (row as Record<string, unknown>) || null;
}

async function checkLockout(identifier: string): Promise<LockStatus> {
  try {
    const row = await rpc('admin_login_locked', { p_identifier: identifier });
    if (!row) return { limited: false };
    return {
      limited: true,
      retryAfter: Number(row.o_retry_after_seconds) || LOCKOUT_MINUTES * 60,
    };
  } catch (error) {
    // Fail closed: if the counter cannot be read we would be guessing about
    // brute-force state, and this endpoint hands out admin sessions.
    console.error('lockout check failed', error instanceof Error ? error.message : error);
    return { limited: true, retryAfter: LOCKOUT_MINUTES * 60 };
  }
}

async function recordFailedAttempt(identifier: string): Promise<LockStatus> {
  try {
    const row = await rpc('record_admin_login_failure', {
      p_identifier: identifier,
      p_max_attempts: MAX_LOGIN_ATTEMPTS,
      p_window_minutes: LOCKOUT_MINUTES,
    });
    if (!row?.o_locked_until) return { limited: false };
    return {
      limited: true,
      retryAfter: Number(row.o_retry_after_seconds) || LOCKOUT_MINUTES * 60,
    };
  } catch (error) {
    console.error('failed-attempt recording failed', error instanceof Error ? error.message : error);
    return { limited: false };
  }
}

async function clearAttempts(identifier: string): Promise<void> {
  try {
    await rpc('clear_admin_login_failures', { p_identifier: identifier });
  } catch (error) {
    console.error('clearing failed attempts failed', error instanceof Error ? error.message : error);
  }
}

async function hashToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (req) => {
  // Origin allowlist. A disallowed Origin gets 403 and no
  // Access-Control-Allow-Origin, so the browser never releases the body.
  const corsResult = corsFor(req);
  if (corsResult.rejected) return forbiddenOriginResponse(corsResult);
  const corsHeaders = corsResult.headers;

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: { ...corsHeaders, 'Cache-Control': 'no-store' } });
  }

  try {
    const ADMIN_USERNAME = env('ADMIN_USERNAME');
    const ADMIN_PASSWORD = env('ADMIN_PASSWORD');

    if (!ADMIN_USERNAME || !ADMIN_PASSWORD) {
      console.error('Admin credentials not configured');
      return json({ error: 'Admin credentials not configured' }, 500, corsHeaders);
    }
    if (!supabaseUrl() || !env('SUPABASE_SERVICE_ROLE_KEY')) {
      console.error('Supabase service credentials are not configured');
      return json({ error: 'Admin service is not configured' }, 500, corsHeaders);
    }

    // Client IP for rate limiting.
    const clientIP =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';
    const userAgent = req.headers.get('user-agent') || 'unknown';

    const body = await req.json().catch(() => ({}) as Record<string, unknown>);
    const { username, password, action } = body as Record<string, unknown>;

    // ---- Session validation -------------------------------------------
    if (action === 'validate') {
      const token = body.token as string | undefined;
      if (!token) {
        return json({ valid: false, error: 'No token provided' }, 401, corsHeaders);
      }

      const tokenHash = await hashToken(token);
      const rows = (await rest(
        `admin_sessions?select=id,expires_at&token_hash=eq.${encodeURIComponent(tokenHash)}` +
          `&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&limit=1`,
        { method: 'GET' },
      )) as Array<{ id: string; expires_at: string }> | null;

      const session = Array.isArray(rows) ? rows[0] : null;
      if (!session) {
        return json({ valid: false, error: 'Invalid or expired session' }, 401, corsHeaders);
      }
      return json({ valid: true, expiresAt: session.expires_at }, 200, corsHeaders);
    }

    // ---- Logout --------------------------------------------------------
    if (action === 'logout') {
      const token = body.token as string | undefined;
      if (token) {
        const tokenHash = await hashToken(token);
        await rest(`admin_sessions?token_hash=eq.${encodeURIComponent(tokenHash)}`, { method: 'DELETE' });
      }
      return json({ success: true }, 200, corsHeaders);
    }

    // ---- Sign-in -------------------------------------------------------
    const userKey = `admin_login:${clientIP}:${String(username || '').slice(0, 64)}`;
    const ipKey = `admin_login:${clientIP}:*`;
    const lockStatus = await checkLockout(userKey);
    const ipStatus = lockStatus.limited ? lockStatus : await checkLockout(ipKey);
    const { limited, retryAfter } = ipStatus;

    if (limited) {
      console.log(`Rate limited admin login attempt from IP: ${clientIP}`);
      return new Response(
        JSON.stringify({
          error: 'Too many failed attempts. Please try again later.',
          retryAfter,
        }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Retry-After': String(retryAfter),
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    console.log(`Admin auth attempt for username: ${username}`);
    if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
      const after = await recordFailedAttempt(userKey);
      if (after.limited) await recordFailedAttempt(ipKey);
      console.log('Admin auth failed: invalid credentials');
      return json({ error: 'Invalid credentials' }, 401, corsHeaders);
    }

    await clearAttempts(userKey);

    const sessionToken = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const tokenHash = await hashToken(sessionToken);

    // Expired sessions are of no use to anyone; this is the only cleanup job.
    await rest(`admin_sessions?expires_at=lt.${encodeURIComponent(new Date().toISOString())}`, {
      method: 'DELETE',
    }).catch((error) => console.error('expired session cleanup failed', error));

    await rest('admin_sessions', {
      method: 'POST',
      body: {
        token_hash: tokenHash,
        expires_at: expiresAt.toISOString(),
        ip_address: clientIP,
        user_agent: userAgent,
      },
      headers: { Prefer: 'return=minimal' },
    });

    console.log('Admin auth successful');
    return json(
      {
        success: true,
        token: sessionToken,
        expiresAt: expiresAt.getTime(),
        message: 'Admin authentication successful',
      },
      200,
      corsHeaders,
    );
  } catch (error) {
    console.error('Admin auth error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      500,
      corsHeaders,
    );
  }
});
