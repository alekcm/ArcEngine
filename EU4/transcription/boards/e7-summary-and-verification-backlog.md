# E7a: Свод структуры поля + консолидированный backlog верификаций — шаг E7 (партия 1/4)

**Партия 9.191 (шаг E7a), 2026-12-02.**

**Источники:** все `boards/e*.md` (E0–E6g), `rules/*`, `scenarios/*`. Назначение файла: (1) машинно-пригодный конспект структуры поля со ссылками на партии; (2) единый чек-лист всех накопленных флагов (верификации отложены в E7b–E7d).

## 1. Конспект структуры поля (ссылки)

- **Идентификация изображений/масштаб/координаты:** `e0-board-identification.md` (3 больших изображения + S1-02; композит 6803×4104 = PoP digital board scan; копирайт «Europa Universalis: The Price of Power © 2021 Paradox Interactive AB (publ)» — `e4` §0).
- **Western Europe 1444 (x≈1225–4409):** `e1a` (Britain), `e1b` (NE), `e1c` (South), `e1d` (Central Italy/Med + легенда поля §1 — авторитативная таблица обозначений), `e1e` (North-East/HRE), `e1f` (Italy/Africa edge/Colonist Pool).
- **Eastern Europe + Middle East 1444 (x≈4409–6803):** `e2` (EE: Балтика/Россия/Польша-Литва/Балканы/Крым/Кавказ + N&CA-врезка §3), `e4` (ME: Anatolia/Кавказ/Сирия/Ирак/Левант/Египет/Киренаика/Эгей).
- **Distant Continents (x≈420–1240 + Prestige-трек x≈60–390):** `e3` (AMERICA/AFRICA/INDIA & ARABIA/FAR EAST; Territories/circle-числа; буквы; green 1–4; Prestige 1–60).
- **`База 1444.jpg`:** `e5` (дубль композита + маска ×0.404 x≥4409).
- **Сценарные образы (14):** `e6a`–`e6g` (S1-02; S2-01; S2-02×4; S2-03×2; S2-04; S2-05; S3-02; S3-03; S3-06; S3-08) — типы: скан-композит (S1-02) / digital-скриншоты / встроенные карты; маски off-limits и PS-круги там же.
- **Player aid / боты / маты:** `realm-player-aid-western-europe.md`, `realm-player-aid-eastern-europe.md`, `realm-player-aid-distant-continents.md`, `bot-targeting-*.md` (7), `status-and-player-mats.md`.

### Морские зоны и Trade Nodes (свод)

