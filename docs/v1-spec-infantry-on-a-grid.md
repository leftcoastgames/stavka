# Spec v1 — Demo 1: Infantry on a Grid

Project codename: **STAVKA** (provisional, rename at will).
Status: draft for review — **not** implementation-ready until §3 is answered.
Date: 2026-12-24.

Demo 1, in the designer's own words: *"infantry moving around a grid at realistic speeds, resolving combat when they come into contact."* Everything in this document exists to make that sentence precise, deterministic, and playable in one sitting.

---

## 0. Reading order

- §1–2: what is locked and what is explicitly out (salami slices).
- §3: **open ambiguities** — the decision list. The spec assumes each "Spec assumes" answer; veto any and the pseudocode below changes shape.
- §4–14: the pseudocode spec proper.
- §15–17: the concrete demo scenario, definition of done, and the placeholder-constants register.

---

## 1. Locked decisions (carried from the design conversation)

1. Deterministic TypeScript core, web-native, DOM-first UI, desktop + mobile from one codebase.
2. Everything is a **Process**: inputs (stocks consumed) + labor + capital (worn) → outputs. Battles, marches, propaganda, orders — same schema.
3. **Leontief per-stock shortages**: output is limited by the scarcest required stock; per-stock fallbacks exist (bullets → bayonets at melee efficiency with elevated own-risk).
4. **Atomic entity = the individual soldier**, compressible in scenario setup (like time and space).
5. Player plays the Soviet side only. No Wehrmacht play, by design. The framing is tribute, not caricature (§4).
6. Continuous pausable real time; compression factor is scenario data; the 1:1 "morning report" art-project mode is the *same architecture* at compression = 1 with pause disabled — not a separate game.
7. CNA is the complexity north star. Soldier-level data that demo 1 does not *use* (home republic, education, horsemanship, culinary ration profiles, liquid perishability) is nonetheless **in the data model from day 1** as dormant fields, so later salamis never require a save-breaking rewrite.

## 2. Non-goals for demo 1 (each is a later salami slice)

| Deferred | Rough slice |
| --- | --- |
| Entrenchment (digging = capital production), gear salvage from ground piles | D2 |
| Depot resupply, straggler collection points, supply *networks* | D2–D3 |
| Order latency over radio/runner nets, fog-of-war via reports | D3 |
| Crew weapons beyond a token MG, mortars, artillery | D4 |
| Weather, rasputitsa, liquid boiloff/freeze-spoilage decay | D5 |
| Aggregation up (regiment scale, km cells), rail throughput | D6 |
| Propaganda / morale / Gosplan desks, multiplayer, server-hosted worlds | M-series |

---

## 3. Open ambiguities (answer before implementation)

Each item: the question, the options, and what **this spec assumes**.

**A1. Position representation.** Continuous meters indexed into a terrain grid, vs cell-to-cell movement (grid/hex as the movement lattice).
*Spec assumes:* continuous integer-millimeter positions; cells (50 m for demo) are a *terrain index*, not a movement lattice. Reason: realistic march speeds and weapon ranges live in meters; cell-hopping makes "3.2 km/h cross-country" mean nothing at 1:1. H3 remains a candidate for the *strategic* layer (D6), where cells-as-nodes is what you want anyway.

**A2. Contact model.** What does "come into contact" mean?
*Spec assumes:* two thresholds — **sight range** (detection, terrain/posture-modified) gates acquisition; **weapon range** gates engagement. v1 has no elevation/LOS raycasting: concealment is a per-terrain multiplier plus posture. Elevation is a D-later question.

**A3. Base tick.** Fixed 1 sim-second tick vs scenario-chosen tick vs discrete-event scheduler.
*Spec assumes:* fixed 1 sim-second base tick for demo; each subsystem runs on its own cadence inside the tick (orders 1 s, perception 5 s, combat 10 s, movement 10 s, consumption 60 s, recovery 300 s, reports 600 s). At strategic compression this wastes work; the fix is a discrete-event scheduler — **interface reserved now, refactor later** (known D6-scale change, flagged honestly).

