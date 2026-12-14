// Real local Babylon primitives, without a GPU: atlas surfaces must follow the
// same front-face convention as a ground in their scene, not a guessed winding.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { loadScripts } from './browser-scripts.mjs';
const require = createRequire(import.meta.url);
const B = require('../libs/babylon.js');
const atlas = require('../js/eu/EUAtlasData.js');
const world = require('../js/eu/EUWorld3D.js');
const debug = loadScripts(['js/Debug3D.js'], { BABYLON: B }).get('Debug3D');
globalThis.BABYLON = B;

function scene() {
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    world.scene = scene;
    return { engine, scene, material: new B.StandardMaterial('paper', scene) };
}

test('every atlas surface and extruded coast has outward normals and Babylon winding', () => {
    const env = scene();
    try {
        const reference = B.MeshBuilder.CreateGround('reference', {}, env.scene);
        const check = mesh => {
            mesh.computeWorldMatrix(true);
            const winding = debug.windingAgainstNormals(mesh.getVerticesData(B.VertexBuffer.PositionKind),
                mesh.getVerticesData(B.VertexBuffer.NormalKind), mesh.getIndices());
            const verdict = debug.sideVerdict(winding.against, mesh.sideOrientation,
                mesh.getWorldMatrix().determinant() < 0, env.scene.useRightHandedSystem);
            assert.equal(verdict.verdict, 'ok', mesh.name);
        };
        check(reference);
        atlas.land.forEach((tile, i) => check(world._surface('relief:' + i, tile, 28, env.material, true)));
        atlas.coast.forEach((tile, i) => check(world._surface('shelf:' + i, tile, 3, env.material)));
        for (const [name, tile] of Object.entries(atlas.provinces)) {
            check(world._surface(name, tile, 32, env.material));
        }
    } finally { env.engine.dispose(); }
});

test('atlas input map pans with the left button and orbits with the right button', () => {
    const env = scene();
    try {
        const camera = new B.ArcRotateCamera('test', -Math.PI / 2, .52, 5100, B.Vector3.Zero(), env.scene);
        world._configureInputs(camera);
        const input = camera.movement.input;
        assert.equal(input.resolveInteraction('pointer', { button: 0 }).interaction, 'pan');
        assert.equal(input.resolveInteraction('pointer', { button: 2 }).interaction, 'rotate');
        assert.equal(input.resolveInteraction('wheel').interaction, 'zoom');
        assert.equal(input.resolveInteraction('pointer', { button: 0, modifiers: { ctrl: true } }).interaction, 'pan');
    } finally { env.engine.dispose(); }
});

test('engraved line transparency is enabled in its shader, not only in its color', () => {
    const env = scene();
    try {
        const line = world._lines('border', [[[0, 0], [1, 0], [1, 1]]], 32, '#ffffff', .15);
        assert.equal(line.alpha, .15);
        assert.equal(line.useVertexAlpha, true);
        assert.equal(line.material.needAlphaBlending(), true);
    } finally { env.engine.dispose(); }
});

function prepareMap() {
    const map = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js',
        'js/eu/EUPresentation.js', 'js/eu/EUMap.js']).get('EUMap').build();
    globalThis.EU_ATLAS = atlas;
    globalThis.EUPresentation = require('../js/eu/EUPresentation.js');
    world._map = map; world._materials = {}; world._tiles = {}; world._areaTiles = {}; world._cityRadii = {}; world._cityTemplates = {};
    world._ownerRows = new Map(); world._offLimits = new Set(); world._landTexture = null;
    world._selectRing = null; world._hoverRing = null; world._hoverName = null; world._hoverCb = null;
    world._selection = null; world._selectionArea = null; world._political = true;
    return map;
}

test('town medallions are separately pickable without moving anchors or overlapping close pairs', () => {
    const env = scene(), map = prepareMap();
    try {
        world._buildCities();
        assert.equal(Object.keys(world._tiles).length, 377);
        for (const p of map.provinces) {
            const pad = world._tiles[p.name];
            assert.equal(pad.isAnInstance, true);
            assert.equal(pad.metadata.kind, 'province'); assert.equal(pad.metadata.name, p.name);
            assert.equal(pad.position.x, p.x); assert.equal(pad.position.z, p.z);
            assert.equal(pad.isPickable, true);
            for (const other of map.provinces.filter(o => o !== p && o.board === p.board)) {
                assert.ok(world._cityRadii[p.name] + world._cityRadii[other.name] < Math.hypot(p.x - other.x, p.z - other.z), `${p.name}/${other.name}`);
            }
        }
        const surface = world._surface('area:SEINE', atlas.areaTiles.SEINE, 32, env.material);
        surface.metadata = { kind: 'area', name: 'SEINE' }; surface.isPickable = true;
        env.scene.meshes.forEach(m => m.computeWorldMatrix(true));
        const pick = point => env.scene.pickWithRay(new B.Ray(new B.Vector3(point.x, 200, point.z), new B.Vector3(0, -1, 0)), m => !!m.metadata?.kind);
        assert.equal(pick(map.provinceByName.Paris).pickedMesh.metadata.kind, 'province');
        assert.equal(pick(atlas.areaLabels.SEINE).pickedMesh.metadata.kind, 'area');
    } finally { env.engine.dispose(); }
});

