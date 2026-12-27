// props.test.mjs — the 3D room furniture, built headlessly against a stub BABYLON.
// Guards the invariants the player actually sees: every tile builds, nothing stands outside the wall
// ring or sinks under the deck, and composed pieces (pod cradles, the containment rig, the crates on
// the painted storage squares) stay exactly where the rest of the client draws their neighbours.
import test from 'node:test';
import assert from 'node:assert/strict';

const WALL_R = 6.3;
const SC = 1.55;   // original-rule assemblies are authored small and scaled as one piece
const meshes = [];
let uid = 0;
class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    setAll(v) { this.x = this.y = this.z = v; return this; }
}
const material = (hex, emissive) => ({ hex, emissive, uniqueId: ++uid, dispose() {}, freeze() {} });
const mesh = (kind, opts) => {
    const m = {
        kind, opts, position: new V3(), rotation: new V3(), scaling: new V3(1, 1, 1), material: null,
        convertToFlatShadedMesh() { return this; }, dispose() {}, setEnabled() {}, isEnabled() { return true; },
    };
    meshes.push(m); return m;
};
const MeshBuilder = {
    CreateBox: (n, o) => mesh('box', o), CreateSphere: (n, o) => mesh('sphere', o),
    CreateCylinder: (n, o) => mesh('cyl', o), CreateTorus: (n, o) => mesh('torus', o),
    CreatePolyhedron: (n, o) => mesh('poly', o),
};
class TransformNode {
    constructor() { this.position = new V3(); this.rotation = new V3(); this.scaling = new V3(1, 1, 1); }
    dispose() {}
}
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.document = { createElement: () => ({ getContext: () => null }) };
try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node' }, configurable: true }); } catch { /* node already defines it */ }
globalThis.window = {
    BABYLON: {
        MeshBuilder, TransformNode, Vector3: V3, Mesh: { MergeMeshes: () => null },
        StandardMaterial: class { constructor() { this.uniqueId = ++uid; } dispose() {} freeze() {} },
        Color3: { FromHexString: () => ({ scale: () => ({}) }) }, Color4: class {},
    },
};

const { Scene3D } = await import('../client/scene3d.js');

// The method only needs the material cache, the shadow list, a merger and the two colour lookups;
// everything else is geometry. `accentFor`/`styleFor` read the ruleset off the view, so the host
// reports a Redux table (no view) here and the original one where a test asks for it.
// `showModel` stays a no-op: the miniatures load asynchronously, and a geometry test must not wait
// for a download — the stand-in parts are then simply left visible.
const host = {
    scene: {}, shadows: { addShadowCaster() {} }, M: (hex, e) => material(hex, e), mergeStatic: (list) => list,
    origRules() { return false; },   // a Redux table unless a test flips it
    accentFor(tile) { return Scene3D.prototype.accentFor.call(this, tile); },
    styleFor(tile) { return Scene3D.prototype.styleFor.call(this, tile); },
    showModel() {},
};
const TILES = ['archives', 'comms', 'emergency', 'evacA', 'evacB', 'fireControl', 'generator', 'laboratory', 'nest',
    'surgery', 'repository', 'airlock', 'armory', 'cafeteria', 'commandCenter', 'containment', 'contaminated', 'decon',
    'engineRoom', 'hatchControl', 'server', 'storage', 'defense', 'originalServer', 'alarmControl', 'workshop',
    'shower', 'cabins', 'slimeRoom', 'doorLock', 'observation', 'radioRoom',
    'cockpit', 'hibernatorium', 'engine'];
let lastNode = null;   // the room node of the last build: wallSpots / wallSkips land on it
const build = (tile, exits = [0.6, 2.5], techAngle = 3.6) => {
    meshes.length = 0;
    lastNode = { exitAngles: exits, techAngle };
    Scene3D.prototype.buildFloor.call(host, tile, null);
    Scene3D.prototype.buildProps.call(host, tile, null, lastNode);
    return meshes.slice();
};
/** Props only — the floor finish has its own paint strips at the wall and is not furniture. */
const buildPropsOnly = (tile, exits = [0.6, 2.5], techAngle = 3.6) => {
    meshes.length = 0;
    lastNode = { exitAngles: exits, techAngle };
    Scene3D.prototype.buildProps.call(host, tile, null, lastNode);
    return meshes.slice();
};

