/* Data the shell screens derive from the store, the content registry and the
 * engine. Every call is guarded: other modules are built in parallel, so an
 * engine stub that throws or content that is still empty must never take a
 * screen down. */
import type { AppContext, Greeting, LocalDate, Readouts, SkillDef, SkillId, SkillState, Store, TodayPlan } from '../../types';
import { buildTodayPlan, type PlanInput } from '../../engine/scheduler';
import { computeReadouts } from '../../engine/stats';
import { buildBriefing } from '../../engine/briefing';
import { pickGreeting, timeOfDay } from '../../engine/greetings';
import { addDays, dayOfWeek, daysBetween, parseLocalDate, toLocalDate, weekStart } from '../../engine/dates';
import type { BriefingText } from './shell';

export function safe<T>(fn: () => T, fallback: T): T {
  try {
    const v = fn();
    return v === undefined || v === null ? fallback : v;
  } catch (err) {
    if (typeof console !== 'undefined') console.warn('[torque] fell back after an error:', err);
    return fallback;
  }
}

/** True when the content registry has Build 01's skills. */
export function contentReady(ctx: AppContext): boolean {
  return safe(() => Array.isArray(ctx.content.skills) && ctx.content.skills.length > 0, false);
}

export function skillDef(ctx: AppContext, id: SkillId): SkillDef | undefined {
  return safe(() => ctx.content.skills.find((s) => s.id === id), undefined);
}

export function skillTitle(ctx: AppContext, id: SkillId): string {
  return skillDef(ctx, id)?.title ?? humanize(id.replace(/^w\d+\./, ''));
}

/** A state for every Build 01 skill (defaults from the store when none is saved). */
export function skillStates(ctx: AppContext): SkillState[] {
  return safe(() => ctx.content.skills.map((s) => ctx.store.getSkill(s.id)), []);
}

export function planInput(ctx: AppContext, mode: 'normal' | 'short' = 'normal'): PlanInput {
  const store = ctx.store;
  return {
    now: ctx.now(),
    skills: safe(() => ctx.content.skills, []),
    states: skillStates(ctx),
    mistakes: safe(() => store.getMistakes(), []),
    meta: store.getMeta(),
    recent: safe(() => store.recentDays(14), []),
    templates: safe(() => ctx.content.templates, []),
    weeks: safe(() => ctx.content.weeks, []),
    mode,
  };
}

const EMPTY_PLAN: TodayPlan = { kind: 'normal', items: [], totalMinutes: 0, why: '', reviewsDue: 0 };

export function todayPlan(ctx: AppContext, mode: 'normal' | 'short' = 'normal'): TodayPlan {
  if (!contentReady(ctx)) return EMPTY_PLAN;
  const plan = safe(() => buildTodayPlan(planInput(ctx, mode)), EMPTY_PLAN);
  return { ...EMPTY_PLAN, ...plan, items: Array.isArray(plan.items) ? plan.items : [] };
}

/** Late night (23:00–04:59): only the short day is offered. */
export function isLateNight(d: Date): boolean {
  const h = d.getHours();
  return h >= 23 || h < 5;
}

/** The plan home shows: late night always shows the short day (Start runs it). */
export function homePlan(ctx: AppContext): { plan: TodayPlan; lateNight: boolean } {
  const plan = todayPlan(ctx, 'normal');
  const lateNight = plan.kind === 'late-night' || isLateNight(ctx.now());
  if (lateNight && plan.kind !== 'late-night' && plan.kind !== 'all-caught-up') {
    const short = todayPlan(ctx, 'short');
    if (short.items.length) return { plan: short, lateNight };
  }
  return { plan, lateNight };
}

export function readouts(ctx: AppContext, plan: TodayPlan): Readouts {
  const states = skillStates(ctx);
  const meta = ctx.store.getMeta();
  const fallback: Readouts = {
    soloRate: null,
    sessionsThisWeek: 0,
    skillsSolid: states.filter((s) => s.status === 'solid').length + (meta.knownSkills?.length ?? 0),
    reviewsDue: plan.reviewsDue ?? 0,
  };
  return safe(
    () => computeReadouts({ today: ctx.today(), states, meta, recent: safe(() => ctx.store.recentDays(14), []), reviewsDue: plan.reviewsDue ?? 0 }),
    fallback,
  );
}

export function briefing(ctx: AppContext, plan: TodayPlan, r: Readouts): BriefingText {
  if (!contentReady(ctx)) return { lines: ['Lessons are loading. Your plan will appear in a moment.'], spoken: '' };
  const fallbackLine = plan.why ? `${plan.why} About ${plan.totalMinutes} minutes. Ready when you are.` : 'Ready when you are.';
  const b = safe(
    () => buildBriefing({ name: ctx.name, plan, readouts: r, skillTitle: (id) => skillTitle(ctx, id), now: ctx.now() }),
    { lines: [fallbackLine], spoken: fallbackLine },
  );
  const lines = (Array.isArray(b.lines) ? b.lines : []).map((l) => String(l).trim()).filter(Boolean);
  return { lines: lines.length ? lines : [fallbackLine], spoken: String(b.spoken ?? '').slice(0, 2000) };
}

