# Scenarios I/II — приложение Bot Realm Targeting Charts: индекс и статусы сверки

**Назначение:** индекс страниц приложения «Bot Realm Targeting Charts» в книгах Scenarios I и Scenarios II и статус сверки каждой страницы с уже перенесёнными таблицами целей из `Фракции/**/Targeting_*.jpg`. Страницы приложения — перепечатки тех же схем; для каждой страницы записывается, какая существующая запись её покрывает и чем подтверждено совпадение. Новые правила или уникальные условия здесь не вводятся: если при сверке найдётся отличие, оно записывается отдельной партией.

**Правило чтения схем** — в `boards/bot-targeting-*.md` (нота START, стрелки с числами групп игроков, `>Realm`, `Realm in Area`, `Owner of Province`, звёздочки Deluxe/Fate of Empires). Значки в условии «Opponent with … in 2+ original Elector Areas» — [Town]/[Vassal], как в записях.

## Индекс страниц приложения

| Книга | Физ. стр. PDF | Печатная стр. | Баннер (бот) | Лист-источник схемы | Существующая запись | Статус |
|---|---|---|---|---|---|---|
| Scenarios I | 10 | 18 | AUSTRIABOT (Setup Cards 001-1, 001-2) | `Фракции/Austrian/…Targeting_Austria.jpg` | `boards/bot-targeting-austria-england-france.md` §AustriaBot | сверено 2026-12-02 (9.150): перепечатка, содержание идентично |
| Scenarios I | 10 | 19 | CASTILEBOT/SPAINBOT (Setup Cards 002-1, 002-2) | `Фракции/Spain/…Targeting_Castile.jpg` | `boards/bot-targeting-aragon-portugal-castile.md` §CastileBot/SpainBot | сверено 2026-12-02 (9.150): перепечатка, содержание идентично |
| Scenarios I | 11 | 20–21 | ENGLANDBOT, FRANCEBOT | `Фракции/England/…`, `Фракции/France/…` | `boards/bot-targeting-austria-england-france.md` §EnglandBot, §FranceBot | очередь A3 |
| Scenarios I | 12 | 22–23 | PORTUGALBOT, NETHERLANDSBOT | `Фракции/Portugal/…`, `Фракции/Netherlands/…` | `boards/bot-targeting-aragon-portugal-castile.md` §PortugalBot; `boards/bot-targeting-netherlands-poland-muscovy.md` §NetherlandsBot | очередь A3 |
| Scenarios I | 13 | — | выходные данные (copyright, second printing 2023) | — | одна запись в журнале | очередь A3 |
| Scenarios II | 9 | 16–17 | OTTOMANBOT (+ подписи Owner of Constantinople и пр.) | `Фракции/Ottoman/…Targeting_Ottoman.jpg` | `boards/bot-targeting-mamluk-venice-ottoman.md` §OttomanBot | очередь B1 |
| Scenarios II | 10 | 18–19 | POLANDBOT, KALMARBOT | `Фракции/Poland/…`, `Фракции/Kalmar/…` | `boards/bot-targeting-netherlands-poland-muscovy.md` §PolandBot; `boards/bot-targeting-denmark-sweden-kalmar.md` §KalmarBot | очередь B1 |
| Scenarios II | 11 | 20–21 | VENICEBOT | `Фракции/Venice/…Targeting_Venice.jpg` | `boards/bot-targeting-mamluk-venice-ottoman.md` §VeniceBot | очередь B2 |
| Scenarios II | 12 | 22–23 | LITHUANIBOT, NOVGORODBOT, BOHEMIABOT | `Фракции/Bots/…` | `boards/bot-targeting-novgorod-lithuania-bohemia.md` | очередь B2 |
| Scenarios II | 13 | 24 | перепечатка Realm Player Aid («Realms on the Eastern Europe Map…») | `EU4/4912…EU_Realm_Player_Aid-2023-TTS.pdf` | `boards/realm-player-aid-*.md` | очередь B3: сверка с памяткой |

## Детали сверки AustriaBot (Scenarios I, физ. 10 / печ. 18)

Метод: страница отрендерена из `EU4/8425…Scenarios_I-2.0-spreads.pdf` при 300 DPI (PyMuPDF), левая половина сравнена с Overview-изображением листа `Фракции/Austrian/…Targeting_Austria.jpg` — этот лист сам является сканом той же печатной страницы 18 (совпадают заголовок «Bot Realm Targeting Charts», баннер AUSTRIABOT, герб, нумерация и колонтитулы). Дополнительно проверены по зумам: ветви START (1 → Owner of Brescia; 2 → >Bavaria; 3 → >Bohemia; 4 → Owner of Pozsony; 5–6 → Opponent with [Town]/[Vassal] in 2+ original Elector Areas), цветовые метки групп (включая жёлтую дугу 1–2–3 Realm in Lombardy → >Venice и оранжевые 1-2-3 / 4-5-6 от Opponent …), блок-примечание про звёздочки и строку удаления карт Bot Deck (Age I: 3/10/11/12; Age II: 5/10/11/12; Age III: 5/10/11/12; Age IV*: 10/11/12/17). Все элементы совпадают с `boards/bot-targeting-austria-england-france.md` §AustriaBot, включая Setup Cards 001-1, 001-2. Отличий нет; страница не добавляет нового содержания.

## Детали сверки CastileBot/SpainBot (Scenarios I, физ. 10 / печ. 19)

Метод тот же: правая половина физ. страницы 10 при 300 DPI против Overview листа `Фракции/Spain/…Targeting_Castile.jpg` (скан той же печатной страницы 19: баннер CASTILEBOT/SPAINBOT, два герба, колонтитул 19). Проверены: ветви Military START (1–2 → Owner of Navarra; 3–4–5 → Realm in Andalucia; 6 → Realm in Portugal), Diplomatic START (1 → >Papal States; 2–3–4–5 → Realm in Aragon; 6 → >Portugal), средний уровень узлов и меток, строка удаления «Remove the following cards from CastileBot's Bot Deck: Age I: 4/10/12/20; Age II: 5/13/16/22; Age III: 4/8/13/19; Age IV*: 3/8/11/17» и Setup Cards 002-1, 002-2. Всё совпадает с `boards/bot-targeting-aragon-portugal-castile.md` §CastileBot/SpainBot. Отличий нет.

## Продолжение

Следующая партия — A3: Scenarios I физ. страницы 11–12 (печатные 20–23, EnglandBot/FranceBot/PortugalBot/NetherlandsBot) и физ. 13 (выходные данные). Затем шаг B: Scenarios II физ. 9–12 и 13. Для каждой страницы — тот же метод: рендер 300 DPI, сравнение с соответствующим листом `Фракции/**` и с существующей записью; отличия (если найдены) записываются полностью и не затирают прежние варианты.
