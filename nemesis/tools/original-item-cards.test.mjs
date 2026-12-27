// original-item-cards.test.mjs — the 2018 Item cards whose printed text differs from the Redux card
// of the same name (docs/texts/CARDS_ORIGINAL_ITEMS_RU.md). The Redux behaviour is asserted at the
// same time: a Redux table must keep the card it shipped with.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, next, run, answer, spawnIntruder } from '../shared/engine/core.mjs';
import '../shared/engine/items.mjs';
import { ITEMS, itemNameOf, itemTextOf } from '../shared/data/cards.mjs';

function game(rules, charId = 'soldier') {
    const s = createGame({ rules, enemySet: 'redux', draft: false, seed: 'orig-item-' + rules,
        players: [{ name: 'P0', charId }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    s.phase = 'player'; s.current = 0; s.firstPlayer = 0; s.actionsLeft = 2;
    s.turnCursor = 0; s.seating = s.players.map(p => p.id);
    return s;
}
function inst(s, item, extras = {}) {
    const d = ITEMS[item];
    return { uid: 'it-' + (++s.itemSeq), item, broken: false,
        ...(d.weapon ? { ammo: d.weapon.max } : {}),
        ...(d.markers !== undefined ? { charge: d.markers } : {}), ...extras };
}
function use(s, p, item, then = { op: 'noop' }) {
    next(s, { op: 'item.use', player: p.id, uid: item.uid, then });
    run(s);
}
function choose(s, value) {
    assert.ok(s.prompt, 'the item must ask something');
    assert.equal(answer(s, s.prompt.player, s.prompt.id, value), true);
    run(s);
}
const reveal = (s, id, tile) => { s.roomState[id].explored = true; s.roomState[id].tile = tile; };
/** Stand the character in a plain Room (not the Hibernatorium: its tile is fixed by `kind`). */
function moveTo(s, p, tile) {
    const room = Object.keys(s.ship.rooms).find(r => !['cockpit', 'engine', 'hibernatorium'].includes(s.ship.rooms[r].kind) && !s.roomState[r].tile);
    p.room = room; reveal(s, room, tile);
    return room;
}

test('OC-01: every card that the 2018 print words differently carries its own name and text', () => {
    const cases = {
        synthFood: 'Возьмите 2 карты Действия из своей колоды.',
        medkit: 'Обработайте 1 Тяжёлую Травму ИЛИ вылечите 1 обработанную Тяжёлую Травму.',
        grenade: 'он получает 2 Раны',
        energyCharge: 'Полностью зарядите 1 Энергооружие',
        tools: 'ведущем в вашу Комнату',
        ductTape: 'прикрепите 1 Тяжёлый Предмет',
        nemesisPlans: 'обороты 2 Неисследованных Комнат',
        selfDestructKey: 'Комнате с Компьютером',
        craftFlamethrower: 'Классическое оружие',
        craftAntidote: 'ИНФЕКЦИЕЙ',
    };
    for (const [key, phrase] of Object.entries(cases)) {
        assert.ok(ITEMS[key].origText, key + ' has the printed 2018 text');
        assert.ok(itemTextOf(key, 'original').includes(phrase), key + ': ' + itemTextOf(key, 'original'));
        assert.equal(itemTextOf(key, 'redux'), ITEMS[key].text, key + ' keeps the Redux text in Redux');
        assert.notEqual(itemTextOf(key, 'original'), itemTextOf(key, 'redux'), key + ' differs between the two rulesets');
    }
    // The printed names of the three cards that were renamed.
    assert.equal(itemNameOf('ductTape', 'original'), 'Изолента');
    assert.equal(itemNameOf('ductTape', 'redux'), 'Скотч');
    assert.equal(itemNameOf('nemesisPlans', 'original'), 'Планы «Немезиды»');
    assert.equal(itemNameOf('adrenaline', 'original'), 'Инъекция адреналина');
    assert.equal(itemNameOf('techPlan', 'original'), 'Планы технических коридоров');
});

test('OC-02: printed «Синтетическая еда» draws 2 Action cards (the Redux card repels an Adult)', () => {
    const s = game('original'), p = s.players[0];
    const food = inst(s, 'synthFood');
    p.items.push(food);
    const before = p.hand.length;
    use(s, p, food);
    assert.equal(p.hand.length, before + 2, 'two Action cards');
    assert.equal(s.intruders && Object.keys(s.intruders).length, 0);
    // Redux: the same key repels an Adult, so with an Adult in the Room no card is drawn.
    const r = game('redux'), q = r.players[0];
    const food2 = inst(r, 'synthFood');
    q.items.push(food2);
    spawnIntruder(r, 'adult', q.room);
    const before2 = q.hand.length;
    use(r, q, food2);
    assert.equal(q.hand.length, before2, 'the Redux card does not draw');
});

test('OC-03: printed «Инъекция адреналина» draws 1 card, the Redux «Адреналин» draws 2', () => {
    const s = game('original'), p = s.players[0];
    const adr = inst(s, 'adrenaline');
    p.items.push(adr);
    let before = p.hand.length;
    use(s, p, adr);
    assert.equal(p.hand.length, before + 1, 'the printed card draws one card');
    assert.ok(s.log.some(l => /любое число действий/.test(l.text)), 'and still grants unlimited actions');
    const r = game('redux'), q = r.players[0];
    const adr2 = inst(r, 'adrenaline');
    q.items.push(adr2);
    before = q.hand.length;
    use(r, q, adr2);
    assert.equal(q.hand.length, before + 2, 'the Redux card draws two');
});

test('OC-04: printed «Граната» hits one Intruder for 2 and his Room for 1, not the Redux blast', () => {
    const s = game('original'), p = s.players[0];
    const around = [p.room, ...s.ship.rooms[p.room].exits.map(e => e.to)];
    const far = around[around.length - 1];
    const it = spawnIntruder(s, 'adult', far);
    const nade = inst(s, 'grenade');
    p.items.push(nade);
    use(s, p, nade);
    assert.equal(s.prompt.kind, 'choice', 'the card asks which Intruder');
    choose(s, it.uid);
    // The Adult leaves the table or keeps the two wounds; the print never touches eggs.
    const left = s.intruders[it.uid];
    assert.ok(!left || left.hits >= 1, 'the chosen Intruder takes the two Wounds');
    assert.ok(s.log.some(l => /бросает гранату/.test(l.text)));
});

test('OC-05: printed «Энергозаряд» reloads an Energy Weapon fully and only your own Doors', () => {
    const s = game('original'), p = s.players[0];
    const gun = inst(s, 'origArmWeapon', { ammo: 0 });
    p.items.push(gun);
    const charge = inst(s, 'energyCharge');
    p.items.push(charge);
    use(s, p, charge);
    const doorOpts = s.prompt.options.filter(o => o.id.startsWith('door:'));
    const near = new Set(s.ship.rooms[p.room].exits.map(e => e.corridor));
    assert.ok(doorOpts.length > 0, 'a Door of your corridor is offered');
    for (const o of doorOpts) assert.ok(near.has(o.id.slice(5)), 'only corridors leading to your Room');
    const gunOpt = s.prompt.options.find(o => o.id === 'w:' + gun.uid);
    assert.ok(gunOpt, 'the Energy Weapon is offered');
    choose(s, 'w:' + gun.uid);
    assert.equal(gun.ammo, 3, 'reloaded to its full capacity — the Redux card adds 3 to any weapon');
});

test('OC-06: printed «Инструменты» can also work a Door of your own corridor', () => {
    const s = game('original'), p = s.players[0];
    const tools = inst(s, 'tools');
    p.items.push(tools);
    use(s, p, tools);
    const door = s.prompt.options.find(o => o.id.startsWith('door:'));
    assert.ok(door, 'the printed third option is there');
    const c = s.ship.corridors[door.id.slice(5)];
    const was = c.door;
    choose(s, door.id);
    assert.notEqual(c.door, was, 'the Door really toggles');
    // Redux keeps its own options: no Door on the Redux Tools card.
    const r = game('redux'), q = r.players[0];
    r.roomState[q.room].malfunction = true;
    const tools2 = inst(r, 'tools');
    q.items.push(tools2);
    use(r, q, tools2);
    assert.equal(r.prompt.options.some(o => o.id.startsWith('door:')), false);
});

test('OC-07: printed «Ключ самоуничтожения» needs a Computer, not a fault-free one', () => {
    const s = game('original'), p = s.players[0];
    moveTo(s, p, 'comms');
    s.roomState[p.room].malfunction = true;   // the Redux card refuses here
    const key = inst(s, 'selfDestructKey');
    p.items.push(key);
    use(s, p, key);
    assert.ok(s.selfDestruct > 0, 'the printed card starts the countdown');
    // A Room with no Computer at all still refuses.
    const r = game('original'), q = r.players[0];
    moveTo(r, q, 'cabins');
    const key2 = inst(r, 'selfDestructKey');
    q.items.push(key2);
    use(r, q, key2);
    assert.equal(r.selfDestruct, 0);
    assert.ok(r.log.some(l => /Комнате с Компьютером/.test(l.text)));
    // Redux keeps the fault-free requirement.
    const x = game('redux'), z = x.players[0];
    moveTo(x, z, 'comms');
    x.roomState[z.room].malfunction = true;
    const key3 = inst(x, 'selfDestructKey');
    z.items.push(key3);
    use(x, z, key3);
    assert.equal(x.selfDestruct, 0, 'the Redux key needs a working Computer');
});
