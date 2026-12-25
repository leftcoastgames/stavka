# The Scenario Pack

Twelve infantry-only battles built to pull the engine out of the clean 1-v-1-on-even-ground shape the Village demo has, plus the doctrine experiment this pack was extended for. Every scenario is data only: a map, the forces, a scripted Wehrmacht plan where the Germans do more than stand, and a victory kind. A generic commander policy (src/run/commander.ts, intents `take` / `breakout` / `hunt` / `probe`, read off the victory kind) plays the RKKA; the whole battle then replays from its order log alone, checksum for checksum (spec §13).

```
npm run pack        # runs everything below, writes out/pack/
```

The runner re-runs each battle at 120 s ticks as well as 60 s. The commander reacts one tick later at 120 s, so orders land on different clocks and checksums cannot match — what is asserted is the battle: same winner, losses within two men, the end within a tick. All twelve hold.

| Scenario | What it tests | Outcome (seed as shipped) |
|---|---|---|
| causeway | narrow front, hex capacity, reserves that cannot reach | RKKA victory, T+3h10 |
| relief | mid-battle reinforcement arrival | Wehrmacht holds on time, 0/12 |
| pocket | a surrounded company, breakout by map edge | RKKA victory, T+1h14 |
| pursuit | units pursued off the map | Wehrmacht escapes, T+0h26 |
| hill | high ground: slower to cross, safer to hold | RKKA victory, T+3h31 |
| dug-in | a frontal attack on a trench | Wehrmacht holds, 0/4 |
| delay | the fightingRetreat doctrine, enemy side | Wehrmacht holds, 0/2 |
| counterattack | a scripted riposte after the objective falls | Wehrmacht holds, 4/5 |
| stream | a water line, one bridge, one ford | RKKA victory, T+3h23 |
| ravine | an uncrossable gully, one neck | RKKA victory, T+3h56 |
| forest | slow going, cover for everyone | RKKA victory, T+4h01 |
| breakout | the mirror pursuit: one company must exit | Wehrmacht holds, 2/7 |

Map legend everywhere: `.` open, `r` road, `f` forest, `v` village, `s` stream (impassable), `b` bridge, `h` hill, `t` trench, `m` marsh, `w` ford (a wadeable stream hex: passable at 50 % march, no cover), `g` ravine (impassable).

---

## The engine rules the pack runs on

Five rules are scenario data, so the pack can compare a battle with and without them before anything is adopted globally:

- **Terrain kinds** (all scenarios). Each kind rates the march (share of BU-42) and the protection (permille): hill 80 % / 1250, trench 70 % / 1700, marsh 40 % / 1000, ford 50 % / 1000, ravine and stream impassable. Cover is symmetric — it protects whoever stands in the hex, the attacker included.
- **Arrivals** (relief). `arriveAtS` stands a force off the map until its clock; before that it is not present, cannot be ordered, and holds nothing.
- **Map exits** (pocket, pursuit, breakout, and every yield that reaches its own edge). A route may end off the west or east edge; the unit walks half a hex to the edge and is gone with the men it still has — off the map, not losses. A unit whose `retreatEdge` is set and that breaks on that edge leaves the field instead of yielding another hex.
- **The scripted enemy plan** (pursuit, delay, counterattack, breakout). Wehrmacht steps fire at a clock or on a tripwire (`whenPlayerIn`), route by shortest path from where the unit stands when the step fires. The plan is scenario data, so replays need no policy for the enemy.
- **Hex capacity** (causeway). `capacityMen` caps the men of one side a hex holds; a unit that would overfill it parks at the boundary. A fleeing unit is never stopped by it.

And the one rule that is a doctrine:

- **The fighting retreat** (delay, and the experiment below). A force trained in `fightingRetreat` can be told to retreat: while in contact it marches out with `DESIGN.retreatMarchPct` (50 %) of its heads while the rest stay its fire base — the closing split of an assault run in reverse. It is slower than flight (2 km/h against 3 km/h on open ground at full effectiveness) and it is not capped by the line of contact, so the withdrawal can finish its leg. A force not trained in it cannot disengage by order at all: it holds until it wins or breaks. If its effectiveness reaches zero mid-retreat it yields like anybody else — the doctrine is worth having precisely because it is the way to avoid that.

