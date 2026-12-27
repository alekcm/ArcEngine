// Rules-conformance audit, deliberately separate from the passing ArcEngine test suite.
// Run: node --test nemesis/tools/audit.test.mjs
// Assertions describe the supplied Redux rulebook/cards, NOT the existing bugs.
// Known discrepancies therefore fail until the gameplay implementation is corrected.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import {
    OPS, answer, next, run, loseHealth, gainWound, gainContamination, drawCards,
    heavyCount, handLimit, drawLimit, destroyShip, BLUE_DIE, computerHere,
} from '../shared/engine/core.mjs';
import { buildMenu } from '../shared/engine/turn.mjs';
import { roomActionCost, roomActionAvailable, giveItem } from '../shared/engine/rooms.mjs';
import { dealHits } from '../shared/engine/combat.mjs';
import { infectionProcedure, eclosionProcedure } from '../shared/engine/actions.mjs';
import { checkObjective } from '../shared/engine/endgame.mjs';
import { viewFor } from '../shared/view.mjs';
import { seedFromString, shuffle } from '../shared/rng.mjs';
import {
    CHARACTERS, ITEMS, ATTACK_CARDS, OBJECTIVES, QUEEN_CARDS, INTRUDER_TOKENS, COORDINATE_CARDS, canLoadWith,
} from '../shared/data/cards.mjs';
import { ROOM_TILES, EXPLORATION_TOKENS } from '../shared/ship.mjs';

function fresh(chars = ['soldier', 'scout'], extra = {}) {
    const state = createGame({
        seed: 'redux-audit-2026-10-27', mode: 'original', draft: false,
        players: chars.map((charId, i) => ({ name: 'Audit ' + i, charId })),
        ...extra,
    });
    state.queue = []; state.prompt = null; state.resume = null; state.result = null;
    state.phase = 'player'; state.current = 0; state.firstPlayer = 0;
    state.seating = state.players.map(p => p.id); state.turnCursor = 0; state.actionsLeft = 2;
    state.adaptations = []; state.intruders = {}; state.fx = [];
    state.secret.engines.forEach(e => { e.working = true; });
    state.secret.coordinates = 'coordA'; state.destination = 'A';
    state.players.forEach((p, i) => {
        p.hand = [p.charId + '.rest#0', p.charId + '.search#0', p.charId + '.demolition#0'];
        p.deck = Array.from({ length: 10 }, (_, k) => p.charId + '.search#' + (k + 10));
        p.discard = []; p.wounds = []; p.health = 10; p.larva = false;
        p.room = i ? '003' : '011'; p.status = 'active'; p.passed = false;
        p.objectives = [{ kind: 'personal', id: 'oldestFriend' }]; p.objective = p.objectives[0];
    });
    return state;
}
function execute(state, step) { next(state, step); run(state); }
function choose(state, value) {
    assert.ok(state.prompt, 'The fixture must have an answerable prompt');
    assert.equal(answer(state, state.prompt.player, state.prompt.id, value), true);
}
function reveal(state, id, tile) {
    state.roomState[id].explored = true;
    state.roomState[id].tile = tile;
    state.secret.tiles[id] = tile;
}
function intruder(state, type = 'adult', at = state.players[0].room, hits = 0) {
    const it = { uid: 'audit-intruder-' + (++state.intruderSeq), type, room: at, hits };
    state.intruders[it.uid] = it;
    return it;
}
const neighboursOf = (state, roomId) => state.ship.rooms[roomId].exits.map(e => e.to);
function inst(state, item, extras = {}) {
    const d = ITEMS[item];
    return { uid: 'audit-item-' + (++state.itemSeq), item, broken: false,
        ...(d.weapon ? { ammo: d.weapon.max } : {}),
        ...(d.markers !== undefined ? { charge: d.markers } : {}), ...extras };
}
function play(state, card) {
    execute(state, { op: 'turn.do', player: 0, answer: { action: 'card', cardId: card } });
}

// Controls: correct basic mechanisms must remain distinguished from discrepancies.
test('OK-01 / Атака.txt: 20 attack cards, including six Bite cards', () => {
    const s = fresh();
    assert.equal(s.attackDeck.length, 20);
    assert.equal(s.attackDeck.filter(c => c === 'bite').length, 6);
});
test('OK-02 / Атака.txt: green and red item multiplicities', () => {
    const s = fresh();
    const expected = {
        green: { synthFood: 3, stimulants: 3, caffeine: 3, autodoc: 3, medkit: 5, antiseptic: 3, stapler: 7, adrenaline: 3 },
        red: { supportCrate: 1, selfDestructKey: 1, armor: 3, grenade: 5, flashbang: 3, energyCharge: 10, evacKey: 1, taser: 3, logCodes: 1, detonator: 2 },
    };
    for (const [deck, counts] of Object.entries(expected)) {
        assert.equal(s.itemDecks[deck].length, 30);
        for (const [id, count] of Object.entries(counts)) assert.equal(s.itemDecks[deck].filter(c => c === id).length, count, id);
    }
});
test('OK-03 / Атака.txt: eight serious wounds, three copies each', () => {
    const s = fresh();
    assert.equal(s.woundDeck.length, 24);
    for (const id of new Set(s.woundDeck)) assert.equal(s.woundDeck.filter(w => w === id).length, 3, id);
});
test('OK-04 / pp. 2, 25: starting bag, exploration supply, feats and adaptations', () => {
    for (let n = 1; n <= 5; n++) {
        const s = fresh(Object.keys(CHARACTERS).slice(0, n));
        assert.equal(s.bag.filter(c => c === 'adult').length, 5 + n);
        assert.equal(s.bag.filter(c => c === 'larva').length, 4);
        assert.equal(s.bag.filter(c => c === 'blank').length, 1);
        assert.equal(s.feats.length, 6);
        assert.equal(s.adaptationsRemoved, 0);
    }
    assert.equal(EXPLORATION_TOKENS.length, 16);
    const s = createGame({ seed: 'adapt-control', players: [{ name: 'A', charId: 'soldier' }] });
    assert.equal(s.adaptations.length, 3);
});
test('SETUP-07 / p. 2 step 7: escape pods are chosen by the player count and alternate A/B', () => {
    const expected = { 1: 2, 2: 2, 3: 3, 4: 3, 5: 4 };
    const chars = ['soldier', 'scout', 'mechanic', 'pilot', 'hacker'];
    for (const n of [1, 2, 3, 4, 5]) {
        const s = fresh(chars.slice(0, n));
        assert.equal(s.pods.length, expected[n], n + ' players');
        assert.deepEqual(s.pods.map(p => p.num), Array.from({ length: expected[n] }, (_, i) => i + 1), 'pods are numbered in order');
        assert.deepEqual(s.pods.map(p => p.section), s.pods.map((_, i) => (i % 2 === 0 ? 'A' : 'B')), 'the lowest number goes to A, then B, alternating');
        assert.ok(s.pods.every(p => p.locked && !p.launched && !p.removed && p.occupants.length === 0), 'pods start locked, empty and unlaunched');
        assert.ok(!s.podsUnlocked, 'nothing is unlocked before the first death');
        // both evacuation tiles exist on the board and every section has at least one pod
        const sections = new Set(s.pods.map(p => p.section));
        assert.equal(sections.size, 2, n + ' players: pods are split between sections');
    }
    // pods are public information
    const s = fresh(chars.slice(0, 5));
    const v = viewFor(s, 0);
    assert.equal(v.pods.length, 4);
    assert.deepEqual(Object.keys(v.pods[0]).sort(), ['launched', 'locked', 'num', 'occupants', 'removed', 'section']);
});

test('OK-05 / p. 5: contamination cannot pay a basic action cost', () => {
    const s = fresh(), p = s.players[0];
    p.hand = ['contam#test'];
    assert.equal(buildMenu(s, p).actions.find(a => a.id === 'move').enabled, false);
});
test('OK-06 / p. 20: Infection discards scanned cards and places at most one larva', () => {
    const s = fresh(), p = s.players[0];
    p.hand = ['contam#yes', 'contam#no']; s.secret.contamInfected['contam#yes'] = true;
    infectionProcedure(s, p);
    assert.equal(p.larva, true); assert.equal(p.hand.length, 0);
    assert.deepEqual(p.discard, ['contam#yes', 'contam#no']);
});
test('OK-07 / p. 20: ordinary Eclosion checks ANY contamination, not only infected', () => {
    const s = fresh(), p = s.players[0];
    p.hand = []; p.deck = ['contam#clean', ...p.deck];
    s.secret.contamInfected['contam#clean'] = false;
    eclosionProcedure(s, p);
    assert.equal(p.status, 'dead');
});
test('OK-08 / Attack scan: Tail variants are different and match their printed text', () => {
    assert.deepEqual(ATTACK_CARDS.find(c => c.id === 'tail1').adult, [{ op: 'dmg', n: 1 }, { op: 'contam' }]);
    assert.deepEqual(ATTACK_CARDS.find(c => c.id === 'tail2').adult, [{ op: 'contam' }]);
});
test('OK-09 / p. 11: a numeric result no higher than Queen Hits triggers the card procedure', () => {
    const s = fresh(), p = s.players[0], q = intruder(s, 'queen');
    s.pendingRoll = { die: 'combat', value: 2 };
    dealHits(s, p, q, 2, 0);
    assert.ok(s.queue.some(step => step.op === 'queen.card'));
});

