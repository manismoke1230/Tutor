/* The assistant's voice.
 *
 *   • Inside a Claude artifact: the `tts` capability only. It resolves null on
 *     Safari, Firefox, the Claude mobile apps and some views (so the iPhone is
 *     text-only), and NEVER falls back to browser speech there: that would
 *     override the viewer's own choice.
 *   • Local dev (no window.claude): the browser's speechSynthesis, if any.
 *   • Every spoken line is also on screen (the caller's job); speak() never
 *     rejects and never blocks the UI. */
import type { TtsApi, TtsState } from '../platform/api';
import { capability, errorText, inArtifact } from '../platform/claude';
import type { Store, Voice, VoiceName } from '../types';

export const MAX_SPOKEN_CHARS = 2000;
/** How long speak() waits for a tts capability that has not answered yet. */
export const TTS_WAIT_MS = 4000;
const VOICE_NAMES: readonly VoiceName[] = ['glassy', 'rounded', 'airy', 'buttery'];

type VoiceState = 'speaking' | 'idle';

/** Collapse whitespace and cut to the platform limit at a word boundary (never inside a surrogate pair). */
export function prepareSpokenText(text: unknown): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_SPOKEN_CHARS) return clean;
  let cut = MAX_SPOKEN_CHARS;
  const space = clean.lastIndexOf(' ', MAX_SPOKEN_CHARS);
  if (space > MAX_SPOKEN_CHARS - 200) cut = space;
  const c = clean.charCodeAt(cut - 1);
  if (c >= 0xd800 && c <= 0xdbff) cut -= 1;
  return clean.slice(0, cut).trim();
}

function browserSpeech(): SpeechSynthesis | null {
  try {
    if (typeof window === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return null;
    return window.speechSynthesis ?? null;
  } catch {
    return null;
  }
}

export function createVoice(store: Store): Voice {
  const artifact = inArtifact();
  let tts: TtsApi | null = null;
  let ttsSettled = !artifact;
  /** not_granted / unavailable: hidden for the rest of this page load, never retried on our own. */
  let blocked = false;
  let state: VoiceState = 'idle';
  const listeners = new Set<(s: VoiceState) => void>();
  let finishLocal: (() => void) | null = null;

  const emit = (next: VoiceState, force = false): void => {
    if (next === state && !force) return;
    state = next;
    for (const cb of [...listeners]) {
      try {
        cb(next);
      } catch (err) {
        console.warn('[torque] voice listener failed', errorText(err));
      }
    }
  };

  const block = (): void => {
    if (blocked) return;
    blocked = true;
    // 'idle' also tells the UI to re-read `available` and hide the voice controls.
    emit('idle', true);
  };

  const ttsReady: Promise<TtsApi | null> = artifact
    ? capability<TtsApi>('tts').then((t) => {
        ttsSettled = true;
        if (!t || typeof t.speak !== 'function') return null;
        tts = t;
        try {
          t.onState((e) => {
            const s: TtsState | undefined = e?.state;
            if (s === 'idle') {
              if (e.reason === 'not_granted' || e.reason === 'unavailable') block();
              else emit('idle');
            } else if (s === 'starting' || s === 'speaking' || s === 'paused') {
              if (!blocked) emit('speaking');
            }
          });
        } catch (err) {
          console.warn('[torque] voice: could not follow speech state', errorText(err));
        }
        // Availability changed: let listeners re-read `available`.
        emit('idle', true);
        return t;
      })
    : Promise.resolve(null);

  const settings = () => store.getMeta().settings;
  const enabled = (): boolean => {
    try {
      return settings().voice !== false;
    } catch {
      return false;
    }
  };

  const handleTtsError = (err: unknown): void => {
    const code = err !== null && typeof err === 'object' ? (err as { code?: unknown }).code : undefined;
    switch (code) {
      case 'not_granted':
      case 'unavailable':
        block();
        return;
      case 'no_gesture': // no click/key press yet, or the viewer just stopped a reading
      case 'busy': // the platform is using the microphone or asking something
      case 'stopped': // replaced, stopped, hidden, …
      case 'rate_limited':
        return;
      case 'invalid_argument':
        console.warn('[torque] voice: the line was refused (invalid_argument)');
        return;
      default:
        // upstream_error or unknown: skip this line quietly.
        return;
    }
  };

  const speakWithTts = async (text: string): Promise<void> => {
    let t = tts;
    if (!t && !ttsSettled) {
      t = await new Promise<TtsApi | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), TTS_WAIT_MS);
        void ttsReady.then((v) => {
          clearTimeout(timer);
          resolve(v);
        });
      });
    }
    if (!t || blocked || !enabled()) return;
    const voiceName = settings().voiceName;
    try {
      await t.speak(text, { voice: VOICE_NAMES.includes(voiceName) ? voiceName : 'glassy', language: 'en' });
    } catch (err) {
      handleTtsError(err);
    }
  };

  const speakWithBrowser = (text: string): Promise<void> => {
    const synth = browserSpeech();
    if (!synth || blocked) return Promise.resolve();
    return new Promise<void>((resolve) => {
      finishLocal?.(); // a new line replaces the current one
      let done = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const finish = (): void => {
        if (done) return;
        done = true;
        if (timer !== null) clearTimeout(timer);
        if (finishLocal === finish) finishLocal = null;
        emit('idle');
        resolve();
      };
      finishLocal = finish;
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US';
        const voice = synth.getVoices().find((v) => /^en(-|_|$)/i.test(v.lang) && v.localService) ??
          synth.getVoices().find((v) => /^en(-|_|$)/i.test(v.lang));
        if (voice) u.voice = voice;
        u.onstart = () => {
          if (!done) emit('speaking');
        };
        u.onend = finish;
        u.onerror = finish;
        // Some engines never fire onend: never leave a caller waiting.
        timer = setTimeout(finish, 15_000 + text.length * 90);
        synth.speak(u);
        emit('speaking');
      } catch (err) {
        console.warn('[torque] voice: browser speech failed', errorText(err));
        finish();
      }
    });
  };

  const stop = (): void => {
    if (tts) {
      try {
        void tts.stop().catch(() => undefined);
      } catch {
        /* stop() may throw or reject: nothing to do */
      }
    }
    if (!artifact) {
      try {
        browserSpeech()?.cancel();
      } catch {
        /* ignore */
      }
      finishLocal?.();
    }
  };

  return {
    get available(): boolean {
      if (blocked) return false;
      if (artifact) return tts !== null;
      return browserSpeech() !== null;
    },
    enabled,
    setEnabled(on: boolean): void {
      try {
        const s = settings();
        if (s.voice !== on) store.setMeta({ settings: { ...s, voice: on === true } });
      } catch (err) {
        console.warn('[torque] voice: could not save the setting', errorText(err));
      }
      if (!on) stop();
    },
    setVoiceName(name: VoiceName): void {
      if (!VOICE_NAMES.includes(name)) return;
      try {
        const s = settings();
        if (s.voiceName !== name) store.setMeta({ settings: { ...s, voiceName: name } });
      } catch (err) {
        console.warn('[torque] voice: could not save the voice', errorText(err));
      }
    },
    async speak(text: string): Promise<void> {
      try {
        if (!enabled() || blocked) return;
        const line = prepareSpokenText(text);
        if (!line) return;
        if (artifact) await speakWithTts(line);
        else await speakWithBrowser(line);
      } catch (err) {
        console.warn('[torque] voice: speak failed', errorText(err));
      }
    },
    stop,
    onState(cb: (s: VoiceState) => void): () => void {
      if (typeof cb !== 'function') return () => {};
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
}
