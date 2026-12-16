/* Today's plan and the review queue (docs/SPEC.md §5). Pure and deterministic:
 * the clock comes in as `now`, and the same input always gives the same plan. */
import type {
  AttemptRecord, ContextId, DayLog, LocalDate, Meta, MistakeState, MistakeTag, PlanItem, ProblemTemplate, ReviewItem,
  SkillDef, SkillId, SkillState, SkillStatus, TodayPlan, WeekDef,
} from '../types';
import { MASTERY_CONTEXTS, MASTERY_STREAK } from '../types';
import { addDays, daysBetween, toLocalDate } from './dates';
import { countOf, joinList, lowerFirst, numberWord, relativeDay, shortPlanSummary, upperFirst, warmupLead } from './engine-text';

export interface PlanInput {
  now: Date;
  skills: SkillDef[];
  states: SkillState[];
  mistakes: MistakeState[];
  meta: Meta;
  /** Recent day logs, newest first (store.recentDays(14)). */
  recent: DayLog[];
  templates: ProblemTemplate[];
  mode?: 'normal' | 'short';
  /** The builds (content.weeks), for naming them ("Build 02"). Optional: missing weeks are named from the number. */
  weeks?: WeekDef[];
}

/* Plan sizes, in minutes and items. */
const WARMUP_MINUTES = 5;
const LESSON_MINUTES = 25;
const PRACTICE_MINUTES = 28; // a practice day has no corner, so practice takes its three minutes
const CORNER_MINUTES = 3;
const CHECK_MINUTES = 5;
const FIRST_LESSON_SHORT_MINUTES = 10;
const SHORT_PRACTICE_MINUTES = 5;
const RECHECK_MINUTES = 10;
const NORMAL_WARMUP_CAP = 3;
const SHORT_WARMUP_CAP = 5;
const SHORT_PRACTICE_IF_FEWER_THAN = 3;
const RECHECK_SKILLS = 3;
const RECHECK_CAP = 10;
const WELCOME_BACK_DAYS = 7;
const LATE_FROM_HOUR = 23;
const LATE_UNTIL_HOUR = 5;
/** Older skills mixed into a practice block: two, or three when that many are due. */
const MIX_USUAL = 2;
const MIX_MAX = 3;
/** The weekly shop test: a mixed set from every confirming/solid skill. */
const SHOP_MINUTES = 15;
const SHOP_MIN_PROBLEMS = 8;
const SHOP_MAX_PROBLEMS = 10;
const SHOP_EVERY_DAYS = 7;
/** The first shop test waits until skills from this many builds are confirming or solid. */
const SHOP_FIRST_BUILDS = 2;
const SHOP_MIN_SKILLS = 2;
/** How many recent answers decide which template is "fresh". */
const TEMPLATE_WINDOW = 4;
const FALLBACK_CONTEXT: ContextId = 'robot';

/** Hand-written reasons for the very first day, keyed by the first skill. Others are built from facts. */
const FIRST_DAY_WHY: Partial<Record<SkillId, string>> = {
  'w1.fraction-of-turn': 'Everything about gears starts with fractions. Today: how far one gear turns another.',
};

type StateMap = Map<SkillId, SkillState>;

function indexStates(states: SkillState[]): StateMap {
  return new Map(states.map((s) => [s.skillId, s]));
}

/** A skill without a stored state is open only if it has nothing to wait for. */
function statusOf(skill: SkillDef, byId: StateMap): SkillStatus {
  return byId.get(skill.id)?.status ?? (skill.prereqs.length ? 'locked' : 'ready');
}

/** Learned enough to be checked solo: lesson done, or already at confirming/solid. */
function isLearned(st: SkillState): boolean {
  return st.lessonDone || st.status === 'confirming' || st.status === 'solid';
}

function instant(a: AttemptRecord): number {
  const t = Date.parse(a.at);
  return Number.isFinite(t) ? t : -Infinity;
}

/** Newest first, by time (callers pass logs in any order); ties keep the given order. */
function newestFirst(attempts: AttemptRecord[]): AttemptRecord[] {
  return attempts
    .map((a, i) => ({ a, i, t: instant(a) }))
    .sort((x, y) => (y.t === x.t ? x.i - y.i : y.t - x.t))
    .map((x) => x.a);
}

