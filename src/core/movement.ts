/**
 * The march factory (A1 hexes, A3 any tick). Marching is labour too: a man produces
 * distance with the same labour quality with which he aims, and the heads of an
 * element are one budget that the march shares with combat (factory.ts).
 *
 * The march is resolved like every other process, per hour:
 *
 *   served    heads offered to the march. On foot a man is his own capital: one piece
 *             per head, no crew. Horses, carts and trucks are a later slice.
 *   issued    the march consumes no stock in M0. Calories are a later slice, and a
 *             marching man eats more than a man standing still.
 *   norm      BU-42 4 km (paragraph 816) x the terrain share of the hex being entered;
 *             75 % of the BU-42 figure alone for a forced withdrawal
 *   per man   norm x load fraction: the distance one labour-hour moves one man under
 *             that weight. M0 gives every man the normative load; weight is a later
 *             slice, and more slows the men.
 *   output    served x per man x labour quality         man-millimetres per hour
 *   advance   output / heads carried: the march work carries the whole element
 *
 * Position is a hex index. The output feeds a ledger in millimetres that is time-exact
 * for any tick size (A3): the distance covered on a leg is
 *
 *     progress = banked + floor(v * (clock - legStartClock) / 3600)
 *
 * `banked` is frozen whenever the speed changes (a new order, contact, suppression,
 * the labour split), so a different tick size never changes how far a unit has
 * travelled at a given clock. A hex is entered when progress reaches the
 * centre-to-centre distance. Only integers are stored (A10): speeds are whole mm/h,
 * distances whole mm.
 *
 * In contact (A2) a hex still held by the enemy cannot be crossed: it changes hands
 * when one side leaves or breaks. An element that is not holding closes up to the
 * line of contact, `contactLineMm()` into the hex, with part of its heads; there the
 * march is blocked and all heads fight until the enemy is gone.
 *
 * Two things a scenario can add (scenario data, so the rules can be tested before they
 * are adopted; see SCENARIOS.md):
 *
 *   leaving the field   a route that ends in an off-map exit walks half a hex to the
 *                       map edge and the element is gone, with the men it still has
 *   hex capacity        men of one side a hex may hold; a unit that would overfill it
 *                       parks at the boundary, so a column forms behind the front
 */
import type { Element, World } from './types.ts';
import { isExit } from './types.ts';
import { idiv } from './int.ts';
import { DESIGN, FX, HEX_STEP_MM, INF_MARCH_MM_PER_H, ORDER_RUNNER_MM_PER_H } from '../data/norms.ts';
import { alive, emit, occupancyMasks, present, qualityX1E6, terrainAt } from './world.ts';
import { contactLineMm, crewed, deliver, fightHeads, hexBoundaryMm, type LabourPlan, marchable, planLabour } from './factory.ts';

export interface Mover {
  hex: number;
  route: number[];
  bankedMm: number;
  legStartClock: number;
  legSpeedMmPerH: number;
}

/**
 * The norm of the march into `hex`, mm per labour-hour at the normative load and full
 * quality: the BU-42 figure times the terrain share. A forced withdrawal (A6) is rated
 * against the BU-42 figure alone, 75 % of it whatever the ground, as tuned: the ground
 * share of a withdrawal is an open choice (see README, "The march factory").
 */
export function marchNormMmPerH(w: World, hex: number, march: LabourPlan['march']): number {
  if (march === 'withdraw') return idiv(INF_MARCH_MM_PER_H * DESIGN.yieldSpeedPct, 100);
  const pct = DESIGN.terrainSpeedPct[terrainAt(w, hex)] ?? 100;
  return idiv(INF_MARCH_MM_PER_H * pct, 100);
}

/**
 * Load fraction: the weight an element's men carry as a share of the normative
 * load, X1E6. M0 gives every man the normative load, so it is 1. Weight is a
 * later slice of the march's output per man, and more slows the men: a heavier
 * fraction lowers it, a lighter one raises it.
 */
export function loadFractionX1E6(): number {
  return FX;
}

/**
 * Speed of an element right now, mm/h: the march factory's output divided by the
 * heads it carries. Zero when the plan gives the march no heads.
 */
