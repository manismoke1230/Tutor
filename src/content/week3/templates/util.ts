/* Week 3 helpers on top of the shared kit: exact decimals and money for prose and TeX, answer
 * specs with safe format examples, a rule list that skips slips landing on the answer, choice
 * steps whose right option moves around, and small table figures. */
import type { AnswerSpec, ContextId, FigureSpec, GuidedStep, MistakeTag, ParsedAnswer, TML } from '../../../types';
import {
  choiceAnswer, decimalAnswer, defineTemplate, hashString, isChoice, rule, step,
  type DefinedTemplate, type Probe, type Rule, type TemplateDef,
} from '../../shared/kit';

/* ── Numbers ──────────────────────────────────────────────────────────── */

/** Equal within a whisker (floating point). */
export const same = (x: number, y: number): boolean => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y));

/** x rounded to `places` decimal places. */
export const roundTo = (x: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(x * f + (x >= 0 ? 1e-9 : -1e-9)) / f;
};

/** x cut off (not rounded) at `places` decimal places. */
export const cutTo = (x: number, places: number): number => {
  const f = 10 ** places;
  return Math.trunc(x * f + 1e-9) / f;
};

function commas(s: string): string {
  const [int, frac] = s.split('.');
  const neg = int.startsWith('-');
  const digits = neg ? int.slice(1) : int;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${grouped}${frac !== undefined ? `.${frac}` : ''}`;
}

/** Prose number: exact to 4 places, thousands with a comma ("1,200", "0.025", "7.5"). */
export const d = (x: number): string => commas(String(Number(x.toFixed(4))));

/** TeX number: like d() with {,} for thousands. */
export const dt = (x: number): string => d(x).replace(/,/g, '{,}');

/** Inline math for one number. */
export const M = (tex: string): TML => `$${tex}$`;

/** Money with cents: "11.25", "1,299.00". */
export const cents = (x: number): string => commas(x.toFixed(2));

/** Prose money: "\$11.25" (a literal dollar sign in TML). */
export const usd = (x: number): TML => '\\$' + cents(x);

/** Money inside TeX: "11.25" with {,} (no dollar sign, which reads badly in math). */
export const centsT = (x: number): string => cents(x).replace(/,/g, '{,}');

/** A percent for prose: "15%", "12.5%". */
export const pc = (x: number): string => `${d(x)}%`;

/** A percent inside TeX. */
export const pcT = (x: number): string => `${dt(x)}\\%`;

/* ── Answers ──────────────────────────────────────────────────────────── */

const SAMPLES = ['12', '7.5', '40', '0.25', '150', '3.2'];

/** A format example ("like 12") that is never within `tol` of the answer. */
export function ph(value: number, tol = 1e-9, samples: string[] = SAMPLES): string {
  const s = samples.find((x) => Math.abs(Number(x) - value) > tol + 1e-9) ?? '99';
  return `like ${s}`;
}

/** An exact number answer with a safe format example. */
export function exact(value: number, unit: string): AnswerSpec {
  const spec: AnswerSpec = { kind: 'number', value, placeholder: ph(value) };
  if (unit) spec.unit = unit;
  return spec;
}

/** A rounded number answer: anything within half a unit of the last place asked for. */
export function rounded(value: number, places: number, unit: string): AnswerSpec {
  const samples = places === 2 ? ['4.75', '0.38', '12.09'] : places === 1 ? ['12.5', '7.2', '30.4'] : ['0.125', '0.62', '0.083'];
  return decimalAnswer(value, places, unit, ph(value, 0.5 * 10 ** -places, samples));
}

/* ── Probes and rules ─────────────────────────────────────────────────── */

const valueOf = (p: ParsedAnswer): number | null => (p.ok && p.value !== undefined && Number.isFinite(p.value) ? p.value : null);

/** Typed a value within `tol` of x (for wrong paths that also need rounding). */
export const within = (x: number, tol: number): Probe => (p) => {
  const v = valueOf(p);
  return v !== null && Math.abs(v - x) <= tol + 1e-9;
};

/** Typed a value that rounds to x at `places` (or is x itself). */
export const roundsTo = (x: number, places: number): Probe => within(x, 0.5 * 10 ** -places);

/** Collects misconception rules, skipping any whose wrong value is (or rounds to) the answer or an earlier rule's value. */
export class Rules {
  readonly list: Rule[] = [];
  private readonly seen: number[] = [];

  /** `tol`: how close a wrong value may sit to the answer before it is too close to tell apart. */
  constructor(private readonly answer: number, private readonly tol = 1e-9) {}

  /** A slip that lands on `value`, tested with `test`. Skipped when value isn't finite or collides. */
  at(tag: MistakeTag, value: number, test: Probe, say: Rule['say'], almost = false): this {
    if (!Number.isFinite(value) || value <= 0) return this;
    const gap = Math.max(this.tol * 2, 1e-9 * Math.max(1, Math.abs(value)));
    if (Math.abs(value - this.answer) <= gap || this.seen.some((v) => Math.abs(v - value) <= gap)) return this;
    this.seen.push(value);
    this.list.push(rule(tag, test, say, almost));
    return this;
  }

  /** A rule that doesn't stand for one wrong value (a calculation slip). */
  add(r: Rule): this {
    this.list.push(r);
    return this;
  }
}

/* ── Choice steps ─────────────────────────────────────────────────────── */

export interface Option {
  text: TML;
  right?: boolean;
  tag?: MistakeTag;
  say?: TML;
}

/** The options in an order set by `spin` (so the right one isn't always first), with the index of the right one. */
export function arrange(options: Option[], spin: string): { order: Option[]; right: number } {
  const k = hashString(spin) % options.length;
  const order = options.map((_, i) => options[(i + k) % options.length]);
  return { order, right: order.findIndex((o) => o.right) };
}

/** A guided step answered by picking one option; every wrong option is diagnosed. */
export function choiceStep(id: string, prompt: TML, options: Option[], why: TML, spin: string): GuidedStep {
  const { order, right } = arrange(options, spin);
  const spec = choiceAnswer(order.map((o) => o.text), right);
  const rules = order.flatMap((o, i) => (o.right ? [] : [rule(o.tag ?? 'unknown', isChoice(i), o.say ?? 'Not that one. Look at which amount goes on top on each side.')]));
  return step(id, prompt, spec, why, rules);
}

/** A number step with an exact answer. */
export const numStep = (id: string, prompt: TML, value: number, unit: string, why: TML, rules: Rule[] = []): GuidedStep =>
  step(id, prompt, unit ? { kind: 'number', value, unit } : { kind: 'number', value }, why, rules);

/** A number step with a rounded answer. */
export const roundStep = (id: string, prompt: TML, value: number, places: number, unit: string, why: TML, rules: Rule[] = []): GuidedStep =>
  step(id, prompt, rounded(value, places, unit), why, rules);

/** The first example whose numbers all differ from `avoid` (so a hint never shows the answer). */
export function pickSafe<E extends number[]>(options: E[], avoid: number): E {
  return options.find((o) => !o.some((v) => same(v, avoid))) ?? options[options.length - 1];
}

/* ── Figures ──────────────────────────────────────────────────────────── */

/** A small table: plain-text cells. */
export const table = (head: string[], rows: string[][], highlight?: number): FigureSpec =>
  highlight === undefined ? { kind: 'table', head, rows } : { kind: 'table', head, rows, highlight };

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

/** Integer in [lo, hi] that is a multiple of `step`. */
export function multipleIn(rngInt: (a: number, b: number) => number, lo: number, hi: number, stepSize: number): number {
  const a = Math.ceil(lo / stepSize);
  const b = Math.floor(hi / stepSize);
  return rngInt(a, Math.max(a, b)) * stepSize;
}
