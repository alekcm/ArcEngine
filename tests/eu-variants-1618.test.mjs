// The 1618 Setup Cards and the page variants that depend on them (Team
// variants, S3-06 1618-Start) and on the other boards (HRE & Italy, Asian).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function variantTable(id, ids) {
    const env = loadScripts(LAYER), R = env.get('EURules'), State = env.get('EUState');
    const s = State.create({ seed: 5, maxSeats: 6 });
    s.seats.push({ seat: 0, realm: null, host: true, ready: false, name: 'h', connected: true });
    assert.equal(R.apply(s, { t: 'setScenario', id }, { seat: 0 }).ok, true);
    const r = R.apply(s, { t: 'setVariants', ids }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    const sc = R.scenarioOf(s);
    s.seats.length = 0; s.bots = {};
    sc.realms.forEach((realm, i) => s.seats.push({ seat: i, realm, host: i === 0, ready: true, name: realm, connected: true }));
    s.realms = Object.fromEntries(s.seats.map(x => [x.realm, { seat: x.seat }]));
    for (const [i, realm] of sc.realms.entries()) {
        if ((sc.requiredBots || []).includes(realm)) s.bots[i] = { realm, level: 1 };
        const m = R.startingMissions(s, realm);
        if (m.length) s.missionPicks[i] = m.slice(0, sc.missions.picks || 2).map(x => x.id);
        s.provinceChoices[i] = 0;
        if (sc.rules.extraPower) s.powerChoices[i] = { adm: 1, dip: 1, mil: sc.rules.extraPower - 2 };
    }
    const st = R.apply(s, { t: 'start' }, { seat: 0 });
    assert.equal(st.ok, true, st.reason);
    return { env, R, s, sc, mat: id2 => Object.values(s.mats).find(m => m.id === id2) };
}

test('S3-06 1618-Start: 1618 side, Rulers\' skills + 3, Sweden\'s extras, Russia at War, NPR Emperor +1, no Missions', () => {
    const P = variantTable('S3-06', ['1618-start']);
    assert.equal(P.s.opts.startYear, 1618);
    assert.deepEqual([...P.sc.realms], ['sweden', 'russia', 'polish-lithuania']);
    const sweden = P.mat('sweden');
    assert.equal(sweden.ducats, 15 + 15); assert.equal(sweden.manpowerBonus, 2);
    assert.deepEqual({ ...sweden.monarch }, { adm: sweden.ruler.skill.adm + 1, dip: sweden.ruler.skill.dip + 1, mil: sweden.ruler.skill.mil + 1 });
    assert.ok(P.s.wars.some(w => w.attacker === 'russia' && w.defender === 'polish-lithuania' && w.printed));
    assert.equal(P.s.nprEmpire.imperialAuthority, 1);
    assert.equal(P.mat('russia').missions.length, 0);
    assert.ok(P.sc.offLimitsAreas.includes('SAMARKAND'), 'Northern & Central Asia closed');
    assert.equal(P.s.milestones.length, 3, 'one Milestone per type, Expansion removed');
    assert.equal(P.R.scenarioOf(P.s).rules.noFinalScoring, true);
});

test('S2-03 Team Variant: three Teams from Age III on 1618, printed Curia, Venice\'s Galleys, all Trade Cards', () => {
    const P = variantTable('S2-03', ['team-6p']);
    assert.equal(P.s.turn.age, 3); assert.equal(P.sc.rounds, 8); assert.equal(P.s.opts.startYear, 1618);
    assert.deepEqual([...P.sc.realms], ['venice', 'ottomans', 'castile', 'france', 'mamluks', 'aragon']);
    assert.deepEqual([...P.R.openingCuria(P.s).track], ['castile', 'venice', 'france', 'aragon']);
    const galleys = P.mat('venice').armies.find(a => a.where === 'ADRIATIC SEA').units.find(u => u.type === 'galley');
    assert.equal(galleys.count, 3);
    assert.equal(P.mat('ottomans').armies.find(a => a.where === 'MACEDONIA & THRACE').units.find(u => u.type === 'infantry').count, 2);
    assert.ok(!P.sc.offLimitsAreas.includes('TRANSYLVANIA'));
    assert.deepEqual([...P.s.tradeDeck.setAside].sort(), ['T09-1', 'T16-1'], 'all Trade Cards in play but the page\'s removed ones');
});

test('S1-05 Team Variant: England and Spain II join, 8 Rounds, Spain II without Missions', () => {
    const P = variantTable('S1-05', ['team-6p']);
    assert.deepEqual([...P.sc.realms], ['england', 'austria', 'castile', 'netherlands', 'france', 'aragon']);
    assert.equal(P.sc.rounds, 8);
    assert.equal(P.mat('aragon').missions.length, 0);
    assert.ok(P.mat('england').missions.length > 0);
    assert.equal(P.sc.eventDecks.find(d => d.age === 4).first.length, 12);
});

