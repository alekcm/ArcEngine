# Перенос Europa Universalis: The Price of Power в текст

Цель — сохранить правила и данные компонентов так, чтобы ими можно было пользоваться без обращения к исходным изображениям и PDF. Это каталог рабочей транскрипции, а не реализация правил в движке.

## Завершённая сверка — 2026-12-05

Справочники и ссылки на оригиналы: `../review/realms.md` — державы и стартовые карточки; `../review/scenarios.md` — ограничения сценарных карт и два правила III.

- По оригиналам сверены **210 записей Realm Player Aid и 17 базовых карточек 1444**, включая размеры городов, варианты и правителей. Значения таблиц соответствуют источникам; Yarkand сопоставлен с позицией Chagatai на другой стороне поля.
- Перепроверены границы **пяти схем II и четырёх схем III**, назначение кругов, белый/серый значок S3-04 и зачёркнутое влияние S3-07. Исправления сохранены в сценариях и `boards/e6b`–`e6g`.
- На карточке DD **027-1** полностью прочитано **Abdalhaqq II al-marīniyyūn**. Оставшиеся пять написаний на семи событиях подтверждены пользователем — ниже.

Сверка памятки, стартов и сценариев выполнена мной; пользовательское подтверждение ниже касается только пяти написаний DD. **Книга сценариев IV и её варианты исключены.** Отработанные списки проверки удалены; справочники, карточные тексты и оригиналы сохранены. Игровой импорт и его сгенерированные копии этой работой не обновлялись.

## Подтверждённые написания DD — 2026-12-05

Пользователь подтвердил все пять пунктов без исправлений:

- **as-sa’diyyūn** — 227-1 Muhammad I, 227-2 Ahmad II, 327-1 Muhammad III.
- **Višnioveckis** — 325-2 Mykolas I.
- **al-’alawiyyūn** — 327-2 Ismā’īl.
- **Habsbursko-Lotrinská** — 420-2 František I.
- **Leščinskis** — 425-1 Stanislovas I.

Написания сохранены в соответствующих `cards/dd-events-*.md`; пометки о приблизительном чтении этих семи надписей сняты.

## География — 2026-12-05

- Области и провинции — `../review/areas.md`: 194 области, размеры, столицы, религии и различия между годами.
- Соседство областей — `../review/adjacency.md`: 336 взаимных связей, включая горные границы и переходы между картами.
- Граница СРИ — `../review/hre-boundary.md`: проверена и утверждена пользователем 2026-12-05.
- Моря и океаны — `Моря и океаны.txt`: морские зоны, порты, торговые слоты и соединения.

В файлах областей значения через `/` относятся к 1444/1618; без слеша — к обоим годам.
Старые географические расшифровки E1–E4/E7, их отчёт F1, таблицы карты из Scenarios I и прежние `areas.json`/`adjacency.json` удалены, а не оставлены параллельными источниками. Оригинальные изображения, правила, карты держав и сценарные условия сохранены. Устаревшие морские JSON и четыре обслуживавших их скрипта проверки удалены; источник морей и океанов — только `Моря и океаны.txt`.

**Игровой импорт пока не перенесён на эти файлы.** `tools/eu-extract.mjs`, `tools/eu-import.mjs`, `tools/eu-server.mjs`, проверки и встроенная копия в `js/eu/EUData.js` ещё относятся к старому формату. Не восстанавливать удалённые таблицы из этой копии и не запускать старую генерацию для обновления географии. Извлекатель по-прежнему содержит отдельные таблицы Distant Continents; их перенос относится к следующему изменению кода. Удаление источников не означает, что игра уже использует исправленную карту.

## Содержимое

- `sources.json` — пофайловый реестр исходников в `EU4/` на момент инвентаризации: размер, SHA-256, размеры изображений и сведения о PDF/TXT. Файлы самого `transcription/` в него не входят. **Это не инвентарь отдельных карт или страниц.**
- `pages.json` — физические страницы PDF и предварительные заголовки TXT.
- `card-sheets.json` — предварительные координаты заполненных ячеек карточных листов.
- `INVENTORY.md` — сводка и сверка количества с перечнем компонентов, открытые вопросы.
- `WORKFLOW.md` — формат записей и порядок проверки.
- `rules/` — транскрипция основной книги, включая справочные страницы.
- `cards/` — отдельные транскрипции карт.
- `boards/status-and-player-mats.md` — подписи и шкалы планшета статуса и изображений планшетов игрока и бота.
- `boards/e0-board-identification.md` — изображения, компоновка и общие элементы поля; `boards/e5-base-1444-duplicate.md` — сравнение изображений; `boards/e6a`–`e6g` — сценарные маски и состав используемых частей поля. География находится в файлах, перечисленных выше.
- `BATCHES.md` — очередь и журнал партий; диапазон и результат записывать в журнал.
- `REPORT-F2.md` — итоговый отчёт покрытия: 83 файла реестра → статус → где перенесено → остаточные пробелы (партия 9.202).
- `PLAN-2026-12-01.md` — прежний обзор охвата и поэтапный план; очередь заменена `PLAN-2026-12-02.md`, промежуточные записи сохранены как история.
- `PLAN-2026-12-02.md` — **актуальный план**: аудит перенесённого/оставшегося и шаги A–F до 100% покрытия (Scenarios I–IV, карты, итоговая сверка).

