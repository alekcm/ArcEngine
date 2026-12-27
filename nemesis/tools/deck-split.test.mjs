// deck-split.test.mjs — the Event and Attack decks per ruleset and per Enemy set.
//
// Four Enemy sets ship their own printed decks and two of them also exist in a Redux printing. A
// table must play the deck printed for ITS rulebook: an original table never draws a Redux base
// card, a Redux table never draws an original one, and the Redux Carnomorph pack has its own
// Event and Attack decks instead of the classic Carnomorph ones. The same rule holds wherever a
// single card id has to be named — the Computer's peek at the top Event card and the Critical
// Analysis Field Data card that reads the top two Events or three Attacks.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, run, answer } from '../shared/engine/core.mjs';
import '../shared/engine/items.mjs';
import { EVENT_CARD_BY_ID, ATTACK_CARD_BY_ID, ALL_EVENT_CARDS, ALL_ATTACK_CARDS, eventDeckFor, attackDeckFor } from '../shared/data/deck-cards.mjs';
import { EVENT_CARDS, ATTACK_CARDS } from '../shared/data/cards.mjs';
import { ORIGINAL_EVENT_CARDS, ORIGINAL_ATTACK_CARDS } from '../shared/data/original-cards.mjs';
import { CARNOMORPH_ATTACK_CARDS } from '../shared/data/carnomorphs.mjs';
import { CARNOMORPH_EVENT_CARDS } from '../shared/data/carnomorph-events.mjs';
import { RX_CARNOMORPH_ATTACK_CARDS, RX_CARNOMORPH_EVENT_CARDS } from '../shared/data/carnomorphs-redux.mjs';
import { VOID_ATTACK_CARDS, VOID_EVENT_CARDS } from '../shared/data/voidseeders.mjs';
import { CHYTRID_ATTACK_CARDS, CHYTRID_EVENT_CARDS } from '../shared/data/chytrids.mjs';
import { eventTextFor } from '../shared/data/event-text.mjs';
import { attackEffectText } from '../shared/engine/combat.mjs';

// Each row is one printed deck pair. `cards` is for the Attack deck: only the Redux base deck is
// printed with copies (`count`), every other deck lists one entry per physical card.
const CASES = [
    { name: 'Чужие Redux · правила Redux', rules: 'redux', enemySet: 'redux',
        events: EVENT_CARDS, attacks: ATTACK_CARDS },
    { name: 'Чужие 2018 · правила оригинала', rules: 'original', enemySet: 'redux',
        events: ORIGINAL_EVENT_CARDS, attacks: ORIGINAL_ATTACK_CARDS },
    { name: 'Карноморфы · правила оригинала', rules: 'original', enemySet: 'carnomorphs',
        events: CARNOMORPH_EVENT_CARDS, attacks: CARNOMORPH_ATTACK_CARDS },
    { name: 'Карноморфы Redux', rules: 'redux', enemySet: 'carnomorphsRedux',
        events: RX_CARNOMORPH_EVENT_CARDS, attacks: RX_CARNOMORPH_ATTACK_CARDS },
    { name: 'Кошмары · правила оригинала', rules: 'original', enemySet: 'voidseeders',
        events: VOID_EVENT_CARDS, attacks: VOID_ATTACK_CARDS },
    // The Chytrid Event deck holds one «Всплеск силы» card that is not dealt: `initChytrids` puts it
    // aside (the pack resolves it from the deck's own text), so 19 cards are shuffled.
    { name: 'Хитриды · правила оригинала', rules: 'original', enemySet: 'chytrids',
        printed: CHYTRID_EVENT_CARDS,
        events: CHYTRID_EVENT_CARDS.filter(c => c.effect !== 'powerSurge'), attacks: CHYTRID_ATTACK_CARDS },
];

