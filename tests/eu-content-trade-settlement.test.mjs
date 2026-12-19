// §12.5: secondary + linked primary, explicit rankings, Solo p.3/p.12.
// Printed cards and authoritative commands, with real holdings/connections.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';

function table(realms = ['austria', 'france', 'castile']) {
    const P = contentTable(realms), G = P.get('EUGeography');
    for (const [seat, mat] of Object.entries(P.s.mats)) {
        mat.emperor = false; mat.monarch = { adm: 3, dip: 3, mil: 3 };
        mat.influence = G.snapshot(P.s).areas.filter(a => !a.distant).map(a => ({ area: a.name, value: 1 }));
        mat.armies = []; mat.units = [];
        P.s.trade.merchants[seat] = [{ id: 'm' + seat, node: null }];
    }
    return P;
}
function claim(P, seat, name) {
    const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
    for (const m of Object.values(P.s.mats)) for (const key of ['towns', 'vassals']) m[key] = m[key].filter(t => t.name !== p.name);
    if (seat !== null) P.s.mats[seat].towns.push({ name: p.name, area: p.area, size: 'small' });
}
function merchant(P, seat, node) { P.s.trade.merchants[seat][0].node = node; }
function ship(P, seat, zone, count = 1, slots = count) {
    const m = P.s.mats[seat]; m.armies.push({ where: zone, units: [{ type: 'lightShip', count }] });
    m.units.push({ where: zone, type: 'lightShip', count });
    (P.s.protection[zone] ||= {})[seat] = slots;
}
function draw(P, id = 'T02-3', seat = 0) {
    P.s.tradeDeck = { draw: [id], discard: [], setAside: [] }; P.s.turn.seat = seat;
    success(P.run({ t: 'trade' }, seat));
}
function pay(P, node = 'genoa', card = 'T02-3', seat = 0, extra = {}) {
    return success(P.run({ t: 'tradePay', card, node, ...extra }, seat));
}
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function coins(P) { return Object.values(P.s.mats).map(m => m.ducats); }
function log(P) { return P.s.log.filter(l => l.kind === 'tradePay').at(-1)?.data; }
function linked(realms) {
    const P = table(realms);
    merchant(P, 0, 'Maghreb');
    P.s.trade.merchants[0].push({ id: 'm0b', node: 'Genoa' });
    merchant(P, 1, 'Maghreb'); merchant(P, 2, 'Maghreb');
    claim(P, 0, 'Tlemcen'); claim(P, 0, 'Timbuktu'); claim(P, 1, 'Tunis'); claim(P, 2, 'Gharb');
    return P;
}
function bordeaux() {
    const P = table();
    for (const name of ['Bordeaux', 'Bourbon', 'Navarra', 'Nantes']) claim(P, null, name);
    for (const [seat, key] of ['Bordeaux', 'Bourbon', 'Navarra'].entries()) {
        claim(P, seat, key); merchant(P, seat, 'Bordeaux'); ship(P, seat, ['BAY OF BISCAY', 'EASTERN ATLANTIC', 'CENTRAL ATLANTIC'][seat]);
    }
    return P;
}
function bot(P, seat = 0) {
    const m = P.s.mats[seat]; m.bot = true; m.botPower = 5; m.botSpent = 1;
    P.s.bots[seat] = { realm: m.id, level: 'normal' }; return m;
}

test('a primary containing a secondary is still primary: it counts Keys and does not activate its child', () => {
    const P = linked(), before = coins(P);
    // Actor has 5 Power, the others 3: select who receives the bottom row.
    draw(P); pay(P, 'maghreb');
    assert.equal(P.s.contentEvent.question.seat, 0);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['1', '2']);
    success(answer(P, '2'));
    assert.equal(log(P).primary, true); assert.deepEqual(coins(P).map((n, i) => n - before[i]), [8, 0, 5]);
    assert.deepEqual(plain(log(P).paid.map(r => [r.node, r.power])), [['maghreb', 5], ['maghreb', 3]]);
    assert.equal(P.s.trade.merchants[0][1].usedRound, undefined);
});

