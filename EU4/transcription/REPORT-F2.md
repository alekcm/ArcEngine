# F2: Итоговый отчёт покрытия — 82 файла реестра `sources.json` → статус → где перенесено → остаточные пробелы

**Партия 9.202 (шаг F2), 2026-12-02.** Метод: сверка реестра `sources.json` (82 записи: 9 PDF, 3 TXT, 43 PNG, 27 JPG) с журналом `BATCHES.md` (партии 9.149–9.202) и фактическими файлами `transcription/`. Обороты карт отсутствуют по сообщению пользователя и не проверялись.

## 1. Сводная таблица покрытия

| Группа | Записей | Статус | Где перенесено |
|---|---:|---|---|
| PDF: основная книга правил (48 стр.) | 1 | **полностью** | `rules/00…22` (все страницы, версии 2.0 / 2nd printing 2023) |
| PDF: Solo & Bot Rules (16 стр.) | 1 | **полностью** | `rules/solo-bot-01…16` |
| PDF: Realm Player Aid (3 стр.) | 1 | **полностью** | `boards/realm-player-aid-western-europe.md`, `-eastern-europe.md`, `-distant-continents.md` |
| PDF: Scenarios I (13 стр.) | 1 | **полностью** (кроме Targeting Charts стр. 9–12 и Aid-перепечатки стр. 13 — см. пробелы) | `scenarios/scenarios-i-*.md` |
| PDF: Scenarios II (13 стр.) | 1 | **частично**: S2-01…S2-07 полностью; Targeting Charts (стр. 9–12) и Aid-перепечатка (стр. 13) не перенесены | `scenarios/scenarios-ii-*.md` |
| PDF: Scenarios book 3 (18 стр.) | 1 | **текст перенесён** (шаги D); изображения сцен — см. PNG-группу | `scenarios/scenarios-iii-*.md` (через D-партии), `boards/e6g-…` |
| PDF: DD Mini-card Overview (1 + 5 + 5 стр.) | 3 | **полностью по обзорам** (5 страниц обзоров, все карты с ID) | `cards/dd-*.md` |
| TXT: `Книга правил.txt` | 1 | **покрыто PDF** (заготовка; G/H/I восстановлены из PDF) | — (вспомогательные строки в заголовках `rules/*`) |
| TXT: `Книга сценариев 3.txt` | 1 | сопоставлен с book 3; построчная точность не подтверждена; авторитет — PDF | `scenarios/` (D-партии) |
| TXT: `Книга сценариев 4.txt` (`Допчик/`) | 1 | сопоставлен с книгой IV (S4-xx) | `scenarios/`, `dd/dd-s4-*.md` |
| JPG: поле | 4 | **полностью** (1444-композит ×2 = дубль; 1618-сторона) | `boards/e0…e7e-3` (E0–E7e) |
| JPG: `Карты/S1-02.jpg` | 1 | **полностью** (E6a) | `boards/e6a-scenario-s1-02.md` |
| JPG: Player mats ×2 | 2 | **полностью** (видимые части) | `boards/status-and-player-mats.md` |
| JPG: Targeting ×21 | 21 | **полностью** (7 комплектов таблиц) | `boards/bot-targeting-*.md` |
| PNG: карточные листы | 30 записей = **28 уникальных листов** (Missions-Kalmar ×3 = побайтовый дубль) | **полностью по позициям** (668 уникальных позиций; ID/обороты — в партиях переноса) | `cards/*` + `card-sheets.json` |
| PNG: сценарные скриншоты S2-01…S3-08 | 12 | **полностью** (E5/E6: маски/классификации/тексты) | `boards/e5…e6g-*.md` |
| PNG: Status Mat | 1 | **полностью** | `boards/status-and-player-mats.md` |

Итого 82 записи реестра: **перенесено полностью — 7 групп / 46 записей; с оговорками — 4 (book 3/4 TXT — построчная точность не подтверждена, авторитетны PDF; DD за пределами обзоров — источника нет в репозитории; Kalmar-дубль — запись реестра; Guria — расхождение борд↔Aid); 1618 по-зонально закрыто решением E7e-3 + раскраска E7f-3; явных «недоступных» источников нет.**

## 2. Остаточные пробелы (явный список, источники проверены)

