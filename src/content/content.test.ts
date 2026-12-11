/* Content lint for Week 1: structure, contracts with SPEC §4, every TML string
 * and every piece of math rendering with temml, figure specs, sources, copy rules. */
import temml from 'temml';
import { describe, expect, it } from 'vitest';
import { WEEK1_SKILLS, type Block, type FigureSpec, type Lesson, type MistakeTag, type SkillId } from '../types';
import type { CoreMistakeTag } from './mistakes';
import { splitMath } from '../ui/math';
import { content } from './index';
import { MISTAKES } from './mistakes';
import { WEEK1_LESSONS } from './week1/lessons';
import { WEEK1_SKILL_DEFS } from './week1/skills';
import { WEEK1_TEMPLATES } from './week1/templates';

/* ── SPEC §4, restated so drift in either place fails loudly ─────────────── */

const SPEC: Record<SkillId, { plate: string; title: string; prereqs: SkillId[]; templates: string[]; tryIt: string }> = {
  'w1.fraction-of-turn': {
    plate: 'Pl. 01',
    title: 'Fractions as parts of a turn',
    prereqs: [],
    templates: ['w1.fot.teeth', 'w1.fot.degrees'],
    tryIt: 'w1.fot.teeth',
  },
  'w1.simplify': {
    plate: 'Pl. 02',
    title: 'Simplifying fractions',
    prereqs: ['w1.fraction-of-turn'],
    templates: ['w1.simp.fraction', 'w1.simp.teeth'],
    tryIt: 'w1.simp.fraction',
  },
  'w1.ratio': {
    plate: 'Pl. 03',
    title: 'Gear ratios as ratios',
    prereqs: ['w1.simplify'],
    templates: ['w1.ratio.gear-ratio', 'w1.ratio.turns'],
    tryIt: 'w1.ratio.gear-ratio',
  },
  'w1.multiply-fraction': {
    plate: 'Pl. 04',
    title: 'Multiplying by a fraction',
    prereqs: ['w1.simplify'],
    templates: ['w1.mult.rpm', 'w1.mult.teeth'],
    tryIt: 'w1.mult.rpm',
  },
  'w1.gear-speed': {
    plate: 'Pl. 05',
    title: 'Gear ratios: how fast the wheel spins',
    prereqs: ['w1.ratio', 'w1.multiply-fraction'],
    templates: ['w1.speed.slow-down', 'w1.speed.speed-up'],
    tryIt: 'w1.speed.slow-down',
  },
  'w1.work-backward': {
    plate: 'Pl. 06',
    title: 'Working backward from a target speed',
    prereqs: ['w1.gear-speed'],
    templates: ['w1.back.teeth-for-ratio', 'w1.back.input-speed'],
    tryIt: 'w1.back.teeth-for-ratio',
  },
};

/** Fragments of each lesson's try-it problem (SPEC §4 seed 0, plus seed 1 for work-backward).
 *  The generator owns those problems, so the lesson must never restate them. */
const TRY_IT_FRAGMENTS: Record<SkillId, string[]> = {
  'w1.fraction-of-turn': ['9/36', String.raw`\frac{9}{36}`, '36 teeth', '36-tooth', '36T', '9 teeth'],
  'w1.simplify': ['18/24', String.raw`\frac{18}{24}`, '3/4', String.raw`\frac{3}{4}`],
  'w1.ratio': ['10T', '25T', '10-tooth', '25-tooth', '25:10', '5:2'],
  'w1.multiply-fraction': ['2/5', String.raw`\frac{2}{5}`, '200', '80 RPM'],
  'w1.gear-speed': ['10T', '25T', '10-tooth', '25-tooth', '200', '80 RPM', '500', String.raw`\frac{10}{25}`],
  'w1.work-backward': ['1/4', String.raw`\frac{1}{4}`, '48', '12T', '12-tooth', '16T', '64'],
};

