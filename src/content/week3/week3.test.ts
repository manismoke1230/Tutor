import { describe, expect, it } from 'vitest';
import type { Block, Diagnosis, FigureSpec, MistakeTag, ProblemInstance, ProblemTemplate } from '../../types';
import { parseAnswer } from '../../engine/answer';
import { splitMath } from '../../ui/math';
import { describeWeek } from '../shared/week-checks';
import { WEEK3 } from './index';
import { ratePerOne, rateUnitPrice } from './templates/rate';
import { propMix, propTrip } from './templates/prop';
import { scaleBlueprint, scaleModel } from './templates/scale';
import { pctOf, pctWhat, pctWhole } from './templates/pct';
import { changeNewValue, changePercent } from './templates/change';
import { varyGears, varyWhich } from './templates/vary';
import { CURATED_MISFITS, d } from './templates/util';

describeWeek(WEEK3);

/* ── Helpers ──────────────────────────────────────────────────────────── */

const dx = (p: ProblemInstance, raw: string): Diagnosis => p.diagnose(parseAnswer(raw, p.answer.kind));

/** Seeds 0–9 and some random ones, in every context. */
function sample(t: ProblemTemplate, random = 25): ProblemInstance[] {
  const out: ProblemInstance[] = [];
  const seeds = [...Array(10).keys(), ...Array.from({ length: random }, (_, i) => 1000 + i * 104729)];
  for (const seed of seeds) for (const ctx of [undefined, ...t.contexts]) out.push(t.generate(seed, ctx));
  return out;
}

const esc = (s: string): string => s.replace(/[\\{}$.()^+*?[\]|]/g, (c) => `\\${c}`);

/** The answer written as a standalone number, in prose ("1,320") or TeX ("1{,}320"). */
function answerPattern(value: number): RegExp {
  const plain = d(value);
  const tex = plain.replace(/,/g, '{,}');
  return new RegExp(`(?<![\\d.,{}])(?:${esc(plain)}|${esc(tex)})(?![\\d]|[.,]\\d|\\{,\\})`);
}

const TEMPLATES = WEEK3.templates;

/* ── Seed-0 problems (the lesson try-its and first practice problems) ── */

describe('seed-0 problems', () => {
  const cases: { t: ProblemTemplate; ctx: string; givens: string[]; typed: string; value: number }[] = [
    { t: ratePerOne, ctx: 'car', givens: ['240 miles', '8 gallons'], typed: '30', value: 30 },
    { t: rateUnitPrice, ctx: 'shop', givens: ['25 ft', '\\$11.25'], typed: '0.45', value: 0.45 },
    { t: propTrip, ctx: 'car', givens: ['4 gallons', '120 miles', '330 mile'], typed: '11', value: 11 },
    { t: propMix, ctx: 'shop', givens: ['5 parts resin', '45 mL'], typed: '9', value: 9 },
    { t: scaleModel, ctx: 'car', givens: ['1:24', '7.5 in'], typed: '180', value: 180 },
    { t: scaleBlueprint, ctx: 'shop', givens: ['\\frac{1}{4}', '1 ft', '$2$ in'], typed: '8', value: 8 },
    { t: pctOf, ctx: 'car', givens: ['300 hp', '15%'], typed: '45', value: 45 },
    { t: pctWhole, ctx: 'car', givens: ['25%', '3.5 gallons'], typed: '14', value: 14 },
    { t: pctWhat, ctx: 'robot', givens: ['18', '24 shots'], typed: '75', value: 75 },
    { t: changePercent, ctx: 'engine', givens: ['240 hp', '276 hp'], typed: '15', value: 15 },
    { t: changeNewValue, ctx: 'bike', givens: ['80 psi', '15%'], typed: '68', value: 68 },
    { t: varyGears, ctx: 'bike', givens: ['180 RPM', '22T', '18T'], typed: '220', value: 220 },
    { t: varyWhich, ctx: 'shop', givens: ['0.6 in', '12 lb', '20 lb'], typed: '1', value: 1 },
  ];

  it('every curated seed passes the fits() check of its own template', () => {
    expect(CURATED_MISFITS).toEqual([]);
  });

  it('covers all thirteen templates', () => {
    expect(cases.map((c) => c.t.id).sort()).toEqual(TEMPLATES.map((t) => t.id).sort());
  });

  for (const c of cases) {
    it(`${c.t.id}: seed 0 is the curated ${c.ctx} problem`, () => {
      const p = c.t.generate(0);
      expect(p.context).toBe(c.ctx);
      for (const g of c.givens) expect(p.prompt, g).toContain(g);
      expect(p.answer.value).toBeCloseTo(c.value, 9);
      const r = dx(p, c.typed);
      expect(r.correct, `${c.typed}: ${r.feedback}`).toBe(true);
    });
  }

  it('the lesson try-its are seed 0 of the first template of each skill', () => {
    for (const l of WEEK3.lessons) {
      const skill = WEEK3.skills.find((s) => s.id === l.skillId)!;
      expect(l.tryIt).toEqual({ templateId: skill.templateIds[0], seed: 0 });
    }
  });
});

