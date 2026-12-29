// §§10, 11.4, 13.2: real NPRs have no Player Mat. These tests use the board's
// lawful rows, including NPR dependencies, not a disguised human fixture.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer, finishChoices } from './eu-content-support.mjs';
function table(enemy = 'denmark') {
    const P = contentTable(['england', 'france', 'castile']);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
    P.s.wars = [{ id: 'main', attacker: 'england', defender: enemy, npr: true }];
    P.s.warSeq = 1;
    for (const m of Object.values(P.s.mats)) { m.alliances = []; m.marriages = []; m.activeAllies = []; m.occupied = []; m.prestige = 0; }
    return P;
}
function army(P, seat, count, where = 'EAST ANGLIA') {
    const units = count ? [{ type: 'infantry', count, mercenary: false }] : [];
    P.s.mats[seat].armies = count ? [{ where, units }] : [];
    P.s.mats[seat].units = units.map(u => ({ ...u, where }));
}
function land(P, id) { return P.get('EUSiege').realmProvinces(P.s, id); }
function occupy(P, names, seat = 0) {
    const S = P.get('EUSiege'), mat = P.s.mats[seat];
    for (const name of names) {
        const row = S.province(P.s, name); assert.ok(row, 'real Province: ' + name);
        for (const m of Object.values(P.s.mats)) m.occupied = m.occupied.filter(t => t.name !== name);
        if (row.owner !== 'npr') for (const token of [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals]) if (token.name === name) token.occupiedBy = { seat, realm: mat.id, size: row.size };
        mat.occupied.push({ name, area: row.area, owner: row.owner, ...(row.npr ? { npr: row.npr } : {}), size: row.size });
    }
}
function occupyAll(P, id, seat = 0) { occupy(P, land(P, id).map(p => p.name), seat); }
function win(P, id = 'denmark') { return P.R.warVictory(P.s, P.s.wars.find(w => [w.attacker, w.defender].includes(id))); }
function check(P, term, id = 'denmark') { return P.R.peaceCheck(P.s, P.s.wars.find(w => [w.attacker, w.defender].includes(id)), 'england', term); }
function settle(P, term, realm = 'denmark', more = {}) { return P.run({ t: 'peace', realm, term, ...more }); }
function assertNpr(P, id) { assert.equal(Object.values(P.s.mats).some(m => m.id === id), false); }
function allied(P, id = 'denmark', strength = 5) {
    const m = P.s.mats[1]; m.alliances = [id, 'saxony']; m.activeAllies = [id, 'saxony']; m.alliedStrength = { [id]: strength, saxony: 4 };
    m.alliedManpower = 2; m.manpowerAvailable = 6; m.manpowerExhausted = 3; m.alliedUnits = 7;
    m.armies = [{ where: 'SEINE', units: [{ type: 'infantry', count: 3, mercenary: false, allied: true }, { type: 'infantry', count: 2, mercenary: false }] },
        { where: 'LOIRE', units: [{ type: 'cavalry', count: 2, mercenary: false, allied: true }] }];
    m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
    P.s.wars[0].allyOf = m.id;
    P.s.wars.push({ id: 'pr', attacker: 'england', defender: 'france' }, { id: 'saxony', attacker: 'england', defender: 'saxony', npr: true, allyOf: m.id });
    return m;
}
function reply(P, picks) { return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'resolve', targets: { pick: picks } }; }
const cav = JSON.stringify(['LOIRE', 'cavalry', false, true]);

