# Инвентаризация книги сценариев IV — Defying Destiny

Снимок данных текущей ветки после добавления программ 102-3, 124-1, 219-2 и 220-1. Область: содержимое книги IV,
включая её варианты к сценариям I–III, новые правила и ботов; карты вне самой
книги рассматриваются как зависимости, когда сценарии их используют. Это
инвентаризация наличия данных и путей исполнения, **не акт приёмки**. Проверки
и тесты по просьбе пользователя не запускались.

## Итог и границы подсчёта

Точного общего числа «полностью готово / осталось» по всем правилам пока нет:
нет реестра атомарных требований книги и не проведена построчная проверка
поведения против каждого из них. Складывать сценарии, карты, варианты и функции
в один процент было бы вводящим в заблуждение. Ни одна цифра о наличии программы
ниже не гарантирует полноту исполнения.

Что установлено количественно:

- 10 из 10 основных сценариев S4-01–S4-10 присутствуют в данных и имеют
  сценарные настройки; **10 из 10 требуют полноценной сверки**, в том числе
  исполнения и поддержанных вариантов. Это не оценка «0 работают».
- В текущих `eventDecks` основных сценариев записано 248 разных ID событий:
  108 имеют программу версии 2, 5 — программу другого вида, 135 — не имеют
  программы и передаются в старый частичный обработчик. Все 248 ID есть в
  карточном каталоге. Другой вид программы не означает, что он полон.
- Все 135 без программы в этом срезе — DD-события. Дополнительно имеются
  другие DD-события, используемые вариантами или иными режимами; **нельзя
  приписывать все 181 отсутствующих из полного DD-каталога непосредственно
  десяти основным сценариям**.
- На всех 16 картах Power Struggle в данных есть пути автоматического подсчёта:
  6 DD и 10 базовых. Есть известные приближения и спорные трактовки; все
  применимые к книге карты требуют отдельной проверки критериев.
- В данных заведены 103 записи DD-миссий, 32 DD Milestones, 9 DD Ideas,
  3 Government Forms, 4 DD Trade Cards и 8 новых типов ботов. Это только
  количество записей, а не количество законченных реализаций.

Сравнение истории событий: в базовом коммите `f0e7192` в данных было 192
DD-события и ни одной программы; на `124ba1f` — 3 программы, сейчас — 11.
Следовательно, за текущую ветку добавлено **11 программ**, но это не число всей
сделанной работы и не число полностью проверенных событий. Изначальные
тексты DD-событий уже присутствовали в базовом коммите.

## События: десять основных сценариев

Подсчёт производится по массивам `eventDecks[].first/second` из
`EU4/transcription/data/scenarios.json`, без суммирования повторяющихся ID
внутри каждого сценария. Значения по строкам **нельзя складывать**: одни и те
же карты встречаются в нескольких сценариях. Это не полная выборка всех
печатных вариантов: в частности, у S4-05 в текущих данных отражена только
Age I, хотя транскрипция печатает также необязательные Age II–III.

| Сценарий | ID в данных | Программа v2 | Другая программа | Нет программы |
|---|---:|---:|---:|---:|
| S4-01 | 112 | 33 | 4 | 75 |
| S4-02 | 20 | 9 | 1 | 10 |
| S4-03 | 40 | 23 | 0 | 17 |
| S4-04 | 54 | 24 | 0 | 30 |
| S4-05 | 28 | 11 | 1 | 16 |
| S4-06 | 48 | 23 | 0 | 25 |
| S4-07 | 30 | 20 | 1 | 9 |
| S4-08 | 56 | 33 | 1 | 22 |
| S4-09 | 48 | 33 | 1 | 14 |
| S4-10 | 48 | 25 | 2 | 21 |

