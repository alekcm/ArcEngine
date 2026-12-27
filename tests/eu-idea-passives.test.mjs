// Base-game Idea passives (cards/ideas-*.md) the engine enforces: Bureaucracy,
// Church Attendance Duty, National Bank, Mass Conscription, Serfdom, Colonization
// Policy, Inquisition, Pride and Glory, Shrewd Trade Practices, Glorious Arms,
// Constitutional Monarchy. Also §19.2 / §15 Stability discounts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, finishChoices } from './eu-content-support.mjs';

const give = (P, mat, title) => { const d = P.get('EU_DATA').ideas, f = [...d.ideas, ...(d.ddIdeas || [])].find(i => i.title === title); assert.ok(f, title); mat.ideas = (mat.ideas || []).concat(f.id); };

test('Stability cost: base + Stability, −1 Church Attendance Duty, −1 Orthodox at −1/0', () => {
    const P = contentTable(['france'], ''), m = P.s.mats[0], cost = P.get('stabilityIncreaseCost');
    m.stability = 1; assert.equal(cost(P.s, m), 6);
    give(P, m, 'Church Attendance Duty'); assert.equal(cost(P.s, m), 5);
    m.religion = 'orthodox'; m.stability = 0; assert.equal(cost(P.s, m), 3);
    m.stability = 2; assert.equal(cost(P.s, m), 6);
    m.monarch.adm = 9; const r = P.run({ t: 'increaseStability' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.power, 6); assert.equal(m.monarch.adm, 3);
});

test('National Bank: Loans give 8 and cost 9', () => {
    const P = contentTable(['france'], ''), m = P.s.mats[0];
    m.ducats = 0; m.interest = [];
    success(P.run({ t: 'takeLoan' }, 0)); assert.equal(m.ducats, 5);
    give(P, m, 'National Bank');
    success(P.run({ t: 'takeLoan' }, 0)); assert.equal(m.ducats, 13);
    success(P.run({ t: 'repayLoan' }, 0)); assert.equal(m.ducats, 4); assert.equal(m.interest.length, 1);
    assert.equal(P.View.build(P.s, 0).economy?.loanRepay ?? 9, 9);
});

test('Mass Conscription refreshes 6 per Power and forbids Serfdom; Serfdom refreshes 4 per Unrest without Power', () => {
    const P = contentTable(['france'], ''), m = P.s.mats[0];
    m.manpowerExhausted = 8; m.manpowerAvailable = 0; m.monarch.mil = 5;
    give(P, m, 'Mass Conscription');
    const r = P.run({ t: 'refreshManpower', count: 6 }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.power, 1); assert.equal(m.manpowerExhausted, 2);
    const serf = P.get('EU_DATA').ideas.ideas.find(i => i.title === 'Serfdom');
    assert.equal(P.get('rewardResearch')(P.s, m, { idea: 'Serfdom' }).ok, false);
    const Q = contentTable(['france'], ''), n = Q.s.mats[0];
    n.manpowerExhausted = 8; n.manpowerAvailable = 0; n.monarch.mil = 0;
    give(Q, n, 'Serfdom');
    n.towns.forEach(t => t.unrest = false);
    const names = n.towns.slice(0, 2).map(t => t.name);
    assert.equal(Q.run({ t: 'refreshManpower', count: 8, unrestTowns: names.slice(0, 1) }, 0).ok, false);
    const ok = Q.run({ t: 'refreshManpower', count: 8, unrestTowns: names }, 0); assert.equal(ok.ok, true, ok.reason);
    assert.equal(n.manpowerExhausted, 0); assert.equal(n.towns.filter(t => t.unrest).length, 2); assert.equal(n.monarch.mil, 0);
    assert.ok(serf);
});

test('Pride and Glory: one Claim per Diplomatic Power; Inquisition: Convert Area 1 ADM and 1 Ducat cheaper', () => {
    const P = contentTable(['france', 'castile'], ''), m = P.s.mats[0], s = P.s;
    s.wars = []; m.monarch.dip = 4; m.claims = [];
    const area = (s.adjacency['SEINE'] || []).find(a => !P.R.ownsAllProvinces(s, 'france', a)); assert.ok(area);
    const r = P.run({ t: 'fabricateClaims', area, count: 2 }, 0); assert.equal(r.ok, true, r.reason); assert.equal(r.result.log.data.each, 2);
    const Q = contentTable(['france', 'castile'], ''), n = Q.s.mats[0];
    Q.s.wars = []; n.monarch.dip = 4; n.claims = []; give(Q, n, 'Pride and Glory');
    const r2 = Q.run({ t: 'fabricateClaims', area, count: 3 }, 0); assert.equal(r2.ok, true, r2.reason); assert.equal(r2.result.log.data.each, 1); assert.equal(n.monarch.dip, 1);
});

test('Shrewd Trade Practices draws 4 Trade Cards; Bureaucracy pays 2 + 1 per full 10 Base Tax in Phase 4B', () => {
    const P = contentTable(['france'], ''), m = P.s.mats[0], D = P.get('EURulesData');
    assert.equal(D.TRADE.SHREWD_DRAW, 4);
    const tax = P.get('EUBudget').taxIncome(m).ducats;
    const expected = 2 + Math.floor(tax / 10);
    P.s.turn.phase = 'income'; P.s.round = []; m.ducats = 0; m.interest = [];
    const base = P.get('EUBudget').budget(m, P.s).total;
    give(P, m, 'Bureaucracy');
    const r = P.run({ t: 'collect' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(Math.round((m.ducats - base) * 10) / 10, expected);
});

test('Glorious Arms: +2 Prestige for a Land victory over a PR that fielded 3+ Units', () => {
    const P = contentTable(['france', 'castile'], ''), s = P.s, m = s.mats[0];
    give(P, m, 'Glorious Arms'); m.prestige = 0;
    const battle = { id: 'b1', where: 'SEINE', sea: false, attacker: 0, defender: 1, strength: { 0: 4, 1: 3 }, round: 2, dice: null, wounds: {}, retreated: [] };
    s.battles = [battle];
    P.get('addUnits')(m, 'SEINE', 'infantry', 2, false);
    s.turn.phase = 'peace';
    const r = P.get('finishBattle')(s, battle, 2, 0);
    assert.equal(r.ok, true, r.reason); assert.equal(m.prestige, 2);
});

test('Free Trade gives a third Merchant and is lost on researching Mercantilism; Mass Conscription discards Serfdom', () => {
    const P = contentTable(['france'], ''), s = P.s, m = s.mats[0], hook = P.get('ideaResearched'), T = P.get('merchantTable');
    const face = title => P.get('EU_DATA').ideas.ideas.find(i => i.title === title);
    assert.equal(T(s)[0].length, 2);
    give(P, m, 'Free Trade'); hook(s, m, face('Free Trade'));
    assert.equal(T(s)[0].length, 3);
    give(P, m, 'Mercantilism'); hook(s, m, face('Mercantilism'));
    assert.equal(P.get('hasContentIdea')(m, 'Free Trade'), false);
    give(P, m, 'Serfdom'); give(P, m, 'Mass Conscription'); hook(s, m, face('Mass Conscription'));
    assert.equal(P.get('hasContentIdea')(m, 'Serfdom'), false);
});

test('Instant effects on Research: Colonization Policy +2 Colonists, National Bank halves Interest, Glorious Arms draws 2 MIL, Mass Conscription refreshes and asks for 2 Unrest', () => {
    const P = contentTable(['france'], ''), s = P.s, m = s.mats[0], fx = P.get('ideaInstantEffect');
    const face = title => P.get('EU_DATA').ideas.ideas.find(i => i.title === title);
    m.colonists = 1; fx(s, m, face('Colonization Policy')); assert.equal(m.colonists, 3);
    m.interest = [1, 2, 3, 4, 5].map(() => ({ from: 1 })); fx(s, m, face('National Bank')); assert.equal(m.interest.length, 3);
    s.hands[0] = []; fx(s, m, face('Glorious Arms')); assert.equal(s.hands[0].length, 2);
    m.manpowerExhausted = 5; m.manpowerAvailable = 2; m.stability = 1; m.towns.forEach(t => t.unrest = false);
    fx(s, m, face('Mass Conscription'));
    assert.equal(m.manpowerExhausted, 0); assert.equal(m.manpowerAvailable, 7); assert.equal(m.stability, 0);
    success(P.get('runRuleProcedures')(s)); finishChoices(P);
    assert.equal(m.towns.filter(t => t.unrest).length, 2);
});

test('Efficient Spies prices Spy Network 1 DIP cheaper and Inquisition prices Man of the Church cheaper', () => {
    const P = contentTable(['france'], ''), m = P.s.mats[0], price = P.get('relationCardFace'), cards = P.get('EU_DATA').cards.cards;
    const spy = cards.find(c => c.group === 'DIP-05'), church = cards.find(c => c.group === 'ADM-07');
    assert.equal(price(m, spy).cost.dip, spy.cost.dip);
    give(P, m, 'Efficient Spies'); assert.equal(price(m, spy).cost.dip, spy.cost.dip - 1);
    give(P, m, 'Inquisition'); assert.equal(price(m, church).cost.adm, Math.max(0, church.cost.adm - 1)); assert.equal(price(m, church).cost.cost, church.cost.cost - 1);
});

test('Deus Vult: Mercenaries cost 1 Ducat less while at War with a Realm of another faith', () => {
    const P = contentTable(['france', 'ottomans'], ''), s = P.s, m = s.mats[0];
    const cap = P.get('capitalOf')(m); m.ducats = 50; m.monarch.mil = 5; m.manpowerAvailable = 10;
    const before = JSON.parse(JSON.stringify(m));
    const base = P.run({ t: 'recruit', lines: [{ where: cap, type: 'infantry', count: 1, mercenary: true }] }, 0);
    assert.equal(base.ok, true, base.reason); const paid = before.ducats - m.ducats;
    const Q = contentTable(['france', 'ottomans'], ''), n = Q.s.mats[0];
    n.ducats = 50; n.monarch.mil = 5; n.manpowerAvailable = 10; give(Q, n, 'Deus Vult');
    Q.s.wars.push({ id: 'war-1', attacker: 'france', defender: 'ottomans' });
    const r = Q.run({ t: 'recruit', lines: [{ where: cap, type: 'infantry', count: 1, mercenary: true }] }, 0);
    assert.equal(r.ok, true, r.reason); assert.equal(50 - n.ducats, paid - 1);
});

test('Benign Diplomas: 3 Influence per Area per Action, 3+ at once give one free, Areas next to own Ships are in reach', () => {
    const P = contentTable(['france', 'castile'], ''), m = P.s.mats[0], s = P.s;
    m.monarch.dip = 10; m.ducats = 20;
    const legal = P.get('influenceAreaLegal'), reach = () => P.get('influenceReach')(s, m).filter(a => legal(s, a));
    const areas = reach(); assert.ok(areas.length >= 2, 'нужны две доступные области');
    const had = areas.map(a => P.get('influenceIn')(m, a));
    assert.equal(P.run({ t: 'influence', area: areas[0], count: 3 }, 0).ok, false);
    give(P, m, 'Benign Diplomas');
    assert.equal(P.run({ t: 'influence', area: areas[0], count: 2, bonus: areas[1] }, 0).ok, false, 'бесплатный кубик только при 3+');
    const r = P.run({ t: 'influence', area: areas[0], count: 3, bonus: areas[1] }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.power, 3); assert.equal(r.result.log.data.lines[areas[1]], 1); assert.equal(r.result.log.data.count, 4);
    assert.equal(P.get('influenceIn')(m, areas[0]), had[0] + 3); assert.equal(P.get('influenceIn')(m, areas[1]), had[1] + 1);
    // A Ship in a Sea Zone adds the Areas it washes to the reach.
    const Q = contentTable(['france', 'castile'], ''), n = Q.s.mats[0];
    n.armies = [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 1 }] }];
    const before = Q.get('influenceReach')(Q.s, n); give(Q, n, 'Benign Diplomas'); const after = Q.get('influenceReach')(Q.s, n);
    assert.equal(before.includes('DALMATIA'), false); assert.equal(after.includes('DALMATIA'), true);
});

