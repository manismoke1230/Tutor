/* Dev preview for src/viz (served by `vite` only; not part of the build).
 * Open /dev/viz.html#<section>. Sections: all, pairs, sizes, kinds, bars, lab,
 * lab-open, hero, hud, hud-short. Add "-rm" to force reduced motion in the
 * figures (e.g. #pairs-rm); the system setting is honoured anyway. */
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '../ui/styles/tokens.css';
import '../ui/styles/base.css';
import type { FigureSpec } from '../types';
import { h } from '../ui/dom';
import { mountFigure, mountGearHero, mountHudRings, type FigureHandle, type FigureOptions } from '../viz';

type Size = NonNullable<FigureOptions['size']>;

const app = document.getElementById('viz') as HTMLElement;
const raw = (location.hash || '#all').slice(1);
const forceRm = raw.endsWith('-rm');
const section = forceRm ? raw.slice(0, -3) : raw;
const handles: { destroy(): void }[] = [];

const SECTIONS = ['all', 'pairs', 'sizes', 'kinds', 'bars', 'lab', 'lab-open', 'lab-min', 'crowd', 'hero', 'hud', 'hud-short'];

function nav(): HTMLElement {
  return h(
    'nav',
    { class: 'vz-nav' },
    SECTIONS.map((s) => h('a', { href: `#${s}`, 'aria-current': s === section ? 'page' : null }, s)),
  );
}

function specimen(title: string, spec: FigureSpec, size: Size, caption?: string): HTMLElement {
  const holder = h('div');
  let fig: FigureHandle | null = null;
  const replay = h('button', { type: 'button', on: { click: () => fig?.replay() } }, 'replay');
  const el = h(
    'section',
    { class: 'vz-spec' },
    h('div', { class: 'vz-tag' }, h('span', { class: 'label' }, title), replay),
    holder,
    caption ? h('p', { class: 'label vz-cap' }, caption) : null,
  );
  queueMicrotask(() => {
    fig = mountFigure(holder, spec, { size, reducedMotion: forceRm ? true : undefined });
    handles.push(fig);
  });
  return el;
}

const PAIRS: [number, number, string][] = [
  [8, 40, '8T driving 40T · 5:1'],
  [12, 36, '12T driving 36T · 3:1'],
  [10, 25, '10T driving 25T · 5:2'],
  [24, 24, '24T driving 24T · 1:1'],
  [40, 8, '40T driving 8T · 1:5'],
];

function pairs(): HTMLElement[] {
  return PAIRS.map(([a, b, cap], i) =>
    specimen(
      `gear-pair · ${a}:${b}${i === 1 ? ' · highlightMesh' : ''}`,
      {
        kind: 'gear-pair',
        driverTeeth: a,
        drivenTeeth: b,
        driverRpm: i % 2 === 0 ? undefined : 300,
        names: i < 3 ? ['motor', 'wheel'] : undefined,
        highlightMesh: i === 1,
      },
      'inline',
      `Fig. ${i + 1} · ${cap}`,
    ),
  );
}

function sizes(): HTMLElement[] {
  const pair: FigureSpec = { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, names: ['motor', 'wheel'] };
  const turn: FigureSpec = { kind: 'fraction-turn', teeth: 36, count: 9, name: 'wheel' };
  return [
    specimen('gear-pair · hero', pair, 'hero', 'Fig. 1 · 12T driving 36T · 3:1'),
    specimen('gear-pair · inline', pair, 'inline'),
    specimen('gear-pair · small', pair, 'small'),
    specimen('fraction-turn · hero', turn, 'hero', 'Fig. 2 · 9 of 36 teeth pass'),
    specimen('fraction-turn · inline', turn, 'inline'),
    specimen('fraction-turn · small', turn, 'small'),
  ];
}

function kinds(): HTMLElement[] {
  return [
    specimen('gear-train · 12 · 24 · 36', { kind: 'gear-train', teeth: [12, 24, 36], driverRpm: 300, names: ['motor', 'idler', 'wheel'] }, 'inline', 'Fig. 3 · A three-gear train'),
    specimen('gear-train · 10 · 30 · 15 · 40', { kind: 'gear-train', teeth: [10, 30, 15, 40] }, 'inline'),
    specimen('fraction-turn · 24 / 6', { kind: 'fraction-turn', teeth: 24, count: 6, name: 'LEGO gear' }, 'inline', 'Fig. 4 · 6 teeth of 24'),
    specimen('fraction-turn · 8 / 3', { kind: 'fraction-turn', teeth: 8, count: 3 }, 'inline'),
    ...bars(),
  ];
}

