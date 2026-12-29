// scene.test.mjs — the 3D board itself, built headlessly with the Babylon that the repo ships.
//   node --test nemesis/tools/scene.test.mjs
// The complaints this pins down, all about geometry rather than rules:
//   * a corridor ended at the wall ring at whatever angle its first bend gave, so the doorway of the
//     room showed a black gap with the tube arriving beside it;
//   * figures walked from room centre to room centre in a straight line, through the hull;
//   * figures and room objects stood at y = 0 while the floor plates are 0.10 thick — sunk in;
//   * the fire stood on a flat glowing orange disc;
//   * a dead adult was a dark box, a human corpse a blue one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const noop = () => {};
const el = () => ({
    style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild: noop, removeChild: noop, getContext: () => null, addEventListener: noop, removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    setAttribute: noop, getAttribute: () => null, focus: noop, blurable: true, width: 800, height: 600,
    clientWidth: 800, clientHeight: 600, focus: noop, blur: noop, setPointerCapture: noop, releasePointerCapture: noop,
    hasPointerCapture: () => false, requestPointerLock: noop, tabIndex: 0, nodeName: 'CANVAS',
});
const doc = {
    createElement: el, createElementNS: el, documentElement: el(), body: el(), addEventListener: noop, removeEventListener: noop,
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: el(),
    fonts: { add: noop, ready: Promise.resolve() }, pointerLockElement: null,
};
const sandbox = {
    document: doc,
    navigator: { userAgent: 'node', platform: 'node', maxTouchPoints: 0, language: 'ru' },
    location: { href: 'http://localhost/', protocol: 'http:' },
    performance: { now: () => Date.now() },
    requestAnimationFrame: cb => setTimeout(cb, 16), cancelAnimationFrame: noop,
    addEventListener: noop, removeEventListener: noop, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    localStorage: { getItem: () => null, setItem: noop },
    setTimeout, clearTimeout, setInterval, clearInterval, URL, URLSearchParams, ArrayBuffer, Uint8Array,
    Blob: class { }, HTMLElement: class { }, Image: class { }, WebGLRenderingContext: class { },
    AudioContext: class {
        constructor() { this.destination = {}; this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; }
        createGain() { return { gain: { value: 0, setValueAtTime() { }, exponentialRampToValueAtTime() { }, linearRampToValueAtTime() { }, cancelScheduledValues() { }, setTargetAtTime() { } }, connect() { }, disconnect() { } }; }
        createOscillator() { return { type: '', frequency: { value: 0, setValueAtTime() { }, exponentialRampToValueAtTime() { }, linearRampToValueAtTime() { } }, detune: { value: 0 }, connect() { }, start() { }, stop() { } }; }
        createBiquadFilter() { return { type: '', frequency: { value: 0, setValueAtTime() { }, exponentialRampToValueAtTime() { }, linearRampToValueAtTime() { } }, Q: { value: 0 }, connect() { }, start() { }, stop() { } }; }
        createBufferSource() { return { buffer: null, loop: false, playbackRate: { value: 1 }, connect() { }, start() { }, stop() { } }; }
        createBuffer(ch, len, rate) { return { getChannelData: () => new Float32Array(len) }; }
    },
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
vm.runInContext(fs.readFileSync(new URL('../../libs/babylon.js', import.meta.url), 'utf8'), vm.createContext(sandbox), { filename: 'babylon.js' });
const B = sandbox.BABYLON;

globalThis.window = sandbox;
globalThis.localStorage = sandbox.localStorage;
try { Object.defineProperty(globalThis, 'document', { value: doc, configurable: true, writable: true }); } catch { globalThis.document = doc; }
try { Object.defineProperty(globalThis, 'navigator', { value: sandbox.navigator, configurable: true }); } catch { /* already defined */ }
globalThis.performance = globalThis.performance || sandbox.performance;
globalThis.addEventListener = noop;

// A real Babylon engine needs WebGL; NullEngine renders nothing but runs every builder.
class HeadlessEngine extends B.NullEngine {
    constructor(canvas, ...rest) { super(); this._canvas = canvas || el(); }
    getRenderingCanvas() { return this._canvas; }
    getInputElement() { return this._canvas; }
    getDeltaTime() { return 16; }
    runRenderLoop(fn) { this._loop = fn; }
    stopRenderLoop() { }
    resize() { }
    getFps() { return 60; }
}
Object.defineProperty(B, 'Engine', { value: HeadlessEngine, configurable: true, writable: true });

// Labels are drawn on DynamicTextures; there is no 2D canvas under NullEngine, so the context is a
// recorder that accepts every drawing call the scene makes.
function makeCtx() {
    const state = {};
    return new Proxy({}, {
        get(_, k) {
            if (k in state) return state[k];
            if (k === 'measureText') return () => ({ width: 24 });
            if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() { } });
            if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
            if (k === 'canvas') return { width: 512, height: 512 };
            return () => { };
        },
        set(_, k, v) { state[k] = v; return true; },
    });
}
class HeadlessTexture {
    constructor(name, opts, scene, gen) {
        this.name = name; this.opts = opts || {}; this.hasAlpha = false; this.wrapU = 0; this.wrapV = 0;
        this.uScale = 1; this.vScale = 1; this._ctx = makeCtx();
    }
    getContext() { return this._ctx; }
    getSize() { return { width: this.opts.width || 512, height: this.opts.height || 512 }; }
    update() { } dispose() { } getInternalTexture() { return null; }
}
Object.defineProperty(B, 'DynamicTexture', { value: HeadlessTexture, configurable: true, writable: true });

const { Scene3D, FLOOR_Y } = await import('../client/scene3d.js');
const { createGame } = await import('../shared/engine/setup.mjs');
const { viewFor } = await import('../shared/view.mjs');
const { ROOM_TILES } = await import('../shared/ship.mjs');
const { INTRUDER_NAMES } = await import('../shared/data/cards.mjs');
const { CHYTRID_TOKEN_VALUES } = await import('../shared/data/chytrids.mjs');
const WALL_R = 6.3;   // the wall ring radius scene3d.js builds the rooms with

const state = createGame({ seed: 'scene', mode: 'original', draft: false, players: [{ name: 'Alpha', charId: 'soldier' }, { name: 'Beta', charId: 'scout' }] });
const view = viewFor(state, state.players[0].id);
const canvas = el();
const scene = new Scene3D(canvas, {});
scene.paused = true;
scene.update(view, ROOM_TILES, INTRUDER_NAMES, []);
const ship = view.ship;

test('SCN-01: a corridor ends on the doorway axis of both rooms', () => {
    for (const c of Object.values(ship.corridors)) {
        const pts = scene.corridorPoints(ship, c);
        assert.ok(pts.length >= 2, c.id + ': a corridor needs two ends');
        const A = scene.pos(ship.rooms[c.a]), Bp = scene.pos(ship.rooms[c.b]);
        const dirA = Bp.subtract(A).normalize(), dirB = A.subtract(Bp).normalize();
        const endA = pts[0], endB = pts[pts.length - 1];
        // the end must sit on the line centre -> neighbour (that is where the doorway is)
        const offA = endA.subtract(A).subtract(dirA.scale(endA.subtract(A).dot(dirA))).length();
        const offB = endB.subtract(Bp).subtract(dirB.scale(endB.subtract(Bp).dot(dirB))).length();
        assert.ok(offA < 0.01, c.id + ': the end at ' + c.a + ' is ' + offA.toFixed(2) + ' off the doorway axis');
        assert.ok(offB < 0.01, c.id + ': the end at ' + c.b + ' is ' + offB.toFixed(2) + ' off the doorway axis');
        // and it reaches into the wall ring instead of stopping short of it
        assert.ok(endA.subtract(A).length() <= WALL_R + 0.01, c.id + ': the tube stops short of the wall at ' + c.a);
        assert.ok(endB.subtract(Bp).length() <= WALL_R + 0.01, c.id + ': the tube stops short of the wall at ' + c.b);
        assert.ok(endA.subtract(A).length() > WALL_R - 0.5, c.id + ': the tube runs into the room at ' + c.a);
    }
});

test('SCN-02: a figure moves along the corridor, not through the hull', () => {
    const route = scene.routeTo('011', '014');
    assert.ok(route && route.length >= 2, '011 -> 014 is a corridor move');
    const pts = scene.corridorPoints(ship, ship.corridors[ship.rooms['011'].exits.find(e => e.to === '014').corridor]);
    assert.equal(route.length, pts.length, 'the whole corridor is walked');
    const start = scene.pos(ship.rooms['011']);
    assert.ok(route[0].subtract(start).length() < WALL_R, 'the route starts at the doorway of 011');
    // no route where there is no corridor: a pod launch is not a walk
    assert.equal(scene.routeTo('001', '016'), null);
    assert.equal(scene.routeTo('011', '011'), null);
});

test('SCN-10: a corridor never doubles back — no fold, no elbow, no torn tube', () => {
    // 013-014 used to be a 10-unit zigzag between two 6.3-unit wall rings: the hand-placed bend
    // point sat far off the axis of a very short passage and the tube folded back on itself, so the
    // corridor read as three loose pieces and the door frame straddled a kink. Every step of a
    // corridor must move towards the room at its far end, and no turn may be sharper than 35
    // degrees, or the box sections leave a wedge in the deck.
    for (const c of Object.values(ship.corridors)) {
        const pts = scene.corridorPoints(ship, c);
        assert.ok(pts.length >= 2, c.id + ': two ends');
        const A = scene.pos(ship.rooms[c.a]), Bp = scene.pos(ship.rooms[c.b]);
        const dir = Bp.subtract(A).normalize();
        let len = 0;
        for (let i = 0; i < pts.length - 1; i++) {
            const step = pts[i + 1].subtract(pts[i]);
            len += step.length();
            assert.ok(step.dot(dir) > -1e-6, c.id + ': step ' + i + ' runs back towards ' + c.a);
        }
        for (let i = 1; i < pts.length - 1; i++) {
            const u = pts[i].subtract(pts[i - 1]).normalize(), v = pts[i + 1].subtract(pts[i]).normalize();
            const turn = Math.acos(Math.min(1, Math.max(-1, u.dot(v)))) * 180 / Math.PI;
            assert.ok(turn <= 35, c.id + ': a ' + turn.toFixed(0) + '-degree elbow at point ' + i);
        }
        assert.ok(len <= A.subtract(Bp).length() + 6, c.id + ': the tube takes a detour of ' + (len - A.subtract(Bp).length()).toFixed(1));
    }
});

test('SCN-11: the tech entrance carries its noise numbers on the roof, face up and clear of the pipes', () => {
    // ru: цифры тех. коридора — на крыше люка, а не только на самой балке коридора. Плоскость
    // односторонняя: её надо положить лицом вверх (rotation.x = -pi/2), иначе с высоты читается
    // зеркальный/перевёрнутый глиф. Трубы и перекладины сдвинуты к краям, чтобы центр был свободен.
    let checked = 0;
    for (const r of Object.values(ship.rooms)) {
        if (!r.tech) continue;
        const node = scene.roomNodes[r.id];
        assert.ok(node && node.techDecal, r.id + ': на крыше техкоридора есть трафарет');
        const plane = node.techDecal;
        // A Babylon plane is painted on its -Z face; +pi/2 turns that face up (the pose the corridor
        // numbers use). The old flat pose used -pi/2 and showed the digits through the back, mirrored.
        assert.ok(Math.abs(plane.rotation.x - Math.PI / 2) < 1e-6, r.id + ': трафарет лежит лицом вверх');
        const face = { x: 0, y: 0, z: -1 };
        const cx = Math.cos(plane.rotation.x), sx = Math.sin(plane.rotation.x);
        const cz = Math.cos(plane.rotation.z), sz = Math.sin(plane.rotation.z);
        const rz = { x: face.x * cz - face.y * sz, y: face.x * sz + face.y * cz, z: face.z };
        const n = { x: rz.x, y: rz.y * cx - rz.z * sx, z: rz.y * sx + rz.z * cx };
        assert.ok(n.y > 0.999, r.id + ': лицевая сторона смотрит вверх (n.y = ' + n.y.toFixed(2) + ')');
        assert.ok(plane.position.y > 1.875, r.id + ': трафарет выше крыши (y = ' + plane.position.y + ')');
        // The number belongs to the hatch, not to the room floor: it sits on the stub's own roof.
        // The hatch straddles the wall ring, so its roof (a 2.4 x 2.4 plate) is centred on WALL_R.
        const out = Math.hypot(plane.position.x, plane.position.z);
        assert.ok(Math.abs(out - WALL_R) < 0.05, r.id + ': трафарет на крыше техкоридора (r = ' + out.toFixed(2) + ')');
        assert.ok(Math.abs(plane.rotation.y - node.techAngle) < 1e-6, r.id + ': трафарет повёрнут вместе с коридором');
        assert.ok(Math.abs(plane.rotation.z) < 1e-6, r.id + ': цифры стоят верхом наружу — читаются из комнаты');
        const nums = (r.techNums && r.techNums.length) ? r.techNums : [4];
        assert.equal(String(plane.metadata.decal).split('|')[0], nums.join(' / '), r.id + ': на крыше напечатаны номера этого входа');
        checked++;
    }
    assert.ok(checked >= 5, 'у техкоридоров есть входы (' + checked + ')');
    // Alt repaints the very same stencil neon, exactly like the numbers on the corridor beams.
    const first = Object.values(ship.rooms).find(r => r.tech);
    scene.setAlt(true);
    assert.match(String(scene.roomNodes[first.id].techDecal.metadata.decal), /\|n$/, 'Alt: неон');
    scene.setAlt(false);
    assert.match(String(scene.roomNodes[first.id].techDecal.metadata.decal), /\|p$/, 'обычная краска');
});

test('SCN-03: every corridor in a game ship is reachable from both of its rooms', () => {
    let checked = 0;
    for (const c of Object.values(ship.corridors)) {
        assert.ok(scene.routeTo(c.a, c.b), 'route ' + c.a + ' -> ' + c.b);
        assert.ok(scene.routeTo(c.b, c.a), 'route ' + c.b + ' -> ' + c.a);
        checked++;
    }
    assert.ok(checked >= 20, 'a whole ship of corridors (' + checked + ')');
});

test('SCN-04: figures and objects stand on the floor plates, not inside them', () => {
    const node = scene.roomNodes['011'];
    scene.addObject('egg', node.root, 0, '011', 0);
    const egg = scene.dynamic.find(m => m.name === 'obj_egg');
    assert.ok(egg, 'the object node is there');
    assert.equal(egg.parent, node.root, 'the object belongs to the room');
    assert.ok(Math.abs(egg.position.y - FLOOR_Y) < 1e-6, 'the object stands on the floor finish (y = ' + egg.position.y + ')');
    // the egg itself sits on top of its own node
    const sphere = egg.getChildMeshes()[0];
    assert.ok(sphere.position.y > 0.3, 'the egg is above the deck inside the node');
});

test('SCN-12: the floor finish is what everything stands on — the shell, the furniture and the hatch', () => {
    const node = scene.roomNodes['011'];
    assert.ok(node.shell && node.shell.root, 'the room is explored and has a shell');
    const shellY = node.shell.root.position.y;
    assert.ok(Math.abs(shellY - FLOOR_Y) < 1e-6, 'the walls and furniture stand on the finish (y = ' + shellY + ')');
    // the finish itself belongs to the room base and tops out at the walking surface; only the paint
    // (the red cross, the hazard outlines) lies on top of it
    const finish = node.root.getChildMeshes().filter(m => !m.parent || m.parent === node.root);
    const tops = finish.map(m => m.getBoundingInfo().boundingBox.maximumWorld.y).filter(y => y > 0.05 && y < 0.35);
    assert.ok(tops.length > 0, 'the finish is built into the room base');
    assert.ok(Math.max(...tops) <= FLOOR_Y + 0.03, 'the finish tops out on the walking surface (' + Math.max(...tops).toFixed(3) + ')');
    assert.ok(Math.max(...tops) >= FLOOR_Y - 0.01, 'and really reaches it (' + Math.max(...tops).toFixed(3) + ')');
    // the tech hatch is lifted so its runner is level with the room floor
    const techNode = Object.values(scene.roomNodes).find(n => n.techLeds.length);
    assert.ok(techNode, 'the ship has a technical corridor entrance');
    assert.ok(techNode.techLeds.length >= 10, 'hatch: light rails, floor runner and the LED ring (' + techNode.techLeds.length + ')');
    const ys = techNode.techLeds.map(l => l.getAbsolutePosition().y).sort((a, b) => a - b);
    assert.ok(ys[0] > FLOOR_Y - 0.06, 'no part of the hatch stays under the floor (lowest y = ' + ys[0].toFixed(3) + ')');
    // The runner is a 6 cm strip, so it is the strip's TOP face that has to be the walking surface:
    // its centre sits half a strip below the floor, and a figure steps onto the hatch with no step.
    const runner = techNode.techLeds.reduce((a, b) => (a.getAbsolutePosition().y <= b.getAbsolutePosition().y ? a : b));
    const runnerTop = runner.getBoundingInfo().boundingBox.maximumWorld.y;
    assert.ok(Math.abs(runnerTop - FLOOR_Y) < 0.02, 'the floor runner is flush with the floor (top y = ' + runnerTop.toFixed(3) + ')');
});

