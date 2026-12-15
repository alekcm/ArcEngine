// §10.1 Phase D is a saved, server-owned procedure, not a host shortcut.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer, finishChoices, reachPeaceD, finishPeacePhase } from './eu-content-support.mjs';

function table() {
    const P = contentTable(['england', 'france', 'castile']);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
    for (const m of Object.values(P.s.mats)) {
        m.prestige = 0; m.alliances = []; m.activeAllies = []; m.marriages = []; m.claims = []; m.occupied = [];
        m.armies = []; m.units = []; m.hasPassed = true;
    }
    return P;
}
function war(P, a = 'england', b = 'denmark', id = a + '-' + b) {
    const w = { id, attacker: a, defender: b, npr: !Object.values(P.s.mats).some(m => m.id === b) };
    P.s.wars.push(w); return w;
}
function army(P, seat, count, where = seat === 0 ? 'EAST ANGLIA' : 'SEINE') {
    const units = count ? [{ type: 'infantry', count, mercenary: false }] : [];
    P.s.mats[seat].armies = count ? [{ where, units }] : [];
    P.s.mats[seat].units = units.map(u => ({ ...u, where }));
}
function rows(P, realm) { return P.get('EUSiege').realmProvinces(P.s, realm); }
function occupy(P, names, seat = 0) {
    for (const name of names) {
        const row = P.get('EUSiege').province(P.s, name); assert.ok(row, name);
        for (const m of Object.values(P.s.mats)) m.occupied = m.occupied.filter(t => t.name !== name);
        if (row.owner !== 'npr') for (const t of [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals]) if (t.name === name) {
            t.occupiedBy = { seat, realm: P.s.mats[seat].id, size: row.size }; t.unrest = true;
        }
        P.s.mats[seat].occupied.push({ name, area: row.area, size: row.size, owner: row.owner, ...(row.npr ? { npr: row.npr } : {}) });
    }
}
function all(P, realm, seat = 0) { occupy(P, rows(P, realm).map(p => p.name), seat); }
function info(P) { return plain(P.R.peaceResolution(P.s)); }
function view(P, seat = 0) { return P.get('EUView').build(P.s, seat); }
function enter(P, byPass = false) {
    P.s.turn.phase = 'action'; P.s.turn.step = ''; P.s.turn.seat = 0;
    for (const m of Object.values(P.s.mats)) { m.hasPassed = true; m.hasTakenTurn = true; m.eventsTaken = 1; }
    if (byPass) P.s.mats[0].hasPassed = false;
    success(P.run({ t: byPass ? 'pass' : 'nextPhase' }));
    assert.equal(P.s.turn.phase, 'peace'); reachPeaceD(P); assert.equal(P.s.turn.step, 'D');
}
function humanWar(P) {
    war(P, 'england', 'france'); army(P, 0, 2); army(P, 1, 2);
    occupy(P, [P.s.mats[1].towns.find(t => !t.capital).name]);
}
function bot(P, seat = 0) {
    P.s.mats[seat].bot = true; P.s.mats[seat].botPower = 6; P.s.mats[seat].botSpent = 0;
    P.s.bots[seat] = { realm: P.s.mats[seat].id, level: 'Hard' };
}