/* ── The main misconception of each template ──────────────────────────── */

describe('misconceptions are named, explained and never give the answer away', () => {
  const cases: { t: ProblemTemplate; seed: number; raw: string; tag: MistakeTag; says: RegExp }[] = [
    // 240 mi on 8 gal: divided the wrong way, multiplied, subtracted, slipped.
    { t: ratePerOne, seed: 0, raw: '0.03', tag: 'flipped-fraction', says: /upside down/ },
    { t: ratePerOne, seed: 0, raw: '1920', tag: 'multiplied-denominator', says: /divide/ },
    { t: ratePerOne, seed: 0, raw: '232', tag: 'added-instead', says: /different units/ },
    { t: ratePerOne, seed: 0, raw: '31', tag: 'arithmetic', says: /division/ },
    // $11.25 for 25 ft: feet per dollar, point in the wrong place, multiplied.
    { t: rateUnitPrice, seed: 0, raw: '2.22', tag: 'flipped-fraction', says: /feet per dollar/ },
    { t: rateUnitPrice, seed: 0, raw: '4.5', tag: 'decimal-place', says: /decimal point/ },
    { t: rateUnitPrice, seed: 0, raw: '281.25', tag: 'multiplied-denominator', says: /divide/ },
    // 4 gal for 120 mi, so 330 mi: flipped side, same difference, forgot to divide.
    { t: propTrip, seed: 0, raw: '9900', tag: 'proportion-setup', says: /swapped/ },
    { t: propTrip, seed: 0, raw: '1.45', tag: 'proportion-setup', says: /upside down/ },
    { t: propTrip, seed: 0, raw: '214', tag: 'added-instead', says: /multiplying/ },
    { t: propTrip, seed: 0, raw: '1320', tag: 'numerator-only', says: /divide/ },
    // 5:1 epoxy with 45 mL resin; 5:3 gearbox with 40 motor turns.
    { t: propMix, seed: 0, raw: '225', tag: 'proportion-setup', says: /upside down/ },
    { t: propMix, seed: 0, raw: '41', tag: 'added-instead', says: /multiplying/ },
    { t: propMix, seed: 3, raw: '120', tag: 'numerator-only', says: /divide/ },
    { t: propMix, seed: 3, raw: '66.67', tag: 'proportion-setup', says: /upside down/ },
    // 1:24 model, 7.5 in: divided instead of multiplying, added 24.
    { t: scaleModel, seed: 0, raw: '0.31', tag: 'proportion-setup', says: /multiply by 24/ },
    { t: scaleModel, seed: 0, raw: '31.5', tag: 'added-instead', says: /multiplying/ },
    // 1/4 in = 1 ft, 2 in drawn: scale upside down, ignored the scale.
    { t: scaleBlueprint, seed: 0, raw: '0.5', tag: 'proportion-setup', says: /upside down/ },
    { t: scaleBlueprint, seed: 0, raw: '2', tag: 'unknown', says: /length on the drawing/ },
    // 15% of 300 hp.
    { t: pctOf, seed: 0, raw: '4500', tag: 'percent-as-whole', says: /decimal first/ },
    { t: pctOf, seed: 0, raw: '2000', tag: 'percent-base', says: /whole/ },
    { t: pctOf, seed: 0, raw: '4.5', tag: 'decimal-place', says: /two places/ },
    { t: pctOf, seed: 0, raw: '255', tag: 'unknown', says: /other 85%/ },
    // 3.5 gal is 25% of the tank.
    { t: pctWhole, seed: 0, raw: '0.875', tag: 'percent-base', says: /the part/ },
    { t: pctWhole, seed: 0, raw: '0.14', tag: 'percent-as-whole', says: /decimal/ },
    { t: pctWhole, seed: 0, raw: '87.5', tag: 'percent-as-whole', says: /hundredths/ },
    // 18 of 24 shots.
    { t: pctWhat, seed: 0, raw: '133.33', tag: 'percent-base', says: /part over whole/ },
    { t: pctWhat, seed: 0, raw: '0.75', tag: 'percent-as-whole', says: /multiply by 100/ },
    { t: pctWhat, seed: 0, raw: '25', tag: 'unknown', says: /missed/ },
    // 240 hp to 276 hp.
    { t: changePercent, seed: 0, raw: '13.04', tag: 'percent-base', says: /starting value/ },
    { t: changePercent, seed: 0, raw: '0.15', tag: 'percent-as-whole', says: /multiply by 100/ },
    { t: changePercent, seed: 0, raw: '36', tag: 'unknown', says: /change itself/ },
    { t: changePercent, seed: 0, raw: '115', tag: 'unknown', says: /100%/ },
    { t: changePercent, seed: 0, raw: '-15', tag: 'sign-error', says: /positive/ },
    // 80 psi down 15%.
    { t: changeNewValue, seed: 0, raw: '12', tag: 'unknown', says: /One more step/ },
    { t: changeNewValue, seed: 0, raw: '92', tag: 'sign-error', says: /wrong way/ },
    { t: changeNewValue, seed: 0, raw: '65', tag: 'percent-as-whole', says: /percent itself/ },
    { t: changeNewValue, seed: 0, raw: '1200', tag: 'percent-as-whole', says: /hundredths/ },
    // 22T at 180 RPM, shift to 18T.
    { t: varyGears, seed: 0, raw: '147.27', tag: 'proportion-setup', says: /inversely/ },
    { t: varyGears, seed: 0, raw: '184', tag: 'added-instead', says: /factor/ },
    { t: varyGears, seed: 0, raw: '3960', tag: 'numerator-only', says: /Divide/ },
    // Spring: 0.6 in under 12 lb, so under 20 lb.
    { t: varyWhich, seed: 0, raw: '0.36', tag: 'proportion-setup', says: /wrong way/ },
    { t: varyWhich, seed: 0, raw: '8.6', tag: 'added-instead', says: /find k first/ },
  ];

  it('covers every template', () => {
    expect(new Set(cases.map((c) => c.t.id))).toEqual(new Set(TEMPLATES.map((t) => t.id)));
  });

  for (const c of cases) {
    it(`${c.t.id} seed ${c.seed}: "${c.raw}" is ${c.tag}`, () => {
      const p = c.t.generate(c.seed);
      const r = dx(p, c.raw);
      expect(r.correct, r.feedback).toBe(false);
      expect(r.tag, r.feedback).toBe(c.tag);
      expect(r.feedback).toMatch(c.says);
      if (c.tag !== 'unknown') expect(c.t.targets, `${c.t.id} should list ${c.tag}`).toContain(c.tag);
      expect(r.feedback, 'feedback gives the answer away').not.toMatch(answerPattern(p.answer.value));
    });
  }

  it('owned tags each show up in at least one template', () => {
    const used = new Set(TEMPLATES.flatMap((t) => t.targets));
    for (const tag of ['proportion-setup', 'percent-base', 'percent-as-whole'] as const) expect(used.has(tag), tag).toBe(true);
  });
});

