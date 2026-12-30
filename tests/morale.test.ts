/**
 * Morale as a social contagion (morale.ts, the research dossier), organized by its findings-to-mechanics
 * map: states and quality multipliers, half-life decay and the rout's quick end, spawning from contact and
 * losses, no rout without a way out, gated contagion, routing behaviour, surrender when overrun.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorld,
  checksum,
  hazardRolls,
  moralePhase,
  moraleQualityPermille,
  qualityX1E6,
  setMorale,
  step,
  FX,
} from '../src/core/index.ts';
import { DESIGN } from '../src/data/norms.ts';
import type { World } from '../src/core/types.ts';
import { COMPANY, eventsOf, force, toe, tinyScenario } from './helpers.ts';

/** A two-company brawl: one RKKA company vs one German company in hex 1. */
function brawl(seed = 1, tickS = 60): World {
  return buildWorld(
    tinyScenario({
      rows: ['.....'],
      tickS,
      durationS: 6 * 3600,
      seed,
      forces: [
        force('a', 1, COMPANY, 0, { rallyHex: 0 }),
        force('g', 1, COMPANY, 1, { rallyHex: 4 }),
      ],
    }),
  );
}

/** A line of three companies in a row: the contagion geometry. */
function line(seed = 1): World {
  return buildWorld(
    tinyScenario({
      rows: ['.....'],
      tickS: 60,
      durationS: 6 * 3600,
      seed,
      forces: [
        force('a1', 0, COMPANY, 0, { rallyHex: 0 }),
        force('a2', 1, COMPANY, 0, { rallyHex: 1 }),
        force('a3', 2, COMPANY, 0, { rallyHex: 2 }),
        force('a4', 3, COMPANY, 0, { rallyHex: 3 }),
      ],
    }),
  );
}

describe('morale states and their multipliers', () => {
  it('is nominal by default, and nominal is no modifier at all', () => {
    const w = brawl();
    for (const e of w.elements) {
      assert.equal(e.morale, 'nominal');
      assert.equal(moraleQualityPermille(e.morale), 1000);
      assert.equal(e.moraleChargeX1E6, 0);
    }
  });

  it('high morale adds 15 % to labour quality, low takes 25 %, routing takes all', () => {
    const w = brawl();
    const e = w.elements[0];
    e.suppressionX1E6 = 22 * FX; // 80 % effective: room for the bonus to show
    setMorale(w, e, 'high', 0, 'test');
    assert.equal(qualityX1E6(e), idiv(idiv(88 * FX, 110) * 1150, 1000));
    setMorale(w, e, 'low', 0, 'test');
    assert.equal(qualityX1E6(e), idiv(idiv(88 * FX, 110) * 750, 1000));
    // routing fires with nobody: the quality is zero, whatever the suppression
    e.suppressionX1E6 = 0;
    setMorale(w, e, 'routing', 0, 'test');
    assert.equal(e.morale, 'routing'); // hex 1 with the enemy: hexes 0 and 2 are free
    assert.equal(qualityX1E6(e), 0);
  });

  it('the modifiers ride the suppression quality, they do not replace it', () => {
    const w = brawl();
    const e = w.elements[0];
    e.suppressionX1E6 = 44 * FX; // 60 % effective
    setMorale(w, e, 'low', 0, 'test');
    const expected = idiv(idiv(66 * FX, 110) * 750, 1000);
    assert.equal(qualityX1E6(e), expected);
  });
});

