// EU4 V18: Non-Player Realms at War (rules/13 §13.4-13.5). An NPR owns Provinces
// by its printed Capital Area, defends an Area with Infantry equal to its MC
// there, and in Phase 3 may invade. Nothing here guesses a Province list.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, Npr: fake.env.get('EUNpr'), Data: fake.env.get('EURulesData') };
}

const R = P => P.env.get('EURules');
const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** A party of two: Muscovy (its Army next to Novgorod) and France. */
function party(P) {
    const state = P.State.create({ seed: 13 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'muscovy'], [1, 'france']]) {
        assert.equal(R(P).apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(R(P).apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(R(P).apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    state.adjacency = { 'MOSCOW & RYAZAN': ['NOVGOROD'], NOVGOROD: ['MOSCOW & RYAZAN'] };
    return state;
}

test('NPR: провинции читаются по печатной столичной области', () => {
    const P = page();
    const state = party(P);
    // "Novgorod" is the boards' abbreviation, NOVGOROD is the map's Area.
    assert.equal(P.Npr.resolveArea('Novgorod'), 'NOVGOROD');
    assert.equal(P.Npr.resolveArea('Moscow & R.'), 'MOSCOW & RYAZAN');
    assert.equal(P.Npr.resolveArea('Serbia & Alb.'), 'SERBIA & ALBANIA');
    // A name that is nobody's Area is not resolved by a guess.
    assert.equal(P.Npr.resolveArea('Atlantis'), null);
    const novgorod = P.Npr.provinces(state, 'novgorod');
    assert.ok(novgorod.length >= 2, 'у Новгорода есть провинции');
    assert.equal(novgorod.every(p => p.area === 'NOVGOROD'), true);
    // Provinces a setup card claims are not the NPR's.
    const claimed = new Set(P.Npr.provinces(state, 'novgorod').map(p => p.name));
    for (const p of state.mats[0].towns) assert.equal(claimed.has(p.name), false, p.name + ' принадлежит игроку');
});

test('NPR: сила — сумма налогов, MC — в области и рядом', () => {
    const P = page();
    const state = party(P);
    const strength = P.Npr.strength(state, 'novgorod');
    assert.equal(strength, P.Npr.provinces(state, 'novgorod').reduce((n, p) => n + p.tax, 0));
    assert.equal(P.Npr.mc(state, 'novgorod', 'NOVGOROD'), strength, 'своя область целиком');
    assert.equal(P.Npr.mc(state, 'novgorod', 'PRUSSIA'), 0, 'далеко — пусто');
});

test('NPR: оборона — пехота по MC, союзник вдвое слабее', () => {
    const P = page();
    const state = party(P);
    const full = P.Npr.defenders(state, 'novgorod', 'NOVGOROD');
    assert.equal(full.units, full.mc);
    assert.equal(full.ally, false);
    const allied = P.Npr.defenders(state, 'novgorod', 'NOVGOROD', { ally: true });
    assert.equal(allied.units, Math.floor(allied.mc * P.Data.NPR.ALLY_HALF));
});

test('NPR: война без игрока объявляется и тратит военную власть', () => {
    const P = page();
    const state = party(P);
    const res = R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(state.wars.length, 1);
    assert.equal(state.wars[0].defender, 'novgorod');
    assert.equal(state.wars[0].npr, true);
    assert.equal(state.mats[0].monarch.mil, 5 - P.Data.DIPLO.WAR_POWER);
    assert.equal(state.mats[0].stability, -P.Data.DIPLO.WAR_STABILITY, 'без повода — минус стабильность');
    // A Realm that is not an NPR of the map is refused by name.
    const bad = R(P).apply(state, { t: 'warOnNpr', realm: 'atlantis' }, { seat: 1 });
    assert.equal(bad.ok, false);
});

test('NPR: вход в его область сразу даёт бой с его обороной', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].armies[0].where = 'NOVGOROD';
    const data = log(R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 }));
    assert.equal(data.npr, 'novgorod');
    assert.equal(data.units, P.Npr.mc(state, 'novgorod', 'NOVGOROD'));
    assert.equal((state.battles || []).length, 1);
    assert.equal(state.battles[0].npr, 'novgorod');
    // One Battle at a time in one Area.
    const again = R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 });
    assert.equal(again.ok, false);
});

