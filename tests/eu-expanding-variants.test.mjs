// Expanding variants: adding a Realm to a Scenario widens the playable map.
// The Areas holding the added Realm's Provinces (and its printed Vassals')
// must open — S2-01's Muscovy sat entirely "вне игры по выбранному сценарию"
// before this rule. The invariant is checked over every Scenario × variant.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function lobbyState(env, id, variants = []) {
    const R = env.get('EURules'), State = env.get('EUState');
    const s = State.create({ seed: 5, maxSeats: 8 });
    s.seats.push({ seat: 0, realm: null, host: true, ready: false, name: 'h', connected: true });
    assert.equal(R.apply(s, { t: 'setScenario', id }, { seat: 0 }).ok, true, `${id} scenario`);
    if (variants.length) assert.equal(R.apply(s, { t: 'setVariants', ids: variants }, { seat: 0 }).ok, true, `${id} variants ${variants}`);
    return s;
}

test('every added Realm has its whole homeland in play, in every Scenario × variant', () => {
    const env = loadScripts(LAYER);
    const R = env.get('EURules'), Geo = env.get('EUGeography'), D = env.get('EU_DATA');
    const problems = [];
    for (const base of D.scenarios.scenarios.filter(x => /^S[1-4]-/.test(x.id))) {
        const year = Geo.sideOfYear(base.edition || base.startYear || 1444);
        const areaOf = {};
        for (const a of Geo.snapshot(year).areas || []) for (const p of a.provinces || []) areaOf[p] = a.name;
        const holdings = (D['holdings' + year] || {}).provinces || {};
        const combos = [[]];
        for (const v of base.variants || []) if (!v.manual) combos.push([v.id]);
        for (const combo of combos) {
            const sc = R.scenarioOf(lobbyState(env, base.id, combo));
            const off = new Set(sc.offLimitsAreas || []);
            for (const added of sc.added || []) {
                const kin = new Set([added.realm,
                    ...D.realms.realms.filter(r => r['overlordId' + year] === added.realm).map(r => r.id)]);
                const closed = Object.entries(holdings).filter(([p, o]) => kin.has(o) && off.has(areaOf[p]));
                if (closed.length)
                    problems.push(`${base.id} [${combo.join(',')}] ${added.realm}: ${closed.map(([p]) => p + ' (' + areaOf[p] + ')').join(', ')} still off-limits`);
            }
            // A seated Realm that is not an off-map flag player must keep at
            // least one playable Province (board variants excepted by design).
            const flagPlayers = new Set((sc.rules && sc.rules.offMapPlayers) || []);
            for (const rid of sc.realms || []) {
                if (flagPlayers.has(rid)) continue;
                const owned = Object.entries(holdings).filter(([, o]) => o === rid);
                if (owned.length && owned.every(([p]) => off.has(areaOf[p])))
                    problems.push(`${base.id} [${combo.join(',')}] ${rid}: every Province is off-limits`);
            }
        }
    }
    assert.deepEqual(problems, []);
});

test('the reported cases open: S2-01 Muscovy, S1-06 Poland, S3-03 Ottomans', () => {
    const env = loadScripts(LAYER);
    const R = env.get('EURules'), Geo = env.get('EUGeography'), D = env.get('EU_DATA');
    const openAreas = (id, variants) => {
        const sc = R.scenarioOf(lobbyState(env, id, variants));
        return { sc, off: new Set(sc.offLimitsAreas || []) };
    };
    const muscovy = openAreas('S2-01', ['seven-muscovy']);
    assert.ok(muscovy.sc.realms.includes('muscovy'));
    for (const area of ['VOLOGDA', 'PERM', 'MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'NOVGOROD'])
        assert.equal(muscovy.off.has(area), false, `S2-01 muscovy: ${area} open`);
    assert.equal(muscovy.off.has('KARELIA'), true, 'unrelated closed Areas stay closed');
    const poland = openAreas('S1-06', ['3-bots']);
    for (const area of ['MAZOVIA & MALOPOLSKA', 'RED RUTHENIA', 'WESTERN UKRAINE'])
        assert.equal(poland.off.has(area), false, `S1-06 poland: ${area} open`);
    const ottomans = openAreas('S3-03', ['4p-ottomans']);
    for (const area of ['EGYPT', 'SYRIA', 'IRAQ', 'KURDISTAN', 'CYPRUS', 'PALESTINE', 'KARAMAN'])
        assert.equal(ottomans.off.has(area), false, `S3-03 ottomans: ${area} open`);
    // The base page is unchanged: without the variant Muscovy stays off-map.
    const base = openAreas('S2-01', []);
    assert.equal(base.off.has('MOSCOW & RYAZAN'), true);
    assert.ok(Geo);
    assert.ok(D);
});
