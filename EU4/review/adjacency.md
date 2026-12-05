# Сухопутное соседство областей

Источник: `data/adjacency.json`. Снимок для ручной проверки от 2026-12-05.

В графе **198 областей**.

**Как редактировать:** исправляйте списки и значения прямо в этом файле; можно добавлять комментарии рядом с записью. Затем пришлите изменённый файл обратно. Это копия для проверки: изменения здесь пока не меняют JSON или игру автоматически.

**Обозначения:** «не указано» означает `null` в JSON, «пустая строка» — пустой текст, «нет записей» — пустой список. Ноль и «нет» не заменяют неизвестное значение. Английские имена, написания, повторы и сомнения сохранены без исправлений.

**Морские сведения:** эти файлы не заменяют `EU4/transcription/Моря и океаны.txt`. Упоминания морей в стартовой расстановке и старых служебных заметках не являются новым справочником морской географии.

В основной таблице одна строка соответствует одной области; соседи разделены точкой с запятой. «Нет записей» означает пустой массив соседей в JSON, а не доказательство полной изоляции по всем правилам игры.

**При исправлении связи** проверьте обе строки: если A соседствует с B, обычно B должна соседствовать с A. Здесь связи не добавлялись и не исправлялись автоматически.

## Соседние области

| Область | Сухопутные соседи |
| --- | --- |
| `ACEH` | нет записей |
| `ADAL` | `ETHIOPIA`; `AJUURAAN` |
| `AEGEAN ARCHIPELAGO` | нет записей |
| `AJUURAAN` | `ETHIOPIA`; `ADAL`; `KILWA` |
| `ALGIERS` | `NORTHERN MOROCCO`; `SOUTHERN MOROCCO`; `TUNISIA`; `NORTH SAHARA` |
| `AMAZONAS` | `NEW GRANADA`; `GUYANA`; `MINAS GERAIS`; `PERNAMBUCO` |
| `ANDALUCIA` | `PORTUGAL`; `LEON`; `CASTILE`; `ARAGON` |
| `ANGOLA` | `KONGO` |
| `ANTILLES` | `FLORIDA` |
| `AQUITAINE` | `NAVARRA`; `BRITTANY & NORMANDY`; `LOIRE`; `LANGUEDOC` |
| `ARAGON` | `NAVARRA`; `CASTILE`; `ANDALUCIA`; `LANGUEDOC` |
| `ARTUQID/DULKADIR` | `RUM`; `KURDISTAN`; `TRANSCAUCASIA`; `PERSIA`; `IRAQ`; `SYRIA`; `KARAMAN` |
| `ASTRAKHAN` | `SARATOV`; `CIRCASSIA`; `CAUCASUS`; `NOGAI` |
| `AUSTRIA` | `TIROL`; `BOHEMIA`; `ROYAL HUNGARY`; `CROATIA & BOSNIA`; `VENETIA`; `BAVARIA & SWABIA` |
| `AYDIN` | `OTTOMAN CORE`; `KARAMAN` |
| `BAHIA` | `MINAS GERAIS`; `PERNAMBUCO` |
| `BALKH` | `HERAT`; `SAMARKAND`; `DELHI`; `BALUCHISTAN` |
| `BALUCHISTAN` | `HERAT`; `BALKH`; `GUJARAT` |
| `BASRA` | `ISFAHAN`; `NAJD`; `IRAQ` |
| `BAVARIA & SWABIA` | `RHINELAND`; `TIROL`; `BOHEMIA`; `AUSTRIA`; `SAXONY` |
| `BEIJING` | `XI'AN`; `HANGZHOU`; `MONGOLIA` |
| `BENGAL` | `DOAB`; `BURMA` |
| `BENIN` | `SONGHAI`; `GOLD COAST` |
| `BOHEMIA` | `BAVARIA & SWABIA`; `AUSTRIA`; `SAXONY`; `WIELKOPOLSKA`; `ROYAL HUNGARY` |
| `BRANDENBURG` | `SAXONY`; `LOWER SAXONY`; `POMERANIA`; `WIELKOPOLSKA` |
| `BRITTANY & NORMANDY` | `SEINE`; `LOIRE`; `AQUITAINE` |
| `BRUNEI` | нет записей |
| `BURGUNDY` | `SEINE`; `LOIRE`; `RHINELAND`; `SWITZERLAND`; `LANGUEDOC`; `LOMBARDY` |
| `BURMA` | `CHENGDU`; `BENGAL` |
| `CALIFORNIA` | `GREAT PLAINS`; `MEXICO` |
| `CANADA` | `HUDSON BAY`; `VIRGINIA`; `NEW ENGLAND` |
| `CANTON` | `XI'AN`; `CHENGDU`; `HANGZHOU`; `SIAM` |
| `CAPE OF GOOD HOPE` | `NATAL` |
| `CASTILE` | `LEON`; `NAVARRA`; `ARAGON`; `ANDALUCIA` |
| `CAUCASUS` | `ASTRAKHAN`; `CIRCASSIA`; `TRANSCAUCASIA` |
| `CENTRAL AFRICA` | `ETHIOPIA`; `KILWA`; `MUTAPA` |
| `CENTRAL AMERICA` | `MEXICO`; `NEW GRANADA` |
| `CENTRAL ITALY` | `LOMBARDY`; `VENETIA`; `NAPLES` |
| `CENTRAL RUSSIA` | `VOLOGDA`; `PERM`; `MOSCOW & RYAZAN`; `KAZAN`; `SARATOV` |
| `CHAGATAI` | `TYUMEN`; `KAZAKHSTAN`; `OIRAT`; `XI'AN` |
| `CHARCAS` | `CUZCO`; `MINAS GERAIS`; `CHILE`; `LA PLATA` |
| `CHENGDU` | `XI'AN`; `CANTON`; `BURMA`; `SIAM` |
| `CHILE` | `CHARCAS`; `LA PLATA` |
| `CIRCASSIA` | `CRIMEA`; `ASTRAKHAN`; `CAUCASUS`; `TRANSCAUCASIA` |
| `COROMANDEL` | `DECCAN`; `GOA` |
| `CORSICA & SARDINIA` | нет записей |
| `CRIMEA` | `EASTERN UKRAINE`; `SARATOV`; `CIRCASSIA` |
| `CROATIA & BOSNIA` | `VENETIA`; `AUSTRIA`; `DALMATIA`; `HUNGARIAN PLAIN`; `SERBIA & ALBANIA` |
| `CUZCO` | `QUITO`; `CHARCAS` |
| `CYPRUS` | нет записей |
| `CYRENAICA` | `TRIPOLITANIA`; `EGYPT` |
| `DALMATIA` | `CROATIA & BOSNIA`; `VENETIA`; `SERBIA & ALBANIA` |
| `DECCAN` | `DOAB`; `GOA`; `COROMANDEL` |
| `DELHI` | `BALKH`; `GUJARAT`; `DOAB` |
| `DOAB` | `DELHI`; `DECCAN`; `BENGAL` |
| `EAST ANGLIA` | `NORTHUMBRIA`; `WALES & WESSEX` |
| `EAST SIBERIA` | `WEST SIBERIA`; `OIRAT`; `MONGOLIA`; `MANCHU`; `OKHOTSK` |
| `EASTERN AUSTRALIA` | `SOUTHERN AUSTRALIA` |
| `EASTERN UKRAINE` | `WESTERN UKRAINE`; `WHITE RUTHENIA`; `CRIMEA`; `SARATOV` |
| `EGYPT` | `CYRENAICA`; `PALESTINE`; `UPPER EGYPT` |
| `ESTONIA & LIVONIA` | `LITHUANIA`; `NOVGOROD` |
| `ETHIOPIA` | `UPPER EGYPT`; `ADAL`; `AJUURAAN`; `CENTRAL AFRICA` |
| `FARS` | `ISFAHAN`; `HERAT`; `HORMUZ` |
| `FINLAND` | `OSTROBOTHNIA`; `KARELIA` |
| `FLANDERS & WALLONIA` | `NETHERLANDS`; `WESTPHALIA`; `RHINELAND`; `SEINE` |
| `FLORIDA` | `MISSISSIPPI`; `ANTILLES` |
| `FURDAN` | `OKHOTSK`; `MANCHU` |
| `GOA` | `GUJARAT`; `DECCAN`; `COROMANDEL` |
| `GOLD COAST` | `MALI`; `BENIN` |
| `GREAT LAKES` | `HUDSON BAY`; `GREAT PLAINS`; `VIRGINIA`; `MISSISSIPPI` |
| `GREAT PLAINS` | `HUDSON BAY`; `GREAT LAKES`; `CALIFORNIA` |
| `GREECE` | `MACEDONIA & THRACE` |
| `GUJARAT` | `BALUCHISTAN`; `DELHI`; `GOA` |
| `GUYANA` | `NEW GRANADA`; `AMAZONAS` |
| `GÖTALAND & SKÅNE` | `SVEALAND` |
| `HANGZHOU` | `BEIJING`; `CANTON` |
| `HEJAZ` | `NAJD`; `YEMEN`; `PALESTINE` |
| `HERAT` | `KHIVA`; `BALKH`; `FARS`; `BALUCHISTAN` |
| `HONSHU` | `KYUSHU` |
| `HORMUZ` | `FARS`; `NAJD` |
| `HUDSON BAY` | `GREAT PLAINS`; `GREAT LAKES`; `CANADA` |
| `HUNGARIAN PLAIN` | `ROYAL HUNGARY`; `TRANSYLVANIA`; `CROATIA & BOSNIA`; `SERBIA & ALBANIA` |
| `IRAQ` | `ARTUQID/DULKADIR`; `KURDISTAN`; `PERSIA`; `BASRA` |
| `IRELAND` | нет записей |
| `ISFAHAN` | `BASRA`; `FARS` |
| `JAVA` | нет записей |
| `JUTLAND` | `LOWER SAXONY` |
| `KARAMAN` | `AYDIN`; `OTTOMAN CORE`; `ARTUQID/DULKADIR`; `KURDISTAN`; `SYRIA` |
| `KARELIA` | `FINLAND`; `POMORYE`; `NOVGOROD` |
| `KATSINA` | `SONGHAI` |
| `KAZAKHSTAN` | `NOGAI`; `TYUMEN`; `CHAGATAI`; `SAMARKAND` |
| `KAZAN` | `PERM`; `CENTRAL RUSSIA`; `SARATOV`; `VOLGA` |
| `KHIVA` | `SAMARKAND`; `HERAT`; `NOGAI` |
| `KILWA` | `AJUURAAN`; `CENTRAL AFRICA`; `MUTAPA` |
| `KONGO` | `ANGOLA` |
| `KOREA` | `MANCHU` |
| `KURDISTAN` | `ARTUQID/DULKADIR`; `RUM`; `TRANSCAUCASIA`; `PERSIA`; `IRAQ`; `SYRIA`; `KARAMAN` |
| `KYUSHU` | `HONSHU` |
| `LA PLATA` | `CHARCAS`; `CHILE` |
| `LANGUEDOC` | `AQUITAINE`; `LOIRE`; `BURGUNDY`; `ARAGON`; `LOMBARDY` |
| `LEON` | `PORTUGAL`; `CASTILE`; `ANDALUCIA` |
| `LITHUANIA` | `PRUSSIA`; `MAZOVIA & MALOPOLSKA`; `RED RUTHENIA`; `WHITE RUTHENIA`; `ESTONIA & LIVONIA` |
| `LOIRE` | `BRITTANY & NORMANDY`; `SEINE`; `BURGUNDY`; `AQUITAINE`; `LANGUEDOC` |
| `LOMBARDY` | `SWITZERLAND`; `BURGUNDY`; `LANGUEDOC`; `VENETIA`; `CENTRAL ITALY` |
| `LOWER SAXONY` | `WESTPHALIA`; `SAXONY`; `POMERANIA`; `BRANDENBURG`; `JUTLAND` |
| `MACARONESIA` | нет записей |
| `MACEDONIA & THRACE` | `WALLACHIA & BULGARIA`; `SERBIA & ALBANIA`; `GREECE`; `OTTOMAN CORE` |
| `MADAGASCAR` | нет записей |
| `MALACCA` | `SIAM`; `SOUTH SUMATRA` |
| `MALI` | `TIMBUKTU`; `GOLD COAST` |
| `MANCHU` | `EAST SIBERIA`; `MONGOLIA`; `FURDAN`; `KOREA` |
| `MAZOVIA & MALOPOLSKA` | `WIELKOPOLSKA`; `ROYAL HUNGARY`; `LITHUANIA`; `RED RUTHENIA` |
| `MEXICO` | `CALIFORNIA`; `MISSISSIPPI`; `CENTRAL AMERICA` |
| `MINAS GERAIS` | `AMAZONAS`; `CHARCAS`; `BAHIA`; `RIO DE JANEIRO` |
| `MISSISSIPPI` | `GREAT LAKES`; `FLORIDA`; `MEXICO` |
| `MOLDAVIA` | `TRANSYLVANIA`; `WALLACHIA & BULGARIA`; `WESTERN UKRAINE` |
| `MOLUCCAS` | нет записей |
| `MONGOLIA` | `EAST SIBERIA`; `MANCHU`; `BEIJING` |
| `MOSCOW & RYAZAN` | `WHITE RUTHENIA`; `NOVGOROD`; `CENTRAL RUSSIA`; `SARATOV` |
| `MUTAPA` | `CENTRAL AFRICA`; `KILWA`; `NATAL` |
| `NAJD` | `BASRA`; `HEJAZ`; `YEMEN`; `HORMUZ` |
| `NAPLES` | `CENTRAL ITALY` |
| `NATAL` | `MUTAPA`; `CAPE OF GOOD HOPE` |
| `NAVARRA` | `AQUITAINE`; `CASTILE`; `ARAGON` |
| `NETHERLANDS` | `WESTPHALIA`; `FLANDERS & WALLONIA` |
| `NEW ENGLAND` | `CANADA`; `VIRGINIA` |
| `NEW GRANADA` | `CENTRAL AMERICA`; `GUYANA`; `QUITO`; `AMAZONAS` |
| `NOGAI` | `VOLGA`; `TYUMEN`; `KAZAKHSTAN`; `ASTRAKHAN`; `KHIVA` |
| `NORRLAND` | `TRØNDELAG`; `SVEALAND` |
| `NORTH SAHARA` | `ALGIERS`; `TUNISIA`; `TRIPOLITANIA`; `TIMBUKTU` |
| `NORTHERN ANATOLIA` | `OTTOMAN CORE` |
| `NORTHERN MOROCCO` | `SOUTHERN MOROCCO`; `ALGIERS` |
| `NORTHUMBRIA` | `SCOTLAND`; `WALES & WESSEX`; `EAST ANGLIA` |
| `NOVGOROD` | `KARELIA`; `ESTONIA & LIVONIA`; `WHITE RUTHENIA`; `MOSCOW & RYAZAN`; `VOLOGDA` |
| `OIRAT` | `WEST SIBERIA`; `TYUMEN`; `CHAGATAI`; `EAST SIBERIA`; `XI'AN` |
| `OKHOTSK` | `EAST SIBERIA`; `FURDAN` |
| `OSTROBOTHNIA` | `FINLAND`; `POMORYE` |
| `OTTOMAN CORE` | `WALLACHIA & BULGARIA`; `MACEDONIA & THRACE`; `NORTHERN ANATOLIA`; `AYDIN`; `KARAMAN`; `RUM` |
| `PALESTINE` | `SYRIA`; `EGYPT`; `HEJAZ` |
| `PAPUA` | `VOGELKOP` |
| `PERM` | `VOLOGDA`; `CENTRAL RUSSIA`; `KAZAN`; `URAL` |
| `PERNAMBUCO` | `AMAZONAS`; `BAHIA` |
| `PERSIA` | `ARTUQID/DULKADIR`; `KURDISTAN`; `TRANSCAUCASIA`; `IRAQ` |
| `PHILIPPINES` | нет записей |
| `POMERANIA` | `LOWER SAXONY`; `BRANDENBURG`; `WIELKOPOLSKA` |
| `POMORYE` | `OSTROBOTHNIA`; `KARELIA`; `VOLOGDA` |
| `PORTUGAL` | `LEON`; `ANDALUCIA` |
| `PRUSSIA` | `WIELKOPOLSKA`; `LITHUANIA` |
| `QUITO` | `NEW GRANADA`; `CUZCO` |
| `RED RUTHENIA` | `MAZOVIA & MALOPOLSKA`; `LITHUANIA`; `WHITE RUTHENIA`; `WESTERN UKRAINE` |
| `RHINELAND` | `BURGUNDY`; `SWITZERLAND`; `FLANDERS & WALLONIA`; `WESTPHALIA`; `BAVARIA & SWABIA` |
| `RIO DE JANEIRO` | `MINAS GERAIS` |
| `ROYAL HUNGARY` | `AUSTRIA`; `BOHEMIA`; `MAZOVIA & MALOPOLSKA`; `HUNGARIAN PLAIN` |
| `RUM` | `OTTOMAN CORE`; `ARTUQID/DULKADIR`; `KURDISTAN` |
| `SAMARKAND` | `KHIVA`; `BALKH`; `KAZAKHSTAN` |
| `SARATOV` | `MOSCOW & RYAZAN`; `CENTRAL RUSSIA`; `KAZAN`; `ASTRAKHAN`; `EASTERN UKRAINE`; `CRIMEA`; `VOLGA` |
| `SAXONY` | `BOHEMIA`; `LOWER SAXONY`; `BRANDENBURG`; `BAVARIA & SWABIA` |
| `SCOTLAND` | `NORTHUMBRIA` |
| `SEINE` | `BRITTANY & NORMANDY`; `LOIRE`; `BURGUNDY`; `FLANDERS & WALLONIA` |
| `SERBIA & ALBANIA` | `HUNGARIAN PLAIN`; `CROATIA & BOSNIA`; `DALMATIA`; `MACEDONIA & THRACE` |
| `SIAM` | `CHENGDU`; `CANTON`; `MALACCA` |
| `SICILY` | нет записей |
| `SJÆLLAND & FYN` | нет записей |
| `SONGHAI` | `TIMBUKTU`; `KATSINA`; `BENIN` |
| `SOUTH SUMATRA` | `MALACCA` |
| `SOUTHERN AUSTRALIA` | `EASTERN AUSTRALIA` |
| `SOUTHERN MOROCCO` | `NORTHERN MOROCCO`; `ALGIERS`; `TIMBUKTU` |
| `SVEALAND` | `NORRLAND`; `ØSTLANDET`; `GÖTALAND & SKÅNE` |
| `SWITZERLAND` | `BURGUNDY`; `RHINELAND`; `LOMBARDY` |
| `SYRIA` | `KARAMAN`; `ARTUQID/DULKADIR`; `KURDISTAN`; `PALESTINE` |
| `TIMBUKTU` | `MALI`; `SONGHAI`; `SOUTHERN MOROCCO`; `NORTH SAHARA` |
| `TIMOR` | нет записей |
| `TIROL` | `BAVARIA & SWABIA`; `AUSTRIA`; `VENETIA` |
| `TRANSCAUCASIA` | `CAUCASUS`; `CIRCASSIA`; `ARTUQID/DULKADIR`; `KURDISTAN`; `PERSIA` |
| `TRANSYLVANIA` | `HUNGARIAN PLAIN`; `WALLACHIA & BULGARIA`; `MOLDAVIA` |
| `TRIPOLITANIA` | `NORTH SAHARA`; `CYRENAICA` |
| `TRØNDELAG` | `VESTLANDET`; `ØSTLANDET`; `NORRLAND` |
| `TUNISIA` | `ALGIERS`; `NORTH SAHARA` |
| `TYUMEN` | `URAL`; `WEST SIBERIA`; `VOLGA`; `NOGAI`; `KAZAKHSTAN`; `CHAGATAI`; `OIRAT` |
| `UPPER EGYPT` | `ETHIOPIA`; `EGYPT` |
| `URAL` | `VOLGA`; `TYUMEN`; `WEST SIBERIA`; `PERM` |
| `VENETIA` | `LOMBARDY`; `TIROL`; `CROATIA & BOSNIA`; `DALMATIA`; `CENTRAL ITALY`; `AUSTRIA` |
| `VESTLANDET` | `TRØNDELAG`; `ØSTLANDET` |
| `VIRGINIA` | `GREAT LAKES`; `CANADA`; `NEW ENGLAND` |
| `VOGELKOP` | `PAPUA` |
| `VOLGA` | `URAL`; `TYUMEN`; `NOGAI`; `KAZAN`; `SARATOV` |
| `VOLOGDA` | `POMORYE`; `NOVGOROD`; `CENTRAL RUSSIA`; `PERM` |
| `WALES & WESSEX` | `NORTHUMBRIA`; `EAST ANGLIA` |
| `WALLACHIA & BULGARIA` | `TRANSYLVANIA`; `MOLDAVIA`; `MACEDONIA & THRACE`; `OTTOMAN CORE` |
| `WEST SIBERIA` | `URAL`; `TYUMEN`; `OIRAT`; `EAST SIBERIA` |
| `WESTERN AUSTRALIA` | нет записей |
| `WESTERN UKRAINE` | `MOLDAVIA`; `RED RUTHENIA`; `WHITE RUTHENIA`; `EASTERN UKRAINE` |
| `WESTPHALIA` | `NETHERLANDS`; `FLANDERS & WALLONIA`; `RHINELAND`; `LOWER SAXONY` |
| `WHITE RUTHENIA` | `LITHUANIA`; `RED RUTHENIA`; `WESTERN UKRAINE`; `EASTERN UKRAINE`; `MOSCOW & RYAZAN`; `NOVGOROD` |
| `WIELKOPOLSKA` | `POMERANIA`; `BRANDENBURG`; `BOHEMIA`; `PRUSSIA`; `MAZOVIA & MALOPOLSKA` |
| `XI'AN` | `BEIJING`; `CHENGDU`; `CANTON`; `OIRAT`; `CHAGATAI` |
| `YEMEN` | `NAJD`; `HEJAZ` |
| `ØSTLANDET` | `VESTLANDET`; `TRØNDELAG`; `SVEALAND` |