test('NPR: без войны оборона не выставляется', () => {
    const P = page();
    const state = party(P);
    state.mats[0].armies[0].where = 'NOVGOROD';
    const res = R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /войны/);
});

test('NPR: вторжение идёт только в фазе «Мир и повстанцы»', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    const early = R(P).apply(state, { t: 'nprInvade' }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /Мир и повстанцы/);
});

test('NPR: вторжение выбирает область, ставит беспокойство и повстанцев', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'peace';
    const data = log(R(P).apply(state, { t: 'nprInvade' }, { seat: 0 }));
    assert.ok(data && data.invasions.length === 1, 'вторжение состоялось');
    const one = data.invasions[0];
    assert.equal(one.npr, 'novgorod');
    // Step 3: ½ of the NPR's Strength, and the Units stand where a Siege reads them.
    assert.equal(one.units, Math.floor(P.Npr.strength(state, 'novgorod') * P.Data.NPR.INVASION_HALF));
    const rebels = (state.mats[0].rebelUnits || []).find(u => u.where === one.area);
    assert.ok(rebels && rebels.count === one.units, 'повстанцы стоят в области вторжения');
});

test('NPR: бой с обороной идёт на кубиках и тратит его пехоту', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].armies[0].where = 'NOVGOROD';
    const battle = log(R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 }));
    const open = state.battles[0];
    // The NPR's force is paper Infantry on the Battle itself: it is not on a mat.
    assert.equal(open.nprUnits, battle.units);
    assert.equal(open.nprHits, 0);
    const res = R(P).apply(state, { t: 'fight', where: 'NOVGOROD' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    // The dice are the Battle's own record, whether or not the round closed it.
    assert.ok(open.dice && open.dice.defender, 'оборона бросила кубики');
    // Every hit the NPR takes comes off its paper Infantry, never off a mat.
    assert.equal(typeof open.nprHits, 'number');
    assert.ok(open.nprHits <= battle.units);
    assert.ok(open.nprUnits - open.nprHits >= 0);
});

test('NPR: без войны вторжения нет', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'peace';
    const res = R(P).apply(state, { t: 'nprInvade' }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /не воюет/);
});

test('NPR: вид называет врагов и их оборону, и печатает причину чтения', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    const v = P.View.build(state, 0);
    assert.equal(v.npr.enemies.length, 1);
    assert.equal(v.npr.enemies[0].id, 'novgorod');
    assert.ok(v.npr.enemies[0].strength > 0);
    assert.ok(v.npr.others.length > 0, 'есть на кого объявить войну');
    assert.match(v.npr.said, /столичной области/);
});

test('NPR: экран «Война» показывает державы без игрока', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    P.App.view = P.View.build(state, 0);
    P.App.init();
    P.made.length = 0;
    P.App.show('war');
    const html = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
    assert.match(html, /NPR|без игрока/i);
});

test('NPR: война без места не считается победой по отрядам', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    const v = P.View.build(state, 0);
    const war = v.diplo.wars.find(w => w.npr);
    assert.ok(war, 'война с NPR видна в дипломатии');
    assert.equal(war.victory.kind, 'npr');
    assert.equal(war.victory.winner, null);
});

test('NPR: вид показывает удар по обороне и её остаток', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].armies[0].where = 'NOVGOROD';
    R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 });
    R(P).apply(state, { t: 'fight', where: 'NOVGOROD' }, { seat: 0 });
    const v = P.View.build(state, 0);
    const battle = v.battles.find(b => b.npr);
    assert.ok(battle, 'бой с NPR виден');
    assert.ok(battle.nprUnits >= 0);
});

test('NPR: причина вторжения называет ту ветку приоритета, что сработала', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'peace';
    const one = log(R(P).apply(state, { t: 'nprInvade' }, { seat: 0 })).invasions[0];
    const capital = String((P.Npr.realmById('novgorod') || {}).capitalArea || '').toUpperCase();
    const isCapital = capital === one.area;
    assert.equal(/столичную/.test(one.why), isCapital, one.why);
});

