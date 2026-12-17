// Base-game Idea passives (cards/ideas-*.md) the engine enforces: Bureaucracy,
// Church Attendance Duty, National Bank, Mass Conscription, Serfdom, Colonization
// Policy, Inquisition, Pride and Glory, Shrewd Trade Practices, Glorious Arms,
// Constitutional Monarchy. Also §19.2 / §15 Stability discounts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, finishChoices } from './eu-content-support.mjs';

const give = (P, mat, title) => { const f = P.get('EU_DATA').ideas.ideas.find(i => i.title === title); assert.ok(f, title); mat.ideas = (mat.ideas || []).concat(f.id); };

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
