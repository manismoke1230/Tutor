import { describe, expect, it } from 'vitest';
import temml from 'temml';
import type { Diagnosis, FigureSpec, MistakeTag, ProblemInstance, ProblemTemplate } from '../../types';
import { parseAnswer } from '../../engine/answer';
import { splitMath } from '../../ui/math';
import { describeWeek } from '../shared/week-checks';
import { WEEK2 } from './index';
import { compareBigger, compareRename } from './templates/compare';
import { addStack, addTrim } from './templates/add';
import { mixedAdd, mixedBorrow } from './templates/mixed';
import { mulMixed, mulOf } from './templates/mul';
import { divFit, divTurns } from './templates/div';
import { decConvert, decTolerance } from './templates/dec';
import { CURATED_MISFITS, mixPlain, mixTex } from './templates/util';
import { fr } from '../shared/kit';

describeWeek(WEEK2);

/* ── Helpers ──────────────────────────────────────────────────────────── */

const dx = (p: ProblemInstance, raw: string): Diagnosis => p.diagnose(parseAnswer(raw, p.answer.kind));

/** Seeds 0–9 and some random ones, in every context. */
function sample(t: ProblemTemplate, random = 30): ProblemInstance[] {
  const out: ProblemInstance[] = [];
  const seeds = [...Array(10).keys(), ...Array.from({ length: random }, (_, i) => 1000 + i * 104729)];
  for (const seed of seeds) for (const ctx of [undefined, ...t.contexts]) out.push(t.generate(seed, ctx));
  return out;
}

const esc = (s: string): string => s.replace(/[\\{}$.()^+*?[\]|]/g, (c) => `\\${c}`);

/** The ways the final answer could be written: TeX (not part of a bigger mixed number) and plain text. */
function answerForms(p: ProblemInstance): { tex: RegExp[]; plain: RegExp[] } {
  const a = p.answer;
  if (a.kind === 'fraction' && a.num !== undefined && a.den !== undefined && a.den > 1) {
    const tex = [...new Set([fr(a.num, a.den), mixTex(a.num, a.den)])].map((f) => new RegExp(`(?<![\\d}])${esc(f)}`));
    const plain = [...new Set([`${a.num}/${a.den}`, mixPlain(a.num, a.den)])].map((f) => new RegExp(`(?<!\\d )(?<![\\d/])${esc(f)}(?![\\d/])`));
    return { tex, plain };
  }
  return { tex: [], plain: [] };
}

/** True when a figure puts a dot, an arc end or a shaded bar on the answer. */
function figureShows(fig: FigureSpec | undefined, value: number): boolean {
  if (!fig) return false;
  const near = (x: number) => Math.abs(x - value) < 1e-9;
  if (fig.kind === 'number-line') {
    return (fig.marks ?? []).some((mk) => near(mk.at)) || (fig.jumps ?? []).some((j) => near(j.to));
  }
  if (fig.kind === 'fraction-bars') return fig.rows.some((r) => near(r.take / r.parts));
  return false;
}

const TEMPLATES = WEEK2.templates;

/* ── Seed-0 problems (the lesson try-its) ─────────────────────────────── */

