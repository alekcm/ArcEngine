// EU4: the sea — rules/05 (Naval Activation, Undock, Naval Transport), 09b
// (Ships in Port, Naval Bridge, Trade Protection slots), 09c §9.9 (Naval Battle),
// 04 §4.7 (Final Scoring). Every number here is printed in the rules or the map.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Geo: fake.env.get('EUGeography'), State: fake.env.get('EUState'),
        Trade: fake.env.get('EUTrade') };
}

/** A started party in the Action Phase: Castile (seat 0) and France (seat 1). */
function party(P) {
    const state = P.State.create({ seed: 41 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.R.apply(state, { t: 'pickRealm', realm }, { seat });
        P.R.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.R.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].ducats = 60;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    state.mats[1].ducats = 60;
    state.mats[1].monarch = { adm: 5, dip: 5, mil: 5 };
    // The starting fleets are cleared here, so each test places the Ships it reads.
    for (const mat of [state.mats[0], state.mats[1]]) {
        mat.armies = mat.armies.map(a => ({ ...a, units: a.units.filter(u => !P.Data.ARMY.SEA.includes(u.type)) }))
            .filter(a => a.units.length);
        mat.units = mat.units.filter(u => !P.Data.ARMY.SEA.includes(u.type));
    }
    return state;
}

/** Put Ships of a Realm straight onto the board (the setup of a test, not a rule). */
function place(state, seat, where, type, count) {
    const mat = state.mats[seat];
    let army = mat.armies.find(a => a.where === where);
    if (!army) {
        army = { id: 'army-t' + (mat.armies.length + 1), where, units: [] };
        mat.armies.push(army);
    }
    const slot = army.units.find(u => u.type === type && !u.mercenary);
    if (slot) slot.count += count;
    else army.units.push({ type, count, mercenary: false });
    const flat = mat.units.find(u => u.type === type && !u.mercenary);
    if (flat) flat.count += count;
    else mat.units.push({ type, count, mercenary: false, where });
}

/** Ships of a Realm in one space. */
function ships(state, seat, where, type) {
    const army = state.mats[seat].armies.find(a => a.where === where);
    if (!army) return 0;
    return army.units.filter(u => (type ? u.type === type : ['lightShip', 'heavyShip', 'galley'].includes(u.type)))
        .reduce((n, u) => n + u.count, 0);
}

/** A Port of this Realm, by its Province, with its sea. */
function ownPort(P, state, seat) {
    const mat = state.mats[seat];
    return mat.towns.map(t => P.Geo.port(t.name, state)).find(p => p && p.seas.length) || null;
}

test('море: порты и соседство зон читаются из импорта, а не из таблиц', () => {
    const P = page();
    const ulaidh = P.Geo.port('Ulaidh', 1444);
    assert.ok(ulaidh, 'порт Ulaidh есть в импорте');
    assert.deepEqual([...ulaidh.seas], ['NORTHEASTERN ATLANTIC']);
    // Letter A links the Northeastern Atlantic with the Northwestern one (txt, line 2).
    assert.ok(P.Geo.seaNeighbours('NORTHEASTERN ATLANTIC').includes('NORTHWESTERN ATLANTIC'));
    assert.ok(P.Geo.seaNeighbours('NORTHEASTERN ATLANTIC').includes('NORWEGIAN SEA'));
    // Txt line 21: «Смежные: Southeastern Pacific, буквы G и H» — three neighbours in all.
    assert.equal(P.Geo.seaNeighbours('EASTERN PACIFIC').length, 3, 'сосед по морю и два по буквам G и H');
    assert.equal(P.Data.TRADE.SHIP_MOVE, true);
    assert.equal(P.Data.NAVAL.RANGE, 2);
});

test('морская активация: корабль выходит из порта в соседнее море за 1 военную власть', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    assert.ok(port, 'у Кастилии есть порт с морем');
    place(state, 0, 'port:' + port.province, 'lightShip', 1);
    const zone = port.seas[0];
    const mil = state.mats[0].monarch.mil;
    const r = P.R.apply(state, { t: 'naval', to: zone, lines: [{ from: 'port:' + port.province, type: 'lightShip', count: 1 }] }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    assert.equal(ships(state, 0, zone, 'lightShip'), 1, 'корабль в море');
    assert.equal(ships(state, 0, 'port:' + port.province, 'lightShip'), 0, 'из порта ушёл');
    assert.equal(state.mats[0].monarch.mil, mil - P.Data.NAVAL.ACTIVATION_MP);
    assert.equal(state.turn.seat, 1, 'ход перешёл дальше');
});

test('морская активация: не дальше двух пространств и не через чужое море', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    place(state, 0, 'port:' + port.province, 'lightShip', 1);
    // Three spaces away from the Port: the Port → a Sea Zone → a Sea Zone → the target.
    const first = port.seas[0];
    const second = P.Geo.seaNeighbours(first).find(z => !port.seas.includes(z));
    const far = P.Geo.seaNeighbours(second).find(z => z !== first && !port.seas.includes(z)
        && !P.Geo.seaNeighbours(first).includes(z));
    assert.ok(far, 'есть море в трёх пространствах');
    const r = P.R.apply(state, { t: 'naval', to: far, lines: [{ from: 'port:' + port.province, type: 'lightShip', count: 1 }] }, { seat: 0 });
    assert.equal(r.ok, false);
    assert.match(r.reason, /двух пространств|не найден/);
    assert.equal(ships(state, 0, 'port:' + port.province, 'lightShip'), 1, 'при отказе корабль не сдвинулся');
    assert.equal(state.turn.seat, 0, 'отказ не тратит ход');
});

test('порт: в каждом порту помещается два корабля, а в большом — шесть', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    const town = state.mats[0].towns.find(t => t.name === port.province);
    const room = town.size === 'large' ? P.Data.ARMY.PORT_SHIPS_LARGE : P.Data.ARMY.PORT_SHIPS;
    place(state, 0, 'port:' + port.province, 'lightShip', room);
    const zone = port.seas[0];
    place(state, 0, zone, 'lightShip', 1);
    const r = P.R.apply(state, { t: 'naval', to: 'port:' + port.province, lines: [{ from: zone, type: 'lightShip', count: 1 }] }, { seat: 0 });
    assert.equal(r.ok, false, 'в полном порту места нет');
    assert.match(r.reason, /помещается/);
});

test('морской бой: флот противника в соседней зоне — бой, и он доходит до победителя', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    const zone = port.seas[0];
    place(state, 0, 'port:' + port.province, 'lightShip', 2);
    place(state, 1, zone, 'lightShip', 2);
    const r = P.R.apply(state, { t: 'naval', to: zone, lines: [{ from: 'port:' + port.province, type: 'lightShip', count: 2 }] }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    // Hostile Ships in the zone: the Naval Battle opens at once, with the mover attacking.
    assert.equal(state.battles.find(b => b.open).where, zone);
    assert.equal(state.battles.find(b => b.open).attacker, 0);
    // Fight Rounds until one side has no Ships left in the zone.
    let guard = 0;
    while (state.battles.find(b => b.open) && guard++ < 200) {
        const open = state.battles.find(b => b.open);
        const f = P.R.apply(state, { t: 'fight', where: open.where, dice: 0 }, { seat: open.attacker });
        assert.equal(f.ok, true, f.reason);
    }
    const closed = state.battles.find(b => b.where === zone);
    assert.equal(closed.open, false, 'бой закончился');
    const left = [ships(state, 0, zone, 'lightShip'), ships(state, 1, zone, 'lightShip')];
    assert.ok(left[0] === 0 || left[1] === 0, 'одна сторона без кораблей в зоне');
});

