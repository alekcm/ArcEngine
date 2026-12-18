import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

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
    assert.equal(mesh.edgesWidth, 20 / 27 * 0.95);
    assert.deepEqual(mesh.edgesColor.asArray(), [0x17 / 255, 0x17 / 255, 0x17 / 255, 1]);
    assert.equal(INK.angle, 40);
    assert.equal(scene.effectLayers.length, 0);
    // A cube's twelve sharp edges are present, not just its camera-facing silhouette.
    assert.equal(mesh.edgesRenderer._linesIndices.length, 12 * 6);
    scene.dispose(); engine.dispose();
});
