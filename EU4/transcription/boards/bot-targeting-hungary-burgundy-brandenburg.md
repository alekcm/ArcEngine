# Bot Targeting Charts — Hungary, Burgundy, Brandenburg/Prussia

**Источники:** `EU4/Фракции/Bots/F9E96EB0D94C57C2DE4FD87D849ACBFA1E5F1EDF_Targeting_Hungary.jpg`, `EU4/Фракции/Bots/A4C3995698B5E908493BE6FF8E01FF0891EEECF1_Targeting_Burgundy.jpg`, `EU4/Фракции/Brandenburg/4253A73CA597E753B5A301DCF43266A55A8AFB4F_Targeting_Brandenburg.jpg`.

**Чтение:** `START` — исходный бросок. Далее каждая строка показывает исходящие из цели стрелки: числа — подписанные на стрелках результаты кубика, `→` без числа — единственная неподписанная стрелка. Названия одного узла в пределах схемы совпадают при нескольких входящих стрелках; отсутствие строки означает отсутствие исходящих стрелок. Правила допустимости целей, замены и переходов — `rules/solo-bot-04-06-limitations-warfare-targeting.md`, Targeting Charts. Префикс `>` перед Realm, типы `Realm in`, `Owner of` и звёздочки сохранены из источника.

**Перепечатки:** книга I, `EU4/842524C2E21DB21334A78A329DA90A4E6EA6047F_Europa_Universalis-Scenarios_I-2.0-spreads.pdf` — Brandenburg/PrussiaBot: PDF 12, печатная 23. Книга II, `EU4/B1A521405560618B94AE75EB02EB4729E42D8488_Europa_Universalis-Scenarios_II-2.0-spreads.pdf` — HungaryBot: PDF 12, печатная 22; BurgundyBot: PDF 11, печатная 20.

## HungaryBot

### Military Targeting Chart

- START: 1 → >Bohemia; 2–3 → Realm in Croatia & Bosnia; 4–5 → >Serbia; 6 → >Wallachia.
- >Bohemia: 1–3 → Owner of Silesia; 4–6 → Owner of Beograd.
- Realm in Croatia & Bosnia: 1–2 → >Bohemia; 3 → Owner of Beograd; 4–5 → >Ragusa; 6 → >Albania.
- >Serbia: 1–2 → Realm in Croatia & Bosnia; 3–4 → >Albania; 5–6 → Realm in Wallachia & Bul.
- >Wallachia: 1–4 → >Moldavia; 5–6 → Realm in Wallachia & Bul.
- Owner of Silesia → >Poland.
- Owner of Beograd → >Austria.
- >Ragusa: 1–2 → >Austria; 3–4 → Realm in Dalmatia; 5–6 → Realm in Greece.
- >Albania: 1–2 → Realm in Dalmatia; 3–4 → Realm in Greece; 5–6 → Realm in Macedon. & Thrace.
- >Moldavia → >Lithuania.
- Realm in Wallachia & Bul. → Realm in Macedon. & Thrace.
- >Poland: 1–3 → >Brandenburg/Prussia; 4–6 → >Lithuania.
- >Austria: 1–2 → >Brandenburg/Prussia; 3–4 → >Bavaria; 5–6 → Realm in Dalmatia.
- Realm in Dalmatia → >Venice.
- Realm in Greece: 1–3 → >Venice; 4–6 → >Ottomans.
- Realm in Macedon. & Thrace: 1–3 → >Ottomans; 4 → Realm in Crimea; 5–6 → >Byzantium.
- >Brandenburg/Prussia → >Saxony.
- >Bavaria → >Saxony.
- >Lithuania → >Muscovy/Russia.
- >Venice → Realm in Central Italy.
- >Ottomans → Realm in Crimea.
- >Byzantium → Realm in Crimea → >Muscovy/Russia.

### Diplomatic Targeting Chart

