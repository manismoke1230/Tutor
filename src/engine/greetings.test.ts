import { describe, expect, it } from 'vitest';
import type { Greeting, LocalDate, Meta } from '../types';
import { pickGreeting, registerVisit, timeOfDay, type GreetingContext } from './greetings';
import { addDays, dayOfWeek, toLocalDate } from './dates';
import { localTime, mkMeta, TODAY } from './engine-fixtures';

const NAME = 'Robiel';

/** A plain visit: first of the day, last here yesterday, no greeting history unless given. */
function greet(now: Date, over: Partial<GreetingContext> = {}, meta: Partial<Meta> = {}): Greeting {
  const today = toLocalDate(now);
  return pickGreeting({
    now, name: NAME, sessionsThisWeek: 0, skillsSolidThisWeek: 0,
    meta: mkMeta({ lastVisit: today, prevVisit: addDays(today, -1), visitsToday: 1, lastGreetingId: undefined, lastGreetingDate: undefined, ...meta }),
    ...over,
  });
}

/** Consecutive LocalDates starting at `from`. */
const days = (from: LocalDate, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

const POOL_TEXT: Record<string, string> = {
  'morning-1': 'Good morning, Robiel.', 'morning-2': 'Morning, Robiel.', 'morning-3': 'Early start, Robiel.',
  'afternoon-1': 'Good afternoon, Robiel.', 'afternoon-2': 'Hey, Robiel.', 'afternoon-3': 'Back from school, Robiel?',
  'evening-1': 'Good evening, Robiel.', 'evening-2': 'Evening, Robiel.', 'evening-3': 'Winding down, Robiel?',
  'late-1': 'Still up, Robiel?', 'late-2': 'Late one, Robiel.',
};
const WEEKDAY_TEXT: Record<string, [number, string]> = {
  monday: [1, 'Happy Monday, Robiel.'], friday: [5, 'Happy Friday, Robiel.'],
  saturday: [6, 'Weekend mode, Robiel.'], sunday: [0, 'Sunday reset, Robiel.'],
};

describe('registerVisit', () => {
  it('starts the first ever visit', () => {
    const patch = registerVisit(mkMeta({ lastVisit: undefined, prevVisit: undefined, visitsToday: 0 }), localTime(TODAY, 9));
    expect(patch).toEqual({ lastVisit: TODAY, visitsToday: 1 });
    expect(patch.prevVisit).toBeUndefined();
  });

  it('only counts another visit on the same day', () => {
    expect(registerVisit(mkMeta({ lastVisit: TODAY, prevVisit: '2026-12-01', visitsToday: 2 }), localTime(TODAY, 15))).toStrictEqual({ visitsToday: 3 });
  });

  it('moves the last visit into prevVisit on a new day', () => {
    expect(registerVisit(mkMeta({ lastVisit: '2026-12-07', prevVisit: '2026-12-01', visitsToday: 4 }), localTime(TODAY, 8)))
      .toEqual({ prevVisit: '2026-12-07', lastVisit: TODAY, visitsToday: 1 });
  });

  it('uses the local calendar day, even late in the evening', () => {
    expect(registerVisit(mkMeta({ lastVisit: '2026-12-09' }), localTime(TODAY, 23, 59)).lastVisit).toBe(TODAY);
    expect(registerVisit(mkMeta({ lastVisit: '2026-12-09' }), localTime(TODAY, 0, 1)).lastVisit).toBe(TODAY);
  });
});

describe('pickGreeting · priority', () => {
  it('walks down the ladder as each reason goes away', () => {
    const now = localTime(TODAY, 23, 30);
    const all: Partial<GreetingContext> = {
      specialDates: [{ date: TODAY, text: 'Big test today, {name}. You are ready.' }, { date: '2026-12-11', text: 'Not today.' }],
      newSolidTitle: 'Simplifying fractions', inProgressTitle: 'Gear ratios as ratios', sessionsThisWeek: 5,
    };
    const away = { visitsToday: 1, prevVisit: '2026-12-01' };

    expect(greet(now, all, away)).toEqual({ id: `special-${TODAY}`, text: 'Big test today, Robiel. You are ready.' });
    const noSpecial = { ...all, specialDates: [] };
    expect(greet(now, noSpecial, away)).toEqual({ id: 'welcome-back', text: 'Welcome back, Robiel.', sub: 'Last here Tue, Dec 1.' });
    expect(greet(now, noSpecial)).toEqual({ id: 'new-solid', text: 'New skill unlocked, Robiel.', sub: 'Simplifying fractions is solid.' });
    const noSolid = { ...noSpecial, newSolidTitle: undefined };
    expect(greet(now, noSolid)).toEqual({ id: 'in-progress', text: "Let's finish what we started, Robiel.", sub: 'Gear ratios as ratios' });
    const noProgress = { ...noSolid, inProgressTitle: undefined };
    expect(greet(now, noProgress, { visitsToday: 2 })).toEqual({ id: 'back-again', text: 'Back again, Robiel?' });
    expect(greet(now, noProgress)).toEqual({ id: 'five-for-five', text: 'Five for five this week, Robiel.' });
    expect(['late-1', 'late-2']).toContain(greet(now, { ...noProgress, sessionsThisWeek: 4 }).id);
  });

  it('welcomes back only on the first visit of a day after three or more days away', () => {
    const now = localTime(TODAY, 10);
    expect(greet(now, {}, { prevVisit: '2026-12-07' }).id).toBe('welcome-back'); // three days
    expect(greet(now, {}, { prevVisit: '2026-12-08' }).id).not.toBe('welcome-back'); // two days
    expect(greet(now, {}, { prevVisit: '2026-12-01', visitsToday: 2 }).id).toBe('back-again');
    expect(greet(now, {}, { prevVisit: undefined }).id).not.toBe('welcome-back');
  });

  it('greets the new year on Jan 1, unless a special day of its own is set', () => {
    const jan1 = localTime('2027-01-01', 10);
    expect(greet(jan1)).toEqual({ id: 'new-year', text: 'Happy New Year, Robiel.' });
    expect(greet(jan1, { specialDates: [{ date: '2027-01-01', text: 'First test of the year.' }] }).id).toBe('special-2027-01-01');
  });

  it('ignores the no-repeat rule on special days', () => {
    expect(greet(localTime('2027-01-01', 10), {}, { lastGreetingId: 'new-year', lastGreetingDate: '2026-12-31' }).id).toBe('new-year');
  });
});

describe('pickGreeting · late night', () => {
  it.each<[number, number, boolean]>([[22, 59, false], [23, 0, true], [2, 0, true], [4, 59, true], [5, 0, false]])(
    'at %i:%i a late line is %s', (hh, mm, late) => {
      const id = greet(localTime(TODAY, hh, mm)).id;
      expect(id.startsWith('late-')).toBe(late);
    },
  );
});

describe('pickGreeting · weekday lines', () => {
  const year = days('2026-12-07', 7 * 52); // 52 weeks from a Monday

  it('gives way to the late lines at night', () => {
    for (const d of year.filter((x) => !x.endsWith('-01-01'))) { // New Year's Day outranks everything
      expect(greet(localTime(d, 23, 30)).id).toMatch(/^late-/);
      expect(greet(localTime(d, 1, 0)).id).toMatch(/^late-/);
    }
  });

  it('shows up on Mondays, Fridays and weekends about one day in three, and never midweek', () => {
    const hits: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    for (const d of year) {
      const g = greet(localTime(d, 10));
      const line = WEEKDAY_TEXT[g.id];
      if (!line) continue;
      expect(dayOfWeek(d)).toBe(line[0]);
      expect(g.text).toBe(line[1]);
      hits[dayOfWeek(d)] += 1;
    }
    expect([hits[2], hits[3], hits[4]]).toEqual([0, 0, 0]);
    for (const dow of [0, 1, 5, 6]) {
      expect(hits[dow]).toBeGreaterThanOrEqual(9); // 52 days each; a third is about 17
      expect(hits[dow]).toBeLessThanOrEqual(27);
    }
  });
});

describe('pickGreeting · time-of-day pools', () => {
  const span = days('2026-12-07', 120);
  const idsAt = (hh: number, mm: number, onlyDates: (d: LocalDate) => boolean = () => true) =>
    new Set(span.filter(onlyDates).map((d) => greet(localTime(d, hh, mm)).id));
  const midweek = (d: LocalDate) => [2, 3, 4].includes(dayOfWeek(d));
  const pool = (ids: Set<string>) => [...ids].filter((id) => id in POOL_TEXT);

  it.each<[number, number, string]>([
    [5, 0, 'morning'], [6, 59, 'morning'], [7, 0, 'morning'], [11, 59, 'morning'],
    [12, 0, 'afternoon'], [16, 59, 'afternoon'], [17, 0, 'evening'], [22, 59, 'evening'],
  ])('at %i:%i greets from the %s pool', (hh, mm, part) => {
    const ids = idsAt(hh, mm, midweek);
    expect([...ids].every((id) => id.startsWith(`${part}-`))).toBe(true);
    expect(timeOfDay(localTime(TODAY, hh, mm))).toBe(part);
  });

  it('says "Early start" only before seven', () => {
    expect(pool(idsAt(5, 30))).toContain('morning-3');
    expect(pool(idsAt(6, 59))).toContain('morning-3');
    expect(pool(idsAt(7, 0))).not.toContain('morning-3');
    expect(pool(idsAt(9, 0))).not.toContain('morning-3');
  });

  it('says "Back from school" only on weekdays from 14:30 to 17:00', () => {
    const weekday = (d: LocalDate) => dayOfWeek(d) >= 1 && dayOfWeek(d) <= 5;
    const weekend = (d: LocalDate) => !weekday(d);
    expect(pool(idsAt(14, 30, weekday))).toContain('afternoon-3');
    expect(pool(idsAt(16, 59, weekday))).toContain('afternoon-3');
    expect(pool(idsAt(14, 29, weekday))).not.toContain('afternoon-3');
    expect(pool(idsAt(15, 30, weekend))).not.toContain('afternoon-3');
    expect(pool(idsAt(17, 0, weekday))).not.toContain('afternoon-3');
  });

  it('says "Winding down" only from nine in the evening', () => {
    expect(pool(idsAt(21, 0))).toContain('evening-3');
    expect(pool(idsAt(22, 30))).toContain('evening-3');
    expect(pool(idsAt(20, 59))).not.toContain('evening-3');
  });

  it('uses the exact wording for every line, with the learner’s name', () => {
    const seen = new Map<string, string>();
    for (const d of span) {
      for (const [hh, mm] of [[5, 30], [9, 0], [15, 0], [21, 30], [23, 30]]) {
        const g = greet(localTime(d, hh, mm));
        if (g.id in POOL_TEXT) seen.set(g.id, g.text);
      }
    }
    expect(Object.fromEntries([...seen].sort())).toEqual(Object.fromEntries(Object.entries(POOL_TEXT).sort()));
    expect(pickGreeting({ now: localTime(TODAY, 21, 30), name: 'Robi', meta: mkMeta(), sessionsThisWeek: 0, skillsSolidThisWeek: 0 }).text).toMatch(/, Robi[.?]$/);
  });

  it('adds the skills solid this week under everyday lines, and only there', () => {
    const at = localTime(TODAY, 9);
    expect(greet(at, { skillsSolidThisWeek: 2 }).sub).toBe('2 skills solid this week');
    expect(greet(at, { skillsSolidThisWeek: 1 }).sub).toBe('1 skill solid this week');
    expect(greet(at, { skillsSolidThisWeek: 0 }).sub).toBeUndefined();
    expect(greet(localTime(TODAY, 23, 30), { skillsSolidThisWeek: 3 }).sub).toBe('3 skills solid this week');
    expect(greet(at, { skillsSolidThisWeek: 3 }, { visitsToday: 2 }).sub).toBeUndefined();
  });
});

describe('pickGreeting · no repeats', () => {
  it('takes the next line in the pool when the pick matches yesterday', () => {
    const at = localTime(TODAY, 9); // morning pool: morning-1, morning-2
    const usual = greet(at).id;
    const after = greet(at, {}, { lastGreetingId: usual, lastGreetingDate: '2026-12-09' }).id;
    expect(after).not.toBe(usual);
    expect(['morning-1', 'morning-2']).toContain(after);
    // Only yesterday matters.
    expect(greet(at, {}, { lastGreetingId: usual, lastGreetingDate: '2026-12-08' }).id).toBe(usual);
  });

  it('falls through to the next reason instead of repeating a milestone line', () => {
    const at = localTime(TODAY, 9);
    const solid = { newSolidTitle: 'Simplifying fractions', inProgressTitle: 'Gear ratios as ratios' };
    expect(greet(at, solid, { lastGreetingId: 'new-solid', lastGreetingDate: '2026-12-09' }).id).toBe('in-progress');
    expect(greet(at, solid, { lastGreetingId: 'new-solid', lastGreetingDate: '2026-12-07' }).id).toBe('new-solid');
    const five = greet(at, { sessionsThisWeek: 5 }, { lastGreetingId: 'five-for-five', lastGreetingDate: '2026-12-09' });
    expect(five.id).toMatch(/^morning-/);
  });

  it.each<[number, number]>([[2, 0], [6, 30], [9, 0], [13, 0], [15, 0], [18, 0], [21, 30], [23, 30]])(
    'never shows the same line two days in a row over 60 days at %i:%i (special days aside)', (hh, mm) => {
      let meta = mkMeta({ lastGreetingId: undefined, lastGreetingDate: undefined });
      const specialDates = [{ date: '2026-12-24', text: 'Last day before the break, {name}.' }];
      let prev: Greeting | undefined;
      for (const d of days(TODAY, 60)) {
        meta = { ...meta, prevVisit: meta.lastVisit, lastVisit: d, visitsToday: 1 };
        const g = pickGreeting({ now: localTime(d, hh, mm), name: NAME, meta, sessionsThisWeek: 2, skillsSolidThisWeek: 0, specialDates });
        const special = g.id.startsWith('special-') || g.id === 'new-year';
        if (prev && !special) expect(g.id).not.toBe(prev.id);
        expect(g.text).not.toMatch(/undefined|\{|\}/);
        meta = { ...meta, lastGreetingId: g.id, lastGreetingDate: d };
        prev = g;
      }
    },
  );

  it('is deterministic', () => {
    const at = localTime('2026-12-14', 15, 45);
    expect(greet(at, { skillsSolidThisWeek: 1 })).toEqual(greet(at, { skillsSolidThisWeek: 1 }));
  });
});
