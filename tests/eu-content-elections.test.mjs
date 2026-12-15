// §18.9 / §7.2: actual Ruler lifecycle, recipient-owned ties, and a saved Battle
// continuation. These assert printed outcomes, not just an election registration.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, success, reject, plain } from './eu-content-support.mjs';

function table(realms = ['austria', 'france', 'castile']) {
    const P = contentTable(realms);
    for (const m of Object.values(P.s.mats)) { m.influence = []; m.marriages = []; m.alliances = []; m.emperor = false; }
    P.s.mats[0].emperor = true; P.s.mats[0].imperialAuthority = 4;
    return P;
}
function votes(P, seats = [1, 1, 1, 1, 1]) {
    const areas = P.get('EURulesData').HRE.ELECTOR_AREAS;
    for (const m of Object.values(P.s.mats)) m.influence = [];
    for (const [i, seat] of seats.entries()) if (seat != null) P.s.mats[seat].influence.push({ area: areas[i], value: 1 });
}
function elections(P) { return P.s.log.filter(l => l.kind === 'election').map(l => l.data); }
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function scripted(P, steps, who = P.s.mats[0].id) {
    P.s.contentEvent = { version: 2, source: 'scenario', id: 'TEST:election', title: 'Ruler lifecycle', actor: 0,
        qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [],
        tasks: steps.map(step => ({ step, who, scope: 'root' })) };
    return success(P.get('scriptRun')(P.s));
}
function ownArea(P, seat, area, kind = 'towns') {
    const names = P.get('EUGeography').area(area, P.s).provinces;
    for (const m of Object.values(P.s.mats)) for (const key of ['towns', 'vassals']) m[key] = m[key].filter(t => !names.includes(t.name));
    P.s.mats[seat][kind].push(...names.map(name => ({ name, area, size: P.get('EUGeography').province(name, P.s).size })));
}

for (const authority of [0, 2, 3, 4, 5, 6]) test('101-2 Maximilian I: automatic election only at Authority ≤4 (' + authority + ')', () => {
    const P = table(); votes(P); P.s.mats[0].imperialAuthority = authority;
    beginEvent(P, '101-2', 'A'); finishChoices(P);
    assert.equal(P.s.mats[0].ruler.event, '101-2');
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.turn.seat, 1);
    assert.equal(elections(P).length, authority <= 4 ? 1 : 0);
    assert.equal(P.s.mats[1].emperor, authority <= 4);
    if (authority <= 4) {
        assert.equal(P.s.mats[1].imperialAuthority, authority < 3 ? authority + 1 : authority);
        assert.equal(P.s.mats[0].imperialAuthority, 0);
        assert.equal(elections(P)[0].votes.filter(v => v.realm === 'france').length, 5);
    }
    assert.deepEqual(plain(P.s.hreElectionQueue), []);
});

test('Ill Health → death → Interregnum Reaction: one election, including an already-passed Emperor', () => {
    const P = table(['france', 'austria', 'castile']);
    P.s.mats[0].emperor = false; const m = P.s.mats[1]; m.emperor = true; m.imperialAuthority = 4;
    votes(P, [1, 1, 1, 1, 1]); m.hasPassed = true;
    m.ruler = { name: 'Dying Emperor', fromCard: 'ADM-08-1', mortality: 'квадрат', illHealth: 1 };
    P.s.hands[1] = [{ id: 'ADM-02-3', instance: 'successor', paid: true }];
    beginEvent(P, '11A-1', 'B');
    finishChoices(P, q => q.choices.some(c => c.id === 'h:successor') ? 'h:successor'
        : q.task.step.label?.startsWith('Правитель') ? 'yes' : q.choices.some(c => c.id === 'no') ? 'no' : null);
    assert.equal(elections(P).length, 1, 'appointment into the empty slot does not discard another Ruler');
    assert.equal(elections(P)[0].emperor, 'austria', 'Interregnum does not bar reelection');
    assert.equal(P.s.mats[1].ruler.fromCard, 'ADM-02-3'); assert.equal(P.s.mats[1].hasPassed, true);
    assert.equal(P.s.mats[0].eventsTaken, 1);
    assert.equal(P.s.decks.ADM.discard.filter(id => id === 'ADM-08-1').length, 1);
});

