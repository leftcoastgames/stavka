# STAVKA M1 — Design Plan (approved)

**Status:** M1.0 landed and green (235/235 tests, pack bit-identical to m0). M1.1–M1.6 pending.
**Code:** this repository's `src/` (see [m1-engine.md](m1-engine.md)). **Frozen reference:** m0 is not carried in this repository — the M1 slice is self-contained.
**Inputs:** [the spec](v1-spec-infantry-on-a-grid.md), the [norms table source](norms-v1.ts), the [norms dossier](norms-research-dossier.md), the [morale dossier](morale-research-dossier.md).

The M1 slice is four theory changes, not just features: contact goes from a binary (same hex) to graded geometry; terrain goes from a static per-hex bonus to capital stocks that battle consumes; the factory metaphor extends from men/ammo/labor to fixed capital and its destruction; and the player-facing view becomes the *same* stocks-and-flows the engine actually computes — not a summary of it. Everything below is organized around keeping the m0 invariants (determinism, conservation, research-derived rates, statistical pinning) while swapping the spatial substrate.

## 0. Decisions locked (designer's rulings, recorded with the plan)

| # | Decision point | Ruling |
|---|---|---|
| 1 | **Broken terrain** | Terrain is not destroyed — it is **converted from one type to another**. Broken ground is its own set of terrain scalars: a destroyed urban environment (rubble) differs from a bombed-out forest (blowdown) or a cratered highway (crater). |
| 2 | **Compression timing** | **Minutes**, not instant. The compression time is computed from the movement speed of the average body in the unit and the distance that must be traversed from one side of the unit to the other. |
| 3 | **Damage model** | **Per cell.** One damage scalar per cell, driving the conversion of rule 1 (no separate cover/concealment damage tracks). |
| 4 | **Urban rubble floor** | **Included**, via the transformation of rule 1: rubble is its own material with better cover than standing buildings (the Stalingrad lesson). |
| 5 | **Lattice resolution** | **A per-scenario tunable**, not a fixed constant. Default 4×4 per hex; tested smaller and larger. |
| 6 | **Forecast horizon** | 30-minute rollforward, labeled with its assumption (enemy script continues). |
| 7 | **Build suspension** | **Graded by exposure**, not a single contact switch — a rifleman exchanging fire at the edge of a unit does not stop trench diggers half a mile away. But the intent is preserved as a threshold: certain conditions do not merely make digging *difficult*, they make it **impossible**, and being under fire is one of them. |

## 1. The one big architectural decision: the field lattice

Terrain capital has to live *somewhere in space* — trench stocks are local, degradation is local, casualties land on particular ground. So the world needs a spatial memory finer than "which hex." The spatial substrate is **a fixed sub-hex lattice**, with continuous fixed-point positions on top:

```
hex (player aid only)        the field lattice (per-scenario resolution, default 4×4 per hex)
┌───────────────┐            ┌──┬──┬──┬──┐
│               │            ├──┼──┼──┼──┤   per cell:
│               │     =      ├──┼──┼──┼──┤   · composition weights (open/forest/urban/water, sum = 1000‰)
│               │            ├──┼──┼──┼──┤   · elevation scalar
└───────────────┘            └──┴──┴──┴──┘   · damage scalar (0..1000‰, drives transformation)
                                            · trench capital (stock)
```

Positions are continuous (x, y) fixed point — a unit is never "in" a cell. Units will own an **analytic footprint** (rectangle with an axis: frontage × depth, area ∝ bodies, M1.1) that gets *stamped* onto the lattice each tick. Every interaction is then a lattice integral: terrain under a unit = average over its cells; mass-in-range = its cells within R² of enemy firing cells; line of sight = ray-march accumulating opacity; casualties land on specific cells. Movement shifts the stamp fractionally, so range bands and exposures shift gradually — "continuous" at the resolution that matters, while every number in the resolution path stays an integer. The coarse hex grid survives as display and order-addressing vocabulary only; the end state pins the demotion with an architectural test asserting nothing in the resolution path imports the hex module anymore.

Why not analytic polygon clipping instead? Prettier, but the lattice is what terrain/trench/degradation stocks need anyway, it is trivially deterministic, and cell counts make exact geometry pins testable ("exactly 6 of 18 occupied cells within Mosin range at this configuration").

