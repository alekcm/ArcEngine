// Book II, printed solo Missions: each fixture proves a positive requirement,
// a failing boundary, the public score command and an observable reward. These
// are independent examples, not expectations copied from the generated program.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startScenario, contentTable, answer, finishChoices, success, reject, plain, beginEvent } from './eu-content-support.mjs';

const active = P => { P.s.turn.phase = 'action'; P.s.turn.seat = 0; P.s.mats[0].hasPassed = false; };
const mat = P => P.s.mats[0];
function own(P, names, vassal = false) {
    for (const name of names) {
        const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
        for (const m of Object.values(P.s.mats)) {
            m.towns = m.towns.filter(t => t.name !== p.name);
            m.vassals = m.vassals.filter(t => t.name !== p.name);
        }
        const token = { name: p.name, area: p.area, size: p.size, unrest: false };
        for (let i = 0; i < (vassal && p.size === 'large' ? 2 : 1); i++) (vassal ? mat(P).vassals : mat(P).towns).push({ ...token });
    }
}
function lose(P, name) {
    const key = P.get('EUGeography').provinceName(name, P.s);
    mat(P).towns = mat(P).towns.filter(t => t.name !== key); mat(P).vassals = mat(P).vassals.filter(t => t.name !== key);
}
function trade(P, node, power) { mat(P).missionTrade = [{ node: P.get('tradeNodeId')(P.s, node), power }]; }
function pick(P, targets) { success(answer(P, 'resolve', { pick: targets })); }
function rewardChoice(P, id) { success(answer(P, id)); }
function claimed(P, areas) { for (const a of areas) assert.ok(mat(P).claims.includes(a), 'Claim in ' + a); }
function powerReward(P) {
    const before = { ...mat(P).monarch };
    pick(P, ['adm', 'adm', 'mil']); finishChoices(P);
    assert.equal(mat(P).monarch.adm, before.adm + 2); assert.equal(mat(P).monarch.mil, before.mil + 1);
}
function emperorUnrest(P) {
    const e = Object.values(P.s.mats).find(m => m.emperor); assert.ok(e);
    const names = P.s.contentEvent.question.choices.slice(0, 3).map(c => c.id);
    pick(P, names); finishChoices(P);
    assert.equal(e.towns.filter(t => t.unrest).length, 3);
}
const specimens = [
    { id: 'S2-06-1A', prestige: 5,
        prepare(P) { own(P, ['Athina', 'Morea', 'Yanya', 'Selanik', 'Edirne', 'Constantinople'], true); },
        break(P) { lose(P, 'Yanya'); },
        reward(P, before) { finishChoices(P); claimed(P, ['SERBIA & ALBANIA', 'WALLACHIA & BULGARIA']); assert.ok(mat(P).cores.includes('MACEDONIA & THRACE')); assert.equal(mat(P).manpowerBonus, before.manpowerBonus + 1); } },
    { id: 'S2-06-1B', prestige: 2,
        prepare(P) { trade(P, 'Black Sea', 6); }, break(P) { mat(P).missionTrade[0].power = 5; },
        reward(P, before) { rewardChoice(P, 'yes'); pick(P, ['black-sea']); finishChoices(P); assert.equal(mat(P).monarch.adm, before.monarch.adm - 1); assert.ok(P.s.trade.expanded.includes('black-sea')); } },
    { id: 'S2-06-2A', prestige: 5,
        prepare(P) { mat(P).towns = []; mat(P).vassals = []; own(P, ['Athina', 'Morea', 'Yanya', 'Naxos', 'Selanik', 'Edirne', 'Kütahya']); P.s.wars = []; },
        break(P) { P.s.wars.push({ id: 'boundary', attacker: 'byzantium', defender: 'venice' }); },
        reward(P) { pick(P, ['RUM']); finishChoices(P); claimed(P, ['CYPRUS', 'SICILY', 'RUM']); } },
    { id: 'S2-06-2B', prestige: 4,
        prepare(P) { own(P, ['Zara', 'Ragusa', 'Zagreb', 'Bosnia', 'Beograd', 'Sofya']); }, break(P) { lose(P, 'Zara'); },
        reward(P) { finishChoices(P); claimed(P, ['VENETIA', 'NAPLES', 'CENTRAL ITALY']); } },
    { id: 'S2-06-2C', prestige: 5,
        prepare(P) { P.s.areaFaiths['NORTHERN ANATOLIA'] = 'orthodox'; P.s.areaFaiths.AYDIN = 'orthodox'; }, break(P) { P.s.areaFaiths.AYDIN = 'muslim'; },
        reward(P) { finishChoices(P); claimed(P, ['SYRIA', 'PALESTINE']); } },
    { id: 'S2-06-3A', prestige: 3, prepare(P) { own(P, ['Napoli'], true); }, break(P) { lose(P, 'Napoli'); },
        reward(P) { finishChoices(P); claimed(P, ['CORSICA & SARDINIA', 'SICILY']); } },
    { id: 'S2-06-3B', prestige: 5, prepare(P) { own(P, ['Venezia']); }, break(P) { lose(P, 'Venezia'); },
        reward(P, before) { finishChoices(P); assert.equal(mat(P).towns.find(t => t.name === 'Venezia').size, 'small'); assert.equal(mat(P).ducats, before.ducats + 15); } },
    { id: 'S2-06-3C', prestige: 6, prepare(P) { own(P, ['Al-Quds']); }, break(P) { own(P, ['Al-Quds'], true); },
        reward(P, before, hand) { rewardChoice(P, 'adm'); finishChoices(P); claimed(P, ['EGYPT']); assert.equal(P.s.hands[0].length, hand + 1); } },
    { id: 'S2-06-3D', prestige: 5, prepare(P) { own(P, ['Roma']); }, break(P) { own(P, ['Roma'], true); },
        reward(P) { finishChoices(P); claimed(P, ['LOMBARDY']); } },
    { id: 'S2-06-4A', prestige: 7,
        prepare(P) { own(P, ['Roma', 'Constantinople', 'Iskandariyya', 'Halab', 'Al-Quds']); P.s.areaFaiths['CENTRAL ITALY'] = 'protestant'; P.s.areaFaiths.EGYPT = 'muslim'; },
        break(P) { own(P, ['Halab'], true); },
        reward(P) { finishChoices(P); assert.equal(P.R.faithOf('CENTRAL ITALY', P.s), 'orthodox'); assert.equal(P.R.faithOf('EGYPT', P.s), 'muslim'); } },
    { id: 'S2-06-4B', prestige: 8,
        prepare(P) { mat(P).towns = []; mat(P).vassals = []; own(P, ['Gibraltar', 'Baleares', 'València', 'Murcia', 'Montpellier', 'Provence', 'Pisa', 'Siena', 'Roma', 'Sardenya', 'Ancona', 'Ferrara', 'Bari', 'Venezia', 'Cyprus', 'Iskandariyya', 'Karaman', 'Adana', 'Naxos', 'Rhodes', 'Creta', 'Athina'], true); },
        break(P) { lose(P, 'Murcia'); },
        reward(P, before) { rewardChoice(P, 'yes'); pick(P, ['black-sea']); finishChoices(P); assert.equal(mat(P).ducats, before.ducats + 2); assert.equal(mat(P).monarch.adm, before.monarch.adm); assert.ok(P.s.trade.expanded.includes('black-sea')); } },
    { id: 'S2-06-4C', prestige: 9,
        prepare(P) { mat(P).towns = []; mat(P).vassals = []; own(P, ['Córdoba', 'Gibraltar', 'Sevilla', 'Granada', 'Bordeaux', 'Armagnac', 'Poitou', 'Anjou']); },
        break(P) { own(P, ['Anjou'], true); },
        reward(P) { pick(P, ['ANDALUCIA', 'ARAGON', 'CASTILE', 'AQUITAINE']); finishChoices(P); claimed(P, ['ANDALUCIA', 'ARAGON', 'CASTILE', 'AQUITAINE']); } },
    { id: 'S2-07-1A', prestige: 2, prepare(P) { mat(P).spyNetworksUsed = 1; }, break(P) { mat(P).spyNetworksUsed = 0; },
        reward(P) { const old = P.s.mats[1].botDeck.slice(); rewardChoice(P, 'austria'); const q = P.s.contentEvent.question; rewardChoice(P, q.choices[0].id); finishChoices(P); assert.equal(P.s.mats[1].botDeck.length, old.length - 1); assert.equal(old.slice(0, 3).filter(id => !P.s.mats[1].botDeck.includes(id)).length, 1); } },
    { id: 'S2-07-1B', prestige: 3, prepare(P) { own(P, ['Dresden', 'Wittenberg', 'Leipzig'], true); }, break(P) { lose(P, 'Leipzig'); },
        reward(P, before) { rewardChoice(P, '1'); finishChoices(P); assert.equal(mat(P).monarch.dip, before.monarch.dip + 2); } },
    { id: 'S2-07-1C', prestige: 2, prepare(P) { trade(P, 'Wien', 3); }, break(P) { trade(P, 'Genoa', 3); },
        reward(P, before) { rewardChoice(P, 'yes'); rewardChoice(P, 'decline'); finishChoices(P); assert.equal(mat(P).ducats, before.ducats + 2); assert.equal(mat(P).monarch.dip, before.monarch.dip); } },
    { id: 'S2-07-2A', prestige: 4,
        prepare(P) { mat(P).vassals = []; own(P, ['Dresden', 'Wittenberg', 'Leipzig', 'Bern', 'St. Gallen', 'Genève', 'München', 'Landshut', 'Regensburg', 'Augsburg'], true); assert.equal(mat(P).vassals.length, 10); },
        break(P) { mat(P).vassals.pop(); }, reward: emperorUnrest },
    { id: 'S2-07-2B', prestige: 3,
        prepare(P) { own(P, ['Bremen']); mat(P).armies = [{ where: 'DOGGERBANK', units: [{ type: 'galley', count: 6 }, { type: 'heavyShip', count: 1 }] }]; },
        break(P) { mat(P).armies[0].units[0].count = 5; },
        reward(P, before) { pick(P, ['JUTLAND']); rewardChoice(P, 'yes'); success(answer(P, 'perform', undefined, { t: 'naval', to: 'ENGLISH CHANNEL' })); finishChoices(P); claimed(P, ['JUTLAND']); assert.equal(mat(P).monarch.mil, before.monarch.mil); assert.ok(mat(P).armies.some(a => a.where === 'ENGLISH CHANNEL')); } },
    { id: 'S2-07-2C', prestige: 3,
        prepare(P) { mat(P).armies = [{ where: 'ENGLISH CHANNEL', units: [{ type: 'lightShip', count: 3 }] }]; P.s.trade.pirates['english-channel'] = 3; },
        break(P) { mat(P).armies[0].units[0].count = 2; },
        reward(P) { rewardChoice(P, '1'); rewardChoice(P, 'english-channel'); rewardChoice(P, 'english-channel'); finishChoices(P); assert.equal(P.s.trade.pirates['english-channel'], 1); } },
    { id: 'S2-07-2D', prestige: 3, prepare(P) { trade(P, 'Adriatic Sea', 3); }, break(P) { mat(P).missionTrade[0].power = 2; },
        reward(P, before) { rewardChoice(P, '0'); finishChoices(P); assert.equal(mat(P).monarch.dip, before.monarch.dip + 2); } },
    { id: 'S2-07-3A', prestige: 5, prepare(P) { own(P, ['Venezia']); }, break(P) { own(P, ['Venezia'], true); },
        reward(P, before) { rewardChoice(P, '0'); finishChoices(P); assert.equal(mat(P).monarch.mil, before.monarch.mil + 2); } },
    { id: 'S2-07-3B', prestige: 5, prepare(P) { own(P, ['Stockholm', 'Östergötland', 'Sivas'], true); }, break(P) { lose(P, 'Sivas'); }, reward: powerReward },
    { id: 'S2-07-3C', prestige: 3, prepare(P) { trade(P, 'English Channel', 3); }, break(P) { trade(P, 'North Sea', 3); },
        reward(P) { pick(P, ['EAST ANGLIA', 'SEINE']); finishChoices(P); claimed(P, ['EAST ANGLIA', 'SEINE']); } },
    { id: 'S2-07-4A', prestige: 6,
        prepare(P) { mat(P).vassals = []; own(P, ['Dresden', 'Wittenberg', 'Leipzig', 'Bern', 'St. Gallen', 'Genève', 'München', 'Landshut', 'Regensburg', 'Augsburg', 'Kleve', 'Köln', 'Trier', 'Frankfurt', 'Mainz', 'Pfalz', 'Lorraine', 'Sundgau'], true); assert.equal(mat(P).vassals.length, 19); },
        break(P) { mat(P).vassals.pop(); }, reward: emperorUnrest },
    { id: 'S2-07-4B', prestige: 6,
        prepare(P) { own(P, ['Münster', 'Kleve', 'Köln', 'Trier', 'Frankfurt', 'Mainz', 'Pfalz', 'Lorraine', 'Sundgau', 'Dresden', 'Wittenberg', 'Leipzig', 'Nürnberg', 'Berlin', 'Potsdam', 'Altmark', 'Praha', 'Budejovice', 'Olomouc', 'Rudohori']); },
        break(P) { own(P, ['Praha'], true); }, reward: powerReward },
];
for (const f of specimens) test(f.id + ': printed requirement, failing boundary and command reward', () => {
    const scenario = f.id.slice(0, 5), P = startScenario(scenario); active(P);
    mat(P).monarch = { adm: 5, dip: 5, mil: 5 }; mat(P).ducats = 100;
    mat(P).missionsDone = Number(f.id[6]) > 1 ? [scenario + '-' + (Number(f.id[6]) - 1) + 'A'] : [];
    f.prepare(P);
    assert.equal(P.R.missionMet(P.s, mat(P), f.id), true, 'positive printed condition');
    const saved = plain(P.s); f.break(P);
    assert.equal(P.R.missionMet(P.s, mat(P), f.id), false, 'one changed boundary');
    reject(P, { t: 'scoreMission', id: f.id }); Object.assign(P.s, saved);
    const before = plain(mat(P)), hand = (P.s.hands[0] || []).length;
    success(P.run({ t: 'scoreMission', id: f.id }));
    f.reward(P, before, hand);
    assert.equal(mat(P).prestige, before.prestige + f.prestige);
    assert.ok(mat(P).missionsDone.includes(f.id));
    assert.equal(P.s.turn.seat, 0, 'a Mission/reward grant does not spend the normal Turn');
    reject(P, { t: 'scoreMission', id: f.id });
});

