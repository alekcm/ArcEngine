// 3D table: the Continent board, location pins, witcher and monster miniatures (OBJ, coloured
// by the game), camera control, move highlights. Pure presentation — it never decides rules.
/* global BABYLON */
import { SCHOOLS } from '/shared/data/rules-data.mjs';
import { MONSTER, LOC } from '/shared/engine/util.mjs';
import { toonMaterial, inkMini } from './toon.js';
import { Relief } from './relief.js';

// Board pins: pixel coordinates of the location number badges on Игровой стол.jpg.
const PINS = {
    0: [5090, 1758], 1: [3223, 744], 2: [4226, 700], 3: [5170, 575], 4: [5255, 880], 5: [3100, 1312], 6: [3453, 1105],
    7: [4102, 1152], 8: [5059, 1264], 9: [3223, 1735], 10: [4142, 1899], 11: [4958, 1942], 12: [3347, 2212], 13: [3442, 2628],
    14: [4361, 2500], 15: [5347, 2382], 16: [3898, 2919], 17: [4674, 2857], 18: [5293, 2937], 19: [2659, 1873], 20: [2487, 2220], 21: [2706, 2777],
    // «Скеллиге»: the Dagon location (the top circle of his track) and the islands of the event
    // cards, laid on the table to the left of the Skellige strip.
    30: [2232, 430], 31: [1840, 1250], 32: [1840, 1650], 33: [1840, 2050], 34: [1840, 2450], 35: [1840, 2850],
};
/** Locations whose name banner is printed to the right of the badge (elsewhere it is to the left). */
const BANNER_RIGHT = new Set([0, 1, 5, 6, 9, 12, 13]);
/** «Скеллиге»: the divisions of the Dagon track under his location (index 0 = the bottom one). */
const DAGON_TRACK = [[2178, 1300], [2178, 1100], [2178, 905], [2178, 715]];
const pxWorld = ([x, y]) => new BABYLON.Vector3(((x - 2050) / 3375 - 0.5) * MAP_W, 0, (0.5 - (y - 270) / 2725) * MAP_H);
const MAP_W = 16, MAP_H = 16 * 2725 / 3375;
/** Board pins are in the pixels of the original scan; continent.jpg is its crop (4096 × 3307). */
const pxImage = ([x, y]) => [(x - 2050) * 4096 / 3375, (y - 270) * 3307 / 2725];
const LOC_NAMES = new Proxy({}, { get: (_, n) => LOC[n] && LOC[n].name });
export const TERRAIN_HEX = { forest: '#3f9a3a', mountain: '#9aa0a8', water: '#2f86cf', joker: '#c49a3a' };

export function pinWorld(n) {
    return pxWorld(PINS[n]);
}

const meshCache = new Map();
async function fetchMesh(key) {
    if (!meshCache.has(key)) meshCache.set(key, fetch('/models/' + key + '.json').then(r => r.ok ? r.json() : null).catch(() => null));
    return meshCache.get(key);
}
function buildMesh(scene, data, name) {
    const m = new BABYLON.Mesh(name, scene);
    const vd = new BABYLON.VertexData();
    // OBJ is right-handed with counter-clockwise front faces; Babylon is left-handed and takes
    // clockwise ones. Mirroring z converts the handedness (the model is not mirrored on screen),
    // and the winding check below covers the rare OBJ exported clockwise.
    const p = data.p.slice();
    for (let k = 2; k < p.length; k += 3) p[k] = -p[k];
    const idx = data.i.slice();
    let vol = 0;
    for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        vol += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
    }
    if (vol > 0) for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
    vd.positions = p;
    vd.indices = idx;
    const normals = [];
    BABYLON.VertexData.ComputeNormals(p, idx, normals);
    vd.normals = normals;
    vd.applyToMesh(m);
    return m;
}

export class Board {
    constructor(canvas, handlers) {
        this.h = handlers;
        this.engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
        const scene = this.scene = new BABYLON.Scene(this.engine);
        scene.clearColor = new BABYLON.Color4(0.075, 0.062, 0.050, 1);
        scene.ambientColor = new BABYLON.Color3(0.22, 0.22, 0.24);
        // The table runs off into the dark: linear fog on the felt keeps the horizon from being a void.
        scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
        scene.fogColor = new BABYLON.Color3(0.085, 0.070, 0.058);
        scene.fogStart = 30; scene.fogEnd = 74;
        const cam = this.cam = new BABYLON.ArcRotateCamera('cam', -1.585, 0.81, 18.6, new BABYLON.Vector3(0, 0.2, -0.1), scene);
        cam.lowerRadiusLimit = 3.5; cam.upperRadiusLimit = 26;
        cam.lowerBetaLimit = 0.14; cam.upperBetaLimit = 1.30;
        cam.wheelDeltaPercentage = 0.012; cam.panningSensibility = 140; cam.inertia = 0.82; cam.panningInertia = 0.82;
        cam.minZ = 0.1;
        cam.attachControl(canvas, true);
        cam.panningAxis = new BABYLON.Vector3(1, 0, 1);
        cam._panningMouseButton = 2;
        this.camHome = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius, target: cam.target.clone() };

