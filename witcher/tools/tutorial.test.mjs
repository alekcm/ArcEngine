// The tutorial mission: setup, the plan of exactly five turns, and the help that keeps to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, createGame, options } from '../shared/engine/core.mjs';
import { viewFor } from '../shared/view.mjs';
import { botCommand } from '../shared/bots.mjs';
import { ARD_SKELLIG, KAER_SEREN, NOVIGRAD, TUTORIAL_STEPS, TUTORIAL_TURNS, tutorialStep } from '../shared/engine/tutorial-rules.mjs';
import { createTutorialGame, tutorialAfterCommand, tutorialScene } from '../shared/tutorial.mjs';
import { tutorialLesson } from '../shared/tutorial-lessons.mjs';
import { ensureExplore } from '../shared/engine/explore.mjs';
import { comboError } from '../shared/engine/fight.mjs';
import { TUTORIAL_DROWNER_ID } from '../shared/data/tutorial-data.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
/** The same order as in server.mjs: the command, then the progress of the mission. */
function run(state, cmd) {
    const before = clone(state);
    const r = apply(state, 0, cmd);
    if (r.ok) tutorialAfterCommand(state, before, 0, cmd);
    return r;
}
const must = (state, cmd) => { const r = run(state, cmd); assert.ok(r.ok, `${JSON.stringify(cmd)}: ${r.err}`); };
/** Mission at the beginning of the task `step`, reached by the pupil below. */
function at(step) {
    const state = createTutorialGame('Ученик');
    for (let n = 0; n < 2000 && tutorialStep(state) !== step; n++) follow(state);
    while (state.prompt) follow(state);
    assert.equal(tutorialStep(state), step);
    return state;
}
/** Any legal payment: the bot's own choice may refuse to spend its last cards. */
function payment(state, to) {
    const h = state.players[0].hand;
    const ways = [...h.map(id => ({ cards: [id], gold: 0 })), ...h.map(id => ({ cards: [id], gold: 1 })), ...h.slice(1).map(id => ({ cards: [h[0], id], gold: 0 }))];
    return ways.find(w => apply(clone(state), 0, { t: 'move', to, ...w }).ok);
}
/** Every command the interface offers in phase I. */
function offered(state) {
    const o = options(state, 0), list = [];
    for (const m of o.moves) { const pay = payment(state, m.to); if (pay) list.push({ t: 'move', to: m.to, ...pay }); }
    if (o.loc && !o.loc.err) { list.push({ t: 'loc' }); for (const c of o.loc.choices || []) if (!c.err) list.push({ t: 'loc', slot: c.id, skill: c.id }); }
    for (const q of o.quests) if (!q.err) list.push({ t: 'quest', i: q.i });
    for (const x of o.phase2) if (!x.err) list.push(x.id.startsWith('explore-') ? { t: 'explore', deck: x.id.slice(8) } : { t: x.id });
    return list.filter(c => apply(clone(state), 0, c).ok);
}
/** The pupil: story button, prompt, battle, else one of the offered commands (`pick` chooses). */
function follow(state, pick = (list) => list[0], randomBattle = false) {
    const p = state.players[0], step = tutorialStep(state), view = viewFor(state, 0), o = options(state, 0);
    const lesson = tutorialLesson(view);
    // Neutral narration: rule and purpose in a single `explain`, `task` describing the screen —
    // no textbook `basis`/`why` pair, no `undefined`/`NaN`, no second person and no commands
    // in the prose (quoted button labels in `button` are the game's own UI).
    assert.ok(lesson.title && lesson.explain && lesson.task && lesson.explain !== lesson.task
        && !('basis' in lesson) && !('why' in lesson) && !/undefined|NaN/.test(JSON.stringify(lesson)), JSON.stringify(lesson));
    assert.ok(!/\b(ты|тебя|тебе|тобой|твой|твоя|твоё|твои|твоим|твоей|твою|твоих)\b/i.test(JSON.stringify(lesson)), `на «ты» в уроке: ${JSON.stringify(lesson)}`);
    assert.ok(!/\b(нажми|выбери|иди|жми|разыграй|повысь|убери|смотри|посмотри|прочитай|продолжай|сбрось|собирай|раскрой|сделай|осмотри|поиграй)\b/i
        .test(JSON.stringify([lesson.explain, lesson.task, lesson.note])), `приказной тон в уроке: ${JSON.stringify(lesson)}`);
    assert.equal(lesson.turn, p.turns);
    if (state.prompt) {
        if (state.prompt.ui === 'poker') return must(state, { t: 'answer', ids: state.prompt.min ? [0] : [] });
        return must(state, botCommand(view, { options: o }));
    }
    if (state.fight) {
        const d = state.tutorial.practice;
        if (step === 'monster') {
            const elixir = !d.elixir && o.fight?.elixirs?.find(x => !x.err), bomb = !d.bomb && o.fight?.bombs?.find(x => !x.err);
            if (elixir) return must(state, { t: 'elixir', id: elixir.id });
            if (bomb) return must(state, { t: 'bomb', id: bomb.id });
        }
        if (randomBattle) {
            const choices = [];
            const grow = ids => {
                for (const id of p.hand) if (!ids.includes(id)) {
                    const next = [...ids, id];
                    if (comboError(state, p, next)) continue;
                    choices.push(next);
                    if (next.length < 4) grow(next);
                }
            };
            grow([]);
            return must(state, { t: 'combo', ids: choices.length ? pick(choices) : [] });
        }
        return must(state, botCommand(view, { options: o }));
    }
    if (lesson.action) { assert.ok(tutorialScene(state, 0, lesson.action).ok); return; }
    const list = offered(state);
    assert.ok(list.length, `нет ни одного действия на шаге ${step}`);
    must(state, pick(list));
}

