// The printed optional variants of the Scenario pages, chosen in the lobby
// (`setVariants`): 3-/5-Player rosters, Bot additions, DNPR swaps, Event deck
// add/remove/replace lines, Shorter/Longer games, Flavor Pack swaps.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page } from './eu-page.mjs';

function lobby(id, ids = []) {
    const P = page(), get = n => P.env.get(n), R = get('EURules'), s = P.State.create({ seed: 11, scenario: id });
    const base = R.scenarioOf(s);
    s.seats.push({ seat: 0, realm: null, host: true, ready: true, name: 'host', connected: true });
    let last = { ok: true };
    if (ids.length) { last = R.apply(s, { t: 'setVariants', ids }, { seat: 0 }); }
    const sc = R.tableScenario(s);
    return { P, get, R, s, sc, base, last };
}

function seatAll({ get, R, s, sc }) {
    for (const [seat, realm] of sc.realms.entries()) {
        if (seat) s.seats.push({ seat, realm, host: false, ready: true, name: realm, connected: true });
        else s.seats[0].realm = realm;
        if ((sc.requiredBots || []).includes(realm)) { s.bots ||= {}; s.bots[seat] = { realm, level: 'normal' }; }
        const setup = get('EUPlayers').setupFor(get('EUPlayers').realm(realm), s, sc);
        if (setup?.provinceChoice) s.provinceChoices[seat] = 0;
        const count = Math.min(sc.missions.picks || 0, R.startingMissions(s, realm).length);
        if (count) s.missionPicks[seat] = R.startingMissions(s, realm).slice(0, count).map(m => m.id);
        if (sc.rules.extraPower) {
            const power = { adm: 0, dip: 0, mil: 0 }; let remaining = sc.rules.extraPower;
            for (const field of Object.keys(power)) { power[field] = Math.min(remaining, (sc.rules.powerCap || 10) - 3); remaining -= power[field]; }
            s.powerChoices[seat] = power;
        }
    }
}
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
const deck = (sc, age) => sc.eventDecks.find(d => d.age === age);
const all = (sc, age) => [...deck(sc, age).first, ...deck(sc, age).second];

test('every Scenario page lists its printed variants; ids are unique and each Event line names cards the box holds', () => {
    const P = page(), R = P.env.get('EURules'), data = P.env.get('EU_DATA');
    const cards = new Set(data.events.cards.map(c => c.id));
    const withVariants = data.scenarios.scenarios.filter(sc => (sc.variants || []).length);
    assert.ok(withVariants.length >= 20, 'pages with variants: ' + withVariants.length);
    for (const sc of data.scenarios.scenarios) {
        const ids = (sc.variants || []).map(v => v.id);
        assert.equal(new Set(ids).size, ids.length, sc.id + ' duplicate variant id');
        for (const v of sc.variants || []) {
            assert.ok(v.title && v.source, sc.id + '/' + v.id);
            if (v.missingCards) { assert.ok(v.manual, `${sc.id}/${v.id}: a variant with missing cards is a reminder`); continue; }
            for (const spec of Object.values(v.events || {})) {
                for (const list of [spec.add, spec.remove, spec.setAB]) for (const id of [...(list?.first || []), ...(list?.second || [])]) assert.ok(cards.has(id), `${sc.id}/${v.id}: no card ${id}`);
                for (const half of ['first', 'second']) for (const [o, i] of (spec.swap?.[half] || [])) { assert.ok(cards.has(o), `${sc.id}/${v.id}: ${o}`); assert.ok(cards.has(i), `${sc.id}/${v.id}: ${i}`); }
            }
            for (const a of v.add || []) assert.ok(data.realms.realms.some(r => r.id === a.realm), `${sc.id}/${v.id}: realm ${a.realm}`);
        }
    }
    // A plain table (no variant chosen) is the page itself — the same object.
    const s = P.State.create({ seed: 1, scenario: 'S1-01' });
    assert.equal(R.scenarioOf(s), data.scenarios.scenarios.find(x => x.id === 'S1-01'));
});

