/**
 * World construction: scenario data -> integer world state. The roster is
 * generated once from the seed as a structure-of-arrays; every soldier is a
 * record from the first day (A11).
 */
import type { Element, Scenario, SimEvent, SoldierSoA, TerrainKind, World } from './types.ts';
import { BASE_MATERIALS, BELLIGERENTS, EXIT_EAST, EXIT_WEST, DOCTRINES, IMPASSABLE, PLAYER, TERRAIN_KINDS, isExit } from './types.ts';
import { centerMm, colOf, grid, type HexGrid } from './hex.ts';
import { buildField, elementXyMm } from './field.ts';
import { idiv } from './int.ts';
import { rngX1E6, SALT } from './rng.ts';
import { DESIGN, FX, HEX_STEP_MM, RATION_KCAL_PER_DAY, WATER_ML_PER_DAY, WEAPONS } from '../data/norms.ts';

export { grid } from './hex.ts';

/** Men of the element still alive, on the map or not. */
export function alive(e: Element): number {
  return e.roster - e.casualtyCount;
}

/** Men the element has on the map: none before it arrives and none after it has left the field. */
export function present(e: Element): number {
  return e.arrived && !e.left ? e.roster - e.casualtyCount : 0;
}

/** Strength based on numbers and equipment: every present soldier counts 1.0 (all are armed). */
export function strengthX1E6(e: Element): number {
  return present(e) * FX;
}

/** Actual effectiveness = strength - suppression, in man-equivalents (X1E6). May be <= 0. */
export function effectivenessX1E6(e: Element): number {
  return strengthX1E6(e) - e.suppressionX1E6;
}

/** Labour quality: the effectiveness share after the morale multiplier — high +15 %, low −25 %, routing fires with nobody. */
export function qualityX1E6(e: Element): number {
  const p = present(e);
  if (p <= 0) return 0;
  if (e.morale === 'routing') return 0;
  const q = idiv(effectivenessX1E6(e), p);
  const base = q < 0 ? 0 : q > FX ? FX : q;
  const m = DESIGN.morale.qualityPermille[e.morale] ?? 1000;
  return Math.min(FX, idiv(base * m, 1000));
}

/** Suppression as a whole percent of strength, capped at 100. */
export function suppressionPct(e: Element): number {
  const s = strengthX1E6(e);
  return s <= 0 ? 0 : Math.min(100, idiv(e.suppressionX1E6 * 100, s));
}

/** The terrain kind of a hex, from the scenario legend. */
export function terrainAt(w: World, hex: number): TerrainKind {
  return TERRAIN_KINDS[w.terrain[hex]];
}

/** Resistance to casualties and suppression, permille (1000 = no protection). */
export function resistPermille(w: World, e: Element): number {
  const t = DESIGN.terrainResistPermille[terrainAt(w, e.hex)] ?? 1000;
  // hold posture digs in; move, retreat and yield are all movement postures (1000)
  const p = DESIGN.postureResistPermille[e.posture === 'hold' ? 'hold' : 'move'] ?? 1000;
  let r = idiv(t * p, 1000);
  if (e.melee) r = idiv(r * FX, DESIGN.meleeSelfRiskX1E6);
  return r;
}

/** bit0 set = RKKA present in the hex, bit1 = Wehrmacht present. */
export function occupancyMasks(w: World): Uint8Array {
  const m = new Uint8Array(w.cols * w.rows);
  for (const e of w.elements) {
    if (present(e) > 0) m[e.hex] |= 1 << e.side;
  }
  return m;
}

/** Append one event to the world's log. */
export function emit(w: World, ev: SimEvent): void {
  w.events.push(ev);
}

// --- dormant roster attributes -------------------------------------------------
// Placeholder distributions: NOT sourced, NOT read by any M0 process. They exist so
// the soldier record has its final shape (A11) and so later slices can fill them in.
const ORIGIN_MIX = ['RSFSR', 'Ukrainian SSR', 'Byelorussian SSR', 'Other union republics'] as const;
const ORIGIN_WEIGHTS = [58, 17, 3, 22];

