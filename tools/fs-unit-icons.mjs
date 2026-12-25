// ============================================================================
//  fs-unit-icons.mjs — the unit icons of the game are the silhouettes of the
//  models the game actually shows
// ----------------------------------------------------------------------------
//  node tools/fs-unit-icons.mjs            write js/fs/FSUnitIconData.js
//  node tools/fs-unit-icons.mjs --check    exit 1 if the file is stale
//  node tools/fs-unit-icons.mjs --sheet F  also render a PNG contact sheet
//
//  Every unit of every faction has a real tabletop model: an .obj file listed
//  in FSView.FACTION_UNIT_MODELS (the same table the board loads its miniatures
//  from). The badge of a unit used to be one of two dozen generic pictograms
//  shared between factions — the Guard's guardsmen and the Eldar aspect warriors
//  wore the same little soldier. This tool takes the model itself: it reads the
//  OBJ, projects it the way the miniature stands on the table (y is up, the
//  wider horizontal side becomes the profile), fills the triangles, traces the
//  outline and simplifies it into vector polygons inside the 32×32 icon box.
//
//  The output is js/fs/FSUnitIconData.js — a generated data file, like
//  FSData.js. FSIcons.js draws the silhouette on the faction's printed badge;
//  a unit whose model is missing or unreadable keeps its hand-drawn glyph.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';

export const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'js', 'fs', 'FSUnitIconData.js');

// --- the table unit → [folder, file], exactly as the board loads it ---------
export function factionUnitModels() {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'fs', 'FSView.js'), 'utf8');
    const at = src.indexOf('FACTION_UNIT_MODELS: {');
    if (at < 0) throw new Error('FSView.js: FACTION_UNIT_MODELS not found');
    const open = src.indexOf('{', at);
    let depth = 0, end = -1;
    for (let i = open; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') { depth--; if (!depth) { end = i; break; } }
    }
    if (end < 0) throw new Error('FSView.js: FACTION_UNIT_MODELS is not closed');
    return Function('"use strict"; return (' + src.slice(open, end + 1) + ');')();
}

// --- a Wavefront OBJ, as the board's loader reads it ------------------------
// Vertices and triangulated faces; `l`, groups, materials and normals are not
// part of the shape. A negative index counts back from the current end, the
// same convention the OBJ format gives.
export function parseObj(text) {
    const verts = [], tris = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line.startsWith('v ')) {
            const p = line.slice(2).trim().split(/\s+/).map(Number);
            if (p.length < 3 || !p.slice(0, 3).every(Number.isFinite)) continue;
            verts.push([p[0], p[1], p[2]]);
        } else if (line.startsWith('f ')) {
            const refs = line.slice(2).trim().split(/\s+/).map(tok => {
                const i = parseInt(tok.split('/')[0], 10);
                return i < 0 ? verts.length + i : i - 1;
            }).filter(i => Number.isInteger(i) && i >= 0 && i < verts.length);
            for (let k = 1; k + 1 < refs.length; k++) {
                if (refs[k] !== refs[k + 1] && refs[0] !== refs[k] && refs[0] !== refs[k + 1]) {
                    tris.push([refs[0], refs[k], refs[k + 1]]);
                }
            }
        }
    }
    return { verts, tris };
}

// --- the silhouette ----------------------------------------------------------
// The grid the model is rasterised into.
const GRID = 96;

/**
 * The proportions of a model: its box, and which horizontal extent is wider.
 * y is up — the same convention the board loads every OBJ with.
 */
function modelBox(verts) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const v of verts) {
        if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
        if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
        if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
    }
    return { minX, minY, minZ, maxX, maxY, maxZ, extX: maxX - minX, extY: maxY - minY, extZ: maxZ - minZ };
}

/**
 * The projection of one model, as the player sees the miniature on the table:
 * the model stands y-up, its wider horizontal side lies along the icon, and the
 * camera looks down at `el` degrees. A tall figure is read from the side, a
 * flat ship from above — the game camera itself looks down at 62°.
 * @returns {(v: number[]) => number[]} model point -> [screenX, screenY]
 */
function projector(box, elDeg) {
    const { minX, minY, minZ, extX, extY, extZ } = box;
    const useX = extX >= extZ;                       // the wider side is the icon's width
    const rad = elDeg * Math.PI / 180;
    const c = Math.cos(rad), s = Math.sin(rad);
    return v => {
        const u = useX ? v[0] - minX : v[2] - minZ;  // along the wide side
        const d = useX ? v[2] - minZ : v[0] - minX;  // depth, away from the viewer
        const y = v[1] - minY;
        // The screen-up axis leans back from pure up toward the table plane.
        return [u, y * c - d * s];
    };
}

/**
 * How the model is shown. The proportion of the miniature decides, the same
 * way the eye picks a side of it on the table: a standing figure from the
 * side, a vehicle from a quarter turn above, a flat ship from above.
 */
function viewElevation(box) {
    const wide = Math.max(box.extX, box.extZ);
    if (!(wide > 0) || !(box.extY > 0)) return 12;
    if (box.extY >= 0.85 * wide) return 12;    // tall: infantry, walkers, titans
    if (box.extY <= 0.42 * wide) return 62;    // flat: ships and craft, the game camera's own pitch
    return 34;                                 // between: tanks, artillery, engines
}

