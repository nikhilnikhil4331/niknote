/**
 * The /api/admin-login fallback.
 *
 * The direct edge call from the browser can fail before it produces any HTTP
 * response at all — a stale build URL, an Origin the function's allowlist does
 * not list, or a preflight rejected for a header. supabase-js reports all three
 * as "Failed to send a request to the Edge Function", which is indistinguishable
 * from a genuine wrong password and gives the admin nothing to act on.
 *
 * The proxy repeats the same call server-to-server where none of those browser
 * rules apply. These assertions cover the properties that make that safe: it
 * forwards rather than reimplements the check, it does not invent a session,
 * and it cannot be used to read the response from an arbitrary page.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'api/admin-login.ts'), 'utf8');
const loginPage = readFileSync(resolve(process.cwd(), 'src/pages/AdminLogin.tsx'), 'utf8');
const panelPage = readFileSync(resolve(process.cwd(), 'src/pages/AdminPanelNikhil.tsx'), 'utf8');
const shared = readFileSync(resolve(process.cwd(), 'src/lib/adminLogin.ts'), 'utf8');
const client = readFileSync(resolve(process.cwd(), 'src/integrations/supabase/client.ts'), 'utf8');

describe('/api/admin-login proxy', () => {
  it('forwards to the same function the client calls', () => {
    expect(source).toContain('/functions/v1/admin-auth');
    expect(shared).toContain("supabase.functions.invoke('admin-auth'");
  });

  it('never verifies the password itself', () => {
    // The whole point is that there is one implementation of the credential
    // check. A second `===` comparison here would be a second way to get it
    // wrong, and would silently keep working after a password rotation.
    expect(source).not.toMatch(/ADMIN_PASSWORD/);
    expect(source).not.toMatch(/ADMIN_USERNAME/);
    expect(source).not.toMatch(/username\s*===|password\s*===/);
  });

  it('does not mint or store a token of its own', () => {
    expect(source).not.toMatch(/randomUUID/);
    expect(source).not.toMatch(/admin_sessions/);
    expect(source).not.toContain('sessionStorage');
  });

  it('passes the upstream status through instead of flattening it', () => {
    // A 401 must stay a 401 and a 429 must keep its Retry-After, otherwise the
    // page goes back to showing one generic message for every outcome.
    expect(source).toMatch(/status:\s*upstream\.status/);
  });

  it('forwards the caller address so the per-IP lockout still works', () => {
    expect(source).toMatch(/x-forwarded-for/);
  });

  it('does not answer with a wildcard origin', () => {
    expect(source).not.toMatch(/['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/);
    expect(source).toContain("headers['Access-Control-Allow-Origin'] = origin");
    expect(source).toMatch(/Vary:\s*'Origin'/);
  });

  it('names the deployment fault when the server has no Supabase URL', () => {
    // This is the failure that used to reach the admin as "could not reach the
    // admin service" with no hint that the build environment was at fault.
    expect(source).toContain('admin_login_proxy_not_configured');
    expect(source).toMatch(/VITE_SUPABASE_URL/);
  });

  it('calls the edge function before the proxy, and only on a dead transport', () => {
    // The order lives in one module now, because two screens gate the panel and
    // the second one had drifted: it kept its own copy of the call and never
    // got the fallback at all.
    const loginAt = shared.indexOf('export async function adminLogin(');
    const directAt = shared.indexOf("supabase.functions.invoke('admin-auth'", loginAt);
    const proxyAt = shared.indexOf('async function throughProxy(');
    expect(loginAt).toBeGreaterThan(-1);
    expect(directAt).toBeGreaterThan(-1);
    expect(proxyAt).toBeGreaterThan(-1);
    // The entry point must try the function first and only then the proxy.
    expect(directAt).toBeLessThan(shared.indexOf('throughProxy(', loginAt));
    // A function that ANSWERED (any status) must never reach the proxy: a 401
    // is a wrong password and retrying it would spend another lockout attempt.
    expect(shared).toContain('directStatus !== undefined');
  });

  it('is used by both admin gates, so neither can drift again', () => {
    for (const [name, file] of [
      ['/admin-login', loginPage],
      ['/admin-panel-nikhil', panelPage],
    ] as const) {
      expect(file, `${name} must sign in through the shared module`).toContain("@/lib/adminLogin");
      // Sign-in specifically. Reading an existing session is a separate,
      // read-only call and calls no proxy, so it stays in the panel.
      expect(file, `${name} must not sign in by itself`).not.toContain("action: 'login'");
    }
  });

  it('lets a same-origin call through, because that is how the site uses it', () => {
    expect(source).toMatch(/new URL\(req\.url\)\.origin === origin/);
  });

  it('has no hardcoded Supabase project in the client', () => {
    // Guards the premise: the proxy is a fallback for a *misconfigured* client,
    // not a licence to hardcode a project URL back into the bundle.
    expect(client).not.toMatch(/atuxocibsmflgwlwuvmv/);
  });
});
