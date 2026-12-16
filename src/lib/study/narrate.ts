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
  /** Fired when the first sound of a scene actually starts. */
  onSceneStart?: () => void;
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
  /**
   * Use a specific voice, or null to re-pick for the current language.
   * The picker calls this so a choice takes effect on the next sentence
   * instead of on the next page load.
   */
  setVoice(voice: SpeechSynthesisVoice | null): void;
  /** Change the language, which re-picks a voice unless one was set by hand. */
  setLang(lang: string): void;
  /** Whether this browser can speak at all. */
  available(): boolean;
}

export interface SpeakOptions {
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

    setVoice(next) {
      voice = next ?? pickVoice(options.lang ?? 'en');
    },

    setLang(lang) {
      options.lang = lang;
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

      // What a screen can show and what a voice can say are different strings.
      const u = new SpeechSynthesisUtterance(speakable(text));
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
    // Tier 1 — the cloud/neural engines. These are the only ones that read a
    // paragraph like a person; everything below them is a phone menu.
    if (/natural|neural|premium|enhanced/.test(name)) score += 200;
    if (/google/.test(name)) score += 170;
    // Tier 2 — named "good" voices shipped by the OS vendors. Aria/Jenny are
    // the Windows neural pair, Samantha/Moira are macOS, Libby/Sonia are the
    // current Edge and Windows 11 defaults.
    if (/samantha|aria|jenny|libby|sonia|hazel|serena|moira|tessa|karen|daniel|alex|ava|allison|susan|zoe|nicky/.test(name))
      score += 70;
    // Tier 3 — the older SAPI voices. Zira is the least bad of them.
    if (/zira|david|mark|george/.test(name)) score += 10;
    // Penalties. Compact/eSpeak are the robotic fallbacks; a voice that
    // announces itself as a "novelty" or sings is never right for study.
    if (/compact|espeak|robot|novelty|whisper|bells|boing|bubbles/.test(name)) score -= 140;
    if (/\b(albert|bad news|bahh|jester|organ|superstar|wobble|trinoids)\b/.test(name)) score -= 200;
    // A default voice is a fallback, not a recommendation.
    if (v.default) score -= 15;
    // Local voices start instantly and never stall on a network hop, which
    // matters when a scene change is waiting on the voice.
    if (v.localService) score += 8;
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


// ============================================================
// SPEAKING A SENTENCE, NOT READING ONE
//
// The first version put the document's own sentences straight into the
// utterance. That is why the video sounded like a PDF being read: "There are
// two stages. The first is the light reactions." reads fine, but out loud the
// abbreviations become "e dot g", the percent sign is skipped, "etc." is
// "e t c", and a parenthetical is spoken as if it were a sentence.
//
// A speech synthesiser has no idea what the words mean. Everything that only
// works on a screen has to be spelled out before it reaches the utterance.
// ============================================================

const ABBREVIATIONS: [RegExp, string][] = [
  [/\be\.g\.\s*/gi, 'for example, '],
  [/\bi\.e\.\s*/gi, 'that is, '],
  [/\betc\.\s*/gi, 'and so on. '],
  [/\bvs\.?\s*/gi, 'versus '],
  [/\bapprox\.\s*/gi, 'about '],
  [/\bno\.\s*(?=\d)/gi, 'number '],
  [/\bFig\.\s*/gi, 'Figure '],
  [/\bEq\.\s*/gi, 'Equation '],
  [/\bDr\.\s*/gi, 'Doctor '],
  [/\bMr\.\s*/gi, 'Mister '],
  [/\bMrs\.\s*/gi, 'Misses '],
];

/** Symbols a listener needs said, not skipped. */
const SYMBOLS: [RegExp, string][] = [
  [/\s*&\s*/g, ' and '],
  [/\s*=\s*/g, ' equals '],

  [/\s*%(?=\s|[.,;:!?]|$)/g, ' percent'],
  [/\s*\+\s*/g, ' plus '],
  // Arrows first: "->" would otherwise be read as "greater than".
  [/\s*(?:\u2192|->|=>)\s*/g, ' to '],
  [/\s*>\s*/g, ' greater than '],
  [/\s*<\s*/g, ' less than '],
  [/\s*#\s*/g, ' number '],
];

/**
 * Turn a written sentence into something a voice can say.
 *
 * Order matters. Bullets and list markers go first (they are invisible to a
 * screen but are spoken as "asterisk"). Then symbols, because "5%" must become
 * "5 percent" before the abbreviation pass sees it. Then abbreviations. Then
 * parentheticals, which are asides and are easier heard as a separate clause.
 */
export function speakable(text: string): string {
  let out = text;

  // Markdown and list furniture, which a synthesiser reads literally.
  out = out.replace(/^\s*[-*•·]\s+/gm, '');
  out = out.replace(/^\s*#{1,6}\s*/gm, '');
  out = out.replace(/\*\*(.+?)\*\*/g, '$1');
  out = out.replace(/[*_`]/g, '');

  // Numbers that are read wrongly as words.
  out = out.replace(/\b(\d{1,3}(?:,\d{3})+)(?=\b)/g, (m) => m.replace(/,/g, ''));
  out = out.replace(/\b(\d)%/g, '$1 percent');

  for (const [re, said] of SYMBOLS) out = out.replace(re, said);
  for (const [re, said] of ABBREVIATIONS) out = out.replace(re, said);

  // A parenthetical becomes a clause: "the stroma (the fluid inside) holds" →
  // "the stroma, the fluid inside, holds". Kept, because the aside usually
  // contains the definition a learner needs.
  out = out.replace(/\s*\(([^()]{2,120})\)/g, ', $1,');

  // Semicolons are a pause, not a sound.
  out = out.replace(/\s*;\s*/g, '. ');

  // Ranges: "1947–1952" → "1947 to 1952".
  out = out.replace(/(\d)\s*[\u2013\u2014-]\s*(\d)/g, '$1 to $2');

  // Collapse the whitespace the substitutions left behind, and fix a comma
  // that ended up before a full stop.
  out = out.replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/,\s*\./g, '.').trim();

  return out;
}

/** How long a sentence takes to say at the narrator's rate, in seconds. */
export function spokenSeconds(text: string, rate = 0.95): number {
  // 155 words a minute is a careful reading pace; the rate scales it.
  const words = (speakable(text).match(/\S+/g) ?? []).length;
  return Math.max(3, Math.round((words / (155 * rate)) * 60));
}


// ---------------------------------------------------------------- catalogue --

/**
 * Every language the narrator can speak, in the order the picker offers them.
 *
 * Study material in India is routinely Hindi, English or a mix, so these are
 * not a nice-to-have: a Hindi chapter read by an English voice is unusable.
 * `match` is the BCP-47 prefix; a voice matches if its lang starts with it.
 */
export const NARRATION_LANGS = [
  { id: 'en', label: 'English', match: 'en', sample: 'This chapter explains how light becomes energy.' },
  { id: 'en-IN', label: 'English (India)', match: 'en-in', sample: 'This chapter explains how light becomes energy.' },
  { id: 'hi', label: 'हिन्दी', match: 'hi', sample: 'इस अध्याय में समझाया गया है कि प्रकाश से ऊर्जा कैसे बनती है।' },
  { id: 'es', label: 'Español', match: 'es', sample: 'Este capítulo explica cómo la luz se convierte en energía.' },
  { id: 'fr', label: 'Français', match: 'fr', sample: 'Ce chapitre explique comment la lumière devient de l’énergie.' },
  { id: 'de', label: 'Deutsch', match: 'de', sample: 'Dieses Kapitel erklärt, wie aus Licht Energie wird.' },
  { id: 'pt', label: 'Português', match: 'pt', sample: 'Este capítulo explica como a luz se transforma em energia.' },
] as const;

export type NarrationLangId = (typeof NARRATION_LANGS)[number]['id'];

export interface VoiceOption {
  /** `voiceURI` — stable across a session, unlike the object itself. */
  id: string;
  name: string;
  lang: string;
  /** True when this is the ranked best voice for its language. */
  best: boolean;
  /** 0–100, from the same ranking `pickVoice` uses. Shown as "neural". */
  score: number;
}

/**
 * The voices a picker should offer, best first, deduplicated by language.
 *
 * Why not just `getVoices()`: a typical machine reports 20–60 voices, most of
 * them the same speaker at different quality tiers, and the list order is not
 * quality order. A picker built from the raw list asks the user to guess. This
 * collapses to one row per language (the best voice for it) plus any extra
 * voice that scores in the neural tier, so the menu is short and every entry
 * is a voice worth using.
 */
export function availableVoices(voices?: SpeechSynthesisVoice[]): VoiceOption[] {
  let list = voices;
  if (!list) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    list = window.speechSynthesis.getVoices();
  }
  if (!list?.length) return [];

  const scored = list.map((v) => ({
    id: v.voiceURI,
    name: v.name,
    lang: v.lang,
    // Reuse the ranking by asking pickVoice about this single-element list:
    // it returns the element itself, and the score is derived the same way.
    score: scoreOf(v),
    raw: v,
  }));

  // Best per language first.
  const byLang = new Map<string, (typeof scored)[number]>();
  for (const v of scored) {
    const key = v.lang.toLowerCase();
    const existing = byLang.get(key);
    if (!existing || v.score > existing.score) byLang.set(key, v);
  }

  const bestIds = new Set([...byLang.values()].map((v) => v.id));
  return scored
    .filter((v) => bestIds.has(v.id))
    .sort((a, b) => b.score - a.score || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name))
    .map((v) => ({ id: v.id, name: v.name, lang: v.lang, best: v.score >= 170, score: v.score }));
}

/** The ranking, exported so the picker can show "neural" without duplicating it. */
export function scoreOf(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  let score = 0;
  if (/natural|neural|premium|enhanced/.test(name)) score += 200;
  if (/google/.test(name)) score += 170;
  if (/samantha|aria|jenny|libby|sonia|hazel|serena|moira|tessa|karen|daniel|alex|ava|allison|susan|zoe|nicky/.test(name))
    score += 70;
  if (/zira|david|mark|george/.test(name)) score += 10;
  if (/compact|espeak|robot|novelty|whisper|bells|boing|bubbles/.test(name)) score -= 140;
  if (/\b(albert|bad news|bahh|jester|organ|superstar|wobble|trinoids)\b/.test(name)) score -= 200;
  if (v.default) score -= 15;
  if (v.localService) score += 8;
  return score;
}

/** Voices that can actually read `lang`, best first. */
export function voicesForLang(lang: string, voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  let list = voices;
  if (!list) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    list = window.speechSynthesis.getVoices();
  }
  const wanted = lang.toLowerCase();
  const base = wanted.split('-')[0];
  const pool = list.filter((v) => {
    const l = v.lang.toLowerCase().replace('_', '-');
    return l === wanted || l.startsWith(base);
  });
  return [...pool].sort((a, b) => scoreOf(b) - scoreOf(a) || a.name.localeCompare(b.name));
}