/**
 * Many miniatures stand on a base disc that is part of the model file. On
 * the table the base is an inch of plastic under the figure; in a 32×32 icon
 * it swallows the whole engraving. The base is recognised by what it is — a
 * flat horizontal plate: the up- and down-facing faces of the bottom slab of
 * the model cover about its whole footprint (a disc's top and bottom alone
 * come to twice it). The underside of a tank's tracks does not come close,
 * and tracks stay.
 */
export function stripBase(model) {
    const verts = model.verts, tris = model.tris;
    if (verts.length < 3) return model;
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const v of verts) {
        if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
        if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
        if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
    }
    const extY = maxY - minY;
    if (!(extY > 0)) return model;
    const cut = minY + 0.12 * extY;
    let flat = 0;
    for (const t of tris) {
        const a = verts[t[0]], b = verts[t[1]], c = verts[t[2]];
        const ux = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const vx = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        if (!l || Math.abs(n[1] / l) < 0.92) continue;
        if (Math.max(a[1], b[1], c[1]) < cut) flat += l / 2;
    }
    const footprint = (maxX - minX) * (maxZ - minZ);
    if (!(footprint > 0) || flat < footprint * 0.5) return model;
    const keep = tris.filter(t => Math.max(verts[t[0]][1], verts[t[1]][1], verts[t[2]][1]) >= cut);
    if (!keep.length || keep.length < tris.length * 0.15) return model;
    return { verts, tris: keep };
}

/**
 * The tone grid of one model, shaded like a small engraving. The model is
 * projected as the player sees it on the table and every triangle is lit:
 * 0 — empty, 1 — shadow, 2 — half-tone, 3 — light. The faces are painted
 * farthest first, so a near part covers what stands behind it and the
 * boundaries between tones draw the barrel of a tank and the gap between the
 * legs of a walker — the detail a flat silhouette swallows.
 */
function shadeRaster(verts, tris, elDeg) {
    const box = modelBox(verts);
    if (!(box.extX > 0) || !(box.extY > 0) || !(box.extZ > 0)) return null;
    const proj = projector(box, elDeg);
    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    for (const v of verts) {
        const p = proj(v);
        if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
        if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
    }
    const w = maxU - minU, h = maxV - minV;
    if (!(w > 0) || !(h > 0)) return null;
    const span = Math.max(w, h);
    const scale = (GRID - 2) / span;
    const offU = (GRID - w * scale) / 2, offV = (GRID - h * scale) / 2;
    const grid = new Uint8Array(GRID * GRID);
    const rad = elDeg * Math.PI / 180;
    const useX = box.extX >= box.extZ;
    // The light comes from the upper left of the viewer, like a reading lamp
    // over the table; the normals are turned to the viewer first — the OBJ
    // files disagree about winding.
    const viewN = [0, Math.sin(rad), Math.cos(rad)];
    const light = [-0.42, 0.62, 0.66];
    const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const view = v => (useX ? v[2] - box.minZ : v[0] - box.minX) * Math.cos(rad) + (v[1] - box.minY) * Math.sin(rad);
    const faces = [];
    for (const t of tris) {
        const a = verts[t[0]], b = verts[t[1]], c = verts[t[2]];
        const ux = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const vx = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let n = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        if (!l) continue;
        n = [n[0] / l, n[1] / l, n[2] / l];
        if (n[0] * viewN[0] + n[1] * viewN[1] + n[2] * viewN[2] < 0) n = [-n[0], -n[1], -n[2]];
        const lam = Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
        const tone = lam >= 0.62 ? 3 : lam >= 0.30 ? 2 : 1;
        faces.push({ t, tone, depth: (view(a) + view(b) + view(c)) / 3 });
    }
    faces.sort((f, g) => g.depth - f.depth); // farthest first
    for (const f of faces) {
        const a = proj(verts[f.t[0]]), b = proj(verts[f.t[1]]), c = proj(verts[f.t[2]]);
        // Grid coordinates: v grows upward on screen, downward in the grid.
        const ax = offU + (a[0] - minU) * scale, ay = GRID - offV - (a[1] - minV) * scale;
        const bx = offU + (b[0] - minU) * scale, by = GRID - offV - (b[1] - minV) * scale;
        const cx = offU + (c[0] - minU) * scale, cy = GRID - offV - (c[1] - minV) * scale;
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (!Number.isFinite(area) || Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        const x1 = Math.min(GRID - 1, Math.ceil(Math.max(ax, bx, cx)));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
        const y1 = Math.min(GRID - 1, Math.ceil(Math.max(ay, by, cy)));
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const px = x + 0.5, py = y + 0.5;
                const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
                const d2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
                const d3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
                const neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
                const pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
                if (!(neg && pos)) grid[y * GRID + x] = f.tone;
            }
        }
    }
    return grid;
}

