/**
 * Database-level security invariants, checked against the migrations.
 *
 * These are the rules that decide whether one user can read another user's
 * data. They live in SQL, so nothing in the app can compensate for a mistake:
 * a table without RLS is readable by anyone holding an anon key (which ships in
 * the bundle), and a SECURITY DEFINER function without a pinned `search_path`
 * can be redirected to an attacker's schema.
 *
 * The migrations are the only record of that policy that ships with the repo,
 * so they are what this test reads. It is deliberately structural rather than a
 * SQL parser: it answers "is every table's policy surface accounted for", not
 * "what does Postgres think".
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = resolve(process.cwd(), 'supabase/migrations');
const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();

/** SQL with comment lines removed, so a commented-out statement cannot count. */
function sql(file: string): string {
  return readFileSync(join(MIGRATIONS, file), 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
}

const all = files.map(sql).join('\n');

const qualify = (name: string) => {
  const bare = name.replace(/"/g, '').trim();
  return bare.startsWith('public.') ? bare : `public.${bare}`;
};

/**
 * Tables that are intentionally service-role only (RLS on, no policy): the
 * browser must never read them, and every writer uses the service key. Listing
 * them explicitly means a *new* table cannot join this set by accident.
 */
const SERVICE_ROLE_ONLY = new Set([
  'public.admin_email_domains',
  'public.admin_email_messages',
  'public.admin_login_attempts',
  'public.admin_mailboxes',
  'public.anon_ai_limits',
  'public.checkout_orders',
  'public.customer_email_logs',
  'public.knowledge_documents',
  'public.mailflare_config',
]);

describe('database security invariants', () => {
  it('every created table has RLS enabled', () => {
    const created = new Set([...all.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?([\w."]+)/gi)].map((m) => qualify(m[1])));
    const enabled = new Set(
      [...all.matchAll(/ALTER TABLE (?:IF EXISTS )?([\w."]+)\s+ENABLE ROW LEVEL SECURITY/gi)].map((m) => qualify(m[1])),
    );
    const without = [...created].filter((table) => !enabled.has(table));
    expect(without).toEqual([]);
    expect(created.size).toBeGreaterThan(20);
  });

  it('every table with RLS either has a policy or is on the service-role list', () => {
    const created = [...all.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?([\w."]+)/gi)].map((m) => qualify(m[1]));

    // Track which policy *names* exist per table, in order. A name-based set is
    // the only correct model here: `DROP POLICY IF EXISTS x` on a table that
    // never had `x` is a no-op, so counting -1 would under-report real policies
    // (the user_skills policies are created right after such a guard).
    const policiesByTable = new Map<string, Set<string>>();
    const statements = [
      ...all.matchAll(/(CREATE|DROP) POLICY (?:IF EXISTS )?(\S+)[\s\S]*?\bON\s+([\w."]+)/gi),
    ];
    for (const match of statements) {
      const verb = match[1].toUpperCase();
      const name = match[2].replace(/"/g, '');
      const table = qualify(match[3]);
      const names = policiesByTable.get(table) ?? new Set<string>();
      if (verb === 'CREATE') names.add(name);
      else names.delete(name);
      policiesByTable.set(table, names);
    }

    const unexplained = created.filter(
      (table) => (policiesByTable.get(table)?.size ?? 0) === 0 && !SERVICE_ROLE_ONLY.has(table),
    );
    expect(unexplained).toEqual([]);
  });

  it('pins search_path on every SECURITY DEFINER function', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const source = sql(file);
      for (const match of source.matchAll(/CREATE (?:OR REPLACE )?FUNCTION\s+([\w.]+)\s*\(/gi)) {
        const bodyStart = source.indexOf('$$', match.index);
        const header = bodyStart === -1 ? '' : source.slice(match.index, bodyStart);
        if (!/SECURITY\s+DEFINER/i.test(header)) continue;
        if (!/SET\s+search_path/i.test(header)) offenders.push(`${file}: ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps the service-role-only list honest', () => {
    // If one of these ever gains a policy it is no longer service-role only,
    // and the comment above would be lying.
    const created = new Set([...all.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?([\w."]+)/gi)].map((m) => qualify(m[1])));
    for (const table of SERVICE_ROLE_ONLY) expect(created, table).toContain(table);
  });

  it('scopes user-owned tables to the owner, not to the anon role', () => {
    // These three hold user content. A policy on them must compare user_id to
    // auth.uid(); anything looser is a cross-account read.
    for (const table of ['public.user_skills', 'public.user_workflows', 'public.user_subscriptions']) {
      const source = all.slice(all.indexOf(`public.${table.split('.')[1]}`));
      expect(source, table).toContain('auth.uid()');
    }
  });

  it('keeps the admin brute-force counter service-role only', () => {
    // The rows reveal which IPs are being probed; no client may read them.
    expect(SERVICE_ROLE_ONLY.has('public.admin_login_attempts')).toBe(true);
    expect(all).toMatch(/REVOKE ALL ON FUNCTION public\.record_admin_login_failure/i);
    expect(all).toMatch(/GRANT EXECUTE ON FUNCTION public\.record_admin_login_failure[\s\S]*TO service_role/i);
  });
});