test('SCN-13: every blue part of the tech hatch turns yellow with a noise token', () => {
    const tech = Object.keys(scene.roomNodes).find(id => scene.roomNodes[id].techLeds.length);
    assert.ok(tech, 'a room with a technical corridor');
    scene.update(view, ROOM_TILES, INTRUDER_NAMES, []);
    const leds = scene.roomNodes[tech].techLeds;
    assert.ok(leds.length >= 10, 'rails, runner and ring are all LEDs (' + leds.length + ')');
    const blue = leds[0].material;
    for (const l of leds) assert.equal(l.material, blue, 'every blue part shares one material');
    assert.ok(/3fa9ff/i.test(blue.emissiveColor.toHexString()), 'blue without noise (' + blue.emissiveColor.toHexString() + ')');
    // a noise token in the tech corridor: the same material turns every part yellow at once
    state.ship.techNoise = true;
    const v2 = viewFor(state, state.players[0].id);
    scene.update(v2, ROOM_TILES, INTRUDER_NAMES, []);
    const yellow = scene.roomNodes[tech].techLeds[0].material;
    for (const l of scene.roomNodes[tech].techLeds) assert.equal(l.material, yellow, 'and they all turn together');
    assert.ok(/f1c40f/i.test(yellow.emissiveColor.toHexString()), 'yellow with a noise token (' + yellow.emissiveColor.toHexString() + ')');
    state.ship.techNoise = false;
    scene.update(view, ROOM_TILES, INTRUDER_NAMES, []);
});

test('SCN-05: a human corpse and an intruder carcass are bodies, not slabs', () => {
    const node = scene.roomNodes['011'];
    scene.addObject('corpse', node.root, 1, '011', 1);
    scene.addObject('carcass', node.root, 2, '011', 2);
    const objNodes = scene.dynamic.filter(m => /^obj_/.test(m.name));
    const bodies = objNodes.flatMap(n => (n.getDescendants ? n.getDescendants() : [])).filter(m => /^body_/.test(m.name));
    const human = bodies.find(b => b.name === 'body_corpse');
    const xeno = bodies.find(b => b.name === 'body_carcass');
    assert.ok(human && xeno, 'both bodies are built');
    assert.ok(human.getChildMeshes().length >= 8, 'the human corpse has a body, limbs and a head (' + human.getChildMeshes().length + ' parts)');
    assert.ok(xeno.getChildMeshes().length >= 8, 'the carcass has a torso, ribs, head and tail (' + xeno.getChildMeshes().length + ' parts)');
    // every part must answer the click that picks the object up
    for (const m of human.getChildMeshes()) assert.equal(m.metadata && m.metadata.objectIndex, 1);
});

test('SCN-06: the figures themselves stand on the plates', () => {
    const me = view.players.find(p => p.charId);
    assert.ok(me, 'a character is on the board');
    const n = scene.chars[me.id];
    assert.ok(n, 'the figure is built');
    assert.ok(Math.abs(n.target.y - FLOOR_Y) < 1e-6, 'the walk target is on the floor (y = ' + n.target.y + ')');
    scene.animate();
    assert.ok(Math.abs(n.ch.root.position.y - FLOOR_Y) < 0.02, 'the figure stands on the floor (y = ' + n.ch.root.position.y.toFixed(3) + ')');
});

test('SCN-07: the fire has no flat glowing disc under it', () => {
    const node = scene.roomNodes['011'];
    scene.syncFire(node, true);
    assert.ok(node.fireParts.length > 10, 'the fire is built');
    for (const p of node.fireParts) {
        const m = p.material;
        if (!m) continue;
        const alpha = m.alpha === undefined ? 1 : m.alpha;
        const em = m.emissiveColor ? Math.max(m.emissiveColor.r, m.emissiveColor.g, m.emissiveColor.b) : 0;
        assert.ok(!(alpha < 0.5 && em > 0.4), 'a translucent glowing disc: alpha ' + alpha + ', emissive ' + em.toFixed(2));
    }
});

test('SCN-08: a figure that changes rooms gets a corridor route', () => {
    const me = view.players.find(p => p.charId);
    const n = scene.chars[me.id];
    assert.equal(me.room, '011', 'the figure starts in 011');
    me.room = '014';                                  // a neighbour, one corridor away
    scene.update(view, ROOM_TILES, INTRUDER_NAMES, []);
    assert.ok(Array.isArray(n.route) && n.route.length >= 2, 'the figure walks the corridor, not the hull');
    const end = scene.routeTo('011', '014');
    assert.equal(n.route.length, end.length, 'the whole corridor is used');
    assert.ok(n.route[0].subtract(end[0]).length() < 1e-6, 'starting at the same doorway');
    // one step of animation moves it toward the first waypoint
    const before = n.ch.root.position.clone();
    scene.animate();
    const moved = n.ch.root.position.subtract(before).length();
    assert.ok(moved > 0, 'the figure moved');
});

test('SCN-09: no green tongue hangs out of an intruder mouth', async () => {
    const { buildIntruder } = await import('../client/characters.js');
    for (const type of ['adult', 'drone', 'queen']) {
        const root = buildIntruder(scene.scene, type);
        const tongue = root.getChildMeshes().find(m => m.material && m.material.diffuseColor && m.material.diffuseColor.toHexString().toLowerCase() === '#5a7a2a');
        assert.ok(!tongue, type + ': the pale-green inner jaw is gone');
        assert.ok(root.getChildMeshes().length > 10, type + ': the intruder is still built');
    }
});

test('SCN-13: the number stencils are kept out of the bloom pass', () => {
    // ru: при зажатом Alt цифры на проходах смазывались блумом. GlowLayer размывает в экранных
    // координатах, поэтому на дальнем плане мелкий трафарет расплывался в пятно. Трафарет — краска,
    // а не лампа: он рисует свой неон сам (setDecal) и в пост-процесс не попадает.
    let decals = 0, tech = 0;
    for (const n of Object.values(scene.corridorNodes)) {
        if (!n.decal) continue;
        assert.equal(scene.glow.hasMesh(n.decal), false, 'коридор ' + n.decal.name + ': номер не должен блумить');
        decals++;
    }
    for (const n of Object.values(scene.roomNodes)) {
        if (!n.techDecal) continue;
        assert.equal(scene.glow.hasMesh(n.techDecal), false, n.data.id + ': номер на крыше техкоридора не блумит');
        tech++;
    }
    assert.ok(decals >= 5, 'номера коридоров существуют (' + decals + ')');
    assert.ok(tech >= 5, 'номера техкоридоров существуют (' + tech + ')');
    // control: an ordinary part of the board is still rendered through the glow layer
    assert.equal(scene.glow.hasMesh(scene.roomNodes['011'].sel), true, 'остальное свечение Alt осталось');
});

test('SCN-14: the Alt name of a room is half again as big as before', () => {
    const node = scene.roomNodes['011'];
    const width = m => m.getBoundingInfo().boundingBox.extendSize.x * 2;
    const alt = width(node.altLabel), id = width(node.label);
    assert.ok(Math.abs(alt - 6.0) < 0.01, 'имя комнаты в Alt: ' + alt.toFixed(2) + ' (было 4.0)');
    assert.ok(Math.abs(alt - id * 2) < 0.01, 'имя вдвое шире таблички с номером (' + id.toFixed(2) + ')');
    // the live distance scaling multiplies both, so the name keeps its size relative to the board
    scene.animate();
    assert.equal(node.altLabel.scaling.x, node.label.scaling.x, 'обе подписи масштабируются одинаково');
});

test('SCN-15: the Search colours of a room are drawn over everything', () => {
    // ru: цвета, присутствующие в комнате, рисовать поверх всех объектов. Своя группа рендера с
    // очищенным буфером глубины: ни стена, ни мебель, ни фигура не могут закрыть цвет комнаты.
    const setup = scene.scene.getAutoClearDepthStencilSetup(1);
    assert.equal(setup.autoClear, true, 'глубина группы 1 очищается перед отрисовкой');
    assert.equal(setup.depth, true, 'именно глубина');
    const node = scene.roomNodes['011'];
    node.dotKey = null;
    scene.syncItemDots(node, 'laboratory');           // three green icons
    const dots = node.itemDots.root.getChildMeshes();
    assert.ok(dots.length >= 6, 'три диска и три кольца (' + dots.length + ')');
    for (const m of dots) {
        // The count lives one group higher: it must survive the chips it belongs to as well.
        assert.equal(m.renderingGroupId, m.name.startsWith('owcnt_') ? 2 : 1, m.name + ' рисуется поверх мира');
    }
    // the world itself stays in group 0, so the overlay really is on top of it
    assert.equal(node.sel.renderingGroupId, 0, 'мир остаётся в нулевой группе');
    scene.syncItemDots(node, null);
});

/** A drawing context that records what the scene paints on a label.
 *  `measureText` follows the font that is set, like a real canvas does (0.55 em per character). */
const pxOf = s => Number((/(\d+)px/.exec(String(s)) || [0, 10])[1]);
function recorderCtx(ratio = 0.55) {
    const rec = { font: '10px x', rects: [], texts: [] };
    const noop = () => {};
    rec.clearRect = noop; rec.save = noop; rec.restore = noop; rec.beginPath = noop; rec.closePath = noop;
    rec.moveTo = noop; rec.lineTo = noop; rec.stroke = noop; rec.fill = noop; rec.arc = noop; rec.arcTo = noop;
    rec.fillRect = noop; rec.strokeText = noop; rec.setLineDash = noop; rec.createLinearGradient = () => ({ addColorStop: noop });
    rec.measureText = t => ({ width: ratio * pxOf(rec.font) * String(t).length });
    rec.strokeRect = (x, y, w, h) => rec.rects.push({ x, y, w, h });
    rec.fillText = (t, x, y) => rec.texts.push({ t, x, y, font: rec.font });
    return rec;
}

test('SCN-ALT-01: the Computer mark is never bigger than the letters beside it', () => {
    // The Alt name that reads «Лаборатория 🖥» used to hold a fixed 86-pixel monitor, which ate a fifth
    // of the label and forced the room name into a smaller font — the name is the part that has to stay
    // readable from the far zoom level. The mark is now sized by the font and shrinks with it.
    const node = scene.roomNodes['011'];
    const plane = node.altLabel;
    const paint = (name, mark) => {
        const rec = recorderCtx();
        plane.metadata.dt._ctx = rec;
        plane.metadata.text = null;
        if (mark) scene.setAltName(plane, name, '#ffd27f', true);
        else scene.setLabel(plane, name, '', '#ffd27f');
        return { size: pxOf(rec.texts[0].font), rectW: rec.rects.length ? rec.rects[0].w : 0, text: rec.texts[0] };
    };
    try {
        for (const name of ['Лаборатория', 'Комната наблюдения', 'Контроль воздушных шлюзов']) {
            const withMark = paint(name, true);
            const without = paint(name, false);
            assert.ok(withMark.rectW > 0, '«' + name + '»: the mark is drawn');
            // the frame is 0.84 of the font size wide — as tall as the capitals, never wider
            assert.ok(Math.abs(withMark.rectW - withMark.size * 0.84) < 0.6,
                '«' + name + '»: mark ' + withMark.rectW.toFixed(1) + ' px against ' + withMark.size + ' px letters');
            assert.ok(withMark.rectW <= withMark.size, 'the mark never outgrows the letters');
            assert.equal(pxOf(withMark.text.font), withMark.size, 'the mark and the name are drawn at one size');
            // …and the name keeps its size: the mark may cost one 4-pixel step at worst
            assert.ok(withMark.size >= without.size - 4,
                '«' + name + '»: ' + withMark.size + ' px with the mark against ' + without.size + ' px without');
            // the name starts to the right of the mark
            assert.ok(withMark.text.x >= withMark.rectW, '«' + name + '»: the name does not run into the mark');
        }
    } finally {
        plane.metadata.dt._ctx = makeCtx();
        plane.metadata.text = null;
    }
});

test('SCN-ALT-02: Alt writes how many items are left in the room, in both rulebooks', () => {
    // The dots say which colours a Search may bring; they never said whether anything was left. The
    // number — set by the exploration token, one off per Search — is what decides if it is worth it,
    // so it is drawn big enough to read from the whole-ship zoom: about three times the glyph of a
    // room name (the shared label prints a count at 64 px inside a 512-wide texture; the counter has
    // a 256 px texture of its own and prints at 250 px, which is 3+ times the height on screen).
    const node = scene.roomNodes['011'];
    const keepView = scene.view;
    const countLabel = () => node.itemDots && node.itemDots.root.getChildMeshes().find(m => m.name.startsWith('owcnt_'));
    /** Height of the drawn digit in world units: font px over texture width, times the plane width. */
    const digitHeight = (label, text = '2') => {
        const rec = recorderCtx();
        const keepCtx = label.metadata.dt._ctx;
        label.metadata.dt._ctx = rec; label.metadata.text = null;
        try {
            scene.setCounterLabel(label, text);
            const plane = label.getBoundingInfo().boundingBox.extendSize.x * 2;
            return { px: pxOf(rec.texts[0].font), height: pxOf(rec.texts[0].font) / 256 * plane, plane };
        } finally {
            label.metadata.dt._ctx = keepCtx; label.metadata.text = null;
        }
    };
    const nameGlyph = 64 / 512 * 1.7;         // what the count used to be: a room-name glyph
    try {
        const spore = (rules) => {
            scene.view = { ...keepView, rules, roomState: { ...keepView.roomState, [node.data.id]: { ...keepView.roomState[node.data.id], itemsLeft: 2 } } };
            node.dotKey = null; if (node.itemDots) { node.itemDots.root.dispose(); node.itemDots = null; }
            scene.syncItemDots(node, 'laboratory');
            const label = countLabel();
            assert.ok(label, rules + ': the count is missing');
            assert.match(String(label.metadata.text), /^2/, rules + ': the label reads the count');
            assert.equal(label.renderingGroupId, 2, rules + ': drawn over the worlds AND over its own chip');
            const mat = label.material;
            assert.equal(mat.disableDepthWrite, true, rules + ': the digit writes no depth');
            assert.equal(mat.depthFunction, B.Engine.ALWAYS, rules + ': and the depth test cannot hide it');
            const setup = scene.scene.getAutoClearDepthStencilSetup(2);
            assert.equal(setup.autoClear, true, rules + ': group 2 clears before it draws');
            assert.equal(setup.depth, true, rules + ': exactly the depth buffer');
            assert.ok(label.position.y > 0.1, rules + ': lifted over the dots');
            const one = digitHeight(label, '2');
            assert.ok(one.height / nameGlyph >= 3 && one.height / nameGlyph <= 4.5,
                rules + ': the digit is ' + (one.height / nameGlyph).toFixed(2) + 'x a name glyph (' + one.px + ' px on a ' + one.plane + '-unit plane)');
            // A two-digit count shrinks to stay inside its disc instead of running out of it.
            const two = digitHeight(label, '12');
            assert.ok(two.px <= one.px && two.px >= 110, rules + ': two digits stay big (' + two.px + ' px)');
            assert.ok(two.height <= one.height * 2, rules + ': and fit the disc');
        };
        spore('original');
        spore('redux');
    } finally {
        scene.view = keepView;
        node.dotKey = null; if (node.itemDots) { node.itemDots.root.dispose(); node.itemDots = null; }
        scene.syncItemDots(node, 'laboratory');
    }
});

test('CHY-UI-10: a spore bloom is spread over the room and stands off the floor', () => {
    const node = scene.roomNodes['002'];
    try {
        scene.syncChyMarker(node, { chySpore: true });
        const puffs = node.chyRoot.getChildMeshes().filter(m => m.name === 'sporePuff');
        assert.ok(puffs.length >= 5, 'a drift of puffs, not three dots (' + puffs.length + ')');
        const radii = puffs.map(m => Math.hypot(m.position.x, m.position.z));
        assert.ok(Math.max(...radii) > 2.4, 'the bloom reaches across the room (' + Math.max(...radii).toFixed(2) + ')');
        assert.ok(new Set(radii.map(r => r.toFixed(1))).size >= 4, 'the puffs are not one ring');
        assert.ok(puffs.every(m => m.position.y > 0.4), 'the puffs float above the furniture line');
        // the halo is wider than the puff and the patch lies on the floor under it
        const halos = node.chyRoot.getChildMeshes().filter(m => m.name === 'sporeHalo');
        assert.equal(halos.length, puffs.length);
        assert.ok(node.chyRoot.getChildMeshes().filter(m => m.name === 'sporePad').length >= 5);
        // …and the same room always grows in the same places
        const before = puffs.map(m => [m.position.x.toFixed(3), m.position.z.toFixed(3)].join());
        scene.syncChyMarker(node, {});
        scene.syncChyMarker(node, { chySpore: true });
        const after = node.chyRoot.getChildMeshes().filter(m => m.name === 'sporePuff')
            .map(m => [m.position.x.toFixed(3), m.position.z.toFixed(3)].join());
        assert.deepEqual(after, before, 'a redraw puts the bloom back exactly where it was');
    } finally { scene.syncChyMarker(node, {}); }
});