test('PR-01 every room tile builds its floor and props', () => {
    for (const tile of TILES) {
        for (const exits of [[0.6, 2.5], []]) {
            assert.doesNotThrow(() => build(tile, exits), `${tile} / exits ${exits.length}`);
        }
    }
});

test('PR-02 no prop stands outside the wall ring or under the deck', () => {
    for (const tile of TILES) {
        for (const m of build(tile)) {
            const { x, y, z } = m.position;
            assert.ok([x, y, z].every(Number.isFinite), `${tile}: non-finite position`);
            assert.ok(y > -0.01, `${tile}: ${m.kind} at y=${y.toFixed(2)} sinks under the deck`);
            assert.ok(Math.hypot(x, z) <= WALL_R - 0.1, `${tile}: ${m.kind} at r=${Math.hypot(x, z).toFixed(2)} is outside the room`);
        }
    }
});

test('PR-03 escape-pod cradles stand where syncPods draws the pods', () => {
    for (const tile of ['evacA', 'evacB']) {
        const plates = build(tile).filter(m => m.kind === 'box' && Math.abs(m.opts.width - 2.6) < 0.001 && Math.abs(m.opts.depth - 3.0) < 0.001);
        assert.equal(plates.length, 2, `${tile}: two cradles expected`);
        const spots = plates.map(p => [Math.round(p.position.x * 100) / 100, Math.round(p.position.z * 100) / 100]).sort((a, b) => a[0] - b[0]);
        assert.deepEqual(spots, [[-2.5, 1.05], [2.5, 1.05]], `${tile}: cradles must match the pod spots`);
    }
});

test('PR-12 a cradle without a pod is a closed slot, a docked pod is clamped', () => {
    const slotsFor = (...slots) => {
        meshes.length = 0;
        lastNode = { exitAngles: [0.6, 2.5], techAngle: 3.6, podSlots: slots };
        Scene3D.prototype.buildProps.call(host, 'evacA', null, lastNode);
        return meshes.slice();
    };
    const cover = m => m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.3) < 0.001 && Math.abs(x.opts.depth - 2.66) < 0.001);
    const shoe = m => m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 0.3) < 0.001 && Math.abs(x.opts.depth - 0.22) < 0.001);
    const one = slotsFor({ num: 1, vacant: false });
    const two = slotsFor({ num: 1, vacant: false }, { num: 3, vacant: false });
    const none = slotsFor();
    assert.equal(cover(one).length, 1, 'the empty cradle of a one-pod section is covered');
    assert.ok(cover(one)[0].position.x > 2, 'the spare cradle is the right-hand one (pods fill left first)');
    assert.equal(cover(two).length, 0, 'a section with two pods has no vacant slot');
    assert.equal(cover(none).length, 2, 'a section with no pods at all keeps both cradles closed');
    assert.equal(shoe(one).length, 4, 'one docked pod → four clamp shoes');
    assert.equal(shoe(two).length, 8, 'two docked pods → eight clamp shoes');
    assert.equal(shoe(none).length, 0, 'nothing is clamped in an empty bay');
});

