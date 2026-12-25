# STAVKA tactical map symbols — research notes

Working notes of the Step 1 research pass (24 December 2026). Everything below was
read in this session unless marked "snippet" (search-result excerpt only) or "unseen"
(title or listing verified, contents not readable). Quotes are given in the original
language. Page numbers are printed book pages; "PDF p." is the page of the scanned file.

How the plates were read: I cannot view images. Each plate was cut into six
native-resolution tiles (`scripts/pdftiles.py`) and described by a vision model through
`scripts/vision.py`; the prompts are in `scripts/prompts/`. The machine readings are kept
unabridged in `transcripts/`. Captions were checked against the OCR text layer of the
scan. A reading is marked "one pass" when the model saw the plate once; geometry marked
"two passes" was described twice and the two descriptions agree.

Provenance grades used in the bible:
- A — shape and caption read from a period plate of the Red Army (Gerasimov 1943).
- B — period rule stated in the text of a period manual, or in period prose (Sheykin 1957).
- C — foreign intelligence handbook of the period, known from search excerpts only (TM 30-430).
- D — later Soviet / Russian practice used only where the wartime plate was not seen.
- S — STAVKA drafting constant (size in millimetres, screen colour): no source fixes these.

## 1. Gerasimov 1943 (primary, opened) — grade A/B

«Справочник по военной топографии / Генеральный штаб Красной армии; [сост. Ф. Я. Герасимов].
Москва: Военное издательство Народного комиссариата обороны, 1943. — 128 с.» Signed for
print 25.12.1942. Record: https://elib.uraic.ru/handle/123456789/49736 — file:
https://elib.uraic.ru/bitstream/123456789/49736/1/0037206.pdf (135 PDF pages, OCR layer).

Printed map colours (book p. 10, PDF p. 13): «Тактические карты — наиболее подробные,
крупномасштабные карты, издаваемые обычно в четыре цвета: воды — синим, рельеф —
коричневым, леса — зеленым, все остальные элементы — черным. Масштабы тактических карт:
1 : 25 000, 1 : 50 000 и 1 : 100 000.»

«Подъем карты» (book p. 82, PDF p. 87) — colours accepted for raising a map:
«1) черный — для населенных пунктов, ориентиров, мостов и надписей; 2) синий — для озер,
рек, ручьев, болот; 3) зеленый — для лесов, рощ, садов, кустарников; 4) светлокоричневый —
для рельефа; 5) темнокоричневый — для дорог.» Then: «1. Дороги и реки, изображенные двумя
линиями, закрашиваются соответственно карандашами красного и синего цвета. 2. На
одноцветных картах площади, занимаемые лесом и кустарником, обводятся по контуру
карандашом зеленого цвета и закрашиваются тем же цветом; поляны, дороги и просеки в лесах
не закрашиваются. 3. Болота покрываются синей штриховкой по направлению линий условного
знака». (book p. 83, PDF p. 88): «4. Населенные пункты обводятся карандашом по внешнему
контуру; отдельные кварталы выделяются. Названия населенных пунктов подчеркиваются.
5. Мосты, гати, переправы, заводы, мельницы, тригонометрические пункты вычерчиваются
черным карандашом увеличенными условными знаками. 6. Вершины выделяются коричневым
карандашом.»

«Нанесение на карту обстановки» (book pp. 84–85, PDF pp. 89–90):
«1) данные обстановки наносить соответствующими условными знаками четкими линиями;
2) свои войска наносить карандашом красного цвета; 3) войска противника наносить карандашом
синего цвета; 4) достоверные данные о положении противника и своих войск наносить сплошными
линиями; намечаемые положения и предположительные данные, а также задачи по рубежам
наносить пунктиром; данные, требующие уточнения, сопровождать знаком вопроса; 5) номера и
названия частей писать черным карандашом, согласно принятым сокращенным обозначениям;
6) при нанесении данных обстановки на карту обязательно отмечать время, к которому они
относятся; 7) положения, относящиеся к разному времени, наносить разными цветами или
различными комбинациями условных знаков (две черты, черта с пунктиром, черта со
штриховкой) с указанием времени, к которому относится тот или иной цвет или условный
знак; 8) в тех случаях, когда в ходе боя нанесенные на карту объекты противника
уничтожены, условные знаки этих объектов перекрещивать карандашом.»
And: «При нанесении на карту тактической обстановки следует пользоваться условными
знаками, приведенными в «Наставлении по полевой службе штабов Красной Армии». Основные
из этих условных знаков даны в приложении 3.» — i.e. the handbook itself points to the
NPSSh KA for unit signs and prints only the main ones.