for (const winner of [1, 2]) test('secondary Genoa pays only the selector; tied linked Maghreb excludes that selector (' + winner + ')', () => {
    const P = linked(), before = coins(P); P.s.mats[1].hasPassed = true;
    draw(P); pay(P);
    assert.equal(P.s.contentEvent.source, 'trade'); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.match(P.s.contentEvent.question.task.step.label, /Maghreb/);
    assert.deepEqual(coins(P), before, 'no partial secondary payout before the linked ranking is decided');
    assert.equal(P.s.tradeDeck.discard.length, 0); assert.equal(P.s.turn.seat, 0);
    const Q = reload(P);
    for (const R of [P, Q]) success(answer(R, String(winner)));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [5, winner === 1 ? 8 : 5, winner === 2 ? 8 : 5]);
    assert.equal(log(P).paid.filter(r => r.seat === 0).length, 1);
    assert.equal(log(P).paid[0].power, 1, 'Keys never count in a secondary');
    assert.equal(log(P).ties[0].winner, winner); assert.equal(P.s.turn.seat, 2, 'passed player skipped');
    assert.equal(P.s.mats[1].hasPassed, true); assert.equal(P.s.mats[0].missionTrade.length, 1);
    assert.equal(P.s.tradeDeck.discard.length, 1); assert.equal(P.s.contentEvent, null);
});

for (const expanded of [[], ['genoa'], ['maghreb'], ['genoa', 'maghreb']]) test('each linked node reads its own expansion: ' + expanded.join(','), () => {
    const P = linked(), before = coins(P); P.s.trade.expanded = expanded; P.s.trade.pirates.maghreb = 1;
    draw(P); pay(P); success(answer(P, '2'));
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [expanded.includes('genoa') ? 6 : 5, 0, expanded.includes('maghreb') ? 6 : 5]);
    assert.equal(log(P).nodes[1].paid[0].row, 2, 'one Pirate shifts the primary, not the secondary');
});

test('a Pirate in the chosen secondary refuses atomically, without moving or activating the Merchant', () => {
    const P = linked(); P.s.trade.pirates.genoa = 1; draw(P);
    reject(P, { t: 'tradePay', card: 'T02-3', node: 'genoa' });
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.tradeDeck.discard.length, 0);
});

for (const rivalMerchant of [false, true]) test('secondary compares all rival Ship Power, even without a Merchant (' + rivalMerchant + ')', () => {
    const P = table(); ship(P, 1, 'GULF OF LION', 2); if (rivalMerchant) merchant(P, 1, 'Genoa');
    draw(P); const refusal = reject(P, { t: 'tradePay', card: 'T02-3', node: 'genoa' });
    assert.match(refusal.reason, /больше торгового могущества/);
    // Once the selector reaches the same Power it may collect the bottom row.
    ship(P, 0, 'WESTERN MEDITERRANEAN', rivalMerchant ? 2 : 1);
    const before = coins(P); pay(P); assert.deepEqual(coins(P).map((n, i) => n - before[i]), [5, 0, 0]);
    assert.equal(P.s.contentEvent, null);
});

test('linked primary pays only connected human Merchants and eligible Bots, with no Bot in the human rows', () => {
    const P = linked(['austria', 'france', 'castile', 'portugal']), b = bot(P, 3), before = coins(P);
    claim(P, 3, 'Sus'); // adjacent Town needed for Bot inland Maghreb
    P.s.mats[1].influence = []; P.s.mats[1].towns = [{ name: 'Paris', area: 'SEINE', size: 'large', capital: true }];
    P.s.mats[1].vassals = []; P.s.mats[1].armies = [];
    assert.equal(P.R.tradeEligible(P.s, P.s.mats[1], P.get('EUTrade').card('T02-3'), P.get('EUTrade').node(P.get('EUTrade').card('T02-3'), 'maghreb')), false);
    // The refusal names the link where France's chain breaks, not a generic "no connection".
    const why = P.R.tradeRefusal(P.s, P.s.mats[1], P.get('EUTrade').card('T02-3'), P.get('EUTrade').node(P.get('EUTrade').card('T02-3'), 'maghreb'));
    assert.match(why, /цепочка обрывается в (области|море) .+: нужен ваш/);
    assert.doesNotMatch(why, /Additional Requirements/);
    draw(P); pay(P);
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [5, 0, 8, 0]);
    assert.equal(b.botPower, 7); assert.equal(P.s.trade.merchants[3][0].node, 'Maghreb');
    assert.deepEqual(plain(log(P).botPaid), [{ seat: 3, node: 'maghreb', power: 2 }]);
});

