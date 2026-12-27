// §5 Change State Religion / Cut Ties, §11.1–4 Marriage as Influence,
// Solo pp.3/11/14. Saved choices are actual commands; an illegal answer must
// preserve the entire state (including RNG), not merely the visible tokens.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, reject, answer, finishChoices, plain, startScenario } from './eu-content-support.mjs';

function table() {
    const P = contentTable(['austria', 'france', 'castile']);
    for (const m of Object.values(P.s.mats)) Object.assign(m, { marriages: [], alliances: [], activeAllies: [], influence: [], vassals: [],
        armies: [], units: [], prestige: 1, stability: 1, monarch: { adm: 8, dip: 8, mil: 8 } });
    return P;
}
function religionTable() {
    const P = table(), m = P.s.mats[0]; P.s.turn.age = 2;
    P.s.areaFaiths = Object.fromEntries(P.get('EUGeography').snapshot(P.s).areas.map(a => [a.name, 'orthodox']));
    Object.assign(P.s.areaFaiths, { AUSTRIA: 'catholic', SEINE: 'catholic', LOMBARDY: 'catholic', 'CENTRAL ITALY': 'catholic',
        WIELKOPOLSKA: 'catholic', FINLAND: 'catholic', BOHEMIA: 'protestant', SAXONY: 'protestant' });
    m.religion = 'catholic'; m.towns = m.towns.filter(t => t.area === 'AUSTRIA');
    m.marriages = ['milan', { realm: 'france', disputed: true }, 'castile'];
    P.s.mats[1].marriages = [{ realm: 'austria', disputed: true, legacy: 'keep-if-unselected' }];
    P.s.mats[2].marriages = ['austria'];
    m.influence = [{ area: 'WIELKOPOLSKA', value: 3 }, { area: 'FINLAND', value: 3 }];
    return P;
}
const picks = (P, values, seat) => answer(P, 'resolve', { pick: values }, null, seat);
const qstage = P => P.s.contentEvent?.question?.task.step.stage;
const change = P => success(P.run({ t: 'stateReligion', religion: 'protestant' }));
const total = (P, m, area) => P.get('influenceIn')(m, area);
function savedStep(P, values) {
    const q = P.s.contentEvent.question, cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: 'resolve', targets: { pick: values } };
    const restored = P.State.fromSave(P.State.toSave(P.s)); success(restored);
    success(P.run(cmd, q.seat)); success(P.R.apply(restored.state, cmd, { seat: q.seat }));
    assert.equal(JSON.stringify(restored.state), JSON.stringify(P.s)); reject(P, cmd, q.seat);
}
function cutTable() {
    const P = table(), m = P.s.mats[0];
    m.alliances = ['venice']; m.marriages = ['venice'];
    m.influence = [{ area: 'VENETIA', value: 3 }, { area: 'LOMBARDY', value: 3 }, { area: 'FINLAND', value: 1 }];
    return P;
}

test('State Religion selects the non-first Disputed PR Marriage in the abandoned Area faith, reciprocally; every stage saves/replays', () => {
    const P = religionTable(), m = P.s.mats[0], turn = plain(P.s.turn);
    change(P); assert.equal(qstage(P), 'marriage');
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['milan', 'france']);
    assert.equal(m.prestige, -1); assert.equal(m.stability, 0); assert.equal(m.religion, 'protestant');
    assert.deepEqual(plain(P.s.turn), turn, 'the pending procedure has not spent a Turn yet');
    savedStep(P, ['france']);
    assert.deepEqual(plain(m.marriages), ['milan', 'castile']); assert.deepEqual(plain(P.s.mats[1].marriages), []);
    assert.deepEqual(plain(P.s.mats[2].marriages), ['austria']);
    assert.equal(qstage(P), 'remove'); assert.equal(P.s.contentEvent.question.count, 4, 'remaining old-faith Marriage saves one cube');
    savedStep(P, ['FINLAND', 'FINLAND', 'FINLAND', 'WIELKOPOLSKA']);
    assert.equal(total(P, m, 'WIELKOPOLSKA'), 2); assert.equal(total(P, m, 'FINLAND'), 0);
    assert.equal(qstage(P), 'place');
    savedStep(P, ['BOHEMIA', 'BOHEMIA', 'SAXONY', 'SAXONY']);
    assert.equal(qstage(P), 'unrest'); savedStep(P, ['Steiermark']);
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.turn.seat, 1); assert.equal(m.hasTakenTurn, true);
    const log = P.s.log.findLast(r => r.kind === 'religion').data;
    assert.equal(log.marriage, 'france'); assert.equal(log.influence.removed, 4); assert.equal(log.influence.discount, 1);
    assert.deepEqual(plain(log.unrest), [{ area: 'AUSTRIA', name: 'Steiermark' }]); assert.equal(log.rebel.length, 1);
    assert.equal(P.s.log.filter(r => r.kind === 'religion').length, 1);
});

