// Rules 2.0 §§4.3–5, 9, 10, 11, 13, 14, 18. These assert outcomes,
// not registration or declining every optional instruction.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, answer, finishChoices, reject, plain, beginEvent } from './eu-content-support.mjs';

function units(P, seat, area, count, type = 'infantry') {
    const m = P.s.mats[seat]; m.armies = []; m.units = []; m.manpowerExhausted = 0;
    P.get('addUnits')(m, area, type, count, false);
}
function flow(P, who, step) {
    P.s.procedureQueue.push({ who, step, scope: 'root' });
    success(P.get('runRuleProcedures')(P.s));
}
function reload(P) {
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    return { ...P, s: save.state, run: (cmd, seat = 0) => P.R.apply(save.state, cmd, { seat }) };
}
function step(P, stage) { P.s.turn.phase = 'peace'; P.s.turn.step = stage; P.s.peace ||= {}; return P.run({ t: 'peaceStep' }); }
function occupy(P, seat, name) {
    const row = P.get('EUSiege').provinces(P.s).find(p => p.name === name); assert.ok(row, name);
    const mat = P.s.mats[seat]; (mat.occupied ||= []).push({ name, owner: row.owner, npr: row.npr, size: row.size });
    for (const m of Object.values(P.s.mats)) for (const t of [...m.towns, ...m.vassals]) if (t.name === name) t.occupiedBy = { realm: mat.id, seat, size: t.size };
    return row;
}
function war(P, a, b) { const w = { id: 'war-' + (++P.s.warSeq), attacker: a, defender: b }; P.s.wars.push(w); return w; }
function passWindows(P, max = 60) {
    for (let i = 0; P.s.contentEvent?.source === 'battleWindow' && i < max; i++) {
        const q = P.s.contentEvent.question; assert.ok(q);
        success(answer(P, q.choices.find(c => c.id === 'no')?.id || q.choices[0].id));
    }
}
function settleRound(P) {
    for (let i = 0; P.s.contentEvent && i < 120; i++) {
        const q = P.s.contentEvent.question; assert.ok(q);
        const first = q.choices.find(c => c.id === 'continue') || q.choices.find(c => c.id === 'no') || q.choices[0];
        success(answer(P, first.id));
    }
}

test('Phase 3 A expires all Truces/CB once; unused CB alone costs Prestige; host cannot jump to Income', () => {
    const P = contentTable(['france', 'england']); const m = P.s.mats[0];
    m.casusBelli = ['england', 'venice']; m.prestige = 10; war(P, 'france', 'england'); P.s.truces = [{ a: 'france', b: 'venice' }];
    success(step(P, 'A')); assert.equal(m.prestige, 8); assert.deepEqual(plain(m.casusBelli), []); assert.deepEqual(plain(P.s.truces), []);
    assert.equal(P.s.turn.step, 'B'); reject(P, { t: 'nextPhase' });
});

test('Phase 3 G/H are owner-private, clockwise, saved choices, not host-chosen automatic Towns', () => {
    const P = contentTable(['france', 'england']); P.s.turn.first = 1;
    for (const m of Object.values(P.s.mats)) { m.towns.forEach(t => t.unrest = false); m.vassals.forEach(t => t.unrest = false); }
    war(P, 'france', 'england'); success(step(P, 'H'));
    assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    const Q = reload(P), q = P.s.contentEvent.question, before = P.s.rng;
    reject(P, { t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: q.choices[0].id }, 0);
    for (const R of [P, Q]) finishChoices(R);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, before);
    for (const m of Object.values(P.s.mats)) assert.equal(m.towns.filter(t => t.unrest).length, 2);
    assert.equal(P.s.turn.step, 'I');
});

test('Rebel power and manpower choices preserve dice and exhaust the selected deployed Regular', () => {
    const P = contentTable(['france', 'england']); const m = P.s.mats[0]; units(P, 0, 'SEINE', 2, 'cavalry');
    flow(P, m.id, { op: 'rebelResult', result: 'power', area: 'SEINE' });
    const before = m.monarch.mil; success(answer(P, 'mil')); assert.equal(m.monarch.mil, before - 1);
    flow(P, m.id, { op: 'rebelResult', result: 'manpower', area: 'SEINE' });
    success(answer(P, JSON.stringify(['SEINE', 'cavalry'])));
    assert.equal(m.manpowerExhausted, 1); assert.equal(m.armies[0].units[0].count, 1);
});

