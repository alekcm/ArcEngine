import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ENEMY_SETS, enemySetsFor, enemySetName, enemySetAllowed, isReduxCarnomorphs, initialExpansionBag } from '../shared/dlc.mjs';
import { RX_CARNOMORPH_TOKENS, RX_CARNOMORPH_ATTACK_CARDS, RX_CARNOMORPH_EVENT_CARDS,
    RX_CARNOMORPH_MUTATIONS, RX_CARNOMORPH_BUTCHER_CARDS } from '../shared/data/carnomorphs-redux.mjs';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, findRoomsByTile, tileOf, placeFire, heavyCount, handSlots, run, room } from '../shared/engine/core.mjs';
import { moveIntrudersByCorridor } from '../shared/engine/intruders.mjs';
import { spawnCarnomorph, developCarnomorphBag, carnomorphAttackEffects, rxCarnomorphAttackEffects, mutationOptions, feedCarnomorphs, resolveCarnomorphEncounter } from '../shared/engine/carnomorphs.mjs';
import { viewFor } from '../shared/view.mjs';
import { roomOfKind, ROOM_TILES } from '../shared/ship.mjs';

const players = n => Array.from({ length: n }, (_, i) => ({ name: 'Игрок ' + (i + 1), charId: i ? 'scout' : 'soldier' }));
const game = (n = 2) => createGame({ enemySet: 'carnomorphsRedux', seed: 'redux-carnomorphs-test-' + n, players: players(n) });
const byId = cards => Object.fromEntries(cards.map(c => [c.id, c]));

test('RXSET-01 Redux Carnomorphs are a separate lobby choice with their own ruleset', () => {
    assert.equal(playableLobbyId('carnomorphsRedux'), true);
    assert.ok(enemySetsFor('redux').includes('carnomorphsRedux'));
    assert.ok(!enemySetsFor('redux').includes('carnomorphs'));
    assert.ok(enemySetsFor('original').includes('carnomorphs'));
    assert.ok(!enemySetsFor('original').includes('carnomorphsRedux'));
    assert.equal(enemySetAllowed('carnomorphs', 'original'), true);
    assert.equal(enemySetAllowed('carnomorphsRedux', 'original'), false);
    assert.equal(enemySetName('carnomorphs', 'redux'), 'Карноморфы Redux');
    assert.equal(ENEMY_SETS.carnomorphs.name, 'Карноморфы');

    const s = game();
    assert.equal(s.enemySet, 'carnomorphs');
    assert.equal(s.rules, 'redux');
    assert.equal(s.carnomorphRedux, true);
    assert.equal(isReduxCarnomorphs(s), true);
    assert.ok(s.secret.carnomorphAdaptations.fleshbeast, 'third adaptation belongs to the Redux Flesh Beast');
    assert.equal(s.secret.carnomorphAdaptations.breeder, undefined);
    assert.deepEqual(s.butcherPlayed, []);
    assert.equal(s.butcherDeck.length, RX_CARNOMORPH_BUTCHER_CARDS.length);

    const classic = createGame({ enemySet: 'carnomorphs', seed: 'classic-carnomorphs-test', players: players(1) });
    assert.equal(isReduxCarnomorphs(classic), false);
    assert.equal(classic.rules, 'original');
    assert.equal(classic.secret.carnomorphAdaptations.breeder !== undefined, true);
});
function playableLobbyId(id) { return ENEMY_SETS[id] && ENEMY_SETS[id].playable === true; }

test('RXSET-02 the Redux bag is random from the printed supply, with a reserve left aside', () => {
    const counts = Object.fromEntries(Object.entries(RX_CARNOMORPH_TOKENS).map(([type, values]) => [type, values.length]));
    const { bag, supply } = initialExpansionBag('carnomorphs', [0, 1, 2], { rng: { float: () => 0.42 } }, 'redux');
    // Printed «01 Setup»: 1 Blank, 3 Metagorgers + 1 per Character, exactly 1 Shambler, no Butcher.
    // The rulebook's own 4-Character example reads 1 Blank + 7 Metagorgers + 1 Shambler = 9 tokens.
    assert.equal(bag.filter(t => t === 'blank').length, 1);
    assert.equal(bag.filter(t => t.type === 'metagorger').length, 3 + 3);
    assert.equal(bag.filter(t => t.type === 'shambler').length, 1);
    assert.equal(bag.filter(t => typeof t === 'object' && t.type !== 'metagorger' && t.type !== 'shambler').length, 0);
    assert.equal(bag.length, 1 + 3 + 3 + 1);
    assert.equal(bag.length + supply.length, 1 + Object.values(counts).reduce((a, b) => a + b, 0));
    assert.equal(new Set([...bag.filter(t => t !== 'blank'), ...supply].map(t => t.id)).size, bag.length + supply.length - 1);
    assert.deepEqual(Object.keys(counts), ['metagorger', 'shambler', 'fleshbeast', 'butcher']);

    const s = game(3);
    assert.equal(s.attackDeck.length, RX_CARNOMORPH_ATTACK_CARDS.length);
    assert.equal(s.eventDeck.length, RX_CARNOMORPH_EVENT_CARDS.length);
    assert.deepEqual(s.mutationDeck.slice().sort(), Object.keys(RX_CARNOMORPH_MUTATIONS).sort());
});

