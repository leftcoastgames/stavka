/**
 * Combat (A2, A4, A5, A6, A14): clusters are resolved hex by hex.
 *
 * A cluster is a hex containing elements of both sides. Every element in it is
 * a factory (spec §6): it consumes ammunition (stock), labour and capital (the
 * weapons) and produces two outputs — casualties inflicted and suppression.
 *
 *   fire volume   = weapons served × rounds-per-contact-hour norm × Leontief frac
 *   suppression   = volume × SUPPRESSION_PER_ROUND / target resistance      (man-equivalents)
 *   casualties    = volume × CASUALTIES_PER_ROUND × marksmanship × labour
 *                   quality / target resistance                             (expected value,
 *                                                                         drawn per soldier)
 *
 * The factory is the universal one of factory.ts, and it draws on one labour budget
 * per element. The men who are marching this sub-step do not serve weapons: out of
 * contact nothing is fought, an element holding in contact fires with everyone, and
 * an element in contact that is not holding fires with its fire base while the rest
 * close (factory.ts `planLabour`). A withdrawing element fires with nobody.
 *
 * Labour quality (A6) is 1 - suppressed/strength. It scales aimed fire and
 * movement. Suppression output follows the VOLUME of fire, not the firer's
 * labour quality: suppressive fire is area fire, it does not need aim. Without
 * that rule two units pin each other to a stable fraction and a hex never
 * changes hands (see README, "suppression dynamics").
 *
 * Suppression decays with a 1-hour half-life at a rate proportional to
 * min(suppressed, effective): the men still on their feet are the ones who get
 * the pinned ones moving again. Past the half-strength point recovery shrinks
 * and the element collapses, which is when effectiveness reaches zero and it
 * yields the hex.
 */
import type { Element, World } from './types.ts';
import { isExit } from './types.ts';
import { FX, fxDiv, idiv } from './int.ts';
import {
  CASUALTIES_PER_ROUND_X1E6,
  DESIGN,
  SKILL_BASELINE,
  SUPPRESSION_PER_ROUND_X1E6,
  WEAPONS,
} from '../data/norms.ts';
import { hexDistance, neighbors } from './hex.ts';
import { resetLeg } from './movement.ts';
import { drawX1E6, SALT } from './rng.ts';
import { crewed, fightHeads, issue, type LabourPlan, planLabour } from './factory.ts';
import {
  effectivenessX1E6,
  emit,
  exitHex,
  grid,
  meanMarksmanshipX100,
  occupancyMasks,
  onEdge,
  present,
  qualityX1E6,
  resistPermille,
} from './world.ts';

export interface Served {
  rifle: number;
  smg: number;
  lmg: number;
  hmg: number;
}

/**
 * Weapons that can be crewed by the heads offered to combat (Leontief on labour).
 * The heads are the element's men who are not marching this sub-step; an element
 * in contact that is not holding offers only its fire base (factory.ts).
 */
export function servedWeapons(e: Element, heads: number = present(e)): Served {
  let rest = heads;
  const lmg = crewed(e.counts.lmg, WEAPONS.lmg.crew, rest);
  rest -= lmg * WEAPONS.lmg.crew;
  const hmg = crewed(e.counts.hmg, WEAPONS.hmg.crew, rest);
  rest -= hmg * WEAPONS.hmg.crew;
  const smg = crewed(e.counts.smg, 1, rest);
  rest -= smg;
  const rifle = crewed(e.counts.rifle, 1, rest);
  return { rifle, smg, lmg, hmg };
}

/** Rounds per hour the element needs from each pool at full supply, X1E6 rounds/hour. */
export function hourlyNeedX1E6(s: Served): [number, number] {
  const r1 =
    s.rifle * WEAPONS.rifle.roundsPerHourX1E6 + s.lmg * WEAPONS.lmg.roundsPerHourX1E6 + s.hmg * WEAPONS.hmg.roundsPerHourX1E6;
  return [r1, s.smg * WEAPONS.smg.roundsPerHourX1E6];
}

/** A4 parameter, exposed for reports: expected casualties this element inflicts
 * per labour-hour on an unprotected target (resistance 1000), X1E6.
 * For the reference company at marksmanship 50 this is 21 600 (2.16 % per labour-hour). */
