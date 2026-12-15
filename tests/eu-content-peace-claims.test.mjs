// Solo p.15 node 18 / §§2, 7.6, 10: real settlements, saved private Claims,
// finite numbered Bot shields and postwar Core/Unrest/Prestige accounting.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer, finishChoices, reachPeaceD, finishPeacePhase } from './eu-content-support.mjs';

function table(realms = ['austria', 'france', 'castile']) {
    const P = contentTable(realms);
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
    for (const m of Object.values(P.s.mats)) {
        for (const k of ['alliances', 'activeAllies', 'marriages', 'armies', 'units', 'occupied', 'claims', 'cores', 'rebels', 'rebelTowns', 'rebelUnits', 'casusBelli']) m[k] = [];
        for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.rebel; delete t.occupiedBy; }
        m.prestige = 0; m.emperor = false; m.hasPassed = true; m.hasTakenTurn = true; m.eventsTaken = 1;
        m.alliedManpower = 0; m.alliedUnits = 0; m.alliedStrength = {}; m.claimNos = {};
    }
    return P;
}
function bot(P, seat = 0, power = 5, spent = 0) {
    const m = P.s.mats[seat]; Object.assign(m, { bot: true, botPower: power, botSpent: spent, botLevel: 'Hard' });
    P.s.bots[seat] = { realm: m.id, level: 'Hard' }; return m;
}
function hold(P, seat, names, kind = 'towns') {
    for (const m of Object.values(P.s.mats)) for (const k of ['towns', 'vassals', 'occupied']) m[k] = m[k].filter(t => !names.includes(t.name));
    const rows = names.map(name => {
        const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
        return { name: p.name, area: p.area, size: p.size, unrest: false };
    });
    P.s.mats[seat][kind].push(...rows); return rows;
}
function area(P, seat, name, unrest = true) {
    const a = P.get('EUGeography').area(name, P.s); assert.ok(a, name);
    if (a.territory) { P.s.mats[seat].colonies.push({ area: a.name, type: 'small', unrest }); return P.s.mats[seat].colonies.slice(-1); }
    const rows = hold(P, seat, plain(a.provinces)); rows.forEach(t => { t.unrest = unrest; }); return rows;
}
function war(P, a = 'austria', b = 'france') { const w = { id: 'war-' + P.s.wars.length, attacker: a, defender: b }; P.s.wars.push(w); return w; }
function units(P, seat, count, where) {
    const m = P.s.mats[seat]; where ||= m.towns.find(t => t.capital)?.area || m.towns[0].area;
    m.armies = count ? [{ id: 'army-1', where, onMap: true, units: [{ type: 'infantry', count, mercenary: false }] }] : [];
    m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
}
function occupy(P, seat, names) {
    const m = P.s.mats[seat], S = P.get('EUSiege');
    for (const name of names) {
        const row = S.province(P.s, name); assert.ok(row, name);
        for (const other of Object.values(P.s.mats)) other.occupied = other.occupied.filter(t => t.name !== name);
        if (row.owner !== 'npr') for (const t of [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals]) if (t.name === name) t.occupiedBy = { seat, realm: m.id, size: row.size };
        m.occupied.push({ name, area: row.area, size: row.size, owner: row.owner, ...(row.npr ? { npr: row.npr } : {}) });
    }
}
function all(P, seat, id) { occupy(P, seat, P.get('EUSiege').realmProvinces(P.s, id).map(p => p.name)); }
function view(P, seat = 0) { return P.get('EUView').build(P.s, seat); }
function cmd(P, picks = []) { return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'resolve', targets: { pick: picks } }; }
function enter(P) { P.s.turn.phase = 'action'; P.s.turn.step = ''; success(P.run({ t: 'nextPhase' })); assert.equal(P.s.turn.phase, 'peace'); reachPeaceD(P); }
function settle(P, term = 'board', enemy = 'france', seat = 0) { return P.run({ t: 'peace', realm: enemy, term }, seat); }
function claim(P, seat, areas, numbers = null) {
    P.s.mats[seat].claims = areas.slice(); P.s.mats[seat].claimNos = numbers || Object.fromEntries(areas.map((a, i) => [a, i + 1]));
}
function lostByBot(P, names = ['Champagne', 'Orléans']) {
    const m = bot(P, 1); war(P); hold(P, 1, names); occupy(P, 0, names); units(P, 0, 4); units(P, 1, 1); return m;
}
function bilateral(P) {
    war(P); units(P, 0, 4); units(P, 1, 1);
    hold(P, 0, ['Tirol']); hold(P, 0, ['Sopron'], 'vassals'); hold(P, 1, ['Champagne', 'Orléans']);
    occupy(P, 0, ['Champagne', 'Orléans']); occupy(P, 1, ['Tirol', 'Sopron']);
}