        // Overcast Northern sky: a cool, weak fill from above and a warm key from the south-west.
        const hemi = new BABYLON.HemisphericLight('h', new BABYLON.Vector3(0.25, 1, -0.35), scene);
        hemi.intensity = 0.95; hemi.groundColor = new BABYLON.Color3(0.34, 0.27, 0.20);
        hemi.diffuse = new BABYLON.Color3(0.68, 0.76, 0.92);
        hemi.specular = new BABYLON.Color3(0, 0, 0);   // as in the kit (View3D): the glint comes from the sun only
        const sun = this.sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.55, -0.92, 0.5), scene);
        sun.position = new BABYLON.Vector3(9, 16, -9); sun.intensity = 1.32;
        sun.diffuse = new BABYLON.Color3(1, 0.9, 0.74); sun.specular = new BABYLON.Color3(0.18, 0.17, 0.15);
        this.shadows = new BABYLON.ShadowGenerator(2048, sun);
        this.shadows.useBlurExponentialShadowMap = true; this.shadows.blurKernel = 28; this.shadows.darkness = 0.42;
        // Flat boards over a large map: without a nudge the map shadows itself in thin stripes.
        this.shadows.bias = 0.0012; this.shadows.normalBias = 0.012;
        // Bloom on the highlights only (the move rings and the brass), never on the terrain.
        this.glow = new BABYLON.GlowLayer('glow', scene, { blurKernelSize: 24 });
        this.glow.intensity = 0.55;

        this.buildTable();
        this.pins = {};
        this.rings = {};
        for (const n of Object.keys(PINS)) this.buildPin(Number(n));
        // The authored 3D atlas supplies the surface and the height of every game piece.
        this.useScan = true;
        this.relief = new Relief(scene, this.shadows, { scan: this.useScan, mapW: MAP_W, mapH: MAP_H, pins: Object.entries(PINS).map(([n, p]) => [+n, ...pxImage(p), BANNER_RIGHT.has(+n)]) });
        if (!this.useScan) this.buildLocationSigns();
        this.relief.ready.then(() => this.resnap());
        this.witchers = {};   // seat -> { root, school }
        this.monsters = {};   // slot -> { root, mon, loc }
        this.markers = {};    // track/hunt markers
        this.moveTargets = new Set();
        this.searchTargets = new Set();
        this.hover = null;

        scene.onPointerObservable.add((pi) => this.onPointer(pi));
        let t = 0;
        scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 1000;
            for (const n of this.moveTargets) { const r = this.rings[n]; if (r) { const s = 1 + Math.sin(t * 4 + n) * 0.08; r.scaling.set(s, 1, s); } }
            if (this.activeRing && this.activeRing.isEnabled()) this.activeRing.rotation.y = t * 0.8;
        });
        this.initKeyPan();
        this.engine.runRenderLoop(() => scene.render());
        window.addEventListener('resize', () => this.engine.resize());
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    /** Walnut tray with a raised rim, brass inlay and corner clasps, standing on a wooden table. */
    buildTable() {
        const scene = this.scene;
        // The table is real boards, not a painted sheet: fourteen long planks laid side by side,
        // each a touch different in tone, with dark joints between them catching the shadow. They
        // run off into a warm dark that the fog takes over, so the room never turns into a void.
        const under = BABYLON.MeshBuilder.CreateGround('under', { width: 160, height: 160, subdivisions: 10 }, scene);
        under.position.y = -1.5;
        const um = new BABYLON.StandardMaterial('underm', scene);
        um.diffuseColor = new BABYLON.Color3(0.062, 0.046, 0.034);
        um.specularColor = new BABYLON.Color3(0.02, 0.016, 0.012);
        under.material = um; um.receiveShadows = false; under.isPickable = false;

        const grain = this.plankTexture();
        const boards = 14, LEN = 74, WIDE = 5.0, STEP = 5.16;
        const z0 = -(boards - 1) * STEP / 2;
        for (let i = 0; i < boards; i++) {
            const m = new BABYLON.StandardMaterial('plankm' + i, scene);
            m.diffuseTexture = grain; m.specularColor = new BABYLON.Color3(0.10, 0.08, 0.055);
            m.specularPower = 46; m.ambientColor = new BABYLON.Color3(0.75, 0.75, 0.75);
            const t = 0.78 + Math.random() * 0.30;
            m.diffuseColor = new BABYLON.Color3(t, t * 0.96, t * 0.9);
            const b = BABYLON.MeshBuilder.CreateBox('plank' + i, { width: LEN, height: 0.16, depth: WIDE }, scene);
            b.position.set((Math.random() - 0.5) * 0.25, -0.70 + Math.random() * 0.02, z0 + i * STEP);
            b.rotation.y = (Math.random() - 0.5) * 0.004;
            b.material = m; b.receiveShadows = true; b.isPickable = false;
        }

        // The room itself: a deep drum of shadow around the table, so no camera angle ever looks
        // into a void. Its colour is the fog's colour — the table dissolves into it.
        const room = BABYLON.MeshBuilder.CreateCylinder('room', { diameter: 190, height: 90, tessellation: 32, sideOrientation: BABYLON.Mesh.BACKSIDE }, scene);
        room.position.y = 20;
        const rm = new BABYLON.StandardMaterial('roomm', scene);
        rm.diffuseColor = new BABYLON.Color3(0, 0, 0); rm.specularColor = new BABYLON.Color3(0, 0, 0);
        rm.emissiveColor = new BABYLON.Color3(0.135, 0.110, 0.090); rm.disableLighting = true;
        rm.backFaceCulling = false; rm.fogEnabled = false;
        room.material = rm; room.isPickable = false; room.receiveShadows = false;

        // The table has a thickness: an apron of dark wood around it, and shadow beneath.
        const apronMat = new BABYLON.StandardMaterial('apronm', scene);
        apronMat.diffuseColor = new BABYLON.Color3(0.075, 0.052, 0.036);
        apronMat.specularColor = new BABYLON.Color3(0.03, 0.024, 0.018); apronMat.specularPower = 30;
        const TW = 74.2, TD = 71.9;
        for (const [w, d, x, z] of [[TW, 0.5, 0, -(TD / 2)], [TW, 0.5, 0, TD / 2], [0.5, TD, -(TW / 2), 0], [0.5, TD, TW / 2, 0]]) {
            const ap = BABYLON.MeshBuilder.CreateBox('apron', { width: w, height: 0.86, depth: d }, scene);
            ap.position.set(x, -1.08, z); ap.material = apronMat; ap.isPickable = false;
        }

        // The lamp sits over the board: a black sheet whose alpha grows towards the rim of the
        // room turns the far boards into a warm dark, so the eye stays on the map.
        const FW = 256, lamp = new BABYLON.DynamicTexture('lamp', { width: FW, height: FW }, scene, true);
        const lg = lamp.getContext(), limg = lg.createImageData(FW, FW), ld = limg.data;
        for (let y = 0; y < FW; y++) for (let x = 0; x < FW; x++) {
            const r = Math.hypot(x + 0.5 - FW / 2, y + 0.5 - FW / 2) / (FW / 2);
            const k = Math.min(1, Math.max(0, (r - 0.20) / 0.62));
            const i = (y * FW + x) * 4;
            ld[i] = 10; ld[i + 1] = 8; ld[i + 2] = 7; ld[i + 3] = Math.round(255 * Math.pow(k, 1.5) * 0.96);
        }
        lg.putImageData(limg, 0, 0);
        lamp.update(); lamp.uScale = 1; lamp.vScale = 1;
        const shade = BABYLON.MeshBuilder.CreateGround('shade', { width: 46, height: 46 }, scene);
        shade.position.y = -0.58;
        const sm = new BABYLON.StandardMaterial('shadem', scene);
        sm.diffuseTexture = lamp; sm.opacityTexture = lamp; sm.useAlphaFromDiffuseTexture = true;
        sm.diffuseColor = new BABYLON.Color3(0, 0, 0); sm.emissiveColor = new BABYLON.Color3(0, 0, 0);
        sm.specularColor = new BABYLON.Color3(0, 0, 0); sm.disableLighting = true;
        sm.backFaceCulling = false;
        shade.material = sm; shade.isPickable = false; shade.receiveShadows = false;

        const woodMat = new BABYLON.StandardMaterial('woodm', scene);
        woodMat.diffuseTexture = this.woodTexture(); woodMat.specularColor = new BABYLON.Color3(0.10, 0.08, 0.05);
        woodMat.specularPower = 42; woodMat.ambientColor = new BABYLON.Color3(1, 1, 1);
        const brassMat = new BABYLON.StandardMaterial('brassm2', scene);
        brassMat.diffuseColor = new BABYLON.Color3(0.60, 0.47, 0.24);
        brassMat.emissiveColor = new BABYLON.Color3(0.09, 0.065, 0.03);
        brassMat.specularColor = new BABYLON.Color3(0.55, 0.46, 0.28); brassMat.specularPower = 110;
        this.woodMat = woodMat; this.brassMat = brassMat;

        const RIM = 0.60, HX = MAP_W / 2, HZ = MAP_H / 2, TOP = 0.19;
        const base = BABYLON.MeshBuilder.CreateBox('tray', { width: MAP_W + 2 * RIM, depth: MAP_H + 2 * RIM, height: 0.60 }, scene);
        base.position.y = -0.30; base.material = woodMat; base.receiveShadows = true; base.isPickable = false;
        const box = (name, w, h, d, x, y, z, mat) => {
            const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
            m.position.set(x, y, z); m.material = mat; m.isPickable = false; m.receiveShadows = true;
            this.shadows.addShadowCaster(m);
            return m;
        };
        // Rim: four bars whose inner faces touch the map edge — they hide the cut of the terrain.
        box('rimN', MAP_W + 2 * RIM, TOP, RIM, 0, TOP / 2, -HZ - RIM / 2, woodMat);
        box('rimS', MAP_W + 2 * RIM, TOP, RIM, 0, TOP / 2, HZ + RIM / 2, woodMat);
        box('rimW', RIM, TOP, MAP_H, -HX - RIM / 2, TOP / 2, 0, woodMat);
        box('rimE', RIM, TOP, MAP_H, HX + RIM / 2, TOP / 2, 0, woodMat);
        // Brass inlay along the inner lip, and a clasp in every corner.
        box('inN', MAP_W + 2 * RIM - 0.10, 0.014, 0.035, 0, TOP + 0.004, -HZ + 0.018, brassMat);
        box('inS', MAP_W + 2 * RIM - 0.10, 0.014, 0.035, 0, TOP + 0.004, HZ - 0.018, brassMat);
        box('inW', 0.035, 0.014, MAP_H - 0.07, -HX + 0.018, TOP + 0.004, 0, brassMat);
        box('inE', 0.035, 0.014, MAP_H - 0.07, HX - 0.018, TOP + 0.004, 0, brassMat);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            box('clasp', 0.20, 0.035, 0.20, sx * (HX + RIM / 2), TOP + 0.012, sz * (HZ + RIM / 2), brassMat);
        }
        // Banding: a brass strip let into the outer face, the way a good case is finished.
        const BW = MAP_W + 2 * RIM + 0.012, BD = MAP_H + 2 * RIM + 0.012;
        box('bandN', BW, 0.05, 0.012, 0, -0.09, -HZ - RIM - 0.006, brassMat);
        box('bandS', BW, 0.05, 0.012, 0, -0.09, HZ + RIM + 0.006, brassMat);
        box('bandW', 0.012, 0.05, BD, -HX - RIM - 0.006, -0.09, 0, brassMat);
        box('bandE', 0.012, 0.05, BD, HX + RIM + 0.006, -0.09, 0, brassMat);
        this.shadows.getShadowMap().refreshRate = 1;
    }

    /** One board of the table: long open grain running the length of the plank. */
    plankTexture() {
        const tex = new BABYLON.DynamicTexture('oakgrain', { width: 1024, height: 128 }, this.scene, true);
        const g = tex.getContext();
        g.fillStyle = '#4b3624'; g.fillRect(0, 0, 1024, 128);
        // narrow bands of light and shade, then the fine lines inside them
        for (let k = 0; k < 34; k++) {
            const yy = Math.random() * 128, wide = 1.2 + Math.random() * 4;
            const dark = Math.random() < 0.55;
            g.strokeStyle = dark
                ? `hsla(${20 + Math.random() * 8}, 40%, ${18 + Math.random() * 8}%, ${0.10 + Math.random() * 0.14})`
                : `hsla(${30 + Math.random() * 10}, 36%, ${44 + Math.random() * 10}%, ${0.08 + Math.random() * 0.12})`;
            g.lineWidth = wide;
            g.beginPath(); g.moveTo(0, yy);
            for (let x = 0; x <= 1024; x += 32) g.lineTo(x, yy + Math.sin(x / 120 + k) * 2.6 + Math.sin(x / 37 + k * 1.7) * 0.9);
            g.stroke();
        }
        for (let k = 0; k < 60; k++) {
            const yy = Math.random() * 128;
            g.strokeStyle = `hsla(24, 38%, ${20 + Math.random() * 20}%, ${0.10 + Math.random() * 0.14})`;
            g.lineWidth = 0.7 + Math.random();
            g.beginPath(); g.moveTo(0, yy);
            for (let x = 0; x <= 1024; x += 48) g.lineTo(x, yy + Math.sin(x / 90 + k) * 1.2);
            g.stroke();
        }
        // a knot in the middle of the board
        const kx = 260 + Math.random() * 500, ky = 40 + Math.random() * 48, r = 5 + Math.random() * 5;
        for (let q = 4; q > 0; q--) {
            g.strokeStyle = 'hsla(22, 46%, 16%, 0.55)'; g.lineWidth = 1.8;
            g.beginPath(); g.ellipse(kx, ky, r * q * 2.4, r * q * 0.7, 0, 0, Math.PI * 2); g.stroke();
        }
        tex.update(); tex.anisotropicFilteringLevel = 8; tex.uScale = 15;
        return tex;
    }

    /** Oaken boards of the table: wide planks, open grain, a little wear where hands rest.
     *  Painted bold on purpose — the table is seen at a distance, where fine grain is lost. */
    tableTexture() {
        const tex = new BABYLON.DynamicTexture('oak', { width: 1024, height: 1024 }, this.scene, true);
        const g = tex.getContext(), N = 14, PH = 1024 / N;
        g.fillStyle = '#33251a'; g.fillRect(0, 0, 1024, 1024);
        for (let i = 0; i < N; i++) {
            const y = i * PH, l = 22 + (i % 5) * 1.5 + Math.random() * 4;
            g.fillStyle = `hsl(${26 + (i % 4) * 2}, 33%, ${l}%)`; g.fillRect(0, y, 1024, PH);
            // broad grain: bands of light and shade, the way oak reads from across a table
            for (let k = 0; k < 26; k++) {
                const yy = y + Math.random() * PH, wide = 1.6 + Math.random() * 4.5;
                const dark = Math.random() < 0.55;
                g.strokeStyle = dark
                    ? `hsla(${20 + Math.random() * 8}, 40%, ${l - 5 - Math.random() * 4}%, ${0.16 + Math.random() * 0.18})`
                    : `hsla(${30 + Math.random() * 10}, 36%, ${l + 6 + Math.random() * 8}%, ${0.14 + Math.random() * 0.16})`;
                g.lineWidth = wide;
                g.beginPath(); g.moveTo(0, yy);
                for (let x = 0; x <= 1024; x += 32) g.lineTo(x, yy + Math.sin(x / 120 + k) * 3.2 + Math.sin(x / 37 + k * 1.7) * 1.1);
                g.stroke();
            }
            // a knot, with the grain bending around it
            if (i % 3 === 0) {
                const kx = 160 + Math.random() * 700, ky = y + PH * (0.3 + Math.random() * 0.4), r = 5 + Math.random() * 6;
                for (let q = 4; q > 0; q--) {
                    g.strokeStyle = `hsla(22, 44%, ${l - 8}%, 0.5)`; g.lineWidth = 1.8;
                    g.beginPath(); g.ellipse(kx, ky, r * q * 2.1, r * q * 0.55, 0, 0, Math.PI * 2); g.stroke();
                }
            }
            // the joint between two boards: a shadowed seam with a lit lip
            g.fillStyle = 'rgba(10,6,4,0.85)'; g.fillRect(0, y, 1024, 3);
            g.fillStyle = 'rgba(255,226,186,0.10)'; g.fillRect(0, y + 3, 1024, 2);
        }
        tex.update(); tex.anisotropicFilteringLevel = 8; tex.uScale = 4; tex.vScale = 4;
        return tex;
    }

    /** Walnut planks: a fine grain with knots, mapped once over each face of the tray. */
    woodTexture() {
        const tex = new BABYLON.DynamicTexture('walnut', { width: 1024, height: 1024 }, this.scene, true);
        const g = tex.getContext(), N = 6, PH = 1024 / N;
        for (let i = 0; i < N; i++) {
            const y = i * PH, l = 19 + (i % 2) * 2.6 + Math.random() * 2.2;
            g.fillStyle = `hsl(${24 + (i % 3) * 2}, 32%, ${l}%)`; g.fillRect(0, y, 1024, PH);
            for (let k = 0; k < 90; k++) {
                const yy = y + Math.random() * PH;
                g.strokeStyle = `hsla(${20 + Math.random() * 8}, 38%, ${l + Math.random() * 11 - 4}%, ${0.12 + Math.random() * 0.20})`;
                g.lineWidth = 0.6 + Math.random() * 1.6;
                g.beginPath(); g.moveTo(0, yy);
                for (let x = 0; x <= 1024; x += 32) g.lineTo(x, yy + Math.sin(x / 70 + k) * 3 + Math.sin(x / 23 + k * 2) * 1.2);
                g.stroke();
            }
            // a knot or two per plank, with the grain bending around it
            for (let k = 0; k < 2; k++) {
                const kx = Math.random() * 1024, ky = y + PH * (0.25 + Math.random() * 0.5), r = 6 + Math.random() * 9;
                for (let q = 3; q > 0; q--) {
                    g.strokeStyle = `hsla(22, 40%, ${l - 6}%, 0.5)`; g.lineWidth = 1.4;
                    g.beginPath(); g.ellipse(kx, ky, r * q * 0.9, r * q * 0.45, 0.2, 0, Math.PI * 2); g.stroke();
                }
            }
            g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(0, y, 1024, 3);
            g.fillStyle = 'rgba(255,222,180,0.07)'; g.fillRect(0, y + 3, 1024, 2);
        }
        tex.update(); tex.anisotropicFilteringLevel = 8;
        return tex;
    }

    /** Physical location standees: a stone plate with a terrain enamel ring and a name tablet.
     *  They replace the names and badges formerly printed on the scan. */
    buildLocationSigns() {
        const scene = this.scene;
        const stone = new BABYLON.StandardMaterial('loc_stone', scene);
        stone.diffuseColor = new BABYLON.Color3(0.34, 0.30, 0.235); stone.specularColor = new BABYLON.Color3(0.06, 0.05, 0.04);
        stone.specularPower = 24;
        const brass = new BABYLON.StandardMaterial('loc_brass', scene);
        brass.diffuseColor = new BABYLON.Color3(0.58, 0.45, 0.23);
        brass.emissiveColor = new BABYLON.Color3(0.10, 0.07, 0.03);
        brass.specularColor = new BABYLON.Color3(0.55, 0.46, 0.28); brass.specularPower = 100;
        this.locStone = stone; this.locBrass = brass;
        const enamel = this.locEnamel = {};
        const enamelMat = (terrain) => {
            if (!enamel[terrain]) {
                const m = new BABYLON.StandardMaterial('loc_en_' + terrain, scene);
                m.diffuseColor = BABYLON.Color3.FromHexString(TERRAIN_HEX[terrain] || '#8a795e').scale(0.52);
                m.emissiveColor = BABYLON.Color3.FromHexString(TERRAIN_HEX[terrain] || '#8a795e').scale(0.06);
                m.specularColor = new BABYLON.Color3(0.14, 0.13, 0.11); m.specularPower = 60;
                enamel[terrain] = m;
            }
            return enamel[terrain];
        };
        this.locRoots = {};
        for (const key of Object.keys(PINS)) {
            const n = Number(key), loc = LOC[n];
            if (!loc) continue;
            const p = pinWorld(n);
            const root = new BABYLON.TransformNode('loc' + n, scene);
            root.position.set(p.x, 0, p.z);
            this.locRoots[n] = root;
            const part = (mesh, y, mat) => { mesh.parent = root; mesh.position.y = y; mesh.material = mat; mesh.receiveShadows = true; return mesh; };
            // A slightly conical skirt settles the plate into the slope under it.
            part(BABYLON.MeshBuilder.CreateCylinder('loc_skirt_' + n, { diameterTop: 0.50, diameterBottom: 0.68, height: 0.055, tessellation: 28 }, scene), 0.012, stone);
            const plate = part(BABYLON.MeshBuilder.CreateCylinder('loc_plate_' + n, { diameter: 0.52, height: 0.03, tessellation: 32 }, scene), 0.05, stone);
            plate.metadata = { loc: n }; plate.isPickable = true;
            part(BABYLON.MeshBuilder.CreateTorus('loc_ring_' + n, { diameter: 0.44, thickness: 0.042, tessellation: 40 }, scene), 0.066, enamelMat(loc.terrain));
            part(BABYLON.MeshBuilder.CreateTorus('loc_lip_' + n, { diameter: 0.515, thickness: 0.016, tessellation: 44 }, scene), 0.066, brass);

            // Standing name tablet, angled towards the camera, held by two brass posts.
            const tex = new BABYLON.DynamicTexture('loc_tab_' + n, { width: 512, height: 176 }, scene, true);
            this.drawTablet(tex.getContext(), n, loc);
            tex.update(); tex.anisotropicFilteringLevel = 8;
            const side = BANNER_RIGHT.has(n) ? 1 : -1;
            // A single quad seen from both sides: DOUBLESIDE would put two coincident copies there and
            // the two of them fight for the depth buffer.
            const tab = BABYLON.MeshBuilder.CreatePlane('loc_tab_' + n, { width: 0.56, height: 0.194 }, scene);
            tab.parent = root; tab.position.set(side * 0.58, 0.145, -0.03);
            tab.rotation.set(0.20, -side * 0.40, 0);
            // A dark backing board a hair behind the parchment: the sign has a frame, not a floating sheet.
            const back = BABYLON.MeshBuilder.CreatePlane('loc_back_' + n, { width: 0.60, height: 0.226 }, scene);
            back.parent = root; back.position.set(side * 0.58, 0.142, -0.03);
            back.rotation.copyFrom(tab.rotation); back.position.z -= 0.004;
            back.material = stone; back.isPickable = false;
            const tm = new BABYLON.StandardMaterial('loc_tabm_' + n, scene);
            tm.diffuseTexture = tex; tm.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
            tm.emissiveColor = new BABYLON.Color3(0.10, 0.09, 0.075);   // the parchment reads in the shade too
            tm.backFaceCulling = false;
            tab.material = tm; tab.isPickable = false;
            for (const sx of [-0.20, 0.20]) {
                const post = BABYLON.MeshBuilder.CreateCylinder('loc_post', { diameter: 0.016, height: 0.14, tessellation: 10 }, scene);
                post.parent = root; post.position.set(side * 0.58 + sx, 0.07, -0.035);
                post.material = brass; post.isPickable = false;
            }
        }
        // «Скеллиге»: the divisions of the Dagon track — stone pips ringed in brass.
        for (const coords of DAGON_TRACK) {
            const w = pxWorld(coords);
            const root = new BABYLON.TransformNode('dagon', this.scene);
            root.position.set(w.x, 0, w.z);
            this.dagonRoots = this.dagonRoots || []; this.dagonRoots.push(root);
            const disc = BABYLON.MeshBuilder.CreateCylinder('dagon_track', { diameter: 0.40, height: 0.024, tessellation: 28 }, scene);
            disc.parent = root; disc.position.y = 0.02; disc.material = stone; disc.receiveShadows = true; disc.isPickable = false;
            const ring = BABYLON.MeshBuilder.CreateTorus('dagon_ring', { diameter: 0.36, thickness: 0.014, tessellation: 36 }, scene);
            ring.parent = root; ring.position.y = 0.033; ring.material = brass; ring.isPickable = false;
        }
    }

    /** One parchment tablet: school medallion and number on the left, the name and its terrain. */
    drawTablet(g, n, loc) {
        const W = 512, H = 176;
        g.fillStyle = '#2b2317'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#e2d2ab'; g.fillRect(6, 6, W - 12, H - 12);
        g.strokeStyle = '#4a3a26'; g.lineWidth = 5; g.strokeRect(4, 4, W - 8, H - 8);
        g.strokeStyle = 'rgba(74,58,38,0.45)'; g.lineWidth = 2; g.strokeRect(13, 13, W - 26, H - 26);
        const sc = loc.school && SCHOOLS[loc.school] ? SCHOOLS[loc.school].color : '#8d7a5a';
        g.beginPath(); g.arc(66, H / 2, 36, 0, Math.PI * 2); g.fillStyle = sc; g.fill();
        g.lineWidth = 3; g.strokeStyle = '#3a2e20'; g.stroke();
        g.fillStyle = '#f2e8d0'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 40px Georgia, serif'; g.fillText(String(n), 66, H / 2 + 2);
        if (loc.port) this.drawAnchor(g, W - 40, 42, 22);
        g.textAlign = 'left'; g.fillStyle = '#2a2218';
        let size = 46;
        g.font = `bold ${size}px Georgia, serif`;
        while (size > 24 && g.measureText(loc.name).width > 348) { size -= 2; g.font = `bold ${size}px Georgia, serif`; }
        g.fillText(loc.name, 116, H / 2 - 12, 348);
        const terrain = { forest: 'лес', mountain: 'горы', water: 'вода', joker: 'джокер' }[loc.terrain] || '';
        g.fillStyle = '#6a5a42'; g.font = '30px Georgia, serif';
        g.fillText(terrain + (loc.island ? ' · остров' : ''), 116, H / 2 + 34, 348);
    }

    drawAnchor(g, x, y, s) {
        g.strokeStyle = '#4a3a26'; g.lineWidth = 3.4; g.lineCap = 'round';
        g.beginPath(); g.arc(x, y - s * 0.62, s * 0.2, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.moveTo(x, y - s * 0.42); g.lineTo(x, y + s * 0.62); g.stroke();
        g.beginPath(); g.moveTo(x - s * 0.34, y + s * 0.16); g.lineTo(x + s * 0.34, y + s * 0.16); g.stroke();
        g.beginPath(); g.arc(x, y + s * 0.18, s * 0.46, 0.16 * Math.PI, 0.84 * Math.PI); g.stroke();
    }

    /** A point of the board lifted onto the relief (y is added to its own height above the table). */
    ground(v) {
        const out = v.clone();
        out.y += this.relief ? this.relief.heightAt(v.x, v.z) : 0;
        return out;
    }
    /** The relief has been built: everything already on the board goes up onto it. */
    resnap() {
        const lift = (node, dy = 0) => { if (node) node.position.y = this.relief.heightAt(node.position.x, node.position.z) + dy; };
        for (const n of Object.keys(this.rings)) { lift(this.rings[n], 0.03); lift(this.pins[n], 0.01); }
        const settle = (node) => {
            if (!node) return;
            let y = -9;
            for (const [ox, oz] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) y = Math.max(y, this.relief.heightAt(node.position.x + ox, node.position.z + oz));
            node.position.y = y - 0.004;
        };
        for (const n of Object.keys(this.locRoots || {})) settle(this.locRoots[n]);
        for (const r of this.dagonRoots || []) settle(r);
        for (const w of Object.values(this.witchers)) if (w.root) lift(w.root);
        for (const m of Object.values(this.monsters)) if (m.root) lift(m.root);
        if (this.legend && this.legend.root) lift(this.legend.root);
        for (const c of Object.values(this.markers)) lift(c, c.metadata ? c.metadata.dy : 0.03);
        if (this.activeRing) lift(this.activeRing, 0.03);
    }

    buildPin(n) {
        const scene = this.scene;
        const p = pinWorld(n);
        const disc = BABYLON.MeshBuilder.CreateCylinder('pin' + n, { diameter: 0.95, height: 0.02, tessellation: 24 }, scene);
        disc.position = p.add(new BABYLON.Vector3(0, 0.01, 0.25));
        disc.visibility = 0.0001; disc.isPickable = true; disc.metadata = { loc: n };
        this.pins[n] = disc;
        const ring = this.ringDecal('ring' + n, '#7ce05a');
        ring.position = this.ground(p.add(new BABYLON.Vector3(0, 0.035, 0)));
        this.rings[n] = ring;
    }

    /** A highlight ring lying flat on the board where a location can be reached: real geometry,
     *  not a hoop in the air, so it reads as light painted on the printed badge. */
    ringDecal(name, color, size = 0.94) {
        const S = this.scene;
        const rgb = BABYLON.Color3.FromHexString(color);
        const rIn = 0.372 * size, rOut = 0.432 * size, seg = 48;
        const pos = [], idx = [];
        for (let k = 0; k <= seg; k++) {
            const a = k / seg * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
            pos.push(cx * rIn, 0, cz * rIn, cx * rOut, 0, cz * rOut);
        }
        for (let k = 0; k < seg; k++) {
            const a = k * 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        const vd = new BABYLON.VertexData();
        vd.positions = pos; vd.indices = idx;
        const nrm = []; BABYLON.VertexData.ComputeNormals(pos, idx, nrm);
        for (let k = 1; k < nrm.length; k += 3) nrm[k] = Math.abs(nrm[k]) || 1;   // flat, facing up
        vd.normals = nrm;
        const m = new BABYLON.StandardMaterial('ringm' + name, S);
        m.emissiveColor = rgb; m.diffuseColor = new BABYLON.Color3(0, 0, 0);
        m.disableLighting = true; m.backFaceCulling = false; m.alpha = 0.5;
        const ring = new BABYLON.Mesh(name, S);
        vd.applyToMesh(ring);
        ring.material = m; ring.isPickable = false; ring.setEnabled(false);
        return ring;
    }

    onPointer(pi) {
        if (pi.type === BABYLON.PointerEventTypes.POINTERMOVE) {
            const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, m => !!(m.metadata && m.metadata.loc != null));
            const loc = pick && pick.hit ? pick.pickedMesh.metadata.loc : null;
            if (loc !== this.hover) {
                this.hover = loc;
                this.scene.getEngine().getRenderingCanvas().style.cursor = loc != null && (this.moveTargets.has(loc) || this.searchTargets.has(loc)) ? 'pointer' : '';
            }
            this.h.onHover && this.h.onHover(loc, pi.event.clientX, pi.event.clientY);
        } else if (pi.type === BABYLON.PointerEventTypes.POINTERTAP && pi.event.button === 0) {
            const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, m => !!(m.metadata && (m.metadata.loc != null || m.metadata.seat != null)));
            if (pick && pick.hit) {
                if (pick.pickedMesh.metadata.seat != null) this.h.onPlayer && this.h.onPlayer(pick.pickedMesh.metadata.seat);
                else this.h.onClick && this.h.onClick(pick.pickedMesh.metadata.loc);
            }
        }
    }

    setMoveTargets(list, activeLoc) {
        for (const n of this.moveTargets) this.rings[n].setEnabled(false);
        this.moveTargets = new Set(list);
        for (const n of list) if (!this.searchTargets.has(n)) this.rings[n].setEnabled(true);
        if (!this.activeRing) this.activeRing = this.ringDecal('active', '#ffcf6a', 1.12);
        if (activeLoc == null) this.activeRing.setEnabled(false);
        else { this.activeRing.setEnabled(true); this.activeRing.position = this.ground(pinWorld(activeLoc).add(new BABYLON.Vector3(0, 0.032, 0.2))); }
    }

    /** Non-moving navigation hints for the currently selected location action. */
    setSearchTargets(list) {
        for (const n of this.searchTargets) if (this.searchRings && this.searchRings[n]) this.searchRings[n].setEnabled(false);
        this.searchTargets = new Set(list);
        for (const n of this.moveTargets) if (this.rings[n]) this.rings[n].setEnabled(!this.searchTargets.has(n));
        this.searchRings ||= {};
        for (const n of this.searchTargets) {
            if (!this.searchRings[n]) {
                const r = this.ringDecal('search' + n, '#54d9ee');
                r.position = this.ground(pinWorld(n).add(new BABYLON.Vector3(0, 0.036, 0)));
                this.searchRings[n] = r;
            }
            this.searchRings[n].setEnabled(true);
        }
    }

    /** Spots around a location: witchers on a small arc north of the badge, the monster to the east. */
    spot(loc, idx, count) {
        const base = pinWorld(loc).add(new BABYLON.Vector3(0, 0, 0.45));
        if (count <= 1) return this.ground(base);
        const a = (idx - (count - 1) / 2) * 0.55;
        return this.ground(base.add(new BABYLON.Vector3(a, 0, Math.abs(a) * -0.25)));
    }

    async makeModel(key, color, height, name) {
        const data = await fetchMesh(key);
        const root = new BABYLON.TransformNode(name, this.scene);
        // Wide monsters (dogs, griffins) are fitted by their largest dimension, not height.
        const scale = data ? height / Math.max(1, data.w || 1, data.d || 1) : height;
        const foot = data ? Math.max(data.w || 0.6, data.d || 0.6) * scale : height * 0.6;
        // A miniature's base: dark slate with a thin ring in the player's colour, the way painted
        // figures are based. The model sits a hair above it to avoid z-fighting between the discs.
        const base = BABYLON.MeshBuilder.CreateCylinder(name + 'base', { diameter: foot * 1.05 + 0.08, height: 0.03, tessellation: 40 }, this.scene);
        base.position.y = 0.015; base.parent = root; base.isPickable = false;
        const bm = new BABYLON.StandardMaterial(name + 'bm', this.scene);
        bm.diffuseColor = new BABYLON.Color3(0.15, 0.14, 0.125); bm.specularColor = new BABYLON.Color3(0.12, 0.12, 0.12);
        base.material = bm;
        this.shadows.addShadowCaster(base);
        const rim = BABYLON.MeshBuilder.CreateTorus(name + 'rim', { diameter: foot * 1.05 + 0.02, thickness: 0.014, tessellation: 40 }, this.scene);
        rim.position.y = 0.031; rim.parent = root; rim.isPickable = false;
        const rm = new BABYLON.StandardMaterial(name + 'rmm', this.scene);
        const rc = BABYLON.Color3.FromHexString(color);
        rm.diffuseColor = rc.scale(0.6); rm.emissiveColor = rc.scale(0.16); rm.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
        rim.material = rm;
        let model = null;
        if (data) {
            model = buildMesh(this.scene, data, name + 'm');
            model.parent = root; model.position.y = 0.034;
            model.scaling.setAll(scale);
            model.isPickable = false;
            model.material = toonMaterial(this.scene, name + 'mm', color);
            inkMini(model, height);
            this.shadows.addShadowCaster(model);
            model.receiveShadows = true;
        }
        return { root, model, base, rim };
    }

    async syncWitchers(all) {
        // «Чародеи»: a mage has no location until it picks its start (setup).
        const players = all.filter(p => p.loc != null);
        const byLoc = {};
        for (const p of players) (byLoc[p.loc] = byLoc[p.loc] || []).push(p.seat);
        for (const p of players) {
            let w = this.witchers[p.seat];
            if (!w) {
                w = this.witchers[p.seat] = { loading: true, loc: p.loc };
                const school = SCHOOLS[p.school];
                const made = await this.makeModel('w-' + p.school, school.color, 0.66, 'w' + p.seat);
                Object.assign(w, made, { loading: false });
                w.base.isPickable = true; w.base.metadata = { seat: p.seat };
                if (w.model) { w.model.isPickable = true; w.model.metadata = { seat: p.seat }; }
                w.root.position = this.spot(p.loc, byLoc[p.loc].indexOf(p.seat), byLoc[p.loc].length);
            }
        }
        for (const p of players) {
            const w = this.witchers[p.seat];
            if (!w || w.loading) continue;
            const target = this.spot(p.loc, byLoc[p.loc].indexOf(p.seat), byLoc[p.loc].length);
            if (w.loc !== p.loc) { this.hop(w.root, target); w.loc = p.loc; }
            else if (BABYLON.Vector3.Distance(w.root.position, target) > 0.01) this.slide(w.root, target);
        }
    }

    hop(node, to) {
        const from = node.position.clone();
        const dur = 0.75;
        let t = 0;
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 1000 / dur;
            const k = Math.min(1, t), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            node.position = BABYLON.Vector3.Lerp(from, to, e);
            node.position.y += Math.sin(k * Math.PI) * 0.8;
            if (k >= 1) { node.position = to.clone(); this.scene.onBeforeRenderObservable.remove(obs); }
        });
    }
    slide(node, to) {
        const from = node.position.clone(); let t = 0;
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 300;
            node.position = BABYLON.Vector3.Lerp(from, to, Math.min(1, t));
            if (t >= 1) this.scene.onBeforeRenderObservable.remove(obs);
        });
    }

    async syncMonsters(slots) {
        for (let i = 0; i < slots.length; i++) {
            const s = slots[i];
            const cur = this.monsters[i];
            const loc = s.mon ? s.token : null;
            if (cur && (cur.mon !== s.mon || cur.loc !== loc)) {
                if (cur.root) this.vanish(cur.root);
                delete this.monsters[i];
            }
            if (s.mon && loc != null && !this.monsters[i]) {
                const m = this.monsters[i] = { mon: s.mon, loc, loading: true };
                const made = await this.makeModel(s.mon, '#8a7a6a', 0.60 + 0.07 * MONSTER[s.mon].level, 'm' + i);
                if (this.monsters[i] !== m) { made.root.dispose(); continue; }
                Object.assign(m, made, { loading: false, baseRot: Math.PI * 0.85 });
                if (made.rim) made.rim.material.diffuseColor = BABYLON.Color3.FromHexString(TERRAIN_HEX[s.terrain]).scale(0.7);
                if (made.model) made.model.material.diffuseColor = new BABYLON.Color3(0.36, 0.3, 0.27);
                made.root.position = this.ground(pinWorld(loc).add(new BABYLON.Vector3(0.75, 0, 0.3)));
                this.appear(made.root);
            }
        }
    }
    /** «Легендарная охота»: the legendary monster's figure (larger, a golden base); slides when it moves. */
    async syncLegend(L) {
        const cur = this.legend;
        if (!L) { if (cur && cur.root) this.vanish(cur.root); this.legend = null; return; }
        const at = () => this.ground(pinWorld(L.loc).add(new BABYLON.Vector3(-0.55, 0, 0.3)));
        if (cur && cur.mon === L.mon) {
            if (cur.loc !== L.loc && cur.root) { cur.loc = L.loc; this.slide(cur.root, at()); }
            cur.loc = L.loc;
            return;
        }
        if (cur && cur.loading) return;
        const m = this.legend = { mon: L.mon, loc: L.loc, loading: true };
        const made = await this.makeModel(L.mon, '#8a6a3a', 0.74, 'legend');
        if (this.legend !== m) { made.root.dispose(); return; }
        Object.assign(m, made, { loading: false, baseRot: Math.PI * 0.85 });
        if (made.rim) made.rim.material.diffuseColor = BABYLON.Color3.FromHexString('#8c6a2a');
        if (made.model) made.model.material.diffuseColor = new BABYLON.Color3(0.62, 0.5, 0.38);
        made.root.position = at();
        this.appear(made.root);
    }
    appear(node) {
        let t = 0; node.scaling.setAll(0.01);
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 500;
            const k = Math.min(1, t); const e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
            node.scaling.setAll(Math.max(0.01, e));
            if (k >= 1) { node.scaling.setAll(1); this.scene.onBeforeRenderObservable.remove(obs); }
        });
    }
    vanish(node) {
        let t = 0;
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 400;
            node.scaling.setAll(Math.max(0.01, 1 - t)); node.position.y = t * 0.6;
            if (t >= 1) { this.scene.onBeforeRenderObservable.remove(obs); node.dispose(); }
        });
    }

    /** «Скеллиге»: ships, Dagon on his track or in his location, the event islands. */
    async syncSkellige(sk) {
        const st = this.sk || (this.sk = { ships: [], tiles: {}, mini: null, marker: null });
        for (const n of [30, 31, 32, 33, 34, 35]) if (this.pins[n]) this.pins[n].isPickable = !!sk && (n === 30 || sk.islands.includes(n));
        if (!sk) return;
        // Ships: a little longship next to the badge; slides from port to island.
        while (st.ships.length < sk.ships.length) st.ships.push({ node: this.makeShip('ship' + st.ships.length), loc: null });
        const at = (loc) => pinWorld(loc).add(new BABYLON.Vector3(-0.62, 0, -0.32));
        const left = sk.ships.slice(), free = [];
        for (const s of st.ships) { const i = left.indexOf(s.loc); if (i >= 0) left.splice(i, 1); else free.push(s); }
        for (const s of free) {
            const to = left.shift();
            if (s.loc == null) s.node.position = at(to); else this.slide(s.node, at(to));
            s.loc = to;
        }
        // The event islands: a parchment tile with the island's name.
        for (const n of sk.islands) if (!st.tiles[n]) { st.tiles[n] = this.makeIslandTile(n); this.appear(st.tiles[n]); }
        // Dagon: a token on the track and his miniature when he is up.
        const up = sk.track >= DAGON_TRACK.length;
        if (!st.marker) {
            const c = st.marker = BABYLON.MeshBuilder.CreateCylinder('dagonTok', { diameter: 0.34, height: 0.07, tessellation: 24 }, this.scene);
            const m = new BABYLON.StandardMaterial('dagonTokM', this.scene);
            m.diffuseColor = BABYLON.Color3.FromHexString('#2a7f86'); m.emissiveColor = BABYLON.Color3.FromHexString('#2a7f86').scale(0.3);
            c.material = m; c.isPickable = false; this.shadows.addShadowCaster(c);
        }
        st.marker.setEnabled(!up);
        if (!up) { const p = pxWorld(DAGON_TRACK[sk.track]).add(new BABYLON.Vector3(0, 0.04, 0)); if (st.track == null) st.marker.position = p; else if (st.track !== sk.track) this.slide(st.marker, p); }
        st.track = sk.track;
        const want = up ? 'DAGON' : null;
        if (st.mini && st.mini.mon !== want) { if (st.mini.root) this.vanish(st.mini.root); st.mini = null; }
        if (want && !st.mini) {
            const m = st.mini = { mon: want, loading: true };
            const made = await this.makeModel(want, '#3a6a6a', 1.2, 'skmini');
            if (st.mini !== m) { made.root.dispose(); return; }
            Object.assign(m, made, { loading: false });
            made.base.material.diffuseColor = BABYLON.Color3.FromHexString('#2a6f86');
            if (made.model) made.model.material.diffuseColor = new BABYLON.Color3(0.3, 0.42, 0.44);
            made.root.position = pinWorld(30).add(new BABYLON.Vector3(0.55, 0, 0.1));
            this.appear(made.root);
        }
    }
    makeShip(name) {
        const root = new BABYLON.TransformNode(name, this.scene);
        const wood = new BABYLON.StandardMaterial(name + 'w', this.scene);
        wood.diffuseColor = new BABYLON.Color3(0.42, 0.27, 0.14); wood.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
        const sail = new BABYLON.StandardMaterial(name + 's', this.scene);
        sail.diffuseColor = new BABYLON.Color3(0.78, 0.2, 0.16); sail.specularColor = new BABYLON.Color3(0, 0, 0); sail.backFaceCulling = false;
        const hull = BABYLON.MeshBuilder.CreateCylinder(name + 'h', { diameterTop: 0.2, diameterBottom: 0.1, height: 0.62, tessellation: 12 }, this.scene);
        hull.rotation.z = Math.PI / 2; hull.scaling.z = 0.75; hull.position.y = 0.07; hull.parent = root; hull.material = wood;
        for (const s of [-1, 1]) {
            const prow = BABYLON.MeshBuilder.CreateCylinder(name + 'p' + s, { diameterTop: 0, diameterBottom: 0.07, height: 0.16, tessellation: 8 }, this.scene);
            prow.position = new BABYLON.Vector3(s * 0.33, 0.14, 0); prow.rotation.z = -s * 0.5; prow.parent = root; prow.material = wood;
        }
        const mast = BABYLON.MeshBuilder.CreateCylinder(name + 'm', { diameter: 0.025, height: 0.5, tessellation: 6 }, this.scene);
        mast.position.y = 0.36; mast.parent = root; mast.material = wood;
        const cloth = BABYLON.MeshBuilder.CreatePlane(name + 'c', { width: 0.34, height: 0.26 }, this.scene);
        cloth.position = new BABYLON.Vector3(0, 0.42, 0.02); cloth.rotation.y = Math.PI / 2; cloth.parent = root; cloth.material = sail;
        for (const m of [hull, mast, cloth]) { m.isPickable = false; this.shadows.addShadowCaster(m); }
        root.rotation.y = -0.3;
        root.scaling.setAll(1.7);
        return root;
    }
    makeIslandTile(n) {
        const tex = new BABYLON.DynamicTexture('isl' + n, { width: 512, height: 256 }, this.scene, true);
        const g = tex.getContext();
        g.fillStyle = '#1d3440'; g.fillRect(0, 0, 512, 256);
        g.strokeStyle = '#c8b27a'; g.lineWidth = 10; g.strokeRect(6, 6, 500, 244);
        g.fillStyle = '#4f6a3a'; g.beginPath(); g.ellipse(150, 140, 110, 60, -0.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e8dcc0'; g.font = 'bold 44px serif'; g.textAlign = 'center';
        g.fillText(LOC_NAMES[n] || '', 330, 120);
        g.font = '34px serif'; g.fillText(String(n), 330, 180);
        tex.update();
        const tile = BABYLON.MeshBuilder.CreateGround('tile' + n, { width: 1.9, height: 0.95 }, this.scene);
        const m = new BABYLON.StandardMaterial('tilem' + n, this.scene);
        m.diffuseTexture = tex; m.specularColor = new BABYLON.Color3(0, 0, 0);
        tile.material = m; tile.isPickable = false; tile.receiveShadows = true;
        tile.position = pinWorld(n).add(new BABYLON.Vector3(-0.35, 0.005, 0.1));
        return tile;
    }

    /** Hunt markers: a small coin-like token on each location with gold from a hunt. */
    syncMarkers(list) {
        const keep = new Set();
        for (const mk of list) {
            const key = mk.key; keep.add(key);
            if (this.markers[key]) continue;
            // Hunting quests: a round token; event quests: a square token (like the cardboard ones).
            // Vulnerability tokens: a thicker hexagon on the other side of the location pin.
            const c = BABYLON.MeshBuilder.CreateCylinder('mk' + key, { diameter: mk.ruin ? 0.36 : mk.vuln ? 0.34 : mk.quest ? 0.3 : 0.26, height: mk.ruin ? 0.09 : mk.vuln ? 0.08 : 0.05, tessellation: mk.ruin ? 9 : mk.vuln ? 6 : mk.quest ? 4 : 24 }, this.scene);
            const m = new BABYLON.StandardMaterial('mkm' + key, this.scene);
            m.diffuseColor = BABYLON.Color3.FromHexString(mk.color); m.emissiveColor = BABYLON.Color3.FromHexString(mk.color).scale(0.25);
            c.material = m; c.isPickable = false;
            c.metadata = { dy: mk.ruin ? 0.045 : mk.vuln ? 0.04 : 0.03 + (mk.i || 0) * 0.05 };
            c.position = this.ground(pinWorld(mk.loc).add(mk.ruin ? new BABYLON.Vector3(0.05, 0.045, 0.45) : mk.vuln ? new BABYLON.Vector3(0.42, 0.04, -0.05) : new BABYLON.Vector3(-0.42 + (mk.i || 0) * 0.14, 0.03 + (mk.i || 0) * 0.05, -0.05)));
            this.shadows.addShadowCaster(c);
            this.markers[key] = c;
        }
        for (const k of Object.keys(this.markers)) if (!keep.has(k)) { this.markers[k].dispose(); delete this.markers[k]; }
    }

    /** WASD (any keyboard layout: physical keys) pans the camera over the table, RTS style. */
    initKeyPan() {
        const held = new Set();
        const PAN = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
        const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
        const VIEW = { Digit1: 'overview', Digit2: 'table', Digit3: 'tactical', Numpad1: 'overview', Numpad2: 'table', Numpad3: 'tactical', Home: 'overview' };
        window.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
            if (PAN[e.code]) held.add(e.code);
            if (VIEW[e.code]) this.setView(VIEW[e.code]);
        });
        window.addEventListener('keyup', (e) => held.delete(e.code));
        window.addEventListener('blur', () => held.clear());
        this.panHeld = held;
        let vx = 0, vz = 0;
        this.scene.onBeforeRenderObservable.add(() => {
            const cam = this.cam, dt = Math.min(0.1, this.engine.getDeltaTime() / 1000);
            let f = 0, r = 0;
            for (const k of held) { f += PAN[k][1]; r += PAN[k][0]; }
            const speed = 0.55 * cam.radius;             // world units per second, faster when zoomed out
            const fx = -Math.cos(cam.alpha), fz = -Math.sin(cam.alpha);
            const rx = -Math.sin(cam.alpha), rz = Math.cos(cam.alpha);
            const tx = (f * fx + r * rx) * speed, tz = (f * fz + r * rz) * speed;
            const a = 1 - Math.exp(-dt * 14);           // short ease in/out
            vx += (tx - vx) * a; vz += (tz - vz) * a;
            if (Math.abs(vx) + Math.abs(vz) < 1e-3) { vx = vz = 0; return; }
            if ((f || r) && this.focusObs) { this.scene.onBeforeRenderObservable.remove(this.focusObs); this.focusObs = null; }
            cam.target.x = Math.max(-10, Math.min(10, cam.target.x + vx * dt));
            cam.target.z = Math.max(-7.5, Math.min(7.5, cam.target.z + vz * dt));
        });
    }

    focus(loc, radius = 7.5) {
        // Own tween: assigning cam.target would recompute alpha/beta/radius from the position.
        const cam = this.cam;
        this.tweenCamera({
            target: loc == null ? this.camHome.target.clone() : this.ground(pinWorld(loc).add(new BABYLON.Vector3(0, 0, 0.3))),
            radius: loc == null ? this.camHome.radius : radius,
            alpha: loc == null ? this.camHome.alpha : cam.alpha,
            beta: loc == null ? this.camHome.beta : Math.min(cam.beta, 0.95),
        });
    }

    /** Named camera stations, so the board can be read at every scale without hunting for the angle:
     *  `overview` — the whole tray on the table; `table` — the board filling the frame;
     *  `tactical` — low and close, miniatures in profile; `location` — over one pin (pass its number). */
    setView(name, loc) {
        const cam = this.cam;
        if (name === 'location' && loc != null) {
            const to = { target: this.ground(pinWorld(loc).add(new BABYLON.Vector3(0, 0, 0.3))), radius: 3.4, alpha: cam.alpha, beta: 0.86 };
            this.tweenCamera(to);
            return;
        }
        const V = {
            overview: { alpha: this.camHome.alpha, beta: this.camHome.beta, radius: this.camHome.radius, target: this.camHome.target.clone() },
            table: { alpha: -1.57, beta: 0.52, radius: 12.4, target: new BABYLON.Vector3(0, 0.1, -0.2) },
            tactical: { alpha: -1.62, beta: 1.02, radius: 8.6, target: new BABYLON.Vector3(0, 0.15, 0.6) },
        }[name];
        if (V) this.tweenCamera(V);
    }

    /** One eased camera move; a new one cancels the one in flight. */
    tweenCamera(to) {
        const cam = this.cam;
        const from = { target: cam.target.clone(), radius: cam.radius, alpha: cam.alpha, beta: cam.beta };
        if (this.focusObs) this.scene.onBeforeRenderObservable.remove(this.focusObs);
        let t = 0;
        this.focusObs = this.scene.onBeforeRenderObservable.add(() => {
            t = Math.min(1, t + this.engine.getDeltaTime() / 650);
            const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            cam.target.copyFrom(BABYLON.Vector3.Lerp(from.target, to.target, e));
            cam.radius = from.radius + (to.radius - from.radius) * e;
            cam.alpha = from.alpha + (to.alpha - from.alpha) * e;
            cam.beta = from.beta + (to.beta - from.beta) * e;
            if (t >= 1) { this.scene.onBeforeRenderObservable.remove(this.focusObs); this.focusObs = null; }
        });
    }

    toScreen(loc) {
        const p = this.ground(pinWorld(loc));
        const v = BABYLON.Vector3.Project(p, BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), this.cam.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight()));
        const k = this.engine.getHardwareScalingLevel();
        return { x: v.x * k, y: v.y * k };
    }
}

