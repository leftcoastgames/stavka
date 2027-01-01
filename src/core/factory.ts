/**
 * The universal resolution mechanic (spec §1 decision 2, catalog §6): a machine gun firing, a man marching,
 * later a truck hauling — one factory in four steps (served = Leontief min(capital, heads/crew); issued = min(need, stock);
 * gross = served × norm × issued/need; output = gross × labour quality) — and `planLabour` divides the heads, so a head marches or fights, never both.
 */
import type { Element, March, World } from './types.ts';
import { isExit } from './types.ts';
import { FX, idiv } from './int.ts';
import { DESIGN, HEX_STEP_MM } from '../data/norms.ts';
import { footprintLineFrontageMm } from './footprint.ts';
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

/** May the element leave by this exit? It stands on that edge and its scripted line of retreat leaves by it. */
export function exitOpen(w: World, e: Element, exit: number): boolean {
  return e.retreatEdge !== undefined && e.retreatEdge === exitEdgeOf(exit) && onEdge(w, e.hex, e.retreatEdge);
}

/** The route can be walked: a next hex enterable, or an exit whose edge the element stands on. */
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

/** Divide the element's heads for the sub-step: out of contact everyone marches (in column), holders in line fight, contact moves deploy — the compression ramp replaces the flat closing split — and the formed line presses with the m0 half, retreats fight their way out, yields are all heads leaving. */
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
  // In contact. The compression ramp (M1.1d, ruling 2): a body fires once it has
  // walked into the firing line, so the arrived share fights and the rest are
  // still deploying — a march blob caught by contact fights with nobody (the
  // ambush penalty) and the fight ramps up over the transit time.
  const frontage = footprintLineFrontageMm(heads);
  if (e.compressionMm < frontage) {
    const firing = idiv(heads * e.compressionMm, frontage);
    const marchHeads = heads - firing;
    const closing = e.posture === 'move' && e.bankedMm < contactLineMm() && (e.route.length === 0 || marchable(w, e));
    return { heads, marchHeads, march: closing ? 'close' : 'none', leg };
  }
  // The firing line is formed. At the line of contact a stalled assault is a
  // fire fight with everyone; short of it, the formed line presses with the m0
  // half (the interim split — M1.2a's bearing fractions replace it).
  if (e.posture !== 'move' || e.bankedMm >= contactLineMm() || (e.route.length > 0 && !marchable(w, e))) {
    return { heads, marchHeads: 0, march: 'none', leg: -1 };
  }
  return { heads, marchHeads: idiv(heads * DESIGN.contactMarchPct, 100), march: 'close', leg };
}

/** Heads free to fight this sub-step: everybody who is not marching. */
export function fightHeads(plan: LabourPlan): number {
  return plan.heads - plan.marchHeads;
}

/** The labour plan of every element, fresh each sub-step; announces a fighting withdrawal's first split. */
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