for (const choice of [[2, 1], [1, 0], [0, 2]]) test('three equal Powers: arbitrary saved ordering, including choosing against yourself (' + choice + ')', () => {
    const P = bordeaux(), before = coins(P); draw(P, 'T13-2'); pay(P, 'bordeaux', 'T13-2');
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['0', '1', '2']);
    for (const seat of [1, 2, -1]) {
        assert.equal(P.View.build(P.s, seat).eventResolution.decision, undefined);
        assert.deepEqual(plain(P.View.build(P.s, seat).trade.pending), []);
    }
    const cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: String(choice[0]) };
    reject(P, cmd, 1); reject(P, { ...cmd, reward: '7' }); reject(P, { ...cmd, action: { t: 'tradePay' } });
    reject(P, { ...cmd, targets: { order: ['0', '1'] } });
    reject(P, { t: 'tradePay' }); reject(P, { t: 'endTurn' }); reject(P, { t: 'nextPhase' });
    success(P.run(cmd)); reject(P, cmd);
    assert.deepEqual(coins(P), before); assert.equal(P.s.contentEvent.question.choices.length, 2);
    const Q = reload(P), rng = P.s.rng;
    for (const R of [P, Q]) success(answer(R, String(choice[1])));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, rng);
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), before.map((_, i) => i === choice[0] ? 8 : i === choice[1] ? 5 : 0));
    assert.equal(P.s.log.filter(l => l.kind === 'tradePay').length, 1); assert.equal(P.s.tradeDeck.discard.length, 1);
    assert.equal(P.s.turn.seat, 1); assert.equal(P.s.contentEvent, null); reject(P, cmd);
});

test('equal income bands are not ties when actual Trade Powers differ; irrelevant zero-income ties do not prompt', () => {
    const P = table(), T = P.get('EUTrade'), card = T.card('T13-2');
    const ctx = { seats: [0, 1, 2], active: 0, primary: true, expanded: false, pirates: 0,
        piecesOf: seat => ({ hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => [2, 4, 2][seat] }) };
    const first = T.sheet(card, 'bordeaux', ctx);
    assert.deepEqual(plain(first.paid.map(r => r.seat)), [1]);
    assert.deepEqual(plain(first.tie.seats), [0, 2]); assert.equal(first.tie.row, 2);
    const done = T.sheet(card, 'bordeaux', { ...ctx, order: [2] });
    assert.deepEqual(plain(done.paid.map(r => r.seat)), [1, 2]); assert.equal(done.tie, null);
    const pirated = T.sheet(card, 'bordeaux', { ...ctx, pirates: 2 });
    assert.equal(pirated.tie, null); assert.equal(pirated.paid.length, 0);
});

test('trade move happens before Power: arriving protection Ship wins a row and save/load never moves it twice', () => {
    const P = table();
    ship(P, 0, 'CENTRAL MEDITERRANEAN', 1, 0); ship(P, 1, 'GULF OF LION', 1);
    merchant(P, 1, 'Genoa');
    merchant(P, 2, 'Maghreb'); // associated primary gets its own bottom-row payment
    draw(P); reject(P, { t: 'tradePay', card: 'T02-3', node: 'genoa' });
    const before = coins(P);
    pay(P, 'genoa', 'T02-3', 0, { ship: { from: 'CENTRAL MEDITERRANEAN', to: 'WESTERN MEDITERRANEAN' } });
    assert.equal(log(P).paid[0].power, 2); assert.deepEqual(coins(P).map((n, i) => n - before[i]), [5, 0, 5]);
    assert.equal(P.s.protection['WESTERN MEDITERRANEAN'][0], 1);
    assert.equal(P.s.mats[0].units.find(u => u.where === 'WESTERN MEDITERRANEAN').count, 1);
    assert.equal(JSON.stringify(reload(P).s), JSON.stringify(P.s));
});