// No War was concluded => no gratuitous reward for owning a claimed Area.
test('no Peace / no offer never runs the postwar Claim reward', () => {
    const P = table(), m = bot(P); area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']);
    success(P.run({ t: 'peaceStep' })); assert.equal(m.prestige, 0); assert.deepEqual(plain(m.claims), ['PORTUGAL']);
    const Q = table(), n = bot(Q); area(Q, 0, 'PORTUGAL'); claim(Q, 0, ['PORTUGAL']);
    war(Q, 'austria', 'denmark'); occupy(Q, 0, ['København']); units(Q, 0, 1); n.rebelUnits = [{ where: 'AUSTRIA', count: 1 }];
    success(Q.run({ t: 'peaceStep' })); assert.equal(Q.s.wars.length, 1); assert.equal(n.prestige, 0); assert.equal(n.botSpent, 0);
});

test('Automatic White removes one real Claim: two Unrest, two Prestige and one available Power for a Core; no Action turn', () => {
    const P = table(), m = bot(P), towns = area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']); war(P);
    const before = JSON.stringify(P.s); for (const seat of [-1, 0, 1, 2]) view(P, seat); assert.equal(JSON.stringify(P.s), before);
    const resources = plain({ rng: P.s.rng, monarch: m.monarch, power: m.botPower, ducats: m.ducats, turn: m.hasTakenTurn, passed: m.hasPassed });
    enter(P); assert.equal(P.s.wars.length, 0); assert.equal(m.prestige, 1, 'White -1 plus Claim +2');
    assert.deepEqual(plain(m.claims), []); assert.deepEqual(plain(m.claimNos), {}); assert.deepEqual(plain(m.cores), ['PORTUGAL']);
    assert.equal(m.botSpent, 1); assert.deepEqual(towns.filter(t => !t.unrest).map(t => t.name).sort(), ['Beira', 'Lisboa']);
    assert.deepEqual(plain({ rng: P.s.rng, monarch: m.monarch, power: m.botPower, ducats: m.ducats, turn: m.hasTakenTurn, passed: m.hasPassed }), resources);
    assert.ok(P.s.truces.some(t => t.a === 'austria' && t.b === 'france'));
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    success(P.run({ t: 'peaceStep' })); success(P.R.apply(saved.state, { t: 'peaceStep' }, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(m.prestige, 1); assert.equal(m.botSpent, 1);
});

test('the same automatic settlement processes both Bots but leaves an uninvolved Bot alone', () => {
    const P = table(), a = bot(P), b = bot(P, 1), c = bot(P, 2);
    area(P, 0, 'PORTUGAL'); area(P, 1, 'BOHEMIA'); area(P, 2, 'IRELAND');
    claim(P, 0, ['PORTUGAL']); claim(P, 1, ['BOHEMIA']); claim(P, 2, ['IRELAND']); war(P); enter(P);
    assert.equal(a.prestige, 1); assert.equal(b.prestige, 1); assert.equal(c.prestige, 0);
    assert.deepEqual(plain(a.cores), ['PORTUGAL']); assert.deepEqual(plain(b.cores), ['BOHEMIA']); assert.deepEqual(plain(c.claims), ['IRELAND']);
});

test('NPR Total annexation reaches node 18 after all transfers even with zero Unrest to remove', () => {
    const P = table(), m = bot(P); war(P, 'austria', 'portugal'); claim(P, 0, ['PORTUGAL']); all(P, 0, 'portugal');
    const tax = P.get('EUSiege').realmProvinces(P.s, 'portugal').reduce((n, p) => n + P.get('EUSiege').taxValue(p), 0);
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.wars.length, 0); assert.equal(m.prestige, tax + 2);
    assert.deepEqual(plain(m.cores), ['PORTUGAL']); assert.equal(m.botSpent, 1);
    assert.ok(m.towns.filter(t => t.area === 'PORTUGAL').every(t => !t.unrest));
    assert.equal(P.s.truces.some(t => t.a === 'portugal' || t.b === 'portugal'), false, 'no Truce with the vanished NPR');
});

test('a human enforces White on a Bot: returned lawful land qualifies on the nonacting side', () => {
    const P = table(), m = bot(P, 1); war(P); area(P, 1, 'PORTUGAL'); claim(P, 1, ['PORTUGAL']); all(P, 0, 'france');
    success(settle(P, 'white')); assert.equal(P.s.contentEvent, null); assert.equal(m.prestige, 1);
    assert.deepEqual(plain(m.cores), ['PORTUGAL']); assert.equal(m.botSpent, 1); assert.equal(P.s.wars.length, 0);
});

function whiteOffer() {
    const P = table(), m = bot(P); area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']); war(P);
    units(P, 0, 1); units(P, 1, 2); occupy(P, 0, ['Orléans']); occupy(P, 1, ['Wien', 'Tirol']); return P;
}
for (const accepted of [false, true]) test('Bot White ' + (accepted ? 'acceptance' : 'rejection') + ' is saved and cannot reward before the human consents', () => {
    const P = whiteOffer(), m = P.s.mats[0]; success(P.run({ t: 'peaceStep' }));
    assert.equal(P.s.contentEvent.source, 'peaceOffer'); assert.equal(P.s.contentEvent.offer.term, 'white');
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(m.prestige, 0); assert.equal(m.botSpent, 0);
    assert.deepEqual(plain(m.claims), ['PORTUGAL']); const loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded);
    const c = { ...cmd(P), reward: accepted ? 'yes' : 'no' }; delete c.targets;
    reject(P, c); reject(P, { t: 'nextPhase' }); success(P.run(c, 1)); success(P.R.apply(loaded.state, c, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state)); reject(P, c, 1);
    assert.equal(m.prestige, accepted ? 1 : 0); assert.equal(m.botSpent, accepted ? 1 : 0);
    assert.deepEqual(plain(m.cores), accepted ? ['PORTUGAL'] : []); assert.equal(P.s.wars.length, accepted ? 0 : 1);
});

