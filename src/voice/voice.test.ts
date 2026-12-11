// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TtsApi, TtsSpeakOptions, TtsState } from '../platform/api';
import { capability } from '../platform/claude';
import { type FakeClaude, installFakeClaude } from '../platform/testing/fake-claude';
import { MemoryStorage } from '../data/local';
import { openStore, type StoreHandle } from '../data/store';
import type { Store } from '../types';
import { createVoice, MAX_SPOKEN_CHARS, prepareSpokenText, TTS_WAIT_MS, pickBrowserVoice, voiceRegion } from './voice';

type StateEvent = { state: TtsState; reason?: string };

/** Claude's tts capability: records calls, fails on demand, reports states like the platform. */
class FakeTts implements TtsApi {
  readonly calls: Array<{ text: string; options: TtsSpeakOptions | undefined }> = [];
  stops = 0;
  stopFails = false;
  private readonly failures: Array<{ code: string }> = [];
  private readonly handlers = new Set<(e: StateEvent) => void>();

  failNext(code: string): void {
    this.failures.push({ code });
  }

  speak(text: string, options?: TtsSpeakOptions): Promise<{ playedMs: number }> {
    this.calls.push({ text, options });
    const failure = this.failures.shift();
    if (failure) return Promise.reject(failure);
    this.fire({ state: 'starting' });
    this.fire({ state: 'speaking' });
    return Promise.resolve().then(() => {
      this.fire({ state: 'idle', reason: 'ended' });
      return { playedMs: 1200 };
    });
  }

  stop(): Promise<void> {
    this.stops++;
    return this.stopFails ? Promise.reject({ code: 'unavailable', message: 'stop failed' }) : Promise.resolve();
  }

  onState(handler: (e: StateEvent) => void): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  fire(e: StateEvent): void {
    for (const h of [...this.handlers]) h(e);
  }
}

/** Browser speech (jsdom has none). */
class FakeUtterance {
  lang = '';
  voice: { lang: string; name: string; localService: boolean } | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

function installSpeech(opts: { autoEnd?: boolean } = {}) {
  const spoken: FakeUtterance[] = [];
  const synth = {
    cancel: vi.fn(),
    getVoices: () => [
      { lang: 'fr-FR', name: 'Amélie', localService: true },
      { lang: 'en-GB', name: 'Remote English', localService: false },
      { lang: 'en-US', name: 'Samantha', localService: true },
    ],
    speak: vi.fn((u: FakeUtterance) => {
      spoken.push(u);
      u.onstart?.();
      if (opts.autoEnd !== false) queueMicrotask(() => u.onend?.());
    }),
  };
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('speechSynthesis', synth);
  return { synth, spoken };
}

const handles: StoreHandle[] = [];
let fake: FakeClaude | null = null;

function testStore(): Store {
  const h = openStore({}, { storage: new MemoryStorage(), remote: null, attachEvents: false });
  handles.push(h);
  return h.store;
}

/** Resolves after the voice has seen the tts capability (its handler was attached first). */
const ttsSettled = async (): Promise<void> => {
  await capability('tts');
};

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const h of handles.splice(0)) h.dispose();
  fake?.uninstall();
  fake = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('prepareSpokenText', () => {
  it('collapses whitespace and trims', () => {
    expect(prepareSpokenText('  Hello,\n\n   world \t ')).toBe('Hello, world');
    expect(prepareSpokenText(null)).toBe('');
    expect(prepareSpokenText(undefined)).toBe('');
  });

  it('cuts long text at a word boundary within the platform limit', () => {
    const line = prepareSpokenText('gear '.repeat(600));
    expect(line.length).toBeLessThanOrEqual(MAX_SPOKEN_CHARS);
    expect(line.length).toBeGreaterThan(MAX_SPOKEN_CHARS - 200);
    expect(line.endsWith('gear')).toBe(true);
  });

  it('never splits a surrogate pair', () => {
    const line = prepareSpokenText(`${'a'.repeat(MAX_SPOKEN_CHARS - 1)}😀${'b'.repeat(50)}`);
    expect(line).toBe('a'.repeat(MAX_SPOKEN_CHARS - 1));
  });
});

