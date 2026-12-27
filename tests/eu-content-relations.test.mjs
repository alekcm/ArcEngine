// §5, §11.1–3, §16.3 and DIP-03/04: public eligibility, private consent,
// physical token supplies, card rewards and save-safe continuations.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, plain, success, reject } from './eu-content-support.mjs';

function table(realms = ['austria', 'france', 'castile']) {
    const P = contentTable(realms);
    for (const m of Object.values(P.s.mats)) {
        for (const k of ['marriages', 'alliances', 'activeAllies', 'ideas', 'influence', 'display']) m[k] = [];
        Object.assign(m, { monarch: { adm: 8, dip: 8, mil: 8 }, ducats: 30, emperor: false, hasPassed: false, hasTakenTurn: false });
    }
    P.s.wars = []; return P;
}
function script(P, steps, who = P.s.mats[0].id) {
    P.s.contentEvent = { version: 2, source: 'scenario', id: 'TEST:relations', title: 'Relations', actor: 0,
        qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [], tasks: steps.map(step => ({ step, who, scope: 'root' })) };
    success(P.get('scriptRun')(P.s));
}
const marriage = (ids, extra = {}) => ({ op: 'relation', type: 'marriage', selector: { kind: 'realms', ids }, ...extra });
const command = (P, reward, extra = {}) => ({ t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward, ...extra });
const view = (P, seat) => P.get('EUView').build(P.s, seat);
const relations = P => plain(Object.values(P.s.mats).map(m => ({ marriages: m.marriages, alliances: m.alliances, monarch: m.monarch, ducats: m.ducats })));
function full(P) {
    P.s.mats[0].marriages = [{ realm: 'castile', disputed: false }, { realm: 'denmark', disputed: true }, 'portugal'];
    P.s.mats[2].marriages = [{ realm: 'austria', disputed: false }];
    P.s.mats[1].marriages = ['milan', 'savoy', { realm: 'bohemia', disputed: true }];
}
function reload(P) {
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    return { ...P, s: save.state, run: (cmd, seat = 0) => P.R.apply(save.state, cmd, { seat }) };
}
function card(P, id) {
    P.s.hands[0] = [{ id, instance: 'test-card', paid: true }]; return { t: 'playCard', instance: 'test-card' };
}
const inf = (P, seat, area, value) => { P.s.mats[seat].influence.push({ area, value }); };
const cubes = (P, seat, area) => P.get('influenceIn')(P.s.mats[seat], area);
const bot = (P, seat) => { P.s.mats[seat].bot = true; P.s.mats[seat].botPower = 8; P.s.mats[seat].botSpent = 0; P.s.bots[seat] = { realm: P.s.mats[seat].id, level: 'normal' }; };

test('Event Marriage: both retrieval plans precede any mutation; disputed objects survive and old PR tokens are reciprocal', () => {
    const P = table(); full(P); const before = relations(P);
    script(P, [marriage(['france'], { fromGain: { mil: 1 }, save: 'partners' })]);
    assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.seat, 0);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['no', 'castile', 'portugal']);
    assert.deepEqual(relations(P), before); success(answer(P, 'castile'));
    assert.equal(P.s.contentEvent.question.seat, 1); assert.deepEqual(relations(P), before);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['no', 'milan', 'savoy']);
    success(answer(P, 'milan')); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.mats[0].marriages), [{ realm: 'denmark', disputed: true }, 'portugal', 'france']);
    assert.deepEqual(plain(P.s.mats[1].marriages), ['savoy', { realm: 'bohemia', disputed: true }, 'austria']);
    assert.deepEqual(plain(P.s.mats[2].marriages), []); assert.equal(P.s.mats[0].monarch.mil, 9);
    assert.equal(P.s.mats[0].monarch.dip, 8); assert.deepEqual(plain(P.s.truces), []);
});

for (const stage of ['consent', 'first', 'second']) test('Event Marriage refusal at ' + stage + ' retains all old tokens and skips linked rewards', () => {
    const P = table(); full(P); const before = relations(P);
    script(P, [marriage(['france'], { fromGain: { mil: 2 } })]);
    if (stage !== 'consent') success(answer(P, 'yes'));
    if (stage === 'second') success(answer(P, 'castile'));
    success(answer(P, 'no')); assert.equal(P.s.contentEvent, null); assert.deepEqual(relations(P), before);
});

