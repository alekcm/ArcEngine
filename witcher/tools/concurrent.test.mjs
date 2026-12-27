// Одновременные ходы: пока один дерётся, следующий спокойно играет свою фазу I.
// У каждого игрока свой ход, свой запрос и свой бой; фаза III ждёт тех, кто передал ход раньше.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply, options } from '../shared/engine/core.mjs';
import { activate, contextOf, ctxs, drive, allBoxes, fightsAll, push, run, promptsOf, slotFighter, seatBusy } from '../shared/engine/flow.mjs';
import { phase3Blockers } from '../shared/engine/turn.mjs';
import { viewFor } from '../shared/view.mjs';
import { STEPS as STEPS_ALL, ask } from '../shared/engine/flow.mjs';
import { CARDS } from '../shared/engine/util.mjs';

const ok = (r) => assert.ok(r.ok, r.err);

function game(players = 2, seed = 5) {
    const schools = ['wolf', 'bear', 'cat', 'griffin', 'viper'];
    const st = createGame({ seed, exp: {}, players: Array.from({ length: players }, (_, i) => ({ name: 'P' + i, school: schools[i] })) });
    resolvePrompts(st, apply);
    return st;
}
/** Перемещение активного игрока вместе с оплатой из его руки. */
function moveCmd(st, seat) {
    const p = st.players[seat];
    const mv = options(st, seat).moves.find(m => !m.err);
    assert.ok(mv, 'у игрока есть куда пойти');
    return { t: 'move', to: mv.to, cards: mv.cards && mv.cards.length ? mv.cards : p.hand.slice(0, 2), gold: 0 };
}
/** Поставить место `seat` на монстра номер `n` и начать бой (конец фазы I — ход уходит дальше). */
function fightMonster(st, seat, n = 0) {
    const slot = st.slots.filter(s => s.mon)[n];
    st.players[seat].loc = slot.token;
    activate(st, seat);
    ok(apply(st, seat, { t: 'fight' }));
    return slot;
}
/** Ответить на свой запрос в своём (возможно отложенном) ходе. */
function answerOwn(st, seat) {
    activate(st, seat);
    const pr = contextOf(st, seat).prompt;
    assert.ok(pr && pr.seat === seat, 'у места есть свой запрос');
    if (pr.kind === 'choice') {
        const o = (pr.options || []).find(x => !x.disabled);
        ok(apply(st, seat, { t: 'answer', choice: o.id }));
    } else ok(apply(st, seat, { t: 'answer', ids: (pr.ids || []).slice(0, pr.min || 0) }));
    return pr;
}
/** Ход места закрыт (в тесте — так, будто игрок доиграл свой третий этап). */
function closeTurn(st, seat) {
    activate(st, seat);
    st.prompt = null;                       // ход закрываем напрямую, не отвечая на запрос боя
    push(st, { op: 'closeTurn' });
    run(st);
    drive(st);
}

test('одновременные ходы: пока один в фазе II, второй спокойно ходит в своей фазе I', () => {
    const st = game(2);
    const b = st.players[1];
    fightMonster(st, 0);
    assert.equal(contextOf(st, 0).fight.seat, 0, 'бой первого идёт');
    // Фаза I перешла дальше сразу: второй не ждёт конца боя.
    const v1 = viewFor(st, 1);
    assert.equal(v1.turn.seat, 1);
    assert.equal(v1.turn.phase, 1);
    assert.equal(v1.fight, null, 'чужой бой второму не показывается');
    assert.deepEqual(v1.active, [0, 1], 'оба хода в работе');
    assert.equal(ctxs(st).some(c => c.turn && c.turn.seat === 1) || (st.turn && st.turn.seat === 1), true);
    // И его ходы принимаются, хотя первый всё ещё дерётся.
    const loc = b.loc;
    ok(apply(st, 1, moveCmd(st, 1)));
    assert.notEqual(b.loc, loc, 'второй сходил');
    assert.equal(contextOf(st, 0).fight.seat, 0, 'бой первого не тронут');
    assert.equal(fightsAll(st).length, 1);
});

test('одновременные ходы: двое дерутся сразу, у каждого свой бой и свои команды', () => {
    const st = game(3);
    fightMonster(st, 0, 0);
    fightMonster(st, 1, 1);
    const fl = fightsAll(st);
    assert.equal(fl.length, 2, 'два боя идут одновременно');
    assert.equal(new Set(fl.map(f => f.slot)).size, 2, 'монстры разные');
    // Каждому приходит его бой, третьему — ничей.
    assert.equal(viewFor(st, 0).fight.seat, 0);
    assert.equal(viewFor(st, 1).fight.seat, 1);
    assert.equal(viewFor(st, 2).fight, null, 'третьему бои не видны');
    assert.deepEqual(viewFor(st, 2).fights.map(f => f.seat), [0, 1], 'но видно, кто дерётся');
    // Третий в это время играет свою фазу I.
    assert.equal(viewFor(st, 2).turn.phase, 1);
    const loc = st.players[2].loc;
    ok(apply(st, 2, moveCmd(st, 2)));
    assert.notEqual(st.players[2].loc, loc);
    // Команда одному бою не сдвигает другой.
    const before = JSON.stringify(contextOf(st, 0).fight);
    answerOwn(st, 1);
    assert.equal(JSON.stringify(contextOf(st, 0).fight), before, 'бой первого не сдвинулся');
    assert.equal(fightsAll(st).length, 2);
});

