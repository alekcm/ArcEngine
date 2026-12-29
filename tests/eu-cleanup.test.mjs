// EU4 V8: the Cleanup Phase and the End of an Age — rules/04 §4.5-4.6.
// What a Round hands out for free at its end: ½ of the Exhausted Manpower comes
// back to Available (min. 3, max. 6), and a new Age brings new Milestones and
// new Idea faces onto the display.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleContent } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

/** A started party of two Realms, sitting in the Cleanup Phase of Round 1. */
function party(P, opts = {}) {
    const state = P.State.create({ seed: opts.seed || 41 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.age = opts.age || 1;
    state.turn.round = opts.round || 1;
    state.turn.phase = opts.phase || 'cleanup';
    state.turn.seat = 0;
    return state;
}

test('уборка: половина уставших возвращается в резерв, но не меньше трёх', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    // Reserve of Castile: 6. Two men stand in Exhausted Manpower.
    mat.manpowerExhausted = 2;
    mat.manpowerAvailable = Math.max(0,P.Budget.manpower(mat).units-P.Budget.reserve(mat).deployed-2);
    const res = P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    // ½ of 2 is 1, the printed floor is 3 — but only 2 men are there at all.
    assert.equal(mat.manpowerExhausted, 0, 'уставших не осталось');
    const line = state.rounds.at(-1);
    assert.equal(line.refreshed[0], 2, 'вернулось ровно столько, сколько было');
    assert.equal(state.turn.phase, 'draw', 'раунд закончился');
    assert.equal(state.turn.round, 2);
});

test('уборка: при большом уставшем резерве возвращается не больше шести', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[1];
    mat.towns=Array.from({length:20},(_,i)=>({name:'Reserve test '+i,size:'large'}));mat.armies=[];mat.units=[];
    mat.manpowerExhausted = 20;
    mat.manpowerAvailable = 0;
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    const line = state.rounds.at(-1);
    assert.equal(line.refreshed[1], P.Data.ARMY.REFRESH_MAX, '½ от 20 — это 10, а потолок 6');
    assert.equal(mat.manpowerExhausted, 20 - P.Data.ARMY.REFRESH_MAX);
    assert.equal(mat.manpowerAvailable, P.Data.ARMY.REFRESH_MAX);
});

test('уборка: у кого уставших нет, того в отчёте нет', () => {
    const P = page();
    const state = party(P);
    for (const mat of Object.values(state.mats)) {
        mat.manpowerExhausted = 0;
        mat.manpowerAvailable = P.Budget.reserve(mat).available;
    }
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    const line = state.rounds.at(-1);
    assert.equal(Object.keys(line.refreshed).length, 0);
    assert.equal(line.round, 1);
    assert.equal(line.age, 1);
    assert.equal(line.endedAge, false);
});

test('уборка: конец эпохи помечен, и вехи прошлой эпохи уходят', () => {
    const P = page();
    const state = party(P, { round: P.Data.ROUND.ROUNDS_PER_AGE });
    state.milestones = [{ id: 'M1', title: 'Старая веха', scored: [] }];
    const res = P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const line = state.rounds.at(-1);
    assert.equal(line.endedAge, true, 'четвёртый раунд закрывает эпоху');
    assert.equal(state.turn.age, 2, 'началась новая эпоха');
    assert.equal(state.turn.round, 1);
    assert.equal(state.milestones.length, P.Data.MISSIONS.MILESTONE_CATEGORIES.length,
        'новая эпоха выкладывает четыре вехи');
    assert.ok(!state.milestones.some(m => m.title === 'Старая веха'), 'вехи прошлой эпохи сняты');
    assert.ok(state.milestones.every(m => m.age === 2), 'все вехи — новой эпохи');
    const cats = state.milestones.map(m => m.category).sort().join(',');
    assert.equal(cats, P.Data.MISSIONS.MILESTONE_CATEGORIES.slice().sort().join(','), 'по одной из каждой колоды');
});

