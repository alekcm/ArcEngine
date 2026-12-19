import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { ROOT } from './browser-scripts.mjs';

function build() {
    const context = vm.createContext({ console });
    for (const file of ['EUData.js', 'EUGeography.js', 'EUAtlasData.js', 'EUCardArt.js', 'EUPresentation.js', 'EUMap.js']) {
        const full = path.join(ROOT, 'js/eu', file);
        vm.runInContext(readFileSync(full, 'utf8'), context, { filename: full });
    }
    return { map: vm.runInContext('EUMap.build()', context), atlas: vm.runInContext('EU_ATLAS', context),
        get: expression => vm.runInContext(expression, context) };
}

test('atlas has an explicit city anchor and pickable triangulated surface for every province', () => {
    const { map, atlas } = build();
    assert.equal(map.provinces.length, 377);
    assert.equal(Object.keys(atlas.provinces).length, map.provinces.length);
    for (const p of map.provinces) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), p.name);
        assert.ok(Math.abs(p.x) <= 12600 && Math.abs(p.z) <= 8100, p.name);
        const tile = atlas.provinces[p.name];
        // A port town may slide from its printed anchor to the water (EUMap._pullPortsToCoast);
        // every other town stands exactly on its printed anchor.
        if (p.printedX != null) {
            assert.ok(p.port && p.board === 'europe', p.name + ' only European ports move');
            assert.equal(p.printedX, tile.x); assert.equal(p.printedZ, tile.z);
            assert.ok(Math.hypot(p.x - tile.x, p.z - tile.z) <= 130, p.name + ' slides a short way');
        } else { assert.equal(p.x, tile.x); assert.equal(p.z, tile.z); }
        assert.ok(tile.v.length >= 6 && tile.i.length >= 3, p.name);
        assert.equal(tile.i.length % 3, 0, p.name);
        assert.ok(tile.i.every(index => Number.isInteger(index) && index >= 0 && index * 2 < tile.v.length), p.name);
        assert.ok(tile.v.every(Number.isFinite), p.name);
        assert.ok(tile.rings.length > 0, p.name);
    }
});

test('north-up geography uses actual city anchors, not random province scatter', () => {
    const { map } = build();
    const p = map.provinceByName;
    assert.ok(p.London.x < p.Paris.x && p.London.z > p.Paris.z);
    assert.ok(p.Madrid.x < p.Paris.x && p.Madrid.z < p.Paris.z);
    assert.ok(p.Stockholm.z > p.Wien.z && p.Moskva.x > p.Wien.x);
    assert.ok(p.Constantinople.x > p.Roma.x);
    assert.equal(p.Mexico.board, 'america');
    assert.equal(p.Beijing.board, 'asia');
    assert.equal(p.Delhi.board, 'india');
    assert.equal(p.Perm.board, 'europe');
    // Unified full-world projection: Americas west, Europe centered, Asia east (no inset boxes).
    assert.ok(p.Mexico.x < p.London.x && p.London.x < p.Delhi.x && p.Delhi.x < p.Beijing.x);
    assert.equal(map.atlas.insets.length, 0, 'distant regions are on the unified globe, not inset panels');
    assert.equal(map.atlas.land.length, 2, 'world continents plus Antarctica');
    const rebuilt = build().map;
    assert.deepEqual(JSON.parse(JSON.stringify(map.provinceByName)), JSON.parse(JSON.stringify(rebuilt.provinceByName)));
});

test('sea positions use the unified globe projection for all European and distant seas', () => {
    const { map, get } = build();
    const north = map.seaPositionOf('NORTH SEA'), projected = get('EUMap.project(4, 57)');
    assert.equal(north.x, projected.x); assert.equal(north.z, projected.z);
    assert.ok(north.z > 0, 'north is +Z in the north-up camera');
    for (const name of [...Object.keys(get('EUMap.SEA_COORDS')), ...Object.keys(get('EUMap.DISTANT_SEAS'))]) {
        const sea = map.seaPositionOf(name);
        assert.ok(sea && Number.isFinite(sea.x) && Number.isFinite(sea.z), name);
        assert.ok(Math.abs(sea.x) <= 12600 && Math.abs(sea.z) <= 8100, name);
    }
    assert.ok(map.seaPositionOf('EASTERN PACIFIC').x < map.seaPositionOf('NORTH SEA').x);
    assert.ok(map.seaPositionOf('SEA OF JAPAN').x > map.seaPositionOf('NORTH SEA').x);
    assert.equal(map.seaPositionOf('not a sea'), null);
    const map1618 = get('EUMap.build(1618)');
    assert.equal(map1618.atlas.land.length, 2, '1618 inherits shared physical globe land');
    assert.ok(map1618.atlas.seaBorders.length > 0, '1618 inherits shared sea boundaries');
});

test('atlas geometry never supplies rules adjacency or invents an army in the lobby', () => {
    const { map, get } = build();
    const edges = get('EUGeography.book().edges');
    for (const p of map.provinces) {
        const adjacentAreas = new Set();
        for (const e of edges) {
            if (e.from === p.area) adjacentAreas.add(e.to);
            if (e.to === p.area) adjacentAreas.add(e.from);
        }
        const expected = map.provinces.filter(other => other.name !== p.name &&
            (other.area === p.area || adjacentAreas.has(other.area))).map(other => other.name).sort();
        assert.deepEqual([...map.neighborsOf(p.name)].sort(), [...expected], p.name);
    }
    assert.equal(map.tokens.length, 0, 'game pieces only appear in authoritative snapshots');
    assert.equal(map.ownerOf.Praha, 'bohemia', 'NPR ownership is included in the setup preview');
    for (const [area, point] of Object.entries(map.areaPositionByName)) {
        assert.ok(map.provinces.some(p => p.area === area && p.x === point.x && p.z === point.z), area);
    }
});
