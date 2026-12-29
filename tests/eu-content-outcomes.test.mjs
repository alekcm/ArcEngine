// Printed outcome/boundary fixtures. Registry counts and smoke runs are NOT the
// oracle here: examples use named pieces, exact costs, and a one-piece boundary.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, startScenario, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';

function own(P, names, seat = 0, vassal = false) {
    const mat = P.s.mats[seat], geo = P.get('EUGeography');
    for (const name of names) {
        const p = geo.province(name, P.s); assert.ok(p, 'printed Province: ' + name);
        for (const m of Object.values(P.s.mats)) { m.towns = m.towns.filter(t => t.name !== p.name); m.vassals = m.vassals.filter(t => t.name !== p.name); }
        const row = { name: p.name, area: p.area, size: p.size, capital: false, unrest: false };
        const n = vassal && p.size === 'large' ? 2 : 1;
        for (let i = 0; i < n; i++) (vassal ? mat.vassals : mat.towns).push({ ...row });
    }
}
function only(P, names, seat = 0) { P.s.mats[seat].towns = []; P.s.mats[seat].vassals = []; own(P, names, seat); }
function area(P, name) { return P.get('EUGeography').area(name, P.s).provinces; }
function met(P, id, expected, seat = 0) { assert.equal(P.R.missionMet(P.s, P.s.mats[seat], id), expected, id); }
function card(P, id, seat = 0) {
    const face = P.get('EU_DATA').cards.cards.find(c => c.id === id); assert.ok(face, id);
    const instance = 'fixture:' + id;
    (P.s.hands[seat] ||= []).push({ id, instance, paid: true });
    const deck = P.s.decks[face.deck]; if (deck) deck.draw = deck.draw.filter(c => c !== id);
    return instance;
}
function active(P, seat = 0) { P.s.turn.phase = 'action'; P.s.turn.seat = seat; P.s.mats[seat].hasPassed = false; }

// The eleven compound Realm Missions that originally had no executable check.
test('GENERIC 3A: four non-Core Provinces, not four tokens; a land-neighbour is required', () => {
    const P = contentTable(['castile', 'austria']), id = 'GENERIC-r03c04';
    only(P, ['Bordeaux', 'Armagnac', 'Poitou', 'Anjou', 'Zaragoza']); met(P, id, true);
    P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Zaragoza'); met(P, id, false);
    own(P, ['Zaragoza']); P.s.mats[0].cores = ['AQUITAINE']; met(P, id, false);
    P.s.mats[0].cores = []; P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Anjou');
    own(P, ['Bordeaux'], 0, true); met(P, id, false);
});
test('GENERIC 3H: the beginning-of-Round partner and Base Tax are historical, ownership is current', () => {
    const P = contentTable(['austria', 'france']), id = 'GENERIC-r03c10', m = P.s.mats[0];
    m.alliances = ['saxony']; P.get('snapshotMissionRound')(P.s);
    own(P, ['Dresden', 'Wittenberg', 'Leipzig'], 0, true); m.alliances = []; met(P, id, true);
    m.vassals = m.vassals.filter(t => t.name !== 'Leipzig'); met(P, id, false);
    own(P, ['Leipzig'], 0, true); m.missionRound[0].tax = 2; met(P, id, false);
    m.missionRound = []; m.alliances = ['saxony']; met(P, id, false);
});
test('Kalmar 2A: must own every Province of every Core Area, not merely the Core flags', () => {
    const P = contentTable(['denmark', 'france']), id = 'KALMAR-UNION-r01c04';
    only(P, ['Vestjylland', 'Østjylland', 'København', 'Lund', 'Gotland', 'Östergötland', 'Slesvig', 'Holstein']); met(P, id, true);
    P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Östergötland'); met(P, id, false);
    own(P, ['Östergötland'], 0, true); met(P, id, false);
});
test('Kalmar 3A: all three original Scandinavian flags; vassals may fulfil the requirement', () => {
    const P = contentTable(['denmark', 'france']), id = 'KALMAR-UNION-r01c07';
    only(P, ['Vestjylland', 'Østjylland', 'København', 'Lund', 'Gotland']);
    own(P, ['Trondheim', 'Bergenhus', 'Akershus', 'Borgarsysla', 'Hälsingland', 'Bergslagen', 'Stockholm', 'Östergötland', 'Österbotten', 'Åbo', 'Nyland'], 0, true);
    met(P, id, true); P.s.mats[0].vassals = P.s.mats[0].vassals.filter(t => t.name !== 'Nyland'); met(P, id, false);
});
test('Ottoman 2B: five non-Core Provinces in/land-adjacent to Karaman, not original Ottoman Towns', () => {
    const P = contentTable(['ottomans', 'france']), id = 'OTTOMANS-r01c05';
    only(P, ['Konya', 'Karaman', 'Adana', 'Halab']); own(P, ['Urfa'], 0, true); met(P, id, true);
    P.s.mats[0].vassals = []; own(P, ['Ankara']); met(P, id, false);
});
test('Ottoman 3A: Beograd and Pest are mandatory in addition to two original Hungarian Provinces', () => {
    const P = contentTable(['ottomans', 'france']), id = 'OTTOMANS-r01c07';
    only(P, ['Beograd', 'Pest']); own(P, ['Pozsony', 'Sopron'], 0, true); met(P, id, true);
    P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t.name !== 'Pest'); own(P, ['Szabolcs']); met(P, id, false);
});
for (const [id, realm, yes, no] of [
    ['SECONDARY-REALMS-r02c03', 'papal-states', ['Firenze', 'Siena'], 'Ancona'],
    ['SECONDARY-REALMS-r02c07', 'portugal', ['Tangiers', 'Oran'], 'Fez'],
    ['SECONDARY-REALMS-r03c01', 'venice', ['Milano', 'Parma'], 'Brescia'],
]) test(id + ': printed non-Core/port boundary, not a count of arbitrary holdings', () => {
    const P = contentTable([realm, 'france']); only(P, [yes[0]]); own(P, [yes[1]], 0, true); met(P, id, true);
    P.s.mats[0].vassals = []; own(P, [no]); met(P, id, false);
});
test('Portugal 2B: both coasts AND two ships; a vassal port is not an owned port', () => {
    const P = contentTable(['portugal', 'france']), id = 'SECONDARY-REALMS-r02c08', m = P.s.mats[0];
    only(P, ['Benin', 'Goa']); m.armies = [{ where: 'INDIAN OCEAN', units: [{ type: 'lightShip', count: 2 }] }]; met(P, id, true);
    m.armies[0].units[0].count = 1; met(P, id, false); m.armies[0].units[0].count = 2;
    own(P, ['Benin'], 0, true); met(P, id, false);
    only(P, []); m.colonies = [{ area: 'CAPE OF GOOD HOPE', type: 'small' }]; met(P, id, true);
});
test('Portugal 3B: four owned ports facing either named Trade Node', () => {
    const P = contentTable(['portugal', 'france']), id = 'SECONDARY-REALMS-r02c10';
    only(P, ['Goa', 'Gujarat', 'Bengal', 'Coromandel']); met(P, id, true);
    own(P, ['Goa'], 0, true); met(P, id, false);
});

