/* #progress — progress you can see (upgrade item 5).
 *
 * Readouts (ALEKS readiness, days to the test, skills made, solo rate) · the
 * plate map of every skill in the course · the solo rate week by week · a
 * practice calendar. One hue (white on black); identity is never color alone:
 * plate states have a legend and their names on hover and focus. */
import '../styles/progress.css';
import type { AppContext, LocalDate, SkillStatus } from '../../types';
import { DEFAULT_ALEKS_DATE } from '../../types';
import { COURSE_PLAN, COURSE_WEEK_TITLES } from '../../content/course';
import { parseLocalDate, shortDateLabel } from '../../engine/dates';
import { aleksReadiness, daysToAleks, practiceCalendar, soloTrend, type CalendarDay, type TrendWeek } from '../../engine/progress';
import { h, s } from '../dom';
import { arrive, titleBlock, viewBar } from './chrome';
import { safe } from './derive';

const STATUS_NAME: Record<SkillStatus | 'planned', string> = {
  locked: 'Locked',
  ready: 'Ready',
  learning: 'Learning',
  confirming: 'Confirming',
  solid: 'Solid',
  planned: 'Coming',
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
const day = (d: LocalDate) => safe(() => shortDateLabel(parseLocalDate(d)), d);
const monthDay = (d: LocalDate) => safe(() => parseLocalDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), d);