test('NPR victory: zero enemy Units is Partial, not Total; real de jure land includes Holstein', () => {
    const P = table(); assertNpr(P, 'denmark'); army(P, 0, 3);
    assert.equal(win(P).kind, 'partial'); occupy(P, land(P, 'denmark').filter(p => p.npr === 'denmark').map(p => p.name));
    assert.equal(win(P).kind, 'partial', 'dependent Holstein must also be occupied');
    occupyAll(P, 'denmark'); assert.deepEqual(plain(win(P)), { winner: 'england', kind: 'total' });
    army(P, 0, 0); assert.equal(win(P).kind, 'total', 'Victor does not need a standing Army after all sieges');
});
test('Total versus PR requires ALL de jure Provinces and zero enemy deployed Land Units', () => {
    const P = table('france'); P.s.wars[0].npr = false; army(P, 0, 4); army(P, 1, 0);
    assert.equal(win(P, 'france').kind, 'partial'); occupyAll(P, 'france'); assert.equal(win(P, 'france').kind, 'total');
    army(P, 1, 1); assert.equal(win(P, 'france').kind, 'partial');
});
test('Partial NPR victory requires STRICTLY more Units than all Rebels in your Areas, not just your Rebel ledger', () => {
    const P = table(); army(P, 0, 3); P.s.mats[1].rebelUnits = [{ where: 'EAST ANGLIA', count: 2 }]; P.s.rebels = { 'EAST ANGLIA': 1 };
    assert.equal(win(P).kind, 'inconclusive'); army(P, 0, 4); assert.equal(win(P).kind, 'partial');
    P.s.mats[0].rebelUnits = [{ where: 'LOIRE', count: 20 }]; assert.equal(win(P).kind, 'partial', 'Rebels outside your Areas do not count');
});
test('Bot enemy uses Units plus Rebels, human enemy uses 2:1', () => {
    const P = table('france'); P.s.mats[1].bot = true; army(P, 0, 4); army(P, 1, 3);
    assert.equal(win(P, 'france').winner, 'england'); P.s.mats[0].rebelUnits = [{ where: 'EAST ANGLIA', count: 1 }];
    assert.equal(win(P, 'france').winner, null); delete P.s.mats[1].bot; army(P, 0, 6); assert.equal(win(P, 'france').winner, 'england');
});
test('Partial ignores Distant Units unless the other Realm has a Town on that continent', () => {
    const P = table('france'); army(P, 0, 10, 'MEXICO'); army(P, 1, 1, 'SEINE');
    assert.equal(win(P, 'france').winner, 'france');
    const province = P.get('EUGeography').province('Mexico', P.s); assert.ok(province);
    P.s.mats[1].towns.push({ name: province.name, area: province.area, size: province.size });
    assert.equal(win(P, 'france').winner, 'england');
});
test('NPR never supplies a deployed Army from its temporary battle defence', () => {
    const P = table(); army(P, 0, 0); P.s.battles.push({ open: false, npr: 'denmark', defenderUnits: 99 });
    assert.equal(win(P).kind, 'inconclusive'); occupyAll(P, 'denmark'); assert.equal(win(P).kind, 'total');
});
test('surrender does not override a genuine Total Victory', () => {
    const P = table('france'); occupyAll(P, 'france'); army(P, 1, 0); P.s.wars[0].surrendered = 'france';
    assert.equal(win(P, 'france').kind, 'total');
});
test('phase gate: ordinary Peace only in D; the public UI does not advertise it during Actions', () => {
    const P = table(); occupyAll(P, 'denmark'); P.s.turn.phase = 'action'; reject(P, { t: 'peace', realm: 'denmark', term: 'annexation' });
    let view = P.get('EUView').build(P.s, 0); assert.equal(view.peace.available, false); assert.ok(view.peace.wars[0].terms.every(t => !t.ok));
    P.s.turn.phase = 'peace'; P.s.turn.step = 'G'; reject(P, { t: 'peace', realm: 'denmark', term: 'annexation' });
    P.s.turn.step = 'D'; view = P.get('EUView').build(P.s, 0); assert.equal(view.peace.wars[0].terms.find(t => t.id === 'annexation').ok, true);
});
test('Total Active-NPR settlement must precede peace with its PR, in the same shared UI and command check', () => {
    const P = table(); allied(P); occupyAll(P, 'denmark');
    const fail = reject(P, { t: 'peace', realm: 'france', term: 'white' }); assert.match(fail.reason, /полн|Active Ally/);
    assert.equal(P.get('EUView').build(P.s, 0).peace.wars.find(w => w.enemy === 'france').terms.find(t => t.id === 'white').ok, false);
});
test('Total victories are resolved in First Player order, even if a later player sends first', () => {
    const P = table(); P.s.wars.push({ id: 'second', attacker: 'france', defender: 'portugal', npr: true });
    occupyAll(P, 'denmark'); occupyAll(P, 'portugal', 1);
    reject(P, { t: 'peace', realm: 'portugal', term: 'annexation' }, 1);
    P.s.turn.first = 1; reject(P, { t: 'peace', realm: 'denmark', term: 'annexation' });
    success(P.run({ t: 'peace', realm: 'portugal', term: 'annexation' }, 1)); assert.equal(check(P, 'annexation').ok, true);
});
test('annexation transfers real NPR and dependent land, removes relations, War and occupation tokens without a Mat', () => {
    const P = table(), rows = land(P, 'denmark'); occupyAll(P, 'denmark');
    P.s.mats[2].alliances = ['denmark', 'milan']; P.s.mats[2].marriages = [{ realm: 'denmark', disputed: true }, 'milan'];
    P.s.wars.push({ id: 'third', attacker: 'castile', defender: 'denmark', npr: true });
    P.s.truces = [{ a: 'denmark', b: 'france', untilRound: 3 }];
    success(P.run({ t: 'peaceStep' })); // the unrelated Castilian War first ends by Automatic White Peace
    success(settle(P, 'annexation'));
    for (const row of rows) { assert.equal(P.get('EUSiege').province(P.s, row.name).owner, 'england'); assert.equal(P.s.mats[0].towns.find(t => t.name === row.name).capital, false); }
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.truces.length, 0); assert.equal(P.s.mats[0].occupied.length, 0);
    assert.deepEqual(plain(P.s.mats[2].alliances), ['milan']); assert.deepEqual(plain(P.s.mats[2].marriages), ['milan']);
    assert.ok(P.s.mats[0].annexed.includes('denmark')); assertNpr(P, 'denmark');
});
test('annexing an Active NPR costs its PR 2 Prestige and saves its OWN choice of pre-War Allied losses', () => {
    const P = table(), m = allied(P); m.hasPassed = true; occupyAll(P, 'denmark');
    success(settle(P, 'annexation')); assert.equal(m.prestige, -2); assert.equal(m.alliedUnits, 7);
    assert.equal(P.s.contentEvent.source, 'peace'); assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.s.contentEvent.question.count, 3);
    const V = P.get('EUView'); assert.equal(V.build(P.s, 0).eventResolution.decision, undefined); assert.equal(V.build(P.s, -1).eventResolution.decision, undefined);
    const cmd = reply(P, ['reserve', cav, cav]); reject(P, cmd, 0); reject(P, { ...cmd, targets: { pick: ['reserve'] } }, 1);
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved); success(P.run(cmd, 1)); success(P.R.apply(saved.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(m.alliedUnits, 4); assert.equal(m.manpowerAvailable, 5); assert.equal(m.manpowerExhausted, 3); assert.equal(m.hasPassed, true);
    assert.ok(P.s.wars.some(w => w.id === 'pr')); assert.deepEqual(plain(m.activeAllies), ['saxony']); reject(P, cmd, 1);
});
test('Full Annexation accepts a defeated Bot but never a human PR', () => {
    const P = table('france'); occupyAll(P, 'france'); army(P, 1, 0); assert.equal(check(P, 'annexation', 'france').ok, false);
    P.s.mats[1].bot = true; assert.equal(check(P, 'annexation', 'france').ok, true); success(settle(P, 'annexation', 'france'));
    assert.equal(P.s.mats[1].towns.length, 0); assert.equal(P.s.mats[1].armies.length, 0);
});
test('annexation preserves occupation Unrest, with optional Claim removal of two Unrest in the gained Area', () => {
    const P = table('portugal'); occupyAll(P, 'portugal'); P.s.mats[0].claims = ['PORTUGAL'];
    success(settle(P, 'annexation', 'portugal')); assert.ok(P.s.mats[0].towns.filter(t => t.area === 'PORTUGAL').every(t => t.unrest));
    success(answer(P, 'yes')); success(answer(P, 'resolve', { pick: ['0:Lisboa', '0:Porto'] }));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[0].claims.includes('PORTUGAL'), false);
    assert.equal(P.s.mats[0].towns.filter(t => t.area === 'PORTUGAL' && t.unrest).length, 1);
});
test('vassalization needs the actual Capital AND occupation in a different Area when one exists', () => {
    const P = table(); army(P, 0, 4); occupy(P, ['København']); assert.match(check(P, 'vassalization').reason, /другой области/);
    P.s.wars[0].surrendered = 'denmark'; P.s.mats[0].occupied = []; occupy(P, ['Lund']); assert.match(check(P, 'vassalization').reason, /столицу/);
    occupy(P, ['København', 'Lund']); assert.equal(check(P, 'vassalization').ok, true);
});
test('vassalization forbids the Papal States and the HRE Emperor', () => {
    const P = table('papal-states'); occupyAll(P, 'papal-states'); assert.match(check(P, 'vassalization', 'papal-states').reason, /нельзя вассализировать/);
    P.s.wars[0].defender = 'denmark'; P.s.nprEmpire = { id: 'denmark', emperor: true, npr: true }; occupyAll(P, 'denmark');
    assert.match(check(P, 'vassalization').reason, /нельзя вассализировать/);
});
test('Capital Area alone is not invented as a Capital city', () => {
    const P = table('portugal'); occupyAll(P, 'portugal');
    assert.equal(P.get('EUSiege').realmCapital(P.s, 'portugal'), null);
    assert.match(check(P, 'vassalization', 'portugal').reason, /не указана/);
    reject(P, { t: 'peace', realm: 'portugal', term: 'vassalization' });
});
test('vassalization transfers Large pairs, preserves foreign occupations, and places Unrest only in unoccupied Areas', () => {
    const P = table(); occupy(P, ['København', 'Lund']); occupy(P, ['Gotland'], 2);
    P.s.wars.push({ id: 'third', attacker: 'castile', defender: 'denmark', npr: true });
    P.s.truces = [{ a: 'denmark', b: 'france', untilRound: 4 }];
    success(settle(P, 'vassalization')); finishChoices(P);
    const m = P.s.mats[0]; assert.equal(m.vassals.filter(t => t.name === 'København').length, 2);
    assert.equal(m.vassals.some(t => t.name === 'Gotland'), false); assert.ok(P.s.mats[2].occupied.some(t => t.name === 'Gotland'));
    assert.ok(m.vassals.filter(t => t.area === 'JUTLAND').every(t => t.unrest)); assert.ok(m.vassals.filter(t => t.area !== 'JUTLAND').every(t => !t.unrest));
    assert.equal(P.get('EUNpr').overlord(P.s, 'denmark'), 'england'); assert.equal(P.s.wars.length, 0); assert.equal(P.s.truces.length, 0);
    assert.equal(m.occupied.length, 0); assertNpr(P, 'denmark');
});
test('vassal influence is optional, selected by the Victor and restored with its exact decision token', () => {
    const P = table(); occupy(P, ['København', 'Lund']); P.s.mats[0].influence = [];
    success(settle(P, 'vassalization')); success(answer(P, 'yes')); const cmd = reply(P, ['JUTLAND', 'SJÆLLAND & FYN']);
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved); reject(P, cmd, 1);
    success(P.run(cmd)); success(P.R.apply(saved.state, cmd, { seat: 0 })); assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state));
    assert.equal(P.s.mats[0].influence.reduce((n, t) => n + t.value, 0), 2); assert.equal(P.s.contentEvent, null);
});
test('Partial coalition Vassalization applies only to eligible NPRs, returns PR occupations without Prestige loss', () => {
    const P = table('france'); const m = P.s.mats[1]; m.alliances = ['denmark']; m.activeAllies = ['denmark']; m.alliedStrength = { denmark: 9 };
    P.s.wars.push({ id: 'ally', attacker: 'england', defender: 'denmark', npr: true, allyOf: 'france' });
    army(P, 0, 6); army(P, 1, 2); occupy(P, ['København', 'Lund', 'Paris']);
    assert.equal(check(P, 'vassalization', 'france').ok, true); success(settle(P, 'vassalization', 'france')); finishChoices(P);
    assert.equal(P.get('EUSiege').province(P.s, 'Paris').occupiedBy, null); assert.equal(m.prestige, 0); assert.equal(P.s.mats[0].prestige, 0);
    assert.equal(m.towns.some(t => t.name === 'Paris'), true); assert.ok(P.s.mats[0].vassals.some(t => t.name === 'København'));
    assert.deepEqual(plain(P.s.truces.map(t => [t.a, t.b])), [['england', 'france']]);
});
test('succession requires ANY Disputed token on target Capital, not necessarily the Victor\'s', () => {
    const P = table(); occupy(P, ['København']); army(P, 0, 3);
    assert.equal(check(P, 'succession').ok, false); P.s.mats[2].marriages = [{ realm: 'denmark', disputed: true }];
    assert.equal(check(P, 'succession').ok, true); P.s.mats[0].occupied = []; occupy(P, ['Lund']); P.s.wars[0].surrendered = 'denmark';
    assert.match(check(P, 'succession').reason, /столицу/);
});
test('succession removes nonvictor tokens AT the target, not unrelated marriages on the loser\'s Mat', () => {
    const P = table(); occupy(P, ['København']); P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }, 'milan'];
    P.s.mats[1].marriages = ['denmark', 'milan']; P.s.mats[2].marriages = [{ realm: 'denmark', disputed: true }, 'genoa'];
    P.s.mats[1].alliances = ['denmark', 'savoy'];
    success(settle(P, 'succession')); assert.equal(P.s.mats[0].prestige, 11); assert.equal(P.s.mats[1].prestige, -3); assert.equal(P.s.mats[2].prestige, -3);
    assert.deepEqual(plain(P.s.mats[0].marriages), ['denmark', 'milan']); assert.deepEqual(plain(P.s.mats[1].marriages), ['milan']);
    assert.deepEqual(plain(P.s.mats[2].marriages), ['genoa']); assert.deepEqual(plain(P.s.mats[1].alliances), ['savoy']); finishChoices(P);
});
test('succession ends an NPR\'s other Wars on White Peace, returns their occupations and preserves unrelated Wars', () => {
    const P = table(); occupy(P, ['København']); occupy(P, ['Lund'], 1); P.s.mats[2].marriages = [{ realm: 'denmark', disputed: true }];
    P.s.wars.push({ id: 'other', attacker: 'france', defender: 'denmark', npr: true }, { id: 'unrelated', attacker: 'france', defender: 'castile' });
    occupy(P, ['Badajoz'], 1);
    success(settle(P, 'succession')); finishChoices(P);
    assert.deepEqual(plain(P.s.wars.map(w => w.id)), ['unrelated']); assert.equal(P.s.mats[1].prestige, -1);
    assert.deepEqual(plain(P.s.mats[1].occupied.map(t => t.name)), ['Badajoz']); assert.equal(P.s.mats[0].occupied.length, 0);
    assert.equal(P.s.truces.length, 2); assertNpr(P, 'denmark');
});
test('succession ignores Active status but still queues cached Allied losses before the Victor\'s optional reward', () => {
    const P = table(), m = allied(P); occupy(P, ['København']); P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }];
    success(settle(P, 'succession')); assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits');
    success(P.run(reply(P, ['reserve', cav, cav]), 1)); assert.equal(P.s.contentEvent.question.seat, 0); finishChoices(P);
    assert.ok(P.s.wars.some(w => w.id === 'pr')); assert.equal(m.alliedUnits, 4); assert.equal(m.prestige, 0, 'no annexation penalty for Succession');
});
test('succession preserves the Victor\'s own Alliance token', () => {
    const P = table(); P.s.mats[0].alliances = ['denmark']; P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }]; occupy(P, ['København']);
    success(settle(P, 'succession')); finishChoices(P); assert.deepEqual(plain(P.s.mats[0].alliances), ['denmark']); assert.equal(P.s.mats[0].prestige, 5);
});
test('succession Influence displaces selected owners in a full Area, saves between replacements and offers an optional Alliance', () => {
    const P = table(); occupy(P, ['København']); P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }];
    P.s.mats[0].influence = []; P.s.mats[1].influence = [{ area: 'SJÆLLAND & FYN', value: 3 }]; P.s.mats[2].influence = [{ area: 'SJÆLLAND & FYN', value: 2 }];
    success(settle(P, 'succession')); success(answer(P, 'yes')); assert.equal(P.s.contentEvent.question.choices.length, 2);
    success(answer(P, 'castile')); const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    for (const id of ['france', 'france', 'france']) success(answer(P, id));
    const Q = { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
    for (const id of ['france', 'france', 'france']) success(answer(Q, id));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.mats[0].influence.find(t => t.area.toUpperCase() === 'SJÆLLAND & FYN').value, 4);
    assert.equal(P.s.contentEvent.question.task.step.op, 'choice'); success(answer(P, 'yes')); finishChoices(P);
    assert.ok(P.s.mats[0].alliances.includes('denmark')); assert.equal(P.s.mats[2].influence[0].value, 1);
});
test('NPR Keep Board keeps noncapital occupations, returns Capital for capped ransom and never leaves stale occupation tokens', () => {
    const P = table(); occupy(P, ['København', 'Lund']); const before = P.s.mats[0].ducats;
    success(settle(P, 'board')); assert.equal(P.get('EUSiege').province(P.s, 'Lund').owner, 'england');
    assert.equal(P.get('EUSiege').province(P.s, 'København').occupiedBy, null); assert.equal(P.s.mats[0].ducats, before + 10);
    assert.equal(P.s.mats[0].occupied.length, 0); assert.equal(P.s.truces.length, 1);
});
test('NPR Keep Board rejects foreign, duplicate and fabricated giveBack choices atomically', () => {
    const P = table(); occupy(P, ['København', 'Lund']);
    for (const giveBack of [['Paris'], ['Lund', 'Lund'], ['fake']]) reject(P, { t: 'peace', realm: 'denmark', term: 'board', giveBack });
    const before = P.s.mats[0].ducats; success(settle(P, 'board', 'denmark', { giveBack: ['Lund'] }));
    assert.equal(P.s.mats[0].ducats, before + 14, '16 requested, capped at 2 x post-return Base Tax 7');
});
test('Keep Board is bilateral: loser keeps its noncapital occupations too', () => {
    const P = table('france'); army(P, 0, 6); army(P, 1, 2); occupy(P, ['Toulouse']); occupy(P, ['York'], 1);
    success(settle(P, 'board', 'france')); assert.equal(P.get('EUSiege').province(P.s, 'Toulouse').owner, 'england'); assert.equal(P.get('EUSiege').province(P.s, 'York').owner, 'france');
    assert.equal(P.s.mats[0].occupied.length, 0); assert.equal(P.s.mats[1].occupied.length, 0);
});
test('Humiliation is never allowed against an NPR, including Total Victory', () => {
    const P = table(); occupyAll(P, 'denmark'); assert.match(check(P, 'humiliation').reason, /только для PR/);
});
test('NPR Force Conversion changes Capital Area faith and State Religion, then offers optional Influence', () => {
    const P = table(); occupy(P, ['København']); P.s.mats[0].religion = 'protestant';
    assert.equal(check(P, 'conversion').ok, true); success(settle(P, 'conversion')); finishChoices(P);
    assert.equal(P.get('missionRealmFaith')(P.s, 'denmark'), 'protestant'); assert.equal(P.R.faithOf('SJÆLLAND & FYN', P.s), 'protestant');
    assert.equal(P.s.mats[0].prestige, 3); assert.equal(P.s.mats[0].occupied.length, 0);
});
test('Conversion needs control of THIRD-PARTY Provinces in the same Capital Area too', () => {
    const P = table('france'); army(P, 0, 6); army(P, 1, 2); P.s.mats[0].religion = 'protestant';
    const rows = P.get('EUSiege').provinces(P.s).filter(p => p.area === 'SEINE'); occupy(P, rows.filter(p => p.owner === 'france').map(p => p.name));
    assert.equal(check(P, 'conversion', 'france').ok, false); occupy(P, rows.map(p => p.name));
    assert.equal(check(P, 'conversion', 'france').ok, true);
});

