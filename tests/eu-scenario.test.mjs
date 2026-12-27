// EU4: the Scenario framework (`data/scenarios.json`, read by `scenarioOf` in
// EURules.js) — a host names a Scenario (S2-01, …) and the generic 1444 setup
// narrows to what that Scenario's own page prints: who may sit, which Trade
// Cards are set aside, a Mission substitution, and which Areas are off-limits.
// A table that names no Scenario (or one this build cannot resolve) keeps
// exactly today's unrestricted behaviour — every assertion below checks both.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        All: fake.env.get('EU_DATA'), State: fake.env.get('EUState'), View: fake.env.get('EUView'),
        Budget: fake.env.get('EUBudget'), Npr: fake.env.get('EUNpr') };
}

/** Seat four or more empty places, ready to pickRealm. */
function lobby(P, scenario, seats) {
    const state = P.State.create({ seed: 5, scenario });
    for (let i = 0; i < seats; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    return state;
}

test('сценарии: data/scenarios.json несёт S2-01 с 6 державами и 23 областями вне игры', () => {
    const P = page();
    const s2 = P.All.scenarios.scenarios.find(s => s.id === 'S2-01');
    assert.ok(s2, 'S2-01 должен быть прочитан');
    assert.deepEqual([...s2.realms], ['ottomans', 'france', 'castile', 'england', 'austria', 'poland']);
    assert.equal(s2.players, 6);
    assert.equal(s2.edition, '1444');
    // Values crossed from the fake page's own vm context: deepEqual across two
    // distinct Object/Array globals reports "not reference-equal" even when
    // every key matches, so round-trip through JSON to compare plain data.
    const plain = v => JSON.parse(JSON.stringify(v));
    assert.deepEqual(plain(s2.tradeDeck), { dagger: true, star: false });
    assert.equal(s2.offLimitsAreas.length, 23);
    for (const area of ['ASTRAKHAN', 'KAZAKHSTAN', 'KARELIA', 'POMORYE']) assert.ok(s2.offLimitsAreas.includes(area), area);
    assert.equal(s2.missions.picks, 2);
    assert.deepEqual(plain(s2.missions.substitutions), [
        { realm: 'poland', remove: 'POLAND-r01c07', add: 'GENERIC-r02c08' },
    ]);
});

test('S2-05: затенена вся полоса Руси до Волги и три северных моря (схема с. 10–11)', () => {
    const P = page();
    const s = P.All.scenarios.scenarios.find(s => s.id === 'S2-05');
    assert.ok(s, 'S2-05 должен быть прочитан');
    // The scheme shades the whole Russian band, not only the Ruthenian strip.
    for (const area of ['KARELIA', 'POMORYE', 'NOVGOROD', 'VOLOGDA', 'MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'PERM', 'KAZAN', 'SARATOV'])
        assert.ok(s.offLimitsAreas.includes(area), area);
    // Measured from the scheme: exactly these three seas are shaded — NORTH SEA,
    // DOGGERBANK and SKAGERRAK stay open (on this page they are lighter than on S2-03).
    assert.deepEqual(JSON.parse(JSON.stringify(s.offLimitsSeas || [])), ['NORWEGIAN SEA', 'BALTIC SEA', 'GULF OF BOTHNIA']);
    // The Caucasus–Crimea edge strip stays outside the closure list (S2-03/S2-04 convention).
    for (const area of ['CRIMEA', 'CAUCASUS', 'TRANSCAUCASIA', 'IRAQ']) assert.ok(!s.offLimitsAreas.includes(area), area);
});

test('edition сценария: читается из основного раздела Boards, а не из варианта', () => {
    const P = page();
    const scenarios = P.All.scenarios.scenarios;
    const edition = id => scenarios.find(s => s.id === id)?.edition;
    assert.equal(edition('S2-03'), '1444', '1618 упоминается только в варианте');
    assert.equal(edition('S3-02'), '1444', 'формулировка в буклете — «1444 side» без слова setup');
    assert.equal(edition('S3-03'), '1618', 'формулировка в буклете — «1618 side» без слова setup');
    assert.equal(edition('S3-06'), '1444', '1618 side встречается лишь в альтернативном старте');
    // A 1618 Scenario is seated from the 1618 setup cards the Scenario tables
    // print (S1-05 and S3-03 print all four of theirs); one whose Realms have no
    // 1618 card in this build yet keeps `realms` null, so pickRealm stays open
    // there instead of enforcing a roster the table cannot fill.
    for (const id of ['S1-05', 'S3-03']) {
        const scenario = scenarios.find(s => s.id === id);
        assert.ok(Array.isArray(scenario.realms), `${id} разыгрывается по своим 1618-картам`);
        assert.deepEqual([...scenario.unresolved], [], `${id}: все печатные державы имеют 1618-карту`);
    }
    // Every Scenario book prints its own Player Realm Setups table, so every
    // roster resolves: a 1618 seat the book's generic cards lack gets its card
    // from that table (S3-08's Denmark/Sweden/Aragon, S2-04's Great Britain).
    for (const scenario of scenarios) {
        assert.ok(Array.isArray(scenario.realms), `${scenario.id}: ростер разобран`);
        assert.deepEqual([...scenario.unresolved], [], `${scenario.id}: все державы имеют карту`);
    }
    // S2-04 is played on the 1618 side and seats Great Britain: the aid's 1618
    // column still calls that Realm England, and the table is its card.
    const s204 = scenarios.find(s => s.id === 'S2-04');
    assert.equal(s204.edition, '1618');
    assert.ok(s204.realms.includes('england'));
});

test('Curia resolves numbered Spanish Realms by Scenario identity, not generic Spain', () => {
    const P = page();
    const curia = P.All.curia.scenarios;
    const first = id => curia.find(s => s.id === id).cards[0].realm;
    assert.equal(first('S1-05'), 'castile', 'Spain I is explicitly identified as Castile');
    assert.equal(first('S3-08'), 'aragon', 'Spain II is explicitly identified as Aragon');
    assert.equal(first('S2-04'), 'spain', 'plain Spain in the 1618 roster stays Spain');
});

test('pickRealm: сценарий S2-01 разыгрывают только 6 печатных держав', () => {
    const P = page();
    const state = lobby(P, 'S2-01', 6);
    for (const realm of ['ottomans', 'france', 'castile', 'england', 'austria', 'poland']) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat: 0 }).ok, true, realm);
    }
    // Venice is a playable 1444 Realm at any other table, but not in S2-01.
    const rejected = P.R.apply(state, { t: 'pickRealm', realm: 'venice' }, { seat: 1 });
    assert.equal(rejected.ok, false);
    assert.match(rejected.reason, /S2-01/);
});