/** One floating label for every mark on the page (hover and keyboard focus). */
function tooltip(root: HTMLElement) {
  const tip = h('div', { class: 'pg-tip', role: 'tooltip', hidden: true });
  root.append(tip);
  const show = (el: Element, text: string) => {
    tip.textContent = text;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const host = root.getBoundingClientRect();
    const w = tip.offsetWidth || 160;
    const left = Math.min(Math.max(8, r.left - host.left + r.width / 2 - w / 2), Math.max(8, host.width - w - 8));
    tip.style.left = `${left}px`;
    tip.style.top = `${r.top - host.top - (tip.offsetHeight || 28) - 8}px`;
  };
  const hide = () => {
    tip.hidden = true;
  };
  return (el: HTMLElement | SVGElement, text: string) => {
    el.setAttribute('aria-label', text);
    el.setAttribute('tabindex', '0');
    el.addEventListener('pointerenter', () => show(el, text));
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focus', () => show(el, text));
    el.addEventListener('blur', hide);
  };
}

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const { store, content } = ctx;
  const body = h('div', { class: 'pg-body' });
  const root = h('div', { class: 'pg screen' }, h('div', { class: 'pg-inner' }, viewBar(ctx), titleBlock('Progress', 'Your map', 'Every skill in the course, your solo rate week by week, and how ready you are for ALEKS.'), body));
  container.append(root);

  const render = () => {
    body.replaceChildren();
    const mark = tooltip(body);
    const today = ctx.today();
    const skills = safe(() => content.skills, []);
    const states = skills.map((sk) => store.getSkill(sk.id));
    const stateOf = new Map(states.map((st) => [st.skillId, st]));
    const days = safe(() => store.recentDays(120), []);
    const meta = store.getMeta();
    const aleksDate = meta.aleksDate ?? DEFAULT_ALEKS_DATE;
    const ready = aleksReadiness(skills, states);
    const left = daysToAleks(today, aleksDate);
    const trend = soloTrend(days, today, 8);
    const answered8 = trend.reduce((n, w) => n + w.answered, 0);
    const solo8 = trend.reduce((n, w) => n + w.solo, 0);

    /* Readouts */
    const dateInput = h('input', { type: 'date', class: 'pg-date-input', value: aleksDate, 'aria-label': 'ALEKS test date', hidden: true }) as HTMLInputElement;
    dateInput.addEventListener('change', () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)) return;
      store.setMeta({ aleksDate: dateInput.value });
      render();
    });
    const change = h('button', { type: 'button', class: 'pg-link', 'data-pg': 'change-date', on: { click: () => { dateInput.hidden = !dateInput.hidden; if (!dateInput.hidden) dateInput.focus(); } } }, 'change');
    const readout = (label: string, value: string, sub: (Node | string | null)[] = [], key = '') =>
      h('div', { class: 'pg-readout', 'data-pg': key }, h('p', { class: 'label pg-readout-label' }, label), h('p', { class: 'readout pg-readout-value' }, value), h('p', { class: 'pg-readout-sub' }, ...sub));
    const readouts = h(
      'section',
      { class: 'pg-readouts', 'aria-label': 'Readouts' },
      readout('ALEKS readiness', pct(ready.score), ['Estimate, not a score'], 'readiness'),
      readout(left >= 0 ? 'Days to ALEKS' : 'ALEKS was', left >= 0 ? String(left) : `${-left} days ago`, [monthDay(aleksDate), ' · ', change, dateInput], 'days'),
      readout('Skills made yours', `${ready.made}/${ready.total}`, ['ALEKS topics in the course'], 'made'),
      readout('Solo rate · 8 weeks', answered8 ? pct(solo8 / answered8) : '—', [answered8 ? `${solo8} of ${answered8} on your own` : 'No answers yet'], 'solo'),
    );
    const note = h(
      'p',
      { class: 'pg-note' },
      'Readiness is the share of the ALEKS topics in this course that you have made yours, weighted by how often ALEKS asks for them. Confirming skills count for most of a solid one, and builds that are not written yet count as not started.',
    );

    /* Plate map */
    const weeks = [...new Set([...skills.map((sk) => sk.week), ...COURSE_PLAN.map((c) => c.week)])].sort((a, b) => a - b);
    const plateRows = weeks.map((week) => {
      const built = skills.filter((sk) => sk.week === week);
      const items = built.length
        ? built.map((sk) => ({ plate: sk.plate, title: sk.title, status: (stateOf.get(sk.id)?.status ?? 'locked') as SkillStatus | 'planned' }))
        : COURSE_PLAN.filter((c) => c.week === week).map((c) => ({ plate: c.plate, title: c.title, status: 'planned' as const }));
      const code = safe(() => content.week(week).code, `Build ${String(week).padStart(2, '0')}`);
      const title = safe(() => content.week(week).title, COURSE_WEEK_TITLES[week] ?? '');
      const cells = items.map((it) => {
        const cell = h('span', { class: `pg-plate is-${it.status}`, 'data-pg': 'plate', 'data-status': it.status }, h('span', { class: 'pg-plate-n' }, it.plate.replace('Pl. ', '')));
        mark(cell, `${it.plate} · ${it.title} · ${STATUS_NAME[it.status]}`);
        return cell;
      });
      return h('li', { class: `pg-build${built.length ? '' : ' is-planned'}` }, h('p', { class: 'label pg-build-label' }, h('span', null, code), h('span', { class: 'pg-build-title' }, title)), h('div', { class: 'pg-plates' }, cells));
    });
    const legend = h(
      'ul',
      { class: 'pg-legend', 'aria-label': 'Plate states' },
      (['locked', 'ready', 'learning', 'confirming', 'solid', 'planned'] as const).map((st) => h('li', null, h('span', { class: `pg-plate pg-plate-key is-${st}`, 'aria-hidden': 'true' }), STATUS_NAME[st])),
    );
    const map = h('section', { class: 'pg-section', 'aria-label': 'Plate map' }, h('p', { class: 'label pg-section-label' }, 'Fig. 1 · Plate map'), legend, h('ol', { class: 'pg-builds' }, plateRows));

    /* Solo rate by week */
    const chart = trendChart(trend, mark);
    const trendSection = h('section', { class: 'pg-section', 'aria-label': 'Solo rate by week' }, h('p', { class: 'label pg-section-label' }, 'Fig. 2 · Solo rate, week by week'), chart, trendTable(trend));

    /* Practice calendar */
    const cal = practiceCalendar(days, today, 12);
    const last28 = cal.filter((d) => !d.future).slice(-28);
    const calSection = h(
      'section',
      { class: 'pg-section', 'aria-label': 'Practice calendar' },
      h('p', { class: 'label pg-section-label' }, 'Fig. 3 · Practice, last twelve weeks'),
      calendar(cal, today, mark),
      h('p', { class: 'pg-note' }, `You practiced on ${last28.filter((d) => d.practiced).length} of the last 28 days.`),
    );

    body.append(readouts, note, map, trendSection, calSection);
    arrive([readouts, note, map, trendSection, calSection]);
  };

  render();
  const off = store.onChange(() => render());
  return () => {
    off();
    root.remove();
  };
}

/* ── Fig. 2: weekly bars, one hue, 4px rounded tops on the baseline ──────── */