// Boundary loops of the filled cells of one tone. Every filled cell whose
// neighbour is empty contributes a directed edge on the lattice, travelled
// with the filled cell on the RIGHT. The loops are closed by wall-following —
// at a junction the walk turns right before going straight before turning
// left — so a region that touches another diagonally still yields clean
// closed cycles instead of breaking into fragments.
function boundaryLoops(mask) {
    const at = (x, y) => (x < 0 || y < 0 || x >= GRID || y >= GRID) ? 0 : mask[y * GRID + x];
    const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // E, S, W, N (y grows down)
    const edges = new Set(); // "x,y,dir"
    for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
            if (!at(x, y)) continue;
            if (!at(x, y - 1)) edges.add(x + ',' + y + ',0');           // top edge, east
            if (!at(x + 1, y)) edges.add((x + 1) + ',' + y + ',1');     // right edge, south
            if (!at(x, y + 1)) edges.add((x + 1) + ',' + (y + 1) + ',2'); // bottom edge, west
            if (!at(x - 1, y)) edges.add(x + ',' + (y + 1) + ',3');     // left edge, north
        }
    }
    const loops = [];
    while (edges.size) {
        const first = edges.values().next().value;
        const [sx, sy, sd] = first.split(',').map(Number);
        const loop = [];
        let x = sx, y = sy, d = sd, guard = 0;
        do {
            edges.delete(x + ',' + y + ',' + d);
            loop.push([x, y]);
            // Step to the next lattice point; arriving there, leave by the
            // right turn first, then straight, then the left turn.
            const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
            let moved = false;
            for (const nd of [(d + 1) % 4, d, (d + 3) % 4]) {
                if (edges.has(nx + ',' + ny + ',' + nd)) { x = nx; y = ny; d = nd; moved = true; break; }
            }
            if (!moved) break;
            guard++;
        } while (!(x === sx && y === sy && d === sd) && guard < GRID * GRID * 8);
        if (loop.length >= 4) loops.push(loop);
    }
    return loops;
}

function loopArea(loop) {
    let s = 0;
    for (let i = 0; i < loop.length; i++) {
        const a = loop[i], b = loop[(i + 1) % loop.length];
        s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
}

// Douglas–Peucker on a closed loop: split at the two farthest points first.
function rdpOpen(pts, eps) {
    if (pts.length <= 2) return pts.slice();
    let far = 0, fd = -1;
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
        const d = Math.abs(dx * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * dy) / len;
        if (d > fd) { fd = d; far = i; }
    }
    if (fd <= eps) return [a, b];
    const l = rdpOpen(pts.slice(0, far + 1), eps);
    const r = rdpOpen(pts.slice(far), eps);
    return l.slice(0, -1).concat(r);
}

function simplifyLoop(loop, eps, maxPoints) {
    // Drop the duplicated closing point, rotate so the split is stable.
    let pts = loop.slice();
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    if (pts.length < 4) return pts;
    // Find the point farthest from the first, split there, simplify both arcs.
    let far = 1, fd = -1;
    for (let i = 1; i < pts.length; i++) {
        const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
        if (d > fd) { fd = d; far = i; }
    }
    const one = rdpOpen(pts.slice(0, far + 1), eps);
    const two = rdpOpen(pts.slice(far).concat([pts[0]]), eps);
    let out = one.slice(0, -1).concat(two.slice(0, -1));
    // A short smoothing pass takes the lattice staircase off the outline.
    for (let pass = 0; pass < 1 && out.length > 8; pass++) {
        const sm = [];
        for (let i = 0; i < out.length; i++) {
            const a = out[i], b = out[(i + 1) % out.length];
            sm.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
            sm.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
        }
        out = sm;
        if (out.length > maxPoints) out = simplifyLoop(out, eps * 1.6, maxPoints);
    }
    if (out.length > maxPoints) {
        const step = out.length / maxPoints;
        const thin = [];
        for (let i = 0; i < maxPoints; i++) thin.push(out[Math.floor(i * step)]);
        out = thin;
    }
    return out;
}

const ICON_BOX = 23;     // the engraving fits a 23×23 box of the 32×32 icon
const ICON_MID = 16;

/** The tones of the engraving, darkest first. */
export const TONES = [1, 2, 3];

/**
 * The engraved icon of one parsed model: tone regions, fitted into the icon
 * box. Returns null when the model has no visible elevation.
 * @param {{verts: number[][], tris: number[][]}} model
 */
export function engravingOf(rawModel) {
    const model = rawModel && stripBase(rawModel);
    if (!model || model.verts.length < 3 || !model.tris.length) return null;
    const box = modelBox(model.verts);
    if (!(box.extX > 0) || !(box.extY > 0) || !(box.extZ > 0)) return null;
    // The proportion of the model picks its view, the way the eye finds the
    // side of a miniature on the table — and the game camera looks down at
    // 62°. A different view is tried only when that one degenerates into a
    // line or a speck, never because it happens to measure larger.
    const first = viewElevation(box);
    const attempts = [first, 12, 34, 62, 85].filter((v, i, a) => a.indexOf(v) === i);
    let best = null, bestScore = -1;
    for (const elDeg of attempts) {
        const grid = shadeRaster(model.verts, model.tris, elDeg);
        if (!grid) continue;
        const eng = engravingFromGrid(grid);
        if (!eng) continue;
        if (elDeg === first && eng.w >= 3.5 && eng.h >= 3.5 && (eng.fill || 1) >= 0.07) return finish(eng);
        const score = eng.w * eng.h * (eng.fill || 1) + (elDeg === first ? 0.001 : 0);
        if (score > bestScore) { bestScore = score; best = eng; }
    }
    return best ? finish(best) : null;
}

