// Card-deck audit, part 3: rules the decks lean on — Malfunction placement (19.3) and prompts that
// must never open with zero options.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, ask, roomCanMalfunction, placeMalfunction, run } from '../shared/engine/core.mjs';
import { roomActionAvailable } from '../shared/engine/rooms.mjs';
import { ROOM_TILES } from '../shared/ship.mjs';
import '../shared/engine/turn.mjs';
import '../shared/engine/events.mjs';
import '../shared/engine/items.mjs';

function game(rules = 'redux') {
    const s = createGame({ rules, enemySet: 'redux', seed: 'round31-' + rules,
        players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.intruders = {}; s.bag = [];
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; p.passed = false; s.roomState[p.room].explored = true; }
    return s;
}
const roomWithTile = (s, tile) => Object.keys(s.ship.rooms).find(r => s.secret.tiles[r] === tile);
const reveal = (s, id) => { s.roomState[id].tile = s.secret.tiles[id]; s.roomState[id].explored = true; };

test('19.3: the Nest cannot be broken, in either edition, even though it has a Room Action', () => {
    // The Hive is named by the book (original p. 17: «не может быть выложен в Улей») and the Redux
    // Nest sheet says the same, so 19.3's «Rooms that cannot malfunction» covers it. Having a Room
    // Action is not the criterion.
    for (const rules of ['original', 'redux']) {
        const s = game(rules), nest = roomWithTile(s, 'nest');
        reveal(s, nest);
        assert.equal(roomCanMalfunction(s, nest), false, rules + ': the Nest cannot malfunction');
        const before = s.malfLeft;
        placeMalfunction(s, nest, 'тест');
        assert.equal(s.roomState[nest].malfunction, false);
        assert.equal(s.malfLeft, before, 'no marker is spent on the Nest');
        const p = s.players[0]; p.room = nest;
        assert.equal(roomActionAvailable(s, p).ok, true, 'an unbroken Nest keeps its Room Action');
    }
});

test('19.3: the Contaminated Room cannot malfunction, and both «Неисправность» cards skip it', () => {
    const s = game(), bad = roomWithTile(s, 'contaminated');
    assert.equal(roomCanMalfunction(s, bad), false);
    const before = s.malfLeft;
    placeMalfunction(s, bad, 'тест');
    assert.equal(s.roomState[bad].malfunction, false);
    assert.equal(s.malfLeft, before, 'no marker is spent on a Room that cannot malfunction');
});

test('«Поломка» and «Неисправность» pick the lowest-numbered Room that can actually malfunction', () => {
    for (const [rules, id] of [['redux', 'malfunction'], ['original', 'origEv9']]) {
        const s = game(rules);
        const ids = Object.keys(s.ship.rooms).sort();
        // A Contaminated Room (no Room Action) is the lowest free Room on the board.
        const bad = ids[2];
        s.secret.tiles[bad] = 'contaminated';
        s.roomState[bad].tile = null; s.roomState[bad].explored = false;
        // Everything below `bad` already carries a marker, so `bad` is the lowest free Room.
        for (const r of ids) if (r < bad) { s.roomState[r].malfunction = true; }
        s.malfLeft = 8;
        OPS['event.effect'](s, { id });
        assert.equal(s.roomState[bad].malfunction, false, rules + ': a marker is never placed in ' + bad);
        const chosen = ids.find(r => r > bad && s.roomState[r].malfunction);
        assert.ok(chosen, rules + ': the card still places a marker in the next legal Room');
    }
});

test('«Ключ эвакуации» does not open an empty pod prompt and is not consumed', () => {
    const s = game(), p = s.players[0];
    const evac = Object.keys(s.ship.rooms).find(r => s.secret.tiles[r] === 'evacA');
    reveal(s, evac); p.room = evac;
    for (const pod of s.pods) if (pod.section === 'A') pod.launched = true;
    const inst = { uid: 'k1', item: 'evacKey', ammo: 0 };
    p.items = [inst];
    s.queue = [];
    OPS['item.use'](s, { player: p.id, uid: 'k1', then: { op: 'noop' } });
    assert.equal(s.prompt, null, 'no prompt with zero pods');
    assert.deepEqual(s.queue.map(x => x.op), ['noop'], 'the effect ends and the turn continues');
    assert.ok(p.items.some(i => i.uid === 'k1'), 'a one-use card is not wasted on an impossible effect');
});

test('a Grenade with nothing to hit does not open an empty target prompt', () => {
    const s = game(), p = s.players[0];
    s.intruders = {};
    for (const r of [p.room, ...s.ship.rooms[p.room].exits.map(e => e.to)]) s.ship.rooms[r].objects = [];
    p.items = [{ uid: 'g1', item: 'grenade', ammo: 0 }];
    s.queue = [];
    OPS['item.use'](s, { player: p.id, uid: 'g1', then: { op: 'noop' } });
    assert.equal(s.prompt, null);
    assert.ok(p.items.some(i => i.uid === 'g1'));
});

test('ask(): an empty option list can never freeze the table', () => {
    const s = game();
    s.queue = [];
    ask(s, { kind: 'choice', player: 0, title: 'Пустой выбор', options: [] }, { op: 'noop' });
    assert.equal(s.prompt, null, 'no dead prompt is created');
    assert.deepEqual(s.queue.map(x => x.op), ['noop'], 'the continuation still runs');
    assert.ok(s.log.some(l => /Нет доступных вариантов/.test(l.text || '')));
});

test('Room tiles without a Room Action are exactly the ones that cannot malfunction', () => {
    const s = game();
    for (const [tile, def] of Object.entries(ROOM_TILES)) {
        const id = roomWithTile(s, tile) || Object.keys(s.ship.rooms)[0];
        s.secret.tiles[id] = tile;
        s.roomState[id].tile = tile;
        // The Hive is the one tile the books name explicitly, so it never malfunctions whatever its
        // Action says; every other tile follows 19.3 («Rooms that cannot malfunction» = no Action).
        const expected = tile !== 'nest' && !!def.action && !/^Нет действия/.test(def.action);
        assert.equal(roomCanMalfunction(s, id), expected, tile);
    }
});
