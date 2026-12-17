# Nemesis rules audit — handoff for continuation

**Updated:** 2026-12-16 (UTC)
**Repository:** `/home/user/ArcEngine`
**Branch:** `arena/cd908100-arcengine` (active; keep working on this branch)
**Base commit:** `43a77dd44b9c9de642f2afbe5929443889780b3f`
**Purpose:** hand over exactly what was inspected, changed, and exercised in tests, plus the concrete remaining audit queue. This is not a claim that the Nemesis rules audit is complete.

## Start here in the next chat

1. Read this handoff, then `docs/NEMESIS_CARD_AUDIT.md` (20 sections; per-card/per-rule matrix and definitions of `R`/`U` are at its start). The matrix is the current inventory of card rows and remaining audit coverage; it is intentionally not a release sign-off.
2. Inspect the committed diff from the base (`git show --stat --oneline HEAD`, then `git show --format= -- <path>` in short chunks). The diff is broad and had not yet been reviewed line-by-line against every printed source.
3. Continue with the two explicitly open ammo-source questions below, then take each `R`/`U` row in the matrix through source → availability/menu → operation handler → state mutation → regression test. Do not turn a passing test into a rule citation.
4. Preserve the existing branch and commit. Do not reset/revert the current worktree or switch branches.

## Verified source correction: Field Data — Damage Expertise

The local source image is `Nemesis/Колоды/00A1CBBC2294D86D0629AC2747E312B33939C95D_FieldDataDeck.png`. The printed Door instruction says: **“Open or Close 1 Door. Destroyed Doors cannot be Closed using this Action.”** The old implementation offered to close a destroyed Door, and `cards.mjs` described that forbidden effect as allowed. This was a confirmed rules bug, not a speculative test gap.

Corrected in this turn:

- `nemesis/shared/engine/fielddata.mjs`: offers only intact, actual Doors (no destroyed/tech/non-door corridor); resolver independently rejects destroyed Doors and malformed/stale Door answers; Malfunction removal rechecks that the marker still exists; Engine choice is accepted only in an Engine Room at resolution time.
- `nemesis/shared/engine/turn.mjs`: menu availability does not count destroyed Doors as a valid target.
- `nemesis/shared/data/cards.mjs`: corrected the visible Russian card text.
- `nemesis/tools/audit.test.mjs`: `FD-10`, `FD-10b`, `FD-10c`, alongside `FD-08/11`, cover destroyed-only boards, forged selection, intact remote Door, Engine-room restriction, empty board and remote Malfunction.
- `docs/NEMESIS_CARD_AUDIT.md`: corrected the card row and names the exact test coverage.

The source and these tests were checked directly. They establish these tested cases only; the matrix identifies other rows/combinations needing source-and-handler review.

## Sources personally inspected during this audit segment

- **Field Data sheet:** the image above; exact Damage Expertise sentence recorded above. The same sheet was read as a 3×6 sheet, including Advance Tactics, Asymptomatic, Behavioral Insight, Circle Strafe, Containment, Critical Analysis, Evasive Maneuvering, Hunker Down, Precision Shot, Predictable Movements, Quick Hands, Rapid Response, Reposition, Resourceful, Restoration, Risk Prevention and Safety in Numbers. Specific behaviors with focused regression scenarios are listed below and cross-referenced in `NEMESIS_CARD_AUDIT.md`; merely reading the other card faces is not treated as proving every branch.
- **Autoloader Belt:** local image `Nemesis/Колоды/B7F6D2AFED7A13162DB406115C75013ADC779379_ItemDeck_Support.png` was inspected. It says Belt markers count as ammunition in any weapon, and Energy Charge may reload the Belt. Implementation changes and focused test scenarios are listed below.
- **Needle Gun / Caffeine Pills / Stimulants:** local card text/images and extracted local text were compared. Caffeine Pills and Stimulants are separate cards. The handoff cannot establish an authoritative general definition of the phrase/category “Stimulant Item” from those sources alone. Current code accepts the specific `stimulants` card plus Reagent and explicitly rejects Caffeine Pills; treat this exact classification as unresolved until the printed Needle Gun/reload rule or an authoritative rules source is checked at sufficient resolution. Tests presently encode the current interpretation; they are not proof of the category rule.
- **Grenade Launcher:** card/data behavior was checked in the local implementation and reload paths. It needs its Grenade charge; generic ammo/reload sources are blocked by `canLoadWith`. `ITEM-03` and `SUPPORT-BELT-07` cover generic reload/Belt rejection; keep checking every caller of `canLoadWith` when continuing.

## Change inventory in the committed work

The complete patch is in this commit; this index explains its themes. Read the actual hunks before changing them.

### Rule data and ordinary/Redux/Original mechanics