**A4. Engagement structure.** Pairwise duels vs cluster resolution?
*Spec assumes:* an **Engagement is a connected component** of "in-range & detected" element pairs, recomputed each perception tick. Fire is element→element within the cluster; victims are picked per-individual inside the target element (deterministic order + seeded hash).

**A5. Casualty semantics.** Is a "casualty" one number?
*Spec assumes:* every hit rolls an outcome — **KIA / WIA (out for days) / straggler (walks off, may rejoin)**. Straggler rejoin is modeled as a *logistics flow* (men drift back to their element or, later, to collection points run by border-guard-type units). This is deliberately not a punishment mechanic — see §4.

**A6. Break behavior.** What happens when an element is combat-ineffective?
*Spec assumes:* below a strength fraction of roster, the element's directive is overridden: forced posture `withdraw` toward its OOB-assigned rally point; the player cannot countermand until it rallies (at rally point, suppression decayed, timer elapsed). Threshold and rally rules are TUNE constants (§17). Open sub-question: should *suppression alone* (pinning, not losses) ever trigger withdrawal? Demo says no.

**A7. Supply in demo 1.** Carried combat load only, or depot piles too?
*Spec assumes:* carried stocks (rounds, grenades, food, water) + static depot piles placed by the scenario; pickup when halted in the cell. Ground piles from dropped gear exist in the state model but pickup is D2. No network, no trucks.

**A8. Order latency in demo 1.** Interface from day 1, but default?
*Spec assumes:* orders are objects that can sit "in transit," and the demo ships with latency = 0 (scenario flag exists for flat delays). Confirm you want the demo to feel instant; the Stavka-feel arrives with comm nets in D3.

**A9. Fog of war.**
*Spec assumes:* none in demo (full map visibility for the player). The report-stream plumbing that fog will ride on already exists (§13, EventLog), but the player's *knowledge* is not yet a modeled stock.

**A10. Number policy.** How hard is the determinism line?
*Spec assumes:* **all persistent world state is integers** (men = individuals, ammo = rounds, distance = mm, water = mL, food = kcal, time = sim-seconds, fatigue/suppression = ×1000). Floats only as transient in-register values, never stored. No `Math.*` transcendentals, no `Math.random`, no `Date.now` in the sim path; RNG is a stateless hash `(seed, clock, entityId, salt)`. Never iterate hash maps in sim code — iterate id-indexed arrays.

**A11. Aggregation semantics.** The individual is atomic; what does that mean at aggregation > 1?
*Spec assumes:* every soldier always exists as a `Soldier` record (skills, origin, status). A scenario sets `aggregation = soldiers per Element token`; `1` = each individual gets a position and is simulated alone. At aggregation > 1, members share the element's position (footprint radius ∝ √n, TUNE); combat iterates member records individually, so casualty *selection* is always per-individual regardless of aggregation. No splitting/merging of elements in demo (task organization is D-later).

**A12. Victory conditions for demo 1.**
*Spec assumes:* attacker wins by occupying the objective cells with ≥ N effectives while the defender is below break threshold; defender wins by breaking the attacker (all elements broken/withdrawn) or scenario clock expiring with objective unheld. Alternatives welcome.

**A13. Norms calibration.**
*Spec assumes:* every constant in §17 is a **placeholder**, marked TUNE, to be calibrated against sources (Soviet staff norms and firing tables, Krivosheev-style loss accounting, Glantz for operational texture) before balance claims are made. Demo ships with a calibration smoke test (§16) rather than asserted "historical" numbers.

**A14. Substitution semantics.** When bullets run out, is the bayonet a *stock blend* or a *process fallback*?
*Spec assumes:* process fallback — each required stock may declare a `fallbackProcess`: `smallArmsCombat --[rifleRounds < 25% of need]--> meleeAssault` (efficiency ~10% of aimed fire, own-risk multiplier up, range < 50 m). Continuous blending (part-rifle, part-bayonet output curves) is deferred; the ladder stays data-driven either way.