export const ORIGIN_NAMES: readonly string[] = ORIGIN_MIX;

/** Men in a force: riflemen and sub-machine gunners one each, machine guns with their crew. */
export function forceMen(f: Scenario['forces'][number]): number {
  return f.toe.rifles + f.toe.smg + f.toe.lmg * WEAPONS.lmg.crew + f.toe.hmg * WEAPONS.hmg.crew;
}

/** True where the map cannot be entered, from the scenario's legend. */
export function impassableHex(s: Scenario, hex: number): boolean {
  const c = hex % s.map.cols;
  const r = idiv(hex - c, s.map.cols);
  return IMPASSABLE.includes(s.map.legend[s.map.rowsTerrain[r][c]]);
}

/** The map edge an off-map exit leads through. */
export function exitEdgeOf(hex: number): 'west' | 'east' {
  return hex === EXIT_WEST ? 'west' : 'east';
}

/** The off-map exit that leads through a map edge. */
export function exitHex(edge: 'west' | 'east'): number {
  return edge === 'west' ? EXIT_WEST : EXIT_EAST;
}

/** Is the hex on the given map edge? (The only edges a unit can leave by.) */
export function onEdge(m: { cols: number; rows: number }, hex: number, edge: 'west' | 'east'): boolean {
  return colOf(grid(m), hex) === (edge === 'west' ? 0 : m.cols - 1);
}