test('saved State Religion decisions are private even from host; passed spectators cannot answer or skip', () => {
    const P = religionTable(); [P.s.mats[0], P.s.mats[1]] = [P.s.mats[1], P.s.mats[0]]; P.s.turn.seat = 1;
    success(P.run({ t: 'stateReligion', religion: 'protestant' }, 1));
    const V = P.get('EUView'), before = JSON.stringify(P.s), p = P.s.contentEvent;
    for (const seat of [-1, 0, 2]) {
        const v = V.build(P.s, seat); assert.equal(v.eventResolution.decision, undefined);
        assert.equal(JSON.stringify(v).includes('realmReligion'), false);
        reject(P, { t: 'answerEvent', event: p.id, decision: p.question.token, reward: 'resolve', targets: { pick: ['france'] } }, seat);
    }
    assert.equal(V.build(P.s, 1).eventResolution.decision.variants[0].choices[0].count, 1);
    assert.equal(JSON.stringify(P.s), before);
    for (const t of ['endTurn', 'pass', 'nextPhase', 'stateReligion', 'cutTies']) reject(P, { t, religion: 'catholic' }, 1);
});

for (const bad of [[], ['castile'], ['milan', 'france'], ['bogus']]) test('State Religion refuses an invalid Marriage choice: ' + JSON.stringify(bad), () => {
    const P = religionTable(); change(P); const p = P.s.contentEvent;
    reject(P, { t: 'answerEvent', event: p.id, decision: p.question.token, reward: 'resolve', targets: { pick: bad } });
});
for (const extra of [{ action: { t: 'endTurn' } }, { reward: 'no' }, { targets: { pick: ['milan'], other: [] } }]) test('State Religion refuses extraneous answer fields: ' + JSON.stringify(extra), () => {
    const P = religionTable(); change(P); const p = P.s.contentEvent;
    reject(P, { t: 'answerEvent', event: p.id, decision: p.question.token, reward: 'resolve', targets: { pick: ['milan'] }, ...extra });
});

test('State Religion candidates are revalidated after loading changed faith, not trusted from the saved question', () => {
    const P = religionTable(); change(P); P.s.areaFaiths.SEINE = 'protestant';
    const p = P.s.contentEvent; reject(P, { t: 'answerEvent', event: p.id, decision: p.question.token, reward: 'resolve', targets: { pick: ['france'] } });
});

test('State Religion may move Influence out of foreign old-faith Areas; removed Marriage does not also save a cube', () => {
    const P = religionTable(), m = P.s.mats[0]; m.marriages = ['france']; change(P);
    assert.equal(qstage(P), 'remove'); assert.equal(P.s.contentEvent.question.count, 5);
    assert.equal(P.s.contentEvent.question.choices.some(c => c.id === 'FINLAND'), true);
    success(picks(P, ['FINLAND', 'FINLAND', 'WIELKOPOLSKA', 'WIELKOPOLSKA', 'WIELKOPOLSKA']));
    assert.equal(qstage(P), 'place'); assert.equal(P.s.contentEvent.question.count, 5);
});

test('two Marriages in ONE Area save only ONE Influence; a Marriage outside the old faith saves none', () => {
    const P = religionTable(), m = P.s.mats[0]; m.marriages = ['milan', 'mantua', 'france']; change(P); success(picks(P, ['france']));
    assert.equal(P.s.contentEvent.question.count, 4); assert.equal(P.get('influenceCost')(P.s, m, 5, ['LOMBARDY', 'LOMBARDY']).discount, 1);
    m.marriages = ['castile']; assert.equal(P.get('religionChoice')(P.s, P.s.contentEvent.question.task).count, 5);
});

