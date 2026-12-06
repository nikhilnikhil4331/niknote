/**
 * Audit F-02 — security headers must stay in the deployed config.
 *
 * vercel.json is the only place these headers exist (there is no server and no
 * CI). A silent deletion here would remove clickjacking protection and the
 * CSP that backstops any future HTML-injection bug, so pin the important
 * directives with a test.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = JSON.parse(
  readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8'),
) as { headers: { source: string; headers: { key: string; value: string }[] }[] };

const globalHeaders = config.headers.find((h) => h.source === '/(.*)')?.headers ?? [];
const header = (key: string) => globalHeaders.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

describe('vercel.json security headers', () => {
  it('keeps transport and sniffing protections', () => {
    expect(header('Strict-Transport-Security')).toContain('max-age=');
    expect(header('X-Content-Type-Options')).toBe('nosniff');
  });

  it('blocks framing', () => {
    expect(header('X-Frame-Options')).toBe('DENY');
    expect(header('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  it('ships a CSP that blocks inline script and plugins', () => {
    const csp = header('Content-Security-Policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    // Inline scripts, event handlers, and arbitrary eval are not enabled.
    expect(csp).toMatch(/script-src [^;]*'self'/);
    expect(csp).not.toMatch(/script-src [^;]*'unsafe-inline'/);
    expect(csp).not.toMatch(/script-src [^;]*'unsafe-eval'/);
    expect(csp).not.toMatch(/script-src [^;]*\*/);
  });

  it('isolates the browsing context and stops cross-origin embedding', () => {
    // COOP severs cross-origin window references (Spectre-class side channels)
    // while still letting OAuth popups talk back to us.
    expect(header('Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups');
    // CORP: our assets may not be embedded in another origin's document.
    expect(header('Cross-Origin-Resource-Policy')).toBe('same-origin');
    // No speculative DNS for hostnames that appear inside a user's notes.
    expect(header('X-DNS-Prefetch-Control')).toBe('off');
    expect(header('X-Permitted-Cross-Domain-Policies')).toBe('none');
  });

  it('does not over-restrict the features that need device access', () => {
    const policy = header('Permissions-Policy') ?? '';
    expect(policy).toContain('camera=(self)');
    expect(policy).toContain('microphone=(self)');
  });

  it('allows the origins the app actually calls', () => {
    const csp = header('Content-Security-Policy') ?? '';
    for (const origin of [
      'https://*.supabase.co',
      'https://checkout.razorpay.com',
      'https://api.openai.com',
      'https://larprouter.com',
      'https://www.niknote.online',
      'https://fonts.gstatic.com',
      'https://accounts.google.com',
    ]) {
      expect(csp, `${origin} missing from CSP`).toContain(origin);
    }
  });

  // ── Supply chain ────────────────────────────────────────────────────────────
  // A CDN in script-src or worker-src means "run whatever that third party
  // serves, inside our origin". The OCR runtime (worker glue + wasm core) is
  // self-hosted from /ocr/, staged by `npm run build:ocr`, so neither directive
  // needs an external host at all. If someone re-adds a CDN here, the OCR
  // assets have drifted and the app is executing foreign code again.
  it('runs no third-party code: no CDN in script-src or worker-src', () => {
    const csp = header('Content-Security-Policy') ?? '';
    const directive = (name: string) =>
      csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) ?? '';

    const scriptSrc = directive('script-src');
    const workerSrc = directive('worker-src');
    expect(scriptSrc).toBeTruthy();
    expect(workerSrc).toBeTruthy();

    for (const source of [scriptSrc, workerSrc]) {
      expect(source, `CDN reintroduced: ${source}`).not.toMatch(/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|tessdata\.projectnaptha\.com/);
    }
    // The OCR worker is a Web Worker from our own origin.
    expect(workerSrc).toContain("'self'");
  });

  it('pins img-src to hosts the app actually loads images from', () => {
    const csp = header('Content-Security-Policy') ?? '';
    const imgSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('img-src ')) ?? '';
    expect(imgSrc).toBeTruthy();
    // `https:` alone lets an injected <img src> exfiltrate data in the query
    // string to any host on the internet.
    expect(imgSrc).not.toMatch(/\shttps:(\s|$)/);
    const allowed = new Set(["'self'", 'data:', 'blob:', 'https://*.supabase.co', 'https://www.niknote.online']);
    for (const token of imgSrc.replace('img-src ', '').split(/\s+/).filter(Boolean)) {
      expect(allowed, `unexpected img-src host ${token}`).toContain(token);
    }
  });
});
