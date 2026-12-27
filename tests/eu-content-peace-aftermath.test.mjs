// §10.1 D4 / Solo pp.1–5: saved, owner-selected relocation and Bot miniatures.
// These are deployed Units and printed board places, not empty-army smoke tests.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer, finishChoices, reachPeaceD, finishPeacePhase } from './eu-content-support.mjs';

function table() {
    const P = contentTable();
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
    for (const m of Object.values(P.s.mats)) {
        for (const key of ['towns', 'vassals', 'colonies', 'occupied', 'alliances', 'activeAllies', 'marriages', 'armies', 'units', 'rebels', 'rebelTowns', 'rebelUnits', 'influence', 'claims']) m[key] = [];
        m.emperor = false; m.hasPassed = true; m.hasTakenTurn = true; m.eventsTaken = 1;
        m.alliedManpower = 0; m.alliedUnits = 0; m.alliedStrength = {};
        m.manpowerAvailable = 2; m.manpowerExhausted = 1;
    }
    hold(P, 0, ['Wien']); hold(P, 1, ['Paris']); hold(P, 2, ['Madrid']);
    return P;
}
function hold(P, seat, names, kind = 'towns') {
    const rows = names.map(name => {
        const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
        return { name: p.name, area: p.area, size: p.size };
    });
    for (const m of Object.values(P.s.mats)) for (const k of ['towns', 'vassals']) m[k] = m[k].filter(t => !names.includes(t.name));
    P.s.mats[seat][kind].push(...rows); return rows;
}
function army(P, seat, where = 'BOHEMIA', units = [{ type: 'infantry', count: 3, mercenary: false }], extra = {}) {
    const m = P.s.mats[seat], a = { id: 'test-army-' + (m.armies.length + 1), where, units: plain(units), ...extra };
    m.armies.push(a); m.units.push(...units.map(u => ({ ...u, where }))); return a;
}
function bot(P, seat = 0) {
    const m = P.s.mats[seat]; m.bot = true; m.botPower = 10; m.botSpent = 0; m.botLevel = 'Hard'; m.manpowerExhausted = 0;
    P.s.bots[seat] = { realm: m.id, level: 'Hard' }; return m;
}
function plan(P, seat) { return plain(P.R.peaceAftermath(P.s)).filter(r => seat == null || r.seat === seat); }
function view(P, seat = 0) { return P.get('EUView').build(P.s, seat); }
function enter(P, pass = false) {
    P.s.turn.phase = 'action'; P.s.turn.step = ''; P.s.turn.seat = 0;
    if (pass) P.s.mats[0].hasPassed = false;
    success(P.run({ t: pass ? 'pass' : 'nextPhase' }));
    assert.equal(P.s.turn.phase, 'peace'); reachPeaceD(P); assert.equal(P.s.turn.step, 'D');
}
function command(P, reward) {
    return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward };
}
function consistent(m) {
    const flat = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
    const normalize = rows => rows.map(u => JSON.stringify({ type: u.type, count: u.count, where: u.where,
        mercenary: !!u.mercenary, allied: u.allied || false })).sort();
    assert.deepEqual(normalize(m.units), normalize(flat));
}
function at(P, seat, area) { return P.s.mats[seat].armies.find(a => a.where === area); }
function tie(P, seat = 1) {
    hold(P, seat, ['Wien', 'Dresden']); army(P, seat);
}
function war(P, a = 'austria', b = 'denmark') { P.s.wars.push({ id: a + '-' + b, attacker: a, defender: b }); }
function occupy(P, seat, name) {
    const p = P.get('EUSiege').province(P.s, name), m = P.s.mats[seat]; assert.ok(p, name);
    m.occupied.push({ name, size: p.size, area: p.area, owner: p.owner, ...(p.npr ? { npr: p.npr } : {}) });
    if (p.owner !== 'npr') {
        const town = [...P.s.mats[p.seat].towns, ...P.s.mats[p.seat].vassals].find(t => t.name === name);
        town.occupiedBy = { realm: m.id, seat, size: p.size };
    }
}

