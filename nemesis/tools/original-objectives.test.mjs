// original-objectives.test.mjs — the printed 2018 Objective cards (sheet Objective2): 14 corporate
// and 13 personal, their minimum-player marks and the conditions the engine checks at the end.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { checkObjective } from '../shared/engine/endgame.mjs';
import { OBJECTIVES, objectivesFor } from '../shared/data/cards.mjs';

function game(rules = 'original', n = 2) {
    const chars = ['soldier', 'scout', 'mechanic', 'pilot', 'scientist'].slice(0, n);
    return createGame({ rules, enemySet: 'redux', draft: false, seed: 'objs-' + rules + n,
        players: chars.map((c, i) => ({ name: 'P' + i, charId: c })) });
}
const check = (s, id, kind, dest) => checkObjective(s, s.players[0], OBJECTIVES[kind][id], dest);

test('OB-01: the original Objective decks are the printed 14 corporate + 13 personal cards', () => {
    assert.deepEqual(objectivesFor('original', 'corporate').length, 14);
    assert.deepEqual(objectivesFor('original', 'personal').length, 13);
    assert.deepEqual(objectivesFor('redux', 'corporate').length, 14);
    assert.deepEqual(objectivesFor('redux', 'personal').length, 14);
    // The two decks are disjoint: an id belongs to exactly one ruleset.
    const orig = [...objectivesFor('original', 'corporate'), ...objectivesFor('original', 'personal')];
    const redux = [...objectivesFor('redux', 'corporate'), ...objectivesFor('redux', 'personal')];
    assert.equal(orig.filter(id => redux.includes(id)).length, 0);
    for (const id of orig) {
        const def = OBJECTIVES.corporate[id] || OBJECTIVES.personal[id];
        assert.ok(def.name && def.text && def.check, id + ' is a complete card');
        assert.ok(def.minPlayers >= 2 && def.minPlayers <= 5, id + ' carries the printed minimum');
    }
});

test('OB-02: a 2-player table never draws a card marked 3+ or more', () => {
    const s = game('original', 2);
    for (const o of s.players[0].objectives) {
        const def = OBJECTIVES[o.kind][o.id];
        assert.ok(def.minPlayers <= 2, o.id + ' is marked ' + def.minPlayers + '+');
        assert.ok(def.origOnly, o.id + ' comes from the printed deck');
    }
    const solo = game('original', 5);
    for (const o of solo.players[0].objectives) assert.ok(OBJECTIVES[o.kind][o.id].origOnly);
});

test('OB-03: the printed conditions are checked the way the cards read', () => {
    const s = game('original', 3), p = s.players[0];
    // «Сохранить имущество» / «Старинный друг»: Earth, or the only survivor.
    assert.equal(check(s, 'origKeepProperty', 'personal', 'earth'), true);
    assert.equal(check(s, 'origKeepProperty', 'personal', 'mars'), false);
    // «Пришельцы на корабле»: Signal + Hive destroyed, or Signal + ship destroyed.
    p.signal = true;
    s.nestDestroyed = true;
    assert.equal(check(s, 'origAliensOnBoard', 'personal', null), true);
    s.nestDestroyed = false;
    assert.equal(check(s, 'origAliensOnBoard', 'personal', null), false);
    // «Лучшие друзья на всю жизнь»: you and at least one other Character survive.
    assert.equal(check(s, 'origBestFriends', 'personal', null), true);
    s.players[1].status = 'dead'; s.players[2].status = 'dead';
    assert.equal(check(s, 'origBestFriends', 'personal', null), false);
    // «Помешательство»: somebody died to an Emergency Decompression.
    assert.equal(check(s, 'origInsanity', 'personal', null), false);
    s.players[1].deathReason = 'разгерметизация';
    assert.equal(check(s, 'origInsanity', 'personal', null), true);
});

test('OB-04: «Страховой случай» wants six Fires, «Сдержать распространение» wants no Capsule', () => {
    const s = game('original', 3);
    const rooms = Object.keys(s.roomState);
    for (const r of rooms.slice(0, 5)) s.roomState[r].fire = true;
    assert.equal(check(s, 'origInsuranceCase', 'corporate', null), false);
    s.roomState[rooms[5]].fire = true;
    assert.equal(check(s, 'origInsuranceCase', 'corporate', null), true);
    assert.equal(check(s, 'origContainment', 'corporate', null), true);
    s.players[1].status = 'escaped';
    assert.equal(check(s, 'origContainment', 'corporate', null), false);
});

