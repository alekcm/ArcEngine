// Content regression tests exercise commands and observable results, not just
// the presence of imported text/programs. Uncovered cards remain in the ledger.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page } from './eu-page.mjs';
import { finishChoices, answer } from './eu-content-support.mjs';

function table(realms = ['austria', 'france', 'castile'], scenario = '') {
    const P = page(), R = P.env.get('EURules'), Players = P.env.get('EUPlayers');
    const s = P.State.create({ seed: 37, scenario });
    for (const [seat, realm] of realms.entries()) {
        s.seats.push({ seat, realm, ready: true, host: seat === 0, name: realm });
        s.mats[seat] = Players.mat(Players.realm(realm), undefined, s);
        s.hands[seat] = [];
    }
    s.phase = 'play'; s.turn.phase = 'action'; s.turn.seat = 0; s.turn.seating = realms.map((_, i) => i);
    s.decks = Object.fromEntries(['adm', 'dip', 'mil'].map(d => [d, { draw: [], discard: [] }]));
    return { ...P, R, s, m: s.mats[0], get: name => P.env.get(name),
        run: (cmd, seat = 0) => R.apply(s, cmd, { seat }) };
}
const json = v => JSON.parse(JSON.stringify(v));
const hold = (m, id) => { m.missions = [{ id, scored: false }]; m.missionsDone = []; };
function success(result) { assert.equal(result.ok, true, result.reason); return result; }
function rejectedWithoutMutation(P, cmd, seat = 0) {
    const before = JSON.stringify(P.s);
    const result = P.run(cmd, seat);
    assert.equal(result.ok, false);
    assert.equal(JSON.stringify(P.s), before);
    return result;
}

test('Mission completion rechecks the requirement, pays chosen reward, never refills or advances the turn', () => {
    const P = table(), id = 'GENERIC-r02c07'; // Become Emperor: current title, not historical membership
    hold(P.m, id); P.m.stability = 0; P.m.emperor = false;
    rejectedWithoutMutation(P, { t: 'scoreMission', id, reward: '1' });
    P.m.stability = 2; P.m.emperor = true;
    const face = P.get('EU_DATA').ideas.missions.find(m => m.id === id);
    const gain = face.reward.program.find(v => v.steps.some(s => s.field === 'stability'));
    const turn = json(P.s.turn), prestige = P.m.prestige;
    success(P.run({ t: 'scoreMission', id, reward: gain.id }));
    assert.equal(P.m.stability, 3);
    assert.equal(P.m.prestige, prestige + face.prestige);
    assert.deepEqual(json(P.m.missions), []);
    assert.deepEqual(json(P.m.missionsDone), [id]);
    assert.deepEqual(json(P.s.turn), turn);
    rejectedWithoutMutation(P, { t: 'scoreMission', id, reward: gain.id });
});

test('Mission completion is forbidden in Draw but allowed outside the active seat in other phases', () => {
    const P = table(), id = 'GENERIC-r02c07'; hold(P.m, id); P.m.stability = 2; P.m.emperor = true;
    const variant = P.get('EU_DATA').ideas.missions.find(m => m.id === id).reward.program[0].id;
    P.s.turn.phase = 'draw';
    rejectedWithoutMutation(P, { t: 'scoreMission', id, reward: variant });
    P.s.turn.phase = 'income'; P.s.turn.seat = 1;
    success(P.run({ t: 'scoreMission', id, reward: variant }));
});

test('a declined/invalid/exceptional command restores money, RNG, private state and existing references', () => {
    const P = table(), matRef = P.m, handRef = P.s.hands[0];
    P.R.add('testAtomicContent', { fields: { throw: 'boolean?' }, apply(s, cmd) {
        s.mats[0].ducats -= 7; s.mats[0].privateDraft = ['secret'];
        s.hands[0].push({ instance: 'secret', id: 'ADM-01-1' });
        P.State.pick(s, 100); s.log.push({ kind: 'test' });
        if (cmd.throw) throw new Error('intentional');
        return { ok: false, reason: 'intentional' };
    } });
    for (const throws of [false, true]) {
        rejectedWithoutMutation(P, { t: 'testAtomicContent', throw: throws });
        assert.equal(P.s.mats[0], matRef); assert.equal(P.s.hands[0], handRef);
    }
});

