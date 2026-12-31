/**
 * The field lattice (M1): the continuous terrain substrate — hexes are a player aid now. Each cell carries composition
 * permille of the four base materials (summing exactly 1000), elevation, damage and trench capital; damage CONVERTS base
 * material into its broken counterpart (rubble covers better than standing urban), and everything is integer fixed point.
 */
import type { Element, FieldState, LayerPoint, LayerSpec, MaterialId, Scenario, TerrainKind, World } from './types.ts';
import { BASE_MATERIALS, MATERIALS, isExit } from './types.ts';
import { ceilDiv, idiv } from './int.ts';
import { centerMm, grid } from './hex.ts';
import { DESIGN, HEX_STEP_MM } from '../data/norms.ts';

/** Default lattice resolution: cells per hex step. A per-scenario tunable. */
export const DEFAULT_CELLS_PER_HEX = 4;

/** Composition channel arrays of a field, in BASE_MATERIALS order. */
const CHANNEL: Record<MaterialId, keyof Pick<FieldState, 'matOpen' | 'matForest' | 'matUrban' | 'matWater'>> = {
  open: 'matOpen',
  forest: 'matForest',
  urban: 'matUrban',
  water: 'matWater',
  crater: 'matOpen',
  blowdown: 'matForest',
  rubble: 'matUrban',
};

/**
 * Trench capital a 'trench' hex paints per cell at build (X1E6, TUNE). M1.3's
 * dig factory and fire model calibrate this against m0's trench hex (resist
 * 1700); until then it only has to be a real, positive stock.
 */
export const INITIAL_TRENCH_CELL_X1E6 = 500_000;

/** Hex base recipes: what the m0 legend paints on the lattice. */
interface HexBase {
  open: number;
  forest: number;
  urban: number;
  water: number;
  elevDm: number;
  trenchX1E6: number;
}

const ZERO_BASE: HexBase = { open: 1000, forest: 0, urban: 0, water: 0, elevDm: 0, trenchX1E6: 0 };

/**
 * The m0 terrain kinds as field compositions. stream and ravine both paint full
 * water (the uncrossable material — resolution-wise they were identical in m0);
 * the hex legend keeps the distinction for display. ford is a wadeable band,
 * marsh a wet one. hill is open ground lifted 3 m (its m0 resist bonus returns
 * with the elevation rules of M1.1/M1.2). trench hexes paint initial fixed
 * capital; their m0 resist stays hex-resolved until the fire model moves.
 */
const HEX_BASE: Record<TerrainKind, HexBase> = {
  open: ZERO_BASE,
  road: ZERO_BASE,
  bridge: ZERO_BASE,
  forest: { ...ZERO_BASE, open: 0, forest: 1000 },
  village: { ...ZERO_BASE, open: 0, urban: 1000 },
  stream: { ...ZERO_BASE, open: 0, water: 1000 },
  ravine: { ...ZERO_BASE, open: 0, water: 1000 },
  marsh: { ...ZERO_BASE, open: 200, water: 800 },
  ford: { ...ZERO_BASE, open: 167, water: 833 }, // wadeable under the 900 threshold; the composition speed lands exactly on the m0 50 % anchor
  hill: { ...ZERO_BASE, elevDm: 30 },
  trench: { ...ZERO_BASE, trenchX1E6: INITIAL_TRENCH_CELL_X1E6 },
};

