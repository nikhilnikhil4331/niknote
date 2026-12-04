import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createNarrator, pickVoice, clock, sceneAt, nextPause } from '@/lib/study/narrate';

describe('clock', () => {
  it('formats mm:ss and never goes negative', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(9)).toBe('0:09');
    expect(clock(65)).toBe('1:05');
    expect(clock(600)).toBe('10:00');
    expect(clock(-5)).toBe('0:00');
  });
});

describe('sceneAt', () => {
  const scenes = [
    { start: 0, duration: 7 },
    { start: 7, duration: 8 },
    { start: 15, duration: 5 },
  ];

  it('finds the scene playing at a moment', () => {
    expect(sceneAt(scenes, 0)).toBe(0);
    expect(sceneAt(scenes, 6.9)).toBe(0);
    expect(sceneAt(scenes, 7)).toBe(1);
    expect(sceneAt(scenes, 14)).toBe(1);
    expect(sceneAt(scenes, 15)).toBe(2);
    expect(sceneAt(scenes, 999)).toBe(2);
  });

  it('handles an empty timeline and a moment before the start', () => {
    expect(sceneAt([], 5)).toBe(-1);
    expect(sceneAt(scenes, -3)).toBe(0);
  });
});

describe('nextPause', () => {
  it('returns the next marker at or after the moment', () => {
    expect(nextPause([0, 8, 20], 0)).toBe(0);
    expect(nextPause([0, 8, 20], 5)).toBe(8);
    expect(nextPause([0, 8, 20], 8)).toBe(8);
    expect(nextPause([0, 8, 20], 21)).toBe(null);
    expect(nextPause([], 3)).toBe(null);
  });
});

describe('createNarrator without speech support', () => {
  it('reports unsupported and still advances the player', () => {
    const onSceneEnd = vi.fn();
    const n = createNarrator({ onSceneEnd });
    expect(n.available()).toBe(false);
    expect(n.state()).toBe('unsupported');
    n.speak(0, 'hello');
    // the player must not hang waiting for a voice that will never arrive
    expect(onSceneEnd).toHaveBeenCalledWith(0);
    expect(() => { n.pause(); n.resume(); n.cancel(); }).not.toThrow();
  });
});

describe('createNarrator with a stub speech engine', () => {
  let spoken: { text: string }[];
  let cancelled: number;

  beforeEach(() => {
    spoken = [];
    cancelled = 0;
    const stub = {
      speak: (u: { text: string; onend?: () => void }) => { spoken.push(u); },
      cancel: () => { cancelled++; },
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: () => [] as SpeechSynthesisVoice[],
    };
    vi.stubGlobal('speechSynthesis', stub);
    class Utterance {
      text: string; rate = 1; pitch = 1; lang = '';
      voice: unknown = null;
      onboundary: unknown = null; onend: (() => void) | null = null; onerror: unknown = null;
      constructor(t: string) { this.text = t; }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('speaks the scene text and reports speaking', () => {
    const states: string[] = [];
    const n = createNarrator({ onState: (s) => states.push(s) });
    expect(n.available()).toBe(true);
    n.speak(0, 'the central idea');
    expect(spoken[0].text).toBe('the central idea');
    expect(n.state()).toBe('speaking');
    expect(states).toContain('speaking');
  });

  it('cancels the previous utterance when switching scenes', () => {
    const n = createNarrator();
    n.speak(0, 'one');
    n.speak(1, 'two');
    expect(cancelled).toBe(2);            // once per speak, before queueing
    expect(spoken.map((s) => s.text)).toEqual(['one', 'two']);
  });

  it('pauses only while speaking and resumes only while paused', () => {
    const n = createNarrator();
    n.pause();                             // idle: must be a no-op
    expect(n.state()).toBe('idle');
    n.speak(0, 'x');
    n.pause();
    expect(n.state()).toBe('paused');
    n.resume();
    expect(n.state()).toBe('speaking');
  });

  it('cancel returns to idle', () => {
    const n = createNarrator();
    n.speak(0, 'x');
    n.cancel();
    expect(n.state()).toBe('idle');
  });
});

describe('pickVoice', () => {
  it('prefers an exact region, then the language, then English, then nothing', () => {
    const v = (lang: string) => ({ lang, name: lang }) as SpeechSynthesisVoice;
    expect(pickVoice('en-GB', [v('en-US'), v('en-GB')])?.lang).toBe('en-GB');
    expect(pickVoice('en-GB', [v('en-US')])?.lang).toBe('en-US');
    expect(pickVoice('hi-IN', [v('en-US'), v('hi-IN')])?.lang).toBe('hi-IN');
    expect(pickVoice('fr', [v('en-US')])?.lang).toBe('en-US');
    expect(pickVoice('fr', [])).toBe(null);
  });
});
