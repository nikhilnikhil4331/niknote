// ============================================================
// Study Studio — the voice that sounds like a person.
//
// The browser's own speechSynthesis is a lottery. On Edge it hands you a
// neural voice; on a stock Chrome on Windows it hands you whatever SAPI5
// voice was installed in 2012, which is why the narration read like a
// railway announcement.
//
// So the good path is local neural TTS: Kokoro-82M, Apache-2.0, running in the
// page through WebAssembly. It is a real model — the same one that scores
// above most cloud APIs on the TTS arena — and it needs no API key, no server
// round trip, and no per-word cost. Weights come from the Hugging Face CDN on
// first use (~90 MB quantised) and then live in the browser cache.
//
// Everything here is a *tier*, not a replacement:
//
//   1. Kokoro, if the browser can run it and the reader has said yes once.
//   2. The best installed browser voice, otherwise.
//   3. Silence and a visible "no voice" state, if neither exists.
//
// The important property is that tier 1 costs a download, so it must never
// start on page load. `prepareNeuralVoice()` is called from a button, and the
// model handle is memoised for the life of the tab.
// ============================================================

import { createNarrator, speakable, type NarrationCallbacks } from './narrate';
import { isHindiText, synthesiseHindi } from './supertonic';

/**
 * The surface the player talks to. Both engines implement it, which is the
 * whole reason the page does not branch on which one is speaking.
 *
 * `setVoice` takes a string in both cases: a Kokoro id for the neural engine,
 * a `voiceURI` for the device engine. The page never has to know which.
 */
export interface StudyNarrator {
  speak(sceneIndex: number, text: string): void | Promise<void>;
  pause(): void;
  resume(): void;
  cancel(): void;
  state(): 'idle' | 'speaking' | 'paused' | 'unsupported';
  refresh(): void;
  available(): boolean;
  setVoice(voice: string): void;
  setLang(lang: string): void;
  /**
   * Swap the Supertonic style used for Devanagari scenes without rebuilding
   * the narrator. Kokoro's `setVoice` would be the wrong hook for this: the
   * two ids are different namespaces (`af_heart` vs `F1`).
   */
  setHindiVoice(voice: string): void;
}

/** The knobs the neural narrator reads. Deliberately not narrate's SpeakOptions:
 *  that one carries a SpeechSynthesisVoice, and this one carries a Kokoro id. */
export interface NeuralSpeakOptions {
  /** A `KOKORO_VOICES` id. */
  voice?: string;
  /** 1 is Kokoro's own pace; 0.95 is the study default. */
  rate?: number;
  /** A `SUPERTONIC_VOICES` id, used only for Devanagari scenes. */
  hindiVoice?: string;
  /**
   * Called while the Hindi model streams in for the first time. Without this
   * the first Devanagari scene looks frozen: the download is ~400 MB and the
   * video is paused on a still frame for the whole of it.
   */
  onHindiLoad?: (fraction: number, stage: string) => void;
}

/** Why a call to the neural engine did not produce audio. */
export type NeuralFailure =
  | 'unsupported'
  | 'declined'
  | 'download-failed'
  | 'synthesis-failed';

export interface NeuralStatus {
  /** 'idle' before anything is asked for, 'ready' once a model is in memory. */
  state: 'idle' | 'loading' | 'ready' | 'failed';
  /** 0..1 while the weights download; null when unknown. */
  progress: number | null;
  /** A voice id from `KOKORO_VOICES`, e.g. 'af_heart'. */
  voice: string;
  /** Set when state is 'failed', for the UI to explain itself. */
  failure?: NeuralFailure;
}

/**
 * The voices worth offering.
 *
 * Kokoro ships 54, most of them fine. Twenty-four in a dropdown is not a
 * choice, it is a wall — so this is the short list, picked for two things:
 * a natural reading voice, and the ability to read a Hindi chapter. The
 * grades are the model card's own; they let the picker say "best" honestly
 * instead of hedging.
 */