/* ── Choice steps: every wrong option has its own diagnosis ───────────── */

describe('choice steps', () => {
  it('every wrong option of every choice step is diagnosed, and the right one moves around', () => {
    for (const t of TEMPLATES) {
      const rightAt = new Set<number>();
      for (const p of sample(t, 10)) {
        for (const s of p.steps) {
          if (s.answer.kind !== 'choice') continue;
          const n = s.answer.choices!.length;
          expect(n, `${p.id}: 3–4 options`).toBeGreaterThanOrEqual(3);
          expect(n).toBeLessThanOrEqual(4);
          rightAt.add(s.answer.value);
          for (let i = 0; i < n; i++) {
            if (i === s.answer.value) continue;
            const r = s.diagnose?.(parseAnswer(String(i), 'choice'));
            expect(r, `${p.id} ${s.id} option ${i}`).toBeTruthy();
            expect(r!.correct).toBe(false);
            expect(r!.tag, `${p.id} ${s.id} option ${i}`).toBeDefined();
            expect(r!.feedback.length).toBeGreaterThan(30);
          }
        }
      }
      if (rightAt.size > 0) expect(rightAt.size, `${t.id}: the right option shouldn't always sit in the same place`).toBeGreaterThan(1);
    }
  });
});

/* ── Rounding and the calculator ──────────────────────────────────────── */