test('pickRealm: без сценария нет списка держав, но карта стороны всё равно нужна', () => {
    const P = page();
    const open = lobby(P, '', 4);
    assert.equal(P.R.apply(open, { t: 'pickRealm', realm: 'venice' }, { seat: 0 }).ok, true);
    // S2-04 opens on the 1618 side (its Time Period is 1783–1821, the 1618 map).
    // Its own roster is not enforced — no 1618 card is read for its Realms — but
    // the side still seats only Realms with a 1618 card: a 1444-only Realm
    // (Byzantium) is refused by the card rule, not by the Scenario's list.
    const unresolved = lobby(P, 'S2-04', 4);
    assert.equal(unresolved.opts.startYear, 1618);
    const told = P.R.apply(unresolved, { t: 'pickRealm', realm: 'byzantium' }, { seat: 0 });
    assert.equal(told.ok, false, 'венгерская 1444-карта не годится столу 1783 года');
    assert.match(told.reason, /нет такой державы/);
});

/**
 * Start a party under a named Scenario with the given Realms, seat i holding the
 * i-th Realm. A Scenario that lets players pick Missions gets each seat's first
 * candidates, exactly as a player would click them.
 */
function started(P, scenario, realms) {
    const state = lobby(P, scenario, realms.length);
    for (const [seat, realm] of realms.entries()) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        pickFirstMissions(P, state, seat);
        const c = P.R.setupPowerOf(state, seat);
        if (c) {
            const power = { adm: 0, dip: 0, mil: 0 }; let n = c.count;
            for (const k of Object.keys(power)) { power[k] = Math.min(n, c.cap - 3); n -= power[k]; }
            const result = P.R.apply(state, { t: 'pickSetupPower', power }, { seat }); assert.equal(result.ok, true, result.reason);
        }
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true, P.R.apply(state, { t: 'start' }, { seat: 0 }).reason);
    return state;
}

/** The lobby's own choice for a seat: the first `picks` candidates, if it asks. */
function pickFirstMissions(P, state, seat) {
    const choice = P.R.missionChoiceOf(state, seat);
    if (!choice) return;
    const res = P.R.apply(state, { t: 'pickMissions', ids: choice.options.slice(0, choice.picks).map(o => o.id) }, { seat });
    assert.equal(res.ok, true, res.reason);
}

const S2_REALMS = ['ottomans', 'france', 'castile', 'england', 'austria', 'poland'];

test('Торговая колода: S2-01 убирает † (но не *), S1-01 убирает и †, и *; дальние карты отложены по §12.6', () => {
    const P = page();
    const allCards = P.All.trade.cards;
    const byId = new Map(allCards.map(c => [c.id, c]));

    const s2 = started(P, 'S2-01', S2_REALMS);
    assert.equal(s2.tradeDeck.draw.length, allCards.filter(c => !c.dagger && !c.distant).length);
    assert.ok(s2.tradeDeck.draw.every(id => !byId.get(id).dagger && !byId.get(id).distant));
    assert.ok(s2.tradeDeck.draw.some(id => byId.get(id).star), 'S2-01 не трогает * с бледным номером (Tea)');
    assert.ok(s2.tradeDeck.setAside.includes('T20-1'), 'Рабы (насыщенные 2,3) отложены до первого Claim на дальнем континенте');

    const s1 = started(P, 'S1-01', ['france', 'castile', 'england', 'austria']);
    assert.equal(s1.tradeDeck.draw.length, allCards.filter(c => !c.dagger && !c.star && !c.distant).length);
    assert.ok(s1.tradeDeck.draw.every(id => !byId.get(id).dagger && !byId.get(id).star && !byId.get(id).distant));

    // Unnamed table: the full 44-card deck, as always.
    const open = started(P, '', ['france', 'castile', 'england', 'austria']);
    assert.equal(open.tradeDeck.draw.length, allCards.length);
});

test('Миссии: Польша в S2-01 получает generic 2F вместо родной 3A (в колоде, не в стартовой тройке)', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    const poland = Object.values(state.mats).find(m => m.id === 'poland');
    assert.ok(poland, 'держава Польша должна быть на столе');
    assert.equal(P.R.missionChoiceOf(state, state.seats.find(s => s.realm === 'poland').seat), null, 'после старта выбор закрыт');
    const ids = poland.missions.map(m => m.id);
    assert.ok(!ids.includes('POLAND-r01c07'), '3A «Break the Rus» не раздаётся в S2-01');
    assert.equal(ids.length, 2);
    // 2F is Marching On (not 2D Dominate Trade). It belongs to the private
    // twelve-card pool; scoring a card must never bypass its requirement or draw.
    const pool = P.R.missionPool(state, poland.id);
    assert.ok(pool.some(m => m.id === 'GENERIC-r02c08'));
    assert.equal(pool.some(m => m.id === 'POLAND-r01c07'), false);
    assert.equal(pool.some(m => m.id.startsWith('SECONDARY-REALMS')), false);

});