test('Rebel fallback takes the compulsory Loan and Bankruptcy; no arbitrary player reroll is allowed', () => {
    const P = contentTable(['france', 'england']), m = P.s.mats[0]; m.monarch = { adm: 0, dip: 0, mil: 0 }; m.ducats = 0; m.interest = [];
    flow(P, m.id, { op: 'rebelResult', result: 'power', area: 'SEINE' }); assert.equal(m.ducats, 3); assert.equal(m.interest.length, 1);
    m.ducats = 0; m.interest = Array.from({ length: 5 }, () => ({}));
    flow(P, m.id, { op: 'rebelResult', result: 'ducats', area: 'SEINE' }); assert.equal(m.bankrupt, 1);
    reject(P, { t: 'rollRebels', area: 'SEINE' });
});

test('Rebel Liberation returns the occupying Town, restores lawful ownership and supplies CB without a Truce', () => {
    const P = contentTable(['france', 'england']); occupy(P, 0, 'London');
    const town = P.s.mats[1].towns.find(t => t.name === 'London'); town.unrest = true;
    const m = P.s.mats[0]; m.armies = []; m.units = []; P.s.truces = [{ a: 'france', b: 'england' }];
    flow(P, 'france', { op: 'rebelResult', result: 'rebellion', area: town.area }); finishChoices(P);
    assert.ok(!town.occupiedBy); assert.ok(m.casusBelli.includes('england')); assert.equal(P.s.truces.length, 0);
    assert.ok(!m.occupied.some(t => t.name === 'London'));
});

test('Phase C siege is Large-first and cannot be repeated through the legacy host shortcut', () => {
    const P = contentTable(['france', 'england']), m = P.s.mats[0];
    const area = 'SEINE'; m.towns.filter(t => t.area === area).forEach(t => t.unrest = true);
    P.get('setRebelCount')(P.s, area, 2); success(step(P, 'C')); finishChoices(P);
    assert.ok(m.towns.find(t => t.name === 'Champagne').rebel); assert.equal(P.s.turn.step, 'D');
    reject(P, { t: 'rebelSiege' });
});

test('Phase E penalizes occupied Town Tax, not Vassal Tax; F reopens disputed succession', () => {
    const P = contentTable(['france', 'england']), m = P.s.mats[0];
    m.prestige = 12; m.towns[0].rebel = {}; m.towns[0].size = 'large'; m.vassals.forEach(t => t.rebel = {});
    success(step(P, 'E')); assert.equal(m.prestige, 10);
    m.interregnum = true; m.ruler = null; P.s.mats[1].marriages = ['france']; const stability = m.stability;
    success(P.run({ t: 'peaceStep' })); finishChoices(P); assert.equal(m.stability, stability - 1);
    assert.equal(P.get('marriageIsDisputed')(P.s, 'england', 'france'), true);
});

test('NPR Invasion is alphabetical/seeded, excludes an Active Ally and respects neutral land Units', () => {
    const P = contentTable(['france', 'england']); war(P, 'france', 'burgundy');
    const result = P.get('nprInvasion')(P.s, 'burgundy', new Set()); assert.equal(result.ok, true, result.reason);
    assert.equal(P.get('rebelCount')(P.s, result.area), result.units);
    const Q = contentTable(['france', 'england']); war(Q, 'france', 'burgundy'); Q.s.mats[0].activeAllies = ['burgundy'];
    assert.equal(Q.get('nprInvasion')(Q.s, 'burgundy', new Set()).ok, false);
});

for (const accept of [false, true]) test('Receiving defensive CtA after Pass preserves exemption or joins despite an enemy Truce: ' + accept, () => {
    const P = contentTable(['france', 'england', 'castile']), a = P.s.mats[0], b = P.s.mats[1];
    a.alliances = ['england']; b.alliances = ['france']; b.hasPassed = true;
    const w = war(P, 'castile', 'france'); P.s.pendingWar = { war: w.id, of: 'france', ally: 'england' };
    P.s.truces = [{ a: 'england', b: 'castile' }]; const before = b.prestige;
    success(P.run({ t: 'ctaAnswer', from: 'france', accept }, 1)); finishChoices(P);
    assert.equal(b.prestige, before);
    if (accept) assert.ok(P.get('warBetween')(P.s, 'england', 'castile'));
    else { assert.ok(!b.alliances.includes('france')); assert.ok(P.s.truces.some(t => [t.a, t.b].includes('france') && [t.a, t.b].includes('england'))); }
    reject(P, { t: 'ctaAnswer', from: 'france', accept }, 1);
});