test('начало миссии: дополнения включены, легендарная охота скрыта, карты первых уроков в руке', () => {
    const state = createTutorialGame('Ученик');
    const p = state.players[0];
    assert.equal(state.solo, true);
    assert.equal(p.school, 'wolf');
    assert.equal(p.loc, 3);
    assert.ok(state.exp.includes('skellige') && state.exp.includes('trail'));
    assert.ok(!state.exp.includes('legendary') && !state.legend);
    assert.deepEqual(p.hand, ['W-START-04']);
    assert.ok(state.sk.ships.includes(KAER_SEREN) && !state.sk.ships.includes(NOVIGRAD));
    assert.equal(state.slots.find(s => s.practice).mon, TUTORIAL_DROWNER_ID);
    assert.equal(tutorialLesson(viewFor(state, 0)).step, 'go');
    assert.equal(tutorialLesson(viewFor(createGame({ seed: 1, players: [{ name: 'А', school: 'wolf' }], mode: 'base' }), 0)), null, 'в обычной партии карточки нет');
});

test('миссия всегда занимает ровно 5 ходов, что бы ни выбирал игрок и как бы ни шли бои', () => {
    let lost = 0;
    for (let i = 0; i < 60; i++) {
        const state = createTutorialGame('Ученик');
        if (i) state.rng = (i * 2654435761) | 0; // the first game is the one every player gets
        let r = i * 7919 + 1;
        const pick = (list) => list[(r = (r * 48271) % 2147483647) % list.length];
        const seen = [], byTurn = [[], [], [], [], []];
        for (let n = 0; n < 3000 && state.stage !== 'over'; n++) {
            const step = tutorialStep(state), turn = state.players[0].turns;
            if (seen.at(-1) !== step) { seen.push(step); }
            if (!state.prompt && !state.fight && !byTurn[turn - 1].includes(step)) byTurn[turn - 1].push(step);
            follow(state, pick);
            if (state.events.some(e => e.k === 'fightEnd' && e.mon === 'TUT-SHADOW' && e.result === 'lose')) lost++;
        }
        assert.equal(state.winner, 0, `партия ${i}: ${seen.at(-1)}`);
        assert.equal(state.players[0].turns, 5, `партия ${i}`);
        assert.deepEqual(seen, TUTORIAL_STEPS);
        assert.deepEqual(byTurn, TUTORIAL_TURNS.map(x => x.filter(y => y !== 'lastStand')), `партия ${i}: задания распределены по ходам`);
        // The bomb lesson needs a free alchemy charge, and the monster now attacks (and bites:
        // «Алхимия −1») before the pupil's first turn, so the elixir and the bomb no longer fit
        // the same turn. The other practice marks are still required.
        for (const k of ['elixir', 'lastStand', 'defeat']) assert.ok(state.tutorial.practice[k], `партия ${i}: ${k}`);
        assert.equal(tutorialLesson(viewFor(state, 0)).step, 'complete');
    }
    assert.ok(lost > 0, 'проигранные битвы тоже проверены');
});

test('ход нельзя закончить, пока его задания не сделаны', () => {
    for (const step of TUTORIAL_STEPS.filter(x => x !== 'lastStand')) {
        const state = at(step), skip = options(state, 0).phase2.some(x => x.id === 'skipPhase2');
        assert.equal(skip, step === 'endTurn', step);
        if (!skip) assert.equal(apply(clone(state), 0, { t: 'skipPhase2' }).ok, false);
        for (const c of [{ t: 'explore', deck: 'wild' }, { t: 'meditate' }]) assert.equal(apply(clone(state), 0, c).ok, false, step);
    }
});