describe('rounded answers', () => {
  it('unit prices accept anything within half a cent, and catch a cut-off', () => {
    const p = rateUnitPrice.generate(9); // $18.99 for 50 ft = 0.3798 per foot.
    expect(p.answer.tolerance).toBeCloseTo(0.005, 6);
    expect(dx(p, '0.38').correct).toBe(true);
    expect(dx(p, '0.3798').correct).toBe(true);
    const cut = dx(p, '0.37');
    expect(cut.correct).toBe(false);
    expect(cut.almost).toBe(true);
    expect(cut.feedback).toMatch(/round/);
    expect(dx(p, '0.39').correct).toBe(false);
  });

  it('percent changes accept anything within 0.05 of a percent', () => {
    const p = changePercent.generate(3); // 30 min to 26 min = 13.33...%.
    expect(p.answer.tolerance).toBeCloseTo(0.05, 6);
    expect(dx(p, '13.3').correct).toBe(true);
    expect(dx(p, '13.33').correct).toBe(true);
    expect(dx(p, '13.4').correct).toBe(false);
    expect(dx(p, '13').correct).toBe(false);
    expect(p.prompt).toMatch(/nearest tenth/);
  });

  it('marks only the messy-decimal templates for the calculator', () => {
    const calc = TEMPLATES.filter((t) => t.calculator).map((t) => t.id).sort();
    expect(calc).toEqual(['w3.change.percent', 'w3.rate.unit-price']);
    for (const t of TEMPLATES.filter((x) => x.calculator)) {
      for (const p of sample(t, 5)) expect(p.prompt, p.id).toMatch(/to the nearest/);
    }
  });

  it('exact answers accept fractions and mixed numbers of the same value', () => {
    expect(dx(scaleBlueprint.generate(2), '54').correct).toBe(true);
    expect(dx(propTrip.generate(4), '3/4').correct).toBe(true); // kart: 0.75 gal.
    expect(dx(scaleModel.generate(1), '10').correct).toBe(true);
  });
});

/* ── Attempt first: nothing before the answer shows it ────────────────── */

/** The text labels and cells of a figure (its plain-text strings). */
function figureNumbers(fig: FigureSpec | undefined): string {
  const out: string[] = [];
  const walk = (x: unknown): void => {
    if (typeof x === 'string') out.push(x);
    else if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => k !== 'kind' && walk(v));
  };
  walk(fig);
  return out.join(' | ');
}

describe('attempt first', () => {
  it('no figure, caption, big idea or first step shows the answer', () => {
    for (const t of TEMPLATES) {
      for (const p of sample(t)) {
        const pat = answerPattern(p.answer.value);
        // Skip when the answer is also a given number, a tiny whole number like 1 (“1 in”, “1 ft”), or 100.
        if (p.answer.kind === 'choice' || pat.test(p.prompt) || (Number.isInteger(p.answer.value) && p.answer.value < 3) || p.answer.value === 100) continue; // 100 is “per hundred”
        const where = (s: string) => `${p.id}: ${s}`;
        expect(figureNumbers(p.figure), where('figure')).not.toMatch(pat);
        expect(p.figureCaption ?? '', where('caption')).not.toMatch(pat);
        expect(p.hints.bigIdea.text, where('big idea')).not.toMatch(pat);
        expect(figureNumbers(p.hints.bigIdea.figure), where('big idea figure')).not.toMatch(pat);
        expect(p.hints.firstStep, where('first step')).not.toMatch(pat);
        if (p.figure?.kind === 'percent-bar' && p.answer.unit === '%') expect(p.figure.percent, where('percent bar')).not.toBeCloseTo(p.answer.value, 6);
      }
    }
  });

  it('the similar problem (hint rung 3) has a different answer', () => {
    for (const t of TEMPLATES) {
      for (const p of sample(t, 10)) {
        expect(p.hints.similar.prompt, p.id).not.toBe(p.prompt);
        expect(p.hints.similar.answer, p.id).not.toMatch(answerPattern(p.answer.value));
      }
    }
  });
});

