/**
 * Reports. Everything here is a fold over the event log (spec §13): nothing in
 * this file changes the world. Losses are reported the way a staff would write
 * them up — counts by unit — never as a score (spec §4).
 */
import type { LoggedOrder, SimEvent, World } from '../core/types.ts';
import { PLAYER, isExit } from '../core/types.ts';
import { alive, exitEdgeOf, present, suppressionPct } from '../core/world.ts';
import { DESIGN } from '../data/norms.ts';

/** A clock as "T+h m", the way a staff write-up reads it. */
export function fmtClock(clock: number): string {
  const h = Math.floor(clock / 3600);
  const m = Math.floor((clock % 3600) / 60);
  return `T+${h}h${String(m).padStart(2, '0')}`;
}

/** A hex as "index (c,r)" for reports. */
export function hexLabel(w: World, hex: number): string {
  const c = hex % w.cols;
  const r = (hex - c) / w.cols;
  return `${hex} (c${c},r${r})`;
}

/** A hex, or the map edge an off-map exit leads through. */
export function placeLabel(w: World, hex: number): string {
  return isExit(hex) ? `off the map (${exitEdgeOf(hex)} edge)` : hexLabel(w, hex);
}

/** The side's name as a report writes it. */
export function sideName(side: number): string {
  return side === PLAYER ? 'RKKA' : 'Wehrmacht';
}

/** Men that left the map with their unit, per side: gone, but not losses. */
export function leftBySide(w: World, side: number): number {
  let n = 0;
  for (const e of w.elements) if (e.side === side && e.left) n += alive(e);
  return n;
}

/** The clock at which an element left the map, or -1. */
export function leftClock(events: SimEvent[], eid: number): number {
  const e = events.find((x) => x.kind === 'LeftMap' && x.eid === eid);
  return e ? e.clock : -1;
}

/** Losses per element folded from the event log up to a clock. */
export function lossesByElement(events: SimEvent[], nElements: number, uptoClock = Number.MAX_SAFE_INTEGER): number[] {
  const by = new Array<number>(nElements).fill(0);
  for (const e of events) {
    if (e.kind === 'Loss' && e.clock <= uptoClock && e.eid !== undefined) by[e.eid]++;
  }
  return by;
}

/** The "morning report": counts of what happened in a window, folded from the event log. */
export function foldMorningReport(events: SimEvent[], fromClock: number, toClock: number): string {
  const inRange = events.filter((e) => e.clock > fromClock && e.clock <= toClock);
  const count = (kind: SimEvent['kind']): number => inRange.filter((e) => e.kind === kind).length;
  return [
    `losses ${count('Loss')}`,
    `contacts ${count('Contact')}`,
    `engagements ended ${count('EngagementEnd')}`,
    `orders delivered ${count('OrderDelivered')}`,
    `intercepted ${count('OrderIntercepted')}`,
    `blocked/refused ${count('OrderBlocked') + count('OrderRefused')}`,
    `enemy orders ${count('EnemyOrder')}`,
    `arrivals ${count('Arrival')}`,
    `left the map ${count('LeftMap')}`,
    `fighting withdrawals ${count('FightingWithdrawal')}`,
    `shortages ${count('Shortage')}`,
    `combat-ineffective ${count('ElementIneffective')}`,
    `withdrawals blocked ${count('YieldBlocked')}`,
    `routs ${count('Rout')}`,
    `surrenders ${count('Surrender')}`,
    `rallied ${count('ElementRallied')}`,
  ].join(', ');
}

/** The outcome line for the report header. */
export function outcomeLabel(w: World): string {
  if (w.winner === null) return 'undecided';
  return w.winner === PLAYER ? 'RKKA (player) victory' : 'Wehrmacht holds — player defeated';
}

/** A number with a percent sign. */
function pct(x: number): string {
  return `${x}%`;
}