for (const stage of [0, 1, 2]) test('Event Marriage save/reload at stage ' + stage + ' is private and deterministic', () => {
    const P = table(); full(P); script(P, [marriage(['france'])]);
    const answers = ['yes', 'castile', 'milan'];
    for (let i = 0; i < stage; i++) success(answer(P, answers[i]));
    const Q = reload(P), owner = P.s.contentEvent.question.seat;
    for (const seat of [-1, 0, 1, 2].filter(s => s !== owner)) {
        assert.equal(view(P, seat).eventResolution.decision, undefined); reject(P, command(P, answers[stage]), seat);
    }
    assert.deepEqual(plain(view(Q, owner).eventResolution), plain(view(P, owner).eventResolution));
    for (let i = stage; i < answers.length; i++) { success(answer(P, answers[i])); success(answer(Q, answers[i])); }
    assert.deepEqual(plain(Q.s), plain(P.s));
});

for (const mode of ['all-disputed', 'reverse-disputed', 'overfull']) test('Event Marriage supply excludes ' + mode + ' without repairing old saves', () => {
    const P = table(); full(P);
    if (mode === 'all-disputed') P.s.mats[0].marriages = P.s.mats[0].marriages.map(t => ({ realm: P.get('marriageRealmOf')(t), disputed: true }));
    if (mode === 'reverse-disputed') P.s.mats[2].marriages[0].disputed = true;
    if (mode === 'overfull') P.s.mats[0].marriages.push('salzburg');
    const before = relations(P), supply = P.R.relationSupply(P.s, P.s.mats[0], 'marriage');
    if (mode === 'reverse-disputed') { assert.deepEqual(plain(supply.retrieve), ['portugal']); return; }
    assert.equal(supply.available, false); script(P, [marriage(['france'])]);
    assert.equal(P.s.contentEvent, null); assert.deepEqual(relations(P), before);
});

test('Event Marriage Cabinet belongs to each owner; fourth tokens need no retrieval, fifth is still bounded', () => {
    const P = table(); full(P); P.s.mats[0].ideas = ['DIP-IDEA-02']; P.s.mats[1].ideas = ['DIP-IDEA-02'];
    script(P, [marriage(['france'])]); success(answer(P, 'yes')); assert.equal(P.s.contentEvent, null);
    for (const seat of [0, 1]) { assert.equal(P.s.mats[seat].marriages.length, 4); assert.equal(view(P, seat).diplo.maxMarriages, 4); }
    script(P, [marriage(['salzburg'])]); assert.equal(P.s.contentEvent.question.seat, 0);
    success(answer(P, 'no')); assert.equal(P.s.mats[0].marriages.length, 4);
});

test('Event Marriage: old remove-then-commit saves project a safe plan and preserve disputed tokens', () => {
    const P = table(); full(P); script(P, [marriage(['france'])]); success(answer(P, 'yes'));
    const q = P.s.contentEvent.question, step = plain(q.task.step);
    for (const k of ['retrieve', 'confirmed', 'selector', 'label']) delete step[k];
    q.choices = P.s.mats[0].marriages.map(t => { const id = P.get('marriageRealmOf')(t); return { id,
        steps: [{ op: 'removeRelation', type: 'marriage', target: id }, plain(step)] }; });
    q.task.step = { op: 'choice', choices: q.choices };
    const before = JSON.stringify(P.s), projection = view(P, 0).eventResolution.decision;
    assert.equal(JSON.stringify(P.s), before); assert.ok(!projection.variants.some(c => c.id === 'denmark'));
    reject(P, command(P, 'denmark')); success(answer(P, 'castile')); success(answer(P, 'no'));
    assert.ok(P.s.mats[0].marriages.some(t => P.get('marriageRealmOf')(t) === 'castile'));
});

for (const stale of ['faith', 'recipient-supply', 'disputed']) test('Event Marriage rejects stale ' + stale + ' atomically', () => {
    const P = table(); full(P); script(P, [marriage(['france'])]); success(answer(P, 'yes')); success(answer(P, 'castile'));
    if (stale === 'faith') P.s.mats[1].religion = 'sunni';
    if (stale === 'recipient-supply') P.s.mats[1].marriages.push('portugal');
    if (stale === 'disputed') P.s.mats[0].marriages[0].disputed = true;
    reject(P, command(P, 'milan'), 1);
});

