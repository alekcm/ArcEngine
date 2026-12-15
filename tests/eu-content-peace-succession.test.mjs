// §10 Secure Desired Succession: the Victor replaces a human PR's Ruler
// from a public discard, using the existing Character and §18.9 lifecycle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer, finishChoices } from './eu-content-support.mjs';

function table(winner = 0, loser = 1) {
    const P = contentTable(); P.winner = winner; P.loser = loser;
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = winner;
    for (const m of Object.values(P.s.mats)) {
        for (const k of ['alliances', 'activeAllies', 'marriages', 'occupied', 'claims', 'cores', 'armies', 'units', 'advisors', 'rebels', 'rebelUnits', 'rebelTowns', 'casusBelli']) m[k] = [];
        Object.assign(m, { prestige: 0, emperor: false, imperialAuthority: 0, hasPassed: true, alliedUnits: 0, alliedManpower: 0, alliedStrength: {} });
        for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.occupiedBy; delete t.rebel; }
    }
    const a = P.s.mats[winner], b = P.s.mats[loser];
    P.s.wars = [{ id: 'succession', attacker: a.id, defender: b.id }];
    a.marriages = [{ realm: b.id, disputed: true }];
    army(P, winner, 4); army(P, loser, 1); occupy(P, winner, [b.towns.find(t => t.capital).name]);
    return P;
}
function army(P, seat, count) {
    const m = P.s.mats[seat], where = m.towns.find(t => t.capital).area;
    m.armies = count ? [{ where, units: [{ type: 'infantry', count }] }] : [];
    m.units = count ? [{ where, type: 'infantry', count }] : [];
}
function occupy(P, seat, names) {
    for (const name of names) {
        const row = P.get('EUSiege').province(P.s, name); assert.ok(row, name);
        for (const m of Object.values(P.s.mats)) m.occupied = m.occupied.filter(t => t.name !== name);
        if (row.owner !== 'npr') for (const t of [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals]) {
            if (t.name === name) t.occupiedBy = { seat, realm: P.s.mats[seat].id, size: row.size };
        }
        P.s.mats[seat].occupied.push({ name, area: row.area, size: row.size, owner: row.owner, ...(row.npr ? { npr: row.npr } : {}) });
    }
}
function removeFromPiles(P, id) {
    for (const pile of Object.values(P.s.decks)) for (const k of ['draw', 'discard']) pile[k] = pile[k].filter(x => x !== id);
    for (const seat of Object.keys(P.s.hands)) P.s.hands[seat] = P.s.hands[seat].filter(c => c.id !== id);
}
function discard(P, ...ids) {
    for (const id of ids) { removeFromPiles(P, id); P.s.decks[P.get('cardById')(id).deck].discard.push(id); }
}
function ruler(P, id, seat = P.loser, more = {}) {
    removeFromPiles(P, id); const ch = P.get('cardById')(id).character;
    P.s.mats[seat].ruler = { name: ch.name, skill: { ...ch.skills }, fromCard: id, mortality: ch.mortality, dice: ch.dice, illHealth: 1, ...more };
    P.s.mats[seat].interregnum = false;
}
function view(P, seat = P.winner) { return P.get('EUView').build(P.s, seat); }
function cmd(P, reward) { return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward }; }
function settle(P) { const r = P.run({ t: 'peace', realm: P.s.mats[P.loser].id, term: 'succession' }, P.winner); if (r.ok) declineAlliance(P); return r; }
function choose(P, id) { const r = answer(P, 'd:' + id, null, null, P.winner); if (r.ok) declineAlliance(P); return r; }
// This file isolates the Ruler lifecycle by explicitly declining the NEW,
// subsequent optional Alliance. Its offer/consent/retrieval is covered in
// eu-content-peace-alliance; do not mistake it for a Loser death reaction.
function declineAlliance(P) {
    const q = P.s.contentEvent?.question;
    if (!q?.choices?.some(c => c.steps?.[0]?.op === 'peaceAllianceOffer')) return;
    assert.equal(q.seat, P.winner, 'post-Ruler optional Alliance belongs to the Victor');
    success(answer(P, 'no', null, null, P.winner));
}
function detail(P) { return P.s.log.findLast(l => l.kind === 'peace').data; }
function reload(P) { const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved); return { ...P, s: saved.state, run: (c, seat = 0) => P.R.apply(saved.state, c, { seat }) }; }
function elections(P) { return P.s.log.filter(l => l.kind === 'election'); }
function votes(P, seat = 2) {
    for (const m of Object.values(P.s.mats)) m.influence = [];
    P.s.mats[seat].influence = P.get('EURulesData').HRE.ELECTOR_AREAS.map(area => ({ area, value: 2 }));
}