## Результат инвентаризации

83 файла: 9 PDF, 3 TXT, 44 PNG и 27 JPG (лист Diplomatic Ideas добавлен пользователем 2026-12-02, партия 9.208). По сохранённым хешам прежних файлов и хешам 16 новых файлов единственная группа побайтовых дубликатов — лист миссий Kalmar Union в папках Denmark, Kalmar и Sweden. Все пути сохранены в реестре; прежние хеши повторно не вычислялись. Совпадение других файлов по содержанию, но не по байтам, не проверялось.

PDF основной книги — 48 физических страниц, solo/bot — 16, памятка — 3, сценарии I и II — по 13 физических страниц-разворотов, Scenarios book 3 — 18 физических страниц. Три PDF дополнения: 1, 5 и 5 страниц. Номера физических страниц PDF могут не совпадать с напечатанными номерами страниц, особенно в книгах-разворотах.

Во всех девяти PDF извлекается хотя бы часть текста, однако это не подтверждает полноту: текст может быть внутри изображений, порядок чтения нарушен, а символы и таблицы — отсутствовать. Особенно подозрительны обзоры дополнения: 81, 2433 и 214 извлечённых символов соответственно; четыре из пяти страниц Mini-card содержат менее 50 извлечённых символов. Они требуют визуальной проверки и, возможно, OCR. Три TXT уже содержат английский текст; их соответствие оригиналам и полнота не проверены.

## Ограничения инвентаризации

Количество позиций на PNG оценено автоматически и сопоставлено с перечнем компонентов в `INVENTORY.md`. Принадлежность каждой карты к изданию, её ID, полнота карточного содержания, версий поля и материалов из TXT пока **не установлены**. Имена файлов и размеры не доказывают состав компонентов. Отсутствующие материалы можно подтверждать только после сверки с перечнями компонентов и самими источниками. Реестр не означает, что содержимое уже транскрибировано.

## Приоритет источников

Для географии используются исправленные файлы из раздела «География» выше; прежние трактовки удалены. Следующее правило относится к остальным материалам.

Сначала сохраняем текст именно данного источника и его версию, включая ошибки и расхождения. Существующие TXT — заготовка для сверки, не доказанный эталон. При противоречиях не перезаписываем одно другим: записываем оба варианта и источник каждого. Какой из них применять в игре, решается отдельно после проверки версий и возможных официальных исправлений.

Пользователь уточнил: оборотов карт нет, их не требуется искать или проверять.

Листы Ideas 2023: `cards/ideas-administrative-2023.md` и `cards/ideas-military-2023.md` содержат все 20 лиц этих двух листов; другие источники идей в этот объём не входят.

Миссии Austria и England с листов 2023: `cards/missions-austria-2023.md`, `cards/missions-england-2023.md`, по 12 лиц каждого листа. Другие листы миссий и дополнения рассматриваются отдельно.
Миссии France и Ottomans с листов 2023: `cards/missions-france-2023.md`, `cards/missions-ottomans-2023.md`, по 12 лиц каждого листа.
Миссии Poland и Muscovy/Russia с листов 2023: `cards/missions-poland-2023.md`, `cards/missions-muscovy-russia-2023.md`, по 12 лиц каждого листа.
Миссии Castile/Spain и Kalmar Union с листов 2023: `cards/missions-castile-spain-2023.md`, `cards/missions-kalmar-union-2023.md`, по 12 лиц; три идентичные копии листа Kalmar учтены один раз.
Миссии Secondary Realms с листа 2023: `cards/missions-secondary-realms-2023.md`, все 24 лица шести держав. Источники дополнений ещё не перенесены.
Общие миссии: `cards/missions-generic.md` содержит все 40 позиций листа `Generic missions deck.png`, включая повторные изображения.

