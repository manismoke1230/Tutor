// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Figures, the HUD and the WebGL hero are the viz workstream's; here they are quiet stand-ins.
vi.mock('./viz', async (importOriginal) => {
  const real = await importOriginal<typeof import('./viz')>();
  return {
    ...real,
    mountGearHero: async () => ({ setSpeed() {}, pause() {}, resume() {}, destroy() {} }),
    mountHudRings: (container: HTMLElement) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      container.append(el);
      return { el, play: async () => undefined, playShort: async () => undefined, destroy: () => el.remove() };
    },
    mountFigure: (container: HTMLElement) => {
      const el = document.createElement('div');
      container.append(el);
      return { el, replay() {}, destroy: () => el.remove() };
    },
  };
});

// The practice session is another workstream's screen.
vi.mock('./ui/session', () => ({
  mountSession: (_ctx: unknown, container: HTMLElement, params: Record<string, unknown>) => {
    const el = document.createElement('div');
    el.className = 'fake-session';
    el.dataset.params = JSON.stringify(params);
    container.append(el);
    return () => el.remove();
  },
}));

import type { ContentRegistry } from './types';
import { resolveRoute, startApp, type AppHandle } from './app';
import { createFakeVoice, createMemoryStore, devSeed, type DevState, type FakeVoice, type MemoryStore } from './ui/views/testkit';

const wait = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

async function until(check: () => boolean, ms = 1500): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error('timed out waiting');
    await wait(10);
  }
}

describe('resolveRoute', () => {
  it('sends unknown and empty hashes home', () => {
    expect(resolveRoute('#nowhere', { cold: true })).toBe('home');
    expect(resolveRoute('', { cold: true })).toBe('home');
    expect(resolveRoute('#', { cold: false })).toBe('home');
  });

  it('never opens a session cold or without parameters', () => {
    expect(resolveRoute('#session', { cold: true, hasParams: true })).toBe('home');
    expect(resolveRoute('#session', { cold: false, hasParams: false })).toBe('home');
    expect(resolveRoute('#session', { cold: false, hasParams: true })).toBe('session');
  });

  it('opens known screens, tolerating case and a leading slash', () => {
    expect(resolveRoute('#library', { cold: true })).toBe('library');
    expect(resolveRoute('#/Notebook', { cold: false })).toBe('notebook');
    expect(resolveRoute('#lab', { cold: false })).toBe('lab');
    expect(resolveRoute('#settings', { cold: true })).toBe('settings');
  });

  it('only boots on a cold start', () => {
    expect(resolveRoute('#boot', { cold: true })).toBe('boot');
    expect(resolveRoute('#boot', { cold: false })).toBe('home');
  });
});

