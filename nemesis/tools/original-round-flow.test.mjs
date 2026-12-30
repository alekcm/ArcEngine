// original-round-flow.test.mjs — the round skeleton of the printed game (p. 10, 15, 17).
//   node --test nemesis/tools/original-round-flow.test.mjs
// Two rules that the engine used to take from its own habits rather than from the book:
//   * the First Player token moves clockwise after the cards are drawn (p. 10 step 2), and
//   * Intruders leaving one Room move at the same time, so a closed Door stops the whole group
//     (p. 17: «они разрушают Дверь и все остаются в Комнате»).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, next, run, spawnIntruder, placeMalfunction, placeFire } from '../shared/engine/core.mjs';
import { roomActionAvailable } from '../shared/engine/rooms.mjs';
import { moveIntrudersByCorridor } from '../shared/engine/intruders.mjs';

function game(players = 3, seed = 'round-flow') {
    const s = createGame({ rules: 'original', seed, players: players === 3
        ? [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }, { name: 'C', charId: 'medic' }]
        : [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.hand = []; }
    s.seating = s.players.map(p => p.id);
    s.firstPlayer = s.seating[0];
    return s;
}

test('FP-01 the First Player token passes clockwise from the second round on', () => {
    const s = game();
    const seat = s.seating;
    s.round = 1;
    OPS['phase.player'](s); run(s);
    assert.equal(s.firstPlayer, seat[0], 'the first round skips step 2');
    s.queue = []; s.prompt = null;
    s.round = 2;
    OPS['phase.player'](s); run(s);
    assert.equal(s.firstPlayer, seat[1], 'round 2 hands the token to the player on the left');
    s.queue = []; s.prompt = null;
    s.round = 3;
    OPS['phase.player'](s); run(s);
    assert.equal(s.firstPlayer, seat[2]);
});

test('FP-02 a dead seat never receives the token', () => {
    const s = game();
    s.round = 2;
    s.players[1].status = 'dead';
    OPS['phase.player'](s); run(s);
    assert.equal(s.firstPlayer, s.seating[2], 'the token skips the dead player');
});

test('GRP-01 a closed Door stops every Intruder leaving the same Room', () => {
    const s = game(2, 'round-door');
    const room = Object.values(s.ship.rooms).find(r => r.kind === 'hibernatorium');
    assert.ok(room, 'the Hibernatorium leads out through numbered corridors');
    const exit = room.exits.find(e => (e.nums || [e.num]).some(n => typeof n === 'number'));
    const num = (exit.nums || [exit.num]).find(n => typeof n === 'number');
    const corridor = s.ship.corridors[exit.corridor];
    corridor.door = 'closed';
    for (const p of s.players) p.room = room.id === '011' ? '014' : '011';   // nobody in the way: no combat
    const a = spawnIntruder(s, 'adult', room.id);
    const b = spawnIntruder(s, 'adult', room.id);
    s.queue = []; s.prompt = null;
    assert.ok(a && b);

    const attacks = [0].map(() => moveIntrudersByCorridor(s, num, ['adult']));

    assert.equal(s.intruders[a.uid].room, room.id, 'the first one stays: the Door blocks the group');
    assert.equal(s.intruders[b.uid].room, room.id, 'and so does the second — the move is simultaneous');
    assert.equal(corridor.door, 'destroyed', 'the Door is destroyed once');
    assert.equal(attacks[0].length, 0);
});

test('GRP-02 with an open Door the same group walks through', () => {
    const s = game(2, 'round-door-open');
    const room = Object.values(s.ship.rooms).find(r => r.kind === 'hibernatorium');
    const exit = room.exits.find(e => (e.nums || [e.num]).some(n => typeof n === 'number'));
    const num = (exit.nums || [exit.num]).find(n => typeof n === 'number');
    s.ship.corridors[exit.corridor].door = 'open';
    for (const p of s.players) p.room = room.id === '011' ? '014' : '011';   // nobody in the way: no combat
    const a = spawnIntruder(s, 'adult', room.id);
    s.queue = []; s.prompt = null;
    moveIntrudersByCorridor(s, num, ['adult']);
    assert.equal(s.intruders[a.uid].room, exit.to);
});

test('MAL-01 the Hive never takes a Malfunction marker, in either edition', () => {
    for (const rules of ['original', 'redux']) {
        const s = game(2, 'mal-' + rules);
        s.rules = rules;
        const id = Object.keys(s.ship.rooms).find(r => s.ship.rooms[r].kind === 'slot2');
        s.secret.tiles[id] = 'nest';
        placeMalfunction(s, id, 'проверка');
        assert.equal(s.roomState[id].malfunction, false,
            rules + ': the Hive cannot be broken (original p. 17, Redux Nest sheet + 19.3)');
    }
    // A slime-covered Room is an original-only tile: there too the marker is refused.
    const s = game(2, 'mal-slime');
    const id = Object.keys(s.ship.rooms).find(r => s.ship.rooms[r].kind === 'slot2');
    s.secret.tiles[id] = 'contaminated';
    placeMalfunction(s, id, 'проверка');
    assert.equal(s.roomState[id].malfunction, false);
});

test('ARM-01 the Armory reloads energy weapons only under the original rules', () => {
    const s = game(2, 'armory');
    const p = s.players[0];
    const roomId = Object.values(s.ship.rooms).find(r => r.kind === 'slot1').id;
    s.secret.tiles[roomId] = 'armory';
    s.roomState[roomId].tile = 'armory';
    s.roomState[roomId].explored = true;
    p.room = roomId;
    p.items = [{ uid: 'w1', item: 'origRevolver', ammo: 2, broken: false }];
    assert.equal(roomActionAvailable(s, p).ok, false, 'p. 24: a classic weapon cannot be reloaded here');
    p.items = [{ uid: 'w2', item: 'origSawedOff', ammo: 1, broken: false }];
    assert.equal(roomActionAvailable(s, p).ok, true, 'an energy weapon can');
});

test('FIR-01 the fire-control Room sends Intruders away along a drawn Event card', () => {
    const s = game(2, 'fire-control');
    const room = Object.values(s.ship.rooms).find(r => r.kind === 'hibernatorium');
    for (const p of s.players) p.room = '014';
    placeFire(s, room.id, 'тест');
    const it = spawnIntruder(s, 'adult', room.id);
    s.queue = []; s.prompt = null;
    // «Отступают в случайном направлении, определяемом вытягиванием 1 карты События на каждого
    // Чужого»: origEv5 is printed with corridor 4, and the Hibernatorium leads out through 4.
    s.eventDeck = ['origEv5'];
    s.eventDiscard = [];
    OPS['room.fireControl'](s, { answer: room.id, then: { op: 'noop' } });
    assert.equal(s.roomState[room.id].fire, false, 'the Fire marker is discarded');
    assert.deepEqual(s.eventDiscard, ['origEv5'], 'one Event card is drawn and discarded for the retreat');
    assert.equal(s.intruders[it.uid].room, '014', 'the Intruder leaves through corridor 4 of the drawn card');
});
