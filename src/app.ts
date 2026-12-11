/* ════════════════════════════════════════════════════════════════════════════
 * Torque app shell: store + voice + context, visit bookkeeping, the unlock
 * pass, a plain-#name hash router with a quick screen glide, the one
 * persistent hero gear, the cursor light, and the global ⌘K / Ctrl K command
 * bar. Views mount via `mount(ctx, container, params) → unmount`.
 * ════════════════════════════════════════════════════════════════════════════ */
import type { AppContext, ContentRegistry, Greeting, SkillId, Store, ViewName, Voice } from './types';
import { WEEK1_SKILLS } from './types';
import { createStore } from './data/store';
import { createVoice } from './voice/voice';
import { content as defaultContent } from './content';
import { toLocalDate } from './engine/dates';
import { registerVisit, timeOfDay } from './engine/greetings';
import { refreshUnlocks } from './engine/mastery';
import { mountSession, type SessionParams } from './ui/session';
import { h } from './ui/dom';
import * as motion from './ui/motion';
import { createHeroLayer } from './ui/views/hero-layer';
import { appCommands, createCommandBar } from './ui/views/commandbar';
import { applyMotionPreference, registerShell, type ShellServices } from './ui/views/shell';
import * as derive from './ui/views/derive';
import * as bootView from './ui/views/boot';
import * as homeView from './ui/views/home';
import * as libraryView from './ui/views/library';
import * as notebookView from './ui/views/notebook';
import * as settingsView from './ui/views/settings';
import * as labView from './ui/views/lab';
import * as placementView from './ui/views/placement';
import * as progressView from './ui/views/progress';
import * as aleksView from './ui/views/aleks';

export interface StartOptions {
  /** Clock (dev previews and tests use a fixed one). */
  now?: () => Date;
  store?: Store;
  voice?: Voice;
  content?: ContentRegistry;
  /** Open the hash's view directly instead of booting first (dev previews and tests). */
  skipBoot?: boolean;
  /** Longest wait for store.ready before showing the app anyway (ms). */
  readyTimeoutMs?: number;
}

export interface AppHandle {
  ctx: AppContext;
  /** The view on screen now. */
  current(): ViewName | null;
  navigate(view: ViewName, params?: Record<string, string>): void;
  openCommandBar(): void;
  destroy(): void;
}

const VIEWS: readonly ViewName[] = ['boot', 'home', 'session', 'notebook', 'library', 'lab', 'settings', 'placement', 'progress', 'aleks'];
const HERO_VIEWS: readonly ViewName[] = ['boot', 'home'];

/** Map a location hash to a view. Unknown → home. #session never opens without in-app params
 *  (a cold load or a back-button step into #session goes home), and #boot only exists at startup. */