/** "Never" sorts after every real position. */
const NEVER = Number.MAX_SAFE_INTEGER;

/* ── Focus ─────────────────────────────────────────────────────────────── */

/** The skill to work on next: the first unlocked skill that isn't solid/confirming, in teaching order. */
export function nextFocusSkill(skills: SkillDef[], states: SkillState[]): SkillId | null {
  const byId = indexStates(states);
  const open = skills.find((s) => {
    const status = statusOf(s, byId);
    return status === 'ready' || status === 'learning';
  });
  return open?.id ?? null;
}

/* ── Choosing problems ─────────────────────────────────────────────────── */

/** Fewest uses in the last few answers, then not the one just used, then declaration order. */
function chooseTemplate(own: ProblemTemplate[], mine: AttemptRecord[]): ProblemTemplate {
  const lastFew = mine.slice(0, TEMPLATE_WINDOW);
  const uses = (t: ProblemTemplate) => lastFew.filter((a) => a.templateId === t.id).length;
  const justUsed = (t: ProblemTemplate) => (t.id === mine[0]?.templateId ? 1 : 0);
  return [...own].sort((x, y) => uses(x) - uses(y) || justUsed(x) - justUsed(y))[0];
}

/** Never-used contexts first (template order), else the one used longest ago; never the last one
 *  when there is a choice, so a solo streak can span two settings. */
function chooseContext(t: ProblemTemplate, mine: AttemptRecord[]): ContextId {
  const contexts = [...new Set(t.contexts)];
  if (!contexts.length) return FALLBACK_CONTEXT;
  const pool = contexts.length >= 2 ? contexts.filter((c) => c !== mine[0]?.context) : contexts;
  const lastUse = (c: ContextId) => {
    const i = mine.findIndex((a) => a.context === c);
    return i < 0 ? NEVER : i;
  };
  return [...pool].sort((x, y) => lastUse(y) - lastUse(x))[0];
}

/** Next practice problem for a skill: alternate templates and contexts so a streak can span ≥2 contexts.
 *  `recent` may come in any order; lesson walk-throughs and other skills are ignored. */
export function pickPracticeTemplate(skill: SkillDef, templates: ProblemTemplate[], recent: AttemptRecord[]): { templateId: string; context: ContextId } {
  const own = skill.templateIds
    .map((id) => templates.find((t) => t.id === id))
    .filter((t): t is ProblemTemplate => t !== undefined);
  if (!own.length) return { templateId: skill.templateIds[0] ?? '', context: FALLBACK_CONTEXT };
  const mine = newestFirst(recent.filter((a) => a.skillId === skill.id && a.mode !== 'lesson'));
  const template = chooseTemplate(own, mine);
  return { templateId: template.id, context: chooseContext(template, mine) };
}

/** Teaching order as the template list implies it: the order skills first appear. */
function skillRankIn(templates: ProblemTemplate[]): (id: SkillId) => number {
  const rank = new Map<SkillId, number>();
  for (const t of templates) if (!rank.has(t.skillId)) rank.set(t.skillId, rank.size);
  return (id) => rank.get(id) ?? rank.size;
}

/** A template (from an unlocked skill) whose `targets` include `tag`, preferring a different template/skill than `avoid`. */
export function pickTemplateForTag(
  tag: MistakeTag, templates: ProblemTemplate[], states: SkillState[], avoid?: { templateId?: string; skillId?: SkillId },
): string | null {
  const byId = indexStates(states);
  const learnedSkill = (id: SkillId) => {
    const st = byId.get(id);
    return !!st && st.status !== 'locked' && (st.lessonDone || st.attempts > 0);
  };
  // 0: new skill and new template ("same idea in a new setting"), 1: same skill, new template, 2: anything else.
  const preference = (t: ProblemTemplate) => {
    const newTemplate = t.id !== avoid?.templateId;
    if (newTemplate && t.skillId !== avoid?.skillId) return 0;
    return newTemplate ? 1 : 2;
  };
  const rank = skillRankIn(templates);
  const best = templates
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.targets.includes(tag) && learnedSkill(t.skillId))
    .sort((x, y) => preference(x.t) - preference(y.t) || rank(x.t.skillId) - rank(y.t.skillId) || x.i - y.i)[0];
  return best?.t.id ?? null;
}