---

## 4. Values and tone guardrails

- **Tribute, not caricature.** Realistic representation of the war; no Enemy-at-the-Gates tropes. There is no mechanic in which the player machine-guns their own troops, and none will be added. Blocked/penal formations are out of design scope.
- Straggler recovery (A5) is the game's model of the *real* function border and rear-guard units performed: routing lost men back to the front. It is logistics, rendered as flows.
- Losses are surfaced through periodic staff-style loss reports (irrecoverable-losses format) in the event feed, not as a celebratory ticker. Clinical and human at once.
- Single playable side (RKKA). Even in demo 1 the German side needs *something* to run: a static defensive directive (§11), not an AI personality. AI architecture is a later salami.
- Every soldier record persists from day 1 (origin republic, skills, ration profile) even when demo 1 only reads `marksmanship`. The CNA endgame stays reachable without data-model rewrites.

---

## 5. World model

```ts
// ---------- Scenario (all data, no logic) ----------
interface Scenario {
  name: string;
  seed: u64;

  map: {
    boundsM: [int, int];          // demo: 2000 × 2000
    cellSizeM: int;               // demo: 50
    terrain: TerrainId[];         // per cell: open | forest | village | roadOverlay
    impassable: boolean[];        // demo: river cells without bridge
  };

  time: {
    durationS: int;               // sim-length of the scenario
    compression: int;             // sim-seconds per real-second (demo default 20; 1 = art-project mode)
    baseTickS: 1;                 // A3
    pauseAllowed: boolean;        // scenario may disable pause (1:1 mode does)
  };

  aggregation: int;               // soldiers per Element token; 1 = individual movement (A11)

  forces: ForceSpec[];            // per element: side, TO&E template, republic mix, stocks, pos, rallyPoint
  depots: { cellId: CellId; stocks: Stocks }[];
  victory: VictoryCond[];         // A12

  commLatencyS: 0;                // A8: flat-delay stub, 0 in demo
}

// ---------- World (all persistent state; integers only, A10) ----------
interface World {
  seed: u64;
  clock: int;                     // sim-seconds since scenario start
  terrain: TerrainGrid;           // static
  soldiers: SoA<Soldier>;         // every individual, always (A11)
  elements: SoA<Element>;         // the movable, orderable, resolving agents
  engagements: Engagement[];      // active contact clusters (A4)
  piles: Map<CellId, StockPile>;  // dropped gear + depot piles (pickup dormant in demo, A7)
  events: EventLog;               // append-only stream; source of the "morning report" (§13)
}

// ---------- Soldier: the atomic bookkeeping record ----------
interface Soldier {
  id: Sid;
  element: Eid;
  origin: RepublicId;             // home republic → later: education/physical modifiers
  skills: {
    marksmanship: int;            // 0..100 — the only skill demo 1 reads
    education: int;               // dormant
    horsemanship: int;            // dormant
  };
  ration: RationProfile;          // demand vector over ration components (dormant; culinary traditions)
  gear: WeaponId;                 // rifle | smg | lmg | none
  status:
    | { kind: 'healthy' }
    | { kind: 'wia';        returnsAt: int }
    | { kind: 'straggler';  rejoinsAt: int }   // A5: flows back as logistics
    | { kind: 'kia' }
    | { kind: 'missing' };
}

// ---------- Element: batch of soldiers; the sim "agent" ----------
interface Element {
  id: Eid;
  side: 'RKKA' | 'Wehrmacht';
  rosterIds: Sid[];               // full membership incl. casualties (for reports)
  presentIds: Sid[];              // members currently 'healthy' — the combat mass
  posMm: [int, int];              // continuous position (A1)
  footprintRM: int;               // ∝ sqrt(present), TUNE
  stocks: { rifleRounds: int; grenades: int; foodKcal: int; waterMl: int };
  fatigueX1000: int;              // 0..1000
  suppressionX1000: int;          // 0..1000, decays
  posture: 'move' | 'attackMove' | 'halt' | 'defend' | 'withdraw';  // withdraw = forced (A6)
  route: [Pt];                    // waypoints; straight legs, no pathfinding in demo
  directive: Directive;           // standing behavior; only *arrived* orders mutate it
  rallyPoint: Pt;                 // OOB-assigned fallback target
  spotted: Set<Eid>;              // currently detected enemies
}

interface Directive {             // "compiled doctrine" — v1 is tiny
  autoEngage: true;               // always true in demo
  breakThresholdX1000: int;       // A6, TUNE (default 400)
  onBreak: 'withdrawToRally';     // not player-settable in demo
}
```

