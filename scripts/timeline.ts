/**
 * Timeline exporter: everything the visualizer needs to replay "The Village".
 *
 *   node tools/timeline.ts [out.json]
 *
 * Runs the scenario through the same harness as demo.ts (same scripted
 * commander, same order logging) and records, at every tick boundary, where each
 * element and each order runner is and in what state. The engine stores a hex
 * plus the millimetres banked toward the next one, so the exporter can place a
 * unit between the two hex centres exactly where the reducer has it; the
 * browser only interpolates between consecutive samples.
 *
 * The file carries the final checksum and the result of a replay from the order
 * log alone, so a visualizer can show that what is on screen is the run the
 * engine produced.
 *
 * Element rows end in flag bits: 1 combat-ineffective, 2 melee, 4 route not
 * finished, 8 order in transit, 16 left the field, 32 not yet on the map, 64
 * placed between hex centres (closing on a neighbour, or on the way to a map
 * edge). A unit that has left the field keeps the hex it left from as its
 * address, and shows no men.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Runner, SimEvent, World } from '../src/core/types.ts';
import { EXIT_EAST, TERRAIN_KINDS, isExit } from '../src/core/types.ts';
import { idiv as div } from '../src/core/int.ts';
import { neighbors } from '../src/core/hex.ts';
import { contactLineMm } from '../src/core/factory.ts';
import { grid, present, suppressionPct } from '../src/core/world.ts';
import { HEX_STEP_MM } from '../src/data/norms.ts';
import { VILLAGE, villageScenario } from '../src/scenarios/village.ts';
import { commanderIntent } from '../src/run/script.ts';
import { replaySeries, runWithPolicy, sameSeries } from '../src/run/harness.ts';
import { outcomeLabel } from '../src/run/report.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'out');

const POSTURE_CODE: Record<World['elements'][number]['posture'], number> = { hold: 0, move: 1, yield: 2, ineffective: 3, retreat: 4 };
const MORALE_CODE: Record<World['elements'][number]['morale'], number> = { nominal: 0, high: 1, low: 2, routing: 3 };

/** Flag bits in the last column of an element sample. */
const FLAG_INEFFECTIVE = 1;
const FLAG_MELEE = 2;
const FLAG_MOVING = 4;
const FLAG_ORDER_IN_TRANSIT = 8;
const FLAG_LEFT = 16;
const FLAG_NOT_ARRIVED = 32;
/** the row is placed off its hex centre: closing on an enemy next door, or on the way to a map edge */
const FLAG_BETWEEN = 64;

/** The part of an element or runner that says where it is on its leg. */
interface Mover {
  hex: number;
  route: number[];
  bankedMm: number;
  legStartClock: number;
  legSpeedMmPerH: number;
}

interface Leg {
  hex: number;
  next: number | undefined;
  /** share of the way from `hex` to `next` (0 when not on a leg) */
  frac: number;
}

/** The length of the leg toward `next`: a hex step, or half of one to a map edge. */
function legLengthMm(next: number | undefined): number {
  return next !== undefined && isExit(next) ? contactLineMm() : HEX_STEP_MM;
}

/** Distance the mover has covered on its leg at `clock`, in mm. */
function legProgressMm(m: Mover, clock: number): number {
  return m.bankedMm + div(m.legSpeedMmPerH * (clock - m.legStartClock), 3600);
}

function legFraction(m: Mover, clock: number): number {
  if (m.route.length === 0 || m.legSpeedMmPerH === 0) return 0;
  return Math.min(legProgressMm(m, clock) / legLengthMm(m.route[0]), 1);
}

function legOf(m: Mover, clock: number): Leg {
  return { hex: m.hex, next: m.route[0], frac: legFraction(m, clock) };
}

/**
 * Where an element is. With a route that is a leg from hex to hex. Without one, an
 * assault that is not holding (posture 'move') is closing inside its own hex on the
 * enemy next door: it is drawn on the way to that hex's centre, up to the line of
 * contact. The engine does not record which hex is being closed on, so the first
 * enemy-occupied neighbour is taken.
 */
function elementLeg(w: World, el: World['elements'][number], clock: number): Leg {
  const leg = legOf(el, clock);
  if (leg.next !== undefined || el.posture !== 'move' || el.legSpeedMmPerH === 0) return leg;
  const enemy = neighbors(grid(w), el.hex).find((h) =>
    w.elements.some((o) => o.side !== el.side && o.hex === h && present(o) > 0),
  );
  if (enemy === undefined) return leg;
  const progress = Math.min(legProgressMm(el, clock), contactLineMm());
  return { hex: el.hex, next: enemy, frac: progress / HEX_STEP_MM };
}

function positionMm(w: World, leg: Leg): [number, number] {
  const x0 = w.centerXmm[leg.hex] as number;
  const y0 = w.centerYmm[leg.hex] as number;
  if (leg.next === undefined || leg.frac === 0) return [x0, y0];
  if (isExit(leg.next)) {
    // half a hex from the centre of an edge hex to the map edge, straight west or east
    return [x0 + Math.round(leg.frac * (leg.next === EXIT_EAST ? contactLineMm() : -contactLineMm())), y0];
  }
  return [
    x0 + Math.round(leg.frac * ((w.centerXmm[leg.next] as number) - x0)),
    y0 + Math.round(leg.frac * ((w.centerYmm[leg.next] as number) - y0)),
  ];
}

