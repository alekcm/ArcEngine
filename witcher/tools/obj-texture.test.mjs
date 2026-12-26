import { test } from 'node:test';
import assert from 'node:assert/strict';
import { objToTexturedMesh, usesPaintTexture } from './obj.mjs';

test('textured OBJ retains UV seams, normals and triangle winding', () => {
    const obj = `v 0 0 0\nv 2 0 0\nv 0 2 0\nvt 0 0\nvt 1 0\nvt 0 1\nvt .5 .5\nvn 0 0 1\nf 1/1/1 2/2/1 3/3/1\nf 1/4/1 3/3/1 2/2/1`;
    const mesh = objToTexturedMesh(obj);
    assert.equal(mesh.i.length, 6);
    assert.equal(mesh.p.length / 3, 4);
    assert.deepEqual(mesh.uv.slice(0, 2), [0, 0]);
    assert.deepEqual(mesh.uv.slice(6, 8), [0.5, 0.5]);
    assert.equal(mesh.n.length, mesh.p.length);
    assert.equal(mesh.w, 1);
});

test('missing UVs fall back to the non-textured importer', () => {
    assert.equal(objToTexturedMesh('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3'), null);
});

test('relative OBJ indices are resolved at each face, not after later vertices', () => {
    const obj = `v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nf -3/-3 -2/-2 -1/-1\nv 999 999 999`;
    const mesh = objToTexturedMesh(obj);
    assert.deepEqual(mesh.uv, [0, 0, 1, 0, 0, 1]);
    assert.notEqual(mesh.p[0], mesh.p[3]);
});

test('only meshes whose UVs match the supplied photos take the paint texture', () => {
    // The witcher and mage miniature OBJs have no atlas for Witcher/Материалы: a photo painted them
    // in random fragments, so every school looked the same grey patchwork. They are colour-tinted.
    for (const key of ['w-wolf', 'w-cat', 'w-viper', 'w-gear', 'w-alzur', 'w-gehira']) assert.equal(usesPaintTexture(key), false, key);
    for (const key of ['MON-07', 'LEG-FIEND', 'DAGON', 'SHIP']) assert.equal(usesPaintTexture(key), true, key);
});
