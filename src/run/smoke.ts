/**
 * Quick smoke run of the Village scenario with the opening orders only: prints a compact timeline
 * of fresh events and hourly situation rows so engine changes can be eyeballed before the tests
 * run. Not a test — a look.
 */
import { buildWorld, step, situationRows, sideLosses, checksum, findClusters } from '../core/index.ts';
import { OPENING_ORDERS, villageScenario, ELEMENT_IDS } from '../scenarios/village.ts';

const w = buildWorld(villageScenario());
const ticks = w.scenario.time.durationS / w.scenario.time.baseTickS;
let lastKinds = '';
for (let t = 0; t < ticks && !w.over; t++) {
  const before = w.events.length;
  step(w, t === 0 ? OPENING_ORDERS : []);
  const fresh = w.events.slice(before);
  const text = fresh
    .filter((e) => e.kind !== 'Report')
    .map((e) => {
      const who = e.eid !== undefined ? w.elements[e.eid]?.name ?? `#${e.eid}` : '';
      const extra = e.kind === 'Loss' ? `soldier ${e.soldier}` : e.reason ?? (e.to !== undefined ? `-> hex ${e.to}` : '');
      return `${e.kind} ${who} ${e.hex !== undefined ? `hex ${e.hex}` : ''} ${extra}`;
    })
    .join(' | ');
  if (text && text !== lastKinds) console.log(`T+${fmt(w.clock)} ${text}`);
  lastKinds = text;
  if (t % 60 === 59 && !w.over) printHourly();
}
/** A clock as "h m". */
function fmt(c: number): string {
  const h = Math.floor(c / 3600);
  const m = Math.floor((c % 3600) / 60);
  return `${h}h${String(m).padStart(2, '0')}`;
}
/** The hourly situation line: clusters, hold time, one row per element. */
function printHourly(): void {
  console.log(`  -- ${fmt(w.clock)} clusters=${JSON.stringify(findClusters(w))} hold=${Math.floor(w.holdX / 60)}min`);
  for (const r of situationRows(w)) {
    const e = w.elements[r.eid];
    console.log(
      `     ${e.name.padEnd(24)} hex ${String(r.hex).padStart(2)} ${r.posture.padEnd(11)} present ${String(r.present).padStart(3)} loss ${String(r.losses).padStart(2)} r ${String(r.rifleRounds).padStart(5)} smg ${String(r.smgRounds).padStart(4)} sup ${String(r.suppressionPct).padStart(3)}% eff ${String(r.effectivenessPct).padStart(3)}% vol/h=${Math.round((e.lastVolumeX1E6 * 3600) / (w.scenario.time.baseTickS * 1e6))}`,
    );
  }
}
console.log('over', w.over, 'winner', w.winner, 'clock', fmt(w.clock), 'checksum', checksum(w));
console.log('RKKA losses', sideLosses(w, 0), 'German losses', sideLosses(w, 1));
console.log('events', w.events.length, Object.fromEntries(Object.entries(countKinds()).sort()));
/** Event counts by kind, for the closing summary. */
function countKinds(): Record<string, number> {
  const m: Record<string, number> = {};
  for (const e of w.events) m[e.kind] = (m[e.kind] ?? 0) + 1;
  return m;
}
void ELEMENT_IDS;