test('CHY-UI-11: the spores are grains dusted over the whole floor, not one spore the size of the room', () => {
    // «Споры по всей комнате» means the bloom covers the area — it never meant a single puff stretched
    // over the deck. The room is about five units across, so a grain the size of a hand (0.3) is a
    // spore; a sphere a metre wide read as one spore lying across the room.
    const node = scene.roomNodes['002'];
    const dia = m => { m.computeWorldMatrix(true); return m.getBoundingInfo().boundingBox.extendSizeWorld.x * 2; };
    try {
        scene.syncChyMarker(node, { chySpore: true });
        const meshes = node.chyRoot.getChildMeshes();
        const puffs = meshes.filter(m => m.name === 'sporePuff');
        const sizes = puffs.map(dia);
        assert.ok(puffs.length >= 14, 'a dusting of grains, not a handful (' + puffs.length + ')');
        assert.ok(Math.max(...sizes) < 0.3, 'no single spore is bigger than a hand (' + Math.max(...sizes).toFixed(2) + ')');
        assert.ok(Math.min(...sizes) > 0.05, 'and none is invisible (' + Math.min(...sizes).toFixed(2) + ')');
        // Spread over the area: every quarter of the floor holds spores, and the drift reaches the walls.
        const quad = m => (m.position.x >= 0 ? 0 : 2) + (m.position.z >= 0 ? 0 : 1);
        assert.equal(new Set(puffs.map(quad)).size, 4, 'spores in all four quarters of the room');
        const sector = m => Math.min(7, Math.floor(((Math.atan2(m.position.z, m.position.x) + Math.PI) / (Math.PI * 2)) * 8));
        assert.ok(new Set(puffs.map(sector)).size >= 6, 'spread round the room, not piled in one corner');
        assert.ok(Math.max(...puffs.map(m => Math.hypot(m.position.x, m.position.z))) > 2.4, 'the drift reaches the walls');
        // The furniture line: a spore may not sit behind a desk.
        assert.ok(puffs.every(m => m.position.y > 0.4));
        // The glow and the patch under a grain stay in proportion to it.
        const halos = meshes.filter(m => m.name === 'sporeHalo');
        const pads = meshes.filter(m => m.name === 'sporePad');
        assert.equal(halos.length, puffs.length);
        assert.equal(pads.length, puffs.length);
        assert.ok(Math.max(...halos.map(dia)) < 0.75, 'a faint glow, not a bubble (' + Math.max(...halos.map(dia)).toFixed(2) + ')');
        assert.ok(Math.max(...pads.map(dia)) < 0.6, 'small patches, not wide green discs (' + Math.max(...pads.map(dia)).toFixed(2) + ')');
    } finally { scene.syncChyMarker(node, {}); }
});

test('CHY scene 2: the colony is modelled, not a row of olives — and every chytrid grows one', () => {
    // What it looked like: eighteen 6-segment spheres squashed into pancakes plus two 5-sided rods, in
    // front of a high-poly miniature — «палка-палка-огуречик». The spores are now modelled: one lobed
    // pustule geometry with the crown dented in where the shell splits, and each fruiting spore is a
    // pustule on its torn collar with the papilla the spores leave through and two grains still stuck
    // to the shell. The outgrowth, the Deathcap and the Queen all grow the same colony.
    const src = fs.readFileSync(new URL('../client/scene3d.js', import.meta.url), 'utf8');
    const listed = /const CHYTRID_TYPES = new Set\(\[([^\]]+)\]\)/.exec(src);
    assert.ok(listed, 'the chytrid types have their own list');
    const types = listed[1].split(',').map(t => t.trim().replace(/'/g, '')).filter(Boolean);
    const monsters = Object.keys(CHYTRID_TOKEN_VALUES);
    for (const type of monsters) {
        assert.ok(types.includes(type), 'колонию получает и ' + type);
    }
    assert.equal((src.match(/CHYTRID_TYPES\.has\(/g) || []).length, 2, 'обе ветки отрисовки спрашивают этот список');

    // The models themselves, built for each type the way a figure builds them.
    const parent = new B.TransformNode('chyTest', scene.scene);
    const pods = {};
    try {
        for (const type of monsters) {
            const patch = scene.buildChytridPatch({ uid: 'test-' + type, type, root: parent });
            const meshes = patch.getChildMeshes(), names = meshes.map(m => m.name);
            assert.ok(names.includes('chySporePodBody'), type + ': растут плодовые споры');
            assert.ok(names.includes('chySporePodRim'), type + ': у споры разорванный воротник');
            assert.ok(names.includes('chySporePodPapilla'), type + ': у споры есть сосочек');
            pods[type] = names.filter(n => n === 'chySporePodBody').length;
            assert.ok(pods[type] >= 4, type + ': стоит ряд спор, а не одна (' + pods[type] + ')');
            assert.ok(meshes.every(m => m.isPickable === false), type + ': колония не кликается');
            assert.ok(meshes.filter(m => m.name === 'chyMound').length >= 6, type + ': мох лежит вокруг');
            // the models are real geometry: a 16-segment lobed pustule, not a 6-segment ball
            const modelled = meshes.filter(m => /^chy(Mound|Bulk|Spore)$/.test(m.name) || /PodBody$/.test(m.name));
            assert.ok(modelled.length >= 12, type + ': колония собрана из моделей (' + modelled.length + ')');
            for (const m of modelled) {
                const verts = m.getTotalVertices();
                assert.ok(verts >= 600, m.name + ' — 16-сегментная пустула, а не олива (' + verts + ')');
                const pos = m.getVerticesData('position');
                let lo = Infinity, hi = 0;
                for (let i = 0; i < pos.length; i += 3) {
                    const r = Math.hypot(pos[i], pos[i + 1], pos[i + 2]);
                    if (r > 0) { lo = Math.min(lo, r); hi = Math.max(hi, r); }
                }
                assert.ok(hi / lo > 1.08, m.name + ' лепестковая, а не шар (' + (hi / lo).toFixed(3) + ')');
            }
            const body = meshes.find(m => m.name === 'chySporePodBody'), pod = body.parent;
            const pap = meshes.find(m => m.name === 'chySporePodPapilla' && m.parent === pod);
            assert.ok(pap && pap.position.y > body.position.y, type + ': сосочек открывается на макушке');
            assert.ok(pod.position.y < 0.05, type + ': споры стоят на полу, на мху');
            assert.ok(body.scaling.x < 0.6, type + ': спора мельче миниатюры (' + body.scaling.x.toFixed(2) + ')');
            patch.dispose();
        }
        assert.ok(pods.chyQueen > pods.stinkhorn, 'у Королевы колония больше, чем у отростка');
    } finally {
        parent.dispose();
    }

    // The grain on the room marker is the same pustule, so a spore is one organism everywhere.
    const node = scene.roomNodes['002'];
    scene.syncChyMarker(node, { chySpore: true });
    const grain = node.chyRoot.getChildMeshes().find(m => m.name === 'sporePuff');
    assert.ok(grain && grain.getTotalVertices() >= 600, 'спора на маркере комнаты сделана из той же модели');
});

test('TRT-01: a turret stands in its room as a model, not as a mark on the floor', () => {
    // The turret used to exist only as the words «🔫 турель» in the room hover. It is now a gun bolted
    // to the deck: base plate with a status ring, post, and a head that scans — armoured hull, twin
    // barrels with muzzle brakes, optic, magazine and antenna. Its status is secret until someone walks
    // in, so the optic stays neutral while the status is unknown and only takes the colour once it is
    // revealed. A destroyed turret leaves the plate with the head shot off and both barrels on the deck.
    const v = JSON.parse(JSON.stringify(view));
    v.rules = 'original';
    const roomId = Object.keys(v.ship.rooms).find(id => id !== '011');
    const rs = v.roomState[roomId];
    rs.explored = true; rs.tile = 'cafeteria'; rs.objects = []; rs.fire = false; rs.malfunction = false;
    v.turrets = [{ id: 1, room: roomId, status: null, destroyed: false }];
    scene.updateRoom(v, v.ship.rooms[roomId]);
    const node = scene.roomNodes[roomId];
    try {
        const t = node.turret;
        assert.ok(t && !t.root.isDisposed(), 'турель пришла в комнату');
        assert.equal(t.root.parent, node.root, 'модель стоит в комнате');
        assert.ok(Math.abs(t.root.position.y - FLOOR_Y) < 1e-6, 'модель стоит на полу, а не висит');
        const r = Math.hypot(t.root.position.x, t.root.position.z);
        assert.ok(r > 2.6 && r < 5.4, 'модель в открытой части комнаты (r = ' + r.toFixed(2) + ')');
        const away = Math.atan2(t.root.position.x, t.root.position.z);
        for (const a of node.exitAngles) {
            const d = Math.abs(Math.atan2(Math.sin(away - a), Math.cos(away - a)));
            assert.ok(d > 0.6, 'модель не загораживает проход (' + d.toFixed(2) + ' рад)');
        }
        const meshes = t.root.getChildMeshes(), names = meshes.map(m => m.name);
        for (const want of ['turBase', 'turRim', 'turRing', 'turPost', 'turHull', 'turOptic', 'turMag', 'turMast', 'turBarrel', 'turBrake']) {
            assert.ok(names.includes(want), 'в модели есть ' + want);
        }
        assert.equal(names.filter(n => n === 'turBarrel').length, 2, 'два ствола');
        assert.ok(t.head && /^turHead/.test(t.head.name), 'голова — отдельный узел, она поворачивается');
        assert.ok(t.head.getChildMeshes().length >= 8, 'голова собрана, а не один шар (' + t.head.getChildMeshes().length + ')');
        assert.ok(meshes.every(m => m.isPickable === false), 'турель не перехватывает клики по комнате');
        // the hull is 16 segments, not a 6-sided ball on a stick
        assert.ok(meshes.find(m => m.name === 'turHull').getTotalVertices() >= 250, 'корпус — настоящая модель');
        // hidden status leaks nothing: the optic is not painted with the real colour yet
        const neutral = meshes.find(m => m.name === 'turOptic').material.emissiveColor;
        assert.ok(neutral.b > neutral.r * 1.15, 'скрытый статус не подсвечен красным');
        assert.ok(neutral.b < 0.7, 'и не горит как раскрытый');

        // revealed: «цель: все» paints the optic red
        v.turrets[0].status = 'all';
        scene.updateRoom(v, v.ship.rooms[roomId]);
        const red = scene.roomNodes[roomId].turret.root.getChildMeshes().find(m => m.name === 'turOptic').material.emissiveColor;
        assert.ok(red.r > 0.9 && red.r > red.b * 2.5, 'статус «цель: все» — красная оптика');
        v.turrets[0].status = 'inactive';
        scene.updateRoom(v, v.ship.rooms[roomId]);
        const dead = scene.roomNodes[roomId].turret.root.getChildMeshes().find(m => m.name === 'turOptic').material.emissiveColor;
        assert.ok(Math.max(dead.r, dead.g, dead.b) < 0.15, 'неактивная турель почти не светится');

        // the head sweeps the deck
        const head = scene.roomNodes[roomId].turret.head, savedT = scene.t;
        scene.t = 0.6; scene.animate(); const yaw1 = head.rotation.y;
        scene.t = 2.6; scene.animate(); const yaw2 = head.rotation.y;
        scene.t = savedT;
        assert.ok(Math.abs(yaw1 - yaw2) > 0.05, 'голова ведёт обзор (' + yaw1.toFixed(2) + ' → ' + yaw2.toFixed(2) + ')');

        // destroyed: the wreck stays, the gun does not
        v.turrets[0].destroyed = true;
        scene.updateRoom(v, v.ship.rooms[roomId]);
        const wreck = scene.roomNodes[roomId].turret;
        assert.ok(!wreck.head, 'у разбитой турели нет головы');
        const wn = wreck.root.getChildMeshes().map(m => m.name);
        assert.ok(wn.includes('turScorch'), 'под турелью подпалина');
        assert.equal(wn.filter(n => n === 'turBarrel').length, 2, 'стволы лежат на полу');
        assert.ok(!wn.includes('turOptic') && !wn.includes('turHull'), 'стреляного железа не осталось');
        const goneRoot = wreck.root;
        v.turrets = [];
        scene.updateRoom(v, v.ship.rooms[roomId]);
        assert.ok(goneRoot.isDisposed(), 'уехавшая турель уносит модель с собой');
        assert.ok(!scene.roomNodes[roomId].turret, 'и не оставляет ссылки');
        // a game that is not the Original rules never shows a turret
        v.rules = 'redux'; v.turrets = [{ id: 2, room: roomId, status: 'all', destroyed: false }];
        scene.updateRoom(v, v.ship.rooms[roomId]);
        assert.ok(!scene.roomNodes[roomId].turret, 'в Redux турелей нет');
    } finally {
        delete v.turrets;
        scene.updateRoom(view, view.ship.rooms[roomId]);
    }
});

test('SCN-18: a long room name wraps on its plate instead of being cut off', () => {
    // «Управление системой оповещения» used to be painted at one fixed 42 px and simply ran off both
    // sides of the plate, so the room read as «вление сист…ой оповещ». The name now keeps inside the
    // 512-px label: it shrinks, and if it still does not fit it goes onto a second line.
    const plane = scene.roomNodes['011'].label;
    const keep = plane.metadata.dt._ctx;
    const paint = (big, small) => {
        const rec = recorderCtx();
        plane.metadata.dt._ctx = rec;
        plane.metadata.text = null;
        scene.setLabel(plane, big, small, '#ffffff');
        plane.metadata.dt._ctx = keep;
        plane.metadata.text = null;
        return rec.texts.map(t => Object.assign({ width: 0.55 * pxOf(t.font) * t.t.length }, t));
    };
    try {
        for (const name of ['Управление системой оповещения', 'Контроль воздушных шлюзов и вентиляции']) {
            const texts = paint('011', name);
            assert.ok(texts.length >= 2, '«' + name + '» разбито на строки');
            for (const t of texts) {
                assert.ok(t.width <= 512, '«' + t.t + '» шире планшета (' + t.width.toFixed(0) + ' px)');
                assert.ok(t.x - t.width / 2 >= -1 && t.x + t.width / 2 <= 513, '«' + t.t + '» выходит за край');
                assert.ok(t.y > 4 && t.y <= 156, '«' + t.t + '» по высоте внутри планшета');
            }
            assert.equal(texts.slice(1).map(t => t.t).join(' '), name, 'имя не потеряло ни слова');
        }
        // a short name keeps its one line and its big number
        const short = paint('011', 'Лаборатория');
        assert.equal(short.length, 2, 'номер и одна строка имени');
        assert.equal(short[1].t, 'Лаборатория');
        assert.equal(pxOf(short[1].font), 42, 'короткое имя не мельчает');
        assert.equal(pxOf(short[0].font), 64, 'номер остаётся крупным');
    } finally {
        plane.metadata.text = null;
        scene.setLabel(plane, '011', '', '#ffffff');
    }
});

test('SCN-17: a corridor shows only the half next to an explored room', () => {
    // ru: пока комната не разведана, её половина коридора (арки, стойка поворота, лоток) скрыта; с
    // разведанной — показана. Сама «одиночная балка» без арки — предмет теста DR-07 в doors.test.mjs:
    // стойка поворота лежит в списке своей половины, а не в общей статике коридора.
    const on = (m) => { let c = m; while (c) { if (c.isEnabled && !c.isEnabled()) return false; c = c.parent; } return true; };
    const v = JSON.parse(JSON.stringify(view));
    for (const id of Object.keys(v.roomState)) v.roomState[id].explored = false;
    const isSlot = (id) => ['slot1', 'slot2'].includes(v.ship.rooms[id].kind);
    const c = Object.values(v.ship.corridors).find(c2 => isSlot(c2.a) && isSlot(c2.b));
    assert.ok(c, 'на доске есть коридор между двумя слотами');
    const node = scene.corridorNodes[c.id];
    scene.updateCorridor(v, c);
    assert.ok(node.ribsA.length > 0 && node.ribsB.length > 0, c.id + ': у коридора две половины арок');
    assert.equal(node.ribsA.filter(on).length, 0, c.id + ': половина неразведанной комнаты скрыта');
    assert.equal(node.ribsB.filter(on).length, 0, c.id + ': вторая половина тоже');
    v.roomState[c.a].explored = true;
    scene.updateCorridor(v, c);
    assert.equal(node.ribsA.filter(on).length, node.ribsA.length, c.id + ': половина разведанной комнаты видна вся');
    assert.equal(node.ribsB.filter(on).length, 0, c.id + ': вторая половина остаётся скрытой');
    scene.update(view, ROOM_TILES, INTRUDER_NAMES, []);   // leave the shared scene as the other tests expect it
});

// Geometry signatures use the actual vertices and world transforms, not names or mesh counts.
const geometrySignature = ch => ch.root.getChildMeshes().filter(m => m.name !== 'flash').map(m => {
    const round = n => Math.abs(n) < 0.000005 ? 0 : Number(n.toFixed(5));
    m.computeWorldMatrix(true);
    return JSON.stringify([(m.getVerticesData(B.VertexBuffer.PositionKind) || []).map(round), Array.from(m.getWorldMatrix().m, round)]);
}).sort();

test('LAB-04: every preset has distinct geometry, the original and other characters stay unchanged', async () => {
    const { buildCharacter, DEFAULTS } = await import('../client/characters.js');
    const { LABRAT_PARTS, characterParts } = await import('../shared/appearance.mjs');
    const signature = (charId, parts) => {
        const ch = buildCharacter(scene.scene, charId, {}, parts), result = geometrySignature(ch);
        ch.root.dispose();
        return result;
    };
    const defaults = characterParts('labrat');
    const original = signature('labrat');
    // The original patient keeps the repaired neck and hair, with sleeves covering the upper arms.
    assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
        '27686d1c98429667fdc2a624f9001dbd5968114250f7a15fa4e65e4438a0f7ff');
    assert.deepEqual(signature('labrat', defaults), original, 'omitting parts preserves the original model');
    for (const slot of LABRAT_PARTS) {
        const variants = slot.options.map(option => JSON.stringify(signature('labrat', { ...defaults, [slot.id]: option.id })));
        assert.equal(new Set(variants).size, variants.length, `every ${slot.id} choice needs distinct geometry`);
    }
    assert.deepEqual(signature('labrat'), original, 'building presets did not mutate the shared spec');
    for (const charId of Object.keys(DEFAULTS).filter(id => id !== 'labrat')) {
        assert.deepEqual(signature(charId, { hair: 'messy', outfit: 'torn', eyes: 'tails', implants: 'wrapped' }), signature(charId),
            `${charId} ignores Lab Rat presets`);
    }
});

test('LAB-06: 108 hair, blindfold, gown and ankle combinations preserve the patient features', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { LABRAT_PARTS } = await import('../shared/appearance.mjs');
    const options = id => LABRAT_PARTS.find(slot => slot.id === id).options.map(option => option.id);
    const colors = { skin: '#123456', hair: '#234567', gown: '#345678', pants: '#456789', bandage: '#56789a', lights: '#6789ab' };
    let checked = 0;
    for (const hair of options('hair')) for (const eyes of options('eyes'))
        for (const outfit of options('outfit')) for (const ankle of options('ankle')) {
            const parts = { hair, eyes, outfit, ankle }, label = JSON.stringify(parts);
            const ch = buildCharacter(scene.scene, 'labrat', {}, parts), meshes = ch.root.getChildMeshes();
            const band = meshes.find(m => m.name === 'lab_blindfold');
            assert.ok(band && ch.zones.bandage.includes(band), label + ': cloth over eyes');
            const bbox = band.getBoundingInfo().boundingBox;
            assert.ok(bbox.maximum.y - bbox.minimum.y >= 0.099, label + ': full-height blindfold');
            assert.ok(ch.zones.gown.some(m => m.name === 'lab_gown'), label + ': patient gown');
            assert.ok(ch.zones.lights?.length >= 2, label + ': implant connections');
            if (eyes === 'tails') {
                const tails = ch.zones.bandage.filter(m => m.name === 'lab_blindfold_tail');
                assert.equal(tails.length, 2, label + ': two hanging ties');
                if (hair === 'ponytail') {
                    const hairBack = Math.min(...ch.zones.hair.map(m => m.position.z + m.getBoundingInfo().boundingBox.minimum.z));
                    assert.ok(tails.every(m => m.position.z + m.getBoundingInfo().boundingBox.maximum.z < hairBack), label + ': ties remain visible over the ponytail');
                }
            }
            for (const side of ['legL', 'legR']) {
                assert.ok(ch.zones.skin.some(m => m.parent.name === side && m.position.y < -1.2), label + ': bare ' + side);
            }
            assert.ok(meshes.some(m => m.material?.diffuseColor.toHexString() === '#F4F6F8'
                && Math.abs(m.position.x - 0.1) < 0.001 && Math.abs(m.position.y - 1.9) < 0.001), label + ': ID tag');
            if (outfit === 'torn') {
                const hem = meshes.filter(m => m.metadata?.labHemFlap);
                assert.equal(hem.length, 4, label + ': separate irregular flaps');
                ch.animate(0.1, true); ch.animate(0.2, true);
                assert.ok(hem.every(m => m.parent.name === 'lab_gown_hem'), label + ': hem is not pulled onto a leg');
            }
            ch.setColors(colors);
            for (const [zone, hex] of Object.entries(colors)) {
                assert.ok(ch.zones[zone]?.length, label + ': ' + zone + ' is paintable');
                assert.ok(ch.zones[zone].every(m => m.material.diffuseColor.toHexString().toLowerCase() === hex), label + ': ' + zone + ' color');
            }
            ch.root.dispose(); checked++;
        }
    assert.equal(checked, 108);
});

