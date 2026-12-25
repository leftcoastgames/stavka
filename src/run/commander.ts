/**
 * The pack commander: a deterministic policy that reads the world and issues the
 * orders each scenario's intent needs. It is the scenario-pack counterpart of the
 * demo's script.ts, generic over intents instead of one map.
 *
 * Like script.ts it is NOT part of the simulation: it produces an order log, and
 * replaying that log reproduces the battle without the policy (spec §13).
 *
 * One policy, parameterised by an intent:
 *
 *   take     march the nearest idle company to each objective hex, one per hex,
 *            and hold what is taken (the default; mirrors the demo commander)
 *   breakout every idle company marches to the map edge its line of retreat leaves
 *            by, and off it (exitUnits scenarios)
 *   hunt     close with the nearest enemy unit and destroy it (annihilate
 *            scenarios); re-tasks as soon as a target dies or leaves
 *   probe    one company advances to make contact and holds; the others stand by
 *            (the fighting-retreat experiment: the probe applies its own order)
 */
import type { OrderInput, Scenario, World } from '../core/types.ts';
import { PLAYER, isExit } from '../core/types.ts';
import { bfsPath, grid, hexDistance } from '../core/hex.ts';
import { occupancyMasks, present } from '../core/world.ts';

export type Intent = 'take' | 'breakout' | 'hunt' | 'probe';

export interface CommanderPolicy {
  intent: Intent;
  /** the element that must get out (breakout), or the probe element (probe) */
  focus?: number;
}

/** What a scenario wants the player to do, read off its victory kind. */
export function intentOf(s: Scenario): CommanderPolicy {
  if (s.victory.exitUnits !== undefined && s.victory.exitUnits.length > 0) {
    if (s.victory.side === PLAYER) {
      // a player unit has to leave the map: breakout (the pocket, the breakout)
      return { intent: 'breakout', focus: s.victory.exitUnits[0] };
    }
    // enemy units are trying to leave: hunt them down before they get off
    return { intent: 'hunt' };
  }
  if (s.victory.annihilate && s.victory.side === PLAYER) return { intent: 'hunt' };
  return { intent: 'take' };
}

/** The orders a commander gives this tick. At most one order per unit, deterministic. */
export function commanderOrders(w: World, policy: CommanderPolicy): OrderInput[] {
  switch (policy.intent) {
    case 'breakout':
      return breakoutOrders(w, policy.focus as number);
    case 'hunt':
      return huntOrders(w);
    case 'probe':
      return [];
    default:
      return takeOrders(w);
  }
}

function companies(w: World): World['elements'][number][] {
  return w.elements.filter((e) => e.side === PLAYER && e.directive === 'player' && present(e) > 0 && !e.left);
}

function idle(w: World, e: World['elements'][number], masks: Uint8Array, enemyBit: number): boolean {
  if (e.ineffective || e.posture !== 'hold' || e.route.length > 0) return false;
  if (masks[e.hex] & enemyBit) return false; // in contact: it is fighting, not available
  if (w.runners.some((r) => r.order.eid === e.id)) return false; // an order is already on its way
  return true;
}

function moveOrder(w: World, e: World['elements'][number], to: number): OrderInput | null {
  const path = bfsPath(grid(w), e.hex, to, w.passable, null);
  if (!path || path.length === 0) return null;
  return { eid: e.id, kind: 'move', route: [e.hex, ...path] };
}

/** take: every objective hex gets the nearest idle company; one per hex. */
function takeOrders(w: World): OrderInput[] {
  const masks = occupancyMasks(w);
  const enemyBit = 1 << (1 - PLAYER);
  const objectives = w.scenario.victory.objectiveHexes;
  const orders: OrderInput[] = [];
  const taken = new Set<number>();
  for (const hex of objectives) {
    if (claimed(w, hex, taken)) continue;
    let best: World['elements'][number] | null = null;
    let bestD = Number.MAX_SAFE_INTEGER;
    for (const e of companies(w)) {
      if (!idle(w, e, masks, enemyBit)) continue;
      const d = hexDistance(grid(w), e.hex, hex);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) continue;
    const o = moveOrder(w, best, hex);
    if (!o) continue;
    orders.push(o);
    taken.add(best.id);
  }
  return orders;
}