---

## 6. Process schema and demo catalog

```ts
interface Norm {                  // consumption/production per unit of activity
  stock: StockId;                 // e.g. 'rifleRounds', 'foodKcal', 'waterMl'
  per: int;                       // amount
  perWhat: string;                // e.g. 'man-minute of contact', 'man-day', 'km marched'
  fallbackProcess?: ProcessId;    // A14: runs when stock < 25% of need (meleeAssault)
}

interface ProcessDef {
  id: ProcessId;
  inputs:  Norm[];                // consumed stocks
  labor:   { perWhat: string };   // effective men required
  capital: { tool: ToolId; wearPer?: int };   // worn capital (boots, barrels — dormant in demo)
  outputs: Norm[];                // produced stocks/effects
}

// demo catalog:
//   smallArmsCombat  inputs: rifleRounds/man-min        outputs: enemyHits, suppression
//   meleeAssault     inputs: (none — capital: bayonet)  outputs: enemyHits, suppression; selfRisk ↑
//   march            outputs: km progressed; side-effect: fatigue ↑   (becomes a true process
//                     in D2 when boots/barrels wear: capital wearPer)
//   rest             outputs: fatigue ↓ (rate penalized if food/water short)
//   consumeRations   inputs: foodKcal, waterMl per man-day
//   pickup           inputs: none; moves pile stocks into element stocks (D2 for ground piles)
//   decay            inputs: none; perishable stock loss (dormant — liquid boiloff/freeze hooks)
```

The decay process is dormant but its *hook* is in the stock definitions now:

```ts
interface StockDef {
  id: StockId; unit: string;
  perish?: {                      // D5: all liquids get measurable boiloff or freeze-spoilage
    class: 'liquid' | 'organic';
    freezeBelowC: int; boilAboveC: int; ratePerDayX1000: int;
  };
}
```

---

## 7. Time, compression, and the tick pipeline

```ts
// Real-time pacing (outside the deterministic core)
let acc = 0;
function frame(realDtS: number) {
  if (paused && scenario.time.pauseAllowed) return render();
  acc += realDtS * scenario.time.compression;      // sim-seconds accrued
  while (acc >= TICK) { step(TICK); acc -= TICK; } // TICK = 1 sim-second, integer clock
  render();
}

// Deterministic core: world' = step(world, dt). PHASE ORDER IS FIXED — this is the
// determinism artifact; subsystem cadences ride on the integer clock (A3, A10).
function step(dt: int) {
  world.clock += dt;
  if (world.clock % 1   === 0) ordersPhase();      // deliver due in-transit orders
  if (world.clock % 5   === 0) perceptionPhase();  // sighting rolls, engagement clustering
  if (world.clock % 10  === 0) movementPhase();    // integrate positions, fatigue from marching
  if (world.clock % 10  === 0) combatPhase();      // step all engagements
  if (world.clock % 60  === 0) consumptionPhase(); // rations per man; depot pickup
  if (world.clock % 300 === 0) recoveryPhase();    // fatigue/suppression decay, WIA/straggler timers
  if (world.clock % 600 === 0) reportingPhase();   // staff loss reports, shortage reports → EventLog
  victoryCheck();
}
```

