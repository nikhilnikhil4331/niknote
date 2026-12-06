/**
 * Turns the opaque `FunctionsFetchError` from `supabase.functions.invoke` into
 * something an admin can act on.
 *
 * `functions.invoke` wraps every transport failure in the same error with the
 * message "Failed to send a request to the Edge Function". That single string
 * covers a DNS failure, a refused connection, a blocked origin, a missing
 * `apikey` and an app-level blocker — all of which need different fixes. The
 * real `TypeError: Failed to fetch` is kept in `error.context`, so read it from
 * there instead of guessing, and also report the URL that was attempted.
 *
 * Everything here is read-only: it describes the failure, it never retries with
 * different credentials or weakens a check.
 */

export interface TransportDiagnosis {
  /** The underlying browser error message, when we can find one. */
  cause: string;
  /** The endpoint that was actually attempted. */
  endpoint: string;
  /** A short, specific sentence for the admin. */
  advice: string;
  /** Raw values for the console, so a screenshot carries the detail. */
  raw: Record<string, unknown>;
}

/** Digs the browser-level error out of the SDK's wrapper. */
function rootCause(err: unknown): unknown {
  if (!err || typeof err !== 'object') return err;
  const seen = new Set<unknown>();
  let current: unknown = err;
  // The wrapper chains are shallow, but guard against a cyclic `context`.
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const next = (current as { context?: unknown }).context;
    if (!next) break;
    current = next;
  }
  return current;
}

function describeCause(err: unknown): string {
  const root = rootCause(err);
  if (root instanceof DOMException && root.name === 'AbortError') {
    return 'The request timed out (AbortError).';
  }
  if (root instanceof Error && root.message) return root.message;
  if (typeof root === 'string' && root) return root;
  return 'The browser rejected the request before it was sent.';
}

/**
 * Maps a transport cause to the fix that actually applies to it.
 *
 * Order matters: check the specific strings before the generic ones, because
 * "Failed to fetch" is what Chromium reports for several distinct causes.
 */
function adviceFor(cause: string): string {
  const c = cause.toLowerCase();
  if (c.includes('failed to fetch')) {
    return (
      'The browser could not reach the Supabase host at all. Usually this is an ' +
      'extension, a VPN or a firewall blocking the request, or this site is open ' +
      'inside another page that blocks it. Open niknote.online directly in a new ' +
      'tab, disable blockers for this site, then retry.'
    );
  }
  if (c.includes('cors') || c.includes('cross-origin')) {
    return 'The request was blocked by a cross-origin rule. Check the browser console for a CORS line naming the origin.';
  }
  if (c.includes('content security policy') || c.includes('refused to connect')) {
    return 'The site Content-Security-Policy is blocking the Supabase host. that is a deployment header, not something you can fix by retyping a password.';
  }
  if (c.includes('network') || c.includes('err_')) {
    return 'The network stack refused the connection. Check the browser console for the exact net:: error code.';
  }
  if (c.includes('abort')) {
    return 'The request timed out before the admin service answered. Try again; if it repeats, the function may be cold-starting slowly.';
  }
  return 'The request never produced an HTTP response. Check the browser console for the underlying error.';
}

/**
 * Builds a diagnosis for a failed `functions.invoke` call.
 *
 * @param error  the `error` returned by `supabase.functions.invoke`
 * @param endpoint the URL the SDK was configured to call
 */
export function diagnoseTransport(error: unknown, endpoint: string): TransportDiagnosis {
  const cause = describeCause(error);
  const root = rootCause(error);
  return {
    cause,
    endpoint,
    advice: adviceFor(cause),
    raw: {
      name: (error as { name?: string } | null)?.name,
      message: (error as { message?: string } | null)?.message,
      causeName: (root as { name?: string } | null)?.name,
      causeMessage: (root as { message?: string } | null)?.message,
      endpoint,
      online: typeof navigator === 'undefined' ? undefined : navigator.onLine,
      origin: typeof location === 'undefined' ? undefined : location.origin,
    },
  };
}

/**
 * The endpoint `supabase.functions.invoke` will call, built the same way the
 * SDK builds it, so the diagnosis names the real URL rather than a guess.
 */
export function functionsEndpoint(functionName: string, supabaseUrl: string): string {
  const base = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return `(no SUPABASE URL configured) /functions/v1/${functionName}`;
  return `${base}/functions/v1/${functionName}`;
}
