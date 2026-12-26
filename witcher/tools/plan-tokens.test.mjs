// Жетоны на панели чудовищ и объявление ожидания: чья это карта и что видно остальным.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply } from '../shared/engine/core.mjs';
import { ask, run } from '../shared/engine/flow.mjs';
import { huntTokens, monsterTokens } from '../client/monster-tokens.mjs';

function view() {
    return {
        vulnBoard: [{ terrain: 'forest', loc: 7 }, { terrain: 'water', loc: 2 }],
        players: [
            {
                seat: 0, name: 'Я',
                hunts: [{ terrain: 'forest', loc: 3, gold: 1 }],
                trackTokens: { forest: true, mountain: false, water: false },
                vulns: [{ terrain: 'forest', n: 1 }, { terrain: 'forest', n: 3 }],
            },
            {
                seat: 1, name: 'Другой',
                // чужой жетон выслеживания на той же местности и чужой жетон следа на другой
                hunts: [{ terrain: 'forest', loc: 5, gold: 0 }, { terrain: 'mountain', loc: 9, gold: 2 }],
                trackTokens: { forest: true, mountain: true, water: false },
                vulns: [{ terrain: 'mountain', n: 2 }],
            },
        ],
    };
}

test('monsterTokens: жетон уязвимости и мой жетон выслеживания видны вместе', () => {
    const t = monsterTokens(view(), 'forest', 0);
    assert.deepEqual(t.vuln, { loc: 7 }, 'жетон уязвимости на столе и его локация');
    assert.deepEqual(t.hunts.map(h => [h.seat, h.loc, h.own]), [[0, 3, true], [1, 5, false]], 'оба жетона выслеживания, свой помечен');
    assert.equal(t.trail, true, 'мой жетон следа этой местности');
    assert.equal(t.vulnCount, 2, 'мои жетоны уязвимости этой местности');
});

test('monsterTokens: чужая местность не подсвечивает мой жетон следа', () => {
    const t = monsterTokens(view(), 'mountain', 0);
    assert.equal(t.vuln, null, 'на этой местности жетона уязвимости нет');
    assert.deepEqual(t.hunts.map(h => [h.seat, h.own]), [[1, false]], 'чужой жетон выслеживания остаётся виден как чужой');
    assert.equal(t.trail, false, 'у меня нет жетона следа этой местности');
    assert.equal(t.vulnCount, 0);
});

test('monsterTokens: у другого места свои жетоны, моих не видно', () => {
    const t = monsterTokens(view(), 'forest', 1);
    assert.equal(t.trail, true, 'его собственный жетон следа');
    assert.deepEqual(t.hunts.map(h => h.own), [false, true], 'свои и чужие различаются');
    assert.equal(t.vulnCount, 0, 'мои жетоны уязвимости ему не принадлежат');
    const nothing = monsterTokens(view(), 'water', -1);
    assert.equal(nothing.trail, false, 'без места за столом жетонов следа нет');
    assert.equal(nothing.vulnCount, 0);
});

test('huntTokens: жетоны выслеживания одной местности со всех мест', () => {
    assert.deepEqual(huntTokens(view(), 'water'), [], 'на воде их нет');
    assert.deepEqual(huntTokens({ players: [] }, 'forest'), [], 'пустой стол');
});

function game({ players = 2 } = {}) {
    const st = createGame({ seed: 7, exp: {}, players: Array.from({ length: players }, (_, i) => ({ name: i ? 'Другой' : 'Я', school: i ? 'cat' : 'wolf', bot: 0 })) });
    resolvePrompts(st, apply);
    st.log = [];
    return st;
}

test('ожидание: в журнал пишется «Ждём: имя — что», повтор того же вопроса не дублируется', () => {
    const st = game();
    const prompt = (seat, title) => ({ seat, kind: 'choice', title, options: [{ id: 'a', label: 'A' }] });
    ask(st, prompt(0, 'Я: выбрать карту'));
    assert.deepEqual(st.log.map(x => x.t), ['Ждём: Я — выбрать карту'], 'имя игрока без повтора в заголовке');
    assert.equal(st.log[0].kind, 'wait');
    assert.equal(st.log[0].seat, 0);
    ask(st, prompt(0, 'Я: выбрать карту'));
    assert.equal(st.log.length, 1, 'тот же вопрос второй раз не объявляется');
    ask(st, prompt(1, 'Другой: выбрать карту'));
    assert.equal(st.log.length, 2, 'другой игрок объявляется отдельно');
    assert.equal(st.log[1].t, 'Ждём: Другой — выбрать карту');
});

test('ожидание: отвеченный вопрос и боты в журнал не попадают', () => {
    const st = game();
    st.players[1].bot = 1;
    ask(st, { seat: 1, kind: 'choice', title: 'Другой: выбрать', options: [{ id: 'a', label: 'A' }] });
    assert.equal(st.log.length, 0, 'бот отвечает сразу — объявлять нечего');
    st.prompt = null;
    st.queue = [];
    run(st);
    assert.equal(st.waitLogged, null, 'после ответа ожидание можно объявить снова');
});
