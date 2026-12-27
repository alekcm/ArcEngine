// §11.3 / §10.1 / §4.5: ending one Active Alliance is a choice from the
// owner's common black pool. Peace returns all cubes; Cleanup recalls them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, reject, answer, beginEvent, finishChoices, plain, finishPeacePhase } from './eu-content-support.mjs';

const infantry = JSON.stringify(['EAST ANGLIA', 'infantry', false, true]);
const cavalry = JSON.stringify(['WALES & WESSEX', 'cavalry', false, true]);
function armies(mat, rows) {
    mat.armies = plain(rows);
    mat.units = mat.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
}
function blackPool(P, seat = 0) {
    const m = P.s.mats[seat];
    m.alliances = ['portugal', 'saxony']; m.activeAllies = ['portugal', 'saxony'];
    m.alliedStrength = { portugal: 5, saxony: 4 }; m.alliedManpower = 2; m.alliedUnits = 7;
    m.manpowerAvailable = 6; m.manpowerExhausted = 3; m.stability = 3;
    m.influence = [{ area: 'PORTUGAL', value: 4 }, { area: 'SAXONY', value: 2 }];
    armies(m, [{ where: 'EAST ANGLIA', units: [{ type: 'infantry', count: 3, allied: true },
        { type: 'infantry', count: 3 }, { type: 'infantry', count: 2, mercenary: true }] },
    { where: 'WALES & WESSEX', units: [{ type: 'cavalry', count: 2, allied: true }] }]);
    return m;
}
function table(realms = ['england', 'france', 'castile'], owner = 0) {
    const P = contentTable(realms), m = blackPool(P, owner), enemy = realms.find((_, i) => i !== owner);
    P.s.wars = [{ id: 'main', attacker: m.id, defender: enemy },
        { id: 'portugal-war', attacker: 'portugal', defender: enemy, allyOf: m.id, joined: 'main', npr: true },
        { id: 'saxony-war', attacker: 'saxony', defender: enemy, allyOf: m.id, npr: true }];
    P.s.warSeq = 3;
    return P;
}
function occupation(P, seat, name) {
    const row = P.get('EUSiege').province(P.s, name), mat = P.s.mats[seat];
    if (row.owner !== 'npr') {
        const t = P.s.mats[row.seat].towns.find(t => t.name === name);
        t.occupiedBy = { seat, realm: mat.id, size: row.size };
    }
    (mat.occupied ||= []).push({ name, area: row.area, owner: row.owner, npr: row.npr, size: row.size });
}
function beginScript(P, tasks, actor = 0) {
    P.s.contentEvent = { version: 2, source: 'scenario', id: 'TEST:allied', title: 'Allied return', actor,
        qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [],
        tasks: tasks.map(t => ({ scope: 'root', ...t })) };
    success(P.get('scriptRun')(P.s));
}
function command(P, pick = [infantry, infantry, infantry]) {
    return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'resolve', targets: { pick } };
}
function cut(P, alliances = ['portugal'], seat = 0) { return success(P.run({ t: 'cutTies', alliances }, seat)); }
const black = m => (m.alliedManpower || 0) + m.units.filter(u => u.allied).reduce((n, u) => n + u.count, 0);
const nonBlack = m => plain(m.units.filter(u => !u.allied));
function consistent(m) {
    assert.deepEqual(plain(m.units), plain(m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })))));
    assert.equal(m.alliedUnits, black(m));
}

test('Cut Ties: choose deployed Infantry instead of reserve, leaving Regulars, Mercenaries and the other Ally intact', () => {
    const P = table(), m = P.s.mats[0], regulars = nonBlack(m), turn = plain(P.s.turn);
    cut(P);
    assert.equal(black(m), 7, 'no reserve-first subtraction before the answer');
    assert.equal(P.s.contentEvent.question.count, 3, 'half PRE-War Strength 5, rounded up');
    assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(m.stability, 1);
    assert.deepEqual(plain(m.influence), [{ area: 'SAXONY', value: 2 }]);
    assert.equal(m.alliances.includes('portugal'), false); assert.equal(m.alliedStrength.portugal, undefined);
    assert.equal(P.s.wars.find(w => w.id === 'portugal-war').allyOf, undefined);
    success(P.run(command(P)));
    assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.turn), turn, 'a Minor Action does not spend a Turn');
    assert.equal(m.alliedManpower, 2); assert.equal(m.manpowerAvailable, 6); assert.equal(m.manpowerExhausted, 3);
    assert.deepEqual(nonBlack(m), regulars); assert.deepEqual(plain(m.activeAllies), ['saxony']);
    assert.deepEqual(plain(m.alliedStrength), { saxony: 4 }); assert.equal(black(m), 4); consistent(m);
});

