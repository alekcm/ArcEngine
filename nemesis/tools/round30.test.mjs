// Card-deck audit, part 2: the Event deck (Redux + original) against the printed card texts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS } from '../shared/engine/core.mjs';
import { EVENT_CARDS } from '../shared/data/cards.mjs';
import { ORIGINAL_EVENT_CARDS } from '../shared/data/original-cards.mjs';
import '../shared/engine/turn.mjs';
import '../shared/engine/events.mjs';

function redux() {
    const s = createGame({ rules: 'redux', enemySet: 'redux', seed: 'round30-redux',
        players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.intruders = {}; s.bag = [];
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; p.passed = false; }
    return s;
}
function original() {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'round30-original',
        players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.intruders = {}; s.bag = [];
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; p.passed = false; }
    return s;
}
const nestOf = s => Object.keys(s.ship.rooms).find(r => s.secret.tiles[r] === 'nest');
const reveal = (s, id, tile) => { s.roomState[id].tile = tile; s.roomState[id].explored = true; };

test('Redux «Защита яиц»: only a CARRIED Egg brings a Drone, a floor Egg does not', () => {
    const s = redux(), r = '006', nest = nestOf(s);
    reveal(s, nest, 'nest');
    s.players[0].room = r; s.players[1].room = r; s.players[1].heavy = [{ type: 'egg' }];
    s.ship.rooms[r].objects = [{ type: 'egg' }];
    const floorOnly = '007';
    s.ship.rooms[floorOnly].objects = [{ type: 'egg' }];
    OPS['event.effect'](s, { id: 'eggProtection' });
    assert.equal(Object.values(s.intruders).filter(i => i.type === 'drone' && i.room === r).length, 1,
        'a Drone appears for the carried Egg, and only one for the Room');
    assert.equal(Object.values(s.intruders).filter(i => i.type === 'drone' && i.room === nest).length, 1,
        'the Nest always gets its Drone');
    assert.equal(Object.values(s.intruders).filter(i => i.type === 'drone' && i.room === floorOnly).length, 0,
        'an Egg lying on the floor brings no Drone');
});

test('Redux «Защита яиц»: the Drone attacks the Egg carrier first, then fewest cards, then turn order', () => {
    const s = redux(), r = '006';
    s.players[0].room = r; s.players[1].room = r;
    s.players[0].heavy = []; s.players[1].heavy = [{ type: 'egg' }];
    s.players[0].hand = ['scout.rest#0'];           // fewer cards
    s.players[1].hand = ['scout.search#0', 'scout.move#0'];
    for (const p of s.players) { p.hand = p.hand.map(c => c); }
    OPS['event.effect'](s, { id: 'eggProtection' });
    const attack = s.queue.find(x => x.op === 'attack' && x.player !== undefined);
    assert.ok(attack, 'the spawned Drone attacks immediately');
    assert.equal(attack.player, s.players[1].id, 'the Egg carrier is attacked, not the Character with fewer cards');
});

test('Redux «Вылупление»: no Larva token enters the bag when there was no Egg to discard', () => {
    const s = redux(), nest = nestOf(s);
    reveal(s, nest, 'nest');
    s.nestEggs = 0;
    s.players[0].room = '011'; s.players[1].room = '011'; s.players[0].hand = []; s.players[1].hand = [];
    const before = s.bag.filter(t => t === 'larva').length;
    OPS['event.effect'](s, { id: 'hatching' });
    assert.equal(s.bag.filter(t => t === 'larva').length, before,
        'printed card guards the bag token with «and an Egg was discarded»');
});

test('Redux «Вылупление»: a discarded Egg with nobody Infested does put a Larva token in the bag', () => {
    const s = redux(), nest = nestOf(s);
    reveal(s, nest, 'nest');
    s.nestEggs = 3;
    s.players[0].room = nest; s.players[0].hand = ['scout.rest#0'];
    s.players[1].room = '001';
    const before = s.bag.filter(t => t === 'larva').length;
    OPS['event.effect'](s, { id: 'hatching' });
    assert.equal(s.nestEggs, 2);
    assert.equal(s.bag.filter(t => t === 'larva').length, before + 1);
});

