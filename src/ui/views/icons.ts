/* Thin-line icons and status shapes, drawn with s(). White strokes only. */
import { s } from '../dom';
import type { SkillStatus } from '../../types';

const base = (size: number, extra: Record<string, unknown> = {}) => ({
  class: 'app-icon',
  width: String(size),
  height: String(size),
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.4',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
  focusable: 'false',
  ...extra,
});

/** Speaker with sound waves (voice on) or a small cross (voice off). */
export function speakerIcon(on: boolean, size = 20): SVGSVGElement {
  return s(
    'svg',
    base(size),
    s('path', { d: 'M4.5 9.5h3l4.5-3.75v12.5L7.5 14.5h-3z' }),
    on
      ? [s('path', { d: 'M15.2 9.2a4 4 0 0 1 0 5.6' }), s('path', { d: 'M17.8 6.8a7.4 7.4 0 0 1 0 10.4' })]
      : [s('path', { d: 'M15.5 10l4 4' }), s('path', { d: 'M19.5 10l-4 4' })],
  );
}

/** A HUD reticle: ring with four ticks (the command bar on phone). */
export function reticleIcon(size = 20): SVGSVGElement {
  return s(
    'svg',
    base(size),
    s('circle', { cx: '12', cy: '12', r: '4.2' }),
    s('path', { d: 'M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3' }),
  );
}

export function chevronLeft(size = 18): SVGSVGElement {
  return s('svg', base(size), s('path', { d: 'M14.5 5.5L8 12l6.5 6.5' }));
}

export function chevronDown(size = 16): SVGSVGElement {
  return s('svg', base(size, { class: 'app-icon app-chevron' }), s('path', { d: 'M6 9.5l6 6 6-6' }));
}

export function arrowRight(size = 16): SVGSVGElement {
  return s('svg', base(size), s('path', { d: 'M5 12h13M13 6.5l5.5 5.5-5.5 5.5' }));
}

/** ○ ready · ◐ learning/confirming · ● solid · dashed ○ locked. */
export function statusShape(status: SkillStatus, size = 14): SVGSVGElement {
  const r = 6.25;
  const svg = s('svg', {
    class: `app-status app-status-${status}`,
    width: String(size),
    height: String(size),
    viewBox: '0 0 16 16',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  switch (status) {
    case 'solid':
      svg.append(s('circle', { cx: '8', cy: '8', r: String(r + 0.6), fill: 'currentColor' }));
      break;
    case 'learning':
    case 'confirming':
      svg.append(
        s('circle', { cx: '8', cy: '8', r: String(r), fill: 'none', stroke: 'currentColor', 'stroke-width': '1.2' }),
        s('path', { d: `M8 ${8 - r}a${r} ${r} 0 0 0 0 ${2 * r}z`, fill: 'currentColor' }),
      );
      break;
    case 'locked':
      svg.append(s('circle', { cx: '8', cy: '8', r: String(r), fill: 'none', stroke: 'currentColor', 'stroke-width': '1.1', 'stroke-dasharray': '1.6 2.2' }));
      break;
    default:
      svg.append(s('circle', { cx: '8', cy: '8', r: String(r), fill: 'none', stroke: 'currentColor', 'stroke-width': '1.2' }));
  }
  return svg;
}

/** Three small bars that move while the assistant speaks. */
export function speakingBars(): SVGSVGElement {
  return s(
    'svg',
    { class: 'app-bars', width: '14', height: '14', viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false' },
    s('rect', { class: 'app-bar', x: '1.5', y: '4', width: '2', height: '6', rx: '1', fill: 'currentColor' }),
    s('rect', { class: 'app-bar', x: '6', y: '2', width: '2', height: '10', rx: '1', fill: 'currentColor' }),
    s('rect', { class: 'app-bar', x: '10.5', y: '4', width: '2', height: '6', rx: '1', fill: 'currentColor' }),
  );
}
