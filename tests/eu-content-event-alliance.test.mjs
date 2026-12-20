// §16.3 / §11.3: Gain Alliance is not the paid Forge Action and is not a
// forced endAlliance. Genuine cards exercise consent, physical tokens and
// their linked benefits; synthetic continuations isolate legacy saves/Bots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, plain, success, reject } from './eu-content-support.mjs';

function table(realms = ['netherlands', 'france', 'castile']) {
    const P = contentTable(realms); P.s.turn.age = 2;
    for (const m of Object.values(P.s.mats)) {
        for (const k of ['alliances', 'activeAllies', 'influence', 'ideas', 'armies', 'units']) m[k] = [];
        Object.assign(m, { emperor: false, monarch: { adm: 5, dip: 5, mil: 5 }, stability: 0, prestige: 0,
            religion: m.id === 'france' ? 'protestant' : 'catholic', alliedUnits: 0, alliedManpower: 0, alliedStrength: {} });
    }
    P.s.wars = []; P.s.warSeq = 0; return P;
}
function fullBoth(P) {
    P.s.mats[0].alliances = ['castile', 'denmark', 'portugal']; P.s.mats[2].alliances = [P.s.mats[0].id];
    P.s.mats[1].alliances = ['milan', 'savoy', 'venice'];
}
function bot(P, seat) { const m = P.s.mats[seat]; m.bot = true; m.botPower = 8; m.botSpent = 2; P.s.bots[seat] = { realm: m.id, level: 'normal' }; }
function start(P, seat = 0) { beginEvent(P, '211-1', 'A', seat); }
function offer(P) { success(answer(P, 'yes')); }
function consent(P) { assert.match(P.R.pendingEventView(P.s, P.s.contentEvent.question.seat).decision.text, /принять предложение/); success(answer(P, 'yes')); }
function command(P, reward, extra = {}) { return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward, ...extra }; }
function view(P, seat) { return P.get('EUView').build(P.s, seat); }
function diplomacy(P) { return plain({ mats: Object.fromEntries(Object.entries(P.s.mats).map(([seat, m]) => [seat,
    Object.fromEntries(['alliances', 'activeAllies', 'alliedUnits', 'alliedManpower', 'alliedStrength', 'influence', 'ducats', 'stability', 'prestige', 'monarch', 'armies', 'units'].map(k => [k, m[k]]))])), wars: P.s.wars, truces: P.s.truces }); }
function outcome(P) { return P.s.log.findLast(l => l.kind === 'event').data; }
function gains(P) { return outcome(P).steps.filter(s => s.op === 'relationCommit'); }
function reload(P) {
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    return { ...P, s: save.state, run: (cmd, seat = 0) => P.R.apply(save.state, cmd, { seat }) };
}
function done(P, allied = true, from = 0, to = 1) {
    assert.equal(P.s.contentEvent, null);
    assert.equal(P.s.mats[from].alliances.includes(P.s.mats[to].id), allied);
    assert.equal(P.s.mats[to].alliances.includes(P.s.mats[from].id), allied);
}
function script(P, steps, who = P.s.mats[0].id) {
    P.s.contentEvent = { version: 2, source: 'scenario', id: 'TEST:alliance', title: 'Gain Alliance', actor: 0,
        qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [], tasks: steps.map(step => ({ step, who, scope: 'root' })) };
    success(P.get('scriptRun')(P.s));
}
function legacyPicker(P) {
    const q = P.s.contentEvent.question, s = plain(q.task.step); assert.equal(s.op, 'relationCommit');
    for (const k of ['retrieve', 'confirmed', 'selector', 'save', 'label']) delete s[k];
    const choices = P.s.mats[q.seat].alliances.map(id => ({ id, label: 'Заменить ' + id,
        steps: [{ op: 'removeRelation', type: 'alliance', target: id }, plain(s)] }));
    q.task.step = { op: 'choice', choices }; q.choices = choices; return q;
}

test('211-1A: recipient consent places reciprocal tokens and only then grants Netherlands the extra MIL', () => {
    const P = table(); start(P); const before = diplomacy(P); assert.equal(P.s.mats[0].monarch.mil, 7);
    offer(P); assert.deepEqual(diplomacy(P), before); assert.equal(P.s.contentEvent.question.seat, 1);
    consent(P); done(P); assert.equal(P.s.mats[0].monarch.mil, 8); assert.equal(P.s.mats[1].monarch.mil, 5);
    assert.deepEqual(plain(gains(P)), [{ op: 'relationCommit', from: 'netherlands', target: 'france', type: 'alliance', retrieved: [] }]);
    for (const seat of [0, 1]) for (const key of ['ducats', 'stability', 'prestige']) assert.equal(P.s.mats[seat][key], before.mats[seat][key]);
    assert.equal(P.s.mats[0].monarch.dip, before.mats[0].monarch.dip, 'no ordinary Forge DIP charge');
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.turn.seat, 1);
});