test('wrong reward targets do not score a Mission or consume its hand slot', () => {
    const P = table(), id = 'GENERIC-r02c10'; hold(P.m, id); P.m.stability = 2;
    const face = P.get('EU_DATA').ideas.missions.find(m => m.id === id);
    const v = face.reward.program.find(v => v.steps.some(s => s.selector));
    P.m.towns = [{ name: 'Sevilla', area: 'ANDALUCIA', size: 'large', unrest: true }];
    P.m.vassals = []; P.m.religion = 'Catholic'; P.s.areaFaiths = { ANDALUCIA: 'catholic' };
    assert.equal(P.get('missionMet')(P.s, P.m, id), true);
    rejectedWithoutMutation(P, { t: 'scoreMission', id, reward: v.id, targets: { 0: ['Paris'] } });
    rejectedWithoutMutation(P, { t: 'scoreMission', id, reward: face.reward.program[0].id, targets: { forged: ['Paris'] } });
});

test('Mission replacement is Draw-only, private, excludes completed cards and accepts any ONE prerequisite', () => {
    const P = table(), id = 'AUSTRIA-r01c04';
    P.m.missions = []; P.m.missionsDone = ['AUSTRIA-r01c01'];
    const face = P.get('EU_DATA').ideas.missions.find(m => m.id === id);
    assert.equal(P.get('missionEligible')(face, P.m.missionsDone, P.get('EU_DATA').ideas.missions), true);
    rejectedWithoutMutation(P, { t: 'swapMission', replacement: id });
    P.s.turn.phase = 'draw';
    success(P.run({ t: 'swapMission', replacement: id }));
    assert.equal(P.m.missions[0].id, id);
    assert.equal(JSON.stringify(P.s.log.at(-1)).includes(id), false);
    rejectedWithoutMutation(P, { t: 'swapMission', id, replacement: 'AUSTRIA-r01c01' });
});

test('views do not disclose opponent Missions, aside cards, Bot decks or face-down Event ids; viewing is pure', () => {
    const P = table();
    P.m.missions = [{ id: 'AUSTRIA-r01c08', scored: false }];
    P.m.missionsAside = ['PRIVATE-MISSION']; P.m.botDeck = { draw: ['BOT-SECRET'] };
    P.s.eventDisplay = [{ id: '151B', faceUp: true }, { id: '152B', faceUp: false }];
    const before = JSON.stringify(P.s);
    const own = P.View.build(P.s, 0), other = P.View.build(P.s, 1), watcher = P.View.build(P.s, -1);
    assert.equal(JSON.stringify(P.s), before, 'a view cannot mutate the authoritative state');
    assert.equal(own.mats[0].missions[0].id, 'AUSTRIA-r01c08');
    for (const v of [other, watcher]) {
        assert.equal(v.mats[0].missionCount, 1); assert.equal(v.mats[0].missions, undefined);
        assert.equal(JSON.stringify(v).includes('AUSTRIA-r01c08'), false);
    }
    for (const v of [own, other, watcher]) {
        assert.equal(JSON.stringify(v).includes('PRIVATE-MISSION'), false);
        assert.equal(JSON.stringify(v).includes('BOT-SECRET'), false);
        assert.equal(v.events.cards[1].id, null);
    }
});

