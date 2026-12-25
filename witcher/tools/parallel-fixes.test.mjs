// Regressions of the parallel turns: one seat — one turn, a separate combat deck per fight, the
// shared action row changing under an open choice, duels against a busy witcher, parallel poker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply, options } from '../shared/engine/core.mjs';
import { activate, allBoxes, contextOf, drive, push, run } from '../shared/engine/flow.mjs';
import { CARDS, MONSTER } from '../shared/engine/util.mjs';
import { LOC_ACTIONS } from '../shared/data/rules-data.mjs';
import { viewFor } from '../shared/view.mjs';

const ok = (r) => assert.ok(r.ok, r.err);
const SCHOOLS = ['wolf', 'bear', 'cat', 'griffin', 'viper'];
function game(players = 2, seed = 5) {
    const st = createGame({ seed, exp: {}, players: Array.from({ length: players }, (_, i) => ({ name: 'P' + i, school: SCHOOLS[i] })) });
    resolvePrompts(st, apply);
    return st;
}
function fight(st, seat, n) {
    st.players[seat].loc = st.slots.filter(s => s.mon)[n].token;
    activate(st, seat);
    ok(apply(st, seat, { t: 'fight' }));
}
const openTurns = (st, seat) => allBoxes(st).filter(c => c.turn && !c.turn.ended && c.turn.seat === seat).length;
/** Every action card of the table: hands, decks, discards, removed cards, the row and its deck. */
const allCards = (st) => [st.actionDeck, st.row, st.removedRow, ...st.players.flatMap(p => [p.hand, p.deck, p.discard, p.removed])].flat().filter(Boolean).sort();
/** Close the turn of the seat as if its phase III were over. */
function finish(st, seat) {
    activate(st, seat);
    st.prompt = null; st.fight = null; st.queue = [];
    push(st, { op: 'closeTurn' });
    run(st); drive(st);
}
/** Both players stand in a location where witchers may fight; nobody has an open turn but seat 0. */
function duelReady(st) {
    const loc = Object.keys(LOC_ACTIONS).map(Number).find(l => !Object.values(st.players).some(p => p.home === l) && ![0, 1, 3, 10, 15, 17].includes(l));
    for (const p of st.players) p.loc = loc;
    st.closedTavern = null;
    return loc;
}

test('ход не возвращается к игроку, пока он не закончил предыдущий', () => {
    const st = game(2);
    fight(st, 0, 0);
    fight(st, 1, 1);
    assert.equal(openTurns(st, 0), 1, 'у первого один ход — его бой');
    assert.equal(openTurns(st, 1), 1);
    assert.equal(st.heldTurn.seat, 0, 'новый ход первого ждёт');
    assert.equal(viewFor(st, 1).heldTurn, undefined, 'служебное поле не уходит клиентам');
    finish(st, 0);
    assert.equal(openTurns(st, 0), 1, 'прежний ход закрыт — начался новый');
    assert.equal(contextOf(st, 0).turn.phase, 1);
    assert.equal(st.heldTurn, undefined);
});

test('параллельные битвы: у каждого монстра свой полный запас жизней', () => {
    let formed = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const st = game(3, seed);
        for (const p of st.players) if (!p.elixirs.length) p.elixirs.push(st.elixirDeck.pop()); // the price of Архиспора
        fight(st, 0, 0); fight(st, 1, 1); fight(st, 2, 2);
        for (const c of allBoxes(st).filter(x => x.fight)) {
            const f = c.fight;
            if (!f.life.length) continue;   // still asked something before the life pool is formed
            formed++;
            assert.equal(f.life.length + f.monDiscard.length, MONSTER[f.mon].life, `${MONSTER[f.mon].name}, seed ${seed}`);
        }
    }
    assert.ok(formed > 12, 'проверено битв: ' + formed);
});

test('ряд изменился под открытым выбором: карта не раздваивается, выбор задаётся заново', () => {
    const st = game(3);
    const zero = Object.keys(CARDS).filter(id => CARDS[id].cost === 0 && st.actionDeck.includes(id)).slice(0, 3);
    st.actionDeck = st.actionDeck.filter(id => !zero.includes(id));
    st.actionDeck.push(...st.row.splice(0, 3, ...zero));
    const before = allCards(st);
    fight(st, 0, 0);
    // Seats 0 and 1 choose a free card of the same row at the same time.
    for (const seat of [0, 1]) {
        activate(st, seat);
        st.fight = null; st.queue = []; st.prompt = null;
        push(st, { op: 'takeZeroCard', seat });
        run(st);
    }
    const bot = st.players[1];
    ok(apply(st, 0, { t: 'answer', ids: [zero[0]] }));
    const pr = allBoxes(st).map(c => c.prompt).find(p => p && p.seat === 1);
    if (pr) {
        assert.ok(!pr.ids.includes(zero[0]), 'взятая карта больше не предлагается');
        assert.equal(viewFor(st, 1).prompt.rowWatch, undefined, 'служебное поле не уходит клиенту');
        assert.equal(apply(st, 1, { t: 'answer', ids: [zero[0]] }).ok, false);
        ok(apply(st, 1, { t: 'answer', ids: [zero[1]] }));
    }
    assert.ok(!bot.discard.includes(zero[0]));
    assert.deepEqual(allCards(st), before, 'все карты на месте и в одном экземпляре');
});

