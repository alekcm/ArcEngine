// §12.1 Gold and Inflation: recipient-owned, mandatory, saved, and exactly once.
// Real Gold cards; no mocks of trade eligibility, income, Base Tax or payments.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';

function table(realms = ['austria', 'france', 'castile']) {
    const P = contentTable(realms);
    for (const [seat, mat] of Object.entries(P.s.mats)) {
        mat.emperor = false; mat.monarch = { adm: 3, dip: 3, mil: 3 };
        // A rich but explicit land connection, so passive participants qualify
        // through the real map instead of a stubbed reachable() predicate.
        mat.influence = P.get('EUGeography').snapshot(P.s).areas.filter(a => !a.distant).map(a => ({ area: a.name, value: 1 }));
        P.s.trade.merchants[seat] = [{ id: 'm' + seat, node: +seat === 0 ? 'Wien' : null }];
    }
    P.s.tradeDeck = { draw: ['T13-1', 'T08-1', 'T11-1'], discard: [], setAside: [] };
    return P;
}
function claim(P, seat, name, size = 'small') {
    const province = P.get('EUGeography').province(name, P.s);
    assert.ok(province, name);
    for (const mat of Object.values(P.s.mats)) for (const key of ['towns', 'vassals']) mat[key] = mat[key].filter(t => t.name !== province.name);
    P.s.mats[seat].towns.push({ name: province.name, area: province.area, size });
}
function passive(P, seat = 1) {
    claim(P, seat, 'Pest'); P.s.trade.merchants[seat][0].node = 'Wien';
}
function gold(P, seat = 0, extra = {}) {
    P.s.turn.seat = seat;
    success(P.run({ t: 'trade' }, seat));
    return success(P.run({ t: 'tradePay', card: 'T11-1', node: 'wien', ...extra }, seat));
}
function reload(P) {
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    return { ...P, s: save.state, run: (cmd, seat = 0) => P.R.apply(save.state, cmd, { seat }) };
}
function logs(P, kind) { return P.s.log.filter(l => l.kind === kind).map(l => l.data); }
function baseTax(P, tax) {
    const G = P.get('EUGeography'), keys = new Set(['Pest', 'Pozsony', 'Rudohori']);
    const candidates = Object.values(G.snapshot(P.s).provinces).filter(p => !keys.has(p.name) && !['Wien', 'Tirol'].includes(p.name) && !G.area(p.area, P.s)?.distant);
    P.s.mats[0].towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large', capital: true }, { name: 'Tirol', area: 'TIROL', size: 'small' }];
    P.s.mats[0].vassals = []; P.s.mats[0].colonies = [];
    for (const province of candidates.slice(0, tax - 3)) claim(P, 0, province.name);
    assert.equal(P.get('EUBudget').taxIncome(P.s.mats[0]).ducats, tax);
}

for (const payment of ['adm', 'interest']) test('T11-1: the active recipient chooses ' + payment + ' even when both are affordable', () => {
    const P = table(), m = P.s.mats[0], coins = m.ducats;
    gold(P);
    assert.equal(P.s.contentEvent.source, 'trade');
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['adm', 'interest']);
    assert.equal(m.ducats, coins + 10); assert.equal(m.monarch.adm, 3); assert.equal(m.monarch.dip, 2);
    assert.equal(P.s.turn.seat, 0); assert.equal(P.s.tradeDeck.discard.length, 0); assert.equal(P.s.trade.cards.length, 3);
    for (const seat of [1, 2, -1]) assert.equal(P.View.build(P.s, seat).eventResolution.decision, undefined);
    assert.equal(P.View.build(P.s, 1).trade.pending.length, 0, 'the original reveal stays private');
    reject(P, { t: 'tradePay', card: 'T11-1', node: 'wien' }); reject(P, { t: 'endTurn' }); reject(P, { t: 'nextPhase' });
    success(answer(P, payment));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.turn.seat, 1); assert.equal(P.s.trade.seat, null);
    assert.equal(m.ducats, coins + 10); assert.equal(m.monarch.adm, payment === 'adm' ? 2 : 3);
    assert.equal(m.interest.length, payment === 'interest' ? 1 : 0); assert.equal(m.eventsTaken, 0);
    assert.equal(P.s.tradeDeck.discard.length, 3); assert.equal(m.missionTrade.length, 1);
    assert.equal(logs(P, 'tradeGold').length, 1); assert.equal(logs(P, 'tradePay').length, 1);
    assert.equal(logs(P, 'tradePay')[0].gold[0].payment, payment);
});