test('one saved answer can split losses between Available Manpower and a chosen Cavalry Army', () => {
    const P = table(); cut(P);
    const loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded);
    const cmd = command(P, ['reserve', cavalry, cavalry]), rng = P.s.rng;
    success(P.run(cmd)); success(P.R.apply(loaded.state, cmd, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state)); assert.equal(P.s.rng, rng);
    const m = P.s.mats[0]; assert.equal(m.manpowerAvailable, 5); assert.equal(m.alliedManpower, 1);
    assert.equal(m.armies.some(a => a.where === 'WALES & WESSEX'), false); assert.equal(m.manpowerExhausted, 3); consistent(m);
    reject(P, cmd);
});

test('foreign, forged, stale, under/over-count, over-capacity and extra-field answers all roll back atomically', () => {
    const P = table(); cut(P); const cmd = command(P);
    for (const seat of [1, 2, -1]) reject(P, cmd, seat);
    for (const pick of [[infantry, infantry], [infantry, infantry, infantry, infantry], ['reserve', 'reserve', 'reserve'],
        [cavalry, cavalry, cavalry], [infantry, infantry, 'unknown'],
        [infantry, infantry, JSON.stringify(['EAST ANGLIA', 'infantry', false, false])],
        [infantry, infantry, JSON.stringify(['EAST ANGLIA', 'infantry', true, false])]]) reject(P, { ...cmd, targets: { pick } });
    for (const change of [{ decision: cmd.decision + 1 }, { event: 'ALLIED:old' }, { reward: 'skip' },
        { action: { t: 'endTurn' } }, { targets: { ...cmd.targets, forged: ['reserve'] } }]) reject(P, { ...cmd, ...change });
    for (const t of ['endTurn', 'nextPhase', 'pass', 'cutTies', 'recruit']) reject(P, { t });
    success(P.run(cmd));
});

test('projection is read-only and only the owner sees pending options, not host, spectator or another recipient', () => {
    const P = table(['france', 'england', 'castile'], 1); P.s.mats[1].hasPassed = true; beginScript(P, [{ who: 'england', step: { op: 'removeRelation', type: 'alliance', target: 'portugal' } }]);
    const before = JSON.stringify(P.s), V = P.get('EUView');
    for (const seat of [0, 2, -1]) {
        const view = V.build(P.s, seat);
        assert.equal(view.eventResolution.decision, undefined); assert.equal(view.alliedReturnQueue, undefined);
        assert.equal(JSON.stringify(view).includes('returnAlliedUnits'), false);
    }
    assert.equal(V.build(P.s, 1).eventResolution.decision.variants[0].choices[0].count, 3);
    assert.equal(JSON.stringify(P.s), before);
    success(P.run(command(P), 1)); assert.equal(P.s.mats[1].hasPassed, true); assert.equal(P.s.turn.seat, 0);
});