test('рука соответствует маршруту, а обычные бои заканчиваются победой с первой попытки', () => {
    for (let i = 0; i < 100; i++) {
        const state = createTutorialGame('Ученик');
        state.rng = (i * 2654435761) | 0;
        const battles = []; let lastEvent = null;
        for (let n = 0; n < 2000 && state.stage !== 'over'; n++) {
            if (!state.fight && !state.prompt && state.turn.phase === 1) {
                const p = state.players[0], step = tutorialStep(state);
                const expected = { go: 1, hunt: 0, firstFight: 0, training: p.loc === 1 ? 2 : 3,
                    island: 2, islandSkill: 1, novigrad: 1, endTurn: 0, poker: 0, villageTask: 0,
                    monster: 0, spirit: 1, defeat: 1, falseLead: 1 };
                if (expected[step] != null) assert.equal(p.hand.length, expected[step], step);
            }
            follow(state);
            for (const event of state.events.filter(e => e.k === 'fightEnd')) if (event !== lastEvent) { battles.push([event.mon, event.result]); lastEvent = event; }
        }
        assert.equal(state.winner, 0);
        assert.equal(state.players[0].turns, 5);
        assert.deepEqual(battles.map(x => x[1]), ['win', 'win', 'lose', 'win']);
        assert.equal(battles[2][0], 'TUT-SHADOW');
    }
});

test('случайные допустимые комбинации: обычные бои победны, воспоминание проиграно', () => {
    for (let i = 1; i <= 100; i++) {
        const state = createTutorialGame('Ученик'); state.rng = (i * 2654435761) | 0;
        let seed = i * 7919 + 1;
        const pick = list => list[(seed = seed * 48271 % 2147483647) % list.length];
        const battles = []; let last = null;
        for (let n = 0; n < 2000 && state.stage !== 'over'; n++) {
            follow(state, pick, true);
            for (const e of state.events.filter(e => e.k === 'fightEnd')) if (e !== last) { battles.push([e.mon, e.result]); last = e; }
        }
        assert.equal(state.winner, 0, `партия ${i}`);
        assert.equal(state.players[0].turns, 5);
        assert.deepEqual(battles.map(b => b[1]), ['win', 'win', 'lose', 'win']);
        assert.equal(battles[2][0], 'TUT-SHADOW');
    }
});

test('бой за деревню учит алхимии: эликсир и бомба раньше комбинации', () => {
    const state = at('monster');
    must(state, { t: 'fight' });
    for (let n = 0; n < 10 && (state.prompt || state.fight.stage !== 'witcher'); n++) must(state, botCommand(viewFor(state, 0), { options: options(state, 0) }));
    assert.match(apply(clone(state), 0, { t: 'combo', ids: [state.players[0].hand[0]] }).err, /эликсир/);
});

test('легендарный монстр в одиночной партии ходит в конце хода игрока', () => {
    const state = createGame({ seed: 5, players: [{ name: 'А', school: 'wolf' }], mode: 'legendary', exp: ['legendary'] });
    assert.ok(state.legend);
    const turn = state.players[0].turns;
    for (let n = 0; n < 300 && state.players[0].turns === turn; n++) {
        const o = options(state, 0);
        assert.ok(apply(state, 0, state.prompt || state.fight ? botCommand(viewFor(state, 0), { options: o }) : { t: 'explore', deck: 'wild' }).ok);
        if (state.turn.afterExplore) assert.ok(apply(state, 0, { t: 'endExplore' }).ok);
    }
    assert.equal(state.legend.moveDiscard.length, 1);
});

test('карта города с жетоном задания на острове не даёт запроса без вариантов', () => {
    const state = createGame({ seed: 5, players: [{ name: 'А', school: 'wolf' }], mode: 'skellige', exp: ['skellige'] });
    state.players[0].loc = ARD_SKELLIG;
    if (!state.explore) ensureExplore(state);
    state.explore.city = ['CITY2-45', ...state.explore.city.filter(x => x !== 'CITY2-45')];
    assert.ok(apply(state, 0, { t: 'explore', deck: 'city' }).ok);
    for (let n = 0; state.prompt && n < 10; n++) {
        assert.notDeepEqual(state.prompt.options, []);
        const first = state.prompt.options?.some(x => x.id === 'a' && !x.disabled);
        assert.ok(apply(state, 0, first ? { t: 'answer', choice: 'a' } : botCommand(viewFor(state, 0), { options: options(state, 0) })).ok);
    }
    assert.ok(state.log.some(l => /рядом нет доступных локаций/.test(l.t)));
});