test('human Surrender adds the node-18 reward once, not a second surrender bonus or lost-Town Claim', () => {
    const P = table(), m = bot(P); area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']); war(P); occupy(P, 0, ['Orléans']);
    const tax = P.get('EUSiege').taxValue(P.get('EUSiege').province(P.s, 'Orléans'));
    success(P.run({ t: 'surrender', realm: 'austria' }, 1)); success(P.run({ t: 'peaceStep' }));
    assert.equal(m.prestige, 2 + 2 * tax + 2); assert.equal(P.s.mats[1].prestige, -2 - 2 * tax);
    assert.deepEqual(plain(P.s.mats[1].claims), []); assert.equal(m.botSpent, 1); assert.equal(P.s.wars.length, 0);
});

test('both humans discard gained-area Claims first, then privately choose lost Town/Vassal Areas', () => {
    const P = table(); bilateral(P); claim(P, 0, ['LOIRE']); claim(P, 1, ['TIROL']);
    success(settle(P)); assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'yes'));
    assert.equal(P.s.mats[0].towns.find(t => t.name === 'Orléans').unrest, false);
    assert.equal(P.s.mats[1].towns.find(t => t.name === 'Tirol').unrest, false);
    assert.equal(P.s.contentEvent.question.task.step.op, 'peaceLostClaims'); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id).sort()), ['ROYAL HUNGARY', 'TIROL']);
    success(answer(P, 'resolve', { pick: ['ROYAL HUNGARY'] })); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id).sort()), ['LOIRE', 'SEINE']);
    success(answer(P, 'resolve', { pick: ['LOIRE', 'SEINE'] })); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.mats[0].claims), ['ROYAL HUNGARY']); assert.deepEqual(plain(P.s.mats[1].claims), ['LOIRE', 'SEINE']);
    assert.equal(P.s.mats[0].prestige, 0); assert.equal(P.s.mats[1].prestige, 0, 'human discarded Claims do not score Bot Prestige');
});

