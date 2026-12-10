/* #library — Build 01's six skills as catalogue plates.
 * ○ ready · ◐ learning/confirming · ● solid · dashed ○ locked ("Needs …"). */
import type { AppContext, SkillDef, SkillState } from '../../types';
import { h } from '../dom';
import * as motion from '../motion';
import { arrive, titleBlock, viewBar } from './chrome';
import { blockingPrereq, contentReady, safe } from './derive';
import { statusShape } from './icons';

function statusText(st: SkillState, today: string): { word: string; note?: string } {
  switch (st.status) {
    case 'solid':
      if (!st.nextReview) return { word: 'Solid' };
      return { word: 'Solid', note: st.nextReview <= today ? 'Review due today' : `Next review ${formatAhead(st.nextReview, today)}` };
    case 'confirming':
      return { word: 'Confirming', note: 'One more solo answer on a later day makes it solid.' };
    case 'learning':
      return { word: st.lessonDone ? 'Practicing' : 'Learning' };
    case 'locked':
      return { word: 'Locked' };
    default:
      return { word: 'Ready' };
  }
}

function formatAhead(date: string, today: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
  if (days === 1) return 'tomorrow';
  if (days > 1 && days < 7) return `in ${days} days`;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  let disposed = false;
  const list = h('div', { class: 'lib-grid' });
  const title = titleBlock('Build 01', 'Fractions as ratios', 'Six plates. Each one unlocks the next, and every gear problem stands on them.');
  const root = h('div', { class: 'lib screen' }, h('div', { class: 'lib-inner' }, viewBar(ctx), title, list));
  container.append(root);

  const plate = (skill: SkillDef): HTMLElement => {
    const st = ctx.store.getSkill(skill.id);
    const today = ctx.today();
    const { word, note } = statusText(st, today);
    const locked = st.status === 'locked';
    const actions = h('div', { class: 'lib-actions' });
    if (locked) {
      const need = blockingPrereq(ctx, skill);
      actions.append(h('p', { class: 'lib-needs' }, need ? `Needs ${need.title.charAt(0).toLowerCase()}${need.title.slice(1)}` : 'Locked for now'));
    } else {
      const open = h(
        'button',
        { class: 'btn lib-btn', type: 'button', on: { click: () => ctx.navigate('session', { lesson: skill.id }) } },
        st.lessonDone ? 'Review lesson' : 'Open lesson',
      );
      motion.press(open);
      actions.append(open);
      if (st.lessonDone) {
        const practice = h('button', { class: 'btn lib-btn', type: 'button', on: { click: () => ctx.navigate('session', { practice: skill.id }) } }, 'Practice');
        motion.press(practice);
        actions.append(practice);
      }
    }
    return h(
      'article',
      { class: `lib-plate is-${st.status}`, 'aria-label': `${skill.plate}, ${skill.title}, ${word}` },
      h(
        'div',
        { class: 'lib-plate-head' },
        h('span', { class: 'lib-plate-no' }, skill.plate),
        h('span', { class: 'lib-status' }, statusShape(st.status, 13), h('span', null, word)),
      ),
      h('h2', { class: 'lib-plate-title' }, skill.title),
      h('p', { class: 'lib-plate-summary' }, skill.summary),
      note ? h('p', { class: 'lib-plate-note' }, note) : null,
      skill.engineerUse ? h('p', { class: 'lib-plate-use' }, h('span', { class: 'lib-use-label' }, 'In the shop'), skill.engineerUse) : null,
      actions,
    );
  };

  const render = (animate: boolean) => {
    if (disposed) return;
    if (!contentReady(ctx)) {
      list.replaceChildren(
        h('div', { class: 'app-empty' }, h('p', { class: 'app-empty-title' }, 'Lessons are loading'), h('p', { class: 'app-empty-text' }, 'The six plates will appear here in a moment.')),
      );
      return;
    }
    const plates = safe(() => ctx.content.skills.map(plate), []);
    list.replaceChildren(...plates);
    if (animate) arrive([title, ...plates]);
  };

  render(true);
  const off = ctx.store.onChange(() => render(false));

  return () => {
    disposed = true;
    off();
    root.remove();
  };
}