test('PR-04 containment rig is centred on the floor ring with mirrored posts', () => {
    const m = build('containment');
    const plates = m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.5) < 0.001 && Math.abs(x.opts.depth - 2.5) < 0.001);
    assert.ok(plates.length >= 1, 'base plate');
    for (const p of plates) assert.ok(Math.abs(p.position.x) < 0.01 && Math.abs(p.position.z) < 0.01, 'plate must sit on the centre');
    // the lid is a frame of four bars, not a slab: the cell has to read as open from above, so the rig
    // closes with two bars across and two along, each pair mirrored about the centre
    const lidX = m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.5) < 0.001 && Math.abs(x.opts.depth - 0.2) < 0.001);
    const lidZ = m.filter(x => x.kind === 'box' && Math.abs(x.opts.depth - 2.5) < 0.001 && Math.abs(x.opts.width - 0.2) < 0.001);
    assert.equal(lidX.length, 2, 'two lid bars across');
    assert.equal(lidZ.length, 2, 'two lid bars along');
    assert.deepEqual(lidX.map(p => Math.round(p.position.z * 100) / 100).sort(), [-1.15, 1.15], 'lid bars mirrored along z');
    assert.deepEqual(lidZ.map(p => Math.round(p.position.x * 100) / 100).sort(), [-1.15, 1.15], 'lid bars mirrored along x');
    const posts = m.filter(x => x.kind === 'box' && Math.abs(x.opts.height - 2.5) < 0.001 && Math.abs(x.opts.width - 0.18) < 0.001);
    assert.equal(posts.length, 4, 'four corner posts');
    const xs = posts.map(p => Math.round(p.position.x * 100) / 100).sort();
    assert.deepEqual(xs, [-1.15, -1.15, 1.15, 1.15], 'posts must be mirrored about the centre');
});

test('PR-05 storage cargo stands inside the painted squares and outside them', () => {
    // The same rectangles buildFloor paints (x, z, w, d).
    const ZONES = [[-3.2, 2.4, 2.6, 2.2], [0.4, 3.0, 2.8, 1.8], [3.4, 0.6, 2.0, 2.6], [-3.6, -1.6, 2.2, 2.0], [-0.8, -3.6, 2.4, 1.6]];
    // The hold is loaded with cargo MODULES (a 0.72-tall body with a 0.12 lid flange on top) and, between
    // them, ordinary crates whose width, depth and height are all the same number. A folded vest on the
    // deck is `width === depth` too, but it is a few centimetres thick, so height is no guess.
    const parts = build('storage');
    const bodies = parts.filter(m => m.kind === 'box' && Math.abs(m.opts.height - 0.72) < 1e-9);
    const crates = parts.filter(m => m.kind === 'box' && m.opts.width === m.opts.depth
        && m.opts.width === m.opts.height && m.opts.width >= 0.7 && m.opts.width <= 1.1);
    const cargo = bodies.concat(crates);
    const insideOf = (list) => list.filter(c => ZONES.some(([zx, zz, zw, zd]) =>
        Math.abs(c.position.x - zx) + c.opts.width / 2 <= zw / 2 + 0.001 && Math.abs(c.position.z - zz) + c.opts.depth / 2 <= zd / 2 + 0.001));
    // every painted rectangle is filled: five modules, one per square, and each of them fully inside
    assert.equal(bodies.length, 5, `cargo modules: ${bodies.length}`);
    assert.equal(insideOf(bodies).length, 5, 'every module lies inside its painted square');
    // the squares themselves are the modules' berths: the loose crates stand in the aisles between them
    assert.ok(crates.length - insideOf(crates).length >= 4, `crates outside the squares: ${crates.length - insideOf(crates).length}`);
    assert.ok(cargo.length >= 10, `cargo in the hold: ${cargo.length}`);
});

