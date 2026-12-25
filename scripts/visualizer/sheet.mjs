/**
 * Builds docs/tactical-map-symbols-sheet.html: every sign of the shared geometry module on
 * one zero-asset page (styles, data and script inlined), for checking the drawings by eye.
 * Usage: node scripts/visualizer/sheet.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const module = readFileSync(path.join(here, 'symbols.js'), 'utf8');
await import(path.join(here, 'symbols.js'));
const S = globalThis.STAVKA_SYMBOLS;

const TITLES = {
  rkka: ['RKKA unit signs', 'Red Army field set, 1940s'],
  field: ['RKKA fieldworks', 'Приложение 3 of Gerasimov 1943'],
  ger: ['Enemy signs as the Red Army drew them', 'Приложение 4 of Gerasimov 1943'],
  ter: ['Terrain signs', 'topographic plates and Gerasimov text'],
};
const NATO_SAMPLES = [
  ['friendly infantry company', { frame: 'friendly', icon: 'infantry', echelon: 'company' }],
  ['friendly infantry battalion HQ', { frame: 'friendly', icon: 'infantry', echelon: 'battalion', hq: true }],
  ['friendly armour regiment (planned, dashed)', { frame: 'friendly', icon: 'armour', echelon: 'regiment', planned: true }],
  ['friendly artillery division', { frame: 'friendly', icon: 'artillery', echelon: 'division' }],
  ['hostile infantry platoon', { frame: 'hostile', icon: 'infantry', echelon: 'platoon' }],
  ['hostile infantry brigade', { frame: 'hostile', icon: 'infantry', echelon: 'brigade' }],
  ['neutral medical company', { frame: 'neutral', icon: 'medical', echelon: 'company' }],
  ['unknown cavalry squadron (section)', { frame: 'unknown', icon: 'cavalry', echelon: 'section' }],
  ['friendly engineer battalion', { frame: 'friendly', icon: 'engineer', echelon: 'battalion' }],
  ['friendly signal company', { frame: 'friendly', icon: 'signal', echelon: 'company' }],
  ['friendly air-defence battery', { frame: 'friendly', icon: 'ada', echelon: 'company' }],
  ['friendly reconnaissance regiment', { frame: 'friendly', icon: 'recon', echelon: 'regiment' }],
];

const card = (name, body, note = '') => `<figure class="card">${body}<figcaption><b>${name}</b>${note ? `<span>${note}</span>` : ''}</figcaption></figure>`;

// One sign as a standalone SVG shown three times its size on the sheet (viewBox in mm).
const big = (set, key) => {
  const [w, h] = S.box(set, key), W = w + 2.4, H = h + 2.4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-W / 2} ${-H / 2} ${W} ${H}" width="${Math.round(W * 3 * S.PAPER.pxPerMm)}" height="${Math.round(H * 3 * S.PAPER.pxPerMm)}">${S.draw(set, key, {})}</svg>`;
};

let main = '';
for (const [set, [title, note]] of Object.entries(TITLES)) {
  main += `<h2>${title}</h2><p class="note">${note}. ${S.keys(set).length} signs, drawn at three times their size on a 1:20&thinsp;000 sheet.</p><div class="grid">`;
  for (const key of S.keys(set)) {
    main += card(key, big(set, key), `${S.box(set, key).join(' x ')} mm`);
  }
  main += '</div>';
}
main += '<h2>NATO unit symbols</h2><p class="note">APP-6 style: frame, icon, echelon mark, headquarters staff; planned status dashed.</p><div class="grid">';
for (const [name, c] of NATO_SAMPLES) {
  main += card(name, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -14 32 34">${S.nato(c, {})}</svg>`, '');
}
main += '</div>';

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>STAVKA — tactical map symbol sheet</title>
<style>
:root{color-scheme:light;--paper:#f1e8d2;--ink:#2b2320;--own:#b3261e;--enemy:#1f4e9c}
html{background:var(--paper);color:var(--ink)}
body{margin:0;font-family:"Liberation Serif","Noto Serif",Georgia,serif;line-height:1.35}
.main{max-width:1100px;margin:0 auto;padding:clamp(0.8rem,3vw,2rem)}
h1{font-size:clamp(1.5rem,5vw,2.4rem);margin:0 0 .2rem}
h2{font-size:clamp(1.15rem,3.4vw,1.6rem);margin:1.8rem 0 .3rem;border-bottom:1px solid var(--ink)}
.note{margin:0 0 .8rem;font-style:italic}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:.6rem}
.card{margin:0;padding:.5rem;border:1px solid #8d7f66;background:#f6efdd;color:var(--ink);text-align:center;min-width:0}
.card svg{max-width:100%;height:auto;display:block;margin:0 auto .3rem;overflow:visible}
.card.own{color:var(--own)}
.card figcaption{font-size:.78rem;line-height:1.2;overflow-wrap:anywhere}
.card figcaption span{display:block;opacity:.75}
header p{margin:.2rem 0}
</style><style>${S.STYLE}</style></head>
<body><div class="main">
<header><h1>STAVKA — tactical map symbol sheet</h1><p>Every sign of the shared geometry module, drawn by the same code the visualizer uses. Working sheet for the symbol bible; provenance per sign is in the research notes.</p></header>
${main}
</div><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${S.DEFS.replace(/^<defs>|<\/defs>$/g, '')}</defs></svg>
</body></html>`;
const out = path.resolve(here, '../../docs/tactical-map-symbols-sheet.html');
writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes;', S.keys('rkka').length + S.keys('field').length + S.keys('ger').length + S.keys('ter').length + NATO_SAMPLES.length, 'figures');
