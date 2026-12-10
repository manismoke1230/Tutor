import { describe, expect, it } from 'vitest';
import temml from 'temml';
import type { AnswerSpec, ContextId, Diagnosis, MistakeTag, ProblemInstance, ProblemTemplate, SkillId } from '../../../types';
import { checkAnswer, fmt, gcd, parseAnswer, sameValue } from '../../../engine/answer';
import { splitMath } from '../../../ui/math';
import { WEEK1_TEMPLATES } from './index';
import type { DefinedTemplate } from './kit';
import { fotDegrees, fotTeeth } from './fot';
import { simpFraction, simpTeeth } from './simp';
import { gearRatio, ratioTurns } from './ratio';
import { multRpm, multTeeth } from './mult';
import { speedSlowDown, speedSpeedUp } from './speed';
import { backInputSpeed, backTeethForRatio } from './back';

/* ──────────────────────────────────────────────────────────────────────────
 * Helpers
 * ────────────────────────────────────────────────────────────────────────── */

const SEEDS = 2000;
const RENDER_SEEDS = 200;
const PROBE_SEEDS = 100;
const BAD_TEXT = /undefined|NaN|\[object|Infinity/;
const LEGO = [8, 12, 16, 20, 24, 36, 40];

function canonical(spec: AnswerSpec): string {
  if (spec.kind === 'ratio') return `${spec.a}:${spec.b}`;
  if (spec.kind === 'fraction') return `${spec.num}/${spec.den}`;
  return String(spec.value);
}

/** A number as a learner would type it: 500, 333.33 */
const typed = (x: number): string => (Number.isInteger(x) ? String(x) : String(Math.round(x * 100) / 100));

/** Probes for "added or took away" answers, in the order the template lists them. */
const addedProbes = (values: number[]): Probe[] =>
  values.filter((v) => v > 0).map((v) => ({ tag: 'added-instead' as const, text: typed(v) }));

/** x/den is num/den with only the top divided by a common factor (the simplify rules read it that way). */
const topOnly = (x: number, num: number, den: number): boolean =>
  x > 0 && x < num && num % x === 0 && den % (num / x) === 0;

function tmlStrings(p: ProblemInstance): string[] {
  return [
    p.prompt,
    ...p.steps.flatMap((s) => [s.prompt, s.why]),
    p.hints.bigIdea.text,
    p.hints.firstStep,
    p.hints.similar.prompt,
    ...p.hints.similar.steps,
    p.hints.similar.answer,
    ...p.solution,
  ];
}

const rendered = new Set<string>();
/** Every math part renders with temml (throwOnError); dollars and bold markers are balanced. */
function assertRenders(text: string, where: string): void {
  let dollars = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '$') { i++; continue; }
    if (text[i] === '$') dollars++;
  }
  expect(dollars % 2, `unbalanced $ in ${where}: ${text}`).toBe(0);
  expect(text.split('**').length % 2, `unbalanced ** in ${where}: ${text}`).toBe(1);
  for (const part of splitMath(text)) {
    if (!part.math || rendered.has(part.value)) continue;
    try {
      temml.renderToString(part.value, { throwOnError: true });
    } catch (e) {
      throw new Error(`temml failed in ${where}: "${part.value}" (${String(e)})`);
    }
    rendered.add(part.value);
  }
}

/** Plain-ish feedback text for leak checks: TeX thousands separators become commas. */
const plain = (s: string): string => s.replace(/\{,\}/g, ',');

/** Strings that would give the answer away inside feedback. */
function leakPatterns(spec: AnswerSpec, extra: string[]): RegExp[] {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out: RegExp[] = [];
  if (spec.kind === 'number') {
    for (const s of new Set([String(spec.value), fmt(spec.value)])) out.push(new RegExp(`(?<![\\d.,])${esc(s)}(?![\\d]|[.,]\\d)`));
  } else if (spec.kind === 'fraction') {
    out.push(new RegExp(`(?<!\\d)${spec.num}\\s*/\\s*${spec.den}(?!\\d)`), new RegExp(esc(`\\frac{${spec.num}}{${spec.den}}`)));
  } else {
    out.push(new RegExp(`(?<!\\d)${spec.a}\\s*(?::|to)\\s*${spec.b}(?!\\d)`));
  }
  for (const e of extra) {
    const [x, y] = e.split('/');
    out.push(new RegExp(`(?<!\\d)${x}\\s*/\\s*${y}(?!\\d)`), new RegExp(esc(`\\frac{${x}}{${y}}`)));
  }
  return out;
}

interface Probe {
  tag: MistakeTag;
  text: string;
  /** Meant to be equal in value to the answer (an "almost"). */
  equiv?: boolean;
}

interface Facts {
  /** Driver → driven pairs. */
  pairs: Array<[number, number]>;
  /** Single gears. */
  teeth: number[];
  rpmIn?: number;
  rpmOut?: number;
}

interface Case {
  tpl: ProblemTemplate;
  skill: SkillId;
  simplest: boolean;
  look(seed: number, ctx?: ContextId): { probes: Probe[]; facts: Facts; leaks: string[] };
}

