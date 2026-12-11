/* #settings — voice, voice style, motion, sync, install, reset (typed confirmation). */
import type { AppContext, Settings, VoiceName } from '../../types';
import { h } from '../dom';
import * as motion from '../motion';
import { installState, openInstalled, requestInstall } from '../../platform/desktop';
import { inArtifact } from '../../platform/claude';
import { arrive, titleBlock, viewBar } from './chrome';
import { safe, syncInfo, syncState } from './derive';
import { applyMotionPreference, shellOf } from './shell';

const VOICES: { id: VoiceName; label: string }[] = [
  { id: 'glassy', label: 'Glassy' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'airy', label: 'Airy' },
  { id: 'buttery', label: 'Buttery' },
];

const MOTIONS: { id: Settings['motion']; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'reduced', label: 'Reduced' },
  { id: 'full', label: 'Full' },
];

const SAMPLE = "Hi, Robiel. This is how I'll sound when I brief you.";

let uid = 0;

/** A row of choices (radio group) with arrow-key movement. */
function segmented<T extends string>(label: string, options: { id: T; label: string }[], value: T, onChange: (v: T) => void): { el: HTMLElement; set(v: T): void } {
  const group = h('div', { class: 'set-seg', role: 'radiogroup', 'aria-label': label });
  const buttons = options.map((o) =>
    h(
      'button',
      {
        class: 'set-seg-btn',
        type: 'button',
        role: 'radio',
        'data-value': o.id,
        on: {
          click: () => {
            set(o.id);
            onChange(o.id);
          },
        },
      },
      o.label,
    ),
  );
  const set = (v: T) => {
    buttons.forEach((b) => {
      const on = b.dataset.value === v;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('is-on', on);
    });
  };
  group.addEventListener('keydown', (ev) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;
    ev.preventDefault();
    const i = buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const step = ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 1;
    const next = buttons[(i + step + buttons.length) % buttons.length];
    next.focus();
    next.click();
  });
  group.append(...buttons);
  set(value);
  return { el: group, set };
}

/** A black-and-white switch. */
function toggleSwitch(label: string, on: boolean, onChange: (on: boolean) => void): { el: HTMLButtonElement; set(on: boolean): void } {
  const el = h('button', { class: 'set-switch', type: 'button', role: 'switch', 'aria-label': label }, h('span', { class: 'set-switch-knob', 'aria-hidden': 'true' }));
  const set = (v: boolean) => {
    el.setAttribute('aria-checked', v ? 'true' : 'false');
    el.classList.toggle('is-on', v);
  };
  el.addEventListener('click', () => {
    const next = el.getAttribute('aria-checked') !== 'true';
    set(next);
    onChange(next);
  });
  set(on);
  return { el, set };
}