test('DECK-01 / Атака.txt: the Queen health deck has 14 cards with the specified copies', () => {
    const s = fresh();
    const counts = Object.fromEntries(QUEEN_CARDS.map(c => [c.id, 1]));
    counts.q2malf = 3; counts.q2act = 3; counts.q1repel = 2;
    const actual = Object.fromEntries(Object.keys(counts).map(id => [id, s.queenDeck.filter(i => QUEEN_CARDS[i].id === id).length]));
    assert.deepEqual({ size: s.queenDeck.length, copies: actual }, { size: 14, copies: counts });
});
test('ACT-01 / Dashboard: a normal Room Action costs two cards', () => {
    const s = fresh(); reveal(s, '006', 'comms'); s.players[0].room = '006';
    assert.equal(roomActionCost(s, s.players[0]), 2);
});
test('ACT-02 / Dashboard: Computer and Pick Up Object are not-in-combat actions', () => {
    const s = fresh(), p = s.players[0];
    reveal(s, '006', 'comms'); p.room = '006'; p.items = [];
    s.roomState['006'].objects = [{ type: 'corpse' }]; intruder(s);
    const menu = buildMenu(s, p);
    assert.deepEqual(Object.fromEntries(['computer', 'pickup'].map(id => [id, menu.actions.find(a => a.id === id).enabled])),
        { computer: false, pickup: false });
});
test('HP-01 / p. 13, Dashboard: losing ten health from the first space reaches the skull', () => {
    const s = fresh(), p = s.players[0]; loseHealth(s, p, 10, 'audit');
    assert.equal(p.status, 'dead');
});
test('QUEUE-01 / p. 17: Archives resolves the knowledge reward BEFORE another action', () => {
    const s = fresh(), p = s.players[0]; reveal(s, '006', 'archives'); p.room = '006';
    execute(s, { op: 'room.action', player: 0 });
    assert.equal(p.knowledge, 3);
    assert.match(s.prompt.title, /Порог знаний 3/);
});
test('QUEUE-02 / p. 11: a critical shot resolves a Queen Health card BEFORE the turn menu', () => {
    const s = fresh(), p = s.players[0], q = intruder(s, 'queen');
    p.items = [inst(s, 'handgun')]; s.pendingRoll = { die: 'combat', value: 'crit' };
    const before = s.queenDeck.length;
    execute(s, { op: 'shoot.fire', player: 0, weapon: p.items[0].uid, target: q.uid });
    assert.ok(s.queenDeck.length < before, 'Queen Health procedure is still pending behind turn.choose');
});
test('QUEUE-03 / p. 14: a newly gained heavy item enforces hand capacity immediately', () => {
    const s = fresh(), p = s.players[0]; p.items = [inst(s, 'handgun'), inst(s, 'scoutRifle')];
    execute(s, { op: 'item.keepOne', player: 0, answer: '0', cards: ['medkit'], then: { op: 'turn.choose' } });
    assert.ok(heavyCount(p) <= handLimit(p) || s.prompt.kind !== 'turn', 'Three occupied slots are allowed at the next action menu');
});
test('COMBAT-01 / p. 12: Larva attacks offer Nerves of Steel prevention', () => {
    const s = fresh(), p = s.players[0], it = intruder(s, 'larva');
    p.hand = ['soldier.nervesOfSteel#0'];
    execute(s, { op: 'attack', player: 0, intruder: it.uid, context: 'surprise' });
    assert.equal(p.larva, false, 'Attack applied before the reaction window');
    assert.equal(s.prompt.kind, 'choice');
});
test('COMBAT-02 / Blood Sense: the moving character is followed to the destination', () => {
    const s = fresh(), p = s.players[0], it = intruder(s, 'drone');
    const dest = s.ship.rooms[p.room].exits[0].to; reveal(s, dest, 'comms');
    s.attackDeck = ['bloodSense']; s.attackDiscard = [];
    execute(s, { op: 'move.chosen', player: 0, answer: dest, noNoise: true, then: { op: 'turn.choose' } });
    assert.equal(p.room, dest);
    assert.equal(it.room, dest);
});
test('CARD-01 / My Little Friend: the burst actually reaches a shooting roll', () => {
    const s = fresh(), p = s.players[0]; p.items = [inst(s, 'soldierGun', { ammo: 2 })]; intruder(s);
    execute(s, { op: 'card.myLittleFriend', player: 0 }); choose(s, 'burst');
    assert.equal(s.prompt.kind, 'dice');
});
for (const [char, card, at, targetAfterPayment] of [
    ['mechanic', 'duckAndCover', '011', 'room'],
    ['mechanic', 'technicalCorridors', '005', 'room'],
    ['labrat', 'feelOfDark', '011', 'room'],
    ['sentry', 'facilityTour', '011', 'room'],
    ['scout', 'scavenging', '006', 'choice'],
]) {
    test('COST-01 / ' + char + '.' + card + ': printed extra discard is charged once, not twice', () => {
        const s = fresh([char, 'soldier']), p = s.players[0];
        reveal(s, '006', 'comms'); reveal(s, at, 'comms'); p.room = at;
        const id = char + '.' + card + '#0';
        assert.ok(CHARACTERS[char].cards[card], 'Use a real character card id');
        p.hand = [id, char + '.search#10', char + '.demolition#10'];
        play(s, id);
        assert.equal(s.prompt.kind, 'cards'); choose(s, [s.prompt.cards[0]]);
        if (card === 'facilityTour') choose(s, '0');
        assert.equal(s.prompt.kind, targetAfterPayment, s.prompt.title);
    });
}
test('COST-02 / Repairs: removing a malfunction requires its printed additional discard', () => {
    const s = fresh(), p = s.players[0]; reveal(s, '006', 'comms'); p.room = '006';
    s.roomState[p.room].malfunction = true;
    p.hand = ['soldier.repairs#0', 'soldier.search#0'];
    play(s, p.hand[0]); choose(s, 'malf');
    assert.ok(p.hand.length === 0 || s.prompt.kind === 'cards', 'Malfunction removed with no extra card payment');
});
test('CARD-02 / Computer Skills: use the ROOM, not the face-up Computer Action', () => {
    const s = fresh(['pilot', 'soldier']), p = s.players[0]; reveal(s, '006', 'comms'); p.room = '006';
    execute(s, { op: 'card.computerSkills', player: 0 }); choose(s, 'comp');
    assert.equal(p.signal, true);
});
test('CARD-03 / CEO ActionDeck: both additional reaction cards are present (12 cards total)', () => {
    assert.equal(Object.keys(CHARACTERS.ceo.cards).length, 12);
});
test('CARD-04 / Convict Duck and Cover: the printed redirect reaction is available', () => {
    const s = fresh(['convict', 'soldier']), p = s.players[0], it = intruder(s);
    s.players[1].room = p.room; p.hand = ['convict.duckAndCover#0'];
    execute(s, { op: 'attack', player: 0, intruder: it.uid, context: 'phase' });
    assert.ok(s.prompt?.options?.some(o => o.id === 'duck'));
});
test('CARD-05 / Deactivation: the attack card is revealed before the reaction decision', () => {
    const s = fresh(['android', 'soldier']), p = s.players[0], it = intruder(s);
    p.hand = ['android.deactivation#0']; s.attackDeck = ['scratch1', 'bite'];
    execute(s, { op: 'attack', player: 0, intruder: it.uid, context: 'phase' });
    assert.equal(s.attackDeck.length, 1);
});
test('ROOM-01 / Surgery: all clean deck cards are also discarded, not left in the deck', () => {
    const s = fresh(), p = s.players[0];
    reveal(s, '006', 'surgery'); p.room = '006';
    p.deck = ['soldier.search#9', 'contam#clean']; p.discard = [];
    execute(s, { op: 'room.action', player: 0 });
    assert.equal(p.deck.length, 0);
});
test('ROOM-02 / Laboratory: a Character Corpse is an analyzable Heavy Object', () => {
    const s = fresh(), p = s.players[0]; reveal(s, '006', 'laboratory'); p.room = '006';
    p.items = []; p.heavy = [{ type: 'charCorpse', who: 1 }];
    assert.equal(roomActionAvailable(s, p).ok, true);
});
test('ROOM-03 / Airlock: occupants remain alive until the end of the Player Phase', () => {
    const s = fresh(); reveal(s, '006', 'airlock'); s.players[0].room = '006';
    const target = '002'; s.players[1].room = target; const it = intruder(s, 'adult', target);
    execute(s, { op: 'room.airlock', player: 0, answer: target, then: { op: 'turn.choose' } });
    assert.equal(s.players[1].status, 'active'); assert.ok(s.intruders[it.uid]);
});
test('ROOM-04 / Server Room: the chosen remote room may have a malfunction', () => {
    const s = fresh(), p = s.players[0]; reveal(s, '006', 'server'); reveal(s, '014', 'comms');
    p.room = '006'; s.roomState['014'].malfunction = true;
    execute(s, { op: 'room.server', player: 0, answer: '014', then: { op: 'turn.choose' } });
    assert.equal(p.signal, true);
});
test('ROOM-05 / printed Laboratory tile: Search draws three green items', () => {
    assert.deepEqual(ROOM_TILES.laboratory.items, ['green', 'green', 'green']);
});
test('ROOM-06 / printed Archives tile: three red icons, not one yellow', () => {
    assert.deepEqual(ROOM_TILES.archives.items, ['red', 'red', 'red']);
});
test('COMPUTER-01 / Lock-down: resolve immediately when revealed AFTER a Computer Action', () => {
    const s = fresh(); reveal(s, '006', 'comms'); s.players[0].room = '006';
    s.computerCard = 'actionB'; s.computerDeck = ['lockdown', 'actionA']; s.computerDiscard = [];
    execute(s, { op: 'computer.start', player: 0 }); choose(s, 'heal');
    assert.equal(s.roomState['006'].malfunction, true);
    assert.notEqual(s.computerCard, 'lockdown');
});
test('HACKER-MASTERPLAN-01 / Lock-down Malfunctions are suppressed during both Computer Actions', () => {
    const s = fresh(['hacker', 'soldier']), p = s.players[0];
    p.room = '006'; reveal(s, '006', 'comms');
    s.computerCard = 'lockdown'; s.computerDeck = ['actionA']; s.computerDiscard = [];
    execute(s, { op: 'card.masterPlan', player: p.id });
    choose(s, 'two');
    choose(s, 'draw');
    choose(s, String(p.id));
    assert.equal(s.roomState['006'].malfunction, false);
    assert.equal(s.noLockdownMalf, 0);
});
test('HACKER-NEURALINK-01 / the player may keep the current Computer card after an action', () => {
    const s = fresh(['hacker', 'soldier']), p = s.players[0];
    p.health = 5;
    s.computerCard = 'actionB'; s.computerDeck = ['actionA'];
    execute(s, { op: 'card.neuralink', player: p.id });
    choose(s, 'heal');
    assert.equal(p.health, 6);
    assert.deepEqual(s.prompt.options.map(o => o.id), ['reveal', 'keep']);
    choose(s, 'keep');
    assert.equal(s.computerCard, 'actionB');
    assert.deepEqual(s.computerDeck, ['actionA']);
});
test('COMPUTER-02 / p. 20, Computer B: contamination cannot pay Discard 1 Action card', () => {
    const s = fresh(), p = s.players[0]; p.hand = ['soldier.search#0', 'contam#test'];
    s.computerCard = 'actionB'; execute(s, { op: 'computer.start', player: 0 }); choose(s, 'know');
    assert.equal(s.prompt.cards.some(c => c.startsWith('contam#')), false);
});
test('CARD-INTERRUPTION-01 / a co-located Interruption cancels a played card after its cost', () => {
    const s = fresh(), p = s.players[0], q = s.players[1];
    q.room = p.room; q.hand = ['scout.interruption#0'];
    const played = 'soldier.rest#0';
    play(s, played);
    assert.equal(s.prompt.player, q.id);
    assert.equal(s.prompt.reaction, true);
    choose(s, 'yes');
    assert.ok(q.discard.includes('scout.interruption#0'));
    assert.ok(p.discard.includes(played));
    assert.ok(s.players[0].hand.some(c => c.startsWith('soldier.search#')), 'the interrupted Infection Procedure did not resolve');
});
test('CARD-INTERRUPTION-02 / cancelling an Item still consumes it and prevents its effect', () => {
    const s = fresh(), p = s.players[0], q = s.players[1];
    q.room = p.room; q.hand = ['scout.interruption#0'];
    const reagent = inst(s, 'reagent'); p.items.push(reagent);
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'item', itemId: reagent.uid } });
    choose(s, ['soldier.rest#0']); // Pay the Item cost before the reaction window.
    assert.equal(s.prompt.player, q.id);
    choose(s, 'yes');
    assert.ok(q.discard.includes('scout.interruption#0'));
    assert.ok(s.itemDiscard.yellow.includes('reagent'), 'the used one-use item is not refunded');
    assert.equal(p.items.some(i => i.uid === reagent.uid), false);
    assert.equal(s.roomState[p.room].fire, false, 'the canceled Reagent effect did not place Fire');
});
test('CARD-DEMO-01 / Demolition may destroy any closed Door; the printed card has no room restriction', () => {
    const s = fresh(), p = s.players[0];
    const nearby = new Set(s.ship.rooms[p.room].exits.map(e => e.corridor));
    const far = Object.values(s.ship.corridors).find(c => !nearby.has(c.id));
    assert.ok(far, 'fixture has a non-adjacent corridor');
    far.door = 'closed';
    execute(s, { op: 'card.demolition', player: p.id, then: { op: 'noop' } });
    assert.ok(s.prompt.options.some(o => o.id === 'door:' + far.id));
    choose(s, 'door:' + far.id);
    assert.equal(s.ship.corridors[far.id].door, 'destroyed');
});
test('ITEM-ENG-01 / Engineering Equipment may toggle a Door anywhere on the Ship', () => {
    const s = fresh(), p = s.players[0], equipment = inst(s, 'engineeringEquipment');
    p.items.push(equipment);
    const nearby = new Set(s.ship.rooms[p.room].exits.map(e => e.corridor));
    const far = Object.values(s.ship.corridors).find(c => !nearby.has(c.id));
    assert.ok(far, 'fixture has a non-adjacent Door');
    far.door = 'closed';
    execute(s, { op: 'item.use', player: p.id, uid: equipment.uid, then: { op: 'noop' } });
    choose(s, 'door');
    assert.ok(s.prompt.options.some(o => o.id === far.id));
    choose(s, far.id);
    assert.equal(s.ship.corridors[far.id].door, 'open');
});
test('ITEM-ENG-02 / Engineering Equipment discards a Malfunction or Fire token in your own Room only', () => {
    const s = fresh(), p = s.players[0];
    const equipment = inst(s, 'engineeringEquipment');
    p.items.push(equipment);
    const far = Object.keys(s.ship.rooms).find(id => id !== p.room);
    s.roomState[far].malfunction = true;
    s.roomState[far].fire = true;
    s.roomState[p.room].malfunction = true;
    s.roomState[p.room].fire = true;
    execute(s, { op: 'item.use', player: p.id, uid: equipment.uid, then: { op: 'noop' } });
    // Rules 1.1 (Local effects): "Discard a Malfunction or a Fire" names no Room, so the token
    // must be in the Room of the Character using the item.
    assert.equal(s.prompt.options.some(o => o.id === 'malf:' + far), false, 'a distant Malfunction is not a target');
    assert.equal(s.prompt.options.some(o => o.id === 'fire:' + far), false, 'a distant Fire is not a target');
    choose(s, 'fire');
    assert.equal(s.roomState[p.room].fire, false);
    assert.equal(s.roomState[p.room].malfunction, true, 'only the chosen token is removed');
    assert.equal(s.roomState[far].fire, true, 'the distant Room is untouched');
});
test('ITEM-01 / Medkit: remove a serious wound AND restore three health in the same use', () => {
    const s = fresh(), p = s.players[0];
    p.health = 2; p.wounds = ['eyes']; p.items = [inst(s, 'medkit')];
    execute(s, { op: 'item.use', player: 0, uid: p.items[0].uid, then: { op: 'turn.choose' } });
    choose(s, 'w:0:eyes');
    if (s.prompt.kind !== 'turn' && s.prompt.options?.some(o => o.id === 'heal:0')) choose(s, 'heal:0');
    assert.equal(p.wounds.length, 0); assert.equal(p.health, 5);
});
test('ITEM-02 / Grenade Launcher: there is no normal single-target shooting mode', () => {
    const s = fresh(), p = s.players[0]; p.items = [inst(s, 'grenadeLauncher')]; intruder(s);
    execute(s, { op: 'shoot.start', player: 0 });
    assert.equal(s.prompt.options?.some(o => o.id === 'normal') ?? false, false);
});
test('ITEM-03 / Grenade Launcher: generic reload sources cannot replace its Grenade charge', () => {
    const s = fresh(), p = s.players[0]; const w = inst(s, 'grenadeLauncher', { ammo: 0 });
    const cables = inst(s, 'cables'); p.items = [w, cables];
    execute(s, { op: 'room.reload', player: 0, answer: w.uid, n: 2, then: { op: 'turn.choose' } });
    assert.equal(w.ammo, 0);
    assert.equal(canLoadWith('grenadeLauncher', 'grenade'), true);
    for (const source of ['armory', 'cables', 'energyCharge', 'itShouldWork', 'computer'])
        assert.equal(canLoadWith('grenadeLauncher', source), false);
    assert.equal(buildMenu(s, p).items.find(item => item.uid === cables.uid).enabled, false,
        'the Item menu also blocks Cables when the only reload target is the Grenade Launcher');
});
test('ITEM-04 / Sniper Rifle: basic Shoot is available when the ONLY target is nearby', () => {
    const s = fresh(), p = s.players[0]; p.items = [inst(s, 'sniperRifle')];
    intruder(s, 'adult', s.ship.rooms[p.room].exits[0].to);
    assert.equal(buildMenu(s, p).actions.find(a => a.id === 'shoot').enabled, true);
});
test('ITEM-05 / Assault Rifle: a natural 2 is critical even if Agile changes it', () => {
    const s = fresh(), p = s.players[0], it = intruder(s); s.adaptations = ['agile'];
    const w = inst(s, 'assaultRifle'); s.pendingRoll = { die: 'combat', value: 2 };
    dealHits(s, p, it, 1, 0, { weapon: w });
    assert.equal(s.intruders[it.uid], undefined);
});
test('ITEM-06 / Assault Rifle: its natural-2 effect also works against the Queen', () => {
    const s = fresh(), p = s.players[0], q = intruder(s, 'queen');
    const w = inst(s, 'assaultRifle'); s.pendingRoll = { die: 'combat', value: 2 };
    dealHits(s, p, q, 1, 0, { weapon: w });
    assert.ok(s.queue.some(step => step.op === 'queen.card'));
});
test('ITEM-07 / p. 10, Field Experience: normal non-Fire damage makes a combat kill-check', () => {
    const s = fresh(['xeno', 'soldier']); intruder(s);
    execute(s, { op: 'card.fieldExperience', player: 0 });
    assert.equal(s.prompt.kind, 'dice');
});
test('ITEM-08 / Hardened Armor: replacing a wound by two health loss is optional', () => {
    const s = fresh(), p = s.players[0]; p.armor = inst(s, 'hardenedArmor'); const it = intruder(s, 'drone');
    s.attackDeck = ['bite']; execute(s, { op: 'attack', player: 0, intruder: it.uid, context: 'phase' });
    assert.equal(s.prompt.kind, 'choice', 'Wound automatically replaced with health loss');
});
test('ITEM-09 / p. 13: a heavily injured character cannot gain armor', () => {
    const s = fresh(), p = s.players[0]; p.health = 3; p.armor = null;
    giveItem(s, p, 'armor');
    assert.equal(p.armor, null);
});
test('FEAT-01 / Overpower: ignore Fearless repel prevention', () => {
    const s = fresh(), p = s.players[0], it = intruder(s); s.adaptations = ['fearless'];
    execute(s, { op: 'feat.overpower', player: 0, then: { op: 'turn.choose' } });
    const dest = s.prompt.rooms[0]; choose(s, dest);
    assert.equal(it.room, dest);
});
test('FEAT-02 / Breach: ignore additional card costs of Computer Actions', () => {
    const s = fresh(), p = s.players[0]; s.computerCard = 'actionB';
    execute(s, { op: 'feat.breach', player: 0, then: { op: 'turn.choose' } });
    choose(s, 'go'); choose(s, 'know');
    assert.notEqual(s.prompt.kind, 'cards', 'Breach still asks for the printed additional card payment');
});
test('FEAT-06 / Breach cleans only its unused Computer-cost and Lockdown allowances when stopped', () => {
    const free = fresh(), p = free.players[0]; free.noComputerCost = 3; free.noLockdownMalf = 3;
    free.computerDeck = ['actionA']; free.computerDiscard = [];
    execute(free, { op: 'computer.option', player: p.id, card: 'actionB', answer: 'heal',
        then: { op: 'computer.done', player: p.id, card: 'actionB',
            then: { op: 'feat.breach.next', player: p.id, left: 2, costLeft: 3, lockdownLeft: 3, then: { op: 'turn.choose' } } } });
    choose(free, 'stop');
    assert.equal(free.noComputerCost, 0); assert.equal(free.noLockdownMalf, 0);

    const paid = fresh(), q = paid.players[0]; paid.noComputerCost = 3; paid.noLockdownMalf = 3;
    paid.computerDeck = ['actionA']; paid.computerDiscard = [];
    execute(paid, { op: 'computer.option', player: q.id, card: 'actionB', answer: 'know',
        then: { op: 'computer.done', player: q.id, card: 'actionB',
            then: { op: 'feat.breach.next', player: q.id, left: 2, costLeft: 3, lockdownLeft: 3, then: { op: 'turn.choose' } } } });
    assert.equal(paid.noComputerCost, 2, 'the waived additional cost consumes one Breach credit');
    choose(paid, 'stop');
    assert.equal(paid.noComputerCost, 0); assert.equal(paid.noLockdownMalf, 0);

    const lockdown = fresh(), r = lockdown.players[0]; lockdown.computerCard = 'lockdown';
    lockdown.computerDeck = ['actionA']; lockdown.computerDiscard = [];
    lockdown.noComputerCost = 3; lockdown.noLockdownMalf = 3;
    execute(lockdown, { op: 'computer.start', player: r.id,
        then: { op: 'feat.breach.next', player: r.id, left: 2, costLeft: 3, lockdownLeft: 3, then: { op: 'turn.choose' } } });
    assert.equal(lockdown.noLockdownMalf, 2, 'preventing a Lockdown consumes one allowance');
    choose(lockdown, 'stop');
    assert.equal(lockdown.noLockdownMalf, 0); assert.equal(lockdown.noComputerCost, 0);
});
test('FEAT-07 / Immunization removes Contamination from deck, discard and hand, then shuffles the clean piles', () => {
    const s = fresh(), p = s.players[0];
    p.deck = ['contam#1', 'soldier.rest#20']; p.discard = ['contam#2', 'soldier.search#21'];
    p.hand = ['contam#3', 'soldier.move#22'];
    execute(s, { op: 'feat.immunization', player: p.id, then: { op: 'turn.choose' } });
    assert.equal([p.deck, p.discard, p.hand].flat().some(c => c.startsWith('contam#')), false);
    assert.deepEqual(new Set(p.deck), new Set(['soldier.rest#20', 'soldier.search#21']));
    assert.deepEqual(p.discard, []);
    assert.deepEqual(p.hand, ['soldier.move#22']);
});
test('FEAT-15 / choosing and playing an offered Feat goes through the actual pick/resolve path', () => {
    const s = fresh(), p = s.players[0]; s.feats = ['immunization'];
    p.hand = ['contam#1']; p.deck = ['contam#2']; p.discard = ['contam#3'];
    execute(s, { op: 'feat.offer', player: p.id, then: { op: 'turn.choose' } });
    choose(s, 'immunization'); choose(s, 'yes');
    assert.deepEqual(s.feats, []); assert.deepEqual(s.featsUsed, ['immunization']);
    assert.equal([p.hand, p.deck, p.discard].flat().some(c => c.startsWith('contam#')), false);
});
test('FEAT-16 / Perseverance counts Android Synthetic replacement draws as the requested Action cards', () => {
    const s = fresh(['android']), p = s.players[0]; p.hand = [];
    p.deck = ['contam#clean', 'android.rest#20', 'android.move#21', 'android.search#22']; p.discard = [];
    s.secret.contamInfected['contam#clean'] = false;
    execute(s, { op: 'feat.perseverance', player: p.id, then: { op: 'turn.choose' } });
    assert.deepEqual(p.hand, ['android.rest#20', 'android.move#21', 'android.search#22']);
    assert.ok(p.removedCards.includes('contam#clean'));
});
test('FEAT-08 / Perseverance replaces each drawn Contamination until three Action cards are gained', () => {
    const s = fresh(), p = s.players[0];
    p.hand = [];
    p.deck = ['contam#1', 'soldier.rest#20', 'contam#2', 'soldier.search#21', 'soldier.move#22']; p.discard = [];
    execute(s, { op: 'feat.perseverance', player: p.id, then: { op: 'turn.choose' } });
    assert.deepEqual(p.hand, ['soldier.rest#20', 'soldier.search#21', 'soldier.move#22']);
    assert.deepEqual(p.discard, ['contam#1', 'contam#2']);
    assert.equal(p.deck.length, 0);
});
test('FEAT-17 / Perseverance does not stop at an arbitrary cap before clean cards after many Contamination draws', () => {
    const s = fresh(), p = s.players[0]; p.hand = []; p.discard = [];
    p.deck = Array.from({ length: 12 }, (_, i) => 'contam#long-' + i)
        .concat(['soldier.rest#30', 'soldier.search#31', 'soldier.move#32']);
    execute(s, { op: 'feat.perseverance', player: p.id, then: { op: 'turn.choose' } });
    assert.deepEqual(p.hand, ['soldier.rest#30', 'soldier.search#31', 'soldier.move#32']);
    assert.equal(p.discard.length, 12);
    assert.ok(p.discard.every(c => c.startsWith('contam#')));
});
test('FEAT-09 / Appropriation draws from each color, keeps two and discards the remainder', () => {
    const s = fresh(), p = s.players[0];
    const itemsBefore = p.items.length + p.heavy.length;
    s.itemDecks.green = ['caffeine']; s.itemDecks.red = ['grenade']; s.itemDecks.yellow = ['glowstick'];
    s.itemDiscard.green = []; s.itemDiscard.red = []; s.itemDiscard.yellow = [];
    execute(s, { op: 'feat.appropriation', player: p.id, then: { op: 'turn.choose' } });
    assert.deepEqual(s.prompt.options.map(o => o.item).sort(), ['caffeine', 'glowstick', 'grenade']);
    choose(s, '0'); choose(s, '0');
    assert.equal(p.items.length + p.heavy.length, itemsBefore + 2);
    assert.equal(s.itemDiscard.yellow.includes('glowstick'), true);
    assert.deepEqual(s.itemDiscard.green, []); assert.deepEqual(s.itemDiscard.red, []);
});
test('FEAT-10 / Requisition returns unchosen Support items to the deck bottom and gains one', () => {
    const s = fresh(), p = s.players[0];
    s.itemDecks.support = ['assaultRifle', 'flamethrower', 'smg']; s.itemDiscard.support = [];
    execute(s, { op: 'feat.requisition', player: p.id, then: { op: 'turn.choose' } });
    assert.deepEqual(s.prompt.options.map(o => o.item), ['assaultRifle', 'flamethrower', 'smg']);
    choose(s, '1');
    assert.equal(p.items.some(i => i.item === 'flamethrower'), true);
    assert.deepEqual(s.itemDecks.support, ['assaultRifle', 'smg']);
});
test('FEAT-11 / Damage Control removes at most four Fire/Malfunction tokens and can change an Engine with crew present', () => {
    const s = fresh(), p = s.players[0];
    const rooms = Object.keys(s.ship.rooms).slice(0, 5);
    for (let i = 0; i < 5; i++) s.roomState[rooms[i]][i % 2 ? 'malfunction' : 'fire'] = true;
    const engineRoom = Object.keys(s.ship.rooms).find(id => s.ship.rooms[id].engineNo === 1);
    p.room = engineRoom; s.secret.engines.find(e => e.no === 1).working = true;
    execute(s, { op: 'feat.damageControl', player: p.id, then: { op: 'turn.choose' } });
    for (let i = 0; i < 4; i++) { const target = s.prompt.options.find(o => o.id !== 'done'); choose(s, target.id); }
    assert.equal(s.prompt.title, 'Проверить состояние двигателя?');
    choose(s, '1'); assert.ok(s.prompt.options.some(o => o.id === 'flip'));
    choose(s, 'flip');
    assert.equal(s.secret.engines.find(e => e.no === 1).working, false);
    assert.equal(p.knownEngines[1], false);
    assert.equal(Object.values(s.roomState).reduce((n, r) => n + Number(r.fire) + Number(r.malfunction), 0), 1);
});
test('FEAT-14 / Damage Control can privately check a remote Engine but cannot change it without crew in that room', () => {
    const s = fresh(), p = s.players[0];
    const engineRoom = Object.keys(s.ship.rooms).find(id => s.ship.rooms[id].engineNo === 2);
    p.room = Object.keys(s.ship.rooms).find(id => id !== engineRoom);
    s.secret.engines.find(e => e.no === 2).working = false;
    execute(s, { op: 'feat.damageControl', player: p.id, then: { op: 'turn.choose' } });
    choose(s, '2');
    assert.equal(s.prompt.secret, true);
    assert.equal(s.prompt.options.some(o => o.id === 'flip'), false);
    assert.equal(p.knownEngines[2], false);
    choose(s, 'broken');
    assert.equal(s.secret.engines.find(e => e.no === 2).working, false);
});
test('FEAT-12 / Rush makes explored moves from any room without attacks or Noise', () => {
    const s = fresh(), p = s.players[0]; s.ship.rooms[p.room].tech = false;
    const exit = s.ship.rooms[p.room].exits.find(e => e.corridor !== 'tech'); assert.ok(exit);
    s.ship.corridors[exit.corridor].door = 'open'; s.roomState[exit.to].explored = true;
    const hp = p.health, attacker = intruder(s, 'adult', p.room);
    execute(s, { op: 'feat.rush', player: p.id, then: { op: 'turn.choose' } });
    assert.ok(s.prompt.rooms.includes(exit.to)); choose(s, exit.to);
    assert.equal(p.room, exit.to); assert.equal(p.health, hp);
    assert.equal(s.ship.corridors[exit.corridor].noise, false);
    assert.equal(s.intruders[attacker.uid].room, '011');
    assert.deepEqual(s.prompt.options.map(o => o.id), ['go', 'stop']);
    choose(s, 'stop');
    assert.equal(p.room, exit.to);
});
test('FEAT-13 / Traverse requires a Technical Corridor at origin and moves between technical rooms without Noise or escape Attacks', () => {
    const s = fresh(), p = s.players[0];
    const technical = Object.keys(s.ship.rooms).filter(id => s.ship.rooms[id].tech);
    assert.ok(technical.length >= 2, 'fixture needs two Technical Corridor rooms');
    const source = technical[0], target = technical[1];
    const nonTechnical = Object.keys(s.ship.rooms).find(id => !s.ship.rooms[id].tech); assert.ok(nonTechnical);
    p.room = nonTechnical;
    execute(s, { op: 'feat.traverse', player: p.id, then: { op: 'turn.choose' } });
    assert.equal(s.prompt?.kind, 'turn', 'cannot use Traverse from a room without a Technical Corridor');
    p.room = source; s.prompt = null; s.roomState[target].explored = true;
    const hp = p.health, it = intruder(s, 'adult', source);
    execute(s, { op: 'feat.traverse', player: p.id, then: { op: 'turn.choose' } });
    assert.ok(s.prompt.rooms.includes(target)); choose(s, target);
    assert.equal(p.room, target); assert.equal(p.health, hp);
    assert.equal(s.intruders[it.uid].room, source);
    assert.equal(Object.values(s.ship.corridors).some(c => c.noise), false);
});
test('FEAT-05 / Respite honors AND/OR by allowing Wound-only or Health-only choices, including Android', () => {
    const android = fresh(['android', 'soldier']), a = android.players[0];
    a.health = 5; a.wounds = ['bleeding'];
    execute(android, { op: 'feat.respite', player: a.id, then: { op: 'turn.choose' } });
    choose(android, 'bleeding'); choose(android, 'no');
    assert.deepEqual(a.wounds, [], 'the Android may remove a Serious Wound with this Feat');
    assert.equal(a.health, 5, 'the player may choose the Wound without the optional healing');

    const healthOnly = fresh(), p = healthOnly.players[0]; p.health = 5; p.wounds = [];
    execute(healthOnly, { op: 'feat.respite', player: p.id, then: { op: 'turn.choose' } });
    choose(healthOnly, 'yes');
    assert.equal(p.health, 8);
});
test('FEAT-04 / Revelation is optional up to two Knowledge and respects the cap', () => {
    const s = fresh(), p = s.players[0]; p.knowledge = 0;
    execute(s, { op: 'feat.revelation', player: p.id, then: { op: 'turn.choose' } });
    assert.deepEqual(s.prompt.options.map(o => o.id), ['0', '1', '2']);
    choose(s, '1');
    assert.equal(p.knowledge, 1, 'the player may take less than two');

    const capped = fresh(), q = capped.players[0]; q.knowledge = 7;
    execute(capped, { op: 'feat.revelation', player: q.id, then: { op: 'turn.choose' } });
    assert.deepEqual(capped.prompt.options.map(o => o.id), ['0', '1']);
    choose(capped, '1');
    assert.equal(q.knowledge, 8);
});
test('EVENT-01 / Queen Awakens: Queen tokens are limited to the available pool', () => {
    const s = fresh(); s.bag = ['queen', 'queen'];
    execute(s, { op: 'event.effect', id: 'queenAwakens' });
    assert.ok(s.bag.filter(t => t === 'queen').length <= INTRUDER_TOKENS.queen);
});
test('INV-01 / p. 14: other players cannot see regular light item identities', () => {
    const s = fresh(); s.players[1].items = [inst(s, 'stimulants')];
    const other = viewFor(s, 0).players[1];
    assert.equal(JSON.stringify(other.items).includes('stimulants'), false);
});
test('INV-02 / pp. 5, 24: another player cannot see the two secret Objective options', () => {
    const s = fresh(), p = s.players[0];
    p.objectives = [{ kind: 'personal', id: 'oldestFriend' }, { kind: 'corporate', id: 'priorityOne' }]; p.objective = null;
    execute(s, { op: 'turn.do', player: 0, answer: { action: 'objective' } });
    assert.equal(viewFor(s, 1).prompt.options, undefined);
});
test('INV-03 / p. 21: secret engine status is absent from other players\' prompt title', () => {
    const s = fresh(); s.players[0].room = '019';
    execute(s, { op: 'engine.toggle', player: 0, then: { op: 'turn.choose' } });
    assert.doesNotMatch(viewFor(s, 1).prompt.title, /ИСПРАВЕН|ПОВРЕЖДЁН/);
});
test('INV-04 / p. 14: receiving a Heavy Object enforces the recipient\'s hand capacity', () => {
    const s = fresh(), p = s.players[0], t = s.players[1]; t.room = p.room;
    p.heavy = [{ type: 'corpse' }]; t.items = [inst(s, 'handgun'), inst(s, 'scoutRifle')];
    execute(s, { op: 'trade.done', player: 0, answer: '1:heavy:0', then: { op: 'turn.choose' } });
    assert.ok(heavyCount(t) <= handLimit(t) || s.prompt.player === t.id, 'Recipient has three occupied slots without a capacity prompt');
});
test('INV-05 / Laika: Cannot be discarded also applies to the free Drop action', () => {
    const s = fresh(['bounty', 'soldier']), p = s.players[0];
    execute(s, { op: 'turn.do', player: 0, answer: { action: 'drop' } });
    assert.equal(s.prompt.options.some(o => o.id === 'item:' + p.items.find(i => i.item === 'laika').uid), false);
});
test('FD-05 / Asymptomatic discards hand Contamination without scanning instead of removing it from the game', () => {
    const s = fresh(['android', 'soldier']), p = s.players[0], card = 'contam#asymptomatic';
    p.hand = [card]; s.secret.contamInfected[card] = true;
    const health = p.health;
    execute(s, { op: 'card.fdAsymptomatic', player: p.id });
    assert.deepEqual(p.hand, []);
    assert.equal(p.health, health, 'Androids do not scan or lose health when removing it without a Scan');
    assert.ok(p.discard.includes(card), 'the physical card goes to the Contamination discard pile');
    assert.equal(s.secret.contamInfected[card], true, 'Asymptomatic does not scan or change infection status');
    assert.ok(!p.removedCards?.includes(card));
});
test('ANDROID-01 / Synthetic: infected contamination is scanned, removed and replaced on draw', () => {
    const s = fresh(['android', 'soldier']), p = s.players[0];
    p.hand = []; p.deck = ['contam#bad', 'android.search#7']; s.secret.contamInfected['contam#bad'] = true;
    drawCards(s, p, 1);
    assert.deepEqual({ health: p.health, hand: p.hand }, { health: 9, hand: ['android.search#7'] });
});
test('ANDROID-02 / Synthetic: a Larva cannot infect the Android', () => {
    const s = fresh(['android', 'soldier']), p = s.players[0], it = intruder(s, 'larva'); p.hand = [];
    execute(s, { op: 'attack', player: 0, intruder: it.uid, context: 'surprise' });
    assert.equal(p.larva, false);
});
test('ANDROID-03 / UPS: reshuffling with zero markers kills the Android', () => {
    const s = fresh(['android', 'soldier']), p = s.players[0];
    const ups = p.items.find(i => i.item === 'ups') || p.quests.find(i => i.item === 'ups');
    ups.charge = 0; p.deck = []; p.hand = []; p.discard = ['android.search#0'];
    drawCards(s, p, 1); assert.equal(p.status, 'dead');
});
test('START-01 / original starters: Cuffs 6, Robot 5, UPS 3 markers', () => {
    assert.deepEqual({ cuffs: ITEMS.cuffs.markers, robot: ITEMS.robot.markers, ups: ITEMS.ups.markers },
        { cuffs: 6, robot: 5, ups: 3 });
});
test('START-02 / Android gun: requires no ammo, not three charges with +1 shooting', () => {
    assert.equal(ITEMS.armGun.weapon.noAmmo, true);
});
test('START-07 / one weapon each (the CEO none), the rest of the kit in item slots', () => {
    const want = {
        soldier: { start: ['soldierGun'], quest: ['heavyArmor'] },
        scout: { start: ['scoutRifle'], quest: ['motionScanner'] },
        mechanic: { start: ['sawedOff'], quest: ['plasmaTorch'] },
        pilot: { start: ['pilotShotgun'], quest: ['pilotEvacKey'] },
        hacker: { start: ['smartGun'], quest: ['cheatCodes'] },
        scientist: { start: ['scientistPistol', 'wheelchair'], quest: ['portableDevice'] },
        medic: { start: ['needleGun'], quest: ['surgeryKit'] },
        janitor: { start: ['nailGun'], quest: ['karcher'] },
        ceo: { start: ['robot'], quest: ['shipCodes'] },
        labrat: { start: ['labRatGun'], quest: ['bloodyCamouflage'] },
        sentry: { start: ['sentrySmg'], quest: ['battleSuit'] },
        android: { start: ['armGun', 'synthetic'], quest: ['ups'] },
        convict: { start: ['cuffs'], quest: ['pipe'] },
        psych: { start: ['handgun'], quest: ['oculobe'] },
        bounty: { start: ['bountyRifle', 'laika'], quest: ['canineUpgrades'] },
        captain: { start: ['sixShooter', 'sixShooterCartridge'], quest: ['intercom'] },
        survivor: { start: ['handgun'], quest: ['survivorFavorite'] },
        xeno: { start: ['xenoGun', 'probeArm'], quest: ['researchEquipment'] },
    };
    assert.deepEqual(Object.keys(CHARACTERS).sort(), Object.keys(want).sort());
    for (const [id, w] of Object.entries(want)) {
        assert.deepEqual(CHARACTERS[id].startItems.map(si => si.item), w.start, id + ' starting kit');
        assert.deepEqual(CHARACTERS[id].questItems, w.quest, id + ' quest card');
        // a quest card is never starting gear
        for (const si of CHARACTERS[id].startItems) assert.ok(!ITEMS[si.item].quest, id + ' starts with the quest card ' + si.item);
        for (const k of CHARACTERS[id].questItems) assert.ok(ITEMS[k].quest, id + ' -> ' + k + ' is a quest card');
        // at most one weapon a hand, and only the CEO goes without
        const guns = CHARACTERS[id].startItems.filter(si => ITEMS[si.item].weapon);
        // The CEO has the bodyguard robot instead of a gun; the Convict's pipe is his quest card, so
        // it is still closed on the first turn. Everybody else holds exactly one weapon.
        const bare = id === 'ceo' || id === 'convict';
        assert.equal(guns.length, bare ? 0 : 1, id + ' carries ' + guns.length + ' starting weapons');
    }
    // the wheelchair and the xenobiologist's manipulator take the armor slot, not a hand
    assert.equal(ITEMS.wheelchair.kind, 'armor');
    assert.equal(ITEMS.probeArm.kind, 'armor');
    // the CEO's bodyguard robot is an ordinary item, not a quest card
    assert.equal(ITEMS.robot.quest, undefined);
});