/** The old name, kept for callers that only need "the shape of this model". */
export function silhouetteOf(model) { return engravingOf(model); }

// A long thin model — a ship, a hull, a lance — lies across the badge on the
// diagonal: in a round frame the diagonal is the longest straight line, and
// the engraving gains the width it needs to be readable at icon size.
function finish(eng) {
    const aspect = eng.w / Math.max(0.01, eng.h);
    if (aspect <= 3.2 && aspect >= 1 / 3.2) return eng;
    const rotate = loop => loop.map(p => {
        const x = p[0] - ICON_MID, y = p[1] - ICON_MID;
        const a = -Math.PI / 4;
        return [
            Math.round((ICON_MID + x * Math.cos(a) - y * Math.sin(a)) * 100) / 100,
            Math.round((ICON_MID + x * Math.sin(a) + y * Math.cos(a)) * 100) / 100,
        ];
    });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const tones = eng.tones.map(t => ({ t: t.t, polys: t.polys.map(rotate) }));
    for (const t of tones) {
        for (const loop of t.polys) {
            for (const p of loop) {
                if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
                if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
            }
        }
    }
    const w = x1 - x0, h = y1 - y0;
    const k = Math.min(1, ICON_BOX / Math.max(w, h, 0.01));
    const fit = loop => loop.map(p => [
        Math.round((ICON_MID + (p[0] - x0 - w / 2) * k) * 100) / 100,
        Math.round((ICON_MID + (p[1] - y0 - h / 2) * k) * 100) / 100,
    ]);
    return {
        w: Math.round(w * k * 100) / 100,
        h: Math.round(h * k * 100) / 100,
        fill: eng.fill,
        tones: tones.map(t => ({ t: t.t, polys: t.polys.map(fit) })),
    };
}

// The tone regions of a shaded grid, fitted into the icon box.
function engravingFromGrid(grid) {
    // The union of all tones decides the box of the engraving and its fill.
    const union = new Uint8Array(GRID * GRID);
    for (let i = 0; i < grid.length; i++) union[i] = grid[i] ? 1 : 0;
    const unionLoops = boundaryLoops(union)
        .map(l => ({ loop: l, area: loopArea(l) }))
        .filter(l => Math.abs(l.area) >= 6);
    const outers = unionLoops.filter(l => l.area > 0).sort((a, b) => b.area - a.area);
    if (!outers.length) return null;
    const bigArea = outers.reduce((n, b) => n + b.area, 0);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of outers.slice(0, 4)) {
        for (const p of l.loop) {
            if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
            if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
        }
    }
    const w = x1 - x0, h = y1 - y0;
    if (!(w > 0) || !(h > 0)) return null;
    const k = ICON_BOX / Math.max(w, h);
    const toIcon = loop => loop.map(p => [
        Math.round((ICON_MID + (p[0] - x0 - w / 2) * k) * 100) / 100,
        Math.round((ICON_MID + (p[1] - y0 - h / 2) * k) * 100) / 100,
    ]);
    // The darkest tone is the whole silhouette — the plate the engraving is
    // cut into — and the half-tone and the light lie on top of it. Painted
    // in that order the figure never falls apart into disconnected scraps:
    // every gap between light regions is already filled by the plate below.
    const tones = [];
    for (const t of [1, 2, 3]) {
        const mask = new Uint8Array(GRID * GRID);
        let any = 0;
        for (let i = 0; i < grid.length; i++) {
            const cell = t === 1 ? (grid[i] ? 1 : 0) : (grid[i] === t ? 1 : 0);
            if (cell) { mask[i] = 1; any++; }
        }
        if (!any) continue;
        const loops = boundaryLoops(mask)
            .map(l => ({ loop: l, area: loopArea(l) }))
            .filter(l => l.area >= Math.max(4, bigArea * (t === 1 ? 0.002 : 0.006)))
            .sort((a, b) => b.area - a.area)
            .slice(0, t === 1 ? 3 : 5);
        const polys = loops.map(l => simplifyLoop(l.loop, 0.8, 32)).map(toIcon).filter(p => p.length >= 3);
        if (polys.length) tones.push({ t, polys });
    }
    if (!tones.length) return null;
    let filled = 0;
    for (let i = 0; i < union.length; i++) filled += union[i];
    return {
        w: Math.round(w * k * 100) / 100,
        h: Math.round(h * k * 100) / 100,
        fill: Math.round(Math.min(1, bigArea / Math.max(1, w * h)) * 100) / 100,
        tones,
    };
}

/** The silhouette of one unit model by its [folder, file] pair. */
export function unitSilhouette(spec) {
    const [folder, file] = spec;
    const full = path.join(ROOT, folder, file);
    if (!fs.existsSync(full)) return null;
    const text = fs.readFileSync(full, 'utf8');
    if (!/^\s*v\s/m.test(text)) return null;
    return silhouetteOf(parseObj(text));
}

/** Every unit of every faction: factionId/unitId -> silhouette record. */
export function generateAll() {
    const models = factionUnitModels();
    const out = {};
    const missing = [];
    for (const [factionId, units] of Object.entries(models)) {
        for (const [unitId, spec] of Object.entries(units)) {
            let sil = null;
            try { sil = unitSilhouette(spec); } catch (e) { sil = null; }
            if (!sil) { missing.push(factionId + '/' + unitId + ' (' + spec[1] + ')'); continue; }
            out[factionId + '/' + unitId] = Object.assign({ src: spec[1] }, sil);
        }
    }
    return { icons: out, missing };
}