for (const kind of ['wrong faith', 'Distant', 'all PR', 'full']) test('State Religion relocation excludes ' + kind + ' destinations; no Capital fallback', () => {
    const P = religionTable(), m = P.s.mats[0]; m.marriages = []; m.influence = [{ area: 'FINLAND', value: 1 }];
    let area = 'BOHEMIA';
    if (kind === 'wrong faith') P.s.areaFaiths.BOHEMIA = 'catholic';
    if (kind === 'Distant') { area = 'MEXICO'; P.s.areaFaiths.MEXICO = 'protestant'; }
    if (kind === 'all PR') { area = 'AUSTRIA'; P.s.areaFaiths.AUSTRIA = 'protestant'; }
    if (kind === 'full') P.s.mats[1].influence = [{ area, value: 5 }];
    change(P);
    const placed = P.s.contentEvent?.realmAction.influence.into || [];
    assert.equal(placed.includes(area), false);
    if (qstage(P) === 'place') assert.equal(P.s.contentEvent.question.choices.some(c => c.id === area), false);
    finishChoices(P);
    assert.equal(total(P, m, area), 0);
});

test('when all new-faith slots are full, no Influence is created or illegally sent to the Capital', () => {
    const P = religionTable(), m = P.s.mats[0]; m.marriages = []; m.influence = [{ area: 'FINLAND', value: 2 }];
    P.s.mats[1].influence = [{ area: 'BOHEMIA', value: 5 }, { area: 'SAXONY', value: 5 }]; change(P); finishChoices(P);
    const log = P.s.log.findLast(r => r.kind === 'religion').data;
    assert.equal(log.influence.removed, 2); assert.deepEqual(plain(log.influence.into), []); assert.deepEqual(plain(m.influence), []);
    assert.equal(total(P, P.s.mats[1], 'BOHEMIA'), 5);
});

test('new-faith slot limits are physical cubes, independent of both players\' Marriages', () => {
    const P = religionTable(), m = P.s.mats[0]; m.marriages = ['bohemia']; m.influence = [{ area: 'FINLAND', value: 2 }];
    P.s.mats[1].marriages = ['bohemia']; P.s.mats[1].influence = [{ area: 'BOHEMIA', value: 4 }]; change(P);
    assert.equal(qstage(P), 'place'); assert.equal(P.s.contentEvent.question.choices.find(c => c.id === 'BOHEMIA').limit, 1);
    const p = P.s.contentEvent; reject(P, { t: 'answerEvent', event: p.id, decision: p.question.token, reward: 'resolve', targets: { pick: ['BOHEMIA', 'BOHEMIA'] } });
    success(picks(P, ['BOHEMIA', 'SAXONY'])); assert.equal(P.R.effectiveInfluence(P.s, m, 'BOHEMIA'), 2);
});

test('State Religion Stability overflow uses saved Monarch choices and does not charge twice', () => {
    const P = religionTable(), m = P.s.mats[0]; m.stability = -3; m.monarch = { adm: 0, dip: 2, mil: 2 }; change(P);
    assert.equal(P.s.contentEvent.question.kind, 'legacy');
    const q = P.s.contentEvent.question, key = q.targets[0].key;
    assert.equal(q.targets[0].count, 2); success(answer(P, 'resolve', { [key]: ['dip', 'mil'] }));
    assert.equal(m.stability, -3); assert.deepEqual(plain(m.monarch), { adm: 0, dip: 1, mil: 1 }); assert.equal(qstage(P), 'marriage');
});

test('Counter-Reformed adoption is 3 ADM plus Capital token, without ordinary losses or Rebel Dice', () => {
    const P = religionTable(), m = P.s.mats[0]; P.s.areaFaiths.BOHEMIA = 'counter-reformed';
    const before = plain({ prestige: m.prestige, stability: m.stability, marriages: m.marriages, influence: m.influence, towns: m.towns }), rng = P.s.rng;
    success(P.run({ t: 'stateReligion', religion: 'counter-reformed' })); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain({ prestige: m.prestige, stability: m.stability, marriages: m.marriages, influence: m.influence, towns: m.towns }), before);
    assert.equal(m.monarch.adm, 5); assert.equal(m.religion, 'counter-reformed'); assert.equal(P.s.areaFaiths.AUSTRIA, 'counter-reformed');
    assert.equal(P.s.rng, rng); assert.equal(P.s.turn.seat, 1);
});
for (const mode of ['Age I', 'not Catholic', 'no token', 'insufficient ADM', 'already adopted', 'off turn', 'passed', 'outside Action']) test('Counter-Reformed/state-faith gate: ' + mode, () => {
    const P = religionTable(), m = P.s.mats[0]; P.s.areaFaiths.BOHEMIA = 'counter-reformed';
    if (mode === 'Age I') P.s.turn.age = 1;
    if (mode === 'not Catholic') m.religion = 'protestant';
    if (mode === 'no token') P.s.areaFaiths.BOHEMIA = 'orthodox';
    if (mode === 'insufficient ADM') m.monarch.adm = 2;
    if (mode === 'already adopted') m.religion = 'counter-reformed';
    if (mode === 'off turn') P.s.turn.seat = 1;
    if (mode === 'passed') m.hasPassed = true;
    if (mode === 'outside Action') P.s.turn.phase = 'peace';
    reject(P, { t: 'stateReligion', religion: 'counter-reformed' });
});