/* ── Copy rules ───────────────────────────────────────────────────────── */

function blockTexts(blocks: Block[]): string[] {
  return blocks.flatMap((b) => (b.kind === 'p' || b.kind === 'note' ? [b.text] : b.kind === 'list' ? b.items : b.kind === 'figure' ? [b.caption] : []));
}

function allTexts(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  for (const s of WEEK3.skills) out.push({ where: s.id, text: `${s.title} ${s.summary} ${s.engineerUse}` });
  for (const l of WEEK3.lessons) {
    const texts = [l.goal, l.picture.caption, ...blockTexts(l.why), l.worked.prompt, ...l.worked.steps.flatMap((s) => [s.text, s.why]), l.worked.check ?? '', l.engineersCorner.title, ...blockTexts(l.engineersCorner.body)];
    texts.forEach((text, i) => out.push({ where: `${l.id}[${i}]`, text }));
  }
  for (const mi of WEEK3.mistakes) [mi.name, mi.oneLiner, ...blockTexts(mi.fix)].forEach((text, i) => out.push({ where: `${mi.tag}[${i}]`, text }));
  for (const t of TEMPLATES) {
    for (const p of sample(t, 5)) {
      const texts = [p.prompt, p.figureCaption ?? '', p.hints.bigIdea.text, p.hints.firstStep, p.hints.similar.prompt, ...p.solution, ...p.steps.flatMap((s) => [s.prompt, s.why])];
      texts.forEach((text, i) => out.push({ where: `${p.id}[${i}]`, text }));
      for (const raw of ['1', '7', '0.5', '250', '-3']) out.push({ where: `${p.id} feedback ${raw}`, text: dx(p, raw).feedback });
    }
  }
  return out;
}

describe('copy rules', () => {
  const texts = allTexts();

  it('plain English: no em dashes, no straight double quotes, no curly apostrophes, no exclamations', () => {
    for (const { where, text } of texts) {
      expect(text, `${where}: no em dashes`).not.toMatch(/—/);
      expect(text, `${where}: use “ ” for quotes`).not.toMatch(/"/);
      expect(text, `${where}: use a straight apostrophe`).not.toMatch(/[’‘]/);
      expect(text, `${where}: double space`).not.toMatch(/ {2}/);
      expect(text, where).not.toMatch(/!/);
    }
  });

  it('writes thousands with a comma in prose and {,} in math', () => {
    for (const { where, text } of texts) {
      for (const part of splitMath(text)) {
        if (part.math) expect(part.value, `${where}: ${part.value}`).not.toMatch(/(?<![\d.])\d{4,}/);
        else expect(part.value, `${where}: ${part.value}`).not.toMatch(/(?<![\d.])\d{4,}(?!\d)/);
      }
    }
  });

  it('keeps inline math short enough for a phone', () => {
    for (const { where, text } of texts) {
      for (const part of splitMath(text)) if (part.math) expect(part.value.length, `${where}: ${part.value}`).toBeLessThanOrEqual(70);
    }
  });

  it('engineer’s corners are a real read (250 to 600 words)', () => {
    for (const l of WEEK3.lessons) {
      const words = blockTexts(l.engineersCorner.body).join(' ').split(/\s+/).filter(Boolean).length;
      expect(words, l.id).toBeGreaterThanOrEqual(250);
      expect(words, l.id).toBeLessThanOrEqual(600);
    }
  });

  it('every worked step has a why, and examples differ from every curated seed prompt', () => {
    for (const l of WEEK3.lessons) {
      for (const s of l.worked.steps) expect(s.why.length, l.id).toBeGreaterThan(20);
      const skill = WEEK3.skills.find((s) => s.id === l.skillId)!;
      for (const tid of skill.templateIds) {
        const t = TEMPLATES.find((x) => x.id === tid)!;
        for (let seed = 0; seed < 10; seed++) expect(t.generate(seed).prompt, `${l.id} vs ${tid} seed ${seed}`).not.toBe(l.worked.prompt);
      }
    }
  });
});