test('нельзя напасть на ведьмака и сесть с ним за покер, пока он не закончил свой ход', () => {
    const st = game(3);
    duelReady(st);
    ok(apply(st, 0, { t: 'explore', deck: 'city' }));
    duelReady(st);
    st.players.forEach(p => { p.gold = 5; });
    activate(st, 1);
    st.turn.moved = true;
    assert.match(options(st, 1).phase2.find(x => x.id === 'duel-0').err, /не закончил свой ход/);
    assert.match(options(st, 1).pokers.find(x => x.seat === 0).err, /не закончил свой ход/);
    assert.equal(apply(st, 1, { t: 'duel', seat: 0 }).ok, false);
    assert.equal(options(st, 1).phase2.find(x => x.id === 'duel-2').err, null, 'на свободного — можно');
});

test('битва ведьмаков: добивающая комбинация остаётся у победителя, ход защитника ждёт конца битвы', () => {
    const st = game(2, 7);
    duelReady(st);
    const before = allCards(st);
    ok(apply(st, 0, { t: 'duel', seat: 1 }));
    assert.equal(openTurns(st, 1), 0, 'защитник не ходит, пока отбивается');
    for (let i = 0; i < 400 && allBoxes(st).some(c => c.fight); i++) {
        const c = allBoxes(st).find(x => x.fight), pr = c.prompt;
        if (pr) {
            ok(apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, pr.min) }));
            continue;
        }
        const seat = c.fight.seat, hand = st.players[seat].hand;
        assert.equal(openTurns(st, 1), 0);
        ok(apply(st, seat, { t: 'combo', ids: hand.slice(0, 1) }));
    }
    assert.ok(!allBoxes(st).some(c => c.fight), 'битва закончилась');
    assert.deepEqual(allCards(st), before.filter(id => allCards(st).includes(id)));
    assert.equal(allCards(st).length, before.length, 'ни одна карта не пропала');
});

test('два покера одновременно не затирают друг друга', () => {
    const st = game(3);
    for (const p of st.players) p.gold = 5;
    fight(st, 0, 0);
    for (const seat of [0, 1]) {
        activate(st, seat);
        st.fight = null; st.queue = []; st.prompt = null;
        push(st, { op: 'pokerStart', seat, vs: 'town', loc: true });
        run(st);
    }
    assert.equal(viewFor(st, 0).poker.seat, 0, 'каждый видит свой стол');
    assert.equal(viewFor(st, 1).poker.seat, 1);
    const dice = viewFor(st, 1).poker.a.slice();
    ok(apply(st, 0, { t: 'answer', ids: [0] }));
    assert.deepEqual(viewFor(st, 1).poker.a, dice, 'чужой переброс не трогает мои кости');
    ok(apply(st, 1, { t: 'answer', ids: [] }));
    assert.ok(st.log.some(l => /^Покер: P1/.test(l.t)), 'итог второго стола — на второго');
    assert.ok(!st.log.some(l => /^Покер: P0/.test(l.t)) || contextOf(st, 0), 'первый стол доигрывается отдельно');
});

test('цена варианта события проверяется и в момент ответа', () => {
    const st = game(2);
    ok(apply(st, 0, { t: 'explore', deck: 'city' }));
    const c = contextOf(st, 0);
    c.prompt.options.forEach(o => { o.disabled = false; });
    st.players[0].gold = 0;
    for (const o of ['a', 'b']) {
        const copy = JSON.parse(JSON.stringify(st));
        apply(copy, 0, { t: 'answer', choice: o });
        assert.ok(copy.players[0].gold >= 0, 'золото не уходит в минус');
    }
});

test('здоровье в битве с монстром считается от запаса на начало боя', () => {
    const st = game(2);
    const p = st.players[0];
    fight(st, 0, 0);
    resolvePrompts(st, apply);
    const f = contextOf(st, 0).fight;
    const total = p.deck.length + p.hand.length + p.discard.length;
    assert.equal(f.lifeMax[0], total, 'в максимум входят и колода, и рука');
    assert.equal(viewFor(st, 0).fight.lifeMax[0], total);
    assert.equal(f.monLifeMax, f.life.length + f.monDiscard.length);
});