## The Fighting Retreat at five levels of combat effectiveness

The experiment the pack was extended for. One doctrined company walks into a German Zug's hex, closes to the line of contact, is pinned to a level, then told to retreat out the way it came. The order is applied directly at the moment of the probe — an order runner cannot cross a contact hex to reach a unit standing in one (A8: interception is by the hex, and the unit's own hex is full of enemy), which is itself a finding: **a fighting retreat must be ordered before contact closes.**

| Men pinned | Effectiveness | March speed | Minutes to leave the hex | Broke on the way | Zug losses |
|---:|---:|---:|---:|---|---:|
| 0 | 100 % | 2.0 km/h | 14 | no | 1 |
| 22 | 80 % | 1.6 km/h | 17 | no | 1 |
| 44 | 60 % | 1.2 km/h | 21 | no | 1 |
| 66 | 40 % | 0.8 km/h | 29 | no | 1 |
| 88 | 20 % | 0.4 km/h | 53 | no | 0 |

What the ladder shows:

- **The withdrawal itself degrades linearly.** The march speed is the terrain norm times the 50 % head share times labour quality, so 80 % suppression costs exactly 80 % of the speed: 14 minutes out of the hex at full effectiveness becomes 53 at 20 %. The fire base shrinks with it, until at the bottom of the ladder the "fighting" retreat is barely fighting (the Zug stops taking losses at 88 pinned).
- **The spiral stays survivable all the way down — against one Zug.** Even at 20 % effectiveness the company never crossed the zero-effectiveness line, because a 44-man Zug's fire could not pin 110 men faster than half of them walked away. Against a full company opposite (tests/retreat.test.ts runs that arm), the fire pins faster than the march and the retreat degrades into flight — which is the exact trade the doctrine exists to manage: retreat while you still have effectiveness, because at zero there is no fighting left in the withdrawal at all.
- **Flight is faster and silent.** A broken unit yields at 3 km/h whatever the ground, fires with nobody, and only rallies after minutes out of contact. The fighting retreat buys the fire base (and the 1 Zug loss it inflicted at every healthy level) at the price of half the speed.

---

## The scenarios

### 1. The Causeway — a narrow front, reserves that cannot reach

```
mm....mm
mmr..rmm
mm..h.mm
mm....mm
```

Marsh walls the map to a two-hex corridor; the objective is the far pair (18, 19), with a hill hex in the middle of the lane. Hex capacity is on at 110 men: one company per hex, so the reserve company queues behind the lead instead of stacking into the fight. The lead company contacts the first Zug at T+0h18, the reserve contacts the second at T+0h27 — and the report shows no hex ever holding two RKKA companies. Both Züge break by T+2h01, and the objectives are held at T+3h10. What the narrow front costs here is time, not blood: two fights in series instead of one fight with doubled heads.

### 2. The Relief March — reinforcements arrive mid-battle

Two villages (2, 12), each held by a strong Zug, one company on the map at start and the second standing off the map until T+2h00. The first company contacts at T+0h21 and fights its Zug to ineffectiveness by T+3h11; the reinforcement arrives at T+2h00 sharp, is contacted on its own objective at T+2h16, and breaks its Zug at T+5h13. The scenario ends on time with the player short: both Züge broke, but a broken unit that cannot find an enemy-free hex to yield into stays present on its hex, and a hex with an enemy element in it is not held (A12). **Suppression does not take ground; only leaving or dying does.** The lesson the pack wanted: relief doubles the effort but the clock, not the enemy, beat the policy here.

### 3. The Pocket — a surrounded company breaks out

One company starts behind the German line (hex 7) with its line of retreat scripted off the east edge, three Züge ringing the pocket, and the battalion attacking the rim from the west. The rim attacks pin the Züge (contacts at T+0h12 on both rims), the pocket company's breakout order walks it east, it slips through the gap the rim attacks opened, and leaves the field at T+1h13 with all 110 men — a `exitUnits` victory one minute later. The blocker Zug took 4 losses it could not spare because it was itself under attack from behind.

