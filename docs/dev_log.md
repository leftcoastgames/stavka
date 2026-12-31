# dev_log.md — stavka development log

Session rulings, changelogs, supersessions. Evidence, not law.

## Entry #1 — 2026-12-24 · repo establishment

- The M1 payload arrived as `stavka-m1.zip` out of the z.ai workspace
  (built there 2026-12-24; 92 files: the `m1/` slice, the research docs,
  the WIP symbol visualizer, and generated `out/` pack runs). Imported
  to `~/projects/stavka`, flattened to the fleet layout, and tagged
  `pre-standardization` — the import commit is the baseline the
  standards adoption is reviewable against.
- **Artifacts stripped**: the `stavka-m1/m1/` + `stavka-m1/docs/`
  wrapper dirs; the sandbox paths (`download/m0/`, `../m0/`,
  `research/text/vlm/…`) re-pointed or reworded; the stale
  `package-lock.json` (still named `stavka-m0`) dropped pending
  regeneration; the generated `out/` tree left untracked (regenerable
  via `npm run demo` / `npm run pack`); the zip archived to
  `~/projects/shared/backups/stavka-m1.zip`.
- **Restructured**: `test/` → `tests/`, `tools/` → `scripts/`,
  `visualizer/` → `scripts/visualizer/` (its sheet now writes
  `docs/tactical-map-symbols-sheet.html`); the m1 README, SCENARIOS.md
  and design plan moved into `docs/` as `m1-engine.md`, `scenarios.md`
  and `m1-design-plan.md`; the visualizer's session hand-off note
  archived verbatim at
  `docs/archive/2026-12-24-visualizer-handoff.md`.
- **Rulings**: repo name `stavka` (the folder is the repo name); package
  version `0.1.0` — the payload's `1.0.0` was the M1 slice's private
  number, not the repo's semver; M0 is not carried (the slice is
  self-contained); dependencies aligned to the fleet (typescript ^7,
  @types/node ^26) over the fleet floor (`.nvmrc` 24, engines `>=24`).
- The visualizer is WIP per its hand-off note: `symbols.js` (130 signs,
  11 RKKA unit + 30 fieldwork + 73 enemy + 16 terrain) and `sheet.mjs`
  work; the `symbols_smoke.mjs`, bible and app pages it names were never
  in the payload.

## Entry #2 — 2026-12-24 · the comment-law migration (#1)

- The whole tree wears the house skin (AGENTS.md §2): every tracked script
  carries the 3-line `/**` module header and every function, class and method
  a one-liner. `comment_lint.py`: **clean — 53 scripts**. The prose the
  compression removed kept its facts; the module essays folded into three
  dense lines, and the norms-table status legend and the map legends moved to
  `//` blocks beside the code they describe.
- `standards/tools/projectmap.ts` vendored to `scripts/projectmap.ts`
  (byte-identical, `cmp`-checked); `npm run map` generates
  `docs/PROJECT_MAP.md` — 28 modules. The `map` and `comments` gates flipped
  on; a11y (#2) and credits (#3) stay stubbed until their surfaces exist.
- Found and fixed during the pass: the probe scripts still imported the
  pre-rename `../test/helpers.ts` (tsc never covered `scripts/`, so the
  `tests/` rename had hidden it) — `npm run facts` and the probes work again.
- One auditor false-positive fixed in passing: demo.ts's multi-line
  `writeFileSync(…)` call read as an undocumented method; the payload now

## Entry #3 — 2026-12-30 · the z.ai patch import lands M1.1a (#4)

- The primary-positions slice of M1.1 came back out of the z.ai
  workspace as `.zai/stavka-4-primary-positions.patch` (11 files, its
  base byte-exact against main `8a310ce`). Applied to the
  `4-primary-positions` branch, gate-verified, and PR'd: the march
  machinery writes xmm/ymm every sub-step (the stored coordinates are
  the state), `stampPositions` is deleted, and `hexAtMm` (nearest
  centre, ties to the lowest index) is the address function of record.
  The hex keeps the m0 leg-completion timing, so mid-leg positions are
  a staircase today; the tests pin it.
- 240/240 tests (235 + 4 hexAtMm + 1 march pin). `npm run map`
  reproduced the patch's map copy byte-identically (blob `472c6a1`).
- Housekeeping: `.zai/` joins `.gitignore` (machine-local workspace;
  the PR #6 precedent).
- Still open on #4: the analytic footprint plus the compression,
  sight/LOS and movement-over-fields remainder of M1.1.

  builds into a const before the write.

## Entry #4 — 2026-12-31 · the z.ai patch import lands M1.1b (#4)

- The second #4 slice arrived as `stavka-4-footprints.patch` out of the
  z.ai workspace (received into Downloads, filed in `.zai/`). Built
  against the M1.1a tree, it applied cleanly to the fresh post-merge
  main (`git apply --3way`) on the new issue branch.
- The analytic footprint (M1.1b): `facing` joins the Element as
  persistent world state (it follows the leg while marching, holds
  otherwise, and the checksum mixes it), and `src/core/footprint.ts`
  stamps a hex-aligned rectangle (frontage across the facing, depth
  into it, area proportional to bodies) as per-cell coverage permille
  through an integer-exact Sutherland–Hodgman clip.
  `terrainUnderPermille` is the coverage-weighted mean nothing consumes
  yet (M1.1c moves the terrain scalars onto the stamp).
- `DESIGN.footprint` is TUNE: 2 m of front per body in line, a 300 m
  company cap, 40 m² per body, a 10 m depth floor — the BU-42
  deployed-interval research has not run.
- 250/250 tests (240 + 10 footprint). `npm run map` reproduced the
  patch's map copy byte-identically (blob `f91e0d5`).
- Watch: #25's checksum coverage test lists the dynamic keys by name —
  `facing` joins `ELEMENT_DYNAMIC_KEYS` when that rebase lands.

## Entry #5 — 2026-12-31 · the z.ai patch import lands M1.1c (#4)

- The third #4 slice arrived as `stavka-4-march-over-fields.patch`
  (received into Downloads, filed in `.zai/`), built against the
  M1.1b tree, and applied cleanly to fresh post-merge main.
- M1.1c: the march norm is BU-42 times the coverage-weighted terrain
  mean under the footprint — the stamp gets its first consumer
  (`terrainUnderPermille` replaces the hex legend). The position is
  continuous mid-leg (the banked ledger materializes every sub-step;
  the M1.1a staircase retires), and passability is cell-level: the
  leading edge probes at half-depth plus one sub-step, and impassable
  ground parks the march with the new `Blocked` event.
- Wadeability lands with it (#19): the water threshold rises to 900
  permille, the ford composition retunes to 833 water so its speed
  holds the m0 50 % anchor, and the marsh reads 52 %. Hill and trench
  march at the open rate until M1.2 (elevation) and M1.3 (dig) land.
- PR #23's wadeability unit test folded into `tests/field.test.ts`
  (its marsh-wetter assertion inverted: the M1.1c ford crosses the
  wetter ground, 833 against 800); that PR closes superseded.
- 253/253 tests (250 + 2 march + 1 folded). `npm run map` reproduced
  the patch's map copy byte-identically (blob `2aa6f07`) — three
  imports, three exact reproductions.
- Follow-up flagged: `src/run/report.ts`'s event-kind switch has no
  `Blocked` arm, so reports render Blocked events with empty details;
  a one-line case is owed. #25's key list is untouched by this slice
  (no new persistent fields).