test('Gold tie completes its ranking before either inflation choice; replay never repeats money, Gold or discard', () => {
    const P = table(), before = coins(P);
    // Two Power-2 recipients tie on the only available (bottom) Gold row.
    claim(P, 1, 'Rudohori'); merchant(P, 1, 'Wien'); merchant(P, 0, 'Wien');
    draw(P, 'T11-1'); pay(P, 'wien', 'T11-1');
    assert.equal(P.s.contentEvent.question.task.step.op, 'tradeResolve'); assert.deepEqual(coins(P), before);
    const Q = reload(P);
    for (const R of [P, Q]) {
        success(answer(R, '1'));
        assert.equal(R.s.contentEvent.question.task.step.op, 'tradeGold'); assert.equal(R.s.contentEvent.question.seat, 1);
        success(answer(R, 'interest'));
    }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [0, 10, 0]);
    assert.equal(P.s.mats[0].interest.length, 0); assert.equal(P.s.mats[1].interest.length, 1);
    assert.equal(log(P).gold.length, 1); assert.equal(log(P).gold[0].seat, 1);
});

test('112-1B: the passed recipient, not the Event actor, decides linked-primary ties; the parent resumes once', () => {
    const P = table(['austria', 'papal-states', 'france']), before = coins(P);
    merchant(P, 0, 'Maghreb'); merchant(P, 2, 'Maghreb'); claim(P, 0, 'Tunis'); claim(P, 2, 'Gharb');
    P.s.mats[1].hasPassed = true; P.s.mats[1].monarch.dip = 0;
    P.s.tradeDeck = { draw: ['T02-3'], discard: [], setAside: [] };
    beginEvent(P, '112-1', 'B'); success(answer(P, 'yes')); success(answer(P, 'T02-3:genoa'));
    assert.equal(P.s.contentEvent.id, '112-1'); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.turn.seat, 0); assert.equal(P.s.mats[0].monarch.dip, 3);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    assert.deepEqual(coins(P), before);
    const Q = reload(P);
    for (const R of [P, Q]) { success(answer(R, '2')); finishChoices(R); }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [5, 5, 8]);
    assert.equal(P.s.mats[1].monarch.dip, 0); assert.equal(P.s.mats[1].hasPassed, true);
    assert.equal(P.s.mats[0].monarch.dip, 4); assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.turn.seat, 2);
    assert.equal(P.s.tradeDeck.discard.length, 1); assert.equal(P.s.log.filter(l => l.kind === 'tradePay').length, 1);
});

test('24A-4: maritime-only and only-you-income also suppress the linked primary and passive Bot Power', () => {
    const P = linked(['austria', 'france', 'castile', 'portugal']), b = bot(P, 3), before = coins(P);
    claim(P, 3, 'Sus'); P.s.turn.age = 4; P.s.tradeDeck = { draw: ['T02-3'], discard: [], setAside: [] };
    beginEvent(P, '24A-4'); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.choices.some(c => c.id === 'T02-3:maghreb'), false);
    success(answer(P, 'T02-3:genoa'));
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [5, 0, 0, 0], 'before the printed Unrest and Rebel Dice after Trade');
    assert.equal(b.botPower, 5); finishChoices(P); assert.equal(P.s.trade.pirates.genoa, 1);
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.turn.seat, 1);
});

test('Naval: a human receives secondary Wien; another chooses its primary, each collects once and generates 2 Prestige', () => {
    const P = table(), b = bot(P), before = coins(P), prestige = b.prestige;
    merchant(P, 1, 'Wien'); merchant(P, 2, 'Black Sea');
    P.s.trade.merchants[1].push({ id: 'other1', node: 'Black Sea' });
    P.s.mats[1].hasPassed = true; P.s.tradeDeck = { draw: ['T05-1'], discard: [], setAside: [] };
    success(P.run({ t: 'botNaval', action: 'trade' })); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'wien')); const Q = reload(P);
    for (const R of [P, Q]) success(answer(R, 'black-sea'));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [0, 6, 6]);
    assert.equal(b.prestige, prestige + 4); assert.equal(b.botPower, 7); assert.equal(b.botSpent, 1);
    assert.equal(P.s.turn.seat, 0); assert.equal(P.s.mats[1].hasPassed, true);
    assert.deepEqual(plain(P.s.tradeDeck.discard), ['T05-1']);
});

