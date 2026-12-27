// §10 Succession → §11.3 PR agreement / §16.3 free Gain. A Peace reward
// is not a paid Diplomacy Action and not the Bot's Event-only exception.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer } from './eu-content-support.mjs';

function table(winner = 0, loser = 1) {
    const P = contentTable(); Object.assign(P, { winner, loser, enemy: P.s.mats[loser].id });
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = winner;
    for (const m of Object.values(P.s.mats)) {
        for (const key of ['alliances', 'marriages', 'activeAllies', 'claims', 'cores', 'occupied', 'armies', 'units', 'influence', 'rebels', 'rebelTowns', 'rebelUnits', 'ideas']) m[key] = [];
        Object.assign(m, { emperor: false, prestige: 0, hasPassed: true, alliedUnits: 0, alliedManpower: 0, alliedStrength: {} });
        for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.occupiedBy; delete t.rebel; }
    }
    for (const [seat, count] of [[winner, 4], [loser, 1]]) {
        const m = P.s.mats[seat], where = m.towns.find(t => t.capital).area;
        m.armies = [{ where, units: [{ type: 'infantry', count }] }]; m.units = [{ where, type: 'infantry', count }];
    }
    P.s.wars = [{ id: 'succession', attacker: P.s.mats[winner].id, defender: P.enemy }];
    P.s.mats[winner].marriages = [{ realm: P.enemy, disputed: true }];
    occupy(P, winner, P.s.mats[loser].towns.find(t => t.capital).name);
    return P;
}
function occupy(P, seat, name) {
    const row = P.get('EUSiege').province(P.s, name); assert.ok(row, name);
    if (row.owner !== 'npr') for (const t of [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals]) if (t.name === name) {
        t.occupiedBy = { seat, realm: P.s.mats[seat].id, size: row.size };
    }
    P.s.mats[seat].occupied.push({ name, area: row.area, size: row.size, owner: row.owner, ...(row.npr ? { npr: row.npr } : {}) });
}
function discard(P, id = 'DIP-01-2') {
    const p = P.s.decks[P.get('cardById')(id).deck]; p.draw = p.draw.filter(c => c !== id); p.discard.push(id);
}
function command(P, reward) { return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward }; }
function settle(P) { return success(P.run({ t: 'peace', realm: P.enemy, term: 'succession' }, P.winner)); }
function offer(P) { assert.equal(P.s.contentEvent.question.seat, P.winner); return success(answer(P, 'yes')); }
function consent(P) { assert.equal(P.s.contentEvent.question.seat, P.loser); return success(answer(P, 'yes')); }
function view(P, seat = P.winner) { return P.get('EUView').build(P.s, seat); }
function outcome(P) { return P.s.log.findLast(l => l.kind === 'peace').data; }
function board(P) { return plain({ mats: P.s.mats, wars: P.s.wars, truces: P.s.truces, decks: P.s.decks, hands: P.s.hands, turn: P.s.turn }); }
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function finished(P, allied = true) {
    assert.equal(P.s.contentEvent, null);
    assert.equal(P.s.mats[P.winner].alliances.includes(P.enemy), allied);
    assert.equal(P.s.mats[P.loser].alliances.includes(P.s.mats[P.winner].id), allied);
    assert.equal(P.s.log.filter(l => l.kind === 'peace').length, 1);
}
function full(P, seat, ids) { P.s.mats[seat].alliances = ids.slice(); }
function fullBoth(P) {
    full(P, P.winner, ['castile', 'denmark', 'portugal']); P.s.mats[2].alliances = [P.s.mats[P.winner].id];
    full(P, P.loser, ['milan', 'savoy', 'venice']);
}
function otherWar(P, seat = P.winner) {
    P.s.wars.push({ id: 'third', attacker: P.s.mats[seat].id, defender: 'castile' }); occupy(P, seat, 'Madrid');
}

