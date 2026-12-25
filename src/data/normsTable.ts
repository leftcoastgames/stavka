/**
 * NORMS TABLE v1 — STAVKA demo 1 ("The Village")
 * ============================================================
 * A13 decision implemented: researched constants are a first-class
 * data type. Every constant carries exact provenance and keeps ALL
 * candidate values when reliable sources diverge.
 *
 * Carried over from the research deliverable norms-v1.ts with three
 * differences: a registered DESIGN pseudo-source (every candidate must cite
 * a registered source), a selectionNote on each range midpoint, and no
 * tick-conversion helpers (norms-v1.ts converted with floats per tick; the
 * engine converts inside each process with the dt it is given).
 *
 * STATUS LEGEND
 *   'primary'  — figure comes from a period document/regulation (1941-45 era)
 *                or the official vendor table (H3). Full text was retrieved.
 *   'secondary'— modern published book/museum figure. Text retrieved.
 *   'snippet'  — figure visible only in a search-result snippet or quoted
 *                summary; the page itself could not be fetched from this
 *                network. Candidate value recorded, flagged for re-verification.
 *   'derived'  — arithmetic from one or more sourced values (derivation shown
 *                in norms-research-dossier.md).
 *   'design'   — no reliable source found yet. Calibration knob. Must be
 *                marked TUNE in balance discussions.
 *
 * UNITS: physical units (per hour / per day / per man-day). The runtime
 * converts them inside each process (see norms.ts). Never bake tick sizes
 * into stored constants (A3: any tick size must work).
 */

// ---------- provenance registry ----------

export interface SourceRef {
  id: string;
  title: string;
  locator?: string;      // page / chapter / paragraph
  url?: string;
  access: 'retrieved' | 'snippet-only' | 'identified-blocked';
  reliability: 'primary' | 'secondary' | 'tertiary';
}

