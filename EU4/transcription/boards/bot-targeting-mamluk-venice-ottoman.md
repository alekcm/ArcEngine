# Bot Targeting Charts — Mamluk, Venice, Ottoman

**Источники:** `EU4/Фракции/Mamluk/CB3584B7EE453AA6E3506C735EBBF634F3B9A09E_Targeting_Mamluk.jpg`, `EU4/Фракции/Venice/EDEDEC56722340C6DCDB1A9727B2AEE52CBAAFDD_Targeting_Venice.jpg`, `EU4/Фракции/Ottoman/1873284B4EC88089EF8F9EB29F85E2F4B9FA84FB_Targeting_Ottoman.jpg`.

**Чтение:** `START` — исходный бросок. Строка цели перечисляет исходящие стрелки и числа на них; стрелка без числа — единственная неподписанная стрелка. Одинаковые названия в одной схеме относятся к одному узлу, а у целей без исходящих стрелок отдельной строки нет. Правила допустимости целей, замены и выбора потомков — `rules/solo-bot-04-06-limitations-warfare-targeting.md`, Targeting Charts. Обозначения `>Realm`, `Realm in Area`, `Owner of Province` сохранены.

**Перепечатки в книге II:** `EU4/B1A521405560618B94AE75EB02EB4729E42D8488_Europa_Universalis-Scenarios_II-2.0-spreads.pdf` — OttomanBot: PDF 9, печатная 17; VeniceBot и MamlukBot: PDF 11, печатная 21.

## MamlukBot

**Setup Card:** 015-1.

### Military Targeting Chart

- START: 1–2 → >Tunis; 3 → >Cyprus; 4–5 → Realm in Kurdistan; 6 → >Yemen.
- >Tunis: 1–3 → Realm in Algiers; 4 → Realm in Sicily; 5–6 → >Cyprus.
- >Cyprus: 1–2 → Owner of Creta; 3–4 → >Knights; 5–6 → Realm in Karaman.
- Realm in Kurdistan: 1–3 → Realm in Karaman; 4 → Realm in Iraq; 5–6 → >Yemen.
- >Yemen: 1–2 → Realm in Iraq; 3–4 → >Najd; 5–6 → >Adal.
- Realm in Algiers → >Morocco → Realm in Andalucia → Owner of Timbuktu.
- Owner of Creta: 1–3 → Realm in Sicily; 4–6 → >Venice.
- >Knights → >Venice.
- Realm in Karaman: 1–3 → Realm in Rum; 4–6 → Realm in Transcaucasia.
- Realm in Iraq → Realm in Transcaucasia.
- >Najd → >Basra → Owner of Fars.
- >Adal → >Ethiopia → >Ajuuraan → >Kilwa → >Madagascar → >Hormuz.
- Realm in Sicily: 1–2 → Realm in Andalucia; 3 → Realm in Corsica & Sardinia; 4–6 → Realm in Naples.
- >Venice: 1–3 → Realm in Naples; 4–6 → Owner of Constantinople.
- Realm in Rum → Owner of Constantinople.
- Realm in Naples → Owner of Roma.
- Owner of Constantinople → Owner of Roma.
- Realm in Transcaucasia: 1–3 → Realm in Circassia; 4–6 → Owner of Isfahan.
- Realm in Circassia → Realm in Caucasus.
- Owner of Isfahan → Owner of Fars → >Hormuz.

### Diplomatic Targeting Chart

- START: 1 → Realm in Transcaucasia; 2 → Realm in Kurdistan; 3–5 → Realm in Karaman; 6 → >Cyprus.
- Realm in Transcaucasia: 1–3 → Realm in Circassia; 4–6 → Realm in Rum.
- Realm in Kurdistan: 1–2 → Realm in Transcaucasia; 3–4 → Realm in Rum; 5–6 → Realm in Northern Anatolia.
- Realm in Karaman: 1–2 → Realm in Kurdistan; 3 → Realm in Rum; 4 → Realm in Northern Anatolia; 5 → >Tunis; 6 → >Cyprus.
- >Cyprus: 1–3 → >Tunis; 4–6 → >Venice.
- Realm in Circassia: 1–3 → >Great Horde; 4–6 → >Shirvan.
- Realm in Rum: 1–3 → >Shirvan; 4–6 → >Crimea.
- Realm in Northern Anatolia: 1–3 → >Shirvan; 4–6 → >Crimea.
- >Shirvan → >Great Horde → >Kazan.
- >Crimea → >Genoa.
- >Tunis: 1–3 → >Tlemcen; 4–6 → >Morocco.
- >Tlemcen → >Qafsah.
- >Morocco → >Granada.
- >Venice → >Byzantium → >Knights.

