// The Asian Continent Map (S4-03, S2-02 variant) prints Yarkand and Tibet,
// Provinces the generated atlas never had. The 3D map must build them from
// the scenario snapshot (synthetic anchors + a real repartition of the
// theatre into the generator's `asianPieces` overlay on a cloned atlas)
// instead of silently dropping them — and must not mutate the shared
// EU_ATLAS while doing so. Book owners (DD p. 394-399): Chagatai's vassal
// Yarkand, and the new NPR Tsang owning Tibet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUAtlasData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js', 'js/eu/EUI18n.js', 'js/eu/EULocaleRu.js', 'js/eu/EUPresentation.js', 'js/eu/EUMap.js'];

function lobby(env, id, variants = []) {
    const R = env.get('EURules'), State = env.get('EUState');
    const s = State.create({ seed: 5, maxSeats: 8 });
    s.seats.push({ seat: 0, realm: null, host: true, ready: false, name: 'h', connected: true });
    assert.equal(R.apply(s, { t: 'setScenario', id }, { seat: 0 }).ok, true);
    if (variants.length) assert.equal(R.apply(s, { t: 'setVariants', ids: variants }, { seat: 0 }).ok, true);
    return s;
}

function assertAsia(env, map, label) {
    const y = map.provinceByName.Yarkand, t = map.provinceByName.Tibet;
    assert.ok(y && t, `${label}: Yarkand and Tibet are on the map`);
    for (const rec of [y, t]) {
        assert.ok(Number.isFinite(rec.x) && Number.isFinite(rec.z), `${label}: ${rec.name} has an anchor`);
        assert.equal(rec.board, 'asia', `${label}: ${rec.name} is a distant (asia) town`);
    }
    assert.equal(y.area, 'YARKAND');
    assert.equal(t.area, 'TIBET');
    assert.ok(y.capital, 'Yarkand is a capital town');
    assert.ok(y.synthetic && t.synthetic, `${label}: replacement-board Provinces are marked synthetic`);
    assert.equal(y.owner, 'yarkand', `${label}: Chagatai's vassal Yarkand owns the town`);
    assert.equal(t.owner, 'tsang', `${label}: the new NPR Tsang owns Tibet`);
    assert.ok(map.areaByName.YARKAND && map.areaByName.TIBET, `${label}: synthetic Areas exist`);
    assert.ok(map.atlas.areaLabels.YARKAND && map.atlas.areaLabels.TIBET, `${label}: label anchors synthesised`);
    const A = env.get('EU_ATLAS');
    for (const area of ['YARKAND', 'TIBET']) {
        const piece = map.atlas.distantPieces[area];
        assert.ok(piece, `${label}: ${area} has a land piece`);
        assert.equal(piece.synthetic, undefined, `${label}: ${area} piece is a real cut, not a medallion`);
        assert.ok(piece.v.length >= 48 && piece.i.length >= 36 && piece.rings[0].length > 12, `${label}: ${area} piece geometry is a territory cut`);
        assert.equal(piece, A.asianPieces[area], `${label}: ${area} piece comes from the asianPieces overlay`);
    }
    // The printed neighbours were repartitioned too: their Asian-board cut
    // differs from the baseline atlas cut (the land went to Yarkand/Tibet).
    assert.notEqual(JSON.stringify(map.atlas.distantPieces.SAMARKAND), JSON.stringify(A.distantPieces.SAMARKAND),
        `${label}: Samarkand's piece is the repartitioned Asian cut`);
    assert.equal(map.atlas.distantPieces.SAMARKAND, A.asianPieces.SAMARKAND, `${label}: Samarkand piece from the overlay`);
    const near = map.neighborsOf('Yarkand');
    for (const wanted of ['Samarkand', 'Balkh', 'Chagatai', 'Tibet'])
        assert.ok(near.includes(wanted), `${label}: Yarkand neighbours include ${wanted} (got ${near.join(', ')})`);
    assert.ok(map.neighborsOf('Tibet').includes('Chengdu'), `${label}: Tibet neighbours include Chengdu`);
}

test('baseline 1444 map has no synthetic Asia', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap'), A = env.get('EU_ATLAS');
    const map = M.build(1444);
    assert.equal(map.provinceByName.Yarkand, undefined);
    assert.equal(map.scenarioId, '');
    assert.equal(map.atlas.areaLabels.YARKAND, undefined);
    assert.equal(map.atlas.distantPieces.YARKAND, undefined, 'the asianPieces overlay is not applied without the replacement board');
    assert.ok(A.asianPieces?.YARKAND && A.asianPieces?.TIBET, 'the overlay data itself is in the atlas');
});

test('S4-03 map carries Yarkand and Tibet from the scenario state', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap'), A = env.get('EU_ATLAS');
    const s = lobby(env, 'S4-03');
    const map = M.build(s);
    assert.equal(map.scenarioId, 'S4-03');
    assertAsia(env, map, 'S4-03');
    assert.equal(A.areaLabels.YARKAND, undefined, 'shared atlas untouched');
    assert.equal(A.distantPieces.YARKAND, undefined, 'shared atlas pieces untouched');
    assert.equal(A.provinces.Yarkand, undefined, 'shared atlas provinces untouched');
    // A plain year build afterwards is clean again.
    assert.equal(M.build(1444).provinceByName.Yarkand, undefined);
});

test('S2-02 with the asian-map variant carries them too', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap');
    const s = lobby(env, 'S2-02', ['asian-map']);
    const map = M.build(s);
    assert.equal(map.scenarioId, 'S2-02');
    assertAsia(env, map, 'S2-02 asian-map');
});

test('a client view (opts only) builds the same synthetic board', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap'), View = env.get('EUView');
    const s = lobby(env, 'S4-03');
    const view = View.build(s, 0);
    assertAsia(env, M.build(view), 'S4-03 view');
});
