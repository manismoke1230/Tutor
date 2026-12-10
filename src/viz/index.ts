/* ════════════════════════════════════════════════════════════════════════════
 * Visualisation API (stable contract). Owned by the viz workstream.
 *
 * This file is a STUB so other modules can integrate before the real
 * renderers land. The viz owner replaces the internals and keeps the exports.
 * ════════════════════════════════════════════════════════════════════════════ */
import type { FigureSpec } from '../types';

export interface FigureOptions {
  /** 'hero' fills a large box; 'inline' sits in a lesson column; 'small' for hints/notebook. */
  size?: 'hero' | 'inline' | 'small';
  /** Draw strokes in on mount (default true; skipped under reduced motion). */
  drawIn?: boolean;
  /** Override motion preference (defaults to motion.reduced()). */
  reducedMotion?: boolean;
}

export interface FigureHandle {
  el: HTMLElement;
  /** Replay the draw-in animation. */
  replay(): void;
  /** Stop animations and remove listeners. Call when the view unmounts. */
  destroy(): void;
}

/** Render any FigureSpec into `container` (appends one element). */
export function mountFigure(container: HTMLElement, spec: FigureSpec, _opts: FigureOptions = {}): FigureHandle {
  const el = document.createElement('div');
  el.className = 'fig-stub';
  el.textContent = `[figure: ${spec.kind}]`;
  container.appendChild(el);
  return { el, replay() {}, destroy() { el.remove(); } };
}

export interface HeroHandle {
  /** Driver speed in RPM (visual only; scaled down to look calm). */
  setSpeed(rpm: number): void;
  pause(): void;
  resume(): void;
  destroy(): void;
}

/** The home-screen hero: a slowly turning white wireframe gear pair (three.js, lazy-loaded).
 *  Resolves after the first frame renders. Falls back to an SVG pair if WebGL is unavailable. */
export async function mountGearHero(container: HTMLElement, _opts: { driverTeeth: number; drivenTeeth: number; reducedMotion?: boolean }): Promise<HeroHandle> {
  const el = document.createElement('div');
  el.className = 'fig-stub';
  el.textContent = '[gear hero]';
  container.appendChild(el);
  return { setSpeed() {}, pause() {}, resume() {}, destroy() { el.remove(); } };
}

export interface HudHandle {
  el: SVGSVGElement;
  /** Play the boot sequence: rings and tick marks draw in, then a slow idle rotation. */
  play(): Promise<void>;
  /** Shorter version for later visits the same day. */
  playShort(): Promise<void>;
  destroy(): void;
}

/** HUD rings for the boot screen (SVG). Sized to fill `container`. */
export function mountHudRings(container: HTMLElement, _opts: { reducedMotion?: boolean } = {}): HudHandle {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  container.appendChild(el);
  return { el, play: async () => {}, playShort: async () => {}, destroy() { el.remove(); } };
}