test('only an existing Ruler leaving office triggers an election; first wound, Advisor and empty-slot appointments do not', () => {
    const P = table(); votes(P);
    const m = P.s.mats[0]; m.ruler = { name: 'Emperor', mortality: 'квадрат', illHealth: 0 };
    m.general = { ...m.ruler, ruler: true }; m.advisors = [{ name: 'Advisor', mortality: 'квадрат', illHealth: 1 }];
    const death = P.get('applyMortality')(P.s, P.get('eventById')('11A-1'));
    assert.equal(death.died.length, 1); assert.equal(m.ruler.illHealth, 1); assert.equal(m.general.illHealth, 1);
    assert.deepEqual(plain(P.s.hreElectionQueue), []);
    m.ruler = null; m.general = null; m.interregnum = true;
    P.s.hands[0] = [{ id: 'ADM-02-3', instance: 'empty-slot', paid: true }];
    success(P.run({ t: 'appoint', instance: 'empty-slot', as: 'ruler' }));
    assert.equal(elections(P).length, 0);
});

test('event-driven discard and replacement from hand both use the same automatic trigger', () => {
    for (const replacement of [false, true]) {
        const P = table(); votes(P);
        P.s.hands[0] = [{ id: 'ADM-02-3', instance: 'replace', paid: true }];
        scripted(P, replacement ? [{ op: 'appoint', role: 'ruler', source: ['hand'], chosen: 'h:replace' }]
            : [{ op: 'discardCharacter', role: 'ruler' }]);
        finishChoices(P);
        assert.equal(elections(P).length, 1); assert.equal(P.s.mats[1].emperor, true);
        assert.equal(P.s.mats[0].ruler?.fromCard || null, replacement ? 'ADM-02-3' : null);
    }
});

for (const mode of ['bot', 'npr', 'dissolved', 'scenario', 'noHre']) test('no automatic or manual election for ' + mode, () => {
    const P = table(); votes(P); const m = P.s.mats[0];
    if (mode === 'bot') m.bot = true;
    if (mode === 'npr') { m.emperor = false; P.s.nprEmpire = { id: 'austria', emperor: true, npr: true, imperialAuthority: 3 }; }
    if (mode === 'dissolved') P.s.hreReligion = 'dissolved';
    if (mode === 'scenario') P.s.opts.scenario = 'S1-02';
    if (mode === 'noHre') P.s.opts.scenario = 'S1-00';
    reject(P, { t: 'electEmperor' });
    scripted(P, [{ op: 'discardCharacter', role: 'ruler' }]); finishChoices(P);
    assert.equal(elections(P).length, 0); assert.deepEqual(plain(P.s.hreElectionQueue), []);
});

test('the outgoing Emperor privately chooses an Area tie, even after Pass; bad/stale answers are atomic and save/load is exact', () => {
    const P = table(); votes(P, [1, 0, 0, 0, 0]);
    P.s.mats[0].influence.push({ area: 'WESTPHALIA', value: 1 }); P.s.mats[0].hasPassed = true;
    success(P.run({ t: 'electEmperor' }));
    const p = P.s.contentEvent, q = p.question;
    assert.equal(q.seat, 0); assert.match(q.task.step.label, /WESTPHALIA/);
    assert.deepEqual(plain(q.choices.map(c => c.id)), ['austria', 'france']);
    for (const seat of [1, 2, -1]) assert.equal(P.View.build(P.s, seat).eventResolution.decision, undefined);
    assert.equal(P.View.build(P.s, 0).hreElectionQueue, undefined);
    const cmd = { t: 'answerEvent', event: p.id, decision: q.token, reward: 'france' }, Q = reload(P), rng = P.s.rng;
    reject(P, cmd, 1); reject(P, { ...cmd, reward: 'castile' }); reject(P, { t: 'endTurn' });
    for (const R of [P, Q]) success(R.run(cmd));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, rng);
    assert.equal(elections(P)[0].votes[0].realm, 'france', 'the Emperor is not forced to award a tie to themself');
    assert.equal(elections(P)[0].emperor, 'austria'); assert.equal(P.s.mats[0].hasPassed, true);
    reject(P, cmd);
});

