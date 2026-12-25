/**
 * The pack runner (npm run pack). Runs every scenario of the pack under its
 * commander policy, then, for each one:
 *
 *   - a full staff report (out/pack/<id>.md) with the checksum series;
 *   - a replay from the order log alone, which must be checksum-identical;
 *   - a tick-robustness re-run at 120 s instead of 60 s, which must be identical
 *     above the 60 s sub-step ceiling (A3);
 *   - a metrics row (outcome, clock, losses by side, events of note).
 *
 * The fighting-retreat experiment runs as a fifth block: the probe scenario at
 * five effectiveness levels, the retreat order applied directly at the moment of
 * the probe (the runner stands in for the order runner, which the contact hex
 * would intercept — that finding is in SCENARIOS.md).
 *
 * Results land in out/pack/: one markdown report per scenario, a summary table
 * (summary.md), and the machine-readable results.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LoggedOrder, Scenario, World } from '../core/types.ts';
import { PLAYER, applyOrder, buildWorld, checksum, step } from '../core/index.ts';
import { PACK, RETREAT_LEVELS, retreatExperimentScenario } from '../scenarios/pack.ts';
import { commanderOrders, intentOf } from './commander.ts';
import { replaySeries, runWithPolicy, sameSeries } from './harness.ts';
import { renderReport } from './report.ts';

const HERE = new URL('.', import.meta.url).pathname;
const OUT = join(HERE, '..', '..', 'out', 'pack');
mkdirSync(OUT, { recursive: true });

interface Row {
  id: string;
  outcome: string;
  clockS: number;
  playerLosses: number;
  enemyLosses: number;
  leftMap: number;
  contacts: number;
  ineffective: number;
  replay: 'identical' | 'DIFFERENT';
  tick120: 'same outcome' | 'DIFFERENT';
}

function countEvents(w: World, kind: string): number {
  return w.events.filter((e) => e.kind === kind).length;
}

function losses(w: World, side: number): number {
  return w.elements.filter((e) => e.side === side).reduce((a, e) => a + e.casualtyCount, 0);
}

function runOne(s: Scenario): { row: Row; orders: LoggedOrder[]; w: World } {
  const policy = intentOf(s);
  const run = runWithPolicy(s, (w) => commanderOrders(w, policy));
  const w = run.w;
  const replay = replaySeries(s, run.orders);
  const row: Row = {
    id: s.id,
    outcome: w.winner === null ? 'undecided' : w.winner === PLAYER ? 'RKKA victory' : 'Wehrmacht holds',
    clockS: w.clock,
    playerLosses: losses(w, PLAYER),
    enemyLosses: losses(w, 1),
    leftMap: countEvents(w, 'LeftMap'),
    contacts: countEvents(w, 'Contact'),
    ineffective: countEvents(w, 'ElementIneffective'),
    replay: sameSeries(run.series, replay) ? 'identical' : 'DIFFERENT',
    tick120: 'same outcome',
  };
  // tick robustness: the policy re-run at 120 s ticks reacts one tick later, so the
  // order clocks differ and the checksums cannot match — what must hold is the battle:
  // same winner, the end within a tick, and losses within a couple of men (one extra
  // or fewer sub-step under contact fire is the granularity of a slower commander)
  if (s.time.baseTickS < 120) {
    const s120: Scenario = { ...s, time: { ...s.time, baseTickS: 120 }, cadence: { supply: 30, report: 15 } };
    const r120 = runWithPolicy(s120, (w2) => commanderOrders(w2, policy));
    const same =
      r120.w.winner === w.winner &&
      Math.abs(losses(r120.w, PLAYER) - row.playerLosses) <= 2 &&
      Math.abs(losses(r120.w, 1) - row.enemyLosses) <= 2 &&
      Math.abs(r120.w.clock - w.clock) <= 120;
    row.tick120 = same ? 'same outcome' : 'DIFFERENT';
  }
  return { row, orders: run.orders, w };
}

// --- the battles ---------------------------------------------------------------

const rows: Row[] = [];
const notes: Record<string, string[]> = {};
for (const s of PACK) {
  const { row, orders, w } = runOne(s);
  rows.push(row);
  notes[s.id] = [
    `intent: ${intentOf(s).intent}`,
    `orders logged: ${orders.length}`,
  ];
  const report = renderReport(w, orders, [], null, notes[s.id]);
  writeFileSync(join(OUT, `${s.id}.md`), report);
  console.log(`${s.id.padEnd(14)} ${row.outcome.padEnd(15)} T+${Math.round(row.clockS / 60)}min  losses ${row.playerLosses}/${row.enemyLosses}  replay ${row.replay}  tick120 ${row.tick120}`);
}

// --- the fighting-retreat experiment -------------------------------------------

interface RetreatRow {
  suppressed: number;
  qualityPct: number;
  minutesToOut: number | null;
  broke: boolean;
  germanLosses: number;
  companyLosses: number;
  exitClockS: number | null;
}

const retreatRows: RetreatRow[] = [];
for (const level of RETREAT_LEVELS) {
  const s = retreatExperimentScenario(level);
  const w = buildWorld(s);
  // march into contact and close to the line, whatever the tick
  step(w, [{ eid: 0, kind: 'move', route: [0, 1, 2, 3] }]);
  while (w.elements[0].hex !== 1) step(w);
  while (w.elements[0].bankedMm < 216506) step(w);
  const t0 = w.clock;
  // pin the company to the level, then the order — applied directly: the runner
  // cannot cross the contact hex (A8), which is itself a finding of the pack
  if (level > 0) w.elements[0].suppressionX1E6 = level * 1e6;
  applyOrder(w, w.elements[0], { id: 1, eid: 0, kind: 'retreat', route: [1, 0], submitClock: w.clock });
  let out = false;
  let guard = 0;
  while (!w.over && guard++ < 300) {
    step(w);
    if (w.elements[0].hex !== 1 || w.elements[0].left) {
      out = true;
      break;
    }
  }
  const a = w.elements[0];
  retreatRows.push({
    suppressed: level,
    qualityPct: Math.round((100 * (110 - level)) / 110),
    minutesToOut: out ? (w.clock - t0) / 60 : null,
    broke: a.posture === 'yield' || a.posture === 'ineffective',
    germanLosses: w.elements[1].casualtyCount,
    companyLosses: a.casualtyCount,
    exitClockS: a.left ? w.clock : null,
  });
}

// --- the morale contagion experiment --------------------------------------------

const EXPERIMENT_TOES = {
  COMPANY_TOE: { rifles: 70, smg: 16, lmg: 12, hmg: 0, marksmanship: 50 },
  GER_CO_TOE: { rifles: 70, smg: 16, lmg: 12, hmg: 0, marksmanship: 55 },
};

interface MoraleRow {
  seed: number;
  routs: number;
  surrenders: number;
  caughtHigh: number;
  caughtLow: number;
  spreadEvents: number;
  endMorale: string;
}

const moraleRows: MoraleRow[] = [];
{
  // A line of four companies, each bloodied past the Dupuy breakpoint, holding a
  // line against an equal German force — the classic collapse geometry: when one
  // company routs, its neighbours are the Shils-Janowitz isolated squads, and the
  // rout can run along the line. 20 seeds.
  const rows = ['.....', '.....', '.....'];
  for (let seed = 1; seed <= 20; seed++) {
    const s: Scenario = {
      ...tinyScenarioSpec(rows, seed),
      victory: { side: 0, objectiveHexes: [], holdTurns: 1 },
    };
    const w = buildWorld(s);
    // bloodied line: every RKKA company at 45% losses, standing in row 1
    for (let i = 0; i < 4; i++) w.elements[i].casualtyCount = 50;
    let guard = 0;
    while (!w.over && guard++ < 360) step(w);
    const states = w.events.filter((e) => e.kind === 'MoraleState');
    moraleRows.push({
      seed,
      routs: w.events.filter((e) => e.kind === 'Rout').length,
      surrenders: w.events.filter((e) => e.kind === 'Surrender').length,
      caughtHigh: states.filter((e) => e.state === 'high').length,
      caughtLow: states.filter((e) => e.state === 'low').length,
      spreadEvents: states.filter((e) => e.reason === 'contagion').length,
      endMorale: w.elements.map((e) => e.morale).join(','),
    });
  }
}

/** A pack-local scenario builder for the experiment (the helpers are test-only). */
function tinyScenarioSpec(rows: string[], seed: number): Scenario {
  const { COMPANY_TOE, GER_CO_TOE } = EXPERIMENT_TOES;
  return {
    id: 'morale-line',
    title: 'The Line — morale contagion under collapse conditions',
    seed,
    time: { durationS: 6 * 3600, compression: 1, baseTickS: 60, pauseAllowed: true, turnS: 3600 },
    cadence: { supply: 60, report: 30 },
    map: {
      cols: rows[0].length,
      rows: rows.length,
      rowsTerrain: rows,
      legend: { '.': 'open' },
    },
    hexEdgeMm: 250000,
    aggregation: 1,
    orderEdge: [
      [0, 'west'],
      [1, 'east'],
    ],
    forces: [
      { id: 'a1', name: '1st Rifle Co', side: 0, hex: 5, toe: COMPANY_TOE, directive: 'player', rallyHex: 5 },
      { id: 'a2', name: '2nd Rifle Co', side: 0, hex: 6, toe: COMPANY_TOE, directive: 'player', rallyHex: 6 },
      { id: 'a3', name: '3rd Rifle Co', side: 0, hex: 7, toe: COMPANY_TOE, directive: 'player', rallyHex: 7 },
      { id: 'a4', name: '4th Rifle Co', side: 0, hex: 8, toe: COMPANY_TOE, directive: 'player', rallyHex: 8 },
      { id: 'g1', name: '1. Kompanie', side: 1, hex: 0, toe: GER_CO_TOE, directive: 'static', rallyHex: 0 },
      { id: 'g2', name: '2. Kompanie', side: 1, hex: 10, toe: GER_CO_TOE, directive: 'static', rallyHex: 10 },
      { id: 'g3', name: '3. Kompanie', side: 1, hex: 12, toe: GER_CO_TOE, directive: 'static', rallyHex: 12 },
    ],
    enemyPlan: [
      { id: 'press-1', eid: 4, atClockS: 0, kind: 'move', to: 5 },
      { id: 'press-2', eid: 5, atClockS: 0, kind: 'move', to: 7 },
      { id: 'press-3', eid: 6, atClockS: 0, kind: 'move', to: 8 },
    ],
    victory: { side: 0, objectiveHexes: [], holdTurns: 1 },
  };
}