test('RXSET-ARMOR-02 Tactical Armor reduces one point total across a multi-part Attack', () => {
    const s = game(), p = s.players[0]; p.health = 10; p.hand = [];
    p.armor = { uid: 'tactical-armor-combined', item: 'tacticalArmor' };
    s.carnomorphAdaptations = { revealed: 'tentacle' };
    const it = { uid: 'armor-combined-shambler', type: 'shambler', room: p.room, hits: 0 };
    s.intruders = { [it.uid]: it }; s.attackDeck = ['rxAtk-bash-0']; s.attackDiscard = [];
    s.prompt = null; s.resume = null; s.queue = [{ op: 'attack', player: p.id, intruder: it.uid, context: 'phase' }]; run(s);
    assert.equal(p.health, 8, '2 printed HP loss plus Tentacle’s 1 extra lose 2 after Tactical Armor reduces the Attack total by 1');
});

test('RXSET-ARMOR-01 Tactical Armor reduces Health loss from a Redux Carnomorph Attack', () => {
    const s = game(), p = s.players[0]; p.health = 10;
    p.hand = [];   // the dealt hand is random; a Reaction card would ask before the Attack resolves
    p.armor = { uid: 'tactical-armor', item: 'tacticalArmor' };
    const it = { uid: 'armor-test-shambler', type: 'shambler', room: p.room, hits: 0 };
    s.intruders = { [it.uid]: it }; s.attackDeck = ['rxAtk-bash-0']; s.attackDiscard = [];
    s.prompt = null; s.resume = null; s.queue = [{ op: 'attack', player: p.id, intruder: it.uid, context: 'phase' }]; run(s);
    assert.equal(p.health, 9, 'the printed -1 applies to the two Health lost to the Attack');
});
test('RXSET-02b token piles and attack deck match the component note of the Redux pack', () => {
    // «Количество карт в колоде.txt» of «Nemesis/dlc/Redux Карноморфы»: «<count>x<value>» per type.
    const hist = values => values.reduce((m, v) => ({ ...m, [v]: (m[v] || 0) + 1 }), {});
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.metagorger), { 1: 5, 2: 3 }, 'Метагоргер — 3x2, 5x1');
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.shambler), { 2: 4, 3: 5, 4: 3 }, 'Шамблер — 3x4, 5x3, 4x2');
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.fleshbeast), { 3: 3, 4: 5 }, 'Флешбист — 5x4, 3x3');
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.butcher), { 3: 3, 4: 5 }, 'Мясник — 3x3, 5x4');
    const copies = RX_CARNOMORPH_ATTACK_CARDS.reduce((m, c) => ({ ...m, [c.effect]: (m[c.effect] || 0) + 1 }), {});
    assert.deepEqual(copies, { bash: 2, bite: 4, devour: 2, miss: 1, regurgitate: 2, slash: 3, spawn: 2, whiplash: 4 });
    assert.equal(RX_CARNOMORPH_ATTACK_CARDS.length, 20);
});

test('RXSET-03 Redux Bag Development follows both printed faces of the board', () => {
    let seq = 0;
    const token = (type, value = 3) => ({ id: 'test-' + type + '-' + (++seq), type, value });
    const count = (s, type) => s.bag.filter(t => t && t.type === type).length;

    // BUTCHER UNAWAKENED (p. 5).
    const s = game();
    s.queue = []; s.bag = []; s.bagLast = {}; s.butcherAwake = false;
    const drawn = token('metagorger');
    developCarnomorphBag(s, drawn);
    assert.equal(s.carnomorphSupply.some(t => t.id === drawn.id), true, 'the drawn token returns to its pool');
    assert.equal(count(s, 'shambler'), 1, 'Metagorger → 1 Shambler token while the board is unawakened');
    s.bag = [];

    developCarnomorphBag(s, token('shambler'));
    assert.equal(count(s, 'fleshbeast'), 1, 'Shambler → 1 Fleshbeast token while the board is unawakened');
    s.bag = [];

    developCarnomorphBag(s, token('fleshbeast'));
    assert.equal(count(s, 'fleshbeast'), 1, 'Fleshbeast → 1 Fleshbeast token while the board is unawakened');
    s.bag = [];

    // BUTCHER AWAKENED (p. 6).
    s.butcherAwake = true;
    developCarnomorphBag(s, token('shambler'));
    assert.equal(count(s, 'butcher'), 1, 'Shambler → 1 Butcher token once the board is awakened');
    s.bag = [];
    developCarnomorphBag(s, token('fleshbeast'));
    assert.equal(count(s, 'butcher'), 1, 'Fleshbeast → 1 Butcher token once the board is awakened');
    s.bag = [];
    developCarnomorphBag(s, token('metagorger'));
    assert.equal(count(s, 'shambler'), 1, 'Metagorger stays a Shambler token on the awakened face too');
    s.bag = [];

    // Blank is the same on both faces: two random Shamblers, and the Blank goes back into the bag.
    developCarnomorphBag(s, 'blank');
    assert.equal(s.bag.filter(t => t === 'blank').length, 1);
    assert.equal(count(s, 'shambler'), 2);

    // A drawn Butcher token: alive and off the board → placed in the Hibernatorium, no Encounter.
    const drawnButcher = token('butcher', 4);
    const steps = developCarnomorphBag(s, drawnButcher);
    assert.deepEqual(steps, [], 'placement during Bag Development is not an Encounter');
    assert.equal(s.carnomorphSupply.some(t => t.id === drawnButcher.id), true);
    const butcher = Object.values(s.intruders).find(it => it.type === 'butcher');
    assert.ok(butcher);
    assert.equal(butcher.room, roomOfKind(s.ship, 'hibernatorium').id);
    assert.equal(s.bagLast.effect.includes('без столкновения'), true);

    // Same token while the Butcher is on the board → activate it instead of a second miniature.
    const again = developCarnomorphBag(s, token('butcher', 4));
    assert.deepEqual(again, [{ op: 'carnomorph.butcherActivate', intruder: butcher.uid }]);
    assert.equal(Object.values(s.intruders).filter(it => it.type === 'butcher').length, 1);

    // The Butcher dies: Shambler/Fleshbeast now feed a Fleshbeast token, and the drawn Butcher token
    // leaves the game instead of returning to its pool.
    s.carnomorphButcherDead = true;
    s.bag = [];
    developCarnomorphBag(s, token('shambler'));
    assert.equal(count(s, 'fleshbeast'), 1);
    assert.equal(count(s, 'butcher'), 0, 'no Butcher tokens once it is dead');
    const deadToken = token('butcher', 4);
    developCarnomorphBag(s, deadToken);
    assert.equal(s.carnomorphSupply.some(t => t.id === deadToken.id), false, 'the dead Butcher token is removed from the game');
    assert.equal(count(s, 'shambler'), 1, 'dead Butcher token → 1 random Shambler token');
});