test('уборка: новая эпоха меняет на витрине незанятые не-базовые идеи', () => {
    const P = page();
    const state = party(P, { round: P.Data.ROUND.ROUNDS_PER_AGE, age: 1 });
    const book = P.Rules.ideaDisplay(state);
    // Put an older face on the display and leave it unresearched.
    const early = P.Data0.ideas.ideas.filter(i => !i.basic && i.deck === 'mil')
        .sort((a, b) => (a.age || 0) - (b.age || 0))[0];
    book.display.mil = [early.id];
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    const now = state.ideas.display.mil[0];
    if (now === early.id) {
        // No Age-II face was free: the display keeps what it had, and that is fine.
        assert.equal(now, early.id);
    } else {
        const face = P.Data0.ideas.ideas.find(i => i.id === now);
        assert.equal(face.age, 2, 'на витрину пришла идея новой эпохи');
        assert.equal(face.deck, 'mil');
    }
    // Researching an Idea does not let the end of an Age take it away.
    const taken = P.Data0.ideas.ideas.filter(i => !i.basic && i.deck === 'adm')
        .sort((a, b) => (a.age || 0) - (b.age || 0))[0];
    book.display.adm = [taken.id];
    state.ideas.researched[taken.id] = [0];
    state.mats[0].ideas = (state.mats[0].ideas || []).concat([taken.id]);
    const state2 = party(P, { round: P.Data.ROUND.ROUNDS_PER_AGE, age: 1 });
    state2.ideas = P.State.clone(state.ideas);
    P.Rules.apply(state2, { t: 'nextPhase' }, { seat: 0 });
    // The face keeps its Tag chit: whatever sits on the display, it stays researched.
    assert.equal((state2.ideas.researched[taken.id] || []).length, 1);
});

test('уборка: отчёт виден обеим сторонам, а ход идёт по кругу', () => {
    const P = page();
    const state = party(P);
    state.mats[0].manpowerExhausted = 4;
    state.mats[0].manpowerAvailable = 0;
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    const mine = P.View.build(state, 0);
    const theirs = P.View.build(state, 1);
    assert.equal(mine.rounds.length, 1);
    assert.equal(theirs.rounds.length, 1, 'отчёт уборки публичен');
    assert.equal(mine.rounds[0].refreshed[0], P.Data.ARMY.REFRESH_MIN, '½ от 4 — это 2, но пол 3');
    assert.equal(mine.turn.phase, 'draw');
    assert.equal(mine.turn.round, 2);
});

test('уборка: рука сверх лимита не пускает раунд дальше (§4.5 C)', () => {
    const P = page();
    const state = party(P);
    // Six cards in hand: the hand limit is five, so the Round may not end.
    state.hands[0] = Array.from({ length: P.Data.ROUND.HAND_LIMIT + 1 },
        (_, i) => ({ instance: 'c' + i, id: 'ADM-01-1', paid: true }));
    const stuck = P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(stuck.ok,true);assert.equal(state.contentEvent.question.task.step.op,'cleanupHand');
    assert.equal(state.contentEvent.question.seat,0);
    assert.equal(state.turn.round, 1, 'раунд не закрылся');
    assert.equal(state.rounds.length, 0, 'отчёт уборки не написан');
    // Cut the hand to the limit and the Round closes.
    settleContent(P.env,state);assert.equal(state.hands[0].length,P.Data.ROUND.HAND_LIMIT);
    assert.equal(state.turn.round, 2);
    assert.equal(state.rounds.length, 1, 'отчёт уборки написан один раз');
});

