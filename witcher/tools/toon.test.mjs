import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { objToMesh } from './obj.mjs';

const require = createRequire(import.meta.url);
globalThis.BABYLON = require('../../libs/babylon.js');
const { inkMini, INK } = await import('../client/toon.js');

test('miniatures use waha crease edges rather than a silhouette effect', () => {
    const B = globalThis.BABYLON;
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const mesh = B.MeshBuilder.CreateBox('miniature', {}, scene);
    inkMini(mesh, 0.95);
    assert.ok(mesh.edgesRenderer);
    assert.equal(mesh.edgesWidth, 2.5 * 20 / 27 * 0.95);
    assert.deepEqual(mesh.edgesColor.asArray(), [0x17 / 255, 0x17 / 255, 0x17 / 255, 1]);
    assert.equal(INK.angle, 25);
    assert.equal(scene.effectLayers.length, 0);
    // A cube's twelve sharp edges are present, not just its camera-facing silhouette.
    assert.equal(mesh.edgesRenderer._linesIndices.length, 12 * 6);
    scene.dispose(); engine.dispose();
});

// The smooth source geometry is the reason waha's 40° threshold looked almost uninked.
test('Witcher model receives ink on its internal creases', () => {
    const B = globalThis.BABYLON;
    const data = objToMesh(readFileSync(new URL('../../Witcher/Ведьмаки/Волк.obj', import.meta.url), 'utf8'), { targetTris: 40000 });
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const mesh = new B.Mesh('wolf', scene);
    const vertices = new B.VertexData();
    vertices.positions = data.p; vertices.indices = data.i; vertices.applyToMesh(mesh);
    mesh.enableEdgesRendering(Math.cos(40 * Math.PI / 180), true);
    const wahaEdges = mesh.edgesRenderer._linesIndices.length;
    mesh.disableEdgesRendering();
    inkMini(mesh, 0.95);
    assert.ok(mesh.edgesRenderer._linesIndices.length > wahaEdges * 2);
    scene.dispose(); engine.dispose();
});
