# Bot Targeting Charts — Austria, England, France

**Источники:** `EU4/Фракции/Austrian/1F0D7BF06D1AEC648FB371748CDD10DB307B618A_Targeting_Austria.jpg`, `EU4/Фракции/England/15D4941C6A23DAC5BCF05690478D325F4CBCA067_Targeting_England.jpg`, `EU4/Фракции/France/FC22A5A9051D25D8F8C95F4C2A27A5D4E48CA1DD_Targeting_France.jpg`.

**Чтение:** `START` — исходный бросок. Строка цели перечисляет исходящие стрелки и результаты, подписанные на них; стрелка без числа — единственная неподписанная стрелка. Совпадающие названия в одной схеме обозначают один узел; отсутствие строки означает отсутствие исходящих стрелок. Правила выбора целей и их замены — `rules/solo-bot-04-06-limitations-warfare-targeting.md`. Сохранены типы `>Realm`, `Realm in Area`, `Owner of Province`, условия и звёздочки.

## FranceBot

**Setup Cards:** 004-1, 004-2.

### Military Targeting Chart

- START: 1–2–3 → Realm in Aquitaine; 4–5 → Realm in Brittany & Normandy; 6 → Owner of Bourgogne. *(Поправка 2026-12-02, партия 9.151: в прежней записи ветвь 1 было записано как «1–3»; сверка с книжной страницей 21 (Scenarios I, физ. 11, рендер 300 DPI) подтвердила метку «1-2-3»; Curved-рёбра Aquitaine→Brittany & Normandy (4-5-6) и Brittany→Owner of Bourgogne (5-6) также видны на странице.)*
- Realm in Aquitaine: 1–2 → >England; 3 → Owner of Barcelona; 4–6 → Realm in Brittany & Normandy.
- Realm in Brittany & Normandy: 1 → Owner of Canada; 2 → Realm in Languedoc; 3 → >Savoy; 4 → >Lorraine; 5–6 → Owner of Bourgogne.
- Owner of Bourgogne: 1–2 → >Savoy; 3 → Realm in Lombardy; 4 → >Lorraine; 5–6 → Realm in Seine.
- >England: 1–2 → Owner of Canada; 3–4 → Owner of Navarra; 5–6 → Realm in Languedoc.
- Realm in Languedoc: 1 → Owner of Guyana; 2 → Owner of Barcelona; 3–4 → >Genoa; 5 → Owner of Napoli; 6 → >Savoy.
- >Savoy: 1–2 → >Genoa; 3 → Owner of Napoli; 4–6 → Realm in Lombardy.
- Realm in Lombardy: 1–2 → Owner of Firenze; 3 → Owner of Napoli; 4 → >Venice; 5–6 → >Austria.
- >Lorraine: 1–2 → >Austria; 3–4 → >Switzerland; 5–6 → Owner of Brugge.
- Realm in Seine: 1–3 → Owner of Brugge; 4–6 → Owner of Antwerpen.
- Owner of Canada: 1–2 → Owner of Coromandel; 3–4 → Owner of Great Lakes; 5–6 → Owner of Guyana.
- Owner of Navarra: 1–3 → Owner of Guyana; 4–6 → >Castile/Spain.
- Owner of Barcelona: 1–2 → >Castile/Spain; 3 → >Tunis; 4 → Owner of Corsica; 5 → Owner of Firenze; 6 → Owner of Napoli.
- >Genoa: 1–3 → Owner of Corsica; 4–5 → Owner of Firenze; 6 → >Papal States.
- Owner of Napoli: 1–3 → >Papal States; 4–5 → Realm in Sicily; 6 → >Venice.
- >Austria: 1–3 → >Venice; 4–6 → Realm in Bavaria.
- >Switzerland: 1–3 → >Austria; 4–6 → Realm in Bavaria.
- Owner of Brugge → Realm in Netherlands.
- Owner of Antwerpen → Realm in Netherlands.
- Owner of Coromandel → Owner of Deccan.
- Owner of Great Lakes → Owner of Mississippi → Owner of Deccan.
- Owner of Guyana → Owner of Antilles → Owner of Mississippi.
- >Castile/Spain: 1–2 → Owner of Antilles; 3–4 → Realm in Algiers; 5–6 → >Tunis.
- Owner of Corsica: 1 → >Tunis; 2–4 → Owner of Sardegna; 5–6 → Owner of Firenze.
- Owner of Firenze: 1–2 → Owner of Siena; 3–4 → Owner of Sardegna; 5–6 → >Papal States.
- >Papal States: 1–3 → Owner of Sardegna; 4–6 → Realm in Sicily.
- >Venice: 1–2 → >Papal States; 3–6 → Realm in Sicily.
- Realm in Bavaria: 1–4 → >Saxony; 5–6 → >Brandenburg/Prussia.
- Realm in Netherlands: 1–3 → >Brandenburg/Prussia; 4–6 → >Denmark.
- >Saxony → >Brandenburg/Prussia.
- >Denmark → >Brandenburg/Prussia.
- Realm in Algiers → >Tunis → Owner of Alexandria.
- Owner of Siena → Owner of Sardegna → Realm in Sicily → Realm in Algiers.

