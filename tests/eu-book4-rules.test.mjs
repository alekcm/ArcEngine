import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer, beginEvent, contentTable, finishChoices, startScenario, success } from './eu-content-support.mjs';

function holdings(P, towns, vassals = []) {
    const geo = P.get('EUGeography');
    const make = n => { const p = geo.province(n, P.s); assert.ok(p, n); return { name: p.name, area: p.area, size: p.size }; };
    P.s.mats[0].towns = towns.map(make);
    P.s.mats[0].vassals = vassals.map(make);
}

test('S3-02 generic 1D requires five slots adjacent to two rather than three nodes', () => {
    const P = contentTable(['venice'], 'S3-02'), m = P.s.mats[0], id = 'GENERIC-r01c06';
    P.s.protection = { 'CENTRAL MEDITERRANEAN': { 0: 5 } };
    assert.equal(P.R.missionMet(P.s, m, id), true);
    P.s.protection['CENTRAL MEDITERRANEAN'][0] = 4;
    assert.equal(P.R.missionMet(P.s, m, id), false);
    P.s.protection['CENTRAL MEDITERRANEAN'][0] = 5;
    P.s.opts.scenario = 'S2-01';
    assert.equal(P.R.missionMet(P.s, m, id), false, 'other scenarios retain the printed three nodes');
});

test('S3-02 generic 3A counts four tax, with no core and an adjacent owned Area', () => {
    const P = contentTable(['papal-states'], 'S3-02'), m = P.s.mats[0], id = 'GENERIC-r03c04';
    holdings(P, ['Milano', 'Parma', 'Cremona', 'Verona']);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    holdings(P, ['Milano', 'Parma', 'Verona']);
    assert.equal(P.R.missionMet(P.s, m, id), false);
    holdings(P, ['Milano', 'Parma', 'Cremona']);
    assert.equal(P.R.missionMet(P.s, m, id), false, 'the neighbour remains required');
    holdings(P, ['Milano', 'Parma', 'Cremona', 'Verona']); m.cores = ['LOMBARDY'];
    assert.equal(P.R.missionMet(P.s, m, id), false);
    m.cores = []; P.s.opts.scenario = 'S2-01';
    assert.equal(P.R.missionMet(P.s, m, id), false, 'other scenarios still require four provinces');
});

test('S4-03 Ottoman 3A ignores Pest but still requires Beograd and two other original cores', () => {
    const P = contentTable(['ottomans'], 'S4-03'), m = P.s.mats[0], id = 'OTTOMANS-r01c07';
    holdings(P, ['Beograd'], ['Pozsony', 'Sopron']);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    holdings(P, ['Beograd'], ['Pozsony']); assert.equal(P.R.missionMet(P.s, m, id), false);
    holdings(P, [], ['Pozsony', 'Sopron']); assert.equal(P.R.missionMet(P.s, m, id), false);
    holdings(P, ['Beograd'], ['Pozsony', 'Sopron']); P.s.opts.scenario = 'S2-01';
    assert.equal(P.R.missionMet(P.s, m, id), false);
});

test('S4-08 Austrian 1C requires owning Brescia and retains the HRE condition', () => {
    const P = contentTable(['austria', 'ottomans'], 'S4-08'), m = P.s.mats[0], id = 'AUSTRIA-r01c03';
    P.s.mats[1].towns = P.s.mats[1].towns.filter(t => t.capital); P.s.mats[1].vassals = [];
    holdings(P, ['Brescia']);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    holdings(P, [], ['Brescia']); assert.equal(P.R.missionMet(P.s, m, id), false, 'vassal is not ownership');
    holdings(P, ['Brescia']);
    const p = P.get('EUGeography').province('Praha', P.s);
    P.s.mats[1].towns.push({ name: p.name, area: p.area, size: p.size });
    assert.equal(P.R.missionMet(P.s, m, id), false, 'non-HRE opponent owns an HRE province');
});

test('Shia development is available only in scenarios where Shia is in play', () => {
    const P = contentTable(['persia'], 'S4-03'), m = P.s.mats[0];
    m.religion = 'shia'; m.ducats = 5; P.s.turn.phase = 'income';
    holdings(P, ['Basra']); m.towns[0].size = 'small';
    P.s.opts.scenario = 'S2-01';
    const before = JSON.stringify(P.s);
    assert.equal(P.run({ t: 'shiaDevelop', province: 'Basra' }).ok, false);
    assert.equal(JSON.stringify(P.s), before);
    P.s.opts.scenario = 'S4-03';
    const result = P.run({ t: 'shiaDevelop', province: 'Basra' });
    assert.equal(result.ok, true, result.reason);
    assert.equal(m.towns[0].size, 'large'); assert.equal(m.ducats, 4);
    assert.equal(P.run({ t: 'shiaDevelop', province: 'Basra' }).ok, false);
});

test('Power Struggle symbols use their printed colour in both secondary paths', () => {
    const P = contentTable(['norway', 'scotland'], 'S4-02');
    const cards = P.get('EU_DATA').events.cards;
    const gray = cards.find(c => c.id === '24A-4');
    const white = cards.find(c => c.id === '34A-3');
    assert.equal(P.get('eventEffects')(gray).powerStruggleColour, 'gray');
    assert.equal(P.get('eventEffects')(white).powerStruggleColour, 'white');
    P.R.secondary(P.s, { effects: { keys: ['powerStruggle'], powerStruggleColour: 'gray' } }, 0, {});
    assert.equal(P.s.powerStruggles.active.length, 0);
    P.s.contentEvent = { actor: 0, secondary: { done: [], refused: [] } };
    P.get('scriptSecondary')(P.s, { who: 'norway', scope: 'root', step: { op: 'secondarySymbol', symbol: 'powerStruggle', powerStruggleColour: 'gray' } });
    assert.equal(P.s.powerStruggles.active.length, 0);
    P.s.contentEvent = null;
    P.R.secondary(P.s, { effects: { keys: ['powerStruggle'], powerStruggleColour: 'white' } }, 0, {});
    assert.equal(P.s.powerStruggles.active.length, 1);
    assert.ok(['PSB-10', 'PSB-2'].includes(P.s.powerStruggles.active[0]));
    assert.equal(P.s.powerStruggles.draw.length, 1, 'no unrelated cards appended');
});

test('Book IV scheduled age decks retain only the printed cards and reset each age', () => {
    const P = contentTable(['persia'], 'S4-01');
    const effect = { effects: { keys: ['powerStruggle'], powerStruggleColour: 'white' } };
    P.s.turn.age = 1; P.R.secondary(P.s, effect, 0, {});
    assert.equal(P.s.powerStruggles.active.length, 0);
    P.s.turn.age = 2; P.R.secondary(P.s, effect, 0, {});
    assert.ok(['PS-3', 'PS-6'].includes(P.s.powerStruggles.active[0]));
    P.R.secondary(P.s, effect, 0, {});
    assert.deepEqual(new Set(P.s.powerStruggles.active), new Set(['PS-3', 'PS-6']));
    assert.equal(P.s.powerStruggles.draw.length, 0);
    P.s.powerStruggles.active = []; P.s.turn.age = 3;
    P.R.secondary(P.s, effect, 0, {});
    assert.ok(['PS-3', 'PS-6'].includes(P.s.powerStruggles.active[0]));
    assert.equal(P.s.powerStruggles.draw.length, 1);
    const Q = contentTable(['persia'], 'S4-03');
    Q.s.turn.age = 2; Q.R.secondary(Q.s, effect, 0, {}); Q.R.secondary(Q.s, effect, 0, {});
    assert.equal(Q.s.powerStruggles.active.join(','), 'PS-6,PS-4');
    Q.s.powerStruggles.active = []; Q.s.turn.age = 3;
    Q.R.secondary(Q.s, effect, 0, {});
    assert.equal(Q.s.powerStruggles.active.join(','), 'PSB-3');
    assert.equal(Q.s.powerStruggles.draw.length, 0);
});

test('geographical Battleground card rules resolve consistently for activation and scoring', () => {
    const P = contentTable(['austria'], '');
    const cards = P.get('EU_DATA').powerstruggles.cards;
    const areas = id => [...P.get('powerStruggleAreas')(P.s, cards.find(c => c.id === id))];
    assert.ok(areas('PS-2').includes('BRANDENBURG'), 'neighbour of Saxony');
    assert.ok(areas('PS-6').includes('MOLDAVIA'));
    assert.ok(areas('PSB-5').includes('POMERANIA'));
    assert.ok(areas('PSB-5').includes('BOHEMIA'));
    assert.ok(areas('PSB-8').includes('NEW ENGLAND'));
    assert.ok(areas('PS-5').includes('MEXICO'));
    assert.ok(!areas('PS-5').includes('BOHEMIA'), 'only Distant Areas');
    const activated = P.run({ t: 'activatePowerStruggle', card: 'PS-2' });
    assert.equal(activated.ok, true, activated.reason);
    assert.ok(P.s.battleground.includes('BRANDENBURG'));
    const scored = P.get('scorePowerStruggles')(P.s);
    assert.ok(scored.cards[0].areas.includes('BRANDENBURG'));
});

test('S4-02 borrows passing without enabling the other two-player variant rules', () => {
    const P = contentTable(['norway', 'scotland'], 'S4-02');
    assert.equal(P.R.twoPlayerVariant(P.s), false);
    P.s.turn.seat = 0; P.s.turn.first = 0; P.s.mats[0].eventsTaken = 2; P.s.mats[0].ducats = 0;
    P.s.mats[1].eventsTaken = 2;
    const r = P.run({ t: 'pass' }); assert.equal(r.ok, true, r.reason);
    assert.equal(P.s.mats[0].ducats, 3); assert.equal(P.s.mats[1].extraTurns, 2);
    assert.equal(P.run({ t: 'pass' }, 1).ok, true);
    assert.equal(P.R.actionInfo(P.s).nextFirst, 0);
});