test('OB-05: «Образец», «Моя прелесть» and «Шпион конкурентов» need the right trophy', () => {
    const s = game('original', 3), p = s.players[0];
    // «Образец»: hibernation with the Larva still on your Character sheet.
    assert.equal(check(s, 'origSpecimen', 'corporate', null), false);
    p.status = 'hibernating'; p.larva = true;
    assert.equal(check(s, 'origSpecimen', 'corporate', null), true);
    // «Моя прелесть»: a Signal and an Egg in hand while finishing in a Capsule.
    p.status = 'escaped'; p.signal = false;
    p.heavy = [{ type: 'egg' }];
    assert.equal(check(s, 'origMyPrecious', 'corporate', null), false);
    p.signal = true;
    assert.equal(check(s, 'origMyPrecious', 'corporate', null), true);
    // «Шпион конкурентов»: the Hive must be gone as well.
    assert.equal(check(s, 'origRivalSpy', 'corporate', null), false);
    s.nestDestroyed = true;
    assert.equal(check(s, 'origRivalSpy', 'corporate', null), true);
});

test('OB-06: «Хламовщик» counts 7 Items in a Capsule, «Подготовка» the ship condition', () => {
    const s = game('original', 3), p = s.players[0];
    p.status = 'escaped';
    p.items = [{ item: 'medkit' }, { item: 'tools' }, { item: 'ductTape' }, { item: 'extinguisher' },
        { item: 'grenade' }, { item: 'origBandages' }];
    p.armor = { item: 'armor' };
    assert.equal(check(s, 'origPackrat', 'personal', null), true);
    p.items = p.items.slice(0, 4);
    assert.equal(check(s, 'origPackrat', 'personal', null), false, 'the count needs seven');
    // «Подготовка»: every Engine working and the Cockpit without a Malfunction.
    s.secret.engines = [{ working: true }, { working: true }, { working: true }];
    const cockpit = Object.keys(s.ship.rooms).find(r => s.ship.rooms[r].kind === 'cockpit');
    s.roomState[cockpit].malfunction = false;
    assert.equal(check(s, 'origPreparation', 'personal', null), true);
    s.secret.engines[1].working = false;
    assert.equal(check(s, 'origPreparation', 'personal', null), false);
});

test('OB-07: the Android always holds TWO corporate missions, under either ruleset', () => {
    // The printed trait «Синтетик»: «после выбора Андроида сбросьте персональную цель и возьмите
    // вторую корпоративную». The deal is not a choice and not a rules variant, so it happens in both
    // games and every other seat is dealt exactly as before (one personal, one corporate).
    for (const rules of ['original', 'redux']) {
        for (const n of [2, 4]) {
            const chars = ['android', 'soldier', 'mechanic', 'pilot'].slice(0, n);
            const s = createGame({ rules, enemySet: 'redux', draft: false, seed: 'android-' + rules + n,
                players: chars.map((c, i) => ({ name: 'P' + i, charId: c })) });
            const droid = s.players[0];
            assert.equal(droid.charId, 'android');
            assert.equal(droid.objectives.length, 2, rules + '/' + n + ': two cards');
            assert.deepEqual(droid.objectives.map(o => o.kind), ['corporate', 'corporate'],
                rules + '/' + n + ': both are corporate');
            assert.notEqual(droid.objectives[0].id, droid.objectives[1].id, 'two different missions');
            for (const o of droid.objectives) {
                assert.ok(objectivesFor(rules, 'corporate').includes(o.id), o.id + ' is a corporate card of ' + rules);
                assert.ok(OBJECTIVES.corporate[o.id], o.id + ' is a real card, not an empty slot');
            }
            for (const p of s.players.slice(1)) {
                assert.deepEqual(p.objectives.map(o => o.kind), ['personal', 'corporate'],
                    rules + '/' + n + ': the rest are dealt as printed');
            }
        }
    }
});
