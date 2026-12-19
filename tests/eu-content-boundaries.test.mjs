// Printed late-game boundaries. These assertions are independent of the
// executable program inventory and cover both sides of every stated threshold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, startScenario, beginEvent, answer, finishChoices, success, reject, plain } from './eu-content-support.mjs';

function own(P, names, seat = 0, vassal = false) {
    for (const name of names) {
        const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
        for (const m of Object.values(P.s.mats)) { m.towns = m.towns.filter(t => t.name !== p.name); m.vassals = m.vassals.filter(t => t.name !== p.name); }
        const token = { name: p.name, area: p.area, size: p.size, unrest: false };
        for (let i = 0; i < (vassal && p.size === 'large' ? 2 : 1); i++) (vassal ? P.s.mats[seat].vassals : P.s.mats[seat].towns).push({ ...token });
    }
}
function occupy(P, name, seat = 0) {
    const p = P.get('EUSiege').province(P.s, name); assert.ok(p, name);
    const m = P.s.mats[seat]; m.occupied ||= [];
    m.occupied.push({ name: p.name, owner: p.owner, npr: p.npr, size: p.size });
    if (p.owner !== 'npr') P.s.mats[p.seat].towns.find(t => t.name === p.name).occupiedBy = { seat, realm: m.id, size: p.size };
}
function tax(P, seat, n) {
    const m = P.s.mats[seat]; assert.ok(m.towns.length >= n);
    m.towns = m.towns.slice(0, n).map(t => ({ ...t, size: 'small' })); m.vassals = []; m.colonies = [];
}
function reload(P) {
    const parsed = P.State.fromSave(P.State.toSave(P.s)); assert.equal(parsed.ok, true, parsed.why);
    return { ...P, s: parsed.state, run: (cmd, seat = 0) => P.R.apply(parsed.state, cmd, { seat }) };
}

// §15.2 is also used by Event target selectors, not just by Mission prose.
test('NPR State Religion follows a changed Capital; Diverse Faiths and the Pope are explicit exceptions', () => {
    const P = contentTable(['castile', 'france']), faith = P.get('missionRealmFaith');
    assert.equal(faith(P.s, 'saxony'), 'catholic');
    P.R.setFaith(P.s, 'SAXONY', 'protestant'); assert.equal(faith(P.s, 'saxony'), 'protestant');
    P.R.setFaith(P.s, 'SAXONY', 'diverse'); assert.equal(faith(P.s, 'saxony'), 'catholic');
    P.R.setFaith(P.s, 'CENTRAL ITALY', 'protestant'); assert.equal(faith(P.s, 'papal-states'), 'catholic');
    P.R.setFaith(P.s, 'SEINE', 'protestant'); assert.equal(faith(P.s, 'france'), 'catholic', 'a PR keeps its separate State Religion');
});

test('GENERIC-r04c08: two NPR HRE Allies count; a Not HRE Capital fails rather than becoming unknown', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0], id = 'GENERIC-r04c08';
    own(P, ['Kleve', 'Köln', 'Trier', 'Frankfurt', 'Mainz', 'Pfalz', 'Lorraine', 'Münster', 'München', 'Landshut', 'Regensburg', 'Augsburg']);
    m.alliances = ['saxony', 'bohemia']; assert.equal(P.R.missionMet(P.s, m, id), true);
    P.s.hreLeft.SAXONY = true; assert.equal(P.R.missionMet(P.s, m, id), false);
    delete P.s.hreLeft.SAXONY; m.alliances = ['saxony']; assert.equal(P.R.missionMet(P.s, m, id), false);
});

