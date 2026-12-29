// EU4 V24: the Papal Curia (rules/19 §19.1-19.3 and rules/04 §4.4 B/D/E): the
// Cardinal track, the Papal Controller, the Uncontested Prestige and the two Papal
// Actions of Ages I and II. The opening cubes are the Scenario's printed ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Budget: fake.env.get('EUBudget'), Curia: fake.env.get('EU_DATA').curia };
}

const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** A Scenario that prints \"pick two Missions\" (S1-01 …): each seat takes its first two. */
function chooseMissions(P, state) {
    for (const s of state.seats) {
        const choice = s.realm ? P.R.missionChoiceOf(state, s.seat) : null;
        if (!choice) continue;
        const res = P.R.apply(state, { t: 'pickMissions', ids: choice.options.slice(0, choice.picks).map(o => o.id) }, { seat: s.seat });
        if (!res.ok) throw new Error('pickMissions: ' + res.reason);
    }
}

/** S1-01's four Realms: France, Castile, England and Austria, all Catholic. */
function party(P, scenario = 'S1-01') {
    const state = P.State.create({ seed: 11, scenario });
    for (let i = 0; i < 4; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england'], [3, 'austria']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    chooseMissions(P, state);
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    return state;
}

test('Печатная стартовая курия сценариев прочитана', () => {
    const P = page();
    const book = P.Curia.scenarios;
    // Book IV adds seven printed openings to the 21 in the first three books.
    assert.equal(book.length, 28, 'все напечатанные стартовые курии');
    const one = book.find(s => s.id === 'S1-01');
    assert.equal(one.cards.map(c => c.printed + '#' + c.slot).join(', '),
        'Castile#1, Austria#2, France#3, England#4');
    assert.equal(one.cards.every(c => c.realm), true, 'каждая карта названа державой');
    // S1-02 prints the Roma Cardinal separately, and Papal States own it.
    const two = book.find(s => s.id === 'S1-02');
    assert.equal(two.roma, 'papal-states');
    // S2-01 "The Grand Campaign": the build's actual target, 5 Catholic PRs.
    const grand = book.find(s => s.id === 'S2-01');
    assert.equal(grand.cards.map(c => c.printed + '#' + c.slot).join(', '),
        'Castile#1, Austria#2, France#3, England#4, Poland#5');
    // Scenarios II prints the Token as "C #N", not "[Cardinal] #N" — same Token.
    assert.equal(grand.cards.every(c => c.realm), true, 'сокращение C читается как [Cardinal]');
    // S2-06 "The Rise of the Purple Phoenix": one Realm holds two Cardinals without
    // repeating its own name ("›Venice controls C #1 and C #2") — both are read.
    const phoenix = book.find(s => s.id === 'S2-06');
    assert.equal(phoenix.cards.map(c => c.printed + '#' + c.slot).join(', '),
        'Venice#1, Venice#2');
    // Every printed card lands on a Realm the aid names. S2-05's own "›Habsburgs"
    // is that Scenario's name for the Realm its card 102-2 prints (the Castile
    // start of Fernando V), so the Scenario alias resolves it like S3-08's Spain II.
    for (const s of book) {
        // [...array] first: `s.cards` crosses the vm-sandbox boundary, and a plain
        // Array built there is not `deepEqual`-comparable to one built here.
        const bad = [...s.cards].filter(c => !c.realm).map(c => c.printed);
        assert.deepEqual(bad, [], s.id);
    }
    const stand = book.find(s => s.id === 'S2-05');
    assert.equal(stand.cards.find(c => c.printed === 'Habsburgs').realm, 'castile');
});

test('Курия: кардинал в слот 1, трек сдвигается, крайний уходит домой', () => {
    const P = page();
    const state = party(P);
    // The start has already put the printed Curia on the track (§19.1), so a second
    // laying-out is refused and the track is the printed one.
    assert.equal(P.R.apply(state, { t: 'seatCuria' }, { seat: 0 }).ok, false);
    assert.equal(state.curia.track.join(', '), 'castile, austria, france, england');
    // §19.1: \"slots = Catholic PRs + 1\" — four Catholics here.
    assert.equal(P.R.curiaSlots(state), 5);
    const got = log(P.R.apply(state, { t: 'cardinal', realm: 'castile' }, { seat: 0 }));
    assert.equal(got.track.join(', '), 'castile, castile, austria, france, england');
    assert.equal(got.controller, 'castile');
    assert.equal(got.uncontested, true, 'два кардинала и нет ничьей — контроль без спора');
    // One more pushes England's cube off the rightmost slot — back to England.
    const more = log(P.R.apply(state, { t: 'cardinal', realm: 'france' }, { seat: 0 }));
    assert.equal(more.track.join(', '), 'france, castile, castile, austria, france');
    assert.equal(more.returned.join(', '), 'england');
    assert.equal(state.mats[2].cardinals, 0, 'крайний кардинал вернулся владельцу');
});

test('Контролёр: больше всех, при ничьей — левее', () => {
    const P = page();
    const state = party(P);
    P.R.apply(state, { t: 'seatCuria' }, { seat: 0 });
    // All four hold one: the tie is broken by the leftmost cube, Castile.
    const tie = P.R.curiaController(state);
    assert.equal(tie.realm, 'castile');
    assert.equal(tie.most, 1);
    assert.equal(tie.uncontested, false, 'ничья — не бесспорный контроль');
    assert.equal(tie.tied.length, 4);
    // Roma is a Cardinal too: Austria now has two and is uncontested.
    state.curia.roma = 'austria';
    assert.equal(P.R.curiaController(state).realm, 'austria');
    assert.equal(P.R.curiaController(state).most, 2);
    assert.equal(P.R.curiaController(state).uncontested, true);
    // Against two regular Cardinals the Roma slot breaks the tie.
    state.curia.track[0] = 'france';
    assert.equal(P.R.curiaController(state).realm, 'austria');
    assert.equal(P.R.curiaController(state).uncontested, false);
});

test('Только католическая держава получает кардинала', () => {
    const P = page();
    const state = party(P);
    state.mats[1].religion = 'protestant';
    const res = P.R.apply(state, { t: 'cardinal', realm: 'france' }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /католических/);
});

test('Скидки контролёра в бюджете (§19.2)', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.advisors = [{ type: 'adm', upkeep: 3, skill: 1 }, { type: 'dip', upkeep: 2, skill: 1 }];
    const before = P.Budget.upkeep(mat).advisors;
    mat.papalController = true;
    const after = P.Budget.upkeep(mat).advisors;
    assert.equal(before - after, 2, '1 дукат меньше за каждого советника');
    assert.equal(P.Budget.budget(mat).rows.some(r => r.id === 'advisors'), true);
    assert.equal(P.Budget.stabilityCost(0), 5);
    assert.equal(P.Budget.stabilityCost(0, true), 4, 'контролёр платит 1 силу меньше');
});