**Remove the following cards from their Bot deck:** Age I: 6/10/11/12; Age II: 6/10/12/22; Age III: 8/12/14/23; Age IV: 8/12/14/17.

## VeniceBot

**Setup Cards:** 014-1, 014-2.

### Military Targeting Chart

- START: 1–2 → >Ragusa; 3 → Owner of Albania; 4 → Owner of Milano; 5–6 → Owner of Ferrara.
- >Ragusa: 1–2 → Realm in Dalmatia; 3 → Realm in Serbia & Albania; 4–6 → Owner of Cyprus.
- Owner of Albania: 1–2 → Realm in Serbia & Albania; 3–4 → Owner of Cyprus; 5–6 → Owner of Morea.
- Owner of Milano: 1–2 → Owner of Morea; 3–4 → Owner of Firenze; 5–6 → >Mantua.
- Owner of Ferrara: 1–2 → Owner of Milano; 3 → Owner of Firenze; 4–6 → >Mantua.
- Realm in Dalmatia → Owner of Bosnia.
- Realm in Serbia & Albania: 1–3 → Owner of Bosnia; 4–6 → Realm in Aegean Archipelago.
- Owner of Cyprus → Realm in Aegean Archipelago.
- Owner of Morea: 1–2 → Owner of Cyprus; 3 → Realm in Aegean Archipelago; 4–6 → Owner of Athína.
- Owner of Firenze → Owner of Siena → >Papal States.
- >Mantua: 1–2 → Owner of Siena; 3–6 → >Genoa.
- Owner of Bosnia: 1–3 → Realm in Venetia; 4–6 → Owner of Rijeka.
- Realm in Aegean Archipelago: 1–3 → Owner of Rijeka; 4–6 → Owner of Constantinople.
- Owner of Athína → Owner of Constantinople.
- >Genoa: 1–2 → >Papal States; 3–4 → Owner of Malta; 5–6 → Realm in Corsica & Sard.
- Realm in Venetia → >Austria → Owner of Pest.
- Owner of Rijeka → Owner of Zagreb → Owner of Pest.
- Owner of Constantinople: 1–2 → Owner of Iskandariyya; 3–6 → Owner of Caffa.
- Owner of Caffa → Owner of Iskandariyya.
- >Papal States → Realm in Naples → >Tunis.
- Owner of Malta: 1–3 → >Tunis; 4–6 → Owner of Baleares.
- Realm in Corsica & Sard. → Owner of Baleares → >Tunis.
- >Tunis → Owner of Iskandariyya → Owner of Upper Egypt → Owner of Yemen → Owner of Hormuz → Owner of Malacca.

### Diplomatic Targeting Chart

- START: 1–2 → >Papal States; 3 → Owner of Sopron; 4 → Owner of Albania; 5 → >Knights; 6 → Owner of Cyprus.
- >Papal States: 1–3 → Realm in Lombardy; 4–6 → Realm in Naples.
- Owner of Sopron: 1 → Realm in Lombardy; 2–4 → Realm in Naples; 5–6 → Owner of Albania.
- Owner of Albania: 1–2 → Realm in Naples; 3–4 → Owner of Constantinople; 5–6 → >Knights.
- >Knights: 1–2 → Owner of Constantinople; 3–4 → Owner of Naxos; 5–6 → Owner of Cyprus.
- Owner of Cyprus: 1–4 → Owner of Naxos; 5–6 → Realm in Egypt.
- Realm in Lombardy: 1–3 → >Switzerland; 4–6 → Owner of Firenze.
- Realm in Naples: 1–3 → Owner of Firenze; 4–6 → Owner of València.
- Owner of Constantinople: 1–3 → Realm in Circassia; 4–6 → Owner of Trebizond.
- Owner of Naxos → Owner of Trebizond → Realm in Transcaucasia.
- Realm in Egypt → Realm in Karaman → Realm in Transcaucasia.
- Realm in Circassia → Realm in Transcaucasia.
- >Switzerland → >Savoy → >Bavaria.
- Owner of Firenze: 1–3 → >Savoy; 4–6 → Owner of Ferrara.
- Owner of Ferrara → Owner of Siena.
- Owner of València → >Portugal.

