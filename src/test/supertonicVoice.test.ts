// ============================================================
// The Hindi voice — routing, chunking, and the WAV it produces.
//
// The model itself cannot run here (four ONNX graphs, ~400 MB, no WebAssembly
// host in this environment). What is testable, and what actually breaks, is
// everything around it: deciding which scenes are Hindi, slicing text the way
// the model expects, and turning float PCM into a file the browser will play.
//
// The routing rule is the part worth guarding hardest. It is one regex
// standing between "Hindi chapter read properly" and "Hindi chapter read in an
// American accent", and it is the kind of thing that gets quietly loosened.
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  isHindiText,
  escapeForSupertonic,
  chunkForSupertonic,
  pcmToWav,
  SUPERTONIC_LANGS,
  SUPERTONIC_VOICES,
  SUPERTONIC_BASE,
} from '@/lib/study/supertonic';

describe('which scenes are Hindi', () => {
  it('routes Devanagari to the Hindi voice', () => {
    expect(isHindiText('कोशिका विभाजन दो चरणों में होता है।')).toBe(true);
  });

  it('routes a Hindi sentence that carries English terms to Hindi', () => {
    // This is the normal shape of a study sheet, not an edge case: the
    // technical term stays in English, the sentence around it does not.
    expect(isHindiText('Cell division को माइटोसिस और मियोसिस में बांटा जाता है।')).toBe(true);
  });

  it('keeps Latin-only Hinglish on the English model', () => {
    // "Hinglish" written in Latin script is English to the model, and Kokoro
    // reads it better than Supertonic reads English. Routing it away would
    // mean downloading 400 MB to get a worse accent.
    expect(isHindiText('Cell division ko mitosis aur meiosis mein baanta jaata hai.')).toBe(false);
  });

  it('leaves pure English alone', () => {
    expect(isHindiText('Mitosis produces two identical daughter cells.')).toBe(false);
  });

  it('survives text with no letters at all', () => {
    expect(isHindiText('123 + 456 = 579')).toBe(false);
    expect(isHindiText('')).toBe(false);
  });

  it('catches a single Devanagari character in an otherwise English scene', () => {
    // One character is enough — an English scene has no reason to contain one,
    // and a mis-routed scene is a wrong-sounding video, not a crash.
    expect(isHindiText('The Hindi word for cell is कोशिका.')).toBe(true);
  });
});

describe('text handed to the model', () => {
  it('neutralises angle brackets before the language tag is wrapped', () => {
    // The model builds `<hi>…</hi>`. A literal `<` in the source would let the
    // text close its own tag and be read as markup.
    const out = escapeForSupertonic('if a < b then </hi> the loop ends');
    expect(out).not.toContain('<');
    expect(out).not.toContain('>');
  });

  it('leaves ordinary punctuation intact', () => {
    expect(escapeForSupertonic('Cost is $5 (approx.).')).toBe('Cost is $5 (approx.).');
  });
});

describe('chunking', () => {
  it('returns short text as one piece', () => {
    expect(chunkForSupertonic('छोटा वाक्य।', 'hi')).toEqual(['छोटा वाक्य।']);
  });

  it('splits at a Devanagari sentence mark, not mid-word', () => {
    const long = 'यह पहला वाक्य है। '.repeat(30).trim();
    const parts = chunkForSupertonic(long, 'hi');
    expect(parts.length).toBeGreaterThan(1);
    // Every piece must end on the sentence mark the text uses.
    for (const p of parts.slice(0, -1)) expect(p.endsWith('।')).toBe(true);
  });

  it('splits Latin text at a sentence end', () => {
    const long = 'This is one sentence. '.repeat(40).trim();
    const parts = chunkForSupertonic(long, 'en');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts.slice(0, -1)) expect(p.endsWith('.')).toBe(true);
  });

  it('never exceeds the model limit for the language', () => {
    const long = 'word '.repeat(400);
    for (const p of chunkForSupertonic(long, 'en')) expect(p.length).toBeLessThanOrEqual(300);
    const korean = '가나다라마바사 '.repeat(80);
    for (const p of chunkForSupertonic(korean, 'ko')) expect(p.length).toBeLessThanOrEqual(120);
  });

  it('does not drop text on the floor', () => {
    const text = 'पहला। दूसरा। तीसरा।';
    const rejoined = chunkForSupertonic(text, 'hi').join(' ').replace(/\s+/g, ' ').trim();
    expect(rejoined).toBe(text);
  });

  it('drops nothing when a hard cut falls mid-word', () => {
    // No sentence marks and no commas: the splitter has to fall back to the
    // last space rather than slicing through a word.
    const text = 'a'.repeat(700);
    const parts = chunkForSupertonic(text, 'en');
    expect(parts.join('')).toBe(text);
  });

  it('returns nothing for whitespace', () => {
    expect(chunkForSupertonic('   \n\t ', 'hi')).toEqual([]);
  });
});

