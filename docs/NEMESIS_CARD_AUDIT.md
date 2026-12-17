# Nemesis: Redux — поимённая сверка карт и тайлов

Дата: 27.10.2026. Проверяемая база: `f3571bd140f4d006651c390d8bb59827d487f263`.

Это приложение к [постраничному аудиту правил](NEMESIS_AUDIT.md). Результаты воспроизводимых сценариев — в [протоколе тестов](NEMESIS_AUDIT_TEST_RESULTS.md), исходники — в `nemesis/tools/audit.test.mjs`.

> **Статус документа (сверка продолжается, 2026-12-16).** Этот реестр накопительный: прежние `S`/`T` — утверждения о расхождениях в момент их обнаружения, а не доказательство текущего состояния. Для каждого устаревшего вывода требуется повторная проверка текущих данных, обработчика и соответствующего теста. Старые ссылки на ветки, базу и сводку 94/94 удалены: они не описывают текущую рабочую ветку. `R` означает частично проверенную реализацию; `U` — открытый вопрос источника/физического состава; см. определения ниже.
>
> **Сверка 2026-12-17 (раунд 3 — цели).** Оба листа целей (`ObjectiveDeck_Personal.png`, `ObjectiveDeck_Corporate.png`, по 14 карт в сетке 7×2) прочитаны покадрово и сопоставлены с `OBJECTIVES` в `cards.mjs`. Исправлено: (1) все 28 карт получили печатный значок минимального числа игроков (`minPlayers`), раньше он стоял лишь у 13 — колода целей теперь фильтруется по правилу 2.4 шаг 22; (2) условия «…must be Analyzed» (Ab Ovo, Necroscopy, Emergency Post-mortem) снова табличные — правила, стр. 12: «Не имеет значения, кто Изучит Слабость, для выполнения этой Цели достаточно, чтобы Слабость была Изучена»; (3) Trophy Hunter принимает только **красный** труп персонажа (`charCorpse` с `who != null`), синий жетон экипажа больше не засчитывается; (4) текст Pursuit of Science исправлен («максимальное значение знания (8)», правило 17.1: «Knowledge cannot exceed 8»), из Bug Hunt убрана выдуманная приписка «убейте не менее 4 взрослых/дронов». Новые сценарии — `OBJ-06…OBJ-19` в `nemesis/tools/audit.test.mjs`.
>
> **Сверено на текущем коде этой ветки:** глобальные условия Ab Ovo, Emergency Post-mortem и Necroscopy учитывают анализ другим персонажем; Highest Bidder учитывает надетую Support Armor (`OBJ-02/04/05` в `nemesis/tools/audit.test.mjs`). Проверены/покрыты текущими тестами Smart Rifle (новый `ITEM-14`), Sonic Gun (`ITEM-12`), Tactical Hatchet (`ITEM-13`), Bounty Hunter Gun, Old Six Shooter и Cartridge. Эти статусы не означают завершение остальных сотен строк: ниже сохраняются только еще не подтверждённые отметки и точные границы проверки.

## Как читать таблицы

- **T** — расхождение было воспроизведено тестом (ID в строке); после исправлений этот тест проходит.
- **S** — расхождение установлено сопоставлением оригинала и исходного кода; отдельного поведенческого теста нет.
- **OK** — совпал конкретный названный аспект, а не «карта полностью сертифицирована».
- **R** — оригинал прочитан, базовый handler найден/просмотрен; полного сценария всех ветвей, реакций и комбинаций нет. Это **не** положительный verdict.
- **C** — неоднозначность или противоречие источников.
- **U** — аспект не подтверждён; его нельзя считать проверенным по одному совпадению названия/ID.

Сокращённые имена `ActionDeck_*`, `ItemDeck_*`, `QuestItemDeck_*` обозначают PNG с соответствующим суффиксом в [`Nemesis/Колоды`](../Nemesis/Колоды/). Полные имена сохранены в каталоге, оригиналы не изменялись. Для многокарточных листов номер ячейки — слева направо, затем сверху вниз, а не номер физического экземпляра.

Сверяется **приложенный Redux-комплект**, а не произвольная редакция коммерческого Nemesis. В частности, у Queen собственная колода; количество карт берётся также из [`Атака.txt`](../Nemesis/Колоды/Атака.txt). OCR использовался для чтения; спорные символы сверялись с изображениями. Числа внутри рисунка значка нельзя путать с числом значков: например, три патрона в одном красном восьмиугольнике — один красный item icon.

Общие дефекты оплаты, очереди продолжений, секретности и вместимости действуют поверх таблиц. Отсутствие индивидуальной ошибки в строке **не** делает карту рабочей при этих общих дефектах.

## 1. Состав колод

| Колода / комплект | Оригинал / дополнительный источник | Реализация | Итог |
|---|---|---|---|
| Attack | 15 изображённых вариантов + ещё 5 Bite = **20** | 20, Bite ×6 | **OK**, `OK-01`; эффекты ниже |
| Queen Health | 9 вариантов, **14 физических карт** по `Атака.txt` | 14 карт с тиражами 1/2/3 как напечатано | **OK**, `DECK-01` (количество и copies; не все эффекты) |
| Serious Wounds | 8 вариантов ×3 = **24** | 24 | **OK**, `OK-03`; эффекты ниже |
| Green Items | 8 вариантов, **30** по `Атака.txt` | 30 с правильными тиражами | **OK** состава, `OK-02`; не всех эффектов |
| Red Items | 10 вариантов, **30** по `Атака.txt` | 30 с правильными тиражами | **OK** состава, `OK-02`; не всех эффектов |
| Yellow Items | 9 вариантов | 28 карт, все 9 названий | **R/U**: `Атака.txt` не задаёт тиражи жёлтых; физические тиражи не сертифицированы |
| Support Equipment | 25 вариантов | 25, по одному | **R** состава; есть существенные ошибки эффектов |
| Action, 18 персонажей | 17×10 + CEO×12 = **182** | **182** | **OK по числу карт**: `CARD-03` проверяет CEO 12 карт, включая две дополнительные реакции; их потоки покрыты `CEO-01/02` |
| Field Data | 18 вариантов | 18 | **R** состава; эффекты неоднородны |
| Feats | 12 вариантов, при подготовке 6 | 12 / в игре 6 | **OK** количества, `OK-04`; эффекты имеют разный уровень проверки, см. поимённые verdicts ниже |
| Adaptations | 8 вариантов, при подготовке 3 | 8 / в игре 3 | **OK** количества, `OK-04`; не всех комбинаций |
| Objectives | 14 Personal + 14 Corporate | 14 + 14, с фильтром числа игроков | **R** состава; ошибки predicates ниже; все ограничения по числу игроков не сертифицированы |
| Quest Items | 18 двусторонних карт | 18 character Quest slots, generic closed→open action and Tools bypass | **R/S**: shared activation lifecycle exists (`QUEST-01/02`); correctness of 18 printed activated sides/effects is still incomplete and requires per-card audit |
| Starter Items / пассивы | Листы `StarterItemDeck_Front_1/2`, связанные обороты | Character setup data covers all 18; dedicated equipment and several passive hooks have scoped checks | **R**: setup inventory is not proof of every printed effect; see per-item statuses and open combinations (`START-*`, `ANDROID-*`) |
| Contamination | `493A1E5B624CCC2F7586A861DBDE87587A06E29A_Contamination.jpg`, разделы правил 20/23 | Scan/Infection/Eclosion существуют | **OK** по отдельным процедурам (`ANDROID-01/02/03`, `END-03`); **U** физического состава/всех вероятностей и полного сквозного endgame |
| Coordinates | 8 лицевых сторон `Nemesis3.0_Cards_Coordinates.jpg` | Все 8 распознаны и внесены | **OK** состава (`MAP-03`); отдельно остаётся публичное восстановление скрытой карты из seed (`INV-07`) |
| Карты/памятки персонажей | 18 `CharacterTile_*`, Dashboard | 18 персонажей | **R**: подтверждено наличие; числовые параметры/все пассивы не сертифицированы |

Данные: `nemesis/shared/data/cards.mjs:14–40, 94–112, 154–264, 279–651, 656–677, 681–813`; сборка колод: `nemesis/shared/engine/setup.mjs:10–64`.

## 2. Attack — все 15 вариантов

Источник: [`Колода атаки.png`](../Nemesis/Колоды/Колода%20атаки.png) + `Атака.txt`; код: `cards.mjs:14–40`, `engine/combat.mjs`.

| Вариант | Ожидаемый напечатанный эффект | Verdict |
|---|---|---|
| Bite (`bite`) ×6 | Heavily Injured → смерть, иначе 1 Serious Wound | **OK** тиража; **R** основного эффекта; все защиты/массовые атаки не сертифицированы |
| Blood Sense (`bloodSense`) | Adult −2 HP; Drone/Queen −2 HP и следует за перемещавшимся персонажем | **OK в `COMBAT-02`**: Intruder следует за перемещающимся персонажем в destination; все timing/destination variants не проверены |
| Deadly Claws 1 (`claws1`) | Adult −1 HP; Drone: смерть/1/2 Wounds по состоянию; Queen −2 HP | **R**: соответствующие ветки в данных есть |
| Deadly Claws 2 (`claws2`) | Adult −2 HP; Drone как выше; Queen −3 HP | **R** |
| Deadly Claws 3 (`claws3`) | Adult −1 HP + Contamination; Drone как выше; Queen −2 HP + Contamination | **R** |
| Fury 1 (`fury1`) | Adult −2 HP + Contamination; Drone/Queen: Heavily Injured в комнате погибают, остальные получают Wound | **R**; дополнительные условия реакций и очереди требуют сценариев |
| Fury 2 (`fury2`) | Adult −1 HP + Contamination; Drone/Queen как выше | **R** |
| Infecting (`infecting`) | Adult/Drone −2 HP; Queen даёт Contamination и Larva при отсутствии Larva | **R** основного эффекта; Android immunity to Larva подтверждён `ANDROID-02`; сочетание именно этого Attack card с Android отдельно не тестировалось |
| Miss (`miss`) | Нет эффекта; перемешать Attack deck | **R**; это не подтверждение всех модификаторов Adaptations |
| Scratch 1 (`scratch1`) | −1 HP | **R** |
| Scratch 2 (`scratch2`) | −1 HP + Contamination | **R** |
| Scratch 3 (`scratch3`) | −2 HP | **R** |
| Scratch 4 (`scratch4`) | Contamination | **R** |
| Tail Attack 1 (`tail1`) | Adult −1 HP + Contamination; Drone/Queen: Injured или хуже → смерть, иначе Wound | **OK** соответствия варианта, `OK-08` |
| Tail Attack 2 (`tail2`) | Adult: Contamination; Drone/Queen как Tail 1 | **OK** соответствия варианта, `OK-08` |

Не объявляю Tail 1/2 дублем или ошибкой: оригиналы действительно различаются. Независимо от Attack deck, **обычная Larva-атака обходит окно защитных реакций**, а escape-движение может портить продолжения (`COMBAT-01/02`).

## 3. Queen Health — все 9 вариантов и необходимые тиражи

Источник: `QueenDeck.png` + отдельное уточнение в `Атака.txt`. Данные: `cards.mjs:795–808`; обработка: `combat.mjs:176–229`.

| ID / напечатанный вариант | Нужно экземпляров | Есть | Verdict |
|---|---:|---:|---|
| `q0pool`: discard 0, Queen returns to pool при атаке персонажа | 1 | 1 | **R** эффекта |
| `q0draw`: discard 0, Characters в комнате draw 2 | 1 | 1 | **R** |
| `q0repel`: discard 0, Repel Queen | 1 | 1 | **R** |
| `q1repel`: discard 1, Repel Queen | **2** | **2** | **OK**, `DECK-01` |
| `q1noise`: discard 1, Characters в комнате Noise roll | 1 | 1 | **R** |
| `q2malf`: discard 2, Malfunction в комнате Queen | **3** | **3** | **OK**, `DECK-01` |
| `q2act`: discard 2, Activate Queen | **3** | **3** | **OK**, `DECK-01` |
| `q3bag`: discard 3, до 3 Queen tokens в мешок при атаке персонажа | 1 | 1 | **R**; ограничение доступным запасом требует отдельного контроля |
| `q3act`: discard 3, Activate Queen | 1 | 1 | **R** |

**OK:** числовой Combat result ≤ накопленных Hits вызывает процедуру Queen (`OK-09`). **OK:** `DECK-01` проверяет 14 физических карт и все напечатанные copies; итоговый массив строится из 9 face definitions с нужными тиражами. **T** по Queen Health queue (`QUEUE-02`) оставлен отдельно: его resolution требует собственного сценарного подтверждения.

## 4. Green Items — все 8 вариантов

Источник: `ItemDeck_Green.png`; тиражи проверены по `Атака.txt`. Данные: `cards.mjs:111–125`; реализация: `engine/items.mjs`.

| Оригинал / ID | Тираж | Сверка эффекта |
|---|---:|---|
| Adrenaline Injection / `adrenaline` | 3 | **R**: оригинал действительно Draw 2, любое число Actions за этот Turn, Pass последним. Базовая ветка есть; комбинации с Interruption/последним персонажем не проверены |
| Antiseptic / `antiseptic` | 3 | **ITEM-AUDIT-02** verifies one Contamination is removed without scanning, the item is consumed, and the separate Slime marker is preserved. Other mode interactions remain **R**. |
| Autodoc / `autodoc` | 3 | **R**: сбросить руку **и Action deck**, убрать все Contamination из discard, Larva, затем Pass. Ветка существует; не следует переносить на неё вывод о Surgery автоматически |
| Caffeine Pills / `caffeine` | 3 | **T — `CARD-04f`**: Caffeine Pills are a separate Green Item and resolve their printed Draw 3. They cannot be spent to load the Needle Gun. Android/hand-cap/reshuffle boundaries remain **R**. |
| Medical Stapler / `stapler` | 7 | **ITEM-REQUIREMENTS-05** verifies the menu requires either a healable Wound or missing Health and disables the Item for Android; OR resolution branches remain **R**. |
| Medkit / `medkit` | 5 | **ITEM-01/REQUIREMENTS-05** verify combined Wound+3 HP resolution, menu gating when no heal target exists, and Android Synthetic exclusion. Other target/Original wound combinations remain **R**. |
| Stimulants / `stimulants` | 3 | **Исправлено 2026-12-17 по тексту листа**: в OCR `SHEETS_KOLODY.md` карта Игольника читается как «…by using Reagent or **Stimulant** Items (instead of their normal effect)», поэтому «Стимуляторы» снова считаются источником заряда (`CARD-04d/04g`), а их обычный эффект (Взять 2 / +2 здоровья) остаётся альтернативой; Android берёт 2 карты вместо лечения. Комбинации Android/целей остаются **R**. |
| Synthetic Food / `synthFood` | 3 | **ITEM-REQUIREMENTS-04** verifies the menu requires an Adult-equivalent target; Repel→Noise resolution and Fearless/target-order branches remain **R**. |

**OK по коду:** Medkit/Medical Stapler используют `healChoice` с выбором другого Character и его согласием (`rooms.mjs:195–222`). Нельзя объявлять эти окна отсутствующими. Другие лечебные ветки не унифицированы: например, Stimulants heal напрямую восстанавливает только владельца (`items.mjs:287–291`); полная применимость раздела 14.8 требует отдельных сценариев. Для Android ограничение лечения Green Items подтверждено `CARD-06`; Self-Repair остаётся его основным способом лечения. Явное исключение Respite сохранено отдельно.

## 5. Red Items — все 10 вариантов

Источник: `ItemDeck_Red.png`; `Атака.txt`. Данные: `cards.mjs:126–144`; handlers: `items.mjs`.

| Оригинал / ID | Тираж | Сверка эффекта |
|---|---:|---|
| Energy Charge / `energyCharge` | 10 | **R**: +3 ammo and Open/Close Door are implemented; weapon selection filters through `canLoadWith('energyCharge')`. No focused matrix covers every special weapon/armor case. CEO Robot charge markers are handled by Robot abilities, not this ammo-loading path. |
| Evacuation Key / `evacKey` | 1 | **R**: Lock/Unlock 1 Pod своей секции; не тождествен активированному Quest-предмету Convict |
| Flashbang / `flashbang` | 3 | **ITEM-REQUIREMENTS-04** checks availability only when an open movement route exists. Actual no-Attack movement, Noise and continuation remain **R**. |
| Grenade / `grenade` | 5 | **R**: 2 Hits всем Intruders, до 2 не переносимых Eggs, Characters −3 HP. Не путать с **Crit** у Grenade Launcher. Все условия цели/Noise в Nest не покрыты тестом |
| Military Taser / `taser` | 3 | **R**: Repel 1 Intruder **OR** выбранный Character сбрасывает руку |
| Personal Log Codes / `logCodes` | 1 | **T — `ITEM-LOG-CODES-01`** verifies working-Computer gating and that the selected Character's Objective text is visible only to the user who played the Item. Other Objective states/card-count/privacy combinations remain **R**. |
| Remote Detonator / `detonator` | 2 | **AUDIT-FIX-06/ITEM-REQUIREMENTS-04** verify the one-red-icon target and instant Intruder kill, and that play is blocked when no revealed eligible Room exists. Full Character damage and all target states remain **R**. |
| Security Armor / `armor` | 3 | **R**: одноразовая отмена раскрытой Adult Attack есть. Доступность брони при Heavily Injured правильно ограничена (`ITEM-09`), но все окна этой реакции не сертифицированы |
| Self-Destruct Key / `selfDestructKey` | 1 | **ITEM-REQUIREMENTS-01/UTILITY-VEST-01** verify the action menu and Utility Vest's second-item list reject use away from a working Computer. The actual start/stop resolution remains **R**. |
| Support Crate / `supportCrate` | 1 | **OK in `ITEM-SUPPORT-CRATE-01`**: gaining it offers an immediate free-use yes/no window, and accepting draws 3 Support and keeps 1. Heavy-item overflow remains a separate general queue concern (`QUEUE-03`). |

