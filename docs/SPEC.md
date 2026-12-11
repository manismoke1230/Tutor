# Torque — build spec

> Step 2 (the upgrades): weeks 2–12 follow **docs/COURSE.md** (ids, plates, prerequisites, tags,
> answer kinds, figures, quality bar). New views: `#placement`, `#progress`, `#aleks`. New answer
> kinds: choice, pair, set, scientific notation. Everything below still holds.

Torque is a personal learning site for one person: **Robiel** ("Robi"), a student in Columbus,
Ohio, heading to Columbus State, then Ohio State for mechanical engineering. Math is Robiel's
weakest subject. A quick check showed slope is solid but fractions, rearranging formulas, unit
conversion, the Pythagorean theorem and trig are shaky. Robiel has been using AI to answer class
questions and wants to stop and do the work alone. Robiel is a visual learner who wants the theory
behind a problem so it transfers, likes cars, engines and robots, and uses a laptop and an iPhone 16 Pro.
(Pronouns: use "Robiel" or "they"; in the app, speak to Robiel as "you".)

Everything below was agreed with Robiel. When in doubt, choose what makes Robiel *think and do the
work alone*, and what looks calm, precise and premium.

---

## 1. What step 1 delivers

1. **Boot-up HUD + home** with time-of-day greetings, a spoken briefing, black-and-white look, motion.
2. **Week 1 ("Build 01: Fractions as ratios")**: six skills, each with a lesson (picture → why it
   works → worked example with "why?" on every step → guided try-it), practice, an engineer's corner.
3. **"I'm stuck" hint ladder** with **hold-to-reveal** for full solutions, then a twin problem.
4. **Progress that saves and syncs** (laptop + phone): solo solves, mistakes tagged, mastery, spaced
   reviews, a mistakes notebook, short day, welcome back, a command bar, a skill library.

Out of scope for step 1 (later steps): the 25-minute diagnostic, weeks 2–12, the full skill map,
the Garage/projects, homework search, the self-assembling engine, an AI coach.

## 2. Look and feel (non-negotiable)

- **Pure black background, white text.** Hierarchy only with dimmed whites (`--ink-2/3/4/5`).
  **No other colour anywhere** — no red for wrong, no green for right. Use shapes, weight, underline,
  motion and words instead.
- **Type:** Apple system font (SF Pro) on Apple devices, Inter elsewhere (`--font-sans`/`--font-display`);
  mono (`--font-mono`) for plate labels and instrument readouts. Big, light headings; lots of air.
- **Technical-catalogue language:** each lesson is a plate (`Pl. 05 · Gear ratios`), diagrams have
  captions (`Fig. 1 · 12T driving 36T · 3:1`), notes sit beside diagrams with thin leader lines.
- **Instrument readouts** in mono like a car dashboard: `SOLO RATE 62%  ·  SESSIONS 3/5  ·  SKILLS 9`.
- **Machines as white wireframes**: the home hero is a slowly turning wireframe gear pair (three.js).
  Lesson diagrams are thin white SVG line drawings that **draw themselves in**.
- **Motion** (Anime.js 4.5.0 / WAAPI via `src/ui/motion.ts` only): greeting rises letter by letter;
  lists arrive in a soft stagger; screens glide (≈250 ms); buttons spring on press; numbers count up.
  Quick, never flashy. **Everything respects reduced motion** (`motion.reduced()`).
