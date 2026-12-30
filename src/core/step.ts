/**
 * The reducer: `step(world, orders)` is the only entry that changes the world and advances exactly
 * one tick, sub-stepped at 60 s max through arrivals, orders, enemy plan, yields, labour, movement, combat,
 * recovery, morale and victory — the battle depends on the clock, not the tick (A3), and a head never fires in a sub-step it marched in.
 */
import type { OrderInput, ReportRow, Side, World } from './types.ts';
import { PLAYER } from './types.ts';
import { combatPhase, retryYields } from './combat.ts';
import { FX, fxDiv, idiv } from './int.ts';
import { labourPhase } from './factory.ts';
import { movementPhase } from './movement.ts';
import { ordersPhase, submitOrder } from './orders.ts';
import { enemyPhase } from './plan.ts';
import { checkSurrender, moralePhase } from './morale.ts';
import { alive, effectivenessX1E6, emit, present, stampPositions, suppressionPct } from './world.ts';
import { DESIGN, div, SUPPRESSION_DECAY_PER_MIN_X1E6, RATION_KCAL_PER_DAY, WATER_ML_PER_DAY } from '../data/norms.ts';

/** Advance the world one tick: sub-step the phases, then supply and report on their cadence. */
export function step(w: World, orders: OrderInput[] = []): void {
  if (w.over) return;
  const dt = w.scenario.time.baseTickS;
  for (const o of orders) submitOrder(w, o);
  // Orders, movement, fire and recovery advance together in sub-steps of at
  // most DESIGN.combatSubstepMaxS. An order is applied in the sub-step its
  // runner arrives in, a unit fights from the sub-step it enters a hex, and the
  // suppression a sub-step's fire lays down is decayed in that same sub-step:
  // the battle depends on the clock, not on the tick (A3).
  for (let done = 0; done < dt; ) {
    const sdt = Math.min(DESIGN.combatSubstepMaxS, dt - done);
    const now = w.clock + done;
    arrivalsPhase(w, now);
    ordersPhase(w, sdt, now);
    enemyPhase(w, now);
    retryYields(w, now);
    const labour = labourPhase(w, now);
    movementPhase(w, sdt, now, labour);
    stampPositions(w); // continuous positions track the march machinery (M1.0; M1.1 inverts this)
    combatPhase(w, sdt, now, labour);
    recoveryPhase(w, sdt, now);
    moralePhase(w, sdt, now);
    checkSurrender(w, now + sdt); // overrun while routing: caught if no way out
    victoryPhase(w, sdt, now + sdt); // counted per sub-step, stamped when the sub-step ends
    if (w.over) break;
    done += sdt;
  }
  const cad = w.scenario.cadence;
  const t = w.tick + 1; // this step is the (tick+1)-th
  const end = w.clock + dt;
  if (!w.over && t % cad.supply === 0) supplyPhase(w, dt * cad.supply, end);
  if (!w.over && t % cad.report === 0) reportPhase(w, end);
  w.clock = end;
  w.tick = t;
  if (!w.over && w.clock >= w.scenario.time.durationS) {
    w.over = true;
    if (w.winner === null) {
      w.winner = w.scenario.victory.side === PLAYER ? 1 : 0;
      emit(w, { clock: w.clock, kind: 'TimeExpired', side: w.winner });
    }
  }
}

/** Reinforcements whose arrival time has come march on and take part; arriving into a held hex closes on the contact. */
export function arrivalsPhase(w: World, now: number = w.clock): void {
  for (const e of w.elements) {
    if (e.arrived || e.left || now < e.arriveAtS) continue;
    e.arrived = true;
    let opposed = false;
    for (const o of w.elements) if (o.side !== e.side && o.hex === e.hex && present(o) > 0) opposed = true;
    if (opposed) e.posture = 'move';
    emit(w, { clock: now, kind: 'Arrival', eid: e.id, hex: e.hex, side: e.side });
  }
}

/** Carried rations and water are consumed (A7: carried load only, no resupply). `now` is the end of the period. */
export function supplyPhase(w: World, dt: number, now: number = w.clock + dt): void {
  for (const e of w.elements) {
    const p = present(e);
    if (p <= 0) continue;
    // X1E6 kcal / ml for the period: p × norm/day × dt × 10^6 / 86 400 = p × norm × dt × 10^4 / 864.
    // Exact to one unit (10^-6 kcal or ml) per period for any dt.
    const kcal = div(p * RATION_KCAL_PER_DAY * dt * 10_000, 864);
    const ml = div(p * WATER_ML_PER_DAY * dt * 10_000, 864);
    if (e.foodKcalX1E6 > 0 && e.foodKcalX1E6 <= kcal && !(e.shortageSeen & 8)) {
      e.shortageSeen |= 8;
      emit(w, { clock: now, kind: 'Shortage', eid: e.id, hex: e.hex, reason: 'rations exhausted' });
    }
    if (e.waterMlX1E6 > 0 && e.waterMlX1E6 <= ml && !(e.shortageSeen & 4)) {
      e.shortageSeen |= 4;
      emit(w, { clock: now, kind: 'Shortage', eid: e.id, hex: e.hex, reason: 'water exhausted' });
    }
    e.foodKcalX1E6 = Math.max(0, e.foodKcalX1E6 - kcal);
    e.waterMlX1E6 = Math.max(0, e.waterMlX1E6 - ml);
  }
}

/** One recovery step: a whole simulated minute, whatever the tick (A3). */
export const RECOVERY_STEP_S = 60;