At compression = 20 the browser runs 20 steps/real-second — trivial. At compression = 3600 (1 h per real second) it runs 3600 steps/s; demo-scale works, strategic-scale is the event-scheduler refactor reserved in A3.

---

## 8. Movement and fatigue

```ts
const SPEED_M_PER_H = { road: 4200, open: 3200, forest: 2000, village: 2400 };  // TUNE §17
const POSTURE_FACTOR = { move: 1.0, attackMove: 0.6, withdraw: 1.2, halt: 0, defend: 0 };

function movementPhase(e: Element, dtS: int) {
  if (POSTURE_FACTOR[e.posture] === 0) return;
  const t = terrainAt(e.posMm);
  const fatigue = 1 - 0.4 * (e.fatigueX1000 / 1000);               // TUNE
  const pinned  = e.suppressionX1000 > 400 ? 0.5 : 1;              // TUNE
  const vMmPh   = SPEED_M_PER_H[t] * POSTURE_FACTOR[e.posture]
                  * fatigue * pinned * GROUND_FACTOR[season];      // season dormant in demo

  // advance along current route leg; integer math, no wall clock (A10):
  e.posMm += floor(vMmPh * dtS / 3600) toward next waypoint;

  if (nextCellImpassable(e)) { stopAtBoundary(e); emit('Blocked', e); }  // no auto-pathfind in demo
  e.fatigueX1000 += MARCH_FATIGUE_PER_H * dtS / 3600;              // TUNE
}
```

Route = player-drawn waypoints (straight legs). No A* in demo; impassable cells stop movement and emit `Blocked` — reordering is the player's job, which is already gameplay.

---

## 9. Perception and engagement clustering

```ts
const SIGHT_BASE_M = 800;                                          // TUNE
const TERRAIN_CONCEAL = { open: 1.0, forest: 0.4, village: 0.6 };  // TUNE
const POSTURE_CONCEAL  = { defend: 0.7, halt: 0.8, move: 1.0 };    // TUNE (defending men are harder to see)
const WEAPON_RANGE_M = { rifle: 300, lmg: 800, melee: 50 };        // TUNE

function perceptionPhase() {
  for each element pair (a, b) with opposite sides within maxSight(a→b):
    const range = SIGHT_BASE_M * TERRAIN_CONCEAL[terrain(b)] * POSTURE_CONCEAL[b.posture];
    if (dist(a,b) - b.footprintRM < range && rng(seed, min(a.id,b.id), clock, SALT.spot).next() < P_SPOT)
      a.spotted.add(b.id), b.spotted.add(a.id);                    // TUNE P_SPOT

  // A4: engagements = connected components of the graph
  //     edge(a,b)  iff  detected && dist < weaponRange for some weapon both sides carry
  recomputeEngagements();   // cluster ids from a creation counter; disband when no edges remain
}
```

---

## 10. Combat — the battle factory

