// ============================================================
// A very small stand-in for `@supabase/supabase-js`.
//
// WHY THIS EXISTS
//
// On 2026-11-28 every edge function in this project that imported
// `https://esm.sh/@supabase/supabase-js@2.39.3` answered
//
//     503 {"code":"BOOT_ERROR","message":"Function failed to start"}
//
// to every request, CORS preflight included — a stage that runs before any of
// the function's own code. `admin-auth` was one of them, which is why the admin
// panel could not be signed into at all. The functions in this project with no
// `esm.sh` import (customer-email, b2b-lead, resend-inbox-sync) kept answering
// throughout, and a brand-new function that imported nothing else still failed,
// so the runtime, the secrets and the project were all fine: the remote import
// was the only thing broken.
//
// The repair is not to point at another CDN, because that moves the same fault
// to someone else's outage. Supabase's own APIs are plain HTTP, and `fetch` is
// the one dependency the edge runtime guarantees. This shim covers the small
// slice of the client that these functions actually use, so they boot from
// their own source tree.
//
// It is deliberately not a general-purpose client: it implements auth-adjacent
// REST (select/insert/update/delete/upsert with filters and ordering), RPC, and
// the three GoTrue admin endpoints used by the welcome-email sender. Anything
// outside that surface should be written as an explicit `fetch` instead of being
// added here.
//
// It lives under `_shared/`, which the deploy tooling skips as a function of its
// own, and is imported by relative path — the same way every function already
// imports `_shared/cors.ts`.
// ============================================================

type Row = Record<string, any>;

export interface QueryResult<T = any> {
  data: T | null;
  error: { message: string; status?: number; code?: string } | null;
  count?: number | null;
}

function env(name: string): string {
  const runtime = globalThis as unknown as { Deno?: { env?: { get?: (k: string) => string | undefined } } };
  return String(runtime.Deno?.env?.get?.(name) || '').trim();
}

// `never` would make `data: null` unassignable; the failure path is typed loosely on purpose.
function fail(message: string, status?: number): QueryResult {
  return { data: null, error: { message, status } };
}