for (const [from, to, expected] of [['catholic', 'orthodox', true], ['protestant', 'counter-reformed', true],
    ['sunni', 'shia', true], ['catholic', 'sunni', false], ['hindu', 'buddhist', false], ['revolutionary', 'catholic', false]])
    test('Marriage eligibility: ' + from + ' → ' + to, () => {
        const P = table(); P.s.mats[0].religion = from; P.s.mats[1].religion = to;
        assert.equal(P.R.marriageTargetEligible(P.s, P.s.mats[0], 'france'), expected);
    });

test('Marriage is not Alliance: own Vassals allowed, foreign Vassals/annexed/retired partners excluded; no invented republic ban', () => {
    const P = table(); const provinces = P.get('EUNpr').provinces(P.s, 'bavaria');
    P.s.mats[0].vassals = provinces.map(p => ({ ...p, realm: 'bavaria' }));
    assert.equal(P.R.marriageTargetEligible(P.s, P.s.mats[0], 'bavaria'), true);
    assert.equal(P.R.marriageTargetEligible(P.s, P.s.mats[1], 'bavaria'), false);
    P.s.mats[0].towns.push(...P.s.mats[0].vassals); P.s.mats[0].vassals = [];
    assert.equal(P.R.marriageTargetEligible(P.s, P.s.mats[0], 'bavaria'), false);
    for (const realm of ['venice', 'papal-states']) assert.equal(P.R.marriageTargetEligible(P.s, P.s.mats[0], realm), true);
    P.s.retired = [{ realm: 'venice' }]; assert.equal(P.R.marriageTargetEligible(P.s, P.s.mats[0], 'venice'), false);
});

test('Marriage duplicate objects are not doubled; removal preserves all unrelated disputed flags', () => {
    const P = table(); P.s.mats[0].marriages = [{ realm: 'france', disputed: true }, { realm: 'milan', disputed: true }];
    P.s.mats[1].marriages = [{ realm: 'austria', disputed: true }];
    const token = P.get('applyTokenStep'); token(P.s, P.s.mats[0], { field: 'marriage', realm: 'france', amount: 1 });
    assert.equal(P.s.mats[0].marriages.length, 2); assert.equal(P.s.mats[1].marriages.length, 1);
    token(P.s, P.s.mats[0], { field: 'marriage', realm: 'france', amount: -1 });
    assert.deepEqual(plain(P.s.mats[0].marriages), [{ realm: 'milan', disputed: true }]); assert.deepEqual(plain(P.s.mats[1].marriages), []);
});

test('Paid PR Marriage+Alliance: private agreement, 2 DIP only on consent, active player chooses deck, each may draw once', () => {
    const P = table(); P.s.mats[1].hasPassed = true; const before = relations(P);
    success(P.run({ t: 'royalMarriage', realm: 'france', alliance: true, deck: 'MIL' }));
    assert.deepEqual(relations(P), before); assert.equal(P.s.turn.seat, 0);
    assert.equal(view(P, 0).eventResolution.decision, undefined); assert.ok(view(P, 1).eventResolution.decision);
    reject(P, command(P, 'yes'), 0); reject(P, command(P, 'yes', { targets: { pick: ['milan'] } }), 1);
    success(answer(P, 'yes')); assert.equal(P.s.mats[0].monarch.dip, 6); assert.equal(P.s.mats[1].monarch.dip, 8);
    for (const key of ['marriages', 'alliances']) { assert.deepEqual(plain(P.s.mats[0][key]), ['france']); assert.deepEqual(plain(P.s.mats[1][key]), ['austria']); }
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'no'));
    assert.equal(P.s.contentEvent.question.seat, 1); const replay = command(P, 'yes'); success(answer(P, 'yes'));
    assert.equal(P.s.hands[0].length, 0); assert.equal(P.s.hands[1].length, 1);
    assert.equal(P.get('cardById')(P.s.hands[1][0].id).deck, 'MIL'); assert.equal(P.s.hands[1][0].paid, true);
    assert.equal(P.s.turn.seat, 2); assert.equal(P.s.mats[1].hasPassed, true); assert.equal(P.s.log.at(-1).seat, 0);
    reject(P, replay, 1); assert.equal(view(P, 0).hand.length, 0); assert.equal(view(P, 0).hands[1], 1);
});

for (const type of ['royalMarriage', 'alliance']) test('Paid ' + type + ' refusal does not charge Power, consume a Turn, draw cards or remove tokens', () => {
    const P = table(), before = relations(P); success(P.run({ t: type, realm: 'france' })); success(answer(P, 'no'));
    assert.deepEqual(relations(P), before); assert.equal(P.s.turn.seat, 0); assert.equal(P.s.mats[0].hasTakenTurn, false);
    assert.equal(P.s.log.at(-1).kind, 'diplomacyDeclined'); assert.ok(Object.values(P.s.hands).every(h => !h.length));
});