test('Automatic White Peace executes at BOTH actual entrances to Phase D and resets the previous Round marks', () => {
    for (const pass of [false, true]) {
        const P = table(); war(P); war(P, 'france', 'portugal');
        P.s.peace = { G: true, H: true, I: true, resolution: { age: 1, round: 0, index: 99 } };
        enter(P, pass);
        assert.equal(P.s.wars.length, 0); assert.equal(P.s.mats[0].prestige, -1); assert.equal(P.s.mats[1].prestige, -1);
        assert.equal(P.s.truces.length, 2); assert.equal(P.s.peace.G, false); assert.equal(P.s.peace.H, false); assert.equal(P.s.peace.I, false);
        assert.equal(info(P).stage, 'done');
        const prestige = P.s.mats[0].prestige; success(P.run({ t: 'peaceStep' })); assert.equal(P.s.turn.step, 'E');
        assert.equal(P.s.mats[0].prestige, prestige, 'the automatic pass is not repeated');
    }
});
test('Automatic White Peace closes PR plus Active Allies once, preserves Alliances and never places an Ally Truce', () => {
    const P = table(), m = P.s.mats[1];
    war(P, 'england', 'france'); war(P); m.alliances = ['denmark']; m.activeAllies = ['denmark']; m.alliedStrength = { denmark: 5 };
    m.alliedManpower = 2; m.manpowerAvailable = 7; m.alliedUnits = 2;
    enter(P);
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.truces.length, 1);
    assert.deepEqual(plain([P.s.truces[0].a, P.s.truces[0].b].sort()), ['england', 'france']);
    assert.deepEqual(plain(m.alliances), ['denmark']); assert.equal(m.activeAllies.length, 0);
    assert.equal(m.alliedUnits, 0); assert.equal(m.manpowerAvailable, 5); assert.equal(m.prestige, -1);
    assert.equal(P.s.mats[0].prestige, -1); assert.equal(Object.values(P.s.mats).some(m => m.id === 'denmark'), false);
});
test('Even an ally-only War record checks and settles its PR coalition, not a separate automatic NPR Peace', () => {
    const P = table(); war(P); P.s.mats[1].alliances = ['denmark']; P.s.mats[1].activeAllies = ['denmark'];
    enter(P); assert.equal(P.s.wars.length, 0);
    assert.deepEqual(plain([P.s.truces[0].a, P.s.truces[0].b].sort()), ['england', 'france']);
    assert.equal(P.s.mats[1].prestige, -1);
});
test('Occupying an Active Ally dependency prevents Automatic White Peace for the ENTIRE coalition', () => {
    const P = table(); war(P); war(P, 'england', 'france');
    P.s.mats[1].activeAllies = ['denmark']; P.s.mats[1].alliances = ['denmark'];
    const dependency = rows(P, 'denmark').find(p => p.npr !== 'denmark'); assert.ok(dependency);
    occupy(P, [dependency.name]); enter(P);
    assert.equal(P.s.wars.length, 2); assert.equal(P.s.mats[0].prestige, 0);
    assert.equal(view(P).peace.wars.find(w => w.enemy === 'denmark').terms.find(t => t.id === 'white').ok, false);
});
test('Unrelated occupations neither stop nor get erased by another pair\'s Automatic White Peace', () => {
    const P = table(); war(P); war(P, 'castile', 'denmark'); occupy(P, ['København'], 2); P.get('ensurePeaceResolution')(P.s);
    assert.deepEqual(plain(P.s.wars.map(w => w.attacker)), ['castile']); assert.equal(P.s.mats[2].occupied.length, 1);
    assert.equal(P.s.mats[0].prestige, -1); assert.equal(P.s.mats[2].prestige, 0);
});
test('Legacy D saves are projected without mutation; host starts their automatic pass, not an Income bypass', () => {
    const P = table(); war(P); delete P.s.peace.resolution;
    const before = JSON.stringify(P.s), v = view(P);
    assert.equal(v.peace.resolution.stage, 'automatic'); assert.equal(v.peace.phaseCommand, 'peaceStep');
    assert.equal(v.peace.wars[0].terms.some(t => t.ok), false); assert.equal(JSON.stringify(P.s), before);
    reject(P, { t: 'nextPhase' }); reject(P, { t: 'peace', realm: 'denmark', term: 'white' });
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.wars.length, 0); assert.equal(P.s.turn.step, 'E');
});
test('Total Victories are mandatory and precede ALL Remaining Wars in printed First Player order', () => {
    const P = table(); P.s.turn.first = 1;
    war(P); all(P, 'denmark'); war(P, 'france', 'portugal'); all(P, 'portugal', 1);
    reject(P, { t: 'nextPhase' }); reject(P, { t: 'peacePass' }, 1);
    reject(P, { t: 'peace', realm: 'denmark', term: 'annexation' });
    assert.equal(info(P).seat, 1); assert.equal(view(P).peace.canPass, false);
    success(P.run({ t: 'peace', realm: 'portugal', term: 'white' }, 1)); assert.equal(info(P).seat, 0);
    reject(P, { t: 'peacePass' }); success(P.run({ t: 'peace', realm: 'denmark', term: 'annexation' })); finishChoices(P);
    assert.equal(info(P).stage, 'done'); finishPeacePhase(P.env,P.s); assert.equal(P.s.turn.phase, 'income');
});
test('One player settles every Total before another player gets their Total window', () => {
    const P = table(); war(P); all(P, 'denmark'); war(P, 'england', 'portugal'); all(P, 'portugal'); war(P, 'france', 'saxony'); all(P, 'saxony', 1);
    success(P.run({ t: 'peace', realm: 'portugal', term: 'white' }));
    assert.equal(info(P).seat, 0); reject(P, { t: 'peace', realm: 'saxony', term: 'white' }, 1);
    success(P.run({ t: 'peace', realm: 'denmark', term: 'white' })); assert.equal(info(P).seat, 1);
});
test('Remaining Wars: one player may resolve several, then explicitly decline the rest, before the next player', () => {
    const P = table(); humanWar(P); war(P); occupy(P, ['København']);
    assert.equal(info(P).stage, 'remaining'); assert.equal(info(P).seat, 0);
    reject(P, { t: 'peace', realm: 'england', term: 'white' }, 1); reject(P, { t: 'peacePass' }, 1);
    success(P.run({ t: 'peace', realm: 'denmark', term: 'white' })); assert.equal(info(P).seat, 0);
    success(P.run({ t: 'peacePass' })); assert.equal(info(P).seat, 1);
    reject(P, { t: 'peace', realm: 'france', term: 'white' });
    success(P.run({ t: 'peacePass' }, 1)); assert.equal(info(P).stage, 'done');
    assert.equal(P.s.wars.length, 1, 'declining is not a settlement'); finishPeacePhase(P.env,P.s);
});
test('Remaining Wars use scenario clockwise seating rotated around the First Player, not last Action/pass order', () => {
    const P = table(); P.s.turn.seating = [2, 0, 1]; P.s.turn.first = 2; P.s.turn.order = [1, 2, 0];
    war(P, 'castile', 'denmark'); occupy(P, ['København'], 2); war(P, 'england', 'portugal'); occupy(P, ['Lisboa']);
    assert.equal(info(P).seat, 2); success(P.run({ t: 'peacePass' }, 2)); assert.equal(info(P).seat, 0);
});
test('The cursor survives save/load and cannot be rewound by repeating a completed pass', () => {
    const P = table(); humanWar(P); success(P.run({ t: 'peacePass' }));
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    const cmd = { t: 'peacePass' }; reject(P, cmd); success(P.run(cmd, 1)); success(P.R.apply(save.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(save.state)); reject(P, cmd, 1);
});
test('A Realm with no Wars cannot hold the queue; even a spectator sees who is resolving Peace, not private choices', () => {
    const P = table(); war(P, 'france', 'denmark'); occupy(P, ['København'], 1);
    const v = view(P), observer = view(P, -1);
    assert.equal(v.peace.wars.length, 0); assert.equal(v.peace.resolution.seat, 1);
    assert.equal(v.peace.canPass, false); assert.equal(observer.peace.canStep, false); assert.equal(observer.peace.canPass, false);
    assert.match(P.get('EUContentUI').peace(v), /data-peace-order/);
});
test('Surrender is paid once and makes a settlement obligatory, without requiring occupation of the Capital', () => {
    const P = table(); humanWar(P); const tax = P.get('EUSiege').taxValue(P.get('EUSiege').province(P.s, P.s.mats[0].occupied[0].name));
    success(P.run({ t: 'surrender', realm: 'england' }, 1));
    assert.equal(P.s.mats[0].prestige, 2); assert.equal(P.s.mats[1].prestige, -2);
    reject(P, { t: 'surrender', realm: 'england' }, 1); reject(P, { t: 'surrender', realm: 'france' });
    reject(P, { t: 'peacePass' }); reject(P, { t: 'nextPhase' });
    success(P.run({ t: 'peace', realm: 'france', term: 'humiliation' }));
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.mats[0].prestige, 2 + tax * 2); assert.equal(info(P).stage, 'done');
});
test('Late Surrender to an already-finished player reopens only the mandatory War, not their optional Wars', () => {
    const P = table(); humanWar(P); war(P); occupy(P, ['København']);
    success(P.run({ t: 'peacePass' })); success(P.run({ t: 'surrender', realm: 'england' }, 1));
    success(P.run({ t: 'peacePass' }, 1));
    assert.equal(info(P).stage, 'surrender'); assert.equal(info(P).seat, 0);
    reject(P, { t: 'peace', realm: 'denmark', term: 'white' }); reject(P, { t: 'peacePass' }); reject(P, { t: 'nextPhase' });
    success(P.run({ t: 'peace', realm: 'france', term: 'humiliation' }));
    assert.equal(info(P).complete, true); assert.equal(P.s.wars.length, 1);
});
test('Surrender to an NPR still requires ending the War (the NPR accepts White), not a nonexistent NPR seat', () => {
    const P = table(); war(P); occupy(P, ['København']);
    success(P.run({ t: 'surrender', realm: 'denmark' })); reject(P, { t: 'peacePass' }); reject(P, { t: 'nextPhase' });
    success(P.run({ t: 'peace', realm: 'denmark', term: 'white' })); assert.equal(P.s.wars.length, 0);
});
test('Surrender cannot create an unresolvable new obligation after D, during Income or from an observer', () => {
    const P = table(); humanWar(P);
    reject(P, { t: 'surrender', realm: 'france' }, -1);
    P.s.turn.step = 'G'; reject(P, { t: 'surrender', realm: 'france' });
    P.s.turn.phase = 'income'; reject(P, { t: 'surrender', realm: 'france' });
    // Draw is before this Round's D; Surrender is voluntary, not an Action.
    P.s.turn.phase = 'draw'; assert.equal(view(P).peace.wars[0].canSurrender, true);
    success(P.run({ t: 'surrender', realm: 'france' }));
});
test('Inconclusive White to a human is a private saved proposal: no occupation/Prestige/War changes before consent', () => {
    const P = table(); humanWar(P); const occupied = JSON.stringify(P.s.mats[0].occupied);
    success(P.run({ t: 'peace', realm: 'france', term: 'white' }));
    assert.equal(P.s.wars.length, 1); assert.equal(P.s.mats[0].prestige, 0); assert.equal(JSON.stringify(P.s.mats[0].occupied), occupied);
    assert.equal(P.s.contentEvent.source, 'peaceOffer'); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(view(P).eventResolution.decision, undefined); assert.equal(view(P, -1).eventResolution.decision, undefined);
    assert.ok(view(P, 1).eventResolution.decision); reject(P, { t: 'nextPhase' }); reject(P, { t: 'peacePass' });
    const cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'yes' };
    reject(P, cmd); reject(P, cmd, -1); const loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded);
    success(P.run(cmd, 1)); success(P.R.apply(loaded.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state)); assert.equal(P.s.wars.length, 0); assert.equal(P.s.mats[0].occupied.length, 0);
    assert.equal(P.s.mats[0].prestige, -1); assert.equal(P.s.mats[1].prestige, -1); reject(P, cmd, 1);
});
test('Declining White leaves the War and the offering player\'s window open, even after Action Pass', () => {
    const P = table(); humanWar(P); success(P.run({ t: 'peace', realm: 'france', term: 'white' }));
    success(answer(P, 'no')); assert.equal(P.s.contentEvent, null); assert.equal(P.s.wars.length, 1);
    assert.equal(info(P).seat, 0); assert.equal(P.s.mats[1].hasPassed, true); assert.equal(P.s.mats[0].prestige, 0);
    success(P.run({ t: 'peacePass' })); assert.equal(info(P).seat, 1);
});
test('A victorious human enforces White without consent; an NPR always accepts an inconclusive White', () => {
    const P = table(); humanWar(P); army(P, 0, 4);
    success(P.run({ t: 'peace', realm: 'france', term: 'white' })); assert.equal(P.s.contentEvent, null); assert.equal(P.s.wars.length, 0);
    const N = table(); war(N); occupy(N, ['København']);
    success(N.run({ t: 'peace', realm: 'denmark', term: 'white' })); assert.equal(N.s.wars.length, 0);
});
test('Malformed White proposals are rejected atomically rather than dropping illegal Keep Board payloads', () => {
    const P = table(); humanWar(P);
    reject(P, { t: 'peace', realm: 'france', term: 'white', keep: ['Paris'] });
    reject(P, { t: 'peace', realm: 'france', term: 'white', giveBack: ['Paris'] });
});
test('A human\'s inconclusive White to a Bot requires strictly greater captured Tax; both view and command refuse equality', () => {
    const P = table(); humanWar(P); bot(P, 1); army(P, 0, 2); army(P, 1, 2);
    const first = P.s.mats[0].occupied[0], tax = P.get('EUSiege').taxValue(first);
    const match = P.s.mats[0].towns.find(t => P.get('EUSiege').taxValue(t) === tax); assert.ok(match);
    occupy(P, [match.name], 1);
    assert.equal(view(P).peace.wars[0].terms.find(t => t.id === 'white').ok, false);
    reject(P, { t: 'peace', realm: 'france', term: 'white' });
    occupy(P, [P.s.mats[1].towns.find(t => !t.occupiedBy).name]);
    success(P.run({ t: 'peace', realm: 'france', term: 'white' })); assert.equal(P.s.wars.length, 0);
});
test('Bot Total versus NPR uses occupied Capital plus half Strength, without applying that shortcut to humans', () => {
    const P = table(); const w = war(P), S = P.get('EUSiege'); bot(P);
    const land = rows(P, 'denmark'), cap = S.realmCapital(P.s, 'denmark');
    const chosen = [cap.name]; let tax = S.taxValue(cap), needed = Math.ceil(P.get('EUNpr').strength(P.s, 'denmark') / 2);
    for (const row of land.filter(p => p.npr === 'denmark' && p.name !== cap.name)) if (tax < needed) { chosen.push(row.name); tax += S.taxValue(row); }
    occupy(P, chosen); assert.ok(chosen.length < land.length); assert.equal(P.R.warVictory(P.s, w).kind, 'total');
    delete P.s.mats[0].bot; assert.notEqual(P.R.warVictory(P.s, w).kind, 'total'); P.s.mats[0].bot = true;
    reject(P, { t: 'nextPhase' }); assert.equal(view(P).peace.stepLabel, 'Мир: шаг бота');
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.wars.length, 0);
    const annexed = land.filter(p => p.npr === 'denmark');
    assert.equal(P.s.mats[0].prestige, annexed.reduce((n, p) => n + S.taxValue(p), 0));
    assert.ok(annexed.every(p => P.s.mats[0].towns.some(t => t.name === p.name && !t.unrest)));
    for (const p of land.filter(p => p.npr !== 'denmark')) assert.equal(P.get('EUNpr').overlord(P.s, p.npr), null, 'unoccupied Vassals are released');
});
test('Bot threshold does not invent a Capital from a Capital Area; occupying ALL lawful Provinces still proves it', () => {
    const P = table(); const w = war(P, 'england', 'portugal'); bot(P); const land = rows(P, 'portugal');
    assert.equal(P.get('EUSiege').realmCapital(P.s, 'portugal'), null);
    occupy(P, land.slice(0, -1).map(p => p.name)); assert.notEqual(P.R.warVictory(P.s, w).kind, 'total');
    all(P, 'portugal'); assert.equal(P.R.warVictory(P.s, w).kind, 'total');
});
test('A Bot settles human Surrender exactly once, with the already-paid 2 plus returned-Tax reward, never double-paying', () => {
    const P = table(); humanWar(P); bot(P); const row = P.get('EUSiege').province(P.s, P.s.mats[0].occupied[0].name), tax = P.get('EUSiege').taxValue(row);
    success(P.run({ t: 'surrender', realm: 'england' }, 1)); success(P.run({ t: 'peaceStep' }));
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.mats[0].prestige, 2 + tax * 2); assert.equal(P.s.mats[1].prestige, -2 - tax * 2);
    const prestige = P.s.mats[0].prestige; success(P.run({ t: 'peaceStep' })); assert.equal(P.s.mats[0].prestige, prestige);
});
test('A Bot\'s optional no-offer route is saved and terminates instead of blocking mandatory phase guards', () => {
    const P = table(); war(P); occupy(P, ['København']); bot(P); army(P, 0, 1);
    P.s.mats[0].rebelUnits = [{ where: 'EAST ANGLIA', count: 1 }];
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.wars.length, 1); assert.equal(info(P).seat, 0);
    const loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded);
    success(P.run({ t: 'peaceStep' })); success(P.R.apply(loaded.state, { t: 'peaceStep' }, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state)); assert.equal(info(P).complete, true); assert.equal(P.s.wars.length, 1);
    finishPeacePhase(P.env,P.s); assert.equal(P.s.turn.phase, 'income');
});
test('A Bot White offer to a human waits for consent and remembers a rejection instead of offering forever', () => {
    const P = table(); humanWar(P); bot(P); army(P, 0, 1); army(P, 1, 2);
    occupy(P, P.s.mats[0].towns.slice(0, 2).map(t => t.name), 1);
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent.source, 'peaceOffer'); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'no')); success(P.run({ t: 'peaceStep' }));
    assert.equal(info(P).seat, 1); assert.equal(P.s.wars.length, 1); success(P.run({ t: 'peacePass' }, 1)); assert.equal(info(P).complete, true);
});
test('The host cannot impersonate another human\'s Pass; Bot seats cannot choose arbitrary human Peace commands', () => {
    const P = table(); war(P, 'france', 'denmark'); occupy(P, ['København'], 1);
    reject(P, { t: 'peacePass', seat: 1 }); reject(P, { t: 'peaceStep' }, 1);
    bot(P, 1); reject(P, { t: 'peacePass' }, 1); reject(P, { t: 'peace', realm: 'denmark', term: 'white' }, 1);
});
test('3D and shared UI expose server commands and disable Income while another human is deciding', () => {
    const P = table(); humanWar(P); success(P.run({ t: 'peacePass' }));
    const host = view(P), owner = view(P, 1);
    assert.equal(host.peace.canStep, false); assert.equal(host.peace.phaseCommand, 'peaceStep');
    assert.equal(owner.peace.canPass, true); assert.match(P.get('EUContentUI').peace(owner), /data-peace-pass/);
    assert.doesNotMatch(P.get('EUContentUI').peace(host), /data-peace-pass/);
    success(P.run({ t: 'peacePass' }, 1));
    for(let i=0;i<12&&view(P).peace.phaseCommand!=='nextPhase';i++){success(P.run({t:view(P).peace.phaseCommand}));finishChoices(P);}
    assert.equal(view(P).peace.phaseCommand, 'nextPhase'); assert.equal(view(P).peace.stepLabel, 'К доходу');
    success(P.run({ t: view(P).peace.phaseCommand })); assert.equal(P.s.turn.phase, 'income');
});