// Real Action Card commands, their private forms and exact depletion.
test('Spy Network: two distinct calm tokens of ONE opponent, 2 DIP/use; fourth use discards and satisfies Ulm 1A', () => {
    const P = startScenario('S2-07'), m = P.s.mats[0]; active(P);
    m.monarch.dip = 10; const oldMoney = m.ducats;
    const instance = P.s.hands[0].find(c => c.id === 'DIP-05-1').instance;
    success(P.run({ t: 'playCard', instance })); assert.equal(m.monarch.dip, 9); assert.equal(m.ducats, oldMoney - 2);
    const rival = P.s.mats[1]; for (const t of rival.towns) t.unrest = false;
    for (let i = 0; i < 4; i++) {
        active(P); const decision = P.R.displayDecisions(P.s, 0).find(d => d.id === 'DIP-05-1');
        const v = decision.decision.variants.find(v => v.id === 'discontent:' + rival.id), c = v.choices[0];
        if (i === 0) reject(P, { t: 'useDisplay', id: 'DIP-05-1', reward: v.id, targets: { target: [c.options[0], c.options[0]] } });
        success(P.run({ t: 'useDisplay', id: 'DIP-05-1', reward: v.id, targets: { [c.key]: c.options.slice(0, 2) } }));
        assert.equal(rival.towns.filter(t => t.unrest).length, (i + 1) * 2);
    }
    assert.equal(m.monarch.dip, 1); assert.equal(m.display.length, 0); assert.equal(m.spyNetworksUsed, 1);
    assert.equal(P.s.decks.DIP.discard.filter(id => id === 'DIP-05-1').length, 1);
    met(P, 'S2-07-1A', true);
});
test('Military Reforms: paid play, duplicate refusal, refresh six + permanent one, one use and one turn', () => {
    const P = contentTable(), m = P.s.mats[0]; m.monarch.mil = 9; m.stability = 0; m.manpowerExhausted = 8; m.manpowerAvailable = 0;
    const id = 'MIL-05-1', instance = card(P, id), money = m.ducats;
    success(P.run({ t: 'playCard', instance, reward: 'play' })); assert.equal(m.monarch.mil, 8); assert.equal(m.ducats, money - 2); assert.equal(m.stability, -1);
    active(P); const another = card(P, 'MIL-05-2'); reject(P, { t: 'playCard', instance: another });
    success(P.run({ t: 'useDisplay', id, reward: 'manpower' }));
    assert.equal(m.monarch.mil, 7); assert.equal(m.manpowerExhausted, 2); assert.equal(m.manpowerAvailable, 7); assert.equal(m.manpowerBonus, 1);
    assert.equal(m.display[0].used, 1); assert.equal(P.s.turn.seat, 1);
});
test('S1-02: Estates-General blocks wars/marriages; the Pope gifts Cardinals to another Catholic PR including AustriaBot', () => {
    const P = startScenario('S1-02'), dutch = P.s.mats[1], pope = P.s.mats[0]; active(P, 1);
    assert.equal(dutch.ruler.name, 'Estates-General'); assert.equal(dutch.interregnum, false);
    assert.match(reject(P, { t: 'declareWar', realm: 'brandenburg' }, 1).reason, /Estates-General/);
    assert.match(reject(P, { t: 'royalMarriage', realm: 'saxony' }, 1).reason, /Estates-General/);
    active(P); const instance = card(P, 'ADM-07-1');
    const decision = P.View.build(P.s, 0).hand.find(c => c.instance === instance).play;
    const v = decision.variants.find(v => v.id === 'cardinal'); assert.ok(v.choices[0].options.includes('austria')); assert.ok(!v.choices[0].options.includes('papal-states'));
    const count = P.s.curia.track.filter(id => id === 'austria').length;
    reject(P, { t: 'playCard', instance, mode: 'cardinal', realm: 'papal-states' });
    success(P.run({ t: 'playCard', instance, reward: 'cardinal', targets: { realm: ['austria'] } }));
    assert.equal(P.s.curia.track.filter(id => id === 'austria').length, count + 1); assert.equal(P.s.curia.track.includes(pope.id), false);
    assert.equal(P.s.curia.roma, pope.id); assert.equal(P.View.build(P.s, 1).hand.some(c => c.instance === instance), false);
});
test('ADM-07: conversion requires every Province and has an owner-only form; influence cannot cross religion', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0]; own(P, area(P, 'ANDALUCIA'));
    const instance = card(P, 'ADM-07-1'); success(P.run({ t: 'playCard', instance, reward: 'convert', targets: { area: ['ANDALUCIA'] } }));
    assert.equal(P.R.faithOf('ANDALUCIA', P.s), 'catholic'); active(P);
    const next = card(P, 'ADM-07-2'); reject(P, { t: 'playCard', instance: next, mode: 'influence', area: 'KARAMAN' });
    const before = m.influence.find(i => i.area === 'LOMBARDY')?.value || 0;
    success(P.run({ t: 'playCard', instance: next, reward: 'influence', targets: { area: ['LOMBARDY'] } }));
    assert.equal(m.influence.find(i => i.area === 'LOMBARDY').value, before + 2);
});