/** Checks scenario data and returns a list of problems (empty = valid). */
export function validateScenario(s: Scenario): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(s.time.baseTickS) || s.time.baseTickS <= 0) problems.push('baseTickS must be a positive integer');
  if (s.time.durationS <= 0 || s.time.durationS % s.time.baseTickS !== 0) problems.push('durationS must be a whole number of ticks');
  if (s.time.turnS <= 0) problems.push('turnS must be positive');
  if (s.aggregation !== 1) problems.push('M0 supports aggregation = 1 only (every soldier is a record)');
  if (s.latticeCellsPerHex !== undefined && (!Number.isInteger(s.latticeCellsPerHex) || s.latticeCellsPerHex < 1 || s.latticeCellsPerHex > 16)) {
    problems.push('latticeCellsPerHex must be an integer in 1..16');
  }
  const layerPointOk = (p: { r: number; c: number }, what: string): void => {
    if (!Number.isInteger(p.r) || p.r < 0 || p.r >= s.map.rows || !Number.isInteger(p.c) || p.c < 0 || p.c >= s.map.cols) {
      problems.push(`${what}: hex (${p.r},${p.c}) off the map`);
    }
  };
  (s.map.layers ?? []).forEach((layer, k) => {
    const what = `layer ${k}`;
    // scenario data paints base materials only; the broken ones (crater,
    // blowdown, rubble) exist solely as battle-damage output (field.ts)
    if (!BASE_MATERIALS.includes(layer.material)) problems.push(`${what}: material '${layer.material}' cannot be painted (base materials only)`);
    if (!Number.isInteger(layer.weightPermille) || layer.weightPermille < 0 || layer.weightPermille > 1000) {
      problems.push(`${what}: weightPermille must be an integer 0..1000`);
    }
    if (layer.kind === 'disc') {
      if (!Number.isInteger(layer.radiusMm) || layer.radiusMm <= 0) problems.push(`${what}: radiusMm must be a positive integer`);
      layerPointOk(layer.at, `${what} at`);
    } else {
      if (!Number.isInteger(layer.widthMm) || layer.widthMm <= 0) problems.push(`${what}: widthMm must be a positive integer`);
      layerPointOk(layer.from, `${what} from`);
      layerPointOk(layer.to, `${what} to`);
    }
  });
  for (const k of ['supply', 'report'] as const) {
    const v = s.cadence[k];
    if (!Number.isInteger(v) || v < 1) problems.push(`cadence.${k} must be a positive integer number of ticks`);
  }
  if (s.map.rowsTerrain.length !== s.map.rows) problems.push('map has wrong number of rows');
  s.map.rowsTerrain.forEach((row, r) => {
    if (row.length !== s.map.cols) problems.push(`map row ${r} has wrong number of columns`);
    for (const ch of row) if (!(ch in s.map.legend)) problems.push(`map row ${r} uses unknown legend '${ch}'`);
  });
  const n = s.map.cols * s.map.rows;
  const belOf = (f: Scenario['forces'][number]): string => f.belligerent ?? (f.side === PLAYER ? 'rkka' : 'wehrmacht');
  s.forces.forEach((f, i) => {
    const bel = BELLIGERENTS.find((b) => b.id === belOf(f));
    if (!bel) {
      problems.push(`force ${i} (${f.id}): unknown belligerent '${belOf(f)}'`);
    } else if (f.directive === 'player' && !bel.playable) {
      // The standing rule: the player may command any Allied nation, and no
      // Axis nation ever (never a game where the player plays a fascist).
      problems.push(`force ${i} (${f.id}): ${bel.name} is not playable`);
    }
    if (f.hex < 0 || f.hex >= n) problems.push(`force ${i} (${f.id}) starts off-map`);
    else if (impassableHex(s, f.hex)) problems.push(`force ${i} (${f.id}) starts in impassable terrain`);
    if (f.rallyHex < 0 || f.rallyHex >= n) problems.push(`force ${i} (${f.id}) rallyHex off-map`);
    else if (f.retreatEdge !== undefined && !onEdge(s.map, f.rallyHex, f.retreatEdge)) {
      problems.push(`force ${i} (${f.id}) retreatEdge: the rallyHex must lie on the ${f.retreatEdge} edge`);
    }
    if (f.arriveAtS !== undefined && (!Number.isInteger(f.arriveAtS) || f.arriveAtS < 0 || f.arriveAtS % DESIGN.combatSubstepMaxS !== 0)) {
      problems.push(`force ${i} (${f.id}) arriveAtS must be a whole number of ${DESIGN.combatSubstepMaxS} s sub-steps`);
    }
    if (f.arriveAtS !== undefined && f.arriveAtS >= s.time.durationS) problems.push(`force ${i} (${f.id}) arrives after the scenario ends`);
    if (f.side !== PLAYER && f.directive !== 'static') problems.push(`force ${i}: the Wehrmacht is not playable`);
    for (const d of f.doctrine ?? []) {
      if (!DOCTRINES.includes(d)) problems.push(`force ${i} (${f.id}): unknown doctrine '${d}'`);
    }
  });
  for (const o of s.victory.objectiveHexes) if (o < 0 || o >= n) problems.push(`objective hex ${o} off-map`);
  if (s.victory.holdTurns < 1) problems.push('holdTurns must be >= 1');
  if (s.victory.exitUnits !== undefined && s.victory.annihilate) problems.push('victory: leaving the field and annihilation are alternatives');
  for (const id of s.victory.exitUnits ?? []) {
    if (!s.forces[id]) problems.push(`victory.exitUnits: no such element ${id}`);
    else if (s.forces[id].side !== s.victory.side) problems.push(`victory.exitUnits: element ${id} is not on the winning side`);
  }
  if (s.capacityMen !== undefined) {
    if (!Number.isInteger(s.capacityMen) || s.capacityMen <= 0) problems.push('capacityMen must be a positive number of men');
    else {
      s.forces.forEach((f, i) => {
        if (forceMen(f) > (s.capacityMen as number)) problems.push(`force ${i} (${f.id}) is larger than capacityMen and could never move`);
      });
    }
  }
  const plan = s.enemyPlan ?? [];
  plan.forEach((st, k) => {
    const f = s.forces[st.eid];
    if (!f) {
      problems.push(`enemy plan step ${k} (${st.id}): no such element`);
      return;
    }
    if (f.side === PLAYER) problems.push(`enemy plan step ${k} (${st.id}): the plan orders Wehrmacht units only`);
    if (plan.findIndex((o) => o.id === st.id) !== k) problems.push(`enemy plan step ${k}: duplicate id ${st.id}`);
    if (st.kind === 'move' && st.to === undefined) problems.push(`enemy plan step ${k} (${st.id}): a move needs a destination`);
    if (st.kind === 'hold' && (st.to !== undefined || st.via !== undefined)) problems.push(`enemy plan step ${k} (${st.id}): a hold takes no route`);
    if (st.kind === 'retreat') {
      if (st.to === undefined) problems.push(`enemy plan step ${k} (${st.id}): a retreat needs a destination`);
      if (!(f.doctrine ?? []).includes('fightingRetreat')) {
        problems.push(`enemy plan step ${k} (${st.id}): ${f.id} is not trained in the fightingRetreat doctrine`);
      }
    }
    for (const h of st.whenPlayerIn ?? []) if (h < 0 || h >= n) problems.push(`enemy plan step ${k} (${st.id}): hex ${h} off-map`);
    for (const h of st.via ?? []) if (h < 0 || h >= n) problems.push(`enemy plan step ${k} (${st.id}): via hex ${h} off-map`);
    if (st.to !== undefined && (st.to < -2 || st.to >= n)) problems.push(`enemy plan step ${k} (${st.id}): destination ${st.to} off-map`);
    if (isExit(st.to ?? 0) && f.retreatEdge !== exitEdgeOf(st.to as number)) {
      problems.push(`enemy plan step ${k} (${st.id}): ${f.id} has no line of retreat off the ${exitEdgeOf(st.to as number)} edge`);
    }
  });
  if (s.orderEdge.length !== 2) problems.push('orderEdge needs one entry per side');
  return problems;
}