for (const pass of [false, true]) test('unique nearest Area relocates automatically at the actual D entrance (' + (pass ? 'last Pass' : 'host') + ')', () => {
    const P = table(), m = P.s.mats[0];
    army(P, 0, 'BOHEMIA', [{ type: 'infantry', count: 2 }, { type: 'cavalry', count: 1, mercenary: true }]);
    m.general = { name: 'Army leader', where: 'BOHEMIA', dice: '1 cavalry' };
    const resources = plain({ monarch: m.monarch, ducats: m.ducats, available: m.manpowerAvailable, exhausted: m.manpowerExhausted });
    if (pass) resources.ducats += P.get('EUBudget').passDucats(3, 0);
    enter(P, pass);
    assert.equal(P.s.contentEvent, null); assert.equal(at(P, 0, 'BOHEMIA'), undefined);
    assert.equal(at(P, 0, 'AUSTRIA').id, 'test-army-1'); assert.equal(m.general.where, 'AUSTRIA');
    assert.deepEqual(plain({ monarch: m.monarch, ducats: m.ducats, available: m.manpowerAvailable, exhausted: m.manpowerExhausted }), resources);
    assert.equal(P.s.peace.resolution.aftermathDone, true); assert.equal(P.R.peaceResolution(P.s).complete, true);
    assert.equal(P.s.log.filter(l => l.kind === 'peaceAftermath').length, 1); consistent(m);
});

test('equal shortest paths are a private choice by the passed owner, not the host, and survive save/load', () => {
    const P = table(); tie(P);
    const before = JSON.stringify(P.s), projected = plan(P, 1);
    assert.deepEqual(projected[0].destinations, ['AUSTRIA', 'SAXONY']); assert.equal(projected[0].distance, 1);
    view(P); view(P, 1); view(P, -1); assert.equal(JSON.stringify(P.s), before, 'readers do not initialize, move or roll');
    enter(P); const q = P.s.contentEvent.question;
    assert.equal(P.s.contentEvent.source, 'peaceAftermath'); assert.equal(q.seat, 1); assert.equal(P.s.mats[1].hasPassed, true);
    assert.equal(view(P).eventResolution.decision, undefined); assert.equal(view(P, -1).eventResolution.decision, undefined);
    assert.deepEqual(plain(view(P, 1).eventResolution.decision.variants.map(v => v.id)), ['AUSTRIA', 'SAXONY']);
    assert.equal(view(P).peace.canStep, false); assert.equal(view(P, 1).peace.canPass, false);
    const panel = P.get('EUContentUI').peace(view(P));
    assert.match(panel, /data-peace-order>Возврат войск после мира/);
    assert.match(panel, /Сначала завершите ожидающее решение/); assert.doesNotMatch(panel, /Мирные решения завершены/);
    reject(P, { t: 'peaceStep' }); reject(P, { t: 'nextPhase' }); reject(P, { t: 'peacePass' }, 1);
    reject(P, command(P, 'AUSTRIA')); reject(P, command(P, 'SAXONY'), -1);
    reject(P, command(P, 'SEINE'), 1); reject(P, { ...command(P, 'SAXONY'), targets: { to: ['SEINE'] } }, 1);
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved); const cmd = command(P, 'SAXONY');
    success(P.run(cmd, 1)); success(P.R.apply(saved.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(at(P, 1, 'BOHEMIA'), undefined);
    assert.equal(at(P, 1, 'SAXONY').units[0].count, 3); consistent(P.s.mats[1]); reject(P, cmd, 1);
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.turn.step, 'E');
});

test('two owners and multiple source Areas resolve in printed seating order, one saved decision at a time', () => {
    const P = table(); tie(P, 1); hold(P, 0, ['Tirol', 'Sopron']);
    army(P, 0, 'AUSTRIA'); army(P, 1, 'BRANDENBURG');
    P.s.turn.first = 1; P.s.turn.seating = [0, 1, 2];
    // AUSTRIA is Neutral to Austria because Wien was transferred to France.
    assert.deepEqual(plan(P).map(r => r.seat), [1, 1, 0]);
    enter(P); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'SAXONY')); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(at(P, 1, 'SAXONY').units[0].count, 6, 'the second source merged into the same Friendly Area');
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved); const cmd = command(P, 'TIROL');
    success(P.run(cmd)); success(P.R.apply(saved.state, cmd, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(P.s.contentEvent, null);
    for (const m of Object.values(P.s.mats)) consistent(m);
});

