// EU4 V12: Sieges and Peace — rules/09c §9.8 and rules/10 §10.1-10.4.
// The Occupation of a Province is what every Peace Term asks about, so the
// two halves are tested together: a Siege puts a token down, a Term lifts it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';
import { settleContent } from './eu-content-support.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js',
    'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js', 'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'), Siege: env.get('EUSiege'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

const MAP = {
    CASTILE: ['ARAGON', 'NAVARRE', 'AQUITAINE', 'ANDALUCIA'],
    ARAGON: ['CASTILE', 'NAVARRE', 'ANDALUCIA'],
    NAVARRE: ['CASTILE', 'ARAGON', 'AQUITAINE'],
    AQUITAINE: ['CASTILE', 'NAVARRE', 'LANGUEDOC'],
    ANDALUCIA: ['CASTILE', 'ARAGON'],
    LANGUEDOC: ['AQUITAINE'],
};

/** A started party of two; the clock pinned to the Action Phase of seat 0. */
function party(P, { phase = 'action' } = {}) {
    const state = P.State.create({ seed: 7 });
    state.adjacency = JSON.parse(JSON.stringify(MAP));
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    pin(state, phase);
    return state;
}

/**
 * Put the clock where a case needs it. A Declaration of War spends the Turn and
 * hands it on, so a case that declares a War must pin it back — that is what a
 * table does between Rounds, and it is not what any command asserts.
 */
function pin(state, phase = 'action') {
    state.turn.phase = phase;
    state.turn.seat = 0;
    for (const mat of Object.values(state.mats)) { mat.hasTakenTurn = false; mat.hasPassed = false; }
    state.mats[0].monarch = { adm: 8, dip: 8, mil: 8 };
    return state;
}

/** Put a Realm's Army of `count` infantry into an Area (the rules' own shape). */
function army(state, seat, where, count) {
    const mat = state.mats[seat];
    mat.armies = (mat.armies || []).filter(a => a.where !== where);
    const force = { id: 'test-' + where + '-' + where, where, units: [{ type: 'infantry', count }] };
    mat.armies.push(force);
    mat.units = mat.units.filter(u => u.where !== where);
    mat.units.push({ type: 'infantry', count, mercenary: false, where });
    return force;
}

/**
 * Move an Army in from a neighbouring Area: `from` loses it, `to` gains it. A
 * Siege needs its own Units in the Area AND no Enemy Units there, and the
 * neighbours are where the Armies of both sides start.
 */
function march(state, seat, from, to, count) {
    const mat = state.mats[seat];
    mat.armies = (mat.armies || []).filter(a => a.where !== from && a.where !== to);
    mat.armies.push({ id: 'm-' + to + '-' + count, where: to, units: [{ type: 'infantry', count }] });
    mat.units = (mat.units || []).filter(u => u.where !== from && u.where !== to);
    mat.units.push({ type: 'infantry', count, mercenary: false, where: to });
    return mat.armies[mat.armies.length - 1];
}

/** Occupy a Province directly, as a completed Siege would leave the board. */
function occupy(state, seat, name) {
    for (const mat of Object.values(state.mats)) {
        const town = (mat.towns || []).find(t => t.name === name);
        if (!town) continue;
        town.occupiedBy = { seat, realm: state.mats[seat].id, size: town.size };
        town.unrest = true;
        state.mats[seat].occupied = (state.mats[seat].occupied || []).concat([{ name, owner: mat.id }]);
        return town;
    }
    throw new Error('нет такой провинции: ' + name);
}

test('данные: области провинций читаются с напечатанных карт', () => {
    const P = page();
    const book = P.env.get('EUGeography').snapshot();
    assert.ok(book.areas.length > 60, 'области найдены');
    assert.ok(Object.keys(book.province).length > 150, 'провинции сопоставлены');
    // The printed table puts Madrid in CASTILE and Sevilla in ANDALUCIA — the two
    // gold cartouches the board carries a flag for.
    assert.equal(book.province.Madrid, 'CASTILE');
    assert.equal(book.province.Sevilla, 'ANDALUCIA');
    // Every Town of a Realm carries the Area of its Province (§9.8 asks for it).
    const castile = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'castile'));
    const madrid = castile.towns.find(t => t.name === 'Madrid');
    assert.equal(madrid.area, 'CASTILE');
    assert.equal(madrid.capital, true, 'столица — отметка утверждённого справочника');
});