test('RXSET-03b a Fleshbeast that evolves into the Butcher flips the board and seeds a Butcher token', () => {
    const s = game();
    s.queue = []; s.bag = []; s.butcherAwake = false;
    const p = s.players[0];
    const roomId = p.room;
    const beast = spawnCarnomorph(s, 'fleshbeast', roomId);
    room(s, roomId).objects.push({ type: 'carcass' });
    // Feeding only happens in Rooms without Characters: move everyone out of the test Room.
    for (const o of s.players) if (o.room === roomId) o.room = Object.keys(s.ship.rooms).find(id => id !== roomId);
    feedCarnomorphs(s);
    const evolved = Object.values(s.intruders).find(it => it.uid === beast.uid);
    assert.equal(evolved.type, 'butcher', 'Fleshbeast evolves into the Butcher');
    assert.equal(s.butcherAwake, true, 'the Bag Development board flips to BUTCHER AWAKENED');
    assert.equal(s.bag.filter(t => t && t.type === 'butcher').length, 1, 'a Butcher token goes into the bag');
});

test('RXSET-04 Redux attacks use printed target lines, not classic toughness cards', () => {
    const devour = byId(RX_CARNOMORPH_ATTACK_CARDS)['rxAtk-devour-0'];
    const shamblerFx = rxCarnomorphAttackEffects(devour, { type: 'shambler' });
    assert.deepEqual(shamblerFx, [{ op: 'rxDmg', n: 1 }, { op: 'rxHeal', n: 1 }]);
    const butcherFx = carnomorphAttackEffects(devour, { type: 'butcher' }, { wounds: [], health: 8 });
    assert.deepEqual(butcherFx, [{ op: 'rxDevourButcher' }, { op: 'rxHeal', all: true }]);
    assert.deepEqual(rxCarnomorphAttackEffects(devour, { type: 'metagorger' }), [{ op: 'rxMiss' }]);

    const s = game();
    s.queue = [];
    const p = s.players[0];
    p.health = 8;
    const butcher = spawnCarnomorph(s, 'butcher', p.room);
    s.butcherHits = 4;
    for (const e of butcherFx) {
        if (e.op === 'rxDmg') p.health -= e.n;
        if (e.op === 'rxDevourButcher') { /* healthy character only gains a wound */ }
        if (e.op === 'rxHeal' && e.all) s.butcherHits = 0;
    }
    assert.equal(s.butcherHits, 0, 'DEVOUR clears the attacking Butcher hit track');
    assert.ok(s.intruders[butcher.uid]);
});

test('RXSET-04b REGURGITATE removes one Butcher hit marker, DEVOUR clears the whole track', () => {
    const attack = (cardId) => {
        const s = game(), p = s.players[0];
        p.health = 10; p.hand = [];
        const it = { uid: 'butcher-' + cardId, type: 'butcher', room: p.room, hits: 0 };
        s.intruders = { [it.uid]: it }; s.butcherHits = 3;
        s.attackDeck = [cardId]; s.attackDiscard = [];
        s.queue = [{ op: 'attack', player: p.id, intruder: it.uid, context: 'phase' }];
        s.prompt = null; s.resume = null; run(s);
        return s;
    };
    // Printed on the Regurgitate card: the shared Fleshbeast/Butcher block also reads
    // «Remove 1 Hit marker from the attacking Butcher».
    assert.equal(attack('rxAtk-regurgitate-0').butcherHits, 2, 'regurgitate: exactly one marker');
    assert.equal(attack('rxAtk-devour-0').butcherHits, 0, 'devour: all markers');
});

