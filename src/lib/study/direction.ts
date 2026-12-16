// ============================================================
// Scene direction — turning a narrated slide into a shot.
//
// The complaint this file answers, in the user's words: "I want a proper
// detailed video for one topic; you are only doing summary text-to-speech."
// That was accurate. VideoStage drew a heading, then appended bullets 1.6s
// apart, then sat still. Nothing moved, nothing was demonstrated, and a
// 40-second scene was 40 seconds of one unchanging card.
//
// A video differs from a slide in three ways, and all three are timing:
//   1. something is in motion at every frame (a draw, a drift, a settle);
//   2. the narration and the visual change are cued to the same beat;
//   3. the frame has depth — a subject, a ground, and a camera that is not
//      perfectly still.
//
// So this module does not render anything. It computes, from (scene, time),
// a `Shot`: what the camera is doing, which beats are live, and how far each
// one has progressed. The component then only has to draw the numbers.
// Keeping the maths out of JSX is what makes it testable — a "does the video
// actually move" claim is otherwise an opinion, and this file turns it into
// an assertion.
// ============================================================

import type { Scene } from './analyse';

/** A narrated beat inside a scene: one sentence, one visual change. */
export interface Beat {
  /** Index into the scene's beats. */
  index: number;
  /** Words of this sentence, already split, for word-by-word emphasis. */
  words: string[];
  /** Seconds from the start of the scene. */
  at: number;
  /** How long the beat is on screen. */
  duration: number;
  /** 0..1 progress through this beat. 0 before it starts. */
  progress: number;
}

export type CameraMove = 'push-in' | 'pull-back' | 'pan-right' | 'pan-left' | 'settle';

export interface Shot {
  /** Scene-local seconds. */
  local: number;
  /** 0..1 through the whole scene. */
  progress: number;
  /** The camera instruction for this frame. */
  camera: CameraMove;
  /** CSS transform values the stage applies, in percent. */
  cameraStyle: { scale: number; x: number; y: number };
  /** Beats that have begun, oldest first. */
  beats: Beat[];
  /** The beat currently being spoken, if any. */
  current: Beat | null;
  /** 0..1 across the current beat, for per-word emphasis. */
  wordProgress: number;
  /** Which word of the current beat is being said. */
  wordIndex: number;
  /**
   * Per-bullet emphasis: the index of the live word inside each bullet's own
   * beat, -1 for bullets not yet reached.
   *
   * A bullet is one beat of text, so it can be karaoke'd exactly like the
   * opening line. Without this the eye has to guess which of five bullets the
   * voice is on, which is the "captions, not teaching" feeling.
   */
  bulletWord: number[];
  /** Entrance offsets for the visual elements, already eased. */
  reveal: {
    heading: number;
    body: number;
    decoration: number;
  };
  /** True while the scene is settling into its final frame. */
  settling: boolean;
}

/**
 * Split narration into beats.
 *
 * Narration is written as sentences (see analyse.ts: "Here it is in one
 * sentence. …", "First: … Then: …"), so a sentence is the natural unit: it is
 * what the narrator pauses on, and it is the smallest thing that can own a
 * visual change without the frame flickering.
 *
 * Sentence splitting has to survive the two things this text actually
 * contains: "e.g." and numbers like "3.5" and "1.6s". A naive split on "." puts
 * "e" and "g" on screen as their own beats.
 */
export function splitBeats(narration: string, sceneDuration: number): string[] {
  const text = narration.replace(/\s+/g, ' ').trim();
  if (!text) return [];

  // Protect abbreviations and decimals with a placeholder, split, then restore.
  const GUARD = '\u0000';
  const guarded = text
    .replace(/\b(e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|No|Fig|approx)\./gi, (m) => m.replace(/\./g, GUARD))
    .replace(/(\d)\.(\d)/g, `$1${GUARD}$2`);

  const parts = guarded
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(new RegExp(GUARD, 'g'), '.').trim())
    .filter((s) => s.length > 1);

  const sentences = parts.length ? parts : [text];

  // A scene is a fixed number of seconds; the beats have to fit inside it.
  // Short sentences get a floor so they are not on screen for a blink, and
  // the overflow is taken evenly from the long ones rather than from the last.
  return sentences.slice(0, 8);
}

/**
 * Weight each beat by how long its sentence takes to say, then scale the
 * weights so they fill the scene exactly.
 *
 * Weighting by character count is crude but honest: reading speed for a given
 * voice is roughly constant, and using the real synthesised duration would
 * mean the visuals could not be computed until the audio had been generated —
 * which would make the stage blank for the first seconds of every scene.
 */
