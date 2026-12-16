/* Week 4 helpers on top of the shared kit: exact decimals for prose and TeX, answer specs with
 * safe format examples, a rule list that skips slips landing on the answer, choice steps whose
 * right option moves around, and a check that curated seeds fit their own template. */
import type { AnswerSpec, ContextId, GuidedStep, MistakeTag, ParsedAnswer, TML } from '../../../types';
import {
  choiceAnswer, decimalAnswer, defineTemplate, hashString, isChoice, isNum, rule, step,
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

/** Exact to 4 decimal places (so prose can show it without "about"). */
export const isClean = (x: number): boolean => Math.abs(x * 1e4 - Math.round(x * 1e4)) <= 1e-6 * Math.max(1, Math.abs(x * 1e4));

/** x rounded to one significant figure (its leading digit): 0.38 → 0.4, 3,150 → 3,000. */
export function sig1(x: number): number {
  const e = Math.floor(Math.log10(x));
  return roundTo(Math.round(x / 10 ** e) * 10 ** e, Math.max(0, -e + 1));
}

/** x to three significant figures, for "about" answers. */
export function sig3(x: number): number {
  const e = Math.floor(Math.log10(x));
  const places = 2 - e;
  return places >= 0 ? roundTo(x, places) : Math.round(x / 10 ** -places) * 10 ** -places;
}

function commas(s: string): string {
  const [int, frac] = s.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${grouped}${frac !== undefined ? `.${frac}` : ''}`;
}

/** Prose number: exact to 4 places, thousands with a comma ("1,320", "0.025", "7.5"). */
export const d = (x: number): string => commas(String(Number(x.toFixed(4))));

/** TeX number: like d() with {,} for thousands. */
export const dt = (x: number): string => d(x).replace(/,/g, '{,}');

/** Inline math. */
export const M = (tex: string): TML => `$${tex}$`;

/** "the nearest tenth" for 1 place. */
export const placeName = (places: number): string => ['the nearest whole number', 'the nearest tenth', 'the nearest hundredth', 'the nearest thousandth'][places] ?? `${places} decimal places`;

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
  const samples = places === 2 ? ['4.75', '0.38', '12.09'] : places === 1 ? ['12.5', '7.2', '30.4'] : places === 0 ? ['12', '250', '75'] : ['0.125', '0.62', '0.083'];
  return decimalAnswer(value, places, unit, ph(value, 0.5 * 10 ** -places, samples));
}

/* ── Probes and rules ─────────────────────────────────────────────────── */

const valueOf = (p: ParsedAnswer): number | null => (p.ok && p.value !== undefined && Number.isFinite(p.value) ? p.value : null);

/** Typed a value within `tol` of x. */
export const within = (x: number, tol: number): Probe => (p) => {
  const v = valueOf(p);
  return v !== null && Math.abs(v - x) <= tol + 1e-9;
};

/** Typed x (or x to three significant figures), or (when `places` is set and x is big enough for that precision) x rounded to `places`. */
export const typed = (x: number, places?: number): Probe => (p) =>
  isNum(x)(p) || within(x, 0.005 * Math.abs(x))(p) || (places !== undefined && Math.abs(x) * 10 ** places >= 10 && within(x, 0.5 * 10 ** -places)(p));

/** Collects misconception rules, skipping any whose wrong value is (or rounds to) the answer or an earlier rule's value. */
export class Rules {
  readonly list: Rule[] = [];
  private readonly seen: number[] = [];

  constructor(private readonly answer: number, private readonly tol = 1e-9) {}

  at(tag: MistakeTag, value: number, test: Probe, say: Rule['say'], almost = false): this {
    if (!Number.isFinite(value) || value <= 0) return this;
    const gap = Math.max(this.tol * 2, 1e-9 * Math.max(1, Math.abs(value)));
    if (Math.abs(value - this.answer) <= gap || this.seen.some((v) => Math.abs(v - value) <= gap)) return this;
    this.seen.push(value);
    this.list.push(rule(tag, test, say, almost));
    return this;
  }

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

/** Rules for every wrong option of an arranged list. */
export const optionRules = (order: Option[]): Rule[] =>
  order.flatMap((o, i) => (o.right ? [] : [rule(o.tag ?? 'unknown', isChoice(i), o.say ?? 'Not that one. Check which unit has to cancel.')]));

/** A guided step answered by picking one option; every wrong option is diagnosed. */
export function choiceStep(id: string, prompt: TML, options: Option[], why: TML, spin: string): GuidedStep {
  const { order, right } = arrange(options, spin);
  return step(id, prompt, choiceAnswer(order.map((o) => o.text), right), why, optionRules(order));
}

/* ── Hints that never show the answer ─────────────────────────────────── */

/** Every number written in a text or figure ("1,320", "1{,}320", "2.54"). */
export function numbersIn(x: unknown): number[] {
  const s = JSON.stringify(x).replace(/\{,\}/g, '').replace(/(\d),(?=\d{3})/g, '$1');
  return (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
}

/** The first option that shows no number equal to the answer (exactly or as rounded). */
export function pickSafe<T>(options: T[], answer: number, places?: number): T {
  const hits = (o: T) => numbersIn(o).some((v) => same(v, answer) || (places !== undefined && same(v, roundTo(answer, places))));
  return options.find((o) => !hits(o)) ?? options[options.length - 1];
}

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
