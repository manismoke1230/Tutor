/* TESTS ONLY: a session harness for jsdom tests. The real Store (in memory, no
 * remote), the mock content registry, a hand-driven clock and a silent voice.
 * Nothing in the app imports this file. */
import type { AppContext, ContentRegistry, SkillId, SkillState, Store, ViewName, Voice } from '../../types';
import { openStore } from '../../data/store';
import { MemoryStorage } from '../../data/local';
import { toLocalDate } from '../../engine/dates';
import { defaultSkillState } from '../../engine/mastery';
import { createMockContent } from '../../dev/session-mock';

export interface Clock {
  now(): Date;
  advance(ms: number): void;
}

export function createClock(startISO = '2026-12-10T17:00:00'): Clock {
  let t = new Date(startISO).getTime();
  return {
    now: () => new Date(t),
    advance: (ms) => {
      t += ms;
    },
  };
}

export interface Harness {
  ctx: AppContext;
  store: Store;
  content: ContentRegistry;
  clock: Clock;
  host: HTMLElement;
  navigated: ViewName[];
  spoken: string[];
  /** Store a skill state (merged over the current one). */
  seed(id: SkillId, patch: Partial<SkillState>): void;
  dispose(): void;
}

let seq = 0;

export function createHarness(opts: { content?: ContentRegistry; voice?: boolean } = {}): Harness {
  const clock = createClock();
  const content = opts.content ?? createMockContent();
  const handle = openStore({ namespace: `session-test-${++seq}` }, { storage: new MemoryStorage(), remote: null, now: clock.now, attachEvents: false });
  const store = handle.store;
  const navigated: ViewName[] = [];
  const spoken: string[] = [];
  let voiceOn = opts.voice ?? false;
  const voice: Voice = {
    available: true,
    enabled: () => voiceOn,
    setEnabled: (on) => {
      voiceOn = on;
    },
    setVoiceName: () => undefined,
    browserVoices: () => [],
    setBrowserVoice: () => undefined,
    onVoicesChanged: () => () => undefined,
    speak: async (text) => {
      spoken.push(text);
    },
    stop: () => undefined,
    onState: () => () => undefined,
  };
  const host = document.createElement('div');
  document.body.append(host);
  const ctx: AppContext = {
    root: host,
    store,
    content,
    voice,
    now: clock.now,
    today: () => toLocalDate(clock.now()),
    name: 'Robiel',
    navigate: (view) => void navigated.push(view),
    reducedMotion: () => true,
  };
  return {
    ctx,
    store,
    content,
    clock,
    host,
    navigated,
    spoken,
    seed: (id, patch) => {
      const base = store.getSkill(id) ?? defaultSkillState(id, 'ready', clock.now().toISOString());
      store.putSkill({ ...base, ...patch, skillId: id, updatedAt: clock.now().toISOString() });
    },
    dispose: () => {
      handle.dispose();
      host.remove();
    },
  };
}

/** The last element with this data-ss hook (screens fade out before they are removed). */
export function q<T extends Element = HTMLElement>(root: ParentNode, ss: string): T | null {
  const all = root.querySelectorAll<T>(`[data-ss="${ss}"]`);
  return all.length ? all[all.length - 1] : null;
}

export function click(root: ParentNode, ss: string): void {
  const el = q<HTMLElement>(root, ss);
  if (!el) throw new Error(`no [data-ss="${ss}"]`);
  el.click();
}

/** Type into the answer field (as the keyboard would) and press Enter in it. When the confidence
 *  tap appears, answer it (default "Sure"); pass `confidence: 'none'` to leave it waiting. */
export function submit(root: ParentNode, value: string, opts: { confidence?: 'sure' | 'guess' | 'none' } = {}): void {
  const input = q<HTMLInputElement>(root, 'input');
  if (!input) throw new Error('no answer field');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  tapConfidence(root, opts.confidence ?? 'sure');
}

/** Answer a waiting confidence tap ("Sure" / "Guessed"), if there is one. */
export function tapConfidence(root: ParentNode, confidence: 'sure' | 'guess' | 'none' = 'sure'): void {
  if (confidence === 'none') return;
  const b = q<HTMLButtonElement>(root, confidence);
  if (b && b.isConnected && b.closest('[data-phase="confidence"]')) b.click();
}

/** A keydown on `target` (default: the document body), as a user would press it. */
export function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): KeyboardEvent {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(ev);
  return ev;
}

/** Let screen swaps (time-capped fades) and microtasks finish. */
export async function settleUi(ms = 400): Promise<void> {
  await new Promise<void>((r) => setTimeout(r, ms));
}