for (const stage of ['consent', 'first-draw', 'second-draw']) test('Paid Marriage reload at ' + stage + ' preserves quoted deck, costs and single Turn advance', () => {
    const P = table(); success(P.run({ t: 'royalMarriage', realm: 'france', deck: 'ADM' }));
    if (stage !== 'consent') success(answer(P, 'yes')); if (stage === 'second-draw') success(answer(P, 'yes'));
    const Q = reload(P); finishChoices(P, () => 'yes'); finishChoices(Q, () => 'yes'); assert.deepEqual(plain(Q.s), plain(P.s));
    assert.equal(P.s.mats[0].monarch.dip, 7); assert.equal(P.s.turn.seat, 1);
    for (const seat of [0, 1]) { assert.equal(P.s.hands[seat].length, 1); assert.equal(P.get('cardById')(P.s.hands[seat][0].id).deck, 'ADM'); }
});

for (const mode of ['actor-war', 'target-war', 'active-ally-war', 'faith', 'recipient-full', 'initiator-full', 'power', 'bot'])
    test('Paid relations reject ' + mode + ' without a partial action', () => {
        const P = table(); let cmd = { t: 'royalMarriage', realm: 'france' };
        if (mode.endsWith('war')) {
            const defender = mode === 'actor-war' ? 'austria' : mode === 'target-war' ? 'france' : 'milan';
            if (mode === 'active-ally-war') { P.s.mats[1].alliances = ['milan']; P.s.mats[1].activeAllies = ['milan']; }
            P.s.wars = [{ id: 'war', attacker: 'castile', defender }];
        }
        if (mode === 'faith') P.s.mats[1].religion = 'sunni';
        if (mode.endsWith('-full')) P.s.mats[mode === 'recipient-full' ? 1 : 0].marriages = ['milan', 'savoy', 'bohemia'];
        if (mode === 'power') P.s.mats[0].monarch.dip = 0;
        if (mode === 'bot') { bot(P, 1); cmd = { t: 'alliance', realm: 'france' }; }
        reject(P, cmd);
    });

test('Paid relations can use genuine fourth Cabinet tokens but can never retrieve a full supply', () => {
    const P = table(); full(P); for (const m of Object.values(P.s.mats)) m.ideas = ['DIP-IDEA-02'];
    success(P.run({ t: 'royalMarriage', realm: 'france' })); success(answer(P, 'yes')); finishChoices(P);
    assert.equal(P.s.mats[0].marriages.length, 4); assert.equal(P.s.mats[1].marriages.length, 4);
    P.s.turn.seat = 0; reject(P, { t: 'royalMarriage', realm: 'castile' });
});

test('Paid consent revalidates resources and faith; a failed answer leaves the saved question intact', () => {
    const P = table(); success(P.run({ t: 'royalMarriage', realm: 'france' }));
    P.s.mats[0].monarch.dip = 0; reject(P, command(P, 'yes'), 1);
    P.s.mats[0].monarch.dip = 8; P.s.mats[1].religion = 'sunni'; reject(P, command(P, 'yes'), 1);
    success(answer(P, 'no')); assert.equal(P.s.turn.seat, 0);
});

for (const [id, price] of [['salzburg', 1], ['bavaria', 2], ['bohemia', 3], ['denmark', 3]])
    test('Forge Alliance ' + id + ': printed half Tax cost capped at 3, Capital Influence, one Turn', () => {
        const P = table(), area = P.get('EUNpr').areaNames(P.s, id)[0]; inf(P, 0, area, 2);
        success(P.run({ t: 'forgeAlliance', realm: id })); assert.equal(P.s.mats[0].monarch.dip, 8 - price);
        assert.deepEqual(plain(P.s.mats[0].alliances), [id]); assert.equal(cubes(P, 0, area), 3); assert.equal(P.s.turn.seat, 1);
    });

