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
 * So this runs in `build` and turns that silent failure into a loud one, at the
 * point where it is cheap to fix.
 *
 * Two modes, because "configured" is not the same requirement everywhere:
 *
 *   --required  production. Missing config is a broken deployment: exit 1.
 *   (default)   previews and local builds. A preview with no config is a
 *               legitimate way to look at the UI without touching real data,
 *               so it warns and carries on. CI sets the pair explicitly and
 *               takes this path too.
 *
 * It checks for presence, not correctness: the values are public (a project URL
 * and the anon key), but CI and previews should never log them.
 */
import { readFileSync, existsSync } from 'node:fs';

const REQUIRED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'];
const required = process.argv.includes('--required');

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

if (missing.length && !required) {
  // Preview or local build: the app degrades to local-only, which is a valid
  // way to look at it. Say so once instead of failing the deployment.
  console.warn(
    `supabase build config: ${missing.join(', ')} not set — building without a backend (local-only mode)`,
  );
  process.exit(0);
}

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
