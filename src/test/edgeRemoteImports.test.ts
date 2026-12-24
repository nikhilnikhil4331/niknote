// ============================================================
// Guards the repair for the 2026-11-28 edge outage.
//
// `esm.sh` stopped resolving, and on Supabase Edge Functions a remote import
// that cannot be fetched is not a warning: the module never initialises, so
// *every* request — CORS preflight included — answered
// `503 {"code":"BOOT_ERROR"}` before any handler ran. `admin-auth` was in that
// set, which meant the admin panel could not be signed into at all, and nothing
// was logged because the login handler never executed.
//
// Two invariants keep that from coming back:
//   1. A function that has to run during an incident imports nothing from a
//      third-party URL.
//   2. The local client covers the calls these functions actually make.
// ============================================================

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const FUNCTIONS_DIR = resolve(process.cwd(), 'supabase/functions');
const SHARED = resolve(FUNCTIONS_DIR, '_shared/supabaseRest.ts');
const shared = readFileSync(SHARED, 'utf8');

/**
 * Removes comments before a source is scanned.
 *
 * These files have to *explain* the outage, and the explanation names the CDN
 * host. A naive substring check would then flag the documentation as the bug.
 */
function code(source: string): string {
  // Park the scheme separators first. `https://` contains `//`, so stripping
  // comments naively eats the rest of any line that mentions a URL — which is
  // exactly the text these checks are looking for.
  const parked = source.replace(/https:\/\//g, 'https:\u0000').replace(/wss:\/\//g, 'wss:\u0000');
  const stripped = parked
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/[^\n]*/g, '$1');
  return stripped.replace(/https:\u0000/g, 'https://').replace(/wss:\u0000/g, 'wss://');
}

/** Every function directory, skipping `_shared`, which is not a function. */
function functionDirs(): string[] {
  return readdirSync(FUNCTIONS_DIR).filter((name) => {
    if (name.startsWith('_')) return false;
    try {
      return statSync(resolve(FUNCTIONS_DIR, name)).isDirectory();
    } catch {
      return false;
    }
  });
}

function readIndex(dir: string): string {
  return readFileSync(resolve(FUNCTIONS_DIR, dir, 'index.ts'), 'utf8');
}