/* ── Reviews ───────────────────────────────────────────────────────────── */

/** Oldest due date first; a pattern seen more often goes first on the same day; then by name, so
 *  the order never depends on how the store happens to list mistakes. */
function mistakeUrgency(a: MistakeState, b: MistakeState): number {
  if (a.nextReview !== b.nextReview) return a.nextReview < b.nextReview ? -1 : 1;
  if (a.count !== b.count) return b.count - a.count;
  return a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0;
}

/** Every due item, uncapped, in order: confirm checks, mistakes, skill reviews. */
function allDue(input: PlanInput, recent: AttemptRecord[]): ReviewItem[] {
  const today = toLocalDate(input.now);
  const byId = indexStates(input.states);
  const practiceTemplate = (s: SkillDef) => pickPracticeTemplate(s, input.templates, recent).templateId;

  // A missing date would otherwise keep the item out of the queue forever: treat it as due.
  const confirms: ReviewItem[] = input.skills
    .filter((s) => {
      const st = byId.get(s.id);
      return st?.status === 'confirming' && (!st.confirmAfter || st.confirmAfter <= today);
    })
    .map((s) => ({ skillId: s.id, templateId: practiceTemplate(s), reason: 'confirm' }));

  const mistakes: ReviewItem[] = input.mistakes
    .filter((m) => m.status === 'active' && m.nextReview <= today)
    .sort(mistakeUrgency)
    .flatMap((m): ReviewItem[] => {
      const id = pickTemplateForTag(m.tag, input.templates, input.states, { templateId: m.lastTemplateId, skillId: m.lastSkillId });
      const t = input.templates.find((x) => x.id === id);
      return t ? [{ skillId: t.skillId, templateId: t.id, reason: 'mistake', tag: m.tag }] : [];
    });

  const reviews: ReviewItem[] = input.skills
    .map((s, i) => ({ s, i, st: byId.get(s.id) }))
    .filter(({ st }) => st?.status === 'solid' && (!st.nextReview || st.nextReview <= today))
    .map(({ s, i, st }) => ({ s, i, due: st?.nextReview ?? today }))
    .sort((x, y) => (x.due === y.due ? x.i - y.i : x.due < y.due ? -1 : 1))
    .map(({ s }) => ({ skillId: s.id, templateId: practiceTemplate(s), reason: 'skill-review' }));

  // One state per skill (the map), and a skill is either confirming or solid: never listed twice.
  return [...confirms, ...mistakes, ...reviews];
}

function recentAttempts(input: PlanInput): AttemptRecord[] {
  return newestFirst(input.recent.flatMap((d) => d.attempts));
}

/** Due review items (confirming skills, solid skills, mistakes), most important first, at most `cap`. */
export function dueReviews(input: PlanInput, cap: number): ReviewItem[] {
  return allDue(input, recentAttempts(input)).slice(0, Math.max(0, cap));
}

/* ── Builds ────────────────────────────────────────────────────────────── */

/** "Build 02": the registry's code for that week, else built from the number. */
export function buildCode(week: number, weeks?: WeekDef[]): string {
  return weeks?.find((w) => w.week === week)?.code ?? `Build ${String(week).padStart(2, '0')}`;
}

/* ── Mixing older skills in, and the weekly shop test ──────────────────── */

/** Made yours: confirming or solid. Only these are mixed in (never half-learned material). */
function isMade(st: SkillState | undefined): boolean {
  return st?.status === 'confirming' || st?.status === 'solid';
}

/** When a made skill is next due: its review (solid) or its confirm day (confirming). */
function dueOn(st: SkillState, today: LocalDate): LocalDate {
  return (st.status === 'solid' ? st.nextReview : st.confirmAfter) ?? today;
}

/** Made skills, most useful to see again first: due now, then a recent mistake on it, then the
 *  soonest due, then the longest since practice, then teaching order. Deterministic. */
