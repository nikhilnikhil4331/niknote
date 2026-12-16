/**
 * The boot-theme script and the CSP hash that allows it.
 *
 * index.html contains one inline `<script>`: it reads the saved theme from
 * localStorage and sets `data-nks-boot-theme` on <html> before React mounts, so
 * a dark-mode user does not see a white flash. It has to be inline and it has
 * to run before the bundle.
 *
 * `script-src` does not include 'unsafe-inline' (that would re-open XSS on every
 * string that reaches the DOM), so the script is allowed by hash instead. The
 * catch: a hash only matches the exact bytes. Editing the script — even a
 * comment — silently invalidates it and the theme flashes white forever, with
 * the only symptom a CSP violation in a console nobody reads.
 *
 * So this test recomputes the hash from the HTML and pins it against the CSP.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const config = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const csp =
  config.headers
    .find((h) => h.source === '/(.*)')
    ?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';

/** Every inline <script> body (no src, no type other than JS). */
function inlineScripts(source: string): string[] {
  const bodies: string[] = [];
  const pattern = /<script(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+json|json)")[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) bodies.push(match[1]);
  return bodies;
}

describe('inline boot script is allowed by hash, not by unsafe-inline', () => {
  it('does not open inline scripts globally', () => {
    const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src ')) ?? '';
    expect(scriptSrc).toBeTruthy();
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it('lists a hash for every inline script in index.html', () => {
    const scripts = inlineScripts(html);
    // Two are expected, and each has a documented job:
    //   1. the marketing site's theme bootstrap (data-nks-boot-theme);
    //   2. the application's theme bootstrap (class + data-nks-studio), which
    //      has to run before React so a dark-mode reader never sees a white
    //      frame on any route.
    // A third one means someone added inline JS that the CSP will block in
    // production, which is the case this assertion exists to catch.
    expect(scripts).toHaveLength(2);

    const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src ')) ?? '';
    for (const body of scripts) {
      const digest = createHash('sha256').update(body, 'utf8').digest('base64');
      const hash = `'sha256-${digest}'`;
      expect(scriptSrc, `CSP is missing ${hash} — the inline script would be blocked`).toContain(hash);
    }
  });

  it('keeps each theme bootstrap doing only its own job', () => {
    const [site, app] = inlineScripts(html);

    expect(site).toContain('niknote.site.theme');
    expect(site).toContain('data-nks-boot-theme');

    // The application bootstrap must agree with src/lib/theme.ts: same keys,
    // same resolution order, same three things painted.
    expect(app).toContain('niknote.workspace.theme');
    expect(app).toContain('data-nks-studio');
    expect(app).toContain('colorScheme');

    // Neither may become a place to put other logic.
    for (const script of [site, app]) {
      expect(script).not.toMatch(/fetch\(|XMLHttpRequest|eval\(|document\.write/i);
      expect(script.length).toBeLessThan(1200);
    }
  });
});
