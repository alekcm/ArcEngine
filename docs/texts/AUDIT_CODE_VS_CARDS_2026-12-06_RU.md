# Ручная сверка кода с картами (Redux + оригинал) — 06.12.2026

Проверка выполнена **чтением кода и изображений карт**, без запуска тестов (по требованию). Тесты тоже просматривались глазами на предмет «пустых» проверок.

## Исправлено в коде

| # | Где | Что было | Карта / правило | Правка |
|---|---|---|---|---|
| 1 | `engine/turn.mjs` (`turn.start`) | `firstShotUsed` и `rifleDrawUsed` сбрасывались только в начале **раунда** (`phase.player`). Игрок делает несколько ходов за раунд, поэтому Винтовка солдата / Обрез механика давали +1 ранение лишь раз за раунд, а Винтовка разведчика — 1 карту за раунд. | Soldier's Gun, Sawed-Off: «first Shot in your **Turn** +1 Hit»; Scout's Rifle: «once per **Turn**» (см. `NEMESIS_CARD_AUDIT.md` §8) | Сброс флагов добавлен в начало каждого хода игрока. |
| 2 | `engine/actions2.mjs` (`card.neurotoxicGas.after`) | После «Нейротоксина» у оставшихся в комнате автоматически сбрасывалась `hand[0]` — это могла быть карта Заражения, и выбора не было. | Medic «Neurotoxic Gas»: «Any other Character still in the Room discards 1 **[Action card]** if possible» | Каждый оставшийся сам выбирает 1 карту действия (`payCost`); Заражение не считается картой действия; без карт действия — пропуск. |
| 3 | `data/cards.mjs` `COMMON_CARDS.interruption.text` | Текст «пока не автоматизирована — можно сбросить как оплату», хотя реакция реализована (`react.interrupt`). | Interruption: «Cancel its effect. They must still pay and discard any Item that was used.» | Текст приведён к карте. |
| 4 | `data/cards.mjs` `COMMON_CARDS.repairs.text` | Текст подразумевал доплату за дверь. | Repairs: «Discard 1 A. Discard a malfunction. OR Open/Close 1 Door. OR Discard 1 A. Repair/Break the Engine» — дверь без доплаты (код `malfPay:1, enginePay:1` уже верный). | Текст приведён к карте. |

Синтаксис/импорт изменённых модулей проверен `node --check` и динамическим `import()` (это не тесты).

## Этап 1 (второй проход): все 18 колод Redux по изображениям ActionDeck

Просмотрены по картинкам и сверены с `cards.mjs` + обработчиками `card.*`: Soldier, Medic, Scout, Mechanic, Pilot, Hacker, Scientist, Janitor, CEO, Captain, Lab Rat, Psychologist, Sentry, Survivor, Xenobiologist, Android, Bounty Hunter, Convict.

Исправлено:
- Mechanic «Ingenuity» (support-вариант): требует и сбрасывает Плазменный резак (раньше работал без него).
- Pilot «Knowledge of the Ship», Mechanic «Emergency Key»: «Open or Close 1 Door» — только двери своей комнаты (раньше — любой коридор корабля).
- Hacker «Neuralink»: после использования компьютера новую карту компьютера можно НЕ открывать (на печати «you may»).
- Scientist и Janitor «Duck and Cover»: добавлена половина-реакция (чужой атакует другого персонажа) — была только у Mechanic/Pilot/Convict.
- CEO: карты со значком Робота (Demolition, Fast Repairs, Robotic Punch, Stop It!) теперь тратят 1 жетон энергии Робота и недоступны при 0 энергии (`robotEnergy`/`spendRobotEnergy` в core.mjs).
- Captain «Authority»: НЕ даёт цели взять карту (брала как CEO «Command»); текст и обработчик `card.authority` разделены.
- Psychologist «Would You Kindly?»: после приказа «переместиться» психолог может переместиться вместе с целью (без своего броска шума).
- Lab Rat «Shriek»: выбор, какого взрослого отогнать (брался первый). «Weird Metabolism»: бросок шума, если съеден объект в Гнезде.
- Xenobiologist «Vivisection» при нескольких целях наносила 1 ранение вместо N; теперь N ранений. Vivisection и Манипулятор-зонд при одной цели делали урон без проверки убийства — выровнено с «Field Experience» (обычный бросок боя).
- Bounty Hunter «Tactical Move»: выбор оружия (патрон) и выбор чужого, которого увести (брались первые попавшиеся).
- Convict «Short Temper»: без наручников бросок шума может делать другой персонаж в комнате.
- Android «Self-Repair» и Convict «Catch This!»: убраны обращения к необъявленной переменной `o` (`removeCarnomorphMutation(state, o)`) — ReferenceError при розыгрыше карты.