test('multiple Alliance endings use saved FIFO decisions, recompute surviving sources and do not double-remove', () => {
    const P = table(); cut(P, ['portugal', 'saxony']);
    assert.equal(P.s.contentEvent.question.task.step.ally, 'portugal');
    const first = command(P, ['reserve', infantry, infantry]); success(P.run(first));
    assert.equal(P.s.contentEvent.question.task.step.ally, 'saxony');
    assert.equal(P.s.contentEvent.question.count, 2);
    assert.equal(P.s.contentEvent.question.choices.find(r => r.id === infantry).limit, 1);
    reject(P, first); reject(P, command(P, [infantry, infantry]));
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    const second = command(P, [cavalry, cavalry]); success(P.run(second)); success(P.R.apply(saved.state, second, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(black(P.s.mats[0]), 2);
    assert.deepEqual(plain(P.s.mats[0].activeAllies), []); consistent(P.s.mats[0]); reject(P, second);
});

test('an invalid later Cut Ties target cannot leave an Alliance detached or a loss queued', () => {
    const P = table(); reject(P, { t: 'cutTies', alliances: ['portugal', 'not-a-realm'] });
});

test('losses are capped by surviving black cubes, not replaced with Regular casualties or Exhausted Manpower', () => {
    const P = table(), m = P.s.mats[0];
    P.get('takeUnits')(m, 'EAST ANGLIA', 'infantry', 3, false, true);
    P.get('takeUnits')(m, 'WALES & WESSEX', 'cavalry', 2, false, true);
    const regulars = nonBlack(m); cut(P);
    assert.equal(P.s.contentEvent, null); assert.equal(black(m), 0); assert.equal(m.manpowerAvailable, 4);
    assert.deepEqual(nonBlack(m), regulars); assert.equal(m.manpowerExhausted, 3); consistent(m);
    const log = P.s.log.find(r => r.kind === 'cutTies').data.steps.find(s => s.op === 'returnAlliedUnits');
    assert.equal(log.required, 3); assert.equal(log.returned, 2);
});

test('a single fungible reserve source requires no fake choice and preserves the Regular reserve', () => {
    const P = table(), m = P.s.mats[0]; armies(m, []); m.alliedManpower = 8; m.manpowerAvailable = 12;
    cut(P); assert.equal(P.s.contentEvent, null); assert.equal(m.alliedManpower, 5); assert.equal(m.manpowerAvailable, 9);
    assert.equal(m.manpowerExhausted, 3); consistent(m);
});

test('termination uses uncapped pre-War Strength, not the activation max 5 or changed current Tax', () => {
    const P = table(), m = P.s.mats[0]; m.alliedStrength.portugal = 13;
    m.alliedManpower = 4; m.manpowerAvailable = 8; m.alliedUnits = 9;
    P.s.nprHoldings = { portugal: [] };
    cut(P); assert.equal(P.s.contentEvent.question.count, 7); assert.equal(P.s.contentEvent.question.task.step.strength, 13);
    success(P.run(command(P, ['reserve', 'reserve', infantry, infantry, infantry, cavalry, cavalry])));
    assert.equal(black(m), 2); assert.equal(m.manpowerAvailable, 6); consistent(m);
});

test('older object Active Ally / string Unit provenance saves keep their identity in the picker', () => {
    const P = table(), m = P.s.mats[0]; delete m.alliedStrength.portugal;
    m.activeAllies[0] = { realm: 'portugal', strength: 5 };
    armies(m, m.armies.map(a => ({ ...a, units: a.units.map(u => u.allied ? { ...u, allied: 'black' } : u) })));
    cut(P); const id = JSON.stringify(['WALES & WESSEX', 'cavalry', false, 'black']);
    success(P.run(command(P, ['reserve', id, id]))); assert.equal(m.alliedManpower, 1); consistent(m);
});

test('inactive token losses neither consume black troops nor detach another Active Ally', () => {
    const P = table(), m = P.s.mats[0]; m.activeAllies = ['saxony']; delete m.alliedStrength.portugal;
    cut(P); assert.equal(P.s.contentEvent, null); assert.equal(black(m), 7);
    assert.deepEqual(plain(m.activeAllies), ['saxony']);
});

test('a missing mandatory former-Ally War is added despite enemy Pass/Truce, without fresh CtA/declaration effects', () => {
    const P = table(); P.s.wars = P.s.wars.filter(w => w.id !== 'portugal-war');
    P.s.mats[1].hasPassed = true; P.s.truces = [{ a: 'france', b: 'portugal', untilRound: 9 }];
    cut(P); const separate = P.s.wars.filter(w => [w.attacker, w.defender].includes('portugal'));
    assert.equal(separate.length, 1); assert.equal(separate[0].allyOf, undefined);
    assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits');
    success(P.run(command(P))); assert.equal(P.s.wars.filter(w => [w.attacker, w.defender].includes('portugal')).length, 1);
});

test('CtA refusal after Pass/another War still returns troops but waives the printed Prestige/Influence penalties', () => {
    const P = table(), m = P.s.mats[0]; m.hasPassed = true;
    P.s.wars[1].attacker='france';P.s.wars[1].defender='portugal';P.s.pendingWar={war:'portugal-war',of:'portugal',ally:m.id};
    const prestige = m.prestige, influence = plain(m.influence);
    success(P.run({ t: 'ctaAnswer', from: 'portugal', accept: false, defensive: true }));
    assert.equal(m.prestige, prestige); assert.deepEqual(plain(m.influence), influence);
    assert.equal(P.s.contentEvent.question.seat, 0); success(P.run(command(P)));
    assert.equal(m.hasPassed, true); assert.equal(P.s.turn.seat, 0);
});

test('CtA activation rounds odd NPR Strength up, saves it, and cannot award the same Ally twice', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0];
    m.alliances = ['saxony']; m.influence = [{ area: 'SAXONY', value: 5 }]; m.manpowerAvailable = 4;
    P.s.wars = [{ id: 'main', attacker: 'england', defender: 'france' }];
    P.s.pendingWar = { war: 'main', of: 'england', defender: 'france' };
    P.s.adjacency.SAXONY = ['EAST ANGLIA'];
    const strength = P.get('EUNpr').strength(P.s, 'saxony'); assert.equal(strength % 2, 1);
    success(P.run({ t: 'callToArms', realm: 'saxony' }));
    assert.equal(m.alliedManpower, Math.ceil(strength / 2)); assert.equal(m.alliedStrength.saxony, strength);
    assert.equal(m.manpowerAvailable, 4 + m.alliedManpower);
    reject(P, { t: 'callToArms', realm: 'saxony' });
});

