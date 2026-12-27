// 3D table: the Continent board, location pins, witcher and monster miniatures (OBJ, coloured
// by the game), camera control, move highlights. Pure presentation — it never decides rules.
/* global BABYLON */
import { SCHOOLS } from '/shared/data/rules-data.mjs';
import { MONSTER, LOC } from '/shared/engine/util.mjs';
import { toonMaterial } from './toon.js';
import { markerArtwork } from './markers.mjs';
import { markerOffset, shipOffset, specDecal } from './marker-positions.mjs';
import { Relief, BOARD_TOON, REGIONS } from './relief.js';
import { SEA_LEVEL } from './relief-height.mjs';
import { boardScaling, reliefStepForAdapter } from './render-performance.mjs';
import { disposeOwned } from './scene-resources.mjs';
import { TerrainEditor } from './terrain-editor.mjs';
import { wipeLocalRelief } from './relief-cache.mjs';

// Build stamp of the running page (injected by the server): the relief inputs are requested with it,
// so a cached painting or sculpt from an earlier build can never be served again.
const BUILD = (typeof window === 'undefined' ? '' : window.__BUILD) || 'dev';
const stamped = (url) => `${url}?v=${BUILD}`;

// Board pins: pixel coordinates of the location number badges on Игровой стол.jpg.
const PINS = {
    0: [5090, 1758], 1: [3223, 744], 2: [4226, 700], 3: [5170, 575], 4: [5255, 880], 5: [3100, 1312], 6: [3453, 1105],
    7: [4102, 1152], 8: [5059, 1264], 9: [3223, 1735], 10: [4142, 1899], 11: [4958, 1942], 12: [3347, 2212], 13: [3442, 2628],
    14: [4361, 2500], 15: [5347, 2382], 16: [3898, 2919], 17: [4674, 2857], 18: [5293, 2937], 19: [2659, 1873], 20: [2487, 2220], 21: [2706, 2777],
    // «Скеллиге»: the Dagon location (the top circle of his track) and the islands of the event
    // cards, laid on the table to the left of the Skellige strip.
    // The event islands sit in a column at the top-left of the map (2D map-art placement).
    30: [2232, 430], 31: [2322, 624], 32: [2322, 921], 33: [2322, 1217], 34: [2322, 1514], 35: [2322, 1811],
};
/** Locations whose name banner is printed to the right of the badge (elsewhere it is to the left). */
const BANNER_RIGHT = new Set([0, 1, 5, 6, 9, 12, 13]);
/** «Скеллиге»: the divisions of the Dagon track under his location (index 0 = the bottom one). */
const DAGON_TRACK = [[2035, 1300], [2035, 1100], [2035, 905], [2035, 715], [2232, 430]];
const pxWorld = ([x, y]) => new BABYLON.Vector3(((x - 2050) / 3375 - 0.5) * MAP_W, 0, (0.5 - (y - 270) / 2777) * MAP_H);
const MAP_W = 16, MAP_H = 16 * 2777 / 3375;
/** Height of the sea surface: the relief sea level, i.e. the printed board itself (SEA_LEVEL). */
const SEA_SURFACE_Y = SEA_LEVEL;
/** How far north (+z: the image's top is +z) a legendary monster stands when it shares a location with a regular monster. */
const NORTH_STEP = 0.9;
export const dagonSpot = track => {
    const index = Math.min(track, DAGON_TRACK.length - 1);
    const [x, y] = DAGON_TRACK[index];
    const spot = pxWorld([x, y + (index === 4 ? 0 : 30)]);
    if (index < 4) spot.x = -MAP_W / 2 + 0.18;
    return spot;
};
// School crests, measured on continent.jpg in image pixels.
const SCHOOL_CREST = { 0: [3718, 1580], 1: [1438, 350], 3: [3763, 144], 10: [2536, 1736], 15: [3959, 2329], 17: [3141, 2909] };   // printed medallion centres, measured on continent.jpg (circle-overlay fit)
const imageWorld = ([x, y]) => new BABYLON.Vector3((x / 4096 - 0.5) * MAP_W, 0, (0.5 - y / 3370) * MAP_H);
// City hit areas must be anchored to the actual 3D city footprints, not the printed number pins.
// The number pins can be 100s of pixels away (Glenmore is the clearest example).
const CITY_BUILDING_BY_LOC = {
    0: 'becheltNar', 1: 'kaerSeren', 2: 'hengfors', 3: 'kaerMorhen', 4: 'banArd',
    5: 'cidaris', 6: 'novigrad', 7: 'vizima', 8: 'vengerberg', 9: 'cintra',
    10: 'haernCaduch', 11: 'beauclair', 12: 'glenmore', 13: 'doldet', 14: 'lokIhor',
    15: 'gorthurGvaed', 16: 'duvod', 17: 'stygga', 18: 'ardModron',
};
const CITY_BUILDINGS = new Map(REGIONS.flatMap(r => r.buildings.map(b => [b.kind, b])));
// The picking oval is flat and wide (a city plus its printed plaque, not the table row above it):
// a tall oval also swallowed the neighbouring city's name and action strip on the map's vertical.
// Glenmore's action strip lies south of the city roofs: its pick oval is compact and biased toward
// the printed city/panel instead of catching the forest above it.
const CITY_HIT_OVERRIDES = {
    12: { rx: 0.72, rz: 0.66, shiftZ: -0.18 },
    // Ban Ard's default oval stretched north over Kaer Morhen's (clicks there hit Ban Ard):
    // a smaller oval pulled south of the fortress, clear of the Wolf school's own hit area.
    4: { rx: 0.9, rz: 0.62, shiftZ: -0.38 },
    3: { rx: 0.98, rz: 0.8, shiftZ: 0.14 },
    // Ard Modron's terrain badge and shield hang off the lower right of its plaque: the east half is
    // wider and its southern corner is squared off to take them in.
    18: { rxEast: 1.34, squareSE: 3.5 },
};
function cityHitWorld(n) {
    const building = CITY_BUILDINGS.get(CITY_BUILDING_BY_LOC[n]);
    return building ? imageWorld([building.x, building.y]) : pinWorld(n);
}
const badgeWorld = n => {
    if (!PINS[n] || n > 21) return pinWorld(n);
    const [x, y] = pxImage(PINS[n]), [dx, dy] = markerOffset(n);
    return imageWorld([x + dx, y + dy]);
};
// «Скеллиге»: the printed terrain badge of the islands sits over the banner at the island's foot,
// so the move/search rings and the phantom route land on the island itself instead — on its
// painted valley floor (measured on continent.jpg against the relief's land polygons).
const SK_ISLAND_RING_SPOT = {
    19: [560, 1760],      // Ard Skellig — the flat valley floor between the peaks
    20: [352, 2158],      // the Isle of Mists — the sculpted valley under the notch
    21: [660, 2840],      // Eyna — the open green between the huts
};
/** «Скеллиге»: where the joker chip of an event island stands, relative to the island chip: to the
 *  right and below it on the table (east and south in world units). */
