/**
 * Driver helpers around the reducer. They hold no simulation state: `ordersAt`
 * is a schedule keyed by tick index that is only looked up, and a replay walks the
 * order log front to back.
 */
import type { LoggedOrder, OrderInput, World } from './types.ts';
import { step } from './step.ts';

/** Run `ticks` steps. `ordersAt` maps a tick index (absolute, `w.tick`) to the inputs submitted at its start. */
export function advance(w: World, ticks: number, ordersAt: Map<number, OrderInput[]> = new Map()): void {
  for (let i = 0; i < ticks && !w.over; i++) {
    const batch = ordersAt.get(w.tick);
    step(w, batch ? batch.map((o) => ({ eid: o.eid, kind: o.kind, route: o.route })) : []);
  }
}

/**
 * Re-apply a logged order list: every entry is submitted at the clock it carries.
 * The log must be chronological (it is written that way); entries that the run
 * never reaches are an error, not something to skip silently.
 */
export function replayLogged(w: World, maxTicks: number, log: LoggedOrder[]): void {
  let i = 0;
  for (let n = 0; n < maxTicks && !w.over; n++) {
    const batch: OrderInput[] = [];
    while (i < log.length && log[i].atClock === w.clock) {
      const { eid, kind, route } = log[i++];
      batch.push({ eid, kind, route });
    }
    step(w, batch);
  }
  if (i < log.length) throw new Error(`order log is not chronological, or outlives the run: ${log.length - i} entries unused at clock ${w.clock}`);
}