test('closest is geometric, not alphabetical or own-Capital preference, and a farther Friendly Area is not offered', () => {
    const P = table(); hold(P, 0, ['Dresden', 'Tirol']); army(P, 0);
    const row = plan(P, 0)[0]; assert.equal(row.distance, 1); assert.deepEqual(row.destinations, ['AUSTRIA', 'SAXONY']);
    assert.equal(row.destinations.includes('TIROL'), false);
    P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Wien');
    assert.deepEqual(plan(P, 0)[0].destinations, ['SAXONY']); enter(P);
    assert.ok(at(P, 0, 'SAXONY')); assert.equal(at(P, 0, 'TIROL'), undefined);
});

test('Army merges preserve Unit categories and do not move Ships, Fleet damage or the Admiral', () => {
    const P = table(), m = P.s.mats[0];
    army(P, 0, 'BOHEMIA', [{ type: 'infantry', count: 2 }, { type: 'cavalry', count: 1, mercenary: true }, { type: 'heavyShip', count: 1, hurt: 1 }]);
    army(P, 0, 'AUSTRIA', [{ type: 'infantry', count: 4 }], { id: 'destination' });
    army(P, 0, 'port:London', [{ type: 'lightShip', count: 1 }]);
    m.admiral = { name: 'Admiral', where: 'port:London' };
    enter(P);
    assert.equal(at(P, 0, 'AUSTRIA').id, 'destination'); assert.equal(at(P, 0, 'AUSTRIA').units[0].count, 6);
    assert.equal(at(P, 0, 'AUSTRIA').units.find(u => u.mercenary).count, 1);
    assert.deepEqual(plain(at(P, 0, 'BOHEMIA').units), [{ type: 'heavyShip', count: 1, hurt: 1 }]);
    assert.equal(m.admiral.where, 'port:London'); assert.equal(at(P, 0, 'port:London').units[0].count, 1); consistent(m);
});

test('Area and Sea Zone each count once, without Port-space inflation or a same-Sea shortcut', () => {
    const P = table(); hold(P, 0, ['Ayrshire', 'London']); army(P, 0, 'IRELAND');
    let row = plan(P, 0)[0]; assert.equal(row.distance, 2); assert.deepEqual(row.destinations, ['SCOTLAND']);
    P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Ayrshire');
    row = plan(P, 0)[0]; assert.equal(row.distance, 3); assert.deepEqual(row.destinations, ['EAST ANGLIA']);
    // No Ships, no Military Access payment and no two-space Action range.
    P.s.mats[0].monarch.mil = 0; P.s.mats[0].ducats = 0; enter(P);
    assert.ok(at(P, 0, 'EAST ANGLIA')); assert.equal(P.s.mats[0].monarch.mil, 0); assert.equal(P.s.mats[0].ducats, 0);
});

test('off-limits Areas are neither destinations nor transit shortcuts', () => {
    const P = table(); P.s.opts.scenario = 'S2-01';
    const sc = P.get('EURules').scenarioOf(P.s), G = P.get('EUGeography');
    const closed = sc.offLimitsAreas.find(a => G.area(a, P.s)?.provinces.length); assert.ok(closed);
    const name = G.area(closed, P.s).provinces[0]; hold(P, 0, [name]); army(P, 0);
    P.s.adjacency = { BOHEMIA: [closed, 'SAXONY'], [closed]: ['AUSTRIA'], SAXONY: ['AUSTRIA'], AUSTRIA: [] };
    assert.deepEqual(plan(P, 0)[0].destinations, ['AUSTRIA']); assert.equal(plan(P, 0)[0].distance, 2);
});

test('Friendly means actual self/Vassal/Ally control; Units alone, Claims and lost Lawful Ownership are not enough', () => {
    const P = table(), m = P.s.mats[0]; army(P, 0); m.claims = ['BOHEMIA'];
    assert.equal(plan(P, 0).length, 1);
    const vassal = hold(P, 0, ['Praha'], 'vassals')[0]; assert.equal(plan(P, 0).length, 0);
    vassal.occupiedBy = { realm: 'castile', seat: 2 }; assert.equal(plan(P, 0).length, 1);
    m.alliances = ['castile']; assert.equal(plan(P, 0).length, 0, 'a Friendly Occupant, not the Lawful Owner, controls it');
    m.alliances = []; occupy(P, 0, 'Budejovice'); assert.equal(plan(P, 0).length, 0, 'own occupation controls NPR land');
});

