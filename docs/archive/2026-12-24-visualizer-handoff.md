# STAVKA visualizer — work in progress (24 Dec 2026)

State of the "visualizer" request when the session ran out of time. Everything needed to
continue is in the project folder.

## Done

- `symbols.js` — the one geometry module the symbol bible and the visualizer share. All shapes
  are authored in millimetres on the sheet at 1:20 000 (1 mm = 20 m). Contents: 11 RKKA unit
  signs, 30 RKKA fieldwork signs (Прил. 3 of Gerasimov 1943), 73 enemy signs as the Red Army
  drew them (Прил. 4), 16 terrain signs, NATO frames, icons and echelon marks. It is a plain
  script (sets `globalThis.STAVKA_SYMBOLS`) and loads in Node by side-effect import.
- `sheet.mjs` — builds `download/tactical-map-symbols-sheet.html`, a zero-asset contact sheet
  of every sign (142 figures): `node download/m0/visualizer/sheet.mjs`.
- `../tools/timeline.ts` and `../out/village-timeline.json` — the demo battle as 388 samples
  (60 s ticks) plus 83 events, exported from the real engine run; final checksum
  `02425e069d5cde34`, replay from the order log identical.
- Research: `download/tactical-map-symbols-research-notes.md` (sources, URLs, quotes,
  provenance grades, final readings of every plate entry, measured NATO frames).

## Checks run

- `node scripts/symbols_smoke.mjs` — 490 drawings (every key and every NATO combination), no
  malformed output.
- The sheet rendered in headless Chromium at 1280 px and at 375 px: no page errors, 0 px of
  horizontal overflow.
- Vision review of the sheet (transcripts in `research/text/vlm/sheet_check_desktop1.txt` and
  `sheet_check_nato.txt`): the 11 RKKA unit signs and the 12 NATO samples read as clean; the
  fieldwork signs were only partly visible on that screen and still need a pass of their own.

## Not built yet

1. Symbol bible: `catalog.mjs` (name, construction rule, source, grade per sign) and
   `bible.mjs` (14–18 A4 pages, every sign at true scale) → `download/tactical-map-symbols-bible.html`
   and `.pdf`.
2. Visualizer: `app.js` + `build.mjs` → `download/stavka-visualizer.html` (single file, zero
   assets; Soviet paper map, RKKA signs with Russian labels, NATO toggle, replay of the demo).
3. npm scripts (`timeline`, `visualizer`, `bible`), headless checks of the visualizer, the
   root README, and the single zip of the project in `download/`.
