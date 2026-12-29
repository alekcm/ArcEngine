// EU4 V7: Ideas and Missions — rules/08-ideas.md (Research, Prestige, display,
// Government Forms) and rules/17 §17.2-17.3 (Missions and Milestones).
// The faces are the extracted sheets (data/ideas.json); nothing is invented here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

/** A started party in the Action Phase; the Turn on seat 0 unless asked otherwise. */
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
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.turn.age = 1;
    for (const seat of [0, 1]) {
        state.mats[seat].ducats = 30;
        state.mats[seat].monarch = { adm: 9, dip: 9, mil: 9 };
        state.mats[seat].prestige = 0;
    }
    return state;
}

const turnBack = state => { state.turn.seat = 0; };

test('идеи: листы извлечены в данные — 30 идей и миссии держав', () => {
    const P = page();
    assert.equal(P.Data0.ideas.ideas.length, 30, 'три листа по десять лиц');
    for (const deck of ['adm', 'dip', 'mil']) {
        assert.equal(P.Data0.ideas.ideas.filter(i => i.deck === deck).length, 10, deck);
        assert.ok(P.Data0.ideas.ideas.some(i => i.deck === deck && i.basic), 'Basic Idea в каждой колоде');
    }
    const castile = P.Data0.ideas.missions.filter(m => m.realm === 'castile');
    assert.ok(castile.length > 0, 'миссии Кастилии извлечены');
    assert.ok(castile.every(m => m.requirement), 'у каждой миссии есть условие');
    assert.ok(castile.every(m => m.prestige >= 0));
});

test('идеи: витрина — по три лица каждой колоды, с ценой и текстом', () => {
    const P = page();
    const state = party(P);
    const book = P.Rules.ideaDisplay(state);
    for (const deck of ['adm', 'dip', 'mil']) {
        assert.equal(book.display[deck].length, P.Data.IDEAS.DISPLAY_PER_TYPE);
        for (const id of book.display[deck]) {
            const face = P.Data0.ideas.ideas.find(i => i.id === id);
            assert.equal(face.deck, deck);
            assert.ok(face.cost > 0 && face.text.length);
        }
    }
});

test('идеи: исследование платит своей властью и даёт престиж', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const book = P.Rules.ideaDisplay(state);
    const id = book.display.adm[0];
    const face = P.Data0.ideas.ideas.find(i => i.id === id);
    if (face.age && face.age > state.turn.age) state.turn.age = face.age;
    const adm = mat.monarch.adm;
    const res = P.Rules.apply(state, { t: 'research', idea: id }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.monarch.adm, adm - face.cost, 'цена взята с карты');
    assert.equal(mat.prestige, P.Data.IDEAS.PRESTIGE);
    assert.ok(mat.ideas.includes(id), 'жетон стоит на карте');
    assert.equal(state.ideas.researched[id].length, 1);
});

test('идеи: второй и третий исследователь приносят престиж и тем, кто уже взял', () => {
    const P = page();
    const state = party(P);
    const book = P.Rules.ideaDisplay(state);
    const id = book.display.dip[0];
    const face = P.Data0.ideas.ideas.find(i => i.id === id);
    if (face.age && face.age > state.turn.age) state.turn.age = face.age;
    P.Rules.apply(state, { t: 'research', idea: id }, { seat: 0 });
    // Castile is not the only seat: the Turn has gone to France, and the test
    // gives it back to let the second Realm research on its own Turn.
    state.turn.seat = 1;
    state.mats[1].prestige = 0;
    const second = P.Rules.apply(state, { t: 'research', idea: id }, { seat: 1 });
    assert.equal(second.ok, true, second.reason);
    // The researcher scores 2, the earlier owner scores 1 more (§08-ideas).
    assert.equal(state.mats[1].prestige, P.Data.IDEAS.PRESTIGE);
    assert.equal(state.mats[0].prestige, P.Data.IDEAS.PRESTIGE + P.Data.IDEAS.PRESTIGE_EARLIER);
    // Nobody researches the same Idea twice.
    turnBack(state);
    const again = P.Rules.apply(state, { t: 'research', idea: id }, { seat: 0 });
    assert.equal(again.ok, false);
    assert.match(again.reason, /уже/);
});