test('RXSET-05 Butcher health uses the Redux Queen deck procedure', () => {
    const s = game();
    s.queue = [];
    const p = s.players[0];
    const butcher = spawnCarnomorph(s, 'butcher', p.room);
    s.butcherDeck = ['rxButcher-contam-1-0', 'rxButcher-draw2-0-0', 'rxButcher-contam-2-0'];
    s.butcherPlayed = [];
    s.butcherHits = 6;
    OPS['butcher.card'](s, { player: p.id });
    assert.deepEqual(s.butcherPlayed, ['rxButcher-contam-1-0']);
    assert.equal(s.butcherDeck.length, 1, 'the drawn card discards one additional card unseen');
    assert.equal(s.butcherHits, 0, 'the hit track resets after a health card');
    assert.equal(s.intruders[butcher.uid] !== undefined, true);

    OPS['butcher.card'](s, { player: p.id });
    OPS['butcher.card'](s, { player: p.id });
    assert.equal(s.butcherDead, true);
    assert.equal(s.carnomorphButcherDead, true);
    assert.equal(s.intruders[butcher.uid], undefined, 'the last card removes the miniature');
});

test('RXSET-06 event effects and public view use the Redux Carnomorph data', () => {
    const s = game();
    s.queue = [];
    const p = s.players[0];
    s.roomState[p.room].objects = [{ type: 'carcass' }];
    const before = p.discard.filter(c => c.startsWith('contam#')).length;
    OPS['carnomorph.eventEffect'](s, { id: 'rxEvent10' });  // Marked Prey
    assert.equal(p.discard.filter(c => c.startsWith('contam#')).length, before + 1);

    s.queue = [];
    for (const o of s.players) o.hand = [];
    OPS['carnomorph.eventEffect'](s, { id: 'rxEvent2' });   // Ammunition Meltdown
    assert.ok(s.queue.some(step => step.op === 'encounter' && step.player === p.id),
        'a character without Action cards resolves an Encounter, not an automatic attack');

    const view = viewFor(s, 0);
    assert.equal(view.carnomorphRedux, true);
    assert.ok(view.decks.butcher > 0);
    assert.equal('secret' in view, false, 'the private state is never copied into the view');
});

test('RXSET-08 printed Redux event effects use malfunctions, fire spread and the right tokens', () => {
    const s = game();
    s.queue = [];
    const p = s.players[0];
    for (const [id, tile] of Object.entries(s.secret.tiles)) if (s.roomState[id]) s.roomState[id].tile = tile;

    // Airlock Glitch: a malfunction in the highest-numbered three-yellow room starts the
    // procedure there; the token is resolved at the end of the Player Phase.
    const yellow = findRoomsByTile(s, 'engineRoom')[0] || findRoomsByTile(s, 'fireControl')[0];
    s.roomState[yellow].malfunction = true;
    OPS['carnomorph.eventEffect'](s, { id: 'rxEvent1' });
    assert.equal(s.roomState[yellow].malfunction, false);
    assert.equal(s.roomState[yellow].airlock, true);

    // Chemical Fire: the malfunction replaces the fire in the highest-numbered burning room.
    s.queue = [];
    const burning = findRoomsByTile(s, 'storage')[0] || Object.keys(s.ship.rooms)[0];
    placeFire(s, burning);
    OPS['carnomorph.eventEffect'](s, { id: 'rxEvent5' });
    assert.equal(s.roomState[burning].fire, false);
    assert.equal(s.roomState[burning].malfunction, true);

    // Damaging Fire: each room that burned gets a malfunction before fire spreads.
    s.queue = [];
    const burning2 = findRoomsByTile(s, 'armory')[0] || Object.keys(s.ship.rooms)[1];
    placeFire(s, burning2);
    OPS['carnomorph.eventEffect'](s, { id: 'rxEvent6' });
    assert.equal(s.roomState[burning2].malfunction, true);

    // Ejected Pod 4: both evac sections get malfunctions, never fire.
    s.queue = [];
    const pod4 = s.pods.find(x => x.num === 4);
    if (pod4) pod4.removed = true;
    for (const t of ['evacA', 'evacB']) for (const id of findRoomsByTile(s, t)) s.roomState[id].fire = false;
    OPS['carnomorph.eventEffect'](s, { id: 'rxEvent7' });
    for (const t of ['evacA', 'evacB']) for (const id of findRoomsByTile(s, t)) {
        assert.equal(s.roomState[id].malfunction, true, t);
        assert.equal(s.roomState[id].fire, false, t);
    }

    // Structural Weakness targets characters, not fire.
    s.queue = [];
    const empty = Object.keys(s.ship.rooms).find(id => id !== p.room && !s.players.some(x => x.room === id)
        && tileOf(s, id) !== 'nest' && tileOf(s, id) !== 'contaminated');
    if (empty) {
        s.roomState[empty].malfunction = false;
        placeFire(s, empty);
        OPS['carnomorph.eventEffect'](s, { id: 'rxEvent19' });
        assert.equal(s.roomState[empty].malfunction, false, 'an empty burning room is not targeted');
    }

    // System Failure places malfunctions, not fire, in three-red-icon rooms.
    s.queue = [];
    const red3 = Object.keys(s.ship.rooms).find(id => {
        const tile = tileOf(s, id);
        return tile && ROOM_TILES[tile] && ROOM_TILES[tile].items.filter(x => x === 'red').length === 3;
    });
    if (red3) {
        s.roomState[red3].malfunction = false;
        const fires = Object.values(s.roomState).filter(x => x.fire).length;
        OPS['carnomorph.eventEffect'](s, { id: 'rxEvent20' });
        assert.equal(s.roomState[red3].malfunction, true);
        assert.equal(Object.values(s.roomState).filter(x => x.fire).length, fires);
    }
});