test('selection and hover trace only Area borders; a selected town gets a small medallion, never a cell outline', () => {
    const env = scene(), map = prepareMap();
    try {
        world.select('Paris');
        assert.equal(world._selectionArea, 'SEINE'); assert.equal(world._selection, 'Paris');
        assert.equal(world._selectRing.name, 'selectedArea');
        const expected = atlas.areas.SEINE.flatMap(ring => [...ring, ring[0]].flatMap(p => [p[0], 35.5, p[1]]));
        const positions = world._selectRing.getVerticesData(B.VertexBuffer.PositionKind);
        assert.equal(positions.length, expected.length);
        positions.forEach((p, i) => assert.ok(Math.abs(p - expected[i]) < .001));
        assert.equal(world._selectRing.getChildMeshes().length, 1);
        world.selectArea('BURGUNDY');
        assert.equal(world._selection, null); assert.equal(world._selectRing.getChildMeshes().length, 0);
        world._hover({ kind: 'province', name: 'Paris' });
        assert.equal(world._hoverRing.name, 'hoverArea');
        assert.equal(env.scene.meshes.some(m => /provinceEngraving|selectedProvince|hoverProvince/.test(m.name)), false);
        world.select(null);
        assert.equal(world._selectRing, null);
        assert.equal(world._selectionArea, null);
        assert.ok(map.areaByName.SEINE.provinces.includes('Paris'));
    } finally { env.engine.dispose(); }
});

test('relief stays below the old mountains and uses only the generated border peaks', () => {
    const env = scene(); prepareMap();
    try {
        world._buildMountains();
        const mountain = env.scene.getMeshByName('borderMountains');
        mountain.computeWorldMatrix(true);
        assert.ok(mountain.getBoundingInfo().boundingBox.maximumWorld.y <= 51.01);
        assert.ok(mountain.getBoundingInfo().boundingBox.minimumWorld.y >= 31.99);
        assert.equal(mountain.isPickable, false);
        assert.equal(env.scene.getMeshByName('borderMountainTips').isPickable, false);
        assert.equal(env.scene.getMeshByName('mountainBorders').useVertexAlpha, true);
    } finally { env.engine.dispose(); }
});

test('a whole Area has one wash while its towns retain independent ownership in both map modes', () => {
    const env = scene(); prepareMap();
    try {
        world._buildCities();
        const area = world._surface('area:SEINE', atlas.areaTiles.SEINE, 32, new B.StandardMaterial('area', env.scene));
        area.metadata = { kind: 'area', name: 'SEINE' }; world._areaTiles.SEINE = area;
        world._ownerRows = new Map([['Paris', { owner: 'france' }], ['Artois', { owner: 'npr', npr: 'burgundy' }]]);
        world._refreshArea('SEINE');
        const political = area.material.diffuseColor.clone();
        assert.notEqual(world._tiles.Paris.material.name, world._tiles.Artois.material.name);
        world.setPolitical(false);
        assert.ok(!political.equals(area.material.diffuseColor));
        assert.equal(world._tiles.Paris.material.name, 'cityOwner:france');
        assert.equal(world._tiles.Artois.material.name, 'cityOwner:burgundy');
        const previous = world._tiles.Paris, unchanged = world._tiles.Champagne;
        world.setProvinceOwner('Paris', 'england');
        assert.ok(previous.isDisposed(), 'ownership change must remove the old instance');
        assert.equal(world._tiles.Paris.material.name, 'cityOwner:england');
        assert.equal(unchanged.material.name, 'cityOwner:france', 'shared source enamel must not recolour another town');
        assert.equal(world._tiles.Paris.metadata.name, 'Paris');
        const replaced = world._tiles.Paris; world.setProvinceOwner('Paris', 'england');
        assert.equal(world._tiles.Paris, replaced, 'unchanged owners do not churn instances on every view');
        world._offLimits.add('SEINE'); world._refreshArea('SEINE');
        assert.equal(area.metadata.offLimits, true);
    } finally { env.engine.dispose(); }
});

test('Area-only selection never toggles all city labels on alternating frames', () => {
    const original = { project: world.project, engine: world.engine, camera: world.camera };
    const changes = [];
    const label = (text, meta) => ({ x: 200, z: 200, y: 32,
        el: { textContent: text, style: {}, classList: { toggle: (name, force) => changes.push({ text, name, force }) } }, ...meta });
    try {
        world.engine = { getRenderWidth: () => 1600, getRenderHeight: () => 1000 };
        world.camera = { alpha: 0, beta: .52, radius: 2200, target: { x: 0, z: 0 } };
        world._labelRoot = { clientWidth: 1600, clientHeight: 1000 };
        world.project = () => ({ x: 600, y: 400, visible: true });
        world._labels = [label('Paris', { province: 'Paris', area: 'SEINE' }), label('SEINE', { area: 'SEINE', areaLabel: true })];
        world._tokens = []; world._moving = []; world._moveNames = new Set(); world._labelsOn = true;
        world._selection = null; world._selectionArea = 'SEINE';
        for (let i = 0; i < 3; i++) { world._lastPose = ''; world._updateLabels(); }
        assert.equal(changes.length, 6);
        assert.ok(changes.every(c => typeof c.force === 'boolean'));
        assert.ok(changes.filter(c => c.text === 'Paris').every(c => c.force === false));
        assert.ok(changes.filter(c => c.text === 'SEINE').every(c => c.force === true));
    } finally { Object.assign(world, original); }
});