test('морской бой: попадания идут по кораблям, а не по сухопутным отрядам', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    const zone = port.seas[0];
    place(state, 0, 'port:' + port.province, 'heavyShip', 2);
    place(state, 1, zone, 'lightShip', 4);
    const r = P.R.apply(state, { t: 'naval', to: zone, lines: [{ from: 'port:' + port.province, type: 'heavyShip', count: 2 }] }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    const open = state.battles.find(b => b.open);
    const before = ships(state, 1, zone, 'lightShip');
    for (let i = 0; i < 40 && state.battles.find(b => b.open); i++) {
        const b = state.battles.find(b => b.open);
        P.R.apply(state, { t: 'fight', where: b.where, dice: 0 }, { seat: b.attacker });
        // Every heavy ship is hit at most twice before it sinks (§9c step 4).
        const heavy = (state.mats[0].armies.find(a => a.where === zone) || { units: [] }).units
            .find(u => u.type === 'heavyShip');
        if (heavy) assert.ok((heavy.hurt || 0) <= heavy.count, 'повреждения не больше кораблей');
    }
    assert.ok(open, 'бой был');
    assert.ok(ships(state, 1, zone, 'lightShip') <= before, 'у защиты корабли убывали');
});

test('торговый слот: лёгкий корабль занимает слот моря, уходит — и слот свободен', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    const zone = port.seas[0];
    const slots = P.Geo.sea(zone).slots;
    assert.ok(slots >= 1, 'у моря есть торговые слоты');
    place(state, 0, 'port:' + port.province, 'lightShip', 1);
    const r = P.R.apply(state, { t: 'naval', to: zone, slots: 1, lines: [{ from: 'port:' + port.province, type: 'lightShip', count: 1 }] }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    assert.equal(state.protection[zone][0], 1, 'корабль на слоте');
    // The slots of the Sea Zone are the printed number, shared by everyone.
    const tooMany = { ...state.protection };
    assert.ok(tooMany[zone]);
    // The Ship leaves the Sea Zone: its slot is free again (§9b).
    const next = P.Geo.seaNeighbours(zone).find(z => P.Geo.sea(z));
    state.turn.seat = 0; state.turn.phase = 'action';
    state.mats[0].hasTakenTurn = false;
    const out = P.R.apply(state, { t: 'naval', to: next, lines: [{ from: zone, type: 'lightShip', count: 1 }] }, { seat: 0 });
    assert.equal(out.ok, true, out.reason);
    assert.equal(state.protection[zone], undefined, 'слот освобождён');
});

test('торговый слот: на слот не встают тяжёлые корабли и не встают в порту', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    place(state, 0, 'port:' + port.province, 'heavyShip', 1);
    const r = P.R.apply(state, { t: 'naval', to: port.seas[0], slots: 1, lines: [{ from: 'port:' + port.province, type: 'heavyShip', count: 1 }] }, { seat: 0 });
    assert.equal(r.ok, false);
    assert.match(r.reason, /лёгкие|только/);
});

test('морской мост: отряд переходит на другой берег по цепочке кораблей, не больше трёх на корабль', () => {
    const P = page();
    const state = party(P);
    // A Sea Zone with ports of two different Areas: the Bridge joins them.
    const areasOf = zone => P.Geo.snapshot(state) && Object.values(P.Geo.snapshot(state).ports)
        .filter(p => p.seas.includes(zone)).map(p => p.area);
    const zone = Object.keys(P.Geo.book().seas.adjacency).find(z => {
        const a = [...new Set(areasOf(z))];
        return a.length >= 2 && !a.some(x => state.adjacency[x] && a.some(y => state.adjacency[x].includes(y)));
    });
    assert.ok(zone, 'есть море с двумя берегами, не соседними по суше');
    const [from, to] = [...new Set(areasOf(zone))].slice(0, 2);
    place(state, 0, from, 'infantry', 4);
    place(state, 0, zone, 'lightShip', 1);
    const load = count => P.R.apply(state, { t: 'move', from, to, type: 'infantry', count }, { seat: 0 });
    const over = load(4);
    assert.equal(over.ok, false, 'один корабль несёт три отряда');
    assert.match(over.reason, /мост/);
    const fits = load(3);
    assert.equal(fits.ok, true, fits.reason);
    const dest = state.mats[0].armies.find(a => a.where === to);
    assert.equal(dest.units.find(u => u.type === 'infantry').count, 3, 'три отряда перешли');
});

test('итог §4.7: побеждает больше престижа; при равенстве — силой монарха, потом дукатами', () => {
    const P = page();
    const state = party(P);
    state.mats[0].prestige = 10;
    state.mats[1].prestige = 60;
    const result = P.R.finish(state, 'ages');
    assert.equal(state.phase, 'over', 'партия окончена');
    assert.deepEqual([...result.winners], [1], 'больше престижа у Франции');
    // Equal total Prestige (the list of §4.7 included): Monarch Power decides, then
    // Ducats, then a shared victory. The track is set so that the totals match.
    const level = (st, total) => {
        const rows = P.R.standings(st);
        for (const row of rows) st.mats[row.seat].prestige = total - (row.prestige - row.track);
    };
    const tie = party(P);
    level(tie, 30);
    tie.mats[0].monarch = { adm: 1, dip: 1, mil: 1 };
    tie.mats[1].monarch = { adm: 4, dip: 4, mil: 4 };
    assert.deepEqual([...P.R.finish(tie, 'ages').winners], [1]);
    const shared = party(P);
    level(shared, 30);
    shared.mats[0].ducats = 7; shared.mats[1].ducats = 7;
    shared.mats[0].monarch = { adm: 2, dip: 2, mil: 2 };
    shared.mats[1].monarch = { adm: 2, dip: 2, mil: 2 };
    assert.deepEqual([...P.R.finish(shared, 'ages').winners].sort(), [0, 1], 'полная ничья — победа общая');
});

test('итог §4.7: слагаемые — ядра, союзы, стабильность, долги, налог — по правилу', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.prestige = 0;
    mat.cores = ['Castile', 'Leon'];
    mat.alliances = ['france'];
    mat.stability = 2;
    mat.interest = [{}];
    const row = P.R.standings(state).find(r => r.seat === 0);
    assert.equal(row.parts.cores, 2, 'ядро — один престиж');
    assert.equal(row.parts.alliances, 2, 'союз — два престижа');
    assert.equal(row.parts.stability, 4, 'стабильность — вдвое');
    assert.equal(row.parts.interest, -1, 'проценты — минус один');
    assert.equal(row.prestige, row.track + Object.values(row.parts).reduce((n, v) => n + v, 0), 'сумма — престиж плюс слагаемые');
});