function renderModule(icons) {
    const lines = [];
    lines.push('// FSUnitIconData.js — GENERATED by tools/fs-unit-icons.mjs from the');
    lines.push('// Warhammer/ models the board loads (FSView.FACTION_UNIT_MODELS).');
    lines.push('// Do not edit by hand: run `node tools/fs-unit-icons.mjs` again.');
    lines.push('//');
    lines.push('// Every entry is the engraved icon of the unit\'s own miniature: the');
    lines.push('// model, lit from the upper left and cut into three tones — light,');
    lines.push('// half-tone and shadow — as vector polygons in the 32×32 icon box.');
    lines.push('// w, h are the box of the engraving itself and src is the model file');
    lines.push('// it was read from. A unit without an entry keeps its hand-drawn');
    lines.push('// glyph in FSIcons.js.');
    lines.push('/** @satisfies {Record<string, any>} */');
    lines.push('const FS_UNIT_ICON_DATA = {');
    for (const key of Object.keys(icons).sort((a, b) => a.localeCompare(b, 'ru'))) {
        const e = icons[key];
        const pts = list => '[' + list.map(loop => '[' + loop.map(p => '[' + p[0] + ',' + p[1] + ']').join(',') + ']').join(',') + ']';
        lines.push('    ' + JSON.stringify(key) + ': {');
        lines.push('        src: ' + JSON.stringify(e.src) + ',');
        lines.push('        w: ' + e.w + ', h: ' + e.h + ',');
        lines.push('        tones: [' + e.tones.map(t => '{ t: ' + t.t + ', polys: ' + pts(t.polys) + ' }').join(', ') + '],');
        lines.push('    },');
    }
    lines.push('};');
    lines.push('');
    return lines.join('\n');
}

// The palette of the engraving on the dark badge: warm paper, like a printed
// plate. The same three colours are used by FSIcons.js for every unit icon.
export const TONE_PALETTE = { 3: '#f1e8d4', 2: '#c8b795', 1: '#8f8168' };

// --- a contact sheet, to see the icons without a browser --------------------
// A tiny RGBA painter for the parts FSIcons draws, plus a PNG encoder — enough
// to look at every generated icon at once.
function paintParts(buf, W, H, ox, oy, scale, parts, colorOf) {
    const setPx = (x, y, r, g, b, a) => {
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const i = (y * W + x) * 4;
        const na = a + buf[i + 3] * (1 - a);
        if (na <= 0) return;
        buf[i] = (r * a + buf[i] * buf[i + 3] * (1 - a)) / na;
        buf[i + 1] = (g * a + buf[i + 1] * buf[i + 3] * (1 - a)) / na;
        buf[i + 2] = (b * a + buf[i + 2] * buf[i + 3] * (1 - a)) / na;
        buf[i + 3] = na;
    };
    const poly = (pts, [r, g, b], alpha) => {
        const ys = pts.map(p => oy + p[1] * scale);
        const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
        for (let y = y0; y <= y1; y++) {
            const sy = (y + 0.5 - oy) / scale;
            const xs = [];
            for (let i = 0; i < pts.length; i++) {
                const p = pts[i], q = pts[(i + 1) % pts.length];
                if ((p[1] <= sy && q[1] > sy) || (q[1] <= sy && p[1] > sy)) {
                    xs.push(p[0] + (sy - p[1]) / (q[1] - p[1]) * (q[0] - p[0]));
                }
            }
            xs.sort((m, n) => m - n);
            for (let i = 0; i + 1 < xs.length; i += 2) {
                const x0 = Math.max(0, Math.ceil(ox + xs[i] * scale - 0.5));
                const x1 = Math.min(W - 1, Math.floor(ox + xs[i + 1] * scale - 0.5));
                for (let x = x0; x <= x1; x++) setPx(x, y, r, g, b, alpha);
            }
        }
    };
    const disc = (cx, cy, rr, [r, g, b], alpha, ring) => {
        const X = ox + cx * scale, Y = oy + cy * scale, R = rr * scale;
        for (let y = Math.floor(Y - R - 1); y <= Math.ceil(Y + R + 1); y++) {
            for (let x = Math.floor(X - R - 1); x <= Math.ceil(X + R + 1); x++) {
                const d = Math.hypot(x + 0.5 - X, y + 0.5 - Y);
                if (ring) {
                    const t = ring * scale / 2;
                    if (Math.abs(d - R) <= t + 0.5) setPx(x, y, r, g, b, alpha * Math.min(1, t + 0.5 - Math.abs(Math.max(0, Math.abs(d - R) - t) * 0)));
                } else if (d <= R) {
                    setPx(x, y, r, g, b, alpha * Math.min(1, R - d + 0.5));
                }
            }
        }
    };
    const line = (pts, width, [r, g, b], alpha) => {
        const t = Math.max(0.5, width * scale / 2);
        for (let i = 0; i + 1 < pts.length; i++) {
            const ax = ox + pts[i][0] * scale, ay = oy + pts[i][1] * scale;
            const bx = ox + pts[i + 1][0] * scale, by = oy + pts[i + 1][1] * scale;
            const minX = Math.floor(Math.min(ax, bx) - t - 1), maxX = Math.ceil(Math.max(ax, bx) + t + 1);
            const minY = Math.floor(Math.min(ay, by) - t - 1), maxY = Math.ceil(Math.max(ay, by) + t + 1);
            const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
            for (let y = minY; y <= maxY; y++) {
                for (let x = minX; x <= maxX; x++) {
                    const px = x + 0.5 - ax, py = y + 0.5 - ay;
                    const k = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
                    const d = Math.hypot(px - dx * k, py - dy * k);
                    if (d <= t + 0.5) setPx(x, y, r, g, b, alpha * Math.min(1, t + 0.5 - d));
                }
            }
        }
    };
    for (const part of parts) {
        const col = colorOf(part);
        if (part.t === 'p') poly(part.pts, col, part.alpha == null ? 1 : part.alpha);
        else if (part.t === 'c') disc(part.x, part.y, part.r, col, part.alpha == null ? 1 : part.alpha, part.ring);
        else if (part.t === 'l') line(part.pts, part.width || 2, col, part.alpha == null ? 1 : part.alpha);
    }
}

