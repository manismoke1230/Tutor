/* ════════════════════════════════════════════════════════════════════════════
 * The shared quality bar for weeks 2–12.
 *
 * Every week's test file calls describeWeek(WEEK<N>) and then adds its own
 * tests (curated seed-0 problems, promised feedback, misconception rules).
 * These checks are the floor, not the ceiling.
 * ════════════════════════════════════════════════════════════════════════════ */
import { describe, expect, it } from 'vitest';
import temml from 'temml';
import type { AnswerSpec, Block, ContextId, FigureSpec, Lesson, MistakeTag, ProblemInstance, ProblemTemplate, TML } from '../../types';
import { MISTAKE_TAGS } from '../../types';
import { parseAnswer, toSci } from '../../engine/answer';
import type { WeekContent } from '../week-content';

/** Which week writes the notebook entry (MistakeInfo) for each tag it introduces. */
export const TAG_OWNER: Partial<Record<MistakeTag, number>> = {
  'across-add': 2, 'mixed-number': 2, 'no-flip-divide': 2, 'decimal-place': 2,
  'proportion-setup': 3, 'percent-base': 3, 'percent-as-whole': 3,
  'conversion-flipped': 4, 'missed-conversion': 4, 'squared-units': 4,
  'sign-error': 5, 'order-of-operations': 5, distribution: 5, 'inverse-operation': 5,
  'slope-flipped': 6, 'slope-sign': 6, intercept: 6,
  'exponent-rule': 7, 'negative-exponent': 7, 'sci-form': 7,
  'added-sides': 8, 'forgot-root': 8, 'radius-diameter': 8,
  'trig-ratio': 9, 'angle-mode': 9, 'inverse-trig': 9,
  'swapped-xy': 10,
  'inequality-flip': 11, 'partial-solution': 11,
  'factor-sign': 12, 'growth-decay': 12,
};

/** Every skill id in the course, in teaching order (docs/COURSE.md). */
export const COURSE_SKILL_IDS: readonly string[] = [
  'w1.fraction-of-turn', 'w1.simplify', 'w1.ratio', 'w1.multiply-fraction', 'w1.gear-speed', 'w1.work-backward',
  'w2.compare-fractions', 'w2.add-fractions', 'w2.mixed-numbers', 'w2.multiply-fractions', 'w2.divide-fractions', 'w2.decimals',
  'w3.unit-rate', 'w3.proportions', 'w3.scale', 'w3.percent-of', 'w3.percent-change', 'w3.inverse-variation',
  'w4.conversion-factors', 'w4.metric', 'w4.chain-conversion', 'w4.rate-conversion', 'w4.area-volume-units', 'w4.estimation',
  'w5.negatives', 'w5.order-of-operations', 'w5.evaluate', 'w5.like-terms', 'w5.solve-linear', 'w5.rearrange',
  'w6.coordinates', 'w6.slope', 'w6.slope-intercept', 'w6.line-equation', 'w6.parallel-perpendicular', 'w6.linear-models',
  'w7.exponent-rules', 'w7.zero-negative', 'w7.sci-notation', 'w7.sci-operations', 'w7.square-roots', 'w7.engineering-prefixes',
  'w8.pythagorean', 'w8.missing-leg', 'w8.distance', 'w8.circles', 'w8.volume', 'w8.similar-triangles',
  'w9.trig-ratios', 'w9.find-side', 'w9.find-angle', 'w9.ramps-grades', 'w9.components', 'w9.radians',
  'w10.function-notation', 'w10.reading-graphs', 'w10.domain-range', 'w10.transformations', 'w10.composition', 'w10.inverse-functions',
  'w11.inequalities', 'w11.compound-abs', 'w11.systems-graphing', 'w11.systems-substitution', 'w11.systems-elimination', 'w11.systems-models',
  'w12.polynomials', 'w12.factoring', 'w12.quadratic-equations', 'w12.parabolas', 'w12.exponential', 'w12.logarithms',
];

