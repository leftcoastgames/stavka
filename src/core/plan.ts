/**
 * The Wehrmacht's orders. The Wehrmacht is never playable (spec §4): its orders are
 * scenario data, `enemyPlan`, and the reducer applies them when they fall due. That
 * keeps a replay free of policies for either side: the order log carries the player's
 * orders and the scenario carries the enemy's.
 *
 * A step fires at the first sub-step at which
 *   - its clock has come (`atClockS`), and
 *   - a player unit stands in one of the hexes it watches (`whenPlayerIn`), and
 *   - its unit can take the order: it is on the map, and for a move or a retreat not
 *     combat-ineffective.
 * Until then the step waits; each step fires once.
 *
 * A move names a destination (`to`), with optional waypoints (`via`); the route is the
 * shortest passable path from where the unit stands when the step fires, so a unit that
 * was pushed back still heads for its objective. A unit marches into a hex the player
 * holds like any other: it closes on the contact. A retreat is the same path walked as
 * an ordered fighting withdrawal (posture 'retreat', the fightingRetreat doctrine): the
 * unit leaves each hex fighting, and the validation has made sure its force is trained
 * in the doctrine.
 */
import type { Element, EnemyStep, World } from './types.ts';
import { PLAYER, isExit } from './types.ts';
import { bfsPath, edgeHexes, hexDistance, type HexGrid } from './hex.ts';
import { resetLeg } from './movement.ts';
import { exitEdgeOf, emit, grid, present } from './world.ts';

/** Does a player unit stand in one of these hexes? */
export function playerIn(w: World, hexes: number[]): boolean {
  for (const e of w.elements) {
    if (e.side !== PLAYER || present(e) <= 0) continue;
    if (hexes.includes(e.hex)) return true;
  }
  return false;
}

/** The hex on a map edge that lies nearest to `from` (ties: the lowest index). */
export function nearestEdgeHex(g: HexGrid, from: number, edge: 'west' | 'east'): number {
  let best = -1;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const h of edgeHexes(g, edge)) {
    const d = hexDistance(g, h, from);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}

/** Enemy plan phase: fire every step that is due. Runs once per sub-step, after the runners. */
export function enemyPhase(w: World, now: number = w.clock): void {
  const plan = w.scenario.enemyPlan;
  if (!plan) return;
  for (let k = 0; k < plan.length; k++) {
    if (w.planFired.includes(k)) continue;
    const st = plan[k];
    if (st.atClockS !== undefined && now < st.atClockS) continue;
    if (st.whenPlayerIn !== undefined && !playerIn(w, st.whenPlayerIn)) continue;
    const e = w.elements[st.eid];
    if (!e || present(e) <= 0) continue;
    if (st.kind !== 'hold' && (e.ineffective || e.morale === 'routing')) continue;
    w.planFired.push(k);
    applyStep(w, e, st, k, now);
  }
}

function applyStep(w: World, e: Element, st: EnemyStep, k: number, now: number): void {
  if (st.kind === 'hold') {
    e.route = [];
    e.posture = 'hold';
    resetLeg(e);
    emit(w, { clock: now, kind: 'EnemyOrder', eid: e.id, hex: e.hex, step: k });
    return;
  }
  const g = grid(w);
  const goals = [...(st.via ?? []), st.to as number];
  const path: number[] = [];
  let cur = e.hex;
  let blocked = false;
  for (const goal of goals) {
    let to = goal;
    if (isExit(goal)) {
      to = nearestEdgeHex(g, cur, exitEdgeOf(goal));
      const leg = bfsPath(g, cur, to, w.passable, null);
      if (!leg) {
        blocked = true;
        break;
      }
      path.push(...leg, goal);
      break; // nothing follows an exit
    }
    const leg = bfsPath(g, cur, to, w.passable, null);
    if (!leg) {
      blocked = true;
      break;
    }
    path.push(...leg);
    cur = to;
  }
  if (blocked) {
    emit(w, { clock: now, kind: 'OrderBlocked', eid: e.id, hex: cur, step: k, reason: 'enemy plan: no route' });
    return;
  }
  if (path.length === 0) {
    // already there: it holds where it stands
    e.route = [];
    e.posture = 'hold';
    resetLeg(e);
    emit(w, { clock: now, kind: 'EnemyOrder', eid: e.id, hex: e.hex, step: k, to: st.to });
    return;
  }
  e.route = path;
  e.posture = st.kind === 'retreat' ? 'retreat' : 'move';
  resetLeg(e);
  emit(w, { clock: now, kind: 'EnemyOrder', eid: e.id, hex: e.hex, step: k, to: st.to });
}
