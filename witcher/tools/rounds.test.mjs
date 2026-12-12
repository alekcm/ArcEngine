import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply, options } from '../shared/engine/core.mjs';
import { normalizeTurnVariant } from '../shared/data/rules-data.mjs';
import { playGame } from './sim.mjs';

test('Раунды 2.0: подготовка, короткий ход фазы I и передача следующему игроку', () => {
    assert.equal(normalizeTurnVariant('rounds'), 'rounds');
    assert.equal(normalizeTurnVariant('unknown'), 'classic');
    const state = createGame({ seed: 17, turnVariant: 'rounds', players: [
        { name: 'A', school: 'wolf' }, { name: 'B', school: 'cat' }, { name: 'C', school: 'bear' },
    ] });
    assert.equal(state.turnVariant, 'rounds');
    assert.deepEqual(state.players.map(p => [p.gold, p.hand.length]), [[2, 3], [2, 3], [2, 3]]);
    assert.equal(state.turn.seat, 0);
    const p = state.players[0];
    let o = options(state, 0);
    assert.equal(o.phase2.length, 2);
    assert.match(o.phase2[0].err, /переместитесь/);
    const move = o.moves.find(m => p.hand.some(id => {
        const card = state._cards?.[id];
        return card;
    })) || o.moves[0];
    assert.ok(move, 'должно быть доступно перемещение');
    // Two arbitrary cards are a legal movement payment in the base rules.
    assert.ok(apply(state, 0, { t: 'move', to: move.to, cards: p.hand.slice(0, 2) }).ok);
    o = options(state, 0);
    assert.equal(o.phase2.find(x => x.id === 'roundsContinue').err, null);
    assert.ok(apply(state, 0, { t: 'roundsContinue' }).ok);
    assert.equal(state.turn.seat, 1);
    assert.equal(state.round, 1);
    assert.equal(state.players[1].gold, 2);
});

test('Раунды 2.0: чародей и Волк получают видимые локации и доступный ход после настройки', () => {
    const state = createGame({ seed: 91, turnVariant: 'rounds', exp: ['mages', 'legendary'], players: [
        { name: 'Чародей', school: 'alzur' }, { name: 'Волк', school: 'wolf' },
    ] });
    let guard = 0;
    while (state.prompt && guard++ < 10) {
        const pr = state.prompt;
        const choice = pr.options.find(o => o.loc != null)?.id || pr.options[0]?.id;
        assert.ok(apply(state, pr.seat, { t: 'answer', choice }).ok);
    }
    assert.equal(state.prompt, null);
    assert.equal(state.stage, 'turn');
    assert.ok(state.players.every(p => Number.isInteger(p.loc)), 'на карте у каждого есть стартовая локация');
    assert.equal(state.turn.seat, 0);
    assert.ok(options(state, 0).moves.length > 0, 'первый игрок может переместиться');
    const move = options(state, 0).moves[0];
    assert.ok(apply(state, 0, { t: 'move', to: move.to, cards: state.players[0].hand.slice(0, 1) }).ok);
    assert.equal(options(state, 0).phase2.find(x => x.id === 'roundsContinue').err, null);
});

test('боты играют партию по Раундам 2.0 до завершения без нелегальных команд', () => {
    const { state, steps } = playGame({ players: 3, seed: 77, turnVariant: 'rounds', maxSteps: 30000 });
    assert.equal(state.stage, 'over');
    assert.ok(state.winner != null);
    assert.ok(steps < 30000);
    assert.ok(state.log.some(l => /завершает раунд/.test(l.t)), 'завершение раунда видно в журнале');
    assert.ok(state.roundPassed.length >= 1, 'игроки завершали раунды');
});

test('Раунды 2.0: выбор завершить раунд переключает игрока на фазу II, не на следующий полный ход', () => {
    const state = createGame({ seed: 18, turnVariant: 'rounds', players: [
        { name: 'A', school: 'wolf' }, { name: 'B', school: 'cat' }, { name: 'C', school: 'bear' },
    ] });
    assert.ok(apply(state, 0, { t: 'roundsFinish' }).ok);
    assert.equal(state.turn.seat, 0);
    assert.equal(state.turn.roundsMove, false);
    assert.equal(state.turn.p3fixed, 3);
    assert.ok(options(state, 0).phase2.some(a => ['fight', 'meditate', 'explore-city', 'explore-wild', 'skipPhase2'].includes(a.id)));
});