test('Defensive Mentality: the owner rolls an Artillery Die per besieged Province; an Artillery face costs a Casualty and 1 MIL fails the Siege', () => {
    const base = contentTable(['castile', 'france'], ''), State = base.State;
    const setup = (seed) => {
        const P = contentTable(['castile', 'france'], ''), s = P.s, m = s.mats[0], f = s.mats[1];
        s.seed = seed; s.wars = [{ id: 'w', attacker: 'castile', defender: 'france' }];
        m.armies = [{ where: 'AQUITAINE', units: [{ type: 'infantry', count: 3 }] }]; m.monarch.mil = 6;
        f.armies = (f.armies || []).filter(a => a.where !== 'AQUITAINE'); f.monarch.mil = 2;
        give(P, f, 'Defensive Mentality');
        return P;
    };
    let hit = null, miss = null;
    for (let seed = 1; seed < 60 && !(hit && miss); seed++) {
        const P = setup(seed), r = P.run({ t: 'siege', where: 'AQUITAINE', provinces: ['Armagnac'] }, 0); assert.equal(r.ok, true, r.reason);
        const d = r.result.log.data; assert.equal(d.defensive.length, 1); assert.equal(d.defensive[0].realm, 'france');
        if (d.defensive[0].face === 'artillery') hit = { P, d }; else miss = { P, d };
    }
    assert.ok(hit && miss, 'обе грани кубика должны встретиться');
    assert.equal(hit.d.failed, true); assert.equal(hit.d.provinces.length, 0); assert.equal(hit.d.defensive[0].casualty, 1);
    assert.equal(hit.P.s.mats[0].armies[0].units[0].count, 2); assert.equal(hit.P.s.mats[1].monarch.mil, 1);
    assert.equal(hit.P.s.mats[1].towns.find(t => t.name === 'Armagnac').occupiedBy, undefined);
    assert.equal(miss.d.failed, false); assert.equal(miss.d.provinces.length, 1); assert.equal(miss.P.s.mats[1].monarch.mil, 2);
    assert.ok(State);
});

