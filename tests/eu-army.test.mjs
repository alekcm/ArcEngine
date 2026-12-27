// EU4 V4: the Army. Recruiting pays the printed price from Available Manpower,
// mercenaries come from the General Supply, and disbanding gives men back.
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

/** A started party in the Action Phase, two Realms, first Turn. */
function party(P) {
    const state = P.State.create({ seed: 41 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    // Straight into the Action Phase, skipping the card deal.
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].ducats = 60;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    return state;
}

test('армия: партия начинается с 15 дукатов и по 3 власти в каждой (правила §3)', () => {
    const P = page();
    const castile = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'castile'));
    assert.equal(castile.ducats, P.Data.SETUP.DUCATS);
    assert.equal(P.Data.SETUP.DUCATS, 15);
    assert.deepEqual([castile.monarch.adm, castile.monarch.dip, castile.monarch.mil], [3, 3, 3]);
    assert.equal(castile.stability, 0, 'маркер стабильности — на нуле');
});

test('армия: резерв человеческих сил считается по треку городов', () => {
    const P = page();
    const castile = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'castile'));
    // Castile: 3 Large Towns (6 tax) and 6 Small (6 tax) = 12 Ducats.
    const tax = P.Budget.taxIncome(castile);
    assert.equal(tax.large, 3);
    assert.equal(tax.small, 6);
    // Large track gives 1 per position, small 1 per two positions.
    const mp = P.Budget.manpower(castile);
    assert.equal(mp.large, P.Data.MAT.largeManpower(tax.large));
    assert.equal(mp.small, P.Data.MAT.smallManpower(tax.small));
    assert.equal(mp.units, 6);
    // The printed floor: a Realm with one town still has 3 Manpower.
    const ulm = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'ulm'));
    assert.equal(P.Budget.manpower(ulm).units, P.Data.ARMY.REFRESH_MIN);
});

test('армия: стартовые войска уже вычтены из резерва', () => {
    const P = page();
    const castile = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'castile'));
    const r = P.Budget.reserve(castile);
    assert.equal(r.capacity, 6);
    // 2 Infantry on the setup card are deployed, so Available is 4.
    assert.equal(r.deployed, 2);
    assert.equal(r.available, 4);
    assert.equal(r.available + r.deployed + r.exhausted, r.capacity, 'резерв и войска вместе = ёмкость');
});

test('армия: набор стоит 1 военной власти и печатную цену отряда', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const before = { ducats: mat.ducats, mil: mat.monarch.mil, avail: mat.manpowerAvailable };
    const res = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'cavalry', count: 2, mercenary: false }] }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const price = P.Data.UNITS.cavalry.recruit;
    assert.equal(price, 5, 'печатная цена кавалерии — 5 дукатов');
    assert.equal(mat.ducats, before.ducats - price * 2);
    assert.equal(mat.monarch.mil, before.mil - P.Data.ARMY.RECRUIT_MP);
    assert.equal(mat.manpowerAvailable, before.avail - 2, 'регуляры уходят из доступного резерва');
    // They are in the army of that Area and on the mat.
    const army = mat.armies.find(a => a.where === 'Castile');
    assert.ok(army, 'армия создана');
    assert.equal(army.units.find(u => u.type === 'cavalry').count, 2);
});

test('армия: набор стоит хода и запрещён вне своего хода', () => {
    const P = page();
    const state = party(P);
    assert.equal(P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 1, mercenary: false }] }, { seat: 1 }).ok, false);
    assert.equal(state.turn.seat, 0);
    P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(state.turn.seat, 1, 'набор — это ход');
});

test('армия: наёмники идут из запаса, не из резерва, и не больше 3 за ход', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const avail = mat.manpowerAvailable;
    const armiesBefore = mat.armies.length;
    const res = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 2, mercenary: true }] }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.manpowerAvailable, avail, 'наёмники не берутся из резерва');
    const price = P.Data.UNITS.infantry.mercenary;
    assert.equal(mat.ducats, 60 - price * 2);

    assert.equal(P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 4, mercenary: true }] }, { seat: 0 }).ok, false);
});

test('армия: без денег, без власти и без людей набор отклоняется', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.ducats = 1;
    const noMoney = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(noMoney.ok, false);
    assert.match(noMoney.reason, /дукатов/);

    mat.ducats = 60;
    mat.monarch.mil = 0;
    const noPower = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(noPower.ok, false);
    assert.match(noPower.reason, /военная власть/);

    mat.monarch.mil = 5;
    mat.manpowerAvailable = 0;
    const noMen = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(noMen.ok, false);
    assert.match(noMen.reason, /резерве/);
    assert.equal(state.turn.seat, 0, 'отказ не тратит ход');
});

test('армия: расформирование возвращает регуляров в резерв', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const avail = mat.manpowerAvailable;
    const armiesBefore = mat.armies.length;
    P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Castile', type: 'infantry', count: 2, mercenary: false }] }, { seat: 0 });
    assert.equal(mat.manpowerAvailable, avail - 2);
    const res = P.Rules.apply(state, { t: 'disband', where: 'Castile', type: 'infantry', count: 2, mercenary: false }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.manpowerAvailable, avail, 'люди вернулись в распоряжение');
    // The starting army is still there: disbanding took the newly raised units.
    assert.ok(mat.units.some(u => u.type === 'infantry' && u.count > 0));
});