describe('float PCM becomes a playable WAV', () => {
  /** jsdom's Blob has no arrayBuffer(); FileReader is the portable read. */
  const blobBytes = (blob: Blob): Promise<ArrayBuffer> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });

  const readWav = async (blob: Blob) => {
    const buf = await blobBytes(blob);
    const v = new DataView(buf);
    const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    return {
      riff: tag(0),
      wave: tag(8),
      fmt: tag(12),
      data: tag(36),
      audioFormat: v.getUint16(20, true),
      channels: v.getUint16(22, true),
      sampleRate: v.getUint32(24, true),
      bitsPerSample: v.getUint16(34, true),
      byteRate: v.getUint32(28, true),
      dataSize: v.getUint32(40, true),
      totalBytes: buf.byteLength,
      buf,
    };
  };

  // The rate is whatever tts.json declares (ae.sample_rate = 44100 for
  // Supertonic 3), read at runtime rather than hardcoded. The writer itself is
  // rate-agnostic, so this pins the header maths at a rate the model uses.
  it('writes a well-formed mono 16-bit header at the model rate', async () => {
    const wav = await readWav(pcmToWav([0, 0.5, -0.5], 44100));
    expect(wav.riff).toBe('RIFF');
    expect(wav.wave).toBe('WAVE');
    expect(wav.fmt).toBe('fmt ');
    expect(wav.data).toBe('data');
    expect(wav.audioFormat).toBe(1); // PCM, not float
    expect(wav.channels).toBe(1);
    expect(wav.sampleRate).toBe(44100);
    expect(wav.bitsPerSample).toBe(16);
    // The byte rate has to agree with the other fields or players desync.
    expect(wav.byteRate).toBe(44100 * 1 * 2);
  });

  it('sizes the file from the sample count, not a guess', async () => {
    const n = 1000;
    const wav = await readWav(pcmToWav(new Array(n).fill(0), 44100));
    expect(wav.dataSize).toBe(n * 2);
    expect(wav.totalBytes).toBe(44 + n * 2);
  });

  it('clamps instead of wrapping when the vocoder overshoots', async () => {
    // A diffusion vocoder can emit values outside [-1, 1]. Scaled blindly into
    // Int16 they wrap to the opposite rail — an audible click on every peak.
    const wav = await readWav(pcmToWav([2.5, -2.5, 0], 44100));
    const v = new DataView(wav.buf);
    expect(v.getInt16(44, true)).toBe(32767);
    expect(v.getInt16(46, true)).toBe(-32768);
    expect(v.getInt16(48, true)).toBe(0);
  });

  it('handles an empty utterance without crashing', async () => {
    const wav = await readWav(pcmToWav([], 44100));
    expect(wav.dataSize).toBe(0);
    expect(wav.totalBytes).toBe(44);
  });
});

