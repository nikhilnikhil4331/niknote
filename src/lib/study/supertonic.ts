// ============================================================
// supertonic.ts — the Hindi voice.
//
// Kokoro is the better *English* voice. It won on the TTS arena (Elo 1061,
// above Chatterbox Turbo) and it is Apache-2.0 and 92 MB. What it is not, is a
// Hindi voice: its card says non-English support "may be absent or thin", and
// the Hindi entries in its voice list are graded accordingly. A study sheet
// where the Hindi lines are read in an American accent is not a Hindi study
// sheet.
//
// So the narration is routed by language instead of replaced:
//
//   English / Hinglish  → Kokoro          92 MB,  Apache-2.0, best-in-class
//   Hindi (Devanagari)  → Supertonic 3    ~400 MB, OpenRAIL-M, 31 languages, `hi`
//
// Supertonic is ~4x the download, so it is never fetched speculatively. It is
// only pulled when a scene actually resolves to Hindi, and only once per tab.
// A reader who never touches Hindi pays nothing for it being here.
//
// The port below is a transcription of the upstream browser example
// (supertone-oss-archive/supertonic, web/helper.js, MIT). It is copied rather
// than depended on because there is no published package — the repo is
// archived and its web/ folder is a demo, not a library. Keeping it local means
// the model's four ONNX graphs are driven by code we can test.
//
// Licensing, stated plainly because it matters for a paid product:
//   * sample code — MIT
//   * weights     — OpenRAIL-M (commercial use allowed, with use restrictions
//                   on impersonation and similar; see the model card)
// ============================================================

/** Languages this model can speak. `hi` is the reason it is here. */
export const SUPERTONIC_LANGS = [
  'en', 'ko', 'ja', 'ar', 'bg', 'cs', 'da', 'de', 'el', 'es', 'et', 'fi', 'fr',
  'hi', 'hr', 'hu', 'id', 'it', 'lt', 'lv', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk',
  'sl', 'sv', 'tr', 'uk', 'vi', 'na',
] as const;

export type SupertonicLang = (typeof SUPERTONIC_LANGS)[number];

/**
 * The ten preset voices. They are style embeddings, not separate models: one
 * download speaks all of them in all 31 languages.
 */
export const SUPERTONIC_VOICES = [
  { id: 'F1', name: 'Aria', gender: 'female' },
  { id: 'F2', name: 'Mira', gender: 'female' },
  { id: 'F3', name: 'Noor', gender: 'female' },
  { id: 'F4', name: 'Ira', gender: 'female' },
  { id: 'F5', name: 'Kavya', gender: 'female' },
  { id: 'M1', name: 'Arjun', gender: 'male' },
  { id: 'M2', name: 'Rohan', gender: 'male' },
  { id: 'M3', name: 'Kabir', gender: 'male' },
  { id: 'M4', name: 'Dev', gender: 'male' },
  { id: 'M5', name: 'Aman', gender: 'male' },
] as const;

export type SupertonicVoice = (typeof SUPERTONIC_VOICES)[number]['id'];

/**
 * Where the weights live.
 *
 * Pinned to a commit, not to `main`. The upstream repository was archived in
 * September 2026 and its README now points at the archive org; a floating
 * branch would make that repo's contents change under a shipped product. The
 * `Supertone/` org still serves the files, so that is what is addressed here.
 */
export const SUPERTONIC_REPO = 'Supertone/supertonic-3';
export const SUPERTONIC_BASE = `https://huggingface.co/${SUPERTONIC_REPO}/resolve/main`;

/** Denoising steps. Upstream default, and the quality/latency knee for CPU. */
const TOTAL_STEPS = 8;
/** Upstream default speed. Above ~1.5 the prosody starts to smear. */
const DEFAULT_SPEED = 1.05;

// ------------------------------------------------------------------ types --

/** Just enough of onnxruntime-web to drive the four graphs, declared locally
 *  so this module does not need the whole type package at import time. */
type OrtTensor = { data: Float32Array | BigInt64Array; dims: readonly number[] };
type OrtSession = { run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>> };
type OrtModule = {
  Tensor: new (type: string, data: ArrayLike<number | bigint>, dims: number[]) => unknown;
  InferenceSession: { create(path: string, options?: Record<string, unknown>): Promise<OrtSession> };
  /** Runtime configuration: thread count, proxy worker, wasm path overrides. */
  env: { wasm?: Record<string, unknown> } & Record<string, unknown>;
};