function mixCandidates(input: PlanInput, today: LocalDate, exclude: ReadonlySet<SkillId>): SkillDef[] {
  const byId = indexStates(input.states);
  const missed = new Set(input.mistakes.filter((m) => m.status === 'active').map((m) => m.lastSkillId));
  const cmp = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
  return input.skills
    .map((s, i) => ({ s, i, st: byId.get(s.id) }))
    .filter((x): x is { s: SkillDef; i: number; st: SkillState } => !exclude.has(x.s.id) && isMade(x.st))
    .map(({ s, i, st }) => {
      const due = dueOn(st, today);
      return { s, i, now: due <= today ? 0 : 1, missed: missed.has(s.id) ? 0 : 1, due, last: st.lastPracticed ?? '' };
    })
    .sort((x, y) => x.now - y.now || x.missed - y.missed || cmp(x.due, y.due) || cmp(x.last, y.last) || x.i - y.i)
    .map((x) => x.s);
}

/** The skill's templates in practice order, starting from the one practice would pick next. */
function templateCycle(skill: SkillDef, templates: ProblemTemplate[], recent: AttemptRecord[]): string[] {
  const own = skill.templateIds.filter((id) => templates.some((t) => t.id === id));
  if (!own.length) return [];
  const start = Math.max(0, own.indexOf(pickPracticeTemplate(skill, templates, recent).templateId));
  return own.map((_, k) => own[(start + k) % own.length]);
}

function mixedItem(skill: SkillDef, templateId: string): ReviewItem {
  return { skillId: skill.id, templateId, reason: 'skill-review' };
}

/** One to three older skills to interleave between the focus skill's practice problems. Skills
 *  already in the warm-up are left out; a due skill answered here counts as its review. */
export function mixedForPractice(input: PlanInput, focus: SkillId, warm: ReviewItem[]): ReviewItem[] {
  const today = toLocalDate(input.now);
  const recent = recentAttempts(input);
  const exclude = new Set<SkillId>([focus, ...warm.map((r) => r.skillId)]);
  const candidates = mixCandidates(input, today, exclude);
  const byId = indexStates(input.states);
  const dueNow = candidates.filter((s) => {
    const st = byId.get(s.id);
    return !!st && dueOn(st, today) <= today;
  }).length;
  const n = Math.min(candidates.length, Math.max(MIX_USUAL, Math.min(MIX_MAX, dueNow)));
  return candidates.slice(0, n).flatMap((s) => {
    const t = templateCycle(s, input.templates, recent)[0];
    return t ? [mixedItem(s, t)] : [];
  });
}

/** The weekly shop test is due: a week after the last one, or (the first time) once skills from
 *  two builds are made. Never without at least two made skills to mix. */
export function shopTestDue(input: PlanInput): boolean {
  const byId = indexStates(input.states);
  const made = input.skills.filter((s) => isMade(byId.get(s.id)));
  if (made.length < SHOP_MIN_SKILLS) return false;
  const last = input.meta.lastShopTest;
  if (last) return daysBetween(last, toLocalDate(input.now)) >= SHOP_EVERY_DAYS;
  return new Set(made.map((s) => s.week)).size >= SHOP_FIRST_BUILDS;
}

/** Eight to ten problems from every made skill, most useful first, dealt round-robin so the same
 *  skill never comes twice in a row; each skill's turns walk through its templates. */
export function shopTestProblems(input: PlanInput): ReviewItem[] {
  const today = toLocalDate(input.now);
  const recent = recentAttempts(input);
  const skills = mixCandidates(input, today, new Set());
  const n = Math.min(SHOP_MAX_PROBLEMS, Math.max(SHOP_MIN_PROBLEMS, 2 * skills.length));
  const cycles = skills.slice(0, n).map((s) => ({ s, ids: templateCycle(s, input.templates, recent) })).filter((c) => c.ids.length);
  const out: ReviewItem[] = [];
  for (let round = 0; cycles.length && out.length < n; round++) {
    for (const { s, ids } of cycles) {
      if (out.length >= n) break;
      out.push(mixedItem(s, ids[round % ids.length]));
    }
  }
  return out;
}

/** The builds a set of problems comes from, in order: "Build 01 and Build 02". */
function buildsOf(items: ReviewItem[], input: PlanInput): string {
  const weeks = [...new Set(items.map((r) => input.skills.find((s) => s.id === r.skillId)?.week ?? 0))].filter((w) => w > 0).sort((a, b) => a - b);
  return joinList(weeks.map((w) => buildCode(w, input.weeks)));
}