/** Build the whole field from scenario data: hex bases, then layers in order. */
export function buildField(s: Scenario): FieldState {
  const cellsPerHex = s.latticeCellsPerHex ?? DEFAULT_CELLS_PER_HEX;
  const cellEdgeMm = Math.max(1, idiv(HEX_STEP_MM, cellsPerHex));
  const g = grid(s.map);

  // Map extent: hex centres +/- half a step east/west, +/- one edge north/south.
  let minX = Number.MAX_SAFE_INTEGER;
  let maxX = Number.MIN_SAFE_INTEGER;
  let minY = Number.MAX_SAFE_INTEGER;
  let maxY = Number.MIN_SAFE_INTEGER;
  for (let h = 0; h < g.n; h++) {
    const [x, y] = centerMm(g, h, HEX_STEP_MM, s.hexEdgeMm);
    if (x - idiv(HEX_STEP_MM, 2) < minX) minX = x - idiv(HEX_STEP_MM, 2);
    if (x + idiv(HEX_STEP_MM, 2) > maxX) maxX = x + idiv(HEX_STEP_MM, 2);
    if (y - s.hexEdgeMm < minY) minY = y - s.hexEdgeMm;
    if (y + s.hexEdgeMm > maxY) maxY = y + s.hexEdgeMm;
  }
  const cols = ceilDiv(maxX - minX, cellEdgeMm);
  const rows = ceilDiv(maxY - minY, cellEdgeMm);
  const n = cols * rows;

  const f: FieldState = {
    cellsPerHex,
    cellEdgeMm,
    cols,
    rows,
    n,
    minX,
    minY,
    matOpen: new Int32Array(n),
    matForest: new Int32Array(n),
    matUrban: new Int32Array(n),
    matWater: new Int32Array(n),
    elevationDm: new Int16Array(n),
    damageX1E3: new Int16Array(n),
    trenchX1E6: new Int32Array(n),
  };

  // Hex base painting: every cell takes the recipe of its nearest hex centre
  // (ties to the lowest hex index). The boundary between two hexes' grounds is
  // therefore a cell-level edge — the lattice is the truth, the hexes an aid.
  const cx = new Int32Array(g.n);
  const cy = new Int32Array(g.n);
  for (let h = 0; h < g.n; h++) {
    const [x, y] = centerMm(g, h, HEX_STEP_MM, s.hexEdgeMm);
    cx[h] = x;
    cy[h] = y;
  }
  for (let cell = 0; cell < n; cell++) {
    const px = minX + idiv((2 * cellX(f, cell) + 1) * cellEdgeMm, 2);
    const py = minY + idiv((2 * cellY(f, cell) + 1) * cellEdgeMm, 2);
    let best = 0;
    let bestD = Number.MAX_SAFE_INTEGER;
    for (let h = 0; h < g.n; h++) {
      const dx = cx[h] - px;
      const dy = cy[h] - py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    const kind = s.map.legend[s.map.rowsTerrain[idiv(best, s.map.cols)]?.[best % s.map.cols] ?? '.'] ?? 'open';
    const base = HEX_BASE[kind];
    f.matOpen[cell] = base.open;
    f.matForest[cell] = base.forest;
    f.matUrban[cell] = base.urban;
    f.matWater[cell] = base.water;
    f.elevationDm[cell] = base.elevDm;
    f.trenchX1E6[cell] = base.trenchX1E6;
  }

  for (const layer of s.map.layers ?? []) applyLayer(f, layer, s, cx, cy);
  return f;
}

/** Cell x index of a cell index. */
export function cellX(f: FieldState, cell: number): number {
  return cell % f.cols;
}

/** Cell y index of a cell index. */
export function cellY(f: FieldState, cell: number): number {
  return idiv(cell - (cell % f.cols), f.cols);
}

/** The cell containing a point, clamped to the lattice (the inverse of cellCenterMm). */
export function cellOfMm(f: FieldState, x: number, y: number): number {
  const c = Math.max(0, Math.min(f.cols - 1, idiv(x - f.minX, f.cellEdgeMm)));
  const r = Math.max(0, Math.min(f.rows - 1, idiv(y - f.minY, f.cellEdgeMm)));
  return r * f.cols + c;
}

/** Absolute centre of a cell in mm, integers. */
export function cellCenterMm(f: FieldState, cell: number): [number, number] {
  return [
    f.minX + idiv((2 * cellX(f, cell) + 1) * f.cellEdgeMm, 2),
    f.minY + idiv((2 * cellY(f, cell) + 1) * f.cellEdgeMm, 2),
  ];
}

/** A layer point in absolute mm: the hex centre plus its offsets. */
function layerPointMm(p: LayerPoint, cx: Int32Array, cy: Int32Array, cols: number): [number, number] {
  const h = p.r * cols + p.c;
  return [cx[h] + (p.dxMm ?? 0), cy[h] + (p.dyMm ?? 0)];
}

/** Apply one paint layer. Base recipes have run; layers run in array order. */
function applyLayer(f: FieldState, layer: LayerSpec, s: Scenario, cx: Int32Array, cy: Int32Array): void {
  const g = grid(s.map);
  if (layer.kind === 'disc') {
    const [ax, ay] = layerPointMm(layer.at, cx, cy, g.cols);
    const r2 = layer.radiusMm * layer.radiusMm;
    for (let cell = 0; cell < f.n; cell++) {
      const [px, py] = cellCenterMm(f, cell);
      const dx = px - ax;
      const dy = py - ay;
      if (dx * dx + dy * dy <= r2) paintCell(f, cell, layer);
    }
    return;
  }
  // strip: cells within width/2 of the segment, compared in whole metres so
  // the multiply-through distance test stays inside 2^53 (see stripWithinM)
  const [ax, ay] = layerPointMm(layer.from, cx, cy, g.cols);
  const [bx, by] = layerPointMm(layer.to, cx, cy, g.cols);
  for (let cell = 0; cell < f.n; cell++) {
    const [px, py] = cellCenterMm(f, cell);
    if (stripWithinM(px, py, ax, ay, bx, by, layer.widthMm)) paintCell(f, cell, layer);
  }
}

/** Is the point within width/2 of segment a-b? Integer-only projection, multiplied through by |s|² in metres to stay inside 2^53. */
export function stripWithinM(pxMm: number, pyMm: number, axMm: number, ayMm: number, bxMm: number, byMm: number, widthMm: number): boolean {
  const px = idiv(pxMm, 1000);
  const py = idiv(pyMm, 1000);
  const ax = idiv(axMm, 1000);
  const ay = idiv(ayMm, 1000);
  const bx = idiv(bxMm, 1000);
  const by = idiv(byMm, 1000);
  const sx = bx - ax;
  const sy = by - ay;
  const len2 = sx * sx + sy * sy;
  const half = idiv(idiv(widthMm, 1000), 2);
  const h2 = half * half;
  const vx = px - ax;
  const vy = py - ay;
  if (len2 === 0) return vx * vx + vy * vy <= h2;
  const t = vx * sx + vy * sy;
  let d2: number;
  if (t <= 0) d2 = vx * vx + vy * vy;
  else if (t >= len2) {
    const wx = px - bx;
    const wy = py - by;
    d2 = wx * wx + wy * wy;
  } else {
    // d^2 = |v|^2 - t^2/|s|^2, multiplied through by |s|^2
    d2 = (vx * vx + vy * vy) * len2 - t * t;
    return d2 <= h2 * len2;
  }
  return d2 <= h2;
}

/** Add the layer's material permille, taking the difference proportionally from the other channels; sums stay exactly 1000. */
export function paintCell(f: FieldState, cell: number, layer: { material: MaterialId; weightPermille: number; elevDmDelta?: number; trenchX1E6?: number }): void {
  const mat = layer.material;
  const ch = f[CHANNEL[mat]] as Int32Array;
  const w = Math.max(0, Math.min(1000, layer.weightPermille));
  const cur = ch[cell];
  const othersTotal = 1000 - cur;
  const take = Math.min(w, othersTotal);
  const newCur = cur + take;
  const newOthersTotal = 1000 - newCur;
  ch[cell] = newCur;
  if (othersTotal > 0) {
    let residual = newOthersTotal;
    for (const m of BASE_MATERIALS) {
      if (m === mat) continue;
      const arr = f[CHANNEL[m]] as Int32Array;
      const scaled = idiv(arr[cell] * newOthersTotal, othersTotal);
      arr[cell] = scaled;
      residual -= scaled;
    }
    // rounding residual: to the first other channel in fixed order (deterministic)
    for (const m of BASE_MATERIALS) {
      if (m === mat) continue;
      const arr = f[CHANNEL[m]] as Int32Array;
      arr[cell] += residual;
      break;
    }
  }
  if (layer.elevDmDelta !== undefined) {
    const e = f.elevationDm[cell] + layer.elevDmDelta;
    f.elevationDm[cell] = Math.max(-32768, Math.min(32767, e));
  }
  if (layer.trenchX1E6 !== undefined) {
    const t = f.trenchX1E6[cell] + layer.trenchX1E6;
    f.trenchX1E6[cell] = Math.max(0, Math.min(2147483647, t));
  }
}

/** Add battle damage to a cell (permille, clamped to 0..1000). M1.3 writes it. */
export function damageCell(f: FieldState, cell: number, amountX1E3: number): void {
  const d = f.damageX1E3[cell] + amountX1E3;
  f.damageX1E3[cell] = Math.max(0, Math.min(1000, d));
}

/** Water at or above this share of a cell is an uncrossable obstacle. */
export function waterImpassablePermille(): number {
  return DESIGN.waterImpassablePermille;
}

/** Can foot movement cross this cell? (full water: a stream or gorge) */
export function cellImpassable(f: FieldState, cell: number): boolean {
  return f.matWater[cell] >= DESIGN.waterImpassablePermille;
}

/** The cell's composition with each base material's damaged share converted to its broken counterpart; permille, sums 1000. */
export interface EffectiveComposition {
  open: number;
  forest: number;
  urban: number;
  water: number;
  crater: number;
  blowdown: number;
  rubble: number;
}

/** The cell's effective composition: each base material's damaged share converted to its broken counterpart; permille, sums 1000. */
export function effectiveComposition(f: FieldState, cell: number): EffectiveComposition {
  const dmg = f.damageX1E3[cell];
  const crater = idiv(f.matOpen[cell] * dmg, 1000);
  const blowdown = idiv(f.matForest[cell] * dmg, 1000);
  const rubble = idiv(f.matUrban[cell] * dmg, 1000);
  return {
    open: f.matOpen[cell] - crater,
    crater,
    forest: f.matForest[cell] - blowdown,
    blowdown,
    urban: f.matUrban[cell] - rubble,
    rubble,
    water: f.matWater[cell],
  };
}

/** The DESIGN materials table, typed. */
function materialTable(): Record<MaterialId, { speedPm: number; coverPm: number; sightPm: number; rangePm: number }> {
  return DESIGN.terrainMaterials as Record<MaterialId, { speedPm: number; coverPm: number; sightPm: number; rangePm: number }>;
}

/** Movement speed over the cell, permille of the BU-42 march norm. */
export function fieldSpeedPermille(f: FieldState, cell: number): number {
  const c = effectiveComposition(f, cell);
  const t = materialTable();
  return idiv(
    c.open * t.open.speedPm + c.forest * t.forest.speedPm + c.blowdown * t.blowdown.speedPm +
      c.urban * t.urban.speedPm + c.rubble * t.rubble.speedPm + c.crater * t.crater.speedPm +
      c.water * t.water.speedPm,
    1000,
  );
}

/** Resistance to casualties and suppression of the ground itself, permille. */
export function fieldCoverPermille(f: FieldState, cell: number): number {
  const c = effectiveComposition(f, cell);
  const t = materialTable();
  return idiv(
    c.open * t.open.coverPm + c.forest * t.forest.coverPm + c.blowdown * t.blowdown.coverPm +
      c.urban * t.urban.coverPm + c.rubble * t.rubble.coverPm + c.crater * t.crater.coverPm +
      c.water * t.water.coverPm,
    1000,
  );
}

/** How far the eye reaches over the cell, permille of base sight range. */
export function fieldSightPermille(f: FieldState, cell: number): number {
  const c = effectiveComposition(f, cell);
  const t = materialTable();
  return idiv(
    c.open * t.open.sightPm + c.forest * t.forest.sightPm + c.blowdown * t.blowdown.sightPm +
      c.urban * t.urban.sightPm + c.rubble * t.rubble.sightPm + c.crater * t.crater.sightPm +
      c.water * t.water.sightPm,
    1000,
  );
}

/** How far direct fire reaches over the cell, permille of stated weapon range. */
export function fieldRangePermille(f: FieldState, cell: number): number {
  const c = effectiveComposition(f, cell);
  const t = materialTable();
  return idiv(
    c.open * t.open.rangePm + c.forest * t.forest.rangePm + c.blowdown * t.blowdown.rangePm +
      c.urban * t.urban.rangePm + c.rubble * t.rubble.rangePm + c.crater * t.crater.rangePm +
      c.water * t.water.rangePm,
    1000,
  );
}

/** The element's position in mm, written by the march machinery every sub-step (M1.1a: the stored xmm/ymm are the position): hex centre interpolated toward the next route hex by banked progress (an exit leg is half a step). */
export function elementXyMm(w: World, e: Element): [number, number] {
  const g = grid(w);
  const [x0, y0] = centerMm(g, e.hex, HEX_STEP_MM, w.scenario.hexEdgeMm);
  const next = e.route[0];
  if (next === undefined || e.bankedMm <= 0) return [x0, y0];
  let dx = 0;
  let dy = 0;
  let legLen = HEX_STEP_MM;
  if (isExit(next)) {
    // west or east off the map: half a step to the edge (the m0 contact line)
    dx = next === -1 ? -HEX_STEP_MM : HEX_STEP_MM;
    legLen = idiv(HEX_STEP_MM, 2);
  } else {
    const [x1, y1] = centerMm(g, next, HEX_STEP_MM, w.scenario.hexEdgeMm);
    dx = x1 - x0;
    dy = y1 - y0;
  }
  const t = Math.min(e.bankedMm, legLen);
  return [x0 + idiv(dx * t, legLen), y0 + idiv(dy * t, legLen)];
}

/** All materials, for validation and tests. */
export function allMaterials(): MaterialId[] {
  return MATERIALS;
}
