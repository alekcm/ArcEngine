// Extraction inputs reviewed against the base Scenario Books I and II.
// This module never runs in the browser. It records exceptions which are not
// regular table rows; tables and printed card ids are still read from Markdown.
// The Western Europe board ends inside Prussia/Royal Hungary/Hungarian Plain.
// Its remaining provinces are explicitly excluded, never inferred from an Area
// centre or from the geographic atlas projection (base-board image x≈4409).
const WESTERN_ONLY = {
    closedRegions: ['Восточная Европа и Поволжье', 'Кавказ', 'Анатолия, Левант и Египет', 'Северная и Центральная Азия'],
    closedAreas: ['FINLAND', 'OSTROBOTHNIA', 'ESTONIA & LIVONIA', 'LITHUANIA', 'MAZOVIA & MALOPOLSKA',
        'AEGEAN ARCHIPELAGO', 'GREECE', 'MACEDONIA & THRACE', 'MOLDAVIA', 'SERBIA & ALBANIA', 'TRANSYLVANIA', 'WALLACHIA & BULGARIA', 'CYRENAICA'],
    closedProvinces: ['Königsberg', 'Marienburg', 'Osterode', 'Szepes', 'Szabolcs'],
    closedSeas: ['GULF OF BOTHNIA', 'AEGEAN SEA', 'BLACK SEA', 'EASTERN MEDITERRANEAN', 'CASPIAN SEA'],
};
// Defying Destiny: HRE & Italy 1444 map board, EU4/Допчик/27131f88-ab46-41f8-8a74-62c77cce7859.webp.
// Ordinary areas are still modeled on the base board; flags and fleets below are printed on the replacement.
const HRE_ITALY_OFFMAP = {
    england: { manpower: 6, fleets: { 'DOGGERBANK': 3, 'ENGLISH CHANNEL': 5 } },
    france: { manpower: 10, fleets: {} },
    denmark: { manpower: 6, fleets: { 'SKAGERRAK': 5 } },
    sweden: { manpower: 4, fleets: { 'SKAGERRAK': 4 } },
    poland: { manpower: 6, fleets: {} },
    ottomans: { manpower: 10, fleets: { 'ADRIATIC SEA': 3 } },
    aragon: { manpower: 6, fleets: { 'GULF OF LION': 4 } },
};
const HRE_ITALY_1444 = {
    board: 'hre-italy',
    closedRegions: ['Британия и Ирландия', 'Иберия и Атлантические острова', 'Северная Африка',
        'Восточная Европа и Поволжье', 'Кавказ', 'Анатолия, Левант и Египет', 'Северная и Центральная Азия'],
    closedAreas: [
        'AQUITAINE', 'BRITTANY & NORMANDY', 'LOIRE',
        'FINLAND', 'OSTROBOTHNIA', 'SVEALAND', 'NORRLAND', 'GÖTALAND & SKÅNE', 'SJÆLLAND & FYN',
        'ØSTLANDET', 'VESTLANDET', 'TRØNDELAG',
        'ESTONIA & LIVONIA', 'LITHUANIA', 'MAZOVIA & MALOPOLSKA',
        'TRANSYLVANIA', 'MOLDAVIA', 'WALLACHIA & BULGARIA', 'SERBIA & ALBANIA',
        'MACEDONIA & THRACE', 'GREECE', 'AEGEAN ARCHIPELAGO',
        // Distant areas outside the 11 printed HRE & Italy strip boxes:
        'AMAZONAS', 'CALIFORNIA', 'CANADA', 'CENTRAL AMERICA', 'CHARCAS', 'CHILE', 'CUZCO', 'FLORIDA',
        'GREAT LAKES', 'GREAT PLAINS', 'GUYANA', 'HUDSON BAY', 'LA PLATA', 'MEXICO', 'MINAS GERAIS',
        'MISSISSIPPI', 'NEW GRANADA', 'PERNAMBUCO', 'QUITO', 'RIO DE JANEIRO',
        'ADAL', 'AJUURAAN', 'ANGOLA', 'BENIN', 'CENTRAL AFRICA', 'ETHIOPIA', 'KATSINA', 'KILWA',
        'KONGO', 'MADAGASCAR', 'MALI', 'MUTAPA', 'NATAL', 'SONGHAI', 'TIMBUKTU', 'UPPER EGYPT',
        'BALKH', 'BALUCHISTAN', 'BASRA', 'BENGAL', 'COROMANDEL', 'DECCAN', 'DELHI', 'DOAB',
        'FARS', 'GUJARAT', 'HEJAZ', 'HERAT', 'ISFAHAN', 'KHIVA', 'NAJD', 'SAMARKAND', 'YEMEN',
        'ACEH', 'BEIJING', 'BRUNEI', 'BURMA', 'CANTON', 'CHENGDU', 'EASTERN AUSTRALIA', 'HANGZHOU',
        'HONSHU', 'JAVA', 'KOREA', 'KYUSHU', 'PAPUA', 'PHILIPPINES', 'SIAM', 'SOUTH SUMATRA',
        'SOUTHERN AUSTRALIA', 'TIMOR', 'VOGELKOP', 'WESTERN AUSTRALIA', "XI'AN",
    ],
    closedSeas: ['NORTHEASTERN ATLANTIC', 'NORWEGIAN SEA', 'GULF OF BOTHNIA', 'BAY OF BISCAY',
        'EASTERN ATLANTIC', 'CENTRAL ATLANTIC', 'EASTERN MEDITERRANEAN', 'AEGEAN SEA', 'BLACK SEA',
        'EASTERN PACIFIC', 'SOUTHEASTERN PACIFIC', 'SEA OF JAPAN', 'GREAT AUSTRALIAN BIGHT', 'SEA OF OKHOTSK'],
    hreItalyOffMap: HRE_ITALY_OFFMAP,
};
// Defying Destiny: Eastern Europe + Asian Continent 1444 board (dd-s4-03.md).
const ASIAN_EASTERN_1444 = {
    board: 'eastern-asia',
    closedRegions: ['Британия и Ирландия', 'Франция и Нидерланды', 'Иберия и Атлантические острова',
        'Германия и Альпы', 'Италия и острова', 'Америка'],
    closedAreas: [
        'FINLAND', 'OSTROBOTHNIA', 'GÖTALAND & SKÅNE', 'JUTLAND', 'NORRLAND', 'SJÆLLAND & FYN',
        'SVEALAND', 'TRØNDELAG', 'VESTLANDET', 'ØSTLANDET',
        'WIELKOPOLSKA', 'DALMATIA', 'CROATIA & BOSNIA',
        'NORTHERN MOROCCO', 'SOUTHERN MOROCCO', 'ALGIERS', 'NORTH SAHARA', 'TUNISIA', 'TRIPOLITANIA',
        'ANGOLA', 'BENIN', 'CAPE OF GOOD HOPE', 'GOLD COAST', 'KATSINA', 'KONGO',
        'MALI', 'NATAL', 'SONGHAI', 'TIMBUKTU',
        'EASTERN AUSTRALIA', 'WESTERN AUSTRALIA', 'SOUTHERN AUSTRALIA', 'PAPUA',
    ],
    closedSeas: ['NORTHEASTERN ATLANTIC', 'NORTH SEA', 'DOGGERBANK', 'NORWEGIAN SEA', 'SKAGERRAK',
        'BALTIC SEA', 'GULF OF BOTHNIA', 'ENGLISH CHANNEL', 'BAY OF BISCAY', 'EASTERN ATLANTIC',
        'CENTRAL ATLANTIC', 'WESTERN MEDITERRANEAN', 'GULF OF LION', 'CENTRAL MEDITERRANEAN',
        'ADRIATIC SEA', 'NORTHWESTERN ATLANTIC', 'CARIBBEAN SEA', 'EASTERN PACIFIC',
        'SOUTHEASTERN PACIFIC', 'SOUTHWESTERN ATLANTIC', 'SOUTHEASTERN ATLANTIC', 'GREAT AUSTRALIAN BIGHT'],
    // Asian Continent 1444 replacement, EU4/Допчик/ddaeff23-f6bc-49e7-b6f5-61f65500ee18.webp.
    asianBoardExtra: {
        areas: ['YARKAND', 'TIBET'], vassals: { yarkand: 'chagatai' },
        owners: { yarkand: 'yarkand', tibet: 'tsang' },
        provinces: [
            { name: 'Yarkand', area: 'YARKAND', size: 'small', tax: 1 },
            { name: 'Tibet', area: 'TIBET', size: 'small', tax: 1 },
        ],
        realms: [{ id: 'tsang', name: 'Tsang', boards: ['DC'], capitalArea: 'Tibet',
            capitalArea1444: 'Tibet', religion1444: null, tax1444: 1 }],
        addEdges: [['YARKAND', 'KAZAKHSTAN'], ['YARKAND', 'SAMARKAND'], ['YARKAND', 'BALKH'],
            ['YARKAND', 'CHAGATAI'], ['YARKAND', 'TIBET'], ['TIBET', 'CHAGATAI'], ['TIBET', 'CHENGDU']],
        removeEdges: [['SAMARKAND', 'CHAGATAI']],
    },
};
const DD_BASE = {
    allowDdEvents: true,
    allowDdMissions: true,
    allowDdIdeas: true,
    allowDdSetup: true,
    includeDdTrade: true,
    allowDdMilestones: true,
};
const HRE_ITALY_MILESTONES_REMOVE = [
    'Religious Assimilation', 'Crusader King', 'Circumnavigation',
    'Colonial Empire', 'Trade Centers & Estuaries', 'Where the Sun Never Sets',
];
export const SCENARIO_CONTENT = {
    'S1-00': { ...WESTERN_ONLY, normalEndTriggers: false,
        firstPlayer: 'france', noReplace: true,
        fixedMissions: { france: ['1A', '1B'], castile: ['1A', '1B'], england: ['1A', '1C'] },
        disabled: ['explore', 'colonize', 'stateReligion', 'research', 'papalAction', 'cardinal',
            'electEmperor', 'nprEmperor', 'leaveHre', 'rejoinHre', 'raiseAuthority', 'imperialAuthority',
            'coreToken', 'subjugate'],
        features: { ideas: false, curia: false, hre: false, vassals: false, secondary: false, distant: false },
        eventOptions: { '11A-1': ['B'] },
        milestones: ['Full Cabinet', 'Build a Trade Fleet', 'Dynastic Ties', 'Victorious in Battle'],
        removeActions: ['ADM-01', 'ADM-02', 'ADM-07', 'ADM-08', 'DIP-02', 'DIP-05', 'DIP-06', 'DIP-07', 'MIL-01', 'MIL-03', 'MIL-05', 'MIL-06', 'MIL-09'],
    },
    'S1-01': { ...WESTERN_ONLY },
    'S1-02': { ...WESTERN_ONLY, requiredBots: ['austria'], forbiddenVassals: ['england', 'aragon'], noElections: true,
        closedRegions: [...WESTERN_ONLY.closedRegions, 'Британия и Ирландия', 'Иберия и Атлантические острова', 'Северная Африка'] },
    'S1-03': { ...WESTERN_ONLY, firstRound: 3, tradeReturn: [2], startingIdeas: { portugal: ['Quest for the New World'], bots: ['Quest for the New World'] } },
    'S1-04': { ...WESTERN_ONLY, extraPower: 2, startingPrestige: { england: 10, austria: 5 } },
    'S1-05': { ...WESTERN_ONLY, forbiddenVassals: ['england'], permanentAlliance: ['castile', 'aragon'], extraPower: 3, powerCap: 5, roundsPerAge: 6, roundsPerHalf: 3, eventDisplay: 4 },
    'S1-06': { ...WESTERN_ONLY, requiredBots: ['austria', 'denmark'], noElections: true,
        instantProvinces: ['København', 'Wien', 'Paris'],
        // Denmark has B-Events in the base scenario, not the Scandinavian variant.
        botEventReplacements: { denmark: { '151B': '104-1', '159B': '104-2', '255B': '204-1', '259B': '204-2', '360B': '304-1', '358B': '304-2' } },
    },
    'S2-01': {},
    'S2-02': { tradeRemove: ['T22-1'],
        closedRegions: ['Британия и Ирландия', 'Франция и Нидерланды', 'Иберия и Атлантические острова'],
        closedAreas: ['NORTHERN MOROCCO', 'SOUTHERN MOROCCO', 'ALGIERS', 'NORTH SAHARA'],
        closedSeas: ['WESTERN MEDITERRANEAN'],
    },
    'S2-03': { objectives: ['Athína', 'Baleares', 'Cyprus', 'Firenze', 'Genova', 'Napoli', 'Provence', 'Rhodes', 'Tangiers', 'Tunis'], tradeRemove: ['T09-1', 'T16-1'], tradeReturn: [2, 3],
        closedRegions: ['Британия и Ирландия', 'Скандинавия и Финляндия', 'Северная и Центральная Азия'],
        closedAreas: ['NETHERLANDS', 'FLANDERS & WALLONIA', 'RHINELAND', 'BOHEMIA', 'BAVARIA & SWABIA',
            'BRANDENBURG', 'LOWER SAXONY', 'POMERANIA', 'SAXONY', 'WESTPHALIA',
            'ROYAL HUNGARY', 'HUNGARIAN PLAIN', 'TRANSYLVANIA'],
    },
    'S2-04': { startingPrestige: { 'brandenburg-prussia': 10 }, manpowerBonus: { 'brandenburg-prussia': 2 }, noMissions: true, extraPower: 4, powerCap: 5, eventDisplay: 6,
        closedRegions: ['Северная и Центральная Азия'],
        closedAreas: ['AYDIN', 'NORTHERN ANATOLIA', 'KARAMAN', 'RUM', 'TRANSCAUCASIA', 'KURDISTAN', 'IRAQ'] },
    'S2-05': { normalEndTriggers: false, realmNames: { castile: 'Habsburgs', brandenburg: 'Protestant League' },
        coreRealms: { castile: ['castile', 'austria'] }, eventRealms: { austria: 'castile' },
        capitals: { castile: 'Madrid', ottomans: 'Constantinople' }, tradeReturn: [1],
        noMissions: true, extraPower: 2, closedRegions: ['Северная и Центральная Азия'],
        closedAreas: ['FINLAND', 'OSTROBOTHNIA', 'ESTONIA & LIVONIA', 'LITHUANIA', 'WHITE RUTHENIA',
            'RED RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE'] },
    'S2-06': { startingDucats: { byzantium: 20 }, manpowerBonus: { venice: 1 }, noDistantIdeas: true, requiredBots: ['ottomans', 'venice'], tierMissions: true },
    'S2-07': { startingCards: ['DIP-05-1', 'DIP-07-1'], botRemove: { france: ['3', '4', '11', '12'] }, botStartingPower: { france: 5 }, requiredBots: ['austria', 'france'], tierMissions: true, firstPlayer: 'ulm', startAge: 1 },
    // Scenarios Book III (S3-01 .. S3-08), reviewed against EU4/transcription/scenarios/scenarios-iii-s3-*.md.
    'S3-01': {
        allowDdEvents: true,
        specialRulers: { netherlands: 'Estates-General', sweden: 'Privy Council' },
        dnprNeverAlly: true,
        dnprDistantRolls: {
            castile: ['ANTILLES', 'NEW GRANADA', 'LA PLATA', 'CALIFORNIA', 'FLORIDA', 'PHILIPPINES'],
            france: ['CANADA', 'MISSISSIPPI', 'FLORIDA', 'GUYANA', 'GOLD COAST', 'MADAGASCAR'],
            england: ['NEW ENGLAND', 'VIRGINIA', 'HUDSON BAY', 'CAPE OF GOOD HOPE', 'COROMANDEL', 'EASTERN AUSTRALIA'],
        },
    },
    'S3-02': {
        closedRegions: [...WESTERN_ONLY.closedRegions, 'Британия и Ирландия', 'Скандинавия и Финляндия',
            'Иберия и Атлантические острова', 'Северная Африка', 'Польша, Литва и Прибалтика'],
        closedAreas: [...WESTERN_ONLY.closedAreas, 'AQUITAINE', 'BRITTANY & NORMANDY', 'FLANDERS & WALLONIA',
            'LOIRE', 'NETHERLANDS', 'SEINE', 'BAVARIA & SWABIA', 'BOHEMIA', 'BRANDENBURG',
            'LOWER SAXONY', 'POMERANIA', 'RHINELAND', 'SAXONY', 'WESTPHALIA', 'ROYAL HUNGARY', 'HUNGARIAN PLAIN'],
        closedSeas: [...WESTERN_ONLY.closedSeas, 'NORTHEASTERN ATLANTIC', 'NORTH SEA', 'DOGGERBANK',
            'NORWEGIAN SEA', 'SKAGERRAK', 'BALTIC SEA', 'ENGLISH CHANNEL', 'BAY OF BISCAY',
            'EASTERN ATLANTIC', 'CENTRAL ATLANTIC', 'WESTERN MEDITERRANEAN'],
        features: { distant: false },
        requiredBots: ['france', 'spain'],
        firstRound: 4,
        eventDeckSingleHalf: true,
        tradeInclude: ['T02-1', 'T02-2', 'T02-3', 'T02-4', 'T05-1', 'T08-2', 'T08-3', 'T10-1',
            'T12-1', 'T12-2', 'T13-1', 'T15-1', 'T17-1', 'T18-1', 'T21-1', 'T25-1', 'T25-2', 'T26-2'],
        milestonesRemove: ['High Income', 'Discover New Continents', 'Crusader King',
            'Global Trade Network', 'Circumnavigation', 'Expand Overseas', 'Colonial Tension'],
        curiaSlots: 3,
        manpowerBonus: { france: 10, spain: 10 },
        botPowerIncomeBonus: { france: 1, spain: 1 },
        ripeForConquest: true,
        doubleTaxIncome: true,
        maxMerchants: 1,
        noStartingVassals: true,
        reformationCount: 1,
        finalBattleRound: 3,
        ignoreEventPowerStruggle: true,
        powerStruggleSchedule: [{ card: 'The Italian Wars', upcomingRound: 2, scoreRound: 3 }],
        botAllies: { dip: 3, maxPr: 1, ctaDip: 2 },
        missionOverrides: { '1D': { tradeNodes: 2 }, '3A': { taxValue: 4 } },
    },
    'S3-03': {
        closedRegions: ['Британия и Ирландия', 'Франция и Нидерланды', 'Иберия и Атлантические острова', 'Северная Африка'],
        closedAreas: ['VESTLANDET', 'WESTPHALIA', 'RHINELAND', 'SWITZERLAND', 'LOMBARDY', 'CENTRAL ITALY',
            'NAPLES', 'SICILY', 'CORSICA & SARDINIA', 'CYPRUS', 'EGYPT', 'PALESTINE', 'SYRIA', 'IRAQ', 'KURDISTAN', 'KARAMAN'],
        closedSeas: ['NORTHEASTERN ATLANTIC', 'NORTH SEA', 'DOGGERBANK', 'NORWEGIAN SEA',
            'ENGLISH CHANNEL', 'BAY OF BISCAY', 'EASTERN ATLANTIC', 'CENTRAL ATLANTIC',
            'WESTERN MEDITERRANEAN', 'GULF OF LION', 'CENTRAL MEDITERRANEAN', 'EASTERN MEDITERRANEAN'],
        features: { hre: false, distant: false },
        requiredBots: ['polish-lithuania'],
        tradeRemove: ['T08-2', 'T22-1'],
        noMissions: true,
        noMilestones: true,
        manpowerBonus: { 'brandenburg-prussia': 2 },
        extraDucats: { 'brandenburg-prussia': 10 },
        extraPower: 3,
        powerCap: 5,
        botFixedPowerIncome: { 'polish-lithuania': 10 },
        botNoPrestige: true,
        sejm: true,
        battlegroundAreas: ['PRUSSIA', 'WIELKOPOLSKA', 'MAZOVIA & MALOPOLSKA', 'LITHUANIA',
            'ESTONIA & LIVONIA', 'RED RUTHENIA', 'WHITE RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE'],
        battlegroundScoreRounds: [4, 8],
        battlegroundNonAdjPenalty: { realms: ['austria', 'russia'], prestige: 2 },
        ignoreEventPowerStruggle: true,
        onlySejmAndBgPrestige: true,
        noFinalScoring: true,
        startingTruces: [['russia', 'sweden']],
    },
    'S3-04': {
        firstRound: 3,
        tradeReturn: [2],
        noMissions: true,
        eventDisplay: 6,
        capitals: { france: 'Orléans' },
        rulerIllHealth: ['ottomans'],
        startingTruces: [['england', 'france']],
        dnprProvinces: {
            austria: ['Wien', 'Franche-Comté', 'Luxembourg', 'Namur', 'Milano', 'Cremona',
                'Parma', 'Praha', 'Rudohori', 'Budejovice', 'Olomouc', 'Silesia'],
            lithuania: ['Vilnius'],
        },
        shufflePowerStruggles: true,
        whitePowerStruggleOnly: true,
        imperialFavors: true,
    },
    'S3-05': {
        ...WESTERN_ONLY,
        closedAreas: [...WESTERN_ONLY.closedAreas, 'VENETIA', 'DALMATIA', 'NORRLAND', 'SVEALAND',
            'PRUSSIA', 'WIELKOPOLSKA', 'ROYAL HUNGARY', 'HUNGARIAN PLAIN', 'CROATIA & BOSNIA', 'TRIPOLITANIA'],
        closedSeas: [...WESTERN_ONLY.closedSeas, 'ADRIATIC SEA'],
        tradeRemove: ['T12-2', 'T18-1', 'T26-2'],
        ignoreAmericaTradeOpen: true,
        tierMissionRealm: 'inca',
        capitals: { inca: 'Cuzco' },
        intiReligion: true,
        incaRules: true,
        europeanDnprExpansion: true,
        ageNotHre: { 2: ['BURGUNDY', 'LOMBARDY', 'CENTRAL ITALY'] },
        dnprProvinces: {
            quillacos: ['Quito'],
            charcas: ['Charcas'],
            mapuche: ['Chile'],
        },
        invalidTargets: { hre: true, muslim: true },
    },
    'S3-06': {
        closedRegions: ['Британия и Ирландия', 'Франция и Нидерланды', 'Иберия и Атлантические острова',
            'Италия и острова', 'Северная Африка', 'Америка', 'Африка — дальняя карта',
            'Индия и Аравия', 'Дальний Восток и Австралия'],
        closedAreas: ['DALMATIA', 'GREECE', 'AEGEAN ARCHIPELAGO', 'TRANSCAUCASIA', 'AYDIN',
            'KARAMAN', 'RUM', 'KURDISTAN', 'SYRIA', 'IRAQ', 'PALESTINE', 'EGYPT', 'CYPRUS'],
        closedSeas: ['NORTHEASTERN ATLANTIC', 'DOGGERBANK', 'NORWEGIAN SEA', 'ENGLISH CHANNEL',
            'BAY OF BISCAY', 'EASTERN ATLANTIC', 'CENTRAL ATLANTIC', 'WESTERN MEDITERRANEAN',
            'GULF OF LION', 'CENTRAL MEDITERRANEAN', 'ADRIATIC SEA', 'EASTERN MEDITERRANEAN', 'AEGEAN SEA'],
        tradeRemove: ['T19-1', 'T19-2', 'T21-1', 'T22-1'],
        noDistantIdeas: true,
        noDistantMilestones: true,
        milestonesRemove: ['Italian Friends', 'Mare Nostrum'],
        balticScoring: true,
        balticFocus: true,
        scandinavianRivalry: true,
        soloBotReplacement: 'austria',
        botEventReplacements: {
            muscovy: { '105-1': '101-1', '105-2': '101-2', '205-1': '201-1', '205-2': '201-2', '305-1': '301-1', '305-2': '301-2' },
            poland: { '107-1': '101-1', '107-2': '101-2', '207-1': '201-1', '207-2': '201-2', '307-1': '301-1', '307-2': '301-2' },
        },
    },
    'S3-07': {
        ...WESTERN_ONLY,
        eventDisplay: 6,
        extraDraw: { aragon: 4, burgundy: 4 },
        allowCapitalCapture: true,
        optionalIberianAlliances: true,
    },
    'S3-08': {
        closedRegions: [...WESTERN_ONLY.closedRegions, 'Британия и Ирландия', 'Северная Африка'],
        closedAreas: [...WESTERN_ONLY.closedAreas, 'AQUITAINE', 'BRITTANY & NORMANDY', 'LOIRE',
            'ANDALUCIA', 'CASTILE', 'LEON', 'MACARONESIA', 'PORTUGAL', 'VENETIA', 'CENTRAL ITALY',
            'NAPLES', 'SICILY', 'CORSICA & SARDINIA', 'CROATIA & BOSNIA', 'DALMATIA'],
        closedSeas: [...WESTERN_ONLY.closedSeas, 'NORTHEASTERN ATLANTIC', 'DOGGERBANK', 'BAY OF BISCAY',
            'EASTERN ATLANTIC', 'CENTRAL ATLANTIC', 'WESTERN MEDITERRANEAN', 'CENTRAL MEDITERRANEAN', 'ADRIATIC SEA'],
        closedProvinces: WESTERN_ONLY.closedProvinces,
        features: { distant: false },
        tradeRemove: ['T07-1', 'T12-1', 'T15-1', 'T20-1', 'T21-1', 'T22-1', 'T26-2'],
        startingDiscards: ['ADM-01-1', 'ADM-02-3', 'ADM-05-1', 'ADM-06-1', 'ADM-07-5',
            'DIP-01-1', 'DIP-03-4', 'DIP-04-3', 'DIP-05-1', 'DIP-05-3',
            'MIL-04-1', 'MIL-05-2', 'MIL-06-2', 'MIL-08-3', 'MIL-09-2'],
        noMissions: true,
        noExpansionMilestones: true,
        milestonesRemove: ['Gold Fever', 'Religious Diversity', 'Seize Colonies'],
        realmNames: { aragon: 'Spain II' },
        eventRealms: { castile: 'aragon', spain: 'aragon' },
        startWithRulerPower: true,
        extraPower: 3,
        powerCap: 5,
        manpowerBonus: { netherlands: 2, sweden: 3, france: 2 },
        extraDucats: { netherlands: 10, sweden: 5, denmark: 5 },
        startingDisplayEvents: ['353B', '301-1', '309-1'],
        ignoreEventPowerStruggle: true,
        powerStruggleSchedule: [
            { card: 'Thirty Years’ War', upcomingRound: 1, scoreRound: 2,
                areas: ['FLANDERS & WALLONIA', 'WESTPHALIA', 'RHINELAND', 'SAXONY', 'BRANDENBURG', 'BOHEMIA', 'BAVARIA & SWABIA', 'POMERANIA'] },
            { card: 'Great Northern War', upcomingRound: 2, scoreRound: 4,
                areas: ['JUTLAND', 'GÖTALAND & SKÅNE', 'POMERANIA', 'PRUSSIA'] },
            { card: 'The Italian Wars', upcomingRound: 2, scoreRound: 4,
                areas: ['FLANDERS & WALLONIA', 'RHINELAND', 'BURGUNDY', 'LOMBARDY'] },
        ],
        extraTaxIncome: { netherlands: 10, aragon: 15, sweden: 7, france: 10 },
        extraTaxInterestRealm: 'aragon',
        hreFreeAccess: true,
        finalBattleRound: 4,
        noFinalScoring: true,
    },
    // Scenarios Book IV — Defying Destiny (S4-01 .. S4-10), reviewed against
    // EU4/transcription/dd/dd-s4-*.md and EU4/Допчик/{EU_Scenarios_DD-2025-09-22.pdf, *.webp}.
    'S4-01': {
        ...DD_BASE,
        shiaInPlay: true,
        startingGovernmentForms: { novgorod: 'Republic' },
        extraNprCapitalAreas: ['england', 'poland', 'tunis'],
        extraNprCapitals: ['portugal', 'scotland', 'sweden', 'mamluks', 'morocco'],
        novgorodRussiaEvents: {
            trigger: '229-2',
            swap: { '359B': '305-1', '374B': '305-2', '453B': '405-1', '458B': '405-2' },
        },
        // DD p. 23 "7-Player Variants": S4-01 w/ Tunis or Denmark.
        sevenPlayer: {
            options: [
                { realm: 'tunis', colour: 'light blue', order: 4, card: '035-1', nativeMissions: 'all',
                    genericMissions: ['1A(2)', '1B(2)', '2A(2)', '2H(2)', '3A', '3M', '4O(2)', '5A(2)'],
                    events: { 1: { first: ['135-1', '151B'], second: ['135-2', '163B'] }, 2: { first: ['235-1', '268B'], second: ['235-2', '266B'] },
                        3: { first: ['335-1', '354B'], second: ['335-2', '357B'] }, 4: { first: ['435-1', '451B'], second: ['435-2', '457B'] } } },
                { realm: 'denmark', colour: 'light blue', order: 6, cardinal: 4, card: '008-1', nativeMissions: 'all',
                    events: { 1: { first: ['108-1', '151B'], second: ['108-2', '167B'] }, 2: { first: ['208-1', '268B'], second: ['208-2', '265B'] },
                        3: { first: ['308-1', '360B'], second: ['308-2', '361B'] }, 4: { first: ['408-1', '451B'], second: ['408-2', '457B'] } } },
            ],
        },
        dnprExpansionCount: 2,
        dnprColourCapacity: { orange: 2 },
        shufflePowerStruggles: true,
        powerStruggleAges: [2, 3, 4],
    },
    'S4-02': {
        ...DD_BASE,
        ...WESTERN_ONLY,
        speedScenario: true,
        roundsPerAge: 2,
        roundsPerHalf: 1,
        speedTwoPlayerPassing: true,
        features: { curia: false },
        shufflePowerStruggles: true,
        whitePowerStruggleOnly: true,
    },
    'S4-03': {
        ...DD_BASE,
        ...ASIAN_EASTERN_1444,
        shiaInPlay: true,
        powerStrugglesByAge: { 2: ['Lord of the Pontic Steppes', 'Silk Route Rivalry'], 3: ['The Holy League'] },
        startingGovernmentForms: { 'great-horde': 'Steppe Horde' },
        features: { curia: false, hre: false },
        tradeRemove: ['T02-2', 'T02-3', 'T03-1', 'T08-1', 'T08-2', 'T08-3', 'T10-1',
            'T11-1', 'T16-1', 'T17-1', 'T22-1', 'T24-1', 'T25-1', 'T25-2'],
        tradeSetAside: ['T01-1'],
        replaceIdeas: { 'Quest for the New World': 'Far-Reaching Dynasty' },
        startingFaiths: { 'ROYAL HUNGARY': 'catholic', 'HUNGARIAN PLAIN': 'catholic' },
        hreAdjacentForEvents: ['ROYAL HUNGARY', 'MAZOVIA & MALOPOLSKA', 'PRUSSIA'],
        missionOverrides: { '3A': { ignoreProvinces: ['Pest'] } },
    },
    'S4-04': {
        ...DD_BASE,
        ...HRE_ITALY_1444,
        closedAreas: [...HRE_ITALY_1444.closedAreas,
            'SEINE', 'FLANDERS & WALLONIA', 'NETHERLANDS', 'WESTPHALIA', 'LOWER SAXONY',
            'SAXONY', 'BRANDENBURG', 'POMERANIA', 'BOHEMIA', 'WIELKOPOLSKA', 'PRUSSIA', 'JUTLAND'],
        closedSeas: [...HRE_ITALY_1444.closedSeas,
            'DOGGERBANK', 'NORTH SEA', 'ENGLISH CHANNEL', 'SKAGERRAK', 'BALTIC SEA'],
        speedScenario: true,
        roundsPerAge: 2,
        roundsPerHalf: 1,
        startingGovernmentForms: { florence: 'Republic', 'papal-states': 'Theocracy' },
        features: { hre: false },
        nprEmperorName: 'austria',
        noRomaCardinal: true,
        tradeRemove: ['T13-2', 'T15-3'],
        tradeSetAside: ['T07-1', 'T20-1', 'T22-1', 'T09-1', 'T12-3', 'T16-1'],
        tradeKeep: ['T27-1'],
        replaceIdeas: { 'Quest for the New World': 'Trade Privileges' },
        milestonesRemove: HRE_ITALY_MILESTONES_REMOVE,
    },
    'S4-05': {
        ...DD_BASE,
        ...HRE_ITALY_1444,
        tradeSetAside: ['T07-1', 'T20-1', 'T22-1'],
        tradeKeep: ['T09-1', 'T27-1'],
        replaceIdeas: { 'Quest for the New World': 'Trade Privileges' },
        milestonesRemove: HRE_ITALY_MILESTONES_REMOVE,
        startingBattlegroundProvinces: ['Praha', 'Rudohori', 'Olomouc'],
        optionalRules: ['OR17', 'OR18', 'OR19'],
        imperialSolidarity: true,
        // DD p. 23 "7-Player Variants": S4-05 w/ Florence or Netherlands, no Missions.
        sevenPlayer: {
            noMissions: true,
            options: [
                { realm: 'florence', colour: 'light blue', order: 5, cardinal: 1, card: '022-1',
                    events: { 1: { first: ['122-1', '158B'], second: ['122-2', '154B'] }, 2: { first: ['222-1', '274B'], second: ['222-2', '261B'] },
                        3: { first: ['322-1', '362B'], second: ['322-2', '356B'] } } },
                { realm: 'netherlands', colour: 'light blue', order: 2, cardinal: 5, card: '011-1',
                    events: { 1: { first: ['111-1', '151B'], second: ['111-2', '154B'] }, 2: { first: ['211-1', '274B'], second: ['211-2', '257B'] },
                        3: { first: ['311-1', '352B'], second: ['311-2', '367B'] } } },
            ],
        },
    },
    'S4-06': {
        ...DD_BASE,
        ...WESTERN_ONLY,
        tradeRemove: ['T02-4', 'T12-2', 'T13-1', 'T16-2'],
        tradeSetAside: ['T05-1', 'T13-3', 'T16-1', 'T27-1'],
        tradeReturn: [2],
        shufflePowerStruggles: true,
        tradeIncomeToPrestige: true,
        phase4ePortAndSlotPrestige: true,
    },
    'S4-07': {
        ...DD_BASE,
        // Exact shaded off-limits regions from EU_Scenarios_DD-2025-09-22.pdf (S4-07 1618 map).
        closedRegions: ['Британия и Ирландия', 'Скандинавия и Финляндия',
            'Польша, Литва и Прибалтика', 'Северная и Центральная Азия'],
        closedAreas: [
            'NETHERLANDS', 'WESTPHALIA', 'LOWER SAXONY', 'RHINELAND', 'BAVARIA & SWABIA',
            'SAXONY', 'BRANDENBURG', 'POMERANIA', 'BOHEMIA',
            'KARELIA', 'POMORYE', 'NOVGOROD', 'VOLOGDA', 'PERM', 'CENTRAL RUSSIA',
            'MOSCOW & RYAZAN', 'KAZAN', 'SARATOV', 'ASTRAKHAN',
            'WHITE RUTHENIA', 'RED RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE',
            'CAUCASUS',
        ],
        closedSeas: ['NORTHEASTERN ATLANTIC', 'DOGGERBANK', 'NORTH SEA', 'NORWEGIAN SEA',
            'SKAGERRAK', 'BALTIC SEA', 'GULF OF BOTHNIA', 'SEA OF OKHOTSK'],
        firstRound: 3,
        tradeRemove: ['T16-2'],
        noMissions: true,
        noMilestones: true,
        features: { curia: false },
        realmNames: {
            aragon: 'Spain II',
            ottomans: 'Ottomans I',
            castile: 'Spain I',
            mamluks: 'Ottomans II',
        },
        eventRealms: {
            spain: 'castile',
            castile: 'castile',
            aragon: 'aragon',
            ottomans: 'ottomans',
            mamluks: 'mamluks',
        },
        teams: [['castile', 'aragon'], ['ottomans', 'mamluks']],
        permanentAlliances: [['castile', 'aragon'], ['ottomans', 'mamluks']],
        interregnumSharesDow: { castile: 'aragon' },
    },
    'S4-08': {
        ...DD_BASE,
        // Exact shaded off-limits regions from EU_Scenarios_DD-2025-09-22.pdf (S4-08 1444 map).
        closedRegions: ['Британия и Ирландия', 'Скандинавия и Финляндия',
            'Франция и Нидерланды', 'Северная и Центральная Азия'],
        closedAreas: [
            'CASTILE', 'LEON', 'ANDALUCIA', 'PORTUGAL', 'MACARONESIA',
            'NORTHERN MOROCCO', 'SOUTHERN MOROCCO', 'NORTH SAHARA',
            'WESTPHALIA', 'LOWER SAXONY', 'BRANDENBURG', 'POMERANIA',
            'PRUSSIA', 'ESTONIA & LIVONIA',
            'KARELIA', 'POMORYE', 'NOVGOROD', 'VOLOGDA', 'PERM', 'CENTRAL RUSSIA',
            'MOSCOW & RYAZAN', 'KAZAN', 'SARATOV', 'ASTRAKHAN',
            'CAUCASUS',
        ],
        closedSeas: ['NORTHEASTERN ATLANTIC', 'DOGGERBANK', 'NORTH SEA', 'NORWEGIAN SEA',
            'SKAGERRAK', 'BALTIC SEA', 'GULF OF BOTHNIA', 'ENGLISH CHANNEL', 'BAY OF BISCAY',
            'EASTERN ATLANTIC', 'CENTRAL ATLANTIC'],
        features: { distant: false },
        tradeRemove: ['T16-1', 'T27-1'],
        tradeRemoveDagger: true,
        replaceIdeas: { 'Quest for the New World': 'Efficient Spies' },
        noDistantMilestones: true,
        extraElectorAreas: ['BAVARIA & SWABIA'],
        requiredBots: ['ottomans'],
        botFixedDifficulty: { ottomans: 'Very Hard' },
        botFixedPowerIncome: { ottomans: 12 },
        capitals: { ottomans: 'Constantinople' },
        ottomanBotRules: {
            landPrestige: 3,
            navalPrestige: 2,
            totalVictoryPrestige: 8,
            constantinoplePhase3Prestige: 5,
            siegeAssault: true,
            expandOnAnyDnpr: true,
            instantWin: true,
            defeatRemoveEvents: ['106-1', '106-3', '156B', '162B', '206-1', '206-2', '251B', '263B',
                '306-1', '306-2', '357B', '362B'],
        },
        missionOverrides: { '1C': { realm: 'austria', ownOnly: ['Brescia'] } },
    },
    'S4-09': {
        ...DD_BASE,
        ...WESTERN_ONLY,
        requiredBots: ['france', 'austria'],
        soloBotReplacements: { austria: ['denmark', 'spain'], france: ['england'] },
        botEventReplacements: {
            france: { '104-1': '103-1', '104-2': '103-2', '204-1': '203-1', '204-2': '203-2', '304-1': '303-1', '304-2': '303-2' },
            austria: {
                denmark: { '101-1': '108-1', '101-2': '108-2', '201-1': '208-1', '201-2': '208-2', '301-1': '308-1', '301-2': '308-2' },
                spain: { '101-1': '102-1', '101-2': '102-2', '201-1': '202-1', '201-2': '202-2', '301-1': '302-1', '301-2': '302-2' },
            },
        },
    },
    'S4-10': {
        ...DD_BASE,
        startingGovernmentForms: { 'teutonic-order': 'Theocracy' },
        requiredBots: ['poland', 'lithuania'],
        soloBotReplacements: { poland: ['sweden'], lithuania: ['muscovy'] },
        botEventReplacements: {
            poland: { '107-1': '109-1', '107-2': '109-2', '207-1': '209-1', '207-2': '209-2', '307-1': '309-1', '307-2': '309-2' },
            lithuania: { '125-1': '105-1', '125-2': '105-2', '225-1': '205-1', '225-2': '205-2', '325-1': '305-1', '325-2': '305-2' },
        },
        twoPaths: true,
    },
};