- `nemesis/shared/data/cards.mjs`: Needle Gun text/source names and source validation (`Reagent`/`Stimulants`); `Grenade Launcher` restricted to `grenade`; Damage Expertise printed text corrected.
- `nemesis/shared/engine/combat.mjs`, `actions.mjs`, `actions2.mjs`, `original-decks.mjs`, `void-panic.mjs`, and `turn.mjs`: centralized `availableAmmo()`/`spendAmmo()` use for Autoloader Belt across ordinary Shots, alternative ammo-cost actions, action menus, and Original deck actions. The current helper combines an item's ammo with Belt ammo, except Grenade Launcher; spending uses the weapon's own ammo first then the Belt. Normal `noAmmo` attacks do not spend Belt markers merely for attacking; action costs that explicitly require ammo may use Belt markers through a weapon. Relevant regression IDs: `SUPPORT-BELT-01/02/03/04/05/06/07/08/09/10/11`, `SUPPORT-BELT-10` (Original), plus `ITEM-03`. `SUPPORT-BELT-11` directly fires the no-ammo Flamethrower and asserts the normal Shot does not spend Belt markers.
- The same combat/dispatch code also changes and tests: choose among multiple Riotgun Adults (`SUPPORT-RIOTGUN-01`); BF Gun checks the natural face (`SUPPORT-BFGUN-01`); Tactical Armor reduces one Health per whole Attack including Carnomorph/Chytrid multi-part damage (`RXSET-ARMOR-01/02`, `SUPPORT-ARMOR-CHY-01`); combat-roll choice for Precision Shot; weapon-specific shot routing; and defensive/reaction routing. See the dedicated tests and hunks rather than assuming every alternate weapon interaction is covered.
- `nemesis/shared/engine/items.mjs` and `turn.mjs`: Needle Gun consumable loading branch; item availability based on actual target/room/weapon requirements; one-use item handling; Utility Vest's second-item menu rechecks current requirements; Wound/health and Android restrictions; Movement surcharge on Field Data cards; Item option constraints. Regression IDs include `CARD-04b/c/d/e/f/g/h`, `ITEM-REQUIREMENTS-01..05`, `ITEM-UTILITY-VEST-01`, `ITEM-ENGINE-KEY-01`, `ITEM-LOG-CODES-01`, `SUPPORT-EXTINGUISHER-01`, `ITEM-14`.
- `nemesis/shared/engine/fielddata.mjs` plus `events.mjs`: Field Data action/reaction flows (notably Risk Prevention/Inconspicuous/Perimeter for Event-phase encounters, Reaction timing, Precision Shot choice, Room-targeted effects and Movement) with tests `FD-03..19` and `EVENT-06/07/07b/08`; exact per-test boundaries are in `audit.test.mjs` and the matrix.
- `nemesis/shared/engine/events.mjs`: Event-phase Risk Prevention, Inconspicuous and Perimeter reaction chain, including the one-Action-card payment path. Tests: `EVENT-06`, `EVENT-07`, `EVENT-07b`, `EVENT-08`, `SUPPORT-PERIMETER-01`.
- `nemesis/shared/engine/feats.mjs`/`rooms.mjs`: Feat choice and behavior scenarios, Perseverance replacement draws, Requisition, Damage Control, Rush/Traverse, and Hacker/Breach Computer allowance cleanup. Tests are listed under `FEAT-*`, `HACKER-MASTERPLAN-01`, `HACKER-NEURALINK-01`, `FEAT-06` in `audit.test.mjs`.
- `nemesis/shared/engine/core.mjs`, `combat.mjs`, `carnomorphs.mjs`: Tactical Armor handling via `loseAttackHealth()` so its reduction is one point per Attack rather than once per damage sub-effect; covered in the three `RXSET-ARMOR-*` scenarios.
- `nemesis/shared/engine/endgame.mjs`: Ab Ovo, Emergency Post-mortem and Necroscopy analysis flags can be satisfied by another Character; Highest Bidder counts Support Armor worn at escape. Tests: `OBJ-04/05` plus nearby objective audit scenarios.
- `nemesis/shared/engine/original-decks.mjs`: shared-ammo costs for Original Soldier burst, Suppressing Fire, Medic Injection; tested in `nemesis/tools/original-decks.test.mjs` (`SUPPORT-BELT-04/06/10`).
- `nemesis/shared/engine/dlc.test.mjs`, `redux-carnomorphs.test.mjs`, `combat-routing.test.mjs`, `combat-attack-routing.test.mjs`: added Carnomorph/Voidseeder routing, Mimicry eligibility, Attack target selection, reaction ordering/eligibility, Original vs expansion paths, and attack-deck recycling scenarios. The two `combat-*.test.mjs` files were new untracked files before this handoff commit; they are included in it.

### Audit/documentation and tooling

- `docs/NEMESIS_CARD_AUDIT.md`: broad rewrite of old verdicts/status boilerplate and the per-card matrix (sections 1–20). The preamble explicitly defines `T`, `S`, `R`, `U`; section 20 records what the matrix does not establish. Treat `R` as only partial handler inspection and `U` as unverified—not as “OK”. Continue correcting stale row claims when source review demonstrates it.
- `nemesis/tools/audit.test.mjs`, `rooms-attacks-items.test.mjs`, `original-decks.test.mjs`, `redux-carnomorphs.test.mjs`, `dlc.test.mjs`, `cards-mechanics-audit.test.mjs`: added the named regression scenarios above; full filenames and names are searchable with `grep -n '^test(' nemesis/tools/*.test.mjs`.
- `tools/mutation-check.mjs` and `tools/stryker.game.config.mjs`: added a reproducible optional Stryker mutation-testing launcher/config. **Mutation audit was not run.** It mutates `nemesis/shared/**/*.mjs`, runs most tests at concurrency 2 and excludes five harness/slow tests documented in the config. Run `node tools/mutation-check.mjs` if assessing mutation score; do not describe it as already passed.