test('осада: сила осады считается по печатным числам отрядов', () => {
    const P = page();
    const state = party(P);
    const force = army(state, 0, 'CASTILE', 3);
    assert.equal(P.Siege.strength(force), 3, 'три пехоты — три силы');
    force.units = [{ type: 'cavalry', count: 3 }];
    assert.equal(P.Siege.strength(force), 1, 'кавалерия — половина, округлённая вниз');
    force.units = [{ type: 'artillery', count: 2 }];
    assert.equal(P.Siege.strength(force), 4, 'артиллерия — двойная сила');
    assert.equal(P.Siege.powerFor(3), 3, '1 за действие и 1 за каждый отряд сверх первого');
    assert.equal(P.Siege.powerFor(1), 1, 'один отряд — цена действия');
});

test('осада: команда занимает вражескую провинцию и платит властью', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    assert.equal(state.wars.length, 1, 'война объявлена');
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    state.mats[0].hasTakenTurn = false;
    march(state, 0, 'CASTILE', 'AQUITAINE', 3);
    // A Siege is not a Battle: no French Units may stand in the Area (§9.8 step 1).
    state.mats[1].armies = state.mats[1].armies.filter(a => a.where !== 'AQUITAINE');
    state.mats[1].units = state.mats[1].units.filter(u => u.where !== 'AQUITAINE');

    const before = state.mats[0].monarch.mil;
    const r = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    const armagnac = state.mats[1].towns.find(t => t.name === 'Armagnac');
    assert.ok(armagnac, 'Арманьяк — провинция Франции в Аквитании');
    assert.equal(armagnac.occupiedBy.realm, state.mats[0].id, 'Арманьяк занят Кастилией');
    assert.equal(armagnac.unrest, true, 'город лёг на сторону беспорядков');
    assert.equal(state.mats[0].monarch.mil, before - 3, 'заплачено за действие и за отряды');
    const row = P.Siege.province(state, 'Armagnac');
    assert.equal(row.occupiedBy.realm, state.mats[0].id);
    assert.equal(row.owner, state.mats[1].id, 'законный владелец не потерян');
});

test('осада: отказ без войны, без силы и при вражеских войсках в области', () => {
    const P = page();
    const state = party(P);
    march(state, 0, 'CASTILE', 'AQUITAINE', 3);
    // No War: an Enemy Province is just a neighbour's Province.
    const noWar = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE' }, { seat: 0 });
    assert.equal(noWar.ok, false);
    assert.match(noWar.reason, /вражеских провинций/);

    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    assert.equal(state.wars.length, 1, 'война объявлена');
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    state.mats[0].monarch = { adm: 8, dip: 8, mil: 8 };
    // Enemy Units in the Area: a Battle first (§9.8 step 1).
    army(state, 1, 'AQUITAINE', 1);
    const withUnits = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE' }, { seat: 0 });
    assert.equal(withUnits.ok, false);
    assert.match(withUnits.reason, /сначала бой/);

    // Cavalry alone has no Siege Strength to pay the Province's Tax Value.
    state.mats[1].armies = state.mats[1].armies.filter(a => a.where !== 'AQUITAINE');
    state.mats[0].armies.find(a => a.where === 'AQUITAINE').units = [{ type: 'cavalry', count: 1 }];
    const weak = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE' }, { seat: 0 });
    assert.equal(weak.ok, false);
    assert.match(weak.reason, /сила осады/);
});

