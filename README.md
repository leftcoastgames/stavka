# stavka

<!-- readme: stub(#2) — the hero capture waits for the first player surface; the engine is headless until the M1.x view lands -->

A Red Army company-level wargame: researched norms drive an integer-exact
continuous simulation on a sub-hex field lattice.

Start: [docs/m1-design-plan.md](docs/m1-design-plan.md) — the locked
decisions and the milestone ladder.

Status: experimental · M1 (the field lattice) landed, M1.1–M1.6 pending

<!-- the docs badge rides here once the ReadTheDocs project exists (#44): -->
<!-- [![Documentation Status](https://readthedocs.org/projects/stavka-lcg/badge/?version=latest)](https://stavka-lcg.readthedocs.io/en/latest/) -->

## Check

`npm run check` — typecheck, the 235-test battery, the docstring audit and
project map, and the stub announcements.

## Layout

`src/` (core · data · scenarios · run) · `tests/` (235 `node --test`
tests) · `scripts/` (probes, facts, the map-symbol visualizer) ·
`docs/` (the canon: spec, design plan, dossiers, engine doc) — see
docs/PROJECT_MAP.md.

## Credits

Self-made assets CC-BY-SA-4.0; third-party assets keep their own
license (documented in LICENSE.ASSETS).

## License

GPL-3.0-or-later — see LICENSE.