### Diplomatic Targeting Chart

- START: 1 → >Scotland; 2–4 → Realm in Languedoc; 5 → Realm in Brittany & Normandy; 6 → Realm in Burgundy.
- >Scotland: 1 → Realm in Ireland; 2 → Realm in Aragon; 3–4 → Realm in Netherlands; 5–6 → Realm in Languedoc.
- Realm in Languedoc: 1 → Realm in Aragon; 2–3 → Owner of Milano; 4 → >Savoy; 5–6 → Realm in Brittany & Normandy.
- Realm in Brittany & Normandy: 1–2 → >Savoy; 3–4 → >Lorraine; 5–6 → Realm in Burgundy.
- Realm in Burgundy: 1–3 → >Lorraine; 4–5 → Realm in Flanders & Wallonia; 6 → Realm in Netherlands.
- Realm in Ireland → >Portugal.
- Realm in Aragon: 1–2 → >Portugal; 3–4 → Owner of Napoli; 5–6 → Realm in Lombardy.
- Owner of Milano: 1 → Owner of Napoli; 2–3 → Owner of Firenze; 4–5 → >Genoa; 6 → >Switzerland.
- >Savoy: 1–2 → Owner of Milano; 3–4 → >Genoa; 5 → >Switzerland; 6 → >Bavaria.
- >Lorraine: 1–2 → >Switzerland; 3–5 → >Bavaria; 6 → Realm in Rhineland.
- Realm in Flanders & Wallonia: 1–4 → Realm in Rhineland; 5–6 → Realm in Westphalia.
- Realm in Netherlands: 1–3 → Realm in Westphalia; 4 → Realm in Lower Saxony; 5–6 → >Denmark.
- Owner of Napoli: 1 → >Portugal; 2–3 → Owner of Firenze; 4–6 → Realm in Lombardy.
- >Genoa: 1–3 → Owner of Firenze; 4–5 → Realm in Lombardy; 6 → >Switzerland.
- >Switzerland: 1–2 → Realm in Lombardy; 3–4 → >Venice; 5–6 → >Bavaria.
- >Bavaria: 1–3 → >Bohemia; 4–5 → >Saxony; 6 → Realm in Bavaria.
- Realm in Rhineland → Realm in Bavaria.
- Realm in Westphalia: 1–3 → >Saxony; 4–6 → Realm in Lower Saxony.
- >Denmark: 1–3 → Realm in Lower Saxony; 4–6 → >Sweden.
- >Portugal: 1–3 → Realm in Algiers; 4–6 → Realm in Sicily.
- Owner of Firenze → >Papal States → Realm in Sicily → Realm in Algiers.
- Realm in Lombardy → >Venice.
- >Venice: 1–3 → Realm in Dalmatia; 4–6 → Realm in Hungarian Plain.
- >Bohemia: 1–3 → Realm in Hungarian Plain; 4–6 → >Brandenburg/Prussia.
- >Saxony: 1–2 → >Brandenburg/Prussia; 3–6 → Realm in Wielkopolska.
- Realm in Bavaria → >Bohemia.
- Realm in Lower Saxony → >Sweden.
- >Sweden: 1–3 → Realm in Wielkopolska; 4–6 → Realm in Prussia.
- Realm in Dalmatia → Realm in Hungarian Plain.
- >Brandenburg/Prussia → Realm in Wielkopolska.

**Remove the following cards from their Bot Deck:** Age I: 8/11/12/18; Age II: 8/10/12/16; Age III: 8/14/18/22; Age IV*: 8/11/14/16.

## EnglandBot

**Setup Cards:** 003-1, 003-2.

### Military Targeting Chart