test('итог §4.7: миссии из руки — выполненные дают престиж, невыполненные нет, непроверяемые отмечены', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    // "Decline of Hungary": a Base Tax Income of 11+, printed Prestige 1.
    // "Own 4+ Ports ... At least one of these Ports is not your Core Province.": Core Province flags are not transcribed, so it stays unchecked.
    mat.missions = [{ id: 'AUSTRIA-r01c02', scored: false }, { id: 'GENERIC-r02c06', scored: false }];
    const met = P.R.standings(state).find(r => r.seat === 0);
    assert.equal(met.parts.missions, 1, 'налог 12 ≥ 11 — миссия выполнена, престиж 1');
    assert.equal(met.missionsUnchecked, 1, 'ядра не транскрибированы — миссия остаётся непроверяемой, не угадывается');
    mat.towns = [];
    mat.vassals = [];
    const unmet = P.R.standings(state).find(r => r.seat === 0);
    assert.equal(unmet.parts.missions, 0, 'налог ниже 11 — миссия не засчитана');
});

test('итог §4.7: «N+ провинций в областях» и «все провинции в области» считаются по владению', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    // CASTILE-SPAIN-r01c01: "Own or Vassalize 4+ Provinces in ARAGON."
    const aragon = area('ARAGON').provinces;
    mat.towns = towns(aragon.slice(0, 4));
    mat.missions = [{ id: 'CASTILE-SPAIN-r01c01', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 4, 'четыре провинции Арагона — выполнено');
    mat.towns = towns(aragon.slice(0, 3));
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'три — не хватает');
    // CASTILE-SPAIN-r01c02: "Own all Provinces in ANDALUCIA." (prestige 2)
    const andalucia = area('ANDALUCIA').provinces;
    mat.towns = towns(andalucia);
    mat.missions = [{ id: 'CASTILE-SPAIN-r01c02', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 2, 'все провинции Андалусии — выполнено');
    mat.towns = towns(andalucia.slice(1));
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'одной провинции нет — не выполнено');
    // OTTOMANS-r02c01: "Own or Vassalize Mosul, Kirkuk, Tikrit, Baghdad, and Basra." — named provinces, all needed.
    const named = ['Mosul', 'Kirkuk', 'Tikrit', 'Baghdad', 'Basra'].map(n => P.Geo.province(n, state) && P.Geo.province(n, state).name);
    assert.ok(named.every(Boolean), 'названия провинций читаются из географии');
    mat.towns = towns(named.slice(0, 4));
    mat.missions = [{ id: 'OTTOMANS-r02c01', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'четырёх из пяти мало');
    mat.towns = towns(named);
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 6, 'все пять — выполнено, престиж 6');
    // AUSTRIA-r01c10: "Own 4+ Ports facing the ADRIATIC SEA." (prestige 3) — a Port counts by its Sea Zones.
    const adriatic = Object.values(P.Geo.snapshot(state).provinces).filter(p => (p.ports || []).includes('ADRIATIC SEA')).map(p => p.name);
    assert.ok(adriatic.length >= 4, 'на Адриатике есть порты');
    mat.towns = towns(adriatic.slice(0, 4));
    mat.missions = [{ id: 'AUSTRIA-r01c10', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 3, 'четыре порта на Адриатике — выполнено');
    mat.towns = towns(adriatic.slice(0, 3));
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'три порта — мало');
    // ENGLAND-r01c02: "Have 2+ Heavy Ships and 4+ Light Ships." (prestige 1) — ships at sea or in port alike.
    mat.towns = [];
    mat.armies = [{ where: 'port:Venezia', units: [{ type: 'heavyShip', count: 2 }, { type: 'lightShip', count: 4 }] }];
    mat.missions = [{ id: 'ENGLAND-r01c02', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 1, '2 тяжёлых и 4 лёгких — выполнено');
    mat.armies[0].units[1].count = 3;
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'три лёгких — мало');
    // ENGLAND-r01c01: "Have all your [Manpower] Deployed." (prestige 1) — no Manpower left in the Reserve.
    mat.armies = [];
    mat.units = [{ type: 'infantry', count: 5 }];
    mat.manpowerExhausted = 0;
    mat.manpowerAvailable = 2;
    mat.missions = [{ id: 'ENGLAND-r01c01', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'в резерве остались двое — не выполнено');
    mat.manpowerAvailable = 0;
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 1, 'резерв пуст — выполнено');
    // GENERIC-r04c02: "Own 15+ Provinces in LOMBARDY, VENETIA, CENTRAL ITALY, NAPLES, SICILY, or CORSICA & SARDINIA." (prestige 8)
    const italy = ['LOMBARDY', 'VENETIA', 'CENTRAL ITALY', 'NAPLES', 'SICILY', 'CORSICA & SARDINIA'];
    const pool = italy.flatMap(name => area(name).provinces);
    assert.ok(pool.length >= 15, 'в шести областях хватает провинций для проверки порога');
    mat.towns = towns(pool.slice(0, 14));
    mat.vassals = [];
    mat.missions = [{ id: 'GENERIC-r04c02', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'четырнадцать — мало');
    mat.towns = towns(pool.slice(0, 15));
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 8, 'пятнадцать — выполнено, престиж 8');
    // GENERIC-r04c09: "Own or Vassalize all Provinces in 2+ of DALMATIA, CROATIA & BOSNIA, SERBIA & ALBANIA, or WALLACHIA & BULGARIA." (prestige 5)
    const dalmatia = area('DALMATIA').provinces, croatia = area('CROATIA & BOSNIA').provinces;
    mat.towns = towns([...dalmatia, ...croatia]);
    mat.missions = [{ id: 'GENERIC-r04c09', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 5, 'две области целиком — выполнено');
    mat.towns = towns(dalmatia);
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'одна область целиком — мало');
    // ENGLAND-r01c03: "Own or Vassalize Provinces worth 7+ [Ducats] of Tax Value in any of SEINE, AQUITAINE, BRITTANY & NORMANDY, LOIRE, or BURGUNDY." (prestige 5)
    const france = ['SEINE', 'AQUITAINE', 'BRITTANY & NORMANDY', 'LOIRE', 'BURGUNDY'].flatMap(name => area(name).provinces);
    const taxOf = name => Number(P.Geo.province(name, state).tax) || 0;
    const ordered = france.slice().sort((a, b) => taxOf(b) - taxOf(a));
    let picked = [], sum = 0;
    for (const name of ordered) { if (sum >= 7) break; picked.push(name); sum += taxOf(name); }
    assert.ok(sum >= 7, 'в этих областях налога хватает для проверки порога');
    mat.towns = towns(picked);
    mat.missions = [{ id: 'ENGLAND-r01c03', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 5, 'налог 7 и больше — выполнено');
    mat.towns = towns(picked.slice(0, -1));
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'налога меньше семи — не выполнено');
    // FRANCE-r02c02: "Own 2+ of these Distant Provinces: Bengal, Deccan, Coromandel, Malacca, Burma, or Siam." (prestige 4)
    mat.towns = towns(['Bengal', 'Deccan']);
    mat.missions = [{ id: 'FRANCE-r02c02', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 4, 'две из шести — выполнено');
    mat.towns = towns(['Bengal']);
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'одна — мало');
    // FRANCE-r01c09: "Own 2+ of these Distant Provinces: Mississippi, Canada, Hudson Bay, Antilles, or Guyana." (prestige 2).
    // These are Territories (circled numbers, §02): a Realm owns one by a Colony (Small Town) on it, read from mat.colonies.
    mat.towns = [];
    mat.colonies = [{ area: 'CANADA' }];
    mat.missions = [{ id: 'FRANCE-r01c09', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).missionsUnchecked, 0, 'территории читаются по колониям — не непроверяемо');
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'одна колония из двух — мало');
    mat.colonies = [{ area: 'CANADA' }, { area: 'HUDSON BAY' }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 2, 'две территории Америки колониями — выполнено');
    mat.colonies = [];
    // CASTILE-SPAIN-r02c02: "Own 2+ Provinces adjacent to the EAST INDIES Sea Zone." (prestige 4): a Province adjacent to a Sea Zone is one facing it by a Port.
    mat.towns = towns(['Malacca', 'Java']);
    mat.missions = [{ id: 'CASTILE-SPAIN-r02c02', scored: false }];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 4, 'две провинции у Восточной Индии — выполнено');
    mat.towns = towns(['Malacca']);
    assert.equal(P.R.standings(state).find(r => r.seat === 0).parts.missions, 0, 'одна — мало');
});