test('ordinary PR Allies, NPR Allies and an NPR Ally\'s dependencies all make an Area Friendly', () => {
    for (const variant of ['pr', 'npr', 'dependent']) {
        const P = table(), m = P.s.mats[0];
        if (variant === 'pr') { hold(P, 1, ['Praha']); m.alliances = ['france']; army(P, 0); }
        else {
            m.alliances = ['denmark'];
            const rows = P.get('EUSiege').realmProvinces(P.s, 'denmark');
            const row = rows.find(p => variant === 'dependent' ? p.npr !== 'denmark' : p.npr === 'denmark'); assert.ok(row);
            army(P, 0, row.area);
        }
        assert.equal(plan(P, 0).length, 0, variant);
    }
});

test('Hostile Rebel Units or Rebel Towns override Friendly holdings, irrespective of which mat stores them', () => {
    for (const kind of ['ownUnits', 'foreignUnits', 'global', 'legacyGlobal', 'town', 'legacyTown']) {
        const P = table(); hold(P, 0, ['Praha', 'Dresden']); army(P, 0);
        if (kind === 'ownUnits' || kind === 'foreignUnits') P.s.mats[kind === 'ownUnits' ? 0 : 2].rebelUnits = [{ where: 'BOHEMIA', count: 1 }];
        if (kind === 'global') P.s.rebels = { BOHEMIA: 1 };
        if (kind === 'legacyGlobal') P.s.rebels = [{ area: 'BOHEMIA', units: 1 }];
        if (kind === 'town') P.s.mats[0].towns.find(t => t.name === 'Praha').rebel = { units: 1 };
        if (kind === 'legacyTown') P.s.mats[0].rebelTowns = ['Praha'];
        assert.equal(plan(P, 0).length, 0, kind + ': only NEUTRAL Units relocate; Hostile Units stay');
        P.s.mats[0].armies[0].where = 'BRANDENBURG'; P.s.mats[0].units[0].where = 'BRANDENBURG';
        assert.equal(plan(P, 0)[0].destinations.includes('BOHEMIA'), false, kind + ': Hostile overrides Friendly destination');
    }
});

test('Unrest alone is not Hostile, while Rebels without any Town also stop an Area being Neutral', () => {
    const P = table(); P.s.mats[0].towns[0].unrest = true; army(P, 0);
    assert.deepEqual(plan(P, 0)[0].destinations, ['AUSTRIA']);
    P.s.rebels = { BOHEMIA: 1 }; assert.equal(plan(P, 0).length, 0);
});

test('an ongoing own, Active Ally or dependent War blocks relocation, but an ended War does not', () => {
    for (const target of ['austria', 'denmark', 'holstein']) {
        const P = table(); army(P, 0); P.s.mats[0].alliances = ['denmark']; P.s.mats[0].activeAllies = ['denmark'];
        war(P, 'france', target); assert.equal(plan(P, 0).length, 0, target);
        P.s.wars[0].ended = true; assert.equal(plan(P, 0).length, 1, target);
    }
});

test('Allied cubes return once to Supply, never becoming relocated Regulars or new Manpower', () => {
    const P = table(), m = P.s.mats[0]; m.alliances = ['denmark']; m.activeAllies = [{ realm: 'denmark', strength: 7 }];
    m.alliedStrength = { denmark: 7 }; m.alliedManpower = 2; m.alliedUnits = 4; m.manpowerAvailable = 5;
    army(P, 0, 'BOHEMIA', [{ type: 'infantry', count: 3 }, { type: 'cavalry', count: 2, allied: true }]);
    enter(P); assert.deepEqual(plain(at(P, 0, 'AUSTRIA').units), [{ type: 'infantry', count: 3, mercenary: false }]);
    assert.equal(m.manpowerAvailable, 3); assert.equal(m.alliedUnits, 0); assert.deepEqual(plain(m.activeAllies), []);
    assert.deepEqual(plain(m.alliances), ['denmark']); consistent(m);
    const snapshot = plain(m); success(P.run({ t: 'peaceStep' })); assert.deepEqual(plain(m), snapshot);
});