test('HRE & Italy / Asian Continent map variants replace the page\'s off-limits lists', () => {
    const hre = variantTable('S1-02', ['hre-italy-map']);
    assert.ok(hre.sc.offLimitsAreas.includes('LOIRE') && hre.sc.offLimitsAreas.includes('CASTILE'));
    assert.ok(!hre.sc.offLimitsAreas.includes('VENETIA'));
    assert.ok(hre.sc.offLimitsSeas.includes('BLACK SEA'));
    const asia = variantTable('S2-02', ['asian-map']);
    assert.ok(asia.sc.offLimitsAreas.includes('MEXICO'));
    assert.equal(asia.env.get('EUGeography').scenarioRules(asia.s).board, 'eastern-asia', 'the variant selects the third start map at the geography layer');
    const s308 = variantTable('S3-08', ['hre-italy-map']);
    assert.ok(s308.sc.eventDecks.find(d => d.age === 3).first.includes('369B'));
});

test('S3-08 on HRE & Italy: Off-map PRs stand in their Main-Flag Areas, recruit there and next door, Ships into the facing Sea Zone', () => {
    const P = variantTable('S3-08', ['hre-italy-map']);
    const G = P.env.get('EUGeography');
    for (const id of ['denmark', 'sweden', 'aragon', 'france']) {
        const m = P.mat(id);
        assert.equal(m.offMapFlag, id.toUpperCase() + ' MAIN FLAG');
        assert.ok(m.armies.filter(a => a.units.some(u => ['infantry', 'cavalry', 'artillery'].includes(u.type))).every(a => a.where === m.offMapFlag), id + ' Armies at the Main Flag');
    }
    assert.equal(G.area('DENMARK MAIN FLAG', P.s).flagOf, 'denmark');
    assert.ok(P.s.adjacency['POLAND MAIN FLAG'].includes('BOHEMIA') && P.s.adjacency['BOHEMIA'].includes('POLAND MAIN FLAG'));
    assert.deepEqual([...P.mat('denmark').armies.filter(a => a.units.some(u => u.type === 'lightShip' || u.type === 'heavyShip')).map(a => a.where)].sort(), ['NORTH SEA', 'SKAGERRAK'], 'the Norwegian Sea Ship stands in the North Sea');
    assert.deepEqual({ ...P.s.protection }, {}, 'no Trade Protection slot taken at the start');
    assert.equal(P.s.nprManpower.Szepes, 1, 'the token on Szepes');
    P.s.turn.phase = 'action';
    const seatOf = id => Object.entries(P.s.mats).find(([, m]) => m.id === id)[0] | 0;
    const recruit = (id, where, type) => {
        const k = seatOf(id); P.s.turn.seat = k; P.s.mats[k].hasTakenTurn = false; P.s.mats[k].monarch.mil = 5; P.s.mats[k].ducats = 50;
        return P.R.apply(P.s, { t: 'recruit', lines: [{ where, type, count: 1 }] }, { seat: k });
    };
    assert.equal(recruit('denmark', 'DENMARK MAIN FLAG', 'infantry').ok, true);
    assert.equal(recruit('denmark', 'SKAGERRAK', 'lightShip').ok, true, 'the Fleet in the facing Sea Zone is the Port');
    assert.equal(recruit('france', 'BURGUNDY', 'infantry').ok, true, 'an Area adjacent to the Main Flag');
    assert.equal(recruit('france', 'FRANCE MAIN FLAG', 'infantry').ok, true);
    assert.equal(recruit('netherlands', 'FRANCE MAIN FLAG', 'infantry').ok, false);
    let k = seatOf('france'); P.s.turn.seat = k; P.s.mats[k].hasTakenTurn = false; P.s.mats[k].monarch.mil = 5;
    assert.equal(P.R.apply(P.s, { t: 'move', from: 'FRANCE MAIN FLAG', to: 'BURGUNDY' }, { seat: k }).ok, true);
    k = seatOf('netherlands'); P.s.turn.seat = k; P.s.mats[k].hasTakenTurn = false; P.s.mats[k].monarch.mil = 5;
    P.s.mats[k].armies.push({ id: 'x', where: 'SEINE', units: [{ type: 'infantry', count: 1, mercenary: false }] });
    assert.equal(P.R.apply(P.s, { t: 'move', from: 'SEINE', to: 'FRANCE MAIN FLAG' }, { seat: k }).ok, false, 'another Realm\'s Main-Flag Area is out of bounds');
});