test('Subjugate: target Base Tax (not Strength), marriage for its vassals, release choices, large-token counts and later annexation', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0]; m.alliances = ['venice'];
    m.influence = [{ area: 'VENETIA', value: 5 }, { area: 'LOMBARDY', value: 2 }, { area: 'DALMATIA', value: 2 }, { area: 'AEGEAN ARCHIPELAGO', value: 2 }];
    P.s.mats[1].influence = []; m.monarch.dip = 10;
    const instance = card(P, 'DIP-07-1'); assert.match(reject(P, { t: 'playCard', instance, realm: 'venice' }).reason, /брак/);
    m.marriages = ['venice']; const before = m.monarch.dip;
    success(P.run({ t: 'playCard', instance, realm: 'venice', targets: { 'vassal:naxos': ['alliance'] } }));
    assert.equal(m.monarch.dip, before - 1); assert.equal(m.vassals.filter(v => v.name === 'Venezia').length, 2);
    assert.ok(m.vassals.filter(v => v.name === 'Venezia').every(v => v.area === 'VENETIA'));
    assert.equal(P.get('EUNpr').overlord(P.s, 'naxos'), null); assert.ok(m.alliances.includes('naxos'));
    assert.equal(m.alliances.includes('venice'), false); active(P);
    m.influence = [{ area: 'VENETIA', value: 5 }, { area: 'LOMBARDY', value: 1 }, { area: 'DALMATIA', value: 1 }, { area: 'AEGEAN ARCHIPELAGO', value: 1 }];
    success(P.run({ t: 'subjugate', realm: 'venice', mode: 'annex' }));
    assert.equal(m.towns.filter(t => t.name === 'Venezia').length, 1); assert.equal(m.vassals.some(v => v.realm === 'venice'), false); assert.equal(m.marriages.includes('venice'), false);
});
test('Subjugate: cannot annex an unrelated Realm just because you have any Vassal; distant and war gates are atomic', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0];
    m.alliances = ['saxony', 'mali']; m.marriages = ['saxony']; m.influence = [{ area: 'SAXONY', value: 5 }]; own(P, ['Bern'], 0, true);
    assert.match(reject(P, { t: 'subjugate', realm: 'saxony', mode: 'annex' }).reason, /своего вассала/);
    assert.match(reject(P, { t: 'subjugate', realm: 'mali' }).reason, /Дальних/);
    P.s.wars = [{ id: 'fixture', attacker: 'france', defender: 'castile' }];
    assert.match(reject(P, { t: 'subjugate', realm: 'saxony' }).reason, /мире/);
});

