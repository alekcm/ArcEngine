// EU4 V16: Unrest and Rebels — rules/14 §14.1-14.4 and rules/04 §4.3 G-I.
// Unrest sits on one Province; a Rebel Die is rolled per AREA; the printed table
// of results is paid, substituted or refused, and never silently dropped.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer, contentTable, settleContent, success } from './eu-content-support.mjs';
import { page as fakePage } from './eu-page.mjs';

const NAMES = ['castile', 'france', 'england', 'venice'];

function page() {
    const fake = fakePage();
    return { ...fake, Rebels: fake.env.get('EURebels'), Data: fake.env.get('EURulesData'),
        Effects: fake.env.get('EUEffects') };
}

/** A started party of four. */
function party(P, seed = 13) {
    const state = P.State.create({ seed });
    for (let i = 0; i < NAMES.length; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < NAMES.length; i++) {
        assert.equal(P.env.get('EURules').apply(state, { t: 'pickRealm', realm: NAMES[i] }, { seat: i }).ok, true);
        assert.equal(P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat: i }).ok, true);
    }
    assert.equal(P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    return state;
}

const R = P => P.env.get('EURules');
const log = res => (res && res.result && res.result.log && res.result.log.data) || null;
/** The reason a command refused, wherever the engine put it. */
const why = res => (res && (res.reason || (res.result && res.result.reason))) || '';
const unrestNames = mat => (mat.towns || []).filter(t => t.unrest).map(t => t.name);

/** Force one die face: the die is `EUState.pick`, so the RNG counter is steered. */
function forceFace(P, state, face) {
    const faces = P.Data.REBELS.DIE_FACES;
    const want = faces.indexOf(face);
    assert.ok(want >= 0, 'нет такого лица: ' + face);
    // pick(state, n) = floor(random * n); find the counter that lands on `want`.
    for (let i = 0; i < 400; i++) {
        const probe = P.State.create({ seed: state.seed });
        probe.rng = state.rng;
        if (P.State.pick(probe, faces.length) === want) return;
        state.rng = (state.rng + 1) % 100000;
    }
    throw new Error('лицо ' + face + ' не нашлось');
}

function requiredRoll(P,state){
    state.turn.phase='peace';state.turn.step='I';state.peace={};
    const r=R(P).apply(state,{t:'peaceStep'},{seat:0});assert.equal(r.ok,true,r.reason);settleContent(P.env,state);
    const done=state.log.findLast(l=>l.kind==='peaceStep'&&l.data.step==='I').data.done;
    return done.filter(d=>d.op==='rebelDice');
}
test('мятежи: беспокойство ставится в провинцию и видно в области', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    assert.equal(unrestNames(mat).length, 0, 'стартовое беспокойство не должно быть');
    const res = R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    assert.equal(res.ok, true);
    assert.deepEqual(unrestNames(mat).join(','), 'Salamanca');
    assert.equal(P.Rebels.unrestAreas(mat).map(a => a.area).join(','), 'LEON');
    // One Province, one token: no stack of Unrest on the same Town.
    const again = R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    assert.equal(again.ok, false);
    assert.equal(again.changed, false, 'второй раз токен не ставится');
});

test('мятежи: кубики бросаются за область, не за провинцию', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    R(P).apply(state, { t: 'unrest', province: 'Galicia' }, { seat: 0 });
    const areas = P.Rebels.unrestAreas(mat);
    assert.equal(areas.length, 1, 'две провинции одной области — одна строка');
    assert.equal(areas[0].area, 'LEON');
    assert.equal(areas[0].dice, 2, 'кубик за каждую провинцию с беспокойством');
});

