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

  return {
    available: () => supported,
    state: () => current,

    speak(sceneIndex, text) {
      if (!supported) {
        // Still report the scene as done so the player advances instead of
        // hanging on a browser that cannot talk.
        cb.onSceneEnd?.(sceneIndex);
        return;
      }
      window.speechSynthesis.cancel();

      const u = new SpeechSynthesisUtterance(text);
      u.rate = options.rate ?? 0.98;
      u.pitch = options.pitch ?? 1;
      u.lang = options.lang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');
      if (options.voice) u.voice = options.voice;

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
  // Exact region first, then the language, then anything English.
  return (
    list.find((v) => v.lang.toLowerCase() === wanted) ??
    list.find((v) => v.lang.toLowerCase().startsWith(wanted.split('-')[0])) ??
    list.find((v) => v.lang.toLowerCase().startsWith('en')) ??
    null
  );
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
