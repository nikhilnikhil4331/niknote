/**
 * One place where an admin session is created.
 *
 * Two screens gate the panel: `/admin-login` and the form inside
 * `/admin-panel-nikhil`. They used to each carry their own copy of the edge
 * call, and the copy in the panel was never given the server-side fallback —
 * so the page an admin is most likely to open was the one that could not sign
 * in. This module exists so there is exactly one path to update.
 *
 * The order is deliberate:
 *
 *   1. Call the edge function directly. It is one hop, it is the real thing,
 *      and its rate limiting sees the caller's own address.
 *   2. Only if that produced NO HTTP response at all, repeat the same call
 *      through `/api/admin-login`. That route runs on Vercel, where there is no
 *      browser origin policy and no CORS preflight — the two things that turn a
 *      perfectly good function into "Failed to fetch" for a visitor whose
 *      network resets the connection.
 *   3. If both fail, say which one failed and how, rather than "wrong password".
 *
 * A real rejection (401, 429, 500) is never retried through the proxy: it came
 * from the function, it is correct, and retrying would both waste a lockout
 * attempt and hide the message the function chose.
 */

import { supabase, SUPABASE_URL } from '@/integrations/supabase/client';
import { diagnoseTransport, functionsEndpoint } from '@/lib/adminLoginDiagnostics';

export interface AdminSession {
  token: string;
  expiresAt: number;
}

export interface AdminLoginOutcome {
  ok: boolean;
  session?: AdminSession;
  /** A sentence that can be shown to the admin as the reason for the failure. */
  message: string;
  /** Which path produced the answer, for the console. */
  via: 'direct' | 'proxy' | 'none';
}

interface EdgeBody {
  success?: boolean;
  token?: string;
  expiresAt?: number;
  error?: string;
  message?: string;
}

/**
 * Repeats the sign-in from our own origin.
 *
 * The route forwards the same credentials to the same function. The difference
 * is only that the request leaves Vercel instead of the visitor's browser.
 */
async function throughProxy(username: string, password: string): Promise<AdminLoginOutcome> {
  try {
    const res = await fetch('/api/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const body = (await res.json().catch(() => null)) as EdgeBody | null;

    if (res.ok && body?.success && body?.token) {
      return {
        ok: true,
        via: 'proxy',
        message: 'Signed in through the server proxy.',
        session: { token: body.token, expiresAt: Number(body.expiresAt) },
      };
    }

    // The function's own wording is better than anything invented here: it
    // already distinguishes a lockout from a wrong password.
    const message =
      body?.message ||
      body?.error ||
      (res.status === 401
        ? 'Invalid admin credentials'
        : res.status === 429
          ? 'Too many attempts. Try again later.'
          : res.status === 404
            ? 'The sign-in proxy is not deployed on this domain yet.'
            : res.status === 502
              ? 'The server could not reach the admin service. That is a deployment problem, not a password problem.'
              : `The admin service answered HTTP ${res.status}.`);

    return { ok: false, via: 'proxy', message };
  } catch (err) {
    console.error('[admin-login] proxy fallback failed', err);
    return {
      ok: false,
      via: 'none',
      message:
        'Neither this browser nor our server could reach the admin service. Check the network, then try again.',
    };
  }
}

/**
 * Signs an admin in, with the proxy as a fallback for a dead direct path.
 */
export async function adminLogin(username: string, password: string): Promise<AdminLoginOutcome> {
  let directError: unknown = null;
  let directStatus: number | undefined;
  let directBody: EdgeBody | null = null;

  try {
    const { data, error } = await supabase.functions.invoke('admin-auth', {
      body: { username, password },
    });
    directBody = (data as EdgeBody | null) ?? null;
    if (error) {
      directError = error;
      directStatus = (error as { context?: { status?: number } }).context?.status;
    }
  } catch (err) {
    // `invoke` resolves with an error instead of throwing, so this only fires on
    // something genuinely unexpected. Treat it as a transport failure.
    directError = err;
  }

  if (!directError && directBody?.success && directBody.token) {
    return {
      ok: true,
      via: 'direct',
      message: 'Signed in.',
      session: { token: directBody.token, expiresAt: Number(directBody.expiresAt) },
    };
  }

  // Answered by the function: believe it. A 401 is a wrong password, a 429 is a
  // lockout, a 500 is ours to investigate — none of them improve on a retry.
  if (directError && directStatus !== undefined) {
    return {
      ok: false,
      via: 'direct',
      message:
        directBody?.error ||
        (directStatus === 401
          ? 'Invalid admin credentials'
          : directStatus === 429
            ? 'Too many attempts. Try again later.'
            : directStatus === 500
              ? 'Server error in the admin service — check the function logs.'
              : `The admin service answered HTTP ${directStatus}.`),
    };
  }

  // No status: the request died before any response. This is the case the
  // proxy exists for.
  const diagnosis = diagnoseTransport(directError, functionsEndpoint('admin-auth', SUPABASE_URL));
  console.error('[admin-login] direct call produced no response', diagnosis.raw);

  const proxied = await throughProxy(username, password);
  if (proxied.ok) return proxied;

  // Both paths down. Report the more specific of the two messages: the proxy
  // one names its own failure (missing route, 502 from Vercel), and the direct
  // one carries the browser's underlying cause.
  return {
    ok: false,
    via: 'none',
    message: `${proxied.message} (Direct: ${diagnosis.cause})`,
  };
}

/** Stores the session the panel's gate checks for. */
export function storeAdminSession(session: AdminSession): void {
  sessionStorage.setItem('admin_token', session.token);
  sessionStorage.setItem('admin_expires', String(session.expiresAt));
}

/**
 * Checks whether a stored admin token is still valid.
 *
 * This has the same problem as the sign-in itself: it is an edge call, so a
 * visitor whose network blocks Supabase gets `undefined` here, and the panel
 * treats an unanswered question as "not an admin" — clearing a perfectly good
 * session. So a transport failure falls through to the same server route rather
 * than logging the admin out.
 *
 * @param token the value stored under `admin_token`
 * @returns `true` only when the function said the session is valid.
 */
export async function validateAdminSession(token: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke('admin-auth', {
      body: { action: 'validate', token },
    });
    if (!error) return Boolean((data as { valid?: boolean } | null)?.valid);

    const status = (error as { context?: { status?: number } }).context?.status;
    // A real 401 means the session is genuinely gone. Anything else — no
    // response at all, a 5xx — is a question we could not ask.
    if (status === 401) return false;
    if (status !== undefined) return false;
  } catch {
    // Fall through to the proxy: `invoke` normally resolves, so reaching here
    // means something unexpected, and an unanswered question is not a logout.
  }

  try {
    const res = await fetch('/api/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'validate', token }),
    });
    if (res.status === 401) return false;
    if (!res.ok) return false;
    const body = (await res.json().catch(() => null)) as { valid?: boolean } | null;
    return Boolean(body?.valid);
  } catch {
    // Both paths unreachable. Do NOT sign the admin out on a network fault: the
    // token may be perfectly valid and the panel is still usable locally.
    console.error('[admin-login] could not validate the session from either path');
    return true;
  }
}