Приложение 3, «ТАБЛИЦА НЕКОТОРЫХ ТАКТИЧЕСКИХ УСЛОВНЫХ ЗНАКОВ КРАСНОЙ АРМИИ»
(book p. 123, PDF p. 128), printed in black. Captions (OCR): окоп нормального профиля на
стрелковое отделение; ход сообщения; щель; убежище, блиндаж или землянка с ходом
сообщения; наблюдательный пункт; станковый пулемёт; ручной пулемёт; ДОТ; ДЗОТ; танк,
зарытый в землю; проволочное заграждение (в три ряда кольев); рогатки; лесной завал с
проходом; зенитный пулемёт; эскарп; миномёт; орудие ПТО; противотанковый ров;
противотанковые надолбы каменные и из рельс или бревен; орудие; фугасы; аэродром;
зенитная батарея; объекты, характер или местоположение которых сомнительны;
артиллерийская огневая позиция; ответственное направление (граница) огня; разрушенные
объекты; ложные сооружения (обозначать соответствующим условным знаком с
дополнительной надписью «ложн.»). The machine readings also list «дополнительное
направление (граница) огня» (dashed arrow line).
Shapes that two readings agree on: наблюдательный пункт = open triangle, apex up; ход
сообщения = zigzag line; окоп = curved line with short perpendicular ticks; зенитная
батарея / батарея = open circle with a gun figure inside; ответственное направление огня =
solid line with arrowhead, дополнительное = dashed line with arrowhead; надолбы = row of
small filled triangles over a row of slanted strokes; аэродром = circle with the letter
«А»; сомнительные объекты = sign followed by «?». One pass only: ДОТ and ДЗОТ = circle
with lines of fire to one side; щель; убежище (open rectangle with an entrance); пулемёт
signs; миномёт; орудие ПТО; орудие; фугасы; лесной завал (small trees with a gap); рогатки;
эскарп; противотанковый ров; танк, зарытый в землю.

Приложение 4, «ТАБЛИЦА ТАКТИЧЕСКИХ УСЛОВНЫХ ЗНАКОВ ГЕРМАНСКОЙ АРМИИ» (book pp. 124–125,
PDF pp. 129–130): how the Red Army drew the enemy. One machine reading each.
p. 124: defensive works as filled concave square / filled square / filled circle, each
also inside an open circle when it has an armoured cupola; «Малое оборонительное
сооружение» = open triangle, filled when under construction or planned; unknown work =
open circle with filled triangle; ход сообщения или противоосколочная щель = arc with
scalloped lower edge; стрелковый окоп = wavy line (equipped: two parallel lines);
стрелковая огневая точка = arc over three dots; «Командный пункт» = vertical pole with a
filled triangular pennant at the top, pointing right; бронированный НП; открытый НП =
stem over an inverted open triangle; вышка; привязные аэростаты; wire = row of small
crosses (net = asterisks; electrified = with a zigzag); minefield = row of plus signs;
надолбы = row of filled dots; противотанковый ров; position of AT gun / light battery /
heavy battery; buried tank = open circle with a centre dot; «Танк или бронемашина» =
open rhombus with an inner mark; аэродром. p. 125: казарма (hatched rectangle);
бараки (rectangle crossed by diagonals); склады; лёгкий пулемёт (filled dot over a
stroke); тяжёлый пулемёт (dot over a stroke with two legs); зенитный пулемёт; пулемётная
огневая точка; лёгкий / тяжёлый миномёт (tilted wedge on one / two base lines); орудия;
батареи; радиостанция (zigzag over a filled disc); прожектор; посты; линия связи;
«Укрепление, тип и положение которого неизвестны» = dashed ellipse with «?»;
«Сооружение неизвестного типа» = empty circle; «Разрушенный объект» = circle crossed by
an X; границы полка / батальона / роты = three dashed line patterns; «Объекты, характер
или местоположение которых сомнительны, сопровождаются вопросительным знаком или
делаются незалитыми».