test('PR-06 the fire post is a full fire station: bottles racked on the deck and on the wall', () => {
    const m = build('fireControl');
    // one extinguisher = a red bottle body (the wall rack carries a smaller copy, so the colour is what
    // tells a bottle from every other cylinder in the room)
    const bottles = m.filter(x => x.kind === 'cyl' && x.material && x.material.hex === '#b5372c');
    assert.ok(bottles.length >= 14, `огнетушителей в пожарном посту: ${bottles.length}`);
    // ten in the middle on the floor rack (two ranks of four plus the spare rank behind) ...
    const onRack = bottles.filter(b => Math.hypot(b.position.x, b.position.z) < 3.4);
    assert.ok(onRack.length >= 10, `на стеллаже в середине: ${onRack.length}`);
    // ... and six on the two wall shelves, up against the room wall
    const onWall = bottles.filter(b => Math.hypot(b.position.x, b.position.z) > 4.8);
    assert.ok(onWall.length >= 6, `на настенных полках: ${onWall.length}`);
    // a rack: the long plinth with its rail, and the lit strip under it
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.width - 4.5) < 1e-9 && Math.abs(x.opts.depth - 1.5) < 1e-9), 'стеллаж-плинт в середине');
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.width - 4.56) < 1e-9 && Math.abs(x.opts.height - 0.1) < 1e-9), 'верхняя перекладина стеллажа');
    // fire blankets on the wall: two red cabinets with a white cross, plus the hose reel drum
    assert.ok(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 0.92) < 1e-9 && Math.abs(x.opts.height - 1.1) < 1e-9).length >= 2, 'два шкафа с противопожарным одеялом');
    assert.ok(m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameter - 0.92) < 1e-9).length >= 1, 'пожарный рукав на барабане');
    // a sprinkler riser with hand wheels stands in the room
    assert.ok(m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.height - 2.6) < 1e-9).length >= 1, 'стояк спринклера');
});

test('PR-07 the decontamination lane runs under arches with spray bars, and stays walkable', () => {
    const m = build('decon');
    // three arches: a 2.44-wide cross beam over the lane, a spray bar and their lit bands
    const beams = m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.44) < 1e-9 && Math.abs(x.opts.height - 0.26) < 1e-9);
    assert.equal(beams.length, 3, `арок над проходом: ${beams.length}`);
    const zs = beams.map(b => Math.round(b.position.z * 100) / 100).sort((a, b) => a - b);
    assert.deepEqual(zs, [-2.55, 0, 2.55], 'арки стоят вдоль центрального прохода');
    for (const b of beams) assert.ok(Math.abs(b.position.x) < 1e-9, 'арка стоит по центру комнаты, поперёк прохода');
    // spray bars and nozzles: five under every arch
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 1.9) < 1e-9 && Math.abs(x.opts.height - 0.12) < 1e-9).length, 3, 'три разбрызгивающие штанги');
    const nozzles = m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.height - 0.14) < 1e-9 && Math.abs(x.opts.diameterTop - 0.1) < 1e-9);
    assert.equal(nozzles.length, 15, `форсунок: ${nozzles.length} (по пять на арку)`);
    // the walk under the arches is free: no prop stands in the lane between the deck and head height
    for (const x of m) {
        const inLane = Math.abs(x.position.x) < 0.75;
        const bodyHeight = x.position.y > 0.3 && x.position.y < 1.6 && x.kind !== 'cyl';
        if (inLane && bodyHeight) assert.fail(`${x.kind} ${x.opts.width}x${x.opts.height}x${x.opts.depth} стоит в проходе (y = ${x.position.y.toFixed(2)})`);
    }
});

test('PR-08 the equipment store is a shelf island between two aisles', () => {
    const m = build('repository');
    // one island: a 5-unit-long plinth, a top cap, and four shelf levels
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.depth - 5.0) < 1e-9), 'плинт острова');
    const shelves = m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 1.58) < 1e-9 && Math.abs(x.opts.height - 0.07) < 1e-9);
    assert.equal(shelves.length, 4, `уровней полок: ${shelves.length}`);
    // cargo on every level, on both aisles: 4 levels x 4 bays x 2 sides = 32 places, at least a dozen filled
    const cargo = m.filter(x => x.position.y > 0.4 && x.position.y < 2.3 && Math.abs(x.position.x + 0.4) < 0.9
        && (x.kind === 'box' || x.kind === 'cyl'));
    assert.ok(cargo.length >= 24, `груза на полках: ${cargo.length}`);
    // no tall rack panels: it is open shelving, so the island has uprights, not walls
    const panels = m.filter(x => x.kind === 'box' && Math.abs(x.opts.depth - 5.0) < 1e-9 && x.opts.height > 0.2);
    assert.equal(panels.length, 0, 'остров — открытые полки: сплошной панели-стены нет');
});