/* ── Today's plan ──────────────────────────────────────────────────────── */

interface PlanContext {
  input: PlanInput;
  today: LocalDate;
  byId: StateMap;
  /** All attempts in the recent logs, newest first. */
  recent: AttemptRecord[];
  /** Every due item, uncapped. */
  due: ReviewItem[];
  focus: SkillDef | null;
  learnedAny: boolean;
  /** The weekly shop test is due (whether today's plan can take it is decided per kind). */
  shopDue: boolean;
}

function planContext(input: PlanInput): PlanContext {
  const recent = recentAttempts(input);
  const focusId = nextFocusSkill(input.skills, input.states);
  return {
    input,
    today: toLocalDate(input.now),
    byId: indexStates(input.states),
    recent,
    due: allDue(input, recent),
    focus: input.skills.find((s) => s.id === focusId) ?? null,
    learnedAny: input.states.some((s) => s.lessonDone || s.attempts > 0),
    shopDue: shopTestDue(input),
  };
}

/** The last day before today with practice logged on any device. Day logs merge across devices;
 *  prevVisit does not always: a device fills it in at boot from its own cache, which may predate
 *  visits made on the other device since. */
function lastActiveBefore(ctx: PlanContext): LocalDate | undefined {
  let best: LocalDate | undefined;
  for (const d of ctx.input.recent) {
    if (d.date < ctx.today && (d.attempts.length > 0 || d.sessions.length > 0) && (!best || d.date > best)) best = d.date;
  }
  return best;
}

function planKind(ctx: PlanContext): TodayPlan['kind'] {
  const hour = ctx.input.now.getHours();
  if (hour >= LATE_FROM_HOUR || hour < LATE_UNTIL_HOUR) return 'late-night';
  if (ctx.input.mode === 'short') return 'short';
  // registerVisit has already moved the previous visit day into prevVisit.
  const prev = ctx.input.meta.prevVisit;
  const active = lastActiveBefore(ctx);
  const last = prev && active && active > prev ? active : prev;
  if (ctx.learnedAny && last && daysBetween(last, ctx.today) >= WELCOME_BACK_DAYS) return 'welcome-back';
  return ctx.focus ? 'normal' : 'all-caught-up';
}

function lessonDone(ctx: PlanContext, id: SkillId): boolean {
  return ctx.byId.get(id)?.lessonDone ?? false;
}

function warmup(title: string, minutes: number, reviews: ReviewItem[]): PlanItem {
  return { kind: 'warmup', title, minutes, reviews };
}

function checkItem(skillId: SkillId): PlanItem {
  return { kind: 'check', title: 'Solo check', minutes: CHECK_MINUTES, skillId };
}

/** Short warm-ups take about two minutes a review, never less than three. */
function shortWarmup(reviews: ReviewItem[]): PlanItem[] {
  return reviews.length ? [warmup('Warm-up', Math.max(3, 2 * reviews.length), reviews)] : [];
}

/** The shop test as a plan item, or null when it can't be built. */
function shopItem(ctx: PlanContext): PlanItem | null {
  const mixed = shopTestProblems(ctx.input);
  return mixed.length ? { kind: 'shop', title: 'Shop test', minutes: SHOP_MINUTES, mixed } : null;
}

/** The focus block: a lesson with its corner, or a practice block (older skills mixed in), then
 *  the solo check. `warm` is the warm-up before it; `shop` shortens practice to make room. */
function focusItems(ctx: PlanContext, warm: ReviewItem[] = [], shop = false): PlanItem[] {
  const f = ctx.focus;
  if (!f) return [];
  const practice = (): PlanItem => {
    const item: PlanItem = { kind: 'practice', title: f.title, minutes: shop ? PRACTICE_MINUTES - SHOP_MINUTES : PRACTICE_MINUTES, skillId: f.id };
    const mixed = shop ? [] : mixedForPractice(ctx.input, f.id, warm);
    return mixed.length ? { ...item, mixed } : item;
  };
  const main: PlanItem[] = lessonDone(ctx, f.id)
    ? [practice()]
    : [
        { kind: 'lesson', title: f.title, minutes: LESSON_MINUTES, skillId: f.id },
        { kind: 'corner', title: "Engineer's corner", minutes: CORNER_MINUTES, skillId: f.id },
      ];
  return [...main, checkItem(f.id)];
}