test('RXSET-09 Redux mutation passives and card choices use the Redux half of the data', () => {
    const s = game();
    const p = s.players[0];
    p.mutationRedux = true;

    const options = mutationOptions(['gastric'], s);
    assert.equal(options[0].art, 'carnomorph/mutation/gastric');   // the game's own mutation art, not the old Redux scan
    assert.equal(options[0].clean, undefined, 'Redux cards have no clean/infected halves');
    assert.equal(options[0].infected, RX_CARNOMORPH_MUTATIONS.gastric.infected);

    p.mutationCard = 'gastric';
    const base = heavyCount(p);
    p.heavy = [{ type: 'carcass' }];
    assert.equal(heavyCount(p), base, 'Gastric carries one Carcass without a hand slot');
    assert.equal(handSlots(s, p).filter(x => x.kind === 'object').length, 0);

    p.mutationCard = 'scream';
    s.queue = [];
    const exit = s.ship.rooms[p.room].exits.find(e => !s.players.some(x => x.room === e.to));
    if (exit) {
        const it = spawnCarnomorph(s, 'shambler', exit.to);
        for (const c of s.ship.rooms[p.room].exits) if (s.ship.corridors[c.corridor]) s.ship.corridors[c.corridor].noise = false;
        OPS['noise.roll'](s, { player: p.id, room: p.room, forced: 'danger' });
        assert.equal(it.room, exit.to, 'Scream keeps Danger from moving Carnomorphs into your room');
    }
});

test('RXSET-10 Escape Master resolves a drawn card and still suffers the fleeing attack', () => {
    const s = game();
    const p = s.players[0];
    p.mutationCard = 'escapeMaster'; p.mutationRedux = true;
    p.hand = []; p.discard = [];
    p.deck = ['soldier.rest#0', 'soldier.demolition#0'];
    const it = spawnCarnomorph(s, 'shambler', p.room);
    s.carnomorphAdaptations = { shambler: null, fleshbeast: null, butcher: null };
    s.secret.carnomorphAdaptations = { shambler: null, fleshbeast: null, butcher: null };
    s.queue = []; s.prompt = null; s.resume = null;
    delete s.pendingFleeAttacks;
    const hp = p.health;

    OPS['attack'](s, { intruder: it.uid, player: p.id, context: 'escape', moving: true,
        dest: s.ship.rooms[p.room].exits[0].to, cardId: 'rxAtk-slash-0' });
    assert.equal(s.prompt.kind, 'cards');
    assert.equal(s.prompt.secret, true, 'the two drawn cards stay hidden from the table');
    assert.equal(s.prompt.title, 'Мастер побега: выберите карту действия, которую разыграете вместо атаки');
    assert.deepEqual(s.prompt.cards.slice().sort(), ['soldier.demolition#0', 'soldier.rest#0']);
    assert.equal(p.hand.length, 0, 'both drawn cards are discarded after the choice');
    assert.equal(s.pendingFleeAttacks.length, 1);

    const resume = s.resume;
    s.prompt = null; s.resume = null;
    OPS[resume.op](s, { ...resume, answer: ['soldier.rest#0'] });
    // Card effects hand control back to turn.choose; drain the small reaction queue directly.
    for (let i = 0; i < 20 && s.queue.length && !s.prompt; i++) {
        const step = s.queue.shift();
        OPS[step.op](s, step);
    }
    assert.equal(s.pendingFleeAttacks.length, 0, 'the parked attack is replayed, not lost');
    assert.equal(p.health, hp - 1, 'the original attack still lands after the drawn card');
    assert.ok(p.discard.some(c => c.startsWith('contam#')), 'Slash still contaminates');
});

test('Escape Master hides its draw and only offers non-Contamination cards to play', () => {
    const ordinary = game(), ordinaryPlayer = ordinary.players[0];
    ordinaryPlayer.mutationCard = null;
    ordinaryPlayer.hand = []; ordinaryPlayer.discard = []; ordinaryPlayer.deck = ['soldier.rest#0'];
    const ordinaryTarget = spawnCarnomorph(ordinary, 'shambler', ordinaryPlayer.room);
    ordinary.queue = []; ordinary.prompt = null; ordinary.resume = null;
    OPS['attack'](ordinary, { intruder: ordinaryTarget.uid, player: ordinaryPlayer.id,
        context: 'escape', moving: true, cardId: 'rxAtk-slash-0' });
    assert.notEqual(ordinary.prompt?.kind, 'cards', 'moving alone does not activate Escape Master');
    assert.deepEqual(ordinaryPlayer.deck, ['soldier.rest#0']);

    const s = game(), p = s.players[0];
    p.mutationCard = 'escapeMaster'; p.mutationRedux = true;
    p.hand = []; p.discard = [];
    p.deck = ['contam#escape', 'soldier.rest#0'];
    s.secret.contamInfected['contam#escape'] = false;
    const it = spawnCarnomorph(s, 'shambler', p.room);
    s.queue = []; s.prompt = null; s.resume = null; s.pendingFleeAttacks = [];
    const logStart = s.log.length;

    OPS['attack'](s, { intruder: it.uid, player: p.id, context: 'escape', moving: true,
        dest: s.ship.rooms[p.room].exits[0].to, cardId: 'rxAtk-slash-0' });

    assert.equal(s.prompt.kind, 'cards');
    assert.equal(s.prompt.secret, true);
    assert.deepEqual(s.prompt.cards, ['soldier.rest#0']);
    assert.deepEqual(p.discard, ['contam#escape', 'soldier.rest#0']);
    assert.ok(!s.log.slice(logStart).some(entry => /берёт 2 карт/.test(entry.text)),
        'the private Escape Master draw does not reveal a public draw message');
});