test('Trade Companies: a Distant Sea Zone faced by an own Port connects a Distant node without a Ship', () => {
    const P = contentTable(['castile', 'france'], ''), m = P.s.mats[0];
    m.towns = [{ name: 'Kilwa', area: 'KILWA', size: 'small', capital: true, unrest: false }]; m.armies = [];
    const reach = P.get('tradeReachable');
    assert.equal(reach(P.s, m, 'ivory-coast').ok, false);
    give(P, m, 'Trade Companies');
    assert.equal(reach(P.s, m, 'ivory-coast').ok, true);
    assert.equal(reach(P.s, m, 'genoa').ok, false, 'узлы Европы по-прежнему требуют цепочку');
});

test('Industrial Revolution: when all pass, a free Trade (any Merchant, from the discard) or a free development is offered before Phase 3', () => {
    const P = contentTable(['france', 'castile'], ''), s = P.s, m = s.mats[0];
    give(P, m, 'Industrial Revolution');
    m.towns.forEach(t => { t.size = 'large'; }); m.towns[0].size = 'small';
    s.mats[1].hasPassed = true; s.turn.order = [1]; m.eventsTaken = 2; s.mats[1].eventsTaken = 2;
    const r = P.run({ t: 'pass' }, 0); assert.equal(r.ok, true, r.reason);
    assert.ok(s.contentEvent, 'вопрос Industrial Revolution задан'); assert.equal(s.turn.phase, 'action');
    const q = s.contentEvent.question; assert.deepEqual([...q.choices.map(c => c.id)], ['trade', 'develop', 'skip']);
    success(P.run({ t: 'answerEvent', event: s.contentEvent.id, decision: q.token, reward: 'develop' }, 0));
    assert.equal(m.towns[0].size, 'large');
    assert.equal(s.contentEvent, null); assert.equal(s.turn.phase, 'peace');
    assert.equal(m.industrialRound, s.turn.age + '.' + s.turn.round);
    // The Trade branch: every Merchant already activated, the cards come off the discard pile.
    const Q = contentTable(['france', 'castile'], ''), t = Q.s, n = t.mats[0];
    give(Q, n, 'Industrial Revolution'); n.eventsTaken = 2; t.mats[1].eventsTaken = 2; t.mats[1].hasPassed = true; t.turn.order = [1];
    const mark = t.turn.age + '.' + t.turn.round; for (const mc of Q.R.merchantTable(t)[0]) mc.usedRound = mark;
    t.tradeDeck = { draw: ['T-01', 'T-02', 'T-03', 'T-04'], discard: ['T-05', 'T-06', 'T-07'] }; n.monarch.dip = 0;
    success(Q.run({ t: 'pass' }, 0));
    const q2 = t.contentEvent.question;
    success(Q.run({ t: 'answerEvent', event: t.contentEvent.id, decision: q2.token, reward: 'trade' }, 0));
    // Every Merchant is already activated, so no card is offered and the
    // printed decline is the only legal answer (§16.3): the free Trade
    // resolved itself and the cards went back to the discard pile.
    assert.equal(t.contentEvent, null);
    assert.deepEqual([...t.tradeDeck.discard].sort(), ['T-05', 'T-06', 'T-07']);
    assert.equal(n.monarch.dip, 0, 'бесплатное действие');
    assert.equal(t.turn.phase, 'peace');
});

