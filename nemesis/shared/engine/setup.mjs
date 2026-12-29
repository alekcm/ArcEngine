// setup.mjs — createGame(): builds the initial state from the lobby configuration.

import { seedFromString, shuffle, randInt, pick } from '../rng.mjs';
import { playableEnemySet, enemySetAllowed, rulesModeOf, normalizeEnemySet, VOIDSEEDER_LAIR_ITEMS } from '../dlc.mjs';
import { bindAttackCards } from './original.mjs';
import { CARCASS_SUPPLY, syncOrigHealth, buildContamDeck } from './core.mjs';
import { initCarnomorphPack } from './carnomorph-setup.mjs';
import { initVoidseeders } from './voidseeders.mjs';
import { characterParts } from '../appearance.mjs';
import { originalShip, randomShip, BASIC_TILES, ADDITIONAL_TILES, ORIGINAL_BASIC_TILES, ORIGINAL_ADDITIONAL_TILES, ADDITIONAL_IN_PLAY, AFTERMATH_PLAYABLE_TILES, EXPLORATION_TOKENS, ORIGINAL_EXPLORATION_TOKENS, roomOfKind } from '../ship.mjs';
import { ATTACK_CARDS, WOUNDS, ITEMS, CHARACTERS, FIELD_DATA, COMPUTER_CARDS, OBJECTIVES, objectivesFor, COORDINATE_CARDS, QUEEN_CARDS, FEATS, ADAPTATIONS, WEAKNESSES, COMMON_CARDS, CHARACTER_TRAITS } from '../data/cards.mjs';
import { eventDeckFor, attackDeckFor } from '../data/deck-cards.mjs';
import { OPS, ask, log, next, run, pname, fx } from './core.mjs';
import './turn.mjs';
import './movement.mjs';
import './combat.mjs';
import './intruders.mjs';
import './carnomorphs.mjs';
import './carnomorph-events.mjs';
import './carnomorph-mutations.mjs';
import './void-flow.mjs';
import './chy-flow.mjs';
import './chy-events.mjs';
import { initChytrids } from './chytrids.mjs';
import './void-events.mjs';
import './events.mjs';
import './rooms.mjs';
import './items.mjs';
import './turrets.mjs';
import './actions.mjs';
import './actions2.mjs';
import './actions3.mjs';
import './original-decks.mjs';
import './intruder-player.mjs';
import { ORIGINAL_CHARACTERS } from '../data/original-characters.mjs';
import './feats.mjs';
import './fielddata.mjs';
import './endgame.mjs';

bindAttackCards(ATTACK_CARDS);