test('211-1A: a nonhost proposer and passed nonhost recipient have private decisions; host/spectator cannot consent', () => {
    const P = table(['castile', 'netherlands', 'france']); P.s.mats[2].hasPassed = true; start(P, 1);
    for (const seat of [-1, 0, 2]) { assert.equal(view(P, seat).eventResolution.decision, undefined); reject(P, command(P, 'yes'), seat); }
    offer(P); assert.equal(P.s.contentEvent.question.seat, 2);
    for (const seat of [-1, 0, 1]) { assert.equal(view(P, seat).eventResolution.decision, undefined); reject(P, command(P, 'yes'), seat); }
    consent(P); done(P, true, 1, 2); assert.equal(P.s.mats[2].hasPassed, true);
});

for (const stage of ['offer', 'consent', 'first-token', 'second-token']) test('211-1A: declining at ' + stage + ' preserves every old Alliance and gives no acceptance bonus', () => {
    const P = table(); fullBoth(P); start(P); const before = diplomacy(P);
    if (stage !== 'offer') offer(P);
    if (['first-token', 'second-token'].includes(stage)) consent(P);
    if (stage === 'second-token') success(answer(P, 'castile'));
    assert.deepEqual(diplomacy(P), before); success(answer(P, 'no')); done(P, false);
    assert.deepEqual(diplomacy(P), before); assert.deepEqual(plain(gains(P)), []);
});

test('211-1A: both token plans commit together, including the reciprocal old PR token, with no penalties', () => {
    const P = table(); fullBoth(P); P.s.mats[0].influence = [{ area: 'CASTILE', value: 3 }];
    start(P); offer(P); consent(P); const before = diplomacy(P);
    assert.equal(P.s.contentEvent.question.seat, 0); reject(P, command(P, 'castile'), 1);
    success(answer(P, 'castile')); assert.deepEqual(diplomacy(P), before);
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(view(P, 0).eventResolution.decision, undefined);
    reject(P, command(P, 'milan')); success(answer(P, 'milan')); done(P);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['denmark', 'portugal', 'france']);
    assert.deepEqual(plain(P.s.mats[1].alliances), ['savoy', 'venice', 'netherlands']); assert.deepEqual(plain(P.s.mats[2].alliances), []);
    assert.deepEqual(plain(gains(P)[0].retrieved), [{ realm: 'netherlands', ally: 'castile' }, { realm: 'france', ally: 'milan' }]);
    for (const seat of [0, 1, 2]) for (const key of ['prestige', 'stability', 'influence']) assert.deepEqual(plain(P.s.mats[seat][key]), before.mats[seat][key]);
    assert.deepEqual(plain(P.s.truces), before.truces);
});

for (const stage of ['offer', 'consent', 'first-token', 'second-token']) test('211-1A save/reload at ' + stage + ': same private view, same result and no replayed token/bonus', () => {
    const P = table(); fullBoth(P); start(P);
    if (stage !== 'offer') offer(P); if (['first-token', 'second-token'].includes(stage)) consent(P);
    if (stage === 'second-token') success(answer(P, 'castile'));
    const Q = reload(P); for (const seat of [-1, 0, 1, 2]) assert.deepEqual(plain(view(P, seat)), plain(view(Q, seat)));
    let last;
    for (let i = 0; P.s.contentEvent && i < 6; i++) {
        const q = P.s.contentEvent.question, reward = q.task.step.op === 'relationCommit' ? q.choices.find(c => c.id !== 'no').id : 'yes';
        last = { cmd: command(P, reward), seat: q.seat }; success(P.run(last.cmd, last.seat)); success(Q.run(last.cmd, last.seat));
        assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    }
    done(P); done(Q); assert.equal(P.s.mats[0].monarch.mil, 8); assert.equal(gains(P).length, 1);
    reject(P, last.cmd, last.seat); reject(Q, last.cmd, last.seat);
});