Пять карточек с программой другого вида: 159B, 21A-2, 33A-2, 34A-2,
44A-1. Одиннадцать DD-карт с программой: 11A-4, 14A-4, 23A-4, 31A-3, 367B,
370B, 461B, 102-3, 124-1, 219-2, 220-1. Последние две входят в печатную
необязательную эпоху II S4-05 и не входят в таблицу основных колод. Для 367B, 370B и 461B остаются известные вопросы к смежности и
исполнению коалиционной войны. Программа также не гарантирует поддержку всех
условий и персонажей.

## Состояние и остаток по сценариям

Все строки ниже: базовые данные и некоторые runtime-пути существуют; «сверить»
не означает, что обнаружена ошибка в каждом перечисленном правиле.

| Сценарий | Что нужно закончить или установить |
|---|---|
| S4-01 | Сверить setup, дополнительных NPR/manpower, DNPR expansion и выбор/порядок PS; полная колода в таблице выше имеет наибольший хвост событий. 7-игровые Tunis/Denmark — отдельный вариант, не отражён в `variant` записи. |
| S4-02 | Сверить Speed Scenario, пас, Curia и белые PS; 3-player и вариант с Bot требуют отдельной инвентаризации и поддержки/проверки. |
| S4-03 | Доска Asian Continent: Yarkand/Tibet, границы, Tax/faith, миграция save; общая Event-only HRE adjacency, а не только 23A-4; одно-/трёхэпохальный, 3-player/solo и 5-player варианты. |
| S4-04 | HRE/Italy off-map, ёмкости и соседство Main Flag, Roma Cardinal; Even Faster и 3-player варианты. |
| S4-05 | HRE/Italy и off-map; OR17–OR19 и Imperial Solidarity заданы в конфигурации, но наличие имён в конфигурации само по себе не исполняет правила — нужен аудит и реализация недостающих процедур. Опциональные колоды эпох II–III, 5-player, Imperial Favors и 7-player варианты. |
| S4-06 | Сверить замену дохода на Prestige, очки портов/слотов, исключение стартовых владений и торговую колоду; 4-player вариант. |
| S4-07 | Сверить команды, перенос ограничений Interregnum, Event Battlegrounds и победу с правилами Team и вариантом S1-05 из книги IV. |
| S4-08 | Сверить все особые процедуры OttomanBot: Siege Assault, DNPR expansion, Prestige, уничтожение и победа, колоды; Flavor Pack вариант и миссионное исключение. |
| S4-09 | Сверить условия Eclipsed, замену ботов/колод и победу; Flavor Packs, Hundred Years' War и Bold Ambition с 3 ботами. |
| S4-10 | Сверить смену ботов, две ветки, событие 234-1 и критерии победы; вариант с 3 ботами. 234-1 сейчас без отдельной Event-программы. |

У всех десяти записей поле `variant` равно null. Это факт структуры данных, а
не доказательство, что ни один вариант не реализован другим путём. Каждый
вариант необходимо проверять отдельно, включая доступность его в интерфейсе.

## Остальная книга IV

1. **Новые правила** (`dd-new-rules.md`): наёмные лидеры, семейства религий,
   Sunni/Shia, Government Forms, смена державы, новые жетоны и правила миссий.
   Есть части общей инфраструктуры, но нет полного построчного аудита
   ограничений назначения лидеров, переходов, эффектов и всех взаимодействий.
2. **Варианты I–III** (`dd-variants.md`): S1-01/S2-01 с альтернативными
   Events и Flavor Packs; S1-02/S1-06 на HRE/Italy; S2-02 на Asian Continent;
   S1-05 Team; S3-04 и S3-07 с DD Events; S3-02 и S3-08 на HRE/Italy.
   Необходимо отдельно проверить выбор варианта, setup, колоды и победу;
   данные базового сценария не доказывают реализацию варианта.
3. **Off-map Realms as PRs**: setup убранных жетонов, набор в Main Flag,
   наземная смежность, Base Manpower/NC, столица и ограничения мира. Текущая
   off-map поддержка NPR не доказывает исполнение этих PR-правил.