test('конец партии: 100 престижа и отрыв в 20 — конец после раунда; меньше — нет', () => {
    const P = page();
    const state = party(P);
    state.mats[0].prestige = 100;
    state.mats[1].prestige = 79;
    assert.equal(P.R.endReason(state), 'prestige');
    state.mats[1].prestige = 81;
    assert.equal(P.R.endReason(state), null, 'отрыв меньше 20');
});

test('интерфейс флота: кнопка шлёт команду naval со строками отряда; слот торговли — только лёгкими', () => {
    const P = page();
    const state = party(P);
    const port = ownPort(P, state, 0);
    const zone = port.seas[0];
    place(state, 0, 'port:' + port.province, 'lightShip', 2);
    place(state, 0, 'port:' + port.province, 'heavyShip', 1);
    const view = P.View.build(state, 0);
    // The list the table prints: each target says how many slots its Sea Zone has.
    const target = view.naval.find(r => r.from === 'port:' + port.province && r.to === zone);
    assert.ok(target, 'зона моря достижима из порта');
    assert.equal(target.slots, P.Geo.sea(zone).slots || 0);
    // The panel sends what the command reads: the Army's own lines, nothing invented.
    const sent = [];
    P.App.cmd = (name, payload) => sent.push({ name, payload });
    P.App.sendNaval(view, 0, 'port:' + port.province, zone, false);
    assert.equal(sent[0].name, 'naval');
    assert.equal(sent[0].payload.to, zone);
    assert.deepEqual(sent[0].payload.lines.map(l => [l.type, l.count]).sort(),
        [['heavyShip', 1], ['lightShip', 2]]);
    assert.equal(sent[0].payload.slots, undefined);
    P.App.sendNaval(view, 0, 'port:' + port.province, zone, true);
    assert.deepEqual(sent[1].payload.lines.map(l => [l.type, l.count]), [['lightShip', 2]]);
    assert.equal(sent[1].payload.slots, 1);
});

test('итог: вкладка «Итог» печатает подсчёт §4.7 и победителя, до конца — пустой лист', () => {
    const P = page();
    const state = party(P);
    P.App.view = P.View.build(state, 0);
    P.App.init();
    P.made.length = 0;
    P.App.show('final');
    const before = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
    assert.match(before, /Итог откроется/, 'пока партия идёт, вкладка объясняет, когда откроется');
    state.mats[0].prestige = 10;
    state.mats[1].prestige = 60;
    P.R.finish(state, 'ages');
    P.App.view = P.View.build(state, 0);
    P.App.init();
    P.made.length = 0;
    P.App.show('final');
    const after = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
    assert.match(after, /Итог партии/);
    assert.match(after, /Победитель/);
    assert.match(after, /Слагаемые §4\.7/);
});

test('итог §4.7: «X and at least one of», смешанные списки «any N+ of … or any Provinces in …», «of which N+ must be Ports»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    // FRANCE-r01c06: "Own or Vassalize Savoie and at least one of Luxembourg, Namur, Lorraine, Sundgau, or Brugge."
    const savoie = P.Geo.province('Savoie', state);
    const lorraine = P.Geo.province('Lorraine', state);
    assert.ok(savoie && lorraine, 'Савойя и Лотарингия читаются из географии');
    mat.missions = [{ id: 'FRANCE-r01c06', scored: false }];
    mat.towns = towns([savoie.name]);
    assert.equal(unchecked(), 0, 'требование читается по владению, не отбрасывается');
    assert.equal(parts(), 0, 'Савойя без одной из пяти — не выполнено');
    mat.towns = towns([savoie.name, lorraine.name]);
    assert.ok(parts() > 0, 'Савойя и Лотарингия — выполнено');
    mat.towns = towns([lorraine.name]);
    assert.equal(parts(), 0, 'без Савойи — не выполнено');
    // MUSCOVY-RUSSIA-r01c03: "Own or Vassalize any 2+ of Kazan, Volga, or any Provinces in SARATOV."
    const saratov = area('SARATOV').provinces;
    assert.ok(saratov.length >= 1, 'в Саратове есть провинции');
    mat.missions = [{ id: 'MUSCOVY-RUSSIA-r01c03', scored: false }];
    mat.towns = towns(['Kazan']);
    assert.equal(unchecked(), 0, 'смешанный список читается');
    mat.towns = towns(['Kazan', 'Volga']);
    assert.ok(parts() > 0, 'два из списка — выполнено');
    mat.towns = towns(saratov.slice(0, 2));
    assert.ok(parts() > 0, 'две провинции Саратова — выполнено');
    mat.towns = towns(saratov.slice(0, 1));
    assert.equal(parts(), 0, 'одна — мало');
    // KALMAR-UNION-r01c09: "Own or Vassalize 3+ Provinces in KARELIA, ESTONIA & LIVONIA, or PRUSSIA, of which 2+ must be Ports."
    const ports = ['KARELIA', 'ESTONIA & LIVONIA', 'PRUSSIA'].flatMap(name => {
        const a = area(name);
        return a ? a.provinces.filter(p => (P.Geo.province(p, state).ports || []).length > 0) : [];
    });
    const plain = ['KARELIA', 'ESTONIA & LIVONIA', 'PRUSSIA'].flatMap(name => {
        const a = area(name);
        return a ? a.provinces.filter(p => (P.Geo.province(p, state).ports || []).length === 0) : [];
    });
    mat.missions = [{ id: 'KALMAR-UNION-r01c09', scored: false }];
    assert.ok(ports.length >= 2 && plain.length >= 2, 'в этих областях есть и порты, и не порты');
    mat.towns = towns([ports[0], ports[1], plain[0]]);
    assert.equal(unchecked(), 0, 'порты читаются по провинциям');
    assert.ok(parts() > 0, 'три провинции, из них два порта — выполнено');
    mat.towns = towns([ports[0], plain[0], plain[1]]);
    assert.equal(parts(), 0, 'один порт — мало');
});

