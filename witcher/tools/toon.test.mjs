import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.BABYLON = require('../../libs/babylon.js');
const { toonMaterial } = await import('../client/toon.js');

test('toon materials do not add any ink or outline', () => {
    const B = globalThis.BABYLON;
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const mat = toonMaterial(scene, 'mini', '#8a6a4a');
    const code = Object.values(mat.arcToon.getCustomCode('fragment')).join('\n');
    assert.doesNotMatch(code, /ARCINK|dFdx\(normalW\)/);
    assert.equal(scene.effectLayers.length, 0);
    scene.dispose(); engine.dispose();
});