Приложение 1, «ТАБЛИЦЫ УСЛОВНЫХ ЗНАКОВ» (PDF pp. 115–123), printed in black:
Таблица 1 города, поселки сельского типа, отдельные дворы, развалины; Таблица 5 roads —
автомагистрали (two lines, dotted centre), усовершенствованные шоссе (two heavy parallel
lines), шоссе мостовые (two closer parallel lines), главные грунтовые дороги (one thick
solid line), грунтовые дороги (one thin solid line), полевые и лесные дороги (dashed),
тропы (dash-dot), зимние дороги (dotted), мосты шириною на 2 повозки и более; Таблица 6
orchards, coniferous / deciduous / mixed forest, просека (double dashed line), burnt and
cut forest, undergrowth, sparse forest, shrub; Таблица 8 канавы, канализированные речки,
«Ручьи и небольшие реки» = single wavy line, «Мосты длиною более 10 метров» = straight
line crossing the river, «Мосты деревянные» with length over load fraction.

## 2. Sheykin 1957 (period prose, opened) — grade B

«Повесть о карте», 1957, http://sheba.spb.ru/shkula/povest-okarte-1957.htm (opened as
UTF-8). Working-map practice of the 1940s as described by a Soviet cartographer:
«Карандашами же — красным и синим — показана на ней «обстановка»… Каждый треугольник —
это на местности наблюдательный пункт; ромб — танки; кружок — дозор; овал — рота,
батальон; параллельные черточки — артиллерийские батареи…»; arrows are attack
directions; digits are unit numbers and hours; «окопы — черными ломаными линиями»;
«Цвет наших войск — красный, вражеских — синий»; «извилистые стрелки, изображающие
колонны на марше. Над некоторыми из них были показаны флажки: значит… эти части шли со
штабами. Другие сопровождались черточками (артиллерия) или ромбами (танки)»; a rifle
column with staff is drawn «синим карандашом овал» when it is the enemy's; a destroyed
unit «закрещивается красным крестом»; «красная линия, изображавшая наш передний край».
Map scales: down to 1:25 000 and 1:10 000 for a platoon; a regimental commander works on
1:50 000.

## 3. TM 30-430, 15 October 1946 (US War Department) — grade C, snippets only

«Handbook on USSR Military Forces», Chapter XII «Maps, Conventional Signs, and Symbols».
Landing page https://digitalcommons.unl.edu/dodmilintel/29/ (opened); the PDF
https://digitalcommons.unl.edu/cgi/viewcontent.py?article=1028&context=dodmilintel is
behind a bot check and was not opened. Search excerpts, quoted verbatim:
«Tactical symbols representing friendly troops are red. Those for enemy troops are blue,
the converse of United States usage. On black and white maps or charts, friendly troops
are represented by solid heavy lines and enemy troops are indicated by lighter, double
lines.» «Soviet tactical signs and symbols have undergone considerable change,
particularly since 1942. These changes have consisted largely of the simplification…»
Contents: «Section II. SOVIET TACTICAL SYMBOLS … 7. 1. Symbols for Headquarters … 7. 2.
Symbols for Operations … 7. 3. Infantry Symbols …» Figure labels seen in excerpts:
«Cavalry division (alternate). (5th Cavalry Division). Unit. (10th Rifle Reg…»,
«(10th Rifle Regiment). Position area to be occupied by cavalry.», «Infantry and tank
column. Infantry and artillery column. Cavalry column. Tank column. Horse-drawn
artillery column. Motorized or tractor-drawn artillery column. Motorized column».

## 4. RKKA 1942 booklet — title verified, plates unseen

«Тактические условные знаки (Из проекта наставления по полевой службе штабов Красной
Армии)», 30.04.1942, Интендантская академия Красной Армии им. В. М. Молотова. Listings:
http://rufort.info/lib/takticheskie-uslovnyie-znaki-1942,
http://modelfan.ru/6032-takticheskie-uslovnye-znaki-iz-proekta-nastavleniya-po-polevoy-sluzhbe-shtabov-krasnoy-armii.html,
https://kartograff.ru/topic/102-… Only the cover image is public; the plates need an
account. Not used as evidence for any shape.

## 5. Late-Soviet and modern Russian practice — grade D

- https://army.armor.photos/hist/takznaki.php (opened): red for own motor-rifle, airborne,
  tank and aviation, blue for the enemy of all arms, black for own missile, artillery, AA,
  engineers, signals and special troops; «Рисунки тактических знаков наших войск всегда
  направляются в сторону противника»; CP flag with the regiment number inside.
- https://www.battleorder.org/post/rus-maps (opened 24 Dec 2026, text saved): «A triangular
  pennant represents a battalion or smaller detachment command post. A rectangle is a
  regiment. … swallowtail, that's a flag with a V cut on the edge, is a division. … a big
  stylized waving banner is a front»; «a diamond depicts a tank or tank unit on the march.
  In this format, the unit's size is represented by perpendicular lines on a shaft. Three
  lines is a battalion, two lines is a company, one line is a platoon»; «A generic gun is
  one straight line with two smaller lines flanking it»; «Mortars … are a circle with two
  tangential lines»; «Red always means a Russian unit, while blue is used for the enemy.»

## 6. NATO APP-6 / MIL-STD-2525

- https://www.map.army/doc/en/symbols/military-symbols-explained (opened, text saved):
  friendly rectangle blue, hostile diamond red, neutral square green, unknown quatrefoil
  yellow; echelon marks above the frame — squad one dot, section two dots, platoon three
  dots, company one bar, battalion two bars, regiment three bars, brigade one X, division
  two X («The scale continues in both directions»); icons — infantry «diagonal cross from
  corner to corner», armour «an oval, like a track», field artillery «a filled dot»,
  reconnaissance «one diagonal line», engineer «a bridge-like E shape», air defence «an
  arc at the bottom», signal «a lightning zigzag», medical «a cross from edge to edge»;
  «Icons combine»; headquarters «a staff — a line down from the left edge of the frame».
- https://en.wikipedia.org/wiki/NATO_Joint_Military_Symbology (text fetched through the
  API on 24 Dec 2026): set «broadly based on that devised by the US Army Corps of
  Engineers in 1917»; infantry saltire for crossed belts, cavalry single diagonal for the
  sabre belt; editions APP-6 (1986), APP-6A (Dec 1999), APP-6B (2008), APP-6C (2011),
  APP-6D (2017), APP-6E (2025); «present status is indicated by a solid line and planned
  status by a dashed line»; APP-6 colour representations — blue or black friendly, red
  enemy; one-colour: «Single line border for friendly icons; Double line border for enemy
  icons»; headquarters staff / offset location field S.
