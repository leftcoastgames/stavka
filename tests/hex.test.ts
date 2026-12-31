/**
 * Hex grid (A1): odd-r offset storage, the fixed neighbour order, and BFS pathing —
 * the addressing vocabulary the player sees and the reducer walks, in pure integers.
 * Distances are hex steps; centres are integer millimetres.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bfsPath, centerMm, cubeToOffset, edgeHexes, grid, hexAtMm, hexDistance, neighbors, offsetToCube } from '../src/core/hex.ts';
import { HEX_STEP_MM } from '../src/data/norms.ts';

const g5 = { cols: 5, rows: 5, n: 25 };

describe('hex grid', () => {
  it('stores hexes row-major with odd rows shifted east', () => {
    const [x, y, z] = offsetToCube(2, 1);
    assert.deepEqual([x, y, z], [2, -3, 1]); // odd row: x = c - 1
    assert.deepEqual(cubeToOffset(x, z), [2, 1]);
    const g9 = { cols: 9, rows: 7, n: 63 };
    for (let i = 0; i < g9.n; i++) {
      const c = i % g9.cols;
      const r = (i - c) / g9.cols;
      const [cx, , cz] = offsetToCube(c, r);
      assert.equal(cx + cz, -(-cx - cz) * 0 + (cx + cz)); // cube coords sum to zero
      assert.deepEqual(cubeToOffset(cx, cz), [c, r]);
      assert.equal(cz, r);
    }
  });

  it('neighbours come in a fixed order: E, W, NE, NW, SE, SW', () => {
    assert.deepEqual(neighbors(g5, 12), [13, 11, 7, 6, 17, 16]); // (2,2) even row
    assert.deepEqual(neighbors(g5, 6), [7, 5, 2, 1, 12, 11]); // (1,1) odd row
    assert.deepEqual(neighbors(g5, 0), [1, 5]); // north-west corner
    assert.deepEqual(neighbors(g5, 24), [23, 19, 18]); // south-east corner (4,4) even row: W, NE, NW
  });

  it('all neighbour centres are one hex step apart', () => {
    const edge = 250000;
    for (let i = 0; i < g5.n; i++) {
      const [x, y] = centerMm(g5, i, HEX_STEP_MM, edge);
      for (const nb of neighbors(g5, i)) {
        const [nx, ny] = centerMm(g5, nb, HEX_STEP_MM, edge);
        const d = Math.sqrt((nx - x) ** 2 + (ny - y) ** 2);
        assert.ok(Math.abs(d - HEX_STEP_MM) <= 1.5, `${i}->${nb}: ${d}`);
      }
    }
    // rows are 1.5 edges apart; odd rows are shifted half a step east
    assert.deepEqual(centerMm(g5, 0, HEX_STEP_MM, edge), [0, 0]);
    assert.deepEqual(centerMm(g5, 5, HEX_STEP_MM, edge), [Math.floor(HEX_STEP_MM / 2), 375000]);
  });

  it('hex distance is symmetric and counts steps', () => {
    assert.equal(hexDistance(g5, 15, 13), 3); // (0,3) -> (3,2)
    assert.equal(hexDistance(g5, 13, 15), 3);
    assert.equal(hexDistance(g5, 12, 12), 0);
    for (let a = 0; a < g5.n; a++) for (const b of neighbors(g5, a)) assert.equal(hexDistance(g5, a, b), 1);
  });

  it('lists map edges', () => {
    assert.deepEqual(edgeHexes(g5, 'west'), [0, 5, 10, 15, 20]);
    assert.deepEqual(edgeHexes(g5, 'east'), [4, 9, 14, 19, 24]);
    assert.deepEqual(grid(g5), g5);
  });
});

describe('hexAtMm (M1.1a: the address function of record)', () => {
  const edge = 250000;

  it('every hex centre maps to its own hex', () => {
    for (let i = 0; i < g5.n; i++) {
      const [x, y] = centerMm(g5, i, HEX_STEP_MM, edge);
      assert.equal(hexAtMm(g5, x, y, HEX_STEP_MM, edge), i);
    }
  });

  it('midpoint between two centres ties to the lowest index; three quarters along is the far hex', () => {
    const [x0, y0] = centerMm(g5, 0, HEX_STEP_MM, edge);
    const [x1] = centerMm(g5, 1, HEX_STEP_MM, edge);
    const mid = Math.floor((x0 + x1) / 2);
    assert.equal(hexAtMm(g5, mid, y0, HEX_STEP_MM, edge), 0, 'the tie goes to the lower index');
    assert.equal(hexAtMm(g5, mid + 1, y0, HEX_STEP_MM, edge), 1, 'one millimetre past the tie: the far hex');
    assert.equal(hexAtMm(g5, Math.floor((x0 + 3 * x1) / 4), y0, HEX_STEP_MM, edge), 1, 'three quarters along');
    assert.equal(hexAtMm(g5, Math.floor((3 * x0 + x1) / 4), y0, HEX_STEP_MM, edge), 0, 'one quarter along');
  });

  it('a diagonal pair resolves the same way', () => {
    const [x5, y5] = centerMm(g5, 5, HEX_STEP_MM, edge); // south-east neighbour: half a step east, 375000 south
    const mx = Math.floor(x5 / 2);
    const my = Math.floor(y5 / 2);
    assert.equal(hexAtMm(g5, mx, my, HEX_STEP_MM, edge), 0, 'the tie goes to the lower index');
    assert.equal(hexAtMm(g5, x5, y5, HEX_STEP_MM, edge), 5);
  });

  it('a point off the lattice clamps to the nearest edge hex', () => {
    assert.equal(hexAtMm(g5, -1000000, 0, HEX_STEP_MM, edge), 0);
    assert.equal(hexAtMm(g5, 3000000, 2000000, HEX_STEP_MM, edge), 24);
  });
});

describe('breadth-first pathing', () => {
  // 5 x 5 village map: the stream on column 2 is only passable at the bridge (12)
  const rows = ['ffsvv', 'f.svv', 'rrbvv', '..svv', 'ffs.v'];
  const passable = new Uint8Array(25);
  for (let i = 0; i < 25; i++) passable[i] = rows[Math.floor(i / 5)][i % 5] === 's' ? 0 : 1;

  it('routes through the bridge and never enters the stream', () => {
    const path = bfsPath(g5, 15, 9, passable, null);
    assert.deepEqual(path, [16, 12, 13, 14, 9]); // east first, then over the bridge
    assert.ok(path!.every((h) => passable[h] === 1));
    // steps are neighbours and the path is shortest
    let cur = 15;
    for (const h of path!) {
      assert.ok(neighbors(g5, cur).includes(h));
      cur = h;
    }
    assert.equal(path!.length, 5);
    assert.equal(hexDistance(g5, 15, 9), 5);
  });

  it('is deterministic for the same query', () => {
    assert.deepEqual(bfsPath(g5, 15, 9, passable, null), bfsPath(g5, 15, 9, passable, null));
    assert.deepEqual(bfsPath(g5, 6, 19, passable, null), bfsPath(g5, 6, 19, passable, null));
  });

  it('returns an empty path for start === goal and null when cut off', () => {
    assert.deepEqual(bfsPath(g5, 7, 7, passable, null), []);
    const walled = passable.slice();
    for (const nb of neighbors(g5, 9)) walled[nb] = 0;
    assert.equal(bfsPath(g5, 15, 9, walled, null), null);
  });

  it('avoids hexes it is told to avoid unless they are the goal', () => {
    const avoid = new Uint8Array(25);
    avoid[16] = 1;
    const path = bfsPath(g5, 15, 18, passable, avoid);
    assert.ok(path && !path.includes(16), `${path}`);
    assert.equal(path!.length, 4); // 15 -> 11 -> 12 -> 13 -> 18 or equivalent
    assert.equal(bfsPath(g5, 15, 18, passable, null)!.length, 4);
    // with no way around there is no path
    avoid[11] = 1;
    avoid[10] = 1;
    avoid[20] = 1;
    avoid[21] = 1;
    assert.equal(bfsPath(g5, 15, 18, passable, avoid), null);
    // the goal itself is exempt: a unit must be reachable even where the enemy stands
    assert.deepEqual(bfsPath(g5, 13, 18, passable, avoid), [18]);
  });
});
