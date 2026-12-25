/**
 * Victory (A12): occupy every objective hex for N consecutive turns — held means at least
 * one element of the winning side in the hex and none of the other side; without objectives
 * a scenario can only end by time.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OrderInput, Scenario, World } from '../src/core/types.ts';
import { buildWorld, step } from '../src/core/index.ts';
import { DESIGN, HEX_STEP_MM, INF_MARCH_MM_PER_H } from '../src/data/norms.ts';
import { COMPANY, force, tinyScenario, toe } from './helpers.ts';

const H = 3600;
const SEC_PER_HEX = HEX_STEP_MM / (INF_MARCH_MM_PER_H / 3600);
const MOVE = (route: number[]): OrderInput => ({ eid: 0, kind: 'move', route });

/** Build, apply the opening orders, run to the end. */
function play(s: Scenario, orders: OrderInput[] = []): World {
  const w = buildWorld(s);
  step(w, orders);
  while (!w.over) step(w);
  return w;
}

/** The clock of the single Victory event, or -1. */
function victoryClock(w: World): number {
  const v = w.events.filter((e) => e.kind === 'Victory');
  return v.length === 1 ? v[0].clock : -1;
}

describe('victory (A12)', () => {
  it('holding the objective for N turns wins, counted from the hex is occupied', () => {
    for (const tickS of [30, 60, 120, 300]) {
      for (const holdTurns of [1, 2, 3]) {
        const s = tinyScenario({ rows: ['...'], tickS, durationS: 5 * H, forces: [force('a', 0, COMPANY)], objectives: [1], holdTurns });
        const w = play(s, [MOVE([0, 1])]);
        assert.equal(w.over, true, `tick ${tickS}, ${holdTurns} turns`);
        assert.equal(w.winner, 0);
        assert.equal(w.events.filter((e) => e.kind === 'TimeExpired').length, 0, 'won before the time ran out');
        const need = SEC_PER_HEX + holdTurns * H;
        const v = victoryClock(w);
        // the hold is counted per 60 s sub-step, so it starts up to one sub-step before the hex is entered
        assert.ok(v >= need - DESIGN.combatSubstepMaxS && v <= need, `tick ${tickS}, ${holdTurns} turns: victory at ${v}, exact ${need}`);
        assert.deepEqual(
          w.events.filter((e) => e.kind === 'ObjectiveTurnHeld').map((e) => e.turn),
          Array.from({ length: holdTurns }, (_, k) => k + 1),
        );
      }
    }
  });

  it('every objective hex must be held at the same time', () => {
    const forces = [force('a', 0, COMPANY), force('b', 0, COMPANY)];
    const both = tinyScenario({ rows: ['...'], durationS: 4 * H, forces, objectives: [1, 2], holdTurns: 1 });
    const one = play(both, [MOVE([0, 1])]); // only the first company moves: hex 2 stays empty
    assert.equal(one.winner, 1, 'one of two objectives is not a victory');
    assert.equal(one.events.filter((e) => e.kind === 'Victory').length, 0);
    assert.equal(one.holdX, 0);

    const w = play(both, [
      MOVE([0, 1]),
      { eid: 1, kind: 'move', route: [0, 1, 2] },
    ]);
    assert.equal(w.winner, 0);
    const need = 2 * SEC_PER_HEX + H; // the second company walks two hexes
    assert.ok(victoryClock(w) >= need - DESIGN.combatSubstepMaxS && victoryClock(w) <= need, `${victoryClock(w)} against ${need}`);
    assert.deepEqual(
      w.events.filter((e) => e.kind === 'ObjectiveTurnHeld').map((e) => e.turn),
      [1],
    );
  });

  it('the enemy in an objective hex stops the count, which restarts from zero when he leaves', () => {
    const make = (): Scenario => tinyScenario({ rows: ['...'], durationS: 4 * H, forces: [force('a', 0, COMPANY), force('g', 2, toe(10), 1)], objectives: [1], holdTurns: 1 });
    const plain = play(make(), [MOVE([0, 1])]);
    assert.equal(plain.winner, 0);

    const w = buildWorld(make());
    step(w, [MOVE([0, 1])]);
    while (w.clock < H / 2) step(w);
    assert.ok(w.holdX > 0 && w.holdX < H, `half an hour into the first turn: held for ${w.holdX} s`);
    const intruder = w.elements[1];
    intruder.hex = 1; // the enemy is back in the objective hex
    step(w);
    assert.equal(w.holdX, 0, 'a hex with the enemy in it is not held');
    intruder.hex = 2;
    while (!w.over) step(w);
    assert.equal(w.winner, 0, 'it can still be won afterwards');
    const lost = victoryClock(w) - victoryClock(plain);
    // what the interruption cost: the time already counted since the hex was entered (25 minutes)
    // plus the minute the enemy stood in it
    assert.ok(lost >= 26 * 60 - DESIGN.combatSubstepMaxS && lost <= H / 2, `${lost} s lost`);
  });

  it('an objective the enemy sits in is never held by the player', () => {
    const s = tinyScenario({ rows: ['...'], durationS: 2 * H, forces: [force('a', 0, COMPANY), force('g', 1, toe(10), 1)], objectives: [1], holdTurns: 1 });
    const w = play(s);
    assert.equal(w.winner, 1);
    assert.equal(w.holdX, 0);
    assert.equal(victoryClock(w), -1);
  });

  it('an empty objective hex is not held either: the scenario ends by time', () => {
    const s = tinyScenario({ rows: ['...'], durationS: 2 * H, forces: [force('a', 0, COMPANY)], objectives: [1], holdTurns: 1 });
    const w = play(s);
    assert.equal(w.over, true);
    assert.equal(w.winner, 1, 'the player did not take it: the Wehrmacht holds');
    assert.equal(w.clock, 2 * H);
    assert.equal(w.events.filter((e) => e.kind === 'TimeExpired').length, 1);
    assert.equal(w.events.filter((e) => e.kind === 'ObjectiveTurnHeld' || e.kind === 'Victory').length, 0);
  });

  it('with no objective hexes the scenario can only end by time', () => {
    const s = tinyScenario({ rows: ['...'], durationS: 2 * H, forces: [force('a', 0, COMPANY)] });
    assert.deepEqual(s.victory.objectiveHexes, []);
    const w = play(s);
    assert.equal(w.clock, 2 * H, 'it ran to the end');
    assert.equal(w.winner, 1);
    assert.equal(w.holdX, 0);
    assert.deepEqual(
      w.events.slice(-1).map((e) => e.kind),
      ['TimeExpired'],
    );
  });

  it('the time can run out first', () => {
    const s = tinyScenario({ rows: ['...'], durationS: H, forces: [force('a', 1, COMPANY)], objectives: [1], holdTurns: 2 });
    const w = play(s);
    assert.equal(w.winner, 1, 'holding for half the required time is not a victory');
    assert.equal(w.holdX, H);
    assert.equal(victoryClock(w), -1);
    assert.equal(w.events.filter((e) => e.kind === 'TimeExpired').length, 1);
  });
});
