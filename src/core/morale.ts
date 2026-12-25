/**
 * Morale as a social contagion (morale-research-dossier.md).
 *
 * Every element is NOMINAL by default: not happy (there is a war on), not debilitated.
 * Three states overlay that, each with a labour-quality multiplier and a half-life:
 *
 *   high    +15 % quality   half-life 60 min   the residue of a won fight
 *   low     −25 % quality   half-life 180 min  the residue of a lost one
 *   routing   0  quality    half-life 10 min   out of control, running from the
 *                                             nearest threat toward the nearest
 *                                             safe ground; surrenders if overrun
 *
 * States spawn from material conditions, never at random without cause. Today the
 * conditions are the ones the research could ground: contact and cumulative losses
 * (RAND MG191's intensity table, Dupuy's 40 % breakpoint), losing or winning the
 * engagement in the hex, and flank support — a friendly unit in an adjacent hex is
 * the Shils-Janowitz primary group standing next door. Rations, rotation, mail and
 * the propaganda factory are later spawners; their hooks are the same hazard table.
 *
 * The states spread as COMPLEX contagion (Granovetter's thresholds, Centola-Macy's
 * reinforcement): a small per-minute chance per affected adjacent friendly unit,
 * scaled by the receiver's own conditions — an isolated, bleeding unit catches a
 * rout from its neighbour; a fresh, supported one does not (Quarantelli's
 * spectators never catch panic).
 *
 * Routing replaces the old threshold-yield: a routing element leaves its hex at
 * flight speed toward its own ground, fires with nobody, and takes no orders. It
 * recovers control when the state decays (Order 227: 93 % of the men its blocking
 * detachments detained went straight back to their units) — not when suppression
 * crosses back below some line. A routing element with no enemy-free adjacent hex
 * and no open map edge does not rout at all (Quarantelli: panic needs a hope of
 * escape); it stands and fights until it is overrun, and then it surrenders.
 */
import type { Element, MoraleState, World } from './types.ts';
import { FX, idiv } from './int.ts';
import { DESIGN } from '../data/norms.ts';
import { exitToward, yieldHex } from './combat.ts';
import { drawX1E6, SALT } from './rng.ts';
import { grid, neighbors } from './hex.ts';
import { emit, occupancyMasks, present } from './world.ts';

/** The labour-quality multiplier of a morale state, permille of the suppression quality. */
export function moraleQualityPermille(s: MoraleState): number {
  return DESIGN.morale.qualityPermille[s] ?? 1000;
}

/** Is the element in a morale state at all? (nominal = no state, no timer) */
export function isMoraleActive(e: Element): boolean {
  return e.morale !== 'nominal';
}

/** The strength an element's morale state multiplies or cuts. Used by the labour
 *  quality functions in world.ts, which this must not import (cycle). */
export function moraleQualityOf(e: Element): number {
  const q = idiv(moraleQualityPermille(e.morale), 1000);
  return q;
}

/**
 * The morale phase, once per combat sub-step (dt = sub-step seconds). Order:
 * decay, then spawn from material conditions, then contagion. Draws come after
 * every deterministic computation, so the same seed gives the same battle at any
 * tick (A3) — the phase sees whole minutes only, like recovery.
 */
export function moralePhase(w: World, dt: number, now: number = w.clock): void {
  if (dt <= 0) return;
  for (const e of w.elements) decayMorale(w, e, dt, now);
  spawnFromConditions(w, dt, now);
  contagion(w, dt, now);
}

/** Half-life decay of the state timer. Elapsed seconds accumulate, whole minutes
 *  are applied, like recoveryPhase: the same decay whatever the tick (A3). */