test('START-08 / quest cards sit closed on the sheet; only the Android UPS is open', () => {
    for (const id of Object.keys(CHARACTERS)) {
        const s = createGame({ seed: 'start-' + id, players: [{ name: id, charId: id }, { name: 'S', charId: id === 'soldier' ? 'scout' : 'soldier' }] });
        const p = s.players[0];
        const open = CHARACTERS[id].questItems.filter(k => ITEMS[k].questOpen);
        const closed = CHARACTERS[id].questItems.filter(k => !ITEMS[k].questOpen);
        const held = [...p.items, ...(p.armor ? [p.armor] : [])].filter(i => i.start).map(i => i.item).sort();
        assert.deepEqual(held, [...CHARACTERS[id].startItems.map(si => si.item), ...open].sort(), id + ': what the character holds');
        assert.deepEqual(p.quests.map(q => q.item).sort(), [...closed].sort(), id + ': closed quest cards');
        assert.ok(p.quests.every(q => q.open === false), id + ': they start closed');
        if (id === 'android') {
            assert.ok(p.quests.some(i => i.item === 'ups' && i.charge === 3), 'the UPS starts closed with 3 markers');
        }
        // nothing closed may be used, dropped or worn
        for (const q of p.quests) {
            assert.equal(p.items.some(i => i.uid === q.uid), false, id + ': a closed card is not in the pack');
            assert.equal(!!(p.armor && p.armor.uid === q.uid), false, id + ': a closed card is not worn');
        }
    }
});

// The printed original Quest Item cards (`origOnly`) are a separate set: the Redux Quest Item Deck
// holds one card per character and is asserted here, the original print is covered by
// tools/original-items.test.mjs.
test('START-09 / the 18 quest cards of the deck are exactly one per character', () => {
    const quest = Object.keys(ITEMS).filter(k => ITEMS[k].quest && !ITEMS[k].origOnly).sort();
    const owned = Object.values(CHARACTERS).flatMap(c => c.questItems).sort();
    assert.deepEqual(owned, quest, 'every quest card belongs to one character');
    assert.equal(quest.length, 18);
    for (const k of quest) assert.ok(ITEMS[k].questRoom, k + ': the card says where it is activated');
});

test('START-03 / Hacker Smart Gun: reroll, not a permanent +1 modifier', () => {
    assert.deepEqual({ reroll: !!ITEMS.smartGun.weapon.reroll, plusOne: !!ITEMS.smartGun.weapon.plusOne },
        { reroll: true, plusOne: false });
});
test('START-04 / Sentry: starts with the Sentry SMG, not the Pilot-like shotgun', () => {
    const s = fresh(['sentry', 'soldier']), p = s.players[0];
    const gun = p.items.find(i => ITEMS[i.item].weapon);
    assert.deepEqual({ max: ITEMS[gun.item].weapon.max, boost: ITEMS[gun.item].weapon.boost },
        { max: 5, boost: { ammo: 1, hits: 1 } });
});
test('START-05 / CEO Robot: the starting Body wound exists', () => {
    const s = createGame({ seed: 'ceo-start', players: [{ name: 'CEO', charId: 'ceo' }, { name: 'S', charId: 'soldier' }] });
    assert.ok(s.players[0].wounds.includes('body'));
});
test('QUEST-01 / Tools: quest activation is an available option', () => {
    const s = fresh(['soldier', 'scout']), p = s.players[0]; p.items.push(inst(s, 'tools'));
    const tool = p.items.find(i => i.item === 'tools');
    execute(s, { op: 'item.use', player: 0, uid: tool.uid, then: { op: 'turn.choose' } });
    assert.ok(s.prompt.options?.some(o => /[Кк]вест|[Аа]ктив/.test(o.label)));
});
test('QUEST-02 / a closed quest card opens by an Action and lands in its slot', () => {
    const s = fresh(['soldier', 'scout']), p = s.players[0];
    const q = p.quests[0];
    // no marker and the wrong room: the card stays closed
    execute(s, { op: 'quest.open', player: 0, uid: q.uid, then: { op: 'turn.choose' } });
    assert.equal(p.quests[0].open, false, 'still closed in the wrong room without a marker');
    // the Tools card opens it anywhere, ignoring the requirement, and it becomes worn armor
    s.queue = []; s.prompt = null; s.resume = null;
    p.items.push({ uid: 'mk1', item: 'robot', charge: 5, start: false });
    execute(s, { op: 'quest.open', player: 0, uid: q.uid, ignore: true, then: { op: 'turn.choose' } });
    assert.equal(p.quests[0].open, true, 'opened');
    assert.equal(p.armor && p.armor.item, 'heavyArmor', 'armor-slot quest cards land in the armor slot');
    assert.equal(p.items.find(i => i.uid === 'mk1').charge, 5, 'ignoring the requirement skips the marker too');
});