// Scenario-specific boundary checks use the real imported scenario, not its title.
test('Dutch secondary flags remain separate from starting ownership and become Dutch Cores only while Owned in S1-02', () => {
    const P = startScenario('S1-02'), original = P.get('missionCoreOwner'), isCore = P.get('missionIsCore');
    assert.equal(original(P.s, 'Amsterdam', true), 'holland'); assert.equal(isCore(P.s, 'Amsterdam', 'netherlands', true), true);
    assert.equal(original(P.s, 'Amsterdam'), 'netherlands'); assert.equal(original(P.s, 'Gelre'), 'gelre');
    own(P, ['Gelre'], 1); assert.equal(original(P.s, 'Gelre'), 'netherlands');
    own(P, ['Gelre'], 2); assert.equal(original(P.s, 'Gelre'), 'gelre');
});
test('S1-03: Portugal waits for another American Claim; Low Countries unlock on reveal, once and without an Event action', () => {
    const P = startScenario('S1-03'), reason = P.get('scenarioCommandReason');
    const seat = +Object.keys(P.s.mats).find(k => P.s.mats[k].id === 'portugal');
    assert.ok(reason(P.s, { t: 'explore', area: 'CARIBBEAN' }, seat) || reason(P.s, { t: 'explore', area: 'ANTILLES' }, seat));
    Object.values(P.s.mats).find(m => m.id !== 'portugal').claims.push('ANTILLES'); assert.equal(reason(P.s, { t: 'explore', area: 'ANTILLES' }, seat), null);
    P.s.eventDisplay = [{ id: '24A-2', faceUp: true, ducats: 0 }]; const count = P.s.mats[0].eventsTaken;
    P.get('scenarioAfterCommand')(P.s, 'fixture'); finishChoices(P);
    assert.ok(P.s.resolvedEvents.includes('24A-2')); assert.equal(P.s.mats[0].eventsTaken, count); assert.equal(P.s.eventDisplay.length, 0);
    assert.equal(P.s.dnprLand.Amsterdam, 'netherlands'); assert.equal(P.s.dnprLand.Gelre, 'netherlands');
    const snapshot = JSON.stringify(P.s); P.get('scenarioAfterCommand')(P.s, 'fixture'); assert.equal(JSON.stringify(P.s), snapshot);
});
test('S1-05: permanent Spain II Alliance, no Spain I Missions, English NC multiplier and faction-specific prohibitions', () => {
    const P = startScenario('S1-05'), seat = +Object.keys(P.s.mats).find(k => P.s.mats[k].id === 'castile'), m = P.s.mats[seat], reason = P.get('scenarioCommandReason');
    assert.equal(m.id, 'castile'); assert.ok(m.alliances.includes('aragon')); assert.equal(m.missions.length, 0);
    assert.ok(reason(P.s, { t: 'subjugate', realm: 'aragon' }, seat));
    assert.equal(reason(P.s, { t: 'subjugate', realm: 'saxony' }, seat), null);
    const N = P.get('EUNpr'), base = N.allProvinces(P.s, 'england').filter(p => P.get('EUGeography').port(p.name, P.s)?.seas.includes('ENGLISH CHANNEL')).reduce((n, p) => n + p.tax, 0);
    assert.equal(N.nc(P.s, 'england', 'ENGLISH CHANNEL').nc, base * 2);
});
test('S2-03: owned or occupied Opponent objectives count, NPR occupation does not', () => {
    const P = startScenario('S2-03'), m = P.s.mats[0], objectives = P.get('mediterraneanObjectives');
    only(P, ['Athína', 'Baleares', 'Rhodes']); m.occupied = [{ name: 'Tunis', owner: 'npr', npr: 'tunis' }];
    assert.equal(objectives(P.s, m).length, 3); assert.equal(P.get('scenarioInstantVictory')(P.s), null);
    const other = Object.values(P.s.mats).find(n => n !== m); m.occupied[0].owner = other.id;
    assert.equal(objectives(P.s, m).length, 4); assert.ok(P.get('scenarioInstantVictory')(P.s)); assert.deepEqual(plain(P.s.final.winners), [0]);
});
test('S2-04: Ottoman vassal/alliance ban, and only total victory permits Bot peace in Round 2', () => {
    const P = startScenario('S2-04'), reason = P.get('scenarioCommandReason');
    assert.ok(reason(P.s, { t: 'alliance', realm: 'ottomans' }, 0)); assert.ok(reason(P.s, { t: 'subjugate', realm: 'ottomans' }, 0));
    const bot = P.s.mats[1], m = P.s.mats[0]; bot.bot = true;
    P.s.wars = [{ id: 'fixture', attacker: m.id, defender: bot.id }]; P.s.turn.playedRounds = 1;
    m.armies = [{ where: m.capital, units: [{ type: 'infantry', count: 2 }] }]; bot.armies = [{ where: bot.capital, units: [{ type: 'infantry', count: 2 }] }];
    assert.ok(reason(P.s, { t: 'peace', realm: bot.id }, 0));
    bot.armies = []; assert.ok(reason(P.s, { t: 'peace', realm: bot.id }, 0), 'zero Units is not Total Victory');
    for (const token of [...bot.towns, ...bot.vassals]) token.occupiedBy = { seat: 0, realm: m.id, size: token.size };
    m.occupied = P.get('EUSiege').realmProvinces(P.s, bot.id).map(p => ({ name: p.name, owner: bot.id, size: p.size }));
    assert.equal(reason(P.s, { t: 'peace', realm: bot.id }, 0), null);
});
test('S2-05: League immunity ends only on the named Event; conversion expansion decision belongs to League', () => {
    const P = startScenario('S2-05'), reason = P.get('scenarioCommandReason'), league = Object.values(P.s.mats).find(m => m.id === 'brandenburg');
    assert.ok(reason(P.s, { t: 'declareWar', realm: 'brandenburg' }, 0)); P.s.resolvedEvents.push('201-2');
    assert.equal(reason(P.s, { t: 'declareWar', realm: 'brandenburg' }, 0), null);
    P.R.setFaith(P.s, 'POMERANIA', 'protestant'); P.get('scenarioAfterCommand')(P.s, 'fixture');
    assert.equal(P.s.contentEvent.question.seat, +Object.keys(P.s.mats).find(k => P.s.mats[k] === league));
    const selected = P.s.contentEvent.question.choices.find(c => c.id !== 'no').id;
    success(answer(P, selected)); finishChoices(P); assert.ok(league.towns.some(t => t.name === selected));
});
test('S2-06 and S2-07: the required final tiers AND tax strictly above each Bot are needed for instant victory', () => {
    for (const [id, needed] of [['S2-06', ['S2-06-4C']], ['S2-07', ['S2-07-4A', 'S2-07-4B']]]) {
        const P = startScenario(id), m = P.s.mats[0]; active(P); m.missionsDone = needed.slice();
        only(P, ['Roma']); for (const [seat, bot] of Object.entries(P.s.mats)) if (bot.bot) only(P, ['Madrid'], +seat);
        assert.equal(P.get('scenarioInstantVictory')(P.s), null, 'equal income is not higher');
        own(P, ['Wien']); assert.ok(P.get('scenarioInstantVictory')(P.s)); assert.deepEqual(plain(P.s.final.winners), [0]);
    }
});
test('S2-06: replacement keeps Prestige/Ideas, old land becomes NPR, and future Realm Events remap without stealing PR Towns', () => {
    const P = startScenario('S2-06'), old = Object.values(P.s.mats).find(m => m.id === 'venice');
    old.prestige = 17; old.ideas = ['ADM-01']; own(P, ['Paris']);
    const before = P.s.mats[0].prestige; P.s.eventDeck.draw = ['214-1', '214-2'];
    P.get('scenarioReplaceBot')(P.s, 'venice', 'france', 2);
    const next = Object.values(P.s.mats).find(m => m.id === 'france'); assert.ok(next.bot); assert.equal(next.prestige, 17); assert.deepEqual(plain(next.ideas), ['ADM-01']);
    assert.ok(!next.towns.some(t => t.name === 'Paris')); assert.ok(P.get('EUNpr').provinces(P.s, 'venice').some(p => p.name === 'Venezia'));
    assert.deepEqual(plain(P.s.eventDeck.draw), ['204-1', '204-2']); assert.equal(P.s.mats[0].prestige, before + 6);
});