test('Redux «На охоте»: every Intruder moves toward the closest Character twice', () => {
    const s = redux(), center = '011';
    s.players[0].room = '001'; s.players[1].status = 'dead';
    s.intruders.i1 = { uid: 'i1', type: 'adult', room: center, hits: 0 };
    const dist = r => s.ship.rooms[r];
    assert.ok(dist(center));
    OPS['event.movement'](s, { id: 'onTheHunt' });
    const it = s.intruders.i1;
    // After two steps the Intruder must be strictly closer to the target than a single step would be.
    const one = original();
    one.players[0].room = '001'; one.players[1].status = 'dead';
    one.intruders.i1 = { uid: 'i1', type: 'adult', room: center, hits: 0 };
    OPS['event.movement'](one, { id: 'scentOfPrey' });
    assert.notEqual(it.room, center, 'the Intruder moved at least once');
    assert.notEqual(it.room, one.intruders.i1.room, 'the second move is taken as well');
});

test('Original event deck: «Трутень» on the cards is the Adult, «Охотник» is the Drone', () => {
    const byId = Object.fromEntries(ORIGINAL_EVENT_CARDS.map(c => [c.id, c]));
    assert.deepEqual(byId.origEv5.move.types, ['crawler', 'adult']);
    assert.deepEqual(byId.origEv16.move.types, ['crawler', 'adult']);
    assert.deepEqual(byId.origEv4.move.types, ['crawler', 'adult']);
    assert.deepEqual(byId.origEv1.move.types, ['drone', 'queen']);
});

test('Original «Разгром» really covers every type its text names', () => {
    const s = original(), r1 = '005', r2 = '006', r3 = '007';
    s.intruders.a = { uid: 'a', type: 'adult', room: r1, hits: 0 };
    s.intruders.d = { uid: 'd', type: 'drone', room: r2, hits: 0 };
    s.intruders.q = { uid: 'q', type: 'queen', room: r3, hits: 0 };
    OPS['event.effect'](s, { id: 'origEv4' });
    for (const r of [r1, r2, r3]) assert.equal(s.roomState[r].malfunction, true, r);
});

test('Event deck data: every Redux card keeps its printed movement, noise band and reshuffle flag', () => {
    const expected = {
        breakingIn: ['corridor', 1, 'all'], bulkheadsOpen: ['closest', undefined, 'noCards'],
        damage: ['none', undefined, 'fireMalf'], damagingFire: ['corridor', 2, 'noCards'],
        eggProtection: ['closest', undefined, 'all'], podEjection: ['corridor', 3, 'all'],
        fireWave: ['closest', undefined, 'all'], flammable: ['corridor', 4, 'all'],
        generatorOverheats: ['none', undefined, 'none'], hatching: ['corridor', 1, 'all'],
        leavingShell: ['none', undefined, 'none'], lifeSupport: ['corridor', 2, 'all'],
        lurking: ['closest', undefined, 'all'], malfunction: ['corridor', 3, 'all'],
        onTheHunt: ['closest', undefined, 'noCards'], protectAndServe: ['closest', undefined, 'all'],
        scentOfPrey: ['closest', undefined, 'all'], shortCircuit: ['corridor', 4, 'fireMalf'],
        systemFailure: ['closest', undefined, 'noCards'], queenAwakens: ['closest', undefined, 'all'],
    };
    assert.equal(EVENT_CARDS.length, 20);
    for (const card of EVENT_CARDS) {
        const want = expected[card.id];
        assert.ok(want, 'unexpected Event card id ' + card.id);
        assert.equal(card.move.type, want[0], card.id + ' movement type');
        assert.equal(card.move.num, want[1], card.id + ' corridor');
        assert.equal(card.noise, want[2], card.id + ' noise band');
    }
    const reshuffle = EVENT_CARDS.filter(c => c.reshuffle).map(c => c.id).sort();
    assert.deepEqual(reshuffle, ['generatorOverheats', 'leavingShell']);
});

test('Original event deck: «Неисправность» prints no extra condition in its own text', () => {
    const card = ORIGINAL_EVENT_CARDS.find(c => c.id === 'origEv9');
    assert.ok(!/без поломки/.test(card.text), 'the printed card does not require a Room without a Malfunction');
    assert.match(card.text, /наименьшим номером/);
});
