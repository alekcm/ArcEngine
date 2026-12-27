# Bot Targeting Charts — Aragon, Portugal, Castile/Spain

**Источники:** `EU4/Фракции/Aragon/E0B9030C3FE488A7717BABDE81EE023A9101FD7E_Targeting_Aragon.jpg`, `EU4/Фракции/Portugal/C1C5C5AB934EFCECA1B5E37C3A2CFDFACD25B562_Targeting_Portugal.jpg`, `EU4/Фракции/Spain/68FEBBE2299A25852734FEB2805929AC98E11849_Targeting_Castile.jpg`.

**Чтение:** `START` — исходный бросок. Строка с названием цели перечисляет исходящие из неё стрелки; число — результат, подписанный на стрелке, стрелка без числа — единственная неподписанная стрелка. Одинаковые названия в пределах схемы относятся к одному узлу. У целей без исходящих стрелок отдельной строки нет. Правила допустимости целей, замены и выбора потомков — `rules/solo-bot-04-06-limitations-warfare-targeting.md`, Targeting Charts. Обозначения `>Realm`, `Realm in Area`, `Owner of Province` и звёздочки сохранены.

**Перепечатки в книге I:** `EU4/842524C2E21DB21334A78A329DA90A4E6EA6047F_Europa_Universalis-Scenarios_I-2.0-spreads.pdf` — CastileBot/SpainBot: PDF 10, печатная 19; PortugalBot и AragonBot: PDF 12, печатная 22.

## AragonBot

### Military Targeting Chart

- START: 1 → Realm in Aragon; 2–3 → Realm in Naples; 4–5 → Realm in Algiers; 6 → >Tunis.
- Realm in Aragon: 1–4 → Realm in Andalucia; 5–6 → Realm in Languedoc.
- Realm in Naples: 1 → Realm in Languedoc; 2–3 → Realm in Central Italy; 4–6 → Realm in Algiers.
- Realm in Algiers: 1–3 → >Morocco; 4–6 → >Tunis.
- >Tunis → Owner of Tripoli.
- Realm in Andalucia → >Portugal → Realm in Aquitaine.
- Realm in Languedoc: 1–2 → >Portugal; 3–4 → Realm in Aquitaine; 5–6 → Realm in Lombardy.
- Realm in Central Italy: 1–2 → Realm in Lombardy; 3–4 → >Venice; 5–6 → Owner of Ragusa.
- >Morocco → Owner of Tripoli.
- Owner of Tripoli: 1–3 → Owner of Ragusa; 4–6 → Owner of Bangazi*.
- Realm in Lombardy → Realm in Burgundy.
- >Venice: 1–3 → Realm in Dalmatia; 4–6 → Owner of Albania*.
- Owner of Ragusa: 1–3 → Realm in Dalmatia; 4–6 → Owner of Albania*.
- Owner of Bangazi*: 1–3 → Realm in Aegean Archip.*; 4–6 → Realm in Egypt*.
- Realm in Aquitaine: 1–3 → >England; 4–6 → >France.
- Realm in Burgundy: 1–2 → >France; 3–4 → Realm in Flanders & Wall.; 5–6 → >Austria.
- Realm in Dalmatia: 1–2 → >Austria; 3–6 → Realm in Greece*.
- Owner of Albania*: 1–3 → Realm in Greece*; 4–6 → Realm in Aegean Archip.*.
- Realm in Egypt*: 1–3 → Owner of Constantinople*; 4–6 → Owner of Cyprus*.
- >England → Realm in Netherlands.
- >France → Realm in Flanders & Wall.
- >Austria → Realm in Flanders & Wall. → Realm in Netherlands.
- Realm in Aegean Archip.* → Owner of Cyprus* → Owner of Al-Quds*.
- Realm in Greece* → Owner of Constantinople*.
- Realm in Netherlands: 1–2 → Owner of Antilles; 3 → Owner of Guyana; 4 → Owner of Pernambuco; 5–6 → Owner of Gold Coast.

### Diplomatic Targeting Chart

