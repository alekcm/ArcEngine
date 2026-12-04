# E1b: Western Europe 1444 — северо-восток участка (Скандинавия, Балтика, Нидерланды, север France) — шаг E1

**Партия 9.175 (шаг E1b), 2026-12-02.**

**Источник:** `EU4/Карта мира.jpg` (1444 SETUP). Кропы 1:1: A = (x 2600–4409, y 0–1400); B = (x 2300–3500, y 1400–2500); верификация C = (1950–2450, 700–1200) при 2×. Координаты ниже — полные px (≈).

## Морские зоны и Trade Nodes

- Морские зоны: **NORWEGIAN SEA** (северо-запад кропа A), **NORTH SEA** (запад кропа A; далее к западу), **SKAGERRAK** (диагональ, центр A), **BALTIC SEA\*** (восток A; **звёздочка после названия — значение не объяснено на поле, флаг E7**).
- Trade Nodes: **Lübeck** (круг с монетами, восток A ≈ (3960, 1245)); **Champ.** (круг с сундуком/монетами, кроп B ≈ (2780, 2045)).

## Areas и Provinces (дословно)

### Скандинавия (кроп A)

| Area | Provinces | Порты | Держава (по гербу) |
|---|---|---|---|
| TRØNDELAG | Trondheim | Trondheim | ›Norway (золотой щит с красным львом) |
| VESTLANDET | Bergenhus | Bergenhus | ›Norway |
| ØSTLANDET | Akershus; Borgarsysla | Akershus; Borgarsysla | ›Norway |
| NORRLAND | Hälsingland | Hälsingland | ›Sweden (сине-золотой щит) |
| SVEALAND | Bergslagen; Stockholm | — ; Stockholm | ›Sweden; **Stockholm — столица** (крупный позолоченный картуш) |
| GÖTALAND & SKÅNE | Östergötland; Lund; Gotland | Östergötland; Lund; Gotland | Östergötland — ›Sweden; **Lund и Gotland — герб красно-белый крест = ›Denmark** (Area-принадлежность Lund/Östergötland подтверждена позицией; Gotland — own Area? флаг) |
| JUTLAND | Vestjylland; Østjylland; Holstein | Vestjylland; Østjylland; Holstein | ›Denmark (красно-белый крест); **Holstein — NPR-державa** (белый щит с красным emblem; по Player Aid столица-Holstein = Area Jutland) |
| SJÆLLAND & FYN | København; Slesvig | København; Slesvig | ›Denmark; **København — столица** (картуш) |

*Итого ›Norway = 4 провинции (Trondheim, Bergenhus, Akershus, Borgarsysla); ›Sweden = 4 (Hälsingland, Bergslagen, Stockholm, Östergötland); ›Denmark = 5 (Vestjylland, Østjylland, Holstein, København, Slesvig) + Lund и Gotland (см. флаг).*

### Нидерланды / Северная Европа (кроп B)

| Area | Provinces | Порты | Примечания |
|---|---|---|---|
| NETHERLANDS (диагональ) | Amsterdam; Zeeland; Gelre; Friesland | Amsterdam; Zeeland; Friesland (якорь на верхней кромке) | |
| FLANDERS & WALLONIA | Brugge; Gent; Antwerpen; Liège; Namur; Luxembourg | Brugge; Gent; Antwerpen | **Brugge и Luxembourg подчёркнуты** |
| WESTPHALIA | Münster; Kleve; Bremen | — | **Bremen подчёркнут**; чёрный имперский орёл (HRE-символ) |
| RHINELAND | Köln; Trier; Mainz; Frankfurt; Pfalz | — | орёл; (фрагменты «Sa…», «Ul…» на правой кромке → E1d) |
| SWITZERLAND | Bern; St. Gallen; Genève | — | треугольный шов границы (см. ниже) |
| SEINE | Paris; Champagne | — | **Paris — столица** (картуш); **Champagne подчёркнут** |
| BRITTANY & NORMANDY | Normandie; Caux; Maine; Anjou; Saintonge; Poitou | Normandie; Caux; Saintonge | Area-принадлежность Maine/Anjou/Saintonge/Poitou — флаг (между ярлыками BRITTANY & NORMANDY и LOIRE) |
| LOIRE | Orléans; Berry; Bourbon | — | (+ фрагменты щитов на нижней кромке → E1c) |
| BURGUNDY | Bourgogne; Franche-Comté | — | **Bourgogne подчёркнут**; герб белый с красным солитером (флаг легенды гербов); (+ 2 щита на нижней кромке → E1c) |

