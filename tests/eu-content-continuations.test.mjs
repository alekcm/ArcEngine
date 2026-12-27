// Independent printed examples at the continuation/board/scenario boundaries.
// In particular, a registered program is NOT evidence that its choices work.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, startScenario, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';

const active = (P, seat = 0) => { P.s.turn.phase = 'action'; P.s.turn.seat = seat; P.s.mats[seat].hasPassed = false; };
function own(P, name, seat = 0) {
    const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
    for (const m of Object.values(P.s.mats)) { m.towns = m.towns.filter(t => t.name !== p.name); m.vassals = m.vassals.filter(t => t.name !== p.name); }
    P.s.mats[seat].towns.push({ name: p.name, area: p.area, size: p.size, unrest: false });
}
function hand(P, id, seat = 0) {
    const instance = 'boundary:' + id;
    P.s.hands[seat].push({ id, instance, paid: true });
    const face = P.get('EU_DATA').cards.cards.find(c => c.id === id);
    P.s.decks[face.deck].draw = P.s.decks[face.deck].draw.filter(c => c !== id);
    return instance;
}
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); assert.equal(saved.ok, true, saved.why);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function qcmd(P, reward, targets, action) {
    return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward,
        ...(targets ? { targets } : {}), ...(action ? { action } : {}) };
}

// 34A-1 names two Allies and then refers to those Allies, not just the last one.
test('34A-1: both selected Allies survive recipient-local memory and a real save/reload', () => {
    const P = contentTable(['france', 'castile']); P.s.opts.startYear = 1618; P.s.turn.age = 3;
    for (const m of Object.values(P.s.mats)) { m.alliances = []; m.influence = [{ area: 'SAXONY', value: 1 }, { area: 'BRANDENBURG', value: 1 }]; }
    beginEvent(P, '34A-1', 'A'); success(answer(P, 'yes'));
    success(answer(P, 'resolve', { pick: ['saxony', 'brandenburg-prussia'] }));
    const q = P.s.contentEvent.question, scope = q.task.scope;
    assert.deepEqual(plain(P.s.contentEvent.memory[scope].protestantAllies), ['saxony', 'brandenburg-prussia']);
    assert.ok(q.choices.some(c => c.id === 'BAVARIA & SWABIA'), 'a Claim next to Saxony, not only Brandenburg');
    assert.ok(q.choices.some(c => c.id === 'POMERANIA'), 'a Claim next to Brandenburg');
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    const Q = reload(P), cmd = qcmd(P, 'resolve', { pick: ['BAVARIA & SWABIA'] });
    reject(P, cmd, 1); success(P.run(cmd)); success(Q.run(cmd));
    assert.equal(P.s.contentEvent.question.seat, 1);
    assert.notEqual(P.s.contentEvent.question.task.scope, scope);
    assert.equal(P.s.contentEvent.memory[P.s.contentEvent.question.task.scope].protestantAllies, undefined);
    finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.ok(P.s.mats[0].claims.includes('BAVARIA & SWABIA'));
    assert.equal(P.s.mats[1].claims.includes('BAVARIA & SWABIA'), false);
    assert.equal(P.s.eventDeck.discard.filter(id => id === '34A-1').length, 1);
    reject(P, cmd);
});