## Сопоставление с areas.json

**Есть в adjacency.json, но нет среди областей areas.json:**

- `CORSICA & SARDINIA`
- `ROYAL HUNGARY`

**Есть среди областей areas.json, но нет в adjacency.json:**

- Нет записей.

# Служебные заметки исходного файла

Ниже — исходные английские пояснения, не новая проверка. Они могут отставать от основного графа и противоречить друг другу; пометки о завершённости не исправлялись. Для проверки самих связей используйте таблицу выше.

## Общее примечание (_note)

Area connections of the map. The corpus prints them as white lines on the board (rules/02-map-board.md:37); DEBT-MAP-1 tracks how much of the full WE/EE/DC graph is read from the boards versus still a hand-made placeholder. Replace placeholder entries with extracted ones as the E-series work continues.

## Описание источников (_verified.source)

EU4/Карта мира.jpg crops (Britain: x 1225-2825, y 0-2052; Iberia/South France/Switzerland/Lombardy: x 1000-4650, y 1400-3850; Low Countries/HRE/Alps/Balkans: x 2650-4400, y 850-3000; Scandinavia: x 2500-4500, y 0-1500; Poland/Bohemia-Hungary border: x 3600-4800, y 900-2550; Corsica/Sardinia/Sicily/Central Mediterranean: x 2900-4700, y 2800-4300; Morocco/Algiers/Tunisia/North Sahara: x 1300-4600, y 3500-4700; Balkans/Black Sea: x 4100-5900, y 1200-4000; Baltic/Russian interior and Caucasus: x 3600-6800, y 0-3100; Anatolia/Levant/Egypt (board e4): x 4500-6800, y 2700-4200; AMERICA (board e3, Distant Continents): x 400-1450, y 80-1650; AFRICA (board e3, Distant Continents): x 400-1300, y 1300-2250; INDIA & ARABIA (board e3, Distant Continents): x 400-1300, y 2220-2650; CHINA & JAPAN (board e3, Distant Continents): x 400-1230, y 2820-3730; NORTHERN & CENTRAL ASIA (board e3 inset, printed on the main board's top-right corner, not a separate card): x 5400-6850, y 0-700; OCEANIA/AUSTRALIA (board e3, Distant Continents, Far East corner): x 350-1350, y 3550-4150), cross-checked against boards/e1a-we-1444-britain.md, boards/e3-distant-continents.md, e1b-we-1444-northeast.md, e1c-we-1444-south.md, e1d-we-1444-central-italy-med.md, e1e-we-1444-north-east.md, e1f-we-1444-italy-africa-edge.md

## Общее пояснение проверки (_verified.note)

Land (white-line) adjacency read directly off the printed board crops. Ireland is an island with no land neighbour (its connections are by Sea Zone, DEBT-PORT-1's own open question, not this one). Sea Zone edges are intentionally left out of this file for now — a Port's facing Sea Zone is a separate, still-open question (DEBT-PORT-1). The old hand-made placeholder (Iberia/France, 8 areas) has been replaced wholesale: it misspelled NAVARRA as 'NAVARRE', wrongly linked CASTILE directly to AQUITAINE (Navarra sits between them — they only share a single coastal point, not a line, so they are NOT adjacent), and mixed three Sea Zones into what should be a land-only graph. Köln's province sits visually inside WESTPHALIA's colour on the board crop, though areas.json lists it under both WESTPHALIA and RHINELAND (a pre-existing transcription duplicate, not an adjacency question — noted, not fixed here). rules/02-map-board.md's own legend (item 5) confirms the black-triangle pattern used around Norway/Sweden and Switzerland/Tirol is simply the 'Mountain border' convention (crossing one costs extra Military Power per 05-basic-actions.md's Castile→Andalucia example) — it is still ordinary Area adjacency, not a special HRE-boundary marking as an earlier e1b-board note had guessed; that earlier open flag is resolved by this. SJÆLLAND & FYN is an island with no land neighbour, like Ireland — its København/Slesvig cluster is fully surrounded by water on this crop. SICILY and CORSICA & SARDINIA are likewise islands with no land neighbour; MACARONESIA (Madeira, Canarias) is two separate Atlantic island groups, also landless on this graph. CORSICA & SARDINIA is a printed Area name on the crop but — like ROYAL HUNGARY — has no row at all in areas.json; recorded as a stub for the same reason. Also noted in passing (not fixed here, a transcription gap like Picardie/Artois): Oran and Mitidja are printed provinces next to Tlemcen on the Algiers/Tunisia crop, but areas.json's ALGIERS entry lists only Tlemcen.

## Перечень областей из _verified.areas

Сохранён исходный список и порядок. Отсутствие области в этом перечне само по себе не означает, что её связи не проверяли: ниже есть отдельные заметки.

- `SCOTLAND`
- `IRELAND`
- `NORTHUMBRIA`
- `WALES & WESSEX`
- `EAST ANGLIA`
- `PORTUGAL`
- `LEON`
- `CASTILE`
- `ANDALUCIA`
- `NAVARRA`
- `ARAGON`
- `AQUITAINE`
- `LOIRE`
- `BURGUNDY`
- `LANGUEDOC`
- `SWITZERLAND`
- `LOMBARDY`
- `NETHERLANDS`
- `FLANDERS & WALLONIA`
- `WESTPHALIA`
- `BAVARIA & SWABIA`
- `TIROL`
- `AUSTRIA`
- `BOHEMIA`
- `TRØNDELAG`
- `VESTLANDET`
- `ØSTLANDET`
- `NORRLAND`
- `SVEALAND`
- `GÖTALAND & SKÅNE`
- `JUTLAND`
- `SJÆLLAND & FYN`
- `WIELKOPOLSKA`
- `SICILY`
- `MACARONESIA`
- `NORTHERN MOROCCO`
- `SOUTHERN MOROCCO`
- `ALGIERS`
- `TUNISIA`
- `NORTH SAHARA`
- `TRIPOLITANIA`
- `MOLDAVIA`
- `WALLACHIA & BULGARIA`
- `MACEDONIA & THRACE`
- `SERBIA & ALBANIA`
- `GREECE`
- `WESTERN UKRAINE`
- `RED RUTHENIA`
- `WHITE RUTHENIA`
- `OSTROBOTHNIA`
- `FINLAND`
- `KARELIA`
- `POMORYE`
- `ESTONIA & LIVONIA`
- `NOVGOROD`
- `VOLOGDA`
- `PERM`
- `CENTRAL RUSSIA`
- `KAZAN`
- `SARATOV`
- `ASTRAKHAN`
- `CRIMEA`
- `CIRCASSIA`
- `CAUCASUS`
- `TRANSCAUCASIA`
- `NORTHERN ANATOLIA`
- `AYDIN`
- `RUM`
- `KARAMAN`
- `ARTUQID/DULKADIR`
- `KURDISTAN`
- `PERSIA`
- `IRAQ`
- `SYRIA`
- `PALESTINE`
- `EGYPT`
- `CYPRUS`
- `AEGEAN ARCHIPELAGO`

## Пообластные заметки (_verified.partial)

Название поля `partial` сохранено как в JSON; текст внутри может описывать и завершённую проверку.

### SEINE

its BRITTANY & NORMANDY, LOIRE, BURGUNDY and FLANDERS & WALLONIA edges are all confirmed; no further edges expected. Picardie and Artois are printed provinces that sit inside SEINE's colour field on the crop (confirmed by a clean border line separating them from BRITTANY & NORMANDY's Caux/Normandie to their west, and by a direct Champagne-Luxembourg border line further south) — but areas.json has no Area entry for either province at all, the same transcription gap as Oran/Mitidja under ALGIERS; noted, not fixed here.

### BRITTANY & NORMANDY

its SEINE, LOIRE and AQUITAINE edges are confirmed and complete; its northern tip (Caux/Normandie) is bounded by the English Channel coast and SEINE, not FLANDERS & WALLONIA — see SEINE's note on Picardie/Artois. No further edges expected.

### RHINELAND

its BURGUNDY/SWITZERLAND edge (Sundgau), FLANDERS & WALLONIA edge (Luxembourg-Trier), WESTPHALIA edge (Frankfurt/Köln) and BAVARIA & SWABIA edge (Pfalz-Nürnberg) are confirmed and complete; it does not reach SAXONY further north — Bavaria & Swabia's Nürnberg sits between Rhineland's Frankfurt and Saxony's Leipzig on the crop. No further edges expected.

### VENETIA

its LOMBARDY, TIROL, CROATIA & BOSNIA, DALMATIA, CENTRAL ITALY and AUSTRIA edges are confirmed and complete (the AUSTRIA edge, Krain facing Steiermark, was the 'further east/north' question from an earlier reading); it does not reach ROYAL HUNGARY — Austria and Croatia & Bosnia's Zagreb fill the gap between them. No further edges expected.

### CENTRAL ITALY

its LOMBARDY, VENETIA and NAPLES edges are confirmed and complete — the crop shows it as a peninsula-wide block (Firenze/Pisa/Siena/Ferrara/Ancona/Roma) ringed by the Tyrrhenian/Ligurian coast to the west, the Adriatic to the east, and the Central Mediterranean to the south, bordering only Lombardy (Parma/Mantova), Venetia (Ferrara-Venezia) and Naples (Roma-Napoli) on land. No further edges expected.

### BAVARIA & SWABIA

its RHINELAND, TIROL, BOHEMIA, AUSTRIA and SAXONY edges are all confirmed and complete — the AUSTRIA edge (Salzburg facing Steiermark) is a dashed mountain-border pattern, and the SAXONY edge (Nürnberg facing Leipzig) is a plain border, resolving an earlier open question. It does not reach SWITZERLAND. No further edges expected.

### TIROL

its BAVARIA & SWABIA, AUSTRIA and VENETIA edges are confirmed; SWITZERLAND is deliberately not claimed (same unresolved corner as above).

### AUSTRIA

its TIROL, BOHEMIA, ROYAL HUNGARY, CROATIA & BOSNIA, VENETIA and BAVARIA & SWABIA edges are confirmed and complete; it does not reach HUNGARIAN PLAIN directly — ROYAL HUNGARY's Pozsony sits between Wien and the Hungarian Plain on the crop. No further edges expected.

### BOHEMIA

its BAVARIA & SWABIA, AUSTRIA, SAXONY, WIELKOPOLSKA and ROYAL HUNGARY edges are confirmed (Olomouc borders Pozsony/Royal Hungary directly); no further edges expected.

### SAXONY

its BOHEMIA, LOWER SAXONY, BRANDENBURG and BAVARIA & SWABIA edges are confirmed and complete — the western edge is BAVARIA & SWABIA (Leipzig facing Nürnberg), not RHINELAND, resolving an earlier open question. No further edges expected.

### LOWER SAXONY

its WESTPHALIA, SAXONY, POMERANIA, BRANDENBURG and JUTLAND edges are confirmed; no further edges expected (it is bounded by sea to the north).

### BRANDENBURG

its SAXONY, LOWER SAXONY, POMERANIA and WIELKOPOLSKA edges are confirmed; no further edges expected.

### POMERANIA

its LOWER SAXONY, BRANDENBURG and WIELKOPOLSKA edges are confirmed and complete — Stettin faces Danzig (Wielkopolska) directly along the coast, and PRUSSIA (Königsberg/Marienburg) sits further east beyond Wielkopolska with no direct land link to Pomerania. No further edges expected.

### CROATIA & BOSNIA

its VENETIA, AUSTRIA, DALMATIA, HUNGARIAN PLAIN and SERBIA & ALBANIA edges are all now confirmed; no further edges expected.

### DALMATIA

its CROATIA & BOSNIA, VENETIA and SERBIA & ALBANIA (near Ragusa) edges are confirmed; no further edges expected.

### NAPLES

its CENTRAL ITALY edge is confirmed as its only land edge — the Corsica/Sardinia/Sicily/Central Mediterranean crop shows Naples as a peninsula ringed by sea on every other side, with SICILY a separate island with no land connection to it; no further edges expected.

### ROYAL HUNGARY

its AUSTRIA, BOHEMIA, MAZOVIA & MALOPOLSKA and HUNGARIAN PLAIN edges are confirmed. Its own Area is not in areas.json at all — unlike Picardie/Artois this is a named Area used throughout the corpus (bot-targeting-*.md charts reference 'Realm in Royal Hungary' repeatedly, and its Sopron/Pozsony/Szepes provinces are visible on the board crop), so the name is trustworthy, but e2-ee-1444.md's own table transcription (areas.json) is missing the row — a gap for a future DEBT, not this one.

### NORRLAND

its TRØNDELAG and SVEALAND edges are confirmed and complete — the wider crop shows Norrland's entire eastern coast facing the Gulf of Bothnia (sea), with OSTROBOTHNIA and FINLAND on the far shore and no land bridge between them; the dashed line at its northern tip is the printed board edge, not a land connection. No further edges expected.

### GÖTALAND & SKÅNE

only its SVEALAND edge is confirmed; it is a peninsula tip otherwise ringed by Sea Zones on this crop, so it may simply have no further land edges, but that is not yet certain without reading the full board.

### PRUSSIA

this is an e2 (Eastern Europe) Area (Königsberg, Marienburg) read incidentally while confirming WIELKOPOLSKA's border — its WIELKOPOLSKA and LITHUANIA edges are confirmed and complete. A closer crop resolves the Estonia & Livonia question: Goldingen sits on its own peninsula across a Baltic Sea strait from Königsberg, with a clear coastline (not a land border line) separating them, and the purple Estonia & Livonia/Lithuania colour field's land border with Prussia's brown field runs well east of Goldingen, near Žemaitija — so PRUSSIA does not reach ESTONIA & LIVONIA by land. Like Trøndelag/Østlandet, no border line at all is drawn between Königsberg/Marienburg (Prussia) and Danzig/Kulm (Wielkopolska) — they are treated as directly adjacent on the same reasoning. No further edges expected.

### MAZOVIA & MALOPOLSKA

an e2 Area read incidentally; its WIELKOPOLSKA, ROYAL HUNGARY (a mountain border, Carpathians), LITHUANIA and RED RUTHENIA edges are confirmed; no further edges expected.

### HUNGARIAN PLAIN

an e2 Area read incidentally; its ROYAL HUNGARY, TRANSYLVANIA (a mountain border), CROATIA & BOSNIA and SERBIA & ALBANIA edges are confirmed; no further edges expected.

### LITHUANIA

an e2 Area read incidentally; its PRUSSIA, MAZOVIA & MALOPOLSKA, RED RUTHENIA, WHITE RUTHENIA and ESTONIA & LIVONIA edges are all confirmed; no further edges expected.

### TRANSYLVANIA

an e2 Area read incidentally; its HUNGARIAN PLAIN, WALLACHIA & BULGARIA and MOLDAVIA edges (the latter two also mountain borders) are confirmed; no further edges expected.

### TUNISIA

its ALGIERS and NORTH SAHARA edges are confirmed; whether it also touches TRIPOLITANIA directly along the coast (bypassing North Sahara) is ambiguous on this crop and not claimed.

### NORTH SAHARA

its TUNISIA, ALGIERS and TRIPOLITANIA edges are confirmed; it is printed as part of the 'impassable deserts' band (rules/02-map-board.md Map Oddities), but unlike the unnamed desert Areas it does have its own name/Area entry, so ordinary adjacency is recorded for it. It also gains TIMBUKTU, confirmed from the other side — board e3's AFRICA crop prints a 'To North Sahara' arrow from Timbuktu. No further edges expected.

### TRIPOLITANIA

its NORTH SAHARA edge is confirmed; its CYRENAICA edge crosses from board e1d onto board e4 (Middle East/Africa) with no break in the printed coastline or any 'overland connection' arrow — read as ordinary adjacency, not the distant-connection convention from rules/02-map-board.md (Overland connections to other maps are each explicitly named with an arrow). That arrow convention is instead seen on TIMBUKTU's own crop (board e3, AFRICA), which prints 'To Southern Morocco' and 'To North Sahara' pointing back at this board — corrected here from an earlier note that misplaced those arrows near Tunisia.

### ALGIERS

its NORTHERN MOROCCO, SOUTHERN MOROCCO, TUNISIA and NORTH SAHARA edges are confirmed; areas.json's ALGIERS row lists only Tlemcen as a province, but Oran and Mitidja are also printed inside its coloured region on the crop — a transcription gap, not an adjacency question.

### SOUTHERN MOROCCO

its NORTHERN MOROCCO and ALGIERS edges are confirmed; it also gains TIMBUKTU, confirmed from the other side — board e3's AFRICA crop prints a 'To Southern Morocco' arrow from Timbuktu with no other candidate Area along that line. No further edges expected.

### WALLACHIA & BULGARIA

its TRANSYLVANIA, MOLDAVIA, MACEDONIA & THRACE and OTTOMAN CORE (via Edirne) edges are confirmed; no further edges expected.

### MACEDONIA & THRACE

its WALLACHIA & BULGARIA, SERBIA & ALBANIA, GREECE and OTTOMAN CORE edges are confirmed; no further edges expected.

### SERBIA & ALBANIA

its HUNGARIAN PLAIN, CROATIA & BOSNIA, DALMATIA and MACEDONIA & THRACE edges are confirmed; no further edges expected.

### GREECE

its only land edge, MACEDONIA & THRACE, is confirmed — Yanya/Athína/Morea are otherwise a sea-bound peninsula on this crop; no further edges expected.

### MOLDAVIA

its TRANSYLVANIA, WALLACHIA & BULGARIA and WESTERN UKRAINE edges are confirmed; no further edges expected.

### WESTERN UKRAINE

its MOLDAVIA, RED RUTHENIA, WHITE RUTHENIA and EASTERN UKRAINE edges are confirmed; no further edges expected.

### RED RUTHENIA

its MAZOVIA & MALOPOLSKA, LITHUANIA, WHITE RUTHENIA and WESTERN UKRAINE edges are confirmed; no further edges expected.

### WHITE RUTHENIA

its LITHUANIA, RED RUTHENIA, WESTERN UKRAINE, EASTERN UKRAINE, MOSCOW & RYAZAN and NOVGOROD edges are confirmed; no further edges expected.

### OTTOMAN CORE

its WALLACHIA & BULGARIA, MACEDONIA & THRACE, NORTHERN ANATOLIA, AYDIN, KARAMAN and RUM edges are all confirmed; no further edges expected. NORTHERN ANATOLIA and AYDIN share OTTOMAN CORE's green colour field on the crop with no internal white border line visible between the three labels — their mutual adjacency is inferred from touching position, the same undivided-landmass reading used for Pomorye/Karelia/Novgorod in e2.

### EASTERN UKRAINE

its WESTERN UKRAINE, WHITE RUTHENIA, CRIMEA and SARATOV edges are confirmed; no further edges expected.

### MOSCOW & RYAZAN

its WHITE RUTHENIA, NOVGOROD, CENTRAL RUSSIA and SARATOV edges are confirmed; no further edges expected.

### CRIMEA

its EASTERN UKRAINE, SARATOV and CIRCASSIA edges are confirmed; no further edges expected.

### OSTROBOTHNIA

its FINLAND and POMORYE edges are confirmed; its only other border is the Gulf of Bothnia coastline, so no further land edges are expected.

### FINLAND

its OSTROBOTHNIA and KARELIA edges are confirmed; otherwise ringed by the Baltic Sea/Gulf of Bothnia (not land-adjacent to ESTONIA & LIVONIA across the Gulf of Finland) — no further edges expected.

### POMORYE

its OSTROBOTHNIA, KARELIA and VOLOGDA edges are confirmed; POMORYE, KARELIA and NOVGOROD are drawn on the crop as one continuous undivided colour field with no internal white border line between their three labels — their mutual adjacency (Pomorye-Karelia, Karelia-Novgorod) is inferred from north-to-south label position on that shared landmass, not from a drawn line, and is noted here rather than hidden. No further edges expected beyond the Arctic coastline.

### KARELIA

its FINLAND, POMORYE and NOVGOROD edges are confirmed, with the same undivided-landmass caveat as POMORYE's note (no internal line separates the three Areas). It is not drawn as separately touching VOLOGDA. No further edges expected.

### NOVGOROD

its KARELIA, ESTONIA & LIVONIA, WHITE RUTHENIA, MOSCOW & RYAZAN and VOLOGDA edges are confirmed; no further edges expected.

### ESTONIA & LIVONIA

its LITHUANIA and NOVGOROD edges are confirmed; otherwise a Baltic coastline peninsula (Reval/Riga) with no further land edges expected.

### VOLOGDA

its POMORYE, NOVGOROD, CENTRAL RUSSIA and PERM edges are confirmed; no further edges expected.

### PERM

its VOLOGDA, CENTRAL RUSSIA and KAZAN edges are confirmed; it also carries a printed 'To Ural' connector toward the Northern & Central Asia inset (a Distant Continents board, e3) — left for a dedicated e3 pass rather than claimed here. No further e2 land edges expected.

### CENTRAL RUSSIA

its VOLOGDA, PERM, MOSCOW & RYAZAN, KAZAN and SARATOV edges are confirmed; no further edges expected.

### KAZAN

its PERM, CENTRAL RUSSIA and SARATOV edges are confirmed; it also carries a printed 'To Volga' connector toward the Northern & Central Asia inset (e3, Distant Continents) — left for a dedicated e3 pass. No further e2 land edges expected.

### SARATOV

its MOSCOW & RYAZAN, CENTRAL RUSSIA, KAZAN, ASTRAKHAN, EASTERN UKRAINE and CRIMEA edges are confirmed; no further edges expected.

### ASTRAKHAN

its SARATOV, CIRCASSIA and CAUCASUS edges are confirmed; it also carries a printed 'To Nogai' connector toward the Northern & Central Asia inset (e3, Distant Continents) — left for a dedicated e3 pass. No further e2 land edges expected.

### CIRCASSIA

its CRIMEA, ASTRAKHAN, CAUCASUS and TRANSCAUCASIA edges are all confirmed and complete — a closer crop resolves the earlier ambiguity: CIRCASSIA's territory includes Imereti and Guria, and the dashed mountain-border line that separates Caucasus (Terek/Shirvan) from Transcaucasia (Tbilisi/Yerevan) continues down between Guria and Tbilisi, confirming a direct CIRCASSIA-TRANSCAUCASIA edge there. No further edges expected.

### CAUCASUS

its ASTRAKHAN, CIRCASSIA and TRANSCAUCASIA edges are confirmed; no further edges expected.

### TRANSCAUCASIA

its CAUCASUS, CIRCASSIA, ARTUQID/DULKADIR, KURDISTAN and PERSIA edges are all confirmed and complete (the CIRCASSIA edge at Guria and the three southern ones are the same dashed mountain-border pattern, board e4). No further edges expected.

### NORTHERN ANATOLIA

its only edge, OTTOMAN CORE, is confirmed — see OTTOMAN CORE's note on the shared undivided-landmass colour field. No further edges expected.

### AYDIN

its OTTOMAN CORE and KARAMAN edges are confirmed (the latter a dashed mountain-border pattern); it is otherwise an Aegean/Mediterranean peninsula. No further edges expected.

### RUM

its OTTOMAN CORE edge is confirmed (a plain border, Amasya/Sivas facing Trebizond); its ARTUQID/DULKADIR and KURDISTAN edge (a dashed mountain-border pattern starting right at Trebizond) is confirmed but those two Areas' own internal split is itself unclear — see ARTUQID/DULKADIR's note. No further edges expected.

### KARAMAN

its AYDIN, OTTOMAN CORE, ARTUQID/DULKADIR, KURDISTAN and SYRIA edges are confirmed (the Aydın/Ottoman Core/Kurdistan-cluster ones are all dashed mountain-border patterns, Adana/Urfa corner); no further edges expected.

### ARTUQID/DULKADIR

areas.json's province lists for ARTUQID/DULKADIR (Erzurum, Mush, Urfa) and KURDISTAN (Bitlis, Urfa, Mush) overlap on Urfa and Mush — a transcription duplicate like Köln's Westphalia/Rhineland double-listing, noted not fixed. The crop draws both as one continuous undivided colour field with no internal border line, so this entry's RUM, TRANSCAUCASIA, PERSIA, IRAQ, SYRIA and KARAMAN edges are read off that combined region and duplicated onto KURDISTAN's entry rather than guessed apart; the KURDISTAN-ARTUQID/DULKADIR edge itself is inferred from the same undivided-landmass convention. No further edges expected.

### KURDISTAN

see ARTUQID/DULKADIR's note — the two Areas' province lists overlap (Urfa, Mush) and share one undivided colour field on the crop with no internal border line, so the same external edge set (RUM, ARTUQID/DULKADIR, TRANSCAUCASIA, PERSIA, IRAQ, SYRIA, KARAMAN) is recorded for both rather than guessed apart. No further edges expected.

### PERSIA

its ARTUQID/DULKADIR, KURDISTAN, TRANSCAUCASIA and IRAQ edges are all confirmed and complete (Tabriz facing Bitlis/Yerevan and, directly south, Kirkuk) — a closer crop shows Tabriz's colour field bordering Iraq's Mosul/Kirkuk field along a plain border line with no third area between them. It also carries a printed 'To Isfahan' connector toward board e3 (Distant Continents) — left for a dedicated e3 pass. No further e4 land edges expected.

### IRAQ

its ARTUQID/DULKADIR, KURDISTAN and PERSIA edges are all confirmed and complete (Mosul facing Bitlis/Urfa; Kirkuk facing Tabriz directly, resolving an earlier open question). It also gains BASRA, confirmed from the other side — board e3's INDIA & ARABIA crop prints a matching 'To Iraq' arrow from Basra; the board's separately-printed 'To Isfahan' connector near Iraq does not have a reciprocal 'To Iraq'/'To Persia' arrow anywhere on Isfahan's own crop (Isfahan instead prints an unmatched 'To Armenia' arrow) — left open, not resolved by this pass. No further e4 land edges expected.

### SYRIA

its KARAMAN, ARTUQID/DULKADIR-and-KURDISTAN and PALESTINE edges are confirmed; no further edges expected.

### PALESTINE

its SYRIA and EGYPT edges are confirmed (EGYPT's edge is the undivided-landmass convention, no internal line between Gazzah and Dumyat). It also gains HEJAZ, not NAJD as an earlier pass's note guessed from this board's printed 'To Najd' connector alone — board e3's INDIA & ARABIA crop shows the reciprocal arrow is printed on Hejaz ('To Palestine'), with no matching line reaching Najd at all; the 'To Najd' label was this board's own (apparently loose) name for the same crossing. No further e4 land edges expected.

### EGYPT

its CYRENAICA and PALESTINE edges are confirmed; its printed 'To Upper Egypt' connector toward board e3 (Distant Continents) is now confirmed from the other side too — board e3's AFRICA crop prints a matching 'To Egypt' arrow from Upper Egypt. No further edges expected.

### CYRENAICA

its TRIPOLITANIA and EGYPT edges are both confirmed (a clean coastline border, no gap or overland-connection arrow); no further edges expected.

### CYPRUS

an island with no land neighbour, like Ireland/Sicily/Corsica & Sardinia.

### AEGEAN ARCHIPELAGO

Naxos, Rhodes and Creta are three scattered Aegean/Eastern Mediterranean islands with no land neighbour, like Cyprus.

### MEXICO

start of e3 (Distant Continents, AMERICA board). Unlike the Main Map boards, DC Areas mix printed shield Provinces (e.g. Mexico) with numbered-circle Territories (colonised later on a matching Exploration die roll, rules/05-basic-actions.md:70/79); both kinds share the same white-line adjacency convention (02-map-board.md:37). Its CALIFORNIA, MISSISSIPPI and CENTRAL AMERICA edges are confirmed and complete; no further edges expected.

### CENTRAL AMERICA

its MEXICO and NEW GRANADA edges are confirmed and complete; no further edges expected.

### QUITO

its NEW GRANADA and CUZCO edges are confirmed and complete; no further edges expected.

### CUZCO

its QUITO and CHARCAS edges are confirmed and complete; no further edges expected.

### CHARCAS

its CUZCO, MINAS GERAIS, CHILE and LA PLATA edges are confirmed and complete; no further edges expected.

### CHILE

its CHARCAS and LA PLATA edges are confirmed and complete; no further edges expected.

### HUDSON BAY

a Territory (circle '3'); its GREAT PLAINS, GREAT LAKES and CANADA edges are confirmed and complete; no further edges expected.

### CANADA

a Territory (circle '2'); its HUDSON BAY, VIRGINIA and NEW ENGLAND edges are confirmed and complete; no further edges expected.

### GREAT PLAINS

a Territory (circle '2'); its HUDSON BAY, GREAT LAKES and CALIFORNIA edges are confirmed and complete; no further edges expected.

### GREAT LAKES

a Territory (circle '2'); its HUDSON BAY, GREAT PLAINS, VIRGINIA and MISSISSIPPI edges are confirmed and complete; no further edges expected.

### VIRGINIA

a Territory (circle '1'); its GREAT LAKES, CANADA and NEW ENGLAND edges are confirmed and complete; no further edges expected.

### NEW ENGLAND

a Territory (circle '1'); its CANADA and VIRGINIA edges are confirmed and complete; no further edges expected.

### CALIFORNIA

a Territory (circle '2'); its GREAT PLAINS and MEXICO edges are confirmed and complete; no further edges expected.

### MISSISSIPPI

a Territory (circle '2'); its GREAT LAKES, FLORIDA and MEXICO edges are confirmed and complete (the printed line runs to Mexico directly, not to Central America); no further edges expected.

### FLORIDA

a Territory (circle '2'); its MISSISSIPPI and ANTILLES edges are confirmed and complete; no further edges expected.

### ANTILLES

a Territory (circle '1', a Caribbean island chain); its only edge, FLORIDA, is confirmed by a printed white line crossing the strait — the board draws Territory/Province adjacency as lines regardless of the intervening water, unlike the Main Map's sea-zone convention; no further edges expected.

### NEW GRANADA

a Territory (circle '2'); its CENTRAL AMERICA, GUYANA, QUITO and AMAZONAS edges are confirmed and complete; no further edges expected.

### GUYANA

a Territory (circle '2'); its NEW GRANADA and AMAZONAS edges are confirmed and complete; no further edges expected.

### AMAZONAS

a Territory (circle '3'); its NEW GRANADA, GUYANA, MINAS GERAIS and PERNAMBUCO edges are confirmed and complete — it is a four-way inland hub with two separate printed lines running east (to Pernambuco) and south-east (to Minas Gerais), confirmed on a tight crop so as not to merge them into one. No further edges expected.

### PERNAMBUCO

a Territory (circle '1'); its AMAZONAS and BAHIA edges are confirmed and complete; no further edges expected.

### BAHIA

a Territory (circle '1'); its MINAS GERAIS and PERNAMBUCO edges are confirmed and complete; no further edges expected.

### MINAS GERAIS

a Territory (circle '3'); its AMAZONAS, CHARCAS, BAHIA and RIO DE JANEIRO edges are confirmed and complete — a tight crop confirms the line to Bahia is direct and separate from Pernambuco's own Bahia line (Minas Gerais does not also reach Pernambuco directly). No further edges expected.

### RIO DE JANEIRO

a Territory (circle '2'); its only edge, MINAS GERAIS, is confirmed — it does not also reach LA PLATA directly (La Plata's only edges are Charcas and Chile). No further edges expected.

### LA PLATA

a Territory (circle '2'); its CHARCAS and CHILE edges are confirmed and complete; no further edges expected.

### TIMBUKTU

board e3's AFRICA board (crop x 400-900, y 1300-1800). Its MALI and SONGHAI edges are confirmed, plus two printed overland-connector arrows (02-map-board.md's explicitly-named-arrow convention) to SOUTHERN MOROCCO and NORTH SAHARA on board e1f/e4 — both now recorded as ordinary edges and cross-referenced from those Areas' own notes. No further edges expected.

### SONGHAI

its TIMBUKTU, KATSINA and BENIN edges are confirmed and complete; it is not also directly adjacent to GOLD COAST (Benin sits between them). No further edges expected.

### MALI

its TIMBUKTU and GOLD COAST edges are confirmed and complete; no further edges expected.

### KATSINA

its only edge, SONGHAI, is confirmed; no further edges expected.

### BENIN

its SONGHAI and GOLD COAST edges are confirmed and complete; a tight crop confirms it does NOT reach KONGO directly — there is a clear gap with no printed line along that stretch of coast. No further edges expected.

### UPPER EGYPT

its ETHIOPIA edge is confirmed, plus a printed 'To Egypt' overland-connector arrow toward board e4 (Main Map) — now recorded as an ordinary edge and cross-referenced from EGYPT's own note. No further edges expected.

### ETHIOPIA

its UPPER EGYPT, ADAL, AJUURAAN and CENTRAL AFRICA edges are confirmed and complete — a four-way hub with separate lines to Adal and Ajuuraan (not merged into one). No further edges expected.

### ADAL

its ETHIOPIA and AJUURAAN edges are confirmed and complete; no further edges expected.

### AJUURAAN

its ETHIOPIA, ADAL and KILWA edges are confirmed and complete; no further edges expected.

### CENTRAL AFRICA

its ETHIOPIA, KILWA and MUTAPA edges are confirmed and complete; a tight crop confirms it does NOT reach KONGO directly — there is a clear gap with no printed line between them, the same pattern as Benin/Kongo. No further edges expected.

### KONGO

its only edge, ANGOLA, is confirmed — a tight crop shows no printed line connecting it to either BENIN (north) or CENTRAL AFRICA (east), leaving this Kongo-Angola pair an isolated two-node chain on this graph (any further reach is presumably by Sea Zone only, DEBT-PORT-1's question, not this one). No further edges expected.

### KILWA

its AJUURAAN, CENTRAL AFRICA and MUTAPA edges are confirmed and complete; no further edges expected.

### MUTAPA

its CENTRAL AFRICA, KILWA and NATAL edges are confirmed and complete; no further edges expected.

### MADAGASCAR

an island with no land neighbour, like Ireland/Sicily/Cyprus.

### GOLD COAST

a Territory (circle '2'); its MALI and BENIN edges are confirmed and complete; no further edges expected.

### ANGOLA

a Territory (circle '1'); its only edge, KONGO, is confirmed — a tight crop confirms no printed line runs further south along the coast to CAPE OF GOOD HOPE. No further edges expected.

### CAPE OF GOOD HOPE

a Territory (circle '2'); its only edge, NATAL, is confirmed — it does not reach ANGOLA (see ANGOLA's note). No further edges expected.

### NATAL

a Territory (circle '2'); its MUTAPA and CAPE OF GOOD HOPE edges are confirmed and complete; no further edges expected.

### KHIVA

board e3's INDIA & ARABIA board (crop x 400-1300, y 2220-2650). Its SAMARKAND and HERAT edges are confirmed and complete; it prints a 'To Nogai' arrow, now reciprocated by NOGAI's own 'To Khiva' arrow from the Northern & Central Asia inset pass — recorded as an ordinary edge. That arrow does NOT also mean an Isfahan edge: a tight crop confirms no line runs between Khiva and Isfahan despite their close printed position (they only share a coastline, not a connecting line). No further edges expected.

### SAMARKAND

its KHIVA and BALKH edges are confirmed and complete; it also prints 'To Kazakhstan' and 'To Chagatai' arrows. The Northern & Central Asia inset pass confirms KAZAKHSTAN is a genuine area (newly added to areas.json, 196th area — see KAZAKHSTAN's note) with a matching 'To Samarkand' arrow, now recorded as an ordinary edge. The 'To Chagatai' arrow, however, has no matching reciprocal on Chagatai's own shield (which only prints a separate shared 'To Xi'an' arrow with Oirat) — left open/unresolved like ISFAHAN's 'To Armenia'. No further land edges expected.

### ISFAHAN

its BASRA and FARS edges are confirmed and complete; it also prints a 'To Armenia' arrow with no matching 'To Isfahan'/'To Persia' reciprocal line found on either TRANSCAUCASIA's or PERSIA's own e4 crops (PERSIA's crop prints 'To Isfahan' instead, not reciprocated here) — left open/unresolved rather than guessed, unlike the matching pairs confirmed elsewhere this pass (Timbuktu, Upper Egypt, Basra, Hejaz).

### HERAT

its KHIVA, BALKH, FARS and BALUCHISTAN edges are confirmed and complete — a tight crop resolves that it does NOT also reach ISFAHAN directly (no line, despite Isfahan's own crop suggesting an apparent nearby line that turned out to be the separate Khiva-Herat edge). No further edges expected.

### BALKH

its HERAT, SAMARKAND, DELHI and BALUCHISTAN edges are confirmed and complete — a tight crop confirms Herat-Balkh-Baluchistan forms a closed triangle (all three pairwise edges printed), the same hub pattern seen in e3's AFRICA board (Ethiopia-Adal-Ajuuraan). No further edges expected.

### BASRA

its ISFAHAN and NAJD edges are confirmed and complete; it also gains IRAQ via a printed 'To Iraq' arrow matched exactly by IRAQ's own 'To Basra' arrow on board e4 (Middle East/Africa) — recorded as an ordinary edge per the established cross-board-arrow convention. No further edges expected.

### FARS

its ISFAHAN, HERAT and HORMUZ edges are confirmed and complete — forms a closed Isfahan-Herat-Fars triangle alongside the Isfahan-Fars and Herat-Fars lines. No further edges expected.

### BALUCHISTAN

its HERAT, BALKH and GUJARAT edges are confirmed and complete; a tight crop confirms it does NOT reach HORMUZ directly despite their close printed position — a visible sea/strait gap with an anchor icon separates them, no land line. No further edges expected.

### DELHI

its BALKH, GUJARAT and DOAB edges are confirmed and complete; no further edges expected.

### NAJD

its BASRA, HEJAZ, YEMEN and HORMUZ edges are confirmed and complete (the Hormuz line crosses below Fars, a long diagonal but unambiguous on a tight crop); no further edges expected.

### HEJAZ

its NAJD and YEMEN edges are confirmed and complete; it also gains PALESTINE via a printed 'To Palestine' arrow — this corrects an earlier (e4-pass) note that attributed Palestine's matching connector to NAJD instead, based on PALESTINE's own 'To Najd' label alone without an e3-side crop; the e3 crop shows the line actually lands on Hejaz, not Najd. No further edges expected.

### HORMUZ

its FARS and NAJD edges are confirmed and complete; it does not reach BALUCHISTAN or GUJARAT directly (see BALUCHISTAN's note) — any further reach is Sea Zone only (DEBT-PORT-1's question, not this one). No further edges expected.

### GUJARAT

its BALUCHISTAN, DELHI and GOA edges are confirmed and complete; no further edges expected.

### DOAB

its DELHI, DECCAN and BENGAL edges are confirmed and complete; no further edges expected.

### DECCAN

its DOAB, GOA and COROMANDEL edges are confirmed and complete; no further edges expected.

### BENGAL

its DOAB edge is confirmed; its printed 'To Burma' connector is now resolved by the CHINA & JAPAN board's pass — a tight crop there traces the matching arrow directly to BURMA's own shield, so BURMA is now recorded as an ordinary second edge. No further edges expected.

### GOA

its GUJARAT, DECCAN and COROMANDEL edges are confirmed and complete; no further edges expected.

### COROMANDEL

its DECCAN and GOA edges are confirmed and complete; no further edges expected.

### YEMEN

its NAJD and HEJAZ edges are confirmed and complete; no further edges expected.

### BEIJING

board e3's CHINA & JAPAN board (crop x 400-1230, y 2820-3730). Its XI'AN and HANGZHOU edges are confirmed and complete; it also prints a 'To Mongolia' arrow, now reciprocated by MONGOLIA's own 'To Beijing' arrow from the Northern & Central Asia inset pass — recorded as an ordinary edge. It does NOT reach KOREA directly — a tight crop shows a clear sea gap (anchor icon only) between them, no printed line. No further land edges expected.

### XI'AN

the hub of the five Ming shields; its BEIJING, CHENGDU and CANTON edges are all confirmed and complete on a tight crop (it does NOT also reach HANGZHOU directly — no line, despite the close printed position). It also prints two separate overland arrows, 'To Oirat' and 'To Chagatai', both now reciprocated by OIRAT's and CHAGATAI's own arrows of the same name from the Northern & Central Asia inset pass (the two converge on a single printed 'To Xi'an' label on that side) — recorded as ordinary edges. This is a different arrow from SAMARKAND's own separate 'To Chagatai' (India & Arabia pass), which remains unmatched (see SAMARKAND's and CHAGATAI's notes). No further land edges expected.

### CHENGDU

its XI'AN, CANTON, BURMA and SIAM edges are confirmed and complete — a four-way hub (mirroring CANTON's own hub pattern); a tight crop resolves that the 'To Bengal' arrow printed in this cluster originates from BURMA's shield, not Chengdu's (see BURMA's note) — Chengdu itself prints no overland connector arrow. No further edges expected.

### HANGZHOU

its BEIJING and CANTON edges are confirmed and complete; no further edges expected.

### CANTON

its XI'AN, CHENGDU, HANGZHOU and SIAM edges are confirmed and complete — a four-way hub with separate printed lines to each (not merged). No further edges expected.

### KOREA

a peninsula with no land Area edge on this crop — Beijing and Hangzhou are both separated from it by a sea gap (anchor icon only). It prints two overland arrows, 'To Manchu' and 'To Furdan'. The Northern & Central Asia inset pass reciprocates 'To Manchu' (MANCHU prints its own 'To Korea' arrow), now recorded as an ordinary edge, but finds no matching reciprocal for 'To Furdan' — a tight crop at Furdan's own shield shows only a dashed Sea Zone lane continuing south-east, not a printed land line — so that reach remains Sea Zone only (DEBT-PORT-1's question, not this one).

### HONSHU

its only land edge, KYUSHU, is confirmed; no further edges expected (any further reach, e.g. toward Korea, is Sea Zone only).

### KYUSHU

its only land edge, HONSHU, is confirmed; no further edges expected.

### SIAM

its CHENGDU, CANTON and MALACCA edges are confirmed and complete — a tight crop confirms it does NOT also reach BURMA directly despite their close printed position (no line between them, only their shared Chengdu hub-edge). No further edges expected.

### BURMA

its only land edge, CHENGDU, is confirmed; it also prints a 'To Bengal' arrow whose line a tight crop traces directly to Burma's own shield (not Chengdu's, despite the cluster's close printed position) — this exactly matches and resolves BENGAL's own deferred 'To Burma' connector from the India & Arabia pass, now recorded as an ordinary cross-board BENGAL edge. No further edges expected.

### ACEH

an isolated Territory on this graph — a tight crop confirms no printed white line reaches its shield in any direction (only a Port/anchor icon beside it); any further reach is Sea Zone only (DEBT-PORT-1's question, not this one).

### MALACCA

its SIAM and SOUTH SUMATRA edges are confirmed and complete — a tight crop confirms the line south of Malacca lands on the 'South Sumatra' Territory circle, not on Aceh (Aceh has no printed line at all, see its own note). No further edges expected.

### BRUNEI

an isolated island Area — a tight crop confirms no printed white line reaches its shield (only a Port/anchor icon); any further reach is Sea Zone only.

### JAVA

an isolated Area on this graph — a tight crop confirms no printed white line reaches its shield (only a Port/anchor icon), including toward the neighbouring South Sumatra/Brunei Territories; any further reach is Sea Zone only.

### PHILIPPINES

a Territory (circle '1'); the long line drawn from the Canton/Hangzhou coast toward it is a thin black sea-lane marker crossing open water (distinct in colour/weight from the tan Area-adjacency lines used throughout this board), not a printed land edge — no Area adjacency recorded; any reach is Sea Zone only.

### SOUTH SUMATRA

a Territory (circle '1'); its only edge, MALACCA, is confirmed — a tight crop shows no printed line reaching Aceh (west) or Java (south-east); any further reach is Sea Zone only.

### MOLUCCAS

a Territory (circle '1'); an isolated Territory on this graph — a tight crop confirms no printed white line reaches it, including toward the neighbouring Vogelkop Territory; any further reach is Sea Zone only.

### VOGELKOP

a Territory (circle '2'); its only edge, PAPUA, is confirmed by a printed line along the New Guinea coast; it does not reach the Moluccas Territory directly (see MOLUCCAS's note). No further edges expected.

### PAPUA

a Territory (circle '3'); its only edge, VOGELKOP, is confirmed; no further edges expected.

### TIMOR

a Territory (circle '1'); an isolated Territory on this graph — a tight crop confirms no printed white line reaches it; any further reach is Sea Zone only.

### VOLGA

board e3's Northern & Central Asia inset (printed on the main board's top-right corner, not a separate card; crop x 5400-6850, y 0-700). Its URAL, TYUMEN and NOGAI edges are confirmed; it also prints two separate cross-board arrows, 'To Kazan' and 'To Saratov', both reciprocated by KAZAN's and SARATOV's own 'To Volga' arrows on the EE main board — now recorded as ordinary edges. No further edges expected.

### TYUMEN

the inset's central hub; its URAL, WEST SIBERIA, VOLGA, NOGAI, KAZAKHSTAN, CHAGATAI and OIRAT edges are all confirmed on a tight crop — a seven-way hub, the widest degree seen on this board. No further edges expected.

### OIRAT

its WEST SIBERIA, TYUMEN, CHAGATAI and EAST SIBERIA edges are confirmed; it also shares a 'To Xi'an' arrow with CHAGATAI (both lines converge on one printed label), reciprocated by XI'AN's own 'To Oirat' arrow from the CHINA & JAPAN pass — now recorded as an ordinary edge. No further edges expected.

### NOGAI

its VOLGA, TYUMEN and KAZAKHSTAN edges are confirmed; it also prints two cross-board arrows, 'To Astrakhan' (reciprocated by ASTRAKHAN's own 'To Nogai' arrow on the EE main board) and 'To Khiva' (reciprocated by KHIVA's own 'To Nogai' arrow from the INDIA & ARABIA pass) — both now recorded as ordinary edges. No further edges expected.

### KAZAKHSTAN

a 196th area added to areas.json this pass — the board prints it as an ordinary underlined Province shield, identical in style to NOGAI/CHAGATAI, between them in the printed row (confirmed independently in boards/e3-distant-continents.md, boards/realm-player-aid-distant-continents.md, which lists it as a realm capital 'Kazakh', and scenarios/scenarios-i-maps-distant-continents.md), even though it had been missing from areas.json's area list before now. Its NOGAI, TYUMEN and CHAGATAI edges are confirmed; it also prints a 'To Samarkand' arrow reciprocated by SAMARKAND's own 'To Kazakhstan' arrow from the INDIA & ARABIA pass — now recorded as an ordinary edge. No further edges expected.

### CHAGATAI

its TYUMEN, KAZAKHSTAN and OIRAT edges are confirmed; it shares a 'To Xi'an' arrow with OIRAT (see OIRAT's note), reciprocated by XI'AN's own 'To Chagatai' arrow — now recorded as an ordinary edge. SAMARKAND's own separate 'To Chagatai' arrow from the INDIA & ARABIA pass has no matching reciprocal here — a tight crop confirms no second cross-board label or line is printed near Chagatai's own shield besides the shared Xi'an one — left open/unresolved like ISFAHAN's 'To Armenia'. No further land edges expected.

### MONGOLIA

its EAST SIBERIA and MANCHU edges are confirmed; it also prints a 'To Beijing' arrow reciprocated by BEIJING's own 'To Mongolia' arrow from the CHINA & JAPAN pass — now recorded as an ordinary edge. No further edges expected.

### MANCHU

its EAST SIBERIA, MONGOLIA and FURDAN edges are confirmed; it also prints a 'To Korea' arrow reciprocated by KOREA's own 'To Manchu' arrow from the CHINA & JAPAN pass — now recorded as an ordinary edge. KOREA's separate 'To Furdan' arrow has no matching reciprocal here (see FURDAN's note) — left open/Sea Zone only. No further land edges expected.

### FURDAN

a port (anchor icon, Sea of Okhotsk); its OKHOTSK and MANCHU edges are confirmed by tight crops. It does NOT print a reciprocal land line for KOREA's own 'To Furdan' arrow — only a dashed Sea Zone lane continues from its shield south-east toward the Japan/Okhotsk straits; that reach is Sea Zone only (see MANCHU's and KOREA's notes). No further land edges expected.

### URAL

a Territory (circle '1'); its VOLGA, TYUMEN and WEST SIBERIA edges are confirmed; it also prints a 'To Perm' arrow reciprocated by PERM's own 'To Ural' arrow on the EE main board — now recorded as an ordinary edge. No further edges expected.

### WEST SIBERIA

a Territory (circle '1'); its URAL, TYUMEN, OIRAT and EAST SIBERIA edges are confirmed; no further edges expected.

### EAST SIBERIA

a Territory (circle '1'); its WEST SIBERIA, OIRAT, MONGOLIA, MANCHU and OKHOTSK edges are confirmed — a five-way hub; no further edges expected.

### OKHOTSK

a Territory (circle '1') and port (anchor icon, Sea of Okhotsk); its EAST SIBERIA and FURDAN edges are confirmed — it does NOT also reach MANCHU directly despite the close printed triangular layout (no line, only the two legs via East Siberia and Furdan). No further edges expected.

### WESTERN AUSTRALIA

a Territory (circle '2', anchor icon) on the Oceania/Australia corner of the main map (crop x 350-1350, y 3550-4150). An isolated Territory on this graph — a tight crop confirms no printed white line reaches it toward Eastern or Southern Australia; any further reach is Sea Zone only (Great Australian Bight).

### EASTERN AUSTRALIA

a Territory (circle '1', anchor icon); its only edge, SOUTHERN AUSTRALIA, is confirmed by a printed white line running to Southern Australia's shield; no further edges expected.

### SOUTHERN AUSTRALIA

a Territory (circle '2', anchor icon); its only edge, EASTERN AUSTRALIA, is confirmed; no further edges expected.
