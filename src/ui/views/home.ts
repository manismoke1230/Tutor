/* #home — the dashboard Robiel sees every day.
 *
 * Top bar (wordmark, build, date, sync, voice, command ring) · the greeting
 * and the assistant's caption · the wireframe hero gear (the shell's one
 * persistent instance) · Today's plan with the "why today" line and Start ·
 * instrument readouts. Refreshes itself when the store changes. */
import type { AppContext, PlanItem, Readouts, TodayPlan } from '../../types';
import { h, isApple, isTouch } from '../dom';
import * as motion from '../motion';
import { shortDateLabel } from '../../engine/dates';
import { timeOfDay } from '../../engine/greetings';
import {
  briefing as deriveBriefing,
  captionLines,
  contentReady,
  currentBuild,
  greeting as deriveGreeting,
  homePlan,
  readouts as deriveReadouts,
  safe,
  syncInfo,
  syncState,
  twoDigits,
} from './derive';
import { reticleIcon, speakerIcon, speakingBars } from './icons';
import { placementOffer, skipPlacement } from './placement';
import { isTyping, overlayOpen, shellOf } from './shell';

const HERO_CAPTION = 'Fig. 1 · 16T driving 32T · 2:1';

interface HomeData {
  today: string;
  tod: string;
  plan: TodayPlan;
  lateNight: boolean;
  readouts: Readouts;
  lines: string[];
  ready: boolean;
  build: string;
}

function kindLabel(item: PlanItem): string {
  switch (item.kind) {
    case 'warmup': {
      const n = item.reviews?.length ?? 0;
      return n ? `${n} review${n === 1 ? '' : 's'}` : 'warm-up';
    }
    case 'lesson':
      return 'lesson';
    case 'practice':
      return 'practice';
    case 'corner':
      return 'read';
    case 'check':
      return 'test';
    case 'shop':
      return 'shop test';
    default:
      return '';
  }
}

