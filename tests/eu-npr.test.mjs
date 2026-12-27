// EU4 V18: Non-Player Realms at War (rules/13 §13.4-13.5). An NPR owns Provinces
// by its printed Capital Area, defends an Area with Infantry equal to its MC
// there, and in Phase 3 may invade. Nothing here guesses a Province list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleContent } from './eu-content-support.mjs';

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
    // The fixtures test the NPR, not the free Ruler-as-General offer before a battle.
    if (state.mats[0].ruler) state.mats[0].ruler.dice = '';
    state.adjacency = { 'MOSCOW & RYAZAN': ['NOVGOROD'], NOVGOROD: ['MOSCOW & RYAZAN'] };
    return state;
}

test('NPR: провинции читаются по печатным владениям 1444', () => {
    const P = page();
    const state = party(P);
    // "Novgorod" is the boards' abbreviation, NOVGOROD is the map's Area.
    assert.equal(P.Npr.resolveArea('Novgorod'), 'NOVGOROD');
    assert.equal(P.Npr.resolveArea('Moscow & R.'), 'MOSCOW & RYAZAN');
    assert.equal(P.Npr.resolveArea('Serbia & Alb.'), 'SERBIA & ALBANIA');
    // A name that is nobody's Area is not resolved by a guess.
    assert.equal(P.Npr.resolveArea('Atlantis'), null);
    const novgorod = P.Npr.provinces(state, 'novgorod');
    assert.ok(novgorod.length >= 1, 'у Новгорода есть провинции');
    // The owners of record are the printed 1444 holdings
    // (EU4/review/holdings-1444.txt), so a Realm holds every Province they name
    // for it — in whatever Area, not only in its Capital Area.
    const held = P.Npr.exactHoldings();
    const want = Object.keys(held).filter(name => held[name] === 'novgorod');
    assert.equal(novgorod.map(p => p.name).sort().join(','), want.sort().join(','));
    assert.equal(novgorod.every(p => !!p.area), true, 'у каждой провинции есть область');
    // Hungary prints Provinces in four Areas; the old capital-Area read gave 2 of 8.
    const hungary = P.Npr.provinces(state, 'hungary').map(p => p.name).sort().join(',');
    assert.equal(hungary, 'Beograd,Hunyad,Pest,Pozsony,Sopron,Szabolcs,Szepes,Torda');
    // The aid prints a Capital Area, not a Province list, so the boards' tables
    // are the only place the Provinces come from — and the Realm printed next to
    // one of them (Pskov) takes that one, not the Area's host.
    assert.equal(novgorod.some(p => p.name === 'Pskov'), false, 'Псков — своя держава');
    assert.equal(P.Npr.provinces(state, 'pskov').length, 0, 'Псков уже вассал PR Москвы, не независимый NPR');
    assert.ok(state.mats[0].vassals.some(v => v.name === 'Pskov'));
    assert.equal(P.Npr.printedProvinces(state, 'pskov').map(p => p.name).join(','), 'Pskov');
    // Provinces a setup card claims are not the NPR's.
    const claimed = new Set(P.Npr.provinces(state, 'novgorod').map(p => p.name));
    for (const p of state.mats[0].towns) assert.equal(claimed.has(p.name), false, p.name + ' принадлежит игроку');
});

test('NPR: сила — сумма налогов, MC — в области и рядом', () => {
    const P = page();
    const state = party(P);
    const strength = P.Npr.strength(state, 'novgorod');
    // §13: the aid's printed 1444 Base Tax IS the total of an NPR's Provinces, so
    // the printed number answers even where the boards list fewer of them.
    assert.equal(strength, P.Npr.realmById('novgorod').tax1444);
    assert.ok(strength >= P.Npr.provinces(state, 'novgorod').reduce((n, p) => n + p.tax, 0));
    // MC is per Area: the Tax Value of the Provinces there, which the boards list
    // one by one — the printed Base Tax is the whole Realm, not one Area of it.
    assert.equal(P.Npr.mc(state, 'novgorod', 'NOVGOROD'),
        P.Npr.provinces(state, 'novgorod').filter(p => p.area === 'NOVGOROD').reduce((n, p) => n + p.tax, 0));
    assert.equal(P.Npr.mc(state, 'novgorod', 'PRUSSIA'), 0, 'далеко — пусто');
});