test('saved loss choices belong to each owner, allow declining, reject forged/stale/extra targets atomically, and block D4/Income', () => {
    const P = table(); bilateral(P); success(settle(P));
    success(answer(P, 'resolve', { pick: [] })); const q = P.s.contentEvent.question; assert.equal(q.seat, 1);
    const original = JSON.stringify(P.s); for (const s of [-1, 0, 1, 2]) view(P, s); assert.equal(JSON.stringify(P.s), original);
    assert.equal(view(P).eventResolution.decision, undefined); assert.equal(view(P, -1).eventResolution.decision, undefined);
    assert.deepEqual(plain(view(P, 1).eventResolution.decision.variants[0].choices[0].options).sort(), ['LOIRE', 'SEINE']);
    assert.equal(view(P, 1).eventResolution.decision.variants[0].label, 'Послевоенные претензии');
    assert.equal(view(P, 1).eventResolution.decision.variants[0].choices[0].label, 'Области: до 2');
    assert.match(P.get('EUContentUI').peace(view(P)), /Сначала завершите ожидающее решение/);
    reject(P, cmd(P, ['SEINE'])); reject(P, cmd(P, ['SEINE']), -1); reject(P, cmd(P, ['PORTUGAL']), 1);
    reject(P, cmd(P, ['SEINE', 'SEINE']), 1); reject(P, { ...cmd(P), reward: 'forged' }, 1);
    reject(P, { ...cmd(P), action: { t: 'coreToken', area: 'SEINE' } }, 1);
    reject(P, { ...cmd(P), targets: { pick: ['SEINE'], other: [] } }, 1);
    reject(P, { t: 'peaceStep' }); reject(P, { t: 'nextPhase' }); reject(P, { t: 'peacePass' }, 1);
    const c = cmd(P, ['SEINE']), loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded);
    success(P.run(c, 1)); success(P.R.apply(loaded.state, c, { seat: 1 })); assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state));
    reject(P, c, 1); assert.deepEqual(plain(P.s.mats[0].claims), []); assert.deepEqual(plain(P.s.mats[1].claims), ['SEINE']);
});

test('human Claim/Core/CB inventory caps optional loss Claims and is rechecked on a saved answer', () => {
    const P = table(); bilateral(P); claim(P, 0, ['PORTUGAL', 'IRELAND', 'SAXONY', 'BOHEMIA', 'NETHERLANDS']);
    P.s.mats[0].cores = ['LOMBARDY']; P.s.mats[0].casusBelli = ['denmark'];
    success(settle(P)); assert.equal(P.s.contentEvent.question.count, 1); reject(P, cmd(P, ['TIROL', 'ROYAL HUNGARY']));
    const c = cmd(P, ['TIROL']); P.s.mats[0].casusBelli.push('venice'); reject(P, c);
    P.s.mats[0].casusBelli.pop(); success(P.run(c)); finishChoices(P);
    assert.equal(P.s.mats[0].claims.length, 6); assert.equal(P.s.mats[0].cores.length, 1); assert.equal(P.s.mats[0].casusBelli.length, 1);
});