function makeCase<P>(
  tpl: DefinedTemplate<P>, skill: SkillId, simplest: boolean,
  probes: (p: P) => Probe[], facts: (p: P) => Facts, leaks: (p: P) => string[] = () => [],
): Case {
  return {
    tpl, skill, simplest,
    look(seed, ctx) {
      const { params } = tpl.paramsFor(seed, ctx);
      return { probes: probes(params), facts: facts(params), leaks: leaks(params) };
    },
  };
}

const smallestPrime = (x: number): number => {
  for (let d = 2; d <= x; d++) if (x % d === 0) return d;
  return x;
};

/** Probes for simplifying num/den, in rule order (after any template-specific ones). */
function simplifyProbes(num: number, den: number): Probe[] {
  const g = gcd(num, den);
  const a = num / g;
  const b = den / g;
  const out: Probe[] = [{ tag: 'not-simplified', text: `${num}/${den}`, equiv: true }];
  if (smallestPrime(g) < g) {
    const c = smallestPrime(g);
    out.push({ tag: 'partly-simplified', text: `${num / c}/${den / c}`, equiv: true });
  }
  out.push(
    { tag: 'not-simplified', text: `${num * 2}/${den * 2}`, equiv: true },
    { tag: 'one-part-only', text: `${a}/${den}` },
    { tag: 'one-part-only', text: `${num}/${b}` },
  );
  const c = num - a;
  if (den - c > 0) out.push({ tag: 'added-instead', text: `${a}/${den - c}` });
  return out;
}

const pairFacts = (d: number, T: number, rpmIn?: number, rpmOut?: number): Facts => ({ pairs: [[d, T]], teeth: [d, T], rpmIn, rpmOut });

