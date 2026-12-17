// DD p. 23 "7-Player Variants": S4-01 w/ Tunis or Denmark, S4-05 w/ Florence or Netherlands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { page } from './eu-page.mjs';

function lobby(id, seventh) {
    const P = page(), get = n => P.env.get(n), R = get('EURules'), s = P.State.create({ seed: 37, scenario: id });
    const base = R.scenarioOf(s);
    s.seats.push({ seat: 0, realm: base.realms[0], host: true, ready: true, name: base.realms[0], connected: true });
    if (seventh) { const r = R.apply(s, { t: 'setSeventh', realm: seventh }, { seat: 0 }); assert.equal(r.ok, true, r.reason); }
    const sc = R.tableScenario(s);
    for (const [seat, realm] of sc.realms.entries()) {
        if (seat) s.seats.push({ seat, realm, host: false, ready: true, name: realm, connected: true });
        else s.seats[0].realm = realm;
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
    return { P, get, R, s, sc };
}

test('S4-01 w/ Tunis: 7 seats, Tunis 4th in Turn order, its Events join the deck, Missions as printed', () => {
    const { get, R, s, sc } = lobby('S4-01', 'tunis');
    assert.equal(sc.realms.length, 7); assert.equal(sc.realms[3], 'tunis');
    assert.ok(sc.eventDecks.find(d => d.age === 1).first.includes('135-1'));
    assert.ok(sc.eventDecks.find(d => d.age === 1).first.includes('151B'));
    assert.ok(sc.eventDecks.find(d => d.age === 4).second.includes('457B'));
    const pool = R.startingMissions(s, 'tunis'); assert.ok(pool.length >= 1, 'Tunis has green starting Missions');
    const marks = get('missionPool')(s, 'tunis').map(m => get('missionMark')(m));
    assert.ok(marks.includes('2H(2)') && marks.includes('5A(2)'), marks.join());
    const r = R.apply(s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(Object.keys(s.mats).length, 7);
    assert.equal(s.mats[3].id, 'tunis'); assert.ok(s.mats[3].towns.some(t => t.name === 'Tunis'));
    assert.ok(s.mats[3].missions.length >= 1);
    assert.equal(s.turn.seating?.[0] ?? s.turn.seat, 0);
    // Without the choice, the printed six play.
    const six = lobby('S4-01', null); assert.equal(six.sc.realms.length, 6);
    assert.ok(!six.sc.eventDecks.find(d => d.age === 1).first.includes('135-1'));
});

test('S4-01 w/ Denmark: Cardinal #4 is seated in the opening Curia; only one seventh Realm at a time', () => {
    const { R, s } = lobby('S4-01', 'denmark');
    assert.equal(R.openingCuria(s).track[3], 'denmark');
    const r = R.apply(s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    assert.equal(s.curia.track[3], 'denmark');
    assert.equal(s.mats[5].id, 'denmark');
    const bad = R.apply(s, { t: 'setSeventh', realm: 'tunis' }, { seat: 0 }); assert.equal(bad.ok, false);
    const T = lobby('S4-01', null);
    assert.equal(T.R.apply(T.s, { t: 'setSeventh', realm: 'france' }, { seat: 0 }).ok, false, 'only the printed offers');
    assert.equal(T.R.apply(T.s, { t: 'setSeventh', realm: 'Tunis' }, { seat: 0 }).ok, true, 'a printed title is accepted');
    assert.equal(T.s.opts.seventh, 'tunis');
});

test('S4-05 w/ Florence: no Missions for anybody, Florence 5th, Cardinal #1; Netherlands 2nd, Cardinal #5', () => {
    const { R, s, sc } = lobby('S4-05', 'florence');
    assert.equal(sc.realms[4], 'florence'); assert.equal(sc.missions.picks, 0); assert.ok(sc.rules.noMissions);
    assert.equal(R.startingMissions(s, 'bavaria').length, 0);
    assert.equal(R.openingCuria(s).track[0], 'florence');
    const r = R.apply(s, { t: 'start' }, { seat: 0 }); assert.equal(r.ok, true, r.reason);
    for (const m of Object.values(s.mats)) assert.equal(m.missions.length, 0);
    assert.ok(s.eventDeck.draw.concat(s.eventDisplay.map(e => e.id)).some(id => ['122-1', '158B'].includes(id)), 'Florence Events are dealt');
    const N = lobby('S4-05', 'netherlands');
    assert.equal(N.sc.realms[1], 'netherlands'); assert.equal(N.R.openingCuria(N.s).track[4], 'netherlands');
    assert.equal(N.R.apply(N.s, { t: 'start' }, { seat: 0 }).ok, true);
    // The plain six-player S4-05 still plays with Missions.
    const six = lobby('S4-05', null); assert.ok(!six.sc.rules.noMissions); assert.equal(six.sc.realms.length, 6);
});
