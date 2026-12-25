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
  builds into a const before the write.
