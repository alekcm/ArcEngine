# Bot Targeting Charts — Denmark, Sweden, Kalmar

**Источники:** `EU4/Фракции/Denmark/A583F5DF63F5F12BB84C3FF424E5C4DC9D23240A_Targeting_Denmark.jpg`, `EU4/Фракции/Sweden/51958D83C38BA9A8F61A0BFD2567F83E9B61F8FF_Targeting_Sweden.jpg`, `EU4/Фракции/Kalmar/4955E7B55ADB3A1218CD92CDAD62FF5BF372AE4E_Targeting_Kalmar.jpg`.

**Чтение:** `START` — исходный бросок. Каждая последующая строка — исходящие из цели стрелки; числа — напечатанные на стрелках результаты кубика, стрелка без числа — единственная неподписанная стрелка. Одинаковое название цели в рамках схемы обозначает один узел с несколькими входящими стрелками. Отсутствие строки означает отсутствие исходящих стрелок. Правила допустимости, замены и выбора потомков — `rules/solo-bot-04-06-limitations-warfare-targeting.md`, Targeting Charts. Сохранены различия `>Realm`, `Realm in Area` и `Owner of Province` и звёздочки источника.

**Перепечатки:** книга I, `EU4/842524C2E21DB21334A78A329DA90A4E6EA6047F_Europa_Universalis-Scenarios_I-2.0-spreads.pdf` — DenmarkBot: PDF 13, без печатного номера. Книга II, `EU4/B1A521405560618B94AE75EB02EB4729E42D8488_Europa_Universalis-Scenarios_II-2.0-spreads.pdf` — SwedenBot: PDF 11, печатная 20; KalmarBot: PDF 10, печатная 19.

## DenmarkBot

**Setup Cards:** 008-1, 008-2 (with Deluxe Ed. or *Fate of Empires* Exp.).

### Military Targeting Chart

- START: 1 → Owner of Akershus; 2–4 → >Sweden; 5–6 → Realm in Pomerania.
- Owner of Akershus: 1–4 → >Bremen; 5–6 → >Hamburg.
- >Sweden: 1 → >Hamburg; 2–4 → Realm in Jutland; 5–6 → Realm in Pomerania.
- Realm in Pomerania: 1–3 → Realm in Jutland; 4–6 → Owner of Danzig.
- Realm in Jutland → >Hamburg.
- >Hamburg: 1–2 → >Bremen; 4–5 → Realm in Lower Saxony; 5–6 → >Brandenburg/Prussia.
- >Bremen: 1–4 → Realm in Netherlands; 5–6 → Realm in Lower Saxony.
- Owner of Danzig: 1–3 → >Brandenburg/Prussia; 4–6 → >Poland/Commonwealth.
- Realm in Netherlands: 1–2 → >Scotland; 3–4 → Owner of New England; 5–6 → Realm in Lower Saxony.
- >Scotland: 1–4 → >England; 5–6 → Owner of New England.
- Owner of New England: 1–3 → >England; 4–6 → Owner of Gold Coast.
- Owner of Gold Coast → Owner of Coromandel.
- Realm in Lower Saxony: 1–2 → Realm in Westphalia; 3–4 → >Saxony; 5–6 → >Brandenburg/Prussia.
- >Brandenburg/Prussia: 1–3 → >Saxony; 4–5 → >Bohemia; 6 → >Austria.
- >Poland/Commonwealth: 1–3 → >Bohemia; 4–6 → >Austria.
- >Saxony: 1–3 → Realm in Westphalia; 4–5 → Realm in Rhineland; 6 → Realm in Bavaria & Swabia.
- >Bohemia → Realm in Bavaria & Swabia.
- >Austria → Realm in Bavaria & Swabia → Realm in Rhineland → >France.
- Realm in Westphalia → >France.

**Замечание к источнику:** у >Hamburg ветви к Lower Saxony и Brandenburg/Prussia напечатаны соответственно `4-5` и `5-6`; результат 5 встречается дважды, 3 отсутствует. Запись не исправлена предположением.

### Diplomatic Targeting Chart