test('a tie in total Elector votes is a separate Emperor-owned choice, not seat order', () => {
    const P = table(); votes(P, [0, 0, 1, 1, 2]);
    success(P.run({ t: 'electEmperor' }));
    const q = P.s.contentEvent.question;
    assert.match(q.task.step.label, /голосам выборщиков/);
    assert.deepEqual(plain(q.choices.map(c => c.id)), ['austria', 'france']);
    success(answer(P, 'france'));
    assert.equal(P.s.mats[1].emperor, true); assert.equal(elections(P)[0].decidedBy, 'austria');
});

test('Imperial Influence and Royal Marriages count; the shared Authority and gray cubes follow the elected Realm', () => {
    const P = table(); votes(P, [1, 1, 1, 1, 1]);
    P.s.mats[0].imperialAuthority = 2; P.s.mats[1].imperialAuthority = 6;
    P.s.mats[0].influence = [{ area: 'WESTPHALIA', value: 1, imperial: true }];
    P.s.mats[1].marriages = ['cologne'];
    success(P.run({ t: 'electEmperor' }));
    assert.equal(P.s.contentEvent, null, 'Marriage tips the tied cube count without an invented tie-break');
    assert.equal(P.s.mats[1].imperialAuthority, 3, '2 on the shared track, then the printed +1; not the winner\'s old 6');
    assert.equal(P.s.mats[0].influence.some(i => i.imperial), false);
    assert.equal(P.s.mats[1].influence.filter(i => i.imperial).length, 1);
    assert.equal(elections(P)[0].votes[0].realm, 'france');
});

test('PR Capital votes automatically; an ineligible Capital holder makes its Electorate abstain, not vote for outside Influence', () => {
    const P = table(['austria', 'france', 'brandenburg']); votes(P);
    P.s.mats[1].influence.find(i => i.area === 'BRANDENBURG').value = 5;
    P.s.mats[2].religion = 'protestant';
    success(P.run({ t: 'electEmperor' }));
    assert.equal(elections(P)[0].votes.find(v => v.area === 'BRANDENBURG').realm, null);
    assert.equal(elections(P)[0].emperor, 'france');
    P.s.mats[2].religion = 'catholic'; P.s.mats[1].imperialAuthority = 4;
    success(P.run({ t: 'electEmperor' }));
    assert.equal(elections(P)[1].votes.find(v => v.area === 'BRANDENBURG').realm, 'brandenburg');
});

test('a wholly Vassalized Electorate votes for its sole overlord; wholly Annexed and Not-HRE Electorates do not vote or raise the cap', () => {
    const P = table(); votes(P, [0, 0, 0, 0, 0]); ownArea(P, 1, 'BOHEMIA', 'vassals');
    ownArea(P, 2, 'SAXONY'); P.s.hreLeft.RHINELAND = true;
    success(P.run({ t: 'electEmperor' }));
    const e = elections(P)[0];
    assert.equal(e.votes.find(v => v.area === 'BOHEMIA').realm, 'france');
    assert.equal(e.votes.some(v => ['SAXONY', 'RHINELAND'].includes(v.area)), false);
    assert.equal(P.R.authorityCap(P.s), 4);
});

test('religious eligibility includes Counter-Reformed Catholics, non-members and Interregnums; nobody eligible means −2 Authority, no +1', () => {
    const P = table(); votes(P);
    P.s.mats[1].religion = 'counter-reformed'; P.s.mats[1].interregnum = true; P.s.mats[1].ruler = null;
    success(P.run({ t: 'electEmperor' })); assert.equal(elections(P)[0].emperor, 'france');
    assert.equal(P.R.capitalInHre(P.s, P.s.mats[1]), false);
    P.s.hreReligion = 'protestant'; P.s.mats[1].imperialAuthority = 1;
    success(P.run({ t: 'electEmperor' })); assert.equal(elections(P)[1].emperor, 'france');
    assert.equal(P.s.mats[1].imperialAuthority, 0); assert.equal(P.s.contentEvent, null);
});

test('new Emperor ends the departed HRE defense and privately chooses CBs against external aggressors, without declaring new Wars', () => {
    const P = table(['austria', 'france', 'castile', 'brandenburg']); votes(P); const m = P.s.mats[0]; m.emperorDefence = true;
    P.s.wars = [{ attacker: 'castile', defender: 'saxony' }, { attacker: 'austria', defender: 'genoa' }, { attacker: 'brandenburg', defender: 'saxony' }];
    const before = JSON.stringify(P.s.wars);
    success(P.run({ t: 'electEmperor' }));
    assert.equal(m.emperorDefence, false);
    assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    success(answer(P, 'yes'));
    assert.deepEqual(plain(P.s.mats[1].casusBelli), ['castile']); assert.equal(JSON.stringify(P.s.wars), before);
    assert.equal(P.s.contentEvent, null);
});