/** Preview of one witcher miniature (lobby); turned by dragging, never by itself. */
export class Preview {
    constructor(canvas) {
        this.engine = new BABYLON.Engine(canvas, true, { antialias: true });
        const s = this.scene = new BABYLON.Scene(this.engine);
        s.clearColor = new BABYLON.Color4(0, 0, 0, 0);
        const cam = new BABYLON.ArcRotateCamera('pc', -Math.PI / 2, 1.25, 2.2, new BABYLON.Vector3(0, 0.45, 0), s);
        cam.attachControl(canvas, true); cam.lowerRadiusLimit = 1.2; cam.upperRadiusLimit = 4; cam.wheelDeltaPercentage = 0.02;
        // Wheel zoom belongs to the miniature preview, not the document behind the lobby.
        canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
        const h = new BABYLON.HemisphericLight('h', new BABYLON.Vector3(0, 1, 0), s); h.intensity = 0.6; h.specular = new BABYLON.Color3(0, 0, 0);
        const d = new BABYLON.DirectionalLight('d', new BABYLON.Vector3(-0.5, -0.8, 0.6), s); d.intensity = 1.6;
        const d2 = new BABYLON.DirectionalLight('d2', new BABYLON.Vector3(0.7, -0.2, -0.6), s); d2.intensity = 0.5; d2.diffuse = new BABYLON.Color3(1, 0.8, 0.55);
        this.node = null; this.key = null; this.pm = null;
        this.engine.runRenderLoop(() => s.render());
        window.addEventListener('resize', () => this.engine.resize());
    }
    async show(school) {
        if (this.key === school) return;
        this.key = school;
        const data = await fetchMesh('w-' + school);
        if (this.key !== school) return;
        if (this.node) this.node.dispose();
        const root = new BABYLON.TransformNode('pv', this.scene);
        if (data) {
            const m = buildMesh(this.scene, data, 'pvm');
            m.parent = root;
            m.material = toonMaterial(this.scene, 'pvmat', SCHOOLS[school].color);
            inkMini(m, 1);
            this.pm = m;
        }
        this.node = root;
    }
}