### 4. The Pursuit — run them down before the map edge

Both German Züge are scripted to run for the east edge from the first tick; the player has blocking companies on the edge and a driving company behind. One Zug runs into the blocking company at T+0h12 — and is through anyway: it leaves the map at T+0h19 with 34 of 44 men, the second follows at T+0h25, and the `exitUnits` victory is the Wehrmacht's at T+0h26. The blocker closed to the line of contact and fought with its fire base — 55 heads — while the breaking Zug's flight was rated on raw heads at 75 % of march. **A unit that has already decided to leave is very hard to stop in one hex of contact**, and an exit is never capped by the line of contact. To actually catch it you must be in its way in force, or catch it before its leg starts.

### 5. The Hill — high ground that slows the attacker and protects the holder

One Zug on the hill (7), one company ordered over the hill, one around the flank. The hill costs the attacker 20 % of march speed and gives whoever stands on it 1250 permille of protection. The over-the-hill company contacts at T+0h12; the Zug holds the high ground for 2 h 10 m of fighting before it breaks at T+2h22, and the hill is held at T+3h31. The hill made the fight long, exactly as terrain data should.

### 6. The Dug-in Line — a frontal attack on a trench

A trench line (`sttts`, 1700 permille — the best cover in the game) held by one strong Zug, streams walling both flanks, three companies attacking frontally. Contact at T+0h47 — and that is the whole story: the Zug holds the trench to the end of the scenario, losing 4 men against 0. The attacker closes to the line of contact with its fire base (55 of 110 heads, 92 % of the volume but only half the heads laying suppression), and the trench's 1.7× protection eats the difference. **Frontal onto a trench, three companies could not finish one strong platoon inside six hours.** That is the pack's clearest terrain verdict.

### 7. The Delaying Action — an enemy that retreats fighting (the doctrine)

The German Zug is doctrined (`fightingRetreat`) and scripted to give ground hex by hex, each step firing only once the player actually stands in its hex: `whenPlayerIn: [3]` → fighting-withdraw to 4, `[4]` → 5, `[5]` → 6. Contact at T+0h19; the Zug leaves its first hex *fighting* at T+0h20 — `FightingWithdrawal: marching with 50 % of its heads, the rest firing` — and repeats at T+1h06 and T+1h47 as the companies follow it up the map. It ends on hex 6 having given up three hexes in six hours, losing 2 of 44 men, never broken, still 89 % effective. The player took none of the three objective hexes: **a doctrined rear guard sells ground at the price of time, not of itself** — the mirror image of the trench.

### 8. The Counterattack — the objective is not won when it is taken

The road hex (2) is held by one Zug with a second in reserve; the reserve is scripted to counterattack the moment a player unit stands on the objective (`whenPlayerIn: [2]`), and the victory needs the hex held for two consecutive turns. The player takes the hex, the riposte lands at T+0h13 — one minute after contact — and the scenario ends at time with losses 4/5 and the objective still contested. Taking a hex and holding a hex are different skills, and `holdTurns: 2` is what forces the second one.

### 9. The Stream — one bridge, one ford, a defender on the far bank

A water line across the middle of a 7×5 map with a bridge (10) and a three-hex ford (23–25), one Zug on each end of the far bank. The fording company wades into the far-bank Zug at T+0h07, the bridging company contacts the other at T+0h31; both Züge break by T+2h14 and both far objectives are held at T+3h23. The ford costs 50 % of march speed and gives no cover — a crossing hex is a kill zone if anyone is looking at it; here the far-bank Züge were split one per crossing and each fought alone.

### 10. The Ravine — one crossing of the gully

A two-row ravine cuts the map except at one neck; the Zug stands on the neck (12). The player's second company forces the neck at T+0h18, the Zug holds it for 2½ hours, breaks at T+2h47, and the neck is held at T+3h56. The ravine is pure map data — impassable hexes — but it turns an open 5×3 map into a corridor with one door.

### 11. The Forest Approach — slow going, cover for everyone