export function decayMorale(w: World, e: Element, dt: number, now: number): void {
  if (e.morale === 'nominal') return;
  e.moraleAccS += dt;
  const minutes = idiv(e.moraleAccS, 60);
  e.moraleAccS -= minutes * 60;
  for (let i = 0; i < minutes; i++) {
    const half = DESIGN.morale.halfLifeMin[e.morale] ?? 60;
    // per-minute survival share: 2^(-1/half) in X1E6, folded as an integer power
    e.moraleChargeX1E6 = idiv(e.moraleChargeX1E6 * minuteSurvivalX1E6(half), FX);
    if (e.moraleChargeX1E6 <= DESIGN.morale.decayFloorX1E6) {
      // the state is gone: control returns where it can
      if (e.morale === 'routing') {
        e.morale = 'nominal';
        e.moraleChargeX1E6 = 0;
        if (e.posture === 'yield') {
          e.posture = 'hold';
          e.route = [];
        }
        e.ineffective = false;
        emit(w, { clock: now, kind: 'MoraleState', eid: e.id, hex: e.hex, state: 'nominal', from: 'routing' });
        emit(w, { clock: now, kind: 'ElementRallied', eid: e.id, hex: e.hex });
      } else {
        emit(w, { clock: now, kind: 'MoraleState', eid: e.id, hex: e.hex, state: 'nominal', from: e.morale });
        e.morale = 'nominal';
        e.moraleChargeX1E6 = 0;
      }
      return;
    }
  }
}

/** 2^(-1/halfLife) as an integer X1E6. The selected half-lives (10, 60, 180 min)
 *  are carried as exact integers computed once by hand: 933033, 988514, 996169.
 *  Anything else a scenario tunes to is rounded the same way, by the same rule. */
const KNOWN_SURVIVAL: Record<number, number> = { 10: 933_033, 60: 988_514, 180: 996_169 };
function minuteSurvivalX1E6(halfLifeMin: number): number {
  if (KNOWN_SURVIVAL[halfLifeMin] !== undefined) return KNOWN_SURVIVAL[halfLifeMin];
  // not in the table: round 2^(-1/h) once, deterministically, and keep it
  const v = Math.max(1, Math.min(FX, roundHalfStep(halfLifeMin)));
  KNOWN_SURVIVAL[halfLifeMin] = v;
  return v;
}

/** Integer path to round(2^(-1/h) * 1e6) without / or Math.pow in the hot code:
 *  the exponent is small, so square-and-multiply on fixed-point X1E3 suffices. */
function roundHalfStep(h: number): number {
  // 2^(-1000/h) in thousandths, then squared up: h is minutes, 1..10000
  // x = 2^(-1/h); ln2/h computed as 693147/h in X1E6, then exp via 8 squarings
  // of a linear start (Newton is overkill for a TUNE constant; exactness only
  // matters in that the same h always gives the same integer).
  let logX1E9 = idiv(693_147_000, h); // ln2/h in X1E9
  // exp(-x) = 1 - x + x²/2 - ... with x = logX1E9/1e9; three terms, then clamp
  const x1E9 = logX1E9;
  const t2 = idiv(x1E9 * x1E9, 2_000_000_000);
  const t3 = idiv(t2 * x1E9, 3_000_000_000);
  const e1E9 = 1_000_000_000 - x1E9 + t2 - t3;
  return idiv(e1E9, 1000); // back to X1E6
}

/** Set a morale state, with its charge at full. Returns false if the state cannot
 *  be entered (routing needs a way out). */
export function setMorale(w: World, e: Element, state: MoraleState, now: number, cause: string): boolean {
  if (state === 'routing') {
    const masks = occupancyMasks(w);
    if (exitToward(w, e, masks) === null) return false; // no hope of escape: no rout
    startRouting(w, e, now, cause);
    return true;
  }
  const from = e.morale;
  e.morale = state;
  e.moraleChargeX1E6 = FX;
  e.moraleAccS = 0;
  emit(w, { clock: now, kind: 'MoraleState', eid: e.id, hex: e.hex, state, from, reason: cause });
  return true;
}

/** Routing: out of control, running toward its own ground. The hex is given up at
 *  flight speed through the same yield machinery (posture 'yield', one hex toward
 *  the rally point), orders are refused, nobody fires. */