/** The worked examples must be exactly SPEC §4's right-hand column. */
const WORKED_MUST_MENTION: Record<SkillId, string[]> = {
  'w1.fraction-of-turn': ['24-tooth', '6 teeth', String.raw`\frac{6}{24}`, String.raw`\frac{1}{4}`],
  'w1.simplify': [String.raw`\frac{12}{36}`, String.raw`\frac{1}{3}`],
  'w1.ratio': ['12T', '36T', '36:12', '3:1'],
  'w1.multiply-fraction': [String.raw`300 \times \frac{1}{3}`, '100'],
  'w1.gear-speed': ['12T', '36T', '300 RPM', '100 RPM'],
  'w1.work-backward': [String.raw`\frac{1}{3}`, '15 teeth', '45 teeth'],
};

const ALL_TAGS = [
  'flipped-fraction',
  'flipped-ratio',
  'not-simplified',
  'partly-simplified',
  'one-part-only',
  'added-instead',
  'used-one-count',
  'multiplied-denominator',
  'numerator-only',
  'ratio-order',
  'full-turn-size',
  'arithmetic',
  'unknown',
] as const satisfies readonly CoreMistakeTag[];
// Compile-time: ALL_TAGS must list every core MistakeTag (weeks 2–12 test their own).
const allTagsListed: Exclude<CoreMistakeTag, (typeof ALL_TAGS)[number]> extends never ? true : false = true;

/* ── String collection ────────────────────────────────────────────────────── */

interface Found { where: string; text: string }

class Collector {
  tml: Found[] = [];
  tex: Found[] = [];
  plain: Found[] = [];
  figures: { where: string; fig: FigureSpec }[] = [];

  blocks(blocks: Block[], where: string) {
    blocks.forEach((b, i) => {
      const at = `${where}[${i}]`;
      switch (b.kind) {
        case 'p':
          this.tml.push({ where: at, text: b.text });
          break;
        case 'note':
          this.plain.push({ where: `${at}.label`, text: b.label });
          this.tml.push({ where: at, text: b.text });
          break;
        case 'list':
          b.items.forEach((item, j) => this.tml.push({ where: `${at}.items[${j}]`, text: item }));
          break;
        case 'math':
          this.tex.push({ where: at, text: b.tex });
          break;
        case 'figure':
          this.figure(b.figure, at);
          this.tml.push({ where: `${at}.caption`, text: b.caption });
          break;
      }
    });
  }

  figure(fig: FigureSpec, where: string) {
    this.figures.push({ where, fig });
    if (fig.kind === 'gear-pair' && fig.names) fig.names.forEach((n, i) => this.plain.push({ where: `${where}.names[${i}]`, text: n }));
    if (fig.kind === 'gear-train' && fig.names) fig.names.forEach((n, i) => this.plain.push({ where: `${where}.names[${i}]`, text: n }));
    if (fig.kind === 'fraction-turn' && fig.name) this.plain.push({ where: `${where}.name`, text: fig.name });
    if (fig.kind === 'ratio-bars') {
      this.plain.push({ where: `${where}.labelA`, text: fig.labelA });
      this.plain.push({ where: `${where}.labelB`, text: fig.labelB });
    }
    if (fig.kind === 'split-bar' && fig.unit) this.plain.push({ where: `${where}.unit`, text: fig.unit });
  }

  /** Every string, for copy-wide lint. */
  all(): Found[] {
    return [...this.tml, ...this.tex, ...this.plain];
  }
}