A six-hex wood between the start line and the Zug tucked deep (4). Forest is 60 % march and 1150 permille for whoever stands in it — the attacker included, so the assault itself fights under cover. Contact at T+0h39 (the approach took 39 minutes for what open ground covers in 20), the Zug breaks at T+2h52, the objective is held at T+4h01. The forest's symmetric cover shows in the ledger: the Zug lost 6 men over nearly four hours of fighting — slower and less bloody all round, which is what woods are.

### 12. The Breakout — get one company off the map, alive

The mirror of the pursuit: one company mid-map, line of retreat off the east edge, two Züge scripted to close on it (the first from T+0h00, the second from T+0h10). The closing Zug reaches the company at T+0h06 — and the company's own breakout order is intercepted en route at T+0h10 (the runner crossed the Zug's hex). A second order gets through, but by then the company is pinned in the meeting engagement: it ends the scenario on its start hex, having lost 2 men and exacted 7, with pistol-calibre ammunition exhausted all round at T+4h21. **Breakouts are won by starting them before the noose closes, or not at all** — the same lesson as the pursuit, from the inside.

---

## What the pack taught us (the engine findings)

1. **Suppression does not take ground.** A combat-ineffective unit that has nowhere to yield stays on its hex and keeps blocking the hold count (relief, dug-in). Ground changes hands only when a side leaves it, dies on it, or has it taken by an assault that closes.
2. **A unit that has decided to leave is hard to stop.** Yield-speed is 75 % of BU-42 on raw heads — faster than a fighting retreat or an assault's closing — and a hex of contact costs the escaper at most half a hex of progress. The pursuit scenario's blockers fought with 55 heads while the runners ran with all of theirs.
3. **Order runners make deep battles commandless.** The runner walks the map edge to the unit and is intercepted by any enemy hex between (A8) — including, in a one-hex-wide corridor, every hex. The causeway and delay scenarios work because a second row exists to route around; the dug-in first draft (stream on the whole west edge) was uncommandable and was redrawn. The breakout company's order died to the closing Zug for the same reason. **Contact closes the door on late orders, and a fighting retreat ordered after contact closes never arrives** — hence the experiment applies it directly.
4. **Capacity serialises, terrain specialises.** Capacity 110 made the causeway two fights in series (time cost); the trench and the hill made their hexes strongholds (blood cost); the ford and the marsh made some ground cheap to enter and expensive to stand on.
5. **The doctrine ladder is linear until the fire beats the march.** Against one Zug the fighting retreat never broke, at any effectiveness. Against equal strength the fire pins faster than half the heads can walk, and the retreat degrades into flight — the doctrine's value is earliest, not magic at the end.

## The runner and its guarantees

- `npm run pack` writes one staff report per scenario (`out/pack/<id>.md`, the full timeline of every order, contact, withdrawal, loss and arrival), `out/pack/summary.md` (the two tables above) and `out/pack/results.json` (machine-readable).
- Every scenario replays from its order log alone, checksum for checksum (the replay column).
- Every scenario re-run at 120 s ticks instead of 60 s ends the same battle (the 120 s column): same winner, losses within two men, end within a tick.
- The pack has its own test suite (tests/pack.test.ts): all scenarios validate, run deterministically, replay, survive the tick change, and each shows the specific behaviour it was built to tease out.

## The Line — morale contagion under collapse conditions

The morale system's own experiment (added with the social-contagion rewrite; see morale-research-dossier.md). Four companies at 45 % losses — every one past the Dupuy breakpoint — hold a line that three German companies press, for six hours, across 20 seeds.

Results (out/pack/summary.md carries the per-seed table): **21 routs, 0 surrenders, 0 states caught from a neighbour.** The winners' side did catch high morale (a won engagement spawns it at about one win in six). What the geometry says: a rout is a local event — a bloodied unit with an open door behind it runs — but a *supported* neighbour, even one equally bloodied, does not catch it. That is Quarantelli's spectators finding, and Granovetter's thresholds, doing exactly what the research said they should: the collapse propagates through material conditions (losses, isolation), not through proximity alone. To make a rout run along a line you must first strip the line's supports — which is what a real pursuit does.