test('осада: состав отрядов выбирается — платят только участвующие (§9.8 step 2)', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasTakenTurn = false;
    state.mats[0].hasPassed = false;
    state.mats[0].monarch = { adm: 8, dip: 8, mil: 8 };
    march(state, 0, 'CASTILE', 'AQUITAINE', 3);
    state.mats[1].armies = state.mats[1].armies.filter(a => a.where !== 'AQUITAINE');
    state.mats[1].units = state.mats[1].units.filter(u => u.where !== 'AQUITAINE');

    // Two of the three Infantry take part: the price follows the Participants,
    // not the stack standing in the Area (§9.8 "the Units you wish to use").
    const before = state.mats[0].monarch.mil;
    const r = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE', provinces: ['Armagnac'], units: { infantry: 2 } }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(state.mats[0].monarch.mil, before - 2, 'два участвующих отряда — две военной власти');
    const log = state.log.at(-1);
    assert.equal(log.kind, 'siege');
    assert.equal(log.data.power, 2);
    assert.equal(JSON.stringify(log.data.units), '{"infantry":2}', 'журнал называет участников');

    // Every refusal names the selection and leaves the treasury untouched.
    pin(state);
    const m = state.mats[0];
    const cases = [
        [{ units: { infantry: 5 } }, /только 3/, 'больше, чем стоит в области'],
        [{ units: { infantry: 0 } }, /хотя бы один/, 'ноль участников'],
        [{ units: { infantry: 1.5 } }, /недопустимое число/, 'дробный отряд'],
        [{ units: { lightShip: 1 } }, /недопустимый тип/, 'корабль не осаждает'],
        [{ provinces: ['Saintonge', 'Poitou'], units: { infantry: 1 } }, /меньше цены/, 'сила 1 меньше налога 2'],
    ];
    for (const [extra, pattern, label] of cases) {
        const refused = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE', ...extra }, { seat: 0 });
        assert.equal(refused.ok, false, label);
        assert.match(refused.reason, pattern, label);
    }
    assert.equal(m.monarch.mil, before, 'отказы не трогают казну');

    // Without a selection the whole stack takes part — the old behaviour.
    const all = P.Rules.apply(state, { t: 'siege', where: 'AQUITAINE', provinces: ['Poitou'] }, { seat: 0 });
    assert.equal(all.ok, true, all.reason);
    assert.equal(m.monarch.mil, before - 3, 'без units — все три отряда');

    // The panel carries the same choices the command takes (§9.8).
    const view = P.View.build(state, 0);
    assert.equal(view.sieges.actionPower, 1, 'базовая цена действия');
    const row = view.sieges.armies.find(a => a.mine && a.where === 'AQUITAINE');
    assert.equal(JSON.stringify(row.targets.map(t => t.name).sort()), JSON.stringify(['Armagnac', 'Poitou', 'Saintonge']));
    assert.ok(row.targets.every(t => t.tax === 1 && t.blocked === null), 'малые провинции без ограничений');
});

test('мир: белый — всё возвращается, обе стороны теряют престиж', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    assert.equal(state.wars.length, 1, 'война объявлена');
    occupy(state, 0, 'Armagnac');
    state.mats[0].prestige = 5;
    state.mats[1].prestige = 5;
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const r = P.Rules.apply(state, { t: 'peace', realm: state.mats[1].id, term: 'white' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(state.wars.length, 1, 'нужно согласие противника');
    const accepted = P.Rules.apply(state, { t: 'answerEvent', event: state.contentEvent.id, decision: state.contentEvent.question.token, reward: 'yes' }, { seat: 1 });
    assert.equal(accepted.ok, true, accepted.reason);
    assert.equal(state.wars.length, 0, 'война окончена');
    assert.equal(state.truces.length, 1, 'перемирие заключено');
    assert.equal(P.Siege.province(state, 'Armagnac').occupiedBy, null, 'провинция возвращена');
    assert.equal(state.mats[0].prestige, 5 - P.Data.DIPLO.WHITE_PRESTIGE);
    assert.equal(state.mats[1].prestige, 5 - P.Data.DIPLO.WHITE_PRESTIGE);
});

test('мир: условия ставит только победитель, и по своей ступени', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    assert.equal(state.wars.length, 1, 'война объявлена');
    // Nobody outnumbers anybody: an Inconclusive Result enforces nothing.
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const bad = P.Rules.apply(state, { t: 'peace', realm: state.mats[1].id, term: 'humiliation' }, { seat: 0 });
    assert.equal(bad.ok, false);
    // The Victor is decided by the Units on the table, not by who asked: France
    // outnumbers Castile here, so it is Castile that may not set terms.
    const victory = P.Rules.warVictory(state, state.wars[0]);
    const other = victory.winner === state.mats[0].id ? 1 : 0;
    const loserCheck = P.Rules.peaceCheck(state, state.wars[0], state.mats[other].id, 'board');
    assert.equal(loserCheck.ok, false, 'условия ставит победитель, а не побеждённый');
    // Partial Victory uses 2:1; Full Annexation requires Total and an NPR/Bot.
    army(state, 0, 'AQUITAINE', 6);
    army(state, 1, 'LANGUEDOC', 1);
    const check = P.Rules.peaceCheck(state, state.wars[0], state.mats[0].id, 'annexation');
    assert.equal(check.ok, false, 'полная аннексия — только для NPR');
});

