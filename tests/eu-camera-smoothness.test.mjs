// Camera smoothness: distant overview cities shrink from their enlarged
// build size back to normal city size as the camera closes in (no popping
// at the schematic threshold). The shrink must not hitch: the per-frame
// path touches only medallion matrices (no allocation), and merged label
// batches rebuild from a step-quantized zoom level — never from the
// continuous camera scale — coalesced to at most one rebuild per 120ms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts, stub } from './browser-scripts.mjs';

test('overview zoom factor runs 0 (close) to 1 (schematic threshold) on a log scale', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub() });
    const W = env.get('EUWorld3D');
    const tAt = r => { W.camera = { radius: r }; return W._overviewZoomT(); };
    assert.equal(tAt(5400), 1, 'at the schematic threshold: full enlarged size');
    assert.equal(tAt(10800), 1, 'further out stays clamped at full size');
    assert.equal(tAt(1500), 0, 'at close range: normal city size');
    assert.equal(tAt(700), 0, 'closer stays clamped at normal size');
    const mid = tAt(2700);
    assert.ok(mid > .4 && mid < .55, `continuous between the ends (got ${mid})`);
    assert.ok(tAt(3000) > tAt(2000), 'monotonic in camera radius');
});

test('the label zoom level is quantized: camera drift inside a level changes nothing', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub() });
    const W = env.get('EUWorld3D');
    const levelAt = r => { W.camera = { radius: r }; return W._overviewZoomLevel(); };
    assert.equal(levelAt(5400), 1, 'threshold and beyond: full size');
    assert.equal(levelAt(1500), 0, 'close: normal size');
    assert.equal(levelAt(5300), levelAt(5400), 'drift within a level keeps the level');
    assert.equal(levelAt(4100), levelAt(4000), 'drift within a level keeps the level (mid range)');
    assert.notEqual(levelAt(5400), levelAt(2700), 'a real zoom step does move the level');
    const seen = new Set();
    for (let r = 1500; r <= 5400; r += 25) seen.add(levelAt(r));
    assert.ok(seen.size <= 5, `at most 4 steps over the whole sweep (got ${seen.size})`);
});

test('applying the scale shrinks each city toward its normal radius and is a no-op when unchanged', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub() });
    const W = env.get('EUWorld3D');
    const sets = [];
    const root = () => ({ scaling: { set: (x, y, z) => sets.push([x, y, z]) } });
    // a: built 7× normal (zoomFactor 7); b: already normal size (factor 1).
    W._distantOverviewCities = {
        a: { root: root(), zoomFactor: 7 },
        b: { root: root(), zoomFactor: 1 },
    };
    W._overviewScaleApplied = null;
    W.camera = { radius: 10800 };
    W._applyOverviewCityScale();
    assert.deepEqual(sets, [[1, 1, 1], [1, 1, 1]], 'far out: built (enlarged) size');
    W.camera = { radius: 1500 };
    W._applyOverviewCityScale();
    assert.equal(sets.length, 4);
    assert.ok(Math.abs(sets[2][0] - 1 / 7) < 1e-9, 'close in: 7× city back to normal size');
    assert.deepEqual(sets[3], [1, 1, 1], 'close in: normal-size city unchanged');
    W._applyOverviewCityScale();
    assert.equal(sets.length, 4, 'unchanged zoom does not touch the scene graph');
    // Mid-zoom: strictly between enlarged and normal.
    W.camera = { radius: 2700 };
    W._applyOverviewCityScale();
    assert.equal(sets.length, 6);
    assert.ok(sets[4][0] > 1 / 7 && sets[4][0] < 1, `mid zoom eases between (got ${sets[4][0]})`);
});

test('the per-frame path caches the city list: no reallocation while the camera idles', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub() });
    const W = env.get('EUWorld3D');
    W.camera = { radius: 5400 };
    W._distantOverviewCities = { a: { root: { scaling: { set: () => {} } }, zoomFactor: 7 } };
    W._applyOverviewCityScale();
    const cached = W._overviewCityList;
    W._applyOverviewCityScale();
    assert.equal(W._overviewCityList, cached, 'same cities object: cached list reused');
    assert.equal(W._overviewScaleApplied, 1, 'idle zoom is absorbed by the early-out');
    // Rebuilding the cities object (map rebuild) refreshes the cache.
    W._distantOverviewCities = { b: { root: { scaling: { set: () => {} } }, zoomFactor: 3 } };
    W._applyOverviewCityScale();
    assert.notEqual(W._overviewCityList, cached, 'new cities object: cache refreshed');
    assert.equal(W._overviewCityList.length, 1);
});

test('label batches ignore camera drift inside a zoom level and coalesce the rest', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js', 'js/eu/EUBoardLabels.js'], { BABYLON: stub(), requestAnimationFrame: () => 0 });
    const L = env.get('EUBoardLabels');
    const W = env.get('EUWorld3D');
    const world = Object.assign(Object.create(W), {
        _labelsOn: true, _schematic: false, _lobby: false, _layer: 'political',
        _selection: null, _selectionArea: '', _hoverName: '', _moveNames: new Set(), _highlight: null,
    });
    L.world = world;
    L.dirty = false;
    L.labels = [];
    L.pickLabels = []; L.pickShields = [];
    let disposed = 0;
    L.batches = [{ dispose: () => disposed++ }];
    // Same radius bands and same quantized level, different continuous radius:
    // the batch must NOT rebuild — this is what keeps zooming hitch-free.
    world.camera = { radius: 5400 };
    L._lastBuildAt = Date.now() - 500;
    L.update();
    const sigFar = L.signature;
    assert.equal(disposed, 1, 'first update with a fresh signature builds once');
    world.camera = { radius: 5300 };
    L._lastBuildAt = Date.now() - 500;
    L.update();
    assert.equal(disposed, 1, 'camera drift inside a zoom level does not rebuild the batch');
    assert.equal(L.signature, sigFar);
    // Coalesce: a band/level change inside the 120ms window is deferred, the
    // signature kept so the next frame retries.
    world.camera = { radius: 2700 };
    L._lastBuildAt = Date.now();
    L.update();
    assert.equal(disposed, 1, 'rebuild deferred inside the coalesce window');
    assert.equal(L.signature, sigFar, 'signature kept so the next frame retries');
});