- START: 1–3 → Owner of Akershus; 4 → Realm in Jutland; 5 → >Sweden; 6 → Realm in Prussia.
- Owner of Akershus: 1 → >Scotland; 2 → Realm in Netherlands; 3 → Realm in Lower Saxony; 4–6 → Realm in Jutland.
- Realm in Jutland: 1 → Realm in Lower Saxony; 2–3 → Realm in Pomerania; 4–6 → >Sweden.
- >Sweden: 1–2 → Realm in Pomerania; 3–4 → >Brandenburg/Prussia; 5–6 → Realm in Prussia.
- Realm in Prussia: 1–3 → Realm in Pomerania; 4–6 → >Brandenburg/Prussia.
- >Scotland → Realm in Ireland → Owner of Virginia.
- Realm in Netherlands: 1 → >Scotland; 2–3 → Realm in Flanders & Wall.; 4–6 → Realm in Westphalia.
- Realm in Lower Saxony: 1–2 → Realm in Netherlands; 3–4 → Realm in Westphalia; 5–6 → >Saxony.
- Realm in Pomerania: 1–2 → Realm in Lower Saxony; 3–4 → >Saxony; 5–6 → Realm in Wielkopolska.
- >Brandenburg/Prussia: 1–3 → >Saxony; 4–6 → Realm in Wielkopolska.
- Realm in Westphalia: 1–2 → Realm in Flanders & Wall.; 3–4 → Realm in Rhineland; 5–6 → >Saxony.
- >Saxony: 1–2 → Realm in Rhineland; 3–4 → >Bavaria; 5–6 → >Bohemia.
- Realm in Wielkopolska: 1–3 → >Bohemia; 4–6 → Realm in Royal Hungary.
- Realm in Flanders & Wall. → Realm in Seine.
- Realm in Rhineland: 1–3 → Realm in Seine; 4–6 → Realm in Burgundy.

**Remove the following cards from their Bot Deck:** Age I: 3/11/12/15; Age II: 3/11/12/14; Age III: 3/8/14/23; Age IV*: 3/4/8/14.

**Setup note:** If playing with the Standard Ed., set up DenmarkBot as follows: Place a Merchant in Lübeck [Trade Node], 2 Units in the Army, and Ships in the North Sea, Skagerrak, and Baltic Sea. Place 4 [Influence], using the Diplomatic chart above. (If playing with the Deluxe Ed. or *Fate of Empires* Expansion, using the Eastern Europe map board, use KalmarBot targeting charts instead.)

## SwedenBot

**Setup Cards:** 009-1, 009-2.

### Military Targeting Chart

- START: 1–2 → Owner of Trondheim; 3–5 → Realm in Götaland & Skåne; 6 → Owner of Reval.
- Owner of Trondheim: 1–3 → Owner of Akershus; 4–6 → >Denmark.
- Realm in Götaland & Skåne: 1 → Owner of Trondheim; 2 → >Denmark; 3–4 → Realm in Estonia & Livonia; 5–6 → Owner of Reval.
- Owner of Reval: 1–3 → Realm in Estonia & Livonia; 4–6 → Owner of Neva.
- Owner of Akershus: 1–2 → >Bremen; 3–4 → >Hamburg; 5–6 → >Denmark.
- >Denmark: 1–2 → >Hamburg; 3–6 → Realm in Pomerania.
- Realm in Estonia & Livonia: 1–2 → Realm in Pomerania; 3–4 → Realm in Prussia; 5–6 → Owner of Žemaitija.
- Owner of Neva: 1–2 → Realm in Estonia & Livonia; 3–4 → Owner of Žemaitija; 5–6 → Realm in Novgorod.
- >Bremen: 1–2 → Realm in Netherlands; 3–6 → Realm in Lower Saxony.
- >Hamburg → Realm in Lower Saxony.
- Realm in Pomerania: 1–3 → Realm in Lower Saxony; 4–6 → >Brandenburg/Prussia.
- Realm in Prussia: 1–4 → >Brandenburg/Prussia; 5–6 → Owner of Žemaitija.
- Realm in Novgorod → >Muscovy/Russia.
- Realm in Netherlands: 1–2 → >Scotland; 3 → Realm in Flanders & Wallonia; 4–6 → Realm in Westphalia.
- Realm in Lower Saxony: 1–3 → Realm in Westphalia; 4–6 → >Saxony.
- >Brandenburg/Prussia: 1–2 → >Saxony; 3–4 → >Bohemia; 5–6 → >Poland/>P-L Commonwealth.
- Owner of Žemaitija: 1–3 → >Poland/>P-L Commonwealth; 4–6 → Owner of Vilnius.
- >Muscovy/Russia: 1–3 → Owner of Vilnius; 4–6 → Realm in Saratov.
- Owner of Vilnius → >Poland/>P-L Commonwealth.
- >Scotland → >England → >France.
- Realm in Westphalia: 1–3 → Realm in Flanders & Wallonia; 4–6 → Realm in Rhineland.
- Realm in Flanders & Wallonia → >France.
- >Saxony: 1–3 → Realm in Rhineland; 4–6 → >Bohemia.
- Realm in Rhineland → Realm in Bavaria & Swabia.
- >Bohemia: 1–2 → Realm in Bavaria & Swabia; 3–4 → >Austria; 5–6 → Owner of Pest.
- Realm in Bavaria & Swabia → >Austria.
- >Poland/>P-L Commonwealth: 1–3 → >Bohemia; 4–5 → Owner of Pest; 6 → Realm in Saratov.