test('a Bot adds at most one lost-Town Claim, choosing total Area Tax before alphabetical order', () => {
    const P = table(), m = lostByBot(P); success(settle(P));
    assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(m.claims), ['SEINE']); assert.deepEqual(plain(m.claimNos), { SEINE: 1 });
    assert.equal(m.prestige, 0); assert.equal(m.botSpent, 0);
});
test('equal-tax lost Areas break ties alphabetically, and Vassal loss remains optional for humans', () => {
    const P = table(), m = lostByBot(P, ['Dresden', 'Porto']); success(settle(P));
    assert.deepEqual(plain(m.claims), ['PORTUGAL']);
});
for (const existing of ['claim', 'core']) test('an existing ' + existing + ' already counts as the lost-Area Claim, so no duplicate or wasted allowance', () => {
    const P = table(), m = lostByBot(P);
    if (existing === 'claim') claim(P, 1, ['SEINE'], { SEINE: 4 }); else m.cores = ['SEINE'];
    success(settle(P)); assert.ok(m.claims.includes('LOIRE')); assert.equal(m.claims.filter(a => a === 'SEINE').length, existing === 'claim' ? 1 : 0);
    if (existing === 'claim') assert.equal(m.claimNos.SEINE, 4);
});

test('six numbered Bot Claims recycle a non-Colonial Distant shield before a low-tax Main Map shield; Colonial Claims survive', () => {
    const P = table(), m = lostByBot(P); claim(P, 1, ['TIROL', 'IRELAND', 'PORTUGAL', 'SAXONY', 'MEXICO', 'NEW ENGLAND']);
    success(settle(P)); assert.equal(m.claims.length, 6); assert.equal(m.claims.includes('MEXICO'), false);
    assert.ok(m.claims.includes('NEW ENGLAND')); assert.ok(m.claims.includes('TIROL')); assert.equal(m.claimNos.SEINE, 5);
    assert.equal(m.claimNos.MEXICO, undefined); assert.deepEqual(Object.values(m.claimNos).sort(), [1, 2, 3, 4, 5, 6]);
});

test('Bot supply with only Colonial Claims cannot invent a seventh Claim or use a reserved Core token', () => {
    const P = table(), m = lostByBot(P), claims = ['NEW ENGLAND', 'CANADA', 'AMAZONAS', 'BAHIA', 'GUYANA', 'CALIFORNIA'];
    claim(P, 1, claims); success(settle(P)); assert.deepEqual(plain(m.claims), claims); assert.equal(m.claimNos.SEINE, undefined);
});

test('legacy missing/stale numbers are repaired without changing valid shields or inventing number 7', () => {
    const P = table(), m = lostByBot(P); claim(P, 1, ['PORTUGAL', 'IRELAND'], { IRELAND: 4, MEXICO: 7 });
    success(settle(P)); assert.deepEqual(plain(m.claimNos), { IRELAND: 4, PORTUGAL: 1, SEINE: 2 });
});
test('an already overfull legacy supply never acquires an extra postwar shield or silently discards unrelated Claims', () => {
    const P = table(), m = lostByBot(P), old = ['TIROL', 'IRELAND', 'PORTUGAL', 'SAXONY', 'MEXICO', 'NEW ENGLAND', 'BOHEMIA'];
    claim(P, 1, old); success(settle(P)); assert.deepEqual(plain(m.claims), old); assert.equal(m.claimNos.SEINE, undefined);
});

for (const problem of ['partial', 'vassal', 'rebel', 'occupied']) test('Own all Provinces is strict: no cleanup/Core for ' + problem + ' ownership', () => {
    const P = table(), m = bot(P), rows = area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']); war(P);
    const row = rows.find(t => t.name === 'Lisboa');
    if (problem === 'partial') hold(P, 2, ['Lisboa']);
    if (problem === 'vassal') hold(P, 0, ['Lisboa'], 'vassals');
    if (problem === 'rebel') row.rebel = true;
    if (problem === 'occupied') { war(P, 'austria', 'castile'); occupy(P, 2, ['Lisboa']); units(P, 2, 2); }
    enter(P); assert.deepEqual(plain(m.claims), ['PORTUGAL']); assert.equal(m.prestige, -1); assert.equal(m.botSpent, 0); assert.deepEqual(plain(m.cores), []);
});

