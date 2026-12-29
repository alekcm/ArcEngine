// EUState.js — the whole game state, and the only description of its shape.
//
// One plain object, JSON-able, owned by the server. No class instances, no
// functions, no Date: a state can be cloned with JSON, hashed, saved to a file
// and replayed. Randomness lives IN it (seed + counter), so the same state plus
// the same commands always gives the same result.
//
// SHAPE below is the contract: every field is listed with its visibility class,
// and tools/eu-guard.mjs fails when the state grows a field that is not listed.
//   'public'  — may be sent to every seat
//   'seat'    — only to the seat that owns it (see EU_VIEW)
//   'secret'  — never leaves the server
/** @satisfies {Record<string, any>} */
const EUState = {
    // Canonical geography names/year are incompatible with pre-import saves.
    VERSION: 2,
    // Six printed Player Realm sets, plus the Extra Player Set of DD p. 23 ("7-Player Variants").
    MAX_SEATS: 8,

    /** field -> visibility class. The guard check reads exactly this table. */
    SHAPE: {
        v: 'public',
        seq: 'public',
        phase: 'public',
        seats: 'public',
        log: 'public',
        opts: 'public',
        realms: 'public',
        mats: 'public',
        pending: 'public',
        round: 'public',
        seed: 'secret',
        rng: 'secret',
        turn: 'public',
        decks: 'secret',
        hands: 'seat',
        // Counter behind hand instance ids; it is part of the replay, so it is
        // as secret as the decks (a hand id would otherwise leak the draw order).
        cardSeq: 'secret',
        // Battles, their counter and a room-local copy of the imported land graph.
        // Scenario exclusions are applied by the rules, not by deleting map facts.
        battles: 'public',
        battleSeq: 'secret',
        // Ships on Trade Protection slots: `{ zone: { seat: count } }`, printed on the map.
        protection: 'public',
        // The Final Scoring of the game, once it has ended (§4.7).
        final: 'public',
        adjacency: 'public',
        // V6: wars and truces, all of them printed tokens on the board.
        wars: 'public',
        warSeq: 'secret',
        truces: 'public',
        // V7: the Idea display with its Tag chits, and the Milestones with their
        // scored places. Both are printed on the open table.
        ideas: 'public',
        milestones: 'public',
        // V8: what each finished Round did for the table, one line per Round.
        rounds: 'public',
        // V10: the Trade deck and its discard pile. The cards left in it are a
        // count on the table, the pile order is the shuffle — as secret as `decks`.
        tradeDeck: 'secret',
        // V13: the Age's Event pile. Its order is the shuffle — as secret as the
        // Action decks; the row dealt from it is on the open table.
        eventDeck: 'secret',
        eventDisplay: 'public',
        roundEventHistory: 'public',
        tradeSeq: 'secret',
        trade: 'public',
        // V16: how many times a Realm went Bankrupt (§14.2 "Inability to pay"):
        // a printed count on the table, not a flag.
        bankruptcies: 'public',
        // V16: which steps of Phase 3 «Peace & Rebels» (G, H, I) are done this
        // Round — the phase is walked once per Round, so the marks are cleared
        // when the next Round opens.
        peace: 'public',
        // V23: the Religion tokens this table has laid on Areas (§15.3, §16.5).
        // The printed faith stays in data/geography.json; this is the history on top.
        // It starts empty (a board with no tokens changed) — see `create`.
        areaFaiths: 'public',
        // V24: the Papal Curia — the Cardinal track, the Roma slot, the Papal
        // Actions of the Round and an active Crusade (§19.1-19.3). Printed cubes
        // on the Status Mat, so the whole table sees them.
        curia: 'public',
        // V24: the Realm carrying the Excommunicated token, if any (§19.3).
        excommunicated: 'public',
        // V26: §17.4 Power Struggles — the face-up deck `{ draw, active, upcoming,
        // discard }` and the Battleground Areas its Active cards mark. Empty until a
        // Scenario deals it or an Event symbol activates the first card.
        powerStruggles: 'public',
        battleground: 'public',
        battlegroundProvinces: 'public',
        extraElectorAreas: 'public',
        // V25: Unrest on the Towns of a Realm with no mat (§13, §14.1). A seat's
        // Unrest lives on its Towns (`mat.towns[i].unrest`); an NPR owns Towns too,
        // and an Event that says "add [Unrest] to all [Towns] in BOHEMIA" must be
        // able to put it there. `{ 'bohemia': ['Praha'] }`.
        nprUnrest: 'public',
        // V24: which Round's Prestige (Phase 4, Step E) was already scored.
        prestigeScoredRound: 'public',
        // V25 (§21): the Realms whose player left the game — their Towns and
        // Vassals stay on the map as one NPR each, and no new Alliance goes to them.
        retired: 'public',
        // V25 (§21): the journal of who left and when.
        eliminated: 'public',
        // V25 (§20.2): the two-player variant's own counters, readable at the table.
        twoPlayers: 'public',
        // V25 (§21): the bottom edge of the additional Unpicked Event, resolved
        // for the Round because a Realm left the table.
        unpickedResolved: 'public',
        // §13.3: which Realm a Dynamic NPR's colour belongs to, as the Scenario's
        // own "Dynamic NPRs" line prints it (`{ pink: 'denmark' }`). `create`
        // starts it empty and a Scenario fills it, so it belongs to the contract.
        dnpr: 'public',
        // V27 (§solo-bot): the seats run by a bot — `{ seat: { realm, level } }`.
        // A bot is a player at this table, so its place and level are open.
        bots: 'public',
        // V28 (S2-01): the starting Missions each seat chose in the lobby, `{ seat: [id…] }`.
        // Each seat's choice is secret until the table starts.
        missionPicks: 'secret',
        // Recipient queue and answers are sliced by EUView; no private targets leak.
        contentEvent: 'secret',
        // Ruler lifecycle triggers consumed by the saved election procedure.
        hreElectionQueue: 'secret',
        // Printed instant Idea rewards use saved, recipient-owned choices.
        ideaEffectQueue: 'secret',
        // Owner decisions when an Active Alliance loses its black Units.
        alliedReturnQueue: 'secret',
        procedureQueue: 'secret',
        // DEBT-SETUP-1: the Province pair a seat takes from the printed options, `{ seat: index }`.
        provinceChoices: 'secret',
        powerChoices: 'secret',
        // §18.6 "Leaving & Rejoining the HRE": the Areas carrying a «Not HRE»
        // token — `{ 'BURGUNDY': true }`. A printed token on the map, so the whole
        // table sees it; `create` starts it empty.
        hreLeft: 'public',
        // §18.7 "HRE Religion": the official Religion of the Empire — `null` (no
        // official Religion), `'catholic'`, `'protestant'`, or `'dissolved'` when a
        // Revolutionary Emperor ended it for good. It starts Catholic.
        hreReligion: 'public',
        nprEmpire: 'public',
        nprHoldings: 'public',
        nprOverlords: 'public',
        scenarioStartAreas: 'public',
        scenarioReplacements: 'public',
        scenarioTriggers: 'secret',
        dnprLand: 'public',
        nprManpower: 'public',
        nprAllies: 'public',
        annexed: 'public',
        revolution: 'public',
        illHealthAreas: 'public',
        hreReligionLog: 'public',
        hreSweep: 'public',
        resolvedEvents: 'public',
        eventPicked: 'secret',
        eventTouched: 'secret',
        pendingWar: 'secret',
        rebels: 'public',
    },

    /**
     * A fresh lobby.
     * @param {{seed?:number, maxSeats?:number, scenario?:string, twoPlayers?:boolean, startYear?:number}} [opts]
     */
    create(opts = {}) {
        const seed = Number.isFinite(opts.seed) ? (opts.seed | 0) >>> 0 : 1;
        // A named Scenario fixes its own number of players (S2-01: six). Without a
        // Scenario the table keeps its four seats, as it always has.
        const named = typeof opts.scenario === 'string' && opts.scenario
            && typeof EU_DATA !== 'undefined' && EU_DATA.scenarios
            ? (EU_DATA.scenarios.scenarios || []).find(s => s.id === opts.scenario) : null;
        // The places of a Scenario's table are the Realms its printed table names
        // (S3-03 "3 players + 1 Bot" prints four), and its own Number of Players
        // when this build could not resolve that list. Without a Scenario the
        // table keeps its four seats, as it always has.
        const seatsWanted = opts.maxSeats | 0
            || (named && Math.max((named.realms || []).length, named.players || 0)) || 4;
        // The side of the board a Scenario plays: its own `### Boards` line when it
        // prints one, else the year its Time Period opens in (S2-04: "1783–1821"
        // is the 1618 map even though its Boards paragraph says nothing).
        const side = (named && named.edition)
            || (named && named.startYear ? EUGeography.sideOfYear(named.startYear) : '');
        const startYear = EUGeography.year(opts.startYear ?? (side || undefined));
        return {
            v: EUState.VERSION,
            seq: 0,
            phase: 'lobby',
            seats: [],
            log: [],
            // §19.1 and the Scenario books: `scenario` names the printed setup
            // (S1-01 …), whose Papal Curia is a fact of the page, not a shuffle.
            opts: { maxSeats: Math.max(1, Math.min(EUState.MAX_SEATS, seatsWanted)),
                scenario: typeof opts.scenario === 'string' ? opts.scenario : '',
                startYear,
                // §20.2: the two-player game without bots is a named variant.
                twoPlayers: !!opts.twoPlayers },
            realms: {},
            // The mats of the seated Realms: towns, ducats, monarch power, units.
            mats: {},
            // Prompt of the moment: what the game is waiting for (`{ kind, seat, … }`).
            pending: null,
            // One entry per finished Round: the printed income of every Realm.
            round: [],
            seed,
            rng: 0,
            turn: { age: 1, round: 1, phase: 'draw', seat: 0, step: 0 },
            // Decks by id (ADM/DIP/MIL): `{ draw: [cardId…], discard: [cardId…] }`.
            // The pile order is part of the state, so a replay draws the same cards.
            decks: {},
            // Hand of a seat: `[{ instance, id, paid }]`, instance unique in the game.
            hands: {},
            cardSeq: 0,
            // Open battles: `{ id, where, attacker, defender, open, round, dice }`.
            battles: [],
            battleSeq: 0,
            // Light Ships on Trade Protection slots: `{ zone: { seat: count } }`.
            protection: {},
            // §4.7 result, set when the game ends.
            final: null,
            // Both client and server start from the same approved land graph.
            adjacency: EUGeography.adjacency({ opts: { scenario: named?.id || '', startYear } }),
            // §18.6: no «Not HRE» token is on the map until the rule or an Event
            // places one — every Area starts inside the printed border.
            hreLeft: {},
            // §18.7: the Empire starts Catholic (the Status Mat prints it).
            hreReligion: 'catholic',
            // Wars: `{ id, attacker, defender, since: {round}, note }`.
            wars: [],
            warSeq: 0,
            // Truces: `{ a, b, untilRound }` — Declare War is refused between a and b.
            truces: [],
            // Idea display: `{ adm: [id…], dip: [], mil: [] }`, and the Tag chits
            // already placed: `{ ideaId: [seat…] }` (§08-ideas).
            ideas: { display: { adm: [], dip: [], mil: [] }, researched: {} },
            // Milestones of the Age: `[{ id, title, scored: [seat…] }]`.
            milestones: [],
            // Report of the Cleanup Phase per finished Round — the only place the
            // Round says what it did: `[{ round, age, refreshed: { seat: n },
            // hands: { seat: n }, alliancesDropped: [...], healed: [...], endedAge }]`.
            rounds: [],
            // Trade (§12): the pile `{ draw: [cardId…], discard: [] }`, the counter
            // behind a drawn copy, and the open table: the three cards revealed by
            // the Trade Action plus where each Merchant stands (`{ seat: nodeId }`).
            tradeDeck: { draw: [], discard: [] },
            tradeSeq: 0,
            trade: null,
            // V16: Bankruptcies of the table (§7.4, §14.2).
            bankruptcies: 0,
            // Phase 3 marks plus its saved D cursor (optional in earlier v2 saves).
            peace: { G: false, H: false, I: false, resolution: null },
            // V23: Religion tokens laid on Areas by this table — `{ AREA: faith }`.
            // The boards' printed faiths stay in the data; this is only what changed.
            areaFaiths: {},
            // V24: the Curia starts empty; a Scenario seats its printed opening.
            curia: { track: [], roma: null, actions: 0, round: '', crusade: null },
            excommunicated: null,
            // V25: the same tracks as a mat, for the Realms that have no mat.
            nprUnrest: {},
            hreElectionQueue: [],
            ideaEffectQueue: [],
            alliedReturnQueue: [], procedureQueue: [],
            nprEmpire: null, nprHoldings: {}, nprOverlords: {}, dnprLand: {}, nprManpower: {}, nprAllies: [],
            annexed: [], revolution: {}, illHealthAreas: [], hreReligionLog: [], hreSweep: [],
            resolvedEvents: [], eventPicked: null, eventTouched: [], pendingWar: null, rebels: {},
            scenarioStartAreas: {}, scenarioReplacements: {}, scenarioTriggers: [],
            // V26: §17.4 — dealt on first use, never invented at setup.
            powerStruggles: { draw: [], active: [], upcoming: null, discard: [], dealt: false },
            battleground: [],
            battlegroundProvinces: [],
            extraElectorAreas: [],
            prestigeScoredRound: '',
            retired: [],
            eliminated: [],
            // §20.2 is named on the lobby (`opts.twoPlayers`); the copy here is
            // what the panel reads without knowing about the lobby.
            twoPlayers: false,
            // §13.3 Dynamic NPRs: the Realm a DNPR token of a colour belongs to, as
            // the Scenario's own "Dynamic NPRs" line prints it — `{ pink: 'denmark' }`.
            // The map board carries the tokens, not the colour table, so this is a
            // fact of the Scenario page and lives in its data.
            dnpr: {},
            unpickedResolved: null,
            bots: {},
            missionPicks: {},
            contentEvent: null,
            provinceChoices: {},
            powerChoices: {},
            // Events (§16.2): the Age's Event deck `{ age, draw: [cardId…], discard }`
            // and the row dealt from it — `[{ id, faceUp, ducats }]`. The pile order
            // is the shuffle and stays secret; the row lies open on the table.
            eventDeck: null,
            eventDisplay: [],
            roundEventHistory: null, // Populated when the round’s events are dealt.
        };
    },

    /** Deep copy for history, saving and "what if". */
    clone(state) {
        return JSON.parse(JSON.stringify(state));
    },

    /**
     * Deterministic random in [0, 1). The counter is part of the state, so a
     * replay that reaches the same point gets the same numbers.
     */
    random(state) {
        state.rng = (state.rng + 1) >>> 0;
        let t = (state.seed + state.rng * 0x6d2b79f5) >>> 0;
        t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },

    /** Integer in [0, n) from the state RNG. */
    pick(state, n) {
        return Math.floor(EUState.random(state) * Math.max(1, n | 0));
    },

    /** Fisher–Yates on a copy, driven by the state RNG. */
    shuffle(state, list) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = EUState.pick(state, i + 1);
            const t = out[i];
            out[i] = out[j];
            out[j] = t;
        }
        return out;
    },

    /** A short, stable fingerprint of the state (for logs and drift tests). */
    hash(state) {
        const text = JSON.stringify(state);
        let h1 = 0x811c9dc5;
        let h2 = 0x1000193;
        for (let i = 0; i < text.length; i++) {
            const c = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
            h2 = (Math.imul(h2 + c, 2246822519) >>> 0) ^ (h1 >>> 13);
        }
        return (h1.toString(36) + h2.toString(36)).slice(0, 12);
    },

    /** Does the state have a field nobody declared? The guard check asks this. */
    undeclared(state) {
        return Object.keys(state).filter(k => !(k in EUState.SHAPE));
    },

    /**
     * A save file, as one string: the state, its version and when it was written.
     * The state is already plain JSON (see the note at the top of this file), so a
     * save is the state itself, wrapped in the envelope a reader can recognise.
     * @param {any} state
     * @param {number} [now] milliseconds since the epoch, passed in by the caller
     * @returns {string}
     */
    toSave(state, now) {
        return JSON.stringify({
            app: 'eu4-arcengine',
            v: EUState.VERSION,
            savedAt: Number(now) || 0,
            // The seed is part of the state and the save is the table's own file:
            // a save that cannot reproduce the dice is not a save.
            hash: EUState.hash(state),
            state,
        });
    },

    /**
     * Read a save back. A file that is not one of ours, or one written by another
     * version, is refused with the reason — never half-loaded.
     * @param {string} text
     * @returns {{ok:true, state:any, savedAt:number}|{ok:false, why:string}}
     */
    fromSave(text) {
        let book = null;
        try { book = JSON.parse(String(text)); } catch { return { ok: false, why: 'это не файл сохранения: не разбирается как JSON' }; }
        if (!book || book.app !== 'eu4-arcengine') return { ok: false, why: 'это не сохранение EU4' };
        if (book.v !== EUState.VERSION) {
            return { ok: false, why: `сохранение версии ${book.v}, а сборка читает ${EUState.VERSION}` };
        }
        const state = book.state;
        if (!state || typeof state !== 'object' || !Array.isArray(state.seats) || !state.turn) {
            return { ok: false, why: 'в сохранении нет стола: повреждён файл' };
        }
        if (state.v !== EUState.VERSION || !state.opts || !Object.hasOwn(EUGeography.book().years, state.opts.startYear)) {
            return { ok: false, why: 'в сохранении устаревшая версия состояния или неизвестная сторона поля' };
        }
        const unknown = EUState.undeclared(state);
        if (unknown.length) {
            return { ok: false, why: 'сохранение знает поля, которых эта сборка не знает: ' + unknown.join(', ') };
        }
        if (book.hash && EUState.hash(state) !== book.hash) {
            return { ok: false, why: 'содержимое сохранения не совпадает с его отпечатком: файл испорчен' };
        }
        // Earlier saves of the Asian replacement board predate its extra Areas.
        // Verify the original hash first and preserve unrelated room graph edits.
        const extra = EUGeography.scenarioRules(state).asianBoardExtra;
        if (extra && state.adjacency && extra.areas?.some(a => !Object.hasOwn(state.adjacency, a))) {
            EUGeography.applyScenarioAdjacency(state.adjacency, state);
        }
        return { ok: true, state, savedAt: Number(book.savedAt) || 0 };
    },

    /** The seat of a player, or null. */
    seatOf(state, seat) {
        return state.seats.find(s => s.seat === seat) || null;
    },
};