const CASES: Case[] = [
  makeCase(fotTeeth, 'w1.fraction-of-turn', false, (p) => {
    const k = p.mode === 'pass' ? p.k : p.d * p.turns;
    const out: Probe[] = [{ tag: 'flipped-fraction', text: `${p.T}/${k}` }];
    if (p.mode === 'mesh') out.push({ tag: 'used-one-count', text: `${p.turns}/${p.T}` });
    out.push({ tag: 'unknown', text: `${k}` }, { tag: 'unknown', text: `${p.T - k}/${p.T}` });
    return out;
  }, (p) => (p.mode === 'pass' ? { pairs: [], teeth: [p.T] } : pairFacts(p.d, p.T)),
  (p) => [p.mode === 'pass' ? `${p.k}/${p.T}` : `${p.d * p.turns}/${p.T}`]),

  makeCase(fotDegrees, 'w1.fraction-of-turn', false, (p) => {
    if (p.mode === 'to-fraction') {
      return [
        { tag: 'flipped-fraction', text: `360/${p.deg}` },
        { tag: 'unknown', text: `${p.deg}` },
        { tag: 'full-turn-size', text: `${p.deg}/180` },
      ];
    }
    const D = (360 * p.a) / p.b;
    const out: Probe[] = [{ tag: 'multiplied-denominator', text: `${360 * p.b}` }];
    if (p.a > 1) {
      out.push(
        { tag: 'numerator-only', text: `${360 * p.a}` },
        { tag: 'flipped-fraction', text: typed((360 * p.b) / p.a) },
        { tag: 'unknown', text: `${360 / p.b}` },
      );
    }
    out.push({ tag: 'unknown', text: `${p.a}/${p.b}` }, { tag: 'arithmetic', text: `${D + 1}` });
    return out;
  }, () => ({ pairs: [], teeth: [] }), (p) => (p.mode === 'to-fraction' ? [`${p.deg}/360`] : [])),

  makeCase(simpFraction, 'w1.simplify', true, (p) => {
    const g = gcd(p.num, p.den);
    return [
      ...simplifyProbes(p.num, p.den),
      { tag: 'flipped-fraction', text: `${p.den}/${p.num}` },
      { tag: 'arithmetic', text: `${p.num / g}/${p.den / g + 1}` },
    ];
  }, (p) => ({ pairs: [], teeth: [p.den] })),

  makeCase(simpTeeth, 'w1.simplify', true, (p) => {
    const g = gcd(p.d, p.T);
    return [
      { tag: 'flipped-fraction', text: `${p.T}/${p.d}` },
      { tag: 'used-one-count', text: `1/${p.T}` },
      ...simplifyProbes(p.d, p.T),
      ...(topOnly(p.T - p.d, p.d, p.T) ? [] : [{ tag: 'unknown' as const, text: `${p.T - p.d}/${p.T}` }]),
      { tag: 'arithmetic', text: `${p.d / g}/${p.T / g + 1}` },
    ];
  }, (p) => pairFacts(p.d, p.T)),

  makeCase(gearRatio, 'w1.ratio', true, (p) => {
    const g = gcd(p.d, p.T);
    const a = p.T / g;
    const b = p.d / g;
    const out: Probe[] = [
      { tag: 'ratio-order', text: `${p.d}:${p.T}` },
      { tag: 'ratio-order', text: `${b}:${a}` },
      { tag: 'not-simplified', text: `${p.T}:${p.d}`, equiv: true },
    ];
    if (smallestPrime(g) < g) {
      const c = smallestPrime(g);
      out.push({ tag: 'partly-simplified', text: `${p.T / c}:${p.d / c}`, equiv: true });
    }
    out.push(
      { tag: 'not-simplified', text: `${p.T * 2}:${p.d * 2}`, equiv: true },
      { tag: 'one-part-only', text: `${a}:${p.d}` },
      { tag: 'one-part-only', text: `${p.T}:${b}` },
      { tag: 'arithmetic', text: `${a}:${b + 1}` },
    );
    return out;
  }, (p) => pairFacts(p.d, p.T)),

  makeCase(ratioTurns, 'w1.ratio', false, (p) => {
    if (p.turns === 1) {
      return [
        { tag: 'flipped-ratio', text: `${p.d}/${p.T}` },
        { tag: 'numerator-only', text: `${p.T}` },
        { tag: 'added-instead', text: `${Math.abs(p.T - p.d)}` },
      ];
    }
    const A = (p.turns * p.T) / p.d;
    return [
      { tag: 'flipped-ratio', text: typed((p.turns * p.d) / p.T) },
      { tag: 'numerator-only', text: `${p.turns * p.T}` },
      { tag: 'unknown', text: `${p.T}/${p.d}` },
      { tag: 'arithmetic', text: `${A + 1}` },
    ];
  }, (p) => pairFacts(p.d, p.T)),

  makeCase(multRpm, 'w1.multiply-fraction', false, (p) => multProbes(p.X, p.a, p.b),
    (p) => ({ pairs: [], teeth: [], rpmIn: p.X, rpmOut: (p.X * p.a) / p.b })),

  makeCase(multTeeth, 'w1.multiply-fraction', false, (p) => multProbes(p.T, p.a, p.b), (p) => ({ pairs: [], teeth: [p.T] })),

  makeCase(speedSlowDown, 'w1.gear-speed', false, (p) => speedProbes(p.d, p.T, p.X), (p) => pairFacts(p.d, p.T, p.X, (p.X * p.d) / p.T)),
  makeCase(speedSpeedUp, 'w1.gear-speed', false, (p) => speedProbes(p.d, p.T, p.X), (p) => pairFacts(p.d, p.T, p.X, (p.X * p.d) / p.T)),

  makeCase(backTeethForRatio, 'w1.work-backward', false, (p) => {
    const N = (p.d * p.b) / p.a;
    const out: Probe[] = [{ tag: 'flipped-ratio', text: typed((p.d * p.a) / p.b) }];
    if (p.a > 1) out.push({ tag: 'numerator-only', text: `${p.d * p.b}` });
    out.push(
      ...addedProbes([p.d + p.b, p.d + p.b - p.a, p.d - p.b, p.d + p.a, p.d - p.a]),
      { tag: 'unknown', text: `${p.b}/${p.a}` },
      { tag: 'arithmetic', text: `${N + 1}` },
    );
    return out;
  }, (p) => pairFacts(p.d, (p.d * p.b) / p.a)),

  makeCase(backInputSpeed, 'w1.work-backward', false, (p) => {
    const X = (p.Y * p.T) / p.d;
    return [
      { tag: 'flipped-ratio', text: typed((p.Y * p.d) / p.T) },
      { tag: 'numerator-only', text: `${p.Y * p.T}` },
      { tag: 'multiplied-denominator', text: `${p.Y * p.d}` },
      { tag: 'used-one-count', text: typed(p.Y / p.T) },
      { tag: 'used-one-count', text: typed(p.Y / p.d) },
      ...addedProbes([p.Y + p.T - p.d, p.Y - p.T + p.d, p.Y + p.T, p.Y + p.d, p.Y - p.d, p.Y - p.T]),
      { tag: 'unknown', text: `${p.T}/${p.d}` },
      { tag: 'arithmetic', text: `${X + 1}` },
    ];
  }, (p) => pairFacts(p.d, p.T, (p.Y * p.T) / p.d, p.Y)),
];

function multProbes(X: number, a: number, b: number): Probe[] {
  const Y = (X * a) / b;
  const out: Probe[] = [{ tag: 'multiplied-denominator', text: `${X * b}` }];
  if (a > 1) {
    out.push(
      { tag: 'numerator-only', text: `${X * a}` },
      { tag: 'flipped-fraction', text: typed((X * b) / a) },
      { tag: 'unknown', text: `${X / b}` },
    );
  }
  if (a < b) out.push({ tag: 'unknown', text: `${X - Y}` });
  out.push(
    ...addedProbes([X + a, X - a, X + b, X - b, X + a / b, X - a / b]),
    { tag: 'unknown', text: `${a}/${b}` },
    { tag: 'arithmetic', text: `${Y + 1}` },
  );
  return out;
}

function speedProbes(d: number, T: number, X: number): Probe[] {
  const Y = (X * d) / T;
  const out: Probe[] = [
    { tag: 'flipped-ratio', text: typed((X * T) / d) },
    { tag: 'used-one-count', text: typed(X / T) },
    { tag: 'used-one-count', text: typed(X / d) },
    { tag: 'numerator-only', text: `${X * d}` },
    { tag: 'multiplied-denominator', text: `${X * T}` },
    ...addedProbes([X - T, X - d, X + d, X + T, X - (T - d), X + (T - d), Math.abs(T - d)]),
  ];
  out.push({ tag: 'unknown', text: `${d}/${T}` }, { tag: 'arithmetic', text: `${Y + 1}` });
  return out;
}