describe('outside an artifact (local dev)', () => {
  it('is unavailable without a speech engine, and speak() resolves quietly', async () => {
    const voice = createVoice(testStore());
    const states: string[] = [];
    voice.onState((s) => states.push(s));
    expect(voice.available).toBe(false);
    await expect(voice.speak('Hello')).resolves.toBeUndefined();
    expect(states).toEqual([]);
  });

  it('uses browser speech with an English voice and reports speaking → idle', async () => {
    const { synth, spoken } = installSpeech();
    const voice = createVoice(testStore());
    const states: string[] = [];
    voice.onState((s) => states.push(s));
    expect(voice.available).toBe(true);
    await voice.speak('  Read   this ');
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(spoken[0]?.text).toBe('Read this');
    expect(spoken[0]?.lang).toBe('en-GB'); // a British voice first, as inside Claude
    expect(spoken[0]?.voice?.name).toBe('Remote English');
    expect(states).toEqual(['speaking', 'idle']);
  });

  it('never leaves a caller waiting when the engine never ends a line', async () => {
    vi.useFakeTimers();
    installSpeech({ autoEnd: false });
    const voice = createVoice(testStore());
    let done = false;
    void voice.speak('A line that never ends').then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(done).toBe(true);
  });

  it('stop() cancels and settles the current line; a disabled voice stays silent', async () => {
    const { synth } = installSpeech({ autoEnd: false });
    const store = testStore();
    const voice = createVoice(store);
    const p = voice.speak('Long explanation');
    voice.stop();
    await expect(p).resolves.toBeUndefined();
    expect(synth.cancel).toHaveBeenCalled();
    voice.setEnabled(false);
    await voice.speak('Muted');
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(store.getMeta().settings.voice).toBe(false);
  });
});