## Verification actually run against this commit's worktree

- `node --test nemesis/tools/*.test.mjs` — **989 tests, 989 passed, 0 failed, 0 skipped** (2026-12-16; latest full run exited 0 after adding `SUPPORT-BELT-11`; the preceding 988-test run took ~150.1 s).
- `node --test tests/*.test.mjs` — **117 tests, 117 passed, 0 failed, 0 skipped** (2026-12-16, ~1.9 s).
- `node --test --test-name-pattern='FD-10|FD-08' nemesis/tools/audit.test.mjs` — **4 matched tests passed** after the final Damage Expertise changes.
- `git diff --check` — passed after the last code/doc changes.
- These are test-run results, not proof of full rule conformity. The primary-source reviews above and the exact checked cases are the evidence of rule claims.
- Earlier historical totals (986, 985, etc.) are superseded by the current 988-test Nemesis run. Do not cite them as latest.

## Exact outstanding queue (not yet cleared)

These are actionable open items, not general disclaimers. The more granular row-by-row inventory is `docs/NEMESIS_CARD_AUDIT.md` sections 1–20; every remaining `R` or `U` entry there must stay on the worklist until its source, handler and relevant branches have been compared. Sections 19.1–19.18 list the individual Action cards.

1. **Needle Gun source eligibility (priority):** settle whether “Stimulant Item” means only the specific Stimulants card or a broader class. Current data/tests hard-code the specific card, exclude Caffeine Pills, and allow Reagent; local evidence confirms Caffeine and Stimulants are distinct, but did not yield an authoritative general category rule. Inspect the high-resolution printed original/rulebook/source before deciding whether code or tests should change.
2. **Autoloader Belt call-site closure (priority):** the card's shared-ammo statement is visible in the local image, and the listed regression tests exercise many consumers. Finish a code search and source-based checklist for every read/write of weapon `.ammo`, every ammo-cost action, normal vs alternative firing, `noAmmo` weapons, reload sources, broken weapons, and Grenade-only charge. Confirm no bypasses direct `i.ammo` instead of the shared API and no illegal path spends Belt markers. Existing test names above are a partial matrix, not evidence that every call site was checked.
3. **Grenade Launcher source closure:** enumerate every `canLoadWith()` caller/alternate source and verify no generic source can load it, including direct Item-menu use, room reload, Energy Charge/Cables/Computer/Tools/“It Should Work”, and weapon/card paths. `ITEM-03`/`SUPPORT-BELT-07` cover the listed test cases only.
4. **Finish line-by-line diff-to-primary-source review:** before adding this handoff, the working change contained 22 tracked modified files plus 4 new files; this commit adds this handoff as the 27th path. Touched engines include combat, card actions, items, turn/menu, events, feats, rooms, objectives/endgame, field data, Original decks, Carnomorph/Void panic. The test pass has not replaced a manual review of every hunk and its card/rule source.
5. **Continue the per-card matrix, not only the modified cards:** sections 2–19 identify exact remaining `R`/`U` entries. In particular: all Attack/Queen Health effect branches; all Green/Red/Yellow/Support item alternatives and target/consumption boundaries; all 18 Quest Item activated sides; all Field Data and Feat branches; all Adaptations × weapon/Attack combinations; Serious Wounds; Events and Computer cards; all 28 objective predicates; all Room Action tile effects; all 182 Character Action cards. For each, test setup, success, refusal/invalid target, consumption/payment, continuation and cross-expansion branches against the card/rule source.
6. **Specific global coverage not established by the current suite** (also listed in section 20): all physical deck copies for decks whose source sheet does not specify counts; Encounter token backs; all Room tile icons; Original adjacency graph; multiplayer UI/consent/privacy across all prompts; all destroyed/open/closed Door interactions; all weapon × adaptation × expansion combinations; endgame survival/escape matrices; and all outcomes when decks/tokens are exhausted. These are individually scoped tasks; do not report them as passed based on neighboring tests.
7. **Mutation testing:** `node tools/mutation-check.mjs` has not been run. The standard behavioral suites above are green; no mutation score/result exists yet.

## Commit / push

All current Nemesis audit changes and this handoff are intended for the active branch `arena/cd908100-arcengine`. Commit them on that branch and push only `origin arena/cd908100-arcengine`. At handoff time, no work should be on another branch. After pushing, record the resulting commit hash and remote push status below.

### Latest handoff commit

The handoff file is included in the audit commit. Resolve its exact hash with `git log -1 --format=%H`; the push result is reported in the conversation that created it.

## Проверка следующей смены (2026-12-17): что откатано как выдумка

