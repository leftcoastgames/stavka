/**
 * The scripted commander: a deterministic policy emitting the orders a battalion commander would give
 * for one intent — take the three objective hexes and keep them held; spoken-for objectives are left alone.
 * It is not part of the simulation: its order log replays the battle without it (spec §13).
 */
import type { OrderInput, World } from '../core/types.ts';
import { PLAYER } from '../core/types.ts';
import { bfsPath, grid, hexDistance } from '../core/hex.ts';
import { occupancyMasks, present } from '../core/world.ts';
import { ELEMENT_IDS, OPENING_ORDERS, VILLAGE } from '../scenarios/village.ts';

const OBJECTIVES: readonly number[] = VILLAGE.objectives;

/** The orders this tick: opening orders at tick 0, then the nearest idle company per unclaimed objective. */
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

/** Free to task: alive, holding, out of contact, no order in flight, and not the last defender of an objective. */
function idle(w: World, e: World['elements'][number], masks: Uint8Array, enemyBit: number): boolean {
  if (present(e) <= 0 || e.ineffective || e.posture !== 'hold' || e.route.length > 0) return false;
  if (masks[e.hex] & enemyBit) return false; // in contact: it is fighting, not available
  if (w.runners.some((r) => r.order.eid === e.id)) return false; // an order is already on its way
  if (OBJECTIVES.includes(e.hex) && friendlyCount(w, e.hex) < 2) return false; // somebody must stay
  return true;
}

/** An objective is spoken for: a friendly element in it, on its way there, or with an order to it in transit. */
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

/** How many friendly elements stand in a hex. */
function friendlyCount(w: World, hex: number): number {
  let n = 0;
  for (const e of w.elements) if (e.hex === hex && e.side === PLAYER && present(e) > 0) n++;
  return n;
}