4. **7 игроков**: S4-01 с Tunis или Denmark, S4-05 с Florence или Netherlands;
   состав, стартовая расстановка, колоды, выбор миссий и порядок ходов.
5. **8 новых Bot Realms**: Германия, Италия, Орда, Берберия, Норвегия,
   Шотландия, Персия и Тевтонский орден. Изъятия карт представлены в
   `bots.ddBots` и читаются `EUBotTarget.removed`; в `targeting.json` нет
   записей с этими восемью ID. Это не доказывает отсутствие всех возможных
   алиасов, но печатные схемы и специальные RAID/Cleanse Heresy требуют
   сверки и реализации там, где их нет. Старая транскрипция сообщает о
   пропущенных диаграммах — нужно сверять имеющиеся PDF, не считать OCR
   достаточным источником.
6. **Карты и общие механики**: миссии, награды, Milestones, идеи, формы,
   торговля, Curia, религия и Power Struggle нуждаются в учёте там, где их
   конкретно использует книга IV. Данные или отдельная функция не доказывают
   полноту всех печатных условий.

## Проверка и источники

- `EU4/transcription/dd/dd-s4-01.md` … `dd-s4-10.md`, `dd-new-rules.md`,
  `dd-variants.md`; первичные PDF и изображения в `EU4/Допчик/`.
- Структурные данные: `EU4/transcription/data/{scenarios,events,ideas,bots,
  targeting,trade,powerstruggles}.json`; настройки `tools/eu-scenario-content.mjs`,
  программы событий `tools/eu-event-content.mjs`; runtime `js/eu/`.
- Последняя полная проверка была на `9bb4be1`; последующие исправления и тесты
  не запускались. Чтобы получить достоверное число полностью готовых требований,
  нужно составить по пунктам книги таблицу «источник → код → тест → результат»,
  завершить анализ вариантов и затем выполнить разрешённые пользователем тесты.

## Полный перечень событий из текущих основных колод

Статус: `v2` — программа версии 2; `other` — иная программа; `legacy` —
программы нет (старый частичный обработчик). Это механический статус, не
заключение о точности карточки. DD в графе «Источник» означает происхождение
записи из DD-транскрипций; остальные — базовые события.

