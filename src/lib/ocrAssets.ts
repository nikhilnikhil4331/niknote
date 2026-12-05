// ============================================================
// NikNote — OCR asset locations (self-hosted)
//
// tesseract.js, by default, downloads three things from cdn.jsdelivr.net at
// runtime: the worker script, the wasm core, and the language model. The first
// two are *executable code*. A CDN compromise (or a malicious publish of any
// package in that path) would therefore run arbitrary JavaScript inside our
// origin — with the user's session, their notes, and their tokens in reach.
//
// So we serve the same bytes ourselves, from /ocr/ which
// `npm run build:ocr` stages out of node_modules. Nothing executable is fetched
// from a third party, and the CSP no longer has to allow any CDN in
// script-src or worker-src.
//
// The language models stay in public/ too: they are data, not code, but
// self-hosting them means the OCR feature keeps working offline and does not
// leak *when* a user ran OCR to a third party.
// ============================================================

/** Absolute URL for a path under public/ocr, safe under any base path. */
export function ocrAsset(path: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : '/';
  return new URL(`ocr/${path}`, base).toString();
}

/**
 * Options passed straight into tesseract's `createWorker`. All three paths are
 * mandatory in spirit: leaving any of them unset silently falls back to the
 * jsdelivr CDN.
 */
export interface OcrWorkerOptions {
  workerPath: string;
  corePath: string;
  langPath: string;
}

export function ocrWorkerOptions(): OcrWorkerOptions {
  return {
    workerPath: ocrAsset('worker.min.js'),
    // Directory, not a file: tesseract feature-detects SIMD support and appends
    // tesseract-core-simd-lstm.wasm.js / tesseract-core-lstm.wasm.js itself.
    corePath: ocrAsset('core'),
    langPath: ocrAsset('lang'),
  };
}