export function mount(ctx: AppContext, container: HTMLElement, params: Record<string, string>): () => void {
  const shell = shellOf(ctx);
  const touch = isTouch();
  const apple = isApple();
  const cleanups: (() => void)[] = [];
  let disposed = false;
  let speaking = false;
  let captionBusy = false;
  let briefingSpeaking = false;

  const derive = (): HomeData => {
    const { plan, lateNight } = homePlan(ctx);
    const r = deriveReadouts(ctx, plan);
    const b = shell ? shell.briefing() : deriveBriefing(ctx, plan, r);
    return {
      today: ctx.today(),
      tod: timeOfDay(ctx.now()),
      plan,
      lateNight,
      readouts: r,
      lines: captionLines(b.lines, plan.why ?? ''),
      ready: contentReady(ctx),
      build: currentBuild(ctx, plan).label,
    };
  };
  let data = derive();
  const greet = shell ? shell.greeting() : deriveGreeting(ctx);

  /* ── Top bar ────────────────────────────────────────────────────────── */

  const dateEl = h('span', { class: 'home-date readout' });
  const syncEl = h('span', { class: 'home-sync readout' });
  const voiceBtn = h('button', { class: 'app-icon-btn home-voice', type: 'button' });
  const ringBtn = h(
    'button',
    { class: 'app-ring-btn', type: 'button', 'aria-label': 'Open command bar', title: `Command bar (${apple ? '⌘K' : 'Ctrl K'})` },
    touch ? reticleIcon(18) : h('span', { class: 'app-ring-keys' }, apple ? '⌘K' : 'Ctrl K'),
  );
  ringBtn.addEventListener('click', () => shell?.openCommandBar());
  motion.press(ringBtn);

  const renderVoice = () => {
    const available = ctx.voice.available;
    voiceBtn.hidden = !available;
    if (!available) return;
    const on = safe(() => ctx.voice.enabled(), false);
    voiceBtn.replaceChildren(speakerIcon(on, 20));
    // The label names the action, so no aria-pressed (it would read "Mute voice, pressed" while unmuted).
    voiceBtn.setAttribute('aria-label', on ? 'Mute voice' : 'Unmute voice');
    voiceBtn.title = on ? 'Voice on' : 'Voice off';
  };
  voiceBtn.addEventListener('click', () => {
    const on = safe(() => ctx.voice.enabled(), false);
    ctx.voice.setEnabled(!on);
    if (on) ctx.voice.stop();
    renderVoice();
  });
  motion.press(voiceBtn);

  const buildEl = h('span', { class: 'home-build label' });
  const renderTop = () => {
    buildEl.textContent = data.build;
    dateEl.textContent = safe(() => shortDateLabel(ctx.now()), data.today);
    const info = syncInfo(syncState(ctx));
    syncEl.textContent = info.label;
    syncEl.title = info.title;
    syncEl.dataset.state = syncState(ctx);
    renderVoice();
  };

  const top = h(
    'header',
    { class: 'home-top' },
    h('div', { class: 'home-brand' }, h('span', { class: 'app-wordmark' }, 'Torque'), buildEl),
    h('div', { class: 'home-tools' }, dateEl, syncEl, voiceBtn, ringBtn),
  );

  /* ── Greeting + assistant caption ───────────────────────────────────── */

  const eyebrow = h('p', { class: 'home-eyebrow label' });
  const greetEl = h('h1', { class: 'home-greeting', tabindex: '-1' }, greet.text);
  const subEl = h('p', { class: 'home-sub' }, greet.sub ?? '');
  subEl.hidden = !greet.sub;
  const bars = speakingBars();
  const linesEl = h('div', { class: 'home-caption-lines', 'aria-live': 'polite' });
  const caption = h('div', { class: 'home-caption' }, h('span', { class: 'home-caption-mark', 'aria-hidden': 'true' }, bars), linesEl);
  const hello = h('section', { class: 'home-hello' }, eyebrow, greetEl, subEl);

  const renderEyebrow = () => {
    eyebrow.replaceChildren(h('span', null, data.build), h('span', null, safe(() => shortDateLabel(ctx.now()), data.today)));
  };

  const renderLines = (hidden = false) => {
    linesEl.replaceChildren(...data.lines.map((line) => h('p', { class: hidden ? 'home-caption-line is-pending' : 'home-caption-line' }, line)));
  };

  /* ── Plan ───────────────────────────────────────────────────────────── */

  const planEl = h('section', { class: 'home-plan', 'aria-label': 'Today' });
  const startWrap = h('div', { class: 'home-start-wrap' });
  const links = h('nav', { class: 'home-links', 'aria-label': 'More' });
  const actions = h('div', { class: 'home-actions' }, startWrap, links);

  const go = (view: 'session' | 'library' | 'notebook' | 'lab', p?: Record<string, string>) => {
    if (disposed) return;
    ctx.navigate(view, p);
  };
  const startSession = () => {
    if (!data.ready) return;
    if (data.plan.kind === 'all-caught-up') return;
    go('session', { mode: data.lateNight ? 'short' : 'normal' });
  };

  const linkBtn = (label: string, onClick: () => void) => {
    const b = h('button', { class: 'btn btn-quiet home-link', type: 'button', on: { click: onClick } }, label);
    motion.press(b);
    return b;
  };

  const renderPlan = () => {
    const { plan, lateNight, ready } = data;
    planEl.replaceChildren();
    startWrap.replaceChildren();
    links.replaceChildren();
    const linkItems: HTMLElement[] = [];

    // The placement check, until it is done or skipped: one calm row above the plan.
    const offer = ready ? placementOffer(ctx) : null;
    if (offer) {
      const startCheck = h('button', { type: 'button', 'data-home': 'placement-start', on: { click: () => ctx.navigate('placement') } }, offer.resume ? 'Continue the check' : 'Start the check');
      const skip = h('button', { type: 'button', 'data-home': 'placement-skip', on: { click: () => { skipPlacement(ctx); refresh(); } } }, 'Skip');
      planEl.append(
        h(
          'div',
          { class: 'home-offer', 'data-home': 'placement-offer' },
          h('p', { class: 'label home-offer-title' }, offer.title),
          h('p', { class: 'home-offer-sub' }, offer.sub),
          h('div', { class: 'home-offer-actions' }, startCheck, offer.resume ? null : skip),
        ),
      );
    }

    if (!ready) {
      planEl.append(
        h('p', { class: 'label home-plan-label' }, 'Today'),
        h(
          'div',
          { class: 'home-loading' },
          h('span', { class: 'home-loading-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
          h('p', null, 'Lessons are loading. Your plan will appear in a moment.'),
        ),
      );
      linkItems.push(linkBtn('Gear lab', () => go('lab')), linkBtn('Settings', () => ctx.navigate('settings')));
    } else if (plan.kind === 'all-caught-up' || !plan.items.length) {
      const why = (plan.why || 'Nothing is due today. The gear lab is open if you want to play.').trim();
      const first = why.match(/^[^.!?]+[.!?]+/)?.[0] ?? why;
      const rest = why.slice(first.length).trim();
      planEl.append(
        h('p', { class: 'label home-plan-label' }, 'Today · done'),
        h('div', { class: 'home-done' }, h('p', { class: 'home-done-title' }, first), rest ? h('p', { class: 'home-why' }, rest) : null),
      );
      const lab = h('button', { class: 'btn home-lab-btn', type: 'button', on: { click: () => go('lab') } }, 'Open the gear lab');
      motion.press(lab);
      startWrap.append(lab);
      linkItems.push(linkBtn('Library', () => go('library')), linkBtn('Mistakes', () => go('notebook')));
    } else {
      const rows = plan.items.map((item) =>
        h(
          'li',
          { class: `home-row home-row-${item.kind}` },
          h('span', { class: 'home-row-min' }, twoDigits(item.minutes)),
          h('span', { class: 'home-row-title' }, item.title),
          h('span', { class: 'home-row-kind' }, kindLabel(item)),
        ),
      );
      const why = plan.why || (lateNight ? "It's late, so tonight is a short day." : '');
      planEl.append(h('p', { class: 'label home-plan-label' }, `Today · ${plan.totalMinutes} min`), h('ol', { class: 'home-rows' }, rows));
      if (why) planEl.append(h('p', { class: 'home-why' }, why));
      const start = h(
        'button',
        { class: 'btn btn-primary btn-lg home-start', type: 'button', on: { click: startSession } },
        h('span', null, lateNight ? 'Start short day' : 'Start'),
        touch ? null : h('kbd', { 'aria-hidden': 'true' }, '↵'),
      );
      motion.press(start);
      startWrap.append(start);
      if (!lateNight) linkItems.push(linkBtn('Short day', () => go('session', { mode: 'short' })));
      linkItems.push(linkBtn('Library', () => go('library')), linkBtn('Mistakes', () => go('notebook')));
    }
    if (ready) linkItems.push(linkBtn('Progress', () => ctx.navigate('progress')));
    linkItems.forEach((b, i) => {
      if (i) links.append(h('span', { class: 'home-link-dot', 'aria-hidden': 'true' }, '·'));
      links.append(b);
    });
  };

  /* ── Hero figure ────────────────────────────────────────────────────── */

  const slot = h('div', { class: 'home-hero-slot' });
  const figure = h(
    'figure',
    { class: 'home-figure' },
    h('div', { class: 'home-hero-frame', 'aria-hidden': 'true' }, slot),
    h('figcaption', { class: 'label home-figcaption', 'aria-hidden': 'true' }, HERO_CAPTION),
  );

  /* ── Readouts ───────────────────────────────────────────────────────── */

  const readoutEls = {
    solo: h('b', null, '—'),
    sessions: h('b', null, '0/5'),
    skills: h('b', null, '0'),
    reviews: h('b', null, '0'),
  };
  const readoutsEl = h(
    'footer',
    { class: 'home-readouts', 'aria-label': 'Readouts' },
    h('span', { class: 'readout' }, 'SOLO RATE', readoutEls.solo),
    h('span', { class: 'readout' }, 'SESSIONS', readoutEls.sessions),
    h('span', { class: 'readout' }, 'SKILLS', readoutEls.skills),
    h('span', { class: 'readout' }, 'REVIEWS', readoutEls.reviews),
  );
  let shownReadouts: Readouts | null = null;

  const renderReadouts = (animate: boolean) => {
    const r = data.readouts;
    const prev = shownReadouts;
    const pct = (v: number | null) => (v === null ? null : Math.round(Math.max(0, Math.min(1, v)) * 100));
    const solo = pct(r.soloRate);
    const prevSolo = prev ? pct(prev.soloRate) : null;
    const dur = 1100;
    if (solo === null) readoutEls.solo.textContent = '—';
    else if (animate || (prevSolo !== null && prevSolo !== solo))
      void motion.countUp(readoutEls.solo, solo, { from: prevSolo ?? 0, duration: dur, format: (n) => `${Math.round(n)}%` });
    else readoutEls.solo.textContent = `${solo}%`;
    const count = (el: HTMLElement, to: number, from: number | undefined, fmt: (n: number) => string) => {
      if (animate || (from !== undefined && from !== to)) void motion.countUp(el, to, { from: from ?? 0, duration: dur, format: fmt });
      else el.textContent = fmt(to);
    };
    count(readoutEls.sessions, r.sessionsThisWeek, prev?.sessionsThisWeek, (n) => `${Math.round(n)}/5`);
    count(readoutEls.skills, r.skillsSolid, prev?.skillsSolid, (n) => String(Math.round(n)));
    count(readoutEls.reviews, r.reviewsDue, prev?.reviewsDue, (n) => String(Math.round(n)));
    shownReadouts = { ...r };
  };

  /* ── Assemble ───────────────────────────────────────────────────────── */

  figure.prepend(readoutsEl);
  const main = h('div', { class: 'home-main' }, hello, caption, planEl, actions, figure);
  const root = h('div', { class: 'home screen' }, h('div', { class: 'home-inner' }, top, main));
  container.append(root);

  renderTop();
  renderEyebrow();
  const playBriefing = params.briefing === '1' && data.ready;
  renderLines(playBriefing && !motion.reduced());
  renderPlan();
  const firstReadouts = !(shell?.readoutsShown ?? false);
  renderReadouts(firstReadouts);
  if (shell) shell.readoutsShown = true;

  shell?.hero?.dock(slot, { glide: true });
  shell?.setGlow(true);

  /* ── Entrance ───────────────────────────────────────────────────────── */

  if (!motion.reduced()) {
    const greetFirst = shell ? !shell.greetingShown : false;
    if (greetFirst) {
      void motion.letters(greetEl, { stagger: 24, delay: 120 });
      if (shell) shell.greetingShown = true;
    }
    const staggered: Element[] = [
      top,
      eyebrow,
      ...(greetFirst ? [] : [greetEl]),
      ...(subEl.hidden ? [] : [subEl]),
      ...(playBriefing ? [] : [caption]),
      ...Array.from(planEl.children).flatMap((c) => (c.tagName === 'OL' ? Array.from(c.children) : [c])),
      startWrap,
      links,
      readoutsEl,
    ];
    void motion.rise(staggered, { delay: 60, stagger: 42, distance: 12, duration: 700 });
  } else if (shell) {
    shell.greetingShown = true;
  }

  /* ── Assistant caption while the briefing speaks ────────────────────── */

  let barStops: (() => void)[] = [];
  const stopBars = () => {
    barStops.forEach((stop) => stop());
    barStops = [];
  };

  const setSpeakingUI = (on: boolean) => {
    caption.classList.toggle('is-speaking', on);
    stopBars();
    if (on) {
      const rects = Array.from(bars.querySelectorAll('.app-bar'));
      barStops = rects.map((rect, i) =>
        motion.loop(rect, [{ transform: 'scaleY(0.35)' }, { transform: 'scaleY(1)' }, { transform: 'scaleY(0.35)' }], {
          duration: 720 + i * 140,
          delay: i * 110,
          easing: 'ease-in-out',
        }),
      );
    }
  };

  const revealLines = async (synced: boolean) => {
    const els = Array.from(linesEl.querySelectorAll<HTMLElement>('.home-caption-line'));
    if (!els.length) return;
    captionBusy = true;
    if (!synced) {
      els.forEach((el) => el.classList.remove('is-pending'));
      await motion.rise(els, { stagger: 160, distance: 8, duration: 720, blur: 4 });
      captionBusy = false;
      return;
    }
    // Reveal each line roughly as it is spoken (~15 characters a second).
    for (let i = 0; i < els.length && !disposed; i++) {
      els[i].classList.remove('is-pending');
      void motion.rise(els[i], { distance: 8, duration: 720, blur: 4 });
      if (i < els.length - 1) {
        const ms = Math.max(700, Math.min(4200, (data.lines[i]?.length ?? 40) * 66));
        await new Promise<void>((res) => {
          const t = setTimeout(res, ms);
          cleanups.push(() => clearTimeout(t));
        });
      }
    }
    captionBusy = false;
  };

  if (playBriefing) {
    briefingSpeaking = true;
    const voiceWillSpeak = ctx.voice.available && safe(() => ctx.voice.enabled(), false) && !motion.reduced();
    caption.classList.add('is-live');
    if (!voiceWillSpeak) void revealLines(false);
    else {
      let started = false;
      const begin = () => {
        if (started || disposed) return;
        started = true;
        void revealLines(true);
      };
      const offStart = ctx.voice.onState((st) => {
        if (st === 'speaking') begin();
      });
      cleanups.push(offStart);
      const t = setTimeout(begin, 1800);
      cleanups.push(() => clearTimeout(t));
    }
  } else if (motion.reduced()) {
    renderLines(false);
  }

  const offVoice = ctx.voice.onState((st) => {
    speaking = st === 'speaking';
    setSpeakingUI(speaking);
    if (!speaking) briefingSpeaking = false;
  });
  cleanups.push(offVoice);

  /* ── Keyboard: Enter starts ─────────────────────────────────────────── */

  const onKey = (ev: KeyboardEvent) => {
    if (disposed || overlayOpen() || ev.defaultPrevented) return;
    if (ev.key !== 'Enter' || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey || ev.repeat) return;
    if (isTyping(ev.target)) return;
    const t = ev.target;
    // Enter on a focused button or link belongs to that control.
    if (t instanceof HTMLElement && t !== document.body && t.closest('button, a, input, select, textarea, [role="button"]')) return;
    ev.preventDefault();
    startSession();
  };
  document.addEventListener('keydown', onKey);
  cleanups.push(() => document.removeEventListener('keydown', onKey));

  /* ── Live refresh ───────────────────────────────────────────────────── */

  const refresh = () => {
    if (disposed) return;
    const prevToday = data.today;
    const prevTod = data.tod;
    data = derive();
    renderTop();
    renderEyebrow();
    if (!captionBusy) renderLines(false);
    renderPlan();
    renderReadouts(false);
    if (prevTod !== data.tod || prevToday !== data.today) {
      const g = shell ? shell.greeting() : deriveGreeting(ctx);
      greetEl.removeAttribute('aria-label');
      greetEl.textContent = g.text;
      subEl.textContent = g.sub ?? '';
      subEl.hidden = !g.sub;
    }
  };
  const offStore = ctx.store.onChange(() => refresh());
  cleanups.push(offStore);
  const tick = setInterval(() => {
    if (ctx.today() !== data.today || timeOfDay(ctx.now()) !== data.tod) refresh();
    else {
      renderTop();
      renderEyebrow();
    }
  }, 30_000);
  cleanups.push(() => clearInterval(tick));
  const onVisible = () => {
    if (document.visibilityState === 'visible') refresh();
  };
  document.addEventListener('visibilitychange', onVisible);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisible));

  return () => {
    disposed = true;
    if (briefingSpeaking && speaking) safe(() => ctx.voice.stop(), undefined);
    cleanups.forEach((fn) => safe(fn, undefined));
    stopBars();
    shell?.setGlow(false);
    root.remove();
  };
}