- **HUD feel (movie-style lab assistant, original design — never use any film's names or look):** thin
  rings, tick marks, mono readouts; boot sequence "SYSTEMS ONLINE"; a calm assistant voice.
- **Mission language:** units are "builds" (Build 01), checkpoints are "tests", ALEKS is "the big test".
- **No clutter:** no emojis, badges, confetti, ads, boxed cards with heavy borders, gradients of colour.
- **Laptop:** soft light follows the cursor on home; keyboard: `Enter` checks, `H` opens a hint,
  `Space` continues, `⌘K`/`Ctrl K` opens the command bar, `Esc` closes overlays.
- **iPhone:** works one-handed at 390–430 px wide, 44 px targets, 16 px+ inputs (no zoom), safe areas.
- Copy is plain, warm, direct, sentence case. Speak to Robiel as "you". No exclamation-mark spam.

## 3. Screens

| View (hash) | What it is |
|---|---|
| `#boot` (first open) | HUD rings draw in around the turning gear, readouts count up, greeting rises. First open of the day ends on a pulsing ring "Tap to begin" (needed before audio can play); tap → spoken briefing → home. Later opens the same day: a ~0.6 s short boot, no tap needed. Tap/any key skips. |
| `#home` | Date top-right; greeting (big); "Build 01 · Fractions as ratios"; the wireframe hero; **Today · 40 min** list (Warm-up 5 · <skill> 25 · Engineer's corner 3 · Solo check 5) with the "why today" line; **Start**; secondary: Short day · Library · Mistakes; readouts row; command-bar ring. Late night (23:00–04:59) offers only the short day. |
| `#session` | Runs today's plan items in order (see §5). |
| `#library` | Build 01's six skills as plates with status shapes (○ not started · ◐ learning · ● solid; locked = dim). Tap a ready/learned skill to open its lesson for review. |
| `#notebook` | Mistakes notebook: each active pattern "Flipped the ratio · 3 times · last Tue" + one-minute fix; beaten ones listed faintly. |
| `#settings` | Voice on/off, voice choice, motion (system/reduced/full), reset progress (typed confirmation). |
| command bar | `⌘K` / ring button: Start session · Short day · Library · Mistakes notebook · Home · Mute/Unmute voice · Replay briefing · Settings · each unlocked lesson by name. Type to filter. |

## 4. Week 1 skills, lessons and problems

Skills in order (ids are in `src/types.ts`). "Unlocked" = all prereqs are `confirming` or `solid`.

| Plate | Skill id | Title | Prereqs | Practice templates |
|---|---|---|---|---|
| Pl. 01 | `w1.fraction-of-turn` | Fractions as parts of a turn | — | `w1.fot.teeth`, `w1.fot.degrees` |
| Pl. 02 | `w1.simplify` | Simplifying fractions | fraction-of-turn | `w1.simp.fraction`, `w1.simp.teeth` |
| Pl. 03 | `w1.ratio` | Gear ratios as ratios | simplify | `w1.ratio.gear-ratio`, `w1.ratio.turns` |
| Pl. 04 | `w1.multiply-fraction` | Multiplying by a fraction | simplify | `w1.mult.rpm`, `w1.mult.teeth` |
| Pl. 05 | `w1.gear-speed` | Gear ratios: how fast the wheel spins | ratio, multiply-fraction | `w1.speed.slow-down`, `w1.speed.speed-up` |
| Pl. 06 | `w1.work-backward` | Working backward from a target speed | gear-speed | `w1.back.teeth-for-ratio`, `w1.back.input-speed` |

**Gear-ratio convention:** gear ratio = driven teeth : driver teeth (output : input), simplified.
A 12T motor gear driving a 36T wheel gear is a **3:1 reduction**: the wheel turns 3× slower and
pushes about 3× harder (torque). Output speed = input speed × (driver teeth ÷ driven teeth).

**Curated seeds:** every template's `generate(seed)` treats seeds 0–9 as hand-picked problems and
seeds ≥ 10 as random. **Seed 0 is the lesson's Try-it problem.** Required seed-0 problems:

| Template | Seed 0 (lesson Try-it) | Lesson worked example (must differ) |
|---|---|---|
| `w1.fot.teeth` | robot wheel gear, 36 teeth, 9 pass → 9/36 of a turn (any equivalent accepted) | LEGO 24-tooth gear, 6 pass → 6/24 |
| `w1.simp.fraction` | simplify 18/24 → 3/4 (lowest terms required) | 12/36 → 1/3 |
| `w1.ratio.gear-ratio` | 10T motor gear driving 25T wheel gear → 5:2 | 12T driving 36T → 36:12 = 3:1 |
| `w1.mult.rpm` | wheel turns 2/5 as fast as a 200 RPM motor → 80 RPM | 300 × 1/3 = 100 |
| `w1.speed.slow-down` | robot: 10T motor gear at 200 RPM drives 25T wheel gear → **80 RPM**; likely wrong **500** (flipped ratio) and **8** (200 ÷ 25, used one count) with the feedback below | 12T motor at 300 RPM drives 36T → 100 RPM |
| `w1.back.teeth-for-ratio` | robot arm must turn at 1/4 the motor's speed, 12T motor gear → **48 teeth**; seed 1: same with a 16T motor gear → 64 | wheel at 1/3 speed with a 15T motor gear → 45T |

Feedback promised to Robiel for 500 RPM: *"You did 200 × 25/10, so the fraction got flipped. Quick
check: a small gear driving a bigger one should make it slower, but 500 is faster than the motor.
Think about one motor turn: it pushes 10 teeth, and the wheel needs 25 for a full turn. So how much
of a turn does the wheel make? Try again."* For 8 RPM: *"Each motor turn moves 10 teeth, not 1.
Go back to step 1 of the example."*

**Content sources** (cite at the bottom of each lesson): OpenStax *Prealgebra 2e* (Rice University),
fractions and ratios chapters — openly licensed; Ohio State and Columbus State links only where
relevant. Do not copy text verbatim; write fresh explanations in the car/engine/robot voice.

## 5. Learning rules (engine)

- **Solo** = final answer with no guided steps shown and hint rung 0. Only solo answers count toward mastery.
- **Mastery:** 3 solo-correct in a row across ≥2 contexts → `confirming` (next skill unlocks now);
  one more solo-correct on a **later day** → `solid`. A wrong answer or any hint resets the streak.
- **Step back:** 2 wrong final answers in a row on a skill → offer a 5-minute refresher of its first prereq.
- **Spaced review** for solid skills: 1, 3, 7, 14, 30 days. A passed review moves up a stage. A failed
  review keeps the skill solid but resets reviewStage to 0 (review again tomorrow).
- **Confirming:** a `confirming` skill appears in the warm-up once `confirmAfter` has arrived; a
  solo-correct answer there makes it `solid`; a wrong one resets the streak (status back to `learning`).
- **Mistakes:** every wrong/almost answer with a tag (except `unknown`) updates that pattern. Due
  mistakes appear in the warm-up as a problem from a *different* template or context that targets the
  same tag ("same idea in a new setting"). Correct → next review 1, 3, 7… days; 3 correct in a row → beaten.
- **Today plan (normal, ≈40 min):** Warm-up 5 (≤3 due reviews; skipped if nothing learned yet) →
  focus skill 25 (lesson if not done, else practice) → Engineer's corner 3 → Solo check 5 (1 problem,
  hints disabled). "Why today" explains the pick, e.g. "You finished fractions as parts of a turn on
  your own Monday. Simplifying is next, and every gear ratio depends on it."
- **Short day (15 min):** warm-up (≤5 reviews) + one solo check, no new material. If nothing has been
  learned yet, it starts the first lesson for 10 minutes instead.
- **Welcome back** (≥7 days away): 10-minute re-check of the last 3 practiced skills, reviews capped at
  10 a day, then continue. Never a guilt counter.
- **Late night** (23:00–04:59): only the short day is offered.

## 6. Voice and assistant

Scripted (no AI). A calm lab partner who knows Robiel's progress. It briefs ("Three reviews and one
new skill today, Robiel. About forty minutes. Ready when you are."), recommends ("I'd go with
simplifying next, since it unlocks four skills."), reacts briefly to milestones, and walks the hint
ladder. **It never gives answers.** Spoken via the Claude artifact `tts` capability (voice
`glassy` default), falling back to browser speech in local dev, else text only. One tap mutes. Every
spoken line is also on screen.

## 7. Technical decisions

- **Hosting:** a private Claude artifact (multi-file, published from `dist/`). Source in GitHub
  `manismoke1230/tutor`, branch `torque-v1`.
- **Stack:** Vite 8 + TypeScript (strict), no UI framework. `src/ui/dom.ts` `h()` builds elements.
  Never use innerHTML with data; text is always text. Math via temml → MathML (`src/ui/math.ts`).
- **Libraries (pinned):** three 0.187.0 (hero only, lazy `import()`), animejs 4.5.0, temml 0.14.0,
  @fontsource Inter + JetBrains Mono (latin subsets only).
- **Artifact runtime:** `window.claude.use(name)` resolves a capability or `null` (can take 60 s).
  Capabilities declared: `db` + `user` (sync), `tts` (voice), `ui: {claims: "all"}` (we draw our own
  header), `desktop` (optional install button). CSP: only the artifact's own files and listed CDNs;
  **no fetch to other hosts**, no service worker, no alert/confirm/prompt, no window.open.
  Routing is hash-only: `#home`, `#session`, … (plain `#name`, never `#/path` or query strings).
- **Persistence:** `Store` (src/types.ts) = localStorage cache (instant boot, offline, local dev) +
  artifact `db` per-person private docs under `data/users/<id>/` (source of truth when available).
- **Tests:** vitest for engine, answer checking, generators (thousands of seeds), store, content lint
  (every TML string renders with temml). `npm run check` = typecheck + tests + build.
- **Dev previews:** each UI workstream may add `dev/<name>.html` + `src/dev/<name>.ts` (served by
  `vite` in dev only, not built). Screenshot with headless Chrome (see §9).

## 8. File ownership (parallel workstreams)

| Owner | Files |
|---|---|
| Integrator (main) | `src/types.ts`, `src/engine/{answer,dates,rng}.ts`, `src/ui/{dom,math}.ts`, `src/ui/styles/{tokens,base}.css`, `docs/`, final wiring |
| Engine | `src/engine/{mastery,scheduler,greetings,briefing,stats}.ts` + tests |
| Lessons | `src/content/week1/{skills,lessons}.ts`, `src/content/mistakes.ts`, `src/content/index.ts` (registry) + content tests |
| Generators | `src/content/week1/templates/*.ts` (+ `index.ts` exporting `WEEK1_TEMPLATES`) + tests |
| Viz | `src/viz/**` (+ `src/ui/styles/figures.css`), dev preview |
| Shell | `index.html`, `src/main.ts`, `src/app.ts`, `src/ui/motion.ts`, `src/ui/views/{boot,home,library,notebook,settings,commandbar}.ts`, `src/ui/styles/shell.css`, dev preview |
| Session | `src/ui/session/**`, `src/ui/styles/session.css`, dev preview |
| Platform | `src/platform/**`, `src/data/**`, `src/voice/**` + tests |

Never edit a file you don't own. If a contract is missing something, write it down in your final
report under "Contract requests" and code against a local adapter in your own files.

## 9. Verifying UI

```
npm run dev -- --port <yourPort>            # in the background
google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
  --window-size=402,874 --virtual-time-budget=6000 \
  --screenshot=/tmp/<name>-phone.png http://127.0.0.1:<yourPort>/dev/<name>.html
```
Also 1440×900 for laptop. Look at every screenshot (Read tool shows PNGs). Ports: Viz 5174,
Shell 5175, Session 5176, Platform 5177, Lessons 5178.

## 10. Integration conventions (all builders)

- **Views** live in `src/ui/views/<name>.ts` and export
  `mount(ctx: AppContext, container: HTMLElement, params: Record<string, string>): () => void` (returns unmount).
  The session is mounted through `mountSession` (src/ui/session/index.ts).
- **Navigation:** `ctx.navigate(view, params)`. The hash is always the plain view name (`#home`,
  `#session`, …); params live in memory only. Session params: `{ mode: 'normal' | 'short',
  lesson?: SkillId, practice?: SkillId }` → `SessionParams { mode, lessonSkill, practiceSkill }`.
  A cold page load on `#session` goes to `#home` (never start a session by accident).
- **Overlays:** while the command bar (or any app-level overlay) is open, the shell sets
  `document.body.dataset.overlay = 'open'` and removes it on close. Every other keyboard handler
  returns early while it is set.
- **Keyboard ownership:** shell: `⌘K`/`Ctrl K` anywhere; `Esc` closes the command bar. Session (while
  mounted): `Enter` check, `H` next hint, `Space` continue, `Esc` closes its own hint/solution panel.
  Never act on `H`/`Space` while focus is in a text field. When your own overlay closes on `Esc`,
  call `preventDefault()` on that keydown only (otherwise the platform's read-aloud stops too).
- **CSS:** every module imports its own stylesheet from its entry file: `src/viz/index.ts` →
  `figures.css`, `src/ui/session/index.ts` → `session.css`, `src/main.ts` → tokens, base, shell.
  Class prefixes: `.fig-` (viz), `.ss-` (session), `.boot-` `.home-` `.lib-` `.nb-` `.set-` `.cmd-`
  `.lab-` `.app-` (shell). Shared primitives (.btn, .field, .label, .readout, .blocks…) are in base.css.
- **Shared helpers:** `src/ui/dom.ts` (`h`, `s`), `src/ui/math.ts` (`renderTML`, `renderTex`, `tml`,
  `tmlToPlain`), `src/ui/blocks.ts` (`renderBlocks` for lesson/corner/notebook blocks),
  `src/ui/motion.ts` (all animation), `src/engine/answer.ts` (`parseAnswer`, `checkAnswer`, `fmt`,
  `texNum`, `texFrac`, `frac`, `ratioText`, `gcd`, `simplify`), `src/engine/dates.ts`, `src/engine/rng.ts`
  (`createRng`, `newSeed` — always ≥ 10).
- **Time:** always `ctx.now()` / `ctx.today()`; LocalDates only via `src/engine/dates.ts`.
- **Who writes what:** during a session only the session writes attempts, skills and mistakes; the
  shell writes meta (visit, greeting, briefing date, settings). After any skill change, call
  `refreshUnlocks(content.skills.map(s => store.getSkill(s.id)), content.skills, now)` and put the changed states.
- **Assistant lines** come from `assistantLine()` / `buildBriefing()` (engine). Whoever triggers one
  shows it on screen and calls `ctx.voice.speak(text)` without awaiting it in a way that blocks the UI.
- **The hero gear** is one persistent instance owned by the shell (an app-level layer), so boot → home
  is one continuous scene; it pauses on other views.
- **Unparseable input** (`parseAnswer(...).ok === false`) is never an attempt: show `p.error` inline.
