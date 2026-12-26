// paint.test.mjs — paint by geometric part: the keys the server keeps, the part ids of a built figure,
// and what setColors does with a colour, a pattern, a pattern size and a hidden part.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const noop = () => {};
// A 2D context that accepts any drawing call: patterns are painted into a DynamicTexture.
const ctx2d = new Proxy({}, {
    get: (t, k) => k === 'createLinearGradient' ? () => ({ addColorStop: noop }) : (k in t ? t[k] : noop),
    set: (t, k, v) => { t[k] = v; return true; },
});
const el = () => ({
    style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild: noop, removeChild: noop, getContext: () => ctx2d, addEventListener: noop, removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setAttribute: noop, getAttribute: () => null, focus: noop, blur: noop, width: 800, height: 600,
    clientWidth: 800, clientHeight: 600, nodeName: 'CANVAS',
});
const doc = {
    createElement: el, createElementNS: el, documentElement: el(), body: el(), addEventListener: noop, removeEventListener: noop,
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: el(),
    fonts: { add: noop, ready: Promise.resolve() }, pointerLockElement: null,
};
const sandbox = {
    document: doc, navigator: { userAgent: 'node', platform: 'node', maxTouchPoints: 0, language: 'ru' },
    location: { href: 'http://localhost/', protocol: 'http:' }, performance: { now: () => Date.now() },
    requestAnimationFrame: cb => setTimeout(cb, 16), cancelAnimationFrame: noop,
    addEventListener: noop, removeEventListener: noop, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    localStorage: { getItem: () => null, setItem: noop }, setTimeout, clearTimeout, setInterval, clearInterval,
    URL, URLSearchParams, ArrayBuffer, Uint8Array, Blob: class {}, HTMLElement: class {}, Image: class {}, WebGLRenderingContext: class {},
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
vm.runInContext(fs.readFileSync(new URL('../../libs/babylon.js', import.meta.url), 'utf8'), vm.createContext(sandbox), { filename: 'babylon.js' });
globalThis.window = sandbox;
globalThis.localStorage = sandbox.localStorage;
try { Object.defineProperty(globalThis, 'document', { value: doc, configurable: true, writable: true }); } catch { globalThis.document = doc; }
const B = sandbox.BABYLON;

const paint = await import('../shared/paint.mjs');

test('PT-01: the server keeps well-formed paint for the character\'s own zones only', () => {
    const out = paint.sanitizePaint({
        'armor/-0.38,1.84,0.00': '#AABBCC',
        'armor/-0.38,1.84,0.00~p': 'stripes',
        'armor/-0.38,1.84,0.00~2': '#101010',
        'armor/-0.38,1.84,0.00~s': 2,
        'armor/-0.38,1.84,0.00~h': 1,
        'armor/0.38,1.84,0.00~s': 3,          // not an allowed size
        'armor/0.38,1.84,0.00~p': 'zigzag',    // not a pattern
        'armor/0.38,1.84,0.00~h': 0,           // not hidden
        'pants/0.00,0.50,0.00': '#000000',    // zone the character does not have
        'armor/torso': '#ffffff',              // old region key, malformed now
        'armor': '#123456',                    // whole zone colour is not a part key: handled by the zone path
    }, ['armor']);
    assert.equal(out['armor/-0.38,1.84,0.00'], '#aabbcc');
    assert.equal(out['armor/-0.38,1.84,0.00~p'], 'stripes');
    assert.equal(out['armor/-0.38,1.84,0.00~2'], '#101010');
    assert.equal(out['armor/-0.38,1.84,0.00~s'], 2);
    assert.equal(out['armor/-0.38,1.84,0.00~h'], 1);
    assert.ok(!('armor/0.38,1.84,0.00~s' in out));
    assert.ok(!('armor/0.38,1.84,0.00~p' in out));
    assert.ok(!('armor/0.38,1.84,0.00~h' in out));
    assert.ok(!Object.keys(out).some(k => k.startsWith('pants')));
    assert.ok(!('armor/torso' in out));
});

test('PT-02: part ids are stable, rounded, and never show -0', () => {
    assert.equal(paint.partId(-0.0001, 1.8449, 0), '0.00,1.84,0.00');
    assert.equal(paint.partId(-0.38, 1.84, 0.005), '-0.38,1.84,0.01');
    assert.equal(paint.parseDetailKey('armor/-0.38,1.84,0.00~p').id, '-0.38,1.84,0.00');
    assert.equal(paint.parseDetailKey('armor/0.00,1.84,0.00#2').id, '0.00,1.84,0.00#2');
    assert.equal(paint.parseDetailKey('armor/torso'), null);
});

test('PT-03: a built figure has one paint part per mesh, and left and right are different parts', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    const ch = buildCharacter(scene, 'pilot', {}, {});
    const ids = ch.paintParts.map(p => p.zone + '/' + p.id);
    assert.ok(ids.length > 30, `pilot has ${ids.length} parts`);
    assert.equal(new Set(ids).size, ids.length, 'every part id is unique');
    const sleeves = ch.paintParts.filter(p => p.zone === ch.paintParts[0].zone && p.id.split(',')[0].startsWith('-'));
    assert.ok(sleeves.length > 0, 'a part on the left side exists');
    ch.root.dispose(); scene.dispose(); engine.dispose();
});