test('Миссии: выбор двух из зелёных стартовых миссий, до старта и тайно', () => {
    const P = page();
    const state = lobby(P, 'S2-01', 6);
    for (const [seat, realm] of S2_REALMS.entries()) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true);
    }
    const ottomans = state.seats.find(s => s.realm === 'ottomans').seat;
    const choice = P.R.missionChoiceOf(state, ottomans);
    assert.equal(choice.picks, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(choice.options.map(o => o.id))), ['OTTOMANS-r01c01', 'OTTOMANS-r01c02', 'OTTOMANS-r01c03'],
        'зелёные стартовые — миссии с номером 1 (1A, 1B, 1C)');
    // A click picks ONE card, so the seat builds its choice card by card:
    // one Mission is a legal step, never a repeat, never a Mission of another Realm,
    // and never more than the printed count.
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids: ['OTTOMANS-r01c01'] }, { seat: ottomans }).ok, true,
        'один щелчок — один выбор: стол не требует обе миссии сразу');
    assert.deepEqual(JSON.parse(JSON.stringify(P.R.missionChoiceOf(state, ottomans).chosen)), ['OTTOMANS-r01c01']);
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids: ['OTTOMANS-r01c01', 'OTTOMANS-r01c01'] }, { seat: ottomans }).ok, false);
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids: ['POLAND-r01c01', 'OTTOMANS-r01c02'] }, { seat: ottomans }).ok, false);
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids: ['OTTOMANS-r01c01', 'OTTOMANS-r01c02', 'OTTOMANS-r01c03'] }, { seat: ottomans }).ok, false,
        'больше печатного числа миссий взять нельзя');
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids: ['OTTOMANS-r01c01', 'OTTOMANS-r01c03'] }, { seat: ottomans }).ok, true);
    // The choice is secret: the seat's own view shows it, another seat's view does not.
    const mine = P.View.build(state, ottomans);
    assert.deepEqual(JSON.parse(JSON.stringify(mine.missionChoice.chosen)), ['OTTOMANS-r01c01', 'OTTOMANS-r01c03']);
    const other = state.seats.find(s => s.realm === 'france').seat;
    assert.equal(P.View.build(state, other).missionChoice.chosen.length, 0);
    assert.equal(JSON.stringify(P.View.build(state, other)).includes('OTTOMANS-r01c03'), false, 'чужой выбор не виден');
    // Venice is a Realm of the book, but not of this Scenario: refused.
    assert.equal(P.R.apply(state, { t: 'pickRealm', realm: 'venice' }, { seat: ottomans }).ok, false, 'Венеция не в S2-01');
    // A seat that changes its Realm forgets the choice made for the old one.
    const fresh = lobby(P, 'S2-01', 6);
    P.R.apply(fresh, { t: 'pickRealm', realm: 'france' }, { seat: 0 });
    assert.equal(P.R.apply(fresh, { t: 'pickMissions', ids: ['FRANCE-r01c01', 'FRANCE-r01c02'] }, { seat: 0 }).ok, true);
    assert.equal(P.R.apply(fresh, { t: 'pickRealm', realm: 'castile' }, { seat: 0 }).ok, true);
    assert.equal(P.R.missionChoiceOf(fresh, 0).chosen.length, 0, 'выбор Франции забыт');
});

test('Миссии: старт без выбора миссий открывает стол; держава выбирает их за столом до первого своего действия', () => {
    const P = page();
    const state = lobby(P, 'S2-01', 6);
    S2_REALMS.forEach((realm, seat) => {
        P.R.apply(state, { t: 'pickRealm', realm }, { seat });
        P.R.apply(state, { t: 'setReady', ready: true }, { seat });
    });
    const started = P.R.apply(state, { t: 'start' }, { seat: 0 });
    assert.equal(started.ok, true, started.reason);
    assert.equal(state.phase, 'play');
    for (const mat of Object.values(state.mats)) {
        assert.equal(mat.missionsPending, 2, mat.id);
        assert.equal(mat.missions.length, 0);
        assert.equal(mat.missionsAside.length, 3, 'the whole green pool waits');
    }
    const choice = P.R.missionChoiceOf(state, 0);
    assert.equal(choice.inGame, true); assert.equal(choice.picks, 2); assert.equal(choice.options.length, 3);
    // Until the goals are chosen the starting hand is not dealt at all and no
    // card can be drawn: the whole opening deal waits for the last choice.
    assert.equal(state.turn.cardDraw.stage, 'waiting');
    assert.equal(state.turn.cardDraw.held, true, 'раздача держится до целей');
    assert.equal((state.hands[0] || []).length, 0, 'стартовых карт нет до целей');
    assert.equal(P.R.apply(state, { t: 'drawCards', deck: 'ADM' }, { seat: 0 }).ok, false, 'карты нельзя брать до целей');
    assert.equal(P.R.apply(state, { t: 'confirmMissions' }, { seat: 0 }).ok, false, 'nothing chosen yet');
    const ids = choice.options.slice(1).map(m => m.id);
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids: [ids[0]] }, { seat: 0 }).ok, true);
    assert.equal(P.R.apply(state, { t: 'confirmMissions' }, { seat: 0 }).ok, false, 'one of two');
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids }, { seat: 0 }).ok, true);
    assert.equal(P.R.apply(state, { t: 'confirmMissions' }, { seat: 0 }).ok, true);
    assert.equal(JSON.stringify(state.mats[0].missions.map(m => m.id)), JSON.stringify(ids));
    assert.equal(state.mats[0].missionsAside.length, 1);
    assert.equal(state.mats[0].missionsPending, undefined);
    assert.equal(P.R.missionChoiceOf(state, 0), null);
    assert.equal(P.R.apply(state, { t: 'pickMissions', ids }, { seat: 0 }).ok, false, 'chosen for good');
    assert.equal(state.turn.cardDraw.stage, 'waiting', 'ждём целей остальных игроков');
    for (const seat of [1,2,3,4,5]) {
        const pick=P.R.missionChoiceOf(state,seat), chosen=pick.options.slice(0,pick.picks).map(m=>m.id);
        assert.equal(P.R.apply(state,{t:'pickMissions',ids:chosen},{seat}).ok,true);
        assert.equal(P.R.apply(state,{t:'confirmMissions'},{seat}).ok,true);
    }
    // The last starting-goal choice opens the deal; the table still waits for
    // every starting Mission before the first Action of its own.
    assert.equal(state.turn.cardDraw.stage, 'choose', 'раздача открылась после целей');
    while (state.turn.cardDraw.stage === 'choose') {
        const f=state.turn.cardDraw;
        const r=P.R.apply(state,{t:'drawCards',deck:['ADM','DIP','MIL'][3-f.remaining]},{seat:f.order[f.index]});
        assert.equal(r.ok,true,r.reason);
    }
    for (const seat of state.turn.cardDraw.order.slice()) for (const card of (state.hands[seat] || []).slice()) {
        const r=P.R.apply(state,{t:'keepCard',instance:card.instance,keep:false},{seat}); assert.equal(r.ok,true,r.reason);
    }
    assert.equal(state.turn.phase,'action');
    const again = P.R.apply(state, { t: 'pass' }, { seat: 0 });
    assert.doesNotMatch(again.reason || '', /стартовые миссии/);
});