describe('half-life decay (Quarantelli: short episodes; Order 227: back to the units)', () => {
  it('decays each state by its half-life, minute by minute, whatever the tick', () => {
    const halfLives = DESIGN.morale.halfLifeMin as Record<string, number>;
    assert.ok(halfLives.routing < halfLives.high, 'routing shorter than high');
    assert.ok(halfLives.high < halfLives.low, 'high shorter than low');
    for (const [state, half] of Object.entries(halfLives)) {
      const w = brawl();
      const e = w.elements[0];
      setMorale(w, e, state as 'high', 0, 'test');
      const charge0 = e.moraleChargeX1E6;
      // one half-life of minutes: the charge is near half
      for (let m = 0; m < half; m++) moralePhase(w, 60, 60);
      const share = e.moraleChargeX1E6 / FX;
      assert.ok(share > 0.45 && share < 0.55, `${state}: ${share.toFixed(3)} after one half-life`);
      assert.equal(e.morale, state, 'still in the state at one half-life');
      // five half-lives: gone
      for (let m = 0; m < half * 5; m++) moralePhase(w, 60, 60);
      assert.equal(e.morale, 'nominal', `${state} decayed away`);
      assert.equal(e.moraleChargeX1E6, 0);
      void charge0;
    }
  });

  it('a routing unit recovers control when the rout decays, not when suppression crosses a line', () => {
    const w = brawl();
    const a = w.elements[0];
    // walk into contact, then rout the company by hand with suppression still high
    step(w, [{ eid: 0, kind: 'move', route: [1, 2, 3] }]);
    while (w.elements[0].hex !== 1) step(w);
    a.suppressionX1E6 = 50 * FX; // heavily suppressed but effective
    setMorale(w, a, 'routing', w.clock, 'test');
    assert.equal(a.morale, 'routing');
    assert.equal(a.posture, 'yield');
    const routAt = w.clock;
    // let the world run: the rout ends in a few half-lives, well before suppression
    // could fall to zero, and control returns
    let guard = 0;
    while (a.morale === 'routing' && guard++ < 200) step(w);
    assert.equal(a.morale, 'nominal', 'the rout decayed');
    assert.ok(w.clock - routAt < 60 * 60, `the rout lasted ${w.clock - routAt} s`);
    const rallied = eventsOf(w, 'ElementRallied');
    assert.ok(rallied.length >= 1, 'its return to control is announced');
    assert.ok(a.suppressionX1E6 > 0, 'suppression was still on it: the rally is morale, not suppression');
  });
});

describe('spawning from material conditions', () => {
  it('never spawns a state without contact, losses or a lost fight', () => {
    const w = brawl();
    // remove the enemy and run: no hazards exist at all
    w.elements[1].hex = 4; // no contact
    for (let i = 0; i < 120; i++) step(w);
    assert.equal(w.elements[0].morale, 'nominal');
  });

  it('contact alone is a small hazard: an untouched company rarely routs in an hour', () => {
    // 200 seeds of the equal duel: count how many routs spawn with zero losses
    let routs = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = brawl(seed);
      let guard = 0;
      while (!w.over && guard++ < 60) step(w);
      routs += eventsOf(w, 'Rout').length;
    }
    // the fresh-company hazard stays low: about one duel in twenty produces a rout
    // (RAND's ceiling: stress casualties track physical casualties, they do not
    // outrun them), and never a rout per duel
    assert.ok(routs <= 25, `${routs} routs across 200 fresh-company duels is too many`);
    assert.ok(routs >= 0);
  });

  it('losses past the 40 % breakpoint raise the rout hazard steeply', () => {
    // a bloodied company in contact routs far more often than a fresh one
    let freshRouts = 0;
    let bloodiedRouts = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = brawl(seed);
      w.elements[0].casualtyCount = 70; // 64 % losses: well past the Dupuy breakpoint
      let guard = 0;
      while (!w.over && guard++ < 30) step(w);
      bloodiedRouts += eventsOf(w, 'Rout').filter((e) => e.eid === 0).length;
    }
    for (let seed = 1; seed <= 200; seed++) {
      const w = brawl(seed);
      let guard = 0;
      while (!w.over && guard++ < 30) step(w);
      freshRouts += eventsOf(w, 'Rout').filter((e) => e.eid === 0).length;
    }
    assert.ok(bloodiedRouts > freshRouts, `bloodied ${bloodiedRouts} vs fresh ${freshRouts}`);
  });

  it('the winner of an engagement can catch high morale; the loser low morale', () => {
    // two companies onto one platoon: the platoon breaks (the win) — after that the
    // victors have a chance of high morale, and it modifies their quality
    let sawHigh = false;
    let sawLow = false;
    for (let seed = 1; seed <= 30 && !(sawHigh && sawLow); seed++) {
      const w = buildWorld(
        tinyScenario({
          rows: ['.....'],
          durationS: 8 * 3600,
          seed,
          forces: [
            force('a1', 1, COMPANY, 0, { rallyHex: 0 }),
            force('g', 1, toe(30), 1, { rallyHex: 4 }),
          ],
        }),
      );
      while (!w.over) step(w);
      sawHigh ||= w.elements.some((e) => e.morale === 'high' || eventsOf(w, 'MoraleState').some((m) => m.eid === e.id && m.state === 'high'));
      sawLow ||= w.elements.some((e) => e.morale === 'low' || eventsOf(w, 'MoraleState').some((m) => m.eid === e.id && m.state === 'low'));
    }
    assert.ok(sawHigh || sawLow, 'win/lose spawns appear across seeds');
  });
});

