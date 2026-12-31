# STAVKA — M1: the field lattice

The M1 slice replaces the hex grid as the engine of resolution with a **field lattice**: a per-scenario-resolution grid of terrain cells (default 4×4 per hex step) carrying composition weights, elevation, battle damage and trench capital. Hexes survive as a **player aid** — the legend, the orders' addressing vocabulary, the reports. As built, only the substrate has landed so far: cover and march speed still read the hex legend, and contact, morale and victory remain same-hex, until each consumer swaps onto the lattice (M1.1–M1.6, the design plan's build order). It was built by copying M0 whole (all 210 of its tests still pass, unchanged) and swapping the substrate underneath. The M0 tree is not carried in this repository — this slice is self-contained — and the M0-era mechanics remain documented here and in the spec.

What M1.0 adds, concretely:

- **`src/core/field.ts`** — the lattice. Scenarios paint it in two layers: every hex paints its base recipe (the M0 legend mapped to composition weights), then `map.layers` paint discs and strips of base material at a weight (a plain becomes a forest, a little at a time; sums stay exactly 1000 permille per cell). Four scalar integrals come out — `fieldSpeedPermille`, `fieldCoverPermille`, `fieldSightPermille`, `fieldRangePermille` — one per material effect, each a weighted mean over the cell's effective composition.
- **Transformation, not destruction** — battle damage (written from M1.3's fire model on) converts base material into its broken counterpart: open → crater, forest → blowdown, urban → rubble. The broken materials carry their own scalars, and rubble covers *better* than standing urban (1300 vs 1150 permille — the Stalingrad lesson). Scenario data may paint base materials only; validation refuses a layer that tries to paint rubble, blowdown or crater directly.
- **Per-scenario lattice resolution** — `latticeCellsPerHex`, default 4, tested at 3 and 8. All geometry compares squared distances in integers; the strip test multiplies through in whole metres to stay inside 2^53.
- **Continuous positions** — every element carries `xmm`/`ymm`, stamped from the march machinery each sub-step (`stampPositions`). M1.1 inverts the dependency: position becomes primary state and the hex becomes an address derived from it.
- **Belligerents** — a data table (`BELLIGERENTS` in types.ts): nation, alignment, playable. The player may command any Allied nation and no Axis nation, ever; `validateScenario` refuses a scenario that hands an unplayable nation the player directive. New Allied nations are rows, not code.
- **The checksum sees the field** — composition, elevation, damage and trench stocks of every cell hash into the world checksum, as do the continuous positions.

The combat, morale, orders, march and victory rules are byte-for-byte M0 (see that tree's README for the full map of the machine). M1.1–M1.6 rebuild contact, fire, entrenching and the player views on top of the lattice.

It was built against the locked decisions A1–A14 and the researched norms table. The inputs, alongside this file in `docs/`: the [spec](v1-spec-infantry-on-a-grid.md), the [norms table](norms-v1.ts) and the [research dossier](norms-research-dossier.md). Where a decision differs from the text the spec assumed, M0 follows the decision; the list is near the end.

## Quick start

Requires Node 24 or later. Node runs the TypeScript sources directly; there is no build step, so the sources use only erasable syntax.

```
npm install          # TypeScript and @types/node, used by the type check only
npm test             # 235 tests (210 ported from M0 + 25 field-lattice pins)
npm run typecheck    # tsc --noEmit
npm run demo         # fights "The Village", checks determinism and replay, writes out/
npm run pack         # fights the twelve-battle scenario pack and the doctrine experiment, writes out/pack/
```

Three more commands reproduce every number quoted below:

- `npm run facts` derives the constants, durations and ratios from the engine and writes `out/facts.json`, among them what one labour-hour of a marching man delivers (`marchFactory`).
- `npm run probe:calibration` measures how the combat factory behaves in set-piece duels and assaults.
- `npm run probe:tick` runs the same situations with ticks from 30 to 600 seconds.

`node src/run/smoke.ts` prints a compact timeline of the demo with the opening orders only.

## Layout

| Path | Contents |
|---|---|
| `src/core/field.ts` | The field lattice (M1): painting, transformation, the four terrain scalar integrals, continuous positions |
| `src/core/step.ts` | The reducer: `step`, and the labour, supply, recovery, victory and report phases |
| `src/core/factory.ts` | The universal resolution mechanic: crewing, issue, output, and the labour budget each element divides between marching and fighting |
| `src/core/combat.ts` | The combat factory: clusters, weapons served, casualties, suppression, yielding a hex |
| `src/core/orders.ts` | Order runners and what a delivered order does |
| `src/core/movement.ts` | The march factory: hex-to-hex movement with time-exact progress, built on `factory.ts` |
| `src/core/hex.ts` | The grid: neighbours, distance, breadth-first paths, map edges |
| `src/core/world.ts` | Scenario validation, world build, the soldier roster, resistance and effectiveness |
| `src/core/types.ts` | Scenario, world, order and event types |
| `src/core/int.ts`, `rng.ts`, `checksum.ts`, `driver.ts` | Fixed-point division, the stateless RNG, the world checksum, replay helpers |
| `src/data/normsTable.ts` | The researched table: sources, all candidates, selected values |
| `src/data/norms.ts` | Resolves the table into integer constants; holds the `DESIGN` rules |
| `src/scenarios/village.ts` | "The Village": map, forces, objectives, opening orders |
| `src/scenarios/pack.ts` | The scenario pack: twelve battles, the doctrine experiment, the companion scenario |
| `src/run/harness.ts` | Runs a scenario with a policy; replays an order log. Holds no simulation state |
| `src/run/script.ts` | The demo's scripted commander |
| `src/run/commander.ts` | The pack commander: `take` / `breakout` / `hunt` / `probe` intents, read off the victory kind |
| `src/run/demo.ts`, `report.ts`, `calibration.ts`, `smoke.ts`, `pack.ts` | The demo runner, the report renderer, the calibration dump, a quick timeline, the pack runner |
| `scripts/` | The probes and the facts script (the map-symbol visualizer lives in `scripts/visualizer/`) |
| `tests/` | 17 files, 235 tests (210 from M0, 25 pinning the field lattice) |
| `out/` | Written by `npm run demo`, `npm run facts` and `npm run pack` |

`out/` holds the staff report (`village-report.md`), the order log (`village-orders.json`), every event (`village-events.json`), the checksum series of the run, its replay and a separate process (`village-checksums.json`), the resolved constants with their provenance (`calibration.json`) and the derived numbers (`facts.json`).

## The reducer

`step(world, orders)` in `src/core/step.ts` is the only entry point that changes the world. It always advances exactly one scenario tick.

```
submit the orders
repeat in sub-steps of at most 60 s, with now = the clock at the start of the sub-step:
  arrivalsPhase   reinforcements whose clock has come march on
  ordersPhase     runners walk, deliver, or are intercepted
  enemyPhase      the Wehrmacht plan fires the steps that are due
  retryYields     a pinned or cut-off withdrawal looks again for a way out
  labourPhase     every element's heads are divided between marching and fighting for this sub-step
  movementPhase   the march factory: elements walk their routes
  stampPositions  the continuous positions follow the march machinery (M1.1 makes them primary)
  combatPhase     the combat factory: one pass in every hex that holds both sides
  recoveryPhase   suppression decays, once per whole simulated minute; rally check
  moralePhase     morale decay, then the hazard minutes the sub-step completes spawn and spread
  checkSurrender  a routing unit overrun in place with no way out is captured
  victoryPhase    the objective hold is counted for this sub-step
  stop early if the scenario is over
supply    on its cadence: rations and water are consumed
report    on its cadence: a situation row per element
advance the clock; TimeExpired when the duration is reached
```

**Why sub-steps.** The tick is scenario data (A3), and the formulas must not care what it is. If orders, movement, fire and recovery ran once per tick, the tick would be part of the model. The last section of `npm run probe:tick` runs them that way at a 600 s tick, by lifting the ceiling: the suppression of the equal duel then comes out about 5 % lower at every sampled hour (32.43 instead of 34.17 man-equivalents at 4 h), because a whole tick of fire is laid down before any of it decays. Everything continuous therefore runs in sub-steps of at most 60 s (`DESIGN.combatSubstepMaxS`). For every tick of 60 s or more the sub-steps are the same, so given the same orders at the same clocks the whole battle state is bit-identical: a test replays the demo's order log at ticks of 60, 120, 300 and 600 s and finds every element field (the rations and water drawn on the supply cadence excepted), every soldier's status and every event equal. The one thing that still depends on the tick is the scripted commander, which issues its orders at tick boundaries. Only supply and reports run on a cadence counted in ticks, and they receive the time elapsed since their last run.

**Event clocks.** An event inside a sub-step carries the sub-step's start clock. Events that complete a period carry its end: victory, each turn held, the report, and the exhaustion of rations or water. One consequence: an order can be recorded up to one sub-step before its exact arrival time.

**Movement is time-exact.** Speed is the output of the march factory below, re-evaluated every sub-step from the labour plan. Progress toward the next hex is kept in millimetres:

```
progress = banked + floor(speed × (clock − legStartClock) / 3600)
```

`banked` is frozen whenever the speed changes (a new order, contact, suppression, a change in the labour split), so a unit has walked the same distance at a given clock whatever the tick. The plan is made once per sub-step, before movement and combat, and both read it: a head never marches and fires in the same sub-step.

## Tick adaptability, measured

`npm run probe:tick` changes only the tick.

| Situation | Ticks 60, 120, 300, 600 s | Tick 30 s |
|---|---|---|
| Suppression of an equal duel in the open, almost without casualties, at 1 / 2 / 4 / 6 / 10 h | 18.23 / 27.34 / 34.17 / 26.31 / 21.81 man-equivalents of 110, identical | identical |
| Losses of a two-hour equal duel, 40 seeds | mean 5.97 per fight (sd 2.01), identical | 6.13 (sd 2.25) |
| Two companies against one in a village, six seeds: hour the defence yields | 5.05, 4.48, 5.12, 4.13, 4.07, 4.22, identical | 5.29, 4.49, 6.09, 5.09, 4.76, 5.09 |
| One company walking three hexes (exact 1169.1 s) | hex entered at 1200 s | 1170 s |
| An order reaching a unit two hexes from the map edge (exact 779.4 s) | delivered at 720 s | 750 s |
| The demo replayed from one order log: every element field, every soldier's status, every event | identical at 60, 120, 300 and 600 s | not compared |
| The demo fought by the scripted commander: victory clock, losses RKKA / Wehrmacht | 6.48 h at 60 s, 6.50 h at 120, 300 and 600 s, losses 0 / 13 and 7 orders at all four | RKKA wins, 6.45 h, 0 / 16 |

The commander is also victorious at a 15 s tick (6.35 h, losses 0 / 18). With the order log fixed, the simulation does not change with the tick; the scripted commander does, because it looks at the map only at tick boundaries. It can delay an order, not only send it. After the assault fix (a unit whose route ends in the enemy's hex now closes with half its heads like any other assault) the commander's timing no longer changes the outcome even at a 600 s tick: the village is taken at 6.50 h with the reference losses, because the three assaults no longer depend on one company arriving in a particular sub-step. That is the timing of the script, not a property of the simulation.

The position in the movement row is sampled at tick ends, so it reads up to one tick late. The order row is the event-clock rule above: delivery is recorded at the start of the sub-step in which the runner arrives.

## What is modelled

| Decision | In M0 | Where |
|---|---|---|
| Spec §1, decision 2: everything is a Process | The combat factory and the march factory resolve through the same functions; an element's heads are one labour budget per sub-step | `factory.ts`, `combat.ts`, `movement.ts` |
| A1 Hexes | Pointy-top hexes, odd rows shifted east, 250 m edge, 433,013 mm from centre to centres | `hex.ts` |
| A2 Contact in the same hex | A cluster is a hex with men of both sides. No fire is exchanged before that. A hex the enemy holds is not crossed: an attacker closes to the line of contact and fights | `combat.ts`, `movement.ts` |
| A3 Scenario-chosen tick | The tick is scenario data. Sub-steps of at most 60 s; movement keeps exact progress | `step.ts`, `movement.ts` |
| A4 Cluster resolution | Each element has an expected number of casualties it inflicts per labour-hour and a resistance per labour-hour | `combat.ts`, `world.ts` |
| A5 One outcome | A soldier is present or a casualty. Doctors and border units are not modelled; morale is a unit-level state, not a per-soldier outcome (morale.ts) | `types.ts` |
| A6 Suppression | A global cut in labour quality, aimed fire and marching alike. At zero effectiveness a unit yields its hex | `combat.ts`, `movement.ts`, `step.ts` |
| A7 Carried load only | Stocks sit on the element. No resupply, no depots | `world.ts`, `combat.ts` |
| A8 Order latency | A runner walks from the player's map edge at foot speed; enemy troops in the way intercept it | `orders.ts` |
| A9 No fog of war | The whole world is readable | — |
| A10 Integer determinism | Fixed point, stateless hash RNG, structure of arrays, a static discipline test | `int.ts`, `rng.ts`, `discipline.test.ts` |
| A11 Every soldier a record | Casualties are drawn soldier by soldier | `world.ts`, `combat.ts` |
| A12 Victory | Occupy every objective hex for N consecutive turns | `step.ts` |
| A13 Norms as data | Every constant has its provenance and keeps all candidates | `src/data/` |
| A14 Process fallback | Below 25 % of the rifle-calibre need the process becomes meleeAssault | `combat.ts` |

## Formulas

**The labour budget.** An element has so many heads present, and they are one budget for everything it does. Once per sub-step, before anything moves or fires, `planLabour` in `src/core/factory.ts` divides them, and the march and the fire both read that one plan:

```
withdrawing                             every head is leaving:       march with all, fire with none
out of contact, under a move order      nobody to fight:             march with all, fire with none
holding, or nothing left to walk        nothing to walk:             fire with all
in contact, under a move order,         half close, half are the fire base:
short of the line of contact            march with contactMarchPct (50 %), fire with the rest
in contact, at the line of contact      the closing is blocked:      fire with all
in contact, told to retreat, with       the ordered fighting retreat (the fightingRetreat
a way out (the doctrine)                doctrine): march with retreatMarchPct (50 %), fire
                                        with the rest; not capped by the line of contact
in contact, told to retreat, the        the way out is gone:         fire with all
way out held by the enemy
```

**The march factory.** Marching is labour too. A man produces distance with the same labour quality with which he aims, and the march is resolved by the same four steps as fire, in the same functions. The element's speed is the march's output divided by the heads present, because the march work carries everyone:

```
served     min(capital, heads offered / crew)   on foot a man is his own capital: one per head, no crew
issued     min(need, stock)                     the march consumes no stock in M0
norm       4 km/h (BU-42, paragraph 816) × the terrain share of the hex being entered:
           open, road and bridge 100 %, village and trench 70 %, forest 60 %, hill 80 %,
           ford 50 %, marsh 40 %; a withdrawal at 75 % of the 4 km/h alone
per man    norm × load fraction                 the distance one labour-hour moves one man under that weight
output     served × per man × labour quality    man-millimetres per hour
advance    output / heads present               the element's speed
```

Labour quality is 1 − suppression / strength, the number that already scaled the element's aimed fire. With 20 of 110 men pinned a company marches at 3.2 km/h instead of 4. A hex is entered when the progress reaches 433,013 mm: 389.71 s at full quality in the open, 649.5 s in forest. A stream hex cannot be entered; a bridge hex can.

**Closing in contact.** An element that shares a hex with the enemy and is not holding splits its heads. Half close and half fire, and since the march work of half the heads carries the whole element, it closes at 2 km/h on open ground, 1.6 km/h with a fifth of its men pinned. The weapons are crewed in priority order, so the 55 heads that stay to fire serve all 12 DP, all 16 PPSh and 15 rifles: 92 % of the company's volume of fire. The closing ends at the line of contact, half a hex into the hex the enemy holds, after 389.7 s at full quality on open ground. From there the hex cannot be crossed (A2) and every head fights until the enemy leaves or breaks. The half hex already closed is kept: once the hex is clear the element needs 194.9 s more at full quality in the open, instead of starting the hex from its edge.

**A withdrawal** is flight, not organised labour. Every head is leaving, so a withdrawing element fires with nobody. It moves at 75 % of the BU-42 figure on its raw heads, whatever the ground: its labour quality is zero by definition, and a march cut by that quality would never move.

**The ordered fighting retreat** is the closing rule run in reverse, and it is a doctrine: scenario data per force (`doctrine: ['fightingRetreat']`), the first of a class of standing rules that change what an order means. A doctrined force can be told to retreat; while the element is in contact it marches out with 50 % of its heads (`retreatMarchPct`) while the rest remain its fire base — same priority crewing, so 92 % of the volume — and the march is not capped by the line of contact, so the withdrawal finishes its leg and leaves the hex. At full effectiveness on open ground that is 2 km/h: slower than flight (3 km/h), but firing all the way. A force not trained in the doctrine cannot disengage by order at all — a retreat order is refused with `not-trained-fighting-retreat`, and the unit holds until it wins or breaks. If the retreating element's effectiveness reaches zero it yields like any other: the doctrine's value is that it is a way to leave *before* that happens. Measured across the effectiveness ladder (SCENARIOS.md, "The Fighting Retreat"): 14 minutes to leave a contact hex at full effectiveness, 53 at 20 %, against one Zug, never breaking.

**What the march does not consume yet.** The march has the same steps as every other process, so each input that is not modelled has a fixed place to enter when its slice comes. The spec's process catalog (§6) already gives the march its output, distance progressed, and fatigue as its side-effect.

| Input or effect | In M0 | Where it enters |
|---|---|---|
| Calories | The march consumes no stock. Rations are drawn on the supply cadence, the same for a man on the road and a man standing still | The issue step: a need in kcal per labour-hour of march, a marching man eating more than a man standing still, met from the element's rations through the same `issue()` that feeds a gun from its ammunition |
| Weight carried | Every man carries the normative load: `loadFractionX1E6()` is 1 | Per man: the distance one labour-hour moves is the norm times the load fraction. More stuff slows the men. The norms table holds the other end of that line: BU-42 gives 5 km/h when the soldiers' load is lightened (`INF_MARCH_LIGHTENED_KMH`), against 4 km/h |
| Horses, carts, trucks | None. On foot a man is his own capital | Crewing: a cart or a lorry is capital with a crew and a norm of its own, served through the same `crewed()` as a machine gun |
| Fatigue | Not modelled | Labour quality: a tired head delivers less of everything, aimed fire and distance alike, the way a pinned head does now |

**Resistance** is terrain times posture, in permille: open, road, bridge, marsh and ford 1000, forest and village 1150, hill 1250, trench 1700; moving (moving, retreating or yielding) 1000, holding 1200. A unit fighting as meleeAssault divides its own resistance by 1.5.

**The combat factory**, once per sub-step, in every hex that holds both sides:

```
heads           those the labour plan leaves to the fire: every head, unless the element is closing or withdrawing
served          crew-served weapons first: LMG (2 men each), HMG (2 men), then SMG, then rifles, out of those heads
need            served × rounds per contact hour × dt          per ammunition pool, remainder carried
got             min(need, stock)
volume          got from the rifle-calibre pool, or 10 % of the need in melee
                + got from the pistol-calibre pool
skill           mean marksmanship of the men present / 50
labour quality  1 − suppression / strength
suppression     += volume × SPR × share / resistance           man-equivalents
expected hits    volume × CPR × skill × labour quality × share / resistance
```

`share` is the target's share of the men its side has in the hex. Each present soldier of the target is then given the probability `expected hits / men present`, capped at 50 % per sub-step, and a draw is taken from the hash of seed, sub-step clock, soldier index and salt.

**Strength and effectiveness.** Strength is the number of men present. Effectiveness is strength minus suppression. Reports show suppression as a share of strength and effectiveness as its complement.

**Orders.** A submitted order starts a runner at the hex of the player's map edge nearest to the unit, unless the unit stands there, in which case the order applies at once. The runner walks at 4 km/h, around hexes the enemy occupies when a way around exists. If enemy troops separate the runner from the unit, the runner is intercepted on entering their hex and the order is lost; the player sees which units intercepted it. A unit with no route at all is reported as unreachable. On arrival the order is read from the unit's position at that moment: a move follows the adjacent, passable stretch of its route and reports where the route breaks off. A combat-ineffective unit refuses movement.

**Yield and rally.** When an element's effectiveness reaches zero it becomes combat-ineffective: it produces no output and burns no ammunition. It withdraws one hex toward its rally point, avoiding hexes the enemy holds. With no way out it stays pinned and looks again every sub-step. It is effective again once half its men can act.

## Suppression dynamics

Suppression is laid down by the volume of fire, not by the firer's aim: suppressive fire is area fire. Casualties need aim, so they are scaled by marksmanship and labour quality. Without this rule two units pin each other to a fixed share and a hex never changes hands.

Recovery removes, once per simulated minute, a share of

```
basis = min(suppressed, max(effectiveness, strength / 4))
```

with a one-hour half-life: 0.011486 of the basis per minute. Up to half strength the basis is the suppression itself and recovery follows the half-life. Past half strength the basis is the remaining effectiveness, which shrinks as suppression grows, so recovery falls behind the fire and the element collapses. A unit already at zero effectiveness recovers from a floor of a quarter of its strength. A fully pinned company is back at half strength, and so effective again, after 147 minutes: 87 on the floor, then 60 while the remaining effectiveness doubles from a quarter to half (`pinnedUnitRally` in `out/facts.json`).

Where fire and recovery balance is set by the ratio of the fire received to the reference volume, divided by the target's resistance:

| Situation | Suppression settles at |
|---|---:|
| Equal duel in the open, both moving | 40 % of strength |
| Equal duel in the open, holding | 33.3 % |
| Equal duel in forest or village, holding | 29.0 % |
| Two companies against one, in a village, holding | 58 % |
| Three companies against one, in the open | 120 % |

The balance points above 50 % are past the tipping point, which is what lets a two-to-one assault in cover drive a defence out.

## Calibration

The combat constants come from the reference company, the ammunition norms, the Dupuy loss rates and the design choices named in the last column. `npm run facts` derives the derived lines from the engine's own constants.

| Quantity | Value | From |
|---|---|---|
| Reference company | 110 men: 82 rifle carriers, 16 PPSh, 12 DP | Spec and `ISAEV_COMPANY` (secondary) |
| Rifles it can serve | 70: the 12 DP assistants are crewing | derived |
| Fire volume | 2134.4 rounds per contact hour, 19.4 per man-hour | derived |
| Rifle, DP, Maxim rounds per intense day | 30, 937, 1875 | GAU tables (primary) |
| PPSh rounds per intense day | 500 | design |
| Contact hours per intense day | 10 | design |
| Target loss rate | 21.6 % per day ÷ 10 h = 2.16 % per contact hour | Dupuy QJM small-unit ceiling (snippet) |
| Casualties per round | 0.001113, one casualty per 898.5 rounds | derived |
| Settled suppression of an equal duel | 40 % of strength | design |
| Man-equivalents suppressed per round | 0.014288, 70 rounds per man-equivalent | derived |
| Recovery half-life | 1 h, 0.011486 per minute | design |
| Carried per weapon | rifle 120 rounds, PPSh 3 × 71, DP 6 × 47, HMG 1500 | snippet, design, design, design |
| March norm | 4 km per labour-hour at the normative load; village 70 % of it, forest 60 % | BU-42 paragraph 816 (primary) |
| Labour split in contact | 50 % of the heads close, up to half a hex into the enemy's hex; the other half keeps 92 % of the volume of fire | design; derived |

Of the 17 norms the engine reads, 4 are primary, 2 secondary, 3 snippet, 1 derived and 7 design. `out/calibration.json` lists each with its status and candidates, and the design rules, the two contact rules among them.

**Where this sits between the Dupuy brackets.** The table records two Dupuy figures, both from search snippets rather than opened pages: division engagements cost 1–3 % a day, and the defender's maximum at under 2,000 men is 21.6 % a day. M0 is calibrated at the ceiling, expressed per contact hour, on the reasoning that a unit only fights while it shares a hex with the enemy, which is the intense part of a day. Measured, a same-hex duel costs 1.53 % of strength in its first hour and 8.2–14.5 % per side over ten hours of continuous combat. A day with one to three hours of close contact would therefore fall near the division average. This is the intended placement, not a validation.

**The knob that matters most.** If the division average were taken instead, spread over the same ten contact hours (0.2 % per contact hour), a duel would cost about a tenth as much. The choice between the two is the open calibration question.

### Measured behaviour

Reference companies of 110 men, tick 60 s, from `npm run probe:calibration` and `npm run facts`.

| Situation | Result |
|---|---|
| Equal duel in the open, both moving | 21.8 man-equivalents suppressed at 1 h, 40.7 at 4 h, 27.0 at 10 h. 14 and 13 lost at 10 h |
| Ten-hour losses per side, six seeds | 8.2–14.5 % of strength |
| Suppression at 4 h, holding | open 34.0, forest 29.5, village 29.5 |
| Two companies against one in a village | The defence yields after 4.07–5.12 h, having lost 13–18 men (11.8–16.4 %). The attackers lose 2–6 in total. The defender is effective again 163–176 min after yielding |
| One company against one in a village | Never yields. 7–14 lost per side in 10 h, 6.4–12.7 % of strength |
| Three companies against one in the open | Yields after 1.78–1.90 h. Defender 9–13 lost, attackers 0–2 |
| Calibration smoke test: 100 seeds, one hour, both holding in the open | 337 losses over 200 company-hours: 1.685 men per company-hour |

The smoke test is the fourth acceptance item of the spec. Its expectation with no suppression is 1.98 men per company-hour for a unit that holds (2.16 % divided by the posture resistance of 1.2). The measured 1.685 is 85 % of that, inside the spec's ±25 %. The engine's own expectation once suppression is included is 360.4 losses; the measured 337 is 94 % of it.

## The scripted battle

"The Village": a 5 × 5 map of 250 m hexes. A Soviet rifle battalion of 358 men (three companies and a headquarters) enters from the west and must hold the three village hexes for two turns. A German force of 130 men in three groups, one of them with two heavy machine guns, holds the village. A stream can only be crossed at the bridge. 488 soldiers in all, 8 simulated hours, tick 60 s, seed 421942.

The commander is `commanderIntent` in `src/run/script.ts`: it sends the opening orders, then sends the nearest idle company to any objective hex that no friendly unit holds or is on its way to.

| | |
|---|---|
| Outcome | RKKA (the player) victory at T+6h29, after 389 ticks |
| Irrecoverable losses | RKKA 0, Wehrmacht 13 |
| Final checksum | `7971f17f91e4b813` |
| Replay from the order log, 7 orders | `7971f17f91e4b813`, all checkpoints identical |
| A separate process | `7971f17f91e4b813` |

(The checksum moved from `02425e069d5cde34` and the victory from T+6h27 when the assault fix landed: a unit whose route *ends* in the enemy's hex used to fight with everyone from the moment it stepped in, while a unit passing through closed with half its heads. That contradicted the labour-split rule, so both close now — see `test/pack-engine.test.ts`. The Wehrmacht's losses did not change: 13. It moved again in M1.0, when the field lattice and the continuous positions entered the hash: `cdbbdd3b9b4ad2d6` became `7971f17f91e4b813`, the outcome unchanged.)

How it unfolds:

- T+0h22. 1st and 2nd Rifle Companies close with 1. Zug at the crossroads. Each gives half its heads to closing and half to fire — the assault fix closed the old gap between a route that ends in the enemy's hex and one that runs on through it. At T+1h06 1. Zug is combat-ineffective, having lost 3 men, and withdraws south to hex 18. It loses a fourth man on the way out.
- T+1h20. 2nd and 3rd Rifle Companies reach the east end of the village, each with half a hex of the crossroads already behind it. 2. Zug yields at T+2h17 after losing 1 man, and both companies catch high morale off the won fight at T+2h26.
- T+2h31. Both companies turn north. 3. Zug yields the north village at T+3h29 after losing 8.
- T+4h20. 2nd Rifle Company walks into the hex 3. Zug withdrew to, and 3. Zug withdraws again.
- T+5h29 and T+6h29. The first and second turns of holding all three objectives. Victory.

In all, 2nd and 3rd Rifle Companies each spend 17 minutes closing with 55 heads while the other 55 fire. 1. Zug and 2. Zug are effective again at T+3h10 and T+3h50. 3. Zug is still 82 % suppressed when the battle ends.

The player's losses are zero because nothing fires at a unit until it shares a hex with the enemy. That is the first limitation below.

## Morale — a social contagion (morale-research-dossier.md)

The threshold-yield system is replaced. Every element is **nominal** by default (not happy — there is a war on — but not debilitated). Three states overlay that, each a unit-level condition with a labour-quality multiplier and a half-life:

- **high** (+15 % quality, half-life 60 min): the residue of a won fight.
- **low** (−25 %, 180 min): the residue of a lost one; the longest-lived, the chronic residue of a bad engagement.
- **routing** (0 quality, 10 min): out of control — runs from the nearest threat toward its own ground at flight speed, fires with nobody, takes no orders, and recovers when the state decays (the Order 227 ledger: 93 % of the men its blocking detachments detained went straight back to their units — a rout ends with the unit back in hand, not in a hospital). A routing unit overrun in place with every exit held **surrenders**: POWs are pinned for M0, captured = destroyed.

States spawn from material conditions only — enemy contact and cumulative losses (the hazard rises steeply past the Dupuy 40 % breakpoint), a lost engagement, isolation — and spread as **complex contagion**: a small per-minute chance per affected adjacent friendly unit, multiplied ×3 for a receiver with no friendly neighbour (the Shils-Janowitz isolated squad) and halved per adjacent friendly unit. Quarantelli's finding is the design's spine: panic is rare, needs a hope of escape (a unit with every exit held cannot rout — it stands and fights or surrenders), and spectators do not catch it. The pack's morale-line experiment (out/pack/summary.md) measured it: 21 routs across 20 collapse-geometry seeds, zero contagion events between the supported neighbours.

Later spawners — rations, rotation, mail, the propaganda factory — hook the same hazard table; the dossier names them and the historiography behind the radio channel.

## The scenario pack

Twelve more battles pull the engine out of the clean 1-v-1-on-even-ground shape: narrow fronts with reserves that cannot reach the fight (`causeway`, hex capacity on), mid-battle reinforcements (`relief`), a surrounded company breaking out (`pocket`), units pursued off the map (`pursuit`, `breakout`), high ground (`hill`), a trench line (`dug-in`), a doctrined rear guard giving ground fighting (`delay`), a scripted counterattack (`counterattack`), a stream with one bridge and one ford (`stream`), a ravine with one neck (`ravine`) and a forest approach (`forest`). Two more victory kinds came with them — leaving the field (`exitUnits`) and annihilation — plus arrivals, map exits, the scripted Wehrmacht plan and hex capacity, all scenario data so the rules can be tested before they are adopted.

`npm run pack` fights them all with a generic commander (src/run/commander.ts, four intents read off the victory kind), writes a staff report per scenario plus a summary and `results.json` to `out/pack/`, replays every battle from its order log alone (checksum-identical, all twelve) and re-runs each at 120 s ticks (same winner, losses within two men, all twelve). The pack also carries the doctrine experiment: the fighting retreat told at 0, 20, 40, 60 and 80 % suppression, 14 to 53 minutes to leave the contact hex, never breaking against one Zug. [scenarios.md](scenarios.md) is the write-up of all twelve runs and the findings they forced out — among them that suppression does not take ground, that a unit already leaving is very hard to stop in one hex of contact, and that an order runner cannot cross a contact hex, so a fighting retreat ordered after contact closes never arrives.

## The spec's acceptance list in M0

| Spec §16 | Status |
|---|---|
| 1. Determinism: same seed and order log give the same checksum at every checkpoint | Met in Node: identical across runs and across processes. The spec also asks for two browser engines; there is no browser build yet |
| 2. Replay: byte-identical re-simulation | Met from the order log alone. Snapshots do not exist yet: a replay starts at clock 0, and `SavedGame` reserves a `snapshotClock` field |
| 3. March | Met: 4 km in 1.00 h at BU-42 speed, 389.71 s per hex whatever the tick, slower in forest. Resolved through the same process as combat: 3.2 km/h with a fifth of the men pinned, 2 km/h while closing with the enemy |
| 4. Combat calibration smoke test within ±25 % | Met: 85 % of the unsuppressed expectation. The spec describes platoons at fixed ranges; M0 has no ranges, so the test is two companies in one hex |
| 5. Shortage with bayonets | Met: the melee fallback runs end to end, at 10 % output with the unit's own resistance divided by 1.5, and the stock never goes negative |
| 6. Playable end to end | Not in M0. There is no interface, save or load; the battle is scripted |
| 7. Performance | Cannot be measured without the interface. Headless, the 488-soldier battle takes 7.3 ms per full run of 387 ticks on the machine it was built on |

## Design rules

None of these has a source. Each is a calibration choice and belongs in any balance discussion.

| Rule | Value |
|---|---|
| Combat sub-step ceiling | 60 s |
| Hit probability cap | 50 % per soldier per sub-step |
| Melee fallback | Below 25 % of the rifle-calibre need |
| Melee output | 10 % of the need, counted as fire volume |
| Melee own risk | Own resistance divided by 1.5 |
| Withdrawal speed | 75 % of the BU-42 march speed, whatever the ground, on raw heads |
| Labour split in contact | 50 % of the heads close, the rest fire |
| Labour split of the fighting retreat | 50 % of the heads march out, the rest fire (the closing rule in reverse) |
| Line of contact | An element closes up to half a hex into a hex the enemy holds; there every head fights |
| March load | The normative load: the load fraction is 1, weight is not modelled |
| Terrain speed | Open, road, bridge 100 %; hill 80 %; village, trench 70 %; forest 60 %; ford 50 %; marsh 40 % |
| Terrain resistance | Open, road, bridge, marsh, ford 1000; forest, village 1150; hill 1250; trench 1700 |
| Posture resistance | Moving (moving, retreating, yielding) 1000; holding 1200 |
| Carried at the start | 2 days of rations, 1 day of water, 1500 rounds per HMG |
| Morale quality multipliers | high +15 %, low −25 %, routing fires with nobody |
| Rout hazard | 1/3600 per contact-minute for a fresh company; ×0.5 per percentage point of losses past 40 % (Dupuy) |
| Morale half-lives | routing 10 min, high 60 min, low 180 min |
| Contagion | 1/9000 per minute per affected adjacent friendly unit; ×3 isolated, halved per supporting neighbour |
| Rally | Out of contact: one man able to act; in contact: a quarter of strength (the old 50 % hysteresis is gone) |

The melee rules implement the spec's §17 placeholders. The terrain and posture resistances and the 40 % settled suppression are new in M0 and have no counterpart in the spec. So are the two contact rules. The spec's §8 gave each posture a speed factor and halved the speed of a unit past 40 % suppression; M0 replaces both with the labour budget and the labour quality, and had to decide for itself how far an attacker closes into a hex the enemy holds before it fights instead.

## Where M0 follows the decisions, not the spec text

The spec's section 3 records what it assumed before the decisions were taken. M0 is built on the decisions, so these points differ from that text:

- Hexes replace continuous positions and 50 m cells (A1).
- Contact means sharing a hex. There is no sight range or weapon range (A2).
- The tick is chosen by the scenario, with 60 s sub-steps, instead of a fixed 1 s tick (A3).
- A casualty is one outcome. There are no wounded, stragglers or collection points yet (A5).
- A unit breaks when suppression drives its effectiveness to zero, not at a share of losses. The spec left open whether suppression alone should force a withdrawal; the decision is that it does (A6).
- Loads are carried only. There are no depot piles (A7).
- Orders take time to arrive. There is no zero-latency option (A8).
- Victory is holding the objective hexes for N turns, not a count of effectives against a broken defender (A12).
- Fixed point has six decimals, not three (A10).
- The march is a process, as decision 2 of the spec says. The spec's §8 still moved a unit at so much per posture; M0 gives an element one labour budget per sub-step and lets suppression cut the march through labour quality, as it cuts everything else.
- The §17 speeds (4.2 and 3.2 km/h) are replaced by the BU-42 figure of 4 km/h, and the 90-round rifle load by 120.

## Limitations and open questions

1. **Nothing fires during an approach.** Units only fire when they share a hex. In the demo the attacker loses 0 of 358 men; in a three-to-one fight in the open the attackers lose 0–2 against 9–13. A bloodless assault is not what the spec's tone guardrails intend. The first question for the next slice is fire into adjacent hexes, at least against units entering a defended one. It raises a second: a 250 m hex holding 110 men is dense, and what that means for protection needs an answer.
2. **A defence holds for a long time.** Two companies need four to five hours to drive one company out of a village hex; one company never does. Whether that is right for a position 250 m across is undecided. It follows from the two design choices of the suppression model: the 40 % settled level and the one-hour half-life.
3. **Weapons outlast casualties.** Weapons are counted per element, not per man. A company at 55 of 110 men still serves all 16 PPSh and 12 DP if the casualties fell on riflemen, and fires 1.85 times per man-hour what the full company fires. When losses fall evenly the ratio does not change. Weapons are never destroyed or abandoned.
4. **The automatic weapons run dry early.** The PPSh load of 3 drums lasts 4.26 contact-hours and the DP load of 6 discs 3.01. The PPSh share of the company's fire is 37.5 %, so the volume falls by that much once the drums are empty. The rifle-calibre pool, 13,224 rounds, lasts 9.91 contact-hours at full need. Only the rifle load has a source, and a snippet.
5. **The German order of battle is a placeholder.** 130 men in three groups, with the Maxim ammunition norm standing in for the MG 34. No German table of organisation has been captured.
6. **The individual barely matters yet.** Within an element every soldier has the same chance to be hit. Marksmanship enters through the element's mean. Origin, education and horsemanship are generated from the seed and read by nothing. Each soldier's own weapon is stored, but the factory counts weapons per element.
7. **Clock precision.** An order can be recorded up to 60 s before it arrives, and a hex entry shows at the end of its tick.
8. **Not modelled at all.** Fatigue, resupply, medical care, fog of war, prisoners of war (a captured unit is counted as destroyed). Morale IS modelled now (morale.ts, the social contagion); rations and water are consumed on the supply cadence and one event is emitted when each runs out; the future morale spawners (eating well, rotation, mail, propaganda) are hooks in the same hazard table.
9. **The march consumes nothing yet.** A man on the road eats what a man standing still eats, carries the normative load whatever he actually carries, and has no horse, cart or lorry. A tired man delivers what a fresh one does. The slots are fixed (the table under "What the march does not consume yet"), and weight already has a sourced anchor in the norms table: BU-42 gives 5 km/h at a lightened load.
10. **The split is by headcount, and the automatic weapons are crewed first.** Half the heads of a closing company fire, but they serve every DP and every PPSh, so the company keeps 92 % of its volume of fire while it closes at 2 km/h. That is a tunable choice. The other way round, taking the marching heads from the men who carry the automatic weapons, would make a closing company far weaker than a holding one.
11. **A withdrawing element fires with nobody.** Every head is leaving. And it leaves at 75 % of the BU-42 figure whatever the ground: whether forest should slow a withdrawal the way it slows a march is an open choice.
12. **The scripted commander is tied to the tick.** The simulation is the same battle at every tick of 60 s and above, but the commander looks only at tick boundaries, so its orders can arrive later at a coarse tick. After the assault fix the demo's outcome no longer turns on that timing (the row in the tick table above), but a policy re-timed by the tick still shifts which sub-steps a fight occupies; the pack's 120 s check therefore asserts the battle (winner, losses within two men, end within a tick), not the checksums.

## The norms table

`src/data/normsTable.ts` is the researched table from `norms-v1.ts`, with three differences:

- A `DESIGN` source is registered, so every candidate cites a registered source.
- Each range midpoint carries a note saying it is a midpoint.
- The tick-conversion helpers were not carried over. They converted with floating point per tick; the engine converts inside each process, in integers, with the time it is given.

The research file itself is unchanged.

## Tests

| File | Tests | Covers |
|---|---:|---|
| `combat.test.ts` | 29 | Clusters, the reference duel, assaults, ammunition and the melee fallback, who can fire, the labour budget in a fight, yielding, recovery |
| `determinism.test.ts` | 14 | Same seed, checksum sensitivity to every field, replay, separate process, tick adaptability: the demo from one order log is the same battle at every tick |
| `field.test.ts` | 25 | Painting, transformation, per-scenario resolution, continuous positions, the checksum sees the field, the belligerent policy |
| `pack-engine.test.ts` | 22 | The pack's engine rules: new terrain, the assault fix, arrivals, leaving the map, the enemy plan, exit and annihilation victory, hex capacity, validation, checksum, the report |
| `retreat.test.ts` | 9 | The fightingRetreat doctrine: refusal without training, the split, no line-of-contact cap, speed vs flight, a blocked way out, breaking mid-retreat, replay, tick robustness, the effectiveness ladder |
| `pack.test.ts` | 17 | The pack as scenarios: all valid, deterministic, replayed from the log, robust at 120 s, and each shows the behaviour it was built for |
| `factory.test.ts` | 15 | Crewing, issue, output, a marching man resolved by them; the labour plan in and out of contact |
| `norms.test.ts` | 15 | Table structure and provenance, the derived constants, the design rules |
| `orders.test.ts` | 14 | Latency, cut-off units, what a delivered order does |
| `world.test.ts` | 12 | Validation, the soldier roster, resistance and effectiveness, who may be ordered |
| `movement.test.ts` | 12 | March speed, terrain, suppression, contact, the labour split in contact |
| `morale.test.ts` | 21 | The states and their multipliers, half-life decay, spawning from contact and losses, no rout without a way out, gated contagion, routing, surrender, the hazard cadence |
| `hex.test.ts` | 9 | The grid and pathing |
| `victory.test.ts`, `rng.test.ts` | 7 each | Holding objectives; the hash draws and their uniformity |
| `discipline.test.ts` | 4 | No raw division, no inexact `Math` members, no wall clock, no hash-map iteration, no fractional literals in the simulation sources |
| `int.test.ts` | 3 | Fixed-point division |

235 tests in 17 files.
