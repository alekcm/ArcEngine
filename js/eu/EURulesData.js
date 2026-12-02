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
     * Action Cards — rules/06-action-cards.md.
     * The cards themselves are data (cards.json); only the rules about them live here.
     */
    CARDS: {
        // Phase 1 B: every player draws this many, in any mix of the three decks.
        DRAW: 3,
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
        ADVISOR_UPKEEP_MAX: 4,
        LOAN_DUCATS: 5,                // a Loan gives 5 Ducats…
        LOAN_REPAY: 6,                 // …and costs 6 to repay
        LOAN_LIMIT: 5,                 // 5+ Interest tokens: no more Loans, then Bankruptcy
        BANKRUPTCY_STABILITY: -3,
        BANKRUPTCY_PRESTIGE: -5,
        BANKRUPTCY_DISCARD_INTEREST: 3,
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
        infantry: { recruit: 2, mercenary: 4, upkeep: 1, mercenaryUpkeep: 2 },
        cavalry: { recruit: 5, mercenary: 7, upkeep: 1, mercenaryUpkeep: 2 },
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
     * Starting position — rules/03-game-setup.md: "each player puts 3 Monarch
     * Power in each of their pools and 15 Ducats in their Treasury". The setup
     * card of a Realm gives towns and units, not these numbers.
     */
    SETUP: {
        DUCATS: 15,
        MONARCH: 3,
        STABILITY: 0,
    },

    /**
     * Recruiting — rules/05-basic-actions.md (Recruit Units, Cost to Recruit/build)
     * and rules/04-phases-03-05-and-scoring.md §4.5 A3 (the cleanup refresh).
     */
    ARMY: {
        // Recruiting is an Action: 1 Military Power for the whole recruitment.
        RECRUIT_MP: 1,
        // Mercenary Units are capped per Turn and do not use Manpower Capacity.
        MERCENARY_PER_TURN: 3,
        // One Ship may be built in each Port you own, per Turn.
        SHIPS_PER_PORT: 1,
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

    /** Manpower mat — boards/status-and-player-mats.md (Town Track tables). */
    MAT: {
        SMALL_TOWNS: 20,
        LARGE_TOWNS: 8,
        VASSAL_SLOTS: 10,
        // Small Town track: position n (1-based) -> tax, manpower.
        smallTax: n => n,
        smallManpower: n => Math.ceil(n / 2),
        largeTax: n => n * 2,
        largeManpower: n => n,
        vassalTax: n => n,
    },

    /** Sources of the numbers above, for the report and for a reader. */
    SRC: {
        ROUND: 'rules/04-sequence-page-08.md',
        PASS: 'rules/04-sequence-page-08.md (Passing)',
        TURN: 'rules/04-sequence-page-08.md §4.2 (Turns, Passing, Event Action)',
        CARDS: 'rules/06-action-cards.md (three decks, hand, keep cost, reshuffle)',
        ECONOMY: 'rules/04-phases-03-05-and-scoring.md §4.4, rules/07-governing.md §7.4',
        UNITS: 'rules/09a-war-capacities-units.md, rules/05-basic-actions.md (Cost to Recruit/build)',
        MONARCH: 'rules/07-governing.md §7.1, §7.3, §4.4 D',
        STABILITY: 'rules/07-governing.md §7.3, rules/05-basic-actions.md §5.3',
        MAT: 'boards/status-and-player-mats.md (Player Mat)',
        SETUP: 'rules/03-game-setup.md (3 Monarch Power, 15 Ducats)',
        ARMY: 'rules/05-basic-actions.md (Recruit Units), rules/04-phases-03-05-and-scoring.md §4.5 A3',
    },
};