test('мятежи: «восстание» забирает отряд, если он в области', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const origin=mat.armies.find(a=>a.units.some(u=>u.type==='infantry'));
    assert.ok(origin); P.env.get('moveArmy')(mat,origin.where,'LEON');
    const army=mat.armies.find(a=>a.where==='LEON');
    const before=army.units.reduce((n,u)=>n+u.count,0),exhausted=mat.manpowerExhausted||0;
    const reserve=P.env.get('EUBudget').reserve(mat),total=reserve.regularAvailable+reserve.exhausted+reserve.deployed;
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'rebellion');
    const data = {areas:requiredRoll(P,state)};
    assert.equal(data.areas.length,1);assert.equal(data.areas[0].rolls[0].result,'rebellion');
    assert.equal(mat.armies.find(a=>a.where==='LEON').units.reduce((n,u)=>n+u.count,0),before-1);
    assert.equal(mat.manpowerExhausted,exhausted+1,'selected Regular is exhausted, not destroyed');
    assert.equal(!!mat.towns.find(t=>t.name==='Salamanca').rebel,false,'Units absorb Rebellion before Provinces');
    const after=P.env.get('EUBudget').reserve(mat);
    assert.equal(after.regularAvailable+after.exhausted+after.deployed,total);

});

test('мятежи: «−1 власть» уходит в пул, где она есть, и пишется в журнал', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.monarch = { adm: 3, dip: 1, mil: 0 };
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'power');
    const data = {areas:requiredRoll(P,state)};
    const pay = data.areas[0].rolls[0];
    assert.equal(pay.result, 'power');
    // The fullest pool pays first, and only one point leaves the mat.
    assert.equal(mat.monarch.adm + mat.monarch.dip + mat.monarch.mil, 3);
    assert.equal(mat.monarch.adm,2,'owner chooses ADM; no automatic fullest-pool rule');
});

test('мятежи: без власти платят дукатами; без дукатов — заём', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.monarch = { adm: 0, dip: 0, mil: 0 };
    mat.ducats = 10;
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'power');
    const data = {areas:requiredRoll(P,state)};
    assert.equal(data.areas[0].rolls[0].result,'power');
    assert.equal(mat.ducats, 10 - P.Data.REBELS.SUBSTITUTE_DUCATS);
    // No money either: a Loan, printed as one Interest token.
    const state2 = party(P);
    const mat2 = state2.mats[0];
    mat2.monarch = { adm: 0, dip: 0, mil: 0 };
    mat2.ducats = 0;
    R(P).apply(state2, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state2, 'power');
    const data2 = {areas:requiredRoll(P,state2)};
    assert.equal(data2.areas[0].rolls[0].result,'power');assert.equal(mat2.ducats,3);
    assert.equal((mat2.interest || []).length, 1);
});

test('мятежи: «−2 дуката» уходят в общую казну', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.ducats = 20;
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'ducats');
    requiredRoll(P,state);
    assert.equal(mat.ducats, 20 - P.Data.REBELS.DUCATS);
});

test('мятежи: «−1 беспокойство» снимает жетон и область успокаивается', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'unrest');
    const data = {areas:requiredRoll(P,state)};
    assert.equal(data.areas[0].rolls[0].result,'unrest');
    assert.equal(unrestNames(mat).length, 0);
});

test('мятежи: беспокойство под оккупацией не считается (§14.1)', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const town = mat.towns.find(t => t.name === 'Salamanca');
    town.unrest = true;
    town.occupiedBy = { seat: 1, realm: state.mats[1].id, size: town.size };
    assert.equal(P.Rebels.unrestAreas(mat).length, 0, 'занятая провинция не даёт кубика');
    const refused = R(P).apply(state, { t: 'rollRebels' }, { seat: 0 });
    assert.equal(refused.ok, false);
    assert.match(why(refused), /только по требованию|шаге I/);
});

test('мятежи: повстанческий город не считается беспокойством дважды', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'rebellion');
    requiredRoll(P,state);
    assert.ok(mat.towns.find(t => t.name === 'Salamanca').rebel);   // a Unit took the hit
    assert.equal(P.Rebels.unrestAreas(mat).length, 0, 'под повстанцами беспокойство не считается');
});

