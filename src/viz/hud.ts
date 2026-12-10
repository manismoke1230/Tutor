/* Boot HUD: an original, minimal instrument bezel that frames the hero gear.
 *
 *   r 440  bezel ring + 60 ticks (every 6°, long every 30°) + index mark
 *   r 404  bracket arcs, turning slowly clockwise
 *   r 384  thin arcs, turning slowly the other way
 *   r 360  datum ring with four notches
 *   r 318  chain-line ring: everything inside is left empty for the gear
 *   corners: four small mono callouts on short leaders
 *
 * play(): rings trace in, a sweep runs once round and lights the ticks, then
 * the arcs idle. playShort(): a 0.6 s fade-in. Reduced motion: static. */
import type { HudHandle } from './index';
import { DrawIn, EASE_OUT, createLoop, isReduced, watchSize } from './runtime';
import { arcD, arrowHeadD, group, line, num, path, svgRoot } from './svg';

const C = 500;
const deg = (d: number) => (d * Math.PI) / 180;
/** Angle measured clockwise from 12 o'clock, in degrees → SVG radians. */
const at = (d: number) => deg(d - 90);
const polar = (r: number, d: number): [number, number] => [C + r * Math.cos(at(d)), C + r * Math.sin(at(d))];

function text(x: number, y: number, str: string, anchor: 'start' | 'end', baseline: 'auto' | 'hanging'): SVGTextElement {
  const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  t.setAttribute('x', num(x));
  t.setAttribute('y', num(y));
  t.setAttribute('text-anchor', anchor);
  t.setAttribute('dominant-baseline', baseline);
  t.setAttribute('class', 'fig-hud-text');
  t.textContent = str;
  return t;
}

