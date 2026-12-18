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
    assert.ok(asia.env.get('EUGeography').scenarioRules(asia.s).asianBoardExtra, 'the variant rules reach the geography layer');
    const s308 = variantTable('S3-08', ['hre-italy-map']);
    assert.ok(s308.sc.eventDecks.find(d => d.age === 3).first.includes('369B'));
});