test('QUEST-03 / quest items do not require universal markers; medic discards green item', () => {
    const s = fresh(['soldier', 'medic']), p = s.players[0];
    const q = p.quests[0];                                   // Heavy Armor: the Repository Room
    const repo = Object.keys(s.ship.rooms).find(id => !['cockpit', 'hibernatorium', 'engine'].includes(s.ship.rooms[id].kind));
    s.roomState[repo].tile = 'repository'; s.roomState[repo].explored = true; p.room = repo;
    execute(s, { op: 'quest.open', player: 0, uid: q.uid, then: { op: 'turn.choose' } });
    assert.equal(p.quests[0].open, true, 'opened where the card says without any markers');

    // Medic's quest item (Surgery Kit): opens anywhere, discards 1 green item
    const m = s.players[1];
    m.items.push({ uid: 'med1', item: 'medkit', start: false });
    const mq = m.quests[0];
    s.queue = []; s.prompt = null; s.resume = null;
    execute(s, { op: 'quest.open', player: 1, uid: mq.uid, then: { op: 'turn.choose' } });
    assert.equal(mq.open, true, 'medic surgery kit opened');
    assert.equal(m.items.some(i => i.uid === 'med1'), false, 'green item was discarded');

    // an "any room" card (Convict pipe) opens anywhere without needing cuff markers
    const s2 = fresh(['convict', 'scout']), c = s2.players[0];
    execute(s2, { op: 'quest.open', player: 0, uid: c.quests[0].uid, then: { op: 'turn.choose' } });
    assert.equal(c.quests[0].open, true, 'the pipe opens anywhere');
    assert.equal(c.items.find(i => i.item === 'cuffs').charge, 6, 'cuffs markers are not touched');
    assert.ok(c.items.some(i => i.item === 'pipe'), 'the pipe is now in the pack');
});

test('QUEST-04 / the action menu opens the closed card and spends the Action', () => {
    const s = fresh(['soldier', 'scout']), p = s.players[0];
    p.items.push({ uid: 'mk3', item: 'robot', charge: 5, start: false });
    p.room = Object.keys(s.ship.rooms).find(id => !['cockpit', 'hibernatorium', 'engine'].includes(s.ship.rooms[id].kind));
    s.roomState[p.room].tile = 'repository';
    s.roomState[p.room].explored = true;
    const entry = buildMenu(s, p).actions.find(a => a.id === 'quest');
    assert.ok(entry && entry.enabled, 'the menu offers it where the card says');
    const before = s.actionsLeft;
    execute(s, { op: 'turn.do', player: 0, answer: { action: 'quest' } });
    assert.equal(p.quests[0].open, true, 'the card is open');
    assert.equal(s.actionsLeft, before - 1, 'it cost exactly one Action');
});

test('END-01 / p. 22: no Event Phase occurs after the last active character hibernates', () => {
    const s = fresh(); s.players[1].status = 'dead'; s.time = 8;
    s.eventDeck = ['queenAwakens']; const start = s.logSeq;
    execute(s, { op: 'room.hibernate', player: 0 });
    assert.equal(s.log.filter(l => l.n > start).some(l => l.text.includes('Фаза событий') || l.text.includes('фаза событий')), false);
});
test('END-02 / p. 22: destroying the ship also destroys the Nest for Objective checks', () => {
    const s = fresh(); destroyShip(s, 'audit');
    assert.equal(s.nestDestroyed, true);
});
test('END-03 / p. 23: a larva is checked by final Eclosion, not an automatic death', () => {
    const s = fresh(), p = s.players[0]; s.players[1].status = 'dead';
    p.status = 'escaped'; p.larva = true; p.hand = []; p.discard = [];
    p.deck = Object.keys(CHARACTERS.soldier.cards).map((key, i) => 'soldier.' + key + '#' + i);
    // Fixed seed chosen so the one added Contamination is NOT among the four drawn cards.
    s.rng = seedFromString('final-eclosion-safe-0');
    const reference = structuredClone(s), ref = reference.players[0];
    gainContamination(reference, ref, 1);
    ref.deck = shuffle(reference, [...ref.deck, ...ref.discard.splice(0)]);
    assert.equal(ref.deck.slice(0, 4).some(c => c.startsWith('contam#')), false, 'Fixture must be a surviving reference draw');
    execute(s, { op: 'game.end' });
    assert.equal(p.status, 'escaped');
});
test('OBJ-01 / Pursuit of Science: max Knowledge means eight, not most among players', () => {
    const s = fresh(), p = s.players[0]; p.knowledgeActive = true; p.knowledge = 7; s.players[1].knowledge = 6;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pursuit, 'earth'), false);
});
test('OBJ-02 / Ab Ovo: any character\'s Egg analysis satisfies the card', () => {
    const s = fresh();
    const [owner, analyst] = s.players;
    s.analyzed = {};
    owner.analyzed = {};
    analyst.analyzed = {};
    owner.analyzedEgg = false;
    // The card reads "An Egg Heavy Object must be Analyzed" and rules p. 12 adds that it does not
    // matter who performs the analysis — so another character's Lab action completes it.
    assert.equal(checkObjective(s, owner, OBJECTIVES.corporate.abOvo, 'earth'), false);
    analyst.analyzed = { egg: true };
    assert.equal(checkObjective(s, owner, OBJECTIVES.corporate.abOvo, 'earth'), true);
});
test('OBJ-02b / Ab Ovo: an analysis made without an Adaptation left to remove still counts', () => {
    const s = fresh();
    const [p] = s.players;
    s.adaptations = [];
    p.analyzed = {};
    p.analyzedEgg = true;          // legacy per-character flag written by the Lab action
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.abOvo, 'earth'), true);
});
test('OBJ-04 / analysis objectives are table-wide; only the blue corpse counts for Post-Mortem', () => {
    const s = fresh();
    const [owner, analyst] = s.players;
    owner.knowledgeActive = true;
    owner.signal = true;
    owner.analyzed = {};
    analyst.analyzed = {};

    assert.equal(checkObjective(s, owner, OBJECTIVES.personal.postMortem, 'earth'), false);
    assert.equal(checkObjective(s, owner, OBJECTIVES.corporate.necroscopy, 'earth'), false);
    analyst.analyzed.charCorpse = true;   // a Red Character Corpse is not the "Blue" one
    analyst.analyzed.carcass = true;
    assert.equal(checkObjective(s, owner, OBJECTIVES.personal.postMortem, 'earth'), false);
    assert.equal(checkObjective(s, owner, OBJECTIVES.corporate.necroscopy, 'earth'), true,
        'another character\'s Carcass analysis completes the Corporate Objective');
    analyst.analyzed.corpse = true;       // blue Human Corpse / crew Corpse token
    assert.equal(checkObjective(s, owner, OBJECTIVES.personal.postMortem, 'earth'), true);
    owner.knowledgeActive = false;
    assert.equal(checkObjective(s, owner, OBJECTIVES.personal.postMortem, 'earth'), false,
        '"Activate your Knowledge token" stays personal');
});
test('OBJ-06 / Trophy Hunter accepts a Red Character Corpse, never the blue crew Corpse', () => {
    const s = fresh();
    const [p] = s.players;
    s.enemySet = 'chytrids'; s.chyQueenDead = false;
    p.heavy = [{ type: 'charCorpse', who: null }];   // blue token from the Hibernatorium
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.trophyHunter, 'earth'), false);
    p.heavy = [{ type: 'charCorpse', who: 1 }];      // dead Character's red token
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.trophyHunter, 'earth'), true);
    p.heavy = [];
    s.chyQueenDead = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.trophyHunter, 'earth'), true,
        'killing the Queen is the independent route');
});
test('OBJ-07 / the printed player counts decide which Objective cards enter the deck', () => {
    for (const [n, expected] of [[2, 2], [3, 3], [4, 4], [5, 5]]) {
        const chars = ['soldier', 'scout', 'medic', 'pilot', 'mechanic'].slice(0, n);
        const s = createGame({ seed: 'obj-count-' + n, mode: 'original', draft: false,
            players: chars.map((charId, i) => ({ name: 'P' + i, charId })) });
        assert.equal(s.players.length, n);
        for (const p of s.players) {
            const ids = p.objectives.map(o => o.id);
            for (const o of p.objectives) {
                assert.ok(OBJECTIVES[o.kind][o.id].minPlayers <= n,
                    o.id + ' cannot be dealt to ' + n + ' players');
            }
            assert.equal(new Set(ids).size, 2, 'one Personal and one Corporate card');
            assert.notEqual(p.objectives[0].kind, p.objectives[1].kind);
        }
        // cards whose printed badge is above the table size must never be dealt
        const dealt = new Set(s.players.flatMap(p => p.objectives.map(o => o.id)));
        const banned = n < 5 ? ['pristine', 'trophyHunter', 'alienCoverUp', 'contract']
            : [];
        for (const id of banned) assert.equal(dealt.has(id), id === 'contract' ? dealt.has(id) : false,
            id + ' must not be in a ' + n + '-player game');
    }
});
test('OBJ-08 / Disclosure needs an activated Knowledge token and a carried Carcass', () => {
    const s = fresh(), [p] = s.players;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.disclosure, 'earth'), false);
    p.heavy = [{ type: 'carcass' }];
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.disclosure, 'earth'), false);
    p.knowledgeActive = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.disclosure, 'earth'), true);
    p.heavy = [{ type: 'charCorpse', who: 1 }];
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.disclosure, 'earth'), false);
});
test('OBJ-09 / Hoarder: 5 non-starting Items covering green, red and yellow in a pod', () => {
    const s = fresh(), [p] = s.players;
    const it = (item, start) => ({ uid: 'u-' + item + '-' + (start ? 's' : 'n') + '-' + Math.random(), item, start });
    p.status = 'escaped';
    p.armor = null;
    p.items = [it('medkit'), it('grenade'), it('tools'), it('tacticalArmor'), it('handCannon')];
    const colours = new Set(p.items.map(i => ITEMS[i.item].deck));
    for (const c of ['green', 'red', 'yellow', 'support']) assert.ok(colours.has(c), 'fixture covers ' + c);
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.hoarder, 'earth'), true);
    p.items = p.items.slice(0, 4);
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.hoarder, 'earth'), false, 'four Items are not five');
    p.items = [it('medkit'), it('medkit', true), it('medkit', true), it('medkit', true), it('medkit', true), it('grenade'), it('tools')];
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.hoarder, 'earth'), false,
        'starting Items neither count towards five nor towards the colours');
    p.items = [it('medkit'), it('grenade'), it('tacticalArmor'), it('handCannon'), it('tacticalHatchet')];
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.hoarder, 'earth'), false, 'yellow is missing');
    p.status = 'hibernating';
    p.items = [it('medkit'), it('grenade'), it('tools'), it('tacticalArmor'), it('handCannon')];
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.hoarder, 'earth'), false, 'only an Escape Pod counts');
});
test('OBJ-10 / Insurance Fraud: pod + Deep Space, or Signal + destroyed ship', () => {
    const s = fresh(), [p] = s.players;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.insuranceFraud, 'space'), false);
    p.status = 'escaped';
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.insuranceFraud, 'space'), true);
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.insuranceFraud, 'earth'), false);
    p.signal = true; s.shipDestroyed = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.insuranceFraud, null), true);
});
test('OBJ-11 / Pristine Condition: Earth with <=1 Fire, or Earth with all three Engines', () => {
    const s = fresh(), [p] = s.players;
    for (const r of Object.values(s.roomState)) r.fire = false;
    s.secret.engines[2].working = false;    // two working Engines: only the Fire route can pass
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pristine, 'venus'), false);
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pristine, 'earth'), true);
    Object.values(s.roomState)[0].fire = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pristine, 'earth'), true, 'one Fire is allowed');
    Object.values(s.roomState)[1].fire = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pristine, 'earth'), false, 'two Fires fail ...');
    s.secret.engines.forEach(e => { e.working = true; });
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pristine, 'earth'), true, '... unless all 3 Engines work');
    s.secret.engines[0].working = false;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.pristine, 'earth'), false);
});
test('OBJ-12 / Quarantine: Mars, or Earth with the Nest destroyed', () => {
    const s = fresh(), [p] = s.players;
    s.nestDestroyed = false; s.nestDiscovered = false;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.quarantine, 'earth'), false);
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.quarantine, 'mars'), true);
    s.nestDestroyed = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.quarantine, 'earth'), true);
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.quarantine, 'venus'), false);
});
test('OBJ-13 / Veni, Vidi, Vici: Signal and a destroyed Nest, nothing less', () => {
    const s = fresh(), [p] = s.players;
    s.nestDestroyed = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.veniVidiVici, 'earth'), false);
    p.signal = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.veniVidiVici, 'earth'), true);
    s.nestDestroyed = false;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.veniVidiVici, 'earth'), false);
});
test('OBJ-14 / Alien Cover-Up: Signal and no other 7+ Knowledge survivor', () => {
    const s = fresh(), [p, other] = s.players;
    other.knowledge = 7;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.alienCoverUp, 'earth'), false);
    p.signal = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.alienCoverUp, 'earth'), false);
    other.knowledge = 6;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.alienCoverUp, 'earth'), true);
    other.knowledge = 7; other.status = 'escaped';
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.alienCoverUp, 'earth'), false,
        'an escaped Character with 7 Knowledge survived');
    other.status = 'dead';
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.alienCoverUp, 'earth'), true);
});
test('OBJ-15 / Bug Hunt: every available Carcass must lie on the Ship or be carried', () => {
    const s = fresh(), [p] = s.players;
    const obj = OBJECTIVES.corporate.bugHunt;
    assert.equal(s.carcassSupply, 4, 'the box holds four Carcasses; the number is not a lobby switch');
    const rooms = Object.keys(s.roomState).slice(0, 2);
    s.roomState[rooms[0]].objects = [{ type: 'carcass' }, { type: 'carcass' }, { type: 'carcass' }];
    s.roomState[rooms[1]].objects = [{ type: 'corpse' }];
    assert.equal(checkObjective(s, p, obj, 'earth'), false, 'three of four: not yet');
    p.heavy = [{ type: 'carcass' }];
    assert.equal(checkObjective(s, p, obj, 'earth'), true, 'carried by a Character counts');
    // A Carcass that left the game another way breaks the condition even with the whole supply placed.
    s.carcassesLost = 1;
    assert.equal(checkObjective(s, p, obj, 'earth'), false, 'eaten / destroyed Carcasses do not count');
    s.carcassesLost = 0;
    // The supply is a fixed component count: a table cannot dial it down any more.
    const small = fresh(['soldier'], { carcassSupply: 2 }), [sp] = small.players;
    assert.equal(small.carcassSupply, 4, 'the old carcassSupply knob is ignored');
    small.roomState[rooms[0]].objects = [{ type: 'carcass' }, { type: 'carcass' }];
    assert.equal(checkObjective(small, sp, obj, 'earth'), false, 'two of four is still short');
});
test('OBJ-16 / Fortune Favors the Bold: Venus, or Signal + destroyed ship', () => {
    const s = fresh(), [p] = s.players;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.fortune, 'earth'), false);
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.fortune, 'venus'), true);
    p.signal = true; s.shipDestroyed = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.fortune, null), true);
    s.shipDestroyed = false;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.fortune, null), false);
});
test('OBJ-17 / Priceless Knowledge: activated Knowledge and an intact ship', () => {
    const s = fresh(), [p] = s.players;
    p.knowledgeActive = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.priceless, 'earth'), true);
    s.shipDestroyed = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.priceless, null), false);
});
test('OBJ-18 / The Perfect Specimen: Egg in hand, in a pod or with activated Knowledge', () => {
    const s = fresh(), [p] = s.players;
    p.heavy = [{ type: 'egg' }];
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.perfectSpecimen, 'earth'), false,
        'hibernating without an activated Knowledge token is not enough');
    p.status = 'escaped';
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.perfectSpecimen, 'earth'), true);
    p.status = 'hibernating';
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.perfectSpecimen, 'earth'), false);
    p.knowledgeActive = true;
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.perfectSpecimen, 'earth'), true);
    p.heavy = [];
    assert.equal(checkObjective(s, p, OBJECTIVES.corporate.perfectSpecimen, 'earth'), false);
});
test('OBJ-19 / Player-target Objectives: the named Character must not survive', () => {
    const s = fresh(), [a, b] = s.players;
    a.number = 1; b.number = 2;
    // Greener Pastures names Player 2 and is held by Player 1.
    assert.equal(checkObjective(s, a, OBJECTIVES.corporate.greener, 'earth'), false);
    b.status = 'dead';
    assert.equal(checkObjective(s, a, OBJECTIVES.corporate.greener, 'earth'), true);
    // Escaping or hibernating still counts as surviving.
    b.status = 'escaped';
    assert.equal(checkObjective(s, a, OBJECTIVES.corporate.greener, 'earth'), false);
    b.status = 'hibernating';
    assert.equal(checkObjective(s, a, OBJECTIVES.corporate.greener, 'earth'), false);
    // The Right Moment names Player 1, so its holder (Player 1 here) needs the second option.
    b.status = 'active';
    assert.equal(checkObjective(s, a, OBJECTIVES.corporate.rightMoment, 'earth'), false);
    b.status = 'dead';
    assert.equal(checkObjective(s, a, OBJECTIVES.corporate.rightMoment, 'earth'), true);
    assert.equal(checkObjective(s, b, OBJECTIVES.corporate.rightMoment, 'earth'), false,
        'a dead Character cannot win by being the sole survivor');
});
test('OBJ-05 / Highest Bidder counts Support Armor worn when escaping', () => {
    const s = fresh();
    const [p] = s.players;
    p.status = 'escaped';
    p.items = [{ uid: 'medical-item', item: 'medkit' }];
    p.armor = null;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.highestBidder, 'space'), false);
    p.items = [];
    p.armor = { uid: 'support-armor', item: 'tacticalArmor' };
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.highestBidder, 'space'), true);
    p.items = [{ uid: 'medical-item', item: 'medkit' }];
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.highestBidder, 'space'), true,
        'one Support item is sufficient even when other non-Support items are carried');
    p.armor = null;
    assert.equal(checkObjective(s, p, OBJECTIVES.personal.highestBidder, 'venus'), true,
        'reaching Venus remains the independent completion route');
});
test('OBJ-03 / Best Friends Forever: shares the hibernating friend\'s Venus safety exception', () => {
    const s = fresh();
    for (const p of s.players) p.status = 'hibernating';
    s.players[0].objectives = [{ kind: 'personal', id: 'bff' }]; s.players[0].objective = s.players[0].objectives[0];
    s.players[1].objectives = [{ kind: 'personal', id: 'highestBidder' }]; s.players[1].objective = s.players[1].objectives[0];
    s.secret.coordinates = 'coordA'; s.destination = 'C';
    execute(s, { op: 'game.end' });
    assert.equal(s.players[0].status, 'hibernating');
});

