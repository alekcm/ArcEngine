// original-decks.test.mjs — the ORIGINAL (2018) crew Action decks: dealt only under the original
// rules, ten cards each (the CEO's thirteen), two Searches printed, Redux decks untouched; every
// effect of the base cards has an engine handler, and a few of them are run end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, run, cardDef, next } from '../shared/engine/core.mjs';
import { CHARACTERS } from '../shared/data/cards.mjs';
import { ORIGINAL_CHARACTERS } from '../shared/data/original-characters.mjs';
import { describeCard } from '../shared/view.mjs';

const BASE = ['captain', 'pilot', 'scientist', 'scout', 'soldier', 'mechanic', 'ceo', 'android', 'psych', 'bounty', 'convict', 'medic'];

test('ORIG-DECK-01 the twelve base characters own an original deck: 10 cards, 2 Searches (CEO: 13, 1 Search)', () => {
    assert.deepEqual(Object.keys(ORIGINAL_CHARACTERS).sort(), [...BASE].sort());
    for (const id of BASE) {
        const cards = ORIGINAL_CHARACTERS[id].cards;
        const names = Object.values(cards).map(c => c.name);
        if (id === 'ceo') {
            assert.equal(names.length, 13, id);
            assert.equal(names.filter(n => n === 'Поиск').length, 1, id);
            assert.equal(names.filter(n => n === 'Защита').length, 2, id);
            assert.equal(names.filter(n => n === 'Атака робота').length, 2, id);
        } else {
            assert.equal(names.length, 10, id + ': ' + names.join(', '));
            assert.equal(names.filter(n => n === 'Поиск').length, 2, id);
        }
        for (const [k, c] of Object.entries(cards)) {
            assert.ok(c.name && c.text && c.effect, id + '.' + k);
            // Reactions are resolved by the engine's reaction windows (turn.mjs / combat.mjs), not by a card op.
            if (!c.reaction) assert.ok(typeof OPS['card.' + c.effect] === 'function', 'no handler for ' + id + '.' + k + ' (' + c.effect + ')');
        }
    }
});

test('ORIG-DECK-02 the original deck is dealt under the original rules only; Redux decks are untouched', () => {
    const orig = createGame({ seed: 'od', rules: 'original', players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'ceo' }] });
    const [s, c] = orig.players;
    assert.equal(s.deck.length + s.hand.length + s.discard.length, 10);
    assert.equal(c.deck.length + c.hand.length + c.discard.length, 13);
    assert.ok([...s.deck, ...s.hand].includes('soldier.search2#0'));
    assert.equal(cardDef(orig, 'soldier.burstFire#0').name, 'Стрельба очередью');
    assert.equal(cardDef(orig, 'soldier.aimedShot#0').effect, 'origAimedShot');
    assert.equal(describeCard('soldier.search2#0', 'original').name, 'Поиск');

    const redux = createGame({ seed: 'od', players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'ceo' }] });
    const all = [...redux.players[0].deck, ...redux.players[0].hand];
    assert.equal(all.length, Object.keys(CHARACTERS.soldier.cards).length);
    assert.ok(all.includes('soldier.myLittleFriend#0'));
    assert.ok(!all.includes('soldier.search2#0'));
    assert.equal(cardDef(redux, 'soldier.myLittleFriend#0').name, 'Моя крошка');
    assert.equal(cardDef(redux, 'soldier.burstFire#0'), undefined);
    // Redux data is not mutated by the original module.
    assert.equal(Object.keys(CHARACTERS.ceo.cards).length, 12);
});

function fresh() {
    const s = createGame({ seed: 'od-run', rules: 'original', players: [{ name: 'A', charId: 'captain' }, { name: 'B', charId: 'medic' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    return s;
}
/** Queue one step and drain it; the previous turn menu (a prompt) is dropped first. */
function execute(s, step) { s.prompt = null; s.resume = null; s.queue = []; next(s, step); run(s); }

test('ORIG-DECK-03 a few original effects run: Motivation draws for the room, Reload loads the revolver, Repairs fixes the room', () => {
    const s = fresh();
    const [cap, med] = s.players;
    med.room = cap.room;
    cap.hand = []; med.hand = [];
    execute(s, { op: 'card.origMotivation', player: cap.id });
    assert.equal(cap.hand.length, 1); assert.equal(med.hand.length, 1);

    const gun = cap.items.find(i => i.item === 'sixShooter'); gun.ammo = 2;
    execute(s, { op: 'card.origReload', player: cap.id });
    assert.equal(gun.ammo, 3);

    s.roomState[cap.room].malfunction = true;
    execute(s, { op: 'card.origRepairs', player: cap.id });
    assert.ok(s.prompt && s.prompt.options.some(o => o.id === 'malf'));
    execute(s, { ...s.resume, answer: 'malf' });
    assert.equal(s.roomState[cap.room].malfunction, false);
});

test('ORIG-DECK-04 Injection spends the injector and offers the printed choice', () => {
    const s = fresh();
    const [cap, med] = s.players;
    cap.room = med.room; cap.hand = ['captain.rest#0'];
    const inj = med.items.find(i => i.item === 'needleGun'); inj.ammo = 2;
    execute(s, { op: 'card.origInjection', player: med.id });
    assert.ok(s.prompt && s.prompt.options.length === 2, 'who');
    execute(s, { ...s.resume, answer: String(cap.id) });
    assert.equal(inj.ammo, 1);
    assert.deepEqual(s.prompt.options.map(o => o.id), ['draw', 'contam']);
    execute(s, { ...s.resume, answer: 'draw' });
    assert.equal(cap.hand.length, 4);
});