```ts
// Readability note: arithmetic shown with floats; real code applies the A10 fixed-point policy.

function combatPhase() {
  for (g of world.engagements) {
    for (e of g.members) fireAtEnemies(e, g, COMBAT_STEP_S);       // both sides "produce" simultaneously
    disbandIfNoPairsInContact(g);
  }
}

function fireAtEnemies(e: Element, g: Engagement, dtS: int) {
  const men      = e.presentIds.length;
  const labor    = men * (1 - 0.5 * e.fatigueX1000 / 1000)         // TUNE: fatigue cuts labor
                      * (1 - e.suppressionX1000 / 1000);           // suppression cuts labor

  const rifles = min(labor, countByGear(e, 'rifle'));
  const lmgs   = min(labor / LMG_CREW, countByGear(e, 'lmg'));     // LMG_CREW = 2, TUNE

  const need  = (rifles * RIFLE_RPM + lmgs * LMG_RPM) * dtS / 60;  // rounds wanted this step
  const { got } = consume(e, 'rifleRounds', need);                 // Leontief: got = min(need, stock)
  const frac  = need > 0 ? got / need : 0;                         // per-stock shortage factor (A3 concept)

  // A14: substitution as process fallback
  const melee = frac < 0.25 && distToNearestEnemy(e) < MELEE_RANGE_M;
  const skill = meanSkill(e.presentIds, 'marksmanship') / 100;     // per-individual records, A11
  let output  = melee
    ? labor * MELEE_FACTOR                                         // TUNE ≈ 0.1 of aimed fire
    : (rifles * K_RIFLE + lmgs * K_MG) * skill * frac;             // TUNE fire-output coefficients
  const selfRisk = melee ? MELEE_SELF_RISK : (frac < 0.5 ? AMMO_CRISIS_SELF_RISK : 1);  // TUNE

  // Distribute output over enemy elements ∝ exposed mass, then per-INDIVIDUAL Bernoulli:
  const totalW = sum(g.enemiesOf(e), exposureWeight);
  for (t of g.enemiesOf(e)) {
    const w   = exposureWeight(t) / totalW;                        // posture + terrain, TUNE
    const pHit = clamp(output * w * LETHALITY / max(1, t.presentIds.length), 0, 0.5);  // TUNE

    // Deterministic victim selection: iterate presentIds in stable array order (A10),
    // one seeded draw per soldier — casualty *selection* is per-individual at any aggregation.
    for (const s of t.presentIds) {
      if (rng(seed, s.id, clock, SALT.hit).next() < pHit) applyHit(t, s, selfRisk, w);
    }
    t.suppressionX1000 += clamp(output * w * SUPPRESSION_FACTOR / t.presentIds.length, 0, SUP_CAP);  // TUNE
  }
}

function applyHit(t: Element, s: Sid, selfRisk: number, exposureW: number) {
  const r = rng(seed, s.id, clock, SALT.outcome).next();
  // A5 outcome split — TUNE: KIA ~30%, WIA ~50%, straggler ~20% (approximate; calibrate §17)
  t.soldiers[s].status = r < P_KIA ? kia()
                   : r < P_KIA + P_WIA ? wia(returnsAt = clock + WIA_DAYS*86400 * jitter)
                   : straggler(rejoinsAt = clock + STRAGGLER_H*3600);
  t.presentIds.remove(s);
  dropGearToPile(t.soldiers[s], cellOf(t.posMm));   // rifle + remaining load → ground pile (salvage = D2)
  emit('Loss', t);                                  // aggregated into hourly LossReport in reportingPhase
}
```

Design notes:

- Both sides run the same factory simultaneously — an engagement is two factories firing at each other, attacker/defender asymmetry entering only through `exposureWeight` (defend posture = lower exposure, hence fewer hits taken and less ammo spent).
- Casualties are drawn per-individual, so aggregation changes *performance*, never *semantics* (A11).
- Suppression is the factory's second output: it feeds back into *labor* (§10) and movement (§8), which is what makes firefights pin instead of instantly annihilate. Demo ships it; tuning is §17.
- Break check runs after combat: `present/roster < breakThreshold` → forced `withdraw` posture toward rally point, `ElementBroken` event (A6). At rally point with suppression decayed and timer elapsed → posture returns to directive, `ElementRallied` event.

---

## 11. Orders and directives

```ts
interface Order {
  eid: Eid;
  submitClock: int;                       // sim time it was issued
  kind: 'move' | 'attackMove' | 'halt';
  route?: [Pt];
}

// Orders are data in transit (A8). Demo latency = 0; the transit path exists for D3 comm nets.
function applyOrder(w: World, o: Order) {
  if (w.scenario.commLatencyS === 0) deliver(w, o);
  else w.ordersInTransit.push({ ...o, deliverAt: w.clock + w.scenario.commLatencyS });
}

function ordersPhase() {                  // every tick
  for (o of dueInTransit()) deliver(o);   // deliver mutates directive/route; emits 'OrderDelivered'
}

// The only "AI" in demo 1: German defenders run a static directive from the scenario —
// hold assigned cells, auto-engage, break-withdraw per A6. No dynamic AI decisions yet.
```