test('without ADM only Interest is legal; wrong, forged, foreign and stale answers are atomic', () => {
    // Without ADM the payment has exactly one legal answer, so it resolved
    // itself (§16.3) — no form was ever left to answer wrong.
    const A = table(); A.s.mats[0].monarch.adm = 0; gold(A);
    assert.equal(A.s.contentEvent, null);
    assert.equal(A.s.mats[0].monarch.adm, 0); assert.equal(A.s.mats[0].interest.length, 1);
    // With ADM the decision is real, and the wrong, forged, foreign and stale
    // answers stay atomic there.
    const P = table(); gold(P);
    const p = P.s.contentEvent, q = p.question;
    assert.ok(q.choices.some(c => c.id === 'interest'));
    const cmd = { t: 'answerEvent', event: p.id, decision: q.token, reward: 'interest' };
    reject(P, { ...cmd, reward: 'no' }); reject(P, cmd, 1);
    reject(P, { ...cmd, targets: { tax: [100] } }); reject(P, { ...cmd, action: { t: 'takeLoan' } });
    const Q = reload(P), rng = P.s.rng;
    for (const R of [P, Q]) success(R.run(cmd));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, rng);
    assert.equal(P.s.mats[0].monarch.adm, 3); assert.equal(P.s.mats[0].interest.length, 1); reject(P, cmd);
});

for (const tax of [19, 20, 21]) test('strict Gold threshold uses Base Tax, not Authority or Treasury (' + tax + ' tax, 10 income)', () => {
    const P = table(); baseTax(P, tax);
    P.s.mats[0].emperor = true; P.s.mats[0].imperialAuthority = 6; P.s.mats[0].ducats = 100;
    gold(P);
    if (tax < 20) {
        assert.equal(P.s.contentEvent.question.task.step.tax, tax);
        success(answer(P, 'interest')); assert.equal(P.s.mats[0].interest.length, 1);
    } else {
        assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[0].interest.length, 0);
        assert.equal(logs(P, 'tradePay')[0].gold, null);
    }
    assert.equal(P.s.mats[0].monarch.adm, 3); assert.equal(P.s.mats[0].ducats, 110);
});

test('only the passive recipient exceeds the threshold: their private decision works after Pass', () => {
    const P = table(); baseTax(P, 20); passive(P); P.s.mats[1].hasPassed = true;
    const before = P.s.mats[1].ducats; gold(P);
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.s.turn.seat, 0);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    assert.equal(P.s.mats[1].ducats, before + 16);
    success(answer(P, 'adm'));
    assert.equal(P.s.mats[1].monarch.adm, 2); assert.equal(P.s.mats[1].hasPassed, true);
    assert.equal(P.s.mats[0].monarch.adm, 3); assert.equal(P.s.turn.seat, 2);
    assert.deepEqual(plain(logs(P, 'tradePay')[0].gold.map(r => r.seat)), [1]);
});

test('all paid recipients answer clockwise from the trader; a save between answers resumes without a second payout', () => {
    const P = table(); passive(P); P.s.mats[0].hasPassed = true; P.s.turn.seating = [0, 2, 1];
    const coins = Object.values(P.s.mats).map(m => m.ducats); gold(P, 1);
    assert.equal(P.s.contentEvent.question.seat, 1);
    const first = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'adm' };
    success(P.run(first, 1)); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(P.s.turn.seat, 1); reject(P, first, 1);
    const Q = reload(P), rng = P.s.rng;
    for (const R of [P, Q]) success(answer(R, 'interest'));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, rng);
    assert.equal(P.s.mats[0].ducats, coins[0] + 10); assert.equal(P.s.mats[1].ducats, coins[1] + 16);
    assert.equal(P.s.mats[2].ducats, coins[2]); assert.equal(P.s.turn.seat, 2);
    assert.equal(P.s.mats[0].hasPassed, true);
    assert.deepEqual(plain(logs(P, 'tradePay')[0].gold.map(r => [r.seat, r.payment])), [[1, 'adm'], [0, 'interest']]);
});

