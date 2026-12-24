// The Asian Continent Map (S4-03, S2-02 variant) is a THIRD start map beside
// the 1444 and 1618 sides: Yarkand and Tibet are ordinary distant Areas of
// EU_ATLAS.sides['eastern-asia'] (anchors, labels and land pieces baked in by
// the generator) with their own snapshot and roads in geography.json
// `boards['eastern-asia']` — no overlay, no synthetic markers, and the shared
// base atlas never mutated. Asia plays in this one time period only, so there
// is exactly one Asian side, not one per year. Book owners (DD p. 394-399):
// Chagatai's vassal Yarkand, and the new NPR Tsang owning Tibet.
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
        assert.ok(!('synthetic' in rec), `${label}: ${rec.name} is an ordinary Province, not a synthetic stand-in`);
    }
    assert.equal(y.area, 'YARKAND');
    assert.equal(t.area, 'TIBET');
    assert.ok(y.capital, 'Yarkand is a capital town');
    assert.equal(y.owner, 'yarkand', `${label}: Chagatai's vassal Yarkand owns the town`);
    assert.equal(t.owner, 'tsang', `${label}: the new NPR Tsang owns Tibet`);
    assert.ok(map.areaByName.YARKAND && map.areaByName.TIBET, `${label}: the Areas exist`);
    assert.ok(map.atlas.areaLabels.YARKAND && map.atlas.areaLabels.TIBET, `${label}: label anchors come with the side`);
    const A = env.get('EU_ATLAS');
    const side = A.sides['eastern-asia'];
    assert.ok(side, 'the third start map side exists');
    assert.notEqual(map.atlas, A, `${label}: the side is its own object, never the shared atlas`);
    for (const area of ['YARKAND', 'TIBET']) {
        const piece = map.atlas.distantPieces[area];
        assert.ok(piece, `${label}: ${area} has a land piece`);
        assert.equal(piece.synthetic, undefined, `${label}: ${area} piece is a real cut, not a medallion`);
        assert.ok(piece.v.length >= 48 && piece.i.length >= 36 && piece.rings[0].length > 12, `${label}: ${area} piece geometry is a territory cut`);
        assert.equal(piece, side.distantPieces[area], `${label}: ${area} piece is the side's own baked data`);
    }
    // The printed neighbours were repartitioned on the side itself: their
    // Asian-board cut differs from the base atlas cut (the land went to
    // Yarkand/Tibet).
    assert.notEqual(JSON.stringify(map.atlas.distantPieces.SAMARKAND), JSON.stringify(A.distantPieces.SAMARKAND),
        `${label}: Samarkand's piece is the repartitioned Asian cut`);
    assert.equal(map.atlas.distantPieces.SAMARKAND, side.distantPieces.SAMARKAND, `${label}: Samarkand piece from the side`);
    const near = map.neighborsOf('Yarkand');
    for (const wanted of ['Samarkand', 'Balkh', 'Chagatai', 'Tibet'])
        assert.ok(near.includes(wanted), `${label}: Yarkand neighbours include ${wanted} (got ${near.join(', ')})`);
    assert.ok(map.neighborsOf('Tibet').includes('Chengdu'), `${label}: Tibet neighbours include Chengdu`);
    assert.ok(!map.neighborsOf('Samarkand').includes('Chagatai'), `${label}: the board's own roads, not the base ones`);
}

test('baseline 1444 map has no Asia and the overlay machinery is gone', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap'), A = env.get('EU_ATLAS');
    const map = M.build(1444);
    assert.equal(map.provinceByName.Yarkand, undefined);
    assert.equal(map.scenarioId, '');
    assert.equal(map.atlas.areaLabels.YARKAND, undefined);
    assert.equal(map.atlas.distantPieces.YARKAND, undefined, 'the Asian side is not applied without its board');
    assert.equal(A.asianPieces, undefined, 'there is no overlay data in the atlas at all');
    assert.equal(A.distantPieces.YARKAND, undefined, 'the shared base cut stays pre-Asian');
    assert.ok(A.sides['eastern-asia'].distantPieces.YARKAND, 'the side itself carries the cut');
    assert.equal(M.SYNTHETIC_PROVINCE_ANCHORS, undefined, 'no synthetic anchor table');
});

test('S4-03 builds on the third start map with ordinary Asia regions', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap'), A = env.get('EU_ATLAS');
    const s = lobby(env, 'S4-03');
    const map = M.build(s);
    assert.equal(map.scenarioId, 'S4-03');
    assertAsia(env, map, 'S4-03');
    // The shared atlas and its base side stay untouched.
    assert.equal(A.areaLabels.YARKAND, undefined, 'shared atlas labels untouched');
    assert.equal(A.distantPieces.YARKAND, undefined, 'shared atlas pieces untouched');
    assert.equal(A.provinces.Yarkand, undefined, 'shared atlas provinces untouched');
    assert.equal(A.sides['eastern-asia'].provinces.Yarkand.x, 5030, 'the side carries the printed anchor');
    // A plain year build afterwards is clean again.
    assert.equal(M.build(1444).provinceByName.Yarkand, undefined);
});

test('S2-02 with the asian-map variant selects the same third map', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap');
    const s = lobby(env, 'S2-02', ['asian-map']);
    const map = M.build(s);
    assert.equal(map.scenarioId, 'S2-02');
    assertAsia(env, map, 'S2-02 asian-map');
});

test('a client view (opts only) builds the same board', () => {
    const env = loadScripts(LAYER), M = env.get('EUMap'), View = env.get('EUView');
    const s = lobby(env, 'S4-03');
    const view = View.build(s, 0);
    assertAsia(env, M.build(view), 'S4-03 view');
});

test('the board owns its snapshot and roads, not a rules overlay', () => {
    const env = loadScripts(LAYER), G = env.get('EUGeography');
    const s = lobby(env, 'S4-03');
    const rules = G.scenarioRules(s);
    assert.equal(rules.board, 'eastern-asia', 'the scenario selects the third map');
    assert.equal(rules.asianBoardExtra, undefined, 'no rules-level map overlay remains');
    const snap = G.snapshot(s);
    assert.ok(snap.areas.some(a => a.name === 'YARKAND'), 'the snapshot is the board own');
    assert.equal(snap.provinces.Yarkand.realm, 'yarkand', 'setup owners live on the board snapshot');
    const graph = G.adjacency(s);
    assert.ok(graph.YARKAND.includes('SAMARKAND') && graph.YARKAND.includes('TIBET'), 'board adjacency');
    assert.ok(!graph.SAMARKAND.includes('CHAGATAI'), 'the board drops SAMARKAND–CHAGATAI');
    const edges = G.edgesFor(s);
    assert.ok(edges.some(e => e.from === 'YARKAND' || e.to === 'YARKAND'), 'board roads include Yarkand');
    assert.ok(!edges.some(e => (e.from === 'SAMARKAND' && e.to === 'CHAGATAI') || (e.from === 'CHAGATAI' && e.to === 'SAMARKAND')),
        'board roads drop SAMARKAND–CHAGATAI');
});
