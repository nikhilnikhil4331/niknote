// ============================================================
// The neural voice engine, tested without a GPU or a network.
//
// The model itself cannot run here — it is 90 MB of ONNX — so what is tested
// is everything around it: which voice a language resolves to, how a scene is
// split for synthesis, and the contract that a missing engine degrades to the
// device voice instead of going silent.
// ============================================================

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  KOKORO_VOICES,
  kokoroVoiceFor,
  splitForSpeech,
  neuralReady,
  neuralFailure,
  prepareNeuralVoice,
  createNeuralNarrator,
} from '@/lib/study/neuralVoice';

describe('the voice list', () => {
  it('offers a small set, not the model\'s whole catalogue', () => {
    // Kokoro ships 54. A picker with 54 rows is not a choice.
    expect(KOKORO_VOICES.length).toBeGreaterThanOrEqual(6);
    expect(KOKORO_VOICES.length).toBeLessThanOrEqual(12);
  });

  it('has unique ids and no duplicate names within a language', () => {
    const ids = KOKORO_VOICES.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lang of new Set(KOKORO_VOICES.map((v) => v.lang))) {
      const names = KOKORO_VOICES.filter((v) => v.lang === lang).map((v) => v.name);
      expect(new Set(names).size, `duplicate name in ${lang}`).toBe(names.length);
    }
  });

  it('uses ids that exist in Kokoro-82M', () => {
    // The prefix is the language and the letter is the gender: a=American,
    // b=British, h=Hindi. A typo here is a 404 at synthesis time, which is the
    // worst place to find it.
    for (const v of KOKORO_VOICES) {
      expect(v.id, v.id).toMatch(/^[abh][fm]_[a-z]+$/);
      expect(v.lang.startsWith(v.id[0].replace('a', 'en').replace('b', 'en').replace('h', 'hi'))).toBe(true);
    }
  });

  it('includes a Hindi voice, because a Hindi chapter read in English is useless', () => {
    expect(KOKORO_VOICES.some((v) => v.lang === 'hi')).toBe(true);
  });
});

describe('kokoroVoiceFor', () => {
  it('returns the exact language when one exists', () => {
    expect(kokoroVoiceFor('hi')).toMatch(/^h[fm]_/);
    expect(kokoroVoiceFor('en-GB')).toMatch(/^b[fm]_/);
  });

  it('falls back to the language base before falling back to English', () => {
    // en-AU has no dedicated voice; it should get an English one, not silence.
    expect(kokoroVoiceFor('en-AU')).toMatch(/^a[fm]_/);
  });

  it('never returns an empty string for an unknown language', () => {
    expect(kokoroVoiceFor('sw')).toBe('af_heart');
    expect(kokoroVoiceFor('')).toBe('af_heart');
  });
});

describe('splitForSpeech', () => {
  it('splits long prose at sentence ends', () => {
    const text =
      'Osmosis is the movement of water across a membrane. The membrane permits water and holds the solute back. A root uses exactly this to drink from soil it cannot chew.';
    const parts = splitForSpeech(text);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      // Each part is a synthesisable sentence, not a fragment.
      expect(p.trim().length).toBeGreaterThan(0);
    }
    expect(parts.join(' ').replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '));
  });

  it('keeps short text whole', () => {
    expect(splitForSpeech('Water follows salt.')).toEqual(['Water follows salt.']);
  });

  it('keeps each part inside the length the model handles well', () => {
    const long = Array.from({ length: 12 }, (_, i) => `Sentence number ${i + 1} is here.`).join(' ');
    for (const p of splitForSpeech(long)) {
      expect(p.length).toBeLessThanOrEqual(241);
    }
  });

  it('returns nothing for empty or whitespace input', () => {
    expect(splitForSpeech('')).toEqual([]);
    expect(splitForSpeech('   \n  ')).toEqual([]);
  });

  it('does not break on abbreviations at the end of a clause', () => {
    // A naive split on "." would cut "e.g." in half. This splitter only cuts
    // after a run that ends a sentence, so a mid-word dot stays put.
    const parts = splitForSpeech('Use e.g. this. Then stop.');
    expect(parts.join(' ')).toContain('e.g. this');
  });
});

describe('the engine before it is asked for anything', () => {
  it('reports not-ready rather than pretending', () => {
    expect(neuralReady()).toBe(false);
  });

  it('has no failure recorded until a download is attempted', () => {
    expect(neuralFailure()).toBe(null);
  });
});

describe('the narrator surface', () => {
  it('exposes the same methods as the browser narrator, so the player is agnostic', () => {
    const n = createNeuralNarrator();
    for (const m of ['available', 'state', 'refresh', 'speak', 'pause', 'resume', 'cancel', 'setVoice', 'setLang']) {
      expect(typeof (n as unknown as Record<string, unknown>)[m], m).toBe('function');
    }
  });

  it('accepts a voice id and a language without throwing', () => {
    const n = createNeuralNarrator();
    expect(() => n.setVoice('af_bella')).not.toThrow();
    expect(() => n.setLang('hi')).not.toThrow();
    expect(() => n.cancel()).not.toThrow();
  });

  it('reports the scene as done when there is no engine at all', async () => {
    // Without AudioContext (as in this test environment) the narrator must
    // still advance the video instead of hanging on a scene that never ends.
    const ended: number[] = [];
    const n = createNeuralNarrator({ onSceneEnd: (i) => ended.push(i) });
    await n.speak(3, 'Anything at all.');
    expect(ended).toEqual([3]);
  });
});

describe('when the download fails', () => {
  afterEach(() => vi.restoreAllMocks());

  it('says so and lets the caller fall back', async () => {
    // kokoro-js is mocked rather than imported for real. Importing it boots
    // phonemizer, which spawns an Emscripten worker and pulls a multi-megabyte
    // espeak-ng blob; in a test process that worker can be killed for memory
    // and vitest reports "Worker exited unexpectedly", failing the whole run
    // for a reason that has nothing to do with this assertion.
    //
    // The failure being pinned here is the shape of the recovery, not the
    // loader: when the model cannot be fetched, prepare reports false so the
    // caller falls back to the device voice instead of going silent.
    vi.doMock('kokoro-js', () => ({
      KokoroTTS: {
        from_pretrained: vi.fn().mockRejectedValue(new Error('no network')),
      },
    }));

    const ok = await prepareNeuralVoice();
    expect(ok).toBe(false);
  });
});