const JOKER_OFFSET = [0.58, -0.58];
const isEventIsland = n => n > 21 && !!PINS[n];
const ringSpot = n => {
    const p = SK_ISLAND_RING_SPOT[n];
    if (p) return imageWorld([p[0], p[1]]);
    // An event island's own chip carries the location; the terrain sign of the joker location stands
    // beside it, and the move/search highlight frames that sign rather than the island picture.
    if (isEventIsland(n)) return badgeWorld(n).add(new BABYLON.Vector3(JOKER_OFFSET[0], 0, JOKER_OFFSET[1]));
    return badgeWorld(n);
};
/** Board pins are in the pixels of the original scan; continent.jpg is its crop (4096 × 3370). */
const pxImage = ([x, y]) => [(x - 2050) * 4096 / 3375, (y - 270) * 3370 / 2777];
export function figureSpot(loc, size = 1) {
    if (!PINS[loc] || +loc > 21) return pinWorld(loc).add(new BABYLON.Vector3(0.72, 0, 0.65));
    const [x, y] = pxImage(PINS[loc]), [dx, dy] = markerOffset(loc);
    const side = BANNER_RIGHT.has(+loc) ? 1 : -1;
    // Keep the miniature beyond the city-name plaque; larger bases get a little more clearance.
    const fromBadge = 320 + Math.max(1, Math.min(4, size)) * 15;
    return imageWorld([x + dx + side * fromBadge, y + dy + 8]);
}
const LOC_NAMES = new Proxy({}, { get: (_, n) => LOC[n] && LOC[n].name });
/** Edge colour of a printed chip (quest, hunt): the dark leather cardboard of the physical piece. */
const CHIP_EDGE = '#6d5837';
/** «Скеллиге»: the rim of an island chip and of the joker sign beside it is steel — both pieces read
 *  as tokens in a metal frame, the way the printed terrain discs of the continent are bound. */
const ISLE_CHIP_EDGE = '#78828d';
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
    if (data.uv) vd.uvs = data.uv;
    if (data.n) { vd.normals = data.n.slice(); for (let k = 2; k < vd.normals.length; k += 3) vd.normals[k] = -vd.normals[k]; }
    else { const normals = []; BABYLON.VertexData.ComputeNormals(p, idx, normals); vd.normals = normals; }
    vd.applyToMesh(m);
    return m;
}

function logGraphicsAdapter(engine, context) {
    try {
        const gl = engine._gl;
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        console.info(`[ArcEngine GPU] ${context}: ${renderer} (requested high-performance)`);
        return renderer;
    } catch { /* Browsers may mask the renderer string. */ }
    return '';
}

function modelMaterial(scene, name, color, data) {
    const material = toonMaterial(scene, name, data.texture ? '#ffffff' : color);
    if (data.texture && data.uv) {
        material.diffuseTexture = new BABYLON.Texture(data.texture, scene);
        material.diffuseTexture.hasAlpha = false;
    }
    return material;
}