- START: 1–2 → >Bohemia; 3 → >Moldavia; 4 → >Wallachia; 5 → >Papal States; 6 → >Ragusa.
- >Bohemia: 1–3 → >Saxony; 4–6 → Realm in Prussia.
- >Moldavia: 1–3 → Realm in Prussia; 4–6 → >Lithuania.
- >Wallachia: 1–2 → >Bohemia; 3–4 → >Lithuania; 5–6 → >Ragusa.
- >Papal States: 1–3 → >Venice; 4–6 → Realm in Naples.
- >Ragusa: 1–2 → Realm in Naples; 3 → >Albania; 4–6 → >Serbia.
- >Saxony → >Brandenburg/Prussia.
- Realm in Prussia: 1–4 → >Brandenburg/Prussia; 5–6 → >Livonian Order.
- >Lithuania: 1–4 → >Livonian Order; 5–6 → >Genoa.
- >Venice: 1–2 → >Genoa; 3–4 → >Milan; 5–6 → >Florence.
- Realm in Naples: 1–2 → >Venice; 3–4 → >Florence; 5–6 → >Albania.
- >Serbia → >Albania.
- >Brandenburg/Prussia → Realm in Pomerania → Realm in Bavaria & Swabia.
- >Livonian Order → >Novgorod.
- >Genoa → >Switzerland → Realm in Bavaria & Swabia.
- >Milan: 1–2 → >Switzerland; 3–4 → Realm in Central Italy; 5–6 → Realm in Lombardy.
- >Albania: 1–4 → >Florence; 5–6 → >Byzantium.

**Remove the following cards from their Bot deck:** Age I: 7/10/11/12; Age II: 7/10/11/12; Age III: 4/10/11/12; Age IV: 4/10/11/12.

**Setup note:** We recommend not using Events 11A-2 or 264B if playing with HungaryBot. Use Event 11A-3 instead of 11A-2.

Place a Merchant in Wien [Trade Node], a [Royal Marriage] on >Bohemia and >Austria, and 2 Units in the Army. Place 4 [Influence], using the Diplomatic chart above.

## BurgundyBot

### Military Targeting Chart

- START: 1–3 → >Liege; 4–5 → >Lorraine; 6 → Realm in Switzerland.
- >Liege: 1–2 → Realm in Flanders & Wall.; 3–4 → Realm in Netherlands; 5–6 → >Lorraine.
- >Lorraine: 1–2 → >Frankfurt; 3–4 → Owner of Pfalz; 5–6 → Realm in Switzerland.
- Realm in Switzerland: 1–2 → Owner of Pfalz; 3–6 → Realm in Burgundy.
- Realm in Flanders & Wall.: 1–3 → Owner of Artois; 4–6 → Realm in Westphalia.
- Realm in Netherlands: 1–3 → Realm in Lower Saxony; 4–6 → Realm in Westphalia.
- >Frankfurt: 1–2 → Realm in Westphalia; 3–5 → Realm in Rhineland; 6 → Owner of Pfalz.
- Owner of Pfalz: 1–2 → Realm in Rhineland; 3–4 → Realm in Bavaria & Swab.; 5–6 → Realm in Burgundy.
- Owner of Artois → Owner of Caux.
- Realm in Lower Saxony: 1–2 → Owner of Holstein; 3–6 → >Saxony.
- Realm in Westphalia → >Saxony.
- Realm in Rhineland → Realm in Bavaria & Swab.
- Realm in Bavaria & Swab.: 1–2 → >Saxony; 3–4 → >Bohemia; 5–6 → >Austria.
- Realm in Burgundy: 1–3 → >Milan; 4–6 → >Austria.
- Owner of Caux: 1–3 → Owner of Nantes; 4–6 → Owner of Anjou.
- Owner of Holstein → Owner of Lübeck → >Brandenburg/Prussia.
- >Saxony: 1–3 → >Brandenburg/Prussia; 4–6 → >Bohemia.
- >Austria: 1–2 → >Bohemia; 3–4 → >Venice; 5–6 → >Hungary.
- Owner of Nantes: 1–4 → Owner of Bordeaux; 5–6 → >France.
- Owner of Anjou → Owner of Provence.
- >Milan: 1–2 → Owner of Provence; 3–4 → >Genoa; 5–6 → >Venice.
- >Brandenburg/Prussia → >Bohemia → >Hungary.
- Owner of Bordeaux: 1–3 → >England; 4–6 → >Navarra.
- Owner of Provence: 1–3 → >Navarra; 4–6 → Owner of Barcelona.
- >Genoa: 1–3 → Owner of Barcelona; 4–6 → Realm in Central Italy.
- >Venice → Realm in Central Italy.
- >Navarra → Owner of Barcelona → Realm in Central Italy.

