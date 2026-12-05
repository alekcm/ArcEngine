# Bot Targeting Charts — Novgorod, Lithuania, Bohemia

**Источники:** `EU4/Фракции/Bots/820FFEEB1FE367D22752D3EBAE6EAC592DBAE12C_Targeting_Novgorod.jpg`, `D3E8A4A3C72DA9A24DB380735E6053E2749D9C31_Targeting_Lithuania.jpg`, `C9EE336E77468F1B8BC0631DC3D0E173FE7D9653_Targeting_Bohemia.jpg` в той же папке. Здесь приведены обе схемы для каждого бота, а также все напечатанные указания подготовки и состава колоды.

**Чтение:** `START` — исходный бросок. Каждая строка после этого — исходящая стрелка или стрелки из указанной цели; числа — подписанные на стрелках результаты кубика. `→` без числа — единственная неподписанная стрелка. Одинаковое название в рамках одной схемы обозначает один и тот же узел, даже когда в него входит несколько стрелок. Отсутствие строки означает, что у цели нет исходящих стрелок. Правила допустимости целей, замены и перехода к потомкам: `rules/solo-bot-04-06-limitations-warfare-targeting.md`, Targeting Charts. Префикс `>` сохранён для названий Realm; `Realm in` и `Owner of` — разные типы цели.

**Перепечатки в книге II:** `EU4/B1A521405560618B94AE75EB02EB4729E42D8488_Europa_Universalis-Scenarios_II-2.0-spreads.pdf` — BohemiaBot: PDF 12, печатная 22; LithuaniaBot и NovgorodBot: PDF 12, печатная 23.

## NovgorodBot

### Military Targeting Chart

- START: 1–2 → >Tver; 3–5 → >Livonian Order; 6 → >Riga.
- >Tver: 1–3 → >Ryazan; 4–6 → >Odoyev.
- >Livonian Order: 1 → >Tver; 2 → >Odoyev; 3 → >Pskov; 4 → Owner of Gotland; 5 → >Sweden; 6 → >Riga.
- >Riga: 1–3 → >Pskov; 4–6 → >Sweden.
- >Ryazan → >Odoyev.
- >Odoyev: 1–2 → Realm in Vologda; 3–4 → Realm in Central Russia; 5–6 → Realm in White Ruthenia.
- >Pskov: 1–2 → Realm in Vologda; 3–4 → Realm in White Ruthenia; 5–6 → >Lithuania.
- Owner of Gotland: 1–3 → >Denmark; 4–6 → >Teutonic Order.
- >Sweden → Owner of Gotland.
- Realm in Vologda → Realm in Central Russia.
- Realm in Central Russia → >Muscovy.
- Realm in White Ruthenia → Realm in Western Ukraine.
- Realm in Western Ukraine: 1–3 → >Muscovy; 4–6 → >Crimea.
- >Lithuania: 1–3 → >Crimea; 4–6 → >Poland.
- >Crimea → Realm in Moldova → Realm in Wallachia & Bulgaria.
- >Denmark → Realm in Pomerania.
- >Teutonic Order → Realm in Pomerania.
- >Poland → >Brandenburg/Prussia.
- Realm in Pomerania → >Brandenburg/Prussia.
- >Muscovy → >Great Horde → >Kazan → >Uzbek → >Nogai → >Oirat.

### Diplomatic Targeting Chart

- START: 1–2 → >Sweden; 3 → >Livonian Order; 4 → >Riga; 5–6 → Realm in Moscow & Ryazan.
- >Sweden: 1 → >Norway; 2–4 → >Denmark; 5–6 → >Livonian Order.
- >Livonian Order: 1–2 → >Denmark; 3–5 → >Teutonic Order; 6 → >Lithuania.
- >Riga: 1–3 → >Lithuania; 4–6 → >Kazan.
- Realm in Moscow & Ryazan: 1–3 → >Kazan; 4–6 → >Great Horde.
- >Norway → Realm in Pomerania.
- >Denmark → Realm in Pomerania.
- >Teutonic Order: 1–3 → Realm in Pomerania; 4–6 → >Brandenburg/Prussia.
- Realm in Pomerania → >Bohemia.
- >Brandenburg/Prussia: 1–3 → >Bohemia; 4–6 → Realm in Royal Hungary.
- >Bohemia: 1–3 → >Saxony; 4–6 → >Hungary.
- Realm in Royal Hungary → >Hungary.
- >Lithuania → >Crimea.
- >Crimea: 1–3 → >Moldavia; 4–6 → Realm in Circassia.
- >Kazan → >Great Horde → Realm in Circassia.
- >Moldavia → >Wallachia.
- >Hungary: 1–3 → >Serbia; 4–6 → >Wallachia.
- >Wallachia: 1–3 → >Serbia; 4–6 → Owner of Constantinople.
- Realm in Circassia: 1–3 → Owner of Constantinople; 4–6 → >Trebizond.
- >Trebizond → Owner of Constantinople.