test('S4-01 DNPR symbol expands each matching realm twice, not at setup', () => {
    const P = contentTable(['persia'], 'S4-01');
    assert.equal(Object.keys(P.s.dnprLand).length, 0);
    const result = P.R.secondary(P.s, { effects: { keys: ['dnpr'], colours: ['blue'] } }, 0, {});
    const row = result.done.find(d => d.symbol === 'dnpr');
    assert.equal(row.rows.length, 2);
    assert.notEqual(row.rows[0].province, row.rows[1].province);
});

test('OttomanBot expands on a DNPR symbol even when no DNPR matches its colours', () => {
    const P = contentTable(['ottomans', 'austria'], 'S4-08'), m = P.s.mats[0];
    m.bot = true; m.alliances = [];
    const before = m.towns.length;
    const result = P.R.secondary(P.s, { effects: { keys: ['dnpr'], colours: ['violet'] } }, 0, {});
    assert.equal(m.towns.length, before + 1);
    assert.equal(result.done.find(d => d.symbol === 'dnpr').rows.at(-1).realm, 'ottomans');
});

test('annexed OttomanBot loses unplayed events but not other cards or past discard', () => {
    const P = contentTable(['austria', 'ottomans'], 'S4-08');
    P.s.mats[1].bot = true; P.s.mats[0].annexed = ['ottomans'];
    P.s.eventDeck = { age: 1, draw: ['106-1', '156B', '11A-4', '12A-1'], discard: ['162B'] };
    P.s.eventDisplay = [{ id: '162B', faceUp: false }, { id: '11A-4', faceUp: true }];
    P.get('dropDefeatedOttomanEvents')(P.s);
    assert.equal(P.s.eventDeck.draw.includes('106-1'), false);
    assert.equal(P.s.eventDeck.draw.includes('156B'), false);
    assert.equal(P.s.eventDisplay.some(x => x.id === '162B'), false);
    assert.equal(P.s.eventDeck.discard.includes('162B'), true);
    assert.equal(P.R.eventDeck(P.s, 1, 1).some(id => id === '156B' || id === '106-1'), false);
});

test('OttomanBot wins immediately for owning Roma, regardless of prestige', () => {
    const P = contentTable(['ottomans', 'austria'], 'S4-08');
    P.s.mats[0].bot = true; P.s.mats[0].prestige = 0; P.s.mats[1].prestige = 100;
    P.s.mats[0].towns.push({ name: 'Roma', area: 'CENTRAL ITALY', size: 'large' });
    const r = P.run({ t: 'say', text: 'check' }); assert.equal(r.ok, true, r.reason);
    assert.equal(P.s.phase, 'over'); assert.equal(P.s.final.reason, 'ottoman-instant-win');
    assert.equal(P.s.final.winners.join(','), '0');
});

test('bot Military node 3 places a Battleground Claim and continues to war', () => {
    const P = contentTable(['england', 'france'], ''), m = P.s.mats[0], bot = P.get('EUBot');
    Object.assign(m, { bot: true, botPower: 20, botSpent: 0, botChart: 'military', claims: [], cores: [], alliances: [] });
    m.towns = [{ name: 'Bordeaux', area: 'AQUITAINE', size: 'large' }];
    m.armies = [{ where: 'AQUITAINE', onMap: true, units: [{ type: 'infantry', count: 20 }] }];
    P.s.mats[1].towns = [{ name: 'Toulouse', area: 'LANGUEDOC', size: 'large' }]; P.s.mats[1].armies = [];
    P.s.battleground = ['LANGUEDOC'];
    const first = bot.militaryPlan(P.s, 0); assert.equal(first.step, 'claim'); assert.equal(first.battleground, true);
    const r = P.run(bot.militaryMove(P.s, 0, first).cmd); assert.equal(r.ok, true, r.reason);
    assert.equal(m.claims.join(','), 'LANGUEDOC');
    const second = bot.militaryPlan(P.s, 0); assert.equal(second.step, 'declareWar'); assert.equal(second.realm, 'france');
});

test('OttomanBot siege assault occupies all hostile NPR provinces for one power', () => {
    const P = contentTable(['ottomans', 'austria'], 'S4-08'), m = P.s.mats[0];
    Object.assign(m, { bot: true, botPower: 4, botSpent: 0, occupied: [] });
    m.armies = [{ where: 'KURDISTAN', onMap: true, units: [{ type: 'infantry', count: 5 }] }];
    P.s.wars = [{ id: 'war', attacker: 'ottomans', defender: 'aq-qoyunlu', npr: true }]; P.s.turn.phase = 'income';
    const battle = { where: 'KURDISTAN', attacker: 0, defender: -1, nprUnits: 1, nprHits: 1, open: true };
    const r = P.get('finishBattle')(P.s, battle, null, null);
    assert.equal(r.log.data.assault.join(','), 'Mush,Urfa'); assert.equal(m.botSpent, 1);
    assert.equal(m.occupied.map(o => o.name).join(','), 'Mush,Urfa');
});

test('a PR receives the scenario Total Victory award exactly at peace settlement', () => {
    const P = contentTable(['austria', 'ottomans'], 'S4-08'), a = P.s.mats[0], b = P.s.mats[1];
    b.bot = true; b.armies = []; b.units = []; b.vassals = [];
    b.towns = [{ name: 'Edirne', area: 'MACEDONIA & THRACE', size: 'large', capital: true,
        occupiedBy: { seat: 0, realm: 'austria' } }];
    a.occupied = [{ name: 'Edirne', owner: 'ottomans', size: 'large' }];
    P.s.wars = [{ id: 'war', attacker: 'austria', defender: 'ottomans' }];
    assert.equal(P.R.warVictory(P.s, P.s.wars[0]).kind, 'total');
    const r = P.get('resolvePeaceTerms')(P.s, P.s.wars[0], a, 'ottomans', 'white');
    assert.equal(r.ok, true); assert.equal(r.log.data.prestige, 8);
});

test('S4-01 permits both printed orange DNPRs and honours an explicit subset', () => {
    const P = contentTable(['persia'], 'S4-01');
    const sc = P.R.scenarioOf(P.s);
    assert.deepEqual(sc.dynamicNprs.filter(r => r.colour === 'orange').map(r => r.realm).sort().join(','), 'austria,castile');
    P.s.phase = 'lobby';
    const r = P.run({ t: 'setDnprs', on: true }); assert.equal(r.ok, true, r.reason);
    assert.equal(P.R.tableScenario(P.s).dynamicNprs.filter(r => r.colour === 'orange').length, 2);
    assert.equal(P.R.tableScenario(P.s).dynamicNprs.find(r => r.realm === 'denmark').includeVassals, true);
    P.s.phase = 'play';
    const result = P.R.secondary(P.s, { effects: { keys: ['dnpr'], colours: ['orange'] } }, 0, {});
    const rows = result.done.find(d => d.symbol === 'dnpr').rows;
    assert.deepEqual(rows.map(row => row.realm).sort().join(','), 'austria,austria,castile,castile');
    P.s.phase = 'lobby';
    assert.equal(P.run({ t: 'setDnprs', on: false }).ok, true);
    assert.equal(P.R.tableScenario(P.s).dynamicNprs.length, 0);
});


test('S4-04 event references to the Emperor mean Austria without enabling HRE rules', () => {
    const P = contentTable(['papal-states'], 'S4-04');
    P.s.contentEvent = { actor: 0, id: 'fixture', memory: { root: {} } };
    assert.equal(P.get('scriptRealm')(P.s, 'emperor', { who: 'papal-states', scope: 'root' }), 'austria');
    assert.equal(P.get('emperorMat')(P.s), null);
    assert.equal(P.R.scenarioOf(P.s).rules.features.hre, false);
});

test('scheduled first card is Upcoming at the beginning of the Age', () => {
    const P = contentTable(['persia'], 'S4-01');
    P.s.turn.age = 1; P.get('syncPowerStruggleSchedule')(P.s);
    assert.equal(P.s.powerStruggles.upcoming, null);
    P.s.turn.age = 2; P.get('syncPowerStruggleSchedule')(P.s);
    assert.ok(['PS-3', 'PS-6'].includes(P.s.powerStruggles.upcoming));
    assert.equal(P.s.powerStruggles.active.length, 0);
    const first = P.s.powerStruggles.upcoming;
    P.get('syncPowerStruggleSchedule')(P.s);
    assert.equal(P.s.powerStruggles.upcoming, first, 'no reshuffle during the Age');
});

test('OttomanBot Total Victory is an immediate win, not a prestige comparison', () => {
    const P = contentTable(['ottomans', 'austria'], 'S4-08');
    const bot = P.s.mats[0], a = P.s.mats[1]; bot.bot = true; a.armies = []; a.units = []; a.vassals = [];
    a.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large', capital: true,
        occupiedBy: { seat: 0, realm: 'ottomans' } }];
    bot.occupied = [{ name: 'Wien', owner: 'austria', size: 'large' }];
    P.s.wars = [{ id: 'war', attacker: 'ottomans', defender: 'austria' }];
    assert.equal(P.R.warVictory(P.s, P.s.wars[0]).kind, 'total');
    const r = P.run({ t: 'say', text: 'check' }); assert.equal(r.ok, true, r.reason);
    assert.equal(P.s.final.reason, 'ottoman-instant-win'); assert.equal(P.s.final.winners.join(','), '0');
});

