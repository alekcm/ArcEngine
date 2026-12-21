// Заготовка фазы I: репетиция на приватной копии и розыгрыш «всё или ничего».
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply, options } from '../shared/engine/core.mjs';
import { planStateOf, applyPlanStep, replayPlan, planPath, planSummary } from '../shared/plan.mjs';
import { LOC, ADJ } from '../shared/engine/util.mjs';

function game({ seed = 11, players = 3 } = {}) {
    const st = createGame({ seed, exp: {}, players: Array.from({ length: players }, (_, i) => ({ name: 'P' + i, school: ['wolf', 'cat', 'bear'][i], bot: 0 })) });
    resolvePrompts(st, apply);
    return st;
}

/** Первое доступное перемещение активного игрока вместе с оплатой из его руки. */
function firstMove(st) {
    const seat = st.turn.seat;
    const p = st.players[seat];
    const move = options(st, seat).moves.find(m => !m.err);
    assert.ok(move, 'у активного игрока есть перемещение');
    const cards = move.cards && move.cards.length ? move.cards : p.hand.slice(0, 2);
    return { seat, cmd: { t: 'move', to: move.to, cards, gold: 0 }, move };
}

test('заготовка: копия состояния даёт фазу I моего игрока, настоящий стол не меняется', () => {
    const st = game();
    const before = JSON.stringify(st);
    assert.equal(st.turn.seat, 0);
    const plan = planStateOf(st, 1);
    assert.ok(plan, 'копия для другого игрока создаётся');
    assert.equal(plan.turn.seat, 1);
    assert.equal(plan.turn.phase, 1);
    assert.equal(plan.turn.moved, false);
    assert.equal(plan.queue.length, 0);
    assert.equal(plan.prompt, null);
    assert.equal(JSON.stringify(st), before, 'настоящее состояние не тронуто');
    // В копии можно ходить за Seat 1, хотя настоящий ход у Seat 0.
    const mv = options(plan, 1).moves.find(m => !m.err);
    assert.ok(mv, 'в копии у моего игрока есть перемещение');
});

test('заготовка: шаг репетиции живёт только в копии', () => {
    const st = game();
    const plan = planStateOf(st, 1);
    const mk = options(plan, 1).moves.find(m => !m.err);
    const p = plan.players[1];
    const cards = mk.cards && mk.cards.length ? mk.cards : p.hand.slice(0, 2);
    const loc0 = p.loc;
    const r = apply(plan, 1, { t: 'move', to: mk.to, cards, gold: 0 });
    assert.ok(r.ok, r.err);
    assert.equal(plan.players[1].loc, mk.to);
    assert.equal(plan.turn.moved, true);
    assert.equal(st.players[1].loc, loc0, 'настоящий стол не сдвинулся');
    assert.equal(st.turn.seat, 0);
});

test('заготовка: шаг репетиции применяется к копии и не меняет исходную копию', () => {
    const st = game();
    const plan = planStateOf(st, 1);
    const mv = options(plan, 1).moves.find(m => !m.err);
    const p = plan.players[1];
    const cards = mv.cards && mv.cards.length ? mv.cards : p.hand.slice(0, 2);
    const step = applyPlanStep(plan, 1, { t: 'move', to: mv.to, cards, gold: 0 });
    assert.ok(step.ok, step.err);
    assert.equal(step.state.players[1].loc, mv.to);
    assert.equal(plan.players[1].loc !== mv.to, true, 'принятый шаг не трогает присланную копию');
});

test('заготовка: шаг, заканчивающий фазу I, не принимается', () => {
    const st = game();
    const plan = planStateOf(st, 1);
    const before = JSON.stringify(plan);
    const r = applyPlanStep(plan, 1, { t: 'explore', deck: 'city' });
    assert.equal(r.ok, false);
    assert.match(r.err, /только фазу I/);
    assert.equal(JSON.stringify(plan), before, 'отклонённый шаг не меняет копию');
});