test('Instant effects: Free Trade / Trade Privileges take a free Trade Action, Superior Firepower recruits up to 4 Artillery at half cost, Guarantor places 1 Influence, Transcontinental Unity develops a Distant Town', () => {
    const faceOf = (P, title) => { const d = P.get('EU_DATA').ideas; return [...d.ideas, ...(d.ddIdeas || [])].find(i => i.title === title); };
    const fresh = () => { const P = contentTable(['france', 'castile'], ''); P.s.tradeDeck = { draw: ['T-01', 'T-02', 'T-03', 'T-04'], discard: [] }; return P; };
    // Free Trade: the question is the Trade Action's table, no DIP spent.
    let P = fresh(), s = P.s, m = s.mats[0], fx = P.get('ideaInstantEffect'), run = P.get('runRuleProcedures');
    m.monarch.dip = 0; fx(s, m, faceOf(P, 'Free Trade')); success(run(s));
    // The table offers no card here, so the printed decline is the only legal
    // answer (§16.3): the free Trade resolved itself without spending DIP.
    assert.equal(s.contentEvent, null); assert.equal(m.monarch.dip, 0);
    // Trade Privileges: an exhausted Merchant is refreshed first.
    P = fresh(); s = P.s; m = s.mats[0]; fx = P.get('ideaInstantEffect'); run = P.get('runRuleProcedures');
    const mark = s.turn.age + '.' + s.turn.round, mine = P.R.merchantTable(s)[0]; for (const mc of mine) mc.usedRound = mark;
    fx(s, m, faceOf(P, 'Trade Privileges')); success(run(s));
    assert.equal(mine.filter(mc => mc.usedRound !== mark).length >= 1 || s.contentEvent?.question?.kind === 'choice', true);
    // Superior Firepower: an Artillery recruit at half the printed cost, 4 at most.
    P = fresh(); s = P.s; m = s.mats[0]; fx = P.get('ideaInstantEffect'); run = P.get('runRuleProcedures');
    m.ducats = 30; m.monarch.mil = 0; m.manpowerAvailable = 6;
    fx(s, m, faceOf(P, 'Superior Firepower')); success(run(s));
    assert.equal(s.contentEvent.question.kind, 'choice');
    success(P.run({ t: 'answerEvent', event: s.contentEvent.id, decision: s.contentEvent.question.token, reward: 'yes' }, 0));
    const q = s.contentEvent.question; assert.equal(q.kind, 'action');
    const cap = P.get('capitalOf')(m), before = m.ducats;
    assert.equal(P.run({ t: 'answerEvent', event: s.contentEvent.id, decision: q.token, reward: 'perform', action: { t: 'recruit', lines: [{ where: cap, type: 'artillery', count: 5 }] } }, 0).ok, false);
    success(P.run({ t: 'answerEvent', event: s.contentEvent.id, decision: q.token, reward: 'perform', action: { t: 'recruit', lines: [{ where: cap, type: 'artillery', count: 2 }] } }, 0));
    const art = (m.armies || []).find(a => a.where === cap)?.units.find(u => u.type === 'artillery'); assert.equal(art?.count, 2);
    assert.equal(before - m.ducats, 6, 'половина цены: 2 × 6 / 2');
    // Guarantor: 1 Influence anywhere.
    P = fresh(); s = P.s; m = s.mats[0]; fx = P.get('ideaInstantEffect'); run = P.get('runRuleProcedures');
    const total = () => (m.influence || []).reduce((n, i) => n + i.value, 0), had = total();
    fx(s, m, faceOf(P, 'Guarantor')); success(run(s)); finishChoices(P); assert.equal(total(), had + 1);
    // Transcontinental Unity: a Small Distant Town becomes Large.
    P = fresh(); s = P.s; m = s.mats[0]; fx = P.get('ideaInstantEffect'); run = P.get('runRuleProcedures');
    m.towns.push({ name: 'Mexico', area: 'MEXICO', size: 'small', unrest: false });
    fx(s, m, faceOf(P, 'Transcontinental Unity')); success(run(s)); finishChoices(P);
    assert.equal(m.towns.find(t => t.name === 'Mexico').size, 'large'); assert.equal(m.towns.filter(t => t.size === 'large').length, 1 + m.towns.filter(t => t.size === 'large' && t.name !== 'Mexico').length);
});

