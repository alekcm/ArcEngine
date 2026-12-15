// EU4 V17: the Holy Roman Emperor and Imperial Authority (rules/18 §18.1), and
// the one Papal fact an Event prints today — a Cardinal (rules/19 §19.1).
// Authority lives between its printed floor and cap; an Event's line lands on the
// Emperor whoever the card names, and says so when no Emperor sits at the table.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, Data: fake.env.get('EURulesData'), Effects: fake.env.get('EUEffects') };
}

const R = P => P.env.get('EURules');
const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** A party of two: Austria (the 1444 Emperor) and France. */
function party(P, names = ['austria', 'france']) {
    const state = P.State.create({ seed: 13 });
    for (let i = 0; i < names.length; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < names.length; i++) {
        assert.equal(R(P).apply(state, { t: 'pickRealm', realm: names[i] }, { seat: i }).ok, true, names[i]);
        assert.equal(R(P).apply(state, { t: 'setReady', ready: true }, { seat: i }).ok, true);
    }
    assert.equal(R(P).apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    return state;
}

test('империя: император 1444 начинает с +3 имперской власти', () => {
    const P = page();
    const state = party(P);
    const austria = state.mats[0];
    assert.equal(austria.emperor, true);
    assert.equal(austria.imperialAuthority, P.Data.HRE.SETUP_AUTHORITY);
    assert.equal(state.mats[1].emperor, false, 'вторая держава императором не является');
    assert.equal(state.mats[1].imperialAuthority, P.Data.HRE.SETUP_AUTHORITY,
        'счётчик есть у всех, титул — только у императора');
});

test('империя: власть держится в печатных пределах 0…+6', () => {
    const P = page();
    const state = party(P);
    const austria = state.mats[0];
    const down = log(R(P).apply(state, { t: 'imperialAuthority', amount: -10 }, { seat: 0 }));
    assert.equal(down.after, P.Data.HRE.MIN);
    assert.equal(down.clamped, true);
    const up = log(R(P).apply(state, { t: 'imperialAuthority', amount: 20 }, { seat: 0 }));
    assert.equal(up.after, P.Data.HRE.MAX);
    assert.equal(up.clamped, true);
});

test('империя: поднять власть действием стоит 1 + текущий уровень (§18.1)', () => {
    const P = page();
    const state = party(P);
    const austria = state.mats[0];
    state.turn.phase = 'action';
    state.turn.seat = 0;
    austria.monarch = { adm: 9, dip: 3, mil: 3 };
    austria.hasTakenTurn = false;
    const data = log(R(P).apply(state, { t: 'raiseAuthority' }, { seat: 0 }));
    assert.equal(data.cost, P.Data.HRE.RAISE_COST_BASE + P.Data.HRE.SETUP_AUTHORITY);
    assert.equal(data.after, P.Data.HRE.SETUP_AUTHORITY + 1);
    assert.equal(austria.monarch.adm, 9 - data.cost);
    // Not the Emperor: the Action is not his to take.
    // The Turn has already moved on, so France is refused — either for the Turn or
    // for the title, and both are the printed rule answering.
    const france = R(P).apply(state, { t: 'raiseAuthority' }, { seat: 1 });
    assert.equal(france.ok, false);
    assert.match(france.reason || france.result.reason, /ход|император/);
});

test('империя: действие тратит ход', () => {
    const P = page();
    const state = party(P);
    const austria = state.mats[0];
    state.turn.phase = 'action';
    state.turn.seat = 0;
    austria.monarch = { adm: 9, dip: 3, mil: 3 };
    austria.hasTakenTurn = false;
    const before = state.turn.seat;
    R(P).apply(state, { t: 'raiseAuthority' }, { seat: 0 });
    assert.notEqual(state.turn.seat, before, 'ход перешёл дальше');
});

test('империя: событие двигает власть императора, а не автора карты', () => {
    const P = page();
    const state = party(P);
    const austria = state.mats[0];
    const played = R(P).eventPlay(state, { id: 'e', text: 'Increase [Imperial Authority] by 1.', options: [] }, '', 1);
    assert.equal(played.refused.length, 0, JSON.stringify(played.refused));
    assert.equal(played.steps.length, 1);
    assert.equal(played.steps[0].who, austria.id, 'шаг записан на императора');
    assert.equal(austria.imperialAuthority, P.Data.HRE.SETUP_AUTHORITY + 1);
    // And downwards on the printed word "Reduce".
    R(P).eventPlay(state, { id: 'e', text: 'Reduce [Imperial Authority] by 1.', options: [] }, '', 1);
    assert.equal(austria.imperialAuthority, P.Data.HRE.SETUP_AUTHORITY);
});

test('империя: без императора за столом шаг — отказ с причиной', () => {
    const P = page();
    const state = party(P, ['france', 'england']);
    const played = R(P).eventPlay(state, { id: 'e', text: 'Increase [Imperial Authority] by 1.', options: [] }, '', 0);
    assert.equal(played.steps.length, 0);
    assert.equal(played.refused.length, 1);
    assert.match(played.refused[0].why, /императора/);
});

test('империя: кардинал — кубик на трек курии, счётчик на планшете', () => {
    const P = page();
    const state = party(P);
    const res = R(P).apply(state, { t: 'cardinal', realm: state.mats[1].id, count: 1 }, { seat: 0 });
    assert.equal(res.ok, true);
    assert.equal(state.mats[1].cardinals, 1);
    // A cube is not a number that can go below zero.
    R(P).apply(state, { t: 'cardinal', realm: state.mats[1].id, count: -5 }, { seat: 0 });
    assert.equal(state.mats[1].cardinals, 0);
});

test('империя: событие с кардиналом читается в шаг', () => {
    const P = page();
    const state = party(P);
    const played = R(P).eventPlay(state, { id: 'e', text: 'You gain a [Cardinal].', options: [] }, '', 0);
    assert.equal(played.refused.length, 0, JSON.stringify(played.refused));
    assert.equal(played.steps[0].field, 'cardinal');
    assert.equal(state.mats[0].cardinals, 1);
});

test('империя: вид печатает императора, предел и причину печатного предела', () => {
    const P = page();
    const state = party(P);
    const v = P.View.build(state, 0);
    assert.equal(v.empire.emperor.realm, state.mats[0].id);
    assert.equal(v.empire.emperor.authority, P.Data.HRE.SETUP_AUTHORITY);
    assert.equal(v.empire.cap, P.Data.HRE.CAP_BASE + P.Data.HRE.ELECTOR_AREAS.length);
    assert.equal(v.empire.limits.electors.length, P.Data.HRE.ELECTOR_AREAS.length);
    assert.equal(v.empire.said, null);
    assert.deepEqual(Array.from(v.empire.left), []);
    assert.equal(v.empire.mine.emperor, true);
    assert.equal(v.empire.raiseCost, P.Data.HRE.RAISE_COST_BASE + P.Data.HRE.SETUP_AUTHORITY);
});

test('империя: экран планшета показывает власть и пределы', () => {
    const P = page();
    const state = party(P);
    P.App.view = P.View.build(state, 0);
    P.App.init();
    P.made.length = 0;
    P.App.show('mat');
    const html = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
    assert.match(html, /Империя и курия/);
    assert.match(html, /император/);
    assert.match(html, /предел/);
});