test('309-2B Battle death elects before its saved Reaction/Event; a later historical replacement is a distinct trigger', () => {
    const P = table(['sweden', 'france']), m = P.s.mats[1];
    P.s.mats[0].emperor = false; m.emperor = true; m.imperialAuthority = 4; votes(P, [0, 0, 0, 0, 0]);
    m.influence.push({ area: 'WESTPHALIA', value: 1 });
    for (const [seat, where, count] of [[0, 'SVEALAND', 9], [1, 'GÖTALAND & SKÅNE', 3]]) {
        P.s.mats[seat].armies = [{ where, units: [{ type: 'infantry', count }] }];
        P.s.mats[seat].units = [{ where, type: 'infantry', count }]; P.s.mats[seat].religion = 'catholic';
    }
    m.ruler = { name: 'Emperor-General', fromCard: 'ADM-08-1', illHealth: 1 };
    m.general = { ...m.ruler, ruler: true, where: 'GÖTALAND & SKÅNE' }; m.hasPassed = true;
    P.s.hands[1] = [{ id: 'ADM-02-3', instance: 'battle-successor', paid: true }];
    P.s.wars = [{ attacker: 'sweden', defender: 'france' }]; P.s.turn.age = 3;
    beginEvent(P, '309-2', 'B'); success(answer(P, 'yes'));
    success(answer(P, 'perform', null, { t: 'move', from: 'SVEALAND', to: 'GÖTALAND & SKÅNE' }));
    P.env.get("rollDie = () => 'infantry-double'"); success(P.run({ t: 'fight' }));
    assert.equal(elections(P).length, 0);
    assert.equal(P.s.contentEvent.source, 'battle'); assert.equal(P.s.contentEvent.parent.id, '309-2');
    assert.equal(P.s.contentEvent.question.seat, 1); assert.match(P.s.contentEvent.question.task.step.label, /Имперские выборы/);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    const Q = reload(P), dice = plain(P.s.battles[0].dice), rng = P.s.rng;
    for (const R of [P, Q]) {
        success(answer(R, 'sweden')); assert.equal(elections(R).length, 1); assert.equal(R.s.mats[0].emperor, true);
        assert.match(R.s.contentEvent.question.task.step.label, /Правитель/);
        success(answer(R, 'yes')); finishChoices(R, q => q.choices.some(c => c.id === 'h:battle-successor') ? 'h:battle-successor'
            : q.choices.some(c => c.id === 'sweden') ? 'sweden' : 'no');
    }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.deepEqual(plain(P.s.battles[0].dice), dice); assert.equal(P.s.rng, rng);
    assert.equal(P.s.mats[1].ruler.fromCard, 'ADM-02-3'); assert.equal(P.s.mats[0].eventsTaken, 1);
    assert.equal(elections(P).length, 2); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(elections(P).map(e => e.previous)), ['france', 'sweden'], 'France died in Battle, then the newly elected Sweden replaced its own Ruler with the Event portrait');
});


test('replacing an Interregnum council is not discarding a second Ruler', () => {
    const P = table(); votes(P); P.s.mats[0].interregnum = true;
    P.s.mats[0].ruler = { name: 'Regency Council', skill: { adm: 1, dip: 1, mil: 1 } };
    scripted(P, [{ op: 'ruler', event: '101-2' }]);
    assert.equal(elections(P).length, 0); assert.equal(P.s.mats[0].ruler.event, '101-2');
    assert.equal(P.s.mats[0].interregnum, false);
});

test('manual election respects the Authority threshold and host role; no official faith permits any PR religion', () => {
    const P = table(); votes(P);
    P.s.mats[0].imperialAuthority = 5; reject(P, { t: 'electEmperor' });
    P.s.mats[0].imperialAuthority = 4; reject(P, { t: 'electEmperor' }, 1);
    P.s.hreReligion = null; P.s.mats[1].religion = 'muslim';
    success(P.run({ t: 'electEmperor' })); assert.equal(elections(P)[0].emperor, 'france');
});


