import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { INTRUDER_NAMES } from '../shared/data/cards.mjs';
// Client assets resolve against this test file, not the process CWD.
const asset = p => fileURLToPath(new URL(p.startsWith('/client/') ? '..' + p : '../../' + p.replace(/^\.\//, ''), import.meta.url));
import { parseObj, MODEL_SOURCES, modelKey } from '../client/intruder-models.js';

test('OBJ miniatures of every enemy and textures parse and fit table scale', () => {
    assert.equal(Object.keys(MODEL_SOURCES).length,21);
    for(const [type, source] of Object.entries(MODEL_SOURCES)) {
        for (const file of [source.texture, source.bump]) if (file) assert.ok(existsSync(asset(file)),type+' '+file);
        assert.ok(source.texture,type+' is painted'); const obj=readFileSync(asset(source.obj),'utf8'); const mesh=parseObj(obj,source.height,source.pivot);
        assert.ok(mesh.positions.length>1000,type);assert.ok(mesh.indices.length>1000,type);
        assert.equal(mesh.positions.length % 3,0);assert.equal(mesh.uvs.length,mesh.positions.length/3*2);
        assert.ok(mesh.indices.every(i=>i>=0 && i<mesh.positions.length/3),type);
        const ys=mesh.positions.filter((_,i)=>i%3===1); assert.ok(Math.abs(Math.min(...ys))<1e-8,type); assert.ok(Math.abs(Math.max(...ys)-source.height)<1e-6,type);
    }
});
test('OBJ parser triangulates faces, preserves UV seams and rejects broken input',()=>{
    const m=parseObj('v 0 0 0\nv 1 1 0\nv 0 1 1\nv 1 0 1\nvt 0 0\nvt 1 1\nf 1/1 2/2 3/1 4/2',2);
    assert.equal(m.indices.length,6);assert.deepEqual(m.uvs.slice(0,4),[0,0,1,1]);assert.equal(m.normals,null);assert.throws(()=>parseObj('v 0 0 0',2),/Empty/);
});
test('every enemy type has a miniature, and a pack of Adults uses all three poses deterministically',()=>{
    for(const type of Object.keys(INTRUDER_NAMES)) if(type!=='blank') assert.ok(MODEL_SOURCES[modelKey(type,'i1')],type);
    const poses=new Set(Array.from({length:12},(_,i)=>modelKey('adult','i'+i)));
    assert.deepEqual([...poses].sort(),['adult','adult2','adult3']);
    assert.equal(modelKey('adult','i7'),modelKey('adult','i7'));assert.equal(modelKey('fleshbeast','i7'),'breeder');
});
// Room pieces without a base of their own: they lie on the deck of the room.
const LYING=['carcass','sleeper'];
test('the carcass stays below the figures and the sleeper fits between the panes of its cell',()=>{
    const size=type=>{const s=MODEL_SOURCES[type],{positions:p}=parseObj(readFileSync(asset(s.obj),'utf8'),s.height,true),r=[0,0,0];
        for(let i=0;i<p.length;i++)r[i%3]=Math.max(r[i%3],Math.abs(p[i]));return r;};
    const [cx,cy,cz]=size('carcass'),[sx,sy,sz]=size('sleeper');
    assert.ok(cy<0.65 && cx<1.2 && cz<1.5,'carcass '+[cx,cy,cz]);
    assert.ok(sx<1.11 && sz<1.11 && sy<1.8,'sleeper '+[sx,sy,sz]);
});
test('a pivoted miniature stands on its base: the middle of the base is the origin',()=>{
    for(const [type,source] of Object.entries(MODEL_SOURCES)) if(source.pivot && !LYING.includes(type)) {
        const {positions:p}=parseObj(readFileSync(asset(source.obj),'utf8'),source.height,true);
        let x0=9,x1=-9,z0=9,z1=-9;
        for(let i=0;i<p.length;i+=3) if(p[i+1]<0.05) { x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);z0=Math.min(z0,p[i+2]);z1=Math.max(z1,p[i+2]); }
        assert.ok(Math.abs(x0+x1)<0.15 && Math.abs(z0+z1)<0.15,type+' '+[x0,x1,z0,z1].map(v=>v.toFixed(2)));
        assert.ok(x1-x0<1.95,type+' fits beside its neighbours');
    }
});