test('армия: одно действие набирает целую армию сразу — в нескольких областях', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const avail = mat.manpowerAvailable;
    const armiesBefore = mat.armies.length;
    const res = P.Rules.apply(state, { t: 'recruit', lines: [
        { where: 'Castile', type: 'infantry', count: 2, mercenary: false },
        { where: 'Castile', type: 'cavalry', count: 1, mercenary: false },
        { where: 'Leon', type: 'infantry', count: 1, mercenary: false },
    ] }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    // 1 Military Power for the whole recruitment, whatever its size.
    assert.equal(mat.monarch.mil, 4);
    assert.equal(mat.ducats, 60 - (P.Data.UNITS.infantry.recruit * 3 + P.Data.UNITS.cavalry.recruit));
    assert.equal(mat.manpowerAvailable, avail - 4);
    assert.equal(mat.armies.length, armiesBefore + 2, 'две новые армии — в двух областях');
    const where = mat.armies.map(a => a.where);
    assert.ok(where.includes('Castile') && where.includes('Leon'), 'войска встали в названные области');
    assert.equal(state.turn.seat, 1, 'это всё ещё один ход');

    // A line that cannot be paid cancels the WHOLE order: no half-paid army.
    const before = { ducats: mat.ducats, mil: mat.monarch.mil };
    state.turn.seat = 0;
    const bad = P.Rules.apply(state, { t: 'recruit', lines: [
        { where: 'Castile', type: 'infantry', count: 1, mercenary: false },
        { where: 'Castile', type: 'cavalry', count: 99, mercenary: false },
    ] }, { seat: 0 });
    assert.equal(bad.ok, false);
    assert.equal(mat.ducats, before.ducats, 'отказ не трогает казну');
    assert.equal(mat.monarch.mil, before.mil);
});

test('армия: корабль строят в своём порту — один за ход, два в большом, не из резерва', () => {
    const P = page();
    const G = P.env.get('EUGeography');
    const state = party(P);
    const mat = state.mats[0];
    const avail = mat.manpowerAvailable;
    // A Port the Realm holds: its Town stands on the Province of the Port (rules/09b).
    const owned = mat.towns.map(t => G.port(t.name, state)).find(p => p && p.seas.length);
    assert.ok(owned, 'у Кастилии есть свой порт с морем');
    const where = owned.province;
    const large = mat.towns.find(t => t.name === where).size === 'large';
    const ok = P.Rules.apply(state, { t: 'recruit', lines: [{ where, type: 'galley', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(mat.ducats, 60 - P.Data.UNITS.galley.recruit);
    assert.equal(mat.manpowerAvailable, avail, 'корабли не делают из людей');
    // The Ship lies in the Port itself, under the Port's own key, not in the Area.
    const harbour = mat.armies.find(a => a.where === 'port:' + where);
    assert.ok(harbour && harbour.units[0].type === 'galley');
    // The Turn went to seat 1; seat 0 lays its next Ship on its next Turn.
    assert.equal(state.turn.seat, 1);
    const notMine = P.Rules.apply(state, { t: 'recruit', lines: [{ where, type: 'galley', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(notMine.ok, false);
    // A Port that is not this Realm's is refused.
    state.turn.seat = 0;
    const foreign = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'Constantinople', type: 'lightShip', count: 1, mercenary: false }] }, { seat: 0 });
    assert.equal(foreign.ok, false);
    assert.match(foreign.reason, /своём порту/);
    // In one Turn a small Port takes one Ship, a Large Port two; the room of the Port is 2 or 6.
    state.turn.seat = 0;
    state.mats[0].monarch.mil = 5;
    state.mats[0].ducats = 60;
    const two = P.Rules.apply(state, { t: 'recruit', lines: [{ where, type: 'lightShip', count: 2, mercenary: false }] }, { seat: 0 });
    if (large) {
        assert.equal(two.ok, true, two.reason);
    } else {
        assert.equal(two.ok, false);
        assert.match(two.reason, /порту|за ход/);
    }
});

test('армия: уставшие отряды возвращаются по 1 военной власти за 3, без траты хода', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.manpowerAvailable = 0;
    mat.manpowerExhausted = 5;
    const res = P.Rules.apply(state, { t: 'refreshManpower', count: 3 }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.manpowerAvailable, 3);
    assert.equal(mat.manpowerExhausted, 2);
    assert.equal(mat.monarch.mil, 4, '3 отряда — 1 власть');
    assert.equal(state.turn.seat, 0, 'мелкое действие ход не тратит');
});

test('армия: вид отдаёт резерв, свои армии и печатные цены', () => {
    const P = page();
    const state = party(P);
    const v = P.View.build(state, 0);
    assert.equal(v.army.reserve.available, 4);
    assert.equal(v.army.recruitMP, 1);
    assert.equal(v.army.prices.cavalry.regular, 5);
    assert.equal(v.army.prices.infantry.mercenary, 4);
    assert.equal(v.army.prices.artillery.regular, 6);
    assert.ok(Array.isArray(v.army.mine));
    assert.ok(v.actions.includes('recruit'));
});

test('recruit view excludes already spent MC and port build slots', () => {
    const P = page(), s = party(P);
    const limits = () => P.View.build(s, 0).army.recruitLimits;
    const initial = limits(), area = Object.keys(initial.land)[0], port = Object.keys(initial.ports).find(k => initial.ports[k].max > 0);
    assert.ok(area && port);
    s.mcOverride = { [area]: 2 };
    assert.equal(limits().land[area], 2);
    s.turn.recruitMC = { ['override:' + area]: area }; s.turn.recruitNC = { [port]: 2 };
    assert.equal(limits().land[area], 0); assert.equal(limits().ports[port].max, 0);
});