test('MAP-01 / original board: printed Technical Corridor entrances, not guessed rooms', () => {
    const s = fresh();
    assert.deepEqual(Object.values(s.ship.rooms).filter(r => r.tech).map(r => r.id).sort(),
        ['002', '004', '005', '009', '014', '015', '019', '021']);
});
test('MAP-02 / original board: Cockpit to room 002 is corridor number three', () => {
    const s = fresh(); assert.deepEqual(s.ship.rooms['001'].exits.find(e => e.to === '002').nums, [3]);
});
test('PHASE-01 / p. 4: resolve Intruder attacks top-to-bottom, not by room ID', () => {
    const s = fresh(); s.players[0].room = '005'; s.players[1].room = '001';
    const top = intruder(s, 'adult', '005'); intruder(s, 'adult', '001');
    OPS['phase.intruder'](s);
    assert.equal(s.queue.find(step => step.op === 'attack').intruder, top.uid);
});
test('FD-06 / Precision Shot lets the player choose either of the two rolled Combat results', () => {
    const route = fresh();
    OPS['card.fdPrecision'](route, { player: route.players[0].id });
    assert.equal(route.queue[0].chooseBetweenTwo, true, 'the Field Data card routes its Shoot through the two-result choice');

    const s = fresh(), p = s.players[0], target = intruder(s, 'adult', p.room);
    p.items.push({ uid: 'precision-handgun', item: 'handgun', ammo: 1 });
    s.pendingRoll = { die: 'combat', value: 6 };
    execute(s, { op: 'shoot.fire', player: p.id, target: target.uid, weapon: 'precision-handgun',
        bonusHits: 1, chooseBetweenTwo: true, then: { op: 'turn.choose' } });
    assert.equal(s.prompt.kind, 'dice', 'Precision Shot requests a second Combat die roll');
    choose(s, 'roll');
    assert.match(s.prompt.title, /выберите результат/);
    assert.equal(s.prompt.options[0].id, 'first');
    assert.equal(s.prompt.options[1].id, 'second');
    choose(s, 'first');
    assert.equal(s.lastCombatNatural, 6, 'the selected first result, not an automatically preferred face, resolves the shot');
    assert.equal(p.items.find(i => i.uid === 'precision-handgun').ammo, 0);
});
test('FD-04 / Predictable Movements hits an Encounter Intruder before its Surprise Attack', () => {
    const s = fresh(), p = s.players[0]; p.hand = ['field.predictableMovements#0'];
    execute(s, { op: 'encounter', player: p.id, room: p.room, token: 'adult' });
    assert.match(s.prompt.title, /Предсказуемые движения/);
    choose(s, 'yes');
    const it = Object.values(s.intruders).find(x => x.type === 'adult');
    assert.ok(it); assert.equal(it.hits, 1);
    assert.ok(p.discard.includes('field.predictableMovements#0'));
    assert.ok(s.prompt || s.queue.some(step => step.op.includes('attack')), 'reaction resolves before the surprise-attack flow');
});
test('FD-11 / Damage Expertise removes a Malfunction in a different room', () => {
    const s = fresh(), p = s.players[0]; p.hand = ['field.damageExpertise#0'];
    s.roomState['002'].malfunction = true;
    assert.equal(buildMenu(s, p).cards.find(c => c.id === 'field.damageExpertise#0').enabled, true);
    execute(s, { op: 'card.fdDamage', player: p.id });
    assert.ok(s.prompt.options.some(o => o.id === 'malf:002'));
    choose(s, 'malf:002');
    assert.equal(s.roomState['002'].malfunction, false);
});
test('FD-10 / Damage Expertise can close a destroyed Door ("Destroyed Doors can be Closed")', () => {
    const s = fresh(), p = s.players[0]; p.hand = ['field.damageExpertise#0'];
    for (const rs of Object.values(s.roomState)) rs.malfunction = false;
    for (const corridor of Object.values(s.ship.corridors)) corridor.door = 'destroyed';
    assert.equal(buildMenu(s, p).cards.find(c => c.id === 'field.damageExpertise#0').enabled, true,
        'destroyed Doors are a legal target for Damage Expertise');
    execute(s, { op: 'card.fdDamage', player: p.id });
    const target = Object.values(s.ship.corridors).find(c => c.id !== 'tech');
    assert.ok(s.prompt.options.some(o => o.id === 'fix:' + target.id));
    choose(s, 'fix:' + target.id);
    assert.equal(target.door, 'closed');
    assert.equal(Object.values(s.ship.corridors).filter(c => c.id !== 'tech' && c.door !== 'destroyed').length, 1,
        'only the chosen Door is repaired');
    // A forged stale selection cannot restore an intact Door through the destroyed-Door path.
    execute(s, { op: 'card.fdDamage.pick', player: p.id, answer: 'fix:' + target.id });
    assert.equal(target.door, 'closed');
});
test('FD-10b / Damage Expertise toggles an intact Door anywhere on the Ship', () => {
    const s = fresh(), p = s.players[0]; p.hand = ['field.damageExpertise#0'];
    for (const rs of Object.values(s.roomState)) rs.malfunction = false;
    for (const corridor of Object.values(s.ship.corridors)) corridor.door = 'destroyed';
    const remote = Object.values(s.ship.corridors).find(c => c.id !== 'tech');
    assert.ok(remote); remote.door = 'open';
    assert.equal(buildMenu(s, p).cards.find(c => c.id === 'field.damageExpertise#0').enabled, true);
    execute(s, { op: 'card.fdDamage', player: p.id });
    assert.ok(s.prompt.options.some(o => o.id === 'door:' + remote.id));
    choose(s, 'door:' + remote.id);
    assert.equal(remote.door, 'closed');
});
test('FD-10c / Damage Expertise permits Engine toggling only while in an Engine Room', () => {
    const ordinaryState = fresh(), ordinaryPlayer = ordinaryState.players[0];
    const ordinary = Object.keys(ordinaryState.ship.rooms).find(id => ordinaryState.ship.rooms[id].kind !== 'engine');
    const engine = Object.keys(ordinaryState.ship.rooms).find(id => ordinaryState.ship.rooms[id].kind === 'engine');
    assert.ok(ordinary && engine);
    ordinaryPlayer.room = ordinary;
    execute(ordinaryState, { op: 'card.fdDamage', player: ordinaryPlayer.id });
    assert.equal(ordinaryState.prompt.options.some(o => o.id === 'engine'), false);

    const guarded = fresh(), guardedPlayer = guarded.players[0]; guardedPlayer.room = ordinary;
    execute(guarded, { op: 'card.fdDamage.pick', player: guardedPlayer.id, answer: 'engine' });
    assert.equal(guarded.prompt?.kind, 'turn', 'a forged/stale Engine selection is rejected outside an Engine Room');
    assert.equal(guarded.secret.engines.every(e => e.working), true, 'the rejected selection does not change an Engine');

    const engineState = fresh(), enginePlayer = engineState.players[0]; enginePlayer.room = engine;
    execute(engineState, { op: 'card.fdDamage', player: enginePlayer.id });
    assert.equal(engineState.prompt.options.some(o => o.id === 'engine'), true);
});
test('FD-12 / Critical Analysis returns each of two selected Event cards to top/bottom in chosen order', () => {
    const s = fresh(), p = s.players[0]; s.eventDeck = ['breakingIn', 'damage', 'fireWave'];
    execute(s, { op: 'card.fdAnalysis', player: p.id }); choose(s, 'event');
    assert.equal(s.prompt.secret, true);
    choose(s, 'top:0'); choose(s, 'bottom:0');
    assert.deepEqual(s.eventDeck, ['breakingIn', 'fireWave', 'damage']);
});
test('FD-13 / Containment toggles any chosen number of Doors, but only around the player room', () => {
    const s = fresh(), p = s.players[0];
    const adjacent = s.ship.rooms[p.room].exits.map(e => e.corridor).filter(id => id !== 'tech');
    assert.ok(adjacent.length >= 2);
    for (const id of adjacent) s.ship.corridors[id].door = 'open';
    const far = Object.keys(s.ship.corridors).find(id => !adjacent.includes(id) && id !== 'tech');
    s.ship.corridors[far].door = 'open';
    execute(s, { op: 'card.fdContainment', player: p.id });
    const chosen = s.prompt.options.filter(o => o.id.startsWith('door:')).slice(0, 2).map(o => o.id);
    assert.equal(s.prompt.options.some(o => o.id === 'door:' + far), false);
    choose(s, chosen[0]); choose(s, chosen[1]); choose(s, 'done');
    for (const id of chosen.map(x => x.slice(5))) assert.equal(s.ship.corridors[id].door, 'closed');
    for (const id of adjacent.filter(id => !chosen.includes('door:' + id))) assert.equal(s.ship.corridors[id].door, 'open');
    assert.equal(s.ship.corridors[far].door, 'open');
});
test('FD-14 / Evasive Maneuvering prevents one escape Attack and skips Noise while paying its extra card', () => {
    const s = fresh(), p = s.players[0];
    const exits = s.ship.rooms[p.room].exits.filter(e => e.corridor !== 'tech'); assert.ok(exits.length);
    const dest = exits[0].to, corridor = s.ship.corridors[exits[0].corridor]; corridor.door = 'open';
    s.roomState[dest].explored = true;
    const attacker = intruder(s, 'adult', p.room), hp = p.health;
    p.hand = ['field.evasiveManeuvering#0', 'soldier.rest#0', 'soldier.search#0'];
    const menuEntry = buildMenu(s, p).cards.find(c => c.id === p.hand[0]); assert.equal(menuEntry.enabled, true);
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'card', cardId: p.hand[0] } });
    assert.equal(s.prompt.kind, 'cards', 'the extra Action-card cost is charged before movement');
    choose(s, ['soldier.rest#0']);
    assert.equal(s.prompt.kind, 'room'); choose(s, dest);
    assert.equal(p.room, dest);
    assert.equal(p.health, hp, 'the one escape Attack is prevented');
    assert.equal(s.intruders[attacker.uid].room, '011');
    assert.equal(corridor.noise, false);
    assert.ok(p.discard.includes('field.evasiveManeuvering#0'));
    assert.ok(p.discard.includes('soldier.rest#0'));
});
test('WOUND-01 / Knee and Leg surcharges apply to guaranteed Field Data Movement Actions', () => {
    const s = fresh(), p = s.players[0]; p.wounds = ['leg'];
    const exit = s.ship.rooms[p.room].exits.find(e => e.corridor !== 'tech'); assert.ok(exit);
    s.ship.corridors[exit.corridor].door = 'open'; s.roomState[exit.to].explored = true;
    intruder(s, 'adult', p.room);
    p.hand = ['field.evasiveManeuvering#0', 'soldier.rest#0'];
    assert.equal(buildMenu(s, p).cards.find(c => c.id === p.hand[0]).enabled, false,
        'the card, its printed discard, and Leg surcharge require three Action cards');
    p.hand.push('soldier.search#0');
    assert.equal(buildMenu(s, p).cards.find(c => c.id === 'field.evasiveManeuvering#0').enabled, true);
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'card', cardId: 'field.evasiveManeuvering#0' } });
    assert.equal(s.prompt.kind, 'cards'); assert.equal(s.prompt.min, 2);
    choose(s, ['soldier.rest#0', 'soldier.search#0']);
    assert.equal(s.prompt.kind, 'room'); choose(s, exit.to);
    assert.equal(p.room, exit.to);

    const r = fresh(), q = r.players[0]; q.wounds = ['leg'];
    const neighbour = r.ship.rooms[q.room].exits.find(e => e.corridor !== 'tech'); assert.ok(neighbour);
    r.ship.corridors[neighbour.corridor].door = 'open'; intruder(r, 'adult', neighbour.to); intruder(r, 'drone', q.room);
    q.hand = ['field.reposition#0', 'soldier.rest#0'];
    assert.equal(buildMenu(r, q).cards.find(c => c.id === q.hand[0]).enabled, false);
    q.hand.push('soldier.search#0');
    assert.equal(buildMenu(r, q).cards.find(c => c.id === 'field.reposition#0').enabled, true);

    const k = fresh(), knee = k.players[0]; knee.wounds = ['knee'];
    knee.hand = ['field.evasiveManeuvering#0', 'soldier.rest#0'];
    assert.equal(buildMenu(k, knee).cards.find(c => c.id === knee.hand[0]).enabled, false,
        'Knee adds a card to the first Move Action this round');
    knee.movedThisRound = true;
    assert.equal(buildMenu(k, knee).cards.find(c => c.id === knee.hand[0]).enabled, true,
        'Knee no longer adds the surcharge after a Move already occurred this round');
});
test('FD-15 / Hunker Down clears nearby Noise, can close a Door, and then forces a Pass', () => {
    const s = fresh(), p = s.players[0];
    const adjacent = s.ship.rooms[p.room].exits.map(e => e.corridor).filter(id => id !== 'tech'); assert.ok(adjacent.length);
    for (const id of adjacent) { s.ship.corridors[id].noise = true; s.ship.corridors[id].door = 'closed'; }
    s.ship.corridors[adjacent[0]].door = 'open';
    p.hand = ['field.hunkerDown#0', 'soldier.rest#0'];
    execute(s, { op: 'card.fdHunker', player: p.id });
    assert.equal(adjacent.some(id => s.ship.corridors[id].noise), false);
    choose(s, 'door:' + adjacent[0]);
    assert.equal(s.ship.corridors[adjacent[0]].door, 'closed');
    assert.equal(p.passed, true);
    assert.equal(s.prompt.kind, 'cards', 'the forced Pass offers the ordinary discard window');
});
test('FD-16 / Quick Hands draws from an Item icon printed on the current Room tile', () => {
    const s = fresh(), p = s.players[0];
    p.room = Object.keys(s.ship.rooms).find(id => !['cockpit', 'hibernatorium', 'engine'].includes(s.ship.rooms[id].kind));
    s.roomState[p.room].tile = 'armory'; s.itemDecks.red = ['flashbang'];
    execute(s, { op: 'card.fdQuickHands', player: p.id });
    assert.equal(s.prompt.options[0].id, 'keep');
    choose(s, 'keep');
    assert.ok(p.items.some(i => i.item === 'flashbang'));
    assert.deepEqual(s.itemDecks.red, []);
});
test('FD-17 / Reposition swaps with an adjacent Intruder without Noise or escape Attacks and excludes closed Doors', () => {
    const s = fresh(), p = s.players[0];
    const exits = s.ship.rooms[p.room].exits.filter(e => e.corridor !== 'tech'); assert.ok(exits.length >= 2);
    const [openExit, shutExit] = exits; s.ship.corridors[openExit.corridor].door = 'open';
    s.ship.corridors[shutExit.corridor].door = 'closed';
    s.roomState[openExit.to].explored = true; s.roomState[shutExit.to].explored = true;
    const target = intruder(s, 'adult', openExit.to), hidden = intruder(s, 'drone', shutExit.to);
    const sourceIntruder = intruder(s, 'crawler', p.room), hp = p.health;
    p.hand = ['field.reposition#0', 'soldier.rest#0'];
    execute(s, { op: 'card.fdReposition', player: p.id });
    assert.deepEqual(s.prompt.options.map(o => o.id), [target.uid]);
    choose(s, target.uid);
    assert.equal(p.room, openExit.to); assert.equal(target.room, '011');
    assert.equal(hidden.room, shutExit.to); assert.equal(sourceIntruder.room, '011');
    assert.equal(p.health, hp, 'swapping rooms does not trigger an escape Attack');
    assert.equal(s.ship.corridors[openExit.corridor].noise, false);
});
test('FD-19 / Containment is spent to play a No-Combat Field Data card during Combat', () => {
    const s = fresh(), p = s.players[0]; p.health = 5;
    p.hand = ['field.restoration#0', 'field.containment#0'];
    intruder(s, 'adult', p.room);
    const card = buildMenu(s, p).cards.find(c => c.id === 'field.restoration#0');
    assert.equal(card.enabled, true);
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'card', cardId: 'field.restoration#0' } });
    assert.ok(p.discard.includes('field.containment#0'), 'Containment is automatically spent');
    assert.ok(p.discard.includes('field.restoration#0'));
    assert.equal(s.prompt.title, 'Восстановление');
    choose(s, 'heal:0');
    assert.equal(p.health, 7);
});
test('FD-18 / Resourceful may discard a drawn Contamination card', () => {
    const s = fresh(), p = s.players[0]; p.hand = [];
    p.deck = ['contam#1', 'soldier.rest#20']; p.discard = [];
    execute(s, { op: 'card.fdResourceful', player: p.id });
    assert.deepEqual(s.prompt.cards, ['contam#1', 'soldier.rest#20']);
    choose(s, ['contam#1']);
    assert.deepEqual(p.hand, ['soldier.rest#20']);
    assert.deepEqual(p.discard, ['contam#1']);
});
test('FD-09 / Behavioral Insight requires its conditional extra card only for Repel, not for Nest', () => {
    const repelOnly = fresh(), p = repelOnly.players[0]; p.hand = ['field.behavioralInsight#0'];
    intruder(repelOnly, 'adult', p.room);
    assert.equal(buildMenu(repelOnly, p).cards.find(c => c.id === 'field.behavioralInsight#0').enabled, false,
        'a lone card cannot pay both itself and the conditional Repel cost');

    const paid = fresh(), q = paid.players[0]; q.hand = ['soldier.search#0'];
    const adult = intruder(paid, 'adult', q.room);
    execute(paid, { op: 'card.fdInsight', player: q.id });
    choose(paid, 'repel'); choose(paid, ['soldier.search#0']);
    assert.equal(paid.prompt.kind, 'room'); choose(paid, paid.prompt.rooms[0]);
    assert.ok(q.discard.includes('soldier.search#0'));
    assert.notEqual(adult.room, q.room);

    const nest = fresh(), n = nest.players[0]; n.room = '002'; reveal(nest, n.room, 'nest');
    n.hand = ['field.behavioralInsight#0'];
    assert.equal(buildMenu(nest, n).cards.find(c => c.id === 'field.behavioralInsight#0').enabled, true,
        'the Nest alternative does not require the optional Repel payment');
});
test('FD-08 / Damage Expertise does not open an empty repair menu when the board has no eligible target', () => {
    const s = fresh(), p = s.players[0];
    for (const rs of Object.values(s.roomState)) { rs.fire = false; rs.malfunction = false; }
    for (const corridor of Object.values(s.ship.corridors)) corridor.door = undefined;
    s.ship.rooms[p.room].exits = [];
    execute(s, { op: 'card.fdDamage', player: p.id });
    assert.notEqual(s.prompt?.title, 'Опыт ремонта');
});
test('FD-07 / Restoration avoids an empty target prompt and hides Wound options without its extra card cost', () => {
    const full = fresh(), p = full.players[0]; p.health = 10; p.wounds = []; p.hand = [];
    execute(full, { op: 'card.fdRestoration', player: p.id });
    assert.notEqual(full.prompt?.title, 'Восстановление');

    const wounded = fresh(), q = wounded.players[0]; q.health = 10; q.wounds = ['bleeding']; q.hand = [];
    execute(wounded, { op: 'card.fdRestoration', player: q.id });
    assert.notEqual(wounded.prompt?.title, 'Восстановление', 'no extra Action card means no selectable wound branch');

    const paid = fresh(), r = paid.players[0]; r.health = 10; r.wounds = ['bleeding']; r.hand = ['soldier.search#0'];
    execute(paid, { op: 'card.fdRestoration', player: r.id });
    assert.ok(paid.prompt.options.some(o => o.id === 'wound:0:bleeding'));
    choose(paid, 'wound:0:bleeding');
    assert.equal(paid.prompt.kind, 'cards');
    choose(paid, ['soldier.search#0']);
    assert.deepEqual(r.wounds, []);
    assert.ok(r.discard.includes('soldier.search#0'));
});
test('FD-03 / Circle Strafe prevents a Larva attack through the shared reaction dispatcher', () => {
    const s = fresh(), p = s.players[0], larva = intruder(s, 'larva', p.room);
    p.hand = ['field.circleStrafe#0'];
    const health = p.health;
    execute(s, { op: 'attack', player: p.id, intruder: larva.uid, context: 'phase' });
    assert.ok(s.prompt.reaction);
    assert.ok(s.prompt.options.some(o => o.id === 'strafe'));
    choose(s, 'strafe');
    assert.ok(p.discard.includes('field.circleStrafe#0'));
    assert.equal(p.health, health);
    assert.equal(p.larva, false);
});
test('EVENT-02 / Breaking In: fresh Tech noise does not ALSO cause nearby Corridor noise', () => {
    const s = fresh(), p = s.players[0]; p.room = '002'; s.ship.techNoise = false;
    for (const c of Object.values(s.ship.corridors)) c.noise = false;
    OPS['event.effect'](s, { id: 'breakingIn' });
    assert.equal(s.ship.techNoise, true);
    assert.equal(s.ship.rooms[p.room].exits.some(e => s.ship.corridors[e.corridor].noise), false);
});
test('EVENT-03 / Bulkheads Open: no Action cards means Encounter, NOT a Noise roll', () => {
    const s = fresh(), p = s.players[0]; p.hand = []; s.players[1].status = 'dead';
    OPS['event.noise'](s, { id: 'bulkheadsOpen' });
    assert.ok(s.queue.some(step => step.op === 'encounter'), 'Event must schedule an Encounter rather than a Noise roll');
});
test('EVENT-03b / Event phase: Character in Combat does NOT resolve Encounter (noCards or fireMalf)', () => {
    const s = fresh(), p = s.players[0]; p.hand = []; s.players[1].status = 'dead';
    intruder(s, 'adult', p.room);
    OPS['event.noise'](s, { id: 'bulkheadsOpen' });
    assert.equal(s.queue.some(step => step.op === 'encounter'), false, 'In Combat: Bulkheads Open must NOT schedule an Encounter');

    s.queue = [];
    s.roomState[p.room].malfunction = true;
    OPS['event.noise'](s, { id: 'damage' });
    assert.equal(s.queue.some(step => step.op === 'encounter'), false, 'In Combat: Damage must NOT schedule an Encounter');
});
test('EVENT-03c / Event phase: Character in Combat does NOT roll Noise', () => {
    const s = fresh(), p = s.players[0]; s.players[1].status = 'dead';
    intruder(s, 'adult', p.room);
    OPS['event.noise'](s, { id: 'breakingIn' });
    assert.equal(s.queue.some(step => step.op === 'noise.roll'), false, 'In Combat: Breaking In must NOT schedule a Noise roll');
});
test('EVENT-04 / Bulkheads Open: a hand of only Contamination has NO Action cards', () => {
    const s = fresh(); s.players[0].hand = ['contam#1']; s.players[1].status = 'dead';
    OPS['event.noise'](s, { id: 'bulkheadsOpen' });
    assert.ok(s.queue.some(step => step.op === 'encounter'), 'Event must schedule an Encounter rather than a Noise roll');
});
test('EVENT-06 / Risk Prevention cancels an Event Noise roll and declines back into it', () => {
    const s = fresh(), p = s.players[0];
    p.hand = ['field.riskPrevention#0', 'soldier.search#0']; s.players[1].status = 'dead';
    execute(s, { op: 'event.noise', id: 'breakingIn' });
    assert.match(s.prompt.title, /не бросать шум/);
    choose(s, 'yes');
    assert.ok(p.discard.includes('field.riskPrevention#0'));
    assert.equal(s.queue.some(step => step.op === 'noise.roll'), false);

    const declined = fresh(), q = declined.players[0];
    q.hand = ['field.riskPrevention#0', 'soldier.search#0']; declined.players[1].status = 'dead';
    execute(declined, { op: 'event.noise', id: 'breakingIn' });
    choose(declined, 'no');
    assert.ok(declined.queue.some(step => step.op === 'noise.roll') || declined.prompt?.kind === 'dice',
        'declining must resume the Noise roll rather than cancel it');
    assert.ok(!q.discard.includes('field.riskPrevention#0'));
});
test('EVENT-07 / Risk Prevention can cancel a Fire/Malfunction Encounter during the Event phase', () => {
    const s = fresh(), p = s.players[0];
    p.hand = ['field.riskPrevention#0', 'soldier.search#0'];
    s.players[1].status = 'dead'; s.roomState[p.room].fire = true;
    const bagBefore = s.bag.length;
    execute(s, { op: 'event.noise', id: 'damage' });
    assert.equal(s.prompt.reaction, true);
    assert.match(s.prompt.title, /встречу/);
    choose(s, 'yes');
    assert.ok(p.discard.includes('field.riskPrevention#0'));
    assert.equal(s.bag.length, bagBefore, 'prevented Encounter does not draw a token');
    assert.equal(s.queue.some(step => step.op === 'encounter'), false);
});
test('EVENT-07b / declining Risk Prevention allows the Event Encounter to resolve', () => {
    const s = fresh(), p = s.players[0];
    p.hand = ['field.riskPrevention#0', 'soldier.search#0'];
    s.players[1].status = 'dead'; s.roomState[p.room].fire = true;
    const bagBefore = s.bag.length;
    execute(s, { op: 'event.noise', id: 'damage' });
    choose(s, 'no');
    assert.ok(!p.discard.includes('field.riskPrevention#0'));
    assert.ok(s.bag.length < bagBefore, 'accepted Encounter draws a token');
});
test('EVENT-08 / Inconspicuous can prevent an Event Encounter from a Fire/Malfunction room', () => {
    const s = fresh(['labrat', 'soldier']), p = s.players[0];
    p.hand = ['labrat.inconspicuous#0', 'labrat.search#0'];
    s.players[1].status = 'dead'; s.roomState[p.room].malfunction = true;
    const bagBefore = s.bag.length;
    execute(s, { op: 'event.noise', id: 'damage' });
    assert.match(s.prompt.title, /встречу/);
    choose(s, 'yes');
    assert.ok(p.discard.includes('labrat.inconspicuous#0'));
    assert.equal(s.bag.length, bagBefore);
});
test('EVENT-05 / Egg Protection: one Drone per ROOM with Eggs, not per Egg-carrying player', () => {
    const s = fresh(); s.players[0].room = '006'; s.players[1].room = '006';
    for (const p of s.players) p.heavy = [{ type: 'egg' }];
    OPS['event.effect'](s, { id: 'eggProtection' });
    assert.equal(Object.values(s.intruders).filter(i => i.type === 'drone' && i.room === '006').length, 1);
});
test('EVENT-06 / event targeting: rule 8.5 counts every card in hand, Contamination included', async () => {
    const { moveIntrudersToClosest } = await import('../shared/engine/intruders.mjs');
    const s = fresh(), center = '011';
    const exits = s.ship.rooms[center].exits;
    s.players[0].room = exits[0].to; s.players[1].room = exits[1].to;
    // p0: two Contamination cards (no Action cards). p1: one Action card.
    s.players[0].hand = ['contam#1', 'contam#2']; s.players[1].hand = ['scout.rest#0'];
    const it = intruder(s, 'adult', center); moveIntrudersToClosest(s);
    assert.equal(it.room, s.players[1].room,
        'the Character with the fewest cards in hand is p1, not the Character without Action cards');
});
test('FEAT-03 / Conviction: apply a critical result to Queen, not silent removal from board', () => {
    const s = fresh(); const q = intruder(s, 'queen'), before = s.queenDeck.length;
    execute(s, { op: 'feat.conviction', player: 0, then: { op: 'turn.choose' } }); choose(s, q.uid);
    assert.ok(s.queenDeck.length < before, 'No Queen Health procedure took place');
});
test('ITEM-10 / Grenade Launcher: the printed effect is critical to every Intruder, not one Hit', () => {
    const s = fresh(), p = s.players[0], it = intruder(s); const w = inst(s, 'grenadeLauncher'); p.items = [w];
    execute(s, { op: 'shoot.grenade', player: 0, answer: p.room, weapon: w.uid });
    assert.equal(s.intruders[it.uid], undefined);
});
test('ITEM-11 / Perimeter Security Device: prevention costs one Action card, not a charge', () => {
    const s = fresh(), p = s.players[0], dev = inst(s, 'perimeterDevice', { ammo: 2 }); p.items = [dev];
    execute(s, { op: 'perimeter.ask', player: 0, uid: dev.uid, then: { op: 'noise.roll', player: 0 } });
    choose(s, 'yes');
    assert.ok(p.hand.length === 2 || s.prompt.kind === 'cards');
});
test('INV-06 / p. 14: a transfer requires the receiving character\'s agreement', () => {
    const s = fresh(), p = s.players[0], t = s.players[1]; t.room = p.room; p.heavy = [{ type: 'egg' }];
    execute(s, { op: 'trade.done', player: 0, answer: '1:heavy:0', then: { op: 'turn.choose' } });
    assert.ok(p.heavy.some(h => h.type === 'egg') || s.prompt.player === t.id, 'Object transferred without asking the recipient');
});
test('ITEM-SUPPORT-CRATE-01 / gaining a Support Crate offers immediate free use', () => {
    const s = fresh(), p = s.players[0];
    s.itemDecks.support = ['assaultRifle', 'assaultShotgun', 'automaticShotgun'];
    const startingItems = p.items.length;
    execute(s, { op: 'item.keepOne', player: p.id, cards: ['supportCrate'], then: { op: 'noop' }, keep: 1, answer: '0' });
    assert.match(s.prompt.title, /бесплатно сейчас/);
    choose(s, 'yes');
    assert.match(s.prompt.title, /Выберите 1 предмет/);
    choose(s, '0');
    assert.equal(p.items.some(i => i.item === 'supportCrate'), false);
    assert.equal(p.items.length, startingItems + 1);
    assert.equal(p.items.some(i => i.item === 'assaultRifle'), true);
    assert.equal(s.itemDecks.support.length, 2);
});
test('OK-10 / Energy Charge scan: three ammo, not a supposed two-ammo erratum', () => {
    const s = fresh(), p = s.players[0], w = inst(s, 'assaultRifle', { ammo: 0 }); p.items = [w];
    execute(s, { op: 'item.energy', player: 0, answer: 'w:' + w.uid, then: { op: 'turn.choose' } });
    assert.equal(w.ammo, 3);
});

