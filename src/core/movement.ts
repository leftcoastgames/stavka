/**
 * The march factory (A1, A3): marching is labour — the heads are one budget shared with combat, the norm is BU-42
 * 4 km/h × the terrain share of the hex entered (75 % flat for a forced withdrawal), and the output feeds a millimetre
 * ledger that is time-exact for any tick; in contact a held hex cannot be crossed — an assault closes to the line of contact and fights.
 */
import type { Element, World } from './types.ts';
import { isExit } from './types.ts';
import { idiv } from './int.ts';
import { DESIGN, FX, HEX_STEP_MM, INF_MARCH_MM_PER_H, ORDER_RUNNER_MM_PER_H } from '../data/norms.ts';
import { alive, emit, occupancyMasks, present, qualityX1E6, terrainAt } from './world.ts';
import { contactLineMm, crewed, deliver, fightHeads, hexBoundaryMm, type LabourPlan, marchable, planLabour } from './factory.ts';
import { cellImpassable, cellOfMm, elementXyMm, fieldSpeedPermille } from './field.ts';
import { terrainUnderPermille, footprintDepthMm, footprintFrontageMm, footprintLineFrontageMm, footprintShapeOf, facingOfLeg } from './footprint.ts';
import { grid } from './hex.ts';

export interface Mover {
  hex: number;
  route: number[];
  bankedMm: number;
  legStartClock: number;
  legSpeedMmPerH: number;
}

/** The march norm, mm per labour-hour: BU-42 × the terrain under the footprint (M1.1c: the coverage-weighted lattice mean replaces the hex legend); a forced withdrawal is 75 % of BU-42 flat. */
export function marchNormMmPerH(w: World, e: Element, march: LabourPlan['march']): number {
  if (march === 'withdraw') return idiv(INF_MARCH_MM_PER_H * DESIGN.yieldSpeedPct, 100);
  const mean = terrainUnderPermille(w, e, (f, cell) => fieldSpeedPermille(f, cell));
  return idiv(INF_MARCH_MM_PER_H * mean, 1000);
}

/** Carried weight as a share of the normative load, X1E6 — 1 for now; weight is a later slice that slows the men. */
export function loadFractionX1E6(): number {
  return FX;
}

/** Speed right now, mm/h: the march factory's output per hour divided by the heads carried; zero when no heads march. */
export function marchSpeedMmPerH(w: World, e: Element, plan: LabourPlan): number {
  if (plan.march === 'none' || plan.marchHeads <= 0) return 0;
  if (plan.march === 'withdraw' && !marchable(w, e)) return 0;
  // 1. capital and crewing (Leontief): on foot a man is his own capital, one piece
  //    per head offered to the march, no crew. Horses, carts and trucks are a later slice.
  const served = crewed(plan.marchHeads, 1, plan.marchHeads);
  // 2. issue: the march consumes no stock in M0, so it runs at full issue. Calories
  //    are a later slice, and a marching man eats more than a man standing still.
  // 3. norm, the output of one labour-hour at the normative load: the BU-42 figure x the ground under the footprint
  const norm = marchNormMmPerH(w, e, plan.march);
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

/** Advance a mover dt seconds on the banked ledger; entries fire onArrive; ceilings cap the banked progress (the contact line, a closing assault). */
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
    if (m.route.length === 0 || progress < legLength) {
      // M1.1c: the ledger materializes every sub-step — the stored banked is the
      // true progress, so the position is continuous mid-leg, not a staircase.
      m.bankedMm = progress;
      m.legStartClock = endClock;
      return;
    }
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

/** Zero the leg ledger (a new order, a hold, a yield). */
export function resetLeg(m: Mover): void {
  m.bankedMm = 0;
  m.legStartClock = 0;
  m.legSpeedMmPerH = 0;
}

/** Hex capacity (scenario data): would entering `hex` overfill it for the element's side? A fleeing unit is never stopped. */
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

/** Movement phase: every element marches dt seconds with the heads its labour plan gives the march; exits leave the field, contact ends the step. */
export function movementPhase(w: World, dt: number, startClock: number = w.clock, plans?: LabourPlan[]): void {
  const masks = occupancyMasks(w);
  const capped = w.scenario.capacityMen !== undefined;
  for (const e of w.elements) {
    const plan = plans ? plans[e.id] : planLabour(w, e, masks);
    let v = marchSpeedMmPerH(w, e, plan);
    // M1.1c: passability is cell-level. The leading edge — the front plus this
    // sub-step's full march at the BU-42 rate — is probed before the march;
    // impassable ground parks the march, and says Blocked while it stands blocked.
    if (v > 0 && plan.march !== 'none' && e.route[0] !== undefined && !isExit(e.route[0])) {
      const nx = w.centerXmm[e.route[0]] - w.centerXmm[e.hex];
      const ny = w.centerYmm[e.route[0]] - w.centerYmm[e.hex];
      const hd = idiv(footprintDepthMm(present(e), footprintFrontageMm(present(e), footprintShapeOf(present(e), e.compressionMm))), 2);
      const d = hd + idiv(INF_MARCH_MM_PER_H * dt, 3600);
      const lx = e.xmm + idiv(nx * d, HEX_STEP_MM);
      const ly = e.ymm + idiv(ny * d, HEX_STEP_MM);
      if (cellImpassable(w.field, cellOfMm(w.field, lx, ly))) {
        v = 0;
        emit(w, { clock: startClock, kind: 'Blocked', eid: e.id, hex: e.hex, reason: 'impassable ground ahead' });
      }
    }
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
    // M1.1a: the march machinery owns the position. The stored xmm/ymm are the
    // state; `hex` is the address, and it keeps the m0 timing — it flips when
    // the leg completes, not when the position crosses into the next hex.
    const [px, py] = elementXyMm(w, e);
    e.xmm = px;
    e.ymm = py;
    // M1.1b: the front follows the leg while marching; a hold keeps the last facing.
    if (plan.march !== 'none' && e.route[0] !== undefined && !isExit(e.route[0])) {
      const f = facingOfLeg(grid(w), e.hex, e.route[0]);
      if (f >= 0) e.facing = f;
    }
    // M1.1d: the compression walk. In contact the deploying bodies keep walking
    // into the firing line — in place for a hold, into the ground for a close —
    // at the march speed of the deploying heads; marching out of contact falls
    // back into column.
    const inContactNow = (masks[e.hex] & (1 << (1 - e.side))) !== 0;
    const frontage = footprintLineFrontageMm(present(e));
    if (inContactNow && e.compressionMm < frontage) {
      const deploying = marchSpeedMmPerH(w, e, { ...plan, march: plan.march === 'none' ? 'close' : plan.march });
      e.compressionMm = Math.min(frontage, e.compressionMm + idiv(deploying * dt, 3600));
    } else if (!inContactNow && plan.march === 'advance') {
      e.compressionMm = 0;
    }
  }
}

/** Order runners (A8): walk from the map edge at foot-march speed. */
export function runnerSpeedMmPerH(): number {
  return ORDER_RUNNER_MM_PER_H;
}