for (const constraint of ['spent', 'two-cores']) test('Claim Unrest/Prestige still resolves when Core placement is blocked by ' + constraint, () => {
    const P = table(), m = bot(P, 0, 2, constraint === 'spent' ? 2 : 0); area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']);
    if (constraint === 'two-cores') m.cores = ['BOHEMIA', 'IRELAND']; const cores = plain(m.cores), spent = m.botSpent;
    war(P); enter(P); assert.deepEqual(plain(m.claims), []); assert.equal(m.prestige, 1);
    assert.deepEqual(plain(m.cores), cores); assert.equal(m.botSpent, spent); assert.equal(m.towns.filter(t => t.area === 'PORTUGAL' && t.unrest).length, 1);
});

test('with one Core slot/Power left, every Claim rewards but only the highest-tax eligible Area gets the Core', () => {
    const P = table(), m = bot(P, 0, 4, 3); area(P, 0, 'BOHEMIA'); area(P, 0, 'PORTUGAL'); area(P, 0, 'LOMBARDY', false);
    m.cores = ['LOMBARDY']; claim(P, 0, ['PORTUGAL', 'BOHEMIA']); war(P); enter(P);
    assert.deepEqual(plain(m.cores), ['LOMBARDY', 'BOHEMIA']); assert.equal(m.botSpent, 4); assert.equal(m.botPower, 4); assert.equal(m.prestige, 3);
    assert.deepEqual(plain(m.claims), []); assert.equal(m.towns.filter(t => t.area === 'PORTUGAL' && t.unrest).length, 1);
    assert.equal(m.towns.filter(t => t.area === 'BOHEMIA' && t.unrest).length, 2);
});

test('printed/current Core Provinces cannot buy a redundant Core, and skipping them preserves Power for the next eligible Area', () => {
    const P = table(), m = bot(P, 0, 1); area(P, 0, 'AUSTRIA'); area(P, 0, 'PORTUGAL');
    claim(P, 0, ['AUSTRIA', 'PORTUGAL']); war(P); enter(P);
    assert.equal(m.prestige, 3); assert.equal(m.botSpent, 1); assert.deepEqual(plain(m.cores), ['PORTUGAL']);
});

test('new Core displaces foreign Cores and DNPR flags, removes other Bots\' Claims/numbers, but preserves human Claims and unrelated flags', () => {
    const P = table(['austria', 'france', 'castile', 'england']), m = bot(P); bot(P, 1);
    area(P, 0, 'PORTUGAL'); claim(P, 0, ['PORTUGAL']); claim(P, 1, ['PORTUGAL'], { PORTUGAL: 6 }); claim(P, 2, ['PORTUGAL']);
    P.s.mats[3].cores = ['PORTUGAL']; P.s.dnprLand = { Lisboa: 'dnpr-pink', Beira: 'dnpr-pink', Porto: 'dnpr-pink', Dresden: 'dnpr-orange' };
    war(P); enter(P); assert.deepEqual(plain(m.cores), ['PORTUGAL']); assert.deepEqual(plain(P.s.mats[3].cores), []);
    assert.deepEqual(plain(P.s.mats[1].claims), []); assert.deepEqual(plain(P.s.mats[1].claimNos), {});
    assert.deepEqual(plain(P.s.mats[2].claims), ['PORTUGAL']); assert.deepEqual(plain(P.s.dnprLand), { Dresden: 'dnpr-orange' });
    assert.equal(P.s.mats[1].prestige, -1, 'a Claim removed by someone else\'s Core gives no reward');
});