export function resolveRoute(hash: string, opts: { cold: boolean; hasParams?: boolean }): ViewName {
  const name = hash.replace(/^#\/?/, '').trim().toLowerCase();
  const view = (VIEWS as readonly string[]).includes(name) ? (name as ViewName) : 'home';
  if (view === 'session' && (opts.cold || !opts.hasParams)) return 'home';
  if (view === 'boot' && !opts.cold) return 'home';
  return view;
}

function toSessionParams(params: Record<string, string>, content: ContentRegistry): SessionParams {
  const ids: readonly string[] = derive.safe(() => (content.skills.length ? content.skills.map((s) => s.id) : WEEK1_SKILLS), WEEK1_SKILLS);
  const valid = (v: string | undefined): SkillId | undefined => (v && ids.includes(v) ? (v as SkillId) : undefined);
  const out: SessionParams = { mode: params.mode === 'short' ? 'short' : 'normal' };
  const lesson = valid(params.lesson);
  const practice = valid(params.practice);
  if (lesson) out.lessonSkill = lesson;
  if (practice) out.practiceSkill = practice;
  return out;
}

function scrollTop() {
  try {
    if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  } catch {
    /* ignore */
  }
}

export async function startApp(root: HTMLElement, opts: StartOptions = {}): Promise<AppHandle> {
  const clock = opts.now ?? (() => new Date());
  const store = opts.store ?? createStore();
  await Promise.race([
    Promise.resolve(store.ready).catch(() => undefined),
    new Promise<void>((r) => setTimeout(r, opts.readyTimeoutMs ?? 1500)),
  ]);
  const voice = opts.voice ?? createVoice(store);
  const content = opts.content ?? defaultContent;
  applyMotionPreference(derive.safe(() => store.getMeta().settings.motion, 'system'));

  root.replaceChildren();
  root.classList.add('app');
  // The router owns scroll position: every screen opens at its top, reloads included.
  try {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  } catch {
    /* ignore */
  }
  const stage = h('main', { class: 'app-stage', id: 'app-main' });
  const glowEl = h('div', { class: 'app-glow', 'aria-hidden': 'true' });
  root.append(stage, glowEl);

  let navigateImpl: (view: ViewName, params: Record<string, string>) => void = () => undefined;
  const ctx: AppContext = {
    root,
    store,
    content,
    voice,
    now: () => clock(),
    today: () => toLocalDate(clock()),
    name: 'Robiel',
    navigate: (view, params) => navigateImpl(view, params ?? {}),
    reducedMotion: () => motion.reduced(),
  };

  /* ── Visit bookkeeping and the unlock pass ──────────────────────────── */

  derive.safe(() => store.setMeta(registerVisit(store.getMeta(), clock())), undefined);
  // A tab left open past midnight counts the new day when it comes back into view.
  const onVisible = () => {
    if (destroyed || document.visibilityState !== 'visible') return;
    if (store.getMeta().lastVisit !== toLocalDate(clock())) derive.safe(() => store.setMeta(registerVisit(store.getMeta(), clock())), undefined);
  };
  document.addEventListener('visibilitychange', onVisible);

  let unlocking = false;
  const runUnlocks = () => {
    if (unlocking || !derive.contentReady(ctx)) return;
    unlocking = true;
    try {
      const states = content.skills.map((s) => store.getSkill(s.id));
      const res = refreshUnlocks(states, content.skills, clock().toISOString());
      for (const st of res?.changed ?? []) store.putSkill(st);
    } catch (err) {
      console.warn('[torque] unlock pass skipped:', err);
    } finally {
      unlocking = false;
    }
  };
  runUnlocks();

  /* ── Shell services ─────────────────────────────────────────────────── */

  const hero = createHeroLayer(root, { driverTeeth: 16, drivenTeeth: 32, reducedMotion: () => motion.reduced() });
  const light = motion.pointerLight(glowEl);
  const hoverFine = derive.safe(() => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches, false);

  let greetingCache: { key: string; g: Greeting } | null = null;
  const services: ShellServices = {
    hero,
    openCommandBar: () => bar.open(),
    greeting: () => {
      const day = ctx.today();
      const key = `${day}:${timeOfDay(clock())}`;
      if (greetingCache && greetingCache.key === key) return greetingCache.g;
      const g = derive.greeting(ctx);
      greetingCache = { key, g };
      derive.safe(() => store.setMeta({ lastGreetingId: g.id, lastGreetingDate: day }), undefined);
      return g;
    },
    greetingShown: false,
    briefing: () => {
      const { plan } = derive.homePlan(ctx);
      return derive.briefing(ctx, plan, derive.readouts(ctx, plan));
    },
    speakBriefing: () => {
      services.briefingRun++;
      const text = services.briefing().spoken;
      if (!text) return;
      try {
        voice.stop();
        // Called straight from the tap so audio is allowed; never awaited.
        void voice.speak(text).catch(() => undefined);
      } catch {
        /* voice is optional */
      }
    },
    briefingRun: 0,
    readoutsShown: false,
    setGlow: (on) => {
      if (on && hoverFine && !motion.reduced()) light.start();
      else light.stop();
    },
    applyMotion: (pref) => {
      applyMotionPreference(pref);
      hero.refreshMotion();
      if (motion.reduced()) light.stop();
    },
  };
  registerShell(ctx, services);
  const bar = createCommandBar(root, () => appCommands(ctx, services));

  /* ── Router ─────────────────────────────────────────────────────────── */

  interface Mounted {
    name: ViewName;
    el: HTMLElement;
    unmount: () => void;
  }
  let current: Mounted | null = null;
  let mounting = false;
  let destroyed = false;

  const fallback = (el: HTMLElement) => {
    const back = h('button', { class: 'btn', type: 'button', on: { click: () => ctx.navigate('home') } }, 'Back to home');
    el.replaceChildren(
      h(
        'div',
        { class: 'screen app-fallback' },
        h('div', { class: 'app-empty' }, h('p', { class: 'app-empty-title' }, "This screen didn't load."), h('p', { class: 'app-empty-text' }, 'Your progress is safe. Try again in a moment.'), back),
      ),
    );
  };

  const mountView = (name: ViewName, el: HTMLElement, params: Record<string, string>): (() => void) => {
    try {
      switch (name) {
        case 'boot':
          return bootView.mount(ctx, el, params);
        case 'home':
          return homeView.mount(ctx, el, params);
        case 'library':
          return libraryView.mount(ctx, el, params);
        case 'notebook':
          return notebookView.mount(ctx, el, params);
        case 'settings':
          return settingsView.mount(ctx, el, params);
        case 'lab':
          return labView.mount(ctx, el, params);
        case 'placement':
          return placementView.mount(ctx, el, params);
        case 'progress':
          return progressView.mount(ctx, el, params);
        case 'aleks':
          return aleksView.mount(ctx, el, params);
        case 'session':
          return mountSession(ctx, el, toSessionParams(params, content));
      }
    } catch (err) {
      console.error(`[torque] ${name} failed to mount:`, err);
      fallback(el);
    }
    return () => el.replaceChildren();
  };

  const pinInPlace = (el: HTMLElement, r: DOMRect = el.getBoundingClientRect()) => {
    el.classList.add('app-ghost');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('inert', '');
    Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  };

  const ghostOf = (el: HTMLElement): HTMLElement | null => {
    try {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const g = el.cloneNode(true) as HTMLElement;
      g.removeAttribute('data-view');
      g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      g.querySelectorAll('.app-hero').forEach((n) => n.remove());
      stage.append(g);
      pinInPlace(g, r);
      return g;
    } catch {
      return null;
    }
  };

  const show = (name: ViewName, params: Record<string, string>, initial = false) => {
    if (destroyed) return;
    if (bar.isOpen()) bar.close();
    hero.lift();
    const prev = current;
    const animate = !initial && !motion.reduced();
    let ghost: HTMLElement | null = null;
    let afterGlide: (() => void) | null = null;
    if (prev) {
      if (animate && prev.name === 'boot') {
        // Boot keeps running while it fades, so its rings never jump.
        pinInPlace(prev.el);
        ghost = prev.el;
        afterGlide = prev.unmount;
      } else {
        if (animate) ghost = ghostOf(prev.el);
        derive.safe(prev.unmount, undefined);
        prev.el.remove();
      }
    }
    const el = h('div', { class: 'app-screen', 'data-view': name });
    stage.append(el);
    root.dataset.view = name;
    scrollTop();
    const entry: Mounted = { name, el, unmount: () => undefined };
    current = entry;
    mounting = true;
    try {
      entry.unmount = mountView(name, el, params);
    } finally {
      mounting = false;
    }
    if (!HERO_VIEWS.includes(name)) hero.hide();
    if (name !== 'home') services.setGlow(false);
    const fromBoot = prev?.name === 'boot';
    const done = () => {
      ghost?.remove();
      if (afterGlide) derive.safe(afterGlide, undefined);
    };
    if (animate) void motion.glide(ghost, el, fromBoot ? { duration: 560, distance: 16 } : {}).then(done);
    else done();
    if (!initial && name !== 'boot' && name !== 'session') {
      const heading = el.querySelector<HTMLElement>('h1[tabindex="-1"]');
      try {
        heading?.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
  };

  const setHash = (view: ViewName, replace: boolean) => {
    const next = `#${view}`;
    if (location.hash === next) return;
    try {
      if (replace) history.replaceState(history.state, '', next);
      else history.pushState(history.state, '', next);
    } catch {
      try {
        if (replace) location.replace(next);
        else location.hash = view;
      } catch {
        /* routing still works in memory */
      }
    }
  };

  navigateImpl = (view, params) => {
    if (destroyed) return;
    if (mounting) {
      setTimeout(() => navigateImpl(view, params), 0);
      return;
    }
    const target: ViewName = (VIEWS as readonly string[]).includes(view) ? view : 'home';
    const from = current?.name;
    // Leaving boot or a session replaces the entry, so Back never lands on either.
    setHash(target, from === 'boot' || from === 'session' || target === 'boot');
    show(target, params);
  };

  const onHash = () => {
    if (destroyed) return;
    const raw = location.hash.replace(/^#/, '');
    if (current && raw === current.name) return;
    const view = resolveRoute(location.hash, { cold: false, hasParams: false });
    if (`#${view}` !== location.hash) setHash(view, true);
    if (current?.name === view) return;
    show(view, {});
  };
  window.addEventListener('hashchange', onHash);

  /* ── Global keys and store changes ──────────────────────────────────── */

  const onGlobalKey = (ev: KeyboardEvent) => {
    if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && (ev.key === 'k' || ev.key === 'K')) {
      ev.preventDefault();
      bar.toggle();
    }
  };
  window.addEventListener('keydown', onGlobalKey, true);

  const offStore = store.onChange(() => runUnlocks());

  /* ── First screen ───────────────────────────────────────────────────── */

  const first: ViewName = opts.skipBoot ? resolveRoute(location.hash, { cold: true }) : 'boot';
  setHash(first, true);
  show(first, {}, true);

  return {
    ctx,
    current: () => current?.name ?? null,
    navigate: (view, params) => ctx.navigate(view, params),
    openCommandBar: () => bar.open(),
    destroy() {
      destroyed = true;
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('keydown', onGlobalKey, true);
      derive.safe(offStore, undefined);
      bar.destroy();
      if (current) derive.safe(current.unmount, undefined);
      current = null;
      hero.destroy();
      light.stop();
      root.replaceChildren();
      root.classList.remove('app');
      delete root.dataset.view;
    },
  };
}