test('S4-08 total victory Prestige is awarded immediately, only once per war', () => {
    const P = contentTable(['austria', 'ottomans'], 'S4-08'), a = P.s.mats[0], b = P.s.mats[1];
    b.bot = true; b.armies = []; b.units = []; b.vassals = [];
    b.towns = [{ name: 'Edirne', area: 'MACEDONIA & THRACE', size: 'large', capital: true,
        occupiedBy: { seat: 0, realm: 'austria' } }];
    a.occupied = [{ name: 'Edirne', owner: 'ottomans', size: 'large' }]; a.prestige = 0;
    P.s.wars = [{ id: 'war', attacker: 'austria', defender: 'ottomans' }];
    assert.equal(P.run({ t: 'say', text: 'victory' }).ok, true); assert.equal(a.prestige, 8);
    assert.equal(P.run({ t: 'say', text: 'still victorious' }).ok, true); assert.equal(a.prestige, 8);
    const peace = P.get('resolvePeaceTerms')(P.s, P.s.wars[0], a, 'ottomans', 'white');
    assert.equal(peace.ok, true); assert.equal(peace.log.data.prestige, 0);
});

test('scripted S4-01 orange symbol queues two expansions for each printed DNPR', () => {
    const P = contentTable(['persia'], 'S4-01');
    P.s.contentEvent = { actor: 0, id: 'fixture', memory: { root: {} }, tasks: [], secondary: { done: [], refused: [] } };
    P.get('scriptSecondary')(P.s, { who: 'persia', scope: 'root', step: { op: 'secondarySymbol', symbol: 'dnpr', colours: ['orange'] } });
    const tasks = P.s.contentEvent.tasks.map(t => t.step);
    assert.equal(tasks.length, 4);
    assert.equal(tasks.map(t => t.ids.join(',')).sort().join(','), 'austria,austria,castile,castile');
    for (const task of P.s.contentEvent.tasks.splice(0)) P.get('scriptSecondary')(P.s, task);
    assert.ok(!P.s.contentEvent.question);
    const done = P.s.contentEvent.secondary.done;
    assert.equal(done.length, 4);
    assert.ok(done.some(r => r.province && P.s.dnprLand[r.province] === r.realm));
});

test('an old save waiting for a DNPR destination advances to the next real decision', () => {
    const P = contentTable(['persia'], 'S4-01');
    const task = {who:'persia',scope:'root',step:{op:'secondaryDNPR',symbol:'dnpr',colour:'orange',ids:['austria']}};
    const p = P.s.contentEvent = {version:P.get('EURulesData').EVENT.SCRIPT_VERSION,id:'fixture',actor:0,source:'procedure',
        tasks:[{...task, step:{op:'choice',choices:[{id:'yes',label:'Yes',steps:[]},{id:'no',label:'No',steps:[]}]}}],
        question:{task,kind:'choice'},qseq:1,memory:{root:{}},steps:[],secondary:{done:[],refused:[]}};
    P.R.resumeExpansion(P.s);
    assert.equal(p.secondary.done.length,1);
    assert.equal(p.question.task.step.op,'choice');
    P.R.resumeExpansion(P.s); assert.equal(p.secondary.done.length,1);
});

test('PSB-2 marks node-adjacent Areas and scores exclusive and insufficient presence', () => {
    const P = contentTable(['england', 'france'], '');
    const card = P.get('powerStruggleById')('PSB-2');
    const areas = P.get('powerStruggleAreas')(P.s, card);
    assert.ok(areas.includes('BENGAL')); assert.ok(areas.includes('JAVA')); assert.ok(areas.includes('KOREA'));
    const e = P.s.mats[0], f = P.s.mats[1];
    e.towns = [{ name: 'Bengal', area: 'BENGAL', size: 'small' }, { name: 'Java', area: 'JAVA', size: 'small' }];
    f.towns = [{ name: 'Korea', area: 'KOREA', size: 'small' }];
    e.vassals = []; f.vassals = []; e.prestige = 10; f.prestige = 10;
    P.s.powerStruggles.active = ['PSB-2'];
    const result = P.get('scorePowerStruggles')(P.s);
    const extra = result.rows.filter(r => r.why.includes('торгов'));
    assert.equal(extra.filter(r => r.realm === 'england' && r.prestige === 2).length, 2);
    assert.equal(extra.filter(r => r.realm === 'france' && r.prestige === -3).length, 1);
    assert.equal(extra.some(r => r.realm === 'france' && r.prestige === 2), false);
    assert.equal(extra.some(r => r.realm === 'england' && r.prestige < 0), false);
});

test('HRE & Italy off-map NPR Strength includes twice base manpower and on-map tax', () => {
    const P = contentTable(['milan'], 'S4-05'), npr = P.get('EUNpr');
    const tax = npr.provinces(P.s, 'france').reduce((n, p) => n + p.tax, 0);
    assert.equal(npr.strength(P.s, 'france'), 20 + tax);
    const Q = contentTable(['france'], 'S4-05'), qnpr = Q.get('EUNpr');
    assert.equal(qnpr.strength(Q.s, 'france'), qnpr.allProvinces(Q.s, 'france').reduce((n, p) => n + p.tax + qnpr.extraManpower(Q.s, p.name), 0));
});

test('Silk Route scores a unique unit leader and printed realm town thresholds', () => {
    const P = contentTable(['persia', 'muscovy'], 'S4-03'), [p, m] = [P.s.mats[0], P.s.mats[1]];
    p.towns = [{ name: 'Samarkand', area: 'SAMARKAND', size: 'small' }];
    m.towns = [{ name: 'Khiva', area: 'KHIVA', size: 'small' }, { name: 'Bukhara', area: 'SAMARKAND', size: 'small' }];
    p.armies = [{ where: 'SAMARKAND', units: [{ type: 'infantry', count: 3 }] }];
    m.armies = [{ where: 'KHIVA', units: [{ type: 'infantry', count: 2 }] }];
    P.s.powerStruggles.active = ['PS-4'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'persia' && r.prestige === 3 && r.why.includes('войск')));
    assert.ok(rows.some(r => r.realm === 'persia' && r.prestige === -3));
    assert.ok(!rows.some(r => r.realm === 'muscovy' && r.prestige < 0));
    P.s.powerStruggles.active = ['PS-4']; m.armies[0].units[0].count = 3;
    const tied = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!tied.some(r => r.why.includes('войск')));
});

test('Battleground vassals count once at half tax, not as full Towns too', () => {
    const P = contentTable(['austria'], ''), m = P.s.mats[0];
    holdings(P, [], ['Olomouc']);
    const rows = P.get('scoreBattleground')(P.s, 'BOHEMIA', P.get('EURulesData').POWER_STRUGGLE);
    const tax = rows.find(r => r.realm === m.id && r.why.startsWith('налог'));
    assert.equal(tax.why, 'налог в области: 0.5');
    assert.equal(tax.prestige, 1);
});

test('Pontic struggle ignores own printed cores and requires valid Towns in two Areas', () => {
    const P = contentTable(['muscovy'], ''), m = P.s.mats[0];
    const geo = P.get('EUGeography');
    const areas = P.get('powerStruggleAreas')(P.s, P.get('powerStruggleById')('PS-6'));
    const core = Object.values(geo.snapshot(P.s).provinces).find(p => areas.includes(p.area) && P.get('missionIsCore')(P.s, p.name, m.id, true));
    assert.ok(core, 'fixture needs a printed Muscovite core');
    const noncores = Object.values(geo.snapshot(P.s).provinces).filter(p => areas.includes(p.area) && !P.get('missionIsCore')(P.s, p.name, m.id, true));
    const one = noncores[0], two = noncores.find(p => p.area !== one.area);
    assert.ok(two); m.towns = [core, one]; m.vassals = []; m.prestige = 10;
    P.s.powerStruggles.active = ['PS-6'];
    let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === m.id && r.prestige === -3));
    const tax = rows.filter(r => r.realm === m.id && r.area === core.area && r.why.startsWith('налог'));
    if (core.area !== one.area) assert.equal(tax.length, 0, 'starting core contributes no tax');
    m.towns.push(two); P.s.powerStruggles.active = ['PS-6'];
    rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.realm === m.id && r.prestige < 0));
});

test('Holy League counts only same-faith Alliances, not marriages or other-faith allies', () => {
    const P = contentTable(['austria', 'ottomans'], ''), [a, o] = [P.s.mats[0], P.s.mats[1]];
    a.towns = [{ name: 'Pest', area: 'HUNGARIAN PLAIN', size: 'large' }]; a.vassals = [];
    o.towns = [{ name: 'Buda', area: 'HUNGARIAN PLAIN', size: 'small' }]; o.vassals = [];
    a.religion = 'catholic'; o.religion = 'muslim'; a.alliances = ['ottomans']; a.marriages = ['ottomans'];
    const cfg = P.get('EURulesData').POWER_STRUGGLE, card = P.get('powerStruggleById')('PSB-3');
    const rows = () => P.get('scoreBattleground')(P.s, 'HUNGARIAN PLAIN', cfg, card).filter(r => r.realm === a.id);
    assert.ok(!rows().some(r => r.why.includes('союз')));
    o.religion = 'catholic'; assert.ok(rows().some(r => r.why.includes('союз')));
    a.alliances = []; assert.ok(!rows().some(r => r.why.includes('союз')));
});

test('Italian Wars awards the Curia controller and checks distinct Town Areas', () => {
    const P = contentTable(['austria', 'france'], ''), [a, f] = [P.s.mats[0], P.s.mats[1]];
    a.towns = [{ name: 'Milano', area: 'LOMBARDY', size: 'large' }, { name: 'Parma', area: 'LOMBARDY', size: 'small' }];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' }]; a.vassals = []; f.vassals = [];
    P.s.curia.track = ['austria', 'austria', 'france']; P.s.powerStruggles.active = ['PSB-4'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === a.id && r.prestige === 2 && r.why.includes('курии')));
    assert.ok(rows.some(r => r.realm === a.id && r.prestige === -3));
    assert.ok(rows.some(r => r.realm === f.id && r.prestige === -3));
});