test('одновременные ходы: с одним монстром дерутся по очереди', () => {
    const st = game(2);
    const slot = fightMonster(st, 0);
    const b = st.players[1];
    b.loc = slot.token;
    activate(st, 1);
    const r = apply(st, 1, { t: 'fight' });
    assert.equal(r.ok, false);
    assert.match(r.err, /уже дерётся/);
    assert.equal(slotFighter(st, st.slots.indexOf(slot)), 0);
    const v = seatBusy(st, 0);
    assert.equal(v && v.kind, 'monster');
});

test('фаза III ждёт тех, кто передал ход раньше, и продолжается сама, когда они закончат', () => {
    const st = game(2);
    fightMonster(st, 0);                       // ход 1 открыт (фаза II), ход 2 пошёл
    activate(st, 1);
    const t2 = contextOf(st, 1).turn;
    assert.equal(t2.seq, 2);
    assert.deepEqual(phase3Blockers(st, t2), [0], 'мешает ход первого');
    push(st, { op: 'phase3' });
    run(st);
    assert.equal(t2.phase, 1, 'фаза III не началась');
    assert.equal(t2.wait3, true, 'второй ждёт');
    assert.deepEqual(viewFor(st, 1).waiting, ['P0'], 'и видит, кого ждёт');
    assert.deepEqual(viewFor(st, 0).waiting, [], 'первому ждать некого');
    // Первый доиграл свой ход — второй продолжает сам, без новых команд.
    closeTurn(st, 0);
    assert.equal(t2.wait3, false, 'ожидание снято');
    assert.equal(t2.phase, 3, 'фаза III началась');
    assert.ok(contextOf(st, 1).prompt && contextOf(st, 1).prompt.seat === 1, 'второй выбирает сброс в своей фазе III');
});

test('фаза III: чародей и ведьмак ждут друг друга — покупка меняет общий стол', () => {
    // «Чародеи», с. 5: покупка снимает карту той же позиции из другого ряда, поэтому чародей
    // не может покупать, пока не купил ведьмак, передавший ход раньше (и наоборот).
    const st = createGame({ seed: 5, exp: ['mages'], players: [{ name: 'M', school: 'alzur' }, { name: 'W', school: 'wolf' }] });
    resolvePrompts(st, apply);
    fightMonster(st, 0);                       // чародей передал ход, сам в фазе II
    activate(st, 1);
    const t2 = contextOf(st, 1).turn;
    assert.equal(t2.seq, 2);
    assert.deepEqual(phase3Blockers(st, t2), [0], 'ведьмак ждёт чародея');
    push(st, { op: 'phase3' });
    run(st);
    assert.equal(t2.phase, 1, 'фаза III ведьмака не началась');
    assert.equal(t2.wait3, true);
});

test('фаза III: ждём всех, кто передал ход раньше, а не только соседа', () => {
    const st = game(3);
    fightMonster(st, 0, 0);                     // ход 1 → ход 2
    fightMonster(st, 1, 1);                     // ход 2 → ход 3
    activate(st, 2);
    const t3 = contextOf(st, 2).turn;
    assert.equal(t3.seq, 3);
    assert.deepEqual(phase3Blockers(st, t3), [0, 1]);
    push(st, { op: 'phase3' });
    run(st);
    assert.equal(t3.wait3, true);
    // Закрываем средний ход — первый всё ещё мешает.
    closeTurn(st, 1);
    assert.equal(t3.wait3, true, 'первый ход всё ещё открыт');
    // Закрываем первый — третий продолжает.
    closeTurn(st, 0);
    assert.equal(t3.wait3, false);
    assert.equal(t3.phase, 3, 'теперь фаза III идёт');
    assert.ok(contextOf(st, 2).prompt && contextOf(st, 2).prompt.seat === 2, 'третий выбирает сброс');
});

test('фаза III берёт только карты своего набора', () => {
    const st = game(2);
    fightMonster(st, 0);
    closeTurn(st, 0);
    activate(st, 1);
    push(st, { op: 'phase3' });
    run(st);
    const pr = contextOf(st, 1).prompt;
    assert.ok(pr && pr.seat === 1, 'спрашивают второго');
    const p = st.players[1];
    assert.equal(contextOf(st, 1).turn.phase, 3);
    for (const id of pr.ids) assert.ok(p.hand.includes(id), `${id} из его руки`);
    // Все ходы в работе видны движку, даже когда один ждёт фазу III.
    assert.ok(allBoxes(st).length >= 1);
});

