import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply } from '../shared/engine/core.mjs';
import { ensureExplore } from '../shared/engine/explore.mjs';
import { EVENTS, SORCERER_EVENTS } from '../shared/data/events-data.mjs';
import { viewFor } from '../shared/view.mjs';

function ready(school, seed) {
    const s = createGame({ seed, players: [{ name: school, school }] });
    while (s.prompt) apply(s, s.prompt.seat, { t: 'answer', choice: s.prompt.options[0].id, ids: s.prompt.ids?.slice(0, s.prompt.min) });
    ensureExplore(s);
    s.turn.phase = 1;
    s.turn.moved = true;
    return s;
}

test('чародеи и ведьмаки имеют независимые колоды исследования с отдельными сбросами', () => {
    const s = ready('alzur', 4);
    assert.deepEqual(Object.keys(s.mageExplore), ['city', 'wild']);
    assert.ok(s.mageExplore.city.length < s.explore.city.length);
    assert.ok(s.mageExplore.city.every(id => id !== 'CITY1-04'));
    assert.ok(s.explore.city.includes('CITY1-04'));
    const witcherBefore = s.explore.city.length;
    const mageBefore = s.mageExplore.city.length;
    s.mageExplore.city = ['CITY1-05'];
    assert.ok(apply(s, 0, { t: 'explore', deck: 'city' }).ok);
    assert.equal(s.prompt.card, 'CITY1-05');
    assert.equal(s.mageExplore.city.length, 0);
    assert.equal(s.explore.city.length, witcherBefore);
    assert.equal(mageBefore, witcherBefore - 2);
});

test('чародейский вариант меняет только повествование, а ведьмачий остаётся исходным', () => {
    const base = EVENTS['CITY1-05'];
    const mage = SORCERER_EVENTS['CITY1-05'];
    assert.notEqual(mage.intro, base.intro);
    assert.deepEqual(mage.a.fx, base.a.fx);
    assert.deepEqual(mage.b.fx, base.b.fx);
    assert.deepEqual(mage.a.cost, base.a.cost);
    assert.deepEqual(viewFor(ready('alzur', 5), 0).explore, { city: 34, wild: 33 });
});
