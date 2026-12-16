/* Dev gallery for the week 2–12 figure kinds (served by `vite` only; not part
 * of the build). Open /dev/figures.html, or /dev/figures.html#<kind> for one
 * kind. Add "-rm" to force reduced motion (e.g. #crank-rm); the system setting
 * is honoured anyway. */
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '../ui/styles/tokens.css';
import '../ui/styles/base.css';
import type { FigureSpec } from '../types';
import { h } from '../ui/dom';
import { mountFigure, type FigureHandle, type FigureOptions } from '../viz';

type Size = NonNullable<FigureOptions['size']>;
type Item = { title: string; spec: FigureSpec; size?: Size; caption?: string };

const GALLERY: Record<string, Item[]> = {
  'fraction-bars': [
    { title: '3/8 vs 5/16', spec: { kind: 'fraction-bars', rows: [{ parts: 8, take: 3, label: '3/8' }, { parts: 16, take: 5, label: '5/16' }] }, caption: 'Fig. 1 · Which is bigger?' },
    { title: 'adding thirds and sixths', spec: { kind: 'fraction-bars', rows: [{ parts: 3, take: 1, label: '1/3' }, { parts: 6, take: 1, label: '1/6' }, { parts: 6, take: 0, label: 'sum' }] } },
    { title: 'one bar', spec: { kind: 'fraction-bars', rows: [{ parts: 12, take: 7 }] }, size: 'small' },
  ],
  'number-line': [
    { title: 'quarters with marks', spec: { kind: 'number-line', min: 0, max: 2, step: 0.25, den: 4, marks: [{ at: 0.75, label: 'A' }, { at: 1.5, label: 'B' }] } },
    { title: 'jumps', spec: { kind: 'number-line', min: -5, max: 5, step: 1, jumps: [{ from: -3, to: 2, label: '+5' }, { from: 2, to: 4, label: '+2' }], marks: [{ at: -3, label: 'start' }] } },
    { title: 'rate steps', spec: { kind: 'number-line', min: 0, max: 300, step: 25, jumps: [{ from: 0, to: 60, label: '60 mi' }, { from: 60, to: 120, label: '60 mi' }, { from: 120, to: 180, label: '60 mi' }] } },
    { title: 'x < 3 (open)', spec: { kind: 'number-line', min: -2, max: 6, step: 1, ray: { from: 3, dir: 'left', closed: false } } },
    { title: 'x ≥ −1 (closed) · eighths', spec: { kind: 'number-line', min: -2, max: 2, step: 0.125, den: 8, ray: { from: -1, dir: 'right', closed: true } } },
  ],
  'coord-plane': [
    {
      title: 'every plot kind',
      spec: {
        kind: 'coord-plane',
        x: [-5, 5],
        y: [-5, 5],
        points: [{ x: 1, y: 3, label: 'A' }, { x: -2, y: -1, label: 'B', open: true }],
        plots: [
          { kind: 'shade', m: -1, b: -2, side: 'below' },
          { kind: 'line', m: 2, b: 1, label: 'y = 2x + 1' },
          { kind: 'vline', x: -4, dashed: true, label: 'x = −4' },
          { kind: 'segment', from: [-4, 4], to: [-1, 2], label: 'AB' },
          { kind: 'polyline', pts: [[0, -4], [2, -2], [4, -3]] },
          { kind: 'quadratic', a: 0.5, b: 0, c: -3, label: 'parabola' },
        ],
      },
    },
    { title: 'slope triangle', spec: { kind: 'coord-plane', x: [-1, 6], y: [-1, 6], points: [{ x: 1, y: 1, label: '(1, 1)' }, { x: 4, y: 5, label: '(4, 5)' }], plots: [{ kind: 'line', m: 4 / 3, b: -1 / 3 }], slopeTriangle: { from: [1, 1], to: [4, 5] } } },
    { title: 'falling slope, custom labels', spec: { kind: 'coord-plane', x: [0, 8], y: [0, 6], axisLabels: ['time (s)', 'height (m)'], plots: [{ kind: 'line', m: -0.75, b: 6 }], slopeTriangle: { from: [0, 6], to: [4, 3], riseLabel: '−3', runLabel: '4' } } },
    { title: 'exponential growth', spec: { kind: 'coord-plane', x: [0, 10], y: [0, 1000], grid: 100, axisLabels: ['hours', 'bacteria'], plots: [{ kind: 'exp', a: 10, base: 1.6, label: 'growth' }], points: [{ x: 0, y: 10 }] } },
    { title: 'inequality', spec: { kind: 'coord-plane', x: [-4, 4], y: [-4, 4], plots: [{ kind: 'shade', m: 0.5, b: 1, side: 'above' }, { kind: 'line', m: 0.5, b: 1, dashed: true }] }, size: 'small' },
  ],
  'right-triangle': [
    { title: 'plain · angle at base', spec: { kind: 'right-triangle', a: '3 m', b: '4 m', c: '?', angle: { at: 'base', label: 'θ' } } },
    { title: 'ramp', spec: { kind: 'right-triangle', a: '12 ft', b: '2 ft', c: '?', skin: 'ramp', shape: [6, 1], angle: { at: 'base', label: 'θ' } } },
    { title: 'ladder · angle at top', spec: { kind: 'right-triangle', a: '6 ft', c: '20 ft', b: '?', skin: 'ladder', shape: [1, 3], angle: { at: 'top', label: '20°' } } },
    { title: 'robot arm', spec: { kind: 'right-triangle', a: '30 cm', b: '40 cm', c: 'reach', skin: 'arm', angle: { at: 'base', label: 'θ' } } },
    { title: 'tall', spec: { kind: 'right-triangle', a: 'x', b: '√3', c: '2', shape: [1, 1.732], angle: { at: 'top', label: '30°' } }, size: 'small' },
  ],
  circle: [
    { title: 'radius + diameter', spec: { kind: 'circle', show: ['radius', 'diameter'], radiusLabel: '4 in' } },
    { title: 'wheel · circumference', spec: { kind: 'circle', show: ['circumference', 'radius'], wheel: true, circumferenceLabel: 'C = ?' } },
    { title: 'one turn rolled out', spec: { kind: 'circle', show: ['diameter'], diameterLabel: '26 in', roll: true, circumferenceLabel: '? in' } },
  ],
  cylinder: [
    { title: 'bore, stroke, volume', spec: { kind: 'cylinder', boreLabel: '86 mm', strokeLabel: '86 mm', volumeLabel: 'V = ?' } },
    { title: 'no volume', spec: { kind: 'cylinder', boreLabel: '8 cm', strokeLabel: '10 cm' }, size: 'small' },
  ],
  'unit-chain': [
    { title: 'one step', spec: { kind: 'unit-chain', start: '3 mi', steps: [{ factor: '5280 ft / 1 mi', to: '? ft' }] } },
    { title: 'two steps', spec: { kind: 'unit-chain', start: '60 mi/h', steps: [{ factor: '5280 ft / 1 mi', to: 'ft/h' }, { factor: '1 h / 3600 s', to: '? ft/s' }] } },
  ],
  balance: [
    { title: 'equation', spec: { kind: 'balance', left: '2x + 3', right: '11', note: 'Both sides weigh the same.' } },
    { title: 'longer loads', spec: { kind: 'balance', left: '3(x − 2) + 4', right: 'x + 10' } },
  ],
  vector: [
    { title: '30° with components', spec: { kind: 'vector', angleDeg: 30, magLabel: '120 N', xLabel: 'Fx = ?', yLabel: 'Fy' } },
    { title: '135°', spec: { kind: 'vector', angleDeg: 135, magLabel: '50 m/s', xLabel: 'vx', yLabel: 'vy' } },
    { title: 'no components', spec: { kind: 'vector', angleDeg: 60, magLabel: '9.8 N', showComponents: false }, size: 'small' },
  ],
  'powers-of-ten': [
    { title: 'with marks', spec: { kind: 'powers-of-ten', from: 0, to: 6, marks: [{ exp: 3, label: 'kilo' }, { exp: 3.5, label: 'engine RPM' }, { exp: 6, label: 'mega' }] } },
    { title: 'small and big', spec: { kind: 'powers-of-ten', from: -3, to: 3, marks: [{ exp: -3, label: 'milli' }, { exp: -2, label: 'centi' }, { exp: 0, label: 'one' }, { exp: 3, label: 'kilo' }] } },
  ],
  table: [
    { title: 'function table · highlight', spec: { kind: 'table', head: ['x', 'y'], rows: [['0', '1'], ['1', '3'], ['2', '5'], ['3', '?']], highlight: 3 } },
    { title: 'unit rates', spec: { kind: 'table', head: ['Gear', 'Teeth', 'RPM'], rows: [['motor', '12', '300'], ['idler', '24', '150'], ['wheel', '36', '?']] } },
  ],
  'similar-triangles': [
    { title: 'matching sides', spec: { kind: 'similar-triangles', small: ['3', '4', '5'], big: ['6', '?', '10'] } },
    { title: 'shadows', spec: { kind: 'similar-triangles', small: ['2 m', '1.6 m', ''], big: ['15 m', 'x', ''] } },
  ],
  crank: [
    { title: 'turning', spec: { kind: 'crank', angleDeg: 40, radiusLabel: 'r = 5 cm', heightLabel: 'h', animate: true } },
    { title: 'still · 120°', spec: { kind: 'crank', angleDeg: 120, radiusLabel: 'r', heightLabel: 'h = ?' } },
  ],
  'percent-bar': [
    { title: '25% of $80', spec: { kind: 'percent-bar', percent: 25, wholeLabel: '$80', partLabel: '?' } },
    { title: 'tip', spec: { kind: 'percent-bar', percent: 15, wholeLabel: '$40 meal', partLabel: 'tip' } },
    { title: 'done', spec: { kind: 'percent-bar', percent: 70, partLabel: 'done' }, size: 'small' },
  ],
  // Long labels and extreme values: nothing should overflow, throw or overlap badly.
  edge: [
    { title: 'long fraction labels', spec: { kind: 'fraction-bars', rows: [{ parts: 40, take: 13, label: 'thirteen fortieths of the tank' }, { parts: 3, take: 3, label: 'all of it' }] } },
    { title: 'dense number line', spec: { kind: 'number-line', min: -100, max: 100, step: 1, marks: [{ at: -37, label: 'low point of the day' }, { at: -30, label: 'next' }, { at: 98, label: 'boiling-ish' }] } },
    { title: 'long axis names', spec: { kind: 'coord-plane', x: [-2, 12], y: [-3, 40], grid: 5, axisLabels: ['distance travelled in miles', 'fuel left in the tank (gallons)'], points: [{ x: 11.5, y: 39, label: 'a far corner point' }], plots: [{ kind: 'line', m: -3, b: 36, label: 'fuel used at a steady rate' }] } },
    { title: 'long side labels', spec: { kind: 'right-triangle', a: '12.75 meters of ground', b: '9.3 m up the wall', c: 'hypotenuse = ?', skin: 'ladder', shape: [1, 4], angle: { at: 'base', label: '76°' } } },
    { title: 'long chain', spec: { kind: 'unit-chain', start: '1 light-year', steps: [{ factor: '9.46 × 10¹² km / 1 ly', to: 'km' }, { factor: '1000 m / 1 km', to: 'm' }, { factor: '100 cm / 1 m', to: '? cm' }] } },
    { title: 'long loads', spec: { kind: 'balance', left: '4(2x − 3) + 7x − 15 + 3', right: '2(x + 9) − 4', note: 'Take the same amount off both pans and the beam stays level.' } },
    { title: 'wide table', spec: { kind: 'table', head: ['Hours worked', 'Pay before tax', 'Tax withheld', 'Take-home pay'], rows: [['10', '$150.00', '$22.50', '$127.50'], ['20', '$300.00', '$45.00', '?']], highlight: 1 } },
    { title: 'tiny angle vector', spec: { kind: 'vector', angleDeg: 8, magLabel: '2400 N pulling the trailer', xLabel: 'Fx', yLabel: 'Fy = ?' } },
    { title: 'percent near the edge', spec: { kind: 'percent-bar', percent: 3, wholeLabel: 'the whole class of 32 students', partLabel: 'students who were absent' } },
  ],
};