export function mountHud(container: HTMLElement, opts: { reducedMotion?: boolean } = {}): HudHandle {
  const rm = () => isReduced(opts.reducedMotion);
  const svg = svgRoot({ x: 0, y: 0, w: 1000, h: 1000 }, 'fig-hud');
  const root = group('fig-hud-root');
  svg.append(root);

  // Bezel ring + ticks.
  const bezel = path(arcD(C, C, 440, at(0), at(360)), 'fig-ln fig-ln--3');
  const ticks = group('fig-hud-ticks');
  const tickEls: SVGLineElement[] = [];
  for (let i = 0; i < 60; i++) {
    const d = i * 6;
    const long = i % 5 === 0;
    const [x0, y0] = polar(440, d);
    const [x1, y1] = polar(long ? 418 : 430, d);
    const t = line(x0, y0, x1, y1, long ? 'fig-ln fig-ln--3' : 'fig-ln fig-ln--4');
    tickEls.push(t);
    ticks.append(t);
  }
  const [ix, iy] = polar(452, 0);
  const index = path(arrowHeadD(ix, iy + 10, Math.PI / 2, 12, 5), 'fig-fill fig-fill--2');

  // Bracket arcs (A) and thin arcs (B).
  const arcsA = group('fig-hud-arcs-a');
  const arcA: SVGGeometryElement[] = [];
  for (const [a0, a1] of [
    [-82, -18],
    [98, 134],
  ] as const) {
    arcA.push(path(arcD(C, C, 404, at(a0), at(a1)), 'fig-ln fig-ln--2 fig-ln--b'));
    for (const d of [a0, a1]) {
      const [x0, y0] = polar(396, d);
      const [x1, y1] = polar(412, d);
      arcA.push(line(x0, y0, x1, y1, 'fig-ln fig-ln--2'));
    }
  }
  arcsA.append(...arcA);
  const arcsB = group('fig-hud-arcs-b');
  const arcB: SVGGeometryElement[] = [];
  for (const [a0, a1] of [
    [22, 78],
    [196, 214],
    [300, 304],
  ] as const) {
    arcB.push(path(arcD(C, C, 384, at(a0), at(a1)), 'fig-ln fig-ln--3'));
  }
  arcsB.append(...arcB);

  // Datum ring with notches, and the inner chain ring.
  const datum = path(arcD(C, C, 360, at(180), at(540)), 'fig-ln fig-ln--4');
  const notches = group('fig-hud-notches');
  for (const d of [0, 90, 180, 270]) {
    const [x0, y0] = polar(360, d);
    const [x1, y1] = polar(348, d);
    notches.append(line(x0, y0, x1, y1, 'fig-ln fig-ln--3'));
  }
  const inner = path(arcD(C, C, 318, at(0), at(360)), 'fig-ln fig-ln--4 fig-chain');

  // Sweep (boot only).
  const sweep = group('fig-hud-sweep');
  const [sx0, sy0] = polar(318, 0);
  const [sx1, sy1] = polar(440, 0);
  sweep.append(line(sx0, sy0, sx1, sy1, 'fig-ln fig-ln--1'), path(arcD(C, C, 440, at(-26), at(0)), 'fig-ln fig-ln--1 fig-ln--b'));
  sweep.style.opacity = '0';

  // Corner callouts.
  const callouts = group('fig-hud-callouts');
  const bearing = text(0, 0, '000°', 'start', 'auto');
  const spots: { d: number; str: string | SVGTextElement; anchor: 'start' | 'end'; base: 'auto' | 'hanging' }[] = [
    { d: -45, str: 'TQ·01', anchor: 'end', base: 'auto' },
    { d: 45, str: bearing, anchor: 'start', base: 'auto' },
    { d: 135, str: 'N·m', anchor: 'start', base: 'hanging' },
    { d: 225, str: 'LAB', anchor: 'end', base: 'hanging' },
  ];
  const calloutEls: SVGElement[] = [];
  const labelEls: SVGTextElement[] = [];
  for (const sp of spots) {
    const [x0, y0] = polar(448, sp.d);
    const [x1, y1] = polar(474, sp.d);
    const lead = line(x0, y0, x1, y1, 'fig-ln fig-ln--3');
    const dx = sp.anchor === 'start' ? 8 : -8;
    const dy = sp.base === 'auto' ? -4 : 4;
    let t: SVGTextElement;
    if (typeof sp.str === 'string') t = text(x1 + dx, y1 + dy, sp.str, sp.anchor, sp.base);
    else {
      t = sp.str;
      t.setAttribute('x', num(x1 + dx));
      t.setAttribute('y', num(y1 + dy));
    }
    labelEls.push(t);
    callouts.append(lead, t);
    calloutEls.push(lead, t);
  }

  root.append(inner, datum, notches, arcsB, arcsA, bezel, ticks, index, sweep, callouts);

  // Keep the mono labels ~11 px on screen whatever the HUD's size.
  const sizeText = (w: number, hh: number) => {
    const k = Math.min(w, hh) / 1000;
    if (!(k > 0)) return;
    svg.style.setProperty('--hud-fs', `${num(Math.min(40, Math.max(13, 11 / k)), 2)}px`);
  };
  sizeText(container.clientWidth || 400, container.clientHeight || container.clientWidth || 400);
  const unwatch = watchSize(svg, sizeText);

  // Idle rotation (RAF; sleeps offscreen / hidden).
  let angA = 0;
  let angB = 0;
  let shown = -1;
  const setIdle = () => {
    arcsA.setAttribute('transform', `rotate(${num(angA, 3)} ${C} ${C})`);
    arcsB.setAttribute('transform', `rotate(${num(angB, 3)} ${C} ${C})`);
    const b = Math.round(((angA % 360) + 360) % 360) % 360;
    if (b !== shown) {
      shown = b;
      bearing.textContent = `${String(b).padStart(3, '0')}°`;
    }
  };
  setIdle();
  const loop = createLoop(svg, (dt) => {
    angA += dt * 3; // one turn in two minutes
    angB -= dt * 2.1;
    setIdle();
  });

  const draw = new DrawIn(svg);
  let anims: Animation[] = [];
  let timer = 0;
  let resolveRun: (() => void) | null = null;
  const stopRun = () => {
    anims.forEach((a) => a.cancel());
    anims = [];
    draw.clear();
    if (timer) clearTimeout(timer);
    timer = 0;
    sweep.style.opacity = '0';
    resolveRun?.();
    resolveRun = null;
  };
  const finishAfter = (ms: number) =>
    new Promise<void>((resolve) => {
      resolveRun = resolve;
      timer = window.setTimeout(() => {
        timer = 0;
        resolveRun = null;
        resolve();
      }, ms);
    });
  const canAnimate = () => !rm() && typeof svg.animate === 'function';

  return {
    el: svg,
    play() {
      stopRun();
      if (!canAnimate()) return Promise.resolve();
      draw.stroke(bezel, 0, 1000);
      draw.fade(inner, 260, 700);
      draw.stroke(datum, 120, 900);
      notches.querySelectorAll('line').forEach((n, i) => draw.fade(n, 520 + i * 60, 260));
      arcA.forEach((a, i) => draw.stroke(a, 380 + i * 40, 520));
      arcB.forEach((a, i) => draw.stroke(a, 460 + i * 50, 480));
      draw.fade(index, 900, 260);
      // Sweep: one linear turn; ticks light as it passes.
      const sweepStart = 150;
      const sweepDur = 1050;
      tickEls.forEach((t, i) => draw.fade(t, sweepStart + (i / 60) * sweepDur, 240, 0));
      calloutEls.forEach((el, i) => (el instanceof SVGTextElement ? draw.fade(el, 1000 + i * 40, 380) : draw.stroke(el as SVGGeometryElement, 960 + i * 40, 260)));
      void draw.play();
      sweep.style.opacity = '1';
      anims.push(
        sweep.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: sweepDur, delay: sweepStart, easing: 'linear', fill: 'both' }),
        sweep.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], {
          duration: sweepDur,
          delay: sweepStart,
          easing: 'linear',
          fill: 'both',
        }),
      );
      loop.start();
      return finishAfter(1500).then(() => {
        sweep.style.opacity = '0';
        anims.forEach((a) => a.cancel());
        anims = [];
      });
    },
    playShort() {
      stopRun();
      if (!canAnimate()) return Promise.resolve();
      anims.push(
        root.animate(
          [
            { opacity: 0, transform: 'scale(0.965)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: 520, easing: EASE_OUT, fill: 'backwards' },
        ),
      );
      labelEls.forEach((t, i) => anims.push(t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 220 + i * 40, fill: 'backwards' })));
      loop.start();
      return finishAfter(600);
    },
    destroy() {
      stopRun();
      loop.destroy();
      unwatch();
      svg.remove();
    },
  };
}