for (const owner of [0, 1]) test('Cabinet gives Event recipient ' + owner + ' a fourth token, not a needless retrieval', () => {
    const P = table(); P.s.mats[owner].alliances = ['milan', 'savoy', 'venice']; P.s.mats[owner].ideas = ['DIP-IDEA-02'];
    start(P); offer(P); consent(P); done(P); assert.equal(P.s.mats[owner].alliances.length, 4); assert.deepEqual(plain(gains(P)[0].retrieved), []);
});

test('Cabinet cannot invent a fifth Alliance: the recipient chooses at four and still has four afterwards', () => {
    const P = table(); P.s.mats[1].alliances = ['milan', 'savoy', 'venice', 'denmark']; P.s.mats[1].ideas = ['DIP-IDEA-02'];
    start(P); offer(P); consent(P); assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'milan')); done(P);
    assert.equal(P.s.mats[1].alliances.length, 4); assert.equal(P.s.mats[1].alliances.includes('milan'), false);
});

test('mixed saved Active Ally tokens are not retrievable; a free Event Gain does not require its beneficiary to be at Peace', () => {
    const P = table(), m = P.s.mats[0]; m.alliances = ['milan', 'savoy', 'denmark']; m.activeAllies = ['milan', { realm: 'savoy', strength: 4 }];
    P.s.wars = [{ id: 'separate', attacker: 'netherlands', defender: 'castile' }];
    start(P); offer(P); consent(P); const before = diplomacy(P);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['no', 'denmark']);
    reject(P, command(P, 'milan')); reject(P, command(P, 'savoy')); success(answer(P, 'denmark')); done(P);
    assert.deepEqual(plain(m.activeAllies), before.mats[0].activeAllies); assert.deepEqual(plain(P.s.wars), before.wars);
    assert.deepEqual(plain(m.units), before.mats[0].units);
});

test('310-1B in S1-05: Castile cannot retrieve its permanent Aragon token to accept Portugal', () => {
    const P = table(['portugal', 'castile', 'france']); P.s.opts.scenario = 'S1-05'; P.s.turn.age = 3;
    P.s.mats[1].alliances = ['aragon', 'denmark', 'milan']; beginEvent(P, '310-1', 'B'); consent(P);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['no', 'denmark', 'milan']);
    reject(P, command(P, 'aragon'), 1); success(answer(P, 'denmark')); done(P);
    assert.ok(P.s.mats[1].alliances.includes('aragon'));
});

for (const owner of [0, 1]) test('no free/retrievable token for owner ' + owner + ' filters the Event target instead of inventing a fourth token', () => {
    const P = table(); P.s.mats[owner].alliances = ['milan', 'savoy', 'denmark']; P.s.mats[owner].activeAllies = ['milan', 'savoy', 'denmark'];
    start(P); offer(P); done(P, false); assert.equal(P.s.mats[owner].alliances.length, 3); assert.equal(P.s.mats[0].monarch.mil, 7);
});

test('legacy overfull Alliance supply is neither silently repaired nor enlarged, with or without Cabinet', () => {
    for (const cabinet of [false, true]) {
        const P = table(); P.s.mats[1].alliances = ['milan', 'savoy', 'denmark', 'venice', ...(cabinet ? ['salzburg'] : [])];
        if (cabinet) P.s.mats[1].ideas = ['DIP-IDEA-02']; const old = plain(P.s.mats[1].alliances);
        start(P); offer(P); done(P, false); assert.deepEqual(plain(P.s.mats[1].alliances), old);
    }
});

test('an existing Alliance is not offered again, duplicated or rewarded as a new acceptance', () => {
    const P = table(); P.s.mats[0].alliances = ['france']; P.s.mats[1].alliances = ['netherlands'];
    start(P); offer(P); done(P); assert.equal(P.s.mats[0].alliances.length, 1); assert.equal(P.s.mats[1].alliances.length, 1);
    assert.equal(P.s.mats[0].monarch.mil, 7); assert.equal(gains(P).length, 0);
});