test('KALMAR-UNION-r01c08: converted NPR Allies satisfy the Protestant HRE condition; State and Area faith stay distinct for PRs', () => {
    const P = contentTable(['denmark', 'france']), m = P.s.mats[0], id = 'KALMAR-UNION-r01c08';
    own(P, ['Berlin', 'Potsdam', 'Altmark', 'Nürnberg']);
    m.religion = 'protestant'; m.alliances = ['saxony', 'bohemia'];
    P.R.setFaith(P.s, 'SAXONY', 'protestant'); P.R.setFaith(P.s, 'BOHEMIA', 'protestant');
    assert.equal(P.R.missionMet(P.s, m, id), true);
    P.R.setFaith(P.s, 'BOHEMIA', 'catholic'); assert.equal(P.R.missionMet(P.s, m, id), false);
    m.alliances = ['saxony', 'france']; P.R.setFaith(P.s, 'SEINE', 'protestant');
    assert.equal(P.R.missionMet(P.s, m, id), false, 'France is neither a Protestant PR nor an HRE member');
});

test('GENERIC-r03c03: same faith means four matching tokens, and the three-opposing-Towns boundary is executable', () => {
    const P = contentTable(['austria', 'france']), m = P.s.mats[0], id = 'GENERIC-r03c03'; m.religion = 'counter-reformed';
    m.towns = m.towns.filter(t => t.area !== 'RHINELAND'); P.s.mats[1].towns = [];
    for (const a of ['WESTPHALIA', 'RHINELAND', 'SAXONY', 'BRANDENBURG']) P.R.setFaith(P.s, a, 'counter-reformed');
    assert.equal(P.R.missionMet(P.s, m, id), true);
    P.R.setFaith(P.s, 'SAXONY', 'catholic'); assert.equal(P.R.missionMet(P.s, m, id), false, 'not unknown or the entire Catholic family');
    P.R.setFaith(P.s, 'SAXONY', 'counter-reformed'); own(P, ['Köln', 'Trier', 'Frankfurt'], 1);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    own(P, ['Mainz'], 1); assert.equal(P.R.missionMet(P.s, m, id), false);
    P.s.mats[1].religion = 'counter-reformed'; assert.equal(P.R.missionMet(P.s, m, id), true);
});

test('Realm selectors apply negative State Religion/HRE membership to the Realm, not each of its Areas', () => {
    const P = contentTable(['castile', 'austria', 'france']);
    P.s.contentEvent = { id: '211-1', actor: 0, memory: { root: {} } };
    P.s.mats[1].religion = 'protestant';
    const select = extra => P.get('scriptSelect')(P.s, { who: 'castile', scope: 'root' }, { kind: 'realms', players: true, ...extra }).map(r => r.id);
    assert.deepEqual(plain(select({ notFaith: 'catholic' })), ['austria']);
    assert.deepEqual(plain(select({ notFaith: 'state' })), ['austria']);
    assert.deepEqual(plain(select({ outsideHre: true })), ['france']);
    P.s.hreLeft.AUSTRIA = true; assert.ok(select({ outsideHre: true }).includes('austria'));
});

test('playersNear a saved array unions both neighborhoods, deduplicates recipients and retains clockwise order', () => {
    const P = contentTable(['brandenburg', 'castile', 'france']);
    P.s.contentEvent = { id: '112-2', actor: 1, memory: { root: { allies: ['saxony', 'portugal'] } } };
    const recipients = P.get('scriptRecipients')(P.s, { who: 'france', scope: 'root' }, { playersNear: '$allies', except: 'self' });
    assert.deepEqual(plain(recipients), ['castile', 'brandenburg']);
});

// This setup is a requirement of all the solo scenarios, not an optional rule.
test('required Bots preserve printed off-board Units, use Towns instead of Vassals, one Merchant and no free extra Reserve', () => {
    for (const id of ['S1-06', 'S2-06', 'S2-07']) {
        const P = startScenario(id), B = P.get('EUBudget');
        for (const [key, m] of Object.entries(P.s.mats).filter(([, m]) => m.bot)) {
            const land = m.armies.filter(a => a.units.some(u => u.type === 'infantry'));
            const deployed = id === 'S2-07' ? 0 : m.id === 'ottomans' ? 3 : 2;
            assert.equal(land.length, Number(deployed > 0), id + '/' + m.id);
            if (deployed) { assert.equal(land[0].where, 'NOT ON MAP'); assert.equal(land[0].units[0].count, deployed); }
            assert.equal(m.vassals.length, 0);
            assert.equal(m.merchants.length, 1); assert.equal(P.R.merchantTable(P.s)[key].length, 1);
            assert.equal(B.reserve(m).deployed + m.manpowerAvailable, B.manpower(m).units);
            assert.equal(m.manpowerExhausted, 0);
        }
    }
});