export const FIGURE_KINDS: readonly FigureSpec['kind'][] = [
  'gear-pair', 'gear-train', 'fraction-turn', 'ratio-bars', 'split-bar', 'gear-lab',
  'fraction-bars', 'number-line', 'coord-plane', 'right-triangle', 'circle', 'cylinder', 'unit-chain', 'balance',
  'vector', 'powers-of-ten', 'table', 'similar-triangles', 'crank', 'percent-bar',
];

/* ── Rendering ────────────────────────────────────────────────────────── */

export function renderTexOrThrow(tex: string): void {
  temml.renderToString(tex, { throwOnError: true });
}

/** Every $…$ part of a TML string renders; dollars are balanced; no HTML or links. */
export function checkTML(text: TML, where: string): void {
  if (typeof text !== 'string') throw new Error(`${where}: not a string`);
  const unescaped = text.replace(/\\\$/g, '');
  const parts = unescaped.split('$');
  if (parts.length % 2 === 0) throw new Error(`${where}: unbalanced $ in ${JSON.stringify(text)}`);
  for (let i = 1; i < parts.length; i += 2) {
    try {
      renderTexOrThrow(parts[i]);
    } catch (e) {
      throw new Error(`${where}: math does not render: ${JSON.stringify(parts[i])} (${(e as Error).message})`);
    }
  }
  if (/<[a-z/][^>]*>/i.test(unescaped)) throw new Error(`${where}: looks like HTML: ${JSON.stringify(text)}`);
  checkPlain(text, where);
}