test('a Bot losing Towns places its Claim before the winner\'s new Core removes it (footnote 5)', () => {
    const P = table(), a = bot(P), b = bot(P, 1); area(P, 1, 'PORTUGAL', false); claim(P, 0, ['PORTUGAL']);
    war(P); occupy(P, 0, ['Lisboa', 'Beira', 'Porto']); units(P, 0, 4); units(P, 1, 1);
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(a.cores), ['PORTUGAL']);
    assert.deepEqual(plain(b.claims), []); assert.deepEqual(plain(b.claimNos), {}); assert.equal(b.prestige, 0);
    const steps = P.s.log.findLast(l => l.kind === 'peace').data.steps;
    assert.equal(steps.find(x => x.op === 'peaceLostClaims').added[0].area, 'PORTUGAL');
    assert.deepEqual(plain(steps.find(x => x.op === 'botPeaceClaims' && x.realm === 'austria').cores[0].removedBotClaims), ['france']);
});

test('a saved human loss choice precedes Bot cleanup; reload and replay cannot duplicate Prestige/Power', () => {
    const P = table(), m = bot(P); area(P, 1, 'PORTUGAL', false); claim(P, 0, ['PORTUGAL']); war(P);
    occupy(P, 0, ['Lisboa', 'Beira', 'Porto']); units(P, 0, 4); units(P, 1, 1);
    // A Capital counter-occupation selects node 9, but is returned at node 14
    // BEFORE the node-15 exchange. Portugal can still become wholly Owned.
    occupy(P, 1, ['Wien']); success(P.run({ t: 'peaceStep' }));
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.s.contentEvent.question.task.step.op, 'peaceLostClaims');
    assert.ok(m.claims.includes('PORTUGAL')); assert.equal(m.botSpent, 0); assert.deepEqual(plain(m.cores), []);
    const prestige = m.prestige, loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded); const c = cmd(P, ['PORTUGAL']);
    success(P.run(c, 1)); success(P.R.apply(loaded.state, c, { seat: 1 })); assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state));
    assert.equal(m.prestige, prestige + 2); assert.equal(m.botSpent, 1); assert.deepEqual(plain(m.cores), ['PORTUGAL']);
    assert.ok(P.s.mats[1].claims.includes('PORTUGAL'), 'footnote removes only BOT Claims'); reject(P, c, 1);
});

test('postwar Unrest relief happens before D4: a now-calm Bot recalls only its miniature, retaining Units', () => {
    const P = table(), m = bot(P); const towns = area(P, 0, 'PORTUGAL'); towns.find(t => t.name === 'Porto').unrest = false;
    claim(P, 0, ['PORTUGAL']); war(P); units(P, 0, 3, 'PORTUGAL'); const available = m.manpowerAvailable;
    enter(P); if (m.armies[0].onMap !== false) success(P.run({ t: 'peaceStep' }));
    assert.equal(m.armies[0].where, 'NOT ON MAP'); assert.equal(m.armies[0].onMap, false); assert.equal(m.armies[0].units[0].count, 3);
    assert.equal(m.manpowerAvailable, available); assert.equal(m.botSpent, 1); assert.equal(m.prestige, 1);
});

test('Allied return decisions stay ahead of Bot rewards and cannot be overwritten by the postwar continuation', () => {
    const P = table(), m = bot(P, 1), a = P.s.mats[0]; area(P, 1, 'PORTUGAL'); claim(P, 1, ['PORTUGAL']);
    war(P, 'france', 'denmark'); war(P, 'austria', 'castile'); units(P, 0, 5); units(P, 1, 3); occupy(P, 2, ['Wien']); all(P, 1, 'denmark');
    a.alliances = ['denmark']; a.activeAllies = ['denmark']; a.alliedStrength = { denmark: 4 };
    a.alliedUnits = 3; a.alliedManpower = 0;
    a.armies[0].units.push({ type: 'cavalry', count: 2, allied: true });
    a.armies.push({ where: 'TIROL', units: [{ type: 'infantry', count: 1, allied: true }] }); a.units = a.armies.flatMap(x => x.units.map(u => ({ ...u, where: x.where })));
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits');
    assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(m.botSpent, 0); assert.ok(m.claims.includes('PORTUGAL')); const prestige = m.prestige;
    const q = P.s.contentEvent.question, picks = q.choices.flatMap(c => Array(c.limit).fill(c.id)).slice(0, q.count);
    const loaded = P.State.fromSave(P.State.toSave(P.s)); success(loaded); const c = cmd(P, picks);
    success(P.run(c)); success(P.R.apply(loaded.state, c, { seat: 0 })); assert.equal(JSON.stringify(P.s), JSON.stringify(loaded.state));
    assert.equal(P.s.contentEvent, null); assert.equal(m.botSpent, 1); assert.equal(m.prestige, prestige + 2);
    assert.deepEqual(plain(a.activeAllies), []); assert.equal(P.s.turn.phase, 'peace'); reachPeaceD(P); assert.equal(P.s.turn.step, 'D');
});