Проверено, совпадает: Android (Always Prepared, Computer Skills, Deactivation, Power Up, Protocol Override), Sentry (Defense Plan, Facility Tour, Security Control, Stun, Weak Spot), Survivor (Desperate Attack, Distraction, Obstinate, Vents), Captain (Covering Fire, Fanning, Reload, Motivation), Lab Rat (Feel of the Dark, Sensitive Hearing), Xeno (Overmind, Pheromones, Workspace Plan), Psych (Emotion Scanner, Lend a Hand), Bounty Hunter (Determination, Go Girl!), Convict (Bash!, Intimidate).

## Этап 2: предметы (зелёные/красные/жёлтые/поддержка/стартовые)

Исправлено:
- Граната в Гнезде: бросок шума ставился в очередь ПОСЛЕ возврата хода игроку (очередь LIFO) — теперь сразу после взрыва.
- Синтетическая еда и Реагент: выбор, какого взрослого отогнать (брался первый).
- Тесты: `CARD-08` переведён на `card.authority` (раньше вызывал «Приказ» CEO для капитана).

Проверено, совпадает: все 23 вида обычных предметов (`item.use` switch), флаги оружия поддержки/стартового оружия (critOn2, plusOn5, minusOne, bonusHit, boost, reroll, sniper, plusOne, malfOn, fireOn, plasma, repelMode, grenadeMode, spread/spreadChars, firstShotBonus, drawOnKill, facesTo/facesPlus, upsOn, critDiscard, repelShot, energy, twoSlots, vest, perimeter, hatchet, bayonet, preventAttack, contamToHp, woundToHp, heavyArmor, adultGuard, redirectAttack, legWoundFree, ammoMax, discardArmor) — каждый читается движком; `loadOnly` работает через `canLoadWith` (Игольник/Гвоздомёт/Шестизарядник).

## Этап 3: события / чужие (повторная проверка открытых вопросов)
- «Охота» (оригинал): двигает Трутней (`drone`) — соответствует тексту карты.
- «Запах добычи»: оригинал — по Слизи, Redux — по тяжёлым травмам; две разные ветки, обе верны.
- «Поломка»: комната с наименьшим номером без поломки, кроме Гнезда/заражённой — верно.

## Этап 4: оригинальные колоды (original-decks.mjs vs original-characters.mjs)
Перечитаны обработчики `card.orig*` (56 штук): Приказ/Авторитет (только Авторитет даёт карту), Огонь на подавление, Прицельный огонь (переброс), Атака робота (кубик боя, +1 рана за жетон), Самовосстановление, Инъекция, Лекарь, Первая помощь, Пилотирование, Старый друг, Знание корабля, Перезарядка. Расхождений с текстами не найдено; упрощение «перевязанная/вылеченная тяжёлая рана → снятие раны» сохранено и задокументировано ранее.

## Этап 5: тесты (ручной просмотр)
- Пустых/безассертных тестов нет; `t.skip` только в `server.test.mjs` при отсутствии локального board-edits.json (обоснованно).
- `CARD-08` исправлен под новый обработчик `card.authority`.
- `stun-break.test.mjs` (Shriek с одним взрослым) остаётся валидным: при одной цели выбор не запрашивается.
- `chytrids.test.mjs` вызывает `OPS['item.grenade']` напрямую — порядок очереди не влияет на его ассерты.

## Дополнение: Манипулятор-зонд (Xenobiologist)
На печати: «If in a Room with an Intruder: place a Malfunction marker on this Item to deal 1 Hit and gain 1 Tissue», а «Overmind»/«Vivisection» — «Discard a Malfunction marker from your Probe Arm». В коде был выдуманный запас из 3 «зарядов» (три использования подряд). Теперь на предмете может лежать один жетон поломки: после использования Манипулятор заблокирован, пока «Сверхразум» или «Вивисекция» не снимут жетон (`ITEMS.probeArm.markers = 1`; тест `audit.test.mjs` и подпись в HUD обновлены).