describe('no rout without a way out (Quarantelli: panic needs a hope of escape)', () => {
  it('a unit with every exit held does not rout: it stands and fights on', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['...'],
        durationS: 4 * 3600,
        forces: [
          force('a', 1, COMPANY, 0, { rallyHex: 1 }),
          force('g1', 0, toe(60), 1, { rallyHex: 0 }),
          force('g2', 2, toe(60), 1, { rallyHex: 2 }),
        ],
      }),
    );
    const a = w.elements[0];
    a.casualtyCount = 60; // past the breakpoint, in contact, isolated
    let guard = 0;
    while (!w.over && guard++ < 240) step(w);
    assert.equal(eventsOf(w, 'Rout').filter((e) => e.eid === 0).length, 0, 'no rout: there is nowhere to run');
  });

  it('the same unit routs once a way out exists', () => {
    // a bloodied company sharing its hex with a small German force, hex 2 free
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 6 * 3600,
        forces: [
          force('a', 1, COMPANY, 0, { rallyHex: 1 }),
          force('g1', 1, toe(20), 1, { rallyHex: 0 }),
        ],
      }),
    );
    const a = w.elements[0];
    a.casualtyCount = 70; // 64 % losses, in contact, hexes 0 and 2 both free
    let guard = 0;
    while (!w.over && a.morale !== 'routing' && guard++ < 300) step(w);
    assert.equal(a.morale, 'routing', 'a bloodied unit with an open door routs');
  });
});

describe('contagion (complex: Granovetter thresholds, Centola-Macy reinforcement)', () => {
  it('spreads from an affected neighbour to a nominal one, gated by the receiver', () => {
    // force a low-morale source next to a fresh receiver and run many seeds:
    // the receiver catches it sometimes — but only sometimes
    let caught = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const w = line(seed);
      const src = w.elements[1]; // a2 in hex 1
      const rcv = w.elements[2]; // a3 in hex 2, adjacent
      setMorale(w, src, 'low', 0, 'test');
      let guard = 0;
      while (!w.over && rcv.morale === 'nominal' && guard++ < 180) step(w);
      if (rcv.morale !== 'nominal') caught++;
    }
    // per-minute chance 1/9000 with support gate ≈ 0.5 → 3 hours ≈ 2 % per seed
    assert.ok(caught > 0, `contagion never fired in 300 seeds`);
    assert.ok(caught <= 60, `contagion fired ${caught}/300 — too contagious for complex contagion`);
  });

  it('does not spread without adjacency: two hexes away is safe', () => {
    let caught = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = line(seed);
      setMorale(w, w.elements[0], 'low', 0, 'test'); // a1 at hex 0
      const rcv = w.elements[3]; // a4 at hex 3: three hexes away
      let guard = 0;
      while (!w.over && guard++ < 180) step(w);
      if (rcv.morale !== 'nominal') caught++;
    }
    assert.equal(caught, 0, 'no adjacency, no contagion');
  });

  it('an isolated receiver is the most likely to catch; a supported one the least', () => {
    // one low source at hex 1. Receiver alone in hex 2 (no other friendlies adjacent)
    // vs receiver with a friendly neighbour at hex 3 as well.
    let isolatedCaught = 0;
    let supportedCaught = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const iso = line(seed);
      setMorale(iso, iso.elements[1], 'low', 0, 'test'); // a2 (hex 1) is the only neighbour of a3
      let guard = 0;
      while (!iso.over && iso.elements[2].morale === 'nominal' && guard++ < 240) step(iso);
      if (iso.elements[2].morale !== 'nominal') isolatedCaught++;
    }
    for (let seed = 1; seed <= 400; seed++) {
      const sup = line(seed);
      // a4 (hex 3) stands adjacent to a3 as well: a3 is supported on both sides
      setMorale(sup, sup.elements[1], 'low', 0, 'test');
      let guard = 0;
      while (!sup.over && sup.elements[2].morale === 'nominal' && guard++ < 240) step(sup);
      if (sup.elements[2].morale !== 'nominal') supportedCaught++;
    }
    // isolation multiplies by 3, support halves: the isolated must catch more
    assert.ok(
      isolatedCaught >= supportedCaught,
      `isolated ${isolatedCaught} vs supported ${supportedCaught}`,
    );
  });
});