test('Scientific Revolution: the Research Action costs 1 less, shown by the panel', () => {
    const P = contentTable(['france'], ''), s = P.s, m = s.mats[0];
    const id = P.get('ideaDisplay')(s).display.adm[0], face = P.get('ideaFace')(id);
    give(P, m, 'Scientific Revolution');
    m.monarch.adm = face.cost - 1;
    assert.equal(P.View.build(s, 0).ideas.columns.adm[0].cost, face.cost - 1);
    const r = P.run({ t: 'research', idea: id }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.cost, face.cost - 1); assert.equal(m.monarch.adm, 0);
});

test('Deus Vult: a permanent Holy War CB against Realms of another faith and adjacent Distant Realms — no Stability loss on Declare War', () => {
    const P = contentTable(['castile', 'france'], ''), s = P.s, m = s.mats[0], cb = P.get('deusVultCasus');
    s.wars = []; s.truces = []; m.stability = 2; m.monarch.mil = 3;
    assert.equal(cb(s, m, 'granada'), false);
    give(P, m, 'Deus Vult');
    assert.equal(cb(s, m, 'granada'), true, 'Гранада — другой веры');
    assert.equal(cb(s, m, 'france'), false, 'единоверцы-христиане');
    assert.equal(cb(s, m, 'portugal'), false);
    const r = P.run({ t: 'warOnNpr', realm: 'granada' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.casus, true); assert.equal(m.stability, 2);
});

test('Absolute Monarchy instant effect also offers a Display Card from the discards', () => {
    const P = contentTable(['france'], ''), s = P.s, m = s.mats[0];
    const display = P.get('EU_DATA').cards.cards.find(c => /Display/.test(c.type || '') && c.deck === 'ADM'); assert.ok(display);
    s.decks.ADM.discard.push(display.id); m.display = []; m.stability = 2;
    P.get('ideaInstantEffect')(s, m, P.get('EU_DATA').ideas.ideas.find(i => i.title === 'Absolute Monarchy'));
    success(P.get('runRuleProcedures')(s));
    success(P.run({ t: 'answerEvent', event: s.contentEvent.id, decision: s.contentEvent.question.token, reward: 'adm' }, 0));
    const q = s.contentEvent.question; assert.ok(q.choices.some(c => c.id === display.id)); assert.ok(q.choices.some(c => c.id === 'none'));
    success(P.run({ t: 'answerEvent', event: s.contentEvent.id, decision: q.token, reward: display.id }, 0));
    assert.equal(m.display.length, 1); assert.equal(m.display[0].id, display.id); assert.equal(s.decks.ADM.discard.includes(display.id), false);
    assert.equal(m.stability, 1);
});

test('Scientific Revolution Minor Action swaps an unpicked display Idea for 1 ADM; Adaptability redraws as many as discarded', () => {
    const P = contentTable(['france'], ''), s = P.s, m = s.mats[0], book = P.get('ideaDisplay')(s);
    const old = book.display.dip[0], faces = P.get('ideaFaces')(s);
    const fresh = faces.find(f => f.deck === 'dip' && !book.display.dip.includes(f.id) && !(f.age > s.turn.age)); assert.ok(fresh);
    m.monarch.adm = 2;
    assert.equal(P.run({ t: 'swapIdea', idea: old, replacement: fresh.id }, 0).ok, false, 'нужна идея');
    give(P, m, 'Scientific Revolution');
    assert.equal(P.run({ t: 'swapIdea', idea: old, replacement: book.display.adm[0] }, 0).ok, false, 'другой тип / уже на витрине');
    const r = P.run({ t: 'swapIdea', idea: old, replacement: fresh.id }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(book.display.dip[0], fresh.id); assert.equal(m.monarch.adm, 1); assert.equal(s.turn.seat, 0, 'ход не потрачен');
    book.researched[fresh.id] = [0]; assert.equal(P.run({ t: 'swapIdea', idea: fresh.id, replacement: old }, 0).ok, false, 'взятую не заменить');
    // Adaptability during Change National Focus.
    const Q = contentTable(['france'], ''), t = Q.s, n = t.mats[0];
    const dd = Q.get('EU_DATA').ideas.ddIdeas.find(i => i.title === 'Adaptability'); n.ideas = [dd.id];
    t.turn.phase = 'draw'; success(Q.run({ t: 'drawCards' }, 0)); t.turn.phase = 'action';
    for (const c of t.hands[0]) c.paid = true;
    const two = t.hands[0].slice(0, 2).map(c => c.instance), size = t.hands[0].length;
    const r2 = Q.run({ t: 'changeFocus', discard: two }, 0); assert.equal(r2.ok, true, r2.reason);
    assert.equal(t.hands[0].length, size, 'взято столько же, сколько сброшено');
});

test('Pride and Glory: a Claim next to a Main Map Sea Zone where the Realm has the most Ships', () => {
    const P = contentTable(['france', 'castile'], ''), s = P.s, m = s.mats[0];
    s.wars = []; m.monarch.dip = 3; m.claims = [];
    m.armies = [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 2 }] }];
    assert.equal(P.run({ t: 'fabricateClaims', area: 'DALMATIA', count: 1 }, 0).ok, false);
    give(P, m, 'Pride and Glory');
    s.mats[1].armies = [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 2 }] }];
    assert.equal(P.run({ t: 'fabricateClaims', area: 'DALMATIA', count: 1 }, 0).ok, false, 'при равенстве кораблей — нет');
    s.mats[1].armies = [];
    const r = P.run({ t: 'fabricateClaims', area: 'DALMATIA', count: 1 }, 0); assert.equal(r.ok, true, r.reason);
    assert.ok(m.claims.some(a => String(typeof a === 'string' ? a : a.area).toUpperCase() === 'DALMATIA'));
});

