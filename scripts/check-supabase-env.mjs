#!/usr/bin/env node
/**
 * Fail the build when the Supabase config is missing.
 *
 * The browser client used to fall back to a hardcoded project when
 * VITE_SUPABASE_URL was absent. That fallback was removed on purpose: it meant
 * a fork, a preview deploy, or a machine with a stale .env silently talked to
 * the production database. The trade-off is that a misconfigured build now
 * produces a bundle that connects nowhere — and the only symptom is a console
 * error in the user's browser, which nobody reads.
 *
 * So this runs in `prebuild` and turns that silent failure into a loud one, at
 * the point where it is cheap to fix.
 *
 * It checks for presence, not correctness: the values are public (a project URL
 * and the anon key), but CI and previews should never log them.
 */
import { readFileSync, existsSync } from 'node:fs';

const REQUIRED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'];

/** Vercel/CI export variables; a local .env does not. Read it when present. */
function fromDotEnv(name) {
  if (!existsSync('.env')) return '';
  const line = readFileSync('.env', 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith(`${name}=`));
  if (!line) return '';
  return line.slice(name.length + 1).replace(/^["']|["']$/g, '').trim();
}

const missing = REQUIRED.filter((name) => !String(process.env[name] || '').trim() && !fromDotEnv(name));

if (missing.length) {
  console.error(
    [
      '',
      '  ✗ Supabase build config is missing:',
      ...missing.map((name) => `      ${name}`),
      '',
      '    The client has no hardcoded fallback (by design — see',
      '    src/integrations/supabase/client.ts). Set these in the build',
      '    environment, or copy .env.example to .env for local work:',
      '',
      '      cp .env.example .env',
      '',
    ].join('\n'),
  );
  process.exit(1);
}

console.log(`supabase build config: ${REQUIRED.length} variables present`);
