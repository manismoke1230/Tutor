/* ════════════════════════════════════════════════════════════════════════════
 * The template kit for weeks 2–12.
 *
 * Re-exports the generic parts of the Week 1 kit (seeds, TML helpers, rules,
 * judge(), step(), defineTemplate()) and adds answer helpers for the newer
 * answer kinds: choice, pair, set, rounded decimals and scientific notation.
 * Week folders import from here, never from another week's folder.
 *
 * defineTemplate<P, C>() takes the week's own context type C (any ContextId
 * subset): defineTemplate<MyParams, 'car' | 'kart'>({ ... }).
 * ════════════════════════════════════════════════════════════════════════════ */
import type { AnswerSpec, ParsedAnswer, TML } from '../../types';
import { approxEqual } from '../../engine/answer';
import type { Probe } from '../week1/templates/kit';

export {
  type Rng, type Probe, type Rule, type Built, type Worked, type Curated, type TemplateDef, type DefinedTemplate,
  isWhole, lcm, inRange, pickMultiple, attempt, hashString, mixSeed, seedIndex,
  n, t, m, fr, F, pf, cap, an, plural, times,
  numberAnswer, fractionAnswer, ratioAnswer, amountAnswer, answerPlain, fractionPlaceholder, ratioPlaceholder,
  inSet, pickFrom,
  rule, said, near, isNum, isAnyNum, isAnyPlain, isFrac, isPair, isRatio, sameRatio, typedPair, divisors, slip,
  judge, stepCheck, stepNum, step, defineTemplate, amountTex, turnsTex,
} from '../week1/templates/kit';
export { fmt, fmtSig, texNum, texFrac, sciTex, toSci, gcd, simplify, parseAnswer, checkAnswer } from '../../engine/answer';

/* ── Answer specs for the newer kinds ─────────────────────────────────── */

/** Pick one: `choices` are TML, `correct` is the index of the right one. Keep 3–4 options, each a
 *  real misconception's result where possible, so the wrong pick can be diagnosed. */
export function choiceAnswer(choices: TML[], correct: number): AnswerSpec {
  if (correct < 0 || correct >= choices.length) throw new Error('choiceAnswer: correct index out of range');
  return { kind: 'choice', value: correct, choices };
}

/** An ordered pair (x, y). */
export function pairAnswer(x: number, y: number, placeholder = 'like (1, 2)', tolerance?: number): AnswerSpec {
  const spec: AnswerSpec = { kind: 'pair', value: x, x, y, placeholder };
  if (tolerance !== undefined) spec.tolerance = tolerance;
  return spec;
}

/** Several numbers in any order (the solutions of a quadratic). */
export function setAnswer(values: number[], placeholder = 'like -1, 2', tolerance?: number): AnswerSpec {
  const uniq = values.filter((v, i) => values.findIndex((w) => approxEqual(v, w, 1e-9)) === i);
  const spec: AnswerSpec = { kind: 'set', value: uniq[0], values: uniq, placeholder };
  if (tolerance !== undefined) spec.tolerance = tolerance;
  return spec;
}

/** A rounded decimal answer. `places` decimal places asked for: accepts anything within half a
 *  unit of that place (0.05 for one place), so 7.2 and 7.21 are both right for √52 to 1 place. */
export function decimalAnswer(value: number, places: number, unit: string, placeholder: string): AnswerSpec {
  const spec: AnswerSpec = { kind: 'number', value, tolerance: 0.5 * 10 ** -places + 1e-9, placeholder };
  if (unit) spec.unit = unit;
  return spec;
}

/** A number that must be written in scientific notation. */
export function sciAnswer(value: number, unit = '', placeholder = 'like 3.2 × 10^4', tolerance?: number): AnswerSpec {
  const spec: AnswerSpec = { kind: 'number', value, requireSci: true, placeholder };
  if (unit) spec.unit = unit;
  if (tolerance !== undefined) spec.tolerance = tolerance;
  return spec;
}

/* ── Probes for the newer kinds ───────────────────────────────────────── */

/** Picked option i. */
export const isChoice = (i: number): Probe => (p: ParsedAnswer) => p.choice === i;

/** Typed exactly the pair (x, y) (within tol). */
export const isPairValues = (x: number, y: number, tol = 1e-9): Probe => (p) =>
  !!p.values && p.values.length === 2 && approxEqual(p.values[0], x, tol) && approxEqual(p.values[1], y, tol);

/** Typed this set of numbers, in any order (within tol). */
export const isValueSet = (values: number[], tol = 1e-9): Probe => (p) => {
  const got = p.values ?? (p.value !== undefined ? [p.value] : []);
  return got.length === values.length && values.every((v) => got.some((g) => approxEqual(g, v, tol)));
};

/** Typed a value within tol of target (for rounded answers where `near` is too strict). */
export const within = (target: number, tol: number): Probe => (p) => p.ok && p.value !== undefined && Math.abs(p.value - target) <= tol;