for (const mode of ['war', 'vassal', 'annexed', 'retired', 'less-influence', 'active-ally-war']) test('101-2A ignores an ineligible named NPR target (' + mode + ') without terminating another Alliance', () => {
    const P = table(['austria', 'france', 'castile']); P.s.turn.age = 1;
    const target = 'florence', oldOwner = P.s.mats[2]; oldOwner.alliances = [target];
    if (mode === 'war') P.s.wars = [{ id: 'florence-war', attacker: 'florence', defender: 'castile' }];
    if (mode === 'vassal') {
        const t = P.get('EUNpr').provinces(P.s, target)[0]; P.s.mats[0].vassals.push({ name: t.name, area: t.area, size: t.size, capital: false, unrest: false });
    }
    if (mode === 'annexed') for (const t of P.get('EUNpr').provinces(P.s, target)) P.s.mats[0].towns.push({ name: t.name, area: t.area, size: t.size, capital: false, unrest: false });
    if (mode === 'retired') P.s.retired = [{ realm: target }];
    if (mode === 'less-influence') oldOwner.influence = [{ area: 'CENTRAL ITALY', value: 2 }];
    if (mode === 'active-ally-war') { oldOwner.activeAllies = [{ realm: target, strength: 4 }]; P.s.wars = [{ id: 'implicit-war', attacker: 'castile', defender: 'austria' }]; }
    const before = plain({ wars: P.s.wars, allies: oldOwner.alliances, active: oldOwner.activeAllies });
    beginEvent(P, '101-2', 'A'); assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[1].alliances.includes(target), false);
    assert.deepEqual(plain({ wars: P.s.wars, allies: oldOwner.alliances, active: oldOwner.activeAllies }), before); assert.equal(gains(P).length, 0);
});

test('101-2A: equal Influence suffices to replace a peaceful NPR Alliance, without asking a fictitious NPR seat or penalizing the old owner', () => {
    const P = table(['austria', 'france', 'castile']); P.s.turn.age = 1; P.s.mats[2].alliances = ['florence'];
    for (const seat of [1, 2]) P.s.mats[seat].influence = [{ area: 'CENTRAL ITALY', value: 2 }]; const before = diplomacy(P);
    beginEvent(P, '101-2', 'A'); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.mats[1].alliances), ['florence']); assert.deepEqual(plain(P.s.mats[2].alliances), []);
    for (const key of ['monarch', 'influence', 'stability', 'prestige']) assert.deepEqual(plain(P.s.mats[2][key]), before.mats[2][key]);
    assert.deepEqual(plain(P.s.truces), before.truces); assert.equal(gains(P).length, 1);
});

for (const active of [false, true]) test('211-1A: target PR at War ' + (active ? 'through its Active NPR' : 'directly') + ' is not eligible; the War is not ended to manufacture a target', () => {
    const P = table(); P.s.wars = [{ id: 'target-war', attacker: 'castile', defender: active ? 'milan' : 'france' }];
    if (active) { P.s.mats[1].alliances = ['milan']; P.s.mats[1].activeAllies = ['milan']; }
    const wars = plain(P.s.wars); start(P); offer(P); done(P, false); assert.deepEqual(plain(P.s.wars), wars); assert.equal(gains(P).length, 0);
});

test('a supported replaceAny exception bypasses only rival Influence, never the independent/peaceful target rule', () => {
    for (const atWar of [false, true]) {
        const P = table(); P.s.mats[2].alliances = ['florence']; P.s.mats[2].influence = [{ area: 'CENTRAL ITALY', value: 5 }];
        if (atWar) P.s.wars = [{ id: 'npr', attacker: 'florence', defender: 'castile' }];
        script(P, [{ op: 'relation', type: 'alliance', selector: { kind: 'realms', ids: ['florence'] }, replaceAny: true }]);
        assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[0].alliances.includes('florence'), !atWar);
        assert.equal(P.s.mats[2].alliances.includes('florence'), atWar);
    }
});

test('S1-05 permanent Castile–Aragon NPR Alliance cannot be stolen even with sufficient Influence or replaceAny', () => {
    for (const replaceAny of [false, true]) {
        const P = table(['france', 'castile']); P.s.opts.scenario = 'S1-05'; P.s.mats[1].alliances = ['aragon'];
        P.s.mats[0].influence = P.get('EUNpr').areaNames(P.s, 'aragon').map(area => ({ area, value: 5 }));
        script(P, [{ op: 'relation', type: 'alliance', selector: { kind: 'realms', ids: ['aragon'] }, replaceAny }]);
        assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.mats[1].alliances), ['aragon']); assert.deepEqual(plain(P.s.mats[0].alliances), []);
    }
});

test('a stale Active NPR flag without a live War row is not treated as an ordinary opponent token to steal', () => {
    const P = table(['austria', 'france', 'castile']); P.s.turn.age = 1;
    P.s.mats[2].alliances = ['florence']; P.s.mats[2].activeAllies = [{ realm: 'florence', strength: 4 }];
    const before = diplomacy(P); beginEvent(P, '101-2', 'A'); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.mats[2].alliances), before.mats[2].alliances); assert.deepEqual(plain(P.s.mats[2].activeAllies), before.mats[2].activeAllies);
    assert.equal(P.s.mats[1].alliances.includes('florence'), false);
});

