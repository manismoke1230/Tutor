/* The on-screen calculator: four functions, √, x², π and brackets, in the HUD style.
 * openCalculator() shows it (a panel on laptops, a sheet on phones) and returns a close
 * function. It never fills in an answer: the learner copies the number by hand.
 * ALEKS shows its own calculator only on some problems, so the session offers this one only
 * where a template says `calculator: true`. */
import '../styles/tools.css';
import { h } from '../dom';
import * as motion from '../motion';

export interface CalculatorOptions {
  /** Shown in the title bar, e.g. "Calculator". */
  title?: string;
  onClose?: () => void;
}

/* ── The arithmetic (pure) ────────────────────────────────────────────── */

type Tok = { t: 'num'; v: number } | { t: 'op'; v: '+' | '-' | '*' | '/' | '^' } | { t: '(' } | { t: ')' } | { t: 'sqrt' } | { t: 'pi' };

function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  const s = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/²/g, '^2');
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const num = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (num) {
      out.push({ t: 'num', v: Number(num[1]) });
      i += num[1].length;
    } else if ('+-*/^'.includes(c)) {
      out.push({ t: 'op', v: c as '+' });
      i++;
    } else if (c === '(' || c === ')') {
      out.push({ t: c });
      i++;
    } else if (c === '√') {
      out.push({ t: 'sqrt' });
      i++;
    } else if (s.startsWith('sqrt', i)) {
      out.push({ t: 'sqrt' });
      i += 4;
    } else if (c === 'π') {
      out.push({ t: 'pi' });
      i++;
    } else if (s.startsWith('pi', i)) {
      out.push({ t: 'pi' });
      i += 2;
    } else {
      return null;
    }
  }
  return out;
}

/** Evaluate a calculator expression. Returns null for anything that isn't a finite number.
 *  Precedence: brackets, √ and powers, then × ÷, then + −; "2π" and "3(4)" multiply. */