/** Contexts to test for a template: each supported one, plus none. */
const contextsOf = (tpl: ProblemTemplate): Array<ContextId | undefined> => [...tpl.contexts, undefined];

/** Close enough that a rounding rule could match: skip ambiguous probes. */
const close = (v: number, u: number): boolean => Math.abs(v - u) < (Math.abs(u) >= 10 ? 1 : 0.1);

/* ──────────────────────────────────────────────────────────────────────────
 * Tests
 * ────────────────────────────────────────────────────────────────────────── */

describe('WEEK1_TEMPLATES', () => {
  it('lists the 12 templates in SPEC order with their skills', () => {
    expect(WEEK1_TEMPLATES.map((t) => t.id)).toEqual([
      'w1.fot.teeth', 'w1.fot.degrees', 'w1.simp.fraction', 'w1.simp.teeth', 'w1.ratio.gear-ratio', 'w1.ratio.turns',
      'w1.mult.rpm', 'w1.mult.teeth', 'w1.speed.slow-down', 'w1.speed.speed-up', 'w1.back.teeth-for-ratio', 'w1.back.input-speed',
    ]);
    for (const c of CASES) expect(c.tpl.skillId).toBe(c.skill);
    expect(CASES.map((c) => c.tpl)).toEqual(WEEK1_TEMPLATES);
  });

  it('covers at least 3 contexts per skill', () => {
    const bySkill = new Map<SkillId, Set<ContextId>>();
    for (const t of WEEK1_TEMPLATES) {
      const set = bySkill.get(t.skillId) ?? new Set<ContextId>();
      t.contexts.forEach((c) => set.add(c));
      bySkill.set(t.skillId, set);
    }
    expect(bySkill.size).toBe(6);
    for (const set of bySkill.values()) expect(set.size).toBeGreaterThanOrEqual(3);
  });
});