describe('seed-0 problems', () => {
  const cases: { t: ProblemTemplate; ctx: string; givens: string[]; typed: string; value: number }[] = [
    { t: compareBigger, ctx: 'car', givens: [fr(3, 8), fr(5, 16)], typed: '0', value: 0 },
    { t: compareRename, ctx: 'shop', givens: [fr(3, 4), 'sixteenths'], typed: '12', value: 12 },
    { t: addStack, ctx: 'shop', givens: [fr(1, 4), fr(3, 8)], typed: '5/8', value: 5 / 8 },
    { t: addTrim, ctx: 'shop', givens: [fr(3, 4), fr(5, 16)], typed: '7/16', value: 7 / 16 },
    { t: mixedAdd, ctx: 'shop', givens: [`2${fr(3, 4)}`, `1${fr(1, 2)}`], typed: '4 1/4', value: 4.25 },
    { t: mixedBorrow, ctx: 'shop', givens: [`4${fr(1, 4)}`, `1${fr(3, 4)}`], typed: '2 1/2', value: 2.5 },
    { t: mulOf, ctx: 'printer', givens: [fr(1, 2), fr(2, 5)], typed: '1/5', value: 1 / 5 },
    { t: mulMixed, ctx: 'printer', givens: [`2${fr(3, 4)}`, `1${fr(1, 2)}`], typed: '4 1/8', value: 33 / 8 },
    { t: divFit, ctx: 'shop', givens: [fr(3, 4), '9 in'], typed: '12', value: 12 },
    { t: divTurns, ctx: 'shop', givens: [fr(1, 20), fr(3, 4)], typed: '15', value: 15 },
    { t: decConvert, ctx: 'drill', givens: [fr(3, 8)], typed: '0.375', value: 0.375 },
    { t: decTolerance, ctx: 'shop', givens: ['0.750', '0.005'], typed: '0.745', value: 0.745 },
  ];

  it('every curated seed passes the fits() check of its own template', () => {
    expect(CURATED_MISFITS).toEqual([]);
  });

  it('covers all twelve templates', () => {
    expect(cases.map((c) => c.t.id).sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
  });

  for (const c of cases) {
    it(`${c.t.id}: seed 0 is the curated ${c.ctx} problem`, () => {
      const p = c.t.generate(0);
      expect(p.context).toBe(c.ctx);
      for (const g of c.givens) expect(p.prompt, g).toContain(g);
      expect(p.answer.value).toBeCloseTo(c.value, 12);
      const d = dx(p, c.typed);
      expect(d.correct, `${c.typed}: ${d.feedback}`).toBe(true);
    });
  }

  it('seed-0 answers and details', () => {
    const bigger = compareBigger.generate(0);
    expect(bigger.answer.choices?.[0]).toContain(fr(3, 8));
    expect(bigger.prompt).toMatch(/bigger/);
    expect(addStack.generate(0).answer).toMatchObject({ num: 5, den: 8, unit: 'in' });
    expect(addTrim.generate(0).answer).toMatchObject({ num: 7, den: 16 });
    expect(mixedAdd.generate(0).answer).toMatchObject({ num: 17, den: 4 });
    expect(mixedBorrow.generate(0).answer).toMatchObject({ num: 5, den: 2 });
    expect(mulOf.generate(0).answer).toMatchObject({ num: 1, den: 5 });
    expect(mulMixed.generate(0).answer).toMatchObject({ num: 33, den: 8 });
    expect(decTolerance.generate(0).prompt).toMatch(/smallest/);
  });
});

/* ── The main misconception of each template ──────────────────────────── */

describe('misconceptions are named, explained and never give the answer away', () => {
  const cases: { t: ProblemTemplate; seed: number; raw: string; tag: MistakeTag; says: RegExp }[] = [
    // Bigger numbers read as a bigger size: 5/16 "beats" 3/8.
    { t: compareBigger, seed: 0, raw: '1', tag: 'one-part-only', says: /bigger numbers/i },
    { t: compareBigger, seed: 0, raw: '2', tag: 'unknown', says: /renam/i },
    // 3/4 = 3/16: renaming only the bottom.
    { t: compareRename, seed: 0, raw: '3', tag: 'one-part-only', says: /kept the top/i },
    { t: compareRename, seed: 0, raw: '15', tag: 'added-instead', says: /multipl/i },
    // 1/4 + 3/8 = 4/12: tops and bottoms added straight across.
    { t: addStack, seed: 0, raw: '4/12', tag: 'across-add', says: /.+/ },
    { t: addStack, seed: 0, raw: '4/8', tag: 'one-part-only', says: /.+/ },
    // 3/4 − 5/16 = 2/12 straight across.
    { t: addTrim, seed: 0, raw: '2/12', tag: 'across-add', says: /.+/ },
    // 2 3/4 + 1 1/2 = 3 1/4: the carried whole got lost.
    { t: mixedAdd, seed: 0, raw: '3 1/4', tag: 'mixed-number', says: /.+/ },
    { t: mixedAdd, seed: 0, raw: '3 2/3', tag: 'across-add', says: /.+/ },
    // 4 1/4 − 1 3/4 = 3 1/2: the small fraction taken from the big one, no borrowing.
    { t: mixedBorrow, seed: 0, raw: '3 1/2', tag: 'mixed-number', says: /borrow/i },
    // 2/5 of 1/2: added instead of multiplied, or added straight across.
    { t: mulOf, seed: 0, raw: '9/10', tag: 'added-instead', says: /multipl/i },
    { t: mulOf, seed: 0, raw: '3/7', tag: 'across-add', says: /straight across/i },
    { t: mulOf, seed: 0, raw: '4/5', tag: 'flipped-fraction', says: /flip/i },
    // 2 3/4 × 1 1/2 = 2 3/8: wholes times wholes, fractions times fractions.
    { t: mulMixed, seed: 0, raw: '2 3/8', tag: 'mixed-number', says: /improper/i },
    // 9 ÷ 3/4 = 27/4: multiplied without flipping.
    { t: divFit, seed: 0, raw: '6.75', tag: 'no-flip-divide', says: /flip/i },
    { t: divFit, seed: 0, raw: '36', tag: 'numerator-only', says: /.+/ },
    // 3/4 ÷ 1/20 = 3/80 without the flip.
    { t: divTurns, seed: 0, raw: '3/80', tag: 'no-flip-divide', says: /flip/i },
    // 3/4 ÷ 3/16 = 12: the 16 used, the 3 forgotten.
    { t: divTurns, seed: 5, raw: '12', tag: 'numerator-only', says: /.+/ },
    // 3/8 = 3.75 or 3.8: the point in the wrong place.
    { t: decConvert, seed: 0, raw: '3.75', tag: 'decimal-place', says: /decimal point/i },
    { t: decConvert, seed: 0, raw: '3.8', tag: 'decimal-place', says: /divide/i },
    { t: decConvert, seed: 0, raw: '2.67', tag: 'flipped-fraction', says: /flipped/i },
    // 0.750 − 0.05 = 0.700: the tolerance read as hundredths.
    { t: decTolerance, seed: 0, raw: '0.7', tag: 'decimal-place', says: /decimal place/i },
    { t: decTolerance, seed: 0, raw: '0.755', tag: 'unknown', says: /largest/i },
  ];

  it('covers every template', () => {
    expect(new Set(cases.map((c) => c.t.id))).toEqual(new Set(TEMPLATES.map((t) => t.id)));
  });

  for (const c of cases) {
    it(`${c.t.id} seed ${c.seed}: "${c.raw}" is ${c.tag}`, () => {
      const p = c.t.generate(c.seed);
      const d = dx(p, c.raw);
      expect(d.correct, d.feedback).toBe(false);
      expect(d.tag, d.feedback).toBe(c.tag);
      expect(d.feedback).toMatch(c.says);
      if (c.tag !== 'unknown') expect(c.t.targets, `${c.t.id} should list ${c.tag}`).toContain(c.tag);
      for (const f of answerForms(p).tex) expect(d.feedback, 'feedback gives the answer away').not.toMatch(f);
    });
  }

  it('the decimal-place probe is not fooled by the right answer typed with extra zeros', () => {
    expect(dx(decTolerance.generate(0), '0.7450').correct).toBe(true);
    expect(dx(decConvert.generate(0), '0.3750').correct).toBe(true);
  });
});

/* ── Every wrong choice gets its own feedback ─────────────────────────── */

describe('wrong choices', () => {
  it('every wrong choice is diagnosed, in every compare problem', () => {
    for (const p of sample(compareBigger)) {
      const choices = p.answer.choices!;
      expect(choices).toHaveLength(3);
      for (let i = 0; i < choices.length; i++) {
        const d = dx(p, String(i));
        if (i === p.answer.value) {
          expect(d.correct, `${p.id}: ${d.feedback}`).toBe(true);
          continue;
        }
        expect(d.correct, `${p.id} choice ${i}`).toBe(false);
        expect(d.tag, `${p.id} choice ${i}`).toBeDefined();
        expect(d.feedback.length, `${p.id} choice ${i}`).toBeGreaterThan(30);
        expect(d.feedback, `${p.id} choice ${i}`).toMatch(/[Rr]ename/);
      }
    }
  });

  it('a same-size claim is never the right answer: the pairs always differ', () => {
    for (const p of sample(compareBigger)) expect(p.answer.value, p.id).not.toBe(2);
  });

  it('picking the size with the bigger numbers is one-part-only only when it really has bigger numbers', () => {
    const p = compareBigger.generate(1); // drill 1/4 vs 3/16: 3/16 has the bigger numbers.
    expect(p.answer.value).toBe(0);
    expect(dx(p, '1').tag).toBe('one-part-only');
    const q = compareBigger.generate(2); // shop 23/32 vs 3/4: the bigger numbers lose again.
    expect(dx(q, String(1 - q.answer.value)).tag).toBe('one-part-only');
  });
});

/* ── Tolerances and accepted forms ────────────────────────────────────── */

describe('tolerances and accepted forms', () => {
  it('decimals must be exact: no rounding, no fractions', () => {
    const p = decConvert.generate(0);
    for (const ok of ['0.375', '.375', '0.375 in', '0.3750']) expect(dx(p, ok).correct, ok).toBe(true);
    const rounded = dx(p, '0.38');
    expect(rounded.correct).toBe(false);
    expect(rounded.almost).toBe(true);
    expect(rounded.feedback).toMatch(/exact/);
    const fraction = dx(p, '3/8');
    expect(fraction.correct).toBe(false);
    expect(fraction.almost).toBe(true);
    expect(fraction.feedback).toMatch(/decimal/);
    for (const bad of ['0.37', '0.376', '0.0375']) expect(dx(p, bad).correct, bad).toBe(false);
  });

  it('a mixed-number decimal keeps its whole part (Chevy 283 bore)', () => {
    const p = decConvert.generate(3); // engine 3 7/8 in
    expect(p.answer.value).toBe(3.875);
    expect(dx(p, '3.875').correct).toBe(true);
    expect(dx(p, '0.875').tag).toBe('mixed-number');
    expect(dx(p, '3 7/8').correct).toBe(false);
  });

  it('a tolerance answer is exact to the last place', () => {
    const p = decTolerance.generate(0);
    for (const ok of ['0.745', '.745', '0.745 in', '0.7450']) expect(dx(p, ok).correct, ok).toBe(true);
    for (const bad of ['0.74', '0.7445', '0.746', '0.75', '0.005']) expect(dx(p, bad).correct, bad).toBe(false);
    expect(dx(p, '0.746').tag).toBe('arithmetic');
    expect(dx(p, '0.75').feedback).toMatch(/aims for/);
    expect(dx(p, '0.005').feedback).toMatch(/tolerance itself/);
  });

  it('fraction answers want lowest terms and a fraction, but say so kindly', () => {
    const p = addStack.generate(0);
    expect(dx(p, '5/8 in').correct).toBe(true);
    const big = dx(p, '10/16');
    expect(big.correct).toBe(false);
    expect(big.almost).toBe(true);
    const asDecimal = dx(p, '0.625');
    expect(asDecimal.correct).toBe(false);
    expect(asDecimal.almost).toBe(true);
  });

  it('mixed answers accept a mixed number and gently refuse an unreduced one', () => {
    const p = mixedAdd.generate(0);
    expect(dx(p, '4 1/4').correct).toBe(true);
    expect(dx(p, '4 1/4 in').correct).toBe(true);
    const improper = dx(p, '3 5/4');
    expect(improper.correct).toBe(false);
    expect(improper.almost).toBe(true);
    expect(dx(mixedBorrow.generate(0), '2 2/4').correct).toBe(false);
  });

  it('whole-number counts are exact', () => {
    const fit = divFit.generate(0);
    expect(dx(fit, '12').correct).toBe(true);
    expect(dx(fit, '12.0').correct).toBe(true);
    for (const bad of ['13', '11', '11.9']) expect(dx(fit, bad).correct, bad).toBe(false);
    const turns = divTurns.generate(0);
    expect(dx(turns, '15 turns').correct).toBe(true);
    expect(dx(turns, '1/15').tag).toBe('no-flip-divide');
  });
});

/* ── Attempt first: nothing shown before an attempt holds the answer ──── */

describe('attempt first', () => {
  for (const t of TEMPLATES) {
    it(`${t.id}: prompt, figure, big idea and first step never hold the answer`, () => {
      for (const p of sample(t)) {
        const { tex, plain } = answerForms(p);
        const shown = [p.prompt, p.hints.bigIdea.text, p.hints.firstStep];
        for (const s of shown) for (const f of tex) expect(s, `${p.id}: shows ${f}`).not.toMatch(f);
        if (p.figureCaption) for (const f of plain) expect(p.figureCaption, `${p.id}: caption shows ${f}`).not.toMatch(f);
        if (p.answer.kind === 'fraction') {
          expect(figureShows(p.figure, p.answer.value), `${p.id}: the figure shows the answer`).toBe(false);
        }
        if (p.answer.kind === 'number' && !Number.isInteger(p.answer.value)) {
          const v = String(p.answer.value).replace('.', '\\.');
          const token = new RegExp(`(?<![\\d.])${v}(?![\\d])`);
          for (const s of shown) expect(s, `${p.id}: shows ${p.answer.value}`).not.toMatch(token);
        }
      }
    });
  }
});

/* ── Copy lint (the Week 1 content rules, applied to Week 2) ──────────── */

interface Found { where: string; text: string; display: boolean }

/** Every string in a value, with display math (`tex`, `math`) marked. */
function strings(x: unknown, where: string, out: Found[] = []): Found[] {
  if (typeof x === 'string') out.push({ where, text: x, display: false });
  else if (Array.isArray(x)) x.forEach((v, i) => strings(v, `${where}[${i}]`, out));
  else if (x && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) {
      if (['id', 'templateId', 'skillId', 'lessonId', 'url', 'kind', 'tag', 'context'].includes(k)) continue;
      if ((k === 'tex' || k === 'math') && typeof v === 'string') out.push({ where: `${where}.${k}`, text: v, display: true });
      else strings(v, `${where}.${k}`, out);
    }
  }
  return out;
}

