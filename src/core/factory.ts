/**
 * The universal resolution mechanic (spec §1, decision 2: battles, marches, propaganda and
 * orders have the same schema; the catalog is §6).
 *
 * A machine gun firing, a man marching and, later, a truck hauling are the same
 * factory, resolved by the same four steps:
 *
 *   served   = min(capital, heads / crew)       Leontief: men and equipment only work together
 *   issued   = min(need, stock)                 a process runs at the share of its input it is given
 *   gross    = served × norm × issued / need    output per hour at that issue
 *   output   = gross × labour quality           what the labour actually delivers
 *
 * Labour quality is 1 − suppressed / strength (A6). It cuts everything labour does,
 * aimed fire and marching alike; fatigue will cut it the same way. Effects that need
 * no aim (the suppression a volume of fire lays down) follow the volume, not the quality.
 *
 * Combat (combat.ts) and the march (movement.ts) both resolve through the functions
 * below. What keeps them honest is the labour budget: an element has so many heads,
 * and `planLabour` divides them, each sub-step, among the processes it runs. A head
 * marches or it fights; the plan is made once per sub-step and both processes read it.
 */
import type { Element, March, World } from './types.ts';
import { isExit } from './types.ts';
import { FX, idiv } from './int.ts';
import { DESIGN, HEX_STEP_MM } from '../data/norms.ts';
import { exitEdgeOf, onEdge, present, emit } from './world.ts';

/** Leontief crewing: the pieces of capital that the heads offered can serve. */
export function crewed(capital: number, crew: number, heads: number): number {
  return Math.min(capital, idiv(heads, crew));
}

/** Issue a process its consumable input: what the stock covers, and the share of the need that is. */
export function issue(needX1E6: number, stockX1E6: number): { gotX1E6: number; fracX1E6: number } {
  const gotX1E6 = Math.min(needX1E6, stockX1E6);
  return { gotX1E6, fracX1E6: needX1E6 > 0 ? idiv(gotX1E6 * FX, needX1E6) : FX };
}

/** What labour delivers: the gross output times the labour quality (both X1E6). */
export function deliver(grossX1E6: number, qualityX1E6: number): number {
  return idiv(grossX1E6 * qualityX1E6, FX);
}

/** The labour budget of one element for one sub-step. */
export interface LabourPlan {
  /** heads present */
  heads: number;
  /** heads that march (or flee) this sub-step; they do not fight in it */
  marchHeads: number;
  march: March;
  /** the hex whose ground rates the leg: the one being entered, or the element's own hex when
   *  it closes inside it or leaves the field from it */
  leg: number;
}

/**
 * May the element leave the field through this off-map exit? It must stand on that map
 * edge, and its line of retreat must be scripted to leave by it (ForceSpec.retreatEdge).
 */
export function exitOpen(w: World, e: Element, exit: number): boolean {
  return e.retreatEdge !== undefined && e.retreatEdge === exitEdgeOf(exit) && onEdge(w, e.hex, e.retreatEdge);
}

/** The route can be walked: there is a next hex and it can be entered. An off-map exit is
 *  walkable when the element stands on the edge it leads through. */
export function marchable(w: World, e: Element): boolean {
  const next = e.route[0];
  if (next === undefined) return false;
  if (isExit(next)) return exitOpen(w, e, next);
  return next >= 0 && next < w.passable.length && w.passable[next] !== 0;
}

/** How far into a hex the enemy still holds an element may close: the line of contact, in mm. */
export function contactLineMm(): number {
  return idiv(HEX_STEP_MM * DESIGN.contactLineX1E6, FX);
}

/** How far an element travels before it enters the next hex: the boundary, in mm. */
export function hexBoundaryMm(): number {
  return HEX_STEP_MM - contactLineMm();
}

