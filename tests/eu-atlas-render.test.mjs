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
        for (const [name, tile] of Object.entries(atlas.hre.areas)) check(world._surface('HRE:' + name, tile, 32.5, env.material));
        for (const part of ['innerBorder', 'outerBorder']) check(world._surface('HRE:' + part, atlas.hre[part], 34.1, env.material));
        for (const [name, tile] of Object.entries(atlas.provinces)) {
            check(world._surface(name, tile, 32, env.material));
        }
        // The claim shield's solid body: top cap up, side walls outward, wound
        // like CreateGround so the top is a front face seen from above.
        const shield = world._shieldBody('shieldBody', 33, 4);
        check(shield);
        const sp = shield.getVerticesData(B.VertexBuffer.PositionKind), sn = shield.getVerticesData(B.VertexBuffer.NormalKind), si = shield.getIndices();
        const ref = reference.getIndices(), rp = reference.getVerticesData(B.VertexBuffer.PositionKind);
        const cross = (p, i) => {
            const P = k => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], A = P(i[0]), Bv = P(i[1]), C = P(i[2]);
            const ab = [Bv[0] - A[0], Bv[1] - A[1], Bv[2] - A[2]], ac = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
            return [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
        };
        const groundSign = Math.sign(cross(rp, ref.slice(0, 3))[1]);
        assert.equal(Math.sign(cross(sp, si.slice(0, 3))[1]), groundSign, 'shield top is wound like a ground plane');
        assert.equal(sn[1], 1, 'top cap normal points up');
        for (let t = 0; t < si.length; t += 3) {
            const c = cross(sp, si.slice(t, t + 3)), a = si[t];
            assert.ok(Math.sign(c[0] * sn[a * 3] + c[1] * sn[a * 3 + 1] + c[2] * sn[a * 3 + 2]) === groundSign, 'every shield face is wound to its normal');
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
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js',
        'js/eu/EUPresentation.js', 'js/eu/EUMap.js']);
    const map = env.get('EUMap').build();
    globalThis.EU_ATLAS = atlas;
    globalThis.EU_DATA = env.get('EU_DATA');
    globalThis.EUGeography = env.get('EUGeography');
    globalThis.EUPresentation = require('../js/eu/EUPresentation.js');
    globalThis.EUMap = env.get('EUMap');
    world._atlas = map.atlas;
    world._map = map; world._materials = {}; world._tiles = {}; world._areaTiles = {}; world._cityRadii = {}; world._cityTemplates = {};
    world._distantOverviewCities = {}; world._distantPieces = {}; world._areaInfluence = new Map(); world._areaClaims = new Map(); world._influenceKey = ''; world._schematic = false;
    world._ownerRows = new Map(); world._offLimits = new Set(); world._landTexture = null;
    world._selectRing = null; world._hoverRing = null; world._hoverName = null; world._hoverCb = null;
    world._selection = null; world._selectionArea = null; world._political = true; world._layer = 'political';
    world._view = null; world._hreRoot = null; world._hreFills = {};
    world._labelRoot = { classList: { toggle() {} } }; world._labels = []; world._tokens = []; world._moving = [];
    world._occupationMarks = new Map(); world._moveNames = new Set(); world._moveMarks = [];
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
        // A harbour is a token set into the rim of its town's disc: centred
        // inside the disc, jutting past it, never a free-standing marker.
        const ports = map.provinces.filter(p => globalThis.EUGeography.port(p.name, map.year));
        assert.ok(ports.length > 50);
        for (const p of ports) {
            const token = world._portTokens[p.name];
            assert.ok(token, 'port token for ' + p.name);
            const r = world._cityRadii[p.name], dist = Math.hypot(token.position.x - p.x, token.position.z - p.z);
            assert.ok(dist > r * .5 && dist + r * .46 > r && dist < r, `${p.name}: ${dist} vs ${r}`);
            assert.equal(token.metadata.kind, 'province'); assert.equal(token.metadata.name, p.name);
        }
        assert.equal(world._portTokens.Paris, undefined);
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

test('distant areas and towns have no selection or hover outline', () => {
    const env = scene(), map = prepareMap();
    try {
        world._colonial = new Set(Object.keys(atlas.areaLabels).filter(k => atlas.areaLabels[k].board && atlas.areaLabels[k].board !== 'europe'));
        const area = 'QUITO';
        world._hover({ kind: 'area', name: area });
        assert.equal(world._hoverRing, null);
        world.selectArea(area);
        assert.equal(world._selectRing, null);
        assert.equal(world._selectionArea, area);
        const city = map.areaByName[area].provinces[0];
        world.selectArea(area, city);
        assert.equal(world._selectRing, null);
        assert.equal(world._selection, city);
        world._hover({ kind: 'province', name: city });
        assert.equal(world._hoverRing, null);
        world._hover({ kind: 'token', token: { type: 'army', realm: 'x', area } });
        assert.equal(world._hoverRing, null);
        world.selectArea('CALIFORNIA');
        assert.equal(world._selectRing, null, 'distant territories also have no selection outline');
    } finally { env.engine.dispose(); }
});

test('each Europe-to-distant connection gets its own road starting inside the correct European area', () => {
    const env = scene(); prepareMap();
    const oldTube = world._tube;
    try {
        world._colonial = new Set(Object.keys(atlas.areaLabels).filter(k => atlas.areaLabels[k].board && atlas.areaLabels[k].board !== 'europe'));
        const distant = new Set([...world._colonial, ...atlas.territories.map(t => t.name)]);
        const roads = [];
        world._tube = (name, path) => { roads.push(path); return null; };
        world._buildColonialRoads();
        const cross = globalThis.EUGeography.book().edges.filter(e => distant.has(e.from) !== distant.has(e.to));
        assert.equal(cross.length, 12);
        const ends = {};
        for (const edge of cross) {
            const remote = distant.has(edge.from) ? edge.from : edge.to;
            const europe = remote === edge.from ? edge.to : edge.from;
            const target = world._distantPosition(remote);
            const point = world._borderPoint(europe, target);
            assert.ok(point, `${europe} to ${remote} has an endpoint`);
            assert.ok(world._insideArea(europe, point.x, point.z, 2), `${europe} road starts inside its area`);
            assert.ok(roads.some(path => path.some(p => Math.hypot(p[0] - point.x, p[1] - point.z) < .01)
                && path.some(p => Math.hypot(p[0] - target.x, p[1] - target.z) < .01)), `${europe} to ${remote} is drawn`);
            // No European Area unrelated to this edge should be crossed en route.
            for (let i = 1; i < 100; i++) {
                const f = i / 100, x = point.x + (target.x - point.x) * f, z = point.z + (target.z - point.z) * f;
                for (const other of Object.keys(atlas.areas)) {
                    if (other !== europe && !distant.has(other))
                        assert.ok(!world._insideArea(other, x, z), `${europe} to ${remote} crosses ${other}`);
                }
            }
            ends[europe + '|' + remote] = point;
        }
        assert.ok(Math.hypot(ends['KAZAN|VOLGA'].x - ends['SARATOV|VOLGA'].x,
            ends['KAZAN|VOLGA'].z - ends['SARATOV|VOLGA'].z) > 30, 'Volga has two clearly separate approaches');
    } finally { world._tube = oldTube; env.engine.dispose(); }
});