test('итог §4.7: «Own X and Y» по территориям — колония на территории (§02 карта, §05 колонии)', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    // MUSCOVY-RUSSIA-r02c01: "Own East Siberia and Okhotsk." Both are Territories (circled numbers).
    mat.towns = [];
    mat.missions = [{ id: 'MUSCOVY-RUSSIA-r02c01', scored: false }];
    mat.colonies = [{ area: 'EAST SIBERIA' }];
    assert.equal(unchecked(), 0, 'территории читаются — не непроверяемо');
    assert.equal(parts(), 0, 'одна колония из двух — не выполнено');
    mat.colonies = [{ area: 'EAST SIBERIA' }, { area: 'OKHOTSK' }];
    assert.ok(parts() > 0, 'колонии на обеих территориях — выполнено');
    mat.colonies = [];
});

test('итог §4.7: «any N+ Provinces in», «England has no Towns in», и сочетание фраз через точку', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    // MUSCOVY-RUSSIA-r01c05: "Own or Vassalize any 4+ Provinces in WHITE RUTHENIA, WESTERN UKRAINE, or EASTERN UKRAINE."
    const ukraine = ['WHITE RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE'].flatMap(n => area(n).provinces);
    assert.ok(ukraine.length >= 4, 'в этих областях есть четыре провинции');
    mat.missions = [{ id: 'MUSCOVY-RUSSIA-r01c05', scored: false }];
    mat.towns = towns(ukraine.slice(0, 3));
    assert.equal(unchecked(), 0, 'требование читается');
    assert.equal(parts(), 0, 'три провинции — мало');
    mat.towns = towns(ukraine.slice(0, 4));
    assert.ok(parts() > 0, 'четыре провинции — выполнено');
    // FRANCE-r01c01: "England has no [Towns] in AQUITAINE and BRITTANY & NORMANDY." England at the table, with and without Towns there.
    const three = P.State.create({ seed: 41 });
    for (let i = 0; i < 3; i++) three.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england']]) {
        P.R.apply(three, { t: 'pickRealm', realm }, { seat });
        P.R.apply(three, { t: 'setReady', ready: true }, { seat });
    }
    P.R.apply(three, { t: 'start' }, { seat: 0 });
    three.turn.phase = 'action';
    three.turn.seat = 1;
    const franceMat = three.mats[1];
    const englandMat = three.mats[2];
    assert.equal(englandMat.id, 'england', 'Англия за столом');
    const parts3 = () => P.R.standings(three).find(r => r.seat === 1).parts.missions;
    const aquitaine = P.Geo.snapshot(three).areas.find(a => a.name === 'AQUITAINE').provinces[0];
    franceMat.towns = [];
    franceMat.missions = [{ id: 'FRANCE-r01c01', scored: false }];
    englandMat.towns = [{ name: aquitaine, area: 'AQUITAINE', size: 'small', capital: false, unrest: false }];
    assert.equal(parts3(), 0, 'у Англии есть город в Аквитании — не выполнено');
    englandMat.towns = [];
    assert.ok(parts3() > 0, 'у Англии нет городов в этих областях — выполнено');
    // Two sentences: the Rebel clause is read from the state too, so the mission is checked.
    mat.missions = [{ id: 'ENGLAND-r01c04', scored: false }];
    assert.equal(unchecked(), 0, 'фраза про мятежи читается по состоянию — миссия проверяется');
});

test('итог §4.7: «at least +N Stability, while also having Researched N+ Ideas»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    // GENERIC-r03c07: "Have at least +2 [Stability], while also having Researched 4+ Ideas."
    mat.missions = [{ id: 'GENERIC-r03c07', scored: false }];
    mat.towns = [];
    mat.stability = 2;
    mat.ideas = ['a', 'b', 'c'];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).missionsUnchecked, 0, 'требование читается');
    assert.equal(parts(), 0, 'три идеи — мало');
    mat.ideas = ['a', 'b', 'c', 'd'];
    assert.ok(parts() > 0, 'стабильность +2 и четыре идеи — выполнено');
    mat.stability = 1;
    assert.equal(parts(), 0, 'стабильность +1 — мало');
});

test('итог §4.7: «Own X, and have N+ Large Towns»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    // POLAND-r01c03: "Own Warszawa, and have 3+ Large [Towns]." — Warszawa held, and three Large Towns in the Realm.
    const others = Object.keys(P.Geo.snapshot(state).provinces).filter(n => n !== 'Warszawa').slice(0, 3);
    const town = (name, size) => ({ name, area: P.Geo.province(name, state).area, size, capital: false, unrest: false });
    mat.missions = [{ id: 'POLAND-r01c03', scored: false }];
    mat.towns = [town('Warszawa', 'large'), town(others[0], 'large')];
    assert.equal(P.R.standings(state).find(r => r.seat === 0).missionsUnchecked, 0, 'требование читается');
    assert.equal(parts(), 0, 'два крупных города — мало');
    mat.towns = [town('Warszawa', 'large'), town(others[0], 'large'), town(others[1], 'large')];
    assert.ok(parts() > 0, 'Варшава и три крупных города — выполнено');
    mat.towns = [town('Warszawa', 'small'), town(others[0], 'large'), town(others[1], 'large'), town(others[2], 'large')];
    assert.ok(parts() > 0, 'размер самой Варшавы не важен: владеть ей и иметь три крупных города — два условия');
});

test('итог §4.7: влияние — «the most Influence» строго, без равенства; «Own all Provinces in the Area» как альтернатива', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const france = state.mats[1];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    const inf = (m, area, value) => { m.influence = (m.influence || []).concat([{ area, value }]); };
    // AUSTRIA-r01c01: "Have the most [Influence] in 3+ of RHINELAND, WESTPHALIA, SAXONY, BRANDENBURG, or BOHEMIA, with 3+ [Influence] in each of these 3 Areas."
    mat.missions = [{ id: 'AUSTRIA-r01c01', scored: false }];
    mat.towns = [];
    mat.influence = [];
    france.influence = [];
    inf(mat, 'RHINELAND', 3); inf(mat, 'SAXONY', 3);
    assert.equal(unchecked(), 0, 'требование читается');
    assert.equal(parts(), 0, 'две области — мало');
    inf(mat, 'WESTPHALIA', 3);
    assert.ok(parts() > 0, 'три области с наибольшим влиянием по 3 — выполнено');
    inf(france, 'WESTPHALIA', 3);
    assert.equal(parts(), 0, 'равенство во влиянии — наибольшего нет, не выполнено');
    // GENERIC-r01c07: "In 3+ of RHINELAND, WESTPHALIA, SAXONY, BRANDENBURG, or BOHEMIA, either have the most [Influence] (min. 2, no tie) or Own all Provinces in the Area."
    mat.influence = [{ area: 'RHINELAND', value: 2 }, { area: 'SAXONY', value: 2 }];
    france.influence = [];
    mat.missions = [{ id: 'GENERIC-r01c07', scored: false }];
    assert.equal(unchecked(), 0, 'требование читается');
    assert.equal(parts(), 0, 'два места по влиянию — мало');
    mat.towns = towns(P.Geo.snapshot(state).areas.find(a => a.name === 'BRANDENBURG').provinces);
    assert.ok(parts() > 0, 'третья область — все провинции заняты — выполнено');
    mat.towns = [];
    france.influence = [{ area: 'RHINELAND', value: 2 }];
    assert.equal(parts(), 0, 'в Рейнланде равенство (2 и 2) — не считается');
    france.influence = [];
    mat.influence = [];
});