test('S2-07 France removes exactly 03/04/11/12 throughout Age I, then uses its ordinary Age-II deck', () => {
    const P = startScenario('S2-07'), m = P.s.mats[2], ids = ['03', '04', '11', '12'];
    assert.equal(m.botPower, 5); assert.deepEqual(plain(m.botRemoved), ids); assert.equal(m.botDeck.length, 20);
    P.R.endRoundBots(P.s); assert.equal(m.botDeck.length, 20); assert.ok(ids.every(id => !m.botDeck.includes(id)));
    P.s.turn.age = 2;
    const next = P.get('scenarioBotDeck')(P.s, m), printed = P.get('EUBot').deckFor('france', 2);
    // Solo p. 5: the deck is shuffled at setup, so compare its composition, not its order.
    assert.deepEqual({ ...plain(next), deck: [...next.deck].sort() }, { ...plain(printed), deck: [...printed.deck].sort() });
});

test('Bot Cleanup updates total Manpower, never refills three Available on top of a full Army', () => {
    const P = startScenario('S2-07'), m = P.s.mats[1], B = P.get('EUBudget');
    const cap = B.manpower(m).units;
    m.armies = [{ where: 'NOT ON MAP', units: [{ type: 'infantry', count: cap }] }]; P.get('syncBotUnits')(m);
    m.manpowerAvailable = 0; m.manpowerExhausted = 0;
    P.R.endRoundBots(P.s); assert.equal(m.manpowerAvailable, 0);
    P.get('runCleanup')(P.s); assert.equal(m.manpowerAvailable, 0); assert.equal(B.reserve(m).deployed, cap);
    m.towns = m.towns.slice(0, 1); m.emperor = false;
    P.get('runCleanup')(P.s); assert.equal(B.reserve(m).deployed, 3); assert.equal(m.manpowerAvailable, 0); assert.equal(m.manpowerExhausted, 0);
});

for (const id of ['S2-06', 'S2-07']) test(id + ': replacement triggers at six Tax Income, not seven and not in the middle of an Age', () => {
    const P = startScenario(id), seat = 2, steps = P.get('scenarioBotReplacementSteps');
    tax(P, seat, 7); assert.equal(steps(P.s, true).length, 0);
    tax(P, seat, 6); assert.equal(steps(P.s, false).length, 0); assert.equal(steps(P.s, true).length, 1);
    if (id === 'S2-07') {
        tax(P, 1, 6); assert.equal(steps(P.s, true).length, 1, 'Austria has 6 Base Tax + 3 Authority, not 6 Tax Income');
        P.s.mats[1].imperialAuthority = 0; assert.equal(steps(P.s, true).length, 2);
    }
});