test('S3-06 1618-Start: ›Ottomans\' printed NPR Strength 36, OR9 Aggressive DNPR takes a PR Province, removes the Core and declares War', () => {
    const P = variantTable('S3-06', ['1618-start']);
    const Npr = P.env.get('EUNpr');
    assert.equal(Npr.strength(P.s, 'ottomans'), 36);
    assert.deepEqual([...P.sc.rules.eventOptions['363B']], ['B']);
    const rows = P.env.get('dnprCandidates')(P.s, 'ottomans');
    const target = rows.find(r => !r.npr && r.owner === 'polish-lithuania');
    assert.ok(target, 'a PR Province is offered under OR9');
    const victim = P.mat('polish-lithuania');
    victim.cores = [target.area, 'LITHUANIA'];
    const wars = P.s.wars.length;
    P.s.contentEvent = { version: 1, source: 'event', id: 'X', actor: 0, memory: { root: {} }, secondary: { done: [] }, tasks: [], queueAt: 0, log: [] };
    P.env.get('scriptSecondary')(P.s, { who: 'ottomans', scope: 'root', step: { op: 'secondaryDNPR', symbol: 'dnpr', colour: 'green', ids: ['ottomans'], chosen: 'ottomans:' + target.name } });
    assert.equal(P.s.dnprLand[target.name], 'ottomans');
    assert.deepEqual([...victim.cores], ['LITHUANIA'], 'the Core token of the Area is removed');
    const war = P.s.wars.at(-1);
    assert.equal(P.s.wars.length, wars + 1);
    assert.equal(war.attacker, 'ottomans'); assert.equal(war.defender, 'polish-lithuania'); assert.equal(war.aggressiveDnpr, true);
    assert.equal(P.env.get('rebelCount')(P.s, target.area), P.env.get('EURulesData').NPR.AGGRESSIVE_DNPR_UNITS);
    assert.equal(P.s.contentEvent.tasks[0].step.op, 'phaseBattle');
    assert.equal(P.s.contentEvent.tasks[0].step.area, target.area);
});

test('S1-05 Team Variant: an Event naming ›Castile asks Spain I which Team member receives it; historical Rulers stay with Spain I', () => {
    const P = variantTable('S1-05', ['team-6p']);
    for (const m of Object.values(P.s.mats)) if (m.ruler) m.ruler.dice = 0;
    const card = P.env.get('eventById')('318-2');
    const seatOf = id => Object.entries(P.s.mats).find(([, m]) => m.id === id)[0] | 0;
    P.env.get('scriptBegin')(P.s, card, 0, seatOf('france'), {});
    const q = P.s.contentEvent.question;
    assert.equal(q.seat, seatOf('castile'), 'Spain I, first in Turn order, answers for the Team');
    assert.deepEqual([...q.choices.map(c => c.id)], ['castile', 'aragon']);
    assert.deepEqual([...q.choices.map(c => c.label)], ['Spain I (Castile)', 'Spain II (Aragon)']);
    P.env.get('scriptAnswer')(P.s, { reward: 'aragon', decision: q.token });
    assert.equal(P.env.get('scriptRealm')(P.s, 'castile', { who: 'france', step: { op: 'gain' } }), 'aragon');
    assert.equal(P.env.get('scriptRealm')(P.s, 'spain', { who: 'france', step: { op: 'historicalRuler' } }), 'castile');
});

test('S1-05 Team Variant: when only one Team member can pay or be hit, the effect goes there without a question (S2-01)', () => {
    const P = variantTable('S1-05', ['team-6p']);
    for (const m of Object.values(P.s.mats)) if (m.ruler) m.ruler.dice = 0;
    const seatOf = id => Object.entries(P.s.mats).find(([, m]) => m.id === id)[0] | 0;
    const card = steps => ({ ...P.env.get('eventById')('155B'), program: { script: steps } });
    P.mat('castile').ducats = 0; P.mat('aragon').ducats = 30;
    P.env.get('scriptBegin')(P.s, card([{ op: 'each', who: ['castile'], steps: [{ op: 'pay', values: { ducats: 20 } }, { op: 'gain', values: { prestige: 1 } }] }]), 0, seatOf('france'), {});
    assert.equal(P.s.contentEvent, null, 'no question: Spain II, the only one who can pay, paid');
    assert.equal(P.mat('aragon').ducats, 10); assert.equal(P.mat('castile').ducats, 0);
    P.mat('castile').monarch.mil = 0; P.mat('aragon').monarch.mil = 3;
    P.env.get('scriptBegin')(P.s, card([{ op: 'each', who: ['spain'], steps: [{ op: 'gain', values: { mil: -2 } }] }]), 0, seatOf('france'), {});
    assert.equal(P.mat('aragon').monarch.mil, 1, 'the bad effect hits the member who has something to lose');
    assert.equal(P.mat('castile').monarch.mil, 0);
    P.mat('castile').ducats = 30; P.mat('aragon').ducats = 30;
    P.env.get('scriptBegin')(P.s, card([{ op: 'each', who: ['castile'], steps: [{ op: 'pay', values: { ducats: 20 } }] }]), 0, seatOf('france'), {});
    assert.equal(P.s.contentEvent?.question?.seat, seatOf('castile'), 'both can pay: the Team decides');
});