test('Main Map shield reuse is lowest total Tax, then furthest Capital distance, then Area name', () => {
    const P = table(), m = lostByBot(P);
    // From SEINE: VESTLANDET distance 3; CYRENAICA/TRIPOLITANIA distance 5.
    // All three have Tax 1; the other shields are Tax 3–4.
    claim(P, 1, ['TIROL', 'PORTUGAL', 'IRELAND', 'VESTLANDET', 'TRIPOLITANIA', 'CYRENAICA']);
    success(settle(P)); assert.equal(m.claims.length, 6); assert.equal(m.claims.includes('CYRENAICA'), false);
    assert.ok(m.claims.includes('VESTLANDET')); assert.ok(m.claims.includes('TRIPOLITANIA'));
    assert.equal(m.claimNos.SEINE, 6); assert.equal(m.claimNos.CYRENAICA, undefined);
});
for (const [distant, recycled] of [[['MEXICO', 'QUITO'], 'QUITO'], [['CUZCO', 'CHILE'], 'CHILE']]) {
    test('non-Colonial Distant shield ties also use distance/alphabetical: ' + recycled, () => {
        const P = table(), m = lostByBot(P); claim(P, 1, ['TIROL', 'IRELAND', 'PORTUGAL', 'NEW ENGLAND', ...distant]);
        success(settle(P)); assert.equal(m.claims.length, 6); assert.equal(m.claims.includes(recycled), false);
        assert.ok(m.claims.includes('NEW ENGLAND')); assert.equal(m.claimNos.SEINE, distant.indexOf(recycled) + 5);
    });
}

test('equal-Tax Core placement is alphabetical, and one placed Core is already a Claim without yielding recurring rewards', () => {
    const P = table(), m = bot(P, 0, 1); area(P, 0, 'PORTUGAL'); area(P, 0, 'IRELAND');
    claim(P, 0, ['PORTUGAL', 'IRELAND']); war(P); enter(P);
    assert.deepEqual(plain(m.cores), ['IRELAND']); assert.equal(m.prestige, 3); assert.equal(m.botSpent, 1);
    const Q = table(), b = bot(Q); area(Q, 0, 'PORTUGAL'); b.cores = ['PORTUGAL']; war(Q); enter(Q);
    assert.deepEqual(plain(b.cores), ['PORTUGAL']); assert.equal(b.prestige, -1); assert.equal(b.botSpent, 0);
    assert.equal(b.towns.filter(t => t.area === 'PORTUGAL' && t.unrest).length, 3, 'Core counting as a Claim does not make a removable physical shield');
});

test('Succession also settles the additional Bot whose NPR War ends on White terms', () => {
    const P = table(), m = bot(P, 2); area(P, 2, 'PORTUGAL'); claim(P, 2, ['PORTUGAL']);
    war(P, 'austria', 'denmark'); war(P, 'castile', 'denmark'); units(P, 0, 4); units(P, 2, 1);
    occupy(P, 0, ['København']); occupy(P, 2, ['Lund']); P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }];
    success(settle(P, 'succession', 'denmark')); assert.equal(m.prestige, -1); assert.equal(m.botSpent, 0);
    finishChoices(P); assert.equal(P.s.wars.length, 0); assert.equal(m.prestige, 1); assert.equal(m.botSpent, 1);
    assert.deepEqual(plain(m.cores), ['PORTUGAL']); assert.equal(m.occupied.length, 0);
});