test('D4 waits for consent and ALL players\' Remaining Wars, then sees the final returned Control', () => {
    const P = table(); army(P, 0, 'BOHEMIA', [{ type: 'infantry', count: 2 }]); army(P, 1, 'SEINE', [{ type: 'infantry', count: 2 }]);
    war(P, 'austria', 'france'); occupy(P, 0, 'Paris');
    war(P, 'castile', 'denmark'); occupy(P, 2, 'København');
    success(P.run({ t: 'peace', realm: 'france', term: 'white' }));
    assert.equal(P.s.contentEvent.source, 'peaceOffer'); assert.ok(at(P, 0, 'BOHEMIA'));
    success(answer(P, 'yes')); assert.equal(P.s.contentEvent, null);
    assert.equal(P.R.peaceResolution(P.s).seat, 2); assert.ok(at(P, 0, 'BOHEMIA'));
    success(P.run({ t: 'peacePass' }, 2)); assert.equal(at(P, 0, 'BOHEMIA'), undefined); assert.ok(at(P, 0, 'AUSTRIA'));
    assert.equal(P.s.wars.length, 1); assert.equal(P.s.wars[0].attacker, 'castile');
});

for (const source of ['peace', 'election', 'alliedReturn']) test('saved ' + source + ' decision is not overwritten by ready D4 work', () => {
    const P = table(); tie(P);
    P.s.peace.resolution = { age: P.s.turn.age, round: P.s.turn.round, order: [0, 1, 2], index: 3, stage: 'done', botHandled: [] };
    // Two options keep the synthetic decision a decision — §16.3 would resolve
    // a single-answer question on the spot.
    P.s.contentEvent = { version: P.get('EURulesData').EVENT.SCRIPT_VERSION, source, id: 'PENDING:' + source, title: source,
        actor: 0, tasks: [{ who: 'austria', scope: 'root', step: { op: 'choice', choices: [{ id: 'finish', steps: [] }, { id: 'hold', steps: [] }] } }],
        qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [] };
    success(P.get('scriptRun')(P.s)); const id = P.s.contentEvent.id;
    success(P.run({ t: 'say', text: 'waiting' })); assert.equal(P.s.contentEvent.id, id);
    reject(P, { t: 'peaceStep' }); success(answer(P, 'finish'));
    assert.equal(P.s.contentEvent.source, 'peaceAftermath'); assert.equal(P.s.contentEvent.question.seat, 1);
    finishChoices(P); assert.ok(at(P, 1, 'AUSTRIA') || at(P, 1, 'SAXONY'));
});

test('unreachable Friendly land blocks D with a visible reason, not invented relocation or a silent phase bypass', () => {
    const P = table(); army(P, 0); P.s.adjacency = {};
    const before = JSON.stringify(P.s), v = view(P);
    assert.equal(v.peace.resolution.stage, 'aftermath'); assert.equal(v.peace.resolution.blocked, true);
    assert.match(v.peace.resolution.why, /нет пути/); assert.equal(v.peace.canStep, false); assert.equal(JSON.stringify(P.s), before);
    reject(P, { t: 'peaceStep' }); reject(P, { t: 'nextPhase' });
});

test('finished D4 is idempotent after loading and a late mandatory settlement reopens it for newly peaceful Realms', () => {
    const P = table(); army(P, 0); army(P, 1, 'BOHEMIA'); army(P, 2, 'CASTILE'); hold(P, 1, ['Dresden']);
    war(P, 'france', 'castile'); occupy(P, 1, 'Madrid');
    enter(P); assert.ok(at(P, 0, 'BOHEMIA'), 'Remaining Wars precede D4');
    success(P.run({ t: 'peacePass' }, 1)); success(P.run({ t: 'peacePass' }, 2));
    assert.ok(at(P, 0, 'AUSTRIA')); assert.ok(at(P, 1, 'BOHEMIA')); assert.equal(P.s.peace.resolution.aftermathDone, true);
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    success(P.R.apply(save.state, { t: 'say', text: 'loaded' }, { seat: 0 }));
    assert.equal(save.state.log.filter(l => l.kind === 'peaceAftermath').length, 1);
    success(P.run({ t: 'surrender', realm: 'france' }, 2)); assert.equal(P.s.peace.resolution.aftermathDone, false);
    success(P.run({ t: 'peace', realm: 'castile', term: 'humiliation' }, 1)); finishChoices(P);
    assert.ok(at(P, 1, 'SAXONY')); assert.equal(P.s.log.filter(l => l.kind === 'peaceAftermath').length, 2);
});