test('LAB-05: the table rebuilds a changed appearance and removes the old shadow casters', () => {
    const v = JSON.parse(JSON.stringify(view));
    const p = v.players[0]; p.charId = 'labrat'; p.parts = { hair: 'loose', eyes: 'bandage', outfit: 'gown', ankle: 'classic' };
    scene.updateCharacters(v);
    const first = scene.chars[p.id];
    const oldRoot = first.ch.root, oldMeshes = oldRoot.getChildMeshes();
    assert.ok(first.grab && first.label, 'the table figure has its hitbox and label');
    scene.updateCharacters(v);
    assert.equal(scene.chars[p.id].ch.root, oldRoot, 'unchanged parts do not rebuild the figure');
    p.parts = { ...p.parts, hair: 'messy', eyes: 'layered' };
    scene.updateCharacters(v);
    const rebuilt = scene.chars[p.id];
    assert.notEqual(rebuilt.ch.root, oldRoot, 'new preset builds a new figure');
    assert.equal(oldRoot.isDisposed(), true, 'the old figure was disposed');
    assert.ok(rebuilt.grab && rebuilt.label, 'hitbox and label were recreated');
    assert.equal(rebuilt.grab.metadata.player, p.id, 'the hitbox still selects the right player');
    const shadowList = scene.shadows.getShadowMap().renderList || [];
    assert.ok(oldMeshes.every(m => !shadowList.includes(m)), 'old meshes no longer cast shadows');
    assert.ok(rebuilt.ch.root.getChildMeshes().some(m => shadowList.includes(m)), 'the new figure casts shadows');
    scene.updateCharacters(view);
});

test('SENTRY-03: the repaired classic is stable and each option changes real geometry', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { SENTRY_PARTS, characterParts } = await import('../shared/appearance.mjs');
    const signature = parts => {
        const ch = buildCharacter(scene.scene, 'sentry', {}, parts), result = geometrySignature(ch);
        ch.root.dispose();
        return result;
    };
    const original = signature();
    // Classic retains the optics and two-handed grip; the cloak now sits under the pack.
    assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
        'aaac7c1f3acdf3ab507043f3761788fa6e64c05df3147d3284caccd8356e1fb1');
    const defaults = characterParts('sentry');
    assert.deepEqual(signature(defaults), original);
    for (const slot of SENTRY_PARTS) {
        const variants = slot.options.map(option => JSON.stringify(signature({ ...defaults, [slot.id]: option.id })));
        assert.equal(new Set(variants).size, variants.length, `${slot.id}: each option changes geometry`);
    }
    assert.deepEqual(signature(), original, 'presets do not mutate the original spec');
});

test('SENTRY-04: optics, respirator, shoulder and cloak combinations retain the gear and rig', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { SENTRY_PARTS } = await import('../shared/appearance.mjs');
    const options = id => SENTRY_PARTS.find(slot => slot.id === id).options.map(option => option.id);
    const colors = { armor: '#123456', accent: '#234567', pants: '#345678', helmet: '#456789', visor: '#56789a', cloak: '#6789ab' };
    let checked = 0;
    for (const optics of options('optics')) for (const respirator of options('respirator'))
        for (const shoulders of options('shoulders')) for (const cloak of options('cloak')) {
            const parts = { optics, respirator, shoulders, cloak }, label = JSON.stringify(parts);
            const ch = buildCharacter(scene.scene, 'sentry', {}, parts), meshes = ch.root.getChildMeshes();
            assert.ok(ch.zones.helmet.some(m => m.name === 'sentry_helmet'), label + ': sealed helmet');
            assert.ok(ch.zones.visor.some(m => m.name === 'sentry_visor'), label + ': visor');
            assert.ok(meshes.some(m => m.metadata?.sentryMask), label + ': respirator');
            assert.equal(meshes.filter(m => m.metadata?.sentryFilter).length, 2, label + ': filters');
            assert.equal(ch.zones.visor.filter(m => m.name === 'sentry_lens').length, optics === 'cluster' ? 4 : 3, label + ': night optics');
            assert.ok(meshes.some(m => m.metadata?.sentryCloakBack), label + ': cape');
            const gun = ch.root.getDescendants().find(n => n.name === 'gun');
            assert.ok(gun && gun.getChildMeshes().length >= 6, label + ': weapon remains attached');
            if (cloak !== 'classic') {
                const drape = ch.root.getDescendants().find(n => n.name === 'sentry_cloak_drape');
                assert.ok(drape && drape.parent === ch.root, label + ': cape stays on the torso');
            }
            const pads = meshes.filter(m => m.metadata?.sentryShoulder);
            assert.equal(pads.length, 2, label + ': independent shoulder supports');
            assert.ok(pads.every(m => ['armL', 'armR'].includes(m.parent?.name)), label + ': shoulders follow the arms');
            ch.animate(0.1, true); ch.animate(0.2, true);
            assert.ok(pads.every(m => ['armL', 'armR'].includes(m.parent?.name)), label + ': shoulders remain attached in motion');
            ch.setColors(colors);
            for (const [zone, hex] of Object.entries(colors)) {
                assert.ok(ch.zones[zone]?.length, label + ': ' + zone + ' is paintable');
                assert.ok(ch.zones[zone].every(m => m.material.diffuseColor.toHexString().toLowerCase() === hex), label + ': ' + zone + ' color');
            }
            ch.root.dispose(); checked++;
        }
    assert.equal(checked, 81);
});

test('SENTRY-05: changing the Sentry appearance rebuilds the table figure without stale shadows', () => {
    const v = JSON.parse(JSON.stringify(view));
    const p = v.players[0]; p.charId = 'sentry';
    p.parts = { optics: 'classic', respirator: 'classic', shoulders: 'classic', cloak: 'classic' };
    scene.updateCharacters(v);
    const first = scene.chars[p.id], oldRoot = first.ch.root, oldMeshes = oldRoot.getChildMeshes();
    scene.updateCharacters(v);
    assert.equal(scene.chars[p.id].ch.root, oldRoot, 'unchanged figure is reused');
    p.parts = { optics: 'binocular', respirator: 'ribbed', shoulders: 'heavy', cloak: 'split' };
    scene.updateCharacters(v);
    const rebuilt = scene.chars[p.id];
    assert.notEqual(rebuilt.ch.root, oldRoot);
    assert.equal(oldRoot.isDisposed(), true);
    assert.equal(rebuilt.grab.metadata.player, p.id);
    const shadowList = scene.shadows.getShadowMap().renderList || [];
    assert.ok(oldMeshes.every(m => !shadowList.includes(m)));
    assert.ok(rebuilt.ch.root.getChildMeshes().some(m => shadowList.includes(m)));
    scene.updateCharacters(view);
});

const CREW_ORIGINAL_HASHES = {
    soldier: '6624ae8a142e282335ebfb4942f1fc3d99f197713baf48e0227c2597f425dec3',
    // The original Scout keeps its geometry apart from the repaired neck joint.
    scout: 'df384fe680d4ebeba9fd313f63d01f52025246a31f100b52db4a029b55caa20e',
    // The original Mechanic is unchanged except for the repaired neck and waist joints.
    mechanic: 'a97e7e4e829cb149f9626da7623e6381934dd52237c297196f8a9809df2cb401',
    // The original Pilot keeps its shape except for the repaired closed coat and joined hem.
    pilot: '0b317008a6d597f46cda0d8b6ce08fc48489a939abc0f7ed5ef1ae8e44ac9650',
    // The Hacker's loose cable rods at the neck were removed on the player's request.
    hacker: '8239b05a8500165fc7d31013c764d82208e66e3d6001e27a144ddbd22934b1d5',
    // The original Scientist keeps its pose and equipment; only the neck joint was lengthened.
    scientist: '776876a693bef7e043c3420d3c0b949ee4eb6f9a2157bb1e14be538df7d63682',
    // Medic: joined neck, concealed nose, and a cap enlarged to cover all hairstyles.
    medic: '88a921309c55ee344371f5c2b6a86d9d1df4f2f690e7de53b3bdf05f7dd4ba41',
    // Janitor: rebuilt single-canister vacuum and repaired moving wand/nozzle.
    janitor: '0ab79fc75829bf654809c135da33e48e667275d1a5db8e30ae2958be13c1cb16',
    // Director: repaired neck; the original guard has joined joints, moving limbs and clears the sleeve.
    ceo: '2b2c18cf4d057f2eaf93bc20f9a7eabeb3a62e3762773b3d26768bd3301b5def',
    // The original Android only gains a connected neck.
    android: 'a877b7b9066f502aacb19e91aebe3978d773cb5acef01a1f9aae92bab7bc2f78',
    // Convict: connected neck, covered shoulders and cuffs, with the original muzzle outside the face.
    convict: 'e4048536f8252b596e94bf2b06128c656a21d5176bcb10c1afe0ace76b27d348',
    // Psychologist: connected neck and shoulders, drones moved clear of the headsets.
    psych: '25d68589b6316181fd362110094614b1d5d14b408e943924f4ba455ad490f167',
    // Hunter: connected neck/waist, hands posed around the rifle, Laika rigged with a joined neck.
    bounty: 'bc9c9ce274d40cdf9329a0cce7dfa5d667c50b146cba35650ef710cc695c621c',
    // Captain: connected neck, waist and shoulders, with the original suit retained.
    captain: '28e82c72331869319dc21daa40a51458603d9ea4e621d101dc571bb5f808811b',
    // Survivor: rebuilt original short hair and smaller bandana tie; other hair is unchanged.
    survivor: '2982790e25c0346601b5d059191fa8cd5451730dc07598dbd79699f4bdea73f8',
    // Xenobiologist: visible sample and glasses fitted in front of the face.
    xeno: 'a7754b1c6fdd893a0d2abe18211d27ee6f41fd6c429daf3d80235836ebcac7bf',
};

test('CREW-03: original miniatures stay stable after joint repairs and every option changes real geometry', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { CREW_PARTS, characterParts } = await import('../shared/appearance.mjs');
    const signature = (id, parts) => {
        const ch = buildCharacter(scene.scene, id, {}, parts), result = geometrySignature(ch);
        ch.root.dispose(); return result;
    };
    for (const [id, slots] of Object.entries(CREW_PARTS)) {
        const original = signature(id), defaults = characterParts(id);
        assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'), CREW_ORIGINAL_HASHES[id], id + ': original geometry');
        assert.deepEqual(signature(id, defaults), original, id + ': explicit defaults');
        for (const slot of slots) {
            const variants = slot.options.map(option => JSON.stringify(signature(id, { ...defaults, [slot.id]: option.id })));
            assert.equal(new Set(variants).size, slot.options.length, `${id}/${slot.id}: each option has distinct vertices/transforms`);
        }
        assert.deepEqual(signature(id), original, id + ': no mutation of shared spec');
    }
});

test('CREW-04: all combinations retain their equipment, paintability and attached geometry', async () => {
    const { CREW_PARTS } = await import('../shared/appearance.mjs');
    // Babylon retains sizeable internal caches after disposing meshes. Run each role in an
    // isolated process so exhaustive 3^5 checks also fit Node's normal heap limit.
    const worker = fileURLToPath(new URL('./crew-combinations.worker.mjs', import.meta.url));
    let checked = 0;
    for (const [id, slots] of Object.entries(CREW_PARTS)) {
        const result = spawnSync(process.execPath, [worker, id], { encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
        assert.equal(result.status, 0, `${id}: worker failed: ${result.stderr || result.error || result.stdout}`);
        const match = result.stdout.match(/RESULT (\d+)/);
        assert.ok(match, id + ': worker reported its combination count');
        const count = Number(match[1]);
        assert.equal(count, slots.reduce((n, s) => n * s.options.length, 1), id + ': every combination checked');
        checked += count;
    }
    assert.equal(checked, 16 * 243);
});

test('CREW-05: extra shoulders, bracers, wheels and companions move with their originals', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const [id, parts, slot, ancestor] of [
        ['soldier', { shoulders: 'extended' }, 'shoulders', 'armL'],
        ['scout', { bracer: 'display' }, 'bracer', 'armL'],
        ['hacker', { arms: 'terminal' }, 'arms', 'armL'],
        ['bounty', { armor: 'heavy' }, 'armor', 'armL'],
        ['captain', { shoulders: 'layered' }, 'shoulders', 'armL'],
        ['scientist', { chair: 'spoked' }, 'chair', 'wheel'],
        ['ceo', { robot: 'sensor' }, 'robot', 'robot'],
        ['psych', { drones: 'rotors' }, 'drones', 'drone'],
        ['bounty', { dog: 'packs' }, 'dog', 'dog'],
        ['xeno', { probe: 'twin' }, 'probe', 'scanHead'],
    ]) {
        const ch = buildCharacter(scene.scene, id, {}, parts);
        const extra = ch.root.getChildMeshes().filter(m => m.name === `crew_${id}_${slot}`);
        const hasAncestor = m => { for (let p = m.parent; p; p = p.parent) if (p.name === ancestor) return true; return false; };
        assert.ok(extra.some(hasAncestor), `${id}/${slot} follows ${ancestor}`);
        ch.animate(0.1, true); ch.animate(0.2, true);
        assert.ok(extra.some(hasAncestor), `${id}/${slot} stays attached while running`);
        ch.root.dispose();
    }
});

test('CREW-06: every customized crew figure is rebuilt on the table without stale shadows', async () => {
    const { CREW_PARTS, characterParts } = await import('../shared/appearance.mjs');
    const v = JSON.parse(JSON.stringify(view)), p = v.players[0];
    for (const [id, slots] of Object.entries(CREW_PARTS)) {
        p.charId = id; p.parts = characterParts(id);
        scene.updateCharacters(v);
        const first = scene.chars[p.id], old = first.ch.root, oldMeshes = old.getChildMeshes();
        scene.updateCharacters(v);
        assert.equal(scene.chars[p.id].ch.root, old, id + ': unchanged figure is reused');
        p.parts = Object.fromEntries(slots.map(s => [s.id, s.options[2].id]));
        scene.updateCharacters(v);
        const changed = scene.chars[p.id];
        assert.notEqual(changed.ch.root, old, id + ': new choices rebuild');
        assert.equal(old.isDisposed(), true, id + ': old figure disposed');
        assert.equal(changed.grab.metadata.player, p.id, id + ': hitbox still works');
        const shadowList = scene.shadows.getShadowMap().renderList || [];
        assert.ok(oldMeshes.every(m => !shadowList.includes(m)), id + ': old shadow casters removed');
        assert.ok(changed.ch.root.getChildMeshes().some(m => shadowList.includes(m)), id + ': new shadow casters added');
    }
    scene.updateCharacters(view);
});

