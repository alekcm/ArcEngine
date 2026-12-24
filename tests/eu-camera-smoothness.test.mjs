// Camera smoothness: distant overview cities shrink from their enlarged
// build size back to normal city size as the camera closes in (no popping
// at the schematic threshold), and board-label batch rebuilds are
// coalesced during zoom flurries instead of hitching every radius band.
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

test('label batch rebuilds coalesce during a zoom flurry', () => {
    const env = loadScripts(['js/eu/EUBoardLabels.js'], { BABYLON: stub(), requestAnimationFrame: () => 0 });
    const L = env.get('EUBoardLabels');
    L.world = {
        camera: { radius: 9000 }, _labelsOn: true, _schematic: false, _lobby: false,
        _layer: 'political', _selection: null, _selectionArea: '', _hoverName: '',
        _moveNames: new Set(), _highlight: null,
    };
    L.dirty = false;
    L.signature = 'stale';
    L._lastBuildAt = Date.now();
    let disposed = 0;
    L.batches = [{ dispose: () => disposed++ }];
    L.update();
    assert.equal(disposed, 0, 'rebuild deferred inside the coalesce window');
    assert.equal(L.signature, 'stale', 'signature kept so the next frame retries');
});