- Wikimedia Commons file descriptions by CdnMCG (fetched through the API): «In APP-6, all
  units were represented by a rectangle with dimensions that varied from 1.5 by 1 to 1.7
  by 1. The 1.5 by 1.0 frame was stated as the standard dimension for a friendly unit in
  APP-6A.» «The diamond shaped frame was introduced in NATO's APP-6A standard to indicate
  hostile forces.» File names give the neutral frame as 1.05 x 1.05.
  https://commons.wikimedia.org/wiki/NATO_Military_Map_Symbols
- Not verified from an opened source: official RGB values, corps / army echelon marks,
  the later "thombus" hostile frame of MIL-STD-2525D. The bible says so where relevant.

## 7. Terrain references

- TM 30-548 «Soviet Topographic Map Symbols», 1958 (US Army): caption list only
  (numbered chart); shapes not read. Later than the war; not used for shapes.
- https://etomesto.com/karta270 «Условные знаки военно-топографических карт РККА, 1944»:
  found, not opened in this pass.

## 8. Not reachable (no attempt to bypass)

digitalcommons PDF, archive.org (429), HathiTrust, studocu, ResearchGate, Reddit, Taylor &
Francis, armyupress, some Russian forums (connection failures). Upload server of Wikimedia
returned 429 on direct file downloads; SVG geometry was therefore not measured.

## 9. Layout correction and final readings (24 Dec 2026, evening)

On the plates of Приложения 3 and 4 every entry is printed DRAWING FIRST, CAPTION TO ITS
RIGHT (two such pairs across the page width). The first tile readings therefore risked
pairing a drawing with its neighbour's caption. The pages were re-read as single-column
strips with the prompt `scripts/prompts/p128_strip.txt` and `german_strip.txt`
(transcripts `transcripts/gerasimov_p128_strip_*.txt`, `german_strip_p12*.txt`,
`german_strip_p130_*.txt`). The readings below are the ones used for the drawings.
Capital = height of a capital letter of the caption (about 1.7 mm in print).

Приложение 3 (Red Army), book p. 123, final readings:
- Окоп нормального профиля на стрелковое отделение — curved trench line about 2.5
  capitals long with 8–10 short perpendicular ticks on its inner side, plus a shorter
  arc meeting it (a traverse). Three passes agree on "curved line with ticks".
- Ход сообщения — one zigzag line, 4–5 sharp bends, about 2.5 capitals wide.
- Щель — two short parallel lines (1.5 capitals long, 0.4 apart); three passes also see
  a small dot or tick above the centre.
- Убежище, блиндаж или землянка с ходом сообщения — open rectangle (1.5 × 0.8 capitals)
  with a small arc or filled knob on its top edge.