test('заготовка: чужой шаг в моей копии не принимается', () => {
    const st = game();
    const plan = planStateOf(st, 1);
    const mv = options(plan, 1).moves.find(m => !m.err);
    const p = plan.players[2];
    const r = applyPlanStep(plan, 2, { t: 'move', to: mv.to, cards: p.hand.slice(0, 2), gold: 0 });
    assert.equal(r.ok, false);
    assert.match(r.err, /не ваш ход/);
});

test('заготовка: розыгрыш применяет все шаги, когда ход дошёл до меня', () => {
    const st = game();
    const { seat, cmd } = firstMove(st);
    const walk = replayPlan(st, seat, [cmd]);
    assert.ok(walk.ok, walk.err);
    assert.equal(st.players[seat].loc, cmd.to);
    assert.equal(st.turn.moved, true);
    assert.ok(typeof walk.snapshot === 'string' && walk.snapshot.length > 0, 'снимок для отмены есть');
});

test('заготовка: невозможный шаг откатывает стол целиком (всё или ничего)', () => {
    const st = game();
    const { seat, cmd } = firstMove(st);
    const legal = ADJ[st.players[seat].loc] || [];
    const wrong = Object.keys(LOC).map(Number).find(n => !legal.includes(n) && n !== st.players[seat].loc);
    const before = JSON.stringify(st);
    const walk = replayPlan(st, seat, [cmd, { t: 'move', to: wrong, cards: st.players[seat].hand.slice(0, 2), gold: 0 }]);
    assert.equal(walk.ok, false);
    assert.equal(walk.at, 1);
    assert.match(walk.err, /дорог|Оплата|Не хватает/i);
    assert.equal(JSON.stringify(st), before, 'первый шаг тоже отменён');
});

test('заготовка: чужой ход — розыгрыш не проходит и стол не меняется', () => {
    const st = game();
    const { cmd } = firstMove(st);
    const before = JSON.stringify(st);
    const walk = replayPlan(st, 2, [cmd]);
    assert.equal(walk.ok, false);
    assert.equal(JSON.stringify(st), before);
});

test('заготовка: пустой и повреждённый список шагов отвергается без изменений', () => {
    const st = game();
    const before = JSON.stringify(st);
    assert.equal(replayPlan(st, 0, []).ok, false);
    const malformed = replayPlan(st, 0, [{ t: 'loc' }, null]);
    assert.equal(malformed.ok, false);
    assert.equal(malformed.at, 1);
    assert.match(malformed.err, /Повреждённый шаг/);
    assert.equal(JSON.stringify(st), before);
});

test('заготовка: ограничивает чрезмерно длинные списки', () => {
    const st = game();
    const before = JSON.stringify(st);
    const result = replayPlan(st, 0, Array(101).fill({ t: 'loc' }));
    assert.equal(result.ok, false);
    assert.match(result.err, /слишком много шагов/);
    assert.equal(JSON.stringify(st), before);
});

test('фантомный путь: маршрут по перемещениям, включая выносливость и портал', () => {
    assert.deepEqual(planPath([], 5), [5]);
    assert.deepEqual(planPath([{ t: 'move', to: 6, cards: [] }], 5), [5, 6]);
    assert.deepEqual(planPath([{ t: 'move', to: 7, via: 6 }], 5), [5, 6, 7]);
    assert.deepEqual(planPath([{ t: 'move', to: 8, route: [6, 7, 8] }], 5), [5, 6, 7, 8]);
    assert.deepEqual(planPath([{ t: 'move', to: 6 }, { t: 'loc' }, { t: 'move', to: 6 }], 5), [5, 6], 'повторы не дублируются');
    assert.deepEqual(planPath([{ t: 'loc' }], 5), [5], 'действия локации путь не меняют');
});

test('подпись заготовки считает перемещения и действия', () => {
    const s = planSummary([{ t: 'move', to: 6 }, { t: 'loc' }, { t: 'answer', ids: [] }]);
    assert.equal(s.steps, 3);
    assert.equal(s.moves, 1);
    assert.equal(s.acts, 2);
    assert.equal(s.text, 'перемещений: 1, действий: 2');
    assert.equal(planSummary([]).text, 'пусто');
});