for (const actor of [0, 1]) test('212-1A: Papal Claims feed the ' + (actor ? 'same' : 'other Active') + ' player\'s Alliance and remain bound through saved retrieval', () => {
    const P = table(['france', 'papal-states', 'austria']);
    for (const [name, area] of [['Parma', 'LOMBARDY'], ['Pisa', 'CENTRAL ITALY']]) P.s.mats[0].towns.push({ name, area, size: 'small', capital: false, unrest: false });
    for (const m of Object.values(P.s.mats)) m.claims = [];
    P.s.mats[actor].alliances = ['castile', 'denmark', 'portugal']; const cash = P.s.mats[1].ducats;
    beginEvent(P, '212-1', 'A', actor); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'resolve', { pick: ['CENTRAL ITALY', 'LOMBARDY'] }));
    assert.equal(P.s.contentEvent.question.seat, actor); assert.equal(P.s.contentEvent.question.task.step.op, 'relation');
    assert.ok(P.s.contentEvent.question.choices.some(c => c.id === 'florence')); assert.ok(P.s.contentEvent.question.choices.some(c => c.id === 'milan'));
    success(answer(P, 'resolve', { pick: ['florence'] }));
    assert.equal(P.s.contentEvent.question.task.step.op, 'relationCommit');
    assert.deepEqual(plain(P.s.contentEvent.question.task.step.selector.areas), ['CENTRAL ITALY', 'LOMBARDY']);
    const Q = reload(P); success(answer(P, 'denmark')); success(answer(Q, 'denmark')); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(plain(P.s.mats[1].claims), ['CENTRAL ITALY', 'LOMBARDY']); assert.deepEqual(plain(P.s.mats[0].claims), []);
    assert.equal(P.s.mats[1].ducats, cash + 5); assert.deepEqual(plain(P.s.mats[actor].alliances), ['castile', 'portugal', 'florence']);
    assert.equal(gains(P).length, 1); assert.equal(gains(P)[0].from, P.s.mats[actor].id);
});

test('401-1A remembers both successfully gained NPRs across a saved retrieval and offers Influence in BOTH Areas', () => {
    const P = table(['austria', 'france', 'castile']); P.s.turn.age = 4; P.s.mats[0].alliances = ['denmark', 'portugal'];
    beginEvent(P, '401-1', 'A'); offer(P); success(answer(P, 'resolve', { pick: ['bavaria', 'bohemia'] }));
    assert.equal(P.s.contentEvent.question.task.step.op, 'relationCommit'); assert.ok(P.s.mats[0].alliances.includes('bavaria'));
    const Q = reload(P); success(answer(P, 'denmark')); success(answer(Q, 'denmark'));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    const q = P.s.contentEvent.question; assert.equal(q.task.step.op, 'influence');
    assert.deepEqual(plain(q.choices.map(c => c.id).sort()), ['BAVARIA & SWABIA', 'BOHEMIA']);
    assert.deepEqual(plain(P.s.contentEvent.memory[q.task.scope].allies), ['bavaria', 'bohemia']);
    success(answer(P, 'resolve', { pick: ['BAVARIA & SWABIA', 'BOHEMIA'] })); success(answer(Q, 'resolve', { pick: ['BAVARIA & SWABIA', 'BOHEMIA'] }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.contentEvent, null);
    assert.equal(P.s.mats[0].monarch.dip, 3); assert.equal(gains(P).length, 2);
});

test('401-1A does not treat a refused second retrieval as a gained NPR for its linked Influence', () => {
    const P = table(['austria', 'france', 'castile']); P.s.turn.age = 4; P.s.mats[0].alliances = ['denmark', 'portugal'];
    beginEvent(P, '401-1', 'A'); offer(P); success(answer(P, 'resolve', { pick: ['bohemia', 'bavaria'] }));
    success(answer(P, 'no')); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['denmark', 'portugal', 'bohemia']);
    assert.deepEqual(plain(P.s.mats[0].influence), [{ area: 'BOHEMIA', value: 2 }]); assert.equal(gains(P).length, 1);
    assert.equal(P.s.mats[0].monarch.dip, 3, 'the printed offer cost is paid once, not refunded or charged twice');
});