/** Practised skills, most recent first: lastPracticed, then the newest attempt, then later in teaching order. */
function practisedByRecency(ctx: PlanContext, keep: (st: SkillState) => boolean): SkillId[] {
  const newest = (id: SkillId) => {
    const i = ctx.recent.findIndex((a) => a.skillId === id);
    return i < 0 ? NEVER : i;
  };
  return ctx.input.skills
    .map((s, i) => ({ id: s.id, i, st: ctx.byId.get(s.id) }))
    .flatMap(({ id, i, st }) => (st?.lastPracticed && keep(st) ? [{ id, i, on: st.lastPracticed }] : []))
    .sort((x, y) => (x.on !== y.on ? (x.on < y.on ? 1 : -1) : newest(x.id) - newest(y.id) || y.i - x.i))
    .map((x) => x.id);
}

/** Solo check on a short day: the focus if its lesson is done, else the most recently practised
 *  skill that is actually learned (a half-finished lesson would be new material). */
function shortCheckSkill(ctx: PlanContext): SkillId | undefined {
  const f = ctx.focus;
  if (f && lessonDone(ctx, f.id)) return f.id;
  return practisedByRecency(ctx, isLearned)[0]
    ?? practisedByRecency(ctx, () => true)[0]
    ?? ctx.input.skills.find((s) => {
      const st = ctx.byId.get(s.id);
      return !!st && isLearned(st);
    })?.id;
}

function practiceTemplateFor(ctx: PlanContext, id: SkillId): string {
  const skill = ctx.input.skills.find((s) => s.id === id);
  return skill ? pickPracticeTemplate(skill, ctx.input.templates, ctx.recent).templateId : '';
}

/** A normal day: warm-up, then the focus. Once a week the shop test comes before practice (never
 *  on a lesson day, so the session stays about forty minutes). */
function normalItems(ctx: PlanContext): PlanItem[] {
  const reviews = ctx.learnedAny ? ctx.due.slice(0, NORMAL_WARMUP_CAP) : [];
  const warm = reviews.length ? [warmup('Warm-up', WARMUP_MINUTES, reviews)] : [];
  const shop = ctx.shopDue && ctx.focus && lessonDone(ctx, ctx.focus.id) ? shopItem(ctx) : null;
  return shop ? [...warm, shop, ...focusItems(ctx, reviews, true)] : [...warm, ...focusItems(ctx, reviews)];
}

/** Short day and late night: at most fifteen minutes and no new material, except that the very
 *  first day may start the first lesson. */
function shortItems(ctx: PlanContext): PlanItem[] {
  if (!ctx.learnedAny) {
    const first = ctx.focus ?? ctx.input.skills[0];
    return first ? [{ kind: 'lesson', title: first.title, minutes: FIRST_LESSON_SHORT_MINUTES, skillId: first.id }] : [];
  }
  const items = shortWarmup(ctx.due.slice(0, SHORT_WARMUP_CAP));
  const f = ctx.focus;
  if (f && lessonDone(ctx, f.id) && ctx.due.length < SHORT_PRACTICE_IF_FEWER_THAN) {
    items.push({ kind: 'practice', title: f.title, minutes: SHORT_PRACTICE_MINUTES, skillId: f.id });
  }
  const check = shortCheckSkill(ctx);
  if (check) items.push(checkItem(check));
  return items;
}

/** Re-check the last few practised skills, then whatever else is due, then carry on as normal. */
function welcomeBackItems(ctx: PlanContext): PlanItem[] {
  const recheckIds = practisedByRecency(ctx, () => true).slice(0, RECHECK_SKILLS);
  const recheck: ReviewItem[] = recheckIds.map((id) => ({ skillId: id, templateId: practiceTemplateFor(ctx, id), reason: 'skill-review' }));
  // A re-check item already covers that skill's own review or confirm check (any solo answer confirms).
  const rest = ctx.due.filter((r) => r.reason === 'mistake' || !recheckIds.includes(r.skillId));
  const reviews = [...recheck, ...rest].slice(0, RECHECK_CAP);
  return [...(reviews.length ? [warmup('Re-check', RECHECK_MINUTES, reviews)] : []), ...focusItems(ctx, reviews)];
}