test('151B resolves clockwise with recipient-only choices and consumes the card exactly once after the last answer', () => {
    const P = table(); P.s.turn.seat = 1;
    P.s.eventDisplay = [{ id: '151B', faceUp: true, ducats: 4 }, { id: '152B', faceUp: true, ducats: 0 }, { id: '153B', faceUp: false, ducats: 0 }];
    P.s.eventDeck = { age: 1, draw: [], discard: [] };
    success(P.run({ t: 'takeEvent', event: '151B' }, 1));
    assert.deepEqual(json(P.s.contentEvent.queue), [1, 2, 0]);
    assert.equal(P.s.mats[1].ducats, 19);
    assert.equal(P.s.mats[1].eventsTaken, 1);
    assert.equal(P.s.eventDisplay[1].ducats, 2, 'step 2 precedes all decisions');
    assert.ok(P.View.build(P.s, 1).eventResolution.decision);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    rejectedWithoutMutation(P, { t: 'endTurn' }, 1);
    rejectedWithoutMutation(P, { t: 'answerEvent', event: '151B', reward: 'A' }, 0);
    for (const seat of [1, 2]) success(P.run({ t: 'answerEvent', event: '151B', reward: 'B',
        targets: { 0: P.s.mats[seat].towns.slice(0, 2).map(t => t.name) } }, seat));
    success(P.run({ t: 'answerEvent', event: '151B', reward: 'A' }, 0));
    finishChoices(P);
    assert.equal(P.s.contentEvent, null);
    assert.equal(P.s.mats[0].prestige, -3);
    assert.equal(P.s.mats[1].prestige, 2); assert.equal(P.s.mats[2].prestige, 2);
    assert.equal(P.s.mats[1].eventsTaken, 1);
    assert.deepEqual(json(P.s.eventDeck.discard), ['151B']);
    assert.equal(P.s.eventDisplay[0].ducats, 2);
    assert.equal(P.s.eventDisplay[1].faceUp, true);
    rejectedWithoutMutation(P, { t: 'answerEvent', event: '151B', reward: 'A' });
});

test('152B asks only the named other seat; 153B asks the actor then that seat', () => {
    for (const [id, expected] of [['152B', [2]], ['153B', [0, 2]]]) {
        const P = table(); P.s.eventDisplay = [{ id, faceUp: true, ducats: 0 }];
        rejectedWithoutMutation(P, { t: 'takeEvent', event: id });
        rejectedWithoutMutation(P, { t: 'takeEvent', event: id, other: 0 });
        success(P.run({ t: 'takeEvent', event: id, other: 2 }));
        assert.deepEqual(json(P.s.contentEvent.queue), expected);
        const reward = id === '152B' ? 'B' : 'A-mil';
        for (const seat of expected) success(P.run({ t: 'answerEvent', event: id, reward }, seat));
        finishChoices(P);
        assert.equal(P.s.contentEvent, null);
        if (id === '152B') { assert.equal(P.m.prestige, -1); assert.equal(P.s.mats[2].interest.length, 2); }
        else { assert.equal(P.m.monarch.mil, 4); assert.equal(P.s.mats[2].monarch.mil, 4); }
    }
});

test('collective choices validate full costs atomically; optional research shares Prestige with the third researcher', () => {
    const P = table(); P.s.eventDisplay = [{ id: '452B', faceUp: true, ducats: 0 }];
    success(P.run({ t: 'takeEvent', event: '452B' }));
    P.m.monarch.mil = 1;
    rejectedWithoutMutation(P, { t: 'answerEvent', event: '452B', reward: '0', decision: P.s.contentEvent.question.token });
    assert.equal(P.m.monarch.adm, 3);
    success(answer(P, '1'));
    assert.equal(P.m.stability, -1);
    const Q = table(), research = Q.get('rewardResearch');
    for (const seat of [0, 1, 2]) success(research(Q.s, Q.s.mats[seat], { idea: 'Tolerance' }));
    assert.deepEqual(Object.values(Q.s.mats).map(m => m.prestige), [4, 3, 2]);
});