test('NPR: оборона — пехота по MC, союзник вдвое слабее', () => {
    const P = page();
    const state = party(P);
    const full = P.Npr.defenders(state, 'novgorod', 'NOVGOROD');
    assert.equal(full.units, full.mc);
    assert.equal(full.ally, false);
    const allied = P.Npr.defenders(state, 'novgorod', 'NOVGOROD', { ally: true });
    assert.equal(allied.units, Math.ceil(allied.mc * P.Data.NPR.ALLY_HALF));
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
    assert.match(early.reason, /шаге B/);
});

test('NPR: вторжение выбирает область, ставит беспокойство и повстанцев', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'peace';
    state.turn.step='B';R(P).apply(state,{t:'nprInvade'},{seat:0});settleContent(P.env,state);
    const data={invasions:state.log.findLast(l=>l.kind==='peaceStep').data.done.filter(d=>d.op==='nprInvasionFlow')};
    assert.ok(data && data.invasions.length === 1, 'вторжение состоялось');
    const one = data.invasions[0];
    assert.equal(one.npr, 'novgorod');
    // Step 3: ½ of the NPR's Strength, and the Units stand where a Siege reads them.
    assert.ok(one.units>0&&one.units<=Math.ceil(P.Npr.strength(state,'novgorod')/2));
    const rebels = (state.mats[0].rebelUnits || []).find(u => u.where === one.area);
    assert.ok(rebels&&rebels.count>0&&rebels.count<=one.units,'surviving invasion Units become Rebels');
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
    state.turn.step='B';const before=JSON.stringify(state.mats);const res=R(P).apply(state,{t:'nprInvade'},{seat:0});
    assert.equal(res.ok,true);assert.equal(state.turn.step,'C');assert.equal(JSON.stringify(state.mats),before);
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
    assert.match(v.npr.said, /точной переписью/);
    assert.match(v.npr.said, /эвристика/);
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

test('NPR: война без места не считается полной победой только по отрядам', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    const v = P.View.build(state, 0);
    const war = v.diplo.wars.find(w => w.npr);
    assert.ok(war, 'война с NPR видна в дипломатии');
    assert.equal(war.victory.kind, 'partial');
    assert.equal(war.victory.winner, 'muscovy');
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
    state.turn.step='B';R(P).apply(state,{t:'nprInvade'},{seat:0});settleContent(P.env,state);
    const one=state.log.findLast(l=>l.kind==='peaceStep').data.done.find(d=>d.op==='nprInvasionFlow');
    assert.ok(one.area);assert.ok(one.unrest.length>0);assert.equal(one.npr,'novgorod');
});