function encodePng(buf, W, H) {
    const raw = Buffer.alloc((W * 4 + 1) * H);
    for (let y = 0; y < H; y++) {
        raw[y * (W * 4 + 1)] = 0;
        buf.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
    }
    const crcTable = [];
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
    }
    const crc = b => {
        let c = 0xffffffff;
        for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type, data) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const cc = Buffer.alloc(4); cc.writeUInt32BE(crc(td));
        return Buffer.concat([len, td, cc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
    ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// 3×5 digits, so every icon on the sheet can be matched with its unit.
const DIGITS = {
    0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'],
    2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'],
    4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
    6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '001', '010', '010'],
    8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111'],
};

function drawNumber(buf, W, H, x, y, n, col) {
    const s = String(n);
    for (let i = 0; i < s.length; i++) {
        const g = DIGITS[+s[i]];
        for (let r = 0; r < 5; r++) {
            for (let c = 0; c < 3; c++) {
                if (g[r][c] !== '1') continue;
                for (let dy = 0; dy < 2; dy++) {
                    for (let dx = 0; dx < 2; dx++) {
                        const px = x + (i * 4 + c) * 2 + dx, py = y + r * 2 + dy;
                        if (px < W && py < H) {
                            const o = (py * W + px) * 4;
                            buf[o] = col[0]; buf[o + 1] = col[1]; buf[o + 2] = col[2]; buf[o + 3] = 255;
                        }
                    }
                }
            }
        }
    }
}

/**
 * Render the generated silhouettes the way FSIcons.js composes a unit badge.
 * The parts below repeat the composition of fsUnitShape (disc, faint crest is
 * skipped here — the sheet checks the silhouette, not the crest).
 */
function renderSheet(icons, models, file) {
    const units = [];
    for (const [factionId, us] of Object.entries(models)) {
        for (const unitId of Object.keys(us)) units.push([factionId, unitId]);
    }
    const COLS = 6, CELL = 44, SCALE = 2.1;
    const rows = Math.ceil(units.length / COLS);
    const W = Math.round(COLS * CELL * SCALE), H = Math.round(rows * (CELL + 8) * SCALE);
    const buf = Buffer.alloc(W * H * 4);
    for (let i = 0; i < units.length; i++) {
        const [factionId, unitId] = units[i];
        const rec = icons[factionId + '/' + unitId];
        const cx = (i % COLS) * CELL * SCALE + 2;
        const cy = Math.floor(i / COLS) * (CELL + 8) * SCALE + 2;
        const parts = [
            { t: 'c', x: 16, y: 16, r: 15.2, fill: '#0b1117', alpha: .94 },
            { t: 'c', x: 16, y: 16, r: 11.4, fill: '#101922', alpha: .9 },
            { t: 'c', x: 16, y: 16, r: 14.7, fill: 'none', ring: 1.25, stroke: 'main' },
        ];
        if (rec) {
            for (const tone of rec.tones) {
                for (const loop of tone.polys) parts.push({ t: 'p', pts: loop, fill: TONE_PALETTE[tone.t] });
            }
        }
        paintParts(buf, W, H, cx, cy, SCALE, parts,
            p => hex(p.fill === 'main' ? '#d8b873' : p.fill));
        drawNumber(buf, W, H, cx + 2, cy + 33 * SCALE, i, [200, 210, 220]);
    }
    fs.writeFileSync(file, encodePng(buf, W, H));
    return units;
}

// --- a shaded sheet of the models themselves ---------------------------------
// The same projection as the icon, but every triangle of the OBJ lit and
// depth-sorted: the model as the eye reads it on the table. Used to compare
// the silhouette with the miniature it is supposed to depict.
function renderModels(models, file) {
    const units = [];
    for (const [factionId, us] of Object.entries(models)) {
        for (const unitId of Object.keys(us)) units.push([factionId, unitId, us[unitId]]);
    }
    const COLS = 6, CELL = 64, SCALE = 2.2;
    const rows = Math.ceil(units.length / COLS);
    const W = Math.round(COLS * CELL * SCALE), H = Math.round(rows * (CELL + 8) * SCALE);
    const buf = Buffer.alloc(W * H * 4);
    for (let i = 0; i < units.length; i++) {
        const [factionId, unitId, spec] = units[i];
        const cx = (i % COLS) * CELL * SCALE + 2;
        const cy = Math.floor(i / COLS) * (CELL + 8) * SCALE + 2;
        const full = path.join(ROOT, spec[0], spec[1]);
        let model = null;
        if (fs.existsSync(full)) {
            const text = fs.readFileSync(full, 'utf8');
            if (/^\s*v\s/m.test(text)) model = parseObj(text);
        }
        // The frame of the sheet cell.
        paintParts(buf, W, H, cx, cy, SCALE, [{ t: 'c', x: 16, y: 16, r: 15.2, fill: '#141c26' }],
            p => hex(p.fill));
        if (!model) { drawNumber(buf, W, H, cx + 2, cy + 2, i, [220, 120, 120]); continue; }
        const box = modelBox(model.verts);
        const elDeg = viewElevation(box);
        const proj = projector(box, elDeg);
        // Depth toward the viewer for the painter's algorithm: the projected
        // screen-up axis' complement in the (y, depth) plane.
        const useX = box.extX >= box.extZ;
        const rad = elDeg * Math.PI / 180;
        const view = v => {
            const d = useX ? v[2] - box.minZ : v[0] - box.minX;
            const y = v[1] - box.minY;
            return d * Math.cos(rad) + y * Math.sin(rad); // bigger = nearer
        };
        let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
        for (const v of model.verts) {
            const p = proj(v);
            if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
            if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
        }
        const w = maxU - minU, h = maxV - minV;
        const span = Math.max(w, h) || 1;
        const S = 30 / span;
        const ou = cx + (32 - w * S) * SCALE / 2 - minU * S * SCALE;
        const ov = cy + (32 + h * S) * SCALE / 2 + minV * S * SCALE;
        const light = [0.45, 0.75, 0.5];
        const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
        const viewN = norm([0, Math.sin(rad), Math.cos(rad)]);
        const faces = [];
        for (const t of model.tris) {
            const a = model.verts[t[0]], b = model.verts[t[1]], c = model.verts[t[2]];
            const ux = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            const vx = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
            let n = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]];
            const l = Math.hypot(n[0], n[1], n[2]);
            if (!l) continue;
            n = [n[0] / l, n[1] / l, n[2] / l];
            // Flip the normal toward the viewer: OBJ windings disagree.
            if (n[0] * viewN[0] + n[1] * viewN[1] + n[2] * viewN[2] < 0) n = [-n[0], -n[1], -n[2]];
            const lam = Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
            faces.push({ t, depth: (view(a) + view(b) + view(c)) / 3, lam });
        }
        faces.sort((f, g) => f.depth - g.depth);
        const [cr, cg, cb] = hex('#cfd8e2');
        for (const f of faces) {
            const pts = f.t.map(vi => {
                const p = proj(model.verts[vi]);
                return [ou + p[0] * S * SCALE, ov - p[1] * S * SCALE];
            });
            const shade = 0.35 + 0.65 * f.lam;
            fillTriangle(buf, W, H, pts, [cr * shade, cg * shade, cb * shade], 1);
        }
        drawNumber(buf, W, H, cx + 2, cy + 2, i, [200, 210, 220]);
    }
    fs.writeFileSync(file, encodePng(buf, W, H));
}