## Обозначения (наблюдения)

- **Религиозный watermark «Catholic»**: Trøndelag/Østlandet, Svealand, Götaland & Skåne (бледно), Sjælland & Fyn (бледно), Friesland, SEINE, BURGUNDY и др.
- **Имперские орлы (HRE)**: Westphalia, Rhineland — чёрные двуглавые орлы как символ владения ГСР.
- **Швы границ:** (а) простая белая линия — внутренние границы HRE/держав; (б) **красно-жёлтый пунктир** — вертикальная линия через Flanders/Burgundy/Rhineland (гипотеза: граница HRE «Not HRE» / внешняя граница ГСР — флаг E7); (в) **белая линия с чёрными треугольниками** — шов Norway–Sweden (кроп A) и вокруг Switzerland/Genève (кроп B). **Разрешено (DEBT-MAP-1, V46): это не особая граница, а официальная «Mountain border» из легенды (rules/02-map-board.md, пункт 5) — обычное соседство Area, просто переход через него стоит доп. Military Power (05-basic-actions.md, пример Castile→Andalucia).** Также обнаружено (V46): между TRØNDELAG и ØSTLANDET на кропе A нет вообще никакой линии (ни белой, ни треугольной) — они делят один безграничный массив суши; трактовано как прямое соседство (см. data/adjacency.json).
- **Подчёркивание имён провинций:** наблюдено (подчёркнуты): Lothian (кроп C), Brugge, Luxembourg, Bremen, Champagne, Bourgogne, København, Stockholm, London, Paris, Holstein (кроп A, фрагментарно). **Значение не объяснено на поле.** Гипотезы: (a) столица-провинция державы (но у столиц есть и картуш — противоречие); (b) провинции с Town-token на старте (сверить с `EU4/Стартовые условия 1444.png` и Setup Cards); (c) free cities/особый статус. **Флаг: разрешение в кросс-сверочной партии (E7/F).**
- **Столицы (картуши) в участке:** London (E1a), Paris, København, Stockholm. **В Area Scotland картуша столицы НЕТ** (кроп C 2×: все 4 провинции с одним малым гербом ›Scotland; Lothian подчёркнут) — флаг снят частично: маркер столицы Scotland не представлен на этом борду; семантика подчёркивания — см. выше.
- **Порты:** белый кружок с якорем.
- **Гербы (предварительно):** ›Norway — золотой щит, красный лев; ›Sweden — сине-золотой; ›Denmark — красный с белым крестом; ›England — четверочетный (фleur-de-lis + львы); ›France — синий с fleur-de-lis; ›Burgundy — белый с красным солитером (флаг легенды).

## Открытые флаги E1b

1. Значение подчёркивания имён провинций (кросс-сверка: `Стартовые условия 1444.png`, Setup Cards, правила) — E7/F.
2. Значение «BALTIC SEA\*» (звёздочка) и красно-жёлтого пунктира — ещё открыто, E7 (легенда). **Треугольный шов разрешён V46 (DEBT-MAP-1): это Mountain border, см. «Обозначения» выше.**
3. Area-принадлежность: Gotland; Maine/Anjou/Saintonge/Poitou; Sundgau (наблюдён в кроп B ≈ (3180, 2135), герб красно-белый горизонтальный — флаг).
4. Фрагменты на кромках кропов («Sa…», «Ul…», «Bra…», «Hann…», «Hanseatic?», нижние щиты LOIRE/BURGUNDY) — E1c/E1d.
5. Столбцовые номера сетки; точные pixel-bbox — E7.
6. Легенда гербов (полная) — E7.

## Следующий диапазон

**E1c** — Western Europe 1444, юг и центр: Иберия (Castile, Aragon, Portugal, Navarra, Granada), юг France (Languedoc/Provence), Италия (север: Milano, Venezia, Papal States и др.), остаток LOIRE/BURGUNDY, фрагменты RHINELAND/SWABIA.