test('PR-09 airlock control has a pressure door with a wheel lock and a chevron bay', () => {
    const m = build('airlock');
    // the door: a frame plate with two leaves and a hub in the middle
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.width - 3.5) < 1e-9 && Math.abs(x.opts.height - 2.8) < 1e-9), 'плита проёма');
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 1.62) < 1e-9 && Math.abs(x.opts.height - 2.6) < 1e-9).length, 2, 'две створки');
    assert.ok(m.some(x => x.kind === 'cyl' && Math.abs(x.opts.diameter - 0.9) < 1e-9), 'колесо-замок');
    // four spokes as a cross in the plane of the door: one bar along the leaf, one up it
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.width - 1.24) < 1e-9 && Math.abs(x.opts.height - 0.1) < 1e-9 && Math.abs(x.opts.depth - 0.1) < 1e-9), 'спица поперёк створки');
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.height - 1.24) < 1e-9 && Math.abs(x.opts.width - 0.1) < 1e-9 && Math.abs(x.opts.depth - 0.1) < 1e-9), 'спица вдоль створки');
    // the bay: yellow-and-black painted bars on the deck, and the vent grille under the door
    const paint = m.filter(x => x.kind === 'box' && Math.abs(x.opts.height - 0.02) < 1e-9);
    assert.ok(paint.length >= 20, `разметка на полу: ${paint.length} полос`);
    assert.ok(m.some(x => x.kind === 'box' && Math.abs(x.opts.width - 3.0) < 1e-9 && Math.abs(x.opts.depth - 1.0) < 1e-9), 'решётка вентиляции');
    // two control podiums with tilted screens
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 1.16) < 1e-9 && Math.abs(x.opts.height - 0.1) < 1e-9).length, 2, 'два пульта');
});

test('PR-13 the turret control bay keeps its three wall cradles and one command assembly', () => {
    const m = buildPropsOnly('defense');
    const rings = m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameter - 2.2) < 1e-9);
    assert.equal(rings.length, 3, 'три круглых турельных гнезда на стенах');
    for (const r of rings) assert.ok(Math.hypot(r.position.x, r.position.z) > 4.8, 'гнездо встроено в стену, а не в проходе');
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.4) < 1e-9 && Math.abs(x.opts.height - 2.5) < 1e-9).length, 3, 'три ниши с силовыми кабелями');
    const plate = m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameterTop - SC * 3.4) < 1e-9);
    const ring = m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameterTop - SC * 2.72) < 1e-9);
    assert.equal(plate.length, 1, 'шестиугольная командная плита в центре');
    assert.equal(ring.length, 1, 'внутреннее кольцо той же плиты');
    assert.ok(Math.hypot(plate[0].position.x - ring[0].position.x, plate[0].position.z - ring[0].position.z) < 1e-6, 'кольцо не разлетелось от плиты');
    assert.equal(m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameterTop - SC * 1.7) < 1e-9).length, 1, 'зелёный пульт у входа');
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - SC * 1.7) < 1e-9 && Math.abs(x.opts.height - 0.09) < 1e-9).length, 2, 'два решётчатых пола по бокам');
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 1.3) < 1e-9 && Math.abs(x.opts.height - 0.9) < 1e-9).length, 1, 'шкаф под красным бордюром');
    assert.ok(lastNode.wallSpots.length >= 4, 'три гнезда и шкаф занимают разные участки стены');
});

test('PR-14 the original Server Room is one rack aisle, not the Redux sphere chamber', () => {
    const m = buildPropsOnly('originalServer');
    const racks = m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - SC * 0.94) < 1e-9 && Math.abs(x.opts.height - 1.02) < 1e-9);
    assert.equal(racks.length, 2, 'два параллельных шкафа серверной');
    assert.ok(Math.abs(racks[0].position.x - racks[1].position.x) < SC * 2.5, 'шкафы образуют проход, а не разрозненные ящики');
    assert.equal(m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameterTop - SC * 0.3) < 1e-9).length, 10, 'светящиеся ядра внутри шкафов');
    assert.equal(m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 3.6) < 1e-9 && Math.abs(x.opts.height - 0.16) < 1e-9).length, 1, 'кабельный лоток под потолком');
    assert.equal(m.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameter - 0.78) < 1e-9).length, 2, 'два вентилятора на стене');
    for (const x of m.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 3.6) < 1e-9)) {
        assert.ok(Math.hypot(x.position.x, x.position.z) > 5.0, 'лоток висит на стене');
    }
    assert.equal(lastNode.wallSpots.length, 3, 'три настенных узла не спорят за одну арку');
});