test('Forge replaces an opponent only with strictly greater Influence, unlike Event Gain equality', () => {
    const P = table(); P.s.mats[1].alliances = ['bavaria']; inf(P, 0, 'BAVARIA & SWABIA', 2); inf(P, 1, 'BAVARIA & SWABIA', 2);
    assert.equal(P.get('allianceGainEligible')(P.s, P.s.mats[0], 'bavaria'), true);
    reject(P, { t: 'forgeAlliance', realm: 'bavaria' }); P.s.mats[0].influence[0].value = 3;
    success(P.run({ t: 'forgeAlliance', realm: 'bavaria' })); assert.deepEqual(plain(P.s.mats[1].alliances), []);
    assert.equal(cubes(P, 0, 'BAVARIA & SWABIA'), 3, 'shared Area already holds 5 cubes, no sixth');
    assert.equal(cubes(P, 1, 'BAVARIA & SWABIA'), 2); assert.deepEqual(plain(P.s.truces), []);
});

test('Forge Marriage Influence is not a cube and does not occupy the Area cap', () => {
    const P = table(); P.s.mats[0].marriages = [{ realm: 'bavaria', disputed: true }]; inf(P, 0, 'BAVARIA & SWABIA', 1); inf(P, 1, 'BAVARIA & SWABIA', 3);
    success(P.run({ t: 'forgeAlliance', realm: 'bavaria' })); assert.equal(cubes(P, 0, 'BAVARIA & SWABIA'), 2);
    assert.equal(P.s.mats[0].marriages[0].disputed, true);
});

test('Forge Distant NPR uses unspent Colonists as Influence and requires a Claim; no Influence is placed there', () => {
    const P = table(); P.s.mats[0].colonists = 2;
    reject(P, { t: 'forgeAlliance', realm: 'aztec' }); P.s.mats[0].claims = ['MEXICO'];
    success(P.run({ t: 'forgeAlliance', realm: 'aztec' })); assert.equal(P.s.mats[0].colonists, 2);
    assert.equal(cubes(P, 0, 'MEXICO'), 0); assert.equal(P.s.mats[0].monarch.dip, 7);
});

for (const mode of ['active', 'full', 'actor-war', 'target-war', 'vassal']) test('Forge guards ' + mode, () => {
    const P = table(); inf(P, 0, 'BAVARIA & SWABIA', 4);
    if (mode === 'active') { P.s.mats[1].alliances = ['bavaria']; P.s.mats[1].activeAllies = ['bavaria']; }
    if (mode === 'full') P.s.mats[0].alliances = ['milan', 'savoy', 'bohemia'];
    if (mode.endsWith('war')) P.s.wars = [{ id: 'w', attacker: mode === 'actor-war' ? 'austria' : 'bavaria', defender: 'castile' }];
    if (mode === 'vassal') P.s.nprOverlords = { bavaria: 'france' };
    reject(P, { t: 'forgeAlliance', realm: 'bavaria' });
});

test('DIP-04 Royal Marriage plays its actual NPR effect and costs 1 DIP without a PR card reward', () => {
    const P = table(), cmd = card(P, 'DIP-04-1'); inf(P, 0, 'BAVARIA & SWABIA', 1);
    // One variant with a Realm target: the 3D map lights up the candidates and
    // the pick is a click on that Realm, not a wall of variant buttons.
    const play = view(P, 0).hand[0].play;
    assert.equal(play.variants.length, 1); assert.equal(play.variants[0].id, 'relation');
    assert.ok(play.variants[0].choices[0].options.includes('bavaria'));
    success(P.run({ ...cmd, reward: 'relation', targets: { realm: ['bavaria'] } })); assert.deepEqual(plain(P.s.mats[0].marriages), ['bavaria']);
    assert.equal(P.s.mats[0].monarch.dip, 7); assert.equal(P.s.hands[0].length, 0); assert.equal(P.s.turn.seat, 1);
    assert.equal(P.s.decks.DIP.discard.filter(id => id === 'DIP-04-1').length, 1); assert.equal(cubes(P, 0, 'BAVARIA & SWABIA'), 1);
});

test('DIP-04 allows own Vassal and at-War partners but not a PR, foreign Vassal, missing Influence or full supply', () => {
    const P = table(), cmd = card(P, 'DIP-04-1');
    reject(P, { ...cmd, realm: 'france' }); reject(P, { ...cmd, realm: 'bavaria' });
    P.s.mats[0].vassals = P.get('EUNpr').provinces(P.s, 'bavaria').map(r => ({ ...r, realm: 'bavaria' }));
    inf(P, 0, 'BAVARIA & SWABIA', 1); P.s.wars = [{ id: 'w', attacker: 'austria', defender: 'castile' }];
    success(P.run({ ...cmd, realm: 'bavaria' })); assert.ok(P.s.mats[0].marriages.includes('bavaria'));
});