test('310-1A: a passed Castile chooses, then the actor receives the later reward and spends exactly one Turn', () => {
    const P = table(['france', 'castile', 'austria'], 1), m = P.s.mats[1];
    P.s.turn.age = 3; m.hasPassed = true;
    const dip = P.s.mats[0].monarch.dip; beginEvent(P, '310-1', 'A');
    assert.equal(P.s.contentEvent.id, '310-1'); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.mats[0].monarch.dip, dip); assert.equal(P.s.turn.seat, 0); assert.equal(P.s.eventDeck.discard.length, 0);
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    const cmd = command(P); success(P.run(cmd, 1)); success(P.R.apply(save.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(save.state)); assert.equal(P.s.contentEvent.question.seat, 0);
    success(answer(P, '0')); finishChoices(P);
    assert.equal(P.s.mats[0].monarch.dip, dip + 1); assert.equal(P.s.turn.seat, 2);
    assert.equal(P.s.eventDeck.discard.filter(id => id === '310-1').length, 1); assert.equal(m.hasPassed, true);
    reject(P, cmd, 1); consistent(m);
});

test('14A-3: printed Disloyal Ally defers its CB and the next recipient until the owner returns the cubes', () => {
    const P = table(), m = P.s.mats[0]; m.influence = [];
    for (const seat of [1, 2]) P.s.mats[seat].alliances = [];
    P.s.turn.age = 3; beginEvent(P, '14A-3');
    // The printed Disloyal Ally is the only candidate (§16.3): the pick resolved
    // itself; what waits is the owner returning the Allied Units.
    assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits');
    assert.equal((m.casusBelli || []).includes('portugal'), false);
    success(P.run(command(P))); finishChoices(P);
    assert.ok(m.casusBelli.includes('portugal')); assert.equal(black(m), 4); consistent(m);
});

