/* Dev preview for the shell (served by `vite` in dev only, never built).
 *
 *   /dev/shell.html?state=evening#home
 *
 * state   first | evening | late | back | done   (seeded progress + fixed clock)
 * boot=1  run the boot first (default when the hash is #boot or empty)
 * briefed=0  treat it as the first open of the day (boot ends on "Tap to begin")
 * tap=1   press "Tap to begin" once the boot is ready (shows the briefing caption)
 * cmd=1   open the command bar; q=text types into it
 * voice=real  use the platform voice instead of the silent preview voice
 * motion=reduced|full  force a motion preference
 * touch=1  behave like a phone (coarse pointer): reticle instead of ⌘K, no key hints */
import '@fontsource/inter/latin-300.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '../ui/styles/tokens.css';
import '../ui/styles/base.css';
import '../ui/styles/shell.css';
import { startApp } from '../app';
import { createVoice } from '../voice/voice';
import { createFakeVoice, createMemoryStore, devSeed, type DevState } from '../ui/views/testkit';

const q = new URLSearchParams(location.search);

// touch=1: preview the phone as a touch device (coarse pointer, no hover).
if (q.get('touch') === '1') {
  const real = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    const touchQuery = /hover:\s*none/.test(query) && /pointer:\s*coarse/.test(query);
    const fineQuery = /hover:\s*hover/.test(query) && /pointer:\s*fine/.test(query);
    if (!touchQuery && !fineQuery) return real(query);
    const fake = {
      matches: touchQuery,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    };
    return fake as unknown as MediaQueryList;
  };
}
const state = (q.get('state') ?? 'evening') as DevState;
const hash = location.hash.replace('#', '');
const boot = q.get('boot') === '1' || hash === '' || hash === 'boot';
const briefed = q.get('briefed') !== '0';
const { seed, now } = devSeed(state, briefed);
const motionPref = q.get('motion');
if (motionPref === 'reduced' || motionPref === 'full') seed.meta = { ...seed.meta, settings: { voice: true, voiceName: 'glassy', motion: motionPref } };

// A fixed clock that still ticks forward from the seeded moment.
const t0 = Date.now();
const clock = () => new Date(now.getTime() + (Date.now() - t0));
const store = createMemoryStore(seed, clock);
const voice = q.get('voice') === 'real' ? createVoice(store) : createFakeVoice(store);

const root = document.getElementById('app') as HTMLElement;
void startApp(root, { store, voice, now: clock, skipBoot: !boot }).then((app) => {
  (window as unknown as { torque: unknown }).torque = { app, store, voice };
  if (q.get('tap') === '1') {
    const press = () => {
      const btn = document.querySelector<HTMLButtonElement>('.boot-begin');
      if (btn && !btn.closest('.boot-pending')) {
        setTimeout(() => btn.click(), 400);
        return;
      }
      setTimeout(press, 200);
    };
    setTimeout(press, 300);
  }
  if (q.get('cmd') === '1') {
    setTimeout(() => {
      app.openCommandBar();
      const text = q.get('q');
      const input = document.querySelector<HTMLInputElement>('.cmd-input');
      if (text && input) {
        input.value = text;
        input.dispatchEvent(new Event('input'));
      }
    }, 900);
  }
});