test('Escape Master skips non-moving and already-replayed attacks, and auto-resumes if it draws no Action cards', () => {
    for (const { moving, escapeMasterOffered } of [
        { moving: false, escapeMasterOffered: false },
        { moving: true, escapeMasterOffered: true },
    ]) {
        const s = game(), p = s.players[0];
        p.mutationCard = 'escapeMaster'; p.mutationRedux = true;
        p.hand = []; p.discard = []; p.deck = ['soldier.rest#0'];
        const it = spawnCarnomorph(s, 'shambler', p.room);
        s.queue = []; s.prompt = null; s.resume = null; s.pendingFleeAttacks = [];
        OPS['attack'](s, { intruder: it.uid, player: p.id, context: 'escape', moving,
            escapeMasterOffered, cardId: 'rxAtk-slash-0' });
        assert.notEqual(s.prompt?.kind, 'cards');
        assert.deepEqual(p.deck, ['soldier.rest#0']);
    }

    const s = game(), p = s.players[0];
    p.mutationCard = 'escapeMaster'; p.mutationRedux = true;
    p.hand = []; p.discard = []; p.deck = ['contam#em1', 'contam#em2'];
    s.secret.contamInfected.em1 = false;
    s.secret.contamInfected.em2 = false;
    const it = spawnCarnomorph(s, 'shambler', p.room);
    s.queue = []; s.prompt = null; s.resume = null; s.pendingFleeAttacks = [];
    OPS['attack'](s, { intruder: it.uid, player: p.id, context: 'escape', moving: true,
        dest: s.ship.rooms[p.room].exits[0].to, cardId: 'rxAtk-slash-0' });
    assert.equal(s.prompt, null, 'two Contamination cards do not create an impossible choice');
    assert.equal(s.queue[0].escapeMasterOffered, true, 'the attack resumes instead of offering Escape Master again');
    assert.deepEqual(s.pendingFleeAttacks, []);
});

test('RXSET-11 Redux fire destroys a Metagorger and only wounds larger Carnomorphs', () => {
    const s = game();
    s.queue = [];
    const roomId = s.players[0].room;
    const metagorger = spawnCarnomorph(s, 'metagorger', roomId);
    const shambler = spawnCarnomorph(s, 'shambler', roomId);
    s.roomState[roomId].fire = true;
    OPS['carnomorph.phaseFire'](s);
    assert.equal(s.intruders[metagorger.uid], undefined, 'Metagorger is the Larva slot and dies on fire');
    assert.equal(s.intruders[shambler.uid].hits, 1, 'a Shambler only takes a Hit');
});

test('RXSET-12 a Blank encounter adds two Shambler tokens and returns the Blank', () => {
    const s = game();
    s.queue = [];
    const p = s.players[0];
    s.bag = [];
    s.bagLast = {};
    OPS['carnomorph.encounter'](s, { room: p.room, player: p.id, token: 'blank' });
    assert.equal(s.bag.filter(t => t === 'blank').length, 1);
    assert.equal(s.bag.filter(t => t && t.type === 'shambler').length, 2);
});

test('RXSET-13 Gastronomic Revolution may remove a wound and heal at once', () => {
    const s = game();
    const p = s.players[0];
    p.wounds = ['body'];
    p.health = 4;
    OPS['rx.gastricHeal'](s, { player: p.id, answer: 'both:body', then: { op: 'noop' } });
    assert.deepEqual(p.wounds, []);
    assert.equal(p.health, 7);
});

test('RXSET-14 Sharpened Senses is offered only for movement noise rolls', () => {
    const s = game();
    const p = s.players[0];
    p.mutationCard = 'sharpenedSenses'; p.mutationRedux = true;
    p.hand = ['contam#test'];
    s.secret.contamInfected['contam#test'] = false;
    s.queue = []; s.prompt = null; s.resume = null;

    OPS['noise.roll'](s, { player: p.id, room: p.room, forced: 3 });
    assert.equal(s.prompt, null, 'an Event noise roll does not trigger the movement mutation');

    OPS['noise.roll'](s, { player: p.id, room: p.room, forced: 3, source: 'movement' });
    assert.equal(s.resume && s.resume.op, 'mutation.offerSenses');
});

