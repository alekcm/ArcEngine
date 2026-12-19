// Headless renderer for the witcher board: runs the real Babylon scene graph (NullEngine)
// and rasterizes it in JS, so the 3D scene can be looked at without a browser.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installDom } from './dom.mjs';

const REPO = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const { doc, win, makeCanvas } = installDom();

// --- Babylon in this context ------------------------------------------------------------------
const src = fs.readFileSync(path.join(REPO, 'libs/babylon.js'), 'utf8');
globalThis.global = globalThis;
new Function('window', 'document', 'navigator', 'self', src)(win, doc, win.navigator, win);
const BABYLON = globalThis.BABYLON;
if (!BABYLON) throw new Error('babylon did not load');

// --- geometry collection ---------------------------------------------------------------------
const v3 = (x, y, z) => new BABYLON.Vector3(x, y, z);
function mat4(m) { return m.m ? m.m : m._m; }

function trianglesOf(mesh) {
    const pos = mesh.getVerticesData(BABYLON.VertexBuffer.PositionKind);
    if (!pos) return null;
    const nrm = mesh.getVerticesData(BABYLON.VertexBuffer.NormalKind);
    const uvs = mesh.getVerticesData(BABYLON.VertexBuffer.UVKind);
    const idx = mesh.getIndices();
    if (!idx) return null;
    return { pos, nrm, uvs, idx };
}

function multiply(a, b) {   // column-major 4x4, a*b
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
    }
    return o;
}

function collect(scene) {
    scene.updateTransformMatrix && scene.updateTransformMatrix();
    const out = [];
    for (const mesh of scene.meshes) {
        if (mesh.isEnabled && !mesh.isEnabled()) continue;
        if (mesh.isVisible === false) continue;
        if (!mesh.material) continue;
        const g = trianglesOf(mesh);
        if (!g) continue;
        mesh.computeWorldMatrix(true);
        const mats = [];
        if (mesh.thinInstanceCount > 0 && mesh.thinInstanceGetWorldMatrices) {
            for (const m of mesh.thinInstanceGetWorldMatrices()) mats.push(mat4(m));
        } else mats.push(mat4(mesh.getWorldMatrix()));
        for (const wm of mats) out.push({ mesh, g, wm, material: mesh.material });
    }
    return out;
}

// --- lights -----------------------------------------------------------------------------------
function lights(scene) {
    const hemi = [], dir = [];
    for (const l of scene.lights) {
        if (l.getClassName && l.getClassName() === 'HemisphericLight') hemi.push(l);
        else if (l.getClassName && l.getClassName() === 'DirectionalLight') dir.push(l);
    }
    return { hemi, dir };
}