test('идеи: чужой власти не хватает — отказ, витрина не тронута', () => {
    const P = page();
    const state = party(P);
    const book = P.Rules.ideaDisplay(state);
    const id = book.display.mil[0];
    const face = P.Data0.ideas.ideas.find(i => i.id === id);
    if (face.age && face.age > state.turn.age) state.turn.age = face.age;
    state.mats[0].monarch.mil = 0;
    const res = P.Rules.apply(state, { t: 'research', idea: id }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /власти/);
    assert.equal(state.ideas.researched[id], undefined);
    // An Idea off the display cannot be researched.
    state.mats[0].monarch.mil = 9;
    const hidden = P.Data0.ideas.ideas.find(i => !book.display[i.deck].includes(i.id));
    const res2 = P.Rules.apply(state, { t: 'research', idea: hidden.id }, { seat: 0 });
    assert.equal(res2.ok, false);
    assert.match(res2.reason, /витрин/);
});

test('идеи: форму правления держат по одной (Government Form)', () => {
    const P = page();
    const state = party(P);
    const gov = P.Data0.ideas.ideas.filter(i => i.government);
    assert.ok(gov.length >= 2, 'в данных больше одной формы правления');
    state.turn.age = 4;
    const book = P.Rules.ideaDisplay(state);
    // Every form has to stand in the column of its own Monarch Power type: the
    // display is searched by the face's deck, so a form filed under another type
    // is simply not on display (that is what the rule says, not a test detail).
    for (const face of gov) book.display[face.deck] = [face.id];
    const first = P.Rules.apply(state, { t: 'research', idea: gov[0].id }, { seat: 0 });
    assert.equal(first.ok, true, first.reason);
    // The printed "Instant effect" of the form may ask a question (Absolute
    // Monarchy: 2 Monarch Power of which type?) — answer it before the next Turn.
    for (let i = 0; state.contentEvent?.question && i < 5; i++) {
        const q = state.contentEvent.question;
        const a = P.Rules.apply(state, { t: 'answerEvent', event: state.contentEvent.id, decision: q.token, reward: q.choices[0].id }, { seat: q.seat });
        assert.equal(a.ok, true, a.reason);
    }
    turnBack(state);
    const second = P.Rules.apply(state, { t: 'research', idea: gov[1].id }, { seat: 0 });
    assert.equal(second.ok, true, second.reason);
    // When the new form's Instant effect opens a question, the research line is
    // already in the journal rather than in the returned result.
    const line = second.result.log?.kind === 'research' ? second.result.log : state.log.findLast(l => l.kind === 'research');
    assert.equal(line.data.dropped, gov[0].title, 'прежняя форма снята');
    assert.equal(state.mats[0].ideas.includes(gov[0].id), false);
    assert.equal(state.mats[0].ideas.includes(gov[1].id), true);
    assert.equal((state.ideas.researched[gov[0].id] || []).length, 0, 'жетон снят со старой карты');
});

test('идеи: слишком ранняя эпоха — отказ', () => {
    const P = page();
    const state = party(P);
    const late = P.Data0.ideas.ideas.find(i => i.age && i.age > 1);
    assert.ok(late, 'в данных есть идея поздней эпохи');
    state.turn.age = 1;
    state.ideas = { display: { adm: [], dip: [], mil: [] }, researched: {} };
    state.ideas.display[late.deck] = [late.id];
    state.mats[0].monarch = { adm: 9, dip: 9, mil: 9 };
    const res = P.Rules.apply(state, { t: 'research', idea: late.id }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /эпохе/);
});

