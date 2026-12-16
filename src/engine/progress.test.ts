import { describe, expect, it } from 'vitest';
import type { SkillState } from '../types';
import { COURSE_PLAN } from '../content/course';
import { aleksReadiness, aleksSet, aleksWeight, daysToAleks, practiceCalendar, soloTrend } from './progress';
import { content } from '../content';
import { mkAttempt, mkDay, mkSession, mkState, TODAY } from './engine-fixtures';

const SKILLS = content.skills.filter((s) => s.week === 1);

describe('ALEKS readiness', () => {
  it('counts the whole course, so two builds made yours is still an honest small share', () => {
    const none = aleksReadiness(SKILLS, []);
    expect(none.score).toBe(0);
    expect(none.total).toBe(SKILLS.filter((s) => aleksWeight(s) > 0).length + COURSE_PLAN.filter((c) => c.aleks > 0).length);
    const solid: SkillState[] = SKILLS.map((s) => mkState(s.id, { status: 'solid' }));
    const r = aleksReadiness(SKILLS, solid);
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(0.2);
    expect(r.made).toBe(SKILLS.filter((s) => aleksWeight(s) > 0).length);
    expect(r.byWeek[0]).toMatchObject({ week: 1, score: 1, built: true });
    expect(r.byWeek.find((w) => w.week === 5)).toMatchObject({ score: 0, built: false });
  });

  it('confirming and learning count for part, ready and locked for nothing', () => {
    const one = [SKILLS[1]];
    const at = (status: SkillState['status']) => aleksReadiness(one, [mkState(one[0].id, { status })]).byWeek[0].score;
    expect(at('locked')).toBe(0);
    expect(at('ready')).toBe(0);
    expect(at('learning')).toBeCloseTo(0.3);
    expect(at('confirming')).toBeCloseTo(0.7);
    expect(at('solid')).toBe(1);
  });

  it('counts the days to the test', () => {
    expect(daysToAleks('2026-12-16', '2027-03-01')).toBe(75);
    expect(daysToAleks('2027-03-01', '2027-03-01')).toBe(0);
  });
});

describe('solo trend and practice calendar', () => {
  const days = [
    mkDay(TODAY, [mkAttempt({ correct: true }), mkAttempt({ correct: true, hintRung: 1 }), mkAttempt({ mode: 'placement', correct: true })], [mkSession(TODAY)]),
    mkDay('2026-12-01', [mkAttempt({ correct: false })]),
  ];

  it('gives one point per week, oldest first, and never counts placement answers', () => {
    const t = soloTrend(days, TODAY, 3);
    expect(t.map((w) => w.week)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(t[2]).toMatchObject({ answered: 2, solo: 1, rate: 0.5 });
    expect(t[1]).toMatchObject({ answered: 1, solo: 0, rate: 0 });
    expect(t[0].rate).toBeNull();
  });

  it('lays out whole weeks ending this week, with future days marked', () => {
    const cal = practiceCalendar(days, TODAY, 2);
    expect(cal).toHaveLength(14);
    expect(cal[0].date).toBe('2026-11-30');
    expect(cal.find((d) => d.date === TODAY)).toMatchObject({ answered: 2, practiced: true, future: false });
    expect(cal.at(-1)).toMatchObject({ date: '2026-12-13', future: true });
  });
});

describe('ALEKS sets', () => {
  const all = content.skills;
  const learned = (ids: string[]): SkillState[] => all.map((s) => mkState(s.id, ids.includes(s.id) ? { status: 'learning', lessonDone: true } : { status: 'locked' }));

  it('draws only from learned ALEKS skills, never the same skill twice in a row, and is deterministic', () => {
    const states = learned(['w1.simplify', 'w1.ratio', 'w2.add-fractions']);
    const a = aleksSet({ skills: all, states, templates: content.templates, size: 20, seed: 9 });
    expect(a).toHaveLength(20);
    expect(new Set(a.map((r) => r.skillId))).toEqual(new Set(['w1.simplify', 'w1.ratio', 'w2.add-fractions']));
    a.forEach((r, i) => i && expect(r.skillId).not.toBe(a[i - 1].skillId));
    expect(aleksSet({ skills: all, states, templates: content.templates, size: 20, seed: 9 })).toEqual(a);
  });

  it('is empty before any lesson, and repeats a lone skill', () => {
    expect(aleksSet({ skills: all, states: learned([]), templates: content.templates, size: 10, seed: 1 })).toEqual([]);
    const one = aleksSet({ skills: all, states: learned(['w1.simplify']), templates: content.templates, size: 3, seed: 1 });
    expect(one.map((r) => r.skillId)).toEqual(['w1.simplify', 'w1.simplify', 'w1.simplify']);
  });
});