for (const discount of [false, true]) test('DIP-03 New Alliance resolves removal, placement and transfer; Spy Network discount=' + discount, () => {
    const P = table(), cmd = card(P, 'DIP-03-1'); inf(P, 1, 'BAVARIA & SWABIA', 2); P.s.mats[1].alliances = ['bavaria'];
    if (discount) P.s.mats[0].display = [{ id: 'DIP-05-1', uses: 3, used: 0 }];
    const expected = discount ? 3 : 4;
    assert.equal(view(P, 0).hand[0].price.power.dip, expected);
    success(P.run({ ...cmd, reward: 'relation', targets: { realm: ['bavaria'] } })); assert.equal(P.s.mats[0].monarch.dip, 8 - expected); assert.equal(P.s.mats[0].ducats, 28);
    assert.equal(P.s.turn.seat, 0);
    // The removal takes every cube the stage states (§16.3), so it resolved
    // with the play itself; what waits is the placement.
    assert.equal(P.s.contentEvent.question.task.step.stage, 'add');
    const Q = reload(P); const finish = X => success(answer(X, 'resolve', { pick: ['BAVARIA & SWABIA', 'BAVARIA & SWABIA'] })); finish(P); finish(Q);
    assert.deepEqual(plain(P.s), plain(Q.s)); assert.equal(P.s.contentEvent, null); assert.equal(P.s.turn.seat, 1);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['bavaria']); assert.deepEqual(plain(P.s.mats[1].alliances), []);
    assert.equal(cubes(P, 0, 'BAVARIA & SWABIA'), 2); assert.equal(cubes(P, 1, 'BAVARIA & SWABIA'), 0);
    assert.equal(P.s.hands[0].length, 0); assert.equal(P.s.decks.DIP.discard.filter(id => id === 'DIP-03-1').length, 1);
});

for (const mode of ['war', 'full', 'tie', 'active']) test('DIP-03 still resolves cubes but cannot gain an illegal Alliance: ' + mode, () => {
    const P = table(), cmd = card(P, 'DIP-03-1');
    if (mode === 'war') P.s.wars = [{ id: 'w', attacker: 'austria', defender: 'castile' }];
    if (mode === 'full') P.s.mats[0].alliances = ['milan', 'savoy', 'bohemia'];
    if (mode === 'tie') { inf(P, 1, 'BAVARIA & SWABIA', 2); P.s.mats[1].marriages = ['bavaria', 'salzburg']; }
    if (mode === 'active') { P.s.mats[1].alliances = ['bavaria']; P.s.mats[1].activeAllies = ['bavaria']; }
    success(P.run({ ...cmd, realm: 'bavaria' })); finishChoices(P);
    assert.ok(!P.s.mats[0].alliances.includes('bavaria')); assert.equal(cubes(P, 0, 'BAVARIA & SWABIA'), 2);
    if (mode === 'active') assert.ok(P.s.mats[1].alliances.includes('bavaria'));
});

test('DIP-03 choices reject foreign seats, excess cubes, unrelated Areas and stale cube counts atomically', () => {
    // One cube beyond the card's cost keeps the removal a form to reject (§16.3
    // resolves only the saturated answer).
    const P = table(), cmd = card(P, 'DIP-03-1'); inf(P, 1, 'BAVARIA & SWABIA', 3);
    success(P.run({ ...cmd, realm: 'bavaria' }));
    const pick = Array(2).fill(JSON.stringify(['france', 'BAVARIA & SWABIA']));
    reject(P, command(P, 'resolve', { targets: { pick } }), 1);
    reject(P, command(P, 'resolve', { targets: { pick: [...pick, pick[0]] } }));
    reject(P, command(P, 'resolve', { targets: { pick: ['SEINE', 'SEINE'] } }));
    P.s.mats[1].influence[0].value = 1; reject(P, command(P, 'resolve', { targets: { pick } }));
});

