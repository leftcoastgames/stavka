/**
 * Calibration probe: the numbers the engine doc quotes, measured on the current
 * engine (set-piece duels, suppression trajectories, the march).
 * Run from the repo root: npm run probe:calibration.
 */
import { buildWorld, present, sideLosses, step } from '../src/core/index.ts';
import { force, tinyScenario, toe, COMPANY, run } from '../tests/helpers.ts';

const H = 3600;
const sup = (e) => (e.suppressionX1E6 / 1e6).toFixed(1);
const fmt = (c) => `${(c / H).toFixed(2)}h`;

/** Build a probe world with per-element postures applied. */
function world(rows, forces, seed, durationS, tickS = 60, postures) {
  const w = buildWorld(tinyScenario({ rows, seed, durationS, tickS, forces }));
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

console.log('== 1. equal duel in the open, both moving (resistance 1.0), seed 1');
{
  const w = world(['...'], [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)], 1, 10 * H, 60, ['move', 'move']);
  for (const t of [0.5, 1, 2, 3, 4, 5, 6, 8, 10]) {
    until(w, t * H);
    console.log(`  t=${fmt(w.clock)} S=${sup(w.elements[0])}/${sup(w.elements[1])} men=${present(w.elements[0])}/${present(w.elements[1])} lost=${w.elements[0].casualtyCount}/${w.elements[1].casualtyCount} smgRounds=${w.elements[0].smgRoundsX1E6 / 1e6}`);
  }
}
console.log('== 1b. ten-hour losses per side, seeds 1-6 (percent of 110), both moving in the open');
for (const seed of [1, 2, 3, 4, 5, 6]) {
  const w = world(['...'], [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)], seed, 10 * H, 60, ['move', 'move']);
  until(w, 10 * H);
  console.log(`  seed ${seed}: ${(100 * w.elements[0].casualtyCount / 110).toFixed(1)}% / ${(100 * w.elements[1].casualtyCount / 110).toFixed(1)}%`);
}

console.log('== 2. settled suppression at 60 min / 4 h (man-equivalents of 110)');
for (const [label, rows, postures] of [
  ['open, moving', ['...'], ['move', 'move']],
  ['open, holding', ['...'], ['hold', 'hold']],
  ['forest, holding', ['.f.'], ['hold', 'hold']],
  ['village, holding', ['.v.'], ['hold', 'hold']],
]) {
  const w = world(rows, [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)], 1, 4 * H, 60, postures);
  until(w, H);
  const s1 = sup(w.elements[0]);
  const l1 = `${w.elements[0].casualtyCount}/${w.elements[1].casualtyCount}`;
  until(w, 4 * H);
  console.log(`  ${label.padEnd(16)} 1h: S=${s1} lost=${l1}   4h: S=${sup(w.elements[0])}/${sup(w.elements[1])} lost=${w.elements[0].casualtyCount}/${w.elements[1].casualtyCount}`);
}

console.log('== 3. two companies against one in a village (all holding): when does the defence break?');
for (const seed of [1, 2, 3, 4, 5, 6]) {
  const w = world(['..v..'], [force('a', 2, COMPANY), force('b', 2, COMPANY), force('g', 2, COMPANY, 1, { rallyHex: 3 })], seed, 12 * H, 60);
  until(w, 12 * H);
  const out = w.events.find((e) => e.kind === 'ElementIneffective');
  const rallied = w.events.find((e) => e.kind === 'ElementRallied');
  const d = w.elements[2];
  console.log(
    `  seed ${seed}: yields ${out ? fmt(out.clock) : 'never'}; defender lost ${d.casualtyCount} (${(100 * d.casualtyCount / d.roster).toFixed(1)}%), attackers ${w.elements[0].casualtyCount}+${w.elements[1].casualtyCount}; ` +
      `rallied ${rallied ? `${((rallied.clock - (out?.clock ?? 0)) / 60).toFixed(0)} min after yielding` : 'not within 12 h'}; defender hex ${d.hex}`,
  );
}

console.log('== 3b. one company against one in a village: losses in 4 h and 10 h');
for (const seed of [1, 2, 3, 4]) {
  const w = world(['.v.'], [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)], seed, 10 * H, 60);
  until(w, 4 * H);
  const l4 = `${w.elements[0].casualtyCount}/${w.elements[1].casualtyCount}`;
  const s4 = sup(w.elements[0]);
  until(w, 10 * H);
  console.log(`  seed ${seed}: 4h lost ${l4} S=${s4};  10h lost ${w.elements[0].casualtyCount}/${w.elements[1].casualtyCount} (${(100 * w.elements[1].casualtyCount / 110).toFixed(1)}%) yields=${w.events.filter((e) => e.kind === 'ElementIneffective').length}`);
}

console.log('== 3c. three companies against one in the open (the demo crossroads fight)');
for (const seed of [1, 2, 3]) {
  const w = world(['.....'], [force('a', 2, COMPANY), force('b', 2, COMPANY), force('c', 2, COMPANY), force('g', 2, COMPANY, 1, { rallyHex: 3 })], seed, 8 * H, 60);
  until(w, 8 * H);
  const out = w.events.find((e) => e.kind === 'ElementIneffective');
  console.log(`  seed ${seed}: yields ${out ? fmt(out.clock) : 'never'}; defender lost ${w.elements[3].casualtyCount}; attackers ${[0, 1, 2].map((i) => w.elements[i].casualtyCount).join('+')} = ${sideLosses(w, 0)}`);
}

console.log('== 4. expected against realised, 100 seeds, one hour, both holding in the open');
{
  const w0 = buildWorld(tinyScenario({ forces: [force('a', 0, { ...COMPANY, marksmanship: 1 })] }));
  console.log(`  (no-casualty control: A4 rate at marksmanship 1 = ${w0.elements[0].lastInflictPerLaborHourX1E6})`);
  let realised = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const w = world(['...'], [force('a', 1, COMPANY), force('g', 1, COMPANY, 1)], seed, H, 60);
    run(w, 60);
    realised += sideLosses(w, 0) + sideLosses(w, 1);
  }
  console.log(`  realised ${realised} over 200 company-hours = ${(realised / 200).toFixed(3)} men per company-hour (${(100 * realised / 200 / 110).toFixed(3)} %/h); 2.16 %/h / 1.2 = ${(2.16 / 1.2).toFixed(2)} %/h at full labour quality`);
}