/**
 * When a hex was entered during a step: which one, and at what share of the
 * step (permille). The speed is constant inside a step, so the share is the
 * distance before the centre over the distance covered by the whole step.
 */
function viaOf(before: Leg, after: Leg): [number, number] {
  if (after.hex === before.hex || before.next !== after.hex) return [-1, 0];
  const travelled = 1 - before.frac + after.frac;
  return [after.hex, travelled <= 0 ? 0 : Math.round((1000 * (1 - before.frac)) / travelled)];
}

/**
 * One tick boundary. Element rows are
 *   [hex, posture, morale, present, losses, suppression %, x mm, y mm, hex entered, share of the step, flags]
 * runner rows are [element id, order id, x mm, y mm].
 */
function sample(w: World, clock: number, before: Leg[] | null): Record<string, unknown> {
  const e = w.elements.map((el, i) => {
    const after = elementLeg(w, el, clock);
    const [x, y] = positionMm(w, after);
    const [via, vt] = before ? viaOf(before[i] as Leg, after) : [-1, 0];
    let flags = 0;
    if (el.ineffective) flags |= FLAG_INEFFECTIVE;
    if (el.melee) flags |= FLAG_MELEE;
    if (el.route.length > 0) flags |= FLAG_MOVING;
    if (w.runners.some((r) => r.order.eid === el.id)) flags |= FLAG_ORDER_IN_TRANSIT;
    if (el.left) flags |= FLAG_LEFT;
    else if (!el.arrived) flags |= FLAG_NOT_ARRIVED;
    if (after.frac > 0) flags |= FLAG_BETWEEN;
    return [el.hex, POSTURE_CODE[el.posture], MORALE_CODE[el.morale], present(el), el.casualtyCount, suppressionPct(el), x, y, via, vt, flags];
  });
  const runners = w.runners.map((rn: Runner) => {
    const [x, y] = positionMm(w, legOf(rn, clock));
    return [rn.order.eid, rn.order.id, x, y];
  });
  return {
    t: clock,
    e: e,
    r: runners,
    c: [...w.contactHexes],
    h: w.holdX,
    o: w.over ? (w.winner === null ? 0 : w.winner + 1) : 0,
  };
}

/** Events without the report tables (strength and losses are in the samples). */
function eventRow(ev: SimEvent): Record<string, unknown> {
  const { rows: _rows, ...rest } = ev;
  return rest;
}

function main(): void {
  const scenario = villageScenario();
  const samples: Record<string, unknown>[] = [];
  let before: Leg[] | null = null;
  const run = runWithPolicy(scenario, commanderIntent, (w, phase) => {
    if (phase === 'before') {
      if (w.tick === 0) samples.push(sample(w, 0, null));
      before = w.elements.map((el) => elementLeg(w, el, w.clock));
    } else {
      samples.push(sample(w, w.clock, before));
    }
  });
  const w = run.w;
  const replayed = replaySeries(scenario, run.orders);
  const replayIdentical = sameSeries(run.series, replayed);
  const series = run.series;
  const finalChecksum = series[series.length - 1]?.checksum ?? '';

  const out = {
    meta: {
      scenarioId: scenario.id,
      title: scenario.title,
      seed: scenario.seed,
      tickS: scenario.time.baseTickS,
      durationS: scenario.time.durationS,
      turnS: scenario.time.turnS,
      holdTurns: scenario.victory.holdTurns,
      ticks: w.tick,
      clock: w.clock,
      outcome: outcomeLabel(w),
      winner: w.winner,
      finalChecksum,
      replayIdentical,
      checksumSeries: series.map((c) => [c.clock, c.checksum]),
      hexEdgeMm: scenario.hexEdgeMm,
      hexStepMm: HEX_STEP_MM,
      cols: w.cols,
      rows: w.rows,
      terrain: Array.from(w.terrain, (code) => TERRAIN_KINDS[code]),
      passable: Array.from(w.passable),
      centerX: Array.from(w.centerXmm),
      centerY: Array.from(w.centerYmm),
      objectives: [...scenario.victory.objectiveHexes],
      bridge: VILLAGE.bridge,
    },
    elements: w.elements.map((el) => ({
      id: el.id,
      side: el.side,
      name: el.name,
      roster: el.roster,
      lmg: el.counts.lmg,
      hmg: el.counts.hmg,
      directive: el.directive,
    })),
    samples,
    events: w.events.map(eventRow),
  };
  const path = process.argv[2] ?? join(OUT, 'village-timeline.json');
  mkdirSync(dirname(path), { recursive: true });
  const text = JSON.stringify(out);
  writeFileSync(path, text);
  console.log(`STAVKA timeline — ${scenario.title}: ${out.meta.outcome} at tick ${w.tick} of ${scenario.time.durationS / scenario.time.baseTickS}`);
  console.log(`Samples ${samples.length}, events ${out.events.length}, bytes ${text.length}`);
  console.log(`Final checksum ${finalChecksum}; replay from the order log ${replayIdentical ? 'identical' : 'DIFFERENT'}`);
  console.log(`Written to ${path}`);
  if (!replayIdentical) process.exitCode = 1;
}

main();
