# Norms Research Dossier — v1 (demo 1 "The Village")

Date: 2026-12-24. Companion data file: `norms-v1.ts` (typed constants with provenance).
Method: web research from this sandbox; every source either retrieved in full (access: **retrieved**) or captured only via search snippets / blocked (access: **snippet-only** / **identified-blocked**). No number enters the table without a named source and an access flag. Where sources diverge, all values are kept as candidates (A13).

---

## 0. Access constraints encountered (affects what's verified)

Blocked from this network, with the intended access path for the next session:

| Source | URL | Status |
| --- | --- | --- |
| TM 30-430 Ch. VII Logistics (UNL Digital Commons) | https://digitalcommons.unl.edu/cgi/viewcontent.cgi?article=1027&context=dodmilintel | identified-blocked (Cloudflare challenge on PDF endpoint; index pages fetch fine) |
| TM 30-430 mirror on CORE | https://core.ac.uk/download/pdf/188094880.pdf | identified-blocked |
| Huggins NPS suppression thesis | https://core.ac.uk/download/pdf/36709133.pdf | identified-blocked (Calhoun NPS API attempt failed; try `calhoun.nps.edu` search in a browser session) |
| Isaev 1942 Red Army vs Wehrmacht ammo table | https://ru-artillery.livejournal.com/439819.html | identified-blocked (LiveJournal timeouts; post existence confirmed via snippet: «Расход боеприпасов КА за 1942 г. в тыс. штук… опубликован Исаевым») |
| Dupuy Institute blog (main + mirror) | https://dupuyinstitute.org/… | bot-gated / timeout; figures captured via search snippets |
| Archive.org | https://archive.org | connection refused |
| Scribd (Vietnam suppression study; SOF sleep guide) | scribd.com | blocked |

Reachable workhorses this session: `soldat.ru`, `militera.lib.ru`, `meganorm.ru`, `nvo.ng.ru`, `kpopov.ru`, `russian7.ru`, `h3geo.org`, Wikipedia (en), `digitalcommons.unl.edu` (HTML), `livinghistory.ru`.

---

## 1. Movement — Боевой устав пехоты Красной Армии 1942 (primary, retrieved)