**M1.0 note (as-built):** the lattice exists in `src/core/field.ts`; hexes still resolve the m0 mechanics until each phase swaps its consumer. Scenario data paints the field — hex base recipes, then `map.layers` (discs and strips of base material at a weight, elevation deltas, trench capital). Broken materials cannot be painted directly; they exist only as damage output.

## 2. Unit size and compression

Footprint area = bodies × area-per-body, with shape params (max frontage, min depth) per unit type — pulled from the norms data, so a rifle company stretches as thin as the historical tables say and no thinner. Two shapes:

```
march blob (out of contact)        engaged shape (compressed)
┌─────────────┐                    ┌──────────────────────────┐
│  ·  ·  ·  · │                    │██████████████████████████│ ← front rank
│  ·  ·  ·  · │       ──▶          │██████████████████████████│
│  ·  ·  ·  · │                    └──────────────────────────┘
└─────────────┘                    depth → min, density ↑, frontage → doctrinal max
zero output, low exposure          most guns bear, most mass exposed
```

The payoff is that the central infantry tradeoff becomes **emergent instead of scripted**: a thin line has low exposure and low output; compressing brings more rifles within effective range of the enemy *and* packs more of your own mass inside their range envelope. Trenches then shift exactly this tradeoff — they let you stay compressed (holding position, all guns bearing) while the capital absorbs the exposure penalty. No rule anywhere says "defenders in trenches fire at 0.7×"; the geometry plus the capital stock produce it.

**Compression timing (locked, ruling 2):** compression takes **minutes**, and the number is not a tuning constant — it is computed: the movement speed of the average body in the unit × the distance that must be traversed from one side of the unit to the other. A company closing from march column to firing line spends roughly its own frontage worth of marching time doing it. That preserves the ambush penalty: the unit caught in march order fights at march-order exposure until its bodies have physically walked into the firing line.

## 3. Contact becomes three tiers

"Contact = same hex" was one state doing three jobs. In continuous space those separate:

| tier | definition | drives |
|---|---|---|
| **seen** | stochastic detection within sight range (base range × openness along the ray, ray-marched over elevation + vegetation + urban opacity) | information events, runner routing, player awareness |
| **engaged** | mutual LOS and cell-pairs within a weapon's effective range | fire factory runs, build labor degrades (ruling 7), morale hazard (taking fire, not being seen — the research keys hazard to fire) |
| **melee** | opposing bodies within bayonet range | weapon choice flips, linear-law attrition |

Detection as a stochastic hazard inside a deterministic envelope matches how contagion already works (rates from research, geometry as the gate). Effective weapon range = stated range × an openness factor integrated along the firer–target path — the Mosin's 800 m matters in a field and not in a forest, as specified, without a special case.

## 4. Fire, Lanchester, and the graded battlefield factory

The fire factory keeps its production-function shape — same four-step process as march — but its inputs stop being binary:

- **inputs**: bearing weapons by type (from mass-in-range integration — asymmetric fractions are fine: my whole front rank bears while only your nearest cells are reached), ammo availability, quality multipliers (suppression × morale, unchanged), per-cell target cover = terrain capital × (1 − damage) + trench capital, per-weapon range factor
- **outputs**: casualties distributed over target cells (∝ exposure/cover), suppression FX by cell, ammo drawn, **trench destruction**, **terrain damage** — every unit of fire output lands somewhere: men, capital, or ground. A conservation test pins this exactly.

Lanchester's square law is *emergent*, not coded: casualty output is linear in bearing weapons, so dA/dt = −β·(B bearing) is the square-law system the moment both sides commit. That gives the best benchmark test of the whole milestone: **the √(B₀²−A₀²) experiment** — 100 vs 200 equal-quality bodies with α=β should end with the larger side at ≈173 (lost 27 while destroying 100). And the melee contrast: bayonet cells under pooled linear-law attrition (∝ product of opposing densities — the pairing interpretation) preserve *ratios* instead of annihilating the smaller side; 100 vs 200 forced to bayonets ends ~10 vs 20, not 0 vs 173. Fire annihilates concentration's victims; melee doesn't reward concentration at all. Two tests, and the theory is pinned.

Partial engagement and labor: bodies allocated to fire that aren't bearing anything idle — the labor plan stays as-is, the unit view just shows allocation plus a "bearing fraction" readout. No silent reallocation.