for (const id of ['ADM-01-1', 'DIP-01-2', 'MIL-01-1']) test('Victor may choose a Leader from the entire ' + id.slice(0, 3) + ' discard, not just its top', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, id);
    const deck = P.get('cardById')(id).deck, advisor = P.get('EU_DATA').cards.cards.find(c => c.deck === deck && c.character?.kind === 'advisor');
    discard(P, advisor.id); const face = P.get('cardById')(id), originalVictor = plain(P.s.mats[0].ruler);
    success(settle(P)); assert.equal(P.s.contentEvent.question.seat, 0); assert.equal(P.s.contentEvent.question.task.step.op, 'peaceRuler');
    assert.ok(P.s.contentEvent.question.choices.some(c => c.id === 'd:' + id)); success(choose(P, id));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[1].ruler.fromCard, id); assert.deepEqual(plain(P.s.mats[1].ruler.skill), plain(face.character.skills));
    assert.equal(P.s.mats[1].ruler.mortality, face.character.mortality); assert.equal(P.s.mats[1].ruler.dice, face.character.dice);
    assert.equal(P.s.mats[1].ruler.illHealth, 0); assert.equal(P.s.mats[1].interregnum, false);
    assert.deepEqual(plain(P.s.mats[0].ruler), originalVictor); assert.equal(P.s.decks[deck].discard.includes(id), false);
    assert.ok(P.s.decks[deck].discard.includes(advisor.id)); assert.equal(P.s.decks.ADM.discard.filter(c => c === 'ADM-08-1').length, 1);
    assert.equal(detail(P).ruler.card, id); assert.equal(detail(P).ruler.realm, 'france'); assert.equal(detail(P).steps.filter(s => s.op === 'peaceRuler').length, 1);
});
test('all eligible discards appear together, with skills and unique card IDs, including a Ruler-only Leader', () => {
    const P = table(); discard(P, 'MIL-01-1', 'DIP-01-2', 'ADM-02-3'); success(settle(P));
    const variants = view(P).eventResolution.decision.variants;
    assert.deepEqual(plain(variants.map(v => v.id)), ['no', 'd:ADM-02-3', 'd:DIP-01-2', 'd:MIL-01-1']);
    assert.match(variants[1].label, /Henrietta Maria.*3\/2\/1.*ADM-02-3/);
    success(choose(P, 'ADM-02-3')); assert.equal(P.s.mats[1].ruler.name, 'Henrietta Maria');
});
test('the Victor is the decision owner even when not the host and already passed; no hand or hidden draw options leak', () => {
    const P = table(1, 0); discard(P, 'DIP-01-2'); removeFromPiles(P, 'MIL-01-1');
    P.s.hands[0] = [{ id: 'MIL-01-1', instance: 'private-loser', paid: true }];
    P.s.hands[1] = [{ id: 'ADM-02-3', instance: 'private-winner', paid: true }];
    success(settle(P)); assert.equal(P.s.contentEvent.question.seat, 1);
    for (const seat of [-1, 0, 2]) assert.equal(view(P, seat).eventResolution.decision, undefined);
    const decision = view(P, 1).eventResolution.decision;
    assert.deepEqual(plain(decision.variants.map(v => v.id)), ['no', 'd:DIP-01-2']);
    assert.equal(JSON.stringify(decision).includes('private-'), false); assert.equal(JSON.stringify(decision).includes('MIL-01-1'), false);
    const c = cmd(P, 'd:DIP-01-2'); for (const seat of [-1, 0, 2]) reject(P, c, seat);
    success(P.run(c, 1)); declineAlliance(P); assert.equal(P.s.mats[0].ruler.fromCard, 'DIP-01-2'); assert.equal(P.s.mats[1].hasPassed, true);
    assert.equal(P.s.hands[0][0].instance, 'private-loser'); assert.equal(P.s.hands[1][0].instance, 'private-winner');
});
test('ordinary Peace, nextPhase and appoint cannot bypass a pending Succession decision', () => {
    const P = table(); discard(P, 'DIP-01-2'); success(settle(P));
    for (const c of [{ t: 'peaceStep' }, { t: 'nextPhase' }, { t: 'peacePass' }, { t: 'peace', realm: 'france', term: 'white' }, { t: 'appoint', instance: 'fake', as: 'ruler' }]) reject(P, c);
    assert.equal(P.s.turn.phase, 'peace'); assert.equal(P.s.turn.step, 'D');
    assert.equal(view(P).peace.canStep, false); assert.equal(view(P).peace.canPass, false);
    assert.equal(P.s.contentEvent.question.task.step.op, 'peaceRuler');
    assert.equal(view(P).peace.stepLabel, 'Ожидаем решение');
    const panel = P.get('EUContentUI').peace(view(P));
    assert.match(panel, /Ожидаем решение о мире/); assert.doesNotMatch(panel, /решения завершены|Все обязательные миры разрешены/);
});
test('declining replacement preserves both portraits, wounds, discards and any Ruler-General, but still concludes Succession', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'DIP-01-2');
    P.s.mats[1].general = { ...P.s.mats[1].ruler, ruler: true, where: 'SEINE' };
    const before = plain({ ruler: P.s.mats[1].ruler, general: P.s.mats[1].general, decks: P.s.decks });
    success(settle(P)); success(answer(P, 'no')); declineAlliance(P); assert.equal(P.s.contentEvent, null); assert.equal(P.s.wars.length, 0);
    assert.deepEqual(plain({ ruler: P.s.mats[1].ruler, general: P.s.mats[1].general, decks: P.s.decks }), before);
    assert.equal(detail(P).ruler, undefined); assert.equal(P.s.mats[0].prestige, 5); assert.equal(elections(P).length, 0);
});
test('no eligible Leader does not create an empty choice or discard the current Ruler', () => {
    const P = table(), before = plain(P.s.mats[1].ruler);
    const advisor = P.get('EU_DATA').cards.cards.find(c => c.character?.kind === 'advisor'); discard(P, advisor.id);
    P.s.eventDeck = { age: 1, draw: [], discard: ['101-2', '111-1'] };
    success(settle(P)); assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.mats[1].ruler), before);
    assert.equal(P.R.peaceResolution(P.s).complete, true); assert.equal(detail(P).ruler, undefined);
});
test('candidate reads are pure, deterministic, de-duplicated and reject wrong-deck or fabricated records', () => {
    const P = table(); discard(P, 'DIP-01-2', 'ADM-02-3');
    P.s.decks.ADM.discard.push('ADM-02-3', 'unknown-card', 'MIL-01-1');
    const before = JSON.stringify(P.s), get = () => plain(P.get('peaceRulerCandidates')(P.s));
    assert.deepEqual(get().map(x => x.card), ['ADM-02-3', 'DIP-01-2']); assert.deepEqual(get(), get());
    for (const seat of [-1, 0, 1, 2]) view(P, seat); assert.equal(JSON.stringify(P.s), before);
});
test('invalid, extra, stale, Advisor, draw-pile, Event and hand answers are rejected atomically', () => {
    const P = table(); discard(P, 'DIP-01-2'); const advisor = P.get('EU_DATA').cards.cards.find(c => c.character?.kind === 'advisor'); discard(P, advisor.id);
    success(settle(P)); const c = cmd(P, 'd:DIP-01-2');
    for (const reward of ['d:' + advisor.id, 'd:MIL-01-1', 'd:101-2', 'h:private-loser', 'forged']) reject(P, { ...c, reward });
    reject(P, { ...c, targets: { realm: ['castile'] } }); reject(P, { ...c, action: { t: 'appoint', as: 'ruler' } });
    reject(P, { ...c, decision: c.decision - 1 }); reject(P, { ...c, event: 'OTHER-PEACE' });
    success(P.run(c)); declineAlliance(P); assert.equal(P.s.mats[1].ruler.fromCard, 'DIP-01-2'); reject(P, c);
});
test('a saved choice whose physical card disappeared is rejected rather than silently preserving or fabricating a Ruler', () => {
    const P = table(); discard(P, 'DIP-01-2'); success(settle(P));
    P.s.decks.DIP.discard = []; const before = plain(P.s.mats[1].ruler);
    assert.match(reject(P, cmd(P, 'd:DIP-01-2')).reason, /лидера больше нет/);
    assert.deepEqual(plain(P.s.mats[1].ruler), before); assert.equal(P.s.contentEvent.question.task.step.op, 'peaceRuler');
    success(answer(P, 'no')); declineAlliance(P); assert.equal(P.s.contentEvent, null);
});
test('save/reload during the Victor choice replays exactly and awards neither Prestige nor the replacement twice', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'DIP-01-2'); success(settle(P));
    const Q = reload(P), c = cmd(P, 'd:DIP-01-2'); success(P.run(c)); success(Q.run(c)); declineAlliance(P); declineAlliance(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.mats[0].prestige, 5);
    assert.equal(P.s.decks.ADM.discard.filter(x => x === 'ADM-08-1').length, 1); assert.equal(P.s.decks.DIP.discard.includes('DIP-01-2'), false);
    assert.equal(P.s.log.filter(l => l.kind === 'peace').length, 1); reject(P, c); reject(Q, c);
});
test('replacement is free, changes future income rather than stored Power, and consumes no Action or Turn', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'MIL-01-1');
    for (const m of Object.values(P.s.mats)) { m.ducats = 0; m.monarch = { adm: 0, dip: 0, mil: 0 }; }
    removeFromPiles(P, 'MIL-01-3'); P.s.hands[1].push({ id: 'MIL-01-3', instance: 'keep-private-leader', paid: true });
    const turn = plain(P.s.turn), hands = plain(P.s.hands), a = plain(P.s.mats[0].ruler);
    success(settle(P)); success(choose(P, 'MIL-01-1'));
    assert.equal(P.s.contentEvent, null, 'no separate Loser-owned death/hand-Leader Reaction');
    for (const m of Object.values(P.s.mats)) { assert.equal(m.ducats, 0); assert.deepEqual(plain(m.monarch), { adm: 0, dip: 0, mil: 0 }); }
    assert.deepEqual(plain(P.s.turn), turn); assert.deepEqual(plain(P.s.hands), hands); assert.deepEqual(plain(P.s.mats[0].ruler), a);
    const power = P.get('EUBudget').monarchPower(P.s.mats[1]); assert.deepEqual([power.adm, power.dip, power.mil], [2, 1, 3]);
});
test('replacing the Ruler-General removes only that linked command token, never Units, Fleet or another Character', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'DIP-01-2');
    P.s.mats[1].general = { ...P.s.mats[1].ruler, ruler: true, where: 'SEINE' };
    P.s.mats[1].admiral = { name: 'Admiral', where: 'NORTH SEA', dice: '1 artillery', illHealth: 1 };
    P.s.mats[1].advisors = [{ name: 'Advisor', type: 'adm', skill: 1, illHealth: 1 }];
    const before = plain({ armies: P.s.mats[1].armies, units: P.s.mats[1].units, admiral: P.s.mats[1].admiral, advisors: P.s.mats[1].advisors });
    success(settle(P)); success(choose(P, 'DIP-01-2')); const m = P.s.mats[1]; assert.equal(m.general, null);
    assert.deepEqual(plain({ armies: m.armies, units: m.units, admiral: m.admiral, advisors: m.advisors }), before);
});
test('an independent General survives the Ruler replacement, even when sharing its printed name', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'DIP-01-2');
    P.s.mats[1].general = { name: 'Robert', id: 'MIL-01-3', dice: '3 artillery', where: 'SEINE', illHealth: 1 };
    const general = plain(P.s.mats[1].general); success(settle(P)); success(choose(P, 'DIP-01-2'));
    assert.deepEqual(plain(P.s.mats[1].general), general);
});
test('an outgoing historical Ruler returns to the Event discard, not an Action pile or a player hand', () => {
    const P = table(); discard(P, 'DIP-01-2');
    P.s.mats[1].ruler = { name: 'Louis XI', skill: { adm: 3, dip: 3, mil: 3 }, event: '111-1', mortality: 'крест', illHealth: 1 };
    P.s.eventDeck = { age: 1, draw: [], discard: [] };
    success(settle(P)); success(choose(P, 'DIP-01-2'));
    assert.deepEqual(plain(P.s.eventDeck.discard), ['111-1']);
    assert.equal(Object.values(P.s.decks).some(p => p.discard.includes('111-1')), false);
});
for (const council of [false, true]) test('installing a Leader ends Interregnum without a second election (' + (council ? 'council' : 'empty slot') + ')', () => {
    const P = table(); discard(P, 'DIP-01-2'); const m = P.s.mats[1]; m.emperor = true; m.imperialAuthority = 4;
    m.ruler = council ? { name: 'Regency Council', skill: { adm: 1, dip: 1, mil: 1 } } : null; m.interregnum = true;
    success(settle(P)); success(choose(P, 'DIP-01-2'));
    assert.equal(m.interregnum, false); assert.equal(m.ruler.fromCard, 'DIP-01-2'); assert.equal(elections(P).length, 0);
});
for (const authority of [0, 4, 5, 6]) test('actual replacement elects the Emperor exactly once only at Authority ≤4 (' + authority + ')', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'DIP-01-2'); votes(P);
    P.s.mats[1].emperor = true; P.s.mats[1].imperialAuthority = authority;
    success(settle(P)); assert.equal(elections(P).length, 0); success(choose(P, 'DIP-01-2'));
    assert.equal(P.s.contentEvent, null); assert.equal(elections(P).length, authority <= 4 ? 1 : 0);
    assert.equal(P.s.mats[2].emperor, authority <= 4); assert.equal(P.s.mats[1].ruler.fromCard, 'DIP-01-2');
    assert.deepEqual(plain(P.s.hreElectionQueue || []), []);
    if (authority <= 4) assert.ok(P.s.log.findIndex(l => l.kind === 'election') < P.s.log.findIndex(l => l.kind === 'peace'));
});
test('the replaced Emperor, not the Victor, privately decides election ties; a save during the tie resumes Peace exactly once', () => {
    const P = table(); ruler(P, 'ADM-08-1'); discard(P, 'DIP-01-2'); votes(P, 1);
    const area = P.get('EURulesData').HRE.ELECTOR_AREAS[0]; P.s.mats[0].influence = [{ area, value: 2 }];
    P.s.mats[1].emperor = true; P.s.mats[1].imperialAuthority = 4;
    success(settle(P)); success(choose(P, 'DIP-01-2'));
    assert.equal(P.s.contentEvent.question.task.step.op, 'imperialElection'); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.mats[1].ruler.fromCard, 'DIP-01-2'); assert.equal(view(P, 0).eventResolution.decision, undefined);
    assert.equal(P.s.log.some(l => l.kind === 'peace'), false); const c = cmd(P, 'france'); reject(P, c);
    const Q = reload(P); success(P.run(c, 1)); success(Q.run(c, 1)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(elections(P).length, 1); assert.equal(P.s.log.filter(l => l.kind === 'peace').length, 1);
    assert.equal(P.s.decks.ADM.discard.filter(x => x === 'ADM-08-1').length, 1); reject(P, c, 1);
});
test('declining to replace an Emperor does not trigger elections or expose his private hand', () => {
    const P = table(); discard(P, 'DIP-01-2'); P.s.mats[1].emperor = true; P.s.mats[1].imperialAuthority = 4;
    P.s.hands[1] = [{ id: 'MIL-01-1', instance: 'hidden', paid: true }]; const old = plain(P.s.mats[1].ruler);
    success(settle(P)); success(answer(P, 'no')); declineAlliance(P); assert.equal(elections(P).length, 0); assert.deepEqual(plain(P.s.mats[1].ruler), old);
    assert.equal(P.s.hands[1][0].instance, 'hidden');
});
test('disabled Imperial Elections stay disabled after the same replacement path', () => {
    for (const mode of ['dissolved', 'scenario']) {
        const P = table(); discard(P, 'DIP-01-2'); P.s.mats[1].emperor = true; P.s.mats[1].imperialAuthority = 4;
        if (mode === 'dissolved') P.s.hreReligion = 'dissolved'; else P.s.opts.scenario = 'S1-02';
        success(settle(P)); success(choose(P, 'DIP-01-2')); assert.equal(elections(P).length, 0);
    }
});
test('a Bot is a PR but has no Ruler to replace: no question, card consumption or invented Power reward', () => {
    const P = table(); discard(P, 'DIP-01-2'); P.s.mats[1].bot = true; P.s.mats[1].botPower = 5; P.s.mats[1].botSpent = 1;
    P.s.bots[1] = { realm: 'france', level: 'Hard' }; const old = plain(P.s.mats[1].ruler);
    success(settle(P)); assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.mats[1].ruler), old);
    assert.equal(P.s.mats[1].botPower, 5); assert.equal(P.s.mats[1].botSpent, 1); assert.ok(P.s.decks.DIP.discard.includes('DIP-01-2'));
    assert.equal(detail(P).ruler, undefined);
});
test('PR Succession returns both sides\' occupations but preserves the Loser\'s separate Wars and third-party occupations', () => {
    const P = table(); discard(P, 'DIP-01-2'); occupy(P, 1, ['Tirol']); occupy(P, 2, ['Champagne']);
    P.s.wars.push({ id: 'third', attacker: 'castile', defender: 'france' });
    P.s.mats[2].marriages = [{ realm: 'france', disputed: true }, 'portugal']; P.s.mats[1].marriages = ['denmark'];
    success(settle(P)); success(choose(P, 'DIP-01-2'));
    assert.deepEqual(plain(P.s.wars.map(w => w.id)), ['third']); assert.equal(P.s.mats[2].prestige, -3, 'no NPR-only White penalty');
    const S = P.get('EUSiege'); assert.equal(S.province(P.s, 'Paris').occupiedBy, null); assert.equal(S.province(P.s, 'Tirol').occupiedBy, null);
    assert.equal(S.province(P.s, 'Champagne').occupiedBy.realm, 'castile'); assert.equal(P.s.mats[0].prestige, 8);
    assert.deepEqual(plain(P.s.mats[0].marriages), ['france']); assert.deepEqual(plain(P.s.mats[2].marriages), ['portugal']);
    assert.deepEqual(plain(P.s.mats[1].marriages), ['denmark']);
});
test('no war victory, no occupied Capital or no Disputed token cannot grant the replacement option', () => {
    for (const mode of ['victory', 'capital', 'disputed', 'phase', 'intro']) {
        const P = table(); discard(P, 'DIP-01-2');
        if (mode === 'victory') army(P, 0, 1);
        if (mode === 'capital') { delete P.s.mats[1].towns.find(t => t.capital).occupiedBy; P.s.mats[0].occupied = []; occupy(P, 0, ['Champagne']); }
        if (mode === 'disputed') P.s.mats[0].marriages = ['france'];
        if (mode === 'phase') P.s.turn.step = 'G';
        if (mode === 'intro') P.s.opts.scenario = 'S1-00';
        reject(P, { t: 'peace', realm: 'france', term: 'succession' }); assert.equal(P.s.contentEvent, null);
    }
});
test('ordinary White Peace never offers a Ruler replacement even if a Disputed token and discarded Leaders exist', () => {
    const P = table(); discard(P, 'DIP-01-2'); const old = plain(P.s.mats[1].ruler);
    success(P.run({ t: 'peace', realm: 'france', term: 'white' })); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.mats[1].ruler), old); assert.equal(detail(P).ruler, undefined);
});
test('Total Victory and another player\'s Disputed token also permit the Victor\'s optional replacement', () => {
    const P = table(); discard(P, 'DIP-01-2'); army(P, 1, 0);
    const b = P.s.mats[1]; occupy(P, 0, [...new Set([...b.towns, ...b.vassals].map(t => t.name))]);
    P.s.mats[0].marriages = []; P.s.mats[2].marriages = [{ realm: 'france', disputed: true }];
    assert.equal(P.R.warVictory(P.s, P.s.wars[0]).kind, 'total');
    success(settle(P)); assert.equal(P.s.contentEvent.question.seat, 0); success(choose(P, 'DIP-01-2'));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[1].ruler.fromCard, 'DIP-01-2');
    assert.equal(P.s.mats[0].prestige, 3); assert.equal(P.s.mats[2].prestige, -3);
    assert.equal(P.s.mats[0].marriages.length, 0); assert.equal(P.s.mats[2].marriages.length, 0);
});
test('a saved answer revalidates the Peace term, target, Victor and human recipient before touching cards', () => {
    for (const mode of ['term', 'loser', 'victor', 'bot']) {
        const P = table(); discard(P, 'DIP-01-2'); success(settle(P));
        if (mode === 'term') P.s.contentEvent.peace.terms = 'board';
        if (mode === 'loser') P.s.contentEvent.peace.realm = 'castile';
        if (mode === 'victor') P.s.contentEvent.peace.seat = 2;
        if (mode === 'bot') P.s.mats[1].bot = true;
        assert.match(reject(P, cmd(P, 'd:DIP-01-2')).reason, /нет права|человеческой PR/);
        assert.ok(P.s.decks.DIP.discard.includes('DIP-01-2'));
    }
});
test('the completed journal names the replaced Ruler and still attributes Peace to the Victor', () => {
    const P = table(); discard(P, 'DIP-01-2'); success(settle(P)); success(choose(P, 'DIP-01-2'));
    const d = detail(P); assert.equal(d.ruler.name, 'Henri'); assert.equal(d.ruler.previous, 'Charles VII de Valois');
    assert.match(P.get('EUApp').lineText(view(P), { kind: 'peace', data: d }), /новый правитель.*Henri/);
    assert.match(P.get('EUApp').journal({ ...view(P), log: [{ kind: 'peace', seat: 1, data: d }] }).html, /eu-j-who">вы<\/span>/);
});