### Diplomatic Targeting Chart

- START: 1–2 → Realm in Netherlands; 3–4 → Realm in Rhineland; 5–6 → >Savoy.
- Realm in Netherlands: 1–3 → Realm in Flanders & Wall.; 4–5 → Realm in Lower Saxony; 6 → Realm in Rhineland.
- Realm in Rhineland: 1–4 → Realm in Westphalia; 5–6 → >Switzerland.
- >Savoy: 1 → Realm in Rhineland; 2–4 → Realm in Lombardy; 5–6 → Realm in Languedoc.
- Realm in Flanders & Wall.: 1–4 → Realm in Brittany & Norm.; 5–6 → Realm in Westphalia.
- Realm in Lower Saxony: 1–2 → Realm in Pomerania; 3–6 → >Saxony.
- Realm in Westphalia: 1–3 → >Saxony; 4–6 → >Bavaria.
- Realm in Lombardy: 1–3 → >Switzerland; 4–6 → Realm in Central Italy.
- Realm in Languedoc → Realm in Central Italy.
- Realm in Brittany & Norm. → Realm in Aquitaine → Realm in Aragon.
- >Saxony: 1–3 → >Brandenburg/Prussia; 4–6 → >Bohemia.
- >Bavaria → >Bohemia.
- >Switzerland → >Bavaria.
- Realm in Central Italy: 1–2 → Realm in Aragon; 3–4 → Realm in Naples; 5–6 → >Venice.
- Realm in Naples → Realm in Aragon → >Portugal.
- Realm in Pomerania: 1–3 → >Denmark; 4 → >Sweden; 5–6 → >Brandenburg/Prussia.
- >Denmark → >Sweden.
- >Bohemia: 1–3 → >Brandenburg/Prussia; 4–6 → Realm in Wielkopolska.
- >Brandenburg/Prussia: 1–3 → Realm in Royal Hungary; 4–6 → Realm in Wielkopolska.

**Remove the following cards from their Bot deck:** Age I: 4/10/11/12; Age II: 4/10/11/12; Age III: 4/10/12/21; Age IV: 4/10/11/19.

**Setup note:** We recommend using Event 14A-3 instead of 14A-2 when playing with BurgundyBot.

Place a Merchant in Champagne [Trade Node], 2 Units in the Army, and a Ship in the English Channel. Place 4 [Influence], using the Diplomatic chart above.

## Brandenburg/PrussiaBot

**Setup Cards:** 013-1, 013-2.

**Setup note (Scenarios I, печатная страница 23):** We recommend giving Brandenburg/PrussiaBot 1 extra [Manpower] upon setup, indicated by placing a +1 [Manpower] token in their Manpower Reserve.

### Military Targeting Chart

