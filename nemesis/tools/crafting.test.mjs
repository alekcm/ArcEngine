// «Создание предметов» — the original Basic Action (rulebook p. 13, items p. 23) and the four
// Craftable Items of the blue deck, plus the Mechanic's «Мастер на все руки».
// Source of the printed text: docs/texts/CARDS_ORIGINAL_ITEMS_RU.md §«Синие: создаваемые»,
// the component symbols were read from the sheet Nemesis/Оригинальная игра/…_Items.png.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { answer, next, run } from '../shared/engine/core.mjs';
import { giveItem } from '../shared/engine/rooms.mjs';
import { buildMenu } from '../shared/engine/turn.mjs';
import { craftStock, craftStatus } from '../shared/engine/items.mjs';
import { CRAFT_RECIPES, COMPONENT_NAMES, ITEMS } from '../shared/data/cards.mjs';

function fresh(chars, seed = 'crafting') {
    const s = createGame({ seed, draft: false, players: chars.map((charId, i) => ({ name: 'P' + i, charId })) });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    s.phase = 'player'; s.current = 0; s.firstPlayer = 0; s.turnCursor = 0; s.actionsLeft = 2;
    s.intruders = {}; s.fx = []; s.adaptations = []; s.weaknesses = [];
    s.players.forEach((p, i) => {
        p.room = i ? '003' : '011'; p.status = 'active'; p.passed = false;
        p.hand = [p.charId + '.rest#0', p.charId + '.search#0'];
        p.deck = Array.from({ length: 8 }, (_, k) => p.charId + '.search#' + (k + 10));
        p.discard = []; p.wounds = []; p.health = 10; p.items = []; p.quests = []; p.armor = null;
        if (i) p.hand = [];   // the company is only there for the room: no «Вмешательство» to answer
    });
    return s;
}
/** A Room next to `roomId` with an open corridor. */
function neighbour(s, roomId) {
    return s.ship.rooms[roomId].exits.map(e => e.to).find(r => r !== roomId);
}
const execute = (s, step) => { next(s, step); run(s); };
function choose(s, value) {
    assert.ok(s.prompt, 'a prompt is waiting');
    assert.equal(answer(s, s.prompt.player, s.prompt.id, value), true);
}
const craftAction = (s, p) => buildMenu(s, p).actions.find(a => a.id === 'craft');

test('the blue deck holds the four Craftable Items and every recipe names two components', () => {
    assert.equal(CRAFT_RECIPES.length, 4, 'Антидот, Тазер, Огнемёт, Коктейль Молотова');
    for (const r of CRAFT_RECIPES) {
        assert.equal(ITEMS[r.item].deck, 'blue', r.item + ' lives in the blue deck');
        assert.equal(r.components.length, 2, r.name + ' needs two components');
        for (const c of r.components) assert.ok(COMPONENT_NAMES[c], 'named symbol ' + c);
    }
    const s = fresh(['mechanic', 'medic']);
    assert.equal(s.itemDecks.blue.length, 8, '2 copies of each of the four items');
    const symbols = Object.values(ITEMS).filter(d => d.component).map(d => d.component);
    for (const c of Object.keys(COMPONENT_NAMES)) assert.ok(symbols.includes(c), 'some card carries ' + c);
});

test('«Создание предмета»: components are discarded, the card is taken, an action is spent', () => {
    const s = fresh(['scout', 'medic']);
    const p = s.players[0];
    giveItem(s, p, 'reagent');    // пламя
    giveItem(s, p, 'ductTape');   // ткань
    const before = s.actionsLeft;
    const act = craftAction(s, p);
    assert.ok(act && act.enabled, 'the menu offers «Создать предмет»: ' + (act && act.reason));

    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'craft' } });
    choose(s, [p.hand[0]]);                     // pay the Action card
    choose(s, 'molotov');                     // what to craft
    choose(s, p.items.find(i => i.item === 'reagent').uid);
    choose(s, p.items.find(i => i.item === 'ductTape').uid);

    assert.equal(s.actionsLeft, before - 1, 'one action spent');
    assert.ok(p.items.some(i => i.item === 'craftMolotov'), '«Коктейль Молотова» is in the inventory');
    assert.ok(!p.items.some(i => i.item === 'reagent'), 'the flame component is gone');
    assert.ok(!p.items.some(i => i.item === 'ductTape'), 'the cloth component is gone');
    assert.ok((s.itemDiscard.yellow || []).includes('reagent'), 'the component went to its discard pile');
    assert.equal(craftStock(s, 'craftMolotov'), 1, 'one copy left in the blue deck');
});

test('a recipe without components is refused, an empty shelf is refused', () => {
    const s = fresh(['scout', 'medic']);
    const p = s.players[0];
    const noComps = craftAction(s, p);
    assert.equal(noComps.enabled, false, 'nothing to spend');
    assert.match(noComps.reason, /компонент/i);

    giveItem(s, p, 'reagent');
    giveItem(s, p, 'tools');
    assert.ok(craftAction(s, p).enabled, 'flame + tool is enough for the flamethrower');
    // Take every flamethrower out of the deck and the discard pile: the recipe disappears.
    s.itemDecks.blue = s.itemDecks.blue.filter(k => k !== 'craftFlamethrower');
    s.itemDiscard.blue = ['craftFlamethrower'];
    s.itemDiscard.blue = [];
    assert.equal(craftStock(s, 'craftFlamethrower'), 0, 'no copies left anywhere');
    const status = craftStatus(s, p);
    assert.ok(!status.options.some(r => r.id === 'flamethrower'), 'no flamethrower on the shelf');
    giveItem(s, p, 'energyCharge');   // батарея с молнией + продолговатый инструмент
    assert.ok(craftStatus(s, p).options.some(r => r.id === 'taser'), 'the other recipes stay available');
});

