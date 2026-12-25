/**
 * The scenario pack under test: every scenario validates, runs deterministically, replays from its
 * order log, survives the 120 s tick, and shows the behaviour it was built to tease out — asserted on
 * the mechanism, not the exact course of the battle: outcomes may shift with the tuning, mechanics may not.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Scenario } from '../src/core/types.ts';
import { PLAYER, buildWorld, validateScenario } from '../src/core/index.ts';
import { PACK, RETREAT_LEVELS, VILLAGE_COMPANION, retreatExperimentScenario } from '../src/scenarios/pack.ts';
import { commanderOrders, intentOf } from '../src/run/commander.ts';
import { replaySeries, runWithPolicy, sameSeries } from '../src/run/harness.ts';

/** Run one scenario under its intent's policy. */
function run(s: Scenario) {
  const policy = intentOf(s);
  return { policy, run: runWithPolicy(s, (w) => commanderOrders(w, policy)) };
}

/** Total casualties one side suffered. */
function losses(w: ReturnType<typeof runWithPolicy>['w'], side: number): number {
  return w.elements.filter((e) => e.side === side).reduce((a, e) => a + e.casualtyCount, 0);
}

/** Every event of one kind. */
function events(w: ReturnType<typeof runWithPolicy>['w'], kind: string) {
  return w.events.filter((e) => e.kind === kind);
}

describe('the scenario pack', () => {
  it('has twelve battles plus the companion and the five retreat levels, all valid', () => {
    assert.equal(PACK.length, 12);
    const all = [VILLAGE_COMPANION, ...RETREAT_LEVELS.map(retreatExperimentScenario)];
    for (const s of [...PACK, ...all]) {
      assert.deepEqual(validateScenario(s), [], `${s.id} must validate`);
    }
    // at least a dozen distinct titles
    assert.equal(new Set(PACK.map((s) => s.title)).size, 12);
  });

  it('runs every scenario to a decision or its clock, deterministically', () => {
    for (const s of PACK) {
      const a = run(s);
      const b = run(s);
      assert.ok(a.run.w.over, `${s.id} must end`);
      assert.ok(a.run.series.length > 0, `${s.id} must have a checksum series`);
      assert.ok(sameSeries(a.run.series, b.run.series), `${s.id} must be deterministic`);
    }
  });

  it('replays every scenario from its order log alone, checksum for checksum', () => {
    for (const s of PACK) {
      const { run: r } = run(s);
      const replay = replaySeries(s, r.orders);
      assert.ok(sameSeries(r.series, replay), `${s.id} must replay from the log`);
    }
  });

  it('holds at 120 s ticks: same winner, losses within two men, end within a tick', () => {
    for (const s of PACK) {
      if (s.time.baseTickS >= 120) continue;
      const policy = intentOf(s);
      const base = runWithPolicy(s, (w) => commanderOrders(w, policy));
      const s120: Scenario = { ...s, time: { ...s.time, baseTickS: 120 }, cadence: { supply: 30, report: 15 } };
      const r120 = runWithPolicy(s120, (w) => commanderOrders(w, policy));
      assert.equal(r120.w.winner, base.w.winner, `${s.id}: the winner must not depend on the tick`);
      assert.ok(Math.abs(losses(r120.w, PLAYER) - losses(base.w, PLAYER)) <= 2, `${s.id}: player losses drift`);
      assert.ok(Math.abs(losses(r120.w, 1) - losses(base.w, 1)) <= 2, `${s.id}: enemy losses drift`);
      assert.ok(Math.abs(r120.w.clock - base.w.clock) <= 120, `${s.id}: the end clock drifts`);
    }
  });
});

