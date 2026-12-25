/**
 * Headless demo runner (`node src/run/demo.ts`): fights "The Village" with the scripted commander and
 * proves the definition of done — same-seed runs identical in-process and in a separate process, replay
 * from the order log alone identical — then writes report, order log, events and checksums to out/.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SimEvent } from '../core/types.ts';
import { sideLosses, situationRows } from '../core/index.ts';
import { villageScenario } from '../scenarios/village.ts';
import { commanderIntent } from './script.ts';
import { replaySeries, runWithPolicy, sameSeries } from './harness.ts';
import { fmtClock, outcomeLabel, renderReport } from './report.ts';
import { calibrationDump } from './calibration.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', '..', 'out');

/** Fight the demo, prove determinism and replay, write the outputs; the console summary prints the verdicts. */
function main(): void {
  const scenario = villageScenario();

  // 1. two runs in this process
  const a = runWithPolicy(scenario, commanderIntent);
  const b = runWithPolicy(scenario, commanderIntent);
  const deterministicInProcess = sameSeries(a.series, b.series);

  // 2. a third run in a separate process
  const child = spawnSync(process.execPath, [join(HERE, 'demo.ts'), '--checksum-only'], { encoding: 'utf8', cwd: join(HERE, '..', '..') });
  if (child.status !== 0) throw new Error(`checksum-only child failed:\n${child.stderr}`);
  const childFinal = child.stdout.trim().split('\n').pop() as string;
  const deterministicCrossProcess = childFinal === a.series[a.series.length - 1].checksum;

  // 3. replay from the recorded order log only (no policy)
  const replayed = replaySeries(scenario, a.orders);
  const replayIdentical = sameSeries(a.series, replayed);

  // 4. outputs
  mkdirSync(OUT, { recursive: true });
  const notes = [
    `Determinism: two runs in one process ${deterministicInProcess ? 'identical' : 'DIFFERENT'}; a third run in a separate process ${deterministicCrossProcess ? 'identical' : 'DIFFERENT'}.`,
    `Replay from the order log alone (${a.orders.length} orders, no commander policy): ${replayIdentical ? 'identical checksum series' : 'DIFFERENT'}.`,
    'Same-hex contact (A2) means no fire is exchanged during the approach: attacker losses read low until adjacent-hex defensive fire is a slice.',
    'Aggregation is locked to 1: every soldier is an individual record (A11). Fatigue is not modelled in M0: no element or soldier carries a fatigue field.',
  ];
  const report = renderReport(a.w, a.orders, a.series, replayed.length ? replayed[replayed.length - 1].checksum : null, notes);
  writeFileSync(join(OUT, 'village-report.md'), report);
  writeFileSync(join(OUT, 'village-orders.json'), JSON.stringify({ scenarioId: scenario.id, seed: scenario.seed, tickS: scenario.time.baseTickS, orders: a.orders }, null, 2));
  const events: SimEvent[] = a.w.events;
  writeFileSync(join(OUT, 'village-events.json'), JSON.stringify({ scenarioId: scenario.id, seed: scenario.seed, events }));
  const checksumsPayload = JSON.stringify(
    {
      scenarioId: scenario.id,
      seed: scenario.seed,
      tickS: scenario.time.baseTickS,
      runA: a.series,
      runB_identical: deterministicInProcess,
      separateProcess_final: childFinal,
      separateProcess_identical: deterministicCrossProcess,
      replayFromOrderLog_identical: replayIdentical,
      replaySeries: replayed,
    },
    null,
    2,
  );
  writeFileSync(join(OUT, 'village-checksums.json'), checksumsPayload);
  const cal = calibrationDump();
  writeFileSync(join(OUT, 'calibration.json'), JSON.stringify(cal, null, 2));

  // 5. console summary
  console.log(`STAVKA M0 — ${scenario.title}: ${outcomeLabel(a.w)} at ${fmtClock(a.w.clock)} (${a.w.tick} ticks)`);
  console.log(`Losses (irrecoverable): RKKA ${sideLosses(a.w, 0)}, Wehrmacht ${sideLosses(a.w, 1)}`);
  for (const row of situationRows(a.w)) {
    const e = a.w.elements[row.eid];
    console.log(
      `  ${e.name.padEnd(26)} hex ${String(row.hex).padStart(2)}  ${row.posture.padEnd(11)} present ${String(row.present).padStart(3)}  lost ${String(row.losses).padStart(2)}  rifle-cal ${String(row.rifleRounds).padStart(5)}  SMG ${String(row.smgRounds).padStart(4)}  suppression ${String(row.suppressionPct).padStart(3)}%`,
    );
  }
  console.log(`Final checksum           ${a.series[a.series.length - 1].checksum}`);
  console.log(`Replay (order log only)  ${replayed.length ? replayed[replayed.length - 1].checksum : '-'}  ${replayIdentical ? 'identical' : 'DIFFERENT'}`);
  console.log(`Separate process         ${childFinal}  ${deterministicCrossProcess ? 'identical' : 'DIFFERENT'}`);
  console.log(`Deterministic in-process ${deterministicInProcess}`);
  console.log(`Outputs in ${OUT}`);
  if (!deterministicInProcess || !deterministicCrossProcess || !replayIdentical) process.exitCode = 1;
}

if (process.argv.includes('--checksum-only')) {
  const run = runWithPolicy(villageScenario(), commanderIntent);
  for (const c of run.series) console.log(c.checksum);
} else {
  main();
}