test('401-2A resolves recipients clockwise from the Active player, not in the order sent by the client; refusal has no both-party reward', () => {
    const P = table(['castile', 'austria', 'france', 'portugal']); P.s.turn.age = 4;
    beginEvent(P, '401-2', 'A', 1); offer(P); success(answer(P, 'resolve', { pick: ['castile', 'france'] }));
    assert.equal(P.s.contentEvent.question.seat, 2); consent(P);
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'no')); done(P, true, 1, 2);
    assert.deepEqual(plain([P.s.mats[0].stability, P.s.mats[1].stability, P.s.mats[2].stability]), [0, 1, 1]);
    assert.equal(gains(P).length, 1);
});

for (const accept of [false, true]) test('414-2B token plans gate BOTH MIL bonuses and the free Activation (' + accept + ')', () => {
    const P = table(['venice', 'france', 'castile']); P.s.turn.age = 4; fullBoth(P);
    P.s.mats[1].alliances = ['milan', 'savoy', 'bohemia'];
    beginEvent(P, '414-2', 'B'); offer(P); consent(P); const before = diplomacy(P); success(answer(P, 'castile'));
    assert.equal(P.s.contentEvent.question.seat, 1); assert.deepEqual(diplomacy(P), before);
    success(answer(P, accept ? 'milan' : 'no'));
    if (!accept) { done(P, false); assert.deepEqual(diplomacy(P), before); assert.equal(gains(P).length, 0); }
    else {
        assert.equal(P.s.mats[0].monarch.mil, 6); assert.equal(P.s.mats[1].monarch.mil, 6);
        assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(P.s.contentEvent.question.choices[0].steps[0].op, 'action');
        success(answer(P, 'no')); done(P); assert.equal(gains(P).length, 1);
    }
    assert.equal(P.s.mats[0].monarch.dip, 4, 'only the printed 1 DIP offer cost');
});

test('211-1A permits an Event-only Bot recipient: auto-consent, lowest-Tax NPR retrieval, no human answer or phantom character', () => {
    const P = table(); bot(P, 1); P.s.mats[1].alliances = ['bohemia', 'salzburg', 'bavaria']; const ruler = plain(P.s.mats[1].ruler);
    start(P); offer(P); done(P);
    assert.deepEqual(plain(P.s.mats[1].alliances), ['bohemia', 'bavaria', 'netherlands']);
    assert.deepEqual(plain(P.s.mats[1].ruler), ruler); assert.equal(P.s.mats[1].botPower, 8); assert.equal(P.s.mats[1].botSpent, 2);
    assert.deepEqual(plain(gains(P)[0].retrieved), [{ realm: 'france', ally: 'salzburg' }]);
});

test('Bot proposes via a real Event, but a human still privately consents and may decline without losing the Bot token plan', () => {
    const P = table(); bot(P, 0); P.s.mats[0].alliances = ['bohemia', 'salzburg', 'bavaria']; P.s.mats[1].alliances = ['milan', 'savoy', 'venice'];
    start(P); assert.equal(P.s.contentEvent.question.seat, 1); consent(P);
    assert.equal(P.s.contentEvent.question.seat, 1); const old = plain(P.s.mats[0].alliances);
    assert.deepEqual(plain(P.s.contentEvent.question.task.step.retrieve), { netherlands: 'salzburg' });
    success(answer(P, 'no')); done(P, false); assert.deepEqual(plain(P.s.mats[0].alliances), old);
});

test('Bot gain prioritizes highest NPR Tax; retrieval prioritizes a lowest-Tax NPR over an ordinary PR Ally', () => {
    const P = table(); bot(P, 0); P.s.mats[0].alliances = ['france', 'salzburg', 'bavaria']; P.s.mats[1].alliances = ['netherlands'];
    script(P, [{ op: 'relation', type: 'alliance', selector: { kind: 'realms', ids: ['bohemia', 'milan'] } }]);
    assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.mats[0].alliances), ['france', 'bavaria', 'bohemia']);
    assert.deepEqual(plain(P.s.mats[1].alliances), ['netherlands']);
});