function collectLesson(l: Lesson): Collector {
  const c = new Collector();
  const at = l.id;
  c.plain.push({ where: `${at}.id`, text: l.id }, { where: `${at}.title`, text: l.title }, { where: `${at}.plate`, text: l.plate });
  c.tml.push({ where: `${at}.goal`, text: l.goal });
  c.figure(l.picture.figure, `${at}.picture`);
  c.tml.push({ where: `${at}.picture.caption`, text: l.picture.caption });
  c.blocks(l.why, `${at}.why`);
  c.tml.push({ where: `${at}.worked.prompt`, text: l.worked.prompt });
  if (l.worked.figure) c.figure(l.worked.figure, `${at}.worked.figure`);
  l.worked.steps.forEach((s, i) => {
    c.tml.push({ where: `${at}.worked.steps[${i}].text`, text: s.text });
    c.tml.push({ where: `${at}.worked.steps[${i}].why`, text: s.why });
    if (s.math !== undefined) c.tex.push({ where: `${at}.worked.steps[${i}].math`, text: s.math });
  });
  if (l.worked.check !== undefined) c.tml.push({ where: `${at}.worked.check`, text: l.worked.check });
  c.plain.push({ where: `${at}.engineersCorner.title`, text: l.engineersCorner.title });
  c.blocks(l.engineersCorner.body, `${at}.engineersCorner.body`);
  l.sources.forEach((s, i) => {
    c.plain.push({ where: `${at}.sources[${i}].label`, text: s.label }, { where: `${at}.sources[${i}].url`, text: s.url });
    if (s.note !== undefined) c.plain.push({ where: `${at}.sources[${i}].note`, text: s.note });
  });
  return c;
}

function collectMistakes(): Collector {
  const c = new Collector();
  for (const mi of MISTAKES) {
    c.plain.push({ where: `mistake.${mi.tag}.name`, text: mi.name }, { where: `mistake.${mi.tag}.oneLiner`, text: mi.oneLiner });
    c.blocks(mi.fix, `mistake.${mi.tag}.fix`);
  }
  return c;
}

function collectSkills(): Collector {
  const c = new Collector();
  for (const s of WEEK1_SKILL_DEFS) {
    for (const key of ['title', 'summary', 'engineerUse', 'plate'] as const) c.plain.push({ where: `skill.${s.id}.${key}`, text: s[key] });
  }
  return c;
}

const lessonCollections = WEEK1_LESSONS.map((l) => ({ lesson: l, c: collectLesson(l) }));
const mistakeCollection = collectMistakes();
const skillCollection = collectSkills();
const everything: Collector[] = [...lessonCollections.map((x) => x.c), mistakeCollection, skillCollection];
const ALL_TML = everything.flatMap((c) => c.tml);
const ALL_TEX = everything.flatMap((c) => c.tex);
const ALL_STRINGS = everything.flatMap((c) => c.all());
const ALL_FIGURES = everything.flatMap((c) => c.figures);

/** Math pieces inside a TML string. */
const inlineMath = (text: string) => splitMath(text).filter((p) => p.math).map((p) => p.value);
/** Prose pieces inside a TML string. */
const prose = (text: string) => splitMath(text).filter((p) => !p.math).map((p) => p.value);
/** Unescaped dollar signs. */
const dollars = (text: string) => (text.match(/(?<!\\)\$/g) ?? []).length;

/**
 * Rough rendered width of TeX in character cells. Fractions stack, so they
 * count as their wider half; operators carry spacing, so they count 2.5.
 * Calibrated on a 402 px phone: 1 cell ≈ 10.6 px of display math, and the
 * reading column is 350 px wide at 390 px, so 32 cells is the safe limit.
 */
function texWidth(tex: string): number {
  const OPS = /\\times|\\div|\\to|\\approx|\\qquad|\\quad|=|:|\+|-/g;
  const measure = (x: string): number => {
    const ops = (x.match(OPS) ?? []).length;
    const rest = x.replace(OPS, '').replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}^]/g, '');
    return rest.length + 2.5 * ops;
  };
  let s = tex
    .replace(/\\text\{([^{}]*)\}/g, (_m, t: string) => t.replace(/ /g, '_'))
    .replace(/\{,\}/g, ',')
    .replace(/\s+/g, '');
  const FRAC = /\\frac\{([^{}]*)\}\{([^{}]*)\}/;
  for (let mm = FRAC.exec(s); mm; mm = FRAC.exec(s)) {
    const w = Math.max(measure(mm[1]), measure(mm[2]));
    s = s.slice(0, mm.index) + '#'.repeat(Math.ceil(w)) + s.slice(mm.index + mm[0].length);
  }
  return measure(s);
}
const PHONE_MATH_CELLS = 32;

