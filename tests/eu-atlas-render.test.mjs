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