test('мятежи: повстанцы осаждают по силе — крупная провинция стоит двух', () => {
    const P = page();
    const rows = [
        { name: 'B', size: 'large' }, { name: 'A', size: 'small' }, { name: 'C', size: 'small' },
    ];
    // "The Rebels prefer to Siege Large Provinces, if they have the required
    // Siege Strength": one Unit cannot pay for B, so it takes A; two pay for B.
    assert.equal(P.Rebels.siegeTargets(rows, 1).join(','), 'A');
    assert.equal(P.Rebels.siegeTargets(rows, 2).join(','), 'B');
    assert.equal(P.Rebels.siegeTargets(rows, 3).join(','), 'B,A');
    assert.equal(P.Rebels.siegeTargets(rows, 4).join(','), 'B,A,C');
    assert.equal(P.Rebels.siegeTargets(rows, 0).join(','), '');
});

test('мятежи: шаг H добавляет беспокойство воюющим и при −2 стабильности', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'peace';
    state.turn.step = 'G';
    state.peace = { G: false, H: false, I: false };
    state.wars.push({ id: 'w1', attacker: state.mats[0].id, defender: state.mats[1].id, since: { round: 1 } });
    state.mats[2].stability = -3;
    // A real unresolved War has an occupation; both players decline Peace in D.
    const town = state.mats[1].towns[0]; town.occupiedBy = { seat: 0, realm: state.mats[0].id, size: town.size };
    state.mats[0].occupied = [{ name: town.name, owner: state.mats[1].id }];
    state.turn.step = 'D';
    assert.equal(R(P).apply(state, { t: 'peacePass' }, { seat: 0 }).ok, true);
    assert.equal(R(P).apply(state, { t: 'peacePass' }, { seat: 1 }).ok, true);
    for(let n=0;n<7&&state.turn.step!=='H';n++){assert.equal(R(P).apply(state,{t:'peaceStep'},{seat:0}).ok,true);settleContent(P.env,state);}
    const before=Object.values(state.mats).map(m=>unrestNames(m).length);
    assert.equal(R(P).apply(state,{t:'peaceStep'},{seat:0}).ok,true);settleContent(P.env,state);
    assert.equal(state.turn.step,'I');
    assert.equal(unrestNames(state.mats[0]).length-before[0],2);
    assert.equal(unrestNames(state.mats[1]).length-before[1],2);
    assert.equal(unrestNames(state.mats[2]).length-before[2],1);
    assert.equal(unrestNames(state.mats[3]).length-before[3],0);
});

test('шаг H: при +2 или выше можно снять беспокойство ровно в одной своей провинции', () => {
    for (const [stability, remove] of [[1, false], [2, true], [3, false]]) {
        const P = contentTable(['france', 'austria']);
        P.s.turn.phase = 'peace'; P.s.turn.step = 'H';
        const [own, other] = [P.s.mats[0], P.s.mats[1]];
        own.stability = stability; other.stability = 0;
        const [a, b] = own.towns;
        a.unrest = b.unrest = other.towns[0].unrest = true;
        success(P.run({ t: 'peaceStep' }));
        if (stability >= 2) {
            const decision = P.R.pendingEventView(P.s, 0).decision;
            const choices = decision.variants.map(v => v.id);
            assert.ok(choices.includes(a.name) && choices.includes(b.name) && choices.includes('decline'));
            assert.ok(!choices.includes(other.towns[0].name));
            success(answer(P, remove ? b.name : 'decline'));
        }
        assert.equal(P.s.turn.step, 'I');
        assert.equal(a.unrest, true); assert.equal(b.unrest, !remove);
        assert.equal(other.towns[0].unrest, true);
    }
});

test('шаг H: верхний оккупационный город снимает своё беспокойство, а не беспокойство под ним', () => {
    const P = contentTable(['france', 'austria']);
    const m = P.s.mats[0], owner = P.s.mats[1], occupied = owner.towns[0];
    m.stability = 2; P.s.turn.phase = 'peace'; P.s.turn.step = 'H';
    assert.ok(P.get('occupyProvince')(P.s, m, 0, P.get('EUSiege').province(P.s, occupied.name)));
    success(P.run({ t: 'peaceStep' }));
    const decision = P.R.pendingEventView(P.s, 0).decision;
    assert.equal(decision.kind, 'stabilityRelief');
    assert.ok(decision.variants.some(v => v.id === occupied.name));
    success(answer(P, occupied.name));
    assert.equal(m.occupied.find(t => t.name === occupied.name).unrest, false);
    assert.equal(occupied.unrest, true, 'нижний диск не переворачивается');
    const row = P.View.build(P.s, 0).sieges.provinces.find(p => p.name === occupied.name);
    assert.equal(row.occupationUnrest, false);
});