test('Папское действие: отлучение стоит 2 дипломатии и бьёт по католику', () => {
    const P = page();
    const state = party(P);
    P.R.apply(state, { t: 'seatCuria' }, { seat: 0 });
    state.mats[0].monarch.dip = 3;
    state.mats[3].prestige = 5;
    state.mats[3].cardinals = 1;
    state.mats[3].influence = [{ area: 'AQUITAINE', value: 3 }];
    const res = P.R.apply(state, { t: 'papalAction', action: 'excommunicate', realm: 'austria' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const data = log(res);
    assert.equal(data.target, 'austria');
    assert.equal(state.mats[0].monarch.dip, 1);
    assert.equal(state.excommunicated, 'austria');
    assert.equal(state.mats[3].prestige, 4);
    assert.equal(state.mats[3].cardinals, 0);
    // A second Papal Action in the same Round is refused.
    const again = P.R.apply(state, { t: 'papalAction', action: 'excommunicate', realm: 'france' }, { seat: 0 });
    assert.equal(again.ok, false);
    // Only the Controller may send it.
    state.curia.actions = 0;
    const other = P.R.apply(state, { t: 'papalAction', action: 'excommunicate', realm: 'france' }, { seat: 1 });
    assert.equal(other.ok, false);
    assert.match(other.reason, /контролёр/);
});

test('Крестовый поход: бесплатная война, 2 наёмника и 1 престиж', () => {
    const P = page();
    const state = party(P);
    P.R.apply(state, { t: 'seatCuria' }, { seat: 0 });
    state.mats[0].monarch.dip = 5;
    state.mats[0].prestige = 0;
    const res = P.R.apply(state, { t: 'papalAction', action: 'crusade', area: 'ANDALUCIA', realm: 'granada' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const data = log(res);
    assert.equal(data.war, 'granada');
    assert.equal(state.wars.some(w => w.defender === 'granada' && w.crusade === 'ANDALUCIA'), true);
    assert.equal(state.mats[0].prestige, 1, 'война по крестовому походу даёт 1 престиж');
    const units = state.mats[0].units.filter(u => u.mercenary && u.where === 'ANDALUCIA');
    assert.equal(units.reduce((n, u) => n + u.count, 0), 2, 'два наёмных пехотинца в области');
    assert.equal(state.curia.crusade.committed.join(","), "castile", "контролёр отмечен «в походе»");
});

test('Шаг E: престиж бесспорного контролёра — католики − 1, не больше 3', () => {
    const P = page();
    const state = party(P);
    P.R.apply(state, { t: 'seatCuria' }, { seat: 0 });
    P.R.apply(state, { t: 'cardinal', realm: 'castile' }, { seat: 0 });
    state.turn.phase = 'income';
    state.mats[0].prestige = 0;
    const res = P.R.apply(state, { t: 'scorePrestige' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const data = log(res);
    const row = data.rows.find(r => r.reason === 'курия без спора');
    assert.equal(row.realm, 'castile');
    assert.equal(row.prestige, 3, '4 католика − 1 = 3, предел 3');
    assert.equal(state.mats[0].prestige, 3);
    // Once per Round.
    assert.equal(P.R.apply(state, { t: 'scorePrestige' }, { seat: 0 }).ok, false);
});

test('Крестовый поход: область с мусульманскими провинциями и его счёт', () => {
    const P = page();
    const state = party(P);
    P.R.apply(state, { t: 'seatCuria' }, { seat: 0 });
    state.mats[0].monarch.dip = 5;
    // CASTILE has no Muslim Province at 1444: the printed condition refuses it.
    const bad = P.R.apply(state, { t: 'papalAction', action: 'crusade', area: 'Castile' }, { seat: 0 });
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /мусульманских/);
    // ANDALUCIA holds Granada and Gibraltar, both owned by the Muslim Granada.
    const ok = P.R.apply(state, { t: 'papalAction', action: 'crusade', area: 'ANDALUCIA' }, { seat: 0 });
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(state.curia.crusade.area, 'ANDALUCIA');
    // Scored once a Round: with nobody Committed, the Controller loses 2 Prestige.
    state.mats[0].prestige = 5;
    state.turn.phase = 'income';
    const scored = P.R.apply(state, { t: 'scorePrestige' }, { seat: 0 });
    assert.equal(scored.ok, true, scored.reason);
    const fail = log(scored).rows.find(r => r.reason === 'крестовый поход без участников');
    assert.equal(fail.prestige, -2, 'контролёр без участников теряет 2 престижа');
    assert.equal(state.curia.crusade, null, 'жетон снимается на шаге E');
});

test('Православная держава не контролирует курию даже при старых жетонах в сохранении', () => {
    const P = page(), s = party(P); s.mats[0].religion = 'orthodox';
    s.curia.track = ['castile','castile','england',null]; s.curia.roma = 'castile';
    const view = P.View.build(s,0);
    assert.equal(view.curia.controller,'england'); assert.equal(view.curia.most,1);
    assert.equal(view.curia.mine,false); assert.equal(view.curia.roma,null);
    assert.equal(view.curia.track.some(r=>r.realm==='castile'),false);
    assert.equal(view.empire.mine.cardinals,0);
    assert.match(P.R.canPlaceCardinal(s,'castile').reason,/католических/);
});