Remote Detonator имеет напечатанный значок **Not in Combat**. Карточные ограничения этого вида нужно унифицировать, а не полагаться только на общий `itemRequirement`.

## 6. Yellow Items — все 9 вариантов

Источник: `ItemDeck_Yellow.png`; данные: `cards.mjs:144–154`. Тиражей в `Атака.txt` нет.

| Оригинал / ID | Сверка |
|---|---|
| Cables / `cables` | **ITEM-REQUIREMENTS-01** checks that play is blocked without a compatible loaded weapon target or a malfunctioning Computer, and enabled for the repair branch. Ammo amount, compatible-weapon matrix and Computer resolution remain **R**. |
| Duct Tape / `ductTape` | **ITEM-REQUIREMENTS-02/AUDIT-FIX-14** verify the tape option requires 2 Heavy Items and raises hand capacity by 1. Actual bound-item lifecycle after dropping/trading, plus Malfunction/Engine branches, remains **R**. |
| Engine Key / `engineKey` | **T — `ITEM-ENGINE-KEY-01`** verifies the Engine Room move branch and forced Pass. Computer/Engine-check alternatives, all destinations, and movement/exploration edge cases remain **R**. |
| Fire Extinguisher / `extinguisher` | **T — `SUPPORT-EXTINGUISHER-01/02`**: «Repel 1 Intruder from the Room» — отгоняется любой чужой в вашей комнате (не только взрослый). Тушение пожара — тоже только в вашей комнате: правило 1.1 (Local effects) прямо разрешает неопределённую цель в комнате применяющего. Прочие ранги/DLC остаются **R**. |
| Glowstick / `glowstick` | **ITEM-REQUIREMENTS-04** verifies the action is blocked without an adjacent Unexplored Room or melee target, and the prompt shows only available branches. Noise/retaliation resolution remains **R**. |
| Nemesis Plans / `nemesisPlans` | **R**: просмотр неразведанных комнат есть; все печатные альтернативы/количество и приватность не сертифицированы |
| Reagent / `reagent` | **T — `CARD-04c`**: offers the printed Fire + Repel Adult effect or, instead, consumes Reagent to add 1 Needle Gun round. The loading branch spends the one-use card without placing Fire; when the gun is full, the normal effect proceeds without a reload prompt (`CARD-04h`). Other Reagent targets/effect edge cases remain **R**. |
| Technical Corridors Plan / `techPlan` | **OK по списку входов**: использует проверенный набор Tech Entrances (`MAP-01`); route legality / continuation after Move остаются на отдельной сверке |
| Tools / `tools` | **ITEM-REQUIREMENTS-02/QUEST-01/02** verify the menu requires a repair/Engine branch or closed Quest and offers the Quest option when present. Full lifecycle of all ignored requirements and weapon-loading path remains **R**. |

## 7. Support Equipment — все 25 вариантов

Источник: `ItemDeck_Support.png`, сетка 5×5. Данные: `cards.mjs:154–205`; combat: `combat.mjs:22–75, 116–150, 313–439, 462–486`; items: `items.mjs:50–69, 168–174, 241–285`.

| № | Оригинал / ID | Сверка |
|---:|---|---|
| 1 | Assault Rifle / `assaultRifle` | **OK в проверенных случаях**: natural 2 остаётся Crit после Agile и против Queen (`ITEM-05/06`). Другие оружейные модификаторы не исчерпаны. |
| 2 | Assault Shotgun / `assaultShotgun` | **T — `SUPPORT-BELT-05`**: zero magazine ammo with Autoloader Belt rounds still offers the reaction, consumes all shared ammo, prevents the Adult Attack and deals its 1 Hit. Without Belt, empty-ammo gating and other timing/rank combinations remain **R**. |
| 3 | Autoloader Belt / `autoloaderBelt` | **T — `SUPPORT-BELT-01–10`**: Energy Charge reloads the Belt to its 3-ammo cap; normal/Command fire, both Soldier burst actions, `Fanning`, `Tactical Move`, Covering/Forcing/Suppressing Fire, Assault Shotgun's all-ammo reaction, Medic's Original Injection, and Void Panic's Hallucinations use shared rounds. Since the Belt says its markers count as ammo in **any** Weapon, an ammo payment may spend Belt rounds through an ammo-free Weapon (`SUPPORT-BELT-10`); ordinary shots from weapons that need no ammo still do not spend them. Belt rounds do not substitute for a Grenade Launcher’s Grenade charge (`SUPPORT-BELT-07`). Further weapon-mode combinations remain **R**. |
| 4 | Automatic Shotgun / `automaticShotgun` | **R**: +1 Hit указан; все броски/модификаторы не сертифицированы |
| 5 | Bayonet / `bayonet` | **OK в проверенных случаях**: ranged weapon + Bayonet share a Hand slot (`core.mjs:431`); `AUDIT-FIX-08` checks Adult-only prevention and broken marker, routing tests check reaction exposure. Full intruder rank/weapon combinations remain untested. |
| 6 | BF Gun / `bfGun` | **T — `SUPPORT-BFGUN-01`**: the +1 Hit is keyed to a natural 5; a natural 4 changed to 5 by Hardened Carapace no longer triggers it, while a natural 5 still does. Other combat modifiers/ranks remain **R**. |
| 7 | Biohazard Armor / `biohazardArmor` | **R**: Contamination → −1 HP есть; случаи HP0 требуют исправления `HP-01` |
| 8 | Drum Mag Rifle / `drumMagRifle` | **R**: 7 ammo, special effect нет; общий Shoot требует отдельной сертификации |
| 9 | Engineering Equipment / `engineeringEquipment` | **Исправлено 2026-12-17**: «Discard a Malfunction or a Fire» не называет комнату, поэтому по правилу 1.1 (Local effects) токен убирается только в комнате применяющего (`ITEM-ENG-02`); дверь по-прежнему выбирается по всему кораблю (`ITEM-ENG-01`) — это остаётся открытым вопросом **U**, см. ниже. Not in Combat restriction остаётся отдельным условием. |
| 10 | Flamethrower / `flamethrower` | **R**: no ammo и Fire по специальным результатам представлены; все symbol/modified-result случаи не сертифицированы |
| 11 | Gatling Gun / `gatlingGun` | **R**: оба Hand slots, +2 ammo → +2 Hits есть; переполнение/передача — общие дефекты вместимости |
| 12 | Grenade Launcher / `grenadeLauncher` | **OK в проверенных ограничениях/эффекте**: обычного single-target Shoot нет (`ITEM-02`), Armory без Grenade не заряжает (`ITEM-03`), выстрел даёт Crit всем Intruders (`ITEM-10`), Autoloader Belt не подменяет Grenade charge (`SUPPORT-BELT-07`). Полный поток замены Grenade/reload и все особые цели ещё не сертифицированы. |
| 13 | Hand Cannon / `handCannon` | **R**: −1 к Shoot result представлен; Crit/miss/Queen-комбинации не сертифицированы |
| 14 | Hardened Armor / `hardenedArmor` | **OK в сценарии `ITEM-08`**: игрок выбирает, заменить ли Wound потерей 2 HP; автоматической подмены нет. Другие HP/Wound boundaries не сертифицированы. |
| 15 | Perimeter Security Device / `perimeterDevice` | **T — `ITEM-11`, `SUPPORT-PERIMETER-01`**: paid prevention covers Event-phase Noise rolls and explicit Encounters before resolution, tested for fire/malfunction and the Original Redux Egg Protection effect; payment is one Action card, not a charge, and Contamination alone cannot pay. Other encounter-producing events and edge cases remain **R**. |
| 16 | Plasma Gun / `plasmaGun` | **R**: no ammo, −2 HP за marker при специальных результатах, затем +marker; все natural/modified symbol случаи не сертифицированы |
| 17 | Riotgun / `riotgun` | **T — `SUPPORT-RIOTGUN-01`**: the non-shot mode spends 2 ammo and now asks the player which Adult to repel when several are present (it previously picked the first automatically). One-target/zero-target mode boundaries and special rank interactions remain **R**. |
| 18 | Security System Control / `securityControl` | **OK по target filter**: выбирает комнату с красным ammo icon (`AUDIT-FIX-10`), а не Fire/Malfunction room. Остаток: код ставит `broken` при numeric 6 и разрешает полноценный Shoot; exact printed die symbol/Orange marker representation требуют source recheck. |
| 19 | Smart Rifle / `smartRifle` | **OK после исправления**: игрок выбирает оставить первый бросок или перебросить его; второй результат обязателен. Проверка `ITEM-14` в `audit.test.mjs` покрывает оба ответа и момент расхода патрона. Прежняя пометка S устарела. |
| 20 | Sniper Rifle / `sniperRifle` | **OK в сценарии `ITEM-04`**: базовый Shoot доступен, если единственная цель — в соседней комнате. Дальность и все соседние цели/перемещения не исчерпаны. |
| 21 | Sonic Gun / `sonicGun` | **OK после исправления**: специальные результаты ставят Malfunction в комнате персонажа; +1 к результату броска применяется отдельно. Регрессия `ITEM-12` в `audit.test.mjs`; прежняя пометка S устарела |
| 22 | Submachine Gun / `smg` | **R**: +1 ammo → +1 Hit представлен; не путать с ошибочным starter Sentry |
| 23 | Tactical Armor / `tacticalArmor` | **T — `RXSET-ARMOR-01/02`, `SUPPORT-ARMOR-CHY-01`**: one Health point is reduced once per Attack, including a multi-part Tentacle Attack, Redux Carnomorph `rxDmg`, and Chytrid Queen Entangle (which previously used a different reason string). It does not reduce Intruder Hits or cancel Serious Wounds; other attack-effect combinations remain **R**. |
| 24 | Tactical Hatchet / `tacticalHatchet` | **OK после исправления**: ближняя атака наносит 2 Hits без броска, затем на оружие кладётся Orange Malfunction; проверка `ITEM-13` в `audit.test.mjs`. Прежняя пометка S устарела |
| 25 | Utility Vest / `utilityVest` | **ITEM-UTILITY-VEST-01** verifies the free second-Item list rechecks a live room requirement (blocks Self-Destruct Key outside a working Computer while allowing Energy Charge). Search/second-use timing, No-Combat reaction and remaining item requirements need broader coverage (**R**). |

## 8. Starter Items и пассивы персонажей

Источник: `StarterItemDeck_Front_1/2.png`, соответствующие Back, `CharacterTile_*`. Код: `cards.mjs:206–264`, `setup.mjs:110–174`, `core.mjs:180–241, 284–299`, `combat.mjs`.

| Оригинал | Сверка |
|---|---|
| Android Gun | **OK в проверенных аспектах**: без патронов (`START-02`), а natural 2/Crit расходуют UPS marker согласно `armGun.weapon.upsOn` и combat handler. Проверены отдельно от полного набора Ammo/UPS ситуаций. |
| Synthetic | **OK в проверенных ветках**: infected Contamination сканируется/удаляется при доборе (`ANDROID-01`), Larva не заражает Android (`ANDROID-02`), Green healing запрещён (`CARD-06`). Полный список разрешённых/запрещённых действий и все способы лечения Android не сертифицированы. |
| Bounty Hunter Gun | **OK по данным**: `bountyRifle` не имеет специального модификатора; поведенческое покрытие общих выстрелов/действий Охотника проверяется отдельно |
| Laika | **OK по Cannot be discarded**: свободный Drop не удаляет Laika (`INV-05`). Её движение/возврат, Noise и исключение при входе персонажа остаются частично проверенными (`R`). |
| Captain's Old Six Shooter | **OK в проверенных аспектах**: нет бонуса первого выстрела; `loadOnly: 'cartridge'` блокирует прочие источники зарядки (`CARD-04`), стартовый боезапас соответствует максимуму (`START-08/08b`). Другие комбинации оружия не сертифицированы |
| Six Shooter Cartridge | **CARD-04b/ITEM-REQUIREMENTS-03** verify full reload/one-use consumption, its exclusive loading source, and menu gating for a carried, not-yet-full Old Six Shooter. Other timing combinations remain **R**. |
| Robot (CEO) | **OK по старту и проверенному пассиву**: 5 markers и начальный Body Wound (`START-01/05`); при заряде Body Wound не уменьшает добор (`CARD-07`). Полный набор способов расхода/восстановления энергии и всех эффектов Body Wounds остаётся на сверке. |
| Cuffs (Convict) | **OK по старту и flip**: 6 markers (`START-01`); последний marker переворачивает карту с различным результатом для Original/Redux (`CONVICT-CUFFS-02`, `blueprints-ui.test.mjs`). Остальные Hand-slot, Heavy, передача/сброс и взаимодействия с Pipe требуют сценарной сверки. |
| Smart Gun (Hacker) | **OK в обоих решениях**: игрок оставляет первый бросок или принимает один финальный переброс (`START-06`); definition property не даёт постоянный +1 (`START-03`). Комбинации natural/special outcomes отдельно не исчерпаны. |
| Janitor Gun | **OK по данным зарядки**: max 5 и `loadOnly: 'tools'` допускают только Tools/It Should Work (`CARD-04`, `START-08`). Полный расход/перезарядка на реальных ходах не проверены отдельной матрицей. |
| Medic Gun / `needleGun` | **T — `CARD-03/04/04c–g/04h`**: max 2, Repel вместо обычного выстрела за 1 патрон; заряд даёт «Реагент» **или «Стимуляторы»** (печатный текст по OCR листа, см. строку Stimulants). Caffeine и прочие карты не заряжают. Тайминг переноски/цели и особые боевые контексты остаются **R**. |
| Mechanic's Sawed-Off | **R**: max 2 и first Shot in Turn +1 Hit представлены |
| Scientist's Pistol | **OK в проверенном аспекте**: отдельное оружие `scientistPistol` есть; натуральная 2 превращается в результат 6 (`CARD-01`, дополнительный `START-09`). Полный тест всех перечисленных граней / модификаторов не выполнен. |
| Lab Rat's Gun | **OK в проверенном аспекте**: `labRatGun` имеет max3 и отдельные модификаторы 2/3; `CARD-02` проверяет natural 3 → 4. Повторное поведение символов/других модификаторов не сертифицировано. |
| Pilot's Shotgun | **OK в проверенном потоке**: Pilot начинает с `pilotShotgun` max2; после Shoot каждый другой Character в комнате получает Wound без второго Combat roll (`START-09b`). Weapon-rank interactions помимо этого остаются на сверке. |
| UPS (Android) | **OK по проверенному циклу**: стартовые 3 markers (`START-01`), смерть при reshuffle с нулём (`ANDROID-03`), открытие в Generator (`START-11`); определение задаёт активацию +2/max5, код ограничивает refill этим пределом. Все способы расхода/зарядки и границы цикла ещё не исчерпаны сценариями. |
| Handgun (`Front_2` ячейки 3 и 9) | **R**: оригинальное общее оружие max3, +1 к **Shoot result**, не дополнительный Hit; дополнительные выдаваемые оружия Pilot и Survivor надо отличать от этого starter |
| Scout's Rifle | **R**: max4, при kill Draw 1, только раз за Turn — эти параметры представлены; полный сценарий с выбранным способом damage/Queen не сертифицирован |
| Wheelchair (Scientist) | **OK в проверенном случае**: Armor slot сбрасывает Leg/Knee Serious Wound и сохраняет 1 HP loss (`START-10b` для Leg); Knee-vs-Leg разница отдельно не тестировалась. |
| Sentry's SMG | **OK по стартовому оружию**: Sentry получает SMG max5 с опцией дополнительного ammo → +1 Hit (`START-04`, `START-07`, `START-09`). Все natural/special combat-result комбинации этого boost не сертифицированы. |
| Soldier's Gun | **OK в `CARD-01`**: My Little Friend's firing branch reaches the shooting-roll prompt; max6 and first-Shot +1 Hit are represented. Exhaustion/continuation and special combat results still need coverage. |
| Xenobiologist's Gun | **R/S**: max3, +1 Shoot result и special-result discard представлены; `shoot.critDiscard` предлагает всю руку, включая Contamination, вместо только Action cards |
| Probe Arm | **OK в проверенном handler**: Armour carries one malfunction marker, blocks reuse until removed, gives 1 Tissue and routes the 1 Hit through normal combat kill-check (`actions3.mjs`, `ITEM-07` pattern); no invented refill supply. Full tissue/Queen/rank cases require scenarios. |
| Survivor, дополнительные предметы | **Сверено с текущей моделью**: `survivorFavorite` — закрытая Quest Item с `questBlue`, а не автоматическая выдача на фиксированном round 8; действия открытия и меню проверяют синюю зону (`items.mjs:544`, `turn.mjs:123`). Нужен отдельный сквозной тест тайм-трека/активации. |