test('мир: унижение даёт престиж за возвращённые провинции, не больше 10', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    assert.equal(state.wars.length, 1, 'война объявлена');
    pin(state);                       // the Declaration spent the Turn
    state.wars[0].surrendered = state.mats[1].id;       // France Surrenders (§10.2)
    occupy(state, 0, 'Armagnac');
    occupy(state, 0, 'Toulouse');
    const tax = P.Siege.taxValue(P.Siege.province(state, 'Armagnac'))
        + P.Siege.taxValue(P.Siege.province(state, 'Toulouse'));
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const r = P.Rules.apply(state, { t: 'peace', realm: state.mats[1].id, term: 'humiliation' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    const gain = Math.min(P.Data.DIPLO.HUMILIATION_MAX, tax * P.Data.DIPLO.HUMILIATION_PER_TAX);
    assert.equal(r.result.log.data.prestige, gain, 'престиж по цене возвращённых провинций');
    assert.equal(P.Siege.province(state, 'Armagnac').occupiedBy, null, 'провинции возвращены');
});

test('мир: «оставить доску» — выкуп за столицу, провинции остаются, дукаты в пределах кэпа', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    state.wars[0].surrendered = state.mats[1].id;
    occupy(state, 0, 'Armagnac');
    occupy(state, 0, 'Toulouse');
    const before = state.mats[0].ducats;
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const r = P.Rules.apply(state, { t: 'peace', realm: state.mats[1].id, term: 'board' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(state.contentEvent.question.seat, 1, 'проигравший выбирает послевоенные Claims');
    settleContent(P.env, state);
    const detail = state.log.findLast(l => l.kind === 'peace').data;
    // A sandbox realm is a plain object: an array read from it may carry another
    // realm's prototype, and deepEqual would fail on that alone. Compare text.
    assert.equal(detail.kept.slice().sort().join(','), 'Armagnac,Toulouse',
        'провинции остались у победителя');
    assert.equal(state.mats[1].towns.some(t => t.name === 'Armagnac'), false, 'у проигравшего их больше нет');
    assert.equal(state.mats[0].towns.some(t => t.name === 'Armagnac'), true, 'у победителя они есть');
    const cap = state.mats[1].towns.length && state.mats[1].towns[0];
    assert.ok(cap, 'у Франции остались города');
    assert.ok(state.mats[0].ducats >= before, 'победитель не заплатил');
    // The printed cap: 2 x the Loser's Tax Income after the loss.
    assert.ok(detail.ducats <= P.Budget.taxIncome(state.mats[1]).ducats * P.Data.DIPLO.DEMAND_CAP_TAX + 0.001,
        'дань не выше кэпа');
});

test('мир: смена веры меняет государственную веру и престиж обеих сторон', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: state.mats[1].id }, { seat: 0 });
    state.wars[0].surrendered = state.mats[1].id;
    state.mats[0].religion = 'catholic';
    state.mats[1].religion = 'protestant';
    state.mats[0].prestige = 0;
    state.mats[1].prestige = 10;
    state.mats[1].influence = [{ area: 'loire', value: 5 }, { area: 'aquitaine', value: 5 }];
    // "Control all Provinces in Loser's Capital Area": Nevers and Paris are SEINE
    // with a capital of the same Area, so both must be Occupied for the Term.
    for (const name of ['Paris', 'Champagne']) occupy(state, 0, name);
    // Control means ALL land in the Area, including the Burgundian share.
    for (const row of P.Siege.provinces(state).filter(p => p.area === 'SEINE' && p.owner === 'npr')) {
        state.mats[0].occupied.push({ name: row.name, owner: 'npr', npr: row.npr, size: row.size });
    }
    assert.ok(P.Siege.controlsCapitalArea(state, 'france', 0), 'столичная область занята');
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const r = P.Rules.apply(state, { t: 'peace', realm: state.mats[1].id, term: 'conversion' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    settleContent(P.env, state);
    assert.equal(state.mats[1].religion, 'catholic', 'побеждённый принял веру победителя');
    assert.equal(state.mats[0].prestige, P.Data.DIPLO.CONVERSION_WIN_PRESTIGE);
    assert.equal(state.mats[1].prestige, 10 - P.Data.DIPLO.CONVERSION_LOSE_PRESTIGE);
    assert.equal(state.mats[1].influence.reduce((n, r) => n + r.value, 0), 6, 'снимаются четыре кубика, не четыре записи областей');
});

test('мир: вассализация настоящего NPR без подставного планшета', () => {
    const P = page(), state = party(P);
    assert.equal(Object.values(state.mats).some(m => m.id === 'denmark'), false);
    state.wars = [{ id: 'real-npr', attacker: 'castile', defender: 'denmark', npr: true }];
    state.mats[0].occupied = ['København', 'Lund'].map(name => ({ name, owner: 'npr', npr: 'denmark', size: 'large' }));
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const r = P.Rules.apply(state, { t: 'peace', realm: 'denmark', term: 'vassalization' }, { seat: 0 });
    assert.equal(r.ok, true, r.reason); settleContent(P.env, state);
    assert.equal(state.mats[0].vassals.filter(v => v.name === 'København').length, 2);
    assert.equal(state.nprOverlords.denmark, 'castile');
    assert.equal(Object.values(state.mats).some(m => m.id === 'denmark'), false);
});

test('вид: осады видят области, владельца, оккупанта и силу армий', () => {
    const P = page();
    const state = party(P);
    army(state, 0, 'AQUITAINE', 3);
    occupy(state, 0, 'Armagnac');
    const v = P.View.build(state, 0).sieges;
    assert.ok(v.areas.includes('CASTILE'));
    const armagnac = v.provinces.find(p => p.name === 'Armagnac');
    assert.equal(armagnac.owner, state.mats[1].id);
    assert.equal(armagnac.occupiedBy, state.mats[0].id);
    assert.equal(armagnac.mine, false);
    const madrid = v.provinces.find(p => p.name === 'Madrid');
    assert.equal(madrid.capital, true);
    const mine = v.armies.find(a => a.where === 'AQUITAINE');
    assert.equal(mine.strength, 3);
    assert.equal(mine.power, 3);
});

test('вид: у каждой команды ломтя есть меню и схема', () => {
    const P = page();
    for (const name of ['siege', 'peace']) {
        assert.ok(P.Rules.has(name), name + ' есть в движке');
        assert.ok(P.View.ACTIONS.host.includes(name), name + ' есть в меню хозяина');
        assert.ok(P.View.ACTIONS.player.includes(name), name + ' есть в меню игрока');
        assert.ok(P.Rules.INTENTS[name].fields, name + ' имеет схему полей');
    }
    assert.ok(Object.keys(P.Rules.PEACE_TERMS).length >= 7, 'условия мира перечислены');
});