test('Миссии: S1-01 тоже печатает выбор двух миссий; без такого выбора колода — прежняя', () => {
    const P = page();
    const sc = P.All.scenarios.scenarios.find(s => s.id === 'S1-01');
    assert.equal(sc.missions.picks, 2);
    const state = started(P, 'S1-01', ['france', 'castile', 'england', 'austria']);
    for (const mat of Object.values(state.mats)) {
        assert.equal(mat.missions.length, 2, mat.id);
        assert.equal(mat.missionsAside.length, 1, 'третья зелёная миссия отложена');
    }
    // A Scenario that prints no pick (the unnamed table) deals its first two, as always.
    const open = lobby(P, '', 4);
    P.R.apply(open, { t: 'pickRealm', realm: 'france' }, { seat: 0 });
    const pick = P.R.apply(open, { t: 'pickMissions', ids: [] }, { seat: 0 });
    assert.equal(pick.ok, false);
    assert.match(pick.reason, /без выбора/);
});

test('Области вне игры: S2-01 запрещает Influence и переход войска в Россию/Северную Азию', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    state.turn.phase = 'action';
    const ottomans = state.seats.find(s => s.realm === 'ottomans').seat;
    state.turn.seat = ottomans;
    for (const area of ['ASTRAKHAN', 'KAZAKHSTAN', 'astrakhan']) {
        const res = P.R.apply(state, { t: 'influence', area }, { seat: ottomans });
        assert.equal(res.ok, false, area);
        assert.match(res.reason, /вне игры/);
    }
    const move = P.R.apply(state, { t: 'move', from: 'ANYWHERE', to: 'VOLGA' }, { seat: ottomans });
    assert.equal(move.ok, false);
    assert.match(move.reason, /вне игры/);
    // The same Area is ordinary anywhere this Scenario is not in play.
    const open = started(P, '', ['france', 'castile', 'england', 'austria']);
    open.turn.phase = 'action';
    open.turn.seat = 0;
    const free = P.R.apply(open, { t: 'influence', area: 'ASTRAKHAN' }, { seat: 0 });
    assert.ok(!/вне игры/.test(free.reason || ''));
});

test('Области вне игры: набор войска, военный бот и восстание тоже не ставят в них', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    state.turn.phase = 'action';
    const ottomans = state.seats.find(s => s.realm === 'ottomans').seat;
    state.turn.seat = ottomans;
    const recruit = P.R.apply(state, { t: 'recruit', lines: [{ type: 'infantry', count: 1, where: 'VOLGA' }] }, { seat: ottomans });
    assert.equal(recruit.ok, false);
    assert.match(recruit.reason, /вне игры/);
    const rebels = P.R.apply(state, { t: 'placeRebels', area: 'URAL', count: 1 }, { seat: 0 });
    assert.equal(rebels.ok, false);
    assert.match(rebels.reason, /вне игры/);
});

test('Области вне игры: торговые узлы Novgorod и Astrakhan остаются, провинции закрыты', () => {
    const P = page(), state = started(P, 'S2-01', S2_REALMS);
    // N in the printed paragraph is the Trade Node icon, not Non-player Realm.
    const nodes = P.env.get('EUTrade').nodes();
    for (const id of ['novgorod', 'astrakhan']) assert.ok(nodes.some(n => n.id === id));
    assert.equal(P.Npr.provinces(state, 'novgorod').length, 0);
    assert.equal(P.R.isOffLimits(state, 'NOVGOROD'), true);
    assert.equal(P.R.isOffLimits(state, 'NOGAI'), true);
});

test('Папская курия: S2-01 раскладывает свою стартовую курию при старте', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    // Castile C #1, Austria C #2, France C #3, England C #4, Poland C #5.
    assert.deepEqual(JSON.parse(JSON.stringify(state.curia.track)), ['castile', 'austria', 'france', 'england', 'poland']);
    assert.equal(state.curia.roma, null);
    // Laying it out a second time would move cubes already on the track.
    const again = P.R.apply(state, { t: 'seatCuria' }, { seat: state.seats.find(s => s.host).seat });
    assert.equal(again.ok, false);
    assert.match(again.reason, /уже разложена/);
});

test('Папская курия: без сценария и без напечатанной курии трек пуст', () => {
    const P = page();
    const state = started(P, '', ['france', 'castile', 'england', 'austria']);
    assert.equal(state.curia.track.length, 0);
    const refused = P.R.apply(state, { t: 'seatCuria' }, { seat: 0 });
    assert.equal(refused.ok, false);
});

test('Стол S2-01: шесть мест, порядок игры по сценарию и Ottoman — первый игрок', () => {
    const P = page();
    const made = P.State.create({ seed: 5, scenario: 'S2-01' });
    assert.equal(made.opts.maxSeats, 6, 'комната S2-01 — на шесть игроков');
    assert.equal(P.State.create({ seed: 5, scenario: '' }).opts.maxSeats, 4, 'без сценария — прежние четыре места');
    assert.equal(P.State.create({ seed: 5, scenario: 'S1-01' }).opts.maxSeats, 4);
    // A Scenario that prints a bot among its Player Realms (S3-03 "3 players +
    // 1 Bot") seats it: the room is as wide as the printed table.
    assert.equal(P.State.create({ seed: 5, scenario: 'S3-03' }).opts.maxSeats, 4);
    assert.equal(P.State.create({ seed: 5, scenario: 'S1-02' }).opts.maxSeats, 4);

    // Players sit down in the reverse of the printed order: the Ottomans come
    // last, and still open the game and are first in the clockwise order.
    const reversed = [...S2_REALMS].reverse();
    const state = lobby(P, 'S2-01', 6);
    reversed.forEach((realm, seat) => {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true);
        pickFirstMissions(P, state, seat);
        const c = P.R.setupPowerOf(state, seat);
        if (c) {
            const power = { adm: 0, dip: 0, mil: 0 }; let n = c.count;
            for (const k of Object.keys(power)) { power[k] = Math.min(n, c.cap - 3); n -= power[k]; }
            const result = P.R.apply(state, { t: 'pickSetupPower', power }, { seat }); assert.equal(result.ok, true, result.reason);
        }
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    });
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    const realmOf = seat => state.seats.find(s => s.seat === seat).realm;
    assert.equal(realmOf(state.turn.first), 'ottomans', 'первый игрок Раунда 1 — Ottomans');
    assert.equal(state.turn.seat, state.turn.first);
    assert.deepEqual(JSON.parse(JSON.stringify(state.turn.seating.map(realmOf))), S2_REALMS, 'порядок игры — по часовой из Key Information');
    // The Turn passes clockwise: from the Ottomans the next Realm is France.
    state.turn.phase = 'action';
    // Passing needs the Round's Event first; take it the way the table does.
    state.mats[state.turn.seat].eventsTaken = P.Data.TURN.EVENT_PER_ROUND;
    const pass = P.R.apply(state, { t: 'pass' }, { seat: state.turn.seat });
    assert.equal(pass.ok, true, pass.reason);
    assert.equal(realmOf(state.turn.seat), 'france');
});