test('a real Event Bot–PR Alliance lasts until Phase 5, expires reciprocally without penalties and is visible in the Cleanup report', () => {
    const P = table(); bot(P, 1); P.s.mats[1].alliances = ['salzburg']; P.s.mats[0].alliances = ['castile']; P.s.mats[2].alliances = ['netherlands'];
    start(P); offer(P); done(P); const old = diplomacy(P); P.s.turn.phase = 'cleanup'; P.s.turn.age = 2;
    success(P.run({ t: 'nextPhase' }));
    assert.deepEqual(plain(P.s.mats[0].alliances), ['castile']); assert.deepEqual(plain(P.s.mats[1].alliances), ['salzburg']);
    assert.deepEqual(plain(P.s.mats[2].alliances), ['netherlands']);
    assert.deepEqual(plain(P.s.rounds.at(-1).botAlliancesEnded), [{ realm: 'netherlands', ally: 'france' }]);
    for (const seat of [0, 1, 2]) for (const k of ['stability', 'prestige', 'influence']) assert.deepEqual(plain(P.s.mats[seat][k]), old.mats[seat][k]);
    assert.deepEqual(plain(P.s.wars), old.wars); assert.deepEqual(plain(P.s.truces), old.truces);
    assert.match(P.get('EUApp').roundsBox(view(P, 0)), /союзы с ботами завершены/);
    assert.equal(P.s.contentEvent, null, 'no Cut Ties or Allied Unit loss picker');
});

test('Phase 5 also expires a Bot-to-Bot pair once, preserves NPR Allies and does not invent a War or a return of Allied Units', () => {
    const P = table(); bot(P, 0); bot(P, 1);
    P.s.mats[0].alliances = ['france', 'salzburg']; P.s.mats[1].alliances = ['netherlands', 'bavaria'];
    P.s.wars = [{ id: 'unrelated', attacker: 'netherlands', defender: 'castile' }];
    const report = P.get('runCleanup')(P.s);
    assert.deepEqual(plain(report.botAlliancesEnded), [{ realm: 'netherlands', ally: 'france' }]);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['salzburg']); assert.deepEqual(plain(P.s.mats[1].alliances), ['bavaria']);
    assert.equal(P.s.wars.length, 1); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.get('runCleanup')(P.s).botAlliancesEnded), []);
});

for (const stage of ['consent', 'first-token', 'second-token']) test('wrong-seat, stale, forged, extra-field and bypass commands reject atomically at ' + stage, () => {
    const P = table(); fullBoth(P); start(P); offer(P);
    if (stage !== 'consent') consent(P); if (stage === 'second-token') success(answer(P, 'castile'));
    const q = P.s.contentEvent.question, c = command(P, stage === 'consent' ? 'yes' : stage === 'first-token' ? 'castile' : 'milan');
    for (const seat of [-1, 0, 1, 2].filter(s => s !== q.seat)) reject(P, c, seat);
    for (const change of [{ decision: c.decision - 1 }, { event: 'forged' }, { reward: 'unknown' }, { targets: { pick: ['france'] } }, { action: { t: 'alliance', realm: 'castile' } }]) reject(P, { ...c, ...change }, q.seat);
    for (const bad of [{ t: 'endTurn' }, { t: 'pass' }, { t: 'nextPhase' }, { t: 'cutTies', alliances: ['castile'] }, { t: 'alliance', realm: 'milan' }]) reject(P, bad);
    success(answer(P, 'no')); done(P, false); reject(P, c, q.seat);
});

test('an Alliance target picker rejects extra Action/reward fields, duplicates, foreign choices and an obsolete target without mutation', () => {
    const P = table(['austria', 'france', 'castile']); P.s.turn.age = 4; beginEvent(P, '401-1', 'A'); offer(P);
    const c = command(P, 'resolve', { targets: { pick: ['bavaria', 'bohemia'] } });
    for (const bad of [{ ...c, reward: 'yes' }, { ...c, action: { t: 'pass' } },
        { ...c, targets: { pick: ['bavaria', 'bavaria'] } }, { ...c, targets: { pick: ['bavaria', 'france'] } }, { ...c, targets: { ...c.targets, extra: ['milan'] } }]) reject(P, bad);
    P.s.wars.push({ id: 'late', attacker: 'bohemia', defender: 'france' }); reject(P, c);
    success(answer(P, 'resolve', { pick: ['bavaria', 'salzburg'] })); finishChoices(P);
    assert.ok(P.s.mats[0].alliances.includes('bavaria')); assert.ok(P.s.mats[0].alliances.includes('salzburg'));
});

