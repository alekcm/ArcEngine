// original-item-decks.test.mjs — the printed 2018 Item decks and the cards the Redux print does not
// have. Composition: green 30 / yellow 30 / red 30 / blue (Crafted) 12, per-card copies from the
// published card list of the base game. Texts: docs/texts/CARDS_ORIGINAL_ITEMS_RU.md.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, next, run, answer, spawnIntruder, ORIGINAL_COMBAT_DIE } from '../shared/engine/core.mjs';
import { originalDealHits } from '../shared/engine/original.mjs';
import '../shared/engine/items.mjs';
import { ITEMS } from '../shared/data/cards.mjs';

function game(rules, charId = 'soldier', players = 1) {
    const chars = [charId, 'scout', 'mechanic', 'pilot'].slice(0, players);
    const s = createGame({ rules, enemySet: 'redux', draft: false, seed: 'orig-decks-' + rules,
        players: chars.map((c, i) => ({ name: 'P' + i, charId: c })) });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    s.phase = 'player'; s.current = 0; s.firstPlayer = 0; s.actionsLeft = 2;
    s.turnCursor = 0; s.seating = s.players.map(p => p.id);
    return s;
}
function inst(s, item, extras = {}) {
    const d = ITEMS[item];
    return { uid: 'it-' + (++s.itemSeq), item, broken: false,
        ...(d.weapon ? { ammo: d.weapon.max } : {}), ...extras };
}
function use(s, p, item, then = { op: 'noop' }) {
    next(s, { op: 'item.use', player: p.id, uid: item.uid, then });
    run(s);
}
function pick(s, value) {
    assert.ok(s.prompt, 'the card must ask something');
    assert.equal(answer(s, s.prompt.player, s.prompt.id, value), true, 'answer ' + JSON.stringify(value));
    run(s);
}
const reveal = (s, id, tile) => { s.roomState[id].explored = true; s.roomState[id].tile = tile; };
function moveTo(s, p, tile) {
    const room = Object.keys(s.ship.rooms).find(r => !['cockpit', 'engine', 'hibernatorium'].includes(s.ship.rooms[r].kind) && !s.roomState[r].tile);
    p.room = room; reveal(s, room, tile);
    return room;
}
const copies = (s, deck, key) => s.itemDecks[deck].filter(k => k === key).length;

test('OD-01: the original Search decks are the printed 30/30/30/12 with the printed copies', () => {
    const s = game('original');
    assert.equal(s.itemDecks.green.length, 30);
    assert.equal(s.itemDecks.yellow.length, 30);
    assert.equal(s.itemDecks.red.length, 30);
    assert.equal(s.itemDecks.blue.length, 12);
    // Cards that exist in both prints keep the printed multiplicities of the 2018 deck.
    assert.equal(copies(s, 'green', 'medkit'), 7);
    assert.equal(copies(s, 'green', 'synthFood'), 5);
    assert.equal(copies(s, 'green', 'adrenaline'), 3);
    assert.equal(copies(s, 'green', 'origBandages'), 7);
    assert.equal(copies(s, 'green', 'origAlcohol'), 3);
    assert.equal(copies(s, 'green', 'origMilitaryDrugs'), 2);
    assert.equal(copies(s, 'yellow', 'tools'), 6);
    assert.equal(copies(s, 'yellow', 'origChemicals'), 7);
    assert.equal(copies(s, 'yellow', 'nemesisPlans'), 1);
    assert.equal(copies(s, 'yellow', 'origSpaceSuit'), 1);
    assert.equal(copies(s, 'red', 'energyCharge'), 11);
    assert.equal(copies(s, 'yellow', 'energyCharge'), 3, 'the Energy Charge is printed in the Red AND Yellow deck');
    assert.equal(copies(s, 'green', 'origClothing'), 3);
    assert.equal(copies(s, 'yellow', 'origClothing'), 3, 'Clothes are printed in the Green AND Yellow deck');
    assert.equal(copies(s, 'red', 'grenade'), 4);
    assert.equal(copies(s, 'red', 'origReconDrone'), 3);
    assert.equal(copies(s, 'red', 'origSmokeGrenade'), 3);
    assert.equal(copies(s, 'red', 'origDecoy'), 2);
    assert.equal(copies(s, 'blue', 'craftFlamethrower'), 3);
    // Copies that only the Redux print has never show up on an original table.
    for (const key of ['caffeine', 'autodoc', 'antiseptic', 'stapler', 'supportCrate', 'armor', 'flashbang',
        'logCodes', 'detonator', 'cables', 'engineKey', 'glowstick', 'reagent']) {
        const deck = ITEMS[key].deck;
        assert.equal(copies(s, deck, key), 0, key + ' is not in the original game');
    }
});