/**
 * Divide the heads of an element among its processes for the sub-step that starts now.
 * `enemies` is the occupancy at that moment.
 *
 * Out of contact a moving element marches with everyone; there is nobody to fight.
 * In contact an element on the defensive (holding) fights with everyone. An element
 * in contact that is not on the defensive splits: while there is room to close,
 * `contactMarchPct` of the heads manoeuvre and the rest fight. That is so whether its
 * route runs on through the hex or ends in it: a unit ordered to take the hex the enemy
 * holds closes on it like any other. Once the element has reached the line of contact
 * the march is blocked and every head fights, because an assault that has stalled is a
 * fire fight.
 *
 * The ordered fighting retreat (the fightingRetreat doctrine) is the closing rule run
 * in reverse: an element told to retreat that is in contact marches out with
 * `retreatMarchPct` of its heads while the rest remain its fire base, so it leaves the
 * hex fighting instead of holding until broken and fleeing with nobody firing. The
 * march is not capped by the line of contact: a withdrawal must be able to finish its
 * leg. If the way out is gone (no route, or the next hex cannot be entered) the
 * element fights with everyone and waits for one.
 *
 * A withdrawing element is combat-ineffective (A6): every head is busy leaving and
 * none fires.
 */
export function planLabour(w: World, e: Element, enemies: Uint8Array): LabourPlan {
  const heads = present(e);
  if (heads <= 0) return { heads: 0, marchHeads: 0, march: 'none', leg: -1 };
  const next = e.route[0];
  const leg = next !== undefined && next >= 0 ? next : e.hex;
  if (e.posture === 'yield') return { heads, marchHeads: heads, march: 'withdraw', leg };
  const inContact = (enemies[e.hex] & (1 << (1 - e.side))) !== 0;
  if (!inContact) {
    const moving = e.posture === 'move' || e.posture === 'retreat';
    return moving && marchable(w, e) ? { heads, marchHeads: heads, march: 'advance', leg } : { heads, marchHeads: 0, march: 'none', leg: -1 };
  }
  if (e.posture === 'retreat') {
    // The way out must be walkable, and it must lead OUT: a next hex the enemy holds
    // is an advance, not a withdrawal. With no way out the element fights with
    // everyone and waits for one.
    const wayOut =
      marchable(w, e) && (next === undefined || isExit(next) || (enemies[next] & (1 << (1 - e.side))) === 0);
    if (!wayOut) return { heads, marchHeads: 0, march: 'none', leg: -1 };
    return { heads, marchHeads: idiv(heads * DESIGN.retreatMarchPct, 100), march: 'retreat', leg };
  }
  if (e.posture !== 'move' || e.bankedMm >= contactLineMm() || (e.route.length > 0 && !marchable(w, e))) {
    return { heads, marchHeads: 0, march: 'none', leg: -1 };
  }
  return { heads, marchHeads: idiv(heads * DESIGN.contactMarchPct, 100), march: 'close', leg };
}

/** Heads free to fight this sub-step: everybody who is not marching. */
export function fightHeads(plan: LabourPlan): number {
  return plan.heads - plan.marchHeads;
}

/** The labour plan of every element, in element id order, for the sub-step that starts
 *  `now`. The plan is kept on the element as a diagnostic; it is made afresh every sub-step. */
export function labourPhase(w: World, now: number = w.clock): LabourPlan[] {
  const enemies = new Uint8Array(w.cols * w.rows);
  for (const e of w.elements) if (present(e) > 0) enemies[e.hex] |= 1 << e.side;
  return w.elements.map((e) => {
    const plan = planLabour(w, e, enemies);
    // The ordered fighting withdrawal begins with the split: the sub-step an element
    // told to retreat first marches and fires at the same time.
    if (plan.march === 'retreat' && e.lastMarch !== 'retreat') {
      emit(w, { clock: now, kind: 'FightingWithdrawal', eid: e.id, hex: e.hex, to: e.route[e.route.length - 1] });
    }
    e.lastMarchHeads = plan.marchHeads;
    e.lastFightHeads = fightHeads(plan);
    e.lastMarch = plan.march;
    return plan;
  });
}