**Remove the following cards from their Bot deck:** Age I: 2/10/11/12; Age II: 2/11/12/15; Age III: 2/12/14/15; Age IV: 2/11/14/15.

**Setup note:** Place a Merchant in Novgorod [Trade Node] and 2 Units in the Army. Place 4 [Influence], using the Diplomatic chart above.

## LithuaniaBot

### Military Targeting Chart

- START: 1–2 → >Crimea; 3 → >Odoyev; 4 → >Teutonic Order; 5–6 → >Livonian Order.
- >Crimea: 1–2 → Realm in Moldavia; 3 → >Great Horde; 4 → Owner of Caffa; 5–6 → >Teutonic Order.
- >Odoyev: 1–2 → >Great Horde; 3–5 → >Ryazan; 6 → >Tver.
- >Teutonic Order: 1 → >Tver; 2–3 → Owner of Pskov; 4–6 → >Riga.
- >Livonian Order: 1–2 → >Teutonic Order; 3 → >Novgorod; 4–6 → >Riga.
- >Great Horde → >Ryazan → >Tver → Owner of Pskov → >Novgorod.
- >Riga: 1–4 → >Novgorod; 5–6 → Owner of Neva.
- Realm in Moldavia: 1–2 → >Wallachia; 3–6 → Realm in Western Ukraine.
- >Wallachia → Owner of Constantinople → Realm in Transylvania.
- Realm in Western Ukraine: 1–4 → Owner of Warszawa; 5–6 → Owner of Caffa.
- Owner of Warszawa: 1–4 → Realm in Transylvania; 5–6 → >Bohemia.
- Realm in Transylvania → Realm in Royal Hungary → >Bohemia.
- Owner of Caffa → Realm in Circassia → Realm in Caucasus → Realm in Transcaucasia.
- >Novgorod: 1–4 → >Muscovy/Russia; 5–6 → Realm in Pomerania.
- Owner of Neva → Realm in Pomerania → >Sweden → >Denmark.
- >Muscovy/Russia → Owner of Kazan → Realm in Transcaucasia.

### Diplomatic Targeting Chart

- START: 1–2 → Realm in Mazovia & Malopolska; 3 → >Riga; 4–5 → >Novgorod; 6 → Realm in Moscow & Ryazan.
- Realm in Mazovia & Malopolska: 1–3 → >Hungary; 4–6 → >Teutonic Order.
- >Riga: 1–2 → >Teutonic Order; 3–4 → >Livonian Order; 5–6 → >Novgorod.
- >Novgorod: 1–2 → >Teutonic Order; 3–4 → >Livonian Order; 5–6 → Realm in Moscow & Ryazan.
- Realm in Moscow & Ryazan: 1–3 → >Crimea; 4–6 → >Great Horde.
- >Livonian Order → >Teutonic Order.
- >Hungary: 1–4 → >Wallachia; 5–6 → >Bohemia.
- >Teutonic Order: 1–2 → >Bohemia; 3–4 → >Sweden; 5–6 → Realm in Pomerania.
- >Crimea: 1–3 → >Moldavia; 4–6 → Realm in Circassia.
- >Great Horde → >Kazan → >Nogai → >Qara Qoyunlu.
- >Wallachia: 1–3 → >Serbia; 4–6 → >Byzantium.
- >Bohemia → >Brandenburg/Prussia → >Denmark.
- Realm in Pomerania → >Sweden → >Denmark.
- >Moldavia: 1–3 → >Wallachia; 4–5 → >Byzantium; 6 → >Trebizond.
- Realm in Circassia → >Trebizond → >Qara Qoyunlu.
- >Serbia → >Bosnia.
- >Byzantium → >Cyprus.

**Remove the following cards from their Bot deck:** Age I: 9/10/11/12; Age II: 10/11/12/14; Age III: 10/11/12/20; Age IV: 10/11/12/22.

**Setup note:** Place a Merchant in Kiev [Trade Node], a [Royal Marriage] on >Poland, and 2 Units in the Army. Place 4 [Influence], using the Diplomatic chart above.

## BohemiaBot

### Military Targeting Chart