The player issues orders to RKKA elements only. Directives (standing behavior) are tiny in demo 1 by design; they are the seed of the D3+ standing-doctrine system ("players write doctrine, not scripts").

---

## 12. Determinism and RNG (A10 in practice)

```ts
// Stateless, order-independent hashing; no Math.random, no Date.now in sim.
function rng(seed: u64, clock: int, entityId: int, salt: int): RngStream   // splitmix64-style
// Salts: SALT.spot | SALT.hit | SALT.outcome | SALT.rosterGen | ...

// Banned in the sim path: Math.exp/sin/pow (engine-dependent bit-exactness), Math.random,
// Date.now, performance.now inside step(). If a transcendental is ever needed, vendor a
// deterministic implementation. Demo 1's core loop needs none (per-individual Bernoulli
// replaces a Poisson expectation, which also avoids exp entirely).
```

Replay determinism test: same seed + same order log → identical world checksum every N ticks, on every browser/engine (§16).

---

## 13. Persistence, replay, and the morning report

- **EventLog** is append-only and first-class: `{ clock, kind, eids, data }` with kinds `Contact | EngagementStart | EngagementEnd | OrderDelivered | Blocked | Loss | Shortage | ElementBroken | ElementRallied | Victory`. Every gameplay-relevant thing the sim does becomes an event; nothing is surfaced to the player except through events.
- **Morning report (1:1 mode, same architecture):** the report is `fold(events since lastSeen)` — the sim plays catch-up on login and hands the player a staff summary. In demo 1 the same stream renders as the live event feed panel, and it doubles as the accessibility surface: the feed is a complete, screen-reader-navigable textual rendering of the battle.
- **Save** = SoA buffer snapshot + order log. **Replay** = snapshot + re-apply log through the same `applyOrder` path as live play. **Checksum** every 600 sim-ticks for the determinism test.

Shortage events are the first hook of the "Stavka puts out fires" loop: the first time an element crosses `frac < 0.25`, it emits `Shortage{ stock, frac }` — in demo 1 the player answers by halting at a depot or pulling the element back; in D2+ it becomes a supply-network decision.

---

## 14. UI shell (single codebase, DOM-first)

- Map: canvas render of terrain cells + element markers (side-colored, strength-ring), selection, waypoint drawing by click/drag. DOM overlay for labels so text stays accessible and crisp at zoom.
- Side panel: selected element inspector (present/roster, stocks, fatigue, suppression, posture, directive).
- Event feed: the EventLog rendered as staff-report lines (this is the a11y core and the future morning report).
- Time controls: pause (if scenario allows), speed presets 1× / 5× / 20× / 60×.
- Responsive per the house rules: max-width layouts, no fixed pixel design, must read well at 375 px portrait. Keyboard command entry (element id + order verb) for full keyboard/screen-reader playability.

---

## 15. Demo scenario 1 — "The Village" (working name)

- Map: 2 × 2 km, 50 m cells (40 × 40), hand-drawn terrain data file: open fields, two woods, village cluster on the east road, stream (impassable except one bridge).
- RKKA attacker: rifle battalion ≈ 360 present (3 rifle companies ≈ 110 each + battalion HQ, rifles + a few LMGs), entry on the west edge. Roster generated from seed with republic mix and skill distribution (TUNE).
- German defender: reinforced rifle company ≈ 130 (rifles + 2 HMGs), static directive holding the village cells.
- `aggregation: 1` by default (~490 individuals simulated individually — shows off the concept; scenario variants at 10 for mobile/perf testing).
- Time: compression 20×, pausable; session ≈ 45–90 real minutes. Variant: compression 1, pause disabled — the art-project seed.
- Victory per A12.

---