for (const c of CASES) {
  const tpl = c.tpl;
  describe(tpl.id, () => {
    it(`generates sound problems for seeds 0–${SEEDS - 1} in every context`, () => {
      for (let seed = 0; seed < SEEDS; seed++) {
        for (const ctx of contextsOf(tpl)) {
          const p = tpl.generate(seed, ctx);
          const again = tpl.generate(seed, ctx);
          const json = JSON.stringify(p);
          expect(JSON.stringify(again)).toBe(json);
          const where = `${tpl.id} seed ${seed} ctx ${ctx ?? '-'}`;

          // identity and context
          expect(p.id).toBe(`${tpl.id}:${seed}:${p.context}`);
          expect(p.templateId).toBe(tpl.id);
          expect(p.skillId).toBe(tpl.skillId);
          expect(p.seed).toBe(seed);
          expect(tpl.contexts).toContain(p.context);
          if (ctx !== undefined && seed >= 10) expect(p.context, where).toBe(ctx);
          if (ctx === undefined && seed < 10) expect(p.context).toBe(tpl.generate(seed, p.context).context);

          // answer
          const a = p.answer;
          expect(Number.isFinite(a.value), where).toBe(true);
          if (a.kind === 'number') expect(Number.isInteger(a.value), where).toBe(true);
          if (a.kind === 'fraction') {
            expect(Number.isInteger(a.num) && Number.isInteger(a.den), where).toBe(true);
            expect(gcd(a.num ?? 0, a.den ?? 0), where).toBe(1);
            expect((a.num ?? 0) / (a.den ?? 1)).toBeCloseTo(a.value, 12);
          }
          if (a.kind === 'ratio') {
            expect(gcd(a.a ?? 0, a.b ?? 0), where).toBe(1);
            expect((a.a ?? 0) / (a.b ?? 1)).toBeCloseTo(a.value, 12);
            expect(a.a !== a.b, `${where}: no 1:1`).toBe(true);
          }
          expect(Boolean(a.requireSimplest), where).toBe(c.simplest);
          if (a.placeholder) expect(sameValue(parseAnswer(a.placeholder.replace(/^like\s+/, '').replace(/\s+or.*$/, '')), a), `${where}: placeholder gives it away`).toBe(false);
          expect(p.diagnose(parseAnswer(canonical(a))).correct, `${where}: canonical ${canonical(a)}`).toBe(true);

          // steps
          expect(p.steps.length, where).toBeGreaterThanOrEqual(1);
          expect(p.steps.length, where).toBeLessThanOrEqual(4);
          expect(p.steps[p.steps.length - 1].answer.value).toBeCloseTo(a.value, 9);
          for (const s of p.steps) {
            const sp = parseAnswer(canonical(s.answer));
            const d: Diagnosis = s.diagnose?.(sp) ?? checkAnswer(sp, s.answer);
            expect(d.correct, `${where} step ${s.id}: ${canonical(s.answer)}`).toBe(true);
            expect(s.why.length).toBeGreaterThan(10);
          }

          // hints and solution
          expect(p.hints.similar.prompt).not.toBe(p.prompt);
          expect(p.hints.similar.steps.length).toBeGreaterThanOrEqual(1);
          expect(p.solution.length).toBeGreaterThanOrEqual(3);
          expect(p.solution[p.solution.length - 2].startsWith('**Answer:**')).toBe(true);
          expect(p.solution[p.solution.length - 1].startsWith('Sense check')).toBe(true);

          // text hygiene
          expect(BAD_TEXT.test(json), `${where}: ${json}`).toBe(false);

          // figures never show the answer
          if (p.figure) {
            const nums = JSON.stringify(p.figure).match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
            if (a.kind === 'number') expect(nums.includes(a.value), `${where}: figure shows ${a.value}`).toBe(false);
            if (p.figure.kind === 'gear-pair' && p.figure.driverRpm !== undefined) {
              expect(p.prompt.includes(fmt(p.figure.driverRpm)), `${where}: figure rpm is given`).toBe(true);
            }
          }

          // realism
          const { facts } = c.look(seed, ctx);
          checkRealism(p.context, facts, where);
        }
      }
    });

    it(`renders every TML string with temml (seeds 0–${RENDER_SEEDS - 1})`, () => {
      for (let seed = 0; seed < RENDER_SEEDS; seed++) {
        for (const ctx of contextsOf(tpl)) {
          const p = tpl.generate(seed, ctx);
          for (const s of tmlStrings(p)) assertRenders(s, `${p.id}`);
        }
      }
    });

    it(`detects its misconceptions without giving the answer away (seeds 0–${PROBE_SEEDS - 1})`, () => {
      const seen = new Map<MistakeTag, number>();
      for (let seed = 0; seed < PROBE_SEEDS; seed++) {
        for (const ctx of contextsOf(tpl)) {
          const p = tpl.generate(seed, ctx);
          const { probes, leaks } = c.look(seed, ctx);
          const patterns = leakPatterns(p.answer, leaks);
          const earlier: number[] = [];
          const texts = new Set<string>();
          for (const probe of probes) {
            const q = parseAnswer(probe.text);
            expect(q.ok, `${p.id}: probe ${probe.text}`).toBe(true);
            const v = q.value ?? NaN;
            const skip = texts.has(probe.text)
              || (!probe.equiv && (sameValue(q, p.answer) || earlier.some((u) => close(v, u))));
            texts.add(probe.text);
            if (!probe.equiv) earlier.push(v);
            if (skip) continue;
            const d = p.diagnose(q);
            const where = `${p.id}: "${probe.text}" (answer ${canonical(p.answer)})`;
            expect(d.correct, where).toBe(false);
            expect(d.tag, `${where}: ${d.feedback}`).toBe(probe.tag);
            if (probe.tag !== 'unknown') expect(tpl.targets).toContain(probe.tag);
            for (const re of patterns) expect(re.test(plain(d.feedback)), `${where} leaks: ${d.feedback}`).toBe(false);
            expect(BAD_TEXT.test(d.feedback), where).toBe(false);
            assertRenders(d.feedback, where);
            seen.set(probe.tag, (seen.get(probe.tag) ?? 0) + 1);
          }
        }
      }
      for (const tag of tpl.targets) expect(seen.get(tag) ?? 0, `${tpl.id} never produced ${tag}`).toBeGreaterThan(0);
    });

    it('only ever produces its own targets, never throws, and leaves bad input untagged', () => {
      const inputs = ['', 'abc', '1/0', '?', '-5', '0', '1', '2', '3', '7', '12', '25', '99', '100', '360', '1000', '1e9', '2.5', '0.25',
        '1/2', '1/3', '2/3', '3/4', '4/3', '9/12', '10/40', '5:2', '2:5', '3:1', '1:3', '50:20', '1 1/2', '7 RPM', '48 teeth'];
      const allowed = new Set<MistakeTag>([...tpl.targets, 'unknown']);
      for (let seed = 0; seed < 60; seed++) {
        for (const ctx of contextsOf(tpl)) {
          const p = tpl.generate(seed, ctx);
          const extra = [String(p.answer.value + 2), String(p.answer.value * 2), String(p.answer.value * 3), String(p.answer.value / 2)];
          for (const raw of [...inputs, ...extra]) {
            const q = parseAnswer(raw);
            const d = p.diagnose(q);
            if (!q.ok) {
              expect(d.correct).toBe(false);
              expect(d.tag).toBeUndefined();
              continue;
            }
            if (d.tag !== undefined) expect(allowed.has(d.tag), `${p.id} "${raw}" gave ${d.tag}`).toBe(true);
            if (q.form === 'fraction' && !tpl.id.startsWith('w1.simp.')) expect(d.tag, `${p.id} "${raw}"`).not.toBe('added-instead');
            expect(BAD_TEXT.test(d.feedback)).toBe(false);
            for (const s of p.steps) {
              const sd = s.diagnose?.(q);
              if (sd) expect(BAD_TEXT.test(sd.feedback)).toBe(false);
            }
          }
        }
      }
    });

    it('keeps curated numbers when re-skinned and uses the curated context by default', () => {
      for (let seed = 0; seed < 10; seed++) {
        const base = tpl.generate(seed);
        const key = JSON.stringify(c.look(seed).facts);
        for (const ctx of tpl.contexts) {
          const p = tpl.generate(seed, ctx);
          expect(JSON.stringify(c.look(seed, ctx).facts)).toBe(key);
          expect(p.answer.value).toBe(base.answer.value);
          if (p.context !== ctx) expect(p.context).toBe(base.context);
        }
      }
    });
  });
}