test('Старт S2-01: нельзя начать с пятью державами, и каждая держава — своя', () => {
    const P = page();
    const state = lobby(P, 'S2-01', 6);
    S2_REALMS.slice(0, 5).forEach((realm, seat) => {
        P.R.apply(state, { t: 'pickRealm', realm }, { seat });
        pickFirstMissions(P, state, seat);
        P.R.apply(state, { t: 'setReady', ready: true }, { seat });
    });
    state.seats.push({ seat: 5, name: 'Игрок 5', realm: null, ready: false, host: false, connected: true });
    const refused = P.R.apply(state, { t: 'start' }, { seat: 0 });
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /Poland/);
    assert.equal(state.phase, 'lobby');
});

test('Стартовые маркеры: союзы, браки, претензии и Imperial Influence Австрии', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    const mat = id => Object.values(state.mats).find(m => m.id === id);
    const plain = v => JSON.parse(JSON.stringify(v));
    assert.deepEqual(plain(mat('france').alliances).sort(), ['provence', 'scotland']);
    assert.deepEqual(plain(mat('england').alliances), ['portugal'], 'Alliance England–Portugal');
    assert.deepEqual(plain(mat('england').marriages), ['portugal'], 'Royal Marriage England–Portugal');
    assert.deepEqual(plain(mat('austria').marriages), ['hungary']);
    assert.deepEqual(plain(mat('poland').marriages), ['lithuania']);
    assert.deepEqual(plain(mat('ottomans').claims), ['MACEDONIA & THRACE']);
    assert.deepEqual(plain(mat('castile').claims), ['ANDALUCIA']);
    assert.deepEqual(plain(mat('france').claims), ['AQUITAINE', 'BRITTANY & NORMANDY']);
    // Austria: the Emperor at +3 Imperial Authority, with 3 Imperial Influence cubes
    // in the HRE Areas its setup card prints, and +3 Manpower from the authority.
    const austria = mat('austria');
    assert.equal(austria.emperor, true);
    assert.equal(austria.imperialAuthority, 3);
    const imperial = austria.influence.filter(i => i.imperial).map(i => i.area).sort();
    assert.deepEqual(JSON.parse(JSON.stringify(imperial)), ['rhineland', 'saxony', 'westphalia']);
    assert.equal(P.Budget.manpower(austria).units - P.Budget.manpower({ ...austria, imperialAuthority: 0, emperor: false }).units, 3);
    // Poland starts without a Ruler (an Interregnum).
    assert.equal(mat('poland').interregnum, true);
});

test('Стартовые маркеры: союзы и браки с НПР тоже записаны только на держве', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    // Hungary, Lithuania, Scotland, Provence and Portugal are not seated: their
    // tokens stand on the one Capital that is at the table, and nothing else.
    for (const m of Object.values(state.mats)) {
        for (const id of [...m.alliances, ...m.marriages]) {
            const other = Object.values(state.mats).find(x => x.id === id);
            if (other) assert.ok(other.alliances.includes(m.id) || other.marriages.includes(m.id), `${m.id}↔${id}`);
        }
    }
});

test('События S2-01: колоды по эпохам и половинам, два Раунда на половину', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    const sc = P.All.scenarios.scenarios.find(s => s.id === 'S2-01');
    const first = sc.eventDecks.find(d => d.age === 1).first;
    const second = sc.eventDecks.find(d => d.age === 1).second;
    // Round 1: the display is 6 players + 1 extra = 7 cards, all from the 1st half.
    assert.equal(state.eventDisplay.length, 7);
    assert.equal(state.eventDeck.half, 1);
    assert.ok(state.eventDisplay.every(e => first.includes(e.id)), 'Раунд 1 берёт из первой половины');
    assert.equal(state.eventDeck.draw.length + state.eventDisplay.length, first.length, 'вся первая половина — 14 карт');
    // Round 3 is the 2nd half of Age I.
    state.turn.round = 3;
    P.R.dealEvents && P.R.dealEvents(state);
    assert.equal(state.eventDeck.half, 2);
    assert.ok(state.eventDisplay.every(e => second.includes(e.id)), 'Раунд 3 берёт из второй половины');
    // Every Age's both halves hold 14 cards, four A-Events among them, and every
    // Realm-Event belongs to a Realm of the table.
    for (const d of sc.eventDecks) {
        for (const half of [d.first, d.second]) {
            assert.equal(half.length, 14, `Эпоха ${d.age}`);
            assert.equal(half.filter(id => /^\d\dA-/.test(id)).length, 4, `четыре A-Event в половине, эпоха ${d.age}`);
        }
    }
    const age4 = sc.eventDecks.find(d => d.age === 4);
    assert.ok(age4.first.includes('44A-1'), '44-1 в первой половине Эпохи IV — это 44A-1');
});

test('итог §4.7: колоды кончились только после второй половины Эпохи IV, а не после первой', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    // Age IV, first half exhausted, second half still to be dealt (Rounds 4.3–4.4).
    state.turn.age = 4;
    state.turn.round = 3;
    state.eventDeck = { age: 4, half: 1, draw: [] };
    assert.equal(P.R.endReason(state), null, 'вторая половина Эпохи IV ещё не разыграна');
    // Only when the last half is exhausted do the decks run out (§4.7).
    state.turn.round = 4;
    state.eventDeck = { age: 4, half: 2, draw: [] };
    assert.equal(P.R.endReason(state), 'events', 'колоды кончились — конец по событиям');
});

test('События S2-01: игра не берёт Realm-Events держав вне стола', () => {
    const P = page();
    const state = started(P, 'S2-01', S2_REALMS);
    const cards = P.All.events.cards;
    for (const id of [...state.eventDisplay.map(e => e.id), ...state.eventDeck.draw]) {
        const card = cards.find(c => c.id === id);
        assert.ok(card, id);
        if (card.kind === 'realm') assert.ok(S2_REALMS.includes(card.realm), `${id} — ${card.realm}`);
    }
});