- START: 1–2 → Realm in Aragon; 3 → >Genoa; 4–5 → Realm in Naples; 6 → >Papal States.
- Realm in Aragon: 1–2 → >Portugal; 3–4 → Realm in Languedoc; 5–6 → Owner of Milano.
- >Genoa: 1–2 → Realm in Aragon; 3–4 → Owner of Milano; 5 → Realm in Burgundy; 6 → >Savoy.
- Realm in Naples: 1–2 → >Genoa; 3–4 → >Knights*; 5–6 → >Papal States.
- >Papal States: 1–4 → Owner of Firenze; 5–6 → >Knights*.
- >Portugal: 1–3 → Realm in Andalucia; 4–6 → Realm in Aquitaine.
- Owner of Milano: 1–2 → Realm in Languedoc; 3–4 → Realm in Burgundy; 5–6 → >Savoy.
- >Savoy: 1 → Realm in Languedoc; 2–4 → Realm in Burgundy; 5–6 → >Mantua.
- Owner of Firenze: 1–2 → >Savoy; 3 → Realm in Burgundy; 4 → >Mantua; 5–6 → Owner of Siena.
- >Knights* → >Venice.
- Realm in Andalucia → >Morocco → Realm in Tunisia → Realm in Egypt* → Owner of Constantinople*.
- Realm in Languedoc: 1–2 → Realm in Aquitaine; 3–6 → >Switzerland.
- Realm in Burgundy: 1–3 → Realm in Flanders & Wall.; 4–6 → >Switzerland.
- >Mantua: 1–3 → >Switzerland; 4–6 → >Venice.
- Owner of Siena → >Venice.
- Realm in Aquitaine → Realm in Brittany & Norm.
- Realm in Flanders & Wall. → Realm in Netherlands.
- >Switzerland → >Venice.
- >Venice: 1–2 → Realm in Dalmatia; 3–4 → Realm in Aegean Archip.*; 5–6 → Owner of Cyprus*.
- Realm in Dalmatia → Realm in Greece*.
- Realm in Aegean Archip.*: 1–3 → Realm in Greece*; 4–6 → Owner of Constantinople*.
- Realm in Greece* → Owner of Constantinople*.
- Owner of Cyprus* → Owner of Constantinople*.

**Remove the following cards from their Bot Deck:** Age I: 2/11/12/23; Age II: 4/5/11/12; Age III: 4/8/12/21; Age IV*: 5/11/12/14.

**Setup note:** Place a Merchant in Genoa [Trade Node], 2 Units in the Army, and Ships in the Gulf of Lion and Central Mediterranean. Place 4 [Influence], using the Diplomatic chart above.

## PortugalBot

**Setup Cards:** 010-1, 010-2.

### Military Targeting Chart

- START: 1–2 → Realm in Portugal; 3–4 → Owner of Tangiers; 5–6 → Owner of Gold Coast.
- Realm in Portugal: 1 → >Venice; 2 → >Castile/Spain; 3 → Owner of Gibraltar; 4–6 → Owner of Tangiers.
- Owner of Tangiers: 1 → Owner of Gibraltar; 2 → Realm in Algiers; 3 → Owner of Pernambuco; 4 → Owner of Gharb; 5–6 → Owner of Gold Coast.
- Owner of Gold Coast: 1 → Owner of Pernambuco; 2 → Owner of Mali; 3–4 → Owner of Cape of Good Hope; 5–6 → >Benin.
- >Venice → >Genoa → Realm in Egypt.
- >Castile/Spain → Realm in Aragon → Realm in Egypt.
- Owner of Gibraltar → Realm in Algiers.
- Owner of Gharb: 1–2 → Owner of Pernambuco; 3–4 → Owner of Angola; 5–6 → Owner of Mali.
- Owner of Mali → Owner of Angola.
- >Benin → Owner of Cape of Good Hope.
- Realm in Algiers: 1–3 → Realm in Egypt; 4–6 → >Tunis.
- Realm in Egypt → >Ottomans.
- >Tunis → >Ottomans.
- Owner of Pernambuco → Owner of Bahia → Owner of Rio de Janeiro.
- Owner of Angola: 1–2 → >Kongo; 3–4 → >Kilwa; 5–6 → Owner of Cape of Good Hope.
- >Kongo → Owner of Bahia.
- Owner of Cape of Good Hope: 1–2 → >Kilwa; 3–4 → >Madagascar; 5–6 → Owner of Goa.
- >Kilwa: 1 → >Ajuuraan; 2–3 → >Hormuz; 4 → >Madagascar; 5–6 → Owner of Goa.
- Owner of Rio de Janeiro: 1–3 → Owner of Guyana; 4–6 → Owner of La Plata.
- Owner of Guyana → Owner of Antilles.
- Owner of La Plata → Owner of Philippines → Owner of Moluccas.
- >Ajuuraan → Owner of Adal.
- Owner of Adal: 1–3 → Owner of Upper Egypt; 4–6 → Owner of Gujarat.
- >Hormuz → Owner of Gujarat → Owner of Coromandel.
- >Madagascar: 1–3 → Owner of Coromandel; 4–6 → Owner of Malacca.
- Owner of Goa → Owner of Malacca → Owner of Moluccas.
- Owner of Coromandel → Owner of Moluccas → >Japan.

