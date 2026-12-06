import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';

// Supabase project settings, from the build environment.
//
// These used to be hardcoded fallbacks. An anon key is public by design (RLS is
// what protects the data), but a *fallback* is a different problem: if a fork,
// a preview deploy or a local .env pointed at another project, the client would
// silently connect to the production project instead — writing a user's notes
// into our database from a machine we do not control. Deployment config must be
// explicit. A missing value fails loudly in the browser console rather than
// quietly reaching for production.
const CONFIG_HINT =
  'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the build environment (see .env.example).';

function resolveSupabaseUrl(): string {
  const raw = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    console.error(`[supabase] VITE_SUPABASE_URL is missing. ${CONFIG_HINT}`);
  }
  return raw;
}

function resolveSupabaseKey(): string {
  const raw = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (!raw) {
    console.error(`[supabase] VITE_SUPABASE_PUBLISHABLE_KEY is missing. ${CONFIG_HINT}`);
  }
  return raw;
}

export const SUPABASE_URL = resolveSupabaseUrl();
export const SUPABASE_PUBLISHABLE_KEY = resolveSupabaseKey();

let supabaseClient: any;

/** Chainable no-op PostgREST builder for the degraded (unconfigured) client. */
function noopQuery(): any {
  const result = Promise.resolve({ data: null, error: null, count: null });
  const builder: any = () => result;
  builder.select = () => builder;
  builder.insert = () => builder;
  builder.upsert = () => builder;
  builder.delete = () => builder;
  builder.update = () => builder;
  builder.eq = () => builder;
  builder.neq = () => builder;
  builder.gt = () => builder;
  builder.gte = () => builder;
  builder.lt = () => builder;
  builder.lte = () => builder;
  builder.in = () => builder;
  builder.is = () => builder;
  builder.order = () => builder;
  builder.limit = () => builder;
  builder.range = () => builder;
  builder.single = () => result;
  builder.maybeSingle = () => result;
  builder.then = (...args: Parameters<typeof result.then>) => result.then(...args);
  return builder;
}

try {
  supabaseClient = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storage: brokeredPreviewStorage(),
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
} catch (err) {
  // Misconfigured build (no VITE_SUPABASE_URL): every call site gets a client
  // that answers "nothing", so the app degrades to local-only instead of
  // throwing a TypeError somewhere deep in a query builder. The console error
  // above is what makes the misconfiguration visible.
  console.error('Supabase client creation failed:', err);
  supabaseClient = {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      setSession: () => Promise.resolve({ data: { session: null, user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInAnonymously: () => Promise.resolve({ data: null, error: new Error('Supabase not initialized') }),
      signInWithPassword: () => Promise.resolve({ data: null, error: new Error('Supabase not initialized') }),
      signUp: () => Promise.resolve({ data: null, error: new Error('Supabase not initialized') }),
      signInWithOAuth: () => Promise.resolve({ data: null, error: new Error('Supabase not initialized') }),
      updateUser: () => Promise.resolve({ data: null, error: new Error('Supabase not initialized') }),
      signOut: () => Promise.resolve(),
    },
    // Chainable no-op query builder. Every filter/ordering helper returns the
    // builder again so `select(...).eq(...).order(...)` resolves to an empty
    // result rather than crashing: a missing env var must not turn into an
    // unhandled TypeError in the UI.
    from: () => noopQuery(),
    functions: {
      invoke: () => Promise.resolve({ data: null, error: new Error('Supabase not initialized') }),
    },
  };
}

export const supabase = supabaseClient;