## 16. Definition of done (demo 1 acceptance tests)

1. **Determinism:** same seed + order log → identical world checksum at every checkpoint, across at least two browser engines.
2. **Replay:** load snapshot + log → byte-identical re-simulation.
3. **March:** a battalion crosses 4 km of road in ≈ 1 sim-hour ± table tolerance; cross-country slower per §8.
4. **Combat calibration smoke test:** scripted platoon-vs-platoon fight at fixed ranges produces casualty rates within ±25% of hand-computed expectations from the §17 table (proves the factory math, not "history").
5. **Shortage:** a company with empty ammo pouches and bayonets fixes against a target < 50 m: output ≈ 10% of aimed fire, own losses elevated (A14 path fires end-to-end).
6. **Playable end-to-end:** win/lose screen, autosave, load, replay; a new player can win in one sitting.
7. **Performance:** ~500 individuals at aggregation 1, 60 fps on a mid laptop, save < 2 MB.

---

## 17. TUNE constants register (placeholders — calibrate before any balance claim)

None of the following are asserted historical values. They are working defaults chosen to make demo 1 feel roughly right, each to be calibrated against sources (Soviet staff norms and firing tables; Krivosheev-style loss accounting; Glantz for operational texture; weapon data tables).

| Constant | Placeholder | Dimension / note |
| --- | --- | --- |
| SPEED road / open / forest / village | 4200 / 3200 / 2000 / 2400 | m per h, loaded infantry, summer |
| SIGHT_BASE_M | 800 | open ground, standing man |
| TERRAIN_CONCEAL forest / village | 0.4 / 0.6 | multiplier on sight range |
| POSTURE_CONCEAL defend / halt | 0.7 / 0.8 | multiplier on sight range |
| WEAPON_RANGE rifle / lmg / melee | 300 / 800 / 50 | m |
| RIFLE_RPM / LMG_RPM effective | 10 / 80 | sustained aimed-fire rounds per min |
| LMG_CREW | 2 | men per gun applied to labor |
| K_RIFLE, K_MG, LETHALITY, SUPPRESSION_FACTOR | set by smoke test | fire-output → hits scaling |
| MELEE_FACTOR | 0.1 | fraction of aimed-fire output |
| MELEE_SELF_RISK / AMMO_CRISIS_SELF_RISK | 1.5 / 1.2 | own-casualty multipliers |
| P_KIA / P_WIA / P_STRAGGLER | 0.30 / 0.50 / 0.20 | per hit (approximate; calibrate) |
| WIA out-time | 3–14 days | jittered |
| STRAGGLER rejoin | 4–24 h | jittered; D2 adds collection points |
| breakThreshold | 0.40 | present / roster |
| MARCH_FATIGUE_PER_H / REST recovery rate | TUNE | fatigue flows |
| Food / water norms | 3000 kcal / 3 L per man-day | marching; culinary-profile split dormant |
| Rifle combat load | 90 rounds | carried |
| FOOTPRINT_R | 30 m × √(present/100) | element dispersion |
| P_SPOT per 5 s tick | 0.5 | detection probability in range |

---

## 18. Salami roadmap (informal, from the demo-1 base)

D2: entrenchment (digging produces trench capital → exposure multiplier), gear salvage/ground-pile pickup, depot stockpiles and straggler collection, march becomes a true wearing process (boots).
D3: comm nets — orders consume electricity/radio capital, latency becomes a flow, fog of war = the player's map becomes a projection of report stocks.
D4: crew weapons and mortars as factories with their own norms; artillery on the same schema.
D5: weather, ground condition, rasputitsa; liquid perishability (boiloff/freeze) via the dormant `StockDef.perish` hooks.
D6: aggregation up — regiment/km-cell scale, discrete-event scheduler (A3 refactor), rail throughput as edge capacities.
M-series: Gosplan production desk, propaganda/morale processes, co-op multiplayer as authority scopes, server-hosted 1:1 worlds with morning-report check-ins.