test('Ulm: Vassals are Key Provinces, can build Ships, and marriage removes the usual Subjugate tax threshold', () => {
    const P = startScenario('S2-07'); active(P);
    own(P, ['Venezia'], true); mat(P).monarch.mil = 4; mat(P).ducats = 30;
    success(P.run({ t: 'recruit', lines: [{ where: 'port:Venezia', type: 'galley', count: 1 }] }));
    assert.ok(mat(P).armies.some(a => a.where === 'port:Venezia' && a.units.some(u => u.type === 'galley')));
    active(P); mat(P).alliances = ['saxony']; mat(P).marriages = ['saxony']; mat(P).influence = [{ area: 'SAXONY', value: 5 }];
    assert.ok(P.get('EUBudget').taxIncome(mat(P)).ducats < P.get('EUNpr').baseTax(P.s, 'saxony'));
    success(P.run({ t: 'subjugate', realm: 'saxony' }));
    assert.ok(mat(P).vassals.some(v => v.name === 'Dresden'));
    const card = P.get('EUTrade').deck().find(c => c.nodes.some(n => n.id === 'adriatic-sea' && n.provinces.some(p => p.name === 'Venezia')));
    assert.ok(card, 'printed Adriatic Trade card');
    // Keep the capital connection independent of the Vassal whose Key Province
    // bonus this fixture measures; removing it must not make the node ineligible.
    mat(P).influence.push(...['BAVARIA', 'TIROL', 'VENETIA'].map(area => ({ area, value: 1 })));
    assert.equal(P.get('EUTrade').reachable(P.s, mat(P), 'adriatic-sea').ok, true);
    P.R.merchantTable(P.s)[0][0].node = 'Adriatic Sea';
    const withVassals = P.R.tradeSheet(P.s, card, 'adriatic-sea', { seats: [0], active: 0 }).table[0].power;
    mat(P).vassals = [];
    const without = P.R.tradeSheet(P.s, card, 'adriatic-sea', { seats: [0], active: 0 }).table[0].power;
    assert.equal(withVassals, without + 1, 'two Venezia Vassal tokens count once as a Key Province');
});

