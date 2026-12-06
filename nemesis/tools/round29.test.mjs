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
