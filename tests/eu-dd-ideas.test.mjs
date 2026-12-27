// DD Ideas & Government Forms (cards/dd-ideas-government-forms.md): the passive
// effects the engine enforces — Government Bonds, Grand Army, Trade Privileges,
// Republic, Theocracy, Steppe Horde, Adaptability, Superior Firepower.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, finishChoices } from './eu-content-support.mjs';

const give = (P, mat, title) => { const f = P.get('EU_DATA').ideas.ddIdeas.concat(P.get('EU_DATA').ideas.governmentForms).find(i => i.title === title); assert.ok(f, title); mat.ideas = (mat.ideas || []).concat(f.id); };

test('Government Bonds: 7 Loans with positive Stability, 5 otherwise', () => {
    const P = contentTable(['france'], 'S4-01'), m = P.s.mats[0], limit = P.get('loanLimitOf');
    m.stability = 1; assert.equal(limit(m), 5);
    give(P, m, 'Government Bonds'); assert.equal(limit(m), 7);
    m.stability = 0; assert.equal(limit(m), 5);
    m.stability = 2; m.interest = [1, 2, 3, 4, 5].map(() => ({ from: 1 }));
    assert.equal(P.run({ t: 'takeLoan' }, 0).ok, true);
});

test('Grand Army adds a pooled MC source of 4 and allows Regular recruits in Allies\' Areas', () => {
    const P = contentTable(['france'], 'S4-01'), alloc = P.get('allocateRecruitMC');
    assert.equal(P.get('EURulesData').ARMY.GRAND_ARMY_MC, 4);
    const ok = alloc(P.s, [{ area: 'SEINE', count: 4, sources: [{ name: 'idea:Grand Army', capacity: 4 }], explicit: [] }]);
    assert.deepEqual({ ...ok }, { 'idea:Grand Army': 'SEINE' });
    assert.equal(alloc(P.s, [{ area: 'SEINE', count: 5, sources: [{ name: 'idea:Grand Army', capacity: 4 }], explicit: [] }]), null);
});

test('Trade Privileges counts Vassals as Owned Key Provinces; Republic counts NPR Ally Capitals', () => {
    const P = contentTable(['france', 'castile'], 'S4-01'), s = P.s, m = s.mats[0], owns = P.get('ownsTradeKey');
    const rows = P.get('tradeKeyRows');
    m.vassals = (m.vassals || []).concat([{ name: 'Lorraine', area: 'RHINELAND' }]);
    assert.ok(rows(s, 'Lorraine').some(r => r.owner === 'france' && r.kind === 'vassal'));
    assert.equal(owns(s, m, 'Lorraine'), false);
    give(P, m, 'Trade Privileges'); assert.equal(owns(s, m, 'Lorraine'), true);
    const N = P.get('EUNpr'), npr = [...N.capitals().byRealm].map(([realm, province]) => ({ realm, province })).find(c => N.isNpr(s, c.realm));
    assert.ok(npr); const cap = npr.province;
    const m2 = s.mats[1]; m2.alliances = [npr.realm];
    assert.equal(owns(s, m2, cap), false);
    give(P, m2, 'Republic'); assert.equal(owns(s, m2, cap), true);
});

test('Theocracy: Mercenary Leaders only under the Realm\'s flag; one extra ADM card with positive Stability', () => {
    const P = contentTable(['france'], 'S4-01'), s = P.s, m = s.mats[0];
    const face = { id: 'X', realm: 'austria', ruler: { kind: 'leader', abilities: { adm: 1, dip: 1, mil: 1 }, families: [], homeAreas: [] } };
    assert.equal(P.get('mercenaryLeaderEligible')(s, m, face, 'ruler'), true);
    give(P, m, 'Theocracy'); assert.equal(P.get('mercenaryLeaderEligible')(s, m, face, 'ruler'), false);
    s.turn.phase = 'draw'; m.stability = 1; s.hands[0] = [];
    const r = P.run({ t: 'drawCards' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.count, 4);
});

test('Adaptability: pay 1 ADM for one more card of a chosen deck', () => {
    const P = contentTable(['france'], 'S4-01'), s = P.s, m = s.mats[0];
    s.turn.phase = 'draw'; s.hands[0] = []; m.monarch.adm = 3;
    assert.equal(P.run({ t: 'drawCards', extra: 'mil' }, 0).ok, false);
    give(P, m, 'Adaptability');
    const r = P.run({ t: 'drawCards', extra: 'mil' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.count, 4); assert.equal(m.monarch.adm, 2);
});

function step(P, stage) { P.s.turn.phase = 'peace'; P.s.turn.step = stage; P.s.peace ||= {}; return P.run({ t: 'peaceStep' }); }
test('Steppe Horde: no War Unrest in 3H, 2 Unrest in 3A when at Peace', () => {
    const P = contentTable(['france', 'england']), m = P.s.mats[0];
    for (const x of Object.values(P.s.mats)) { x.towns.forEach(t => t.unrest = false); x.vassals.forEach(t => t.unrest = false); }
    assert.equal(P.get('hasGovernmentForm')(m, 'Steppe Horde'), false);
    give(P, m, 'Steppe Horde'); assert.equal(P.get('hasGovernmentForm')(m, 'Steppe Horde'), true);
    P.s.wars.push({ id: 'war-1', attacker: 'france', defender: 'england' });
    success(step(P, 'H')); finishChoices(P);
    assert.equal(m.towns.filter(t => t.unrest).length, 0, 'the Horde gains no Unrest for being at War');
    assert.equal(P.s.mats[1].towns.filter(t => t.unrest).length, 2);
    P.s.wars = []; for (const x of Object.values(P.s.mats)) x.towns.forEach(t => t.unrest = false);
    success(step(P, 'A')); finishChoices(P);
    assert.equal(m.towns.filter(t => t.unrest).length, 2, 'at Peace the Horde gains 2 Unrest in 3A');
    assert.equal(P.s.mats[1].towns.filter(t => t.unrest).length, 0);
});

test('Superior Firepower: 4 Artillery dice replace the basic Infantry dice when Artillery is present', () => {
    const P = contentTable(['france'], 'S4-01'), roll = P.get('rollSide'), D = P.get('EURulesData');
    assert.equal(D.WAR.SUPERIOR_FIREPOWER_DICE, 4);
    const r = roll(P.s, [{ type: 'artillery', count: 2 }, { type: 'infantry', count: 2 }], [], false, 4, false, 'artillery');
    assert.equal(r.rolls.length, 4);
});

test('Marcher Lords: entering a War from Peace recruits 1 Allied Infantry per 2 Vassals (max 4) in the Capital Area', () => {
    const P = contentTable(['france', 'england'], ''), s = P.s, m = s.mats[1];
    give(P, m, 'Marcher Lords');
    m.vassals = [1, 2, 3, 4, 5].map(i => ({ name: 'V' + i, area: 'SEINE' }));
    m.alliedManpower = 10; m.manpowerAvailable = 20;
    s.mats[0].monarch.mil = 5;
    const r = P.run({ t: 'declareWar', realm: 'england' }, 0); assert.equal(r.ok, true, r.reason);
    assert.deepEqual([...r.result.log.data.marcherLords], [0, 2]);
    const cap = P.get('capitalOf')(m);
    const army = (m.armies || []).find(a => a.where === cap);
    assert.equal(army.units.find(u => u.allied && u.type === 'infantry').count, 2);
});