export function marchSpeedMmPerH(w: World, e: Element, plan: LabourPlan): number {
  if (plan.march === 'none' || plan.marchHeads <= 0) return 0;
  if (plan.march === 'withdraw' && !marchable(w, e)) return 0;
  // 1. capital and crewing (Leontief): on foot a man is his own capital, one piece
  //    per head offered to the march, no crew. Horses, carts and trucks are a later slice.
  const served = crewed(plan.marchHeads, 1, plan.marchHeads);
  // 2. issue: the march consumes no stock in M0, so it runs at full issue. Calories
  //    are a later slice, and a marching man eats more than a man standing still.
  // 3. norm, the output of one labour-hour at the normative load: the BU-42 figure x terrain
  const norm = marchNormMmPerH(w, plan.leg, plan.march);
  // output per man per weight fraction, man-mm per hour
  const perHead = idiv(norm * loadFractionX1E6(), FX);
  // gross output per hour, man-mm: served x output per man
  const gross = served * perHead;
  // 4. labour quality: suppression slows marching exactly as it cuts aimed fire. A
  //    withdrawal is flight, not organised labour (A6): it runs on raw heads.
  const output = deliver(gross, plan.march === 'withdraw' ? FX : qualityX1E6(e));
  // 5. advance: the march work carries the whole element
  return idiv(output, plan.heads);
}

/** Speed of an element right now from its state and the occupancy, mm/h. */
export function elementSpeedMmPerH(w: World, e: World['elements'][number], enemies: Uint8Array): number {
  return marchSpeedMmPerH(w, e, planLabour(w, e, enemies));
}

/** What caps or shortens a leg. */
export interface AdvanceOptions {
  /** distance into the current hex beyond which output is not kept (the line of contact) */
  ceilingMm?: number;
  /** length of the leg being walked: a hex step, or half of one to reach a map edge */
  legLengthMm?: number;
  /** called before each hex is entered; when it says no, the mover parks at the boundary of its hex */
  canEnter?: (hex: number) => boolean;
}

/**
 * Advance a mover for dt seconds starting at `startClock` (the reducer passes the
 * start of the current sub-step). `speed` is evaluated once per call (the
 * reducer re-evaluates it every sub-step). After each hex is entered,
 * `onArrive(hex)` runs and may change the mover (e.g. clear its route); if it
 * returns false the mover stops for the rest of this step (contact).
 *
 * A leg ends at `legLengthMm` (a hex step by default). `ceilingMm` caps the banked
 * progress: distance produced beyond it is not kept. With no route left, only the
 * cap still applies: that is an assault closing inside the hex it is in.
 */
export function advanceMover(
  w: World,
  m: Mover,
  dt: number,
  speedMmPerH: number,
  onArrive: (hex: number) => boolean | void,
  startClock: number = w.clock,
  opts?: AdvanceOptions,
): void {
  if (m.legSpeedMmPerH !== speedMmPerH) {
    m.bankedMm += idiv(m.legSpeedMmPerH * (startClock - m.legStartClock), 3600);
    m.legStartClock = startClock;
    m.legSpeedMmPerH = speedMmPerH;
  }
  if (speedMmPerH === 0) return;
  if (m.route.length === 0 && opts?.ceilingMm === undefined) return;
  const endClock = startClock + dt;
  const legLength = opts?.legLengthMm ?? HEX_STEP_MM;
  for (;;) {
    const progress = m.bankedMm + idiv(m.legSpeedMmPerH * (endClock - m.legStartClock), 3600);
    const next = m.route[0] as number;
    // A hex that cannot be entered parks the mover at its boundary, as the line of
    // contact parks an assault: the rest of this sub-step's march output is not kept.
    const cap = m.route.length > 0 && opts?.canEnter && !opts.canEnter(next) ? hexBoundaryMm() : opts?.ceilingMm;
    if (cap !== undefined && progress >= cap) {
      m.bankedMm = cap;
      m.legStartClock = endClock;
      return;
    }
    if (m.route.length === 0 || progress < legLength) return;
    m.bankedMm = progress - legLength;
    m.legStartClock = endClock;
    m.route.shift();
    m.hex = next;
    const keepGoing = onArrive(next);
    if (keepGoing === false || m.route.length === 0) return;
    // The mover may have been stopped by onArrive; its speed is re-evaluated by the caller
    // next sub-step, so any distance left over is kept in bankedMm.
  }
}

