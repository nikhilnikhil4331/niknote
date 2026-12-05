/**
 * supabase/config.toml must describe the project it is deployed to.
 *
 * Two failure modes this file has already had, both silent:
 *
 * 1. `project_id` pointed at `ievggapvfidhygkhtkug`, a project this account can
 *    no longer reach. `supabase functions deploy` reads this value, so the
 *    command would have failed — or, worse on a machine with a stale login,
 *    succeeded against the wrong project.
 *
 * 2. `verify_jwt` disagreed with the deployed functions. `openai-brain` and
 *    `editor-ai` were declared `true` while running `false`, so a deploy would
 *    have *removed* a JWT check from two paid AI endpoints. Several functions
 *    were missing from the file entirely, which makes the CLI apply its
 *    default and change behaviour without anyone deciding to.
 *
 * Neither is caught by the type system or by any other test, so it is pinned
 * here against the values read from the live project.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = readFileSync(resolve(process.cwd(), 'supabase/config.toml'), 'utf8');

/** The audited production project. */
const PRODUCTION_REF = 'atuxocibsmflgwlwuvmv';

/** verify_jwt as deployed, read from the project's edge function list. */
const DEPLOYED: Record<string, boolean> = {
  'admin-auth': false,
  'admin-user-management': false,
  'admin-welcome-email': false,
  'ai-proxy': true,
  'ai-writing-assist': false,
  'analyze-handwriting': false,
  'auth-email-hook': false,
  'b2b-lead': true,
  'create-razorpay-order': false,
  'customer-email': false,
  'editor-ai': true,
  'extract-handwriting-text': false,
  'guest-session': false,
  'handwriting-vision': true,
  'openai-brain': true,
  'process-document': false,
  'razorpay-webhook': false,
  'record-payment': false,
  'resend-inbox-sync': false,
  'sales-overview': true,
  'scan-receipt': true,
  'secure-image-upload': false,
  'verify-razorpay-payment': true,
};

/** Parse `[functions.<slug>] verify_jwt = <bool>` blocks. */
function declared(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const pattern = /\[functions\.([a-z0-9-]+)\]\s*\n\s*verify_jwt\s*=\s*(true|false)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(config)) !== null) out[match[1]] = match[2] === 'true';
  return out;
}

describe('supabase/config.toml', () => {
  it('points at the audited production project', () => {
    const ref = /^project_id\s*=\s*"([^"]+)"/m.exec(config)?.[1];
    expect(ref).toBe(PRODUCTION_REF);
    // The pre-audit project must not come back.
    expect(config).not.toContain('ievggapvfidhygkhtkug');
  });

  it('declares every deployed function', () => {
    const entries = declared();
    const missing = Object.keys(DEPLOYED).filter((slug) => !(slug in entries));
    expect(missing).toEqual([]);
  });

  it('never declares a function that is not deployed', () => {
    const entries = Object.keys(declared());
    const extra = entries.filter((slug) => !(slug in DEPLOYED));
    expect(extra).toEqual([]);
  });

  it('matches the deployed verify_jwt for every function', () => {
    const entries = declared();
    const drift = Object.entries(DEPLOYED)
      .filter(([slug, expected]) => entries[slug] !== expected)
      .map(([slug, expected]) => `${slug}: file=${entries[slug]} deployed=${expected}`);
    // A mismatch here means the next `supabase functions deploy` silently
    // changes who can call the endpoint.
    expect(drift).toEqual([]);
  });

  it('keeps a JWT gate on the paid AI endpoints', () => {
    const entries = declared();
    for (const slug of ['openai-brain', 'editor-ai', 'handwriting-vision', 'verify-razorpay-payment']) {
      expect(entries[slug], `${slug} must require a JWT`).toBe(true);
    }
  });

  it('lets the server-to-server functions through without a JWT', () => {
    const entries = declared();
    // Webhooks and cron callers have no Supabase session; these verify their
    // own signature or admin token inside the handler.
    for (const slug of ['razorpay-webhook', 'auth-email-hook', 'admin-auth']) {
      expect(entries[slug], `${slug} must not require a platform JWT`).toBe(false);
    }
  });
});