Сверка с печатными картами из `Nemesis/Колоды/*.png` и `Nemesis/Оригинальная игра/Персонажи/*.png`
показала, что часть изменений этой ветки расходится с напечатанными текстами. Откатано/исправлено:

- **Игольник.** *(Откатано 2026-12-17, см. раунд 4: текст листа говорит «Reagent or Stimulant Items».)*
  Тогда: текст карты и `canLoadWith` были сведены к Реагенту, тесты `CARD-04d/04g`, `MECH-WEAPON-02`
  переписаны наоборот.
- **Опыт ремонта (Damage Expertise).** На карте: «Destroyed Doors can be Closed using this Action» —
  ветка `fix:` и текст карты восстановлены (`FD-10`), «нельзя закрыть» было выдумкой.
- **Ab Ovo / Некроскопия / Срочное вскрытие.** *(Откатано 2026-12-17, см. раунд 3 ниже: чтение
  «в повелительном наклонении» было ошибкой.)* Тогда: `analyzedByAnyone` удалён; попутно исправлено,
  что анализ при отсутствии адаптаций не записывался в `state.analyzed` (цель становилась недостижимой).
  `OBJ-02/02b/04`.
- **Огнетушитель.** На карте «Repel 1 Intruder from the Room» — фильтр «только взрослый» убран
  (`SUPPORT-EXTINGUISHER-01`), у Реагента ограничение «взрослый» осталось, как напечатано. Тушение
  пожара в чужой комнате из коммита `d370f95` **отменено** в раунде 4: правило 1.1 делает цель локальной.
- **Инженерный набор.** *(Откатано 2026-12-17, см. раунд 4: правило 1.1 требует локальной цели.)*
  Тогда: добавлен выбор токена в любой комнате (`ITEM-ENG-02`); теперь токен снова убирается только
  в комнате применяющего, защита от пустого меню сохранена.
- **Лечащие предметы.** Требование к применению учитывает другого персонажа в комнате (14.8), а не
  только владельца (`ITEM-REQUIREMENTS-05b`).
- **Тесты.** `blueprints-ui`, `chy-models`, `redux-carnomorphs` читали файлы относительно CWD и падали
  при запуске из `nemesis/`; пути переведены на `import.meta.url`. Набор теперь зелёный из обоих CWD.

Остаётся непроверенным (нужен стол или полноценный прогон): ручные сценарии клиента, «Значимые
предметы» как источник патронов Игольника (в движке нет такой категории), снятие слизи Антисептиком
в оригинальных Карноморфах и все комбинации DLC.

## Раунд 3 (2026-12-17): цели све́рены с печатными листами

Прочитаны оба листа целей — `Nemesis/Колоды/4CA6ADA7…_ObjectiveDeck_Personal.png` и
`…_E8BAEA97…_ObjectiveDeck_Corporate.png` (по 14 карт, сетка 7 столбцов × 2 строки, шаг 650 px) —
и сопоставлены с `OBJECTIVES` (`nemesis/shared/data/cards.mjs`) и `checkObjective` (`engine/endgame.mjs`).
Напечатанные тексты, значки «N+» и обработчики разошлись в следующем:

- **Анализ объектов — табличное условие, а не личное.** На картах пассив: «An Egg Heavy Object must be
  Analyzed», «a Carcass Heavy Object must be Analyzed», «The Blue Character Corpse Heavy Object must be
  Analyzed»; правила (стр. 12, «Изучение слабостей Чужих») прямо разрешают: «Не имеет значения, кто
  Изучит Слабость, для выполнения этой Цели достаточно, чтобы Слабость была Изучена». Раньше в этом
  раунде стояло ограничение «только анализ владельца» — оно снято: `analyzed()` в `endgame.mjs` теперь
  смотрит по всем персонажам (`o.analyzed[type]`, плюс устаревший `analyzedEgg`). Личными остались
  только «Activate your Knowledge token» (`p.knowledgeActive`) и «Send the Signal» (`p.signal`).
  Тесты `OBJ-02/02b/04` переписаны наоборот.
- **Trophy Hunter.** «Finish the game with a **Red** Character Corpse Heavy Object (in a Hand Slot)»:
  принимался любой `charCorpse`, включая синий жетон экипажа, который в оригинальном режиме лежит
  в Гибернатории с начала партии, — теперь требуется `who != null` (`OBJ-06`).
- **Значки «N+».** У 15 из 28 карт `minPlayers` не был заполнен, поэтому карты попадали в колоду при
  любом числе игроков. Перенесены все 28 печатных значков (`OBJ-07`), `setup.finish` фильтрует колоды
  (правило 2.4 шаг 22); для одного игрока колода берётся целиком, так как соло/кооп использует
  отдельную колоду целей, которой в движке нет.
- **Тексты карт.** Pursuit of Science: «your Character must have max Knowledge» — это 8 (правило 17.1
  «Knowledge cannot exceed 8»), а не «больше всех»; Bug Hunt: убрана выдуманная приписка «убейте не
  менее 4 взрослых/дронов»; Ab Ovo / Некроскопия / Срочное вскрытие переформулированы как пассив.