function bars(): HTMLElement[] {
  return [
    specimen('ratio-bars · 12 : 36', { kind: 'ratio-bars', a: 12, b: 36, labelA: 'Motor gear teeth', labelB: 'Wheel gear teeth' }, 'inline', 'Fig. 5 · 36:12 = 3:1'),
    specimen('ratio-bars · 10 : 25 · small', { kind: 'ratio-bars', a: 10, b: 25, labelA: 'Motor gear', labelB: 'Wheel gear' }, 'small'),
    specimen('ratio-bars · 45 : 75 (no ticks > 60)', { kind: 'ratio-bars', a: 45, b: 75, labelA: 'Driver teeth', labelB: 'Driven teeth' }, 'inline'),
    specimen('split-bar · 300 / 3, take 1', { kind: 'split-bar', total: 300, parts: 3, take: 1, unit: 'RPM' }, 'inline', 'Fig. 6 · 300 × 1/3'),
    specimen('split-bar · 200 / 5, take 2 · hero', { kind: 'split-bar', total: 200, parts: 5, take: 2, unit: 'RPM' }, 'hero'),
    specimen('split-bar · 36 / 4, take 3 · small', { kind: 'split-bar', total: 36, parts: 4, take: 3 }, 'small'),
  ];
}

function lab(open: boolean, values: [number, number] = [12, 40]): HTMLElement[] {
  const el = specimen('gear-lab', { kind: 'gear-lab', driverTeeth: 12, drivenTeeth: 24, driverRpm: 300, minTeeth: 8, maxTeeth: 48 }, 'inline', 'Fig. 7 · Gear lab');
  if (open) {
    setTimeout(() => {
      const btn = el.querySelectorAll<HTMLButtonElement>('.fig-lab-choice')[1];
      btn?.click();
      el.querySelectorAll<HTMLInputElement>('.fig-range').forEach((range, i) => {
        range.value = String(values[i]);
        range.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }, 300);
  }
  return [el];
}

function crowd(): HTMLElement[] {
  return [
    specimen('gear-train · 8 · 8 · 8 · 8 · 8 (crowded labels)', { kind: 'gear-train', teeth: [8, 8, 8, 8, 8], driverRpm: 120, names: ['motor', 'idler', 'idler', 'idler', 'wheel'] }, 'inline'),
    specimen('gear-pair · 8:8 · small', { kind: 'gear-pair', driverTeeth: 8, drivenTeeth: 8, driverRpm: 1200, names: ['motor', 'wheel'] }, 'small'),
    specimen('gear-pair · 9:11 · highlightMesh', { kind: 'gear-pair', driverTeeth: 9, drivenTeeth: 11, highlightMesh: true, names: ['drill', 'chuck'] }, 'inline'),
  ];
}

function page(items: HTMLElement[], one = false): HTMLElement {
  return h(
    'main',
    { class: 'vz' },
    h('header', { class: 'vz-head' }, h('span', { class: 'label' }, 'TORQUE · VIZ'), nav()),
    h('div', { class: one ? 'vz-grid vz-grid--one vz-col' : 'vz-grid' }, items),
  );
}

async function heroOnly(): Promise<HTMLElement> {
  const box = h('div', { class: 'vz-heroonly' });
  const el = page([h('section', null, h('div', { class: 'vz-tag' }, h('span', { class: 'label' }, 'hero · 12:36 · three.js')), box)], true);
  app.append(el);
  const hero = await mountGearHero(box, { driverTeeth: 12, drivenTeeth: 36, reducedMotion: forceRm ? true : undefined });
  handles.push(hero);
  return el;
}

async function boot(short: boolean): Promise<void> {
  const ring = h('div', { class: 'vz-ring' });
  const hudBox = h('div', { class: 'vz-hud' });
  const gearBox = h('div', { class: 'vz-gear' });
  ring.append(hudBox, gearBox);
  const wrap = h('div', { class: 'vz-boot' }, ring, h('p', { class: 'label vz-boot-text' }, 'SYSTEMS ONLINE'));
  app.append(wrap);
  const hud = mountHudRings(hudBox, { reducedMotion: forceRm ? true : undefined });
  handles.push(hud);
  const heroP = mountGearHero(gearBox, { driverTeeth: 12, drivenTeeth: 36, reducedMotion: forceRm ? true : undefined });
  await (short ? hud.playShort() : hud.play());
  handles.push(await heroP);
}

async function main(): Promise<void> {
  switch (section) {
    case 'pairs':
      app.append(page(pairs()));
      break;
    case 'sizes':
      app.append(page(sizes(), true));
      break;
    case 'kinds':
      app.append(page(kinds()));
      break;
    case 'bars':
      app.append(page(bars()));
      break;
    case 'lab':
    case 'lab-open':
      app.append(page(lab(section === 'lab-open'), true));
      break;
    case 'lab-min':
      app.append(page(lab(true, [8, 9]), true));
      break;
    case 'crowd':
      app.append(page(crowd()));
      break;
    case 'hero':
      await heroOnly();
      break;
    case 'hud':
    case 'hud-short':
      await boot(section === 'hud-short');
      break;
    default:
      app.append(page([...pairs(), ...sizes(), ...kinds(), ...lab(false)]));
  }
}

window.addEventListener('hashchange', () => location.reload());
void main();
