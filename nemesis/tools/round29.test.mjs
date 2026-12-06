// DLC audit, part 1: Carnomorphs (original + Redux) — regressions found by fuzzing each enemy set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, run } from '../shared/engine/core.mjs';
import { RX_CARNOMORPH_EVENT_CARDS } from '../shared/data/carnomorphs-redux.mjs';
import '../shared/engine/turn.mjs';
import '../shared/engine/events.mjs';
import '../shared/engine/carnomorph-events.mjs';
import '../shared/engine/carnomorph-mutations.mjs';

function rxGame() {
    const s = createGame({ rules: 'redux', enemySet: 'carnomorphsRedux', seed: 'rx-audit', players: [
        { name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' },
    ] });
    s.queue = []; s.prompt = null; s.intruders = {};
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; p.passed = false; }
    return s;
}

test('every Redux Carnomorph event card has an engine effect (second «Бушующая мутация» included)', () => {
    for (const card of RX_CARNOMORPH_EVENT_CARDS) {
        const s = rxGame();
        assert.doesNotThrow(() => OPS['carnomorph.eventEffect'](s, { id: card.id }), card.id + ' ' + card.effect);
    }
});

test('Redux «Смена формы»: the forced pass after the move is a real pass with the discard window', () => {
    const s = rxGame(), p = s.players[0];
    const techRooms = Object.keys(s.ship.rooms).filter(r => s.ship.rooms[r].tech);
    assert.ok(techRooms.length >= 2);
    p.room = techRooms[0];
    s.current = p.id;
    OPS['rx.shapeshift'](s, { player: p.id, answer: techRooms[1], then: { op: 'noop' } });
    run(s);
    assert.equal(p.room, techRooms[1]);
    assert.equal(p.passed, true);
    assert.ok(!s.queue.some(x => x.op === 'turn.pass'));
    assert.ok(s.prompt && /Пас/.test(s.prompt.title), 'pass discard window expected');
});

// ---- Chytrids (Lockdown sheet, adapted to the ship) ----
import '../shared/engine/chy-events.mjs';
import { CHYTRID_EVENT_CARDS } from '../shared/data/chytrids.mjs';

function chyGame() {
    const s = createGame({ rules: 'original', enemySet: 'chytrids', seed: 'chy-audit', players: [
        { name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' },
    ] });
    s.queue = []; s.prompt = null; s.intruders = {};
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; }
    return s;
}
const tileRooms = s => Object.keys(s.ship.rooms).filter(id => !['cockpit', 'hibernatorium', 'engine'].includes(s.ship.rooms[id].kind)).sort();
function setTile(s, id, tile, items) { const rs = s.roomState[id]; rs.tile = tile; rs.explored = true; rs.itemsLeft = items; }

test('Chytrid «Сбой системы жизнеобеспечения»: malfunction in every explored green room', () => {
    const s = chyGame(), rooms = tileRooms(s);
    setTile(s, rooms[0], 'laboratory', 2); setTile(s, rooms[1], 'armory', 2); setTile(s, rooms[2], 'surgery', 1);
    s.roomState[rooms[2]].explored = false;
    const card = CHYTRID_EVENT_CARDS.find(c => c.effect === 'lifeSupport');
    OPS['chy.eventEffect'](s, { id: card.id });
    assert.equal(s.roomState[rooms[0]].malfunction, true);
    assert.equal(s.roomState[rooms[1]].malfunction, false);
    assert.equal(s.roomState[rooms[2]].malfunction, false);
});

test('Chytrid «Уничтожающий пожар»: burning rooms lose their item counters before the fire spreads', () => {
    const s = chyGame(), rooms = tileRooms(s);
    setTile(s, rooms[0], 'armory', 3); s.roomState[rooms[0]].fire = true;
    for (const e of s.ship.rooms[rooms[0]].exits) s.ship.corridors[e.corridor].door = 'open';
    const card = CHYTRID_EVENT_CARDS.find(c => c.effect === 'fire');
    OPS['chy.eventEffect'](s, { id: card.id });
    assert.equal(s.roomState[rooms[0]].itemsLeft, 0);
    assert.ok(s.ship.rooms[rooms[0]].exits.every(e => s.roomState[e.to].fire));
});
