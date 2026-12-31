# instructions.md — Agent Rules for stavka

class: experimental game

gates: tests on, map on, comments on, a11y stub(#2), credits on

**stavka is a human-directed project. The human owner leads and reviews;
the AI agent (Cline, in VS Code) implements. These rules are
non-negotiable guardrails. Read this file before doing anything.**

The universal law lives in `AGENTS.md` (the shared standards file this
repo symlinks). This file adds stavka's specifics; on universal matters
(boot order, comment law, the gate, secret law, memory duty), the
universal file governs.

## 0. Prime directive: human-directed development, AI implementation

The human decides what gets built, reviews every change, and owns every
commit. The agent writes the code, runs the commands, and manages the
working tree between reviews. Nothing is committed and nothing is pushed
without an explicit go from the human.

## 1. The canon (the design law, in reading order)

1. `docs/m1-design-plan.md` — the M1 plan: the locked decisions (the
   M0 A1–A14 table and the M1 ruling table), the milestone ladder
   M1.0–M1.6.
2. `docs/v1-spec-infantry-on-a-grid.md` — the spec. Where a locked
   decision differs from the spec's assumption, the decision wins; the
   list of divergences is near the end of `docs/m1-engine.md`.
3. `docs/norms-research-dossier.md` · `docs/morale-research-dossier.md` ·
   `docs/tactical-map-symbols-research-notes.md` — the research canon:
   where every constant and every symbol comes from, with grades.
4. `docs/m1-engine.md` — what the M1 engine does: the map of the machine.
5. `docs/scenarios.md` — the twelve-battle pack and its doctrine
   experiment.

When behavior and design disagree, the design wins and the code is
wrong — surface the conflict, never guess.

## 2. The check verb

`npm run check` — typecheck, the 250-test battery, then the gate
announcements. The manifest (AGENTS.md §3):

- **tests on** — `npm test`: `node --test` over `tests/`, 235 tests.
- **map on** — `npm run map`: `scripts/projectmap.ts` (vendored from
  standards, byte-identical) audits every docstring in `src/` and writes
  `docs/PROJECT_MAP.md`; any violation fails the gate and no map is written.
- **comments on** — the same docstring audit inside `check`, plus the fleet's
  `comment_lint.py` over every tracked script in CI (the standards-check
  workflow).
- **a11y on** — the markdown a11y rules audit the docs
  (`tools/markdown_lint.py`: alt text, heading order, links); kit-law lint
  and axe join when the M1.x player view lands (the generated symbol sheet
  is the first candidate surface).
- **credits on** — `npm run credits` runs the attribution auditor
  (`tools/asset_attribution_check.py`) over `LICENSE.ASSETS`: every tracked
  asset must be documented there, and asset files landing later must be
  documented to pass.

Nothing is done until `check` is green.

## 3. TypeScript law

- **Node runs the TypeScript directly** (type stripping, Node 24+):
  erasable syntax only — no enums, no parameter properties, no
  namespaces; `.ts` extensions in imports; `NodeNext` + `noEmit`. There
  is no build step.
- **tsc is the only type court.** `npm run typecheck` is part of the
  gate; a green test run proves nothing about types.
- **Strict mode**, and the engine's own discipline goes further:
  `tests/discipline.test.ts` audits the simulation sources — no raw
  division, no inexact `Math` members, no wall clock, no hash-map
  iteration, no fractional literals. Keep it green.
- **Caret pins.** Dependencies ride `^` ranges (AGENTS.md §7); upgrades
  are deliberate acts. Everything is a devDependency — the package is
  never published.

## 4. Purity law

`src/core/`, `src/data/` and `src/scenarios/` never import Node builtins
or the DOM — only `src/run/` (the harness and runner layer) touches the
host. The engine stays portable to any future presentation; the visual
is a consumer, never a participant.

## 5. Determinism law

Same seed, same orders, same bytes — at any tick. The checksum covers
every field; `tests/determinism.test.ts` replays the demo from one order
log across processes and tick sizes. Never read the wall clock, the
random device, or map iteration order in the resolution path.

## 6. Memory bank maintenance (your standing duty)

Update the bank (`docs/`) at the end of every working session, whenever
the human reports a milestone or ruling, and whenever the bank has
drifted from reality. Rulings → `docs/decisions.md`; activity → the
issue tracker; history → `docs/dev_log.md`.

## 7. Conduct

Ask, don't assume — the design docs are canonical, updateable by the
human at any time. Diagnose before fixing. File edits use the editor
tools (AGENTS.md §7). Work rides a feature branch and lands through a
PR (AGENTS.md §9).