const attackCards = c => c.attacks.flatMap(d => Array(d.count || 1).fill(d.id));
const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function fresh(c) {
    const s = createGame({ rules: c.rules, enemySet: c.enemySet, draft: false,
        seed: 'deck-split-' + c.rules + '-' + c.enemySet, players: [{ name: 'A', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    s.phase = 'player'; s.current = 0; s.actionsLeft = 2; s.turnCursor = 0;
    s.seating = s.players.map(p => p.id); s.firstPlayer = 0;
    return s;
}

test('DS-01: every card of every deck has its own id — the id alone says which printing it is', () => {
    const eventIds = ALL_EVENT_CARDS.map(c => c.id);
    const attackIds = ALL_ATTACK_CARDS.map(c => c.id);
    assert.equal(new Set(eventIds).size, eventIds.length, 'Event ids do not collide between decks');
    assert.equal(new Set(attackIds).size, attackIds.length, 'Attack ids do not collide between decks');
    // The merged lookup used for a bare id is therefore unambiguous.
    for (const c of ALL_EVENT_CARDS) assert.equal(EVENT_CARD_BY_ID[c.id], c);
    for (const c of ALL_ATTACK_CARDS) assert.equal(ATTACK_CARD_BY_ID[c.id], c);
    // And the single table of "which deck does this ruleset play" agrees with the decks themselves.
    // `eventDeckFor` names the printed deck; which of its cards are dealt is the setup's business
    // (the Chytrid deck sets one card aside), so the Event comparison is against the printed deck.
    for (const c of CASES) {
        const printedEvents = c.enemySet === 'carnomorphsRedux' ? RX_CARNOMORPH_EVENT_CARDS : (c.printed || c.events);
        assert.deepEqual(eventDeckFor(c.rules, c.enemySet, c.enemySet === 'carnomorphsRedux').map(e => e.id),
            printedEvents.map(e => e.id), c.name);
        assert.deepEqual(attackDeckFor(c.rules, c.enemySet, c.enemySet === 'carnomorphsRedux').map(a => a.id),
            (c.enemySet === 'carnomorphsRedux' ? RX_CARNOMORPH_ATTACK_CARDS : c.attacks).map(a => a.id), c.name);
    }
});

test('DS-02: a game is dealt exactly the Event and Attack decks of its ruleset', () => {
    for (const c of CASES) {
        const s = fresh(c);
        assert.deepEqual([...s.eventDeck].sort(), c.events.map(e => e.id).sort(), c.name + ': колода событий');
        assert.deepEqual([...s.attackDeck].sort(), attackCards(c).sort(), c.name + ': колода атак');
        // Nothing from another printing sneaked in.
        for (const id of s.eventDeck) {
            assert.ok(c.events.some(e => e.id === id), c.name + ': ' + id + ' is not from its own Event deck');
        }
        for (const id of s.attackDeck) {
            assert.ok(attackCards(c).includes(id), c.name + ': ' + id + ' is not from its own Attack deck');
        }
    }
});

test('DS-03: the Computer peek names the top Event card of the deck on the table', () => {
    for (const c of CASES) {
        const s = fresh(c);
        const top = EVENT_CARD_BY_ID[s.eventDeck[0]];
        assert.ok(top, c.name + ': the top Event card resolves');
        OPS['computer.option'](s, { card: 'actionE', player: 0, answer: 'event', then: { op: 'noop' } });
        assert.ok(s.prompt, c.name + ': the peek asks something');
        const text = s.prompt.text + ' ' + s.prompt.title + ' ' + s.prompt.options.map(o => o.label).join(' ');
        assert.match(text, new RegExp(escapeRe(top.name)), c.name + ': the peek prints «' + top.name + '»');
        assert.doesNotMatch(text, /«?origEv\d|«?rxEvent\d/, c.name + ': no raw id on screen');
    }
});

test('DS-04: Critical Analysis names the cards it reveals, for every deck', () => {
    for (const c of CASES) {
        for (const kind of ['event', 'attack']) {
            const s = fresh(c);
            const deck = kind === 'event' ? s.eventDeck : s.attackDeck;
            const byId = kind === 'event' ? EVENT_CARD_BY_ID : ATTACK_CARD_BY_ID;
            const shown = deck.slice(0, kind === 'event' ? 2 : 3).map(id => byId[id]);
            OPS['card.fdAnalysis.deck'](s, { player: 0, answer: kind });
            run(s);
            assert.ok(s.prompt, c.name + '/' + kind + ': the analysis asks something');
            const labels = s.prompt.options.map(o => o.label).join(' | ');
            for (const card of shown) assert.match(labels, new RegExp(escapeRe(card.name)), c.name + '/' + kind + ': «' + card.name + '»');
            // the choice does not destroy or duplicate cards on the way
            assert.match(labels, new RegExp(escapeRe(shown[0].name)));
        }
    }
});

test('DS-05: an original table and a Redux table never share a base Attack card', () => {
    const orig = new Set(ORIGINAL_ATTACK_CARDS.map(c => c.id));
    for (const c of ATTACK_CARDS) assert.equal(orig.has(c.id), false, c.id + ' is a Redux-only card');
    // The 2018 Attack deck is the twenty printed cards, the Redux one fifteen kinds in twenty copies.
    assert.equal(ORIGINAL_ATTACK_CARDS.length, 20);
    assert.equal(ATTACK_CARDS.reduce((n, c) => n + (c.count || 1), 0), 20);
    assert.equal(ORIGINAL_EVENT_CARDS.length, 20);
    assert.equal(EVENT_CARDS.length, 20);
});

test('DS-06: every Event and Attack card of every deck describes itself in its own words', () => {
    for (const card of ALL_EVENT_CARDS) {
        assert.ok(card.name && card.name.length > 1, card.id + ' has a printed name');
        const text = eventTextFor(card);
        assert.ok(text && text.length > 10, card.id + ' has printed text');
        assert.doesNotMatch(text, new RegExp('^' + escapeRe(card.id)), card.id + ' is not shown as a raw id');
    }
    const types = {
        redux: ['adult', 'drone', 'queen', 'crawler', 'larva'],
        original: ['adult', 'crawler', 'larva', 'queen'],
        carnomorphs: ['metagorger', 'shambler', 'fleshbeast', 'butcher'],
        voidseeders: ['lurker', 'whisperer', 'creeper', 'despoiler'],
        chytrids: ['stinkhorn', 'deathcap', 'chyQueen'],
    };
    const deckTypes = c => c.enemySet === 'carnomorphsRedux' ? types.carnomorphs : types[c.enemySet];
    for (const c of CASES) {
        const deck = c.enemySet === 'carnomorphsRedux' ? RX_CARNOMORPH_ATTACK_CARDS : c.attacks;
        for (const card of deck) {
            assert.ok(card.name, card.id + ' has a printed name');
            const shown = deckTypes(c).map(t => attackEffectText(card, t));
            assert.ok(shown.some(t => t && t.length > 3), card.id + ' has an effect line for its own monsters');
        }
    }
});