describe('the shim itself', () => {
  it('needs no third-party module to load', () => {
    // Only relative imports and no remote specifier anywhere in the file.
    expect(code(shared)).not.toMatch(/from\s+['"]https?:\/\//);
    expect(code(shared)).not.toMatch(/import\s*\(\s*['"]https?:\/\//);
    // Its only import is the type-free stdlib; nothing from the network.
    const imports = code(shared).match(/^\s*import\s[^;]*;/gm) || [];
    for (const line of imports) {
      expect(line, `unexpected remote dependency: ${line}`).not.toMatch(/https?:\/\//);
    }
    expect(shared).toContain('export function createClient');
  });

  it('covers the query surface the functions use', () => {
    for (const method of [
      'select',
      'eq',
      'neq',
      'gt',
      'gte',
      'lt',
      'lte',
      'in',
      'is',
      'order',
      'limit',
      'single',
      'maybeSingle',
      'insert',
      'update',
      'upsert',
      'delete',
      'count',
    ]) {
      expect(code(shared), `shim is missing .${method}()`).toContain(`${method}(`);
    }
    // `rpc` is an object property on the client, not a builder method.
    expect(code(shared), 'shim is missing rpc').toContain('rpc: async');
    // GoTrue admin endpoints used by the welcome-email sender.
    expect(shared).toContain('/auth/v1/admin/users');
    expect(shared).toContain('/auth/v1/user');
    expect(shared).toContain('/rest/v1/');
  });

  it('is thenable, so `await client.from(...)` keeps working', () => {
    expect(shared).toContain('implements PromiseLike<QueryResult>');
    expect(shared).toContain('then<TResult1 = QueryResult');
  });

  it('quotes values that PostgREST would otherwise split', () => {
    // A comma or parenthesis inside a filter value has to be quoted, or the
    // value silently becomes two filters.
    expect(shared).toContain('if (/[,()"]/.test(text))');
  });
});

describe('the functions that must survive a CDN outage', () => {
  // These are the ones an admin needs while fixing the site. A CDN import in any
  // of them means the panel is dead the moment that CDN is.
  const CRITICAL = ['admin-auth', 'admin-welcome-email'];

  for (const dir of CRITICAL) {
    it(`${dir} has no remote import`, () => {
      const source = code(readIndex(dir));
      expect(source, `${dir} must not import from a remote URL`).not.toMatch(
        /^\s*import[^;]*from\s+['"]https?:\/\//m,
      );
      expect(source, `${dir} must not use a remote dynamic import`).not.toMatch(
        /import\s*\(\s*['"]https?:\/\//,
      );
    });
  }

  // Only the functions that ask for a client get one; admin-auth speaks to
  // PostgREST directly and has no client at all, which is fewer moving parts.
  const USES_CLIENT = ['admin-welcome-email'];

  for (const dir of USES_CLIENT) {
    it(`${dir} imports the local client instead`, () => {
      const source = code(readIndex(dir));
      expect(source).toMatch(
        /import\s*\{[^}]*createClient[^}]*\}\s*from\s*['"]\.\.\/_shared\/supabaseRest\.ts['"]/,
      );
    });
  }

  it('admin-auth declares the router itself rather than importing one', () => {
    const source = code(readIndex('admin-auth'));
    expect(source).toContain('Deno.serve(');
    expect(source).not.toContain('deno.land/std');
  });
});

describe('the deployed function list', () => {
  it('renders the list this test walks, so a new function is covered', () => {
    const dirs = functionDirs();
    expect(dirs.length).toBeGreaterThan(20);
    expect(dirs).toContain('admin-auth');
    expect(dirs).toContain('admin-welcome-email');
    // `_shared` must never be treated as a function: it has no index.ts.
    expect(dirs).not.toContain('_shared');
  });
});

describe('createClient behaviour', () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    vi.resetModules();
    (globalThis as any).Deno = {
      env: {
        get: (key: string) =>
          ({
            SUPABASE_URL: 'https://proj.supabase.co',
            SUPABASE_SERVICE_ROLE_KEY: 'service-key',
            SUPABASE_ANON_KEY: 'anon-key',
          })[key],
      },
    };
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    delete (globalThis as any).Deno;
  });

  async function loadShim() {
    // Vitest transforms the TS module for us; `import` is fine here.
    return import('../../supabase/functions/_shared/supabaseRest');
  }

  it('builds a PostgREST URL with filters, ordering and a limit', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    globalThis.fetch = (async (url: any, init: any) => {
      calls.push({ url: String(url), init });
      return new Response(JSON.stringify([{ id: 'a' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    const { createClient } = await loadShim();
    const client = createClient('https://proj.supabase.co', 'service-key');
    await client
      .from('customer_email_logs')
      .select('user_id, created_at')
      .eq('template_id', 'welcome')
      .eq('status', 'sent')
      .in('user_id', ['a', 'b'])
      .order('created_at', { ascending: false })
      .limit(5);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain('/rest/v1/customer_email_logs?');
    expect(calls[0].url).toContain('template_id=eq.welcome');
    expect(calls[0].url).toContain('user_id=in.(a,b)');
    expect(calls[0].url).toContain('order=created_at.desc');
    expect(calls[0].url).toContain('limit=5');
    expect((calls[0].init.headers as Record<string, string>).apikey).toBe('service-key');
  });

  it('returns null rather than throwing for maybeSingle with no match', async () => {
    globalThis.fetch = (async () =>
      new Response('[]', { status: 200 })) as unknown as typeof fetch;
    const { createClient } = await loadShim();
    const { data, error } = await createClient('https://proj.supabase.co', 'k')
      .from('mailflare_config')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('authenticates getUser() with an explicit bearer token', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), headers: init?.headers as Record<string, string> });
      return new Response(JSON.stringify({ id: 'u1' }), { status: 200 });
    }) as unknown as typeof fetch;
    const { createClient } = await loadShim();
    const { data, error } = await createClient('https://proj.supabase.co', 'k').auth.getUser('jwt-abc');
    expect(error).toBeNull();
    expect(data?.user?.id).toBe('u1');
    // The caller's token must replace the service key, not sit beside it.
    expect(calls[0].headers.Authorization).toBe('Bearer jwt-abc');
    expect(calls[0].headers.apikey).toBe('k');
  });

  it('surfaces a GoTrue 401 as an error, not an exception', async () => {
    globalThis.fetch = (async () =>
      new Response('{"msg":"invalid token"}', { status: 401 })) as unknown as typeof fetch;
    const { createClient } = await loadShim();
    const { data, error } = await createClient('https://proj.supabase.co', 'k').auth.getUser();
    expect(data).toBeNull();
    expect(error?.status).toBe(401);
  });

  it('reads the GoTrue admin user list as { users }', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ users: [{ id: 'u1' }] }), { status: 200 })) as unknown as typeof fetch;
    const { createClient } = await loadShim();
    const { data } = await createClient('https://proj.supabase.co', 'k').auth.admin.listUsers({
      page: 2,
      perPage: 200,
    });
    expect(data?.users).toHaveLength(1);
  });

  it('turns a transport failure into an error rather than a rejected promise', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const { createClient } = await loadShim();
    const { data, error } = await createClient('https://proj.supabase.co', 'k')
      .from('user_roles')
      .select('user_id');
    expect(data).toBeNull();
    expect(error?.message).toContain('Failed to fetch');
  });
});
