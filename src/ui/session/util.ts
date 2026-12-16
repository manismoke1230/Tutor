/* Small helpers shared by the session views. */
import type { AnswerSpec, ContextId, FigureSpec } from '../../types';
import { h, s } from '../dom';
import * as motion from '../motion';
import { mountFigure, type FigureHandle, type FigureOptions } from '../../viz';

/** Mount a figure; a broken renderer never takes the session down. */
export function safeFigure(container: HTMLElement, spec: FigureSpec, opts: FigureOptions = {}): FigureHandle | null {
  try {
    return mountFigure(container, spec, opts);
  } catch (err) {
    console.warn('[session] figure failed', spec.kind, err);
    container.replaceChildren();
    return null;
  }
}

/** A catalogue caption for a problem figure, e.g. "Fig. 1 · 10T driving 25T". Never contains an answer. */
export function figureCaption(spec: FigureSpec, n = 1): string {
  const fig = `Fig. ${n}`;
  switch (spec.kind) {
    case 'gear-pair': {
      const names = spec.names ? ` · ${spec.names[0]} to ${spec.names[1]}` : '';
      return `${fig} · ${spec.driverTeeth}T driving ${spec.drivenTeeth}T${names}`;
    }
    case 'gear-train':
      return `${fig} · ${spec.teeth.map((t) => `${t}T`).join(' → ')}`;
    case 'fraction-turn':
      return `${fig} · ${spec.teeth}-tooth gear${spec.name ? ` · ${spec.name}` : ''}`;
    case 'ratio-bars':
      return `${fig} · ${spec.labelA} and ${spec.labelB}`;
    case 'split-bar':
      return `${fig} · ${spec.total}${spec.unit ? ` ${spec.unit}` : ''} in ${spec.parts} equal parts`;
    case 'gear-lab':
      return `${fig} · Gear lab`;
    default:
      return `${fig} · ${FIGURE_NAMES[spec.kind] ?? 'Diagram'}`;
  }
}

/** Plain names for the weeks 2–12 figures (a template's own `caption` wins when it has one). */
const FIGURE_NAMES: Partial<Record<FigureSpec['kind'], string>> = {
  'fraction-bars': 'Fraction bars',
  'number-line': 'Number line',
  'coord-plane': 'Coordinate plane',
  'right-triangle': 'Right triangle',
  circle: 'Wheel',
  cylinder: 'Engine cylinder in section',
  'unit-chain': 'Conversion chain',
  balance: 'Balance',
  vector: 'Force and its parts',
  'powers-of-ten': 'Powers of ten',
  table: 'Table',
  'similar-triangles': 'Similar triangles',
  crank: 'Crank and piston',
  'percent-bar': 'Percent bar',
};

export function contextLabel(c: ContextId | undefined): string {
  return c ? c.toUpperCase() : '';
}

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/** 3 → "Three" (capitalised) or "three". */
export function numberWord(n: number, capital = true): string {
  const w = WORDS[n] ?? String(n);
  return capital ? w : w.toLowerCase();
}

/** A thin check line that draws itself in. */
export function checkMark(className = 'ss-check'): SVGSVGElement {
  return s(
    'svg',
    { class: className, viewBox: '0 0 28 28', 'aria-hidden': 'true', focusable: 'false' },
    s('polyline', { points: '5 14.5 11.5 21 23.5 7.5', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  );
}

/** A drawing-sheet scale rule with ticks (an ornament for calm moments). */
export function scaleRule(className = 'ss-rule'): SVGSVGElement {
  const ticks = [];
  for (let i = 0; i <= 10; i++) {
    const x = 1 + i * 23.8;
    const tall = i % 5 === 0;
    ticks.push(s('line', { x1: x, y1: tall ? 2 : 6, x2: x, y2: 12 }));
  }
  return s(
    'svg',
    { class: className, viewBox: '0 0 240 14', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' },
    s('line', { x1: 1, y1: 12, x2: 239, y2: 12 }),
    ...ticks,
  );
}

/** <kbd> key hint, hidden on touch devices by CSS. */
export function kbd(text: string): HTMLElement {
  return h('kbd', { class: 'ss-kbd', 'aria-hidden': 'true' }, text);
}

export interface ButtonOpts {
  kind?: 'primary' | 'quiet' | 'plain';
  key?: string;
  ss?: string;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

/** A pill button with spring press feedback and an optional key hint. */
export function button(label: string, onClick: () => void, opts: ButtonOpts = {}): HTMLButtonElement {
  const kind = opts.kind === 'primary' ? ' btn-primary' : opts.kind === 'quiet' ? ' btn-quiet' : '';
  const el = h(
    'button',
    {
      type: 'button',
      class: `btn${kind}${opts.className ? ` ${opts.className}` : ''}`,
      'data-ss': opts.ss,
      'aria-label': opts.ariaLabel,
      disabled: opts.disabled,
      on: { click: () => onClick() },
    },
    h('span', null, label),
    opts.key ? kbd(opts.key) : null,
  );
  motion.press(el);
  return el;
}

/** Scroll an element into view if the method exists (jsdom lacks it). */
export function reveal(el: Element | null, block: ScrollLogicalPosition = 'nearest'): void {
  if (!el || typeof (el as HTMLElement).scrollIntoView !== 'function') return;
  try {
    el.scrollIntoView({ block, behavior: motion.reduced() ? 'auto' : 'smooth' });
  } catch {
    /* ignore */
  }
}

/** Focus without scrolling the page; ignores elements that can't take focus. */
export function focusQuietly(el: HTMLElement | null): void {
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

/** Wait for an animation, but never longer than `ms`: state changes must not hang on a stalled
 *  animation (hidden tab, throttled frames). */
export function settle(p: Promise<unknown>, ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    p.then(finish, finish);
  });
}

/** Run fn, log and swallow errors (content callbacks must never break the session). */
export function guard<T>(fn: () => T, fallback: T, what: string): T {
  try {
    return fn();
  } catch (err) {
    console.warn(`[session] ${what} failed`, err);
    return fallback;
  }
}

/** An answer written the way the student would type it: "3/8", "2:1", "(2, 5)", or a choice's text. */
export function answerText(a: AnswerSpec): string {
  switch (a.kind) {
    case 'fraction':
      return a.num !== undefined && a.den !== undefined ? `${a.num}/${a.den}` : String(a.value);
    case 'ratio':
      return a.a !== undefined && a.b !== undefined ? `${a.a}:${a.b}` : String(a.value);
    case 'choice':
      return a.choices?.[a.value] ?? String(a.value);
    case 'pair':
      return `(${a.x}, ${a.y})`;
    case 'set':
      return (a.values ?? [a.value]).join(', ');
    default:
      return String(a.value);
  }
}
