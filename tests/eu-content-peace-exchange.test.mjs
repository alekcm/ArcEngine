// Solo p.15 nodes 14 → 15 → 17 → 18, with p.3 deterministic Tax priorities.
// Exercises real Peace commands/consent, not just matching a pair of Towns.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, answer, finishChoices } from './eu-content-support.mjs';

function table() {
    const P = contentTable();
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
    for (const m of Object.values(P.s.mats)) {
        for (const key of ['alliances', 'activeAllies', 'marriages', 'claims', 'cores', 'occupied', 'armies', 'units', 'colonies', 'rebels', 'rebelUnits', 'rebelTowns', 'casusBelli']) m[key] = [];
        for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.rebel; delete t.occupiedBy; }
        Object.assign(m, { prestige: 0, emperor: false, hasPassed: true, alliedUnits: 0, alliedManpower: 0, alliedStrength: {}, claimNos: {} });
    }
    return P;
}
function bot(P, seat = 0) {
    Object.assign(P.s.mats[seat], { bot: true, botPower: 5, botSpent: 0, botLevel: 'Hard' });
    P.s.bots[seat] = { realm: P.s.mats[seat].id, level: 'Hard' };
}
function war(P, a = 'austria', b = 'france') { P.s.wars.push({ id: a + ':' + b, attacker: a, defender: b }); }
function army(P, seat, count) {
    const m = P.s.mats[seat], where = m.towns.find(t => t.capital).area;
    m.armies = [{ where, units: [{ type: 'infantry', count }] }]; m.units = [{ where, type: 'infantry', count }];
}
function hold(P, seat, names, kind = 'towns') {
    for (const m of Object.values(P.s.mats)) for (const key of ['towns', 'vassals', 'occupied']) m[key] = m[key].filter(t => !names.includes(t.name));
    const tokens = names.map(name => {
        const p = P.get('EUGeography').province(name, P.s); assert.ok(p, name);
        return { name: p.name, area: p.area, size: p.size, unrest: false };
    });
    P.s.mats[seat][kind].push(...tokens); return tokens;
}
function occupy(P, seat, names) {
    for (const name of names) {
        const row = P.get('EUSiege').province(P.s, name); assert.ok(row, name);
        for (const m of Object.values(P.s.mats)) m.occupied = m.occupied.filter(t => t.name !== name);
        if (row.owner !== 'npr') for (const t of [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals, ...P.s.mats[row.seat].colonies]) {
            if ((t.name || t.area) === name) { t.occupiedBy = { seat, realm: P.s.mats[seat].id, size: row.size }; t.unrest = true; }
        }
        P.s.mats[seat].occupied.push({ name, area: row.area, size: row.size, owner: row.owner, ...(row.npr ? { npr: row.npr } : {}) });
    }
}
function quote(P, rows) { return plain(P.get('botPeaceExchange')(P.s, 'austria', 'france', rows)); }
function plan(P) { return P.get('botPeacePlan')(P.s, P.s.mats[0], P.s.wars[0]); }
function view(P, seat = 0) { return P.get('EUView').build(P.s, seat); }
function row(P, name) { return P.get('EUSiege').province(P.s, name); }
function command(P, reward = 'yes') { return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward }; }
function finish(P) { finishChoices(P); return P.s.log.findLast(l => l.kind === 'peace').data; }
function enforced() {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    hold(P, 0, ['Praha']); occupy(P, 1, ['Praha']); occupy(P, 0, ['Berry', 'Bourbon', 'Champagne']);
    assert.equal(plan(P).node, 9); return P;
}
function offered() {
    const P = enforced(); army(P, 0, 1); occupy(P, 2, ['Champagne']); war(P, 'france', 'castile');
    assert.equal(plan(P).node, 10); return P;
}