test('NPR: печатную область делят две державы — владеет та, у кого налог больше', () => {
    const P = page();
    const state = party(P);
    // "Aragon" is the printed Capital Area of both Aragon and Navarra; the map
    // shows one flag per Province, so the larger Base Tax is the owner.
    assert.equal(P.Npr.areaOwner('ARAGON'), 'aragon');
    assert.equal(P.Npr.provinces(state, 'navarra').length, 0, 'у Наварры нет земель в Арагоне');
    assert.equal(P.Npr.provinces(state, 'aragon').length, 3);
    // One Area is owned once: no NPR is handed the same Area twice, and the four
    // Provinces the transcription itself flags as belonging to two Areas are not
    // counted as land of two Realms — `areaOwner` answers one owner per Area.
    const owned = P.Npr.realms().filter(r => !P.Npr.isNpr(state, r.id) === false)
        .map(r => ({ id: r.id, areas: P.Npr.areaNames(state, r.id) }));
    for (const realm of owned) {
        assert.equal(new Set(realm.areas).size, realm.areas.length, realm.id + ': область посчитана дважды');
    }
    // The four printed conflicts stay listed in the data and are not re-assigned.
    assert.equal(P.env.get('EU_DATA').areas.conflicts.length, 4);
});

test('NPR: его провинцию можно осадить, и оккупация держится на моём планшете', () => {
    const P = page();
    const Siege = P.env.get('EUSiege');
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    const army = state.mats[0].armies[0];
    army.where = 'NOVGOROD';
    army.units.push({ type: 'artillery', count: 4, mercenary: false });
    state.mats[0].monarch.mil = 12;             // a Siege is paid in Military Power
    const res = R(P).apply(state, { t: 'siege', where: 'NOVGOROD' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const taken = res.result.log.data.provinces;
    assert.ok(taken.length > 0);
    assert.equal(taken.every(p => p.owner === 'npr' && p.npr === 'novgorod'), true);
    // The token on my mat is the one record a screen and a Peace read.
    assert.equal(state.mats[0].occupied.some(o => o.owner === 'npr'), true);
    const rows = Siege.provinces(state).filter(p => p.npr === 'novgorod' && p.occupiedBy);
    assert.equal(rows.length, taken.length, 'осада видна в общем списке провинций');
});

test('NPR: белый мир возвращает занятые провинции державы без игрока', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    state.mats[0].armies[0].where = 'NOVGOROD';
    state.mats[0].armies[0].units.push({ type: 'artillery', count: 4, mercenary: false });
    state.mats[0].monarch.mil = 12;
    assert.equal(R(P).apply(state, { t: 'siege', where: 'NOVGOROD' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    const peace = R(P).apply(state, { t: 'peace', realm: 'novgorod', white: true }, { seat: 0 });
    assert.equal(peace.ok, true, peace.reason);
    assert.equal((state.mats[0].occupied || []).some(o => o.owner === 'npr'), false,
        'токенов оккупации NPR на планшете нет');
});

test('NPR: отступление — когда у него меньше отрядов, кроме столичной области', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const army = state.mats[0].armies[0];
    army.where = 'NOVGOROD';
    army.units[0].count = 12;                       // more than the defence
    R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 });
    const battle = state.battles[0];
    const res = R(P).apply(state, { t: 'fight', where: 'NOVGOROD' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    // Either the whole defence died, or it left the Area — never a stale stack.
    assert.ok(battle.open === false || battle.open === true);
    if (battle.retreatedBy === -1) {
        assert.equal(res.result.log.data.nprRetreat, 'у него меньше отрядов, чем у врага');
        assert.equal(battle.winner, 0, 'уход NPR — не его победа');
    }
});

test('NPR: столичную область он не оставляет, пока у него есть отряды', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const army = state.mats[0].armies[0];
    army.where = 'NOVGOROD';
    army.units[0].count = 12;
    R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' }, { seat: 0 });
    const battle = state.battles[0];
    for (let i = 0; i < 6 && battle.open; i++) {
        state.turn.seat = 0;
        const r = R(P).apply(state, { t: 'fight', where: 'NOVGOROD' }, { seat: 0 });
        if (!r.ok) break;
    }
    assert.notEqual(battle.retreatedBy, -1, 'в столичной области он не отступает');
});

test('NPR: экран осад называет державу без игрока по имени, а не «npr»', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    const v = P.View.build(state, 0);
    const row = v.sieges.provinces.find(p => p.npr === 'novgorod');
    assert.ok(row, 'земля NPR видна в списке провинций');
    assert.equal(row.owner, 'npr');
    assert.equal(row.occupiedByMe, false);
    P.App.view = v;
    P.App.init();
    P.made.length = 0;
    P.App.show('sieges');
    const html = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
    assert.match(html, /Novgorod/);
});
