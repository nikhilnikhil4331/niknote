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
const client = readFileSync(resolve(process.cwd(), 'src/integrations/supabase/client.ts'), 'utf8');

describe('/api/admin-login proxy', () => {
  it('forwards to the same function the page calls directly', () => {
    expect(source).toContain('/functions/v1/admin-auth');
    expect(loginPage).toContain("supabase.functions.invoke('admin-auth'");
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

  it('keeps the direct call first and the proxy as the fallback', () => {
    const directAt = loginPage.indexOf("supabase.functions.invoke('admin-auth'");
    const proxyAt = loginPage.indexOf('signInThroughProxy(');
    expect(directAt).toBeGreaterThan(-1);
    expect(proxyAt).toBeGreaterThan(directAt);
    // Only a transport failure (no HTTP status) may reach the fallback.
    expect(loginPage).toContain('status === undefined');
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