## 5. Fixed capital: trenches and terrain transformation

**Dig factory** — third production function, same pattern: build labor × diggability(terrain under footprint) → trench capital per cell. Diggability is where the research data earns its keep (frozen ground, wetness, urban rubble all differ by an order of magnitude — December 1941 digging rates are a story in themselves; a scenario-level ground-freeze scalar comes with it). The preemption rule is **graded by exposure** (ruling 7): build labor degrades with exposure to fire, and crosses into outright suspension where conditions make digging impossible — being under fire is such a condition. The dig-while-the-enemy-approaches race is then a real race, decided by geometry and march speeds.

**Trench effect**: incoming fire output is split — a prevented fraction of casualties, of which a portion converts to trench destruction. Trenches trade men for entrenchment until the stock is gone, then casualties flow at full rate. Capital is exactly conserved: destroyed trench capital must appear in the fire factory's outputs.

**Terrain transformation (locked, rulings 1/3/4):** terrain degradation is **conversion, not subtraction**. One damage scalar per cell; the damaged share of each base material becomes its broken counterpart — open → crater, forest → blowdown, urban → rubble — and the broken materials carry their own scalar rows: rubble covers *better* than standing buildings, blowdown slows movement more than standing forest, a cratered field covers a little better than a smooth one and digs easier. A shelled forest genuinely *becomes* something else as damage approaches full. Battle writes damage into the beaten zone as a fire-factory output, and the conversion is what the checksum sees.

## 6. Bayonets as weapons

Weapon = {range profile, effectiveness profile, ammo class}. Each firing body picks max effectiveness × availability at its actual range-to-nearest-enemy-cell: at 5 m the bayonet dominates, at 300 m it is zero, and at zero ammo the rifle is zero while the bayonet still "fires." That single rule produces all three intended modes — deliberate assault choice under scarcity, accidental proximity melee when trench/urban geometry compresses distances, and the ordinary case where nobody chooses anything. No substitution mechanic survives from m0.

## 7. Morale, orders, victory — the port jobs

The morale machine itself (states, multipliers, half-lives, gates, rally, contagion rates) is geometry-independent research and ports untouched. What changes is every spatial predicate:

- **no rout without a way out**: hex `exitToward` → sample bearings (16), door open if a fleeing bearing stays clear of known enemy engagement envelopes; rout becomes a vector, pocket = all bearings closed (the m0 guarantee preserved in continuous space)
- **pursuit/capture**: pursuer closes to melee range of a routing unit + bearings closed → surrender; the noose scenario composes exactly as in m0
- **contagion adjacency** → friendly-mass-within-radius integral for the support gate; the Line experiment's verdict (local routs, zero contagion among equally-bloodied supported neighbors) should survive qualitatively and becomes the regression benchmark
- **runners** navigate continuous space to hex-named addresses (the player aid stays the addressing scheme); interdiction generalizes from "can't cross a contact hex" to suppression physics applying to the runner's own body
- **victory conditions**: map-edge exit becomes crossing a boundary line; and this port is the moment to fix the m0 sharp edge — `captured` must stop satisfying `left`-based victory checks, it gets its own terminal flag

All 12 pack scenarios get re-authored as field paintings (causeway = wetness strip with a dry crossing, ravine = elevation wall with a gap, stream = wetness line at fords). That is content work on top of engine work — port `dug-in`, `forest`, and `stream` first as the terrain-stress trio and leave the rest for after the fire model is calibrated.

## 8. The two player views

The stocks-and-flows battle view is the place the m0 architecture pays off most: because everything is explicit production functions with conservation, the diagram is a **literal rendering of factory state**, not an estimate. Stocks (men, weapons, ammo, trench capital, terrain capital, morale charge, suppression), flows (measured rates over recent ticks), outputs (enemy casualties and capital destroyed). And the *predicted* consumption falls out of determinism for free: clone the world, roll forward **30 minutes** (ruling 6), diff the stocks — an exact forecast for given orders, labeled with its assumption (enemy script continues). The unit view is a trivial labor pie (fire/march/build today, extensible) plus the bearing-fraction readout.

Faction policy: a belligerents table (nation, alignment, playable) in scenario data, a validation test that Axis alignments are never playable, and the commander refusing orders to non-playable sides. "Any of the Allies eventually" becomes a data question rather than a code question — new Allied nations are rows. **Landed in M1.0** (see §11).