test('mountain ranges are thick line graphics, not physical miniatures', () => {
    const env = scene(); prepareMap();
    try {
        world._buildMountains();
        const ridge = env.scene.getMeshByName('borderMountains');
        assert.ok(ridge, 'the ridges are merged into one thick line');
        ridge.computeWorldMatrix(true);
        const box = ridge.getBoundingInfo().boundingBox;
        assert.ok(box.minimumWorld.y >= 31.8 && box.maximumWorld.y <= 36.5, 'the line sits on the ground, not above it');
        assert.equal(ridge.isPickable, false);
        assert.equal(env.scene.getMeshByName('borderMountainTips'), null, 'no miniature tips remain');
        assert.equal(env.scene.getMeshByName('mountainBorders').useVertexAlpha, true, 'a dashed hairline keeps the ridge readable');
        assert.ok(env.scene.getMeshByName('mountainHairline:0'), 'the dashed treatment is drawn too');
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
        assert.ok(political.equals(area.material.diffuseColor), 'relief is not a separate display mode');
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

function areaSurfaces(names) {
    for (const area of names) {
        const mesh = world._surface('area:' + area, atlas.areaTiles[area], 32, world._mat('area:' + area, '#a3a58c'));
        mesh.isPickable = true; mesh.metadata = { kind: 'area', name: area }; world._areaTiles[area] = mesh;
    }
}
function snapshot(extra = {}) {
    return { phase: 'play', sieges: { provinces: [], armies: [] }, mats: {}, religion: { faiths: {} }, hre: { left: {} }, ...extra };
}
function hex(mesh) { return mesh.material.diffuseColor.toHexString().toLowerCase(); }

test('religion surfaces repaint from snapshots, including all six faiths and explicit null, without touching towns', () => {
    const env = scene(), map = prepareMap(), P = globalThis.EUPresentation;
    try {
        areaSurfaces(['SEINE', 'BOHEMIA', 'MACEDONIA & THRACE']); world._buildCities();
        const town = world._tiles.Paris;
        world.applyView(snapshot());
        const political = hex(world._areaTiles.SEINE);
        world.select('Paris'); const selected = world._selectRing;
        assert.equal(world.setLayer('religion'), true);
        assert.equal(hex(world._areaTiles.SEINE), P.religions.catholic.color);
        assert.equal(hex(world._areaTiles.BOHEMIA), P.religions.diverse.color);
        assert.equal(hex(world._areaTiles['MACEDONIA & THRACE']), P.religions.orthodox.color);
        for (const faith of [...Object.keys(P.religions).filter(k => k !== 'unknown'), null]) {
            const view = snapshot({ religion: { faiths: { SEINE: faith } } });
            const before = JSON.stringify(view);
            world.applyView(view);
            assert.equal(hex(world._areaTiles.SEINE), P.religion(faith).color);
            assert.equal(world._layer, 'religion');
            assert.equal(world._tiles.Paris, town); assert.equal(town.isPickable, true);
            assert.equal(world._selectRing, selected); assert.equal(world._selection, 'Paris');
            assert.equal(JSON.stringify(view), before, 'rendering is read-only');
        }
        assert.equal(map.areaByName.SEINE.religion, 'catholic');
        world.setLayer('political'); assert.equal(hex(world._areaTiles.SEINE), political);
        world.setLayer('political'); assert.equal(hex(world._areaTiles.SEINE), political);
        assert.equal(world.setLayer('invented'), false); assert.equal(world._layer, 'political');
    } finally { env.engine.dispose(); }
});

test('imperial fills cover just printed provinces in partial Areas and never steal city or Area picks', () => {
    const env = scene(), map = prepareMap();
    try {
        areaSurfaces(Object.keys(atlas.hre.areas)); world._buildHreLayer(); world._buildCities();
        const root = world._hreRoot;
        assert.equal(root.isEnabled(), false);
        assert.equal(Object.keys(world._hreFills).length, 19);
        world.setLayer('hre'); assert.equal(root.isEnabled(), true);
        assert.equal(root.getChildMeshes().length, 21, '19 fills and two dissolved border ribbons, never 70 city outlines');
        assert.ok(root.getChildMeshes().every(m => !m.isPickable && !m.metadata?.kind));
        env.scene.meshes.forEach(m => m.computeWorldMatrix(true));
        const ray = p => new B.Ray(new B.Vector3(p.x, 200, p.z), new B.Vector3(0, -1, 0));
        for (const p of map.provinces.filter(p => atlas.hre.areas[p.area])) {
            const hit = env.scene.pickWithRay(ray(p), mesh => mesh === world._hreFills[p.area]);
            assert.equal(hit.hit, p.hre, p.name);
        }
        assert.equal(env.scene.pickWithRay(ray(map.provinceByName.Holstein), m => !!m.metadata?.kind).pickedMesh.metadata.kind, 'province');
        const at = atlas.areaLabels.BURGUNDY;
        assert.equal(env.scene.pickWithRay(ray(at), m => !!m.metadata?.kind).pickedMesh.metadata.kind, 'area');
        world.setLayer('religion'); assert.equal(root.isEnabled(), false);
        world.setLayer('political'); assert.equal(root.isEnabled(), false);
        world.setLayer('political'); assert.equal(root.isEnabled(), false);
    } finally { env.engine.dispose(); }
});

test('Not HRE tokens update land colour, never the printed boundary or ownership; closed Areas stay dimmed', () => {
    const env = scene(); prepareMap(); const P = globalThis.EUPresentation;
    try {
        areaSurfaces(['BOHEMIA', 'BURGUNDY', 'SEINE']); world._buildHreLayer(); world._buildCities();
        world.setLayer('hre'); world.select('Praha');
        const border = env.scene.getMeshByName('imperial:innerBorder'), vertices = Array.from(border.getVerticesData(B.VertexBuffer.PositionKind));
        const town = world._tiles.Praha, selected = world._selectRing, count = env.scene.meshes.length;
        assert.equal(hex(world._hreFills.BOHEMIA), P.empireColors.elector);
        world.applyView(snapshot({ hre: { left: { BOHEMIA: true } } }));
        assert.equal(hex(world._hreFills.BOHEMIA), P.empireColors.left);
        assert.equal(hex(world._hreFills.BURGUNDY), P.empireColors.inside);
        assert.equal(world._layer, 'hre'); assert.equal(world._tiles.Praha, town); assert.equal(world._selectRing, selected);
        assert.equal(env.scene.getMeshByName('imperial:innerBorder'), border);
        assert.deepEqual(Array.from(border.getVerticesData(B.VertexBuffer.PositionKind)), vertices);
        assert.equal(env.scene.meshes.length, count, 'mode/snapshot changes do not rebuild geometry');
        world.applyView(snapshot()); assert.equal(hex(world._hreFills.BOHEMIA), P.empireColors.elector);
        world.applyView(snapshot({ scenarioLobby: { offLimitsAreas: ['BOHEMIA', 'SEINE'] } }));
        for (const mode of ['hre', 'religion', 'political']) {
            world.setLayer(mode);
            assert.equal(hex(world._areaTiles.BOHEMIA), P.empireColors.closed);
            assert.equal(hex(world._areaTiles.SEINE), P.empireColors.closed);
        }
        world.setLayer('hre'); assert.equal(hex(world._hreFills.BOHEMIA), P.empireColors.closed);
        world.applyView(snapshot()); assert.equal(hex(world._hreFills.BOHEMIA), P.empireColors.elector);
    } finally { env.engine.dispose(); }
});

test('thematic hover reports current Area faith and printed imperial position independently of ownership', () => {
    const env = scene(); prepareMap(); const hovers = [];
    try {
        world.onHover(info => hovers.push(info));
        world.applyView(snapshot({ religion: { faiths: { BURGUNDY: null } }, hre: { left: { BURGUNDY: true } } }));
        world.setLayer('religion'); world._hover({ kind: 'province', name: 'Franche-Comté' });
        assert.equal(hovers.at(-1).religion, null); assert.equal(hovers.at(-1).layer, 'religion');
        world.setLayer('hre'); world._hover({ kind: 'area', name: 'BURGUNDY' });
        assert.equal(hovers.at(-1).hre, 'partial'); assert.equal(hovers.at(-1).hreLeft, true);
        world._hover({ kind: 'province', name: 'Bourgogne' });
        assert.equal(hovers.at(-1).hre, false); assert.equal(hovers.at(-1).hreLeft, true);
        world._hover({ kind: 'province', name: 'Franche-Comté' });
        assert.equal(hovers.at(-1).hre, true);
    } finally { env.engine.dispose(); }
});

test('the world view drops city miniatures and keeps Areas and armies', () => {
    const env = scene(), map = prepareMap();
    try {
        const camera = new B.ArcRotateCamera('worldTest', -Math.PI / 2, .52, 5100, B.Vector3.Zero(), env.scene);
        world.camera = camera;
        world._homeView = { alpha: camera.alpha, beta: camera.beta, radius: camera.radius, target: camera.target.clone() };
        world._buildCities();
        world._buildDistantOverviewCities();
        assert.equal(Object.keys(world._tiles).length, 377);
        for (const city of map.provinces.filter(p => p.board && p.board !== 'europe')) {
            const printed = globalThis.EUGeography.port(city.name, map.year);
            const marker = world._distantOverviewCities[city.name];
            assert.ok(marker, city.name + ' has an overview marker');
            assert.equal(marker.buildings.length, city.capital ? 3 : 2, city.name + ' has enlarged 3D buildings');
            assert.ok(marker.buildings.every(mesh => mesh.parent === marker.root && mesh.metadata.name === city.name));
            assert.equal(!!marker.port, !!printed, city.name + ' harbour matches the printed port table');
        }
        const remote = world._distantOverviewCities.Mexico;
        const inland = world._distantOverviewCities.Samarkand;
        assert.ok(remote && remote.port && inland && !inland.port, 'ports have an anchor marker, inland towns do not');
        assert.ok(remote.radius >= world._cityRadii.Mexico * 5, 'overview cities are several times larger');
        assert.deepEqual(remote.port.metadata, { kind: 'province', name: 'Mexico' });
        assert.equal(remote.root.isEnabled(), false, 'overview marker is hidden close up');
        assert.ok(Object.values(world._tiles).every(mesh => mesh.isEnabled()));
        world.setWorldMode(true);
        assert.equal(world._worldMode, true);
        assert.equal(world._schematic, true);
        assert.ok(Object.values(world._tiles).every(mesh => !mesh.isEnabled()), 'individual cities drop out');
        assert.ok(world._cityParts.every(mesh => !mesh.isEnabled()), 'towers and roofs drop out too');
        assert.ok(remote.root.isEnabled() && remote.port.isEnabled(), 'large city and port remain visible on the world view');
        world.setProvinceOwner('Mexico', 'france');
        assert.equal(remote.face.material.diffuseColor.toHexString().toLowerCase(), globalThis.EUPresentation.color('france').toLowerCase(), 'owner colours update');
        assert.equal(world._tiles.Mexico.isEnabled(), false, 'a changed owner does not restore the small city on overview');
        world._offLimits.add(map.provinceByName.Mexico.area); world._refreshClosedLand();
        assert.equal(remote.face.material.diffuseColor.toHexString().toLowerCase(), '#69756a', 'closed city is muted');
        world._offLimits.clear();
        world.setWorldMode(false);
        assert.equal(world._schematic, false);
        assert.ok(Object.values(world._tiles).every(mesh => mesh.isEnabled()), 'zooming back restores them');
        assert.equal(remote.root.isEnabled(), false, 'zoom-in removes the large marker');
        assert.ok(world._cityParts.every(mesh => mesh.isEnabled()));
        world._focusTween = null;
        camera.radius = 5500;
        world.update(1);
        assert.equal(world._schematic, true, 'overview appears before the former 6000 threshold');
        assert.ok(remote.buildings.every(mesh => mesh.isEnabled()), 'enlarged 3D town is visible');
        camera.radius = 5300;
        world.update(1);
        assert.equal(world._schematic, false, 'close-up view still uses normal town models');
        assert.ok(remote.buildings.every(mesh => !mesh.isEnabled()));
    } finally { env.engine.dispose(); }
});

test('all printed distant territory ports have visible map markers, including vacant territories', () => {
    const env = scene(); const map = prepareMap();
    try {
        world._colonialMarkers = new Map();
        world._colonial = new Set(Object.keys(atlas.areaLabels).filter(k => atlas.areaLabels[k].board && atlas.areaLabels[k].board !== 'europe'));
        world._buildColonialMarkers();
        for (const territory of atlas.territories) {
            const port = globalThis.EUGeography.port(territory.name, map.year);
            const marker = world._colonialMarkers.get('territory:' + territory.name);
            assert.equal(!!marker.port, !!(port && port.seas.length), territory.name);
            if (marker.port) {
                assert.deepEqual(marker.port.metadata, { kind: 'area', name: territory.name });
                assert.ok(marker.port.isPickable);
            }
        }
        assert.ok(world._colonialMarkers.get('territory:ANGOLA').port, 'coastal Angola has a port');
        assert.equal(world._colonialMarkers.get('territory:AMAZONAS').port, null, 'inland Amazonas has no port');
        assert.match(world._territoryLabelHtml({ port: true, territory: 1 }, 'Angola'), /territory-port/);
        assert.doesNotMatch(world._territoryLabelHtml({ port: false, territory: 1 }, 'Amazonas'), /territory-port/);
        const anchor = world._colonialMarkers.get('territory:ANGOLA').port;
        world._schematic = true; world._scaleTerritoryPort(world._colonialMarkers.get('territory:ANGOLA'));
        assert.equal(anchor.scaling.x, 2);
        world._schematic = false; world._scaleTerritoryPort(world._colonialMarkers.get('territory:ANGOLA'));
        assert.equal(anchor.scaling.x, 1);
        assert.ok(world._navalPointOf('port:ANGOLA'), 'ships in colony ports have a map position');
        assert.equal(world._armyMapPoint('ANGOLA', 'portugal').province, null, 'armies can be drawn in territories without a printed city');
        assert.equal(world._armyMapPoint('NOT AN AREA', 'portugal'), null);
        const later = globalThis.EUMap.build(1618);
        world._map = later; world._atlas = later.atlas; world._colonialMarkers = new Map();
        world._buildColonialMarkers();
        for (const territory of later.atlas.territories) {
            const printed = globalThis.EUGeography.port(territory.name, 1618);
            assert.equal(!!world._colonialMarkers.get('territory:' + territory.name).port,
                !!(printed && printed.seas.length), `1618 ${territory.name}`);
        }

    } finally { env.engine.dispose(); }
});

test('only distant armies and fleets grow on the world overview and update when they move', () => {
    const env = scene(); prepareMap();
    try {
        world._colonial = new Set(Object.keys(atlas.areaLabels).filter(k => atlas.areaLabels[k].board && atlas.areaLabels[k].board !== 'europe'));
        const cases = [
            [{ type: 'army', area: 'ANGOLA' }, true],
            [{ type: 'army', area: 'MEXICO', province: 'Mexico' }, true],
            [{ type: 'navy', area: 'EAST INDIES' }, true],
            [{ type: 'navy', area: 'port:Mexico', province: 'Mexico' }, true],
            [{ type: 'army', area: 'SEINE', province: 'Paris' }, false],
            [{ type: 'navy', area: 'NORTH SEA' }, false],
        ];
        for (const [meta, distant] of cases) {
            const rec = { meta, root: new B.TransformNode('testUnit', env.scene) };
            assert.equal(world._isDistantUnit(meta), distant, meta.area);
            world._schematic = false; world._scaleUnitForOverview(rec);
            assert.equal(rec.root.scaling.x, 1, 'close-up size is unchanged');
            world._schematic = true; world._scaleUnitForOverview(rec);
            assert.equal(rec.root.scaling.x, distant ? 3 : 1, meta.area);
            rec.meta = { type: 'army', area: 'SEINE', province: 'Paris' };
            world._scaleUnitForOverview(rec);
            assert.equal(rec.root.scaling.x, 1, 'a unit moving back to Europe shrinks again');
            rec.root.dispose();
        }
    } finally { env.engine.dispose(); }
});

test('the trade layer marks land and sea nodes and toggles with its mode', () => {
    const env = scene(), map = prepareMap();
    try {
        world._buildTradeLayer();
        const names = env.scene.meshes.map(mesh => mesh.name).filter(Boolean);
        assert.ok(world._tradeRoot, 'the layer has a root node');
        assert.equal(world._tradeRoot.isEnabled(), false, 'nodes stay hidden outside the trade mode');
        assert.ok(names.some(name => name.startsWith('trade:')), 'land and sea nodes are marked');
        assert.ok(names.includes('trade:lubeck'), 'a secondary sea node keeps its zone marker');
        assert.ok(names.includes('trade:novgorod'), 'a secondary land node keeps its Area label');
        const ids = new Set();
        for (const card of (globalThis.EU_DATA.trade.cards || [])) for (const entry of card.nodes || [])
            for (const node of [entry, entry.secondary].filter(Boolean)) if (node.id) ids.add(node.id);
        assert.equal(names.filter(name => name.startsWith('trade:')).length, ids.size,
            'every printed trade node is marked, even when its first face prints no provinces');
        const guards = env.scene.meshes.filter(m => m.name && m.name.startsWith('tradeGuard:'));
        assert.ok(guards.length >= 28, 'all slotted sea zones have guard enclosures');
        assert.ok(guards.every(m => m.parent === world._tradeRoot), 'guard enclosures toggle with the trade root');
        assert.ok(!names.some(name => name.startsWith('tradeLink:')), 'no lines lead from a node to its sea zones');
        // Maritime nodes stand where the board prints them (the strait or cape
        // where their zones meet), e.g. Sevilla's medallion off Gibraltar.
        const sev = world._tradeNodes.get('sevilla');
        assert.equal(sev.x, atlas.tradeNodes.sevilla.x); assert.equal(sev.z, atlas.tradeNodes.sevilla.z);
        assert.equal(world._onLand(sev.x, sev.z), false);
        assert.ok(names.some(name => name.startsWith('tradeSlot:')), 'individual protection ship slots are drawn');

        // Merchants from all seated realms (ready vs used) and protection ships render cleanly.
        world._view = {
            seats: [{ seat: 0, realm: 'france', you: true }, { seat: 1, realm: 'ottomans' }],
            protection: { 'NORTH SEA': { '0': 2, '1': 1 }, 'ENGLISH CHANNEL': { '0': 2, '1': 1 } },
            trade: {
                allMerchants: [
                    { id: 'm1', seat: 0, realm: 'france', node: 'Champ.', nodeId: 'champagne', used: false, mine: true },
                    { id: 'm2', seat: 1, realm: 'ottomans', node: 'Alexandria', nodeId: 'alexandria', used: true, mine: false },
                ],
                pirates: { sevilla: 2 },
                expanded: ['champagne'],
            },
        };
        world._refreshTradeTokens();
        const readyPawn = env.scene.transformNodes.find(n => n.name === 'tradeMerchant:m1');
        const usedPawn = env.scene.transformNodes.find(n => n.name === 'tradeMerchant:m2');
        assert.ok(readyPawn && usedPawn, 'merchants for every seated realm are rendered');
        assert.equal(readyPawn.rotation.z, 0, 'ready merchant stands upright');
        assert.ok(usedPawn.rotation.z > 0.5, 'used merchant is laid on its side');
        assert.equal(env.scene.transformNodes.filter(n => n.name.startsWith('tradeShip:NORTH SEA:')).length, 2,
            'North Sea has 2 printed protection slots, capping rendered light ships');
        assert.equal(env.scene.transformNodes.filter(n => n.name.startsWith('tradeShip:ENGLISH CHANNEL:')).length, 3,
            'English Channel fills all 3 printed protection slots with light ships');
        assert.ok(env.scene.transformNodes.some(n => n.name === 'tradePirate:sevilla:0'), 'pirates render on raided nodes');
        assert.equal(world._tradeNodes.get('champagne').expandedRing.isEnabled(), false, 'expanded ring stays hidden outside trade mode');

        assert.equal(world.setLayer('trade'), true);
        assert.equal(world._tradeRoot.isEnabled(), true);
        assert.equal(world._tradeNodes.get('champagne').expandedRing.isEnabled(), true, 'expanded node glows gold in trade mode');
        assert.equal(world._tradeNodes.get('sevilla').expandedRing.isEnabled(), false, 'non-expanded node stays unlit');
        world.setLayer('political');
        assert.equal(world._tradeRoot.isEnabled(), false);
    } finally { env.engine.dispose(); }
});

test('sea boundaries keep only paid cross-edge passage markers', () => {
    const env = scene(), map = prepareMap(), originalLabel = world._label, labels = [];
    world._label = (text, x, z, cls, extra) => { const rec = { text, x, z, cls, ...extra, el: null }; labels.push(rec); return rec; };
    try {
        world._buildSeaBoundaries();
        const names = env.scene.meshes.map(m => m.name).filter(Boolean);
        assert.ok(names.includes('seaBoundaries'), 'sea dividing lines exist');
        assert.ok(names.some(n => n.startsWith('islandBorders:')), 'island area dashed rings exist');
        // A branch with a loose end in open water divides nothing and is not drawn:
        // the stub west of Gibraltar, the one out of the Bosporus, the one west of the Cape.
        const drawn = world._dividingSeaBorders();
        assert.ok(drawn.length < atlas.seaBorders.length && drawn.length > atlas.seaBorders.length - 10);
        const stub = (x, z) => atlas.seaBorders.find(b => Math.hypot(b.pts[0][0] - x, b.pts[0][1] - z) < 2);
        for (const [x, z] of [[-532, 2425.2], [420, -2759.3]]) assert.ok(stub(x, z) && !drawn.includes(stub(x, z)));
        assert.ok(drawn.some(b => b.pair.join('|') === 'EASTERN ATLANTIC|CENTRAL ATLANTIC'), 'the real dividers stay');

        for (const letter of ['A','B','C','D','E','F']) assert.ok(!names.some(n => n.startsWith('seaLink:' + letter + ':')), letter + ' has no added marker');
        for (const letter of ['G','H','I']) assert.equal(names.filter(n => n.startsWith('seaLink:' + letter + ':')).length, 2, letter + ' keeps both paid map-edge markers');
        assert.equal(labels.length, 6);
        assert.ok(labels.every(l => l.extra === 1 && ['G','H','I'].includes(l.letter)));
        assert.ok(labels.every(l => l.text.includes('+1')));
    } finally { world._label = originalLabel; env.engine.dispose(); }
});

test('overseas Areas are land without subdivision borders', () => {
    const env = scene(), map = prepareMap();
    const saved = globalThis.OffscreenCanvas;
    globalThis.OffscreenCanvas = class {
        constructor(w, h) { this.width = w; this.height = h; }
        getContext() {
            return { fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
                fillRect() {}, strokeRect() {}, stroke() {}, fill() {}, beginPath() {}, arc() {},
                moveTo() {}, lineTo() {}, closePath() {},
                createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
                getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }; },
                putImageData() {} };
        }
    };
    try {
        world.buildMap(map);
        const names = env.scene.meshes.map(mesh => mesh.name).filter(Boolean);
        assert.ok(names.includes('landRelief0') && names.includes('landRelief1'), 'continents and Antarctica are built');
        assert.ok(!names.some(name => name.startsWith('inset:')), 'no inset panel frames are drawn');
        assert.ok(!names.includes('area:MEXICO') && !names.includes('area:BEIJING'), 'distant Areas are not drawn as disc tiles');
        assert.ok(names.includes('area:SEINE'), 'European Areas keep their outlined tiles');
        assert.ok(!names.includes('pieceBorders') && names.some(n => n.startsWith('pieceBorder:')), 'each distant piece carries its own outline');
        assert.ok(names.some(name => name.startsWith('territory:')), 'empty distant territories have disc markers');
        assert.ok(names.includes('colonialRoads') || names.some(name => name.startsWith('road:')),
            'overseas Areas are linked by roads');
    } finally {
        if (saved === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = saved;
        env.engine.dispose();
    }
});

test('out-of-play water is tinted by zone and distant land is painted in pieces, never as discs', () => {
    const env = scene(), map = prepareMap();
    const saved = globalThis.OffscreenCanvas;
    const calls = { put: 0, fill: 0, clip: 0 };
    const ctx = { fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
        fillRect() {}, clearRect() {}, stroke() {}, fill() { calls.fill++; }, clip() { calls.clip++; }, beginPath() {}, arc() {},
        moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, drawImage() { calls.draw = (calls.draw || 0) + 1; },
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
        getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }; },
        putImageData(img) { calls.put++; calls.img = img; } };
    globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
    try {
        // The zone raster: every printed zone has water, the Aegean is a small enclosed basin, no zone bleeds into another.
        const raster = globalThis.EUMap.seaZoneRaster(1024);
        assert.equal(raster.zones.length, 30);
        const count = name => { const id = raster.zones.indexOf(name) + 1; let n = 0; for (const v of raster.data) if (v === id) n++; return n; };
        assert.ok(count('AEGEAN SEA') > 100 && count('AEGEAN SEA') < count('EASTERN MEDITERRANEAN'), 'Aegean is a small enclosed basin');
        assert.ok(count('BLACK SEA') > 300 && count('BLACK SEA') < 1200, 'Black Sea is bounded by its coast');
        assert.ok(count('BALTIC SEA') > 200, 'Baltic reached');
        const at = (lon, lat) => { const p = globalThis.EUMap.project(lon, lat); const [l, b, r, t] = raster.frame;
            return raster.zones[raster.data[Math.floor((t - p.z) / (t - b) * raster.h) * raster.w + Math.floor((p.x - l) / (r - l) * raster.w)] - 1]; };
        assert.equal(at(34.5, 43.1), 'BLACK SEA'); assert.equal(at(25, 38), 'AEGEAN SEA'); assert.equal(at(18.5, 42), 'ADRIATIC SEA');
        assert.equal(at(5, 38.5), 'WESTERN MEDITERRANEAN'); assert.equal(at(-20, 25), 'CENTRAL ATLANTIC');
        assert.equal(at(21, 63.5), 'GULF OF BOTHNIA'); assert.equal(at(0, 44), undefined, 'France is land');
        assert.equal(at(14, 48), undefined, 'Central Europe is land');
        // Closed seas paint the hatch texture over the frame; no disc meshes are created.
        world._refreshClosedSeas(['Western Mediterranean', 'Black Sea']);
        assert.ok(!env.scene.meshes.some(m => m.name.startsWith('seaClosed:')), 'no closed-sea discs');
        const seaPlane = env.scene.meshes.find(m => m.name === 'closedSeaHatch');
        assert.ok(seaPlane && seaPlane.isEnabled(), 'sea hatch plane shown');
        assert.equal(calls.put, 1);
        const uv = seaPlane.getVerticesData(B.VertexBuffer.UVKind);
        assert.deepEqual(Array.from(uv), [0, 1, 1, 1, 1, 0, 0, 0], 'north-up raster is mapped onto the world frame');
        const alphaAt = (lon, lat) => { const p = globalThis.EUMap.project(lon, lat); const [l, b, r, t] = raster.frame;
            const x = Math.floor((p.x - l) / (r - l) * calls.img.width), y = Math.floor((t - p.z) / (t - b) * calls.img.height);
            return calls.img.data[(y * calls.img.width + x) * 4 + 3]; };
        assert.equal(alphaAt(34.5, 43.1), 64, 'closed Black Sea is tinted');
        assert.equal(alphaAt(25, 38), 0, 'open Aegean remains clear');
        assert.equal(alphaAt(14, 48), 0, 'land is never shaded as sea');
        const px = calls.img.data; let painted = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) painted++;
        assert.ok(painted > 1000 && painted < px.length / 4 / 50, `only the two zones are painted (${painted})`);
        world._refreshClosedSeas([]);
        assert.equal(seaPlane.isEnabled(), false, 'no closed seas, no hatch');
        // Land: European tiles and distant pieces use the same colour for closure;
        // a fully closed distant board must not put a separate mask over land or sea.
        world._colonial = new Set(Object.keys(atlas.areaLabels).filter(a => atlas.areaLabels[a].board && atlas.areaLabels[a].board !== 'europe'));
        world._buildDistantPieces();
        assert.equal(Object.keys(world._distantPieces).length, Object.keys(atlas.distantPieces).length);
        assert.equal(env.scene.meshes.some(m => m.name.startsWith('board:')), false, 'whole-board polygons must never shade unrelated land or seas');
        const americas = [...world._colonial].filter(a => atlas.areaLabels[a].board === 'america').concat(atlas.territories.filter(t => t.board === 'america').map(t => t.name));
        world._ownerRows = new Map([['Mexico', { name: 'Mexico', owner: 'castile' }], ['AMAZONAS', { name: 'AMAZONAS', owner: 'portugal' }]]);
        world._offLimits = new Set(['SEINE', 'MEXICO']); world._closedLandKey = undefined;
        world._schematic = false; world._refreshClosedLand();
        const piece = key => world._distantPieces[key];
        const european = world._areaTiles.SEINE = world._surface('test:SEINE', atlas.areaTiles.SEINE, 32, env.material);
        european.metadata = { kind: 'area', name: 'SEINE' };
        world._refreshArea('SEINE');
        assert.equal(european.material.diffuseColor.toHexString().toLowerCase(), piece('MEXICO').material.diffuseColor.toHexString().toLowerCase(), 'European and distant closures have exactly the same colour');
        assert.ok(european.position.y > 0 && european.position.y < 1, 'closed European tile has a small depth offset');
        assert.equal(piece('MEXICO').position.y, european.position.y, 'both types of closed land use the same lift');
        assert.equal(piece('AMAZONAS').position.y, 0, 'open land stays at its normal height');
        const kazan = world._areaTiles.KAZAN = world._surface('test:KAZAN', atlas.areaTiles.KAZAN, 32, env.material.clone('kazan'));
        kazan.metadata = { kind: 'area', name: 'KAZAN' };
        world._offLimits = new Set(['SEINE', 'MEXICO', 'KAZAN', 'VOLGA']);
        world._refreshArea('KAZAN'); world._refreshDistantPaint();
        assert.equal(kazan.material.diffuseColor.toHexString(), piece('VOLGA').material.diffuseColor.toHexString(), 'Kazan and Volga closed shading match');
        assert.equal(kazan.position.y, piece('VOLGA').position.y);
        world._offLimits = new Set(['SEINE', 'MEXICO']); world._refreshDistantPaint();

        assert.equal(env.scene.meshes.find(m => m.name === 'closedLandHatch' || m.name === 'distantPaint'), undefined, 'no painted plane for land');
        assert.ok(piece('MEXICO').isEnabled() && piece('MEXICO').material.diffuseColor.toHexString().toLowerCase() === '#58665e', 'closed Mexico piece is the closed grey');
        assert.ok(piece('AMAZONAS').isEnabled(), 'a colony paints its Territory piece');
        assert.equal(piece('AMAZONAS').material.diffuseColor.toHexString().toLowerCase(), globalThis.EUPresentation.color('portugal').toLowerCase());
        assert.equal(piece('CALIFORNIA').isEnabled(), true, 'an uncolonised Territory remains visible in neutral colour');
        assert.equal(piece('CALIFORNIA').material.diffuseColor.toHexString().toLowerCase(), '#a3a58c');
        const outline = key => env.scene.getMeshByName('pieceBorder:' + key);
        assert.ok(outline('AMAZONAS').isEnabled() && !outline('CALIFORNIA').isEnabled(), 'unclaimed areas have no border');
        world._ownerRows.set('CALIFORNIA', { name: 'CALIFORNIA', owner: 'castile' });
        world._refreshDistantPaint();
        assert.ok(outline('CALIFORNIA').isEnabled(), 'claiming a territory reveals its border');
        world._ownerRows.delete('CALIFORNIA');
        world._refreshDistantPaint();
        assert.ok(!outline('CALIFORNIA').isEnabled(), 'removing the colony hides the border again');
        assert.equal(outline('AMAZONAS').color.toHexString().toLowerCase(), '#101416', 'the outline is black, unlike the pale roads');
        assert.ok(piece('CHILE').isEnabled(), 'a native-held distant town paints its piece too');
        world._schematic = true; world._refreshDistantPaint();
        assert.ok(piece('AMAZONAS').isEnabled(), 'the pieces keep their colour however far the camera is');
        world._schematic = false;
        world._offLimits = new Set(); world._refreshClosedLand();
        world._refreshArea('SEINE');
        assert.equal(european.position.y, 0, 'European tile returns to its original height');
        assert.equal(piece('MEXICO').position.y, 0, 'distant tile returns to its original height');
        assert.equal(piece('MEXICO').material.diffuseColor.toHexString().toLowerCase(), globalThis.EUPresentation.color('castile').toLowerCase());
        world._offLimits = new Set(americas); world._refreshClosedLand();
        assert.ok(americas.every(key => piece(key).material.diffuseColor.toHexString().toLowerCase() === '#58665e'), 'even a fully closed board uses the same land colour');
        assert.equal(env.scene.meshes.some(m => m.name.startsWith('board:')), false, 'closing a board never adds an ocean-sized polygon');
        // The pre-cut pieces: every piece is land off Europe, and road neighbours meet.
        const landRings = atlas.land.flatMap(l => l.rings);
        for (const [key, tile] of Object.entries(atlas.distantPieces)) {
            assert.ok(tile.rings.length && tile.i.length % 3 === 0, key);
            const [x, z] = tile.rings[0][0];
            assert.equal(globalThis.EUMap._insideRings(atlas.areaTiles.SEINE.rings, x, z), false, key + ' is not in Europe');
        }
        assert.ok(landRings.length > 0);
    } finally {
        if (saved === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = saved;
        env.engine.dispose();
    }
});