export const KOKORO_VOICES: {
  id: string;
  name: string;
  lang: string;
  gender: 'female' | 'male';
  grade: 'A' | 'B' | 'C';
  note: string;
}[] = [
  { id: 'af_heart', name: 'Heart', lang: 'en', gender: 'female', grade: 'A', note: 'Warm, unhurried — the default' },
  { id: 'af_bella', name: 'Bella', lang: 'en', gender: 'female', grade: 'A', note: 'Brighter, a little quicker' },
  { id: 'af_nicole', name: 'Nicole', lang: 'en', gender: 'female', grade: 'B', note: 'Soft, close-mic feel' },
  { id: 'am_michael', name: 'Michael', lang: 'en', gender: 'male', grade: 'B', note: 'Steady, lecture-like' },
  { id: 'am_fenrir', name: 'Fenrir', lang: 'en', gender: 'male', grade: 'B', note: 'Deeper, slower' },
  { id: 'bf_emma', name: 'Emma', lang: 'en-GB', gender: 'female', grade: 'B', note: 'British, formal' },
  { id: 'bm_george', name: 'George', lang: 'en-GB', gender: 'male', grade: 'B', note: 'British, dry' },
  { id: 'hf_alpha', name: 'Alpha', lang: 'hi', gender: 'female', grade: 'C', note: 'Hindi — the clearer of the two' },
  { id: 'hm_omega', name: 'Omega', lang: 'hi', gender: 'male', grade: 'C', note: 'Hindi, male' },
];

/** Default voice for a language, falling back to English. */
export function kokoroVoiceFor(lang: string): string {
  const exact = KOKORO_VOICES.find((v) => v.lang === lang);
  if (exact) return exact.id;
  const base = KOKORO_VOICES.find((v) => v.lang.split('-')[0] === lang.split('-')[0]);
  return base?.id ?? 'af_heart';
}

// The model handle is a module singleton: one download per tab, shared by the
// video narrator and the "hear this voice" preview in the picker.
type TTS = {
  stream(text: string, opts: { voice: string; speed: number }): AsyncGenerator<{ audio: { toWav(): ArrayBuffer } }>;
  generate(text: string, opts: { voice: string; speed: number }): Promise<{ toWav(): ArrayBuffer }>;
};

let ttsPromise: Promise<TTS> | null = null;
let lastFailure: NeuralFailure | null = null;

export function neuralFailure(): NeuralFailure | null {
  return lastFailure;
}

/**
 * Load the model. Safe to call twice: the second call joins the first.
 *
 * `dtype: 'q8'` is the quantised build — about 90 MB instead of 330 MB, and
 * at this use case (a study video read at 0.95x) the difference is not
 * audible. `device: 'wasm'` is chosen deliberately over 'webgpu': the WebGPU
 * path is faster but cold-starts badly on mobile, and a study video is not
 * latency-critical once it is running.
 */
export async function prepareNeuralVoice(
  onProgress?: (fraction: number | null) => void,
): Promise<boolean> {
  if (ttsPromise) {
    try {
      await ttsPromise;
      return true;
    } catch {
      return false;
    }
  }
  if (typeof window === 'undefined') return false;

  ttsPromise = (async () => {
    // Dynamic import: the whole ONNX runtime is ~2 MB of JS and must not be in
    // the entry bundle. This is the difference between /home loading in 400 ms
    // and in 2 s.
    const { KokoroTTS } = await import('kokoro-js');
    const model = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p: { status?: string; progress?: number }) => {
        if (p?.status === 'progress' && typeof p.progress === 'number') {
          // Hugging Face reports 0..100.
          onProgress?.(Math.max(0, Math.min(1, p.progress / 100)));
        } else if (p?.status === 'done') {
          onProgress?.(1);
        }
      },
    });
    return model as unknown as TTS;
  })();

  try {
    await ttsPromise;
    lastFailure = null;
    return true;
  } catch (error) {
    lastFailure = 'download-failed';
    ttsPromise = null;
    // A failed download is worth reporting in the console once; the UI says the
    // rest in words.
    if (typeof console !== 'undefined') {
      console.warn('[study] neural voice unavailable, falling back to the device voice', error);
    }
    return false;
  }
}

/** True when a model is already in memory, so playback can start instantly. */
export function neuralReady(): boolean {
  return ttsPromise !== null && lastFailure === null;
}

// ------------------------------------------------------------------ playback --

/**
 * A narrator with the same surface as the browser one, so the video player
 * does not need to know which engine it is talking to.
 *
 * The design constraint that shaped this: Kokoro synthesises about a second of
 * audio per second of wall-clock on a laptop, and slower on a phone. Waiting
 * for the whole scene before starting would put a 6-second silence between
 * scenes. So the scene is synthesised sentence by sentence and queued into a
 * single AudioContext, which lets the first sentence play while the third is
 * still being generated.
 */
