/**
 * The analytic footprint (M1.1b, issue #4): a hex-aligned rectangle — frontage across the
 * facing, depth into it, area proportional to bodies — stamped onto the lattice as per-cell
 * coverage permille. Nothing consumes the stamp yet (M1.1c); the shape values are TUNE.
 */
import type { Element, FieldState, World } from './types.ts';
import { idiv } from './int.ts';
import { DESIGN } from '../data/norms.ts';
import { cellX, cellY, cellCenterMm, cellOfMm } from './field.ts';
import { colOf, rowOf, type HexGrid } from './hex.ts';
import { present } from './world.ts';

/** The axis a facing lies on: E and W share the E–W line, NE and SE the NE–SW line, NW and SW the NW–SE line. */
const AXIS_OF: Record<number, number> = { 0: 0, 1: 0, 2: 1, 3: 2, 4: 1, 5: 2 };

/** Depth direction of each axis as X1E6 unit vectors: E–W, NE–SW, NW–SE. √3/2 is stored as 866025 per million — a TUNE-grade rounding, deterministic forever. */
const U: Record<number, [number, number]> = { 0: [1000000, 0], 1: [500000, -866025], 2: [-500000, -866025] };

/** Facing of a leg from `from` to `to`, in the neighbours' direction order (E, W, NE, NW, SE, SW); -1 when the two hexes are not adjacent. */
export function facingOfLeg(g: HexGrid, from: number, to: number): number {
  const fc = colOf(g, from);
  const fr = rowOf(g, from);
  const tc = colOf(g, to);
  const tr = rowOf(g, to);
  const odd = fr & 1;
  const cand: [number, number][] = [
    [fc + 1, fr],
    [fc - 1, fr],
    [fc + odd, fr - 1],
    [fc - 1 + odd, fr - 1],
    [fc + odd, fr + 1],
    [fc - 1 + odd, fr + 1],
  ];
  for (let i = 0; i < 6; i++) {
    if (cand[i][0] === tc && cand[i][1] === tr) return i;
  }
  return -1;
}

/** Frontage of the firing line, mm: the bodies in line, capped by the doctrinal maximum. */
export function footprintLineFrontageMm(bodies: number): number {
  const f = bodies * DESIGN.footprint.frontagePerBodyMm;
  return Math.min(DESIGN.footprint.maxFrontageMm, f);
}

/** Frontage of the march blob, mm: 40 m wide at this hex scale (TUNE). */
export function footprintColumnFrontageMm(): number {
  return DESIGN.footprint.columnFrontageMm;
}

/** The footprint's shape: 'line' once the compression walk has covered the firing line's frontage, 'march' (the column) before that. */
export function footprintShapeOf(bodies: number, compressionMm: number): 'march' | 'line' {
  return compressionMm >= footprintLineFrontageMm(bodies) ? 'line' : 'march';
}

/** Frontage of the footprint, mm, by shape: the line's front, or the column's files. */
export function footprintFrontageMm(bodies: number, shape: 'march' | 'line'): number {
  return shape === 'line' ? footprintLineFrontageMm(bodies) : footprintColumnFrontageMm();
}

/** Depth of the footprint, mm: the area the bodies fill spread over the frontage, floored at the minimum. */
export function footprintDepthMm(bodies: number, frontage: number): number {
  if (frontage <= 0) return DESIGN.footprint.minDepthMm;
  const area = bodies * DESIGN.footprint.areaPerBodyMm2;
  return Math.max(DESIGN.footprint.minDepthMm, idiv(area, frontage));
}

/** The footprint rectangle's four corners in mm, clockwise: centre ± half the frontage across, ± half the depth into the facing. */
function corners(w: World, e: Element): [number, number][] {
  const bodies = present(e);
  const shape = footprintShapeOf(bodies, e.compressionMm);
  const frontage = footprintFrontageMm(bodies, shape);
  const depth = footprintDepthMm(bodies, frontage);
  const axis = AXIS_OF[e.facing] ?? 0;
  const [ux, uy] = U[axis];
  const vx = -uy;
  const vy = ux;
  const dvx = idiv(vx * idiv(frontage, 2), 1000000);
  const dvy = idiv(vy * idiv(frontage, 2), 1000000);
  const dux = idiv(ux * idiv(depth, 2), 1000000);
  const duy = idiv(uy * idiv(depth, 2), 1000000);
  return [
    [e.xmm + dvx + dux, e.ymm + dvy + duy],
    [e.xmm + dvx - dux, e.ymm + dvy - duy],
    [e.xmm - dvx - dux, e.ymm - dvy - duy],
    [e.xmm - dvx + dux, e.ymm - dvy + duy],
  ];
}