- START: 1–2 → All NPRs in Ireland; 3–4 → Realm in Ireland; 5 → >Scotland; 6 → >France, if adjacent by land.
- All NPRs in Ireland: 1–2 → Owner of Virginia; 3 → Owner of New England; 4 → Realm in Netherlands; 5–6 → Realm in Ireland.
- Realm in Ireland: 1–2 → Realm in Netherlands; 3–4 → Realm in Flanders & Wall.; 5–6 → >Scotland.
- >Scotland: 1 → Realm in Netherlands; 2 → Realm in Flanders & Wall.; 3 → Realm in Lower Saxony; 4 → Owner of Picardie, if adjacent by land; 5 → Realm in Brittany & Normandy; 6 → >France, if adjacent by land.
- >France, if adjacent by land: 1–3 → Owner of Picardie, if adjacent by land; 4–6 → Realm in Brittany & Normandy.
- Owner of Virginia: 1–3 → Owner of New England; 4–6 → Owner of Florida.
- Realm in Netherlands: 1–2 → Owner of Virginia; 3 → Owner of Gold Coast; 4 → Owner of Bergen; 5 → >Denmark; 6 → Realm in Lower Saxony.
- Realm in Flanders & Wall.: 1–2 → Realm in Netherlands; 3–4 → Owner of Gold Coast; 5–6 → Realm in Lower Saxony.
- Owner of Picardie, if adjacent by land: 1–2 → Realm in Flanders & Wall.; 3–4 → >Portugal; 5–6 → >Castile/Spain.
- Realm in Brittany & Normandy: 1 → Owner of Picardie, if adjacent by land; 2–3 → >Portugal; 4–5 → >Castile/Spain; 6 → Realm in Languedoc, if adjacent by land.
- Owner of New England: 1–3 → Owner of Hudson Bay; 4–6 → Owner of Canada.
- Owner of Hudson Bay → Owner of Canada → Owner of Antilles.
- Owner of Florida → Owner of Antilles.
- Owner of Gold Coast: 1–2 → Owner of New England; 3–4 → Owner of Florida; 5–6 → Owner of Cape of Good Hope.
- >Denmark: 1 → Owner of Gold Coast; 2 → Owner of Antilles; 3–4 → Owner of Bergen; 5 → Owner of Coromandel; 6 → >Sweden.
- Realm in Lower Saxony: 1–3 → >Denmark; 4–6 → Realm in Pomerania.
- Owner of Bergen → >Sweden.
- Realm in Pomerania → >Sweden.
- >Portugal: 1–2 → Owner of Goa; 3 → Owner of Coromandel; 4–5 → Owner of Gibraltar; 6 → >Castile/Spain.
- >Castile/Spain: 1–2 → Owner of Gibraltar; 3–4 → Owner of Tangiers; 5–6 → Owner of Baleares.
- Realm in Languedoc, if adjacent by land: 1–3 → Realm in Aragon, if adjacent by land; 4–6 → Realm in Corsica & Sard.
- Realm in Aragon, if adjacent by land → Owner of Malta.
- Realm in Corsica & Sard. → Owner of Malta.
- Owner of Gibraltar: 1 → Owner of Coromandel; 2–3 → Owner of Tangiers; 4 → Owner of Baleares; 5 → Owner of Malta; 6 → Owner of Crete*.
- Owner of Cape of Good Hope → Owner of Goa → Owner of Coromandel → Owner of Bengal.
- Owner of Tangiers → Owner of Baleares → Owner of Malta.
- Owner of Malta: 1–3 → Owner of Crete*; 4–6 → Owner of Alexandria*.
- Owner of Crete* → Owner of Alexandria*.

### Diplomatic Targeting Chart