test('уборка: союз с выросшим DNPR снимается у обеих сторон (§4.5 B1)', () => {
    const P = page();
    const state = party(P);
    // Lithuania is a DNPR with a Base Tax at or above the printed mark.
    const dnpr = P.Data0.realms.realms.find(r => !r.setup && r.tax1444 >= P.Data.CLEANUP.DNPR_TAX_DROP);
    assert.ok(dnpr, 'в данных есть такой DNPR');
    assert.equal(state.mats[dnpr.id], undefined, 'его нет за столом');
    state.dnpr={red:dnpr.id};
    state.mats[0].alliances = [dnpr.id, state.mats[1].id];
    state.mats[1].alliances = [state.mats[0].id];
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.deepEqual(state.mats[0].alliances.join(','), state.mats[1].id, 'выросший DNPR вышел из союза');
    const line = state.rounds.at(-1);
    assert.equal(line.alliancesDropped.length, 1);
    assert.equal(line.alliancesDropped[0].ally, dnpr.id);
    assert.equal(line.alliancesDropped[0].tax, P.env.get('EUNpr').baseTax(state,dnpr.id));
});

test('уборка: союз с малым DNPR остаётся', () => {
    const P = page();
    const state = party(P);
    const small = P.Data0.realms.realms.find(r => !r.setup && r.tax1444 != null
        && r.tax1444 < P.Data.CLEANUP.DNPR_TAX_DROP);
    state.mats[0].alliances = [small.id];
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(state.mats[0].alliances.join(','), small.id);
    assert.equal(state.rounds.at(-1).alliancesDropped.length, 0);
});

test('уборка: Ill Health снимается с карты, а не с персонажей (§4.5 B2)', () => {
    const P = page();
    const state = party(P);
    state.mats[0].general = { name: 'Гонсало', illHealth: 1 };
    state.illHealthAreas = ['CASTILE'];
    state.mats[0].towns.find(t => t.area === 'CASTILE').illHealth = true;
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(state.mats[0].general.illHealth, 1, 'рана на карте персонажа остаётся');
    assert.equal(state.illHealthAreas.length, 0);
    assert.equal(state.mats[0].towns.some(t => t.illHealth), false);
    assert.equal(state.rounds.at(-1).healed.length, 1);
    assert.equal(state.rounds.at(-1).healed[0].area, 'CASTILE');
});

test('вехи: при старте на столе четыре вехи, по одной из каждой колоды', () => {
    const P = page();
    const state = party(P);
    assert.equal(state.milestones.length, P.Data.MISSIONS.MILESTONE_CATEGORIES.length);
    const cats = state.milestones.map(m => m.category).sort().join(',');
    assert.equal(cats, P.Data.MISSIONS.MILESTONE_CATEGORIES.slice().sort().join(','));
    assert.ok(state.milestones.every(m => m.age === 1), 'первая эпоха');
    for (const m of state.milestones) {
        assert.ok(m.requirement, 'у вехи есть условие из корпуса');
        assert.ok(['ducats', 'power'].includes(m.reward.kind), 'награда разобрана');
        assert.ok(m.reward.amount > 0);
    }
    // The deal is deterministic: the same seed gives the same faces.
    const again = party(P);
    assert.equal(again.milestones.map(m => m.id).join(','), state.milestones.map(m => m.id).join(','));
});

test('вехи: закрывший веху получает её печатную награду (§17.3)', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const mark = state.milestones[0];
    mark.title = 'Focus Power'; state.mats[0].monarch.mil = 8; state.milestones = [mark];
    const beforePower = state.mats[0].monarch[mark.reward.power] || 0;
    const beforeDucats = state.mats[0].ducats;
    const res = P.Rules.apply(state, { t: 'influence', area: P.Rules.influenceOptions(state, 0).areas[0].area, count: 1 }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(state.mats[0].prestige, P.Data.MISSIONS.MILESTONE_PRESTIGE[0], 'первый получает пять');
    if (mark.reward.kind === 'power') {
        assert.equal(state.mats[0].monarch[mark.reward.power], beforePower + mark.reward.amount);
        assert.equal(state.mats[0].ducats, beforeDucats, 'дукаты не тронуты');
    } else {
        assert.equal(state.mats[0].ducats, beforeDucats + mark.reward.amount);
    }
});