test('8-Player Variants (DD home variant): S4-01 seats Tunis and Denmark together, S4-05 Florence and Netherlands', () => {
    const a = variantTable('S4-01', ['eight-tunis-denmark']);
    assert.equal(a.sc.realms.length, 8);
    assert.ok(a.sc.realms.includes('tunis') && a.sc.realms.includes('denmark'));
    assert.ok(a.sc.realms.indexOf('tunis') < a.sc.realms.indexOf('denmark'), 'printed Turn orders kept');
    assert.ok(a.mat('tunis') && a.mat('denmark'), 'both added Realms are seated at the table');
    const decks = a.sc.eventDecks;
    assert.ok(decks.find(d => d.age === 1).first.includes('135-1') && decks.find(d => d.age === 1).first.includes('108-1'), 'both Realm Event cards in Age I');
    assert.equal(decks.find(d => d.age === 1).first.filter(id => id === '151B').length, 1, 'the shared B-Event is dealt once');
    assert.equal(decks.find(d => d.age === 4).second.filter(id => id === '457B').length, 1);
    const b = variantTable('S4-05', ['eight-florence-netherlands']);
    assert.equal(b.sc.realms.length, 8);
    assert.ok(b.sc.realms.includes('florence') && b.sc.realms.includes('netherlands'));
    assert.ok(b.mat('florence') && b.mat('netherlands'));
    assert.equal(b.sc.rules.noMissions, true, 'the printed seven-player pages play without Missions');
    assert.ok(b.sc.eventDecks.find(d => d.age === 1).first.includes('122-1') && b.sc.eventDecks.find(d => d.age === 1).first.includes('111-1'));
    assert.ok(a.env.get('EUState').MAX_SEATS >= 8, 'the table holds eight seats');
});

test('HRE & Italy board Trade Deck: T07-1/T20-1/T22-1 and dagger/star cards set aside, T09-1 and T27-1 stay', () => {
    const P = variantTable('S1-02', ['hre-italy-map']);
    const draw = P.s.tradeDeck.draw, aside = P.s.tradeDeck.setAside;
    for (const id of ['T07-1', 'T20-1', 'T22-1']) {
        assert.ok(!draw.includes(id), id + ' not in the starting deck');
        assert.ok(aside.includes(id), id + ' set aside for later (12.6)');
    }
    const marked = P.env.get('EUTrade').deck().concat(P.env.get('EUTrade').ddDeck())
        .find(c => (c.dagger || c.star) && c.id !== 'T09-1' && c.id !== 'T27-1');
    assert.ok(marked && !draw.includes(marked.id), 'a marked card (' + (marked && marked.id) + ') is set aside on this board');
    assert.ok(draw.includes('T09-1'), 'the printed exception T09-1 stays in the deck despite the star mark');
    // T27-1 lives in the DD deck, which the base S1-02 page does not deal; on a
    // DD-page HRE scenario (S4-05) both printed exceptions are in the deck.
    const s405 = variantTable('S4-05', []);
    assert.ok(s405.s.tradeDeck.draw.includes('T09-1') && s405.s.tradeDeck.draw.includes('T27-1'), 'both exceptions stay in the deck on S4-05');
    assert.ok(s405.s.tradeDeck.setAside.includes('T07-1'), 'T07-1 set aside on S4-05');
});

test('HRE & Italy: infectious faiths may spread onto a Main Flag, but never onto the Ottomans', () => {
    const P = variantTable('S3-08', ['hre-italy-map']);
    Object.assign(P.s.areaFaiths ||= {}, { SEINE: 'protestant', BURGUNDY: 'protestant', DALMATIA: 'protestant' });
    const rows = P.env.get('spreadChoices')(P.s, P.env.get('spreadStart')(P.s, false));
    assert.ok(rows.some(r => r.area === 'FRANCE MAIN FLAG' && r.faith === 'protestant'), 'the France Main Flag is a lawful spread target');
    assert.ok(!rows.some(r => r.area === 'OTTOMANS MAIN FLAG'), 'the Ottomans are excepted');
});
