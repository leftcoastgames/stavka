/**
 * The Wehrmacht's orders (spec §4) are scenario data (`enemyPlan`), never a policy:
 * each step fires once at the first sub-step where its clock has come, a watched
 * hex holds a player unit and the unit can take it; moves route via the shortest path.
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

/** Fire one enemy step: a hold resets the route; a move/retreat routes to `to` through `via` and announces the order. */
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
