import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply } from '../shared/engine/core.mjs';
import { ensureExplore } from '../shared/engine/explore.mjs';
import { EVENTS, SORCERER_EVENTS } from '../shared/data/events-data.mjs';
import { viewFor } from '../shared/view.mjs';

function ready(school, seed) {
    const s = createGame({ seed, players: [{ name: school, school }] });
    resolvePrompts(s, apply);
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

test('чародейские события используют термины мудрости и энергии и соответствующие правила', () => {
    const base = EVENTS['CITY2-32'];
    const mage = SORCERER_EVENTS['CITY2-32'];
    assert.match(mage.b.effect, /энергии на 2/);
    assert.match(mage.b.effect, /навык мудрости/);
    assert.doesNotMatch(mage.b.effect, /щит|защит/i);
    assert.deepEqual(mage.b.fx, [{ shield: -2 }, { skill: 'defense' }], 'engine aliases are interpreted as energy loss and Wisdom gain for mages');
    assert.deepEqual(base.b.fx, [{ shield: -2 }, { skill: 'defense' }], 'witcher card data stays unchanged');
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