/** An objective is spoken for when a friendly element is in it, on its way there,
 *  or has an order to go there in transit. */
function claimed(w: World, hex: number, taken: Set<number>): boolean {
  for (const e of companies(w)) {
    if (e.hex === hex) return true;
    if (taken.has(e.id)) return true;
    if (e.route.length > 0 && e.route[e.route.length - 1] === hex) return true;
  }
  for (const r of w.runners) {
    if (r.order.kind === 'move' && r.order.route.length > 0 && r.order.route[r.order.route.length - 1] === hex) return true;
  }
  return false;
}

/** breakout: the focus element marches to the map edge and off the field; every
 *  other company closes with the nearest enemy to cover the withdrawal. */
function breakoutOrders(w: World, focus: number): OrderInput[] {
  const orders: OrderInput[] = [];
  const e = w.elements[focus];
  if (!e || present(e) <= 0 || e.left || e.ineffective) return [];
  const masks = occupancyMasks(w);
  const enemyBit = 1 << (1 - PLAYER);
  if (idle(w, e, masks, enemyBit)) {
    const g = grid(w);
    const cols = w.scenario.map.cols;
    const edge = e.retreatEdge;
    if (edge !== undefined) {
      const col = e.hex % cols;
      if (col === (edge === 'west' ? 0 : cols - 1)) {
        orders.push({ eid: e.id, kind: 'move', route: [e.hex, edge === 'west' ? -1 : -2] });
      } else {
        // march to the nearest hex on the line of retreat's edge, around the enemy
        const avoid = new Uint8Array(g.n);
        for (let h = 0; h < g.n; h++) avoid[h] = masks[h] & enemyBit ? 1 : 0;
        let best = -1;
        let bestD = Number.MAX_SAFE_INTEGER;
        for (let h = 0; h < g.n; h++) {
          const c = h % cols;
          if (c !== (edge === 'west' ? 0 : cols - 1) || !w.passable[h]) continue;
          const path = bfsPath(g, e.hex, h, w.passable, avoid) ?? bfsPath(g, e.hex, h, w.passable, null);
          if (!path) continue;
          const d = path.length;
          if (d < bestD) {
            bestD = d;
            best = h;
          }
        }
        if (best >= 0) {
          const path = bfsPath(g, e.hex, best, w.passable, avoid) ?? bfsPath(g, e.hex, best, w.passable, null);
          if (path && path.length > 0) orders.push({ eid: e.id, kind: 'move', route: [e.hex, ...path] });
        }
      }
    }
  }
  orders.push(...huntOrders(w, focus));
  return orders;
}

/** hunt: every idle company closes with its nearest living enemy. */
function huntOrders(w: World, except?: number): OrderInput[] {
  const masks = occupancyMasks(w);
  const enemyBit = 1 << (1 - PLAYER);
  const foes = w.elements.filter((e) => e.side !== PLAYER && present(e) > 0 && !e.left);
  if (foes.length === 0) return [];
  const orders: OrderInput[] = [];
  for (const e of companies(w)) {
    if (e.id === except) continue;
    if (!idle(w, e, masks, enemyBit)) continue;
    let best = -1;
    let bestD = Number.MAX_SAFE_INTEGER;
    for (const f of foes) {
      const d = hexDistance(grid(w), e.hex, f.hex);
      if (d < bestD) {
        bestD = d;
        best = f.hex;
      }
    }
    if (best < 0) continue;
    const o = moveOrder(w, e, best);
    if (o) orders.push(o);
  }
  return orders;
}