## Проверено и совпадает (выборочно, по изображениям)

- **Атаки чужих Redux** (`ATTACK_CARDS` → `applyAttackEffects`): Укус/Когти/Ярость/Хвост/Заражение/Промах — ветки adult/drone/queen, `dieIf`, `furyRoom` (тяжелораненые гибнут, остальные по 1 травме), `followIfMoving`, перемешивание при промахе. Усиленная броня — выбор игрока и условие «здоровья хватает» (`health > 2`). Страж (Лайка) срабатывает только на летальные эффекты.
- **Атаки оригинала** (`original-cards.mjs` → `originalAttackEffects`): Царапина 1+заражение, Когти 2+заражение, Укус (≥2 тяж. → смерть), Хвост (≥1 тяж. → смерть), Ярость по комнате, Слизь, Зов (жетон из мешка, без внезапной атаки; пустой жетон → шум вокруг), Трансформация (Ползун → Дрон, внезапная атака при пустой руке). Цели по типам (`targets`) → иначе промах.
- **События Redux** (20): движение по коридору/к ближайшему, «На охоте» дважды, «Прорыв» (шум в тех. коридоре, иначе шум вокруг тех. комнат), «Отстрел капсулы» (№1, иначе поломки в обоих эвак-отсеках), «Перегрев генератора», «Вылупление», «Выход из оболочки», три карты «поломка в комнатах с тремя значками», встречи вместо броска для `noCards`/`fireMalf`, пропуск броска в бою и при ≥3 персонажах.
- **События оригинала** (20): все эффекты сверены с `CARDS_ORIGINAL_EVENTS_RU.md`; имена типов на карте «Трутень/Охотник» соответствуют легенде стр. 21 (Трутень = Охотник/дрон в коде) — «Разгром» ставит поломку при adult/drone/queen, «Охота» двигает дронов. Удаление/замешивание карт (`finish`) совпадает.
- **Колоды действий** Soldier, Medic, Scout — по листам `ActionDeck_*.png` построчно: стоимость доплат (`extraCost`), флаги «не в бою», варианты выбора. Repairs/Fast Repairs/Computer Skills/Demolition/Rest/Search/Weak Spot — совпадают.
- **Оружие**: `boost` (SMG/Гатлинг), `repelMode` (ружьё, 2 патрона), `repelShot` (Игольник), гранатомёт (только режим по комнате, двери уничтожены, крит всем чужим, 1 тяжёлая всем персонажам), снайперская винтовка (+1 ранение в соседнюю), плазма/звуковая/огнемёт на 2 и 6, Ручная пушка Андроида снимает жетон ИБП.

## Неоднозначности (не менял)

- **Field Surgery** (Medic): «Discard 1 A or that Character gains 1 Contamination» — в коде платит **пациент** (сброс или заражение). Возможна трактовка, что сбрасывает Медик. Оставлено как есть, текст RU соответствует текущей реализации.
- **Tactical Armor**: «на 1 ранение меньше» реализовано только для потери здоровья от атаки (`loseHealth`, reason «атака»), тяжёлые травмы не уменьшаются. Текст карты Redux не перепроверялся по изображению.
- **Оригинал**: особенности («Последствия») и квестовые предметы Директора/Андроида/Психолога/Охотницы/Заключённого не реализованы (только тексты, см. `ORIGINAL_BASE_STATUS_RU.md`); «Стойкость» Заключённого (смерть при 5-й тяжёлой) не действует.

## Замечания по тестам (просмотр вручную)

- `audit.test.mjs` блок ~853–863 проверяет **только флаги данных** (`firstShotBonus`, `drawOnKill`, `reroll`), а не поведение; именно поэтому ошибка №1 (сброс раз в раунд) тестами не ловилась.
- `audit.test.mjs` COST-02: условие `hand.length === 0 || prompt.kind === 'cards'` слабое — проходит при любом запросе карт, не обязательно оплате поломки.
- Тестов без единого `assert` не найдено (единственный кандидат TU-06 использует `checkDoor`, который содержит проверки).
- Поведенческих тестов на «Нейротоксин» (кто и какую карту сбрасывает) нет.

Тесты в этой сессии **не запускались**; новые тесты не добавлялись, чтобы не фиксировать непроверенные ожидания.