test('Defensive refusal costs Prestige/Influence, then SENDER privately chooses CB instead of Truce', () => {
    const P = contentTable(['france', 'england', 'castile']), a = P.s.mats[0], b = P.s.mats[1];
    a.alliances = ['england']; b.alliances = ['france']; b.influence = [{ area: 'SEINE', value: 3 }, { area: 'LOIRE', value: 3 }];
    const w = war(P, 'castile', 'france'); P.s.pendingWar = { war: w.id, of: 'france', ally: 'england' }; const before = b.prestige;
    success(P.run({ t: 'ctaAnswer', from: 'france', accept: false }, 1));
    assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'resolve', { pick: ['SEINE', 'SEINE', 'SEINE', 'LOIRE', 'LOIRE'] }));
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'yes'));
    assert.equal(b.prestige, before - 2); assert.equal(b.influence.reduce((n, t) => n + t.value, 0), 1);
    assert.ok(a.casusBelli.includes('england')); assert.ok(!P.s.truces.some(t => [t.a, t.b].includes('england')));
});

test('Offensive CtA cannot bypass Pass/Truce/alliance DoW restrictions; forged recipient/context rejects atomically', () => {
    const P = contentTable(['france', 'england', 'castile']); P.s.mats[1].alliances = ['france'];
    const w = war(P, 'france', 'castile'); P.s.pendingWar = { war: w.id, of: 'france', ally: 'england' }; P.s.mats[1].hasPassed = true;
    reject(P, { t: 'ctaAnswer', from: 'france', accept: true }, 1);
    reject(P, { t: 'ctaAnswer', from: 'france', accept: false, defensive: true }, 1);
    reject(P, { t: 'ctaAnswer', from: 'france', accept: false }, 2);
});

test('Defensive CtA breaks a conflicting PR Alliance, but does not call that enemy PR again', () => {
    const P = contentTable(['france', 'england', 'castile']); P.s.mats[1].alliances = ['france', 'castile']; P.s.mats[2].alliances = ['england'];
    const w = war(P, 'castile', 'france'); P.s.pendingWar = { war: w.id, of: 'france', ally: 'england' };
    success(P.run({ t: 'ctaAnswer', from: 'france', accept: true }, 1)); finishChoices(P);
    assert.ok(!P.s.mats[1].alliances.includes('castile')); assert.ok(!P.s.mats[2].alliances.includes('england'));
    assert.equal(P.s.turn.seat, 0);
});

test('NPR defensive CtA activation is optional; declining activation retains full NPR defense', () => {
    const P = contentTable(['france', 'england']); P.s.mats[1].alliances = ['scotland'];
    const w = war(P, 'france', 'scotland'); P.s.pendingWar = { war: w.id, of: 'scotland', ally: 'england' };
    success(P.run({ t: 'ctaAnswer', from: 'scotland', accept: true }, 1));
    assert.equal(P.s.contentEvent.question.task.step.stage, 'activate'); success(answer(P, 'no')); finishChoices(P);
    assert.ok(!(P.s.mats[1].activeAllies||[]).includes('scotland')); assert.ok(P.get('warBetween')(P.s, 'england', 'france'));
});

test('Multi-Area Influence charges first cube 1 DIP and each later money cube 3 Ducats, spends one Turn', () => {
    const P = contentTable(['austria', 'france']); const m = P.s.mats[0]; m.influence = []; m.monarch.dip = 5; m.ducats = 40;
    P.get('snapshotTurnRules')(P.s);
    const areas = P.s.turn.reach.austria.filter(a => P.get('influenceAreaLegal')(P.s, a)); assert.ok(areas.length > 1);
    success(P.run({ t: 'influence', lines: [{ area: areas[0], count: 2, ducats: true }, { area: areas[1], count: 1, ducats: true }] }));
    assert.equal(m.monarch.dip, 4); assert.equal(m.ducats, 34); assert.equal(P.s.turn.seat, 1);
    assert.equal(m.influence.reduce((n, t) => n + t.value, 0), 3);
});