Administrative Action: `cards/actions-administrative-row01.md` — первые 10 позиций листа; остальные ряды ещё не перенесены. Координаты четвёртой строки Generic missions исправлены после дополнительной сверки.

Administrative Action, следующие 20 позиций: `cards/actions-administrative-rows02-03.md` (строки 2–3); остальные строки ещё не перенесены.

Лист Administrative Action завершён: всего 36 позиций в `cards/actions-administrative-row01.md`, `cards/actions-administrative-rows02-03.md` и `cards/actions-administrative-row04.md`.

Новые материалы из ветки EU (коммит `1e1f63f982a1105cacccfaeda4fab8b065c832ef`): `EU4/Scenarios book 3.pdf` и 15 изображений `EU4/Карты/`. Они внесены в реестры 2026-12-01; их содержимое и использование регионов по сценариям ещё не анализировались.

Diplomatic Deck 2023b: `cards/actions-diplomatic-rows01-02.md` содержит первые 20 позиций (строки 1–2); остальные позиции листа предстоит перенести.

Лист Diplomatic Deck 2023b завершён: 36 позиций в `cards/actions-diplomatic-rows01-02.md` и `cards/actions-diplomatic-rows03-04.md`. Следом остаются Military и Trade.

Military Deck 2023: `cards/actions-military-rows01-02.md` и `cards/actions-military-rows03-04.md` содержат 36 позиций листа.

Сверены по подписанным изображениям соответствия координат, ID и персонажей для Administrative Action строк 2–4 и Diplomatic Action. Trade: `cards/trade-row01.md`, `cards/trade-rows02-03.md` и `cards/trade-rows04-05.md` — 44 позиции листа, включая пометки светло-серых названий.

События Age I: `cards/events-age-1-row01.md`, `cards/events-age-1-row02.md`, `cards/events-age-1-row03.md`, `cards/events-age-1-row04.md`, `cards/events-age-1-row05.md`, `cards/events-age-1-row06.md` — все 56 позиций листа; остальные эпохи перенесены частично.

События Age II: `cards/events-age-2-row01.md`, `cards/events-age-2-row02.md`, `cards/events-age-2-row03.md`, `cards/events-age-2-row04.md`, `cards/events-age-2-row05.md`, `cards/events-age-2-row06.md` — все 58 позиций листа.

События Age III: `cards/events-age-3-row01.md`, `cards/events-age-3-row02.md`, `cards/events-age-3-row03.md`, `cards/events-age-3-row04.md`, `cards/events-age-3-row05.md`, `cards/events-age-3-row06.md` — все 57 позиций листа.

События Age IV: `cards/events-age-4-row01.md`, `cards/events-age-4-row02.md`, `cards/events-age-4-row03.md`, `cards/events-age-4-row04.md`, `cards/events-age-4-row05.md` — все 50 позиций листа.

Планшеты: `boards/status-and-player-mats.md` — Status Mat и видимые части Player Mat и Bot Mat. Общие элементы поля — `boards/e0-board-identification.md`; сценарные маски — `boards/e6a`–`e6g`. Области и связи — в разделе «География» выше.

Solo & Bot Rules: `rules/solo-bot-01-03-setup-sequence-choices.md`, `rules/solo-bot-04-06-limitations-warfare-targeting.md`, `rules/solo-bot-07-09-turn-defend-siege-colonize-event.md`, `rules/solo-bot-10-13-military-diplomacy-naval-explore.md` и `rules/solo-bot-14-16-actions-peace-battles.md` — все 16 страниц книги. Колода: `cards/bot-deck.md` — все 24 карты. Таблицы целей: `boards/bot-targeting-novgorod-lithuania-bohemia.md` — Novgorod, Lithuania, Bohemia; `boards/bot-targeting-hungary-burgundy-brandenburg.md` — Hungary, Burgundy, Brandenburg/Prussia; `boards/bot-targeting-denmark-sweden-kalmar.md` — Denmark, Sweden, Kalmar; `boards/bot-targeting-aragon-portugal-castile.md` — Aragon, Portugal, Castile/Spain; `boards/bot-targeting-mamluk-venice-ottoman.md` — Mamluk, Venice, Ottoman; `boards/bot-targeting-netherlands-poland-muscovy.md` — Netherlands, Poland, Muscovy/Russia; `boards/bot-targeting-austria-england-france.md` — Austria, England, France. Все 21 комплекта имеющихся отдельных таблиц перенесены.