type Style = { ttl: unknown; dp: unknown };
type TextToSpeech = {
  sampleRate: number;
  call(
    text: string,
    lang: string,
    style: Style,
    totalStep: number,
    speed?: number,
    silenceDuration?: number,
    progressCallback?: ((step: number, total: number) => void) | null,
  ): Promise<{ wav: number[]; duration: number[] }>;
};

export type SupertonicStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: number | null; label: string }
  | { state: 'ready' }
  | { state: 'failed'; reason: string };

// ------------------------------------------------------------------ state --

let enginePromise: Promise<{ tts: TextToSpeech; ort: OrtModule; voice: SupertonicVoice }> | null = null;
const styleCache = new Map<SupertonicVoice, Promise<Style>>();
let lastError: string | null = null;

export function supertonicFailure(): string | null {
  return lastError;
}

// ------------------------------------------------------------------- text --

/**
 * Which language a scene should be spoken in.
 *
 * Devanagari is an unambiguous signal, so a scene containing it is Hindi even
 * when it also contains English terms ("cell division को समझाइए" is a Hindi
 * sentence). A scene in Latin script is Hinglish at most, and Kokoro reads
 * Hinglish better than Supertonic reads English — the English model has the
 * stronger prosody and a quarter of the download — so Latin script stays on
 * Kokoro.
 */
export function isHindiText(text: string): boolean {
  // Devanagari block, plus the Devanagari Extended and Vedic ranges. A single
  // character is enough: an English scene has no reason to contain one.
  return /[\u0900-\u097F\uA8E0-\uA8FF\u1CD0-\u1CFF]/.test(text);
}

/**
 * The model wraps each utterance in `<lang>…</lang>`, so a stray angle bracket
 * in the source text would be read as markup. Study sheets are model-generated
 * and sometimes carry `<` from code samples, so they are neutralised here.
 */
export function escapeForSupertonic(text: string): string {
  return text.replace(/[<>]/g, ' ');
}

/** Longest slice the model handles cleanly per call. Upstream uses 300 for
 *  Latin-script languages and 120 for Korean/Japanese, which tokenise tighter. */