- Наблюдательный пункт — open triangle, apex up, about 1 capital wide.
- Станковый пулемёт — a short vertical stroke crossed by an arc (anchor-like); passes
  differ on the details: FAIR.
- Ручной пулемёт — horizontal line about 2 capitals long with a filled arrowhead at its
  left end.
- Зенитный пулемёт — open circle about 1 capital across with one vertical stroke inside.
- Миномёт — two limbs joined by a curve at the lower right, open toward the upper left,
  with a filled knob at the closed end.
- Орудие ПТО — short horizontal shaft, filled knob at its right end, an oblique tick
  across the middle and a second oblique dash below the left half: FAIR.
- Орудие — three short vertical strokes on one baseline, the middle one taller, the outer
  two leaning inward.
- Зенитная батарея, Батарея — open circle with the «орудие» sign inside (printed alike).
- Артиллерийская огневая позиция — horizontal baseline with two semicircular bumps, each
  holding the «орудие» sign.
- Ответственное направление (граница) огня — long solid line, filled arrowhead at its left
  end. Дополнительное направление (граница) огня — the same in dashes.
- ДОТ — open circle with two lines from its left rim diverging leftward, each ending in
  an open arrowhead pointing left. ДЗОТ — circle with a filled centre dot and ONE such
  line.
- Танк, зарытый в землю — an arch open at the bottom (embankment), a stem rising from its
  top with a small filled knob, and a small filled oval inside: FAIR, passes differ.
- Проволочное заграждение (в три ряда кольев) — a line with three small crosses or coils
  (stakes): FAIR. Рогатки — horizontal line with three × crosses: CLEAR.
- Лесной завал с проходом — two groups of felled-tree branches (spines with short side
  ticks) with a gap between them.
- Эскарп — zigzag line with about four teeth and straight lead-ins.
- Противотанковый ров — two solid lines with a dashed line between them.
- Противотанковые надолбы — a row of four filled triangles over a row of oblique strokes.
- Фугасы — two identical signs: small open circle with two diverging horns on top.
- Аэродром — a square with «А» inside and a circle with «А» inside.
- Объекты… сомнительны — a sign followed by a printed «?».
- Разрушенные объекты — the object's sign crossed by a long X, with burst ticks: FAIR.
- Ложные сооружения — the corresponding sign with the additional inscription «ложн.».

Приложение 4 (German Army as the Red Army drew it), book pp. 124–125, final readings:
p. 124: works without armoured cupola — bomb-proof = four-pointed star with concave
sides ("pinched cross"), shell-proof = filled square, splinter-proof = filled circle; with
armoured cupola = open circle around the same; small work = open triangle apex up, under
construction or planned = filled triangle; unknown work = open circle with filled
triangle. Communication trench or splinter slit = arc over a scalloped line. Rifle trench
= wavy line of three arcs; equipped rifle trench = a thick bar over a thin line. Rifle
fire point = open dome arc with three small ticks inside. «Командный пункт» = vertical
pole with a filled triangular pennant at its top, pointing RIGHT (two passes agree).
Armoured OP = stem with a knob over a filled dome on a flat base. Open OP = stem over an
open triangle (one pass: apex up under the stem; an earlier pass: inverted triangle).
Look-out tower = chevron on a shaft. quarters for the duty unit = short dash and two
filled rectangles. Open AT gun position = filled right triangle (vertical left edge,
hypotenuse falling to the right). Light battery position = the triangle with a filled
dome on its upper edge. Armoured AT gun position = thick solid band bent into a low arch.
Heavy battery position = the same, larger, ends flared. Armoured battery casemate = arch
with a dome on top. Roving battery = arch with an open ring at the end of each leg. Dummy
battery = the arch in dashes. Buried tank = open circle with a filled centre dot (the dot
is the exact position). Tank or armoured car = open parallelogram with a small filled
angular mark inside. Airfield = filled aircraft silhouette. Captive balloons = balloon
outline. Wire = row of ×; wire net = row of asterisks; electrified wire = × with a
zigzag. Minefield = three plus signs, the middle one raised. AT obstacles (надолбы) = four
filled dots. AT ditch = three parallel lines.
p. 125: barracks = rectangle with diagonal hatching; huts or tent camp = rectangle with a
vertical and two upper diagonals; ammunition store = rectangle with its lower half
filled; food store = rectangle with an X. Light MG = vertical stroke with a dot on each
side at two thirds of its height; heavy MG = vertical stroke with a dot on top and two
legs from its upper part; AA MG = bar over a stroke with two dots over a small open
circle; MG fire point = bar over a stroke with two dots over two legs. Light mortar =
long baseline with an open leaning wedge on it; heavy mortar = double baseline with an
open slanted quadrilateral. Guns: light infantry gun = shaft with up arrowhead, four
side ticks and a foot bar; AA gun = shaft with up arrowhead over an open circle; heavy AA
gun = top bar, up arrow, open circle with a dot at its base; light AA gun = top bar, four
ticks, open circle with a dot; AT gun = shaft with up arrowhead, two side ticks, splayed
legs. Batteries: light field howzers = tall shaft with arrowhead, one tick each side, a
filled teardrop at the foot; heavy field howzers = shaft with arrowhead over a heavy
ring; 10-cm gun battery = one thick filled arrow. AT ditch with water = two double
lines around a W. Street and road barriers (barricades) = vertical line(s). Forest
abatis = dotted rectangle with cross-hatching. Area barred against landing = grid of two
lines and four uprights. Dam = dashes beside a bracket. Radio station = zigzag over a
filled disc. Searchlight = wedge over a stem over an open circle. Light/rangefinder post
and sound-ranging post = bar with a dot, stem, open circle (letter inside). Underground
cable / surface signal line = dash-dot lines with a small circle or arrows. Optical
signal = circle, dashes, arrow, circle. Field railway = line with upright ticks.
Fortification of unknown type and position = dashed oval with «?». Structure of unknown
type = open circle. Prepared demolition = open circle with one vertical line through it.
Destroyed object = open circle crossed by an X that reaches beyond the rim. Unit
boundaries: regiment = dash, two dots, dash; battalion = dash, three dots, dash; company
= dashed line. Doubtful objects = open square, filled circle, «?» — «сопровождаются
вопросительным знаком или делаются незалитыми».