/** Validate, then build the integer world from scenario data: terrain, field, hex centres, the seeded roster and the elements. */
export function buildWorld(s: Scenario): World {
  const problems = validateScenario(s);
  if (problems.length) throw new Error(`invalid scenario ${s.id}:\n  ${problems.join('\n  ')}`);

  const { cols, rows } = s.map;
  const n = cols * rows;
  const terrain = new Uint8Array(n);
  const passable = new Uint8Array(n);
  const kindList = TERRAIN_KINDS;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const kind = s.map.legend[s.map.rowsTerrain[r][c]];
      terrain[r * cols + c] = kindList.indexOf(kind);
      passable[r * cols + c] = IMPASSABLE.includes(kind) ? 0 : 1;
    }
  }
  const g: HexGrid = { cols, rows, n };
  const centerXmm = new Int32Array(n);
  const centerYmm = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const [x, y] = centerMm(g, i, HEX_STEP_MM, s.hexEdgeMm);
    centerXmm[i] = x;
    centerYmm[i] = y;
  }
  const field = buildField(s);
  const belligerents = s.forces.map((f) => f.belligerent ?? (f.side === PLAYER ? 'rkka' : 'wehrmacht'));

  // --- soldiers and elements ---
  let total = 0;
  for (const f of s.forces) total += forceMen(f);

  const soldiers: SoldierSoA = {
    n: total,
    element: new Int32Array(total),
    marksmanship: new Uint8Array(total),
    status: new Uint8Array(total),
    origin: new Uint8Array(total),
    education: new Uint8Array(total),
    horsemanship: new Uint8Array(total),
    gear: new Uint8Array(total),
  };

  const world: World = {
    scenario: s,
    seed: s.seed,
    clock: 0,
    tick: 0,
    cols,
    rows,
    terrain,
    passable,
    centerXmm,
    centerYmm,
    field,
    belligerents,
    soldiers,
    elements: [],
    runners: [],
    nextOrderId: 1,
    contactHexes: [],
    holdX: 0,
    planFired: [],
    winner: null,
    over: false,
    events: [],
  };

  let idx = 0;
  s.forces.forEach((f, id) => {
    const first = idx;
    const add = (count: number, gear: number): void => {
      for (let k = 0; k < count; k++) {
        const i = idx++;
        soldiers.element[i] = id;
        soldiers.gear[i] = gear;
        soldiers.status[i] = 0;
        const u = (saltOffset: number): number => rngX1E6(s.seed, 0, i, SALT.rosterGen + saltOffset);
        // marksmanship: mean +/- 20, uniform, kept in 1..99
        const m = f.toe.marksmanship - 20 + idiv(u(0) * 41, FX);
        soldiers.marksmanship[i] = m < 1 ? 1 : m > 99 ? 99 : m;
        soldiers.origin[i] = pickWeighted(ORIGIN_WEIGHTS, u(10));
        soldiers.education[i] = idiv(u(20) * 4, FX);
        soldiers.horsemanship[i] = idiv(u(30) * 4, FX);
      }
    };
    add(f.toe.lmg, 2);
    add(f.toe.hmg, 3);
    add(f.toe.lmg, 0); // LMG assistants carry rifles
    add(f.toe.hmg, 0); // HMG assistants carry rifles
    add(f.toe.rifles, 0);
    add(f.toe.smg, 1);
    const last = idx;

    const men = last - first;
    const rifleCarriers = f.toe.rifles + f.toe.lmg + f.toe.hmg;
    const e: Element = {
      id,
      side: f.side,
      name: f.name,
      directive: f.directive,
      rallyHex: f.rallyHex,
      doctrine: f.doctrine ?? [],
      retreatEdge: f.retreatEdge,
      soldierFirst: first,
      soldierLast: last,
      roster: men,
      casualtyCount: 0,
      arriveAtS: f.arriveAtS ?? 0,
      arrived: (f.arriveAtS ?? 0) <= 0,
      left: false,
      hex: f.hex,
      posture: 'hold',
      xmm: centerXmm[f.hex],
      ymm: centerYmm[f.hex],
      route: [],
      bankedMm: 0,
      legStartClock: 0,
      legSpeedMmPerH: 0,
      counts: { rifle: rifleCarriers, smg: f.toe.smg, lmg: f.toe.lmg, hmg: f.toe.hmg },
      rifleRoundsX1E6:
        (rifleCarriers * WEAPONS.rifle.carriedRounds + f.toe.lmg * WEAPONS.lmg.carriedRounds + f.toe.hmg * DESIGN.hmgCarriedRounds) * FX,
      smgRoundsX1E6: f.toe.smg * WEAPONS.smg.carriedRounds * FX,
      foodKcalX1E6: men * RATION_KCAL_PER_DAY * DESIGN.rationsDays * FX,
      waterMlX1E6: men * WATER_ML_PER_DAY * DESIGN.waterDays * FX,
      needAccX1E6: [0, 0],
      suppressionX1E6: 0,
      recoverAccS: 0,
      melee: false,
      shortageSeen: 0,
      ineffective: false,
      morale: 'nominal',
      moraleChargeX1E6: 0,
      moraleAccS: 0,
      captured: false,
      lastVolumeX1E6: 0,
      lastInflictPerLaborHourX1E6: 0,
      lastAimX1E6: FX,
      lastResistPermille: 1000,
      lastFightHeads: 0,
      lastMarchHeads: 0,
      lastMarch: 'none',
    };
    world.elements.push(e);
  });

  emit(world, { clock: 0, kind: 'ScenarioStart', eids: world.elements.map((e) => e.id) });
  return world;
}

/** Refresh every element's xmm/ymm from the march machinery; M1.1 makes position primary and this derived. */
export function stampPositions(w: World): void {
  for (const e of w.elements) {
    const [x, y] = elementXyMm(w, e);
    e.xmm = x;
    e.ymm = y;
  }
}

/** Draw an index by weight from a uniform draw in [0, FX). */
function pickWeighted(weights: number[], uX1E6: number): number {
  const totalW = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i];
    if (uX1E6 < idiv(acc * FX, totalW)) return i;
  }
  return weights.length - 1;
}

/** Mean marksmanship of an element's PRESENT soldiers, times 100 (integer). */
export function meanMarksmanshipX100(w: World, e: Element): number {
  const s = w.soldiers;
  let sum = 0;
  let n = 0;
  for (let i = e.soldierFirst; i < e.soldierLast; i++) {
    if (s.status[i] === 0) {
      sum += s.marksmanship[i];
      n++;
    }
  }
  return n === 0 ? 0 : idiv(sum * 100, n);
}