test('Bot annexation never takes a third party occupation or silently closes that third party War', () => {
    const P = table(); war(P); war(P, 'castile', 'denmark', 'foreign-war'); bot(P);
    const own = rows(P, 'denmark').filter(p => p.npr === 'denmark');
    occupy(P, own.filter(p => p.name !== 'Gotland').map(p => p.name)); occupy(P, ['Gotland'], 2);
    assert.equal(info(P).stage, 'total'); success(P.run({ t: 'peaceStep' }));
    assert.deepEqual(plain(P.s.wars.map(w => w.id)), ['foreign-war']);
    assert.equal(P.s.mats[0].towns.some(t => t.name === 'Gotland'), false);
    assert.equal(P.s.mats[2].occupied.find(t => t.name === 'Gotland').npr, 'denmark');
    assert.ok(P.s.truces.some(t => [t.a, t.b].includes('england') && [t.a, t.b].includes('denmark')));
    assert.equal(P.s.mats[0].annexed?.includes('denmark') || false, false, 'the residual NPR still exists');
});
test('A restless Bot offers White to an NPR and ends the War instead of leaving a pending NPC decision', () => {
    const P = table(); war(P); occupy(P, ['København']); bot(P);
    P.s.mats[0].towns.slice(0, 2).forEach(t => { t.unrest = true; });
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.wars.length, 0); assert.equal(P.s.contentEvent, null);
    assert.equal(P.s.mats[0].prestige, -1); assert.equal(info(P).complete, true);
});
test('An inconclusive Bot Board offer also uses recipient-owned saved consent, not a host choice', () => {
    const P = table(); humanWar(P); bot(P); const name = P.s.mats[0].occupied[0].name;
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent.offer.term, 'board');
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.s.mats[0].towns.some(t => t.name === name), false);
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    const cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'yes' };
    success(P.run(cmd, 1)); success(P.R.apply(saved.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(P.s.wars.length, 0);
    assert.equal(P.s.mats[0].towns.some(t => t.name === name), true);
});
test('A Bot returning a Capital on its Board route gains printed Power/Prestige, not human ransom cash', () => {
    const P = table(); war(P, 'england', 'france'); bot(P); army(P, 0, 10); army(P, 1, 1);
    const cap = P.s.mats[1].towns.find(t => t.capital), others = P.s.mats[1].towns.filter(t => !t.capital).slice(0, 2);
    assert.ok(cap); occupy(P, [cap.name, ...others.map(t => t.name)]);
    occupy(P, [P.s.mats[0].towns.find(t => !t.capital && t.size !== 'large').name], 1);
    assert.equal(P.get('botPeacePlan')(P.s, P.s.mats[0], P.s.wars[0]).node, 9);
    const money = P.s.mats[0].ducats, power = P.s.mats[0].botPower;
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.wars.length, 0);
    assert.equal(P.s.mats[0].botPower, power + P.get('EURulesData').BOT.PEACE_CAPITAL_POWER);
    assert.equal(P.s.mats[0].ducats, money); assert.ok(P.s.mats[0].prestige >= 2);
    assert.equal(P.get('EUSiege').province(P.s, cap.name).owner, 'france');
});
test('Bot-to-Bot White acceptance requires both inability to enforce and two unclaimed Unrest', () => {
    const P = table(); humanWar(P); bot(P); bot(P, 1);
    const accept = () => P.get('botAcceptsPeace')(P.s, 'england', 'france', 'white');
    assert.equal(accept(), false);
    P.s.mats[1].towns.filter(t => !t.occupiedBy).slice(0, 2).forEach(t => { t.unrest = true; });
    assert.equal(accept(), true); army(P, 1, 3); assert.equal(accept(), false);
    army(P, 1, 2); P.s.wars[0].surrendered = 'england'; assert.equal(accept(), false);
});
test('Previewing a Bot resolution never rolls its opponent-selection die or mutates its handled-Wars list', () => {
    const P = table(); war(P); war(P, 'england', 'portugal'); occupy(P, ['København', 'Lisboa']); bot(P);
    const before = JSON.stringify(P.s); for (const seat of [-1, 0, 1, 2]) view(P, seat);
    assert.equal(JSON.stringify(P.s), before);
});

test('Both Bots returning Capitals apply gain and receiving-Power loss separately, without cash ransom', () => {
    const P = table(); war(P, 'england', 'france'); bot(P); bot(P, 1); army(P, 0, 4); army(P, 1, 1);
    const england = P.s.mats[0].towns.find(t => t.capital), france = P.s.mats[1].towns.find(t => t.capital);
    occupy(P, [france.name, ...P.s.mats[1].towns.filter(t => !t.capital).slice(0, 2).map(t => t.name)]);
    occupy(P, [england.name], 1);
    const money = [P.s.mats[0].ducats, P.s.mats[1].ducats]; success(P.run({ t: 'peaceStep' }));
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.mats[0].botPower, 8); assert.equal(P.s.mats[1].botPower, 8);
    assert.deepEqual([P.s.mats[0].ducats, P.s.mats[1].ducats], money);
});