/** One named heading, bounded by the next heading of equal or higher level.
 * In particular, the base ## Event Decks cannot absorb ### decks of a variant. */
export function scenarioSection(text, name, level) {
    const re = new RegExp('^' + '#'.repeat(level) + ' ' + name + '\\s*$', 'im');
    const match = re.exec(text);
    if (!match) return '';
    const rest = text.slice(match.index + match[0].length);
    const end = new RegExp('^#{1,' + level + '} ', 'm').exec(rest);
    return end ? rest.slice(0, end.index) : rest;
}

/** Deck markers change the origin of subsequent labels. Underlining identifies
 * starting candidates, never silently an entire dealt hand. */
export function scenarioMissionDecks(text, named) {
    const decks = {}, completed = {};
    for (const line of text.split('\n')) {
        const row = /^\s*-?\s*(?:\*\*)?›([^:<]+):\**\s*(.+)$/.exec(line);
        if (!row) continue;
        const realm = named(row[1].replace(/\*/g, '').replace(/\s*\(.*$/, '').trim());
        if (!realm) continue;
        let body = row[2];
        const done = /\((?:completed:\s*)?((?:\d[A-Z][,\s]*)+)\)/i.exec(body);
        if (done) { completed[realm] = done[1].match(/\d[A-Z]/g) || []; body = body.slice(0, done.index); }
        if (/^None\b/i.test(body)) { decks[realm] = []; continue; }
        let deck = 'native';
        const cards = [];
        for (const token of body.matchAll(/(Native|Generic|Gen\.?)\s*:\s*|(<u>\s*)?(\d[A-Z](?:\(\d+\))?)(?:\s*<\/u>)?/gi)) {
            if (token[1]) { deck = /^Native$/i.test(token[1]) ? 'native' : 'generic'; continue; }
            cards.push({ deck, label: token[3].toUpperCase(), start: !!token[2] });
        }
        if (cards.length) decks[realm] = cards;
    }
    return { decks, completed };
}

export function scenarioEventDecks(text) {
    const section = scenarioSection(text, 'Event Decks?', 2) || scenarioSection(text, 'Event Decks?', 3);
    const ageNo = { I: 1, II: 2, III: 3, IV: 4 }, out = [];
    // Parentheses on S2-07 contain an alternative Bot, NOT extra base cards.
    // Escaped asterisks (`169B\*`) in DD tables mark optional variants.
    const ids = cell => (cell.replace(/\\\*/g, '').replace(/\([^)]*\)/g, '').match(/\b\d{2,3}[AB]?(?:-\d)?\b/g) || [])
        .map(id => id === '44-1' ? '44A-1' : id === '44-2' ? '44A-2' : id);
    for (const line of section.split('\n')) {
        const cells = line.split('|').slice(1, -1);
        if (cells.length < 3) continue;
        const age = /Age\s+(IV|III|II|I)\b/.exec(cells[0]);
        if (age) out.push({ age: ageNo[age[1]], first: ids(cells[1]), second: ids(cells[2]), optional: /optional/i.test(cells[0]) });
    }
    if (!out.length) {
        for (const m of section.matchAll(/\*\*Age\s+(IV|III|II|I)(?::\*\*|\*\*\s*[—–-][^:]*:)\s*([^\n]+)/g)) {
            out.push({ age: ageNo[m[1]], first: ids(m[2]), second: [], optional: false });
        }
    }
    return out.length ? out.filter(d => !d.optional) : null;
}