function checkRealism(ctx: ContextId, f: Facts, where: string): void {
  for (const t of f.teeth) {
    expect(Number.isInteger(t) && t >= 8 && t <= 80, `${where}: ${t} teeth`).toBe(true);
    if (ctx === 'lego') expect(LEGO, `${where}: LEGO size`).toContain(t);
  }
  for (const [d, T] of f.pairs) {
    expect(d).not.toBe(T);
    if (ctx === 'lego') expect((d + T) % 8, `${where}: LEGO ${d}–${T} can't be built`).toBe(0);
    if (ctx === 'bike') {
      expect(d >= 28 && d <= 53, `${where}: chainring ${d}`).toBe(true);
      expect(T >= 11 && T <= 34, `${where}: cog ${T}`).toBe(true);
    }
    if (ctx === 'engine') expect(T === 2 * d || d === 2 * T, `${where}: engine ${d}→${T}`).toBe(true);
    if (ctx === 'car' && d < T) expect(T / d >= 2.5 && T / d <= 5, `${where}: final drive ${d}→${T}`).toBe(true);
  }
  if (ctx === 'bike' && f.pairs.length === 0) for (const t of f.teeth) expect(t >= 28 && t <= 53).toBe(true);
  for (const rpm of [f.rpmIn, f.rpmOut]) {
    if (rpm === undefined) continue;
    expect(Number.isInteger(rpm) && rpm > 0 && rpm < 10000, `${where}: ${rpm} RPM`).toBe(true);
  }
  if (f.rpmIn !== undefined) {
    const x = f.rpmIn;
    if (ctx === 'lego') expect(x >= 120 && x <= 360, `${where}: LEGO motor ${x}`).toBe(true);
    if (ctx === 'bike') expect(x >= 60 && x <= 100, `${where}: cadence ${x}`).toBe(true);
    if (ctx === 'engine') expect(x >= 600 && x <= 6000, `${where}: crank ${x}`).toBe(true);
    if (ctx === 'printer') expect(x >= 60 && x <= 600, `${where}: stepper ${x}`).toBe(true);
    if (ctx === 'car') expect(x <= 6500, `${where}: engine-side ${x}`).toBe(true);
  }
  if (f.rpmOut !== undefined && ctx === 'arm') expect(f.rpmOut <= 60, `${where}: arm joint ${f.rpmOut}`).toBe(true);
}

/* ──────────────────────────────────────────────────────────────────────────
 * SPEC §4: fixed seed-0 problems and the promised feedback
 * ────────────────────────────────────────────────────────────────────────── */