Retrieved: [militera.lib.ru, БУ-42 ч.2, гл. 18 «Марш полка»](http://militera.lib.ru/regulations/russr/1942_bup/18.html). Verbatim extracts (translations inline):

- п. 816: «Средняя скорость движения пехоты днем — 4 км в час, при облегчении нагрузки бойцов — 5 км в час.» → day march **4 km/h**, lightened **5 km/h**.
- п. 817: «Суточный переход полка… нормальный — 7–8 часов движения или форсированным — 10–12 часов движения. Нормальный суточный переход полка — 30 км, форсированный суточный переход полка — 40–45 км (с привалом продолжительностью 4 часа).»
- п. 818: «малые привалы — 10 минут после 50 минут движения; большие привалы — 3 часа в начале второй половины перехода; дневки — через 3–4 суток, при форсированных маршах — через 2 суток.»
- п. 836 (winter): «скорость движения по накатанным дорогам без лыж 3–4 км в час, лыжных батальонов в среднем до 4–5 км в час, мелких групп разведчиков-лыжников 5–6 км в час. Суточный переход лыжных частей 30–40 км.»
- Mountains: 2–3 km/h on roads up to 10° slope; vertical rates 300–350 m/h ascent, 600–700 m/h descent.
- п. 812: «Марш следует совершать преимущественно ночью» — night-march preference; **no night speed given** (design gap, flagged).
- п. 820 mentions drinking regime and sleep as march-organization concerns (no figures).

**Internal consistency check (computed):** 30 km ÷ 4 km/h = 7.5 h marching — inside the п.817 "7–8 h" band. 42.5 km ÷ 4 km/h = 10.6 h — inside the "10–12 h" forced band. The regulation is arithmetically self-consistent, which makes it safe as the movement backbone. (`DAILY_TRANSITION_*`, `MOVEMENT_HOURS_*` derive together.)

**Winter supplement:** ПУ-39 (snippet via [vikdozor PDF](http://vikdozor.ru/Documents/polevoy_ustav_rkka_pu_39_hotlib_net.pdf)): roads without skis **1.5–2 km/h** with snow cover over 30 cm.

## 2. Ammunition expenditure — GAU 1977 vol. 1 (primary, retrieved)

Retrieved: [soldat.ru table02](https://www.soldat.ru/doc/mobilization/mob/table02.html) («Нормы расхода боеприпасов на день напряженного боя, исчисленные в период 1933-41 гг.», compiled by И.И. Ивлев; printed source: «Артиллерийское снабжение в Великой Отечественной войне 1941–45 гг.», Москва-Тула, ГАУ, 1977, т.1, с.166-167) and [table01](https://www.soldat.ru/doc/mobilization/mob/table01.html) (1928/1930 norms).

Infantry rows per weapon per day of intense battle (шт./единицу вооружения/день):

| Weapon | 1928/30 norms | 1933 norm | 1938 norm | Wartime month columns |
| --- | --- | --- | --- | --- |
| Винтовка (rifle, active) | 12 (1930) | 40 | 30 | ≈30–36 |
| Винтовка пассивная (1930) | 0.75 | — | — | — |
| Ручной пулемет (DP LMG) | 375 | 1250 | 937 | ≈1050 |
| Станковый пулемет (Maxim HMG) | 750 | 2500 | 1875 | ≈2100 |

Artillery rows (context; e.g. 45mm AT gun 60/1933, 76mm divisional gun 112/1933, 122mm howitzer 55/1933). [table03](https://www.soldat.ru/doc/mobilization/mob/table03.html) gives barrel-life norms (1937) — future wear constants. [table04](https://www.soldat.ru/doc/mobilization/mob/table04.html) annual wartime norms per gun.

**Observations recorded in the parse (need printed original to confirm column semantics):** in the wartime columns, «Годовая» = «Суточная» × 60 exactly for rifle (20×60=1200), LMG (620×60=37200), HMG (1400×60=84000) — i.e. planners appear to budget **60 intense-battle days per year per weapon**. Treat as hypothesis, not fact.

**Gaps:** no SMG (ППД/ППШ) and no mortar rows in either table — pre-SMG norms. `SMG_PPSH_ROUNDS_PER_INTENSE_DAY` is **design** (500 placeholder) pending Isaev 1942 transcription.

**Derived squad-flow arithmetic (computed, from the 1938 norms):**
- Rifleman load 120 rounds = **4.0 intense-battle days** (40 contact-hours at the 10 h knob).
- DP gunner + assistant load 6×47 = 282 rounds = **0.30 intense-battle days = 3.0 contact-hours**.
- Squad of 10 (9 rifles + 1 DP): carried total 1362 rounds; norm demand 1207 rounds/day; **DP share = 77.6%** of squad ammo flow; per-weapon rifle:DP ratio ≈ **31:1**.

This empirically validates the factory premise: the LMG is the fire factory's core and its supply line is the conveyor belt — carried ammo for the DP lasts one morning of intense contact, while riflemen burn 12% of their load.

**Context (secondary):** [nvo.ng.ru](https://nvo.ng.ru/history/2003-10-24/5_proletariat.html) — Kursk defensive phase actual expenditure: «Винтовочных патронов было израсходовано 1,2 боекомплекта, 76-мм выстрелов — 2,1 боекомплекта, а 45-мм выстрелов всех типов — 1,5 боекомплекта» — units-of-fire per operation as an expenditure yardstick.

## 3. Rations — Приказ НКО № 312, 22.09.1941 (primary, retrieved)

Retrieved: [meganorm.ru full text](https://meganorm.ru/mega_doc/norm/normy/5/normy_prodovolstvennogo_snabzheniya_krasnoy_armii_vvedeny.html) (publication source: «Русский архив. Великая Отечественная. Приказы народного комиссара обороны СССР 22 июня 1941 г. — 1942 г. Т. 13 (2-3)»).

Front-line combat units (boevye chasti) daily norm, grams: rye+wheat bread **900** (winter; summer **800** per the order's seasonal clause — the HTML split of the two bread rows is ambiguous, totals confirmed), groats **140**, meat **150**, fish **100**, sugar **35**, tea **1**, salt **30**, vegetables (row present, values in merged cells — transcribe from printed original), makhorka **20**. Rear/garrison and construction variants captured (groats 120/100, meat 120/75, etc.).

Calories: «в боевых частях бойцам полагалось не менее 3450 ккал» — Rospotrebnadzor-published article ([valdayadm.gosuslugi.ru](https://valdayadm.gosuslugi.ru/dlya-zhiteley/poleznye-materialy/rospotrebnadzor/novosti_1411.html), corroborated by history.ru) — snippet-only; a divergent VK claim of 4500 kcal for the front was seen and is recorded as a candidate but not selected. **Divergence flagged.**

Vodka row: present in period accounts for front troops in winter; NOT yet extracted from the meganorm HTML — pending transcription, not in table.

## 4. Water (divergent sources, design-selected)

- Military hygiene teaching material ([studfile](https://studfile.net/preview/3832569/page:17/), snippet): «минимальная норма потребления воды, при которой сохраняется активная деятельность, составляет от 5,5 до 9,0 [л] в сутки» — all uses included.
- [kp.ru](https://www.kp.ru/online/news/704660/) (snippet): march water-carry norm «не менее 10 литров воды в сутки» — a *reserve* norm, not consumption.
- US Army work/rest-water table (home.army.mil) — unreachable this session.

No period Red Army per-man drinking norm captured. Table selects **4 L/man-day drinking (design)** with all candidates preserved. **Open item.**

## 5. Weapons (tertiary/museum, retrieved or snippet)

| Weapon | Figure | Source(s) |
| --- | --- | --- |
| DP LMG | cyclic 550 rpm; **combat rate 80 rpm**; effective 800 m; 47-round pan; 11.5 kg loaded; barrel-overheat limit noted | [en.wikipedia DP](https://en.wikipedia.org/wiki/DP_machine_gun) (retrieved) + [um.mos.ru](https://um.mos.ru/exhibits/zal-3-7-62-mm-ruchnoy-pulemet-degtyareva-dp/) «скорострельность ДП — 80 выстрелов в минуту. В диске — 47 патронов. Расчёт пулемёта — два человека» (snippet) |
| DP crew | **2 men** («наводчик и помощник наводчика») | [Музей Победы](https://victorymuseum.ru/electronic-exhibitions/heroes-of-rear/degtarev/pulemet/) (snippet) + um.mos.ru |
| Mosin M91/30 | effective **500 m** (850 optical); 5-round clips; 4 kg | [en.wikipedia](https://en.wikipedia.org/wiki/Mosin%E2%80%93Nagant) (retrieved) |
| PPSh-41 | cyclic **1250 rpm** (Forgotten Weapons test); 71-round drum / 35-round box; effective **150 m vs 200 m** — two named sources diverge, both kept; no sustained rate stated | [en.wikipedia](https://en.wikipedia.org/wiki/PPSh-41) (retrieved) |

Gaps: Mosin & PPSh practical rates not stated anywhere retrieved → `MOSIN_SUSTAINED_RPM` (10, design), PPSh sustained (design). DP carried-disc count not confirmed (livinghistory thread inconclusive) → design 6 discs.

## 6. Combat outcome rates (secondary, snippet-level)

- [Dupuy's Verities (mirror)](https://dupuyinstitute.dreamhosters.com/category/dupuys-verities): «Average World War II division engagement casualty rates were 1–3% a day.»
- [Dupuy 1986 (JSTOR 1988011 abstract)](https://www.jstor.org/stable/1988011): example day — Germans 250/10,000 (**2.5%**) vs Allies 400/20,000 (**2.0%**); «100 Allies were inflicting 1.25 casualties per day on the Germans».
- [QJM tag](https://dupuyinstitute.org/tag/quantified-judgement-model-qjm): defender maximum **21.6% a day** at force strengths below 2,000 — the small-unit ceiling demo-1 company-scale elements can approach.
- [The 40% Rule](https://dupuyinstitute.org/2024/03/26/the-40-rule): the common "unit ineffective at 40% casualties" rule of thumb — kept as cross-check; demo 1 uses effectiveness→zero instead (A6), so this is the validation anchor, not the mechanic.
- Rounds-per-hit context ([russian7.ru](https://russian7.ru/post/skolko-patronov-na-voyne-ukhodit-na), retrieved): WW2 **10,000–50,000 rounds per hit**; Korea 50,000 per kill; widely-cited contested folklore — context only, consistent with the GAU norms and low aimed-fire lethality.

**Calibration knob:** `CONTACT_HOURS_PER_INTENSE_DAY` = 10 (design). Derived demo-1 anchors (computed): division-rate 2%/day → 600-man battalion ≈ 12 casualties/day ≈ **1.2/contact-hour**; small-unit ceiling 21.6%/day → 150-man company ≈ 32/day ≈ **3.2/contact-hour**. Demo-1 element casualty production must land between these brackets; per-labor-hour conversion helpers are exported in `norms-v1.ts`.

## 7. Suppression (no quantitative constant yet — honest gap)

Structure documented in code (accrual ∝ volume of fire × proximity; decay half-life design 1 h), but every candidate quantitative study is blocked: Huggins NPS thesis ([core.ac.uk](https://core.ac.uk/download/pdf/36709133.pdf)) and the Vietnam-era study (findings visible in snippet: suppression rises with louder weapons, closer and more numerous rounds, audio+visual combination — [scribd](https://www.scribd.com/document/105385466/Vietnam-Stury-on-Suppressing-Fire)). All suppression constants are **design/TUNE**. This is the weakest calibration area in demo 1 — declared, not hidden.

## 8. Order latency (derived from BU-42; A8)

Orders travel from the map edge at runner speed = **4 km/h** (BU-42 п. 816 day march speed — orders move with foot messengers until motorized comm nets exist). On the 2×2 km demo map: edge-to-center ≈ **30 min** (computed). Motorized variant 20 km/h = design. A cut-off element (no path to map edge through friendly/uncontested hexes) receives nothing — attempted orders show as intercepted (A8 behavior, no constant needed).

## 9. Space (H3 official, retrieved)

Official [resolution table](https://h3geo.org/docs/core-library/restable): res 7 edge 1.406 km / 5.161 km²; res 8 edge 0.531 km / 0.737 km²; res 9 edge 0.201 km / 0.105 km²; res 10 edge 0.076 km / 0.015 km². Demo 1 uses flat hexes with **250 m edge (design)** ≈ 0.162 km² — between res 8 and res 9; the 2×2 km demo map ≈ **25 hexes** (computed). H3 parent/child ratio (exactly 7:1, hex) noted for the future multi-resolution aggregation.

## 10. TO&E anchor (secondary, retrieved)

Isaev, «Антисуворов» (excerpt retrieved via [kpopov.ru](https://www.kpopov.ru/books/isaev_2.htm)): «Стрелковое оружие пехотной роты составляли 132 винтовки, 47 пистолетов, 16 пистолетов-пулеметов и 12 ручных пулеметов» — Soviet rifle company ~207 armed men with **12 DP LMGs**; shtat 4/400 (April 1941) division carried 1204 SMGs. Demo-1 elements (battalion ≈ 360, company ≈ 130-150) sized consistent with this.

## 11. Sleep / fatigue anchors (snippet-level)

18th Airborne Corps memo (via [Yahoo/Military Times](https://www.yahoo.com/news/18th-airborne-orders-soldiers-staff-144543767.html)): minimum **4 h** uninterrupted sleep per 24 h; SOF Sleep Management Guide: **4–5 h** available in combat phases. Period Soviet figure: none found — but BU-42's structure (п. 820 sleep on march; дневки every 3–4 days) gives the operational cadence. Fatigue model target (derived): normal day (30 km) ≈ neutral, forced day (40–45 km) ≈ accumulates debt, day-rest clears it.

## 12. Divergences kept as candidates (A13 in action)

| Constant | Candidates | Resolution for demo 1 |
| --- | --- | --- |
| Rifle rounds/intense day | 12 (1928) / 40 (1933) / 30 (1938) | 30 (last prewar norm); 12 is the quiet-front anchor |
| PPSh effective range | 150 vs 200 m | 200; both kept |
| Front ration kcal | 3450 vs 4500 (VK claim) | 3450 (Rospotrebnadzor-published) |
| Water L/day | 4 (design drinking) / 5.5–9 (hygiene, all uses) / 10 (march reserve) | 4; divergence flagged open |
| Division casualty rate | 1–3%/day band; 2.0/2.5 examples | 2 selected mid-band |
| Breakpoint | 40% rule vs effectiveness→zero | effectiveness→zero; 40% = cross-check |

## 13. Open items queue (next sessions)

1. Transcribe **Isaev 1942 expenditure table** (LJ — access from another network; the numbers feed SMG norms and national-scale flows).
2. Fetch **TM 30-430 Ch. VII** (UNL in a browser session; then Ch. V Tactics and Ch. IX Equipment for loads and comms speeds).
3. Fetch **Huggins thesis** via calhoun.nps.edu search → first real suppression constants.
4. Confirm **rifle 120-round load, DP 6 discs, PPSh 3 drums** from period tables (combat-load norms: «боекомплект» definitions — НКО ammo accounting tables).
5. Extract the **vegetable/vodka rows** and the exact bread split of NKO 312 from the printed original («Русский архив» т.13(2-3)).
6. Verify the **60-intense-battle-days/year** column hypothesis against the printed GAU table.
7. Cold-steel (bayonet) wound share for GPW — the ru.wikipedia «Санитарные потери» page's 4:1/3:1 ratios proved to be about other wound-type mixes; a medical-stats source («Опыт советской медицины в ВОВ», 35 vols.) is identified but not yet opened. Bayonet fallback efficiency stays design until then.
8. Night-march speed — BU-42 gives no figure; PU-36 (1936) PDF on archive.org (blocked) is the candidate source.