/** No leaked undefined/NaN/Infinity/[object Object], no doubled spaces outside math. */
export function checkPlain(text: string, where: string): void {
  if (/\b(undefined|NaN|Infinity|null)\b|\[object /.test(text)) throw new Error(`${where}: leaked value in ${JSON.stringify(text)}`);
  if (/\S {2,}\S/.test(text.replace(/\$[^$]*\$/g, '$$'))) throw new Error(`${where}: doubled space in ${JSON.stringify(text)}`);
}

function checkBlocks(blocks: Block[], where: string): void {
  blocks.forEach((b, i) => {
    const at = `${where}[${i}]`;
    if (b.kind === 'p') checkTML(b.text, at);
    else if (b.kind === 'note') {
      checkPlain(b.label, `${at}.label`);
      checkTML(b.text, at);
    } else if (b.kind === 'list') b.items.forEach((t, j) => checkTML(t, `${at}.items[${j}]`));
    else if (b.kind === 'math') renderTexOrThrow(b.tex);
    else if (b.kind === 'figure') {
      checkFigure(b.figure, at);
      checkTML(b.caption, `${at}.caption`);
    }
  });
}

export function checkFigure(fig: FigureSpec, where: string): void {
  if (!FIGURE_KINDS.includes(fig.kind)) throw new Error(`${where}: unknown figure kind ${fig.kind}`);
  const json = JSON.stringify(fig);
  if (json.includes('null') || /NaN|Infinity/.test(json)) throw new Error(`${where}: figure has a bad value: ${json}`);
  if (/\$/.test(json)) throw new Error(`${where}: figure labels are plain text (no $…$): ${json}`);
}

export function checkLesson(l: Lesson): void {
  checkTML(l.goal, `${l.id}.goal`);
  checkFigure(l.picture.figure, `${l.id}.picture`);
  checkTML(l.picture.caption, `${l.id}.picture.caption`);
  checkBlocks(l.why, `${l.id}.why`);
  checkTML(l.worked.prompt, `${l.id}.worked.prompt`);
  if (l.worked.figure) checkFigure(l.worked.figure, `${l.id}.worked.figure`);
  l.worked.steps.forEach((s, i) => {
    checkTML(s.text, `${l.id}.worked.steps[${i}].text`);
    checkTML(s.why, `${l.id}.worked.steps[${i}].why`);
    if (s.math !== undefined) renderTexOrThrow(s.math);
  });
  if (l.worked.check !== undefined) checkTML(l.worked.check, `${l.id}.worked.check`);
  checkPlain(l.engineersCorner.title, `${l.id}.engineersCorner.title`);
  checkBlocks(l.engineersCorner.body, `${l.id}.engineersCorner.body`);
}

/* ── Answers ──────────────────────────────────────────────────────────── */

/** What a learner would type for the canonical answer. */
export function canonicalRaw(a: AnswerSpec): string {
  switch (a.kind) {
    case 'fraction':
      return a.num !== undefined && a.den !== undefined ? `${a.num}/${a.den}` : String(a.value);
    case 'ratio':
      return `${a.a}:${a.b}`;
    case 'choice':
      return String(a.value);
    case 'pair':
      return `(${a.x}, ${a.y})`;
    case 'set':
      return (a.values ?? [a.value]).join(', ');
    default: {
      if (a.requireSci) {
        const [m, e] = toSci(a.value);
        return `${m} x 10^${e}`;
      }
      return String(Number(a.value.toPrecision(12)));
    }
  }
}

export function checkAnswerSpec(a: AnswerSpec, where: string): void {
  if (!Number.isFinite(a.value)) throw new Error(`${where}: answer value is not finite`);
  if (a.kind === 'choice') {
    if (!a.choices || a.choices.length < 2 || a.choices.length > 6) throw new Error(`${where}: a choice needs 2–6 options`);
    if (!Number.isInteger(a.value) || a.value < 0 || a.value >= a.choices.length) throw new Error(`${where}: choice index out of range`);
    a.choices.forEach((c, i) => checkTML(c, `${where}.choices[${i}]`));
    if (new Set(a.choices).size !== a.choices.length) throw new Error(`${where}: repeated choice`);
  }
  if (a.kind === 'pair' && (a.x === undefined || a.y === undefined)) throw new Error(`${where}: pair needs x and y`);
  if (a.kind === 'set' && (!a.values || a.values.length === 0)) throw new Error(`${where}: set needs values`);
  if (a.kind === 'fraction' && (a.num === undefined || a.den === undefined)) throw new Error(`${where}: fraction needs num and den`);
  if (a.kind === 'ratio' && (a.a === undefined || a.b === undefined)) throw new Error(`${where}: ratio needs a and b`);
  // A format example ("like 3/4") must never be the answer itself.
  if (a.placeholder && a.kind !== 'choice') {
    const ex = parseAnswer(a.placeholder.replace(/^like\s+/, '').replace(/\s+or a decimal$/, ''), a.kind);
    const tol = a.tolerance ?? 1e-9 * Math.max(1, Math.abs(a.value));
    if (ex.ok && ex.value !== undefined && a.kind !== 'pair' && a.kind !== 'set' && Math.abs(ex.value - a.value) <= tol) {
      throw new Error(`${where}: the placeholder "${a.placeholder}" is the answer`);
    }
  }
}

/** Every text in a problem, for lint. */
function problemTexts(p: ProblemInstance): [string, TML][] {
  const out: [string, TML][] = [['prompt', p.prompt], ['bigIdea', p.hints.bigIdea.text], ['firstStep', p.hints.firstStep], ['similar.prompt', p.hints.similar.prompt], ['similar.answer', p.hints.similar.answer]];
  p.hints.similar.steps.forEach((s, i) => out.push([`similar.steps[${i}]`, s]));
  p.solution.forEach((s, i) => out.push([`solution[${i}]`, s]));
  p.steps.forEach((s, i) => {
    out.push([`steps[${i}].prompt`, s.prompt], [`steps[${i}].why`, s.why]);
  });
  return out;
}

export function checkProblem(t: ProblemTemplate, p: ProblemInstance): void {
  const where = p.id;
  expect(p.templateId).toBe(t.id);
  expect(p.skillId).toBe(t.skillId);
  expect(p.id).toBe(`${t.id}:${p.seed}:${p.context}`);
  expect(t.contexts).toContain(p.context);
  checkAnswerSpec(p.answer, `${where}.answer`);
  if (p.figure) checkFigure(p.figure, `${where}.figure`);
  if (p.figureCaption) checkPlain(p.figureCaption, `${where}.figureCaption`);
  for (const [k, text] of problemTexts(p)) checkTML(text, `${where}.${k}`);
  if (p.hints.bigIdea.figure) checkFigure(p.hints.bigIdea.figure, `${where}.bigIdea.figure`);
  expect(p.steps.length, `${where}: 1–4 guided steps`).toBeGreaterThanOrEqual(1);
  expect(p.steps.length).toBeLessThanOrEqual(4);
  p.steps.forEach((s, i) => checkAnswerSpec(s.answer, `${where}.steps[${i}].answer`));
  expect(p.solution.length, `${where}: a worked solution`).toBeGreaterThan(0);
  // The canonical answer is right by the template's own diagnosis.
  const raw = canonicalRaw(p.answer);
  const dx = p.diagnose(parseAnswer(raw, p.answer.kind));
  expect(dx.correct, `${where}: "${raw}" should be correct but got: ${dx.feedback}`).toBe(true);
  // The last guided step lands on the final answer.
  const last = p.steps[p.steps.length - 1];
  const lastRaw = canonicalRaw(last.answer);
  const ldx = p.diagnose(parseAnswer(lastRaw, p.answer.kind));
  expect(ldx.correct, `${where}: the last step's answer "${lastRaw}" should be the final answer`).toBe(true);
  // The similar problem (hint rung 3) is a different problem with a different answer.
  expect(p.hints.similar.prompt, `${where}: similar problem must differ`).not.toBe(p.prompt);
  const solved = p.solution.join(' ');
  expect(solved.length).toBeGreaterThan(0);
  // Junk never throws and never counts as right.
  for (const junk of ['', 'abc', '-1', '0', '1e99', '(1, 2)', '999999', '1/0']) {
    const j = p.diagnose(parseAnswer(junk, p.answer.kind));
    if (junk !== raw && j.correct) {
      const same = parseAnswer(junk, p.answer.kind);
      const sameValue = same.ok && same.value !== undefined && Math.abs(same.value - p.answer.value) < 1e-9;
      if (!sameValue && p.answer.kind !== 'choice') throw new Error(`${where}: junk "${junk}" was called correct`);
    }
  }
}

/* ── The suite ────────────────────────────────────────────────────────── */

export interface WeekCheckOptions {
  /** Random seeds per template and context (default 60). */
  randomSeeds?: number;
}

export function describeWeek(week: WeekContent, opts: WeekCheckOptions = {}): void {
  const n = week.def.week;
  const randomSeeds = opts.randomSeeds ?? 60;

  describe(`Build ${String(n).padStart(2, '0')} · shared checks`, () => {
    it('has six skills with ids, plates and lessons in order', () => {
      expect(week.def.code).toBe(`Build ${String(n).padStart(2, '0')}`);
      expect(week.skills).toHaveLength(6);
      week.skills.forEach((s, i) => {
        expect(s.id.startsWith(`w${n}.`), s.id).toBe(true);
        expect(s.week).toBe(n);
        expect(s.plate).toBe(`Pl. ${String((n - 1) * 6 + i + 1).padStart(2, '0')}`);
        expect(s.title.charAt(0)).toBe(s.title.charAt(0).toUpperCase());
        expect(s.estMinutes).toBeGreaterThan(0);
        expect(s.aleks, `${s.id}: set aleks (0–3)`).toBeDefined();
        checkPlain(s.title, `${s.id}.title`);
        checkPlain(s.summary, `${s.id}.summary`);
        checkPlain(s.engineerUse, `${s.id}.engineerUse`);
      });
      expect(new Set(week.skills.map((s) => s.id)).size).toBe(6);
      expect(week.lessons).toHaveLength(6);
      week.skills.forEach((s, i) => {
        const l = week.lessons[i];
        expect(l.id).toBe(s.lessonId);
        expect(l.skillId).toBe(s.id);
        expect(l.plate).toBe(s.plate);
      });
    });

    it('skill ids follow docs/COURSE.md, and prerequisites come earlier in the course', () => {
      const order = COURSE_SKILL_IDS;
      expect(week.skills.map((s) => s.id)).toEqual(order.filter((id) => id.startsWith(`w${n}.`)));
      for (const s of week.skills) {
        expect(s.prereqs.length, `${s.id}: needs at least one prerequisite`).toBeGreaterThan(0);
        for (const p of s.prereqs) {
          expect(order, `${s.id}: unknown prereq ${p}`).toContain(p);
          expect(order.indexOf(p), `${s.id}: prereq ${p} must come earlier`).toBeLessThan(order.indexOf(s.id));
        }
      }
    });

    it('every skill has at least two templates covering at least two settings', () => {
      const ids = new Set(week.templates.map((t) => t.id));
      expect(ids.size).toBe(week.templates.length);
      for (const s of week.skills) {
        expect(s.templateIds.length, s.id).toBeGreaterThanOrEqual(2);
        const ctx = new Set<ContextId>();
        for (const tid of s.templateIds) {
          expect(ids.has(tid), `${s.id}: template ${tid} missing`).toBe(true);
          const t = week.templates.find((x) => x.id === tid)!;
          expect(t.skillId).toBe(s.id);
          expect(tid.startsWith(`w${n}.`), tid).toBe(true);
          t.contexts.forEach((c) => ctx.add(c));
          for (const tag of t.targets) expect(MISTAKE_TAGS as readonly string[], `${tid}: unknown tag ${tag}`).toContain(tag);
        }
        expect(ctx.size, `${s.id}: at least two settings`).toBeGreaterThanOrEqual(2);
        if (s.placementTemplate) expect(s.templateIds).toContain(s.placementTemplate);
      }
    });

    it('lessons render, and each try-it is seed 0 of one of its skill’s templates', () => {
      for (const l of week.lessons) {
        checkLesson(l);
        const skill = week.skills.find((s) => s.id === l.skillId)!;
        expect(skill.templateIds, l.id).toContain(l.tryIt.templateId);
        expect(l.tryIt.seed, `${l.id}: the try-it is seed 0`).toBe(0);
        expect(l.worked.steps.length).toBeGreaterThan(0);
        expect(l.why.length).toBeGreaterThanOrEqual(2);
        expect(l.sources.length).toBeGreaterThan(0);
        const tryIt = week.templates.find((t) => t.id === l.tryIt.templateId)!.generate(0, l.tryIt.context);
        expect(tryIt.prompt, `${l.id}: the worked example must differ from the try-it`).not.toBe(l.worked.prompt);
      }
    });

    it('notebook entries exist for every tag this week introduces', () => {
      const owned = (Object.entries(TAG_OWNER) as [MistakeTag, number][]).filter(([, w]) => w === n).map(([t]) => t);
      const have = week.mistakes.map((m) => m.tag);
      expect(new Set(have).size).toBe(have.length);
      for (const t of owned) expect(have, `missing MistakeInfo for ${t}`).toContain(t);
      for (const m of week.mistakes) {
        expect(TAG_OWNER[m.tag], `${m.tag} belongs to another week`).toBe(n);
        checkPlain(m.name, `${m.tag}.name`);
        checkPlain(m.oneLiner, `${m.tag}.oneLiner`);
        checkBlocks(m.fix, `${m.tag}.fix`);
      }
    });

    for (const t of week.templates) {
      it(`${t.id}: curated and random problems are valid and deterministic`, () => {
        const seeds = [...Array(10).keys(), ...Array.from({ length: randomSeeds }, (_, i) => 10 + i * 7919)];
        for (const seed of seeds) {
          for (const ctx of [undefined, ...t.contexts]) {
            const p = t.generate(seed, ctx);
            checkProblem(t, p);
            const again = t.generate(seed, ctx);
            expect(again.prompt).toBe(p.prompt);
            expect(again.answer).toEqual(p.answer);
          }
        }
      });
    }
  });
}