test('Event 104-1A: Realm and Active Player grants are cumulative, a rejected replay cannot collect twice', () => {
    const P = contentTable(['france', 'england', 'castile']);
    const first = P.s.mats[0].monarch.mil, second = P.s.mats[1].monarch.mil;
    beginEvent(P, '104-1', 'A'); finishChoices(P);
    assert.equal(P.s.mats[0].monarch.mil, first + 2); assert.equal(P.s.mats[1].monarch.mil, second + 1);
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.ok(P.s.mats[0].ruler.event === '104-1');
    reject(P, { t: 'takeEvent', event: '104-1', option: 'A' });
});
test('Event 24A-2: additional Dutch flags are used rather than the current Holland/Brabant holders', () => {
    const P = contentTable(['castile', 'france']); own(P, ['Amsterdam']);
    beginEvent(P, '24A-2'); finishChoices(P);
    assert.equal(P.s.dnprLand.Amsterdam, 'netherlands'); assert.equal(P.s.dnprLand.Breda, 'netherlands');
    assert.equal(P.s.mats[0].towns.find(t => t.name === 'Amsterdam').unrest, true);
});
test('Bot Event collection is one Power regardless of stacked Ducats, and text losses use ceil(Ducats/10)', () => {
    const P = contentTable(['austria', 'france']), m = P.s.mats[0]; m.bot = true; m.botPower = 4;
    P.s.eventDisplay = [{ id: '101-2', faceUp: true, ducats: 12 }]; P.s.eventDeck = { age: 1, draw: [], discard: [] };
    const cash = m.ducats; success(P.run({ t: 'takeEvent', event: '101-2', option: 'B' })); finishChoices(P);
    assert.equal(m.ducats, cash); assert.equal(m.botPower, 6, 'one for coins and one DIP from text');
    P.s.contentEvent = { memory: { root: {} }, steps: [], actor: 0 };
    P.get('scriptApplyGain')(P.s, { who: m.id, scope: 'root' }, { ducats: -11 });
    assert.equal(m.botPower, 4); assert.equal(m.ducats, cash); P.s.contentEvent = null;
});

