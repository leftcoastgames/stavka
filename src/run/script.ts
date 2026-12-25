/**
 * The scripted commander: a deterministic policy that reads the world and emits
 * the orders a battalion commander would give to execute one intent —
 * "take the three objective hexes and keep all of them held".
 *
 * It is not part of the simulation. It produces an order log; replaying that
 * log reproduces the battle without the policy (spec §13, definition of done #2).
 *
 * Rules (evaluated once per tick, at most one order per unit and per objective):
 *  - opening orders at tick 0;
 *  - an objective hex that is already spoken for (a friendly element in it, on
 *    its way there, or ordered there) is left alone;
 *  - any other objective hex gets the nearest idle company — idle means holding,
 *    out of contact, no order in transit, and not the only friendly element on
 *    another objective.
 */
import type { OrderInput, World } from '../core/types.ts';
import { PLAYER } from '../core/types.ts';
import { bfsPath, grid, hexDistance } from '../core/hex.ts';
import { occupancyMasks, present } from '../core/world.ts';
import { ELEMENT_IDS, OPENING_ORDERS, VILLAGE } from '../scenarios/village.ts';

const OBJECTIVES: readonly number[] = VILLAGE.objectives;

export function commanderIntent(w: World): OrderInput[] {
  if (w.tick === 0) return OPENING_ORDERS.map((o) => ({ ...o, route: [...o.route] }));
  const orders: OrderInput[] = [];
  const masks = occupancyMasks(w);
  const enemyBit = 1 << (1 - PLAYER);
  const companies = w.elements.filter((e) => e.side === PLAYER && e.directive === 'player' && e.id !== ELEMENT_IDS.hq);
  const chosen = new Set<number>();
  for (const hex of OBJECTIVES) {
    if (claimed(w, hex)) continue;
    let best: World['elements'][number] | null = null;
    let bestD = Number.MAX_SAFE_INTEGER;
    for (const e of companies) {
      if (chosen.has(e.id) || !idle(w, e, masks, enemyBit)) continue;
      const d = hexDistance(grid(w), e.hex, hex);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) continue;
    const path = bfsPath(grid(w), best.hex, hex, w.passable, null);
    if (!path || path.length === 0) continue;
    orders.push({ eid: best.id, kind: 'move', route: [best.hex, ...path] });
    chosen.add(best.id);
  }
  return orders;
}

function idle(w: World, e: World['elements'][number], masks: Uint8Array, enemyBit: number): boolean {
  if (present(e) <= 0 || e.ineffective || e.posture !== 'hold' || e.route.length > 0) return false;
  if (masks[e.hex] & enemyBit) return false; // in contact: it is fighting, not available
  if (w.runners.some((r) => r.order.eid === e.id)) return false; // an order is already on its way
  if (OBJECTIVES.includes(e.hex) && friendlyCount(w, e.hex) < 2) return false; // somebody must stay
  return true;
}

/**
 * An objective is spoken for when a friendly element is in it, is on its way
 * there, or has an order to go there in transit.
 */
function claimed(w: World, hex: number): boolean {
  for (const e of w.elements) {
    if (e.side !== PLAYER || present(e) <= 0) continue;
    if (e.hex === hex) return true;
    if (e.route.length > 0 && e.route[e.route.length - 1] === hex) return true;
  }
  for (const r of w.runners) {
    if (r.order.kind === 'move' && r.order.route.length > 0 && r.order.route[r.order.route.length - 1] === hex) return true;
  }
  return false;
}

function friendlyCount(w: World, hex: number): number {
  let n = 0;
  for (const e of w.elements) if (e.hex === hex && e.side === PLAYER && present(e) > 0) n++;
  return n;
}