## 10. NATO frames and echelon marks, measured (24 Dec 2026, night)

Opened and measured for the geometry module (the first draft had a corner-lobed quatrefoil,
a 15 x 10 diamond and stacked horizontal bars; all three were wrong):

- map.army illustrations, downloaded from
  https://www.map.army/doc/img/SymbolsExplained/ (Affil_Friendly, Affil_Hostile,
  Affil_Neutral, Affil_Unknown, Echelon_*, HQ_Battalion; .webp) and measured with
  `scripts/imgascii.py` and `scripts/imgprofile.py`: friendly frame 74 x 50 px (1.48 : 1);
  hostile diamond 69 x 69 px (square, 0.93 of the friendly width); neutral square 55 x 55 px
  (1.1 of the friendly height); unknown quatrefoil 139 x 139 px at double resolution, square,
  lobes on the axes (tips at 69.5 px) and cusps on the diagonals (50.0 px; ratio 0.72), i.e.
  four circles of radius half the tip distance centred halfway out. Echelon marks stand on
  the top edge of the frame as upright ticks: company one, battalion two (about 0.9 x 3.4 mm,
  centres 2.3 mm apart); platoon three dots; brigade X; division XX. The headquarters staff
  is a plain line from the lower left corner, about 1.2 frame heights long.
- milsymbol 3.0.7, https://raw.githubusercontent.com/spatialillusions/milsymbol/master/src/ms/symbolgeometries.js
  (fetched): GroundFriend rectangle x 25-175, y 50-150 (150 x 100); GroundHostile diamond
  (100,28) (172,100) (100,172) (28,100) = 144 square; GroundNeutral square 110; GroundUnknown
  `M63,63 C63,20 137,20 137,63 C180,63 180,137 137,137 C137,180 63,180 63,137 C20,137 20,63
  63,63 Z` = 160 square, lobes on the axes. Units / 10 give millimetres for a 15 x 10 frame.
- https://en.wikipedia.org/wiki/NATO_Joint_Military_Symbology (API extract, saved): «a company
  … is still indicated with two vertical ticks» — the marks are upright ticks, not stacked bars.
- Not verified: the echelon code inside milsymbol was not located; the headquarters staff
  length is taken from the map.army picture only; no official colour values.

Adopted in `scripts/visualizer/symbols.js` (mm, friendly frame 15 x 10): hostile diamond
14.4 square, neutral square 11, unknown quatrefoil 16 (milsymbol path); echelon ticks 0.9 x
3.4 mm standing on the frame top, centres 2.3 mm apart; dots r 0.5, 1.5 mm apart, 2.1 mm
above the frame; X marks 2.6 mm, 3.6 mm apart; staff 12 mm.
