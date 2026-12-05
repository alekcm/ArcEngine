# E6f: Сценарный образ S3-02 «The Italian Job» — ОКОНЧАТЕЛЬНАЯ классификация Areas встроенной карты — шаг E6 (партия 6/7) + подзадача «S3-02 scenario mask»

**Партия 9.189 (шаг E6f), 2026-12-02.**

**Источники:** `EU4/Карты/S3-02.PNG` (787×775 RGBA = встроенная карта сценария; в тексте C3b описан xref 188 1076×1057 — файл = переэкстракция); текст: `scenarios/scenarios-iii-s3-02.md` (партия 9.159; черновик классификации там же); композит `EU4/Карта мира.jpg` (география E1a–E1f). Просмотр: 2×-рендер встроенной карты (LANCZOS) + попытка попиксельной маски.

## 0. Метод и его состояние

- Попиксельная маска «серо-голубой тени» (sat<0.18 & blue & 90<max<210) дала frac 0.080 — **калибровка не удалась** (тень и море сливаются по тону; пигмент France-мавевый тоже частично синеват) → метод отброшен; классификация выполнена **визуально по 2×-рендеру** с опорой на географию E1a–E1f (флаг 1: при необходимости повторить с порогом по насыщенности относительно Sea Zone-эталона).
- Якоря выравнивания (титул «1444 SETUP», Colonist Pool) по 2×-оценке дают scale ≈ 4.3–4.8 (неустойчиво по пиксельным оценкам displayed-изображения) → точный affine не выводился (флаг 2; в C3b scale ≈4.3 по заголовку — принять как рабочее).

## 1. ОКОНЧАТЕЛЬНАЯ классификация Areas (по встроенной карте)

### В ИГРЕ (пигментные/насыщенные; подтверждено 2×)

- **Британия целиком:** Scotland (olive-yellow), Ireland (green: Ulaidh/Pale/Laighin/Mhumhain), England (red: Northumbria/East Anglia/Wales & Wessex/London/Oxford).
- **Пиренеи целиком:** Portugal (green), Castile (yellow-green), Aragon (yellow-brown: Zaragoza/Valencia?), Murcia/Andalusia (olive), Granada? (brown, юг — уверенность средняя).
- **Юго-запад France:** Aquitaine (mauve), Languedoc (bright teal: Montpellier), Provence (teal), **Burgundy** (blue-purple), а также pink-magenta-регион севернее Languedoc (≈Lombardy-позиция? или Toscana — ярлык не читаем; пигментный → в игре; флаг 3).
- **Италия:** Central Italy (палео-теал + оранжевый пунктир), Venetia (белый пунктир), Naples (purple boot), Sicily (red-brown), Sardenya (Corsica+Sardinia, brown).
- **Побережье Африки:** Northern/Southern Morocco, Tunisia/Ifriqiya, Algeria? (brown-olive полоса внизу).
- **Trade Nodes видны:** Genoa, Adriatic Sea, English Channel, North Sea, Bordeaux, Sevilla, Lübeck, Maghreb + DC-инсеты с NPR-обозначениями.

### В ЗОНЕ ЗАТЕНЕНИЯ (off limits; серо-голубой/десатурированный тон)

- Скандинавия (Norway, Sweden — Svealand, Gotland & Skåne), **Дания (Jutland, Sjælland & Fyn)** (см. флаг 4), Балтика (Livonia/Riga?), Poland/Great Poland (Wielkopolska, Mazovia?), Prussia, Russia/Muscovy-регион, Austria, альпийские (Tirol/Karnten/Steiermark/Salzburg), Swiss-регион, **север HRE (Lower Saxony, Westphalia, Saxony)** (десатурированный brown-gray), **Bavaria & Swabia / Swabia**, парижский бассейн France (Maine, Champagne, Picardie, Isle de France/Orléans?, Berry, Bourbonnais), **Brittany & Normandy**, Lorraine?, Alsace?.
- **Baleares** — тенистый (флаг 5).

### Разрешения спорных (черновик «средняя уверенность» → итог)

- **Lombarda:** пигментный pink-magenta/палео-тон в северной Италии → **В ИГРЕ** (согласуется с NOT-HRE-токенами и Influence FranceBot/Papal/Venice incl. Lombardy (2)/(1)/(1)); ярлык на 2× не читаем → флаг 3.
- **Croatia & Bosnia / Dalmatia:** по 2× — десатурированный тон у восточного берега Adriatic → **В ЗОНЕ ЗАТЕНЕНИЯ по образу**, но Influence ›Venice включает Dalmatia → **конфликт образ↔механика сценария** → флаг 4 (решение: образ приоритетен для off-limits; Influence может включать shaded-области как механический эффект — проверить в правилах Influence → E7).
- **север HRE (Lower Saxony/Westphalia/Saxony):** final = **В ТЕНИ** (на 2× нет уверенной пигментной зелени; черновик «не уверенно» закрыт как shadow).
- **Дания:** final = **В ТЕНИ по образу** (черновик склонялся к in-play по тёплым тонам усиленного рендера — на 2× тон десатурирован) → флаг 4.

## 2. Прочее board-релевантное из текста (уже перенесено в C3b; здесь — сверка)

- Rule-фраза перенесена полностью: «Use the 1444 side of the Western board. Many Areas are off limits, as shown by the shaded parts of the map image below».
- Trade Deck: только карты с Genoa/Adriatic Sea/Wien как primary/secondary (список T-ID в тексте); Missions/Milestones — не board.
- Состав встроенного изображения (C3b): полоса DC-миниатюр слева (4 поля с номерами стартовых NPR-обозначений) + WE 1444 + Colonist Pool + Trade Nodes — подтверждено 2×-рендером ✓.

## 3. Флаги E6f

1. Метод попиксельной тени не откалиброван (frac 0.080) — повторить порогом по насыщенности относительно эталонной Sea Zone; классификация выше = визуальная (2×).
2. Точный affine встроенной карты к композиту (scale 4.3 vs 4.8 по пиксельным оценкам) → E7.
3. Ярлык pink-magenta-региона северной Италии (Lombardy vs Toscana) не читаем на 2× → 3×/PDF xref 188 → E7.
4. Конфликты: Dalmatia/Croatia&Bosnia (shadow vs Venice Influence), Дания (shadow vs черновик in-play) → сверка с правилами Influence/Scenario bots → E7.
5. Baleares: shadow по образу — подтвердить 3× → E7.
6. Переэкстракция файла (787×775 vs xref 188 1076×1057): при 3×-верификации использовать PDF-эмбед напрямую → E7.

## 4. Следующая партия

**E6g — S3-03/S3-06/S3-08** (образы 987×620 / 1308×822 / 880×815) + сводная сверка 1618-компонентов; затем E7 (свод структуры поля + пакетные верификации).