/** Clip a convex polygon against `axis <= bound` or `axis >= bound` (Sutherland–Hodgman); points on the boundary are inside, and a crossing edge is cut by integer interpolation. */
function clipAxis(poly: [number, number][], axis: 0 | 1, bound: number, keepGreater: boolean): [number, number][] {
  const out: [number, number][] = [];
  const n = poly.length;
  const inside = (p: [number, number]): boolean => (keepGreater ? p[axis] >= bound : p[axis] <= bound);
  const cross = (a: [number, number], b: [number, number]): [number, number] => {
    const d = b[axis] - a[axis];
    const t = idiv((bound - a[axis]) * 1000000, d);
    const o: 0 | 1 = axis === 0 ? 1 : 0;
    const s = a[o] + idiv((b[o] - a[o]) * t, 1000000);
    return axis === 0 ? [bound, s] : [s, bound];
  };
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const ain = inside(a);
    const bin = inside(b);
    if (ain) out.push(a);
    if (ain !== bin) out.push(cross(a, b));
  }
  return out;
}

/** Doubled signed area of a polygon by the shoelace sum; the magnitude is the doubled area in mm². */
function area2(poly: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const ax = poly[i][0];
    const ay = poly[i][1];
    const bx = poly[(i + 1) % poly.length][0];
    const by = poly[(i + 1) % poly.length][1];
    s += ax * by - bx * ay;
  }
  return s < 0 ? -s : s;
}

/** One stamped lattice cell: the cell index and the footprint's coverage of it, permille of the cell area. */
export interface StampCell {
  cell: number;
  permille: number;
}

/** The footprint's per-cell coverage, permille of each cell the rectangle covers: the hex-aligned rectangle clipped against the cell square — integer-exact for the clip, corner coordinates rounded to the millimetre. */
export function footprintCoverage(w: World, e: Element): StampCell[] {
  const f = w.field;
  const pts = corners(w, e);
  let minX = pts[0][0];
  let maxX = pts[0][0];
  let minY = pts[0][1];
  let maxY = pts[0][1];
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const c0 = cellOfMm(f, minX, minY);
  const c1 = cellOfMm(f, maxX, maxY);
  const cx0 = cellX(f, c0);
  const cy0 = cellY(f, c0);
  const cx1 = cellX(f, c1);
  const cy1 = cellY(f, c1);
  const S = f.cellEdgeMm;
  const out: StampCell[] = [];
  for (let r = cy0; r <= cy1; r++) {
    for (let c = cx0; c <= cx1; c++) {
      const cell = r * f.cols + c;
      const [bx, by] = cellCenterMm(f, cell);
      const x0 = bx - idiv(S, 2);
      const x1 = x0 + S;
      const y0 = by - idiv(S, 2);
      const y1 = y0 + S;
      let poly = pts;
      poly = clipAxis(poly, 0, x0, true);
      poly = clipAxis(poly, 0, x1, false);
      poly = clipAxis(poly, 1, y0, true);
      poly = clipAxis(poly, 1, y1, false);
      if (poly.length < 3) continue;
      const a2 = area2(poly);
      if (a2 <= 0) continue;
      const permille = idiv(a2 * 1000, 2 * S * S);
      if (permille > 0) out.push({ cell, permille });
    }
  }
  return out;
}

/** A terrain scalar averaged over the footprint: the coverage-weighted mean of `perCell`. With no coverage (a zero-area footprint) it is the scalar at the position's own cell — the m0 point the lattice slices start from. */
export function terrainUnderPermille(w: World, e: Element, perCell: (f: FieldState, cell: number) => number): number {
  const cov = footprintCoverage(w, e);
  let sum = 0;
  let total = 0;
  for (const s of cov) {
    sum += s.permille * perCell(w.field, s.cell);
    total += s.permille;
  }
  if (total <= 0) return perCell(w.field, cellOfMm(w.field, e.xmm, e.ymm));
  return idiv(sum, total);
}