- START: 1–2 → >Portugal; 3 → Realm in Seine; 4 → Realm in Brittany & Normandy; 5–6 → >Scotland.
- >Portugal: 1–2 → Realm in Aragon; 3–4 → Owner of Antwerpen; 5–6 → Realm in Seine.
- Realm in Seine: 1–2 → Owner of Antwerpen; 3–5 → Owner of Brugge; 6 → Realm in Brittany & Normandy.
- Realm in Brittany & Normandy: 1–2 → Owner of Brugge; 3–4 → Owner of Amsterdam; 5–6 → >Scotland.
- >Scotland: 1–3 → Owner of Amsterdam; 4 → >Denmark; 5–6 → Realm in Ireland.
- Realm in Aragon: 1 → >Morocco; 2–3 → >Papal States; 4–6 → >Venice.
- Owner of Antwerpen: 1–2 → >Palatinate; 3–4 → >Lorraine; 5–6 → Owner of Brugge.
- Owner of Brugge: 1 → >Lorraine; 2–3 → Realm in Netherlands; 4 → Realm in Lower Saxony; 5–6 → Owner of Amsterdam.
- Owner of Amsterdam: 1–2 → Realm in Netherlands; 3–4 → Realm in Lower Saxony; 5–6 → >Denmark.
- Realm in Ireland: 1–2 → >Denmark; 3–4 → Realm in Pomerania; 5–6 → Owner of Akershus.
- >Denmark: 1–2 → Realm in Lower Saxony; 3–4 → Realm in Pomerania; 5–6 → Owner of Akershus.
- >Morocco → Realm in Algiers → Realm in Egypt*.
- >Papal States: 1–3 → Realm in Naples; 4–6 → >Venice.
- Realm in Naples → Realm in Aegean Archipelago* → Realm in Egypt*.
- >Venice → Realm in Lombardy → Realm in Aegean Archipelago*.
- >Palatinate: 1–3 → Realm in Bavaria & Swabia; 4–6 → Realm in Rhineland.
- >Lorraine: 1–3 → Realm in Bavaria & Swabia; 4–6 → Realm in Rhineland.
- Realm in Netherlands: 1–2 → Realm in Rhineland; 3–4 → Realm in Westphalia; 5–6 → Realm in Lower Saxony.
- Realm in Lower Saxony: 1–2 → Realm in Westphalia; 3–4 → >Brandenburg/Prussia; 5–6 → Realm in Pomerania.
- Realm in Pomerania: 1–3 → >Brandenburg/Prussia; 4–6 → >Sweden.
- Owner of Akershus → >Sweden.
- Realm in Bavaria & Swabia: 1–3 → Realm in Lombardy; 4–6 → >Switzerland.
- Realm in Rhineland: 1–2 → Realm in Bavaria & Swabia; 3–4 → >Switzerland; 5–6 → >Saxony.
- Realm in Westphalia: 1–2 → Realm in Rhineland; 3–4 → >Saxony; 5–6 → >Brandenburg/Prussia.
- >Saxony → >Bohemia.
- >Brandenburg/Prussia → >Bohemia → Realm in Wielkopolska.
- >Sweden → Realm in Karelia* → Realm in Wielkopolska.

**Remove the following cards from their Bot Deck:** Age I: 4/8/12/15; Age II: 4/8/12/14; Age III: 4/8/14/19; Age IV*: 2/14/15/17.

## AustriaBot

**Setup Cards:** 001-1, 001-2.

**Общее примечание на листе:** Targets on the Eastern Europe map and Bot Decks for Age IV have been marked with a * in the following charts, to indicate that these are only in use with the Deluxe Edition or *Fate of Empires* Expansion.

### Military Targeting Chart

- START: 1 → Owner of Brescia; 2 → >Bavaria; 3 → >Bohemia; 4 → Owner of Pozsony; 5–6 → Opponent with [Town]/[Vassal] in 2+ original Elector Areas.
- Owner of Brescia: 1–3 → Owner of Franche-Comté; 4 → >Venice; 5–6 → Realm in Lombardy.
- >Bavaria: 1 → Owner of Brescia; 2 → Realm in Lombardy; 3 → Realm in Rhineland; 4 → >Salzburg; 5–6 → >Saxony.
- >Bohemia: 1 → >Bavaria; 2 → >Salzburg; 3 → >Saxony; 4 → Owner of Silesia; 5 → >Poland; 6 → Owner of Pozsony.
- Owner of Pozsony: 1–2 → >Ragusa; 3–4 → >Poland; 5–6 → Owner of Pest.
- Opponent with [Town]/[Vassal] in 2+ original Elector Areas: 1–3 → >Bohemia; 4–6 → Owner of Pozsony.
- Owner of Franche-Comté: 1–4 → Owner of Luxembourg; 5–6 → >Savoy.
- >Venice: 1–3 → >Savoy; 4–6 → Realm in Central Italy.
- Realm in Lombardy: 1–3 → >Venice; 4–6 → Realm in Central Italy.
- >Salzburg: 1–4 → Realm in Rhineland; 5–6 → >Saxony.
- >Saxony: 1–3 → Owner of Holstein; 4–6 → >Brandenburg/Prussia.
- Owner of Silesia: 1–4 → >Brandenburg/Prussia; 5–6 → >Poland.
- >Poland → Owner of Pest.
- Owner of Pest: 1–2 → >Ragusa; 3–4 → Owner of Bosnia; 5–6 → Owner of Beograd*.
- Owner of Luxembourg → Owner of Artois → >France.
- >Savoy: 1–2 → Owner of Luxembourg; 3 → Owner of Artois; 4–6 → Owner of Namur.
- Owner of Namur → Owner of Amsterdam → Realm in Netherlands.
- Realm in Central Italy → Owner of Napoli.
- Realm in Rhineland: 1–2 → Owner of Namur; 3–4 → Owner of Antwerpen; 5 → Owner of Gent; 6 → Owner of Holstein.
- Owner of Antwerpen: 1–3 → Owner of Amsterdam; 4–6 → Owner of Gent.
- Owner of Gent: 1–3 → Owner of Amsterdam; 4–6 → Realm in Netherlands.
- Owner of Holstein: 1–2 → Realm in Netherlands; 3–4 → >Denmark; 5–6 → Owner of Königsberg*.
- >Brandenburg/Prussia: 1–2 → >Denmark; 3–6 → Owner of Königsberg*.
- Owner of Königsberg* → >Poland.
- >Denmark → >Sweden.
- >Ragusa: 1–2 → Owner of Napoli; 3–4 → Owner of Albania*; 5–6 → Owner of Bosnia.
- Owner of Bosnia: 1–2 → Owner of Albania*; 3–4 → Owner of Kosovo; 5–6 → Owner of Beograd*.
- Owner of Beograd*: 1–3 → Owner of Kosovo; 4–6 → >Ottomans*.
- Owner of Albania* → Owner of Napoli → Owner of Mesina → >Castile.
- Owner of Kosovo → >Wallachia* → >Moldavia*.