// --- texture sampling -------------------------------------------------------------------------
function buildSampler(cv, pixels) {
    const W = cv.width, H = cv.height;
    const levels = [{ w: W, h: H, px: pixels }];
    while (levels.length < 12) {
        const prev = levels[levels.length - 1];
        if (prev.w <= 2 || prev.h <= 2) break;
        const w = Math.max(1, prev.w >> 1), h = Math.max(1, prev.h >> 1);
        const px = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const x0 = Math.min(prev.w - 1, x * 2), y0 = Math.min(prev.h - 1, y * 2);
            const x1 = Math.min(prev.w - 1, x0 + 1), y1 = Math.min(prev.h - 1, y0 + 1);
            const o = (y * w + x) * 4;
            for (let k = 0; k < 4; k++) {
                px[o + k] = (prev.px[(y0 * prev.w + x0) * 4 + k] + prev.px[(y0 * prev.w + x1) * 4 + k]
                    + prev.px[(y1 * prev.w + x0) * 4 + k] + prev.px[(y1 * prev.w + x1) * 4 + k]) / 4;
            }
        }
        levels.push({ w, h, px });
    }
    const sampler = (u, v, lod = 0, us = 1, vs = 1, uo = 0, vo = 0, wrap = false) => {
        let x = (u * us + uo), y = (v * vs + vo);
        if (wrap) { x = x - Math.floor(x); y = y - Math.floor(y); } else { x = Math.min(1, Math.max(0, x)); y = Math.min(1, Math.max(0, y)); }
        const li = Math.max(0, Math.min(levels.length - 1, Math.round(lod)));
        const L = levels[li];
        const fx = x * (L.w - 1), fy = (1 - y) * (L.h - 1);
        const x0 = Math.min(L.w - 1, Math.max(0, Math.floor(fx))), y0 = Math.min(L.h - 1, Math.max(0, Math.floor(fy)));
        const x1 = Math.min(L.w - 1, x0 + 1), y1 = Math.min(L.h - 1, y0 + 1);
        const tx = fx - x0, ty = fy - y0, px = L.px;
        const at = (xx, yy) => { const i = (yy * L.w + xx) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
        const a = at(x0, y0), b = at(x1, y0), c = at(x0, y1), dd = at(x1, y1);
        const out = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) out[k] = (a[k] * (1 - tx) + b[k] * tx) * (1 - ty) + (c[k] * (1 - tx) + dd[k] * tx) * ty;
        return [out[0] / 255, out[1] / 255, out[2] / 255, out[3] / 255];
    };
    sampler.width = W;   // the mip level of a texel knows how big its own texture is
    return sampler;
}

function texSampler(tex, canvasOverride) {
    if (canvasOverride) {
        const c2 = canvasOverride.getContext('2d');
        return buildSampler(c2.canvas, c2._pixels());
    }
    if (!tex || !tex.getContext) return null;
    const ctx = tex.getContext();
    if (!ctx || !ctx._pixels) return null;
    const wrap = tex.wrapU === BABYLON.Texture.WRAP_ADDRESSMODE || tex.wrapU === 1;
    const base = buildSampler(ctx.canvas, ctx._pixels());
    return (u, v, lod = 0) => base(u, v, lod, tex.uScale || 1, tex.vScale || 1, tex.uOffset || 0, tex.vOffset || 0, wrap);
}

// --- shadow map (a directional light's depth, as Babylon's ShadowGenerator would) -------------
function buildShadow(tris, sun, size = 1024) {
    if (!sun) return null;
    const d = sun.slice();      // direction of propagation
    // light space basis: forward = d, up = world up unless parallel
    const fw = d.slice();
    let up = Math.abs(fw[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
    let rt = [up[1] * fw[2] - up[2] * fw[1], up[2] * fw[0] - up[0] * fw[2], up[0] * fw[1] - up[1] * fw[0]];
    const rl = Math.hypot(...rt); rt = rt.map(v => v / rl);
    up = [fw[1] * rt[2] - fw[2] * rt[1], fw[2] * rt[0] - fw[0] * rt[2], fw[0] * rt[1] - fw[1] * rt[0]];
    const S = 11;    // half-extent of the board in light space
    const depth = new Float32Array(size * size).fill(Infinity);
    const toLight = (p) => [p[0] * rt[0] + p[1] * rt[1] + p[2] * rt[2], p[0] * up[0] + p[1] * up[1] + p[2] * up[2], -(p[0] * fw[0] + p[1] * fw[1] + p[2] * fw[2])];
    for (const t of tris) {
        const mt = t.material;
        // transparent decals and glows cast no shadow (in Babylon they are never shadow casters)
        if (mt && (mt.alphaMode === 1 || mt.opacityTexture || (mt.alpha != null && mt.alpha < 0.999))) continue;
        const m = t.material;
        if (m.alpha != null && m.alpha < 0.99) continue;
        const { pos, idx } = t.g, wm = t.wm;
        const xf = (a, i) => [wm[0] * a[i] + wm[4] * a[i + 1] + wm[8] * a[i + 2] + wm[12], wm[1] * a[i] + wm[5] * a[i + 1] + wm[9] * a[i + 2] + wm[13], wm[2] * a[i] + wm[6] * a[i + 1] + wm[10] * a[i + 2] + wm[14]];
        for (let k = 0; k + 2 < idx.length; k += 3) {
            const A = toLight(xf(pos, idx[k] * 3)), B = toLight(xf(pos, idx[k + 1] * 3)), C = toLight(xf(pos, idx[k + 2] * 3));
            const ax = (A[0] / S * 0.5 + 0.5) * size, ay = (0.5 - A[1] / S * 0.5) * size;
            const bx = (B[0] / S * 0.5 + 0.5) * size, by = (0.5 - B[1] / S * 0.5) * size;
            const cx = (C[0] / S * 0.5 + 0.5) * size, cy = (0.5 - C[1] / S * 0.5) * size;
            const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
            if (area >= 0) continue;
            const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)));
            const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)));
            const inv = 1 / area;
            for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
                const px = x + 0.5, py = y + 0.5;
                const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inv;
                const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inv;
                const w2 = 1 - w0 - w1;
                if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
                const z = w0 * A[2] + w1 * B[2] + w2 * C[2];
                const i = y * size + x;
                if (z < depth[i]) depth[i] = z;
            }
        }
    }
    let cnt = 0; for (const v of depth) if (v < Infinity) cnt++;
    return { depth, size, S, toLight, rt, up, fw };
}