// An independent enumerator is intentionally only used on tiny test pools.
function exhaustive(rows, recover) {
    const sorted = rows.slice().sort((a, b) => (recover ? -1 : 1) * (a.tax - b.tax) || a.name.localeCompare(b.name));
    const sets = [];
    for (let mask = 0; mask < 2 ** sorted.length; mask++) {
        const selected = sorted.filter((_, i) => mask & 2 ** i);
        sets.push({ tax: selected.reduce((n, p) => n + p.tax, 0), names: selected.map(p => p.name),
            priority: sorted.map((_, i) => mask & 2 ** i ? '1' : '0').join('') });
    }
    return sets.sort((a, b) => b.tax - a.tax || b.priority.localeCompare(a.priority));
}
test('exact-total matching agrees with exhaustive subsets, including 1+1 ↔ 2 and impossible odd totals', () => {
    const P = table(); bot(P);
    const sequences = [[]];
    for (let n = 1; n <= 4; n++) for (let bits = 0; bits < 2 ** n; bits++) sequences.push(Array.from({ length: n }, (_, i) => 1 + Number(!!(bits & 2 ** i))));
    for (const own of sequences) for (const other of sequences) {
        const make = (taxes, mine) => taxes.map((tax, i) => ({ name: (mine ? 'Mine ' : 'Enemy ') + i, owner: mine ? 'austria' : 'france', tax,
            kind: 'town', size: tax === 2 ? 'large' : 'small', occupiedBy: { realm: mine ? 'france' : 'austria' } }));
        const a = make(own, true), b = make(other, false), A = exhaustive(a, true), B = exhaustive(b, false);
        const expected = A.find(s => B.some(t => s.tax === t.tax)), give = B.find(s => s.tax === expected.tax);
        assert.deepEqual(quote(P, [...a, ...b]), { tax: expected.tax, toBot: expected.names, toEnemy: give.names });
    }
});
test('the matching search is bounded by total Tax, not exponential in occupied provinces', { timeout: 2000 }, () => {
    const P = table(); bot(P);
    const rows = Array.from({ length: 80 }, (_, i) => ({ name: 'Enemy ' + i, owner: 'france', kind: 'town', size: 'small', occupiedBy: { realm: 'austria' } }))
        .concat(Array.from({ length: 40 }, (_, i) => ({ name: 'Mine ' + i, owner: 'austria', kind: 'town', size: 'large', occupiedBy: { realm: 'france' } })));
    const q = quote(P, rows); assert.equal(q.tax, 80); assert.equal(q.toBot.length, 40); assert.equal(q.toEnemy.length, 80);
});
test('recover high Tax first, return low Tax first, and resolve equal Tax alphabetically', () => {
    const P = enforced(); occupy(P, 1, ['Tirol', 'Karnten']);
    occupy(P, 2, ['Champagne']);
    assert.deepEqual(quote(P), { tax: 2, toBot: ['Praha'], toEnemy: ['Berry', 'Bourbon'] });
    // At the same 2-Tax budget there are now three Small Enemy Towns: take the first two.
    occupy(P, 0, ['Limousin']);
    assert.deepEqual(quote(P), { tax: 3, toBot: ['Praha', 'Karnten'], toEnemy: ['Berry', 'Bourbon', 'Limousin'] });
});
test('preview and row ordering cannot mutate the state, consume RNG or change a tie result', () => {
    const P = enforced(), before = JSON.stringify(P.s), rows = P.get('EUSiege').provinces(P.s), expected = quote(P);
    assert.deepEqual(quote(P, rows.slice().reverse()), expected);
    assert.deepEqual(quote(P, rows.concat(rows)), expected, 'a paired Vassal is still one Province');
    for (const seat of [-1, 0, 1, 2]) view(P, seat);
    assert.equal(JSON.stringify(P.s), before);
});
test('enforced exchange restores lawful ownership without ransom, conquest Prestige or loss Claims for returned land', () => {
    const P = enforced(), money = Object.values(P.s.mats).map(m => m.ducats);
    success(P.run({ t: 'peaceStep' }));
    const q = P.s.contentEvent.question; assert.equal(q.seat, 1); assert.equal(q.task.step.op, 'peaceLostClaims');
    assert.deepEqual(plain(q.choices.map(c => c.id)), ['SEINE'], 'LOIRE and BOHEMIA were returned, not lost');
    const d = finish(P);
    assert.deepEqual(plain(d.exchange), { tax: 2, toBot: ['Praha'], toEnemy: ['Berry', 'Bourbon'] });
    assert.deepEqual(plain(d.kept), ['Champagne']); assert.equal(d.ducats, 0); assert.equal(d.prestige, 2);
    for (const [name, owner] of [['Praha', 'austria'], ['Berry', 'france'], ['Bourbon', 'france']]) {
        assert.equal(row(P, name).owner, owner); assert.equal(row(P, name).occupiedBy, null);
        assert.equal(P.s.mats[row(P, name).seat].towns.find(t => t.name === name).unrest, false);
    }
    assert.deepEqual(Object.values(P.s.mats).map(m => m.ducats), money);
    assert.deepEqual(plain(P.s.mats[0].missionPeace), ['Champagne']); assert.equal(P.s.mats[0].botPower, 5);
    assert.equal(P.s.mats[0].prestige, 2); assert.deepEqual(plain(P.s.mats[0].claims), []);
    assert.ok(P.s.mats[0].towns.find(t => t.name === 'Champagne').unrest); assert.equal(P.s.wars.length, 0);
    assert.match(P.get('EUApp').lineText(view(P), { kind: 'peace', data: d }), /взаимный возврат по 2 Tax: Praha ↔ Berry, Bourbon/);
    const journal = P.get('EUApp').journal({ ...view(P), log: [{ kind: 'peace', seat: 1, data: d }] });
    assert.match(journal.html, /eu-j-who">вы<\/span>/, 'recipient finishing a Claim is not the Peace proposer');
});
test('two Small Bot Towns can recover for one Large Enemy Town; an unmatched preferred Small must be skipped', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    occupy(P, 1, ['Tirol', 'Karnten']); occupy(P, 0, ['Berry', 'Champagne']);
    assert.deepEqual(quote(P), { tax: 2, toBot: ['Karnten', 'Tirol'], toEnemy: ['Champagne'] });
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.deepEqual(plain(d.kept), ['Berry']); assert.equal(P.s.mats[0].prestige, 1);
});
test('no exact positive total means no exchange: both sides keep the unmatched occupations', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    occupy(P, 1, ['Tirol']); occupy(P, 0, ['Champagne']);
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.deepEqual(plain(d.exchange), { tax: 0, toBot: [], toEnemy: [] });
    assert.equal(row(P, 'Tirol').owner, 'france'); assert.equal(row(P, 'Champagne').owner, 'austria');
    assert.deepEqual(plain(P.s.mats[0].claims), ['TIROL']); assert.equal(P.s.mats[0].prestige, 2);
});
test('largest exact common total may be less than either side has: unmatched provinces are still retained', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    occupy(P, 1, ['Tirol', 'Karnten', 'Lienz']); occupy(P, 0, ['Champagne', 'Lyon']);
    assert.deepEqual(quote(P), { tax: 2, toBot: ['Karnten', 'Lienz'], toEnemy: ['Champagne'] });
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.deepEqual(new Set(d.kept), new Set(['Tirol', 'Lyon'])); assert.equal(row(P, 'Tirol').owner, 'france');
    assert.equal(row(P, 'Lyon').owner, 'austria'); assert.equal(P.s.mats[0].prestige, 2);
});
test('both Capitals return before matching; their Tax never finances node 15 and their bonuses happen once', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    occupy(P, 1, ['Wien', 'Tirol']); occupy(P, 0, ['Paris', 'Berry', 'Champagne']);
    assert.deepEqual(quote(P), { tax: 1, toBot: ['Tirol'], toEnemy: ['Berry'] });
    const money = [P.s.mats[0].ducats, P.s.mats[1].ducats];
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.deepEqual(plain(d.returned.slice(0, 2)), ['Wien', 'Paris']);
    assert.deepEqual(new Set(d.returned), new Set(['Wien', 'Paris', 'Tirol', 'Berry']));
    assert.deepEqual(plain(d.kept), ['Champagne']); assert.equal(P.s.mats[0].botPower, 7); assert.equal(P.s.mats[0].prestige, 4);
    assert.deepEqual([P.s.mats[0].ducats, P.s.mats[1].ducats], money);
});
test('a Capital is returned even when it is the only occupied Enemy Province: it cannot buy back another Town', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    occupy(P, 1, ['Tirol']); occupy(P, 0, ['Paris']);
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.equal(d.exchange.tax, 0); assert.deepEqual(plain(d.returned), ['Paris']); assert.deepEqual(plain(d.kept), ['Tirol']);
    assert.equal(P.s.mats[0].prestige, 2); assert.equal(P.s.mats[0].botPower, 9);
});
test('paired Large Enemy Vassals count once and return both original tokens, with their Realm preserved', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    const [token] = hold(P, 1, ['Lisboa'], 'vassals'); token.realm = 'portugal'; P.s.mats[1].vassals.push({ ...token });
    occupy(P, 1, ['Tirol', 'Karnten']); occupy(P, 0, ['Lisboa', 'Berry']);
    assert.deepEqual(quote(P), { tax: 2, toBot: ['Karnten', 'Tirol'], toEnemy: ['Lisboa'] });
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    const tokens = P.s.mats[1].vassals.filter(t => t.name === 'Lisboa'); assert.equal(tokens.length, 2);
    assert.ok(tokens.every(t => t.realm === 'portugal' && !t.occupiedBy && !t.unrest));
    assert.equal(P.s.mats[1].towns.some(t => t.name === 'Lisboa'), false); assert.deepEqual(plain(d.kept), ['Berry']);
});
test('Bot Vassals are not Bot Towns eligible for recovery, even in a legacy state containing them', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    hold(P, 0, ['Praha'], 'vassals'); occupy(P, 1, ['Praha', 'Tirol']); occupy(P, 0, ['Berry', 'Champagne', 'Lyon']);
    assert.deepEqual(quote(P), { tax: 1, toBot: ['Tirol'], toEnemy: ['Berry'] });
    success(P.run({ t: 'peaceStep' })); finish(P);
    assert.equal(row(P, 'Praha').owner, 'france'); assert.deepEqual(plain(P.s.mats[0].claims), []);
});
test('a Colonial Town is recoverable without replacing its original colony token', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    P.s.mats[0].colonies.push({ area: 'NEW ENGLAND', type: 'small', unrest: false });
    occupy(P, 1, ['NEW ENGLAND']); occupy(P, 0, ['Berry', 'Champagne']);
    assert.deepEqual(quote(P), { tax: 1, toBot: ['NEW ENGLAND'], toEnemy: ['Berry'] });
    success(P.run({ t: 'peaceStep' })); finish(P);
    assert.deepEqual(plain(P.s.mats[0].colonies), [{ area: 'NEW ENGLAND', type: 'small', unrest: false }]);
    assert.equal(P.s.mats[1].colonies.length, 0);
});
test('third-party occupation/War survives; it is neither exchanged nor counted as retained land in this Peace', () => {
    const P = enforced(); occupy(P, 2, ['Champagne']); occupy(P, 0, ['Lyon']); war(P, 'france', 'castile');
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.equal(row(P, 'Champagne').owner, 'france'); assert.equal(row(P, 'Champagne').occupiedBy.realm, 'castile');
    assert.equal(P.s.wars.length, 1); assert.equal(P.s.wars[0].id, 'france:castile');
    assert.deepEqual(plain(d.kept), ['Lyon']); assert.equal(d.exchange.toEnemy.includes('Champagne'), false);
});
test('Active NPR Ally land is not a substitute for the Enemy PR Towns/Vassals specified at node 15', () => {
    const P = table(); bot(P); war(P); war(P, 'austria', 'denmark'); army(P, 0, 4); army(P, 1, 1);
    P.s.mats[1].alliances = ['denmark']; P.s.mats[1].activeAllies = ['denmark'];
    occupy(P, 1, ['Tirol']); occupy(P, 0, ['Lund', 'Berry']);
    assert.deepEqual(quote(P), { tax: 1, toBot: ['Tirol'], toEnemy: ['Berry'] });
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.deepEqual(plain(d.kept), ['Lund']); assert.equal(row(P, 'Lund').owner, 'austria'); assert.equal(P.s.wars.length, 0);
});
test('node 5 includes the Capital within its 5-Tax relief and skips both node-14 bonuses and node-15 exchange', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    const land = ['Paris', 'Berry', 'Bourbon', 'Limousin', 'Saintonge', 'Poitou'];
    P.s.mats[1].towns = P.s.mats[1].towns.filter(t => land.includes(t.name)); // a genuine 7-Tax Realm
    occupy(P, 0, land);
    assert.equal(plan(P).node, 5); const money = P.s.mats[1].ducats;
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.equal(d.exchange, undefined); assert.ok(d.returned.includes('Paris'));
    assert.equal(d.returned.reduce((n, name) => n + P.get('EUSiege').taxValue(row(P, name)), 0), 5);
    assert.equal(P.s.mats[0].botPower, 5); assert.equal(P.s.mats[1].ducats, money); assert.equal(d.ducats, 0);
    assert.equal(P.s.mats[0].prestige, 10 + d.kept.reduce((n, name) => n + P.get('EUSiege').taxValue(row(P, name)), 0));
});
test('a human enforcing Keep Board against a Bot does not silently apply the Bot chart exchange', () => {
    const P = enforced(); delete P.s.mats[0].bot; delete P.s.bots[0]; bot(P, 1);
    success(P.run({ t: 'peace', realm: 'france', term: 'board' })); const d = finish(P);
    assert.equal(d.exchange, undefined); assert.equal(row(P, 'Praha').owner, 'france'); assert.equal(row(P, 'Berry').owner, 'austria');
    assert.equal(P.s.mats[0].prestige, 0);
});
test('a White route with a possible partial exchange returns everything without executing node 15', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    occupy(P, 0, ['Berry']); occupy(P, 1, ['Tirol', 'Karnten']);
    P.s.mats[0].towns.filter(t => !t.occupiedBy).slice(0, 2).forEach(t => { t.unrest = true; });
    assert.equal(quote(P).tax, 1); success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent.offer.term, 'white');
    assert.equal(P.s.contentEvent.offer.exchange, undefined); success(answer(P, 'yes')); const d = finish(P);
    assert.equal(d.exchange, undefined); assert.equal(d.kept.length, 0); assert.equal(P.s.mats[0].prestige, -1);
    assert.equal(row(P, 'Berry').owner, 'france'); assert.equal(row(P, 'Tirol').owner, 'austria');
});
test('Surrender returns all occupations, not just the equal subset, and awards only the printed surrender result', () => {
    const P = enforced(); success(P.run({ t: 'surrender', realm: 'austria' }, 1));
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.equal(d.exchange, undefined); assert.equal(d.terms, 'humiliation'); assert.equal(d.kept.length, 0);
    assert.equal(P.s.mats[0].prestige, 10); assert.equal(P.s.mats[1].prestige, -10); assert.equal(P.s.mats[0].botPower, 5);
});
test('Total against an NPR keeps the annexation route, never the occupied-Town exchange', () => {
    const P = table(); bot(P); war(P, 'austria', 'denmark'); army(P, 0, 4);
    occupy(P, 0, P.get('EUSiege').realmProvinces(P.s, 'denmark').map(p => p.name));
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.equal(d.terms, 'annexation'); assert.equal(d.exchange, undefined); assert.ok(d.kept.length > 0);
});
test('saved Board offer quotes the exact exchange only to its recipient; acceptance replays identically and cannot repeat', () => {
    const P = offered(); const before = plain(P.s.mats); success(P.run({ t: 'peaceStep' }));
    assert.equal(P.s.contentEvent.source, 'peaceOffer'); assert.deepEqual(plain(P.s.contentEvent.offer.exchange), { tax: 2, toBot: ['Praha'], toEnemy: ['Berry', 'Bourbon'] });
    assert.equal(view(P, 0).eventResolution.decision, undefined); assert.equal(view(P, -1).eventResolution.decision, undefined);
    assert.match(view(P, 1).eventResolution.decision.text, /по 2 Tax: вам — Berry, Bourbon; боту — Praha/);
    assert.deepEqual(plain(P.s.mats), before, 'a proposal alone returns no Province and grants no rewards');
    const cmd = command(P); reject(P, cmd); reject(P, cmd, -1); reject(P, { ...cmd, targets: { exchange: ['Paris'] } }, 1);
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    success(P.run(cmd, 1)); success(P.R.apply(saved.state, cmd, { seat: 1 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(row(P, 'Praha').owner, 'austria');
    assert.equal(P.s.mats[0].prestige, 0); assert.equal(P.s.mats[0].botPower, 5); assert.equal(P.s.wars.length, 1);
    assert.deepEqual(plain(finish(P).kept), []); reject(P, cmd, 1);
});
test('refusing a Board offer preserves occupations, resources, Claims and the War', () => {
    const P = offered(); success(P.run({ t: 'peaceStep' })); const mats = plain(P.s.mats), wars = plain(P.s.wars);
    success(answer(P, 'no')); assert.equal(P.s.contentEvent, null); assert.deepEqual(plain(P.s.mats), mats); assert.deepEqual(plain(P.s.wars), wars);
    assert.equal(P.s.log.some(l => l.kind === 'peace'), false); assert.equal(P.s.log.at(-1).kind, 'peaceDeclined');
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent, null, 'the refused offer cannot be repeated in the same Bot window');
});
test('legacy saved offers without an exchange quote show and execute the same pure plan', () => {
    const P = offered(); success(P.run({ t: 'peaceStep' })); delete P.s.contentEvent.offer.exchange;
    P.s.contentEvent.question.task.step.label = 'Принять предложение: Keep Current Board State?';
    const before = JSON.stringify(P.s); assert.match(view(P, 1).eventResolution.decision.text, /вам — Berry, Bourbon; боту — Praha/);
    assert.equal(JSON.stringify(P.s), before); success(answer(P, 'yes')); assert.equal(finish(P).exchange.tax, 2);
});
test('a stale quoted exchange is rejected atomically instead of accepting a different bargain', () => {
    const P = offered(); success(P.run({ t: 'peaceStep' }));
    P.s.contentEvent.offer.exchange.toEnemy = ['Champagne'];
    assert.match(reject(P, command(P), 1).reason, /обмен изменился/);
    assert.equal(P.s.wars.length, 2); assert.equal(row(P, 'Praha').occupiedBy.realm, 'france');
});
test('Bot-to-Bot equal Army/equal occupied Tax offer exchanges without a fabricated human decision', () => {
    const P = table(); bot(P); bot(P, 1); war(P); army(P, 0, 2); army(P, 1, 2);
    hold(P, 0, ['Praha']); occupy(P, 1, ['Praha']); occupy(P, 0, ['Berry', 'Bourbon']);
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.equal(d.exchange.tax, 2); assert.equal(P.s.contentEvent, null); assert.equal(P.s.wars.length, 0);
    assert.deepEqual([P.s.mats[0].prestige, P.s.mats[1].prestige], [0, 0]);
    assert.deepEqual([P.s.mats[0].botPower, P.s.mats[1].botPower], [5, 5]);
});
test('a Bot refusing unequal occupied Tax receives no exchange or aftermath benefits', () => {
    const P = table(); bot(P); bot(P, 1); war(P); army(P, 0, 2); army(P, 1, 2);
    occupy(P, 1, ['Tirol']); occupy(P, 0, ['Berry', 'Champagne']); const mats = plain(P.s.mats);
    success(P.run({ t: 'peaceStep' })); assert.deepEqual(plain(P.s.mats), mats); assert.equal(P.s.wars.length, 1);
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.log.at(-1).data.declined, true);
});
test('node 17 uses current Enemy Core tokens, not only the original printed flag', () => {
    const P = table(); bot(P); war(P); army(P, 0, 4); army(P, 1, 1);
    hold(P, 0, ['Praha']); hold(P, 1, ['Lisboa', 'Beira', 'Porto']); P.s.mats[1].cores = ['PORTUGAL'];
    occupy(P, 1, ['Praha']); occupy(P, 0, ['Lisboa', 'Beira', 'Porto']);
    success(P.run({ t: 'peaceStep' })); const d = finish(P);
    assert.deepEqual(plain(d.kept), ['Lisboa']); assert.equal(P.s.mats[0].prestige, 2);
});
test('DNPR/Core overrides suppress obsolete Enemy flags; exchanged-away Cores never score', () => {
    for (const override of ['dnpr', 'core']) {
        const P = enforced();
        if (override === 'dnpr') P.s.dnprLand = { Champagne: 'dnpr-pink' }; else P.s.mats[2].cores = ['SEINE'];
        success(P.run({ t: 'peaceStep' })); const d = finish(P);
        assert.deepEqual(plain(d.kept), ['Champagne']); assert.equal(P.s.mats[0].prestige, 0);
    }
});
test('returning a Bot Town may complete a previously Claimed Area, but node-18 cleanup still waits for the saved human loss decision', () => {
    const P = enforced(); hold(P, 0, ['Lisboa', 'Beira', 'Porto']);
    // Replace the recovered Town with Lisboa, preserving the 2-Tax exchange.
    delete P.s.mats[0].towns.find(t => t.name === 'Praha').occupiedBy; P.s.mats[1].occupied = P.s.mats[1].occupied.filter(t => t.name !== 'Praha');
    occupy(P, 1, ['Lisboa']); P.s.mats[0].claims = ['PORTUGAL']; P.s.mats[0].claimNos = { PORTUGAL: 1 };
    success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent.question.seat, 1);
    assert.equal(P.s.mats[0].prestige, 2); assert.equal(P.s.mats[0].botSpent, 0); assert.deepEqual(plain(P.s.mats[0].cores), []);
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved); const c = { ...command(P, 'resolve'), targets: { pick: ['SEINE'] } };
    success(P.run(c, 1)); success(P.R.apply(saved.state, c, { seat: 1 })); assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state));
    assert.equal(P.s.mats[0].prestige, 4); assert.equal(P.s.mats[0].botSpent, 1); assert.deepEqual(plain(P.s.mats[0].cores), ['PORTUGAL']);
    assert.deepEqual(plain(P.s.mats[0].claims), []); assert.equal(finish(P).exchange.toBot[0], 'Lisboa'); reject(P, c, 1);
});