1. **Idea Cards Diplomatic (10 карт Deluxe-состава)** — постоянный пробел: нет ни в одном из 82 файлов репозитория (PNG/rules PDF/TXT/DD-overview проверены в F1, партия 9.201); по заявлению пользователя от 2026-12-02 иных карт не существует. **Уточнение (партия 9.207):** не смешивать с Diplomatic **Action**-колодой (36 карт: Spy Network, Counterespionage, Subjugate, Royal Marriage, New Alliance, Study Technology, Naval Traditions; файл `…_Diplomatic_Deck-front-2023b.png`) — она перенесена полностью (`cards/actions-diplomatic-rows01-02.md`, `rows03-04.md`); отсутствуют именно **Idea**-карты дипломатического типа Monarch Power (действие Research, правило 8: сетка 3×3 = один столбец на тип). Idea-карты типов Administrative (10) и Military (10) перенесены полностью; механика правила 8 (Research, Prestige, Basic/Government Forms) перенесена полностью.
2. ~~Scenarios II, стр. 9–13~~ — **закрыто сверкой** (партии 9.152–9.154, `scenarios/scenarios-i-appendix-charts.md`): физ. стр. 9–13 — перепечатки схем из `Фракции/**/Targeting_*.jpg` и стр. 2 Realm Player Aid; все страницы сверены построчно (рендер 300 DPI) как идентичные существующим записям; уникальные элементы (уникальные Suggested Mission Decks, setup notes) перенесены в `scenarios/scenarios-ii-mission-decks.md` и записи bot-targeting.
3. ~~Scenarios I, стр. 10–12~~ — **закрыто сверкой** (партии 9.150–9.151): физ. стр. 10–13 — перепечатки схем из JPG-листов; сверены как идентичные (исправлена одна запись: FranceBot Military START 1–2–3); уникальные элементы (Introductions to the Featured Realms, setup notes) перенесены в `scenarios-i-featured-realms-introductions.md` и записи bot-targeting.
4. ~~Полный по-зональный перенос стороны 1618~~ — **закрыт E7f-3** (партия 9.205): державы/цвета 1618 зафиксированы по всем четырём квадрантам (`boards/e7f-3-1618-coloring-regions.md`: Англии red + crowned London, Шотландия/Ирландия green, Литва/Белая+Красная Русь/Киев purple, Muscovy tan + crowned Moscow, Бавария-Бургундия purple с красной границей, Кастилия yellow + crowned Madrid, Португалия green, Арагон orange, Византия+Рум green + crowned Constantinople, Крым green-вассал, Неаполь purple, Греция green); геометрия/сетка переиспользуют 1444 (решение E7e-3); попиксельный по-зональный перенос не требуется.
5. ~~Targeting Charts Scenarios I/II~~ — **содержание покрыто**: 21 JPG-лист перенесён как `boards/bot-targeting-*.md` (7 комплектов), страницы книг сверены как идентичные перепечатки (п.2–3); отдельных переносов страниц книг не требуется — уникального содержания они не добавляют.
6. **DD-содержимое за пределами трёх обзоров** (полные колоды дополнения) — в репозитории отсутствует как источник; обзорные страницы перенесены полностью.
7. **Построчная точность `Книга сценариев 3/4.txt`** — не подтверждена; авторитетны PDF-транскрипции.
8. **Minor-флаги поля E7e/E7f — статус закрытия (партии 9.203–9.205):** закрыты 8 из 9: таблица букв A–I (существующий DC-транскрипт; residual E7d-1/E7e-1 отозван), число в круге Territory (грань Discover/Explore, rules 05:70–79), бейджи DC (номера рамок 1–4), стороны HRE (red/west, yellow/east; Dutch Core мини; Elector-eagles Köln/Kleve), Imereti/Guria ∈ Circassia (aid), Adana ∈ Karaman (борд), Morea = province ›Byzantium + уточнение: внутри Area GREECE, 1618-раскраска (E7f-3). **Открыт остаток:** Guria подчёркнута на борту (столица державы) без строки в Realm Player Aid — задокументированное расхождение источников (E7f-2 §3). Детали: `boards/e7f-1-minor-flags-closed.md`, `boards/e7f-2-guria-imerei-adana-morea.md`, `boards/e7f-3-1618-coloring-regions.md`.
9. **Kalmar Missions-лист** — побайтовый дубль трёх путей учтён в реестре как три записи; в индексе позиций исключён (668 уникальных).

## 3. Версии и стороны (сводка E0/E5/E7d-2/E7e-3/F1)

- Поле: композит 1444 (© 2021, Deluxe: EE-сторона) + полная сторона 1618 («1618 SETUP», Deluxe/FoE); одна проекция/сетка 6803×4104.
- Копирайт verbatim: «Europa Universalis: The Price of Power™ © 2021 Paradox Interactive AB (publ)».
- Правила/материалы: 2.0, второе печатное издание 2023; Aid — Second Printing 2023 (TTS).
- Обороты карт: отсутствуют (сообщение пользователя).

## 4. Ссылки

Журнал партий — `BATCHES.md` (9.149–9.202). План и статусы шагов A–F — `PLAN-2026-12-02.md`. Открытые вопросы INVENTORY — `INVENTORY.md` §«Статусы задач сверки (F1)». Свод поля и backlog — `boards/e7-summary-and-verification-backlog.md`. Верификации поля — `boards/e7b…e7e-3`, `boards/f1-final-verification-report.md`.