function trendChart(trend: TrendWeek[], mark: (el: SVGElement, text: string) => void): SVGSVGElement {
  // A narrower drawing on phones, so the labels stay readable when it scales down.
  const narrow = typeof window !== 'undefined' && window.innerWidth < 600;
  const W = narrow ? 360 : 640, H = narrow ? 200 : 180, padL = 34, padB = 24, padT = 14;
  const plotH = H - padB - padT;
  const step = (W - padL) / trend.length;
  const barW = Math.min(36, step - 12);
  const svg = s('svg', { class: 'pg-chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Solo rate by week, bars from 0 to 100 percent' }) as SVGSVGElement;
  for (const v of [0, 0.5, 1]) {
    const y = padT + plotH * (1 - v);
    svg.append(s('line', { class: v === 0 ? 'pg-axis' : 'pg-grid', x1: padL, x2: W, y1: y, y2: y }));
    svg.append(s('text', { class: 'pg-tick', x: padL - 8, y: y + 4, 'text-anchor': 'end' }, `${v * 100}%`));
  }
  trend.forEach((w, i) => {
    const cx = padL + step * i + step / 2;
    const label = `Week of ${monthDayShort(w.week)}`;
    if (w.rate === null) {
      const dash = s('line', { class: 'pg-empty', x1: cx - barW / 2, x2: cx + barW / 2, y1: padT + plotH - 1, y2: padT + plotH - 1 });
      svg.append(dash);
    } else {
      const hgt = Math.max(2, plotH * w.rate);
      const x = cx - barW / 2, y = padT + plotH - hgt, r = Math.min(4, hgt / 2, barW / 2);
      // Rounded at the data end, square on the baseline.
      const d = `M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padT + plotH} Z`;
      const bar = s('path', { class: i === trend.length - 1 ? 'pg-bar is-now' : 'pg-bar', d, 'data-pg': 'bar' });
      svg.append(bar);
      mark(bar, `${label} · ${w.solo} of ${w.answered} on your own (${pct(w.rate)})`);
      if (i === trend.length - 1) svg.append(s('text', { class: 'pg-value', x: cx, y: y - 6, 'text-anchor': 'middle' }, pct(w.rate)));
    }
    // A wide invisible target, so the hover is easy on every bar.
    if (w.rate === null) {
      const hit = s('rect', { class: 'pg-hit', x: cx - step / 2, y: padT, width: step, height: plotH });
      mark(hit, `${label} · no answers`);
      svg.append(hit);
    }
    if (i % 2 === trend.length % 2 || i === trend.length - 1) svg.append(s('text', { class: 'pg-tick', x: cx, y: H - 6, 'text-anchor': 'middle' }, monthDayShort(w.week)));
  });
  return svg;
}

function monthDayShort(d: LocalDate): string {
  return safe(() => parseLocalDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), d);
}

/** The same numbers as a table, for screen readers and anyone who wants them. */
function trendTable(trend: TrendWeek[]): HTMLElement {
  return h(
    'details',
    { class: 'pg-table' },
    h('summary', { class: 'pg-link' }, 'Show as a table'),
    h(
      'table',
      null,
      h('thead', null, h('tr', null, h('th', null, 'Week of'), h('th', null, 'On your own'), h('th', null, 'Answered'), h('th', null, 'Solo rate'))),
      h('tbody', null, trend.map((w) => h('tr', null, h('td', null, monthDayShort(w.week)), h('td', null, String(w.solo)), h('td', null, String(w.answered)), h('td', null, w.rate === null ? '—' : pct(w.rate))))),
    ),
  );
}

/* ── Fig. 3: calendar, Monday at the top, one hue light→bright ──────────── */

function level(n: number): number {
  if (n <= 0) return 0;
  if (n < 5) return 1;
  if (n < 10) return 2;
  if (n < 20) return 3;
  return 4;
}

function calendar(cal: CalendarDay[], today: LocalDate, mark: (el: HTMLElement, text: string) => void): HTMLElement {
  const grid = h('div', { class: 'pg-cal', 'data-pg': 'calendar' });
  cal.forEach((d) => {
    const cell = h('span', { class: `pg-day l${level(d.answered)}${d.future ? ' is-future' : ''}${d.date === today ? ' is-today' : ''}`, 'data-pg': 'day' });
    if (!d.future) mark(cell, `${day(d.date)} · ${d.answered ? `${d.answered} problem${d.answered === 1 ? '' : 's'}` : d.practiced ? 'a session' : 'no practice'}`);
    grid.append(cell);
  });
  const keyCells = [0, 1, 2, 3, 4].map((l) => h('span', { class: `pg-day pg-day-key l${l}`, 'aria-hidden': 'true' }));
  const key = h('p', { class: 'pg-cal-key label' }, 'Less', ...keyCells, 'More');
  const days = h('div', { class: 'pg-cal-days label', 'aria-hidden': 'true' }, ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((t) => h('span', null, t)));
  return h('div', { class: 'pg-cal-wrap' }, h('div', { class: 'pg-cal-row' }, days, grid), key);
}
