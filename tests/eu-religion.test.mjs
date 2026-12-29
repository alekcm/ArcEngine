// EU4 V22: Religion & Faith (rules/15 §15.1-15.3, rules/05-basic-actions «Convert
// Area»/«Change State Religion», rules/04 §4.3 G). The boards print a faith only
// where a note says which Area it stands on, so an Area with no printed faith is
// null, and nothing here fills it in by region.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleContent } from './eu-content-support.mjs';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Npr: fake.env.get('EUNpr'),
        Players: fake.env.get('EUPlayers'), Data: fake.env.get('EURulesData'), Data_: fake.env.get('EU_DATA') };
}

const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** Poland and Castile at the table, Poland's Turn in the Action Phase. */
function party(P) {
    const state = P.State.create({ seed: 31 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'poland'], [1, 'castile']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    return state;
}

test('Религия области: только напечатанное, остальное — null', () => {
    const P = page();
    const faiths = P.R.faiths();
    assert.equal(Object.keys(faiths).length, P.env.get('EUGeography').snapshot().areas.length);
    // The boards print these by name, in a note beside the stamp.
    assert.equal(P.R.faithOf('Castile'), 'catholic');
    assert.equal(P.R.faithOf('ANDALUCIA'), 'diverse');
    assert.equal(P.R.faithOf('Novgorod'), 'orthodox');
    assert.equal(P.R.faithOf('Crimea'), 'muslim');
    // The map's slot was never transcribed for these: no guess from the region.
    assert.equal(P.R.faithOf('DALMATIA'), 'catholic');
    assert.equal(P.R.faithOf('MEXICO'), null);
    assert.equal(P.R.faithOf('Nowhere at all'), null);
    // A realm's faith is the aid's column, not the boards' watermark.
    assert.equal(P.Players.mat(P.Data_.realms.realms.find(r => r.id === 'castile')).religion, 'catholic');
});

test('Разномыслие: область другой веры и «Diverse Faiths» — всегда', () => {
    const P = page();
    const state = party(P);
    // Castile holds Sevilla, Córdoba and Murcia in ANDALUCIA, a Diverse Faiths Area.
    const castile = P.Players.mat(P.Data_.realms.realms.find(r => r.id === 'castile'));
    state.mats[2] = castile;
    const read = P.R.dissent(state, 'castile');
    assert.equal(read.religion, 'catholic');
    assert.equal(read.areas.map(a => a.area).join(', '), 'ANDALUCIA');
    assert.equal(read.areas[0].faith, 'diverse');
    // The Areas this build never read are counted, never called a dissidence.
    assert.equal(read.unprinted, 0);
    castile.religion = 'muslim';
    assert.equal(P.R.dissent(state, 'castile').areas.map(a => a.area).join(', '), 'ANDALUCIA', 'Diverse Faiths — всегда');
});

test('Шаг G фазы «Мир и повстанцы»: беспокойство в каждой такой области', () => {
    const P = page();
    const state = party(P);
    const castile = P.Players.mat(P.Data_.realms.realms.find(r => r.id === 'castile'));
    state.mats[2] = castile;
    state.turn.phase = 'peace';
    state.turn.step = 'G';
    state.peace = { G: false, H: false, I: false };
    const res = P.R.apply(state, { t: 'peaceStep' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    settleContent(P.env,state);const data=state.log.findLast(l=>l.kind==='peaceStep').data;
    assert.equal(data.step, 'G');
    assert.equal(data.next, 'H');
    const row = data.done.find(d => d.who === 'castile');
    assert.ok(row, 'Кастилия должна попасть в шаг G');
    const town = castile.towns.find(t => t.name === row.province);assert.equal(town.area,'ANDALUCIA');
    assert.equal(town.unrest, true);
});

test('Convert Area: 2 админ. силы + 3 дуката, вера области меняется', () => {
    const P = page();
    const state = party(P);
    // Lithuania holds all of LITHUANIA on the map, and only Lithuania does.
    const lithuania = P.Players.mat(P.Data_.realms.realms.find(r => r.id === 'lithuania'));
    lithuania.religion = 'protestant';
    lithuania.ducats = 15;
    lithuania.monarch = { adm: 5, dip: 5, mil: 5 };
    lithuania.towns = [{ name: 'Vilnius', area: 'LITHUANIA', size: 'large' }];
    state.mats[0] = lithuania;
    const res = P.R.apply(state, { t: 'convertArea', area: 'Lithuania' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    settleContent(P.env,state,null,q=>q.choices.some(c=>c.id==='mil')?'mil':null);const data=state.log.findLast(l=>l.kind==='religion').data;
    assert.equal(data.area, 'LITHUANIA');
    assert.equal(data.from, 'catholic');
    assert.equal(data.to, 'protestant');
    // §15 Protestant Ability: 1 Administrative Power off the Action.
    assert.equal(data.power, 1);
    assert.equal(data.ducats, 3);
    assert.equal(lithuania.monarch.adm, 4);
    assert.equal(lithuania.ducats, 12);
    // The conversion is a token of the table, not an edit of the printed boards:
    // the faith is read with the table, and the data file keeps what it read.
    assert.equal(P.R.faithOf('LITHUANIA', state), 'protestant');
    assert.equal(P.R.faithOf('LITHUANIA'), 'catholic');
    assert.equal(P.env.get('EUGeography').snapshot().faiths.LITHUANIA, 'catholic');
    // "add Unrest to 1 of your affected Towns, and roll Rebel Dice for all your
    // Unrest in the affected Area(s)".
    assert.equal(data.unrest.join(', '), 'Vilnius');
    assert.equal(data.rebel.area, 'LITHUANIA');
    assert.equal(data.rebel.rolls.length >= 1, true);
});

test('Convert Area: отказ там, где вера не напечатана или это Diverse Faiths', () => {
    const P = page();
    const state = party(P);
    const poland = state.mats[0];
    poland.religion = 'protestant';
    poland.ducats = 15;
    // A printed Area with no readable faith: the Action is refused in the open.
    const unknown = P.R.apply(state, { t: 'convertArea', area: 'Mexico' }, { seat: 0 });
    assert.equal(unknown.ok, false);
    assert.match(unknown.reason, /не напечатана/);
    // A Realm that owns nothing there cannot convert it either.
    const elsewhere = P.R.apply(state, { t: 'convertArea', area: 'Finland' }, { seat: 0 });
    assert.equal(elsewhere.ok, false);
    // And a Catholic Poland has no reason to convert a Catholic Area.
    poland.religion = 'catholic';
    const same = P.R.apply(state, { t: 'convertArea', area: 'Wielkopolska' }, { seat: 0 });
    assert.equal(same.ok, false);
    assert.match(same.reason, /уже вашей веры/);
});

test('Change State Religion: с эпохи II, цена и последствия по печатной карте', () => {
    const P = page();
    const state = party(P);
    const poland = state.mats[0];
    // The faith being abandoned is Catholic, so the Influence and the Unrest land
    // in the Areas the boards print as Catholic and Poland holds.
    poland.religion = 'catholic';
    poland.prestige = 4;
    poland.stability = 1;
    poland.marriages = ['castile']; poland.vassals = [];
    state.areaFaiths.BOHEMIA = 'protestant';
    poland.towns = [{ name: 'Poznań', area: 'WIELKOPOLSKA', size: 'small' },
        { name: 'Kraków', area: 'MAZOVIA & MALOPOLSKA', size: 'large' }];
    poland.influence = [{ area: 'WIELKOPOLSKA', value: 2 }, { area: 'FINLAND', value: 3 }];
    const early = P.R.apply(state, { t: 'stateReligion', religion: 'protestant' }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /с эпохи II/);
    state.turn.age = 2;
    const res = P.R.apply(state, { t: 'stateReligion', religion: 'protestant' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    settleContent(P.env,state);const data=state.log.findLast(l=>l.kind==='religion').data;
    assert.equal(data.from, 'catholic');
    assert.equal(data.to, 'protestant');
    assert.equal(data.marriage, 'castile');
    assert.equal(poland.religion, 'protestant');
    assert.equal(poland.prestige, 2);
    assert.equal(poland.stability, 0);
    assert.equal(poland.marriages.length, 0);
    // Any old-faith Area qualifies: Poland need not own land in FINLAND.
    assert.equal(data.influence.removed, 5);
    assert.deepEqual(JSON.parse(JSON.stringify(data.influence.into)), Array(5).fill('BOHEMIA'));
    // 1 Unrest in each own Area of the abandoned faith, and the Rebel Dice.
    assert.equal(data.unrest.map(u => u.area).sort().join(', '), 'MAZOVIA & MALOPOLSKA, WIELKOPOLSKA');
    assert.equal(data.unrest.map(u => u.name).sort().join(', '), 'Kraków, Poznań');
    assert.equal(data.rebel.map(r => r.area).sort().join(', '), 'MAZOVIA & MALOPOLSKA, WIELKOPOLSKA');
});

test('Change State Religion: только католицизм ↔ протестантизм и не для Папской области', () => {
    const P = page();
    const state = party(P);
    const poland = state.mats[0];
    state.turn.age = 2;
    poland.religion = 'muslim';
    const wrong = P.R.apply(state, { t: 'stateReligion', religion: 'catholic' }, { seat: 0 });
    assert.equal(wrong.ok, false);
    poland.religion = 'catholic';
    poland.id = 'papal-states';
    const pope = P.R.apply(state, { t: 'stateReligion', religion: 'protestant' }, { seat: 0 });
    assert.equal(pope.ok, false);
    assert.match(pope.reason, /Папская/);
});

test('Религия: действия доступны в интерфейсе, значки вер на месте', () => {
    const P = page();
    // Both commands are offered to a player and to the host of a hot-seat table.
    for (const role of ['host', 'player']) {
        assert.equal(P.View.ACTIONS[role].includes('convertArea'), true, role);
        assert.equal(P.View.ACTIONS[role].includes('stateReligion'), true, role);
    }
    // The view of the mat carries the Realm's faith and its Dissent, and says how
    // many of its Areas the boards never gave a faith.
    const state = party(P);
    const view = P.View.build(state, 0);
    assert.equal(view.religion.religion, 'catholic');
    assert.equal(Object.keys(view.religion.faiths).length, P.env.get('EUGeography').snapshot().areas.length);
    assert.equal(view.religion.unprinted, 0, 'все области Польши имеют религию в справочнике');
    assert.equal(view.religion.steps.convert.power, P.Data.RELIGION.CONVERT_POWER);
    // The faiths this build prints have icons: the religion slot and the
    // Protestant/Counter-Reformed token (§15).
    const icons = P.env.get('EUIcons');
    assert.ok(icons.shape('religion').parts.length, 'икона религии');
    assert.ok(icons.shape('protestant-counter-reformed-token').parts.length, 'жетон протестантизма');
});

test('вера с карты расстановки: свои области не считаются инаковерными (S1-01, S1-05)', async () => {
    const { startScenario } = await import('./eu-content-support.mjs');
    for (const id of ['S1-01', 'S1-05']) {
        const P = startScenario(id);
        for (const mat of Object.values(P.s.mats)) {
            assert.equal(mat.religion, String(mat.religion).toLowerCase(), `${id} ${mat.id}: вера хранится идентификатором`);
            for (const row of P.R.dissent(P.s, mat.id).areas) {
                assert.notEqual(String(row.faith).toLowerCase(), mat.religion, `${id} ${mat.id}: ${row.area} той же веры`);
            }
        }
    }
});

test('one printed religion token governs the entire group, from either side of the arrow', () => {
    const P = page(), state = party(P);
    for (const year of [1444,1618]) {
        state.opts.startYear = year;
        state.areaFaiths = {KAZAN:'protestant'}; // pre-linkage save
        assert.equal(P.R.faithOf('SARATOV',state),'protestant');
        P.R.setFaith(state,'KAZAN','orthodox');
        assert.equal(P.R.faiths(state).SARATOV,'orthodox');
        P.R.setFaith(state,'SARATOV','catholic');
        assert.equal(P.R.faithOf('KAZAN',state),'catholic');
        P.R.setFaith(state,'TRIPOLITANIA','orthodox');
        for (const a of ['NORTH SAHARA','TUNISIA','TRIPOLITANIA']) assert.equal(P.R.faiths(state)[a],'orthodox');
        assert.equal(P.R.faithOf('EGYPT',state),'muslim');
    }
});

test('Convert Area checks ownership and rolls for unrest on both sides of a shared slot', () => {
    const P = page(), state = party(P), mat = state.mats[0];
    mat.religion = 'protestant'; mat.ducats = 12;
    const town = (name,area,unrest=false) => ({name,area,unrest,size:'small'});
    mat.towns = [town('Hälsingland','NORRLAND',true)];
    assert.equal(P.R.convertCheck(state,mat.id,'NORRLAND').ok,false);
    mat.towns.push(town('Stockholm','SVEALAND'),town('Bergslagen','SVEALAND'));
    const res = P.R.apply(state,{t:'convertArea',area:'NORRLAND'},{seat:0});
    assert.ok(res.ok,res.reason);
    const data = state.log.findLast(l=>l.kind==='religion').data;
    assert.deepEqual([...data.unrest],['Stockholm']);
    assert.deepEqual(data.rebel.rolls.map(r=>r.province).join('|'),'Stockholm|Hälsingland');
    assert.equal(P.R.faithOf('SVEALAND',state),'protestant');
});