test('Balkans scores unit majority and realm Town count; Northern War checks Areas', () => {
    const P = contentTable(['ottomans', 'poland'], ''), [o, p] = [P.s.mats[0], P.s.mats[1]];
    o.towns = [{ name: 'Beograd', area: 'SERBIA & ALBANIA', size: 'small' }]; o.vassals = [];
    p.towns = [{ name: 'Kraków', area: 'WIELKOPOLSKA', size: 'large' }]; p.vassals = [];
    o.armies = [{ where: 'SERBIA & ALBANIA', units: [{ type: 'infantry', count: 4 }] }];
    p.armies = [{ where: 'MOLDAVIA', units: [{ type: 'infantry', count: 2 }] }];
    P.s.powerStruggles.active = ['PSB-1'];
    const balkans = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(balkans.some(r => r.realm === o.id && r.prestige === 3 && r.why.includes('войск')));
    assert.ok(balkans.some(r => r.realm === o.id && r.prestige === -3));
    assert.ok(balkans.some(r => r.realm === p.id && r.prestige === -3));
    p.towns = [{ name: 'Marienburg', area: 'PRUSSIA', size: 'small' },
        { name: 'Vilnius', area: 'LITHUANIA', size: 'large' }, { name: 'Riga', area: 'ESTONIA & LIVONIA', size: 'large' }];
    P.s.powerStruggles.active = ['PSB-6'];
    const north = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!north.some(r => r.realm === p.id && r.prestige < 0));
    p.towns.pop(); P.s.powerStruggles.active = ['PSB-6'];
    assert.ok(P.get('scorePowerStruggles')(P.s).rows.some(r => r.realm === p.id && r.prestige === -3));
});

test('Imperial Balance excludes starting cores and rewards sole qualifying Influence per NPR', () => {
    const P = contentTable(['austria', 'france'], ''), [a, f] = [P.s.mats[0], P.s.mats[1]];
    a.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large' }]; a.vassals = [];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' }]; f.vassals = [];
    a.influence = [{ area: 'bohemia', value: 3 }]; f.influence = [{ area: 'bohemia', value: 2 }];
    const E = P.get('EUNpr'); assert.ok(E.isNpr(P.s, 'bohemia'));
    assert.ok(E.provinces(P.s, 'bohemia').some(p => p.area === 'BOHEMIA'));
    const card = P.get('powerStruggleById')('PS-2'), cfg = P.get('EURulesData').POWER_STRUGGLE;
    assert.equal(P.get('scoreBattleground')(P.s, 'AUSTRIA', cfg, card).filter(r => r.realm === 'austria').length, 0);
    P.s.powerStruggles.active = ['PS-2'];
    let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'austria' && r.why.endsWith('bohemia') && r.prestige === 1));
    f.influence[0].value = 3; P.s.powerStruggles.active = ['PS-2'];
    rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.why.endsWith('bohemia')), 'two qualifying PRs invalidate exclusivity');
});

test('Napoleonic Wars excludes original Core Areas and awards one opponent-capital bonus', () => {
    const P = contentTable(['austria', 'france'], ''), [a, f] = [P.s.mats[0], P.s.mats[1]];
    a.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large', capital: true },
        { name: 'Milano', area: 'LOMBARDY', size: 'large' }]; a.vassals = [];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large', capital: true,
        occupiedBy: { seat: 0, realm: 'austria' } }]; f.vassals = [];
    a.occupied = [{ name: 'Paris', owner: 'france', size: 'large' }];
    const cfg = P.get('EURulesData').POWER_STRUGGLE, card = P.get('powerStruggleById')('PSB-9');
    assert.equal(P.get('scoreBattleground')(P.s, 'AUSTRIA', cfg, card).filter(r => r.realm === 'austria').length, 0);
    P.s.powerStruggles.active = ['PSB-9'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.equal(rows.filter(r => r.realm === 'austria' && r.why.includes('столица') && r.prestige === 5).length, 1);
    f.towns[0].occupiedBy = null; a.occupied = []; P.s.powerStruggles.active = ['PSB-9'];
    assert.ok(!P.get('scorePowerStruggles')(P.s).rows.some(r => r.why.includes('столица')));
});

test('Battleground tax follows Control under occupation, NPR occupation, and rebellion', () => {
    const P = contentTable(['austria', 'france'], ''), [a, f] = [P.s.mats[0], P.s.mats[1]], cfg = P.get('EURulesData').POWER_STRUGGLE;
    a.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large', occupiedBy: { seat: 1, realm: 'france' } }]; a.vassals = [];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' }]; f.vassals = [];
    f.occupied = [{ name: 'Wien', owner: 'austria', size: 'large' }];
    let rows = P.get('scoreBattleground')(P.s, 'AUSTRIA', cfg);
    assert.ok(!rows.some(r => r.realm === 'austria' && r.why.startsWith('налог')));
    assert.ok(rows.some(r => r.realm === 'france' && r.prestige === 2 && r.why.startsWith('налог')));
    assert.ok(!rows.some(r => r.why.includes('единственная')), 'both Town tokens remain present');
    a.towns[0].occupiedBy = null; a.towns[0].rebel = { units: 1 }; f.occupied = [];
    rows = P.get('scoreBattleground')(P.s, 'AUSTRIA', cfg);
    assert.ok(!rows.some(r => r.why.startsWith('налог')), 'rebels control the Province');
    f.occupied = [{ name: 'Praha', owner: 'npr', size: 'large' }];
    rows = P.get('scoreBattleground')(P.s, 'BOHEMIA', cfg);
    assert.ok(rows.some(r => r.realm === 'france' && r.why.startsWith('налог')));
});

test('Battleground diplomatic score is independent of holding a Town there', () => {
    const P = contentTable(['austria', 'france'], ''), [a, f] = [P.s.mats[0], P.s.mats[1]], cfg = P.get('EURulesData').POWER_STRUGGLE;
    a.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large' }]; a.vassals = [];
    f.towns = [{ name: 'Milano', area: 'LOMBARDY', size: 'large' }]; f.vassals = [];
    a.alliances = ['france']; a.marriages = [];
    const rows = P.get('scoreBattleground')(P.s, 'LOMBARDY', cfg);
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === 1 && r.why.includes('союз')));
    assert.ok(!rows.some(r => r.realm === 'austria' && r.why.startsWith('налог')));
    f.towns[0].rebel = { units: 1 };
    assert.ok(!P.get('scoreBattleground')(P.s, 'LOMBARDY', cfg).some(r => r.realm === 'austria' && r.why.includes('союз')));
});

test('Defying Destiny excludes starting Provinces and tests the Age multiplier against starting Tax Income', () => {
    const P = contentTable(['austria'], ''), a = P.s.mats[0];
    a.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large' }, { name: 'Praha', area: 'BOHEMIA', size: 'large' }];
    a.vassals = []; a.missionStart = { provinces: ['Wien'], taxes: { austria: 2 } }; a.prestige = 10;
    P.s.turn.age = 2; P.s.powerStruggles.active = ['PS-3'];
    let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.realm === 'austria' && r.area === 'AUSTRIA'));
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === 3 && r.why.includes('достигнута')));
    P.s.turn.age = 3; P.s.powerStruggles.active = ['PS-3'];
    rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === -3));
    a.towns.push({ name: 'Milano', area: 'LOMBARDY', size: 'large' });
    P.s.powerStruggles.active = ['PS-3']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === 3 && r.why.includes('достигнута')));
    P.s.turn.age = 4; P.s.powerStruggles.active = ['PS-3'];
    assert.ok(P.get('scorePowerStruggles')(P.s).rows.some(r => r.realm === 'austria' && r.prestige === -3));
});


test('S4-04 setup snapshots real opening Provinces and Tax Income for Defying Destiny', () => {
    const P = startScenario('S4-04'), florence = Object.values(P.s.mats).find(m => m.id === 'florence');
    assert.deepEqual([...florence.missionStart.provinces].sort(), ['Firenze', 'Pisa']);
    assert.equal(florence.missionStart.taxes.florence, 3);
    florence.towns = florence.towns.filter(t => t.name !== 'Firenze');
    P.s.turn.age = 2; P.s.powerStruggles.active = ['PS-3'];
    let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'florence' && r.prestige === -3));
    florence.towns.push({ name: 'Milano', area: 'LOMBARDY', size: 'large' },
        { name: 'Parma', area: 'LOMBARDY', size: 'small' });
    // Remove those pieces from the other PR before giving them to Florence.
    const milan = Object.values(P.s.mats).find(m => m.id === 'milan');
    milan.towns = milan.towns.filter(t => !['Milano', 'Parma'].includes(t.name));
    P.s.powerStruggles.active = ['PS-3']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'florence' && r.prestige === 3 && r.why.includes('достигнута')));
});

test('Power Struggle Town requirements include occupier Towns but not Vassals', () => {
    const P = contentTable(['france', 'austria'], ''), [f, a] = [P.s.mats[0], P.s.mats[1]];
    f.towns = [{ name: 'Bordeaux', area: 'AQUITAINE', size: 'small' }]; f.vassals = [];
    a.towns = [{ name: 'Milano', area: 'LOMBARDY', size: 'large', occupiedBy: { seat: 0, realm: 'france' } },
        { name: 'Verona', area: 'VENETIA', size: 'small', occupiedBy: { seat: 0, realm: 'france' } }];
    a.vassals = []; f.occupied = [{ name: 'Milano', owner: 'austria', size: 'large' }, { name: 'Verona', owner: 'austria', size: 'small' }];
    P.s.powerStruggles.active = ['PSB-4'];
    let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.realm === 'france' && r.prestige === -3), 'two occupied Areas satisfy the card');
    a.towns[1].occupiedBy = null; f.occupied.pop();
    f.vassals = [{ name: 'Brescia', area: 'VENETIA', size: 'small' }];
    P.s.powerStruggles.active = ['PSB-4']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'france' && r.prestige === -3), 'Vassal is not a Town');
});

