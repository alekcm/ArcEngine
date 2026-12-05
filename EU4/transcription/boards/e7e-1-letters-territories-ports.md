# E7e-1: Семантика букв/короны и Territory/Trade Node/якоря по правилам + свип кромок DC — шаг E7e (партия 9.198)

**Партия 9.198 (шаг E7e-1), 2026-12-02.**

**Источники:** `rules/02-map-board.md` (Map Oddities + метки схемы 1–31), `rules/13-non-player-realms.md:102`, `rules/09a-war-capacities-units.md:160`; кропы: e7e1_weA (1250–1480, 880–1060, 3×), e7e1_gFarEast (1100–1270, 3400–3820, 4×), e7e1_gAmerica (390–580, 850–1120, 4×); белый-скан полос кромок (numpy).

## 1. Семантика букв (флаги 1–2 E7d-1 закрыты правилами)

- `rules/02-map-board.md`: «All Sea Zones on Distant Continents are connected via **matching letters** to one or more Sea Zones on the Main Map or on other Distant Continents»; метка 21 «Соединения морей по совпадающим буквам»; **Map Oddities:** «For Ships to cross one of the **G, H, or I** connections, in any direction, **between the America and Far East maps**, you must pay an **extra Monarch Power** of your choice» + метка 28.
- **Crown-эмблема (шестигранник с короной) под буквами H/I = маркер платы Monarch Power** для соединений G/H/I (America↔Far East). Подтверждено кропами 4×: **H + crown** (America west margin y≈955–1011; FarEast east margin y≈3477–3533), **I + crown** (America west y≈1144–1200 по белому-скану; FarEast east y≈3706–3764).
- **◄A/◄B/◄C** (тёмно-синие серифные буквы + белый треугольник ◄ на WE-кромке DC-колонки): ◄A ≈ (1270–1305, 957–993); ◄B ≈ y≈2140; ◄C ≈ y≈3460 (рядом с ярлыком CENTRAL ATLANTIC). Это концы соединений DC↔Main Map (буквы на полях; стрелка ◄ направлена в сторону DC-колонки).
- **Полосы белых букв на кромках инсетов (numpy-скан):** America west: (955–1011)=H+crown, (1144–1200)=I+crown; FarEast east: (3477–3533)=H+crown, (3706–3764)=I+crown, (3872–3906)=? (якорь/начало); Africa west: (1633–1660), (1755–1783), (2370–2399) = три буквы без crown (типа C/B/D?); India&Arabia west: (2512–2533), (2637–2681).
- **Буква G не найдена** в просканированных окнах (minor остаток: позиция G — вероятно America west / FarEast east вне окон или на PACIFIC-кромке); **точная таблица пар «буква↔Sea Zone»** (какие зоны соединяет каждая буква) — отдельный свип-партия (minor остаток). Семантика при этом закрыта правилами полностью.

## 2. Коррекция E7d-1 §2: круги с цифрой на DC = Territories, НЕ Trade Nodes

- Правила: «Some sparsely populated Areas on the Distant Continents contain no Province. These Areas instead show a **circled number**, and are called **Territories**. Territories can be Colonized (p. 14)»; метка 19 Territory.
- Значит: **La Plata «2», Cape of Good Hope «2», Natal «2», South Sumatra «1», Moluccas «1», Vogelkop «2», Papua «3», Ural/W.Sib/E.Sib/Okhotsk «1», Gold Coast «2», Angola «1», Philippines «1», Timor «1», Australia «1–2» = Territories** (колонизируемые; E3 сам называл их Territories — согласуется). **Число в круге по правилам не расшифровано** (minor флаг: базовая ценность?).
- **Trade Nodes = круги с эмблемой** (ящик/бочки/мешок: South America, Ivory Coast, Baltic Sea, Kiev, Aleppo, Novgorod., Kazan, Astrakhan, Black Sea, Maghreb…) — метки 14 Maritime / 16 Inland Trade Node. E7d-1 §2 («цифра = value Trade Node») — **скорректировано здесь**.
- **Green/orange-бейджи на уголках DC-инсетов** (зелёный «2» AFRICA, оранжевый «3» INDIA & ARABIA): правилами не описаны → остаточный minor флаг.

## 3. Якоря/порты: цвета закрыты правилами (флаг 5 закрыт)

- **Синий якорь = Island Province port** («Island Provinces have blue Port symbols»; метка 13) — **Madeira** (blue anchor ✓, остров) подтверждён.
- **Светло-серый символ = Inactive Port** (13:102: «Inactive Ports have a light gray symbol, and do not provide any NC for their NPR Owners»; 02:41; метка 20) — **Bangazi** (бело-серый якорь) согласуется с Inactive (финальное подтверждение 4× → E7e-2).
- Обычный (белый/silver) якорь = обычный Port (метка 12); Large Ports = 2 Ports; Inactive не дают NC NPR-владельцам (09a:160).

## 4. HRE-граница по правилам (T7 добит)

- «What lies on the **yellow side** of the dotted HRE border is **inside** of the HRE; what lies on the **red side** is outside»; метки 24 HRE border, **25 Elector Area = Imperial eagles**. Наблюдение E7d-1 (серый пунктир на западной кромке EE) = HRE-граница ✓; проверка yellow/red-сторон на кропах 1618/1444 — не выполнялась (minor, не блокирует).

## 5. Остаточные minor-флаги E7e-1

1. Позиция буквы G + полная таблица пар буква↔Sea Zone (свип-партия).
2. Число в круге Territory — семантика (правила молчат).
3. Green/orange-бейджи уголков DC-инсетов — семантика.
4. Yellow/red-стороны HRE-пунктира — цветовая проверка (не блокирует).

## 6. Следующий диапазон

**E7e-2** = T8-остаток (Yanya, Bangazi 4×, Ramazan/Candar/Trebizond) + Sarai-атрибуция; **E7e-3** = affine-пары 1618↔1444 + Sea Zones-споты 1618; затем обновление `f1-final-verification-report.md` §2 и закрытие шага E7e.