### Diplomatic Targeting Chart

- START: 1–2 → Realm in Burgundy; 3 → >Bavaria; 4 → >Bohemia; 5–6 → Owner of Pest.
- Realm in Burgundy: 1–3 → Realm in Lombardy; 4–5 → >Savoy; 6 → >Switzerland.
- >Bavaria: 1–2 → Realm in Burgundy; 3 → >Switzerland; 4 → Realm in Rhineland; 5 → >Salzburg; 6 → >Saxony.
- >Bohemia: 1–2 → >Bavaria; 3–4 → >Saxony; 5 → Owner of Firenze; 6 → >Papal States.
- Owner of Pest: 1–2 → >Bohemia; 3 → Owner of Firenze; 4 → >Papal States; 5 → >Ragusa; 6 → Owner of Bosnia.
- Realm in Lombardy: 1–3 → Realm in Corsica & Sardinia; 4–6 → >Papal States.
- >Savoy: 1–3 → Realm in Languedoc; 4–6 → Realm in Rhineland.
- >Switzerland → Realm in Rhineland.
- >Salzburg: 1–3 → Realm in Rhineland; 4–6 → >Saxony.
- >Saxony: 1–2 → Realm in Westphalia; 3–4 → Realm in Lower Saxony; 5–6 → >Brandenburg/Prussia.
- Owner of Firenze: 1–2 → >Savoy; 3–4 → Owner of Siena; 5–6 → Owner of Napoli.
- >Papal States: 1–3 → Owner of Napoli; 4–6 → >Venice.
- >Ragusa: 1–2 → >Papal States; 3–6 → >Venice.
- Owner of Bosnia: 1–3 → Realm in Serbia & Albania*; 4–6 → >Wallachia*.
- Realm in Corsica & Sardinia → Realm in Aragon → >Portugal.
- Realm in Languedoc: 1–3 → Realm in Corsica & Sardinia; 4–6 → Realm in Aragon.
- Realm in Rhineland → Realm in Flanders & Wallonia → Realm in Netherlands → >Denmark.
- Realm in Westphalia: 1–3 → Realm in Flanders & Wallonia; 4–6 → Realm in Lower Saxony.
- >Brandenburg/Prussia: 1–3 → Realm in Prussia; 4–6 → Realm in Wielkopolska.
- Owner of Napoli: 1–3 → Realm in Sicily; 4–6 → >Venice.
- Realm in Serbia & Albania* → Owner of Constantinople*.
- >Wallachia* → Owner of Constantinople*.
- Realm in Lower Saxony: 1–2 → Realm in Netherlands; 3–4 → >Denmark; 5–6 → Realm in Pomerania.
- >Denmark → >Sweden.
- Realm in Prussia → Realm in Pomerania → >Sweden.
- Realm in Wielkopolska → Realm in Estonia & Livonia* → Realm in Pomerania.
- Owner of Siena → Realm in Sicily → >Knights* → Realm in Transcaucasia*.
- >Venice: 1–3 → >Knights*; 4–6 → Owner of Constantinople*.
- Owner of Constantinople* → Realm in Transcaucasia*.

**Remove the following cards from their Bot Deck:** Age I: 3/10/11/12; Age II: 5/10/11/12; Age III: 5/10/11/12; Age IV*: 10/11/12/17.