test('Unit majorities do not count off-map Armies', () => {
    const P = contentTable(['austria', 'ottomans'], ''), [a, o] = [P.s.mats[0], P.s.mats[1]];
    a.armies = [{ where: 'MOLDAVIA', onMap: false, units: [{ type: 'infantry', count: 10 }] }];
    o.armies = [{ where: 'MOLDAVIA', units: [{ type: 'infantry', count: 2 }] }];
    P.s.powerStruggles.active = ['PSB-1'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'ottomans' && r.prestige === 3 && r.why.includes('войск')));
    assert.ok(!rows.some(r => r.realm === 'austria' && r.why.includes('войск')));
});

test('Distant Trade counts an occupied Town for the occupier as well as the underlying Town', () => {
    const P = contentTable(['england', 'france'], ''), [e, f] = [P.s.mats[0], P.s.mats[1]];
    e.towns = [{ name: 'London', area: 'SOUTHERN ENGLAND', size: 'large' }]; e.vassals = [];
    f.towns = [{ name: 'Bengal', area: 'BENGAL', size: 'small', occupiedBy: { seat: 0, realm: 'england' } }]; f.vassals = [];
    e.occupied = [{ name: 'Bengal', owner: 'france', size: 'small' }];
    P.s.powerStruggles.active = ['PSB-2'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.area === 'Indian Ocean' && r.prestige === 2), 'shared Town presence is not exclusive');
});

test('Battleground tax counts a Large Vassal as half its two-Tax Province', () => {
    const P = contentTable(['austria'], ''), a = P.s.mats[0], cfg = P.get('EURulesData').POWER_STRUGGLE;
    a.towns = []; a.vassals = [
        { name: 'Praha', area: 'BOHEMIA', size: 'large' },
        { name: 'Praha', area: 'BOHEMIA', size: 'large' },
        { name: 'Olomouc', area: 'BOHEMIA', size: 'small' },
    ];
    const rows = P.get('scoreBattleground')(P.s, 'BOHEMIA', cfg);
    const tax = rows.find(r => r.realm === 'austria' && r.why.startsWith('налог'));
    assert.equal(tax.why, 'налог в области: 1.5');
    assert.equal(tax.prestige, 2, 'round only after adding both Vassals');
});

test('face-up and scored struggles expose incomplete and provisional automation without leaking hidden cards', () => {
    const P = contentTable(['austria'], ''), a = P.s.mats[0];
    P.s.powerStruggles = { active: ['PS-1'], upcoming: 'PSB-2', draw: ['PS-5'], discard: [], dealt: true };
    const view = P.View.build(P.s, 0).powerStruggles;
    assert.equal(view.automation['PS-1'].manualCriteria, false);
    assert.equal(view.automation['PSB-2'].provisionalAreas, true);
    assert.equal(Object.hasOwn(view.automation, 'PS-5'), false);
    const result = P.get('scorePowerStruggles')(P.s);
    assert.equal(result.cards[0].automation.manualCriteria, false);
    a.missionStart = null; P.s.powerStruggles.active = ['PS-3'];
    const legacy = P.get('scorePowerStruggles')(P.s);
    assert.equal(legacy.cards[0].automation.missingStartingTax.join(','), 'austria');
});

test('Thirty Years War adjusts Authority before scoring Emperor and Allies', () => {
    const P = contentTable(['austria', 'france', 'poland'], ''), [a, f, p] = Object.values(P.s.mats);
    a.emperor = true; a.imperialAuthority = 3; f.alliances = ['austria']; p.alliances = [];
    for (const name of P.get('EURulesData').HRE.ELECTOR_AREAS) P.s.areaFaiths[name] = 'catholic';
    P.s.powerStruggles.active = ['PSB-5']; let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.equal(a.imperialAuthority, 4);
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === 4 && r.why.includes('Тридцатилетней')));
    assert.ok(rows.some(r => r.realm === 'france' && r.prestige === 2 && r.why.includes('Тридцатилетней')));
    assert.ok(!rows.some(r => r.realm === 'poland' && r.why.includes('Тридцатилетней')));
    for (const name of P.get('EURulesData').HRE.ELECTOR_AREAS) P.s.areaFaiths[name] = 'protestant';
    a.imperialAuthority = 3; P.s.powerStruggles.active = ['PSB-5']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.equal(a.imperialAuthority, 1);
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === -2 && r.why.includes('Тридцатилетней')));
    assert.ok(rows.some(r => r.realm === 'france' && r.prestige === -1 && r.why.includes('Тридцатилетней')));
});

test('The Deluge penalizes Poland for opponent Town tax and nearby PRs for insufficient Areas', () => {
    const P = contentTable(['poland', 'austria', 'france'], ''), [p, a, f] = Object.values(P.s.mats);
    p.towns = [{ name: 'Poznań', area: 'WIELKOPOLSKA', size: 'large' }]; p.vassals = [];
    a.towns = [{ name: 'Praha', area: 'BOHEMIA', size: 'large' }, { name: 'Königsberg', area: 'PRUSSIA', size: 'large' }]; a.vassals = [];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' }]; f.vassals = [];
    assert.ok(P.s.adjacency.WIELKOPOLSKA.includes('BOHEMIA'));
    P.s.powerStruggles.active = ['PSB-7']; const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'poland' && r.prestige === -2 && r.why.includes('соперников')));
    assert.ok(rows.some(r => r.realm === 'austria' && r.prestige === -3 && r.why.includes('Потопа')));
    assert.ok(!rows.some(r => r.realm === 'france' && r.prestige < 0));
    assert.equal(P.R.powerStruggleStatus(P.s, 'PSB-7').manualCriteria, false);
});

test('El Dorado compares Heavy Ships and net Treasury including Interest', () => {
    const P = contentTable(['england', 'france'], ''), [e, f] = [P.s.mats[0], P.s.mats[1]];
    e.armies = [{ where: 'CARIBBEAN SEA', units: [{ type: 'heavyShip', count: 2 }] }];
    f.armies = [{ where: 'CARIBBEAN SEA', units: [{ type: 'heavyShip', count: 1 }] }];
    e.ducats = 10; e.interest = [{}, {}]; f.ducats = 5; f.interest = [];
    P.s.powerStruggles.active = ['PS-5']; const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === 3 && r.why.endsWith('ships')));
    assert.ok(rows.some(r => r.realm === 'france' && r.prestige === -3 && r.why.endsWith('ships')));
    assert.ok(rows.some(r => r.realm === 'france' && r.prestige === 3 && r.why.endsWith('treasury')));
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === -3 && r.why.endsWith('treasury')));
});

test('Spanish Succession scores the two Castilian relations only once and counts areas', () => {
    const P = contentTable(['england', 'castile'], ''), [e, c] = [P.s.mats[0], P.s.mats[1]];
    e.towns = []; e.vassals = []; e.alliances = ['castile']; e.marriages = ['castile']; c.towns = []; c.vassals = [];
    P.s.powerStruggles.active = ['PSB-8']; let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.equal(rows.filter(r => r.realm === 'england' && r.why.includes('наследство')).length, 1);
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === -3));
    e.marriages = []; P.s.powerStruggles.active = ['PSB-8']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.realm === 'england' && r.why.includes('наследство')));
    assert.ok(P.get('powerStruggleNodeAreas')(P.s, 'N. America').length > 0, 'alias resolves node geography');
});

test('Seven Years War separately scores sole adjacent Towns and Ships', () => {
    const P = contentTable(['england', 'france'], ''), [e, f] = [P.s.mats[0], P.s.mats[1]];
    e.towns = [{ name: 'Bengal', area: 'BENGAL', size: 'small' }]; e.vassals = [];
    f.towns = []; f.vassals = [];
    e.armies = [{ where: 'INDIAN OCEAN', units: [{ type: 'heavyShip', count: 1 }] }]; f.armies = [];
    P.s.powerStruggles.active = ['PSB-10']; let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'england' && r.why.includes('городом') && r.prestige === 2));
    assert.ok(rows.some(r => r.realm === 'england' && r.why.includes('кораблём') && r.prestige === 2));
    f.armies = [{ where: 'INDIAN OCEAN', units: [{ type: 'lightShip', count: 1 }] }];
    P.s.powerStruggles.active = ['PSB-10']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.area === 'Indian Ocean' && r.why.includes('кораблём')));
});

test('Barbary Pirate Menace scores controlled Ports, Merchants, Pirates and Ships', () => {
    const P = contentTable(['england', 'ottomans'], ''), [e, o] = [P.s.mats[0], P.s.mats[1]];
    e.towns = [{ name: 'Roma', area: 'CENTRAL ITALY', size: 'large' }]; e.vassals = [];
    e.missionStart = { provinces: [], taxes: { england: 2 } }; e.religion = 'catholic';
    o.towns = []; o.vassals = []; o.missionStart = { provinces: [], taxes: { ottomans: 2 } }; o.religion = 'shia';
    e.armies = [{ where: 'CENTRAL MEDITERRANEAN', units: [{ type: 'lightShip', count: 2 }] }]; o.armies = [];
    P.s.trade.merchants = { 0: [{ id: 'merchant', node: 'genoa' }], 1: [] };
    P.s.trade.pirates = { genoa: 2 }; P.s.powerStruggles.active = ['PS-1'];
    let rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === 2 && r.why.startsWith('порты')));
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === 2 && r.why.startsWith('купцы')));
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === -4 && r.why.startsWith('пираты')));
    assert.ok(rows.some(r => r.realm === 'england' && r.prestige === 2 && r.why.startsWith('корабли')));
    assert.ok(rows.some(r => r.realm === 'ottomans' && r.prestige === 4 && r.why.startsWith('пираты')));
    e.missionStart.provinces = ['Roma']; P.s.powerStruggles.active = ['PS-1']; rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.realm === 'england' && r.why.startsWith('порты')), 'starting Ports excluded');
    assert.equal(P.R.powerStruggleStatus(P.s, 'PS-1').manualCriteria, false);
});

