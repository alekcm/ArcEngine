// Camera smoothness: distant overview cities ease in size with zoom (no
// popping at the schematic threshold), and board-label batch rebuilds are
// coalesced during zoom flurries instead of hitching every radius band.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts, stub } from './browser-scripts.mjs';

test('overview city scale follows camera distance within a gentle band', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub() });
    const W = env.get('EUWorld3D');
    const scaleAt = r => { W.camera = { radius: r }; return W._overviewCityScale(); };
    assert.equal(scaleAt(5400), 1);
    assert.equal(scaleAt(2700), .75, 'zoomed in: clamped at the low end');
    assert.equal(scaleAt(10800), 1.3, 'zoomed out: clamped at the high end');
    assert.ok(scaleAt(4500) > .75 && scaleAt(4500) < 1, 'continuous between the clamps');
    assert.ok(scaleAt(6750) > 1 && scaleAt(6750) < 1.3);
});

test('applying the scale sets root scaling and is a no-op when unchanged', () => {
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub() });
    const W = env.get('EUWorld3D');
    const sets = [];
    W.camera = { radius: 10800 };
    W._distantOverviewCities = {
        a: { root: { scaling: { set: (x, y, z) => sets.push([x, y, z]) } } },
        b: { root: { scaling: { set: (x, y, z) => sets.push([x, y, z]) } } },
    };
    W._overviewScaleApplied = 0;
    W._applyOverviewCityScale();
    assert.deepEqual(sets, [[1.3, 1.3, 1.3], [1.3, 1.3, 1.3]]);
    W._applyOverviewCityScale();
    assert.equal(sets.length, 2, 'unchanged scale does not touch the scene graph');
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
