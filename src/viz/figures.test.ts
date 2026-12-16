// @vitest-environment jsdom
/* Smoke tests for every figure kind, the hero and the HUD in a DOM without
 * layout, WebGL or Web Animations: everything must still render, never throw,
 * never print a computed answer inside a problem figure, and clean up fully. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FigureSpec } from '../types';
import { mountFigure, mountGearHero, mountHudRings, type FigureOptions } from './index';

/* Observers jsdom lacks, recording which are still connected. */
class FakeObserver {
  static live = new Set<FakeObserver>();
  constructor(readonly cb: unknown) {}
  observe(): void {
    FakeObserver.live.add(this);
  }
  unobserve(): void {}
  disconnect(): void {
    FakeObserver.live.delete(this);
  }
  takeRecords(): [] {
    return [];
  }
}

let host: HTMLElement;
let visAdds = 0;
let visRemoves = 0;

beforeEach(() => {
  FakeObserver.live.clear();
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal('ResizeObserver', FakeObserver);
  // jsdom has no WebGL: say so quietly instead of logging "not implemented".
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
  visAdds = 0;
  visRemoves = 0;
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((type: string, ...rest: [EventListenerOrEventListenerObject, (boolean | AddEventListenerOptions)?]) => {
    if (type === 'visibilitychange') visAdds += 1;
    add(type, ...rest);
  });
  vi.spyOn(document, 'removeEventListener').mockImplementation((type: string, ...rest: [EventListenerOrEventListenerObject, (boolean | EventListenerOptions)?]) => {
    if (type === 'visibilitychange') visRemoves += 1;
    remove(type, ...rest);
  });
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const SIZES: NonNullable<FigureOptions['size']>[] = ['hero', 'inline', 'small'];

const SPECS: FigureSpec[] = [
  { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, names: ['motor', 'wheel'] },
  { kind: 'gear-pair', driverTeeth: 8, drivenTeeth: 40, highlightMesh: true },
  { kind: 'gear-pair', driverTeeth: 40, drivenTeeth: 8, labels: false, animate: false },
  { kind: 'gear-train', teeth: [12, 24, 36], driverRpm: 120, names: ['motor', 'idler', 'wheel'] },
  { kind: 'fraction-turn', teeth: 24, count: 6, name: 'lego gear' },
  { kind: 'fraction-turn', teeth: 8, count: 3 },
  { kind: 'ratio-bars', a: 12, b: 36, labelA: 'driver', labelB: 'driven' },
  { kind: 'ratio-bars', a: 2.5, b: 120, labelA: 'small', labelB: 'large' },
  { kind: 'split-bar', total: 300, parts: 3, take: 1, unit: 'RPM' },
  { kind: 'split-bar', total: 90, parts: 12, take: 7 },
  { kind: 'gear-lab', driverTeeth: 12, drivenTeeth: 24, driverRpm: 300, minTeeth: 8, maxTeeth: 48 },
  ...NEW_SPECS(),
];

/** Week 2–12 kinds, a few variants each. */
function NEW_SPECS(): FigureSpec[] {
  return [
    { kind: 'fraction-bars', rows: [{ parts: 8, take: 3, label: '3/8' }, { parts: 16, take: 5, label: '5/16' }] },
    { kind: 'fraction-bars', rows: [{ parts: 4, take: 1 }] },
    { kind: 'number-line', min: 0, max: 2, step: 0.25, den: 4, marks: [{ at: 0.75, label: 'A' }, { at: 1.5, label: 'B' }] },
    { kind: 'number-line', min: -5, max: 5, step: 1, jumps: [{ from: -3, to: 2, label: '+5' }, { from: 2, to: 4, label: '+2' }], marks: [{ at: -3, label: 'start' }] },
    { kind: 'number-line', min: -2, max: 6, step: 1, ray: { from: 3, dir: 'left', closed: false } },
    {
      kind: 'coord-plane',
      x: [-5, 5],
      y: [-5, 5],
      points: [{ x: 1, y: 3, label: 'A' }, { x: -2, y: -1, label: 'B', open: true }],
      plots: [
        { kind: 'line', m: 2, b: 1, label: 'y = 2x + 1' },
        { kind: 'vline', x: -4, dashed: true },
        { kind: 'segment', from: [-4, 4], to: [-1, 2] },
        { kind: 'polyline', pts: [[0, -4], [2, -2], [4, -3]] },
        { kind: 'quadratic', a: 0.5, b: 0, c: -3 },
        { kind: 'exp', a: 1, base: 2, dashed: true },
        { kind: 'shade', m: -1, b: 0, side: 'below' },
      ],
      slopeTriangle: { from: [0, 1], to: [1, 3] },
    },
    { kind: 'coord-plane', x: [0, 10], y: [0, 1000], grid: 100, axisLabels: ['hours', 'bacteria count'], plots: [{ kind: 'exp', a: 10, base: 1.6 }] },
    { kind: 'right-triangle', a: '3 m', b: '4 m', c: '?', angle: { at: 'base', label: 'θ' } },
    { kind: 'right-triangle', a: 'x', b: '2 ft', c: '10 ft', skin: 'ramp', shape: [6, 1] },
    { kind: 'right-triangle', a: '6 ft', c: '20 ft', b: '?', skin: 'ladder', shape: [1, 3], angle: { at: 'top', label: '20°' } },
    { kind: 'right-triangle', a: '30 cm', b: '40 cm', c: 'reach', skin: 'arm' },
    { kind: 'circle', show: ['radius', 'diameter'], radiusLabel: '4 in' },
    { kind: 'circle', show: ['circumference'], wheel: true },
    { kind: 'circle', show: ['diameter'], diameterLabel: '26 in', roll: true, circumferenceLabel: '? in' },
    { kind: 'cylinder', boreLabel: '86 mm', strokeLabel: '86 mm', volumeLabel: 'V = ?' },
    { kind: 'unit-chain', start: '3 mi', steps: [{ factor: '5280 ft / 1 mi', to: '? ft' }] },
    { kind: 'unit-chain', start: '60 mi/h', steps: [{ factor: '5280 ft / 1 mi', to: 'ft/h' }, { factor: '1 h / 3600 s', to: '? ft/s' }] },
    { kind: 'balance', left: '2x + 3', right: '11', note: 'Both sides weigh the same.' },
    { kind: 'vector', angleDeg: 30, magLabel: '120 N', xLabel: 'Fx = ?', yLabel: 'Fy' },
    { kind: 'vector', angleDeg: 135, magLabel: '50 m/s', showComponents: false },
    { kind: 'powers-of-ten', from: 0, to: 6, marks: [{ exp: 3, label: 'kilo' }, { exp: 3.5, label: 'engine RPM' }, { exp: 6, label: 'mega' }] },
    { kind: 'powers-of-ten', from: -3, to: 3 },
    { kind: 'table', head: ['x', 'y'], rows: [['0', '1'], ['1', '3'], ['2', '?']], highlight: 2 },
    { kind: 'table', head: ['Gear', 'Teeth', 'RPM'], rows: [['motor', '12', '300'], ['wheel', '36', '?']] },
    { kind: 'similar-triangles', small: ['3', '4', '5'], big: ['6', '?', '10'] },
    { kind: 'crank', angleDeg: 40, radiusLabel: 'r = 5 cm', heightLabel: 'h', animate: true },
    { kind: 'crank', angleDeg: 200 },
    { kind: 'percent-bar', percent: 25, wholeLabel: '$80', partLabel: '?' },
    { kind: 'percent-bar', percent: 100 },
  ];
}

/** Every bit of text a reader (or a screen reader) could get from a figure. */
function allText(el: Element): string {
  const attrs = [el, ...Array.from(el.querySelectorAll('*'))]
    .flatMap((n) => ['aria-label', 'aria-valuetext', 'title', 'alt'].map((a) => n.getAttribute(a) ?? ''))
    .filter(Boolean);
  return [el.textContent ?? '', ...attrs].join(' | ');
}

describe('mountFigure: every kind, size and motion setting', () => {
  for (const spec of SPECS) {
    for (const size of SIZES) {
      for (const reducedMotion of [true, false]) {
        it(`${spec.kind} ${JSON.stringify(spec).slice(0, 60)} · ${size}${reducedMotion ? ' · reduced' : ''}`, () => {
          const fig = mountFigure(host, spec, { size, reducedMotion });
          expect(host.children).toHaveLength(1);
          expect(fig.el.parentElement).toBe(host);
          expect(fig.el.classList.contains('fig--empty')).toBe(false);
          expect(fig.el.classList.contains(`fig--${spec.kind}`)).toBe(true);
          expect(fig.el.classList.contains(`fig--${size}`)).toBe(true);
          expect(fig.el.getAttribute('aria-label')?.length ?? 0).toBeGreaterThan(10);
          const svg = fig.el.querySelector('svg');
          expect(svg).not.toBeNull();
          expect(svg?.querySelectorAll('path, line, circle, rect').length ?? 0).toBeGreaterThan(3);
          // No inline colours anywhere: strokes and fills come from the stylesheet.
          const painted = Array.from(fig.el.querySelectorAll('[fill], [stroke]')).filter((n) => n.tagName !== 'clipPath');
          expect(painted).toHaveLength(0);
          expect(() => fig.replay()).not.toThrow();
          fig.destroy();
          expect(host.children).toHaveLength(0);
          expect(FakeObserver.live.size).toBe(0);
          expect(visRemoves).toBe(visAdds);
        });
      }
    }
  }

  it('never throws on nonsense specs, and still cleans up', () => {
    const bad = [
      { kind: 'gear-pair', driverTeeth: Number.NaN, drivenTeeth: -5 },
      { kind: 'gear-pair', driverTeeth: 1e9, drivenTeeth: 0.2, driverRpm: Number.POSITIVE_INFINITY },
      { kind: 'gear-train', teeth: [] },
      { kind: 'gear-train', teeth: [7] },
      { kind: 'fraction-turn', teeth: 3, count: 99 },
      { kind: 'fraction-turn', teeth: 30, count: -4 },
      { kind: 'ratio-bars', a: 0, b: -2, labelA: '', labelB: '' },
      { kind: 'ratio-bars', a: Number.NaN, b: 1e7, labelA: 'a', labelB: 'b' },
      { kind: 'split-bar', total: 0, parts: 0, take: 5 },
      { kind: 'split-bar', total: 1e6, parts: 400, take: 399, unit: 'RPM' },
      { kind: 'gear-lab', driverTeeth: 0, drivenTeeth: 1e9, driverRpm: -1, minTeeth: 50, maxTeeth: 10 },
      { kind: 'mystery' },
    ] as unknown as FigureSpec[];
    for (const spec of bad) {
      for (const reducedMotion of [true, false]) {
        let fig: ReturnType<typeof mountFigure> | null = null;
        expect(() => (fig = mountFigure(host, spec, { reducedMotion }))).not.toThrow();
        const handle = fig as unknown as ReturnType<typeof mountFigure>;
        expect(handle.el.isConnected).toBe(true);
        handle.destroy();
        expect(host.children).toHaveLength(0);
      }
    }
    expect(FakeObserver.live.size).toBe(0);
  });

  it('stops requesting animation frames once destroyed', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const figs = SPECS.map((spec) => mountFigure(host, spec, { reducedMotion: false }));
    await new Promise((r) => setTimeout(r, 60));
    expect(raf.mock.calls.length).toBeGreaterThan(0); // the spinning ones really run
    figs.forEach((f) => f.destroy());
    const after = raf.mock.calls.length;
    await new Promise((r) => setTimeout(r, 80));
    expect(raf.mock.calls.length).toBe(after);
  });
});

/** Any attribute value with NaN or Infinity in it (a broken coordinate). */
function badAttrs(el: Element): string[] {
  const out: string[] = [];
  for (const n of [el, ...Array.from(el.querySelectorAll('*'))]) {
    for (const a of Array.from(n.attributes)) if (/NaN|Infinity|undefined/.test(a.value)) out.push(`<${n.tagName} ${a.name}="${a.value}">`);
  }
  return out;
}

describe('week 2–12 figure kinds', () => {
  it('render every variant with clean, finite attributes at every size', () => {
    for (const spec of NEW_SPECS()) {
      for (const size of SIZES) {
        const fig = mountFigure(host, spec, { size, reducedMotion: true });
        expect(fig.el.getAttribute('role')).toBe('img');
        expect(badAttrs(fig.el)).toEqual([]);
        fig.destroy();
      }
    }
  });

  const edge = [
    { kind: 'fraction-bars', rows: [] },
    { kind: 'fraction-bars', rows: [{ parts: 0, take: 9 }, { parts: 1e6, take: -1, label: 'x'.repeat(80) }, null] },
    { kind: 'number-line', min: 5, max: 5, step: 0 },
    { kind: 'number-line', min: 9, max: -3, step: -1 },
    {
      kind: 'number-line',
      min: -1e9,
      max: 1e9,
      step: 1e-6,
      den: 3,
      marks: [{ at: Number.NaN }, { at: 1e12, label: 'far' }],
      jumps: [{ from: 0, to: Number.POSITIVE_INFINITY }, { from: 0, to: 0 }],
      ray: { from: Number.NaN, dir: 'left', closed: true },
    },
    { kind: 'number-line', min: 0, max: 1, step: 0.001, den: 1000, ray: { from: 5, dir: 'up', closed: false } },
    { kind: 'coord-plane', x: [3, 3], y: [Number.NaN, 2] },
    { kind: 'coord-plane', x: null, y: 'wide', axisLabels: [null, 'a very long vertical axis name that keeps going'] },
    {
      kind: 'coord-plane',
      x: [-1e8, 1e8],
      y: [0, 1e-9],
      grid: -2,
      plots: [
        { kind: 'exp', a: 1, base: -2 },
        { kind: 'exp', a: 1, base: 1e300 },
        { kind: 'quadratic', a: 1e300, b: 0, c: 0 },
        { kind: 'line', m: Number.POSITIVE_INFINITY, b: 0 },
        { kind: 'polyline', pts: [[0, 0]] },
        { kind: 'polyline', pts: [[0, 0], [Number.NaN, 1], [1e20, -1e20]] },
        { kind: 'shade', m: 0, b: 1e12, side: 'above' },
        { kind: 'shade', m: 0, b: 0, side: 'sideways' },
        { kind: 'bogus' },
        null,
      ],
      points: [{ x: Number.NaN, y: 0 }, { x: 1e12, y: 0 }],
      slopeTriangle: { from: [0, 0], to: [0, 0] },
    },
    { kind: 'coord-plane', x: [0, 1], y: [0, 1], grid: 1e-9, slopeTriangle: { from: [1, 1], to: [0, 0], riseLabel: 'x'.repeat(90) } },
    { kind: 'right-triangle', shape: [0, -3], angle: { at: 'middle', label: '' }, skin: 'boat' },
    { kind: 'right-triangle', shape: [1e9, 1], a: 'a'.repeat(60), c: 'c'.repeat(60), skin: 'ladder', angle: { at: 'top', label: 'θ' } },
    { kind: 'right-triangle', shape: [1, 1e9], skin: 'arm', angle: { at: 'base', label: '89.9°' } },
    { kind: 'right-triangle', shape: 'tall', skin: 'ramp' },
    { kind: 'circle', show: [] },
    { kind: 'circle', show: null, wheel: true },
    { kind: 'circle', show: ['radius', 'diameter', 'circumference'], roll: true, radiusLabel: 'r'.repeat(70), circumferenceLabel: 'x'.repeat(100) },
    { kind: 'cylinder', boreLabel: '', strokeLabel: '' },
    { kind: 'cylinder', boreLabel: 'b'.repeat(90), strokeLabel: 's'.repeat(90), volumeLabel: 'v'.repeat(90) },
    { kind: 'unit-chain', start: '', steps: [] },
    { kind: 'unit-chain', start: 'a'.repeat(50), steps: Array.from({ length: 20 }, () => ({ factor: 'b'.repeat(60), to: 'c'.repeat(60) })) },
    { kind: 'unit-chain', start: 3, steps: [null, { factor: 7 }] },
    { kind: 'balance', left: '', right: '' },
    { kind: 'balance', left: 'x '.repeat(60), right: 'y'.repeat(120), note: 'n '.repeat(200) },
    { kind: 'vector', angleDeg: Number.NaN },
    { kind: 'vector', angleDeg: -1e9, showComponents: false },
    { kind: 'vector', angleDeg: 90, magLabel: 'm', xLabel: 'x', yLabel: 'y' },
    { kind: 'vector', angleDeg: 0, magLabel: 'm', xLabel: 'x', yLabel: 'y' },
    { kind: 'powers-of-ten', from: 9, to: 9 },
    { kind: 'powers-of-ten', from: -1e9, to: 1e9, marks: [{ exp: Number.NaN, label: 'x' }, { exp: 3, label: '' }, { exp: 4, label: 'z'.repeat(200) }] },
    { kind: 'powers-of-ten', from: 0, to: 3, marks: Array.from({ length: 30 }, (_, i) => ({ exp: 1 + i / 100, label: `mark ${i}` })) },
    { kind: 'table', head: [], rows: [] },
    { kind: 'table', head: null, rows: [['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], 'row', [null, 4]], highlight: 99 },
    { kind: 'table', head: ['h'.repeat(80), 'k'], rows: [['v '.repeat(80), '1']], highlight: 0 },
    { kind: 'similar-triangles', small: [], big: null },
    { kind: 'crank', angleDeg: Number.POSITIVE_INFINITY, animate: true },
    { kind: 'crank', angleDeg: 90, radiusLabel: 'r'.repeat(80), heightLabel: 'h'.repeat(80) },
    { kind: 'crank', angleDeg: 0, heightLabel: 'h' },
    { kind: 'percent-bar', percent: -40 },
    { kind: 'percent-bar', percent: 1e9, wholeLabel: 'w'.repeat(200), partLabel: 'p'.repeat(200) },
    { kind: 'percent-bar', percent: Number.NaN },
  ] as unknown as FigureSpec[];

  it('never throw on bad or extreme values, and keep every attribute finite', () => {
    for (const spec of edge) {
      for (const reducedMotion of [true, false]) {
        let fig: ReturnType<typeof mountFigure> | null = null;
        expect(() => (fig = mountFigure(host, spec, { reducedMotion, size: reducedMotion ? 'small' : 'inline' }))).not.toThrow();
        const handle = fig as unknown as ReturnType<typeof mountFigure>;
        expect(handle.el.isConnected).toBe(true);
        expect(handle.el.classList.contains('fig--empty')).toBe(false);
        expect(handle.el.getAttribute('aria-label')?.length ?? 0).toBeGreaterThan(10);
        expect(handle.el.querySelector('svg')).not.toBeNull();
        expect(badAttrs(handle.el)).toEqual([]);
        handle.destroy();
        expect(host.children).toHaveLength(0);
      }
    }
    expect(FakeObserver.live.size).toBe(0);
  });

  it('keep labels inside the figure width', () => {
    const widths = [390, 680];
    for (const width of widths) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        () => ({ width, height: 300, top: 0, left: 0, right: width, bottom: 300, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect,
      );
      for (const spec of NEW_SPECS()) {
        const fig = mountFigure(host, spec, { reducedMotion: true });
        const svg = fig.el.querySelector('svg') as SVGSVGElement;
        expect(svg.getAttribute('width')).toBe(String(width));
        // Every element sits in one translated scene group; text anchors stay within the width.
        const scene = svg.querySelector('.fig-scene');
        const tx = scene ? Number(/translate\(([-\d.]+)/.exec(scene.getAttribute('transform') ?? '')?.[1] ?? 0) : 0;
        for (const t of Array.from(svg.querySelectorAll('text'))) {
          const x = Number(t.getAttribute('x')) + tx;
          expect(x, `${spec.kind} text "${t.textContent}" at ${x} in ${width}`).toBeGreaterThanOrEqual(-0.5);
          expect(x).toBeLessThanOrEqual(width + 0.5);
        }
        fig.destroy();
      }
      vi.restoreAllMocks();
    }
  });

  it('a turning crank sleeps under reduced motion and stops when destroyed', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const still = mountFigure(host, { kind: 'crank', angleDeg: 30, animate: true }, { reducedMotion: true, drawIn: false });
    await new Promise((r) => setTimeout(r, 40));
    expect(raf).not.toHaveBeenCalled();
    still.destroy();
    const turning = mountFigure(host, { kind: 'crank', angleDeg: 30, animate: true }, { reducedMotion: false, drawIn: false });
    await new Promise((r) => setTimeout(r, 60));
    expect(raf.mock.calls.length).toBeGreaterThan(0);
    turning.destroy();
    const after = raf.mock.calls.length;
    await new Promise((r) => setTimeout(r, 60));
    expect(raf.mock.calls.length).toBe(after);
  });

  it('table lists its cells for screen readers and marks the highlighted row', () => {
    const fig = mountFigure(host, { kind: 'table', head: ['x', 'y'], rows: [['0', '1'], ['1', '3'], ['2', '?']], highlight: 2 }, { reducedMotion: true });
    const aria = fig.el.getAttribute('aria-label') ?? '';
    expect(aria).toContain('Row 3: 2, ?');
    expect(aria).toContain('Row 3 is highlighted');
    expect(fig.el.querySelectorAll('.fig-area')).toHaveLength(1);
    fig.destroy();
  });
});

describe('problem figures never show a computed answer', () => {
  it('week 2–12 figures print only the labels their spec gives', () => {
    const cases: [FigureSpec, RegExp][] = [
      // 25% of $80 is 20: neither the percent nor the part is printed.
      [{ kind: 'percent-bar', percent: 25, wholeLabel: '$80', partLabel: '?' }, /25|20(?!\d)/],
      // 3/8 + 5/16 = 11/16; 3/8 = 6/16.
      [{ kind: 'fraction-bars', rows: [{ parts: 8, take: 3 }, { parts: 16, take: 5 }] }, /11|6\/16|\d\s*\/\s*\d/],
      // −3 + 5 = 2 lands on a tick, but the jump carries no sum.
      [{ kind: 'number-line', min: -5, max: 5, step: 1, jumps: [{ from: -3, to: 2 }] }, /\+|=/],
      // Slope 2, intercept 1: no equation or slope printed.
      [{ kind: 'coord-plane', x: [-5, 5], y: [-5, 5], plots: [{ kind: 'line', m: 2, b: 1 }], slopeTriangle: { from: [0, 1], to: [1, 3] } }, /=|slope of|2x/],
      // 3-4-5 triangle: the hypotenuse stays "?".
      [{ kind: 'right-triangle', a: '3', b: '4', c: '?' }, /5/],
      // Radius 4: no diameter, circumference or π value.
      [{ kind: 'circle', show: ['radius', 'diameter', 'circumference'], radiusLabel: '4 in' }, /8|25|12\.5|π/],
      [{ kind: 'circle', show: ['diameter'], diameterLabel: '26 in', roll: true }, /81|\d+\.\d/],
      // 120 N at 30°: no component values.
      [{ kind: 'vector', angleDeg: 30, magLabel: '120 N', xLabel: 'Fx = ?', yLabel: 'Fy' }, /103|104|60|30/],
      [{ kind: 'unit-chain', start: '3 mi', steps: [{ factor: '5280 ft / 1 mi', to: '? ft' }] }, /15840|15,840/],
      [{ kind: 'similar-triangles', small: ['3', '4', '5'], big: ['6', '?', '10'] }, /8/],
      [{ kind: 'crank', angleDeg: 30, radiusLabel: 'r = 5 cm', heightLabel: 'h' }, /2\.5|30/],
      [{ kind: 'balance', left: '2x + 3', right: '11' }, /x = 4|(^|[^\d])4([^\d]|$)/],
      [{ kind: 'cylinder', boreLabel: '8 cm', strokeLabel: '10 cm', volumeLabel: 'V = ?' }, /502|160|π/],
    ];
    for (const [spec, answer] of cases) {
      const fig = mountFigure(host, spec, { reducedMotion: true });
      expect(allText(fig.el), spec.kind).not.toMatch(answer);
      fig.destroy();
    }
  });

  const pairs: [number, number, number][] = [
    [12, 36, 300],
    [10, 25, 200],
    [8, 40, 300],
    [40, 8, 60],
    [15, 45, 90],
    [20, 30, 600],
  ];
  for (const [t1, t2, rpm] of pairs) {
    it(`gear-pair ${t1}:${t2} at ${rpm} RPM`, () => {
      const fig = mountFigure(host, { kind: 'gear-pair', driverTeeth: t1, drivenTeeth: t2, driverRpm: rpm, names: ['motor', 'wheel'] }, { reducedMotion: true });
      const text = allText(fig.el);
      const answer = (rpm * t1) / t2;
      expect(text).not.toMatch(new RegExp(`(^|[^\\d.])${answer}([^\\d]|$)`));
      expect(text).toContain(`${t1}T`);
      expect(text).toContain(`${t2}T`);
      expect(fig.el.textContent).toContain(`${rpm} RPM`);
      // "RPM" appears for the driver only (once in the drawing, once in its description).
      expect(fig.el.textContent?.match(/RPM/g)).toHaveLength(1);
      expect(fig.el.getAttribute('aria-label')?.match(/RPM/g)).toHaveLength(1);
      // No ratio, speed-up factor or fraction either.
      expect(text).not.toMatch(/\d\s*[:/÷×]\s*\d|ratio|times|slower|faster/i);
      fig.destroy();
    });
  }

  it('gear-pair without labels shows no tooth counts in the drawing', () => {
    const fig = mountFigure(host, { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, labels: false }, { reducedMotion: true });
    expect(fig.el.textContent).not.toMatch(/\d+T/);
    fig.destroy();
  });

  it('gear-train shows no speed but the driver’s', () => {
    const fig = mountFigure(host, { kind: 'gear-train', teeth: [12, 24, 36], driverRpm: 120 }, { reducedMotion: true });
    const text = allText(fig.el);
    expect(text).not.toMatch(/(^|[^\d])(60|40)([^\d]|$)/);
    expect(fig.el.textContent?.match(/RPM/g)).toHaveLength(1);
    fig.destroy();
  });

  it('fraction-turn shows no fraction', () => {
    const fig = mountFigure(host, { kind: 'fraction-turn', teeth: 24, count: 6, name: 'lego gear' }, { reducedMotion: true });
    expect(fig.el.textContent).toContain('24T');
    expect(fig.el.querySelectorAll('.fig-hl-fill')).toHaveLength(6);
    expect(allText(fig.el)).not.toMatch(/\d\s*\/\s*\d|¼|½|%|quarter|0\.25/i);
    fig.destroy();
  });

  it('split-bar labels the total only', () => {
    const fig = mountFigure(host, { kind: 'split-bar', total: 300, parts: 3, take: 1, unit: 'RPM' }, { reducedMotion: true });
    const text = allText(fig.el);
    expect(fig.el.textContent).toContain('300 RPM');
    expect(text).not.toMatch(/(^|[^\d])100([^\d]|$)/);
    expect(text).not.toMatch(/\d\s*\/\s*\d/);
    fig.destroy();
  });

  it('ratio-bars shows both labels and both numbers', () => {
    const fig = mountFigure(host, { kind: 'ratio-bars', a: 12, b: 36, labelA: 'driver', labelB: 'driven' }, { reducedMotion: true });
    const text = fig.el.textContent ?? '';
    for (const t of ['driver', 'driven', '12', '36']) expect(text).toContain(t);
    expect(allText(fig.el)).not.toMatch(/1\s*:\s*3|3\s*:\s*1/);
    fig.destroy();
  });
});

describe('gear-lab', () => {
  const spec: FigureSpec = { kind: 'gear-lab', driverTeeth: 12, drivenTeeth: 24, driverRpm: 300, minTeeth: 8, maxTeeth: 48 };
  const parts = (el: HTMLElement) => {
    const [faster, slower] = Array.from(el.querySelectorAll<HTMLButtonElement>('button.fig-lab-choice'));
    const [motor, wheel] = Array.from(el.querySelectorAll<HTMLInputElement>('input[type="range"]'));
    const vals = () => Array.from(el.querySelectorAll('.fig-lab-v')).map((v) => v.textContent);
    const note = () => el.querySelector('.fig-lab-note')?.textContent ?? '';
    return { faster, slower, motor, wheel, vals, note };
  };
  const slide = (input: HTMLInputElement, v: number) => {
    input.value = String(v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('asks for a prediction before the sliders unlock', () => {
    const fig = mountFigure(host, spec, { reducedMotion: true });
    const p = parts(fig.el);
    expect(p.faster.textContent).toBe('Faster');
    expect(p.slower.textContent).toBe('Slower');
    expect(p.motor.disabled).toBe(true);
    expect(p.wheel.disabled).toBe(true);
    expect(p.vals()).toEqual(['300 RPM', '—', '—']);
    // Labelled, keyboard-native controls.
    for (const input of [p.motor, p.wheel]) {
      expect(fig.el.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
      expect(input.min).toBe('8');
      expect(input.max).toBe('48');
    }
    fig.destroy();
  });

  it('unlocks on a choice and computes live readouts', () => {
    const fig = mountFigure(host, spec, { reducedMotion: true });
    const p = parts(fig.el);
    p.slower.click();
    expect(p.slower.getAttribute('aria-pressed')).toBe('true');
    expect(p.faster.getAttribute('aria-pressed')).toBe('false');
    expect(p.motor.disabled).toBe(false);
    expect(p.wheel.disabled).toBe(false);
    expect(p.vals()).toEqual(['300 RPM', '150 RPM', '×2.00']);
    expect(p.note()).toMatch(/drag the wheel gear/i);
    slide(p.wheel, 36);
    expect(p.vals()).toEqual(['300 RPM', '100 RPM', '×3.00']);
    expect(p.wheel.getAttribute('aria-valuetext')).toBe('36 teeth');
    expect(fig.el.textContent).toContain('36T');
    expect(p.note()).toMatch(/^You said slower\. Right/);
    slide(p.motor, 9);
    expect(p.vals()).toEqual(['300 RPM', '75 RPM', '×4.00']);
    slide(p.wheel, 7); // clamps to the minimum
    expect(p.vals()[2]).toBe('×0.89');
    // A second choice is ignored.
    p.faster.click();
    expect(p.slower.getAttribute('aria-pressed')).toBe('true');
    fig.destroy();
    expect(host.children).toHaveLength(0);
  });

  it('answers a wrong prediction kindly', () => {
    const fig = mountFigure(host, spec, { reducedMotion: true });
    const p = parts(fig.el);
    p.faster.click();
    slide(p.wheel, 30);
    expect(p.note()).toMatch(/^You said faster\. Look again/);
    fig.destroy();
  });

  it('keeps the gears in mesh as the sliders move', () => {
    const fig = mountFigure(host, spec, { reducedMotion: true });
    const p = parts(fig.el);
    p.slower.click();
    for (const [a, b] of [
      [8, 48],
      [48, 8],
      [20, 21],
    ]) {
      slide(p.motor, a);
      slide(p.wheel, b);
      const gears = Array.from(fig.el.querySelectorAll<SVGGElement>('.fig-gears > .fig-gear'));
      expect(gears).toHaveLength(2);
      const pitch = gears.map((g) => g.querySelector(':scope > circle'));
      const xs = pitch.map((c) => Number(c?.getAttribute('cx')));
      const rs = pitch.map((c) => Number(c?.getAttribute('r')));
      // The turning parts sit on the same centres.
      gears.forEach((g, i) => expect(g.querySelector('.fig-gear-rot')?.getAttribute('transform')).toMatch(new RegExp(`^translate\\(${xs[i]} 0\\)`)));
      // Centre distance = sum of pitch radii (same module), radii in the teeth ratio.
      expect(Math.abs(xs[1] - xs[0] - (rs[0] + rs[1]))).toBeLessThan(0.05);
      expect(rs[1] / rs[0]).toBeCloseTo(b / a, 2);
    }
    fig.destroy();
  });
});

describe('mountHudRings', () => {
  for (const reducedMotion of [true, false]) {
    it(`renders, plays and cleans up${reducedMotion ? ' (reduced motion)' : ''}`, async () => {
      const hud = mountHudRings(host, { reducedMotion });
      expect(hud.el.parentElement).toBe(host);
      expect(hud.el.getAttribute('viewBox')).toBe('0 0 1000 1000');
      expect(hud.el.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
      expect(hud.el.querySelectorAll('line').length).toBeGreaterThanOrEqual(60);
      await expect(hud.play()).resolves.toBeUndefined();
      await expect(hud.playShort()).resolves.toBeUndefined();
      hud.destroy();
      expect(host.children).toHaveLength(0);
      expect(FakeObserver.live.size).toBe(0);
      expect(visRemoves).toBe(visAdds);
    });
  }
});

describe('mountGearHero', () => {
  it('falls back to SVG without WebGL, then cleans up', async () => {
    const hero = await mountGearHero(host, { driverTeeth: 12, drivenTeeth: 36 });
    const wrap = host.querySelector('.fig-hero');
    expect(wrap).not.toBeNull();
    expect(wrap?.querySelector('svg.fig-hero-svg')).not.toBeNull();
    expect(wrap?.querySelector('canvas')).toBeNull();
    expect(() => {
      hero.setSpeed(600);
      hero.pause();
      hero.resume();
      hero.setSpeed(Number.NaN);
    }).not.toThrow();
    hero.destroy();
    expect(host.children).toHaveLength(0);
    expect(FakeObserver.live.size).toBe(0);
    expect(visRemoves).toBe(visAdds);
  });

  it('never rejects, even with nonsense input', async () => {
    const hero = await mountGearHero(host, { driverTeeth: Number.NaN, drivenTeeth: -1, reducedMotion: true });
    hero.destroy();
    hero.destroy();
    expect(host.children).toHaveLength(0);
  });
});
