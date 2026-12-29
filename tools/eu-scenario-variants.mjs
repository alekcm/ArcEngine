// Printed optional variants of every Scenario page, transcribed from the Scenario
// booklets (EU4/transcription/scenarios/*.md, dd/dd-s4-*.md, dd/dd-variants.md).
// This module never runs in the browser: `eu-extract.mjs` attaches the parsed
// records to `scenarios.json` → `EU_DATA.scenarios.scenarios[].variants`, and
// `EURules.scenarioOf()` applies the ones the host picked in the lobby.
//
// One record per printed heading. Fields (all optional):
//   id, title, source      — the heading as printed and the file it stands in
//   group                  — variants of one group are mutually exclusive
//                            ('players': the roster; 'length': how many Ages …)
//   requires               — the add-on the page names (deluxe, extraBotDecks,
//                            extraPlayerSet, flavorPack1, flavorPack2, scenariosIII)
//   remove: [realmId]      — "taking out ›Austria as a PR"
//   add: [{realm, order, colour, cardinal, card, bot, nativeMissions,
//          genericMissions}] — "adding ›Denmark as a PR (4th in Turn order, …)"
//   replace: [{out, in, card}] — "replace ›Austria with ›Muscovy"
//   events: {age: {add, remove, swap, setAB}} — the printed per-Age lines; each
//          string is "first half / second half" exactly as the page prints it
//          ("101-1, 151B / 101-2, 159B"; swaps "11A-2 → 11A-3 / …"; `setAB`
//          replaces every A- and B-Event of the half with the listed ones)
//   dnprs: [{realm, colour}] — a Realm the variant turns into a starting DNPR
//   removeDnprs: [realmId] — a DNPR the variant removes from the page's list
//   rules: {}              — overrides merged over the page's `rules`
//   rounds / endAfterAge / extraAges — the length of the game
//   openAreas / openSeas   — Areas and Sea Zones the variant brings into play
//   closeRegions / closeAreas / closeSeas — regions (atlas names), Areas and Sea
//                            Zones the variant takes out of play (a replacement
//                            board that prints less than the base one)
//   board: {regions, areas, seas} — the variant is played on another board: the
//                            page's off-limits lists are REPLACED by these
//   startYear              — the variant uses the other side of the boards
//   tradeCards: [id]       — Trade cards the variant brings into play
//   notes: [string]        — printed rules this build applies by hand (shown in
//                            the lobby, never silently dropped)
//   manual: true           — the record is a reminder only: nothing is applied
//                            automatically beyond `notes`. Used only where the
//                            corpus lacks the source the page points at (a 1618
//                            Setup Card text, the HRE & Italy / Asian boards).
import { HRE_ITALY_1444, HRE_ITALY_OFFMAP, HRE_ITALY_FLAGS, ASIAN_EASTERN_1444 } from './eu-scenario-content.mjs';

/** DD p. 11 "The HRE & Italy Map Board" as the only board of the table: the
 * Areas, Sea Zones and regions of the base atlas it does not print are closed
 * (the same model S4-04/S4-05 use), its seven Main Flags are Off-map Realms. */
const HRE_ITALY_BOARD = { regions: HRE_ITALY_1444.closedRegions, areas: HRE_ITALY_1444.closedAreas, seas: HRE_ITALY_1444.closedSeas };
const HRE_ITALY_RULES = { board: 'hre-italy', hreItalyOffMap: HRE_ITALY_OFFMAP, offMapFlags: HRE_ITALY_FLAGS, noManpowerTokens: true, allowDdEvents: true };
/** The 1444 side of the Asian Continent board instead of the Distant Continents board:
 * the two Areas it adds (YARKAND, TIBET) and its own edges (`asianBoardExtra`,
 * read off EU4/Допчик/ddaeff23-….webp); Africa west of ETHIOPIA/KILWA, Australia,
 * Papua and the Americas are not printed on it. */
const ASIAN_BOARD_CLOSED = ['ANGOLA', 'BENIN', 'CAPE OF GOOD HOPE', 'GOLD COAST', 'KATSINA', 'KONGO', 'MALI', 'NATAL', 'SONGHAI', 'TIMBUKTU',
    'EASTERN AUSTRALIA', 'WESTERN AUSTRALIA', 'SOUTHERN AUSTRALIA', 'PAPUA'];
const ASIAN_BOARD_CLOSED_SEAS = ['NORTHWESTERN ATLANTIC', 'CARIBBEAN SEA', 'EASTERN PACIFIC', 'SOUTHEASTERN PACIFIC',
    'SOUTHWESTERN ATLANTIC', 'SOUTHEASTERN ATLANTIC', 'GREAT AUSTRALIAN BIGHT'];
const OFF_MAP_NOTE = 'Off-map Player Realms: a seated Realm whose Capital the board does not print keeps its off-board Towns/Vassals as uncapturable tokens (Tax and Manpower as on the track), recruits in its Capital Area as on the base board (the unnamed Main-Flag Area is that Area) and cannot have its Capital occupied; its Fleet Strength counts as Ports for NC.';

const S1 = 'scenarios/scenarios-i-', S2 = 'scenarios/scenarios-ii-', S3 = 'scenarios/scenarios-iii-', DD = 'dd/';

/** Shared: "One and Three Age Variants" (S1-01, S4-03 — both printed as two-Age games). */
const ONE_AGE = { id: 'one-age', title: 'One Age Variant', group: 'length', endAfterAge: 1,
    notes: ['If you plan to end the game after Age I, we recommend ›England as the First Player in Round 1 (S1-01).'] };
const THREE_AGES = { id: 'three-ages', title: 'Three Age Variant', group: 'length', extraAges: 1,
    notes: ['The optional Age III deck of the page is dealt; the variant lines marked "(Age III: …)" apply as well.'] };