test('Thirty Years War does not alter Authority in a scenario without HRE', () => {
    const P = contentTable(['austria'], 'S4-04'), a = P.s.mats[0];
    a.emperor = true; a.imperialAuthority = 3; P.s.powerStruggles.active = ['PSB-5'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.equal(a.imperialAuthority, 3);
    assert.ok(!rows.some(r => r.why.includes('Тридцатилетней')));
});

test('unrecognized Trade Nodes never inherit unrelated node adjacency', () => {
    const P = contentTable(['england'], '');
    assert.equal(P.get('powerStruggleNodeAreas')(P.s, 'Unknown Trade Node').length, 0);
});

test('Power Struggle penalties can take Prestige below zero', () => {
    const P = contentTable(['england'], ''), m = P.s.mats[0];
    m.towns = []; m.vassals = []; m.prestige = 0;
    P.s.powerStruggles.active = ['PSB-6'];
    P.get('scorePowerStruggles')(P.s);
    // England is not named by this card; use one that names it.
    P.s.powerStruggles.active = ['PSB-8'];
    P.get('scorePowerStruggles')(P.s);
    assert.equal(m.prestige, -3);
});

test('Spanish Succession reads symmetric Castilian relations from either mat', () => {
    const P = contentTable(['england', 'castile'], ''), [e, c] = [P.s.mats[0], P.s.mats[1]];
    e.towns = []; e.vassals = []; c.towns = []; c.vassals = [];
    e.alliances = []; e.marriages = []; c.alliances = ['england']; c.marriages = ['england'];
    P.s.powerStruggles.active = ['PSB-8'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'england' && r.why.includes('наследство') && r.prestige === 3));
});

test('The Deluge does not treat vassals as Realm adjacency', () => {
    const P = contentTable(['poland', 'france'], ''), [p, f] = [P.s.mats[0], P.s.mats[1]];
    p.towns = [{ name: 'Poznań', area: 'WIELKOPOLSKA', size: 'large' }]; p.vassals = [];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' }];
    f.vassals = [{ name: 'Praha', area: 'BOHEMIA', size: 'large' }];
    P.s.powerStruggles.active = ['PSB-7'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.realm === 'france' && r.why.includes('Потопа')));
});

test('S4-04 excludes the Roma slot while Papal States is a PR', () => {
    const P = contentTable(['papal-states', 'florence', 'milan', 'savoy'], 'S4-04');
    const original = P.R.openingCuria;
    P.R.openingCuria = () => ({ id: 'S4-04', track: ['papal-states', 'florence'], roma: 'papal-states' });
    try {
        P.get('seatOpeningCuria')(P.s);
        assert.equal(P.s.curia.roma, '');
        assert.equal(P.s.curia.track[0], 'papal-states');
    } finally { P.R.openingCuria = original; }
});

test('The Deluge considers PRs sharing an Area with Poland adjacent', () => {
    const P = contentTable(['poland', 'austria'], ''), [p, a] = [P.s.mats[0], P.s.mats[1]];
    p.towns = [{ name: 'Poznań', area: 'WIELKOPOLSKA', size: 'large' }]; p.vassals = [];
    a.towns = [{ name: 'Kalisz', area: 'WIELKOPOLSKA', size: 'small' }]; a.vassals = [];
    P.s.powerStruggles.active = ['PSB-7'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(rows.some(r => r.realm === 'austria' && r.why.includes('Потопа') && r.prestige === -3));
});

test('HRE and Italy printed off-map fleets contribute to their actual sea zones', () => {
    const P = contentTable(['bavaria'], 'S4-05'), npr = P.get('EUNpr');
    const eng = npr.ncSources(P.s, 'england', 'DOGGERBANK');
    const channel = npr.ncSources(P.s, 'england', 'ENGLISH CHANNEL');
    assert.ok(eng.some(s => s.name === 'off-map:england:DOGGERBANK' && s.capacity === 3));
    assert.ok(channel.some(s => s.name === 'off-map:england:ENGLISH CHANNEL' && s.capacity === 5));
    assert.ok(!npr.ncSources(P.s, 'england', 'NORTH SEA').some(s => s.name.startsWith('off-map:')));
    assert.ok(!npr.ncSources(P.s, 'sweden', 'BALTIC SEA').some(s => s.name.startsWith('off-map:')));
    P.s.turn.startForces = [{ where: 'DOGGERBANK', sea: 1, enemies: ['england'] }];
    assert.ok(!npr.ncSources(P.s, 'england', 'DOGGERBANK').some(s => s.name.startsWith('off-map:')));
});

test('HRE and Italy off-map powers cannot be subjugated or have their capital occupied', () => {
    const P = contentTable(['bavaria'], 'S4-05'), mat = P.s.mats[0];
    const result = P.get('subjugation')(P.s, mat, 'france');
    assert.match(result.error, /заочные/);
    const war = { surrendered: null };
    assert.match(P.get('peaceTermReason')(P.s, war, mat.id, 'france', 'annexation'), /заочную столицу/);
    assert.equal(P.R.nprAllianceInfo(P.s, mat, 'france').price, 3);
});

test('Asian Continent adds Yarkand and Tibet without mutating the standard atlas', () => {
    const P = contentTable(['persia'], 'S4-03'), geo = P.get('EUGeography'), npr = P.get('EUNpr');
    assert.equal(geo.areaName('Yarkand', P.s), 'YARKAND');
    assert.equal(geo.province('Yarkand', P.s).area, 'YARKAND');
    assert.equal(geo.province('Tibet', P.s).area, 'TIBET');
    assert.equal(geo.province('Tibet', 1444), null);
    assert.ok(P.s.adjacency.YARKAND.includes('TIBET'));
    assert.ok(P.s.adjacency.TIBET.includes('CHENGDU'));
    assert.ok(!P.s.adjacency.SAMARKAND.includes('CHAGATAI'));
    assert.equal(npr.overlord(P.s, 'yarkand'), 'chagatai');
    assert.ok(npr.provinces(P.s, 'yarkand').some(p => p.name === 'Yarkand'));
    assert.ok(npr.provinces(P.s, 'tsang').some(p => p.name === 'Tibet'));
    assert.ok(npr.allProvinces(P.s, 'chagatai').some(p => p.name === 'Yarkand'));
    const standard = P.State.create({ scenario: 'S2-01' });
    assert.equal(geo.province('Tibet', standard), null);
    assert.equal(npr.isNpr(standard, 'tsang'), false);
    assert.equal(P.get('missionCoreOwner')(P.s, 'Tibet', true), 'tsang');
    assert.equal(P.R.setFaith(P.s, 'Tibet', 'shia'), 'TIBET');
    assert.equal(P.R.faithOf('Tibet', P.s), 'shia');
    assert.equal(P.R.faithOf('Tibet', standard), null);
    assert.ok(standard.adjacency.SAMARKAND.includes('CHAGATAI'));
});

test('S4-03 events treat the three printed Areas as land-adjacent to the off-map HRE', () => {
    const P = contentTable(['persia'], 'S4-03');
    const card = P.get('EU_DATA').events.cards.find(c => c.id === '23A-4');
    assert.ok(JSON.stringify(card).includes('religiousMigrations'));
    const possible = P.get('religiousMigrationAreas')(P.s);
    for (const area of ['ROYAL HUNGARY', 'MAZOVIA & MALOPOLSKA', 'PRUSSIA']) assert.ok(possible.includes(area), area);
    P.R.setFaith(P.s, 'PRUSSIA', 'protestant');
    assert.ok(!P.get('religiousMigrationAreas')(P.s).includes('PRUSSIA'));
});

test('Roma control transfers its Cardinal and prevents further regular Cardinals', () => {
    const P = contentTable(['france', 'castile'], 'S2-01'), [f, c] = [P.s.mats[0], P.s.mats[1]];
    f.religion = c.religion = 'catholic';
    f.towns = [{ name: 'Roma', area: 'CENTRAL ITALY', size: 'large' }]; f.vassals = [];
    c.towns = []; c.vassals = [];
    P.s.curia = { track: ['france', 'castile', 'france'], roma: 'castile', actions: 0, round: '', crusade: null };
    const previous = P.State.clone(P.s); previous.mats[0].towns = [];
    P.get('synchronizeRomaCardinal')(P.s, previous);
    assert.equal(P.s.curia.roma, 'france');
    assert.equal(P.s.curia.track.filter(x => x === 'france').length, 0);
    assert.equal(P.run({ t: 'cardinal', realm: 'france' }).ok, false);
    const beforeOccupation = P.State.clone(P.s);
    f.towns[0].occupiedBy = { realm: 'castile', seat: 1, size: 'large' };
    P.get('synchronizeRomaCardinal')(P.s, beforeOccupation);
    assert.equal(P.s.curia.roma, 'castile');
    assert.equal(P.s.curia.track.filter(x => x === 'castile').length, 0);
});

test('S4-04 Papal States may retain regular Cardinals while owning Roma', () => {
    const P = contentTable(['papal-states', 'florence'], 'S4-04'), papal = P.s.mats[0];
    papal.towns = [{ name: 'Roma', area: 'CENTRAL ITALY', size: 'large' }];
    papal.religion = 'catholic'; P.s.curia = { track: ['papal-states', 'florence'], roma: null };
    P.get('synchronizeRomaCardinal')(P.s, P.State.clone(P.s));
    assert.equal(P.s.curia.roma, null);
    assert.equal(P.s.curia.track[0], 'papal-states');
});

test('Battleground control respects a legacy separate Rebel Town marker', () => {
    const P = contentTable(['austria'], ''), mat = P.s.mats[0];
    mat.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large' }]; mat.vassals = [];
    mat.rebels = [{ name: 'Wien', area: 'AUSTRIA' }];
    const rows = P.get('scoreBattleground')(P.s, 'AUSTRIA', P.get('EURulesData').POWER_STRUGGLE);
    assert.ok(!rows.some(r => r.why.startsWith('налог')));
});

test('Religious Migrations only treats Owned Provinces as part of the Realm', () => {
    const P = contentTable(['france', 'austria'], ''), [f, a] = [P.s.mats[0], P.s.mats[1]];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' },
        { name: 'Lyon', area: 'BURGUNDY', size: 'small', occupiedBy: { realm: 'austria', seat: 1 } }];
    f.vassals = [{ name: 'Praha', area: 'BOHEMIA', size: 'large' }];
    f.rebels = []; f.colonies = []; a.towns = []; a.vassals = [];
    let areas = P.get('migrationOwnedAreas')(P.s, 'france');
    assert.ok(areas.includes('SEINE'));
    assert.ok(!areas.includes('BURGUNDY'));
    assert.ok(!areas.includes('BOHEMIA'));
    f.towns[0].rebel = { units: 1 };
    areas = P.get('migrationOwnedAreas')(P.s, 'france');
    assert.ok(!areas.includes('SEINE'));
});

