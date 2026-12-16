/* Week 2 helpers on top of the shared kit: piece names, mixed numbers in TeX and plain text,
 * exact decimals, fraction-bar figures, answer specs for lengths, and a rule list that skips
 * slips whose result happens to equal the answer. */
import type { AnswerSpec, ContextId, FigureSpec, ParsedAnswer, TML } from '../../../types';
import { defineTemplate, fr, fractionAnswer, gcd, isWhole, lcm, m, rule, simplify, t, type DefinedTemplate, type Probe, type Rule, type TemplateDef } from '../../shared/kit';

export { lcm };

/* ── Piece names: "eighth", "sixteenths" ──────────────────────────────── */

const UNITS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
const TENS = ['', '', 'twent', 'thirt', 'fort', 'fift', 'sixt', 'sevent', 'eight', 'ninet'];
const TENS_WORD = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "eighth", "twenty-fourth", "sixty-fourth" (2 to 99). */
function ordinal(d: number): string {
  if (d < 20) return UNITS[d];
  const tens = Math.floor(d / 10);
  const rest = d % 10;
  return rest === 0 ? `${TENS[tens]}ieth` : `${TENS_WORD[tens]}-${UNITS[rest]}`;
}

/** The name of a piece of size 1/d: "half", "quarter", "sixteenth". Plural when k ≠ 1. */
export function piece(d: number, k = 1): string {
  if (d === 2) return k === 1 ? 'half' : 'halves';
  if (d === 4) return k === 1 ? 'quarter' : 'quarters';
  if (d < 2 || d > 99) return k === 1 ? `1/${d}` : `pieces of 1/${d}`;
  return k === 1 ? ordinal(d) : `${ordinal(d)}s`;
}

/** "3 eighths", "1 quarter". */
export const pieces = (k: number, d: number): string => `${k} ${piece(d, k)}`;

/* ── Fractions and mixed numbers ──────────────────────────────────────── */

/** TeX for num/den as written: a whole, a proper fraction, or a mixed number (2\frac{3}{4}). */
export function mixTex(num: number, den: number): string {
  if (den === 1) return t(num);
  const w = Math.floor(num / den);
  const r = num - w * den;
  if (r === 0) return t(w);
  if (w === 0) return fr(r, den);
  return `${t(w)}${fr(r, den)}`;
}

/** Inline TML for num/den as a mixed number. */
export const Mx = (num: number, den: number): TML => m(mixTex(num, den));

/** Inline TML for num/den in lowest terms, as a mixed number when it's more than 1. */
export const MxS = (num: number, den: number): TML => {
  const [a, b] = simplify(num, den);
  return Mx(a, b);
};

/** Plain text: "2 3/4", "3/4", "3". */
export function mixPlain(num: number, den: number): string {
  if (den === 1) return String(num);
  const w = Math.floor(num / den);
  const r = num - w * den;
  if (r === 0) return String(w);
  return w === 0 ? `${r}/${den}` : `${w} ${r}/${den}`;
}

/** An improper fraction as TeX ("\frac{11}{4}"), never a mixed number. */
export const impTex = (num: number, den: number): string => (den === 1 ? t(num) : fr(num, den));

/** True when num/den is in lowest terms. */
export const lowest = (num: number, den: number): boolean => gcd(num, den) === 1;

/** a/b + c/d (or minus) in lowest terms. */
export function addQ(a: number, b: number, c: number, d: number, sign = 1): [number, number] {
  const L = lcm(b, d);
  return simplify(a * (L / b) + sign * c * (L / d), L);
}

/** TeX: "\frac{3}{8} = \frac{3 \times 2}{8 \times 2} = \frac{6}{16}" without the middle (short for phones). */
export const renameTex = (n: number, d: number, L: number): string => `${fr(n, d)} = ${fr((n * L) / d, L)}`;

/* ── Decimals ─────────────────────────────────────────────────────────── */

/** An exact decimal for text and TeX: 0.375, 0.0625, 3.875. With `places`, padded: 0.370. */
export function dec(x: number, places?: number): string {
  if (places !== undefined) return x.toFixed(places);
  return String(Number(x.toFixed(6)));
}