Наличие ID `oculobe`, `navTablet`, `mechTools`, `sampleJar` и т.п. в `ITEMS` **не** подтверждает соответствие одноимённому или отсутствующему Quest Item.

## 9. Quest Items — все 18 карт, обе стороны

Источник: `QuestItemDeck_Front_1/2`, `QuestItemDeck_Back_1/2`. На всех оборотах активация — **Action с дополнительным discard 1 Action card** и своим требованием. `Tools` позволяет активировать Quest, игнорируя требование. Это не обычный Use Item с произвольным мгновенным эффектом.

**Текущий статус:** единый closed→open lifecycle, `quest.open`, cost, slot placement и Tools-bypass существуют (`QUEST-01/02/04/06`). Это не подтверждает соответствие всех 18 напечатанных backs: поимённые ниже эффекты, пассивы, flips и дополнительные расходы ещё требуют сверки и отдельных поведенческих тестов.

| № / персонаж | Quest Item | Напечатанное условие активации | Ключевой активированный эффект / расхождение |
|---|---|---|---|
| 1 Android | UPS / Upgraded UPS | Generator, без Intruder | **OK в пределах проверенных**: старт 3/max5, открытие и +2 path defined; `ANDROID-QUEST-01`, `ANDROID-03`, `START-11`. Все расходные sources/full activation flow требуют отдельного покрытия |
| 2 Bounty Hunter | Canine Upgrades | Surgery | **OK в проверенных аспектах**: effect enables Search at Laika and remote attack-on-return; `QUEST-AUDIT-03`, `round29.test.mjs`. All passive timing/return causes not exhausted |
| 3 Captain | Intercom | Comms Room | **OK в `CARD-08`**: Authority reaches a Character in another Room with open Intercom. Motivation counterpart is implemented but not separately exercised. |
| 4 CEO | Ship Codes | Archives; вернуть removed Action cards, как предписывает оборот | **OK в `CARD-09`/`QUEST-AUDIT-04`**: one-use Quest offers pod removal, coordinate replacement/remote engine options and restores removed cards. All option boundary/time cases not exhausted. |
| 5 Convict | Pipe | Любая комната | **OK в `CARD-15/16`**: Heavy melee weapon; Contamination on printed faces and burn/flip for +1 Hit are covered. Remaining weapon/Attack combinations are not exhaustive. |
| 6 Hacker | Cheat Codes | Evacuation Section A | **R**: handler exposes the printed self-destruct, 3 Computer Actions, or up-to-5-Door choices; no dedicated end-to-end scenario for each option. |
| 7 Janitor | Karcher | Fire Control | **OK в `CARD-14`**: Fire token moves from Room onto item; fire choice and no-fire boundary are checked. Repel branch has no full target matrix. |
| 8 Lab Rat | Bloody Camouflage | Nest | **OK по activation gate**: requires Nest and no Intruders (`QUEST-AUDIT-01`); passive redirect is represented by `redirectAttack`. All eligible attacker/rank combinations need tests. |
| 9 Mechanic | Plasma Torch | Любой Engine Room | **R**: Quest item has dedicated `torchDoor` handler that permits closing destroyed Doors (`actions2.mjs:1008–1014`); no direct test covers all adjacent Door states. |
| 10 Medic | Surgery Kit | Иметь Green Item, выполнить требуемый расход | **OK в `QUEST-AUDIT-05`**: расход Green, selected Character, contamination cleanup, Larva removal, pass and one-use consumption are exercised. Full Original/Redux and target edge cases not exhausted. |
| 11 Pilot | Evacuation Key | Cockpit | **R**: represented separately as `pilotEvacKey` Quest with Cockpit activation and Evac-section use gate; end-to-end lock/unlock scenario and comparison to Red Evac Key need explicit tests. |
| 12 Psychologist | Oculobe | Emergency Room | **R**: open Quest creates Connection reach through `connectedTo`; Authority/Motivation, Emotion Scanner and cooperation handlers consult those tokens (`actions2.mjs`, `combat.mjs`). Complete cross-room consent/card matrix lacks a dedicated end-to-end suite. |
| 13 Scientist | Portable Device | Laboratory | **OK в `CARD-13`**: its Room counts as a Computer Room; unlike `navTablet`, it is a passive Research Quest item. Activation/room-availability edge cases need separate tests. |
| 14 Scout | Motion Scanner | Иметь Energy Charge, выполнить требуемый расход | **R**: active-side Noise reroll is implemented and `CARD-05` checks the reroll choice; the Quest Energy activation cost and full failed/kept roll paths need dedicated coverage. |
| 15 Sentry | Battle Suit | Evacuation Section B | **OK в `CARD-11/12`**: wearer uses the printed Blue Combat die and ignores end-of-turn Fire HP loss; activation/other combat modifiers remain open. |
| 16 Soldier | Heavy Armor | Repository | **R**: dedicated `adultGuard` property and `ARMOR-QUEEN-01` test cover prevention even against Queen; cost, all attack windows and Original/Redux boundaries need a full matrix. |
| 17 Survivor | Favorite Weapon | Любая комната, Time marker в blue part | **R**: `questBlue` gate checks the Time track during activation; no dedicated test for exact blue-window boundaries and activation timing. |
| 18 Xenobiologist | Research Equipment | Computer Room без Malfunction | **OK по core effect**: `CARD-10` analyzes a room Heavy Object for +2 Knowledge; `QUEST-AUDIT-02` checks Computer/no-Malfunction gate and consumption. Adaptation replacement branches not exhausted. |

Для Ship Codes отдельно: `ceo.justOneMoreThing` и `ceo.stopIt` теперь определены и покрыты `CARD-03`/`CEO-01/02`; само это не доказывает соответствие всех эффектов активированной стороны Ship Codes.

## 10. Field Data — все 18 вариантов

Источник: `FieldDataDeck.png`; данные: `cards.mjs:743–761`; основной код: `engine/fielddata.mjs:30–300`, availability `turn.mjs:118–125`. Реакционные эффекты распределены между `combat.mjs`, `movement.mjs`, enemy Encounter modules и `events.mjs`; отсутствие обычного Action handler само по себе не означает отсутствия реакции.

| Оригинал / ID | Сверка |
|---|---|
| Advance Tactics / `advanceTactics` | **R**: Shoot/Melee/Move then optional second action are implemented; the full action-target, payment, escape-Attack and Noise sequences remain uncertified. |
| Asymptomatic / `asymptomatic` | **OK in `FD-05`**: removes one Contamination from hand without scanning and places it in the discard pile; test preserves its hidden infected flag. Empty-hand boundary and all other zones are outside this card's printed effect. |
| Behavioral Insight / `behavioralInsight` | **FD-09** checks the conditional additional discard: Repel is unavailable unless one Action card remains after playing the card, while the Nest alternative stays available without that payment. Existing handler keeps Repel noise-free and resolves Nest without Noise; destination/exit edge cases remain open. |
| Circle Strafe / `circleStrafe` | **OK in `FD-03`**: the Larva Attack window offers Circle Strafe and prevents the Attack; `combat-attack-routing.test.mjs` checks optional Shoot when a weapon is available. Other ranks/contexts and follow-up windows are not exhaustive. |
| Containment / `containment` | **FD-13/19** verify adjacent-door toggling and the actual turn route spending Containment to play Restoration during Combat. Other No-Combat action/item branches remain **R**. |
| Critical Analysis / `criticalAnalysis` | **FD-12** verifies the Event route and selected top/bottom order; Attack-deck selection, deck exhaustion and all ordering permutations remain **R**. |
| Damage Expertise / `damageExpertise` | **FD-08/10/10b/10c/11** verify empty-target handling, global Malfunction removal, Engine toggling only in an Engine Room, toggling an intact Door elsewhere and closing a destroyed Door (`fix:`), which the card explicitly allows. Other state combinations are not exhaustively covered. |
| Evasive Maneuvering / `evasiveManeuvering` | **OK-12/FD-14/WOUND-01** check the printed extra discard, one prevented escape Attack, no Noise, and Knee/Leg movement surcharge on the real card route. Multi-attacker ordering and destination edge cases remain **R**. |
| Hunker Down / `hunkerDown` | **OK-12/FD-15** check the extra discard separately; clearing nearby Noise, closing a Door and forcing the optional-discard Pass are exercised. Multiple Door/empty-hand cases remain **R**. |
| Precision Shot / `precisionShot` | **OK in `FD-06`**: the actual Shoot flow now presents both Combat die results and resolves the player's selected face; bonus Hit remains on the Shot. Weapon-specific side effects and rare target/variant combinations are not exhaustive. |
| Predictable Movements / `predictableMovements` | **OK in `FD-04` and `dlc.test.mjs`**: normal Encounter causes the card to deal 1 Hit before Surprise Attack; Carnomorph Encounter and Danger movement also have reaction scenarios. Exhaustive enemy-pack/rank combinations and simultaneous Intruder ordering remain open. |
| Quick Hands / `quickHands` | **OK-12/FD-16** check the extra discard and the actual room-icon draw/keep path. Immediate-use legality, target slot, empty deck and overflow remain **R**. |
| Rapid Response / `rapidResponse` | **OK в `FD-02`**: Computer доступен как basic one-card Action. Дополнительные оплаты/продолжение Draw не исчерпаны. |
| Reposition / `reposition` | **OK-12/FD-17/WOUND-01** check the extra discard, adjacent swap through an open Door without Noise/escape Attack, closed-Door exclusion, and Leg surcharge when leaving a room with Intruders. Movement-follow and special-entry reactions remain **R**. |
| Resourceful / `resourceful` | **FD-18** verifies drawing two and selecting a Contamination card to discard. Action-card selection, deck exhaustion and Android/Synthetic interactions remain **R**. |
| Restoration / `restoration` | **FD-07** confirms no dead-end empty-target prompt and that the Wound branch is hidden without the additional Action-card payment. Full target/healing/wound matrix and queue timing remain **R**. |
| Risk Prevention / `riskPrevention` | **OK в `EVENT-07/07b`**: the reaction now wraps Event Encounters from Fire/Malfunction events; accept cancels the Encounter, decline resolves it. Ordinary Event Noise-roll interception uses the same prompt. `noCards` encounters cannot co-occur with this card in hand because the reaction card itself counts as an Action card. Other chained-reaction order remains open. |
| Safety in Numbers / `safetyInNumbers` | **OK**, `FD-01`: без другого Character меню запрещает карту; при наличии и достаточных картах разрешает. **R** всех последовательных выстрелов/добора до 7 |

Не записываю Evasive/Hunker/Quick Hands/Reposition в «нет доплаты»: доплата уже централизована. Не записываю Safety in Numbers в «работает в одиночку»: проверка явно есть в `turn.mjs:124`, её подтверждает позитивная и негативная половина fixture.

## 11. Feats — все 12 вариантов

Источник: `FeatDeck.png`; код: `cards.mjs:713–738`, `engine/feats.mjs:20–248`.

| Оригинал / ID | Сверка |
|---|---|
| Appropriation / `appropriation` | **FEAT-09** checks one draw from each color, two retained and the remainder discarded. Exhausted-deck/armor-overflow paths remain **R**. |
| Breach / `breach` | **FEAT-02/06** verify waived Computer Action cost and cleanup of unused cost/Lockdown allowances when stopping early or after a Lockdown. Full action-selection, nested effect and pool-exhaustion combinations remain **R**. |
| Conviction / `conviction` | **OK в `FEAT-03`**: Crit против Queen проходит Queen Health resolution, не удаляет Queen молча. Все Queen-cards, replacements и варианты HP не исчерпаны тестом. |
| Damage Control / `damageControl` | **FEAT-11/14** check a mixed Fire/Malfunction cleanup capped at four, changing a checked Engine with crew present, and private inspection without crew (no change option). Other token/Engine combinations remain **R**. |
| Immunization / `immunization` | **FEAT-07/15** confirm Contamination removal from deck/discard/hand, reshuffle, and the actual Feat offer→pick→play route. UPS/empty-pile variants remain **R**. |
| Overpower / `overpower` | **OK в `FEAT-01`**: напечатанное исключение позволяет Repel при Fearless; другие repel immunities не проверены. |
| Perseverance / `perseverance` | **FEAT-08/16/17** confirm three Action draws despite ordinary Contamination, the Android Synthetic replacement path, and more than ten Contamination cards before clean draws. Pile exhaustion/re-shuffle and infected-card ordering remain **R**. |
| Requisition / `requisition` | **FEAT-10** checks three Support draws, gaining one and returning unchosen cards to the deck bottom. Empty deck and item-capacity/armor swap paths remain **R**. |
| Respite / `respite` | **FEAT-05** checks both OR-only branches and confirms the printed Android exception allows Serious Wound removal despite Synthetic; healing can be declined afterward. Other Wound/health caps and threshold interactions remain **R**. |
| Revelation / `revelation` | **OK in `FEAT-04`**: choose 0–2 Knowledge, with options reduced at the Knowledge cap; the scenario confirms both a one-point choice and cap behavior. Threshold reward ordering is still shared-engine behavior, not fully exercised here. |
| Rush / `rush` | **FEAT-12** checks an explored-room move from a non-Technical room with no Noise or escape Attack, plus the optional second-move choice. Closed-door and dead-end routes remain **R**. |
| Traverse / `traverse` | **MAP-01/FEAT-13** check the Technical Corridor origin restriction, movement to another technical room, and absence of Noise/escape Attack. Full map topology and Intruder-follow/reaction combinations remain **R**. |

## 12. Adaptations — все 8 вариантов

Источник: `AdaptationDeck.png`; данные: `cards.mjs:702–712`, код combat/movement.

| Оригинал / ID | Сверка |
|---|---|
| Agile / `agile` | **OK в сочетании с Assault Rifle**: natural 2 сохраняется как Crit (`ITEM-05`); остальная natural/special-result матрица остаётся R. |
| Fearless / `fearless` | **OK в исключении `FEAT-01`**: Overpower обходит запрет Fearless; общий scope других спецэффектов не проверен. |
| Hardened Carapace / `hardenedCarapace` | **T — `SUPPORT-BFGUN-01`**: natural 4 modified to 5 does not trigger BF Gun's natural-5 bonus; the broader +1 result/natural/special-weapon matrix remains **R**. |
| Hyper-Aggression / `hyperAggression` | **R**: атака при входе Intruder и выбор персонажа предусмотрены; все причины входа/телепортации/реакции не сертифицированы |
| Ravenous / `ravenous` | **R**: повторная атака Adult/Drone на нужном шаге есть; все prevention/HP/Wound/retaliation случаи не сертифицированы |
| Razor Appendages / `razorAppendages` | **R**: +1 HP loss, а не дополнительный Serious Wound; все ветки Attack effects не сертифицированы |
| Swift Strikes / `swiftStrikes` | **R**: Surprise threshold +1, кроме Larva, представлен |
| Venomous / `venomous` | **R**: Contamination к подходящим атакам есть; все Miss/prevented/AoE случаи не сертифицированы |

## 13. Serious Wounds — все 8 вариантов

Источник: `SeriousWoundDeck.png`, `Атака.txt`; данные: `cards.mjs:94–105`. Каждый ×3 подтверждён `OK-03`.

| Карта | Оригинальное ограничение | Сверка |
|---|---|---|
| Arm | 1 Hand slot; немедленно освободить лишний | **R/S**: hand limit учитывается, но немедленное выполнение ломается очередью/передачей (`QUEUE-03`, `INV-04`) |
| Bleeding | Pass → −1 HP | **R** обычного Pass; все способы принудительного Pass не покрыты |
| Body | На Drawing Action Cards step draw to 4 вместо 5 | **R** обычного round draw; Robot's charged Body Wound draw exception is checked (`CARD-07`). Other body-wound timing/CEO interactions need scenario coverage. |
| Eyes | +1 ко всем Shoot results | **R** числового модификатора; все symbol/natural-result случаи требуют сценариев |
| Guts | Pass → 1 Contamination | **R** обычного Pass; все специальные Pass и Synthetic не сертифицированы |
| Hand | Use Item Action стоит ещё 1 Action card | **R** базовой стоимости; Utility Vest/немедленное использование/Feats не сертифицированы |
| Knee | Первое Action, используемое для Move в Round, дороже на 1 | **WOUND-01** checks first-Move surcharge on Evasive Maneuvering and its removal after a prior Move; other card/free-movement routes remain **R** |
| Leg | Любое Action, выводящее из комнаты с Intruder, дороже на 1 | **WOUND-01** checks the surcharge on Evasive Maneuvering and Reposition from a room with Intruders; other movement-card/item/Quest routes remain **R** |

