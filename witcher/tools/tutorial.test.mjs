import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorialGame, finishTutorialVillage, revealTutorialVampire, stageTutorialVillage, TUTORIAL_ROUTE_HAND } from '../shared/tutorial.mjs';
import { apply, options } from '../shared/engine/core.mjs';
import { exploreError } from '../shared/engine/explore.mjs';
import { LOC, MONSTER } from '../shared/engine/util.mjs';
import { LEGEND } from '../shared/data/legend-data.mjs';
import { TUTORIAL_VAMPIRE_ID } from '../shared/data/tutorial-data.mjs';

test('обучающая миссия: обычный старт в Каэр Морхене, рука из 4 карт гарантирует первые этапы маршрута', () => {
    const state = createTutorialGame('Учебный ведьмак');
    const p = state.players[0];
    assert.equal(state.solo, true);
    assert.equal(state.tutorial.chapter, 'route');
    assert.equal(p.loc, 3);
    assert.equal(LOC[p.loc].name, 'Каэр Морхен');
    assert.deepEqual(p.hand, TUTORIAL_ROUTE_HAND);
    assert.equal(p.hand.length, 4);
    assert.equal(p.gold, 3);
    assert.ok(state.exp.includes('skellige'));
    assert.ok(!state.exp.includes('legendary'), 'легендарная цель не раскрывается до финала');
    for (const expansion of ['trail:bombs', 'trail:mutagens', 'trail:vuln', 'trail:masters', 'trail:unique', 'ciri', 'mages']) assert.ok(state.exp.includes(expansion), expansion);
    assert.ok(state.sk.ships.includes(1), 'гарантирован корабль в порту Каэр Серен');
    assert.equal(state.explore.city[0], 'CITY1-16', 'выбранная существующая карта миссии гарантирована в городском исследовании');
    assert.ok(!state.slots.some(s => [2, 3, 19].includes(s.token)), 'на обязательном стартовом отрезке нет случайной битвы');
    assert.equal(state.slots.find(s => s.terrain === 'mountain').mon, 'MON-01', 'для деревенской схватки зарезервирован обычный монстр I уровня');
    assert.match(exploreError(state, p, 'city'), /Новиград/, 'исследование карты сюжета до Новиграда нельзя случайно потратить');
    assert.ok(options(state, 0).moves.some(m => m.to === 2 && m.terrain === 'mountain'), 'Каэр Морхен → Хенгфорс оплачивается картой гор');
    assert.ok(p.hand.includes('W-START-06'), 'рука содержит карту воды для следующего участка');
    assert.ok(p.hand.includes('W-START-04'), 'рука содержит карту гор для плавания');
});

test('миссионный покер требует реального переброса, а исследование CITY1-16 ведёт к деревенскому заданию', () => {
    const state = createTutorialGame('Учебный ведьмак');
    const p = state.players[0];
    p.loc = 6;
    state.turn.moved = true;
    assert.equal(apply(state, 0, { t: 'loc' }).ok, true);
    assert.equal(state.prompt.kind, 'dice');
    assert.equal(state.prompt.min, 1, 'нулевой переброс нельзя выбрать в учебном покере');

    const exploreState = createTutorialGame('Учебный ведьмак');
    const explorer = exploreState.players[0];
    explorer.loc = 6;
    exploreState.turn.moved = true;
    assert.match(exploreError(exploreState, explorer, 'city'), /обычным перемещением/, 'сюжетная телепортация в город не засчитывает отдельный обычный маршрут');
    exploreState.tutorial.practice.novigrad = true;
    assert.equal(apply(exploreState, 0, { t: 'explore', deck: 'city' }).ok, true);
    assert.equal(exploreState.prompt.card, 'CITY1-16');
    assert.equal(exploreState.prompt.options.find(o => o.id === 'a').disabled, true, 'вариант, обходящий сюжетное задание, закрыт');
    assert.equal(exploreState.prompt.options.find(o => o.id === 'b').disabled, false);
    assert.equal(apply(exploreState, 0, { t: 'answer', choice: 'b' }).ok, true);
    assert.equal(apply(exploreState, 0, { t: 'answer', choice: 'ok' }).ok, true);
    const quest = explorer.quests.find(q => q.id === 'CITY1-16');
    assert.ok(quest && quest.terrain === 'mountain');
    const slot = exploreState.slots.find(s => s.terrain === 'mountain');
    const priorToken = slot.token;
    assert.equal(stageTutorialVillage(exploreState, quest), true);
    assert.equal(slot.token, quest.loc);
    assert.equal(slot.mon, 'MON-01');
    assert.ok(exploreState.locPiles.mountain.includes(priorToken), 'прежний жетон локации возвращён в доступный пул');
    exploreState.locPiles.mountain.push(quest.loc); // симулируем возврат жетона самим questDone обычного движка
    assert.equal(finishTutorialVillage(exploreState, quest), true);
    assert.equal(exploreState.locPiles.mountain.includes(quest.loc), false, 'жетон деревни не дублируется под маркером монстра');
});

test('финальный высший вампир использует настоящий движок легендарной охоты и скрыт до вызова финала', () => {
    const state = createTutorialGame('Учебный ведьмак');
    assert.equal(state.legend, undefined);
    assert.equal(MONSTER[TUTORIAL_VAMPIRE_ID].name, 'Высший вампир');
    assert.equal(LEGEND[TUTORIAL_VAMPIRE_ID].name, 'Высший вампир');
    assert.equal(revealTutorialVampire(state, 0), true);
    assert.equal(state.legend.mon, TUTORIAL_VAMPIRE_ID);
    assert.equal(state.legend.loc, state.players[0].loc);
    assert.equal(state.legend.moveDeck.length, 9);
    assert.equal(state.tutorial.chapter, 'finale');
    assert.ok(state.exp.includes('legendary'));
});