test('peaceful Bot removes its MINIATURE, retaining Army identity, Unit types and all Available/Deployed Manpower', () => {
    const P = table(), m = bot(P); army(P, 0, 'AUSTRIA', [{ type: 'infantry', count: 2 }, { type: 'cavalry', count: 1 }], { onMap: true });
    army(P, 0, 'NORTH SEA', [{ type: 'lightShip', count: 1 }]);
    const reserve = plain(P.get('EUBudget').reserve(m)), resources = plain({ power: m.botPower, spent: m.botSpent, ducats: m.ducats });
    enter(P); const off = at(P, 0, 'NOT ON MAP'); assert.ok(off); assert.equal(off.onMap, false); assert.equal(off.id, 'test-army-1');
    assert.equal(at(P, 0, 'AUSTRIA'), undefined); assert.equal(at(P, 0, 'NORTH SEA').units[0].count, 1);
    assert.deepEqual(plain(P.get('EUBudget').reserve(m)), reserve); assert.deepEqual(plain({ power: m.botPower, spent: m.botSpent, ducats: m.ducats }), resources);
    assert.equal(view(P, 1).sieges.armies.some(a => a.seat === 0), false); assert.equal(view(P).army.mine.find(a => a.where === 'NOT ON MAP').units.length, 2);
    assert.equal(plan(P, 0).length, 0); consistent(m);
    const before = plain(m); success(P.run({ t: 'peaceStep' })); assert.deepEqual(plain(m), before);
});

test('Bot keeps its Army only for its OWN Town with counted Unrest or a Rebel Town in its CURRENT Area', () => {
    for (const kind of ['unrest', 'rebel', 'legacyRebel', 'foreignTown', 'vassal', 'otherArea', 'rebelUnits', 'coveredUnrest']) {
        const P = table(), m = bot(P); army(P, 0, 'AUSTRIA', undefined, { onMap: true });
        const t = m.towns[0];
        if (kind === 'unrest') t.unrest = true;
        if (kind === 'rebel') t.rebel = { units: 1 };
        if (kind === 'legacyRebel') m.rebelTowns = ['Wien'];
        if (kind === 'foreignTown') hold(P, 1, ['Österreich'])[0].unrest = true;
        if (kind === 'vassal') hold(P, 0, ['Österreich'], 'vassals')[0].unrest = true;
        if (kind === 'otherArea') hold(P, 0, ['Dresden'])[0].unrest = true;
        if (kind === 'rebelUnits') m.rebelUnits = [{ where: 'AUSTRIA', count: 2 }];
        if (kind === 'coveredUnrest') { t.unrest = true; t.occupiedBy = { realm: 'france', seat: 1 }; }
        enter(P);
        assert.equal(!!at(P, 0, 'AUSTRIA'), ['unrest', 'rebel', 'legacyRebel'].includes(kind), kind);
        consistent(m);
    }
});

test('a Bot still at War retains its miniature when all optional Peace is declined', () => {
    const P = table(), m = bot(P, 1); army(P, 1, 'BOHEMIA', undefined, { onMap: true });
    war(P, 'france', 'denmark'); occupy(P, 1, 'København');
    P.s.peace.resolution = { age: P.s.turn.age, round: P.s.turn.round, order: [0, 1, 2], index: 3, stage: 'done', botHandled: [] };
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.turn.step, 'E');
    assert.equal(m.armies[0].onMap, true); assert.equal(m.armies[0].where, 'BOHEMIA');
});