test('switching the board side keeps the sun shadow map alive so land materials stay renderable', () => {
    const env = scene(), map = prepareMap();
    try {
        const sun = new B.DirectionalLight('atlasSun', new B.Vector3(-.55, -1, .35), env.scene);
        world.shadow = new B.ShadowGenerator(256, sun);
        world.camera = null; world._homeInitialized = true;
        world._labelRoot = { classList: { toggle() {} }, replaceChildren() {}, appendChild() {} };
        world._hatchPlanes = {}; world._closedSeasKey = ''; world._closedLandKey = '';
        world._colonialMarkers = new Map(); world._roads = []; world._seaBoundaries = [];
        world._surface('area:SEINE', atlas.areaTiles.SEINE, 32, env.material);
        world.shadow.addShadowCaster(B.MeshBuilder.CreateBox('token', {}, env.scene));
        // DynamicTexture needs a 2D canvas; a no-op one is enough without a GPU.
        const ctx = new Proxy({ getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: () => ({ width: 1 }) },
            { get: (t, k) => k in t ? t[k] : (() => {}), set: () => true });
        globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
        try { world.setMap(globalThis.EUMap.build(1618)); } finally { delete globalThis.OffscreenCanvas; }
        const shadowMap = world.shadow.getShadowMap();
        assert.ok(shadowMap && shadowMap.isReady(), 'shadow map must survive the rebuild');
        assert.equal((shadowMap.renderList || []).some(m => m.isDisposed()), false);
        assert.equal(world._map.year, 1618);
        const tile = world._areaTiles.NOVGOROD || world._areaTiles[Object.keys(world._areaTiles)[0]];
        assert.ok(tile && tile.receiveShadows);
        // Shader readiness is asynchronous in the NullEngine; the disposed-texture
        // failure mode is that the light's shadow map itself is gone.
        assert.ok(!tile.material.diffuseTexture || !tile.material.diffuseTexture.isDisposed?.());
        assert.ok(new Set(Object.values(world._areaTiles).map(m => m.material.diffuseColor.toHexString())).size > 5, 'Areas keep distinct realm tints');
    } finally { env.engine.dispose(); }
});

