# Torque — course outline and content rules (weeks 2–12)

Read `docs/SPEC.md` first (the look, the learning rules, Week 1). This file fixes the skill ids,
plates, prerequisites and mistake tags for weeks 2–12 so that every week can be built in parallel.
**Keep every id, plate, prerequisite and owned tag exactly as listed.** Titles and summaries may be
polished. The order within a week is the teaching order.

The course aims at two things at once: a strong **ALEKS PPL** placement at Columbus State (about
March 2027; 61–75 places into MATH 1149, 76+ into MATH 1151 Calculus I) and the math a first-year
Ohio State mechanical engineering student uses (ENGR 1181/1182, statics, MATLAB). Every problem is set
in Robiel's world: cars, engines, karts, bikes, robots, drones, 3D printers, LEGO, the home shop.

## Where things go

| What | Where |
|---|---|
| A week | `src/content/week<N>/`: `skills.ts`, `lessons/*.ts` + `lessons.ts`, `templates/*.ts` + `templates/index.ts`, `mistakes.ts`, `index.ts` exporting `WEEK<N>: WeekContent`, and `week<N>.test.ts` |
| Shared template kit | `src/content/shared/kit.ts` (import from here; never import another week's folder) |
| Shared quality bar | `src/content/shared/week-checks.ts`: your test file must call `describeWeek(WEEK<N>)` |
| Contracts | `src/types.ts` (read-only for week builders: write "Contract requests" in your report) |

`ContextId` (settings) for weeks 2–12: `robot car bike lego drill printer engine arm kart drone shop truck race`.
Each skill's templates together cover at least two settings; aim for three or more.

## Answer kinds you can use

`number` (with `tolerance` for rounded answers: use `decimalAnswer(value, places, unit, placeholder)`),
`fraction`, `ratio`, `choice` (`choiceAnswer([...], correctIndex)`: buttons, 3–4 options, each wrong
option the result of a real misconception so the pick can be diagnosed with `isChoice(i)`), `pair`
(`pairAnswer(x, y)`: points, solutions of a system), `set` (`setAnswer([..])`: the two solutions of a
quadratic), and `number` with `requireSci` (`sciAnswer(value)`). The parser already accepts
`4.5 × 10^3`, `4.5e3`, `√52`, `2√13`, `π/4`, `3π/2`, negatives, `(2, 5)`, `x = 2, y = 5`,
`x = -3 or x = 4`. Prefer typed answers; use `choice` for "which formula/which step/which is
bigger" questions and for rearranged formulas, where a typed symbolic answer can't be checked.

For guided steps and final answers that are rounded (trig, roots, conversions), say how to round in
the prompt ("to the nearest tenth") and set the tolerance to half a unit of that place.

## Figures you can use

All existing Week 1 figures plus (see `FigureSpec` in `src/types.ts`): `fraction-bars`,
`number-line`, `coord-plane` (with `plots`: line, vline, segment, polyline, quadratic, exp, shade;
points; slope triangle), `right-triangle` (skins: plain, ramp, ladder, arm), `circle` (wheel, roll),
`cylinder` (bore/stroke), `unit-chain`, `balance`, `vector`, `powers-of-ten`, `table`,
`similar-triangles`, `crank`, `percent-bar`. **Figure labels are plain text** (unicode is fine:
`√ ² ³ θ ° π · × − ≤ ≥`), never `$…$`. A problem's figure must never show the answer; set
`figureCaption` on `Built` when the default caption ("Fig. 1 · Number line") is too vague.

## Quality bar (same as Week 1)

- Lesson format: picture → why it works (2–5 short blocks, the theory, so it transfers) → worked
  example where **every step has a "why?"** and a sense check → guided try-it (seed 0 of a template)
  → engineer's corner (about a 3-minute read tying it to a real machine) → sources.
- The worked example's numbers differ from the try-it (seed 0) problem.
- Templates: seeds 0–9 hand-picked (friendly first, trickier later), seeds ≥ 10 random but
  realistic (real gear sizes, real tire sizes, real engine numbers). Deterministic.
- `diagnose()` names real misconceptions with specific, kind feedback that points at the step that
  went wrong and never gives the answer away ("You multiplied by 12, but there are 12 inches in a
  foot, so going from inches to feet the number should get smaller…"). Tag each with the closest tag.
- Hints: rung 1 big idea (with a figure where it helps), rung 2 the first step only, rung 3 a
  similar problem with different numbers **and a different answer**, rung 4 the full solution.
- Guided steps (1–4) walk the method; the last step's answer is the final answer.
- Copy: plain, warm, direct, sentence case, "you". No exclamation-mark spam, no emojis.
- Sources at the bottom of each lesson: OpenStax books (all CC BY 4.0 or CC BY-NC-SA 4.0; check the
  book page): *Prealgebra 2e*, *Elementary Algebra 2e*, *Intermediate Algebra 2e*,
  *College Algebra 2e*, *Algebra and Trigonometry 2e*, *Precalculus 2e*; Ohio State's Ximera
  (`https://ximera.osu.edu`). Write fresh explanations; never copy text.
- Set `aleks` on every skill (weights below) and mark templates `calculator: true` where ALEKS
  would show its on-screen calculator (trig values, roots to a decimal, long decimals).
- Tests: `describeWeek(WEEK<N>)` plus your own: each seed-0 problem, the main misconception of each
  template diagnosed with the right tag, choice options each diagnosed, rounding tolerances.

## Owned mistake tags

Each week writes the notebook entry (`MistakeInfo`: name, one-liner, a one-minute fix with a
picture where useful) for the tags it introduces. Any week may *use* any tag.

| Week | Tags it writes |
|---|---|
| 2 | `across-add`, `mixed-number`, `no-flip-divide`, `decimal-place` |
| 3 | `proportion-setup`, `percent-base`, `percent-as-whole` |
| 4 | `conversion-flipped`, `missed-conversion`, `squared-units` |
| 5 | `sign-error`, `order-of-operations`, `distribution`, `inverse-operation` |
| 6 | `slope-flipped`, `slope-sign`, `intercept` |
| 7 | `exponent-rule`, `negative-exponent`, `sci-form` |
| 8 | `added-sides`, `forgot-root`, `radius-diameter` |
| 9 | `trig-ratio`, `angle-mode`, `inverse-trig` |
| 10 | `swapped-xy` |
| 11 | `inequality-flip`, `partial-solution` |
| 12 | `factor-sign`, `growth-decay` |

## The outline

Plates run on from Week 1: week N, skill k → `Pl. ((N−1)×6+k)`. `aleks`: 0 not on ALEKS · 1
touches it · 2 on it · 3 core.

### Build 02 · Fraction operations
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 07 | `w2.compare-fractions` | Comparing fractions | w1.simplify | 2 | common denominators; which wrench is bigger, 3/8 or 5/16; `fraction-bars` |
| Pl. 08 | `w2.add-fractions` | Adding and subtracting fractions | w2.compare-fractions | 3 | spacer stacks, trimming a rod; tag across-add |
| Pl. 09 | `w2.mixed-numbers` | Mixed numbers | w2.add-fractions | 2 | bolt and board lengths like 2 3/4 in, borrowing; tag mixed-number |
| Pl. 10 | `w2.multiply-fractions` | Multiplying fractions and mixed numbers | w1.multiply-fraction, w2.mixed-numbers | 3 | 2/3 of a 3/4 tank, scaling a part |
| Pl. 11 | `w2.divide-fractions` | Dividing fractions | w2.multiply-fractions | 3 | how many 3/8 in washers make 3 in; tag no-flip-divide |
| Pl. 12 | `w2.decimals` | Fractions and decimals | w2.compare-fractions | 2 | 3/8 = 0.375, drill charts, tolerances ±0.005 in; tag decimal-place |

### Build 03 · Ratios, rates and percents
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 13 | `w3.unit-rate` | Unit rates | w1.ratio, w2.decimals | 2 | mpg, RPM per volt, price per foot |
| Pl. 14 | `w3.proportions` | Solving proportions | w3.unit-rate, w2.multiply-fractions | 3 | fuel for a trip, cross multiplying; tag proportion-setup |
| Pl. 15 | `w3.scale` | Scale models and drawings | w3.proportions | 1 | 1:24 model car, 1/4 in = 1 ft blueprints |
| Pl. 16 | `w3.percent-of` | Percents | w2.decimals | 3 | percent of a number, finding the whole; tag percent-as-whole; `percent-bar` |
| Pl. 17 | `w3.percent-change` | Percent increase and decrease | w3.percent-of | 3 | horsepower gains, tire wear, price changes; tag percent-base |
| Pl. 18 | `w3.inverse-variation` | Direct and inverse variation | w3.proportions, w1.gear-speed | 1 | speed ∝ 1/teeth, time ∝ 1/speed |

### Build 04 · Units and conversions
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 19 | `w4.conversion-factors` | Conversion factors | w2.multiply-fractions, w3.unit-rate | 2 | fractions equal to one; pick the factor so units cancel; tag conversion-flipped |
| Pl. 20 | `w4.metric` | Metric units and prefixes | w2.decimals | 1 | mm, cm, m, km; g, kg; mL, L; moving the decimal |
| Pl. 21 | `w4.chain-conversion` | Chains of conversions | w4.conversion-factors | 2 | mph to ft/s, miles to inches; `unit-chain`; tag missed-conversion |
| Pl. 22 | `w4.rate-conversion` | Converting rates | w4.chain-conversion | 1 | RPM to rev/s, km/h ↔ mph, gal/h ↔ L/min |
| Pl. 23 | `w4.area-volume-units` | Squared and cubed units | w4.chain-conversion, w4.metric | 1 | in² to ft², cc to liters, cubic inches to liters (engine displacement); tag squared-units |
| Pl. 24 | `w4.estimation` | Estimating and sense checks | w4.chain-conversion | 1 | order of magnitude, rounding, is the answer reasonable (ENGR 1181 estimation) |

### Build 05 · Expressions and formulas
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 25 | `w5.negatives` | Negative numbers | w2.add-fractions | 3 | temperatures, torque direction, elevations; all four operations; `number-line`; tag sign-error |
| Pl. 26 | `w5.order-of-operations` | Order of operations | w5.negatives | 3 | brackets, exponents, fraction bars; tag order-of-operations |
| Pl. 27 | `w5.evaluate` | Plugging into formulas | w5.order-of-operations | 3 | P = IV, F = ma, d = rt, F = 9/5 C + 32 |
| Pl. 28 | `w5.like-terms` | Distributing and combining like terms | w5.order-of-operations | 3 | simplify 3(x + 4) − 2x; tag distribution |
| Pl. 29 | `w5.solve-linear` | Solving linear equations | w5.like-terms | 3 | one- and two-step, variables on both sides, with fractions; `balance`; tag inverse-operation |
| Pl. 30 | `w5.rearrange` | Rearranging formulas | w5.solve-linear, w5.evaluate | 3 | d = rt for t, V = IR for R, F = ma for a, C = 2πr for r (choice for the form, number for a value) |

### Build 06 · Lines and slope
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 31 | `w6.coordinates` | Points on a grid | w5.negatives | 2 | plotting and reading points, a 3D printer's X–Y; pair answers |
| Pl. 32 | `w6.slope` | Slope as rise over run | w6.coordinates | 3 | from two points or a graph, road grade (Robiel knows the two-point formula: go deeper); tags slope-flipped, slope-sign |
| Pl. 33 | `w6.slope-intercept` | y = mx + b | w6.slope, w5.evaluate | 3 | read m and b and what they mean (fuel left = 12 − 0.5h); tag intercept |
| Pl. 34 | `w6.line-equation` | Writing the equation of a line | w6.slope-intercept, w5.solve-linear | 3 | from slope and a point, from two points |
| Pl. 35 | `w6.parallel-perpendicular` | Parallel and perpendicular lines | w6.line-equation | 2 | equal slopes, negative reciprocals |
| Pl. 36 | `w6.linear-models` | Straight-line models | w6.line-equation | 2 | rate of change from a table, cost per mile, predicting |

### Build 07 · Exponents, roots and scientific notation
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 37 | `w7.exponent-rules` | Exponent rules | w5.order-of-operations | 3 | product, quotient, power rules; tag exponent-rule |
| Pl. 38 | `w7.zero-negative` | Zero and negative exponents | w7.exponent-rules | 3 | tag negative-exponent |
| Pl. 39 | `w7.sci-notation` | Scientific notation | w7.zero-negative, w2.decimals | 2 | 6.5 × 10³ RPM, a micron is 1 × 10⁻⁶ m; `powers-of-ten`; tag sci-form |
| Pl. 40 | `w7.sci-operations` | Multiplying and dividing in scientific notation | w7.sci-notation | 2 | |
| Pl. 41 | `w7.square-roots` | Square roots and simplifying radicals | w7.exponent-rules | 3 | √72 = 6√2, estimating √50 |
| Pl. 42 | `w7.engineering-prefixes` | Engineering notation and SI prefixes | w7.sci-notation, w4.metric | 1 | kilo, mega, milli, micro; 4.7 kΩ, 2.2 µF |

### Build 08 · Right triangles and circles
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 43 | `w8.pythagorean` | The Pythagorean theorem | w7.square-roots | 3 | finding the long side; `right-triangle`; tags added-sides, forgot-root |
| Pl. 44 | `w8.missing-leg` | Finding a missing leg | w8.pythagorean | 3 | ladder height, ramp rise |
| Pl. 45 | `w8.distance` | Distance between two points | w8.pythagorean, w6.coordinates | 2 | a robot or CNC tool moving from point to point |
| Pl. 46 | `w8.circles` | Circumference and area | w5.evaluate | 3 | wheel travel per turn, speed from RPM and tire size; `circle`; tag radius-diameter |
| Pl. 47 | `w8.volume` | Area and volume | w8.circles, w4.area-volume-units | 2 | cylinder displacement from bore and stroke; `cylinder` |
| Pl. 48 | `w8.similar-triangles` | Similar triangles and scale | w3.proportions, w8.pythagorean | 2 | levers, linkages, shadows |

### Build 09 · Right-triangle trig
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 49 | `w9.trig-ratios` | Sine, cosine and tangent | w8.pythagorean | 3 | naming opposite, adjacent, hypotenuse; SOH CAH TOA; tag trig-ratio |
| Pl. 50 | `w9.find-side` | Finding a side | w9.trig-ratios, w5.rearrange | 3 | calculator: true |
| Pl. 51 | `w9.find-angle` | Finding an angle | w9.find-side | 3 | inverse trig; calculator: true; tag inverse-trig |
| Pl. 52 | `w9.ramps-grades` | Ramps and road grades | w9.find-angle, w3.percent-of | 1 | angle vs percent grade, a kart ramp |
| Pl. 53 | `w9.components` | Force components | w9.find-side | 1 | Fx = F cos θ, Fy = F sin θ; `vector` |
| Pl. 54 | `w9.radians` | Degrees and radians | w9.trig-ratios, w8.circles | 2 | π rad = 180°, RPM to rad/s, arc length s = rθ; `crank`; tag angle-mode |

### Build 10 · Functions and graphs
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 55 | `w10.function-notation` | Function notation | w6.slope-intercept | 3 | f(x), tables, a torque curve T(rpm); tag swapped-xy |
| Pl. 56 | `w10.reading-graphs` | Reading graphs | w10.function-notation | 2 | output for an input, input for an output, highest point (dyno chart) |
| Pl. 57 | `w10.domain-range` | Domain and range | w10.reading-graphs | 3 | inputs that make sense: RPM from 0 to 7000 |
| Pl. 58 | `w10.transformations` | Shifting and stretching graphs | w10.domain-range | 2 | f(x) + k, f(x − h), a·f(x) |
| Pl. 59 | `w10.composition` | Combining functions | w10.function-notation | 2 | gearbox then axle: f(g(x)) |
| Pl. 60 | `w10.inverse-functions` | Inverse functions | w10.composition, w5.rearrange | 2 | undoing a conversion (°F back to °C) |

### Build 11 · Systems and inequalities
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 61 | `w11.inequalities` | Linear inequalities | w5.solve-linear | 3 | load limits; `number-line` with `ray`; tag inequality-flip |
| Pl. 62 | `w11.compound-abs` | Tolerances and absolute value | w11.inequalities | 2 | compound inequalities, \|d − 25.0\| ≤ 0.1 |
| Pl. 63 | `w11.systems-graphing` | Systems by graphing | w6.line-equation | 2 | where two lines meet: two karts, break-even; pair answers |
| Pl. 64 | `w11.systems-substitution` | Solving systems by substitution | w11.systems-graphing, w5.solve-linear | 3 | tag partial-solution |
| Pl. 65 | `w11.systems-elimination` | Solving systems by elimination | w11.systems-substitution | 3 | |
| Pl. 66 | `w11.systems-models` | Systems in the real world | w11.systems-elimination | 2 | mixtures, two-speed trips, comparing plans |

### Build 12 · Quadratics and the bridge to precalculus
| Plate | id | Title | Prereqs | aleks | Notes |
|---|---|---|---|---|---|
| Pl. 67 | `w12.polynomials` | Multiplying polynomials | w5.like-terms, w7.exponent-rules | 3 | binomials, area models |
| Pl. 68 | `w12.factoring` | Factoring | w12.polynomials | 3 | GCF, x² + bx + c, difference of squares; tag factor-sign |
| Pl. 69 | `w12.quadratic-equations` | Solving quadratics | w12.factoring, w7.square-roots | 3 | factoring, square roots, the quadratic formula; set answers |
| Pl. 70 | `w12.parabolas` | Parabolas | w12.quadratic-equations, w10.transformations | 2 | vertex, intercepts, the highest point of a launched part |
| Pl. 71 | `w12.exponential` | Exponential growth and decay | w7.zero-negative, w3.percent-change | 3 | battery discharge, depreciation; tag growth-decay |
| Pl. 72 | `w12.logarithms` | Logarithms | w12.exponential | 3 | undoing exponents, decibels, "how long until" |