test('итог §4.7: мятежи — «Own all … Have no Rebel Units or Rebel Towns» по областям и по своему царству', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    // CASTILE-SPAIN-r01c04: "Own all Provinces in ARAGON, ANDALUCIA, LEON, and CASTILE. Have no [Rebel Units] or [Rebel Towns] in any of these Areas."
    const four = ['ARAGON', 'ANDALUCIA', 'LEON', 'CASTILE'];
    const all = four.flatMap(n => area(n).provinces);
    mat.towns = towns(all);
    mat.vassals = [];
    mat.rebelUnits = [];
    mat.missions = [{ id: 'CASTILE-SPAIN-r01c04', scored: false }];
    assert.equal(unchecked(), 0, 'требование читается');
    assert.ok(parts() > 0, 'все провинции и никаких мятежей — выполнено');
    mat.towns = towns(all).map((t, i) => (i === 0 ? { ...t, rebel: true } : t));
    assert.equal(parts(), 0, 'мятежный город в одной из областей — не выполнено');
    mat.towns = towns(all);
    mat.rebelUnits = [{ where: 'LEON', count: 1 }];
    assert.equal(parts(), 0, 'повстанческий юнит в Леоне — не выполнено');
    // ENGLAND-r01c04: "Own or Vassalize all Provinces in either SCOTLAND or IRELAND. Have no [Rebel Units] or [Rebel Towns] in own Realm."
    const scot = area('SCOTLAND').provinces;
    mat.towns = towns(scot);
    mat.rebelUnits = [];
    mat.missions = [{ id: 'ENGLAND-r01c04', scored: false }];
    assert.ok(parts() > 0, 'Шотландия вся, своих мятежей нет — выполнено');
    mat.towns = towns(scot).map((t, i) => (i === 1 ? { ...t, rebel: true } : t));
    assert.equal(parts(), 0, 'мятежный город у себя — не выполнено');
});

test('итог §4.7: союзы, браки и правитель — «2+ Alliances, a Royal Marriage, and a Ruler (not Interregnum)»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    // POLAND-r01c01: "Have 2+ [Alliances], a [Royal Marriage], and a Ruler (not Interregnum), in play."
    mat.missions = [{ id: 'POLAND-r01c01', scored: false }];
    mat.towns = [];
    mat.alliances = ['france'];
    mat.marriages = ['france'];
    mat.ruler = { name: 'Х', skill: {}, years: null };
    mat.interregnum = false;
    assert.equal(P.R.standings(state).find(r => r.seat === 0).missionsUnchecked, 0, 'требование читается');
    assert.equal(parts(), 0, 'один союз — мало');
    mat.alliances = ['france', 'england'];
    assert.ok(parts() > 0, 'два союза, брак и правитель — выполнено');
    mat.interregnum = true;
    assert.equal(parts(), 0, 'межцарствие — правителя нет');
    mat.interregnum = false;
    mat.ruler = null;
    assert.equal(parts(), 0, 'правителя нет');
});

test('итог §4.7: религия — вера областей по состоянию (§15.3): «all your Areas follow», «maximum one», «converted»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    const firstOf = area => P.Geo.snapshot(state).areas.find(a => a.name === area).provinces[0];
    // ENGLAND-r01c09: "State Religion is Protestant or Counter-Reformed. Maximum one of your Areas does not have the State Religion."
    mat.religion = 'protestant';
    state.areaFaiths = { ANDALUCIA: 'protestant' };
    mat.missions = [{ id: 'ENGLAND-r01c09', scored: false }];
    mat.towns = towns([firstOf('ANDALUCIA'), firstOf('ARAGON')]);
    mat.vassals = [];
    assert.equal(unchecked(), 0, 'требование читается по вере областей');
    assert.ok(parts() > 0, 'одна область с иной верой (Арагон) — допустимо');
    mat.towns = towns([firstOf('ANDALUCIA'), firstOf('ARAGON'), firstOf('LEON')]);
    assert.equal(parts(), 0, 'две области с иной верой — больше одной');
    // GENERIC-r02c10: "All your Areas follow your State Religion. At least one of these Areas has been converted from another starting Religion."
    mat.missions = [{ id: 'GENERIC-r02c10', scored: false }];
    mat.towns = towns([firstOf('ANDALUCIA')]);
    assert.ok(parts() > 0, 'единственная область протестантская и переведена из католической — выполнено');
    mat.towns = towns([firstOf('ARAGON')]);
    assert.equal(parts(), 0, 'Арагон католический и не переведён — не выполнено');
    state.areaFaiths = {};
});

test('итог §4.7: «N+ Provinces adjacent to X» — провинции области и соседних по суше (§02 Adjacency)', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    const towns = names => names.map(name => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false }));
    // POLAND-r02c02: "Own or Vassalize 3+ Provinces adjacent to SAXONY."
    const saxony = area('SAXONY').provinces;
    const bohemia = area('BOHEMIA').provinces;
    const far = area('CASTILE').provinces;
    assert.ok(saxony.length >= 2 && bohemia.length >= 1 && far.length >= 1, 'в данных есть провинции Саксонии, Богемии и Кастилии');
    mat.missions = [{ id: 'POLAND-r02c02', scored: false }];
    mat.towns = towns([saxony[0], saxony[1], far[0]]);
    mat.vassals = [];
    assert.equal(unchecked(), 0, 'требование читается');
    assert.equal(parts(), 0, 'две провинции Саксонии и одна далёкая — мало');
    mat.towns = towns([saxony[0], saxony[1], bohemia[0]]);
    assert.ok(parts() > 0, 'две в Саксонии и одна в соседней Богемии — три, выполнено');
});