test('Influence cannot extend reach during the Turn, exceed shared five, borrow gray cubes or place three/Area', () => {
    const P = contentTable(['austria', 'france']); const m = P.s.mats[0]; m.influence = []; P.get('snapshotTurnRules')(P.s);
    const area = P.s.turn.reach.austria.find(a => P.get('influenceAreaLegal')(P.s, a));
    reject(P, { t: 'influence', lines: [{ area, count: 3 }] });
    P.s.mats[1].influence = [{ area, value: 5 }]; reject(P, { t: 'influence', area, count: 1 });
    P.s.mats[1].influence = []; P.s.turn.reach.austria = []; reject(P, { t: 'influence', area, count: 1 });
});

test('Imperial cube identity survives shared effects; Subjugate never spends it', () => {
    const P = contentTable(['austria', 'france']), m = P.s.mats[0]; m.influence = [{ area: 'BOHEMIA', value: 2, imperial: true }];
    P.get('applyTokenStep')(P.s, m, { field: 'influence', area: 'BOHEMIA', amount: 1 });
    assert.equal(m.influence.find(i => i.imperial).value, 2); assert.equal(m.influence.find(i => !i.imperial).value, 1);
    m.alliances = ['bohemia']; const r = P.get('subjugation')(P.s, m, 'bohemia', 'vassalize'); assert.ok(r.error);
});

for (const [authority, roll, delta] of [[4, 2, -1], [2, 4, 1], [3, 3, 0], [3, 1, -1], [3, 6, 1]]) test(`NPR Emperor exact Authority table: ${authority}/${roll}`, () => {
    const P = contentTable(['france', 'england']); P.s.nprEmpire = { id: 'austria', emperor: true, npr: true, imperialAuthority: authority, influence: [] };
    const r = P.get('nprEmperorRoll')(P.s, roll); assert.equal(r.after - r.before, delta);
});

test('HRE defense creates a separate pool, keeps normal Manpower unchanged and empties at Peace/Cleanup', () => {
    const P = contentTable(['austria', 'france']); const m = P.s.mats[0]; m.emperor = true; m.imperialAuthority = 3; m.influence = [{ area: 'SAXONY', value: 2, imperial: true }, { area: 'BOHEMIA', value: 3 }];
    const before = m.manpowerAvailable; P.get('activateHreDefence')(P.s, m, 'france');
    assert.equal(m.manpowerAvailable, before); assert.equal(m.imperialManpower, 5);
    P.get('clearImperialManpower')(P.s, m); assert.equal(m.imperialManpower, 0); assert.equal(m.emperorDefence, false);
});

test('Cleanup has saved gray redistribution, real quantity and no Turn or private projection leak', () => {
    const P = contentTable(['austria', 'france']); const m = P.s.mats[0]; m.emperor = true; m.imperialAuthority = 3; m.influence = [{ area: 'BOHEMIA', value: 1, imperial: true }, { area: 'LOMBARDY', value: 1 }];
    flow(P, 'austria', { op: 'imperialRedistribute' }); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    finishChoices(P); assert.equal(m.influence.filter(i => i.imperial).reduce((n, i) => n + i.value, 0), 3);
    assert.equal(P.get('regularInfluence')(m, 'LOMBARDY'), 1); assert.equal(P.s.turn.seat, 0);
});

test('Multifaction Battle has one combined roll; Main Defender tie belongs to last defender, losses alternate factions', () => {
    const P = contentTable(['france', 'england', 'castile']); units(P, 0, 'SEINE', 6); units(P, 1, 'SEINE', 3); units(P, 2, 'SEINE', 3);
    war(P, 'france', 'england'); war(P, 'france', 'castile'); P.s.mats[2].lastTurn = 99;
    const b = P.get('startBattle')(P.s, 'SEINE', 0, 'LOIRE'); P.env.get("rollDie = () => 'infantry'");
    success(P.run({ t: 'fight' })); assert.equal(P.s.contentEvent.question.seat, 2);
    success(answer(P, '2')); passWindows(P); // equal defensive faction sizes: Active chooses order
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'pr:2')); settleRound(P);
    assert.equal(b.defender, 2); assert.equal(b.dice.attacker.rolls.length, 3);
    assert.equal(P.get('unitsIn')(P.s, 2, 'SEINE', false), 1); assert.equal(P.get('unitsIn')(P.s, 1, 'SEINE', false), 2);
});