Проверено и совпало без правок: Best Friends Forever (включая исключение гибернации у друга),
Disclosure, Disposing, Heroic Escape, Highest Bidder (подколода Support Equipment), Hoarder (5 не
стартовых предметов, зелёный+красный+жёлтый, капсула), Insurance Fraud (Deep Space), Oldest Friend,
Pristine (≤1 огонь **или** 3 двигателя и Земля), Pursuit, Quarantine, Veni Vidi Vici, Alien Cover-up
(7+ знаний, выжившие), Bug Hunt (порог 4 — с оговоркой ниже), Contract/Greener/Harsh/Hostile/Right
Moment (`seat` + «только вы выжили»), Extreme Field Biology, Fortune, Necroscopy, Priceless Knowledge,
Priority One, Perfect Specimen, Ab Ovo.

Bug Hunt («Охота на жуков») с раунда 11 считается буквально: туши, которые лежат на корабле или
переносятся персонажами, плюс сброшенные; туша, ушедшая из игры иначе (съедена карноморфом,
уничтожена вместе с кораблём), условие ломает. Размер запаса туш — физический компонент, которого
нет ни на одном листе репозитория, поэтому он параметр партии (`createGame({ carcassSupply })`,
по умолчанию 4). Осталось непроверяемым в песочнице: «в слоте рук» как отдельная зона (движок знает
только тяжёлые слоты) и физическая нумерация игроков за столом (в движке `number` раздаётся
случайно при подготовке).

## Раунд 4 (2026-12-17): правила прочитаны целиком, повторная сверка коммитов прошлого чата и целей

Правила прочитаны по текстовым расшифровкам: `RULEBOOK_REDUX_EN.md` (все 25 страниц),
`RULES_ORIGINAL_OBJECTIVES_END_RU.md`, `RULES_ORIGINAL_ITEMS_RU.md`, `RULES_ORIGINAL_SETUP_RU.md`,
`RULES_ORIGINAL_MODES_REFERENCE_RU.md`; карты — по `SHEETS_KOLODY.md` (OCR листов `Nemesis/Колоды`),
`CARDS_ORIGINAL_OBJECTIVES_RU.md` и `CARDS_ORIGINAL_ITEMS_RU.md`. Изображения в этом раунде не читались.

### Что в правилах решает спорные места

- **1.1 Local effects (стр. 2):** «Every effect whose target is not clearly specified or defined is
  local: resolve it in the same Room… For example, „Discard a Malfunction marker“ allows you to discard
  one from your Room or from an object in that Room.» Это прямой ответ на карты «Discard a Malfunction
  or a Fire»: без имени комнаты цель — своя комната.
- **14.8 (стр. 14):** лечащим предметом можно лечить другого персонажа в своей комнате с его согласия —
  правка требований к лечению подтверждена.
- **17.1 (стр. 17):** «Knowledge cannot exceed 8» — «max Knowledge» на карте Pursue of Science означает 8.
- **18.2/18.3 (стр. 18):** Лаборатория анализирует Human Corpse, Intruder Carcass, Intruder Egg; тип
  объекта один на все удаления адаптаций — синий жетон и «человеческий труп» считаются одним типом.
- **23.2 (стр. 23):** «Hibernating Characters die if the ship does not reach Earth, unless their
  Objective provides a specific exception» — исключение по своей цели, а у BFF дополнительно по цели друга.
- **2.4 шаг 22 (стр. 3):** «Remove Objective cards intended for more players than are taking part» —
  фильтр колоды целей по значку числа игроков.
- **11.4 (стр. 11)** и **21.6 (стр. 21):** смерть Королевы и «Гнездо уничтожено = все яйца убраны» —
  соответствуют предикатам целей.

### Откат выдумок прошлого чата

1. **Огнетушитель, пожар в любой комнате** (`d370f95`) — отменено: правило 1.1. Снова только своя
   комната; тест `SUPPORT-EXTINGUISHER-02` фиксирует это, `SUPPORT-EXTINGUISHER-01` (любой чужой)
   оставлен, потому что так напечатано.
2. **Инженерный набор, токен в любой комнате** (`0413bbc`, `ITEM-ENG-02`) — отменено по той же причине;
   защита от пустого меню из `f12eb77` сохранена, она не про правила.
3. **Игольник только с Реагентом** (`0413bbc`) — отменено: OCR листа `ItemDeck` читает «…by using
   Reagent or Stimulant Items (instead of their normal effect)». `canLoadWith` снова принимает
   `stimulants`, текст карты и `LOAD_SOURCE_NAMES` восстановлены, тесты `CARD-04d/04g`, `MECH-WEAPON-02`
   переписаны обратно.
4. **Подтверждено и оставлено:** Опыт ремонта может закрыть уничтоженную дверь (текст листа Field Data);
   Огнетушитель отгоняет любого чужого; лечащие предметы применяются ради другого персонажа (14.8);
   нормализация синего жетона к типу `corpse` при анализе (18.2).

### Открытый вопрос, который НЕ менялся

`Open or Close 1 Door` на Инженерном наборе и «Разрушении» движок по-прежнему применяет по всему
кораблю. Правило 1.1 требует локальной цели, но дверь не находится в комнате; в других картах та же
формулировка печатается как «nearby Corridors». Пока это помечено **U** в аудите карт: менять без
прямого текста — такая же выдумка, как и оставлять как есть, поэтому поведение не тронуто.

