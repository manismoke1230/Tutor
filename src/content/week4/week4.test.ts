import { describe, expect, it } from 'vitest';
import type { Block, Diagnosis, FigureSpec, MistakeTag, ProblemInstance, ProblemTemplate } from '../../types';
import { parseAnswer } from '../../engine/answer';
import { splitMath } from '../../ui/math';
import { describeWeek } from '../shared/week-checks';
import { WEEK4 } from './index';
import { factorPick, factorSingle } from './templates/factor';
import { metricLength, metricMassVolume } from './templates/metric';
import { chainCross, chainLength } from './templates/chain';
import { rateMetric, rateRpm, rateSpeed } from './templates/rate';
import { areaSquare, volumeCubic } from './templates/area';
import { estimateRound, estimateSense } from './templates/estimate';
import { CURATED_MISFITS, d, roundTo } from './templates/util';

describeWeek(WEEK4);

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

/** The answer as shown (rounded to the asked precision), as a standalone number in prose or TeX. */
function answerPattern(p: ProblemInstance): RegExp {
  const tol = p.answer.tolerance;
  const places = tol ? Math.max(0, Math.round(-Math.log10(tol * 2))) : undefined;
  const plain = d(places === undefined ? p.answer.value : roundTo(p.answer.value, places));
  const tex = plain.replace(/,/g, '{,}');
  return new RegExp(`(?<![\\d.,{}])(?:${esc(plain)}|${esc(tex)})(?![\\d]|[.,]\\d|\\{,\\})`);
}

/** The text of the right option of a choice answer. */
const rightText = (p: ProblemInstance): string => p.answer.choices![p.answer.value];
/** The index of the option whose text contains `part`. */
const optionWith = (p: ProblemInstance, part: string): number => p.answer.choices!.findIndex((c) => c.includes(part));

const TEMPLATES = WEEK4.templates;

/* ── Seed-0 problems (the lesson try-its and first practice problems) ── */

describe('seed-0 problems', () => {
  const cases: { t: ProblemTemplate; ctx: string; givens: string[]; typed: string; value: number }[] = [
    { t: factorSingle, ctx: 'shop', givens: ['7 ft', 'inches'], typed: '84', value: 84 },
    { t: metricLength, ctx: 'printer', givens: ['85 mm', 'centimeters'], typed: '8.5 cm', value: 8.5 },
    { t: metricMassVolume, ctx: 'printer', givens: ['340 g', 'kilograms'], typed: '0.34', value: 0.34 },
    { t: chainLength, ctx: 'race', givens: ['0.25 mi', '5,280 ft', '12 in'], typed: '15,840', value: 15840 },
    { t: chainCross, ctx: 'shop', givens: ['6 ft', '2.54 cm', 'nearest tenth'], typed: '182.9', value: 182.88 },
    { t: rateSpeed, ctx: 'car', givens: ['60 mph', '5,280 ft', '3,600 s'], typed: '88 ft/s', value: 88 },
    { t: rateRpm, ctx: 'kart', givens: ['4,200 RPM'], typed: '70', value: 70 },
    { t: rateMetric, ctx: 'car', givens: ['130 km/h', '1.609 km', 'nearest tenth'], typed: '80.8 mph', value: 130 / 1.609 },
    { t: areaSquare, ctx: 'car', givens: ['432 in²', 'square feet'], typed: '3', value: 3 },
    { t: volumeCubic, ctx: 'engine', givens: ['5.7 L', '61.02 in³', 'nearest whole number'], typed: '348', value: 5.7 * 61.02 },
    { t: estimateRound, ctx: 'car', givens: ['4.8 hours', '62 mph', 'one significant figure'], typed: '300', value: 300 },
  ];

  it('every curated seed passes the fits() check of its own template', () => {
    expect(CURATED_MISFITS).toEqual([]);
  });

  for (const c of cases) {
    it(`${c.t.id}: seed 0 is the curated ${c.ctx} problem`, () => {
      const p = c.t.generate(0);
      expect(p.context).toBe(c.ctx);
      for (const g of c.givens) expect(p.prompt, g).toContain(g);
      expect(p.answer.value).toBeCloseTo(c.value, 6);
      const r = dx(p, c.typed);
      expect(r.correct, `${c.typed}: ${r.feedback}`).toBe(true);
    });
  }

  it('w4.factor.pick seed 0: 30 in to feet wants 1 ft over 12 in', () => {
    const p = factorPick.generate(0);
    expect(p.context).toBe('shop');
    expect(p.prompt).toContain('30 in');
    expect(rightText(p)).toContain('\\frac{1\\,\\text{ft}}{12\\,\\text{in}}');
    expect(dx(p, String(p.answer.value)).correct).toBe(true);
  });

  it('w4.estimate.sense seed 0: 350 in³ is about 5.74 L', () => {
    const p = estimateSense.generate(0);
    expect(p.context).toBe('engine');
    expect(p.prompt).toContain('350 in³');
    expect(rightText(p)).toBe('about 5.74 L');
  });

  it('covers all thirteen templates', () => {
    expect(cases.length + 2).toBe(TEMPLATES.length);
  });

  it('the lesson try-its are seed 0 of the first template of each skill', () => {
    for (const l of WEEK4.lessons) {
      const skill = WEEK4.skills.find((s) => s.id === l.skillId)!;
      expect(l.tryIt).toEqual({ templateId: skill.templateIds[0], seed: 0 });
    }
  });
});