/** Builds one PostgREST query string value, escaping the characters that matter. */
function quote(value: unknown): string {
  const text = typeof value === 'string' ? value : String(value);
  // PostgREST splits list values on commas and treats parentheses as grouping,
  // so a value containing either has to be double-quoted with inner quotes
  // escaped. This mirrors what the JS client does for `.eq()`/`.in()`.
  if (/[,()"]/.test(text)) return `"${text.replace(/"/g, '\\"')}"`;
  return text;
}

interface Filter {
  method: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'is' | 'like' | 'ilike';
  column: string;
  value: unknown;
}

/**
 * The chainable query builder.
 *
 * Every method returns `this`, and `await` works because the object is
 * thenable — the same shape the real client exposes, which is what lets the
 * calling code stay unchanged.
 */
class QueryBuilder implements PromiseLike<QueryResult> {
  private filters: Filter[] = [];
  private orderings: string[] = [];
  private selection = '*';
  private limitValue: number | null = null;
  private isSingle = false;
  private isMaybeSingle = false;
  private payload: Row | Row[] | null = null;
  private verb: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET';
  private prefer: string[] = [];
  private countWanted: string | null = null;

  constructor(
    private readonly base: string,
    private readonly table: string,
    private readonly authHeaders: () => Record<string, string>,
  ) {}

  select(columns = '*') {
    this.selection = columns;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ method: 'eq', column, value });
    return this;
  }

  neq(column: string, value: unknown) {
    this.filters.push({ method: 'neq', column, value });
    return this;
  }

  gt(column: string, value: unknown) {
    this.filters.push({ method: 'gt', column, value });
    return this;
  }

  gte(column: string, value: unknown) {
    this.filters.push({ method: 'gte', column, value });
    return this;
  }

  lt(column: string, value: unknown) {
    this.filters.push({ method: 'lt', column, value });
    return this;
  }

  lte(column: string, value: unknown) {
    this.filters.push({ method: 'lte', column, value });
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push({ method: 'in', column, value: values });
    return this;
  }

  is(column: string, value: unknown) {
    this.filters.push({ method: 'is', column, value });
    return this;
  }

  like(column: string, value: unknown) {
    this.filters.push({ method: 'like', column, value });
    return this;
  }

  ilike(column: string, value: unknown) {
    this.filters.push({ method: 'ilike', column, value });
    return this;
  }

  order(column: string, options: { ascending?: boolean } = {}) {
    this.orderings.push(`${quote(column)}.${options.ascending === false ? 'desc' : 'asc'}`);
    return this;
  }

  limit(value: number) {
    this.limitValue = value;
    return this;
  }

  single() {
    this.isSingle = true;
    this.prefer.push('return=representation');
    return this;
  }

  maybeSingle() {
    this.isMaybeSingle = true;
    return this;
  }

  insert(payload: Row | Row[]) {
    this.verb = 'POST';
    this.payload = payload;
    this.prefer.push('return=representation');
    return this;
  }

  update(payload: Row) {
    this.verb = 'PATCH';
    this.payload = payload;
    this.prefer.push('return=representation');
    return this;
  }

  delete() {
    this.verb = 'DELETE';
    this.prefer.push('return=representation');
    return this;
  }

  upsert(payload: Row | Row[], options: { onConflict?: string } = {}) {
    this.verb = 'POST';
    this.payload = payload;
    this.prefer.push('return=representation', 'resolution=merge-duplicates');
    if (options.onConflict) this.prefer.push(`on_conflict=${options.onConflict}`);
    return this;
  }

  count(mode: 'exact' | 'planned' | 'estimated') {
    this.countWanted = mode;
    return this;
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => {
      const actual = row[filter.column];
      switch (filter.method) {
        case 'eq':
          return String(actual) === String(filter.value);
        case 'neq':
          return String(actual) !== String(filter.value);
        case 'gt':
          return String(actual) > String(filter.value);
        case 'gte':
          return String(actual) >= String(filter.value);
        case 'lt':
          return String(actual) < String(filter.value);
        case 'lte':
          return String(actual) <= String(filter.value);
        case 'in':
          return (filter.value as unknown[]).map(String).includes(String(actual));
        case 'is':
          return filter.value === null ? actual === null || actual === undefined : actual === filter.value;
        default:
          return true;
      }
    });
  }

  async run(): Promise<QueryResult> {
    const base = env('SUPABASE_URL').replace(/\/+$/, '');
    if (!base) return fail('SUPABASE_URL is not set');

    const params: string[] = [`select=${encodeURIComponent(this.selection)}`];
    for (const filter of this.filters) {
      if (filter.method === 'in') {
        const list = (filter.value as unknown[]).map(quote).join(',');
        params.push(`${encodeURIComponent(filter.column)}=in.(${list})`);
      } else if (filter.method === 'is') {
        params.push(`${encodeURIComponent(filter.column)}=is.${filter.value === null ? 'null' : String(filter.value)}`);
      } else {
        params.push(`${encodeURIComponent(filter.column)}=${filter.method}.${encodeURIComponent(quote(filter.value))}`);
      }
    }
    for (const ordering of this.orderings) params.push(`order=${ordering}`);
    if (this.limitValue !== null) params.push(`limit=${this.limitValue}`);
    if (this.countWanted) params.push('select=*');

    const headers: Record<string, string> = {
      ...this.authHeaders(),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (this.prefer.length) headers.Prefer = this.prefer.join(',');
    if (this.countWanted) headers.Prefer = [headers.Prefer, `count=${this.countWanted}`].filter(Boolean).join(',');

    let url = `${base}/rest/v1/${this.table}?${params.join('&')}`;

    // Offline path: `delete()` with `.eq()` filters may be rendered server-side
    // by PostgREST exactly as written, so nothing special is needed here.
    void this.matches;

    let response: Response;
    try {
      response = await fetch(url, {
        method: this.verb,
        headers,
        body: this.payload === null ? undefined : JSON.stringify(this.payload),
      });
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Network request failed');
    }

    const text = await response.text();
    let parsed: any = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const message = (parsed && (parsed.message || parsed.error_description || parsed.error)) || text.slice(0, 200);
      return { data: null, error: { message: String(message), status: response.status, code: parsed?.code } };
    }

    if (this.verb === 'DELETE' || (!this.prefer.includes('return=representation') && this.verb === 'POST')) {
      return { data: null, error: null, count: null };
    }

    const rows = Array.isArray(parsed) ? parsed : parsed === null ? [] : [parsed];
    if (this.isSingle) {
      if (rows.length === 0) return fail('No rows returned', 406);
      return { data: rows[0], error: null };
    }
    if (this.isMaybeSingle) {
      if (rows.length > 1) return fail('Multiple rows returned', 406);
      return { data: rows[0] ?? null, error: null };
    }
    return { data: rows, error: null, count: rows.length };
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

/** The slice of GoTrue's admin API that the welcome-email sender needs. */
class AuthAdmin {
  constructor(
    private readonly base: string,
    private readonly serviceHeaders: () => Record<string, string>,
  ) {}

  async listUsers(options: { page?: number; perPage?: number } = {}): Promise<QueryResult<{ users: any[] }>> {
    const page = Math.max(1, Number(options.page) || 1);
    const perPage = Math.min(1000, Math.max(1, Number(options.perPage) || 50));
    try {
      // GoTrue pages by 1-based page number.
      const res = await fetch(`${this.base}/auth/v1/admin/users?page=${page}&per_page=${perPage}`, {
        headers: { ...this.serviceHeaders(), Accept: 'application/json' },
      });
      const text = await res.text();
      if (!res.ok) return fail(`listUsers failed: ${text.slice(0, 200)}`, res.status);
      const body = text ? JSON.parse(text) : {};
      const users = Array.isArray(body?.users) ? body.users : [];
      return { data: { users }, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'listUsers failed');
    }
  }

  async getUserById(id: string): Promise<QueryResult<{ user: any }>> {
    try {
      const res = await fetch(`${this.base}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
        headers: { ...this.serviceHeaders(), Accept: 'application/json' },
      });
      const text = await res.text();
      if (res.status === 404) return fail('User not found', 404);
      if (!res.ok) return fail(`getUserById failed: ${text.slice(0, 200)}`, res.status);
      const user = text ? JSON.parse(text) : null;
      return { data: { user }, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'getUserById failed');
    }
  }

  async createUser(payload: Row): Promise<QueryResult<{ user: any }>> {
    try {
      const res = await fetch(`${this.base}/auth/v1/admin/users`, {
        method: 'POST',
        headers: { ...this.serviceHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      if (!res.ok) return fail(`createUser failed: ${text.slice(0, 200)}`, res.status);
      return { data: { user: text ? JSON.parse(text) : null }, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'createUser failed');
    }
  }

  async updateUserById(id: string, payload: Row): Promise<QueryResult<{ user: any }>> {
    try {
      const res = await fetch(`${this.base}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { ...this.serviceHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      if (!res.ok) return fail(`updateUserById failed: ${text.slice(0, 200)}`, res.status);
      return { data: { user: text ? JSON.parse(text) : null }, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'updateUserById failed');
    }
  }

  async deleteUser(id: string): Promise<QueryResult<null>> {
    try {
      const res = await fetch(`${this.base}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.serviceHeaders(),
      });
      if (!res.ok) return fail(`deleteUser failed: ${(await res.text()).slice(0, 200)}`, res.status);
      return { data: null, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'deleteUser failed');
    }
  }
}

/**
 * The two Storage calls `secure-image-upload` makes.
 *
 * Uploading is a plain PUT to the object endpoint; the public URL is derived
 * locally, which is why the real client can answer it without a request.
 */
class StorageBucket {
  constructor(
    private readonly base: string,
    private readonly bucket: string,
    private readonly headers: () => Record<string, string>,
  ) {}

  async upload(path: string, body: Uint8Array | ArrayBuffer, options: { contentType?: string; upsert?: boolean } = {}) {
    try {
      const res = await fetch(`${this.base}/storage/v1/object/${this.bucket}/${encodeURI(path)}`, {
        method: 'POST',
        headers: {
          ...this.headers(),
          ...(options.contentType ? { 'Content-Type': options.contentType } : {}),
          'x-upsert': options.upsert ? 'true' : 'false',
        },
        body: body as BodyInit,
      });
      const text = await res.text();
      if (!res.ok) {
        return { data: null, error: { message: `upload failed: ${text.slice(0, 200)}`, status: res.status } };
      }
      return { data: text ? JSON.parse(text) : null, error: null };
    } catch (error) {
      return {
        data: null,
        error: { message: error instanceof Error ? error.message : 'upload failed' },
      };
    }
  }

  getPublicUrl(path: string) {
    return {
      data: { publicUrl: `${this.base}/storage/v1/object/public/${this.bucket}/${encodeURI(path)}` },
    };
  }
}

class Storage {
  constructor(
    private readonly base: string,
    private readonly headers: () => Record<string, string>,
  ) {}

  from(bucket: string) {
    return new StorageBucket(this.base, bucket, this.headers);
  }
}

class Auth {
  readonly admin: AuthAdmin;

  constructor(
    private readonly base: string,
    private readonly anonKey: string,
    private readonly globalHeaders: () => Record<string, string>,
  ) {
    this.admin = new AuthAdmin(base, globalHeaders);
  }

  /**
   * Password sign-in, as GoTrue's `/token?grant_type=password`.
   *
   * Returns the same `{ session, user }` shape the client does, because the
   * guest-session function hands both halves straight to the browser.
   */
  async signInWithPassword(credentials: { email: string; password: string }): Promise<
    QueryResult<{ session: { access_token: string; refresh_token: string } | null; user: any }>
  > {
    try {
      const res = await fetch(`${this.base}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: this.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: credentials.email, password: credentials.password }),
      });
      const text = await res.text();
      const parsed = text ? JSON.parse(text) : null;
      if (!res.ok) {
        return fail(String(parsed?.error_description || parsed?.msg || parsed?.message || 'Sign-in failed'), res.status);
      }
      const session = {
        access_token: String(parsed?.access_token || ''),
        refresh_token: String(parsed?.refresh_token || ''),
      };
      return { data: { session, user: parsed?.user ?? null }, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'Sign-in failed');
    }
  }

  /**
   * The signed-in user.
   *
   * `getUser(jwt)` is also accepted: a server-side caller that already holds a
   * bearer token passes it here rather than setting it on the client.
   */
  async getUser(jwt?: string): Promise<QueryResult<{ user: any }>> {
    try {
      const headers = jwt
        ? { apikey: this.anonKey, Authorization: `Bearer ${jwt}`, Accept: 'application/json' }
        : { ...this.globalHeaders(), Accept: 'application/json' };
      const res = await fetch(`${this.base}/auth/v1/user`, { headers });
      if (res.status === 401 || res.status === 403) return fail('Not signed in', res.status);
      const text = await res.text();
      if (!res.ok) return fail(`getUser failed: ${text.slice(0, 200)}`, res.status);
      const user = text ? JSON.parse(text) : null;
      return { data: { user }, error: null };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'getUser failed');
    }
  }
}

export interface ShimClient {
  from: (table: string) => QueryBuilder;
  rpc: (name: string, args?: Row) => Promise<QueryResult>;
  auth: Auth;
  storage: Storage;
}

export interface ShimOptions {
  global?: { headers?: Record<string, string> };
  auth?: { persistSession?: boolean; autoRefreshToken?: boolean };
}

/**
 * Creates a client backed by plain `fetch`.
 *
 * Same call shape as `createClient(url, key, options)`, so a function can drop
 * the CDN import without changing how it asks for data.
 */
export function createClient(url: string, key: string, options: ShimOptions = {}): ShimClient {
  const base = String(url || env('SUPABASE_URL')).replace(/\/+$/, '');
  const apikey = String(key || env('SUPABASE_SERVICE_ROLE_KEY'));

  const extra = options.global?.headers || {};

  /** Service-role headers: the default for a client built with the secret key. */
  const serviceHeaders = () => ({
    apikey,
    Authorization: `Bearer ${key}`,
    ...extra,
  });

  /** Query headers: honour an explicit Authorization override when given. */
  const queryHeaders = () => {
    if (extra.Authorization) {
      return { apikey, ...extra };
    }
    return serviceHeaders();
  };

  return {
    from: (table: string) => new QueryBuilder(base, table, queryHeaders),
    rpc: async (name: string, args: Row = {}) => {
      try {
        const res = await fetch(`${base}/rest/v1/rpc/${name}`, {
          method: 'POST',
          headers: { ...queryHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        });
        const text = await res.text();
        const parsed = text ? JSON.parse(text) : null;
        if (!res.ok) {
          return { data: null, error: { message: String(parsed?.message || text.slice(0, 200)), status: res.status } };
        }
        return { data: parsed, error: null };
      } catch (error) {
        return fail(error instanceof Error ? error.message : 'rpc failed');
      }
    },
    auth: new Auth(base, apikey, queryHeaders),
    storage: new Storage(base, queryHeaders),
  };
}