export function createGame(config) {
    // The Redux Carnomorph pack is a lobby id that settles the ruleset; classic expansions still
    // exist only under the original rules.
    const rules = config.rules !== undefined ? rulesModeOf(config.rules)
        : (config.enemySet === 'carnomorphsRedux' ? 'redux'
            : (config.enemySet && config.enemySet !== 'redux' ? 'original' : 'redux'));
    if (config.enemySet === 'carnomorphsRedux' && rules !== 'redux') {
        throw new RangeError('The Redux Carnomorph pack requires the Redux rules');
    }
    const enemySet = normalizeEnemySet(config.enemySet ?? 'redux');
    if (!playableEnemySet(enemySet)) throw new RangeError('Enemy set is not playable: ' + enemySet);
    if (!enemySetAllowed(enemySet, rules)) throw new RangeError('Enemy set ' + enemySet + ' is not playable under the ' + rules + ' rules');
    const seedStr = config.seed || String(Date.now());
    const state = {
        version: 1, enemySet, rules,
        // Distinguishes the Redux Carnomorph variant from classic engine fixtures that happen to
        // run with Redux rules; both share `enemySet: 'carnomorphs'` internally.
        carnomorphRedux: enemySet === 'carnomorphs' && rules === 'redux',
        seedStr, rng: seedFromString(seedStr),
        mode: config.mode === 'random' ? 'random' : 'original',
        round: 0, phase: 'setup',
        players: [], firstPlayer: 0, current: 0,
        queue: [], prompt: null, resume: null, promptSeq: 0,
        log: [], logSeq: 0,
        secret: { tiles: {}, tokens: {}, contamInfected: {}, engines: [], coordinates: null, turretStatuses: [] },
        roomState: {}, intruders: {}, intruderSeq: 0, contamSeq: 0, itemSeq: 0, turrets: [], turretEntries: [],
        bag: [], fireLeft: 8, malfLeft: 8,
        // What the table has been TOLD (not what is true): «летим в пункт X», engine N whole/broken.
        claims: { destination: null, engines: {} }, lastComputerAction: null,
        time: 15, selfDestruct: 0, destination: 'B', shipDestroyed: false,
        podsUnlocked: false, pods: [],
        attackDeck: [], attackDiscard: [], eventDeck: [], eventDiscard: [],
        woundDeck: [], woundDiscard: [],
        itemDecks: { green: [], red: [], yellow: [], support: [], blue: [] }, itemDiscard: {},
        fieldDataDeck: [], computerDeck: [], computerCard: null, computerDiscard: [],
        queenDeck: [], queenPlayed: [], queenHits: 0, queenDead: false,
        nestEggs: 5, nestDestroyed: false, nestDiscovered: false,
        analyzed: { corpse: false, carcass: false, egg: false },
        adaptations: [], adaptationsRemoved: 0, finishOrder: [], carcassCount: 0,
        carcassSupply: CARCASS_SUPPLY, carcassesLost: 0,
        weaknesses: [], weaknessMode: false,   // revealed Weakness keys; hidden ones live in secret.weaknesses
        // Table flow (the server turns it on): players pull Intruder Bag tokens themselves and the
        // Event card waits for everybody's "Ready". Tests and bots keep the engine-only defaults.
        ui: { bagClick: !!(config.ui && config.ui.bagClick), eventAck: !!(config.ui && config.ui.eventAck), finalDraw: !!(config.ui && config.ui.finalDraw) },
        bagSeq: 0, bagLast: null, lastEvent: null, lastEventN: 0,
        // Original p. 27 «Игра за Чужого»: the first dead Character is offered the Intruders, and only
        // they decide (see engine/intruder-player.mjs). The mode exists in every original base game.
        intruderPlayerMode: rules === 'original' && (config.enemySet || 'redux') === 'redux', intruderPlayer: null,
        result: null,
    };

    state.ship = state.mode === 'random' ? randomShip(state) : originalShip();

    // Room tiles
    const origRooms = rules === 'original';
    // Original pp. 24–25: the 2018 tile set (11 Basic + 5 of 9 Additional); Redux tables deal the Redux pool.
    const basic = shuffle(state, [...(origRooms ? ORIGINAL_BASIC_TILES : BASIC_TILES)]);
    // Every expansion module is always in play, so the Aftermath 'Отсек обороны' (the Defense bay with
    // its turrets) is dealt in every original game instead of being a lobby switch.
    const aftermathRooms = origRooms;
    state.aftermathRooms = aftermathRooms;
    // Aftermath p. 5: the expansion's new '2' Rooms join the «Отсеки под номером 2» pool, so the
    // Alarm System can be dealt in any original game. The Defense bay is the one room every game
    // keeps (its turrets are in play with the module), so it takes the last slot as before.
    const pool = [...(origRooms ? ORIGINAL_ADDITIONAL_TILES : ADDITIONAL_TILES), ...(origRooms ? AFTERMATH_PLAYABLE_TILES : [])];
    const additional = shuffle(state, pool).slice(0, aftermathRooms ? ADDITIONAL_IN_PLAY - 1 : ADDITIONAL_IN_PLAY);
    if (aftermathRooms && !additional.includes('defense')) additional.push('defense');
    let tokenPool = [...(rules === 'original' ? ORIGINAL_EXPLORATION_TOKENS : EXPLORATION_TOKENS)];
    if (rules === 'original' && state.enemySet === 'voidseeders') {
        // Voidseeders p. 4, step 4: remove 2 «Slime» and 2 «Silence» tokens from the supply and add
        // the 3 «Lair» tokens. A Lair sets the Room's Search counter to the number printed on the
        // token itself («установите значение счётчика предметов на число, указанное на этом жетоне»);
        // the numbers sit in VOIDSEEDER_LAIR_ITEMS, the printed component table, and are not a lobby
        // setting: every expansion module is always in play with its own printed components.
        const drop = { slime: 2, silence: 2 };
        tokenPool = tokenPool.filter(t => { if (drop[t.effect] > 0) { drop[t.effect]--; return false; } return true; });
        tokenPool.push(...VOIDSEEDER_LAIR_ITEMS.map(items => ({ effect: 'lair', items, label: 'Логово (' + items + ' предм.)' })));
    }
    const tokens = shuffle(state, tokenPool);
    // The pool is larger than the board: keep the three Lairs among the dealt tokens (the pack's
    // objectives count on all three being on the ship) — `pop()` deals from the end.
    for (let i = tokens.length - 1; i >= 0; i--) if (tokens[i] && tokens[i].effect === 'lair') tokens.push(...tokens.splice(i, 1));
    if (rules === 'original') {
        buildContamDeck(state);   // one finite Contamination deck: 27 cards, 7 of them INFECTED
        // Each physical Turret has its own stack containing one of each Status; the top token is
        // therefore an independent random choice, not a shared pool assigning one of each to the 3 Turrets.
        state.secret.turretStatuses = Array.from({ length: 3 }, () => shuffle(state, ['inactive', 'all', 'intruders'])[0]);
    }
    for (const r of Object.values(state.ship.rooms)) {
        const special = r.kind === 'cockpit' || r.kind === 'hibernatorium' || r.kind === 'engine';
        state.roomState[r.id] = { tile: null, explored: special, fire: false, malfunction: false, objects: [], token: null };
        if (r.kind === 'slot1') state.secret.tiles[r.id] = basic.pop();
        else if (r.kind === 'slot2') state.secret.tiles[r.id] = additional.pop();
        if (!special) state.secret.tokens[r.id] = tokens.pop();
    }
    // Voidseeders p. 4, step 4: the exploration tokens are placed on every Room tile *and on every
    // Engine* («а также на каждый двигатель»). Engine Rooms are explored from the start, so their
    // token stays face down until somebody walks in; Engine Rooms never hold items, so the Search
    // counter is not set there even when the token is a Lair.
    if (rules === 'original' && state.enemySet === 'voidseeders') {
        for (const r of Object.values(state.ship.rooms)) {
            if (r.kind === 'engine' && tokens.length) state.secret.tokens[r.id] = tokens.pop();
        }
    }
    // Engines: each has a working/damaged token on top (random)
    state.secret.engines = [1, 2, 3].map(n => ({ no: n, working: randInt(state, 2) === 0 }));
    state.secret.coordinates = pick(state, COORDINATE_CARDS).id;

    // Decks: the printing of the table's own rulebook (`deck-cards.mjs` is the one table of which
    // set plays which Event and Attack deck; the enemy packs install their own decks instead).
    for (const c of attackDeckFor(rules, enemySet)) for (let i = 0; i < (c.count || 1); i++) state.attackDeck.push(c.id);
    shuffle(state, state.attackDeck);
    state.eventDeck = shuffle(state, eventDeckFor(rules, enemySet).map(e => e.id));
    // Original Serious Wound deck (Nemesis_Injuries sheet): Arm, Leg, Multiple Injuries («body»),
    // Bleeding, Hand — the Eyes / Guts / Knee cards are Redux additions.
    const woundKinds = rules === 'original' ? ['arm', 'leg', 'body', 'bleeding', 'hand'] : Object.keys(WOUNDS);
    for (const w of woundKinds) for (let i = 0; i < 3; i++) state.woundDeck.push(w);
    shuffle(state, state.woundDeck);
    // The three Search decks and the blue Craft deck are composed per ruleset: `origDecks` is the
    // printed 2018 make-up (green 30 / yellow 30 / red 30 / blue 12, per-card copies on the card
    // list), `deck`+`count` is the Redux one. A card with no `origDecks` is not in the original game.
    for (const [key, it] of Object.entries(ITEMS)) {
        const plan = rules === 'original' ? (it.origDecks || null) : (state.itemDecks[it.deck] ? { [it.deck]: it.count } : null);
        if (!plan) continue;
        for (const [deck, n] of Object.entries(plan)) {
            if (!state.itemDecks[deck]) continue;
            for (let i = 0; i < n; i++) state.itemDecks[deck].push(key);
        }
    }
    // The blue (Craftable) deck is never drawn from the top: «Создание предмета» takes the named
    // card out of the deck or its discard pile, so shuffling it would only consume RNG steps and
    // shift every other deck of a seeded game.
    for (const [name, d] of Object.entries(state.itemDecks)) if (name !== 'blue') shuffle(state, d);
    // Field Data and the Computer Action deck are Redux decks. The 2018 game has no Computer action
    // at all — rooms carry their own printed action and the Computer symbol only matters when a card
    // names it (rulebook p. 24) — so the original table deals no computer card.
    if (rules === 'redux') {
        for (const k of Object.keys(FIELD_DATA)) state.fieldDataDeck.push('field.' + k + '#0');
        shuffle(state, state.fieldDataDeck);
    }
    // The Computer Action deck is a Redux component (original: rooms carry their own printed action).
    if (rules === 'redux') {
        state.computerDeck = shuffle(state, Object.keys(COMPUTER_CARDS));
        revealComputerCard(state, true);
    }
    state.queenDeck = shuffle(state, QUEEN_CARDS.map((c, i) => i));
    if (rules === 'original') state.queenDeck = [];
    // Feats are a Redux addition; the original game has no feat pool at all.
    state.feats = rules === 'redux' ? shuffle(state, Object.keys(FEATS)).slice(0, 6) : [];
    state.featsUsed = [];   // taken from the pool (played or discarded) — shown in the deck viewer

    // Adaptations are a Redux device. The original game always plays its eight Weakness cards.
    const adaptCfg = rules === 'original' ? '0' : (config.adaptations !== undefined ? String(config.adaptations) : '3');
    if (adaptCfg === '0' || adaptCfg === 'none') {
        state.adaptations = [];
    } else if (adaptCfg === 'all') {
        state.adaptations = Object.keys(ADAPTATIONS);
    } else {
        const count = parseInt(adaptCfg, 10);
        const nAdapt = Number.isFinite(count) ? Math.max(0, Math.min(8, count)) : 3;
        state.adaptations = shuffle(state, Object.keys(ADAPTATIONS)).slice(0, nAdapt);
    }

    // Weakness mode (the lobby's standard; Adaptations are the alternative): no adaptations; instead 3 Weakness cards
    // lie face down, one bound to each Laboratory research object. Analyzing the object in the
    // Lab reveals its Weakness (rooms.mjs). The hidden assignment lives in `secret`, so clients
    // only ever see `state.weaknesses` — the ones already revealed.
    state.weaknessMode = rules === 'original' ? true : !!config.weaknessMode;
    if (state.weaknessMode) {
        state.adaptations = [];
        state.weaknesses = [];
        const wkeys = shuffle(state, Object.keys(WEAKNESSES));
        state.secret.weaknesses = { corpse: wkeys[0], carcass: wkeys[1], egg: wkeys[2] };
    }

    // Players: ids follow the lobby seats; player NUMBERS (Help cards 1..n) are random and define
    // clockwise order, the first player and the "Player N" objectives.
    const n = config.players.length;
    const numbers = shuffle(state, config.players.map((_, i) => i + 1));
    const hiber = roomOfKind(state.ship, 'hibernatorium').id;
    config.players.forEach((pc, i) => {
        state.players.push({
            id: i, number: numbers[i], name: pc.name, charId: null, colors: pc.colors || {}, parts: {},
            room: hiber, health: 0, hand: [], deck: [], discard: [], wounds: [], larva: false,
            items: [], heavy: [], armor: null, quests: [], knowledge: 1, knowledgeActive: false, signal: false, supportUsed: false,
            objectives: [], objective: null, status: 'active', passed: false, pod: null,
            knownEngines: {}, knownCoords: null, analyzedEgg: false, analyzed: { corpse: false, carcass: false, egg: false }, movedThisRound: false,
            firstShotUsed: false, rifleDrawUsed: false, adrenalineTurn: false, tissue: 0,
        });
    });
    state.seating = [...state.players].sort((a, b) => a.number - b.number).map(p => p.id);
    state.firstPlayer = state.seating[0];
    state.setupPlayers = config.players.map(pc => ({ charId: pc.charId, colors: pc.colors || {}, parts: characterParts(pc.charId, pc.parts) }));

    // Bag & pods
    if (rules === 'original') {
        // Printed Setup (p. 6, step 10): 1 Blank, 4 Larva, 1 Creeper, 1 Queen, and 3 + 1-per-player Adults.
        state.bag = ['blank', 'larva', 'larva', 'larva', 'larva', 'crawler', 'queen'];
        for (let i = 0; i < 3 + n; i++) state.bag.push('adult');
    } else {
        state.bag = ['blank', 'larva', 'larva', 'larva', 'larva'];
        for (let i = 0; i < 5 + n; i++) state.bag.push('adult');
    }
    if (state.enemySet === 'carnomorphs') initCarnomorphPack(state);
    else if (state.enemySet === 'voidseeders') initVoidseeders(state);
    else if (state.enemySet === 'chytrids') initChytrids(state);
    const podCount = n <= 2 ? 2 : n <= 4 ? 3 : 4;
    for (let i = 0; i < podCount; i++) state.pods.push({ num: i + 1, section: i % 2 === 0 ? 'A' : 'B', locked: true, occupants: [], launched: false, removed: false });

    log(state, 'Номера игроков: ' + state.seating.map(id => state.players[id].number + ' — ' + state.players[id].name).join(', ') + '.', 'info');
    if (config.draft) {
        // 2.4 Character draft: in player-number order each player draws 3 Character cards and keeps 1.
        state.phase = 'draft';
        state.draft = { pool: shuffle(state, Object.keys(CHARACTERS)), idx: 0 };
        log(state, 'Драфт персонажей: каждый игрок по очереди получает 3 карты персонажей и выбирает 1.', 'event');
        next(state, { op: 'draft.next' });
    } else {
        state.players.forEach((p, i) => assignCharacter(state, p, config.players[i].charId));
        next(state, { op: 'setup.finish' });
    }
    run(state);
    return state;
}