export const SOURCES: SourceRef[] = [
  // --- pseudo-source for unsourced calibration knobs (added for M0; the researched
  //     table already pointed at 'DESIGN' without registering it) ---
  { id: 'DESIGN', title: 'No source captured. Calibration knob chosen by design reasoning; TUNE.', access: 'identified-blocked', reliability: 'tertiary' },

  // --- movement doctrine ---
  { id: 'BU42', title: 'Боевой устав пехоты Красной Армии, ч.2 (батальон/рота), гл.18 «Марш полка»', locator: 'п. 816-818, 836, 839-840', url: 'http://militera.lib.ru/regulations/russr/1942_bup/18.html', access: 'retrieved', reliability: 'primary' },
  { id: 'PU39', title: 'Полевой устав РККА (ПУ-39), зимние условия марша', url: 'http://vikdozor.ru/Documents/polevoy_ustav_rkka_pu_39_hotlib_net.pdf', access: 'snippet-only', reliability: 'primary' },

  // --- ammunition expenditure ---
  { id: 'GAU1977_T2', title: '«Артиллерийское снабжение в Великой Отечественной войне 1941-45 гг.» ГАУ, т.1, с.166-167 — нормы расхода на день напряженного боя (1933/1938/1941), компиляция И.И. Ивлева', url: 'https://www.soldat.ru/doc/mobilization/mob/table02.html', access: 'retrieved', reliability: 'primary' },
  { id: 'GAU1977_T1', title: '«Артиллерийское снабжение…» — нормы 1928/1930 гг.', url: 'https://www.soldat.ru/doc/mobilization/mob/table01.html', access: 'retrieved', reliability: 'primary' },
  { id: 'GAU1977_T3', title: '«Артиллерийское снабжение…» — нормы живучести стволов 1937 г.', url: 'https://www.soldat.ru/doc/mobilization/mob/table03.html', access: 'retrieved', reliability: 'primary' },
  { id: 'NVO_KURSK', title: 'НВО: расход боекомплектов в оборонительной фазе Курской дуги (контекст фактического расхода)', url: 'https://nvo.ng.ru/history/2003-10-24/5_proletariat.html', access: 'retrieved', reliability: 'secondary' },
  { id: 'ISAEV_1942', title: 'Исаев А.: таблица расхода боеприпасов КА и вермахта за 1942 г. (пост ru-artillery)', url: 'https://ru-artillery.livejournal.com/439819.html', access: 'identified-blocked', reliability: 'secondary' },

  // --- weapons ---
  { id: 'WIKI_DP', title: 'en.wikipedia: DP machine gun (cyclic 550 rpm; combat rate 80 rpm; effective 800 m; 47-round pan; 11.5 kg loaded)', url: 'https://en.wikipedia.org/wiki/DP_machine_gun', access: 'retrieved', reliability: 'tertiary' },
  { id: 'MUSEUM_DP', title: 'um.mos.ru: экспозиция ДП — «скорострельность 80 выстр./мин, в диске 47 патронов, расчет — два человека»', url: 'https://um.mos.ru/exhibits/zal-3-7-62-mm-ruchnoy-pulemet-degtyareva-dp/', access: 'snippet-only', reliability: 'secondary' },
  { id: 'VICTORY_DP', title: 'Музей Победы: «в бою пулемет обслуживают два бойца — наводчик и помощник наводчика»', url: 'https://victorymuseum.ru/electronic-exhibitions/heroes-of-rear/degtarev/pulemet/', access: 'snippet-only', reliability: 'secondary' },
  { id: 'WIKI_MOSIN', title: 'en.wikipedia: Mosin-Nagant (effective 500 m; 850 m optical; 5-round clips; 4 kg)', url: 'https://en.wikipedia.org/wiki/Mosin%E2%80%93Nagant', access: 'retrieved', reliability: 'tertiary' },
  { id: 'WIKI_PPSH', title: 'en.wikipedia: PPSh-41 (cyclic 1250 rpm; 71-round drum / 35-round box; effective 150-200 m, two divergent sources)', url: 'https://en.wikipedia.org/wiki/PPSh-41', access: 'retrieved', reliability: 'tertiary' },

  // --- combat outcomes ---
  { id: 'DUPUY_VERITIES', title: 'Dupuy Institute blog, «Dupuy\'s Verities»: "Average World War II division engagement casualty rates were 1-3% a day"', url: 'https://dupuyinstitute.dreamhosters.com/category/dupuys-verities', access: 'snippet-only', reliability: 'secondary' },
  { id: 'DUPUY_JSTOR', title: 'Dupuy T.N., "The Quantified Judgment Model and German Combat Effectiveness", JSTOR 1988011 (1986): German ~2.5%/day vs Allied ~2.0%/day example (250/10,000 vs 400/20,000 casualties in a day)', url: 'https://www.jstor.org/stable/1988011', access: 'snippet-only', reliability: 'secondary' },
  { id: 'DUPUY_QJM_TAG', title: 'Dupuy Institute blog, QJM tag: defender maximum percent casualties 21.6% a day at force strength < 2,000', url: 'https://dupuyinstitute.org/tag/quantified-judgement-model-qjm', access: 'snippet-only', reliability: 'secondary' },
  { id: 'DUPUY_40RULE', title: 'Dupuy Institute blog, "The 40% Rule": unit-in-effectiveness breakpoint rule of thumb at 40% casualties', url: 'https://dupuyinstitute.org/2024/03/26/the-40-rule', access: 'snippet-only', reliability: 'secondary' },
  { id: 'R7_ROUNDS', title: 'russian7.ru: rounds-per-hit/kill series (WW2 10,000-50,000 per hit; Korea 50,000 per kill; contested folklore — context only)', url: 'https://russian7.ru/post/skolko-patronov-na-voyne-ukhodit-na', access: 'retrieved', reliability: 'tertiary' },

  // --- suppression ---
  { id: 'HUGGINS', title: 'Huggins A.L., "A simplified model for the suppressive effects of small arms fire", Naval Postgraduate School thesis', url: 'https://core.ac.uk/download/pdf/36709133.pdf', access: 'identified-blocked', reliability: 'secondary' },
  { id: 'VIET_SUPPRESS', title: 'US Vietnam-era small-arms suppression study (findings: suppression rises with louder weapons, closer & more numerous rounds, audio+visual combination)', url: 'https://www.scribd.com/document/105385466/Vietnam-Stury-on-Suppressing-Fire', access: 'identified-blocked', reliability: 'secondary' },

  // --- rations & water ---
  { id: 'NKO312', title: 'Приказ НКО СССР № 312 от 22.09.1941 «Нормы продовольственного снабжения Красной Армии» (публ. «Русский архив», т.13(2-3))', url: 'https://meganorm.ru/mega_doc/norm/normy/5/normy_prodovolstvennogo_snabzheniya_krasnoy_armii_vvedeny.html', access: 'retrieved', reliability: 'primary' },
  { id: 'KCAL3450', title: 'Роспотребнадзор (публикация via valdayadm.gosuslugi.ru) + history.ru: «в боевых частях — не менее 3450 ккал; караульные/тыловые на 600-800 ккал меньше»', url: 'https://valdayadm.gosuslugi.ru/dlya-zhiteley/poleznye-materialy/rospotrebnadzor/novosti_1411.html', access: 'snippet-only', reliability: 'secondary' },
  { id: 'WATER_HYGIENE', title: 'Военная гигиена (учебные материалы): минимальная норма воды при активной деятельности 5,5-9,0 л/сутки', url: 'https://studfile.net/preview/3832569/page:17/', access: 'snippet-only', reliability: 'secondary' },
  { id: 'WATER_KP', title: 'КП: норма запаса воды на марше «не менее 10 литров воды в сутки» (нормы запаса, не питьевой расход)', url: 'https://www.kp.ru/online/news/704660/', access: 'snippet-only', reliability: 'tertiary' },

  // --- sleep / fatigue ---
  { id: 'SLEEP_18ABC', title: '18th Airborne Corps memo (via Military Times/Yahoo): минимум 4 часа непрерывного сна в сутки', url: 'https://www.yahoo.com/news/18th-airborne-orders-soldiers-staff-144543767.html', access: 'snippet-only', reliability: 'secondary' },
  { id: 'SLEEP_GUIDE', title: 'Special Operations Sleep Management Guide: в боевых фазах реально доступно 4-5 часов непрерывного сна в сутки', url: 'https://www.scribd.com/document/36188598/Sleep-Management-User-s-Guide', access: 'identified-blocked', reliability: 'secondary' },

  // --- space ---
  { id: 'H3_TABLE', title: 'H3 official resolution table (avg edge length & area, resolutions 5-12)', url: 'https://h3geo.org/docs/core-library/restable', access: 'retrieved', reliability: 'primary' },

  // --- TO&E ---
  { id: 'ISAEV_COMPANY', title: 'Исаев А. «Антисуворов» (фрагмент): стрелковое оружие пехотной роты — 132 винтовки, 47 пистолетов, 16 ПП, 12 ручных пулеметов; штат 4/400 апреля 1941 г. — 1204 ПП в дивизии', url: 'https://www.kpopov.ru/books/isaev_2.htm', access: 'retrieved', reliability: 'secondary' },

  // --- TM 30-430 (attempted, blocked) ---
  { id: 'TM430', title: 'TM 30-430 Handbook on USSR Military Forces, Ch. VII Logistics (march columns, rations, signal) — Cloudflare-gated', url: 'https://digitalcommons.unl.edu/cgi/viewcontent.cgi?article=1027&context=dodmilintel', access: 'identified-blocked', reliability: 'primary' },
];