export const SCENARIO_VARIANTS = {
    'S1-01': [
        { ...ONE_AGE, source: S1 + 's1-01.md' }, { ...THREE_AGES, source: S1 + 's1-01.md' },
        { id: '3p', title: '3-Player Variant', group: 'players', source: S1 + 's1-01.md',
            remove: ['austria'],
            events: { 1: { remove: '101-1, 151B / 101-2, 159B', swap: '11A-2 → 11A-3' },
                2: { remove: '201-1, 261B / 201-2, 252B', swap: '256B → 255B' },
                3: { remove: '301-1, 353B / 301-2, 358B' } },
            notes: ['When no player controls the Emperor, roll the Imperial Authority die at the end of the round.'] },
        { id: '5p', title: '5-Player Variant', group: 'players', source: S1 + 's1-01.md', requires: 'deluxe',
            add: [{ realm: 'denmark', order: 4, colour: 'purple', cardinal: 5,
                genericMissions: ['1A', '1B', '1C', '2A', '2B', '2C', '3A', '3B', '3D', '4B'], startingMissions: ['1A', '1B', '1C'] }],
            events: { 1: { add: '108-1, 154B / 108-2, 156B' }, 2: { add: '208-1, 259B / 208-2, 258B' }, 3: { add: '308-1, 355B / 308-2, 356B' } } },
        { id: 'alt-events', title: 'S1-01 with Alternative Events', group: 'events', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            events: { 1: { setAB: '11A-4, 12A-2, 13A-1, 14A-1, 157B, 165B / 11A-2, 12A-3, 13A-3, 14A-2, 163B, 170B' },
                2: { setAB: '21A-3, 22A-4, 23A-1, 24A-1, 253B, 270B / 21A-2, 22A-1, 23A-4, 24A-2, 256B, 269B' },
                3: { setAB: '31A-3, 32A-1, 33A-2, 34A-1, 353B, 371B / 31A-2, 32A-3, 33A-3, 34A-2, 351B, 365B' },
                4: { add: '41A-1, 42A-3, 43A-3, 44A-3, 451B, 459B, 401-1, 402-1, 403-1, 404-1 / 41A-2, 42A-2, 43A-2, 44A-1, 456B, 463B, 401-2, 402-2, 403-2, 404-2' } },
            notes: ['Keep all Realm-specific Events, but use these A- and B-Events instead. Age IV cards are listed for a game that continues that far.'] },
        { id: 'fp1', title: 'Flavor Pack 1: ›English Events', group: 'fp1', source: DD + 'dd-variants.md', requires: 'flavorPack1',
            events: { 1: { swap: '103-1 → 103-3 / 103-2 → 103-4' }, 3: { swap: '303-1 → 303-3' }, 4: { swap: '/ 403-2 → 403-4' } } },
        { id: 'fp2', title: 'Flavor Pack 2: ›Austrian Events', group: 'fp2', source: DD + 'dd-variants.md', requires: 'flavorPack2',
            events: { 1: { swap: '101-1 → 101-3 / 101-2 → 101-4' }, 2: { swap: '201-1 → 201-3' }, 3: { swap: '301-1 → 301-3' }, 4: { swap: '401-1 → 401-3' } } },
    ],
    'S1-02': [
        { id: '2-bots', title: 'Variant with 2 Bots', group: 'players', source: S1 + 's1-02.md', requires: 'deluxe',
            add: [{ realm: 'france', order: 5, colour: 'purple', cardinal: 2, bot: true }],
            events: { 1: { add: '104-1, 152B / 104-2, 154B' }, 2: { add: '204-1, 254B / 204-2, 262B' }, 3: { add: '304-1, 354B / 304-2, 359B' } } },
        { id: 'hre-italy-map', title: 'S1-02 on HRE & Italy Map', group: 'map', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            board: HRE_ITALY_BOARD, rules: HRE_ITALY_RULES,
            notes: ['Played on the 1444-side of the HRE & Italy Map Board with only minor adjustments, such as dropping all the +1 Manpower tokens.'] },
    ],
    'S1-03': [
        { id: '3p', title: '3-Player Variant', group: 'players', source: S1 + 's1-03.md',
            remove: ['france'],
            dnprs: [{ realm: 'france', colour: 'blue' }], removeDnprs: ['austria'],
            rules: { dnprProvinces: { france: ['Paris', 'Rennes', 'Nantes', 'Maine', 'Normandie', 'Caux', 'Picardie', 'Artois', 'Bordeaux', 'Anjou', 'Bourgogne', 'Provence'] } },
            events: { 1: { remove: '/ 104-2, 156B' }, 2: { remove: '204-1, 257B / 204-2, 254B' }, 3: { remove: '304-1, 351B / 304-2, 357B' } },
            notes: ['›France instead of ›Austria as a DNPR: count all ›French Core Provinces as part of this DNPR\'s Realm; blue DNPR tokens on Paris (C), Rennes, Nantes, Maine, Normandie, Caux, Picardie, Artois, Bordeaux, Anjou, Bourgogne, and Provence.'] },
    ],
    'S1-04': [
        { id: '2p-no-bots', title: '2-Player Variant with no Bots', group: 'players', source: S1 + 's1-04.md',
            remove: ['austria', 'england'], rules: { twoPlayers: true },
            events: { 2: { swap: '201-1, 203-1 → 255B, 259B / 201-2, 203-2, 256B, 262B → 252B, 254B, 258B, 261B' },
                3: { swap: '301-1, 303-1, 353B → 357B, 360B, 361B / 301-2, 303-2, 356B → 351B, 355B, 359B' } },
            notes: ['When no player controls the Emperor, roll the Imperial Authority die at the end of the round. Each player takes two Events per round. The first to pass gets three ducats; the other can take up to two more turns before passing.'] },
        { id: '3p', title: '3-Player Variant', group: 'players', source: S1 + 's1-04.md',
            remove: ['england'], dnprs: [{ realm: 'england', colour: 'pink' }],
            events: { 2: { remove: '203-1, 260B / 203-2, 256B' }, 3: { remove: '303-1, 352B / 303-2, 356B' } } },
    ],
    'S1-05': [
        { id: 'team-6p', title: 'S1-05: Team Variant (6 Players)', group: 'players', source: S2 + 's2-01.md',
            add: [{ realm: 'england', order: 1, colour: 'red', card: '003-2', genericMissions: ['1A', '1B', '1C', '2A', '2B', '2C', '2D', '3A', '3B', '3F', '3G'] },
                { realm: 'aragon', order: 6, colour: 'purple', cardinal: 4, card: '018-2' }],
            order: ['england', 'austria', 'castile', 'netherlands', 'france', 'aragon'],
            rounds: 8,
            events: { 3: { setAB: '31A-1, 32A-1, 33A-1, 34A-1, 353B, 355B, 360B, 301-1, 302-1, 303-1, 304-1, 311-1 / 31A-2, 32A-2, 33A-2, 34A-2, 351B, 357B, 362B, 301-2, 302-2, 303-2, 304-2, 311-2' },
                4: { setAB: '41A-1, 42A-1, 43A-1, 44A-1, 451B, 452B, 455B, 401-1, 402-1, 403-1, 404-1, 411-1 / 41A-2, 42A-2, 43A-2, 44A-2, 456B, 457B, 458B, 401-2, 402-2, 403-2, 404-2, 411-2' } },
            powerStruggles: ['The Italian Wars', "Thirty Years' War", 'Distant Trade', 'War of Spanish Succession', 'Seven Years\' War'],
            rules: { eventDisplay: 6, noMissionsFor: ['aragon'], powerStruggleDraw: 4, shufflePowerStruggles: true,
                teams: [['castile', 'aragon']], permanentAlliances: [['castile', 'aragon']], interregnumSharesDow: { castile: 'aragon' },
                realmNames: { castile: 'Spain I', aragon: 'Spain II' }, eventRealms: { spain: 'castile', castile: 'castile', aragon: 'aragon' } },
            notes: ['›Spain I and ›Spain II play as a Team: the historical Rulers of ›Castile/›Spain Events always go to ›Spain I; an Event naming ›Castile/›Spain goes to the Team member who alone can pay its cost or be hit by it, otherwise ›Spain I (first in Turn order) names the receiving member.'] },
    ],
    'S1-06': [
        { id: '3-bots', title: 'Variant with 3 Bots', group: 'players', source: S1 + 's1-06.md', requires: 'extraBotDecks',
            add: [{ realm: 'poland', order: 2, colour: 'purple', cardinal: 4, card: '007-1', bot: true }],
            rules: { noManpowerTokens: true },
            events: { 1: { add: '107-1, 153B / 107-2, 156B' }, 2: { add: '207-1, 256B / 207-2, 257B' }, 3: { add: '307-1, 355B / 307-2, 351B' } },
            notes: ['Include the Eastern Europe map board. Do not place any +1 Manpower tokens on setup.'] },
        { id: 'hre-italy-map', title: 'S1-06 on HRE & Italy Map', group: 'map', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            board: HRE_ITALY_BOARD, rules: { ...HRE_ITALY_RULES, offMapPlayers: ['denmark'] },
            notes: ['Played on the 1444-side of the HRE & Italy Map Board, dropping all the +1 Manpower tokens; DenmarkBot is set up as an Off-map Player Realm.', OFF_MAP_NOTE] },
    ],
    'S2-01': [
        { id: 'end-age-2', title: 'Shorter Variant: end after Age II', group: 'length', source: S2 + 's2-01.md', endAfterAge: 2 },
        { id: 'end-age-3', title: 'Shorter Variant: end after Age III', group: 'length', source: S2 + 's2-01.md', endAfterAge: 3 },
        { id: 'alt-events', title: 'S2-01 with Alternative Events', group: 'events', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            events: { 1: { setAB: '11A-4, 12A-2, 13A-3, 14A-1, 157B, 158B, 165B, 166B / 11A-2, 12A-3, 13A-1, 14A-2, 159B, 162B, 167B, 169B' },
                2: { setAB: '21A-3, 22A-3, 23A-1, 24A-1, 251B, 266B, 267B, 270B / 21A-2, 22A-4, 23A-4, 24A-2, 252B, 265B, 269B, 271B' },
                3: { setAB: '31A-3, 32A-1, 33A-2, 34A-4, 353B, 365B, 369B, 371B / 31A-2, 32A-3, 33A-3, 34A-2, 351B, 362B, 367B, 368B' },
                4: { setAB: '41A-3, 42A-3, 43A-1, 44A-3, 451B, 455B, 459B, 467B / 41A-2, 42A-2, 43A-3, 44A-1, 457B, 458B, 461B, 463B' } },
            notes: ['Keep all Realm-specific Events, but use these A- and B-Events instead. Where the page prints "or" (166B or 168B; 14A-2 or 14A-4; 162B or 170B; 252B or 253B) the first card is used.'] },
        { id: 'fp1', title: 'Flavor Pack 1: ›English Events', group: 'fp1', source: DD + 'dd-variants.md', requires: 'flavorPack1',
            events: { 1: { swap: '103-1 → 103-3 / 103-2 → 103-4' }, 3: { swap: '303-1 → 303-3' }, 4: { swap: '/ 403-2 → 403-4' } } },
        { id: 'fp2', title: 'Flavor Pack 2: ›Austrian Events', group: 'fp2', source: DD + 'dd-variants.md', requires: 'flavorPack2',
            events: { 1: { swap: '101-1 → 101-3 / 101-2 → 101-4' }, 2: { swap: '201-1 → 201-3' }, 3: { swap: '301-1 → 301-3' }, 4: { swap: '401-1 → 401-3' } } },
    ],
    'S2-02': [
        { id: '3p', title: '3-Player Variant', group: 'players', source: S2 + 's2-02.md',
            remove: ['poland'],
            events: { 1: { remove: '107-1, 158B / 107-2, 160B' }, 2: { remove: '207-1, 264B / 207-2, 263B' },
                3: { remove: '307-1, 360B / 307-2, 354B' }, 4: { remove: '407-1, 454B / 407-2, 458B' } } },
        { id: '5p-denmark', title: '5-Player Variant: ›Denmark', group: 'players', source: S2 + 's2-02.md',
            add: [{ realm: 'denmark', order: 3, cardinal: 3 }], openSeas: ['NORTH SEA'], openTradeNodes: ['North Sea'],
            events: { 1: { add: '108-1, 154B / 108-2, 159B' }, 2: { add: '208-1, 254B / 208-2, 258B', swap: '/ 262B → 259B' },
                3: { add: '308-1, 355B / 308-2, 362B' }, 4: { add: '408-1, 455B / 408-2, 456B' } } },
        { id: '5p-sweden', title: '5-Player Variant: ›Sweden', group: 'players', source: S2 + 's2-02.md',
            add: [{ realm: 'sweden', order: 3, cardinal: 3 }], openSeas: ['NORTH SEA'], openTradeNodes: ['North Sea'],
            events: { 1: { add: '109-1, 154B / 109-2, 159B' }, 2: { add: '209-1, 254B / 209-2, 258B', swap: '/ 262B → 259B' },
                3: { add: '309-1, 355B / 309-2, 362B' }, 4: { add: '409-1, 455B / 409-2, 456B' } } },
        { id: '5p-mamluks', title: '5-Player Variant: ›Mamluks', group: 'players', source: S2 + 's2-02.md',
            add: [{ realm: 'mamluks', order: 2, nativeMissions: ['1D', '2A', '2H', '4O'], genericMissions: ['1A', '1C', '2G', '3A', '3G', '3H', '3M', '5A'] }],
            openAreas: ['ALGIERS', 'NORTH SAHARA'], openSeas: ['WESTERN MEDITERRANEAN'], openTradeNodes: ['Genoa', 'Maghreb'],
            tradeCards: ['T04-1', 'T06-1', 'T11-1', 'T11-2', 'T14-1', 'T21-2', 'T22-1'],
            events: { 1: { add: '115-1, 154B / 115-2, 159B' }, 2: { add: '215-1, 260B / 215-2, 254B' },
                3: { add: '315-1, 355B / 315-2, 362B' }, 4: { add: '415-1, 455B / 415-2, 456B' } } },
        { id: '6p', title: '6-Player Variant', group: 'players', source: S2 + 's2-02.md',
            add: [{ realm: 'mamluks', order: 2, colour: 'red', nativeMissions: ['1D', '2A', '2H', '4O'], genericMissions: ['1A', '1C', '2G', '3A', '3G', '3H', '3M', '5A'] },
                { realm: 'denmark', order: 4, colour: 'blue', cardinal: 3 }],
            order: ['ottomans', 'mamluks', 'austria', 'denmark', 'poland', 'muscovy'],
            openAreas: ['ALGIERS', 'NORTH SAHARA'], openSeas: 'all', openTradeNodes: ['North Sea', 'Genoa', 'Maghreb'],
            tradeCards: ['T04-1', 'T06-1', 'T11-1', 'T11-2', 'T14-1', 'T21-2', 'T22-1'],
            events: { 1: { add: '108-1, 115-1, 154B, 156B / 108-2, 115-2, 155B, 159B' },
                2: { add: '208-1, 215-1, 257B, 260B / 208-2, 215-2, 254B, 258B', swap: '/ 262B → 259B' },
                3: { add: '308-1, 315-1, 355B, 358B / 308-2, 315-2, 357B, 362B' }, 4: { add: '408-1, 415-1, 451B, 455B / 408-2, 415-2, 456B, 457B' } },
            notes: ['We recommend that all Sea Zones, as well as the America map and all the Trade Nodes in the 5-player variants, also be in play. The America map stays off in this build.'] },
        { id: 'asian-map', title: 'S2-02 with Asian Continent Map', group: 'map', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            closeRegions: ['Америка'], closeAreas: ASIAN_BOARD_CLOSED, closeSeas: ASIAN_BOARD_CLOSED_SEAS,
            rules: { asianBoardExtra: ASIAN_EASTERN_1444.asianBoardExtra },
            notes: ['Played using the 1444-side of the Asian Continent Map Board instead of the normal Distant Continents Map Board: YARKAND and TIBET join the map with the board\'s own connections; the Americas, Australia, Papua and Africa west of ETHIOPIA–KILWA are not printed on it.'] },
    ],
    'S2-03': [
        { id: 'team-6p', title: 'S2-03: Team Variant (6 Players)', group: 'players', source: S2 + 's2-03.md',
            startYear: 1618, startAge: 3, rounds: 8,
            add: [{ realm: 'aragon', order: 6, colour: 'white', cardinal: 4, card: '018-2' }, { realm: 'mamluks', order: 5, colour: 'purple', card: '015-2' }],
            order: ['venice', 'ottomans', 'castile', 'france', 'mamluks', 'aragon'],
            curia: ['castile', 'venice', 'france', 'aragon'],
            openAreas: ['ROYAL HUNGARY', 'HUNGARIAN PLAIN', 'TRANSYLVANIA'],
            events: { 3: { setAB: '31A-1, 32A-1, 33A-1, 34A-3, 354B, 355B, 358B, 302-1, 304-1, 306-1, 314-1, 315-1 / 31A-2, 32A-2, 33A-2, 34A-2, 351B, 357B, 359B, 302-2, 304-2, 306-2, 314-2, 315-2' },
                4: { setAB: '41A-1, 42A-1, 43A-1, 44A-1, 451B, 452B, 454B, 402-1, 404-1, 406-1, 414-1, 415-1 / 41A-2, 42A-2, 43A-2, 44A-2, 453B, 456B, 458B, 402-2, 404-2, 406-2, 414-2, 415-2' } },
            rules: { eventDisplay: 6, noMissions: true, tradeAllInPlay: true, extraPower: 3, powerCap: 5,
                extraUnits: { venice: [{ where: 'ADRIATIC SEA', type: 'galley', count: 3 }] },
                teams: [['castile', 'aragon'], ['france', 'venice'], ['ottomans', 'mamluks']],
                permanentAlliances: [['castile', 'aragon'], ['france', 'venice'], ['ottomans', 'mamluks']],
                interregnumSharesDow: { castile: 'aragon', ottomans: 'mamluks' }, noCrossTeamAlliances: true,
                realmNames: { castile: 'Spain I', aragon: 'Spain II', ottomans: 'Ottomans I', mamluks: 'Ottomans II' },
                eventRealms: { spain: 'castile', castile: 'castile', aragon: 'aragon', ottomans: 'ottomans', mamluks: 'mamluks' },
                objectives: ['Baleares', 'Creta', 'Cyprus', 'Firenze', 'Genova', 'Gibraltar', 'Malta', 'Provence', 'Rhodes', 'Tangiers'], objectivesTeam: 5 },
            notes: ['Three Teams on the 1618 side from the beginning of Age III; no PR may Ally with a member of another Team; Spain as in the S1-05 Team Variant; ›Mamluk Events read ›Mamluks as ›Ottomans II. Whichever Team Owns (or Controls) 5 of Baleares, Creta, Cyprus, Firenze, Genova, Gibraltar, Malta, Provence, Rhodes and Tangiers wins instantly — check by hand if the engine does not stop the game.'] },
    ],
    'S2-06': [
        { id: 'more-bots', title: 'More Bots', group: 'bots', source: S2 + 's2-06.md',
            notes: ['If at the end of any Age any Bot has a Tax Income of 6 or lower, that Bot is replaced: VeniceBot → FranceBot, OttomanBot → CastileBot/SpainBot; ›Byzantium gains Prestige = (5 – current Age #) × 2 per eliminated Bot. The table runs this replacement at every Age end (scenarioReplace).'] },
    ],
    'S2-07': [
        { id: 'more-bots', title: 'More Bots', group: 'bots', source: S2 + 's2-07.md',
            notes: ['If at the end of an Age any Bot has a Tax Income of 6 or lower, that Bot is replaced with the nearest of KalmarBot, PolandBot, OttomanBot (the human picks on a tie). The table runs this replacement at every Age end (scenarioReplace).'] },
    ],
    'S3-01': [
        { id: '5p-brandenburg', title: '5-player variant: ›Brandenburg', group: 'players', source: S3 + 's3-01.md',
            add: [{ realm: 'brandenburg', cardinal: 5 }],
            events: { 1: { add: '113-1, 154B / 113-2, 159B' }, 2: { add: '213-1, 253B / 213-2, 258B' }, 3: { add: '313-1, 354B / 313-2, 358B' }, 4: { add: '413-1, 453B / 413-2, 454B' } } },
        { id: '5p-papal-states', title: '5-player variant: ›Papal States', group: 'players', source: S3 + 's3-01.md',
            add: [{ realm: 'papal-states', roma: true }],
            events: { 1: { add: '112-1, 154B / 112-2, 159B' }, 2: { add: '212-1, 253B / 212-2, 258B' }, 3: { add: '312-1, 354B / 312-2, 358B' }, 4: { add: '412-1, 453B / 412-2, 454B' } } },
    ],
    'S3-02': [
        { id: 'austria-bot', title: 'AustriaBot Variant', group: 'players', source: S3 + 's3-02.md', requires: 'extraBotDecks',
            add: [{ realm: 'austria', colour: 'purple', bot: true, coreTowns: true, armyUnits: 4 }], removeDnprs: ['austria'],
            rules: { noPlusOneEvent: true, eventDisplay: 5 },
            events: { 1: { swap: '/ 14A-2 → 101-2' }, 2: { swap: '255B → 201-2' } },
            notes: ['Place AustriaBot\'s (purple) Towns on all ›Austrian Core Provinces in the Areas in play; its Army starts with 4 Units; it goes last in the Turn order. Use 5 Events per Round (with no +1 Event).'] },
        { id: 'no-bots', title: 'No Bots Variant', group: 'players', source: S3 + 's3-02.md',
            remove: ['france', 'spain'], dnprs: [{ realm: 'france', colour: 'blue' }, { realm: 'spain', colour: 'orange' }],
            rules: { twoPlayers: true, optionalRules: ['OR9', 'OR10'], dnprInvadeUnits: 8 },
            events: { 2: { swap: '202-1 → 254B / 204-1 → 257B' } },
            notes: ['Replace all of ›FranceBot\'s Towns with blue DNPR tokens, and all of ›SpainBot\'s Towns with orange DNPR tokens. Each player takes two Events per round. The first to pass gets three ducats; the other can take up to two more turns before passing. Dynamic non-player realms can declare war, always invade with eight units, and refuse an alliance while you hold their core towns.'] },
        { id: 'hre-italy-map', title: 'S3-02 on HRE & Italy Map', group: 'map', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            board: HRE_ITALY_BOARD, rules: { ...HRE_ITALY_RULES, offMapPlayers: ['france', 'spain'],
                // 1494 ›Spain stands under the board's Aragonese Main Flag.
                hreItalyOffMap: { ...HRE_ITALY_OFFMAP, spain: HRE_ITALY_OFFMAP.aragon }, offMapFlags: { ...HRE_ITALY_FLAGS, spain: { ...HRE_ITALY_FLAGS.aragon, area: 'SPAIN MAIN FLAG' } } },
            notes: ['Uses the 1444-side of the HRE & Italy Map Board; the Bots are treated as Off-map PRs.', OFF_MAP_NOTE] },
    ],
    'S3-03': [
        { id: '4p-sweden', title: 'Variant: 4 players (›Sweden)', group: 'players', source: S3 + 's3-03.md',
            add: [{ realm: 'sweden', colour: 'green', after: 'brandenburg-prussia', card: '009-2' }],
            rules: { noPlusOneEvent: true, battlegroundAreasAdd: ['POMERANIA'] },
            events: { 3: { add: '309-1 / 309-2', remove: '351B / 355B' }, 4: { add: '409-1 / 409-2', remove: '452B / 458B' } },
            notes: ['Played without the "+1 Event". With 4 human players remove 351B, 355B (Age III) and 452B, 458B (Age IV) — this record is the 4-human-player reading.'] },
        { id: '4p-ottomans', title: 'Variant: 4 players (›Ottomans I)', group: 'players', source: S3 + 's3-03.md',
            add: [{ realm: 'ottomans', colour: 'red', order: 'last', card: '006-2' }],
            rules: { noPlusOneEvent: true },
            events: { 3: { add: '306-1 / 306-2', remove: '351B / 355B' }, 4: { add: '406-1 / 406-2', remove: '452B / 458B' } },
            notes: ['Played without the "+1 Event". With 4 human players remove 351B, 355B (Age III) and 452B, 458B (Age IV).'] },
        { id: '5p', title: 'Variant: 5 players (›Sweden and ›Ottomans I)', group: 'players', source: S3 + 's3-03.md',
            add: [{ realm: 'sweden', colour: 'green', after: 'brandenburg-prussia', card: '009-2' }, { realm: 'ottomans', colour: 'red', order: 'last', card: '006-2' }],
            rules: { noPlusOneEvent: true, battlegroundAreasAdd: ['POMERANIA'] },
            events: { 3: { add: '309-1, 306-1 / 309-2, 306-2' }, 4: { add: '409-1, 406-1 / 409-2, 406-2' } },
            notes: ['Played without the "+1 Event" (6 Events on display, including PolandBot\'s).'] },
    ],
    'S3-04': [
        { id: 'new-events', title: 'S3-04 with New Events', group: 'events', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            events: { 1: { swap: '13A-2, 154B, 156B → 13A-3, 164B, 165B' },
                2: { swap: '21A-1, 22A-1, 252B, 257B → 21A-3, 22A-4, 266B, 267B / 259B, 261B → 265B, 268B' },
                3: { swap: '31A-1, 357B → 31A-3, 370B / 358B, 361B → 365B, 372B' } } },
        { id: 'fp1', title: 'Flavor Pack 1: ›English Events', group: 'fp1', source: DD + 'dd-variants.md', requires: 'flavorPack1',
            events: { 1: { swap: '/ 103-2 → 103-4' }, 3: { swap: '303-1 → 303-3' }, 4: { swap: '/ 403-2 → 403-4' } } },
    ],
    'S3-06': [
        { id: 'solo-2-bots', title: 'Solo Variant with Two Bots', group: 'players', source: S3 + 's3-06.md',
            notes: ['›Sweden as the human player, ›Poland and ›Muscovy as Bots (seat them as Bots in the roster). When a Bot is Eclipsed the table activates AustriaBot in its place (soloBotReplacement) and remaps the Bot\'s Realm Events to the ›Austrian ones (botEventReplacements).'] },
        { id: 'solo-3-bots', title: 'Solo Variant with Three Bots', group: 'players', source: S3 + 's3-06.md', requires: 'extraBotDecks',
            add: [{ realm: 'austria', order: 4, colour: 'white', cardinal: 1, card: '001-1', bot: true }], removeDnprs: ['austria'],
            events: { 1: { add: '101-1, 154B / 101-2, 159B' }, 2: { add: '201-1, 256B / 201-2, 255B' }, 3: { add: '301-1, 353B / 301-2, 358B' } },
            notes: ['All additional rules of the Solo Variant with Two Bots apply, apart from Activating AustriaBot.'] },
        { id: '1618-start', title: '1618-Start Variant', group: 'players', source: S3 + 's3-06.md',
            startYear: 1618, closeRegions: ['Северная и Центральная Азия'],
            replace: [{ out: 'muscovy', in: 'russia' }, { out: 'poland', in: 'polish-lithuania' }],
            removeDnprs: ['austria', 'denmark'],
            rules: { startWithRulerPower: true, extraPower: 3, extraDucats: { sweden: 15 }, manpowerBonus: { sweden: 2 },
                startingWars: [['russia', 'polish-lithuania']], emperorAuthority: 1,
                noMissions: true, features: { curia: false },
                noExpansionMilestones: true, milestonesRemove: ['Gold Fever', 'Religious Diversity', 'Seize Colonies', 'Formidable Armed Forces'],
                optionalRules: ['OR9'], nprStrength: { ottomans: 36 }, eventOptions: { '363B': ['B'] },
                noResearchPrestige: true, noFinalScoring: true },
            notes: ['1618 side of the boards and Setup Cards 009-2, 005-2, 007-2. ›Ottomans (green) are the only DNPR (initial NPR Strength 36, can declare war and invade). For Tatar Raids III (363B) only option B is offered. The Additional Prestige scoring at the end of each Age is also performed at the end of Age III; no Final Scoring.'] },
    ],
    'S3-07': [
        { id: 'dd-events', title: 'S3-07 with Defying Destiny Events', group: 'events', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            rules: { noPlusOneEvent: false, eventDisplay: null, extraActionCards: false },
            events: { 1: { add: '118-1, 121-1 / 118-2, 121-2' }, 2: { add: '218-1, 221-1 / 218-2, 221-2', swap: '202-1 → 202-3' } },
            notes: ['The normal extra Event per Round returns; ignore the "Extra Action Cards" rule. Replace Starting Rulers: ADM-01-1 → 021-1, MIL-06-1 → 018-1 (by hand).'] },
        { id: 'fp1', title: 'Flavor Pack 1: ›English Events', group: 'fp1', source: DD + 'dd-variants.md', requires: 'flavorPack1',
            events: { 1: { swap: '103-1 → 103-3 / 103-2 → 103-4' }, 2: { swap: '/ 258B → 280B' } } },
    ],
    'S3-08': [
        { id: 'hre-italy-map', title: 'S3-08 on HRE & Italy Map', group: 'map', source: DD + 'dd-variants.md', requires: 'defyingDestiny',
            board: HRE_ITALY_BOARD, rules: { ...HRE_ITALY_RULES, offMapPlayers: ['denmark', 'sweden', 'france', 'aragon'],
                shipMoves: { denmark: { 'NORWEGIAN SEA': 'NORTH SEA' } }, noTradeProtectionAtStart: ['denmark', 'sweden'], manpowerTokens: ['Szepes'] },
            events: { 3: { swap: '360B, 361B → 369B, 318-1 / 31A-2, 351B, 358B → 31A-3, 366B, 372B' } },
            notes: ['Uses the 1618-side of the HRE & Italy Map Board: ›Netherlands and ›Austria as normal, the other PRs as Off-map PRs with their Armies in their Main-Flag Areas. The ›Danish Ship of the Norwegian Sea stands in the North Sea; neither it nor the ›Swedish Ship in the Skagerrak occupies a Trade Protection slot. The token printed for Szepes is applied as the +1 Manpower token Defying Destiny puts on Szepes elsewhere (S4-03). 318-1 counts as a Realm-specific Event for ›Spain II; with Flavor Pack 2 any B-Event of the 2nd half of Age III may be 381B.', OFF_MAP_NOTE] },
    ],
    'S4-01': [
        { id: 'seven-tunis', title: '7-Player Variant: ›Tunis', group: 'players', source: DD + 'dd-variants.md', requires: 'extraPlayerSet', seventh: 'tunis',
            add: [{ realm: 'tunis', colour: 'light blue', order: 4, card: '035-1', nativeMissions: 'all',
                genericMissions: ['1A(2)', '1B(2)', '2A(2)', '2H(2)', '3A', '3M', '4O(2)', '5A(2)'] }],
            events: { 1: { add: '135-1, 151B / 135-2, 163B' }, 2: { add: '235-1, 268B / 235-2, 266B' }, 3: { add: '335-1, 354B / 335-2, 357B' }, 4: { add: '435-1, 451B / 435-2, 457B' } } },
        { id: 'seven-denmark', title: '7-Player Variant: ›Denmark', group: 'players', source: DD + 'dd-variants.md', requires: 'extraPlayerSet', seventh: 'denmark',
            add: [{ realm: 'denmark', colour: 'light blue', order: 6, cardinal: 4, card: '008-1', nativeMissions: 'all' }],
            events: { 1: { add: '108-1, 151B / 108-2, 167B' }, 2: { add: '208-1, 268B / 208-2, 265B' }, 3: { add: '308-1, 360B / 308-2, 361B' }, 4: { add: '408-1, 451B / 408-2, 457B' } } },
    ],
    'S4-02': [
        { id: '3p', title: '3-Player Variant', group: 'players', source: DD + 'dd-s4-02.md',
            add: [{ realm: 'netherlands', order: 3, card: '011-1', nativeMissions: ['1D', '2A', '2H', '3B'],
                genericMissions: ['1C', '1F', '2B(2)', '2C(2)', '3A', '3H', '3K(2)', '4B'] }],
            events: { 1: { add: '111-1, 164B / 111-2, 169B' }, 2: { add: '211-1, 267B / 211-2, 269B', swap: '/ 24A-2 → 24A-3' },
                3: { add: '311-1, 352B / 311-2, 367B' }, 4: { add: '411-1, 460B / 411-2, 468B' } } },
        { id: 'bots', title: 'Variant with Bots', group: 'players', source: DD + 'dd-s4-02.md',
            add: [{ realm: 'denmark', order: 3, bot: true }, { realm: 'england', order: 4, bot: true }], removeDnprs: ['denmark', 'england'],
            events: { 1: { add: '103-1, 108-1, 152B, 164B / 103-2, 108-1, 159B, 169B' }, 2: { add: '203-1, 208-1, 267B, 269B / 203-2, 208-1, 261B, 272B' },
                3: { add: '303-1, 308-1, 355B, 358B / 303-2, 308-1, 367B, 374B' }, 4: { add: '403-1, 408-1, 451B, 462B / 403-2, 408-1, 460B, 468B' } },
            notes: ['Include the Eastern Europe map. The printed second halves repeat 108-1/208-1/308-1/408-1 (transcribed as printed; probably 108-2/208-2/308-2/408-2).'] },
    ],
    'S4-03': [
        { ...ONE_AGE, source: DD + 'dd-s4-03.md', notes: [] }, { ...THREE_AGES, source: DD + 'dd-s4-03.md' },
        { id: '3p', title: '3-Player/Solo Variant', group: 'players', source: DD + 'dd-s4-03.md',
            remove: ['mamluks'], dnprs: [{ realm: 'mamluks', colour: 'blue' }],
            events: { 1: { remove: '115-1, 160B / 115-2, 163B' }, 2: { remove: '215-1, 260B / 215-2, 263B' }, 3: { remove: '315-1, 367B / 315-2, 365B' } },
            notes: ['Solo: set up as the 3-player variant; we recommend playing as ›Persia, with ›Ottomans and ›Great Horde as Bots.'] },
        { id: '5p', title: '5-Player Variant', group: 'players', source: DD + 'dd-s4-03.md',
            add: [{ realm: 'lithuania', order: 5, colour: 'red', card: '025-1', nativeMissions: ['1C', '2A', '3A', '4O'],
                genericMissions: ['1A', '1F', '2F(2)', '2H', '2I(3)', '3H(2)', '3J(2)', '3L'] }],
            removeDnprs: ['lithuania'], openSeas: ['BALTIC SEA'], tradeCards: ['T16-1'],
            events: { 1: { add: '125-1, 168B / 125-2, 169B' }, 2: { add: '225-1, 229-1 / 225-2, 264B' }, 3: { add: '325-1, 363B / 325-2, 364B' } },
            notes: ['Age II prints 229-1 without a paired 229-2 (transcribed as printed).'] },
    ],
    'S4-04': [
        { id: 'even-faster', title: 'Even Faster Variant', group: 'speed', source: DD + 'dd-s4-04.md',
            rules: { eventActions: 1 },
            events: { 1: { setAB: '169B / 170B' }, 2: { setAB: '273B / 266B' }, 3: { setAB: '32A-3, 371B / 31A-3, 372B' } },
            notes: ['PRs pick only 1 Event per Round; the decks hold the Realm-specific Events and the Events marked with a * in the table. Works with the 3-Player Variant as well.'] },
        { id: '3p', title: '3-Player Variant', group: 'players', source: DD + 'dd-s4-04.md',
            remove: ['papal-states'],
            events: { 1: { remove: '112-1, 165B / 112-2, 163B' }, 2: { remove: '212-1, 257B / 212-2, 255B' }, 3: { remove: '312-1, 359B / 312-2, 366B' } } },
    ],
    'S4-05': [
        { id: '5p', title: '5-Player Variant', group: 'players', source: DD + 'dd-s4-05.md',
            remove: ['brandenburg'],
            events: { 1: { remove: '113-1, 156B / 113-2, 155B' }, 2: { remove: '213-1, 255B / 213-2, 254B' }, 3: { remove: '313-1, 355B / 313-2, 354B' } } },
        { id: 'imperial-favors', title: 'Imperial Favors Variant', group: 'favors', source: DD + 'dd-s4-05.md', requires: 'scenariosIII',
            rules: { imperialFavors: true },
            notes: ['The "Imperial Favors" scenario-specific rules of S3-04: buy a token with Change National Focus (most Elector Influence, 1 Diplomatic Power) or by accepting a CtA from ›Austria/an HRE member; spend one in Step 1 of a Land Battle (IA ×2 Allied Units), to keep the ›Austrian Alliance in Phase 5, or to shift the Imperial Authority die by 1.'] },
        { id: 'seven-florence', title: '7-Player Variant: ›Florence', group: 'players', source: DD + 'dd-variants.md', requires: 'extraPlayerSet', seventh: 'florence',
            add: [{ realm: 'florence', colour: 'light blue', order: 5, cardinal: 1, card: '022-1' }], rules: { noMissions: true },
            events: { 1: { add: '122-1, 158B / 122-2, 154B' }, 2: { add: '222-1, 274B / 222-2, 261B' }, 3: { add: '322-1, 362B / 322-2, 356B' } } },
        { id: 'seven-netherlands', title: '7-Player Variant: ›Netherlands', group: 'players', source: DD + 'dd-variants.md', requires: 'extraPlayerSet', seventh: 'netherlands',
            add: [{ realm: 'netherlands', colour: 'light blue', order: 2, cardinal: 5, card: '011-1' }], rules: { noMissions: true },
            events: { 1: { add: '111-1, 151B / 111-2, 154B' }, 2: { add: '211-1, 274B / 211-2, 257B' }, 3: { add: '311-1, 352B / 311-2, 367B' } } },
    ],
    'S4-06': [
        { id: '4p', title: '4-Player Variant', group: 'players', source: DD + 'dd-s4-06.md',
            remove: ['portugal'], rules: { manpowerTokens: ['Lisboa', 'Porto'] },
            events: { 1: { remove: '110-1, 165B / 110-2, 167B' }, 2: { remove: '210-1, 267B / 210-2, 273B' } },
            notes: ['Take out ›Portugal, placing +1 Manpower in Lisbon and Porto.'] },
    ],
    'S4-08': [
        { id: 'fp2', title: 'Flavor Pack Variant (Flavor Pack 2)', group: 'fp2', source: DD + 'dd-s4-08.md', requires: 'flavorPack2',
            events: { 1: { swap: '101-1 → 101-3' }, 2: { swap: '201-1 → 201-3 / 257B → 281B' }, 3: { swap: '301-1 → 301-3' } } },
    ],
    'S4-09': [
        { id: 'hundred-years', title: "Hundred Years' War Variant", group: 'players', source: DD + 'dd-s4-09.md',
            replace: [{ out: 'austria', in: 'england' }],
            events: { 1: { swap: '101-1 → 103-1 / 101-2 → 103-2' }, 2: { swap: '201-1 → 203-1 / 201-2 → 203-2' }, 3: { swap: '301-1 → 303-1 / 301-2 → 303-2' } },
            notes: ['EnglandBot instead of AustriaBot; let AustriaBot replace EnglandBot if eclipsing the latter (by hand).'] },
        { id: 'hundred-years-fp1', title: "Hundred Years' War Variant (Flavor Pack 1)", group: 'players', source: DD + 'dd-s4-09.md', requires: 'flavorPack1',
            replace: [{ out: 'austria', in: 'england' }],
            events: { 1: { swap: '101-1 → 103-3 / 101-2, 169B → 103-4, 180B' }, 2: { swap: '201-1 → 203-1 / 201-2, 269B → 203-2, 280B' }, 3: { swap: '301-1 → 303-3 / 301-2, 372B → 303-2, 380B' } },
            notes: ['EnglandBot instead of AustriaBot with the Britannia cards.'] },
        { id: 'bold-ambition', title: 'Bold Ambition Variant w/ 3 Bots', group: 'players', source: DD + 'dd-s4-09.md', requires: 'extraBotDecks',
            add: [{ realm: 'england', bot: true }], dnprs: [{ realm: 'ottomans', colour: 'blue' }], removeDnprs: ['england'],
            missionsAdd: { burgundy: { generic: ['2G(2)', '3D(2)', '3G(2)', '3M(2)', '4O'] } },
            events: { 1: { add: '103-1, 164B / 103-2, 170B' }, 2: { add: '203-1, 267B / 203-2, 261B' }, 3: { add: '303-1, 352B / 303-2, 354B' } },
            notes: ['Add the Eastern Europe map board. Replace EnglandBot with SpainBot or DenmarkBot if Eclipsed; later PolandBot or OttomanBot (by hand).'] },
        { id: 'bold-ambition-fp1', title: 'Bold Ambition Variant w/ 3 Bots (Flavor Pack 1)', group: 'players', source: DD + 'dd-s4-09.md', requires: 'flavorPack1',
            add: [{ realm: 'england', bot: true }], dnprs: [{ realm: 'ottomans', colour: 'blue' }], removeDnprs: ['england'],
            missionsAdd: { burgundy: { generic: ['2G(2)', '3D(2)', '3G(2)', '3M(2)', '4O'] } },
            events: { 1: { add: '103-3, 164B / 103-4, 180B' }, 2: { add: '203-1, 267B / 203-2, 280B' }, 3: { add: '303-3, 352B / 303-2, 380B' } },
            notes: ['As Bold Ambition, with the Britannia cards.'] },
        { id: 'fp2', title: 'Flavor Pack 2: Holy Roman Empire', group: 'fp2', source: DD + 'dd-s4-09.md', requires: 'flavorPack2',
            events: { 1: { swap: '101-1 → 101-3 / 169B → 181B' }, 2: { swap: '201-1 → 201-3 / 269B → 281B' }, 3: { swap: '301-1 → 301-3 / 372B → 381B' } } },
    ],
    'S4-10': [
        { id: '3-bots', title: 'Variant with 3 Bots', group: 'players', source: DD + 'dd-s4-10.md', requires: 'extraBotDecks',
            add: [{ realm: 'sweden', order: 2, colour: 'blue', cardinal: 4, card: '009-1', bot: true }], removeDnprs: ['sweden'],
            events: { 1: { add: '109-1, 153B / 109-2, 156B' }, 2: { add: '209-1, 256B / 209-2, 257B' }, 3: { add: '309-1, 355B / 309-2, 351B' } } },
    ],
};

