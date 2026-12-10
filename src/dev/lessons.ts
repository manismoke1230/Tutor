/* Dev preview: every Week 1 lesson in order, then the mistakes notebook fixes.
 * Served by `vite` in dev only (dev/lessons.html). Not part of the app build.
 *
 *   /dev/lessons.html                    everything
 *   /dev/lessons.html?lesson=5           one lesson
 *   /dev/lessons.html?lesson=5&part=why  one part: picture | why | worked | try | corner | sources
 *   /dev/lessons.html?mistakes           only the mistakes */
import '../ui/styles/tokens.css';
import '../ui/styles/base.css';
import { content } from '../content';
import type { Lesson, MistakeInfo } from '../types';
import { renderBlocks } from '../ui/blocks';
import { h } from '../ui/dom';
import { renderTex, renderTML } from '../ui/math';

const params = new URLSearchParams(location.search);
const onlyLesson = Number(params.get('lesson') ?? '0');
const onlyPart = params.get('part');
const onlyMistakes = params.has('mistakes');

const root = document.getElementById('dev-root') as HTMLElement;
const col = h('div', { class: 'dv-col' });
root.append(col);

const show = (part: string) => !onlyPart || onlyPart === part;

function section(label: string, ...children: (Node | string)[]): HTMLElement {
  return h('section', { class: 'dv-section' }, h('span', { class: 'label' }, label), ...children);
}

function renderLesson(lesson: Lesson): void {
  const el = h('article', { class: 'dv-lesson' });
  col.append(el);
  el.append(
    h('span', { class: 'label dv-plate' }, `${lesson.plate} · ${lesson.title}`),
    h('h2', { class: 'dv-title' }, lesson.title),
    h('p', { class: 'dv-goal' }, renderTML(lesson.goal)),
  );

  if (show('picture')) {
    const pic = section('The picture');
    el.append(pic);
    renderBlocks(pic, [{ kind: 'figure', figure: lesson.picture.figure, caption: lesson.picture.caption }]);
  }

  if (show('why')) {
    const why = section('Why it works');
    el.append(why);
    renderBlocks(why, lesson.why);
  }

  if (show('worked')) {
    const worked = section('Worked example', h('p', { class: 'dv-prompt' }, renderTML(lesson.worked.prompt)));
    el.append(worked);
    if (lesson.worked.figure) renderBlocks(worked, [{ kind: 'figure', figure: lesson.worked.figure, caption: 'Worked example' }]);
    worked.append(
      h(
        'ol',
        { class: 'dv-steps' },
        lesson.worked.steps.map((s) =>
          h(
            'li',
            { class: 'dv-step' },
            h('p', { class: 'dv-step-text' }, renderTML(s.text)),
            s.math ? renderTex(s.math, true) : null,
            h('div', { class: 'dv-step-why' }, h('span', { class: 'label' }, 'WHY?'), h('p', null, renderTML(s.why))),
          ),
        ),
      ),
    );
    if (lesson.worked.check) {
      const check = h('div', { class: 'dv-check' });
      worked.append(check);
      renderBlocks(check, [{ kind: 'note', label: 'Sense check', text: lesson.worked.check }]);
    }
  }

  if (show('try')) {
    const t = content.templates.find((x) => x.id === lesson.tryIt.templateId);
    const prompt = (() => {
      if (!t) return h('p', { class: 'dv-try' }, `${lesson.tryIt.templateId} · seed ${lesson.tryIt.seed} (template not built yet)`);
      try {
        return h('p', { class: 'dv-prompt' }, renderTML(t.generate(lesson.tryIt.seed, lesson.tryIt.context).prompt));
      } catch (e) {
        return h('p', { class: 'dv-try' }, `${lesson.tryIt.templateId} failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    })();
    el.append(section(`Try it · ${lesson.tryIt.templateId} · seed ${lesson.tryIt.seed}`, prompt));
  }

  if (show('corner')) {
    const corner = section("Engineer's corner", h('h3', { class: 'dv-corner-title' }, lesson.engineersCorner.title));
    el.append(corner);
    renderBlocks(corner, lesson.engineersCorner.body);
  }

  if (show('sources')) {
    el.append(
      section(
        'Sources',
        h(
          'ol',
          { class: 'dv-sources' },
          lesson.sources.map((s) => h('li', null, h('a', { href: s.url, rel: 'noreferrer' }, s.label), s.note ? ` · ${s.note}` : '')),
        ),
      ),
    );
  }
}

function renderMistake(mi: MistakeInfo, into: HTMLElement): void {
  const el = h('div', { class: 'dv-mistake' }, h('h3', null, mi.name), h('p', { class: 'dv-one' }, mi.oneLiner));
  into.append(el);
  renderBlocks(el, mi.fix, { figureSize: 'small' });
}

if (!onlyMistakes) {
  content.lessons.forEach((lesson, i) => {
    if (!onlyLesson || onlyLesson === i + 1) renderLesson(lesson);
  });
}
if (onlyMistakes || (!onlyLesson && !onlyPart)) {
  const box = h('section', { class: 'dv-mistakes' }, h('span', { class: 'label dv-plate' }, 'Mistakes notebook · one-minute fixes'));
  col.append(box);
  for (const mi of content.mistakes) renderMistake(mi, box);
}