test('106-1A: Event DoW removes aggressor Influence, gives defender MIL, consumes no War Action cost and waits for real choices', () => {
    const P = contentTable(['ottomans', 'venice', 'castile']), m = P.s.mats[0], enemy = P.s.mats[1];
    m.alliances = []; enemy.alliances = []; m.influence = [{ area: 'VENETIA', value: 2 }]; m.armies = []; enemy.armies = [];
    const mil = m.monarch.mil, defence = enemy.monarch.mil, stability = m.stability;
    beginEvent(P, '106-1', 'A'); assert.equal(P.s.wars.length, 0); success(answer(P, 'yes')); finishChoices(P);
    assert.ok(P.s.wars.some(w => w.attacker === m.id && w.defender === enemy.id));
    assert.equal(m.influence.some(i => i.area === 'VENETIA' && i.value), false); assert.equal(enemy.monarch.mil, defence + 1);
    assert.equal(m.monarch.mil, mil + 2); assert.equal(m.stability, stability);
    assert.equal(['GREECE', 'AEGEAN ARCHIPELAGO'].filter(a => m.claims.includes(a)).length, 1, 'printed OR: exactly one Claim');
});
test('unpicked ruler costs 2 ADM only on acceptance, and the Event tail consumes/reveals exactly once', () => {
    const P = contentTable(['castile', 'france', 'austria']);
    P.s.mats[1].eventsTaken = 1; P.s.mats[2].eventsTaken = 1;
    P.s.eventDisplay = [{ id: '104-1', faceUp: true, ducats: 4 }, { id: '104-2', faceUp: false, ducats: 0 }];
    P.s.eventDeck = { age: 1, draw: [], discard: [] }; const adm = P.s.mats[1].monarch.adm, money = P.s.mats[0].ducats;
    success(P.run({ t: 'takeEvent', event: '104-1', option: 'A' }));
    assert.equal(P.s.mats[0].ducats, money + 4); assert.equal(P.s.eventDisplay[1].faceUp, false);
    assert.equal(P.s.contentEvent.question.choices[0].steps.find(s => s.op === 'ruler').event, '104-1'); success(answer(P, 'no'));
    // The last player's tail now offers the unpicked French ruler.
    assert.equal(P.s.contentEvent.question.choices[0].steps.find(s => s.op === 'ruler').event, '104-2'); assert.equal(P.s.contentEvent.question.seat, 1);
    const rejected = { t: 'answerEvent', event: '104-1', decision: P.s.contentEvent.question.token, reward: 'yes' };
    reject(P, rejected, 0); success(P.run(rejected, 1)); finishChoices(P);
    assert.equal(P.s.mats[1].monarch.adm, adm - 2); assert.equal(P.s.mats[1].ruler.event, '104-2');
    assert.equal(P.s.eventDeck.discard.filter(id => id === '104-1').length, 1); assert.equal(P.s.eventDisplay.length, 0, 'the accepted unpicked portrait leaves the display for the Ruler slot');
    assert.equal(P.s.eventDeck.discard.includes('104-2'), false);
    reject(P, rejected, 1); assert.equal(P.s.mats[0].ducats, money + 4);
});
test('a pending Event survives JSON save/reload without sharing recipient memory or losing its decision token', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.eventDisplay = [{ id: '151B', faceUp: true, ducats: 0 }]; P.s.eventDeck = { age: 1, draw: [], discard: [] };
    success(P.run({ t: 'takeEvent', event: '151B' }));
    const clone = plain(P.s), q = P.s.contentEvent.question;
    // This legacy collective card does not use the v2 decision token.
    const seat = q?.seat ?? P.s.contentEvent.queue[0], decision = P.R.pendingEventView(P.s, seat).decision;
    const variant = decision.variants.find(v => !v.choices.length) || decision.variants[0];
    const targets = Object.fromEntries(variant.choices.map(c => [c.key, c.options.slice(0, c.count)]));
    const cmd = { t: 'answerEvent', event: '151B', reward: variant.id, targets, ...(q ? { decision: q.token } : {}) };
    success(P.R.apply(P.s, cmd, { seat })); success(P.R.apply(clone, cmd, { seat }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(clone));
});
test('Bot text-granted Trade is +2 Power, not a human Trade Action; inapplicable text is +1 Power', () => {
    const P = contentTable(['muscovy', 'france', 'castile']), m = P.s.mats[0]; m.bot = true; m.botPower = 4;
    beginEvent(P, '105-2', 'B'); finishChoices(P); assert.equal(m.botPower, 7); assert.equal(P.s.trade?.pending || null, null);
    active(P); m.eventsTaken = 0; m.botPower = 4;
    beginEvent(P, '210-1', 'A'); finishChoices(P); assert.equal(m.botPower, 5);
});
test('Bot after Event: at ten Power develop a Core small Town for two, once after all effects', () => {
    const P = contentTable(['france', 'england', 'castile']), m = P.s.mats[0]; m.bot = true; m.botPower = 8;
    const large = m.towns.filter(t => t.size === 'large').length;
    beginEvent(P, '104-1', 'A'); finishChoices(P);
    assert.equal(m.botPower - m.botSpent, 8); assert.equal(m.botSpent, 2); assert.equal(m.towns.filter(t => t.size === 'large').length, large + 1);
    assert.equal(P.s.log.filter(e => e.kind === 'event').at(-1).data.steps.filter(s => s.op === 'botDevelop').length, 1);
});
test('all 24 printed tier Missions enforce the previous tier (one completion is enough), not all of that tier', () => {
    for (const id of ['S2-06', 'S2-07']) {
        const P = startScenario(id), m = P.s.mats[0], eligible = P.get('tierMissionEligible'), faces = P.sc.tierMissions;
        assert.equal(faces.length, 12);
        for (const f of faces) {
            m.missionsDone = []; assert.equal(eligible(P.s, m, f), f.tier === 1, f.id);
            if (f.tier > 1) { m.missionsDone = [faces.find(other => other.tier === f.tier - 1).id]; assert.equal(eligible(P.s, m, f), true, f.id); }
            m.missionsDone.push(f.id); assert.equal(eligible(P.s, m, f), false, 'already completed: ' + f.id);
        }
    }
});
test('Ulm 1A looks privately at three Bot cards and discards exactly the chosen one without reordering the others', () => {
    const P = startScenario('S2-07'); active(P); const m = P.s.mats[0]; m.spyNetworksUsed = 1;
    const bot = Object.values(P.s.mats).find(m => m.bot), before = bot.botDeck.slice();
    success(P.run({ t: 'scoreMission', id: 'S2-07-1A' })); success(answer(P, bot.id));
    const q = P.s.contentEvent.question; assert.deepEqual(plain(q.choices.map(c => c.id)), plain(before.slice(0, 3)));
    assert.equal(P.R.pendingEventView(P.s, 1).decision, undefined);
    success(answer(P, before[1])); finishChoices(P);
    assert.deepEqual(plain(bot.botDeck), plain(before.filter((_, i) => i !== 1))); assert.ok(m.missionsDone.includes('S2-07-1A'));
});