Справочник держав: `boards/realm-player-aid-distant-continents.md` — все разделы страницы 3 памятки Realm Player Aid, с датами, доходами, религиями и обозначенными сюзеренами. Страницы 1–2: `boards/realm-player-aid-western-europe.md` и `boards/realm-player-aid-eastern-europe.md`, включая легенду символов. Все три страницы памятки перенесены.

Defying Destiny, обзор Action + Trade: `cards/dd-military-action-cards.md` — все 10 Military и `cards/dd-trade-cards.md` — все 4 Trade. Сохранены печатные варианты и отмечены отдельные предложения из комментариев PDF; Administrative и Diplomatic: `cards/dd-administrative-action-cards.md` и `cards/dd-diplomatic-action-cards.md`, по 10 изображений каждого блока. Все четыре блока этого обзора перенесены; другие обзоры DD остаются.

Defying Destiny, Mini-card Overview: `cards/dd-ideas-government-forms.md` содержит все 9 идей и 3 формы правления со страницы 1; `cards/dd-milestones-age-1-4.md` — все 32 Milestones со страницы 2. На странице 3 перенесены первые четыре колонки с 16 миссиями Aragon, Bavaria, Bohemia, Burgundy, Florence/Tuscany и Milan: `cards/dd-missions-aragon-bavaria-bohemia-burgundy-florence-milan.md`. Остальные 16 миссий страницы 3 (Hordes, Hungary, Lithuania, Savoy, Saxony) — `cards/dd-missions-hordes-hungary-lithuania-savoy-saxony.md`. Все 32 карты с игровым текстом страницы 3 перенесены; на странице 4 перенесены 20 миссий Morocco, Norway, Novgorod, Persia и Scotland — `cards/dd-missions-morocco-norway-novgorod-persia-scotland.md`. Остальные 8 миссий Teutonic Order и Tunis — `cards/dd-missions-teutonic-order-tunis.md`, 6 Power Struggles — `cards/dd-power-struggles.md`. Страница 4 полностью перенесена. Первые три колонки страницы 5 и пояснения к номерам — `cards/dd-generic-missions-columns-1-3.md`; остальные 25 позиций — `cards/dd-generic-missions-columns-4-8.md`. Все пять страниц Mini-card Overview перенесены; остальные обзоры дополнения остаются.

Defying Destiny, Event Cards Overview: `cards/dd-events-age-1-general.md` — 4 общих A-события и 8 общих B-событий эпохи I, а также 102-3 Castile и 106-3 Ottomans со страницы 1. Остальные события обзора ещё не перенесены.

Defying Destiny, события держав эпохи I: `cards/dd-events-age-1-aragon-hungary.md` — обе карты для Aragon, Bavaria, Bohemia, Burgundy, Florence/Tuscany, Great Horde и Hungary (14 карт). Остальные фракционные события страницы 1 и остальные страницы обзора пока не перенесены.

Defying Destiny, события держав эпохи I: `cards/dd-events-age-1-lithuania-tunis.md` — по две карты Lithuania, Milan, Morocco, Norway, Novgorod, Persia, Savoy/Piedmont, Saxony, Scotland, Teutonic Order и Tunis. Вместе с файлами `dd-events-age-1-general.md` и `dd-events-age-1-aragon-hungary.md` перенесены все 50 карт с текстом страницы 1 Event Cards Overview DD.

Defying Destiny, эпоха II: `cards/dd-events-age-2-a-events.md` — все пять A-событий страницы 2; `cards/dd-events-age-2-b-events-265-269.md` и `cards/dd-events-age-2-b-events-270-274.md` — все десять B-событий 265B–274B и карта Castile 202-3; файлы держав `dd-events-age-2-*` охватывают события 218-1–235-2. Все 52 карты с текстом страницы 2 перенесены.

