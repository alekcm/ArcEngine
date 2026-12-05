# E7e-3: Affine-сверка 1618↔1444 (парные кропы) + Sea Zones-споты 1618-стороны — шаг E7e (партия 9.200)

**Партия 9.200 (шаг E7e-3), 2026-12-02.**

**Источники:** `EU4/Карта мира.jpg` (1444) и `EU4/Карты/Делюкс 1618.jpg` (1618), оба 6803×4104; парные композиты бок-о-бок (лев = 1444, прав = 1618): e7e3_pair_ladoga (5100–5450, 400–650), e7e3_pair_crimea (5600–6050, 2350–2650), e7e3_pair_okhotsk (5900–6400, 150–500), e7e3_pair_gibraltar (1350–1750, 3300–3600); споты 1618: e7e3_1618_northsea (3200–3900, 100–400), e7e3_1618_wmed (2600–3300, 2900–3200).

## 1. Affine-сверка ЗАКРЫТА: геометрия идентична, состояние различается

- **Ladoga/Karelia:** берега озера, горные узоры, Orthodox-watermark, label «KA…», arrow ↗ — **совпадают координата-в-координату**.
- **Crimea/Caffa:** полуостров, Caffa, якоря, label «Yedi Shkul» — идентичны; **различия только в токенах состояния**: 1444 = Crimea-щит (синее Π) + Caffa «(›Genoa)» (Genoa-щит); 1618 = Crimea + **красный Ottoman-мини-щит (вассал ✓ aid `Crimea → Ottomans`)** + Caffa = **Ottoman red-gold щит, пометка «(›Genoa)» отсутствует** (Caffa утрачена Genoa к 1618).
- **N&CA:** линия-связи Territories, «1»-круги West/East Siberia, river-эмблемы — идентичны; 1618: **Tyumen и West Siberia = gold-щиты с двуглавым орлом (Muscovy, gold-рамка)** — расширение Muscovy в Сибирь; Oirat-щит смещён (синий с сферой).
- **WE/Central Atlantic:** label «CENTRAL ATLANTIC», Catholic-watermark, **Seville Trade Node circle**, Coast-line — идентичны.
- **Вывод:** стороны 1444 и 1618 — **одна и та же проекция/сетка (6803×4104, попиксельное совпадение)**; модель E6a (affine/ratio) подтверждена; различия = исключительно игровые токены (щиты/пометки/пунктиры), что согласуется с E5/E6-масками. **Попиксельный перенос 1618-зон может выполняться переиспользованием геометрии 1444** (решение зафиксировано).

## 2. Sea Zones-споты 1618-стороны: список совпадает с 1444

- **Норвежское побережье (3200–3900, 100–400):** Coast-line идентичен 1444; provinces **«Trondheim»** (порт, белый якорь; **красно-белый крест-щит с gold-рамкой = Denmark-Norway Major**), area-ярлыки **«TRØNDELAGA» / «VESTLANDA»** (норвежская «Å»), mountain borders (white triangles), два arrow ↗.
- **Западное Средиземноморье (2600–3300, 2900–3200):** **«GULF OF LION†»** Sea Zone ✓ († = кромка-маркер, как в 1444), **«Genoa» Trade Node circle** (эмблема ящик/бочки/мешок) ✓, **«Barcelona»** (striped-щит gold-рамка + белый якорь), **островной порт с blue anchor** (Baleares) ✓ правило island-портов, тёмная trade-route линия через Genoa-нод.
- **Вывод:** имена Sea Zones и типология токенов на 1618-стороне совпадают с перенесённым 1444-списком (E0/E1/E4); полный перенос по зонам 1618 остаётся отдельной партией (решение E7d-2), но геометрия/имена/типы подтверждены спотами.

## 3. Обновление остаточных флагов (свод E0–E7e)

**Закрыто в E7e-1…E7e-3:** семантика букв/crown (правила 02-map-board); Territory vs Trade Node (коррекция E7d-1); якоря (blue = island, light-gray = Inactive DC-only, белый = обычный); HRE-пунктир + yellow/red стороны + Elector-eagles (правила); Yanya/Selanik/Athína/Albania/Kastamonu/Trebizond/Karaman/Adana/Cyprus написания+подчёркивания; Sarai ∈ ASTRAKHAN; Bangazi = обычный порт; affine 1618↔1444; Sea Zones 1618-споты; Alexandria/Seville/Genoa Trade Nodes подтверждены.
**Остаточные minor — статус E7f-1 (партия 9.203):** (1)–(4) закрыты: таблица букв A–I и позиция G — в `scenarios/scenarios-i-maps-distant-continents.md` §«Буквенные метки» (residual-флаги E7d-1/E7e-1 отозваны); число в круге Territory = номер грани Discover/Explore (rules 05:70–79); бейджи уголков = номера рамок мини-карт 1–4 (blue AMERICA / green AFRICA / orange INDIA & ARABIA / red FAR EAST); стороны HRE = red west вне / yellow east внутри (кроп 4× Brugge/Gent) + Dutch Core mini-щиты + Elector-eagles Köln/Kleve. Открыты: (5) Guria; (6) Imereti; (7) Adana; (8) Morea; (9) полный перенос 1618 по зонам (решение: переиспользовать геометрию 1444).

## 4. Следующий диапазон

**Шаг E7e закрыт** (E7e-1…E7e-3 + обновление f1-отчёта). Остаточные minor-флаги — необязательная партия «E7f-minor» по запросу пользователя.