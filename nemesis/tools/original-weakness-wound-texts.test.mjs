// original-weakness-wound-texts.test.mjs — the printed 2018 wording of the Weakness cards and the
// five Serious Wound cards, and the promise that a Redux table still sees the Redux text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAKNESSES, WOUNDS, weaknessNameOf, weaknessTextOf, woundNameOf, woundTextOf } from '../shared/data/cards.mjs';
import { createGame } from '../shared/engine/setup.mjs';

test('OW-01: every Weakness card prints its own 2018 wording under the original rules', () => {
    assert.equal(Object.keys(WEAKNESSES).length, 8);
    for (const k of Object.keys(WEAKNESSES)) {
        const orig = weaknessTextOf(k, 'original');
        assert.ok(orig && orig.length > 20, k + ' has printed text');
        assert.equal(weaknessNameOf(k, 'original'), WEAKNESSES[k].name, k + ' keeps its printed name');
        assert.equal(weaknessTextOf(k, 'redux'), WEAKNESSES[k].text, k + ' keeps the Redux text');
    }
    // The three cards whose printed wording differs from the Redux paraphrase.
    assert.match(weaknessTextOf('movementHabits', 'original'), /Охотники/);
    assert.match(weaknessTextOf('weakSpots', 'original'), /Трутней/);
    assert.match(weaknessTextOf('attackHabits', 'original'), /Трутень/);
});

test('OW-02: the five printed Serious Wounds carry the sheet names and texts', () => {
    const printed = ['arm', 'leg', 'body', 'bleeding', 'hand'];
    assert.equal(woundNameOf('arm', 'original'), 'Травма руки');
    assert.equal(woundNameOf('leg', 'original'), 'Травма ноги');
    assert.equal(woundNameOf('body', 'original'), 'Множественные травмы');
    assert.equal(woundNameOf('hand', 'original'), 'Травма кисти');
    assert.match(woundTextOf('leg', 'original'), /«Побег» равна 2/);
    assert.match(woundTextOf('bleeding', 'original'), /Лёгкую Травму/);
    assert.match(woundTextOf('body', 'original'), /до 4 карт вместо 5/);
    // Redux wording is untouched, and the Redux-only cards have no original twin.
    assert.equal(woundNameOf('leg', 'redux'), WOUNDS.leg.name);
    assert.equal(woundTextOf('arm', 'redux'), WOUNDS.arm.text);
    for (const k of ['eyes', 'guts', 'knee']) {
        assert.equal(woundNameOf(k, 'original'), WOUNDS[k].name);
        assert.ok(!printed.includes(k));
    }
});

test('OW-03: the original Serious Wound deck is the five printed cards, three copies each', () => {
    const s = createGame({ rules: 'original', enemySet: 'redux', draft: false, seed: 'wounds-orig',
        players: [{ name: 'A', charId: 'soldier' }] });
    assert.equal(s.woundDeck.length, 15);
    assert.deepEqual([...new Set(s.woundDeck)].sort(), ['arm', 'bleeding', 'body', 'hand', 'leg']);
    const r = createGame({ rules: 'redux', enemySet: 'redux', draft: false, seed: 'wounds-redux',
        players: [{ name: 'A', charId: 'soldier' }] });
    assert.equal(r.woundDeck.length, Object.keys(WOUNDS).length * 3);
});