## 14. Event deck — все 20 вариантов

Источник: `EventDeck.png`; `cards.mjs:44–88`, `engine/events.mjs:17–196`. Порядок таблицы — ячейки оригинального листа.

| № | Оригинал / ID | Сверка |
|---:|---|---|
| 1 | Breaking In / `breakingIn` | **OK в сценарии `EVENT-02`**: после нового Tech Noise повторно не распространяется в том же разрешении на nearby Corridors. Другие исходы броска не исчерпаны. |
| 2 | Bulkheads Open / `bulkheadsOpen` | **OK в сценариях `EVENT-03/04`**: отсутствие обычных Action cards вызывает Encounter (не Noise roll); рука из одних Contamination считается без Action cards. **C** остаётся: исходники расходятся в порядке открытия Doors. |
| 3 | Damage / `damage` | **R**: no movement/Malfunction под Intruders представлены; финальный Encounter для комнаты с Fire/Malfunction идёт через `event.noise` как Encounter (`EVENT-03b` проверяет combat-phase exclusion). Границы распространения/порядок не сертифицированы |
| 4 | Damaging Fire / `damagingFire` | **R**: Fire/Malfunction/spread-ветка есть; Encounter без Action cards используется по общему `noCards` правилу (см. `EVENT-03/04`). Все границы распространения и destruction не сертифицированы |
| 5 | Egg Protection / `eggProtection` | **OK в `EVENT-05`**: добавляется один Drone на комнату с Eggs, даже если там несколько Egg-carrying Characters. Очередь немедленных атак и все смежные состояния не сертифицированы. |
| 6 | Evacuation Pod Ejection / `podEjection` | **R**: убрать Pod 1 либо Malfunction в Evac A/B; ветка есть, все состояния занятости/запуска Pod и последствия не сертифицированы |
| 7 | Fire Wave / `fireWave` | **R**: от горящей комнаты с наименьшим номером Fire в neighboring Rooms; базовая ветка есть, полный scope/закрытые Doors/конец игры не сертифицированы |
| 8 | Flammable Compounds / `flammable` | **R**: Fire в Hibernatorium либо соседних при уже имеющемся Fire; ветка есть, все граничные случаи не сертифицированы |
| 9 | Generator Overheats / `generatorOverheats` | **R**: Malfunction в Generator либо старт Autodestruct, reshuffle; базовые ветки есть, все ограничения/неразведанная комната не сертифицированы |
| 10 | Hatching / `hatching` | **R**: удаление Egg/Larva у Characters в Nest/рядом реализовано; условие «нет Action cards» игнорирует Contamination, Android immunity учтён. Полный набор Nest/adjacent/lifecycle состояний не сертифицирован |
| 11 | Leaving the Shell / `leavingShell` | **R**: отдельные Infection/Eclosion steps и reshuffle есть. `OK-06/07` подтверждают только основные процедуры, не все случаи этого Event/Android/порядка |
| 12 | Life Support Failure / `lifeSupport` | **OK по условию комнат**: selector требует 3 Green icons (`events.mjs:379`), а все 21 tile icons сверены; отдельный сценарий карты не найден. |
| 13 | Lurking / `lurking` | **R**: снять Intruders без Character и вернуть tokens в bag; базовая ветка есть, распределение оборотов случайных tokens не сертифицировано |
| 14 | Malfunction / `malfunction` | **R**: Malfunction в допустимой комнате с наименьшим номером; ветка есть, все room/pool exceptions не сертифицированы |
| 15 | On the Hunt / `onTheHunt` | **R**: два последовательных движения есть; noCards Encounter обрабатывается общим правильным правилом (`EVENT-03/04`), а target tie-break покрыт `EVENT-06`. Все movement/Encounter варианты карты не сертифицированы |
| 16 | Protect and Serve / `protectAndServe` | **R**: Drone у Queen без атаки либо tokens в мешок; базовая ветка есть, доступный запас и полный порядок не сертифицированы |
| 17 | Scent of Prey / `scentOfPrey` | **R**: Wound → Noise в nearby Corridors; базовая ветка есть, весь scope/повторные Noise и event exceptions не покрыты |
| 18 | Short Circuit / `shortCircuit` | **OK по условиям**: selector требует 3 Yellow icons (`events.mjs:394`); Encounter в Fire/Malfunction разрешается общим `fireMalf` Encounter path. Карта не имеет отдельного end-to-end теста. |
| 19 | System Failure / `systemFailure` | **OK по условиям**: selector требует 3 Red icons (`events.mjs:395`); empty Action-hand проверяется отдельно от Contamination общим `noCards` resolver. Карта не имеет отдельного полного теста. |
| 20 | The Queen Awakens / `queenAwakens` | **OK в сценарии `EVENT-01`**: добавляет Queen tokens только в пределах доступного запаса, не превышая limit. Все варианты наличия/исчерпания мешка не покрыты. |

`EVENT-06` изолирует общее движение к ближайшему Character при tie: значок Action card на этих Events не включает Contamination. Это не отдельный тест каждой карты с таким движением.

**Сверка строки шума (Р.26 и уточнение Р.28, по сканам всех 20 карт).** Последняя полоса карты несёт
один из трёх значков, и путать их нельзя:
* «Each Character makes a **Noise roll** in turn order» — 12 карт с `noise:'all'` (`breakingIn`,
  `eggProtection`, `podEjection`, `fireWave`, `flammable`, `hatching`, `lifeSupport`, `lurking`,
  `malfunction`, `protectAndServe`, `scentOfPrey`, `queenAwakens`);
* «Each Character with no **A** in hand resolves **[Encounter]** in turn order» — 4 карты с
  `noise:'noCards'` (`bulkheadsOpen`, `damagingFire`, `onTheHunt`, `systemFailure`). Жёлтая голова
  чужого — это грань «Encounter» кубика шума, а не бросок: встреча тянется из мешка;
* «Each Character in a Room with **[Malfunction]** or **[Fire]** resolves **[Encounter]**» —
  `damage`, `shortCircuit` (`noise:'fireMalf'`). Здесь тоже встреча, а не бросок;
* у `generatorOverheats` и `leavingShell` ни броска, ни встречи — только перетасовка (`none` +
  `reshuffle`).

**Р.26** дописал отсутствующую строку броска в 12 картах `all` (в том числе в «Пробуждении Королевы»).
**Р.28** исправил ошибку чтения значка: в четырёх картах `noCards` и двух `fireMalf` текст говорил
«бросок шума», хотя напечатана встреча. Колонка `noise` при этом верна во всех 20 картах, но
`engine/events.mjs` для `fireMalf` действительно бросал кубик вместо встречи — это исправлено
(`OPS['event.noise']` теперь разрешает встречу для обеих групп). `move` и `reshuffle` не тронуты.

## 15. Computer cards — все 6 вариантов

Источник: `ComputerDeck.png`, раздел 16. Данные: `cards.mjs:681–701`; код: `rooms.mjs:367–517`.

| Карта | Сверка |
|---|---|
| Computer Action A | **R**: Draw / secret Room+Exploration / Noise in unoccupied Room представлены; приватность отдельных prompts не сертифицирована |
| Computer Action B | **OK по оплате**, `COMPUTER-02`: Contamination не предлагается как discard для Knowledge. Heal/repair Computer Room требуют отдельных сценариев. |
| Computer Action C | **R**: purge/ammo/door branches are implemented; ammo selection uses `canLoadWith('computer')`. Special-weapon coverage, Purge targets and continuation order lack a complete scenario matrix. |
| Computer Action D | **R**: 2 Hits use `dealHits` (`rooms.mjs:497`); `know`/`item` payments use `payableCards`, excluding Contamination. This scope is reviewed in code; no direct Action D contamination-payment test. |
| Computer Action E | **R**: remove non-nearby Noise / place Malfunction in Computer Room / Event top-bottom представлены; все scope/приватность не сертифицированы |
| Lock-down | **OK в `COMPUTER-01`**: карта, раскрытая после Computer Action, немедленно размещает Malfunction/resolves effect и не остаётся наверху для следующего действия. Другие момент/комната не исчерпаны. |

**C:** применимость общего Knowledge reward к Computer Action требует согласования источников, а не автоматического объявления double Knowledge багом. **C:** специальные Room Sheets разрешают использовать Computer при определённой Malfunction, основной текст 1/16 запрещает; см. основной отчёт. **T:** Computer Skills должен выполнять **Room Action**, а не одну из этих Computer Actions (`CARD-02`).

## 16. Objectives — все 28 вариантов

Источник: `ObjectiveDeck_Personal.png`, `ObjectiveDeck_Corporate.png`; данные `cards.mjs:745–778`; predicates `engine/endgame.mjs:84–135`.

Общая ошибка финальной инфекции (`END-03`) может изменить состав survivors и результат **любой** цели. Таблица сравнивает непосредственные условия, а не сертифицирует весь endgame.

**Значки минимального числа игроков (сверено с печатью 2026-12-17).** Personal: BFF 4+, Disclosure 2+, Disposing 2+, Post-mortem 2+, Heroic Escape 4+, Highest Bidder 3+, Hoarder 2+, Insurance Fraud 2+, Oldest Friend 2+, Pristine 5+, Pursuit 2+, Quarantine 3+, Trophy Hunter 5+, Veni Vidi Vici 2+. Corporate: Ab Ovo 2+, Alien Cover-up 5+, Bug Hunt 4+, Contract 5+, Extreme Field Biology 2+, Fortune 3+, Greener 2+, Harsh 3+, Hostile 4+, Necroscopy 2+, Priceless 2+, Priority One 2+, Perfect Specimen 2+, Right Moment 2+. Все 28 значений перенесены в `OBJECTIVES[*].minPlayers`; `setup.finish` фильтрует колоды по правилу 2.4 шаг 22, а для партии с одним игроком берёт колоду целиком (соло/кооп играется отдельной колодой целей, которую движок не моделирует). Проверка — `OBJ-07`.

### Personal

| Оригинал / ID | Сверка |
|---|---|
| Best Friends Forever / `bff` | **OK в `OBJ-03`**: персонаж в Hibernation не погибает от не-Earth destination и сохраняет цель при дружественном hibernation. **C** остаётся: «on board» в Pod-ветке требует согласовать перевод/область. |
| Disclosure / `disclosure` | **R**: active Knowledge + Carcass в руках представлены |
| Disposing the Evidence / `disposing` | **R**: Signal + destroyed Ship представлены |
| Emergency Post-mortem / `postMortem` | **OK после исправления 2026-12-17**: на карте «Activate your Knowledge token. The Blue Character Corpse Heavy Object **must be Analyzed**» — жетон знания активирует сам владелец, а анализ засчитывается любой (правила, стр. 12). Predicate: `p.knowledgeActive` + анализ типа `corpse` любым персонажем; красный `charCorpse` (`who != null`) не подходит. `OBJ-04` проверяет чужой анализ, синий и красный труп, а также личный жетон знания. |
| Heroic Escape / `heroicEscape` | **R/C**: last finisher / Pod + other survivor; история finishOrder есть, «on board» неоднозначно, не сертифицировано |
| The Highest Bidder / `highestBidder` | **OK после исправления**: Pod-ветка учитывает Support Armor в `p.armor` наряду с `p.items`; `OBJ-05` проверяет отсутствие/наличие брони, лишний carried Item и отдельный Venus exception. |
| Hoarder / `hoarder` | **R**: 5 non-start Items, по одному G/R/Y, Escape Pod; armor включена, все дополнительные места/неактивные Quest Items не проверены |
| Insurance Fraud / `insuranceFraud` | **R**: Pod + Deep Space **OR** Signal + destroyed Ship представлены |
| The Oldest Friend / `oldestFriend` | **R**: Signal + Earth **OR** sole survivor представлены |
| Pristine Condition / `pristine` | **R**: Earth + ≤1 Fire **OR** Earth +3 working Engines представлены |
| Pursuit of Science / `pursuit` | **OK**: карта требует «your Character must have max Knowledge», правило 17.1 — «Knowledge cannot exceed 8», поэтому порог 8, а не «больше всех». `OBJ-01` (7 при конкуренте) плюс отдельная граница 8; текст карты в данных исправлен 2026-12-17. |
| Quarantine / `quarantine` | **R**: Mars exception / Earth + destroyed Nest представлены; отдельно все final destination случаи не сертифицированы |
| Trophy Hunter / `trophyHunter` | **OK после исправления 2026-12-17**: «The Queen must be killed. OR Finish the game with a **Red** Character Corpse Heavy Object (in a Hand Slot)». Прежний код принимал любой `charCorpse`, в том числе синий жетон экипажа из Гибернатории в оригинальном режиме, — теперь требуется `who != null`. `OBJ-06`. Факт Queen kill может быть испорчен Conviction (`FEAT-03`). |
| Veni, Vidi, Vici / `veniVidiVici` | **OK в `END-02` dependency**: `destroyShip` sets `nestDestroyed`; the objective predicate still requires Signal. A direct objective-level test is not present. |

### Corporate

| Оригинал / ID | Сверка |
|---|---|
| Ab Ovo / `abOvo` | **OK после исправления 2026-12-17**: карта «An Egg Heavy Object **must be Analyzed**» — анализ засчитывается независимо от того, кто его сделал (правила, стр. 12). `OBJ-02` проверяет анализ яйца другим персонажем, `OBJ-02b` — анализ без оставшихся адаптаций (флаг `analyzedEgg`). |
| Alien Cover-up / `alienCoverUp` | **R**: Signal и ни один другой survivor с ≥7 Knowledge; predicate отражает именно 7+, не active token |
| Bug Hunt / `bugHunt` | **OK по семантике (с 2026-12-17)**: карта — «к концу игры все доступные туши чужих должны быть выложены на корабле, находиться в руках персонажей или быть сброшены». Код считает именно туши в игре (`carcassesInPlay`: объекты отсеков + тяжёлые объекты персонажей) и требует, чтобы ни одна туша не ушла из игры иным путём: съеденная карноморфом или уничтоженная вместе с кораблём туша ломает условие (`carcassesLost`). Размер запаса туш — физический компонент, которого нет ни на одном листе репозитория, поэтому он параметр партии `createGame({ carcassSupply })` (по умолчанию 4). `OBJ-15` проверяет все три ветки |
| Corporate Contract / `contract` | **R**: Player 5 не выживает либо sole survivor; если владелец Player 5 — только второй вариант. Все player-count/перенумерации не сертифицированы |
| Extreme Field Biology / `extremeBiology` | **R**: ≥2 discarded Adaptations; reward/очередь/выбор Adaptation требуют исправления A01 |
| Fortune Favors the Bold / `fortune` | **R**: Venus со своим safety exception **OR** Signal + destroyed Ship представлены |
| Greener Pastures / `greener` | **R**: аналог Corporate Contract для Player 2 |
| Harsh Termination / `harsh` | **R**: аналог для Player 3 |
| Hostile Takeover / `hostile` | **R**: аналог для Player 4 |
| Necroscopy / `necroscopy` | **OK после исправления 2026-12-17**: «Send the Signal AND a Carcass Heavy Object **must be Analyzed**» — сигнал отправляет владелец, анализ туши засчитывается любой. `OBJ-04`. |
| Priceless Knowledge / `priceless` | **R**: active Knowledge + Ship not destroyed представлены |
| Priority One / `priorityOne` | **R**: Earth + Queen not killed + Nest not destroyed **OR** sole survivor predicate is represented. Conviction's Queen path now runs Queen Health (`FEAT-03`); final endgame combinations are not fully tested. |
| The Perfect Specimen / `perfectSpecimen` | **R**: Egg в руках + (Pod **OR** active Knowledge) представлены |
| The Right Moment to Strike / `rightMoment` | **R**: аналог Corporate Contract для Player 1 |

## 17. Coordinates — все 8 печатных лицевых сторон

Источник: [`746C7466B54B19034440C8691FF1F14B0D1685F2_Nemesis3.0_Cards_Coordinates.jpg`](../Nemesis/Колоды/746C7466B54B19034440C8691FF1F14B0D1685F2_Nemesis3.0_Cards_Coordinates.jpg), 4 столбца ×2 ряда. Положение ячейки — до поворота исходного JPEG. Данные: `cards.mjs:786–791`.

| Ячейка | A | B | C | D | Есть в коде |
|---|---|---|---|---|---|
| Верхняя 1 | Earth | Mars | Venus | Deep Space | Да, `coordA` |
| Верхняя 2 | Earth | Deep Space | Mars | Venus | Да, `coordB` |
| Верхняя 3 | Deep Space | Earth | Venus | Mars | Да, `coordC` |
| Верхняя 4 | Venus | Earth | Deep Space | Mars | Да, `coordD` |
| Нижняя 1 | Mars | Venus | Earth | Deep Space | Да, `coordE` |
| Нижняя 2 | Deep Space | Mars | Earth | Venus | Да, `coordF` |
| Нижняя 3 | Mars | Venus | Deep Space | Earth | Да, `coordG` |
| Нижняя 4 | Venus | Deep Space | Mars | Earth | Да, `coordH` |