test('MIL-03 spends the last MIL on the card, then moves two distinct armies without an extra activation fee', () => {
    const P=contentTable(['france','austria']), mat=P.s.mats[0];
    mat.monarch.mil=1; mat.armies=['SEINE','AQUITAINE'].map(where=>({where,units:[{type:'infantry',count:1}]}));
    success(P.run({t:'playCard',instance:card(P,'MIL-03-1'),reward:'activate'}));
    const move=(from,to)=>({t:'move',from,to});
    assert.equal(mat.monarch.mil,0);
    assert.equal(P.R.moveOptions(P.s,0).find(r=>r.from==='SEINE' && r.to==='LOIRE').mil,0);
    success(P.run(move('SEINE','LOIRE')));
    assert.equal(P.s.turn.seat,0); assert.equal(P.s.mats[0].freeActivations.move,1);
    assert.equal(P.R.moveOptions(P.s,0).some(r=>r.from==='LOIRE'),false);
    reject(P,move('LOIRE','SEINE'));
    success(P.run(move('AQUITAINE','LANGUEDOC')));
    assert.equal(P.s.mats[0].monarch.mil,0); assert.equal(P.s.mats[0].freeActivations,undefined); assert.equal(P.s.turn.seat,1);
});

test('MIL-03 keeps the second march available while the first army is waiting for battle', () => {
    const P=contentTable(['france','austria']), m=P.s.mats[0];
    const army=where=>({where,units:[{type:'infantry',count:2}]});
    m.monarch.mil=1; m.armies=['SEINE','AQUITAINE'].map(army);
    P.s.wars=[{attacker:'france',defender:'austria'}]; P.s.mats[1].armies=[army('LOIRE')];
    success(P.run({t:'playCard',instance:card(P,'MIL-03-2'),reward:'activate'}));
    success(P.run({t:'move',from:'SEINE',to:'LOIRE'}));
    assert.ok(P.s.battles[0].open); reject(P,{t:'fight',where:'LOIRE'});
    assert.ok(P.R.moveOptions(P.s,0).some(r=>r.from==='AQUITAINE' && r.to==='LANGUEDOC'));
    success(P.run({t:'move',from:'AQUITAINE',to:'LANGUEDOC'}));
    assert.equal(P.s.turn.seat,0); assert.equal(P.s.mats[0].freeActivations,undefined);
    success(P.run({t:'fight',where:'LOIRE'}));
});