for (const consent of ['no', 'yes']) test('211-1A: another PR alone decides consent (' + consent + '); State Religion is not Area faith', () => {
    const P = contentTable(['netherlands', 'england']); P.s.turn.age = 2;
    for (const m of Object.values(P.s.mats)) m.alliances = [];
    P.s.mats[1].religion = 'protestant';
    assert.equal(P.R.faithOf('EAST ANGLIA', P.s), 'catholic');
    const mil = P.s.mats[0].monarch.mil;
    beginEvent(P, '211-1', 'A'); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    const cmd = qcmd(P, consent), Q = reload(P);
    reject(P, cmd, 0); reject(P, { t: 'endTurn' }, 0);
    success(P.run(cmd, 1)); success(Q.run(cmd, 1)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(P.s.mats[0].alliances.includes('england'), consent === 'yes');
    assert.equal(P.s.mats[1].alliances.includes('netherlands'), consent === 'yes');
    assert.equal(P.s.mats[0].monarch.mil, mil + 2 + Number(consent === 'yes'));
    reject(P, cmd, 1);
});

test('105-2A: granted Recruit is immediate, validates its own action, survives reload, and advances only after the Event tail', () => {
    const P = contentTable(['muscovy', 'france']), m = P.s.mats[0];
    m.monarch.mil = 2; m.manpowerAvailable = 3; m.ducats = 20;
    beginEvent(P, '105-2', 'A'); success(answer(P, 'no')); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.kind, 'action');
    assert.equal(P.s.turn.seat, 0);
    reject(P, qcmd(P, 'perform', null, { t: 'research', idea: 'Tolerance' }));
    reject(P, qcmd(P, 'perform', null, { t: 'recruit', lines: [{ where: 'MOSCOW & RYAZAN', type: 'infantry', count: -1 }] }));
    const Q = reload(P), before = m.armies.flatMap(a => a.units).filter(u => u.type === 'infantry').reduce((n, u) => n + u.count, 0);
    const cmd = qcmd(P, 'perform', null, { t: 'recruit', lines: [{ where: 'MOSCOW & RYAZAN', type: 'infantry', count: 1 }] });
    success(P.run(cmd)); success(Q.run(cmd)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(m.monarch.mil, 6, 'the printed +4 MIL; the grant waives only the action activation');
    assert.equal(m.manpowerAvailable, 2);
    assert.equal(m.armies.flatMap(a => a.units).filter(u => u.type === 'infantry').reduce((n, u) => n + u.count, 0), before + 1);
    assert.equal(P.s.turn.seat, 1); assert.equal(m.eventsTaken, 1); reject(P, cmd);
});

test('province/Core caches are board-specific and equivalent to uncached reads for every Province in both editions', () => {
    const P = contentTable(), G = P.get('EUGeography'), N = P.get('EUNpr'), owner = P.get('missionCoreOwner');
    for (const year of [1444, 1618, 1444, 1618]) {
        const s = P.State.create({ startYear: year }), snap = G.snapshot(year);
        for (const a of snap.areas) assert.equal(G.areaName(a.name, s), G.resolveName(a.name, snap.areas.map(a => a.name), G.book().areaAliases));
        const book = P.get('EU_DATA')['holdings' + year].provinces;
        const canonical = new Map(Object.entries(book).map(([n, r]) => [G.provinceName(n, s), r]));
        for (const p of Object.values(snap.provinces)) assert.equal(owner(s, p.name, true), canonical.get(p.name) || null, year + '/' + p.name);
        const read = N.liveContext(s);
        for (const r of N.realms()) assert.deepEqual(plain(N.provinces(s, r.id, read)), plain(N.provinces(s, r.id)), year + '/' + r.id);
    }
});

test('live ownership/occupation/DNPR reads are invalidated by the next command and never reused across rooms', () => {
    const P = contentTable(), N = P.get('EUNpr'), Siege = P.get('EUSiege');
    const read = () => P.get('scriptProvinceRows')(P.s).find(p => p.name === 'Dresden');
    assert.equal(read().npr, 'saxony');
    own(P, 'Dresden'); success(P.run({ t: 'say', text: 'ownership changed' }));
    assert.equal(read().owner, 'austria');
    P.s.mats[0].towns.find(t => t.name === 'Dresden').occupiedBy = { seat: 1, realm: 'france', size: 'small' };
    P.s.mats[1].occupied = [{ name: 'Dresden', owner: 'austria' }]; success(P.run({ t: 'say', text: 'occupation changed' }));
    assert.equal(read().occupiedBy.realm, 'france');
    P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Dresden'); P.s.mats[1].occupied = [];
    P.s.dnprLand.Dresden = 'bohemia'; success(P.run({ t: 'say', text: 'DNPR changed' }));
    assert.equal(read().npr, 'bohemia');
    assert.equal(N.provinces(P.s, 'saxony').some(p => p.name === 'Dresden'), false);
    assert.equal(Siege.provinces(P.State.create({ scenario: 'S2-04' })).find(p => p.name === 'Osterode').npr, 'brandenburg-prussia');
    assert.equal(read().npr, 'bohemia');
});

test('S1-05: Spain I calls Spain II for zero Influence and cannot refuse its reciprocal CtA', () => {
    const P = startScenario('S1-05'), seat = +Object.keys(P.s.mats).find(k => P.s.mats[k].id === 'castile'), m = P.s.mats[seat]; active(P, seat);
    m.influence = []; P.s.wars = [{ id: 'spanish', attacker: 'castile', defender: 'france' }];
    P.s.pendingWar = { war: 'spanish', of: 'castile' };
    const old = m.manpowerAvailable;
    const result = success(P.run({ t: 'callToArms', realm: 'aragon' }, seat));
    assert.equal(result.result.log.data.price, 0); assert.equal(m.influence.length, 0);
    assert.ok(m.manpowerAvailable > old); assert.ok(m.activeAllies.includes('aragon'));
    P.s.wars = [{ id: 'spanish-reciprocal', attacker: 'aragon', defender: 'france' }];
    m.interregnum=false; // a legal Offensive CtA still needs a governing Ruler
    P.s.pendingWar={war:'spanish-reciprocal',of:'aragon',ally:'castile'};
    assert.match(reject(P, { t: 'ctaAnswer', from: 'aragon', accept: false }, seat).reason, /постоянный союз/);
    success(P.run({ t: 'ctaAnswer', from: 'aragon', accept: true }, seat));
    assert.ok(P.s.wars.some(w => [w.attacker, w.defender].includes('castile')));
});

test('S1-05: final scoring combines Spanish Flanders, current Areas and lost starting Areas; Dutch ownership is separate', () => {
    const P = startScenario('S1-05');
    P.s.scenarioStartAreas.aragon = ['FLANDERS & WALLONIA', 'NAPLES', 'ARAGON'];
    P.s.nprHoldings.aragon = ['Antwerpen', 'Brugge', 'Napoli'].map(name => { const p = P.get('EUGeography').province(name, P.s); return { name: p.name, area: p.area, size: p.size, tax: p.tax }; });
    const nl = +Object.keys(P.s.mats).find(k => P.s.mats[k].id === 'netherlands'); own(P, 'Gent', nl);
    const rows = P.R.standings(P.s);
    assert.equal(rows.find(r => r.realm === 'castile').parts.scenario, 3); // 2 + 2 - 1
    assert.equal(rows.find(r => r.realm === 'netherlands').parts.scenario, 1);
});

test('S2-05: Wien permits Humiliation only while Habsburg-owned; it is not a substitute capital for other peace terms', () => {
    const P = startScenario('S2-05'), m = P.s.mats[1], h = P.s.mats[2];
    assert.equal(m.id, 'france'); assert.equal(h.id, 'castile');
    m.armies = [{ where: 'AUSTRIA', units: [{ type: 'infantry', count: 4 }] }]; h.armies = [{ where: 'CASTILE', units: [{ type: 'infantry', count: 1 }] }];
    const war = { id: 'wien', attacker: m.id, defender: h.id }; P.s.wars = [war];
    m.occupied = [{ name: 'Wien', owner: h.id }];
    h.towns.find(t => t.name === 'Wien').occupiedBy = { seat: 1, realm: m.id, size: 'large' };
    assert.equal(P.R.peaceCheck(P.s, war, m.id, 'humiliation').ok, true);
    assert.equal(P.R.peaceCheck(P.s, war, m.id, 'conversion').ok, false);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    const before = m.prestige; success(P.run({ t: 'peace', realm: h.id, term: 'humiliation' }, 1)); assert.ok(m.prestige > before);
    P.s.wars = [war]; own(P, 'Wien', 3); m.occupied = [{ name: 'Wien', owner: 'papal-states' }];
    assert.equal(P.R.peaceCheck(P.s, war, m.id, 'humiliation').ok, false);
});

test('S2-05: religious final scoring deduplicates Areas and awards 3 instead of 2 for Electors', () => {
    const P = startScenario('S2-05');
    for (const a of P.get('EUGeography').snapshot(P.s).areas) P.s.areaFaiths[a.name] = 'orthodox';
    Object.assign(P.s.areaFaiths, { NORTHUMBRIA: 'catholic', 'EAST ANGLIA': 'protestant', LOIRE: 'catholic', SEINE: 'protestant', SAXONY: 'catholic', BOHEMIA: 'protestant' });
    const scores = () => Object.fromEntries(P.R.standings(P.s).map(r => [r.realm, r.parts.scenario]));
    assert.deepEqual(scores(), { 'papal-states': 8, brandenburg: 6, england: 2, castile: 2, france: 0, ottomans: 0 });
    P.s.areaFaiths.BOHEMIA = 'counter-reformed'; const next = scores();
    assert.equal(next['papal-states'], 11); assert.equal(next.brandenburg, 3); assert.equal(next.castile, 4);
});

for (const returned of [false, true]) test('S2-06: Edirne may be annexed only with all Greece/Thrace (' + (returned ? 'returned Province' : 'complete') + ')', () => {
    const P = startScenario('S2-06'), m = P.s.mats[0], other = P.s.mats[1];
    own(P, 'Athína'); m.armies = [{ where: 'MACEDONIA & THRACE', units: [{ type: 'infantry', count: 4 }] }]; other.armies = [];
    m.occupied = ['Edirne', 'Selanik', 'Yanya'].map(name => ({ name, owner: other.id }));
    for (const o of m.occupied) other.towns.find(t => t.name === o.name).occupiedBy = { seat: 0, realm: m.id, size: 'small' };
    P.s.wars = [{ id: 'edirne', attacker: m.id, defender: other.id }];
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    success(P.run({ t: 'peace', realm: other.id, term: 'board', giveBack: returned ? ['Yanya'] : [] }));
    assert.equal(m.towns.some(t => t.name === 'Edirne'), !returned);
    const capital = other.towns.find(t => t.capital);
    assert.equal(capital.name, returned ? 'Edirne' : 'Hüdavendigar');
    assert.equal(P.get('capitalOf')(other), capital.area, 'all rule readers must use the new capital');
    assert.equal(other.towns.filter(t => t.capital).length, 1);
});

test('S2-06: escalating Bot income is paid once in Phase 4, not again in Cleanup', () => {
    const P = startScenario('S2-06'), human = P.s.mats[0], bot = P.s.mats[1];
    human.towns = []; human.vassals = [];
    for (const name of ['Paris', 'Madrid', 'Wien', 'Roma', 'Venezia']) own(P, name);
    assert.equal(P.get('EUBudget').taxIncome(human).ducats, 10);
    P.s.turn.phase = 'income'; const Q = reload(P); Q.s.opts.scenario = 'S2-01';
    success(P.run({ t: 'collect' }, 1)); success(Q.run({ t: 'collect' }, 1));
    assert.equal(bot.botPower, Q.s.mats[1].botPower + 1);
    reject(P, { t: 'collect' }, 1);
    const delta = bot.botPower - Q.s.mats[1].botPower;
    P.R.endRoundBots(P.s); Q.R.endRoundBots(Q.s);
    assert.equal(bot.botPower - Q.s.mats[1].botPower, delta);
});

test('S2-06: fully annexing Austria dissolves the HRE permanently, including later commands and Event targeting', () => {
    const P = startScenario('S2-06'), N = P.get('EUNpr');
    for (const p of N.provinces(P.s, 'austria')) own(P, p.name);
    active(P); success(P.run({ t: 'say', text: 'Austria annexed' }));
    assert.equal(P.s.hreReligion, 'dissolved'); assert.equal(P.s.nprEmpire, null);
    assert.match(reject(P, { t: 'nprEmperor', roll: 6 }).reason, /распущена/);
    assert.equal(P.R.capitalInHre(P.s, P.s.mats[0]), false);
    assert.equal(P.R.areaLeftHre(P.s, 'AUSTRIA'), true);
});

test('Subjugation: rival Influence and Marriage credits are paid exactly; a 1-tax Ally can be directly annexed', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0];
    m.alliances = ['saxony']; m.marriages = ['saxony']; m.influence = [{ area: 'SAXONY', value: 4 }];
    P.s.mats[1].influence = [{ area: 'SAXONY', value: 1 }];
    const plan = P.get('subjugation')(P.s, m, 'saxony'); assert.equal(plan.price, 3); // 3 tax + 1 rival - 1 marriage
    P.s.wars = [{ id: 'target-at-war', attacker: 'saxony', defender: 'bohemia' }];
    assert.match(reject(P, { t: 'subjugate', realm: 'saxony' }).reason, /мире/); P.s.wars = [];
    success(P.run({ t: 'subjugate', realm: 'saxony', targets: { pay: ['SAXONY', 'SAXONY', 'SAXONY'] } }));
    assert.equal(m.influence.find(i => i.area === 'SAXONY').value, 1); assert.equal(m.vassals.length, 3);
    active(P); m.alliances = ['ulm']; m.marriages = []; m.influence = [{ area: 'BAVARIA & SWABIA', value: 1 }]; P.s.mats[1].influence = [];
    success(P.run({ t: 'subjugate', realm: 'ulm', mode: 'annex' })); assert.ok(m.towns.some(t => t.name === 'Ulm'));
});