export class Board {
    constructor(canvas, handlers) {
        this.h = handlers;
        this.engine = new BABYLON.Engine(canvas, true, { stencil: true, antialias: true, powerPreference: 'high-performance' });
        this.gpuRenderer = logGraphicsAdapter(this.engine, 'board');
        this.reliefStep = reliefStepForAdapter(this.gpuRenderer);
        console.info(`[ArcEngine GPU] terrain step: ${this.reliefStep}px`);
        const scene = this.scene = new BABYLON.Scene(this.engine);
        scene.clearColor = new BABYLON.Color4(0.05, 0.04, 0.035, 1);
        scene.ambientColor = new BABYLON.Color3(0.3, 0.3, 0.3);
        const cam = this.cam = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, 0.72, 15.5, new BABYLON.Vector3(0.3, 0, -0.4), scene);
        cam.lowerRadiusLimit = 3.5; cam.upperRadiusLimit = 22;
        cam.lowerBetaLimit = 0.12; cam.upperBetaLimit = 1.25;
        cam.wheelDeltaPercentage = 0.012; cam.panningSensibility = 140; cam.inertia = 0.82; cam.panningInertia = 0.82;
        cam.minZ = 0.1;
        cam.attachControl(canvas, true);
        cam.panningAxis = new BABYLON.Vector3(1, 0, 1);
        cam._panningMouseButton = 2;
        this.camHome = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius, target: cam.target.clone() };

        const hemi = new BABYLON.HemisphericLight('h', new BABYLON.Vector3(0.2, 1, -0.3), scene);
        hemi.intensity = 0.72; hemi.groundColor = new BABYLON.Color3(0.25, 0.2, 0.16);
        hemi.specular = new BABYLON.Color3(0, 0, 0);   // as in the kit (View3D): the glint comes from the sun only
        const sun = this.sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.45, -1, 0.55), scene);
        sun.position = new BABYLON.Vector3(8, 16, -8); sun.intensity = 0.95;
        sun.diffuse = new BABYLON.Color3(1, 0.94, 0.84); sun.specular = new BABYLON.Color3(0.25, 0.25, 0.25);
        // The seven world regions and forest instances are expensive shadow casters; cache a
        // smaller map instead of rebuilding a 2048² blurred texture on every frame.
        this.shadows = new BABYLON.ShadowGenerator(1024, sun);
        this.shadows.useBlurExponentialShadowMap = true; this.shadows.blurKernel = 8; this.shadows.darkness = 0.35;

        this.buildTable();
        this.pins = {};
        this.rings = {};
        for (const n of Object.keys(PINS)) this.buildPin(Number(n));
        // Relief (relief.js): mountains, forests and Kaer Morhen in 3D over the painted board.
        // Everything placed on the board takes its height from it (ground()); until the painting is
        // read the board is flat, then resnap() lifts what already stands on it.
        this.relief = new Relief(scene, this.shadows, { mapW: MAP_W, mapH: MAP_H, url: stamped('assets/continent.jpg'),
            sculptVersion: BUILD, terrainStep: this.reliefStep,
            pins: Object.entries(PINS).map(([n, p]) => [...pxImage(p), BANNER_RIGHT.has(+n), +n]) });
        this.reliefStamp = null;   // the sculpt version this page has applied (see refreshRelief)
        this.relief.ready.then(() => { this.resnap(); this.invalidateShadows(); });
        this.terrainEditor = new TerrainEditor(this);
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
        const resize = () => {
            this.engine.setHardwareScalingLevel(boardScaling(canvas.clientWidth, canvas.clientHeight));
            this.engine.resize();
        };
        window.addEventListener('resize', resize);
        resize();
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    buildTable() {
        const scene = this.scene;
        // Wooden table: procedural planks.
        const tex = new BABYLON.DynamicTexture('wood', { width: 1024, height: 1024 }, scene, true);
        const g = tex.getContext();
        for (let i = 0; i < 8; i++) {
            const y = i * 128;
            const hue = 22 + (i % 3) * 3;
            g.fillStyle = `hsl(${hue},35%,${13 + (i % 2) * 3}%)`; g.fillRect(0, y, 1024, 128);
            for (let k = 0; k < 60; k++) {
                g.strokeStyle = `hsla(${hue},40%,${8 + Math.random() * 10}%,.35)`; g.lineWidth = 1 + Math.random() * 2;
                g.beginPath(); const yy = y + Math.random() * 128; g.moveTo(0, yy);
                for (let x = 0; x <= 1024; x += 64) g.lineTo(x, yy + Math.sin(x / 90 + k) * 4);
                g.stroke();
            }
            g.fillStyle = '#0008'; g.fillRect(0, y, 1024, 3);
        }
        tex.update();
        tex.uScale = 4; tex.vScale = 4;
        const table = BABYLON.MeshBuilder.CreateGround('table', { width: 70, height: 70 }, scene);
        table.position.y = -0.12;
        const tm = new BABYLON.StandardMaterial('tm', scene);
        tm.diffuseTexture = tex; tm.specularColor = new BABYLON.Color3(0.05, 0.04, 0.03);
        table.material = tm; table.receiveShadows = true; table.isPickable = false;

        // Board slab with the Continent image.
        const slab = BABYLON.MeshBuilder.CreateBox('slab', { width: MAP_W + 0.5, depth: MAP_H + 0.5, height: 0.12 }, scene);
        slab.position.y = -0.065;
        const sm = new BABYLON.StandardMaterial('sm', scene);
        sm.diffuseColor = new BABYLON.Color3(0.13, 0.11, 0.09); sm.specularColor = new BABYLON.Color3(0, 0, 0);
        slab.material = sm; slab.receiveShadows = true; slab.isPickable = false;
        // The separately scanned Dagon strip is no longer part of the board; the asset was
        // removed from the Witcher branch. Leave the wooden table visible instead of drawing a
        // missing-texture placeholder along the entire west edge.
        const map = this.map = BABYLON.MeshBuilder.CreateGround('map', { width: MAP_W, height: MAP_H }, scene);
        map.position.y = 0.0;
        // the same toon lighting as the relief regions (relief.js), so they meet the flat board without a seam
        const mm = toonMaterial(scene, 'mm', '#ffffff', BOARD_TOON);
        const mt = new BABYLON.Texture(stamped('assets/continent.jpg'), scene, false, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
        mt.anisotropicFilteringLevel = 8;
        mm.diffuseTexture = mt; mm.specularColor = new BABYLON.Color3(0, 0, 0);
        map.material = mm; map.receiveShadows = true; map.isPickable = true;
        // The landscape is static. Reuse its expensive shadow map until a caster changes.
        this.shadows.getShadowMap().refreshRate = BABYLON.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.terrainEditor?.dispose();
        clearTimeout(this.shadowRefreshTimer);
        this.engine.stopRenderLoop();
        this.cam.detachControl();
        this.scene.dispose();
        this.engine.dispose();
    }

    invalidateShadows() {
        clearTimeout(this.shadowRefreshTimer);
        this.shadowRefreshTimer = setTimeout(() => {
            this.shadowRefreshTimer = null;
            if (!this.disposed) this.shadows.getShadowMap().resetRefreshCounter();
        }, 250);
    }
    addShadowCaster(mesh) {
        this.shadows.addShadowCaster(mesh);
        this.invalidateShadows();
    }

    /** A point of the board lifted onto the relief (y is added to its own height above the table). */
    ground(v) {
        const out = v.clone();
        out.y += this.surfaceY(v.x, v.z);
        return out;
    }
    /** The visible surface: where the sculpted sea bed goes below the printed map, the map itself is on
     *  top (the badges of the Isle of Mists and Eyna) — nothing on the board may sink under it. */
    surfaceY(x, z) { return this.relief ? Math.max(0, this.relief.heightAt(x, z)) : 0; }
    /** The relief has been built: everything already on the board goes up onto it. */
    resnap() {
        const lift = (node, dy = 0) => { if (node) node.position.y = this.surfaceY(node.position.x, node.position.z) + dy; };
        // Hover rings follow the relief so they remain visible just above the board surface.
        for (const n of Object.keys(this.rings)) lift(this.rings[n], 0.13);
        // Keep picking ellipses flat, but snap their centers to the city foundations after relief
        // builds. This samples one point only, not the terrain across the ellipse.
        for (const n of Object.keys(this.pins)) if (Number(n) <= 21) lift(this.pins[n], 0.006);
        for (const w of Object.values(this.witchers)) if (w.root) lift(w.root);
        for (const m of Object.values(this.monsters)) if (m.root) lift(m.root);
        if (this.legend && this.legend.root) lift(this.legend.root);
        if (this.sk?.mini?.root) lift(this.sk.mini.root);
        for (const ship of this.sk?.ships || []) lift(ship.node);
        for (const c of Object.values(this.markers)) lift(c, c.metadata ? c.metadata.dy : 0.03);
        for (const t of Object.values(this.sk?.tiles || {})) lift(t, (t.metadata && t.metadata.dy) || 0.06);
        for (const s of Object.values(this.mageSpecs || {})) lift(s, 0.012);   // ability decals ride the relief too
        if (this.activeRing) lift(this.activeRing, 0.13);
        for (const r of Object.values(this.searchRings || {})) lift(r, 0.13);
    }

    /**
     * Lobby entry: the relief of the game always wins over the one a player keeps on the machine.
     * The local copies are wiped, and when the shipped sculpt differs from the one this page has
     * applied, the edits are dropped, the shipped file is read again and the terrain is rebuilt under
     * everything already standing on the board. Returns true when the relief was reloaded.
     */
    async refreshRelief() {
        const wiped = await wipeLocalRelief().catch(() => null);
        if (wiped && (wiped.keys.length || wiped.caches.length)) console.info('relief: local copies dropped', wiped);
        const relief = this.relief;
        if (!relief || this.disposed) return false;
        let stamp = null;
        try {
            const r = await fetch('/relief/version', { cache: 'no-store' });
            if (r.ok) stamp = (await r.json()).sculpt || null;
        } catch { /* an older server: the sculpt was read on page load anyway */ }
        await relief.ready.catch(() => {});
        if (relief.error || !relief.loaded || this.disposed) return false;
        // No stamp means no news: the page has just read the sculpt itself.
        if (!stamp || stamp === this.reliefStamp) return false;
        this.reliefStamp = stamp;
        const applied = await relief.loadDefaultSculpt(stamp);
        if (!applied) return false;
        relief.updateSculptMesh(null);
        relief.refreshSculptNormals(null);
        // The editor's own history belongs to the sculpt that was just dropped: undo would bring it back.
        if (this.terrainEditor) { this.terrainEditor.undoStack.length = this.terrainEditor.redoStack.length = 0; this.terrainEditor.updateActions(); }
        this.invalidateShadows();
        this.resnap();
        return true;
    }

    buildPin(n) {
        const scene = this.scene;
        const p = pinWorld(n);
        // A flat oval on the board: cover the city footprint and just a little of its adjacent
        // name/action/terrain area, without the oversized square corners of the old picking quad.
        // Anchor the hit area to the actual city footprint (not the printed number pin, which can
        // be far away); its wide, shallow oval provides only a modest extension into nearby art.
        // The visible pin remains independent of this invisible picking surface.
        // Build the oval directly in the XZ plane (rather than rotating a 2D disc, whose
        // transformed scale can introduce an unintended vertical extent).
        // Sized to span the city and its printed plaque: wide, and lower than it is wide — the
        // user asked for every city's hit area to be flatter and a little wider, so a click meant
        // for one city no longer lands on the next one up or down the map.
        const segments = 48;
        const hitShape = CITY_HIT_OVERRIDES[n] || {};
        // «Скеллиге»: an event island's chip is a small round piece (Ø1.06) standing on its pin, so
        // its hit area is the chip itself and not the wide oval of a city on the map.
        const island = n > 30;
        const rx = island ? 0.56 : hitShape.rx ?? 1.0, rz = island ? 0.56 : hitShape.rz ?? 0.92;
        const disc = new BABYLON.Mesh('pin' + n, scene);
        const positions = [0, 0, 0], indices = [];
        for (let i = 0; i < segments; i++) {
            const a = i * Math.PI * 2 / segments;
            let c = Math.cos(a), s = Math.sin(a);
            if (hitShape.squareSE && c > 0 && s < 0) { const k = 2 / hitShape.squareSE; c = c ** k; s = -((-s) ** k); }
            positions.push(c * (c > 0 ? hitShape.rxEast ?? rx : rx), 0, s * rz);
        }
        for (let i = 0; i < segments; i++) indices.push(0, (i + 1) % segments + 1, i + 1);
        const vertexData = new BABYLON.VertexData();
        vertexData.positions = positions; vertexData.indices = indices;
        vertexData.normals = positions.map((_, i) => i % 3 === 1 ? 1 : 0);
        vertexData.applyToMesh(disc);
        const hitCenter = cityHitWorld(n);
        // Start just above the printed board. resnap() later places in-board hit areas at the
        // actual foundation height under their city center; off-board Skellige pins stay here.
        disc.position.set(hitCenter.x, 0.006, hitCenter.z + (hitShape.shiftZ || 0));
        // The Skellige pins of the event islands (and Dagon's location) stand far off the continent:
        // until the island's chip is laid on the table there is nothing under them to point at, so
        // they are built unpickable and switched on by syncSkellige when the island really appears.
        disc.visibility = 0.0001; disc.isPickable = n < 30; disc.metadata = { loc: n };
        // Invisible picking surfaces must not write depth: at visibility 0.0001 they still render,
        // and their depth (above the flat decals) hid school crests and ability decals under them.
        if (!this.pinMat) {
            this.pinMat = new BABYLON.StandardMaterial('pinMat', scene);
            this.pinMat.alpha = 0; this.pinMat.disableDepthWrite = true;
            this.pinMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
        }
        disc.material = this.pinMat;
        this.pins[n] = disc;
        const ring = BABYLON.MeshBuilder.CreateTorus('ring' + n, { diameter: 0.62, thickness: 0.05, tessellation: 40 }, scene);
        ring.position = ringSpot(n).add(new BABYLON.Vector3(0, 0.13, 0));
        const rm = new BABYLON.StandardMaterial('rm' + n, scene);
        rm.emissiveColor = new BABYLON.Color3(0.55, 0.95, 0.4); rm.diffuseColor = new BABYLON.Color3(0, 0, 0); rm.disableLighting = true; rm.alpha = 0.9;
        ring.material = rm; ring.isPickable = false; ring.setEnabled(false);
        this.rings[n] = ring;
    }

    onPointer(pi) {
        if (this.terrainEditor?.active && this.terrainEditor.handlePointer(pi)) return;
        if (pi.type === BABYLON.PointerEventTypes.POINTERMOVE) {
            const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, m => !!(m.isPickable && m.isEnabled() && m.metadata && (m.metadata.loc != null || m.metadata.monSlot != null || m.metadata.monLegend)));
            let loc = pick && pick.hit ? pick.pickedMesh.metadata.loc : null;
            if (loc == null && pick && pick.hit) {
                const md = pick.pickedMesh.metadata;
                loc = md.monSlot != null ? (this.monsters[md.monSlot] || {}).loc : md.monLegend ? (this.legend || {}).loc : null;
            }
            if (loc !== this.hover) {
                this.hover = loc;
                this.scene.getEngine().getRenderingCanvas().style.cursor = loc != null && (this.moveTargets.has(loc) || this.searchTargets.has(loc)) ? 'pointer' : '';
            }
            this.h.onHover && this.h.onHover(loc, pi.event.clientX, pi.event.clientY);
        } else if (pi.type === BABYLON.PointerEventTypes.POINTERTAP && pi.event.button === 0) {
            // A predicate replaces Babylon's own filter, so the mesh's own pickability is repeated here:
            // an off-board Skellige pin that carries no island must not answer the pointer at all.
            const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, m => !!(m.isPickable && m.isEnabled() && m.metadata && (m.metadata.loc != null || m.metadata.seat != null || m.metadata.monSlot != null || m.metadata.monLegend || m.metadata.monDagon)));
            if (pick && pick.hit) {
                const md = pick.pickedMesh.metadata;
                if (md.seat != null) this.h.onPlayer && this.h.onPlayer(md.seat);
                else if (md.monSlot != null) this.h.onMonster && this.h.onMonster('slot', md.monSlot);
                else if (md.monLegend) this.h.onMonster && this.h.onMonster('legend');
                else if (md.monDagon) this.h.onMonster && this.h.onMonster('dagon');
                else this.h.onClick && this.h.onClick(md.loc);
            }
        }
    }

    setMoveTargets(list, activeLoc) {
        for (const n of this.moveTargets) this.rings[n].setEnabled(false);
        this.moveTargets = new Set(list);
        for (const n of list) if (!this.searchTargets.has(n)) this.rings[n].setEnabled(true);
        if (!this.activeRing) {
            const r = this.activeRing = BABYLON.MeshBuilder.CreateTorus('active', { diameter: 0.72, thickness: 0.035, tessellation: 48 }, this.scene);
            const m = new BABYLON.StandardMaterial('am', this.scene);
            m.emissiveColor = new BABYLON.Color3(1, 0.78, 0.3); m.disableLighting = true; r.material = m; r.isPickable = false;
        }
        if (activeLoc == null) this.activeRing.setEnabled(false);
        else { this.activeRing.setEnabled(true); this.activeRing.position = this.ground(ringSpot(activeLoc).add(new BABYLON.Vector3(0, 0.13, 0))); }
    }

    /**
     * Фантомный путь заготовки хода: золотая линия по локациям маршрута и точка на каждой
     * остановке. Пустой список убирает путь. Чисто показ — правила здесь не считаются.
     */
    setPhantomPath(locs) {
        for (const node of this.phantom || []) node.dispose(false, true);
        this.phantom = [];
        const list = (Array.isArray(locs) ? locs : []).filter(n => Number.isFinite(Number(n)));
        if (!list.length) return;
        const spot = (n) => this.ground((PINS[n] != null ? ringSpot(n) : pinWorld(n)).add(new BABYLON.Vector3(0, 0.22, 0)));
        const points = list.map(spot);
        if (points.length > 1) {
            const line = BABYLON.MeshBuilder.CreateLines('phantomPath', { points }, this.scene);
            line.color = new BABYLON.Color3(1, 0.8, 0.32);
            line.alpha = 0.9;
            line.isPickable = false;
            this.phantom.push(line);
        }
        for (const point of points) {
            const dot = BABYLON.MeshBuilder.CreateDisc('phantomDot', { radius: 0.15, tessellation: 24 }, this.scene);
            const mat = new BABYLON.StandardMaterial('phantomDotMat', this.scene);
            mat.emissiveColor = new BABYLON.Color3(1, 0.82, 0.35);
            mat.diffuseColor = new BABYLON.Color3(0, 0, 0);
            mat.disableLighting = true;
            mat.alpha = 0.8;
            dot.material = mat;
            dot.position = point;
            dot.rotation.x = Math.PI / 2;      // диск лежит на доске
            dot.isPickable = false;
            this.phantom.push(dot);
        }
    }

    /** Non-moving navigation hints for the currently selected location action. */
    setSearchTargets(list) {
        for (const n of this.searchTargets) if (this.searchRings && this.searchRings[n]) this.searchRings[n].setEnabled(false);
        this.searchTargets = new Set(list);
        for (const n of this.moveTargets) if (this.rings[n]) this.rings[n].setEnabled(!this.searchTargets.has(n));
        this.searchRings ||= {};
        for (const n of this.searchTargets) {
            if (!this.searchRings[n]) {
                const r = BABYLON.MeshBuilder.CreateTorus('search' + n, { diameter: 0.78, thickness: 0.055, tessellation: 40 }, this.scene);
                const m = new BABYLON.StandardMaterial('searchm' + n, this.scene);
                m.emissiveColor = BABYLON.Color3.FromHexString('#54d9ee'); m.diffuseColor = new BABYLON.Color3(0, 0, 0); m.disableLighting = true; m.alpha = 0.95;
                r.material = m; r.isPickable = false; r.position = this.ground(ringSpot(n).add(new BABYLON.Vector3(0, 0.13, 0)));
                this.searchRings[n] = r;
            }
            this.searchRings[n].setEnabled(true);
        }
    }

    /** Fight positions flank the city pin so miniatures face one another across the map. */
    // Every miniature looks at −Z of the board at rotation 0, so at −π/2 it looks east, at π/2 west.
    /** A short smooth turn to the angle, the shorter way round. */
    turn(node, angle) {
        if (node.turnTo != null && Math.abs(node.turnTo - angle) < 0.001) return;
        node.turnTo = angle;
        if (node.turnObs) this.scene.onBeforeRenderObservable.remove(node.turnObs);
        const from = node.rotation.y;
        const d = Math.atan2(Math.sin(angle - from), Math.cos(angle - from));
        let t = 0;
        node.turnObs = this.scene.onBeforeRenderObservable.add(() => {
            t = Math.min(1, t + this.engine.getDeltaTime() / 350);
            node.rotation.y = from + d * t;
            if (t < 1 && !node.isDisposed()) return;
            this.scene.onBeforeRenderObservable.remove(node.turnObs); node.turnObs = null;
            this.invalidateShadows();
        });
    }
    combatSpot(loc, side) {
        return this.ground(pinWorld(loc).add(new BABYLON.Vector3(side * 0.78, 0, 0.28)));
    }
    /** A regular or legendary monster's figure spot. The monster stands beyond the city-name plaque;
     *  if a witcher of the same location is in the way, the figure moves outward (away from the city)
     *  until the two miniatures no longer overlap. */
    monsterSpot(loc, size, offset = null) {
        let p = figureSpot(loc, size);
        if (offset) p = p.add(offset);
        const dir = BANNER_RIGHT.has(+loc) ? 1 : -1;
        for (let i = 0; i < 12 && this.witcherClash(p, loc); i++) p = p.add(new BABYLON.Vector3(dir * 0.25, 0, 0));
        return this.ground(p);
    }
    witcherClash(p, loc) {
        return Object.values(this.witchers || {}).some(w => w && !w.loading && w.root && w.loc === loc
            && Math.hypot(w.root.position.x - p.x, w.root.position.z - p.z) < 0.95);
    }
    /** Spots around a location: witchers on a small arc west of the city, the monster beyond its plaque. */
    spot(loc, idx, count) {
        // Beside the city, not inside its model: the figure stands clear of the city's buildings.
        const base = cityHitWorld(loc).add(new BABYLON.Vector3(-0.65, 0, -0.05));
        if (count <= 1) return this.ground(base);
        const a = (idx - (count - 1) / 2) * 0.55;
        return this.ground(base.add(new BABYLON.Vector3(a, 0, Math.abs(a) * -0.25)));
    }

    async makeModel(key, color, height, name) {
        const data = await fetchMesh(key);
        const root = new BABYLON.TransformNode(name, this.scene);
        // Wide monsters (dogs, griffins) are fitted by their largest dimension, not height.
        const scale = data ? height / Math.max(1, data.w || 1, data.d || 1) : height;
        let model = null;
        if (data) {
            model = buildMesh(this.scene, data, name + 'm');
            model.parent = root; model.position.y = 0.006;
            model.scaling.setAll(scale);
            model.isPickable = false;
            model.material = modelMaterial(this.scene, name + 'mm', color, data);
            this.addShadowCaster(model);
            model.receiveShadows = true;
        }
        return { root, model };
    }

    async syncWitchers(all, fight = null) {
        // «Чародеи»: a mage has no location until it picks its start (setup).
        const players = all.filter(p => p.loc != null);
        const byLoc = {};
        for (const p of players) (byLoc[p.loc] = byLoc[p.loc] || []).push(p.seat);
        for (const p of players) {
            let w = this.witchers[p.seat];
            if (!w) {
                w = this.witchers[p.seat] = { loading: true, loc: p.loc };
                const school = SCHOOLS[p.school];
                const made = await this.makeModel('w-' + p.school, school.color, 0.72, 'w' + p.seat);
                Object.assign(w, made, { loading: false });
                if (w.model) { w.model.isPickable = true; w.model.metadata = { seat: p.seat }; }
                w.root.position = this.spot(p.loc, byLoc[p.loc].indexOf(p.seat), byLoc[p.loc].length);
            }
        }
        for (const p of players) {
            const w = this.witchers[p.seat];
            if (!w || w.loading) continue;
            let target = this.spot(p.loc, byLoc[p.loc].indexOf(p.seat), byLoc[p.loc].length);
            let side = null;
            if (fight && fight.kind === 'duel' && (p.seat === fight.att || p.seat === fight.def)) side = p.seat === fight.att ? -1 : 1;
            else if (fight && fight.kind === 'monster' && p.seat === fight.seat) side = -1;
            const loc = fight && fight.kind === 'monster' && fight.legend ? fight.loc : p.loc;
            if (side != null && loc != null) target = this.combatSpot(loc, side);
            // The two fighters stand on both sides of the pin and look at each other; Dagon fights from his own place.
            if (side == null) this.turn(w.root, 0);
            else {
                const foe = fight.mon === 'DAGON' && this.sk?.mini?.root ? this.sk.mini.root.position : this.combatSpot(loc, -side);
                this.turn(w.root, Math.atan2(target.x - foe.x, target.z - foe.z));
            }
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
            if (k >= 1) { node.position = to.clone(); this.invalidateShadows(); this.scene.onBeforeRenderObservable.remove(obs); }
        });
    }
    slide(node, to) {
        const from = node.position.clone(); let t = 0;
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 300;
            node.position = BABYLON.Vector3.Lerp(from, to, Math.min(1, t));
            if (t >= 1) { this.invalidateShadows(); this.scene.onBeforeRenderObservable.remove(obs); }
        });
    }

    async syncMonsters(slots, fight = null) {
        // Locations that hold a regular monster: a legendary monster that comes there stands north of it.
        this.monLocs = new Set(slots.filter(s => s.mon && s.token != null).map(s => s.token));
        // A tutorial practice slot is removed after its battle: its figure goes too.
        // this.monsters is a plain object (slot -> entry), so its "length" is the key count,
        // not an array length — Math.max with undefined would be NaN and skip every figure.
        for (let i = 0; i < Math.max(slots.length, Object.keys(this.monsters).length); i++) {
            const s = slots[i] || { mon: null };
            const cur = this.monsters[i];
            const loc = s.mon ? s.token : null;
            if (cur && (cur.mon !== s.mon || cur.loc !== loc)) {
                if (cur.root) this.vanish(cur.root);
                delete this.monsters[i];
            }
            if (s.mon && loc != null && !this.monsters[i]) {
                const m = this.monsters[i] = { mon: s.mon, loc, loading: true };
                const made = await this.makeModel(s.mon, '#8a7a6a', [0, 0.48, 0.65, 0.82][MONSTER[s.mon].level] || 0.65, 'm' + i);
                if (this.monsters[i] !== m) { disposeOwned(made.root); continue; }
                Object.assign(m, made, { loading: false, baseRot: Math.PI * 1.85 });
                if (made.model) { made.model.isPickable = true; made.model.metadata = { monSlot: i }; }
                const battling = fight && fight.kind === 'monster' && !fight.legend && fight.slot === i;
                made.root.position = battling ? this.combatSpot(loc, 1) : this.monsterSpot(loc, MONSTER[s.mon].level);
                made.root.rotation.y = battling ? Math.PI / 2 : m.baseRot;
                this.appear(made.root);
            }
            const current = this.monsters[i];
            if (current && !current.loading && current.root) {
                const battling = fight && fight.kind === 'monster' && !fight.legend && fight.slot === i;
                const target = battling ? this.combatSpot(loc, 1) : this.monsterSpot(loc, MONSTER[s.mon].level);
                this.turn(current.root, battling ? Math.PI / 2 : current.baseRot);
                if (BABYLON.Vector3.Distance(current.root.position, target) > 0.02) this.slide(current.root, target);
            }
        }
    }
    /** «Легендарная охота»: the legendary monster's figure (larger, a golden base); slides when it moves. */
    async syncLegend(L, fight = null) {
        const cur = this.legend;
        if (!L) { if (cur && cur.root) this.vanish(cur.root); this.legend = null; return; }
        const battling = !!(fight && fight.kind === 'monster' && fight.legend);
        // A regular monster standing in the same location: the legendary one stands north of it, not on it.
        const sharing = !battling && !!this.monLocs && this.monLocs.has(L.loc);
        const at = () => battling ? this.combatSpot(L.loc, 1)
            : this.monsterSpot(L.loc, 4, new BABYLON.Vector3(0, 0, sharing ? NORTH_STEP : 0));
        if (cur && cur.mon === L.mon) {
            if (cur.root) {
                const target = at();
                this.turn(cur.root, battling ? Math.PI / 2 : Math.PI * 1.85);
                if (BABYLON.Vector3.Distance(cur.root.position, target) > 0.02) this.slide(cur.root, target);
            }
            cur.loc = L.loc;
            return;
        }
        if (cur && cur.loading) return;
        const m = this.legend = { mon: L.mon, loc: L.loc, loading: true };
        const made = await this.makeModel(L.mon, '#8a6a3a', 1.25, 'legend');
        if (this.legend !== m) { disposeOwned(made.root); return; }
        Object.assign(m, made, { loading: false, baseRot: Math.PI * 1.85 });
        if (made.model) { made.model.isPickable = true; made.model.metadata = { monLegend: true }; }
        made.root.position = at();
        made.root.rotation.y = battling ? Math.PI / 2 : Math.PI * 1.85;
        this.appear(made.root);
    }
    appear(node) {
        let t = 0; node.scaling.setAll(0.01);
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 500;
            const k = Math.min(1, t); const e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
            node.scaling.setAll(Math.max(0.01, e));
            if (k >= 1) { node.scaling.setAll(1); this.invalidateShadows(); this.scene.onBeforeRenderObservable.remove(obs); }
        });
    }
    vanish(node) {
        let t = 0;
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            t += this.engine.getDeltaTime() / 400;
            node.scaling.setAll(Math.max(0.01, 1 - t)); node.position.y = t * 0.6;
            if (t >= 1) { this.invalidateShadows(); this.scene.onBeforeRenderObservable.remove(obs); disposeOwned(node); }
        });
    }

    /** «Скеллиге»: ships, Dagon on his track or in his location, the event islands. */
    async syncSkellige(sk, fight = null) {
        const st = this.sk || (this.sk = { ships: [], tiles: {}, mini: null, marker: null });
        const islands = (sk && sk.islands) || [];
        for (const n of [30, 31, 32, 33, 34, 35]) if (this.pins[n]) this.pins[n].isPickable = !!sk && (n === 30 || islands.includes(n));
        st.active = !!sk;
        if (!sk) {
            if (st.mini?.root) st.mini.root.setEnabled(false);
            for (const ship of st.ships) ship.node.setEnabled(false);
            for (const tile of Object.values(st.tiles)) tile.setEnabled(false);
            return;
        }
        if (st.mini?.root) st.mini.root.setEnabled(true);
        for (const ship of st.ships) ship.node.setEnabled(true);
        for (const tile of Object.values(st.tiles)) tile.setEnabled(true);
        st.desiredTrack = sk.track;
        // Ships: a little longship next to the badge; slides from port to island.
        while (st.ships.length > sk.ships.length) { disposeOwned(st.ships.pop().node); this.invalidateShadows(); }
        for (const [n, tile] of Object.entries(st.tiles)) if (!islands.includes(Number(n))) { disposeOwned(tile); delete st.tiles[n]; }
        while (st.ships.length < sk.ships.length) st.ships.push({ node: this.makeShip('ship' + st.ships.length), loc: null });
        const at = (loc) => {
            const [dx, dy] = shipOffset(loc), scale = MAP_W / 4096;
            return this.ground(pinWorld(loc).add(new BABYLON.Vector3(dx * scale, 0, -dy * scale)));
        };
        const left = sk.ships.slice(), free = [];
        for (const s of st.ships) { const i = left.indexOf(s.loc); if (i >= 0) left.splice(i, 1); else free.push(s); }
        for (const s of free) s.loc = left.shift();
        // Several ships can visit Dagon at once. Give each one its own water-side berth.
        const berths = new Map();
        for (const s of st.ships) {
            const index = berths.get(s.loc) || 0;
            berths.set(s.loc, index + 1);
            const to = at(s.loc).add(new BABYLON.Vector3(0, 0, -index * 0.75));
            // A ship floats on the sea: never below the sea surface (the relief is lower at river
            // beds and beyond the painted regions, where a ship would otherwise sink into the water).
            to.y = Math.max(this.relief ? this.relief.heightAt(to.x, to.z) : 0, SEA_SURFACE_Y);
            if (!s.placed) { s.node.position = to; s.placed = true; }
            else if (BABYLON.Vector3.Distance(s.node.position, to) > 0.01) this.slide(s.node, to);
        }
        // The event islands: a parchment tile with the island's name.
        for (const n of islands) if (!st.tiles[n]) { st.tiles[n] = this.makeIslandToken(n); this.appear(st.tiles[n]); }
        // Dagon advances along the four track spaces, then stands on the printed location.
        const fightingDagon = !!(fight && fight.kind === 'monster' && fight.mon === 'DAGON');
        const target = track => this.ground(dagonSpot(track));
        const hero = fightingDagon ? this.combatSpot(fight.loc, -1) : null;
        const dagonAngle = (at) => hero ? Math.atan2(at.x - hero.x, at.z - hero.z) : Math.PI * 1.85;
        if (!st.mini) {
            const m = st.mini = { mon: 'DAGON', loading: true, track: sk.track };
            const made = await this.makeModel('DAGON', '#3a6a6a', 1.2, 'skmini');
            if (st.mini !== m) { disposeOwned(made.root); return; }
            Object.assign(m, made, { loading: false });
            if (made.model) { made.model.isPickable = true; made.model.metadata = { monDagon: true }; }
            made.root.position = target(st.desiredTrack);
            made.root.rotation.y = dagonAngle(made.root.position);
            made.root.setEnabled(st.active);
            m.track = st.desiredTrack;
            this.appear(made.root);
        } else if (st.mini.root) {
            this.turn(st.mini.root, dagonAngle(st.mini.root.position));
            const to = target(sk.track);
            if (BABYLON.Vector3.Distance(st.mini.root.position, to) > 0.02) this.slide(st.mini.root, to);
            st.mini.track = sk.track;
        }

    }
    makeShip(name) {
        const root = new BABYLON.TransformNode(name, this.scene);
        root.rotation.y = -0.3;
        fetchMesh('SHIP').then(data => {
            if (!data || root.isDisposed()) return;
            const model = buildMesh(this.scene, data, name + 'model');
            model.parent = root; model.position.y = 0.006;
            model.scaling.setAll(0.65 / Math.max(1, data.w || 1, data.d || 1));
            model.material = modelMaterial(this.scene, name + 'material', '#805b38', data);
            model.isPickable = false;
            this.addShadowCaster(model);
        });
        return root;
    }
    /** «Скеллиге»: an event island as a big printed chip on its own pin — a thick cardboard disc
     *  with the island illustration on its face and the name printed along the lower edge. It is the
     *  same kind of piece as the vulnerability and quest chips (a token, not a flat square picture). */
    makeIslandToken(n) {
        const diameter = 1.06, height = 0.11, S = 512;
        // Use the actual island illustration from its Skellige event card. The first card's
        // printed name is mistranslated, so the label comes from the corrected location data.
        const tex = new BABYLON.DynamicTexture('isle' + n, { width: S, height: S }, this.scene, true);
        const g = tex.getContext();
        const clip = () => { g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); g.clip(); };
        const image = new Image();
        image.onload = () => {
            // The illustration fills the disc (cover crop) instead of being squeezed into a square.
            const scale = Math.max(S / image.width, S / image.height), w = image.width * scale, h = image.height * scale;
            g.save(); clip(); g.drawImage(image, (S - w) / 2, (S - h) / 2, w, h); g.restore();
            // A dark band under the name so the print stays readable over the picture.
            const band = g.createLinearGradient(0, S * 0.6, 0, S);
            band.addColorStop(0, 'rgba(14,11,8,0)'); band.addColorStop(1, 'rgba(14,11,8,0.94)');
            g.save(); clip(); g.fillStyle = band; g.fillRect(0, S * 0.6, S, S * 0.4); g.restore();
            g.fillStyle = '#f2e4c0'; g.font = `bold ${Math.round(S * 0.072)}px serif`; g.textAlign = 'center';
            g.fillText(LOC_NAMES[n] || '', S / 2, S * 0.905, S * 0.82);
            tex.update();
        };
        image.src = stamped(`assets/islands/${n}.jpg`);
        tex.update();
        tex.hasAlpha = true;
        const body = BABYLON.MeshBuilder.CreateCylinder('isle' + n, { diameter, height, tessellation: 64 }, this.scene);
        const m = new BABYLON.StandardMaterial('islem' + n, this.scene);
        // A steel rim: the piece is framed in metal, not in the shop's gold cardboard (the gold read
        // as a yellow ring painted around the island picture). A tight highlight makes it read as metal.
        m.diffuseColor = BABYLON.Color3.FromHexString(ISLE_CHIP_EDGE);
        m.emissiveColor = BABYLON.Color3.FromHexString(ISLE_CHIP_EDGE).scale(0.16);
        m.specularColor = new BABYLON.Color3(0.9, 0.94, 1);
        m.specularPower = 72;
        body.material = m; body.isPickable = false; body.receiveShadows = false;
        const face = BABYLON.MeshBuilder.CreateGround('isle' + n + '-face', { width: diameter * 0.99, height: diameter * 0.99 }, this.scene);
        face.parent = body; face.position.y = height / 2 + 0.002; face.isPickable = false;
        const fm = new BABYLON.StandardMaterial('isle' + n + '-face-mat', this.scene);
        fm.diffuseTexture = tex; fm.diffuseTexture.hasAlpha = true; fm.useAlphaFromDiffuseTexture = true;
        fm.specularColor = BABYLON.Color3.Black(); fm.emissiveColor = new BABYLON.Color3(0.16, 0.15, 0.13);
        face.material = fm;
        body.metadata = { dy: height / 2 + 0.004 };
        // Centred on its own pin, so the tokens and ships of the island sit around it.
        const base = this.ground(pinWorld(n));
        body.position = new BABYLON.Vector3(base.x, base.y + body.metadata.dy, base.z);
        this.addShadowCaster(body);
        this.makeJokerChip(body);   // a joker location: its terrain sign stands beside the island
        return body;
    }

    /**
     * «Скеллиге»: an event island is a joker location — a card of any terrain sails there — so the
     * island chip is not left without a terrain sign. The printed joker symbol of the island card
     * (a wave, a fir and mountains in one round sign) becomes a chip of its own standing beside the
     * island, the way the printed terrain discs of the continent sit under their chips.
     */
    makeJokerChip(island) {
        const diameter = 0.45, height = 0.08;
        const chip = BABYLON.MeshBuilder.CreateCylinder(island.name + '-joker', { diameter, height, tessellation: 40 }, this.scene);
        chip.parent = island;
        chip.isPickable = false; chip.receiveShadows = false;
        const m = new BABYLON.StandardMaterial(island.name + '-jokerm', this.scene);
        m.diffuseColor = BABYLON.Color3.FromHexString(ISLE_CHIP_EDGE);
        m.emissiveColor = BABYLON.Color3.FromHexString(ISLE_CHIP_EDGE).scale(0.16);
        m.specularColor = new BABYLON.Color3(0.9, 0.94, 1);
        m.specularPower = 72;
        chip.material = m;
        this.tokenFace(chip, 'joker', diameter, height);
        // On the board, below and to the right of the island chip (east and south on the table):
        // clear of the printed name band, and the green highlight ring is drawn over this chip.
        chip.position = new BABYLON.Vector3(JOKER_OFFSET[0], -(island.metadata.dy) + height / 2 + 0.002, JOKER_OFFSET[1]);
        this.addShadowCaster(chip);
        return chip;
    }

    // A picture on the top face; the coloured cardboard edge remains visible.
    tokenFace(parent, key, diameter, height) {
        const face = BABYLON.MeshBuilder.CreateGround(parent.name + '-face', { width: diameter * 0.94, height: diameter * 0.94 }, this.scene);
        face.parent = parent; face.position.y = height / 2 + 0.002; face.isPickable = false;
        const mat = new BABYLON.StandardMaterial(parent.name + '-face-mat', this.scene);
        mat.diffuseTexture = new BABYLON.Texture(stamped('assets/tokens/' + key + '.png'), this.scene);
        mat.diffuseTexture.hasAlpha = true; mat.useAlphaFromDiffuseTexture = true;
        mat.specularColor = BABYLON.Color3.Black();
        face.material = mat;
    }

    /** Board markers: quest and hunt tokens, vulnerability chips, closed taverns and ruins. */
    syncMarkers(list) {
        const keep = new Set(), stacks = new Map(), questStacks = new Map();
        for (const mk of list) {
            const key = mk.key; keep.add(key);
            // Every marker is a printed chip: a thick cardboard disc with the round artwork on its
            // face — a physical 3D piece on the board, not a flat sticker.
            let c = this.markers[key];
            const ciriCell = mk.ciriSpec ? specDecal(mk.loc, 'ciri') : null;
            if (!c && mk.ciriSpec && ciriCell) {
                c = BABYLON.MeshBuilder.CreateGround('mk' + key, { width: ciriCell.size / 256, height: ciriCell.size / 256 }, this.scene);
                const fm = new BABYLON.StandardMaterial('mkfm' + key, this.scene);
                fm.diffuseTexture = new BABYLON.Texture(stamped('assets/tokens/ciri-elderblood.png'), this.scene);
                fm.diffuseTexture.hasAlpha = true; fm.useAlphaFromDiffuseTexture = true;
                fm.specularColor = BABYLON.Color3.Black();
                c.material = fm; c.isPickable = false; c.receiveShadows = true;
                this.markers[key] = c;
            }
            if (!c && mk.mageHome) {
                // The mage's token is a volumetric disc standing on the printed medallion, as
                // before the flat-decal era: a thick body with the mage's own face on top,
                // centred on the medallion. (The ability sign below stays a flat decal.)
                const diameter = 0.48, height = 0.09;
                c = BABYLON.MeshBuilder.CreateCylinder('mk' + key, { diameter, height, tessellation: 32 }, this.scene);
                // Quest and hunt chips are the printed cardboard pieces (only their owner sees them),
                // so their edge is the same dark leather board colour instead of the school colour a
                // square sticker used to sit on. Vulnerability chips keep their printed dark red.
                const edge = mk.quest || mk.hunt ? CHIP_EDGE : mk.color;
                const m = new BABYLON.StandardMaterial('mkm' + key, this.scene);
                m.diffuseColor = BABYLON.Color3.FromHexString(edge); m.emissiveColor = BABYLON.Color3.FromHexString(edge).scale(0.25);
                c.material = m; c.isPickable = false;
                const token = markerArtwork(mk);
                if (token) this.tokenFace(c, token, diameter, height);
                this.addShadowCaster(c);
                this.markers[key] = c;
                // The mage's ability replaces the fourth symbol of the school's printed skill
                // plate: a flat decal sized to the cell so its ink never covers the slashes.
                const spec = specDecal(mk.loc, mk.mage);
                if (spec) {
                    const sm = BABYLON.MeshBuilder.CreateGround('mkspec' + key, { width: spec.size / 256, height: spec.size / 256 }, this.scene);
                    const sMat = new BABYLON.StandardMaterial('mkspecm' + key, this.scene);
                    sMat.diffuseTexture = new BABYLON.Texture(stamped('assets/tokens/spec-' + mk.mage + '.png'), this.scene);
                    sMat.diffuseTexture.hasAlpha = true; sMat.useAlphaFromDiffuseTexture = true;
                    sMat.specularColor = BABYLON.Color3.Black();
                    sm.material = sMat; sm.isPickable = false; sm.receiveShadows = true;
                    sm.position = this.ground(imageWorld([spec.x, spec.y]).add(new BABYLON.Vector3(0, 0.012, 0)));
                    (this.mageSpecs ||= {})[key] = sm;
                }
            }
            if (!c) {
                // Marker frames stay smaller than the city discs they sit next to. A vulnerability
                // token is the exception: it covers the printed terrain disc of its location and is
                // the same size (its face is 0.45 units — the disc on the 16-unit map). A quest token
                // is the same printed chip: one thick cardboard disc with the artwork on its face,
                // not a square sticker on a cylinder of another colour (the user's complaint).
                const diameter = mk.ruin ? 0.32 : mk.tavern ? 0.30 : mk.vuln || mk.quest ? 0.48 : 0.38;
                const height = mk.ruin ? 0.09 : mk.vuln || mk.quest ? 0.08 : 0.09;
                c = BABYLON.MeshBuilder.CreateCylinder('mk' + key, { diameter, height, tessellation: 32 }, this.scene);
                // Quest and hunt chips are the printed cardboard pieces (only their owner sees them),
                // so their edge is the same dark leather board colour instead of the school colour a
                // square sticker used to sit on. Vulnerability chips keep their printed dark red.
                const edge = mk.quest || mk.hunt ? CHIP_EDGE : mk.color;
                const m = new BABYLON.StandardMaterial('mkm' + key, this.scene);
                m.diffuseColor = BABYLON.Color3.FromHexString(edge); m.emissiveColor = BABYLON.Color3.FromHexString(edge).scale(0.25);
                c.material = m; c.isPickable = false;
                const token = markerArtwork(mk);
                if (token) this.tokenFace(c, token, diameter, height);
                this.addShadowCaster(c);
                this.markers[key] = c;
            }
            // Hunt and vulnerability markers share the printed terrain disc. Stack them vertically
            // rather than shifting later tokens away from the symbol or covering the action plate.
            const onBadge = !mk.ruin && !mk.quest && !mk.tavern && !mk.mageHome && !mk.ciriSpec;
            const stackKey = `${mk.loc}:badge`;
            const stack = onBadge ? (stacks.get(stackKey) || 0) : 0;
            if (onBadge) stacks.set(stackKey, stack + (mk.vuln ? 0.08 : 0.09));
            // Quest chips stack on their city pin the way vulnerability chips stack on the terrain
            // badge: one on top of the other, a token thick — not floating apart in the air.
            const qStack = mk.quest ? (questStacks.get(mk.loc) || 0) : 0;
            if (mk.quest) questStacks.set(mk.loc, qStack + 1);
            const dy = mk.ciriSpec ? 0.02 : mk.mageHome ? 0.045 : mk.ruin ? 0.045 : mk.vuln ? 0.04 + stack : onBadge ? 0.03 + stack : 0.03 + qStack * 0.082;
            c.metadata = { dy };
            let pos;
            if (mk.mageHome && SCHOOL_CREST[mk.loc]) pos = imageWorld(SCHOOL_CREST[mk.loc]);
            else if (ciriCell) pos = imageWorld([ciriCell.x, ciriCell.y]);
            else if ((onBadge || mk.tavern) && PINS[mk.loc]) {
                const [x, y] = pxImage(PINS[mk.loc]), [dx, dyPx] = markerOffset(mk.loc, !!mk.tavern);
                // Hunt tokens sit well aside from the printed terrain disc (and the city) so the
                // type stays visible and the miniature is not covered.
                const [hx, hy] = mk.hunt ? [128, 96] : [0, 0];
                pos = imageWorld([x + dx + hx, y + dyPx + hy]);
            } else if (mk.ruin && PINS[mk.loc]) {
                // Ruin (destruction) tokens stand on the ruined-tavern spot: the crossed-swords
                // shield offset, clear of the city itself.
                const [x, y] = pxImage(PINS[mk.loc]), [dx, dyPx] = markerOffset(mk.loc, true);
                pos = imageWorld([x + dx, y + dyPx]);
            } else pos = pinWorld(mk.loc).add(mk.quest ? new BABYLON.Vector3(-0.42, 0, -0.05) : BABYLON.Vector3.Zero());
            const target = this.ground(pos.add(new BABYLON.Vector3(0, dy, 0)));
            if (!c.position.equalsWithEpsilon(target)) this.invalidateShadows();
            c.position = target;
            if (mk.mageHome && this.mageSpecs && this.mageSpecs[key]) {
                const sp = specDecal(mk.loc, mk.mage);
                if (sp) this.mageSpecs[key].position = this.ground(imageWorld([sp.x, sp.y]).add(new BABYLON.Vector3(0, 0.012, 0)));
            }
        }
        for (const k of Object.keys(this.markers)) if (!keep.has(k)) {
            disposeOwned(this.markers[k]); delete this.markers[k];
            if (this.mageSpecs && this.mageSpecs[k]) { disposeOwned(this.mageSpecs[k]); delete this.mageSpecs[k]; }
            this.invalidateShadows();
        }
    }

    /** WASD (any keyboard layout: physical keys) pans the camera over the table, RTS style. */
    initKeyPan() {
        const held = new Set();
        const PAN = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
        const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
        window.addEventListener('keydown', (e) => { if (PAN[e.code] && !typing(e) && !e.ctrlKey && !e.metaKey && !e.altKey) held.add(e.code); });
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
        if (loc == null) this.flyTo(this.camHome.target.clone(), this.camHome.radius, this.camHome.alpha, this.camHome.beta);
        else this.flyTo(this.ground(pinWorld(loc).add(new BABYLON.Vector3(0, 0, 0.3))), radius, this.cam.alpha, Math.min(this.cam.beta, 0.95));
    }

    /** Camera asked for by the monster panel / board city-name click: the centre of the city
     *  itself (the printed number pin can sit far from the buildings, in the map corner). */
    focusCity(loc, radius = 7.5) {
        if (loc == null) return this.focus(loc, radius);
        this.flyTo(this.ground(cityHitWorld(loc)), radius, this.cam.alpha, Math.min(this.cam.beta, 0.95));
    }

    focusDagonTrack(track, radius = 7.5) {
        this.flyTo(this.ground(dagonSpot(track)), radius, this.cam.alpha, Math.min(this.cam.beta, 0.95));
    }

    flyTo(target, radius, alpha, beta) {
        // Own tween: assigning cam.target would recompute alpha/beta/radius from the position.
        const cam = this.cam;
        const to = { target, radius, alpha, beta };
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
        this.engine = new BABYLON.Engine(canvas, true, { antialias: true, powerPreference: 'high-performance' });
        logGraphicsAdapter(this.engine, 'lobby preview');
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
        if (this.node) disposeOwned(this.node);
        const root = new BABYLON.TransformNode('pv', this.scene);
        if (data) {
            const m = buildMesh(this.scene, data, 'pvm');
            m.parent = root;
            m.material = modelMaterial(this.scene, 'pvmat', SCHOOLS[school].color, data);
            this.pm = m;
        }
        this.node = root;
    }
}