test('CREW-07: workshop framing sets its target before the orbit and restores the lobby camera', async () => {
    const { setPreviewCameraPose } = await import('../client/scene3d.js');
    const cam = new B.ArcRotateCamera('workshop-test', -1.17, 1.25, 4.4, new B.Vector3(0, 0.95, 0), scene.scene);
    const original = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius, target: cam.target.clone() };
    cam.inertialAlphaOffset = 0.2; cam.inertialRadiusOffset = 0.3;
    const workshop = { alpha: Math.PI / 2 - 0.28, beta: 1.3, radius: 3.7, target: new B.Vector3(-0.2, 0.95, 0) };
    setPreviewCameraPose(cam, workshop);
    assert.equal(cam.alpha, workshop.alpha); assert.equal(cam.beta, workshop.beta); assert.equal(cam.radius, workshop.radius);
    assert.deepEqual(cam.target.asArray(), workshop.target.asArray());
    assert.equal(cam.inertialAlphaOffset, 0); assert.equal(cam.inertialRadiusOffset, 0);
    // Render once so the camera position catches up, then restore a different target and orbit.
    cam.getViewMatrix(true);
    setPreviewCameraPose(cam, original);
    assert.equal(cam.alpha, original.alpha); assert.equal(cam.beta, original.beta); assert.equal(cam.radius, original.radius);
    assert.deepEqual(cam.target.asArray(), original.target.asArray());
    cam.dispose();
});

test('CREW-08: the Survivor’s bandana ties remain outside every radio pack and hair combination', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const hair of ['classic', 'wavy', 'long']) for (const radio of ['classic', 'dual', 'caged']) {
        const ch = buildCharacter(scene.scene, 'survivor', {}, { hair, radio, bandana: 'tails' }); ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), ties = meshes.filter(m => m.metadata?.survivorBandanaTie);
        const packs = meshes.filter(m => m.metadata?.appearancePart?.slot === 'radio');
        assert.equal(ties.length, 2, `${hair}/${radio}: two cloth ends`);
        for (const t of [0, 0.1, 0.2, 0.3]) {
            ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
            assert.ok(ties.every(m => m.parent?.name === 'survivor_bandana_ties' && m.parent.parent === ch.root), 'ties follow the body, not the arm');
            for (const tie of ties) for (const pack of packs)
                assert.ok(!tie.intersectsMesh(pack, true), `${hair}/${radio}: cloth end remains outside the radio at ${t}`);
        }
        ch.root.dispose();
    }
});

// Role stress tests create thousands of meshes. Give each test its own headless scene so
// Babylon's per-scene caches can be released between roles rather than accumulating in the
// shared board scene until Node runs out of memory.
const roleTestScene = { scene: null, engine: null };
test.beforeEach(t => {
    if (!t.name.startsWith('ROLE-')) return;
    roleTestScene.engine = new B.NullEngine();
    roleTestScene.scene = new B.Scene(roleTestScene.engine);
});
test.afterEach(t => {
    if (!t.name.startsWith('ROLE-')) return;
    roleTestScene.scene.dispose();
    roleTestScene.engine.dispose();
    roleTestScene.scene = roleTestScene.engine = null;
});

test('ROLE-01: reworked crew options replace the original meshes, rather than overlaying them', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { CREW_PARTS, characterParts } = await import('../shared/appearance.mjs');
    const partMeshes = (ch, slot) => ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === slot);
    const signature = meshes => geometrySignature({ root: { getChildMeshes: () => meshes } });
    for (const id of ['soldier', 'scout', 'mechanic', 'pilot', 'hacker', 'scientist', 'medic', 'janitor', 'ceo', 'android', 'convict', 'psych', 'bounty', 'captain', 'survivor', 'xeno']) for (const slot of CREW_PARTS[id]) {
        const original = buildCharacter(roleTestScene.scene, id, {}, characterParts(id));
        const base = partMeshes(original, slot.id);
        assert.ok(base.length >= 2, `${id}/${slot.id}: the original part is marked`);
        assert.ok(base.every(m => m.metadata.appearancePart.variant === 'classic'));
        const old = signature(base);
        for (const option of slot.options.slice(1)) {
            const ch = buildCharacter(roleTestScene.scene, id, {}, { [slot.id]: option.id });
            const selected = partMeshes(ch, slot.id);
            assert.ok(selected.length >= 2, `${id}/${slot.id}/${option.id}: complete replacement`);
            assert.ok(selected.every(m => m.metadata.appearancePart.variant === option.id), `${id}/${slot.id}: no original parts remain`);
            const now = new Set(signature(selected));
            assert.ok(old.filter(s => !now.has(s)).length >= 2, `${id}/${slot.id}/${option.id}: original geometry actually removed`);
            ch.root.dispose();
        }
        original.root.dispose();
    }
});

test('ROLE-02: sealed helmets cover the head, while panoramic glass and welding goggles expose a face', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const [id, slot, choice, visibleFace] of [
        ['soldier', 'helmet', 'braced', false], ['soldier', 'helmet', 'caged', true],
        ['mechanic', 'shield', 'framed', false], ['mechanic', 'shield', 'twinlamp', true],
    ]) {
        const ch = buildCharacter(roleTestScene.scene, id, {}, { [slot]: choice });
        const head = ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === slot);
        assert.equal(head.some(m => (ch.zones.skin || []).includes(m)), visibleFace, `${id}/${choice}: face visibility`);
        ch.root.dispose();
    }
});

test('ROLE-03: replacement shoulder armour, rifles and welders stay on their animated supports', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const hasAncestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const shoulders of ['layered', 'extended']) for (const rifle of ['classic', 'compact', 'modular']) {
        const ch = buildCharacter(roleTestScene.scene, 'soldier', {}, { shoulders, rifle, suit: 'heavy' });
        const plates = ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === 'shoulders');
        assert.ok(plates.some(m => hasAncestor(m, 'armL')) && plates.some(m => hasAncestor(m, 'armR')));
        assert.ok(plates.every(m => hasAncestor(m, 'armL') || hasAncestor(m, 'armR')));
        const gun = ch.root.getDescendants().find(n => n.name === 'gun');
        const initial = gun.position.z; ch.animate(0, true); ch.shoot(); ch.animate(0.05, true);
        assert.ok(gun.position.z < initial, `${rifle}: recoil moves the replacement rifle`);
        ch.root.dispose();
    }
    for (const welder of ['classic', 'torch', 'cutter']) {
        const ch = buildCharacter(roleTestScene.scene, 'mechanic', {}, { welder });
        const meshes = ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === 'welder');
        assert.ok(meshes.length && meshes.every(m => hasAncestor(m, 'armR')), `${welder}: follows the right hand`);
        ch.animate(0.1, true); ch.animate(0.2, true);
        assert.ok(meshes.every(m => hasAncestor(m, 'armR')));
        ch.root.dispose();
    }
});

test('ROLE-05: Mechanic neck, waist and hips stay connected for every choice while walking', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const { CREW_PARTS } = await import('../shared/appearance.mjs');
    const combos = CREW_PARTS.mechanic.reduce((acc, slot) => acc.flatMap(old => slot.options.map(o => ({ ...old, [slot.id]: o.id }))), [{}]);
    const hasAncestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    const engine = new B.NullEngine(), testScene = new B.Scene(engine);
    for (const parts of combos) {
        const ch = buildCharacter(testScene, 'mechanic', {}, parts);
        const meshes = ch.root.getChildMeshes(), byName = name => meshes.find(m => m.name === name);
        const neck = byName('mechanic_neck_joint'), torso = byName('mechanic_torso');
        const waist = byName('mechanic_waist_joint'), pelvis = byName('mechanic_pelvis');
        const heads = meshes.filter(m => m.metadata?.appearancePart?.slot === 'shield');
        const legs = side => meshes.filter(m => m.metadata?.appearancePart?.slot === 'outfit' && (ch.zones.overall || []).includes(m) && hasAncestor(m, side));
        const label = JSON.stringify(parts);
        assert.ok(neck && torso && waist && pelvis, label + ': named structural joints');
        for (const [t, moving] of [[0, false], [0.1, true], [0.2, true], [0.3, true], [0.4, true], [0.5, true], [0.6, true], [0.7, true]]) {
            ch.animate(t, moving);
            for (const m of meshes) m.computeWorldMatrix(true);
            assert.ok(neck.intersectsMesh(torso, false), label + ': neck touches the torso at ' + t);
            assert.ok(heads.some(m => neck.intersectsMesh(m, false)), label + ': neck touches the chosen head at ' + t);
            assert.ok(waist.intersectsMesh(torso, false) && waist.intersectsMesh(pelvis, false), label + ': waist bridges torso and pelvis at ' + t);
            for (const side of ['legL', 'legR']) assert.ok(legs(side).some(m => pelvis.intersectsMesh(m, false)), label + ': pelvis touches ' + side + ' at ' + t);
        }
        ch.root.dispose();
    }
    testScene.dispose(); engine.dispose();
    assert.equal(combos.length, 243);
});

test('ROLE-06: Scout and Pilot replacement equipment follows the correct animated supports', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const hasAncestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const hair of ['classic', 'braid', 'tied']) for (const vest of ['classic', 'plated', 'pouches']) {
        const ch = buildCharacter(roleTestScene.scene, 'scout', {}, { hair, vest });
        const meshes = ch.root.getChildMeshes(), find = name => meshes.find(m => m.name === name);
        for (const t of [0, 0.1, 0.2, 0.3, 0.4]) {
            ch.animate(t, true); for (const m of meshes) m.computeWorldMatrix(true);
            const neck = find('scout_neck_joint');
            assert.ok(neck.intersectsMesh(find('scout_head'), false) && neck.intersectsMesh(find('scout_torso'), false), `${hair}/${vest}: head and torso remain joined`);
        }
        ch.root.dispose();
    }
    for (const shoulders of ['classic', 'compact', 'segmented']) for (const bracer of ['classic', 'display', 'cells']) for (const rifle of ['classic', 'carbine', 'long']) {
        const ch = buildCharacter(roleTestScene.scene, 'scout', {}, { shoulders, bracer, rifle });
        const part = slot => ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === slot);
        assert.ok(part('shoulders').some(m => hasAncestor(m, 'armL')) && part('shoulders').some(m => hasAncestor(m, 'armR')));
        assert.ok(part('bracer').every(m => hasAncestor(m, 'armL')));
        const gun = ch.root.getDescendants().find(n => n.name === 'gun');
        assert.ok(part('rifle').every(m => hasAncestor(m, 'gun')), rifle + ': rifle stays slung');
        const z = gun.position.z; ch.animate(0, true); ch.shoot(); ch.animate(0.05, true);
        assert.ok(gun.position.z < z, rifle + ': rifle still has recoil');
        ch.animate(0.2, true); assert.ok(part('bracer').every(m => hasAncestor(m, 'armL')));
        ch.root.dispose();
    }
    for (const sidearm of ['classic', 'compact', 'long']) for (const coat of ['classic', 'lapels', 'long']) {
        const ch = buildCharacter(roleTestScene.scene, 'pilot', {}, { sidearm, coat });
        const weapons = ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === 'sidearm');
        const gun = ch.root.getDescendants().find(n => n.name === 'gun');
        assert.ok(weapons.length && weapons.every(m => hasAncestor(m, 'gun') && hasAncestor(m, 'armR')), sidearm + ': sidearm in the moving hand');
        if (coat === 'long') {
            const tails = ch.root.getDescendants().find(n => n.name === 'pilot_coat_tails');
            assert.ok(tails && tails.parent === ch.root, 'the long coat remains attached to the torso, not the legs');
        }
        if (coat !== 'classic') {
            const fur = ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === 'coat' && m.material.diffuseColor?.toHexString().toLowerCase() === '#d9cdb0');
            const collar = fur.find(m => m.parent === ch.root && m.position.x === 0 && Math.abs(m.position.y - (coat === 'long' ? 2.19 : 2.17)) < 0.001);
            const bridges = fur.filter(m => m.parent === ch.root && Math.abs(m.position.y - 2.13) < 0.001 && Math.abs(m.position.z - 0.26) < 0.001);
            const lapels = fur.filter(m => m.parent === ch.root && Math.abs(m.position.z - 0.345) < 0.001);
            for (const m of fur) m.computeWorldMatrix(true);
            assert.ok(collar && bridges.length === 2 && lapels.length === 2, coat + ': fur collar and lapels exist');
            for (const bridge of bridges) assert.ok(bridge.intersectsMesh(collar, false) && lapels.some(m => Math.sign(m.position.x) === Math.sign(bridge.position.x) && bridge.intersectsMesh(m, false)), coat + ': lapels join the collar');
        }
        const z = gun.position.z; ch.animate(0, true); ch.shoot(); ch.animate(0.05, true);
        assert.ok(gun.position.z < z, sidearm + ': recoil');
        ch.root.dispose();
    }
});

test('ROLE-07: Hacker masks seal the face and neck; cyber-arms and smartguns follow the rig', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const hasAncestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const hood of ['classic', 'rimmed', 'long']) for (const mask of ['classic', 'seams', 'vented']) {
        const ch = buildCharacter(roleTestScene.scene, 'hacker', {}, { hood, mask });
        const meshes = ch.root.getChildMeshes(), skin = ch.zones.skin;
        ch.setColors({ skin: '#ffbbaa', hood: '#637a51', lights: '#32ffee' });
        assert.equal(meshes.find(m => m.name === 'hacker_face_underlay').material.diffuseColor.toHexString().toLowerCase(), '#1a1d21', 'the balaclava stays opaque when skin is repainted');
        // Test in builder coordinates and temporarily enable picking for the miniature meshes.
        ch.root.scaling.setAll(1); for (const m of meshes) m.isPickable = true;
        const relevant = m => skin.includes(m) || m.name === 'hacker_face_underlay' || ['hood', 'mask'].includes(m.metadata?.appearancePart?.slot);
        for (const t of [0, 0.1, 0.2, 0.3]) {
            ch.animate(t, t > 0);
            for (const m of meshes) m.computeWorldMatrix(true);
            const y = ch.root.position.y;
            // Cast through the entire face and neck, rather than checking only the lighted visor.
            for (const [x, yy] of [-0.13, 0, 0.13].flatMap(x => [2.3, 2.4, 2.5, 2.58].map(yy => [x, yy])).concat([[-0.05, 2.18], [0, 2.22], [0.05, 2.18]])) {
                const ray = new B.Ray(new B.Vector3(x, yy + y, 1), new B.Vector3(0, 0, -1), 2);
                const hit = roleTestScene.scene.pickWithRay(ray, relevant);
                assert.ok(hit?.hit && !skin.includes(hit.pickedMesh), `${hood}/${mask}: covered at ${x},${yy} while moving; hit=${hit?.hit} mesh=${hit?.pickedMesh?.name} part=${hit?.pickedMesh?.metadata?.appearancePart?.slot}`);
            }
            // The hood and gasket must also close the sides of the head and neck.
            for (const sign of [-1, 1]) for (const [yy, z] of [[2.34, -0.08], [2.5, 0.05], [2.4, 0.15], [2.2, 0]]) {
                const ray = new B.Ray(new B.Vector3(sign, yy + y, z), new B.Vector3(-sign, 0, 0), 2);
                const hit = roleTestScene.scene.pickWithRay(ray, relevant);
                assert.ok(hit?.hit && !skin.includes(hit.pickedMesh), `${hood}/${mask}: covered side ${sign},${yy},${z}`);
            }
        }
        ch.root.dispose();
    }
    for (const arms of ['classic', 'ribbed', 'terminal']) for (const smartgun of ['compact', 'rail']) {
        const ch = buildCharacter(roleTestScene.scene, 'hacker', {}, { arms, smartgun });
        const part = slot => ch.root.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === slot);
        const limbs = part('arms'), weapon = part('smartgun');
        assert.ok(limbs.some(m => hasAncestor(m, 'armL')) && limbs.some(m => hasAncestor(m, 'armR')));
        assert.ok(limbs.every(m => hasAncestor(m, 'armL') || hasAncestor(m, 'armR')), `${arms}: both arms follow their shoulders`);
        assert.ok(weapon.every(m => hasAncestor(m, 'gun') && hasAncestor(m, 'armR')), `${smartgun}: complete weapon follows the hand`);
        const gun = ch.root.getDescendants().find(n => n.name === 'gun'), z = gun.position.z;
        ch.animate(0, true); ch.shoot(); ch.animate(0.05, true);
        assert.ok(gun.position.z < z, `${smartgun}: recoil still works`);
        ch.animate(0.2, true);
        assert.ok(weapon.every(m => hasAncestor(m, 'gun') && hasAncestor(m, 'armR')));
        ch.root.dispose();
    }
});