### Diplomatic Targeting Chart

- START: 1–3 → Owner of Akershus; 4 → >Denmark; 5–6 → Realm in Estonia & Livonia.
- Owner of Akershus: 1 → >Scotland; 2–3 → Realm in Lower Saxony; 4–6 → Realm in Pomerania.
- >Denmark: 1–2 → Owner of Akershus; 3–4 → Realm in Pomerania; 5–6 → Realm in Prussia.
- Realm in Estonia & Livonia: 1–2 → Realm in Pomerania; 3–4 → Realm in Prussia; 5–6 → Realm in Novgorod.
- >Scotland: 1–2 → Realm in Ireland; 3–6 → Realm in Netherlands.
- Realm in Lower Saxony: 1–2 → Realm in Netherlands; 3–4 → Realm in Westphalia; 5–6 → Realm in Saxony.
- Realm in Pomerania: 1–2 → Realm in Lower Saxony; 3–4 → >Brandenburg/Prussia; 5–6 → Realm in Prussia.
- Realm in Prussia: 1–3 → >Brandenburg/Prussia; 4–6 → Realm in Lithuania.
- Realm in Novgorod: 1–3 → Realm in Lithuania; 4–6 → Realm in Moscow & Ryazan.
- Realm in Ireland → Realm in Flanders & Wallonia.
- Realm in Netherlands: 1–4 → Realm in Flanders & Wallonia; 5–6 → Realm in Westphalia.
- >Brandenburg/Prussia: 1–3 → Realm in Saxony; 4–6 → Realm in Wielkopolska.
- Realm in Lithuania: 1–3 → Realm in Wielkopolska; 4–6 → Realm in Crimea.
- Realm in Moscow & Ryazan → Realm in Crimea.
- Realm in Flanders & Wallonia → Realm in Burgundy.
- Realm in Westphalia → Realm in Rhineland.
- Realm in Saxony → Realm in Bavaria & Swabia.
- Realm in Wielkopolska → Realm in Transylvania.

**Remove the following cards from their Bot deck:** Age I: 2/9/11/12; Age II: 11/12/14/15; Age III: 7/8/14/16; Age IV: 2/8/12/23.

**Setup note:** Use SwedenBot if setting up >Sweden as a Bot alongside PR >Denmark or in a scenario focusing on Eastern Europe (otherwise use KalmarBot).

## KalmarBot

**Setup Cards:** 008-1/009-1, 008-2/009-2.

**Setup note:** KalmarBot is set up as >Denmark or >Sweden, depending on the scenario instructions.

### Military Targeting Chart

- START: 1 → Owner of Akershus; 2–3 → Realm in Götaland & Skåne; 4–5 → Realm in Pomerania; 6 → Realm in Estonia & Livonia.
- Owner of Akershus: 1–3 → >Bremen; 4 → >Hamburg; 5–6 → Realm in Götaland & Skåne.
- Realm in Götaland & Skåne: 1–2 → >Hamburg; 3–4 → Realm in Prussia; 5–6 → Realm in Pomerania.
- Realm in Pomerania: 1 → >Hamburg; 2 → Realm in Prussia; 3–4 → Realm in Jutland; 5–6 → Realm in Estonia & Livonia.
- Realm in Estonia & Livonia: 1 → Owner of Vilnius; 2–4 → Realm in Finland; 5–6 → Owner of Neva.
- >Bremen: 1–4 → Realm in Netherlands; 5–6 → Realm in Lower Saxony.
- >Hamburg: 1–2 → >Bremen; 3–4 → Realm in Lower Saxony; 5–6 → >Brandenburg/Prussia.
- Realm in Prussia: 1–2 → >Brandenburg/Prussia; 3–4 → >Poland/>Polish-Lith. Commonwealth; 5–6 → Realm in Jutland.
- Realm in Jutland → >Hamburg.
- Realm in Finland: 1–2 → Realm in Jutland; 3–4 → Owner of Vilnius; 5–6 → Realm in Novgorod.
- Owner of Neva: 1–3 → Realm in Novgorod; 4–6 → Realm in Karelia.
- Realm in Netherlands: 1–2 → >Scotland; 3–4 → Owner of New England; 5–6 → Realm in Westphalia.
- Realm in Lower Saxony: 1 → Realm in Netherlands; 2 → Realm in Westphalia; 3–4 → >Saxony; 5–6 → >Brandenburg/Prussia.
- >Brandenburg/Prussia: 1–3 → >Saxony; 4–5 → >Bohemia; 6 → >Austria.
- >Poland/>Polish-Lith. Commonwealth: 1–3 → >Bohemia; 4–6 → >Austria.
- Owner of Vilnius: 1–2 → >Poland/>Polish-Lith. Commonwealth; 3–4 → Realm in Red Ruthenia; 5–6 → >Muscovy/>Russia.
- Realm in Novgorod → >Muscovy/>Russia.
- Realm in Karelia → >Muscovy/>Russia.
- >Scotland: 1–4 → >England; 5–6 → Owner of New England.
- Owner of New England: 1–3 → >England; 4–6 → Owner of Gold Coast.
- Owner of Gold Coast → Owner of Coromandel.
- >Saxony: 1–3 → Realm in Westphalia; 4–5 → Realm in Rhineland; 6 → Realm in Bavaria & Swabia.
- >Bohemia: 1–3 → Realm in Bavaria & Swabia; 4–6 → >Austria.
- >Austria: 1–3 → Realm in Bavaria & Swabia; 4–6 → >France.
- Realm in Westphalia → Realm in Rhineland → >France.
- Realm in Bavaria & Swabia → Realm in Rhineland.
- Realm in Red Ruthenia → Realm in Royal Hungary.
- >Muscovy/>Russia → Realm in Moscow & Ryazan.