test('influence discs and claim shields stay on their own Area and never overlap where the Area has room', () => {
    const env = scene(), map = prepareMap();
    try {
        const d = 30;
        // Distance from a point to the printed outline rings (0 when on the Area).
        const distToArea = (up, x, z) => {
            if (world._insideArea(up, x, z, 0)) return 0;
            let best = Infinity;
            for (const ring of world._atlas.areas[up] || []) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const [xi, zi] = ring[i], [xj, zj] = ring[j];
                const dx = xj - xi, dz = zj - zi, len2 = dx * dx + dz * dz || 1;
                let t = ((x - xi) * dx + (z - zi) * dz) / len2; t = Math.max(0, Math.min(1, t));
                best = Math.min(best, Math.hypot(x - (xi + t * dx), z - (zi + t * dz)));
            }
            return best;
        };
        for (const [up, p] of Object.entries(atlas.areaLabels)) {
            if (p.board && p.board !== 'europe') continue;
            const spots = world._fitTokensInArea(up, p, d, 5, 2);
            assert.equal(spots.length, 7);
            // A cramped Area may rest a marker just outside its outline, but
            // never off its own Area: at most one token width from the border.
            for (const s of spots) assert.ok(distToArea(up, s.x, s.z) <= d, up + ' token outside its Area');
            // Where the Area has room the tokens never overlap each other.
            spots.forEach((a, i) => spots.slice(i + 1).forEach(b =>
                assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= d, up + ' tokens overlap')));
        }
        // Burgundy's name sits by its western border: the naive row would hang
        // over Champagne, the fitted one keeps full-size tokens apart.
        const p = atlas.areaLabels.BURGUNDY, spots = world._fitTokensInArea('BURGUNDY', p, d, 5, 2);
        assert.equal(world._insideArea('BURGUNDY', p.x - 2 * d * 1.12, p.z + d * 1.1, d * .42), false);
        spots.forEach((a, i) => spots.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= d, 'overlap')));
    } finally { env.engine.dispose(); }
});

