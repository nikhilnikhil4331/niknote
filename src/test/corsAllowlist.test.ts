/**
 * The edge-function CORS allowlist.
 *
 * Every function used to answer `Access-Control-Allow-Origin: *`. That is worse
 * than it looks: with a wildcard the browser hands *any* website on the
 * internet the response body of any request it can make, so one leaked token
 * in a third-party page turns into full read access. The allowlist is the fix,
 * and these tests keep it honest — a regression here silently re-opens the hole.
 */
import { describe, expect, it } from 'vitest';
import {
  corsFor,
  isAllowedOrigin,
  preflightResponse,
  forbiddenOriginResponse,
  corsHeaders,
} from '../../supabase/functions/_shared/cors.ts';

describe('CORS origin allowlist', () => {
  it('allows the production domains', () => {
    expect(isAllowedOrigin('https://niknote.online')).toBe(true);
    expect(isAllowedOrigin('https://www.niknote.online')).toBe(true);
  });

  it('allows Vercel preview deployments for this project only', () => {
    expect(isAllowedOrigin('https://niknote-abc123.vercel.app')).toBe(true);
    expect(isAllowedOrigin('https://niknote.vercel.app')).toBe(true);
    // The second Vercel project that builds this repo truncates its own name.
    expect(isAllowedOrigin('https://nikhilnikhil4331-ink-scri-git-arena-a13ad64d-nikhil-s-projects-2fbdabcf.vercel.app')).toBe(true);
    expect(isAllowedOrigin('https://nikhilnikhil4331-ink-scri-14ljpav98.vercel.app')).toBe(true);
    // Another team's preview must not be able to call our functions.
    expect(isAllowedOrigin('https://evil.vercel.app')).toBe(false);
    expect(isAllowedOrigin('https://niknote-abc.evil.vercel.app')).toBe(false);
    // Neither must a look-alike that merely starts with our project name.
    expect(isAllowedOrigin('https://nikhilnikhil4331-ink-scribe-other.vercel.app')).toBe(false);
    expect(isAllowedOrigin('https://niknote-evil.vercel.app.attacker.com')).toBe(false);
  });

  it('rejects look-alike and unrelated origins', () => {
    for (const origin of [
      'https://niknote.online.evil.com',
      'https://evilniknote.online',
      'http://niknote.online', // scheme downgrade
      'https://attacker.example',
      'null',
      '',
    ]) {
      expect(isAllowedOrigin(origin), origin).toBe(false);
    }
  });

  it('keeps loopback out unless development mode is explicitly on', () => {
    expect(isAllowedOrigin('http://localhost:5173')).toBe(false);
    expect(isAllowedOrigin('http://localhost:5173', true)).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:5173', true)).toBe(true);
    // Dev mode is not a licence for arbitrary origins.
    expect(isAllowedOrigin('https://attacker.example', true)).toBe(false);
  });

  it('never answers with a wildcard, and always varies on Origin', () => {
    for (const origin of ['https://niknote.online', 'https://attacker.example', null]) {
      const headers = corsFor(new Request('https://edge.test/fn', {
        headers: origin ? { Origin: origin } : {},
      })).headers;
      expect(headers['Access-Control-Allow-Origin'] ?? '').not.toBe('*');
      expect(Object.keys(headers)).toContain('Vary');
      expect(headers.Vary).toContain('Origin');
    }
  });

  it('echoes the origin only when it is trusted, and flags the rest', () => {
    const trusted = corsFor(new Request('https://edge.test/fn', {
      headers: { Origin: 'https://niknote.online' },
    }));
    expect(trusted.rejected).toBe(false);
    expect(trusted.headers['Access-Control-Allow-Origin']).toBe('https://niknote.online');

    const untrusted = corsFor(new Request('https://edge.test/fn', {
      headers: { Origin: 'https://attacker.example' },
    }));
    expect(untrusted.rejected).toBe(true);
    // A rejected origin gets no allow-origin header at all: the browser then
    // refuses to hand the body to the page, even if the handler ran.
    expect(untrusted.headers['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('lets server-to-server calls through (they send no Origin)', () => {
    // Razorpay webhooks, cron jobs and curl have no Origin header. CORS is a
    // browser control, not an auth control — those requests still have to pass
    // the function's own auth check.
    const result = corsFor(new Request('https://edge.test/fn', { method: 'POST' }));
    expect(result.rejected).toBe(false);
    expect(result.headers['Access-Control-Allow-Origin']).toBeUndefined();
    expect(result.headers.Vary).toContain('Origin');
  });

  it('answers preflights with the allowlist, never a wildcard', () => {
    const preflight = (origin: string) =>
      preflightResponse(corsFor(new Request('https://edge.test/fn', {
        method: 'OPTIONS',
        headers: { Origin: origin },
      })));

    const response = preflight('https://niknote.online');
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://niknote.online');
    expect(response.headers.get('Access-Control-Allow-Origin')).not.toBe('*');
    expect(response.headers.get('Access-Control-Max-Age')).toBe('86400');

    // The preflight must advertise the admin/webhook headers the functions read.
    const allowedHeaders = (response.headers.get('Access-Control-Allow-Headers') ?? '').toLowerCase();
    for (const name of ['authorization', 'content-type', 'x-admin-token', 'x-webhook-secret']) {
      expect(allowedHeaders, name).toContain(name);
    }

    const rejected = preflight('https://attacker.example');
    expect(rejected.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('returns 403 for a rejected browser origin', async () => {
    const result = corsFor(new Request('https://edge.test/fn', {
      headers: { Origin: 'https://attacker.example' },
    }));
    const response = forbiddenOriginResponse(result);
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe('origin_not_allowed');
    // Vague on purpose: it does not echo which origin was refused.
  });

  it('keeps the legacy corsHeaders() returning a per-request record', () => {
    // auth-email-hook and razorpay-webhook are server-to-server only, so a
    // request without an Origin gets no allow-origin header — but must still
    // vary, or a proxy could cache one origin's answer for another.
    const headers = corsHeaders(new Request('https://edge.test/fn', { method: 'POST' }));
    expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
    expect(headers.Vary).toContain('Origin');

    const trusted = corsHeaders(new Request('https://edge.test/fn', {
      headers: { Origin: 'https://niknote.online' },
    }));
    expect(trusted['Access-Control-Allow-Origin']).toBe('https://niknote.online');
  });
});