describe('the catalogue', () => {
  it('offers Hindi, which is the whole reason the model is shipped', () => {
    expect(SUPERTONIC_LANGS).toContain('hi');
  });

  it('has unique voice ids', () => {
    const ids = SUPERTONIC_VOICES.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('offers both genders, so the picker is a choice', () => {
    expect(SUPERTONIC_VOICES.some((v) => v.gender === 'female')).toBe(true);
    expect(SUPERTONIC_VOICES.some((v) => v.gender === 'male')).toBe(true);
  });

  it('addresses the weights by repository, not by a local path', () => {
    // The graphs are fetched from the HF CDN at runtime; nothing is bundled.
    // A relative path here would 404 on every route except the site root.
    expect(SUPERTONIC_BASE.startsWith('https://huggingface.co/')).toBe(true);
    expect(SUPERTONIC_BASE).toContain('supertonic-3');
  });
});

describe('the wasm the runtime asks for by name is in the build', () => {
  // Rollup emits the variant its import graph reaches, under a content hash.
  // The runtime also asks for a canonical, unhashed name at certain points
  // (Kokoro can select the wasm-only backend from device capability). A name
  // the build never emits is a 404 that only appears for readers whose device
  // takes that branch, so it has to be asserted rather than assumed.
  it('copies every onnxruntime wasm variant, not just the one Rollup reaches', async () => {
    const fs = await import('node:fs/promises');
    const dist = await fs.readdir('dist/assets').catch(() => [] as string[]);
    if (dist.length === 0) return; // no build yet; the plugin is exercised by `npm run build`
    const wasm = dist.filter((f) => f.endsWith('.wasm') && f.includes('ort-wasm'));
    expect(wasm.length).toBeGreaterThan(0);
    // The non-JSEP build is the one Supertonic needs. Its absence is the bug.
    expect(wasm).toContain('ort-wasm-simd-threaded.wasm');
  });

  it('is registered as a build plugin so the copy happens every time', async () => {
    const fs = await import('node:fs/promises');
    const config = await fs.readFile('vite.config.ts', 'utf8');
    expect(config).toContain('onnxRuntimeWasmPlugin');
    expect(config).toMatch(/plugins:\s*\[[\s\S]{0,400}onnxRuntimeWasmPlugin\(\)/);
  });
});

describe('the runtime Supertonic imports is a first-class dependency', () => {
  // onnxruntime-web arrives transitively today (kokoro → transformers → ort).
  // Relying on that would be a latent outage: a dedupe change, a transformer
  // version bump, or a hosting install that hoists differently and the Hindi
  // voice stops resolving an import that nothing in package.json promises.
  it('is declared in dependencies', async () => {
    const fs = await import('node:fs/promises');
    const pkg = JSON.parse(await fs.readFile('package.json', 'utf8'));
    expect(pkg.dependencies['onnxruntime-web']).toBeTruthy();
  });

  it('is pinned to the version kokoro already resolves, so there is one copy', async () => {
    const fs = await import('node:fs/promises');
    const pkg = JSON.parse(await fs.readFile('package.json', 'utf8'));
    const installed = JSON.parse(
      await fs.readFile('node_modules/onnxruntime-web/package.json', 'utf8'),
    );
    expect(pkg.dependencies['onnxruntime-web']).toBe(installed.version);
  });
});

describe('the runtime is allowed to resolve its own wasm', () => {
  // The bundle rewrites `new URL('ort-wasm-...jsep.wasm', import.meta.url)` at
  // build time to the hashed file it emits. Setting wasmPaths skips that
  // inline path and makes the library fetch an external .mjs glue file by a
  // fixed name that the build never emits — a 404 on first use. This test
  // exists because a well-meant "pin the wasm path" change is exactly how it
  // gets reintroduced.
  it('does not override wasmPaths', async () => {
    const fs = await import('node:fs/promises');
    const src = await fs.readFile('src/lib/study/supertonic.ts', 'utf8');
    // Only the assignments count; prose explaining why it is not set is fine.
    expect(src).not.toMatch(/wasmPaths\s*[:=]/);
  });

  it('still pins one thread and disables the proxy worker', async () => {
    const fs = await import('node:fs/promises');
    const src = await fs.readFile('src/lib/study/supertonic.ts', 'utf8');
    expect(src).toMatch(/numThreads:\s*1/);
    expect(src).toMatch(/proxy:\s*false/);
  });
});
