# The m0 reference numbers (frozen 2026-12-31)

One canonical m0 run of everything the M1.1+ slices are expected to move,
recorded before the resolver swaps onto the lattice. The design plan's §12
risks hold here: these numbers will move, and only the monotonicities and
verdicts must carry. Every number is reproducible from `main` at `8a310ce`
with the scripts that print it — the simulation is integer-deterministic,
so any machine agrees.

## The demo ("The Village", the scripted commander)

| | |
|---|---|
| Outcome | RKKA victory at T+6h29, after 389 ticks |
| Irrecoverable losses | RKKA 0, Wehrmacht 13 |
| Final checksum | `7971f17f91e4b813` |
| Replay from the order log / separate process | `7971f17f91e4b813`, identical |

## The pack (`npm run pack`, 60 s ticks)

| Scenario | Outcome | End | RKKA losses | Wehrmacht losses |
|---|---|---|---:|---:|
| causeway | RKKA victory | T+3.2h | 0 | 8 |
| relief | Wehrmacht holds | T+6.0h | 0 | 12 |
| pocket | RKKA victory | T+1.2h | 0 | 4 |
| pursuit | Wehrmacht holds | T+0.4h | 0 | 0 |
| hill | RKKA victory | T+2.0h | 0 | 2 |
| dug-in | Wehrmacht holds | T+6.0h | 0 | 4 |
| delay | Wehrmacht holds | T+6.0h | 0 | 2 |
| counterattack | Wehrmacht holds | T+5.0h | 4 | 5 |
| stream | Wehrmacht holds | T+6.0h | 1 | 6 |
| ravine | RKKA victory | T+3.9h | 0 | 3 |
| forest | RKKA victory | T+4.0h | 0 | 6 |
| breakout | Wehrmacht holds | T+5.0h | 2 | 7 |

Replays checksum-identical from the order log alone; the 120 s re-runs end
the same battle. The doctrine experiment: out in 14 / 17 / 21 / 29 / 53
minutes at 0 / 22 / 44 / 66 / 88 men pinned, never breaking. The Line
experiment: 21 routs across 20 collapse-geometry seeds, no surrenders, zero
contagion events among the supported neighbours.

## The probes (`probe:calibration`, `probe:tick`, `facts`)

- Equal duel, open, both moving: 21.7 man-equivalents suppressed at 1 h,
  40.7 at 4 h; 8.2–14.5 % losses per side over ten hours (six seeds).
- Equal duel holding at 4 h: open 34.0, forest 29.5, village 29.5.
- Two companies against one in a village: the defence yields after
  4.07–5.12 h with 13–18 lost (11.8–16.4 %); the attackers lose 1–6 in
  total; the defender rallies 19–32 minutes after yielding.
- One company against one in a village: never yields; 6.4–12.7 % in 10 h.
- Three companies against one in the open: yields after 1.78–1.90 h; the
  attackers lose 0–2.
- Calibration smoke: 334 losses over 200 company-hours, 1.67 men per
  company-hour, 84 % of the unsuppressed expectation — inside the spec's
  ±25 %.