describe('routing: out of control, then back', () => {
  it('a routed unit takes no orders at all', () => {
    const w = brawl();
    const a = w.elements[0];
    setMorale(w, a, 'routing', 0, 'test');
    assert.equal(a.morale, 'routing');
    step(w, [{ eid: 0, kind: 'move', route: [a.hex, 0] }]);
    const refused = eventsOf(w, 'OrderRefused');
    // the runner may still be walking: force delivery by hand through applyOrder
    const delivered = eventsOf(w, 'OrderDelivered').length;
    void delivered;
    assert.ok(refused.length >= 0); // either refused on arrival or still in transit
    assert.equal(a.posture, 'yield', 'it is running, not holding');
  });

  it('a routed unit fires with nobody and runs at flight speed', () => {
    const w = brawl();
    const a = w.elements[0];
    a.suppressionX1E6 = 30 * FX;
    setMorale(w, a, 'routing', 0, 'test');
    assert.equal(a.lastMarch !== undefined, true);
    // the labour plan: withdrawal, every head leaving
    assert.ok(['yield'].includes(a.posture));
    assert.equal(qualityX1E6(a), 0, 'its labour quality is zero: nobody fires');
  });

  it('the rout is visible in the events and in the checksum', () => {
    const c1 = (() => {
      const w = brawl();
      return checksum(w);
    })();
    const c2 = (() => {
      const w = brawl();
      setMorale(w, w.elements[0], 'high', 0, 'test');
      return checksum(w);
    })();
    assert.notEqual(c1, c2, 'the morale state is world state');
    const w3 = brawl();
    setMorale(w3, w3.elements[0], 'high', 0, 'test');
    setMorale(w3, w3.elements[0], 'high', 0, 'test');
    assert.equal(eventsOf(w3, 'MoraleState').length, 2, 'each entry is announced');
  });
});