### Цели: повторная сверка только по тексту

Предикаты `checkObjective` сверены с OCR-текстом обоих листов целей и с правилами 23.2/11.4/21.6/17.1 —
расхождений не осталось: BFF (включая исключение гибернации у друга), Disclosure, Disposing,
Post-mortem (синий труп), Heroic Escape, Highest Bidder (Support-подколода), Hoarder (5 не стартовых,
зелёный+красный+жёлтый), Insurance Fraud (Deep Space), Oldest Friend, Pristine, Pursuit, Quarantine,
Trophy Hunter (красный труп, `who != null`), Veni Vidi Vici, Ab Ovo, Alien Cover-up, Bug Hunt, Contract,
Extreme Field Biology, Fortune, Greener, Harsh, Hostile, Necroscopy, Priceless, Priority One,
Perfect Specimen, Right Moment.

Тексты карт приведены к печатным: убраны добавленные мной пояснения «(кем угодно)», «(в слоте рук)» у
Disclosure, «(8)» у Pursuit и «(а не синим трупом экипажа)» у Trophy Hunter — разъяснения перенесены в
комментарии кода и в аудит, а не в текст карты.

**Значки числа игроков:** из OCR подтверждаются Ab Ovo 2+, Extreme Field Biology 2+, Greener 2+,
Hostile 4+, Necroscopy 2+, Priceless 2+, Priority One 2+, Perfect Specimen 2+, Right Moment 2+,
BFF 4+, Highest Bidder 3+, Disclosure 2+, Disposing 2+, Insurance Fraud 2+, Oldest Friend 2+,
Quarantine 3+, Trophy Hunter 5+. Остальные значения в `minPlayers` (Heroic Escape, Pristine, Hoarder,
Pursuit, Veni, Post-mortem, Alien Cover-up, Bug Hunt, Contract, Fortune, Harsh) взяты из моего чтения
листов в предыдущем ходе; текст их не подтверждает (у Fortune OCR даёт «+2»), поэтому они остаются
**R/U** — при следующей сверке по изображениям их нужно проверить первыми.

---

## Раунд 5 (2026-12-17): колоды атак и событий

Сверка велась **только по тексту**: `docs/texts/CARDS_ORIGINAL_ATTACKS_RU.md`,
`CARDS_ORIGINAL_EVENTS_RU.md`, `CARDS_CARNOMORPHS_ORIGINAL_{ATTACKS,EVENTS}_RU.md`,
`CHYTRIDS_{ATTACK_WEAKNESS,EVENTS}_RU.md` и OCR-листы `SHEETS_KOLODY.md` (`Колода атаки.png`,
`EventDeck.png`). Изображения не открывались.

### Атаки

* **Redux (15 карт)** — совпадают полностью: печатная стойкость, строки ADULT/DRONE/QUEEN, тексты
  (Bite: «2 тяжёлые → смерть, иначе 1 тяжёлая»; Blood Sense: «−2 ⚔ и преследование до конечной
  комнаты»; Claws (Drone): «тяжело ранен → смерть; ранен → 1 тяжёлая; иначе 2 тяжёлые»;
  Fury: «все тяжело раненные в комнате погибают, остальные ⛯ получают 1 тяжёлую»; Miss: «перемешать
  колоду атак»; Tail: «ранен или тяжело ранен → смерть»).
* **Оригинал (20 карт)** — стойкость 2/3/5/6/4/4/↩/5/3/4/5/4/↩/4/4/5/4/3/5/2, списки типов, три
  карты с Отступлением (origAtk6/7/13) и тексты совпадают с транскрипцией. Единственная
  неоднозначность — «Трансформация» (origAtk10/16): на листе напечатано «Замените Ползуна на
  Охотника… Трутень проводит Внезапную Атаку», движок трактует это как «заменить на Дрона и он же
  проводит Внезапную Атаку». Помечено **U**, поведение не менялось.
* **Карноморфы (20 карт)** — состав (7 эффектов: Рвота ×2, Мощная атака ×2, Пожирание ×2,
  Размножение ×2, Укус ×4, Хлёсткий удар ×5, Царапины ×3), пары стойкости метагоргер/остальные и
  семь текстов эффектов совпадают с транскрипцией и с `carnomorphAttackEffects`.
* **Хитриды (20 карт)** — состав и печатные числа совпадают: Заражение 3,5; Удар 2,3,4,5,6;
  Порез 2,3,3; Бросок 4,5; Росток 2,4; Опутывание 3,5; Ложноножка 4,5; Шипы 5,6. **U**: к каким
  типам привязана каждая карта, из текста не следует — символы типов на листе не расшифрованы.

### События — исправлено по напечатанному тексту

1. **«Затаившиеся» (origEv5) и «Разрушающее пламя» (origEv16)**: движение по символу «Трутень» —
   это Adult, а в данных стоял drone. Исправлено на `[crawler, adult]`.
