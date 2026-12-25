/**
 * Tick-adaptability probe (A3): what changes when only the tick changes — suppression
 * trajectories, duel losses, assault timings, march timings, the scripted commander.
 * Run from the repo root: npm run probe:tick.
 */
import { buildWorld, sideLosses, step } from '../src/core/index.ts';
import { DESIGN, HEX_STEP_MM } from '../src/data/norms.ts';
import { force, tinyScenario, toe, COMPANY } from '../tests/helpers.ts';
import { villageScenarioWithTick } from '../src/scenarios/village.ts';
import { runWithPolicy } from '../src/run/harness.ts';
import { commanderIntent } from '../src/run/script.ts';

const H = 3600;
const TICKS = [30, 60, 120, 300, 600];
const sup = (e) => e.suppressionX1E6 / 1e6;
const noAim = { ...COMPANY, marksmanship: 1 };

/** Build a probe world, optionally skill-1 (no casualties), with per-element postures applied. */
function world(rows, forces, seed, durationS, tickS, postures, noCasualties = false) {
  const w = buildWorld(tinyScenario({ rows, seed, durationS, tickS, forces }));
  if (noCasualties) w.soldiers.marksmanship.fill(1); // skill 1/50 of the baseline: no hits in hours
  w.elements.forEach((e, i) => {
    if (postures) {
      e.posture = postures[i];
      if (postures[i] === 'move') e.route = [e.hex];
    }
  });
  return w;
}
const until = (w, clock) => {
  while (!w.over && w.clock < clock) step(w);
};

console.log('== A. suppression trajectory, equal duel in the open, no casualties (marksmanship 1 on every record), man-equivalents of 110');
console.log('   tick    S at 1h    2h    4h    6h   10h  (lost)');
let withSubsteps: number[] = [];
for (const tickS of TICKS) {
  const w = world(['...'], [force('a', 1, noAim), force('g', 1, noAim, 1)], 1, 10 * H, tickS, ['hold', 'hold'], true);
  const row = [];
  for (const t of [1, 2, 4, 6, 10]) {
    until(w, t * H);
    row.push(sup(w.elements[0]).toFixed(2).padStart(6));
  }
  if (tickS === 60) withSubsteps = row.map((s) => Number(s));
  console.log(`   ${String(tickS).padStart(4)}   ${row.join(' ')}   (${w.elements[0].casualtyCount + w.elements[1].casualtyCount})`);
}

console.log('== B. realised losses, 40 seeds, two-hour equal duel in the open, both holding');
for (const tickS of TICKS) {
  let losses = 0;
  let sq = 0;
  let yields = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const w = world(['...'], [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)], seed, 2 * H, tickS, ['hold', 'hold']);
    until(w, 2 * H);
    const n = sideLosses(w, 0) + sideLosses(w, 1);
    losses += n;
    sq += n * n;
    yields += w.events.filter((e) => e.kind === 'ElementIneffective').length;
  }
  const mean = losses / 40;
  const sd = Math.sqrt(sq / 40 - mean * mean);
  console.log(`   tick ${String(tickS).padStart(4)}: mean ${mean.toFixed(2)} per fight (sd ${sd.toFixed(2)}), yields ${yields}`);
}

console.log('== C. the village fight, 6 seeds: when does the defence break? (two companies against one, all holding)');
for (const tickS of TICKS) {
  const out = [];
  for (let seed = 1; seed <= 6; seed++) {
    const w = world(['..v..'], [force('a', 2, COMPANY), force('b', 2, COMPANY), force('g', 2, COMPANY, 1, { rallyHex: 3 })], seed, 9 * H, tickS, null);
    until(w, 9 * H);
    const o = w.events.find((e) => e.kind === 'ElementIneffective');
    out.push(o ? (o.clock / H).toFixed(2) : 'never');
  }
  console.log(`   tick ${String(tickS).padStart(4)}: yields at ${out.join(', ')} h`);
}

console.log('== D. movement: one company walking 3 hexes of open ground (exact ' + (3 * HEX_STEP_MM / (4e6 / 3600)).toFixed(1) + ' s)');
for (const tickS of TICKS) {
  const w = buildWorld(tinyScenario({ rows: ['.....', '.....'], forces: [force('a', 0, toe(10))], tickS }));
  const e = w.elements[0];
  e.posture = 'move';
  e.route = [1, 2, 3];
  let arrived = -1;
  while (!w.over && arrived < 0) {
    step(w);
    if (e.hex === 3 && e.route.length === 0) arrived = w.clock;
  }
  console.log(`   tick ${String(tickS).padStart(4)}: hex 3 entered at ${arrived} s  (${(arrived - 3 * HEX_STEP_MM / (4e6 / 3600)).toFixed(1)} s late)`);
}

console.log('== E. order latency: runner from the west edge to a unit on hex 2 of a 3x3 map (exact ' + (2 * HEX_STEP_MM / (4e6 / 3600)).toFixed(1) + ' s)');
for (const tickS of TICKS) {
  const w = buildWorld(tinyScenario({ rows: ['...', '...', '...'], forces: [force('a', 2, toe(10))], tickS }));
  step(w, [{ eid: 0, kind: 'hold', route: [2] }]);
  let d;
  while (!w.over && !d) {
    step(w);
    d = w.events.find((x) => x.kind === 'OrderDelivered');
  }
  console.log(`   tick ${String(tickS).padStart(4)}: delivered at ${d?.clock} s  (${(d.clock - 2 * HEX_STEP_MM / (4e6 / 3600)).toFixed(1)} s late)`);
}

console.log('== F. the demo battle at other ticks (same commander policy)');
for (const tickS of [15, ...TICKS]) {
  const s = villageScenarioWithTick(tickS);
  const r = runWithPolicy(s, commanderIntent);
  const w = r.w;
  const v = w.events.find((x) => x.kind === 'Victory');
  console.log(
    `   tick ${String(tickS).padStart(4)}: ${w.winner === 0 ? 'RKKA victory' : w.winner === 1 ? 'Wehrmacht wins' : 'undecided'} ${v ? 'at ' + (v.clock / H).toFixed(2) + ' h' : ''}; losses RKKA ${sideLosses(w, 0)} / Wehrmacht ${sideLosses(w, 1)}; ${r.orders.length} orders`,
  );
}

// Not a supported setting. It shows what the sub-steps are for: with the ceiling
// lifted to the tick, orders, movement, fire and recovery all advance once per
// tick, as they did before the sub-step loop existed.
console.log('== G. for comparison: every phase advanced once per tick (the sub-step ceiling lifted to the tick)');
{
  const ceiling = DESIGN as { combatSubstepMaxS: number };
  ceiling.combatSubstepMaxS = 600;
  const w = world(['...'], [force('a', 1, noAim), force('g', 1, noAim, 1)], 1, 10 * H, 600, ['hold', 'hold'], true);
  const row = [];
  for (const t of [1, 2, 4, 6, 10]) {
    until(w, t * H);
    row.push(sup(w.elements[0]).toFixed(2));
  }
  console.log(`   tick  600, once per tick: S ${row.join(' / ')} at 1 / 2 / 4 / 6 / 10 h`);
  const diff = row.map((s, i) => `${(((Number(s) / withSubsteps[i]) - 1) * 100).toFixed(1)} %`);
  console.log(`   against the sub-stepped run at tick 60, at each of those hours: ${diff.join(', ')}`);
  ceiling.combatSubstepMaxS = 60;
}