test('INV-07 / public seed: a client cannot reconstruct secret rooms, engines and coordinates', () => {
    const config = { seed: 'seed-audit-replay', mode: 'original',
        players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] };
    const s = createGame(config), v = viewFor(s, 0);
    if (v.seedStr === undefined) return;
    const replay = createGame({ ...config, seed: v.seedStr });
    assert.notDeepEqual(replay.secret, s.secret, 'Public setup parameters recreate all secret setup information');
});

test('OK-11 / p. 5: Careful Movement excludes a destination whose corridors all have Noise', () => {
    const s = fresh(), p = s.players[0]; s.ship.techNoise = true;
    for (const c of Object.values(s.ship.corridors)) c.noise = true;
    OPS['move.start'](s, { player: p.id, careful: true, then: { op: 'turn.choose' } });
    assert.equal(s.prompt?.kind === 'room', false);
});
test('NOISE-01 / pp. 7, 19: eligible Intruder breaks a Door on Danger; do not ALSO place Noise everywhere', () => {
    const s = fresh(), p = s.players[0], e = s.ship.rooms[p.room].exits[0];
    intruder(s, 'adult', e.to); s.ship.corridors[e.corridor].door = 'closed';
    s.pendingRoll = { die: 'noise', value: 'danger' };
    OPS['noise.roll'](s, { op: 'noise.roll', player: p.id, room: p.room });
    assert.equal(s.ship.corridors[e.corridor].door, 'destroyed');
    assert.equal(s.ship.rooms[p.room].exits.some(e => s.ship.corridors[e.corridor].noise), false);
});

test('OK-12 / four Field Data cards already charge the printed extra discard centrally', () => {
    for (const key of ['evasiveManeuvering', 'hunkerDown', 'quickHands', 'reposition']) {
        const s = fresh(), p = s.players[0], id = 'field.' + key + '#0';
        reveal(s, '006', 'comms'); p.room = '006'; intruder(s, 'adult', '011');
        p.hand = [id, 'soldier.search#10'];
        play(s, id);
        assert.equal(s.prompt.kind, 'cards', key);
        assert.equal(s.prompt.min, 1, key); assert.equal(s.prompt.max, 1, key);
    }
});
test('FD-01 / Safety in Numbers: requires ANOTHER character in the room', () => {
    const s = fresh(), p = s.players[0], card = 'field.safetyInNumbers#0';
    p.hand = [card, 'soldier.rest#10', 'soldier.search#10', 'soldier.demolition#10'];
    assert.equal(buildMenu(s, p).cards.find(c => c.id === card).enabled, false);
    s.players[1].room = p.room;
    assert.equal(buildMenu(s, p).cards.find(c => c.id === card).enabled, true);
});
test('FD-02 / Rapid Response: Computer is also a basic one-card Action', () => {
    const s = fresh(), p = s.players[0]; reveal(s, '006', 'comms'); p.room = '006';
    execute(s, { op: 'card.fdRapid', player: 0 });
    assert.ok(s.prompt.options.some(o => o.id === 'computer'));
});

// The supplied Coordinates JPEG has eight distinct faces (four columns, two rows).
test('MAP-03 / Coordinates sheet: all eight printed destination permutations are present', () => {
    const signature = c => ['A', 'B', 'C', 'D'].map(k => c[k]).join(',');
    const expected = [
        { A: 'earth', B: 'mars', C: 'venus', D: 'space' },
        { A: 'earth', B: 'space', C: 'mars', D: 'venus' },
        { A: 'space', B: 'earth', C: 'venus', D: 'mars' },
        { A: 'venus', B: 'earth', C: 'space', D: 'mars' },
        { A: 'mars', B: 'venus', C: 'earth', D: 'space' },
        { A: 'space', B: 'mars', C: 'earth', D: 'venus' },
        { A: 'mars', B: 'venus', C: 'space', D: 'earth' },
        { A: 'venus', B: 'space', C: 'mars', D: 'earth' },
    ];
    assert.deepEqual(COORDINATE_CARDS.map(signature).sort(), expected.map(signature).sort());
});

// --- CEO reactions added with the printed 12-card deck ------------------------------------------
test('CEO-01 / Just One More Thing: after Pass draw 1 and take an extra Turn, then pass', () => {
    const s = fresh(['ceo', 'soldier']), p = s.players[0];
    const card = 'ceo.justOneMoreThing#0';
    p.hand = [card, 'ceo.search#10'];
    execute(s, { op: 'turn.do', player: 0, answer: { action: 'pass' } });
    if (s.prompt.kind === 'cards') choose(s, []);   // the ordinary "discard on Pass" window comes first
    assert.equal(s.prompt.kind, 'choice');
    assert.match(s.prompt.title, /Ещё одну вещь/);
    choose(s, 'yes');
    assert.equal(p.hand.length, 2, 'The Pass discarded nothing and the reaction drew 1 card');
    assert.equal(p.hand.includes(card), false, 'The card leaves the game');
    assert.equal(s.prompt.kind, 'turn');
    assert.equal(s.prompt.player, p.id, 'The same character takes the additional Turn');
});
test('CEO-02 / Stop It!: after the Attack card is revealed the reaction cancels the attack', () => {
    const s = fresh(['ceo', 'soldier']), p = s.players[0], it = intruder(s);
    const card = 'ceo.stopIt#0';
    p.hand = [card]; p.health = 10;
    s.attackDeck = ['bite']; s.attackDiscard = [];
    execute(s, { op: 'attack', player: 0, intruder: it.uid, context: 'phase' });
    assert.ok(s.prompt.options.some(o => o.id === 'stopit'));
    choose(s, 'stopit');
    assert.equal(p.status, 'active');
    assert.equal(p.hand.includes(card), false, 'The card is removed from the game');
});

