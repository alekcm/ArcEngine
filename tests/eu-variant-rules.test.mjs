// Printed variant rules the lobby turns on: S4-04 "Even Faster" (one Event per
// Round, the starred decks) and S4-05 "Imperial Favors" (the S3-04 tokens).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page } from './eu-page.mjs';
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));

function table(id, ids) {
    const P = page(), get = n => P.env.get(n), R = get('EURules'), s = P.State.create({ seed: 5, scenario: id });
    s.seats.push({ seat: 0, realm: null, host: true, ready: true, name: 'host', connected: true });
    const r = R.apply(s, { t: 'setVariants', ids }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    const d = R.apply(s, { t: 'setDnprs', on: true }, { seat: 0 }); assert.equal(d.ok, true, d.reason);
    const sc = R.tableScenario(s);
    for (const [seat, realm] of sc.realms.entries()) {
        if (seat) s.seats.push({ seat, realm, host: false, ready: true, name: realm, connected: true });
        else s.seats[0].realm = realm;
        if ((sc.requiredBots || []).includes(realm)) { s.bots ||= {}; s.bots[seat] = { realm, level: 'normal' }; }
        const count = Math.min(sc.missions.picks || 0, R.startingMissions(s, realm).length);
        if (count) s.missionPicks[seat] = R.startingMissions(s, realm).slice(0, count).map(m => m.id);
    }
    const started = R.apply(s, { t: 'start' }, { seat: 0 }); assert.equal(started.ok, true, started.reason);
    return { P, get, R, s, sc, run: (cmd, seat = 0) => R.apply(s, cmd, { seat }) };
}

test('S4-04 Even Faster: one Event per Round and only the Realm-specific plus starred Events are dealt', () => {
    const T = table('S4-04', ['even-faster']);
    assert.equal(T.sc.rules.eventActions, 1);
    const age1 = T.sc.eventDecks.find(d => d.age === 1);
    same(age1.first.filter(id => /[AB]/.test(id)), ['169B']);
    same(age1.second.filter(id => /[AB]/.test(id)), ['170B']);
    assert.ok(age1.first.includes('122-1') && age1.first.includes('112-1'), 'Realm Events stay');
    const age3 = T.sc.eventDecks.find(d => d.age === 3);
    same(age3.first.filter(id => /[AB]/.test(id)).sort(), ['32A-3', '371B']);
    same(age3.second.filter(id => /[AB]/.test(id)).sort(), ['31A-3', '372B']);
    assert.equal(T.get('eventsNeeded')(T.s), 1);
    // Combined with the 3-Player Variant the Papal Events leave as printed.
    const U = table('S4-04', ['even-faster', '3p']);
    assert.ok(!U.sc.realms.includes('papal-states'));
    assert.ok(!U.sc.eventDecks.find(d => d.age === 1).first.includes('112-1'));
});

test('S4-05 Imperial Favors: Change National Focus buys a token with the most Elector Influence; the Supply holds six', () => {
    const T = table('S4-05', ['imperial-favors']);
    assert.equal(T.sc.rules.imperialFavors, true);
    T.s.turn.phase = 'action';
    const seat = T.s.turn.seat, mat = T.s.mats[seat];
    assert.equal(mat.imperialFavors, 0, 'every PR starts without tokens');
    const electors = T.get('EURulesData').HRE.ELECTOR_AREAS;
    for (const m of Object.values(T.s.mats)) m.influence = (m.influence || []).filter(i => !electors.includes(String(i.area).toUpperCase()));
    const refused = T.run({ t: 'changeFocus', favor: true }, seat);
    assert.equal(refused.ok, false); assert.match(refused.reason, /курфюрст/);
    mat.influence.push({ area: electors[0], value: 2 });
    mat.monarch.dip = 3;
    const r = T.run({ t: 'changeFocus', favor: true }, seat);
    assert.equal(r.ok, true, r.reason);
    assert.equal(mat.imperialFavors, 1); assert.equal(mat.monarch.dip, 2);
    assert.equal(T.s.log.at(-1)?.data?.favor?.realm ?? mat.id, mat.id);
    // The Supply is six tokens: the seventh comes from the PR with the most.
    const other = Object.values(T.s.mats).find(m => m !== mat && !m.bot);
    other.imperialFavors = 6; mat.imperialFavors = 0;
    T.s.turn.seat = seat; mat.focusTakenRound = null;
    mat.monarch.dip = 3;
    const again = T.run({ t: 'changeFocus', favor: true }, seat);
    assert.equal(again.ok, true, again.reason);
    assert.equal(mat.imperialFavors, 1); assert.equal(other.imperialFavors, 5);

    // Without the variant the field is refused.
    const plain = table('S4-05', []); plain.s.turn.phase = 'action';
    const no = plain.run({ t: 'changeFocus', favor: true }, plain.s.turn.seat);
    assert.equal(no.ok, false); assert.match(no.reason, /Imperial Favors/);
});

test('S4-05 Imperial Favors: the host may shift the NPR Emperor die by one token; a token keeps the Alliance with the ›Austrian DNPR', () => {
    const T = table('S4-05', ['imperial-favors']);
    const human = Object.values(T.s.mats).find(m => !m.bot), seat = Number(Object.keys(T.s.mats).find(k => T.s.mats[k] === human));
    assert.ok(human, 'the table seats a human');
    human.imperialFavors = 2;
    const none = T.run({ t: 'nprEmperor', roll: 3, favorSeat: 99, favorDelta: 1 }, 0);
    assert.equal(none.ok, false); assert.match(none.reason, /Imperial Favor/);
    const r = T.run({ t: 'nprEmperor', roll: 3, favorSeat: seat, favorDelta: 1 }, 0);
    if (r.ok) assert.equal(human.imperialFavors, 1, 'the token is spent with the roll');
    else { assert.match(r.reason, /императора/); assert.equal(human.imperialFavors, 1); }
    // ›Austria is the green DNPR of S4-05: its Alliance drops in B1 once its Tax Income reaches the printed line.
    assert.ok(T.sc.dynamicNprs.some(r => r.realm === 'austria' && r.colour === 'green'), 'S4-05 plays ›Austria as the green DNPR');
    const EUNpr = T.get('EUNpr');
    for (let i = 0; i < 6 && EUNpr.baseTax(T.s, 'austria') < T.get('EURulesData').CLEANUP.DNPR_TAX_DROP; i++) T.get('dnprExpand')(T.s, 'green');
    assert.ok(EUNpr.baseTax(T.s, 'austria') >= T.get('EURulesData').CLEANUP.DNPR_TAX_DROP, 'the expanded ›Austria reaches the B1 line');
    human.imperialFavors = 1;
    human.alliances = [...new Set([...(human.alliances || []), 'austria'])];
    T.get('runCleanup')(T.s);
    assert.ok(human.alliances.includes('austria'), 'the Alliance survives the Phase 5 expiry');
    assert.equal(human.imperialFavors, 0);
    T.get('runCleanup')(T.s);
    assert.ok(!human.alliances.includes('austria'), 'without a token the DNPR Alliance drops');
});
