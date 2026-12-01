# Перенос Europa Universalis: The Price of Power в текст

Цель — сохранить правила и данные компонентов так, чтобы ими можно было пользоваться без обращения к исходным изображениям и PDF. Это каталог рабочей транскрипции, а не реализация правил в движке.

## Содержимое

- `sources.json` — пофайловый реестр исходников в `EU4/` на момент инвентаризации: размер, SHA-256, размеры изображений и сведения о PDF/TXT. Файлы самого `transcription/` в него не входят. **Это не инвентарь отдельных карт или страниц.**
- `pages.json` — физические страницы PDF и предварительные заголовки TXT.
- `card-sheets.json` — предварительные координаты заполненных ячеек карточных листов.
- `INVENTORY.md` — сводка и сверка количества с перечнем компонентов, открытые вопросы.
- `WORKFLOW.md` — формат записей и порядок проверки.
- `rules/` — транскрипция основной книги, включая справочные страницы.
- `cards/` — отдельные транскрипции карт.
- `boards/status-and-player-mats.md` — подписи и шкалы планшета статуса и изображений планшетов игрока и бота.
- `BATCHES.md` — очередь и журнал партий. Продолжать с первой незавершённой партии; её диапазон и результат записывать в журнал.

## Результат инвентаризации

66 файлов: 8 PDF, 3 TXT, 30 PNG и 25 JPG. Единственная группа побайтовых дубликатов — лист миссий Kalmar Union в папках Denmark, Kalmar и Sweden. Все пути сохранены в реестре. Совпадение других файлов по содержанию, но не по байтам, не проверялось.

PDF основной книги — 48 физических страниц, solo/bot — 16, памятка — 3, сценарии I и II — по 13 физических страниц-разворотов. Три PDF дополнения: 1, 5 и 5 страниц. Номера физических страниц PDF могут не совпадать с напечатанными номерами страниц, особенно в книгах-разворотах.

Во всех восьми PDF извлекается хотя бы часть текста, однако это не подтверждает полноту: текст может быть внутри изображений, порядок чтения нарушен, а символы и таблицы — отсутствовать. Особенно подозрительны обзоры дополнения: 81, 2433 и 214 извлечённых символов соответственно; четыре из пяти страниц Mini-card содержат менее 50 извлечённых символов. Они требуют визуальной проверки и, возможно, OCR. Три TXT уже содержат английский текст; их соответствие оригиналам и полнота не проверены.

## Ограничения инвентаризации

Количество позиций на PNG оценено автоматически и сопоставлено с перечнем компонентов в `INVENTORY.md`. Принадлежность каждой карты к изданию, её ID, полнота карточного содержания, версий поля и материалов из TXT пока **не установлены**. Имена файлов и размеры не доказывают состав компонентов. Отсутствующие материалы можно подтверждать только после сверки с перечнями компонентов и самими источниками. Реестр не означает, что содержимое уже транскрибировано.

## Приоритет источников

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

Новые материалы из ветки EU (коммит `1e1f63f982a1105cacccfaeda4fab8b065c832ef`): `EU4/Scenarios book 3.pdf` и 15 новых изображений `EU4/Карты/`. Их содержимое и использование регионов по сценариям ещё не анализировались. Реестры и приведённые выше количества относятся к первоначальному снимку, не к обновлённому набору.

Diplomatic Deck 2023b: `cards/actions-diplomatic-rows01-02.md` содержит первые 20 позиций (строки 1–2); остальные позиции листа предстоит перенести.

Лист Diplomatic Deck 2023b завершён: 36 позиций в `cards/actions-diplomatic-rows01-02.md` и `cards/actions-diplomatic-rows03-04.md`. Следом остаются Military и Trade.

Military Deck 2023: `cards/actions-military-rows01-02.md` и `cards/actions-military-rows03-04.md` содержат 36 позиций листа.

Сверены по подписанным изображениям соответствия координат, ID и персонажей для Administrative Action строк 2–4 и Diplomatic Action. Trade: `cards/trade-row01.md`, `cards/trade-rows02-03.md` и `cards/trade-rows04-05.md` — 44 позиции листа, включая пометки светло-серых названий.

События Age I: `cards/events-age-1-row01.md`, `cards/events-age-1-row02.md`, `cards/events-age-1-row03.md`, `cards/events-age-1-row04.md`, `cards/events-age-1-row05.md`, `cards/events-age-1-row06.md` — все 56 позиций листа; остальные эпохи перенесены частично.

События Age II: `cards/events-age-2-row01.md`, `cards/events-age-2-row02.md`, `cards/events-age-2-row03.md`, `cards/events-age-2-row04.md`, `cards/events-age-2-row05.md`, `cards/events-age-2-row06.md` — все 58 позиций листа.

События Age III: `cards/events-age-3-row01.md`, `cards/events-age-3-row02.md`, `cards/events-age-3-row03.md`, `cards/events-age-3-row04.md`, `cards/events-age-3-row05.md`, `cards/events-age-3-row06.md` — все 57 позиций листа.

