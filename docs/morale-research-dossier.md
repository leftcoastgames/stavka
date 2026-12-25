# Morale Research Dossier — v1 (the social-contagion morale system)

Date: 2026-12-25. Companion to the STAVKA M0 engine (not carried in this repository), where it grounds the morale state machine that replaces the threshold-yield system.
Method: web research from this sandbox; every source either read in full (access: **retrieved**) or captured via search snippets / blocked (access: **snippet-only** / **identified-blocked**). No number enters the tuning table without a named source and an access flag. Where sources diverge, all values are kept as candidates (A13 discipline, as in the norms dossier).

The design brief (user): morale is a social contagion. Units are nominal by default. **High** and **low** morale are transitory states that modify effectiveness; **routing** removes a unit from control — it runs from the nearest threat toward the nearest safe area, or surrenders if overrun while fleeing with nowhere to go. States spawn from material conditions (currently: winning/losing a battle, being in enemy contact, being supported on the flanks by allies; later: food, rotation, mail, propaganda). They spread to adjacent units with small probabilities gated by the *receiver's* material conditions. Each state has an expected half-life; routing is shortest, high morale medium, low morale longest.

---

## 1. What fear actually does to soldiers (the physiological baseline)

**Retrieved:** [Stouffer et al., *The American Soldier Vol. 2: Combat and Its Aftermath* (1949), ch. 4 "Problems Related to the Control of Fear in Combat"](https://gwern.net/doc/psychology/1949-stouffer-theamericansoldier-v2-combatanditsaftermath.pdf) (664 pp., full text; original print: Princeton University Press).

Table 3 (four infantry-division surveys, ETO August 1944; per-cent of enlisted men reporting the symptom "sometimes" or "often" in combat):

| Fear symptom | Reported by |
|---|---:|
| Violent pounding of the heart | up to 84 (infantry-only samples) |
| Sinking feeling in the stomach | 66–74 |
| Feeling sick at the stomach / vomiting | 39–53 / 21–25 |
| Shaking or trembling all over | 46–61 |
| Cold sweat | 56 |
| Losing control of bowels | 5–21 (division-dependent) |
| Urinating in pants | 3–13 |

And the operational number, from the survey question quoted in the chapter: in the ETO survey (August 1944), **65 per cent of the men admitted having had at least one experience in combat in which they were unable to perform adequately because of intense fear**; broken down, "less than one third" said they never had the experience, **42 per cent said "once or twice" or "a few times", and 23 per cent reported "several times" or "many times"**.

The point for the model: **fear symptoms are near-universal, but incapacitating fear is an episodic minority experience**. A combat system where every man is degraded smoothly by "suppression" (as M0 has today) matches the symptom data; morale states should instead capture the *episodic, socially-loaded* layer on top: the unit-level state that amplifies or dampens the individual response.

**Snippet-only (page bot-gated):** [Dollard, *Fear in Battle* (1943)](https://kensingtons.org.uk/understanding-fear-in-battle-john-dollards-groundbreaking-study-on-combat-psychology) — 300 veterans of the Abraham Lincoln Brigade: 74% admitted fear in first action; 85% "very scared but went ahead anyhow"; involuntary urination 6%, defecation 5%, vomiting/fainting under 1%. Corroborated via [Gondra 2009 (retrieved abstract)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2817368/) and Monks 1957 review table (snippet): legendary signs are the rarest. **Fear of being thought a coward by comrades dominated at the pre-battle stage** — fear itself is social before it is physiological.

→ **Mechanic 1 (grounded):** morale is a unit-level state, not a per-man attribute; nominal is the default and the majority experience. Low/high/routing are overlays whose *spawn rates*, not their intensities, are calibrated. (Ratios 65 : 42 : 23 from Stouffer give the shape: most men have *some* episode, few have many.)

## 2. What sustains resistance: the primary group (and its limits)

**Retrieved:** [MacCoun & Hix, "Unit Cohesion and Military Performance" (ch. 5 of *Sexual Orientation and U.S. Military Personnel Policy*, RAND 2010 update; Berkeley copy)](https://www.law.berkeley.edu/archive/files/csls/Unit_Cohesion_and_Military_Performance_Ch5_MacCoun_Hix.pdf). Their quotation of the primary source:

> "It appears that a soldier's ability to resist is a function of the capacity of his immediate primary group (his squad or section) to avoid social disintegration. When the individual's immediate group, and its supporting formations, met his basic organic needs, offered him affection and esteem from both officers and comrades, supplied him with a sense of power and adequately regulated his relations with authority, the element of self-concern in battle, which would lead to disruption of the effective functioning of his primary group, was minimized." — Shils & Janowitz (1948, p. 281)

Source: Shils, E. A. & Janowitz, M., ["Cohesion and Disintegration in the Wehrmacht in World War II"](https://www.jstor.org/stable/2745268), *Public Opinion Quarterly* 12(2), 280–315. **The PDF itself was blocked** (patcosta.com mirror: Cloudflare 403; JSTOR paywalled) — access: **identified-blocked** for the primary, **retrieved** for the MacCoun-Hix treatment.

The same chapter carries the counterweight, also from Stouffer et al. (1949): when soldiers were asked what kept them going, **only 14 per cent cited "solidarity with the group"; 39 per cent cited "ending the task"**. Cohesion's best-documented effect is *resistance to disintegration under collapse conditions* (isolation, casualties, defeat), not day-to-day motivation.

→ **Mechanic 2 (grounded):** flank support by allies — the *presence of adjacent friendly units* — is the standing protective condition against morale collapse. A unit with no friendly neighbour in an adjacent hex is the isolated squad of Shils-Janowitz: its hazards of spawning low morale and routing both rise. (Also the correct hook for the future "supported on the flanks" material condition: it is adjacency, not global force ratios, that the sociology actually measured.)

## 3. Combat intensity drives stress casualties at a bounded ratio

**Retrieved:** [Roche, James & Panter-Brick, *Steeling the Mind: Combat Stress Reactions and Their Implications for Urban Warfare* (RAND MG-191, 2005)](https://www.rand.org/content/dam/rand/pubs/monographs/2005/RAND_MG191.pdf).

- "Rates of stress casualties throughout the war varied from **15 to 30 percent of those wounded**" (WWII, US Army).
- Table 3.2, Lebanon War 1982, battalions ranked by physical casualties: the most-intense battalion had **36 physical casualties and 31 psychiatric — a ratio of 86:100**; ranks 2–4: 39:100, 10:100, **00:100**. Combat intensity predicts CSR rates, monotonically but with enormous spread.
- Tunisia 1943: "up to **34% of all battle-related disorders were labeled neuropsychiatric**" (Pols 2007, retrieved via PMC).
- Forward treatment (PIES): the more principles applied, the higher the return-to-duty — **22% RTD with none, 60% RTD with all three**; Hanson's 1943 demonstrations returned **30%** (corps clearing station, 30 h) and **70%** (forward) to combat. Wikipedia's combat-stress-reaction page (retrieved): "85% of US battle fatigue casualties returned to duty within three days."

→ **Mechanic 3 (grounded):** contact and losses are the *hazard* drivers — the spawn rate of bad morale states scales with (a) being in contact, (b) cumulative casualty share (the 40% breakpoint below), and (c) recency of a local defeat (losing an engagement). The RAND table also justifies a *cap*: even the worst battalion converts at most roughly one stress casualty per physical casualty. Morale events stay rare relative to attrition.

## 4. The casualty breakpoint

**Snippet-only:** [Dupuy Institute, "The 40% Rule" (2024)](https://dupuyinstitute.org/2024/03/26/the-40-rule/) and ["C-WAM 4: Breakpoints" (2018)](https://dupuyinstitute.org/2018/04/16/c-wam-4-breakpoints/): analysis of battalion-level data — battalions had suffered on average around **40% casualties before they broke** (spread ~1% to near 100%); a 1954 US rule-of-thumb disowned then re-adopted in 1964; a 1928 Russian source applying the same 40% figure. Widely-criticized as a "gross oversimplification" (NTRL snippet) — precisely why it belongs as a *hazard multiplier* (a TUNE knob centred on 40%), not as a hard threshold.

→ **Mechanic 4 (grounded):** the routing hazard rises steeply as cumulative losses pass ~40% of roster. Not deterministic: the historical spread is the point.

## 5. Panic is rare, short, and needs a way out

**Retrieved in full:** [Quarantelli, E. L., *The Sociology of Panic* (Disaster Research Center Preliminary Paper #283, 2001)](https://udspace.udel.edu/server/api/core/bitstreams/981d657d-b864-42e7-ae35-f0b7a969fe85/content) (13 pp.).

- Panic flight "is very rare, and has few of the characteristics typically attributed to the behavior, even in situations where it might be expected" — and is "extremely rare … among soldiers in battles during wars".
- **Hope of escape rather than hopelessness is what is involved. Persons who perceived themselves as totally trapped … do not panic because they see no way of getting away from the threat.** (The flight-panic literature he reviews; Smelser's "collective flight based on a hysterical belief".)
- On contagion: "whatever panic behavior is, it results from meaningful social interaction among the participants. They note that even in those rare cases of extreme instances of panic flight, **very few spectators ever get caught up in the behavior**."
- Panic episodes "usually involve only a handful of persons, and are of short duration."

**Retrieved:** [Wikipedia, "Rout"](https://en.wikipedia.org/wiki/Rout) (flagged citation-poor; used for its Bull Run primary quotation): a rout follows "a collapse in a given unit's command authority, unit cohesion and combat morale"; the panic "possessed them, and **communicated to everybody about in the front and rear**" (1861 eyewitness); routed men discard gear and cannot be commanded; pursuits "into the following day" cause the heavy casualties; a routed formation "will often cause a complete breakdown in the entire front" — spreading along the line *by proximity*, not by media.

→ **Mechanic 5 (grounded):** routing spawns only where there is a way out (an enemy-free adjacent hex or an open map edge — the engine's own `exitToward`); a fully-trapped unit cannot rout, it can only surrender when overrun. Routing is brief by half-life. Its contagion is *local* (adjacency) and *gated by the receiver's own conditions* — spectators (units in good material condition) rarely catch it, exactly as Quarantelli's spectators don't.

## 6. Rout is recoverable: the Order 227 ledger

**Retrieved (snippets of an internal NKVD list, quoted across the sources):** [Wikipedia, "Order No. 227"](https://en.wikipedia.org/wiki/Order_No._227); [notevenpast.org summary](https://notevenpast.org/order-no-227-stalinist-methods-and-victory-eastern-front).

- Between **1 August and 15 October 1942, 193 blocking detachments detained 140,755 servicemen** who had left the front lines: **3,980 arrested, 1,189 shot, 2,776 sent to penal companies, 185 to penal battalions — and 131,094 (93.0%) returned to their units** on the spot.
- Stalingrad-front detail (Aug 1–Oct 15): 15,649 detained — 244 arrested, 278 shot, 218 penal companies, 42 penal battalions, rest returned.

→ **Mechanic 6 (grounded):** a routed unit that is not destroyed *returns to control* quickly — the 93% returned figure is the historical floor for "a rout ends with the unit back in hand", which the routing half-life encodes. What a rout costs is the ground and the pursuit losses, not the unit's existence. (The engine already models flight speed and pursuit; the change is that recovery is no longer waiting for suppression to fall to a threshold — it is the morale state decaying.)

## 7. Contagion is complex contagion: thresholds, not transmission

**Snippet-only (PDF is a scanned image, no text layer):** [Granovetter, "Threshold Models of Collective Behavior", *AJS* 83(6), 1978](http://snap.stanford.edu/class/cs224w-readings/granovetter78threshold.pdf) — verified bibliographically via Stanford SNAP listing and multiple summaries. Core concept (from abstract snippets): "the number or proportion of others who must make one decision before a given actor does so". His hundred-person example: with thresholds spread 0–99, everybody ends up joining; the *distribution* of thresholds, not the average disposition, determines whether a cascade happens.

**Retrieved (abstract-level via ScienceDirect topics page + UPenn chapter excerpts):** [Centola & Macy, "Complex Contagions and the Weakness of Long Ties", *AJS* 113(3), 2007](https://pdodds.w3.uvm.edu/research/papers/others/2007/centola2007ua.pdf): "For a complex contagion, a path between A and B requires multiple ties — a wide bridge"; complex contagions "require social affirmation or reinforcement from multiple sources".

→ **Mechanic 7 (grounded):** morale states spread as *complex* contagion: a single exposed neighbour is usually not enough; the probability is small, scaled by the number of affected neighbours, and — per Quarantelli's spectators and Granovetter's thresholds — gated by the receiving unit's *own* threshold (its material conditions: losses, isolation, contact, recent defeat). One routing neighbour visible in the next hex raises the receiver's hazard; it does not force anything.

## 8. Half-life ordering and the spread of routs up a line

The brief's ordering — routing shortest, high morale medium, low morale longest — is supported obliquely:

- Routing short: Quarantelli (episodes "of short duration"; handfuls of persons); Order 227 (93% turned around immediately at the point of detention).
- Combat-exhaustion recovery medium-to-fast under forward treatment: 85% RTD within three days (Wikipedia combat stress reaction, retrieved); Hanson 30–70%; PIE 22%→60%.
- Low morale persisting longest: the RAND monograph's PTSD-vs-RTD distinction (stress casualties return; the *chronic* casualties do not); Beebe & Appel's "emotional lifespan" of **80–90 days of combat** (snippet via [RAND](https://www.rand.org/content/dam/rand/pubs/monographs/2005/RAND_MG191.pdf) citing Beebe & Appel 1958; other studies range 30–250 days) is the deep-timescale analogue — within a 4–6 hour scenario, the residue of demoralization should be the slowest-decaying state.
- High morale decaying on the scale of hours: no direct measurement retrieved; the euphoria-after-victory trope is design. Kept as TUNE with the ordering stated and no fake source.

Mass surrender as the end state of collapse: Vyazma-Bryansk October 1941, German claim of **663,000 prisoners** (retrieved snippets, Wikipedia "Vyazma-Bryansk pocket" family) — surrender at scale happens to *encircled* armies, which supports: surrender only when overrun in place with no enemy-free hex and no map edge, per the user's pin on POWs (captured = destroyed for M0; the catch condition is the enemy fully moving into the hex while the unit is routing and cannot outpace pursuit).

---

## 9. Findings → mechanics map (what ships, and on what evidence)

| # | Finding (source) | Mechanic in the engine |
|---|---|---|
| 1 | Fear universal, incapacitation episodic minority (Stouffer 65/42/23; Dollard 74/85, 6%/5%/<1%) | Nominal is the default; morale states are rare overlays; spawn rates, not intensities, carry the calibration |
| 2 | Primary group sustains resistance; isolation is the collapse condition (Shils-Janowitz via MacCoun-Hix; Stouffer 14%/39% counterweight) | Friendly adjacency (flank support) cuts bad-morale hazards; isolation raises them |
| 3 | CSR tracks intensity, 15–30% of wounded; 86:100 worst-battalion ratio; intensity-ranked table (RAND MG191) | Contact + casualty share + recent lost engagement = hazard drivers; events capped relative to attrition |
| 4 | ~40% casualties the average breakpoint, with huge spread (Dupuy) | Routing hazard multiplies steeply past `routLossSharePct` (TUNE, 40) |
| 5 | Panic needs escape hope; trapped units don't panic (Quarantelli) | Routing spawns only with a way out (`exitToward` non-null); trapped routing units surrender on overrun |
| 6 | 93% of detained returners (Order 227) | Routing half-life short; recovery returns control without waiting for suppression thresholds |
| 7 | Complex contagion: multiple sources, receiver thresholds (Granovetter; Centola-Macy; Quarantelli spectators) | Contagion probability small, scaled by affected neighbours, gated by receiver's material conditions |
| 8 | Stress casualties RTD in days (85%/3d; PIE 22–60%) | High-morale and low-morale half-lives on hour scales; low longest (chronic residue) |
| 9 | Encirclement = mass surrender (Vyazma-Bryansk 663k) | Surrender when routing + overrun + no way out; captured = destroyed for M0 (POW system pinned) |

## 10. Tunable values (all TUNE; candidates kept per A13)

| Constant | Selected | Candidates | Grounding |
|---|---|---|---|
| `highMoraleQualityPct` | +15 | +10 / +15 / +25 | No direct source for a unit-level effectiveness multiplier from morale; +15 chosen inside the noise of the PIE/cohesion performance literature (MacCoun-Hix: cohesion effects real but modest). TUNE. |
| `lowMoraleQualityPct` | −25 | −15 / −25 / −40 | Bracketed by the Stouffer 42%/23% episodic-incapacity band; a −25% persistent cut ≈ the "few times" men. TUNE. |
| `routingQualityPct` | 0 | 0 | Routing units fire with nobody (they are running); consistent with the existing yield rule it replaces. |
| `routSpawnPerContactMin` | 1/6000 | 1/3000 / 1/6000 / 1/12000 | Calibration to RAND's ceiling: even at 86 psychiatric per 100 physical, a 110-man company taking ~1 casualty/hour of contact must not rout more often than ~once per several hours. TUNE. |
| `routLossSharePct` | 40 | 30 / 40 / 50 | Dupuy 40% rule (average breakpoint, wide spread). TUNE. |
| `routHalfLifeMin` | 10 | 5 / 10 / 20 | Quarantelli (short duration) + Order 227 (93% returned at once); a company rout ends in tens of minutes, not hours. TUNE. |
| `highHalfLifeMin` | 60 | 45 / 60 / 120 | Hours-scale victory euphoria; no direct source — design, ordered between rout and low. TUNE. |
| `lowHalfLifeMin` | 180 | 120 / 180 / 360 | The chronic residue; RTD-in-days literature read as the *tail*; longest of the three by the brief's ordering and the PTSD/chronic split in RAND. TUNE. |
| `contagionPerMinPerSource` | 1/9000 | 1/6000 / 1/9000 / 1/18000 | Complex contagion: small per-source probability, needing reinforcement (Granovetter, Centola-Macy); scaled further by the receiver's conditions. TUNE. |
| `contagionIsolationMultX2` | ×3 | ×2 / ×3 | Isolation as the Shils-Janowitz collapse condition; magnitude is design. TUNE. |
| `surrenderOnOverrun` | true | true | User's pinned rule; Vyazma-Bryansk for scale. |

## 11. What is deliberately NOT grounded (design, labelled)

- The exact contagion probabilities and half-lives (the ordering is grounded; the numbers are calibration).
- The victory/defeat spawn event itself ("winning a battle" currently = winning an engagement in the hex, i.e. the enemy yielded or was destroyed while this unit was in contact). The *asymmetry* (defeat spawns low morale more readily than victory spawns high) is designed from the loss-of-nerve historiography, not measured.
- Future spawners (rations, rotation, mail, propaganda factory) are named hooks only, per the brief; the radio-broadcast channel has real historiography behind it (Barber IV 2019, *World Politics* — [identified](https://www.cambridge.org/core/journals/world-politics/article/propaganda-and-combat-motivation-radio-broadcasts-and-german-soldiers-performance-in-world-war-ii/52F5A6F6E9909C5BEF825C7494AB6AA4), not retrieved) and enters the engine when those systems exist.

## 12. Source register

| Source | Access | URL |
|---|---|---|
| Stouffer et al., *The American Soldier* v2 (1949) | retrieved | https://gwern.net/doc/psychology/1949-stouffer-theamericansoldier-v2-combatanditsaftermath.pdf |
| MacCoun & Hix, "Unit Cohesion and Military Performance" | retrieved | https://www.law.berkeley.edu/archive/files/csls/Unit_Cohesion_and_Military_Performance_Ch5_MacCoun_Hix.pdf |
| Shils & Janowitz (1948) | identified-blocked (quoted via MacCoun-Hix) | https://www.jstor.org/stable/2745268 |
| RAND MG-191 *Steeling the Mind* (2005) | retrieved | https://www.rand.org/content/dam/rand/pubs/monographs/2005/RAND_MG191.pdf |
| Quarantelli, *The Sociology of Panic* (2001) | retrieved | https://udspace.udel.edu/server/api/core/bitstreams/981d657d-b864-42e7-ae35-f0b7a969fe85/content |
| Granovetter, Threshold Models (1978) | snippet-only (scanned PDF) | http://snap.stanford.edu/class/cs224w-readings/granovetter78threshold.pdf |
| Centola & Macy, Complex Contagions (2007) | snippet-only (PDF) | https://pdodds.w3.uvm.edu/research/papers/others/2007/centola2007ua.pdf |
| Dupuy Institute, "The 40% Rule" / breakpoints | snippet-only (bot-gated) | https://dupuyinstitute.org/2024/03/26/the-40-rule/ |
| Wikipedia, "Rout" | retrieved (citation-poor, flagged) | https://en.wikipedia.org/wiki/Rout |
| Wikipedia, "Order No. 227" | retrieved (snippets of NKVD list) | https://en.wikipedia.org/wiki/Order_No._227 |
| Dollard, *Fear in Battle* (1943) | snippet-only (page bot-gated) | https://kensingtons.org.uk/understanding-fear-in-battle-john-dollards-groundbreaking-study-on-combat-psychology |
| Wikipedia, "Combat stress reaction" | retrieved | https://en.wikipedia.org/wiki/Combat_stress_reaction |
| Pols (2007), Tunisia neuropsychiatric share | retrieved via search (PMC) | https://pmc.ncbi.nlm.nih.gov/articles/PMC2089086 |
| Barber IV (2019), radio propaganda | identified (abstract only) | https://www.cambridge.org/core/journals/world-politics/article/propaganda-and-combat-motivation-radio-broadcasts-and-german-soldiers-performance-in-world-war-ii/52F5A6F6E9909C5BEF825C7494AB6AA4 |
| Vyazma-Bryansk pocket prisoner figures | retrieved (snippets) | https://en.wikipedia.org/wiki/Battle_of_Vyazma |