## 9. What survives untouched

Worth saying because it bounds the risk: the labor budget and plan system, the factory pattern and its four-step construction, the entire morale state machine and its research-derived rates, orders-as-runners, the checksum discipline (extended to positions, fields, damage, trench stocks — **landed in M1.0**), fixed-point determinism (distance² comparisons wherever possible, integer sqrt where not), and the whole test methodology. The 210 m0 tests are the port checklist — each rule's *intent* gets a continuous-era test, with m0 frozen as the reference artifact and m1 built as a sibling.

## 10. Build order

| phase | delivers | the test that pins it | status |
|---|---|---|---|
| M1.0 | continuous positions, field lattice, terrain fields, belligerents table | checksum determinism over fields; axis-never-playable validation | **done** (235/235) |
| M1.1 | footprints, compression (transit-time formula, ruling 2), sight/LOS, movement over fields | exposure pins (exact cell counts); march cost monotone in resistance | pending |
| M1.2 | graded fire, per-cell casualties, weapon range profiles | **√(B₀²−A₀²) benchmark**; concentration beats dispersion | pending |
| M1.3 | dig factory, trench capital, graded-by-exposure suspension (ruling 7), terrain damage writers | conservation: all fire output accounted across men/capital/ground | pending |
| M1.4 | bayonets, weapon choice, linear-law melee | melee preserves ratios where fire annihilates | pending |
| M1.5 | morale spatial predicates, rout vectors, pursuit/capture | no rout with all bearings closed; the Line re-run | pending |
| M1.6 | scenario ports, stocks/flows view + forecast (ruling 6), labor pie, hex display aid | fighting-retreat ladder monotonicity re-run | pending |

## 11. M1.0 as-built notes

What landed, and the implementation decisions the tests pinned:

- **Files**: new `src/core/field.ts` (lattice, painting, transformation, scalar integrals, positions); edits to `types.ts` (materials, layers, `FieldState`, belligerents, `xmm`/`ymm`), `norms.ts` (`terrainMaterials` table, `waterImpassablePermille`; m0's hex tables kept for the not-yet-ported consumers), `world.ts` (field build, belligerent validation, `stampPositions`), `step.ts` (position stamping), `checksum.ts` (all field arrays + positions), `index.ts`, `int.ts` (`ceilDiv`), README.
- **Painting**: additive with proportional take-away — painting a material at weight *w* takes the difference from *all* other channels proportionally, so a plain becomes a forest a little at a time and sums stay exactly 1000‰ (rounding residual goes to the first other channel in fixed order). Discs and strips paint cells whose **centres** fall inside; the strip distance test multiplies through by |s|² in whole metres to stay inside 2^53. A lattice cell is finer than a hex, and hex centres fall *between* cell centres at the default resolution — painted edges therefore shift subtly with resolution. Remember for the M1.6 scenario ports.
- **Transformation**: damage is clamped 0..1000‰; the damaged share of each base material converts exactly (integer, sum-preserving) into crater/blowdown/rubble. `effectiveComposition` is the pure function both the scalars and the checksum go through.
- **Belligerents**: table in `types.ts` (`BELLIGERENTS`); default id by side (`rkka`/`wehrmacht`); `validateScenario` refuses player directives on unplayable nations and unknown ids.
- **Positions**: `xmm`/`ymm` derived from the m0 march machinery each sub-step via `stampPositions`; M1.1 makes position primary and the hex an address.
- **Verification**: 235/235 tests (210 m0 + 25 field pins), `tsc --noEmit` clean, the full twelve-scenario pack replays **bit-identically** to m0 (fighting-retreat ladder 14/17/21/29/53 min unchanged) — the substrate swap is numerically invisible, as designed.

## 12. Risks carried forward

Two honest risks, stated with the plan and still standing: the m0 pinned numbers (the 14/17/21/29/53 ladder, per-seed rout counts) will **not** carry over numerically once M1.1+ swaps resolution — only the monotonicities and verdicts should, and that is expected breakage, not regression; and terrain-field *calibration* (composition → resistance/cover/sight/range numbers) needs the norms data mapped to it before M1.2 means anything, so that mapping task belongs inside M1.1–M1.2, not deferred.
