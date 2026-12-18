import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.BABYLON = require('../../libs/babylon.js');
const { toonMaterial } = await import('../client/toon.js');

test('miniature ink is applied to surface creases, not as a silhouette or triangle edges', () => {
    const B = globalThis.BABYLON;
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const mini = toonMaterial(scene, 'mini', '#8a6a4a', null, true);
    const board = toonMaterial(scene, 'board', '#ffffff');
    const miniDefines = {}, boardDefines = {};
    mini.arcToon.prepareDefines(miniDefines);
    board.arcToon.prepareDefines(boardDefines);
    assert.equal(miniDefines.ARCINK, true);
    assert.equal(boardDefines.ARCINK, false);
    assert.match(mini.arcToon.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_FOG, /dFdx\(normalW\)/);
    assert.equal(scene.effectLayers.length, 0);
    scene.dispose(); engine.dispose();
});