test('distant influence and claim tokens enlarge for overview and shrink again on zoom-in', () => {
    const env = scene(); prepareMap();
    try {
        world._schematic = false;
        world._areaInfluence = new Map([['MEXICO', [{ realm: 'castile', value: 1 }]], ['SEINE', [{ realm: 'france', value: 1 }]]]);
        world._areaClaims = new Map([['MEXICO', [{ realm: 'castile' }]]]);
        world._refreshInfluenceTokens(world._areaInfluence, world._areaClaims);
        const width = name => {
            const mesh = env.scene.getMeshByName(name); assert.ok(mesh, name);
            mesh.computeWorldMatrix(true); const b = mesh.getBoundingInfo().boundingBox;
            return b.maximumWorld.x - b.minimumWorld.x;
        };
        const distant = 'influence:MEXICO:castile:0', european = 'influence:SEINE:france:0', claim = 'claimBody:MEXICO:castile';
        const near = width(distant), nearClaim = width(claim), eu = width(european);
        world._schematic = true; world._applySchematic();
        assert.ok(width(distant) > near * 2.4, 'distant influence grows at map scale');
        assert.ok(width(claim) > nearClaim * 2.4, 'distant claim grows at map scale');
        assert.ok(Math.abs(width(european) - eu) < .01, 'European tokens keep their size');
        world._schematic = false; world._applySchematic();
        assert.ok(Math.abs(width(distant) - near) < .01, 'detailed view restores token size');
    } finally { env.engine.dispose(); }
});