2. **«Охота» (origEv6/7)**: печатный текст «переместите всех **Трутней**…» — это Adult, движок
   двигал дронов. Исправлено. Это же правило закреплено комментарием в `original-cards.mjs`: на
   картах действует легенда стр. 6 (Трутень = две дуги = Adult, Охотник = три дуги = Drone), а на
   стр. 21 правила те же слова подписаны наоборот; карта «Укус» печатает «Трутень, Охотник,
   Королева» рядом со своими колонками стойкости и фиксирует соответствие.
3. **«Неисправность» (origEv9)**: из текста карты убрано добавленное мной «без поломки» — на листе
   его нет. Выбор всё равно пропускает комнаты, где поломка уже стоит (иначе маркер некуда класть),
   и это записано комментарием в коде.
4. **Redux «Защита яиц»**: дрон теперь появляется только в Гнезде и в комнатах, где персонаж
   **несёт** яйцо (яйцо, лежащее на полу, дрона больше не вызывает), а немедленная атака выбирает
   цель по печатному приоритету: персонаж с яйцом → меньше карт в руке → порядок хода.
5. **Redux «Вылупление»**: жетон личинки уходит в мешок только если никто не был заражён **и яйцо
   действительно было сброшено** (на карте это отдельное условие).
6. Тексты обеих карт приведены к печатным формулировкам.

### События — сверено, расхождений нет

* **Redux (20 карт)**: движение (коридор/к ближайшему/нет), полоса броска (`all` / `noCards` /
  `fireMalf` / `none`), `reshuffle` у «Перегрева генератора» и «Выхода из оболочки», двойное движение
  «На охоте», «до 3 жетонов Королевы», «2 случайных жетона дронов», капсула №1 и её отсутствие,
  «низший номер горящей комнаты» у «Волны огня» — всё соответствует OCR.
* **Оригинал (20 карт)**: номера коридоров, типы движения, `finish` (17–20 — `remove`, 9 — `self`,
  остальные в сброс) и обработчики совпадают с транскрипцией.
* **Карноморфы (20 карт)**: коридор, типы, `self` у «Взрыва химикатов», `remove` у карт 7, 8, 15, 18,
  тексты и обработчики (включая снятие огня и распространение через открытые двери) совпадают.

### Открытые вопросы, помеченные в раунде 5 как **U** (закрыты в раунде 6, см. ниже)

* Номера коридоров на Redux-событиях: OCR потерял цифры в строке «All move through Corridor …»,
  поэтому значения `move.num` текстом не подтверждены.
* Redux «Вылупление»: OCR читает «Discard 1 Egg from the **Laboratory board**», а в правилах 21.6 яйца
  лежат в запасе Гнезда; движок сбрасывает яйцо Гнезда. Какой именно трек печатает карта — по тексту
  не решить.
* Redux «Поломка» / «Отказ систем» / «Короткое замыкание» / «Отказ жизнеобеспечения»: количество
  значков предметов в комнате («три зелёных/жёлтых/красных») из OCR не читается — стоит 3.
* При равенстве «кто ближе» движок считает только карты действий (заражение не считается). Правило
  8.5 говорит «fewest cards in hand», карта печатает значок; трактовка оставлена, но помечена U.
* «Поломка»/«Неисправность»: движок не ставит маркер в Гнездо и в заражённую комнату, печатный текст
  такого исключения не содержит.
* **Хитриды**: карты 3 «Короткое замыкание», 7 «Сбой работы сервера» (обе — «на уровне с энергией») и
  13 «Скачок напряжения» в движке ничего не делают: на классическом поле нет уровней/энергии, а
  «Скачок напряжения» задокументирован как исключённая карта. Это адаптация, а не сверенное правило.
* **Кошмары**: транскрипции колоды событий в `docs/texts/` нет, поэтому колода не сверялась.

---

## Раунд 6 (2026-12-17): каждый U превращён в решение или в исправление

Пометка «U» ничего не лечит, поэтому по каждому пункту раунда 5 найден текстовый источник
и принято решение. Где правило было выдумано — правило убрано, где данные неверны — данные
исправлены, где логика ломала игру — логика исправлена.

### 1. «Laboratory board» у «Вылупления» — не расхождение, а мой пропуск

Тайл Гнезда печатает: «Take or destroy 1 Egg from the **Laboratory Board**, then make a Noise roll»
(`SHEETS_ORIGINAL_BOARDS.md`, Room_Nest.png). В комплекте есть отдельный планшет
`Тайлы/...LabBoard.png`, и на его OCR видны секции «NEST», «LARVA CREEPER ADULT QUEEN»,
«ANALYZED OBJECT» — яйца хранятся именно в секции NEST Лабораторного планшета. Правило 21.6
подтверждает: «The Nest begins with 5 Eggs in its supply». `state.nestEggs` и есть этот запас,
поэтому `nestEggs--` — верная реализация, а не ошибка; в тексте карты теперь напечатано
«Сбросьте 1 яйцо с Лабораторного планшета (запас Гнезда)».

### 2. Равенство «кто ближе» — считаются ВСЕ карты в руке