test('S1-01 3-Player Variant: ›Austria out, its Events removed, 11A-2 → 11A-3 and 256B → 255B swapped; the lobby refuses an unknown id', () => {
    const T = lobby('S1-01', ['3p']);
    assert.equal(T.last.ok, true, T.last.reason);
    same(T.sc.realms, ['france', 'castile', 'england']);
    assert.ok(!all(T.sc, 1).includes('101-1') && !all(T.sc, 1).includes('159B'));
    assert.ok(all(T.sc, 1).includes('11A-3') && !all(T.sc, 1).includes('11A-2'));
    assert.ok(all(T.sc, 2).includes('255B') && !all(T.sc, 2).includes('256B'));
    assert.equal(T.sc.notes.length, 1);
    assert.equal(T.R.apply(T.s, { t: 'setVariants', ids: ['nope'] }, { seat: 0 }).ok, false);
    seatAll(T);
    const r = T.R.apply(T.s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(Object.keys(T.s.mats).length, 3);
    assert.ok(!T.s.eventDeck.draw.concat(T.s.eventDisplay.map(e => e.id)).includes('101-1'));
});

test('S1-01 5-Player Variant: ›Denmark 4th in Turn order, Cardinal #5, its Events added, generic Missions 1A/1B/1C to start', () => {
    const T = lobby('S1-01', ['5p']);
    same(T.sc.realms, ['france', 'castile', 'england', 'denmark', 'austria']);
    assert.ok(deck(T.sc, 1).first.includes('108-1') && deck(T.sc, 1).second.includes('156B'));
    assert.equal(T.R.openingCuria(T.s).track[4], 'denmark');
    assert.equal(T.s.opts.maxSeats, 5);
    const marks = T.R.startingMissions(T.s, 'denmark').map(m => T.get('missionMark')(m)).sort();
    same(marks, ['1A', '1B', '1C']);
    seatAll(T);
    const r = T.R.apply(T.s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(T.s.curia.track[4], 'denmark');
    // One group at a time: switching to 3p drops 5p.
    const two = T.R.apply(T.s, { t: 'setVariants', ids: ['5p', '3p'] }, { seat: 0 });
    assert.equal(two.ok, false, 'a started game is not re-dealt');
    const U = lobby('S1-01', ['5p', '3p']);
    same(U.sc.picked, ['3p']); assert.equal(U.sc.realms.length, 3);
});

test('S1-01 One and Three Age Variants set the number of Rounds; Three Ages deals the optional Age III deck', () => {
    const one = lobby('S1-01', ['one-age']); assert.equal(one.sc.rounds, 4);
    const three = lobby('S1-01', ['three-ages']); assert.equal(three.sc.rounds, 12);
    assert.ok(deck(three.sc, 3) && deck(three.sc, 3).first.includes('301-1'));
    assert.equal(lobby('S1-01').sc.rounds, 8);
    const both = lobby('S1-01', ['three-ages', '3p']);
    assert.ok(!all(both.sc, 3).includes('301-1'), 'the 3-Player line for Age III applies to the dealt deck');
    const s2 = lobby('S2-01', ['end-age-2']); assert.equal(s2.sc.rounds, 8);
});

test('S1-03 3-Player Variant: ›France becomes the blue DNPR instead of ›Austria, with the printed Provinces', () => {
    const T = lobby('S1-03', ['3p']);
    same(T.sc.realms, ['portugal', 'castile', 'england']);
    assert.ok(T.sc.dynamicNprs.some(r => r.realm === 'france' && r.colour === 'blue' && r.forced));
    assert.ok(!T.sc.dynamicNprs.some(r => r.realm === 'austria'));
    assert.ok(T.sc.rules.dnprProvinces.france.includes('Paris'));
    seatAll(T);
    const r = T.R.apply(T.s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(T.s.dnprLand['Paris'], 'france');
});

test('S1-04 2-Player Variant with no Bots: two seats, the §20.2 rules, the printed Event replacements', () => {
    const T = lobby('S1-04', ['2p-no-bots']);
    same(T.sc.realms, ['france', 'castile']);
    assert.ok(all(T.sc, 2).includes('255B') && !all(T.sc, 2).includes('201-1'));
    assert.ok(deck(T.sc, 2).second.includes('261B') && !deck(T.sc, 2).second.includes('262B'));
    seatAll(T);
    const r = T.R.apply(T.s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(T.s.twoPlayers, true);
    assert.equal(T.R.twoPlayerVariant(T.s), true);
});

test('S1-06 Variant with 3 Bots: PolandBot 2nd in Turn order, a required Bot, Cardinal #4', () => {
    const T = lobby('S1-06', ['3-bots']);
    same(T.sc.realms, ['brandenburg', 'poland', 'austria', 'denmark']);
    assert.ok(T.sc.requiredBots.includes('poland'));
    assert.equal(T.R.openingCuria(T.s).track[3], 'poland');
    assert.ok(deck(T.sc, 1).first.includes('107-1'));
    seatAll(T);
    const r = T.R.apply(T.s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.ok(T.s.mats[1].bot && T.s.mats[1].id === 'poland');
});

test('S2-02 5-Player Variant with ›Mamluks: 2nd in Turn order, ALGIERS and the Western Med. in play, Trade cards kept, printed Missions', () => {
    const T = lobby('S2-02', ['5p-mamluks']);
    assert.equal(T.sc.realms[1], 'mamluks');
    assert.ok(T.base.offLimitsAreas.includes('ALGIERS') && !T.sc.offLimitsAreas.includes('ALGIERS'));
    assert.ok(!T.sc.offLimitsSeas.includes('WESTERN MEDITERRANEAN'));
    assert.ok(T.sc.rules.tradeKeep.includes('T11-2'));
    const marks = T.get('missionPool')(T.s, 'mamluks').map(m => T.get('missionMark')(m));
    assert.ok(marks.includes('1D') && marks.includes('5A'), marks.join());
    assert.equal(T.sc.missions.picks, 2);
    const six = lobby('S2-02', ['6p']);
    same(six.sc.realms, ['ottomans', 'mamluks', 'austria', 'denmark', 'poland', 'muscovy']);
    same(six.sc.offLimitsSeas, []);
    assert.ok(deck(six.sc, 2).second.includes('259B') && !deck(six.sc, 2).second.includes('262B'));
    seatAll(six);
    const r = six.R.apply(six.s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(Object.keys(six.s.mats).length, 6);
});

test('S3-01 5-player variant with ›Papal States takes the Roma Cardinal; ›Brandenburg takes Cardinal #5', () => {
    const papal = lobby('S3-01', ['5p-papal-states']);
    assert.equal(papal.R.openingCuria(papal.s).roma, 'papal-states');
    assert.ok(deck(papal.sc, 4).first.includes('412-1'));
    const bb = lobby('S3-01', ['5p-brandenburg']);
    assert.equal(bb.R.openingCuria(bb.s).track[4], 'brandenburg');
});

test('S3-02 No Bots Variant: the Bots become DNPRs, the two players play §20.2; AustriaBot variant adds a Bot with 5 Events and no +1', () => {
    const T = lobby('S3-02', ['no-bots']);
    same(T.sc.realms, ['papal-states', 'venice']);
    same(T.sc.requiredBots, []);
    assert.ok(T.sc.dynamicNprs.some(r => r.realm === 'france' && r.colour === 'blue') && T.sc.dynamicNprs.some(r => r.realm === 'spain' && r.colour === 'orange'));
    assert.ok(deck(T.sc, 2).first.includes('254B') && !deck(T.sc, 2).first.includes('202-1'));
    assert.ok(T.sc.rules.optionalRules.includes('OR9'));
    const A = lobby('S3-02', ['austria-bot']);
    assert.equal(A.sc.realms[A.sc.realms.length - 1], 'austria');
    assert.ok(A.sc.requiredBots.includes('austria'));
    assert.equal(A.sc.eventDisplay, 5);
    assert.ok(deck(A.sc, 1).first.includes('101-2') && !deck(A.sc, 1).first.includes('14A-2'));
});

test('S3-03 4–5 players + Bot: ›Sweden after ›Prussia with Pomerania a Battleground, ›Ottomans I last, no +1 Event', () => {
    const T = lobby('S3-03', ['5p']);
    same(T.sc.realms, ['austria', 'brandenburg-prussia', 'sweden', 'russia', 'polish-lithuania', 'ottomans']);
    assert.equal(T.sc.eventDisplay, 6);
    assert.ok(T.sc.rules.battlegroundAreas.includes('POMERANIA'));
    assert.ok(deck(T.sc, 3).first.includes('309-1') && deck(T.sc, 3).second.includes('306-2'));
    const four = lobby('S3-03', ['4p-sweden']);
    assert.ok(!all(four.sc, 3).includes('351B') && !all(four.sc, 4).includes('458B'));
    assert.equal(four.sc.eventDisplay, 5);
});

test('S4-09 Hundred Years\' War: EnglandBot instead of AustriaBot; Bold Ambition adds EnglandBot, ›Ottomans DNPR and Burgundy Missions', () => {
    const T = lobby('S4-09', ['hundred-years']);
    same(T.sc.realms, ['burgundy', 'france', 'england']);
    same(T.sc.requiredBots, ['france', 'england']);
    assert.ok(all(T.sc, 1).includes('103-1') && !all(T.sc, 1).includes('101-1'));
    const B = lobby('S4-09', ['bold-ambition']);
    same(B.sc.realms, ['burgundy', 'france', 'austria', 'england']);
    assert.ok(B.sc.dynamicNprs.some(r => r.realm === 'ottomans' && r.colour === 'blue'));
    assert.ok(!B.sc.dynamicNprs.some(r => r.realm === 'england'));
    const marks = B.get('missionPool')(B.s, 'burgundy').map(m => B.get('missionMark')(m));
    assert.ok(marks.includes('3D(2)') && marks.includes('4O'), marks.join());
});

test('Flavor Pack swaps deal the Britannia / HRE cards; fp1 and fp2 combine; a map variant only carries its notes', () => {
    const T = lobby('S2-01', ['fp2', 'fp1']);
    const fp2 = T.base.variants.find(v => v.id === 'fp2');
    assert.ok(!fp2.manual && !fp2.missingCards, 'the Flavor Pack cards are transcribed');
    assert.ok(all(T.sc, 1).includes('101-3') && !all(T.sc, 1).includes('101-1'), '101-1 → 101-3');
    assert.ok(deck(T.sc, 1).second.includes('101-4') && !deck(T.sc, 1).second.includes('101-2'), '101-2 → 101-4');
    assert.ok(all(T.sc, 1).includes('103-3') && all(T.sc, 1).includes('103-4') && !all(T.sc, 1).includes('103-1'), 'Britannia cards in');
    same(T.sc.realms, T.base.realms);
    const H = lobby('S4-09', ['hundred-years-fp1']);
    assert.ok(all(H.sc, 1).includes('180B') && all(H.sc, 2).includes('280B') && all(H.sc, 3).includes('380B'), 'the Britannia B-Events');
    assert.ok(!all(H.sc, 1).includes('169B') && !all(H.sc, 3).includes('372B'));
    const E = lobby('S4-09', ['fp2']);
    assert.ok(all(E.sc, 1).includes('181B') && all(E.sc, 2).includes('281B') && all(E.sc, 3).includes('381B'), 'the HRE B-Events');
    const M = lobby('S2-02', ['asian-map']);
    same(M.sc.realms, M.base.realms); same(M.sc.eventDecks, M.base.eventDecks);
    assert.ok(M.sc.notes[0].text.includes('Asian Continent'));
    // The alternative A-/B-Event tables keep the Realm Events and replace the rest.
    const A = lobby('S2-01', ['alt-events']);
    assert.ok(deck(A.sc, 1).first.includes('11A-4') && deck(A.sc, 1).first.includes('101-1') && !deck(A.sc, 1).first.includes('11A-1'));
    assert.equal(deck(A.sc, 1).first.length, 14);
});

test('the seventh Realm of DD p. 23 is a variant too: setSeventh and setVariants agree, and the lobby view lists every offer', () => {
    const T = lobby('S4-01');
    assert.equal(T.R.apply(T.s, { t: 'setSeventh', realm: 'tunis' }, { seat: 0 }).ok, true);
    same(T.s.opts.variants, ['seven-tunis']);
    assert.equal(T.R.tableScenario(T.s).seventh.realm, 'tunis');
    assert.equal(T.R.apply(T.s, { t: 'setVariants', ids: ['seven-denmark'] }, { seat: 0 }).ok, true);
    assert.equal(T.s.opts.seventh, null);
    assert.equal(T.R.tableScenario(T.s).realms[5], 'denmark');
    const view = T.P.env.get('EUView').build(T.s, 0);
    assert.ok(view.scenarioLobby.variants.length >= 2);
    assert.ok(view.scenarioLobby.variants.find(v => v.id === 'seven-denmark').on);
    assert.ok(view.scenarioLobby.seventh.options.some(o => o.realm === 'tunis'));
});

test('a seat holding a Realm the variant removes blocks the choice until it is freed', () => {
    const T = lobby('S1-01');
    T.s.seats[0].realm = 'austria';
    const r = T.R.apply(T.s, { t: 'setVariants', ids: ['3p'] }, { seat: 0 });
    assert.equal(r.ok, false); assert.ok(/Austria/.test(r.reason), r.reason);
    same(T.s.opts.variants, undefined);
    T.s.seats[0].realm = null;
    assert.equal(T.R.apply(T.s, { t: 'setVariants', ids: ['3p'] }, { seat: 0 }).ok, true);
});