test('loading an older Asian-board save applies only its replacement edges after hash verification', () => {
    const P = contentTable(['persia'], 'S4-03'), geo = P.get('EUGeography');
    P.s.adjacency = geo.adjacency();
    P.s.adjacency.BOHEMIA.push('CUSTOM EDGE');
    const saved = P.State.toSave(P.s, 10), loaded = P.State.fromSave(saved);
    assert.equal(loaded.ok, true);
    assert.ok(loaded.state.adjacency.YARKAND.includes('TIBET'));
    assert.ok(!loaded.state.adjacency.SAMARKAND.includes('CHAGATAI'));
    assert.ok(loaded.state.adjacency.BOHEMIA.includes('CUSTOM EDGE'));
    const bad = JSON.parse(saved); bad.state.adjacency.BOHEMIA.push('TAMPERED');
    assert.equal(P.State.fromSave(JSON.stringify(bad)).ok, false);
    const again = P.State.fromSave(P.State.toSave(loaded.state, 11));
    assert.equal(again.ok, true);
    assert.equal(again.state.adjacency.YARKAND.filter(a => a === 'TIBET').length, 1);
});

test('infectious spread excludes Muslim, unknown-faith and Distant Areas', () => {
    const P = contentTable(['austria'], ''), state = P.s;
    P.R.setFaith(state, 'BOHEMIA', 'protestant');
    P.R.setFaith(state, 'SAXONY', 'shia');
    P.R.setFaith(state, 'BAVARIA & SWABIA', null);
    P.R.setFaith(state, 'BENGAL', 'catholic');
    state.adjacency = { BOHEMIA: ['SAXONY', 'BAVARIA & SWABIA', 'BENGAL'] };
    const progress = { clusters: [{ faith: 'protestant', areas: ['BOHEMIA'] }], used: [], placed: [], revolution: false };
    const options = P.get('spreadChoices')(state, progress);
    assert.ok(!options.some(r => ['SAXONY', 'BAVARIA & SWABIA', 'BENGAL'].includes(r.area)));
});

test('HRE-Italy off-map NPR manpower can support a sea-adjacent land battle only once', () => {
    const P = contentTable(['milan'], 'S4-05'), npr = P.get('EUNpr');
    const source = 'off-map:manpower:aragon';
    const ordinary = npr.mcSources(P.s, 'aragon', 'LANGUEDOC');
    assert.ok(!ordinary.some(p => p.name === source), 'not a physical Province for normal recruitment');
    const battle = P.get('nprCapacitySources')(P.s, 'aragon', 'LANGUEDOC', false);
    assert.equal(battle.find(p => p.name === source)?.capacity, 6);
    P.get('consumeNprCapacity')(P.s, 'aragon', 'LANGUEDOC', false);
    assert.ok(!P.get('nprCapacitySources')(P.s, 'aragon', 'LOMBARDY', false).some(p => p.name === source));
    const standard = contentTable(['milan'], 'S2-01');
    assert.ok(!standard.get('nprCapacitySources')(standard.s, 'aragon', 'LANGUEDOC', false).some(p => p.name === source));
});

test('enemy Ships block sea-only off-map manpower support', () => {
    const P = contentTable(['milan'], 'S4-05');
    P.s.wars = [{ attacker: 'milan', defender: 'aragon', ended: false }];
    P.s.mats[0].armies = [{ where: 'GULF OF LION', onMap: true, units: [{ type: 'lightShip', count: 1 }] }];
    assert.ok(!P.get('nprCapacitySources')(P.s, 'aragon', 'LANGUEDOC', false)
        .some(p => p.name === 'off-map:manpower:aragon'));
});

test('event Cardinal gains cannot bypass Roma control or Catholic faith', () => {
    const P = contentTable(['france'], 'S2-01'), f = P.s.mats[0];
    f.towns = [{ name: 'Roma', area: 'CENTRAL ITALY', size: 'large' }];
    f.vassals = []; f.religion = 'catholic'; P.s.curia = { track: [], roma: 'france' };
    assert.equal(P.get('gainCardinal')(P.s, 'france').slot, 0);
    assert.equal(P.s.curia.track.length, 0);
    f.towns = []; f.religion = 'protestant';
    assert.equal(P.get('gainCardinal')(P.s, 'france').slot, 0);
    assert.equal(P.s.curia.track.length, 0);
});

test('Holy League treats Catholic and Counter-Reformed as the same faith, not Sunni and Shia', () => {
    const P = contentTable(['austria', 'france'], ''), [a, f] = [P.s.mats[0], P.s.mats[1]];
    a.towns = []; a.vassals = []; a.alliances = ['france'];
    f.towns = [{ name: 'Pest', area: 'HUNGARIAN PLAIN', size: 'large' }]; f.vassals = [];
    const cfg = P.get('EURulesData').POWER_STRUGGLE, card = P.get('powerStruggleById')('PSB-3');
    const bonus = () => P.get('scoreBattleground')(P.s, 'HUNGARIAN PLAIN', cfg, card)
        .some(r => r.realm === 'austria' && r.why.includes('союз'));
    a.religion = 'catholic'; f.religion = 'counter-reformed'; assert.equal(bonus(), true);
    a.religion = 'muslim'; f.religion = 'sunni'; assert.equal(bonus(), true);
    f.religion = 'shia'; assert.equal(bonus(), false);
});

test('Italian Wars never awards Curia control when the scenario disables the Curia', () => {
    const P = contentTable(['france'], 'S4-03'), mat = P.s.mats[0];
    P.s.curia = { track: ['france', 'france'], roma: null };
    mat.prestige = 0; P.s.powerStruggles.active = ['PSB-4'];
    const rows = P.get('scorePowerStruggles')(P.s).rows;
    assert.ok(!rows.some(r => r.why === 'контроль папской курии'));
});

test('Religious Migrations does not infer a Non-Protestant faith from an unknown Area', () => {
    const P = contentTable(['persia'], 'S4-03');
    P.R.setFaith(P.s, 'PRUSSIA', null);
    assert.ok(!P.get('religiousMigrationAreas')(P.s).includes('PRUSSIA'));
    P.R.setFaith(P.s, 'PRUSSIA', 'catholic');
    assert.ok(P.get('religiousMigrationAreas')(P.s).includes('PRUSSIA'));
});

test('Roma slot is lost when its holder loses the Papal Alliance', () => {
    const P = contentTable(['france'], 'S2-01'), f = P.s.mats[0];
    f.towns = [{ name: 'Paris', area: 'SEINE', size: 'large' }]; f.vassals = [];
    f.religion = 'catholic'; f.alliances = ['papal-states'];
    P.s.curia = { track: [], roma: 'france' };
    const before = P.State.clone(P.s); f.alliances = [];
    P.get('synchronizeRomaCardinal')(P.s, before);
    assert.equal(P.s.curia.roma, null);
});

test('a non-Catholic PR controlling Roma displaces a Cardinal based on an Alliance', () => {
    const P = contentTable(['france', 'austria'], 'S2-01'), [f, a] = [P.s.mats[0], P.s.mats[1]];
    f.towns = []; f.vassals = []; f.religion = 'catholic'; f.alliances = ['papal-states'];
    a.towns = []; a.vassals = []; a.religion = 'protestant';
    P.s.curia = { track: [], roma: 'france' };
    const before = P.State.clone(P.s);
    f.towns = [{ name: 'Roma', area: 'CENTRAL ITALY', size: 'large', occupiedBy: { seat: 1, realm: 'austria' } }];
    P.get('synchronizeRomaCardinal')(P.s, before);
    assert.equal(P.s.curia.roma, null);
});

test('Event non-Core selector respects secondary and newly acquired Cores', () => {
    const P = contentTable(['netherlands'], 'S2-01'), mat = P.s.mats[0];
    const geo = P.get('EUGeography');
    const make = name => { const p = geo.province(name, P.s); assert.ok(p, name); return { name: p.name, area: p.area, size: p.size }; };
    mat.towns = [make('Antwerpen'), make('Milano')]; mat.vassals = []; mat.colonies = []; mat.cores = [];
    P.s.contentEvent = { actor: 0, id: 'fixture', memory: { root: {} } };
    const task = { who: mat.id, scope: 'root' };
    const select = () => P.get('scriptSelect')(P.s, task, { kind: 'towns', owner: 'self', nonCore: true }).map(x => x.name);
    assert.equal(P.get('missionIsCore')(P.s, 'Antwerpen', mat.id), true, 'printed secondary Core');
    assert.equal(select().includes('Antwerpen'), false);
    assert.equal(select().includes('Milano'), true);
    mat.cores = [geo.province('Milano', P.s).area];
    assert.equal(select().includes('Milano'), false, 'acquired Core');
});