/* ── The main misconceptions of each template ─────────────────────────── */

describe('misconceptions are named, explained and never give the answer away', () => {
  const cases: { t: ProblemTemplate; seed: number; raw: string; tag: MistakeTag; says: RegExp }[] = [
    // 7 ft to inches: divided by 12, didn't convert, slipped.
    { t: factorSingle, seed: 0, raw: '0.58', tag: 'conversion-flipped', says: /upside down/ },
    { t: factorSingle, seed: 0, raw: '7', tag: 'missed-conversion', says: /started with/ },
    { t: factorSingle, seed: 0, raw: '86', tag: 'arithmetic', says: /check the multiplying/ },
    // 85 mm to cm: point the wrong way, one place off.
    { t: metricLength, seed: 0, raw: '850', tag: 'conversion-flipped', says: /upside down/ },
    { t: metricLength, seed: 0, raw: '0.85', tag: 'decimal-place', says: /one place off/ },
    { t: metricLength, seed: 0, raw: '85', tag: 'decimal-place', says: /one place off/ },
    // 340 g to kg.
    { t: metricMassVolume, seed: 0, raw: '340000', tag: 'conversion-flipped', says: /upside down/ },
    { t: metricMassVolume, seed: 0, raw: '3.4', tag: 'decimal-place', says: /one place off/ },
    { t: metricMassVolume, seed: 0, raw: '0.034', tag: 'decimal-place', says: /one place off/ },
    // 0.25 mi to inches: stopped at feet, skipped feet, flipped the 12.
    { t: chainLength, seed: 0, raw: '1320', tag: 'missed-conversion', says: /feet never became inches/ },
    { t: chainLength, seed: 0, raw: '3', tag: 'missed-conversion', says: /miles never became feet/ },
    { t: chainLength, seed: 0, raw: '110', tag: 'conversion-flipped', says: /upside down/ },
    // 6 ft to cm: skipped a link, flipped the bridge, cut off instead of rounding.
    { t: chainCross, seed: 0, raw: '15.24', tag: 'missed-conversion', says: /left out a link/ },
    { t: chainCross, seed: 0, raw: '72', tag: 'missed-conversion', says: /left out a link/ },
    { t: chainCross, seed: 0, raw: '28.35', tag: 'conversion-flipped', says: /upside down/ },
    // 60 mph to ft/s: stopped at ft/h, every factor flipped.
    { t: rateSpeed, seed: 0, raw: '316800', tag: 'missed-conversion', says: /hours never became seconds/ },
    { t: rateSpeed, seed: 0, raw: '40.91', tag: 'conversion-flipped', says: /Every factor/ },
    { t: rateSpeed, seed: 0, raw: '60', tag: 'missed-conversion', says: /started with/ },
    // 4,200 RPM to rev/s.
    { t: rateRpm, seed: 0, raw: '252000', tag: 'conversion-flipped', says: /rate per second is smaller/ },
    { t: rateRpm, seed: 0, raw: '4200', tag: 'missed-conversion', says: /started with/ },
    // 130 km/h to mph.
    { t: rateMetric, seed: 0, raw: '209.2', tag: 'conversion-flipped', says: /upside down/ },
    { t: rateMetric, seed: 0, raw: '130', tag: 'missed-conversion', says: /started with/ },
    // 432 in² to ft²: used 12 instead of 144, flipped.
    { t: areaSquare, seed: 0, raw: '36', tag: 'squared-units', says: /length factor once/ },
    { t: areaSquare, seed: 0, raw: '62208', tag: 'conversion-flipped', says: /upside down/ },
    // 5.7 L to in³; 212 cc to in³ with 2.54 used once or squared.
    { t: volumeCubic, seed: 0, raw: '0.093', tag: 'conversion-flipped', says: /upside down/ },
    { t: volumeCubic, seed: 1, raw: '83.5', tag: 'squared-units', says: /length factor once/ },
    { t: volumeCubic, seed: 1, raw: '32.9', tag: 'squared-units', says: /squared the length factor/ },
    { t: volumeCubic, seed: 1, raw: '3474', tag: 'conversion-flipped', says: /upside down/ },
    // 4.8 h at 62 mph: the exact value, rounded only one, decimal point off.
    { t: estimateRound, seed: 0, raw: '297.6', tag: 'unknown', says: /exact value/ },
    { t: estimateRound, seed: 0, raw: '310', tag: 'unknown', says: /not the speed/ },
    { t: estimateRound, seed: 0, raw: '3000', tag: 'decimal-place', says: /decimal point/ },
  ];

  it('covers every typed template', () => {
    const typed = TEMPLATES.filter((t) => t.generate(0).answer.kind !== 'choice').map((t) => t.id);
    expect(new Set(cases.map((c) => c.t.id))).toEqual(new Set(typed));
  });

  for (const c of cases) {
    it(`${c.t.id} seed ${c.seed}: "${c.raw}" is ${c.tag}`, () => {
      const p = c.t.generate(c.seed);
      const r = dx(p, c.raw);
      expect(r.correct, r.feedback).toBe(false);
      expect(r.tag, r.feedback).toBe(c.tag);
      expect(r.feedback).toMatch(c.says);
      if (c.tag !== 'unknown') expect(c.t.targets, `${c.t.id} should list ${c.tag}`).toContain(c.tag);
      expect(r.feedback, 'feedback gives the answer away').not.toMatch(answerPattern(p));
    });
  }

  it('the factor choice: upside down is conversion-flipped, not equal to one is explained', () => {
    const p = factorPick.generate(0); // 30 in to feet.
    const flipped = dx(p, String(optionWith(p, '\\frac{12\\,\\text{in}}{1\\,\\text{ft}}')));
    expect(flipped.tag).toBe('conversion-flipped');
    expect(flipped.feedback).toMatch(/don't cancel/);
    const notOne = dx(p, String(optionWith(p, '\\frac{12\\,\\text{ft}}{1\\,\\text{in}}')));
    expect(notOne.tag).toBe('unknown');
    expect(notOne.feedback).toMatch(/isn't equal to one/);
  });

  it('the sense check: each wrong value is the result of a named slip', () => {
    const p = estimateSense.generate(0); // 350 in³ to liters.
    expect(dx(p, String(optionWith(p, '21,400'))).tag).toBe('conversion-flipped');
    expect(dx(p, String(optionWith(p, 'about 350 L'))).tag).toBe('missed-conversion');
    expect(dx(p, String(optionWith(p, '57.4'))).tag).toBe('decimal-place');
    const area = estimateSense.generate(2); // 32 ft² of plywood to in².
    expect(dx(area, String(optionWith(area, 'about 384 in²'))).tag).toBe('squared-units');
  });

  it('owned tags each show up in at least one template', () => {
    const used = new Set(TEMPLATES.flatMap((t) => t.targets));
    for (const tag of ['conversion-flipped', 'missed-conversion', 'squared-units'] as const) expect(used.has(tag), tag).toBe(true);
  });
});

/* ── Choice steps: every wrong option has its own diagnosis ───────────── */

describe('choice steps', () => {
  it('every wrong option of every choice is diagnosed, and the right one moves around', () => {
    for (const t of TEMPLATES) {
      const rightAt = new Set<number>();
      for (const p of sample(t, 10)) {
        const specs = [...p.steps.map((s) => ({ spec: s.answer, diag: s.diagnose })), { spec: p.answer, diag: undefined }];
        for (const { spec, diag } of specs) {
          if (spec.kind !== 'choice') continue;
          const n = spec.choices!.length;
          expect(n, `${p.id}: 3–4 options`).toBeGreaterThanOrEqual(3);
          expect(n).toBeLessThanOrEqual(4);
          rightAt.add(spec.value);
          for (let i = 0; i < n; i++) {
            if (i === spec.value) continue;
            const q = parseAnswer(String(i), 'choice');
            const r = diag ? diag(q) : p.diagnose(q);
            expect(r, `${p.id} option ${i}`).toBeTruthy();
            expect(r!.correct).toBe(false);
            expect(r!.tag, `${p.id} option ${i}`).toBeDefined();
            expect(r!.feedback.length).toBeGreaterThan(30);
          }
        }
      }
      if (rightAt.size > 0) expect(rightAt.size, `${t.id}: the right option shouldn't always sit in the same place`).toBeGreaterThan(1);
    }
  });

  it('the factor question never shows its answer in the figure or the similar problem', () => {
    for (const p of sample(factorPick, 10)) {
      expect(JSON.stringify(p.figure)).not.toContain('/');
      expect(p.hints.similar.answer, p.id).not.toBe(`$${rightText(p).replace(/^\$|\$$/g, '')}$`);
    }
  });
});

/* ── Rounding and the calculator ──────────────────────────────────────── */

describe('rounded answers', () => {
  it('a chain to the nearest tenth accepts half a tenth either way, and catches a cut-off', () => {
    const p = chainCross.generate(0); // 182.88 cm.
    expect(p.answer.tolerance).toBeCloseTo(0.05, 6);
    expect(dx(p, '182.9').correct).toBe(true);
    expect(dx(p, '182.88 cm').correct).toBe(true);
    const cut = dx(p, '182.8');
    expect(cut.correct).toBe(false);
    expect(cut.almost).toBe(true);
    expect(cut.feedback).toMatch(/round/);
    expect(dx(p, '183').correct).toBe(false);
  });

  it('displacement to the nearest whole number accepts 348 and 347.8 but not 347', () => {
    const p = volumeCubic.generate(0);
    expect(dx(p, '348').correct).toBe(true);
    expect(dx(p, '347.8 cubic inches').correct).toBe(true);
    expect(dx(p, '347').correct).toBe(false);
    expect(dx(p, '347').almost).toBe(true);
  });

  it('a slow flow is asked to the nearest hundredth', () => {
    const p = rateMetric.generate(8); // pickup: 4 gal/h to L/min.
    expect(p.context).toBe('truck');
    expect(p.prompt).toMatch(/nearest hundredth/);
    expect(dx(p, '0.25').correct).toBe(true);
    expect(dx(p, '0.26').correct).toBe(false);
  });

  it('marks only the messy-decimal templates for the calculator', () => {
    const calc = TEMPLATES.filter((t) => t.calculator).map((t) => t.id).sort();
    expect(calc).toEqual(['w4.chain.cross', 'w4.rate.metric', 'w4.volume.cubic']);
    for (const t of TEMPLATES.filter((x) => x.calculator)) {
      for (const p of sample(t, 5)) expect(p.prompt, p.id).toMatch(/Round to the nearest/);
    }
  });

  it('says how to round exactly when the answer is rounded, and never otherwise', () => {
    for (const t of TEMPLATES) {
      for (const p of sample(t, 5)) {
        if (p.answer.kind !== 'number') continue;
        if (p.answer.tolerance) expect(p.prompt, p.id).toMatch(/Round to the nearest (whole number|tenth|hundredth)\./);
        else expect(p.prompt, p.id).not.toMatch(/nearest/);
      }
    }
  });
});

/* ── Real-world numbers ───────────────────────────────────────────────── */

describe('conversion facts', () => {
  it('exact definitions are exact', () => {
    expect(rateSpeed.generate(0).answer.value).toBe(88); // 60 mph = 88 ft/s.
    expect(factorSingle.generate(5).answer.value).toBeCloseTo(66.04, 9); // 26 in = 66.04 cm (1 in = 2.54 cm).
    expect(chainLength.generate(0).answer.value).toBe(15840); // a quarter mile is 15,840 in.
    expect(metricMassVolume.generate(4).answer.value).toBeCloseTo(0.6, 9); // 600 cc = 0.6 L.
  });

  it('rounded facts match the exact ones', () => {
    expect(Math.abs(1000 / 2.54 ** 3 - 61.02)).toBeLessThan(0.01); // 1 L in cubic inches.
    expect(Math.abs(1.609344 - 1.609)).toBeLessThan(0.001); // 1 mi in km.
    expect(Math.abs(3.785411784 - 3.785)).toBeLessThan(0.001); // 1 gal in L.
    expect(volumeCubic.generate(0).answer.value).toBeGreaterThan(345); // a 5.7 L V8 is about 350 in³.
    expect(volumeCubic.generate(0).answer.value).toBeLessThan(352);
    expect(volumeCubic.generate(1).answer.value).toBeCloseTo(12.94, 2); // a 212 cc kart engine.
  });

  it('kart engines run 3,300 to 6,000 RPM, and rates land on realistic values', () => {
    for (const p of sample(rateRpm, 20)) {
      if (p.context === 'kart') {
        const rpm = p.answer.value * 60;
        expect(rpm).toBeGreaterThanOrEqual(3300);
        expect(rpm).toBeLessThanOrEqual(6000);
      }
    }
    for (const p of sample(rateSpeed, 20)) if (p.context === 'car') expect(p.answer.value).toBeLessThanOrEqual(110);
  });
});

/* ── Attempt first: nothing before the answer shows it ────────────────── */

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
        if (p.answer.kind === 'choice') continue;
        const pat = answerPattern(p);
        if (pat.test(p.prompt) || (Number.isInteger(p.answer.value) && p.answer.value < 3)) continue;
        const where = (s: string) => `${p.id}: ${s}`;
        expect(figureNumbers(p.figure), where('figure')).not.toMatch(pat);
        expect(p.figureCaption ?? '', where('caption')).not.toMatch(pat);
        expect(p.hints.bigIdea.text, where('big idea')).not.toMatch(pat);
        expect(figureNumbers(p.hints.bigIdea.figure), where('big idea figure')).not.toMatch(pat);
        expect(p.hints.firstStep, where('first step')).not.toMatch(pat);
      }
    }
  });

  it('the similar problem (hint rung 3) has a different answer', () => {
    for (const t of TEMPLATES) {
      for (const p of sample(t, 10)) {
        expect(p.hints.similar.prompt, p.id).not.toBe(p.prompt);
        if (p.answer.kind !== 'choice') expect(p.hints.similar.answer, p.id).not.toMatch(answerPattern(p));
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
  for (const s of WEEK4.skills) out.push({ where: s.id, text: `${s.title} ${s.summary} ${s.engineerUse}` });
  for (const l of WEEK4.lessons) {
    const texts = [l.goal, l.picture.caption, ...blockTexts(l.why), l.worked.prompt, ...l.worked.steps.flatMap((s) => [s.text, s.why]), l.worked.check ?? '', l.engineersCorner.title, ...blockTexts(l.engineersCorner.body)];
    texts.forEach((text, i) => out.push({ where: `${l.id}[${i}]`, text }));
  }
  for (const mi of WEEK4.mistakes) [mi.name, mi.oneLiner, ...blockTexts(mi.fix)].forEach((text, i) => out.push({ where: `${mi.tag}[${i}]`, text }));
  for (const t of TEMPLATES) {
    for (const p of sample(t, 5)) {
      const texts = [p.prompt, p.figureCaption ?? '', p.hints.bigIdea.text, p.hints.firstStep, p.hints.similar.prompt, ...p.solution, ...p.steps.flatMap((s) => [s.prompt, s.why])];
      texts.forEach((text, i) => out.push({ where: `${p.id}[${i}]`, text }));
      for (const raw of ['1', '7', '0.5', '250', '-3', '2']) out.push({ where: `${p.id} feedback ${raw}`, text: dx(p, raw).feedback });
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

  it('writes thousands with a comma in prose and {,} in math (years and course numbers aside)', () => {
    for (const { where, text } of texts) {
      for (const part of splitMath(text.replace(/\b(?:In|in|September) (?:19|20)\d\d\b|ENGR \d{4}/g, ''))) {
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
    for (const l of WEEK4.lessons) {
      const words = blockTexts(l.engineersCorner.body).join(' ').split(/\s+/).filter(Boolean).length;
      expect(words, l.id).toBeGreaterThanOrEqual(250);
      expect(words, l.id).toBeLessThanOrEqual(600);
    }
  });

  it('every worked step has a why, and examples differ from every curated seed prompt', () => {
    for (const l of WEEK4.lessons) {
      for (const s of l.worked.steps) expect(s.why.length, l.id).toBeGreaterThan(20);
      const skill = WEEK4.skills.find((s) => s.id === l.skillId)!;
      for (const tid of skill.templateIds) {
        const t = TEMPLATES.find((x) => x.id === tid)!;
        for (let seed = 0; seed < 10; seed++) expect(t.generate(seed).prompt, `${l.id} vs ${tid} seed ${seed}`).not.toBe(l.worked.prompt);
      }
    }
  });
});