test('Naval: a stronger rival who declines still forbids the weaker human secondary choice', () => {
    const P = table(), b = bot(P), before = coins(P), prestige = b.prestige;
    merchant(P, 1, 'Genoa'); merchant(P, 2, 'Genoa'); ship(P, 2, 'GULF OF LION', 2);
    P.s.tradeDeck = { draw: ['T02-3'], discard: [], setAside: [] };
    success(P.run({ t: 'botNaval', action: 'trade' }));
    assert.equal(P.s.contentEvent.question.seat, 2); success(answer(P, 'no'));
    assert.deepEqual(coins(P), before); assert.equal(b.prestige, prestige);
    assert.equal(P.s.contentEvent, null);
});

for (const secondary of [false, true]) test('Naval tied human rows use Bot Opponent choice, not lowest seat (' + secondary + ')', () => {
    const P = table(), b = bot(P), before = coins(P), prestige = b.prestige;
    const node = secondary ? 'Wien' : 'Black Sea', id = secondary ? 'wien' : 'black-sea';
    merchant(P, 1, node); merchant(P, 2, node);
    P.s.wars = [{ attacker: b.id, defender: P.s.mats[2].id }];
    P.s.tradeDeck = { draw: ['T05-1'], discard: [], setAside: [] };
    success(P.run({ t: 'botNaval', action: 'trade' })); success(answer(P, id));
    const Q = reload(P), rng = P.s.rng;
    for (const R of [P, Q]) success(answer(R, id));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, rng, 'one War opponent needs no die');
    assert.deepEqual(coins(P).map((n, i) => n - before[i]), [0, 0, 6]); assert.equal(b.prestige, prestige + 2);
    const result = P.s.log.filter(l => l.kind === 'bot').at(-1).data;
    assert.equal(result.ties[0].winner, 2); assert.equal(result.ties[0].atWar, true);
});

for (const branch of ['prestige', 'tax', 'random']) test('Bot tie die uses printed ' + branch + ' priority and deterministic saved RNG', () => {
    const P = table(); bot(P); P.s.mats[1].prestige = branch === 'prestige' ? 100 : 0; P.s.mats[2].prestige = 0;
    if (branch === 'tax') { P.s.mats[1].towns = []; P.s.mats[1].vassals = []; }
    let seed = 1;
    for (; seed < 1000; seed++) {
        const d = P.State.clone(P.s); d.rng = seed;
        const die = 1 + P.State.pick(d, 6);
        if ((die <= 3) === (branch !== 'tax')) break;
    }
    P.s.rng = seed; const Q = reload(P), choose = P.get('botTradeTie');
    const a = choose(P.s, 0, [1, 2]), b = choose(Q.s, 0, [1, 2]);
    assert.deepEqual(plain(a), plain(b)); assert.equal(P.s.rng, Q.s.rng);
    if (branch !== 'random') assert.equal(a.seat, branch === 'prestige' ? 1 : 2);
    else assert.ok([1, 2].includes(a.seat));
});

test('inland secondaries retain physical geography without borrowing another card\'s Key Power', () => {
    const P = table(), T = P.get('EUTrade'), card = T.card('T05-1'), B = P.get('EUBotNaval');
    assert.equal(T.isPrimary(card, 'wien'), false); assert.equal(T.parent(card, 'wien').id, 'black-sea');
    assert.equal(T.reachable(P.s, P.s.mats[0], 'wien').ok, true);
    assert.equal(B.adjacentTown(P.s, P.s.mats[0], T.node(card, 'wien')), true);
    merchant(P, 0, 'Wien');
    assert.equal(P.R.tradeSheet(P.s, card, 'wien', { active: 0 }).paid[0].power, 1);
    assert.equal(B.isDistant(T.node(card, 'china-japan')), true);
});