test('Event Gain cannot retrieve an Active token at the limit: ordinary retrieval preserves its Units and War', () => {
    const P = table(), m = P.s.mats[0]; m.alliances = ['portugal', 'denmark', 'savoy']; m.activeAllies = ['portugal'];
    const before = black(m);
    beginScript(P, [{ who: m.id, step: { op: 'relationCommit', from: m.id, target: 'milan', type: 'alliance' } }]);
    assert.equal(P.s.contentEvent.question.choices.some(c => c.id === 'portugal'), false);
    reject(P, { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'portugal' });
    success(answer(P, 'savoy')); assert.equal(P.s.contentEvent, null); assert.ok(m.alliances.includes('milan'));
    assert.ok(m.alliances.includes('portugal')); assert.equal(black(m), before); assert.equal(P.s.wars.find(w => w.id === 'portugal-war').allyOf, m.id); consistent(m);
});

test('explicit Event termination still returns Active Allied Units before a subsequent legal Gain Alliance', () => {
    const P = table(), m = P.s.mats[0]; m.alliances.push('denmark');
    beginScript(P, [{ who: m.id, step: { op: 'endAlliance', realm: 'portugal' } },
        { who: m.id, step: { op: 'relation', type: 'alliance', selector: { kind: 'realms', ids: ['milan'] } } }]);
    assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits'); assert.equal(m.alliances.includes('milan'), false);
    assert.equal(m.alliances.includes('portugal'), false); success(P.run(command(P)));
    assert.equal(P.s.contentEvent, null); assert.ok(m.alliances.includes('milan')); assert.equal(black(m), 4); consistent(m);
});

test('a low-level Event token loss also reaches the owner picker instead of leaving a phantom Active Ally', () => {
    const P = table(), m = P.s.mats[0];
    P.get('applyTokenStep')(P.s, m, { field: 'alliance', realm: 'portugal', amount: -1 });
    success(P.get('runQueuedAlliedReturns')(P.s)); assert.equal(P.s.contentEvent.question.count, 3);
    success(P.run(command(P))); assert.deepEqual(plain(m.activeAllies), ['saxony']); consistent(m);
});

test('explicitly ending another PR\'s Active Alliance asks its owner, never the beneficiary of the subsequent reward', () => {
    const P = table(['france', 'england', 'castile'], 1), owner = P.s.mats[1], dip = P.s.mats[0].monarch.dip;
    beginScript(P, [{ who: 'england', step: { op: 'endAlliance', realm: 'portugal' } },
        { who: 'france', step: { op: 'gain', values: { dip: 1 } } }]);
    assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(owner.alliances.includes('portugal'), false); assert.equal(P.s.mats[0].monarch.dip, dip);
    reject(P, command(P), 0); success(P.run(command(P), 1)); assert.equal(P.s.contentEvent, null);
    assert.equal(P.s.mats[0].monarch.dip, dip + 1); consistent(owner);
});

test('ordinary White Peace with a PR closes its linked Allies too and flips tokens, without terminating Alliances', () => {
    const P = table(), m = P.s.mats[0], regulars = nonBlack(m);
    occupation(P, 0, P.s.mats[1].towns[0].name);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    success(P.run({ t: 'peace', realm: 'france', term: 'white' }));
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.contentEvent, null); assert.equal(black(m), 0);
    assert.equal(m.manpowerAvailable, 4); assert.equal(m.manpowerExhausted, 3); assert.deepEqual(nonBlack(m), regulars);
    assert.deepEqual(plain(m.alliances), ['portugal', 'saxony']); assert.deepEqual(plain(m.activeAllies), []);
    assert.deepEqual(plain(m.alliedStrength), {}); assert.equal(P.s.truces.length, 1); consistent(m);
});

test('ending only one of several Wars keeps Active Allies and cubes until the last War ends', () => {
    const P = table(), m = P.s.mats[0];
    P.s.wars.push({ id: 'other', attacker: 'castile', defender: 'england' },
        { id: 'other-ally', attacker: 'castile', defender: 'portugal', allyOf: 'england', npr: true });
    occupation(P, 0, P.s.mats[1].towns[0].name); occupation(P, 0, P.s.mats[2].towns[0].name);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    success(P.run({ t: 'peace', realm: 'france', term: 'white' }));
    assert.equal(P.s.wars.length, 2); assert.equal(black(m), 7); assert.equal(m.activeAllies.length, 2);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    success(P.run({ t: 'peace', realm: 'castile', term: 'white' }));
    assert.equal(P.s.wars.length, 0); assert.equal(black(m), 0); assert.equal(m.activeAllies.length, 0); consistent(m);
});