test('unassigned ocean islands cannot be picked as a distant territory', () => {
    const env = scene(); prepareMap();
    try {
        world._buildDistantPieces();
        world._refreshDistantPaint();
        env.scene.meshes.forEach(m => m.computeWorldMatrix(true));
        const pick = (x, z) => env.scene.pickWithRay(
            new B.Ray(new B.Vector3(x, 200, z), new B.Vector3(0, -1, 0)), m => !!m.metadata?.kind);
        const isolated = pick(-400.5, -1543.8);
        assert.equal(isolated.hit, false, 'isolated Atlantic island is not Angola');
        const point = atlas.territories.find(t => t.name === 'ANGOLA');
        const angola = pick(point.x, point.z);
        assert.ok(angola.hit);
        assert.equal(angola.pickedMesh.metadata.name, 'ANGOLA', 'the actual territory remains pickable');
    } finally { env.engine.dispose(); }
});

test('European port towns stand at the water and their harbour tokens face it', () => {
    const env = scene(), map = prepareMap();
    try {
        const M = globalThis.EUMap, rings = map.atlas.land.flatMap(l => l.rings);
        world._cityParts = []; world._portTokens = {}; world._buildCities();
        const ports = map.provinces.filter(p => p.port && p.board === 'europe');
        assert.ok(ports.length > 100);
        let wet = 0, facing = 0;
        for (const p of ports) {
            assert.ok(p.coast && Number.isFinite(p.coast.x), p.name + ' knows its coast point');
            assert.ok(M._insideRings(rings, p.x, p.z), p.name + ' stays on land');
            const own = map.atlas.areas[p.area];
            if (own) assert.ok(M._insideRings(own, p.x, p.z), p.name + ' stays inside its Area');
            const token = world._portTokens[p.name];
            const len = Math.hypot(p.coast.x - p.x, p.coast.z - p.z);
            if (token && len > .5) {
                // The token hangs on the disc rim on the water side; the anchor's
                // flukes (texture bottom, -z of the token) point out to sea.
                const d = Math.hypot(token.position.x - p.x, token.position.z - p.z);
                const dot = ((token.position.x - p.x) * (p.coast.x - p.x) + (token.position.z - p.z) * (p.coast.z - p.z)) / (d * len);
                assert.ok(dot > .999, p.name + ' token on the water side of the town');
                const r = world._cityRadii[p.name];
                assert.ok(d > r * .5 && d < r, p.name + ' token set into the rim');
                const fx = -Math.sin(token.rotation.y), fz = -Math.cos(token.rotation.y);
                assert.ok((fx * (p.coast.x - p.x) + fz * (p.coast.z - p.z)) / len > .999, p.name + ' anchor flukes toward the water');
                facing++;
                const tip = [p.x + (p.coast.x - p.x) / len * r * 1.3, p.z + (p.coast.z - p.z) / len * r * 1.3];
                if (!M._insideRings(rings, tip[0], tip[1])) wet++;
            }
        }
        assert.ok(wet > ports.length * .7, `most harbour tokens reach the water (${wet}/${ports.length})`);
        assert.ok(facing > ports.length * .9);
        const atWater = ports.filter(p => M.nearestCoast(map.atlas, p.x, p.z).dist <= world._cityRadii[p.name] * .9 + .5).length;
        assert.ok(atWater >= ports.length - 4, `ports stand at the water, sideways along the shore if need be (${atWater}/${ports.length})`);
        // Distant-board ports move to the shore of their own piece as well (Hormuz
        // on the southern shore of its strait), while inland nodes stay put.
        for (const name of ['Hormuz', 'Mexico', 'Kongo']) {
            const p = map.provinceByName[name];
            assert.ok(M.nearestCoast(map.atlas, p.x, p.z).dist <= world._cityRadii[name] * .9 + .5, name + ' at the water');
            assert.ok(M._insideRings(map.atlas.distantPieces[p.area].rings, p.x, p.z), name + ' on its own piece');
        }
        const hormuz = map.provinceByName.Hormuz, fars = map.provinceByName.Fars;
        assert.ok(hormuz.z < 1640 && fars.z > hormuz.z + 100, 'Hormuz stands south of the strait, Fars north of it');
        assert.equal(map.provinceByName.Samarkand.printedX, undefined);
        // London's printed anchor sat two disc-widths inland; it now touches the Thames mouth.
        const london = map.provinceByName.London;
        assert.ok(london.printedX != null && M.nearestCoast(map.atlas, london.x, london.z).dist < world._cityRadii.London);
        for (const name of ['Paris', 'Wien']) assert.equal(map.provinceByName[name].printedX, undefined, name + ' is not a port and never moves');
    } finally { env.engine.dispose(); }
});