/** How many decimal places a number is written with (0.005 → 3, 1.75 → 2). */
export function placesOf(x: number): number {
  const s = dec(x);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

/** "tenths", "hundredths", "thousandths", "ten-thousandths". */
export function placeName(places: number, k = 2): string {
  const one = ['one', 'tenth', 'hundredth', 'thousandth', 'ten-thousandth'][places] ?? `${places}-place unit`;
  return k === 1 ? one : `${one}s`;
}

/* ── Figures ──────────────────────────────────────────────────────────── */

export interface BarRow {
  parts: number;
  take: number;
  label?: string;
}

/** One bar: n of d pieces shaded, labeled "n/d" (or `label`). */
export const bar = (n: number, d: number, label?: string): BarRow => ({ parts: d, take: n, label: label ?? `${n}/${d}` });

export const bars = (...rows: BarRow[]): FigureSpec => ({ kind: 'fraction-bars', rows });

/** A teaching picture of renaming that never uses the problem's own fractions. */
export function renamePicture(avoid: number[], answer?: number): { fig: FigureSpec; caption: string; text: TML } {
  const options: Array<[number, number, number]> = [[1, 2, 4], [1, 3, 6], [1, 4, 8], [2, 3, 6], [1, 5, 10], [3, 4, 8]];
  const notAnswer = ([n, d]: [number, number, number]): boolean => answer === undefined || Math.abs(n / d - answer) > 1e-9;
  const pick = options.find((o) => notAnswer(o) && !avoid.includes(o[1]) && !avoid.includes(o[2])) ?? options.find(notAnswer)!;
  const [n, d, L] = pick;
  const k = L / d;
  return {
    fig: bars(bar(n, d), bar(n * k, L)),
    caption: `${n}/${d} and ${n * k}/${L}: the same length, cut into smaller pieces`,
    text: `Cutting every ${piece(d)} into ${k} pieces makes ${piece(L, 2)}: ${m(`${fr(n, d)} = ${fr(n * k, L)}`)}. The amount stays the same.`,
  };
}

/* ── Answers ──────────────────────────────────────────────────────────── */

const MIXED_SAMPLES: ReadonlyArray<[number, number, number]> = [[1, 3, 4], [2, 1, 8], [3, 5, 16], [1, 1, 2]];

/** A format example for a mixed-number answer that is never the answer. */
export function mixedPlaceholder(num: number, den: number): string {
  const v = num / den;
  const s = MIXED_SAMPLES.find(([w, a, b]) => Math.abs(w + a / b - v) > 1e-9) ?? MIXED_SAMPLES[0];
  return `like ${s[0]} ${s[1]}/${s[2]}`;
}

/** A fraction answer in lowest terms (mixed numbers accepted), with a mixed placeholder when it's more than 1. */
export function lengthAnswer(num: number, den: number, unit: string): AnswerSpec {
  const spec = fractionAnswer(num, den, { simplest: true, unit });
  if (spec.value > 1 && spec.den !== 1) spec.placeholder = mixedPlaceholder(spec.num ?? num, spec.den ?? den);
  return spec;
}

const DECIMAL_SAMPLES = ['0.25', '0.6', '0.125', '1.5'];

/** A format example for a decimal answer that is never the answer. */
export function decimalPlaceholder(value: number): string {
  return `like ${DECIMAL_SAMPLES.find((s) => Math.abs(Number(s) - value) > 1e-9) ?? '0.6'}`;
}

/** An exact decimal answer. */
export function exactDecimal(value: number, unit: string): AnswerSpec {
  const spec: AnswerSpec = { kind: 'number', value, placeholder: decimalPlaceholder(value) };
  if (unit) spec.unit = unit;
  return spec;
}

/* ── Probes and rules ─────────────────────────────────────────────────── */

const valueOf = (p: ParsedAnswer): number | null => (p.ok && p.value !== undefined && Number.isFinite(p.value) ? p.value : null);

/** A typed fraction (or mixed number) exactly one piece away from num/den, counting pieces of the typed size. */
export const onePieceOff = (num: number, den: number): Probe => (p) => {
  if ((p.form !== 'fraction' && p.form !== 'mixed') || p.num === undefined || p.den === undefined || p.den <= 0) return false;
  return Math.abs(p.num * den - num * p.den) === den;
};

/** A typed number equal to x (exact, for decimals). */
export const isExactly = (x: number): Probe => (p) => {
  const v = valueOf(p);
  return v !== null && Math.abs(v - x) <= 1e-9 * Math.max(1, Math.abs(x));
};

/** A mixed number typed with a fraction part of a whole or more, like 5 11/8. */
export function improperMixed(p: ParsedAnswer): [number, number] | null {
  if (p.form !== 'mixed') return null;
  const mm = /(\d+)\s+(\d+)\s*\/\s*(\d+)/.exec(p.raw.replace(/[⁄∕÷]/g, '/'));
  if (!mm) return null;
  const n = Number(mm[2]);
  const d = Number(mm[3]);
  return d > 0 && n >= d ? [n, d] : null;
}

/** Collects misconception rules, skipping any whose wrong value equals the answer or an earlier rule's value. */
export class Rules {
  readonly list: Rule[] = [];
  private readonly seen: number[] = [];

  constructor(private readonly answer: number) {}

  /** A slip that lands on `value`. Skipped when value isn't finite, equals the answer or was seen. */
  at(tag: Rule['tag'], value: number, test: Probe, say: Rule['say']): this {
    if (!Number.isFinite(value)) return this;
    const same = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y));
    if (same(value, this.answer) || this.seen.some((v) => same(v, value))) return this;
    this.seen.push(value);
    this.list.push(rule(tag, test, say));
    return this;
  }

  /** A rule that doesn't stand for one wrong value (a calculation slip, a choice). */
  add(r: Rule): this {
    this.list.push(r);
    return this;
  }
}

/** True for whole numbers (re-exported for templates). */
export { isWhole };

/* ── Templates ────────────────────────────────────────────────────────── */

/** Curated seeds that fail their own template's fits() check. The tests expect none. */
export const CURATED_MISFITS: string[] = [];

/** defineTemplate(), noting any curated seed that its own fits() would reject. */
export function defineChecked<P, C extends ContextId>(def: TemplateDef<P, C>): DefinedTemplate<P, C> {
  def.curated.forEach((c, i) => {
    if (!def.fits(c.params, c.context)) CURATED_MISFITS.push(`${def.id} seed ${i} (${c.context})`);
  });
  return defineTemplate<P, C>(def);
}