test('DIP-07: dependent payments are conditional, private, atomic, survive reload, and consume the card only once', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0];
    m.alliances = ['venice']; m.marriages = ['venice']; P.s.mats[1].influence = [];
    m.influence = [{ area: 'VENETIA', value: 5 }, { area: 'LOMBARDY', value: 2 }, { area: 'DALMATIA', value: 2 }, { area: 'AEGEAN ARCHIPELAGO', value: 3 }];
    own(P, 'Creta', 1); // Naxos is no longer in an Area of the married target.
    const instance = hand(P, 'DIP-07-1'), variants = P.View.build(P.s, 0).hand.find(c => c.instance === instance).play.variants;
    assert.equal(P.View.build(P.s, 1).hand.some(c => c.instance === instance), false);
    const v = variants.find(v => v.id === 'venice:vassalize'), target = v.choices.find(c => c.key === 'pay:naxos');
    assert.deepEqual(plain(target.when), { key: 'vassal:naxos', value: 'take' });
    const targets = Object.fromEntries(v.choices.filter(c => !c.when).map(c => [c.key, c.key.startsWith('vassal:') ? ['take'] : ['VENETIA', 'VENETIA', 'VENETIA', 'VENETIA', 'LOMBARDY']]));
    targets['pay:naxos'] = ['AEGEAN ARCHIPELAGO'];
    const cmd = { t: 'playCard', instance, reward: v.id, targets };
    reject(P, { ...cmd, targets: { ...targets, 'vassal:naxos': ['none'] } });
    reject(P, { ...cmd, targets: { ...targets, 'pay:naxos': ['SAXONY'] } });
    const Q = reload(P); success(P.run(cmd)); success(Q.run(cmd));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.ok(m.vassals.some(t => t.name === 'Naxos')); assert.equal(m.influence.find(i => i.area === 'AEGEAN ARCHIPELAGO').value, 2);
    assert.equal(P.s.decks.DIP.discard.filter(id => id === 'DIP-07-1').length, 1); reject(P, cmd);
});

test('Subjugation never vassalizes the Pope or the current Emperor', () => {
    const P = startScenario('S2-06'); active(P); const m = P.s.mats[0];
    m.alliances = ['papal-states', 'austria'];
    for (const realm of m.alliances) assert.match(reject(P, { t: 'subjugate', realm }).reason, /нельзя вассализировать/);
});

test('Military Reforms: an on-display MIL Idea costs 2 MIL/two uses, and the final use discards exactly once', () => {
    const P = contentTable(), m = P.s.mats[0]; m.monarch.mil = 8; m.display = [{ id: 'MIL-05-1', uses: 4, used: 2 }];
    const v = P.R.displayDecisions(P.s, 0)[0].decision.variants.find(v => v.id === 'innovation'), id = v.choices[0].options[0];
    const before = m.prestige; success(P.run({ t: 'useDisplay', id: 'MIL-05-1', reward: 'innovation', targets: { pick: [id] } }));
    assert.ok(m.ideas.includes(id)); assert.equal(m.monarch.mil, 6); assert.ok(m.prestige > before);
    assert.equal(m.display.length, 0); assert.equal(P.s.decks.MIL.discard.filter(id => id === 'MIL-05-1').length, 1);
});
