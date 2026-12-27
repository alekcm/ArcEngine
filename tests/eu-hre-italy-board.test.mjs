// The DD «HRE & Italy Map» board must sit right everywhere it is played: the
// lobby preview closes exactly what the engine closes (the variant's printed
// Areas AND whole printed regions, and the board's own Seas replacing the base
// closure), and the first play view frames the replaced board's open theatre
// instead of the standard Europe home. S1-02/S1-06/S3-02/S3-08 offer the
// variant; S4-04/S4-05 print the board in the scenario itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function hudFixture() {
    return loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EULocaleRu.js', 'js/eu/EUI18n.js', 'js/eu/EUGlossary.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js']);
}

const scenarioOf = (env, id) => env.get('EU_DATA').scenarios.scenarios.find(s => s.id === id);

test('the HRE & Italy preview closes the printed regions, not only the printed Areas', () => {
    const env = hudFixture();
    const hud = env.get('EUHud');
    const off = hud._variantOffLimits(scenarioOf(env, 'S1-02'), ['hre-italy-map']);
    // The engine's merge (EURules.applyVariants) closes 97 printed Areas + 59
    // region Areas = 156 distinct Areas.
    assert.equal(off.length, 156);
    for (const area of ['BRITTANY & NORMANDY', 'AQUITAINE', 'EASTERN AUSTRALIA', 'VOLGA', 'MACARONESIA', 'CASTILE'])
        assert.ok(off.includes(area), `${area} is off the replaced board`);
    // The board itself stays open: Germany/Alps, Italy, Hungary, the Netherlands.
    for (const area of ['AUSTRIA', 'BOHEMIA', 'BURGUNDY', 'NETHERLANDS'])
        assert.ok(!off.includes(area), `${area} stays on the replaced board`);
});

test('the HRE & Italy preview closes the board Seas instead of the scenario Seas', () => {
    const env = hudFixture();
    const hud = env.get('EUHud');
    const seas = hud._variantOffLimitsSeas(scenarioOf(env, 'S1-02'), ['hre-italy-map']);
    assert.equal(seas.length, 14);
    assert.ok(seas.includes('NORTHEASTERN ATLANTIC'));
    assert.ok(!seas.includes('CASPIAN SEA'), 'the board replaces the base Sea closure (Caspian reopens)');
    // S3-02 opens every Sea up front; the board variant still replaces them.
    const s302 = hud._variantOffLimitsSeas(scenarioOf(env, 'S3-02'), ['hre-italy-map']);
    assert.equal(s302.length, 14);
    assert.ok(!s302.includes('DOGGERBANK') && !s302.includes('SKAGERRAK'), 'off-map fleet Seas of the base scenario reopen');
});

test('the printed-board scenarios S4-04 and S4-05 carry their own full closure', () => {
    const env = hudFixture();
    const hud = env.get('EUHud');
    for (const [id, areas, seas] of [['S4-04', 167, 19], ['S4-05', 156, 14]]) {
        const sc = scenarioOf(env, id);
        assert.equal(hud._variantOffLimits(sc, []).length, areas, `${id} Areas`);
        assert.equal(hud._variantOffLimitsSeas(sc, []).length, seas, `${id} Seas`);
        assert.ok(hud._variantOffLimits(sc, []).includes('VOLGA'), `${id} closes the Volga`);
    }
});

test('the first play view frames a replaced board by its open Areas', () => {
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUGame3D.js']);
    const G = env.get('EUGame3D');
    const g = Object.create(G);
    g.map = { provinces: [
        { name: 'Wien', board: 'europe', area: 'AUSTRIA', x: 100, z: 200 },
        { name: 'Roma', board: 'europe', area: 'ROMAGNA', x: 300, z: 500 },
        { name: 'London', board: 'europe', area: 'BRITAIN & IRELAND', x: -100, z: 50 },
        { name: 'Cuba', board: 'distant', area: 'CARIBBEAN', x: -900, z: 800 },
    ] };
    g.world = { _offLimits: new Set(['BRITAIN & IRELAND']) };
    const view = { scenarioLobby: { board: 'hre-italy' } };
    assert.deepEqual(JSON.parse(JSON.stringify(g._playTheatrePoints(view))), [[100, 200], [300, 500]], 'the open European Areas frame the theatre');
    assert.equal(g._playTheatrePoints({ scenarioLobby: {} }), null, 'the standard board keeps the Europe home');
    assert.equal(g._playTheatrePoints(null), null);
    g.world._offLimits = new Set();
    assert.equal(g._playTheatrePoints(view), null, 'an empty closure is not a theatre');
});
