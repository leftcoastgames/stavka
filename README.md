# stavka

<!-- readme: stub(#2): the hero capture waits for the first player surface; the engine is headless until the M1.x view lands -->

A Red Army company-level wargame: researched norms drive an integer-exact
continuous simulation on a sub-hex field lattice.

Start: [docs/m1-design-plan.md](docs/m1-design-plan.md); the locked
decisions and the milestone ladder.

Status: experimental · M1 (the field lattice) landed, M1.1–M1.6 pending

[![Documentation Status](https://readthedocs.org/projects/stavka/badge/?version=latest)](https://stavka.readthedocs.io/en/latest/)

## CI/CD

<!-- Put the exact commands to CI/CD the repo here. -->

    npm run check

## Usage

`src/` (core · data · scenarios · run) · `tests/` (235 `node --test`
tests) · `scripts/` (probes, facts, the map-symbol visualizer) ·
`docs/` (the canon: spec, design plan, dossiers, engine doc); see
docs/PROJECT_MAP.md.

## Credits

Third-party assets keep their own license (documented in LICENSE.ASSETS).

AI tooling: [GLM](https://z.ai) by z-ai: code and tooling assistance throughout.

## Licenses

All code is GPL-3.0-or-later.  All creative work made by LCG is CC-BY-SA-4.0.