test('the six formerly unmatched base Mission conditions return booleans in ordinary states', () => {
    const P = table();
    for (const id of ['AUSTRIA-r01c08', 'GENERIC-r04c01', 'GENERIC-r04c06', 'OTTOMANS-r01c03', 'SECONDARY-REALMS-r02c05', 'SECONDARY-REALMS-r03c02']) {
        P.m.missionStart = { taxes: { austria: 12, france: 20 } };
        assert.equal(typeof P.get('missionMet')(P.s, P.m, id), 'boolean', id);
    }
});

test('Rhodes must have been acquired in Peace Resolution, not merely be owned', () => {
    const P = table(['ottomans', 'france']);
    const check = P.get('missionMet'), id = 'OTTOMANS-r01c03';
    P.m.towns.push({ name: 'Rhodes', area: 'AEGEAN ARCHIPELAGO', size: 'small' });
    assert.equal(check(P.s, P.m, id), false);
    P.m.missionPeace = ['Rhodes']; assert.equal(check(P.s, P.m, id), true);
    P.m.towns = P.m.towns.filter(t => t.name !== 'Rhodes'); assert.equal(check(P.s, P.m, id), false);
});

test('printed scenario selection changes board side; changing rooms does not reuse cached NPR holdings', () => {
    const P = table(); P.s.phase = 'lobby'; P.s.seats = [{ seat: 0, host: true }];
    success(P.run({ t: 'setScenario', id: 'S2-04' })); assert.equal(P.s.opts.startYear, 1618);
    const npr = P.get('EUNpr');
    for (const id of ['S2-01', 'S1-01', '', 'S2-04']) {
        const s = P.State.create({ scenario: id });
        for (const r of npr.realms()) assert.doesNotThrow(() => npr.strength(s, r.id), id + '/' + r.id);
    }
});

test('Stability overflow converts to ADM and requires the recipient to allocate a negative overflow', () => {
    const P = table(), gain = P.get('applyContentPlan');
    P.m.stability = 3; P.m.monarch.adm = 7;
    success(gain(P.s, P.m, [{ op: 'gain', field: 'stability', amount: 2 }]));
    assert.equal(P.m.stability, 3); assert.equal(P.m.monarch.adm, 10);
    P.m.stability = -3; P.m.monarch = { adm: 1, dip: 2, mil: 2 };
    P.s.eventDisplay = [{ id: '152B', faceUp: true, ducats: 0 }];
    // Actor is France, affected player is Austria.
    P.s.turn.seat = 1; success(P.run({ t: 'takeEvent', event: '152B', other: 0 }, 1));
    rejectedWithoutMutation(P, { t: 'answerEvent', event: '152B', reward: 'A' });
    const choice = P.View.build(P.s, 0).eventResolution.decision.variants.find(v => v.id === 'A').choices[0];
    assert.equal(choice.count, 1);
    success(P.run({ t: 'answerEvent', event: '152B', reward: 'A', targets: { [choice.key]: ['dip'] } }));
    assert.deepEqual(json(P.m.monarch), { adm: 0, dip: 1, mil: 3 });
    assert.equal(P.m.stability, -3);
});

test('Council of Trent only queues Catholic-family seats, supports either payment, and handles an empty queue', () => {
    for (const empty of [false, true]) {
        const P = table(); P.s.mats[0].religion = empty ? 'Muslim' : 'Catholic';
        P.s.mats[1].religion = 'Protestant'; P.s.mats[2].religion = 'Orthodox';
        P.s.eventDisplay = [{ id: '21A-2', faceUp: true, ducats: 0 }];
        success(P.run({ t: 'takeEvent', event: '21A-2' }));
        assert.equal(P.R.faithOf('CENTRAL ITALY', P.s), 'counter-reformed');
        if (!empty) {
            assert.deepEqual(json(P.s.contentEvent.queue), [0]);
            success(P.run({ t: 'answerEvent', event: '21A-2', reward: 'A-pay' }));
            assert.equal(P.m.religion, 'counter-reformed'); assert.equal(P.m.monarch.adm, 0);
            assert.equal(P.R.faithOf('AUSTRIA', P.s), 'counter-reformed');
        }
        assert.equal(P.s.contentEvent, null); assert.equal(P.m.eventsTaken, 1);
    }
});

