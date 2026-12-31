# decisions.md — stavka

Rulings with dates and the why. Append-only; supersessions noted inline.

| Date | Decision | Why |
|:---|:---|:---|
| 2026-12-24 | Adopt the shared LCG standards | one law across every repo; the portfolio goes public |
| 2026-12-24 | Import the z.ai M1 payload as the baseline, tagged `pre-standardization` | the import is the before-picture; the standards adoption is reviewable against it |
| 2026-12-24 | Repo version `0.1.0`, not the payload's `1.0.0` | the M1 slice's private version is not the repo's semver; the tag law needs manifest–tag agreement |
| 2026-12-24 | M0 is not carried | the M1 slice is self-contained (all 235 tests pass without it); the frozen reference stays in the archive |
| 2026-12-24 | The map and comments gates start stubbed on #1 | the payload's comments predate the house law; the migration is deliberate work, not a bootstrap afterthought |
| 2026-12-24 | No deploy until something ships to a target | there is no deploy ritual without a target; `deploy.sh` arrives with the first one |
| 2026-12-25 | The category reads experimental, not production | the owner's ruling: the engine is headless with M1.1–M1.6 pending — production promises a ship commitment the roadmap doesn't carry |
| 2026-12-31 | M1 milestone slices land as PRs into main, one per slice | the bare `X.Y.Z` version branch fights `pr.sh create`'s base main; main green at every step is worth more than an isolated integration branch |
| 2026-12-31 | The line of contact is the boundary being crossed: an assault parks at the near edge of a hex the enemy holds | m0 closed half a step past the defender's centre; under primary positions the honest line is the boundary, half a step from the attacker's centre — M1.2 replaces it with footprint contact and weapon range |
| 2026-12-31 | Footprints are hex-aligned (6-way, fixed-point rotation tables); facing is the direction of the last leg, and a holding element keeps its facing | an axis-aligned rectangle cannot face six hex directions; issue #4's axis-aligned wording is superseded |
| 2026-12-31 | The footprint stamp is coverage permille (rectangle ∩ cell area), not centre-in-cell | exposure and terrain scalars become weighted means; "exactly N of M cells" pins become permille sums |
| 2026-12-31 | Compression consumes march labour, and firing heads grow with the share of bodies arrived in line | the transit-time ruling (design plan §2): a unit caught in march order fights at march-order exposure until its bodies have walked into the firing line |
| 2026-12-31 | Terrain scalars are coverage-weighted means over the whole footprint; the leading edge decides passability | one rule for speed, cover, sight and range; the edge is what the unit is about to enter |
| 2026-12-31 | A sub-hex obstacle stops the mover with a `Blocked` event; reordering is the player's job | spec §8: no auto-pathfind in demo; the enemy plan's BFS gets a cell-aware `marchable` |
| 2026-12-31 | Hex capacity stays an addressing-level rule until the M1.6 port | `causeway` depends on it; footprint crowding arrives with the port |
| 2026-12-31 | Sight base and eye height enter as DESIGN constants; a cell blocks when its elevation exceeds the ray height there | no sourced constant exists; the rule needs an eye height — research task filed with #18 |
| 2026-12-31 | Footprint shapes (area per body, max frontage, min depth) are TUNE until sourced | the norms table has none; research task: BU-42 deployed intervals |
| 2026-12-31 | Fire allocates proportional to enemy coverage mass in range | m0's share rule (men present in the hex) generalized to cells |
| 2026-12-31 | Suppressive volume stays independent of the firer's suppression and morale | area fire needs no aim (combat.ts); revisit after the square-law benchmark |
| 2026-12-31 | Weapons are served per soldier from the roster, not per element | per-cell casualties need soldier cells anyway; fixes weapons outlasting casualties (engine doc limitation 3) |
| 2026-12-31 | Missing ranges (Maxim, bayonet) enter as DESIGN placeholders with a research task | the table carries Mosin, DP and PPSh only |
| 2026-12-31 | The calibration reference engagement is two companies in the open at 300 m, both holding, fully bearing; CPR and SPR stay per-round constants | the co-located duel disappears once fire has range |
| 2026-12-31 | The square-law benchmark zeroes suppression by test, not by an engine flag | the benchmark pins the casualty law, not the suppression dynamics |
| 2026-12-31 | Terrain-damage writers wait for an explosives slice | nothing in an infantry-only model writes `damageCell`; the transformation rule stays function-tested until then |
| 2026-12-31 | Diggability is TUNE until sourced | named in the design plan, sourced nowhere; research task: December 1941 frozen-ground digging rates |
| 2026-12-31 | Order runners stay abstract in M1.5 (no soldier record); interdiction is the path crossing an enemy engagement envelope | A11 makes every soldier a record, but the runner is a body the engine never renders |
| 2026-12-31 | No pack verdict is individually law: the ladder stays monotone, the Line keeps its verdict, replays stay identical | design plan §12: the m0 numbers move, the monotonicities and verdicts carry |