test('saved PR consent revalidates peace, independence, target religion and both physical supplies; declining remains available', () => {
    for (const mode of ['war', 'active-war', 'vassal', 'retired', 'faith', 'capacity']) {
        const P = table(); start(P); offer(P);
        if (mode === 'war') P.s.wars.push({ id: 'late', attacker: 'france', defender: 'castile' });
        if (mode === 'active-war') { P.s.mats[1].alliances = ['milan']; P.s.mats[1].activeAllies = ['milan']; P.s.wars.push({ id: 'late', attacker: 'milan', defender: 'castile' }); }
        if (mode === 'vassal') P.s.mats[1].vassalsOf = 'castile';
        if (mode === 'retired') P.s.retired = [{ realm: 'france' }];
        if (mode === 'faith') P.s.mats[1].religion = 'catholic';
        if (mode === 'capacity') { P.s.mats[1].alliances = ['milan', 'savoy', 'venice']; P.s.mats[1].activeAllies = ['milan', 'savoy', 'venice']; }
        assert.match(reject(P, command(P, 'yes'), 1).reason, /больше недоступен/); success(answer(P, 'no')); done(P, false); assert.equal(gains(P).length, 0);
    }
});

test('a saved first token plan that becomes Active, unnecessary, or belongs to a third PR cannot remove ANY token at the second answer', () => {
    for (const mode of ['active', 'free-slot', 'third-owner']) {
        const P = table(); fullBoth(P); start(P); offer(P); consent(P); success(answer(P, 'denmark'));
        if (mode === 'active') P.s.mats[0].activeAllies = [{ realm: 'denmark', strength: 5 }];
        if (mode === 'free-slot') P.s.mats[0].ideas = ['DIP-IDEA-02'];
        if (mode === 'third-owner') for (const choice of P.s.contentEvent.question.choices) for (const s of choice.steps) s.retrieve.castile = 'netherlands';
        const before = diplomacy(P); reject(P, command(P, 'milan'), 1); assert.deepEqual(diplomacy(P), before);
        success(answer(P, 'no')); done(P, false); assert.deepEqual(diplomacy(P), before);
    }
});

test('an old v2 replacement question is projected purely as an optional safe plan, never as forced Active termination', () => {
    const P = table(); fullBoth(P); P.s.mats[0].activeAllies = ['denmark'];
    start(P); offer(P); consent(P); const old = legacyPicker(P), raw = JSON.stringify(P.s);
    assert.deepEqual(P.R.pendingEventView(P.s, 0).decision.variants.map(v => v.id).join(','), 'no,castile,portugal');
    for (const seat of [-1, 1, 2]) assert.equal(P.R.pendingEventView(P.s, seat).decision, undefined);
    assert.equal(JSON.stringify(P.s), raw, 'view/normalization must not mutate a save'); assert.equal(P.s.contentEvent.question, old);
    reject(P, command(P, 'denmark')); const Q = reload(P), before = diplomacy(P);
    success(answer(P, 'castile')); success(answer(Q, 'castile')); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(diplomacy(P), before); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'milan')); success(answer(Q, 'milan')); done(P); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(P.s.mats[0].monarch.mil, 8); assert.deepEqual(plain(P.s.mats[0].activeAllies), ['denmark']);
});

test('an old hardcoded-three picker with Cabinet now uses the genuinely free fourth token without discarding an old one', () => {
    const P = table(); fullBoth(P); P.s.mats[1].alliances = []; start(P); offer(P); consent(P); legacyPicker(P); P.s.mats[0].ideas = ['DIP-IDEA-02'];
    assert.deepEqual(plain(P.R.pendingEventView(P.s, 0).decision.variants.map(v => v.id)), ['no', 'yes']);
    reject(P, command(P, 'castile')); success(answer(P, 'yes')); done(P);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['castile', 'denmark', 'portugal', 'france']); assert.deepEqual(plain(P.s.mats[2].alliances), ['netherlands']);
    assert.deepEqual(plain(gains(P)[0].retrieved), []);
});

test('an old replacement save can be declined; an old PR consent also rejects an ineligible target without a confirmed flag', () => {
    const P = table(); fullBoth(P); start(P); offer(P); consent(P); legacyPicker(P); const before = diplomacy(P);
    success(answer(P, 'no')); done(P, false); assert.deepEqual(diplomacy(P), before);
    const Q = table(); start(Q); offer(Q); delete Q.s.contentEvent.question.choices[0].steps[0].confirmed;
    Q.s.wars.push({ id: 'late', attacker: 'france', defender: 'castile' }); reject(Q, command(Q, 'yes'), 1);
    success(answer(Q, 'no')); done(Q, false);
});