test('recalled Bot can recruit into the same off-board Army and then redeploy without recruitment/refund duplication', () => {
    const P = table(), m = bot(P); army(P, 0, 'AUSTRIA', undefined, { onMap: true }); enter(P);
    P.s.turn.phase = 'action'; P.s.turn.step = ''; P.s.turn.seat = 0; m.hasPassed = false; m.hasTakenTurn = false;
    success(P.run({ t: 'botRecruit', count: 1, cost: 1, where: 'AUSTRIA' }));
    assert.equal(m.armies.length, 1); assert.equal(at(P, 0, 'NOT ON MAP').units[0].count, 4);
    assert.equal(m.manpowerAvailable, 1); assert.equal(m.botSpent, 1);
    reject(P, { t: 'botMarch', from: 'NOT ON MAP', to: 'AUSTRIA' });
    success(P.run({ t: 'botMarch', from: 'NOT ON MAP', to: 'AUSTRIA', place: true }));
    assert.equal(m.armies.length, 1); assert.equal(at(P, 0, 'AUSTRIA').onMap, true); assert.equal(at(P, 0, 'AUSTRIA').units[0].count, 4);
    assert.equal(m.manpowerAvailable, 1); assert.equal(m.botSpent, 1); consistent(m);
});

test('old onMap:false saves can redeploy in their only own Area; the chart must not skip placement at the same staging key', () => {
    const P = table(), m = bot(P); army(P, 0, 'AUSTRIA', [{ type: 'infantry', count: 20 }], { onMap: false });
    m.manpowerAvailable = 0; war(P, 'austria', 'bohemia');
    P.s.turn.phase = 'action'; P.s.turn.seat = 0; m.hasPassed = false;
    const step = P.get('EUBot').militaryPlan(P.s, 0); assert.equal(step.step, 'move'); assert.equal(step.place, true);
    assert.equal(step.from, 'AUSTRIA'); assert.equal(step.to, 'AUSTRIA');
    success(P.run(P.get('EUBot').militaryMove(P.s, 0, step).cmd));
    assert.equal(at(P, 0, 'AUSTRIA').onMap, true); assert.equal(at(P, 0, 'AUSTRIA').units[0].count, 20); consistent(m);
});

test('recalled and old off-map Bot Armies cannot besiege, block another Siege, or start a phantom Battle', () => {
    const P = table(), m = bot(P); army(P, 0, 'AUSTRIA', undefined, { onMap: false });
    army(P, 1, 'BOHEMIA', [{ type: 'infantry', count: 4 }]); war(P, 'france', 'austria');
    P.s.turn.phase = 'action'; P.s.turn.seat = 1; P.s.mats[1].hasPassed = false; P.s.mats[1].monarch.mil = 10;
    success(P.run({ t: 'move', from: 'BOHEMIA', to: 'AUSTRIA' }, 1)); assert.equal(P.s.battles.length, 0);
    P.s.turn.seat = 1; success(P.run({ t: 'siege', where: 'AUSTRIA', provinces: ['Wien'] }, 1));
    assert.equal(m.towns[0].occupiedBy.realm, 'france');
    P.s.turn.seat = 0; m.hasPassed = false;
    assert.equal(P.get('EUBot').armyToSiege(P.s, m), null);
    reject(P, { t: 'botSiege' }); reject(P, { t: 'move', from: 'AUSTRIA', to: 'BOHEMIA' });
});

test('Defend brings a recalled Army back, synchronizes flat Units and opens the real Battle', () => {
    const P = table(), m = bot(P); army(P, 0, 'AUSTRIA', [{ type: 'infantry', count: 4 }], { onMap: true }); enter(P);
    army(P, 1, 'AUSTRIA', [{ type: 'infantry', count: 1 }]); war(P, 'france', 'austria');
    P.s.turn.phase = 'action'; P.s.turn.seat = 0; m.hasPassed = false; m.hasTakenTurn = false;
    const reserve = m.manpowerAvailable; success(P.run({ t: 'botDefend' }));
    assert.ok(P.s.battles.some(b => b.open && b.where === 'AUSTRIA')); assert.equal(at(P, 0, 'AUSTRIA').onMap, true);
    assert.equal(m.manpowerAvailable, reserve); assert.equal(at(P, 0, 'NOT ON MAP'), undefined); consistent(m);
});
