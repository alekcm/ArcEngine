// EU4 V16: Unrest and Rebels — rules/14 §14.1-14.4 and rules/04 §4.3 G-I.
// Unrest sits on one Province; a Rebel Die is rolled per AREA; the printed table
// of results is paid, substituted or refused, and never silently dropped.
import assert from 'node:assert/strict';
import { test } from 'node:test';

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
    // A Unit stands in LEON? If not, the Rebellion takes the Province instead.
    const army = (mat.armies || []).find(a => a.where === 'LEON');
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'rebellion');
    const data = log(R(P).apply(state, { t: 'rollRebels' }, { seat: 0 }));
    assert.ok(data && data.areas.length === 1, 'область брошена');
    const roll = data.areas[0].rolls[0];
    assert.equal(roll.result, 'rebellion');
    if (army) assert.equal(roll.lost, 'unit');
    else {
        assert.equal(roll.lost, 'rebel-town');
        const town = mat.towns.find(t => t.name === 'Salamanca');
        assert.ok(town.rebel, 'повстанческий город стоит на месте разорённого');
        assert.ok((mat.rebels || []).some(r => r.name === 'Salamanca'));
    }
});

test('мятежи: «−1 власть» уходит в пул, где она есть, и пишется в журнал', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.monarch = { adm: 3, dip: 1, mil: 0 };
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'power');
    const data = log(R(P).apply(state, { t: 'rollRebels' }, { seat: 0 }));
    const pay = data.areas[0].rolls[0].pay;
    assert.equal(pay.result, 'power');
    // The fullest pool pays first, and only one point leaves the mat.
    assert.equal(mat.monarch.adm + mat.monarch.dip + mat.monarch.mil, 3);
    assert.equal(pay.amount, P.Data.REBELS.POWER);
});

test('мятежи: без власти платят дукатами; без дукатов — заём', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.monarch = { adm: 0, dip: 0, mil: 0 };
    mat.ducats = 10;
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'power');
    const data = log(R(P).apply(state, { t: 'rollRebels' }, { seat: 0 }));
    assert.equal(data.areas[0].rolls[0].pay.paid, 'ducats');
    assert.equal(mat.ducats, 10 - P.Data.REBELS.SUBSTITUTE_DUCATS);
    // No money either: a Loan, printed as one Interest token.
    const state2 = party(P);
    const mat2 = state2.mats[0];
    mat2.monarch = { adm: 0, dip: 0, mil: 0 };
    mat2.ducats = 0;
    R(P).apply(state2, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state2, 'power');
    const data2 = log(R(P).apply(state2, { t: 'rollRebels' }, { seat: 0 }));
    assert.equal(data2.areas[0].rolls[0].pay.paid, 'loan');
    assert.equal((mat2.interest || []).length, 1);
});

test('мятежи: «−2 дуката» уходят в общую казну', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.ducats = 20;
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'ducats');
    log(R(P).apply(state, { t: 'rollRebels' }, { seat: 0 }));
    assert.equal(mat.ducats, 20 - P.Data.REBELS.DUCATS);
});

test('мятежи: «−1 беспокойство» снимает жетон и область успокаивается', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'unrest');
    const data = log(R(P).apply(state, { t: 'rollRebels' }, { seat: 0 }));
    assert.equal(data.areas[0].rolls[0].removed, 'Salamanca');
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
    assert.match(why(refused), /беспокойства нет/);
});

test('мятежи: повстанческий город не считается беспокойством дважды', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    forceFace(P, state, 'rebellion');
    R(P).apply(state, { t: 'rollRebels' }, { seat: 0 });
    if (!mat.towns.find(t => t.name === 'Salamanca').rebel) return;   // a Unit took the hit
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
    assert.equal(R(P).apply(state, { t: 'peaceStep' }, { seat: 0 }).ok, true); // D -> G
    R(P).apply(state, { t: 'peaceStep' }, { seat: 0 });         // G
    const h = log(R(P).apply(state, { t: 'peaceStep' }, { seat: 0 }));
    assert.equal(h.step, 'H');
    const castile = h.done.find(d => d.realm === state.mats[0].id);
    assert.equal(castile.added.length, P.Data.REBELS.H_WAR_UNREST);
    const england = h.done.find(d => d.realm === state.mats[2].id);
    assert.ok(england, 'держава при −3 стабильности тоже получает беспокойство');
    // France is at War too; Venice is neither at War nor unstable.
    assert.equal(h.done.some(d => d.realm === state.mats[3].id), false);
});

test('мятежи: шаг I бросает кубики за все области стола', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'peace';
    state.turn.step = 'G';
    state.peace = { G: false, H: false, I: false };
    R(P).apply(state, { t: 'unrest', province: 'Salamanca' }, { seat: 0 });
    R(P).apply(state, { t: 'peaceStep' }, { seat: 0 });         // G
    R(P).apply(state, { t: 'peaceStep' }, { seat: 0 });         // H
    const i = log(R(P).apply(state, { t: 'peaceStep' }, { seat: 0 }));   // I
    assert.equal(i.step, 'I');
    assert.ok(i.done.length >= 1, 'хоть одна область брошена');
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
    const data = log(R(P).apply(state, { t: 'rebelSiege' }, { seat: 0 }));
    assert.ok(data.taken.length >= 1, 'повстанцы заняли провинцию');
    assert.equal(data.taken[0].province, 'Salamanca');
    assert.equal(data.taken[0].what, 'rebel-town');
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