test('S2-06: an actual Age boundary pauses for replacement and replays identically from a saved private decision', () => {
    const P = startScenario('S2-06'), old = P.s.mats[2]; tax(P, 2, 6); old.prestige = 17; old.ideas = ['ADM-IDEA-02'];
    old.towns[0].occupiedBy = { seat: 0, realm: 'byzantium', size: old.towns[0].size };
    P.s.mats[0].occupied = [{ name: old.towns[0].name, owner: 'venice', size: old.towns[0].size }];
    own(P, ['Paris']); own(P, ['Provence'], 0, true); P.s.mats[0].alliances = ['france'];
    P.s.turn.phase = 'cleanup'; P.s.turn.round = 4; P.s.turn.playedRounds = 3;
    success(P.run({ t: 'nextPhase' })); assert.equal(P.s.turn.age, 2); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    const Q = reload(P), before = P.s.mats[0].prestige;
    const stale = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'france' };
    reject(P, stale, 1); success(P.run(stale)); success(Q.run(stale)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    const m = P.s.mats[2]; assert.equal(m.id, 'france'); assert.equal(m.prestige, 17); assert.deepEqual(plain(m.ideas), ['ADM-IDEA-02']);
    assert.equal(P.s.mats[0].prestige, before + 8, 'end of Age I uses (5 − 1) × 2');
    assert.equal(m.towns.some(t => ['Paris', 'Provence', 'Savoie', 'Avignon'].includes(t.name)), false);
    assert.equal(P.s.mats[0].alliances.includes('france'), false);
    const occupied = P.get('EUSiege').province(P.s, old.towns[0].name);
    assert.equal(occupied.owner, 'npr'); assert.equal(occupied.npr, 'venice'); assert.equal(occupied.occupiedBy.realm, 'byzantium');
    assert.ok(m.armies.some(a => a.where === 'NOT ON MAP')); assert.equal(m.vassals.length, 0);
    const seas = new Set(m.towns.flatMap(t => P.get('EUGeography').port(t.name, P.s)?.seas || []));
    for (const sea of seas) assert.equal(m.armies.find(a => a.where === sea)?.units[0].count, 1);
    const next = P.R.eventDeck(P.s, 2, 1); assert.ok(next.includes('204-1')); assert.equal(next.includes('214-1'), false);
    reject(P, stale);
});

test('S2-07: equal nearest replacement is the human choice, and previous or seated Realms cannot be reused', () => {
    const P = startScenario('S2-07'), m = P.s.mats[0]; m.towns = []; own(P, ['Bordeaux']);
    const candidates = P.get('scenarioBotCandidates')(P.s, P.s.mats[1]);
    assert.deepEqual(plain(candidates), ['denmark', 'ottomans']);
    P.get('beginScenarioDecisions')(P.s, [{ op: 'scenarioReplace', old: 'austria', age: 1 }]);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['denmark', 'ottomans']);
    reject(P, { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'poland' });
    success(answer(P, 'ottomans')); finishChoices(P);
    assert.equal(P.s.mats[1].id, 'ottomans'); assert.equal(P.s.mats[1].vassals.length, 0);
    assert.ok(P.s.mats[1].towns.some(t => t.name === 'Konya')); assert.ok(P.s.mats[1].towns.some(t => t.name === 'Beograd'));
    P.s.scenarioReplacements.denmark = 'poland';
    assert.equal(P.get('scenarioBotCandidates')(P.s, P.s.mats[2]).includes('denmark'), false);
});

test('S1-06: only an eclipsed rival is replaced, choosing the lower Tax Income; Phase-4 figures survive later changes', () => {
    const P = startScenario('S1-06'), m = P.s.mats[0], f = P.get('scenarioBotReplacementSteps');
    own(P, ['Wittenberg', 'Leipzig', 'Dresden']); assert.equal(P.get('scenarioTaxIncome')(m), 6);
    tax(P, 2, 6); tax(P, 1, 5); P.s.mats[1].imperialAuthority = 0;
    assert.deepEqual(plain(f(P.s, false).map(s => s.old)), ['austria']);
    P.s.round = [{ age: 1, round: 1, realm: m.id, taxIncome: 3 }, { age: 1, round: 1, realm: 'austria', taxIncome: 5 }, { age: 1, round: 1, realm: 'denmark', taxIncome: 6 }];
    assert.equal(f(P.s, false).length, 0, 'later gains did not eclipse either rival during Income');
    P.s.mats[1].towns = []; assert.deepEqual(plain(f(P.s, false).map(s => s.old)), ['austria'], 'Full Annexation is the other trigger');
});

test('S1-06: Denmark uses the six printed B-Event substitutions, not the optional Scandinavian variant', () => {
    const P = startScenario('S1-06');
    P.get('scenarioReplaceBot')(P.s, 'denmark', 'france', 1);
    for (const [from, to] of [['151B', '104-1'], ['159B', '104-2'], ['255B', '204-1'], ['259B', '204-2'], ['360B', '304-1'], ['358B', '304-2']]) assert.equal(P.get('scenarioEventReplacement')(P.s, from), to);
    const first = P.R.eventDeck(P.s, 2, 1); assert.ok(first.includes('204-1')); assert.equal(first.includes('255B'), false);
    assert.equal(P.get('scenarioEventReplacement')(P.s, '201-1'), '201-1', 'Austria remains in play');
    assert.equal(P.get('scenarioBotReplacementSteps')(P.s, true).length, 0, 'France is only activated once');
});