describe('SPEC §4 seed-0 problems', () => {
  const tpl = (id: string): ProblemTemplate => WEEK1_TEMPLATES.find((t) => t.id === id) as ProblemTemplate;
  const check = (p: ProblemInstance, raw: string) => p.diagnose(parseAnswer(raw));

  it('w1.fot.teeth: robot wheel gear, 36 teeth, 9 pass → 9/36 (any equivalent)', () => {
    const p = tpl('w1.fot.teeth').generate(0);
    expect(p.context).toBe('robot');
    expect(p.prompt).toMatch(/wheel gear has 36 teeth/);
    expect(p.prompt).toMatch(/\b9 of those teeth pass/);
    for (const raw of ['9/36', '1/4', '3/12', '0.25']) expect(check(p, raw).correct).toBe(true);
    expect(check(p, '36/9').tag).toBe('flipped-fraction');
  });

  it('w1.simp.fraction: 18/24 → 3/4, lowest terms required', () => {
    const p = tpl('w1.simp.fraction').generate(0);
    expect(p.prompt).toMatch(/\\frac\{18\}\{24\}/);
    expect(check(p, '3/4').correct).toBe(true);
    expect(check(p, '18/24')).toMatchObject({ correct: false, almost: true, tag: 'not-simplified' });
    expect(check(p, '9/12')).toMatchObject({ correct: false, almost: true, tag: 'partly-simplified' });
    expect(check(p, '3/24').tag).toBe('one-part-only');
  });

  it('w1.ratio.gear-ratio: 10T motor gear driving a 25T wheel gear → 5:2', () => {
    const p = tpl('w1.ratio.gear-ratio').generate(0);
    expect(p.context).toBe('robot');
    expect(p.prompt).toMatch(/10T motor gear drives a 25T wheel gear/);
    expect(p.answer).toMatchObject({ kind: 'ratio', a: 5, b: 2, requireSimplest: true });
    expect(check(p, '5:2').correct).toBe(true);
    expect(check(p, '25:10')).toMatchObject({ almost: true, tag: 'not-simplified' });
    expect(check(p, '2:5').tag).toBe('ratio-order');
  });

  it('w1.mult.rpm: the wheel turns 2/5 as fast as a 200 RPM motor → 80 RPM', () => {
    const p = tpl('w1.mult.rpm').generate(0);
    expect(p.prompt).toMatch(/wheel turns \$\\frac\{2\}\{5\}\$ as fast as the motor/);
    expect(p.prompt).toMatch(/200 RPM/);
    expect(p.answer.value).toBe(80);
    expect(check(p, '80').correct).toBe(true);
    expect(check(p, '1000').tag).toBe('multiplied-denominator');
    expect(check(p, '400').tag).toBe('numerator-only');
  });

  it('w1.speed.slow-down: robot 10T motor gear at 200 RPM drives a 25T wheel gear → 80 RPM, with the promised feedback', () => {
    const p = tpl('w1.speed.slow-down').generate(0);
    expect(p.context).toBe('robot');
    expect(p.prompt).toMatch(/10T motor gear spinning at 200 RPM drives a 25T wheel gear/);
    expect(p.answer.value).toBe(80);
    expect(check(p, '80 RPM').correct).toBe(true);
    expect(check(p, '500')).toEqual({
      correct: false,
      tag: 'flipped-ratio',
      feedback: 'You did 200 × 25/10, so the fraction got flipped. Quick check: a small gear driving a bigger one should make it slower, but 500 is faster than the motor. Think about one motor turn: it pushes 10 teeth, and the wheel needs 25 for a full turn. So how much of a turn does the wheel make? Try again.',
    });
    expect(check(p, '8')).toEqual({
      correct: false,
      tag: 'used-one-count',
      feedback: 'Each motor turn moves 10 teeth, not 1. Go back to step 1 of the example.',
    });
    expect(p.figure).toEqual({ kind: 'gear-pair', driverTeeth: 10, drivenTeeth: 25, driverRpm: 200, labels: true, names: ['motor', 'wheel'] });
  });

  it('generalizes the promised messages to other instances', () => {
    for (const id of ['w1.speed.slow-down', 'w1.speed.speed-up']) {
      for (let seed = 0; seed < 300; seed++) {
        const p = tpl(id).generate(seed);
        const params = (id === 'w1.speed.slow-down' ? speedSlowDown : speedSpeedUp).paramsFor(seed).params;
        const flipped = (params.X * params.T) / params.d;
        if (!Number.isInteger(flipped) || flipped === p.answer.value) continue;
        const d = check(p, String(flipped));
        expect(d.tag).toBe('flipped-ratio');
        expect(d.feedback.startsWith(`You did ${fmt(params.X)} × ${fmt(params.T)}/${fmt(params.d)}, so the fraction got flipped. Quick check: `)).toBe(true);
        expect(d.feedback.endsWith('Try again.')).toBe(true);
        const one = params.X / params.T;
        if (Number.isInteger(one)) {
          expect(check(p, String(one)).feedback).toMatch(new RegExp(`^Each .+ moves ${params.d} (teeth|links of chain), not 1\\. Go back to step 1 of the example\\.$`));
        }
      }
    }
  });

  it('w1.back.teeth-for-ratio: arm at 1/4 of motor speed, 12T → 48 teeth; seed 1 with 16T → 64', () => {
    const p0 = tpl('w1.back.teeth-for-ratio').generate(0);
    expect(p0.context).toBe('arm');
    expect(p0.prompt).toMatch(/\\frac\{1\}\{4\}/);
    expect(p0.prompt).toMatch(/12 teeth/);
    expect(p0.answer.value).toBe(48);
    expect(check(p0, '48 teeth').correct).toBe(true);
    expect(check(p0, '3').tag).toBe('flipped-ratio');
    const p1 = tpl('w1.back.teeth-for-ratio').generate(1);
    expect(p1.prompt).toMatch(/16 teeth/);
    expect(p1.answer.value).toBe(64);
  });

  it('seed-0 problems differ from the lesson worked examples', () => {
    expect(tpl('w1.fot.teeth').generate(0).prompt).not.toMatch(/24/);
    expect(tpl('w1.simp.fraction').generate(0).prompt).not.toMatch(/\\frac\{12\}\{36\}/);
    expect(tpl('w1.ratio.gear-ratio').generate(0).answer.value).not.toBe(3);
    expect(tpl('w1.mult.rpm').generate(0).answer.value).not.toBe(100);
    expect(tpl('w1.speed.slow-down').generate(0).answer.value).not.toBe(100);
    expect(tpl('w1.back.teeth-for-ratio').generate(0).answer.value).not.toBe(45);
  });
});

/* ──────────────────────────────────────────────────────────────────────────
 * Content review fixes
 * ────────────────────────────────────────────────────────────────────────── */

/** The final value of a worked answer line: "80 RPM", "$\frac{9}{36} = \frac{1}{4}$ of a turn", "$5:2$", "$\frac{5}{2} = 2\frac{1}{2}$ turns". */
function answerTmlValue(s: string): number {
  const ratio = /(\d+):(\d+)/.exec(s);
  if (ratio) return Number(ratio[1]) / Number(ratio[2]);
  const fracs = [...s.matchAll(/(\d+)?\\frac\{(\d+)\}\{(\d+)\}/g)];
  if (fracs.length > 0) {
    const last = fracs[fracs.length - 1];
    return Number(last[1] ?? 0) + Number(last[2]) / Number(last[3]);
  }
  return Number((/[\d,]+/.exec(s)?.[0] ?? 'NaN').replace(/,/g, ''));
}

