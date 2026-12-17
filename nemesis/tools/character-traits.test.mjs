// Character traits (Особенности): printed text, and the parts the engine enforces.
// Source of the printed wording: docs/texts/CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md §4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, CHARACTER_TRAITS, seriousWoundLimit } from '../shared/data/cards.mjs';
import { createGame } from '../shared/engine/setup.mjs';
import { gainWound, player } from '../shared/engine/core.mjs';

function fresh(charId, seed = 'traits') {
    const s = createGame({ seed, draft: false, players: [{ name: 'A', charId }, { name: 'B', charId: 'soldier' }] });
    s.phase = 'setup'; s.queue = []; s.prompt = null; s.resume = null;
    return s;
}

test('every printed character sheet has its trait, and every trait names a character', () => {
    const printed = ['captain', 'mechanic', 'pilot', 'scientist', 'scout', 'soldier', 'medic',
        'ceo', 'android', 'psych', 'convict', 'bounty'];
    assert.deepEqual(Object.keys(CHARACTER_TRAITS).sort(), [...printed].sort());
    for (const id of printed) {
        assert.ok(CHARACTERS[id], id);
        const t = CHARACTER_TRAITS[id];
        assert.ok(t.name.length > 3, id);
        assert.ok(t.text.length > 20, id);
        assert.ok(Array.isArray(t.mechanical), id);
    }
});

test('the Convict needs four Serious Wounds; everybody else three', () => {
    assert.equal(seriousWoundLimit({ charId: 'convict' }), 4);
    for (const id of ['soldier', 'captain', 'ceo', 'android', 'psych', 'bounty']) assert.equal(seriousWoundLimit({ charId: id }), 3, id);
    assert.deepEqual(CHARACTER_TRAITS.convict.mechanical, ['fourWounds']);
});

test('«Стойкость» keeps the Convict alive through three wounds and kills on the fifth', () => {
    const s = fresh('convict');
    const p = player(s, s.players[0].id);
    for (let i = 0; i < 3; i++) { gainWound(s, p, 1); assert.equal(p.status, 'active', 'wound ' + (i + 1)); }
    assert.equal(p.wounds.length, 3);
    gainWound(s, p, 1);                        // fourth wound: a normal character would die here
    assert.equal(p.status, 'active'); assert.equal(p.wounds.length, 4);
    gainWound(s, p, 1);                        // fifth wound is lethal
    assert.notEqual(p.status, 'active');
});

test('a normal character still dies on the fourth Serious Wound', () => {
    const s = fresh('soldier');
    const p = player(s, s.players[0].id);
    for (let i = 0; i < 3; i++) gainWound(s, p, 1);
    assert.equal(p.status, 'active'); assert.equal(p.wounds.length, 3);
    gainWound(s, p, 1);
    assert.notEqual(p.status, 'active');
});

test('the trait is announced in the log so every player can read the sheet', () => {
    const s = fresh('bounty');
    const entry = s.log.find(l => String(l.text || l).includes('особенность «Лайка»'));
    assert.ok(entry, 'no trait log line');
});