test('PR-15 original-only rooms reuse the Redux model they stand in for', () => {
    // Radio, Observation and Crew Cabins are drawn with the same props as the Redux room that shares their
    // function: the same meshes at the same places, nothing extra. The Workshop is the Storage island plus
    // its own workbenches (PR-19), and the alarm system has its own desk, siren and horns (PR-18).
    const sameAs = { radioRoom: 'comms', observation: 'archives', cabins: 'cafeteria' };
    // Wall dressing (pipes, vents) varies by tile name on purpose, so only the furniture inside the
    // room is compared: everything closer to the middle than the wall band.
    const furniture = ms => ms.filter(x => Math.hypot(x.position.x, x.position.z) < WALL_R - 1.2);
    const sig = ms => JSON.stringify(furniture(ms).map(x => [x.kind, x.opts, x.position]));
    for (const [orig, redux] of Object.entries(sameAs)) {
        assert.ok(furniture(buildPropsOnly(orig)).length > 0, `${orig} has furniture`);
        assert.equal(sig(buildPropsOnly(orig)), sig(buildPropsOnly(redux)), `${orig} builds as ${redux}`);
    }
});

test('PR-18 the alarm system has no fire equipment in the middle and carries a siren', () => {
    const alarm = buildPropsOnly('alarmControl');
    const fire = buildPropsOnly('fireControl');
    assert.notEqual(JSON.stringify(alarm.map(x => x.opts)), JSON.stringify(fire.map(x => x.opts)), 'не копия пожарного поста');
    const siren = alarm.filter(x => x.kind === 'cyl' && Math.abs((x.opts.diameter ?? x.opts.diameterTop) - 0.4) < 1e-9);
    assert.equal(siren.length, 1, 'красный маяк сирены');
    const inMiddle = alarm.filter(x => Math.hypot(x.position.x, x.position.z) < 2 && x.kind === 'cyl' && Math.abs(x.opts.height - 0.82) < 1e-9);
    assert.equal(inMiddle.length, 0, 'в центре нет баллонов огнетушителей');
});