test('миссии: выполненная карта уходит, свободный слот заполняется только в Draw', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    // The hand fills itself from the Realm's own sheet (17.2: two Missions).
    P.Rules.missionHand(state, mat);
    assert.equal(mat.missions.length, P.Data.CARDS.MISSIONS);
    const first = 'CASTILE-SPAIN-r01c02';
    const face = P.Data0.ideas.missions.find(m => m.id === first);
    // Reconquista's printed provinces are not all owned at setup.
    const areas = ['CASTILE', 'LEON', 'ANDALUCIA'];
    mat.towns = areas.flatMap(a => P.env.get('EUGeography').area(a, state).provinces)
        .map(name => ({ name, area: P.env.get('EUGeography').province(name, state).area, size: 'small' }));
    mat.rebels = []; state.rebels = [];
    mat.missions = [{ id: first, scored: false }, { id: 'CASTILE-SPAIN-r01c01', scored: false }];
    const variant = P.Rules.missionRewards(state, mat, face).variants[0];
    const targets = Object.fromEntries(variant.choices.map(c => [c.key, c.options.slice(0, c.count)]));
    const res = P.Rules.apply(state, { t: 'scoreMission', id: first, reward: variant.id, targets }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.prestige, face.prestige, 'престиж с карты миссии');
    assert.equal(mat.missions.length, P.Data.CARDS.MISSIONS - 1, 'нет немедленного добора');
    state.turn.phase = 'draw'; P.Rules.missionHand(state, mat);
    assert.equal(mat.missions.length, P.Data.CARDS.MISSIONS);
    assert.equal(mat.missions.some(m => m.id === first), false);
    state.turn.phase = 'action';
    // A Mission not in hand cannot be scored.
    const res2 = P.Rules.apply(state, { t: 'scoreMission', id: first }, { seat: 0 });
    assert.equal(res2.ok, false);
    assert.match(res2.reason, /руке/);
});

test('миссии: миссии — свои у каждой державы', () => {
    const P = page();
    const state = party(P);
    state.mats[1].missions = [];
    P.Rules.missionHand(state, state.mats[1]);
    const mine = state.mats[0].missions.map(m => m.id);
    const theirs = state.mats[1].missions.map(m => m.id);
    assert.equal(theirs.length, P.Data.CARDS.MISSIONS);
    assert.ok(!theirs.some(id => mine.includes(id)), 'руки не пересекаются');
    for (const id of mine.concat(theirs)) {
        const face = P.Data0.ideas.missions.find(m => m.id === id);
        assert.ok(face, id);
    }
    assert.ok(mine.every(id => id.startsWith('CASTILE')));
    assert.ok(theirs.every(id => id.startsWith('FRANCE')));
});

test('вехи автоматически проверяются для завершившего ход игрока, без ручных и повторных наград', () => {
    const P = page(),
        state = party(P);
    const mark = { id: 'MS1-r02c05', title: 'Reliable Government', scored: [], reward: { kind: 'ducats', amount: 5 } };
    state.milestones = [mark];
    for (const m of Object.values(state.mats)) m.monarch = { adm: 3, dip: 3, mil: 3 };
    const end = seat => {
        const r = P.Rules.apply(state, { t: 'influence', area: P.Rules.influenceOptions(state, seat).areas[0].area, count: 1 }, { seat });
        assert.ok(r.ok, r.reason);
    };
    state.mats[0].stability = 1;
    state.mats[1].stability = 2;
    assert.equal(P.Rules.apply(state, { t: 'scoreMilestone', id: mark.id }, { seat: 0 }).ok, false);
    end(0);
    assert.deepEqual([...state.milestones[0].scored], []);
    end(1);
    state.mats[0].stability = 2;
    end(0);
    end(1);
    assert.deepEqual([...state.milestones[0].scored], [1, 0]);
    assert.deepEqual([state.mats[1].prestige, state.mats[0].prestige], [5, 3]);
    assert.deepEqual([state.mats[1].ducats, state.mats[0].ducats], [35, 35]);
    assert.equal(state.log.filter(e => e.kind === 'milestone').length, 2);
});

