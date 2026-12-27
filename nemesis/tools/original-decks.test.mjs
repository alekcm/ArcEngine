// original-decks.test.mjs — the ORIGINAL (2018) crew Action decks: dealt only under the original
// rules, ten cards each (the CEO's thirteen), two Searches printed, Redux decks untouched; every
// effect of the base cards has an engine handler, and a few of them are run end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, run, cardDef, next, answer } from '../shared/engine/core.mjs';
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

test('SUPPORT-BELT-04 the Belt counts as shared ammo for Original Soldier Burst Fire', () => {
    const s = createGame({ seed: 'original-belt-burst-fire', rules: 'original', players: [{ name: 'Soldier', charId: 'soldier' }] });
    const p = s.players[0], rifle = p.items.find(i => i.item === 'origCombatRifle');
    rifle.ammo = 0;
    p.armor = { uid: 'original-burst-belt', item: 'autoloaderBelt', ammo: 3, broken: false };
    s.intruders = { target: { uid: 'target', type: 'adult', room: p.room, hits: 0 } };
    s.prompt = null; s.resume = null; s.queue = [];
    next(s, { op: 'card.origBurstFire', player: p.id }); run(s);
    assert.equal(s.prompt?.kind, 'dice', 'the Belt enables the Burst Fire shot with an empty magazine');
    assert.equal(p.armor.ammo, 1, 'two of three shared rounds are discarded for the bonus; one is reserved for the shot');
    assert.equal(answer(s, p.id, s.prompt.id, 'roll'), true); run(s);
    assert.equal(rifle.ammo, 0);
    assert.equal(p.armor.ammo, 0, 'the reserved final round is spent by the shot');
});

test('SUPPORT-BELT-10 shared Belt ammo pays the Original Suppressing Fire cost', () => {
    const s = createGame({ seed: 'original-belt-suppressing-fire', rules: 'original', players: [{ name: 'Soldier', charId: 'soldier' }] });
    const p = s.players[0], rifle = p.items.find(i => i.item === 'origCombatRifle'); rifle.ammo = 0;
    p.armor = { uid: 'suppressing-belt', item: 'autoloaderBelt', ammo: 1, broken: false };
    s.prompt = null; s.resume = null; s.queue = [];
    next(s, { op: 'card.origSuppressingFire', player: p.id }); run(s);
    assert.ok(s.prompt?.options.some(option => option.id === rifle.uid), 'shared ammo makes the Original card available');
    assert.equal(answer(s, p.id, s.prompt.id, rifle.uid), true); run(s);
    assert.equal(p.armor.ammo, 0);
});

test('SUPPORT-BELT-06 the Belt supplies ammo to the Original Medic Injection action', () => {
    const s = createGame({ seed: 'original-belt-injection', rules: 'original', players: [
        { name: 'Medic', charId: 'medic' }, { name: 'Soldier', charId: 'soldier' },
    ] });
    const medic = s.players.find(p => p.charId === 'medic');
    const gun = medic.items.find(i => i.item === 'origInjector');   // the printed 2018 «Иньектор»
    gun.ammo = 0;
    medic.armor = { uid: 'injection-belt', item: 'autoloaderBelt', ammo: 1, broken: false };
    s.prompt = null; s.resume = null; s.queue = [];
    next(s, { op: 'card.origInjection', player: medic.id }); run(s);
    assert.equal(s.prompt?.kind, 'choice', 'the Belt makes the empty Injector eligible');
    const target = s.players.find(p => p.id !== medic.id);
    assert.equal(answer(s, medic.id, s.prompt.id, String(target.id)), true); run(s);
    assert.equal(medic.armor.ammo, 0, 'using the Injection spends the shared Belt round');
    assert.ok(s.prompt?.options.some(option => option.id === 'draw'));
});

test('ORIG-DECK-03 a few original effects run: Motivation draws for the room, Reload loads the revolver, Repairs fixes the room', () => {
    const s = fresh();
    const [cap, med] = s.players;
    med.room = cap.room;
    cap.hand = []; med.hand = [];
    execute(s, { op: 'card.origMotivation', player: cap.id });
    assert.equal(cap.hand.length, 1); assert.equal(med.hand.length, 1);

    const gun = cap.items.find(i => i.item === 'origRevolver'); gun.ammo = 2;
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
    const inj = med.items.find(i => i.item === 'origInjector'); inj.ammo = 2;
    execute(s, { op: 'card.origInjection', player: med.id });
    assert.ok(s.prompt && s.prompt.options.length === 2, 'who');
    execute(s, { ...s.resume, answer: String(cap.id) });
    assert.equal(inj.ammo, 1);
    assert.deepEqual(s.prompt.options.map(o => o.id), ['draw', 'contam']);
    execute(s, { ...s.resume, answer: 'draw' });
    assert.equal(cap.hand.length, 4);
});