test('view exposes all three faces, selectable secondary nodes, linked previews, unresolved ties and no private state', () => {
    const P = linked(); P.s.tradeDeck = { draw: ['T05-1', 'T22-1', 'T02-3'], discard: [], setAside: [] };
    success(P.run({ t: 'trade' }));
    const before = JSON.stringify(P.s), v = P.View.build(P.s, 0);
    for (const seat of [1, -1, 2, 0]) P.View.build(P.s, seat);
    assert.equal(JSON.stringify(P.s), before); assert.equal(v.trade.pending.length, 3);
    const face = v.trade.pending.find(f => f.id === 'T02-3'), sheet = v.trade.sheets.find(s => s.card === face.id);
    assert.equal(face.nodes.find(n => n.id === 'maghreb').secondary, false);
    assert.equal(face.nodes.find(n => n.id === 'genoa').secondary, true);
    assert.equal(sheet.nodes.find(n => n.id === 'genoa').canChoose, true);
    assert.deepEqual(plain(sheet.nodes.find(n => n.id === 'genoa').linked.tie.seats), [1, 2]);
    assert.equal(sheet.nodes.find(n => n.id === 'maghreb').canChoose, true, 'ties do not disable choosing a node');
    assert.equal(P.View.build(P.s, 1).trade.pending.length, 0);
    pay(P);
    assert.equal(P.View.build(P.s, 0).trade.canDecline, false);
    assert.ok(P.View.build(P.s, 0).trade.sheets.every(s => s.nodes.every(n => !n.canChoose)));
});

test('an open reveal cannot be bypassed by ending the Turn or taking another action', () => {
    const P = table(); draw(P);
    for (const cmd of [{ t: 'endTurn' }, { t: 'nextPhase' }, { t: 'pass' }, { t: 'trade' }, { t: 'takeLoan' }]) reject(P, cmd);
    reject(P, { t: 'tradePay', card: 'T02-3', node: 'genoa' }, 1);
    pay(P); assert.equal(P.s.trade.seat, null); assert.equal(P.s.turn.seat, 1);
});

test('Bot tie processes disregard wars only against fully occupied Realms', () => {
    const P = table(); bot(P);
    for (let seed = 1; seed < 1000; seed++) {
        const snapshot = P.State.clone(P.s); snapshot.rng = seed;
        if (P.State.pick(snapshot, 6) < 3) { P.s.rng = seed; break; }
    }
    P.s.mats[2].prestige = 100; P.s.mats[1].prestige = 0;
    P.s.wars = [{ attacker: P.s.mats[0].id, defender: P.s.mats[1].id }];
    for (const t of [...P.s.mats[1].towns, ...P.s.mats[1].vassals]) t.occupiedBy = { realm: P.s.mats[0].id, seat: 0 };
    const choice = P.get('botTradeTie')(P.s, 0, [1, 2]);
    assert.equal(choice.atWar, false); assert.ok(choice.die >= 1 && choice.die <= 3); assert.equal(choice.seat, 2);
});

test('a node stays Main Map or Distant across all primary/secondary printings, independent of distant Key Provinces', () => {
    const P = table(), T = P.get('EUTrade'), B = P.get('EUBotNaval');
    const distant = ['n-america', 's-america', 'ivory-coast', 'indian-ocean', 'east-indies', 'china-japan'];
    for (const node of T.nodes()) assert.equal(B.isDistant(node), distant.includes(node.id), node.id);
});

test('private Trade reveals are absent from the entire foreign payload, including the shared journal', () => {
    const P = linked(), ids = ['T05-1', 'T22-1', 'T02-3'];
    P.s.tradeDeck = { draw: ids.slice(), discard: [], setAside: [] }; success(P.run({ t: 'trade' }));
    const before = JSON.stringify(P.s);
    for (const seat of [1, 2, -1]) {
        const view = P.View.build(P.s, seat), serialized = JSON.stringify(view);
        for (const id of ids) assert.equal(serialized.includes(id), false, seat + ': ' + id);
        const draw = view.log.find(e => e.kind === 'tradeDraw');
        assert.equal(draw.data.cards, undefined); assert.equal(draw.data.count, 3);
    }
    assert.deepEqual(plain(P.View.build(P.s, 0).log.find(e => e.kind === 'tradeDraw').data.cards).sort(), ids.slice().sort());
    assert.equal(JSON.stringify(P.s), before, 'redaction does not edit the authoritative journal');
});