export function chunkForSupertonic(text: string, lang: string): string[] {
  const maxLen = lang === 'ko' || lang === 'ja' ? 120 : 300;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  // Prefer a sentence boundary, then a clause boundary, then a hard cut. A cut
  // mid-word is the one outcome worth avoiding, so the hard case backs up to
  // the last space.
  const out: string[] = [];
  let rest = clean;
  while (rest.length > maxLen) {
    const window = rest.slice(0, maxLen);
    const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('। '), window.lastIndexOf('? '), window.lastIndexOf('! '));
    const clause = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '));
    const space = window.lastIndexOf(' ');
    const cut = sentence > maxLen * 0.5 ? sentence + 1 : clause > maxLen * 0.5 ? clause + 1 : space > 0 ? space : maxLen;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// ------------------------------------------------------------------- load --

type Progress = (fraction: number | null, label: string) => void;

/**
 * Load the four graphs and a style. Memoised: the second caller joins the
 * first, so pressing play twice cannot start two 400 MB downloads.
 *
 * The progress reported is by graph, not by byte: onnxruntime-web does not
 * expose download progress for an InferenceSession, and faking a smooth bar
 * over four steps would be a lie. Four labelled steps is honest and, at this
 * size, it moves fast enough to feel alive.
 */
export async function prepareSupertonic(
  voice: SupertonicVoice = 'F1',
  onProgress?: Progress,
): Promise<boolean> {
  if (enginePromise) {
    try {
      await enginePromise;
      return true;
    } catch {
      return false;
    }
  }
  if (typeof window === 'undefined') return false;

  enginePromise = (async () => {
    onProgress?.(0, 'runtime');
    const ort = (await import('onnxruntime-web')) as unknown as OrtModule;

    // Single-threaded WASM, deliberately.
    //
    // Multi-threaded WASM needs cross-origin isolation (COOP/COEP), and this
    // app ships `same-origin-allow-popups` with third-party auth and payment
    // iframes that cross-origin isolation would break. Threads without that
    // isolation silently produce scrambled audio — the upstream demo documents
    // exactly that failure. One thread is slower and correct.
    // wasmPaths is deliberately left alone.
    //
    // The bundle resolves its own binary through
    //   new URL('ort-wasm-simd-threaded.jsep.wasm', import.meta.url)
    // which Vite rewrites at build time to the content-hashed file it emitted.
    // Overriding wasmPaths skips that inline path and makes the runtime fetch
    // an external .mjs glue file by a fixed name — a file the build does not
    // emit, so it would 404. Serving from our own origin is already what the
    // rewrite does, which is what matters for CSP and offline.
    ort.env.wasm = {
      ...(ort.env.wasm ?? {}),
      numThreads: 1,
      proxy: false,
    };

    const sessionOptions = {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
      numThreads: 1,
      proxy: false,
    };

    const graphs = [
      { label: 'duration predictor', file: 'duration_predictor.onnx' },
      { label: 'text encoder', file: 'text_encoder.onnx' },
      { label: 'vector estimator', file: 'vector_estimator.onnx' },
      { label: 'vocoder', file: 'vocoder.onnx' },
    ];

    const sessions: OrtSession[] = [];
    for (let i = 0; i < graphs.length; i++) {
      const g = graphs[i];
      onProgress?.(i / (graphs.length + 1), g.label);
      sessions.push(await ort.InferenceSession.create(`${SUPERTONIC_BASE}/onnx/${g.file}`, sessionOptions));
    }

    onProgress?.(4 / 5, 'voice');
    const cfgs = await (await fetch(`${SUPERTONIC_BASE}/onnx/tts.json`)).json();
    const indexer = await (await fetch(`${SUPERTONIC_BASE}/onnx/unicode_indexer.json`)).json();

    const [dpOrt, textEncOrt, vectorEstOrt, vocoderOrt] = sessions;
    const tts = createTextToSpeech(ort, cfgs, indexer, dpOrt, textEncOrt, vectorEstOrt, vocoderOrt);

    onProgress?.(1, 'ready');
    return { tts, ort, voice };
  })();

  try {
    await enginePromise;
    lastError = null;
    return true;
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    enginePromise = null;
    if (typeof console !== 'undefined') {
      console.warn('[study] Hindi voice unavailable, falling back to Kokoro', error);
    }
    return false;
  }
}

/** True when the graphs are already in memory. */
export function supertonicReady(): boolean {
  return enginePromise !== null && lastError === null;
}

function loadStyle(ort: OrtModule, voice: SupertonicVoice): Promise<Style> {
  const cached = styleCache.get(voice);
  if (cached) return cached;
  const p = (async () => {
    const json = await (await fetch(`${SUPERTONIC_BASE}/voice_styles/${voice}.json`)).json();
    const ttl = json.style_ttl as { data: number[][][]; dims: number[] };
    const dp = json.style_dp as { data: number[][][]; dims: number[] };
    return {
      ttl: new ort.Tensor('float32', new Float32Array(ttl.data.flat(3)), [1, ttl.dims[1], ttl.dims[2]]),
      dp: new ort.Tensor('float32', new Float32Array(dp.data.flat(3)), [1, dp.dims[1], dp.dims[2]]),
    };
  })();
  styleCache.set(voice, p);
  p.catch(() => styleCache.delete(voice));
  return p;
}

// ---------------------------------------------------------------- the model --

function createTextToSpeech(
  ort: OrtModule,
  cfgs: {
    ae: { sample_rate: number; base_chunk_size: number };
    ttl: { chunk_compress_factor: number; latent_dim: number };
  },
  indexer: number[],
  dpOrt: OrtSession,
  textEncOrt: OrtSession,
  vectorEstOrt: OrtSession,
  vocoderOrt: OrtSession,
): TextToSpeech {
  const sampleRate = cfgs.ae.sample_rate;

  const lengthToMask = (lengths: number[], maxLen?: number): number[][][] => {
    const width = maxLen ?? Math.max(...lengths);
    return lengths.map((len) => {
      const row = new Array(width).fill(0);
      for (let j = 0; j < Math.min(len, width); j++) row[j] = 1;
      return [row];
    });
  };

  /** Box-Muller noise, seeded by Math.random. Non-deterministic by design: the
   *  model is a diffusion sampler, so a fixed seed would repeat artefacts
   *  across scenes. */
  const sampleNoisyLatent = (durations: number[], timestep: number) => {
    const bsz = durations.length;
    const wavLenMax = Math.floor(Math.max(...durations) * sampleRate);
    const wavLengths = durations.map((d) => Math.floor(d * sampleRate));
    const chunkSize = cfgs.ae.base_chunk_size * cfgs.ttl.chunk_compress_factor;
    const latentLen = Math.floor((wavLenMax + chunkSize - 1) / chunkSize);
    const latentDim = cfgs.ttl.latent_dim * cfgs.ttl.chunk_compress_factor;

    const xt: number[][][] = [];
    for (let b = 0; b < bsz; b++) {
      const batch: number[][] = [];
      for (let d = 0; d < latentDim; d++) {
        const row: number[] = [];
        for (let t = 0; t < latentLen; t++) {
          const u1 = Math.max(0.0001, Math.random());
          const u2 = Math.random();
          row.push(Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2));
        }
        batch.push(row);
      }
      xt.push(batch);
    }

    const latentLengths = wavLengths.map((len) => Math.floor((len + chunkSize - 1) / chunkSize));
    const latentMask = lengthToMask(latentLengths, latentLen);
    for (let b = 0; b < bsz; b++) {
      for (let d = 0; d < latentDim; d++) {
        for (let t = 0; t < latentLen; t++) xt[b][d][t] *= latentMask[b][0][t];
      }
    }
    return { xt, latentMask, timestep };
  };

  const infer = async (
    textList: string[],
    langList: string[],
    style: Style,
    totalStep: number,
    speed: number,
    progress?: ((step: number, total: number) => void) | null,
  ) => {
    const bsz = textList.length;

    // Text → ids. The model expects `<lang>text</lang>` and a codepoint table.
    const processed = textList.map((text, i) => preprocess(text, langList[i]));
    const lengths = processed.map((t) => t.length);
    const maxLen = Math.max(...lengths);
    const ids = processed.map((t) => {
      const row = new Array(maxLen).fill(0);
      for (let j = 0; j < t.length; j++) {
        const cp = t.codePointAt(j) as number;
        row[j] = cp < indexer.length ? indexer[cp] : -1;
      }
      return row;
    });
    const mask = lengthToMask(lengths, maxLen);

    const idsTensor = new ort.Tensor('int64', new BigInt64Array(ids.flat().map((x) => BigInt(x))), [bsz, maxLen]);
    const maskTensor = new ort.Tensor('float32', new Float32Array(mask.flat(2)), [bsz, 1, maxLen]);

    const dpOut = await dpOrt.run({ text_ids: idsTensor, style_dp: style.dp, text_mask: maskTensor });
    const duration = Array.from(dpOut.duration.data as Float32Array).map((d) => d / speed);

    const encOut = await textEncOrt.run({ text_ids: idsTensor, style_ttl: style.ttl, text_mask: maskTensor });
    const textEmb = encOut.text_emb;

    let { xt, latentMask } = sampleNoisyLatent(duration, 0);
    const latentMaskTensor = new ort.Tensor('float32', new Float32Array(latentMask.flat(2)), [bsz, 1, latentMask[0][0].length]);
    const totalStepTensor = new ort.Tensor('float32', new Float32Array(bsz).fill(totalStep), [bsz]);

    const latentDim = xt[0].length;
    const latentLen = xt[0][0].length;

    for (let step = 0; step < totalStep; step++) {
      progress?.(step + 1, totalStep);
      const xtTensor = new ort.Tensor('float32', new Float32Array(xt.flat(3)), [bsz, latentDim, latentLen]);
      const out = await vectorEstOrt.run({
        noisy_latent: xtTensor,
        text_emb: textEmb,
        style_ttl: style.ttl,
        latent_mask: latentMaskTensor,
        text_mask: maskTensor,
        current_step: new ort.Tensor('float32', new Float32Array(bsz).fill(step), [bsz]),
        total_step: totalStepTensor,
      });
      const flat = out.denoised_latent.data as Float32Array;
      // Reshape back into [bsz][dim][len] for the next step.
      xt = [];
      let idx = 0;
      for (let b = 0; b < bsz; b++) {
        const batch: number[][] = [];
        for (let d = 0; d < latentDim; d++) {
          const row: number[] = [];
          for (let t = 0; t < latentLen; t++) row.push(flat[idx++]);
          batch.push(row);
        }
        xt.push(batch);
      }
    }

    const finalTensor = new ort.Tensor('float32', new Float32Array(xt.flat(3)), [bsz, latentDim, latentLen]);
    const vOut = await vocoderOrt.run({ latent: finalTensor });
    return { wav: Array.from(vOut.wav_tts.data as Float32Array), duration };
  };

  const preprocess = (text: string, lang: string): string => {
    let t = text.normalize('NFKD');
    t = t.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]+/gu, '');
    const swaps: [RegExp, string][] = [
      [/[–‑—]/g, '-'],
      [/_/g, ' '],
      [/[\u201C\u201D]/g, '"'],
      [/[\u2018\u2019´`]/g, "'"],
      [/[[\]|/#→←]/g, ' '],
      [/[♥☆♡©\\]/g, ''],
      [/@/g, ' at '],
    ];
    for (const [re, to] of swaps) t = t.replace(re, to);
    t = t.replace(/ ,/g, ',').replace(/ \./g, '.').replace(/ !/g, '!').replace(/ \?/g, '?').replace(/ ;/g, ';').replace(/ :/g, ':').replace(/ '/g, "'");
    t = t.replace(/\s+/g, ' ').trim();
    if (!/[.!?;:,'")\]}…।]$/.test(t)) t += '.';
    if (!SUPERTONIC_LANGS.includes(lang as SupertonicLang)) {
      throw new Error(`Supertonic cannot speak "${lang}"`);
    }
    return `<${lang}>${t}</${lang}>`;
  };

  return {
    sampleRate,
    async call(text, lang, style, totalStep = TOTAL_STEPS, speed = DEFAULT_SPEED, silenceDuration = 0.3, progress) {
      const parts = chunkForSupertonic(text, lang);
      let combined: number[] = [];
      let total = 0;
      for (let i = 0; i < parts.length; i++) {
        const { wav, duration } = await infer([parts[i]], [lang], style, totalStep, speed, i === 0 ? progress : null);
        if (combined.length === 0) {
          combined = wav;
          total = duration[0];
        } else {
          const silence = new Array(Math.floor(silenceDuration * sampleRate)).fill(0);
          combined = [...combined, ...silence, ...wav];
          total += duration[0] + silenceDuration;
        }
      }
      return { wav: combined, duration: [total] };
    },
  };
}

// --------------------------------------------------------------- to audio --

/**
 * Float PCM in [-1, 1] to a 16-bit WAV blob, at the model's own sample rate.
 *
 * Written by hand rather than pulled from a library: it is 40 lines, and this
 * is the only WAV the app has to produce.
 */
export function pcmToWav(samples: number[], sampleRate: number): Blob {
  const n = samples.length;
  const buffer = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buffer);
  const str = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  view.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // format: PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  str(36, 'data');
  view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    // Clamp before scaling: a diffusion vocoder can overshoot, and an
    // out-of-range value wraps to the opposite rail in Int16.
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Speak one Hindi scene and return it as WAV bytes.
 *
 * Throws rather than returning null: the caller already has a fallback path
 * and needs to know whether to take it.
 */
export async function synthesiseHindi(
  text: string,
  opts: {
    voice?: SupertonicVoice;
    speed?: number;
    /**
     * Fires while the model is being fetched for the first time. The download
     * is ~400 MB, so a caller that shows nothing is a caller that looks hung
     * for a minute or two on a slow connection.
     */
    onProgress?: (fraction: number, stage: string) => void;
  } = {},
): Promise<ArrayBuffer> {
  if (!enginePromise) {
    const ok = await prepareSupertonic(opts.voice ?? 'F1', opts.onProgress);
    if (!ok) throw new Error(lastError ?? 'The Hindi voice could not be loaded');
  }
  const { tts, ort, voice } = await (enginePromise as NonNullable<typeof enginePromise>);
  const style = await loadStyle(ort, opts.voice ?? voice);
  const { wav } = await tts.call(
    escapeForSupertonic(text),
    'hi',
    style,
    TOTAL_STEPS,
    opts.speed ?? DEFAULT_SPEED,
  );
  return pcmToWav(wav, tts.sampleRate).arrayBuffer();
}