/** S2-04 has separately shuffled ROUNDS, not the two halves of one Age. */
export function scenarioRoundEvents(text) {
    const section = scenarioSection(text, 'Event Decks?', 2);
    const rounds = [];
    for (const line of section.split('\n')) {
        const m = /^\|\s*(\d+)(?:st|nd|rd|th) Round\s*\|([^|]+)\|/.exec(line);
        if (m) rounds.push({ round: Number(m[1]), cards: m[2].match(/\b\d{2,3}[AB]?(?:-\d)?\b/g) || [] });
    }
    return rounds;
}

/** Convert the prose setup blocks in Book I to the same columns as Book II. */
export function scenarioSetupRows(text) {
    const parts = text.split(/^###\s+›?(?=[A-Z])/m).slice(1);
    return parts.map(part => {
        const [head, ...lines] = part.split('\n');
        const end = lines.findIndex(l => /^#{1,3} /.test(l));
        const body = (end < 0 ? lines : lines.slice(0, end)).join('\n').replace(/~~[^~]*~~/g, '');
        const field = name => (new RegExp('\\*\\*' + name + ':\\*\\*\\s*([^\\n]+)').exec(body) || [])[1] || '';
        const clean = value => value.replace(/\*\*/g, '').replace(/Not on Setup Card:\s*/g, '');
        const provinces = clean(field('Provinces')).replace(/\[Town\]/g, 't').replace(/\[Vassal token\]/g, 'v');
        if (!provinces) return '';
        const relations = clean(field('State Religion') + '; ' + field('Relations'))
            .replace(/Distant\s+/g, '').replace(/\[Core(?: tokens?)?\]/g, 'F');
        let military = clean(field('Military'));
        // The Dutch fleet lists eight sea zones once, with a shared unit count.
        const each = /(\d+) L\. Ships? in each of:\s*(.+)$/.exec(military);
        if (each) military = military.slice(0, each.index) + each[2].split(',').map(sea => sea.trim() + ' (' + each[1] + ' L. Ship)').join(', ');
        return '| ›' + head + ' | ' + provinces + ' | ' + clean(field('Influence')) + ' | Imperial [Influence]: '
            + clean(field('Imperial Influence')) + ' | State Religion: ' + relations
            + ' | <: ' + field('Colonists') + ' | ' + field('Merchants') + ' | ' + military + ' |';
    }).filter(Boolean).join('\n');
}

/** Shared opening facts read from bounded setup paragraphs, not later variants. */
export function scenarioOpening(text, named, areaName) {
    const setup = scenarioSection(text, '(?:Setup Instructions|Setup Notes)', 2);
    const empScope = setup + '\n' + scenarioSection(text, 'Scenario-specific Rules', 2);
    const emp = /›([^\n]+?) is the Emperor(?:\s+of the HRE)?[,\s]*\(?starting\s+(?:at|with)\s+\+(\d)|›([^\n]+?) is the Emperor(?:\s+of the HRE)?[,\s]*(?:\(?\s*with\s*\+)(\d)/i.exec(empScope)
        || /›([^\n]+?)\s*\([^)]*DNPR[^)]*\)\s*is the Emperor[^+\n]*\+(\d)/i.exec(empScope);
    const empRealm = emp ? (emp[1] || emp[3] || emp[5] || '').replace(/\s*\([^)]*\)/g, '').trim() : '';
    const empAuth = emp ? Number(emp[2] || emp[4] || emp[6] || 0) : 0;
    const left = /Place \[Not HRE\] in ([^.]+)\./i.exec(setup);
    const notHre = left ? left[1].split(/,|\band\b/).map(areaName).filter(Boolean) : [];
    const faiths = {};
    for (const m of scenarioSection(setup, 'Religion', 3).matchAll(/([A-Za-z &]+) is (Catholic|Protestant)/g)) {
        const area = areaName(m[1]); if (area) faiths[area] = m[2].toLowerCase();
    }
    const ideaBullet = /-\s*\*\*Ideas on Display[^\n]*\*\*[^\n]*((?:\n\s+-[^\n]*)+)/i.exec(setup);
    const ideaText = scenarioSection(setup, 'Ideas on Display[^\n]*', 3) || (ideaBullet ? ideaBullet[0] : '');
    const IDEA_ALIAS = {
        QftNW: 'Quest for the New World',
        'Benign Diplomats': 'Benign Diplomas',
        'Shrewd Commerce Practice': 'Shrewd Trade Practices',
        'Tercios/Jannissaries': 'Tercios/Janissaries',
    };
    const ideas = [];
    for (const m of ideaText.matchAll(/(?:“([^”]+)”|"([^"]+)")(?:\s*\(([^)]+)\))?/g)) {
        const rawTitle = (m[1] || m[2] || '').trim();
        const rawOwners = (m[3] || '').replace(/\s*\[sic[^\]]*\]/gi, '').trim();
        const owners = !rawOwners || /^none$/i.test(rawOwners) ? []
            : /\ball\b/i.test(rawOwners) ? ['all']
            : rawOwners.split(/,|\band\b/i).map(t => named(t.replace(/›/g, '').trim())).filter(Boolean);
        const except = /except\s*›([^,]+)/.exec(rawOwners);
        ideas.push({ title: IDEA_ALIAS[rawTitle] || rawTitle, owners,
            except: except ? named(except[1]) : null });
    }
    const rows = ideaText ? (/4\s*[x×]\s*3/i.test(ideaText) || /4 x 3/.test(setup) ? 4 : 3) : null;
    const extraBullet = /-\s*\*\*Extra NPR Manpower:\*\*\s*([^\n]+)/i.exec(text);
    const extra = scenarioSection(setup, 'Extra NPR Manpower', 3) || (extraBullet ? extraBullet[1] : '');
    const list = /tokens? on ([^.]+)\./.exec(extra);
    const extraNpr = list && !/Capital Areas?/i.test(list[1])
        ? list[1].split(/,|\band\b/).map(t => t.replace(/^all their Provinces in\s+/i, '').trim()).filter(Boolean)
        : [];
    return { emperor: emp && empRealm ? { realm: named(empRealm), authority: empAuth } : null,
        notHre, faiths, ideas, rows, extraNpr };
}