/** Everything made: the reviews that are due, and the shop test when its week is up. */
function caughtUpItems(ctx: PlanContext): PlanItem[] {
  const shop = ctx.shopDue ? shopItem(ctx) : null;
  return [...shortWarmup(ctx.due.slice(0, SHORT_WARMUP_CAP)), ...(shop ? [shop] : [])];
}

/* ── Why today ─────────────────────────────────────────────────────────── */

/** How many skills build on `id`, directly or through other skills. */
function dependentsOf(id: SkillId, skills: SkillDef[]): number {
  const found = new Set<SkillId>([id]);
  let frontier: SkillId[] = [id];
  while (frontier.length) {
    const next = skills.filter((s) => !found.has(s.id) && s.prereqs.some((p) => frontier.includes(p))).map((s) => s.id);
    for (const n of next) found.add(n);
    frontier = next;
  }
  return found.size - 1;
}

function buildsOn(n: number): string {
  return countOf(n, 'later skill builds', 'later skills build');
}

/** When a skill was finished on its own: the confirming day (the day before confirmAfter), or the solid day. */
function finishedOn(st: SkillState): LocalDate | undefined {
  if (st.status === 'confirming') return st.confirmAfter ? addDays(st.confirmAfter, -1) : undefined;
  if (st.status === 'solid') return st.solidOn;
  return undefined;
}

/** The most recently finished skill; on the same day, the later one in teaching order. */
function lastFinished(ctx: PlanContext): { skill: SkillDef; on: LocalDate } | undefined {
  let best: { skill: SkillDef; on: LocalDate } | undefined;
  for (const skill of ctx.input.skills) {
    const st = ctx.byId.get(skill.id);
    const on = st ? finishedOn(st) : undefined;
    if (on && (!best || on >= best.on)) best = { skill, on };
  }
  return best;
}

function firstDayWhy(ctx: PlanContext, f: SkillDef): string {
  const n = dependentsOf(f.id, ctx.input.skills);
  return FIRST_DAY_WHY[f.id]
    ?? (n > 0 ? `${upperFirst(f.title)} comes first, and ${buildsOn(n)} on it.` : `Today starts with ${lowerFirst(f.title)}.`);
}

function lessonWhy(ctx: PlanContext, f: SkillDef): string {
  const n = dependentsOf(f.id, ctx.input.skills);
  const prev = lastFinished(ctx);
  if (prev) {
    const builds = n > 0 ? `, and ${buildsOn(n)} on it` : '';
    return `You finished ${lowerFirst(prev.skill.title)} on your own ${relativeDay(prev.on, ctx.today)}. ${upperFirst(f.title)} is next${builds}.`;
  }
  return `Today: the lesson on ${lowerFirst(f.title)}.${n > 0 ? ` ${upperFirst(buildsOn(n))} on it.` : ''}`;
}

function practiceWhy(f: SkillDef): string {
  return `You've learned ${lowerFirst(f.title)}. Today is about doing it alone: ${numberWord(MASTERY_STREAK)} right in a row, `
    + `in ${numberWord(MASTERY_CONTEXTS)} different settings, makes it yours.`;
}

function warmupCount(items: PlanItem[]): number {
  return items.find((i) => i.kind === 'warmup')?.reviews?.length ?? 0;
}

/** The first lesson of a new build: "Build 02 starts today: fraction operations." */
function newBuildLead(ctx: PlanContext, f: SkillDef): string {
  const earlier = ctx.input.skills.some((s) => s.week < f.week);
  const started = ctx.input.skills.some((s) => {
    if (s.week !== f.week) return false;
    const st = ctx.byId.get(s.id);
    return !!st && (st.lessonDone || st.attempts > 0 || isMade(st));
  });
  if (!earlier || started) return '';
  const title = ctx.input.weeks?.find((w) => w.week === f.week)?.title;
  return `${buildCode(f.week, ctx.input.weeks)} starts today${title ? `: ${lowerFirst(title)}` : ''}. `;
}