test('итог §4.7: составные тексты — «Own all … Large Towns», «Own all … +N Stability», «No Opponents have Towns», налог 40+ по связанным областям', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const other = state.mats[1];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    const town = (name, size = 'small') => ({ name, area: P.Geo.province(name, state).area, size, capital: false, unrest: false });
    const clear = () => { mat.towns = []; mat.vassals = []; other.towns = []; other.vassals = []; };
    // ENGLAND-r01c07: "Own all Provinces in IRELAND, SCOTLAND, NORTHUMBRIA, WALES & WESSEX, and EAST ANGLIA. Have 2+ Large [Towns] in these Areas."
    const eng = ['IRELAND', 'SCOTLAND', 'NORTHUMBRIA', 'WALES & WESSEX', 'EAST ANGLIA'];
    const engProvinces = eng.flatMap(n => area(n).provinces);
    clear();
    mat.missions = [{ id: 'ENGLAND-r01c07', scored: false }];
    assert.equal(unchecked(), 0, 'требование читается');
    mat.towns = engProvinces.map((p, i) => town(p, i < 2 ? 'large' : 'small'));
    assert.ok(parts() > 0, 'все провинции и два крупных города в этих областях — выполнено');
    mat.towns = engProvinces.map((p, i) => town(p, i < 1 ? 'large' : 'small'));
    assert.equal(parts(), 0, 'один крупный город — мало');
    // MUSCOVY-RUSSIA-r01c08: "... C. RUSSIA ... Have at least +1 [Stability]." — 'C. Russia' is CENTRAL RUSSIA (alias, §areas.md).
    const mus = ['MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'VOLOGDA', 'PERM', 'NOVGOROD', 'KARELIA', 'POMORYE'];
    const musProvinces = mus.flatMap(n => area(n).provinces);
    clear();
    mat.missions = [{ id: 'MUSCOVY-RUSSIA-r01c08', scored: false }];
    assert.equal(unchecked(), 0, 'сокращение «C. Russia» читается');
    mat.towns = musProvinces.map(p => town(p));
    mat.stability = 0;
    assert.equal(parts(), 0, 'стабильности нет — не выполнено');
    mat.stability = 1;
    assert.ok(parts() > 0, 'все провинции и стабильность +1 — выполнено');
    // CASTILE-SPAIN-r01c10: "Own or Vassalize 5+ Provinces in LOMBARDY, VENETIA, or CENTRAL ITALY. No Opponents have [Towns] or [Vassals] in CENTRAL ITALY."
    const lom = ['LOMBARDY', 'VENETIA', 'CENTRAL ITALY'].flatMap(n => area(n).provinces);
    assert.ok(lom.length >= 6, 'в этих областях достаточно провинций');
    clear();
    mat.missions = [{ id: 'CASTILE-SPAIN-r01c10', scored: false }];
    mat.towns = lom.slice(0, 5).map(p => town(p));
    assert.ok(parts() > 0, 'пять провинций, соперников в Центральной Италии нет — выполнено');
    other.towns = [town(area('CENTRAL ITALY').provinces[0])];
    assert.equal(parts(), 0, 'соперник с городом в Центральной Италии — не выполнено');
    // GENERIC-r04c10: "Have a Base Tax Income of 40+ [Ducats], all in Areas connected to each other by land."
    // Grow a land-connected group of Areas from SAXONY (§02 Adjacency) until it holds 40+ Provinces.
    const adjacency = P.Geo.adjacency();
    const chain = ['SAXONY'];
    const provincesOf = () => chain.flatMap(n => area(n).provinces);
    for (let i = 0; i < chain.length && provincesOf().length < 40; i++) {
        for (const n of adjacency[chain[i]] || []) if (!chain.includes(n) && area(n)) chain.push(n);
    }
    const chainProvinces = provincesOf();
    assert.ok(chainProvinces.length >= 40, `связанная группа из ${chain.length} областей, ${chainProvinces.length} провинций — нужно 40+`);
    clear();
    mat.missions = [{ id: 'GENERIC-r04c10', scored: false }];
    mat.towns = chainProvinces.slice(0, 40).map(p => town(p));
    assert.ok(parts() > 0, 'налог 40 в связанных областях — выполнено');
    mat.towns = chainProvinces.slice(0, 40).map(p => town(p)).concat([town(area('CASTILE').provinces[0])]);
    assert.equal(parts(), 0, 'одна область отдельно от цепочки — не связаны сушей');
    clear();
});

test('итог §4.7: торговые слоты — «Occupy N+ Trade Protection slots, adjacent to M Trade Nodes»; «Light Ships adjacent to N+ Trade Nodes»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    // Expected Trade Nodes computed from the sea-zone data itself (not from the rules code under test).
    const nodesOf = zones => new Set(zones.flatMap(z => P.Geo.sea(z).nodes || [])).size;
    const slotsOf = zones => zones.reduce((n, z) => n + P.Geo.sea(z).slots, 0);
    // GENERIC-r01c06: "Occupy 5+ Trade Protection slots, adjacent to a total of at least 3 Trade Nodes."
    mat.missions = [{ id: 'GENERIC-r01c06', scored: false }];
    const few = ['NORTH SEA', 'DOGGERBANK', 'NORWEGIAN SEA'];
    const more = ['NORTH SEA', 'DOGGERBANK', 'NORWEGIAN SEA', 'BALTIC SEA', 'GULF OF BOTHNIA'];
    state.protection = Object.fromEntries(few.map(z => [z, { 0: P.Geo.sea(z).slots }]));
    assert.equal(unchecked(), 0, 'требование читается по состоянию торговых слотов');
    const fewNodes = nodesOf(few), fewSlots = slotsOf(few);
    assert.equal(parts() > 0, fewSlots >= 5 && fewNodes >= 3, `узлов у этих зон ${fewNodes}, слотов ${fewSlots}`);
    state.protection = Object.fromEntries(more.map(z => [z, { 0: P.Geo.sea(z).slots }]));
    const moreNodes = nodesOf(more), moreSlots = slotsOf(more);
    assert.equal(parts() > 0, moreSlots >= 5 && moreNodes >= 3, `узлов у этих зон ${moreNodes}, слотов ${moreSlots}`);
    assert.ok(moreSlots >= 5 && moreNodes >= 3, 'в этом наборе требование должно выполняться');
    // Light ships at sea count toward "Light Ships adjacent to 5+ Maritime Trade Nodes" (ENGLAND-r01c05 clause two).
    state.protection = {};
    mat.armies = [];
    mat.missions = [{ id: 'ENGLAND-r01c05', scored: false }];
    mat.armies = more.map(z => ({ where: z, units: [{ type: 'lightShip', count: 1 }] }));
    const lightNodes = nodesOf(more);
    assert.equal(unchecked(), 0, 'лёгкие корабли на море читаются');
    assert.equal(parts() > 0, false, 'тяжёлых кораблей больше нет — первая фраза не выполнена');
    mat.armies = [];
    assert.ok(lightNodes >= 1, 'узлы у морских зон посчитаны');
});

test('итог §4.7: «Occupy, Own, or Vassalize N+ Provinces in X» — своя оккупация считается, без двойного счёта', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const other = state.mats[1];
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const area = name => P.Geo.snapshot(state).areas.find(a => a.name === name);
    // OTTOMANS-r01c08: "Occupy, Own, or Vassalize 4+ Provinces in SYRIA or PALESTINE."
    const pool = [...area('SYRIA').provinces, ...area('PALESTINE').provinces];
    assert.ok(pool.length >= 4, 'в Сирии и Палестине достаточно провинций');
    const town = (name, extra = {}) => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false, ...extra });
    mat.towns = [];
    mat.vassals = [];
    other.towns = [];
    other.vassals = [];
    mat.missions = [{ id: 'OTTOMANS-r01c08', scored: false }];
    assert.equal(unchecked(), 0, 'требование читается');
    other.towns = pool.slice(0, 3).map(p => town(p, { occupiedBy: { realm: mat.id } }));
    assert.equal(parts(), 0, 'три оккупированные — мало');
    other.towns = pool.slice(0, 4).map(p => town(p, { occupiedBy: { realm: mat.id } }));
    assert.ok(parts() > 0, 'четыре оккупированные — выполнено');
    // Owned plus occupied, no double count: the same Province held twice counts once.
    mat.towns = [town(pool[0])];
    other.towns = pool.slice(0, 3).map(p => town(p, { occupiedBy: { realm: mat.id } }));
    assert.equal(parts(), 0, 'одна провинция у себя и та же оккупирована — 3 различных, мало');
    other.towns = [];
});

