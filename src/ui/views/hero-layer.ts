/* The one persistent wireframe gear (SPEC §10: the hero is owned by the shell).
 *
 * A single container element is handed to mountGearHero once. Views that show
 * the gear (boot, home) give the layer a slot element; the container docks
 * into that slot so it scrolls and reflows with the page. Between screens the
 * container lifts into a fixed app-level layer and travels (FLIP) from where
 * it was to the next slot, so boot → home reads as one continuous scene.
 * Other views hide it and pause rendering. */
import { h } from '../dom';
import * as motion from '../motion';
import { mountGearHero, type HeroHandle } from '../../viz';

export interface HeroLayer {
  /** The persistent hero container. */
  readonly el: HTMLElement;
  /** Show the gear in `slot`. glide: travel there from where it is now (when visible). */
  dock(slot: HTMLElement, opts?: { glide?: boolean; fadeIn?: boolean; duration?: number }): void;
  /** Before a screen leaves: hold the gear in the app layer at its current on-screen position. */
  lift(): void;
  /** Fade out and pause (views without the gear). */
  hide(): void;
  visible(): boolean;
  setSpeed(rpm: number): void;
  /** Remount with the current motion preference (after the setting changes). */
  refreshMotion(): void;
  /** Resolves when the gear's first frame has rendered (or immediately if it cannot mount). */
  ready(): Promise<void>;
  destroy(): void;
}

export interface HeroLayerOptions {
  driverTeeth: number;
  drivenTeeth: number;
  reducedMotion: () => boolean;
}

export function createHeroLayer(root: HTMLElement, opts: HeroLayerOptions): HeroLayer {
  const layer = h('div', { class: 'app-hero-layer', 'aria-hidden': 'true' });
  const el = h('div', { class: 'app-hero' });
  layer.append(el);
  root.append(layer);

  let handle: HeroHandle | null = null;
  let mounting = false;
  let failed = false;
  let generation = 0;
  let state: 'hidden' | 'floating' | 'docked' = 'hidden';
  let slot: HTMLElement | null = null;
  let flightToken = 0;
  let speed: number | null = null;
  let readyResolve: () => void = () => undefined;
  let readyPromise = new Promise<void>((r) => (readyResolve = r));

  layer.style.visibility = 'hidden';

  function cancelAnimations() {
    try {
      el.getAnimations?.().forEach((a) => a.cancel());
    } catch {
      /* ignore */
    }
  }

  function placeLayer(r: { left: number; top: number; width: number; height: number }) {
    layer.style.left = `${r.left}px`;
    layer.style.top = `${r.top}px`;
    layer.style.width = `${r.width}px`;
    layer.style.height = `${r.height}px`;
    layer.style.visibility = 'visible';
  }

  function ensureMounted() {
    if (handle || mounting || failed) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mounting = true;
    const gen = generation;
    let p: Promise<HeroHandle>;
    try {
      p = mountGearHero(el, { driverTeeth: opts.driverTeeth, drivenTeeth: opts.drivenTeeth, reducedMotion: opts.reducedMotion() });
    } catch (err) {
      p = Promise.reject(err);
    }
    p.then(
      (hh) => {
        mounting = false;
        if (gen !== generation) {
          safeCall(() => hh.destroy());
          return;
        }
        handle = hh;
        if (speed !== null) safeCall(() => hh.setSpeed(speed as number));
        if (state === 'hidden') safeCall(() => hh.pause());
        readyResolve();
      },
      (err) => {
        mounting = false;
        failed = true;
        if (typeof console !== 'undefined') console.warn('[torque] hero gear could not mount:', err);
        readyResolve();
      },
    );
  }

  /** Fade the gear in once its first frame exists (no flash of a half-drawn canvas). */
  function reveal(duration: number) {
    if (motion.reduced()) {
      el.style.opacity = '';
      return;
    }
    if (handle || failed) {
      void motion.fadeIn(el, { duration });
      return;
    }
    el.style.opacity = '0';
    const gen = generation;
    void readyPromise.then(() => {
      if (gen !== generation) return;
      el.style.opacity = '';
      if (state !== 'hidden') void motion.fadeIn(el, { duration });
    });
  }

  function settle() {
    if (!slot || !slot.isConnected) {
      hide();
      return;
    }
    const before = el.getBoundingClientRect();
    slot.append(el);
    state = 'docked';
    layer.style.visibility = 'hidden';
    const after = el.getBoundingClientRect();
    void motion.flip(el, before, after, { duration: 240, easing: motion.EASE_OUT });
  }

  function dock(target: HTMLElement, o: { glide?: boolean; fadeIn?: boolean; duration?: number } = {}) {
    const token = ++flightToken;
    const wasVisible = state !== 'hidden';
    const first = wasVisible ? el.getBoundingClientRect() : null;
    cancelAnimations();
    slot = target;
    target.classList.add('app-hero-slot');
    if (o.glide && first && first.width && !motion.reduced()) {
      const last = target.getBoundingClientRect();
      placeLayer(last);
      if (el.parentElement !== layer) layer.append(el);
      state = 'floating';
      void motion.flip(el, first, last, { duration: o.duration ?? 860, easing: motion.EASE_IN_OUT }).then(() => {
        if (token === flightToken && state === 'floating') settle();
      });
    } else {
      target.append(el);
      layer.style.visibility = 'hidden';
      state = 'docked';
      if (o.fadeIn || !wasVisible) reveal(o.fadeIn ? (o.duration ?? 1400) : 480);
    }
    if (handle) safeCall(() => handle?.resume());
    ensureMounted();
    if (!handle && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => ensureMounted());
  }

  function lift() {
    if (state !== 'docked') return;
    flightToken++;
    const r = el.getBoundingClientRect();
    cancelAnimations();
    placeLayer(r);
    layer.append(el);
    state = 'floating';
    slot = null;
  }

  function hide() {
    flightToken++;
    slot = null;
    if (state === 'hidden') return;
    if (state === 'docked') lift();
    state = 'hidden';
    if (handle) safeCall(() => handle?.pause());
    const token = flightToken;
    void motion.fadeOut(el, { duration: 200, distance: 0 }).then(() => {
      if (state !== 'hidden' || token !== flightToken) return;
      layer.style.visibility = 'hidden';
      cancelAnimations();
      el.style.opacity = '';
    });
  }

  return {
    el,
    dock,
    lift,
    hide,
    visible: () => state !== 'hidden',
    setSpeed(rpm: number) {
      speed = rpm;
      if (handle) safeCall(() => handle?.setSpeed(rpm));
    },
    refreshMotion() {
      generation++;
      if (handle) safeCall(() => handle?.destroy());
      handle = null;
      failed = false;
      mounting = false;
      readyPromise = new Promise<void>((r) => (readyResolve = r));
      if (state !== 'hidden') ensureMounted();
    },
    ready: () => readyPromise,
    destroy() {
      generation++;
      flightToken++;
      if (handle) safeCall(() => handle?.destroy());
      handle = null;
      layer.remove();
      el.remove();
    },
  };
}

function safeCall(fn: () => void) {
  try {
    fn();
  } catch {
    /* the hero must never take a screen down */
  }
}
