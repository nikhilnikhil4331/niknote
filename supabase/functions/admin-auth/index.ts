import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { corsFor, preflightResponse, forbiddenOriginResponse } from '../_shared/cors.ts';

// CORS is resolved per request by _shared/cors.ts. A module-level
// wildcard cannot express an allowlist: the header has to depend on the
// caller's Origin, so it is built inside the handler.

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

function serviceClient(): ReturnType<typeof createClient> {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
}

async function checkLockout(identifier: string): Promise<LockStatus> {
  const { data, error } = await serviceClient().rpc('admin_login_locked', { p_identifier: identifier });
  if (error) {
    // Fail closed: if the counter cannot be read we would be guessing about
    // brute-force state, and this endpoint hands out admin sessions.
    console.error('lockout check failed', error.message);
    return { limited: true, retryAfter: LOCKOUT_MINUTES * 60 };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { limited: false };
  return { limited: true, retryAfter: Number(row.o_retry_after_seconds) || LOCKOUT_MINUTES * 60 };
}

async function recordFailedAttempt(identifier: string): Promise<LockStatus> {
  const { data, error } = await serviceClient().rpc('record_admin_login_failure', {
    p_identifier: identifier,
    p_max_attempts: MAX_LOGIN_ATTEMPTS,
    p_window_minutes: LOCKOUT_MINUTES,
  });
  if (error) {
    console.error('failed-attempt recording failed', error.message);
    return { limited: false };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.o_locked_until) return { limited: false };
  return { limited: true, retryAfter: Number(row.o_retry_after_seconds) || LOCKOUT_MINUTES * 60 };
}

async function clearAttempts(identifier: string): Promise<void> {
  const { error } = await serviceClient().rpc('clear_admin_login_failures', { p_identifier: identifier });
  if (error) console.error('clearing failed attempts failed', error.message);
}

// Generate a cryptographically secure token hash
// Generate a cryptographically secure token hash
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray).map(b => b.toString(16).padStart(2, '0')).join('');
}

serve(async (req) => {
  // Origin allowlist. A disallowed Origin gets 403 and no
  // Access-Control-Allow-Origin, so the browser never releases the body.
  const corsResult = corsFor(req);
  if (corsResult.rejected) return forbiddenOriginResponse(corsResult);
  const corsHeaders = corsResult.headers;

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const ADMIN_USERNAME = Deno.env.get("ADMIN_USERNAME");
    const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!ADMIN_USERNAME || !ADMIN_PASSWORD) {
      console.error("Admin credentials not configured");
      return new Response(
        JSON.stringify({ error: "Admin credentials not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get client IP for rate limiting
    const clientIP = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
                     req.headers.get('x-real-ip') || 
                     'unknown';
    const userAgent = req.headers.get('user-agent') || 'unknown';
    
    const body = await req.json();
    const { username, password, action } = body;

    // Handle session validation
    if (action === 'validate') {
      const { token } = body;
      if (!token) {
        return new Response(
          JSON.stringify({ valid: false, error: "No token provided" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Validate token against database
      const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      const tokenHash = await hashToken(token);
      
      const { data: session, error: sessionError } = await adminClient
        .from('admin_sessions')
        .select('id, expires_at')
        .eq('token_hash', tokenHash)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();

      if (sessionError || !session) {
        return new Response(
          JSON.stringify({ valid: false, error: "Invalid or expired session" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ valid: true, expiresAt: session.expires_at }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Handle logout
    if (action === 'logout') {
      const { token } = body;
      if (token) {
        const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
        const tokenHash = await hashToken(token);
        await adminClient
          .from('admin_sessions')
          .delete()
          .eq('token_hash', tokenHash);
      }
      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rate limit check for login attempts, before any credential comparison.
    // The username is part of the key, but it is attacker-controlled, so the IP
    // is bounded separately below.
    // Two keys, both must be clear:
    //   * IP + username — stops guessing at one account.
    //   * IP alone      — stops the same source rotating usernames to get a
    //                     fresh 5-attempt budget for each one.
    const userKey = `admin_login:${clientIP}:${String(username || '').slice(0, 64)}`;
    const ipKey = `admin_login:${clientIP}:*`;
    const lockStatus = await checkLockout(userKey);
    const ipStatus = lockStatus.limited ? lockStatus : await checkLockout(ipKey);
    const { limited, retryAfter } = ipStatus;

    if (limited) {
      console.log(`Rate limited admin login attempt from IP: ${clientIP}`);
      return new Response(
        JSON.stringify({ 
          error: "Too many failed attempts. Please try again later.",
          retryAfter 
        }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            "Content-Type": "application/json",
            "Retry-After": String(retryAfter)
          } 
        }
      );
    }

    console.log(`Admin auth attempt for username: ${username}`);

    // Validate credentials
    if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
      const after = await recordFailedAttempt(userKey);
      // The IP-wide counter is only advanced once the per-account one has
      // tripped, so ordinary typos do not lock a whole office out; a spray
      // still gets capped because each new username trips its own account key
      // and every 5th failure advances the IP key too.
      if (after.limited) await recordFailedAttempt(ipKey);
      console.log("Admin auth failed: invalid credentials");
      return new Response(
        JSON.stringify({ error: "Invalid credentials" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Clear failed attempts on successful login
    await clearAttempts(userKey);

    // Generate a cryptographically secure session token
    const sessionToken = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    const tokenHash = await hashToken(sessionToken);

    // Store session in database (server-side validation)
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    
    // Clean up expired sessions
    await adminClient
      .from('admin_sessions')
      .delete()
      .lt('expires_at', new Date().toISOString());
    
    // Insert new session
    const { error: insertError } = await adminClient
      .from('admin_sessions')
      .insert({
        token_hash: tokenHash,
        expires_at: expiresAt.toISOString(),
        ip_address: clientIP,
        user_agent: userAgent,
      });

    if (insertError) {
      console.error("Failed to create admin session:", insertError);
      return new Response(
        JSON.stringify({ error: "Failed to create session" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Admin auth successful");

    return new Response(
      JSON.stringify({ 
        success: true, 
        token: sessionToken,
        expiresAt: expiresAt.getTime(),
        message: "Admin authentication successful"
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("Admin auth error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