### Diplomatic Targeting Chart

- START: 1–2 → Realm in Aragon; 3 → Realm in Aquitaine; 4–5 → Realm in Central Italy; 6 → Realm in Naples.
- Realm in Aragon → Realm in Brittany & Norm.
- Realm in Aquitaine: 1–3 → Realm in Brittany & Norm.; 4–6 → Realm in Languedoc.
- Realm in Central Italy: 1–2 → >Genoa; 3–4 → Realm in Sicily; 5–6 → Realm in Naples.
- Realm in Naples: 1–3 → Realm in Lombardy; 4–6 → >Venice.
- Realm in Brittany & Norm.: 1–3 → Realm in Scotland; 4–6 → Realm in Flanders & Wall.
- Realm in Languedoc: 1–3 → Realm in Flanders & Wall.; 4–6 → Realm in Seine.
- >Genoa: 1–3 → Realm in Languedoc; 4–6 → Realm in Lombardy.
- Realm in Sicily → Realm in Lombardy.
- >Venice → Realm in Lombardy.
- Realm in Scotland: 1–3 → Realm in Ireland; 4–6 → Realm in Netherlands.
- Realm in Flanders & Wall. → Realm in Netherlands.
- Realm in Seine → Realm in Netherlands.
- Realm in Netherlands → >Kongo.
- Realm in Lombardy: 1–3 → Realm in Andalucia; 4–6 → Realm in Tunisia.

**Remove the following cards from their Bot Deck:** Age I: 5/6/8/19; Age II: 5/6/7/13; Age III: 4/8/13/19; Age IV*: 4/8/13/19.

## CastileBot/SpainBot

**Setup Cards:** 002-1, 002-2.

### Military Targeting Chart

- START: 1–2 → Owner of Navarra; 3–5 → Realm in Andalucia; 6 → Realm in Portugal.
- Owner of Navarra: 1–2 → Owner of Antilles; 3 → Realm in Languedoc; 4 → Owner of Valéncia; 5–6 → Realm in Andalucia.
- Realm in Andalucia: 1 → Owner of Valéncia; 2 → >Tunis; 3–4 → Realm in Algiers; 5 → >Morocco; 6 → Realm in Portugal.
- Realm in Portugal: 1–2 → >Morocco; 3–4 → Realm in Flanders & Wall.; 5–6 → >England.
- Owner of Antilles: 1–3 → Owner of Mexico; 4–6 → Owner of Central America.
- Owner of Valéncia: 1–2 → Owner of Antilles; 3 → Realm in Languedoc; 4 → Realm in Central Italy; 5–6 → Owner of Napoli.
- >Tunis: 1 → Owner of Napoli; 2–3 → Owner of Iskandariyya; 4–6 → >Ottomans.
- Realm in Algiers → >Tunis.
- >Morocco: 1–3 → Realm in Algiers; 4–5 → >Ottomans; 6 → Realm in Flanders & Wall.
- >England: 1 → >Ottomans; 2–4 → Realm in Flanders & Wall.; 5–6 → Realm in Netherlands.
- Owner of Mexico → Owner of Peru → Owner of La Plata.
- Owner of Central America: 1–3 → Owner of Mexico; 4–6 → Owner of La Plata.
- Owner of La Plata → Owner of Florida → Owner of California → Owner of Philippines.
- Realm in Languedoc: 1–2 → Owner of Antilles; 3–4 → >France; 5–6 → Realm in Lombardy.
- Realm in Central Italy: 1–3 → >France; 4–5 → Realm in Lombardy; 6 → Owner of Firenze.
- Owner of Napoli: 1 → Realm in Lombardy; 2–3 → Owner of Firenze; 4 → Realm in Sicily; 5–6 → >Venice.
- Owner of Iskandariyya → >Ottomans.
- >Ottomans: 1–3 → >Venice; 4–6 → Realm in Sicily.
- Realm in Flanders & Wall.: 1–3 → Realm in Burgundy; 4–6 → Realm in Netherlands.
- >France: 1–2 → Owner of Florida; 3–4 → Realm in Corsica & Sardinia; 5–6 → Realm in Burgundy.
- Realm in Lombardy → Realm in Corsica & Sardinia.
- Owner of Firenze → Realm in Corsica & Sardinia → Realm in Sicily.
- >Venice → Realm in Sicily → Owner of Rhodes* → Owner of Cyprus*.
- Realm in Burgundy: 1–3 → Owner of Lorraine; 4–6 → Realm in Netherlands.
- Realm in Netherlands → Owner of Lorraine.

