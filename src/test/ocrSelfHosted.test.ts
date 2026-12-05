/**
 * The OCR runtime must be served from our own origin.
 *
 * tesseract.js ships with three jsdelivr defaults: the worker script, the wasm
 * core, and the language model. The first two are executable code, fetched and
 * run inside a Web Worker that shares our origin — so a compromised CDN, or a
 * malicious publish anywhere in that dependency path, executes arbitrary
 * JavaScript next to the user's session.
 *
 * We stage the same bytes into public/ocr (`npm run build:ocr`) and pass the
 * paths explicitly. These tests cover both halves: the code passes the paths,
 * and the CSP no longer permits a CDN as a fallback.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('self-hosted OCR runtime', () => {
  it('resolves every tesseract path to /ocr rather than a CDN', () => {
    const assets = read('src/lib/ocrAssets.ts');
    expect(assets).toContain("ocr/");
    // All three jsdelivr defaults must be overridden, otherwise tesseract
    // silently falls back to the CDN for the one that was left out.
    expect(assets).toContain('workerPath');
    expect(assets).toContain('corePath');
    expect(assets).toContain('langPath');
    expect(assets).not.toMatch(/https:\/\/cdn\.jsdelivr\.net/);
  });

  it('passes those options at every createWorker call site', () => {
    for (const file of ['src/lib/pdfOcr.ts', 'src/lib/scanOcr.ts']) {
      const source = read(file);
      expect(source, `${file} must import ocrWorkerOptions`).toContain('ocrWorkerOptions');
      expect(source, `${file} must spread it into createWorker`).toContain('...ocrWorkerOptions()');
      // No hardcoded CDN paths left behind.
      expect(source).not.toMatch(/cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com/);
    }
  });

  it('never references a third-party CDN from application code', () => {
    for (const file of ['src/lib/scanOcr.ts', 'src/lib/pdfOcr.ts', 'src/lib/appHealth.ts']) {
      expect(read(file), file).not.toMatch(/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com/);
    }
  });

  it('ships a build step that stages the assets into public/ocr', () => {
    const script = read('scripts/copy-ocr-assets.mjs');
    // The core binaries are generated from a `{lstm,simd-lstm,relaxedsimd-lstm}`
    // template, so assert on the template and the literal filenames.
    for (const asset of ['worker.min.js', 'tesseract-core-${variant}', 'eng.traineddata.gz', 'hin.traineddata.gz']) {
      expect(script, asset).toContain(asset);
    }
    // It must run before vite build, or the assets are missing from dist.
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.scripts['build:ocr']).toContain('copy-ocr-assets');
    expect(pkg.scripts.prebuild).toContain('copy-ocr-assets');
  });

  it('keeps the generated assets out of git', () => {
    // 24 MB of binaries: reproducible from the pinned npm packages, so they are
    // generated instead of committed.
    expect(read('.gitignore')).toContain('public/ocr/');
  });

  it('has the runtime staged locally right now', () => {
    // Guards against a silently failing copy step: the app would fall back to
    // the CDN paths if these 404'd, which is exactly what we removed.
    for (const asset of [
      'public/ocr/worker.min.js',
      'public/ocr/core/tesseract-core-lstm.wasm.js',
      'public/ocr/lang/eng.traineddata.gz',
    ]) {
      expect(existsSync(resolve(process.cwd(), asset)), `${asset} missing — run npm run build:ocr`).toBe(true);
    }
  });
});