// ---------- constants ----------

export interface Candidate { value: number; sourceId: string; note?: string; }

export interface NormConstant {
  id: string;
  dimension: string;
  usedBy: string;
  status: 'primary' | 'secondary' | 'snippet' | 'derived' | 'design';
  candidates: Candidate[];
  selected: number;
  selectionNote?: string;
}

export const CONSTANTS: NormConstant[] = [
  // ===== movement (BU-42 ch.18 — retrieved primary) =====
  { id: 'INF_MARCH_DAY_KMH', dimension: 'km/h', usedBy: 'movement/march', status: 'primary',
    candidates: [{ value: 4, sourceId: 'BU42', note: 'п. 816: «Средняя скорость движения пехоты днем — 4 км в час»' }],
    selected: 4 },
  { id: 'INF_MARCH_LIGHTENED_KMH', dimension: 'km/h', usedBy: 'movement/march', status: 'primary',
    candidates: [{ value: 5, sourceId: 'BU42', note: 'п. 816: «при облегчении нагрузки бойцов — 5 км в час»' }],
    selected: 5 },
  { id: 'WINTER_PACKED_SNOW_KMH', dimension: 'km/h', usedBy: 'movement/season', status: 'primary',
    candidates: [{ value: 3, sourceId: 'BU42', note: 'п. 836: накатанные дороги без лыж, зима' }, { value: 4, sourceId: 'BU42' }],
    selected: 3.5, selectionNote: 'range midpoint of п.836 (3-4)' },
  { id: 'SKI_UNIT_KMH', dimension: 'km/h', usedBy: 'movement/season', status: 'primary',
    candidates: [{ value: 4, sourceId: 'BU42', note: 'п. 836: лыжные батальоны 4-5' }, { value: 5, sourceId: 'BU42' }],
    selected: 4.5, selectionNote: 'range midpoint of п.836 (4-5)' },
  { id: 'SKI_RECON_KMH', dimension: 'km/h', usedBy: 'movement/season', status: 'primary',
    candidates: [{ value: 5, sourceId: 'BU42', note: 'п. 836: мелкие группы разведчиков-лыжников 5-6' }, { value: 6, sourceId: 'BU42' }],
    selected: 5.5, selectionNote: 'range midpoint of п.836 (5-6)' },
  { id: 'DEEP_SNOW_NO_SKIS_KMH', dimension: 'km/h', usedBy: 'movement/season', status: 'snippet',
    candidates: [{ value: 1.5, sourceId: 'PU39', note: 'снежный покров свыше 30 см' }, { value: 2, sourceId: 'PU39' }],
    selected: 1.75, selectionNote: 'range midpoint of PU-39 (1.5-2)' },
  { id: 'MOUNTAIN_ROAD_KMH', dimension: 'km/h', usedBy: 'movement/terrain', status: 'primary',
    candidates: [{ value: 2, sourceId: 'BU42', note: 'колесные дороги с крутизной до 10°' }, { value: 3, sourceId: 'BU42' }],
    selected: 2.5, selectionNote: 'range midpoint of BU-42 (2-3)' },
  { id: 'DAILY_TRANSITION_NORMAL_KM', dimension: 'km/day', usedBy: 'movement/march', status: 'primary',
    candidates: [{ value: 30, sourceId: 'BU42', note: 'п. 817: нормальный суточный переход — 30 км' }],
    selected: 30 },
  { id: 'DAILY_TRANSITION_FORCED_KM', dimension: 'km/day', usedBy: 'movement/march', status: 'primary',
    candidates: [{ value: 40, sourceId: 'BU42', note: 'п. 817: форсированный 40-45 км (с привалом 4 ч)' }, { value: 45, sourceId: 'BU42' }],
    selected: 42.5, selectionNote: 'range midpoint of п.817 (40-45)' },
  { id: 'MOVEMENT_HOURS_NORMAL_DAY', dimension: 'h/day', usedBy: 'movement/fatigue', status: 'primary',
    candidates: [{ value: 7, sourceId: 'BU42', note: 'п. 817: 7-8 часов движения' }, { value: 8, sourceId: 'BU42' }],
    selected: 7.5, selectionNote: 'range midpoint of п.817 (7-8)' },
  { id: 'MOVEMENT_HOURS_FORCED_DAY', dimension: 'h/day', usedBy: 'movement/fatigue', status: 'primary',
    candidates: [{ value: 10, sourceId: 'BU42', note: 'п. 817: 10-12 часов' }, { value: 12, sourceId: 'BU42' }],
    selected: 11, selectionNote: 'range midpoint of п.817 (10-12)' },
  { id: 'HALT_SMALL_MIN_PER_50MIN', dimension: 'min', usedBy: 'movement/march', status: 'primary',
    candidates: [{ value: 10, sourceId: 'BU42', note: 'п. 818: малые привалы — 10 мин после 50 мин движения' }],
    selected: 10 },
  { id: 'HALT_LARGE_H', dimension: 'h', usedBy: 'movement/march', status: 'primary',
    candidates: [{ value: 3, sourceId: 'BU42', note: 'п. 818: большие привалы — 3 часа' }],
    selected: 3 },
  { id: 'DAYREST_INTERVAL_NORMAL_DAYS', dimension: 'days', usedBy: 'movement/fatigue', status: 'primary',
    candidates: [{ value: 3, sourceId: 'BU42', note: 'п. 818: дневки через 3-4 суток' }, { value: 4, sourceId: 'BU42' }],
    selected: 3.5, selectionNote: 'range midpoint of п.818 (3-4)' },
  { id: 'DAYREST_INTERVAL_FORCED_DAYS', dimension: 'days', usedBy: 'movement/fatigue', status: 'primary',
    candidates: [{ value: 2, sourceId: 'BU42', note: 'п. 818: при форсированных маршах — через 2 суток' }],
    selected: 2 },

  // ===== orders (A8: fixed speed from map edge) =====
  { id: 'ORDER_SPEED_FOOT_KMH', dimension: 'km/h', usedBy: 'command/latency', status: 'derived',
    candidates: [{ value: 4, sourceId: 'BU42', note: 'runner assumed to move at п.816 day march speed' }],
    selected: 4, selectionNote: 'orders travel at foot-march speed; motorized variant below' },
  { id: 'ORDER_SPEED_MOTORIZED_KMH', dimension: 'km/h', usedBy: 'command/latency', status: 'design',
    candidates: [{ value: 20, sourceId: 'DESIGN', note: 'motorcycle courier; no period figure captured yet' }],
    selected: 20 },

  // ===== ammunition expenditure (GAU 1977 via soldat.ru — retrieved primary) =====
  { id: 'RIFLE_ROUNDS_PER_INTENSE_DAY', dimension: 'rounds/weapon/day', usedBy: 'combat/ammo', status: 'primary',
    candidates: [
      { value: 12, sourceId: 'GAU1977_T1', note: 'нормы 1928 г. (активная винтовка)' },
      { value: 40, sourceId: 'GAU1977_T2', note: 'нормы 1933 г.' },
      { value: 30, sourceId: 'GAU1977_T2', note: 'нормы 1938 г.; wartime month columns ≈ 30-36' },
    ],
    selected: 30, selectionNote: '1938 norm — last prewar value' },
  { id: 'RIFLE_PASSIVE_ROUNDS_PER_DAY', dimension: 'rounds/weapon/day', usedBy: 'combat/ammo', status: 'primary',
    candidates: [{ value: 0.75, sourceId: 'GAU1977_T1', note: 'винтовка пассивная, 1930 г.' }],
    selected: 0.75, selectionNote: 'reference for quiet-front consumption model (D-later)' },
  { id: 'LMG_DP_ROUNDS_PER_INTENSE_DAY', dimension: 'rounds/weapon/day', usedBy: 'combat/ammo', status: 'primary',
    candidates: [
      { value: 375, sourceId: 'GAU1977_T1', note: '1928' },
      { value: 1250, sourceId: 'GAU1977_T2', note: '1933' },
      { value: 937, sourceId: 'GAU1977_T2', note: '1938; wartime ≈ 1050' },
    ],
    selected: 937 },
  { id: 'HMG_MAXIM_ROUNDS_PER_INTENSE_DAY', dimension: 'rounds/weapon/day', usedBy: 'combat/ammo', status: 'primary',
    candidates: [
      { value: 750, sourceId: 'GAU1977_T1', note: '1928' },
      { value: 2500, sourceId: 'GAU1977_T2', note: '1933' },
      { value: 1875, sourceId: 'GAU1977_T2', note: '1938; wartime ≈ 2100' },
    ],
    selected: 1875 },
  { id: 'SMG_PPSH_ROUNDS_PER_INTENSE_DAY', dimension: 'rounds/weapon/day', usedBy: 'combat/ammo', status: 'design',
    candidates: [{ value: 500, sourceId: 'DESIGN', note: 'no prewar norm found (SMGs absent from 1928-1938 tables); awaiting ISAEV_1942 transcription' }],
    selected: 500, selectionNote: 'TUNE — placeholder pending archival data' },

  // ===== carried loads =====
  { id: 'RIFLE_CARRIED_ROUNDS', dimension: 'rounds', usedBy: 'supply/carried', status: 'snippet',
    candidates: [{ value: 120, sourceId: 'DESIGN', note: 'standard 1941 figure, widely cited; direct period source not yet captured' }],
    selected: 120, selectionNote: 'consistency: 120/30 = 4 intense-battle days under 1938 norm' },
  { id: 'DP_GUNNER_CARRIED_DISCS', dimension: 'discs', usedBy: 'supply/carried', status: 'design',
    candidates: [{ value: 6, sourceId: 'DESIGN', note: 'reenactor literature; livinghistory thread inconclusive' }],
    selected: 6, selectionNote: '6×47 = 282 rounds ≈ 3 contact-hours of intense battle' },
  { id: 'PPSH_CARRIED_DRUMS', dimension: 'drums', usedBy: 'supply/carried', status: 'design',
    candidates: [{ value: 3, sourceId: 'DESIGN', note: 'commonly cited; direct source pending' }],
    selected: 3, selectionNote: '3×71 = 213 rounds' },

  // ===== weapon reference data =====
  { id: 'MOSIN_EFFECTIVE_RANGE_M', dimension: 'm', usedBy: 'combat/reference', status: 'secondary',
    candidates: [{ value: 500, sourceId: 'WIKI_MOSIN' }, { value: 850, sourceId: 'WIKI_MOSIN', note: 'with optical sight' }],
    selected: 500 },
  { id: 'MOSIN_SUSTAINED_RPM', dimension: 'rounds/min', usedBy: 'combat/reference', status: 'design',
    candidates: [{ value: 10, sourceId: 'DESIGN', note: 'bolt-action derivation; no stated figure found' }],
    selected: 10 },
  { id: 'DP_CYCLIC_RPM', dimension: 'rounds/min', usedBy: 'combat/reference', status: 'secondary',
    candidates: [{ value: 550, sourceId: 'WIKI_DP' }], selected: 550 },
  { id: 'DP_COMBAT_RPM', dimension: 'rounds/min', usedBy: 'combat/reference', status: 'secondary',
    candidates: [{ value: 80, sourceId: 'WIKI_DP' }, { value: 80, sourceId: 'MUSEUM_DP', note: '«скорострельность ДП — 80 выстрелов в минуту»' }],
    selected: 80, selectionNote: 'two independent sources agree — the practical rate is the norm the factory consumes' },
  { id: 'DP_EFFECTIVE_RANGE_M', dimension: 'm', usedBy: 'combat/reference', status: 'secondary',
    candidates: [{ value: 800, sourceId: 'WIKI_DP' }], selected: 800 },
  { id: 'DP_PAN_ROUNDS', dimension: 'rounds', usedBy: 'supply/carried', status: 'secondary',
    candidates: [{ value: 47, sourceId: 'WIKI_DP' }, { value: 47, sourceId: 'MUSEUM_DP' }], selected: 47 },
  { id: 'DP_CREW_MEN', dimension: 'men', usedBy: 'oob/TO&E', status: 'secondary',
    candidates: [{ value: 2, sourceId: 'VICTORY_DP' }, { value: 2, sourceId: 'MUSEUM_DP' }], selected: 2 },
  { id: 'PPSH_CYCLIC_RPM', dimension: 'rounds/min', usedBy: 'combat/reference', status: 'secondary',
    candidates: [{ value: 1250, sourceId: 'WIKI_PPSH', note: 'Forgotten Weapons test' }], selected: 1250 },
  { id: 'PPSH_EFFECTIVE_RANGE_M', dimension: 'm', usedBy: 'combat/reference', status: 'secondary',
    candidates: [{ value: 150, sourceId: 'WIKI_PPSH', note: 'Edwards, The Korean War' }, { value: 200, sourceId: 'WIKI_PPSH', note: 'Taylor, World War II: Weapons' }],
    selected: 200, selectionNote: 'sources diverge — both kept (A13)' },

  // ===== combat outcomes =====
  { id: 'WWII_DIV_ENGAGEMENT_CASUALTIES_PCT_DAY', dimension: '%/day', usedBy: 'combat/calibration', status: 'snippet',
    candidates: [
      { value: 1, sourceId: 'DUPUY_VERITIES', note: '"1-3% a day" lower bound' },
      { value: 2, sourceId: 'DUPUY_JSTOR', note: 'Allied example ≈ 400/20,000' },
      { value: 2.5, sourceId: 'DUPUY_JSTOR', note: 'German example ≈ 250/10,000' },
      { value: 3, sourceId: 'DUPUY_VERITIES', note: 'upper bound' },
    ],
    selected: 2, selectionNote: 'midpoint; demo-1 elements are battalion/company scale — see SMALL_UNIT ceiling' },
  { id: 'SMALL_UNIT_DEFENDER_MAX_PCT_DAY', dimension: '%/day', usedBy: 'combat/calibration', status: 'snippet',
    candidates: [{ value: 21.6, sourceId: 'DUPUY_QJM_TAG', note: 'defender maximum at force strength < 2,000' }],
    selected: 21.6 },
  { id: 'BREAKPOINT_RULE_PCT_LOSSES', dimension: '%', usedBy: 'combat/break', status: 'snippet',
    candidates: [{ value: 40, sourceId: 'DUPUY_40RULE', note: 'rule of thumb; demo uses effectiveness→zero instead — this is the cross-check anchor' }],
    selected: 40 },
  { id: 'CONTACT_HOURS_PER_INTENSE_DAY', dimension: 'h/day', usedBy: 'combat/calibration', status: 'design',
    candidates: [{ value: 8, sourceId: 'DESIGN' }, { value: 10, sourceId: 'DESIGN' }, { value: 12, sourceId: 'DESIGN' }],
    selected: 10, selectionNote: 'THE calibration knob: converts %/day rates into per-labor-hour rates' },
  { id: 'ROUNDS_PER_HIT_WW2_CONTEXT', dimension: 'rounds/hit', usedBy: 'combat/calibration', status: 'snippet',
    candidates: [{ value: 10000, sourceId: 'R7_ROUNDS' }, { value: 50000, sourceId: 'R7_ROUNDS', note: 'wide band; includes suppressive expenditure' }],
    selected: 10000, selectionNote: 'context only — consistent with GAU norms and low aimed-fire lethality' },

  // ===== suppression (weakest area — all design) =====
  { id: 'SUPPRESSION_ACCRUAL_PER_UNIT_FIRE', dimension: 'unitless', usedBy: 'combat/suppression', status: 'design',
    candidates: [{ value: 0, sourceId: 'DESIGN', note: 'structure: accrual ∝ volume of fire × proximity; no fetched quantitative study' }],
    selected: 0, selectionNote: 'HUGGINS + VIET_SUPPRESS identified but blocked; TUNE' },
  { id: 'SUPPRESSION_DECAY_HALFLIFE_H', dimension: 'h', usedBy: 'combat/suppression', status: 'design',
    candidates: [{ value: 1, sourceId: 'DESIGN' }], selected: 1, selectionNote: 'TUNE' },

  // ===== rations (NKO 312, 22.09.1941 — retrieved primary) =====
  { id: 'BREAD_FRONT_G_DAY', dimension: 'g/man-day', usedBy: 'supply/rations', status: 'primary',
    candidates: [{ value: 900, sourceId: 'NKO312', note: 'фронтовые боевые части, зима (ржаной+пшеничный; winter figure confirmed by 3 sources)' }, { value: 800, sourceId: 'NKO312', note: 'летняя норма (split rye/wheat in HTML uncertain — total verified)' }],
    selected: 900 },
  { id: 'GROATS_FRONT_G_DAY', dimension: 'g/man-day', usedBy: 'supply/rations', status: 'primary',
    candidates: [{ value: 140, sourceId: 'NKO312', note: 'front' }, { value: 120, sourceId: 'NKO312', note: 'rear units' }, { value: 100, sourceId: 'NKO312', note: 'construction battalions' }],
    selected: 140 },
  { id: 'MEAT_FRONT_G_DAY', dimension: 'g/man-day', usedBy: 'supply/rations', status: 'primary',
    candidates: [{ value: 150, sourceId: 'NKO312', note: 'front' }, { value: 120, sourceId: 'NKO312', note: 'rear' }, { value: 350, sourceId: 'NKO312', note: 'special ration' }],
    selected: 150 },
  { id: 'FISH_FRONT_G_DAY', dimension: 'g/man-day', usedBy: 'supply/rations', status: 'primary',
    candidates: [{ value: 100, sourceId: 'NKO312' }], selected: 100 },
  { id: 'SUGAR_FRONT_G_DAY', dimension: 'g/man-day', usedBy: 'supply/rations', status: 'primary',
    candidates: [{ value: 35, sourceId: 'NKO312' }], selected: 35 },
  { id: 'MAKHORKA_G_DAY', dimension: 'g/man-day', usedBy: 'supply/rations', status: 'primary',
    candidates: [{ value: 20, sourceId: 'NKO312' }], selected: 20 },
  { id: 'FRONT_RATION_KCAL_MIN', dimension: 'kcal/man-day', usedBy: 'supply/rations', status: 'snippet',
    candidates: [{ value: 3450, sourceId: 'KCAL3450' }, { value: 4500, sourceId: 'DESIGN', note: 'VK claim of higher front ration — unverified, divergent' }],
    selected: 3450, selectionNote: 'Rospotrebnadzor-published figure; garrison norms 600-800 kcal lower (same source)' },

  // ===== water =====
  { id: 'WATER_DRINKING_L_DAY', dimension: 'L/man-day', usedBy: 'supply/water', status: 'design',
    candidates: [
      { value: 5.5, sourceId: 'WATER_HYGIENE', note: 'минимальная при активной деятельности (incl. all uses)' },
      { value: 9, sourceId: 'WATER_HYGIENE' },
      { value: 10, sourceId: 'WATER_KP', note: 'норма ЗАПАСА воды на марш, not consumption' },
    ],
    selected: 4, selectionNote: 'design: 2-4 L drinking base; hygiene sources run higher (5.5-9) — divergence flagged, TUNE' },

  // ===== sleep / fatigue =====
  { id: 'SLEEP_MIN_H_PER_24', dimension: 'h/day', usedBy: 'fatigue/recovery', status: 'snippet',
    candidates: [{ value: 4, sourceId: 'SLEEP_18ABC' }, { value: 5, sourceId: 'SLEEP_GUIDE' }],
    selected: 4.5, selectionNote: 'modern doctrine anchors; demo fatigue model calibrated so BU-42 30 km/day is sustainable, 40-45 km forced accumulates fatigue' },
  { id: 'FATIGUE_ACCRUAL_RATE', dimension: 'unitless/h-marching', usedBy: 'fatigue/model', status: 'design',
    candidates: [{ value: 0.1, sourceId: 'DESIGN' }], selected: 0.1, selectionNote: 'TUNE — derived model target: normal day ≈ neutral, forced day ≈ +debt' },

  // ===== space =====
  { id: 'HEX_EDGE_DEMO_M', dimension: 'm', usedBy: 'map/grid', status: 'design',
    candidates: [{ value: 250, sourceId: 'DESIGN', note: 'between H3 res 8 (531 m, 0.737 km²) and res 9 (201 m, 0.105 km²); 2×2 km demo map ≈ 25 hexes' }],
    selected: 250 },
];

// ---------- H3 reference (from H3_TABLE, retrieved) ----------

export const H3_RESOLUTIONS = [
  { res: 7, edgeKm: 1.406475763, areaKm2: 5.161293360 },
  { res: 8, edgeKm: 0.531414010, areaKm2: 0.737327598 },
  { res: 9, edgeKm: 0.200786148, areaKm2: 0.105332513 },
  { res: 10, edgeKm: 0.075863783, areaKm2: 0.015047502 },
];