test('мятежи: шаг I бросает кубики за все области стола', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'peace';
    state.turn.step = 'G';
    state.peace = { G: false, H: false, I: false };
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    const rolls=requiredRoll(P,state);
    assert.ok(rolls.some(d=>d.area==='LEON'&&d.rolls.length===1));
    assert.equal(state.peace.I, true);
    const again = R(P).apply(state, { t: 'peaceStep' }, { seat: 0 });
    assert.equal(again.ok, false, 'шаг I последний');
});

test('мятежи: бедствие повстанцев (C) ставит город только там, где есть их сила', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'peace';
    const none = R(P).apply(state, { t: 'rebelSiege' }, { seat: 0 });
    assert.equal(none.ok, false, 'без повстанцев осаждать нечего');
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    assert.equal(R(P).apply(state, { t: 'placeRebels', area: 'LEON', count: 2 }, { seat: 0 }).ok, true);
    state.turn.step='C';assert.equal(R(P).apply(state,{t:'rebelSiege'},{seat:0}).ok,true);settleContent(P.env,state);
    assert.ok(state.mats[0].towns.find(t=>t.name==='Salamanca').rebel);assert.equal(state.peace.C,true);
});

test('мятежи: событие ставит беспокойство и повстанцев в названную область', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const res = R(P).eventPlay(state, { id: 'r', text: 'Add 2 [Unrest] and 3 [Rebel Units] in LEON.', options: [] }, '', 0);
    assert.equal(res.refused.length, 0, JSON.stringify(res.refused));
    assert.equal(res.steps.length, 2);
    assert.equal(res.steps[0].after, 2, 'два беспокойства легли');
    assert.equal(unrestNames(mat).length, 2, 'на двух провинциях LEON');
    const rebels = (mat.rebelUnits || []).find(u => u.where === 'LEON');
    assert.ok(rebels && rebels.count === 3, 'три повстанца в LEON');
    // An Area the map does not print is a refusal, not a guess.
    const bad = R(P).eventPlay(state, { id: 'r', text: 'Add 2 [Unrest] in ATLANTIS.', options: [] }, '', 0);
    assert.equal(bad.steps.length, 0);
    assert.match(bad.refused[0].why, /нет области/);
});

test('мятежи: экран показывает области, кубики, города и шаг фазы', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    const v = P.View.build(state, 0);
    assert.equal(v.rebels.areas.length, 1);
    assert.equal(v.rebels.areas[0].area, 'LEON');
    assert.equal(v.rebels.dice, 1);
    assert.ok(Array.isArray(v.rebels.faces) && v.rebels.faces.length === P.Data.REBELS.DIE_FACES.length);
    P.App.view = v;
    P.App.init();
    P.made.length = 0;
    P.App.show('rebels');
    const html = P.stub('.eu-body').innerHTML || '';
    assert.match(html, /Мятежи/);
    assert.match(html, /LEON/);
    assert.match(html, /Кубики по областям/);
});

test('map shows only actual rebel units, combining board and all realms by area', () => {
    const P = page(), state = party(P);
    state.rebels = { CASTILE: 2 };
    state.mats[0].rebelUnits = [{where:'Castile', count:1}];
    state.mats[1].rebelUnits = [{where:'CASTILE', count:3}];
    const units = seat => ({ ...P.View.build(state, seat).rebels.unitsByArea });
    assert.deepEqual(units(0), { CASTILE:6 }); assert.deepEqual(units(-1), units(0));
    state.rebels = {}; state.mats[0].rebelUnits = []; state.mats[1].rebelUnits = [];
    state.mats[0].towns[0].unrest = true; state.mats[1].towns[0].rebel = true;
    assert.deepEqual(units(0), {});
});
