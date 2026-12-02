# F1/F2: Итоговая сверка поля (E0–E7) и отчёт — шаг F

**Партия 9.197 (шаг F), 2026-12-02.**

**Источники:** свод флагов E0–E7d-2 (все `boards/e*.md`); кропы F1: f1_gutterA/B/C (1050–1400 ×3), f1_nca_green (5719–6689, 100–600, 2×).

## 1. F1-сверка: остаточные флаги закрыты этими кропами

- **Буквы «◄A»/«◄B»/«◄C» НАЙДЕНЫ и привязаны** (E3-флаг 2 / E2-флаг 7 закрыты):
  - **«◄A»** — правая кромка DC-колонки, y≈1010 (уровень инсета AMERICA: Bahia «1», Rio de Janeiro «2»; South-Western Atlantic);
  - **«◄B»** — y≈2140 (уровень AFRICA: Madagascar ✓ подчёркнута, East African Coast «adjacent to Indian Ocean» + куб-иконка);
  - **«◄C»** — y≈3460 (уровень FAR EAST/EAST INDIES: Papua «3», буквы **H** и **I** с crown-эмблемами внутри DC-инсета; MADEIRA ✓ подчёркнута + Portugal-щит (quartos) + **синий якорь** = порт Atlantic-зоны; CENTRAL ATLANTIC-ярлык).
  - **Вывод:** «◄A/B/C» = маркеры **морских соединений DC↔WE** (стрелка ◄ направлена в DC-сторону); буквы **H/I** — отдельные маркеры внутри FAR EAST-инсета (crown-эмблема = бонус per 02 Oddities); буквы C/D/E (гаттер-кроп E7d-2) — второй набор (DC-внутренние уровни). Итого на борту: A, B, C (кромка DC) + C, D, E, H, I (внутренние) — **дублирование буквы C** в двух наборах зафиксировано (разные контексты: кромка vs инсет-уровень) — остаточный флаг семантики (02 Oddities).
- **Green-номера N&CA — флага нет:** N&CA-врезка (2×) содержит только **серые кружки «1»** (Ural/West Siberia/East Siberia/Okhotsk = Trade Nodes) и подчёркнутые столицы (Tyumen/Nogai/Oirat/Mongolia/Manchu/Furdan); **зелёных номеров в N&CA нет** (E3 §5 «green-номера НЕТ — флаг» закрыт: green-бейджи существуют только на **уголках DC-инсетов**: зелёный «2» = AFRICA, оранжевый «3» = INDIA & ARABIA — новый тип «бейдж инсета», E3-флаг закрыт).
- **Manchu/Furdan = щиты с вертикальной CJK-письменностью** (Manchu-эмблема); **Mongolia** = blue-щит полумесяц+сфера + **gold mini-щит = вассал ›Oirat** (aid `Mongolia | 2D; сюзерен Oirat` ✓); **Chagatai** = white/yellow эмблема; **letter «F»** подтверждён в правом-нижнем углу N&CA (Sea of Okhotsk-сторона) ✓ (E2 §3).
- **Порты Atlantic-зоны:** Madeira ✓ (подчёркнута + Portugal-щит + синий якорь) — E3-флаг «порты активных/серых не различал» частично закрыт: **синий якорь = активный порт** (Madeira/Okhotsk/Chile? — синий vs бело-серый distinction подтверждён на Okhotsk (белый) и Madeira (синий) — **разные цвета якорей = разные типы портов?** — остаточный флаг: semantics синий vs белый якорь).

## 2. Свод всех флагов E0–E7 (итог)

**Закрыты в E7a–E7d-2 (партии 9.191–9.196):** T1 (пакет подчёркиваний — все ключевые столицы/картуши верифицированы кропами; остаток: Riga-рамка 3×, Yanya-написание, Bangazi 3×), T2 (атрибуции: Neva/Ladoga/Olonets = KARELIA ✓ E7b2; Lwów/Podole = gold-рамка Poland ✓ E7c; Vladimir/Murom = CENTRAL RUSSIA ✓ E7c westEE; Sarai — остаточный), T3 (player aid: EE/ME/DC/N&CA-таблицы полны; E2-флаг 3 снят), T4 (Caffa «(›Genoa)» = колония), T5 (Macedonia & Thrace = Area столиц Edirne/Constantinople), T6 (буквы A/B/C/H/I + crown; Trade Nodes типология; «To …» соединения), T7 (HRE-пунктир EE), T8 (Arkhangelsk ✓, Bangazi ✓, «Kazakhistan» DC-находка; остаток Yanya), T9 (N&CA подчёркивания + green-флага нет), T10 (vassal-mini: Muscovy/Poland/Ottomans/Qara Qoyunlu/Oirat; текстовые сюзерены aid), T12b (DC-порты/gold/circle=Trade Node ✓), T13 (1618 Deluxe = полная скан-сторона; Colonist Pool; Prestige 30/60), T14 (щит Ming с CJK-знаком — цитата в S2-04/e7d-2; Manchu/Furdan CJK-щиты; семантика масок — E6-свод), T15 (копирайт verbatim ™).