test('Influence displacement refreshes each saved choice and cannot remove a fourth cube from an exhausted owner', () => {
    const P = table(); occupy(P, ['København']); P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }];
    P.s.mats[0].influence = []; P.s.mats[1].influence = [{ area: 'SJÆLLAND & FYN', value: 3 }]; P.s.mats[2].influence = [{ area: 'SJÆLLAND & FYN', value: 2 }];
    success(settle(P, 'succession')); success(answer(P, 'yes'));
    for (let i = 0; i < 3; i++) success(answer(P, 'france'));
    // France's last cube exhausted the owner, so the only remaining owner's
    // cube displaced itself (§16.3): a fourth 'france' is no longer offered.
    reject(P, { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'france' });
    success(answer(P, 'yes')); finishChoices(P);
    assert.equal(Object.values(P.s.mats).flatMap(m => m.influence).filter(i => i.area.toUpperCase() === 'SJÆLLAND & FYN').reduce((n, i) => n + i.value, 0), 5);
});
test('Intro scenario forbids Advanced Peace Terms in BOTH the shared eligibility and the command', () => {
    const P = table(); P.s.opts.scenario = 'S1-00'; occupyAll(P, 'denmark');
    for (const term of ['vassalization', 'succession', 'conversion']) {
        assert.match(check(P, term).reason, /вводным сценарием/);
        assert.equal(P.get('EUView').build(P.s, 0).peace.wars[0].terms.find(t => t.id === term).ok, false);
        reject(P, { t: 'peace', realm: 'denmark', term });
    }
});

test('peace panel explains outcomes, timing and outstanding conquests without offering player-only terms against NPRs', () => {
    const P=table(); occupy(P,['København']); const read=()=>P.View.build(P.s,0).peace;
    assert.equal(read().stepName,'Заключение мира'); const w=read().wars[0];
    assert.ok(!w.terms.some(t=>t.id==='humiliation')); assert.deepEqual(plain(w.negotiations),[]);
    const annex=w.terms.find(t=>t.id==='annexation'); assert.ok(!annex.ok); assert.match(annex.help,/Присоедините.*Займите все провинции.*Осталось занять: [1-9]/s);
    P.s.turn.phase='action'; assert.match(read().wars[0].terms[0].why,/После фазы действий/);
    P.s.turn.phase='peace'; P.s.turn.step='H'; assert.match(read().wars[0].terms[0].why,/следующего раунда/);
    const human=table('france'); assert.ok(human.View.build(human.s,0).peace.wars[0].terms.some(t=>t.id==='humiliation'));
});