- Зоны с `*` (галеи, 09a:301): BALTIC SEA*, GULF OF BOTHNIA*, BLACK SEA*. С `†`: GULF OF LION†, WESTERN MEDITERRANEAN†, ADRIATIC SEA†, CENTRAL MEDITERRANEAN†, AEGEAN SEA†, EASTERN MEDITERRANEAN†. Без маркеров: NORTHWESTERN ATLANTIC, NORTH SEA, NORWEGIAN SEA, DOGGERBANK, ENGLISH CHANNEL, BAY OF BISCAY, CENTRAL/ATLANTIC…, CARIBBEAN SEA, EASTERN/SOUTHEASTERN/WESTERN/SOUTHWESTERN ATLANTIC & PACIFIC, SEA OF JAPAN, EAST INDIES, GREAT AUSTRALIAN BIGHT, SEA OF OKHOTSK, INDIAN OCEAN, AEGEAN ARCHIPELAGO (= Sea Zone, `e4`), BLACK SEA*, SOUTHEASTERN ATLANTIC, EAST AFRICAN COAST (+oddity «adjacent to Indian Ocean»).
- Trade Nodes (circle с товаром): Main Map — Saxony, Lübeck, Wien, Genoa, Bordeaux, Sevilla, Adriatic Sea, Maghreb (E1d/e1f), Baltic Sea, Novgorod, Kiev, Kraków, Kazan, Astrakhan, Black Sea (E2), Alexandria, Aleppo (E4); DC — North America, South America, Ivory Coast, Indian Ocean, China & Japan, East Indies (E3; форма circle бирюзовая на Main Map / синяя на DC — флаг 12b).
- Буквенные соединения DC↔Main/DC: A,B,C,D,E,F,G,H,I; G/H/I = America↔Far East + доп. Monarch Power (02 Oddities); гаттер-маркеры «◄A/◄B/◄C» (y≈1180/2120/3500) — привязка флаг 6.
- Сухопутные соединения «To …»: WE↔DC (To Southern Morocco/North Sahara/Upper Egypt/Hejaz/Najd/Timbuktu?); EE↔N&CA (To Perm/Kazan/Saratov/Astrakhan ↔ ►To Volga/►To Nogai); EE↔DC (►To Isfahan/►To Tehran); ME↔DC (To Iraq/To Palestine/To Burma ↔ To Isfahan/To Basra/To Najd/To Hejaz/To Upper Egypt); N&CA↔DC (To Khiva/Samarkand/Xi'an/Beijing/Korea); DC↔DC (To Chagatai/To Bengal/To Oirat/Mongolia/Manchu/Furdan/To Armenia/Nogai/Kazakhistan).

## 2. Backlog верификаций (единый чек-лист; источники — флаги файлов)

- **T1 Подчёркивания/картуши (пакет 40+ имён):** e2-флаг 1, e4-флаг 4, e1d/e1e/e1f inline. Включая: Kraków/Moskva/Edirne картуши ✓; Sevilla-аномалия; Riga/Ryazan/Saratov/Suceava/Beloozero/Yaroslavl/Tyumen/Chagatai/Crimea/Circassia/Constantinople/Caffa/Tirgoviste/Albania/Szepes/Odoyev/Kasimov/Kijev/Lwów/Podole/Cernigovas/Poltava/Tambov/Don/Majar/Terek/Shirvan/Tblisi/Vanya/Selanik/Beograd/Kosovo/Buzau/Silistre/Edisanas/Goldingen/Reval/Livland/Königsberg/Österbotten/Kargopol/Arkhangelsk/Olonets/Ladoga/Neva/Polockas/Minsk/Naugardukas/Voluine/Žemaitija/Kaunas/Smolenskas/Sandomierz/Torda/Hunyad/Szabolcs + Hüdavendigär/Ankara/Kastamonu/Adana/Halab/Creta/Yanya/Bangazi/Fayyum + Gold Coast/South Sumatra. → **E7b**.
- **T2 Атрибуции Areas:** e2-флаг 2 (Neva/Ladoga, Polockas/Minsk, Vladimir/Murom/Galich, Sarai, Szepes, Kastamonu, Rzhhev, Red/White Ruthenia), e4-флаг 6 (Mush/Urfa/Shirvan/Terek/Adana). → E7b.
- **T3 player aid gaps (державы без строк):** e2-флаг 3 (Novgorod/Lithuania/Muscovy/Tver/Ryazan/Serbia/Wallachia/Moldavia/Transylvania/Crimea/Circassia/Saratov/Astrakhan/Kazan/Perm/Vologda/Ostrobothnia/Finland/Estonia & Livonia/Greece/Macedonia…). → E7b.
- **T4 Caffa «(Genoa)» колония:** e2-флаг 4. → E7b.
- **T5 Constantinople (Byzantium?/Ottoman?) и Ottomans capital (Edirne картуш vs player aid «(Mace. & Thr.)»):** e2-флаг 5/6. → E7b.
- **T6 Маркеры соединений/гаттер/буквы:** e2-флаг 7, e3-флаг 2, e4-флаг 7, e6c-флаг 6 (отображение координат). → E7c.
- **T7 HRE-пунктир в EE (отсутствие подтвердить):** e2-флаг 8. → E7c.
- **T8 Написания:** «Arkhangersk»/Arkhangelsk, Yanya/Ianya, Bangazi, «Constantinopel» (s3-06 печатно): e2-флаг 9, e4-флаг 9. → E7b.
- **T9 N&CA:** green-номер отсутствует vs Territories (e3-флаг 1); Territories vs Areas со щитами; парность маркеров (e2-флаг 10). → E7c.
- **T10 Vassal-маркеры/сюзерены:** e2-флаг 11 (Pskov/Beloozero/Suceava/Basarabia/Edisanas), e3-флаг 9 (Khiva/Samarkand/Mongolia). → E7c.
- **T12b DC-порты active/inactive; gold-атрибуции; INDIA Territories; подчёркнутые Territories; геральдика Realms DC; circle=Trade Node (цвет):** e3-флаг 3–8. → E7c.
- **T13 1618/PS:** раскраска 1618 vs `Делюкс 1618.jpg` (e6e-флаг 1, e6g); PS-локализации кругов (e6g-флаг 1); S3-02 affine/ярлык/переэкстракция (e6f-флаг 2/3/6); Dalmatia/Дания конфликты (e6f-флаг 4); S3-03 бело-серая полоса (e6g-флаг 2); S3-08 Italy-восток (e6g-флаг 3); S3-06 N&CA tint (e6g-флаг 5). → E7d.
- **T14 Семантика масок:** land-only сценарные vs полосная база (e6a-флаг 1, e5-флаг 1); smudge под Mhumhain (e6a-флаг 2). → E7d.
- **T15 Издание/копирайт:** PoP © 2021 — сверка с README/INVENTORY/sources (e4-флаг 1, e5-флаг 3, e6b §0). → E7d + **F2**.
- **T16 CJK-итог:** python-скан boards = 0 BAD (проверено в E6b/E6d/E6e/E6f/E6g-партиях); повторить после E7d. → E7d.
- **T17 Прочее inline:** WIELKOPOLSKA/Danzig/Kulm (e1e), Hannover-аномалия (e1d), Holland/Brabant (закрыто E1d), «подчёркнута Champagne» (закрыто E1e), картуш-гипотеза Large Province (закрыто E1d/E2: картуш = столица Major). → E7d.

## 3. План E7

- **E7b** = T1/T2/T3/T4/T5/T8 (таргет-кропы подчёркиваний и геральдики 3×).
- **E7c** = T6/T7/T9/T10/T12b (буквы/порты/соединения/vassals).
- **E7d** = T13/T14/T15/T16/T17 + обновление `README.md`/`INVENTORY.md`/`sources.json`-заметок + подготовка F1/F2.