test('Suppress Unrest is one main action: one MIL per distinct legal town or vassal, or no mutation', () => {
    const P=contentTable(['france','austria']), m=P.s.mats[0], cmd=(...provinces)=>({t:'suppressUnrest',provinces});
    m.towns=[{name:'Paris',area:'SEINE',unrest:true},{name:'Orléans',area:'LOIRE',unrest:true}];
    m.vassals=[{name:'Berry',area:'LOIRE',unrest:true}]; m.monarch.mil=1;
    reject(P,cmd()); reject(P,cmd('Paris','Paris')); reject(P,cmd('Paris','Berry')); reject(P,cmd('Wien'));
    m.monarch.mil=2; m.rebelUnits=[{where:'SEINE',count:1}];
    assert.match(P.View.build(P.s,0).suppression.rows.find(r=>r.name==='Paris').blocked,/мятежников/);
    reject(P,cmd('Berry','Paris')); m.rebelUnits=[];
    m.towns[0].occupiedBy={realm:'austria',seat:1}; reject(P,cmd('Paris')); delete m.towns[0].occupiedBy;
    P.s.wars=[{attacker:'france',defender:'austria'}]; P.s.mats[1].armies=[{where:'SEINE',units:[{type:'infantry',count:1}]}];
    reject(P,cmd('Paris')); P.s.wars=[]; reject(P,cmd('Paris'),1);
    success(P.run(cmd('Paris','Berry'))); assert.equal(P.s.mats[0].monarch.mil,0); assert.equal(P.s.turn.seat,1);
    assert.deepEqual(plain(P.s.mats[0].towns.map(t=>t.unrest)),[false,true]); assert.equal(P.s.mats[0].vassals[0].unrest,false);
});