export function createNeuralNarrator(cb: NarrationCallbacks = {}, options: NeuralSpeakOptions = {}): StudyNarrator {
  const supported = typeof window !== 'undefined' && typeof AudioContext !== 'undefined';
  let ctx: AudioContext | null = null;
  let state: 'idle' | 'speaking' | 'paused' | 'unsupported' = supported ? 'idle' : 'unsupported';
  let sources: AudioBufferSourceNode[] = [];
  let timers: number[] = [];
  /** Bumped on every cancel so an in-flight synthesis stops queueing. */
  let generation = 0;
  let speaking = false;

  const setState = (s: typeof state) => {
    if (state === s) return;
    state = s;
    cb.onState?.(s as never);
  };

  const audio = () => {
    if (!ctx) ctx = new AudioContext();
    return ctx;
  };

  const stopAll = () => {
    generation++;
    for (const t of timers) window.clearTimeout(t);
    timers = [];
    for (const s of sources) {
      try {
        s.stop();
      } catch {
        // Already ended; stopping twice throws and means nothing.
      }
    }
    sources = [];
    speaking = false;
  };

  /** Turn one WAV blob into a buffer on the shared clock. */
  const decode = async (wav: ArrayBuffer): Promise<AudioBuffer> => {
    const c = audio();
    return c.decodeAudioData(wav.slice(0));
  };

  return {
    available: () => supported,
    state: () => state as StudyNarrator['state'] extends never ? never : ReturnType<StudyNarrator['state']>,

    refresh() {
      /* no voice list to refresh; the model is fixed */
    },

    /**
     * Speak one scene. Resolves when the last sentence has finished, which is
     * what the player uses to advance to the next scene.
     */
    async speak(sceneIndex: number, text: string) {
      if (!supported) {
        cb.onSceneEnd?.(sceneIndex);
        return;
      }
      stopAll();
      const mine = generation;
      setState('speaking');

      const model = await ttsPromise;
      if (!model || mine !== generation) return; // cancelled while loading

      const c = audio();
      if (c.state === 'suspended') await c.resume();

      const parts = splitForSpeech(speakable(text));
      let startAt = c.currentTime + 0.08;
      let firstStart = startAt;
      let queued = 0;

      // Which engine speaks is decided per scene, not per video. A study sheet
      // routinely mixes a Hindi explanation with an English term, and the
      // reader expects each line in the language it is written in. Devanagari
      // goes to Supertonic; everything else stays on Kokoro, which has the
      // better English prosody and a quarter of the download.
      const hindi = isHindiText(speakable(text));

      for (const part of parts) {
        if (mine !== generation) return;
        let wav: ArrayBuffer;
        try {
          if (hindi) {
            // First Hindi scene in a session pays the ~400 MB download, with
            // the video paused on the current frame. If it fails the scene
            // still has to be spoken, so it falls through to Kokoro rather
            // than going silent.
            wav = await synthesiseHindi(part, {
              voice: options.hindiVoice as never,
              speed: options.rate ?? 0.95,
              onProgress: options.onHindiLoad,
            }).catch(async (err) => {
              if (typeof console !== 'undefined') console.warn('[study] Hindi voice unavailable, using Kokoro', err);
              const out = await model.generate(part, { voice: options.voice ?? 'af_heart', speed: options.rate ?? 0.95 });
              return out.toWav();
            });
          } else {
            const out = await model.generate(part, { voice: options.voice ?? 'af_heart', speed: options.rate ?? 0.95 });
            wav = out.toWav();
          }
        } catch (error) {
          lastFailure = 'synthesis-failed';
          if (typeof console !== 'undefined') console.warn('[study] sentence failed to synthesise', error);
          continue;
        }
        if (mine !== generation) return;

        const buf = await decode(wav);
        if (mine !== generation) return;

        const src = c.createBufferSource();
        src.buffer = buf;
        src.connect(c.destination);
        src.start(startAt);
        sources.push(src);
        startAt += buf.duration;
        queued++;

        // Word highlighting: approximate, because Kokoro does not emit
        // boundaries. Even a rough pulse is enough for the captions to track.
        if (queued === 1) {
          cb.onWord?.(0, part.length);
          cb.onSceneStart?.();
        }
      }

      if (mine !== generation) return;
      if (queued === 0) {
        lastFailure = 'synthesis-failed';
        cb.onSceneEnd?.(sceneIndex);
        return;
      }
      const total = (startAt - firstStart) * 1000;
      const t = window.setTimeout(() => {
        if (mine !== generation) return;
        setState('idle');
        cb.onSceneEnd?.(sceneIndex);
      }, Math.max(0, total));
      timers.push(t);
    },

    pause() {
      stopAll();
      setState('paused');
    },

    resume() {
      setState('idle');
    },

    cancel() {
      stopAll();
      setState('idle');
    },

    setVoice(voice: string) {
      options.voice = voice;
    },

    setLang(lang: string) {
      options.voice = kokoroVoiceFor(lang);
    },

    setHindiVoice(voice: string) {
      options.hindiVoice = voice;
    },
  };
}