function fillTriangle(buf, W, H, pts, [r, g, b], alpha) {
    const y0 = Math.max(0, Math.floor(Math.min(pts[0][1], pts[1][1], pts[2][1])));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(pts[0][1], pts[1][1], pts[2][1])));
    for (let y = y0; y <= y1; y++) {
        const sy = y + 0.5;
        const xs = [];
        for (let i = 0; i < 3; i++) {
            const p = pts[i], q = pts[(i + 1) % 3];
            if ((p[1] <= sy && q[1] > sy) || (q[1] <= sy && p[1] > sy)) {
                xs.push(p[0] + (sy - p[1]) / (q[1] - p[1]) * (q[0] - p[0]));
            }
        }
        xs.sort((m, n) => m - n);
        for (let i = 0; i + 1 < xs.length; i += 2) {
            const x0 = Math.max(0, Math.ceil(xs[i] - 0.5)), x1 = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5));
            for (let x = x0; x <= x1; x++) {
                const o = (y * W + x) * 4;
                buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = Math.round(255 * alpha);
            }
        }
    }
}

// --- one unit, large: the model and its icon side by side ---------------------
function renderDebug(pairs, file) {
    const CELL = 96, GAP = 10;
    const W = Math.round((CELL * 2 + GAP + 8) * 2);
    const H = Math.round(pairs.length * (CELL + GAP) * 2);
    const buf = Buffer.alloc(W * H * 4);
    const models = factionUnitModels();
    const PX = 2; // pixels per icon unit
    pairs.forEach((key, i) => {
        const [factionId, unitId] = key.split('/');
        const spec = models[factionId] && models[factionId][unitId];
        const left = 4, top = i * (CELL + GAP) * 2 + 4;
        const full = spec && path.join(ROOT, spec[0], spec[1]);
        let model = null;
        if (full && fs.existsSync(full)) {
            const text = fs.readFileSync(full, 'utf8');
            if (/^\s*v\s/m.test(text)) model = parseObj(text);
        }
        // The model, shaded, in the same view the icon is traced from.
        paintParts(buf, W, H, left, top, 3 * PX, [{ t: 'c', x: 16, y: 16, r: 15.2, fill: '#141c26' }], p => hex(p.fill));
        if (model) {
            const box = modelBox(model.verts);
            const elDeg = viewElevation(box);
            const proj = projector(box, elDeg);
            const useX = box.extX >= box.extZ;
            const rad = elDeg * Math.PI / 180;
            const view = v => (useX ? v[2] - box.minZ : v[0] - box.minX) * Math.cos(rad) + (v[1] - box.minY) * Math.sin(rad);
            let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
            for (const v of model.verts) {
                const p = proj(v);
                if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
                if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
            }
            const w = maxU - minU, h = maxV - minV;
            const span = Math.max(w, h) || 1;
            const S = 28 / span;
            const cellPx = 32 * 3 * PX;
            const ou = left + (cellPx - w * S * 3 * PX) / 2 - minU * S * 3 * PX;
            const ov = top + (cellPx + h * S * 3 * PX) / 2 + minV * S * 3 * PX;
            const light = [0.45, 0.75, 0.5];
            const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
            const viewN = norm([0, Math.sin(rad), Math.cos(rad)]);
            const faces = [];
            for (const t of model.tris) {
                const a = model.verts[t[0]], b = model.verts[t[1]], c = model.verts[t[2]];
                const ux = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
                const vx = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
                let n = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]];
                const l = Math.hypot(n[0], n[1], n[2]);
                if (!l) continue;
                n = [n[0] / l, n[1] / l, n[2] / l];
                if (n[0] * viewN[0] + n[1] * viewN[1] + n[2] * viewN[2] < 0) n = [-n[0], -n[1], -n[2]];
                faces.push({ t, depth: (view(a) + view(b) + view(c)) / 3, lam: Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) });
            }
            faces.sort((f, g) => f.depth - g.depth);
            for (const f of faces) {
                const pts = f.t.map(vi => {
                    const p = proj(model.verts[vi]);
                    return [ou + p[0] * S * 3 * PX, ov - p[1] * S * 3 * PX];
                });
                const shade = 0.35 + 0.65 * f.lam;
                fillTriangle(buf, W, H, pts, [207 * shade, 216 * shade, 226 * shade], 1);
            }
        }
        // The icon, as FSIcons composes the badge.
        const rec = model ? silhouetteOf(model) : null;
        const parts = [
            { t: 'c', x: 16, y: 16, r: 15.2, fill: '#0b1117', alpha: .94 },
            { t: 'c', x: 16, y: 16, r: 11.4, fill: '#101922', alpha: .9 },
            { t: 'c', x: 16, y: 16, r: 14.7, fill: 'none', ring: 1.25, stroke: 'main' },
        ];
        if (rec) {
            for (const tone of rec.tones) {
                for (const loop of tone.polys) parts.push({ t: 'p', pts: loop, fill: TONE_PALETTE[tone.t] });
            }
        }
        paintParts(buf, W, H, left + (CELL + GAP) * 2, top, 3 * PX, parts,
            p => hex(p.fill === 'main' ? '#d8b873' : p.fill));
        drawNumber(buf, W, H, left + 2, top + 2, i, [255, 220, 120]);
    });
    fs.writeFileSync(file, encodePng(buf, W, H));
}

