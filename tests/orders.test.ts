/**
 * Orders as runners (A8): an order travels from the player's map edge at foot speed;
 * a runner who must pass through the enemy is intercepted, and the player sees it.
 * Latency is foot-march time, not a click.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { World } from '../src/core/types.ts';
import { buildWorld, runnerStartHex, step } from '../src/core/index.ts';
import { FX, HEX_STEP_MM, INF_MARCH_MM_PER_H } from '../src/data/norms.ts';
import { COMPANY, force, run, tinyScenario, toe } from './helpers.ts';

const SEC_PER_HEX = HEX_STEP_MM / (INF_MARCH_MM_PER_H / 3600);

const ENEMY = toe(30);

/** The clock of the run's OrderDelivered event, or undefined. */
function delivered(w: World): number | undefined {
  return w.events.find((e) => e.kind === 'OrderDelivered')?.clock;
}

describe('order latency', () => {
  it('starts at the edge hex nearest the unit', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 2, COMPANY), force('g', 1, ENEMY, 1)] }));
    assert.equal(runnerStartHex(w, 2), 0); // ties go to the first edge hex in index order
    assert.equal(runnerStartHex(w, 8), 3); // (2,2): (0,1) and (0,2) tie at two steps; first in index order
  });

  it('is delivered at once to a unit standing on the start hex', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 0, COMPANY)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2] }]]]));
    assert.equal(delivered(w), 0);
    assert.equal(w.runners.length, 0);
    assert.equal(w.elements[0].posture, 'move');
  });

  it('takes one hex of walking per hex between the edge and the unit', () => {
    for (const tickS of [30, 60, 120]) {
      const w = buildWorld(tinyScenario({ rows: ['....'], tickS, durationS: 3600, forces: [force('a', 3, COMPANY)] }));
      run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [3] }]]]));
      assert.equal(w.runners.length, 1, 'in transit');
      assert.equal(w.elements[0].posture, 'hold', 'not yet under orders');
      const ideal = 3 * SEC_PER_HEX; // 1169 s
      run(w, Math.ceil(3600 / tickS));
      const t = delivered(w);
      assert.ok(t !== undefined, `tick ${tickS}: never delivered`);
      assert.ok(t < ideal && t + tickS >= ideal, `tick ${tickS}: delivered on the step [${t}, ${t + tickS}) for an ideal ${ideal}`);
    }
  });

  it('walks around the enemy when there is a way, at no extra risk', () => {
    const w = buildWorld(tinyScenario({ forces: [force('a', 2, COMPANY), force('g', 1, ENEMY, 1)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [2, 5] }]]]));
    const ideal = 3 * SEC_PER_HEX;
    run(w, 20);
    const t = delivered(w);
    assert.ok(t !== undefined && t < ideal && t + 60 >= ideal, `detour delivered at ${t}`);
    assert.equal(w.events.filter((e) => e.kind === 'OrderIntercepted').length, 0);
    assert.equal(w.elements[0].posture, 'move');
  });

  it('never catches a unit that walks away from it at the same speed, until that unit stops', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], durationS: 3600, forces: [force('a', 0, COMPANY)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2] }]]]));
    run(w, 8); // the unit is in hex 1 since 420 s
    assert.equal(w.elements[0].hex, 1);
    run(w, 1, new Map([[9, [{ eid: 0, kind: 'move', route: [1, 2, 3] }]]]));
    run(w, 40);
    const second = w.events.find((e) => e.kind === 'OrderDelivered' && e.orderId === 2);
    const t = second?.clock ?? -1;
    // the runner (from hex 0 at 540 s) reaches hex 2 at 540 + 2 × 389.7 = 1319 s
    const ideal = 540 + 2 * SEC_PER_HEX;
    assert.ok(t < ideal && t + 60 >= ideal, `delivered at ${t}, ideal ${ideal}`);
    // the order is read from the unit's position when it arrives, not when it was written
    assert.deepEqual(w.elements[0].route.slice(), []);
    assert.equal(w.elements[0].hex, 3);
  });

  it('a hold order stops a moving unit', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], durationS: 600, forces: [force('a', 0, COMPANY)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]]]));
    run(w, 1, new Map([[1, [{ eid: 0, kind: 'hold', route: [0] }]]]));
    assert.equal(w.elements[0].posture, 'hold');
    assert.deepEqual(w.elements[0].route, []);
    run(w, 8);
    assert.equal(w.elements[0].hex, 0);
  });
});