test('Battle Actions are attacker then defender, private hand selected and paid once, no early Retreat', () => {
    const P = contentTable(['france', 'england']); units(P, 0, 'SEINE', 10); units(P, 1, 'SEINE', 10); war(P, 'france', 'england');
    P.s.hands[0] = [{ id: 'MIL-02-1', instance: 'atk-card', paid: true }]; P.s.hands[1] = [{ id: 'MIL-10-1', instance: 'def-card', paid: true }];
    P.s.mats[0].monarch.mil = 5; P.s.mats[1].monarch.mil = 5;
    const b = P.get('startBattle')(P.s, 'SEINE', 0, 'LOIRE'); reject(P, { t: 'retreat', where: 'SEINE', to: 'LOIRE' });
    P.env.get("rollDie = () => 'blank'"); success(P.run({ t: 'fight' }));
    while (P.s.contentEvent.question.task.step.stage !== 'actions') success(answer(P, 'no'));
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'atk-card'));
    assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'def-card'));
    const pick = P.View.build(P.s,1).eventResolution.decision;
    assert.equal(pick.kind,'battleDicePick'); assert.equal(pick.sourceTitle,'Superior Tactics');
    assert.equal(pick.variants[0].choices[0].count,3); assert.equal(P.View.build(P.s,0).eventResolution.decision, undefined);
    success(answer(P, 'resolve', { pick: ['infantry', 'cavalry', 'artillery'] })); settleRound(P);
    assert.equal(P.s.mats[0].monarch.mil, 4); assert.equal(P.s.mats[1].monarch.mil, 4);
    assert.equal(P.s.battles[0].dice.attacker.rolls.length, 6); assert.equal(P.s.battles[0].dice.defender.rolls.length, 6);
    assert.equal(P.s.hands[0].length + P.s.hands[1].length, 0);
});

test('Rebel survivors are written back to map counts after the same owner casualty engine', () => {
    const P = contentTable(['france', 'england']); units(P, 0, 'SEINE', 1); P.get('setRebelCount')(P.s, 'SEINE', 6);
    P.s.turn.phase = 'peace'; P.env.get("rollDie = () => 'infantry'"); flow(P, 'france', { op: 'phaseBattle', area: 'SEINE' });
    const b = P.s.battles.find(b => b.open); success(P.run({ t: 'fight' })); passWindows(P); finishChoices(P);
    assert.equal(b.open, false); assert.equal(P.get('rebelCount')(P.s, 'SEINE'), 5);
});

test('A Bot fights the Battle of a Phase step itself: no seat at the table can press the button', () => {
    const P = contentTable(['france', 'england']); units(P, 0, 'SEINE', 6); P.get('setRebelCount')(P.s, 'SEINE', 2);
    P.s.mats[0].bot = true; P.s.bots[0] = { realm: 'france', level: 'normal' }; P.s.turn.phase = 'peace';
    flow(P, 'france', { op: 'phaseBattle', area: 'SEINE' });
    assert.equal(P.s.battles.at(-1).open, false); assert.ok(!P.s.contentEvent?.waitingBattle);
});

test('A Regent who may not Declare War gets no War target from an Event', () => {
    const P = contentTable(['france', 'england']), allowed = P.get('scriptWarAllowed');
    P.s.wars = []; P.s.truces = [];
    assert.equal(allowed(P.s, 'france', 'england', {}), true);
    P.s.mats[0].ruler = { ...P.s.mats[0].ruler, regent: true, noWar: true };
    assert.equal(allowed(P.s, 'france', 'england', {}), false);
});

test('NPR MC and NC are distinct per-Province ledgers; shared MC is not minted twice', () => {
    const P = contentTable(['france', 'england']); const id = 'burgundy', area = 'BURGUNDY';
    const first = P.get('consumeNprCapacity')(P.s, id, area, false); assert.ok(first > 0);
    assert.equal(P.get('consumeNprCapacity')(P.s, id, area, false), 0);
    assert.ok(Object.keys(P.s.turn.nprCapacity.mc).length > 0); assert.equal(Object.keys(P.s.turn.nprCapacity.nc).length, 0);
    const Q = reload(P); assert.equal(Q.get('nprDefence')(Q.s, id, area).units, 0);
});

test('Already-hostile at start of Turn suppresses defense, but a fresh DoW does not', () => {
    const P = contentTable(['france', 'england']); units(P, 0, 'BURGUNDY', 2);
    P.get('snapshotTurnRules')(P.s); war(P, 'france', 'burgundy');
    assert.equal(P.get('nprBlockedAtTurnStart')(P.s, 'burgundy', 'BURGUNDY', false), false);
    P.get('snapshotTurnRules')(P.s); assert.equal(P.get('nprBlockedAtTurnStart')(P.s, 'burgundy', 'BURGUNDY', false), true);
});

