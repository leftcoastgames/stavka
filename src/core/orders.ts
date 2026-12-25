/**
 * Orders (A8): an order is not applied when the player clicks — a runner leaves
 * the player's map edge and walks to the unit at foot-march speed, and enemy
 * troops separating the two intercept it, visibly.
 */
import type { Order, OrderInput, Runner, World } from './types.ts';
import { PLAYER, isExit } from './types.ts';
import { bfsPath, edgeHexes, hexDistance, neighbors } from './hex.ts';
import { advanceMover, resetLeg, runnerSpeedMmPerH } from './movement.ts';
import { exitEdgeOf, grid, occupancyMasks, emit, onEdge, present } from './world.ts';

/** The map edge the player's orders arrive by, from the scenario's orderEdge table. */
function playerEdge(w: World): 'west' | 'east' {
  const entry = w.scenario.orderEdge.find(([side]) => side === PLAYER);
  return entry ? entry[1] : 'west';
}

/** Hex on the player's map edge nearest (in hex steps) to the target unit. */
export function runnerStartHex(w: World, targetHex: number): number {
  const g = grid(w);
  let best = -1;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const h of edgeHexes(g, playerEdge(w))) {
    const d = hexDistance(g, h, targetHex);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}

/** True when two hex indices are immediate neighbours. */
function isAdjacent(w: World, a: number, b: number): boolean {
  return neighbors(grid(w), a).includes(b);
}

/** Hand an order to the runner system. Returns the stamped order, or null if refused outright. */
export function submitOrder(w: World, input: OrderInput): Order | null {
  const e = w.elements[input.eid];
  if (!e) {
    emit(w, { clock: w.clock, kind: 'OrderRefused', reason: 'no-such-element' });
    return null;
  }
  if (e.side !== PLAYER || e.directive !== 'player') {
    emit(w, { clock: w.clock, kind: 'OrderRefused', eid: e.id, reason: 'not-a-player-unit' });
    return null;
  }
  if (e.left) {
    emit(w, { clock: w.clock, kind: 'OrderRefused', eid: e.id, reason: 'unit-left-the-field' });
    return null;
  }
  if (!e.arrived) {
    emit(w, { clock: w.clock, kind: 'OrderRefused', eid: e.id, reason: 'unit-not-yet-arrived' });
    return null;
  }
  if (present(e) <= 0) {
    emit(w, { clock: w.clock, kind: 'OrderRefused', eid: e.id, reason: 'unit-destroyed' });
    return null;
  }
  const order: Order = {
    id: w.nextOrderId++,
    eid: e.id,
    kind: input.kind,
    route: input.kind === 'hold' ? [] : input.route.slice(),
    submitClock: w.clock,
  };
  emit(w, { clock: w.clock, kind: 'OrderSubmitted', eid: e.id, orderId: order.id });
  const start = runnerStartHex(w, e.hex);
  if (start === e.hex) {
    applyOrder(w, e, order);
    return order;
  }
  const runner: Runner = { order, hex: start, route: [], bankedMm: 0, legStartClock: w.clock, legSpeedMmPerH: 0 };
  w.runners.push(runner);
  return order;
}