| ID | Событие | Источник | Исполнение |
|---|---|---|---|
| 101-1 | The Hungarian Throne | базовый | v2 |
| 101-2 | The Italian Wars I | базовый | v2 |
| 102-2 | Christopher Columbus | базовый | v2 |
| 102-3 | The Impotent King | DD | v2 |
| 104-1 | End of Hundred Years' War | базовый | v2 |
| 104-2 | Claim to Throne of Naples | базовый | v2 |
| 106-1 | Veneto-Turkish Conflict | базовый | v2 |
| 106-3 | The Great Naval Reform | DD | legacy |
| 107-1 | Successor of Władysław III | базовый | v2 |
| 107-2 | Polish Golden Age | базовый | v2 |
| 110-1 | The Duke of Coimbra | базовый | v2 |
| 110-2 | Casa da Índia | базовый | v2 |
| 112-1 | The Pazzi Conspiracy | базовый | v2 |
| 112-2 | Nepotism of the Borgias | базовый | v2 |
| 113-1 | The Fate of Neumark | базовый | v2 |
| 113-2 | Succession of Stettin | базовый | v2 |
| 114-1 | The Ambrosian Republic | базовый | v2 |
| 114-2 | Aegean Tension | базовый | v2 |
| 115-1 | Anatolian Relations | базовый | v2 |
| 115-2 | A Common Enemy | базовый | v2 |
| 118-1 | The Aragonese Succession | DD | legacy |
| 118-2 | The Catholic Monarchs | DD | legacy |
| 119-1 | The Princes’ War | DD | legacy |
| 119-2 | Reunification of the Duchy | DD | legacy |
| 11A-1 | Comet Sighted | базовый | v2 |
| 11A-2 | Black Army of Hungary | базовый | v2 |
| 11A-3 | Imperial Intervention | базовый | v2 |
| 11A-4 | Growth of Cities | DD | v2 |
| 120-1 | King of Two Peoples | DD | legacy |
| 120-2 | Jagiellonian Dynasties | DD | legacy |
| 121-1 | Hubris of Charles the Bold | DD | legacy |
| 121-2 | End of a Dynasty | DD | legacy |
| 122-1 | Florentine Golden Age | DD | legacy |
| 122-2 | Bonfire of the Vanities | DD | legacy |
| 123-1 | Great Stand on the Ugra | DD | legacy |
| 123-2 | Headstrong Khans | DD | legacy |
| 124-1 | Consolidation of Power | DD | v2 |
| 124-2 | War of Succession | DD | legacy |
| 125-1 | The Polish Throne | DD | legacy |
| 125-2 | Muscovite-Lithuanian Wars | DD | legacy |
| 126-1 | Golden Ambrosian Republic | DD | legacy |
| 126-2 | Ludovico’s Ambition | DD | legacy |
| 127-1 | Moroccan Revolution | DD | legacy |
| 127-2 | Moorish Refugees | DD | legacy |
| 128-1 | Viceroy Erik’s Murder | DD | legacy |
| 128-2 | Knut Alvsson’s Rebellion | DD | legacy |
| 129-1 | Muscovite Civil War | DD | legacy |
| 129-2 | Boyar Factions at Odds | DD | legacy |
| 12A-1 | Revolts | базовый | v2 |
| 12A-2 | Disputed Succession | базовый | v2 |
| 12A-3 | Treaty of Tordesillas | DD | legacy |
| 130-1 | Tribal Power Struggle | DD | legacy |
| 130-2 | Rise of the Safawiyyah | DD | legacy |
| 131-1 | The French Princess’ Advice | DD | legacy |
| 131-2 | Gatekeeper of the Alps | DD | legacy |
| 132-1 | Saxon Fratricidal War | DD | legacy |
| 132-2 | University of Wittenberg | DD | legacy |
| 133-1 | Black Earls of Douglas | DD | legacy |
| 133-2 | Son Against Father | DD | legacy |
| 134-1 | The Prussian Confederation | DD | legacy |
| 134-2 | War of the Priests | DD | legacy |
| 135-1 | Ifriqiyan Splendour | DD | legacy |
| 135-2 | The Barbarossa Brothers | DD | legacy |
| 13A-1 | Plague | базовый | v2 |
| 13A-2 | The Peasants’ War | базовый | v2 |
| 13A-3 | A Bountiful Harvest | DD | legacy |
| 14A-1 | Border Friction | базовый | v2 |
| 14A-3 | Disloyal Allies | базовый | v2 |
| 14A-4 | Death of Matthias Corvinus | DD | v2 |
| 155B | The Renaissance! | базовый | v2 |
| 156B | Religious Zeal | базовый | v2 |
| 158B | The Neapolitan Succession | базовый | v2 |
| 159B | The Printing Press | базовый | other |
| 160B | Tatar Raids I | базовый | v2 |
| 162B | Fate of the Crimean Khanate | базовый | v2 |
| 163B | Iberian Diaspora | DD | legacy |
| 164B | Pretender to the Throne | DD | legacy |
| 165B | Scandal at the Curia | DD | legacy |
| 166B | Skanderbeg | DD | legacy |
| 167B | Jakob the Rich | DD | legacy |
| 168B | Vlad the Impaler | DD | legacy |
| 169B | Tragedy Strikes at the Court | DD | legacy |
| 170B | Cardinal and Condottiero | DD | legacy |
| 201-1 | The Shadow Kingdom | базовый | v2 |
| 201-2 | League of Schmalkalden | базовый | v2 |
| 202-1 | The Italian Wars II | базовый | v2 |
| 202-2 | The Portuguese Crown | базовый | v2 |
| 204-1 | Claims in Italy | базовый | v2 |
| 204-2 | Wars of Religion | базовый | v2 |
| 206-1 | Suleiman the Magnificent | базовый | v2 |
| 206-2 | Janissaries Demand Pay | базовый | v2 |
| 207-1 | Inheritance of Mazovia | базовый | v2 |
| 207-2 | Pacta Conventa | базовый | v2 |
| 210-1 | Conflict in Indian Ocean | базовый | v2 |
| 210-2 | King Sebastião’s Expedition | базовый | v2 |
| 212-1 | The League of Cognac | базовый | v2 |
| 212-2 | Resurgent Papacy | базовый | v2 |
| 214-1 | The League of Cambrai | базовый | v2 |
| 214-2 | Spice Trade Threatened | базовый | v2 |
| 215-1 | Deceitful Governors | базовый | v2 |
| 215-2 | Pilgrims and Merchants | базовый | v2 |
| 218-1 | A Male Trastámara Heir! | DD | legacy |
| 218-2 | The Muslim Threat at Sea | DD | legacy |
| 21A-1 | Comet Sighted | базовый | v2 |
| 21A-2 | Council of Trent | базовый | other |
| 21A-3 | An Ambitious Prince | DD | legacy |
| 221-1 | Scottish Privateers | DD | legacy |
| 221-2 | Calvinism Takes Hold | DD | legacy |
| 222-1 | Grand Duchy of Tuscany | DD | legacy |
| 222-2 | Commerce and Tolerance | DD | legacy |
| 223-1 | One Last Chance to Unite | DD | legacy |
| 223-2 | Golden Dawn, Silver Moon | DD | legacy |
| 224-1 | Two Kings, One Crown | DD | legacy |
| 224-2 | Edict of Torda | DD | legacy |
| 225-1 | Union of Lublin | DD | legacy |
| 225-2 | Great Hetman Era | DD | legacy |
| 226-1 | The Last Sforza | DD | legacy |
| 226-2 | The Spanish Road | DD | legacy |
| 227-1 | Stirrings in the South | DD | legacy |
| 227-2 | The Gold of Mansa Musa | DD | legacy |
| 228-1 | Archbishop Olav’s Schemes | DD | legacy |
| 228-2 | Growth of Commerce | DD | legacy |
| 229-1 | Russian and Baltic Interests | DD | legacy |
| 229-2 | The Fate of Veliky Novgorod | DD | legacy |
| 22A-1 | Plague | базовый | v2 |
| 22A-2 | Disputed Succession | базовый | v2 |
| 22A-3 | Hungarian Power Vacuum | DD | legacy |
| 22A-4 | The Great Peasants’ War | DD | legacy |
| 230-1 | Turmoil and Threats | DD | legacy |
| 230-2 | Abbas the Great | DD | legacy |
| 231-1 | The Ironhead | DD | legacy |
| 231-2 | The Hothead | DD | legacy |
| 233-1 | The Marriage of Mary | DD | legacy |
| 233-2 | The English Crown | DD | legacy |
| 234-1 | Reforming the Order | DD | legacy |
| 234-2 | War of the Polish Succession | DD | legacy |
| 235-1 | Caught Between Giants | DD | legacy |
| 235-2 | Foundations of a New Era | DD | legacy |
| 23A-1 | The Reformation Spreads | базовый | v2 |
| 23A-2 | Religious Turmoil | базовый | v2 |
| 23A-3 | Mughal Rise, Timurid Demise | DD | legacy |
| 23A-4 | Religious Migrations | DD | v2 |
| 24A-1 | Revolts in the Low Countries | базовый | v2 |
| 24A-2 | Dutch Declare Independence | базовый | v2 |
| 24A-3 | Border Friction | базовый | v2 |
| 24A-4 | Corsairs | базовый | v2 |
| 251B | Barbarossa the Corsair | базовый | v2 |
| 255B | Imperial Intervention | базовый | v2 |
| 257B | Privateers | базовый | v2 |
| 260B | Portuguese Colonization | базовый | v2 |
| 262B | A Scandinavian Power | базовый | v2 |
| 263B | Tatar Raids II | базовый | v2 |
| 264B | Carpathian Principalities | базовый | v2 |
| 265B | The Valladolid Debate | DD | legacy |
| 266B | Holy League Armada | DD | legacy |
| 267B | Voyages of Verrazzano | DD | legacy |
| 269B | A Personal Union | DD | legacy |
| 271B | Moldavian Magnate Wars | DD | legacy |
| 272B | Livonian Wars | DD | legacy |
| 273B | Opportunist Condottiero | DD | legacy |
| 274B | A Broadened Worldview | DD | legacy |
| 301-1 | The Catholic League | базовый | v2 |
| 301-2 | Noble Revolt in Hungary | базовый | v2 |
| 302-1 | The Iberian Revolts | базовый | v2 |
| 302-2 | Decline of the Habsburgs | базовый | v2 |
| 304-1 | Huguenot Rebellions | базовый | v2 |
| 304-2 | Protestants Expelled | базовый | v2 |
| 306-1 | Janissary Coup | базовый | v2 |
| 306-2 | New Military Ideas | базовый | v2 |
| 307-1 | Khmelnytsky Uprising | базовый | v2 |
| 307-2 | Ending the Stagnation | базовый | v2 |
| 312-1 | Dream of Italian Autonomy | базовый | v2 |
| 312-2 | Grand Administrative Reform | базовый | v2 |
| 315-1 | Factional Power Struggle | базовый | v2 |
| 315-2 | Bedouin Raiders | базовый | v2 |
| 318-1 | The Fronde and Reaper’s War | DD | legacy |
| 318-2 | Castilian Succession Issue | DD | legacy |
| 31A-1 | Comet Sighted | базовый | v2 |
| 31A-2 | Global Trade | базовый | v2 |
| 31A-3 | A Wind of Patriotism | DD | v2 |
| 321-1 | End of the 12 Years’ Truce | DD | legacy |
| 321-2 | Change of Fronts | DD | legacy |
| 322-1 | Patron of Galileo Galilei | DD | legacy |
| 322-2 | Decline of the Grand Duchy | DD | legacy |
| 324-1 | Anti-Habsburg Insurrection | DD | legacy |
| 324-2 | Great Kuruc Uprisings | DD | legacy |
| 325-1 | The Headstrong Hetman | DD | legacy |
| 325-2 | Magnate Oligarchy | DD | legacy |
| 32A-1 | Privateers | базовый | v2 |
| 32A-2 | Disputed Succession | базовый | v2 |
| 32A-3 | Centralization of Power | DD | legacy |
| 330-1 | A Reign of Contrasts | DD | legacy |
| 330-2 | Decline of the Safavids | DD | legacy |
| 331-1 | Piedmontese Civil War | DD | legacy |
| 331-2 | Kingly Ambitions | DD | legacy |
| 334-1 | Shaping a Baltic Power | DD | legacy |
| 334-2 | King in Prussia | DD | legacy |
| 33A-1 | Plague | базовый | v2 |
| 33A-2 | Decadent Government | базовый | other |
| 33A-3 | Golden Age of Piracy | DD | legacy |
| 34A-1 | A Protestant Union | базовый | v2 |
| 34A-2 | Divine Right of Kings | базовый | other |
| 34A-3 | Border Friction | базовый | v2 |
| 34A-4 | Little Ice Age | DD | legacy |
| 353B | Royal Letter of Bohemia | базовый | v2 |
| 355B | Treacherous General | базовый | v2 |
| 357B | Corsairs | базовый | v2 |
| 359B | Influential Minister | базовый | v2 |
| 362B | Diplomatic Crisis | базовый | v2 |
| 364B | Russian Imperial Expansion | базовый | v2 |
| 365B | Anti-Imperialist Sentiments | DD | legacy |
| 366B | Peace of Westphalia | DD | legacy |
| 367B | Interconnected Economies | DD | v2 |
| 368B | Travels of Jean Chardin | DD | legacy |
| 369B | Unruly Mercenary Leader | DD | legacy |
| 370B | Grand Alliance | DD | v2 |
| 371B | War of Mantuan Succession | DD | legacy |
| 372B | Prince and Commander | DD | legacy |
| 373B | Cossacks in our Service | DD | legacy |
| 374B | Baltic Campaigns | DD | legacy |
| 418-1 | Aragonese Renaissance | DD | legacy |
| 418-2 | Winds of Change | DD | legacy |
| 41A-2 | The Industrial Revolution | базовый | v2 |
| 41A-3 | Diplomatic Revolution | DD | legacy |
| 421-1 | Fragmented Allegiances | DD | legacy |
| 421-2 | Brabant Revolution | DD | legacy |
| 424-1 | Cultural Renaissance | DD | legacy |
| 424-2 | Romanian Peasant Revolt | DD | legacy |
| 425-1 | The Dark Times | DD | legacy |
| 425-2 | Provisional Government | DD | legacy |
| 42A-1 | Disputed Succession | базовый | v2 |
| 42A-3 | Colonial Monopoly | DD | legacy |
| 430-1 | The Sword of Persia | DD | legacy |
| 430-2 | Turmoil to Tranquility | DD | legacy |
| 43A-2 | Vive la révolution ! | базовый | v2 |
| 43A-3 | Independence Claims | DD | legacy |
| 44A-1 | Soaring Bread Prices | базовый | other |
| 44A-3 | Partitioning the Pie | DD | legacy |
| 453B | Mass Desertion | базовый | v2 |
| 455B | Grand Coalition | базовый | v2 |
| 458B | Reign of Terror | базовый | v2 |
| 459B | Imperial Struggle | DD | legacy |
| 460B | Military Academy | DD | legacy |
| 461B | Grand Coalition II | DD | v2 |
| 462B | Peace Treaty Negotiated | DD | legacy |
| 466B | Kingdom of Italy | DD | legacy |
| 467B | Confederation of Magnates | DD | legacy |
| 468B | Revolutionary to Royalty | DD | legacy |