export function inflictPerLaborHourX1E6(w: World, e: Element): number {
  const [r1, r2] = hourlyNeedX1E6(servedWeapons(e));
  const skill = idiv(meanMarksmanshipX100(w, e) * FX, SKILL_BASELINE * 100);
  // rounds/h (X1E6) × CASUALTIES_PER_ROUND (X1E6) = casualties/h × 10^12; kept as X1E6 casualties/h
  const perHourX1E6 = fxDiv(idiv((r1 + r2) * CASUALTIES_PER_ROUND_X1E6, FX) * skill);
  const p = present(e);
  return p <= 0 ? 0 : idiv(perHourX1E6, p);
}

/** Take the whole units earned so far out of a per-pool need accumulator (X1E6 × seconds);
 *  the remainder stays in the accumulator. */
function divAcc(e: Element, pool: 0 | 1, secondsPerUnit: number): number {
  const v = e.needAccX1E6[pool];
  const take = idiv(v, secondsPerUnit);
  e.needAccX1E6[pool] = v - take * secondsPerUnit;
  return take;
}

/** Elements in a hex, ascending by id. */
export function elementsInHex(w: World, hex: number): Element[] {
  const out: Element[] = [];
  for (const e of w.elements) if (e.hex === hex && present(e) > 0) out.push(e);
  return out;
}

/** Hexes that contain both sides right now, ascending. */
export function findClusters(w: World): number[] {
  const n = w.cols * w.rows;
  const seen = new Uint8Array(n);
  for (const e of w.elements) {
    if (present(e) > 0) seen[e.hex] |= 1 << e.side;
  }
  const out: number[] = [];
  for (let h = 0; h < n; h++) if (seen[h] === 3) out.push(h);
  return out;
}

/**
 * One combat sub-step for every cluster. `dt` is at most DESIGN.combatSubstepMaxS
 * (the reducer splits the tick); `now` is the clock at the start of the sub-step,
 * used for every event and for the casualty draws, so different tick sizes never
 * share a draw. `plans` is the labour plan of the sub-step (factory.ts): the heads
 * each element is marching with do not fire.
 */
export function combatPhase(w: World, dt: number, now: number, plans?: LabourPlan[]): void {
  const clusters = findClusters(w);
  for (const h of clusters) {
    if (!w.contactHexes.includes(h)) {
      emit(w, { clock: now, kind: 'Contact', hex: h, eids: elementsInHex(w, h).map((e) => e.id) });
    }
  }
  for (const h of w.contactHexes) {
    if (!clusters.includes(h)) emit(w, { clock: now, kind: 'EngagementEnd', hex: h });
  }
  w.contactHexes = clusters;
  const masks = plans ? null : occupancyMasks(w);
  for (const h of clusters) substep(w, h, elementsInHex(w, h), dt, now, plans, masks);
}