describe('inside an artifact', () => {
  it('is unavailable when tts resolves null, and never falls back to browser speech', async () => {
    const { synth } = installSpeech();
    fake = installFakeClaude({});
    const voice = createVoice(testStore());
    expect(voice.available).toBe(false);
    await ttsSettled();
    expect(voice.available).toBe(false);
    await expect(voice.speak('Hello')).resolves.toBeUndefined();
    voice.stop();
    voice.setEnabled(false);
    expect(synth.speak).not.toHaveBeenCalled();
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(fake.calls).toEqual(['tts']);
  });

  it('speaks through tts with the chosen voice, in English, within 2,000 characters', async () => {
    const tts = new FakeTts();
    fake = installFakeClaude({ tts });
    const store = testStore();
    const voice = createVoice(store);
    const states: string[] = [];
    voice.onState((s) => states.push(s));
    await ttsSettled();
    expect(voice.available).toBe(true);
    expect(states).toEqual(['idle']); // availability changed: re-read `available`

    await voice.speak('Torque   is rotational force.');
    expect(tts.calls[0]).toEqual({ text: 'Torque is rotational force.', options: { voice: 'glassy', language: 'en' } });

    voice.setVoiceName('airy');
    voice.setVoiceName('robotic' as never); // not a platform voice: ignored
    expect(store.getMeta().settings.voiceName).toBe('airy');
    await voice.speak('x'.repeat(5000));
    expect(tts.calls[1]?.options).toEqual({ voice: 'airy', language: 'en' });
    expect(tts.calls[1]?.text.length).toBe(MAX_SPOKEN_CHARS);
  });

  it('swallows every soft rejection and keeps the voice available', async () => {
    const tts = new FakeTts();
    fake = installFakeClaude({ tts });
    const voice = createVoice(testStore());
    await ttsSettled();
    const codes = ['no_gesture', 'busy', 'stopped', 'rate_limited', 'upstream_error', 'invalid_argument', 'something_new'];
    for (const code of codes) {
      tts.failNext(code);
      await expect(voice.speak(`line for ${code}`)).resolves.toBeUndefined();
      expect(voice.available).toBe(true);
    }
    await voice.speak('still talking');
    expect(tts.calls).toHaveLength(codes.length + 1);
  });

  it.each(['not_granted', 'unavailable'])('goes quiet for good after %s', async (code) => {
    const { synth } = installSpeech();
    const tts = new FakeTts();
    fake = installFakeClaude({ tts });
    const voice = createVoice(testStore());
    await ttsSettled();
    const states: string[] = [];
    voice.onState((s) => states.push(s));
    tts.failNext(code);
    await expect(voice.speak('Hello')).resolves.toBeUndefined();
    expect(voice.available).toBe(false);
    expect(states).toEqual(['idle']);
    await voice.speak('Again');
    expect(tts.calls).toHaveLength(1);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('also goes quiet when the platform reports idle with reason not_granted', async () => {
    const tts = new FakeTts();
    fake = installFakeClaude({ tts });
    const voice = createVoice(testStore());
    await ttsSettled();
    tts.fire({ state: 'idle', reason: 'not_granted' });
    expect(voice.available).toBe(false);
    await voice.speak('Hello');
    expect(tts.calls).toHaveLength(0);
  });

  it('maps platform states to speaking/idle without repeats, and unsubscribes', async () => {
    const tts = new FakeTts();
    fake = installFakeClaude({ tts });
    const voice = createVoice(testStore());
    await ttsSettled();
    const states: string[] = [];
    const off = voice.onState((s) => states.push(s));
    tts.fire({ state: 'starting' });
    tts.fire({ state: 'speaking' });
    tts.fire({ state: 'paused' });
    tts.fire({ state: 'idle', reason: 'ended' });
    tts.fire({ state: 'idle', reason: 'stopped' });
    expect(states).toEqual(['speaking', 'idle']);
    off();
    tts.fire({ state: 'speaking' });
    expect(states).toEqual(['speaking', 'idle']);
  });

  it('respects the enabled setting; turning it off persists and stops (stop rejections swallowed)', async () => {
    const tts = new FakeTts();
    tts.stopFails = true;
    fake = installFakeClaude({ tts });
    const store = testStore();
    const voice = createVoice(store);
    await ttsSettled();
    expect(voice.enabled()).toBe(true);
    voice.setEnabled(false);
    expect(voice.enabled()).toBe(false);
    expect(store.getMeta().settings).toMatchObject({ voice: false, voiceName: 'glassy', motion: 'system' });
    expect(tts.stops).toBe(1);
    await voice.speak('Muted');
    expect(tts.calls).toHaveLength(0);
    voice.setEnabled(true);
    await voice.speak('Back');
    expect(tts.calls).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 0)); // a stray rejection would fail the run here
  });

  it('waits briefly for a tts capability that answers late', async () => {
    vi.useFakeTimers();
    const tts = new FakeTts();
    fake = installFakeClaude({ tts }, { delays: { tts: 1500 } });
    const voice = createVoice(testStore());
    expect(voice.available).toBe(false);
    let done = false;
    void voice.speak('First line').then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(1600);
    expect(done).toBe(true);
    expect(tts.calls.map((c) => c.text)).toEqual(['First line']);
    expect(voice.available).toBe(true);
  });

  it('skips the line after the wait when tts is slower than that, and lights up later', async () => {
    vi.useFakeTimers();
    const tts = new FakeTts();
    fake = installFakeClaude({ tts }, { delays: { tts: 30_000 } });
    const voice = createVoice(testStore());
    let done = false;
    void voice.speak('Too early').then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(TTS_WAIT_MS + 10);
    expect(done).toBe(true);
    expect(tts.calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(voice.available).toBe(true);
    await voice.speak('Now');
    expect(tts.calls).toHaveLength(1);
  });

  it('never rejects, even when the store fails', async () => {
    const tts = new FakeTts();
    fake = installFakeClaude({ tts });
    const broken = {
      getMeta: () => {
        throw new Error('storage exploded');
      },
      setMeta: () => {
        throw new Error('storage exploded');
      },
    } as unknown as Store;
    const voice = createVoice(broken);
    await ttsSettled();
    expect(voice.enabled()).toBe(false);
    await expect(voice.speak('Hello')).resolves.toBeUndefined();
    expect(() => voice.setEnabled(true)).not.toThrow();
    expect(() => voice.setVoiceName('airy')).not.toThrow();
  });
});

describe('pickBrowserVoice', () => {
  const v = (name: string, lang = 'en-US', localService = true) => ({ name, lang, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;
  it("defaults to a British woman's voice, as inside Claude", () => {
    const mac = [v('Zarvox'), v('Fred'), v('Samantha'), v('Daniel', 'en-GB'), v('Kate', 'en-GB'), v('Thomas', 'fr-FR')];
    expect(pickBrowserVoice(mac)?.name).toBe('Kate');
    const chrome = [v('Google US English', 'en-US', false), v('Google UK English Male', 'en-GB', false), v('Google UK English Female', 'en-GB', false)];
    expect(pickBrowserVoice(chrome)?.name).toBe('Google UK English Female');
    const edge = [v('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false), v('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB', false)];
    expect(pickBrowserVoice(edge)?.name).toContain('Sonia');
  });
  it('uses the chosen voice when this device has it, else falls back', () => {
    const voices = [v('Samantha'), v('Serena (Premium)', 'en-GB')];
    expect(pickBrowserVoice(voices, 'Samantha')?.name).toBe('Samantha');
    expect(pickBrowserVoice(voices, 'Not here')?.name).toBe('Serena (Premium)');
  });
  it('returns null with no English voice, and names regions', () => {
    expect(pickBrowserVoice([v('Thomas', 'fr-FR')])).toBeNull();
    expect(voiceRegion(v('Kate', 'en-GB'))).toBe('British');
    expect(voiceRegion(v('Karen', 'en-AU'))).toBe('Australian');
  });
});