test('Gold Interest can exceed five without granting Loan money or causing immediate Bankruptcy, and can be repaid normally', () => {
    const P = table(), m = P.s.mats[0]; m.interest = Array.from({ length: 5 }, () => ({ from: 1 }));
    const before = { coins: m.ducats, stability: m.stability, prestige: m.prestige };
    gold(P); success(answer(P, 'interest'));
    assert.equal(m.interest.length, 6); assert.equal(m.interest.at(-1).reason, 'gold');
    assert.equal(m.ducats, before.coins + 10); assert.equal(m.stability, before.stability); assert.equal(m.prestige, before.prestige);
    reject(P, { t: 'takeLoan' }); success(P.run({ t: 'repayLoan' }));
    assert.equal(m.interest.length, 5); assert.equal(m.ducats, before.coins + 10 - 6);
});

test('no income after Pirates means no inflation; revealing an unused Gold card or declining is not Gold income', () => {
    for (const mode of ['pirate', 'other', 'decline']) {
        const P = table(); if (mode === 'pirate') P.s.trade.pirates.wien = 1;
        success(P.run({ t: 'trade' }));
        success(P.run(mode === 'decline' ? { t: 'tradePay' } : { t: 'tradePay', card: mode === 'other' ? 'T13-1' : 'T11-1', node: 'wien' }));
        assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[0].monarch.adm, 3);
        assert.equal(P.s.mats[0].interest.length, 0); assert.equal(logs(P, 'tradeGold').length, 0);
    }
});

test('a refused Trade Ship plan cannot keep the Gold payout or create an inflation decision', () => {
    const P = table(); success(P.run({ t: 'trade' }));
    reject(P, { t: 'tradePay', card: 'T11-1', node: 'wien', ship: { from: 'NORTH SEA', to: 'BALTIC SEA' } });
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.tradeDeck.discard.length, 0);
});

for (const take of [false, true]) test('Bot Naval Gold: optional human income, then mandatory inflation, without repaying Bot Power/Prestige (' + take + ')', () => {
    const P = table(), bot = P.s.mats[0], human = P.s.mats[1]; passive(P);
    bot.bot = true; bot.botPower = 5; bot.botSpent = 1; P.s.bots[0] = { realm: bot.id, level: 'normal' };
    human.hasPassed = true; P.s.tradeDeck = { draw: ['T11-1'], discard: [], setAside: [] };
    const before = { coins: human.ducats, botCoins: bot.ducats, prestige: bot.prestige };
    success(P.run({ t: 'botNaval', action: 'trade' }));
    assert.equal(bot.botPower, 7); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, take ? 'wien' : 'no'));
    if (take) {
        assert.equal(P.s.contentEvent.source, 'botTrade'); assert.equal(P.s.contentEvent.question.task.step.op, 'tradeGold');
        assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
        assert.equal(P.View.build(P.s, 1).bots.canStep, false); reject(P, { t: 'botTurn' });
        assert.equal(human.ducats, before.coins + 16); assert.equal(bot.prestige, before.prestige);
        const Q = reload(P);
        for (const R of [P, Q]) success(answer(R, 'interest'));
        assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    }
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.turn.seat, 0, 'Naval must continue at its next chart node');
    assert.equal(bot.botPower, 7); assert.equal(bot.botSpent, 1); assert.equal(bot.interest.length, 0);
    assert.equal(bot.ducats, before.botCoins); assert.equal(bot.prestige, before.prestige + (take ? 2 : 0));
    assert.equal(human.ducats, before.coins + (take ? 16 : 0)); assert.equal(human.interest.length, take ? 1 : 0);
    assert.equal(human.monarch.adm, 3); assert.equal(human.hasPassed, true);
    assert.deepEqual(plain(P.s.tradeDeck.discard), ['T11-1']);
});