test('former-Allied Wars remain independent when the former PR partner concludes its own Peace', () => {
    const P = table(); cut(P); success(P.run(command(P)));
    occupation(P, 0, P.s.mats[1].towns[0].name); occupation(P, 1, 'Lisboa');
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    success(P.run({ t: 'peace', realm: 'france', term: 'white' }));
    assert.equal(P.s.contentEvent.source, 'peaceOffer'); success(answer(P, 'yes'));
    assert.deepEqual(plain(P.s.wars.map(w => w.id)), ['portugal-war']);
    assert.equal(P.s.wars[0].allyOf, undefined); assert.equal(black(P.s.mats[0]), 0);
});

test('separate White Peace with an Active NPR requires real Total Victory; owner chooses the cached loss', () => {
    const P = table(), m = P.s.mats[0];
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    reject(P, { t: 'peace', realm: 'portugal', term: 'white' }, 1);
    const rows = P.get('EUSiege').nprRows(P.s).filter(r => r.npr === 'portugal'); assert.ok(rows.length);
    P.s.mats[1].occupied = rows.map(r => ({ name: r.name, area: r.area, owner: 'npr', npr: 'portugal' }));
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    success(P.run({ t: 'peace', realm: 'portugal', term: 'white' }, 1));
    assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(P.s.contentEvent.question.count, 3);
    assert.equal(P.s.wars.some(w => w.id === 'portugal-war'), false);
    assert.equal(P.s.wars.some(w => w.id === 'main'), true); assert.equal(P.s.mats[1].occupied.length, 0);
    success(P.run(command(P, ['reserve', cavalry, cavalry]))); assert.equal(black(m), 4); consistent(m);
});

test('414-1A Keep Board Peace uses the same all-Allied deactivation, then continues the printed reward', () => {
    const P = table(['venice', 'france', 'castile']), m = P.s.mats[0], dip = m.monarch.dip;
    P.s.turn.age = 4; beginEvent(P, '414-1', 'A'); success(answer(P, 'yes'));
    // Peace is the printed answer alone (§16.3): the board-peace question resolved
    // itself and the printed reward ran with it.
    assert.equal(P.s.contentEvent, null);
    finishChoices(P);
    assert.equal(P.s.wars.length, 0); assert.equal(black(m), 0); assert.equal(m.activeAllies.length, 0);
    assert.equal(m.alliances.length, 2); assert.equal(m.monarch.dip, dip, 'pay 1, then gain 1'); consistent(m);
});

test('Peace aftermath also runs before leaving the phase, including compatible saves with no remaining Wars', () => {
    const P = table(), m = P.s.mats[0]; P.s.wars = []; P.s.turn.phase = 'peace';
    finishPeacePhase(P.env,P.s); assert.equal(P.s.turn.phase, 'income');
    assert.equal(black(m), 0); assert.equal(m.manpowerAvailable, 4); assert.equal(m.alliances.length, 2); consistent(m);
});

test('Cleanup recalls all deployed Allied types into black Available Manpower, never regular/exhausted cubes', () => {
    const P = table(), m = P.s.mats[0], regulars = nonBlack(m); P.s.turn.phase = 'cleanup';m.manpowerAvailable-=2;
    success(P.run({ t: 'nextPhase' })); assert.equal(P.s.turn.phase, 'draw');
    assert.equal(m.alliedManpower, 7); assert.equal(black(m), 7); assert.deepEqual(nonBlack(m), regulars);
    assert.equal(m.manpowerAvailable, 12, '2 regular + 7 Allied + 3 refreshed Regular; total regulars = capacity 8'); assert.equal(m.manpowerExhausted, 0);
    assert.equal(m.activeAllies.length, 2); assert.deepEqual(plain(P.s.rounds.at(-1).alliedRecalled), { 0: 5 }); consistent(m);
    P.get('runCleanup')(P.s); assert.equal(m.alliedManpower, 7); assert.equal(black(m), 7); consistent(m);
});