function startRouting(w: World, e: Element, now: number, cause: string): void {
  const from = e.morale;
  e.morale = 'routing';
  e.moraleChargeX1E6 = FX;
  e.moraleAccS = 0;
  e.ineffective = true;
  const masks = occupancyMasks(w);
  const target = exitToward(w, e, masks);
  yieldHex(w, e, now); // sets posture 'yield' and the leg, or pins us in place
  emit(w, { clock: now, kind: 'MoraleState', eid: e.id, hex: e.hex, state: 'routing', from, reason: cause });
  emit(w, { clock: now, kind: 'Rout', eid: e.id, hex: e.hex, to: target ?? e.hex });
}

/**
 * Spawning from material conditions. Evaluated per whole minute of the sub-step,
 * for every element in enemy contact (the state of the fight is where the
 * research points), plus the win/lose events of the last sub-step.
 */
function spawnFromConditions(w: World, dt: number, now: number): void {
  const minutes = Math.max(1, idiv(dt, 60));
  const masks = occupancyMasks(w);
  for (const e of w.elements) {
    if (present(e) <= 0 || e.left) continue;
    if (e.morale === 'routing') continue; // already out of control
    const inContact = (masks[e.hex] & (1 << (1 - e.side))) !== 0;
    if (!inContact) continue;
    const strength = e.roster - e.casualtyCount;
    if (strength <= 0) continue;
    const lossSharePct = idiv(100 * e.casualtyCount, e.roster);
    // routing hazard: the contact rate, multiplied past the loss breakpoint (Dupuy):
    // ×0.5 per percentage point over 40 %, folded in X1E6 so nothing rounds away
    const overPoints = Math.max(0, lossSharePct - DESIGN.morale.routLossSharePct);
    const multX1E6 = FX + overPoints * DESIGN.morale.routLossSteepnessX1E6;
    const hazard = idiv(DESIGN.morale.routSpawnPerContactMinX1E6 * multX1E6, FX);
    const pRout = Math.min(FX, hazard * minutes);
    if (drawX1E6(pRout, w.seed, now, e.id, SALT.moraleRout)) {
      setMorale(w, e, 'routing', now, 'contact-and-losses');
      continue;
    }
    // low-morale hazard for a unit that just lost its fight (a Withdrawal or
    // Ineffective of an element in its hex last sub-step is the marker we have)
    if (e.morale === 'nominal' && lostFightRecently(w, e, now)) {
      const pLow = Math.min(FX, DESIGN.morale.lowSpawnPerContactMinX1E6 * minutes);
      if (drawX1E6(pLow, w.seed, now, e.id, SALT.moraleLow)) {
        setMorale(w, e, 'low', now, 'lost-engagement');
      }
    }
  }
  // the other side of the same event: a unit whose enemy broke gets high morale
  for (const e of w.elements) {
    if (present(e) <= 0 || e.left || e.morale !== 'nominal') continue;
    const masks2 = occupancyMasks(w);
    if ((masks2[e.hex] & (1 << (1 - e.side))) !== 0) continue; // still in contact
    if (wonFightRecently(w, e, now)) {
      if (drawX1E6(DESIGN.morale.highSpawnOnWinX1E6, w.seed, now, e.id, SALT.moraleHigh)) {
        setMorale(w, e, 'high', now, 'won-engagement');
      }
    }
  }
}

/** An engagement in the element's own hex ended with a friendly element yielding
 *  or breaking in the last minute — the element was in that fight and lost it. */
function lostFightRecently(w: World, e: Element, now: number): boolean {
  return w.events.some(
    (ev) =>
      ev.clock > now - 60 &&
      ev.hex === e.hex &&
      (ev.kind === 'ElementIneffective' || ev.kind === 'Withdrawal') &&
      ev.eid !== undefined &&
      w.elements[ev.eid]?.side === e.side &&
      ev.eid !== e.id,
  );
}

/** An engagement in the element's hex just ended and the element still stands
 *  there: the enemy has gone (that is what ended it), so its side won the fight.
 *  The EngagementEnd marker is the engine's own word for it — no second-guessing
 *  windows of withdrawal events that may have fired minutes earlier. */