/**
 * One-off playback of a sample line, for the voice picker.
 *
 * Deliberately not routed through the narrator: the preview must be
 * interruptible and must not advance the video's scene index.
 */
export async function previewVoice(voice: string, text: string, speed = 0.95): Promise<boolean> {
  const ok = await prepareNeuralVoice();
  if (!ok || !ttsPromise) return false;
  try {
    const model = await ttsPromise;
    const out = await model.generate(text.slice(0, 220), { voice, speed });
    const wav = out.toWav();
    if (typeof AudioContext === 'undefined') return false;
    const ctx = new AudioContext();
    const buf = await ctx.decodeAudioData(wav.slice(0));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
    src.onended = () => {
      void ctx.close();
    };
    return true;
  } catch (error) {
    lastFailure = 'synthesis-failed';
    if (typeof console !== 'undefined') console.warn('[study] voice preview failed', error);
    return false;
  }
}

// ------------------------------------------------------------------ helpers --

/**
 * Split a scene into the pieces Kokoro handles well.
 *
 * Kokoro degrades past roughly two sentences: the prosody flattens and the
 * tail of a long paragraph is read faster than the head. Splitting at sentence
 * ends keeps each synthesis inside the range the model was trained on, and it
 * is also what makes progressive playback possible.
 */
/** Abbreviations whose full stop is not the end of a sentence. */
const NOT_A_STOP = /\b(e\.g|i\.e|etc|vs|cf|Dr|Mr|Mrs|Ms|Prof|Fig|Eq|No|St|approx)\.$/i;

export function splitForSpeech(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  // Split only where a sentence-ending mark is followed by whitespace. That
  // single condition is what keeps "e.g." and "3.5" intact: neither has a
  // space after the first dot, so neither is a boundary here.
  const raw = cleaned.split(/(?<=[.!?…])["')\]]?\s+/).filter(Boolean);

  // A sentence that ends in an abbreviation has not ended. Glue it forward, or
  // "Use e.g." becomes its own utterance and the model reads a full stop that
  // was never there.
  const sentences: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    let s = raw[i].trim();
    while (NOT_A_STOP.test(s) && i + 1 < raw.length) {
      s = `${s} ${raw[++i].trim()}`;
    }
    sentences.push(s);
  }

  // Merge only fragments. A 20-character sentence on its own is a click in the
  // ear; 240 characters is about two spoken sentences, which is the range the
  // model holds its prosody across. Anything between those two is its own part,
  // which is what lets the first sentence start playing while the rest is still
  // being synthesised.
  const out: string[] = [];
  let buffer = '';
  for (const s of sentences) {
    const next = buffer ? `${buffer} ${s}` : s;
    if (next.length > 240 && buffer) {
      out.push(buffer);
      buffer = s;
    } else if (next.length < 60 && s !== sentences[sentences.length - 1]) {
      buffer = next; // too short to stand alone; wait for the next sentence
    } else {
      out.push(next);
      buffer = '';
    }
  }
  if (buffer) out.push(buffer);
  return out;
}

/** The browser narrator, unchanged, for when Kokoro is declined or unavailable. */
export function createFallbackNarrator(cb: NarrationCallbacks = {}, options: { rate?: number; lang?: string } = {}): StudyNarrator {
  const n = createNarrator(cb, options);
  return {
    ...n,
    setVoice(_voice: string) {
      n.refresh();
    },
    setLang(lang: string) {
      options.lang = lang;
      n.refresh();
    },
    // The device voice has no Hindi engine of its own, so this is a no-op.
    // It exists because the narrator interface is shared with the neural path,
    // and a caller should not have to know which one it is holding.
    setHindiVoice(_voice: string) {
      /* nothing to swap: this path never reaches Supertonic */
    },
  };
}