test('a new serialized top-level Allied queue is declared/hidden and remains optional in older v2 saves', () => {
    const P = table(); assert.equal(P.State.SHAPE.alliedReturnQueue, 'secret');
    assert.deepEqual(plain(P.s.alliedReturnQueue), []); delete P.s.alliedReturnQueue;
    success(P.State.fromSave(P.State.toSave(P.s))); cut(P); success(P.run(command(P))); consistent(P.s.mats[0]);
});

test('two recipients answer only their own loss in order, with the second owner already Passed', () => {
    const P = table(), second = blackPool(P, 1);
    second.alliances = ['milan', 'savoy']; second.activeAllies = ['milan', 'savoy']; second.alliedStrength = { milan: 3, savoy: 4 };
    second.hasPassed = true;
    P.s.wars.push({ id: 'second-ally', attacker: 'milan', defender: 'england', allyOf: 'france' });
    beginScript(P, [{ who: 'england', step: { op: 'endAlliance', realm: 'portugal' } },
        { who: 'france', step: { op: 'endAlliance', realm: 'milan' } },
        { who: 'castile', step: { op: 'gain', values: { dip: 1 } } }]);
    assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(black(second), 7);
    success(P.run(command(P))); assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.s.contentEvent.question.count, 2);
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    const cmd = command(P, [cavalry, cavalry]); reject(P, cmd, 0); success(P.run(cmd, 1)); success(P.R.apply(save.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(save.state)); assert.equal(P.s.contentEvent, null);
    assert.equal(black(second), 5); assert.equal(second.hasPassed, true); consistent(second); consistent(P.s.mats[0]);
});

test('a Turn-consuming parent waits for the saved Allied loss and advances exactly once afterwards', () => {
    const P = table(), m = P.s.mats[0]; m.hasTakenTurn = true;
    P.get('scriptEndAlliance')(P.s, m, 'portugal');
    P.get('advanceTurn')(P.s, 0); assert.equal(P.s.turn.seat, 0);
    success(P.get('runQueuedAlliedReturns')(P.s)); assert.equal(P.s.contentEvent.tasks.at(-1).step.op, 'finishAlliedTurn');
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    const cmd = command(P); success(P.run(cmd)); success(P.R.apply(saved.state, cmd, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(P.s.turn.seat, 1); reject(P, cmd);
});

test('the CtA contribution is still capped at five for a large NPR, unlike the termination charge', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0];
    m.alliances = ['castile']; m.influence = [{ area: 'CASTILE', value: 5 }]; m.manpowerAvailable = 4;
    P.s.wars = [{ id: 'main', attacker: 'england', defender: 'france' }];
    P.s.pendingWar = { war: 'main', of: 'england', defender: 'france' };
    P.s.adjacency.CASTILE = ['EAST ANGLIA'];
    assert.ok(P.get('EUNpr').strength(P.s, 'castile') > 10);
    success(P.run({ t: 'callToArms', realm: 'castile' }));
    assert.equal(m.alliedManpower, 5); assert.equal(m.manpowerAvailable, 9); assert.equal(m.alliedUnits, 5);
});

test('an Event breaking an Active Alliance resumes the declared War, not an appended former-Ally War', () => {
    const P = table(), m = P.s.mats[0];
    P.s.wars = P.s.wars.filter(w => w.id !== 'portugal-war');
    beginScript(P, [{ who: m.id, step: { op: 'war', selector: { kind: 'realms', ids: ['portugal'] }, breakAlliance: true } }]);
    assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits');
    const war = P.s.wars.find(w => w.attacker === 'england' && w.defender === 'portugal');
    assert.ok(war); assert.equal(war.npr, true); assert.notEqual(war.id, P.s.wars.at(-1).id);
    assert.equal(P.s.contentEvent.tasks.find(t => t.step.op === 'eventWar').step.war, war.id);
    success(P.run(command(P))); finishChoices(P); assert.equal(black(m), 4); consistent(m);
});
