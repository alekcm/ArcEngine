// The printed character traits that the engine enforces, one test per card.
// Source of wording: docs/texts/CARDS_ORIGINAL_CHAR_ITEMS_TRAITS_RU.md §4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, next, run, NOISE_DIE, BLUE_DIE } from '../shared/engine/core.mjs';
import { giveItem } from '../shared/engine/rooms.mjs';
import { buildMenu } from '../shared/engine/turn.mjs';
import { searchRoom } from '../shared/engine/items.mjs';
import { ROOM_TILES } from '../shared/ship.mjs';

/** Flip a tile face up on a room, the way exploration does. */
function reveal(s, roomId, tile) {
    s.roomState[roomId].explored = true;
    s.roomState[roomId].tile = tile;
    s.secret.tiles[roomId] = tile;
    return roomId;
}

function fresh(chars, seed = 'traitcards') {
    const s = createGame({ seed, draft: false, players: chars.map((charId, i) => ({ name: 'P' + i, charId })) });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    s.phase = 'player'; s.current = 0; s.firstPlayer = 0; s.turnCursor = 0; s.actionsLeft = 2;
    s.intruders = {}; s.fx = [];
    s.players.forEach((p, i) => {
        p.room = i ? '003' : '011'; p.status = 'active'; p.passed = false;
        p.hand = [p.charId + '.rest#0', p.charId + '.search#0'];
        p.deck = Array.from({ length: 8 }, (_, k) => p.charId + '.search#' + (k + 10));
        p.discard = []; p.wounds = []; p.health = 10;
    });
    return s;
}
const execute = (s, step) => { next(s, step); run(s); };
function choose(s, value) {
    assert.ok(s.prompt, 'a prompt is waiting');
    assert.equal(answer(s, s.prompt.player, s.prompt.id, value), true);
}
/** Answer every die prompt the flow raises (the table rolls physically, the test picks faces). */
function rollDice(s, combatFace = 6) {
    let guard = 0;
    while (s.prompt && s.prompt.kind === 'dice' && guard++ < 10) {
        const die = s.prompt.die;
        s.pendingRoll = { die, value: die === 'combat' ? combatFace : (die === 'noise' ? NOISE_DIE[0] : BLUE_DIE[0]) };
        choose(s, 'roll');
    }
}

test('Soldier «Натиск»: one Light Wound buys a third action, once per round', () => {
    const s = fresh(['soldier', 'scout']);
    const p = s.players[0];
    assert.ok(buildMenu(s, p).actions.some(a => a.id === 'surge'), 'the menu offers the surge');
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'surge' } });
    assert.equal(p.health, 9, '1 Light Wound');
    assert.equal(s.actionsLeft, 3, 'one more action');
    assert.ok(!buildMenu(s, p).actions.some(a => a.id === 'surge'), 'only once per round');
});

test('Scout «Собиратель»: a white Room gives one card from each deck, keeping one', () => {
    const s = fresh(['scout', 'soldier']);
    s.rules = 'original';
    const p = s.players[0];
    // a white Room: no item icon, so nothing could be drawn there without «Собиратель»
    const whiteTile = Object.keys(ROOM_TILES).find(t => (ROOM_TILES[t].items || []).length === 0
        && !['cockpit', 'hibernatorium', 'engine', 'visual'].includes(t) && ROOM_TILES[t].kind === undefined);
    const white = reveal(s, '005', whiteTile || 'defense');
    assert.ok(whiteTile, 'a white tile exists');
    s.roomState[white].itemsLeft = 3;
    p.room = white;
    searchRoom(s, p, { op: 'noop' });
    assert.ok(s.prompt, 'the picker opens');
    assert.equal(s.prompt.options.length, 3, 'one card from each of the three decks');
    const decks = new Set(s.prompt.options.map(o => o.tag));
    assert.equal(decks.size, 3, 'red, green and yellow');
    const before = p.hand.length;
    const kept = s.prompt.options[0].id;
    choose(s, kept);
    assert.ok(p.hand.length + p.items.length >= before, 'a card is kept');
});

