/* DEV ONLY: preview of the session (dev/session.html). Not part of the app build.
 *
 * Scenarios via location.hash (append ":mock" to force the mock registry):
 *   #lesson #lesson-picture #lesson-why #lesson-worked #lesson-try #lesson-done
 *   #practice #right #wrong #walk #hints #hold #solution #stepback #refresher #mastered
 *   #check #check-wrong #check-solution #corner #end #debrief #plan #empty
 *
 * Content: the real registry where it is complete for a skill; otherwise real
 * skills/lessons/mistakes with mock templates filling the gaps; else all mock. */
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '../ui/styles/tokens.css';
import '../ui/styles/base.css';
import type { AppContext, ContentRegistry, ProblemInstance, SkillId, SkillState, Store, ViewName, Voice } from '../types';
import { content as realContent } from '../content';
import { createStore } from '../data/store';
import { toLocalDate } from '../engine/dates';
import { defaultSkillState } from '../engine/mastery';
import { parseAnswer } from '../engine/answer';
import { mountSession } from '../ui/session';
import { runFlow, type FlowSpec } from '../ui/session/runner';
import * as motion from '../ui/motion';
import { createMockContent, makeRegistry, MOCK_LESSONS, MOCK_MISTAKES, MOCK_SKILLS, MOCK_TEMPLATES } from './session-mock';

const SKILL: SkillId = 'w1.gear-speed';
const NEXT_SKILL: SkillId = 'w1.work-backward';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const STEP = 760;

/* ── Content ───────────────────────────────────────────────────────── */

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

function pickContent(forceMock: boolean): { content: ContentRegistry; source: string } {
  if (forceMock || realContent.skills.length === 0) return { content: createMockContent(), source: 'mock' };
  const realComplete = [SKILL, NEXT_SKILL].every((id) => {
    const def = safe(() => realContent.skill(id));
    return !!def && !!safe(() => realContent.lessonForSkill(id)) && def.templateIds.every((t) => !!safe(() => realContent.template(t)));
  });
  if (realComplete) return { content: realContent, source: 'real' };
  // Real skills, lessons and mistakes; mock templates fill the gaps.
  const templates = [...realContent.templates];
  for (const t of MOCK_TEMPLATES) if (!templates.some((x) => x.id === t.id)) templates.push(t);
  const lessons = realContent.lessons.length ? realContent.lessons : MOCK_LESSONS;
  const mistakes = realContent.mistakes.length ? realContent.mistakes : MOCK_MISTAKES;
  const skills = realContent.skills.length ? realContent.skills : MOCK_SKILLS;
  return { content: makeRegistry({ skills, lessons, templates, mistakes }), source: 'real + mock templates' };
}

/* ── App context ───────────────────────────────────────────────────── */