export function resetLeg(m: Mover): void {
  m.bankedMm = 0;
  m.legStartClock = 0;
  m.legSpeedMmPerH = 0;
}

/**
 * Hex capacity (scenario data): would the element, entering `hex`, overfill it for
 * its side? Men of the same side already in the hex are counted; a fleeing unit is
 * never stopped (movementPhase leaves `canEnter` off a withdrawal).
 */
export function hexFull(w: World, e: Element, hex: number): boolean {
  const cap = w.scenario.capacityMen;
  if (cap === undefined) return false;
  let men = present(e);
  for (const o of w.elements) if (o.id !== e.id && o.side === e.side && o.hex === hex) men += present(o);
  return men > cap;
}

/** Men of the other side in the hex right now. */
function enemyInHex(w: World, e: Element): boolean {
  for (const o of w.elements) if (o.side !== e.side && o.hex === e.hex && present(o) > 0) return true;
  return false;
}

/** The element walked off the map through `exit`: out of the battle with the men it still has. */
function leaveField(w: World, e: Element, exit: number, now: number): void {
  emit(w, { clock: now, kind: 'LeftMap', eid: e.id, hex: e.hex, side: e.side, to: exit, men: alive(e) });
  e.left = true;
  e.route = [];
  e.posture = 'hold';
  resetLeg(e);
}

/**
 * Movement phase: every element marches for dt seconds starting at `startClock` with
 * the heads its labour plan gives the march. `plans` is the plan of the current
 * sub-step (factory.ts `labourPhase`), which combat then reads as well; without it
 * the plan is read from the state as it is now.
 */
export function movementPhase(w: World, dt: number, startClock: number = w.clock, plans?: LabourPlan[]): void {
  const masks = occupancyMasks(w);
  const capped = w.scenario.capacityMen !== undefined;
  for (const e of w.elements) {
    const plan = plans ? plans[e.id] : planLabour(w, e, masks);
    const v = marchSpeedMmPerH(w, e, plan);
    const next = e.route[0];
    const from = e.hex;
    advanceMover(
      w,
      e,
      dt,
      v,
      (hex) => {
        if (isExit(hex)) {
          leaveField(w, e, hex, startClock);
          return false;
        }
        masks[hex] |= 1 << e.side;
        // A hex is a cluster: entering one the enemy holds ends the move for this step.
        return (masks[hex] & (1 << (1 - e.side))) === 0;
      },
      startClock,
      {
        // The line of contact caps an assault. An exit is not capped: half a hex to the
        // map edge, and the element is gone. Neither is a fighting retreat capped: the
        // withdrawal must be able to finish its leg out of the hex.
        ceilingMm: plan.march === 'close' && !isExit(next) ? contactLineMm() : undefined,
        legLengthMm: isExit(next) ? contactLineMm() : undefined,
        canEnter: !capped || plan.march === 'withdraw' ? undefined : (hex) => !hexFull(w, e, hex),
      },
    );
    if (e.left) e.hex = from; // the last hex on the map stays its address in reports
    e.lastMarchHeads = plan.marchHeads;
    e.lastFightHeads = fightHeads(plan);
    if (e.route.length === 0 && (e.posture === 'move' || e.posture === 'retreat') && !(e.bankedMm < contactLineMm() && enemyInHex(w, e))) {
      // The route is done. The exception is an assault ordered to the hex the enemy
      // still holds: it is not on the defensive until it has closed to the line.
      e.posture = 'hold';
    }
    if (e.route.length === 0 && e.posture === 'yield') {
      // Withdrawal complete: stays out of the fight until it has rallied.
      e.posture = 'ineffective';
    }
  }
}

/** Order runners (A8): walk from the map edge at foot-march speed. */
export function runnerSpeedMmPerH(): number {
  return ORDER_RUNNER_MM_PER_H;
}
