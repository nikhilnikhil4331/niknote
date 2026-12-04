// ============================================================
// Narration for the Study Studio video.
//
// The video is a timeline of scenes, and this is the voice that follows it.
// `speechSynthesis` is the only way to speak without shipping an audio file
// per scene or calling a paid API, and it pauses, resumes and cancels exactly
// where the user asks — which is the requirement: "log pause kare".
//
// Everything is guarded. A browser with no speech support must still show the
// video, on screen text only; that is why every method is a no-op rather than
// a throw.
// ============================================================

export type NarrationState = 'idle' | 'speaking' | 'paused' | 'unsupported';

export interface NarrationCallbacks {
  onState?: (state: NarrationState) => void;
  /** Fired when a scene finishes speaking, with the scene index. */
  onSceneEnd?: (index: number) => void;
  onWord?: (charIndex: number, charLength: number) => void;
}

export interface Narrator {
  speak(sceneIndex: number, text: string): void;
  pause(): void;
  resume(): void;
  cancel(): void;
  state(): NarrationState;
  /** Re-resolve the voice list. Browsers fill it asynchronously. */
  refresh(): void;
  /** Whether this browser can speak at all. */
  available(): boolean;
}

interface SpeakOptions {
  rate?: number;
  pitch?: number;
  lang?: string;
  voice?: SpeechSynthesisVoice | null;
}

export function createNarrator(cb: NarrationCallbacks = {}, options: SpeakOptions = {}): Narrator {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  let current: NarrationState = supported ? 'idle' : 'unsupported';
  let utterance: SpeechSynthesisUtterance | null = null;
  let activeScene = -1;

  const setState = (s: NarrationState) => {
    current = s;
    cb.onState?.(s);
  };

  const cancel = () => {
    if (!supported) return;
    activeScene = -1;
    utterance = null;
    window.speechSynthesis.cancel();
    setState('idle');
  };

  // The voice is resolved lazily and cached. `getVoices()` is empty on the
  // first call in Chrome, so resolving at construction locked in null and every
  // utterance fell back to the browser default.
  let voice: SpeechSynthesisVoice | null = options.voice ?? null;
  const resolveVoice = (): SpeechSynthesisVoice | null => {
    if (voice) return voice;
    voice = pickVoice(options.lang ?? 'en');
    return voice;
  };

  return {
    available: () => supported,
    state: () => current,

    refresh() {
      voice = null;
      resolveVoice();
    },

    speak(sceneIndex, text) {
      if (!supported) {
        // Still report the scene as done so the player advances instead of
        // hanging on a browser that cannot talk.
        cb.onSceneEnd?.(sceneIndex);
        return;
      }
      window.speechSynthesis.cancel();

      const u = new SpeechSynthesisUtterance(text);
      u.rate = options.rate ?? 0.95;
      u.pitch = options.pitch ?? 1;
      u.lang = options.lang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');
      // The resolved voice, not the browser's default: `pickVoice` ranks the
      // natural/neural engines above the compact ones.
      const chosen = resolveVoice();
      if (chosen) u.voice = chosen;

      u.onboundary = (event) => {
        if (event.name === 'word' || event.name === 'sentence') {
          cb.onWord?.(event.charIndex, (event as SpeechSynthesisEvent & { charLength?: number }).charLength ?? 0);
        }
      };
      u.onend = () => {
        if (activeScene !== sceneIndex) return;
        activeScene = -1;
        setState('idle');
        cb.onSceneEnd?.(sceneIndex);
      };
      u.onerror = (event) => {
        // 'interrupted' and 'canceled' are what we cause ourselves when
        // switching scenes; they are not failures.
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        if (activeScene !== sceneIndex) return;
        activeScene = -1;
        setState('idle');
        cb.onSceneEnd?.(sceneIndex);
      };

      activeScene = sceneIndex;
      utterance = u;
      window.speechSynthesis.speak(u);
      setState('speaking');
    },

    pause() {
      if (!supported || current !== 'speaking') return;
      window.speechSynthesis.pause();
      setState('paused');
    },

    resume() {
      if (!supported || current !== 'paused') return;
      window.speechSynthesis.resume();
      setState('speaking');
    },

    cancel,
  };
}

/**
 * Pick a voice for a language, preferring one that is actually installed.
 *
 * `getVoices()` is empty until the browser has loaded its list, which is why
 * this returns null rather than guessing — the caller retries on the
 * `voiceschanged` event.
 */
export function pickVoice(lang = 'en', voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  // A caller that supplies a list is asking a pure question ("which of these?")
  // and must get an answer even where there is no window — in a test, or during
  // prerender. Only the no-argument form needs the browser.
  if (voices) {
    if (!voices.length) return null;
  } else {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    voices = window.speechSynthesis.getVoices();
    if (!voices?.length) return null;
  }
  const list = voices;
  const wanted = lang.toLowerCase();
  const base = wanted.split('-')[0];

  /**
   * Which of two English voices a listener would rather be read to by.
   *
   * Browsers ship several, and `getVoices()` order is not a quality order: on
   * Windows the default list puts "Microsoft David" (robotic) before "Microsoft
   * Aria" (neural). Preferring whatever comes first is why narration sounded
   * like a phone menu. This ranks by the engines that are actually pleasant,
   * then by a natural-sounding name list, then falls back to order.
   */
  const quality = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let score = 0;
    // Neural / natural engines, best first.
    if (/natural|neural/.test(name)) score += 100;
    if (/google/.test(name)) score += 90;
    if (/samantha|aria|jenny|zira|sonia|libby|hazel|serena|moira|tessa|karen|daniel|alex/.test(name)) score += 40;
    if (/compact|espeak|robot/.test(name)) score -= 60;
    // Default/local voices are the last resort, not the first choice.
    if (v.default) score -= 10;
    if (v.localService) score += 5;
    return score;
  };

  const pool = list.filter((v) => v.lang.toLowerCase().startsWith(base));
  if (!pool.length) return list.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;

  // An exact region match wins outright; inside a region, quality decides.
  const exact = pool.filter((v) => v.lang.toLowerCase() === wanted);
  const candidates = exact.length ? exact : pool;
  return [...candidates].sort((a, b) => quality(b) - quality(a) || a.name.localeCompare(b.name))[0] ?? null;
}

/** mm:ss for the video timeline. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** The scene that should be playing at a given moment. */
export function sceneAt(scenes: { start: number; duration: number }[], time: number): number {
  if (scenes.length === 0) return -1;
  for (let i = scenes.length - 1; i >= 0; i--) {
    if (time >= scenes[i].start) return i;
  }
  return 0;
}

/** The next pause marker at or after a moment, or null. */
export function nextPause(pauseAt: number[], time: number): number | null {
  for (const p of pauseAt) if (p >= time) return p;
  return null;
}