Правило 8.5: «If multiple Characters are equally close, choose the one with the **fewest cards in
hand**»; стр. 9 (п. «An Intruder attacks the Character with the fewest cards in hand») — та же
формулировка. Движок считал только карты действий, а не всю руку (наследие чтения значка на карте).
Исправлено в `intruders.mjs` (движение к ближайшему и выбор цели при Гиперагрессии), теперь совпадает
с `pickTarget` в бою. Тест `EVENT-06` переписан под правило.

### 3. Поломки: расстановка по 19.3, без выдуманных исключений

* 19.3: «A Room may contain no more than 1 standard Malfunction marker» и «Do not place Room
  Malfunction markers in Rooms that **cannot malfunction**». Маркер блокирует только действие
  комнаты, значит «не может ломаться» ровно та комната, у которой действия нет: в этом наборе
  тайлов это только Заражённая комната («Нет действия. Пассивно: …»).
* Гнездо — комната с действием («Take or destroy 1 Egg…»), поэтому поломка там **законна** и
  блокирует действие. Раньше движок молча запрещал и Гнездо, и Заражённую комнату — запрет на
  Гнездо убран, вместо него общая проверка `roomCanMalfunction()` (по наличию действия у тайла).
* Обе карты («Поломка» Redux и «Неисправность» оригинала) выбирают комнату с наименьшим номером,
  у которой ещё нет маркера и которая вообще может ломаться; «без поломки» в тексте оригинала
  больше не печатается, но выбор её всё равно пропускает — иначе маркер некуда ставить (19.3).

### 4. Пустой вопрос больше не вешает игру

Найдена настоящая поломка того же класса, что и «нечего выбрать»: «Ключ эвакуации» в секции, где
не осталось капсул, и граната без цели поблизости открывали запрос с **нулём вариантов** — игра
вставала намертво (это и поймал прогон `dlc-simulation`). Исправлено в трёх местах:

* `ask()` в `core.mjs` теперь не создаёт запрос с пустым списком вариантов: пишет в журнал
  «Нет доступных вариантов…» и продолжает по сохранённому продолжению — так любой ещё не
  найденный эффект не сможет остановить партию;
* «Ключ эвакуации» и граната проверяют наличие цели **до** списания карты, поэтому одноразовая
  карта не сгорает впустую.

### 5. Хитриды: карты 3, 7 и 13 — не «U», а прямое следствие адаптации

Правила хитридов для классического «Немезиса» печатают адаптацию: «Все эффекты, относящиеся к
уровням… применяйте в отношении всего корабля. Для любых эффектов темноты и энергии считается, что
весь корабль находится в темноте (без энергии)». Отсюда:

* «Короткое замыкание» (3) и «Сбой работы сервера» (7) требуют уровня **с энергией** — такого нет,
  эффект не ставит ни огня, ни поломки; карты при этом уходят из игры, как напечатано;
* «Скачок напряжения» (13) переворачивает жетон времени неактивной стороной, но на классическом
  корабле фишка времени односторонняя (`RULES_CHYTRIDS_RU_OCR.md`: «Положите 1 фишку состояния…
  Это фишка времени»), переворачивать нечего.

Тексты трёх карт переписаны так, чтобы это было видно в самой игре, а не только в аудите.

### 6. Кошмары: колода событий сверена — источник нашёлся

Транскрипции не было, но OCR листа лежит в `docs/texts/SHEETS_DLC.md`
(`Сеятели Пустоты - События.png`). Сверены все 20 карт: Агорафобия, Аутофобия ×2, Взрыв топлива,
Невроз, Системная ошибка, Охота ×3, Сбой ИИ, Перегрев генератора, Сброс капсулы, Стена огня,
Страх ×2, Паническая атака ×3, Шёпот ×2 — состав, условия и `remove`/`shuffleDiscard` совпадают
с текстом. Колода атак (`Сеятели Бездны - Атака.png`) сверена по замыслам: Бешенство, Устрашение,
Разделение, Поглощение разума, Порез, Ужас, Укус — тексты совпадают; печатные числа стойкости
OCR местами потерял (как и номера коридоров), они остались из более раннего чтения листов.

### 7. Числа в значках: проверены по тайлам

«Поломка»/«Отказ систем»/«Короткое замыкание»/«Отказ жизнеобеспечения» ищут комнаты с тремя
значками цвета. По тайлам комнат: три зелёных есть (Лаборатория, Операционная, Столовая,
Дезинфекция), три жёлтых (Пожарный пост, Генератор, Машинное, Серверная), три красных (Архивы,
Хранилище, Оружейная, Склад). Комнат с двумя жёлтыми или двумя красными нет вовсе — то есть
«2 значка» сделало бы карту мёртвой, а «3» согласуется и с OCR (три «+» у зелёного), и с полем.

### Что осталось неподтверждаемым и почему это не «U»

* Номера коридоров на восьми Redux-событиях и числа стойкости части карт Кошмаров: OCR листов
  потерял именно эти цифры (они напечатаны в графике), а других текстовых источников в наборе нет.
  Значения остались те, что были считаны с листов раньше. Подставить другие — значит выдумать;
  поэтому здесь ничего не менялось, и это единственная категория, где текст не даёт ответа.
