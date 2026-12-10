/* ════════════════════════════════════════════════════════════════════════════
 * Visualisation API (stable contract). Owned by the viz workstream.
 *
 *   mountFigure    every FigureSpec kind as a thin white SVG line drawing that
 *                  draws itself in (gear-lab is the one interactive figure)
 *   mountGearHero  the three.js wireframe gear pair (lazy chunk, SVG fallback)
 *   mountHudRings  the boot HUD bezel around the hero
 *
 * Gear geometry lives in ./gear-geometry (pure, unit-tested).
 * ════════════════════════════════════════════════════════════════════════════ */
import '../ui/styles/figures.css';
import type { FigureSpec } from '../types';
import { h } from '../ui/dom';
import { mountGearRow } from './figures/gears';
import { mountFractionTurn } from './figures/fraction-turn';
import { mountRatioBars, mountSplitBar } from './figures/bars';
import { mountGearLab } from './figures/gear-lab';
import { mountHud } from './hud';
import { mountHero } from './hero';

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

/** Render any FigureSpec into `container` (appends one element). Never throws. */
export function mountFigure(container: HTMLElement, spec: FigureSpec, _opts: FigureOptions = {}): FigureHandle {
  const opts = _opts;
  try {
    switch (spec.kind) {
      case 'gear-pair':
        return mountGearRow(
          container,
          {
            kind: 'gear-pair',
            teeth: [spec.driverTeeth, spec.drivenTeeth],
            names: spec.names,
            driverRpm: spec.driverRpm,
            labels: spec.labels !== false,
            highlightMesh: spec.highlightMesh === true,
            animate: spec.animate !== false,
          },
          opts,
        );
      case 'gear-train':
        return mountGearRow(
          container,
          {
            kind: 'gear-train',
            teeth: spec.teeth,
            names: spec.names,
            driverRpm: spec.driverRpm,
            labels: true,
            highlightMesh: false,
            animate: true,
          },
          opts,
        );
      case 'fraction-turn':
        return mountFractionTurn(container, spec, opts);
      case 'ratio-bars':
        return mountRatioBars(container, spec, opts);
      case 'split-bar':
        return mountSplitBar(container, spec, opts);
      case 'gear-lab':
        return mountGearLab(container, spec, opts);
      default:
        return emptyFigure(container, 'Figure');
    }
  } catch {
    return emptyFigure(container, 'Figure unavailable');
  }
}

function emptyFigure(container: HTMLElement, label: string): FigureHandle {
  const el = h('div', { class: 'fig fig--empty', role: 'img', 'aria-label': label });
  container.append(el);
  return { el, replay() {}, destroy: () => el.remove() };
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
  try {
    return await mountHero(container, _opts);
  } catch {
    return { setSpeed() {}, pause() {}, resume() {}, destroy() {} };
  }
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
  const hud = mountHud(container, _opts);
  container.append(hud.el);
  return hud;
}

export {
  centreDistance,
  drivenPhase,
  gearOutline,
  gearPath,
  pitchRadius,
  speedRatio,
  visualSpeed,
} from './gear-geometry';