test('S1-06: dynamic France keeps changed Town sizes and foreign occupation; all Manpower starts deployed off-map', () => {
    const P = startScenario('S1-06');
    P.s.nprHoldings.france = ['Paris', 'Orléans'].map(name => { const p = P.get('EUGeography').province(name, P.s); assert.ok(p); return { name: p.name, area: p.area, size: 'small', tax: 1 }; });
    P.s.dnpr = { blue: 'france' }; P.s.dnprLand = {};
    occupy(P, 'Paris'); P.s.mats[2].prestige = 12; P.s.mats[2].ideas = ['DIP-IDEA-02'];
    P.get('scenarioReplaceBot')(P.s, 'denmark', 'france', 3);
    const m = P.s.mats[2], p = P.get('EUSiege').province(P.s, 'Paris');
    assert.equal(m.botPower, 12); assert.equal(m.prestige, 12); assert.deepEqual(plain(m.ideas), ['DIP-IDEA-02']);
    assert.equal(m.towns.length, 2); assert.equal(p.size, 'small'); assert.equal(p.owner, 'france'); assert.equal(p.occupiedBy.realm, 'brandenburg');
    assert.equal(P.s.mats[0].occupied[0].owner, 'france');
    assert.equal(m.manpowerAvailable, 0); assert.equal(m.manpowerExhausted, 0);
    assert.equal(P.get('EUBudget').reserve(m).deployed, P.get('EUBudget').manpower(m).units);
    assert.equal(m.armies.find(a => a.units.some(u => u.type === 'infantry')).where, 'NOT ON MAP');
});