- START: 1–2 → >Magdeburg; 3 → >Brunswick; 4–6 → Realm in Pomerania.
- >Magdeburg: 1–2 → Realm in Lower Saxony; 3–4 → Realm in Westphalia; 5–6 → >Brunswick.
- >Brunswick: 1–3 → Realm in Westphalia; 4–6 → Realm in Saxony.
- Realm in Pomerania: 1–2 → >Magdeburg; 3–4 → Owner of Silesia; 5–6 → Owner of Danzig.
- Realm in Lower Saxony: 1–2 → Owner of Holstein; 3 → Realm in Netherlands; 4 → Realm in Saxony; 5–6 → Realm in Westphalia.
- Realm in Westphalia: 1–2 → Realm in Netherlands; 3–4 → Realm in Rhineland; 5–6 → Realm in Saxony.
- Realm in Saxony: 1–3 → Realm in Rhineland; 4–6 → Realm in Bohemia.
- Owner of Silesia: 1–3 → Realm in Bohemia; 4–6 → Realm in Prussia.
- Owner of Danzig → Realm in Prussia.
- Owner of Holstein → Realm in Jutland.
- Realm in Netherlands: 1–2 → Realm in Jutland; 3–4 → >Denmark; 5–6 → Realm in Flanders & Wall.
- Realm in Rhineland: 1–3 → Realm in Bavaria & Swabia; 4–6 → Realm in Switzerland.
- Realm in Bohemia → Realm in Wielkopolska.
- Realm in Prussia: 1–3 → Realm in Wielkopolska; 4 → Owner of Vilnius*; 5–6 → Owner of Warszawa*.
- Realm in Jutland: 1–3 → >Sweden; 4–6 → >Denmark.
- >Denmark → >Sweden.
- Realm in Flanders & Wall. → >France.
- Realm in Bavaria & Swabia: 1–3 → >Austria; 4–6 → Realm in Switzerland.
- Realm in Switzerland → >Austria.
- Realm in Wielkopolska: 1–3 → Realm in Royal Hungary; 4–6 → Owner of Warszawa*.
- Owner of Warszawa*: 1–3 → Owner of Vilnius*; 4–6 → Realm in Estonia & Livonia*.
- Owner of Vilnius* → Realm in Estonia & Livonia*.

### Diplomatic Targeting Chart

- START: 1–2 → Owner of Kleve; 3 → Realm in Pomerania; 4–6 → Realm in Prussia.
- Owner of Kleve: 1–3 → Realm in Westphalia; 4–6 → >Magdeburg.
- Realm in Pomerania: 1–3 → >Magdeburg; 4–6 → Realm in Saxony.
- Realm in Prussia: 1–3 → Realm in Pomerania; 4–5 → Realm in Jutland; 6 → Realm in Wielkopolska.
- Realm in Westphalia: 1–2 → Realm in Netherlands; 3–4 → Realm in Flanders & Wall.; 5–6 → Realm in Rhineland.
- >Magdeburg → Realm in Lower Saxony → Realm in Westphalia.
- Realm in Saxony: 1–2 → Realm in Lower Saxony; 3–4 → Realm in Bavaria & Swabia; 5–6 → >Bohemia.
- Realm in Jutland: 1–2 → Realm in Lower Saxony; 3–4 → Realm in Østlandet; 5–6 → Realm in Estonia & Livonia*.
- Realm in Wielkopolska: 1–3 → >Bohemia; 4–6 → Realm in Estonia & Livonia*.
- Realm in Netherlands: 1–3 → Realm in Scotland; 4–6 → Realm in Burgundy.
- Realm in Rhineland: 1–2 → Realm in Flanders & Wall.; 3–4 → Realm in Switzerland; 5–6 → Realm in Bavaria & Swabia.
- Realm in Flanders & Wall. → Realm in Burgundy.
- Realm in Burgundy → Realm in Lombardy.
- Realm in Bavaria & Swabia: 1–3 → Realm in Switzerland; 4–6 → Realm in Royal Hungary.
- Realm in Switzerland → Realm in Lombardy → Realm in Venetia.
- >Bohemia → Realm in Royal Hungary → Realm in Venetia.
- Realm in Østlandet → >Sweden.
- Realm in Estonia & Livonia*: 1–3 → >Sweden; 4–6 → Realm in Lithuania*.
- >Sweden → Realm in Karelia*.
- Realm in Lithuania* → Realm in Karelia* → Realm in Novgorod*.

**Remove the following cards from their Bot Deck:** Age I: 4/7/11/12; Age II: 5/11/12/14; Age III: 11/12/14/15; Age IV*: 11/12/14/15.

We recommend giving Brandenburg/PrussiaBot 1 extra [Manpower] upon setup, indicated by placing a +1 [Manpower] token in their Manpower Reserve.

Общее пояснение звёздочек напечатано на листе AustriaBot: “Targets on the Eastern Europe map and Bot Decks for Age IV have been marked with a * in the following charts, to indicate that these are only in use with the Deluxe Edition or Fate of Empires Expansion.”
