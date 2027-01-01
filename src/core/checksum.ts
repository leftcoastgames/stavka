/**
 * World checksum (spec §12): two independent 32-bit FNV-style passes over the
 * persistent state in a fixed order (element ids ascending, soldiers by index),
 * so the same seed and order log give the same checksum on every machine.
 */
import type { World } from './types.ts';
import { idiv } from './int.ts';

const FNV = 16777619;
const POSTURE_CODE: Record<string, number> = { hold: 0, move: 1, yield: 2, ineffective: 3, retreat: 4 };
const MORALE_CODE: Record<string, number> = { nominal: 0, high: 1, low: 2, routing: 3 };

/** One avalanche step of the FNV-style mix. */
function mix(h: number, v: number): number {
  let x = h ^ (v | 0);
  x = Math.imul(x, FNV);
  x ^= x >>> 15;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  return x >>> 0;
}

/** One full pass over the persistent world state, seeded; returns the 32-bit hash. */
function pass(w: World, seed: number): number {
  let h = seed;
  h = mix(h, w.clock);
  h = mix(h, w.tick);
  h = mix(h, w.holdX);
  h = mix(h, w.winner === null ? -1 : w.winner);
  h = mix(h, w.over ? 1 : 0);
  h = mix(h, w.contactHexes.length);
  for (const c of w.contactHexes) h = mix(h, c);
  const s = w.soldiers;
  h = mix(h, s.n);
  for (let i = 0; i < s.n; i++) {
    // the static roster is state too: it decides every later draw
    h = mix(h, s.element[i]);
    h = mix(h, s.gear[i]);
    h = mix(h, s.marksmanship[i]);
    h = mix(h, s.status[i]);
  }
  for (const e of w.elements) {
    h = mix(h, e.id);
    h = mix(h, e.arrived ? 1 : 0);
    h = mix(h, e.left ? 1 : 0);
    h = mix(h, e.hex);
    h = mix(h, e.xmm);
    h = mix(h, e.ymm);
    h = mix(h, POSTURE_CODE[e.posture]);
    h = mix(h, e.facing);
    h = mix(h, e.compressionMm);
    h = mix(h, e.casualtyCount);
    h = mix(h, e.route.length);
    for (const r of e.route) h = mix(h, r);
    h = mix(h, e.bankedMm);
    h = mix(h, e.legStartClock);
    h = mix(h, e.legSpeedMmPerH);
    h = mix(h, e.rifleRoundsX1E6 % 4294967296);
    h = mix(h, idiv(e.rifleRoundsX1E6, 4294967296));
    h = mix(h, e.smgRoundsX1E6 % 4294967296);
    h = mix(h, idiv(e.smgRoundsX1E6, 4294967296));
    h = mix(h, e.foodKcalX1E6 % 4294967296);
    h = mix(h, e.waterMlX1E6 % 4294967296);
    h = mix(h, e.needAccX1E6[0]);
    h = mix(h, e.needAccX1E6[1]);
    h = mix(h, e.suppressionX1E6 % 4294967296);
    h = mix(h, idiv(e.suppressionX1E6, 4294967296));
    h = mix(h, e.recoverAccS);
    h = mix(h, e.melee ? 1 : 0);
    h = mix(h, e.ineffective ? 1 : 0);
    h = mix(h, e.shortageSeen);
    h = mix(h, MORALE_CODE[e.morale]);
    h = mix(h, e.moraleChargeX1E6 % 4294967296);
    h = mix(h, idiv(e.moraleChargeX1E6, 4294967296));
    h = mix(h, e.moraleAccS);
    h = mix(h, e.captured ? 1 : 0);
  }
  h = mix(h, w.runners.length);
  for (const r of w.runners) {
    h = mix(h, r.order.id);
    h = mix(h, r.order.eid);
    h = mix(h, r.order.kind === 'move' ? 1 : r.order.kind === 'retreat' ? 2 : 0);
    h = mix(h, r.hex);
    h = mix(h, r.bankedMm);
    h = mix(h, r.legStartClock);
    h = mix(h, r.legSpeedMmPerH);
    h = mix(h, r.route.length);
    for (const x of r.route) h = mix(h, x);
    for (const x of r.order.route) h = mix(h, x);
  }
  h = mix(h, w.planFired.length);
  for (const k of w.planFired) h = mix(h, k);
  h = mix(h, w.nextOrderId);
  // The field lattice (M1): every dynamic bit of terrain. Composition is
  // painted once at build; damage and trench are state the checksum must see.
  const f = w.field;
  h = mix(h, f.n);
  h = mix(h, f.cols);
  h = mix(h, f.rows);
  h = mix(h, f.cellEdgeMm);
  for (let i = 0; i < f.n; i++) {
    h = mix(h, f.matOpen[i]);
    h = mix(h, f.matForest[i]);
    h = mix(h, f.matUrban[i]);
    h = mix(h, f.matWater[i]);
    h = mix(h, f.elevationDm[i]);
    h = mix(h, f.damageX1E3[i]);
    h = mix(h, f.trenchX1E6[i]);
  }
  return h >>> 0;
}

/** 16 hex digits: two 32-bit passes with different seeds. */
export function checksum(w: World): string {
  const a = pass(w, 0x811c9dc5);
  const b = pass(w, 0x01000193);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