function silentVoice(): Voice {
  const listeners = new Set<(s: 'speaking' | 'idle') => void>();
  let on = true;
  return {
    available: false,
    enabled: () => on,
    setEnabled: (v: boolean) => {
      on = v;
    },
    setVoiceName: () => undefined,
    browserVoices: () => [],
    setBrowserVoice: () => undefined,
    onVoicesChanged: () => () => undefined,
    speak: async (text: string) => {
      console.info('[voice]', text);
    },
    stop: () => undefined,
    onState: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

function makeCtx(root: HTMLElement, store: Store, content: ContentRegistry): AppContext {
  return {
    root,
    store,
    content,
    voice: silentVoice(),
    now: () => new Date(),
    today: () => toLocalDate(new Date()),
    name: 'Robiel',
    navigate: (view: ViewName) => {
      const tag = document.createElement('p');
      tag.className = 'dv-nav';
      tag.textContent = `navigate → ${view}`;
      document.body.append(tag);
    },
    reducedMotion: () => motion.reduced(),
  };
}

function seedSkill(store: Store, id: SkillId, patch: Partial<SkillState>): void {
  const base = store.getSkill(id) ?? defaultSkillState(id, 'ready', new Date().toISOString());
  store.putSkill({ ...base, ...patch, skillId: id, updatedAt: new Date().toISOString() });
}

/* ── DOM drivers ───────────────────────────────────────────────────── */

const q = <T extends Element = HTMLElement>(ss: string): T | null => {
  const all = document.querySelectorAll<T>(`[data-ss="${ss}"]`);
  return all.length ? all[all.length - 1] : null;
};

async function click(ss: string, after = STEP): Promise<void> {
  q<HTMLElement>(ss)?.click();
  await wait(after);
}

function typeAnswer(value: string): void {
  const input = q<HTMLInputElement>('input');
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function answer(value: string): Promise<void> {
  typeAnswer(value);
  await click('check', 600);
}

function currentProblem(content: ContentRegistry): ProblemInstance | null {
  const el = q<HTMLElement>('problem');
  const id = el?.dataset.problem;
  if (!id) return null;
  const [templateId, seed, context] = id.split(':');
  return safe(() => content.template(templateId).generate(Number(seed), context as ProblemInstance['context'])) ?? null;
}

function rightAnswer(content: ContentRegistry): string {
  const p = currentProblem(content);
  if (!p) return '1';
  const a = p.answer;
  if (a.kind === 'fraction' && a.num !== undefined && a.den !== undefined) return `${a.num}/${a.den}`;
  if (a.kind === 'ratio' && a.a !== undefined && a.b !== undefined) return `${a.a}:${a.b}`;
  return String(a.value);
}

/** A wrong answer the problem diagnoses with a known pattern (prefers flipped-ratio). */
function taggedWrong(content: ContentRegistry): string {
  const p = currentProblem(content);
  if (!p) return '7';
  const nums = (p.prompt.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
  const candidates: number[] = [];
  for (const a of nums) for (const b of nums) for (const c of nums) if (a !== b && b !== c && a !== c) candidates.push((a * b) / c);
  for (const a of nums) for (const b of nums) if (a !== b) candidates.push(a / b, a * b);
  let fallback: string | null = null;
  for (const v of candidates) {
    if (!Number.isFinite(v) || Math.abs(v - Math.round(v)) > 1e-9) continue;
    const dx = safe(() => p.diagnose(parseAnswer(String(v))));
    if (!dx || dx.correct) continue;
    if (dx.tag === 'flipped-ratio') return String(v);
    if (dx.tag && dx.tag !== 'unknown' && !fallback) fallback = String(v);
  }
  return fallback ?? String(p.answer.value * 2 + 1);
}

async function holdSpace(ss = 'hold', ms = 1400): Promise<void> {
  const el = q<HTMLElement>(ss);
  if (!el) return;
  el.focus();
  el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  await wait(ms);
  el.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
  await wait(STEP);
}

async function press(key: string): Promise<void> {
  (document.activeElement as HTMLElement | null)?.blur?.();
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  await wait(STEP);
}

/* ── Scenarios ─────────────────────────────────────────────────────── */

async function main(): Promise<void> {
  const root = document.getElementById('app') as HTMLElement;
  const raw = location.hash.replace(/^#/, '') || 'lesson';
  const [scenario, flag] = raw.split(':');
  const { content, source } = pickContent(flag === 'mock');
  console.info(`[dev session] scenario=${scenario} content=${source}`);

  const store = createStore({ namespace: 'dev-session-preview', remote: false });
  await store.ready;
  await store.resetAll();
  const ctx = makeCtx(root, store, content);

  // Every scenario starts with gear speed open and its lesson done (except the lesson ones).
  const lessonScenario = scenario.startsWith('lesson') || scenario === 'plan';
  for (const def of content.skills) {
    if (def.id === SKILL) continue;
    const before = content.skills.indexOf(def) < content.skills.findIndex((s) => s.id === SKILL);
    if (before) seedSkill(store, def.id, { status: 'solid', lessonDone: true, solidOn: toLocalDate(new Date(Date.now() - 4 * 86_400_000)), reviewStage: 1, nextReview: toLocalDate(new Date(Date.now() + 2 * 86_400_000)) });
  }
  seedSkill(store, SKILL, { status: lessonScenario ? 'ready' : 'learning', lessonDone: !lessonScenario });

  const practice = () => mountSession(ctx, root, { mode: 'normal', practiceSkill: SKILL });
  const flow = (spec: FlowSpec) => runFlow(ctx, root, spec);

  switch (scenario) {
    case 'lesson':
    case 'lesson-picture':
    case 'lesson-why':
    case 'lesson-worked':
    case 'lesson-try':
    case 'lesson-done': {
      mountSession(ctx, root, { mode: 'normal', lessonSkill: SKILL });
      await wait(STEP);
      const target = { lesson: 'The plate', 'lesson-picture': 'The picture', 'lesson-why': 'Why it works', 'lesson-worked': 'Worked example', 'lesson-try': 'Your turn', 'lesson-done': 'Your turn' }[scenario];
      for (let i = 0; i < 14 && !(q('stage-label')?.textContent ?? '').endsWith(target); i++) await click('continue', scenario === 'lesson-worked' && i > 2 ? 400 : STEP);
      if (scenario === 'lesson-worked') {
        await click('continue', 400);
        await click('continue', 400);
        q<HTMLElement>('why')?.click();
        await wait(400);
      }
      if (scenario === 'lesson-try') {
        await wait(300);
      }
      if (scenario === 'lesson-done') {
        // Walk the try-it steps with the right answers.
        const problem = currentProblem(content);
        for (const step of problem?.steps ?? []) {
          const a = step.answer;
          await answer(a.kind === 'fraction' && a.num !== undefined ? `${a.num}/${a.den}` : String(a.value));
        }
        await click('next');
      }
      break;
    }
    case 'practice':
      practice();
      break;
    case 'right':
      practice();
      await wait(STEP);
      await answer(rightAnswer(content));
      break;
    case 'wrong':
      practice();
      await wait(STEP);
      await answer(taggedWrong(content));
      break;
    case 'walk':
      practice();
      await wait(STEP);
      await answer(taggedWrong(content));
      await click('walk');
      {
        const s0 = currentProblem(content)?.steps[0]?.answer;
        if (s0) await answer(s0.kind === 'fraction' && s0.num !== undefined ? `${s0.num}/${s0.den}` : String(s0.value));
      }
      break;
    case 'hints':
    case 'hold':
    case 'solution':
      practice();
      await wait(STEP);
      await answer(taggedWrong(content));
      await click('stuck', 500);
      await press('h');
      await press('h');
      if (scenario !== 'hints') {
        await press('h');
        const hold = q<HTMLElement>('hold');
        if (scenario === 'hold' && hold) {
          // Show a part-filled ring (as if held for ~0.7 s).
          hold.dispatchEvent(new CustomEvent('dev-preview'));
          const fill = hold.querySelector('.ss-hold-fill');
          const r = 19;
          const c = 2 * Math.PI * r;
          fill?.setAttribute('stroke-dashoffset', String(c * (1 - 0.62)));
          hold.style.setProperty('--hold', '0.62');
          hold.dataset.state = 'holding';
          const sub = hold.querySelector('.ss-hold-sub');
          if (sub) sub.textContent = 'Keep holding';
        }
        if (scenario === 'solution') await holdSpace();
      }
      break;
    case 'stepback':
    case 'refresher':
      practice();
      await wait(STEP);
      await answer(taggedWrong(content));
      await click('try-again', 300);
      await answer(rightAnswer(content));
      await click('next');
      await answer(taggedWrong(content));
      if (scenario === 'refresher') await click('refresh');
      break;
    case 'mastered':
      seedSkill(store, SKILL, { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['robot', 'car'] });
      practice();
      await wait(STEP);
      await answer(rightAnswer(content));
      await click('next');
      break;
    case 'check':
    case 'check-wrong':
    case 'check-solution':
      flow({ kind: 'normal', planKind: 'normal', items: [{ kind: 'check', title: 'Solo check', minutes: 5, skillId: SKILL }] });
      await wait(STEP);
      if (scenario !== 'check') {
        await answer(taggedWrong(content));
        if (scenario === 'check-solution') await holdSpace();
      }
      break;
    case 'corner':
      flow({ kind: 'normal', items: [{ kind: 'corner', title: "Engineer's corner", minutes: 3, skillId: SKILL }] });
      break;
    case 'end':
      practice();
      await wait(STEP);
      await click('end', 500);
      break;
    case 'debrief':
      flow({
        kind: 'normal',
        planKind: 'normal',
        items: [
          { kind: 'warmup', title: 'Warm-up', minutes: 5, reviews: [] },
          { kind: 'practice', title: 'Practice', minutes: 25, skillId: SKILL },
          { kind: 'check', title: 'Solo check', minutes: 5, skillId: SKILL },
        ],
      });
      await wait(STEP);
      await answer(rightAnswer(content));
      await click('next');
      await answer(taggedWrong(content));
      await click('try-again', 300);
      await answer(rightAnswer(content));
      await click('next');
      await answer(rightAnswer(content));
      await click('next');
      await click('end', 400);
      await click('confirm-end');
      break;
    case 'plan':
      mountSession(ctx, root, { mode: 'normal' });
      break;
    case 'empty':
      flow({ kind: 'normal', items: [], why: 'Build 01 is complete. Your next reviews start tomorrow.' });
      break;
    default:
      root.textContent = `Unknown scenario: ${scenario}`;
  }
  if (flag === 'debug') {
    await wait(1200);
    const ssRoot = document.querySelector('.ss');
    const head = document.querySelector('.ss-head');
    const dock = document.querySelector('.ss-dock');
    devError(
      `scrollY=${window.scrollY} inner=${window.innerHeight} docH=${document.documentElement.scrollHeight} ` +
        `ssTop=${ssRoot?.getBoundingClientRect().top.toFixed(0)} headTop=${head?.getBoundingClientRect().top.toFixed(0)} ` +
        `dockTop=${dock?.getBoundingClientRect().top.toFixed(0)} active=${document.activeElement?.className}`,
    );
  }
}

function devError(msg: string): void {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:999;margin:0;padding:10px;background:#000;border:1px solid #fff;color:#fff;font:11px/1.4 monospace;white-space:pre-wrap;max-height:40vh;overflow:auto';
  el.textContent = msg;
  document.body.append(el);
}
window.addEventListener('error', (ev) => devError(`error: ${ev.message}\n${(ev.error as Error | undefined)?.stack ?? ''}`));
window.addEventListener('unhandledrejection', (ev) => devError(`rejection: ${String((ev.reason as Error | undefined)?.stack ?? ev.reason)}`));
const warn = console.warn.bind(console);
console.warn = (...args: unknown[]) => {
  warn(...args);
  if (String(args[0]).startsWith('[session]')) devError(args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' '));
};
window.addEventListener('hashchange', () => location.reload());
void main();