### Diplomatic Targeting Chart

- START: 1 → >Papal States; 2–5 → Realm in Aragon; 6 → >Portugal.
- >Papal States: 1–3 → >Venice; 4–6 → Realm in Lombardy.
- Realm in Aragon: 1 → Realm in Lombardy; 2–4 → Owner of Napoli; 5–6 → Realm in Burgundy.
- >Portugal: 1–3 → Realm in Burgundy; 4–6 → Realm in Ireland.
- >Venice: 1 → >Knights*; 2–3 → >Genoa; 4 → >Savoy; 5–6 → Owner of Firenze.
- Realm in Lombardy: 1 → >Genoa; 2 → >Switzerland; 3–5 → Owner of Firenze; 6 → Realm in Sicily.
- Owner of Napoli: 1–2 → >Papal States; 3 → Owner of Firenze; 4 → Realm in Sicily; 5–6 → >Portugal.
- Realm in Burgundy: 1–3 → >Lorraine; 4–5 → Realm in Flanders & Wall.; 6 → Realm in Brittany & Norm.
- Realm in Ireland: 1–3 → Realm in Burgundy; 4–6 → Realm in Brittany & Norm.
- >Genoa: 1–3 → >Knights*; 4–6 → Owner of Siena.
- >Savoy: 1–4 → >Switzerland; 5–6 → >Lorraine.
- Owner of Firenze: 1 → >Savoy; 2–4 → Realm in Corsica & Sardinia; 5–6 → Realm in Sicily.
- Realm in Sicily → Realm in Corsica & Sardinia → Owner of Siena.
- Realm in Flanders & Wall.: 1–2 → >Lorraine; 3–4 → >Bavaria; 5–6 → Realm in Netherlands.
- Realm in Brittany & Norm. → Realm in Netherlands.
- >Knights* → Owner of Cyprus*.
- Owner of Siena → Realm in Dalmatia.
- >Switzerland: 1–3 → Realm in Bavaria; 4–6 → Realm in Rhineland.
- >Lorraine: 1–2 → Realm in Bavaria; 3–4 → Realm in Rhineland; 5–6 → Realm in Westphalia.
- >Bavaria → Realm in Rhineland.
- Realm in Netherlands → Realm in Westphalia → Realm in Rhineland → Realm in Bavaria → >Bohemia.

**Remove the following cards from CastileBot's Bot Deck:** Age I: 4/10/12/20; Age II: 5/13/16/22; Age III: 4/8/13/19; Age IV*: 3/8/11/17.

**Пояснение звёздочки** на листе AustriaBot: “Targets on the Eastern Europe map and Bot Decks for Age IV have been marked with a * in the following charts, to indicate that these are only in use with the Deluxe Edition or Fate of Empires Expansion.”