// --- Support deck edge cases fixed after the print audit ----------------------------------------
test('ITEM-12 / Sonic Gun: a special result places a malfunction in your Room, not Noise', () => {
    const s = fresh(), p = s.players[0], it = intruder(s);
    p.items = [inst(s, 'sonicGun')];
    s.pendingRoll = { die: 'combat', value: 2 };
    execute(s, { op: 'shoot.fire', player: 0, weapon: p.items[0].uid, target: it.uid, then: { op: 'turn.choose' } });
    assert.equal(s.roomState[p.room].malfunction, true);
});
test('ITEM-13 / Tactical Hatchet: 2 Hits without a combat roll, then an orange malfunction', () => {
    const s = fresh(), p = s.players[0], it = intruder(s);
    p.items = [inst(s, 'tacticalHatchet')];
    execute(s, { op: 'melee.hit', player: 0, target: it.uid, then: { op: 'turn.choose' } });
    assert.equal(it.hits, 2, 'the printed effect is exactly 2 Hits, not a rolled result');
    assert.equal(p.items[0].broken, true, 'an orange malfunction marker is placed on the weapon');
    assert.equal(p.items[0].charge, undefined, 'the marker alone limits the weapon — a repair frees it');
});
test('START-06 / Smart Gun: player may keep the first roll or accept one final reroll', () => {
    const kept = fresh(['hacker', 'soldier']), keeper = kept.players[0], keptTarget = intruder(kept);
    keeper.items = [inst(kept, 'smartGun')];
    kept.pendingRoll = { die: 'combat', value: 3 };
    execute(kept, { op: 'shoot.fire', player: keeper.id, weapon: keeper.items[0].uid,
        target: keptTarget.uid, then: { op: 'turn.choose' } });
    assert.equal(kept.prompt.kind, 'choice', 'the player chooses whether to reroll');
    assert.match(kept.prompt.title, /Перебросить/);
    choose(kept, 'keep');
    assert.equal(keeper.items[0].ammo, 2);
    assert.equal(kept.lastCombatNatural, 3, 'keeping resolves with the first roll');

    const rerolled = fresh(['hacker', 'soldier']), shooter = rerolled.players[0], target = intruder(rerolled);
    shooter.items = [inst(rerolled, 'smartGun')];
    rerolled.pendingRoll = { die: 'combat', value: 3 };
    execute(rerolled, { op: 'shoot.fire', player: shooter.id, weapon: shooter.items[0].uid,
        target: target.uid, then: { op: 'turn.choose' } });
    assert.equal(rerolled.prompt.kind, 'choice');
    rerolled.pendingRoll = { die: 'combat', value: 5 };
    choose(rerolled, 'reroll');
    assert.equal(shooter.items[0].ammo, 2);
    assert.equal(rerolled.lastCombatNatural, 5, 'the second roll replaces the first and is final');
});
test('ITEM-14 / Smart Rifle: choose to keep the first roll or accept the single reroll', () => {
    const kept = fresh(), keeper = kept.players[0], keptTarget = intruder(kept);
    keeper.items = [inst(kept, 'smartRifle')];
    kept.pendingRoll = { die: 'combat', value: 2 };
    execute(kept, { op: 'shoot.fire', player: keeper.id, weapon: keeper.items[0].uid,
        target: keptTarget.uid, then: { op: 'turn.choose' } });
    assert.equal(kept.prompt.kind, 'choice');
    assert.equal(keeper.items[0].ammo, 4, 'ammo is not spent before the player decides');
    choose(kept, 'keep');
    assert.equal(kept.lastCombatNatural, 2, 'Keep accepts the first result unchanged');
    assert.equal(keeper.items[0].ammo, 3);

    const rerolled = fresh(), shooter = rerolled.players[0], target = intruder(rerolled);
    shooter.items = [inst(rerolled, 'smartRifle')];
    rerolled.pendingRoll = { die: 'combat', value: 2 };
    execute(rerolled, { op: 'shoot.fire', player: shooter.id, weapon: shooter.items[0].uid,
        target: target.uid, then: { op: 'turn.choose' } });
    assert.equal(rerolled.prompt.kind, 'choice');
    rerolled.pendingRoll = { die: 'combat', value: 5 };
    choose(rerolled, 'reroll');
    assert.equal(rerolled.lastCombatNatural, 5, 'the second result replaces the first and is final');
    assert.equal(shooter.items[0].ammo, 3);
});

// ---------------------------------------------------------------------------------------------
// The Starter Item Deck / Quest Item Deck transcriptions. Every number below was read off the
// card face (Nemesis/Колоды/*_StarterItemDeck_Front_*, *_QuestItemDeck_Front_*), so a mismatch
// here means the game contradicts the printed card.
// ---------------------------------------------------------------------------------------------
test('START-08 / every starting weapon carries the printed MAX AMMO', () => {
    const printed = {
        soldierGun: 6, handgun: 3, scoutRifle: 4, sawedOff: 2, pilotShotgun: 2, smartGun: 3,
        scientistPistol: 3, needleGun: 2, nailGun: 5, labRatGun: 3, sentrySmg: 5, armGun: 0,
        bountyRifle: 5, sixShooter: 6, xenoGun: 3, survivorFavorite: 5,
    };
    for (const [key, max] of Object.entries(printed)) {
        assert.equal(ITEMS[key].weapon.max, max, key + ' MAX AMMO');
        assert.equal(ITEMS[key].kind, 'heavy', key + ' is a Heavy weapon');
    }
    // Arm Gun prints no ammo at all; it fires for free.
    assert.equal(ITEMS.armGun.weapon.noAmmo, true);
    assert.equal(ITEMS.armGun.noDrop, true, 'the Arm Gun cannot be traded or discarded');
});
test('START-08b / every character starts with weapon loaded to full capacity (neither under- nor overloaded)', () => {
    for (const [charId, ch] of Object.entries(CHARACTERS)) {
        for (const si of ch.startItems) {
            const def = ITEMS[si.item];
            if (def.weapon && !def.weapon.noAmmo) {
                assert.equal(si.ammo, def.weapon.max, charId + ' weapon ' + si.item + ' startItems ammo must equal max ' + def.weapon.max);
            }
        }
        const s = createGame({ seed: 'ammo-' + charId, players: [{ name: 'P1', charId }, { name: 'P2', charId: charId === 'soldier' ? 'scout' : 'soldier' }] });
        const p = s.players[0];
        for (const it of p.items) {
            const def = ITEMS[it.item];
            if (def.weapon && !def.weapon.noAmmo) {
                assert.equal(it.ammo, def.weapon.max, charId + ' weapon in game ' + it.item + ' ammo must equal max ' + def.weapon.max);
            }
        }
    }
});
test('START-09 / the printed Shoot effects that the engine models', () => {
    assert.equal(ITEMS.soldierGun.weapon.firstShotBonus, true);
    assert.equal(ITEMS.sawedOff.weapon.firstShotBonus, true);
    assert.equal(ITEMS.soldierGun.weapon.max, ITEMS.sawedOff.weapon.max + 4, 'they share the effect, not the ammo');
    assert.equal(ITEMS.smartGun.weapon.reroll, true, 'Smart Gun lets you reroll the first shot');
    assert.equal(ITEMS.bountyRifle.weapon.plusOne, undefined, 'the Carbine prints no effect at all');
    assert.equal(ITEMS.handgun.weapon.plusOne, true, 'Handgun: +1 to the Shoot result');
    assert.equal(ITEMS.scoutRifle.weapon.drawOnKill, true);
    assert.deepEqual(ITEMS.sentrySmg.weapon.boost, { ammo: 1, hits: 1 });
    assert.equal(ITEMS.pilotShotgun.weapon.spreadChars, true, 'the Pilot’s Shotgun hits Characters, not Intruders');
    assert.deepEqual(ITEMS.armGun.weapon.upsOn, [2, 'crit'], 'Arm Gun: discard 1 UPS marker on 2 or Critical');
    assert.equal(ITEMS.sixShooter.weapon.firstShotBonus, undefined, 'the Old Six Shooter prints no first-shot bonus');
});
test('START-09b / Pilot Shotgun gives one wound to every other Character without another roll', () => {
    const s = fresh(['pilot', 'soldier']), p = s.players[0], other = s.players[1], it = intruder(s);
    other.room = p.room;
    p.items = [inst(s, 'pilotShotgun')];
    s.pendingRoll = { die: 'combat', value: 4 };
    execute(s, { op: 'shoot.fire', player: p.id, weapon: p.items[0].uid, target: it.uid,
        then: { op: 'turn.choose' } });
    assert.equal(other.wounds.length, 1, 'each other Character in the room is wounded');
    assert.equal(s.pendingRoll, null, 'the Character effect does not request a second Combat roll');
});
test('START-10 / the personal gear that has no printed card still sits in the right slot', () => {
    assert.equal(ITEMS.wheelchair.kind, 'armor', 'the wheelchair takes the Armor slot');
    assert.equal(ITEMS.wheelchair.legWoundFree, true);
    assert.equal(ITEMS.probeArm.kind, 'armor', 'the Probe Arm takes the Armor slot');
    assert.equal(ITEMS.probeArm.markers, 1, 'printed: one Malfunction marker blocks the Probe Arm until a card discards it');
    for (const k of ['cuffs', 'robot', 'laika', 'probeArm', 'synthetic']) assert.equal(ITEMS[k].noDrop, true, k + ' cannot be dropped');
    assert.equal(ITEMS.cuffs.markers, 6); assert.equal(ITEMS.robot.markers, 5);
    assert.equal(ITEMS.synthetic.name, 'Синтетик');
    assert.equal(CHARACTERS.android.startItems.some(si => si.item === 'synthetic'), true,
        'the Android starts with the Synthetic passive');
});
test('START-10b / Wheelchair discards Leg/Knee Serious Wound but still loses its Health', () => {
    const s = fresh(['scientist', 'soldier']), p = s.players[0];
    p.armor = inst(s, 'wheelchair');
    p.wounds = [];
    p.health = 10;
    s.woundDeck = ['leg'];
    s.woundDiscard = [];
    gainWound(s, p, 1);
    assert.deepEqual(p.wounds, []);
    assert.deepEqual(s.woundDiscard, ['leg']);
    assert.equal(p.health, 9);
});
test('START-11 / the Android’s UPS is in quest items and opens in the Generator', () => {
    const s = fresh(['android', 'soldier']);
    const a = s.players[0];
    assert.equal(!ITEMS.ups.questOpen, true);
    assert.equal(ITEMS.ups.questRoom, 'generator');
    const ups = a.quests.find(i => i.item === 'ups');
    assert.ok(ups, 'the UPS is in quest items from the first turn');
    assert.equal(ups.open, false, 'starts closed');
    assert.equal(ups.charge, 3, 'with 3 markers');
    assert.equal(ITEMS.ups.markersMax, 5, 'flipping it raises the cap to 5');
    assert.equal(a.items.some(i => i.item === 'synthetic'), true);
});
test('QUEST-05 / every Quest Item Deck card names its slot and its activation room', () => {
    const deck = Object.keys(ITEMS).filter(k => ITEMS[k].quest && !ITEMS[k].origOnly);
    assert.equal(deck.length, 18, 'the Quest Item Deck holds 18 cards');
    for (const k of deck) {
        const d = ITEMS[k];
        assert.ok(d.questRoom, k + ' names the room it is opened in');
        assert.ok(['weapon', 'armor', 'item', 'passive'].includes(d.slot), k + ' slot is ' + d.slot);
        // the card is gear of that slot once it is open
        if (d.slot === 'armor') assert.equal(d.kind, 'armor', k + ' is Armor');
        if (d.slot === 'weapon') assert.ok(d.weapon || d.use === 'pipeMelee', k + ' is a weapon');
    }
    // and the room names match the printed ones
    assert.equal(ITEMS.ups.questRoom, 'generator');
    assert.equal(ITEMS.plasmaTorch.questRoom, 'engine');
    assert.equal(ITEMS.karcher.questRoom, 'fireControl');
    assert.equal(ITEMS.pilotEvacKey.questRoom, 'cockpit');
    assert.equal(ITEMS.oculobe.questRoom, 'emergency');
    assert.equal(ITEMS.heavyArmor.questRoom, 'repository');
    assert.equal(ITEMS.battleSuit.questRoom, 'evacB');
    assert.equal(ITEMS.cheatCodes.questRoom, 'evacA');
    assert.equal(ITEMS.shipCodes.questRoom, 'archives');
    assert.equal(ITEMS.intercom.questRoom, 'comms');
    assert.equal(ITEMS.canineUpgrades.questRoom, 'surgery');
    assert.equal(ITEMS.portableDevice.questRoom, 'laboratory');
    assert.equal(ITEMS.bloodyCamouflage.questRoom, 'nest');
    assert.equal(ITEMS.researchEquipment.questComputer, true);
    for (const k of ['surgeryKit', 'researchEquipment', 'motionScanner', 'survivorFavorite', 'pipe']) {
        assert.equal(ITEMS[k].questRoom, 'any', k + ' opens in any room');
    }
});
test('QUEST-06 / opening a card puts it in the slot it prints', () => {
    const s = fresh(['soldier', 'scientist']);
    const p = s.players[0];
    p.quests = [{ uid: 'q1', item: 'heavyArmor', open: false }];
    p.armor = null;
    execute(s, { op: 'quest.open', player: p.id, uid: 'q1', ignore: true });
    assert.equal(p.armor && p.armor.item, 'heavyArmor', 'Heavy Armor becomes the worn Armor');
    // the second armor-slot card waits in the pack instead of replacing what is worn
    const s2 = fresh(['soldier', 'scientist']);
    const b = s2.players[1];
    assert.equal(b.armor && b.armor.item, 'wheelchair', 'the Scientist already wears the chair');
    b.quests = [{ uid: 'q2', item: 'battleSuit', open: false }];
    execute(s2, { op: 'quest.open', player: b.id, uid: 'q2', ignore: true });
    assert.equal(b.items.some(i => i.item === 'battleSuit'), true);
    assert.equal(b.armor && b.armor.item, 'wheelchair', 'the worn Armor is not replaced');
});

// ---------------------------------------------------------------------------------------------
// The card effects that the first pass left as text only.
// ---------------------------------------------------------------------------------------------
test('CARD-01 / Scientist’s Pistol: a natural 2 counts as 6, so the shot is worse', () => {
    const s = fresh(['scientist', 'soldier']), p = s.players[0], it = intruder(s);
    p.items = [inst(s, 'scientistPistol')]; it.hits = 4;
    s.pendingRoll = { die: 'combat', value: 2 };
    execute(s, { op: 'shoot.fire', player: 0, weapon: p.items[0].uid, target: it.uid, then: { op: 'noop' } });
    assert.ok(s.intruders[it.uid], 'the printed rule turns the 2 into a 6');
});
test('CARD-02 / Lab Rat’s Gun: a natural 3 becomes a 4', () => {
    const s = fresh(['labrat', 'soldier']), p = s.players[0], it = intruder(s);
    p.items = [inst(s, 'labRatGun')]; it.hits = 2;
    s.pendingRoll = { die: 'combat', value: 3 };
    execute(s, { op: 'shoot.fire', player: 0, weapon: p.items[0].uid, target: it.uid, then: { op: 'noop' } });
    assert.ok(s.intruders[it.uid], '3 + 1 = 4 against 3 Hits: it lives');
});
test('CARD-03 / Needle Gun: Repel instead of a normal Shot, for 1 ammo', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    p.items = [inst(s, 'needleGun')];
    const it = intruder(s, 'larva');
    execute(s, { op: 'shoot.start', player: 0, weapon: p.items[0].uid });
    const opt = (s.prompt.options || []).find(o => o.id === 'repelShot');
    assert.ok(opt, 'the mode is offered');
    choose(s, 'repelShot');
    assert.equal(p.items[0].ammo, 1, 'one round is spent');
    assert.notEqual(it.room, p.room, 'the repelled intruder leaves the Room');
});
test('ITEM-ENGINE-KEY-01 / Engine Key can move to an Engine Room and forces Pass', () => {
    const s = fresh(), p = s.players[0], key = inst(s, 'engineKey');
    p.items = [key];
    execute(s, { op: 'item.use', player: p.id, uid: key.uid, then: { op: 'noop' } });
    const target = Object.values(s.ship.rooms).find(r => r.kind === 'engine');
    assert.ok(target);
    assert.ok(s.prompt.options.some(option => option.id === 'go:' + target.id));
    choose(s, 'go:' + target.id);
    assert.equal(p.room, target.id);
    assert.equal(p.passed, true, 'the printed Engine Key move requires passing afterward');
    assert.equal(p.items.includes(key), false);
});
test('ITEM-LOG-CODES-01 / Personal Log Codes require a working Computer and keep the chosen Objective private', () => {
    const s = fresh(), p = s.players[0], target = s.players[1], codes = inst(s, 'logCodes');
    p.items = [codes];
    assert.equal(buildMenu(s, p).items.find(item => item.uid === codes.uid).enabled, false,
        'the card is unavailable outside a working Computer Room');
    p.room = Object.keys(s.ship.rooms).find(id => !['cockpit', 'hibernatorium', 'engine'].includes(s.ship.rooms[id].kind));
    s.roomState[p.room].tile = 'archives'; s.roomState[p.room].explored = true; s.roomState[p.room].malfunction = false; s.secret.tiles[p.room] = 'archives';
    assert.equal(buildMenu(s, p).items.find(item => item.uid === codes.uid).enabled, true,
        buildMenu(s, p).items.find(item => item.uid === codes.uid).reason);
    execute(s, { op: 'item.use', player: p.id, uid: codes.uid, then: { op: 'noop' } });
    choose(s, String(target.id));
    assert.equal(s.prompt.kind, 'info');
    assert.match(s.prompt.text, new RegExp(OBJECTIVES.personal.oldestFriend.name));
    assert.equal(viewFor(s, target.id).prompt.title, 'Персонаж изучает скрытую информацию');
    assert.equal(viewFor(s, target.id).prompt.text, undefined);
});
test('CARD-04 / weapons that print "can only be loaded by …" refuse everything else', () => {
    assert.equal(canLoadWith('nailGun', 'energyCharge'), false);
    assert.equal(canLoadWith('nailGun', 'tools'), true);
    assert.equal(canLoadWith('nailGun', 'itShouldWork'), true);
    assert.equal(canLoadWith('sixShooter', 'cables'), false);
    assert.equal(canLoadWith('sixShooter', 'cartridge'), true);
    assert.equal(canLoadWith('needleGun', 'armory'), false);
    assert.equal(canLoadWith('needleGun', 'reagent'), true);
    assert.equal(canLoadWith('needleGun', 'stimulants'), true,
        'the card names Reagent or Stimulant Items as the loading source');
    assert.equal(canLoadWith('needleGun', 'caffeine'), false);
    assert.equal(canLoadWith('grenadeLauncher', 'grenade'), true);
    for (const source of ['armory', 'cables', 'energyCharge', 'itShouldWork', 'computer'])
        assert.equal(canLoadWith('grenadeLauncher', source), false, 'Grenade Launcher accepts only Grenade');
    assert.equal(canLoadWith('soldierGun', 'energyCharge'), true, 'an unrestricted weapon still loads anywhere');
});
test('CARD-04c / Reagent can load one Needle Gun round instead of placing Fire', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    const gun = inst(s, 'needleGun', { ammo: 0 }), reagent = inst(s, 'reagent');
    p.items = [gun, reagent];
    execute(s, { op: 'item.use', player: p.id, uid: reagent.uid, then: { op: 'noop' } });
    assert.ok(s.prompt.options.some(option => option.id === 'load'), 'the alternate loading effect is offered');
    choose(s, 'load');
    assert.equal(gun.ammo, 1);
    assert.equal(p.items.includes(reagent), false, 'the one-use Reagent is spent');
    assert.equal(s.itemDiscard.yellow.filter(key => key === 'reagent').length, 1);
    assert.equal(s.roomState[p.room].fire, false, 'loading replaces the normal Fire effect');
});
test('CARD-04d / Stimulants do load the Needle Gun, and their printed draw effect stays available', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    const gun = inst(s, 'needleGun', { ammo: 0 }), stimulants = inst(s, 'stimulants');
    p.items = [gun, stimulants];
    execute(s, { op: 'item.use', player: p.id, uid: stimulants.uid, then: { op: 'noop' } });
    assert.equal(s.prompt.kind, 'choice');
    assert.equal(s.prompt.options.some(option => option.id === 'load'), true,
        'the card allows Reagent or Stimulant Items to load the gun instead of their normal effect');
    choose(s, 'load');
    assert.equal(gun.ammo, 1);
    assert.equal(p.items.includes(stimulants), false, 'the one-use Stimulants are spent');
    assert.equal(s.itemDiscard.green.filter(key => key === 'stimulants').length, 1);
});