function substep(w: World, hex: number, ids: Element[], dt: number, now: number, plans?: LabourPlan[], masks?: Uint8Array | null): void {
  const n = ids.length;
  // Working rows for this cluster, indexed like `ids` (arrays, not hash maps: A10).
  const volumeX1E6 = new Array<number>(n).fill(0);
  const skillAimX1E6 = new Array<number>(n).fill(0);
  const resistPm = new Array<number>(n).fill(0);
  const supGainX1E6 = new Array<number>(n).fill(0);
  const casExpX1E9 = new Array<number>(n).fill(0);

  // ---- pass 1: every element runs its factory and consumes ammunition ----
  for (let i = 0; i < n; i++) {
    const e = ids[i];
    e.lastVolumeX1E6 = 0;
    resistPm[i] = resistPermille(w, e);
    e.lastResistPermille = resistPm[i];
    const p = present(e);
    const eff = effectivenessX1E6(e);
    if (p <= 0 || eff <= 0) continue; // combat-ineffective: no output
    // labour: only the heads that are not marching serve the weapons
    const s = servedWeapons(e, fightHeads(plans ? plans[e.id] : planLabour(w, e, masks as Uint8Array)));
    const [need1, need2] = hourlyNeedX1E6(s);
    e.lastInflictPerLaborHourX1E6 = inflictPerLaborHourX1E6(w, e);

    // need this sub-step, with a carry so consumption over time is exact for any tick
    e.needAccX1E6[0] += need1 * dt;
    const take1 = divAcc(e, 0, 3600);
    e.needAccX1E6[1] += need2 * dt;
    const take2 = divAcc(e, 1, 3600);

    // stock: each pool is issued what it has of what the process needs (factory.ts)
    const { gotX1E6: got1, fracX1E6: frac1 } = issue(take1, e.rifleRoundsX1E6);
    const { gotX1E6: got2, fracX1E6: frac2 } = issue(take2, e.smgRoundsX1E6);

    // A14: process fallback. Out of rifle-calibre ammunition -> meleeAssault.
    const wasMelee = e.melee;
    e.melee = take1 > 0 && frac1 < DESIGN.meleeFracX1E6;
    if (e.melee && !wasMelee) emit(w, { clock: now, kind: 'MeleeFallback', eid: e.id, hex });
    if (take1 > 0 && frac1 < FX && !(e.shortageSeen & 1)) {
      e.shortageSeen |= 1;
      emit(w, { clock: now, kind: 'Shortage', eid: e.id, hex, reason: 'rifle-calibre rounds' });
    }
    if (take2 > 0 && frac2 < FX && !(e.shortageSeen & 2)) {
      e.shortageSeen |= 2;
      emit(w, { clock: now, kind: 'Shortage', eid: e.id, hex, reason: 'pistol-calibre rounds' });
    }

    const vol1 = e.melee ? fxDiv(take1 * DESIGN.meleeOutputX1E6) : got1;
    // Rounds taken are spent whether they were fired or carried into an assault.
    e.rifleRoundsX1E6 -= got1;
    e.smgRoundsX1E6 -= got2;
    const volume = vol1 + got2;
    e.lastVolumeX1E6 = volume;

    // aimed fire: marksmanship × labour quality
    const aim = qualityX1E6(e);
    e.lastAimX1E6 = aim;
    const skill = idiv(meanMarksmanshipX100(w, e) * FX, SKILL_BASELINE * 100);
    volumeX1E6[i] = volume;
    skillAimX1E6[i] = fxDiv(skill * aim);
  }

  // ---- pass 2: distribute outputs over the targets in the hex ----
  for (let i = 0; i < n; i++) {
    const vol = volumeX1E6[i];
    if (vol <= 0) continue;
    const side = ids[i].side;
    let totalPresent = 0;
    for (let j = 0; j < n; j++) if (ids[j].side !== side) totalPresent += present(ids[j]);
    if (totalPresent <= 0) continue;
    for (let j = 0; j < n; j++) {
      const t = ids[j];
      if (t.side === side) continue;
      const share = idiv(present(t) * FX, totalPresent);
      const rt = resistPm[j];
      // suppression: volume × man-equivalents per round ÷ resistance
      //   (s0 = milli-rounds this sub-step; s0 × SPR = man-equivalents × 10^9)
      const s0 = idiv(vol, 1000);
      supGainX1E6[j] += idiv(idiv(fxDiv((s0 * SUPPRESSION_PER_ROUND_X1E6) * share) * 1000, rt), 1000);
      // casualties: volume × lethality × (marksmanship × labour quality) ÷ resistance
      //   (expected casualties × 10^9)
      const c0 = idiv(vol, 1000);
      casExpX1E9[j] += idiv(fxDiv(fxDiv((c0 * CASUALTIES_PER_ROUND_X1E6) * skillAimX1E6[i]) * share) * 1000, rt);
    }
  }

  // ---- pass 3: apply suppression, then draw casualties per soldier ----
  const drawClock = now;
  for (let j = 0; j < n; j++) {
    const t = ids[j];
    t.suppressionX1E6 += supGainX1E6[j];
    const p = present(t);
    if (p <= 0 || casExpX1E9[j] <= 0) continue;
    const pX1E6 = Math.min(DESIGN.hitCapX1E6, idiv(casExpX1E9[j], p * 1000));
    const s = w.soldiers;
    for (let i = t.soldierFirst; i < t.soldierLast; i++) {
      if (s.status[i] !== 0) continue;
      if (drawX1E6(pX1E6, w.seed, drawClock, i, SALT.hit)) {
        s.status[i] = 1;
        t.casualtyCount++;
        emit(w, { clock: now, kind: 'Loss', eid: t.id, soldier: i, hex });
      }
    }
  }

  // ---- pass 4: two ways out of the fight, and neither is a suppression threshold ----
  // A unit pinned to zero effectiveness flees its hex (A6: the flight of the
  // fully suppressed; posture 'yield', fires with nobody) — that is the physics
  // of 65 % of men having had an incapacitating fear episode (Stouffer). The MORALE
  // rout (morale.ts) is different and earlier: a social collapse that takes the
  // hex while the unit still has effectiveness, from contact, losses and
  // isolation. The old hysteresis (rally only at 50 % effectiveness) is gone —
  // control returns when the men can act, or when a rout decays.
  for (const e of ids) {
    if (present(e) > 0 && effectivenessX1E6(e) <= 0 && e.morale !== 'routing' && e.posture !== 'yield' && e.posture !== 'ineffective') {
      yieldHex(w, e, now);
    }
  }
}

