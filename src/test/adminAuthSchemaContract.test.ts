/**
 * The admin-auth handler must only write columns that exist.
 *
 * This is not hypothetical. A hand-written redeploy of `admin-auth` inserted
 * `username` into `admin_sessions`. That column does not exist, so every
 * *successful* login raised a Postgres error, the function returned a 500, and
 * the login form — which falls back to a generic message when the response has
 * no `error` field — told the user "Invalid admin credentials". Correct
 * credentials looked wrong, and the only clue was in the function logs.
 *
 * Types cannot catch this: supabase-js takes an untyped insert object. The
 * mismatch only exists between the handler and the migration, so it is pinned
 * here by reading both.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const handler = readFileSync(resolve(root, 'supabase/functions/admin-auth/index.ts'), 'utf8');

/** The latest `CREATE TABLE public.admin_sessions` found across migrations. */
function adminSessionsColumns(): string[] {
  const dir = resolve(root, 'supabase/migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  let columns: string[] = [];
  for (const file of files) {
    const sql = readFileSync(resolve(dir, file), 'utf8');
    const match = /CREATE TABLE (?:IF NOT EXISTS )?public\.admin_sessions\s*\(([\s\S]*?)\n\);/i.exec(sql);
    if (!match) continue;
    columns = match[1]
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('--') && !/^(CONSTRAINT|PRIMARY KEY|UNIQUE|FOREIGN KEY|CHECK)\b/i.test(line))
      .map((line) => line.split(/\s+/)[0])
      .filter(Boolean);
  }
  return columns;
}

/**
 * Column names in the `.from('admin_sessions').insert({ ... })` call.
 *
 * The handler no longer uses supabase-js — it posts straight to PostgREST — so
 * the insert is either `.insert({ ... })` or `rest('admin_sessions', { ...,
 * body: { ... } })`. Both shapes are read so the schema contract keeps holding
 * whichever transport the function ships with.
 */
function insertedColumns(): string[] {
  const chain = /\.from\(['"]admin_sessions['"]\)\s*\n?\s*\.insert\(\{([\s\S]*?)\}\)/.exec(handler);
  if (chain) {
    return [...chain[1].matchAll(/^\s*([a-z_][a-z0-9_]*)\s*:/gim)].map((m) => m[1]);
  }
  const direct = /rest\(\s*['"]admin_sessions['"]\s*,\s*\{([\s\S]*?)\n\s{4}\}/.exec(handler);
  if (!direct) return [];
  const body = /\bbody:\s*\{([\s\S]*?)\n\s{6}\}/.exec(direct[1]);
  if (!body) return [];
  return [...body[1].matchAll(/^\s*([a-z_][a-z0-9_]*)\s*:/gim)].map((m) => m[1]);
}

/** Column names in the `.select('a, b')` on admin_sessions. */
function selectedColumns(): string[] {
  const match = /\.from\(['"]admin_sessions['"]\)\s*\n?\s*\.select\(['"]([^'"]+)['"]\)/.exec(handler);
  if (!match) return [];
  return match[1].split(',').map((c) => c.trim()).filter(Boolean);
}

const columns = adminSessionsColumns();

describe('admin-auth ↔ admin_sessions schema', () => {
  it('finds the table definition', () => {
    expect(columns.length).toBeGreaterThan(0);
    expect(columns).toContain('token_hash');
    expect(columns).toContain('expires_at');
  });

  it('inserts only columns that exist', () => {
    const inserted = insertedColumns();
    expect(inserted.length).toBeGreaterThan(0);
    const unknown = inserted.filter((c) => !columns.includes(c));
    // An unknown column makes every login fail with a 500 after the credentials
    // are already known to be correct.
    expect(unknown).toEqual([]);
  });

  it('does not insert a username, which this table has never had', () => {
    expect(columns).not.toContain('username');
    expect(insertedColumns()).not.toContain('username');
  });

  it('selects only columns that exist', () => {
    const selected = selectedColumns();
    const unknown = selected.filter((c) => !columns.includes(c));
    expect(unknown).toEqual([]);
  });

  it('returns expiresAt in the milliseconds the client compares against', () => {
    // The login page stores `data.expiresAt` and later does `Date.now() < expiry`.
    // An ISO string there evaluates to NaN and silently logs the admin out.
    expect(handler).toContain('expiresAt: expiresAt.getTime()');
    expect(handler).not.toMatch(/expiresAt:\s*expiresAt\.toISOString\(\)/);
  });

  it('calls the lockout RPCs that exist, with matching arguments', () => {
    const migration = readdirSync(resolve(root, 'supabase/migrations'))
      .filter((f) => f.endsWith('.sql'))
      .map((f) => readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'))
      .join('\n');

    for (const [fn, args] of [
      ['admin_login_locked', ['p_identifier']],
      ['record_admin_login_failure', ['p_identifier', 'p_max_attempts', 'p_window_minutes']],
      ['clear_admin_login_failures', ['p_identifier']],
    ] as const) {
      expect(handler, `${fn} must be called`).toContain(`rpc('${fn}'`);
      expect(migration, `${fn} must exist in a migration`).toContain(`FUNCTION public.${fn}`);
      for (const arg of args) {
        expect(handler, `${fn} call must pass ${arg}`).toContain(`${arg}:`);
      }
    }
  });
});
