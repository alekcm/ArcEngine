import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { disposeOwned } from '../client/scene-resources.mjs';
const B = createRequire(import.meta.url)('../../libs/babylon.js');

test('replacing textured figures releases their meshes, materials and textures', () => {
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    void scene.defaultMaterial;
    const baseline = { materials: scene.materials.length, textures: scene.textures.length };
    for (let i = 0; i < 10; i++) {
        const root = new B.TransformNode('figure', scene);
        const mesh = B.MeshBuilder.CreateBox('figure-mesh', {}, scene); mesh.parent = root;
        const material = new B.StandardMaterial('figure-material', scene);
        material.diffuseTexture = new B.Texture(null, scene);
        mesh.material = material;
        disposeOwned(root);
        assert.equal(scene.meshes.length, 0);
        assert.equal(scene.materials.length, baseline.materials);
        assert.equal(scene.textures.length, baseline.textures);
    }
    scene.dispose(); engine.dispose();
});
