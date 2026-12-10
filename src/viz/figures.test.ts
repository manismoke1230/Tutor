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
];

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

describe('problem figures never show a computed answer', () => {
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
