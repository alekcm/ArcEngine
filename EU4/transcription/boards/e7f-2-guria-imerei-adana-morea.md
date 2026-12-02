# E7f-2: Верификации Guria / Imereti / Adana / Morea + коррекция Mush — шаг E7f (партия 9.204)

**Партия 9.204 (шаг E7f-2), 2026-12-02.**

**Источники:** `EU4/Карта мира.jpg`; кропы 2×: e7f2_cauc (5950–6650, 2700–3350), e7f2_adana (5350–6000, 3200–3700); `realm-player-aid-eastern-europe.md` (ME-таблица); grep Aid/Rules для Morea (нет строк).

## 1. Флаг (6) Imereti — закрыт

- Кроп cauc: **«Imereti» подчёркнута** (light-blue щит с всадником) и **«Guria» подчёркнута + якорь** (ibex-щит) — обе в зелёной прибрежной Areas; ярлык **CIRCASSIA** лежит севернее (в кропе sarai E7e-2) в той же зелёной pigment-зоне → **провинции Imereti и Guria ∈ Area CIRCASSIA** = согласуется с aid `Imereti | Circassia` ✓.
- **Tbilisi** ✓ подчёркнута (red-щит всадник, TRANS…CAUCASIA area) = столица ›Georgia ✓ aid.

## 2. Флаг (7) Adana — закрыт

- Кроп adana: белая прибрежная полоса (Киликия) = **прибрежная часть той же Area KARAMAN**: province **«Karaman» подчёркнута** (hexagram-щит) лежит на этой полосе, ярлык KARAMAN — в глубине (серая часть); **«Adana» подчёркнута** (white-щит с красной инсценацией + якорь) на той же полосе → **Adana ∈ KARAMAN area** → aid `Ramazan | Karaman` (capital area ›Ramazan = Karaman) согласован ✓.
- **«Konya»** hexagram-щит без подчёркивания (провинция ›Karaman) ✓; **Cyprus**: остров + province подчёркнута + quartered-щит + якорь + пунктир островной границы ✓; **Teke** = Ottoman red-gold + якорь (Aydin); **Halab/Tarabulus/Dimashq** = Mamluk tan; SYRIA ✓.

## 3. Флаг (5) Guria — зафиксирован как расхождение борд↔aid (открыт)

- **«Guria» подчёркнута = столица державы**, но **строки Guria в Realm Player Aid нет** (grep по всем трём aid-страницам: пусто). Итог: **борд содержит державу ›Guria (capital province Guria, порт, собственный щит), отсутствующую в aid-таблицах** — документированное расхождение источника (аналог пробела Diplomatic-Idea: источник отсутствует). Гипотеза: PoP-держава, добавленная после печати aid, или пропуск таблицы. Остаточный флаг.

## 4. Флаг (8) Morea — закрыт с оговоркой

- Grep Aid/Rules: строк Morea/Mistra/Despot нет. На борту (e7e2_yanya): **«Morea» без подчёркивания**, щит = gold-white кварталы (семейство Byzantium-щита Constantinople), **без vassal-мини** → **Morea = province державы ›Byzantium** (строка Byzantium в aid есть: `Mace. & Thr.`), не столица и не вассальная держава. Оговорка: атрибуция по семейству щита (визуально).

## 5. Коррекция E7c: Mush

- Кроп cauc 2×: **«Mush» НЕ подчёркнута** (в E7c записано «Mush ✓ подчёркнута» — отозвано). Mush = province ›Aq Qoyunlu (blue-gray Π-щит), как **Erzurum** (тоже без подчёркивания). **Столичная province ›Aq Qoyunlu не подтверждена** (ни Mush, ни Erzurum не подчёркнуты; aid: capital area = Kurdistan) — minor остаток.
- **Bitlis** ✓ подчёркнута + white-sun-щит + **teal-мини «8» = Qara Qoyunlu** ✓ aid `Bitlis | Kurdistan | M 1 → Qara Qoyunlu` ✓. **Yerevan/Tabriz** = teal «8» ✓; **Diverse Faiths / Muslim / Orthodox watermarks** ✓; mountain borders ✓.

## 6. Статус остаточных флагов после E7f-2

Открыты: (5) Guria без строки в aid (задокументированное расхождение); (9) полный перенос 1618 по зонам (решение: переиспользовать геометрию 1444); minor: столица province ›Aq Qoyunlu.
Закрыты в E7f-1…E7f-2: (1)–(4), (6), (7), (8).

## 7. Следующий диапазон

**E7f-3** = 1618-раскраска Европы по регионам (обзорные кропы 1618-стороны: Scandinavia/Baltics, HRE, France/Iberia, Italy, Balkans/EE, Russia, Ottoman/ME) — закроет флаг (9) в объёме «державы и цвета регионов 1618» без попиксельного по-зонального переноса.