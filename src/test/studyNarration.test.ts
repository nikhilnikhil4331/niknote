/**
 * Narration quality.
 *
 * The video speaks with `speechSynthesis`, so "a clear voice" is not a design
 * decision — it is a choice of which installed voice to use. Browsers ship
 * several, and `getVoices()` is ordered by installation, not by quality: on
 * Windows the compact engine can come before the neural one. Picking the first
 * English voice is why narration sounded like a phone menu. `pickVoice` ranks
 * them instead, and these tests pin that ranking.
 */
import { describe, expect, it } from 'vitest';
import { clock, nextPause, pickVoice, sceneAt, speakable, spokenSeconds } from '@/lib/study/narrate';

/** A SpeechSynthesisVoice-shaped object; jsdom has no real voice list. */
const voice = (name: string, lang: string, extra: Partial<SpeechSynthesisVoice> = {}) =>
  ({ name, lang, default: false, localService: false, voiceURI: name, ...extra }) as SpeechSynthesisVoice;

describe('choosing a voice', () => {
  it('prefers a neural engine over whatever happens to be first', () => {
    const list = [
      voice('Microsoft David - English (United States)', 'en-US', { default: true }),
      voice('Microsoft Aria Online (Natural) - English (United States)', 'en-US'),
    ];
    expect(pickVoice('en-US', list)?.name).toContain('Aria');
  });

  it('prefers a natural-sounding name over a compact engine', () => {
    const list = [
      voice('Google UK English Male', 'en-GB'),
      voice('English (America) compact', 'en-US'),
    ];
    expect(pickVoice('en', list)?.name).toContain('Google');
  });

  it('respects the requested region when one is installed', () => {
    const list = [voice('Samantha', 'en-US'), voice('Daniel', 'en-GB')];
    expect(pickVoice('en-GB', list)?.name).toBe('Daniel');
  });

  it('falls back to any English voice when the region is missing', () => {
    const list = [voice('Thomas', 'fr-FR'), voice('Karen', 'en-AU')];
    expect(pickVoice('en-IN', list)?.name).toBe('Karen');
  });

  it('returns null instead of throwing when there are no voices', () => {
    expect(pickVoice('en', [])).toBeNull();
  });

  it('is stable for equal-quality voices, so the voice does not change mid-video', () => {
    const list = [voice('Zoe', 'en-US'), voice('Anna', 'en-US')];
    expect(pickVoice('en', list)?.name).toBe(pickVoice('en', [...list].reverse())?.name);
  });
});

describe('the timeline helpers', () => {
  const scenes = [
    { start: 0, duration: 6 },
    { start: 6, duration: 8 },
    { start: 14, duration: 5 },
  ];

  it('finds the scene playing at a moment, including its first frame', () => {
    expect(sceneAt(scenes, 0)).toBe(0);
    expect(sceneAt(scenes, 5.9)).toBe(0);
    expect(sceneAt(scenes, 6)).toBe(1);
    expect(sceneAt(scenes, 18)).toBe(2);
    expect(sceneAt(scenes, 999)).toBe(2);
  });

  it('returns -1 for an empty script rather than indexing nothing', () => {
    expect(sceneAt([], 3)).toBe(-1);
  });

  it('finds the next pause at or after a moment', () => {
    expect(nextPause([2, 9, 20], 0)).toBe(2);
    expect(nextPause([2, 9, 20], 9)).toBe(9);
    expect(nextPause([2, 9, 20], 21)).toBeNull();
  });

  it('formats a clock without dropping the leading zero', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(9)).toBe('0:09');
    expect(clock(65)).toBe('1:05');
    expect(clock(-4)).toBe('0:00');
  });
});


describe('what the voice actually says', () => {
  it('says abbreviations instead of spelling them', () => {
    expect(speakable('Plants use light, e.g. sunlight.')).toBe('Plants use light, for example, sunlight.');
    expect(speakable('The stroma, i.e. the fluid inside.')).toBe('The stroma, that is, the fluid inside.');
    expect(speakable('Water, carbon dioxide, etc.')).toBe('Water, carbon dioxide, and so on.');
  });

  it('says symbols instead of skipping them', () => {
    expect(speakable('45% of the light')).toBe('45 percent of the light');
    expect(speakable('light -> glucose')).toBe('light to glucose');
    expect(speakable('CO2 + water')).toBe('CO2 plus water');
    expect(speakable('salt & water')).toBe('salt and water');
  });

  it('turns a parenthetical into a clause a voice can carry', () => {
    expect(speakable('the stroma (the fluid inside) holds it')).toBe('the stroma, the fluid inside, holds it');
  });

  it('turns a semicolon into a pause', () => {
    expect(speakable('first this; then that')).toBe('first this. then that');
  });

  it('reads a range as a range', () => {
    expect(speakable('from 1947–1952')).toBe('from 1947 to 1952');
    expect(speakable('pages 12-18')).toBe('pages 12 to 18');
  });

  it('strips list and markdown furniture a synthesiser would read literally', () => {
    expect(speakable('- one\n- two')).toBe('one two');
    expect(speakable('## Heading')).toBe('Heading');
    expect(speakable('**bold** and *italic*')).toBe('bold and italic');
  });

  it('drops thousands separators so a number is not read as two', () => {
    expect(speakable('1,250 rupees')).toBe('1250 rupees');
  });

  it('leaves a clean sentence alone', () => {
    const clean = 'The Calvin cycle uses carbon dioxide to make sugar.';
    expect(speakable(clean)).toBe(clean);
  });

  it('estimates a spoken duration that grows with length', () => {
    expect(spokenSeconds('one two three')).toBeGreaterThanOrEqual(3);
    expect(spokenSeconds('word '.repeat(60))).toBeGreaterThan(spokenSeconds('word '.repeat(10)));
  });
});