// --- main -------------------------------------------------------------------
if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
    const check = process.argv.includes('--check');
    const sheetAt = process.argv.indexOf('--sheet');
    const { icons, missing } = generateAll();
    const count = Object.keys(icons).length;
    if (missing.length) {
        console.log('  без модели остаются рисованными: ' + missing.join(', '));
    }
    const text = renderModule(icons);
    if (check) {
        const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
        if (old !== text) {
            console.error('FSUnitIconData.js устарел — запустите: node tools/fs-unit-icons.mjs');
            process.exit(1);
        }
        console.log('  силуэты отрядов: ' + count + ' актуальны');
    } else {
        fs.writeFileSync(OUT, text);
        console.log('  силуэты отрядов: ' + count + ' записаны в js/fs/FSUnitIconData.js');
    }
    if (sheetAt > 0 && process.argv[sheetAt + 1]) {
        const units = renderSheet(icons, factionUnitModels(), process.argv[sheetAt + 1]);
        console.log('  лист иконок: ' + process.argv[sheetAt + 1]);
        units.forEach((u, i) => console.log('    ' + String(i).padStart(2) + ' ' + u[0] + '/' + u[1]));
    }
    const modelsAt = process.argv.indexOf('--models');
    if (modelsAt > 0 && process.argv[modelsAt + 1]) {
        renderModels(factionUnitModels(), process.argv[modelsAt + 1]);
        console.log('  лист моделей: ' + process.argv[modelsAt + 1]);
    }
    const debugAt = process.argv.indexOf('--debug');
    if (debugAt > 0 && process.argv[debugAt + 1]) {
        renderDebug(process.argv.slice(debugAt + 2), process.argv[debugAt + 1]);
        console.log('  отладка: ' + process.argv[debugAt + 1]);
    }
}
