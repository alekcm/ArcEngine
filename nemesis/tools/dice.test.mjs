// dice.test.mjs — the labels on the big die in the middle of the table.
//   node --test nemesis/tools/dice.test.mjs
// The numbers on the combat die came out upside down and tilted: "right" was taken from an arbitrary
// vertex of the face, and the basis was crossed in the wrong order. On screen the D10 lay on its side
// with the underlined 6/9 reading as an upside-down 9. These tests build the real die geometry with
// the Babylon that the repo ships and check the axes of every label plane:
//   * the triple (right, up, -normal) is a rotation, not a mirror — a mirrored basis flips glyphs;
//   * "up" of the text points up in the world on every face that is not the top/bottom one.
// A later regression culled the front of the D10 and rendered the far-side label instead: a roll
// of 4 visibly showed a 6. The landing tests below also trace through the real meshes and culling.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// The client loads Babylon as a global; these tests give it the same global in a sandbox.
const noop = () => {};
// A canvas 2D context is only a recorder here: every drawing call is a no-op, and individual
// tests swap `fillText` / `fillRect` to see what the faces print.
const canvasContext = {
    clearRect: noop, fillRect: noop, fillText: noop, strokeText: noop, measureText: () => ({ width: 40 }),
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop, setTransform: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arc: noop, arcTo: noop,
    ellipse: noop, bezierCurveTo: noop, quadraticCurveTo: noop, fill: noop, stroke: noop,
    setLineDash: noop, createLinearGradient: () => ({ addColorStop: noop }),
};
const el = () => ({
    style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild: noop, removeChild: noop, getContext: () => canvasContext, addEventListener: noop, removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setAttribute: noop, getAttribute: () => null, focus: noop, width: 800, height: 600, clientWidth: 800, clientHeight: 600,
});
const doc = {
    createElement: el, createElementNS: el, documentElement: el(), body: el(), addEventListener: noop, removeEventListener: noop,
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: el(),
    fonts: { add: noop, ready: Promise.resolve() },
};
const sandbox = {
    document: doc,
    navigator: { userAgent: 'node', platform: 'node', maxTouchPoints: 0, language: 'ru' },
    location: { href: 'http://localhost/', protocol: 'http:' },
    performance: { now: () => Date.now() },
    requestAnimationFrame: cb => setTimeout(cb, 16), cancelAnimationFrame: noop,
    addEventListener: noop, removeEventListener: noop,
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    localStorage: { getItem: () => null, setItem: noop },
    setTimeout, clearTimeout, setInterval, clearInterval, URL, URLSearchParams, ArrayBuffer, Uint8Array,
    Blob: class { }, HTMLElement: class { }, Image: class { }, WebGLRenderingContext: class { },
    AudioContext: class {
        constructor() { this.destination = {}; this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; }
    },
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
const babylonSource = fs.readFileSync(new URL('../../libs/babylon.js', import.meta.url), 'utf8');
vm.runInContext(babylonSource, vm.createContext(sandbox), { filename: 'babylon.js' });
const B = sandbox.BABYLON;
assert.ok(B && B.MeshBuilder, 'Babylon loaded');

// dice.js imports sound.js, which touches localStorage when it loads
globalThis.window = sandbox;
globalThis.localStorage = sandbox.localStorage;
const { d10Faces, d10FaceVertexData, extractFaces, DiceUI } = await import('../client/dice.js');
const { NOISE_DIE, COMBAT_DIE, BLUE_DIE } = await import('../shared/engine/core.mjs');

const engine = new B.NullEngine();
const scene = new B.Scene(engine);

/** The D12 uses extracted facets; each D10 facet is authored explicitly and textured in-place. */
function faces(kind) {
    if (kind !== 'noise') return d10Faces(kind);
    const body = B.MeshBuilder.CreatePolyhedron('d12', { type: 2, size: 0.62 }, scene);
    body.convertToFlatShadedMesh();
    return extractFaces(body);
}

const near = (a, b, eps = 1e-4) => Math.abs(a - b) <= eps;

test('DICE-01: the D12 has twelve faces and the D10 ten', () => {
    assert.equal(faces('noise').length, 12);
    assert.equal(faces('combat').length, 10);
});

test('DICE-02: every label basis is a rotation, not a mirror', () => {
    for (const kind of ['noise', 'combat']) {
        for (const [i, f] of faces(kind).entries()) {
            // unit, orthogonal
            assert.ok(near(f.right.length(), 1), kind + ' face ' + i + ': right is not unit');
            assert.ok(near(f.up.length(), 1), kind + ' face ' + i + ': up is not unit');
            assert.ok(Math.abs(f.right.dot(f.normal)) < 1e-3, kind + ' face ' + i + ': right is not in the face');
            assert.ok(Math.abs(f.up.dot(f.normal)) < 1e-3, kind + ' face ' + i + ': up is not in the face');
            assert.ok(Math.abs(f.right.dot(f.up)) < 1e-3, kind + ' face ' + i + ': right and up are not perpendicular');
            // the same basis makeDie() hands to Matrix.FromXYZAxesToRef
            const det = B.Vector3.Dot(f.right, B.Vector3.Cross(f.up, f.normal.scale(-1)));
            assert.ok(det > 0.9, kind + ' face ' + i + ': the label basis is mirrored (det ' + det.toFixed(3) + ')');
        }
    }
});

test('DICE-03: the numbers stand upright on every side face', () => {
    for (const kind of ['noise', 'combat']) {
        for (const [i, f] of faces(kind).entries()) {
            if (Math.abs(f.normal.y) > 0.92) continue;      // top / bottom face: "up" is not the world up
            assert.ok(f.up.y > 0.15, kind + ' face ' + i + ': the label is printed upside down (up.y ' + f.up.y.toFixed(3) + ')');
        }
        const top = faces(kind).filter(f => Math.abs(f.normal.y) > 0.92);
        for (const f of top) assert.ok(Math.abs(f.up.y) < 0.5, kind + ': the top/bottom label should lie flat in the face');
    }
});

function rotateVector(v, q) {
    const u = new B.Vector3(q.x, q.y, q.z);
    const uv = B.Vector3.Cross(u, v), uuv = B.Vector3.Cross(u, uv);
    return v.add(uv.scale(2 * q.w)).add(uuv.scale(2));
}

test('DICE-04: the new D10 pose faces the result toward the camera with its glyph upright', () => {
    const up = new B.Vector3(0, 1, 0);
    for (const kind of ['combat', 'blue']) {
        for (const [i, f] of faces(kind).entries()) {
            const pose = DiceUI.prototype.targetFor(f);
            const normal = rotateVector(f.normal, pose);
            assert.ok(Math.abs(normal.x) < 1e-4 && Math.abs(normal.y) < 1e-4 && normal.z < -0.999,
                kind + ' face ' + i + ': the complete printed face points toward the camera');
            assert.ok(B.Vector3.Dot(rotateVector(f.up, pose), up) > 0.999,
                kind + ' face ' + i + ': the glyph remains upright');
            const bodyUp = rotateVector(new B.Vector3(0, 1, 0), pose);
            assert.ok(bodyUp.y > 0.7 && Math.abs(bodyUp.z) > 0.6,
                kind + ' face ' + i + ': the body visibly leans instead of staying in the old vertical pose');
        }
    }
});

function idlePose(die, time) {
    const root = { position: { y: 0 }, scaling: { setAll() {} }, rotationQuaternion: null };
    DiceUI.prototype.tick.call({ cur: () => ({ root }), die, t: time, idle: true, anim: null });
    return root.rotationQuaternion;
}

test('DICE-05: an idle combat D10 yaws without tipping its body axis', () => {
    for (const die of ['combat', 'blue']) {
        const q = idlePose(die, 1.3);
        const bodyUp = rotateVector(new B.Vector3(0, 1, 0), q);
        assert.ok(Math.abs(bodyUp.x) < 1e-4 && Math.abs(bodyUp.y - 1) < 1e-4 && Math.abs(bodyUp.z) < 1e-4,
            die + ': the D10 remains upright while turning');
    }
});

test('DICE-06: polar D12 faces still get a finite camera-facing landing pose', () => {
    const forward = new B.Vector3(0, 0, -1);
    for (const [i, f] of faces('noise').entries()) {
        const pose = DiceUI.prototype.targetFor(f);
        const normal = rotateVector(f.normal, pose);
        assert.ok([pose.x, pose.y, pose.z, pose.w].every(Number.isFinite), 'D12 face ' + i + ': finite pose');
        assert.ok(B.Vector3.Dot(normal, forward) > 0.999, 'D12 face ' + i + ': result still points at the camera');
    }
});

test('DICE-07: each new attack face is an outward kite with centered UVs and the full die distribution', () => {
    const expected = {
        combat: ['crit', '2', '3', '3', '4', '4', '5', '5', '5', '6'],
        blue: ['crit', '2', '2', '3', '3', '3', '4', '4', '5', '6'],
    };
    const turn = Math.PI * 2;
    const yaw = f => ((Math.PI - Math.atan2(f.normal.x, f.normal.z)) % turn + turn) % turn;
    for (const kind of ['combat', 'blue']) {
        const fs = faces(kind);
        assert.deepEqual(fs.map(f => f.value), expected[kind], kind + ': preserve every die face and probability');
        for (const [i, face] of fs.entries()) {
            const data = d10FaceVertexData(face);
            assert.equal(data.positions.length, 12, kind + ' face ' + i + ': four explicit vertices');
            assert.equal(data.indices.length, 6, kind + ' face ' + i + ': two kite triangles');
            assert.equal(data.uvs.length, 8, kind + ' face ' + i + ': one in-face texture coordinate per vertex');
            const avgU = data.uvs.filter((_, j) => j % 2 === 0).reduce((a, b) => a + b, 0) / 4;
            const avgV = data.uvs.filter((_, j) => j % 2 === 1).reduce((a, b) => a + b, 0) / 4;
            assert.ok(Math.abs(avgU - 0.5) < 1e-5 && Math.abs(avgV - 0.5) < 1e-5,
                kind + ' face ' + i + ': glyph UV origin is the face center');
            const horizontalUvCorrelation = face.vertices.reduce((sum, vertex, j) => {
                const right = B.Vector3.Dot(vertex.subtract(face.center), face.right);
                return sum + right * (data.uvs[j * 2] - 0.5);
            }, 0);
            const verticalUvCorrelation = face.vertices.reduce((sum, vertex, j) => {
                const up = B.Vector3.Dot(vertex.subtract(face.center), face.up);
                return sum + up * (data.uvs[j * 2 + 1] - 0.5);
            }, 0);
            assert.ok(horizontalUvCorrelation > 0 && verticalUvCorrelation > 0,
                kind + ' face ' + i + ': the front-facing glyph must not be mirrored');
            for (let t = 0; t < data.indices.length; t += 3) {
                const at = index => new B.Vector3(data.positions[index * 3], data.positions[index * 3 + 1], data.positions[index * 3 + 2]);
                const a = at(data.indices[t]), b = at(data.indices[t + 1]), c = at(data.indices[t + 2]);
                const normal = B.Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
                assert.ok(B.Vector3.Dot(normal, face.normal) > 0.999,
                    kind + ' face ' + i + ': triangle winding faces outward');
            }
            const gap = (yaw(fs[(i + 1) % fs.length]) - yaw(face) + turn) % turn;
            assert.ok(gap > 0.1 && gap < 1.5, kind + ': faces are ordered around the spin axis');
        }
    }
});

test('DICE-08: each attack label is baked into its own rigid face mesh', () => {
    const root = new B.TransformNode('test_d10_root', scene);
    const die = DiceUI.prototype.makeAttackDie.call({}, scene, 'combat', root);
    const meshes = die.body.getChildMeshes();
    assert.equal(meshes.length, 10, 'the attack die is exactly ten kite faces');
    assert.equal(die.faces.length, 10);
    for (const [i, face] of die.faces.entries()) {
        assert.equal(face.mesh.parent, die.body, 'face ' + i + ' is part of the same rigid die body');
        assert.ok(face.mesh.material.diffuseTexture, 'face ' + i + ' carries its printed material');
        assert.equal(face.mesh.getTotalVertices(), 4, 'face ' + i + ' has no separate floating label plane');
        assert.equal(face.mesh.getIndices().length, 6, 'face ' + i + ' is one quad');
    }
});

/** A known front-facing Babylon primitive defines the renderer's winding convention in this scene.
 *  A triangle with the opposite sideOrientation must have the opposite winding to be visible. */
function cameraCullReference(scene, camera) {
    const plane = B.MeshBuilder.CreatePlane('cull_reference', { size: 1 }, scene);
    const p = plane.getVerticesData(B.VertexBuffer.PositionKind), indices = plane.getIndices();
    const vertex = i => new B.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const a = vertex(indices[0]), b = vertex(indices[1]), c = vertex(indices[2]);
    const sign = Math.sign(B.Vector3.Dot(B.Vector3.Cross(b.subtract(a), c.subtract(a)), camera.subtract(a)));
    const orientation = plane.sideOrientation;
    plane.dispose();
    assert.notEqual(sign, 0, 'the reference plane is facing the camera');
    return { sign, orientation };
}

/** Trace the camera ray through the printed face, honoring each actual mesh's culling setting.
 *  This catches the inside-out hull: without culling the front face the ray would always hit it,
 *  even though WebGL instead displays an unrelated face from the far side of the die. */
function visibleAttackFace(die, target, camera, reference) {
    const targetMatrix = target.mesh.computeWorldMatrix(true);
    // Stay just off the diagonal between the two triangles, but inside the printed glyph area.
    const point = target.center.add(target.right.scale(target.inradius * 0.05));
    const aimedAt = B.Vector3.TransformCoordinates(point, targetMatrix);
    const ray = new B.Ray(camera, aimedAt.subtract(camera).normalize());
    const hits = [];
    for (const face of die.faces) {
        const mesh = face.mesh, matrix = mesh.computeWorldMatrix(true);
        const p = mesh.getVerticesData(B.VertexBuffer.PositionKind), indices = mesh.getIndices();
        const vertex = i => B.Vector3.TransformCoordinates(new B.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), matrix);
        const orientation = mesh.material.sideOrientation ?? mesh.sideOrientation;
        const frontSign = orientation === reference.orientation ? reference.sign : -reference.sign;
        for (let t = 0; t < indices.length; t += 3) {
            const a = vertex(indices[t]), b = vertex(indices[t + 1]), c = vertex(indices[t + 2]);
            const hit = ray.intersectsTriangle(a, b, c);
            if (!hit || hit.distance < 0) continue;
            const sign = Math.sign(B.Vector3.Dot(B.Vector3.Cross(b.subtract(a), c.subtract(a)), camera.subtract(a)));
            if (!mesh.material.backFaceCulling || sign === frontSign) hits.push({ face, distance: hit.distance });
        }
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits[0] && hits[0].face;
}

function makeTestUI(scene) {
    const ui = Object.assign(Object.create(DiceUI.prototype), {
        el: el(), title: {}, hint: {}, hideTimer: null, anim: null, idle: false, t: 0, die: 'noise',
    });
    ui.dice = Object.fromEntries(['noise', 'combat', 'blue'].map(kind => [kind, ui.makeDie(scene, kind)]));
    return ui;
}

test('DICE-09: every attack result shows the rolled face instead of a culled front and the far side', () => {
    const audio = sandbox.AudioContext;
    sandbox.AudioContext = undefined; // land() plays a sound; these tests only exercise the display.
    try {
        const ui = makeTestUI(scene);
        const camera = new B.Vector3(0, 0, -4.6); // DiceUI.init3d() camera position
        const reference = cameraCullReference(scene, camera);
        for (const [kind, values] of Object.entries({ combat: COMBAT_DIE, blue: BLUE_DIE })) {
            const die = ui.dice[kind];
            assert.deepEqual(die.faces.map(f => f.value), values.map(String), kind + ': matches server faces');
            // Begin with the screenshot's 4: the old mesh rendered its far-side 6 instead.
            for (const value of [4, ...new Set(values.filter(v => v !== 4))]) {
                ui.land({ die: kind, value }, 'Алекс');
                ui.clearHide();
                ui.tick();
                const target = die.faces.find(f => f.value === String(value));
                assert.ok(target, kind + ': server value has a printed face: ' + value);
                const visible = visibleAttackFace(die, target, camera, reference);
                assert.equal(visible && visible.value, String(value), kind + ': visible face for result ' + value);
                assert.equal(ui.hint.textContent, 'Результат: ' + (value === 'crit' ? 'КРИТ' : value));
            }
            // Also cover duplicate faces, which land() does not currently select but are seen in a spin.
            for (const face of die.faces) {
                die.root.rotationQuaternion = ui.targetFor(face);
                const visible = visibleAttackFace(die, face, camera, reference);
                assert.equal(die.faces.indexOf(visible), die.faces.indexOf(face), kind + ': each printed face is visible from outside');
            }
        }
    } finally {
        sandbox.AudioContext = audio;
    }
});

test('DICE-10: the noise die still lands on every server value and shows the matching result text', () => {
    const audio = sandbox.AudioContext;
    sandbox.AudioContext = undefined;
    try {
        const ui = makeTestUI(scene);
        const die = ui.dice.noise;
        assert.deepEqual(die.faces.map(f => f.value), NOISE_DIE.map(String), 'matches server faces');
        const text = { silence: 'Тишина', danger: 'Опасность', encounter: 'Встреча' };
        for (const value of new Set(NOISE_DIE)) {
            ui.land({ die: 'noise', value }, 'Алекс');
            ui.clearHide();
            const face = die.faces.find(f => f.value === String(value));
            assert.ok(face, 'server value has a printed face: ' + value);
            const normal = rotateVector(face.normal, die.root.rotationQuaternion);
            const up = rotateVector(face.up, die.root.rotationQuaternion);
            assert.ok(B.Vector3.Dot(normal, new B.Vector3(0, 0, -1)) > 0.999, 'noise result faces the camera');
            assert.ok(B.Vector3.Dot(up, new B.Vector3(0, 1, 0)) > 0.999, 'noise glyph is upright');
            assert.equal(ui.hint.textContent, 'Результат: ' + (text[value] || value));
        }
    } finally {
        sandbox.AudioContext = audio;
    }
});

test('DICE-11: the textures print numbers, and paint the Critical, the claws and the cross', () => {
    const drawText = canvasContext.fillText, drawRect = canvasContext.fillRect;
    const drawArc = canvasContext.arc, drawFill = canvasContext.fill, drawBezier = canvasContext.bezierCurveTo;
    const drawn = []; let underlines = 0, arcs = 0, fills = 0, curves = 0;
    canvasContext.fillText = glyph => drawn.push(glyph);
    canvasContext.fillRect = (x, y, w, h) => { if (x === 44 && y === 112 && w === 40 && h === 6) underlines++; };
    canvasContext.arc = () => { arcs++; };
    canvasContext.fill = () => { fills++; };
    canvasContext.bezierCurveTo = () => { curves++; };
    try {
        makeTestUI(scene);
        // Skulls (Critical), the Danger claws and the Silence cross are drawn with paths, not glyphs.
        const glyph = value => value === 'silence' || value === 'danger' || value === 'crit' ? '' : String(value);
        const expected = [NOISE_DIE, COMBAT_DIE, BLUE_DIE].flatMap(values => values.map(glyph).filter(Boolean));
        assert.deepEqual(drawn, expected, 'every number prints itself; silence, Danger and Critical are drawn');
        assert.equal(underlines, 2, 'the 6 is underlined on both combat dice');
        assert.equal(drawn.includes('☠'), false, 'no emoji skull is left on the die');
    } finally {
        canvasContext.fillText = drawText;
        canvasContext.fillRect = drawRect;
        canvasContext.arc = drawArc;
        canvasContext.fill = drawFill;
        canvasContext.bezierCurveTo = drawBezier;
    }
});

test('DICE-12: attack face culling follows Babylon when the scene uses right-handed coordinates', () => {
    const rightScene = new B.Scene(engine);
    rightScene.useRightHandedSystem = true;
    try {
        const ui = Object.create(DiceUI.prototype);
        const camera = new B.Vector3(0, 0, -4.6);
        const reference = cameraCullReference(rightScene, camera);
        for (const kind of ['combat', 'blue']) {
            const die = ui.makeDie(rightScene, kind);
            for (const face of die.faces) {
                die.root.rotationQuaternion = ui.targetFor(face);
                const visible = visibleAttackFace(die, face, camera, reference);
                assert.equal(die.faces.indexOf(visible), die.faces.indexOf(face), kind + ': the outside face is rendered');
            }
        }
    } finally {
        rightScene.dispose();
    }
});

test('DICE-13: the noise D10 matches the server die and lands on every value', () => {
    const audio = sandbox.AudioContext;
    sandbox.AudioContext = undefined;
    try {
        // The claw-mark face is drawn with canvas paths; the shared stub only knows rects/text.
        for (const m of ['beginPath', 'moveTo', 'quadraticCurveTo', 'stroke']) canvasContext[m] = canvasContext[m] || noop;
        const ui = makeTestUI(scene);
        const die = ui.dice.noise;
        assert.deepEqual(die.faces.map(f => f.value), NOISE_DIE.map(String), 'matches server faces');
        assert.equal(die.faces.length, 10, 'a d10, never a d12');
        assert.ok(!die.faces.some(f => f.value === 'encounter'), 'no Encounter face on any side');
        const text = { silence: 'Тишина', danger: 'Опасность' };
        for (const value of new Set(NOISE_DIE)) {
            ui.land({ die: 'noise', value }, 'Алекс');
            ui.clearHide();
            assert.equal(ui.hint.textContent, 'Результат: ' + (text[value] || value));
        }
    } finally {
        sandbox.AudioContext = audio;
    }
});

test('DICE-14: the classic Battle cube prints the publisher symbols, not drawn claws', async () => {
    // The six faces of the original Battle die are printed on the publisher's sheet; the symbols were
    // cut out of it into client/art/dice and are drawn onto the cube. The empty miss face has nothing
    // printed on it and must stay bare red, so exactly five symbols reach the six faces.
    const dir = new URL('../client/art/dice/', import.meta.url);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.png')).sort();
    assert.deepEqual(files, ['orig-arc-a.png', 'orig-arc-b.png', 'orig-double-arc.png', 'orig-double-target.png', 'orig-target.png']);
    for (const f of files) {
        const png = fs.readFileSync(new URL(f, dir));
        assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG', f + ' is a PNG');
        assert.equal(png.readUInt32BE(16), 128, f + ': a face texture is 128 px wide');
        assert.equal(png.readUInt32BE(20), 128, f + ': a face texture is 128 px tall');
        assert.ok(png.length > 2000, f + ' is not an empty picture');
    }
    const realImage = sandbox.Image;
    const drawn = [];
    const realDraw = canvasContext.drawImage;
    class SheetImage {
        constructor() { this.onload = null; this.onerror = null; }
        set src(v) { this._src = v; if (this.onload) this.onload(); }
        get src() { return this._src; }
    }
    canvasContext.drawImage = (img, x, y, w, h) => drawn.push([img && img.src, x, y, w, h]);
    sandbox.Image = SheetImage;
    try {
        const ui = makeTestUI(scene);
        const cube = ui.makeDie(scene, 'combatOriginal');
        assert.deepEqual(cube.faces.map(f => f.value), ['miss', 'small', 'small', 'adult', 'one', 'two']);
        assert.equal(drawn.length, 5, 'five printed faces and one bare miss face: ' + drawn.map(d => d[0]).join(','));
        assert.deepEqual(drawn.map(d => String(d[0]).split('/').pop()),
            ['orig-arc-a.png', 'orig-arc-b.png', 'orig-double-arc.png', 'orig-target.png', 'orig-double-target.png'],
            'face order matches ORIGINAL_FACES');
        for (const [, x, y, w, h] of drawn) {
            assert.deepEqual([x, y, w, h], [0, 0, 128, 128], 'a symbol covers its whole face');
        }
    } finally {
        canvasContext.drawImage = realDraw;
        sandbox.Image = realImage;
    }
    // No hand-drawn fallback survives on the cube once the sheet is in: the claw strokes and the
    // painted skull belong to the other dice only.
    const source = fs.readFileSync(new URL('../client/dice.js', import.meta.url), 'utf8');
    assert.match(source, /const ORIGINAL_ART = \[\s*'', 'orig-arc-a\.png', 'orig-arc-b\.png', 'orig-double-arc\.png', 'orig-target\.png', 'orig-double-target\.png',\s*\]/);
    assert.match(source, /if \(kind === 'combatOriginal'\) \{\s*const img = dieArt\(ORIGINAL_ART\[i % ORIGINAL_ART\.length\]\)/);
});

test('DICE-16: the classic Battle cube loads the printed sheet, and no face is ever a word', () => {
    // The table saw «one» printed on the red cube. Two faults, one picture: every other art path in
    // the client is absolute ('/client/art/…'), this one was relative, so from the page at /client/
    // the cut-outs were requested as /client/client/art/… and never arrived. With the sheet missing,
    // the fallback for the «one target» / «two targets» faces was `String(value)` — the words one and
    // two in Arial. The printed faces are crosshair targets, so the fallback draws a target (or two).
    const source = fs.readFileSync(new URL('../client/dice.js', import.meta.url), 'utf8');
    assert.match(source, /const ART_DIR = '\/client\/art\/dice\/';/, 'an absolute path, like every other art');
    assert.ok(!/ART_DIR = 'client\//.test(source), 'no relative art path is left');
    // The glyph of a die face is a digit or nothing at all: a face without a number is painted.
    assert.match(source, /if \(v === 'one' \|\| v === 'two'\) return '';/);
    assert.match(source, /face\.value === 'one' \|\| face\.value === 'two'/, 'the two target faces are painted');
    assert.match(source, /paintTarget\(ctx, 64, 64, 46/, 'one target');
    assert.match(source, /paintTarget\(ctx, 44, 44, 30.*paintTarget\(ctx, 88, 88, 30/s, 'two targets');
    // And in the die itself: no word reaches the canvas, whatever the sheet does.
    const drawText = canvasContext.fillText;
    const words = [];
    canvasContext.fillText = text => { if (/[a-zA-Z]/.test(String(text))) words.push(text); };
    try {
        const ui = Object.create(DiceUI.prototype);
        const cube = ui.makeDie(scene, 'combatOriginal');
        assert.deepEqual(cube.faces.map(f => f.value), ['miss', 'small', 'small', 'adult', 'one', 'two']);
        assert.deepEqual(words, [], 'not one latin word is printed on a die face');
    } finally {
        canvasContext.fillText = drawText;
    }
});

test('DICE-15: the caption under the cube says hit or miss, never which intruder it hurts', () => {
    // «1 рана (Личинка/Ползун/Охотник)» under the cube made the player read a rule table on the die.
    // The caption is the throw itself now: hit or miss, and the wounds that face deals.
    const audio = sandbox.AudioContext;
    sandbox.AudioContext = undefined;
    try {
        const ui = makeTestUI(scene);
        const captions = {
            miss: 'Промах', small: 'Попадание · 1 рана', adult: 'Попадание · 1 рана',
            one: 'Попадание · 1 рана', two: 'Попадание · 2 раны',
        };
        for (const [value, want] of Object.entries(captions)) {
            ui.land({ die: 'combatOriginal', value }, 'Алекс');
            ui.clearHide();
            assert.equal(ui.hint.textContent, 'Результат: ' + want, value + ': ' + ui.hint.textContent);
        }
        assert.ok(!Object.values(captions).some(t => /Личинка|Ползун|Охотник/.test(t)));
    } finally {
        sandbox.AudioContext = audio;
    }
    const source = fs.readFileSync(new URL('../client/dice.js', import.meta.url), 'utf8')
        .split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
    assert.ok(!/Личинка|Ползун|Охотник/.test(source), 'no target list left in the code of the die');
});