**OK по составу**, `MAP-03`: все 8 печатных перестановок представлены `coordA`–`coordH`; тест сравнивает полный набор signatures с лицами листа. Отдельный `INV-07` по-прежнему отмечает, что скрытая карта вычисляется из публичного seed; вопрос скрытости не относится к полноте состава.

## 18. Room tiles — все 21 оригинальный PNG

Источник: [`Nemesis/Комнаты`](../Nemesis/Комнаты/) (`Room_*.png`), Room Sheets и основной текст 17/18. Код: `nemesis/shared/ship.mjs:8–33`, `engine/rooms.mjs`.

`G/R/Y` — отдельные item icons, не число патронов внутри рисунка. Порядок цветов несущественен. `C` — печатный Computer.

| Оригинал / код ID | Items оригинала | Items кода | Computer оригинал → код | Verdict |
|---|---|---|---|---|
| Airlock / `airlock` | GR | green, red | нет → нет | **OK** |
| Archives / `archives` | RRR | red ×3 | есть → есть | **OK** |
| Armory / `armory` | RRR | red ×3 | нет → нет | **OK** |
| Cafeteria / `cafeteria` | GGG | green ×3 | нет → нет | **OK** |
| Command Center / `commandCenter` | RY | red, yellow | есть → есть | **OK** |
| Comms / `comms` | RY | red, yellow | есть → есть | **OK** |
| Containment / `containment` | GY | green, yellow | есть → есть | **OK** |
| Contaminated / `contaminated` | GRY | green, red, yellow | нет → нет | **OK** |
| Decon / `decon` | GGG | green ×3 | нет → нет | **OK** |
| Engine Room / `engineRoom` | YYY | yellow ×3 | есть → есть | **OK** |
| Evacuation A / `evacA` | GR | green, red | нет → нет | **OK** |
| Evacuation B / `evacB` | GY | green, yellow | нет → нет | **OK** |
| Fire Control / `fireControl` | YYY | yellow ×3 | есть → есть | **OK** |
| Generator / `generator` | YYY | yellow ×3 | есть → есть | **OK** |
| Hatch Control / `hatchControl` | GRY | green, red, yellow | нет → нет | **OK** |
| Laboratory / `laboratory` | GGG | green ×3 | есть → есть | **OK** |
| Nest / `nest` | — | — | нет → нет | **OK** |
| Repository / `repository` | RRR | red ×3 | нет → нет | **OK** |
| Server / `server` | YYY | yellow ×3 | есть → есть | **OK** |
| Storage / `storage` | RRR | red ×3 | нет → нет | **OK** |
| Surgery / `surgery` | GGG | green ×3 | нет → нет | **OK** |

Итого после исправлений: **0/21** расхождений по Items, **0/21** по Computer. Ранее было 18/21 по Items и 4/21 по Computer — эти значения сохранены в истории аудита и закрыты тестами `ROOM-05/06` и сверкой PNG. Это по-прежнему не сертифицирует сами Room Actions: эффекты проверяются отдельно.

`emergency` есть в коде, но отдельного Emergency PNG среди этих 21 оригиналов нет: **U** icons/Computer; нельзя выдавать предполагаемый набор за сверенный. Фиксированные Cockpit/Hibernatorium/Engines не входят в счёт 21 случайного tile.

### Эффекты Room Actions

- **OK** в протестированных сценариях: Surgery сбрасывает clean cards также из Action deck (`ROOM-01`).
- **OK**: Laboratory принимает Character Corpse как анализируемый Heavy Object (`ROOM-02`); это не подтверждает автоматически все predicates Blue/Red Corpse.
- **OK**: Airlock сохраняет цели живыми до конца Player Phase (`ROOM-03`).
- **OK**: Server допускает удалённую целевую комнату с Malfunction (`ROOM-04`).
- **OK**: обычный Room Action стоит 2 Action cards (`ACT-01`).
- **R/U:** beyond these scenarios Room Actions не сертифицированы во всех ветках; следующий слой должен отдельно покрыть Search/overflow, Event callbacks, Synthesized Drugs, Engineering Equipment, выбор Doors и безопасное завершение Hibernation/Pod.

## 19. Action decks — поимённый реестр всех 182 реализованных карт

В следующих таблицах каждая реализованная карта названа отдельно. Ключ соответствует `CHARACTERS[character].cards[key]` в `nemesis/shared/data/cards.mjs`. Ссылка в последнем столбце ведёт к найденному основному handler или к общей инфраструктуре реакций; наличие handler само по себе не является доказательством корректности.

Общие **S/T**, которые нельзя исправить одной сменой текста карточки:

- `Demolition` и `Engineering Equipment` выбирают Door глобально (`CARD-DEMO-01`, `ITEM-ENG-01`). **U:** карта говорит просто «Open or Close 1 Door», а правило 1.1 требует локальной цели; в остальных картах та же формулировка печатается как «Doors in nearby Corridors», поэтому глобальный выбор двери — открытый вопрос, а не подтверждённое правило. Токены поломки/пожара после 2026-12-17 убираются только в своей комнате. Обычные `Repairs` / `Fast Repairs` используют локальный `repairOptions`; известная ошибка Repairs не в дальности: требуется дополнительный discard за Malfunction (`COST-02`).
- `Interruption`: механизм и напечатанный эффект согласованы; `CARD-INTERRUPTION-01/02` проверяют cancellation карты/Item после оплаты и расход одноразового предмета. Pass, вложенные цепочки и timing-boundaries остаются непокрытыми.
- `Computer Skills`: исполняет **Room Action**, не текущую Computer Action; `CARD-02` распространяется на все одноимённые карты.
- `Duck and Cover`: проверенные пути берут дополнительную карту один раз (`COST-01`); у Convict отдельно проверено наличие напечатанной redirect reaction (`CARD-04`). Все target/timing комбинации не сертифицированы.
- `Search`: Room icon sets сверены (`ROOM-05/06`), Light Item identities скрыты (`INV-01`). `SEARCH-01` доказывает, что невыбранные карты уходят **под низ** своих колод (колода раздаётся с начала массива, поэтому `push` — это низ, а не верх), `SEARCH-02` — что в Redux-правилах у комнат нет счётчика предметов и одну комнату можно обыскивать сколько угодно, `SEARCH-03` — что в оригинальных правилах печатный запас предметов комнаты тратится и восстанавливается. Немедленное использование результата покрыто `item.freeUse` («Разгрузочный жилет», `ITEM-UTILITY-VEST-01`).
- `Rest`: обычная Infection/убирание clean Contamination поддержаны; исключение Synthetic и все специальные combinations должны проверяться отдельно.
- `Weak Spot`: бонус сам по себе представлен; это не подтверждает корректность оружия/Queen/реакций.

### 19.1. Солдат / Soldier

