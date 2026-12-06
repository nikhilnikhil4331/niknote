#!/usr/bin/env node
/**
 * Stage the OCR runtime (worker glue, wasm core, traineddata) into public/ocr
 * so the browser loads it from our own origin.
 *
 * Why this exists: tesseract.js defaults to pulling its worker script, wasm
 * core and language models from cdn.jsdelivr.net. That is remote code execution
 * by design — whoever controls the CDN (or a single transitive npm publish)
 * runs arbitrary JavaScript in the origin that holds the user's Supabase
 * session. Serving the same bytes from `self` removes the third party from the
 * trust boundary entirely.
 *
 * The assets are generated, not committed: 24 MB of binaries do not belong in
 * git, and every one of them is reproducible from the two npm packages pinned
 * in devDependencies.
 */
import { createRequire } from 'node:module';
import { mkdir, copyFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const root = join(dirname(new URL(import.meta.url).pathname), '..');

const plan = [
  // worker glue — executed inside the OCR web worker
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  // wasm core: ship all three builds, the worker picks by CPU feature detect
  ...['lstm', 'simd-lstm', 'relaxedsimd-lstm'].flatMap((variant) => [
    [`tesseract.js-core/tesseract-core-${variant}.wasm.js`, `core/tesseract-core-${variant}.wasm.js`],
    [`tesseract.js-core/tesseract-core-${variant}.wasm`, `core/tesseract-core-${variant}.wasm`],
  ]),
  // language models (best_int = the accuracy build the CDN default serves)
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
  ['@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz', 'lang/hin.traineddata.gz'],
];

let copied = 0;
for (const [from, to] of plan) {
  const source = require.resolve(from);
  const target = join(root, 'public/ocr', to);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
  copied += 1;
}

const total = (await Promise.all(plan.map(([, to]) => stat(join(root, 'public/ocr', to))))).reduce(
  (bytes, s) => bytes + s.size,
  0,
);
console.log(`ocr assets: ${copied} files, ${(total / 1e6).toFixed(1)} MB → public/ocr`);
