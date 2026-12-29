// EURulesData.js — every number of the rules, in one place, with its page.
//
// Nothing in the game may hard-code a game number: EURules, EUBudget and EUApp
// read them from here. A number lives once, so changing the pass table or a
// unit price is one edit — and tools/eu-guard.mjs fails on a second copy.
//
// Each entry names the file it comes from. If a value is ever contested, the
// transcription wins; this table only collects what the text already says.
/** @satisfies {Record<string, any>} */
const EURulesData = {
    /** Numbers of the round structure — rules/04-sequence-page-08.md. */
    ROUND: {
        AGES: 4,                       // Ages in a game
        ROUNDS_PER_AGE: 4,             // each Age is 4 Rounds
        PHASES: ['draw', 'action', 'peace', 'income', 'cleanup'],
        HAND_LIMIT: 5,                 // discard down to 5 in cleanup
    },

    /** Passing — rules/04-sequence-page-08.md (table under "Passing"). */
    PASS: {
        // [players][order of passing] -> ducats; index 0 is the 1st to pass.
        // The printed table groups 4 and 5 players into one column, so 5 uses the
        // same ladder as 4 — that is what the page says, not a rounding.
        3: [5, 2],
        4: [5, 3, 2],
        5: [5, 3, 2],
        6: [5, 3, 2, 1],
        // Places past the ladder pay nothing: the table prints "–" there.
    },

    /**
     * M8 — the bot of the Solo & Bot booklet (rules/solo-bot-*). Its numbers are
     * the printed ones; the deck and the difficulty rows are data (EU_DATA.bots).
     */
    BOT: {
        // "Bots always have a minimum of 3 [Manpower]", and the board keeps the
        // same three for a Realm whose Towns went away.
        MIN_MANPOWER: 3,
        // "If a Bot Passes first, it gains 2 [Bot Power], and if it Passes second
        // it gains 1" — the bot's own passing ladder, not the Ducats table.
        PASS_FIRST: 2,
        PASS_SECOND: 1,
        // "+1 [Bot Power] if they have 20+ Small [Towns] or 8 Large [Towns]".
        SMALL_TOWNS: 20,
        LARGE_TOWNS: 8,
        // "Bots may suffer a maximum of 1 NPR Invasion" (Peace & Rebels, step B).
        MAX_NPR_INVASIONS: 1,
        // "Bots gain a maximum of 1 [Unrest]" in Religious Dissent, and "2 [Unrest]
        // for being at War" in Gain/Remove Unrest.
        MAX_RELIGIOUS_UNREST: 1,
        WAR_UNREST: 2,
        // The printed levels, in the order the booklet prints them. A level is a
        // row of EU_DATA.bots.levels; this list is only the names, so a save that
        // names a level this build does not print is refused in the open.
        LEVELS: ['Easy', 'Normal', 'Hard', 'Very Hard'],
        DEFAULT_LEVEL: 'Easy',
        // A Targeting Chart is a walk of a few nodes; this is a guard so a
        // malformed page stops instead of looping, not a rule of the game.
        CHART_STEPS: 64,
        // "roll a standard die" ("Bot Realms", p. 6) — the die the charts are read
        // with. The Battle Dice are a different die (WAR.DIE) with faces of
        // its own; this one has numbers 1–6.
        CHART_DIE: 6,
        OPPONENT_PRESTIGE_DIE_MAX: 3, // Choice Processes p.3: 1–3 Prestige, 4–6 Tax
        // "Bot has 4+ [Influence] in NPR target's Areas" — an Invalid Military
        // Target (p. 6). And "[Influence] < target's Base Tax" gates the
        // Diplomatic Action (p. 11).
        NPR_INFLUENCE_LIMIT: 4,
        // "Target is a DNPR with 10+ Base Tax" — an Invalid Diplomatic Target.
        DNPR_TAX_LIMIT: 10,
        // The Questions of the printed charts, by the number the booklet gives
        // them, so a step can say "узел 6" from data instead of a literal.
        NODE: {
            // Page 12, the Papal Curia Action.
            PAPAL: {
                START: 1, SECOND: 2, CRUSADE: 3, OPPONENT: 4, EXCOMMUNICATE: 5,
            },
            // Page 10, the Military Action. The numbers are the page's own, so a
            // step can name the node it came from without a literal.
            MILITARY: {
                START: 1, CLAIM: 2, BATTLEGROUND: 3, MARRIAGE: 4, CHART: 5, OPPONENT: 6,
                ELIGIBLE: 7, STRENGTH: 8, WAR: 9, ARMY: 10, DOUBLE: 11, POWER: 12,
                ON_MAP: 13, SIEGE: 14, MOVE: 15, SHIP: 16, CRUSADE: 22,
            },
            DIPLO: {
                // The page's own numbering, including the two marks that are not
                // Questions: START is the entry, END_TURN the printed close of a step.
                START: 0, MARRIAGE_TAX: 1, ALLIANCE_TAX: 2, INFLUENCE: 3, ANNEX: 4,
                INFLUENCE_HIGH: 5, INFLUENCE_ADD: 6, ALLIANCE: 7, CHART: 8, MARRIAGE: 9,
                END: 10, SPEND: 11, END_TURN: 12,
            },
            // Page 12, the Naval Action.
            NAVAL: {
                START: 1, EMPTY_ZONE: 2, FIVE_SHIPS: 3, PIRATES: 4, TRADE: 5, PLACED_SHIP: 6,
            },
            // Page 13, the Explore Action. The page's own numbers, including the
            // ten nodes its arrows visit — 1…9 answered by the board, 5 is the
            // Exploration roll, and 10 places the Ship the chart asks for.
            EXPLORE: {
                START: 1, VACANT_ONE: 2, QUEST: 3, VACANT_SHIP: 4, ROLL: 5, MATCH: 6,
                SPREAD: 7, SHIP_HELP: 8, CONNECTED: 9, PLACE: 10,
            },
            // Page 13, the Spy Action: three Questions, each answered by the board.
            SPY: { START: 1, WAR_OPPONENT: 2, WAR_NPR: 3 },
            // Page 14, the Unrest Action.
            UNREST: { START: 1, CORES: 2, SWAP: 3, PLACE_CORE: 4 },
            // Page 14, the Convert Action.
            CONVERT: { START: 1, RELIGION: 2, AREA: 3 },
            // Page 14, the Focus Action.
            FOCUS: { START: 1, CUBES: 2, MILESTONE: 3, DISCARD: 4 },
            // Page 14, the Idea Action.
            IDEA: { START: 1, FOCUS_MATCH: 2, ROLL: 3, PICK: 4 },
            // Page 15, the Bot Peace Resolution. The page numbers its steps
            // irregularly (7 skips to 8, 11 to 14, 15 to 17), exactly as printed.
            PEACE: {
                START: 1, VICTORY: 2, HUMAN: 3, SURRENDER: 4, GIVEBACK: 5, BOT_WAR: 6,
                NPR_WAR: 7, WHITE: 8, OCCUPY_MORE: 9, OFFER_KEEP: 10, UNREST: 11,
                CAPITAL: 14, SWAP: 15, END_WAR: 17, CLOSE: 18, NEXT_WAR: 20,
            },
            // Page 16, the Bot Land Battle Resolution.
            LAND_BATTLE: { START: 1, REMAIN: 2, ATTACKER: 4, IN_REALM: 5, DICE: 6, REMAIN2: 7, VICTORY: 8 },
        },
        // Node 8 of p. 10: "Target's strength >= 2x Bot's strength?" — the War is
        // refused while the target stands at twice the Bot's army.
        DOW_STRENGTH_RATIO: 2,
        // Node 2 of p. 10: "Does roll match # on a non-Colonial [Claim]?"
        CLAIM_DIE: 6,
        // A Bot Deck of 24 cards loses four by printed name in each Age ("Remove
        // the following cards from their Bot Deck: Age I: 8/11/12/18 …"), so the
        // Age a card carries is the Roman number of the booklet.
        AGE_ROMAN: ['I', 'II', 'III', 'IV'],
        // Node 11: "re-roll if same as any previous target this Turn" — the page
        // never says how many times, so a printed number of tries is needed to
        // stop the chart from spinning: six, the die's own faces.
        DIPLO_CHART_REROLLS: 6,
        // --- page 11, the Diplomacy Action -------------------------------------
        // "2+ [Influence] and no [Alliance] in any NPR adjacent to Bot?" (node 3),
        // and the two cubes a node adds at a time.
        DIPLO_INFLUENCE_NEEDED: 2,
        DIPLO_INFLUENCE_ADD: 2,
        // "Has higher Base Tax than NPR?" (node 1), "Has double Base Tax of NPR?"
        // (node 2), and "Has [Influence] ≥ NPR's Base Tax + Opponent [Influence]"
        // (node 4, the Annexation).
        DIPLO_TAX_RATIO: 2,
        // "Score 3 [Prestige]" for an Annexation, and "1 [Bot Power]" for the Core
        // an Annexation may place.
        ANNEX_PRESTIGE: 3,
        ANNEX_CORE_POWER: 1,
        // Footnote 1: "Alliance requires: Bot is at Peace and has < 3 [Alliances]
        // in play" — the bot's own limit, printed on the page.
        DIPLO_ALLIANCES: 3,
        // Footnote 3: "1–2 Dip. Ideas: +1 [Influence], 3+ Dip. Ideas: +2".
        DIPLO_IDEA_CUBES: [0, 1, 2],
        // Node 10: "At Peace and has 6+ [Bot Power] left?"
        DIPLO_POWER_LEFT: 6,
        // Node 11: "Spend 2 [Bot Power] to add 2 [Influence]".
        DIPLO_CHART_POWER: 2,
        // Node 9: "roll: 1–2 → узел 10; 3–6 → Place [Royal Marriage]".
        DIPLO_MARRIAGE_ROLL: 2,
        // A chart is printed for a Realm under one name ("KalmarBot", "CastileBot/
        // SpainBot", "Brandenburg/PrussiaBot"); a Scenario may seat it under
        // another. The chart is found by the Realm it names, then through these
        // printed aliases — a name in the booklet, not a guess about the map.
        // A chart's spelling of a Realm the boards print otherwise (DD ItalyBot:
        // ">Mantova" is the boards' Mantua). Printed names only, never guesses.
        CHART_NAME_ALIAS: { mantova: 'mantua', 'p-l commonwealth': 'poland', commonwealth: 'poland' },
        CHART_ALIAS: {
            kalmar: ['denmark', 'sweden'],
            'castilebot': ['castile'],
            castile: ['castile', 'spain'],
            spain: ['castile', 'spain'],
            mamluk: ['mamluks'],
            mamluks: ['mamluks'],
            ottoman: ['ottomans'],
            ottomans: ['ottomans'],
            muscovy: ['muscovy', 'russia'],
            russia: ['muscovy', 'russia'],
            brandenburg: ['brandenburg', 'brandenburg-prussia'],
            'brandenburg-prussia': ['brandenburg', 'brandenburg-prussia'],
        },
        // The pages the charts are printed on, so a plan can say where its answer
        // comes from without a number of its own. Every row is the printed Table
        // of Contents of the booklet (solo-bot-01-03, "Table of Contents"), and
        // `tests/eu-bot.test.mjs` reads that very table and fails when a row here
        // drifts from it: a page number is data, never a guess of a worker.
        PAGE: {
            TURN: 7, DEFEND: 8, SIEGE: 8, EVENT: 9, COLONIZE: 9,
            MILITARY: 10, DIPLOMACY: 11, NAVAL: 12, PAPAL: 12,
            EXPLORE: 13, SPY: 13, UNREST: 14, CONVERT: 14, FOCUS: 14, IDEA: 14,
            PEACE: 15, LAND_BATTLE: 16, NAVAL_BATTLE: 16,
        },
        // The thresholds the Main Turn Structure asks about, in its own words:
        // "Has 3+ [Bot Power] left" (Colonize), "At War, and has 4+ left",
        // "Has 2+ [Bot Power] left" (recruit in Defend).
        ASK: { COLONIZE_POWER: 3, WAR_POWER: 4, RECRUIT_POWER: 2, COLONIZE_COST: 2 },
        // "Spend 2 [Bot Power] to recruit 7/9/11 Units" (Defend, node 4).
        DEFEND_POWER: 2,
        // Main Turn Structure p. 7: enter DEFEND, spend 1 Available Power.
        DEFEND_ACTION_POWER: 1,
        // "Reshuffle half of the remaining used Bot Cards (round up)."
        RESHUFFLE_HALF: 0.5,
        // --- pages 13-14, the five charts this build walks -------------------
        // page 13, Explore node 1: "Has 3+ Colonial [Claims]?" — a count of the
        // Claims the Bot's own chart placed on vacant Territories.
        EXPLORE_CLAIM_LIMIT: 3,
        // page 13, Explore node 3: the Idea the chart researches for free.
        EXPLORE_IDEA: 'Quest for the New World',
        // page 13, Explore node 5: the Exploration roll — "1 or 2 → node 6;
        // 2 [skull] or 3 [skull] → pay 1 [Bot Power]".
        EXPLORE_LOW_ROLL: 2,
        EXPLORE_HAZARD_POWER: 1,
        EXPLORE_HAZARD_MIN: 2,
        COLONIZE_MIN: 2,
        COLONIZE_BONUS_COST: 3,
        COLONIZE_BONUS_POWER: 1,
        // page 13, Explore node 6: "Roll matches eligible Territory? … Score 2
        // [Prestige]", and node 9's close: "Score [Prestige] = 2 + [Colonists]".
        EXPLORE_TERRITORY_PRESTIGE: 2,
        EXPLORE_CLOSE_PRESTIGE: 2,
        // page 13, Explore node 9: "Gain 1 [Bot Power] + 1 [Colonist]".
        EXPLORE_NO_CONNECT_POWER: 1,
        EXPLORE_NO_CONNECT_COLONISTS: 1,
        // page 13, Explore node 8: "Could placing a Ship bring Bot within 3 spaces
        // of a new Explorable Sea Zone?" — how many Sea spaces the guess looks over.
        EXPLORE_SHIP_REACH: 3,
        // page 13, Spy node 1: "Opponent has 3+ [Unrest]?" and the 2 Unrest a
        // Covert Action adds to the Opponent's Towns.
        SPY_UNREST_LIMIT: 3,
        SPY_UNREST_ADD: 2,
        // page 14, Unrest nodes 2-4: "Has < 2 [Cores] in play", and the Core the
        // chart places costs 1 [Bot Power] only when the Annexation footnote says
        // so; the Unrest chart itself prints no price.
        UNREST_CORES: 2,
        UNREST_CORE_POWER: 0,
        // page 14, Unrest node 1: "Remove [Unrest] from 2 Provinces Owned by Bot".
        UNREST_REMOVE: 2,
        // page 14, Convert node 3: "Convert Area to State Religion. Score 2
        // [Prestige]" — the same area the table's own `convertArea` prices.
        CONVERT_PRESTIGE: 2,
        CHANGE_RELIGION_PRESTIGE: 3,
        CHANGE_RELIGION_POWER: 1,
        // page 14, Focus node 2: "Now has 2/3 [Cubes] in this Focus area?" — the
        // difficulty rows print the number (2 or 3); 3 is the Hard row this build
        // defaults a bot to.
        FOCUS_CUBES: 2,
        FOCUS_CUBES_HARD: 3,
        // page 14, Focus node 3: "Score Milestone matching Focus type. Gain 2 [Bot
        // Power] and score [Prestige] as normal", or "Score 3 [Prestige]".
        FOCUS_MILESTONE_POWER: 2,
        FOCUS_MILESTONE_PRESTIGE: 3,
        // page 13, Explore node 5: 1 or 2 on the Exploration Die is a real find;
        // the two skull faces (2 [skull], 3 [skull]) are read from the die sheet by
        // `EUColonies.DIE_FACES`, so the chart only reads the first branch.
        // page 13, Explore node 3's footnote 2: the Event the chart may take for a
        // free Research of QftNW, by the number the card prints.
        TRADE_MERCANTILISM_KEYS: 3,
        TRADE_MERCANTILISM_REDUCTION: 1,
        EXPLORE_QUEST_EVENTS: { castile: 'Christopher Columbus', portugal: 'Casa da Índia' },
        // page 14, Focus node 1: the Bot Power spent in a Focus Area is the card's
        // own cost; a card that prints none spends the minimum of 1.
        FOCUS_MIN_POWER: 1,
        // The four Focus Areas of the Bot Mat, in the order the mat prints them.
        FOCUS_AREAS: ['Economic', 'Expansion', 'Politics', 'Warfare'],
        // page 14, Focus node 3: "Score Milestone matching Focus type" — a Focus
        // Area scores the Milestone deck of the same meaning (the mat prints the
        // four Areas, and the Milestone sheets print four decks of their own).
        FOCUS_MILESTONE: { Economic: 'economics', Expansion: 'expansion', Politics: 'politics', Warfare: 'warfare' },
        // page 14, Idea node 2: "Any available Ideas matching this Focus type?" —
        // the Focus Area of a Bot Mat and the Monarch Power of an Idea are printed
        // under these two names.
        FOCUS_DECK: { Economic: 'adm', Expansion: 'dip', Politics: 'dip', Warfare: 'mil' },
        // page 14, Idea node 3: "1–2: Administrative, 3–4: Diplomatic, 5–6: Military"
        // — the two faces of a die per Focus type.
        IDEA_ROLL_FACES: 2,
        // --- page 15, the Bot Peace Resolution ------------------------------
        // Nodes 4-5: "Bot gains and Enemy loses 2 [Prestige], plus 2 [Prestige] per
        // Tax Value returned by Bot to Enemy (max. 12 [Prestige])", and the 5 Tax
        // Value the Giveback step returns.
        // p.15 note 1: occupied Capital and at least half NPR Strength.
        PEACE_TOTAL_NPR_RATIO: 0.5,
        PEACE_SURRENDER_PRESTIGE: 2,
        PEACE_RETURN_PER_TAX: 2,
        PEACE_RETURN_MAX: 12,
        PEACE_GIVEBACK_TAX: 5,
        // Node 5: "Enemy PR currently has Tax Income lower than 8".
        PEACE_ENEMY_TAX: 8,
        // Node 11: "Has 2+ [Unrest] in Areas without [Claim]?" — the Bot offers a
        // White Peace when its own board is that restless.
        PEACE_UNREST: 2,
        // Node 18: "For each [Claim] removed, remove 2 [Unrest] from the [Claim]'s
        // Area and score 2 [Prestige]".
        PEACE_CLAIM_UNREST: 2,
        PEACE_CLAIM_PRESTIGE: 2,
        PEACE_NEW_CLAIMS: 1,
        PEACE_CORE_MAX: 2,
        PEACE_CORE_POWER: 1,
        // Solo p.4: shields numbered 1–6; 7–8 are reserved for Cores.
        CLAIM_LIMIT: 6,
        // Solo pp.5/10: NPR Defensive/Offensive CtA grants Power, not Units.
        CTA_POWER: 2,
        // Node 14: "Any Bot returning Capital to Enemy gains 2 [Prestige] and 4
        // [Bot Power]."
        PEACE_CAPITAL_PRESTIGE: 2,
        PEACE_CAPITAL_POWER: 4,
        // Node 14: a Bot receiving its Capital back loses 2 Bot Power.
        PEACE_RECEIVE_CAPITAL_POWER: 2,
        // --- page 16, the Bot Land Battle Resolution -------------------------
        // "Bot(s) roll: Mil. Ideas 0 → 5 Infantry Dice, 1+ → 6". The Bot rolls its
        // own dice; the humans' General takes an Ill Health per pair of doubles.
        LAND_BATTLE_DICE: { none: 5, ideas: 6 },
        // "Remove [Rebel Units] = ½ initial # of Units in Bot's Army" — rounded
        // down, the half the page prints.
        LAND_BATTLE_HALF: 2,
        // Solo p. 16: Bot naval dice, automatic hits and NPR threshold.
        NAVAL_BATTLE_DICE: { none: 1, ideas: 2 },
        NAVAL_LEADER_REDUCTION: 1, NAVAL_HIT_PER_PORTS: 2, NAVAL_HIT_PER_NPR_SHIPS: 2,
        NAVAL_NPR_THRESHOLD: 2, NAVAL_CAPTURE_SHIPS: 1,
        // p. 9, "General Event Rules": "Gaining [Stability] … Gain 2 [Bot Power]
        // per step if Bot has no [Unrest]."
        STABILITY_POWER: 2,
        // p. 9, "General Event Rules": "Gaining/losing [Ducats]: Gain/lose 1 [Bot
        // Power] per 10 [Ducats], rounded up. Maximum 3 [Bot Power]." These are
        // the EVENT constants — page 16's treasury conversion (5 Ducats a Power,
        // at most 5) is a different counter and keeps its own numbers.
        EVENT_CARD_POWER: 1,
        EVENT_NO_EFFECT_POWER: 1,
        EVENT_DEVELOP_AT: 10,
        EVENT_DEVELOP_POWER: 2,
        EVENT_TRADE_POWER: 2,
        EVENT_RECRUIT_POWER: 1,
        EVENT_DUCATS_PER_POWER: 10,
        EVENT_DUCATS_POWER_MAX: 3,
        // "Pay X to do Y: If able to pay cost, do it" — the printed preference of
        // a bot faced with the price of an Event branch.
        // "Resolving Bot receives 1 [Bot Power] if it is their first Battle
        // victory this Turn."
        LAND_BATTLE_POWER: 1,
        // --- page 10, the Military Action ------------------------------------
        // "If Army < 3 Units: Increase Army size to 3 Units" (node 10), and the
        // "Army ≥ 2x target's strength" of node 11.
        ARMY_FLOOR: 3,
        ARMY_RATIO: 2,
        // "Has 4+ [Bot Power] left and more [Manpower]?" — 4 to spare and 2 to pay.
        MIL_POWER_LEFT: 4,
        MIL_RECRUIT_POWER: 2,
        // "[Influence] < target's Base Tax", and the DoW's own price of 1 Power.
        DOW_POWER: 1,
        // "Siege Hostile Provinces of up to 3 Tax Value" (p. 8, node 1).
        SIEGE_TAX: 3,
        // --- page 12, the Naval Action ----------------------------------------
        // Node 3: "Has 5+ Ships on Main Map?"; node 4: one Zone per Turn is
        // enough for a Pirate hunt; node 5's Trade Card pays 3 Power for a
        // Distant Node and 2 for any other, less 1 per Pirate in that node.
        NAVAL_SHIPS: 5,
        NAVAL_TRADE_POWER: { distant: 3, home: 2 },
        NAVAL_PIRATE_POWER: 1,
        // "Resolving Bot gains 2 [Prestige] per human player who collects Income."
        NAVAL_TRADE_PRESTIGE: 2,
        // Node 6: "Has < 3 Colonial [Claims]…?"
        NAVAL_EXPLORE_CLAIMS: 3,
        // The ship a bot puts to sea: its own Light Ship, one per Action.
        NAVAL_SHIP: 'lightShip',
        // p. 16, "Replacing Humans": a Realm that becomes a Bot turns its treasury
        // into Bot Power — every 5 Ducats are 1 Power, at most 5 — and each
        // Interest token takes 1 back. The Bot Mats keep no Treasury (p. 1).
        DUCATS_PER_POWER: 5,
        DUCATS_POWER_MAX: 5,
        // The card named on a Bot Card is a Bot Action; the chart of each one is
        // the page of the booklet. "Focus (Eco.)" and its three sisters share the
        // Focus chart, so the four spellings fold into one action.
        ACTIONS: ['Event', 'Military', 'Diplomacy', 'Naval', 'Explore', 'Colonize',
            'Unrest', 'Spy', 'Papal Curia', 'Convert', 'Focus', 'Idea'],
    },

    /**
     * §20.2: the 2-player game without bots is played with the deck of a
     * 4-player one — two Realms' Events plus B-Events in their place.
     */
    TWO_PLAYERS: {
        DECK_AS_PLAYERS: 4,
        // "Each player must take 2 Event Actions each Action Phase before they
        // may Pass" — the one printed number of the variant.
        EVENT_ACTIONS: 2,
        // "The first player to Pass collects 3 Ducats" — the printed variant
        // overrides the 4-player ladder, which would pay 5.
        FIRST_PASS_DUCATS: 3,
        // "the remaining player may take 2 Turns before they must Pass"
        SECOND_TURNS: 2,
        // §21: the leaving Realm's Towns and Vassals stay as one NPR.
        ELIMINATED: { ALLIABLE: false },
    },

    /**
     * Action Cards — rules/06-action-cards.md.
     * The cards themselves are data (cards.json); only the rules about them live here.
     */
    CARDS: {
        // Phase 1 B: every player draws this many, in any mix of the three decks.
        DRAW: 3,
        INITIAL_KEEP: 4, // setup: up to four Action Cards are kept free (§03)
        // Phase 1 C: a drawn card kept costs 2 Ducats; an unpaid card is discarded.
        KEEP_COST: 2,
        // Phase 1 D: Missions in hand, at most.
        MISSIONS: 2,
        // The hand limit itself is ROUND.HAND_LIMIT (Phase 5 C is the only check).
        // A card's Monarch Power price can never go below 0 (no power is gained).
        MIN_COST: 0,
        // When a deck runs out, the top 5 discards stay a discard pile.
        RESHUFFLE_KEEP: 5,
        DECKS: ['ADM', 'DIP', 'MIL'],
    },

    /**
     * The Action Phase — rules/04-sequence-page-08.md §4.2.
     * A Turn is one Action; Passing ends the turns of that Realm for the Round.
     */
    TURN: {
        // After the last paid pass, every remaining Realm gets one final Turn
        // with an Action of its choice, and is considered Passed afterwards.
        FINAL_TURNS: 1,
        // Every Realm must take its Event Action exactly once in the phase.
        EVENT_PER_ROUND: 1,
    },

    /** Economy — rules/04-phases-03-05-and-scoring.md §4.4 and rules/07-governing.md. */
    ECONOMY: {
        STABILITY_INCOME: 2,           // +/- 2 ducats at +1 / -1 stability or better/worse
        INTEREST_PER_TOKEN: 1,         // 1 ducat per Interest token
        VASSAL_TAX: 0.5,               // each Vassal provides ½ Ducat (07-governing §7.5)
        // The table counts Vassals in pairs (confirmed by the owner): an odd Vassal adds nothing.
        VASSAL_PAIR: 2,
        PLAGUE_TAX_LOSS: 0.5,         // §4.4 B / 33A-1: affected Areas pay half Tax, rounded down.
        SMALL_TOWN_TAX: 1,             // 07-governing §7.5: a Small Town is 1 Ducat
        LARGE_TOWN_TAX: 2,             // … and a Large Town 2 Ducats
        ADVISOR_UPKEEP_MAX: 4,
        LOAN_DUCATS: 5,                // a Loan gives 5 Ducats…
        LOAN_REPAY: 6,                 // …and costs 6 to repay
        LOAN_LIMIT: 5,                 // 5+ Interest tokens: no more Loans, then Bankruptcy
        // DD Idea "Government Bonds" (positive Stability): 7 Loans, and 10 Ducats
        // of the Treasury are ignored for Corruption in Phase 4C.
        LOAN_LIMIT_GOVERNMENT_BONDS: 7,
        // Idea "National Bank" (Age III): 8 Ducats per Loan, 9 to repay.
        NATIONAL_BANK_LOAN: 8,
        NATIONAL_BANK_REPAY: 9,
        GOVERNMENT_BONDS_IGNORED: 10,
        BANKRUPTCY_STABILITY: -3,
        BANKRUPTCY_PRESTIGE: -5,
        BANKRUPTCY_DISCARD_INTEREST: 3,
        // 07 Bankruptcy: half of each type of Monarch Power, rounded up, at most 3.
        BANKRUPTCY_MONARCH_MAX: 3,
        // Corruption table: treasury upper bound -> monarch power to pay.
        CORRUPTION: [
            { upTo: 49, ap: 0 },
            { upTo: 59, ap: 1 },
            { upTo: 69, ap: 2 },
            { upTo: 79, ap: 3 },
            { upTo: Infinity, ap: 'each 10 ducats above 79 costs 1 more' },
        ],
    },

    /** Units — rules/09a-war-capacities-units.md and rules/05-basic-actions.md (cost table). */
    UNITS: {
        infantry: { recruit: 2, mercenary: 4, allied: 0, upkeep: 1, mercenaryUpkeep: 2 },
        cavalry: { recruit: 5, mercenary: 7, allied: 3, upkeep: 1, mercenaryUpkeep: 2 },
        artillery: { recruit: 6, mercenary: 8, upkeep: 1, mercenaryUpkeep: 2 },
        lightShip: { recruit: 4, upkeep: 0.5 },
        heavyShip: { recruit: 10, upkeep: 0.5 },
        galley: { recruit: 2, upkeep: 0.5 },
    },

    /** Monarch Power — rules/07-governing.md §7.1 and §4.4 step D. */
    MONARCH: {
        CAP: 10,                       // max 10 of each type on the mat
        INTERREGNUM_SKILL: 1,          // a Realm without a Ruler has 1 in each type
        STABILITY_BONUS: 2,            // +3 stability: 2 extra Monarch Power
        STABILITY_PENALTY: 1,          // -3 stability: 1 fewer, chosen by the player
        PAPAL_CONTROLLER_DIP: 1,
    },

    /** Stability — rules/07-governing.md §7.3, rules/05-basic-actions.md §5.3. */
    STABILITY: {
        MIN: -3,
        MAX: 3,
        INCREASE_BASE: 5,              // 5 Administrative Power + current Stability
        OVERFLOW_AP: 2,                // at +3, gaining Stability gives 2 AP instead
    },

    /**
     * p. 16 "Change National Focus": once a Round, up to 2 Monarch Power moved (at
     * most 1 out of each of the other two pools), and up to 3 Action Cards swapped
     * for one fewer drawn. The optional pick from the top 5 discards costs 1
     * Monarch Power and 2 Ducats.
     */
    FOCUS_ACTION: {
        POWERS: ['adm', 'dip', 'mil'],
        MOVE_MAX: 2,
        FROM_EACH_MAX: 1,
        DISCARD_MAX: 3,
        PICK_POWER: 1,
        PICK_DUCATS: 2,
        PICK_WINDOW: 5,
    },

    /**
     * p. 16 "Cut Ties": Influence/Claims return to the Supply and Alliances end;
     * ending one through this Action discards 5 Influence from the former Ally's
     * Areas and places a Truce token on their Capital (p. 33 "Ending an
     * Alliance"). An Ally at War costs 2 Stability and all that Influence.
     */
    CUT_TIES: {
        INFLUENCE: 5,
        STABILITY_AT_WAR: 2,
    },

    /**
     * Starting position — rules/03-game-setup.md: "each player puts 3 Monarch
     * Power in each of their pools and 15 Ducats in their Treasury". The setup
     * card of a Realm gives towns and units, not these numbers.
     */
    SETUP: {
        DUCATS: 15,
        MONARCH: 3,
        STABILITY: 0,
        // The two sides the boards print (§3): each has its own setup cards, its
        // own Provinces and its own starting position. A year is a board side,
        // not a label: `setup` is the 1444 card of a Realm, `setup1618` the 1618 one.
        SIDES: [1444, 1618],
        SIDE_1618: 1618,
        // §3: the 1618 side of the mats print other names (and other arms) for
        // these Realms. From the third Age — or from the start on a 1618-side
        // Scenario — the table reads the 1618 identity (`shield` names the
        // EUPresentation spec built for it, reusing the printed 1618 Realm's).
        RENAME_1618: {
            castile: { name: 'Spain I (Castile)', ru: 'Испания I (Кастилия)', shield: 'spain' },
            aragon: { name: 'Spain II (Aragon)', ru: 'Испания II (Арагон)', shield: 'spain-ii' },
            ottomans: { name: 'Ottomans I (Rumelia)', ru: 'Османы I (Румелия)', shield: 'ottomans-i' },
            mamluks: { name: 'Ottomans II (Egypt)', ru: 'Османы II (Египет)', shield: 'ottomans-ii' },
            brandenburg: { name: 'Brandenburg-Prussia', ru: 'Бранденбург-Пруссия', shield: 'prussia' },
            poland: { name: 'Polish-Lithuanian Commonwealth', ru: 'Речь Посполитая', shield: 'polish-lithuania' },
            muscovy: { name: 'Russia', ru: 'Россия', shield: 'russia' },
        },
    },

    /**
     * Recruiting — rules/05-basic-actions.md (Recruit Units, Cost to Recruit/build)
     * and rules/04-phases-03-05-and-scoring.md §4.5 A3 (the cleanup refresh).
     */
    ARMY: {
        // Recruiting is an Action: 1 Military Power for the whole recruitment.
        RECRUIT_MP: 1,
        // §4.4 A: "Recall Ships at sea … at no Military Power cost" — free, and the
        // Sim of Income & Upkeep then pays nothing for Ships in a Port.
        RECALL_FREE: true,
        // Mercenary Units are capped per Turn and do not use Manpower Capacity.
        MERCENARY_PER_TURN: 3,
        // DD Idea "Grand Army": MC counts as 4 higher during Recruit Actions.
        GRAND_ARMY_MC: 4,
        // Idea "Mass Conscription": 6 Manpower per Military Power; "Serfdom": 4 per Unrest.
        MASS_CONSCRIPTION_REFRESH: 6,
        SERFDOM_REFRESH_PER_UNREST: 4,
        // Idea "Serfdom" instant effect: +1 Manpower per fully Owned Area, at most 4.
        SERFDOM_MANPOWER_MAX: 4,
        // DD Idea "Marcher Lords": 1 Allied Infantry per 2 Vassal tokens, at most 4.
        MARCHER_LORDS_MAX: 4,
        // One Ship may be built in each Port you own, per Turn (2 in a Large Port).
        SHIPS_PER_PORT: 1,
        SHIPS_PER_LARGE_PORT: 2,
        // rules/09b Ships in Port: a Port holds 2 Ships, a Large Port 6 (one Fleet).
        PORT_SHIPS: 2,
        PORT_SHIPS_LARGE: 6,
        // Replenish Manpower: 1 Military Power refreshes 3 Exhausted Units.
        REFRESH_PER_POWER: 3,
        // Cleanup: move ½ of Exhausted Manpower back, but at least 3 and at most 6.
        REFRESH_HALF: 0.5,
        REFRESH_MIN: 3,
        REFRESH_MAX: 6,
        // The Unit types that live on land and on water.
        LAND: ['infantry', 'cavalry', 'artillery'],
        SEA: ['lightShip', 'heavyShip', 'galley'],
    },

    /**
     * Naval movement — rules/05-basic-actions.md (Activate Units: Naval
     * Activation, Undock, Naval Transport) and rules/09b (Naval Movement,
     * Naval Transport of Land Units). One Naval Activation costs 1 Military
     * Power and moves Ships up to RANGE spaces (a Sea Zone or a Port each).
     */
    NAVAL: {
        ACTIVATION_MP: 1,
        RANGE: 2,
        // Each Ship in a Naval Bridge carries this many Land Units across its Sea Zone.
        BRIDGE_PER_SHIP: 3,
        // §12.3 / §12.5: the Ships a Realm has on Trade Protection slots are counted in Trade.
    },

    /** Manpower mat — boards/status-and-player-mats.md (Town Track tables). */
    MAT: {
        SMALL_TOWNS: 20,
        LARGE_TOWNS: 8,
        VASSAL_SLOTS: 10,
        // §3 setup / §7.5: a second twenty Small Towns beyond the track;
        // one Vassal in the first slot, two in each of the other nine.
        SMALL_TOWN_SUPPLY: 40,
        VASSAL_SUPPLY: 19,
        // Small Town track: position n (1-based) -> tax, manpower.
        smallTax: n => n,
        smallManpower: n => Math.ceil(n / 2),
        largeTax: n => n * 2,
        largeManpower: n => n,
        vassalTax: n => n,
    },

    /** Sources of the numbers above, for the report and for a reader. */
    /**
     * Movement and Battle — rules/09b-movement-battle-sequence.md §9.5,
     * rules/09c-battles-sieges.md §9.6-9.7, rules/09a-war-capacities-units.md.
     * The Battle Dice are three six-face dice, read from the printed die sheets
     * (EU4/Токены, жетоны и модели/*Battle-Die.png): the Infantry die (white), the
     * Cavalry die (orange) and the Artillery die (cyan). A face hits a Unit of its
     * kind; the outlined Infantry icon counts as a second Infantry hit only with
     * the Tercios/Janissaries or Line Infantry Military Ideas (§9.7 step 3).
     * Every rule number below IS printed.
     */
    WAR: {
        // Land Activation: one Army moves up to this many Areas, and stops on the
        // first Hostile, Neutral or Distant Area it enters (§9.5).
        LAND_MOVE: 2,
        // A single Activation moves Units across a Mountain border: 3, and 3 more
        // for every additional Military Power (§9.5 "Mountain Borders").
        MOUNTAIN_UNITS: 3,
        // "Each side rolls 3 Infantry Dice (white)" (§9.7 step 3).
        BASE_DICE: 3,
        // DD Idea "Superior Firepower" (Age III): 4 Artillery dice replace the basic 3.
        SUPERIOR_FIREPOWER_DICE: 4,
        // Idea "Glorious Arms": 2 Prestige when the beaten PR Enemy fielded 3+ Units.
        GLORIOUS_ARMS_UNITS: 3,
        // The six faces of each Battle Die, by kind (read from the die sheets).
        // infantry: one filled Infantry icon (a hit); infantryDouble: a filled
        // Infantry icon with an outlined one; cavalry: a horse; artillery: a cannon.
        // Every row sums to 6, the faces of one die.
        DIE: {
            infantry:  { infantry: 2, infantryDouble: 1, cavalry: 1, artillery: 1, blank: 1 },
            cavalry:   { infantry: 2, infantryDouble: 1, cavalry: 3, artillery: 0, blank: 0 },
            artillery: { infantry: 2, infantryDouble: 1, cavalry: 0, artillery: 3, blank: 0 },
        },
        // A Retreating side loses 1 more Unit as a Casualty (§9.6, §9.7 step 6).
        RETREAT_LOSS: 1,
        // "any once per Turn gain 1 Military Power for a Battle won" (§9.6 step 7).
        WIN_POWER: 1,
        // A General dies on his second Ill Health token (§9.7 step 5).
        ILL_HEALTH_PER_TOKEN: 2,
        // A Heavy Ship adds 1 automatic hit every time its side rolls (§9a).
        HEAVY_SHIP_HITS: 1,
        // Every 2 double-Infantry results wound an Enemy General (§9a).
        WOUNDS_PER_DOUBLE: 2,
    },

    /**
     * Characters — rules/07-governing.md §7.2, rules/05-basic-actions.md §5.2
     * (Appoint Advisor/Leader), rules/09a-war-capacities-units.md (Leaders in Battle).
     */
    CHARACTERS: {
        ILL_HEALTH_LIMIT: 2, // §7.2: the second Ill Health token kills a Character.
        // §7.2: one Advisor of each of the three types at a time.
        ADVISORS_PER_TYPE: 1,
        // §09a: "Only 1 Leader on each side may add dice to the Battle".
        LEADERS_PER_SIDE: 1,
        // §7.3 and the Appoint Minor Action: a Minor Action does not end the Turn,
        // but may not be repeated in the Round after passing unless as a Reaction.
        MINOR_PER_TURN: 1,
    },

    /**
     * Events — rules/16a-event-decks-and-guidelines.md §16.1-16.2 and
     * rules/05-basic-actions.md "Event (mandatory)".
     */
    DISPLAY: {
        MAX_CARDS: 2, // §6.2: discard a chosen old Display when placing a third.
        CHURCH_INFLUENCE: 2, SPY_POWER: 2, DISCONTENT: 2, TACTICS_POWER: 1, TACTICS_DICE: 4, RESEARCH_POWER: 2, RESEARCH_USES: 2, MANPOWER_POWER: 1, REFRESH: 6, PERMANENT_MANPOWER: 1,
        // Central Authority (ADM-01): "3* — Increase Stability … Adjust Action cost by
        // current Stability"; "1 — Reforms: Draw 2 Action Cards … keep one of them";
        // "1 — War Taxes … Exhaust 2 uses."
        CENTRAL_STABILITY_POWER: 3, REFORMS_POWER: 1, REFORMS_DRAW: 2, REFORMS_KEEP: 1,
        WAR_TAX_POWER: 1, WAR_TAX_UNREST: 1, WAR_TAX_USES: 2,
        // Development (ADM-02): "1 — Develop Province … Exhaust 2 uses"; "X — Integrate
        // Area (Cost = # of active Core tokens, Min. 1 Administrative Power)"; "1 — Missionaries".
        DEVELOP_POWER: 1, DEVELOP_USES: 2, INTEGRATE_POWER: 1, MISSIONARY_POWER: 1,
        // Naval Traditions (DIP-02): "1 — Letter of Marque", "1 — Press Gangs" (up to 2
        // Ships per Port, 1 Ducat off per 4 spent), "1 — Navigators".
        MARQUE_POWER: 1, PRESS_POWER: 1, PRESS_SHIPS_PER_PORT: 2, PRESS_DISCOUNT_PER: 4, NAVIGATOR_POWER: 1,
        // Military Traditions (MIL-06): "1 — Superior Cavalry" (2 dice results become
        // Cavalry hits), "1 — Veterans" (Enemy loses 2 Battle Dice for one roll),
        // "1 — Military Education" (a General from the discards).
        CAVALRY_POWER: 1, CAVALRY_HITS: 2, VETERANS_POWER: 1, VETERANS_DICE: 2, EDUCATION_POWER: 1,
    },
    /** Action Cards whose whole effect is a printed sentence.
     * rules/06-action-cards.md and the cards' own text (data/cards.json). */
    CARD: {
        // ADM-03 Exceptional Year: "Gain 9 [Ducats]"; "Requires: Administrative Skill
        // Total (Ruler + Advisor) of at least 3."
        EXCEPTIONAL_DUCATS: 9, EXCEPTIONAL_SKILL: 3,
        // ADM-04 Commercial Growth: "Costs 1 [Administrative Power] less if you have a
        // Development card in play" (and its own 3 Ducats are the card's price).
        COMMERCIAL_DISCOUNT: 1,
        // MIL-06 Military Education looks through the same top of a discard pile
        // that ADM-05 reads, for a Leader instead of an Advisor.
        EDUCATION_DISCARD_LOOK: 5,
        // ADM-05 Harbor Refugees: "Colonists equal to your Colonial Claims + 1 (but
        // maximum 4)"; "Appoint an Advisor from the top 5 discards … no additional cost".
        HARBOR_COLONIST_EXTRA: 1, HARBOR_COLONIST_MAX: 4, HARBOR_DISCARD_LOOK: 5,
        // ADM-08 Revolutionary Ideas: "Research an Idea at the cost of just 2 Monarch
        // Power (of matching type). Score 1 Prestige extra, if this Idea has not yet
        // been Researched by any Opponent."
        REVOLUTIONARY_POWER: 2, REVOLUTIONARY_PRESTIGE: 1,
        // DIP-06 Study Technology: "Research one of their Ideas at the cost of just 1
        // Monarch Power (of matching type)."
        STUDY_POWER: 1,
        // MIL-01 Forced March: "Move an Army up to 4 spaces"; a Hostile or Distant Area
        // and a mountain border each cost 1 extra space.
        FORCED_MARCH_SPACES: 4,
        // MIL-03 Logistics Master: "Take a Recruit Action … where you may use up to 3
        // Units from Exhausted Manpower" (and two Activations).
        LOGISTICS_ACTIVATIONS: 2, LOGISTICS_EXHAUSTED: 3,
        // MIL-09 Siege Assault: Artillery Dice equal to the Tax Value of all Sieged Provinces.
        SIEGE_ASSAULT_DICE: 1,
        // DIP-01 Counterespionage costs 1 Diplomatic Power less with a Spy Network.
        COUNTER_SPY_DISCOUNT: 1,
        // DIP-01 "Exhaust two uses on an active Spy Network".
        DRAIN_USES: 2,
        // MIL-02 "re-roll up to 3 Battle Dice" for one Ill Health token.
        MIL02_REROLL: 3,
        // MIL-07 "move a Ship/Fleet up to 3 spaces".
        MIL07_MOVE: 3,
    },
    EVENT: {
        UNPICKED_RULER_ADM: 2,
        // Bounded serializable Event continuations; costs below are printed on
        // the referenced cards, not tuning values or inferred prose.
        SCRIPT_VERSION: 2,             // serializable recipient-owned continuations
        SCRIPT_LIMIT: 4096,
        SPECIAL: {
            caesaropapism: { ducats: 5 }, illHealth: { fraction: 0.5 }, jesuitCardinals: { adm: 2 },
            columbus: { ducats: 4, dip: 2 }, explorer: { dip: 2 }, safavid: { adjacent: 4 },
            novgorodInfluence: { more: 3, otherwise: 2 }, janissaryPay: { fraction: 0.5 }, pietism: { adm: 2, price: 3 },
            revolts: { perArea: 3 }, heretics: { other: 2 }, plaguePath: { base: 2, ducatsPerArea: 2 },
            imperialIntervention: { areas: 2 }, burgundianSuccession: { claims: 2, mil: 3, dip: 3 },
            disloyalAlly: { influence: 3 }, crimeanSubmission: { price: { adm: 1, dip: 2, mil: 1 } },
            naplesSuccession: { provinces: ['Napoli', 'Salerno', 'Bari'], influence: 2 },
            reformation: { preferred: ['SWITZERLAND', 'SAXONY'], fallback: ['england', 'france', 'scotland', 'denmark'], count: 2 },
            religiousTurmoil: { areas: 2, unrest: [2, 1], rebels: [4, 2], adm: 4 },
            religiousMigrations: { unrest: 2, colonists: 2 },
            lowCountries: { areas: ['NETHERLANDS', 'FLANDERS & WALLONIA'], rebelArea: 'FLANDERS & WALLONIA', rebels: 3, leavesAt: 3, independentRebels: 5 },
            scandinavia: { danishExtra: ['Slesvig', 'Holstein'], swedishExtra: 2 }, witchTrials: { areas: 2, unrest: 2 },
            civilWar: { areas: 2, extraUnrest: 2, rebels: 7 }, diplomaticCrisis: { lostPrestige: 3, prestige: 2 },
            influenceCrisis: { influence: 2 }, defendHre: { manpower: 3 }, covert: { detectAt: 3 },
        },
        // §16.2: "a number of Events equal to the number of players plus 1".
        DISPLAY_EXTRA: 1,
        // §16.2: "The first 3 Events (from the left) are placed face-up".
        FACE_UP: 3,
        // 05-basic-actions step 1-2: taking an Event collects the Ducats on it, and
        // 2 Ducats from the General Supply go onto each Event still face-up.
        COLLECT: 'on the card',
        ADD_PER_LEFT: 2,
        // §16.1: all A-Events of the Age are in the deck; B-Events are listed by
        // the scenario. The transcription is the list until a scenario narrows it.
        DECK: { A: true, B: true, REALM: 'playable' },
        /**
         * §16.5 Secondary Effects — the symbols along the bottom edge of an Event
         * card, resolved left to right after the printed text. Each one is a rule
         * of this section: what it does, and the shape of mortality it prints.
         */
        SECONDARY: {
            // "All players must roll a Rebel Die for each of their Towns/Vassals
            // with Unrest … You roll a maximum of 1 Rebel Die" — the Active Player
            // rolls one, everybody else rolls for every Town.
            UNREST_ACTIVE_DICE: 1,
            // Native Uprising: 1 Colonist from the Pool and Unrest in a Distant
            // Town; one of the two may be ignored.
            NATIVE_COLONISTS: 1,
            NATIVE_UNREST: 1,
            // Attrition: "1 Land Unit as a Casualty for every 4 Deployed Land
            // Units", for every PR at War except the Active Player.
            ATTRITION_RATIO: 4,
            ATTRITION_UNITS: 1,
            // Spread of Religious Ideas: at most 4 tokens a Turn, and 2 of one type.
            SPREAD_MAX: 4,
            SPREAD_MAX_ONE_TYPE: 2,
            SPREAD_NO_CLUSTER_TOKENS: 2,
            // The two Infectious Faiths of §15.1, in the auto-resolution order.
            INFECTIOUS: ['protestant', 'counter-reformed'],
            // Disloyal Vassals: a Vassal token in an Area with no Influence and no
            // Royal Marriage, or with fewer Influence than any Opponent there.
            DISLOYAL_REBEL_PER_TAX: 1,
            // Pirates: one ship into a Maritime Trade Node; the printed node is the
            // one with the most Merchants, ties by Expanded node, then random.
            PIRATE_SHIPS: 1,
            // Cardinal Dies: one Cardinal off the Curia, never the Roma Cardinal.
            CARDINAL_DEATH: 1,
            ROMA_CARDINAL: true,
            // Lost at Sea: 1 Ship of each Opponent not adjacent to a Friendly Port.
            LOST_AT_SEA_SHIPS: 1,
            // Activate Power Struggle: the Upcoming becomes the Active Struggle.
            POWER_STRUGGLE_STEPS: 1,
            // The tokens a symbol may put on the map, named as the map names them.
            TOKENS: { protestant: 'protestant', counterReformed: 'counter-reformed',
                diverse: 'diverse', revolutionary: 'revolutionary' },
        },

    },

    /**
     * The Papal Curia — rules/19-papal-curia.md §19.1-19.3.
     */
    /**
     * §17.4 Power Struggles (advanced rules). The deck is dealt face-up: the top
     * card is the Upcoming Power Struggle; the Event symbol moves it to the Active
     * space, and the next card becomes Upcoming. An Active card is scored in Phase 4
     * Step E and discarded.
     */
    POWER_STRUGGLE: {
        // §17.4 "Scoring Battleground Areas": 1 Prestige per Tax Value Controlled
        // (a Vassal counts as half), 1 for being the only PR with Towns there (Main
        // Map only), 1 for having at least one Alliance/Royal Marriage there.
        PRESTIGE_PER_TAX: 1,
        VASSAL_TAX_HALF: 2,
        SOLE_PRESENCE: 1,
        DIPLOMACY_THERE: 1,
        // Claims in a Battleground Area of the Active or Upcoming card cost this
        // (§17.4 "Claims in Battleground Areas"), not the normal price.
        CLAIM_DIP_COST: 1,
        DISTANT_TRADE_NODES: ['Indian Ocean', 'East Indies', 'China & Japan'],
        DISTANT_TRADE_SOLE: 2,
        DISTANT_TRADE_REQUIRED_REALMS: ['france', 'castile', 'england'],
        DISTANT_TRADE_REQUIRED_NODES: 2,
        DISTANT_TRADE_PENALTY: 3,
        SILK_ROUTE_UNIT_BONUS: 3,
        SILK_ROUTE_MIN_TOWNS: { 'great-horde': 3, persia: 3, muscovy: 2 },
        SILK_ROUTE_PENALTY: 3,
        AREA_PENALTY: 3,
        AREA_REQUIREMENTS: {
            'PS-6': { minimum: 2, realms: ['muscovy', 'novgorod', 'lithuania', 'poland', 'great-horde'] },
            'PSB-3': { minimum: 2, realms: ['castile', 'austria', 'ottomans'] },
            'PSB-4': { minimum: 2, realms: ['france', 'castile', 'austria'] },
            'PSB-6': { minimum: 3, realms: ['poland', 'sweden', 'denmark', 'muscovy'] },
            'PSB-8': { minimum: 3, realms: ['castile', 'france', 'england'] },
        },
        BALKANS_UNIT_BONUS: 3,
        BALKANS_MIN_TOWNS: { ottomans: 6, austria: 6, poland: 4 },
        ITALIAN_WARS_CONTROLLER_BONUS: 2,
        IMPERIAL_BALANCE_INFLUENCE: 3,
        IMPERIAL_BALANCE_PER_NPR: 1,
        NAPOLEON_CAPITAL_BONUS: 5,
        DEFYING_DESTINY_AGE_MULTIPLIER: { 2: 1, 3: 2, 4: 3 },
        DEFYING_DESTINY_BONUS: 3,
        THIRTY_YEARS_CATHOLIC_MIN: 3,
        THIRTY_YEARS_AUTHORITY_GAIN: 1,
        THIRTY_YEARS_AUTHORITY_LOSS: 2,
        THIRTY_YEARS_AUTHORITY_FACTOR: 2,
        THIRTY_YEARS_OFFSET: 4,
        THIRTY_YEARS_ALLY_DIVISOR: 2,
        DELUGE_MIN_AREAS: 2,
        DELUGE_PENALTY: 3,
        BARBARY_PORT_DIVISOR: 2,
        BARBARY_MERCHANT_SCORE: 2,
        BARBARY_PIRATE_SCORE: 2,
        BARBARY_SHIP_SCORE: 1,
        EL_DORADO_SCORE: 3,
        EL_DORADO_INTEREST: 6,
        SPANISH_SUCCESSION_TOWN_MIN: 6,
        SPANISH_SUCCESSION_SCORE: 3,
        SEVEN_YEARS_EXCLUSIVE: 2,
        MANUAL_CRITERIA_CARDS: [],
        PROVISIONAL_AREA_CARDS: ['PSB-2', 'PSB-8', 'PSB-10'],
        PROVISIONAL_CRITERIA_CARDS: ['PS-4', 'PS-5', 'PSB-1', 'PSB-5', 'PSB-7'],
    },

    /**
     * p. 15 "Fabricate Claims": 2 Diplomatic Power per Claim. §17.4 lowers it to
     * POWER_STRUGGLE.CLAIM_DIP_COST inside a Battleground Area.
     */
    FABRICATE: {
        DIP_PER_CLAIM: 2,
    },

    CURIA: {
        // §19.1: "a minimum of 2 Cardinals" for Uncontested Control, and the track
        // numbers its regular slots 1-6.
        UNCONTESTED_MIN: 2,
        SLOTS: 6,
        // "always 1 more than the number of Catholic PRs currently active"
        SLOTS_OVER_CATHOLICS: 1,
        // §19.2: the Papal Controller's +1 Diplomatic Power, the 1 Administrative
        // Power off every Increase Stability Action, and the Ducat off each Advisor.
        STABILITY_DISCOUNT: 1,
        ADVISOR_DISCOUNT: 1,
        // §19.2 "Uncontested Papal Controller": Prestige = Catholic PRs - 1, max 3.
        UNCONTESTED_PRESTIGE_MAX: 3,
        // §19.3: 1 Papal Action per Round in Ages I and II, at 2 Diplomatic Power.
        ACTIONS_PER_ROUND: 2,
        EXCOMMUNICATE_POWER: 2,
        CRUSADE_POWER: 2,
        AGES: [1, 2],
        // §19.3 "Excommunicate Ruler": the Ruler's Realm loses 1 Prestige and 1
        // Cardinal, and discards 4 Influence from Catholic Areas.
        EXCOMMUNICATE_PRESTIGE: 1,
        EXCOMMUNICATE_CARDINALS: 1,
        EXCOMMUNICATE_INFLUENCE: 4,
        // "Call Crusade": the target Area needs 2 Provinces owned by Muslim Realms;
        // the free Declare War gives 1 Prestige and 2 Mercenary Infantry.
        CRUSADE_MUSLIM_PROVINCES: 2,
        CRUSADE_PRESTIGE: 1,
        CRUSADE_MERCENARIES: 2,
        // §19.3 "Crusade Scoring": 2 Prestige to each Realm Committed to Crusade,
        // and -2 if the Area still holds a Muslim Province (or nobody committed).
        CRUSADE_SCORE: 2,
        CRUSADE_FAIL: 2,
        // §19.1 "Capturing Roma": holding Roma means the Roma Cardinal is the only
        // one the Realm may keep.
        ROMA_SLOT: 'roma',
        CATHOLIC: ['catholic', 'counter-reformed'],
    },

    /**
     * Sieges and Occupation — rules/09c-battles-sieges.md §9.8 and
     * rules/09a-war-capacities-units.md (Siege Strength of a Unit).
     */
    SIEGE: {
        // §9.8 step 2: the Action's own Military Power covers the first Unit,
        // and every further Unit taking part costs 1 more.
        ACTION_POWER: 1,
        // MIL-IDEA-02 "Defensive Mentality": 1 Military Power makes a Siege fail
        // after an Artillery face of the owner's die.
        DEFENSIVE_MENTALITY_POWER: 1,
        // Printed Siege Strength (§09a): infantry 1, cavalry ½ rounded down,
        // artillery 2. The same numbers as the Unit table, read here by rule.
        STRENGTH: { infantry: 1, cavalry: 0.5, artillery: 2 },
        // §09a: "Artillery may Siege 2 Small Provinces or 1 Large Province at the
        // cost of just 1 Military Power" — its own Action price, not a neighbour's.
        ARTILLERY_ALONE: 1,
        // Cavalry Strength is halved and rounded down, so 1 Cavalry sieges nothing.
        ROUND_DOWN: true,
    },

    /**
     * Non-Player Realms — rules/13-non-player-realms.md §13.4-13.5. An NPR defends
     * an Area with Infantry equal to its MC there, halves that when it is a PR's
     * Active Ally, and in Phase 3 may invade (§13.5).
     */
    NPR: {
        // §13.4 "If an NPR is the Active Ally of a PR, they defend with only half
        // their MC."
        ALLY_HALF: 0.5,
        // §13.4: Distant NPR defense doubles Province Tax, unless it bears Ill Health.
        // This does not double Strength, Allied recruitment or +1 Manpower tokens.
        DISTANT_DEFENSE_MULTIPLIER: 2,
        OFF_MAP_STRENGTH_MULTIPLIER: 2,
        /** Scenarios III OR9 "Aggressive DNPRs": the Invasion force after the DoW. */
        AGGRESSIVE_DNPR_UNITS: 3,
        OFF_MAP_ALLIANCE_COST: 3,
        // §13.5 step 2: "add Unrest to 2 Towns/Vassals belonging to players at War
        // with the NPR".
        INVASION_UNREST: 2,
        // §13.5 step 3: "Place NPR Units there equal to ½ of the current NPR
        // Strength, ignoring Provinces in Areas with Units Hostile to the NPR."
        INVASION_HALF: 0.5,
        // §13.4 "Beyond the first Round of Battle": an NPR Retreats while it has
        // fewer Units than its Enemy, unless it defends its Capital Area.
        RETREAT_WHEN_FEWER: true,
        // §13.4 "NPR behavior in Battle": a force of 3+ Units may have a Leader.
        LEADER_MIN_UNITS: 3,
    },

    /**
     * The Holy Roman Empire — rules/18-holy-roman-empire.md §18.1, and the
     * Elector Areas of §18.3. Imperial Authority is 0..+6, the 1444 Emperor starts
     * at +3, and the printed bonus table is read from these numbers.
     */
    HRE: {
        MIN: 0,
        MAX: 6,
        // §18.1: "In a 1444 setup, the Emperor starts with +3 Imperial Authority."
        SETUP_AUTHORITY: 3,
        SUBJECT_RESEARCH_LIMIT: 3,
        // §18.1: "The Emperor can increase their Imperial Authority by 1 step as an
        // Action (by spending Administrative Power equal to 1 plus their current
        // Imperial Authority level)".
        RAISE_STEP: 1,
        RAISE_COST_BASE: 1,
        // §18.1: "Imperial Authority is capped at 1 + the current number of Elector
        // Areas" — and §18.3 prints five of them.
        ELECTOR_AREAS: EUGeography.snapshot().hre.electors.slice(),
        // §18.3: "the 5 Elector Areas are Saxony, Westphalia, Brandenburg, Bohemia,
        // Rhineland" — the cap takes 1 + how many of them still count.
        CAP_BASE: 1,
        // §18.7 "HRE Religion": "The HRE's Religion cannot change until Age III,
        // from which point onwards it is checked at the end of each Round".
        RELIGION_FROM_AGE: 3,
        // §18.1 table: "If below +3 Imperial Authority upon Election" → +1, and
        // §18.9: "If Imperial Authority is below +3 following the election of a new
        // Emperor, Imperial Authority increases by 1".
        ELECTION_FLOOR: 3,
        // §18.9: "If the Emperor has +4 Imperial Authority or less when their current
        // Ruler is replaced or discarded, an Imperial Election must be held".
        ELECTION_MAX_AUTHORITY: 4,
        // §18.9: "If no PR is eligible to become Emperor … Imperial Authority drops
        // by 2".
        ELECTION_NOBODY: 2,
        // §18.5: "they will lose 1 Imperial Authority and must remove 3 Influence
        // from HRE Areas".
        INFLUENCE_PENALTY: 3,
        // §18.1 "Additional Bonuses", the printed table: at +1 or higher the Emperor
        // may use Defending the HRE; +2/+3 is +1 Diplomatic Power; +4/+5 adds +1
        // Military Power; +6 adds +1 Prestige on top. Each row is a threshold.
        BONUS_ROWS: [
            { at: 1, dip: 0, mil: 0, prestige: 0, defend: true },
            { at: 2, dip: 1, mil: 0, prestige: 0 },
            { at: 4, dip: 1, mil: 1, prestige: 0 },
            { at: 6, dip: 2, mil: 1, prestige: 1 },
        ],
    },

    /**
     * Rebels — rules/14-rebels.md §14.1-14.4 and rules/04 §4.3 (steps G-I) and
     * §4.3 step C (Rebels Siege or Move). Unrest sits on a Town or a Vassal, a
     * Rebel Die is rolled per Area, and a Rebel Unit sieges one Small Province or
     * half of a Large one.
     */
    REBELS: {
        // §4.3 G: "must add Unrest to 1 of their Towns in each affected Area".
        G_UNREST_PER_AREA: 1,
        // §4.3 H1: "Players still at War must add Unrest to 2 of their Towns."
        H_WAR_UNREST: 2,
        // §4.3 H2/H3: the Stability that adds and the Stability that removes.
        H_BAD_STABILITY: -2,
        H_GOOD_STABILITY: 2,
        // §14.2: a Rebel Die is one die per Town/Vassal with Unrest. The printed
        // table has six results, and the Rebellion die sheet (EU4/Токены, жетоны и
        // модели/Rebellion-Die.png) draws six faces: a flag (Rebellion), a "2"
        // (Lose 2 D), a cube (Lose 1 d), a manpower icon (Exhaust 1 m), a crossed
        // fork (Remove 1 u) and a blank (No effect). The "Rebellion" face is the
        // only one that is not paid in Ducats or Power.
        DIE_FACES: [
            'rebellion',             // Rebels Siege (or a Unit is lost) — §14.2
            'power',                 // Lose 1 Monarch Power
            'manpower',              // Exhaust 1 Manpower
            'ducats',                // Lose 2 Ducats
            'unrest',                // Remove 1 Unrest
            'nothing',               // No effect
        ],
        // The price of the payed results, printed in the table of §14.2.
        DUCATS: 2,
        POWER: 1,
        MANPOWER: 1,
        // §14.2 "Inability to pay the Cost of a roll": 2 Ducats instead of Power or
        // Manpower; with 5+ Interest tokens and no Ducats the Realm goes Bankrupt.
        SUBSTITUTE_DUCATS: 2,
        // §14.3: the Siege Strength of a Rebel Unit, and the size of a Province in
        // those Units: Small = 1, Large = 2.
        UNIT_STRENGTH: 1,
        LARGE_COST: 2,
        SMALL_COST: 1,
        // §14.3 "Rebel Units Sieging" ties: pick Provinces alphabetically.
        PICK_ALPHABETICAL: true,
    },

    /**
     * Religion — rules/15-religion-and-faith.md, rules/04 Sequence of Play §4.3 G
     * and rules/05-basic-actions.md («Convert Area», «Change State Religion»).
     */
    RELIGION: {
        // §15: the faiths of the Main Board, as the boards print them.
        FAITHS: ['catholic', 'orthodox', 'muslim', 'protestant', 'counter-reformed', 'diverse'],
        // §15.2: from Age II a Catholic Realm may become Protestant and back.
        CONVERT_FROM_AGE: 2,
        // §15.3 «Religious Dissent»: Unrest to 1 own Town in each such Area, and
        // either 1 Influence less or Unrest to 1 Vassal there (§4.3 G).
        DISSENT_UNREST: 1,
        DISSENT_INFLUENCE: 1,
        // 05-basic-actions «Convert Area»: 2 Administrative Power + 3 Ducats.
        CONVERT_POWER: 2,
        CONVERT_DUCATS: 3,
        // §15 Protestant Ability: 1 Administrative Power off the Convert Area
        // Action, and off the Development Action Card.
        PROTESTANT_CONVERT_DISCOUNT: 1,
        // 05-basic-actions «Change State Religion»: no Power, but the price below.
        CHANGE_PRESTIGE: 2,
        CHANGE_STABILITY: 1,
        CHANGE_MARRIAGE: 1,
        CHANGE_INFLUENCE: 5,
        CHANGE_UNREST: 1,
        COUNTER_REFORM_ADM: 3,
        // §15 Orthodox Ability: 1 Administrative Power off raising Stability from
        // -1 to 0 or from 0 to +1.
        ORTHODOX_STABILITY_DISCOUNT: 1,
        // §15: the Papal States always remain Catholic (§15.2).
        PAPAL_ALWAYS_CATHOLIC: 'papal-states',
    },

    /**
     * Diplomacy — rules/11-diplomatic-relations.md, rules/09a §9.1 and
     * rules/05-basic-actions.md §5.4-5.5. War and Peace are §10.
     */
    DIPLO: {
        // rules/05 §5.2 "Call to Arms (0–2 Influence per Alliance)": 2 Influence
        // for an Offensive CtA, 1 for a Defensive one; ½ of the NPR Ally's Tax
        // Value arrives as Allied Units, capped at 5, and 1 Military Power comes
        // with an Ally that borders a new Enemy (rules/05, rules/11 §11.3).
        CTA_OFFENSIVE: 2,
        CTA_DEFENSIVE: 1,
        CTA_HALF: 0.5,
        CTA_MAX_UNITS: 5,
        CTA_ADJACENT_MP: 1,
        // rules/11 §11.3 "Refusing a CtA": a refused Defensive CtA costs 2 Prestige
        // and 5 Influence from the former Ally's Areas, and puts a Truce on the
        // Capital of a former NPR Ally (and on both when it is a PR).
        CTA_REFUSE_PRESTIGE: 2,
        CTA_REFUSE_INFLUENCE: 5,
        CTA_REFUSE_TRUCE: true,
        // 11.1: no Area holds more than 5 Influence, and a single Turn adds at
        // most 2 there; the first Influence of a Turn costs Diplomacy, the rest
        // may be paid in Ducats (05-basic-actions "Influence").
        INFLUENCE_MAX: 5,
        INFLUENCE_PER_TURN: 2,
        // DIP-IDEA-01 "Benign Diplomas": 3 per Area, and 3+ at once give one free.
        BENIGN_PER_AREA: 3,
        BENIGN_FREE_AT: 3,
        INFLUENCE_DUCATS: 3,
        INFLUENCE_POWER: 1,
        SUPPLY_CUBES: 30,
        // 11.2 / 11.3: three of each; Cabinet grants one extra token.
        MARRIAGES: 3,
        ALLIANCES: 3,
        CABINET_EXTRA_RELATIONS: 1,
        // §5 Forge Alliance; Action Cards DIP-03/04 (2023 printing).
        FORGE_TAX_FACTOR: 0.5,
        FORGE_MIN_POWER: 1,
        FORGE_MAX_POWER: 3,
        FORGE_MIN_INFLUENCE: 2,
        MARRIAGE_MIN_INFLUENCE: 1,
        NEW_ALLIANCE_INFLUENCE: 2,
        SPY_ALLIANCE_DISCOUNT: 1,
        // 05-basic-actions "Player-to-Player Diplomacy": 1 Diplomatic Power each.
        MARRIAGE_POWER: 1,
        ALLIANCE_POWER: 1,
        // §5 Player-to-Player Diplomacy: agreed cash and Province sales.
        SUPPORT_DUCATS_PER_DIP: 10,
        SUPPORT_POWER: 1,
        SALE_MIN_DUCATS: 3,
        SALE_MAX_DUCATS: 15,
        SALE_PARTY_ADM: 1,
        SALE_CORE_PRESTIGE_PER_TAX: 2,
        // 09a §9.1 "Declare War": 1 Military Power, −2 Stability without a CB,
        // −1 more when the target is a Realm you are Married to.
        WAR_POWER: 1,
        WAR_STABILITY: 2,
        WAR_MARRIAGE_STABILITY: 1,
        // 10.1 "Total Victory": all of the Enemy's de jure Provinces occupied and
        // no deployed Land Units; "Partial Victory": 2:1 deployed Land Units.
        TOTAL_VICTORY_OCCUPY: 1,
        PARTIAL_VICTORY_RATIO: 2,
        // 10.2 "Surrendering": the loser drops 2 Prestige, the winner gains 2.
        SURRENDER_PRESTIGE: 2,
        // 10.4 Truces last until Phase 3 of the next Round: the Cleanup Phase of
        // this Round is followed by the Peace & Rebels Phase of the next one.
        TRUCE_PHASES: 1,
        // 10.1 "White Peace": "Any PRs involved lose 1 Prestige each."
        WHITE_PRESTIGE: 1,
        // terms "Keep Current Board State": a Ransom for an Occupied Capital and
        // 3 Ducats per Tax Value of a Province the Victor gives back.
        CAPITAL_RANSOM: 10,
        RETURN_PER_TAX: 3,
        // …and the whole demand is capped at 2 x the Loser's Tax Income, counted
        // after the returned Provinces have left their mat.
        DEMAND_CAP_TAX: 2,
        // terms "Humiliation": 2 Prestige per Tax Value returned, at most 10.
        HUMILIATION_PER_TAX: 2,
        HUMILIATION_MAX: 10,
        // terms "Force Conversion": the Victor gains 3 and the Loser loses 5
        // Prestige; the Loser removes 4 Influence from the board.
        CONVERSION_WIN_PRESTIGE: 3,
        CONVERSION_LOSE_PRESTIGE: 5,
        CONVERSION_INFLUENCE_REMOVED: 4,
        // terms "Secure Desired Succession": 3 Prestige per token removed.
        SUCCESSION_PER_TOKEN: 3,
        SUCCESSION_TAX_MAX: 5,
        SUCCESSION_INFLUENCE: 4,
        ANNEX_ALLY_PRESTIGE: 2,
        CLAIM_UNREST: 2,
        // §23: six Claim/Core plus two Claim/CB tokens share the PR supply.
        CLAIM_TOKENS: 8,
        CONVERSION_INFLUENCE: 2,
        // terms "Vassalization": Influence added to the Loser's Realm.
        VASSAL_INFLUENCE: 2,
        // 10.2: a Surrender lets the Enemy enforce as if a Partial Victory.
        SURRENDER_TERMS: 'partial',
    },

    /**
     * Trade — rules/12-trade.md §12.1-12.5 and rules/05-basic-actions.md (Trade).
     * The cards are data (data/trade.json); only the rules about them live here.
     */
    TRADE: {
        // §05 "Trade (1 Diplomatic Power)": the Action costs 1, and draws 3 cards.
        ACTION_POWER: 1,
        DRAW: 3,
        // Idea "Shrewd Trade Practices": 4 Trade Cards instead of 3.
        SHREWD_DRAW: 4,
        // §12.6 the Trade Nodes of the Distant Continents (DD 265B, 365B, 42A-3).
        DISTANT_NODES: ['n-america', 's-america', 'ivory-coast', 'indian-ocean', 'east-indies', 'china-japan'],
        // §05 step 2: "discard them all, collect 2 Ducats, and skip the rest".
        DECLINE_DUCATS: 2,
        // §12.4: each Merchant is worth this much Trade Power.
        POWER_MERCHANT: 1,
        // §12.5: a Key Province Owned is worth this, and a printed "+" adds this
        // much more; a Light Ship on a Trade Protection slot adds its own ship.
        POWER_PROVINCE: 1,
        POWER_PLUS: 1,
        POWER_SHIP: 1,
        // §12.4: the starting Merchants of a Realm when the setup card prints none.
        MERCHANTS: 2,
        // §12.1 "Gold and Inflation": income above 1/2 of Base Tax costs either
        // 1 Administrative Power or 1 Interest token.
        GOLD_DIVISOR: 2,
        GOLD_AP: 1,
        GOLD_INTEREST: 1,
        // §12.6 "Distant Trade": the printed numbers of the four Distant
        // Continents (boards/e0: "America — 1; Africa — 2; India & Arabia — 3;
        // Far East — 4"), keyed by the map's own region names.
        CONTINENTS: {
            'Америка': 1,
            'Африка — дальняя карта': 2,
            'Индия и Аравия': 3,
            'Дальний Восток и Австралия': 4,
        },
        // §12.1 "Slaves": using the card in Age III or IV loses 1 Prestige.
        SLAVES_AGE: 3,
        SLAVES_PRESTIGE: 1,
        // §12.5: how many players may collect from one node in one Action — one
        // per printed Income row (three rows on every card of the deck).
        INCOME_ROWS: 3,
        // §05 step 3 / §12.3: a Light Ship moved by a Trade Action must enter a Sea
        // Zone adjacent to the chosen node, and each such Ship adds 1 Trade Power.
        // The Trade Action carries that move itself (`tradePay.ship`) now that
        // Port/Sea Zone/Trade Node links come from the geography importer.
        SHIP_MOVE: true,
        // Printed board (deluxe map): the Areas whose border touches the circle of
        // an Inland Trade Node. §02 map: "Maghreb and Aleppo are located in the
        // impassable deserts ... adjacent to all named Areas that share a border
        // with the desert". Used by DD RAID, PS cards and bot "Town adjacent to
        // the Node" checks instead of the Key-Province approximation.
        INLAND_NODE_AREAS: {
            'champagne': ['SEINE', 'BURGUNDY'],
            'saxony': ['SAXONY', 'WESTPHALIA', 'RHINELAND'],
            'wien': ['AUSTRIA', 'BOHEMIA', 'ROYAL HUNGARY'],
            'krakow': ['MAZOVIA & MALOPOLSKA', 'WIELKOPOLSKA'],
            'novgorod': ['NOVGOROD', 'ESTONIA & LIVONIA'],
            'kiev': ['WESTERN UKRAINE', 'WHITE RUTHENIA', 'RED RUTHENIA'],
            'kazan': ['KAZAN', 'CENTRAL RUSSIA'],
            'astrakhan': ['ASTRAKHAN', 'SARATOV'],
            'maghreb': ['SOUTHERN MOROCCO', 'ALGIERS', 'NORTH SAHARA', 'TUNISIA', 'TRIPOLITANIA'],
            'aleppo': ['SYRIA', 'KURDISTAN', 'IRAQ'],
        },
        // §9b "Naval Movement during other Actions": the Trade Action moves 1 Ship.
        MOVE_SHIPS: 1,
    },

    /**
     * Ideas, Missions and Milestones — rules/08-ideas.md, rules/17-victory-and-prestige.md
     * §17.2-17.3. The faces themselves are data (data/ideas.json).
     */
    IDEAS: {
        // The 1618 Setup Cards abbreviate three Idea titles on their "Ideas" line.
        CARD_ABBREVIATIONS: { 'QftNW': 'Quest for the New World', 'Tercios/Jan.': 'Tercios/Janissaries', 'Tercios/Janissaries': 'Tercios/Janissaries' },
        // ADM-IDEA-09 "Scientific Revolution": the Research Action costs 1 less.
        SCIENTIFIC_DISCOUNT: 1,
        // …and its Minor Action: swap an unpicked display Idea for 1 ADM.
        SWAP_POWER: 1,
        // Instant effects: Constitutional Monarchy's 3 DIP → 1 Stability offer,
        // Absolute Monarchy's 2 Monarch Power of a chosen type.
        CONSTITUTIONAL_DIP: 3,
        ABSOLUTE_POWER: 2,
        // 08-ideas: the display starts as a 3 x 3 grid: 3 Ideas of each type, one
        // of them Basic. The number of faces on a 2023 sheet is ten.
        DISPLAY_PER_TYPE: 3,
        // 08-ideas "Upon Researching an Idea": 2 Prestige for the researcher, and
        // 1 more to everyone who had it when it is the second or third research.
        PRESTIGE: 2,
        PRESTIGE_EARLIER: 1,
        // "Once 3 players have gotten the Idea, only the player Researching that
        // Idea scores Prestige for the Research Action."
        SHARED_UP_TO: 3,
        // 08-ideas "Government Forms": only one such Idea at a time.
        GOVERNMENT_FORMS: 1,
        // The three columns of the display, one per Monarch Power type, are the
        // decks an unpicked Idea of "matching type" goes back to (§08-ideas). The
        // key of `state.ideas.display` is the deck.
        DECKS: ['adm', 'dip', 'mil'],
    },

    MISSIONS: {
        REALM_ALIASES: { castile: ['spain'], muscovy: ['russia'], poland: ['polish-lithuania'],
            brandenburg: ['brandenburg-prussia'], spain: ['castile'], russia: ['muscovy'],
            'polish-lithuania': ['poland'], 'brandenburg-prussia': ['brandenburg'] },
        MERCHANTS_MAX: 3,
        SHIP_SUPPLY: 15, // §9.4: fifteen Ships in each player's supply.
        OVERSEAS_PROVINCES: 3, // Generic 3D, missions-generic.md.
        DOMINATE_PORTS: 4, // Generic 2D, missions-generic.md.
        // The hand of Missions itself is CARDS.MISSIONS (Phase 1 D).
        // 17.3 "Completing a Milestone": 1st, 2nd and 3rd players score these.
        // Build a Trade Fleet, Trade Expansion, Lucrative Trade and Trade Partnership.
        TRADE_FLEET_LIGHT_SHIPS: 4,
        TRADE_EXPANSION_NODES: 5,
        LUCRATIVE_TRADE_DUCATS: 15,
        TRADE_PARTNERSHIP_DUCATS: 15,
        MILESTONE_PRESTIGE: [5, 3, 1],
        // 17.3: there are always 4 available Milestones, one per deck.
        MILESTONE_DECKS: 4,
        // The Battle Dice a Battle Action or a General may add to one roll
        // (09c §9.6 step 2). Until those cards are modelled, the walk and the
        // tests ask the rule for the number instead of writing one down.
        MAX_EXTRA_DICE: 3,
        // The four decks a Milestone is drawn from, one card each (17.3).
        MILESTONE_CATEGORIES: ['economics', 'expansion', 'politics', 'warfare'],
        // The lower-right corner of a Milestone face prints one of these two
        // kinds of extra reward; every player completing it takes the same one.
        REWARD_POWER: '^(Administrative|Diplomatic|Military) Power$',
        REWARD_DUCATS: '^Ducats?$',
        POWER_WORD: { Administrative: 'adm', Diplomatic: 'dip', Military: 'mil' },
    },

    /**
     * The Cleanup Phase — rules/04-phases-03-05-and-scoring.md §4.5 and §4.6.
     * Everything a Round hands out for free at its end lives here.
     */
    COLONIES: {
        // Colonists a PR may add to the Pool in one Cleanup, at most (rules/04 A5).
        CLEANUP_MAX: 4,
        // Colonize costs 4 Administrative Power, or Colonists, or a mix (rules/05 p. 14).
        COLONIZE_COST: 4,
        // Explore: 1 Diplomatic and 1 Military Power for the Action (rules/05 p. 12).
        EXPLORE_DIP: 1,
        EXPLORE_MIL: 1,
        // Each re-roll costs 1 Diplomatic Power, at most 2 re-rolls (rules/05).
        REROLL_DIP: 1,
        REROLLS_MAX: 2,
        // A hazard face costs 1 more Diplomatic Power, and allows vacant Territories only.
        HAZARD_DIP: 1,
        // Faces of the Exploration Die, read from its die sheet (EU4/Токены, жетоны и
        // модели/Без названия.jpg): three faces show 1, one shows 2, and two carry the
        // skull hazard — a 2 and a 3. The text names the same two hazard faces.
        DIE_FACES: [
            { n: 1, hazard: false }, { n: 1, hazard: false }, { n: 1, hazard: false },
            { n: 2, hazard: false }, { n: 2, hazard: true }, { n: 3, hazard: true },
        ],
    },

    CLEANUP: {
        // §4.5 A1: Allied Units leave the Armies and go back to Available Manpower.
        // An Active Ally's Units are recorded on the mat as `activeAllyStrength`
        // when the War opens (rules/13 §13.4), so A1 moves that number out — the
        // count is per Realm, not a constant of the rule.
        ALLIED_UNITS: 0,
        // §4.5 B1: an Alliance with a DNPR of this Base Tax or more is removed.
        DNPR_TAX_DROP: 10,
        // §4.5 A3: refresh ½ of the Exhausted Manpower, at least 3, at most 6.
        // The numbers themselves are ARMY.REFRESH_HALF / REFRESH_MIN / REFRESH_MAX.
        // §4.5 C: the hand is cut back to ROUND.HAND_LIMIT.
        // §4.6 1-3: the next Age brings new Milestones and new Ideas.
        MILESTONES_PER_AGE: 4,
    },

    // Diagnostic event decks: board for each successive Age, and draws per Round.
    QA_SCENARIO: { BOARDS: ['1444', '1444', '1618', '1618'], EVENT_ACTIONS: 2 },

    SCENARIO: {
        DOUBLE: 2,
        HALF: 2,
        // "All players may pick two Missions from their green starting Missions":
        // the picks of a Realm a variant adds to a page that prints no number.
        MISSION_PICKS_DEFAULT: 2,
        FIRST_ROUND: 1,
        IMPERIAL_FAVORS_POOL: 6,
        IMPERIAL_FAVOR_UNITS_PER_IA: 2,
        BALTIC_PORT_PRESTIGE: 2,
        BALTIC_SHIPS_FIRST: 4,
        BALTIC_SHIPS_SECOND: 2,
        BALTIC_NO_PORT_PENALTY: 4,
        BALTIC_NO_SHIP_PENALTY: 2,
        BALTIC_SEAS: ['SKAGERRAK', 'BALTIC SEA', 'GULF OF BOTHNIA'],
        BALTIC_PORTS: ['København', 'Lund', 'Kalmar', 'Stockholm', 'Åbo', 'Viborg',
            'Reval', 'Riga', 'Memel', 'Königsberg', 'Danzig', 'Stettin', 'Lübeck', 'Neva'],
        INCA_NATIVE_DNPRS: ['quillacos', 'charcas', 'mapuche'],
        INCA_DRAW_CARDS: 2,
        INCA_MIL_INFANTRY: 2,
        INCA_AMERICA_CONTINENT: 1,
        S3_05_AMERICA_AFRICA_LAST_AGE: 2,
        S3_05_FAR_EAST_FIRST_AGE: 2,
        S4_10_MISSION_3G_COPIES: 2,
        S3_06_REPLACEMENT_POWER: 12,
        S3_06_REPLACEMENT_PRESTIGE: 10,
        S3_06_REPLACEMENT_AGE_MIN: 3,
        DISTANT_MILESTONES: ['Discover New Continents', 'Global Trade Network',
            'Circumnavigation', 'Expand Overseas', 'Colonial Tension',
            'Seize Colonies', 'Colonial Empire', 'Trade Hegemon'],
        PATRIOT_REBELS: 5,
        PATRIOT_UNREST: 2,
        PATRIOT_INFLUENCE: 2,
        SEJM_FIRST_SLOT: 0,
        // Defying Destiny (Book IV)
        SPEED_EVENT_ACTIONS: 2,
        SPEED_DISPLAY_MULT: 2,
        SPEED_DISPLAY_EXTRA: 1,
        S4_06_TRADE_PRESTIGE_ROWS: [3, 2, 1],
        S4_06_PORT_PRESTIGE: 1,
        S4_06_SLOT_PRESTIGE: 1,
        S4_08_CAPITALS_FOR_WIN: 2,
        S4_08_SIEGE_ASSAULT_COST: 1,
        SHIA_DEVELOP_COST: 1,
        SHIA_DEVELOP_REGION: 'Индия и Аравия',
        STEPPE_HORDE_CAV_RATIO: 0.5,
        STEPPE_HORDE_MOVE_BONUS: 1,
        STEPPE_HORDE_PEACE_UNREST: 2,
        S4_08_ROMA_PROVINCE: 'Roma',
        S4_08_CONSTANTINOPLE: 'Constantinople',
    },

    SRC: {
        ROUND: 'rules/04-sequence-page-08.md',
        PASS: 'rules/04-sequence-page-08.md (Passing), rules/20-21-two-players-elimination.md §20.2',
        ELIMINATION: 'rules/20-21-two-players-elimination.md §21',
        BOT: 'rules/solo-bot-01-03-setup-sequence-choices.md, rules/solo-bot-07-09-turn-defend-siege-colonize-event.md, cards/bot-deck.md',
        TURN: 'rules/04-sequence-page-08.md §4.2 (Turns, Passing, Event Action)',
        CARDS: 'rules/06-action-cards.md (three decks, hand, keep cost, reshuffle)',
        ECONOMY: 'rules/04-phases-03-05-and-scoring.md §4.4, rules/07-governing.md §7.4',
        REBELS: 'rules/14-rebels.md §14.1-14.4, rules/04-phases-03-05-and-scoring.md §4.3 G-I, C',
        HRE: 'rules/18-holy-roman-empire.md §18.1, §18.3',
        NPR: 'rules/13-non-player-realms.md §13.4-13.5, rules/09a-war-capacities-units.md (MC)',
        UNITS: 'rules/09a-war-capacities-units.md, rules/05-basic-actions.md (Cost to Recruit/build)',
        MONARCH: 'rules/07-governing.md §7.1, §7.3, §4.4 D',
        STABILITY: 'rules/07-governing.md §7.3, rules/05-basic-actions.md §5.3',
        MAT: 'boards/status-and-player-mats.md (Player Mat)',
        SETUP: 'rules/03-game-setup.md (3 Monarch Power, 15 Ducats)',
        ARMY: 'rules/05-basic-actions.md (Recruit Units), rules/04-phases-03-05-and-scoring.md §4.5 A3',
        WAR: 'rules/09b-movement-battle-sequence.md §9.5-9.6, rules/09c-battles-sieges.md §9.7',
        IDEAS: 'rules/08-ideas.md (Research, Prestige, display, Government Forms)',
        CLEANUP: 'rules/04-phases-03-05-and-scoring.md §4.5-4.6 (Cleanup, End of Age)',
        MISSIONS: 'rules/17-victory-and-prestige.md §17.2-17.3 (Missions and Milestones)',
        RELIGION: 'rules/15-religion-and-faith.md, rules/04-sequence-page-08.md §4.3 G, rules/05-basic-actions.md «Convert Area»/«Change State Religion»',
        DIPLO: 'rules/11-diplomatic-relations.md §11.1-11.3, rules/09a §9.1, rules/05-basic-actions.md §5.4-5.5, rules/10-peace-resolution.md',
        DISPLAY: 'rules/06-action-cards.md (Display Cards and the Actions they enable), data/cards.json',
        CARD: 'rules/06-action-cards.md and each card\'s own printed text, data/cards.json',
        CHARACTERS: 'rules/07-governing.md §7.2-7.3, rules/05-basic-actions.md §5.2 (Appoint Advisor/Leader), rules/09a (Leaders in Battle)',
        SIEGE: 'rules/09c-battles-sieges.md §9.8 (Sieges & Occupation), rules/09a (Siege Strength, Artillery)',
        CURIA: 'rules/19-papal-curia.md §19.1-19.3, rules/04-phases-03-05-and-scoring.md §4.4 B/D/E',
        EVENT: 'rules/16a-event-decks-and-guidelines.md §16.1-16.3, rules/16b-event-secondary-effects.md §16.5, rules/05-basic-actions.md (Event Action)',
        TRADE: 'rules/12-trade.md §12.1-12.5, rules/05-basic-actions.md (Trade, 1 Diplomatic Power)',
    },
};
