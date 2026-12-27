// search-deck.test.mjs — Redux 15.1: a Search draws one Item per Room icon, the crew keeps one and
// the unchosen cards go to the *bottoms* of their decks (not back on top), and Rooms have no Item
// count at all. The original rules keep their limited pool of items per Room.
// Run: node --test nemesis/tools/search-deck.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, next, run } from '../shared/engine/core.mjs';
import { drawItem } from '../shared/engine/rooms.mjs';

function fresh(extra = {}) {
    const s = createGame({ seed: 'search-deck', draft: false, players: [{ name: 'A', charId: 'soldier' }], ...extra });
    s.queue = []; s.prompt = null; s.resume = null; s.phase = 'player'; s.fx = [];
    const p = s.players[0];
    p.status = 'active'; p.hand = ['a1', 'a2', 'a3'];
    // A generic corridor Slot room (the hibernatorium/cockpit have no printed item icons).
    p.room = Object.keys(s.ship.rooms).find(id => /^slot/.test(s.ship.rooms[id].kind || ''));
    s.roomState[p.room].explored = true;
    s.roomState[p.room].tile = 'comms';          // printed icons: red + yellow
    s.secret.tiles[p.room] = 'comms';
    for (const r of Object.values(s.roomState)) r.malfunction = false;
    return s;
}
function search(s) {
    s.prompt = null; s.queue = [];
    next(s, { op: 'card.search', player: s.players[0].id, then: { op: 'noop' } });
    run(s);
}
function choose(s, value) {
    assert.ok(s.prompt, 'an answerable prompt is expected');
    assert.equal(answer(s, s.prompt.player, s.prompt.id, value), true);
    run(s);
}

test('SEARCH-01: Redux Search keeps one card and puts the other under the bottom of its deck', () => {
    const s = fresh(), p = s.players[0];
    s.itemDecks.red = ['grenade', 'armor', 'detonator'];
    s.itemDecks.yellow = ['tools', 'cables', 'reagent'];
    s.itemDiscard.red = []; s.itemDiscard.yellow = [];
    search(s);
    assert.equal(s.prompt.options.length, 2, 'one card per printed icon: red + yellow');
    const yellowShown = s.prompt.options.find(o => o.item === 'tools');
    // Keep the red card; the yellow one must go under the yellow deck, behind everything else.
    const opts = s.prompt.options.map(o => o.item);
    const keepId = String(opts.indexOf('grenade'));
    choose(s, keepId);
    assert.equal(p.items.some(i => i.item === 'grenade'), true, 'the chosen card is gained');
    assert.deepEqual(s.itemDecks.red, ['armor', 'detonator'], 'the unchosen red card stays on top of its deck');
    assert.equal(s.itemDecks.yellow.at(-1), yellowShown.item, 'the unchosen yellow card went to the bottom');
    assert.equal(drawItem(s, 'red'), 'armor', 'the deck still deals from the top (index 0)');
});

test('SEARCH-02: Redux Rooms have no Item count — the same Room can be Searched again and again', () => {
    const s = fresh(), p = s.players[0];
    assert.equal(s.roomState[p.room].itemsLeft, undefined, 'no printed pool under the Redux rules');
    for (let round = 0; round < 3; round++) {
        s.itemDecks.red = ['grenade', 'armor', 'detonator', 'flashbang', 'taser', 'smg'];
        s.itemDecks.yellow = ['tools', 'cables', 'reagent', 'glowstick', 'ductTape', 'engineKey'];
        search(s);
        assert.equal(s.prompt.kind, 'choice', 'search ' + (round + 1) + ' still offers items');
        const id = String(s.prompt.options.findIndex(o => o.item === 'grenade'));
        choose(s, id);
        assert.equal(s.roomState[p.room].itemsLeft, undefined);
    }
    assert.equal(p.items.filter(i => i.item === 'grenade').length, 3, 'three searches, three cards');
});

test('SEARCH-03: original rules keep the printed pool of items per Room and empty it', () => {
    // Радиорубка is a YELLOW Room in the original game: one deck, no colour question at all.
    const s = fresh({ rules: 'original' }), p = s.players[0];
    s.roomState[p.room].tile = 'comms';
    s.roomState[p.room].itemsLeft = 2;
    s.itemDecks.red = ['grenade', 'armor', 'detonator', 'flashbang'];
    s.itemDecks.yellow = ['tools', 'cables', 'reagent', 'glowstick'];
    s.itemDecks.green = ['medkit', 'stimulants', 'reagent', 'tools'];
    const redBefore = s.itemDecks.red.length, greenBefore = s.itemDecks.green.length;
    search(s);
    assert.equal(s.roomState[p.room].itemsLeft, 1, 'the printed pool is spent by the Search');
    assert.equal(s.prompt.options.length, 2, 'the original Search draws two cards of the Room colour');
    assert.equal(s.prompt.options.every(o => o.tag === 'Жёлтые (техника)'), true, 'both cards come from the yellow deck');
    const offered = s.prompt.options.map(o => o.item);
    choose(s, '0');
    assert.equal(s.itemDecks.red.length, redBefore, 'the red deck is untouched: the Room is yellow');
    assert.equal(s.itemDecks.green.length, greenBefore);
    assert.equal(s.itemDecks.yellow.at(-1), offered[1], 'the unchosen card goes under the deck');
    s.log = [];
    search(s);
    assert.equal(s.roomState[p.room].itemsLeft, 0);
    choose(s, '0');
    s.log = [];
    search(s);
    assert.match(s.log.at(-1).text, /больше нет доступных предметов/);
    s.roomState[p.room].itemsLeft = 1;
    s.log = [];
    search(s);
    assert.equal(s.prompt.kind, 'choice', 'a restored pool makes the Room searchable again');
});

test('SEARCH-04: the original Room colour comes from the printed name band, not Redux icons', () => {
    const s = fresh({ rules: 'original' }), p = s.players[0];
    s.itemDecks.red = ['grenade', 'armor', 'detonator', 'flashbang'];
    s.itemDecks.yellow = ['tools', 'cables', 'reagent', 'glowstick'];
    s.itemDecks.green = ['medkit', 'stimulants', 'reagent', 'tools'];
    // A white Room (Каюты) lets the player pick any of the three decks.
    s.roomState[p.room].tile = 'cabins'; s.secret.tiles[p.room] = 'cabins';
    s.roomState[p.room].itemsLeft = 2;
    search(s);
    assert.deepEqual(s.prompt.options.map(o => o.id).sort(), ['green', 'red', 'yellow'], 'a white Room allows any deck');
    choose(s, 'green');
    assert.equal(s.prompt.options.length, 2);
    assert.equal(s.prompt.options.every(o => o.tag === 'Зелёные (медицина)'), true);
    // Улей cannot be searched at all in the original game.
    s.prompt = null; s.queue = [];
    s.roomState[p.room].tile = 'nest'; s.secret.tiles[p.room] = 'nest';
    s.roomState[p.room].itemsLeft = 2; s.log = [];
    search(s);
    assert.notEqual(s.prompt.kind, 'choice', 'no item picker opens in the Nest');
    assert.ok(!s.log.some(l => /обыскивает комнату/.test(l.text)), 'nothing was searched');
    assert.match(s.log.filter(l => /доступных предметов/.test(l.text)).at(-1).text, /больше нет доступных предметов/);
    assert.equal(s.roomState[p.room].itemsLeft, 2, 'the pool is not spent by a refused Search');
});