const row = (title: string, note: string | HTMLElement | null, control: HTMLElement | null, cls = '') =>
  h(
    'div',
    { class: `set-row ${cls}`.trim() },
    h('div', { class: 'set-row-text' }, h('p', { class: 'set-row-title' }, title), note ? (typeof note === 'string' ? h('p', { class: 'set-row-note' }, note) : note) : null),
    control ? h('div', { class: 'set-row-control' }, control) : null,
  );

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  let disposed = false;
  const shell = shellOf(ctx);
  const settings = () => ctx.store.getMeta().settings;
  const saveSettings = (patch: Partial<Settings>) => ctx.store.setMeta({ settings: { ...settings(), ...patch } });

  /* ── Voice ──────────────────────────────────────────────────────────── */

  const voiceAvailable = ctx.voice.available;
  const sampleBtn = h('button', { class: 'btn set-sample', type: 'button' }, 'Play a sample');
  motion.press(sampleBtn);
  const updateSample = () => {
    const on = safe(() => ctx.voice.enabled(), false);
    sampleBtn.disabled = !voiceAvailable || !on;
  };
  const voiceSwitch = toggleSwitch('Read aloud', safe(() => ctx.voice.enabled(), settings().voice), (on) => {
    ctx.voice.setEnabled(on);
    if (!on) ctx.voice.stop();
    updateSample();
  });
  const style = segmented('Voice style', VOICES, settings().voiceName, (v) => ctx.voice.setVoiceName(v));
  sampleBtn.addEventListener('click', () => {
    ctx.voice.stop();
    void ctx.voice.speak(SAMPLE);
  });
  updateSample();

  // Outside Claude (the standalone site) the voices are the device's own: pick one by name.
  const browserMode = !inArtifact() && voiceAvailable;
  const voiceSelect = h('select', { class: 'set-select', 'aria-label': 'Voice' }) as HTMLSelectElement;
  const shortName = (name: string) =>
    name
      .replace(/^Microsoft\s+/i, '')
      .replace(/\s+Online\s*\(Natural\)/i, ' (Natural)')
      .replace(/\s+-\s+English.*$/i, '')
      .trim();
  const fillVoices = () => {
    const voices = safe(() => ctx.voice.browserVoices(), []);
    const chosen = settings().browserVoice ?? '';
    const best = voices[0];
    const options = [
      h('option', { value: '' }, best ? `Automatic · ${shortName(best.name)}, ${best.region}` : 'Automatic'),
      ...voices.map((v) => h('option', { value: v.name }, `${shortName(v.name)} · ${v.region}`)),
    ];
    voiceSelect.replaceChildren(...options);
    voiceSelect.value = voices.some((v) => v.name === chosen) ? chosen : '';
  };
  voiceSelect.addEventListener('change', () => {
    ctx.voice.setBrowserVoice(voiceSelect.value || null);
    // Hear it straight away (the change is a user gesture, so speech is allowed).
    if (safe(() => ctx.voice.enabled(), false)) {
      ctx.voice.stop();
      void ctx.voice.speak(SAMPLE);
    }
  });
  const offVoices = browserMode ? ctx.voice.onVoicesChanged(fillVoices) : () => undefined;
  if (browserMode) fillVoices();

  const voiceSection = h(
    'section',
    { class: 'set-section', 'aria-labelledby': 'set-voice' },
    h('p', { class: 'label set-section-label', id: 'set-voice' }, 'Voice'),
    row('Read aloud', voiceAvailable ? 'Your lab partner speaks the briefing and hints. Every line also shows on screen.' : "Voice isn't available in this viewer. Every line still shows on screen.", voiceSwitch.el),
    ...(browserMode
      ? [
          row('Voice', 'The voices built into this device. Automatic picks a British voice when there is one.', null, 'set-row-stack'),
          h('div', { class: 'set-style' }, voiceSelect, sampleBtn),
        ]
      : [row('Voice style', null, null, 'set-row-stack'), h('div', { class: 'set-style' }, style.el, sampleBtn)]),
  );

  /* ── Motion ─────────────────────────────────────────────────────────── */

  const motionNote = h('p', { class: 'set-row-note' });
  const noteFor = (m: Settings['motion']) =>
    m === 'system' ? 'Follows your device setting.' : m === 'reduced' ? 'No animation. Screens change instantly.' : 'Every animation on, even if your device asks for less.';
  motionNote.textContent = noteFor(settings().motion);
  const motionSeg = segmented('Animation', MOTIONS, settings().motion, (m) => {
    saveSettings({ motion: m });
    if (shell) shell.applyMotion(m);
    else applyMotionPreference(m);
    motionNote.textContent = noteFor(m);
  });
  const motionSection = h(
    'section',
    { class: 'set-section', 'aria-labelledby': 'set-motion' },
    h('p', { class: 'label set-section-label', id: 'set-motion' }, 'Motion'),
    row('Animation', motionNote, null, 'set-row-stack'),
    h('div', { class: 'set-style' }, motionSeg.el),
  );

  /* ── Sync ───────────────────────────────────────────────────────────── */

  const syncHead = h('span', { class: 'set-sync-head' });
  const syncLine = h('p', { class: 'set-row-note set-sync-line' });
  const syncDot = h('span', { class: 'set-sync-dot', 'aria-hidden': 'true' });
  const renderSync = () => {
    const st = syncState(ctx);
    const info = syncInfo(st);
    syncHead.textContent = info.head;
    syncLine.textContent = info.line;
    syncDot.dataset.state = st;
    moveRows.hidden = st !== 'local';
  };
  const syncSection = h(
    'section',
    { class: 'set-section', 'aria-labelledby': 'set-sync' },
    h('p', { class: 'label set-section-label', id: 'set-sync' }, 'Sync'),
    h(
      'div',
      { class: 'set-row set-sync', role: 'status' },
      h('div', { class: 'set-row-text' }, h('p', { class: 'set-row-title set-sync-title' }, syncDot, syncHead), syncLine),
    ),
  );

  /* ── Move progress by file (only without sync: the standalone site) ─── */

  const moveStatus = h('p', { class: 'set-row-note', role: 'status' });
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-hidden': 'true', tabindex: '-1' }) as HTMLInputElement;
  const downloadBtn = h('button', { class: 'btn', type: 'button' }, 'Download');
  const loadBtn = h('button', { class: 'btn', type: 'button' }, 'Load file');
  motion.press(downloadBtn);
  motion.press(loadBtn);
  downloadBtn.addEventListener('click', () => {
    try {
      const blob = new Blob([ctx.store.exportProgress()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: `torque-progress-${ctx.today()}.json`, hidden: true }) as HTMLAnchorElement;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      moveStatus.textContent = 'Saved a progress file. Load it in Torque on your other device.';
    } catch {
      moveStatus.textContent = "Couldn't make the file just now. Try again in a moment.";
    }
  });
  loadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    file
      .text()
      .then((text) => {
        if (disposed) return;
        const res = ctx.store.importProgress(text);
        moveStatus.textContent = !res.ok
          ? (res.message ?? "That file couldn't be read.")
          : res.changed
            ? 'Done. Progress from both devices is combined here now.'
            : 'Nothing new in that file. You are already up to date.';
      })
      .catch(() => {
        if (!disposed) moveStatus.textContent = "That file couldn't be read.";
      });
  });
  const moveRows = h(
    'div',
    { class: 'set-move' },
    row('Download progress', h('p', { class: 'set-row-note' }, 'Save everything you have done as a small file.'), downloadBtn),
    row('Load progress', h('div', null, h('p', { class: 'set-row-note' }, 'Combine a file from your other device with this one. Nothing is lost.'), moveStatus), loadBtn),
    fileInput,
  );
  syncSection.append(moveRows);

  /* ── Install (only when the desktop capability offers it) ───────────── */

  const installSection = h('section', { class: 'set-section', hidden: true, 'aria-labelledby': 'set-app' });
  void installState()
    .then((state) => {
      if (disposed || state === 'unavailable') return;
      const status = h('p', { class: 'set-row-note' });
      const installed = state === 'installed';
      const btn = h('button', { class: 'btn', type: 'button' }, installed ? 'Open app' : 'Install');
      status.textContent = installed ? 'Torque is installed on this computer.' : 'Open Torque in its own window, straight from your dock.';
      btn.addEventListener('click', () => {
        // Called straight from the click, as the capability requires.
        const p = installed ? openInstalled() : requestInstall();
        btn.disabled = true;
        void p.then((res) => {
          if (disposed) return;
          btn.disabled = false;
          if (res === 'installed') {
            status.textContent = 'Installed. You can open Torque from your dock.';
            btn.textContent = 'Open app';
          } else if (res === 'failed') status.textContent = "That didn't work. Try again in a moment.";
        });
      });
      motion.press(btn);
      installSection.append(h('p', { class: 'label set-section-label', id: 'set-app' }, 'App'), row(installed ? 'Open app' : 'Install as app', status, btn));
      installSection.hidden = false;
      void motion.rise(installSection, { distance: 8, duration: 500 });
    })
    .catch(() => undefined);

  /* ── Reset (typed confirmation) ─────────────────────────────────────── */

  const resetStatus = h('p', { class: 'set-row-note set-reset-status', role: 'status' });
  const resetOpen = h('button', { class: 'btn set-reset-open', type: 'button' }, 'Reset…');
  motion.press(resetOpen);
  const inputId = `set-reset-input-${++uid}`;
  const resetInput = h('input', {
    class: 'set-reset-input',
    id: inputId,
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    placeholder: 'reset',
    enterkeyhint: 'done',
  });
  const resetConfirm = h('button', { class: 'btn btn-primary set-reset-confirm', type: 'button', disabled: true }, 'Reset progress');
  const resetCancel = h('button', { class: 'btn btn-quiet set-reset-cancel', type: 'button' }, 'Cancel');
  const panel = h(
    'div',
    { class: 'set-reset-panel', hidden: true },
    h('p', { class: 'set-reset-warn' }, "This clears every skill, mistake and session, on all your devices. It can't be undone."),
    h('label', { class: 'set-reset-label', for: inputId }, 'Type ', h('span', { class: 'set-mono' }, 'reset'), ' to confirm.'),
    h('div', { class: 'field set-reset-field' }, resetInput),
    h('div', { class: 'set-reset-actions' }, resetConfirm, resetCancel),
  );
  const typed = () => resetInput.value.trim().toLowerCase() === 'reset';
  resetInput.addEventListener('input', () => {
    resetConfirm.disabled = !typed();
  });
  resetInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && typed()) {
      ev.preventDefault();
      resetConfirm.click();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      closePanel();
    }
  });
  const closePanel = () => {
    panel.hidden = true;
    resetInput.value = '';
    resetConfirm.disabled = true;
    resetOpen.hidden = false;
    resetOpen.focus({ preventScroll: true });
  };
  resetOpen.addEventListener('click', () => {
    resetStatus.textContent = '';
    panel.hidden = false;
    resetOpen.hidden = true;
    void motion.rise(panel, { distance: 8, duration: 480 });
    resetInput.focus({ preventScroll: true });
  });
  resetCancel.addEventListener('click', closePanel);
  resetConfirm.addEventListener('click', () => {
    if (!typed() || resetConfirm.disabled) return;
    resetConfirm.disabled = true;
    resetCancel.disabled = true;
    resetConfirm.textContent = 'Resetting…';
    void Promise.resolve()
      .then(() => ctx.store.resetAll())
      .then(
        () => {
          if (disposed) return;
          panel.hidden = true;
          resetOpen.hidden = false;
          resetInput.value = '';
          resetConfirm.textContent = 'Reset progress';
          resetCancel.disabled = false;
          resetStatus.textContent = 'Progress cleared. Build 01 starts fresh.';
        },
        () => {
          if (disposed) return;
          resetConfirm.textContent = 'Reset progress';
          resetConfirm.disabled = !typed();
          resetCancel.disabled = false;
          resetStatus.textContent = "Couldn't reset just now. Nothing was changed.";
        },
      );
  });
  const resetSection = h(
    'section',
    { class: 'set-section set-danger', 'aria-labelledby': 'set-progress' },
    h('p', { class: 'label set-section-label', id: 'set-progress' }, 'Progress'),
    row('Reset progress', h('div', null, h('p', { class: 'set-row-note' }, 'Start again from plate 01, with a clean notebook.'), resetStatus), resetOpen),
    panel,
  );

  /* ── Assemble ───────────────────────────────────────────────────────── */

  const title = titleBlock('Your setup', 'Settings');
  const sections = [voiceSection, motionSection, syncSection, installSection, resetSection];
  const root = h('div', { class: 'set screen' }, h('div', { class: 'set-inner' }, viewBar(ctx), title, ...sections));
  container.append(root);
  renderSync();
  arrive([title, ...sections.filter((s) => !s.hidden)]);

  const off = ctx.store.onChange(() => {
    if (disposed) return;
    renderSync();
    voiceSwitch.set(safe(() => ctx.voice.enabled(), settings().voice));
    style.set(settings().voiceName);
    updateSample();
  });

  return () => {
    disposed = true;
    off();
    offVoices();
    root.remove();
  };
}