for (const accept of ['no', 'yes']) test('S1-06: Becoming Emperor is offered once at the start of Peace, private and optional (' + accept + ')', () => {
    const P = startScenario('S1-06'), m = P.s.mats[0]; occupy(P, 'Wien');
    for (const bot of Object.values(P.s.mats).filter(m => m.bot)) bot.influence = [];
    m.influence = [{ area: 'SAXONY', value: 1 }];
    P.s.turn.phase = 'action'; for (const mat of Object.values(P.s.mats)) mat.hasPassed = true;
    success(P.run({ t: 'nextPhase' })); assert.equal(P.s.turn.phase, 'peace'); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    reject(P, { t: 'nextPhase' });
    const Q = reload(P); success(answer(P, accept)); success(answer(Q, accept)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(m.emperor, accept === 'yes'); assert.equal(P.s.mats[1].emperor, accept === 'no');
    assert.equal(P.get('emperorMat')(P.s).imperialAuthority, 3);
    success(P.run({ t: 'say', text: 'still in Phase 3' })); assert.equal(P.s.contentEvent, null);
});

test('S1-06: an Influence tie, a fully PR-owned Elector Area, or unoccupied Wien cannot claim the title', () => {
    const P = startScenario('S1-06'), eligible = P.get('scenarioEmperorEligible'); occupy(P, 'Wien');
    P.s.mats[0].influence = [{ area: 'SAXONY', value: 2 }]; P.s.mats[1].influence = [{ area: 'SAXONY', value: 1 }]; P.s.mats[2].influence = [{ area: 'SAXONY', value: 1 }];
    assert.equal(eligible(P.s), false); P.s.mats[0].influence[0].value = 3; assert.equal(eligible(P.s), true);
    own(P, ['Dresden', 'Wittenberg', 'Leipzig', 'Nürnberg']); assert.equal(eligible(P.s), false);
    P.s.mats[0].influence = [{ area: 'BOHEMIA', value: 1 }]; assert.equal(eligible(P.s), true);
    delete P.s.mats[1].towns.find(t => t.name === 'Wien').occupiedBy; assert.equal(eligible(P.s), false);
});

test('S1-06: own OR occupy all three capitals is an immediate victory, including Paris while still an NPR', () => {
    const P = startScenario('S1-06'); occupy(P, 'København'); occupy(P, 'Wien');
    success(P.run({ t: 'say', text: 'two capitals' })); assert.equal(P.s.phase, 'play');
    own(P, ['Paris'], 0, true); success(P.run({ t: 'say', text: 'a Vassal is not ownership' })); assert.equal(P.s.phase, 'play');
    P.s.mats[0].vassals = []; occupy(P, 'Paris'); success(P.run({ t: 'say', text: 'three capitals' }));
    assert.equal(P.s.phase, 'over'); assert.equal(P.s.final.reason, 'scenario-instant'); assert.deepEqual(plain(P.s.final.winners), [0]);
});

for (const amount of [9, 10, 19, 20]) test('S2-06: escalating Bot Income at human Tax ' + amount + ' is separate from net income and debt', () => {
    const P = startScenario('S2-06'), human = P.s.mats[0], bot = P.s.mats[2];
    human.towns = []; human.vassals = []; human.colonies = [];
    const names = Object.values(P.get('EUGeography').snapshot(P.s).provinces).filter(p => !p.distant).slice(0, amount).map(p => p.name);
    own(P, names); human.towns.forEach(t => t.size = 'small');
    // Preserve Venice's setup even when one of the arbitrary human Provinces
    // overlapped it: this fixture compares its explicit current budget below.
    bot.interest = [{}, {}]; bot.botPower = 12;
    const baseline = Math.max(0, Math.min(5, Math.floor(P.get('EUBudget').budget(bot).total / 5)));
    P.s.turn.phase = 'income'; P.s.turn.step = 'open';
    success(P.run({ t: 'collect' }, 2));
    assert.equal(bot.botPower, 12 + baseline + Math.floor(amount / 10) - 2);
    reject(P, { t: 'collect' }, 2);
});


for (const id of ['254B', '351B']) test(id + ': mandatory payment resolves for an exhausted Bot, never invents Loans or switches to option B', () => {
    const P = contentTable(['austria', 'france', 'poland']), m = P.s.mats[1];
    m.bot = true; m.botPower = 5; m.botSpent = 5;
    const ducats = m.ducats, interest = plain(m.interest), calm = m.towns.filter(t => !t.unrest).length;
    beginEvent(P, id);
    success(P.run({ t: 'answerEvent', event: id, reward: 'A' }));
    assert.deepEqual(plain(P.s.contentEvent.queue), [2], 'Bot must not stall the next human');
    assert.deepEqual(plain(P.s.contentEvent.answers), [{ seat: 0, option: 'A' }, { seat: 1, option: 'A' }]);
    assert.equal(m.towns.filter(t => !t.unrest).length, calm - 1, 'first option loses Stability → one Unrest');
    assert.equal(m.botPower, 5); assert.equal(m.botSpent, 5); assert.equal(m.ducats, ducats);
    assert.deepEqual(plain(m.interest), interest, 'no forced Loan for a Bot');
    success(P.run({ t: 'answerEvent', event: id, reward: 'A' }, 2)); finishChoices(P);
    assert.equal(P.s.eventDeck.discard.filter(c => c === id).length, 1);
});

test('Bot compulsory Ducat loss clamps to Available Power; an optional pay-to-benefit still requires its full price', () => {
    const P = contentTable(), m = P.s.mats[0], apply = P.get('applyContentPlan');
    m.bot = true; m.botPower = 7; m.botSpent = 6;
    success(apply(P.s, m, [{ op: 'pay', field: 'ducats', amount: 25, forced: true }]));
    assert.equal(m.botPower, 6); assert.equal(m.botSpent, 6);
    const before = JSON.stringify(m);
    const r = apply(P.s, m, [{ op: 'pay', field: 'ducats', amount: 1 }, { op: 'gain', field: 'adm', amount: 2 }]);
    assert.equal(r.ok, false); assert.equal(JSON.stringify(m), before);
});
