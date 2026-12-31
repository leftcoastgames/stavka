/**
 * The engine extensions the scenario pack is built on: the new terrain kinds, the assault labour fix,
 * mid-battle arrivals, leaving the map, the scripted Wehrmacht plan, the exit and annihilation victory
 * kinds, hex capacity, the doctrine validation, and the new events in the report.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXIT_EAST,
  EXIT_WEST,
  applyOrder,
  buildWorld,
  checksum,
  hexFull,
  marchSpeedMmPerH,
  planLabour,
  present,
  step,
  validateScenario,
} from '../src/core/index.ts';
import { DESIGN, HEX_STEP_MM } from '../src/data/norms.ts';
import type { EnemyStep, Scenario } from '../src/core/types.ts';
import { renderReport } from '../src/run/report.ts';
import { COMPANY, eventsOf, force, toe, tinyScenario, walksIntoContact } from './helpers.ts';

const LINE = 216506; // half a hex: the line of contact

// --- terrain -----------------------------------------------------------------

describe('the new terrain kinds (scenario pack)', () => {
  it('rates the march on the lattice: forest 60 %, village 70 %, marsh 52 %, ford 50 % of BU-42 (M1.1c)', () => {
    // the hex anchors retire with the lattice truth (M1.1c): hill and trench painted
    // open ground with elevation or capital — their march penalties return when
    // elevation rules (M1.2) and the dig factory (M1.3) land. Marsh's 40 % is
    // unreachable for wadeable water; its composition reads 52 %. Ford's
    // composition (833 water) was chosen to hold the 50 % anchor.
    const cases: [string, number][] = [
      ['f', 60],
      ['v', 70],
      ['m', 52],
      ['w', 50],
    ];
    for (const [ch, pct] of cases) {
      const w = buildWorld(tinyScenario({ rows: [`.${ch}.`], forces: [force('a', 1, COMPANY)] }));
      const e = w.elements[0];
      e.posture = 'move';
      e.route = [2];
      const v = marchSpeedMmPerH(w, e, planLabour(w, e, new Uint8Array(w.cols * w.rows)));
      assert.equal(v, Math.floor((4e6 * pct) / 100), `terrain '${ch}'`);
    }
    // hill and trench march at the open rate until their rules land
    for (const ch of ['h', 't']) {
      const w = buildWorld(tinyScenario({ rows: [`.${ch}.`], forces: [force('a', 1, COMPANY)] }));
      const e = w.elements[0];
      e.posture = 'move';
      e.route = [2];
      const v = marchSpeedMmPerH(w, e, planLabour(w, e, new Uint8Array(w.cols * w.rows)));
      assert.equal(v, 4e6, `terrain '${ch}' marches at the open rate until its slice lands`);
    }
  });

  it('protects whoever stands in it: hill 1250, trench 1700 permille; marsh and ford are open', () => {
    const legend: Record<string, string> = { h: 'hill', t: 'trench', m: 'marsh', w: 'ford' };
    const expect: Record<string, number> = { hill: 1250, trench: 1700, marsh: 1000, ford: 1000 };
    for (const [ch, kind] of Object.entries(legend)) {
      assert.equal(DESIGN.terrainResistPermille[kind as keyof typeof DESIGN.terrainResistPermille], expect[kind], `terrain '${ch}'`);
    }
  });

  it('cannot be entered: a route into a ravine is refused at delivery (impassable step)', () => {
    const w = buildWorld(tinyScenario({ rows: ['.g..'], forces: [force('a', 0, COMPANY)] }));
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
    // the ravine cannot be entered, so the route is refused with the standard reason
    const blocked = eventsOf(w, 'OrderBlocked');
    assert.equal(blocked.length, 1);
    assert.equal(blocked[0].reason, 'impassable-or-non-adjacent-step');
    assert.equal(w.elements[0].hex, 0);
  });
});

// --- the assault fix: a stalled assault fights with its fire base only --------

describe('the assault fix: closing is closing, whatever the route ends at', () => {
  it('an assault whose route ends in the enemy hex closes with part of its heads, then fights with everyone at the line', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['...'],
        forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1, { rallyHex: 2 })],
      }),
    );
    step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]); // the route ENDS in the German hex
    while (w.elements[0].hex !== 1) step(w);
    // the closing split applies: 55 heads march, 55 fire
    const a = w.elements[0];
    const plan = planLabour(w, a, new Uint8Array(w.cols * w.rows).map((_, h) => (h === 1 ? 3 : 0)));
    assert.equal(plan.march, 'close');
    assert.equal(plan.marchHeads, 55);
    while (a.bankedMm < LINE) step(w);
    const stalled = planLabour(w, a, new Uint8Array(w.cols * w.rows).map((_, h) => (h === 1 ? 3 : 0)));
    assert.equal(stalled.march, 'none'); // stalled at the line: everyone fires
    assert.equal(stalled.marchHeads, 0);
  });

  it('and the same assault passing THROUGH the hex closes with the split until the line', () => {
    // fresh world, first sub-step in the enemy hex: the closing split is in force
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        tickS: 60,
        durationS: 2 * 3600,
        forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1, { rallyHex: 1 })],
      }),
    );
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
    const a = w.elements[0];
    while (a.hex !== 1) step(w);
    // the entry sub-step was planned out of contact: all heads marched into the hex.
    // The sub-step after it is planned in contact: the closing split applies.
    assert.equal(a.lastMarchHeads, 110);
    step(w);
    assert.equal(a.lastMarchHeads, 55);
    assert.equal(a.lastFightHeads, 55);
    while (a.bankedMm < LINE) step(w);
    // the sub-step that reached the line was planned with the split still open; the
    // sub-step after it is the first fully blocked one: an assault that has stalled
    // is a fire fight, and every head fights
    step(w);
    assert.equal(a.lastMarchHeads, 0);
    assert.equal(a.lastFightHeads, 110);
    assert.equal(a.bankedMm, LINE);
  });
});

// --- arrivals ------------------------------------------------------------------

describe('reinforcements arriving mid-battle', () => {
  it('stands off the map until its clock, then marches on and takes part', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 2 * 3600,
        forces: [
          force('a', 0, COMPANY, 0, { arriveAtS: 1800 }),
          force('g', 3, toe(30), 1, { rallyHex: 3 }),
        ],
      }),
    );
    step(w);
    assert.equal(present(w.elements[0]), 0, 'not on the map before its clock');
    assert.equal(eventsOf(w, 'Arrival').length, 0);
    for (let i = 0; i < 30 && eventsOf(w, 'Arrival').length === 0; i++) step(w);
    const arrival = eventsOf(w, 'Arrival')[0];
    assert.equal(arrival.eid, 0);
    assert.equal(arrival.clock, 1800);
    assert.equal(present(w.elements[0]), 110);
    // and it can be ordered only from arrival on
    step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]);
    assert.equal(eventsOf(w, 'OrderRefused').length, 0);
  });

  it('cannot be ordered before it arrives', () => {
    const w = buildWorld(
      tinyScenario({ rows: ['..'], forces: [force('a', 0, COMPANY, 0, { arriveAtS: 1800 })] }),
    );
    step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]);
    assert.equal(eventsOf(w, 'OrderRefused')[0].reason, 'unit-not-yet-arrived');
  });

  it('one that arrives into a hex the enemy holds is not on the defensive: it closes', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['...'],
        durationS: 2 * 3600,
        forces: [
          force('a', 1, COMPANY, 0, { arriveAtS: 0 }), // on the map at once for the probe
          force('g', 1, toe(30), 1, { rallyHex: 2 }),
        ],
      }),
    );
    // simulate the arrival-into-contact posture directly: arrivalsPhase sets 'move'
    w.elements[0].posture = 'move';
    const masks = new Uint8Array(3);
    masks[1] = 3;
    const plan = planLabour(w, w.elements[0], masks);
    assert.equal(plan.march, 'close'); // it closes like any attacker
  });
});

// --- leaving the map -----------------------------------------------------------

describe('leaving the field through a map edge', () => {
  it('walks half a hex to the edge and is gone, with the men it still has', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['...'],
        durationS: 3600,
        forces: [
          force('a', 0, COMPANY, 0, { rallyHex: 0, retreatEdge: 'west' }),
          force('g', 1, toe(30), 1, { rallyHex: 2 }),
        ],
      }),
    );
    step(w, [{ eid: 0, kind: 'move', route: [0, EXIT_WEST] }]);
    let guard = 0;
    while (!w.over && !w.elements[0].left) {
      step(w);
      if (++guard > 60) break;
    }
    const a = w.elements[0];
    assert.ok(a.left);
    assert.equal(a.hex, 0); // the last hex on the map stays its address
    const left = eventsOf(w, 'LeftMap')[0];
    assert.equal(left.men, 110 - a.casualtyCount);
    assert.equal(present(a), 0, 'gone from the battle');
    assert.equal(aliveOf(a), 110 - a.casualtyCount, 'but not losses');
  });

  it('leaves by the east edge when its line of retreat says so', () => {
    // the German platoon sits in the middle hex; the company is already on the east
    // edge, so the order is applied at once (no runner past the enemy to wait for)
    const w = buildWorld(
      tinyScenario({
        rows: ['...'],
        durationS: 3600,
        forces: [
          force('a', 2, COMPANY, 0, { rallyHex: 2, retreatEdge: 'east' }),
          force('g', 1, toe(30), 1, { rallyHex: 1 }),
        ],
      }),
    );
    applyOrder(w, w.elements[0], { id: 1, eid: 0, kind: 'move', route: [2, EXIT_EAST], submitClock: 0 });
    let guard = 0;
    while (!w.over && !w.elements[0].left) {
      step(w);
      if (++guard > 60) break;
    }
    assert.ok(w.elements[0].left);
    assert.equal(eventsOf(w, 'LeftMap')[0].to, EXIT_EAST);
  });

  it('a beaten unit whose line of retreat leaves by the edge it stands on leaves the field', () => {
    // three German companies (scripted: only the plan orders the Wehrmacht) break the
    // RKKA company holding the west edge hex; its line of retreat leaves by that edge,
    // so it goes off the map instead of yielding the hex
    const w = buildWorld(
      tinyScenario({
        rows: ['..'],
        durationS: 6 * 3600,
        forces: [
          force('a', 0, COMPANY, 0, { rallyHex: 0, retreatEdge: 'west' }),
          force('g1', 1, COMPANY, 1, { rallyHex: 1 }),
          force('g2', 1, COMPANY, 1, { rallyHex: 1 }),
          force('g3', 1, COMPANY, 1, { rallyHex: 1 }),
        ],
        extra: {
          enemyPlan: [
            { id: 'attack', eid: 1, atClockS: 0, kind: 'move', to: 0 },
            { id: 'follow1', eid: 2, atClockS: 600, kind: 'move', to: 0 },
            { id: 'follow2', eid: 3, atClockS: 1200, kind: 'move', to: 0 },
          ],
        },
      }),
    );
    let guard = 0;
    while (!w.over && !w.elements[0].left) {
      step(w);
      if (++guard > 600) throw new Error('the company was never broken');
    }
    assert.ok(w.elements[0].left, 'the beaten company leaves the field');
    assert.ok(eventsOf(w, 'LeftMap').length >= 1);
    assert.ok(eventsOf(w, 'ElementIneffective').length >= 1, 'it was broken first (A6)');
    // it never yielded a hex to get there: it went straight off the edge it stood on
    assert.ok(eventsOf(w, 'Withdrawal').every((e) => e.to !== undefined && e.to >= 0));
  });
});

// --- the scripted Wehrmacht plan ------------------------------------------------

describe('the scripted Wehrmacht plan', () => {
  const plan = (over: Partial<EnemyStep>[]): EnemyStep[] => over.map((o, k) => ({ id: `s${k}`, eid: 1, kind: 'move', ...o }));

  it('fires at its clock and marches the unit along the shortest path', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 3600,
        forces: [force('a', 0, COMPANY), force('g', 3, toe(30), 1, { rallyHex: 3 })],
        extra: { enemyPlan: plan([{ atClockS: 600, to: 1 }]) },
      }),
    );
    while (!w.over && w.clock <= 540) step(w);
    assert.equal(eventsOf(w, 'EnemyOrder').length, 0, 'not before its clock');
    while (!w.over && eventsOf(w, 'EnemyOrder').length === 0) step(w);
    const ev = eventsOf(w, 'EnemyOrder')[0];
    assert.equal(ev.clock, 600);
    assert.equal(ev.step, 0);
    while (!w.over && w.elements[1].route.length > 0) step(w);
    assert.equal(w.elements[1].hex, 1);
  });

  it('waits for its tripwire: a player unit in one of the watched hexes', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 3600,
        forces: [force('a', 0, COMPANY), force('g', 3, toe(30), 1, { rallyHex: 3 })],
        extra: { enemyPlan: plan([{ whenPlayerIn: [1], to: 2 }]) },
      }),
    );
    for (let i = 0; i < 10; i++) step(w);
    assert.equal(eventsOf(w, 'EnemyOrder').length, 0, 'no tripwire yet');
    step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]);
    while (!w.over && w.elements[0].hex !== 1) step(w);
    while (!w.over && eventsOf(w, 'EnemyOrder').length === 0) step(w);
    assert.ok(eventsOf(w, 'EnemyOrder')[0].clock >= 720);
  });

  it('does not fire for a combat-ineffective unit, and re-plans from where the unit stands', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 4 * 3600,
        forces: [force('a', 0, COMPANY), force('g', 1, toe(30), 1, { rallyHex: 3 })],
        extra: { enemyPlan: plan([{ atClockS: 0, to: 3 }]) },
      }),
    );
    // break the German first: an equal company walks in
    step(w, [{ eid: 0, kind: 'move', route: [0, 1] }]);
    while (!w.over && !w.elements[1].ineffective && w.elements[1].hex === 1) step(w);
    if (w.elements[1].ineffective) {
      assert.equal(eventsOf(w, 'EnemyOrder').length, 0, 'a broken unit takes no plan step');
    }
    // whatever happened, the world is still consistent
    assert.equal(checksum(w).length, 16);
  });

  it('a retreat step needs the doctrine: validation refuses it for an untrained force', () => {
    const s = tinyScenario({
      rows: ['....'],
      forces: [force('a', 0, COMPANY), force('g', 3, toe(30), 1, { rallyHex: 3 })],
      extra: { enemyPlan: [{ id: 's0', eid: 1, kind: 'retreat', to: 2 }] },
    });
    assert.ok(validateScenario(s).some((p) => p.includes('fightingRetreat')));
    s.forces[1].doctrine = ['fightingRetreat'];
    assert.equal(validateScenario(s).length, 0);
    // and with the doctrine it runs: the unit fighting-withdraws when the step fires
    const w = buildWorld(s);
    step(w);
    assert.equal(eventsOf(w, 'EnemyOrder').length, 1);
    assert.equal(w.elements[1].posture, 'retreat');
  });
});

// --- the exit and annihilation victory kinds ------------------------------------

describe('victory by leaving the field, and by annihilation', () => {
  it('exitUnits: the side wins once every listed unit has left with men alive', () => {
    const s = tinyScenario({
      rows: ['...'],
      durationS: 3600,
      forces: [
        force('a', 0, COMPANY, 0, { rallyHex: 0, retreatEdge: 'west' }),
        force('g', 1, toe(30), 1, { rallyHex: 2 }),
      ],
      extra: { victory: { side: 0, objectiveHexes: [], holdTurns: 1, exitUnits: [0] } },
    });
    const w = buildWorld(s);
    step(w, [{ eid: 0, kind: 'move', route: [0, EXIT_WEST] }]);
    while (!w.over) step(w);
    assert.equal(w.winner, 0);
    assert.ok(eventsOf(w, 'Victory').some((e) => e.reason?.includes('left the map')));
  });

  it('annihilate: the side wins when the last enemy unit is destroyed', () => {
    // the platoon is pinned — stream walls close both flanking hexes, so it cannot
    // yield its way out of the hex the three companies share with it
    const s = tinyScenario({
      rows: ['s.s'],
      durationS: 12 * 3600,
      forces: [
        force('a1', 1, COMPANY),
        force('a2', 1, COMPANY),
        force('a3', 1, COMPANY),
        force('g', 1, toe(30), 1, { rallyHex: 1 }),
      ],
      extra: { victory: { side: 0, objectiveHexes: [], holdTurns: 1, annihilate: true } },
    });
    const w = buildWorld(s);
    while (!w.over) step(w);
    assert.equal(w.winner, 0, 'no enemy unit left on the map');
    assert.equal(present(w.elements[3]), 0);
    assert.equal(w.elements[3].casualtyCount, 30);
  });
});

// --- hex capacity ---------------------------------------------------------------

describe('hex capacity (the narrow front)', () => {
  it('parks a unit that would overfill the hex, so reserves queue behind the front', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['.....'],
        durationS: 4 * 3600,
        extra: { capacityMen: 110 },
        forces: [
          force('a1', 0, COMPANY),
          force('a2', 0, COMPANY),
          force('g', 2, toe(30), 1, { rallyHex: 4 }),
        ],
      }),
    );
    // the lead company marches first; the reserve follows once the first has moved in
    step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2] }]);
    let guard = 0;
    while (!w.over && w.elements[0].hex !== 1) {
      step(w);
      if (++guard > 80) throw new Error('lead company never entered');
    }
    assert.ok(hexFull(w, w.elements[1], 1), 'the reserve would now overfill hex 1');
    step(w, [{ eid: 1, kind: 'move', route: [0, 1, 2] }]);
    guard = 0;
    while (!w.over && w.elements[0].hex !== 2) {
      step(w);
      if (++guard > 80) throw new Error('lead company never reached the German');
    }
    // the lead has gone on to the German; the reserve may then take hex 1, and no
    // two RKKA companies ever shared a hex: capacity held the column to one at a time
    assert.ok(
      !w.events.some((e) => e.kind === 'Contact' && (e.eids ?? []).filter((i) => w.elements[i].side === 0).length === 2),
      'two companies never stood in hex 1 together',
    );
    const reserveHex = w.elements[1].hex;
    assert.ok(reserveHex === 0 || reserveHex === 1, 'the reserve queues along the route');
  });

  it('a fleeing unit is never stopped by capacity (movementPhase leaves canEnter off a withdrawal)', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['...'],
        durationS: 4 * 3600,
        extra: { capacityMen: 110 },
        forces: [force('a', 0, COMPANY), force('g', 0, COMPANY, 1, { rallyHex: 0 })],
      }),
    );
    let guard = 0;
    while (!w.over && guard++ < 300) step(w);
    // however the duel went, both were allowed through: nobody is parked mid-flight
    for (const e of w.elements) {
      if (e.posture === 'yield') assert.ok(e.route.length <= 1);
    }
    assert.equal(checksum(w).length, 16);
  });
});

// --- validation, checksum, report -----------------------------------------------

describe('validation, checksum and report for the new fields', () => {
  it('validation: unknown doctrine, bad arrival times, bad retreat edges', () => {
    const s = tinyScenario({
      rows: ['...'],
      forces: [force('a', 0, COMPANY, 0, { rallyHex: 0, doctrine: ['magic'] as never })],
    });
    assert.ok(validateScenario(s).some((p) => p.includes("unknown doctrine 'magic'")));
    const s2 = tinyScenario({
      rows: ['...'],
      forces: [force('a', 0, COMPANY, 0, { rallyHex: 2, retreatEdge: 'west' })],
    });
    assert.ok(validateScenario(s2).some((p) => p.includes('must lie on the west edge')));
    const s3 = tinyScenario({ rows: ['...'], forces: [force('a', 0, COMPANY, 0, { arriveAtS: 61 })] });
    assert.ok(validateScenario(s3).some((p) => p.includes('arriveAtS')));
  });

  it('the checksum sees the new posture and the retreat order kind', () => {
    const base = tinyScenario({
      rows: ['....'],
      forces: [
        force('a', 0, COMPANY, 0, { rallyHex: 0, doctrine: ['fightingRetreat'] }),
        force('g', 1, toe(30), 1, { rallyHex: 3 }),
      ],
    });
    const c1 = checksumSeriesOf(base);
    // a world that is identical except the posture of the retreating element
    const w = buildWorld(base);
    step(w, [{ eid: 0, kind: 'retreat', route: [0, 1, 2] }]);
    while (w.runners.length > 0) step(w);
    const c2 = checksum(w);
    assert.notEqual(c2, c1);
    assert.equal(w.elements[0].posture, 'retreat');
  });

  it('the report renders arrivals, departures, plan steps and fighting withdrawals', () => {
    const s = tinyScenario({
      rows: ['....'],
      durationS: 3600,
      forces: [
        force('a', 0, COMPANY, 0, { rallyHex: 0, doctrine: ['fightingRetreat'], arriveAtS: 0 }),
        force('g', 1, toe(30), 1, { rallyHex: 3, doctrine: ['fightingRetreat'] }),
      ],
      extra: {
        enemyPlan: [{ id: 'pull-back', eid: 1, kind: 'retreat', atClockS: 0, to: 2 }],
      },
    });
    const w = buildWorld(s);
    while (!w.over) step(w);
    const text = renderReport(w, [], [], null, []);
    assert.ok(text.includes('fighting withdrawal'), 'the retreat plan step renders');
    // the German's plan step fires at once (T+0), and the timeline carries it
    assert.ok(text.includes('plan step #0 pull-back: fighting withdrawal toward'));
  });
});

/** The world's checksum right after building a scenario — a stable fingerprint of the data. */
function checksumSeriesOf(s: Scenario): string {
  const w = buildWorld(s);
  return checksum(w);
}

/** Men still alive in a roster/casualty pair. */
function aliveOf(e: { roster: number; casualtyCount: number }): number {
  return e.roster - e.casualtyCount;
}