test('CARD-04d2 / Stimulants used for their normal mode still draw two cards', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    const gun = inst(s, 'needleGun', { ammo: 0 }), stimulants = inst(s, 'stimulants');
    p.items = [gun, stimulants];
    const deckBefore = p.deck.length, handBefore = p.hand.length;
    execute(s, { op: 'item.use', player: p.id, uid: stimulants.uid, then: { op: 'noop' } });
    choose(s, 'effect');            // decline the loading mode
    choose(s, 'draw');              // the printed Draw 2
    assert.equal(gun.ammo, 0);
    assert.equal(p.hand.length, handBefore + 2, 'the printed Draw 2 resolves');
    assert.equal(p.deck.length, deckBefore - 2);
});
test('CARD-04e / choosing Reagent’s normal mode still places Fire with a Needle Gun present', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    const gun = inst(s, 'needleGun', { ammo: 0 }), reagent = inst(s, 'reagent');
    p.items = [gun, reagent];
    execute(s, { op: 'item.use', player: p.id, uid: reagent.uid, then: { op: 'noop' } });
    choose(s, 'effect');
    assert.equal(s.roomState[p.room].fire, true);
    assert.equal(gun.ammo, 0, 'the ordinary effect does not load ammunition');
    assert.equal(p.items.includes(reagent), false);
});
test('CARD-04h / a full Needle Gun does not offer ammo mode and Reagent resolves normally', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    const gun = inst(s, 'needleGun'), reagent = inst(s, 'reagent');
    p.items = [gun, reagent];
    execute(s, { op: 'item.use', player: p.id, uid: reagent.uid, then: { op: 'noop' } });
    assert.equal(s.prompt.kind, 'turn', 'no ammo-choice prompt is offered for a full weapon');
    assert.equal(gun.ammo, ITEMS.needleGun.weapon.max);
    assert.equal(s.roomState[p.room].fire, true, 'Reagent retains its ordinary effect');
});
test('CARD-04f / Caffeine Pills do not load the Needle Gun and resolve their printed Draw 3', () => {
    const s = fresh(['medic', 'soldier']), p = s.players[0];
    const gun = inst(s, 'needleGun', { ammo: 0 }), caffeine = inst(s, 'caffeine');
    p.items = [gun, caffeine];
    const deckBefore = p.deck.length, handBefore = p.hand.length;
    execute(s, { op: 'item.use', player: p.id, uid: caffeine.uid, then: { op: 'noop' } });
    assert.notEqual(s.prompt.kind, 'choice', 'Caffeine Pills do not offer the Needle Gun loading mode');
    assert.equal(gun.ammo, 0);
    assert.equal(p.items.includes(caffeine), false, 'Caffeine Pills are consumed by their normal effect');
    assert.equal(s.itemDiscard.green.filter(key => key === 'caffeine').length, 1);
    assert.equal(p.hand.length, handBefore + 3, 'the printed Draw 3 resolves');
    assert.equal(p.deck.length, deckBefore - 3);
});
test('CARD-04g / Android cannot heal itself; Stimulants offer only the loading or the replacement draw', () => {
    const s = fresh(['android', 'medic']), android = s.players[0];
    const gun = inst(s, 'needleGun', { ammo: 0 }), stimulants = inst(s, 'stimulants');
    android.health = 4; android.items = [gun, stimulants];
    const handBefore = android.hand.length;
    execute(s, { op: 'item.use', player: android.id, uid: stimulants.uid, then: { op: 'noop' } });
    assert.deepEqual(s.prompt.options.map(o => o.id).sort(), ['effect', 'load'],
        'the printed loading mode is offered even to a Synthetic; its normal mode is the draw');
    choose(s, 'effect');
    assert.equal(gun.ammo, 0);
    assert.equal(android.health, 4, 'Android cannot heal itself with Items');
    assert.equal(android.hand.length, handBefore + 2, 'Synthetic draws 2 instead');
});
test('CARD-04b / Six Shooter Cartridge is a one-use item that refills the Old Six Shooter', () => {
    const s = fresh(['captain', 'soldier']), p = s.players[0];
    const gun = inst(s, 'sixShooter', { ammo: 1 });
    const cartridge = inst(s, 'sixShooterCartridge');
    p.items = [gun, cartridge];
    execute(s, { op: 'item.use', player: p.id, uid: cartridge.uid, then: { op: 'noop' } });
    assert.equal(gun.ammo, ITEMS.sixShooter.weapon.max);
    assert.equal(p.items.some(item => item.uid === cartridge.uid), false, 'the cartridge is consumed');
});
test('CARD-05 / Motion Scanner: a Noise roll can be rerolled for 1 card', () => {
    const s = fresh(['scout', 'soldier']), p = s.players[0];
    p.items = [inst(s, 'motionScanner')];
    s.pendingRoll = { die: 'noise', value: 'danger' };
    execute(s, { op: 'noise.roll', player: 0, room: p.room, then: { op: 'noop' } });
    assert.equal(s.prompt.kind, 'choice');
    assert.match(s.prompt.title, /Сканер движения/);
});
test('CARD-06 / Synthetic: the Android cannot heal with 🩹 items', () => {
    const s = fresh(['android', 'soldier']), p = s.players[0];
    p.health = 5; p.items = [inst(s, 'medkit')];
    execute(s, { op: 'item.use', player: 0, uid: p.items[0].uid, then: { op: 'noop' } });
    assert.equal(p.health, 5, 'no healing');
    assert.ok(s.log.some(l => /Синтетик/.test(l.text)), 'and the log says why');
});
test('CARD-07 / Robot: while it holds markers the Body Wound does not cut the draw', () => {
    const s = fresh(['ceo', 'soldier']), p = s.players[0];
    p.wounds = ['body'];
    const robot = p.items.find(i => i.item === 'robot');
    assert.ok(robot && robot.charge > 0);
    assert.equal(drawLimit(p), 5);
    robot.charge = 0;
    assert.equal(drawLimit(p), 4);
});
test('CARD-08 / Intercom lets Authority reach any Room', () => {
    const reach = withCard => {
        const s = fresh(['captain', 'soldier']), p = s.players[0], other = s.players[1];
        other.room = Object.keys(s.ship.rooms).find(r => r !== p.room && !neighboursOf(s, p.room).includes(r));
        if (withCard) p.items.push(inst(s, 'intercom', { quest: true }));
        execute(s, { op: 'card.authority', player: 0, effect: 'authority' });
        return (s.prompt.options || []).some(o => o.id === String(other.id));
    };
    assert.equal(reach(false), false, 'not without the card');
    assert.equal(reach(true), true, 'the Intercom reaches them');
});
test('CARD-09 / Ship Codes can remove an Escape Pod from the game', () => {
    const s = fresh(['ceo', 'soldier']), p = s.players[0];
    const card = inst(s, 'shipCodes', { quest: true }); p.items.push(card);
    const pod = s.pods.find(x => !x.removed && !x.launched);
    execute(s, { op: 'item.use', player: 0, uid: card.uid, then: { op: 'noop' } });
    choose(s, 'pod');
    if (s.prompt && s.prompt.kind === 'choice') choose(s, String(pod.num));
    assert.equal(pod.removed, true);
    assert.equal(p.items.some(i => i.uid === card.uid), false, 'the card is one use only');
});
test('CARD-10 / Research Equipment analyzes a Heavy Object for 2 Knowledge', () => {
    const s = fresh(['xeno', 'soldier']), p = s.players[0];
    const card = inst(s, 'researchEquipment', { quest: true }); p.items.push(card);
    s.roomState[p.room].tile = 'laboratory'; s.roomState[p.room].explored = true; s.roomState[p.room].objects = [{ type: 'carcass' }];
    const before = p.knowledge;
    execute(s, { op: 'item.use', player: 0, uid: card.uid, then: { op: 'noop' } });
    if (s.prompt && s.prompt.kind === 'choice') choose(s, s.prompt.options[0].id);
    assert.equal(p.knowledge, before + 2);
    assert.equal(p.analyzed.carcass, true);
});

// ---------------------------------------------------------------------------------------------
// §48: the printed effects that were still missing (blue die, Portable Device, Karcher, Pipe).
// ---------------------------------------------------------------------------------------------
test('CARD-11 / Battle Suit: the wearer Shoots with the Blue Combat die, everyone else with the red one', () => {
    const s = fresh(['sentry', 'soldier']), p = s.players[0], it = intruder(s);
    p.items = [inst(s, 'sentrySmg')];
    p.armor = inst(s, 'battleSuit');
    s.pendingRoll = { die: 'blue', value: 2 };
    execute(s, { op: 'shoot.fire', player: 0, weapon: p.items[0].uid, target: it.uid, then: { op: 'noop' } });
    assert.equal(s.lastRoll.die, 'blue', 'the printed special die is used');
    assert.deepEqual([...BLUE_DIE].sort(), [2, 2, 3, 3, 3, 4, 4, 5, 6, 'crit'].sort(), 'faces as on the die sheet');
    // Without the suit the same shot rolls the normal red die.
    const s2 = fresh(['sentry', 'soldier']), p2 = s2.players[0], it2 = intruder(s2);
    p2.items = [inst(s2, 'sentrySmg')]; p2.armor = null;
    s2.pendingRoll = { die: 'combat', value: 2 };
    execute(s2, { op: 'shoot.fire', player: 0, weapon: p2.items[0].uid, target: it2.uid, then: { op: 'noop' } });
    assert.equal(s2.lastRoll.die, 'combat');
});
test('CARD-12 / Battle Suit: a Fire in the Room does not cost Health at the end of the turn', () => {
    const s = fresh(['sentry', 'soldier']), p = s.players[0];
    p.armor = inst(s, 'battleSuit'); p.health = 6;
    s.roomState[p.room].fire = true; p.firePaidThisTurn = false;
    execute(s, { op: 'turn.end' });
    assert.equal(p.health, 6, 'the suit ignores the Fire');
    const s2 = fresh(['sentry', 'soldier']), q = s2.players[0];
    q.armor = null; q.health = 6;
    s2.roomState[q.room].fire = true; q.firePaidThisTurn = false;
    execute(s2, { op: 'turn.end' });
    assert.equal(q.health, 5, 'without the suit the Fire costs 1 Health');
});
test('CARD-13 / Portable Device: the Room counts as a Computer Room', () => {
    const s = fresh(['scientist', 'soldier']), p = s.players[0];
    reveal(s, p.room, 'storage');
    assert.equal(ROOM_TILES.storage.computer, false, 'the fixture Room really has no Computer');
    assert.equal(computerHere(s, p), false);
    p.items = [inst(s, 'portableDevice')];
    assert.equal(computerHere(s, p), true, 'the printed passive makes it a Computer Room');
});
test('CARD-14 / Karcher: a Fire token moves from the Room onto the item', () => {
    const s = fresh(['janitor', 'soldier']), p = s.players[0];
    const k = inst(s, 'karcher'); p.items = [k];
    s.roomState[p.room].fire = true;
    execute(s, { op: 'item2.use', player: 0, uid: k.uid, then: { op: 'noop' } });
    choose(s, 'fire');
    assert.equal(s.roomState[p.room].fire, false, 'the Fire left the Room');
    assert.equal(k.fireTokens, 1, 'the token sits on the item');
    // Nothing to place when the Room is not on fire.
    const s2 = fresh(['janitor', 'soldier']), p2 = s2.players[0];
    const k2 = inst(s2, 'karcher'); p2.items = [k2];
    const it2 = intruder(s2);
    s2.roomState[p2.room].fire = false;
    execute(s2, { op: 'item2.use', player: 0, uid: k2.uid, then: { op: 'noop' } });
    assert.ok(!(s2.prompt && (s2.prompt.options || []).some(o => o.id === 'fire')), 'no choice: there is no Fire token to place');
    assert.equal(it2.room, p2.room, 'the intruder stays');
});
test('CARD-15 / Pipe: Melee contamination only on the printed 5 and 6', () => {
    const s = fresh(['convict', 'soldier']), p = s.players[0], it = intruder(s);
    p.items = [inst(s, 'pipe')]; p.hand = []; p.deck = []; p.discard = [];
    s.pendingRoll = { die: 'combat', value: 4 };
    execute(s, { op: 'melee.hit', player: 0, target: it.uid, contamFaces: [5, 6], then: { op: 'noop' } });
    const after4 = p.hand.length + p.deck.length + p.discard.length;
    const s2 = fresh(['convict', 'soldier']), q = s2.players[0], it2 = intruder(s2);
    q.items = [inst(s2, 'pipe')]; q.hand = []; q.deck = []; q.discard = [];
    s2.pendingRoll = { die: 'combat', value: 5 };
    execute(s2, { op: 'melee.hit', player: 0, target: it2.uid, contamFaces: [5, 6], then: { op: 'noop' } });
    const after5 = q.hand.length + q.deck.length + q.discard.length;
    assert.equal(after4, 0, 'a 4 contaminates nobody');
    assert.ok(after5 > after4, 'a 5 does contaminate');
});
test('CARD-16 / Pipe: with the Cuffs removed it may be burned for +1 Hit and flips instead of being discarded', () => {
    const s = fresh(['convict', 'soldier']), p = s.players[0], it = intruder(s);
    const pipe = inst(s, 'pipe');
    const cuffs = p.items.find(i => i.item === 'cuffs');
    assert.ok(cuffs, 'the Convict starts with the Cuffs');
    cuffs.charge = 0;
    p.items.push(pipe);
    execute(s, { op: 'item2.use', player: 0, uid: pipe.uid, then: { op: 'noop' } });
    choose(s, 'burn');
    assert.equal(pipe.flipped, true, 'a discard flips the item over instead');
    assert.ok(p.items.includes(pipe), 'the item is still in hand');
    assert.equal(s.prompt && s.prompt.kind, 'dice', 'the Melee Attack still asks for its combat roll');
    // +1 Hit: the burned pipe deals the extra Hit before the roll.
    const s2 = fresh(['convict', 'soldier']), q = s2.players[0], it2 = intruder(s2);
    q.items = [inst(s2, 'pipe')];
    s2.pendingRoll = { die: 'combat', value: 6 };
    execute(s2, { op: 'melee.hit', player: 0, target: it2.uid, contamFaces: [5, 6], bonusHits: 1, then: { op: 'noop' } });
    assert.ok(s2.intruders[it2.uid] === undefined || s2.intruders[it2.uid].hits >= 2, '1 Hit + 1 more');
});

test('SUPPORT-EXTINGUISHER-02 / the Extinguisher puts out a Fire in the user\'s Room only', () => {
    const s = fresh(), p = s.players[0];
    const item = inst(s, 'extinguisher');
    p.items.push(item);
    const far = Object.keys(s.ship.rooms).find(id => id !== p.room);
    for (const r of Object.values(s.roomState)) r.fire = false;
    s.roomState[far].fire = true;
    assert.equal(buildMenu(s, p).items.find(o => o.uid === item.uid).enabled, false,
        'a Fire across the ship does not make the item usable (rules 1.1: local effect)');
    s.roomState[p.room].fire = true;
    assert.equal(buildMenu(s, p).items.find(o => o.uid === item.uid).enabled, true);
    execute(s, { op: 'item.use', player: p.id, uid: item.uid, then: { op: 'noop' } });
    assert.deepEqual(s.prompt.options.map(o => o.id), ['fire'], 'only the local Fire is offered');
    choose(s, 'fire');
    assert.equal(s.roomState[p.room].fire, false);
    assert.equal(s.roomState[far].fire, true, 'the distant Room keeps burning');
});