// --- PNG --------------------------------------------------------------------------------------
function png(w, h, rgba) {
    const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) {
        raw[y * (w * 4 + 1)] = 0;
        rgba.copy ? rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4) : raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
    }
    const chunks = [];
    const chunk = (type, data) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const crcTable = png._t || (png._t = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })());
        let crc = -1;
        for (const b of td) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
        const cr = Buffer.alloc(4); cr.writeUInt32BE((crc ^ -1) >>> 0);
        return Buffer.concat([len, td, cr]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    chunks.push(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0)));
    return Buffer.concat(chunks);
}

// --- renderer ---------------------------------------------------------------------------------
export function render(scene, opts = {}) {
    const W = opts.width || 1600, H = opts.height || 1000;
    const cam = opts.camera;
    const target = cam.target, alpha = cam.alpha, beta = cam.beta, radius = cam.radius;
    const eye = [
        target.x + radius * Math.cos(alpha) * Math.sin(beta),
        target.y + radius * Math.cos(beta),
        target.z + radius * Math.sin(alpha) * Math.sin(beta),
    ];
    const fwd = [target.x - eye[0], target.y - eye[1], target.z - eye[2]];
    const flen = Math.hypot(...fwd); fwd[0] /= flen; fwd[1] /= flen; fwd[2] /= flen;
    // right = normalize(cross(up, fwd)) for a left-handed (Babylon) view
    const up = [0, 1, 0];
    let right = [up[1] * fwd[2] - up[2] * fwd[1], up[2] * fwd[0] - up[0] * fwd[2], up[0] * fwd[1] - up[1] * fwd[0]];
    const rl = Math.hypot(...right); right = right.map(v => v / rl);
    const cup = [fwd[1] * right[2] - fwd[2] * right[1], fwd[2] * right[0] - fwd[0] * right[2], fwd[0] * right[1] - fwd[1] * right[0]];
    const fov = opts.fov || 0.8, tan = Math.tan(fov / 2), aspect = W / H;
    const near = 0.05;
    const project = (p) => {
        const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
        const z = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2];
        const x = d[0] * right[0] + d[1] * right[1] + d[2] * right[2];
        const y = d[0] * cup[0] + d[1] * cup[1] + d[2] * cup[2];
        return [x / (z * tan * aspect), y / (z * tan), z];
    };

    const L = lights(scene);
    const hemiDirs = L.hemi.map(h => ({ dir: h.direction.asArray(), diffuse: [h.diffuse.r, h.diffuse.g, h.diffuse.b], ground: [h.groundColor.r, h.groundColor.g, h.groundColor.b], i: h.intensity }));
    const dirL = L.dir.map(l => { const d = [l.direction.x, l.direction.y, l.direction.z]; const n = Math.hypot(...d); return { dir: d.map(v => -v / n), c: [l.diffuse.r, l.diffuse.g, l.diffuse.b], i: l.intensity }; });

    const clear = scene.clearColor || new BABYLON.Color4(0.1, 0.1, 0.1, 1);
    const color = Buffer.alloc(W * H * 4), depth = new Float32Array(W * H).fill(Infinity);
    for (let i = 0; i < W * H; i++) {
        color[i * 4] = Math.round(clear.r * 255); color[i * 4 + 1] = Math.round(clear.g * 255);
        color[i * 4 + 2] = Math.round(clear.b * 255); color[i * 4 + 3] = 255;
    }

    const tris = collect(scene);
    const opaque = [], blend = [];
    for (const t of tris) {
        const m = t.material;
        const alpha = m.alpha != null ? m.alpha : 1;
        (alpha < 0.999 ? blend : opaque).push(t);
    }
    const drawList = [];
    for (const t of opaque) drawList.push(t);
    for (const t of blend) drawList.push(t);
    const sun0 = L.dir.length ? [L.dir[0].direction.x, L.dir[0].direction.y, L.dir[0].direction.z] : null;
    const SH = sun0 ? buildShadow(tris, sun0) : null;
    const shadowDark = scene._shadowDarkness != null ? scene._shadowDarkness : 0.55;

    const band = (v) => {   // toon: 4 bands, low 0.48
        const lo = 0.48, bands = 4;
        const tt = Math.min(1, Math.max(0, (v - lo) / Math.max(1e-4, 1 - lo)));
        const x = tt * (bands - 1), k = Math.round(x);
        return lo + Math.min(1, Math.max(0, k / (bands - 1))) * (1 - lo);
    };
    const toonOn = opts.toon !== false;

    for (const t of drawList) {
        const m = t.material;
        const dcolor = m.diffuseColor || new BABYLON.Color3(1, 1, 1);
        const ecolor = m.emissiveColor || new BABYLON.Color3(0, 0, 0);
        const base = [dcolor.r, dcolor.g, dcolor.b];
        const emis = [ecolor.r, ecolor.g, ecolor.b];
        const tex = m.diffuseTexture ? texSampler(m.diffuseTexture, (opts.canvases || {})[m.diffuseTexture.name]) : null;
        if (process.env.TEXDBG && m.diffuseTexture) {
            const dt = m.diffuseTexture;
            const c = dt.getContext && dt.getContext();
            const probes = tex ? [[0.05,0.5],[0.25,0.5],[0.5,0.5],[0.75,0.5],[0.95,0.5],[0.5,0.05],[0.5,0.95]] : [];
            console.log('TEX', dt.name, 'canvas', c && c.canvas && c.canvas.width + 'x' + c.canvas.height, 'uv', t.g.uvs ? Array.from(t.g.uvs.slice(0, 8)).map(v => +v.toFixed(2)).join(',') : 'none', 'lod', typeof tris_lod === 'number' ? tris_lod : '?',
                probes.map(([u, v]) => u.toFixed(2) + '/' + v.toFixed(2) + '=' + tex(u, v).slice(0, 3).map(x => Math.round(x * 255)).join('.')).join('  '));
        }
        const disableLighting = !!m.disableLighting;
        const mAlpha = m.alpha != null ? m.alpha : 1;
        const alphaFromTex = !!(m.opacityTexture && m.opacityTexture === m.diffuseTexture) || !!m.useAlphaFromDiffuseTexture;
        const additive = m.alphaMode === BABYLON.Engine.ALPHA_ADD;
        const opaTex = m.opacityTexture && m.opacityTexture !== m.diffuseTexture ? texSampler(m.opacityTexture, (opts.canvases || {})[m.opacityTexture.name]) : null;
        const { pos, nrm, uvs, idx } = t.g;
        const wm = t.wm;
        const xf = (arr, i) => [
            wm[0] * arr[i] + wm[4] * arr[i + 1] + wm[8] * arr[i + 2] + wm[12],
            wm[1] * arr[i] + wm[5] * arr[i + 1] + wm[9] * arr[i + 2] + wm[13],
            wm[2] * arr[i] + wm[6] * arr[i + 1] + wm[10] * arr[i + 2] + wm[14],
        ];
        for (let k = 0; k + 2 < idx.length; k += 3) {
            const ia = idx[k], ib = idx[k + 1], ic = idx[k + 2];
            const A = xf(pos, ia * 3), B = xf(pos, ib * 3), C = xf(pos, ic * 3);
            const PA = project(A), PB = project(B), PC = project(C);
            if (PA[2] < near || PB[2] < near || PC[2] < near) continue;
            const sx = (p) => (p[0] * 0.5 + 0.5) * W, sy = (p) => (1 - (p[1] * 0.5 + 0.5)) * H;
            let ax = sx(PA), ay = sy(PA), bx = sx(PB), by = sy(PB), cx = sx(PC), cy = sy(PC);
            // back-face culling (Babylon culls counter-clockwise-in-screen in LH)
            const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
            const backFace = area >= 0;   // Babylon draws it too when culling is off, and flips the normal
            if (m.backFaceCulling !== false && backFace) continue;
            const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
            const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
            if (minX > maxX || minY > maxY) continue;
            const inv = 1 / area;
            let tris_lod = 0;
            if (tex && uvs) {
                const ua = uvs[ia * 2], va = uvs[ia * 2 + 1], ub = uvs[ib * 2], vb = uvs[ib * 2 + 1], uc = uvs[ic * 2], vc = uvs[ic * 2 + 1];
                const d1 = Math.hypot(ub - ua, vb - va), d2 = Math.hypot(uc - ua, vc - va);
                const px1 = Math.hypot(bx - ax, by - ay), px2 = Math.hypot(cx - ax, cy - ay);
                const texelsPerPx = Math.max(d1 / Math.max(0.5, px1), d2 / Math.max(0.5, px2));
                const tsize = tex.width || (window.__texW || 2400);
                tris_lod = Math.log2(Math.max(1e-6, texelsPerPx * tsize));
            }
            // world normal for lighting: from per-vertex normals
            const NA = nrm ? xf(nrm, ia * 3) : [0, 1, 0], NB = nrm ? xf(nrm, ib * 3) : [0, 1, 0], NC = nrm ? xf(nrm, ic * 3) : [0, 1, 0];
            const nl = (n) => { const l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
            let pxAlpha = mAlpha;
            for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
                const px = x + 0.5, py = y + 0.5;
                const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inv;
                const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inv;
                const w2 = 1 - w0 - w1;
                if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
                const z = w0 * PA[2] + w1 * PB[2] + w2 * PC[2];
                const pi = y * W + x;
                if (z >= depth[pi]) continue;
                depth[pi] = z;
                let n = nl([w0 * NA[0] + w1 * NB[0] + w2 * NC[0], w0 * NA[1] + w1 * NB[1] + w2 * NC[1], w0 * NA[2] + w1 * NB[2] + w2 * NC[2]]);
                if (m.backFaceCulling === false) {
                    const WP = [w0 * A[0] + w1 * B[0] + w2 * C[0], w0 * A[1] + w1 * B[1] + w2 * C[1], w0 * A[2] + w1 * B[2] + w2 * C[2]];
                    if (n[0] * (eye[0] - WP[0]) + n[1] * (eye[1] - WP[1]) + n[2] * (eye[2] - WP[2]) < 0) n = [-n[0], -n[1], -n[2]];
                }
                let b = base.slice();
                if (tex && uvs) {
                    const u = w0 * uvs[ia * 2] + w1 * uvs[ib * 2] + w2 * uvs[ic * 2];
                    const v = w0 * uvs[ia * 2 + 1] + w1 * uvs[ib * 2 + 1] + w2 * uvs[ic * 2 + 1];
                    const s = tex(u, v, tris_lod); b = [b[0] * s[0], b[1] * s[1], b[2] * s[2]];
                    if (alphaFromTex) pxAlpha = s[3] * mAlpha;
                    else if (opaTex) pxAlpha = opaTex(u, v, tris_lod)[3] * mAlpha;
                }
                let lit;
                if (disableLighting) lit = [b[0] + emis[0], b[1] + emis[1], b[2] + emis[2]];
                else {
                    let hsum = [0, 0, 0], dsum = 0;
                    for (const h of hemiDirs) {
                        const k = 0.5 + 0.5 * (n[0] * h.dir[0] + n[1] * h.dir[1] + n[2] * h.dir[2]);
                        hsum[0] += (h.ground[0] + (h.diffuse[0] - h.ground[0]) * k) * h.i;
                        hsum[1] += (h.ground[1] + (h.diffuse[1] - h.ground[1]) * k) * h.i;
                        hsum[2] += (h.ground[2] + (h.diffuse[2] - h.ground[2]) * k) * h.i;
                    }
                    for (const l of dirL) dsum += Math.max(0, n[0] * l.dir[0] + n[1] * l.dir[1] + n[2] * l.dir[2]) * l.i;
                    if (SH) {
                        const wp = [w0 * A[0] + w1 * B[0] + w2 * C[0], w0 * A[1] + w1 * B[1] + w2 * C[1], w0 * A[2] + w1 * B[2] + w2 * C[2]];
                        const q = SH.toLight(wp);
                        const u = (q[0] / SH.S * 0.5 + 0.5) * SH.size, v = (0.5 - q[1] / SH.S * 0.5) * SH.size;
                        let litF = 0, n2 = 0;
                        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
                            const xi = Math.round(u) + ox, yi = Math.round(v) + oy;
                            if (xi < 0 || yi < 0 || xi >= SH.size || yi >= SH.size) { litF += 1; n2++; continue; }
                            const dz = q[2] - SH.depth[yi * SH.size + xi];
                            litF += dz > 0.055 ? 0 : 1; n2++;
                        }
                        litF /= n2;
                        dsum *= 1 - shadowDark * (1 - litF);
                    }
                    const v3 = [0, 0, 0];
                    for (let c = 0; c < 3; c++) v3[c] = b[c] * (hsum[c] + dsum * 0.85);
                    lit = [v3[0] + emis[0], v3[1] + emis[1], v3[2] + emis[2]];
                    if (toonOn && m.arcToon) {
                        const mx = Math.max(...lit), q = band(mx);
                        const k = mx > 1e-4 ? q / mx : 1;
                        lit = lit.map(c => c * k);
                    }
                }
                if (pxAlpha < 0.999 && additive) {
                    const i4 = pi * 4;
                    for (let c = 0; c < 3; c++) color[i4 + c] = Math.min(255, Math.round(color[i4 + c] + Math.min(255, lit[c] * 255) * pxAlpha));
                } else if (pxAlpha < 0.999) {
                    const i4 = pi * 4;
                    for (let c = 0; c < 3; c++) color[i4 + c] = Math.round(color[i4 + c] * (1 - pxAlpha) + Math.min(255, Math.max(0, lit[c] * 255)) * pxAlpha);
                } else {
                    const i4 = pi * 4;
                    color[i4] = Math.min(255, Math.max(0, Math.round(lit[0] * 255)));
                    color[i4 + 1] = Math.min(255, Math.max(0, Math.round(lit[1] * 255)));
                    color[i4 + 2] = Math.min(255, Math.max(0, Math.round(lit[2] * 255)));
                }
            }
        }
    }
    if (opts.probe) for (const [x, y] of opts.probe) { const i = (y * W + x) * 4; console.log('px', x, y, color[i], color[i + 1], color[i + 2]); }
    return png(W, H, color);
}

export { BABYLON, doc, makeCanvas, REPO };