test('OD-02: a Redux table keeps its own decks and never sees an original-only card', () => {
    const s = game('redux');
    assert.equal(s.itemDecks.green.length, 30);
    assert.equal(copies(s, 'green', 'caffeine'), ITEMS.caffeine.count);
    const orig = Object.keys(ITEMS).filter(k => ITEMS[k].origOnly);
    for (const key of orig) {
        const deck = ITEMS[key].deck;
        if (s.itemDecks[deck]) assert.equal(copies(s, deck, key), 0, key + ' must stay out of Redux');
    }
});

test('OD-03: printed «Бинты» offer "dress one Serious Wound" or "heal all Light Wounds"', () => {
    const s = game('original'), p = s.players[0];
    p.wounds = ['arm'];
    const band = inst(s, 'origBandages');
    p.items.push(band);
    use(s, p, band);
    const labels = s.prompt.options.map(o => o.label).join(' | ');
    assert.match(labels, /Вылечить все лёгкие травмы/);
    assert.match(labels, /Обработать травму/);
    pick(s, s.prompt.options.find(o => o.id.startsWith('w:')).id);
    assert.deepEqual(p.dressed, ['arm'], 'the wound is dressed, not cured');
});

test('OD-04: printed «Алкоголь» scans one Contamination card of your hand', () => {
    // A clean card is removed for good.
    const s = game('original'), p = s.players[0];
    p.hand = ['contam#1', p.hand[0]];
    s.secret.contamInfected['contam#1'] = false;
    const alc = inst(s, 'origAlcohol');
    p.items.push(alc);
    use(s, p, alc);
    pick(s, ['contam#1']);
    assert.equal(p.hand.includes('contam#1'), false);
    assert.ok(s.log.some(l => /чистая/.test(l.text)));
    // An INFECTED card is replaced by a new Contamination card (no Larva — FAQ).
    const r = game('original'), q = r.players[0];
    q.hand = ['contam#9'];
    r.secret.contamInfected['contam#9'] = true;
    const alc2 = inst(r, 'origAlcohol');
    q.items.push(alc2);
    use(r, q, alc2);
    pick(r, ['contam#9']);
    assert.equal(q.hand.includes('contam#9'), false, 'the scanned card leaves the hand');
    assert.ok(q.discard.some(c => c.startsWith('contam#')), 'a new Contamination card is taken');
    assert.equal(q.larva, false, 'Alcohol never gives a Larva');
});

test('OD-05: printed «Одежда» removes Slime or dresses a Serious Wound', () => {
    const s = game('original'), p = s.players[0];
    p.slime = true;
    p.wounds = ['leg'];
    const cloth = inst(s, 'origClothing');
    p.items.push(cloth);
    use(s, p, cloth);
    pick(s, 'slime');
    assert.ok(!p.slime, 'the Slime marker is gone');
});

test('OD-06: printed «Военные препараты» discard any number of cards and draw one more', () => {
    const s = game('original'), p = s.players[0];
    while (p.hand.length < 5) p.hand.push('scout.search#0');
    const drugs = inst(s, 'origMilitaryDrugs');
    p.items.push(drugs);
    const before = p.hand.length;
    use(s, p, drugs);
    assert.equal(s.prompt.kind, 'cards');
    assert.equal(s.prompt.min, 0, 'discarding nothing is legal');
    pick(s, p.hand.slice(0, 2));
    assert.equal(p.hand.length, before - 2 + 3, 'two discarded, three drawn');
});