test('Pilot «Авторизация»: the Bridge action toggles a door', () => {
    const s = fresh(['pilot', 'soldier']);
    const p = s.players[0];
    const bridge = Object.keys(s.ship.rooms).find(id => s.ship.rooms[id].kind === 'cockpit');
    assert.ok(bridge, 'the ship has a Bridge');
    p.room = bridge;
    execute(s, { op: 'room.action', player: p.id, tile: 'cockpit' });
    assert.ok(s.prompt, 'the Bridge asks what to do');
    assert.ok(s.prompt.options.some(o => o.id === 'door'), 'the Pilot sees the door option');
    choose(s, 'door');
    const doorId = s.prompt.options[0].id;
    const before = s.ship.corridors[doorId].door;
    choose(s, doorId);
    assert.notEqual(s.ship.corridors[doorId].door, before, 'the door changed state');
});

test('Medic «Альтруист»: treating another Character draws a card', () => {
    const s = fresh(['medic', 'soldier']);
    const medic = s.players[0], hurt = s.players[1];
    hurt.room = medic.room; hurt.wounds = ['arm']; hurt.health = 7;
    medic.hand.push('medic.fieldSurgery#0');
    s.actionsLeft = 2;
    execute(s, { op: 'turn.do', player: medic.id, answer: { action: 'card', cardId: 'medic.fieldSurgery#0' } });
    assert.ok(s.prompt, 'the Surgery asks whose wound to treat');
    const target = s.prompt.options.find(o => String(o.id).startsWith(hurt.id + ':'));
    assert.ok(target, 'the other Character is a legal target');
    const handBefore = medic.hand.length, deckBefore = medic.deck.length;
    choose(s, target.id);
    assert.ok(hurt.wounds.length === 0 || (hurt.dressed || []).length || hurt.light === 0, 'the wound was treated');
    assert.equal(medic.deck.length, deckBefore - 1, 'one Action card drawn from the deck');
    assert.ok(medic.hand.length >= handBefore, 'the card went to the hand');
});

test('Captain «Да сдохни ты уже!»: a Six-Shooter wound offers a free repeat shot', () => {
    const s = fresh(['captain', 'soldier']);
    const p = s.players[0];
    giveItem(s, p, 'sixShooter', 6);
    const gun = p.items.find(i => i.item === 'sixShooter');
    const it = { uid: 'trait-intruder-1', type: 'adult', room: p.room, hits: 0 };
    s.intruders[it.uid] = it;
    s.pendingRoll = { die: 'combat', value: 6 };
    execute(s, { op: 'shoot.fire', player: p.id, weapon: gun.uid, target: it.uid });
    assert.ok(s.prompt && s.prompt.options.some(o => o.id === 'again'), 'the repeat is offered after a wound');
    const ammo = gun.ammo;
    choose(s, 'again');
    // the free repeat is a real shot: it asks for the Battle die and spends one round
    assert.equal(s.prompt && s.prompt.kind, 'dice', 'the repeat rolls the Battle die');
    s.pendingRoll = { die: 'combat', value: 6 };
    choose(s, 'roll');
    assert.equal(gun.ammo, ammo - 1, 'the repeat spends a round');
    assert.ok(it.hits >= 2, 'and lands its own wound');
});

test('Psychologist «Я пойду с тобой»: she may follow for one Action card', () => {
    const s = fresh(['psych', 'soldier']);
    const psych = s.players[0], mover = s.players[1];
    psych.room = '011'; mover.room = '011';
    const dest = s.ship.rooms['011'].exits[0].to;
    s.ship.corridors[s.ship.rooms['011'].exits[0].corridor].door = 'open';
    execute(s, { op: 'move.chosen', player: mover.id, answer: dest });
    assert.ok(s.prompt && s.prompt.player === psych.id, 'the Psychologist is asked first');
    assert.ok(s.prompt.options.some(o => o.id === 'follow'));
    choose(s, 'follow');
    assert.ok(s.prompt && s.prompt.kind === 'cards', 'she pays with one Action card');
    choose(s, [psych.hand[0]]);
    rollDice(s);
    assert.equal(psych.room, dest, 'the Psychologist moved into the same Room');
    assert.equal(mover.room, dest, 'and the mover followed her');
    assert.equal(psych.hand.length, 1, 'the card was discarded');
});

test('traits that the engine enforces are declared in the data', async () => {
    const { CHARACTER_TRAITS } = await import('../shared/data/cards.mjs');
    for (const [id, key] of [['captain', 'sixShooterRepeat'], ['scout', 'gatherer'], ['soldier', 'surge'],
        ['pilot', 'bridgeDoor'], ['medic', 'altruist'], ['psych', 'followMove'], ['convict', 'fourWounds']]) {
        assert.ok(CHARACTER_TRAITS[id].mechanical.includes(key), id + ' › ' + key);
    }
});