- START: 1 → Realm in Bavaria & Swabia; 2–3 → Realm in Saxony; 4–5 → >Brandenburg/Prussia; 6 → Owner of Silesia.
- Realm in Bavaria & Swabia: 1–4 → Realm in Royal Hungary; 5 → >Austria; 6 → Realm in Rhineland.
- Realm in Saxony: 1–2 → Realm in Bavaria & Swabia; 3 → >Austria; 4–5 → Realm in Rhineland; 6 → Realm in Lower Saxony.
- >Brandenburg/Prussia: 1–2 → Realm in Lower Saxony; 3–4 → Realm in Pomerania; 5–6 → Owner of Silesia.
- Owner of Silesia: 1–3 → Realm in Pomerania; 4–6 → Realm in Prussia.
- Realm in Royal Hungary → Realm in Hungarian Plain → Realm in Croatia & Bosnia → >Venice → Realm in Central Italy.
- >Austria: 1–3 → Realm in Hungarian Plain; 4–6 → >Switzerland.
- Realm in Rhineland: 1–2 → >Switzerland; 3–4 → Realm in Flanders & Wall.; 5–6 → Realm in Westphalia.
- >Switzerland → Realm in Burgundy.
- Realm in Burgundy: 1–3 → Realm in Lombardy; 4–6 → >France.
- Realm in Lombardy → Realm in Central Italy.
- Realm in Lower Saxony: 1–3 → Realm in Westphalia; 4–6 → >Denmark.
- Realm in Westphalia: 1–3 → Realm in Flanders & Wall.; 4–6 → Realm in Netherlands.
- Realm in Flanders & Wall.: 1–3 → >France; 4–6 → Realm in Netherlands.
- Realm in Pomerania: 1–3 → >Denmark; 4–6 → Realm in Prussia.
- Realm in Prussia: 1–3 → >Denmark; 4–6 → >Poland.
- >Denmark: 1–3 → Realm in Netherlands; 4–6 → >Sweden.
- >Sweden → Realm in Estonia & Livonia.
- >Poland → Realm in Estonia & Livonia.

### Diplomatic Targeting Chart

- START: 1 → Realm in Bavaria & Swabia; 2–3 → Realm in Lower Saxony; 4 → >Brandenburg/Prussia; 5–6 → >Hungary.
- Realm in Bavaria & Swabia: 1–3 → Realm in Rhineland; 4–6 → Realm in Saxony.
- Realm in Lower Saxony: 1 → Realm in Bavaria & Swabia; 2–3 → Realm in Saxony; 4–5 → Realm in Westphalia; 6 → Realm in Pomerania.
- >Brandenburg/Prussia: 1–3 → Realm in Pomerania; 4–6 → Realm in Wielkopolska.
- >Hungary: 1–2 → >Brandenburg/Prussia; 3–4 → Realm in Wielkopolska; 5–6 → Realm in Royal Hungary.
- Realm in Saxony → Realm in Rhineland.
- Realm in Rhineland: 1–3 → Realm in Burgundy; 4–6 → Realm in Flanders & Wall.
- Realm in Westphalia: 1–3 → Realm in Flanders & Wall.; 4–6 → Realm in Netherlands.
- Realm in Pomerania: 1–3 → Realm in Prussia; 4–6 → >Denmark.
- Realm in Wielkopolska: 1–3 → Realm in Prussia; 4–6 → Realm in Mazovia & Malopolska.
- Realm in Royal Hungary → Realm in Mazovia & Malopolska.
- Realm in Burgundy: 1–2 → Realm in Lombardy; 3–6 → Realm in Seine.
- Realm in Flanders & Wall. → Realm in Seine.
- Realm in Netherlands: 1–3 → Realm in Flanders & Wall.; 4–6 → >Denmark.
- Realm in Prussia → >Denmark.
- Realm in Mazovia & Malopolska: 1–3 → >Denmark; 4–6 → Realm in Lithuania.
- >Denmark: 1–3 → >Sweden; 4–6 → Realm in Estonia & Livonia.
- Realm in Lithuania → Realm in Estonia & Livonia.
- >Sweden → >Novgorod.
- Realm in Estonia & Livonia → >Novgorod.
- Realm in Lombardy: 1–3 → >Papal States; 4–6 → >Venice.

**Remove the following cards from their Bot deck:** Age I: 2/9/11/12; Age II: 4/9/11/12; Age III: 4/9/11/12; Age IV: 4/9/11/12.

**Setup note:** Place a Merchant in Wien [Trade Node], a [Royal Marriage] on >Hungary, and 2 Units in the Army. Place 4 [Influence], using the Diplomatic chart above.

We recommend giving BohemiaBot 1 extra [Manpower] upon setup, indicated by placing a +1 [Manpower] token in their Manpower Reserve.