**Remove the following cards from their Bot deck:** Age I: 4/7/11/12; Age II: 4/7/11/12; Age III: 3/4/12/23; Age IV: 3/4/12/19.

## OttomanBot

**Setup Cards:** 006-1, 006-2, 015-2.

**1618 setup note:** Both >Ottomans I and >Ottomans II use OttomanBot targeting charts.

### Military Targeting Chart

- START: 1–3 → Owner of Constantinople; 4 → Owner of Tîrgoviste; 5 → Owner of Kastamonu; 6 → Owner of Karaman.
- Owner of Constantinople: 1 → Realm in Greece; 2 → Owner of Naxos; 3 → Owner of Rhodes; 4 → Owner of Kosovo; 5 → Owner of Albania; 6 → Owner of Tîrgoviste.
- Owner of Tîrgoviste: 1 → Owner of Kosovo; 2 → Owner of Bosnia; 3 → Owner of Albania; 4 → Owner of Trebizond; 5–6 → Owner of Kastamonu.
- Owner of Kastamonu: 1–2 → Owner of Trebizond; 3–4 → Realm in Kurdistan; 5–6 → Owner of Karaman.
- Owner of Karaman: 1–2 → Realm in Kurdistan; 3–5 → Owner of Adana; 6 → Realm in Syria.
- Realm in Greece: 1–3 → Owner of Naxos; 4 → Owner of Creta; 5–6 → Owner of Rhodes.
- Owner of Rhodes: 1–2 → Owner of Naxos; 3–4 → Owner of Creta; 5 → >Ragusa; 6 → Owner of Kosovo.
- Owner of Kosovo: 1–2 → >Ragusa; 3–4 → Owner of Bosnia; 5 → Owner of Beograd; 6 → Owner of Albania.
- Owner of Albania: 1–3 → Owner of Beograd; 4–5 → Owner of Torda; 6 → Owner of Basarabia.
- Owner of Trebizond: 1 → Owner of Basarabia; 2–3 → Owner of Caffa; 4 → Realm in Circassia; 5–6 → Realm in Kurdistan.
- Realm in Kurdistan: 1 → Owner of Trebizond; 2 → Realm in Circassia; 3–4 → Owner of Baghdad; 5–6 → Realm in Syria.
- Owner of Adana: 1–2 → Owner of Rhodes; 3 → Owner of Baghdad; 4–6 → Realm in Syria.
- Realm in Syria: 1–2 → Owner of Baghdad; 3–4 → Owner of Qahirah; 5–6 → Owner of Al-Quds.
- Owner of Naxos: 1–4 → Owner of Cyprus; 5–6 → Owner of Creta.
- Owner of Creta: 1–2 → Owner of Cyprus; 3–4 → Realm in Naples; 5–6 → Owner of Zara.
- >Ragusa: 1–2 → Owner of Zara; 3–4 → Owner of Bosnia; 5–6 → Owner of Beograd.
- Owner of Bosnia: 1–2 → Owner of Zara; 3–4 → Owner of Zagreb; 5–6 → Owner of Pest.
- Owner of Beograd: 1 → Owner of Zagreb; 2–4 → Owner of Pest; 5 → Owner of Torda; 6 → Owner of Basarabia.
- Owner of Basarabia: 1–3 → Owner of Torda; 4–5 → Owner of Edisanas; 6 → Owner of Caffa.
- Owner of Caffa: 1–3 → Owner of Edisanas; 4–5 → Realm in Crimea; 6 → Realm in Circassia.
- Realm in Circassia: 1 → Owner of Edisanas; 2–3 → Realm in Crimea; 4–5 → Realm in Caucasus; 6 → Realm in Transcaucasia.
- Owner of Baghdad: 1 → Realm in Caucasus; 2–4 → Realm in Transcaucasia; 5–6 → Owner of Qahirah.
- Owner of Qahirah: 1–2 → Realm in Transcaucasia; 3–4 → Owner of Tripoli; 5–6 → Owner of Hedjaz.
- Owner of Al-Quds → Owner of Hedjaz.
- Owner of Cyprus → Owner of Malta → Owner of Palermo.
- Realm in Naples: 1–2 → Owner of Malta; 3–5 → >Papal States; 6 → Owner of Zara.
- Owner of Zara: 1–2 → Owner of Malta; 3–4 → >Venice; 5–6 → Owner of Zagreb.
- Owner of Zagreb: 1–2 → >Venice; 3–4 → >Austria; 5–6 → Owner of Pest.
- Owner of Pest: 1–3 → >Austria; 4 → >Poland; 5–6 → Owner of Torda.
- Owner of Torda: 1–2 → >Austria; 3–5 → >Poland; 6 → Owner of Edisanas.
- Owner of Edisanas: 1–3 → >Poland; 4–6 → Realm in Crimea.
- >Papal States → >Venice → >Austria.
- >Poland → >Austria.
- Realm in Crimea → Owner of Astrakhan.
- Realm in Transcaucasia → Realm in Caucasus → Owner of Astrakhan.
- Owner of Tripoli → Owner of Tunis → Realm in Algiers → Owner of Ceuta → Owner of Palermo.
- Owner of Hedjaz → >Yemen → >Hormuz.

