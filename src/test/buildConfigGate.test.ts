/**
 * The build must refuse to run without Supabase config.
 *
 * Removing the hardcoded fallback in src/integrations/supabase/client.ts was
 * the right call — it silently pointed forks and previews at production — but
 * it moved the failure from "wrong database" to "no database", and a bundle
 * with no database only announces itself as a console error in someone's
 * browser. `scripts/check-supabase-env.mjs` runs in prebuild so that failure
 * happens on the build machine instead.
 *
 * These tests run the real script, because a check nobody executes is not a
 * check.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const script = resolve(process.cwd(), 'scripts/check-supabase-env.mjs');

function run(env: Record<string, string>, args: string[] = []) {
  // An empty HOME keeps a stray ~/.env from making the result machine-dependent.
  return spawnSync(process.execPath, [script, ...args], {
    env: { PATH: process.env.PATH ?? '', HOME: '' as string, ...env },
    encoding: 'utf8',
    cwd: '/tmp',
  });
}

describe('Supabase build config check', () => {
  it('fails a production build when both variables are missing', () => {
    const result = run({}, ['--required']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('VITE_SUPABASE_URL');
    expect(result.stderr).toContain('VITE_SUPABASE_PUBLISHABLE_KEY');
    // The message has to say what to do, not just that something is wrong.
    expect(result.stderr).toContain('cp .env.example .env');
  });

  it('fails a production build when only one is missing', () => {
    const result = run({ VITE_SUPABASE_URL: 'https://project.supabase.co' }, ['--required']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('VITE_SUPABASE_PUBLISHABLE_KEY');
    expect(result.stderr).not.toContain('      VITE_SUPABASE_URL');
  });

  it('treats an empty value as missing', () => {
    // Vercel will happily export a variable as the empty string.
    const result = run({ VITE_SUPABASE_URL: '   ', VITE_SUPABASE_PUBLISHABLE_KEY: 'key' }, ['--required']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('VITE_SUPABASE_URL');
  });

  // A preview with no config is a legitimate way to look at the UI without
  // touching real data — that is the local-only mode the client degrades into.
  // It must not fail the deployment; it must say so once.
  it('lets a preview build through, with a warning', () => {
    const result = run({});
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('local-only mode');
    expect(result.stderr).toContain('VITE_SUPABASE_URL');
  });

  it('passes when both are set, and never echoes the values', () => {
    const result = run({
      VITE_SUPABASE_URL: 'https://project.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'a-very-secret-looking-key',
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('2 variables present');
    expect(`${result.stdout}${result.stderr}`).not.toContain('a-very-secret-looking-key');
  });

  it('is required only on a production build', () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    // Prebuild runs for every deploy (previews included), so it must not carry
    // the hard requirement — that is what broke the last preview.
    expect(pkg.scripts.prebuild).not.toContain('check-supabase-env');
    // `build` gates on VERCEL_ENV and only demands config for production.
    expect(pkg.scripts.build).toContain('VERCEL_ENV');
    expect(pkg.scripts.build).toContain('check-supabase-env.mjs --required');
    expect(pkg.scripts.build).toContain('vite build');
  });
});