### Diplomatic Targeting Chart

- START: 1–3 → Owner of Akershus; 4 → Realm in Götaland & Skåne; 5 → Realm in Prussia; 6 → Realm in Estonia & Livonia.
- Owner of Akershus: 1 → >Scotland; 2 → Realm in Netherlands; 3 → Realm in Lower Saxony; 4–6 → Realm in Götaland & Skåne.
- Realm in Götaland & Skåne: 1–2 → Realm in Lower Saxony; 3–4 → Realm in Jutland; 5 → Realm in Pomerania; 6 → Realm in Prussia.
- Realm in Prussia: 1–2 → Realm in Jutland; 3 → Realm in Pomerania; 4 → Owner of Vilnius; 5–6 → Realm in Estonia & Livonia.
- Realm in Estonia & Livonia: 1–2 → Owner of Vilnius; 3–4 → Realm in Novgorod; 5–6 → Owner of Neva.
- >Scotland → Realm in Ireland → Owner of Virginia.
- Realm in Netherlands: 1–2 → >Scotland; 3–4 → Realm in Flanders & Wallonia; 5–6 → Realm in Westphalia.
- Realm in Lower Saxony: 1–2 → Realm in Netherlands; 3 → Realm in Westphalia; 4 → >Saxony; 5–6 → Realm in Jutland.
- Realm in Jutland: 1–4 → >Brandenburg/Prussia; 5–6 → Realm in Pomerania.
- Realm in Pomerania: 1–3 → >Brandenburg/Prussia; 4–6 → Realm in Wielkopolska.
- Owner of Vilnius: 1–3 → Realm in Wielkopolska; 4–6 → Realm in Moscow & Ryazan.
- Realm in Novgorod: 1–3 → Realm in Moscow & Ryazan; 4–6 → Realm in Karelia.
- Owner of Neva → Realm in Karelia → Realm in Moscow & Ryazan.
- Realm in Flanders & Wallonia → Owner of Virginia.
- Realm in Westphalia: 1–3 → Realm in Rhineland; 4–6 → >Saxony.
- >Saxony: 1–2 → Realm in Rhineland; 3–4 → >Bavaria; 5–6 → >Bohemia.
- >Brandenburg/Prussia: 1–2 → >Saxony; 3–4 → >Bohemia; 5–6 → Realm in Wielkopolska.
- >Bohemia → Realm in Royal Hungary.
- Realm in Wielkopolska: 1–3 → Realm in Royal Hungary; 4–6 → Realm in Moldavia.
- Realm in Moldavia: 1–3 → Realm in Royal Hungary; 4–6 → Realm in Crimea.
- Realm in Moscow & Ryazan → Realm in Crimea.

**Remove the following cards from their Bot deck:** Age I: 2/11/12/14; Age II: 4/11/12/14; Age III: 6/12/14/21; Age IV: 2/12/14/23.

**Пояснение звёздочки** на листе AustriaBot: “Targets on the Eastern Europe map and Bot Decks for Age IV have been marked with a * in the following charts, to indicate that these are only in use with the Deluxe Edition or Fate of Empires Expansion.”