test('world-map pan speed uses Babylon movement and returns to normal for Europe', () => {
    const env=scene();
    try {
        const camera=new B.ArcRotateCamera('pan-test',-Math.PI/2,.5,5100,B.Vector3.Zero(),env.scene);
        world.camera=camera; world._worldMode=false; world._syncPanSpeed();
        const normal=camera.movement.panSpeed;
        const focus=world.focus, schematic=world._applySchematic;
        world.focus=()=>{}; world._applySchematic=()=>{}; world.setWorldMode(true);
        world.focus=focus; world._applySchematic=schematic;
        assert.equal(camera.movement.panSpeed,normal*3.5);
        const delta=speed=>{ const m=camera.movement; m.resetPanVelocity(); m.panSpeed=speed; m.panAccumulatedPixels.set(100,0,0); m.computeCurrentFrameDeltas(); return m.panDeltaCurrentFrame.x; };
        const a=delta(normal), b=delta(normal*3.5); assert.ok(a!==0); assert.ok(Math.abs(b/a-3.5)<.02);
        world.resetView(); assert.equal(camera.movement.panSpeed,normal);
        camera.radius=12000; world._syncPanSpeed(); assert.equal(camera.movement.panSpeed,normal*3.5, 'manual world zoom also pans faster');
        camera.radius=5100; world._syncPanSpeed(); assert.equal(camera.movement.panSpeed,normal);
    } finally { env.engine.dispose(); }
});

