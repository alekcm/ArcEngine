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

test('reviewed anchors and one unified Miller projection span the full globe without insets', () => {
    const p = coords.projection;
    const millerY = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
    const ms = millerY(p.south), mn = millerY(p.north);
    assert.equal(p.id, 'miller');
    assert.deepEqual(atlas.projection.bounds, [p.west, p.east, p.south, p.north]);
    assert.deepEqual([p.west, p.east], [-180, 180], 'the atlas spans the full 360-degree globe');
    assert.equal(atlas.insets.length, 0, 'no separate inset boxes remain');
    assert.equal(atlas.land.length, 2, 'non-Antarctic continents plus Antarctica');
    assert.equal(atlas.territories.length, 35, 'all 35 uncolonised 1444 distant territories are anchored');
    assert.ok(atlas.seaBorders.length >= 40, 'sea and ocean dividing lines are exported');
    assert.equal(Object.keys(atlas.tradeNodes).length, 26, 'all 26 printed trade nodes are anchored');
    assert.equal(Object.keys(atlas.seaSlots).length, 28, 'all 28 slotted sea zones have trade protection clusters');
    for (const [name, expected] of Object.entries({
        Wessex: [-3.2, 50.7], Lancashire: [-2.72, 53.76], Savoie: [5.92, 45.56],
        'Kyzyl-Yar': [32.62, 46.64], 'Yedi Shkul': [35.37, 46.85], Perm: [56.25, 58.01],
    })) {
        assert.deepEqual(coords.provinces[name], expected, name);
        const anchor = atlas.provinces[name];
        const x = p.left + (expected[0] - p.west) / (p.east - p.west) * (p.right - p.left);
        const z = p.bottom + (millerY(expected[1]) - ms) / (mn - ms) * (p.top - p.bottom);
        assert.ok(Math.hypot(anchor.x - x, anchor.z - z) < 32.2, `${name}: only a small coastal snap is permitted`);
    }
    // Board guide sites preserve these narrow regions without moving towns.
    for (const area of ['ARAGON', 'ROYAL HUNGARY', 'TRANSYLVANIA', 'KARAMAN', 'VOLOGDA']) assert.ok(coords.areaGuides[area]?.length, area);
});

const insideImperial = p => Object.values(atlas.hre.areas).some(shape => inside(p, shape.rings));
test('imperial footprint matches every printed province flag, including all six divided Areas', () => {
    const snap = geography.years['1444'];
    const expected = Object.entries(snap.provinces).filter(([, p]) => p.hre).map(([name]) => name).sort();
    assert.equal(atlas.hre.year, 1444); assert.equal(atlas.hre.source, 'EU4/review/hre-boundary.md');
    assert.equal(expected.length, 70); assert.deepEqual([...atlas.hre.provinces].sort(), expected);
    const partials = {
        JUTLAND: ['Holstein'], 'FLANDERS & WALLONIA': ['Gent', 'Antwerpen', 'Liège', 'Namur', 'Luxembourg'],
        BURGUNDY: ['Franche-Comté', 'Savoie'], WIELKOPOLSKA: ['Silesia'], VENETIA: ['Krain'],
        'CENTRAL ITALY': ['Ferrara', 'Firenze', 'Pisa', 'Siena'],
    };
    assert.deepEqual(snap.areas.filter(a => a.hre === 'partial').map(a => a.name).sort(), Object.keys(partials).sort());
    assert.equal(snap.areas.filter(a => a.hre === 'inside').length, 13);
    for (const [name, meta] of Object.entries(snap.provinces)) {
        const p = atlas.provinces[name];
        assert.equal(inside(p, atlas.hre.rings), !!meta.hre, name);
        assert.equal(insideImperial(p), !!meta.hre, 'fill: ' + name);
    }
    for (const [area, cities] of Object.entries(partials)) {
        const all = snap.areas.find(a => a.name === area).provinces;
        assert.deepEqual(all.filter(n => inside(atlas.provinces[n], atlas.hre.areas[area].rings)).sort(), cities.sort());
    }
});

test('dissolved imperial outline has no internal city or Area edges; ribbons follow its inside/outside', () => {
    let tested = 0;
    for (const ring of atlas.hre.rings) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1) continue;
        const mid = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
        const normal = { x: (a[1] - b[1]) / len, z: (b[0] - a[0]) / len };
        const left = { x: mid.x + normal.x * .2, z: mid.z + normal.z * .2 };
        const right = { x: mid.x - normal.x * .2, z: mid.z - normal.z * .2 };
        assert.notEqual(insideImperial(left), insideImperial(right), `internal edge: ${a} / ${b}`);
        tested++;
    }
    assert.ok(tested > 100);
    for (const part of ['innerBorder', 'outerBorder']) {
        const mesh = atlas.hre[part];
        assert.ok(mesh.i.length > 0 && mesh.i.length % 3 === 0);
        assert.ok(mesh.i.every(n => Number.isInteger(n) && n >= 0 && n * 2 < mesh.v.length));
        let samples = 0;
        for (let i = 0; i < mesh.i.length; i += 3) {
            const abc = mesh.i.slice(i, i + 3).map(n => [mesh.v[2 * n], mesh.v[2 * n + 1]]);
            const mid = { x: abc.reduce((s, a) => s + a[0], 0) / 3, z: abc.reduce((s, a) => s + a[1], 0) / 3 };
            if (boundaryDistance(mid, atlas.hre.rings) < .2) continue; // export rounds to .1 world unit
            assert.equal(insideImperial(mid), part === 'innerBorder', `${part}: ${mid.x}, ${mid.z}`);
            samples++;
        }
        assert.ok(samples > 100);
    }
});