export function evaluate(src: string): number | null {
  const toks = tokenize(src);
  if (!toks || !toks.length) return null;
  let i = 0;
  const peek = () => toks[i];
  const startsFactor = (t: Tok | undefined) => !!t && (t.t === 'num' || t.t === '(' || t.t === 'sqrt' || t.t === 'pi');

  const primary = (): number => {
    const t = toks[i++];
    if (!t) throw new Error('end');
    if (t.t === 'num') return t.v;
    if (t.t === 'pi') return Math.PI;
    if (t.t === '(') {
      const v = sum();
      if (peek()?.t === ')') i++;
      return v;
    }
    if (t.t === 'sqrt') {
      const v = power();
      if (v < 0) throw new Error('domain');
      return Math.sqrt(v);
    }
    if (t.t === 'op' && t.v === '-') return -power();
    if (t.t === 'op' && t.v === '+') return power();
    throw new Error('syntax');
  };
  const power = (): number => {
    const base = primary();
    const t = peek();
    if (t?.t === 'op' && t.v === '^') {
      i++;
      return base ** power();
    }
    return base;
  };
  const product = (): number => {
    let v = power();
    for (;;) {
      const t = peek();
      if (t?.t === 'op' && (t.v === '*' || t.v === '/')) {
        i++;
        const r = power();
        v = t.v === '*' ? v * r : v / r;
      } else if (startsFactor(t)) {
        v *= power();
      } else return v;
    }
  };
  const sum = (): number => {
    let v = product();
    for (;;) {
      const t = peek();
      if (t?.t === 'op' && (t.v === '+' || t.v === '-')) {
        i++;
        const r = product();
        v = t.v === '+' ? v + r : v - r;
      } else return v;
    }
  };
  try {
    const v = sum();
    if (i < toks.length) return null;
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Up to ten significant digits, no trailing zeros, no "-0". */
export function formatResult(v: number): string {
  if (Object.is(v, -0) || Math.abs(v) < 1e-12) return '0';
  const abs = Math.abs(v);
  if (abs >= 1e10 || abs < 1e-6) return v.toExponential(6).replace(/\.?0+e/, 'e');
  return String(Number(v.toPrecision(10)));
}

/* ── The panel ────────────────────────────────────────────────────────── */

let openClose: (() => void) | null = null;

const KEYS: { label: string; insert?: string; act?: 'clear' | 'back' | 'equals'; wide?: boolean; aria?: string }[] = [
  { label: 'C', act: 'clear', aria: 'Clear' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' },
  { label: '⌫', act: 'back', aria: 'Delete' },
  { label: '√', insert: '√', aria: 'Square root' },
  { label: 'x²', insert: '²', aria: 'Squared' },
  { label: 'π', insert: 'π', aria: 'Pi' },
  { label: '÷', insert: '÷', aria: 'Divide' },
  { label: '7', insert: '7' },
  { label: '8', insert: '8' },
  { label: '9', insert: '9' },
  { label: '×', insert: '×', aria: 'Times' },
  { label: '4', insert: '4' },
  { label: '5', insert: '5' },
  { label: '6', insert: '6' },
  { label: '−', insert: '−', aria: 'Minus' },
  { label: '1', insert: '1' },
  { label: '2', insert: '2' },
  { label: '3', insert: '3' },
  { label: '+', insert: '+', aria: 'Plus' },
  { label: '0', insert: '0' },
  { label: '.', insert: '.', aria: 'Point' },
  { label: '=', act: 'equals', wide: true, aria: 'Equals' },
];

export function openCalculator(anchor: HTMLElement, opts: CalculatorOptions = {}): () => void {
  openClose?.();
  let expr = '';
  let shown = '0';
  let done = false;

  const exprEl = h('p', { class: 'calc-expr readout', 'aria-hidden': 'true' });
  const valueEl = h('p', { class: 'calc-value readout', 'aria-live': 'polite', 'data-calc': 'value' }, '0');
  const update = () => {
    exprEl.textContent = expr || ' ';
    valueEl.textContent = shown;
  };
  const press = (k: (typeof KEYS)[number]) => {
    if (k.act === 'clear') {
      expr = '';
      shown = '0';
      done = false;
    } else if (k.act === 'back') {
      expr = done ? '' : expr.slice(0, -1);
      done = false;
      const v = evaluate(expr);
      shown = expr ? (v === null ? shown : formatResult(v)) : '0';
    } else if (k.act === 'equals') {
      const v = evaluate(expr);
      shown = v === null ? 'Check the expression' : formatResult(v);
      if (v !== null) {
        expr = formatResult(v);
        done = true;
      }
    } else if (k.insert) {
      // After "=", a digit starts fresh and an operator keeps going from the result.
      if (done && /[\d.√π(]/.test(k.insert)) expr = '';
      done = false;
      expr += k.insert;
      const v = evaluate(expr);
      if (v !== null) shown = formatResult(v);
    }
    update();
  };

  const keys = KEYS.map((k) => {
    const b = h(
      'button',
      { type: 'button', class: `calc-key${k.act === 'equals' ? ' is-equals' : ''}${k.act === 'clear' || k.act === 'back' ? ' is-quiet' : ''}${k.wide ? ' is-wide' : ''}`, 'aria-label': k.aria ?? k.label, 'data-calc': `key-${k.label}`, on: { click: () => press(k) } },
      k.label,
    );
    motion.press(b);
    return b;
  });
  const closeBtn = h('button', { type: 'button', class: 'calc-close', 'aria-label': 'Close calculator', 'data-calc': 'close', on: { click: () => close() } }, '×');
  const panel = h(
    'div',
    { class: 'calc', role: 'dialog', 'aria-label': opts.title ?? 'Calculator', 'data-calc': 'panel', tabindex: '-1' },
    h('div', { class: 'calc-bar' }, h('span', { class: 'label' }, opts.title ?? 'Calculator'), closeBtn),
    h('div', { class: 'calc-screen' }, exprEl, valueEl),
    h('div', { class: 'calc-keys' }, keys),
    h('p', { class: 'calc-note' }, 'Copy the number into your answer yourself.'),
  );
  update();

  const byKey: Record<string, string> = { '*': '×', x: '×', '/': '÷', '-': '−', '+': '+', '(': '(', ')': ')', '.': '.', p: 'π', r: '√', '^': 'x²' };
  const onKey = (ev: KeyboardEvent) => {
    if (!panel.contains(document.activeElement)) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
      anchor.focus?.({ preventScroll: true });
      return;
    }
    let k: (typeof KEYS)[number] | undefined;
    if (/^\d$/.test(ev.key)) k = KEYS.find((x) => x.label === ev.key);
    else if (ev.key === 'Enter' || ev.key === '=') k = KEYS.find((x) => x.act === 'equals');
    else if (ev.key === 'Backspace') k = KEYS.find((x) => x.act === 'back');
    else if (ev.key in byKey) k = KEYS.find((x) => x.label === byKey[ev.key]);
    if (!k) return;
    ev.preventDefault();
    ev.stopPropagation();
    press(k);
  };
  document.addEventListener('keydown', onKey, true);
  document.body.append(panel);
  void motion.rise(panel, { distance: 10, duration: 360 });
  panel.focus({ preventScroll: true });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    panel.remove();
    if (openClose === close) openClose = null;
    opts.onClose?.();
  };
  openClose = close;
  return close;
}