function shopWhy(ctx: PlanContext, items: PlanItem[], f: SkillDef): string {
  const shop = items.find((i) => i.kind === 'shop')?.mixed ?? [];
  return `Shop test day: ${countOf(shop.length, 'mixed problem')} from ${buildsOf(shop, ctx.input)}, then more practice on ${lowerFirst(f.title)}.`;
}

function normalWhy(ctx: PlanContext, f: SkillDef, items: PlanItem[]): string {
  const reason = !ctx.learnedAny
    ? firstDayWhy(ctx, f)
    : items.some((i) => i.kind === 'shop')
      ? shopWhy(ctx, items, f)
      : lessonDone(ctx, f.id)
        ? practiceWhy(f)
        : `${newBuildLead(ctx, f)}${lessonWhy(ctx, f)}`;
  const n = warmupCount(items);
  return n ? `${warmupLead(n)} ${reason}` : reason;
}

function firstLessonShort(ctx: PlanContext): string {
  const first = ctx.focus ?? ctx.input.skills[0];
  return `${countOf(FIRST_LESSON_SHORT_MINUTES, 'minute')} to start ${first ? lowerFirst(first.title) : 'the first lesson'}`;
}

function welcomeBackWhy(ctx: PlanContext, items: PlanItem[]): string {
  const f = ctx.focus;
  if (items.some((i) => i.kind === 'warmup')) {
    const recheck = `${upperFirst(countOf(RECHECK_MINUTES, 'minute'))} to see what stuck`;
    return f ? `Welcome back. ${recheck}, then we pick up ${lowerFirst(f.title)}.` : `Welcome back. ${recheck}.`;
  }
  return f ? `Welcome back. We pick up ${lowerFirst(f.title)} where you left off.` : 'Welcome back. Nothing is due today.';
}

/** The last build with skills is done: name it, and the next one, from the registry. */
function caughtUpWhy(ctx: PlanContext, items: PlanItem[]): string {
  const week = Math.max(1, ...ctx.input.skills.map((s) => s.week));
  const build = (n: number) => buildCode(n, ctx.input.weeks);
  const n = warmupCount(items);
  const shop = items.some((i) => i.kind === 'shop');
  const keep = n
    ? `${upperFirst(countOf(n, 'review'))}${shop ? ' and the weekly shop test keep' : n === 1 ? ' keeps' : ' keep'} it fresh`
    : shop
      ? 'The weekly shop test keeps it fresh'
      : 'Nothing is due today, and reviews will keep it fresh';
  return `${build(week)} is done. ${keep} until ${build(week + 1)} arrives.`;
}

const LATE_LEAD = "It's late, so just the short version tonight.";

function whyFor(kind: TodayPlan['kind'], ctx: PlanContext, items: PlanItem[]): string {
  switch (kind) {
    case 'late-night':
      return `${LATE_LEAD} ${upperFirst(ctx.learnedAny ? shortPlanSummary(items) : firstLessonShort(ctx))}.`;
    case 'short':
      return ctx.learnedAny ? `Short day: ${shortPlanSummary(items)}. No new material.` : `Short day: ${firstLessonShort(ctx)}, the first lesson.`;
    case 'welcome-back':
      return welcomeBackWhy(ctx, items);
    case 'all-caught-up':
      return caughtUpWhy(ctx, items);
    case 'normal':
      return ctx.focus ? normalWhy(ctx, ctx.focus, items) : caughtUpWhy(ctx, items);
  }
}

function itemsFor(kind: TodayPlan['kind'], ctx: PlanContext): PlanItem[] {
  switch (kind) {
    case 'late-night':
    case 'short':
      return shortItems(ctx);
    case 'welcome-back':
      return welcomeBackItems(ctx);
    case 'all-caught-up':
      return caughtUpItems(ctx);
    case 'normal':
      return normalItems(ctx);
  }
}

/** Today's plan (see docs/SPEC.md §5). */
export function buildTodayPlan(input: PlanInput): TodayPlan {
  const ctx = planContext(input);
  const kind = planKind(ctx);
  const items = itemsFor(kind, ctx);
  return {
    kind,
    items,
    totalMinutes: items.reduce((sum, i) => sum + i.minutes, 0),
    why: whyFor(kind, ctx, items),
    focusSkill: ctx.focus?.id,
    reviewsDue: ctx.due.length,
  };
}