test('264B: a Bot unable to pay must ignore the option, not block its mandatory Event Action', () => {
    const P = contentTable(['ottomans', 'austria']); const m = mat(P);
    m.bot = true; m.botPower = 2; m.botSpent = 1;
    P.s.mats[1].claims.push('ROYAL HUNGARY'); m.claims.push('WALLACHIA & BULGARIA');
    const before = m.towns.length;
    beginEvent(P, '264B', 'A'); finishChoices(P);
    assert.equal(m.botSpent, 1, 'no unavailable payment'); assert.equal(m.towns.length, before, 'no unpaid Vassal reward');
    assert.equal(m.eventsTaken, 1); assert.equal(P.s.turn.seat, 1);
});

test('Bot defense pays its entry cost and never teleports a Ship into a land Army', () => {
    const P = contentTable(['england', 'france']); const m = mat(P); m.bot = true; m.botLevel = 'Normal'; m.botPower = 1; m.botSpent = 0;
    P.s.wars = [{ attacker: 'france', defender: 'england' }];
    m.armies = [{ where: 'ENGLISH CHANNEL', units: [{ type: 'lightShip', count: 2 }] }];
    P.s.mats[1].armies = [{ where: 'AQUITAINE', units: [{ type: 'infantry', count: 4 }] }];
    success(P.run({ t: 'botDefend' }));
    assert.equal(m.botSpent, 1); assert.equal(m.armies[0].where, 'ENGLISH CHANNEL');
    assert.equal(P.s.battles.filter(b => b.open).length, 0);
});