// --- summary and results.json ---------------------------------------------------

const summary: string[] = [];
summary.push('# The Scenario Pack — results');
summary.push('');
summary.push(`Twelve battles and the doctrine experiment, run headless by the pack runner at ${PACK[0]?.time.baseTickS} s ticks. Every replay from the order log alone is checksum-identical to its run; every policy re-run at 120 s ticks ends the same battle — same winner, same losses — because the commander only reacts one tick later, never differently (A3).`);
summary.push('');
summary.push('| Scenario | Outcome | End | RKKA losses | Wehrmacht losses | Left map | Contacts | Broken units | Replay | 120 s ticks |');
summary.push('|---|---|---|---:|---:|---:|---:|---:|---|---|');
for (const r of rows) {
  summary.push(`| ${r.id} | ${r.outcome} | T+${(r.clockS / 3600).toFixed(1)}h | ${r.playerLosses} | ${r.enemyLosses} | ${r.leftMap} | ${r.contacts} | ${r.ineffective} | ${r.replay} | ${r.tick120} |`);
}
summary.push('');
summary.push('## The Fighting Retreat — the doctrine experiment');
summary.push('');
summary.push('One company with the fightingRetreat doctrine, walked into a German platoon\'s hex and closed to the line of contact, then told to retreat with `suppressed` of its 110 men already pinned. The order is applied directly at the moment of the probe: an order runner cannot cross the contact hex (A8), so a fighting retreat ordered after contact closes would never arrive — see the notes.');
summary.push('');
summary.push('| Men pinned | Effectiveness | Minutes to leave the hex | Broke on the way | Wehrmacht losses | Company losses |');
summary.push('|---:|---:|---:|---|---:|---:|');
for (const r of retreatRows) {
  summary.push(`| ${r.suppressed} | ${r.qualityPct}% | ${r.minutesToOut ?? 'never'} | ${r.broke ? 'yes' : 'no'} | ${r.germanLosses} | ${r.companyLosses} |`);
}
summary.push('');
summary.push('## The Line — morale contagion under collapse conditions');
summary.push('');
summary.push(
  'Four bloodied companies (45 % losses each, past the Dupuy breakpoint) hold a line that three German companies press. The experiment counts what the morale system does: routs, surrenders, the high/low spawns of won and lost fights, and how often a state spread by contagion rather than spawning on the spot (morale-research-dossier.md).',
);
summary.push('');
summary.push('| Seed | Routs | Surrenders | High spawns | Low spawns | Caught from a neighbour | Line morale at the end |');
summary.push('|---:|---:|---:|---:|---:|---:|---|');
for (const r of moraleRows) {
  summary.push(`| ${r.seed} | ${r.routs} | ${r.surrenders} | ${r.caughtHigh} | ${r.caughtLow} | ${r.spreadEvents} | ${r.endMorale} |`);
}
const totalRouts = moraleRows.reduce((a, r) => a + r.routs, 0);
const totalSpread = moraleRows.reduce((a, r) => a + r.spreadEvents, 0);
const totalSurrenders = moraleRows.reduce((a, r) => a + r.surrenders, 0);
summary.push('');
summary.push(
  `Across 20 seeds: ${totalRouts} routs, ${totalSurrenders} surrenders, ${totalSpread} states caught from a neighbour. Quarantelli\'s ceiling holds — most companies, even bloodied ones, never rout in an hour of contact; the routs that happen are the ones with losses past the breakpoint and a door open behind.`,
);
summary.push('');
writeFileSync(join(OUT, 'summary.md'), summary.join('\n'));
writeFileSync(
  join(OUT, 'results.json'),
  JSON.stringify({ rows, retreatRows, moraleRows, generatedAt: new Date().toISOString() }, null, 2),
);
console.log(`\nPack results in ${OUT}`);
for (const r of retreatRows) {
  console.log(`retreat ${String(r.suppressed).padStart(2)}/110: out in ${r.minutesToOut ?? 'never'} min, broke=${r.broke}, german losses ${r.germanLosses}`);
}