// The solo scenarios print their own twelve tiered Missions, not a two-card
// hand drawn from the Realm deck. The prose below is read from that same page;
// only the executable requirements/rewards are recorded here.
const fx = (op, args = {}) => ({ op, ...args });
const gain = values => fx('gain', { values });
const areas = (...names) => ({ kind: 'areas', names });
const claim = (selector, count = 'all', upTo = false) => fx('claim', { selector, count, upTo });
const may = (...steps) => fx('choice', { choices: [{ id: 'yes', steps: steps.flat() }, { id: 'no', steps: [] }] });
const either = (...steps) => fx('choice', { choices: steps.map((s, i) => ({ id: String(i), steps: [s].flat() })) });
const when = (condition, ...steps) => fx('if', { condition, steps });
const action = (action, args = {}) => fx('action', { action, ...args });
const expand = names => fx('expand', { selector: { kind: 'nodes', ...(names ? { names } : {}) }, count: 1 });
const seaClaim = (...seas) => claim({ kind: 'areas', seas }, 1);
const power = amount => fx('power', { amount });
const imperialUnrest = () => fx('unrest', { selector: { kind: 'towns', owner: 'emperor' }, count: 3, upTo: true });
const SOLO_MISSIONS = {
    'S2-06': {
        '1A': [{ fullAreas: ['GREECE', 'MACEDONIA & THRACE'], vassals: true }, [fx('core', { selector: areas('MACEDONIA & THRACE') }), claim(areas('SERBIA & ALBANIA', 'WALLACHIA & BULGARIA')), gain({ manpowerBonus: 1 })]],
        '1B': [{ trade: { power: 6 } }, [may(fx('pay', { values: { adm: 1 } }), expand(['Black Sea', 'Alexandria']))]],
        '2A': [{ all: [{ count: 7, areasBySea: ['AEGEAN SEA'] }, { count: 4, areas: ['GREECE', 'AEGEAN ARCHIPELAGO'] }, { peace: true }] }, [claim(areas('CYPRUS', 'SICILY')), seaClaim('BLACK SEA')]],
        '2B': [{ count: 6, areas: ['DALMATIA', 'CROATIA & BOSNIA', 'SERBIA & ALBANIA', 'WALLACHIA & BULGARIA'] }, [claim(areas('VENETIA', 'NAPLES', 'CENTRAL ITALY'))]],
        '2C': [{ faithAreas: ['NORTHERN ANATOLIA', 'AYDIN', 'RUM', 'KARAMAN'], count: 2 }, [claim(areas('SYRIA', 'PALESTINE'))]],
        '3A': [{ owns: ['Napoli'], vassals: true }, [claim(areas('CORSICA & SARDINIA', 'SICILY'))]],
        '3B': [{ owns: ['Venezia'], occupied: true }, [fx('reduceTown', { selector: { kind: 'towns', owner: 'any', names: ['Venezia'], includeOccupied: true } }), gain({ ducats: 15 })]],
        '3C': [{ owns: ['Al-Quds'] }, [claim(areas('EGYPT')), when({ faith: 'orthodox' }, fx('draw')), when({ faith: 'catholic' }, gain({ cardinal: 1 }))]],
        '3D': [{ owns: ['Roma'] }, [claim(areas('LOMBARDY'))]],
        '4A': [{ owns: ['Roma', 'Constantinople', 'Iskandariyya', 'Halab', 'Al-Quds'] }, [fx('convertChristianRealm')]],
        '4B': [{ coastalEach: ['WESTERN MEDITERRANEAN', 'GULF OF LION', 'CENTRAL MEDITERRANEAN', 'ADRIATIC SEA', 'EASTERN MEDITERRANEAN', 'AEGEAN SEA'], count: 4, vassals: true }, [gain({ ducats: 2 }), may(expand())]],
        '4C': [{ all: [{ count: 4, areas: ['ANDALUCIA', 'ARAGON', 'CASTILE'] }, { count: 4, areas: ['AQUITAINE', 'LANGUEDOC', 'BURGUNDY', 'LOIRE', 'SEINE'] }] }, [claim(areas('ANDALUCIA', 'ARAGON', 'CASTILE', 'AQUITAINE', 'LANGUEDOC', 'BURGUNDY', 'LOIRE', 'SEINE'), 4, true)]],
    },
    'S2-07': {
        '1A': [{ spentSpyNetwork: true }, [fx('botCards', { count: 3, discard: true })]],
        '1B': [{ annexRealm: ['saxony', 'bavaria', 'switzerland'] }, [either(fx('influence', { amount: 3, selector: { kind: 'areas' } }), gain({ dip: 2 }))]],
        '1C': [{ trade: { power: 3, nodes: ['Saxony', 'Wien'] } }, [action('trade')]],
        '2A': [{ vassalTokens: 10 }, [imperialUnrest()]],
        '2B': [{ fleet: { galley: 6, heavyShip: 1 } }, [claim({ kind: 'areas', near: 'self', seaOnly: true }, 1), action('naval')]],
        '2C': [{ shipsByRealm: { type: 'lightShip', count: 3, realm: 'england' } }, [either(action('trade'), fx('removePirates', { count: 2 }))]],
        '2D': [{ trade: { power: 3, nodes: ['Adriatic Sea'] } }, [either(gain({ dip: 2 }), seaClaim('ADRIATIC SEA'))]],
        '3A': [{ owns: ['Venezia'] }, [either(gain({ mil: 2 }), fx('develop', { selector: { kind: 'towns', owner: 'self', small: true, coastal: true }, count: 1 }))]],
        '3B': [{ cores: ['ottomans', 'sweden'], count: 3, vassals: true }, [power(3)]],
        '3C': [{ trade: { power: 3, nodes: ['English Channel'] } }, [claim({ kind: 'areas', seas: ['ENGLISH CHANNEL', 'NORTH SEA'] }, 2)]],
        '4A': [{ allVassals: true }, [imperialUnrest()]],
        '4B': [{ originalElectors: true }, [power(3)]],
    },
    'S3-05': {
        '1A': [{ realmsEliminated: ['quillacos', 'charcas', 'mapuche'] }, [fx('incaFormEmpire')]],
        '2A': [{ ownsAny: ['Amazonas', 'Minas Gerais'] }, [claim(areas('AMAZONAS', 'MINAS GERAIS'), 1)]],
        '2B': [{ owns: ['Mexico'] }, [claim({ kind: 'areas', near: ['MEXICO'], vacant: true }, 1)]],
        '2C': [{ adjacentMainMapRealm: true }, [fx('incaAdoptWestern')]],
        '3A': [{ ideasByDeck: { adm: 1 } }, [fx('incaLiftLimit', { limit: 'admin' }), fx('appoint', { role: 'advisor', source: 'discard', free: true })]],
        '3B': [{ ideasByDeck: { dip: 1 } }, [fx('incaLiftLimit', { limit: 'diplo' }), fx('incaPlaceMerchants'), action('trade')]],
        '3C': [{ ideasByDeck: { mil: 1 } }, [fx('incaLiftLimit', { limit: 'military' }), fx('incaMilitaryBonus')]],
        '4A': [{ ideasByDeck: { adm: 1, dip: 1, mil: 1 } }, [gain({ adm: 1, dip: 1, mil: 1 })]],
        '5A': [{ ownsContinent: 'Дальний Восток и Австралия' }, [gain({ colonists: 2, ducats: 5 })]],
        '5B': [{ ownsMainMap: true, vassals: true }, [claim({ kind: 'areas', near: 'self', mainMap: true }, 1)]],
        '6A': [{ trade: { power: 4, nodes: ['Indian Ocean'] } }, [expand(['North America', 'South America'])]],
        '6B': [{ ownsMainMapDnprCapital: true, vassals: true }, [fx('incaDrawTwoCards')]],
        '7A': [{ shipsAcrossContinents: true }, [expand(), either(action('naval'), action('trade'))]],
        '7B': [{ soleOwnerContinent: 'Америка' }, [fx('incaMonarchyReward')]],
        '8C': [{ ownsStartOfEachOtherPr: true }, [fx('incaAwakenReward')]],
    },
};
export function scenarioTierMissions(text, id) {
    const spec = SOLO_MISSIONS[id]; if (!spec) return [];
    const realm = id === 'S2-06' ? 'byzantium' : id === 'S2-07' ? 'ulm' : 'inca';
    const book = id.startsWith('S3-') ? 'iii' : 'ii';
    return Object.entries(spec).map(([mark, [condition, script]]) => {
        const escaped = mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const block = new RegExp('^- \\*\\*' + escaped + ' ([^\\n]+)\\n([\\s\\S]*?)(?=^- \\*\\*|^##|(?![\\s\\S]))', 'm').exec(text);
        if (!block) throw new Error(id + ': missing tier Mission ' + mark);
        const heading = block[1], body = block[2];
        const title = heading.replace(/[“”"«»]/g, '').replace(/\s*[–—-]\s*(?:Lose\s+)?\d+.*$/, '').trim();
        const pm = /[–—-]\s*(Lose\s+)?(\d+)/.exec(heading);
        const prestige = pm ? (pm[1] ? -Number(pm[2]) : Number(pm[2])) : NaN;
        const requirement = /(?:Requirements|R):\s*([^\n]+)/.exec(body)?.[1];
        const effect = /(?:Effects|E):\s*([^\n]+)/.exec(body)?.[1];
        if (Number.isNaN(prestige) || !requirement || !effect) throw new Error(id + '/' + mark + ': incomplete tier Mission');
        return { id: id + '-' + mark, realm, tier: Number(mark[0]), mark, title, prestige,
            requirement, condition, reward: { text: effect, script }, source: `scenarios/scenarios-${book}-${id.toLowerCase()}.md` };
    });
}