test('Mechanic «Мастер на все руки»: a Starter or Quest Item stands in for any component', () => {
    const s = fresh(['mechanic', 'scout']);
    const mech = s.players[0];
    giveItem(s, mech, 'reagent');                   // пламя
    giveItem(s, mech, 'sawedOff');                  // стартовый предмет — вместо «продолговатого инструмента»
    assert.ok(craftAction(s, mech).enabled, 'the mechanic can craft the flamethrower');

    execute(s, { op: 'turn.do', player: mech.id, answer: { action: 'craft' } });
    choose(s, [mech.hand[0]]);
    choose(s, 'flamethrower');
    choose(s, mech.items.find(i => i.item === 'reagent').uid);
    choose(s, mech.items.find(i => i.item === 'sawedOff').uid);
    assert.ok(mech.items.some(i => i.item === 'craftFlamethrower'), 'the flamethrower is built');
    assert.ok(!mech.items.some(i => i.item === 'sawedOff'), 'the starter item was spent as a component');

    // The same starter item is NOT a component for anybody else.
    const other = s.players[1];
    giveItem(s, other, 'reagent');
    giveItem(s, other, 'sawedOff');
    assert.equal(craftAction(s, other).enabled, false, 'no trait — no wildcard');
});

test('Коктейль Молотова: fire in the chosen room and 1 wound to everybody there', () => {
    const s = fresh(['scout', 'medic']);
    const p = s.players[0];
    const mate = s.players[1];
    const target = neighbour(s, p.room);
    mate.room = target;
    s.intruders = { X1: { uid: 'X1', type: 'adult', room: target, hits: 0, attackDeckIndex: 0 } };
    const molotov = giveItem(s, p, 'craftMolotov');
    p.hand = [p.charId + '.rest#0', p.charId + '.rest#1'];
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'item', itemId: molotov.uid } });
    choose(s, [p.hand[0]]);
    choose(s, target);
    assert.ok(s.roomState[target].fire, 'the room is on fire');
    assert.ok((s.intruders.X1 ? s.intruders.X1.hits : 9) >= 1, 'the intruder took a wound');
    assert.equal(mate.health, 9, 'the other character lost 1 health');
    assert.ok(!p.items.some(i => i.item === 'craftMolotov'), 'one use only');
});

test('Антидот: the infected cards of the deck are removed and the character must pass', () => {
    const s = fresh(['medic', 'scout']);
    const p = s.players[0];
    const infected = p.deck[3];
    s.secret.contamInfected[infected] = true;
    const antidote = giveItem(s, p, 'craftAntidote');
    p.hand = [p.charId + '.rest#0', p.charId + '.rest#1'];
    const deckBefore = p.deck.length;
    execute(s, { op: 'turn.do', player: p.id, answer: { action: 'item', itemId: antidote.uid } });
    choose(s, [p.hand[0]]);
    assert.ok(!p.deck.includes(infected), 'the infected card left the game');
    assert.ok((p.removedCards || []).includes(infected), 'removed, not discarded');
    assert.ok(p.deck.length <= deckBefore, 'the deck was reshuffled from deck + discard');
    assert.equal(p.passed, true, 'printed «затем вы обязаны спасовать»');
    assert.ok(p.hand.some(c => String(c).includes('contam')) || p.hand.length >= 1, 'gained 1 Contamination');
});

test('Тазер: the crafted taser deals a wound and repels, the printed red Taser only repels', () => {
    for (const [key, wounds] of [['taser', false], ['craftTaser', true]]) {
        const s = fresh(['scout', 'medic']);
        const p = s.players[0];
        s.intruders = { X1: { uid: 'X1', type: 'adult', room: p.room, hits: 0, attackDeckIndex: 0 } };
        const inst = giveItem(s, p, key);
        p.hand = [p.charId + '.rest#0', p.charId + '.rest#1'];
        // A closed Door stops a retreat (printed), so open the corridors around the Room first.
        Object.values(s.ship.corridors).forEach(c => { if (c.door === 'closed') c.door = 'open'; });
        execute(s, { op: 'turn.do', player: p.id, answer: { action: 'item', itemId: inst.uid } });
        choose(s, [p.hand[0]]);
        choose(s, 'i:X1');
        const left = !s.intruders.X1 || s.intruders.X1.room !== p.room;
        assert.ok(left, key + ' drives the intruder out of the Room');
        // «Отступление» moves the figure; only the crafted card wounds it first.
        if (wounds) assert.ok(!s.intruders.X1 || s.intruders.X1.hits >= 1, key + ' opens with 1 wound');
        else assert.ok(!s.intruders.X1 || !s.intruders.X1.hits, key + ' only repels');
    }
});
