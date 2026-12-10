/* #boot — always the first screen.
 *
 * First open of the day: HUD rings draw in around the turning wireframe gear,
 * readouts count up at the edges, "SYSTEMS ONLINE" resolves, the greeting
 * rises letter by letter, and it ends on a pulsing ring: "Tap to begin"
 * (audio needs a gesture). The tap starts the spoken briefing without waiting
 * for it and glides into home. A tap or any key during the sequence jumps to
 * its end state.
 *
 * Later opens the same day: a ~0.6 s short boot, then home. No tap, no speech.
 * Reduced motion: no animation; the first open still shows the Tap button. */
import type { AppContext } from '../../types';
import { h, isTouch, s } from '../dom';
import * as motion from '../motion';
import { mountHudRings, type HudHandle } from '../../viz';
import { shortDateLabel } from '../../engine/dates';
import { greeting as deriveGreeting, readouts as deriveReadouts, safe, todayPlan } from './derive';
import { overlayOpen, shellOf } from './shell';

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'Tab', 'Dead', 'Unidentified']);

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const shell = shellOf(ctx);
  const today = ctx.today();
  const firstOpen = ctx.store.getMeta().lastBriefingDate !== today;
  const reducedNow = motion.reduced();
  const touch = isTouch();

  const timers: ReturnType<typeof setTimeout>[] = [];
  const stops: (() => void)[] = [];
  let disposed = false;
  let phase: 'intro' | 'ready' | 'leaving' = 'intro';
  let readyAt = 0;
  let skipResolve: () => void = () => undefined;
  const skipped = new Promise<void>((r) => (skipResolve = r));
  const pause = (ms: number) =>
    Promise.race([
      new Promise<void>((r) => {
        timers.push(setTimeout(r, ms));
      }),
      skipped,
    ]);

  // Later opens with reduced motion: no boot to watch, go straight home.
  if (!firstOpen && reducedNow) {
    container.append(h('div', { class: 'boot boot-blank', 'aria-hidden': 'true' }));
    timers.push(setTimeout(() => !disposed && ctx.navigate('home'), 0));
    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
      container.replaceChildren();
    };
  }

  const plan = todayPlan(ctx);
  const r = deriveReadouts(ctx, plan);
  const greet = shell ? shell.greeting() : deriveGreeting(ctx);
  const now = ctx.now();
  const timeLabel = safe(() => now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), '');
  const dateLabel = safe(() => shortDateLabel(now), today).toUpperCase();
  const solo = r.soloRate === null ? null : Math.round(Math.max(0, Math.min(1, r.soloRate)) * 100);

  /* ── Layout ─────────────────────────────────────────────────────────── */

  const corner = (pos: string, label: string, value: string) =>
    h(
      'div',
      { class: `boot-corner boot-${pos}` },
      h('span', { class: 'boot-corner-label' }, label),
      h('span', { class: 'boot-corner-value' }, value),
    );
  const cSolo = corner('tl', 'SOLO RATE', solo === null ? '—' : `${solo}%`);
  const cTime = corner('tr', dateLabel, timeLabel);
  const cSkills = corner('bl', 'SKILLS', String(r.skillsSolid));
  const cReviews = corner('br', 'REVIEWS', String(r.reviewsDue));
  const corners = [cSolo, cTime, cSkills, cReviews];

  const hud = h('div', { class: 'boot-hud' });
  const slot = h('div', { class: 'boot-hero-slot' });
  const rings = h('div', { class: 'boot-rings', 'aria-hidden': 'true' }, hud, slot);
  const status = h('p', { class: 'boot-status', 'aria-hidden': 'true' }, 'SYSTEMS ONLINE');
  const greetEl = h('h1', { class: 'boot-greeting' }, greet.text);
  const subEl = greet.sub ? h('p', { class: 'boot-sub' }, greet.sub) : null;

  const pulseRing = h('span', { class: 'boot-begin-pulse' });
  const ringSvg = s(
    'svg',
    { class: 'boot-begin-svg', viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { class: 'boot-begin-circle', cx: '32', cy: '32', r: '30.5' }),
    s('circle', { class: 'boot-begin-dot', cx: '32', cy: '32', r: '3', 'data-nodraw': '' }),
  );
  const beginBtn = h(
    'button',
    { class: 'boot-begin', type: 'button', 'aria-label': 'Tap to begin' },
    h('span', { class: 'boot-begin-ring', 'aria-hidden': 'true' }, pulseRing, ringSvg),
    h('span', { class: 'boot-begin-label' }, 'Tap to begin'),
  );
  const hint = touch ? null : h('p', { class: 'boot-hint', 'aria-hidden': 'true' }, 'or press any key');
  const beginWrap = h('div', { class: 'boot-begin-wrap' }, beginBtn, hint);

  const center = h(
    'div',
    { class: 'boot-center' },
    rings,
    status,
    firstOpen ? h('div', { class: 'boot-words' }, greetEl, subEl) : null,
    firstOpen ? beginWrap : null,
  );
  const root = h('div', { class: `boot ${firstOpen ? 'boot-first' : 'boot-short'}` }, ...corners, center);
  container.append(root);

  let hudHandle: HudHandle | null = null;
  try {
    hudHandle = mountHudRings(hud, { reducedMotion: reducedNow });
  } catch (err) {
    console.warn('[torque] HUD rings could not mount:', err);
  }
  shell?.hero?.dock(slot, { fadeIn: true, duration: firstOpen ? 1400 : 520 });

  /* ── Sequences ──────────────────────────────────────────────────────── */

  const pending = (els: (Element | null)[]) => els.forEach((el) => el?.classList.add('boot-pending'));
  const show = (els: (Element | null)[]) => els.forEach((el) => el?.classList.remove('boot-pending'));

  const startPulse = () => {
    if (disposed) return;
    stops.push(
      motion.loop(
        pulseRing,
        [
          { transform: 'scale(1)', opacity: 0.55 },
          { transform: 'scale(1.75)', opacity: 0 },
        ],
        { duration: 2400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      ),
      motion.loop(ringSvg.querySelector('.boot-begin-dot'), [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 2400 }),
    );
  };

  const toReady = () => {
    if (disposed || phase !== 'intro') return;
    phase = 'ready';
    readyAt = performance.now();
    show([status, greetEl, subEl, beginWrap, ...corners]);
    startPulse();
    try {
      beginBtn.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  };

  const skip = () => {
    if (phase !== 'intro') return;
    skipResolve();
    motion.finishWithin(root);
    show([status, greetEl, subEl, beginWrap, ...corners]);
    if (shell) shell.greetingShown = true;
    toReady();
  };

  const countCorner = (c: HTMLElement, value: number | null, suffix: string, delay: number) => {
    const valueEl = c.querySelector<HTMLElement>('.boot-corner-value');
    const labelEl = c.querySelector<HTMLElement>('.boot-corner-label');
    void motion.decode(labelEl, { delay, duration: 520 });
    if (value === null || !valueEl) return;
    void motion.countUp(valueEl, value, { duration: 1300, delay: delay + 160, format: (n) => `${Math.round(n)}${suffix}` });
  };

  async function full() {
    if (reducedNow) {
      void safe(() => hudHandle?.play() ?? Promise.resolve(), Promise.resolve()).catch(() => undefined);
      if (shell) shell.greetingShown = true;
      toReady();
      return;
    }
    pending([status, greetEl, subEl, beginWrap, ...corners]);
    void safe(() => hudHandle?.play() ?? Promise.resolve(), Promise.resolve()).catch(() => undefined);

    await pause(260);
    if (phase !== 'intro') return;
    show(corners);
    void motion.fadeIn(corners, { duration: 500, stagger: 90 });
    countCorner(cSolo, solo, '%', 0);
    void motion.decode(cTime.querySelector<HTMLElement>('.boot-corner-label'), { delay: 90, duration: 560 });
    void motion.decode(cTime.querySelector<HTMLElement>('.boot-corner-value'), { delay: 240, duration: 520 });
    countCorner(cSkills, r.skillsSolid, '', 180);
    countCorner(cReviews, r.reviewsDue, '', 270);

    await pause(820);
    if (phase !== 'intro') return;
    show([status]);
    void motion.decode(status, { duration: 620 });

    await pause(520);
    if (phase !== 'intro') return;
    show([greetEl]);
    const letters = motion.letters(greetEl, { stagger: 26, duration: 820 });
    if (shell) shell.greetingShown = true;
    await Promise.race([pause(Math.min(1400, 26 * greet.text.length + 520)), letters]);
    if (phase !== 'intro') return;
    if (subEl) {
      show([subEl]);
      void motion.rise(subEl, { distance: 8, duration: 700 });
      await pause(260);
      if (phase !== 'intro') return;
    }
    show([beginWrap]);
    void motion.draw(ringSvg, { duration: 900 });
    void motion.rise([beginBtn.querySelector('.boot-begin-label'), hint].filter((x): x is Element => !!x), { distance: 8, duration: 700, delay: 200, stagger: 90 });
    await pause(380);
    toReady();
  }

  async function short() {
    phase = 'leaving';
    pending([status]);
    void safe(() => hudHandle?.playShort() ?? Promise.resolve(), Promise.resolve()).catch(() => undefined);
    void motion.fadeIn(corners, { duration: 360, stagger: 50 });
    await new Promise<void>((res) => timers.push(setTimeout(res, 120)));
    if (disposed) return;
    show([status]);
    void motion.decode(status, { duration: 380 });
    await new Promise<void>((res) => timers.push(setTimeout(res, 520)));
    if (!disposed) ctx.navigate('home');
  }

  /* ── Input ──────────────────────────────────────────────────────────── */

  const begin = () => {
    if (phase !== 'ready' || disposed) return;
    phase = 'leaving';
    stops.splice(0).forEach((stop) => stop());
    ctx.store.setMeta({ lastBriefingDate: today });
    shell?.speakBriefing();
    ctx.navigate('home', { briefing: '1' });
  };

  const onClick = () => {
    if (!firstOpen) return;
    if (phase === 'intro') skip();
    else if (phase === 'ready' && performance.now() - readyAt > 220) begin();
  };

  const onKey = (ev: KeyboardEvent) => {
    if (!firstOpen || disposed || overlayOpen()) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey || MODIFIERS.has(ev.key) || ev.repeat) return;
    if (phase === 'intro') {
      skip();
      return;
    }
    if (ev.key === 'Escape') return;
    if (phase === 'ready' && performance.now() - readyAt > 220) {
      // Enter/Space on the focused button also clicks it; one begin either way.
      ev.preventDefault();
      begin();
    }
  };

  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);

  if (firstOpen) void full();
  else void short();

  return () => {
    disposed = true;
    skipResolve();
    timers.forEach(clearTimeout);
    stops.forEach((stop) => stop());
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    try {
      hudHandle?.destroy();
    } catch {
      /* ignore */
    }
    root.remove();
  };
}
