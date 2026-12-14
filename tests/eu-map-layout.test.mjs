import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { ROOT } from './browser-scripts.mjs';

function buildMap() {
    const context = { console, Math, Number, String, Array, Object, Map, Set, WeakMap, JSON, RegExp, Error,
        parseInt, parseFloat, isNaN };
    context.globalThis = context;
    context.window = context;
    vm.createContext(context);
    for (const file of ['EUData.js', 'EUGeography.js', 'EUMap.js']) {
        const full = path.join(ROOT, 'js/eu', file);
        vm.runInContext(readFileSync(full, 'utf8'), context, { filename: full });
    }
    return context.EUMap.build();
}

test('3D province points fit the printed board and sea zones map case-insensitively', () => {
    const map = buildMap();
    assert.equal(map.provinces.length, 377);
    assert.ok(map.provinces.every(p => Math.abs(p.x) <= 3400 && Math.abs(p.z) <= 2052));
    const north = map.seaPositionOf('NORTH SEA');
    const channel = map.seaPositionOf('English Channel');
    assert.equal(north.x, -782);
    assert.ok(Math.abs(north.z + 1456.92) < 1e-8);
    assert.ok(Number.isFinite(channel.x) && Number.isFinite(channel.z));
    assert.equal(map.seaPositionOf('not a sea'), null);

    // The old all-world force layout could drag regions several hundred map
    // units away from their measured continent anchors while still passing the
    // bounds-only test above. Regional province centroids must stay local.
    const byRegion = new Map();
    for (const p of map.provinces) {
        if (!byRegion.has(p.region)) byRegion.set(p.region, []);
        byRegion.get(p.region).push(p);
    }
    for (const [region, rows] of byRegion) {
        const anchor = map.regionAnchors[region];
        if (!anchor) continue;
        const x = rows.reduce((sum, p) => sum + p.x / map.bounds.x, 0) / rows.length;
        const y = rows.reduce((sum, p) => sum + p.z / map.bounds.z, 0) / rows.length;
        assert.ok(Math.hypot(x - anchor.x, y - anchor.y) < 0.08,
            `${region} drifted away from its measured map anchor`);
    }
});