function wonFightRecently(w: World, e: Element, now: number): boolean {
  return w.events.some(
    (ev) => ev.clock > now - 60 && ev.kind === 'EngagementEnd' && ev.hex === e.hex,
  );
}

/**
 * Contagion: for every nominal element, the per-minute chance of catching a state
 * from each affected adjacent friendly unit, scaled by the receiver's own
 * conditions — isolation multiplies, flank support divides. Routing spreads only
 * its panic; high and low spread their own states.
 */
function contagion(w: World, dt: number, now: number): void {
  const minutes = Math.max(1, idiv(dt, 60));
  const g = grid(w);
  const masks = occupancyMasks(w);
  for (const e of w.elements) {
    if (present(e) <= 0 || e.left) continue;
    if (e.morale !== 'nominal') continue; // already in a state: no second infection
    let sourcesHigh = 0;
    let sourcesLow = 0;
    let sourcesRouting = 0;
    let friendlyAdjacent = 0;
    for (const h of neighbors(g, e.hex)) {
      for (const o of w.elements) {
        if (o.side !== e.side || present(o) <= 0 || o.hex !== h) continue;
        friendlyAdjacent++;
        if (o.morale === 'high') sourcesHigh++;
        else if (o.morale === 'low') sourcesLow++;
        else if (o.morale === 'routing') sourcesRouting++;
      }
    }
    if (sourcesHigh + sourcesLow + sourcesRouting === 0) continue;
    // receiver's own threshold: isolation multiplies, support divides (floor 50 %).
    // The gate is a RATIO in X1E6 (1e6 = unchanged), applied by division.
    let gateX1E6 = FX;
    if (friendlyAdjacent === 0) {
      gateX1E6 = DESIGN.morale.contagionIsolationMultX1E6; // 3x (Shils-Janowitz)
    } else {
      // each adjacent friendly unit halves the gate, floored at the support share
      let share = FX;
      for (let i = 0; i < friendlyAdjacent; i++) {
        share = Math.max(idiv(FX * DESIGN.morale.contagionSupportDivPermille, 1000), idiv(share, 2));
      }
      gateX1E6 = share;
    }
    const per = DESIGN.morale.contagionPerMinPerSourceX1E6;
    const tryCatch = (sources: number, state: MoraleState, salt: number): void => {
      if (sources <= 0) return;
      const p = Math.min(FX, idiv(per * sources * minutes * gateX1E6, FX));
      if (drawX1E6(p, w.seed, now, e.id * 31 + sources, salt)) {
        setMorale(w, e, state, now, 'contagion');
      }
    };
    tryCatch(sourcesRouting, 'routing', SALT.moraleRout);
    if (e.morale === 'nominal') tryCatch(sourcesLow, 'low', SALT.moraleLow);
    if (e.morale === 'nominal') tryCatch(sourcesHigh, 'high', SALT.moraleHigh);
    void masks;
  }
}

/**
 * Surrender: a routing element that is overrun — an enemy element fully enters its
 * hex — and still has no way out (no enemy-free adjacent hex, no open map edge)
 * is captured. POWs are pinned for M0: captured = destroyed, minus the men.
 */
export function checkSurrender(w: World, now: number = w.clock): void {
  const masks = occupancyMasks(w);
  for (const e of w.elements) {
    if (present(e) <= 0 || e.left || e.morale !== 'routing') continue;
    const enemyBit = 1 << (1 - e.side);
    if ((masks[e.hex] & enemyBit) === 0) continue; // not overrun
    if (exitToward(w, e, masks) !== null) continue; // still a way out: keep running
    // caught: the enemy is in the hex and every door is held
    const men = present(e);
    e.captured = true;
    e.left = true; // gone from the map's business, but not "left the field" honours
    e.posture = 'ineffective';
    e.route = [];
    emit(w, { clock: now, kind: 'Surrender', eid: e.id, hex: e.hex, men });
  }
}
