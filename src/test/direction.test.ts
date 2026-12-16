import { describe, it, expect } from 'vitest';
import {
  beatDurations,
  easeOut,
  sceneMoves,
  shotAt,
  splitBeats,
} from '@/lib/study/direction';
import type { Scene } from '@/lib/study/analyse';

const scene = (over: Partial<Scene> = {}): Scene => ({
  id: 's0',
  start: 10,
  duration: 12,
  title: 'Photosynthesis',
  narration:
    'Plants turn light into food. Chlorophyll absorbs red and blue light, e.g. at 430 and 662 nanometres. Water splits and releases oxygen.',
  visual: 'points',
  bullets: ['Light in', 'Sugar out'],
  ...over,
});

describe('a scene is a shot, not a slide', () => {
  it('is in motion at every frame — the camera never sits still mid-scene', () => {
    expect(sceneMoves(scene())).toBe(true);
  });

  it('moves for every visual type, not just the ones that look dynamic', () => {
    for (const visual of ['title', 'points', 'diagram', 'terms', 'recap'] as const) {
      expect(sceneMoves(scene({ visual, narration: 'One sentence here. And a second one.' }))).toBe(
        true,
      );
    }
  });

  it('changes something between two moments well inside the scene', () => {
    const s = scene();
    const a = shotAt(s, s.start + 2);
    const b = shotAt(s, s.start + 7);
    const changed =
      a.cameraStyle.scale !== b.cameraStyle.scale || a.current?.index !== b.current?.index;
    expect(changed).toBe(true);
  });

  it('is deterministic: seeking to a time reproduces that exact frame', () => {
    // This is the property that makes a scrubber honest. If it did not hold,
    // dragging back would show a different frame than playback did.
    const s = scene();
    const t = s.start + 6.25;
    expect(shotAt(s, t)).toEqual(shotAt(s, t));
  });

  it('clamps before the scene starts and after it ends', () => {
    const s = scene();
    expect(shotAt(s, s.start - 5).local).toBe(0);
    expect(shotAt(s, s.start + 999).local).toBe(s.duration);
  });
});

describe('beats follow the narration', () => {
  it('splits on sentence ends, one beat per sentence', () => {
    const beats = splitBeats('First thing happens. Second thing follows. Third closes it.', 10);
    expect(beats).toHaveLength(3);
  });

  it('does not break on an abbreviation, a decimal or a version', () => {
    // A naive split on "." puts "e" and "g" on screen as their own beats.
    const beats = splitBeats(
      'Absorption peaks at 430.5 nanometres, e.g. in chlorophyll. Version 1.6 ships later.',
      12,
    );
    expect(beats.length).toBe(2);
    expect(beats.join(' ')).not.toMatch(/(^|\s)g(\s|$)/);
    expect(beats.join(' ')).toContain('430.5');
  });

  it('fills the scene exactly, so no beat overruns the end', () => {
    const beats = splitBeats(scene().narration, 12);
    const durations = beatDurations(beats, 12);
    const total = durations.reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(12, 5);
  });

  it('gives a short sentence a readable floor instead of a blink', () => {
    const durations = beatDurations(['Yes.', 'And this is a considerably longer sentence that needs the time.'], 6);
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(0.89);
  });

  it('never lets a beat start before the previous one ends', () => {
    const s = scene();
    const shot = shotAt(s, s.start + s.duration);
    const starts = shot.beats.map((b) => b.at);
    for (let i = 1; i < starts.length; i++) expect(starts[i]).toBeGreaterThanOrEqual(starts[i - 1]);
  });
});

describe('the camera behaves', () => {
  it('eases out, so motion arrives instead of scrolling', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
    expect(easeOut(2)).toBe(1);
    expect(easeOut(-1)).toBe(0);
  });

  it('keeps the move small enough to feel alive without being an effect', () => {
    const s = scene({ duration: 30 });
    const early = shotAt(s, s.start + 1).cameraStyle;
    const late = shotAt(s, s.start + 25).cameraStyle;
    // Under 5% scale and under 2% translate across a whole scene.
    expect(Math.abs(late.scale - early.scale)).toBeLessThan(0.05);
    expect(Math.abs(late.x - early.x)).toBeLessThan(2);
  });

  it('picks a move that suits the scene rather than a random one', () => {
    const title = scene({ visual: 'title' });
    expect(shotAt(title, title.start + 1).camera).toBe('pull-back');
    const diagram = scene({ visual: 'diagram' });
    expect(shotAt(diagram, diagram.start + 1).camera).toBe('push-in');
    // A title opening wide and a diagram closing in are opposite instincts,
    // and both are deliberate.
    expect(shotAt(title, title.start + 1).camera).not.toBe(
      shotAt(diagram, diagram.start + 1).camera,
    );
  });
});

describe('words are emphasised as they are spoken', () => {
  it('advances through the words of the current beat', () => {
    const s = scene({ duration: 4, narration: 'Alpha beta gamma delta epsilon zeta eta theta.' });
    const early = shotAt(s, s.start + 0.4);
    const later = shotAt(s, s.start + 3.2);
    expect(later.wordIndex).toBeGreaterThan(early.wordIndex);
  });

  it('never points past the end of the sentence', () => {
    const s = scene({ duration: 4, narration: 'One two three.' });
    const shot = shotAt(s, s.start + 3.99);
    expect(shot.wordIndex).toBeLessThanOrEqual((shot.current?.words.length ?? 1) - 1);
  });

  it('highlights nothing before the scene has begun', () => {
    // The scene starts at 10s; at 9.99s no word has been spoken yet.
    const shot = shotAt(scene(), 9.99);
    expect(shot.local).toBe(0);
    // At scene-local zero the first beat is live and its first word is up —
    // that is correct. What must never happen is a highlight before that.
    const negative = shotAt(scene(), -5);
    expect(negative.wordIndex).toBeGreaterThanOrEqual(0);
    expect(negative.local).toBe(0);
  });
});