Оригинал: [ActionDeck_Soldier](../Nemesis/Колоды/2223870E61ACE2E7EF152E88F41DA8ABBFBF740B_ActionDeck_Soldier.png); определения: [cards.mjs:273](../nemesis/shared/data/cards.mjs#L273).

Soldier starts with the dedicated Soldier Gun; `CARD-01` confirms My Little Friend reaches the shooting-roll prompt. Heavy Armor is a Quest item with its own activation requirement; full end-to-end activation/effect coverage remains open.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Прикрывающий огонь / `soldier.coveringFire` | **T — `SUPPORT-BELT-09`** checks menu gating and spending 2 Autoloader Belt rounds from an empty Soldier Gun. Movement, companion consent, escape-attack and route combinations remain **R**. | [actions.mjs:122](../nemesis/shared/engine/actions.mjs#L122) |
| Подрыв / `soldier.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Подавляющий огонь / `soldier.forcingFire` | **T — `SUPPORT-BELT-09`** checks the Action-menu requirement and spending a Belt round from an empty magazine to repel an Adult. All target/rank and follow-up branches remain **R**. | [actions.mjs:138](../nemesis/shared/engine/actions.mjs#L138) |
| Вмешательство / `soldier.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Моя крошка / `soldier.myLittleFriend` | **OK в `CARD-01`**: burst choice доходит до dice prompt (shooting roll); тест подтверждает, что ветка больше не заканчивается после выбора. Остальные последовательности/Ammo/payment не исчерпаны. | [actions.mjs:152](../nemesis/shared/engine/actions.mjs#L152) |
| Стальные нервы / `soldier.nervesOfSteel` | **OK в `COMBAT-01`**: Larva Attack предлагает окно Nerves of Steel до заражения; тест оставляет Character без Larva и показывает reaction prompt. Все одноимённые карты/Attack contexts не исчерпаны. | [actions.mjs:99](../nemesis/shared/engine/actions.mjs#L99) |
| Ремонт / `soldier.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `soldier.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `soldier.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Уязвимое место / `soldier.weakSpot` | **R**: +1 Hit к Shoot/Melee представлен; weapon-specific, Queen и reaction combinations не сертифицированы. | [actions.mjs:106](../nemesis/shared/engine/actions.mjs#L106) |

### 19.2. Разведчица / Scout

Оригинал: [ActionDeck_Scout](../Nemesis/Колоды/DCCB84E638013F4591960D1EAE05D07F410C64E8_ActionDeck_Scout.png); определения: [cards.mjs:293](../nemesis/shared/data/cards.mjs#L293).

`scavenging` uses the centralized one-card surcharge (`COST-01`). Motion Scanner is a Quest Item; the Noise reroll is covered by `CARD-05`, while activation/active-side lifecycle remains open.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Адреналин / `scout.adrenaline` | **R**: базовый handler существует; все ограничения Combat/добора/выбора карт и special equipment не сертифицированы. | [actions.mjs:171](../nemesis/shared/engine/actions.mjs#L171) |
| Подрыв / `scout.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Отвлечение / `scout.distraction` | **R**: расход Item + Noise в соседней комнате есть; все допустимые предметы/ограничения/реакции не сертифицированы. | [actions.mjs:181](../nemesis/shared/engine/actions.mjs#L181) |
| Вмешательство / `scout.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Разведка / `scout.reconnaissance` | **R**: разведка есть; выбор Room/Exploration, приватность и отображение результата требуют полного сценария. | [actions.mjs:191](../nemesis/shared/engine/actions.mjs#L191) |
| Ремонт / `scout.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `scout.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Мародёрство / `scout.scavenging` | **OK по проверенной оплате**, `COST-01`: дополнительная карта взимается один раз, без повторного запроса. | [actions.mjs:215](../nemesis/shared/engine/actions.mjs#L215) |
| Поиск / `scout.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Уязвимое место / `scout.weakSpot` | **R**: +1 Hit к Shoot/Melee представлен; weapon-specific, Queen и reaction combinations не сертифицированы. | [actions.mjs:106](../nemesis/shared/engine/actions.mjs#L106) |

### 19.3. Механик / Mechanic

Оригинал: [ActionDeck_Mechanic](../Nemesis/Колоды/7FFA59CCCA02CD99A54AE38ED88C559D5AEB5A8A_ActionDeck_Mechanic.png); определения: [cards.mjs:314](../nemesis/shared/data/cards.mjs#L314).

Extra-card surcharges use the shared cost path (`COST-01/02`); Computer Skills is confirmed as a Room Action (`CARD-02`). Plasma Torch has a dedicated Quest handler; adjacent destroyed-Door/state boundaries still need testing.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Компьютерные навыки / `mechanic.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Подрыв / `mechanic.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Пригнуться / `mechanic.duckAndCover` | **OK по проверенной оплате**, `COST-01`: дополнительный discard взимается один раз. Redirect-реакция у Mechanic при этом определена. | [actions.mjs:236](../nemesis/shared/engine/actions.mjs#L236) |
| Быстрый ремонт / `mechanic.fastRepairs` | **R**: ремонт/Engine/Door-ветки есть; Door-выбор локальный. Все варианты ремонта equipment и персонажные исключения не сертифицированы. | [actions.mjs:239](../nemesis/shared/engine/actions.mjs#L239) |
| Клин клином / `mechanic.fightFire` | **R**: работа с Fire/Item есть; все обязательные/добровольные расходы и предметы не сертифицированы. | [actions.mjs:240](../nemesis/shared/engine/actions.mjs#L240) |
| Смекалка / `mechanic.ingenuity` | **R**: основные альтернативы есть; они используют упрощённые Starter/Quest Items, а не оригинальный Plasma Torch. | [actions.mjs:256](../nemesis/shared/engine/actions.mjs#L256) |
| Вмешательство / `mechanic.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Отдых / `mechanic.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `mechanic.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Технические коридоры / `mechanic.technicalCorridors` | **OK по проверенным аспектам**: `COST-01` — одна доплата, `MAP-01` — напечатанные Tech Entrances. Полный movement flow требует дополнительных сценариев. | [actions.mjs:268](../nemesis/shared/engine/actions.mjs#L268) |

### 19.4. Пилот / Pilot

Оригинал: [ActionDeck_Pilot](../Nemesis/Колоды/1BB87B1F6AB26C22B1557864D751BE84D0B67763_ActionDeck_Pilot.png); определения: [cards.mjs:336](../nemesis/shared/data/cards.mjs#L336).

Pilot получает отдельный Pilot Shotgun max2 (`START-07/09`), а не Handgun; полный spread behavior требует сценария. Evacuation Key представлен Quest `pilotEvacKey`, но проверка полной активированной стороны/сравнение с обычным красным Evac Key остаётся открытым.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Компьютерные навыки / `pilot.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Подрыв / `pilot.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Решимость / `pilot.determination` | **R**: добор/Knowledge-ветка найдена; все условия комнаты, лимиты и дополнительные эффекты не сертифицированы. | [actions2.mjs:46](../nemesis/shared/engine/actions2.mjs#L46) |
| Вмешательство / `pilot.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Знание корабля / `pilot.knowledgeOfShip` | **R**: просмотр/знания заведены; все цели, дополнительные требования и секретность не сертифицированы. | [actions2.mjs:53](../nemesis/shared/engine/actions2.mjs#L53) |
| Пилотирование / `pilot.piloting` | **R**: handler есть; все Escape Pod/разведка пути и endgame/реакции не сертифицированы. | [actions2.mjs:67](../nemesis/shared/engine/actions2.mjs#L67) |
| Ремонт / `pilot.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `pilot.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `pilot.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Уязвимое место / `pilot.weakSpot` | **R**: +1 Hit к Shoot/Melee представлен; weapon-specific, Queen и reaction combinations не сертифицированы. | [actions.mjs:106](../nemesis/shared/engine/actions.mjs#L106) |

### 19.5. Хакер / Hacker

Оригинал: [ActionDeck_Hacker](../Nemesis/Колоды/1E694056927631DC43D6E121343999ECB50D53C5_ActionDeck_Hacker.png); определения: [cards.mjs:356](../nemesis/shared/data/cards.mjs#L356).

Smart Gun implements the printed first-roll/optional-reroll choice (`START-03/06`). Master Plan's Lock-down suppression and Neuralink's keep-current-card branch now have focused checks (`HACKER-MASTERPLAN-01`, `HACKER-NEURALINK-01`); Cheat Codes' full Quest lifecycle remains open.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Компьютерные навыки / `hacker.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Подрыв / `hacker.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Вмешательство / `hacker.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Генеральный план / `hacker.masterPlan` | **OK в `HACKER-MASTERPLAN-01`**: both Computer Actions suppress Lock-down Malfunctions, including when Lock-down is the active card. General reveal-after-action timing is separately checked in `COMPUTER-01`; all other card/reshuffle sequences remain open. | [actions2.mjs:86](../nemesis/shared/engine/actions2.mjs#L86) |
| Нейроинтерфейс / `hacker.neuralink` | **OK в `HACKER-NEURALINK-01`**: after the Computer action, Keep preserves the current card and deck. Reveal branch and other action/timing combinations remain untested. | [actions2.mjs:99](../nemesis/shared/engine/actions2.mjs#L99) |
| Переопределение / `hacker.override` | **R**: изменение Computer card предусмотрено; полная работа с Lock-down/колодой и дополнительными действиями не сертифицирована. | [actions2.mjs:104](../nemesis/shared/engine/actions2.mjs#L104) |
| Подзарядка / `hacker.recharge` | **R**: Smart Gun now has the printed reroll (no +1) and both Keep/Reroll branches (`START-03/06`). Recharge amount/cap and other action windows require separate tests. | [actions2.mjs:121](../nemesis/shared/engine/actions2.mjs#L121) |
| Ремонт / `hacker.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `hacker.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `hacker.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |

### 19.6. Учёный / Scientist

Оригинал: [ActionDeck_Scientist](../Nemesis/Колоды/2DBCBC00EC111DA60AFB5FEE7D33FD04CA8EB112_ActionDeck_Scientist.png); определения: [cards.mjs:376](../nemesis/shared/data/cards.mjs#L376).

Scientist starts with dedicated `scientistPistol` and Wheelchair (`START-07/09/10`, `CARD-01`). Portable Device exists as `portableDevice` Quest; exact printed Computer/activation/active side still requires per-card audit.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Компьютерные навыки / `scientist.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Соединение / `scientist.connection` | **R**: основной handler есть; все Engine/Room exceptions и стоимость не сертифицированы. | [actions2.mjs:134](../nemesis/shared/engine/actions2.mjs#L134) |
| Подрыв / `scientist.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Пригнуться / `scientist.duckAndCover` | **OK по данным и наличию реакции**: определение включает `reactionToo: 'duckReaction'` и напечатанный redirect, как у Mechanic. Проверка routing для Scientist отдельно не добавлена; payment проверяется через `COST-01` common handlers. | [actions.mjs:236](../nemesis/shared/engine/actions.mjs#L236) |
| Вмешательство / `scientist.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Интранет / `scientist.intranet` | **R**: удалённая Room-ветка есть; Computer icons неверны, все room-action exceptions не сертифицированы. | [actions2.mjs:148](../nemesis/shared/engine/actions2.mjs#L148) |
| Ремонт / `scientist.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `scientist.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Оценка рисков / `scientist.riskAssessment` | **R**: handler есть; все варианты и приватные сведения не сертифицированы. | [actions2.mjs:156](../nemesis/shared/engine/actions2.mjs#L156) |
| Поиск / `scientist.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |

### 19.7. Медик / Medic

Оригинал: [ActionDeck_Medic](../Nemesis/Колоды/4C3B78EA1ED758144BC75AD631528EA2777A7ECB_ActionDeck_Medic.png); определения: [cards.mjs:398](../nemesis/shared/data/cards.mjs#L398).

Medic starts with a dedicated `needleGun` and Surgery Kit Quest (`START-07`, `QUEST-AUDIT-05`); the gun's Repel mode and the Reagent alternate loading are covered by `CARD-03/04c`. `CARD-04d/04f` verify that Stimulants and Caffeine Pills keep their printed effects and never load the gun. Healing exceptions are audited separately.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Компьютерные навыки / `medic.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Подрыв / `medic.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Полевая хирургия / `medic.fieldSurgery` | **R**: Wound/healing-ветка есть; все условия оплаты, согласия там, где оно требуется, и выбор получателя не сертифицированы. | [actions2.mjs:174](../nemesis/shared/engine/actions2.mjs#L174) |
| Первая помощь / `medic.firstAid` | **R**: базовое лечение есть; Green item icons неверны, все room restrictions и Android exceptions не сертифицированы. | [actions2.mjs:192](../nemesis/shared/engine/actions2.mjs#L192) |
| Вмешательство / `medic.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Нейротоксин / `medic.neurotoxicGas` | **R**: расход Green Item и Move/Repel-ветки есть; все цели, порядок и отказ другого Character не сертифицированы. | [actions2.mjs:210](../nemesis/shared/engine/actions2.mjs#L210) |
| Ремонт / `medic.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `medic.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `medic.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Стимуляторы / `medic.synthesizedDrugs` | **R**: возвращение passed Character в фазу/добор есть; условия Room icons неверны, все лимиты и очередь не сертифицированы. | [actions2.mjs:229](../nemesis/shared/engine/actions2.mjs#L229) |

### 19.8. Уборщик / Janitor

Оригинал: [ActionDeck_Janitor](../Nemesis/Колоды/5A32844B8E7EC66689DC1CB3C578319809760314_ActionDeck_Janitor.png); определения: [cards.mjs:419](../nemesis/shared/data/cards.mjs#L419).

Janitor starts with the dedicated max-5 Janitor Gun and Karcher Quest item (`START-08`, `CARD-14`); full special reload and Karcher target branches still need coverage.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Уборка / `janitor.cleanUp` | **R**: удаление room markers есть; все напечатанные ограничения/стоимость не сертифицированы. | [actions2.mjs:246](../nemesis/shared/engine/actions2.mjs#L246) |
| Подрыв / `janitor.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Пригнуться / `janitor.duckAndCover` | **OK по данным**: определение содержит печатную redirect-реакцию; `COST-01` проверяет однократную оплату дополнительной карты. Routing этого персонажа отдельно не сертифицирован. | [actions.mjs:236](../nemesis/shared/engine/actions.mjs#L236) |
| Аварийный ключ / `janitor.emergencyKey` | **R**: handler есть; все Door/Room scope и дополнительные последствия не сертифицированы. | [actions2.mjs:258](../nemesis/shared/engine/actions2.mjs#L258) |
| Вмешательство / `janitor.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Должно работать / `janitor.itShouldWork` | **OK по reload gate**: выбранное оружие проходит через `canLoadWith('itShouldWork')`; Janitor `nailGun` max5 допускает этот источник и получает +1 ammo. Fix-item / room branches остаются R. | [actions2.mjs:271](../nemesis/shared/engine/actions2.mjs#L271) |
| План обслуживания / `janitor.maintenancePlan` | **R**: удалённое обслуживание есть; все расходы/выбор комнаты/Computer exceptions не сертифицированы. | [actions2.mjs:288](../nemesis/shared/engine/actions2.mjs#L288) |
| Ремонт / `janitor.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `janitor.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `janitor.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |

### 19.9. Директор / CEO

Оригинал: [ActionDeck_CEO](../Nemesis/Колоды/7541AB9F15C0551356BCC9B49C8E00A8D71C1A14_ActionDeck_CEO.png); определения: [cards.mjs:440](../nemesis/shared/data/cards.mjs#L440).

В текущем наборе присутствуют обе дополнительные CEO Action cards; `CARD-03`, `CEO-01/02` проверяют их состав и основные потоки. Startup Robot содержит 5 markers и Body Wound (`START-01/05`). Полный жизненный цикл оригинального Ship Codes Quest остаётся отдельным открытым расхождением.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Запасная батарея / `ceo.backupBattery` | **R**: refill handler существует и Robot data max5 (`START-01`); конкретная сумма/предел и все marker states требуют end-to-end сценариев. | [actions2.mjs:305](../nemesis/shared/engine/actions2.mjs#L305) |
| Приказ / `ceo.command` | **R**: используется общий Command/Authority handler; напечатанная область, выбор действия управляющим игроком и все альтернативы не сертифицированы. | [actions2.mjs:327](../nemesis/shared/engine/actions2.mjs#L327) |
| Компьютерные навыки / `ceo.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Подрыв / `ceo.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Быстрый ремонт / `ceo.fastRepairs` | **R**: ремонт/Engine/Door-ветки есть; Door-выбор локальный. Все варианты ремонта equipment и персонажные исключения не сертифицированы. | [actions.mjs:239](../nemesis/shared/engine/actions.mjs#L239) |
| Вмешательство / `ceo.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Защита / `ceo.protect` | **R**: реакция существует; все перемещения, Robot markers/Body Wound и Larva не сертифицированы. | [actions2.mjs:310](../nemesis/shared/engine/actions2.mjs#L310) |
| Отдых / `ceo.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Удар робота / `ceo.roboticPunch` | **R**: marker/melee-ветка есть, Robot starts with 5 (`START-01`); Queen/kill-check and optional extra-energy payment still need dedicated scenarios. | [actions2.mjs:311](../nemesis/shared/engine/actions2.mjs#L311) |
| Поиск / `ceo.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| **Just One More Thing** / `ceo.justOneMoreThing` | **OK в проверенном потоке**: после Pass реакция добирает карту и запускает дополнительный Turn; `CEO-01` проверяет выбор/карты/смену prompt. Обязательный Pass после любого варианта дополнительного хода требует расширенных сценариев. | [cards.mjs:535](../nemesis/shared/data/cards.mjs#L535); `actions2.mjs` |
| **Stop It!** / `ceo.stopIt` | **OK в проверенном потоке**: карта присутствует, реакция доступна после раскрытия Attack; `CEO-02` проверяет отмену, routing-тесты — Original без оплаты и Redux с оплатой Robot. Все другие реакции/модификаторы не сертифицированы. | [cards.mjs:540](../nemesis/shared/data/cards.mjs#L540); [combat.mjs](../nemesis/shared/engine/combat.mjs) |

### 19.10. Подопытная / LabRat

Оригинал: [ActionDeck_LabRat](../Nemesis/Колоды/86CD09B177CE9F11B250ADCEE5B9A95025382305_ActionDeck_LabRat.png); определения: [cards.mjs:463](../nemesis/shared/data/cards.mjs#L463).

Lab Rat Gun представлен отдельным `labRatGun` (max3, `START-07/09`, natural 3 test `CARD-02`). Это не подтверждает соответствие Quest Bloody Camouflage активированной стороне.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Подрыв / `labrat.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Чувство темноты / `labrat.feelOfDark` | **OK по проверенной оплате**, `COST-01`: дополнительный discard взимается один раз. | [actions2.mjs:391](../nemesis/shared/engine/actions2.mjs#L391) |
| Незаметность / `labrat.inconspicuous` | **OK в `EVENT-08`**: cancels the Event Encounter from a Fire/Malfunction room; the same shared `risk.ask` path is used for the Field Data Risk Prevention reaction. Other Encounter causes and all eligibility/timing edges remain open. | [events.mjs:462](../nemesis/shared/engine/events.mjs#L462) |
| Вмешательство / `labrat.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Ремонт / `labrat.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `labrat.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `labrat.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Острый слух / `labrat.sensitiveHearing` | **R**: handler есть; полный выбор/секретность/Technical Entrances требуют проверки. | [actions2.mjs:392](../nemesis/shared/engine/actions2.mjs#L392) |
| Визг / `labrat.shriek` | **R**: Repel/Noise-ветка есть; все ограничения/выбор Intruder и область Noise не сертифицированы. | [actions2.mjs:406](../nemesis/shared/engine/actions2.mjs#L406) |
| Странный метаболизм / `labrat.weirdMetabolism` | **R**: работа с Contamination/Heavy Objects и восстановлением есть; все типы объектов/лимиты/альтернативы не сертифицированы. | [actions2.mjs:414](../nemesis/shared/engine/actions2.mjs#L414) |

### 19.11. Охранник / Sentry

Оригинал: [ActionDeck_Sentry](../Nemesis/Колоды/947BCDCE10F15648984E0257D81D72ED02DD817D_ActionDeck_Sentry.png); определения: [cards.mjs:484](../nemesis/shared/data/cards.mjs#L484).

Sentry receives a dedicated SMG max5 with the printed optional extra-ammo/+1-Hit behavior (`START-04/07/09`); Battle Suit die and Fire-loss behavior are checked in `CARD-11/12`. Facility Tour's full costs and untested combat-result combinations remain open.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| План обороны / `sentry.defensePlan` | **R**: handler есть; полный выбор Event cards/порядок возврата/приватность не сертифицированы. | [actions2.mjs:435](../nemesis/shared/engine/actions2.mjs#L435) |
| Подрыв / `sentry.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Обход объекта / `sentry.facilityTour` | **OK по проверенной оплате**, `COST-01`: дополнительный discard запрашивается один раз. | [actions2.mjs:451](../nemesis/shared/engine/actions2.mjs#L451) |
| Вмешательство / `sentry.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Ремонт / `sentry.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `sentry.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `sentry.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Пульт охраны / `sentry.securityControl` | **R**: действия с Door/markers есть; полный scope/доплаты/боевые исключения не сертифицированы. | [actions2.mjs:460](../nemesis/shared/engine/actions2.mjs#L460) |
| Оглушение / `sentry.stun` | **R**: handler есть; все special-effect symbols/цели/отключение оружия не сертифицированы. | [actions2.mjs:472](../nemesis/shared/engine/actions2.mjs#L472) |
| Уязвимое место / `sentry.weakSpot` | **R**: +1 Hit к Shoot/Melee представлен; weapon-specific, Queen и reaction combinations не сертифицированы. | [actions.mjs:106](../nemesis/shared/engine/actions.mjs#L106) |

### 19.12. Андроид / Android

Оригинал: [ActionDeck_Android](../Nemesis/Колоды/9DFD14339126502403B3E368361ADFF54D3003C0_ActionDeck_Android.png); определения: [cards.mjs:505](../nemesis/shared/data/cards.mjs#L505).

Synthetic restrictions, UPS opening/zero-charge death, Android Gun ammo, and Deactivation reaction timing have scoped checks (`ANDROID-*`, `START-*`, `CARD-05/06`). Remaining energy/refill, treatment and attack-context combinations are not exhaustive.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Всегда готов / `android.alwaysPrepared` | **R**: временное подавление Intruders ради базового действия реализовано; восстановление состояния после вложенных Attack/Encounter/конца игры не сертифицировано. | [actions2.mjs:498](../nemesis/shared/engine/actions2.mjs#L498) |
| Компьютерные навыки / `android.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Деактивация / `android.deactivation` | **OK в `CARD-05`**: Attack card снимается с колоды до выбора реакции; scenario verifies reveal/order path. Остальные Attack/Deactivation outcomes не исчерпаны. | [combat.mjs:28](../nemesis/shared/engine/combat.mjs#L28) |
| Подрыв / `android.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Быстрый ремонт / `android.fastRepairs` | **R**: ремонт/Engine/Door-ветки есть; Door-выбор локальный. Все варианты ремонта equipment и персонажные исключения не сертифицированы. | [actions.mjs:239](../nemesis/shared/engine/actions.mjs#L239) |
| Вмешательство / `android.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Подзарядка / `android.powerUp` | **R**: UPS max3/max5 lifecycle, activation and death at zero are represented (`ANDROID-QUEST-01`, `ANDROID-03`, `START-11`); this card's exact +2/limit and all action windows need targeted tests. | [actions2.mjs:522](../nemesis/shared/engine/actions2.mjs#L522) |
| Обход протокола / `android.protocolOverride` | **R**: расход UPS/эффект заведены; все напечатанные целевые ограничения/активированная UPS side не сертифицированы. | [actions2.mjs:536](../nemesis/shared/engine/actions2.mjs#L536) |
| Поиск / `android.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Самопочинка / `android.selfRepair` | **R**: отдельный ремонт существует; обычное лечение не ограничено Synthetic, весь правильный набор разрешённых предметов и AND/OR требует сценариев. | [actions2.mjs:554](../nemesis/shared/engine/actions2.mjs#L554) |

### 19.13. Заключённый / Convict

Оригинал: [ActionDeck_Convict](../Nemesis/Колоды/B2AC283975741A850DF481D6ADF3A9F20FF3E810_ActionDeck_Convict.png); определения: [cards.mjs:528](../nemesis/shared/data/cards.mjs#L528).

Cuffs start with 6 markers and the Original/Redux last-marker flip is checked (`START-01`, `CONVICT-CUFFS-02`); Duck and Cover exposes the printed redirect reaction (`CARD-04`). Other Cuffs/Pipe interactions and reaction targets remain open.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Удар! / `convict.bash` | **R**: Cuffs start with 6 (`START-01`) and Original/Redux flip behavior exists (`CONVICT-CUFFS-02`); Bash's marker/extra-hit alternatives need targeted scenarios. | [actions2.mjs:580](../nemesis/shared/engine/actions2.mjs#L580) |
| Лови! / `convict.catchThis` | **R**: расход Heavy Item/атака есть; все разрешённые Items/цели/kill-check не сертифицированы. | [actions2.mjs:586](../nemesis/shared/engine/actions2.mjs#L586) |
| Подрыв / `convict.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Пригнуться / `convict.duckAndCover` | **OK по наличию**: карта определяет redirect и общий dispatcher показывает реакцию (`CARD-04`). Полное разрешение перенаправления/доплаты на реальной атаке требует отдельного теста. | [actions.mjs:236](../nemesis/shared/engine/actions.mjs#L236) |
| Вмешательство / `convict.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Запугивание / `convict.intimidate` | **R**: взаимодействие с Character есть; все разрешённые расходы/выборы/отказы не сертифицированы. | [actions2.mjs:596](../nemesis/shared/engine/actions2.mjs#L596) |
| Ремонт / `convict.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `convict.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `convict.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Вспыльчивость / `convict.shortTemper` | **R**: реакция существует; все источники повреждений/выбор ответного эффекта не сертифицированы. | [actions2.mjs:613](../nemesis/shared/engine/actions2.mjs#L613) |

### 19.14. Психолог / Psych

Оригинал: [ActionDeck_Psych](../Nemesis/Колоды/BA7E87F1D961D141890BF92902C1E72716413A5E_ActionDeck_Psych.png); определения: [cards.mjs:549](../nemesis/shared/data/cards.mjs#L549).

Oculobe Connections/global targeting уже представлены `connectedTo` и global-room handlers; проверять нужно полноту consent, grant, spend, expiry и все card types, а не отсутствие системы.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Компьютерные навыки / `psych.computerSkills` | **OK по типу Action**, `CARD-02`: карта исполняет Room Action, не Computer Action; общий handler используется одноимёнными cards. Все персонажные ограничения остаются отдельно. | [actions.mjs:224](../nemesis/shared/engine/actions.mjs#L224) |
| Подрыв / `psych.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Без паники / `psych.dontPanic` | **R**: реакция существует; все допустимые источники/цели/окна не сертифицированы. | [combat.mjs:28](../nemesis/shared/engine/combat.mjs#L28) |
| Сканер эмоций / `psych.emotionScanner` | **R**: handler consults Oculobe `connectedTo` for cross-room target eligibility (`actions2.mjs:773–796`); full connected-token lifecycle and private reveal/consent cases need tests. | [actions2.mjs:631](../nemesis/shared/engine/actions2.mjs#L631) |
| Вмешательство / `psych.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Помощь / `psych.lendAHand` | **R**: Oculobe handler grants Connection tokens when another Character accepts; payer/recipient choices and token lifecycle are implemented but not fully covered by scenario tests (`actions2.mjs:846–858`). | [actions2.mjs:648](../nemesis/shared/engine/actions2.mjs#L648) |
| Ремонт / `psych.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `psych.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `psych.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Будьте любезны / `psych.wouldYouKindly` | **R**: handler exists and Oculobe `connectedTo` can permit global target reach; control/selection/consent and non-Oculobe paths are not fully tested. | [actions2.mjs:348](../nemesis/shared/engine/actions2.mjs#L348) |

### 19.15. Охотник за головами / BountyH

Оригинал: [ActionDeck_BountyH](../Nemesis/Колоды/BBB4D9E6589EBAF573135459B8C091DD7B0B30E8_ActionDeck_BountyH.png); определения: [cards.mjs:570](../nemesis/shared/data/cards.mjs#L570).

`bountyRifle` не имеет не напечатанного +1 (`START-09`); Laika защищена от свободного Drop (`INV-05`). `Canine Upgrades` есть как Quest и отдельный 1-Hit вариант проверен, но весь lifecycle remote attack/Search не сертифицирован.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Подрыв / `bounty.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Решимость / `bounty.determination` | **R**: добор/Knowledge-ветка найдена; все условия комнаты, лимиты и дополнительные эффекты не сертифицированы. | [actions2.mjs:46](../nemesis/shared/engine/actions2.mjs#L46) |
| Вперёд, девочка! / `bounty.goGirl` | **R**: управление Laika есть; весь маршрут/число перемещений/возврат/Noise не сертифицированы. | [actions2.mjs:701](../nemesis/shared/engine/actions2.mjs#L701) |
| Вмешательство / `bounty.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Ремонт / `bounty.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `bounty.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `bounty.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Страж / `bounty.sentinel` | **R**: Sentinel reaction passes through the common reaction dispatcher, including Larva (`COMBAT-01`); Laika's on-board and all Surprise/phase windows need dedicated coverage. | [combat.mjs:28](../nemesis/shared/engine/combat.mjs#L28) |
| Тактический манёвр / `bounty.tacticalMove` | **R**: Move/расход ammo/сопровождение Intruder представлены; все допустимые выборы и реакции не сертифицированы. | [actions2.mjs:717](../nemesis/shared/engine/actions2.mjs#L717) |
| Уязвимое место / `bounty.weakSpot` | **R**: +1 Hit к Shoot/Melee представлен; weapon-specific, Queen и reaction combinations не сертифицированы. | [actions.mjs:106](../nemesis/shared/engine/actions.mjs#L106) |

### 19.16. Капитан / Captain

Оригинал: [ActionDeck_Captain](../Nemesis/Колоды/F69F4A32D66D21E153355C9951B18A8A6BCA9DE4_ActionDeck_Captain.png); определения: [cards.mjs:591](../nemesis/shared/data/cards.mjs#L591).

Authority reaches a remote Character through an open Intercom (`CARD-08`); Old Six Shooter is restricted to Cartridge reload (`CARD-04/04b`). Remaining choice/consent and Intercom activation boundaries are not exhaustive.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Полномочия / `captain.authority` | **R**: Intercom expands Authority target to any Room, `CARD-08` verifies it; draw/choice ownership and refusal timing still require deeper scenarios. | [actions2.mjs:327](../nemesis/shared/engine/actions2.mjs#L327) |
| Прикрывающий огонь / `captain.coveringFire` | **T — `SUPPORT-BELT-09`** exercises the shared-ammo payment from an empty magazine. Companion consent, escape-attack prevention and movement routes remain **R**. | [actions.mjs:122](../nemesis/shared/engine/actions.mjs#L122) |
| Подрыв / `captain.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Веер / `captain.fanning` | **T — `SUPPORT-BELT-03`**: two rounds supplied by Autoloader Belt are spent for two Hits against the chosen Adult. Multi-target allocation, Queen and broader kill-check combinations remain **R**. | [actions2.mjs:349](../nemesis/shared/engine/actions2.mjs#L349) |
| Вмешательство / `captain.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Мотивация / `captain.motivation` | **R**: Intercom global-room target path exists (`actions2.mjs:412–413`); target choice/consent and decline paths are not fully scenario-tested. | [actions2.mjs:367](../nemesis/shared/engine/actions2.mjs#L367) |
| Перезарядка / `captain.reload` | **R**: особый refill Six Shooter есть; это не подтверждает соблюдение запрета других способов reload самого оружия. | [actions2.mjs:373](../nemesis/shared/engine/actions2.mjs#L373) |
| Ремонт / `captain.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `captain.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `captain.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |

### 19.17. Выжившая / Survivor

Оригинал: [ActionDeck_Survivor](../Nemesis/Колоды/9FA9FC49B860DC6F61A753CAF7F9F5291A0E4036_ActionDeck_Survivor.png); определения: [cards.mjs:612](../nemesis/shared/data/cards.mjs#L612).

Favorite Weapon is a closed Quest gated by the blue Time-track window, not an automatic round-8 replacement (`items.mjs:544`, `turn.mjs:123`); exact boundary/activation timing still needs a direct scenario.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Всегда готова / `survivor.alwaysPrepared` | **R**: временное подавление Intruders ради базового действия реализовано; восстановление состояния после вложенных Attack/Encounter/конца игры не сертифицировано. | [actions2.mjs:498](../nemesis/shared/engine/actions2.mjs#L498) |
| Подрыв / `survivor.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Отчаянная атака / `survivor.desperateAttack` | **R**: усиленный melee и discard Item против ответа есть; все последующие Attack/Queen/реакции не сертифицированы. | [actions3.mjs:54](../nemesis/shared/engine/actions3.mjs#L54) |
| Отвлечение / `survivor.distraction` | **R**: расход Item + Noise в соседней комнате есть; все допустимые предметы/ограничения/реакции не сертифицированы. | [actions.mjs:181](../nemesis/shared/engine/actions.mjs#L181) |
| Вмешательство / `survivor.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Упрямство / `survivor.obstinate` | **R**: draw по Wounds до 7 и обмен Item на лечение есть; все выбираемые Items/ограничения не сертифицированы. | [actions3.mjs:78](../nemesis/shared/engine/actions3.mjs#L78) |
| Ремонт / `survivor.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `survivor.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `survivor.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Вентиляция / `survivor.vents` | **R**: специальное движение использует сверенный список Tech Entrances (`MAP-01`); все Attack/Noise и Phantom-ветки не сертифицированы. | [actions3.mjs:96](../nemesis/shared/engine/actions3.mjs#L96) |

### 19.18. Ксенобиолог / Xeno

Оригинал: [ActionDeck_Xeno](../Nemesis/Колоды/5AAE828BF29DE3F3D002B8772E8B1EC190352777_ActionDeck_Xeno.png); определения: [cards.mjs:633](../nemesis/shared/data/cards.mjs#L633).

Probe Arm теперь отражает один Malfunction marker на Armor и проходит обычный damage kill-check (`actions3.mjs`, `ITEM-07` pattern); исследовательские Hits общего resolver требуют отдельной сверки. `researchEquipment` представлен Quest с активационными требованиями, но не сертифицированы его точные printed active effects.

| Карта / ID | Поимённый verdict | Основной код |
|---|---|---|
| Подрыв / `xeno.demolition` | **OK по напечатанной области**: карта говорит “Destroy 1 Closed Door” без ограничения комнаты; общий handler предлагает любую закрытую дверь. `CARD-DEMO-01` проверяет не-соседний коридор; прочие door states не матрично покрыты. | [actions.mjs:85](../nemesis/shared/engine/actions.mjs#L85) |
| Полевой опыт / `xeno.fieldExperience` | **OK в `ITEM-07`**: non-Fire 1 Hit вызывает обычный combat kill-check. Другие попадания/Intruder ranks остаются непроверенными. | [actions3.mjs:117](../nemesis/shared/engine/actions3.mjs#L117) |
| Вмешательство / `xeno.interruption` | **OK in `CARD-INTERRUPTION-01/02`**: another active Character in the same Room may cancel a played card or Item after its cost; a one-use Item is still discarded. `Augmented Body` suppresses the window (`augmented-body.test.mjs`). Pass, timing edge cases and nested continuation chains remain open. | [turn.mjs:179](../nemesis/shared/engine/turn.mjs#L179) |
| Сверхразум / `xeno.overmind` | **R**: Probe Arm malfunction marker can be removed and Intruder control is implemented; every direction, destination legality and reaction chain is not certified. | [actions3.mjs:127](../nemesis/shared/engine/actions3.mjs#L127) |
| Феромоны / `xeno.pheromones` | **R**: reaction handler is reached through the shared Larva dispatcher; Tissue payment, eligible contexts and other Encounter cases are not exhaustively tested. | [actions3.mjs:158](../nemesis/shared/engine/actions3.mjs#L158) |
| Ремонт / `xeno.repairs` | **OK по оплате**, `COST-02`: дополнительный discard за снятие Malfunction запрашивается; Door-ветка локальна. **OK по коду**: Door-ветка локальная (`actions.mjs:63–65`), не глобальная. | [actions.mjs:100](../nemesis/shared/engine/actions.mjs#L100) |
| Отдых / `xeno.rest` | **R**: базовые Rest/Infection есть, `OK-06` подтверждает только обычную Infection; весь Rest и исключения персонажей не сертифицированы. | [actions.mjs:104](../nemesis/shared/engine/actions.mjs#L104) |
| Поиск / `xeno.search` | **OK по доступности Room item sets**: сверка всех 21 tiles — `ROOM-05/06`; `INV-01` подтверждает скрытие Light Item identities. Сценарии overflow при заполненной руке всё ещё требуют отдельного тестирования (`QUEUE-03`). | [actions.mjs:105](../nemesis/shared/engine/actions.mjs#L105) |
| Вивисекция / `xeno.vivisection` | **OK по общему kill-check resolver**: Tissue damage и Probe Arm marker ветки передаются в `card.fieldExpHit` с обычной `dealHits` проверкой; прямого end-to-end теста именно `vivisection` ещё нет. Все выборы цели/Tissue count остаются R. | [actions3.mjs:165](../nemesis/shared/engine/actions3.mjs#L165) |
| План работ / `xeno.workspacePlan` | **R**: Computer/Knowledge branches exist and room icon mapping is verified (`ROOM-05/06`); reward ordering and cross-checks with the separate Research Equipment Quest need targeted scenarios. | [actions3.mjs:183](../nemesis/shared/engine/actions3.mjs#L183) |

## 19.19. Колоды атак и событий (раунд 5, 2026-12-17)

Сверка только по тексту (`docs/texts/`): изображения не открывались. Подробности — в
[NEMESIS_AUDIT_HANDOFF_2026-12-16.md](NEMESIS_AUDIT_HANDOFF_2026-12-16.md), раздел «Раунд 5».

| Колода | Вердикт | Код / данные |
|---|---|---|
| Атаки Redux (15) | **OK**: стойкость, строки ADULT/DRONE/QUEEN и тексты совпадают с OCR `Колода атаки.png`. | [cards.mjs:14](../nemesis/shared/data/cards.mjs#L14) |
| Атаки оригинала (20) | **OK** по транскрипции; **U** — «Трансформация» (origAtk10/16): на листе «Замените Ползуна на Охотника… Трутень проводит Внезапную Атаку», в движке Ползун заменяется Дроном и он же атакует. | [original-cards.mjs](../nemesis/shared/data/original-cards.mjs) |
| Атаки карноморфов (20) | **OK**: состав 7 эффектов, пары стойкости метагоргер/остальные и семь текстов сверены с транскрипцией и `carnomorphAttackEffects`. | [carnomorphs.mjs:21](../nemesis/shared/data/carnomorphs.mjs#L21) |
| Атаки хитридов (20) | **OK по листу**: `Хитриды Lockdown SG Атака Лицевая сторона RUS.jpg` (6+6+6+2 карты) прочитан кропами. Стойкость построчно: 3,5,2,2,3,3 / 3,4,5,4,5,2 / 6,3,5,4,4,5 / 5,6; эффекты: заражение×2, удар×4, порез×3, бросок×2, маленький росток×2, окутывание×2, ложноножка×2, шипы×2 — все 20 совпадают с `CHYTRID_ATTACK_CARDS`. Пиктограммы типов читаются как 1–3 значка на карту, и там, где они видны (карты 1, 2, 4, 5, 6), число значков равно числу типов в `targets`; смысл самих глифов (трилистник / вертушка) остаётся графическим. | [chytrids.mjs:16](../nemesis/shared/data/chytrids.mjs#L16) |
| Атаки кошмаров (20) | **OK по листу**: `Сеятели Бездны - Атака.png` (4 ряда × 5 карт) прочитан кропами. Стойкость построчно: 6,2,2,2,4 / 5,3,3,5,4 / 4,«отступление»,5,6,4 / «отступление»,«отступление»,2,3,4; эффекты (frenzy×2, intimidation×4, division×2, devourMind×2, cut×3 + отступление, horror×2 + отступление, bite×3 + отступление) — все 20 карт совпадают с `VOID_ATTACK_CARDS`, включая `sheetIndex`. Тест: `voidseeders.test.mjs` «attack artwork follows physical sheet effect and toughness». | [voidseeders.mjs:20](../nemesis/shared/data/voidseeders.mjs#L20) |
| События Redux (20) | **Исправлено 2**: «Защита яиц» (дрон только за яйцо в руках + печатный приоритет цели), «Вылупление» (жетон личинки только если яйцо реально сброшено; «Лабораторный планшет» = запас Гнезда, тайл Гнезда + 21.6). Остальное — **OK** (движение, полоса броска, `reshuffle`, двойной ход «На охоте», «до 3» жетонов Королевы, капсула №1, низшая горящая комната). Число значков (3) сверено с тайлами комнат; номера коридоров сверены по арту листа `EventDeck.png` (4 ряда × 5 карт, читались кропами: «Взлом»→1, «Повреждение огнём»→2, «Отстрел капсулы»→3, «Легковоспламеняющиеся соединения»→4, «Вылупление»→1, «Отказ жизнеобеспечения»→2, «Неисправность»→3, «Короткое замыкание»→4 — совпадает с `cards.mjs`); цвета значков в тексте тоже прочитаны (🟢🟢🟢 у «Отказа жизнеобеспечения», 🔴🔴🔴 у «Системного отказа»). | [events.mjs:340](../nemesis/shared/engine/events.mjs#L340) |
| События оригинала (20) | **Исправлено 3**: «Затаившиеся»/«Разрушающее пламя» (движение Adult, а не Drone), «Охота» (двигает Adult — печатное «Трутней»), из текста «Неисправности» убрано добавленное «без поломки». Номера коридоров, типы и `finish` — **OK**. | [original-cards.mjs:7](../nemesis/shared/data/original-cards.mjs#L7) |
| События карноморфов (20) | **OK**: коридор, типы, `self`/`remove`, тексты и обработчики (включая снятие огня). | [carnomorph-events.mjs](../nemesis/shared/data/carnomorph-events.mjs) |
| События хитридов (20) | **OK по числам, порядку и `remove`**. Карты 3, 7 и 13 ничего не делают по напечатанной адаптации («весь корабль без энергии», фишка времени односторонняя) — это решение правила, а не заглушка; текст карт объясняет это игроку. | [chytrids.mjs:33](../nemesis/shared/data/chytrids.mjs#L33) |
| События кошмаров (20) | **OK**: сверено по OCR `SHEETS_DLC.md` (`Сеятели Пустоты - События.png`) — состав, условия, `remove`/`shuffleDiscard`. | [voidseeders.mjs](../nemesis/shared/data/voidseeders.mjs) |

Регрессии: `nemesis/tools/round30.test.mjs` (9 тестов) и `nemesis/tools/round31.test.mjs`
(7 тестов: поломки по 19.3, запрет пустых запросов, «Ключ эвакуации»/граната без цели), плюс
обновлены `round27.test.mjs` (печатное «Трутней» = Adult) и `audit.test.mjs` `EVENT-06`
(равенство по всем картам в руке, правило 8.5).

## 19-quater. Починка предмета с жетоном (19.4)

«Тактический топорик» после удара получал жетон поломки **и** скрытый флаг «использован», который
переживал починку: починенный топорик больше не предлагался в ближнем бою. По 19.4 ограничитель —
сам жетон: пока он лежит, предмет не используется, после снятия жетона предмет снова работает, а
второй жетон уничтожает предмет (`breakWeapon`). Флаг убран, починка «Должно работать» его очищает.
Тест: `rooms-attacks-items.test.mjs` `HATCHET-REPAIR`.

## 19-ter. Обмен предметами (14.7)

Правило 14.7 говорит именно об **обмене**: «Characters in your Room may agree to exchange Items and
Heavy Objects with you». До раунда 10 обмен был односторонним — можно было только отдать. Теперь после
согласия получатель выбирает, что отдать взамен (или «Ничего — просто принять»), и обе передачи
применяются одной операцией `trade.apply` с проверкой грузоподъёмности **у обеих сторон**.
Ограничения сохранены: запертые карты (`armGun`, `laika`) не предлагаются, патроны отдельно не
передаются, отказ ничего не двигает. Тесты: `nemesis/tools/trade.test.mjs` `TRADE-01..05`.

## 19-bis. Раунд 10: мёртвые данные и низ колоды

- **Найдена и починена мёртвая карта.** Уязвимость кошмаров «Сильные убеждения» (`strongBeliefs`) не была
  реализована нигде: `faceModifier` для Кошмаров не передавался, поэтому карта, вытянутая из колоды
  уязвимостей, не делала ничего. Теперь при атаке Кошмаров пустая грань оригинального кубика боя
  считается попаданием (`combat.mjs`, ветка `dealHits` для `voidseeders` + `originalDealHits`),
  текст карты приведён к напечатанному. Тест: `voidseeders.test.mjs` «Сильные убеждения».
  В Redux-правилах пустой грани у кубика боя нет, поэтому карта действует в оригинальных правилах —
  это факт правила, а не пропуск.
- **Появился страж от целого класса ошибок:** `nemesis/tools/data-wiring.test.mjs`
  - `WIRE-01` — у каждой карты персонажа/общей/компьютера есть `OPS['card.<effect>']` либо явная
    ссылка по имени в реакционной проводке (реакции: «Stop It!», «Страж», «Не паниковать»,
    «Отключение», «Незаметность», «Ещё одна мелочь»);
  - `WIRE-02` — каждое значение `ITEMS[*].use` имеет `case` в интерпретаторах, каждая карта лежит
    в известной колоде;
  - `WIRE-03` — каждая уязвимость/адаптация/мутация (базовая, кошмары, хитриды, карноморфы) названа в движке;
  - `WIRE-04` — каждый эффект события назван в движке.
  `WIRE-03` — это ровно тот тест, который поймал бы `strongBeliefs`.
- **`SEARCH-01..03`** (`nemesis/tools/search-deck.test.mjs`) закрывают вопрос «низ колоды»: невыбранные
  карты поиска уходят под низ, Redux-комнаты не истощаются, оригинальные — истощаются по печатному запасу.
- **36 целей сверены по арту**: корпоративный и личный листы целей прочитаны кропами, каждое печатное
  условие совпало с `checkObjective` (`endgame.mjs`), включая «Безупречный», «Погоню», «Карантин»,
  «Охотника за трофеями», «Скрягу», «Приоритет один» и «Идеальный образец».

## 19-quinquies. Раунд 11: Bug Hunt, счётчики логова, Redux-карноморфы по листам

- **Bug Hunt** переведён с порога «создано 4 туши» на печатную семантику: считаются туши, лежащие на
  корабле и переносимые персонажами, и любая туша, ушедшая из игры другим путём (съедена карноморфом,
  уничтожена вместе с кораблём при 22.2), ломает условие. Запас туш — компонент коробки, его числа нет
  ни на одном листе репозитория, поэтому он параметр партии `carcassSupply` (по умолчанию 4).
  Тесты: `OBJ-15` (три ветки + партия с меньшим запасом).
- **Счётчики предметов у логова кошмаров** — тоже параметр партии `lairTokenItems` (по умолчанию 2/3/3):
  правила прямо говорят «установите значение счётчика на число, указанное на этом жетоне», а число
  печатается на физическом жетоне. Тест в `voidseeders.test.mjs`.
- **Redux-карноморфы сверены по листам** (`Nemesis/dlc/Redux Карноморфы`):
  - колода атак: 8 замыслов (BASH 2, BITE 4, DEVOUR 2, MISS 1, REGURGITATE 2, SLASH 3, SPAWN 2,
    WHIPLASH 4 = 20) — совпадает с компонентной заметкой набора и с листом; построчные тексты
    BASH / BITE / DEVOUR / REGURGITATE / SLASH / SPAWN / WHIPLASH прочитаны кропами;
  - **найдена и исправлена ошибка данных**: у карты «Рвота» (REGURGITATE) блок FLESHBEAST/МЯСНИК на
    печати общий и включает «снимите 1 жетон ранений с атакующего», а в данных у мясника этого эффекта
    не было. Заодно `rxHeal` для мясника больше не обнуляет всю шкалу: DEVOUR снимает все жетоны,
    REGURGITATE — ровно один. Тест `RXSET-04b`;
  - колоды мутаций (12 карт) и адаптаций (8 карт) сверены по листам: состав, названия и все пассивные/
    активные/реакционные тексты совпадают с `RX_CARNOMORPH_MUTATIONS` / `RX_CARNOMORPH_ADAPTATIONS`;
  - колода мясника: 12 карт (три лица по 2 копии — «сбрось 1 → отгоните мясника», «сбрось 2 →
    заражение», «сбрось 3 → 2 метагоргера»), значения «сбрось N» 0/1/2/3 совпадают с листом;
  - жетоны: заметка «Метагоргер — 3x2, 5x1; шамблер — 3x4, 5x3, 4x2; флешбист — 5x4, 3x3; мясник —
    3x3, 5x4» читается как «<количество>x<значение>» и совпадает с `RX_CARNOMORPH_TOKENS` построчно.
    Тест `RXSET-02b`;
  - колода событий (20 карт): лист прочитан целиком (4 ряда по 5), порядок карт, полоса движения
    (ближайший / по коридору с номером / без движения / дважды ближайший) и финальная политика
    (перемешать колоду / сбросить) совпадают с `RX_CARNOMORPH_EVENT_CARDS` построчно. Тест
    `RXSET-EVENT-SHEET`.

## 19-sexies. Раунд 12: рулбук Redux-карноморфов прочитан целиком — и движок исправлен

До этого раунда сверялись только карты и жетоны. Правила набора (`Nemesis/dlc/Redux Карноморфы/…Rulebook.pdf`,
страницы 2–6; текст распознан из самого PDF) читались заново, и по ним нашлись расхождения — все закрыты:

- **Состав мешка (стр. 2, «01 Setup»)**: печать — «1 пустой, 3 глодателя + 1 за каждого персонажа,
  1 падальщик, жетонов мясника нет»; пример в рамке: для четырёх персонажей 1 + 7 + 1 = 9 жетонов.
  Движок раздавал 1 пустой + 5 глодателей + (5 + число персонажей) взрослых. Исправлено; тест `RXSET-02`.
- **Развитие мешка — две стороны планшета (стр. 5–6, «09»)**: у движка была одна общая таблица.
  Теперь работает `state.butcherAwake`:
  - МЯСНИК СПИТ: мясник → ничего; падальщик/зверь → **+1 жетон мясного зверя**; глодатель → +1 падальщик;
    пустой → +2 падальщика, пустой обратно в мешок.
  - МЯСНИК ПРОБУЖДЁН: мясник → активация (жив и вне поля → в Гибернаториум **без столкновения и без
    внезапной атаки**; мёртв → +1 падальщик и жетон уходит из игры); падальщик/зверь → **+1 мясник**,
    пока мясник жив, иначе +1 мясной зверь; глодатель → +1 падальщик.
  Тесты `RXSET-03`, `RXSET-03b`.
- **Пробуждение мясника (стр. 5, «08»)**: мясной зверь, который кормится и вырастает в мясника, обязан
  перевернуть планшет и положить жетон мясника в мешок. Добавлено `awakenButcher()`.
- **Столкновение с жетоном мясника (стр. 2)**: если мясник уже на поле — он активируется, второй фигурки
  не появляется; если мясник мёртв — вместо него ставится падальщик, а жетон убирается из игры, а не
  возвращается в запас. Тест `RXSET-34`.
- **Действие мутации (стр. 3, «03»)**: «сбросьте 1 карту заражения и получите фишку мутации… **не
  сканируйте** сброшенную карту». Движок сканировал карту и менял эффект от результата. Теперь в Redux
  сканирования нет, эффект — только напечатанный «Активный» блок. Тест `RXSET-30`.
- **Карта мутации открывается сразу** при получении («Reveal the chosen card immediately»). Тест `RXSET-30b`.
- **Пассивные эффекты мутаций**: «Изворотливость» (проход через закрытые двери) не работала вовсе —
  добавлена; «Обострённые чувства» работали как платное действие со сканированием и позволяли выбрать
  любой результат — теперь это бесплатный пассивный переброс (два броска, выбрать один). Тесты
  `RXSET-31`, `RXSET-32`.
- **Технические коридоры (стр. 5, «07»)**: мясной зверь, как и мясник, не может уйти в техкоридоры;
  заблокированное движение не кладёт жетон в мешок. Тест `RXSET-33`.
- **Финальная проверка заражения (стр. 6, «10»)**: шаг 2 требует сначала получить 1 карту заражения,
  и только потом тасовать колоду, сброс и руку вместе с ней и брать 4 карты. Добавлено; тесты в
  `dlc.test.mjs` переписаны под печатную процедуру.

## 19-septies. Раунд 12: «Кошмары» — жетоны на двигателях и урон от огня

- **Жетоны исследования на двигателях** (правила «Кошмаров», стр. 4, шаг 4: «…а также на каждый
  двигатель (не забудьте, что в двигателях нет предметов)»). Движок клал жетоны только на отсеки.
  Теперь все три двигателя получают закрытый жетон, он открывается при входе, счётчик предметов там
  не выставляется — значит, логово в двигателе поиска не даёт. Тест `VOID-SET-13`.
- **Урон от огня кошмарам и логовам** (правила, стр. 6, шаг 7). В обычном шаге огня «Кошмаров»
  процедура была верной, но общая функция урона без броска (`originalApplyWounds`, огонь от событий,
  предметов, взрывов) отправляла логово и кошмары в таблицу классических чужих, где для них нет строк:
  в итоге они не получали ни урона, ни проверки. Теперь такие цели идут в процедуру набора:
  таящийся — две карты по меньшему значению, крадущийся и логово — по большему, шепчущий — одна
  карта, гнетущий — без урона, стрелка отступления отменяет уничтожение. Тесты `VOID-SET-14`, `VOID-SET-15`.
- **Пул 17 жетонов пришельцев** («Количество жетонов.txt»: 3×«1», 5×«2», 6×«3», 3×«4») — это жетоны
  кошмаров со значением порога внезапной атаки, а не счётчики предметов логова: правила прямо говорят,
  что число счётчика печатается на самом жетоне логова, а жетонов логова всего три. Расхождение
  «1 пустой, 16 кошмаров» в правилах и 17 значений в описи задокументировано в `dlc.mjs`.

## 19-octies. Раунд 13, одним проходом: листы «Кошмаров» прочитаны по картам, три ошибки закрыты

Проход шёл по реестру компонентов (`docs/NEMESIS_COMPONENT_LEDGER.md`) сверху вниз, без «отложено
на следующий раунд». Что найдено и закрыто:

- **Колода паники, карты 11–12 «Разрывая повязки».** Движок отдавал редакцию Redux («потеряйте
  1 здоровье, затем получите тяжёлую травму по порогам 3/6/9»), а на листе напечатано: «Нанесите
  себе 1 лёгкую рану и откройте 1 перевязанную тяжёлую рану». Теперь рана **открывается**: карта
  уходит из `dressed` обратно в `wounds`, новая из колоды травм не берётся; если перевязанных ран
  несколько — выбор за игроком (`void.reopenWound`). Тесты `VOID-SET-18` и три сценарных теста
  «разрывая повязки».
- **Колода паники, карты 13–14 «Саботаж».** Движок писал «счётчик предметов отсутствует в Redux:
  эффект пропущен» — в «Кошмарах» счётчик есть (играются оригинальные жетоны отсеков). Теперь
  счётчик отсека ставится на 0 (`itemsLeft = 0`, `itemsDepleted`), а в отсеке без счётчика эффект
  честно сообщает об этом. Тест там же.
- **Колода атак: порядок листа.** `attackSheetOrder` был перемешан (`0,1,3,4,2,8,…`), из-за чего
  девять карт показывали чужую рубашку. Лист читается 5×4 слева-вправо, таблица движка уже
  совпадала с печатью построчно — порядок стал тождественным. Тест `VOID-SET-17` проверяет силу
  каждой карты по её месту (6,2,2,2,4 / 5,3,3,5,4 / 4,↩,5,6,4 / ↩,↩,2,3,4).
- **Колода атак: глифы целей.** Легенда взята из правил набора (стр. 2: «символы кошмаров —
  таящийся, шепчущий, крадущийся, гнетущий») и сверена с треком безумия, где 1 — таящийся,
  2–3 — шепчущий, 4 — крадущийся, 5 — гнетущий. Глифы: полумесяц, две доли, три доли, три доли в
  кольце. По картам: «Бешенство» ×2 и «Ужас» ×2 — крадущийся + гнетущий; «Укус» ×4 — шепчущий +
  крадущийся + гнетущий; «Поглощение разума» ×2 — только гнетущий; «Устрашение» ×4 и «Порез» ×4 —
  все четыре; **«Разделение» ×2 — без глифов**, то есть карта не ограничена типом (раньше стояло
  «таящийся, шепчущий»). Ограничение размера фигурок остаётся за `spawnIntruder`.
- **Колода событий: порядок и номера коридоров.** `eventSheetOrder` сдвигал последние пять карт.
  Номера коридоров прочитаны по значкам: 4,1,4,1,4 / 2,1,3,1,1 / 4,3,4,3,3 / 1,2,2,2,3, а нижний
  ряд — «Паническая атака» ×3 и «Шёпот» ×2. Порядок стал тождественным, тест листа событий
  обновлён под печатные номера.
- **Счётчики логова и запас туш — в лобби.** Оба числа печатаются на компонентах (жетоны «логово»,
  коробка карноморфов), поэтому остаются параметрами стола, но теперь их видно и можно задать в
  лобби: «Счётчики предметов у логов» (три числа через «/») для «Кошмаров» и «Запас туш чужих» для
  карноморфов. Сервер принимает только `d/d/d` и целое 0–99 и передаёт их в `createGame`; тест
  `LOBBY-COMP-01`.
- **Глифы событий классифицированы по пикселям.** Каждый символ на всех 20 картах сравнивался
  (нормированная кросс-корреляция 40×40) с четырьмя эталонами, снятыми с карты «Устрашение», где
  напечатаны все четыре типа подряд в порядке легенды. Проверка метода: тот же классификатор
  воспроизводит весь лист атак построчно (полумесяц→таящийся, две доли→шепчущий, три доли→
  крадущийся, три доли в кольце→гнетущий), находит «Поглощение разума» = гнетущий, «Бешенство» и
  «Ужас» = крадущийся + гнетущий, «Укус» = шепчущий + крадущийся + гнетущий и **ноль глифов** у
  «Разделения». На событиях порог 0.58 даёт ровно печатное число символов на каждой карте, и все
  двадцать наборов совпали с данными движка. Тест `VOID-SET-19`.
- **Проверено без изменений:** колода паники целиком (пороги 2/3/2/2/3/3/3/3/3/3/2/2/2/2/3/3/5/5/2/4
  и названия совпали с листом), порядок колоды атак, колода событий по названиям, восемь карт
  уязвимостей, трек безумия, состав жетонов.

Что этот проход **не** покрыл и почему это записано, а не спрятано:

- Листы оригинальных карноморфов и хитридов в этом проходе не перечитывались: их числа уже
  закрыты `INV-02`/`INV-03` и тестами наборов, а постраничная сверка эффектов на листах остаётся
  отдельной работой (это не «мелочь»: там 20+20 карт атак/событий и 12 мутаций).
- «Reference conversions» (перенос движения и шума дополнений на полосы Redux) проверены только
  тем, что колоды событий читают номер коридора с печатной полосы; отдельного сценария на каждый
  набор нет.

## 20. Что эта матрица не утверждает

- **182** Action cards (17×10 + CEO×12) перечислены; `CARD-03` проверяет количество CEO, `CEO-01/02` — две дополнительные реакции. Реестр не равен 182 полным успешным сценариям: `R` намеренно ограничивает утверждение.
- Карта с корректным русским текстом может исполняться неверно, а карта с устаревшим текстом Interruption — иметь работающий механизм. Поэтому текст и поведение разделены.
- Не сертифицированы все комбинации оружий/Adaptations, consent, open/closed/destroyed Doors, финальная выживаемость и multiplayer UI.
- Original adjacency graph, все физические тиражи неописанных в `Атака.txt` колод, обороты Encounter tokens и room icons Emergency требуют отдельной проверки. Подтверждённое исправление одного набора карт/комнат не доказывает прочие варианты.
- В ходе аудита внесены gameplay fixes и проверки; список текущей ветки — в `git diff`. Сверка документа остаётся незавершённой.