/** Short character summary for the draft prompt: starting gear + unique action cards. */
function draftDesc(c, rules) {
    const ch = CHARACTERS[c];
    const orig = rules === 'original' && ORIGINAL_CHARACTERS[c] ? ORIGINAL_CHARACTERS[c].items : null;
    const gear = ((orig && orig.startItems) || ch.startItems || []).map(s => ITEMS[s.item] ? ITEMS[s.item].name : s.item).join(', ');
    const own = Object.values(ch.cards || {}).filter(d => !Object.values(COMMON_CARDS).includes(d)).map(d => d.name);
    return (gear ? 'Снаряжение: ' + gear + '. ' : '') + (own.length ? 'Карты: ' + own.join(', ') + '.' : '');
}
OPS['draft.next'] = (state) => {
    const d = state.draft;
    if (d.idx >= state.seating.length) { next(state, { op: 'setup.finish' }); return; }
    const p = state.players[state.seating[d.idx]];
    // Original p. 8, step 17: each player reveals 2 Character Draft cards; Redux 2.4 deals 3.
    const perPick = state.rules === 'original' ? 2 : 3;
    const hand = d.pool.splice(0, perPick);
    ask(state, { kind: 'choice', player: p.id, title: 'Драфт персонажей (Игрок ' + p.number + '): выберите 1 из ' + perPick, options: hand.map(c => ({ id: c, label: CHARACTERS[c].name, desc: draftDesc(c, state.rules) })) },
        { op: 'draft.pick', player: p.id, hand });
};
OPS['draft.pick'] = (state, step) => {
    const p = state.players[step.player];
    assignCharacter(state, p, step.answer);
    // the other 2 cards are shuffled back into the draft deck
    state.draft.pool = shuffle(state, [...state.draft.pool, ...step.hand.filter(c => c !== step.answer)]);
    log(state, 'Игрок ' + p.number + ' (' + p.name + ') выбирает персонажа: ' + CHARACTERS[p.charId].name + '.', 'event');
    state.draft.idx++;
    next(state, { op: 'draft.next' });
};
function assignCharacter(state, p, charId) {
    const ch = CHARACTERS[charId];
    const sp = state.setupPlayers[p.id];
    p.charId = charId; p.health = ch.health; p.tissue = charId === 'xeno' ? 1 : 0;
    if (charId === 'ceo') { p.wounds.push('body'); p.health = Math.min(p.health, 7); }   // the Robot starts with a Body Wound
    // The trait (Особенность) is printed on the character sheet: everybody may read it.
    const trait = CHARACTER_TRAITS[charId];
    if (trait) log(state, pname(p) + ' — особенность «' + trait.name + '»: ' + trait.text, 'info');
    if (state.rules === 'original') {
        // Original wound model (p. 21): a two-slot Light Wound counter and Serious Wound cards; no HP.
        p.origWounds = true; p.light = 0; p.dressed = [];
        syncOrigHealth(p);
    }
    p.colors = sp && sp.charId === charId ? sp.colors : {};
    p.parts = characterParts(charId, sp && sp.charId === charId ? sp.parts : null);
    // Original rules: the 2018 Action deck of the character (ten cards, the CEO's thirteen).
    const deckCards = state.rules === 'original' && ORIGINAL_CHARACTERS[charId] ? ORIGINAL_CHARACTERS[charId].cards : ch.cards;
    for (const key of Object.keys(deckCards)) p.deck.push(charId + '.' + key + '#0');
    // The printed original gear differs for some characters (the Android's built-in weapon and its
    // two Quest Items, and the Quest Item pairs of the five transcribed characters): the original
    // lists replace the Redux ones instead of being added to them.
    const origGear = state.rules === 'original' && ORIGINAL_CHARACTERS[charId] ? ORIGINAL_CHARACTERS[charId].items : null;
    const startItems = (origGear && origGear.startItems) || ch.startItems;
    const questItems = (origGear && origGear.questItems) || ch.questItems || [];
    for (const s of startItems) {
        const def = ITEMS[s.item];
        const inst = { uid: 'it' + (++state.itemSeq), item: s.item, ammo: def.weapon ? (s.ammo !== undefined ? Math.min(s.ammo, def.weapon.max) : def.weapon.max) : undefined, broken: false, charge: def.markers, start: true };
        if (def.kind === 'armor') p.armor = inst; else p.items.push(inst);
        if (s.item === 'laika') p.laika = 'board';
    }
    // Quest items are not starting gear: the card lies closed on the character's sheet and is
    // flipped open by an Action (stand in the room printed on it and discard 1 marker, or let the
    // Tools card do it anywhere).
    for (const key of questItems) {
        const def = ITEMS[key];
        const inst = { uid: 'it' + (++state.itemSeq), item: key, ammo: def.weapon ? def.weapon.max : undefined,
            broken: false, charge: def.markers, start: true, quest: true };
        if (def.questOpen) { if (def.kind === 'armor') p.armor = inst; else p.items.push(inst); }
        else p.quests.push({ uid: inst.uid, item: key, open: false, charge: def.markers });
    }
}
OPS['setup.finish'] = (state) => {
    const n = state.players.length;
    // Redux 2.4 step 22: «Remove Objective cards intended for more players than are taking part.»
    // Solo/co-op uses its own Objective deck (a different component this engine does not model),
    // so with a single player the multiplayer deck is used unfiltered instead of being emptied.
    // The 2018 deck and the Redux deck are different components: each table draws only its own, and
    // the printed minimum-player mark still removes the cards meant for a larger crew.
    const fits = kind => {
        const keys = objectivesFor(state.rules, kind);
        return n <= 1 ? keys : keys.filter(k => (OBJECTIVES[kind][k].minPlayers || 1) <= n);
    };
    const personal = shuffle(state, fits('personal'));
    const corporate = shuffle(state, fits('corporate'));
    for (const p of state.players) {
        // The Android's printed trait «Синтетик»: throw the personal objective away and take a second
        // Corporate one, so an Android ALWAYS holds two Corporate missions — under either ruleset.
        // (Everything else is dealt exactly as before, so a table without an Android is unchanged.)
        if (p.charId === 'android' && corporate.length > 1) {
            const first = { id: corporate.pop(), kind: 'corporate' };
            const second = { id: corporate.pop(), kind: 'corporate' };
            p.objectives = [first, second];
            log(state, pname(p) + ': «Синтетик» — персональная цель сброшена, взята вторая корпоративная миссия.', 'info');
        } else {
            p.objectives = [{ id: personal.pop(), kind: 'personal' }, { id: corporate.pop(), kind: 'corporate' }];
        }
        p.deck = shuffle(state, p.deck);
        for (let i = 0; i < 5; i++) p.hand.push(p.deck.shift());
    }
    delete state.draft; delete state.setupPlayers;
    // «Ключ от наручников» (printed shirt): at the start of the game the Convict gives the key to the
    // Bounty Hunter — or, if she is not in the game, to any other Character of his choice.
    if (state.rules === 'original') {
        const convict = state.players.find(p => p.charId === 'convict');
        const key = convict && convict.items.find(i => i.item === 'origCuffKey');
        if (key) {
            const taker = state.players.find(p => p.charId === 'bounty')
                || state.players.find(p => p.id !== convict.id && p.status === 'active');
            if (taker) {
                convict.items.splice(convict.items.indexOf(key), 1);
                taker.items.push(key);
                log(state, 'Ключ от наручников передан: ' + pname(taker) + '.', 'info');
            }
        }
    }
    if (state.rules === 'original') {
        // Original p. 8, step 20: the blue Character Corpse token lies in the Hibernatorium from the
        // start — a «Труп Персонажа» Object (Lab research of the corpse Weakness is possible at once).
        const hib = roomOfKind(state.ship, 'hibernatorium');
        if (hib) { state.roomState[hib.id].objects.push({ type: 'charCorpse', who: null }); log(state, 'В Гибернатории лежит тело члена экипажа (синий жетон Трупа Персонажа).', 'info'); }
    }
    state.round = 1;
    log(state, 'Игра началась. Корабль: ' + (state.mode === 'random' ? 'случайная компоновка' : 'оригинальный «Немезида»') + '. Первый игрок — ' + pname(state.players[state.firstPlayer]) + ' (Игрок 1).', 'event');
    log(state, 'Все персонажи просыпаются в Гибернатории.', 'info');
    if (state.enemySet === 'carnomorphs') log(state, '🧬 Адаптации карноморфов закрыты до появления соответствующих типов.', 'event');
    else if (state.enemySet === 'voidseeders') log(state, '🔬 Уязвимости кошмаров закрыты до исследования соответствующих объектов и безумия.', 'event');
    else if (state.enemySet === 'chytrids') log(state, '🔬 Уязвимости хитридов закрыты до исследования соответствующих объектов.', 'event');
    else if (state.weaknessMode) log(state, '🔬 Слабости чужих: 3 скрытые карты — человеческий труп, туша чужого и яйцо чужого хранят по одной. Анализируйте объекты в Лаборатории, чтобы открыть их.', 'event');
    else log(state, 'Активные адаптации чужих: ' + (state.adaptations.length ? state.adaptations.map(k => '«' + ADAPTATIONS[k].name + '»').join(', ') : 'отключены') + '.', 'event');
    log(state, 'Кубик шума: d10 (когти — Опасность, ✕ — Тишина).', 'event');
    if (state.feats.length) log(state, 'Доступные подвиги: ' + state.feats.map(k => '«' + FEATS[k].name + '»').join(', ') + '.', 'info');
    next(state, { op: 'phase.player' });
};

export function revealComputerCard(state, setup) {
    // No Computer Action deck under the original rules: nothing to reveal, ever.
    if (state.rules === 'original') { state.computerCard = null; return; }
    if (state.computerCard) state.computerDiscard.push(state.computerCard);
    if (!state.computerDeck.length) { state.computerDeck = shuffle(state, state.computerDiscard.splice(0)); }
    let card = state.computerDeck.shift();
    if (card === 'lockdown' && (setup || state.computerDeck.length === 0)) {
        state.computerDeck.push(card);
        card = state.computerDeck.shift();
    }
    state.computerCard = card || null;
    // Record the actual face-up card, not a Lockdown put back during setup or reshuffling.
    if (card === 'lockdown') fx(state, { type: 'lockdown' });
}