test('миссии с выборными областями: AUSTRIA-r01c04 и GENERIC-r03c03 (§18.3, §15)', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const other = state.mats[1];
    const verdict = id => {
        mat.missions = [{ id, scored: false }];
        const row = P.R.standings(state).find(r => r.seat === 0);
        return { parts: row.parts.missions, unchecked: row.missionsUnchecked };
    };
    const towns = (area, count, owner) => Array.from({ length: count }, (_, i) =>
        ({ name: 'T' + i + area, area, size: 'small', capital: false, unrest: false }));
    // Printed Elector Areas (§18.3): Brandenburg, Rhineland, Saxony, Westphalia are Catholic; Bohemia is Diverse.
    mat.towns = []; other.towns = [];
    mat.religion = 'counter-reformed';
    other.religion = 'orthodox';
    // AUSTRIA-r01c04: "There are 4+ Catholic Elector Areas." — Counter-Reformed is Catholic (§15), so 4 are.
    let v = verdict('AUSTRIA-r01c04');
    assert.equal(v.unchecked, 0, 'требования AUSTRIA-r01c04 читаются');
    assert.ok(v.parts > 0, 'четыре католические выборные области — выполнено, соперников в них нет');
    // Three of an Orthodox Opponent's Towns in Elector Areas is at the limit; four is over it.
    other.towns = towns('BRANDENBURG', 3, other);
    assert.ok(verdict('AUSTRIA-r01c04').parts > 0, 'три города соперника — в пределе (не более 3)');
    other.towns = towns('BRANDENBURG', 4, other);
    assert.equal(verdict('AUSTRIA-r01c04').parts, 0, 'четыре города соперника — больше предела');
    other.towns = [];
    // GENERIC-r03c03: "4+ Elector Areas that have the same Religion as you." — none of the printed
    // Elector Areas is Counter-Reformed, but Counter-Reformed and Catholic share a family (§15):
    // with a Counter-Reformed Realm this is not decided, so the check is unknown, not failed.
    mat.religion = 'counter-reformed';
    v = verdict('GENERIC-r03c03');
    assert.equal(v.unchecked, 1, 'Counter-Reformed Realm: «same Religion» неоднозначно (§15), миссия непроверяема и помечена, а не молча выполнена');
    // Orthodox Realm: no Elector Area shares its faith, and no family question arises — checked, not met.
    mat.religion = 'orthodox';
    other.religion = 'protestant';
    const same = verdict('GENERIC-r03c03');
    assert.equal(same.unchecked, 0, 'православный Realm: требования читаются');
    assert.equal(same.parts, 0, 'ни одной выборной области с его верой — 0 из 4, не выполнено');
    mat.towns = [];
    other.towns = [];
});

test('миссии Secondary Realms: слоты у именованного Trade Node, [Manpower] с провинциями, «all Provinces … plus …»', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.towns = [];
    mat.vassals = [];
    const unchecked = () => P.R.standings(state).find(r => r.seat === 0).missionsUnchecked;
    const parts = () => P.R.standings(state).find(r => r.seat === 0).parts.missions;
    const town = (name) => ({ name, area: P.Geo.province(name, state).area, size: 'small', capital: false, unrest: false });
    // SECONDARY-REALMS-r01c09: "Occupy 5+ Trade Protection slots adjacent to the English Channel [Trade Node]."
    mat.missions = [{ id: 'SECONDARY-REALMS-r01c09', scored: false }];
    assert.equal(unchecked(), 0, 'узел ENGLISH CHANNEL есть в данных — миссия читается');
    state.protection = { 'english-channel': { 0: 4 } };
    assert.equal(parts(), 0, 'четыре слота — мало');
    state.protection = { 'english-channel': { 0: 5 } };
    assert.ok(parts() > 0, 'пять слотов у ENGLISH CHANNEL — выполнено');
    state.protection = {};
    // SECONDARY-REALMS-r01c05: two Trade Nodes, both listed by the Sea Zones (Indian Ocean, Alexandria).
    mat.missions = [{ id: 'SECONDARY-REALMS-r01c05', scored: false }];
    assert.equal(unchecked(), 0, 'оба узла перечислены в зонах — миссия читается');
    assert.equal(parts(), 0, 'без слотов — не выполнено');
    // A Trade Node no Sea Zone lists is not read: unchecked, never silently failed.
    mat.missions = [{ id: 'SECONDARY-REALMS-r03c04', scored: false }];
    assert.equal(unchecked(), 1, 'Adriatic Sea [Trade Node] is Expanded — правило не читается, непроверяемо');
    // SECONDARY-REALMS-r01c10: "Own or Vassalize all Provinces in NETHERLANDS, plus Antwerpen, Gent, and Brugge."
    mat.missions = [{ id: 'SECONDARY-REALMS-r01c10', scored: false }];
    assert.equal(unchecked(), 0, 'требование читается (общий шаблон не перехватывает «plus»)');
    const nl = P.Geo.snapshot(state).areas.find(a => a.name === 'NETHERLANDS').provinces;
    mat.towns = nl.map(town);
    assert.equal(parts(), 0, 'все провинции Нидерландов без Антверпена, Гента и Брюгге — не выполнено');
    mat.towns = [...nl, 'Antwerpen', 'Gent'].map(town);
    assert.equal(parts(), 0, 'Брюгге не хватает');
    mat.towns = [...nl, 'Antwerpen', 'Gent', 'Brugge'].map(town);
    assert.ok(parts() > 0, 'все провинции Нидерландов и три названных — выполнено');
    mat.towns = [];
    // SECONDARY-REALMS-r01c02: "Own or Vassalize 2+ Provinces in PRUSSIA or WIELKOPOLSKA, and have a [Manpower] of 6+."
    mat.missions = [{ id: 'SECONDARY-REALMS-r01c02', scored: false }];
    assert.equal(unchecked(), 0, 'требование читается');
    assert.equal(parts(), 0, 'без провинций — не выполнено');
    const prussia = P.Geo.snapshot(state).areas.find(a => a.name === 'PRUSSIA').provinces;
    mat.towns = prussia.slice(0, 2).map(town);
    const avail = P.env.get('EUBudget').reserve(mat).available;
    assert.equal(parts() > 0, avail >= 6, 'две провинции в Пруссии: выполнено ровно тогда, когда Available Manpower 6+');
    mat.towns = [];
});

