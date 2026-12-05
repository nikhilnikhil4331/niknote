// Test harness support: the CORS helpers an edge function imports.
//
// Several function tests run the real handler by stripping its import lines and
// evaluating the body with `new Function(...)`. That works because the helpers
// they need are passed in as parameters. Since the CORS migration, every
// browser-facing function also imports `corsFor`, `preflightResponse` and
// `forbiddenOriginResponse` from _shared/cors.ts, so those have to be injected
// the same way.
//
// Re-exporting the real implementation (rather than stubbing it) means the
// tests exercise the actual allowlist: a test that sends an untrusted Origin
// fails here for the same reason production would refuse it.
export {
  corsFor,
  preflightResponse,
  forbiddenOriginResponse,
  isAllowedOrigin,
  corsHeaders,
} from '../../../supabase/functions/_shared/cors.ts';

/**
 * Origins used by the harnesses. Trusted by the allowlist; anything else is
 * refused, which is what makes the `forbiddenOriginResponse` path testable.
 */
export const TEST_TRUSTED_ORIGIN = 'https://niknote.online';
export const TEST_UNTRUSTED_ORIGIN = 'https://attacker.example';