test('ROLE-08: replacement wheelchairs support the seated Scientist and animate all four grounded wheels', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const original = buildCharacter(roleTestScene.scene, 'scientist');
    const base = original.root.getChildMeshes(), named = n => base.find(m => m.name === n);
    for (const m of base) m.computeWorldMatrix(true);
    assert.ok(named('scientist_neck_joint').intersectsMesh(named('scientist_head'), false) && named('scientist_neck_joint').intersectsMesh(named('scientist_torso'), false), 'original Scientist has a connected neck');
    original.root.dispose();
    for (const chair of ['spoked', 'guards']) for (const tablet of ['classic', 'panel', 'scanner'])
        for (const scanner of ['classic', 'probe', 'spectrometer']) for (const coat of ['classic', 'field', 'lab']) {
            const ch = buildCharacter(roleTestScene.scene, 'scientist', {}, { chair, tablet, scanner, coat });
            const meshes = ch.root.getChildMeshes(), byName = n => meshes.find(m => m.name === n);
            ch.root.scaling.setAll(1); // distances and ground clearance use the builder's units
            const component = n => meshes.find(m => m.metadata?.chairComponent === n);
            const part = slot => meshes.filter(m => m.metadata?.appearancePart?.slot === slot);
            const label = `${chair}/${tablet}/${scanner}/${coat}`;
            for (const m of meshes) m.computeWorldMatrix(true);
            const neck = byName('scientist_neck_joint'), head = byName('scientist_head'), torso = byName('scientist_torso');
            assert.ok(neck.intersectsMesh(head, false) && neck.intersectsMesh(torso, false), label + ': neck joins head and torso');
            assert.ok(component('seat') && component('backrest') && component('footrest') && component('joystick') && component('display'));
            assert.ok(component('backrest').intersectsMesh(torso, false), label + ': torso is supported');
            const thighs = ch.zones.pants.filter(m => Math.abs(m.position.y - 0.8) < 0.001 && Math.abs(m.position.z - 0.26) < 0.001);
            const feet = ch.zones.pants.filter(m => Math.abs(m.position.y - 0.22) < 0.001 && Math.abs(m.position.z - 0.58) < 0.001);
            assert.equal(thighs.length, 2); assert.equal(feet.length, 2);
            assert.ok(thighs.every(m => component('seat').intersectsMesh(m, false)), label + ': seated on the cushion');
            assert.ok(feet.every(m => component('footrest').intersectsMesh(m, false)), label + ': feet on the footrest');
            for (const side of ['L', 'R']) {
                const upper = byName('scientist_upper_' + side), forearm = byName('scientist_forearm_' + side), hand = byName('scientist_hand_' + side);
                assert.ok(upper.intersectsMesh(forearm, false) && forearm.intersectsMesh(hand, false), label + ': connected ' + side + ' arm');
                assert.ok(component('armrest' + side).intersectsMesh(forearm, false), label + ': supported ' + side + ' forearm');
                const instrument = part(side === 'L' ? 'tablet' : 'scanner');
                assert.ok(instrument.some(m => m.intersectsMesh(hand, false)), label + ': instrument meets ' + side + ' hand');
                const control = component(side === 'L' ? 'joystick' : 'display');
                assert.ok(B.Vector3.Distance(hand.getAbsolutePosition(), control.getAbsolutePosition()) < 0.26, label + ': control within reach of ' + side + ' hand');
            }
            const wheels = meshes.filter(m => m.name === 'wheel');
            assert.equal(wheels.length, 4);
            const initial = wheels.map(w => {
                assert.ok(w.getChildMeshes().length >= 2, label + ': visible rim moves with wheel');
                assert.ok(Math.abs(w.getBoundingInfo().boundingBox.minimumWorld.y) < 0.03, label + ': wheel touches the floor');
                return B.Vector3.TransformNormal(new B.Vector3(0, 1, 0), w.getWorldMatrix()).normalize();
            });
            ch.animate(0, true); ch.animate(0.1, true); ch.animate(0.2, true);
            for (const [i, w] of wheels.entries()) {
                w.computeWorldMatrix(true);
                assert.ok(Math.abs(w.rotation.x) > 0.1, label + ': all four wheels roll');
                const axis = B.Vector3.TransformNormal(new B.Vector3(0, 1, 0), w.getWorldMatrix()).normalize();
                assert.ok(B.Vector3.Dot(axis, initial[i]) > 0.999, label + ': wheel rolls around its axle, not sideways');
                assert.ok(w.getChildMeshes().every(m => m.parent === w), label + ': rims stay on their wheel');
            }
            ch.root.dispose();
        }
});

test('ROLE-09: the Pilot’s fur-trimmed coats stay closed and joined throughout a stride', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const coat of ['classic', 'long']) for (const sidearm of ['classic', 'compact', 'long']) {
        const ch = buildCharacter(roleTestScene.scene, 'pilot', {}, { coat, sidearm });
        ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes();
        const panel = meshes.find(m => m.metadata?.pilotCoatComponent === 'skirt');
        const hem = meshes.find(m => m.metadata?.pilotCoatComponent === 'hem');
        const body = meshes.find(m => m.metadata?.appearancePart?.slot === 'coat' && m.parent === ch.root && Math.abs(m.position.y - (coat === 'long' ? 1.83 : 1.82)) < 0.001);
        assert.ok(panel && hem && body && panel.parent === hem.parent && panel.parent.parent === ch.root, `${coat}: skirt and hem follow the torso`);
        assert.ok(ch.zones.suit.includes(panel), `${coat}: the entire lower coat accepts suit paint`);
        ch.setColors({ suit: '#3a5635' });
        assert.equal(panel.material.diffuseColor.toHexString().toLowerCase(), '#3a5635');
        const legMeshes = ch.zones.suit.filter(m => { for (let n = m.parent; n; n = n.parent) if (n.name === 'legL' || n.name === 'legR') return true; return false; });
        for (const m of [panel, ...legMeshes]) m.isPickable = true;
        for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
            ch.animate(t, t > 0); for (const m of [panel, hem, body]) m.computeWorldMatrix(true);
            assert.ok(panel.intersectsMesh(body, false), `${coat}: skirt meets jacket at ${t}`);
            assert.ok(panel.intersectsMesh(hem, false), `${coat}: fur hem remains attached at ${t}`);
            const skirtBox = panel.getBoundingInfo().boundingBox, hemBox = hem.getBoundingInfo().boundingBox;
            assert.ok(hemBox.minimumWorld.x <= skirtBox.minimumWorld.x && hemBox.maximumWorld.x >= skirtBox.maximumWorld.x && hemBox.maximumWorld.z > skirtBox.maximumWorld.z, `${coat}: visible fur wraps the closed coat`);
            for (const x of [-0.1, 0, 0.1]) for (const y of coat === 'long' ? [0.93, 1.1, 1.25, 1.4] : [1.1, 1.25, 1.4]) {
                for (const side of [-1, 1]) {
                    const ray = new B.Ray(new B.Vector3(x, y + ch.root.position.y, side), new B.Vector3(0, 0, -side), 2);
                    const hit = roleTestScene.scene.pickWithRay(ray, m => m === panel || legMeshes.includes(m));
                    assert.ok(hit?.hit && hit.pickedMesh === panel, `${coat}: continuous ${side > 0 ? 'front' : 'back'} at ${x},${y} while moving`);
                }
            }
        }
        ch.root.dispose();
    }
});

test('ROLE-10: the Medic keeps her respirator, connected coat and injector in every combination', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const ancestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const hair of ['classic', 'tied', 'wavy']) for (const mask of ['classic', 'filters', 'valve']) for (const coat of ['classic', 'field', 'surgical']) {
        const ch = buildCharacter(roleTestScene.scene, 'medic', {}, { hair, mask, coat });
        ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), name = n => meshes.find(m => m.name === n);
        const maskMeshes = meshes.filter(m => m.metadata?.appearancePart?.slot === 'mask');
        const insignia = meshes.filter(m => m.metadata?.medicCapInsignia);
        assert.equal(insignia.length, 2, 'the medical cross remains on the cap');
        assert.ok(insignia.every(m => ch.zones.lights.includes(m)), 'the insignia remains paintable');
        for (const m of [name('medic_head'), ...maskMeshes]) m.isPickable = true;
        for (const t of [0, 0.1, 0.2, 0.3]) {
            ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
            const neck = name('medic_neck_joint');
            assert.ok(neck.intersectsMesh(name('medic_head'), false) && neck.intersectsMesh(name('medic_torso'), false), `${hair}/${mask}/${coat}: joined neck`);
            for (const x of [-0.07, 0, 0.07]) for (const y of [2.29, 2.35, 2.39]) {
                const ray = new B.Ray(new B.Vector3(x, y + ch.root.position.y, 1), new B.Vector3(0, 0, -1), 2);
                const hit = roleTestScene.scene.pickWithRay(ray, m => m === name('medic_head') || maskMeshes.includes(m));
                assert.ok(hit?.hit && maskMeshes.includes(hit.pickedMesh), `${hair}/${mask}: nose and mouth covered at ${x},${y}`);
            }
            for (const side of ['L', 'R']) {
                const hand = name('medic_hand_' + side), sleeve = meshes.filter(m => m.metadata?.appearancePart?.slot === 'coat' && ancestor(m, 'arm' + side));
                assert.ok(sleeve.some(m => m.intersectsMesh(hand, false)), `${coat}: ${side} sleeve meets the hand`);
            }
        }
        if (coat === 'surgical') {
            const tails = meshes.filter(m => m.parent?.name === 'medic_coat_tails');
            const back = tails.find(m => m.position.x === 0);
            const upperBack = meshes.find(m => m.metadata?.appearancePart?.slot === 'coat' && m.parent === ch.root && m.position.z === -0.18 && m.position.y > 1.8);
            assert.ok(back && upperBack && back.intersectsMesh(upperBack, false), 'long coat tails join the back');
            assert.ok(tails.filter(m => m !== back).every(m => m.intersectsMesh(back, false)), 'side tails join the continuous back');
        }
        ch.root.dispose();
    }
    for (const injector of ['classic', 'compact', 'infuser']) {
        const ch = buildCharacter(roleTestScene.scene, 'medic', {}, { injector });
        const meshes = ch.root.getChildMeshes(), hand = meshes.find(m => m.name === 'medic_hand_L');
        const tool = meshes.filter(m => m.metadata?.appearancePart?.slot === 'injector');
        assert.ok(tool.every(m => ancestor(m, 'gun') && ancestor(m, 'armL')), `${injector}: tool follows the left hand`);
        for (const t of [0, 0.1, 0.2, 0.3]) {
            ch.animate(t, t > 0); for (const m of [hand, ...tool]) m.computeWorldMatrix(true);
            assert.ok(tool.some(m => m.intersectsMesh(hand, false)), `${injector}: tool is held in the hand`);
        }
        ch.root.dispose();
    }
});

test('ROLE-11: every Janitor vacuum and wand stays connected to the moving hand', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const ancestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const vacuum of ['classic', 'ribbed', 'twin']) for (const wand of ['classic', 'brush', 'nozzle']) for (const outfit of ['classic', 'utility', 'protective']) {
        const ch = buildCharacter(roleTestScene.scene, 'janitor', {}, { vacuum, wand, outfit });
        // Exercise transforms used by figures on the board, not just the origin in the workshop.
        ch.root.position.x = 1.3; ch.root.position.z = -0.8; ch.root.rotation.y = 0.7;
        const meshes = ch.root.getChildMeshes(), name = n => meshes.find(m => m.name === n);
        const component = n => meshes.find(m => m.metadata?.janitorWandComponent === n);
        const hose = meshes.filter(m => Number.isInteger(m.metadata?.janitorHoseSegment)).sort((a, b) => a.metadata.janitorHoseSegment - b.metadata.janitorHoseSegment);
        const hand = name('janitor_hand_L'), grip = component('grip'), shaft = component('shaft'), head = component('head');
        const wandNode = ch.root.getDescendants().find(n => n.name === 'janitor_wand');
        assert.equal(hose.length, vacuum === 'classic' ? 3 : 8, `${vacuum}: full hose`);
        assert.ok(grip && shaft && head && wandNode && [grip, shaft, head].every(m => ancestor(m, 'armL')), `${wand}: one hand-held assembly`);
        const endpoint = (m, positive) => {
            m.computeWorldMatrix(true);
            const box = m.getBoundingInfo().boundingBox;
            return B.Vector3.TransformCoordinates(new B.Vector3(0, positive ? box.maximum.y : box.minimum.y, 0), m.getWorldMatrix());
        };
        for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
            ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
            const neck = name('janitor_neck_joint'), janitorHead = name('janitor_head'), janitorTorso = name('janitor_torso') || meshes.find(m => m.metadata?.janitorTorso);
            assert.ok(neck && janitorHead && janitorTorso, `${outfit}: named head, neck and torso`);
            assert.ok(neck.intersectsMesh(janitorHead, false) && neck.intersectsMesh(janitorTorso, false), `${outfit}: joined neck`);
            const sleeves = meshes.filter(m => m.metadata?.appearancePart?.slot === 'outfit' && ancestor(m, 'armL'));
            assert.ok(sleeves.some(m => m.intersectsMesh(hand, false)), `${outfit}: sleeve meets glove`);
            assert.ok(grip.intersectsMesh(hand, true) && grip.intersectsMesh(shaft, true) && shaft.intersectsMesh(head, true), `${wand}: glove, grip, shaft and nozzle meet while moving`);
            const rootMatrix = ch.root.computeWorldMatrix(true), wandMatrix = wandNode.computeWorldMatrix(true);
            const start = B.Vector3.TransformCoordinates(new B.Vector3(...(vacuum === 'classic' ? [-0.12, 2.1, -0.42] : [-0.18, 2.08, -0.42])), rootMatrix);
            const end = B.Vector3.TransformCoordinates(new B.Vector3(0, vacuum === 'classic' ? -0.04 : -0.02, 0.06), wandMatrix);
            assert.ok(B.Vector3.Distance(endpoint(hose[0], false), start) < 0.015, `${vacuum}: hose meets the tank`);
            for (let i = 0; i < hose.length - 1; i++) assert.ok(B.Vector3.Distance(endpoint(hose[i], true), endpoint(hose[i + 1], false)) < 0.015, `${vacuum}: hose joint ${i}`);
            assert.ok(B.Vector3.Distance(endpoint(hose.at(-1), true), end) < 0.015, `${vacuum}/${wand}: hose meets the wand`);
        }
        ch.root.dispose();
    }
});

test('ROLE-12: the Director’s bodyguard is a complete supported robot with animated limbs', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const ancestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const robot of ['classic', 'sensor', 'armored']) for (const collar of ['classic', 'trim', 'high']) for (const coat of ['classic', 'tailcoat', 'double']) {
        const ch = buildCharacter(roleTestScene.scene, 'ceo', {}, { robot, collar, coat });
        ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), name = n => meshes.find(m => m.name === n);
        const part = n => meshes.find(m => m.metadata?.bodyguardComponent === n);
        const guard = ch.root.getDescendants().find(n => n.name === 'robot');
        const legs = ['L', 'R'].map(side => guard.getDescendants().find(n => n.name === 'bodyguard_leg' + side));
        const arms = ['L', 'R'].map(side => guard.getDescendants().find(n => n.name === 'bodyguard_arm' + side));
        const required = ['head', 'neck', 'torso', 'spine', 'pelvis', ...['L', 'R'].flatMap(s => ['shoulder', 'upper', 'elbow', 'forearm', 'hand', 'hip', 'thigh', 'knee', 'shin', 'foot'].map(p => p + s))];
        assert.ok(guard && legs.every(Boolean) && arms.every(Boolean) && required.every(n => part(n)), `${robot}: complete bodyguard`);
        assert.ok(meshes.filter(m => m.metadata?.appearancePart?.slot === 'robot').every(m => ancestor(m, 'robot')));
        ch.setColors({ robot: '#578ab2', lights: '#42ff93', coat: '#263b4a' });
        assert.ok(ch.zones.robot.every(m => m.material.diffuseColor.toHexString().toLowerCase() === '#578ab2'));
        let moved = false;
        for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
            ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
            assert.ok(name('ceo_neck_joint').intersectsMesh(name('ceo_head'), false) && name('ceo_neck_joint').intersectsMesh(name('ceo_torso'), false), `${coat}/${collar}: Director's head is joined`);
            const collars = meshes.filter(m => m.metadata?.appearancePart?.slot === 'collar');
            const body = meshes.filter(m => m.metadata?.appearancePart?.slot === 'coat' && m.parent === ch.root);
            assert.ok(collars.some(c => body.some(b => c.intersectsMesh(b, true))), `${coat}/${collar}: collar meets coat`);
            if (coat !== 'classic') {
                const tails = meshes.filter(m => m.parent?.name === 'ceo_coat_tails'), back = tails.find(m => m.position.x === 0);
                assert.ok(back && body.some(m => m.position.z < -0.1 && back.intersectsMesh(m, true)), `${coat}: tails meet the back`);
                assert.ok(tails.filter(m => m !== back).every(m => m.intersectsMesh(back, true)), `${coat}: side tails meet the back`);
            }
            const leftSleeve = meshes.filter(m => m.metadata?.appearancePart?.slot === 'coat' && ancestor(m, 'armL'));
            const guardMeshes = meshes.filter(m => m.metadata?.appearancePart?.slot === 'robot');
            assert.ok(leftSleeve.every(a => guardMeshes.every(b => !a.intersectsMesh(b, true))), `${robot}/${coat}: bodyguard does not intersect the Director's arm`);
            const joined = (a, b) => assert.ok(part(a).intersectsMesh(part(b), true), `${robot}: ${a} joins ${b} at ${t}`);
            joined('head', 'neck'); joined('neck', 'torso'); joined('torso', 'spine'); joined('spine', 'pelvis');
            for (const side of ['L', 'R']) {
                for (const [a, b] of [['pelvis', 'hip'], ['hip', 'thigh'], ['thigh', 'knee'], ['knee', 'shin'], ['shin', 'foot'], ['torso', 'shoulder'], ['shoulder', 'upper'], ['upper', 'elbow'], ['elbow', 'forearm'], ['forearm', 'hand']])
                    joined(a === 'pelvis' || a === 'torso' ? a : a + side, b + side);
                for (const p of ['hip', 'thigh', 'knee', 'shin', 'foot']) assert.ok(ancestor(part(p + side), 'bodyguard_leg' + side));
                for (const p of ['shoulder', 'upper', 'elbow', 'forearm', 'hand']) assert.ok(ancestor(part(p + side), 'bodyguard_arm' + side));
            }
            moved ||= Math.abs(legs[0].rotation.x) > 0.1 && Math.abs(arms[0].rotation.x) > 0.05;
        }
        assert.ok(moved, `${robot}: its own arms and legs walk with the Director`);
        assert.ok(legs[0].rotation.x * legs[1].rotation.x < 0 && arms[0].rotation.x * arms[1].rotation.x < 0, `${robot}: opposite limbs stride`);
        ch.root.dispose();
    }
});