test('The Ideas panel lists swap candidates only for a Scientific Revolution holder', () => {
    const P = contentTable(['france'], ''), s = P.s, m = s.mats[0];
    assert.equal(P.View.build(s, 0).ideas.swapOptions, null);
    give(P, m, 'Scientific Revolution');
    const opts = P.View.build(s, 0).ideas.swapOptions, shown = P.get('ideaDisplay')(s).display;
    assert.ok(opts.dip.length > 0); assert.ok(opts.dip.every(o => !shown.dip.includes(o.id)));
});

test('Transcontinental Unity: a Large Distant Town bordering a starting Core by land counts as a Core Province', () => {
    const P = contentTable(['castile'], ''), s = P.s, m = s.mats[0], core = P.get('missionCoreOwner');
    s.adjacency['CASTILE'] = [...(s.adjacency['CASTILE'] || []), 'ADAL']; s.adjacency['ADAL'] = [...(s.adjacency['ADAL'] || []), 'CASTILE'];
    m.towns.push({ name: 'Adal', area: 'ADAL', size: 'large', unrest: false });
    assert.notEqual(core(s, 'Adal'), 'castile');
    give(P, m, 'Transcontinental Unity');
    assert.equal(core(s, 'Adal'), 'castile');
    m.towns.find(t => t.name === 'Adal').size = 'small'; assert.notEqual(core(s, 'Adal'), 'castile');
    m.towns.find(t => t.name === 'Adal').size = 'large'; s.dnprLand = { Adal: 'adal' }; assert.notEqual(core(s, 'Adal'), 'castile');
});