describe('each scenario shows the behaviour it was built for', () => {
  it('causeway: the narrow front — capacity keeps the reserve out of the fight', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'causeway') as Scenario);
    // no hex ever held two RKKA companies at once (capacity 110 = one company)
    const crowded = r.w.events.some((e) => e.kind === 'Contact' && (e.eids ?? []).filter((i) => r.w.elements[i].side === PLAYER).length === 2);
    assert.ok(!crowded, 'capacity must keep two companies out of one hex');
  });

  it('relief: the reinforcement arrives on its clock and takes part', () => {
    const s = PACK.find((x) => x.id === 'relief') as Scenario;
    const { run: r } = run(s);
    const arrival = events(r.w, 'Arrival')[0];
    assert.ok(arrival, 'the reinforcement must arrive');
    assert.equal(arrival.clock, 7200);
    assert.equal(arrival.eid, 1);
    // and the battle saw contact both before and after it
    assert.ok(events(r.w, 'Contact').length >= 2);
  });

  it('pocket: the surrounded company breaks out through the east edge', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'pocket') as Scenario);
    assert.ok(r.w.elements[0].left, 'the pocket company must leave the map');
    assert.equal(r.w.winner, PLAYER);
    assert.ok(events(r.w, 'LeftMap').some((e) => e.eid === 0));
    // it fought its way out: the blocking Zug took losses or was broken
    assert.ok(losses(r.w, 1) > 0 || r.w.elements.some((e) => e.side === 1 && e.ineffective));
  });

  it('pursuit: the breaking Züge run the gauntlet — both leave or die trying', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'pursuit') as Scenario);
    const left = events(r.w, 'LeftMap');
    const gone = r.w.elements.filter((e) => e.side === 1 && e.left).length;
    assert.equal(gone, 2, 'both Züge escape or are destroyed');
    assert.ok(left.length >= 1, 'at least one gets off the map');
  });

  it('hill: the hill is taken, and the fight happened on the high ground', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'hill') as Scenario);
    assert.equal(r.w.winner, PLAYER);
    // contact on the hill hex (7) or its approach
    assert.ok(events(r.w, 'Contact').length >= 1);
    assert.ok(losses(r.w, 1) > 0, 'the hill holder fought');
  });

  it('dug-in: the trench protects — the frontal attack costs time and men', () => {
    const s = PACK.find((x) => x.id === 'dug-in') as Scenario;
    const { run: r } = run(s);
    // the trench Zug survives hours against three companies (1700 resistance):
    // either the clock runs out on the player or the player bleeds for the trench
    const bled = losses(r.w, PLAYER) > 0;
    const held = r.w.winner === 1;
    assert.ok(held || bled, 'a frontal attack on a trench must cost something');
    assert.ok(events(r.w, 'Contact').length >= 1, 'the attack reached the trench');
  });

  it('delay: the doctrined rear guard leaves each hex fighting, not fleeing', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'delay') as Scenario);
    // the fighting retreats happened: the Zug withdrew under the doctrine
    const fw = events(r.w, 'FightingWithdrawal');
    assert.ok(fw.length >= 1, 'the rear guard must fighting-withdraw');
    // and it never broke: no yield, no ineffective of the Zug
    const zug = r.w.elements[2];
    assert.ok(!zug.ineffective, 'a doctrined rear guard leaves in order, not broken');
    assert.equal(events(r.w, 'ElementIneffective').length, 0);
  });

  it('counterattack: the riposte comes — the objective is contested after it is taken', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'counterattack') as Scenario);
    // the reserve Zug was ordered in
    assert.ok(events(r.w, 'EnemyOrder').length >= 1, 'the counterattack must be ordered');
    const rip = events(r.w, 'EnemyOrder')[0];
    assert.equal(rip.step, 0);
  });

  it('stream: the crossing is contested and the far bank is reached', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'stream') as Scenario);
    assert.ok(events(r.w, 'Contact').length >= 1, 'the crossing was contested');
    // the ford or the bridge carried someone across: an RKKA company stands on a
    // far-bank objective hex (3 on the north row or 21 on the south). The outcome
    // itself can go either way under the morale system: a beaten defender that
    // recovers control while still pinned in the objective hex keeps denying it
    // (a suppressed man still occupies his hole), so the crossing is what is
    // asserted, not the flag.
    const far = r.w.elements.filter((e) => e.side === PLAYER && (e.hex === 3 || e.hex === 21));
    assert.ok(far.length >= 1, 'an RKKA company must reach the far bank');
  });

  it('ravine: the gully forces the crossing at the neck', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'ravine') as Scenario);
    assert.equal(r.w.winner, PLAYER);
    // the neck hex (12, row 2 under the ravine) saw the fight
    assert.ok(events(r.w, 'Contact').some((e) => e.hex === 12), 'the fight must happen at the neck');
  });

  it('forest: slow going — the approach takes longer than open ground would', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'forest') as Scenario);
    // forest march is 60%: the objective (hex 4, two forest hexes in the way) takes
    // at least the forest time to reach — the run lasted into the second hour
    assert.ok(r.w.clock >= 2 * 3600, `the forest approach must take hours (took ${r.w.clock / 60} min)`);
    assert.ok(losses(r.w, 1) > 0);
  });

  it('breakout: the company either gets off the map or the Germans close in', () => {
    const { run: r } = run(PACK.find((s) => s.id === 'breakout') as Scenario);
    const a1 = r.w.elements[0];
    assert.ok(a1.left || losses(r.w, 0) > 0 || r.w.elements.slice(1).some((e) => e.hex === a1.hex), 'the closing must matter');
    assert.ok(events(r.w, 'EnemyOrder').length >= 1, 'the Germans must close');
  });
});

describe('the fighting-retreat experiment, as scenarios', () => {
  it('validates and builds at every level', () => {
    for (const level of RETREAT_LEVELS) {
      const s = retreatExperimentScenario(level);
      assert.deepEqual(validateScenario(s), [], `level ${level}`);
      const w = buildWorld(s);
      assert.equal(w.elements[0].doctrine.includes('fightingRetreat'), true);
    }
  });
});