## Начата проверка по требованиям: 14A-4

Источник: `EU4/transcription/cards/dd-events-age-1-general.md`,
`EU4/transcription/rules/02-important-terms.md`. Программа:
`tools/eu-event-content.mjs` → `14A-4`; исполнитель: `js/eu/EURules.js`.

| Условие или эффект | Соответствующий путь | Статус доказательства |
|---|---|---|
| A: 2 Influence в **одной** венгерской области | выбор `hungarianArea`, затем Influence именно там | Исправлено; нужна проверка всей ветки A, включая ограничения размещения. |
| A: брак и союз с Hungary | `marriage`, `alliance` | Нужны случаи Hungary как PR/NPR, существующие отношения, отказы и лимиты. |
| B: бесплатная война с Hungary | `action: war` | Нужны разрешение, невозможная война, боевые продолжения и порядок эффектов. |
| B: Claim соседним или состоящим в браке PR | `scriptCondition` с `near` или `married`, далее `claim` | Добавлена неисполнявшаяся ранее проверка `near`; добавлен тест для одной области, вассала, оккупации и брака. Нужны тесты по морю, нескольким PR и всей очереди события. |
| B: переворот браков и +1 MIL | `succession`, `gain` | Нужна проверка на фактической колоде, включая PR Hungary и отсутствие браков. |
| Вторичные эффекты и персонаж | Общий сценарий завершения событий | Нужна проверка точного напечатанного порядка и свойств источника. |

Ни одна строка не помечена «доказано»: новые тесты не запускались по явному
запрету пользователя. Это пример требуемой трассировки, а не завершённая
проверка всех карт книги.