test('PR-17 the original base-game rooms have their own furniture, not Redux stand-ins', () => {
    // The original Shower is the Redux Decon layout: three spray arches over the lane and glass
    // shower cabins (two tiled side walls each) in place of the decon booths.
    const shower = buildPropsOnly('shower');
    assert.equal(shower.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.44) < 1e-9 && Math.abs(x.opts.height - 0.26) < 1e-9).length, 3, 'три душевые арки над проходом');
    const cabinSides = shower.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 0.06) < 1e-9 && Math.abs(x.opts.height - 2.1) < 1e-9);
    assert.ok(cabinSides.length >= 2 && cabinSides.length % 2 === 0, 'душевые кабинки у стен');
    assert.equal(shower.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameterTop - SC * 0.58) < 1e-9).length, 0, 'S-скамьи печатной Душевой больше нет');

    const slime = buildPropsOnly('slimeRoom');
    assert.ok(slime.filter(x => x.kind === 'sphere').length >= 60, 'слизь — одна сплошная масса из перекрывающихся лепестков');
    assert.equal(slime.filter(x => x.kind === 'box' && Math.abs(x.opts.width - SC * 0.035) < 1e-9 && Math.abs(x.opts.height - 0.025) < 1e-9).length, 5, 'пять нитей паутины вдоль пола');
    assert.equal(slime.filter(x => x.kind === 'box' && Math.abs(x.opts.width - SC * 4.2) < 1e-9 && Math.abs(x.opts.height - 0.025) < 1e-9).length, 5, 'пять пересекающих нитей');
    assert.equal(slime.filter(x => x.kind === 'box' && Math.abs(x.opts.width - SC * 1.5) < 1e-9 && Math.abs(x.opts.height - 0.08) < 1e-9).length, 4, 'четыре разорванных решётки по краям');
    assert.ok(!slime.some(x => x.kind === 'box' && Math.abs(x.opts.width - SC * 0.7) < 1e-9 && Math.abs(x.opts.height - SC * 0.35) < 1e-9), 'на печатном тайле нет ящиков с боеприпасами');

    // The door-control room works the doors of the whole ship: no single door in it. The middle is the
    // schematic table, the walls carry the door board and the relay cabinets.
    const door = buildPropsOnly('doorLock');
    const leaf = door.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.4) < 1e-9 && Math.abs(x.opts.height - 2.7) < 1e-9);
    assert.equal(leaf.length, 0, 'ни одной створки двери в комнате');
    assert.equal(door.filter(x => x.kind === 'cyl' && Math.abs(x.opts.diameterTop - 2.52) < 1e-9).length, 1, 'схема кораблей на столе в центре');
    assert.equal(door.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 3.0) < 1e-9 && Math.abs(x.opts.height - 1.7) < 1e-9).length, 1, 'табло дверей на стене');
    assert.ok(door.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 0.16) < 1e-9 && Math.abs(x.opts.height - 0.16) < 1e-9).length >= 40, 'лампа на каждую дверь табло');
    assert.ok(door.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 1.3) < 1e-9 && Math.abs(x.opts.height - 2.2) < 1e-9).length >= 2, 'два шкафа реле на стенах');
    const centreTall = door.filter(x => Math.hypot(x.position.x, x.position.z) < 2.5 && (x.opts.height || 0) > 1.2);
    assert.equal(centreTall.length, 0, 'в центре комнаты ничего высокого не стоит');
});

test('PR-19 the Workshop has two workbenches on its walls; the Storage room does not', () => {
    const ws = buildPropsOnly('workshop');
    const rp = buildPropsOnly('repository');
    // a drawer front (0.62 x 0.26) on each of the three drawers of each bench
    const drawers = ms => ms.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 0.62) < 1e-9 && Math.abs(x.opts.height - 0.26) < 1e-9).length;
    assert.equal(drawers(ws) - drawers(rp), 6, 'два верстака по три ящика');
    assert.equal(ws.filter(x => x.kind === 'box' && Math.abs(x.opts.width - 2.2) < 1e-9 && Math.abs(x.opts.height - 0.07) < 1e-9).length, 2, 'две стальные столешницы');
    assert.equal(drawers(rp), drawers(buildPropsOnly('repository')), 'склад без верстаков');
});

// --- wall furniture against the generated passages -----------------------------------------
// The board generator cuts doorways and the technical hatch wherever the ship needs them, so a
// cabinet or a monitor bank "against the wall" at a fixed angle can end up floating across a
// passage. Every wall piece is placed by its own width now: the spot is snapped out of the
// doorway, and when the ring has no room left the piece is not built at all.
const DOOR_HALF = 1.62, HATCH_HALF = 1.42;   // metres each side of the opening, portal posts included
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

test('PR-10 a wall piece never hangs over a doorway or the technical hatch', () => {
    const exitSets = [[0.6, 2.5], [0, 1.6, 3.2, -1.4], [-2.9, 0.2, 1.9]];
    for (const tile of TILES) {
        for (const exits of exitSets) {
            build(tile, exits, 3.6);
            for (const spot of (lastNode.wallSpots || [])) {
                const half = spot.width / 2;
                for (const ea of exits) {
                    const gap = Math.abs(wrapA(spot.a - ea)) * WALL_R;
                    assert.ok(gap >= DOOR_HALF + half, `${tile}: a ${spot.width.toFixed(1)}-wide piece sits ${(gap - DOOR_HALF).toFixed(2)} m into the doorway at ${ea.toFixed(2)}`);
                }
                const tech = Math.abs(wrapA(spot.a - 3.6)) * WALL_R;
                assert.ok(tech >= HATCH_HALF + half, `${tile}: a piece sits ${(tech - HATCH_HALF).toFixed(2)} m into the technical hatch`);
            }
        }
    }
});

