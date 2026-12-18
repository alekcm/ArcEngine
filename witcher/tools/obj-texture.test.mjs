import { test } from 'node:test';
import assert from 'node:assert/strict';
import { objToTexturedMesh } from './obj.mjs';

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