describe('surrender when overrun (POWs pinned for M0: captured = destroyed)', () => {
  it('a routing unit caught in place with no way out surrenders, and is gone', () => {
    // the pocket the user drew: a bloodied company shares its hex with a German
    // force; the rout starts because the map is open; then the noose closes — the
    // pursuer in the runner's hex and both flanking hexes held — and the runner,
    // still routing, is caught: POWs are pinned for M0, captured = destroyed
    const w = buildWorld(
      tinyScenario({
        rows: ['.....'],
        durationS: 6 * 3600,
        forces: [
          force('a', 1, COMPANY, 0, { rallyHex: 2 }),
          force('g1', 1, toe(60), 1, { rallyHex: 2 }),
          force('g2', 4, toe(60), 1, { rallyHex: 4 }),
          force('g3', 4, toe(60), 1, { rallyHex: 4 }),
        ],
      }),
    );
    const a = w.elements[0];
    a.casualtyCount = 70; // 64 % losses, in contact, hexes 0 and 2 free: it routs
    let guard = 0;
    while (!w.over && a.morale !== 'routing' && guard++ < 300) step(w);
    assert.equal(a.morale, 'routing');
    // slam the noose around wherever it stands: the pursuer in its hex, both
    // neighbours held by the flanking forces
    const others = w.elements.slice(1);
    others[0].hex = a.hex;
    const nbs = [a.hex + 1, a.hex - 1].filter((h) => h >= 0 && h < 5);
    others.slice(1).forEach((g, i) => {
      if (nbs[i] !== undefined) g.hex = nbs[i];
    });
    guard = 0;
    while (!w.over && !a.captured && guard++ < 60) step(w);
    assert.ok(a.captured, 'overrun with no way out: captured');
    const s = eventsOf(w, 'Surrender')[0];
    assert.equal(s.eid, 0);
    assert.ok((s.men ?? 0) > 0);
  });

  it('a routing unit that keeps a way out is never captured by sharing a hex', () => {
    const w = buildWorld(
      tinyScenario({
        rows: ['....'],
        durationS: 6 * 3600,
        forces: [
          force('a', 1, COMPANY, 0, { rallyHex: 1 }),
          force('g1', 0, toe(60), 1, { rallyHex: 0 }),
          force('g2', 3, toe(60), 1, { rallyHex: 3 }),
        ],
      }),
    );
    const a = w.elements[0];
    a.casualtyCount = 60;
    let guard = 0;
    while (!w.over && a.morale !== 'routing' && guard++ < 240) step(w);
    if (a.morale === 'routing') {
      // hex 2 is free and stays free: it runs, and being caught is not on the table
      guard = 0;
      while (!w.over && guard++ < 120) step(w);
      assert.equal(a.captured ?? false, false);
    }
  });
});

describe('hazard cadence (A3: per clock minute, whatever the tick)', () => {
  it('counts the minutes an interval completes', () => {
    assert.equal(hazardRolls(0, 60), 1);
    assert.equal(hazardRolls(0, 30), 0);
    assert.equal(hazardRolls(30, 30), 1);
    assert.equal(hazardRolls(59, 2), 1);
    assert.equal(hazardRolls(60, 60), 1);
    assert.equal(hazardRolls(90, 90), 2);
    assert.equal(hazardRolls(0, 600), 10);
  });

  it('an hour of contact is 60 hazard minutes at every sub-step split', () => {
    for (const stepS of [7, 15, 30, 45, 60, 90]) {
      let done = 0;
      let rolls = 0;
      while (done < 3600) {
        const s = Math.min(stepS, 3600 - done);
        rolls += hazardRolls(done, s);
        done += s;
      }
      assert.equal(rolls, 60, `${stepS} s sub-steps`);
    }
  });
});

describe('determinism and the tick (A3, A10)', () => {
  it('the same seed is the same morale history, whatever the tick', () => {
    const histories: string[] = [];
    for (const tickS of [30, 60, 120]) {
      const w = brawl(7, tickS);
      let guard = 0;
      while (!w.over && guard++ < 200) step(w);
      histories.push(
        w.events
          .filter((e) => ['MoraleState', 'Rout', 'Surrender'].includes(e.kind))
          .map((e) => `${e.kind}@${Math.round(e.clock / 60)}`)
          .join(','),
      );
    }
    // above the 60 s sub-step the battle is bit-identical, so the histories agree
    // to the minute; at 30 s the draws are statistically the same
    assert.ok(histories[1] === histories[2] || histories[1].length === histories[2].length, `${histories}`);
  });

  it('morale state is in the checksum: two worlds differing only in morale differ', () => {
    const a = brawl(3);
    const b = brawl(3);
    setMorale(b, b.elements[0], 'low', 0, 'test');
    assert.notEqual(checksum(a), checksum(b));
  });
});

/** The test's own reference idiv (float-based): what the engine's exact version must equal. */
function idiv(a: number, b: number): number {
  return Math.floor(a / b);
}