test('111-2B free Forge is the real NPR Action: strict replacement, printed 4 Ducats, no DIP and no extra Turn', () => {
    const P = table(['netherlands', 'france', 'castile']); inf(P, 0, 'BOHEMIA', 2); P.s.mats[0].monarch.dip = 0;
    beginEvent(P, '111-2', 'B'); success(answer(P, 'yes')); success(answer(P, '0')); success(answer(P, 'yes'));
    const q = P.s.contentEvent.question; assert.equal(q.kind, 'action');
    assert.equal(P.R.pendingEventView(P.s, 0).decision.variants.find(v => v.id === 'perform').action.command, 'forgeAlliance');
    success(answer(P, 'perform', null, { t: 'forgeAlliance', realm: 'bohemia' })); finishChoices(P);
    assert.equal(P.s.mats[0].monarch.dip, 0); assert.equal(P.s.mats[0].ducats, 26); assert.ok(P.s.mats[0].alliances.includes('bohemia'));
    assert.equal(P.s.turn.seat, 1); assert.equal(P.s.mats[0].eventsTaken, 1);
});

test('Cabinet Research grants optional same-State-Religion NPR Marriage, new capacity and no second Turn or payment', () => {
    const P = table(); P.s.mats[0].marriages = ['milan', 'savoy', 'bohemia'];
    const book = P.get('ideaDisplay')(P.s); if (!book.display.dip.includes('DIP-IDEA-02')) book.display.dip.push('DIP-IDEA-02');
    const price = P.get('ideaFace')('DIP-IDEA-02').cost; success(P.run({ t: 'research', idea: 'DIP-IDEA-02' }));
    assert.equal(P.s.turn.seat, 1); assert.equal(P.s.contentEvent.question.seat, 0);
    assert.equal(P.R.relationSupply(P.s, P.s.mats[0], 'marriage').limit, 4);
    const q = P.s.contentEvent.question; assert.ok(q.choices.some(c => c.id === 'bavaria')); assert.ok(!q.choices.some(c => c.id === 'ottomans'));
    const Q = reload(P); for (const X of [P, Q]) success(answer(X, 'resolve', { pick: ['bavaria'] }));
    assert.deepEqual(plain(P.s), plain(Q.s)); assert.equal(P.s.mats[0].monarch.dip, 8 - price); assert.equal(P.s.turn.seat, 1);
    assert.equal(P.s.mats[0].marriages.length, 4); assert.equal(P.s.contentEvent, null);
});

test('Bot chart rejects PR relations, wrong faith and active transfers; Marriage uses Cabinet physical supply', () => {
    const P = table(); bot(P, 0); P.s.mats[0].ideas = ['DIP-IDEA-02']; P.s.mats[0].marriages = ['milan', 'savoy', 'bohemia'];
    reject(P, { t: 'botAlliance', realm: 'france' }); reject(P, { t: 'botMarriage', realm: 'ottomans' });
    success(P.run({ t: 'botMarriage', realm: 'bavaria' })); assert.equal(P.s.mats[0].marriages.length, 4);
    P.s.mats[1].alliances = ['bavaria']; P.s.mats[1].activeAllies = ['bavaria']; inf(P, 0, 'BAVARIA & SWABIA', 5);
    reject(P, { t: 'botAlliance', realm: 'bavaria' });
});

for (const id of ['DIP-03-1', 'DIP-04-1']) test(id + ' cannot spend uncollected future Monarch income', () => {
    const P = table(), cmd = card(P, id); inf(P, 0, 'BAVARIA & SWABIA', 2); P.s.mats[0].monarch.dip = 0;
    assert.equal(view(P, 0).hand[0].canPlay, false); reject(P, { ...cmd, realm: 'bavaria' });
});

test('107-2B: both printed Marriages, player chooses ONE Realm for Disputed Succession, printed DIP and no PR draw', () => {
    const P = table(['poland', 'france', 'castile']); beginEvent(P, '107-2', 'B');
    // Both printed marriages are mandatory and have exactly two legal targets,
    // so the selector is resolved automatically; only the succession remains.
    assert.equal(P.s.contentEvent.question.task.step.op, 'succession'); assert.equal(P.s.contentEvent.question.count, 1);
    success(answer(P, 'resolve', { pick: ['hungary'] })); finishChoices(P);
    assert.deepEqual(plain(P.s.mats[0].marriages), ['bohemia', { realm: 'hungary', disputed: true }]);
    assert.equal(P.s.mats[0].monarch.dip, 10); assert.equal(P.s.hands[0].length, 0); assert.equal(P.s.turn.seat, 1);
});

test('Event Marriage with own Vassal has real Areas and can satisfy an NPR target selector', () => {
    const P = table(); P.s.mats[0].vassals = P.get('EUNpr').provinces(P.s, 'bavaria').map(p => ({ ...p, realm: 'bavaria' }));
    script(P, [marriage(['bavaria'])]); assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.mats[0].marriages), ['bavaria']);
});