test('PT-04: a hidden part is switched off, a patterned part gets the pattern at its size, the rest keep the zone colour', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { CHARACTERS } = await import('../shared/data/cards.mjs');
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    const ch = buildCharacter(scene, 'pilot', {}, {});
    const zone = CHARACTERS.pilot.zones[0].id;
    const [a, b] = ch.paintParts.filter(p => p.zone === zone);
    const key = p => zone + '/' + p.id;
    const meshesOf = p => ch.zones[zone].filter(m => m.metadata?.paint && m.metadata.paint.id === p.id);
    ch.setColors({ [key(a) + '~h']: 1, [key(b)]: '#ff0000', [key(b) + '~p']: 'stripes', [key(b) + '~s']: 2 });
    for (const m of meshesOf(a)) assert.equal(m.isEnabled(), false, 'hidden part is off');
    for (const m of meshesOf(b)) {
        assert.equal(m.isEnabled(), true);
        assert.ok(m.material.diffuseTexture, 'patterned part has a texture');
        assert.equal(m.material.diffuseTexture.uScale, 2, 'pattern size applies');
    }
    // showing everything again turns the part back on and drops its pattern
    ch.setColors({});
    for (const m of meshesOf(a)) assert.equal(m.isEnabled(), true);
    for (const m of meshesOf(b)) assert.ok(!m.material.diffuseTexture);
    ch.root.dispose(); scene.dispose(); engine.dispose();
});

test('PT-05: every visible mesh of every character, in every part variant, is a paint part', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { CHARACTERS } = await import('../shared/data/cards.mjs');
    const { characterPartSlots } = await import('../shared/appearance.mjs');
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    const variants = [];
    for (const cid of Object.keys(CHARACTERS)) {
        variants.push([cid, {}]);
        for (const slot of characterPartSlots(cid)) for (const opt of slot.options || []) variants.push([cid, { [slot.id]: opt.id }]);
    }
    const bad = [];
    for (const [cid, parts] of variants) {
        const ch = buildCharacter(scene, cid, {}, parts);
        ch.root.computeWorldMatrix(true);
        const loose = ch.root.getChildMeshes(false).filter(m => m.isEnabled() && m.isVisible && !m.metadata?.paint && m.name !== 'flash');
        if (loose.length) bad.push(cid + ' ' + JSON.stringify(parts) + ': ' + loose.slice(0, 3).map(m => m.name || 'anon').join(', '));
        ch.root.dispose();
    }
    assert.deepEqual(bad, [], 'parts without a paint tag');
    engine.dispose();
});

test('PT-06: glow can be switched on and off for any part; without a choice the built glow stays', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    const ch = buildCharacter(scene, 'pilot', {}, {});
    const lit = ch.paintParts.find(p => p.zone === 'visor') || ch.paintParts.find(p => p.glow);
    const plain = ch.paintParts.find(p => p.zone !== 'visor' && p.zone !== 'lights' && !p.glow);
    assert.ok(lit && plain, 'pilot has a glowing part and a plain part');
    const glowing = part => ch.root.getChildMeshes(false)
        .filter(m => m.metadata?.paint && m.metadata.paint.zone === part.zone && m.metadata.paint.id === part.id);
    const emissive = m => m.material.emissiveColor && (m.material.emissiveColor.r + m.material.emissiveColor.g + m.material.emissiveColor.b) > 0.05;
    ch.setColors({ [`${plain.zone}/${plain.id}~g`]: 1 });
    for (const m of glowing(plain)) assert.ok(emissive(m), 'plain part glows when switched on');
    ch.setColors({ [`${lit.zone}/${lit.id}~g`]: 0 });
    for (const m of glowing(lit)) assert.ok(!emissive(m), 'glowing part is dark when switched off');
    ch.setColors({});
    for (const m of glowing(plain)) assert.ok(!emissive(m), 'no choice: a plain part is not lit');
    for (const m of glowing(lit)) assert.ok(emissive(m), 'no choice: a built glow stays');
    ch.root.dispose(); scene.dispose(); engine.dispose();
});