**Остаточные флаги — статус после E7e (партии 9.198–9.200):**
1. ~~Буквы D/F/G/E~~ → семантика закрыта правилами `rules/02-map-board.md` (Map Oddities: G/H/I = America↔Far East + Monarch Power; crown-эмблема = MP-маркер); остаётся minor: полная таблица пар буква↔Sea Zone + позиция G (E7e-1).
2. ~~Семантика crown~~ → закрыто правилами (crown = MP-плата G/H/I); «дубль C» снят: ◄C на WE-кромке + C-кромка Africa-инсета = **два конца одного соединения** (E7e-1).
3. ~~Yanya/Bangazi/Ramazan/Candar/Trebizond~~ → закрыто E7e-2 (Yanya/Selanik/Athína/Albania/Kastamonu/Trebizond/Karaman/Adana/Cyprus; Bangazi = обычный порт, коррекция).
4. ~~Sarai~~ → **ASTRAKHAN** (E7e-2).
5. ~~Якоря~~ → закрыто: синий = Island Province port, светло-серый = Inactive (только DC), белый = обычный (правила 02:41/13:102 + бортовые кропы E7e-2).
6. ~~1618 Sea Zones~~ → споты подтверждены (GULF OF LION†, Genoa/Alexandria/Seville-ноды, TRØNDELAGA/VESTLANDA); полный перенос по зонам 1618 — отдельная партия (решение зафиксировано).
7. ~~Affine 1618↔1444~~ → **закрыта**: 4 парных композита попиксельно идентичны по геометрии; различия = только токены состояния (Crimea-вассал Ottoman-мини 1618, Caffa без «(›Genoa)», Tyumen/West Siberia = Muscovy-щиты) (E7e-3).
8. AEGEAN ARCHIPELAGO = Sea Zone ✓ (E4) — справочно.
**Новые minor-флаги E7e-2/3 — статус E7f-2 (партия 9.204):** ~~Imereti-координаты~~ → закрыто: Imereti/Guria ∈ Area Circassia (кроп cauc, aid-строка Imereti ✓); ~~Area Adana~~ → закрыто: Adana ∈ Karaman (прибрежная полоса Area Karaman, aid Ramazan|Karaman ✓); ~~Morea~~ → закрыто: province ›Byzantium (E7f-2; уточнение E7f-3: внутри Area GREECE). **Guria** — подчёркнута на борту (столица державы) без строки в aid → задокументированное расхождение источников (открыт; закрыт только aid-дополнением). Коррекция E7c: Mush не подчёркнута (отозвано); столица ›Aq Qoyunlu не подтверждена (minor). ~~число в круге Territory~~ → закрыто: номер грани Discover/Explore (rules 05:70–79). ~~green/orange-бейджи DC-инсетов~~ → закрыто: номера рамок мини-карт 1–4 (DC-транскрипт). ~~yellow/red-стороны HRE~~ → закрыто: red=вне (west), yellow=внутри (east), кроп 4× Brugge/Gent + Dutch Core mini-щиты + Elector-eagles Köln/Kleve. ~~таблица букв A–I + буква G~~ → закрыта существующим DC-транскриптом (§«Буквенные метки»); residual-флаги E7d-1/E7e-1 отозваны (E7f-1).

## 3. F2-отчёт: состояние переноса поля

- **Сторона 1444:** перенесена полностью (E0–E4): WE (E1a–E1f), EE + N&CA-врезка (E2), DC-колонка (E3), ME/AFRICA (E4); Sea Zones, Areas, Provinces, Trade Nodes, державы/подчёркивания, вассалы/колонии, соединения, watermarks — дословно с карты.
- **Сторона 1618:** обзор Deluxe-скана (E7d-2): заголовок/раскраска/Colonist Pool/Prestige/DC-инсеты — зафиксированы; **попиксельный перенос 1618-зон не выполнялся** (решение: affine-модель E6a + дубль-сетка; при необходимости — отдельная партия).
- **Верификация E7:** T1–T17 закрыты (кроме 8 остаточных флагов п.2); player aid-таблицы (3 страницы) полностью сверены с бортом; копирайт verbatim.
- **Источники:** `Карта мира.jpg` (1444-композит), `База 1444.jpg` (дубль), `Карты/Делюкс 1618.jpg` (1618-сторона), `EU_Realm_Player_Aid-2023-TTS.pdf` (3 стр.), 14 сценарных изображений (E5/E6), правила/сценарии (шаги A–D).

## 4. Следующий диапазон

**Шаг E закрыт полностью (E0–E7d-2 + F1/F2).** Остаточные флаги п.2 — необязательные (не блокируют использование транскрипции); при запросе пользователя — отдельная партия «E7e-остатки».

**Итог E7f (партии 9.203–9.205):** шаги E7f-1…E7f-3 закрыты 8 из 9 остаточных флагов; открыт остаток «Guria без строки в aid» (расхождение источников, не верификация). Полный список: `boards/e7f-1-minor-flags-closed.md` §5, `boards/e7f-2-guria-imerei-adana-morea.md` §6, `boards/e7f-3-1618-coloring-regions.md` §4–5.