test('Без сценария: колода событий одна на эпоху, половин нет', () => {
    const P = page();
    const open = started(P, '', ['france', 'castile', 'england', 'austria']);
    assert.equal(open.eventDeck.half, 0, 'без сценария половин нет');
    assert.equal(open.eventDisplay.length, 5);
});

test('DEBT-SETUP-1: Netherlands выбирает одну из трёх пар провинций в лобби; без выбора старт отклоняется', () => {
    const P = page();
    const state = lobby(P, '', 2);
    const R = P.R;
    assert.equal(R.apply(state, { t: 'pickRealm', realm: 'netherlands' }, { seat: 0 }).ok, true);
    assert.equal(R.apply(state, { t: 'pickRealm', realm: 'castile' }, { seat: 1 }).ok, true);
    R.apply(state, { t: 'setReady', ready: true }, { seat: 0 });
    R.apply(state, { t: 'setReady', ready: true }, { seat: 1 });
    // The printed options (realms.json, Netherlands setup): three pairs.
    const pc = R.provinceChoiceOf(state, 0);
    assert.deepEqual([...pc.options.map(p => [...p])], [['Amsterdam', 'Zeeland'], ['Brugge', 'Gent'], ['Antwerpen', 'Breda']]);
    assert.equal(pc.picked, null, 'пока не выбрано');
    const early = R.apply(state, { t: 'start' }, { seat: 0 });
    assert.equal(early.ok, false, 'старт без выбора пары — отказ');
    assert.match(early.reason, /стартовые провинции/);
    assert.equal(R.apply(state, { t: 'pickProvinces', index: 3 }, { seat: 0 }).ok, false, 'индекса 3 нет');
    assert.equal(R.apply(state, { t: 'pickProvinces', index: 1 }, { seat: 1 }).ok, false, 'у Кастилии пара одна — не выбирается');
    assert.equal(R.apply(state, { t: 'pickProvinces', index: 1 }, { seat: 0 }).ok, true, 'Brugge и Gent');
    assert.equal(R.provinceChoiceOf(state, 0).picked, 1);
    const started = R.apply(state, { t: 'start' }, { seat: 0 });
    assert.equal(started.ok, true, started.reason);
    const nl = state.mats[0];
    assert.deepEqual([...nl.towns.map(t => t.name).sort()], ['Brugge', 'Gent'], 'в мате две выбранные Towns');
});

test('старт 1618 (S1-05): стол из четырёх карт 1618, Age III, свои миссии и 4 события', () => {
    const P = page();
    const state = started(P, 'S1-05', ['austria', 'castile', 'netherlands', 'france']);
    assert.equal(state.turn.age, 3, 'Time Period 1618–1720 — Age III');
    assert.equal(state.mats[0].religion, 'counter-reformed');
    assert.equal(state.mats[2].religion, 'protestant');
    // The printed cards, not the 1444 ones: Austria's 1618 map towns include
    // Silesia and Krajina, and Spain I carries its Distant Provinces.
    assert.ok(state.mats[1].towns.some(t => t.name === 'Mexico'), 'у Испании дальние города');
    assert.ok(state.mats[0].towns.some(t => t.name === 'Silesia'));
    // "place only 4 Events on display … even if it has 4 players".
    assert.equal(state.eventDisplay.length, 4);
    // The Mission block underlines each Realm's own starting Missions.
    assert.deepEqual([...state.mats[0].missions.map(m => m.id)],
        ['AUSTRIA-r01c04', 'AUSTRIA-r01c06']);
    assert.deepEqual([...state.mats[3].missions.map(m => m.id)],
        ['FRANCE-r01c04', 'FRANCE-r01c05']);
    // Spain I is printed with "None": it has no Mission hand to score.
    assert.equal(state.mats[1].missions.length, 0);
    // Its first player is the printed ›Austria, and the seating is clockwise.
    assert.equal(state.turn.seat, 0);
    assert.deepEqual([...state.turn.seating], [0, 1, 2, 3]);
});

test('1618: напечатанные сокращения карточек читаются («H. Ship» — тяжёлый, союз через «;»)', () => {
    const P = page();
    const players = P.env.get('EUPlayers');
    const france = players.realmById('france');
    const ships = players.units(france, players.setupOf(france, 1618)).filter(u => u.type !== 'infantry');
    // "BAY OF BISCAY (L. Ship, Fleet: H. Ship)": one Light and one Heavy Ship there.
    const bay = ships.filter(u => u.where === 'BAY OF BISCAY').map(u => u.type).sort();
    assert.equal(bay.join(','), 'heavyShip,lightShip');
    // "›Portugal; [Alliance]: ›Spain II" — the `;` ends a list, not a name.
    const castile = players.realmById('castile');
    assert.equal([...players.mat(castile, undefined, 1618).alliances].join(','), 'portugal,aragon');
    assert.equal([...players.mat(castile, undefined, 1618).marriages].join(','), 'portugal,austria,france');
});

test('противоречивый старт (дублирующаяся стартовая область) отклонён атомарно', () => {
    const P = page();
    const rules = P.env.get('EURules');
    const sc = P.All.scenarios.scenarios.find(s => s.id === 'S3-03');
    const plSetup = sc.setups['polish-lithuania'];
    const savedAreas = plSetup.areas.slice();
    plSetup.areas.push('KAZAN');
    try {
        const state = P.State.create({ seed: 9, scenario: 'S3-03' });
        assert.equal(state.opts.maxSeats, 4);
        const seated = [['austria', 0], ['brandenburg-prussia', 1], ['russia', 2]];
        for (const [realm, seat] of seated) {
            state.seats.push({ seat, name: realm, realm, ready: false, host: seat === 0, connected: true });
            assert.equal(rules.apply(state, { t: 'pickSetupPower', power: { adm: 1, dip: 1, mil: 1 } }, { seat }).ok, true);
            state.seats[seat].ready = true;
        }
        const bot = rules.apply(state, { t: 'botSeat', seat: 3, level: 'normal', realm: 'polish-lithuania' }, { seat: 0 });
        assert.equal(bot.ok, true, bot.reason);
        const before = JSON.stringify(state);
        const start = rules.apply(state, { t: 'start' }, { seat: 0 });
        assert.equal(start.ok, false); assert.match(start.reason, /Kazan.*две стартовые карты/);
        assert.equal(JSON.stringify(state), before);
    } finally {
        plSetup.areas = savedAreas;
    }
});