test('OD-07: printed «Приманка» lures the Intruders of the neighbouring Rooms', () => {
    const s = game('original'), p = s.players[0];
    const nbrs = s.ship.rooms[p.room].exits.map(e => e.to);
    const a = spawnIntruder(s, 'adult', nbrs[0]);
    const b = spawnIntruder(s, 'crawler', nbrs[nbrs.length - 1]);
    const decoy = inst(s, 'origDecoy');
    p.items.push(decoy);
    use(s, p, decoy);
    const dest = s.prompt.rooms.find(r => r !== nbrs[0] && r !== nbrs[nbrs.length - 1]) || s.prompt.rooms[0];
    pick(s, dest);
    assert.equal(s.intruders[a.uid].room, dest);
    assert.equal(s.intruders[b.uid].room, dest);
});

test('OD-08: printed «Увеличенный магазин» adds 2 ammo and raises the capacity by 2', () => {
    // The Captain's printed Revolver is not an energy weapon, so the Android's arm weapon is the
    // only gun the magazine can attach to (a crew member with an energy weapon would be asked).
    const s = game('original', 'captain'), p = s.players[0];
    const gun = inst(s, 'origArmWeapon', { ammo: 0 });
    const mag = inst(s, 'origExtendedMag');
    p.items.push(gun, mag);
    use(s, p, mag);
    assert.equal(gun.ammoMaxBonus, 2);
    assert.equal(gun.ammo, 2);
    assert.equal(p.items.some(i => i.item === 'origExtendedMag'), false, 'the card is attached, not kept');
});

test('OD-09: printed «Химикаты» reload the Flamethrower, nothing else', () => {
    const s = game('original'), p = s.players[0];
    const flamer = inst(s, 'craftFlamethrower', { ammo: 0 });
    const chem = inst(s, 'origChemicals');
    p.items.push(flamer, chem);
    use(s, p, chem);
    assert.equal(flamer.ammo, ITEMS.craftFlamethrower.weapon.max);
});

test('OD-10: printed «Скафандр» moves through a Yellow Room and costs the whole hand', () => {
    const s = game('original'), p = s.players[0];
    const here = moveTo(s, p, 'generator');
    const other = Object.keys(s.ship.rooms).find(r => r !== here && !s.roomState[r].tile
        && !['cockpit', 'engine', 'hibernatorium'].includes(s.ship.rooms[r].kind));
    reveal(s, other, 'comms');
    p.hand = ['scout.search#0', 'scout.reconnaissance#0'];
    const suit = inst(s, 'origSpaceSuit');
    p.items.push(suit);
    use(s, p, suit);
    assert.deepEqual(s.prompt.rooms, [other], 'only Yellow Rooms are offered');
    pick(s, other);
    assert.equal(p.room, other);
    assert.equal(p.hand.length, 0, 'every Action card is discarded');
});

test('OD-11: «Прототип: дробовик» always wounds and adds one on a crosshair', () => {
    const s = game('original'), p = s.players[0];
    const it = spawnIntruder(s, 'adult', p.room);
    const gun = inst(s, 'origProtoShotgun', { ammo: 2 });
    p.items.push(gun);
    originalDealHits(s, p, s.intruders[it.uid], 1, 0, { weapon: gun, die: ORIGINAL_COMBAT_DIE, forcedRoll: 'adult' });
    assert.equal(s.intruders[it.uid].hits, 1, 'the Adult face wounds an Adult anyway');
    // The blank (solid red) face is the one face that may deal nothing.
    const it2 = spawnIntruder(s, 'adult', p.room);
    originalDealHits(s, p, s.intruders[it2.uid], 1, 0, { weapon: gun, die: ORIGINAL_COMBAT_DIE, forcedRoll: 'miss' });
    assert.equal(s.intruders[it2.uid].hits, 0, 'the blank face still deals nothing');
});

test('OD-12: «Прототип: винтовка» trades one extra ammo for one extra Wound on a double crosshair', () => {
    const s = game('original'), p = s.players[0];
    const it = spawnIntruder(s, 'adult', p.room);
    const gun = inst(s, 'origProtoRifle', { ammo: 6 });
    p.items.push(gun);
    originalDealHits(s, p, s.intruders[it.uid], 1, 0, { weapon: gun, die: ORIGINAL_COMBAT_DIE, forcedRoll: 'two' });
    assert.equal(s.intruders[it.uid].hits, 3, '2 wounds from the face + 1 bought with ammo');
    assert.equal(gun.ammo, 5, 'the extra round is spent on top of the shot itself');
});