test('army anchor stays inside its selected European province without a border-crossing offset', () => {
    const env=scene();
    try {
        for (const year of [1444,1618]) {
            const map=prepareMap(); world._map=globalThis.EUMap.build(year); world._atlas=world._map.atlas;
            for (const p of world._map.provinces.filter(p => p.board === 'europe' && world._atlas.provinces[p.name]?.rings?.length)) {
                const at=world._armyProvinceAnchor(p), rings=world._atlas.provinces[p.name].rings;
                assert.ok(globalThis.EUMap._insideRings(rings,at.x,at.z), `${year} ${p.name} army anchor inside province`);
                assert.deepEqual(world._tokenOffset({type:'army'}),{x:0,z:0});
            }
        }
    } finally { env.engine.dispose(); }
});

test('core chits are visible, separate from claims, and removed when cores change', () => {
    const env = scene(); prepareMap();
    try {
        world._influenceKey = '';
        const claims = new Map([['SEINE', [{ realm: 'france', mine: true }]]]);
        const cores = new Map([['SEINE', [{ realm: 'france', mine: true }]]]);
        world._refreshInfluenceTokens(new Map(), claims, cores);
        const core = env.scene.getMeshByName('core:SEINE:france');
        const claim = env.scene.getMeshByName('claim:SEINE:france');
        assert.ok(core && claim); assert.equal(core.metadata.core.realm, 'france');
        assert.ok(Math.hypot(core.position.x - claim.position.x, core.position.z - claim.position.z) > 0);
        world._refreshInfluenceTokens(new Map(), claims, new Map());
        assert.equal(env.scene.getMeshByName('core:SEINE:france'), null);
    } finally { env.engine.dispose(); }
});

test('colonial claims use the vacant territory node, follow city zoom, and leave the centre to a new town', () => {
    const env = scene(); prepareMap();
    try {
        const t = atlas.territories.find(t => t.name === 'URAL');
        const claims = new Map([['URAL',[{realm:'muscovy',mine:true}]]]);
        const refresh = () => world._refreshInfluenceTokens(new Map(),claims,new Map());
        const face = () => env.scene.getMeshByName('claim:URAL:muscovy');
        refresh(); assert.equal(face().metadata.name,'URAL'); assert.equal(face().metadata.claim.realm,'muscovy');
        assert.equal(face().parent.position.x,t.x); assert.equal(face().parent.position.z,t.z);
        assert.equal(face().position.x,0); assert.equal(face().position.z,0);
        const camera = world.camera;
        try { world.camera = {radius:1200}; world._overviewScaleApplied=null; world._applyOverviewCityScale(); assert.equal(face().parent.scaling.x,1);
            world.camera.radius=9000; world._applyOverviewCityScale(); assert.equal(face().parent.scaling.x,7); }
        finally {world.camera=camera;}
        world._ownerRows.set('URAL',{territory:true}); refresh(); assert.ok(face().position.z < 0);
        world._offLimits.add('URAL'); refresh(); assert.equal(face(),null);
    } finally { env.engine.dispose(); }
});

test('settled territories render the live distant town and owner shield, including snapshot replacement', () => {
    const env=scene(); prepareMap();
    try {
        world._lobby=false;
        const sync=()=>world._syncColonyTowns(), shield=()=>env.scene.getMeshByName('colonyShield:URAL');
        sync(); assert.equal(shield(),null);
        world._ownerRows.set('URAL',{name:'URAL',owner:'muscovy',size:'small'}); sync();
        const first=shield(); assert.equal(first.material.name,'claim:muscovy:shield');
        const roof=env.scene.getMeshByName('overviewCityRoof:URAL'); assert.equal(roof.parent,first.parent);
        assert.deepEqual(roof.metadata,{kind:'area',name:'URAL'}); sync(); assert.equal(shield(),first);
        world._ownerRows.set('URAL',{name:'URAL',owner:'france',size:'large'}); sync();
        assert.equal(first.isDisposed(),true); assert.equal(shield().material.name,'claim:france:shield');
        assert.ok(env.scene.getMeshByName('overviewCityAnnex:URAL'));
        world._offLimits.add('URAL'); sync(); assert.equal(shield(),null);
        world._offLimits.clear(); sync(); assert.ok(shield());
        world._ownerRows.clear(); sync(); assert.equal(shield(),null); assert.equal(env.scene.getMeshByName('overviewCityRoof:URAL'),null);
    } finally { env.engine.dispose(); }
});

test('only printed shared-slot seams disappear on the religion layer on both board sides', () => {
    const env = scene(); prepareMap();
    try {
        for (const year of [1444,1618]) {
            if (world._map.year !== year) world._map = EUMap.build(year);
            world._atlas = world._map.atlas; world._colonial = new Set();
            world._sharedBorders = new B.TransformNode('shared',env.scene);
            world._buildAreaBorders(); world._buildMountains();
            const meshes = name => env.scene.meshes.filter(m=>m.name === name).at(-1);
            const edges = mesh => {
                const p = mesh.getVerticesData(B.VertexBuffer.PositionKind), ix = mesh.getIndices(), found = new Set();
                const vertex = i => [p[3*i],p[3*i+2]].map(x=>x.toFixed(1)).join(',');
                for(let i=0;i<ix.length;i+=2) found.add([vertex(ix[i]),vertex(ix[i+1])].sort().join('|'));
                return found;
            };
            const seam = meshes('sharedSlotEdges'), outer = meshes('areaBorders');
            const hidden = edges(seam), visible = edges(outer);
            const key = '3228.7,4086.0|3566.6,3916.3'; // Kazan–Saratov
            assert.ok(hidden.has(key) && !visible.has(key));
            // Tunisia and Tripolitania share a slot, even where two arrows meet.
            assert.ok(hidden.has('683.0,2011.6|767.5,2217.9'));
            assert.ok(visible.has('3281.3,4421.1|3686.7,4368.5')); // Kazan's outer edge
            for (const layer of ['religion','political','religion','hre','trade']) {
                assert.equal(world.setLayer(layer),true);
                assert.equal(seam.isEnabled(),layer !== 'religion');
                assert.equal(meshes('borderMountainsShared').isEnabled(),layer !== 'religion');
                assert.ok(outer.isEnabled());
            }
        }
    } finally { world._sharedBorders = null; env.engine.dispose(); }
});
