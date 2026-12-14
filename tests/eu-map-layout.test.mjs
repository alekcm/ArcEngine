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
        assert.ok(Math.abs(p.x) <= 3400 && Math.abs(p.z) <= 2052, p.name);
        const tile = atlas.provinces[p.name];
        assert.equal(p.x, tile.x); assert.equal(p.z, tile.z);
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
    const rebuilt = build().map;
    assert.deepEqual(JSON.parse(JSON.stringify(map.provinceByName)), JSON.parse(JSON.stringify(rebuilt.provinceByName)));
});

test('sea positions use the same projection and all remote seas belong to a displayed inset', () => {
    const { map, get } = build();
    const north = map.seaPositionOf('NORTH SEA'), projected = get('EUMap.project(4, 57)');
    assert.equal(north.x, projected.x); assert.equal(north.z, projected.z);
    assert.ok(north.z > 0, 'north is +Z in the north-up camera');
    for (const name of [...Object.keys(get('EUMap.SEA_COORDS')), ...Object.keys(get('EUMap.DISTANT_SEAS'))]) {
        const sea = map.seaPositionOf(name);
        assert.ok(sea && Number.isFinite(sea.x) && Number.isFinite(sea.z), name);
        assert.ok(Math.abs(sea.x) <= 3400 && Math.abs(sea.z) <= 2052, name);
    }
    assert.equal(map.seaPositionOf('not a sea'), null);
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
