// Regression: the free «Выбросить предмет» action used to be offered even when every card in
// front of the character is printed «нельзя передать или сбросить», which produced an empty
// «Что выбросить?» prompt (fuzz found it on the Void Seeders set).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { player } from '../shared/engine/core.mjs';
import { buildMenu, droppableItems, dropAnything } from '../shared/engine/turn.mjs';
import { ITEMS } from '../shared/data/cards.mjs';

function fresh(charId, seed = 'dropmenu') {
    const s = createGame({ seed, draft: false, players: [{ name: 'A', charId }, { name: 'B', charId: 'soldier' }] });
    s.phase = 'players'; s.queue = []; s.prompt = null; s.resume = null;
    return s;
}

test('«cannot be dropped» cards never produce a drop action or an empty prompt', () => {
    const s = fresh('bounty');
    const p = player(s, s.players[0].id);
    p.items = p.items.filter(i => i.item === 'laika'); p.heavy = [];
    assert.deepEqual(droppableItems(p), []);
    assert.ok(!buildMenu(s, p).actions.some(a => a.id === 'drop'));
});

test('the Cuffs, the Robot and the Wheelchair are not droppable, ordinary gear is', () => {
    const s = fresh('convict');
    const p = player(s, s.players[0].id);
    assert.ok(p.items.every(i => !droppableItems(p).includes(i)), 'cuffs must not be droppable');
    p.items.push({ uid: 'it999', item: 'handgun', ammo: 2, broken: false });
    assert.deepEqual(droppableItems(p).map(i => i.item), ['handgun']);
    assert.ok(buildMenu(s, p).actions.some(a => a.id === 'drop'));
    assert.ok(ITEMS.handgun && !ITEMS.handgun.noDrop);
});

test('dropping with no answer is a no-op instead of a crash', () => {
    const s = fresh('soldier');
    const p = player(s, s.players[0].id);
    p.items = [{ uid: 'it1', item: 'handgun', ammo: 2, broken: false }];
    assert.doesNotThrow(() => dropAnything(s, p, undefined));
    assert.equal(p.items.length, 1);
});