test('no discarded Ruler is needed: Victor offers, the human Loser consents, then BOTH Alliance tokens are placed', () => {
    const P = table(), original = plain(P.s.mats[1].ruler); settle(P);
    assert.equal(P.s.contentEvent.question.choices[0].steps[0].op, 'peaceAllianceOffer');
    const before = board(P); offer(P); assert.deepEqual(board(P), before);
    assert.match(view(P, 1).eventResolution.decision.text, /принять бесплатное предложение/);
    assert.equal(P.s.log.some(l => l.kind === 'peace'), false); consent(P); finished(P);
    assert.deepEqual(plain(P.s.mats[1].ruler), original); assert.deepEqual(plain(outcome(P).alliance), { from: 'austria', realm: 'france', retrieved: [] });
    assert.equal(outcome(P).steps.filter(s => s.op === 'peaceAlliance').length, 1);
});
test('PR consent is a separate private decision: a nonhost Victor and a passed Loser are never answered for by host/spectator', () => {
    const P = table(1, 2); settle(P);
    for (const seat of [-1, 0, 2]) { assert.equal(view(P, seat).eventResolution.decision, undefined); reject(P, command(P, 'yes'), seat); }
    offer(P); const c = command(P, 'yes');
    for (const seat of [-1, 0, 1]) { assert.equal(view(P, seat).eventResolution.decision, undefined); reject(P, c, seat); }
    assert.ok(view(P, 2).eventResolution.decision); success(P.run(c, 2)); finished(P);
    assert.equal(P.s.mats[1].hasPassed, true); assert.equal(P.s.mats[2].hasPassed, true); reject(P, c, 2);
});
for (const phase of ['offer', 'consent']) test('declining ' + phase + ' leaves the old Alliances, completed Peace and Ruler intact', () => {
    const P = table(); discard(P); settle(P); success(answer(P, 'd:DIP-01-2'));
    assert.equal(P.s.mats[1].ruler.fromCard, 'DIP-01-2'); const before = board(P);
    if (phase === 'consent') offer(P);
    success(answer(P, 'no')); finished(P, false); assert.deepEqual(board(P), before);
    assert.equal(P.s.wars.length, 0); assert.equal(P.s.mats[0].prestige, 5); assert.equal(outcome(P).alliance, undefined);
});
test('declining the optional Ruler still leads to the independent optional Alliance', () => {
    const P = table(); discard(P); const ruler = plain(P.s.mats[1].ruler); settle(P); success(answer(P, 'no'));
    assert.equal(P.s.contentEvent.question.choices[0].steps[0].op, 'peaceAllianceOffer'); offer(P); consent(P); finished(P);
    assert.deepEqual(plain(P.s.mats[1].ruler), ruler); assert.ok(P.s.decks.DIP.discard.includes('DIP-01-2'));
});
test('a declined Alliance cannot undo the already installed Ruler or repeat its Imperial Election', () => {
    const P = table(); discard(P); const m = P.s.mats[1]; m.emperor = true; m.imperialAuthority = 4;
    m.influence = P.get('EURulesData').HRE.ELECTOR_AREAS.map(area => ({ area, value: 2 }));
    settle(P); success(answer(P, 'd:DIP-01-2'));
    assert.equal(P.s.log.filter(l => l.kind === 'election').length, 1); offer(P); success(answer(P, 'no')); finished(P, false);
    assert.equal(m.ruler.fromCard, 'DIP-01-2'); assert.equal(P.s.log.filter(l => l.kind === 'election').length, 1);
    assert.ok(P.s.log.findIndex(l => l.kind === 'election') < P.s.log.findIndex(l => l.kind === 'peace'));
});
test('an Emperor tie completes BEFORE the Victor offer, and the next seat changes from Loser back to Victor', () => {
    const P = table(); discard(P); const m = P.s.mats[1]; m.emperor = true; m.imperialAuthority = 4;
    const areas = P.get('EURulesData').HRE.ELECTOR_AREAS;
    m.influence = areas.map(area => ({ area, value: 2 })); P.s.mats[0].influence = [{ area: areas[0], value: 2 }];
    settle(P); success(answer(P, 'd:DIP-01-2'));
    assert.equal(P.s.contentEvent.question.task.step.op, 'imperialElection'); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.mats[0].alliances.length, 0); success(answer(P, 'france'));
    assert.equal(P.s.contentEvent.question.seat, 0); assert.match(view(P).eventResolution.decision.text, /Предложить бесплатный союз/);
    offer(P); consent(P); finished(P); assert.equal(P.s.log.filter(l => l.kind === 'election').length, 1);
});
test('the Peace reward consumes no Ducats, stored Power, Action, Turn or extra Prestige', () => {
    const P = table(); for (const m of Object.values(P.s.mats)) { m.ducats = 0; m.monarch = { adm: 0, dip: 0, mil: 0 }; }
    settle(P); const before = board(P); offer(P); consent(P); finished(P);
    for (const seat of [0, 1, 2]) {
        assert.deepEqual(plain(P.s.mats[seat].monarch), before.mats[seat].monarch);
        for (const k of ['ducats', 'prestige', 'stability', 'hasPassed', 'hasTakenTurn']) assert.equal(P.s.mats[seat][k], before.mats[seat][k]);
    }
    assert.deepEqual(plain(P.s.turn), before.turn); assert.deepEqual(plain(P.s.hands), before.hands);
    assert.deepEqual(plain(P.s.truces), before.truces);
});
for (const phase of ['offer', 'consent', 'first-token', 'second-token']) test('save/reload at ' + phase + ' is deterministic, private and never places or removes a token twice', () => {
    const P = table(); fullBoth(P); settle(P);
    if (phase !== 'offer') offer(P);
    if (['first-token', 'second-token'].includes(phase)) consent(P);
    if (phase === 'second-token') success(answer(P, 'castile'));
    const Q = reload(P), pending = P.s.contentEvent.question.seat;
    for (const seat of [-1, 0, 1, 2]) assert.deepEqual(plain(view(P, seat)), plain(view(Q, seat)));
    assert.equal(view(P, -1).eventResolution.decision, undefined);
    let last;
    for (let i = 0; P.s.contentEvent && i < 6; i++) {
        const q = P.s.contentEvent.question;
        const reward = q.task.step.op === 'relationCommit' ? q.choices.find(c => c.id !== 'no').id : 'yes';
        last = { seat: q.seat, cmd: command(P, reward) }; success(P.run(last.cmd, last.seat)); success(Q.run(last.cmd, last.seat));
        assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    }
    finished(P); finished(Q); assert.ok([0, 1].includes(pending));
    for (const seat of [0, 1]) assert.equal(P.s.mats[seat].alliances.length, 3);
    reject(P, last.cmd, last.seat); reject(Q, last.cmd, last.seat);
});
test('no Alliance, token retrieval or reciprocal removal occurs before both humans agree', () => {
    const P = table(); fullBoth(P); settle(P); const before = board(P); offer(P);
    assert.deepEqual(board(P), before); success(answer(P, 'no')); finished(P, false); assert.deepEqual(board(P), before);
});
test('both token owners choose privately; plans do not mutate the board until the last choice', () => {
    const P = table(); fullBoth(P); settle(P); offer(P); consent(P); const before = board(P);
    assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(view(P, 1).eventResolution.decision, undefined);
    reject(P, command(P, 'castile'), 1); success(answer(P, 'castile')); assert.deepEqual(board(P), before);
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(view(P, 0).eventResolution.decision, undefined);
    reject(P, command(P, 'milan'), 0); success(answer(P, 'milan')); finished(P);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['denmark', 'portugal', 'france']);
    assert.deepEqual(plain(P.s.mats[1].alliances), ['savoy', 'venice', 'austria']); assert.deepEqual(plain(P.s.mats[2].alliances), []);
    assert.deepEqual(plain(outcome(P).alliance.retrieved), [{ realm: 'austria', ally: 'castile' }, { realm: 'france', ally: 'milan' }]);
    for (const seat of [0, 1, 2]) for (const key of ['prestige', 'stability']) assert.equal(P.s.mats[seat][key], before.mats[seat][key]);
    assert.deepEqual(plain(P.s.truces), before.truces); assert.deepEqual(plain(P.s.mats[0].influence), before.mats[0].influence);
});
for (const owner of ['first', 'second']) test('refusing the ' + owner + ' token retrieval discards the plan, not any old Alliance', () => {
    const P = table(); fullBoth(P); settle(P); offer(P); consent(P); const before = board(P);
    if (owner === 'second') success(answer(P, 'castile'));
    success(answer(P, 'no')); finished(P, false); assert.deepEqual(board(P), before); assert.equal(outcome(P).alliance, undefined);
});
for (const seat of [0, 1]) test('Cabinet supplies a fourth Alliance token to seat ' + seat + ' without an unnecessary retrieval', () => {
    const P = table(); full(P, seat, ['milan', 'savoy', 'venice']); P.s.mats[seat].ideas = ['DIP-IDEA-02'];
    settle(P); offer(P); consent(P); finished(P); assert.equal(P.s.mats[seat].alliances.length, 4);
    assert.deepEqual(plain(outcome(P).alliance.retrieved), []);
});
test('Cabinet does not create a fifth token: at four Alliances the owner must choose an ordinary one', () => {
    const P = table(); full(P, 1, ['milan', 'savoy', 'venice', 'saxony']); P.s.mats[1].ideas = ['DIP-IDEA-02'];
    settle(P); offer(P); consent(P); assert.equal(P.s.contentEvent.question.seat, 1);
    success(answer(P, 'venice')); finished(P); assert.equal(P.s.mats[1].alliances.length, 4); assert.equal(P.s.mats[1].alliances.includes('venice'), false);
});
test('Active Ally tokens cannot be retrieved even when mixed string/object records are loaded', () => {
    const P = table(); full(P, 0, ['milan', 'savoy', 'venice']); P.s.mats[0].activeAllies = ['milan', { realm: 'savoy', strength: 3 }];
    otherWar(P); settle(P); offer(P); consent(P);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['no', 'venice']);
    reject(P, command(P, 'milan')); reject(P, command(P, 'savoy')); success(answer(P, 'venice')); finished(P);
    assert.deepEqual(plain(P.s.mats[0].activeAllies), ['milan', { realm: 'savoy', strength: 3 }]);
    assert.equal(P.s.wars.some(w => w.id === 'third'), true);
});
test('no free or retrievable token means no unusable offer, not an invented fourth token', () => {
    const P = table(); full(P, 0, ['milan', 'savoy', 'venice']); P.s.mats[0].activeAllies = P.s.mats[0].alliances.slice();
    otherWar(P); settle(P); finished(P, false); assert.equal(P.s.mats[0].alliances.length, 3);
});
test('permanent scenario Alliances are excluded only for their actual owners, and the supply read is pure', () => {
    const P = table(); P.s.opts.scenario = 'S1-05';
    for (const seat of [0, 2]) full(P, seat, ['aragon', 'denmark', 'portugal']);
    const before = JSON.stringify(P.s), supply = seat => plain(P.get('allianceGainSupply')(P.s, P.s.mats[seat]));
    assert.deepEqual(supply(2).retrieve, ['denmark', 'portugal']); assert.deepEqual(supply(0).retrieve, ['aragon', 'denmark', 'portugal']);
    assert.equal(JSON.stringify(P.s), before);
});
test('an old overfull supply is not silently repaired or enlarged by the optional Peace reward', () => {
    const P = table(); full(P, 0, ['milan', 'savoy', 'venice', 'denmark']); settle(P); finished(P, false);
    assert.equal(P.s.mats[0].alliances.length, 4);
});
test('an existing Victor Alliance is preserved without duplicate offer, consent or tokens', () => {
    const P = table(); full(P, 0, ['france']); full(P, 1, ['austria']); settle(P); finished(P);
    assert.deepEqual(plain(P.s.mats[0].alliances), ['france']); assert.deepEqual(plain(P.s.mats[1].alliances), ['austria']);
    assert.equal(outcome(P).alliance, undefined, 'not logged as a new gain');
});
test('a PR Loser still at War is not eligible, and its other War and occupation are NOT ended to manufacture eligibility', () => {
    const P = table(); otherWar(P, 1); settle(P); finished(P, false);
    assert.equal(P.s.wars.some(w => w.id === 'third'), true); assert.equal(P.get('EUSiege').province(P.s, 'Madrid').occupiedBy.realm, 'france');
});
test('the free Gain is not the ordinary Forge Action: the Victor may still have its separate War', () => {
    const P = table(); otherWar(P); settle(P); offer(P); consent(P); finished(P);
    assert.equal(P.s.wars.some(w => w.id === 'third'), true); assert.equal(P.get('EUSiege').province(P.s, 'Madrid').occupiedBy.realm, 'austria');
});
test('Peace is not the Event-only Bot Alliance exception; a human gets no offer or Bot Power substitution', () => {
    const P = table(); P.s.mats[1].bot = true; P.s.mats[1].botPower = 7; P.s.mats[1].botSpent = 2;
    P.s.bots[1] = { realm: 'france', level: 'Hard' }; settle(P); finished(P, false);
    assert.equal(P.s.mats[1].botPower, 7); assert.equal(P.s.mats[1].botSpent, 2);
});
for (const phase of ['offer', 'consent', 'retrieval']) test('forged/extra/stale answers and bypass commands reject atomically at ' + phase, () => {
    const P = table(); fullBoth(P); settle(P);
    if (phase !== 'offer') offer(P); if (phase === 'retrieval') consent(P);
    const q = P.s.contentEvent.question, c = command(P, phase === 'retrieval' ? 'castile' : 'yes');
    for (const seat of [-1, 0, 1, 2].filter(s => s !== q.seat)) reject(P, c, seat);
    for (const bad of [{ ...c, decision: c.decision - 1 }, { ...c, event: 'OTHER' }, { ...c, reward: 'forged' },
        { ...c, targets: { realm: ['venice'] } }, { ...c, action: { t: 'alliance', realm: 'castile' } }]) reject(P, bad, q.seat);
    for (const bad of [{ t: 'peaceStep' }, { t: 'nextPhase' }, { t: 'peacePass' }, { t: 'alliance', realm: 'castile' }]) reject(P, bad, 0);
    assert.equal(view(P, 0).peace.canStep, false); assert.equal(view(P, q.seat).peace.canPass, false);
    success(answer(P, 'no')); finished(P, false); reject(P, c, q.seat);
});
test('a target, token supply or Peace context changed in a saved decision is revalidated at acceptance', () => {
    for (const mode of ['war', 'bot', 'vassal', 'retired', 'capacity', 'term', 'target', 'victor']) {
        const P = table(); settle(P); offer(P);
        if (mode === 'war') P.s.wars.push({ id: 'late', attacker: 'france', defender: 'castile' });
        if (mode === 'bot') P.s.mats[1].bot = true;
        if (mode === 'vassal') P.s.mats[1].vassalsOf = 'castile';
        if (mode === 'retired') P.s.retired = [{ realm: 'france' }];
        if (mode === 'capacity') { full(P, 1, ['milan', 'savoy', 'venice']); P.s.mats[1].activeAllies = P.s.mats[1].alliances.slice(); }
        if (mode === 'term') P.s.contentEvent.peace.terms = 'board';
        if (mode === 'target') P.s.contentEvent.peace.realm = 'castile';
        if (mode === 'victor') P.s.contentEvent.peace.seat = 2;
        assert.match(reject(P, command(P, 'yes'), 1).reason, /недоступен|нет права/);
        assert.equal(P.s.mats[0].alliances.includes('france'), false); success(answer(P, 'no')); finished(P, false);
    }
});
test('a stale Victor offer fails atomically, but refusal can always finish the already concluded Peace', () => {
    const P = table(); settle(P); P.s.wars.push({ id: 'late', attacker: 'france', defender: 'castile' });
    assert.match(reject(P, command(P, 'yes')).reason, /больше недоступен/); success(answer(P, 'no')); finished(P, false);
});
test('a selected retrieval that becomes Active before the other choice is rejected without losing ANY old Ally', () => {
    const P = table(); fullBoth(P); settle(P); offer(P); consent(P); success(answer(P, 'denmark'));
    P.s.mats[0].activeAllies = ['denmark']; const before = board(P);
    assert.match(reject(P, command(P, 'milan'), 1).reason, /жетон отношения больше нельзя вернуть/);
    assert.deepEqual(board(P), before); success(answer(P, 'no')); finished(P, false); assert.deepEqual(board(P), before);
});
test('D4 waits for consent and then treats the new Ally\'s Area as Friendly instead of relocating those Units', () => {
    const P = table(); P.s.mats[0].armies[0].where = 'SEINE'; P.s.mats[0].units[0].where = 'SEINE';
    settle(P); reject(P, { t: 'peaceStep' }); offer(P); reject(P, { t: 'nextPhase' }); consent(P); finished(P);
    assert.equal(P.R.peaceResolution(P.s).complete, true); success(P.run({ t: 'peaceStep' }));
    assert.equal(P.s.turn.step, 'E'); assert.equal(P.s.mats[0].armies[0].where, 'SEINE'); assert.equal(P.s.mats[0].units[0].where, 'SEINE');
});
test('NPR Succession retains optional Influence then Alliance, with no fictitious recipient seat', () => {
    const P = table(); P.enemy = 'denmark'; P.s.wars = [{ id: 'npr', attacker: 'austria', defender: 'denmark' }];
    delete P.s.mats[1].towns.find(t => t.capital).occupiedBy; P.s.mats[0].occupied = [];
    P.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }]; occupy(P, 0, 'København'); settle(P);
    assert.match(view(P).eventResolution.decision.text, /4 влияния/); success(answer(P, 'no')); offer(P);
    assert.equal(P.s.contentEvent, null); assert.ok(P.s.mats[0].alliances.includes('denmark'));
    assert.equal(outcome(P).alliance.realm, 'denmark'); assert.equal(Object.values(P.s.mats).some(m => m.id === 'denmark'), false);
});
test('S1-05 actually offers Castile only non-permanent tokens and rejects retrieval of its Aragon Alliance', () => {
    const P = table(2, 1); P.s.opts.scenario = 'S1-05'; full(P, 2, ['aragon', 'denmark', 'portugal']);
    settle(P); offer(P); consent(P);
    assert.equal(P.s.contentEvent.question.seat, 2);
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['no', 'denmark', 'portugal']);
    reject(P, command(P, 'aragon'), 2); success(answer(P, 'denmark')); finished(P);
    assert.ok(P.s.mats[2].alliances.includes('aragon'));
});
test('a War belonging to the Loser\'s Active NPR also blocks the optional PR Alliance', () => {
    const P = table(); P.s.mats[1].alliances = ['milan']; P.s.mats[1].activeAllies = ['milan'];
    P.s.wars.push({ id: 'active-war', attacker: 'castile', defender: 'milan', allyOf: 'france' }); occupy(P, 2, 'Milano');
    settle(P); finished(P, false); assert.ok(P.s.wars.some(w => w.id === 'active-war'));
    assert.deepEqual(plain(P.s.mats[1].activeAllies), ['milan']);
});
test('retrieving an ordinary Ally at War is still penalty-free: Influence, Stability and its separate War survive', () => {
    const P = table(); full(P, 0, ['denmark', 'milan', 'savoy']);
    P.s.mats[0].influence = [{ area: P.get('EUSiege').province(P.s, 'København').area, value: 3 }];
    P.s.wars.push({ id: 'npr-war', attacker: 'castile', defender: 'denmark' }); occupy(P, 2, 'København');
    settle(P); offer(P); consent(P); const before = board(P); success(answer(P, 'denmark')); finished(P);
    assert.deepEqual(plain(P.s.mats[0].influence), before.mats[0].influence); assert.equal(P.s.mats[0].stability, before.mats[0].stability);
    assert.equal(P.s.mats[0].prestige, before.mats[0].prestige); assert.ok(P.s.wars.some(w => w.id === 'npr-war'));
    assert.deepEqual(plain(P.s.truces), before.truces);
});
test('the completed journal records the Alliance while still attributing the Peace to the Victor, not the last token owner', () => {
    const P = table(); fullBoth(P); settle(P); offer(P); consent(P); success(answer(P, 'castile')); success(answer(P, 'milan'));
    const data = outcome(P); assert.equal(data.seat, 0);
    assert.match(P.get('EUApp').lineText(view(P), { kind: 'peace', data }), /союз заключён/);
    assert.match(P.get('EUApp').journal({ ...view(P), log: [{ kind: 'peace', seat: 1, data }] }).html, /eu-j-who">вы<\/span>/);
});