test('Divine Right eligibility, optional declining, and Government replacement are authoritative', () => {
    const P = table(); P.s.turn.age = 3;
    P.m.ideas = ['DIP-IDEA-03', 'ADM-IDEA-02', 'ADM-IDEA-03', 'DIP-IDEA-02', 'MIL-IDEA-01', 'MIL-IDEA-06'];
    P.s.ideas.researched['DIP-IDEA-03'] = [0];
    P.s.eventDisplay = [{ id: '34A-2', faceUp: true, ducats: 0 }];
    success(P.run({ t: 'takeEvent', event: '34A-2' }));
    assert.deepEqual(json(P.s.contentEvent.queue), [0]);
    const form = P.View.build(P.s, 0).eventResolution.decision.variants.find(v => v.id === 'A-research');
    const targets = Object.fromEntries(form.choices.map(c => [c.key, c.options.slice(0, c.count)]));
    success(P.run({ t: 'answerEvent', event: '34A-2', reward: 'A-research', targets }));
    assert.equal(P.m.ideas.includes('DIP-IDEA-03'), false);
    assert.equal(P.m.ideas.includes('ADM-IDEA-01'), true);
    assert.deepEqual(json(P.s.ideas.researched['DIP-IDEA-03']), []);
    // −1 from the Event, −1 more from Absolute Monarchy's printed Instant effect
    // (rules/08: "bonus gained instantly upon Researching this Idea").
    assert.equal(P.m.stability, -2);
    finishChoices(P);
});

test('Scientific Revolution expands the display, forces the actor to A, and lets other seats choose', () => {
    const P = table(); P.s.turn.age = 3;
    P.get('ideaDisplay')(P.s);
    const lengths = Object.fromEntries(Object.entries(P.s.ideas.display).map(([k, v]) => [k, v.length]));
    P.s.eventDisplay = [{ id: '354B', faceUp: true, ducats: 0 }];
    success(P.run({ t: 'takeEvent', event: '354B' }));
    for (const k of Object.keys(lengths)) assert.equal(P.s.ideas.display[k].length, lengths[k] + 1);
    rejectedWithoutMutation(P, { t: 'answerEvent', event: '354B', reward: 'B' });
    const form = P.View.build(P.s, 0).eventResolution.decision.variants[0];
    const targets = Object.fromEntries(form.choices.map(c => [c.key, c.options.slice(0, c.count)]));
    success(P.run({ t: 'answerEvent', event: '354B', reward: 'A', targets }));
    success(P.run({ t: 'answerEvent', event: '354B', reward: 'B' }, 1));
    success(P.run({ t: 'answerEvent', event: '354B', reward: 'B' }, 2));
    assert.equal(P.m.ideas.includes('ADM-IDEA-09'), true); assert.equal(P.m.monarch.adm, 4);
    assert.equal(P.m.stability, -1); assert.equal(P.s.mats[1].stability, 1);
});

test('Bread Prices charges half Tax Income rounded up and one ADM per Large Town; failed costs roll back', () => {
    const P = table(); P.s.turn.age = 4;
    P.s.eventDisplay = [{ id: '44A-1', faceUp: true, ducats: 0 }];
    success(P.run({ t: 'takeEvent', event: '44A-1' }));
    P.m.monarch.adm = 0;
    rejectedWithoutMutation(P, { t: 'answerEvent', event: '44A-1', reward: 'A' });
    P.m.monarch.adm = 10;
    const tax = P.get('EUBudget').budget(P.m).income, large = P.m.towns.filter(t => t.size === 'large').length, ducats = P.m.ducats;
    success(P.run({ t: 'answerEvent', event: '44A-1', reward: 'A' }));
    assert.equal(P.m.ducats, ducats - Math.ceil(tax / 2)); assert.equal(P.m.monarch.adm, 10 - large);
});