test('ROLE-13: Android clothing, synthetic arms and both characters’ sidearms remain connected', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const ancestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const hair of ['classic', 'tied', 'bob']) for (const trousers of ['classic', 'tailored', 'utility'])
        for (const vest of ['classic', 'lapels', 'pockets']) for (const arms of ['classic', 'rolled', 'synthetic']) {
            const ch = buildCharacter(roleTestScene.scene, 'android', {}, { hair, trousers, vest, arms });
            const meshes = ch.root.getChildMeshes(), byName = n => meshes.find(m => m.name === n);
            const component = n => meshes.find(m => m.metadata?.androidArmComponent === n);
            assert.ok(ch.zones.lights.length >= 2, 'the original synthetic details stay paintable');
            for (const t of [0, 0.1, 0.2, 0.3]) {
                ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
                assert.ok(byName('android_neck_joint').intersectsMesh(byName('android_head'), false) && byName('android_neck_joint').intersectsMesh(byName('android_torso'), false), `${hair}/${trousers}/${vest}: joined neck`);
                for (const side of ['L', 'R']) {
                    const upper = component('upper' + side), elbow = component('elbow' + side), forearm = component('forearm' + side), hand = component('hand' + side);
                    assert.ok(upper && forearm && hand && [upper, forearm, hand].every(m => ancestor(m, 'arm' + side)), `${arms}: supported ${side} arm`);
                    assert.ok(forearm.intersectsMesh(hand, false), `${arms}: ${side} hand attached`);
                    if (elbow) assert.ok(upper.intersectsMesh(elbow, false) && elbow.intersectsMesh(forearm, false), `${arms}: ${side} elbow attached`);
                    else assert.ok(upper.intersectsMesh(forearm, false), `${arms}: ${side} forearm attached`);
                }
            }
            ch.root.dispose();
        }
    for (const [id, choices] of [['ceo', ['classic', 'compact', 'ceremonial']], ['android', ['classic', 'compact', 'pulse']]])
        for (const sidearm of choices) for (const arms of id === 'android' ? ['classic', 'rolled', 'synthetic'] : ['classic']) {
            const ch = buildCharacter(roleTestScene.scene, id, {}, { sidearm, arms });
            const meshes = ch.root.getChildMeshes(), tool = meshes.filter(m => m.metadata?.appearancePart?.slot === 'sidearm');
            const hand = id === 'ceo' ? meshes.find(m => m.name === 'ceo_hand_R') : meshes.find(m => m.metadata?.androidArmComponent === 'handR');
            const gun = ch.root.getDescendants().find(n => n.name === 'gun');
            assert.ok(tool.length >= 2 && tool.every(m => ancestor(m, 'gun') && ancestor(m, 'armR')), `${id}/${sidearm}: weapon follows the hand`);
            for (const t of [0, 0.1, 0.2, 0.3]) {
                ch.animate(t, t > 0); for (const m of [hand, ...tool]) m.computeWorldMatrix(true);
                assert.ok(tool.some(m => m.intersectsMesh(hand, false)), `${id}/${sidearm}/${arms}: weapon is held`);
            }
            const before = gun.position.z; ch.shoot(); ch.animate(0.35, true);
            assert.ok(gun.position.z < before, `${id}/${sidearm}: recoil`);
            ch.root.dispose();
        }
});

test('ROLE-14: both Director and bodyguard stand fully on their preview plinth', async () => {
    const { Preview3D } = await import('../client/scene3d.js');
    const engine = new B.NullEngine(), s = new B.Scene(engine);
    const disc = B.MeshBuilder.CreateCylinder('disc', { diameter: 1.6, height: 0.1, tessellation: 8 }, s);
    disc.position.y = -0.05;
    // Exercise the actual preview's update without requiring a WebGL canvas.
    const preview = { scene: s, disc, char: null, charId: null, partsKey: null, paintPick: false, refreshHighlight() {} };
    try {
        for (const robot of ['classic', 'sensor', 'armored']) {
            Preview3D.prototype.show.call(preview, 'ceo', {}, { robot });
            disc.computeWorldMatrix(true);
            const meshes = preview.char.root.getChildMeshes();
            for (const mesh of meshes) mesh.computeWorldMatrix(true);
            const feet = meshes.filter(m => ['footL', 'footR'].includes(m.metadata?.bodyguardComponent)
                || (['legL', 'legR'].includes(m.parent?.name) && Math.abs(m.getBoundingInfo().boundingBox.minimumWorld.y) < 1e-6));
            assert.equal(feet.length, 4, `${robot}: Director's and guard's feet found`);
            for (const foot of feet) {
                const { minimumWorld: lo, maximumWorld: hi } = foot.getBoundingInfo().boundingBox;
                for (const x of [lo.x + 0.002, hi.x - 0.002]) for (const z of [lo.z + 0.002, hi.z - 0.002]) {
                    const ray = new B.Ray(new B.Vector3(x, 0.2, z), new B.Vector3(0, -1, 0), 0.5);
                    assert.ok(s.pickWithRay(ray, m => m === disc).hit, `${robot}: ${foot.name} overhangs preview plinth`);
                }
            }
        }
        Preview3D.prototype.show.call(preview, 'android');
        assert.equal(disc.position.x, 0); assert.equal(disc.scaling.x, 1); assert.equal(disc.scaling.z, 1);
    } finally { s.dispose(); engine.dispose(); }
});

test('ROLE-15: the Medic’s cap encloses the crown of every hairstyle', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const hair of ['classic', 'tied', 'wavy']) {
        const ch = buildCharacter(roleTestScene.scene, 'medic', {}, { hair });
        ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), cap = meshes.find(m => m.metadata?.medicCapCrown);
        const locks = meshes.filter(m => m.metadata?.appearancePart?.slot === 'hair');
        assert.ok(cap && locks.length, `${hair}: cap and hairstyle exist`);
        cap.isPickable = true; for (const m of locks) m.isPickable = true;
        for (const t of [0, 0.1, 0.2, 0.3]) {
            ch.animate(t, t > 0); for (const m of [cap, ...locks]) m.computeWorldMatrix(true);
            const crown = cap.getBoundingInfo().boundingBox;
            for (const lock of locks) {
                const b = lock.getBoundingInfo().boundingBox;
                if (b.maximumWorld.y > crown.minimumWorld.y + 0.002) {
                    assert.ok(b.maximumWorld.y < crown.maximumWorld.y - 0.002 && b.minimumWorld.x >= crown.minimumWorld.x - 0.002 && b.maximumWorld.x <= crown.maximumWorld.x + 0.002 && b.minimumWorld.z >= crown.minimumWorld.z - 0.002 && b.maximumWorld.z <= crown.maximumWorld.z + 0.002, `${hair}: no upper hair protrudes through the cap`);
                }
            }
            for (const x of [-0.15, 0, 0.15]) for (const z of [-0.14, 0, 0.14]) {
                const hit = roleTestScene.scene.pickWithRay(new B.Ray(new B.Vector3(x, 3.2 + ch.root.position.y, z), new B.Vector3(0, -1, 0), 1), m => m === cap || locks.includes(m));
                assert.equal(hit?.pickedMesh, cap, `${hair}: the cap, not hair, is visible from above`);
            }
        }
        ch.root.dispose();
    }
});

test('ROLE-16: the Janitor has distinct, connected workwear and independently paintable equipment', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const outfit of ['utility', 'protective']) for (const vacuum of ['classic', 'ribbed', 'twin']) {
        const ch = buildCharacter(roleTestScene.scene, 'janitor', {}, { outfit, vacuum });
        ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), torso = meshes.find(m => m.metadata?.janitorTorso);
        const gear = ch.zones.gear.filter(m => m.metadata?.appearancePart?.slot === 'vacuum');
        assert.ok(torso && gear.length, `${outfit}/${vacuum}: replacement body and paintable vacuum`);
        ch.setColors({ gear: '#1579a1', overall: '#b95a2b' });
        assert.ok(gear.every(m => m.material.diffuseColor.toHexString().toLowerCase() === '#1579a1'));
        assert.equal(torso.material.diffuseColor.toHexString().toLowerCase(), '#b95a2b');
        for (const t of [0, 0.1, 0.2, 0.3, 0.4]) {
            ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
            if (outfit === 'utility') {
                const bib = meshes.find(m => m.metadata?.janitorApron === 'bib'), skirt = meshes.find(m => m.metadata?.janitorApron === 'skirt');
                assert.ok(bib && skirt && bib.parent === skirt.parent && bib.parent.parent === ch.root, 'the apron moves as a complete garment');
                assert.ok(bib.intersectsMesh(torso, true) && bib.intersectsMesh(skirt, true), 'the apron is attached continuously to the body');
            }
            // A complete trouser and boot on each leg, joined even while walking.
            const feet = [];
            for (const side of ['L', 'R']) {
                const leg = ch.root.getDescendants().find(n => n.name === 'leg' + side);
                const pieces = leg.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === 'outfit');
                const sole = pieces.find(m => m.metadata?.janitorBoot === 'sole'), shaft = pieces.find(m => m.metadata?.janitorBoot === 'shaft'), shin = pieces.find(m => m.metadata?.janitorShin);
                assert.ok(sole && shaft && shin && sole.intersectsMesh(shaft, true) && shaft.intersectsMesh(shin, true), `${outfit}: ${side} boot joins the trouser`);
                feet.push(sole);
            }
            if (t === 0) assert.ok(!feet[0].intersectsMesh(feet[1], true), `${outfit}: separate left and right feet`);
        }
        ch.root.dispose();
    }
});

test('ROLE-17: the Convict retains connected implants, arms and a chain between moving cuffs', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const ancestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const muzzle of ['classic', 'vents', 'guard']) for (const plates of ['classic', 'shoulder', 'asymmetric'])
        for (const chains of ['classic', 'heavy', 'links']) for (const tattoos of ['classic', 'tribal', 'prison']) {
            const ch = buildCharacter(roleTestScene.scene, 'convict', {}, { muzzle, plates, chains, tattoos });
            ch.root.position.x = 1.3; ch.root.position.z = -0.8; ch.root.rotation.y = 0.7;
            const meshes = ch.root.getChildMeshes(), name = n => meshes.find(m => m.name === n), component = n => meshes.find(m => m.metadata?.convictArm === n);
            const cuffs = ['L', 'R'].map(side => meshes.find(m => m.metadata?.convictCuff === side));
            const links = meshes.filter(m => Number.isInteger(m.metadata?.convictChainSegment)).sort((a, b) => a.metadata.convictChainSegment - b.metadata.convictChainSegment);
            const width = chains === 'classic' ? 0.18 : chains === 'heavy' ? 0.25 : 0.22;
            assert.ok(cuffs.every(Boolean) && links.length >= 7 && links.every(m => ancestor(m, 'convict_chain')), `${chains}: full chain`);
            const endpoint = (m, positive) => B.Vector3.TransformCoordinates(new B.Vector3(0, positive ? 0.5 : -0.5, 0), m.getWorldMatrix());
            for (const t of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
                ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
                assert.ok(name('convict_neck_joint').intersectsMesh(name('convict_head'), true) && name('convict_neck_joint').intersectsMesh(name('convict_torso'), true), 'head and torso joined');
                for (const [i, side] of ['L', 'R'].entries()) {
                    const upper = component('upper' + side), forearm = component('forearm' + side), hand = component('hand' + side);
                    assert.ok([upper, forearm, hand, cuffs[i]].every(m => m && ancestor(m, 'arm' + side)), `${tattoos}/${chains}: ${side} assembly follows arm`);
                    assert.ok(upper.intersectsMesh(name('convict_torso'), true) && upper.intersectsMesh(forearm, true) && forearm.intersectsMesh(hand, true), `${tattoos}: joined ${side} arm`);
                    assert.ok(cuffs[i].intersectsMesh(hand, true), `${chains}: ${side} cuff surrounds hand`);
                }
                const a = B.Vector3.TransformCoordinates(new B.Vector3(width * 0.45, 0, 0.1), cuffs[0].getWorldMatrix());
                const b = B.Vector3.TransformCoordinates(new B.Vector3(-width * 0.45, 0, 0.1), cuffs[1].getWorldMatrix());
                assert.ok(B.Vector3.Distance(endpoint(links[0], false), a) < 0.015 && B.Vector3.Distance(endpoint(links.at(-1), true), b) < 0.015, `${chains}: chain meets both cuffs`);
                for (let i = 0; i < links.length - 1; i++) assert.ok(B.Vector3.Distance(endpoint(links[i], true), endpoint(links[i + 1], false)) < 0.015, `${chains}: chain stays linked`);
            }
            ch.setColors({ mask: '#624b70', chains: '#80a5ae', lights: '#38e9b1' });
            assert.ok(ch.zones.chains.every(m => m.material.diffuseColor.toHexString().toLowerCase() === '#80a5ae'));
            ch.root.dispose();
        }
});

test('ROLE-18: the Psychologist’s clothing, arms and two complete drones stay independent', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    const ancestor = (m, name) => { for (let n = m.parent; n; n = n.parent) if (n.name === name) return true; return false; };
    for (const vest of ['classic', 'clinical', 'harness']) for (const sleeves of ['classic', 'rolled', 'tech'])
        for (const drones of ['classic', 'rotors', 'array']) for (const hair of ['classic', 'layered', 'long']) {
            const ch = buildCharacter(roleTestScene.scene, 'psych', {}, { vest, sleeves, drones, hair });
            ch.root.scaling.setAll(1);
            const meshes = ch.root.getChildMeshes(), name = n => meshes.find(m => m.name === n), component = n => meshes.find(m => m.metadata?.psychArm === n);
            const bots = ch.root.getChildren().filter(n => n.name === 'drone');
            assert.equal(bots.length, 2, 'two drones remain distinct');
            assert.ok(bots.every(n => n.getChildMeshes().filter(m => m.metadata?.appearancePart?.slot === 'drones').length >= 3));
            const originalHeights = bots.map(n => n.position.y);
            for (const t of [0, 0.1, 0.2, 0.3]) {
                ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
                assert.ok(name('psych_neck_joint').intersectsMesh(name('psych_head'), true) && name('psych_neck_joint').intersectsMesh(name('psych_torso'), true), 'joined neck');
                for (const side of ['L', 'R']) {
                    const upper = component('upper' + side), forearm = component('forearm' + side), hand = component('hand' + side);
                    assert.ok([upper, forearm, hand].every(m => m && ancestor(m, 'arm' + side)), `${sleeves}: ${side} sleeve follows arm`);
                    assert.ok(upper.intersectsMesh(name('psych_torso'), true) && upper.intersectsMesh(forearm, true) && forearm.intersectsMesh(hand, true), `${sleeves}: ${side} arm is connected`);
                }
                if (vest === 'clinical') {
                    const tails = meshes.filter(m => m.parent?.name === 'psych_tunic_tails'), back = tails.find(m => m.position.x === 0);
                    const upperBack = meshes.find(m => m.metadata?.appearancePart?.slot === 'vest' && m.parent === ch.root && m.position.z === -0.18 && m.position.y > 1.8);
                    assert.ok(back && upperBack && back.intersectsMesh(upperBack, true) && tails.filter(m => m !== back).every(m => m.intersectsMesh(back, true)), 'tunic tails meet the back');
                }
            }
            assert.ok(bots.every((d, i) => Math.abs(d.position.y - originalHeights[i]) > 0.01), `${drones}: both drones hover`);
            ch.setColors({ coat: '#ecb6a0', drone: '#486070', lights: '#81fddb' });
            assert.ok(ch.zones.drone.every(m => m.material.diffuseColor.toHexString().toLowerCase() === '#486070'));
            ch.root.dispose();
        }
});

test('ROLE-19: the Psychologist’s hovering drones do not intersect her head or headset', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const hair of ['classic', 'layered', 'long']) for (const headset of ['classic', 'dual', 'sensor']) for (const drones of ['classic', 'rotors', 'array']) {
        const ch = buildCharacter(roleTestScene.scene, 'psych', {}, { hair, headset, drones });
        ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), heads = meshes.filter(m => m.name === 'psych_head' || ['hair', 'headset'].includes(m.metadata?.appearancePart?.slot));
        const bots = ch.root.getChildren().filter(n => n.name === 'drone');
        for (const t of [0, 0.2, 0.5, 0.8]) {
            ch.animate(t, t > 0); for (const m of meshes) m.computeWorldMatrix(true);
            for (const bot of bots) for (const part of bot.getChildMeshes()) for (const head of heads)
                assert.ok(!part.intersectsMesh(head, true), `${hair}/${headset}/${drones}: drone intersects head at ${t}`);
        }
        ch.root.dispose();
    }
});

test('ROLE-20: Convict masks cover the mouth and Psychologist glasses remain visible', async () => {
    const { buildCharacter } = await import('../client/characters.js');
    for (const muzzle of ['classic', 'vents', 'guard']) {
        const ch = buildCharacter(roleTestScene.scene, 'convict', {}, { muzzle }); ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), mask = meshes.filter(m => m.metadata?.appearancePart?.slot === 'muzzle'), head = meshes.find(m => m.name === 'convict_head');
        for (const m of [head, ...mask]) { m.isPickable = true; m.computeWorldMatrix(true); }
        for (const x of [-0.07, 0, 0.07]) for (const y of [2.3, 2.36]) {
            const hit = roleTestScene.scene.pickWithRay(new B.Ray(new B.Vector3(x, y, 1), new B.Vector3(0, 0, -1), 2), m => m === head || mask.includes(m));
            assert.ok(hit?.hit && mask.includes(hit.pickedMesh), `${muzzle}: mouth covered`);
        }
        ch.root.dispose();
    }
    for (const hair of ['classic', 'layered', 'long']) for (const headset of ['classic', 'dual', 'sensor']) {
        const ch = buildCharacter(roleTestScene.scene, 'psych', {}, { hair, headset }); ch.root.scaling.setAll(1);
        const meshes = ch.root.getChildMeshes(), glasses = meshes.filter(m => m.metadata?.psychGlasses), candidates = meshes.filter(m => m.name === 'psych_head' || m.metadata?.psychGlasses || ['hair', 'headset'].includes(m.metadata?.appearancePart?.slot));
        assert.equal(glasses.length, 2);
        for (const m of candidates) { m.isPickable = true; m.computeWorldMatrix(true); }
        for (const x of [-0.08, 0.08]) {
            const hit = roleTestScene.scene.pickWithRay(new B.Ray(new B.Vector3(x, 2.46, 1), new B.Vector3(0, 0, -1), 2), m => candidates.includes(m));
            assert.ok(glasses.includes(hit?.pickedMesh), `${hair}/${headset}: glasses unobstructed`);
        }
        ch.root.dispose();
    }
});