function boardFixture() {
    const P = contentTable(['france', 'england']); const a = P.s.mats[0], b = P.s.mats[1];
    war(P, a.id, b.id); units(P, 0, 'SEINE', 8); units(P, 1, 'LONDON', 2);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    const own = a.towns.find(t => !t.capital && t.size === 'small'), other = b.towns.find(t => !t.capital && t.size === 'small');
    occupy(P, 1, own.name); occupy(P, 0, other.name); return { P, own, other };
}

test('Keep Board equal-Tax exchange returns both lawful tokens without ransom or conquest Claims', () => {
    const { P, own, other } = boardFixture(); const a = P.s.mats[0], b = P.s.mats[1], ducats = [a.ducats, b.ducats];
    success(P.run({ t: 'peace', realm: 'england', term: 'board', plan: { exchange: { give: [other.name], receive: [own.name] } } })); finishChoices(P);
    assert.ok(a.towns.some(t => t.name === own.name && !t.occupiedBy)); assert.ok(b.towns.some(t => t.name === other.name && !t.occupiedBy));
    assert.deepEqual([a.ducats, b.ducats], ducats); assert.equal(P.s.wars.length, 0);
});

test('Keep Board rejects unequal/duplicate/Cores liberation plans before any War, RNG or treasury mutation', () => {
    const { P, own, other } = boardFixture();
    reject(P, { t: 'peace', realm: 'england', term: 'board', plan: { exchange: { give: [other.name], receive: [] } } });
    reject(P, { t: 'peace', realm: 'england', term: 'board', plan: { returns: [{ province: other.name }], liberate: [{ province: other.name }] } });
    const core = P.s.mats[1].towns.find(t => !t.capital && P.get('missionIsCore')(P.s, t.name, 'england')); occupy(P, 0, core.name);
    reject(P, { t: 'peace', realm: 'england', term: 'board', plan: { liberate: [{ province: core.name }] } });
});

test('Negotiated Keep Board needs HUMAN consent and may name either Victor; refusal changes no land/resources', () => {
    const { P, own, other } = boardFixture(); const before = JSON.stringify(P.s.mats);
    success(P.run({ t: 'peace', realm: 'england', term: 'board', negotiated: true, victor: 'england' }));
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(JSON.stringify(P.s.mats), before);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    success(answer(P, 'no')); assert.equal(JSON.stringify(P.s.mats), before); assert.equal(P.s.wars.length, 1);
});

test('Negotiated returns use the exact agreed price, accept once after reload, and waive Victory not additional requirements', () => {
    const { P, other } = boardFixture(); const a = P.s.mats[0], b = P.s.mats[1], before = a.ducats;
    reject(P, { t: 'peace', realm: 'england', term: 'annexation', negotiated: true });
    reject(P, { t: 'peace', realm: 'england', term: 'succession', negotiated: true });
    success(P.run({ t: 'peace', realm: 'england', term: 'board', negotiated: true, plan: { returns: [{ province: other.name, price: 2 }] } }));
    const Q = reload(P);
    for (const R of [P, Q]) { success(answer(R, 'yes')); finishChoices(R); }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.mats[0].ducats, before + 2);
    assert.equal(P.s.wars.length, 0);
});

test('Keep Board private planner cancels atomically and stores no hidden plan in another seat view', () => {
    const { P, own, other } = boardFixture(); const before = JSON.stringify(P.s.mats);
    success(P.run({ t: 'peace', realm: 'england', term: 'board', configure: true })); assert.equal(P.s.contentEvent.source, 'boardPlanner');
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    const read = () => P.View.build(P.s,0).eventResolution.decision;
    assert.equal(read().kind,'boardPlanner');
    assert.deepEqual(plain(read().provinces.find(r=>r.name===other.name)),{name:other.name,owner:'england',occupier:'france',tax:1});
    assert.equal(read().provinces.find(r=>r.name===own.name).occupier,'england');
    success(answer(P,JSON.stringify(['exchange',other.name]))); assert.ok(!read().variants.some(v=>v.id==='done'));
    assert.deepEqual(plain(read().plan.exchange.give),[other.name]);
    success(answer(P, 'cancel')); assert.equal(JSON.stringify(P.s.mats), before); assert.equal(P.s.wars.length, 1);
});