### Diplomatic Targeting Chart

- START: 1 → >Wallachia; 2–3 → Realm in Karaman; 4 → Realm in Kurdistan; 5–6 → >Crimea.
- >Wallachia: 1–3 → >Ragusa; 4–6 → Realm in Transylvania.
- Realm in Karaman: 1 → >Wallachia; 2–3 → Realm in Tunisia; 4 → Realm in Egypt; 5 → Realm in Circassia; 6 → Realm in Kurdistan.
- Realm in Kurdistan: 1 → Realm in Circassia; 2 → Realm in Transcaucasia; 3–4 → Realm in Astrakhan; 5–6 → >Crimea.
- >Crimea: 1–3 → Realm in Astrakhan; 4–6 → Realm in Northern Anatolia.
- >Ragusa: 1–2 → Realm in Croatia & Bosnia; 3–4 → Realm in Algiers; 5–6 → Realm in Tunisia.
- Realm in Transylvania: 1–2 → >Ragusa; 3–4 → Realm in Algiers; 5 → Realm in Tunisia; 6 → Realm in Circassia.
- Realm in Circassia: 1–2 → Realm in Tunisia; 3 → Realm in Egypt; 4–5 → Realm in Transcaucasia; 6 → Realm in Caucasus.
- Realm in Astrakhan: 1–3 → Realm in Transcaucasia; 4–6 → Realm in Caucasus.
- Realm in Northern Anatolia → Realm in Transcaucasia.
- Realm in Croatia & Bosnia: 1–2 → >Sweden; 3–6 → Realm in Algiers.
- Realm in Algiers: 1 → Owner of Granada (if Muslim); 2–4 → >Morocco; 5–6 → Realm in North Sahara.
- Realm in Tunisia: 1–3 → Realm in Algiers; 4 → >Morocco; 5–6 → Realm in North Sahara.
- >Morocco → Owner of Granada (if Muslim).
- Realm in Caucasus → Realm in Transcaucasia → Realm in Egypt → Realm in Tunisia.

**Remove the following cards from their Bot deck:** Age I: 8/11/12/14; Age II: 8/11/12/14; Age III: 8/11/12/14; Age IV: 6/11/12/14.