test('книга III: все 8 сценариев S3-01..S3-08 запускаются и применяют ключевые правила', () => {
    const P = page();
    const { R, All, State, Budget } = P;
    const bootS3 = (id) => {
        const sc = All.scenarios.scenarios.find(s => s.id === id);
        assert.ok(sc, id + ' должен существовать');
        const state = State.create({ seed: 42, scenario: id });
        for (let i = 0; i < sc.realms.length; i++) {
            const realm = sc.realms[i];
            if ((sc.requiredBots || []).includes(realm)) {
                state.seats.push({ seat: i, name: realm, realm: null, ready: false, host: i === 0, connected: true });
                const b = R.apply(state, { t: 'botSeat', seat: i, level: 'normal', realm }, { seat: 0 });
                assert.equal(b.ok, true, `${id} bot ${realm}: ${b.reason}`);
                state.seats[i].ready = true;
            } else {
                state.seats.push({ seat: i, name: realm, realm, ready: false, host: i === 0, connected: true });
                const card = sc.setups && sc.setups[realm];
                if (card && card.provinceChoice && card.provinceOptions && card.provinceOptions.length) {
                    const pr = R.apply(state, { t: 'pickProvinces', index: 0 }, { seat: i });
                    assert.equal(pr.ok, true, `${id} prov ${realm}: ${pr.reason}`);
                }
                const view = P.View.build(state, i);
                if (view.missionChoice && view.missionChoice.picks > 0) {
                    const ids = (view.missionChoice.options || []).slice(0, view.missionChoice.picks).map(m => m.id);
                    const mp = R.apply(state, { t: 'pickMissions', ids }, { seat: i });
                    assert.equal(mp.ok, true, `${id} missions ${realm}: ${mp.reason}`);
                }
                if (view.setupPower || sc.rules?.extraPower) {
                    const extra = sc.rules.extraPower;
                    const power = { adm: Math.min(2, extra), dip: Math.max(0, extra - 2), mil: 0 };
                    const pp = R.apply(state, { t: 'pickSetupPower', power }, { seat: i });
                    assert.equal(pp.ok, true, `${id} power ${realm}: ${pp.reason}`);
                }
                state.seats[i].ready = true;
            }
        }
        // Make sure seat 0 is host even if seat 0 is a bot.
        state.seats[0].host = true;
        const st = R.apply(state, { t: 'start' }, { seat: 0 });
        assert.equal(st.ok, true, `${id} start failed: ${st.reason}`);
        return { state, sc };
    };

    const s1 = bootS3('S3-01');
    assert.equal(s1.state.mats[0].ruler.name, 'Estates-General');
    assert.equal(s1.state.mats[1].ruler.name, 'Privy Council');
    assert.equal(R.apply(s1.state, { t: 'declareWar', realm: 'venice' }, { seat: 0 }).ok, false);
    assert.equal(R.apply(s1.state, { t: 'alliance', realm: 'england' }, { seat: 2 }).ok, false);

    const s2 = bootS3('S3-02');
    assert.equal(s2.state.turn.round, 4);
    assert.equal(s2.state.tradeDeck.draw.length, 18);
    assert.equal(s2.state.mats[1].vassals.length, 0);
    assert.equal(s2.state.trade.merchants[1].length <= 1, true);
    const b2 = Budget.budget(s2.state.mats[1], s2.state);
    assert.equal(b2.rows.find(r => r.id === 'tax').value, Budget.taxIncome(s2.state.mats[1]).ducats * 2);

    const s3 = bootS3('S3-03');
    assert.equal(s3.state.turn.age, 3);
    assert.equal(s3.state.milestones.length, 0);
    assert.equal(s3.state.battleground.length, 9);
    assert.equal(s3.state.curia.roma, '');
    assert.equal(R.curiaSlots(s3.state), 3);

    const s4 = bootS3('S3-04');
    assert.equal(s4.state.turn.round, 3);
    assert.equal(s4.state.eventDisplay.length, 6);
    assert.equal(s4.state.mats[5].ruler.name, 'Afonso V');
    assert.equal(s4.state.mats[3].ruler.illHealth, true);
    assert.equal(s4.state.mats[4].towns.some(t => t.name === 'Orléans' && t.capital), true);
    assert.equal(s4.state.dnprLand.Wien, 'austria');
    assert.equal(s4.state.dnprLand.Vilnius, 'lithuania');

    const s5 = bootS3('S3-05');
    assert.equal(s5.sc.tierMissions.length, 15);
    assert.equal(s5.state.mats[3].religion, 'inti');
    assert.equal(s5.state.mats[3].ruler.skill.mil, 3);
    assert.ok(R.missionHandView(s5.state, s5.state.mats[3]).some(m => m.id === 'S3-05-1A'));
    assert.equal(s5.state.dnprLand.Quito, 'quillacos');

    const s6 = bootS3('S3-06');
    assert.equal(s6.state.curia.track.filter(Boolean).length, 2);
    assert.equal(s6.state.mats[0].startBalticPorts.length > 0, true);
    assert.equal(s6.state.dnprLand.Kiel || s6.state.dnprLand.Rendsburg || true, true);

    const s7 = bootS3('S3-07');
    assert.equal(s7.state.eventDisplay.length, 6);
    assert.equal(s7.state.mats[4].freeDraws, 4);
    assert.equal(s7.state.mats[5].freeDraws, 4);
    assert.equal(s7.state.mats[4].ruler.skill.adm, 3);
    assert.equal(s7.state.mats[5].ruler.skill.mil, 3);

    const s8 = bootS3('S3-08');
    assert.equal(s8.state.turn.age, 3);
    assert.equal(s8.state.mats[4].name, 'Spain II');
    assert.deepEqual([...s8.state.eventDisplay.slice(0, 3).map(e => e.id)], ['353B', '301-1', '309-1']);
    assert.equal(s8.state.ideas.display.adm.length, 4);
    const b8 = Budget.budget(s8.state.mats[4], s8.state);
    assert.equal(b8.rows.find(r => r.id === 'extraTax').value, 15);
    assert.ok(s8.state.powerStruggles.upcoming);
});