/**
 * The way out of the hex for a beaten element: the enemy-free, passable hex next to it
 * that lies closest to its rally point, or null when there is none. Ties go to the first
 * in the fixed neighbour order. An element whose line of retreat leaves the field
 * (ForceSpec.retreatEdge) and that has reached that map edge leaves by it instead: the
 * way off the map is never held.
 */
export function exitToward(w: World, e: Element, masks: Uint8Array): number | null {
  const g = grid(w);
  const enemyBit = 1 << (1 - e.side);
  if (e.retreatEdge !== undefined && onEdge(w, e.hex, e.retreatEdge)) return exitHex(e.retreatEdge);
  let target: number | null = null;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const h of neighbors(g, e.hex)) {
    if (!w.passable[h] || (masks[h] & enemyBit) !== 0) continue;
    const d = hexDistance(g, h, e.rallyHex);
    if (d < bestD) {
      bestD = d;
      target = h;
    }
  }
  return target;
}

/**
 * A6: the element is combat-ineffective and gives up its hex. It withdraws one
 * hex toward its rally point; with every way out held it stays pinned in place
 * (YieldBlocked) and keeps looking for a way out every step. On the map edge its
 * line of retreat leaves by, it leaves the field instead of yielding a hex.
 */
export function yieldHex(w: World, e: Element, now: number = w.clock): void {
  const masks = occupancyMasks(w);
  const target = exitToward(w, e, masks);
  e.ineffective = true;
  e.route = [];
  resetLeg(e);
  const firstTime = e.posture !== 'yield' && e.posture !== 'ineffective';
  if (target === null) {
    const wasPinned = e.posture === 'ineffective';
    e.posture = 'ineffective';
    if (firstTime) emit(w, { clock: now, kind: 'ElementIneffective', eid: e.id, hex: e.hex });
    if (!wasPinned) emit(w, { clock: now, kind: 'YieldBlocked', eid: e.id, hex: e.hex, reason: 'no enemy-free adjacent hex' });
    return;
  }
  e.posture = 'yield';
  e.route = [target];
  if (firstTime) emit(w, { clock: now, kind: 'ElementIneffective', eid: e.id, hex: e.hex, to: target });
  else emit(w, { clock: now, kind: 'Withdrawal', eid: e.id, hex: e.hex, to: target });
}

/**
 * Every sub-step, before movement: an element in contact with the enemy that is out
 * of the fight looks again for a way out. This covers a withdrawal that was
 * blocked at first, and one that was cut short because the enemy walked into the
 * hex it was heading for (it must not be walked through). A pursuit works through
 * this: the moment the pursuer steps into the hex a broken unit fell back to, it
 * gives up that hex too.
 */
export function retryYields(w: World, now: number = w.clock): void {
  const masks = occupancyMasks(w);
  for (const e of w.elements) {
    const enemyBit = 1 << (1 - e.side);
    if (present(e) <= 0 || (masks[e.hex] & enemyBit) === 0) continue; // not in contact: nothing to get out of
    if (e.posture === 'ineffective') {
      if (exitToward(w, e, masks) !== null) yieldHex(w, e, now);
      continue;
    }
    if (e.posture === 'yield') {
      const next = e.route[0];
      if (next === undefined) {
        yieldHex(w, e, now);
      } else if (!isExit(next) && (!w.passable[next] || (masks[next] & enemyBit) !== 0)) {
        yieldHex(w, e, now);
      }
    }
  }
}