/** Orders phase: move every runner for dt seconds starting at `now`, deliver or intercept. */
export function ordersPhase(w: World, dt: number, now: number = w.clock): void {
  const g = grid(w);
  const masks = occupancyMasks(w);
  const enemyBit = 1 << (1 - PLAYER);
  const keep: Runner[] = [];
  for (const r of w.runners) {
    const e = w.elements[r.order.eid];
    if (!e || present(e) <= 0) continue; // unit gone: the order dies with it
    let done = false;
    let interceptedAt = -1;
    if (r.hex !== e.hex) {
      const avoid = new Uint8Array(g.n);
      for (let h = 0; h < g.n; h++) avoid[h] = masks[h] & enemyBit ? 1 : 0;
      const path =
        bfsPath(g, r.hex, e.hex, w.passable, avoid) ?? bfsPath(g, r.hex, e.hex, w.passable, null);
      if (!path) {
        emit(w, { clock: now, kind: 'OrderBlocked', eid: e.id, orderId: r.order.id, reason: 'no-route-to-unit' });
        continue;
      }
      r.route = path;
      advanceMover(
        w,
        r,
        dt,
        runnerSpeedMmPerH(),
        (hex) => {
          if (hex === e.hex) {
            done = true;
          } else if (masks[hex] & enemyBit) {
            // Enemy ground between the edge and the unit: the runner is intercepted.
            // The unit's own hex is not "between" anything — a runner reaches a unit
            // that stands in a contact hex too (A8: enemy troops SEPARATE the two).
            interceptedAt = hex;
            r.route = [];
          }
        },
        now,
      );
    } else {
      done = true;
    }
    if (interceptedAt >= 0) {
      const by = w.elements.filter((x) => x.side !== PLAYER && x.hex === interceptedAt && present(x) > 0).map((x) => x.id);
      emit(w, { clock: now, kind: 'OrderIntercepted', eid: e.id, orderId: r.order.id, hex: interceptedAt, eids: by });
      continue;
    }
    if (done) {
      applyOrder(w, e, r.order, now);
      continue;
    }
    keep.push(r);
  }
  w.runners = keep;
}

/** Apply a delivered order to the unit (spec §11 applyOrder). */
export function applyOrder(w: World, e: World['elements'][number], order: Order, now: number = w.clock): void {
  emit(w, { clock: now, kind: 'OrderDelivered', eid: e.id, orderId: order.id, hex: e.hex });
  if (e.morale === 'routing') {
    // Out of control: a routed unit takes no orders at all (morale.ts), not even a
    // hold — there is nobody left in the front rank to give it to.
    emit(w, { clock: now, kind: 'OrderRefused', eid: e.id, orderId: order.id, reason: 'routing' });
    return;
  }
  if (e.ineffective) {
    if (order.kind !== 'hold') {
      emit(w, { clock: now, kind: 'OrderRefused', eid: e.id, orderId: order.id, reason: 'combat-ineffective' });
    }
    return;
  }
  if (order.kind === 'retreat' && !e.doctrine.includes('fightingRetreat')) {
    // The ordered fighting retreat is a doctrine: a force not trained in it cannot be
    // told to break contact in order — it holds until it wins or breaks (A6).
    emit(w, { clock: now, kind: 'OrderRefused', eid: e.id, orderId: order.id, reason: 'not-trained-fighting-retreat' });
    return;
  }
  if (order.kind === 'hold') {
    e.route = [];
    e.posture = 'hold';
    resetLeg(e);
    return;
  }
  const start = order.route.indexOf(e.hex);
  if (start < 0) {
    emit(w, { clock: now, kind: 'OrderBlocked', eid: e.id, orderId: order.id, hex: e.hex, reason: 'route-does-not-start-at-unit' });
    return;
  }
  const path: number[] = [];
  let cur = e.hex;
  for (let k = start + 1; k < order.route.length; k++) {
    const next = order.route[k];
    if (isExit(next)) {
      // Off the map: only as the last step, from the edge the unit's line of retreat leaves by.
      if (k !== order.route.length - 1 || e.retreatEdge === undefined || e.retreatEdge !== exitEdgeOf(next) || !onEdge(w, cur, e.retreatEdge)) {
        emit(w, { clock: now, kind: 'OrderBlocked', eid: e.id, orderId: order.id, hex: cur, reason: 'impassable-or-non-adjacent-step' });
        break;
      }
      path.push(next);
      break;
    }
    if (!isAdjacent(w, cur, next) || !w.passable[next]) {
      emit(w, { clock: now, kind: 'OrderBlocked', eid: e.id, orderId: order.id, hex: cur, reason: 'impassable-or-non-adjacent-step' });
      break;
    }
    path.push(next);
    cur = next;
  }
  if (path.length === 0) {
    e.route = [];
    e.posture = 'hold';
    resetLeg(e);
    return;
  }
  e.route = path;
  e.posture = order.kind === 'retreat' ? 'retreat' : 'move';
  resetLeg(e);
}