/** Caption lines without the sentences the plan's "why today" line already shows. */
export function captionLines(lines: string[], why: string): string[] {
  const sentences = (why.match(/[^.!?]+[.!?]+/g) ?? [why]).map((x) => x.trim()).filter((x) => x.length >= 16);
  if (!sentences.length) return lines;
  const strip = (line: string) => sentences.reduce((acc, sentence) => acc.split(sentence).join(' '), line).replace(/\s+/g, ' ').trim();
  const out = lines
    .map((line) => {
      const plain = strip(line);
      if (plain !== line.trim()) return plain;
      // The spoken line often adds the name ("It's late, Robiel, so…"): compare without it too.
      const unnamed = line.replace(/,\s*Robiel(?=[,.!?])/g, '');
      const stripped = strip(unnamed);
      return stripped !== unnamed.trim() ? stripped : line;
    })
    .filter((line) => line.length > 0);
  return out.length ? out : lines;
}

export function greeting(ctx: AppContext): Greeting {
  const now = ctx.now();
  const meta = ctx.store.getMeta();
  const today = ctx.today();
  const states = skillStates(ctx);
  const plan = todayPlan(ctx);
  const r = readouts(ctx, plan);
  const monday = weekStart(today);
  const skillsSolidThisWeek = states.filter((s) => s.status === 'solid' && !!s.solidOn && s.solidOn >= monday).length;
  const inProgressTitle = meta.inProgress ? skillTitle(ctx, meta.inProgress.skillId) : undefined;
  const since: LocalDate = meta.prevVisit ?? addDays(today, -1);
  const newSolidTitle = meta.lastSolid && meta.lastSolid.on >= since ? skillTitle(ctx, meta.lastSolid.skillId) : undefined;
  const tod = timeOfDay(now);
  const fallback: Greeting = {
    id: `${tod}-fallback`,
    text:
      tod === 'morning'
        ? `Good morning, ${ctx.name}.`
        : tod === 'afternoon'
          ? `Good afternoon, ${ctx.name}.`
          : tod === 'evening'
            ? `Good evening, ${ctx.name}.`
            : `Still up, ${ctx.name}?`,
  };
  const g = safe(
    () =>
      pickGreeting({
        now,
        name: ctx.name,
        meta,
        sessionsThisWeek: r.sessionsThisWeek,
        skillsSolidThisWeek,
        inProgressTitle,
        newSolidTitle,
      }),
    fallback,
  );
  return g.text ? g : fallback;
}

/** Skills that are open to study (anything but locked), in teaching order. */
export function unlockedSkills(ctx: AppContext): SkillDef[] {
  return safe(() => ctx.content.skills.filter((s) => ctx.store.getSkill(s.id).status !== 'locked'), []);
}

/** The first prerequisite that still holds a skill back. */
export function blockingPrereq(ctx: AppContext, skill: SkillDef): SkillDef | undefined {
  for (const id of skill.prereqs) {
    const st = safe(() => ctx.store.getSkill(id), undefined);
    if (!st || (st.status !== 'confirming' && st.status !== 'solid')) return skillDef(ctx, id);
  }
  return undefined;
}

/** "today", "yesterday", "Tue" (within the week), or "Dec 3". */
export function relativeDay(date: LocalDate, today: LocalDate): string {
  const d = safe(() => daysBetween(date, today), NaN);
  if (!Number.isFinite(d)) return date;
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayOfWeek(date)];
  return parseLocalDate(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "once", "twice", "3 times". */
export function timesLabel(n: number): string {
  if (n <= 1) return 'once';
  if (n === 2) return 'twice';
  return `${n} times`;
}

export type SyncState = ReturnType<Store['syncState']>;

export function syncInfo(state: SyncState): { label: string; title: string; head: string; line: string } {
  switch (state) {
    case 'synced':
      return { label: 'SYNCED', title: 'Saved and synced across your devices', head: 'Synced', line: 'Your progress is the same on your laptop and phone.' };
    case 'syncing':
      return { label: 'SYNCING', title: 'Syncing with your other devices', head: 'Syncing', line: 'Bringing your other devices up to date.' };
    case 'offline':
      return {
        label: 'OFFLINE',
        title: "Offline. Saved on this device; it syncs when you're back online",
        head: 'Offline',
        line: "Everything is saved on this device and will sync when you're back online.",
      };
    default:
      return {
        label: 'LOCAL',
        title: 'Saved in this browser only',
        head: 'Saved in this browser',
        line: 'Progress stays in this browser on this device. To carry it to another device, download it below and load it there.',
      };
  }
}

export function syncState(ctx: AppContext): SyncState {
  return safe(() => ctx.store.syncState(), 'local');
}

/** Two-digit minutes for plan rows: 5 → "05". */
export function twoDigits(n: number): string {
  const v = Math.max(0, Math.round(n));
  return v < 10 ? `0${v}` : String(v);
}

export function humanize(id: string): string {
  const s = id.replace(/[-_.]+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : id;
}

/** Local date of `d` (kept here so views never touch Date.toISOString for days). */
export function localDate(d: Date): LocalDate {
  return toLocalDate(d);
}

/** The build Robiel is working in now: the week of today's new skill, else the
 *  latest build with an unlocked skill. "Build 02 · Fraction operations". */
export function currentBuild(ctx: AppContext, plan?: TodayPlan): { week: number; label: string } {
  const week = safe(() => {
    const focus = plan?.items.find((i) => (i.kind === 'lesson' || i.kind === 'practice') && i.skillId);
    const fromPlan = focus?.skillId ? skillDef(ctx, focus.skillId)?.week : undefined;
    if (fromPlan) return fromPlan;
    let latest = 1;
    for (const s of ctx.content.skills) {
      if (s.week > latest && ctx.store.getSkill(s.id).status !== 'locked') latest = s.week;
    }
    return latest;
  }, 1);
  const def = safe(() => ctx.content.week(week), undefined);
  const code = def?.code ?? `Build ${twoDigits(week)}`;
  return { week, label: def ? `${code} · ${def.title}` : code };
}