test('RXSET-07 every Redux card has a stable id and extracted illustration', () => {
    const art = path => existsSync(fileURLToPath(new URL('../client/art/' + path, import.meta.url)));
    const attacks = byId(RX_CARNOMORPH_ATTACK_CARDS);
    for (const c of Object.values(attacks)) {
        assert.equal(art('carnomorph/redux/attack/' + c.effect + '.jpg'), true, c.id);
    }
    for (const c of RX_CARNOMORPH_EVENT_CARDS) assert.equal(art('carnomorph/redux/event/' + c.id + '.jpg'), true, c.id);
    for (const id of Object.keys(RX_CARNOMORPH_MUTATIONS)) assert.equal(art('carnomorph/redux/mutation/' + id + '.jpg'), true, id);
    assert.equal(art('carnomorph/redux/butcher.jpg'), true);
    assert.equal(Object.keys(attacks).length, 20);
    assert.ok(attacks['rxAtk-spawn-0'].lines.fleshbeast.text.includes('метагоргера'));
    assert.ok(RX_CARNOMORPH_BUTCHER_CARDS.some(c => c.effect === 'contam' && c.extra === 1),
        'the printed one-card Contamination face is in the Butcher deck');
    assert.equal(RX_CARNOMORPH_BUTCHER_CARDS.length, 12);
});

test('RXSET-EVENT-SHEET the 20 Redux Event cards follow the printed sheet row by row', () => {
    // Read off `CarnoEventDeck.png` (4 rows x 5 cards, left to right, top to bottom):
    // movement band of every card and its finish policy.
    const sheet = [
        ['airlockGlitch', 'corridor', 1], ['ammoMeltdown', 'corridor', 2], ['beastOnProwl', 'closest'],
        ['bulkheadsOpen', 'closest'], ['chemicalFire', 'corridor', 2],
        ['damagingFire', 'closest'], ['podEjection', 'corridor', 3], ['generatorOverheats', 'none'],
        ['malfunction', 'corridor', 4], ['markedPrey', 'corridor', 1],
        ['quarantine', 'closest'], ['rampantMutation', 'none'], ['rampantMutationB', 'none'],
        ['reawakening', 'corridor', 4], ['reawakeningB', 'closest'],
        ['scavengingBiomatter', 'closest'], ['shortCircuit', 'closest'], ['stalking', 'closestTwice'],
        ['structuralWeakness', 'corridor', 3], ['systemFailure', 'closest'],
    ];
    assert.equal(RX_CARNOMORPH_EVENT_CARDS.length, 20);
    RX_CARNOMORPH_EVENT_CARDS.forEach((card, i) => {
        const [effect, type, num] = sheet[i];
        assert.equal(card.effect, effect, 'card ' + (i + 1) + ' effect');
        assert.equal(card.move.type, type, card.effect + ': movement band');
        if (num !== undefined) assert.equal(card.move.num, num, card.effect + ': corridor number');
    });
});

test('RXSET-30 the Redux Mutation Action discards a Contamination without scanning it', () => {
    const s = game(), p = s.players[0];
    s.phase = 'player'; s.current = p.id; s.actionsLeft = 2;
    p.mutationCard = 'regenerativeTissue'; p.mutationRedux = true; p.mutationMarkers = 0;
    p.health = 3; p.hand = ['contam#rx11']; p.deck = []; p.discard = [];
    // Even an «ЗАРАЖЁН» card is never scanned, so the result cannot matter.
    s.secret.contamInfected['contam#rx11'] = true;
    s.queue = [{ op: 'mutation.start', player: p.id, then: { op: 'noop' } }];
    s.prompt = null; s.resume = null; run(s);
    assert.notEqual(s.prompt && s.prompt.kind, 'cards', 'no scan prompt: the Redux Action resolves the printed ACTIVE half');
    assert.equal(p.mutationMarkers, 1, 'one Mutation point is gained');
    assert.equal(p.discard.includes('contam#rx11'), true, 'the card is discarded, not removed from the deck');
    assert.equal((p.removedCards || []).includes('contam#rx11'), false);
    assert.equal(p.health, 5, 'the ACTIVE half of «Регенеративная ткань» restores 2');
    assert.equal(p.mutationMarkers, 1, 'the discard is not a scan, so no extra point appears');
});

test('RXSET-30b a Redux mutation card is revealed as soon as it is gained', () => {
    const s = game(), p = s.players[0];
    p.mutationCard = null; p.mutationRevealed = false;
    s.mutationDeck = ['claw', 'scream'];
    s.queue = [{ op: 'carnomorph.gainCard', player: p.id }];
    s.prompt = null; s.resume = null; run(s);
    if (s.prompt) {
        const resume = s.resume; s.prompt = null; s.resume = null;
        OPS[resume.op](s, { ...resume, answer: resume.cards[0] });
    }
    assert.ok(p.mutationCard);
    assert.equal(p.mutationRevealed, true, '«Reveal the chosen card immediately»');
});

test('RXSET-31 Sharpened Senses is a free passive: roll twice, keep one result', () => {
    const s = game(), p = s.players[0];
    p.mutationCard = 'sharpenedSenses'; p.mutationRedux = true; p.mutationMarkers = 0;
    p.hand = [];                                   // no Contamination: the passive costs nothing
    s.prompt = null; s.resume = null; s.queue = [];
    const noise = { op: 'noise.roll', player: p.id, room: p.room, source: 'movement', mutationOffered: true };
    OPS['mutation.offerSenses'](s, { op: 'mutation.offerSenses', player: p.id, trigger: 'sharpenedSenses',
        first: 2, noise, answer: 'yes' });
    assert.equal(s.prompt.kind, 'choice');
    assert.equal(s.prompt.options.length, 2, 'exactly the two rolled results are offered');
    const resume = s.resume; s.prompt = null; s.resume = null;
    OPS[resume.op](s, { ...resume, answer: s.prompt ? s.prompt.options[0].id : resume.noise ? '2' : '2' });
    assert.equal(p.mutationMarkers, 0, 'a passive never grants a Mutation point');
    assert.equal(p.discard.length, 0, 'no Contamination is spent');
});