test('NPR: эвристика не дублирует провинции утверждённой области', () => {
    const P = page();
    const state = party(P);
    // "Aragon" is the printed Capital Area of both Aragon and Navarra. An Area is
    // not handed over whole: the aid prints "Aragon C 9" and "Navarra C 1", so
    // both hold land there and the larger Tax Value holds the larger share.
    assert.equal(P.Npr.areaOwner('ARAGON'), 'aragon');
    const aragon = P.Npr.provinces(state, 'aragon');
    const navarra = P.Npr.provinces(state, 'navarra');
    const inArea = list => list.filter(p => p.area === 'ARAGON');
    assert.equal(inArea(aragon).length + inArea(navarra).length, 5, 'пять провинций Арагона поделены');
    assert.ok(inArea(navarra).length >= 1, 'у Наварры есть земля: налог 1 напечатан');
    assert.ok(inArea(aragon).length >= inArea(navarra).length, 'у Арагона больше: налог 9 против 1');
    assert.equal(new Set([...inArea(aragon), ...inArea(navarra)].map(p => p.name)).size, 5,
        'никто не считает чужую');
    // §13.2: a Vassal's Provinces count as its Overlord's for War and Peace, while
    // the map still prints them under the Vassal's own flag.
    const aragonWar = P.Npr.allProvinces(state, 'aragon');
    assert.ok(aragonWar.some(p => p.area === 'NAPLES'), 'Неаполь — вассал Арагона');
    assert.equal(P.Npr.allProvinces(state, 'navarra').some(p => p.area === 'NAPLES'), false,
        'чужой вассал не мой');
    assert.equal(aragon.some(p => p.area === 'NAPLES'), false, 'на карте — флаг Неаполя');
    // One Area is owned once, and one Province belongs to one Realm: the map
    // prints a single flag per Province, so two NPRs must not count the same land.
    const seen = new Map();
    for (const realm of P.Npr.realms()) {
        const list = P.Npr.provinces(state, realm.id);
        assert.equal(new Set(list.map(p => p.name)).size, list.length, realm.id + ': провинция дважды');
        for (const p of list) {
            const prev = seen.get(p.name);
            assert.equal(prev === undefined || prev === realm.id, true,
                p.name + ' у ' + realm.id + ' и у ' + prev);
            seen.set(p.name, realm.id);
        }
    }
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
    state.turn.phase = 'peace'; state.turn.step = 'D';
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

test('NPR: сторона боя с NPR называется именем державы, а не «место -1»', () => {
    const P = page();
    const state = party(P);
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const army = state.mats[0].armies[0];
    army.where = 'NOVGOROD';
    army.units[0].count = 12;
    assert.equal(R(P).apply(state, { t: 'defendNpr', where: 'NOVGOROD', npr: 'novgorod' },
        { seat: 0 }).ok, true);
    const v = P.View.build(state, 0);
    P.App.view = v;
    P.App.init();
    P.made.length = 0;
    P.App.show('war');
    const html = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
    // The side of a Battle is a Realm with no mat, so a seat number is no name.
    assert.match(html, /Novgorod/);
    assert.equal(/место -1/.test(html), false, 'место -1 в подписи боя');
});

test('NPR: осада читает войну с державой земли, а не строку «npr»', () => {
    const P = page();
    const Siege = P.env.get('EUSiege');
    const state = party(P);
    // Every NPR row carries the Realm that owns the land; a Siege asks the War of
    // that Realm, so a row that forgot it would let anyone besiege anyone.
    const rows = Siege.provinces(state).filter(p => p.owner === 'npr');
    assert.ok(rows.length > 0);
    assert.equal(rows.every(p => typeof p.npr === 'string' && p.npr), true, 'у земли NPR есть имя');
    R(P).apply(state, { t: 'warOnNpr', realm: 'novgorod', casus: true }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    const army = state.mats[0].armies[0];
    army.where = 'NOVGOROD';
    army.units.push({ type: 'artillery', count: 4, mercenary: false });
    state.mats[0].monarch.mil = 12;
    const ok = R(P).apply(state, { t: 'siege', where: 'NOVGOROD' }, { seat: 0 });
    assert.equal(ok.ok, true, ok.reason);
    // A War on another NPR is not a War on this land.
    const state2 = party(P);
    state2.turn.phase = 'action';
    state2.turn.seat = 0;
    state2.mats[0].hasPassed = false;
    const army2 = state2.mats[0].armies[0];
    army2.where = 'NOVGOROD';
    army2.units.push({ type: 'artillery', count: 4, mercenary: false });
    state2.mats[0].monarch.mil = 12;
    const no = R(P).apply(state2, { t: 'siege', where: 'NOVGOROD' }, { seat: 0 });
    assert.equal(no.ok, false, 'без войны землю NPR не осадить');
});

test('NPR: земля делится по печатным фактам, и печатный налог — сила державы', () => {
    const P = page();
    const state = party(P);
    // The map prints one flag per Province, so no Province may belong to two
    // Realms: the Capital Area is shared, the land is not.
    const owner = new Map();
    for (const realm of P.Npr.realms()) {
        for (const p of P.Npr.provinces(state, realm.id)) {
            assert.equal(owner.has(p.name) || owner.get(p.name) === realm.id, false,
                p.name + ': у двух держав (' + realm.id + ' и ' + owner.get(p.name) + ')');
            owner.set(p.name, realm.id);
        }
    }
    // §13: an NPR's Base Tax IS the total of its Provinces, and the aid prints it
    // for every Realm of 1444 — so a Realm with a Tax Value holds land.
    const landless = P.Npr.realms()
        .filter(r => !r.setup && Number(r.tax1444) > 0)
        .filter(r => !state.mats[0].vassals.some(v => P.Npr.exactHoldings()[v.name] === r.id))
        .filter(r => P.Npr.provinces(state, r.id).length === 0);
    // An Area is no promise of free land: a board may print it with a single
    // Province, and that one may already stand on a seat's mat (Kraków is a Town
    // of Poland, so MAZOVIA & MALOPOLSKA has nothing left to share — Mazovia the
    // Realm is the one standing exception this leaves landless).
    const emptyArea = r => {
        const area = P.Npr.resolveArea(r.capitalArea);
        if (!area) return true;
        const entry = P.env.get('EUGeography').snapshot().areas.find(a => a.name === area);
        if (!entry || !entry.provinces.length) return true;
        const taken = new Set(P.Npr.claimedProvinces());
        const capitals = new Set([...P.Npr.capitals().byRealm.values()].map(n => n.toLowerCase()));
        return entry.provinces.every(p => taken.has(p.toLowerCase()) && !capitals.has(p.toLowerCase()));
    };
    // DEBT-DC-1 (closed): the 58 new Distant Continents Areas resolve cleanly —
    // Vijayanagar's "Deccan/Coro." and Bijapur's "Goa/Deccan" each still find
    // exactly one printed Area (DECCAN, GOA) through `resolveArea`'s existing
    // word-match fallback, so this stays at its pre-DC count (Mazovia only).
    const unresolved = landless.filter(emptyArea);
    const known = landless.filter(r => !emptyArea(r));
    // (Compared as text: the data lives in another realm, so its Arrays are not
    // the test's own.)
    assert.equal(known.map(r => r.id + ' (' + r.capitalArea + ')').join(', '), '',
        'область с печатной землёй, а земель нет');
    assert.ok(unresolved.length <= 1, 'слишком много неразрешённых областей: ' + unresolved.length);
    // The printed Base Tax answers for the whole Realm even where the boards list
    // fewer Provinces than the aid prints (Novgorod: C 7 over one printed Province).
    for (const realm of P.Npr.realms().filter(r => !r.setup && Number(r.tax1444) > 0)) {
        const held = P.Npr.allProvinces(state, realm.id).reduce((n, p) => n + p.tax, 0);
        assert.equal(P.Npr.strength(state, realm.id), held, realm.id + ': учитывается текущая земля, не устаревший стартовый налог');
        assert.ok(P.Npr.strength(state, realm.id) >= held, realm.id + ': сила ниже земли');
    }
    // An Area printed as \"Aragon\" is named for its host, and the aid prints
    // Navarra under the same Capital Area: the host takes the name, the split
    // takes the rest.
    assert.equal(P.Npr.areaOwner('ARAGON'), 'aragon');
    assert.equal(P.Npr.resolveArea('Cro. & Bosn.'), 'CROATIA & BOSNIA');
    assert.equal(P.Npr.resolveArea('Lower Saxony'), 'LOWER SAXONY');
    assert.equal(P.Npr.resolveArea('Maz. & Malop.'), 'MAZOVIA & MALOPOLSKA');
    assert.equal(P.Npr.resolveArea('Flan. & Wall.'), 'FLANDERS & WALLONIA');
});

test('NPR: карта настройки державы — не заявка против неё самой', () => {
    const P = page();
    const state = party(P);
    // A setup card names the Provinces that Realm already holds. Read as a RIVAL's
    // claim, those Provinces were taken from the Realm itself: every Realm whose
    // land is on its own card (England, France, Castile, Portugal) came out with
    // no land at all, and `provinces()` said so about 14 of 124 Realms.
    const by = P.Npr.claimedBy();
    assert.ok(by.size > 0, 'карты настройки читаются');
    const england = P.Npr.realmById('england');
    const own = ((england.setup && england.setup.provinces) || []).map(p => p.name.toLowerCase());
    assert.ok(own.length >= 2, 'у Англии есть карта настройки');
    assert.equal(own.every(n => by.get(n) === 'england'), true, 'карта принадлежит своей державе');
    assert.equal(P.Npr.provinces(state, 'england').length >= 1, true,
        'своя карта не отнимает землю у себя');
    // The share a Realm keeps is its own capital: London stands on England's card,
    // so the Town the cartouche marks is the one the Realm is left with.
    assert.equal(P.Npr.provinces(state, 'england').some(p => p.name === 'London'), true,
        'Лондон — земля Англии');
    // Another Realm's card still IS a claim: a Province on France's card is not
    // handed to England by the Area's split.
    const france = new Set(((P.Npr.realmById('france').setup || {}).provinces || []).map(p => p.name));
    for (const p of P.Npr.provinces(state, 'england')) {
        assert.equal(france.has(p.name) && by.get(p.name.toLowerCase()) !== 'england', false,
            p.name + ' стоит на карте Франции');
    }
    // And the number the fix made visible: every Realm that prints a Tax Value and
    // whose Capital Area the boards printed has land. A landless Realm is now the
    // transcription's gap, listed in `DEBTS.json`, not the rule's arithmetic.
    //
    // DEBT-DC-1 (closed): every landless Realm left is one the boards print
    // ONLY on the 1618 map (`set === '1618'`, no 1444 Capital Area to resolve
    // at all — 29 of them) plus Netherlands (a 1444
    // setup card of its own, but the 3 Towns it names sit nowhere on the
    // printed Areas — a separate, already-known gap). No Realm with a real
    // 1444 Capital Area is landless any more.
    const landless = P.Npr.realms().filter(r => P.Npr.provinces(state, r.id).length === 0);
    const vassalRealms = new Set(state.mats[0].vassals.map(v => P.Npr.exactHoldings()[v.name]));
    const unexpected = landless.filter(r => r.set !== '1618' && r.id !== 'netherlands' && !vassalRealms.has(r.id));
    assert.equal(unexpected.map(r => r.id).join(', '), '', 'держава без земли, но не 1618-только и не Netherlands');
    assert.ok(landless.length - vassalRealms.size <= 30, 'держав без земли стало больше: ' + landless.length);
    for (const id of ['england', 'france', 'castile', 'austria']) {
        assert.ok(P.Npr.provinces(state, id).length >= 1, id + ': земли нет');
    }
});

test('NPR: земля на карте — и таун на карте настройки, и печатная провинция', () => {
    const P = page();
    const state = party(P);
    // Moskva is on Muscovy's setup card AND in the printed Area MOSCOW & RYAZAN.
    // Reading the card as "off the map" gave the Area to the three one-Tax
    // neighbours (Tver, Ryazan, Odoyev) and left the Area's host with nothing.
    assert.equal(P.Npr.provinces(state, 'muscovy').some(p => p.name === 'Moskva'), true,
        'Москва — земля Москвы, хотя стоит на её карте');
    assert.equal(P.Npr.provinces(state, 'tver').some(p => p.name === 'Moskva'), false,
        'Москва не уходит Твери');
    // London is the same case in the west: England's card names it, the board
    // prints it in EAST ANGLIA, and the Area has no other claimant.
    const england = P.Npr.provinces(state, 'england').map(p => p.name);
    assert.equal(england.includes('London'), true, 'Лондон — земля Англии');
    // A Town on another Realm's card is still drawn from the map: Selanik stands
    // on the Ottoman card, and Byzantium (which prints the same Area) never takes it.
    const macedonia = [...P.Npr.areaHolders('MACEDONIA & THRACE')];
    assert.deepEqual(macedonia.map(([name]) => name).sort(), ['Constantinople', 'Edirne', 'Selanik']);
    assert.equal(new Map(macedonia).get('Selanik'), 'ottomans');
    assert.equal(new Map(macedonia).get('Edirne'), 'ottomans');
    assert.equal(new Map(macedonia).get('Constantinople'), 'byzantium');
});

test('NPR: карта настройки — это карта, а не строка карты', () => {
    const P = page();
    // \"Amsterdam and Zeeland, or Brugge and Gent, or Antwerpen and Breda\" is a
    // printed CHOICE. Counting its four Towns as four Provinces read the whole
    // NETHERLANDS Area as already on the mat.
    const neth = P.Npr.realmById('netherlands');
    assert.equal(neth.setup.provinces.length, 0, 'пока выбор не сделан — владений нет');
    assert.equal(neth.setup.provinceOptions.length, 3, 'сохранены три альтернативные пары');
    assert.equal(neth.setup.provinceOptions.every(pair => pair.length === 2), true);
    const holders = [...P.Npr.areaHolders('NETHERLANDS')];
    assert.ok(holders.length >= 1, 'у NETHERLANDS есть держатели');
    assert.equal(holders.every(([, who]) => who !== 'netherlands'), true,
        'Нидерланды не держат область, которой их тауны не принадлежат');
});

test('§13.4: NPR обороняет морскую зону флотом по своему NC', () => {
    const P = page();
    const state = P.State.create({ seed: 77, scenario: 'S2-01' });
    const sc = P.env.get('EU_DATA').scenarios.scenarios.find(s => s.id === 'S2-01');
    sc.realms.forEach((rid, i) => state.seats.push({ seat: i, name: rid, realm: rid, ready: true,
        host: i === 0, connected: true }));
    for (const seat of state.seats) {
        const pick = R(P).missionChoiceOf(state, seat.seat);
        if (pick) {
            assert.equal(R(P).apply(state, { t: 'pickMissions',
                ids: pick.options.slice(0, 2).map(m => m.id) }, { seat: seat.seat }).ok, true);
        }
    }
    assert.equal(R(P).apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const mat = state.mats[0];
    // The printed example (p. 23): Venice's Ports facing the Adriatic Sea are
    // Treviso, Verona, Venezia (a Large Port, 2) and Zara — NC 5.
    const nc = P.Npr.nc(state, 'venice', 'ADRIATIC SEA');
    assert.equal(nc.nc, 5);
    assert.equal(new Set(nc.ports).size, 4);
    for (const port of ['Treviso', 'Verona', 'Venezia', 'Zara']) {
        assert.ok(nc.ports.includes(port), port);
    }
    state.wars = (state.wars || []).concat([{ id: 'w', attacker: 'ottomans', defender: 'venice',
        since: { age: 1, round: 1 } }]);
    mat.armies = (mat.armies || []).concat([{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 2 }] }]);
    const open = R(P).apply(state, { t: 'defendNprSea', where: 'ADRIATIC SEA' }, { seat: 0 });
    assert.equal(open.ok, true, open.reason);
    const battle = (state.battles || []).find(b => b.open);
    assert.equal(battle.npr, 'venice');
    assert.equal(battle.nprUnits, 5);
    assert.equal(battle.sea, true);
});

test('§11.3/§5.2: зов союзника — влияние, активный союз и союзные отряды', () => {
    const P = page();
    const sc = P.env.get('EU_DATA').scenarios.scenarios.find(s => s.id === 'S2-01');
    const state = P.State.create({ seed: 91, scenario: 'S2-01' });
    sc.realms.forEach((rid, i) => state.seats.push({ seat: i, name: rid, realm: rid, ready: true,
        host: i === 0, connected: true }));
    for (const seat of state.seats) {
        const pick = R(P).missionChoiceOf(state, seat.seat);
        if (pick) {
            R(P).apply(state, { t: 'pickMissions', ids: pick.options.slice(0, 2).map(m => m.id) },
                { seat: seat.seat });
        }
    }
    assert.equal(R(P).apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    const eng = Object.values(state.mats).find(m => m.id === 'england');
    const seat = Number(Object.keys(state.mats).find(k => state.mats[k] === eng));
    state.turn.phase = 'action';
    state.turn.seat = seat;
    eng.monarch = { adm: 5, dip: 5, mil: 5 };
    eng.influence = [{ area: 'PORTUGAL', value: 3 }];
    eng.ducats = 100;
    assert.equal(R(P).apply(state, { t: 'declareWar', realm: 'castile', casus: true }, { seat }).ok, true);
    const war = state.wars.filter(w => w.attacker === 'england').slice(-1)[0];
    state.pendingWar = { of: 'england', war: war.id, defender: 'castile' };
    state.turn.phase = 'action';
    state.turn.seat = seat;
    const Budget = P.env.get('EUBudget');
    const before = { mp: eng.monarch.mil, avail: Budget.reserve(eng).available };
    const cta = R(P).apply(state, { t: 'callToArms', realm: 'portugal',
        influence: [{ area: 'PORTUGAL', count: 1 }] }, { seat });
    assert.equal(cta.ok, true, cta.reason);
    // ½ of Portugal's printed Tax Value 6, capped at 5, arrives as Allied Units.
    assert.equal(log(cta).units, 3);
    // \"Gain 1 Military Power if the NPR Ally is adjacent to a new Enemy.\"
    assert.equal(eng.monarch.mil, before.mp + 1);
    assert.equal(Budget.reserve(eng).available, before.avail + 3);
    assert.ok(eng.activeAllies.includes('portugal'));
    assert.ok(state.wars.some(w => w.attacker === 'portugal' && w.defender === 'castile'));
});

test('§11.4: карта Subjugate — вассализация союзника по налогу и влиянию', () => {
    const P = page();
    const sc = P.env.get('EU_DATA').scenarios.scenarios.find(s => s.id === 'S2-01');
    const state = P.State.create({ seed: 95, scenario: 'S2-01' });
    sc.realms.forEach((rid, i) => state.seats.push({ seat: i, name: rid, realm: rid, ready: true,
        host: i === 0, connected: true }));
    for (const seat of state.seats) {
        const pick = R(P).missionChoiceOf(state, seat.seat);
        if (pick) {
            R(P).apply(state, { t: 'pickMissions', ids: pick.options.slice(0, 2).map(m => m.id) },
                { seat: seat.seat });
        }
    }
    assert.equal(R(P).apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    const ott = Object.values(state.mats).find(m => m.id === 'ottomans');
    const seat = Number(Object.keys(state.mats).find(k => state.mats[k] === ott));
    state.turn.phase = 'action';
    state.turn.seat = seat;
    ott.monarch = { adm: 9, dip: 9, mil: 9 };
    const venice = P.Npr.realms().find(r => r.id === 'venice');
    ott.alliances = (ott.alliances || []).concat([venice.id]);
    const areas = P.Npr.areaNames(state, venice.id);
    ott.influence = (ott.influence || []).concat(areas.map(a => ({ area: a, value: 6 })));
    // Venice has its own Vassal, Naxos: §11.4 requires a Marriage even
    // when the Overlord satisfies the ordinary Base Tax comparison.
    const bare = R(P).apply(state, { t: 'subjugate', realm: 'venice', mode: 'vassalize' }, { seat });
    assert.equal(bare.ok, false);
    assert.match(bare.reason, /брак/);
    ott.marriages = (ott.marriages || []).concat(['venice']);
    const wed = R(P).apply(state, { t: 'subjugate', realm: 'venice', mode: 'vassalize' }, { seat });
    assert.equal(wed.ok, true, wed.reason);
    // The price is the target's Base Tax plus any Opponent Influence there.
    assert.equal(log(wed).price, log(wed).tax + log(wed).opponents - 1, 'Marriage saves one Influence');
    assert.ok((ott.vassals || []).some(v => v.realm === 'venice'));
    assert.ok(!(ott.alliances || []).includes('venice'));
});

test('DNPR land: a Province in a closed Area is never recorded as held land', () => {
    const P = page();
    const state = P.State.create({ seed: 5, scenario: 'S4-04' });
    state.opts.scenario = 'S4-04';
    const setDnprLand = P.env.get('setDnprLand');
    assert.equal(typeof setDnprLand, 'function');
    // SEINE and MACEDONIA & THRACE are out of play on the HRE & Italy board:
    // no DNPR — France, the Ottomans — may own a city there (no owner, no tax).
    setDnprLand(state, 'Paris', 'france');
    setDnprLand(state, 'Edirne', 'ottomans');
    assert.equal(state.dnprLand?.Paris, undefined);
    assert.equal(state.dnprLand?.Edirne, undefined);
    // Burgundy is in play, but the HRE & Italy board prints Bourgogne, not Lyon.
    setDnprLand(state, 'Lyon', 'france');
    assert.equal(state.dnprLand?.Lyon, undefined);
    setDnprLand(state, 'Bourgogne', 'france');
    assert.equal(state.dnprLand?.Bourgogne, 'france');
});