/** Rough phone width of TeX, in cells (same estimate as content.test.ts). */
function texWidth(tex: string): number {
  const OPS = /\\times|\\div|\\to|\\approx|\\qquad|\\quad|=|:|\+|-/g;
  const measure = (x: string): number => {
    const ops = (x.match(OPS) ?? []).length;
    return x.replace(OPS, '').replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}^]/g, '').length + 2.5 * ops;
  };
  let s = tex.replace(/\\text\{([^{}]*)\}/g, (_m, t: string) => t.replace(/ /g, '_')).replace(/\{,\}/g, ',').replace(/\s+/g, '');
  const FRAC = /\\frac\{([^{}]*)\}\{([^{}]*)\}/;
  for (let mm = FRAC.exec(s); mm; mm = FRAC.exec(s)) {
    s = s.slice(0, mm.index) + '#'.repeat(Math.ceil(Math.max(measure(mm[1]), measure(mm[2])))) + s.slice(mm.index + mm[0].length);
  }
  return measure(s);
}

describe('copy lint', () => {
  const all: Found[] = [
    ...WEEK2.lessons.flatMap((l) => strings(l, l.id)),
    ...WEEK2.mistakes.flatMap((mi) => strings(mi, `mistake.${mi.tag}`)),
    ...WEEK2.skills.flatMap((s) => strings(s, s.id)),
    ...TEMPLATES.flatMap((t) => sample(t, 10).flatMap((p) => strings(p, p.id))),
  ];
  const math = all.flatMap((f) => (f.display ? [{ where: f.where, tex: f.text }] : splitMath(f.text).filter((x) => x.math).map((x) => ({ where: f.where, tex: x.value }))));
  const prose = all.filter((f) => !f.display).flatMap((f) => splitMath(f.text).filter((x) => !x.math).map((x) => ({ where: f.where, text: x.value })));

  it('curly double quotes, straight apostrophes, single spaces, no emoji or junk', () => {
    for (const f of all) {
      expect(f.text, `${f.where}: use “ ” for quotes`).not.toMatch(/"/);
      expect(f.text, `${f.where}: use a straight apostrophe`).not.toMatch(/[’‘]/);
      expect(f.text, `${f.where}: double space`).not.toMatch(/ {2}/);
      expect(f.text, `${f.where}: leading or trailing space`).toBe(f.text.trim());
      expect(f.text, f.where).not.toMatch(/\p{Extended_Pictographic}|undefined|NaN|Infinity|\[object/u);
    }
  });

  it('math renders, stays short and fits a phone', () => {
    for (const { where, tex } of math) {
      expect(() => temml.renderToString(tex, { throwOnError: true }), `${where}: ${tex}`).not.toThrow();
      expect(texWidth(tex), `${where}: too wide for a phone: ${tex}`).toBeLessThanOrEqual(32);
    }
    for (const f of all.filter((x) => !x.display)) {
      for (const x of splitMath(f.text).filter((y) => y.math)) expect(x.value.length, `${f.where}: $${x.value}$`).toBeLessThanOrEqual(70);
    }
  });

  it('words in math sit inside \\text{}, and thousands get commas', () => {
    for (const { where, tex } of math) {
      const bare = tex.replace(/\\text\{[^{}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '');
      expect(bare, `${where}: letters outside \\text{} in ${tex}`).not.toMatch(/[A-Za-z]/);
      // Digits after a decimal point (0.0625) are fine; whole numbers of 4+ digits need 1{,}200.
      expect(tex, `${where}: write thousands as 1{,}200 in ${tex}`).not.toMatch(/(?<![\d.])\d{4,}/);
    }
    // Course numbers (ENGR 1181) are names, not amounts.
    for (const p of prose) expect(p.text, p.where).not.toMatch(/(?<![\d.])(?<!ENGR )\d{4,}(?![\d])/);
  });

  it('at most one exclamation mark per lesson, none in problems', () => {
    for (const l of WEEK2.lessons) expect(JSON.stringify(l).split('!').length - 1, l.id).toBeLessThanOrEqual(1);
    for (const t of TEMPLATES) for (const p of sample(t, 0)) expect(p.prompt + p.solution.join(' '), p.id).not.toMatch(/!/);
  });

  it('mistake entries: sentence-case names, a plain one-liner, a 2–4 block fix', () => {
    for (const mi of WEEK2.mistakes) {
      expect(mi.name.charAt(0)).toBe(mi.name.charAt(0).toUpperCase());
      expect(mi.name.slice(1)).toBe(mi.name.slice(1).toLowerCase());
      expect(mi.oneLiner).not.toMatch(/[$\\*]/);
      expect(mi.oneLiner.endsWith('.')).toBe(true);
      expect(mi.fix.length).toBeGreaterThanOrEqual(2);
      expect(mi.fix.length).toBeLessThanOrEqual(4);
    }
  });
});