const app = document.getElementById('figures') as HTMLElement;
const raw = decodeURIComponent((location.hash || '#all').slice(1));
const forceRm = raw.endsWith('-rm');
const section = forceRm ? raw.slice(0, -3) : raw;
const handles: FigureHandle[] = [];

function specimen(item: Item): HTMLElement {
  const holder = h('div');
  let fig: FigureHandle | null = null;
  const replay = h('button', { type: 'button', on: { click: () => fig?.replay() } }, 'replay');
  const el = h(
    'section',
    { class: 'fg-spec' },
    h('div', { class: 'fg-tag' }, h('span', { class: 'label' }, `${item.title}${item.size && item.size !== 'inline' ? ` · ${item.size}` : ''}`), replay),
    holder,
    item.caption ? h('p', { class: 'label fg-cap' }, item.caption) : null,
  );
  queueMicrotask(() => {
    fig = mountFigure(holder, item.spec, { size: item.size ?? 'inline', reducedMotion: forceRm ? true : undefined });
    handles.push(fig);
  });
  return el;
}

const kinds = Object.keys(GALLERY).filter((k) => (section === 'all' && k !== 'edge') || section === k);
app.append(
  h(
    'main',
    { class: 'fg' },
    h(
      'header',
      { class: 'fg-head' },
      h('span', { class: 'label' }, 'TORQUE · FIGURES · WEEKS 2–12'),
      h(
        'nav',
        { class: 'fg-nav' },
        ['all', ...Object.keys(GALLERY)].map((k) => h('a', { href: `#${k}`, 'aria-current': k === section ? 'page' : null }, k)),
      ),
    ),
    kinds.map((k) => h('section', { class: 'fg-kind', id: `k-${k}` }, h('h2', null, k), h('div', { class: 'fg-grid' }, GALLERY[k].map(specimen)))),
  ),
);

window.addEventListener('hashchange', () => location.reload());
