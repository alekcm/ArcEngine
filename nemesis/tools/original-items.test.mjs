// original-items.test.mjs — the printed 2018 cards of the Android and of the Quest Item Deck.
// Data: docs/texts/CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md (read off the printed faces and shirts).
// Redux keeps its own cards and its own activation hoops; an original table follows the print.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, run, spawnIntruder } from '../shared/engine/core.mjs';
import { origPowerSourceCheck } from '../shared/engine/original.mjs';
import '../shared/engine/items.mjs';
import { ITEMS, CHARACTERS } from '../shared/data/cards.mjs';
import { ORIGINAL_CHARACTERS } from '../shared/data/original-characters.mjs';

function originalGame(charId = 'android', seed = 'orig-items', players = 1) {
    const chars = [charId, 'soldier', 'scout', 'mechanic', 'pilot'].slice(0, players);
    const s = createGame({ rules: 'original', enemySet: 'redux', seed,
        players: chars.map((c, i) => ({ name: 'P' + i, charId: c })) });
    s.queue = []; s.prompt = null; s.resume = null; s.firstContact = true;
    return s;
}
function reduxGame(charId = 'android') {
    const s = createGame({ rules: 'redux', enemySet: 'redux', seed: 'redux-items', players: [{ name: 'A', charId }] });
    s.queue = []; s.prompt = null; s.resume = null;
    return s;
}
/** Stand the character in a revealed Room (optionally clearing the Malfunction marker). */
function place(s, roomId, tile) {
    const p = s.players[0];
    p.room = roomId; s.roomState[roomId].tile = tile; s.roomState[roomId].explored = true;
    s.roomState[roomId].malfunction = false;
    return p;
}

test('OI-01: the original Android carries its printed weapon and its two Quest Items', () => {
    const s = originalGame('android'), p = s.players[0];
    // Start gear: «Встроенное оружие» (energy weapon, БОЕЗАПАС 3) instead of the Redux Arm Gun,
    // plus the printed Trait card.
    const gun = p.items.find(i => i.item === 'origArmWeapon');
    assert.ok(gun, 'the built-in weapon is dealt');
    assert.equal(gun.ammo, 3, 'it starts with its printed 3 ammo');
    assert.equal(ITEMS.origArmWeapon.weapon.energy, true, 'it is an energy weapon');
    assert.equal(ITEMS.origArmWeapon.noDrop, true, 'it cannot be traded or dropped');
    assert.ok(!p.items.some(i => i.item === 'armGun'), 'the Redux Arm Gun is replaced, not added');
    // Quest Items: «Источник питания» and «Модуль деактивации» replace the Redux UPS.
    assert.deepEqual(p.quests.map(q => q.item), ['powerSource', 'deactivationModule']);
    assert.ok(!p.quests.some(q => q.item === 'ups'), 'no Redux UPS on an original table');
    assert.equal(p.quests.every(q => q.open === false), true, 'both start face down');
    assert.equal(p.quests.find(q => q.item === 'deactivationModule').charge, 3, 'БОЕЗАПАС: 3');
    // A Redux table is untouched.
    const r = reduxGame('android');
    assert.deepEqual(r.players[0].quests.map(q => q.item), ['ups']);
    assert.ok(r.players[0].items.some(i => i.item === 'armGun'));
});

test('OI-02: the transcribed quest pairs replace the Redux ones for those five characters', () => {
    const pairs = {
        ceo: ['evacCodes', 'navCodes'],
        psych: ['spyDrone', 'emotionScanner'],
        bounty: ['searchMode', 'attackMode'],
        convict: ['origPipe', 'cyberProsthetic'],
        medic: ['origSurgeonKit', 'origStimulants'],
    };
    for (const [charId, keys] of Object.entries(pairs)) {
        assert.deepEqual(ORIGINAL_CHARACTERS[charId].items.questItems, keys, charId + ' deals its printed pair');
        const s = originalGame(charId);
        assert.deepEqual(s.players[0].quests.map(q => q.item), keys);
        // Characters whose printed cards are not transcribed keep the Redux card they had.
        assert.deepEqual(CHARACTERS[charId].questItems.length >= 1, true);
    }
    // Every printed card names a slot and a way to be activated.
    for (const k of Object.keys(ITEMS).filter(x => ITEMS[x].origOnly && ITEMS[x].quest)) {
        const d = ITEMS[k];
        assert.ok(['weapon', 'armor', 'item', 'passive'].includes(d.slot), k + ' has a slot');
        assert.ok(d.questRoom || d.questEnergy || d.questDiscard || d.questTime,
            k + ' says how it is activated (Room, a discarded card, or a Time division)');
        assert.match(d.text, /Квестовый предмет/, k + ' carries its printed text');
    }
    // The printed shirts that name a discarded card are engine conditions, not prose.
    assert.equal(ITEMS.searchMode.questDiscard, 'tools');
    assert.equal(ITEMS.deactivationModule.questEnergy, true);
});