test('112-1B: a passed Papal States takes a free Trade inside another player\'s Event; Gold finishes before the remaining +1 DIP', () => {
    const P = table(['austria', 'papal-states', 'france']), actor = P.s.mats[0], pope = P.s.mats[1]; passive(P);
    pope.hasPassed = true; pope.monarch.dip = 0; const coins = [actor.ducats, pope.ducats];
    beginEvent(P, '112-1', 'B'); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'yes')); assert.equal(pope.monarch.dip, 0, 'the granted Trade waives its DIP cost');
    success(answer(P, 'T11-1:wien'));
    assert.equal(P.s.contentEvent.id, '112-1'); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.contentEvent.question.task.step.op, 'tradeGold'); assert.equal(P.s.turn.seat, 0);
    assert.equal(actor.monarch.dip, 3, 'the instruction after Trade is still suspended');
    assert.equal(pope.hasPassed, true); assert.equal(P.s.tradeDeck.discard.length, 0);
    const Q = reload(P);
    for (const R of [P, Q]) {
        success(answer(R, 'interest')); assert.equal(R.s.contentEvent.question.seat, 0);
        success(answer(R, 'adm')); finishChoices(R);
    }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.turn.seat, 2); assert.equal(actor.eventsTaken, 1);
    assert.equal(actor.monarch.dip, 4); assert.equal(pope.monarch.dip, 0); assert.equal(pope.hasPassed, true);
    assert.equal(actor.ducats, coins[0] + 10); assert.equal(pope.ducats, coins[1] + 16);
    assert.equal(logs(P, 'tradePay').length, 1); assert.equal(P.s.tradeDeck.discard.length, 3);
    assert.equal(P.s.log.filter(l => l.kind === 'event' && l.data.event === '112-1').length, 1);
});

test('a Gold obligation is per recipient per Trade, not per paid row; Bot Power never creates one', () => {
    const P = table(); P.s.mats[2].bot = true;
    const steps = P.get('tradeGoldSteps')(P.s, P.get('EUTrade').card('T11-1'),
        [{ seat: 0, ducats: 3 }, { seat: 0, ducats: 3 }, { seat: 1, ducats: 0 }, { seat: 2, ducats: 20 }], 0, 42);
    assert.equal(steps.length, 1); assert.equal(steps[0].who, 'austria');
    assert.equal(steps[0].steps[0].ducats, 6); assert.equal(steps[0].steps[0].tax, 9);
});

function ocean() {
    const P = table(['castile', 'portugal', 'france']);
    const zones = ['BAY OF BISCAY', 'CENTRAL ATLANTIC', 'SOUTHEASTERN ATLANTIC', 'EAST AFRICAN COAST', 'INDIAN OCEAN'];
    for (const [seat, m] of Object.entries(P.s.mats)) {
        m.influence = [];
        m.armies = zones.filter(where => +seat === 0 || where !== 'INDIAN OCEAN').map(where => ({ where, units: [{ type: 'lightShip', count: +seat === 0 && where === 'INDIAN OCEAN' ? 2 : 1 }] }));
        m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
        P.s.trade.merchants[seat][0].node = 'Indian Ocn.';
    }
    for (const [seat, name] of [[0, 'Mutapa'], [1, 'Kilwa'], [2, 'Yemen']]) claim(P, seat, name);
    P.s.protection = { 'EAST AFRICAN COAST': { 0: 1, 1: 1 }, 'INDIAN OCEAN': { 0: 2 } };
    for (const m of Object.values(P.s.mats)) assert.equal(P.get('EUTrade').reachable(P.s, m, 'indian-ocean').ok, true);
    return P;
}