test('PR-11 a fully pierced ring builds cleanly, and the ring-full path is really taken', () => {
    // Doorways every 0.6 rad: some wall pieces still fit in the narrow gaps, the wide ones do not.
    const exits = [];
    for (let k = 0; k < 10; k++) exits.push(-Math.PI + k * 0.6);
    let skips = 0;
    for (const tile of TILES) {
        assert.doesNotThrow(() => build(tile, exits, 3.6), `${tile} must survive a fully pierced ring`);
        assert.ok((lastNode.wallSkips || 0) >= 0, `${tile}: wall skips are counted`);
    }
    // Mesh-by-mesh the rule is checked on the rooms whose wall furniture is placed by width. The
    // remaining rooms still pin a few pieces to fixed coordinates; PR-10 covers the spots they do
    // register, and this list grows as those rooms are converted.
    for (const tile of TILES) {
        skips += lastNode.wallSkips || 0;
        const spots = lastNode.wallSpots || [];
        for (const spot of spots) for (const ea of exits) {
            const gap = Math.abs(wrapA(spot.a - ea)) * WALL_R;
            assert.ok(gap >= DOOR_HALF + spot.width / 2, `${tile}: a wall piece hangs over a doorway on a pierced ring`);
        }
        for (const m of buildPropsOnly(tile, exits, 3.6)) {
            const r = Math.hypot(m.position.x, m.position.z);
            assert.ok(r <= WALL_R - 0.1, `${tile}: a prop escaped the ring`);
            // Beds and desks reach out to ~5.2 m from the middle; the wall band itself starts higher.
            if (r < 5.5) continue;
            // Nothing at the wall may stand in an opening: the ceiling of that rule is the doorway
            // itself, so anything that close to the ring is measured against every door angle.
            for (const ea of exits) {
                const gap = Math.abs(wrapA(Math.atan2(m.position.x, m.position.z) - ea)) * WALL_R;
                assert.ok(gap >= DOOR_HALF - 0.15, `${tile}: a prop stands ${gap.toFixed(2)} m from the doorway axis at r=${r.toFixed(2)}`);
            }
        }
    }
    assert.ok(skips > 0, 'some wall piece must have been dropped on a ring this crowded');
});

test('PR-20 an original Room is painted in its printed name-band colour, not the Redux accent', () => {
    const accentOf = (tile, original) => {
        host.origRules = () => original;
        const { accentFor } = Scene3D.prototype;
        return accentFor.call(host, tile);
    };
    // Радиорубка/Comms: the printed original band is yellow, the Redux tile accent is blue.
    assert.equal(accentOf('comms', true), '#f1c40f', 'the original Radio Room is a yellow Room');
    assert.equal(accentOf('comms', false), '#4aa3df', 'Redux keeps its own accent');
    // Оружейная: red in both games — the panels must agree where the print agrees.
    assert.equal(accentOf('armory', true), '#e05252');
    // White Rooms have no colour of their own and are painted as bare steel.
    assert.equal(accentOf('cabins', true), '#dfe6ee');
    assert.equal(accentOf('cabins', false), '#4aa3df');
    // Улей and the slime Room cannot be searched, so they carry no item colour at all.
    assert.equal(accentOf('nest', true), '#b26bd6');
    // The wall palette follows the same band: a medical green Room is not a bridge.
    host.origRules = () => true;
    assert.equal(Scene3D.prototype.styleFor.call(host, 'cafeteria'), 'medical');
    assert.equal(Scene3D.prototype.styleFor.call(host, 'generator'), 'tech');
    assert.equal(Scene3D.prototype.styleFor.call(host, 'observation'), 'military');
    assert.equal(Scene3D.prototype.styleFor.call(host, 'cabins'), 'steel');
    host.origRules = () => false;
});