События Age IV: `cards/events-age-4-row01.md`, `cards/events-age-4-row02.md`, `cards/events-age-4-row03.md`, `cards/events-age-4-row04.md`, `cards/events-age-4-row05.md` — все 50 позиций листа.

Планшеты: `boards/status-and-player-mats.md` — Status Mat и видимые части Player Mat и Bot Mat; карта и прочие планшеты требуют отдельного переноса.

Solo & Bot Rules: `rules/solo-bot-01-03-setup-sequence-choices.md`, `rules/solo-bot-04-06-limitations-warfare-targeting.md`, `rules/solo-bot-07-09-turn-defend-siege-colonize-event.md`, `rules/solo-bot-10-13-military-diplomacy-naval-explore.md` и `rules/solo-bot-14-16-actions-peace-battles.md` — все 16 страниц книги. Колода: `cards/bot-deck.md` — все 24 карты. Таблицы целей: `boards/bot-targeting-novgorod-lithuania-bohemia.md` — Novgorod, Lithuania, Bohemia; `boards/bot-targeting-hungary-burgundy-brandenburg.md` — Hungary, Burgundy, Brandenburg/Prussia; `boards/bot-targeting-denmark-sweden-kalmar.md` — Denmark, Sweden, Kalmar; `boards/bot-targeting-aragon-portugal-castile.md` — Aragon, Portugal, Castile/Spain; `boards/bot-targeting-mamluk-venice-ottoman.md` — Mamluk, Venice, Ottoman; `boards/bot-targeting-netherlands-poland-muscovy.md` — Netherlands, Poland, Muscovy/Russia; `boards/bot-targeting-austria-england-france.md` — Austria, England, France. Все 21 комплекта имеющихся отдельных таблиц перенесены.

Справочник держав: `boards/realm-player-aid-distant-continents.md` — все разделы страницы 3 памятки Realm Player Aid, с датами, доходами, религиями и обозначенными сюзеренами. Страницы 1–2: `boards/realm-player-aid-western-europe.md` и `boards/realm-player-aid-eastern-europe.md`, включая легенду символов. Все три страницы памятки перенесены.

Defying Destiny, обзор Action + Trade: `cards/dd-military-action-cards.md` — все 10 Military и `cards/dd-trade-cards.md` — все 4 Trade. Сохранены печатные варианты и отмечены отдельные предложения из комментариев PDF; Administrative и Diplomatic: `cards/dd-administrative-action-cards.md` и `cards/dd-diplomatic-action-cards.md`, по 10 изображений каждого блока. Все четыре блока этого обзора перенесены; другие обзоры DD остаются.

Defying Destiny, Mini-card Overview: `cards/dd-ideas-government-forms.md` содержит все 9 идей и 3 формы правления со страницы 1; `cards/dd-milestones-age-1-4.md` — все 32 Milestones со страницы 2. На странице 3 перенесены первые четыре колонки с 16 миссиями Aragon, Bavaria, Bohemia, Burgundy, Florence/Tuscany и Milan: `cards/dd-missions-aragon-bavaria-bohemia-burgundy-florence-milan.md`. Остальные 16 миссий страницы 3 (Hordes, Hungary, Lithuania, Savoy, Saxony) — `cards/dd-missions-hordes-hungary-lithuania-savoy-saxony.md`. Все 32 карты с игровым текстом страницы 3 перенесены; на странице 4 перенесены 20 миссий Morocco, Norway, Novgorod, Persia и Scotland — `cards/dd-missions-morocco-norway-novgorod-persia-scotland.md`. Остальные 8 миссий Teutonic Order и Tunis — `cards/dd-missions-teutonic-order-tunis.md`, 6 Power Struggles — `cards/dd-power-struggles.md`. Страница 4 полностью перенесена. Первые три колонки страницы 5 и пояснения к номерам — `cards/dd-generic-missions-columns-1-3.md`; остальные 25 позиций — `cards/dd-generic-missions-columns-4-8.md`. Все пять страниц Mini-card Overview перенесены; остальные обзоры дополнения остаются.

Defying Destiny, Event Cards Overview: `cards/dd-events-age-1-general.md` — 4 общих A-события и 8 общих B-событий эпохи I, а также 102-3 Castile и 106-3 Ottomans со страницы 1. Остальные события обзора ещё не перенесены.

Defying Destiny, события держав эпохи I: `cards/dd-events-age-1-aragon-hungary.md` — обе карты для Aragon, Bavaria, Bohemia, Burgundy, Florence/Tuscany, Great Horde и Hungary (14 карт). Остальные фракционные события страницы 1 и остальные страницы обзора пока не перенесены.

Defying Destiny, события держав эпохи I: `cards/dd-events-age-1-lithuania-tunis.md` — по две карты Lithuania, Milan, Morocco, Norway, Novgorod, Persia, Savoy/Piedmont, Saxony, Scotland, Teutonic Order и Tunis. Вместе с файлами `dd-events-age-1-general.md` и `dd-events-age-1-aragon-hungary.md` перенесены все 50 карт с текстом страницы 1 Event Cards Overview DD; страницы 2–5 остаются.