Defying Destiny, эпоха III: `cards/dd-events-age-3-a-events.md` — все четыре A-события страницы 3; `cards/dd-events-age-3-b-events-365-369.md` и `cards/dd-events-age-3-b-events-370-374.md` — все десять B-событий 365B–374B. `cards/dd-events-age-3-aragon-bavaria-bohemia.md` и `cards/dd-events-age-3-burgundy-florence-great-horde.md` — события держав 318-1–323-2; `cards/dd-events-age-3-hungary-lithuania-morocco.md` — 324-1–325-2 и 327-1–327-2; `cards/dd-events-age-3-norway-persia-savoy.md` — 328-1–328-2 и 330-1–331-2; `cards/dd-events-age-3-saxony-scotland-teutonic.md` — 332-1–334-2; `cards/dd-events-age-3-tunis.md` — 335-1–335-2. Все 46 карт с текстом страницы 3 перенесены; ячейки Milan и Novgorod пусты. На странице 4 перенесены четыре A-события в `cards/dd-events-age-4-a-events.md` и все десять B-событий 459B–468B в `cards/dd-events-age-4-b-events-459-463.md` и `cards/dd-events-age-4-b-events-464-468.md`; `cards/dd-events-age-4-aragon-bavaria-bohemia.md` и `cards/dd-events-age-4-burgundy-florence-great-horde.md` содержат события держав 418-1–423-2; `cards/dd-events-age-4-hungary-lithuania-morocco.md` — 424-1–425-2 и 427-1–427-2; `cards/dd-events-age-4-norway-persia-savoy.md` — 428-1–428-2 и 430-1–431-2. `cards/dd-events-age-4-saxony-scotland-tunis.md` — 432-1–433-2 и 435-1–435-2. Страница 4 завершена: 44 карты с текстом; ячейки Milan, Novgorod и Teutonic Order пусты. На странице 5 перенесены Setup Cards 018-1–022-1 в `cards/dd-setup-cards-018-022-1444.md`, а также 023-1, 024-1, 034-1, 019-2 и 020-2 в `cards/dd-setup-cards-023-024-034-019-020.md`; далее 025-1, 022-2, 028-1, 024-2 и 026-1 — в `cards/dd-setup-cards-025-022-028-024-026.md`. Третий ряд, позиции 027-1 и 030-1–033-1, — в `cards/dd-setup-cards-027-030-033-1444.md`. Далее перенесены 035-1, 029-2, 027-2, 030-2 и 031-2 в `cards/dd-setup-cards-035-029-027-030-031.md`. Последние позиции 032-2, 033-2, 035-2 — в `cards/dd-setup-cards-032-033-035-1618.md`. Расхождения подписей и напечатанных на картах номеров отмечены. Все 28 позиций страницы 5 и все пять страниц обзора перенесены; внешние подписи страницы 5 сверены с заголовками записей.

Базовые Setup Cards 1444: `cards/setup-1444-001-005.md` и `cards/setup-1444-006-010.md` содержат десять карт верхнего ряда листа `Стартовые условия 1444.png`; `cards/setup-1444-011-015.md` — первые пять карт второго ряда; `cards/setup-1444-016-017.md` — Byzantium и Ulm. Все 17 позиций листа перенесены, ID сверены.

Сценарии: `Scenarios I`: введение и правила на печатных страницах 1–4 — `scenarios/scenarios-i-01-introduction.md`, `scenarios/scenarios-i-02-solo-and-scenario-creation.md`, `scenarios/scenarios-i-02-03-picking-and-event-decks.md`, `scenarios/scenarios-i-04-mission-decks.md`; миниатюра примера на странице 1 изображает S1-01 и сверена с его переносом (подтверждено как карта S1-01, сторона 1444, без маски); Сценарии S1-00, S1-01 и S1-02 (печатные страницы 5–9) — `scenarios/scenarios-i-s1-00.md`, `scenarios/scenarios-i-s1-01.md`, `scenarios/scenarios-i-s1-02.md`. Индекс начальных страниц — `scenarios/scenarios-i-index.md`. S1-03 и S1-04 (печатные страницы 10–13) — `scenarios/scenarios-i-s1-03.md` и `scenarios/scenarios-i-s1-04.md`. S1-05 и S1-06 (печатные страницы 14–17) — `scenarios/scenarios-i-s1-05.md` и `scenarios/scenarios-i-s1-06.md`. Состав полей и маски изображений страниц 1, 6, 8 и 14 — в `scenarios/scenarios-i-map-illustrations.md`; география — в файлах раздела «География» выше. Следующие диапазоны — приложение Scenarios I (физические страницы 10–12) и хвост Scenarios II (физические страницы 9–13); см. `PLAN-2026-12-02.md`, шаги A–B. `Scenarios II`: введение и S2-01…S2-07 (физические страницы 1–8, печатные 1–15) перенесены в `scenarios/scenarios-ii-01-introduction.md` и `scenarios-ii-s2-01.md`…`scenarios-ii-s2-07.md`; не перенесены Targeting Charts ботов (стр. 9–12) и перепечатка Realm Player Aid (стр. 13). `Scenarios book 3.pdf` и `Книга сценариев 3.txt`/`Допчик/Книга сценариев 4.txt` — не начаты (шаги C–D плана).