function renders(tex: string, displayMode: boolean): string | null {
  try {
    temml.renderToString(tex, { displayMode, throwOnError: true });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** TML → rough plain words (math counts as one word) for word counts. */
function words(text: string): number {
  return splitMath(text)
    .map((p) => (p.math ? ' M ' : p.value.replace(/\*\*/g, '')))
    .join('')
    .split(/\s+/)
    .filter(Boolean).length;
}

function blockWords(blocks: Block[]): number {
  return blocks.reduce((n, b) => {
    if (b.kind === 'p' || b.kind === 'note') return n + words(b.text);
    if (b.kind === 'list') return n + b.items.reduce((k, it) => k + words(it), 0);
    if (b.kind === 'figure') return n + words(b.caption);
    return n + 1;
  }, 0);
}

function figureProblems(fig: FigureSpec): string[] {
  const out: string[] = [];
  const teeth = (n: number, name: string) => {
    if (!Number.isInteger(n) || n < 6 || n > 120) out.push(`${name}=${n} must be an integer from 6 to 120`);
  };
  const positive = (n: number, name: string) => {
    if (!Number.isFinite(n) || n <= 0) out.push(`${name}=${n} must be positive`);
  };
  switch (fig.kind) {
    case 'gear-pair':
      teeth(fig.driverTeeth, 'driverTeeth');
      teeth(fig.drivenTeeth, 'drivenTeeth');
      if (fig.driverRpm !== undefined) positive(fig.driverRpm, 'driverRpm');
      if (fig.names && (fig.names.length !== 2 || fig.names.some((n) => !n.trim()))) out.push('names must be two non-empty strings');
      break;
    case 'gear-train':
      if (fig.teeth.length < 2) out.push('a gear train needs at least two gears');
      fig.teeth.forEach((t, i) => teeth(t, `teeth[${i}]`));
      if (fig.driverRpm !== undefined) positive(fig.driverRpm, 'driverRpm');
      if (fig.names && fig.names.length !== fig.teeth.length) out.push('names must match teeth');
      break;
    case 'fraction-turn':
      teeth(fig.teeth, 'teeth');
      if (!Number.isInteger(fig.count) || fig.count < 1 || fig.count > fig.teeth) out.push(`count=${fig.count} must be an integer from 1 to teeth`);
      break;
    case 'ratio-bars':
      positive(fig.a, 'a');
      positive(fig.b, 'b');
      if (!fig.labelA.trim() || !fig.labelB.trim()) out.push('labels must be non-empty');
      break;
    case 'split-bar':
      positive(fig.total, 'total');
      if (!Number.isInteger(fig.parts) || fig.parts < 1) out.push(`parts=${fig.parts} must be a positive integer`);
      if (!Number.isInteger(fig.take) || fig.take < 1 || fig.take > fig.parts) out.push(`take=${fig.take} must be an integer from 1 to parts`);
      break;
    case 'gear-lab':
      teeth(fig.driverTeeth, 'driverTeeth');
      teeth(fig.drivenTeeth, 'drivenTeeth');
      teeth(fig.minTeeth, 'minTeeth');
      teeth(fig.maxTeeth, 'maxTeeth');
      positive(fig.driverRpm, 'driverRpm');
      if (!(fig.minTeeth < fig.maxTeeth)) out.push('minTeeth must be less than maxTeeth');
      for (const [k, v] of [['driverTeeth', fig.driverTeeth], ['drivenTeeth', fig.drivenTeeth]] as const) {
        if (v < fig.minTeeth || v > fig.maxTeeth) out.push(`${k}=${v} must sit inside minTeeth..maxTeeth`);
      }
      break;
  }
  return out;
}

const lessonFor = (id: SkillId) => {
  const l = WEEK1_LESSONS.find((x) => x.skillId === id);
  if (!l) throw new Error(`no lesson for ${id}`);
  return l;
};

/* ── Skills ───────────────────────────────────────────────────────────────── */

describe('Week 1 skills', () => {
  it('match WEEK1_SKILLS order and SPEC §4 plates, titles, prereqs and templates', () => {
    expect(allTagsListed).toBe(true);
    expect(WEEK1_SKILL_DEFS.map((s) => s.id)).toEqual([...WEEK1_SKILLS]);
    for (const s of WEEK1_SKILL_DEFS) {
      const spec = SPEC[s.id];
      expect(s.plate, s.id).toBe(spec.plate);
      expect(s.title, s.id).toBe(spec.title);
      expect(s.prereqs, s.id).toEqual(spec.prereqs);
      expect(s.templateIds, s.id).toEqual(spec.templates);
      expect(s.week, s.id).toBe(1);
      expect(s.lessonId, s.id).toBe(`lesson.${s.id}`);
    }
  });

  it('have plain one-line summaries, an engineer use and a 25–35 minute estimate', () => {
    for (const s of WEEK1_SKILL_DEFS) {
      for (const text of [s.summary, s.engineerUse]) {
        expect(text.trim().length, s.id).toBeGreaterThan(20);
        expect(text, s.id).not.toMatch(/[\n$\\*]/);
        expect(text, s.id).toMatch(/\.$/);
      }
      expect(s.estMinutes, s.id).toBeGreaterThanOrEqual(25);
      expect(s.estMinutes, s.id).toBeLessThanOrEqual(35);
    }
  });

  it('only list prereqs that come earlier in the order', () => {
    WEEK1_SKILL_DEFS.forEach((s, i) => {
      for (const p of s.prereqs) expect(WEEK1_SKILLS.indexOf(p), `${s.id} → ${p}`).toBeLessThan(i);
    });
  });
});

/* ── Lessons ──────────────────────────────────────────────────────────────── */

describe('Week 1 lessons', () => {
  it('one per skill, in skill order, matching the skill’s id, plate and title', () => {
    expect(WEEK1_LESSONS.map((l) => l.skillId)).toEqual([...WEEK1_SKILLS]);
    expect(new Set(WEEK1_LESSONS.map((l) => l.id)).size).toBe(WEEK1_LESSONS.length);
    for (const s of WEEK1_SKILL_DEFS) {
      const l = lessonFor(s.id);
      expect(l.id).toBe(s.lessonId);
      expect(l.plate).toBe(s.plate);
      expect(l.title).toBe(s.title);
    }
  });

  it('have the agreed shape: one-sentence goal, picture first, 2–5 why blocks with a figure, 3–5 worked steps', () => {
    for (const l of WEEK1_LESSONS) {
      expect(l.goal, l.id).toMatch(/^[A-Z].*\.$/);
      expect(l.goal.slice(0, -1), `${l.id} goal is one sentence`).not.toMatch(/[.?]\s/);
      expect(l.picture.caption, l.id).toMatch(/^Fig\. 1 · /);
      expect(l.why.length, l.id).toBeGreaterThanOrEqual(2);
      expect(l.why.length, l.id).toBeLessThanOrEqual(5);
      expect(l.why.some((b) => b.kind === 'figure'), `${l.id} why has a figure`).toBe(true);
      for (const b of l.why) if (b.kind === 'figure') expect(b.caption, l.id).toMatch(/^Fig\. \d+ · /);
      expect(l.worked.steps.length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.worked.steps.length, l.id).toBeLessThanOrEqual(5);
      for (const step of l.worked.steps) {
        expect(step.text.trim(), l.id).not.toBe('');
        expect(step.why.trim().length, `${l.id}: every step has a real why`).toBeGreaterThan(30);
      }
      expect(l.worked.check?.trim().length ?? 0, `${l.id} has a sense check`).toBeGreaterThan(30);
      expect(l.engineersCorner.title.trim(), l.id).not.toBe('');
    }
  });

  it('point the try-it at seed 0 of the right template', () => {
    for (const l of WEEK1_LESSONS) {
      expect(l.tryIt.templateId, l.id).toBe(SPEC[l.skillId].tryIt);
      expect(l.tryIt.seed, l.id).toBe(0);
      expect(SPEC[l.skillId].templates, l.id).toContain(l.tryIt.templateId);
    }
  });

  it('use the SPEC §4 worked examples', () => {
    for (const l of WEEK1_LESSONS) {
      const worked = [l.worked.prompt, ...l.worked.steps.flatMap((s) => [s.text, s.math ?? '', s.why]), l.worked.check ?? ''].join(' \n ');
      for (const frag of WORKED_MUST_MENTION[l.skillId]) expect(worked, `${l.id} worked example mentions ${frag}`).toContain(frag);
    }
  });

  it('never restate the try-it problem', () => {
    for (const { lesson, c } of lessonCollections) {
      const forbidden = TRY_IT_FRAGMENTS[lesson.skillId];
      for (const f of c.all()) {
        for (const frag of forbidden) expect(f.text.includes(frag), `${f.where} restates try-it fragment "${frag}"`).toBe(false);
      }
      for (const { where, fig } of c.figures) {
        // Figures can't hold strings for the checks above, so compare the try-it numbers directly.
        if (lesson.skillId === 'w1.gear-speed' && (fig.kind === 'gear-lab' || fig.kind === 'gear-pair')) {
          expect([fig.driverTeeth, fig.drivenTeeth].includes(10) && [fig.driverTeeth, fig.drivenTeeth].includes(25), where).toBe(false);
          expect(fig.driverRpm === 200, `${where} uses the try-it motor speed`).toBe(false);
        }
        if (lesson.skillId === 'w1.ratio' && fig.kind === 'gear-pair') expect(fig.driverTeeth === 10 && fig.drivenTeeth === 25, where).toBe(false);
        if (lesson.skillId === 'w1.fraction-of-turn' && fig.kind === 'fraction-turn') expect(fig.teeth === 36 && fig.count === 9, where).toBe(false);
      }
    }
  });

  it('Pl. 05 has an interactive gear lab with a predict-first prompt right before it', () => {
    const why = lessonFor('w1.gear-speed').why;
    const i = why.findIndex((b) => b.kind === 'figure' && b.figure.kind === 'gear-lab');
    expect(i, 'gear-lab figure block').toBeGreaterThan(0);
    const before = why[i - 1];
    expect(before.kind).toBe('p');
    if (before.kind === 'p') expect(before.text).toMatch(/predict/i);
  });

  it('keep worked-example figures to given quantities (Pl. 06 draws no wheel gear)', () => {
    expect(lessonFor('w1.work-backward').worked.figure).toBeUndefined();
  });

  it('have an engineer’s corner that is a real 3-minute read (250–600 words)', () => {
    for (const l of WEEK1_LESSONS) {
      const n = blockWords(l.engineersCorner.body);
      expect(n, `${l.id} corner has ${n} words`).toBeGreaterThanOrEqual(250);
      expect(n, `${l.id} corner has ${n} words`).toBeLessThanOrEqual(600);
    }
  });

  it('cite https sources with labels', () => {
    for (const l of WEEK1_LESSONS) {
      expect(l.sources.length, l.id).toBeGreaterThan(0);
      expect(new Set(l.sources.map((s) => s.url)).size, `${l.id} sources are distinct`).toBe(l.sources.length);
      for (const s of l.sources) {
        expect(s.url, l.id).toMatch(/^https:\/\/[^\s]+$/);
        expect(s.label.trim(), l.id).not.toBe('');
      }
    }
  });

  it('use at most one exclamation mark per lesson', () => {
    for (const { lesson, c } of lessonCollections) {
      const n = c.all().reduce((k, f) => k + (f.text.match(/!/g) ?? []).length, 0);
      expect(n, lesson.id).toBeLessThanOrEqual(1);
    }
  });
});

/* ── Mistakes ─────────────────────────────────────────────────────────────── */

describe('mistake patterns', () => {
  it('cover every tag exactly once', () => {
    expect(MISTAKES.map((mi) => mi.tag)).toEqual([...ALL_TAGS]);
  });

  it('have sentence-case names, a plain one-liner and a 2–4 block fix', () => {
    for (const mi of MISTAKES) {
      expect(mi.name, mi.tag).toBe(mi.name.charAt(0).toUpperCase() + mi.name.slice(1).toLowerCase());
      expect(mi.oneLiner, mi.tag).not.toMatch(/[\n$\\*]/);
      expect(mi.oneLiner, mi.tag).toMatch(/^[A-Z].*\.$/);
      expect(mi.fix.length, mi.tag).toBeGreaterThanOrEqual(2);
      expect(mi.fix.length, mi.tag).toBeLessThanOrEqual(4);
      expect((JSON.stringify(mi).match(/!/g) ?? []).length, mi.tag).toBeLessThanOrEqual(1);
    }
    expect(MISTAKES.find((mi) => mi.tag === 'unknown')?.name).toBe('Something else');
  });

  it('never use a try-it problem as the example', () => {
    const forbidden = ['10T', '25T', '200', '500', '9/36', '18/24', String.raw`\frac{18}{24}`, String.raw`\frac{2}{5}`, '48'];
    for (const f of mistakeCollection.all()) {
      for (const frag of forbidden) expect(f.text.includes(frag), `${f.where} uses "${frag}"`).toBe(false);
    }
  });
});

/* ── Rendering and copy lint (everything) ─────────────────────────────────── */

describe('every TML string and every piece of math renders', () => {
  it('has balanced $ and ** and no stray TeX outside math', () => {
    for (const f of ALL_TML) {
      expect(dollars(f.text) % 2, `${f.where}: unbalanced $ in "${f.text}"`).toBe(0);
      for (const piece of prose(f.text)) {
        expect((piece.match(/\*\*/g) ?? []).length % 2, `${f.where}: unbalanced ** (bold can't cross math) in "${piece}"`).toBe(0);
        expect(piece.replace(/\\\$/g, ''), `${f.where}: TeX outside $…$ in "${piece}"`).not.toMatch(/\\/);
      }
    }
  });

  it('inline math renders with temml (throwOnError) and stays short and tidy', () => {
    for (const f of ALL_TML) {
      for (const tex of inlineMath(f.text)) {
        expect(renders(tex, false), `${f.where}: $${tex}$`).toBeNull();
        expect(tex.length, `${f.where}: keep inline math short: $${tex}$`).toBeLessThanOrEqual(70);
      }
    }
  });

  it('display math renders with temml (throwOnError)', () => {
    for (const f of ALL_TEX) {
      expect(f.text, `${f.where}: display math takes no dollars`).not.toMatch(/(?<!\\)\$/);
      expect(renders(f.text, true), `${f.where}: ${f.text}`).toBeNull();
    }
  });

  it('math fits a 390 px phone without overflowing', () => {
    // The width estimate flags the formula that overflowed in the phone preview.
    expect(texWidth(String.raw`\text{wheel speed} = \text{motor speed} \times \frac{\text{driver teeth}}{\text{driven teeth}}`)).toBeGreaterThan(PHONE_MATH_CELLS);
    const all = [...ALL_TEX, ...ALL_TML.flatMap((f) => inlineMath(f.text).map((text) => ({ where: f.where, text })))];
    for (const f of all) expect(texWidth(f.text), `${f.where}: too wide for a phone: ${f.text}`).toBeLessThanOrEqual(PHONE_MATH_CELLS);
  });

  it('keeps words in math inside \\text{} and writes thousands as 1{,}200', () => {
    const allMath = [...ALL_TEX.map((f) => ({ where: f.where, tex: f.text })), ...ALL_TML.flatMap((f) => inlineMath(f.text).map((tex) => ({ where: f.where, tex })))];
    for (const { where, tex } of allMath) {
      const bare = tex.replace(/\\text\{[^{}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '');
      expect(bare, `${where}: letters outside \\text{} in ${tex}`).not.toMatch(/[A-Za-z]/);
      expect(tex, `${where}: write thousands as 1{,}200 in ${tex}`).not.toMatch(/\d{4,}/);
    }
  });

  it('writes thousands with a comma in prose', () => {
    for (const f of ALL_TML) for (const piece of prose(f.text)) expect(piece, f.where).not.toMatch(/(?<![\d.])\d{4,}(?![\d])/);
  });
});

describe('copy rules', () => {
  it('no emoji, no "undefined", no "NaN", no control characters', () => {
    for (const f of ALL_STRINGS) {
      expect(f.text, f.where).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(f.text, f.where).not.toMatch(/undefined|NaN/);
      // eslint-disable-next-line no-control-regex
      expect(f.text, `${f.where}: control character (a "\\f" or "\\t" escape?)`).not.toMatch(/[\u0000-\u001f]/);
    }
  });

  it('consistent typography: curly double quotes, straight apostrophes, single spaces', () => {
    for (const f of ALL_STRINGS) {
      expect(f.text, `${f.where}: use “ ” for quotes`).not.toMatch(/"/);
      expect(f.text, `${f.where}: use a straight apostrophe`).not.toMatch(/[’‘]/);
      expect(f.text, `${f.where}: double space`).not.toMatch(/ {2}/);
      expect(f.text, `${f.where}: leading or trailing space`).toBe(f.text.trim());
    }
  });

  it('figure specs are valid', () => {
    expect(ALL_FIGURES.length).toBeGreaterThan(0);
    for (const { where, fig } of ALL_FIGURES) expect(figureProblems(fig), where).toEqual([]);
  });
});

/* ── Registry ─────────────────────────────────────────────────────────────── */

describe('content registry', () => {
  it('starts with the Week 1 arrays, in order', () => {
    expect(content.skills.slice(0, WEEK1_SKILL_DEFS.length)).toEqual(WEEK1_SKILL_DEFS);
    expect(content.lessons.slice(0, WEEK1_LESSONS.length)).toEqual(WEEK1_LESSONS);
    expect(content.templates.slice(0, WEEK1_TEMPLATES.length)).toEqual(WEEK1_TEMPLATES);
    expect(content.mistakes.slice(0, MISTAKES.length)).toEqual(MISTAKES);
    expect(content.weeks.map((w) => w.week)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('looks up skills, lessons and mistakes by id', () => {
    for (const s of WEEK1_SKILL_DEFS) {
      expect(content.skill(s.id)).toBe(s);
      expect(content.lesson(s.lessonId).skillId).toBe(s.id);
      expect(content.lessonForSkill(s.id).id).toBe(s.lessonId);
    }
    for (const tag of ALL_TAGS) expect(content.mistake(tag).tag).toBe(tag);
  });

  it('throws a descriptive error for a missing id', () => {
    expect(() => content.skill('w9.nope' as SkillId)).toThrow(/skill "w9\.nope"/);
    expect(() => content.lesson('lesson.nope')).toThrow(/lesson "lesson\.nope"/);
    expect(() => content.lessonForSkill('w9.nope' as SkillId)).toThrow(/skill "w9\.nope"/);
    expect(() => content.template('w9.nope')).toThrow(/template "w9\.nope"/);
    expect(content.mistake('nope' as MistakeTag).name).toBe('Nope');
  });
});

/* ── Templates (written in parallel by the generators workstream) ─────────── */

describe('templates referenced by Week 1 content', () => {
  const noTemplates = WEEK1_TEMPLATES.length === 0;

  it.skipIf(noTemplates)('every templateId (skills and try-its) exists, for the right skill', () => {
    for (const s of WEEK1_SKILL_DEFS) {
      for (const id of s.templateIds) {
        const t = WEEK1_TEMPLATES.find((x) => x.id === id);
        expect(t, `template ${id}`).toBeDefined();
        expect(t?.skillId, id).toBe(s.id);
        expect(content.template(id)).toBe(t);
      }
    }
    for (const l of WEEK1_LESSONS) {
      const t = WEEK1_TEMPLATES.find((x) => x.id === l.tryIt.templateId);
      expect(t, `try-it template ${l.tryIt.templateId}`).toBeDefined();
      expect(t?.skillId, l.id).toBe(l.skillId);
    }
  });

  it.skipIf(noTemplates)('each skill’s templates cover at least two contexts', () => {
    for (const s of WEEK1_SKILL_DEFS) {
      const contexts = new Set(WEEK1_TEMPLATES.filter((t) => s.templateIds.includes(t.id)).flatMap((t) => t.contexts));
      expect(contexts.size, s.id).toBeGreaterThanOrEqual(2);
    }
  });
});