test('Cabinet reward inside a saved script runs once, before the next effect, and rejects a changed target faith', () => {
    const P = table(); P.s.mats[0].marriages = ['milan', 'savoy', 'bohemia'];
    const book = P.get('ideaDisplay')(P.s); if (!book.display.dip.includes('DIP-IDEA-02')) book.display.dip.push('DIP-IDEA-02');
    script(P, [{ op: 'research', idea: 'Cabinet', id: 'DIP-IDEA-02', values: {} }, { op: 'gain', values: { mil: 1 } }]);
    assert.equal(P.s.contentEvent.question.task.step.type, 'marriage'); assert.equal(P.s.mats[0].monarch.mil, 8);
    const Q = reload(P); P.s.areaFaiths['BAVARIA & SWABIA'] = 'protestant'; reject(P, command(P, 'resolve', { targets: { pick: ['bavaria'] } }));
    success(answer(Q, 'resolve', { pick: ['bavaria'] })); assert.equal(Q.s.contentEvent, null);
    assert.equal(Q.s.mats[0].ideas.filter(id => id === 'DIP-IDEA-02').length, 1); assert.equal(Q.s.mats[0].marriages.length, 4);
    assert.equal(Q.s.mats[0].monarch.mil, 9); assert.equal(Q.s.turn.seat, 0);
});

test('Scenario Marriage gates also apply to combined paid offers and Action Cards', () => {
    const P = table(['netherlands', 'france', 'castile']); P.s.opts.scenario = 'S1-02';
    P.s.mats[0].ruler = { name: 'Estates-General' };
    reject(P, { t: 'alliance', realm: 'france', marriage: true });
    inf(P, 0, 'BAVARIA & SWABIA', 2); const cmd = card(P, 'DIP-04-1'); reject(P, { ...cmd, realm: 'bavaria' });
});

test('DIP-04 foreign Vassal/full supply and New Alliance shared cube limits are enforced by the same private forms', () => {
    const P = table(), cmd = card(P, 'DIP-04-1'); inf(P, 0, 'BAVARIA & SWABIA', 2);
    P.s.mats[0].marriages = ['milan', 'savoy', 'bohemia']; reject(P, { ...cmd, realm: 'bavaria' });
    P.s.mats[0].marriages = []; P.s.mats[1].vassals = P.get('EUNpr').provinces(P.s, 'bavaria').map(p => ({ ...p, realm: 'bavaria' }));
    reject(P, { ...cmd, realm: 'bavaria' }); assert.ok(!view(P, 0).hand[0].play.variants.some(v => v.id === 'bavaria'));
    const Q = table(), next = card(Q, 'DIP-03-1'); inf(Q, 0, 'BAVARIA & SWABIA', 3); inf(Q, 1, 'BAVARIA & SWABIA', 2);
    success(Q.run({ ...next, realm: 'bavaria' })); success(answer(Q, 'resolve', { pick: Array(2).fill(JSON.stringify(['france', 'BAVARIA & SWABIA'])) }));
    // Both remaining free slots in the area take the placement (§16.3), so the
    // rest of the card resolved with the removal itself.
    assert.equal(Q.s.contentEvent, null);
    assert.equal(cubes(Q, 0, 'BAVARIA & SWABIA'), 5); assert.equal(cubes(Q, 1, 'BAVARIA & SWABIA'), 0);
});

test('An Event Vassal grant keeps the Overlord Marriage but removes every foreign token, including Disputed Succession', () => {
    const P = table(); P.s.mats[0].marriages = ['salzburg'];
    P.s.mats[1].marriages = [{ realm: 'salzburg', disputed: true }, { realm: 'milan', disputed: true }];
    P.s.mats[2].marriages = ['salzburg'];
    script(P, [{ op: 'province', kind: 'vassal', selector: { kind: 'provinces', owner: 'salzburg' }, count: 'all' }]);
    assert.equal(P.s.contentEvent, null); assert.ok(P.s.mats[0].vassals.some(v => v.realm === 'salzburg'));
    assert.deepEqual(plain(P.s.mats[0].marriages), ['salzburg']);
    assert.deepEqual(plain(P.s.mats[1].marriages), [{ realm: 'milan', disputed: true }]); assert.deepEqual(plain(P.s.mats[2].marriages), []);
    assert.equal(P.s.mats[1].monarch.dip, 8); assert.deepEqual(plain(P.s.truces), []);
});