export function beatDurations(beats: string[], sceneDuration: number): number[] {
  if (!beats.length) return [];
  const MIN = 0.9;
  const weights = beats.map((b) => Math.max(1, b.replace(/\s+/g, ' ').trim().length));
  const total = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / total) * sceneDuration);

  // Enforce the floor, then take the difference from the beats that can spare it.
  const out = raw.map((d) => Math.max(MIN, d));
  let excess = out.reduce((a, b) => a + b, 0) - sceneDuration;
  if (excess > 0) {
    const spare = out.map((d) => Math.max(0, d - MIN));
    const spareTotal = spare.reduce((a, b) => a + b, 0);
    if (spareTotal > 0) {
      excess = Math.min(excess, spareTotal);
      out.forEach((d, i) => {
        out[i] = d - (spare[i] / spareTotal) * excess;
      });
    }
  }
  return out;
}

/** Pick a camera move that suits the scene's job, not at random. */
function cameraFor(scene: Scene, progress: number): CameraMove {
  if (scene.visual === 'title') return progress < 0.85 ? 'pull-back' : 'settle';
  if (scene.visual === 'diagram') return progress < 0.85 ? 'push-in' : 'settle';
  if (scene.visual === 'recap') return 'pan-right';
  return progress < 0.5 ? 'push-in' : 'settle';
}

/**
 * Ease-out cubic. Motion that starts fast and settles reads as "arriving";
 * linear motion reads as "scrolling", which is what a slideshow feels like.
 */
export function easeOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Compute the shot for a moment in a scene.
 *
 * Pure: same inputs, same frame. That is what makes it seekable — dragging the
 * scrubber to 00:42 has to produce exactly the frame that played at 00:42.
 */
export function shotAt(scene: Scene, time: number): Shot {
  const local = Math.max(0, Math.min(scene.duration, time - scene.start));
  const progress = scene.duration > 0 ? local / scene.duration : 0;

  const sentences = splitBeats(scene.narration, scene.duration);
  const durations = beatDurations(sentences, scene.duration);

  const beats: Beat[] = [];
  let cursor = 0;
  for (let i = 0; i < sentences.length; i++) {
    const at = cursor;
    const duration = durations[i] ?? 1;
    cursor += duration;
    const within = local - at;
    beats.push({
      index: i,
      words: sentences[i].split(/\s+/).filter(Boolean),
      at,
      duration,
      progress: duration > 0 ? Math.max(0, Math.min(1, within / duration)) : 0,
    });
  }

  const started = beats.filter((b) => local >= b.at);
  const current = started.length ? started[started.length - 1] : null;

  const camera = cameraFor(scene, progress);
  // A camera that never moves is a slide; one that moves too far is a nausea.
  // These ranges are deliberately small — 3% of scale over a scene is enough
  // to feel alive and not enough to notice as an effect.
  const cameraStyle =
    camera === 'push-in'
      ? { scale: 1 + progress * 0.035, x: -progress * 0.6, y: -progress * 0.4 }
      : camera === 'pull-back'
        ? { scale: 1.035 - progress * 0.035, x: progress * 0.5, y: progress * 0.3 }
        : camera === 'pan-right'
          ? { scale: 1.015, x: -progress * 1.2, y: 0 }
          : camera === 'pan-left'
            ? { scale: 1.015, x: progress * 1.2, y: 0 }
            : { scale: 1.015, x: 0, y: 0 };

  const wordProgress = current?.progress ?? 0;
  const wordIndex = current
    ? Math.min(
        current.words.length - 1,
        Math.floor(wordProgress * current.words.length),
      )
    : -1;

  // Which word of each bullet's own beat is live.
  //
  // The stage renders a bullet's text split into words and lights the first
  // (index+1) of them. Bullets that have not started report -1, which lights
  // none; the bullet that is being spoken reports the same word the title line
  // does, because they are driven by the same beat clock.
  const beatIndex = current ? current.index : -1;
  const bulletWord = beats.map((b, i) => {
    if (i > beatIndex) return -1;
    if (i < beatIndex) return b.words.length - 1;
    return wordIndex;
  });

  return {
    local,
    progress,
    camera,
    cameraStyle,
    beats,
    current,
    wordProgress,
    wordIndex,
    bulletWord,
    reveal: {
      heading: easeOut(local / 0.55),
      body: easeOut((local - 0.25) / 0.7),
      decoration: easeOut((local - 0.1) / 1.2),
    },
    settling: progress > 0.85,
  };
}

/**
 * Does this scene actually move?
 *
 * Used by the tests, and worth stating plainly: a scene that shows the same
 * frame at t=1s and t=5s is a slide, and this app spent a long time shipping
 * those and calling them videos.
 */
export function sceneMoves(scene: Scene): boolean {
  const a = shotAt(scene, scene.start + 1);
  const b = shotAt(scene, scene.start + Math.max(2, scene.duration * 0.6));
  const cameraDiff =
    Math.abs(a.cameraStyle.scale - b.cameraStyle.scale) > 0.002 ||
    Math.abs(a.cameraStyle.x - b.cameraStyle.x) > 0.1 ||
    Math.abs(a.cameraStyle.y - b.cameraStyle.y) > 0.1;
  const beatDiff = a.beats.length !== b.beats.length || a.current?.index !== b.current?.index;
  return cameraDiff || beatDiff;
}