/** Full staff-style write-up of one run. */
export function renderReport(w: World, orders: LoggedOrder[], checksumSeries: { clock: number; checksum: string }[], replayChecksum: string | null, notes: string[]): string {
  const ev = w.events;
  const losses = lossesByElement(ev, w.elements.length);
  const playerLosses = w.elements.filter((e) => e.side === PLAYER).reduce((a, e) => a + losses[e.id], 0);
  const enemyLosses = w.elements.filter((e) => e.side !== PLAYER).reduce((a, e) => a + losses[e.id], 0);
  const L: string[] = [];
  L.push(`# STAVKA — M0 skeleton: ${w.scenario.title}`);
  L.push('');
  L.push('Headless run of the deterministic core. No fog of war (A9), carried loads only (A7), contact when units share a hex (A2).');
  L.push('');
  L.push('| | |');
  L.push('|---|---|');
  L.push(`| Scenario | ${w.scenario.id}, seed ${w.seed} |`);
  L.push(`| Map | ${w.cols} × ${w.rows} hexes, edge ${w.scenario.hexEdgeMm / 1000} m, tick ${w.scenario.time.baseTickS} s |`);
  L.push(`| Simulated time | ${fmtClock(w.clock)} of ${fmtClock(w.scenario.time.durationS)} (${w.tick} ticks) |`);
  L.push(`| Outcome | ${outcomeLabel(w)}${w.winner !== null ? ` at ${fmtClock(clockOf(ev, w.winner === PLAYER ? 'Victory' : 'TimeExpired'))}` : ''} |`);
  L.push(`| Irrecoverable losses | RKKA ${playerLosses} · Wehrmacht ${enemyLosses} |`);
  if (w.elements.some((e) => e.left)) L.push(`| Left the map (not losses) | RKKA ${leftBySide(w, PLAYER)} · Wehrmacht ${leftBySide(w, 1)} |`);
  L.push(`| Final checksum | ${checksumSeries.length ? checksumSeries[checksumSeries.length - 1].checksum : '-'} |`);
  if (replayChecksum !== null) L.push(`| Replay from order log | ${replayChecksum} (${replayChecksum === (checksumSeries.length ? checksumSeries[checksumSeries.length - 1].checksum : '') ? 'identical' : 'DIFFERENT'}) |`);
  L.push('');

  L.push('## Situation at the end');
  L.push('');
  L.push('| Unit | Side | Hex | Posture | Morale | Roster | Present | Lost | Rifle-cal rounds | SMG rounds | Suppression | Effectiveness | Note |');
  L.push('|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|');
  for (const e of w.elements) {
    const eff = 100 - suppressionPct(e);
    let note = '';
    if (e.captured) note = `captured at ${fmtClock(Math.max(0, leftClock(ev, e.id)))} with ${alive(e)} men (counted as destroyed: POWs are not modelled in M0)`;
    else if (e.left) note = `left the map at ${fmtClock(Math.max(0, leftClock(ev, e.id)))} with ${alive(e)} men`;
    else if (!e.arrived) note = `arrives at ${fmtClock(e.arriveAtS)}`;
    L.push(
      `| ${e.name} | ${sideName(e.side)} | ${hexLabel(w, e.hex)} | ${e.posture} | ${e.morale} | ${e.roster} | ${present(e)} | ${losses[e.id]} | ${Math.floor(e.rifleRoundsX1E6 / 1e6)} | ${Math.floor(e.smgRoundsX1E6 / 1e6)} | ${pct(suppressionPct(e))} | ${pct(eff)} | ${note} |`,
    );
  }
  L.push('');
  L.push(`Irrecoverable losses: RKKA ${playerLosses}, Wehrmacht ${enemyLosses}. Every loss is an individual record taken from the roster; nothing is aggregated or estimated.`);
  if (w.elements.some((e) => e.left)) {
    L.push('');
    L.push(`Off the map: RKKA ${leftBySide(w, PLAYER)}, Wehrmacht ${leftBySide(w, 1)}. A unit that left the field is out of the battle with the men it still had; they are not losses.`);
  }
  L.push('');

  L.push('## Timeline');
  L.push('');
  L.push('| Clock | Event | Details |');
  L.push('|---|---|---|');
  const delivered = new Map<number, number>();
  for (const e of ev) if (e.kind === 'OrderDelivered' && e.orderId !== undefined) delivered.set(e.orderId, e.clock);
  for (const e of ev) {
    if (e.kind === 'Report' || e.kind === 'ScenarioStart') continue;
    const who = e.eid !== undefined ? w.elements[e.eid]?.name ?? `#${e.eid}` : '';
    let details = '';
    switch (e.kind) {
      case 'OrderSubmitted':
        details = `order #${e.orderId} submitted`;
        break;
      case 'OrderDelivered':
        details = `order #${e.orderId} delivered`;
        break;
      case 'OrderIntercepted':
        details = `order #${e.orderId} intercepted at ${hexLabel(w, e.hex ?? 0)} by ${(e.eids ?? []).map((i) => w.elements[i]?.name).join(', ')}`;
        break;
      case 'OrderRefused':
        details = e.step !== undefined ? `Wehrmacht plan: ${e.reason ?? ''}` : `order #${e.orderId}: ${e.reason ?? ''}`;
        break;
      case 'OrderBlocked':
        details = e.step !== undefined ? `Wehrmacht plan step ${planStepName(w, e.step)}: ${e.reason ?? ''}` : `order #${e.orderId}: ${e.reason ?? ''}`;
        break;
      case 'EnemyOrder': {
        const stepKind = w.scenario.enemyPlan?.[e.step ?? -1]?.kind;
        details = `plan step ${planStepName(w, e.step ?? -1)}: ${
          e.to === undefined
            ? 'holds where it stands'
            : stepKind === 'retreat'
              ? `fighting withdrawal toward ${placeLabel(w, e.to)}`
              : `marches to ${placeLabel(w, e.to)}`
        }`;
        break;
      }
      case 'Arrival':
        details = `arrives on the map at ${hexLabel(w, e.hex ?? 0)}`;
        break;
      case 'LeftMap':
        details = `leaves the field by the ${exitEdgeOf(e.to ?? 0)} edge with ${e.men} men`;
        break;
      case 'Contact':
        details = `${hexLabel(w, e.hex ?? 0)}: ${(e.eids ?? []).map((i) => w.elements[i]?.name).join(', ')}`;
        break;
      case 'EngagementEnd':
        details = `${hexLabel(w, e.hex ?? 0)}: one side has left or is combat-ineffective`;
        break;
      case 'Loss':
        details = `soldier record ${e.soldier} at ${hexLabel(w, e.hex ?? 0)}`;
        break;
      case 'Shortage':
      case 'YieldBlocked':
        details = e.reason ?? '';
        break;
      case 'ElementIneffective':
        details =
          e.to === undefined
            ? `combat-ineffective at ${hexLabel(w, e.hex ?? 0)}, no way out`
            : `combat-ineffective, yields ${hexLabel(w, e.hex ?? 0)}, withdraws to ${placeLabel(w, e.to)}`;
        break;
      case 'Withdrawal':
        details = `withdraws from ${hexLabel(w, e.hex ?? 0)} to ${placeLabel(w, e.to ?? 0)}`;
        break;
      case 'FightingWithdrawal':
        details = `ordered fighting withdrawal from ${hexLabel(w, e.hex ?? 0)} toward ${placeLabel(w, e.to ?? 0)}: marching with ${DESIGN.retreatMarchPct}% of its heads, the rest firing`;
        break;
      case 'MeleeFallback':
        details = 'rifle-calibre ammunition below 25% of need: meleeAssault process';
        break;
      case 'ElementRallied':
        details = `effective again at ${hexLabel(w, e.hex ?? 0)}`;
        break;
      case 'MoraleState': {
        const stateName: Record<string, string> = {
          high: 'high morale',
          low: 'low morale',
          routing: 'routing',
          nominal: 'back in control',
        };
        const why: Record<string, string> = {
          'won-engagement': 'won the fight',
          'lost-engagement': 'lost the fight',
          'contact-and-losses': 'contact and losses',
          contagion: 'caught it from a neighbour',
          test: 'scenario data',
        };
        details = `${stateName[e.state ?? 'nominal']} at ${hexLabel(w, e.hex ?? 0)}${e.reason ? ` (${why[e.reason] ?? e.reason})` : ''}`;
        break;
      }
      case 'Rout':
        details = `out of control, runs from ${hexLabel(w, e.hex ?? 0)}${e.to !== undefined && e.to !== e.hex ? ` toward ${placeLabel(w, e.to)}` : ' — no way out'}`;
        break;
      case 'Surrender':
        details = `overrun at ${hexLabel(w, e.hex ?? 0)} with no way out: ${e.men ?? 0} men captured (POWs are not modelled in M0: counted as destroyed)`;
        break;
      case 'ObjectiveTurnHeld':
        details = `all objective hexes held for ${e.turn} turn(s)`;
        break;
      case 'Victory':
        details = `${sideName(e.side ?? 0)}: ${e.reason ?? ''}`;
        break;
      case 'TimeExpired':
        details = 'scenario time exhausted';
        break;
    }
    if (!details) continue;
    L.push(`| ${fmtClock(e.clock)} | ${e.kind} | ${who ? `${who} — ` : ''}${details} |`);
  }
  L.push('');

  L.push('## Orders (the replay log)');
  L.push('');
  L.push('| # | Clock | Unit | Kind | Route (hex) | Result |');
  L.push('|---:|---|---|---|---|---|');
  const results = new Map<number, string>();
  for (const e of ev) {
    if (e.orderId === undefined) continue;
    if (e.kind === 'OrderDelivered') results.set(e.orderId, `delivered ${fmtClock(e.clock)}`);
    else if (e.kind === 'OrderIntercepted') results.set(e.orderId, `INTERCEPTED ${fmtClock(e.clock)}`);
    else if (e.kind === 'OrderRefused') results.set(e.orderId, `refused (${e.reason})`);
    else if (e.kind === 'OrderBlocked') results.set(e.orderId, `partly blocked (${e.reason})`);
  }
  for (const o of orders) {
    const route = o.route.map((h) => (isExit(h) ? `off map (${exitEdgeOf(h)})` : String(h))).join(' → ');
    L.push(`| ${o.orderId} | ${fmtClock(o.atClock)} | ${w.elements[o.eid]?.name ?? `#${o.eid}`} | ${o.kind} | ${route} | ${results.get(o.orderId) ?? 'in transit / not yet delivered'} |`);
  }
  L.push('');

  L.push('## Morning reports (folds of the event log, one per simulated hour)');
  L.push('');
  const turnS = w.scenario.time.turnS;
  for (let c = turnS; c <= w.clock; c += turnS) {
    L.push(`- ${fmtClock(c)}: ${foldMorningReport(ev, c - turnS, c)}`);
  }
  L.push('');

  L.push('## Checksum series');
  L.push('');
  L.push('World checksum at every report cadence. The same seed and the same orders must reproduce this series exactly.');
  L.push('');
  L.push('```');
  for (const s of checksumSeries) L.push(`${String(s.clock).padStart(6)}  ${s.checksum}`);
  L.push('```');
  L.push('');
  if (notes.length) {
    L.push('## Notes');
    L.push('');
    for (const n of notes) L.push(`- ${n}`);
    L.push('');
  }
  return L.join('\n');
}

/** The clock of the first event of a kind, or 0. */
function clockOf(events: SimEvent[], kind: SimEvent['kind']): number {
  const e = events.find((x) => x.kind === kind);
  return e ? e.clock : 0;
}

/** A Wehrmacht plan step by index, as "#k id". */
function planStepName(w: World, step: number): string {
  const st = w.scenario.enemyPlan?.[step];
  return st ? `#${step} ${st.id}` : `#${step}`;
}