test('reelection below +3 is not the new-Emperor Authority bonus (§18.9)', () => {
    for (const authority of [0, 1, 2]) {
        const P = table(); votes(P, [0, 0, 0, 0, 0]); P.s.mats[0].imperialAuthority = authority;
        success(P.run({ t: 'electEmperor' }));
        assert.equal(elections(P)[0].emperor, 'austria'); assert.equal(P.s.mats[0].imperialAuthority, authority);
    }
});

test("zero Influence still needs the incumbent's choice, including a zero-vote tie without remaining Electorates", () => {
    const P = table();
    success(P.run({ t: 'electEmperor' }));
    for (const area of P.get('EURulesData').HRE.ELECTOR_AREAS) {
        const q = P.s.contentEvent.question;
        assert.match(q.task.step.label, new RegExp(area));
        assert.deepEqual(plain(q.choices.map(c => c.id)), ['austria', 'france', 'castile']);
        success(answer(P, 'france'));
    }
    assert.equal(elections(P).length, 1); assert.equal(elections(P)[0].emperor, 'france');
    for (const area of P.get('EURulesData').HRE.ELECTOR_AREAS) P.s.hreLeft[area] = true;
    success(P.run({ t: 'electEmperor' }));
    assert.match(P.s.contentEvent.question.task.step.label, /голосам выборщиков/);
    assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'castile'));
    assert.deepEqual(plain(elections(P)[1].votes), []); assert.equal(P.s.mats[2].imperialAuthority, 1);
});

test('an ineligible sole Vassal overlord abstains; duplicate large-Province tokens do not invent another voter', () => {
    const P = table(); votes(P, [0, 0, 0, 0, 0]); ownArea(P, 1, 'BOHEMIA', 'vassals');
    P.s.mats[1].vassals.push({ ...P.s.mats[1].vassals.find(t => t.name === 'Praha') });
    P.s.mats[1].religion = 'protestant';
    success(P.run({ t: 'electEmperor' }));
    assert.equal(elections(P)[0].votes.find(v => v.area === 'BOHEMIA').realm, null);
    assert.equal(elections(P)[0].votes.length, 5);
});

test('the historical-Ruler Event tail pauses before discard/reveal/Turn advance and survives a save without paying twice', () => {
    const P = table(); votes(P); P.s.mats[0].influence.push({ area: 'WESTPHALIA', value: 1 });
    P.s.eventDisplay = [{ id: '101-2', faceUp: true, ducats: 3 }, { id: '11A-1', faceUp: true, ducats: 2 },
        { id: '11A-2', faceUp: false, ducats: 0 }];
    P.s.eventDeck = { age: 1, draw: [], discard: [] };
    const coins = P.s.mats[0].ducats;
    success(P.run({ t: 'takeEvent', event: '101-2', option: 'A' }));
    assert.equal(P.s.contentEvent.tail, true); assert.equal(P.s.turn.seat, 0);
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.mats[0].ducats, coins + 3);
    assert.equal(P.s.eventDisplay[1].ducats, 4); assert.equal(P.s.eventDisplay[2].faceUp, false);
    const Q = reload(P);
    for (const R of [P, Q]) success(answer(R, 'france'));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.turn.seat, 1);
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.mats[0].ducats, coins + 3);
    assert.equal(P.s.eventDisplay.find(r => r.id === '11A-1').ducats, 4);
    assert.equal(P.s.eventDisplay.find(r => r.id === '11A-2').faceUp, true);
    assert.equal(P.s.eventDisplay.some(r => r.id === '101-2'), false);
    assert.equal(P.s.eventDeck.discard.includes('101-2'), false, 'the new portrait stays in play, not the discard pile');
    assert.equal(P.s.log.filter(l => l.kind === 'event' && l.data.event === '101-2').length, 1);
});

test("declining another player's historical Ruler offer does not count as a replacement", () => {
    for (const accept of [false, true]) {
        const P = table(); votes(P); const ruler = plain(P.s.mats[0].ruler);
        beginEvent(P, '101-2', 'A', 1);
        assert.equal(P.s.contentEvent.question.seat, 0);
        success(answer(P, accept ? 'yes' : 'no')); finishChoices(P);
        assert.equal(elections(P).length, accept ? 1 : 0);
        if (!accept) assert.deepEqual(plain(P.s.mats[0].ruler), ruler);
    }
});
