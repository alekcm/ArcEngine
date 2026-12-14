// Presentation geography is audited against the supplied 1444 board's Area
// membership and mountain edges. It must never become a second rules graph.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const atlas = require('../js/eu/EUAtlasData.js');
const geography = JSON.parse(readFileSync(new URL('../EU4/transcription/data/geography.json', import.meta.url)));
const coords = JSON.parse(readFileSync(new URL('../tools/eu-atlas-coordinates.json', import.meta.url)));

const key = (a, b) => [a, b].sort().join(' / ');
function segmentDistance(p, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p.x - a[0] - t * dx, p.z - a[1] - t * dz);
}
function boundaryDistance(p, rings) {
    return Math.min(...rings.flatMap(ring => ring.map((a, i) => segmentDistance(p, a, ring[(i + 1) % ring.length]))));
}
function inside(p, rings) {
    let hit = false;
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a[1] > p.z) !== (b[1] > p.z) && p.x < (b[0] - a[0]) * (p.z - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
}

test('every city and Area label stays inside its printed Area, including mixed owners and islands', () => {
    const areas = geography.years['1444'].areas.filter(a => a.provinces.length);
    assert.equal(Object.keys(atlas.areaTiles).length, 159);
    assert.equal(areas.length, 159);
    for (const area of areas) {
        const rings = atlas.areas[area.name], tile = atlas.areaTiles[area.name];
        assert.ok(rings?.length, area.name);
        assert.deepEqual(tile.rings, rings);
        assert.ok(tile.i.length >= 3 && tile.i.length % 3 === 0, area.name);
        assert.ok(tile.i.every(i => Number.isInteger(i) && i >= 0 && i * 2 < tile.v.length), area.name);
        for (const name of area.provinces) {
            const p = atlas.provinces[name];
            assert.ok(p && (inside(p, rings) || boundaryDistance(p, rings) < .2), `${area.name}: ${name}`);
        }
        assert.ok(inside(atlas.areaLabels[area.name], rings), `Area label: ${area.name}`);
    }
    assert.ok(atlas.reviewSources.includes('EU4/Карты/Делюкс 1444.jpg'));
    assert.ok(atlas.reviewSources.includes('EU4/Карты/S2-01.PNG'));
});

test('all 47 printed mountain borders have a real shared Area boundary; no invented mountain ranges', () => {
    const expected = geography.edges.filter(e => e.kind === 'mountain').map(e => key(e.from, e.to)).sort();
    assert.equal(expected.length, 47);
    assert.deepEqual(atlas.mountains.map(e => key(e.from, e.to)).sort(), expected);
    for (const ridge of atlas.mountains) {
        assert.ok(ridge.paths.length, key(ridge.from, ridge.to));
        for (const path of ridge.paths) for (const [x, z] of path) {
            for (const area of [ridge.from, ridge.to]) assert.ok(boundaryDistance({ x, z }, atlas.areas[area]) < .2, `${area}: ${x}, ${z}`);
        }
    }
});

test('low-relief mountain footprints stay on land and clear of city markers', () => {
    const cities = Object.values(atlas.provinces).filter(p => p.board === 'europe');
    const land = atlas.land[0].rings;
    const peaks = atlas.mountains.flatMap(r => r.peaks);
    assert.ok(peaks.length > 150, 'the smaller relief still covers the board, including Carpathians and Atlas');
    for (const p of peaks) {
        assert.ok(p.h >= 13 && p.h <= 19);
        assert.ok(p.r >= 10 && p.r <= 13);
        assert.ok(inside(p, land));
        assert.ok(boundaryDistance(p, land) >= p.r - .2, `land footprint at ${p.x}, ${p.z}`);
        assert.ok(Math.min(...cities.map(city => Math.hypot(p.x - city.x, p.z - city.z))) >= p.r + 33.8,
            `city clearance at ${p.x}, ${p.z}`);
    }
});

test('reviewed anchors and one shared projection fix shifted western cities and the clipped eastern board', () => {
    const p = coords.projection;
    assert.deepEqual(atlas.projection.bounds, [p.west, p.east, p.south, p.north]);
    assert.equal(p.east, 58, 'Perm must not be compressed to longitude 52 to fit the frame');
    for (const [name, expected] of Object.entries({
        Wessex: [-3.2, 50.7], Lancashire: [-2.72, 53.76], Savoie: [5.92, 45.56],
        'Kyzyl-Yar': [32.62, 46.64], 'Yedi Shkul': [35.37, 46.85], Perm: [56.25, 58.01],
    })) {
        assert.deepEqual(coords.provinces[name], expected, name);
        const anchor = atlas.provinces[name];
        const x = p.left + (expected[0] - p.west) / (p.east - p.west) * (p.right - p.left);
        const z = p.bottom + (expected[1] - p.south) / (p.north - p.south) * (p.top - p.bottom);
        assert.ok(Math.hypot(anchor.x - x, anchor.z - z) < 32.2, `${name}: only a small coastal snap is permitted`);
    }
    // Board guide sites preserve these narrow regions without moving towns.
    for (const area of ['ARAGON', 'ROYAL HUNGARY', 'TRANSYLVANIA', 'KARAMAN', 'VOLOGDA']) assert.ok(coords.areaGuides[area]?.length, area);
});