test('abandoning Counter-Reformed Catholicism treats Catholic and Counter-Reformed Areas as the same old faith', () => {
    const P = religionTable(), m = P.s.mats[0]; m.religion = 'counter-reformed'; P.s.areaFaiths.FINLAND = 'counter-reformed';
    change(P); assert.equal(P.s.contentEvent.question.choices.some(c => c.id === 'france'), true);
    success(picks(P, ['france'])); assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id).sort()), ['FINLAND', 'WIELKOPOLSKA']);
});

test('Papal States may adopt Counter-Reformation but cannot become Protestant', () => {
    const P = religionTable(), m = P.s.mats[0]; m.id = 'papal-states'; P.s.areaFaiths.BOHEMIA = 'counter-reformed';
    reject(P, { t: 'stateReligion', religion: 'protestant' }); success(P.run({ t: 'stateReligion', religion: 'counter-reformed' }));
});

test('Bot Convert uses printed −3 Prestige/+1 BP, lowest-Tax Marriage loss and deterministic automatic choices, not human Stability', () => {
    const P = religionTable(), m = P.s.mats[0]; Object.assign(m, { bot: true, botPower: 3, botSpent: 1, stability: 2, marriages: ['milan', 'siena'] });
    P.s.areaFaiths.AUSTRIA = 'protestant'; const monarch = plain(m.monarch);
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    success(P.run({ t: 'botStateReligion', religion: 'protestant' })); success(P.R.apply(save.state, { t: 'botStateReligion', religion: 'protestant' }, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(save.state)); assert.equal(P.s.contentEvent, null);
    assert.equal(m.prestige, -2); assert.equal(m.botPower, 4); assert.equal(m.botSpent, 1); assert.equal(m.stability, 2);
    assert.deepEqual(plain(m.monarch), monarch); assert.deepEqual(plain(m.marriages), ['milan']); assert.equal(P.s.turn.seat, 1);
});

test('Cut Ties keeps all tokens until the chosen loss, saves/replays, subtracts a single Marriage discount, and is a Minor Action', () => {
    const P = cutTable(), m = P.s.mats[0], turn = plain(P.s.turn), before = plain(m.influence);
    success(P.run({ t: 'cutTies', alliances: ['venice'] }));
    assert.equal(P.s.contentEvent.question.task.step.op, 'realmCutTies'); assert.equal(P.s.contentEvent.question.count, 4);
    assert.deepEqual(plain(m.influence), before); assert.deepEqual(plain(m.alliances), ['venice']); assert.equal(P.s.truces.length, 0);
    savedStep(P, ['LOMBARDY', 'LOMBARDY', 'LOMBARDY', 'VENETIA']);
    assert.deepEqual(plain(m.alliances), []); assert.deepEqual(plain(m.marriages), ['venice']); assert.equal(total(P, m, 'VENETIA'), 2); assert.equal(total(P, m, 'FINLAND'), 1);
    assert.equal(m.stability, 1); assert.deepEqual(plain(P.s.turn), turn); assert.equal(P.s.truces.filter(t => t.a === m.id && t.b === 'venice').length, 1);
});

test('Cut Ties may return only some cubes; obsolete saved Area names and signed rows are removable without creating pieces', () => {
    const P = table(), m = P.s.mats[0]; m.influence = [{ area: 'LOMBARDY', value: 4 }, { area: 'lombardy', value: -1 }, { area: 'LEGACY AREA', value: 2 }]; m.claims = ['OLD CLAIM']; m.cores = ['LOMBARDY'];
    success(P.run({ t: 'cutTies', influence: [{ area: 'LOMBARDY', count: 1 }, 'LEGACY AREA'], claims: ['OLD CLAIM'] }));
    assert.deepEqual(plain(m.influence), [{ area: 'LOMBARDY', value: 2 }]); assert.deepEqual(plain(m.claims), []); assert.deepEqual(plain(m.cores), ['LOMBARDY']);
});
for (const cmd of [
    { t: 'cutTies' }, { t: 'cutTies', alliances: ['venice', 'venice'] }, { t: 'cutTies', alliances: ['venice', 'not-a-realm'] },
    { t: 'cutTies', alliances: ['venice'], payments: { venice: [] } }, { t: 'cutTies', claims: ['BOHEMIA'] },
    { t: 'cutTies', marriages: ['venice'] }, { t: 'cutTies', influence: [{ area: 'LOMBARDY', count: 4 }] },
    { t: 'cutTies', influence: [{ area: 'LOMBARDY', count: 0 }] }, { t: 'cutTies', influence: [{ area: 'LOMBARDY', count: 1.5 }] },
    { t: 'cutTies', influence: ['LOMBARDY', 'lombardy'] }, { t: 'cutTies', influence: ['SAXONY'] },
]) test('Cut Ties rejects the entire invalid request: ' + JSON.stringify(cmd), () => reject(cutTable(), cmd));
for (const mode of ['off turn', 'passed', 'phase', 'spectator']) test('Cut Ties is not a reaction: ' + mode, () => {
    const P = cutTable(); if (mode === 'off turn') P.s.turn.seat = 1; if (mode === 'passed') P.s.mats[0].hasPassed = true; if (mode === 'phase') P.s.turn.phase = 'peace';
    reject(P, { t: 'cutTies', alliances: ['venice'] }, mode === 'spectator' ? -1 : 0);
});

test('S1-05 permanent Castile–Aragon cannot be ended through Cut Ties or shown as an eligible target', () => {
    const P = startScenario('S1-05'), seat = P.s.seats.find(s => s.realm === 'castile').seat; P.s.turn.phase = 'action'; P.s.turn.seat = seat;
    reject(P, { t: 'cutTies', alliances: ['aragon'] }, seat);
    assert.equal(P.R.relationActions(P.s, seat).alliances.some(a => a.id === 'aragon'), false);
});

test('Cut Ties with a warring Ally removes ALL cubes without a Marriage discount and resolves Stability overflow before ending', () => {
    const P = cutTable(), m = P.s.mats[0]; P.s.wars = [{ id: 'venice-war', attacker: 'venice', defender: 'ottomans' }]; m.stability = -3; m.monarch = { adm: 2, dip: 2, mil: 2 };
    success(P.run({ t: 'cutTies', alliances: ['venice'] }));
    assert.equal(P.s.contentEvent.question.kind, 'legacy'); const q = P.s.contentEvent.question, key = q.targets[0].key;
    assert.equal(q.targets[0].count, 2); success(answer(P, 'resolve', { [key]: ['dip', 'mil'] }));
    assert.equal(P.s.contentEvent, null); assert.equal(m.stability, -3); assert.equal(total(P, m, 'VENETIA'), 0); assert.equal(total(P, m, 'LOMBARDY'), 0);
    assert.equal(total(P, m, 'FINLAND'), 1); assert.deepEqual(plain(m.monarch), { adm: 0, dip: 1, mil: 1 });
    const d = P.s.log.findLast(r => r.kind === 'cutTies').data.ended[0]; assert.equal(d.influence, 6); assert.equal(d.discount, 0);
});

test('all-Influence removal returns a finite actual count, including signed old saves and empty Areas', () => {
    const P = table(), m = P.s.mats[0]; m.influence = [{ area: 'LOMBARDY', value: 5 }, { area: 'lombardy', value: -2 }, { area: 'SEINE', value: 2 }];
    const r = P.get('removeInfluence')(P.s, m, Infinity, new Set(['LOMBARDY'])); assert.equal(r.removed, 3); assert.equal(total(P, m, 'SEINE'), 2);
    assert.equal(P.get('removeInfluence')(P.s, m, Infinity, new Set(['LOMBARDY'])).removed, 0);
});

test('effective Influence counts each (even Disputed) Marriage only in its actual Capital Area', () => {
    const P = table(), m = P.s.mats[0]; m.marriages = ['milan', { realm: 'mantua', disputed: true }, 'milan']; m.influence = [{ area: 'LOMBARDY', value: 2 }];
    assert.equal(P.R.effectiveInfluence(P.s, m, 'Lombardy'), 4); assert.equal(total(P, m, 'LOMBARDY'), 2);
    m.marriages = ['venice']; assert.equal(P.R.effectiveInfluence(P.s, m, 'VENETIA'), 1); assert.equal(P.R.effectiveInfluence(P.s, m, 'DALMATIA'), 0);
    P.s.mats[1].towns = [{ name: 'Toulouse', area: 'LANGUEDOC', size: 'small', capital: true }]; m.marriages = ['france'];
    assert.equal(P.R.effectiveInfluence(P.s, m, 'SEINE'), 0); assert.equal(P.R.effectiveInfluence(P.s, m, 'LANGUEDOC'), 1);
});

test('Marriage breaks Influence ties for missions and Event conditions, but cannot be selected as a removable cube', () => {
    const P = table(), m = P.s.mats[0]; m.marriages = ['bohemia']; m.influence = [{ area: 'BOHEMIA', value: 1 }]; P.s.mats[1].influence = [{ area: 'BOHEMIA', value: 1 }];
    assert.equal(P.get('hasMostInfluence')(P.s, m, 'BOHEMIA'), true); P.s.mats[1].marriages = ['bohemia']; assert.equal(P.get('hasMostInfluence')(P.s, m, 'BOHEMIA'), false);
    assert.equal(P.get('scriptCondition')(P.s, { who: m.id, scope: 'root' }, { influence: 'bohemia' }), true);
    m.influence = []; assert.equal(P.get('scriptCondition')(P.s, { who: m.id, scope: 'root' }, { influence: 'bohemia' }), true);
    assert.equal(P.get('removeInfluence')(P.s, m, 3, new Set(['BOHEMIA'])).removed, 0); assert.deepEqual(plain(m.marriages), ['bohemia']);
});

test('Trade connectivity and Disloyal Vassals read Marriage Influence in the Capital, not throughout its Realm', () => {
    const P = table(), m = P.s.mats[0]; m.towns = []; m.marriages = [{ realm: 'venice', disputed: true }];
    assert.equal(P.get('EUTrade').holdsArea(P.s, m, 'VENETIA'), true); assert.equal(P.get('EUTrade').holdsArea(P.s, m, 'DALMATIA'), false);
    m.vassals = [{ name: 'Zara', area: 'DALMATIA', size: 'small', realm: 'venice' }, { name: 'Treviso', area: 'VENETIA', size: 'small', realm: 'venice' }];
    assert.deepEqual(plain(P.get('disloyalAreas')(P.s, m).map(r => r.area)), ['DALMATIA']);
    P.s.mats[1].influence = [{ area: 'VENETIA', value: 2 }]; assert.deepEqual(plain(P.get('disloyalAreas')(P.s, m).map(r => r.area).sort()), ['DALMATIA', 'VENETIA']);
});

test('Marriage opens basic Influence reach but does not consume one of the five shared cube slots', () => {
    const P = table(), m = P.s.mats[0]; m.marriages = ['milan']; m.towns = []; m.influence = []; P.s.mats[1].influence = [{ area: 'LOMBARDY', value: 4 }];
    success(P.run({ t: 'influence', area: 'LOMBARDY', count: 1 })); assert.equal(total(P, m, 'LOMBARDY'), 1);
    P.s.turn.seat = 0; reject(P, { t: 'influence', area: 'LOMBARDY', count: 1 });
});

test('Subjugate price includes rival Marriage Influence and one discount per Capital Area, not per token', () => {
    const P = table(), m = P.s.mats[0]; m.alliances = ['milan']; m.marriages = ['milan', 'mantua']; m.influence = [{ area: 'LOMBARDY', value: 4 }]; P.s.mats[1].marriages = ['milan'];
    const plan = P.get('subjugation')(P.s, m, 'milan'); assert.equal(plan.error, undefined); assert.equal(plan.discount, 1); assert.equal(plan.opponents, 1); assert.equal(plan.price, plan.tax);
});

for (const bot of [false, true]) for (const defensive of [false, true]) test(`${bot ? 'Bot' : 'Human'} ${defensive ? 'defensive' : 'offensive'} CtA pays one fewer physical cube with Marriage`, () => {
    const P = table(), m = P.s.mats[0]; m.alliances = ['bohemia']; m.marriages = [{ realm: 'bohemia', disputed: true }];
    m.bot = bot; m.botPower = 3; m.influence = defensive ? [] : [{ area: 'BOHEMIA', value: 1 }];
    const w = { id: 'w', attacker: defensive ? 'france' : m.id, defender: defensive ? m.id : 'france' }; P.s.wars = [w]; P.s.warSeq = 1; P.s.pendingWar = { war: w.id, of: m.id, ...w };
    P.s.adjacency = { BOHEMIA: ['SEINE', 'AUSTRIA'], SEINE: ['BOHEMIA'], AUSTRIA: ['BOHEMIA'] };
    const r = success(P.run({ t: 'callToArms', realm: 'bohemia', defensive })).result.log.data;
    assert.equal(r.marriageDiscount, 1); assert.equal(r.paid, defensive ? 0 : 1); assert.equal(total(P, m, 'BOHEMIA'), 0);
    assert.deepEqual(plain(m.marriages), [{ realm: 'bohemia', disputed: true }]); assert.equal(bot ? m.botPower : r.units, bot ? 5 : 3);
});

test('Distant CtA pays Colonists rather than illegally placed Influence', () => {
    const P = table(), m = P.s.mats[0]; m.alliances = ['aztec']; m.colonists = 2; m.influence = [{ area: 'MEXICO', value: 2 }];
    const w = { id: 'w', attacker: m.id, defender: 'france' }; P.s.wars = [w]; P.s.pendingWar = { war: w.id, of: m.id, ...w }; P.s.adjacency = { MEXICO: ['AUSTRIA'] };
    const r = success(P.run({ t: 'callToArms', realm: 'aztec' })).result.log.data;
    assert.equal(m.colonists, 0); assert.equal(r.colonists, 2); assert.equal(total(P, m, 'MEXICO'), 2);
});

test('Bot Diplomacy counts Marriage for target thresholds but not as a physical cube/space', () => {
    const P = table(), m = P.s.mats[0], B = P.get('EUBotDiplo'); m.bot = true; m.marriages = ['milan']; m.influence = [{ area: 'LOMBARDY', value: 1 }];
    const r = B.row(P.s, m, 'milan'); assert.equal(r.influence, 2); assert.equal(r.cubes, 1);
    assert.equal(B.influenceOf(P.s, m.id, ['LOMBARDY']), 2); assert.equal(B.cubesIn(P.s, m, 'LOMBARDY'), 1);
});

test('Bot Annex uses the server price and target-Marriage discount, releases NPR Vassals and removes all relations to the annexed NPR', () => {
    const P = table(), m = P.s.mats[0], B = P.get('EUBotDiplo'); Object.assign(m, { bot: true, alliances: ['venice'], marriages: ['venice'] });
    P.s.mats[1].marriages = [{ realm: 'venice', disputed: true }];
    for(const other of Object.values(P.s.mats))other.influence=[];
    const row = B.row(P.s, m, 'venice'); m.influence = [{ area: 'VENETIA', value: 5 }, { area: 'LOMBARDY', value: 2 }];
    const need=row.tax+B.opponentInfluence(P.s,m,row.areas);
    const dependents = P.get('EUNpr').realms().filter(r => P.get('EUNpr').overlord(P.s, r.id) === 'venice').map(r => r.id);
    reject(P, { t: 'botAnnex', realm: 'venice', tax: 1 });
    const result = success(P.run({ t: 'botAnnex', realm: 'venice', tax: need })).result.log.data;
    assert.equal(result.spent, need - 1); assert.equal(result.marriageDiscount, 1); assert.equal(m.prestige, 4);
    assert.deepEqual(plain(m.marriages), []); assert.deepEqual(plain(P.s.mats[1].marriages), []); assert.deepEqual(plain(m.alliances), []);
    assert.equal(m.towns.some(t => t.name === 'Naxos'), false); for (const id of dependents) assert.equal(P.s.nprOverlords[id], null);
});

test('real HUD projection exposes server-filtered religion/partial-cube/Cut Ties forms and hides actions off-turn', () => {
    const P = religionTable(), V = P.get('EUView'), UI = P.get('EUContentUI'), before = JSON.stringify(P.s);
    const v = V.build(P.s, 0), html = UI.diplomacy(v); assert.ok(html.includes('data-state-religion')); assert.ok(html.includes('data-cut-ties')); assert.ok(html.includes('data-cut-count'));
    assert.deepEqual(plain(v.diplo.relationActions.religion), ['protestant']); assert.deepEqual(plain(V.build(P.s, 1).diplo.relationActions.religion), []);
    assert.equal(JSON.stringify(P.s), before);
});

function ctaTable() {
    const P = table(), m = P.s.mats[0]; m.alliances = ['venice']; m.marriages = ['venice']; m.influence = [{ area: 'LOMBARDY', value: 2 }];
    P.s.wars = [{ id: 'w', attacker: m.id, defender: 'france' }]; P.s.pendingWar = { war: 'w', of: m.id, defender: 'france' }; P.s.warSeq = 1;
    P.s.adjacency = { VENETIA: ['AUSTRIA', 'SEINE'], LOMBARDY: ['AUSTRIA'] }; return P;
}
test('CtA selects actual cubes outside the Marriage Capital while still receiving the Realm-wide payment discount', () => {
    const P = ctaTable(), m = P.s.mats[0];
    const d = success(P.run({ t: 'callToArms', realm: 'venice', influence: [{ area: 'LOMBARDY', count: 1 }] })).result.log.data;
    assert.equal(d.paid, 1); assert.equal(d.marriageDiscount, 1); assert.equal(total(P, m, 'LOMBARDY'), 1);
});
for (const cmd of [
    { t: 'callToArms', realm: 'venice', defensive: true },
    { t: 'callToArms', realm: 'venice', casus: true, defender: 'castile' },
    { t: 'callToArms', realm: 'venice', influence: [{ area: 'LOMBARDY', count: 2 }] },
    { t: 'callToArms', realm: 'venice', influence: [{ area: 'BOHEMIA', count: 1 }] },
    { t: 'callToArms', realm: 'venice', influence: [{ area: 'LOMBARDY', count: -1 }] },
    { t: 'callToArms', realm: 'venice', influence: [{ area: 'LOMBARDY', count: 0.5 }] },
]) test('CtA rejects forged war kind, targets or cube payment: ' + JSON.stringify(cmd), () => reject(ctaTable(), cmd));

test('a fabricated defensive CtA without an actual defensive War cannot activate an NPR for free', () => {
    const P = ctaTable(); P.s.pendingWar = null; P.s.wars = []; reject(P, { t: 'callToArms', realm: 'venice', defensive: true });
});

test('the Bot military target limit sums cube values plus Marriage instead of counting rows', () => {
    const P = table(), m = P.s.mats[0], B = P.get('EUBotTarget'); m.bot = true; m.marriages = ['bohemia']; m.influence = [{ area: 'BOHEMIA', value: 3 }];
    assert.equal(B.influenceOn(P.s, m, ['BOHEMIA']), 4);
    assert.equal(B.invalidMilitary(P.s, m, 'bohemia').ok, false);
    m.marriages = []; m.influence = [{ area: 'BOHEMIA', value: 4 }]; assert.equal(B.influenceOn(P.s, m, ['BOHEMIA']), 4);
});

test('legacy Event predicates also see Marriage-only Influence without making it a removable cube', () => {
    const P = table(), m = P.s.mats[0]; m.marriages = ['bohemia'];
    assert.equal(P.get('conditionHolds')(P.s, { kind: 'influenceAny', realm: 'bohemia' }, m.id), true);
    assert.equal(P.get('conditionHolds')(P.s, { kind: 'holdOrInfluence', area: 'BOHEMIA' }, m.id), true);
    assert.equal(P.get('conditionHolds')(P.s, { kind: 'influence', min: 1 }, m.id), true);
    assert.equal(P.get('conditionHolds')(P.s, { kind: 'influence', min: 2 }, m.id), false);
});

test('Event stateFaith retains its printed exception instead of invoking ordinary State Religion penalties', () => {
    const P = religionTable(), m = P.s.mats[0], before = plain(m.marriages), prestige = m.prestige;
    const r = P.get('applyContentPlan')(P.s, m, [{ op: 'stateFaith', faith: 'protestant' }]); success(r);
    assert.equal(m.religion, 'protestant'); assert.equal(m.prestige, prestige); assert.deepEqual(plain(m.marriages), before);
});