test('чужой запрос: решает только тот, кого спросили, остальным он не показывается', () => {
    const st = game(2);
    fightMonster(st, 0);                        // у места 1 есть свой ход в работе
    // Движок может спросить другое место внутри чужого хода (контролёр в битве с монстром).
    STEPS_ALL.testAsk = () => ask(st, { seat: 1, kind: 'choice', title: 'Чужой запрос', op: 'testDone', options: [{ id: 'a', label: 'A' }] });
    STEPS_ALL.testDone = () => {};
    activate(st, 0);
    push(st, { op: 'testAsk' });
    run(st);
    assert.equal(promptsOf(st).find(x => x.seat === 1) != null, true, 'запрос принадлежит месту 1');
    const v0 = viewFor(st, 0), v1 = viewFor(st, 1);
    assert.equal(v0.prompt.foreign, true, 'чужой запрос — только пассивная подсказка');
    assert.equal(v0.prompt.options, undefined, 'вариантов чужого запроса не видно');
    assert.equal(v1.prompt && v1.prompt.seat, 1, 'свой запрос показан');
    // Отвечает только спрошенный: его запрос лежит в чужом ходе.
    const bad = apply(st, 0, { t: 'answer', choice: 'a' });
    assert.equal(bad.ok, false, 'нельзя ответить за другого');
    ok(apply(st, 1, { t: 'answer', choice: 'a' }));
    assert.equal(promptsOf(st).length, 0, 'запрос закрыт');
});

test('параллельные бои: событие удара не уходит в вид чужого боя (удар по монстру не трясёт дуэлянтов)', () => {
    const st = game(3);
    const slot = st.slots.find(s => s.mon);
    st.players[0].loc = slot.token;
    activate(st, 0);
    ok(apply(st, 0, { t: 'fight' }));
    assert.equal(fightsAll(st).length, 1);
    // P1 дуэлирует с P2, пока P0 дерётся с монстром в своём ходе.
    st.players[1].loc = st.players[2].loc = 5;
    activate(st, 1);
    const t1 = contextOf(st, 1).turn;
    if (t1) t1.moved = true;
    ok(apply(st, 1, { t: 'duel', seat: 2 }));
    for (let i = 0; i < 80; i++) {
        const df = fightsAll(st).find(f => f.kind === 'duel');
        if (df && df.stage === 'witcher') break;
        const pr = promptsOf(st)[0];
        assert.ok(pr, 'ждём запрос подготовки дуэли');
        answerOwn(st, pr.seat);
    }
    assert.equal(fightsAll(st).length, 2, 'идут два боя сразу');
    assert.equal(viewFor(st, 1).fight?.kind, 'duel');
    assert.equal(viewFor(st, 0).fight?.kind, 'monster');
    const hitCard = (seat) => {
        const p = st.players[seat];
        let id = p.hand.find(x => (CARDS[x].fx.dmg || 0) >= 1);
        if (!id) {
            const donor = Object.values(CARDS).find(c => (c.fx.dmg || 0) >= 2 && st.actionDeck.includes(c.id));
            st.actionDeck.splice(st.actionDeck.indexOf(donor.id), 1);
            p.discard.push(...p.hand.splice(0, 1));
            p.hand.push(donor.id);
            id = donor.id;
        }
        return id;
    };
    const fightEvents = (seat) => (viewFor(st, seat).events || []).filter(e => ['monsterHit', 'monsterAttack', 'witcherHit', 'combo', 'fightTurn'].includes(e.k));
    // P0 бьёт монстра: событие помечено его местом и видно только ему.
    activate(st, 0);
    ok(apply(st, 0, { t: 'combo', ids: [hitCard(0)] }));
    const mh = fightEvents(0).find(e => e.k === 'monsterHit');
    assert.ok(mh && mh.seat === 0, 'удар по монстру помечен местом бьющегося');
    assert.ok(!fightEvents(1).some(e => e.k === 'monsterHit'), 'дуэлянт-атакующий не получает чужой monsterHit');
    assert.ok(!fightEvents(2).some(e => e.k === 'monsterHit'), 'дуэлянт-защищающийся не получает чужой monsterHit');
    assert.ok(!fightEvents(1).some(e => e.k === 'monsterAttack'), 'атака чужого монстра дуэлянтам не видна');
    // Обратно: удар в дуэли не уходит в монстровый бой.
    activate(st, 1);
    ok(apply(st, 1, { t: 'combo', ids: [hitCard(1)] }));
    const wh = (st.events || []).find(e => e.k === 'witcherHit');
    assert.ok(wh && wh.seat === 2, 'дуэльный удар помечен жертвой');
    assert.ok(fightEvents(1).some(e => e.k === 'witcherHit' && e.seat === 2), 'участники дуэли видят её удар');
    assert.ok(!fightEvents(0).some(e => e.k === 'witcherHit'), 'бой с монстром не получает дуэльный witcherHit');
});