test('CARNO scene: four distinct silhouettes and in-place evolution rebuild without stale shadows', async () => {
    const { buildIntruder } = await import('../client/characters.js');
    const signatures = [];
    for (const type of ['metagorger', 'shambler', 'breeder', 'butcher']) {
        const figure = buildIntruder(scene.scene, type);
        signatures.push(JSON.stringify(geometrySignature({ root: figure })));
        assert.ok(figure.getChildMeshes().length > 5, type);
        figure.dispose();
    }
    assert.equal(new Set(signatures).size, 4);
    const v = JSON.parse(JSON.stringify(view));
    v.intruders = { testCarno: { uid: 'testCarno', type: 'metagorger', room: v.players[0].room, hits: 0 } };
    scene.updateIntruders(v, INTRUDER_NAMES);
    const old = scene.intr.testCarno, oldRoot = old.root, oldMeshes = oldRoot.getChildMeshes();
    old.root.position.set(4, 1, 6); old.root.rotation.y = 0.7;
    old.route = ['in flight']; old.faceY = 0.7;
    v.intruders.testCarno.type = 'shambler';
    scene.updateIntruders(v, INTRUDER_NAMES);
    const n = scene.intr.testCarno;
    assert.notEqual(n.root, oldRoot); assert.ok(oldRoot.isDisposed());
    assert.deepEqual([n.root.position.x, n.root.position.y, n.root.position.z], [4, 1, 6]);
    assert.equal(n.root.rotation.y, 0.7); assert.deepEqual(n.route, ['in flight']);
    assert.ok(!n.label.isPickable);
    assert.ok(n.root.getChildMeshes().some(m => m.isPickable && m.metadata?.intruder === 'testCarno'));
    let shadows = scene.shadows.getShadowMap().renderList || [];
    assert.ok(oldMeshes.every(m => !shadows.includes(m)));
    const newMeshes = n.root.getChildMeshes();
    assert.ok(newMeshes.some(m => shadows.includes(m)));
    v.intruders = {}; scene.updateIntruders(v, INTRUDER_NAMES);
    shadows = scene.shadows.getShadowMap().renderList || [];
    assert.ok(n.root.isDisposed()); assert.ok(newMeshes.every(m => !shadows.includes(m)));
});

test('VOID scene: five distinguishable procedural placeholders build and dispose', async () => {
    const { buildIntruder } = await import('../client/characters.js');
    const signatures = [];
    for (const type of ['lurker', 'whisperer', 'creeper', 'despoiler', 'lair']) {
        const figure = buildIntruder(scene.scene, type);
        signatures.push(JSON.stringify(geometrySignature({ root: figure })));
        assert.ok(figure.getChildMeshes().length > 5, type);
        figure.dispose(); assert.ok(figure.isDisposed());
    }
    assert.equal(new Set(signatures).size, 5);
});

test('CHY scene: distinct placeholders and finite, replaceable room colony markers', async () => {
    const { buildIntruder } = await import('../client/characters.js');
    const sigs = [];
    for (const type of ['stinkhorn', 'deathcap', 'chyQueen']) {
        const fig=buildIntruder(scene.scene,type); sigs.push(JSON.stringify(geometrySignature({root:fig})));
        assert.ok(fig.getChildMeshes().length>5); fig.dispose();
    }
    assert.equal(new Set(sigs).size,3);
    const node=scene.roomNodes['002'];
    scene.syncChyMarker(node,{chySpore:true}); const spore=node.chyRoot;
    assert.ok(spore.getChildMeshes().length); scene.syncChyMarker(node,{chySpore:true}); assert.equal(node.chyRoot,spore);
    // A germinator is a colony of mounds, stalks and caps — not the crate it used to be — and its
    // level is the row of nodules on the central mound, so every level builds a different thing.
    const meshesAt = level => {
        scene.syncChyMarker(node,{chyGerm:{color:'purple',level}});
        return node.chyRoot.getChildMeshes();
    };
    const l1 = meshesAt(1).length, l3 = meshesAt(3);
    assert.ok(l3.length > l1, 'a level-3 growth spreads further than a level-1 one (' + l1 + ' → ' + l3.length + ')');
    assert.ok(!l3.some(m => m.name === 'growth' && m.getTotalVertices && m.getTotalVertices() === 8),
        'no plain cube left in the marker');
    assert.equal(l3.filter(m => m.name === 'growthLevel').length, 3, 'one nodule per point of Toughness');
    assert.ok(l3.filter(m => m.name === 'growthCap').length >= 5, 'a cap per mound, so it reads as a growth');
    // The caps are the growth's OWN colour, not pale cream: a pale cap on a stalk read as a small white
    // mushroom standing next to the green creature, i.e. as a different thing on the deck. Only the
    // level nodules stay pale, because their count is the Toughness.
    const hex = m => m.material.diffuseColor.toHexString().toLowerCase().replace('#', '');
    const caps = l3.filter(m => m.name === 'growthCap');
    assert.ok(caps.every(m => ['8143b8', '4f9e33'].includes(hex(m))),
        'the cap carries the colony colour: ' + Array.from(new Set(caps.map(hex))).join(', '));
    assert.ok(l3.filter(m => m.name === 'growthLevel').every(m => hex(m) === 'eaf7cf'),
        'the level nodules stay the pale ones, so the count reads');
    const growth=node.chyRoot; scene.syncChyMarker(node,{chyMycelium:true}); assert.ok(growth.isDisposed());
    assert.ok(node.chyRoot.getChildMeshes().length > l3.length);
    scene.syncChyMarker(node,{}); assert.equal(node.chyRoot,null);
});

test('DLC scene: original user model replaces its fallback without losing picking or shadow lifecycle', async () => {
    const { MODEL_SOURCES, loadOriginalModel }=await import('../client/intruder-models.js');
    // Keep the scene suite below Node's heap limit: real user OBJs are tested separately.
    sandbox.fetch=async url=>({ok:true,text:async()=> 'v 0 0 0\nv 1 1 0\nv 0 1 1\nvt 0 0\nvt 1 0\nvt 0 1\nf 1/1 2/2 3/3\n'});
    const v=JSON.parse(JSON.stringify(view));v.intruders={orig:{uid:'orig',type:'metagorger',room:v.players[0].room,hits:0}};
    scene.updateIntruders(v,INTRUDER_NAMES);
    const fallback=scene.intr.orig.root.getChildMeshes().find(m=>m!==scene.intr.orig.label);
    await loadOriginalModel('metagorger');
    // The replacement callback is queued from the same promise as the await continuation.
    await new Promise(resolve=>setTimeout(resolve,0));
    const loaded=scene.intr.orig.root.getChildMeshes().find(m=>m.name==='original_metagorger');
    assert.ok(loaded);assert.ok(fallback.isDisposed());assert.equal(loaded.metadata.intruder,'orig');assert.equal(loaded.isPickable,true);
    assert.ok((scene.shadows.getShadowMap().renderList||[]).includes(loaded));
    v.intruders={};scene.updateIntruders(v,INTRUDER_NAMES);assert.ok(loaded.isDisposed());
    delete sandbox.fetch;
});

test('SCN: the Carcass miniature replaces its stand-in, stays clickable and shares its geometry between rebuilds', async () => {
    const { loadOriginalModel }=await import('../client/intruder-models.js');
    sandbox.fetch=async()=>({ok:true,text:async()=> 'v 0 0 0\nv 1 1 0\nv 0 1 1\nvt 0 0\nvt 1 0\nvt 0 1\nf 1/1 2/2 3/3\n'});
    const root=scene.roomNodes['011'].root, find=()=>root.getChildMeshes().filter(m=>m.name==='original_carcass');
    const place=async()=>{scene.addObject('carcass',root,2,'011',2);await loadOriginalModel('carcass');await new Promise(r=>setTimeout(r,0));};
    await place();
    const [first]=find();
    assert.ok(first);assert.equal(first.isPickable,true);assert.equal(first.metadata.roomId,'011');assert.equal(first.metadata.objectIndex,2);
    assert.equal(first.parent.getChildMeshes().length,1,'the stand-in is gone');assert.ok(scene.dynamic.includes(first));
    const geometry=first.geometry;for(const d of scene.dynamic)d.dispose();scene.dynamic=[];
    await place();assert.equal(find().length,1);assert.equal(find()[0].geometry,geometry);
    for(const d of scene.dynamic)d.dispose();scene.dynamic=[];delete sandbox.fetch;
});

test('SCN: Laika is an independent board figure following her public room and movement', () => {
    const game = createGame({ seed: 'laika-scene', mode: 'original', draft: false, players: [{ name: 'Hunter', charId: 'bounty' }] });
    const hunter = game.players[0];
    hunter.room = '011'; hunter.laika = 'board';
    const v = viewFor(game, hunter.id);
    // The scene already has the same ship geometry. Update just the figures so other scene tests
    // do not need to rebuild all of the tiles.
    scene.updateCharacters(v);
    let n = scene.chars[hunter.id], dog = n.dog;
    assert.ok(dog && dog.root.parent === null && dog.root.isEnabled());
    assert.equal(dog.room, hunter.room);
    assert.equal(dog.root.position.y, FLOOR_Y);
    const leg = dog.root.getDescendants().find(x => x.name === 'dog_leg0');
    const start = dog.root.position.clone();

    // A move to a separate room runs through its corridor while the Hunter stays put.
    hunter.laika = '014';
    const distantView = viewFor(game, hunter.id);
    assert.equal(distantView.players[0].laika, '014');
    scene.updateCharacters(distantView);
    assert.equal(dog.room, '014');
    assert.ok(dog.route && dog.route.length, 'route follows the corridor');
    scene.t = 0.1; scene.animate();
    assert.ok(dog.root.position.subtract(start).length() > 0);
    assert.ok(Math.abs(leg.rotation.x) > 0.1, 'dog legs move even with a stationary Hunter');
    for (let i = 0; i < 400 && (dog.route?.length || dog.root.position.subtract(dog.target).length() > 0.06); i++) {
        scene.t += 0.016; scene.animate();
    }
    assert.ok(dog.root.position.subtract(dog.target).length() < 0.06, 'arrives in her own room');
    const away = dog.root.position.clone();
    n.ch.root.rotation.y += 1;
    scene.t += 0.016; scene.animate();
    assert.ok(dog.root.position.subtract(away).length() < 0.06, 'Hunter rotation does not drag Laika');
    assert.equal(leg.rotation.x, 0, 'idle dog does not run when the Hunter moves');

    // Moving the Hunter to another room must not move or animate the dog left behind.
    hunter.room = '015'; scene.updateCharacters(viewFor(game, hunter.id));
    scene.t += 0.016; scene.animate();
    assert.ok(n.route?.length, 'Hunter is running through his own corridor');
    assert.ok(dog.root.position.subtract(away).length() < 0.06);
    assert.equal(leg.rotation.x, 0, 'the dog does not run with a remote Hunter');
    for (let i = 0; i < 400 && (n.route?.length || n.ch.root.position.subtract(n.target).length() > 0.06); i++) {
        scene.t += 0.016; scene.animate();
    }
    // Return the Hunter to 011 before testing a long-distance recall.
    hunter.room = '011'; scene.updateCharacters(viewFor(game, hunter.id));
    for (let i = 0; i < 400 && (n.route?.length || n.ch.root.position.subtract(n.target).length() > 0.06); i++) {
        scene.t += 0.016; scene.animate();
    }

    // Recall from a non-adjacent room is instantaneous, not a straight run through the hull.
    hunter.laika = '001'; scene.updateCharacters(viewFor(game, hunter.id));
    hunter.laika = 'board'; scene.updateCharacters(viewFor(game, hunter.id));
    assert.equal(dog.room, '011');
    assert.ok(!dog.route && dog.root.position.subtract(dog.target).length() < 0.01);
    hunter.room = '015'; scene.updateCharacters(viewFor(game, hunter.id));
    assert.ok(dog.route?.length, 'when together, Laika follows through the corridor');
    for (let i = 0; i < 400 && (dog.route?.length || n.route?.length || dog.root.position.subtract(dog.target).length() > 0.06); i++) {
        scene.t += 0.016; scene.animate();
    }
    assert.equal(dog.room, '015');
    assert.ok(dog.root.position.subtract(dog.target).length() < 0.06);

    // Appearance rebuilds dispose the detached old model and retain its colors and location.
    const old = dog.root;
    hunter.parts = { dog: 'packs' }; hunter.colors = { dog: '#ad8554' };
    scene.updateCharacters(viewFor(game, hunter.id));
    n = scene.chars[hunter.id]; dog = n.dog;
    assert.ok(old.isDisposed());
    assert.equal(dog.room, '015');
    assert.ok(n.ch.zones.dog.every(m => m.material.diffuseColor.toHexString().toLowerCase() === '#ad8554'));
    hunter.laika = null; scene.updateCharacters(viewFor(game, hunter.id));
    assert.equal(dog.root.isEnabled(), false, 'dead Laika is not rendered');
    hunter.laika = 'board'; hunter.status = 'hibernating'; scene.updateCharacters(viewFor(game, hunter.id));
    assert.equal(dog.root.isEnabled(), false, 'Laika is not left behind in hibernation');
    const removed = dog.root;
    scene.updateCharacters({ ...viewFor(game, hunter.id), players: [] });
    assert.ok(removed.isDisposed(), 'detached figure is disposed when its owner disappears');
});

test('CHY scene: chytrids are rooted in the deck and grow the colony around themselves', () => {
    // The complaint: the chytrid figures hopped about like the mobile Intruders and stood on their
    // stands, so a growth looked like a mushroom that had wandered in rather than the tip of a
    // mycelium. They are now planted just under the floor finish and each one drags a patch of
    // moss, spores and hyphae along with it — decoration only, nothing pickable. The patch carries no
    // stalks and no caps: small mushrooms on the deck read as a second creature, and the pale caps
    // looked like white mushrooms standing around the green one.
    const v = JSON.parse(JSON.stringify(view));
    const room = v.players[0].room;
    v.intruders = {
        chyA: { uid: 'chyA', type: 'stinkhorn', room, hits: 0 },
        chyB: { uid: 'chyB', type: 'deathcap', room, hits: 0 },
        mob: { uid: 'mob', type: 'adult', room, hits: 0 },
    };
    const savedT = scene.t;
    scene.updateIntruders(v, INTRUDER_NAMES);
    const yAt = (uid, t) => { scene.t = t; scene.animate(); return scene.intr[uid].root.position.y; };
    try {
        const planted = [yAt('chyA', 0.4), yAt('chyA', 1.9), yAt('chyA', 3.3)];
        assert.ok(planted.every(y => Math.abs(y - planted[0]) < 1e-9), 'a chytrid never bobs: ' + planted.join(', '));
        assert.ok(planted[0] < FLOOR_Y - 0.05, 'the base of the miniature sits under the floor finish');
        assert.ok(planted[0] > FLOOR_Y - 0.35, 'and only a little: ' + planted[0].toFixed(3));
        assert.ok(yAt('chyB', 1.1) < FLOOR_Y - 0.05, 'the Deathcap is planted as well');
        const bob = [yAt('mob', 0.4), yAt('mob', 1.1), yAt('mob', 1.9)];
        assert.ok(bob.some(y => Math.abs(y - FLOOR_Y) > 1e-6), 'mobile intruders keep their crawl bob');

        const patch = scene.intr.chyA.patch;
        assert.ok(patch && !patch.isDisposed(), 'a chytrid brings its colony with it');
        const names = patch.getChildMeshes().map(m => m.name);
        for (const want of ['chyMound', 'chyBulk', 'chySpore', 'chyHypha']) {
            assert.ok(names.includes(want), 'the patch needs ' + want);
        }
        for (const gone of ['chyStalk', 'chyCap']) {
            assert.ok(!names.includes(gone), 'the patch grows no little mushrooms: no ' + gone);
        }
        assert.ok(names.filter(n => n === 'chySpore').length >= 6, 'a drift of spores, not one puff');
        assert.ok(names.filter(n => n === 'chyMound').length >= 4, 'several mossy patches, not one');
        // the moss lies flat on the deck, and nothing in the patch stands up like a stalk
        assert.ok(patch.getChildMeshes().filter(m => m.name === 'chyMound').every(m => m.position.y < 0.05),
            'the moss is flat on the floor');
        assert.ok(patch.getChildMeshes().every(m => m.position.y < 1), 'nothing rises to the height of the figure');
        assert.ok(patch.getChildMeshes().every(m => m.isPickable === false), 'the colony is not clickable');
        assert.ok(!scene.intr.mob.patch, 'only chytrids drag a patch');

        // Deterministic: the same figure always grows the same patch, so a redraw cannot reshuffle it.
        const sig = () => scene.intr.chyA.patch.getChildMeshes()
            .map(m => [m.name, m.position.x.toFixed(3), m.position.y.toFixed(3), m.position.z.toFixed(3)].join(':')).join('|');
        const first = sig();
        scene.buildChytridPatch(scene.intr.chyA);
        assert.equal(sig(), first, 'the colony is grown from the figure, not from a fresh random draw');
        // And it moves with the figure, because it is parented to it.
        assert.equal(scene.intr.chyA.patch.parent, scene.intr.chyA.root);
    } finally {
        v.intruders = {};
        scene.updateIntruders(v, INTRUDER_NAMES);
        scene.t = savedT;
    }
});
