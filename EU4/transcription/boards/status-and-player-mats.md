# Планшет статуса и изображения планшетов игрока и бота

## Источники и границы

- `EU4/BE6CB8ED351CC85CF2EE520B892C182D7DF4CCD7_Status_Mat-220519-1.png` — изображение Status Mat.
- `EU4/E018821F39DAF68EAD76776F18ED47ACA8148D7F_Player_mats7.jpg` — изображение Player Mat; области Ruler и Advisors у нижнего края предназначены для вставки карт персонажей под планшет, а не являются следствием обрезанного изображения.
- `EU4/424B80668BAAA46D19EE049D87767A39C5405B62_Player_mats8.jpg` — изображение Bot Mat.

Ниже сохранены подписи и значения непосредственно с этих изображений. Значки представлены в квадратных скобках; таблицы шкал передают печатные значения, а не начальное состояние конкретного сценария. Полные правила игрока — `rules/07-governing.md`, императора и курии — `rules/18-holy-roman-empire.md` и `rules/19-papal-curia.md`. Подписи Bot Mat не заменяют правила бота, которые пока не транскрибированы.

## Status Mat

### Papal Curia

Надпись: **Papal Controller: Most [Cardinals] on the track. Tie breaker: leftmost [Cardinal].**

Позиции слева направо: **Roma**, **1**, **2**, **3**, **4**, **5**, **6**. Пунктир отделяет Roma от остальных позиций; стрелка на шкале направлена от 1 вправо.

**Place new [Cardinal] in slot number 1 and slide the other [Cardinals] one slot to the right (then remove the rightmost [Cardinal] if now in an inactive slot).**

**Uncontested Control (no tie) in Phase 4:** [Prestige] = # of Catholic PRs − 1 (max. 3 [Prestige]).

**Bonuses:** для Advisor −1 [Ducat] upkeep; +1 [Diplomatic Power]; −1 [Administrative Power] to raise [Stability].

**Papal Actions (Age I and II):** *Excommunicate Ruler* (2 [Diplomatic Power]); *Call Crusade* (2 [Diplomatic Power]). Отдельное поле: **Committed to Crusade**.

### Imperial Authority

**Gain a bonus equal to [Imperial Authority] to Tax Income and [Manpower].**

| Значение | Напечатанные бонусы под позицией |
|---:|---|
| 0 | — |
| +1 | — |
| +2 | +1 [Diplomatic Power] |
| +3 | +1 [Diplomatic Power] |
| +4 | +1 [Diplomatic Power], 1 [Military Power] |
| +5 | +1 [Diplomatic Power], 1 [Military Power] |
| +6 | +2 [Diplomatic Power], 1 [Military Power], 1 [Prestige] |

Дополнительные подписи: **Defending the HRE:** с отдельным квадратным полем; **Official HRE Religion (may not change until Age III)** — показан жетон Catholic; **Increase Imperial Authority: [Administrative Power] = 1 + current [Imperial Authority] value**; отдельная область **Imperial [Manpower]**.

### Round Status и Power Struggle

Поля: **Event not taken**, **Event taken**, **Has Passed**. Для порядка паса напечатаны:

| Порядок | Значение на планшете |
|---|---|
| 1st | 5 [Ducats] |
| 2nd | 3/2 [Ducats] |
| 3rd | 2/0 [Ducats] |
| 4th+ | 1/0 [Ducats] |

Поле **Active Power Struggle**. Подпись: **Score this Power Struggle in the Income & Upkeep Phase, Step E**. Значения с косой чертой не интерпретируются здесь отдельно от правил паса.

## Player Mat (`Player_mats7.jpg`)

### Stability

На шкале слева направо −3, −2, −1, 0, +1, +2, +3. Под отдельными ячейками напечатаны значки:

| Значение | Значок под ячейкой |
|---:|---|
| −3 | −1 [Monarch Power] |
| −2 | +1 [Unrest] |
| −1 | −2 [Ducats] |
| 0 | — |
| +1 | +2 [Ducats] |
| +2 | −1 [Unrest] |
| +3 | +2 [Monarch Power] |

Действие порогов, моменты применения и выбор типа Power — в `rules/07-governing.md`.

### Towns (Base Tax)

Две верхние строки — 20 позиций малых городов. В каждой позиции сверху указаны монеты, снизу Manpower. Десятичные интервалы и соответствующие пары значений:

| Позиция | Base Tax | Manpower |
|---:|---:|---:|
| 1–2 | 1, 2 соответственно | 1, 1 |
| 3–4 | 3, 4 | 2, 2 |
| 5–6 | 5, 6 | 3, 3 |
| 7–8 | 7, 8 | 4, 4 |
| 9–10 | 9, 10 | 5, 5 |
| 11–12 | 11, 12 | 6, 6 |
| 13–14 | 13, 14 | 7, 7 |
| 15–16 | 15, 16 | 8, 8 |
| 17–18 | 17, 18 | 9, 9 |
| 19–20 | 19, 20 | 10, 10 |

Нижняя строка — восемь позиций больших городов:

| Позиция | Base Tax | Manpower |
|---:|---:|---:|
| 1 | 2 | 1 |
| 2 | 4 | 2 |
| 3 | 6 | 3 |
| 4 | 8 | 4 |
| 5 | 10 | 5 |
| 6 | 12 | 6 |
| 7 | 14 | 7 |
| 8 | 16 | 8 |

### Vassals (Vassal Tax)

Десять позиций слева направо. На позиции n показаны n монет и n Manpower для n от 1 до 10. Над первой позицией **1 token**, над второй **2 tokens**, со стрелкой вправо.

### Остальные видимые поля

- **Manpower Reserve:** **Exhausted** и **Available**.
- **Treasury**, со значком Ducat.
- Три области **Monarch Power:** **Administrative Power**, **Diplomatic Power**, **Military Power**.
- Герб державы, поле **Ch. Nat. Focus**, круг **State Religion**.
- Внизу расположены области **Ruler** и **Advisors**: карты персонажей вставляются под соответствующие области планшета (уточнение пользователя).

## Bot Mat (`Player_mats8.jpg`)

### Bot Power и Manpower

- **Bot Power:** поля **Available** и **Spent**, со значками Bot Power.
- **Manpower Reserve:** **Total [Manpower] (incl. Army) is always min. 3**.
- Отдельное поле **Army** со значком войска.

### Towns

Две верхние строки содержат 20 позиций, пронумерованных 1–20. На позициях 1–2 напечатан 1 [Manpower], на 3–4 — 2, далее каждая пара увеличивает значение на 1, до 10 на 19–20.

Нижняя строка содержит восемь позиций: подписи под значками Manpower — 2, 4, 6, 8, 10, 12, 14, 16; соответствующие значения Manpower — 1, 2, 3, 4, 5, 6, 7, 8. Последняя позиция дополнительно содержит **+1 [Bot Power]**.

### Focus и Ideas

Поля **Focus**: **Economic**, **Expansion**, **Politics**, **Warfare**. Отдельно показаны герб и круг **State Religion**.

Под **Ideas** три шкалы, каждая с позициями 1, 2, 3:

| Тип | Под позициями 1–2 | Под позицией 3 |
|---|---|---|
| Administrative | −1 [Unrest] | −2 [Unrest] |
| Diplomatic | +1 Artillery Die и +1 белый [Influence cube] | +1 Artillery Die и +2 белых [Influence cubes] |
| Military | +1 Infantry Die | +1 Infantry Die; **Siege 2 Tax per [Bot Power]** |

Скобки на изображении группируют позиции 1–2 и позицию 3 отдельно. Область действия значков определяется правилами бота, а не одной этой схемой.