test('both map sides partition playable main landmasses without gaps or overlaps', () => {
    const land = atlas.land[0].rings; // Antarctica is decorative, not a playable area.
    // Remote islands without printed Areas deliberately remain unassigned.
    const playableMasses = [[70, 35], [-100, 40], [134, -25], [144, -5], [47, -19]]
        .map(([lon, lat]) => land.find(r => inside(project(lon, lat), [r])));
    assert.ok(playableMasses.every(Boolean), 'playable landmasses are present');
    const makeShapes = tiles => Object.entries(tiles).map(([key, t]) => {
        const points = t.rings.flat();
        return { key, rings: t.rings, minX: Math.min(...points.map(p => p[0])), maxX: Math.max(...points.map(p => p[0])),
            minZ: Math.min(...points.map(p => p[1])), maxZ: Math.max(...points.map(p => p[1])) };
    });
    const contains = (p, s) => p.x >= s.minX && p.x <= s.maxX && p.z >= s.minZ && p.z <= s.maxZ && inside(p, s.rings);
    for (const [year, side] of [['1444', atlas], ['1618', atlas.sides['1618']]]) {
        const european = makeShapes(Object.fromEntries(Object.entries(side.areaTiles).filter(([key]) =>
            !side.areaLabels[key]?.board || side.areaLabels[key].board === 'europe')));
        const distant = makeShapes(side.distantPieces);
        let checked = 0;
        for (let x = -12457; x < 12600; x += 337) for (let z = -7941; z < 8100; z += 337) {
            const p = { x, z };
            if (!inside(p, land) || !playableMasses.some(r => inside(p, [r])) || european.some(s => contains(p, s))) continue;
            const owners = distant.filter(s => contains(p, s));
            assert.equal(owners.length, 1, `${year}: unassigned or overlapping land at ${x}, ${z}: ${owners.map(s => s.key)}`);
            checked++;
        }
        assert.ok(checked > 200, `${year}: sampled distant continents`);
    }
});

function project(lon, lat) {
    const { bounds: [west, east, south, north], frame: [left, bottom, right, top] } = atlas.projection;
    const miller = deg => 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * deg * Math.PI / 180));
    return { x: left + (lon - west) / (east - west) * (right - left),
        z: bottom + (miller(lat) - miller(south)) / (miller(north) - miller(south)) * (top - bottom) };
}

test('Australia is split only among its own territories and Greenland remains unassigned', () => {
    const land = atlas.land[0].rings;
    const australia = land.find(r => inside(project(134, -25), [r]));
    const greenland = land.find(r => inside(project(-42, 72), [r]));
    assert.ok(australia && greenland);
    for (const [year, side] of [['1444', atlas], ['1618', atlas.sides['1618']]]) {
        const pieces = Object.entries(side.distantPieces);
        for (let lon = 112; lon <= 154; lon += 2) for (let lat = -44; lat <= -11; lat += 2) {
            const p = project(lon, lat);
            if (!inside(p, [australia])) continue;
            const owners = pieces.filter(([, tile]) => inside(p, tile.rings)).map(([key]) => key);
            assert.equal(owners.length, 1, `${year}: Australia ${lon}, ${lat}`);
            assert.ok(['WESTERN AUSTRALIA', 'SOUTHERN AUSTRALIA', 'EASTERN AUSTRALIA'].includes(owners[0]), `${year}: ${owners} on Australia`);
        }
        for (let lon = -60; lon <= -20; lon += 3) for (let lat = 60; lat <= 82; lat += 2) {
            const p = project(lon, lat);
            if (!inside(p, [greenland])) continue;
            assert.equal(pieces.some(([, tile]) => inside(p, tile.rings)), false, `${year}: Greenland ${lon}, ${lat}`);
        }
    }
});

test('remote islands are not claimed by the nearest distant territory across open ocean', () => {
    // Interior points on separate landmasses, previously captured by an
    // unrestricted world-wide Voronoi fill, covering all five theatres.
    const isolated = [
        ['western Arctic', 4430.7, 6756], ['eastern Arctic', 6786.7, 7304.3],
        ['Indian Ocean', 3887.3, -1936.5], ['South Atlantic', -400.5, -1543.8],
        ['North Atlantic', -1445.9, 5286.9], ['Canadian Arctic', -4910.6, 5681.6],
    ];
    for (const [year, side] of [['1444', atlas], ['1618', atlas.sides['1618']]]) {
        for (const [name, x, z] of isolated) {
            const p = { x, z };
            assert.ok(inside(p, atlas.land[0].rings), `${name} is land`);
            const owners = Object.entries(side.distantPieces).filter(([, tile]) => inside(p, tile.rings)).map(([key]) => key);
            assert.deepEqual(owners, [], `${year}: ${name} should not be part of ${owners}`);
        }
        for (const [name, lon, lat] of [['MADAGASCAR', 47, -19], ['PHILIPPINES', 121, 16], ['PHILIPPINES', 125, 8]]) {
            const p = project(lon, lat);
            assert.ok(inside(p, side.distantPieces[name].rings), `${year}: ${name} keeps its actual land`);
        }
    }
});