/** "101-1, 151B / 101-2, 159B" → the ids of each half (either half may be empty). */
function halves(text) {
    const [a, b = ''] = String(text || '').split('/');
    const ids = s => (s.match(/\b\d{2,3}[AB]?(?:-\d)?\b/g) || []).map(id => /^\d{2}-\d$/.test(id) ? id.replace('-', 'A-') : id);
    return { first: ids(a), second: ids(b) };
}

/** "201-1, 203-1 → 255B, 259B / 201-2 → 252B" → per half, the [out, in] pairs zipped in print order. */
function swaps(text) {
    const one = s => {
        if (!s.trim()) return [];
        const parts = s.split(/→|->/);
        if (parts.length < 2) throw new Error('swap without arrow: ' + s);
        const { first: out } = halves(parts[0]), { first: into } = halves(parts[1]);
        if (out.length !== into.length) throw new Error('swap sides differ: ' + s);
        return out.map((o, i) => [o, into[i]]);
    };
    const [a, b = ''] = String(text || '').split('/');
    return { first: one(a), second: one(b) };
}

/**
 * The records of one Scenario with their printed strings parsed to id lists.
 * A variant that deals a card this build has no transcription of (the Flavor
 * Pack cards 103-3, 281B …) cannot be dealt: it is kept as a reminder
 * (`manual`) and says which cards are missing, so nothing is dealt blind.
 * @param {string} id
 * @param {Map<string, any>} [known] every Event card of the box, by id
 */
export function scenarioVariants(id, known = null) {
    return (SCENARIO_VARIANTS[id] || []).map(v => {
        const events = {}, needed = new Set();
        for (const [age, spec] of Object.entries(v.events || {})) {
            events[age] = {
                add: spec.add ? halves(spec.add) : null,
                remove: spec.remove ? halves(spec.remove) : null,
                setAB: spec.setAB ? halves(spec.setAB) : null,
                swap: spec.swap ? swaps(spec.swap) : null,
            };
            for (const list of [events[age].add, events[age].setAB]) for (const x of [...(list?.first || []), ...(list?.second || [])]) needed.add(x);
            for (const h of ['first', 'second']) for (const [, into] of events[age].swap?.[h] || []) needed.add(into);
        }
        const missingCards = known ? [...needed].filter(x => !known.has(x)) : [];
        if (!missingCards.length) return { ...v, events };
        return { ...v, events, manual: true, missingCards,
            notes: [...(v.notes || []), 'This build has no transcription of ' + missingCards.join(', ') + ': the variant is a reminder only, nothing is dealt.'] };
    });
}