test('367B: each other PR chooses and investment refreshes the selected Merchant', () => {
    const P = contentTable(['france', 'england'], 'S3-01');
    const actor = P.s.mats[0], other = P.s.mats[1];
    P.s.turn.age = 3; actor.monarch.adm = 2; actor.prestige = 0; actor.ducats = 10;
    other.monarch.adm = 2; other.monarch.dip = 2; other.ducats = 12;
    const mark = P.s.turn.age + '.' + P.s.turn.round;
    P.R.merchantTable(P.s)[1] = [
        { id: 'one', node: 'North Sea', usedRound: mark },
        { id: 'two', node: 'English Channel', usedRound: mark },
    ];
    beginEvent(P, '367B');
    assert.equal(actor.monarch.adm, 4);
    let q = P.s.contentEvent.question;
    assert.equal(q.seat, 0); assert.equal(q.task.step.op, 'expand');
    const node = q.choices[0].id;
    success(answer(P, 'resolve', { pick: [node] }));
    assert.ok(P.s.trade.expanded.includes(node));
    q = P.s.contentEvent.question; assert.equal(q.seat, 1);
    success(answer(P, 'A')); assert.equal(other.ducats, 4);
    assert.equal(other.monarch.adm, 3); assert.equal(other.monarch.dip, 3);
    success(answer(P, 'merchant'));
    assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'two'));
    assert.equal(P.s.trade.merchants[1][0].usedRound, mark);
    assert.equal(P.s.trade.merchants[1][1].usedRound, '');
    assert.equal(actor.prestige, 1); assert.equal(actor.ducats, 13);
    finishChoices(P);
});

test('367B: local markets have no payment and do not reward the active PR', () => {
    const P = contentTable(['france', 'england'], 'S3-01');
    const actor = P.s.mats[0], other = P.s.mats[1];
    P.s.turn.age = 3; actor.prestige = 0; actor.ducats = 10;
    other.ducats = 0; other.prestige = 0;
    for (const town of other.towns) town.unrest = false;
    assert.ok(other.towns.length); other.towns[0].unrest = true;
    beginEvent(P, '367B');
    success(answer(P, 'resolve', { pick: [P.s.contentEvent.question.choices[0].id] }));
    // A costs eight Ducats the PR does not have (§16.3): with only "B" left the
    // option question is no choice at all — it resolved itself, effects included.
    assert.equal(other.prestige, -1); assert.equal(other.ducats, 2);
    assert.equal(other.towns[0].unrest, false);
    assert.equal(actor.prestige, 0); assert.equal(actor.ducats, 10);
    finishChoices(P);
});

for (const [id, age] of [['370B', 3], ['461B', 4]]) {
    test(id + ': coalition reprint selects rival, resolves sides and starts war', () => {
        const P = contentTable(['france', 'england', 'castile'], 'S3-01');
        P.s.turn.age = age;
        P.s.mats[0].prestige = 0; P.s.mats[0].monarch.mil = 2;
        P.s.mats[2].monarch.mil = 2;
        beginEvent(P, id);
        assert.equal(P.s.mats[0].prestige, 3);
        assert.equal(P.s.mats[0].monarch.mil, 6);
        assert.equal(P.s.contentEvent.question.seat, 0);
        assert.ok(P.s.contentEvent.question.choices.some(c => c.id === 'england'));
        success(answer(P, 'resolve', { pick: ['england'] }));
        assert.equal(P.s.contentEvent.question.seat, 2);
        success(answer(P, 'actor'));
        assert.equal(P.s.mats[2].monarch.mil, 3, 'one PR was on the opposite side');
        assert.ok(P.get('warBetween')(P.s, 'france', 'england'));
        assert.ok(P.get('warBetween')(P.s, 'castile', 'england'));
        finishChoices(P);
    });
}

test('coalition reprints keep their own printed secondary effects', () => {
    const P = contentTable(['france', 'england'], 'S3-01');
    const cards = P.get('EU_DATA').events.cards;
    const effects = id => P.get('eventEffects')(cards.find(c => c.id === id)).keys;
    assert.ok(effects('370B').includes('attrition'));
    assert.ok(effects('370B').includes('dnpr'));
    assert.ok(effects('461B').includes('pirates'));
    assert.equal(effects('461B').includes('attrition'), false);
});

test('14A-4 adjacency condition excludes Vassals and permits the marriage alternative', () => {
    const P = contentTable(['france', 'hungary'], 'S4-01');
    const geo = P.get('EUGeography'), france = P.s.mats[0], hungary = P.s.mats[1];
    const token = name => { const p = geo.province(name, P.s); assert.ok(p); return { name: p.name, area: p.area, size: p.size }; };
    P.s.contentEvent = { actor: 0, id: '14A-4', memory: { root: {} } };
    france.towns = [token('Paris')]; france.vassals = [token('Szabolcs')]; france.colonies = []; france.marriages = [];
    hungary.towns = [token('Pest')]; hungary.vassals = []; hungary.colonies = [];
    const task = { who: 'france', scope: 'root' }, condition = { any: [{ near: 'hungary' }, { married: 'hungary' }] };
    const eligible = () => P.get('scriptCondition')(P.s, task, condition);
    assert.equal(eligible(), false, 'a Vassal does not provide Realm adjacency');
    france.towns = [token('Szabolcs')]; france.vassals = [];
    assert.equal(eligible(), true, 'Provinces in the same Area are adjacent');
    france.towns[0].occupiedBy = { realm: 'hungary', seat: 1 };
    assert.equal(eligible(), false, 'an occupied Town is not owned');
    france.towns = [token('Paris')]; france.marriages = [{ realm: 'hungary' }];
    assert.equal(eligible(), true, 'marriage is an independent alternative');
});

test('124-1 B: political reforms benefit Hungary and the active player separately', () => {
    const P = contentTable(['france', 'hungary'], 'S4-01');
    P.s.mats[0].monarch.adm = 2; P.s.mats[1].monarch.adm = 2;
    beginEvent(P, '124-1', 'B');
    assert.equal(P.s.mats[1].monarch.adm, 3);
    assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'no'));
    assert.equal(P.s.mats[0].monarch.adm, 3);
    finishChoices(P);
});

test('219-2 B: the Bavarian loss and active player gain apply to different PRs', () => {
    const P = contentTable(['france', 'bavaria'], 'S4-05');
    P.s.turn.age = 2; P.s.mats[1].stability = 1; P.s.mats[1].advisors = [];
    P.s.mats[0].monarch.adm = 2;
    beginEvent(P, '219-2', 'B');
    assert.equal(P.s.mats[1].stability, 0);
    assert.equal(P.s.mats[0].monarch.adm, 4);
    finishChoices(P);
});

test('102-3: marriage selector permits PRs but requires Influence for an NPR', () => {
    const P = contentTable(['castile', 'france'], 'S4-01');
    P.s.contentEvent = { actor: 0, id: '102-3', memory: { root: {} } };
    const task = { who: 'castile', scope: 'root' };
    const choices = () => P.get('scriptSelect')(P.s, task, { kind: 'realms', playersOrInfluenced: true }).map(x => x.id);
    P.s.mats[0].influence = []; P.s.mats[0].marriages = [];
    assert.ok(choices().includes('france'));
    assert.equal(choices().includes('aragon'), false);
    P.s.mats[0].influence = [{ area: 'ARAGON', value: 1 }];
    assert.ok(choices().includes('aragon'));
});

test('219-2 A adopts Counter-Reformed faith before the optional Area change', () => {
    const P = contentTable(['france', 'bavaria'], 'S4-05');
    P.s.turn.age = 2; P.s.mats[1].religion = 'catholic';
    beginEvent(P, '219-2', 'A');
    assert.equal(P.s.mats[1].religion, 'counter-reformed');
    assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.contentEvent.question.choices.some(c => c.id === 'no'), true);
    finishChoices(P);
});

test('220-1 A changes Bohemia faith and gives the active player ADM', () => {
    const P = contentTable(['france', 'bohemia'], 'S4-05');
    P.s.turn.age = 2; P.s.mats[0].monarch.adm = 2;
    for (const t of P.s.mats[1].towns) t.unrest = false;
    beginEvent(P, '220-1', 'A');
    assert.equal(P.R.faithOf('BOHEMIA', P.s), 'catholic');
    finishChoices(P);
    assert.equal(P.s.mats[0].monarch.adm, 3);
    assert.equal(P.s.mats[1].towns.filter(t => t.unrest).length, Math.min(2, P.s.mats[1].towns.length));
});

test('Age II Reformation places Protestant faith, including in mixed-faith HRE areas', () => {
    const P = contentTable(['england','france']); P.s.turn.age = 2;
    const fallback = P.get('spreadChoices')(P.s,P.get('spreadStart')(P.s,false));
    assert.ok(fallback.length && fallback.every(r=>r.faith==='diverse'));
    P.R.setFaith(P.s,'BOHEMIA','diverse'); beginEvent(P,'23A-1'); finishChoices(P);
    const display = P.View.build(P.s,0).religion.faiths;
    for (const area of ['BOHEMIA','SAXONY','SWITZERLAND']) assert.equal(display[area],'protestant');
});

test('a numbered distant territory needs a province before it can be integrated', () => {
    const P = contentTable(['muscovy']); const m = P.s.mats[0]; m.monarch.adm = 5;
    const command = {t:'coreToken',area:'URAL'};
    assert.equal(P.run(command).ok,false); assert.equal(m.monarch.adm,5);
    m.colonies = [{area:'URAL',type:'small'}]; success(P.run(command));
    assert.ok(m.cores.includes('URAL')); assert.equal(m.monarch.adm,4);
});
