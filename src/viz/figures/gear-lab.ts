/* gear-lab: the one interactive figure. Predict first (faster or slower?),
 * then two sliders unlock; the pair re-renders live (same module, so more
 * teeth = a bigger gear), with mono readouts MOTOR · WHEEL · PUSH and a push
 * bar. Exploration may show computed values: it is not a graded problem. */
import { h } from '../../ui/dom';
import type { FigureHandle, FigureOptions } from '../index';
import { trainPhases, visualSpeed } from '../gear-geometry';
import { drawGear, setGearAngle, type GearDrawing } from '../gear-svg';
import { DrawIn, createLoop, isReduced, watchSize } from '../runtime';
import { declutter, group, line, num, svgRoot, type Box } from '../svg';
import { cleanTeeth, fmtNumber } from './gears';

interface LabSpec {
  driverTeeth: number;
  drivenTeeth: number;
  driverRpm: number;
  minTeeth: number;
  maxTeeth: number;
}

const EXT = 1.4;

export function mountGearLab(container: HTMLElement, spec: LabSpec, opts: FigureOptions): FigureHandle {
  const size = opts.size ?? 'inline';
  const rm = () => isReduced(opts.reducedMotion);
  const minT = cleanTeeth(Math.min(spec.minTeeth, spec.maxTeeth));
  const maxT = Math.max(minT + 1, cleanTeeth(Math.max(spec.minTeeth, spec.maxTeeth)));
  const clampT = (t: number) => Math.min(maxT, Math.max(minT, cleanTeeth(t)));
  const rpm = Number.isFinite(spec.driverRpm) && spec.driverRpm > 0 ? spec.driverRpm : 300;
  const start = { t1: clampT(spec.driverTeeth), t2: clampT(spec.drivenTeeth) };
  const state = { t1: start.t1, t2: start.t2, choice: null as 'faster' | 'slower' | null, grew: false };

  // Fixed module sized for the biggest pair, so more teeth really is a bigger gear.
  const raMax = maxT / 2 + 1;
  const wM = 2 * raMax + maxT + 2 * EXT;
  const hM = 2 * (raMax + EXT);
  const DESIGN_W = 640;
  const m = DESIGN_W / wM;
  const pad = 6;
  const vb: Box = { x: (-wM / 2) * m - pad, y: (-hM / 2) * m - pad, w: wM * m + 2 * pad, h: hM * m + 2 * pad };

  /* ── markup ─────────────────────────────────────────────────────────── */
  const q = h('p', { class: 'fig-lab-q' }, 'Make the wheel gear bigger. Will the wheel spin faster or slower?');
  const btnFaster = h('button', { class: 'btn fig-lab-choice', type: 'button', 'aria-pressed': 'false' }, 'Faster');
  const btnSlower = h('button', { class: 'btn fig-lab-choice', type: 'button', 'aria-pressed': 'false' }, 'Slower');
  const predict = h('div', { class: 'fig-lab-predict' }, q, h('div', { class: 'fig-lab-choices', role: 'group', 'aria-label': 'Your prediction' }, btnFaster, btnSlower));

  const svg = svgRoot(vb);
  const stage = h('div', { class: 'fig-stage' }, svg);
  const legend = h('div', { class: 'fig-legend', 'aria-hidden': 'true', style: { '--fig-legend-lines': '2' } });
  const plate = h('div', { class: 'fig-plate', style: { '--fig-ar': num(vb.w / vb.h, 4) } }, stage, legend);
  const tag1 = h('div', { class: 'fig-callout fig-callout--center' }, h('span', { class: 'fig-callout-main' }), h('span', { class: 'fig-callout-name' }, 'motor'));
  const tag2 = h('div', { class: 'fig-callout fig-callout--center' }, h('span', { class: 'fig-callout-main' }), h('span', { class: 'fig-callout-name' }, 'wheel'));
  legend.append(tag1, tag2);

  // Instrument cluster: MOTOR · WHEEL · PUSH, label over value.
  const valMotor = h('span', { class: 'fig-lab-v' }, `${fmtNumber(rpm)} RPM`);
  const valWheel = h('span', { class: 'fig-lab-v' }, '—');
  const valPush = h('span', { class: 'fig-lab-v' }, '—');
  const cell = (k: string, v: HTMLElement) => h('div', { class: 'fig-lab-cell' }, h('span', { class: 'fig-lab-k' }, k), ' ', v);
  const pushFill = h('span', { class: 'fig-lab-push-fill' });
  const pushOne = h('span', { class: 'fig-lab-push-one', 'aria-hidden': 'true' }, h('span', { class: 'fig-lab-push-tag' }, '×1'));
  const readouts = h('div', { class: 'fig-lab-readouts' }, cell('MOTOR', valMotor), cell('WHEEL', valWheel), cell('PUSH', valPush));
  const pushBar = h('div', { class: 'fig-lab-push', 'aria-hidden': 'true' }, pushFill, pushOne);

  const slider = (id: string, label: string, value: number) => {
    const out = h('output', { class: 'fig-lab-val', for: id }, `${value}T`);
    const input = h('input', {
      class: 'fig-range',
      id,
      type: 'range',
      min: String(minT),
      max: String(maxT),
      step: '1',
      value: String(value),
      disabled: true,
      'aria-valuetext': `${value} teeth`,
    });
    const row = h('div', { class: 'fig-lab-slider' }, h('label', { class: 'fig-lab-label', for: id }, label, out), input);
    return { row, input, out };
  };
  const uid = Math.random().toString(36).slice(2, 8);
  const s1 = slider(`fig-lab-${uid}-motor`, 'Motor gear teeth', state.t1);
  const s2 = slider(`fig-lab-${uid}-wheel`, 'Wheel gear teeth', state.t2);
  const controls = h('div', { class: 'fig-lab-controls', 'data-locked': 'true' }, s1.row, s2.row);
  const note = h('p', { class: 'fig-lab-note', 'aria-live': 'polite' }, 'Pick one first. Then the sliders unlock.');

  const root = h(
    'div',
    { class: `fig fig--gear-lab fig--${size}`, role: 'group', 'aria-label': 'Gear lab: change the tooth counts and watch the wheel' },
    predict,
    plate,
    h('div', { class: 'fig-lab-meter' }, readouts, pushBar),
    controls,
    note,
  );

  /* ── drawing ────────────────────────────────────────────────────────── */
  const centres = group('fig-centres');
  const gearLayer = group('fig-gears');
  svg.append(centres, gearLayer);
  let gears: GearDrawing[] = [];
  let teeth: number[] = [];
  let phi = 0;

  const layout = () => {
    const [t1, t2] = [state.t1, state.t2];
    const ra1 = t1 / 2 + 1;
    const ra2 = t2 / 2 + 1;
    const C = (t1 + t2) / 2;
    // Centre the pair's outline horizontally.
    const left = -ra1;
    const right = C + ra2;
    const off = -(left + right) / 2;
    return { x1: off * m, x2: (off + C) * m, ra1, ra2 };
  };

  const pct = (x: number) => `${num(((x - vb.x) / vb.w) * 100, 3)}%`;

  const render = () => {
    const L = layout();
    teeth = [state.t1, state.t2];
    gears = [drawGear(state.t1, m, L.x1, 0), drawGear(state.t2, m, L.x2, 0)];
    gearLayer.replaceChildren(...gears.map((g) => g.base));
    const bottom = vb.y + vb.h;
    centres.replaceChildren(
      line(L.x1 - (L.ra1 + EXT) * m, 0, L.x2 + (L.ra2 + EXT) * m, 0, 'fig-ln fig-ln--4 fig-chain'),
      line(L.x1, -(L.ra1 + EXT) * m, L.x1, bottom, 'fig-ln fig-ln--4 fig-chain'),
      line(L.x2, -(L.ra2 + EXT) * m, L.x2, bottom, 'fig-ln fig-ln--4 fig-chain'),
    );
    tag1.style.left = pct(L.x1);
    tag2.style.left = pct(L.x2);
    (tag1.firstChild as HTMLElement).textContent = `${state.t1}T`;
    (tag2.firstChild as HTMLElement).textContent = `${state.t2}T`;
    apply();
    if (root.isConnected) declutter(legend);
  };

  const apply = () => {
    const ph = trainPhases(teeth, phi);
    gears.forEach((g, i) => setGearAngle(g, ph[i]));
  };

  const readout = () => {
    s1.out.textContent = `${state.t1}T`;
    s2.out.textContent = `${state.t2}T`;
    s1.input.setAttribute('aria-valuetext', `${state.t1} teeth`);
    s2.input.setAttribute('aria-valuetext', `${state.t2} teeth`);
    for (const sl of [s1, s2]) {
      const v = Number(sl.input.value);
      sl.input.style.setProperty('--fill', `${num(((v - minT) / (maxT - minT)) * 100, 2)}%`);
    }
    if (!state.choice) return;
    const wheel = (rpm * state.t1) / state.t2;
    const push = state.t2 / state.t1;
    valWheel.textContent = `${fmtNumber(Math.round(wheel * 10) / 10)} RPM`;
    valPush.textContent = `×${push.toFixed(2)}`;
    const maxPush = maxT / minT;
    pushFill.style.width = `${num(Math.min(1, push / maxPush) * 100, 2)}%`;
    pushOne.style.left = `${num((1 / maxPush) * 100, 2)}%`;
  };

  const reflect = () => {
    if (!state.choice) return;
    if (!state.grew) {
      note.textContent = 'Now drag the wheel gear slider to the right and watch the WHEEL speed.';
      return;
    }
    note.textContent =
      state.choice === 'slower'
        ? 'You said slower. Right: a bigger wheel gear turns slower and pushes harder.'
        : 'You said faster. Look again: a bigger wheel gear turns slower, but it pushes harder.';
  };

  const choose = (c: 'faster' | 'slower') => {
    if (state.choice) return;
    state.choice = c;
    btnFaster.setAttribute('aria-pressed', String(c === 'faster'));
    btnSlower.setAttribute('aria-pressed', String(c === 'slower'));
    predict.dataset.chosen = c;
    controls.removeAttribute('data-locked');
    s1.input.disabled = false;
    s2.input.disabled = false;
    root.dataset.state = 'open';
    readout();
    reflect();
    if (!rm() && typeof readouts.animate === 'function') {
      readouts.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
      pushFill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
  };

  const onInput = () => {
    state.t1 = clampT(Number(s1.input.value));
    state.t2 = clampT(Number(s2.input.value));
    if (state.t2 > start.t2) state.grew = true;
    render();
    readout();
    reflect();
  };

  s1.input.addEventListener('input', onInput);
  s2.input.addEventListener('input', onInput);

  render();
  readout();

  /* ── motion ─────────────────────────────────────────────────────────── */
  // The motor keeps one calm visual speed whatever the teeth, so the wheel's
  // change of speed is the only change you see.
  const omega = visualSpeed(rpm, [state.t1], { min: 2, max: 3.5 });
  const loop = createLoop(root, (dt) => {
    phi += omega * dt;
    apply();
  });
  const draw = new DrawIn(svg);
  // Gears are rebuilt on every slider move, so the choreography is too.
  const playDraw = () => {
    draw.clear();
    draw.fade(centres, 0, 420);
    gears.forEach((g, i) => {
      draw.fade(g.pitch, 120 + i * 90, 480).stroke(g.outline, 60 + i * 140, 900);
      g.details.forEach((d, j) => draw.stroke(d, 380 + i * 120 + j * 35, 520));
    });
    draw.fade(tag1, 640, 420, 4).fade(tag2, 700, 420, 4);
    void draw.play();
  };
  const pick = (c: 'faster' | 'slower') => () => choose(c);
  const onFaster = pick('faster');
  const onSlower = pick('slower');
  btnFaster.addEventListener('click', onFaster);
  btnSlower.addEventListener('click', onSlower);

  container.append(root);
  if (opts.drawIn !== false && !rm()) playDraw();
  if (!rm()) loop.start();
  let alive = true;
  const tidy = () => alive && declutter(legend);
  tidy();
  const unwatch = watchSize(plate, tidy);
  document.fonts?.ready.then(tidy, () => undefined);

  return {
    el: root,
    replay() {
      if (!rm()) playDraw();
    },
    destroy() {
      alive = false;
      unwatch();
      loop.destroy();
      draw.cancel();
      btnFaster.removeEventListener('click', onFaster);
      btnSlower.removeEventListener('click', onSlower);
      s1.input.removeEventListener('input', onInput);
      s2.input.removeEventListener('input', onInput);
      root.remove();
    },
  };
}
