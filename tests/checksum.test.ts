/**
 * Checksum coverage (#21): the checksum hand-lists every field it hashes, so the guard that keeps it
 * honest lives here — every Element and World key is hashed dynamic state or on a written exempt list,
 * and changing any hashed field moves the checksum. Two worlds that differ only in an unhashed field
 * would share a checksum, and replay verification would pass vacuously.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorld,
  checksum,
  ELEMENT_DYNAMIC_KEYS,
  ELEMENT_EXEMPT_KEYS,
  WORLD_DYNAMIC_KEYS,
  WORLD_EXEMPT_KEYS,
} from '../src/core/index.ts';
import type { World } from '../src/core/types.ts';
import { COMPANY, force, run, toe, tinyScenario } from './helpers.ts';

/** A small two-force skirmish run three ticks, so the dynamic fields are populated. */
function build(): World {
  const w = buildWorld(
    tinyScenario({
      rows: ['....'],
      durationS: 4 * 3600,
      forces: [
        force('a', 0, COMPANY, 0, { rallyHex: 0, retreatEdge: 'west' }),
        force('g', 1, toe(30), 1),
      ],
    }),
  );
  run(w, 3);
  return w;
}

/** Apply a different valid value to one element field, keyed by the field's kind. */
function mutateElement(e: World['elements'][number], key: string): void {
  const rec = e as unknown as Record<string, unknown>;
  const v = rec[key];
  if (typeof v === 'boolean') rec[key] = !v;
  else if (typeof v === 'number') rec[key] = v + 1;
  else if (key === 'posture') e.posture = e.posture === 'hold' ? 'move' : 'hold';
  else if (key === 'morale') e.morale = e.morale === 'nominal' ? 'low' : 'nominal';
  else if (key === 'route') e.route = [0];
  else if (key === 'needAccX1E6') e.needAccX1E6[0] += 1;
  else throw new Error(`no mutation written for ${key}`);
}

/** Apply a different valid value to one world field. */
function mutateWorld(w: World, key: string): void {
  switch (key) {
    case 'clock':
      w.clock += 1;
      break;
    case 'tick':
      w.tick += 1;
      break;
    case 'holdX':
      w.holdX += 1;
      break;
    case 'winner':
      w.winner = w.winner === null ? 0 : 1;
      break;
    case 'over':
      w.over = !w.over;
      break;
    case 'contactHexes':
      w.contactHexes = [0];
      break;
    case 'nextOrderId':
      w.nextOrderId += 1;
      break;
    case 'planFired':
      w.planFired = [0];
      break;
    case 'soldiers':
      w.soldiers.status[0] = 1;
      break;
    case 'elements':
      w.elements[0].casualtyCount += 1;
      break;
    case 'runners':
      w.runners.push({ order: { id: w.nextOrderId, eid: 0, kind: 'hold', route: [], submitClock: w.clock }, hex: 0, route: [], bankedMm: 0, legStartClock: w.clock, legSpeedMmPerH: 0 });
      break;
    case 'field':
      w.field.damageX1E3[0] += 1;
      break;
    default:
      throw new Error(`no mutation written for ${key}`);
  }
}

describe('the checksum covers every persistent field (#21)', () => {
  it('every element key is hashed dynamic state or on the written exempt list', () => {
    const keys = Object.keys(build().elements[0]).sort();
    assert.deepEqual(keys, [...ELEMENT_DYNAMIC_KEYS, ...ELEMENT_EXEMPT_KEYS].sort());
  });

  it('every world key is hashed dynamic state or on the written exempt list', () => {
    const keys = Object.keys(build()).sort();
    assert.deepEqual(keys, [...WORLD_DYNAMIC_KEYS, ...WORLD_EXEMPT_KEYS].sort());
  });

  it('changing any hashed element field moves the checksum', () => {
    for (const key of ELEMENT_DYNAMIC_KEYS) {
      const a = build();
      const b = build();
      mutateElement(b.elements[0], key);
      assert.notEqual(checksum(b), checksum(a), key);
    }
  });

  it('changing any hashed world field moves the checksum', () => {
    for (const key of WORLD_DYNAMIC_KEYS) {
      const a = build();
      const b = build();
      mutateWorld(b, key);
      assert.notEqual(checksum(b), checksum(a), key);
    }
  });
});