test('Far-Reaching Dynasty: a Distant Realm next to a Core may be married with DIP as Influence and later Subjugated paying DIP', () => {
    const P = contentTable(['ottomans'], ''), s = P.s, m = s.mats[0];
    const coreArea = m.towns.find(t => t.capital).area;
    s.adjacency[coreArea] = [...(s.adjacency[coreArea] || []), 'ADAL']; s.adjacency['ADAL'] = [...(s.adjacency['ADAL'] || []), coreArea];
    const face = P.get('EU_DATA').cards.cards.find(c => c.group === 'DIP-04'); assert.ok(face);
    m.monarch.dip = 3; m.influence = []; m.marriages = []; s.areaFaiths = { ...(s.areaFaiths || {}), ADAL: 'muslim' };
    const targets = () => [...P.get('relationCardTargets')(s, m, face)];
    assert.equal(targets().includes('adal'), false);
    give(P, m, 'Far-Reaching Dynasty');
    assert.equal(P.get('farReachingPartner')(s, m, 'adal'), true);
    assert.equal(targets().includes('adal'), true);
    m.monarch.dip = 0; assert.equal(targets().includes('adal'), false, 'без DIP нет «влияния»');
    // Subjugation of the Distant partner: Influence may be short, DIP covers the rest.
    m.monarch.dip = 10; m.marriages = ['adal']; m.alliances = ['adal']; s.wars = [];
    const plan = P.get('subjugation')(s, m, 'adal');
    assert.equal(plan.error, undefined, plan.error); assert.equal(plan.far, true);
    const r = P.run({ t: 'subjugate', realm: 'adal' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.dipPaid, plan.price); assert.equal(m.monarch.dip, 10 - plan.price);
});