test('OI-03: the printed activation conditions work, and Redux hoops are gone', () => {
    // «Источник питания»: activate in the Generator — Intruders in the Room are not a Redux obstacle.
    const s = originalGame('android'), p = place(s, '002', 'generator');
    p.status = 'active';
    s.time = 5; // the shirt also names «деление №5»
    spawnIntruder(s, 'adult', '002');
    OPS['quest.open'](s, { op: 'quest.open', player: p.id, uid: p.quests[0].uid, then: { op: 'noop' } });
    assert.equal(p.quests[0].open, true, 'the Generator activation is enough');
    assert.ok(p.items.some(i => i.item === 'powerSource'), 'an open passive card lies in the pack');
    assert.equal(p.quests[0].charge, undefined);

    // A wrong Time division refuses just as a wrong Room does.
    const s3 = originalGame('android'), r = place(s3, '002', 'generator');
    r.status = 'active';
    OPS['quest.open'](s3, { op: 'quest.open', player: r.id, uid: r.quests[0].uid, then: { op: 'noop' } });
    assert.equal(r.quests[0].open, false, 'division №5 only');
    assert.ok(s3.log.some(l => /делении №5/.test(l.text)));
    // The same activation in the WRONG Room still refuses.
    const s2 = originalGame('android'), q = place(s2, '003', 'laboratory');
    q.status = 'active'; s2.time = 5;
    OPS['quest.open'](s2, { op: 'quest.open', player: q.id, uid: q.quests[0].uid, then: { op: 'noop' } });
    assert.equal(q.quests[0].open, false);
    assert.ok(s2.log.some(l => /открывается только в комнате/.test(l.text)));

    // «Режим поиска» prints «сбросьте Инструменты»: an empty pack refuses, Tools allow it.
    const s4 = originalGame('bounty'), b = place(s4, '002', 'laboratory');
    b.status = 'active';
    const searchMode = b.quests.find(x => x.item === 'searchMode');
    OPS['quest.open'](s4, { op: 'quest.open', player: b.id, uid: searchMode.uid, then: { op: 'noop' } });
    assert.equal(searchMode.open, false, 'no Tools, no activation');
    b.items.push({ uid: 'tools1', item: 'tools' });
    OPS['quest.open'](s4, { op: 'quest.open', player: b.id, uid: searchMode.uid, then: { op: 'noop' } });
    assert.equal(searchMode.open, true, 'the printed «сбросьте Инструменты» is paid');
    assert.ok(!b.items.some(i => i.uid === 'tools1'), 'the Tools card is discarded');
});

test('OI-04: «Источник питания» ends the Android’s game on division №3 of the Time track', () => {
    const s = originalGame('android'), p = place(s, '002', 'generator');
    p.status = 'active';
    // A closed Quest Item is only a card on the table: it kills nobody.
    s.time = 3;
    origPowerSourceCheck(s);
    assert.equal(p.status, 'active', 'a closed card has no effect');
    // Flipped open, the printed clock starts: the marker on №3 is the end of the Android's game.
    p.items.push({ uid: 'ps1', item: 'powerSource', charge: 0, quest: true });
    origPowerSourceCheck(s);
    assert.equal(p.status, 'dead');
    assert.ok(s.log.some(l => /Источник питания.*деление №3/.test(l.text)), 'the table sees why');
    // Division №4 is not №3.
    const s2 = originalGame('android'), q = s2.players[0];
    q.items.push({ uid: 'ps2', item: 'powerSource', charge: 0, quest: true });
    s2.time = 4;
    origPowerSourceCheck(s2);
    assert.equal(q.status, 'active');
});

test('OI-05: «Модуль деактивации» ignores one Event-Phase attack for a card and 1 energy', () => {
    const s = originalGame('android'), p = place(s, '003', 'laboratory');
    p.status = 'active';
    p.items.push({ uid: 'mod1', item: 'deactivationModule', charge: 3, quest: true });
    p.hand = ['android.search#0', 'android.belay#0'];
    const it = spawnIntruder(s, 'adult', p.room);
    p.health = 10;
    s.phase = 'event';
    OPS.attack(s, { op: 'attack', player: p.id, intruder: it.uid, context: 'phase' });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'choice');
    const opt = s.prompt.options.find(o => o.id === 'module');
    assert.ok(opt, 'the module is offered as a reaction: ' + s.prompt.options.map(o => o.id).join(','));
    assert.match(opt.label, /1\/3|3\/3/);
    const handBefore = p.hand.length;
    // Answer the window directly: the Event Phase itself is not part of this test.
    const resume = s.resume;
    s.prompt = null;
    OPS['attack.reaction'](s, { ...resume, answer: 'module' });
    const mod = p.items.find(i => i.uid === 'mod1');
    assert.equal(mod.charge, 2, 'one energy of the БОЕЗАПАС is spent');
    assert.equal(p.hand.length, handBefore - 1, 'one Action card is discarded');
    assert.equal(p.health, 10, 'the attack is ignored');
    // Outside the Event Phase the printed reaction is not offered.
    const s2 = originalGame('android'), q = place(s2, '003', 'laboratory');
    q.status = 'active'; q.items.push({ uid: 'mod2', item: 'deactivationModule', charge: 3, quest: true });
    q.hand = ['android.search#0'];
    const it2 = spawnIntruder(s2, 'adult', q.room);
    s2.phase = 'player';
    OPS.attack(s2, { op: 'attack', player: q.id, intruder: it2.uid, context: 'phase' });
    run(s2);
    assert.ok(!(s2.prompt && s2.prompt.options || []).some(o => o.id === 'module'), 'the card names the Event Phase only');
});
