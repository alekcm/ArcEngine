// «В любой момент у вас может быть не более 7 карт в руке» (База.md pp. 9, 24): no effect goes over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply } from '../shared/engine/core.mjs';
import { STEPS, activate, contextOf } from '../shared/engine/flow.mjs';
import { CARDS } from '../shared/engine/util.mjs';
import { HAND_LIMIT } from '../shared/data/rules-data.mjs';
import { specError, bombError, activeEffectError } from '../shared/engine/fight.mjs';
import { buyOptions } from '../shared/engine/turn.mjs';

/** Seat 0 (of `school`) at stage 1 of the first own turn of a monster fight, `n` cards in the hand. */
function inFight(school, n, discard = 1) {
    for (let seed = 1; seed < 40; seed++) {
        const st = createGame({ seed, exp: {}, players: [{ name: 'P0', school }, { name: 'P1', school: 'bear' }] });
        resolvePrompts(st, apply);
        const p = st.players[0];
        p.loc = st.slots.find(s => s.mon).token;
        activate(st, 0);
        if (!apply(st, 0, { t: 'fight' }).ok) continue;
        resolvePrompts(st, apply);
        const c = contextOf(st, 0);
        if (!c || !c.fight || c.fight.stage !== 'witcher') continue;
        activate(st, 0);
        const all = [...p.hand, ...p.deck, ...p.discard];
        if (all.length < n + discard + 2) continue;
        p.hand = all.splice(0, n); p.discard = all.splice(0, discard); p.deck = all;
        return { st, p, f: st.fight };
    }
    throw new Error('no fight');
}
const size = (p) => p.hand.length + p.deck.length + p.discard.length;

test('полная рука: карту из сброса или колоды взять нельзя, она остаётся на месте', () => {
    for (const [op, pile] of [['griffinTake', 'discard'], ['samumDo', 'discard'], ['trTakeDiscard', 'discard'], ['anyDiscardDo', 'discard'], ['paralysisDo', 'discard'], ['sparksDo', 'deck'], ['catDo', 'deck']]) {
        const { st, p } = inFight('griffin', HAND_LIMIT);
        const id = p[pile][0], total = size(p);
        STEPS[op](st, { op, ids: [id], disc: 0 });
        assert.equal(p.hand.length, HAND_LIMIT, op);
        assert.ok(p[pile].includes(id), `${op}: карта не пропала`);
        assert.equal(size(p), total);
    }
});

test('с шестью картами в руке берётся ровно одна', () => {
    const { st, p } = inFight('cat', HAND_LIMIT - 1);
    STEPS.catDo(st, { ids: p.deck.slice(0, 2) });
    assert.equal(p.hand.length, HAND_LIMIT);
});

test('полная рука: кнопки «взять карту» закрыты с причиной', () => {
    for (const school of ['griffin', 'cat']) {
        const { st, p } = inFight(school, HAND_LIMIT);
        assert.match(specError(st, p), /уже 7 карт/);
        p.deck.push(p.hand.pop());
        assert.equal(specError(st, p), null);
    }
    const { st, p } = inFight('griffin', HAND_LIMIT);
    p.bombs = ['BOMB-01#1']; p.skills.alchemy = 3;
    assert.match(bombError(st, p, 'BOMB-01#1'), /уже 7 карт/);
    p.trophies.push({ kind: 'monster', id: 'MON-28' });
    assert.match(activeEffectError(st, p, 'MON-28'), /уже 7 карт/);
});

test('конец комбинации: возврат и верх сброса не поднимают руку выше 7, лишнее уходит в сброс', () => {
    const { st, p, f } = inFight('wolf', HAND_LIMIT);
    const ids = [p.deck.shift()], total = size(p) + 1;
    STEPS.comboAfterDamage(st, { ids, wolfDraw: 0, shield: 0, top: 2, ret: ids.slice(), draw: 3, drawE: 0 });
    assert.equal(p.hand.length, HAND_LIMIT);
    assert.equal(p.discard[p.discard.length - 1], ids[0], '«Блок» остаётся в комбинации и уходит в сброс');
    assert.equal(size(p), total);
    assert.ok(f.cur.comboDone);
});

test('особая атака «первая карта — верхняя из колоды»: при полной руке играется случайная из руки', () => {
    const { st, p, f } = inFight('wolf', HAND_LIMIT);
    const top = p.deck[0];
    f.cur.r = { deckFirst: true };
    STEPS.witcherTurnRest(st, {});
    assert.equal(p.hand.length, HAND_LIMIT);
    assert.equal(p.deck[0], top);
    assert.ok(p.hand.includes(f.cur.forcedFirst));
});

test('бесплатная карта ряда не берётся в полную руку, платная — берётся', () => {
    const { st, p } = inFight('wolf', HAND_LIMIT);
    for (const o of buyOptions(st, p)) assert.equal(o.ok, o.cost !== 0, CARDS[o.id].name);
    st.turn.freeBuy = true;
    assert.ok(buyOptions(st, p).every(o => o.full && !o.ok));
    p.deck.push(p.hand.pop());
    assert.ok(buyOptions(st, p).every(o => o.ok));
});
