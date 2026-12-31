/**
 * Hex grid (A1): pointy-top hexes in "odd-r" offset storage, row-major index
 * `index = r * cols + c`, odd rows shifted half a hex east; neighbours are E, W,
 * NE, NW, SE, SW — all centres HEX_STEP_MM apart. Pure integer arithmetic throughout.
 */
import { idiv } from './int.ts';

export interface HexGrid {
  cols: number;
  rows: number;
  n: number;
}

/** Grid view of anything with cols and rows (a World, a Scenario map). */
export function grid(w: { cols: number; rows: number }): HexGrid {
  return { cols: w.cols, rows: w.rows, n: w.cols * w.rows };
}

/** Offset (col,row) to axial cube coordinates. */
export function offsetToCube(c: number, r: number): [number, number, number] {
  const x = c - ((r - (r & 1)) >> 1);
  const z = r;
  return [x, -x - z, z];
}

/** Axial cube coordinates back to offset (col,row). */
export function cubeToOffset(x: number, z: number): [number, number] {
  return [x + ((z - (z & 1)) >> 1), z];
}

/** The column of a row-major hex index. */
export function colOf(g: HexGrid, index: number): number {
  return index % g.cols;
}

/** The row of a row-major hex index. */
export function rowOf(g: HexGrid, index: number): number {
  return idiv(index - (index % g.cols), g.cols);
}

/** The row-major index of (col,row). */
export function indexOf(g: HexGrid, c: number, r: number): number {
  return r * g.cols + c;
}

/** Hex distance in steps between two hex indices. */
export function hexDistance(g: HexGrid, a: number, b: number): number {
  const [ax, ay, az] = offsetToCube(colOf(g, a), rowOf(g, a));
  const [bx, , bz] = offsetToCube(colOf(g, b), rowOf(g, b));
  return Math.max(Math.abs(ax - bx), Math.abs(ay - (-bx - bz)), Math.abs(az - bz));
}

/** Fixed neighbour order: E, W, NE, NW, SE, SW. Invalid (off-map) entries are omitted. */
export function neighbors(g: HexGrid, index: number): number[] {
  const c = colOf(g, index);
  const r = rowOf(g, index);
  const odd = r & 1;
  const cand: [number, number][] = [
    [c + 1, r],
    [c - 1, r],
    [c + odd, r - 1],
    [c - 1 + odd, r - 1],
    [c + odd, r + 1],
    [c - 1 + odd, r + 1],
  ];
  const out: number[] = [];
  for (const [nc, nr] of cand) {
    if (nc >= 0 && nc < g.cols && nr >= 0 && nr < g.rows) out.push(nr * g.cols + nc);
  }
  return out;
}

/** Breadth-first shortest path (start exclusive, goal inclusive) honouring passable and avoid; null when none; deterministic order. */
export function bfsPath(g: HexGrid, start: number, goal: number, passable: Uint8Array, avoid: Uint8Array | null): number[] | null {
  if (start === goal) return [];
  const prev = new Int32Array(g.n).fill(-1);
  const seen = new Uint8Array(g.n);
  seen[start] = 1;
  const queue: number[] = [start];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const nb of neighbors(g, cur)) {
      if (seen[nb] || !passable[nb] || (avoid !== null && avoid[nb] && nb !== goal)) continue;
      seen[nb] = 1;
      prev[nb] = cur;
      if (nb === goal) {
        const path: number[] = [];
        let p = nb;
        while (p !== start) {
          path.push(p);
          p = prev[p];
        }
        return path.reverse();
      }
      queue.push(nb);
    }
  }
  return null;
}

/** All hex indices on the given map edge, in index order. */
export function edgeHexes(g: HexGrid, edge: 'west' | 'east'): number[] {
  const out: number[] = [];
  for (let r = 0; r < g.rows; r++) out.push(r * g.cols + (edge === 'west' ? 0 : g.cols - 1));
  return out;
}

/** Centre of a hex in mm, integers. x uses the rounded HEX_STEP so it stays rational. */
export function centerMm(g: HexGrid, index: number, stepMm: number, edgeMm: number): [number, number] {
  const c = colOf(g, index);
  const r = rowOf(g, index);
  const x = idiv(stepMm * (2 * c + (r & 1)), 2);
  const y = idiv(edgeMm * 3 * r, 2);
  return [x, y];
}

/** The hex containing a point: the nearest centre, whose Voronoi cell over the centre lattice is the hex itself. Ties resolve to the lowest index; a point off the lattice clamps to the nearest edge hex. */
export function hexAtMm(g: HexGrid, x: number, y: number, stepMm: number, edgeMm: number): number {
  let best = 0;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (let h = 0; h < g.n; h++) {
    const [cx, cy] = centerMm(g, h, stepMm, edgeMm);
    const dx = cx - x;
    const dy = cy - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best;
}