/** Suppression decays by half-life minutes on min(suppressed, effective); broken units rally past the contact-aware threshold. */
export function recoveryPhase(w: World, dt: number, now: number = w.clock): void {
  for (const e of w.elements) {
    e.recoverAccS += dt;
    let minutes = idiv(e.recoverAccS, RECOVERY_STEP_S);
    e.recoverAccS -= minutes * RECOVERY_STEP_S;
    while (minutes-- > 0 && e.suppressionX1E6 > 0) {
      const strength = present(e) * FX;
      const eff = strength - e.suppressionX1E6;
      const basis = Math.max(0, Math.min(e.suppressionX1E6, Math.max(eff, idiv(strength, 4))));
      let decay = idiv(basis * SUPPRESSION_DECAY_PER_MIN_X1E6, FX);
      if (decay === 0) decay = 1;
      e.suppressionX1E6 = Math.max(0, e.suppressionX1E6 - decay);
    }
    // A unit broken by suppression comes back in two ways, both grounded (morale
    // dossier §6, §8): out of contact it recovers control as soon as its men can
    // act again (the Order 227 ledger: 93 % of detained men went straight back to
    // their units — being out of the fight is not a long hospital stay); still in
    // contact it stays down while the fire is on it (Quarantelli: the men who
    // cannot see a way out do not rise), and rises only past a quarter of its
    // strength. A unit still on its withdrawal leg (posture 'yield') is not rallied
    // by this: the leg ends first, then the men collect themselves.
    // A routing unit's return is its morale state, not this (morale.ts decayMorale).
    if (e.ineffective && e.posture === 'ineffective' && e.morale !== 'routing') {
      const inContact = w.contactHexes.includes(e.hex);
      // out of contact: one man able to act (X1E6 = FX); in contact: the rally share of strength
      const threshold = inContact ? idiv(present(e) * FX * DESIGN.rallyInContactSharePct, 100) : FX;
      if (effectivenessX1E6(e) >= threshold) {
        e.ineffective = false;
        e.posture = 'hold';
        emit(w, { clock: now, kind: 'ElementRallied', eid: e.id, hex: e.hex });
      }
    }
  }
}

/** A12 victory: hold the objectives N turns, or the pack's exitUnits/annihilate kinds; time expiry hands the win to the other side. */
export function victoryPhase(w: World, dt: number, now: number = w.clock + dt): void {
  const v = w.scenario.victory;
  if (v.exitUnits !== undefined) {
    const units = v.exitUnits.map((id) => w.elements[id]);
    if (units.some((e) => !e.left && alive(e) <= 0)) return decide(w, ((1 - v.side) as Side), 'a unit that had to get out was destroyed', now);
    if (units.length > 0 && units.every((e) => e.left)) return decide(w, v.side, 'every unit that had to get out left the map', now);
    return;
  }
  if (v.annihilate) {
    const foes = w.elements.filter((e) => e.side !== v.side);
    if (foes.some((e) => e.left)) return decide(w, ((1 - v.side) as Side), 'an enemy unit got off the map', now);
    if (foes.length > 0 && foes.every((e) => alive(e) <= 0)) return decide(w, v.side, 'no enemy unit left on the map', now);
    return;
  }
  // With no objectives nothing can be held: such a scenario only ends by time.
  const held = v.objectiveHexes.length > 0 && v.objectiveHexes.every((h) => objectiveHeld(w, h, v.side));
  const before = w.holdX;
  w.holdX = held ? w.holdX + dt : 0;
  const turnS = w.scenario.time.turnS;
  if (held && idiv(before, turnS) !== idiv(w.holdX, turnS)) {
    emit(w, { clock: now, kind: 'ObjectiveTurnHeld', turn: idiv(w.holdX, turnS) });
  }
  if (w.holdX >= v.holdTurns * turnS) decide(w, v.side, `objective hexes held for ${v.holdTurns} turn(s)`, now);
}

/** End the world with a winner and the reason. */
function decide(w: World, side: Side, reason: string, now: number): void {
  w.over = true;
  w.winner = side;
  emit(w, { clock: now, kind: 'Victory', side, reason });
}

/** Held = at least one element of `side` in the hex and none of the other side. */
export function objectiveHeld(w: World, hex: number, side: Side): boolean {
  let friendly = false;
  for (const e of w.elements) {
    if (e.hex !== hex || present(e) <= 0) continue;
    if (e.side === side) friendly = true;
    else return false;
  }
  return friendly;
}

/** The period report covers everything up to `now`, the end of the tick it is written in. */
export function reportPhase(w: World, now: number = w.clock): void {
  emit(w, { clock: now, kind: 'Report', rows: situationRows(w) });
}

/** A period, staff-style situation summary: losses and state per element. */
export function situationRows(w: World): ReportRow[] {
  return w.elements.map((e) => ({
    eid: e.id,
    present: present(e),
    losses: e.casualtyCount,
    rifleRounds: fxDiv(e.rifleRoundsX1E6),
    smgRounds: fxDiv(e.smgRoundsX1E6),
    suppressionPct: suppressionPct(e),
    // the complement of the suppression share, so the two columns always add up to 100
    effectivenessPct: Math.max(0, 100 - suppressionPct(e)),
    posture: e.posture,
    hex: e.hex,
  }));
}

/** Total casualties a side has suffered. */
export function sideLosses(w: World, side: Side): number {
  let n = 0;
  for (const e of w.elements) if (e.side === side) n += e.casualtyCount;
  return n;
}
