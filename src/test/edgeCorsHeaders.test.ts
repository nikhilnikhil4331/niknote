/**
 * Regression guard for the CORS-drop class of bug.
 *
 * Nine of the edge functions build their responses with a small local `reply`
 * helper. Its shape differs per file — `reply(body, status, headers)` in most,
 * and a bare `reply(body, status)` that closes over `cors` in the webhook-style
 * ones — and every parameter is positional.
 *
 * That combination is how an extra argument hides. `reply(body, status, 200,
 * corsHeaders)` does not raise a runtime error and does not fail a test that
 * only checks the body. `{ ...200 }` spreads to nothing, so the response goes
 * out with no `Access-Control-Allow-Origin`; the browser withholds the body and
 * supabase-js reports a transport failure, so the symptom never points at the
 * header.
 *
 * It shipped twice in this repo:
 *
 *   process-document     `jsonResponse(value, status, rateLimitHeaders)` passed
 *                        the rate-limit object where the CORS object belonged.
 *   admin-welcome-email  `reply(result.body, result.status, 200, corsHeaders)`
 *                        put the `200` in the headers slot, on the one action
 *                        that actually sends mail.
 *
 * So this reads each helper's own signature and counts arguments against it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FUNCTIONS_DIR = resolve(process.cwd(), 'supabase/functions');

function read(name: string): string {
  return readFileSync(resolve(FUNCTIONS_DIR, name, 'index.ts'), 'utf8');
}

/**
 * Splits the argument list of the call whose `(` sits at `open`.
 *
 * Walks character by character so quotes, template literals and nested
 * brackets are respected. Angle brackets are handled separately below, because
 * `<` is far more often a comparison (`sentCount > 0`) than a generic here.
 */
function splitArgs(source: string, open: number): string[] | null {
  const args: string[] = [];
  let depth = 0;
  let start = open + 1;
  let quote: string | null = null;

  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    const prev = source[i - 1];

    if (quote) {
      if (ch === quote && prev !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      depth += 1;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0 && ch === ')') {
        const tail = source.slice(start, i).trim();
        if (tail) args.push(tail);
        return args;
      }
      continue;
    }
    if (ch === ',' && depth === 1) {
      // A comma inside a generic (`Record<string, string>`) belongs to the
      // type. Only split when the angle brackets opened so far are still open.
      const before = source.slice(open, i);
      const angles = before.split('<').length - before.split('>').length;
      if (angles > 0) continue;
      const arg = source.slice(start, i).trim();
      if (arg) args.push(arg);
      start = i + 1;
    }
  }
  return null;
}

interface Helper {
  name: string;
  params: string[];
  calls: { args: string[]; line: number }[];
}

const DECL = (name: string) =>
  new RegExp(`(?:const\\s+${name}\\s*(?::[^=]+)?=\\s*\\(|function\\s+${name}\\s*\\()`);

/** Finds a helper's declaration and every call to it. */
function analyseHelper(source: string, name: string): Helper | null {
  const decl = DECL(name).exec(source);
  if (!decl) return null;
  // Both supported forms end with the opening paren: `function f(` and
  // `const f = (`.
  const declOpen = decl.index + decl[0].length - 1;
  if (source[declOpen] !== '(') return null;
  const params = splitArgs(source, declOpen);
  if (!params) return null;

  const calls: { args: string[]; line: number }[] = [];
  const callRe = new RegExp(`\\b${name}\\(`, 'g');
  let match: RegExpExecArray | null;
  while ((match = callRe.exec(source))) {
    const callOpen = match.index + match[0].length - 1;
    // Skip the declaration itself.
    if (callOpen === declOpen) continue;
    const args = splitArgs(source, callOpen);
    if (args) calls.push({ args, line: source.slice(0, match.index).split('\n').length });
  }
  return { name, params, calls };
}

/** Every function in the repo that declares a `reply` helper. */
function discoverFunctions(): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(FUNCTIONS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    // `_shared` holds helpers, not a function. It has no index.ts.
    if (entry.name.startsWith('_')) continue;
    try {
      if (DECL('reply').test(read(entry.name))) names.push(entry.name);
    } catch {
      // A directory with no index.ts is not an edge function.
    }
  }
  return names.sort();
}

const FILES = discoverFunctions().map((name) => {
  const source = read(name);
  const helpers = ['reply', 'jsonResponse']
    .map((helper) => analyseHelper(source, helper))
    .filter((h): h is Helper => h !== null);
  return { name, source, helpers };
});

describe('edge function reply helpers keep their CORS headers', () => {
  it('finds the functions that declare a reply helper', () => {
    // If this drops the rest of the suite passes vacuously.
    expect(FILES.length).toBeGreaterThanOrEqual(9);
    expect(FILES.map((f) => f.name)).toContain('admin-welcome-email');
    expect(FILES.map((f) => f.name)).toContain('customer-email');
  });

  it('parses a known helper signature', () => {
    // Locks down the parser itself: the bug that hid admin-welcome-email was a
    // declaration regex that silently found nothing.
    const entry = FILES.find((f) => f.name === 'admin-welcome-email');
    const helper = entry?.helpers.find((h) => h.name === 'reply');
    expect(helper, 'admin-welcome-email must expose a parsed reply helper').toBeDefined();
    expect(helper?.params).toHaveLength(3);
    expect(helper?.params[2]).toMatch(/header/i);
    expect(helper!.calls.length).toBeGreaterThan(5);
  });

  it.each(FILES)('$name never passes more arguments than its helper accepts', ({ name, helpers }) => {
    const offenders: string[] = [];
    for (const helper of helpers) {
      for (const call of helper.calls) {
        if (call.args.length > helper.params.length) {
          offenders.push(
            `line ${call.line}: ${helper.name} got ${call.args.length}, accepts ${helper.params.length}`,
          );
        }
      }
    }
    expect(offenders, `${name}: ${offenders.join(' | ')}`).toEqual([]);
  });

  it.each(FILES)('$name never passes a bare status where a headers object belongs', ({ name, helpers }) => {
    const offenders: string[] = [];
    for (const helper of helpers) {
      const headersIndex = helper.params.findIndex((p) => /header/i.test(p));
      if (headersIndex === -1) continue;
      for (const call of helper.calls) {
        const arg = call.args[headersIndex];
        if (arg && /^\d+$/.test(arg)) {
          offenders.push(`line ${call.line}: ${arg} in the headers slot`);
        }
      }
    }
    expect(offenders, `${name}: ${offenders.join(' | ')}`).toEqual([]);
  });

  it('admin-welcome-email sends the CORS object on the send_welcome branch', () => {
    const entry = FILES.find((f) => f.name === 'admin-welcome-email');
    const helper = entry?.helpers.find((h) => h.name === 'reply');
    const call = helper?.calls.find((c) => c.args[0] === 'result.body');
    expect(call, 'send_welcome must reply with result.body').toBeDefined();
    expect(call?.args[2]).toBe('corsHeaders');
  });

  it('every function echoes the origin instead of answering with a wildcard', () => {
    for (const { name, source } of FILES) {
      expect(source, `${name} hardcodes a wildcard ACAO`).not.toMatch(
        /['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/,
      );
    }
  });
});