for (const id of ['T11-2', 'T11-3']) test(id + ': Gold freezes the paid rows after Trade step 3; a moved Ship is not moved again after save/load', () => {
    const P = ocean(); P.s.tradeDeck = { draw: [id], discard: [], setAside: [] };
    P.s.mats[0].armies.find(a => a.where === 'EAST AFRICAN COAST').units[0].count = 2;
    P.s.mats[0].units.find(u => u.where === 'EAST AFRICAN COAST').count = 2;
    P.s.trade.expanded = ['indian-ocean'];
    const coins = Object.values(P.s.mats).map(m => m.ducats);
    success(P.run({ t: 'trade' }));
    success(P.run({ t: 'tradePay', card: id, node: 'indian-ocean', ship: { from: 'EAST AFRICAN COAST', to: 'INDIAN OCEAN', slots: false } }));
    const armies = plain(P.s.mats[0].armies);
    assert.equal(P.s.mats[0].units.find(u => u.where === 'INDIAN OCEAN').count, 3);
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'interest'));
    assert.equal(P.s.contentEvent.question.seat, 1); const Q = reload(P);
    for (const R of [P, Q]) {
        success(answer(R, 'adm')); assert.equal(R.s.contentEvent.question.seat, 2);
        assert.equal(R.s.turn.seat, 0); assert.deepEqual(plain(R.s.mats[0].armies), armies);
        success(answer(R, 'interest'));
    }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(plain(Object.values(P.s.mats).map((m, i) => m.ducats - coins[i])), [22, 16, 10]);
    assert.deepEqual(plain(logs(P, 'tradePay')[0].gold.map(r => r.seat)), [0, 1, 2]);
    assert.equal(P.s.mats[0].units.find(u => u.where === 'EAST AFRICAN COAST').count, 1);
    assert.equal(P.s.mats[0].units.find(u => u.where === 'INDIAN OCEAN').count, 3);
    assert.deepEqual(plain(P.s.tradeDeck.discard), [id]); assert.equal(P.s.turn.seat, 1);
});

test('24A-4 Corsairs: only the actor receives Gold income; the Pirate and following Event effects wait for inflation', () => {
    const P = ocean(); P.s.turn.age = 4; P.s.tradeDeck = { draw: ['T11-2'], discard: [], setAside: [] };
    const coins = Object.values(P.s.mats).map(m => m.ducats);
    beginEvent(P, '24A-4'); success(answer(P, 'yes')); success(answer(P, 'T11-2:indian-ocean'));
    assert.equal(P.s.contentEvent.id, '24A-4'); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(P.s.contentEvent.question.task.step.op, 'tradeGold');
    assert.deepEqual(plain(Object.values(P.s.mats).map((m, i) => m.ducats - coins[i])), [22, 0, 0]);
    assert.equal(P.s.trade.pirates['indian-ocean'] || 0, 0);
    success(answer(P, 'adm')); finishChoices(P);
    assert.equal(P.s.trade.pirates['indian-ocean'], 1);
    assert.deepEqual(plain(logs(P, 'tradePay')[0].gold.map(r => r.seat)), [0]);
    assert.equal(P.s.mats[1].monarch.adm, 3); assert.equal(P.s.mats[2].monarch.adm, 3);
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.turn.seat, 1);
});

test('Bot Naval settles multiple human Gold recipients once across a save between their inflation decisions', () => {
    const P = table(['austria', 'france', 'papal-states']), bot = P.s.mats[0]; passive(P);
    claim(P, 2, 'Rudohori'); P.s.trade.merchants[2][0].node = 'Wien';
    bot.bot = true; bot.botPower = 5; bot.botSpent = 0;
    P.s.mats[1].hasPassed = true; P.s.mats[2].hasPassed = true;
    P.s.tradeDeck = { draw: ['T11-1'], discard: [], setAside: [] };
    const coins = Object.values(P.s.mats).map(m => m.ducats), prestige = bot.prestige;
    success(P.run({ t: 'botNaval', action: 'trade' }));
    success(answer(P, 'wien')); success(answer(P, 'wien'));
    assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'adm'));
    assert.equal(P.s.contentEvent.question.seat, 2); const Q = reload(P);
    for (const R of [P, Q]) success(answer(R, 'interest'));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(plain(Object.values(P.s.mats).map((m, i) => m.ducats - coins[i])), [0, 16, 10]);
    assert.equal(bot.prestige, prestige + 4); assert.equal(bot.botPower, 7); assert.equal(P.s.turn.seat, 0);
    assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.tradeDeck.discard), ['T11-1']);
    assert.equal(logs(P, 'bot').filter(l => l.action === 'NavalTrade').length, 1);
});