describe('startApp', () => {
  let root: HTMLElement;
  let app: AppHandle | null = null;
  let store: MemoryStore;
  let voice: FakeVoice;

  async function start(hash: string, opts: { state?: DevState; briefed?: boolean; skipBoot?: boolean } = {}) {
    const { seed, now } = devSeed(opts.state ?? 'evening', opts.briefed ?? true);
    seed.meta = { ...seed.meta, settings: { voice: true, voiceName: 'glassy', motion: 'reduced' } };
    store = createMemoryStore(seed, () => now);
    voice = createFakeVoice(store, { latencyMs: 0, charsPerSecond: 1000 });
    history.replaceState(null, '', `/${hash}`);
    app = await startApp(root, { store, voice, now: () => now, skipBoot: opts.skipBoot ?? true, readyTimeoutMs: 50 });
    return app;
  }

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
  });

  afterEach(() => {
    app?.destroy();
    app = null;
    document.body.replaceChildren();
    delete document.body.dataset.overlay;
    delete document.documentElement.dataset.motion;
    history.replaceState(null, '', '/');
    vi.restoreAllMocks();
  });

  it('routes an unknown hash home', async () => {
    const a = await start('#nowhere');
    expect(a.current()).toBe('home');
    expect(location.hash).toBe('#home');
    expect(root.dataset.view).toBe('home');
    expect(root.querySelector('.app-screen[data-view="home"]')).not.toBeNull();
  });

  it('opens #session cold as home', async () => {
    const a = await start('#session');
    expect(a.current()).toBe('home');
    expect(location.hash).toBe('#home');
    expect(root.querySelector('.fake-session')).toBeNull();
  });

  it('opens a known screen directly, then follows hash changes', async () => {
    const a = await start('#library');
    expect(a.current()).toBe('library');

    location.hash = '#notebook';
    await until(() => a.current() === 'notebook');

    location.hash = '#nonsense';
    await until(() => a.current() === 'home');
    expect(location.hash).toBe('#home');

    // A typed #session (no parameters) is not a way into a session.
    location.hash = '#session';
    await until(() => location.hash === '#home');
    expect(a.current()).toBe('home');
    expect(root.querySelector('.fake-session')).toBeNull();
  });

  it('starts a session from the app with its parameters, and leaving it replaces the entry', async () => {
    const a = await start('#home');
    a.navigate('session', { mode: 'short' });
    expect(a.current()).toBe('session');
    expect(location.hash).toBe('#session');
    expect(JSON.parse(root.querySelector<HTMLElement>('.fake-session')?.dataset.params ?? '{}')).toEqual({ mode: 'short' });
    const length = history.length;
    a.navigate('home');
    expect(a.current()).toBe('home');
    expect(location.hash).toBe('#home');
    expect(history.length).toBe(length);
  });

  it('first open of the day: the boot waits for a tap, then briefs and goes home', async () => {
    const a = await start('', { state: 'first', briefed: false, skipBoot: false });
    expect(a.current()).toBe('boot');
    const begin = root.querySelector<HTMLButtonElement>('.boot-begin');
    expect(begin).not.toBeNull();
    expect(root.textContent).toContain('Tap to begin');
    expect(store.getMeta().lastBriefingDate).toBeUndefined();

    await wait(260);
    begin?.click();
    expect(store.getMeta().lastBriefingDate).toBe('2026-12-10');
    expect(voice.spoken).toHaveLength(1);
    expect(voice.spoken[0].length).toBeGreaterThan(10);
    await until(() => a.current() === 'home');
    expect(location.hash).toBe('#home');
  });

  it('Enter on home starts the session, but not while the command bar is open', async () => {
    const a = await start('#home');
    a.openCommandBar();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(a.current()).toBe('home');
    document.querySelector('.cmd-backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.body.dataset.overlay).toBeUndefined();

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await until(() => a.current() === 'session');
    expect(JSON.parse(root.querySelector<HTMLElement>('.fake-session')?.dataset.params ?? '{}')).toEqual({ mode: 'normal' });
  });

  it('late at night, Start means the short day', async () => {
    const a = await start('#home', { state: 'late' });
    expect(root.querySelector('.home-start')?.textContent).toContain('Start short day');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await until(() => a.current() === 'session');
    expect(JSON.parse(root.querySelector<HTMLElement>('.fake-session')?.dataset.params ?? '{}')).toEqual({ mode: 'short' });
  });

  it('later opens the same day go straight home', async () => {
    const a = await start('', { state: 'evening', briefed: true, skipBoot: false });
    await until(() => a.current() === 'home');
    expect(voice.spoken).toHaveLength(0);
  });

  it('Ctrl K opens the command bar with the overlay flag; Escape closes it', async () => {
    const a = await start('#home');
    const open = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(open);
    expect(open.defaultPrevented).toBe(true);
    expect(document.querySelector('.cmd')).not.toBeNull();
    expect(document.body.dataset.overlay).toBe('open');

    const labels = Array.from(document.querySelectorAll('.cmd-item .cmd-label')).map((n) => n.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Start session', 'Short day', 'Library', 'Mistakes notebook', 'Home', 'Gear lab', 'Replay briefing', 'Settings']));
    expect(labels.some((l) => l?.startsWith('Lesson: '))).toBe(true);

    const input = document.querySelector<HTMLInputElement>('.cmd-input') as HTMLInputElement;
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    input.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    expect(document.querySelector('.cmd')).toBeNull();
    expect(document.body.dataset.overlay).toBeUndefined();
    expect(a.current()).toBe('home');
  });

  it('runs a command from the bar', async () => {
    const a = await start('#home');
    a.openCommandBar();
    const input = document.querySelector<HTMLInputElement>('.cmd-input') as HTMLInputElement;
    input.value = 'gear lab';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await until(() => a.current() === 'lab');
    expect(location.hash).toBe('#lab');
    expect(document.body.dataset.overlay).toBeUndefined();
  });

  it('keeps working when the content has no skills yet', async () => {
    const { seed, now } = devSeed('evening');
    seed.meta = { ...seed.meta, settings: { voice: true, voiceName: 'glassy', motion: 'reduced' } };
    store = createMemoryStore(seed, () => now);
    voice = createFakeVoice(store);
    history.replaceState(null, '', '/#home');
    const missing = (): never => {
      throw new Error('content is still loading');
    };
    const empty: ContentRegistry = {
      weeks: [],
      week: missing,
      skills: [],
      skill: missing,
      lessons: [],
      lesson: missing,
      lessonForSkill: missing,
      templates: [],
      template: missing,
      mistakes: [],
      mistake: missing,
    };
    app = await startApp(root, { store, voice, now: () => now, skipBoot: true, content: empty, readyTimeoutMs: 50 });
    expect(app.current()).toBe('home');
    expect(root.textContent).toContain('Lessons are loading');
    app.navigate('library');
    expect(app.current()).toBe('library');
    expect(root.querySelector('.app-fallback')).toBeNull();
  });
});
