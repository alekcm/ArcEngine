// The headless viewer of the witcher board: builds the real scene (Board -> Relief) on a Babylon
// NullEngine and rasterizes it in JS, because there is no browser here. It is a development tool
// only — the game never loads it.
//
//   node witcher/tools/headless/prep.mjs && node witcher/tools/headless/build.mjs [view]
//
// Views: home, top, low, mid, sea, zoom. Images land in witcher/tools/headless/.gen/out/.
// Env: EMPTY=1 (no miniatures or tokens), SHADOW=0.4, HIDE=name,… / SOLO=name,… (mesh prefixes),
//      PROBE=1, DUMP=1 (also paints the procedural surface, see relief.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BABYLON, render } from './render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const GEN = path.join(HERE, '.gen');
const OUT = path.join(GEN, 'out');
fs.mkdirSync(OUT, { recursive: true });

const W = Number(process.env.W || 1280), H = Number(process.env.H || 820);

// --- Babylon on a headless engine --------------------------------------------------------------
class PreviewEngine extends BABYLON.NullEngine {
    constructor(canvas, aa, opts) { super({ renderWidth: W, renderHeight: H, textureSize: 2048 }); }
}
BABYLON.Engine = PreviewEngine;
{
    // A NullEngine reports no texture size, so Babylon's DynamicTexture would resize the painted
    // canvas to 512x512 and every surface judgement would be about the wrong texture.
    const orig = BABYLON.NullEngine.prototype.createDynamicTexture;
    PreviewEngine.prototype.createDynamicTexture = function (w, h, mips, sampling) {
        const t = orig.call(this, w, h, mips, sampling);
        t.width = w; t.height = h; t.baseWidth = w; t.baseHeight = h;
        return t;
    };
}

// --- OBJ -> JSON, as witcher/server.mjs does ---------------------------------------------------
{
    const { objToMesh } = await import(path.join(REPO, 'witcher/tools/obj.mjs'));
    const { MONSTERS, LEGENDS } = await import(path.join(REPO, 'witcher/shared/data/gen-data.mjs'));
    const { SCHOOLS } = await import(path.join(REPO, 'witcher/shared/data/rules-data.mjs'));
    const files = {};
    for (const [k, s] of Object.entries(SCHOOLS)) files['w-' + k] = path.join(REPO, s.model);
    for (const m of MONSTERS) files[m.id] = path.join(REPO, 'Witcher', 'Миниатюры монстров', m.model);
    for (const m of LEGENDS) files[m.id] = path.join(REPO, 'Witcher', 'Легендарные монстры', m.model);
    files.DAGON = path.join(REPO, 'Witcher', 'Миниатюры монстров', 'Дагон.obj');
    globalThis.fetch = async (url) => {
        const m = /^\/models\/([A-Za-z0-9-]+)\.json$/.exec(url);
        if (m && files[m[1]] && fs.existsSync(files[m[1]])) {
            const mesh = objToMesh(fs.readFileSync(files[m[1]], 'utf8'), { targetTris: 40000 });
            return { ok: true, json: async () => JSON.parse(JSON.stringify(mesh)) };
        }
        return { ok: false, json: async () => null };
    };
}

const canvas = {
    width: W, height: H, style: {}, clientWidth: W, clientHeight: H,
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: W, height: H, right: W, bottom: H }; },
    getContext() { return null; }, focus() {},
};

const { Board } = await import('./.gen/board.mjs');
const t0 = Date.now();
const board = new Board(canvas, {});
board.engine.stopRenderLoop();
const scene = board.scene;
console.log('board built in', Date.now() - t0, 'ms; meshes', scene.meshes.length, 'textures', scene.textures.length);

// A few pieces where the game would put them, so the render shows the actual scene.
if (!process.env.EMPTY) {
    await board.syncWitchers([
        { seat: 0, school: 'wolf', loc: 7 },
        { seat: 1, school: 'griffin', loc: 14 },
        { seat: 2, school: 'bear', loc: 2 },
        { seat: 3, school: 'viper', loc: 6 },
        { seat: 4, school: 'cat', loc: 17 },
    ]);
    const { MONSTER } = await import(path.join(REPO, 'witcher/shared/engine/util.mjs'));
    const mon = Object.keys(MONSTER);
    await board.syncMonsters([{ mon: mon[0], token: 10, terrain: 'forest' }, { mon: mon[1], token: 13, terrain: 'mountain' }]);
    board.setMoveTargets([6, 9, 10, 13], 7);
    board.setSearchTargets([11, 12]);
    board.syncMarkers([
        { key: 'q1', loc: 7, color: '#c8a24a', quest: true },
        { key: 'v1', loc: 7, color: '#a44a4a', vuln: true },
        { key: 'r1', loc: 14, color: '#6a8ac8', ruin: true },
    ]);
}

const cam = { alpha: board.cam.alpha, beta: board.cam.beta, radius: board.cam.radius, target: board.cam.target.clone() };
const views = [
    { name: 'home', cam },
    { name: 'top', cam: { alpha: -Math.PI / 2, beta: 0.10, radius: 15.5, target: new BABYLON.Vector3(0, 0, 0) } },
    { name: 'low', cam: { alpha: -1.62, beta: 1.16, radius: 13.0, target: new BABYLON.Vector3(0.2, 0.5, -0.2) } },
    { name: 'mid', cam: { alpha: -1.70, beta: 0.78, radius: 7.0, target: new BABYLON.Vector3(1.2, 0.15, -1.0) } },
    { name: 'sea', cam: { alpha: -1.9, beta: 0.92, radius: 5.0, target: new BABYLON.Vector3(-5.2, 0.05, 0.4) } },
    { name: 'zoom', cam: { alpha: -1.55, beta: 0.82, radius: 2.6, target: new BABYLON.Vector3(-1.35, 0.25, 2.5) } },
];

// The board artwork is a JPEG: decode it so the renderer can sample it.
const canvases = {};
for (const tex of scene.textures) {
    if (tex.getContext || !tex.name || !/\.jpg$/.test(tex.name)) continue;
    const file = path.join(REPO, 'witcher/client', tex.name);
    if (!fs.existsSync(file)) continue;
    const { default: decode } = await import('./vendor/jpeg.mjs');
    const im = decode(fs.readFileSync(file), { useTArray: true, maxMemoryUsageInMB: 512 });
    const cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    cv.getContext('2d').putImageData({ width: im.width, height: im.height, data: new Uint8ClampedArray(im.data.buffer) }, 0, 0);
    canvases[tex.name] = cv;
    console.log('decoded', tex.name, im.width + 'x' + im.height);
}

if (process.env.HIDE) for (const nm of process.env.HIDE.split(',')) for (const m of scene.meshes) if (m.name.startsWith(nm)) m.setEnabled(false);
if (process.env.SOLO) for (const nm of process.env.SOLO.split(',')) for (const m of scene.meshes) if (!m.name.startsWith(nm)) m.setEnabled(false);
scene._shadowDarkness = process.env.NOSHADOW ? 0 : Number(process.env.SHADOW ?? 0.45);

const only = process.argv[2];
for (const v of views) {
    if (only && v.name !== only) continue;
    const t = Date.now();
    fs.writeFileSync(path.join(OUT, v.name + '.png'), render(scene, { camera: v.cam, width: W, height: H, canvases }));
    console.log(v.name, Date.now() - t, 'ms');
}

if (process.env.DUMP && board.relief.paintSurface) {
    const { dumpCanvas } = await import('./dump2.mjs');
    dumpCanvas(board.relief.paintSurface(), path.join(OUT, 'paint.png'));
}