describe('cut off', () => {
  it('intercepts the runner when enemy troops are between the edge and the unit', () => {
    const w = buildWorld(tinyScenario({ rows: ['...'], durationS: 1800, forces: [force('a', 2, COMPANY), force('g', 1, ENEMY, 1)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [2, 1] }]]]));
    run(w, 30);
    const x = w.events.find((e) => e.kind === 'OrderIntercepted');
    assert.ok(x, 'intercepted');
    assert.equal(x.hex, 1);
    assert.deepEqual(x.eids, [1]); // the enemy element standing there
    assert.equal(x.orderId, 1);
    assert.ok(x.clock < SEC_PER_HEX && x.clock + 60 >= SEC_PER_HEX, `at ${x.clock}`);
    assert.equal(delivered(w), undefined, 'the order never arrives');
    assert.equal(w.runners.length, 0);
    assert.equal(w.elements[0].posture, 'hold');
  });

  it('reports an unreachable unit instead of teleporting the order', () => {
    const w = buildWorld(tinyScenario({ rows: ['.s.'], durationS: 600, forces: [force('a', 2, COMPANY)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [2, 1] }]]]));
    const blocked = w.events.find((e) => e.kind === 'OrderBlocked');
    assert.equal(blocked?.reason, 'no-route-to-unit');
    assert.equal(w.runners.length, 0);
    assert.equal(delivered(w), undefined);
  });

  it('drops a runner whose unit has been destroyed', () => {
    const w = buildWorld(tinyScenario({ rows: ['....'], durationS: 600, forces: [force('a', 3, COMPANY)] }));
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [3] }]]]));
    assert.equal(w.runners.length, 1);
    w.elements[0].casualtyCount = w.elements[0].roster;
    step(w);
    assert.equal(w.runners.length, 0);
    assert.equal(delivered(w), undefined);
  });
});

describe('what a delivered order does', () => {
  const fresh = (): World => buildWorld(tinyScenario({ rows: ['....'], durationS: 3600, forces: [force('a', 0, COMPANY)] }));

  it('refuses a route that does not begin at the unit', () => {
    const w = fresh();
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [1, 2] }]]]));
    const blocked = w.events.find((e) => e.kind === 'OrderBlocked');
    assert.equal(blocked?.reason, 'route-does-not-start-at-unit');
    assert.equal(w.elements[0].posture, 'hold');
  });

  it('follows the valid prefix of a route and reports where it broke off', () => {
    const w = fresh();
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 3] }]]])); // 1 -> 3 is not adjacent
    assert.deepEqual(w.elements[0].route, [1]);
    assert.equal(w.elements[0].posture, 'move');
    const blocked = w.events.find((e) => e.kind === 'OrderBlocked');
    assert.equal(blocked?.reason, 'impassable-or-non-adjacent-step');
    assert.equal(blocked?.hex, 1);
    run(w, 12);
    assert.equal(w.elements[0].hex, 1);
    assert.equal(w.elements[0].posture, 'hold');
  });

  it('reads the route from where the unit is when the order arrives', () => {
    const w = fresh();
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]]]));
    run(w, 20); // the unit reached hex 3 at 1200 s
    assert.equal(w.elements[0].hex, 3);
    run(w, 1, new Map([[21, [{ eid: 0, kind: 'move', route: [3] }]]]));
    assert.equal(w.elements[0].posture, 'hold');
    // a stale route that no longer contains the unit is refused, not guessed at
    run(w, 1, new Map([[22, [{ eid: 0, kind: 'move', route: [1, 2] }]]]));
    run(w, 21); // the runner walks three hexes to the unit
    const last = w.events.filter((e) => e.kind === 'OrderBlocked').pop();
    assert.equal(last?.reason, 'route-does-not-start-at-unit');
  });

  it('refuses movement, but not a hold, for a combat-ineffective unit', () => {
    const w = fresh();
    const e = w.elements[0];
    e.ineffective = true;
    e.suppressionX1E6 = e.roster * FX; // fully pinned: it cannot rally while the order is on its way
    e.posture = 'ineffective';
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'move', route: [0, 1] }]]]));
    assert.deepEqual(
      w.events.slice(1).map((x) => [x.kind, x.reason]),
      [
        ['OrderSubmitted', undefined],
        ['OrderDelivered', undefined],
        ['OrderRefused', 'combat-ineffective'],
      ],
    );
    assert.equal(e.posture, 'ineffective');
    run(w, 1, new Map([[1, [{ eid: 0, kind: 'hold', route: [0] }]]]));
    assert.equal(w.events.filter((x) => x.kind === 'OrderDelivered').length, 2);
    assert.equal(w.events.filter((x) => x.kind === 'OrderRefused').length, 1);
  });

  it('numbers orders in submission order and stamps them on every event', () => {
    const w = fresh();
    run(w, 1, new Map([[0, [{ eid: 0, kind: 'hold', route: [0] }, { eid: 0, kind: 'move', route: [0, 1] }]]]));
    assert.deepEqual(
      w.events.slice(1, 5).map((x) => [x.kind, x.orderId]),
      [
        ['OrderSubmitted', 1],
        ['OrderDelivered', 1],
        ['OrderSubmitted', 2],
        ['OrderDelivered', 2],
      ],
    );
    assert.equal(w.nextOrderId, 3);
  });
});