test('RXSET-32 Contortionist walks through Closed Doors and leaves them closed', () => {
    const s = game(), p = s.players[0];
    const exit = s.ship.rooms[p.room].exits[0];
    const corridor = s.ship.corridors[exit.corridor];
    corridor.door = 'closed';
    // Without the mutation the closed corridor is not even offered.
    OPS['move.start'](s, { op: 'move.start', player: p.id, then: { op: 'noop' } });
    assert.ok(!s.prompt || !(s.prompt.rooms || []).includes(exit.to), 'a closed door blocks an ordinary Move');
    // Printed PASSIVE: «You can move through Closed Doors.»
    p.mutationCard = 'contortionist'; p.mutationRedux = true;
    s.prompt = null; s.resume = null;
    OPS['move.start'](s, { op: 'move.start', player: p.id, then: { op: 'noop' } });
    assert.equal(s.prompt.kind, 'room');
    assert.ok(s.prompt.rooms.includes(exit.to), 'Contortionist may pass');
    s.prompt = null; s.resume = null;
    OPS['move.go'](s, { op: 'move.go', player: p.id, dest: exit.to, preserveDoor: true, noNoise: true, then: { op: 'noop' } });
    assert.equal(p.room, exit.to);
    assert.equal(corridor.door, 'closed', 'the door itself is not opened');
});

test('RXSET-33 Redux Fleshbeasts stay out of Technical Corridors without feeding the bag', () => {
    const s = game();
    const roomId = Object.keys(s.ship.rooms).find(id => s.ship.rooms[id].tech && (s.ship.rooms[id].techNums || []).length);
    assert.ok(roomId, 'the ship has a Technical Corridor entry');
    const num = s.ship.rooms[roomId].techNums[0];
    s.ship.rooms[roomId].exits = [];                    // no ordinary exit with this number
    const beast = spawnCarnomorph(s, 'fleshbeast', roomId);
    const supplyBefore = s.carnomorphSupply.length, bagBefore = s.bag.length;
    moveIntrudersByCorridor(s, num);
    assert.ok(s.intruders[beast.uid], 'the Fleshbeast is not removed from the board');
    assert.equal(s.intruders[beast.uid].room, roomId, 'blocked movement keeps it in its Room');
    assert.equal(s.carnomorphSupply.length, supplyBefore, 'blocked movement adds no token to the bag');
    assert.equal(s.bag.length, bagBefore);
});

test('RXSET-34 a drawn Butcher token activates an existing Butcher, and a dead one is replaced by a Shambler', () => {
    const s = game(); s.queue = []; s.bagLast = {};
    const p = s.players[0];
    const farRoom = Object.keys(s.ship.rooms).find(id => id !== p.room);
    const butcher = spawnCarnomorph(s, 'butcher', farRoom);
    resolveCarnomorphEncounter(s, { op: 'carnomorph.encounter', room: p.room, token: { id: 'rx-butcher-enc', type: 'butcher', value: 4 } });
    assert.equal(Object.values(s.intruders).filter(it => it.type === 'butcher').length, 1, 'never a second miniature');
    assert.equal(s.queue.some(st => st.op === 'carnomorph.butcherActivate' && st.intruder === butcher.uid), true);

    const dead = game(); dead.queue = []; dead.bagLast = {};
    dead.carnomorphButcherDead = true;
    const q = dead.players[0];
    const count = () => Object.values(dead.intruders).filter(it => it.type === 'shambler').length;
    const before = count();
    resolveCarnomorphEncounter(dead, { op: 'carnomorph.encounter', room: q.room, token: { id: 'rx-butcher-dead', type: 'butcher', value: 4 } });
    assert.equal(count(), before + 1, 'a Shambler is placed instead');
    assert.equal(dead.carnomorphSupply.some(t => t.id === 'rx-butcher-dead'), false, 'the token leaves the game');
});

test('MUT-ART every Redux Mutation card shows a picture of the game art that exists on disk', async () => {
    // The lobby and the final-test choice both read the same table: each Redux card has a picture in the
    // original mutation art folder (the game's own art), never the old Redux scans.
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { RX_MUTATION_ART } = await import('../shared/data/carnomorphs-redux.mjs');
    const { mutationOptions } = await import('../shared/engine/carnomorphs.mjs');
    const ids = Object.keys(RX_CARNOMORPH_MUTATIONS);
    assert.deepEqual(Object.keys(RX_MUTATION_ART).sort(), ids.sort(), 'a picture for every Redux card');
    const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'client', 'art');
    for (const id of ids) {
        assert.ok(fs.existsSync(path.join(root, 'carnomorph', 'mutation', RX_MUTATION_ART[id] + '.jpg')), id + ' has a picture on disk');
    }
    const st = { carnomorphRedux: true };
    for (const o of mutationOptions(ids, st)) {
        assert.ok(o.art.startsWith('carnomorph/mutation/'), o.id + ' uses the game art folder');
        assert.ok(fs.existsSync(path.join(root, o.art + '.jpg')), o.id + ' option picture exists');
    }
});