test('идеи и миссии: вид отдаёт витрину, руку и вехи, но не чужие идеи', () => {
    const P = page();
    const state = party(P);
    const book = P.Rules.ideaDisplay(state);
    const id = book.display.adm[0];
    const face = P.Data0.ideas.ideas.find(i => i.id === id);
    if (face.age && face.age > state.turn.age) state.turn.age = face.age;
    P.Rules.apply(state, { t: 'research', idea: id }, { seat: 0 });
    P.Rules.missionHand(state, state.mats[0]);
    const mine = P.View.build(state, 0);
    const theirs = P.View.build(state, 1);
    assert.ok(mine.ideas.mine.some(i => i.id === id), 'своя идея видна');
    assert.equal(theirs.ideas.mine.some(i => i.id === id), false, 'чужая идея не в «моих»');
    assert.equal(theirs.ideas.columns.adm.find(i => i.id === id).owners, 1, 'но число жетонов публично');
    assert.equal(mine.missions.hand.length, P.Data.CARDS.MISSIONS);
    assert.equal(mine.ideas.prestige, P.Data.IDEAS.PRESTIGE);
    for (const name of ['research', 'scoreMission']) assert.ok(mine.actions.includes(name));
});

test('конец хода: проверяются только вехи стола, а награда не замыкает цепочку в тот же ход', () => {
    const P = page(),
        state = party(P),
        mat = state.mats[0];
    state.milestones = [
        { id: 'stable', title: 'Reliable Government', scored: [], reward: { kind: 'power', power: 'adm', amount: 2 } },
        { id: 'power', title: 'Focus Power', scored: [] }
    ];
    mat.stability = 2;
    mat.monarch = { adm: 6, dip: 3, mil: 3 };
    const end = () => P.Rules.apply(state, { t: 'influence', area: P.Rules.influenceOptions(state, 0).areas[0].area, count: 1 }, { seat: 0 });
    assert.ok(end().ok);
    assert.equal(mat.monarch.adm, 8);
    assert.deepEqual([...state.milestones[1].scored], []);
    turnBack(state);
    assert.ok(end().ok);
    assert.deepEqual([...state.milestones[1].scored], [0]);
});

test('вехи: пас тоже завершает ход, а многократное чтение панели ничего не начисляет', () => {
    const P = page(),
        s = party(P);
    s.milestones = [{ id: 'p', title: 'Focus Power', scored: [] }];
    s.mats[0].eventsTaken = 2;
    P.View.build(s, 0);
    P.View.build(s, 1);
    assert.deepEqual([...s.milestones[0].scored], []);
    const r = P.Rules.apply(s, { t: 'pass' }, { seat: 0 });
    assert.ok(r.ok, r.reason);
    assert.deepEqual([...s.milestones[0].scored], [0]);
    assert.equal(s.mats[0].prestige, 5);
});

test('вехи с фазовым условием не выдаются в фазе действий; в шаге III.I важен размер державы', () => {
    const P = page(),
        s = party(P);
    s.milestones = [{ id: 's', title: 'Suppress Revolts', scored: [] }];
    assert.ok(P.Rules.apply(s, { t: 'changeFocus', to: 'adm' }, { seat: 0 }).ok);
    assert.deepEqual([...s.milestones[0].scored], []);
    s.turn.phase = 'peace';
    s.turn.step = 'I';
    s.peace = {};
    for (const m of Object.values(s.mats)) for (const t of [...m.towns, ...m.vassals]) t.unrest = false;
    s.mats[0].towns = s.mats[0].towns.slice(0, 1);
    s.turn.first = 0;
    const r = P.Rules.apply(s, { t: 'peaceStep' }, { seat: 0 });
    assert.ok(r.ok, r.reason);
    assert.deepEqual([...s.milestones[0].scored], [1, 0]);
});

test('все лица базового набора и DD безопасно проверяются на обычном игровом состоянии', () => {
    const P = page(),
        s = party(P);
    s.milestones = [...P.Data0.ideas.milestones, ...P.Data0.ideas.ddMilestones].map(f => ({
        ...f,
        reward: null,
        scored: []
    }));
    const r = P.Rules.apply(s, { t: 'changeFocus', to: 'adm' }, { seat: 0 });
    assert.ok(r.ok, r.reason);
    assert.ok(s.milestones.find(m => m.title === 'Focus Power').scored.includes(0));
    assert.ok(!s.milestones.find(m => m.title === 'Epic Victory').scored.length);
});