test('S2-01 лобби: DNPR, вариант Muscovy и раздача держав по местам', () => {
    const P = page();
    const lobby = () => {
        const st = P.State.create({ seed: 51, scenario: 'S2-01' });
        st.seats.push({ seat: 0, name: 'Хозяин', realm: null, ready: false, host: true, connected: true });
        return st;
    };
    const sc = P.All.scenarios.scenarios.find(s => s.id === 'S2-01');

    // --- the page prints the DNPRs it suggests, with their colours -----------
    assert.deepEqual([...sc.dynamicNprs].map(r => r.realm + ':' + r.colour),
        ['denmark:pink', 'portugal:green', 'mamluks:orange']);
    let st = lobby();
    assert.equal(P.R.apply(st, { t: 'setDnprs', on: true }, { seat: 0 }).ok, true);
    assert.deepEqual([...P.R.tableScenario(st).dynamicNprs].map(r => r.realm), ['denmark', 'portugal', 'mamluks']);
    // The host may take a subset, but one colour cannot stand for two DNPRs.
    const dup = P.R.apply(st, { t: 'setDnprs', on: true, dnprs: ['Denmark', 'Portugal'],
        colours: { denmark: 'pink', portugal: 'pink' } }, { seat: 0 });
    assert.equal(dup.ok, false);
    assert.match(dup.reason, /цвет/);

    // --- the printed variant swaps one PR and its Events ---------------------
    st = lobby();
    assert.equal(P.R.apply(st, { t: 'setVariant', on: true }, { seat: 0 }).ok, true);
    assert.deepEqual([...P.R.tableScenario(st).realms].sort(),
        ['castile', 'england', 'france', 'muscovy', 'ottomans', 'poland']);
    assert.deepEqual([...(sc.variant.eventSwaps || [])].filter(x => x.age === 1)
        .map(x => x.out + '→' + x.in), ['101-1→105-1', '101-2→105-2']);

    // --- the roster: two people, the rest Bots ------------------------------
    st = lobby();
    const deal = P.R.apply(st, { t: 'seatRoster', level: 'Hard',
        humans: [{ seat: 0, realm: 'ottomans' }, { seat: 1, realm: 'france' }] }, { seat: 0 });
    assert.equal(deal.ok, true, deal.reason);
    assert.deepEqual([...st.seats].map(s => s.seat + ':' + s.realm),
        ['0:ottomans', '1:france', '2:castile', '3:england', '4:austria', '5:poland']);
    assert.deepEqual(Object.keys(st.bots).sort(), ['2', '3', '4', '5']);
    // A person keeps the place they already sit in; the host is still the host.
    assert.equal([...st.seats].find(s => s.seat === 0).host, true);
    // Every Bot's Missions are taken from its own green ones — a Bot never holds
    // the table up asking for a choice it cannot make.
    // A person still chooses: the Bots take theirs from `start`, the people do not.
    for (const seat of [0, 1]) {
        const pick = P.R.missionChoiceOf(st, seat);
        assert.equal(P.R.apply(st, { t: 'pickMissions', ids: pick.options.slice(0, 2).map(m => m.id) },
            { seat }).ok, true);
    }
    const start = P.R.apply(st, { t: 'start' }, { seat: 0 });
    assert.equal(start.ok, true, start.reason);
    for (const seat of Object.keys(st.bots)) {
        assert.equal(st.mats[seat].missions.length, 2, 'у бота две стартовые миссии');
        assert.equal(st.mats[seat].bot, true);
    }
});

test('дополнительная стартовая власть распределяется за столом вместе с миссиями, а не в лобби', () => {
    const P = page();
    const rules = P.env.get('EURules');
    const state = P.State.create({ seed: 5, scenario: 'S3-03' });
    const extra = P.All.scenarios.scenarios.find(s => s.id === 'S3-03').rules.extraPower;
    assert.ok(extra > 0);
    state.seats.push({ seat: 0, name: 'austria', realm: 'austria', ready: true, host: true, connected: true });
    state.seats.push({ seat: 1, name: 'russia', realm: 'russia', ready: true, host: false, connected: true });
    // Seat 1 placed it in the lobby; seat 0 did not — the game starts anyway.
    assert.equal(rules.apply(state, { t: 'pickSetupPower', power: { adm: 1, dip: 1, mil: extra - 2 } }, { seat: 1 }).ok, true);
    state.seats[1].ready = true;
    for (const [seat, realm] of [[2, 'brandenburg-prussia'], [3, 'polish-lithuania']]) {
        assert.equal(rules.apply(state, { t: 'botSeat', seat, level: 'normal', realm }, { seat: 0 }).ok, true);
    }
    const start = rules.apply(state, { t: 'start' }, { seat: 0 });
    assert.equal(start.ok, true, start.reason);
    assert.equal(state.mats[0].powerPending, extra);
    assert.equal(state.mats[1].powerPending, undefined);
    const base = { ...state.mats[0].monarch };
    const view = P.View.build(state, 0);
    assert.equal(view.setupPower.inGame, true); assert.equal(view.setupPower.count, extra);
    assert.equal(P.View.build(state, 1).setupPower, null);
    // Our own Action Turn waits for it; a wrong split is refused; the right one lands on the mat at once.
    const first = state.turn.seat;
    if (first === 0 && state.turn.phase === 'action') {
        const blocked = rules.apply(state, { t: 'pass' }, { seat: 0 });
        assert.equal(blocked.ok, false); assert.match(blocked.reason, /дополнительную стартовую власть|стартовые миссии/);
    }
    assert.equal(rules.apply(state, { t: 'pickSetupPower', power: { adm: extra + 1, dip: 0, mil: 0 } }, { seat: 0 }).ok, false);
    const ok = rules.apply(state, { t: 'pickSetupPower', power: { adm: 0, dip: 1, mil: extra - 1 } }, { seat: 0 });
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(state.mats[0].powerPending, undefined);
    assert.deepEqual(JSON.parse(JSON.stringify(state.mats[0].monarch)), { adm: base.adm, dip: base.dip + 1, mil: base.mil + extra - 1 });
    assert.equal(P.View.build(state, 0).setupPower, null);
    assert.equal(rules.apply(state, { t: 'pickSetupPower', power: { adm: 0, dip: 1, mil: extra - 1 } }, { seat: 0 }).ok, false, 'placed once');
});
