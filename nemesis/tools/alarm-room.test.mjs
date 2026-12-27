// alarm-room.test.mjs — the Aftermath Alarm System Room («Управление системой оповещения»).
// Rulebook p. 5: the Room is a '2' tile of the expansion with printed cost 1, a green name band and
// one green item icon; its Action is «Создать шум» — pick ANY OTHER Room that holds no Character and
// make a Noise roll there. An Intruder that appears gets no Surprise Attack.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, run } from '../shared/engine/core.mjs';
import '../shared/engine/items.mjs';
import { roomActionAvailable, roomActionCost } from '../shared/engine/rooms.mjs';
import { ROOM_TILES, ORIGINAL_ROOM_INFO, AFTERMATH_PLAYABLE_TILES, VISUAL_TILES, searchDecks } from '../shared/ship.mjs';

function originalGame(seed = 'alarm-original', players = 2) {
    const chars = ['soldier', 'scout', 'mechanic', 'pilot', 'scientist'];
    const s = createGame({ rules: 'original', enemySet: 'redux', seed, players: chars.slice(0, players).map((charId, i) => ({ name: `P${i}`, charId })) });
    s.queue = []; s.prompt = null; s.resume = null; s.firstContact = true;
    return s;
}
function reduxGame(seed = 'alarm-redux') {
    const s = createGame({ rules: 'redux', enemySet: 'redux', seed, players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    return s;
}
/** Put the Alarm Room on the board and stand the Character in it. */
function alarmSetup(s, room = '002', other = '003') {
    const p = s.players[0];
    s.roomState[room].tile = 'alarmControl'; s.roomState[room].explored = true;
    s.roomState[other].tile = 'laboratory'; s.roomState[other].explored = true;
    p.room = room;
    return p;
}

test('ALARM-01: the Alarm System is a printed Aftermath Room, not a gallery tile', () => {
    const t = ROOM_TILES.alarmControl;
    assert.equal(t.slot, '2', "the expansion adds it to the '2' rooms");
    assert.ok(!t.visualOnly && !VISUAL_TILES.includes('alarmControl'), 'the Room is dealt by the engine now');
    assert.equal(t.name, 'Управление системой оповещения');
    assert.equal(t.computer, true, 'the tile prints a Computer mark');
    assert.deepEqual(t.items, ['green'], 'one green item icon');
    assert.match(t.action, /Создайте шум/);
    // The name band is green, so a Search here uses the green deck only (original p. 23).
    assert.equal(ORIGINAL_ROOM_INFO.alarmControl.color, 'green');
    assert.deepEqual(searchDecks('alarmControl', 'original'), ['green']);
    assert.deepEqual(AFTERMATH_PLAYABLE_TILES, ['alarmControl']);
});

test('ALARM-02: the Aftermath Room joins the «2» pool of original games and keeps its printed price', () => {
    const s = originalGame();
    const dealt = [];
    for (let i = 0; i < 40 && !dealt.includes('alarmControl'); i++) {
        const g = createGame({ rules: 'original', enemySet: 'redux', seed: 'alarm-pool-' + i, players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] });
        const tiles = Object.values(g.secret.tiles);
        dealt.push(...tiles);
        assert.equal(tiles.filter(x => x === 'defense').length, 1, 'the Defense bay still takes the last slot');
    }
    assert.ok(dealt.includes('alarmControl'), 'the Alarm System is dealt in some original game');
    // The printed cost sits in the tile's corner: one card here, two cards in a base Room.
    const p = alarmSetup(s);
    assert.equal(roomActionCost(s, p), 1);
    s.roomState[p.room].tile = 'comms';
    assert.equal(roomActionCost(s, p), 2);
    // Redux keeps its own pool: the Aftermath Room is never dealt there.
    const r = reduxGame();
    assert.ok(!Object.values(r.secret.tiles).includes('alarmControl'));
});

test('ALARM-03: only another Character-free Room can be made noisy', () => {
    const s = originalGame(), p = alarmSetup(s);
    // Leave exactly one other explored Room, empty, as the only target.
    for (const r of Object.keys(s.ship.rooms)) if (r !== '002' && r !== '003') s.roomState[r].explored = false;
    s.roomState['003'].explored = true;
    assert.equal(roomActionAvailable(s, p).ok, true);
    // The other character walking in leaves no legal target.
    s.players[1].room = '003';
    const blocked = roomActionAvailable(s, p);
    assert.equal(blocked.ok, false);
    assert.match(blocked.reason, /без персонажей/);
    // A Malfunction in the Room blocks the Action like any other Room Action.
    s.players[1].room = '001';
    s.roomState['002'].malfunction = true;
    assert.equal(roomActionAvailable(s, p).ok, false);
});

test('ALARM-04: the Action rolls the Noise die in the chosen Room and never surprises anyone', () => {
    const s = originalGame(), p = alarmSetup(s);
    OPS['room.action'](s, { player: p.id, tile: 'alarmControl', then: { op: 'turn.choose' } });
    assert.equal(s.prompt.kind, 'room');
    assert.ok(s.prompt.rooms.includes('003'), 'another empty Room is offered');
    assert.ok(!s.prompt.rooms.includes('002'), 'the Room the Character stands in is not offered');
    assert.equal(answer(s, p.id, s.prompt.id, '003'), true);
    // The Noise die is asked for the CHOSEN Room, and the roll carries both printed guarantees.
    assert.equal(s.prompt.kind, 'dice');
    assert.equal(s.prompt.die, 'noise');
    const roll = s.resume.then;
    assert.equal(roll.op, 'noise.roll');
    assert.equal(roll.room, '003', 'the roll happens in the chosen Room, not in the Alarm Room');
    assert.equal(roll.noSurprise, true);
    assert.equal(roll.remote, true);
    // Force the «Встреча» face: the token comes out of the bag, the intruder spawns in that Room and
    // the Character standing next door is not attacked.
    const wounds = (p.wounds || []).length, light = p.light || 0;
    s.prompt = null; s.resume = null; s.queue = [];   // the die question is answered by the forced face
    s.bag = ['adult'];
    OPS['noise.roll'](s, { ...roll, forced: 'encounter' });
    run(s);
    assert.equal(Object.values(s.intruders).filter(i => i.room === '003').length, 1, 'the intruder walks into the noisy Room');
    assert.equal((p.wounds || []).length, wounds);
    assert.equal(p.light || 0, light, 'no Surprise Attack on the Character');
    assert.ok(!s.queue.some(st => st.op === 'attack' && st.context === 'surprise'));
});

test('ALARM-05: a remote roll ignores the Character’s own Slime marker and personal reactions', () => {
    const s = originalGame(), p = alarmSetup(s);
    p.slime = true;
    p.items.push({ uid: 'scan1', item: 'motionScanner' });
    // Remote: «Тишина» stays «Тишина» and the Motion Scanner is not offered for a roll in another Room.
    OPS['noise.roll'](s, { op: 'noise.roll', player: p.id, room: '003', remote: true, source: 'alarm', forced: 'silence' });
    assert.equal(s.prompt, null, 'nothing to answer: no reroll offer, no Slime conversion');
    assert.ok(!s.queue.some(st => st.op === 'original.noiseDanger'), 'Slime did not turn Silence into Danger');
    // The same roll as the Character's own Noise roll does convert it (the scanner is dropped first so
    // its reroll question does not stand between the die and the Danger).
    p.items = p.items.filter(i => i.item !== 'motionScanner');
    OPS['noise.roll'](s, { op: 'noise.roll', player: p.id, room: p.room, source: 'movement', forced: 'silence' });
    assert.ok(s.queue.some(st => st.op === 'original.noiseDanger'), 'own roll: Slime turns Silence into Danger');
});
