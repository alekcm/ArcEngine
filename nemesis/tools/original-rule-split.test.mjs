// original-rule-split.test.mjs — the rules the 2018 game and Redux do NOT share.
//
// The table reported that the base game could still pick an Objective "whenever I like", which is the
// Redux rule: the 2018 rulebook (p. 12) makes that choice happen at the FIRST CONTACT, and the choice
// is not a free action before it. This file pins that split and the second one found next to it — the
// Computer Action deck, which is a Redux component that has no counterpart in the base box.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGame } from '../shared/engine/setup.mjs';
import { next, run, answer, spawnIntruder } from '../shared/engine/core.mjs';

function game(rules) {
    const s = createGame({ rules, seed: 'rule-split-' + rules, players: [{ name: 'A', charId: 'captain' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    return s;
}
/** The turn menu of the first player. */
function menu(s) {
    next(s, { op: 'turn.choose' }); run(s);
    return s.prompt && s.prompt.actions ? s.prompt.actions : [];
}

test('SPLIT-01 Objectives are chosen at the first contact in the base game, freely in Redux', () => {
    const orig = game('original');
    const redux = game('redux');
    assert.equal(orig.players[0].objectives.length, 2, 'both cards are held at setup');
    assert.equal(menu(orig).some(a => a.id === 'objective'), false, 'no free «choose an Objective» in the base game');
    assert.equal(menu(redux).some(a => a.id === 'objective'), true, 'Redux keeps the free action');
});

test('SPLIT-02 the first Intruder makes the base game choose at once', () => {
    const s = game('original');
    const p = s.players[0];
    assert.equal(s.firstContact, undefined);
    spawnIntruder(s, 'adult', p.room);
    run(s);
    assert.equal(s.firstContact, true, 'the first contact is recorded');
    assert.equal(s.prompt && s.prompt.kind, 'choice', 'the choice is asked immediately');
    assert.equal(s.prompt.player, p.id);
    assert.equal(s.prompt.options.length, 2, 'one of the two Objectives');
    const keep = s.prompt.options[0].id;
    answer(s, p.id, s.prompt.id, keep);
    run(s);
    assert.equal(p.objectives.length, 1, 'the kept card is the only Objective left');
    assert.equal(p.objective.id, keep);
});

test('SPLIT-02b an expansion pack under the original rules chooses Objectives at the first contact too', () => {
    // The first-contact rule is printed in the base rulebook (p. 12), so a table that plays a pack
    // against the original rules keeps it. Gating it on the base alien set left those tables holding
    // two Objectives until the finale, which is the Redux 23.4 pick, not the 2018 rule.
    const s = createGame({ rules: 'original', enemySet: 'chytrids', seed: 'rule-split-chytrids',
        players: [{ name: 'A', charId: 'captain' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    const p = s.players[0];
    assert.equal(s.firstContact, undefined);
    spawnIntruder(s, 'stinkhorn', p.room);
    run(s);
    assert.equal(s.firstContact, true, 'the first pack miniature is a first contact');
    assert.equal(s.prompt && s.prompt.kind, 'choice', 'the Objective is chosen right away');
    assert.equal(s.prompt.options.length, 2);
});

test('SPLIT-02c a Voidseeder Lair is not an Intruder miniature, so it is not a first contact', () => {
    const s = createGame({ rules: 'original', enemySet: 'voidseeders', seed: 'rule-split-lair',
        players: [{ name: 'A', charId: 'captain' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    spawnIntruder(s, 'lair', s.players[0].room);
    run(s);
    assert.equal(s.firstContact, undefined);
    assert.equal(s.prompt, null);
    assert.equal(s.players[0].objectives.length, 2);
});

test('SPLIT-03 the base game has no Computer Action deck at all', () => {
    const orig = game('original');
    const redux = game('redux');
    assert.equal(orig.computerCard, null, 'no computer card is dealt');
    assert.equal(orig.computerDeck.length, 0, 'no computer deck either');
    assert.ok(redux.computerCard, 'Redux still deals its first card');
    assert.ok(redux.computerDeck.length > 0);
    // The room with a console is still usable: its PRINTED action is what a character performs.
    assert.equal(menu(orig).some(a => a.id === 'computer'), false, 'no Computer action in the menu');
    assert.equal(menu(redux).some(a => a.id === 'computer'), true, 'Redux keeps it');
});

test('SPLIT-04 asking the engine for the Computer action under the original rules is refused', () => {
    const s = game('original');
    const p = s.players[0];
    s.actionsLeft = 2;
    next(s, { op: 'computer.start', player: p.id }); run(s);
    assert.equal(s.computerCard, null);
    s.queue = []; s.prompt = null;
    const logs = (s.log || []).map(l => (typeof l === 'string' ? l : (l.text || l.msg || ''))).join('\n');
    assert.match(logs, /нет отдельного действия/);
});

test('SPLIT-05 the client hides the Computer cell and draws the Metagorger tokens', () => {
    const app = fs.readFileSync(new URL('../client/app.js', import.meta.url), 'utf8');
    // The top bar's Computer cell shows the Redux card, so under the original rules it is removed.
    assert.match(app, /if \(v\.rules === 'original'\) \{ const box = \$\('tbComputer'\) && \$\('tbComputer'\)\.closest\('\.tb-item'\); if \(box\) box\.classList\.add\('hidden'\); \}/);
    // The bag strip asks for a drawn glyph before it falls back to the token's character.
    assert.match(app, /const glyph = bagTokenGlyph\(b\.token\);/);
    assert.match(app, /glyph \? ic\(glyph\) : bagTokenIcon\(b\.token\)/);
});
