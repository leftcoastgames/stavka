/**
 * Run harness: a scenario plus a commander policy, run to the end, with the order log and the checksum
 * series kept. It sits outside the deterministic core on purpose — the policy hands orders to the reducer
 * exactly as a player's input would, and its log replays the battle without the policy (spec §13).
 */
import type { LoggedOrder, OrderInput, Scenario, World } from '../core/types.ts';
import { buildWorld, checksum, step } from '../core/index.ts';

export interface Check {
  clock: number;
  checksum: string;
}

export interface Run {
  w: World;
  orders: LoggedOrder[];
  series: Check[];
}

/** Sees the world just before and just after every step (the timeline exporter uses it). */
export type RunObserver = (w: World, phase: 'before' | 'after') => void;

/** Run a scenario to its end, letting `policy` issue orders at every tick. */
export function runWithPolicy(s: Scenario, policy: (w: World) => OrderInput[], observe?: RunObserver): Run {
  const w = buildWorld(s);
  const orders: LoggedOrder[] = [];
  const series: Check[] = [];
  const ticks = s.time.durationS / s.time.baseTickS;
  for (let i = 0; i < ticks && !w.over; i++) {
    observe?.(w, 'before');
    const inputs = policy(w);
    const clockBefore = w.clock;
    const firstEvent = w.events.length;
    step(w, inputs);
    // OrderSubmitted events come out in submission order, so they pair with inputs by position.
    const submitted = w.events.slice(firstEvent).filter((ev) => ev.kind === 'OrderSubmitted');
    submitted.forEach((ev, k) => {
      const input = inputs[k];
      if (input && ev.orderId !== undefined) {
        orders.push({ ...input, route: [...input.route], atClock: clockBefore, orderId: ev.orderId });
      }
    });
    observe?.(w, 'after');
    if (w.tick % s.cadence.report === 0 || w.over) series.push({ clock: w.clock, checksum: checksum(w) });
  }
  return { w, orders, series };
}

/** Replay a run's order log from a fresh world and return the checksum series. */
export function replaySeries(s: Scenario, orders: LoggedOrder[]): Check[] {
  const w = buildWorld(s);
  const series: Check[] = [];
  // submission order inside one tick is part of the log: keep entries in log order
  let i = 0;
  const ticks = s.time.durationS / s.time.baseTickS;
  for (let n = 0; n < ticks && !w.over; n++) {
    const batch: OrderInput[] = [];
    while (i < orders.length && orders[i].atClock === w.clock) {
      const { eid, kind, route } = orders[i++];
      batch.push({ eid, kind, route });
    }
    step(w, batch);
    if (w.tick % s.cadence.report === 0 || w.over) series.push({ clock: w.clock, checksum: checksum(w) });
  }
  if (i < orders.length) throw new Error(`order log is not chronological, or outlives the run: ${orders.length - i} entries unused at clock ${w.clock}`);
  return series;
}

/** True when two checksum series match clock for clock and checksum for checksum. */
export function sameSeries(a: Check[], b: Check[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.clock === b[i].clock && x.checksum === b[i].checksum);
}