describe('content review fixes', () => {
  const check = (p: ProblemInstance, raw: string) => p.diagnose(parseAnswer(raw));

  it('the similar problem (hint rung 3) never has the same answer, even where a setting always gives one answer', () => {
    for (const tpl of WEEK1_TEMPLATES) {
      for (let seed = 0; seed < 300; seed++) {
        for (const ctx of contextsOf(tpl)) {
          const p = tpl.generate(seed, ctx);
          const twin = answerTmlValue(p.hints.similar.answer);
          expect(Number.isFinite(twin), `${p.id}: ${p.hints.similar.answer}`).toBe(true);
          expect(Math.abs(twin - p.answer.value) > 1e-9, `${p.id}: twin answer ${p.hints.similar.answer}`).toBe(true);
        }
      }
    }
    // An engine's timing gears are always 2:1, so its twin comes from another setting.
    const p = simpTeeth.generate(2);
    expect(p.context).toBe('engine');
    expect(p.hints.similar.answer).not.toMatch(/\\frac\{1\}\{2\}/);
  });

  it('"write it in lowest terms" wants a fraction, not a decimal', () => {
    const p = simpFraction.generate(0);
    const d = check(p, '0.75');
    expect(d).toMatchObject({ correct: false, almost: true });
    expect(d.tag).toBeUndefined();
    expect(d.feedback).not.toMatch(/3\/4|\\frac\{3\}\{4\}/);
    expect(check(p, '3/4').correct).toBe(true);
    // Where any equivalent form is fine, an exact decimal still is.
    expect(check(fotTeeth.generate(0), '0.25').correct).toBe(true);
    expect(check(ratioTurns.generate(1), '2.5').correct).toBe(true);
  });

  it('format nudges use an example that is never the answer or the answer flipped', () => {
    for (const tpl of WEEK1_TEMPLATES) {
      for (let seed = 0; seed < 200; seed++) {
        const p = tpl.generate(seed);
        const a = p.answer;
        if (a.kind === 'number') continue;
        const [x, y] = a.kind === 'ratio' ? [a.a ?? 0, a.b ?? 0] : [a.num ?? 0, a.den ?? 0];
        const other = a.kind === 'ratio' ? `${x}/${y}` : `${x}:${y}`;
        const d = check(p, other);
        expect(d.correct, `${p.id} "${other}"`).toBe(false);
        expect(d.feedback, `${p.id} "${other}"`).not.toMatch(new RegExp(`(?<!\\d)(${x}[:/]${y}|${y}[:/]${x})(?!\\d)`));
      }
    }
  });

  it('a gear ratio written "to 1" with a decimal is the right size, not "not simplified"', () => {
    const p = gearRatio.generate(0); // 25:10 → 5:2
    const exact = check(p, '2.5:1');
    expect(exact).toMatchObject({ correct: false, almost: true });
    expect(exact.tag).toBeUndefined();
    expect(exact.feedback).toMatch(/whole numbers in lowest terms/);
    expect(check(gearRatio.generate(8), '2.4:1').almost).toBe(true); // 36:15 → 12:5 = 2.4 exactly
    const rounded = check(gearRatio.generate(6), '1.67:1'); // 20:12 → 5:3
    expect(rounded).toMatchObject({ correct: false, almost: true });
    expect(rounded.feedback).toMatch(/rounded/);
    const p5 = gearRatio.generate(5); // 39:12 → 13:4 = 3.25
    expect(check(p5, '3.3:1').correct).toBe(false);
  });

  it('a doubled or halved answer is not called a calculation slip', () => {
    const p = ratioTurns.generate(2); // engine, 50 cam turns → 100 crank turns
    expect(p.answer.value).toBe(100);
    expect(check(p, '200').tag).not.toBe('arithmetic');
    expect(check(p, '101').tag).toBe('arithmetic');
  });

  it('typing the starting amount back is not called "added or took away"', () => {
    const p = multRpm.generate(0); // 2/5 of 200 RPM
    const d = check(p, '200');
    expect(d.tag).toBe('unknown');
    expect(d.feedback).toMatch(/whole amount you started with/);
    expect(check(multTeeth.generate(1), '36').feedback).toMatch(/whole amount you started with/);
  });

  it('reads well: "an 11T cog", and no "A 16/4-tooth gear"', () => {
    let seen = 0;
    for (let seed = 10; seed < 2000 && seen < 5; seed++) {
      for (const tpl of [speedSpeedUp, backInputSpeed]) {
        const p = tpl.generate(seed, 'bike');
        const cog = Number(/(\d+)T rear cog/.exec(p.prompt)?.[1]);
        if (cog === 11 || cog === 18) {
          expect(p.prompt, p.id).toMatch(new RegExp(`an ${cog}T rear cog`));
          seen++;
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
    const d = check(backTeethForRatio.generate(1), '16/4');
    expect(d.tag).toBe('flipped-ratio');
    expect(d.feedback.startsWith("That's fewer teeth than the 16T motor gear")).toBe(true);
  });
});
