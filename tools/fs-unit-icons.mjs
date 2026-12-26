// ============================================================================
//  fs-unit-icons.mjs — the unit icons of the game are painted portraits of the
//  models the game actually shows
// ----------------------------------------------------------------------------
//  node tools/fs-unit-icons.mjs            write the portraits and the manifest
//  node tools/fs-unit-icons.mjs --check    exit 1 if anything is stale
//  node tools/fs-unit-icons.mjs --sheet F  also render a PNG contact sheet
//  node tools/fs-unit-icons.mjs --models F also render the raw models sheet
//  node tools/fs-unit-icons.mjs --debug F фракция/юнит …   model vs portrait
//
//  Every unit of every faction has a real tabletop model listed in
//  FSView.FACTION_UNIT_MODELS (the same table the board loads its miniatures
//  from). This tool renders each model the way strategy games paint their
//  unit icons: a lit, shaded portrait of the miniature on a transparent
//  square — the head and shoulders of a standing figure, the whole vehicle or
//  ship at a three-quarter turn. The portraits are written to
//  docs/forbidden-stars/unit-icons/ (hashed file names, like the card art)
//  and listed in the generated manifest js/fs/FSUnitIconData.js. FSIcons.js
//  shows the portrait as the unit's icon; a unit whose model cannot be read
//  keeps its hand-drawn glyph.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import vm from 'node:vm';

export const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'js', 'fs', 'FSUnitIconData.js');
const TUNING_OUT = path.join(ROOT, 'js', 'fs', 'FSUnitIconTuning.js');
const ICON_DIR = path.join('docs', 'forbidden-stars', 'unit-icons');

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

// --- a Unity AssetBundle (.unity3d), the way the board's loader reads it ----
// The Хелебор frigate ships as a Unity bundle, not an OBJ. FSModelLoaders.js
// already parses these for Babylon; the same parser gives the portrait its
// geometry here. The file is read as one flat model.
let unityLoaders = null;
export function parseUnityModel(buffer) {
    if (!unityLoaders) {
        const ctx = { console };
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fs', 'FSModelLoaders.js'), 'utf8'), ctx);
        unityLoaders = vm.runInContext('FSModelLoaders', ctx);
    }
    const meshes = unityLoaders.parseUnityBundle(new Uint8Array(buffer));
    const verts = [], tris = [];
    for (const m of meshes || []) {
        if (!m || !m.positions || !m.indices) continue;
        const base = verts.length;
        for (let i = 0; i + 2 < m.positions.length; i += 3) {
            verts.push([m.positions[i], m.positions[i + 1], m.positions[i + 2]]);
        }
        for (let i = 0; i + 2 < m.indices.length; i += 3) {
            tris.push([base + m.indices[i], base + m.indices[i + 1], base + m.indices[i + 2]]);
        }
    }
    return { verts, tris };
}

// One model file of any kind the board can load → { verts, tris } or null.
export function loadModel(full) {
    if (!fs.existsSync(full)) return null;
    const buf = fs.readFileSync(full);
    if (/\.unity3d$/i.test(full)) {
        try { return parseUnityModel(buf); } catch (e) { return null; }
    }
    const text = buf.toString('utf8');
    if (!/^\s*v\s/m.test(text)) return null;
    return parseObj(text);
}

// --- the shape helpers ------------------------------------------------------
/**
 * The proportions of a model: its box. y is up — the same convention the
 * board loads every OBJ with.
 */
export function modelBox(verts) {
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
 * Many miniatures stand on a base disc that is part of the model file. On
 * the table the base is an inch of plastic under the figure; in an icon
 * portrait it swallows the frame. The base is recognised by what it is — a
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
 * A model on its display stand (a ship's disc or pole, a flyer's or a
 * tank's base). Two shapes betray a stand, and both are strict, because a
 * loose rule once amputated the necron warriors at the thighs:
 *
 * 1. an outright empty band of height under the subject — no vertices in
 *    it, and no triangle crossing it. The disc simply floats, unattached.
 *    This path is open to every unit; a stand below the band is either
 *    small (an eighth of the triangles at most) or one flat plate.
 * 2. for ships and heavy ground units only (the caller says so, with a
 *    crossing budget per kind), a merely sparse band held by a pole: a
 *    bounded number of triangles cross it (a pole, never a keel or a pair
 *    of legs), and the part below is small.
 *
 * A figure's own legs, robe or hull crossing a band leave vertices in it
 * and many triangles spanning it — those are never cut.
 */
export function stripShipStand(model, sparseLimit = 0) {
    // Two passes: the first takes the disc, the second shaves the pole
    // section that was left hanging above the first cut. Counts always
    // read the vertices the surviving triangles use, never the file's
    // orphans.
    let cur = model;
    let cutHappened = false;
    for (let pass = 0; pass < 2; pass++) {
        const verts = cur.verts, tris = cur.tris;
        if (tris.length < 100) break;
        const used = new Set();
        for (const t of tris) for (const i of t) used.add(i);
        if (used.size < 100) break;
        let minY = Infinity, maxY = -Infinity;
        for (const i of used) {
            const y = verts[i][1];
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        const extY = maxY - minY;
        if (!(extY > 0)) break;
        const BINS = 48, counts = new Array(BINS).fill(0);
        for (const i of used) {
            const k = Math.min(BINS - 1, Math.max(0, Math.floor((verts[i][1] - minY) / extY * BINS)));
            counts[k]++;
        }
        const sparse = Math.max(2, used.size * 0.004);
        function longestRun(pred) {
            let best = null, runStart = -1;
            for (let k = 0; k <= BINS; k++) {
                if (k < BINS && pred(counts[k])) { if (runStart < 0) runStart = k; }
                else {
                    if (runStart >= 0 && k <= BINS * 0.85 && k - runStart >= 3 && (!best || k - runStart > best.len)) best = { start: runStart, len: k - runStart, top: k };
                    runStart = -1;
                }
            }
            return best;
        }
        // Tries one band: returns the kept triangles, or null when the
        // shape below the band is not plainly a stand.
        function tryCut(run, maxSpanning, flatPlate, dropPoleTris) {
            if (!run) return null;
            const cutY = minY + extY * run.top / BINS;
            const bandY = minY + extY * run.start / BINS;
            let below = 0, spanning = 0, bMin = Infinity, bMax = -Infinity;
            for (const t of tris) {
                const y0 = verts[t[0]][1], y1 = verts[t[1]][1], y2 = verts[t[2]][1];
                if ((y0 + y1 + y2) / 3 < cutY) {
                    below++;
                    bMin = Math.min(bMin, y0, y1, y2); bMax = Math.max(bMax, y0, y1, y2);
                }
                if (Math.min(y0, y1, y2) < bandY && Math.max(y0, y1, y2) > cutY) spanning++;
            }
            if (spanning > maxSpanning) return null;
            const flat = bMax - bMin <= extY * 0.08;
            if (below > tris.length * 0.12 && !(flatPlate && flat && spanning === 0)) return null;
            const keep = tris.filter(t => {
                const y0 = verts[t[0]][1], y1 = verts[t[1]][1], y2 = verts[t[2]][1];
                if ((y0 + y1 + y2) / 3 < cutY - extY * 0.005) return false;
                // A pole's long triangles reach from the disc into the hull:
                // their centres may sit above the cut while their spans hang
                // below it, so a pole cut drops the long spanning ones too.
                if (dropPoleTris) {
                    const mn = Math.min(y0, y1, y2), mx = Math.max(y0, y1, y2);
                    if (mn < bandY && mx > cutY && mx - mn > (cutY - bandY) * 1.5) return false;
                }
                return true;
            });
            return keep.length ? keep : null;
        }
        let keep = tryCut(longestRun(c => c === 0), 0, true, false);
        if (!keep && sparseLimit > 0) keep = tryCut(longestRun(c => c <= sparse), sparseLimit, false, true);
        if (!keep) break;
        cutHappened = true;
        cur = { verts, tris: keep };
    }
    if (cutHappened) {
        // A pole cut by height can leave its longest triangles hanging
        // below the hull, centres above the cut. They are slivers a
        // quarter of the model's height long reaching into its lowest
        // slice — never a keel, a spike or a gear strut, which are
        // shorter and many. Shave just those.
        const verts = cur.verts, tris = cur.tris;
        const used = new Set();
        for (const t of tris) for (const i of t) used.add(i);
        let minY = Infinity, maxY = -Infinity;
        for (const i of used) {
            const y = verts[i][1];
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        const extY = maxY - minY;
        if (extY > 0) {
            const sliceY = minY + extY * 0.06;
            const keep = tris.filter(t => {
                const y0 = verts[t[0]][1], y1 = verts[t[1]][1], y2 = verts[t[2]][1];
                const mn = Math.min(y0, y1, y2), mx = Math.max(y0, y1, y2);
                return !(mn < sliceY && mx - mn > extY * 0.25);
            });
            if (keep.length && keep.length < tris.length) cur = { verts, tris: keep };
        }
    }
    return cur;
}
// --- the portrait -----------------------------------------------------------
const PORTRAIT = 96;   // the finished icon, a strategy-game unit card face
const SS = 2;          // rendered at double size and averaged down

// The paint of every portrait: warm bone-steel, lit from the upper left with
// a pale rim on the silhouette, so the miniature reads on any dark panel.
const ALBEDO = [233, 223, 200];
const RIM = [248, 240, 222];

/**
 * The portrait of one parsed model: an RGBA buffer of PORTRAIT×PORTRAIT with
 * transparent background. The model is turned a quarter for a three-quarter
 * view, lit, and framed like the unit icons of strategy games — the head and
 * shoulders of a standing figure, the whole of a vehicle, monster or ship.
 * @param {{verts: number[][], tris: number[][]}} model
 */
export function renderPortrait(rawModel, unitType, yawAdd = 0, framing = 'auto', tier = 1, zoom = 1, tilt = 0, panY = 0, panX = 0) {
    if (!rawModel || rawModel.verts.length < 3 || !rawModel.tris.length) return null;
    const ship = unitType === 'ship';
    let model = stripBase(rawModel);
    model = stripShipStand(model, ship ? 80 : tier >= 2 ? 40 : 0);
    // Bounds read only the vertices the kept triangles use: vertices of a
    // stripped base still sit in the file and used to drag the frame off
    // the figure (the necron warriors huddled in a corner).
    const used = new Set();
    for (const t of model.tris) for (const i of t) used.add(i);
    if (used.size < 3) return null;
    let box = modelBox(model.verts.filter((v, i) => used.has(i)));
    if (!(box.extX > 0) || !(box.extY > 0) || !(box.extZ > 0)) return null;
    // A standing figure is painted as a portrait, the rest as the whole unit.
    // Judged against the body's own axes, not the longest one: a figure
    // pointing a long weapon forward (warriors) or spreading wings (a
    // saint) is still a figure, and the portrait crop is what makes it read.
    const humanoid = !ship && box.extY >= 0.9 * Math.min(box.extX, box.extZ)
        && box.extY >= 0.45 * Math.max(box.extX, box.extZ);
    // Turn the model so its broadside faces the viewer, then twist a quarter
    // of the way for the classic three-quarter view.
    const baseYaw = (box.extX >= box.extZ) ? 0 : Math.PI / 2;
    const yaw = baseYaw + (humanoid ? 0.42 : 0.5) + (yawAdd || 0);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const ccx = (box.minX + box.maxX) / 2, ccz = (box.minZ + box.maxZ) / 2;
    const verts = model.verts.map(v => {
        const x = v[0] - ccx, z = v[2] - ccz;
        return [x * cy + z * sy, v[1], -x * sy + z * cy];
    });
    box = modelBox(verts.filter((v, i) => used.has(i)));
    const elDeg = Math.max(-85, Math.min(88, (humanoid ? 10 : (ship ? 18 : 22)) + (tilt || 0)));
    const rad = elDeg * Math.PI / 180;
    const cosE = Math.cos(rad), sinE = Math.sin(rad);
    // View from the front, slightly above: x across, y up and tilted back.
    const proj = v => [v[0] - box.minX, (v[1] - box.minY) * cosE - (v[2] - box.minZ) * sinE];
    const depthOf = v => (v[2] - box.minZ) * cosE + (v[1] - box.minY) * sinE;
    const pts = verts.map(proj);
    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    for (const i of used) {
        const p = pts[i];
        if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
        if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
    }
    // The frame: the head and shoulders of a figure, else the whole model.
    // `framing` (set by unit tier, see portraitFraming) may force either:
    // a tier-0 figure stands whole to its feet, a tier-2/3 vehicle whole,
    // a tier-2 ship only its middle half across the frame.
    let wu0, wv0, wu1, wv1;
    const W = maxU - minU, H = maxV - minV;
    const portrait = framing === 'portrait' || (framing === 'auto' && humanoid);
    if (portrait) {
        // The top of the figure down to just below the chest; a very tall
        // figure is framed tighter still, or its head drowns in robe.
        const vh = H * (H > 1.5 * W ? 0.5 : 0.62);
        const top = maxV + H * 0.02;
        // The middle of the upper body, not of the whole bounding box: the
        // median point of the band, so a long weapon or a wing tip cannot
        // drag the centre away from the figure.
        let cu0 = Infinity, cu1 = -Infinity;
        const band = [];
        for (const i of used) {
            const p = pts[i];
            if (p[1] < top - vh || p[1] > top) continue;
            band.push(p[0]);
            if (p[0] < cu0) cu0 = p[0]; if (p[0] > cu1) cu1 = p[0];
        }
        if (!(cu1 > cu0)) { cu0 = minU; cu1 = maxU; }
        band.sort((a2, b2) => a2 - b2);
        const cu = band.length ? band[band.length >> 1] : (cu0 + cu1) / 2;
        // A wide upper body (a saint's wings) must not widen the frame to
        // the whole span: the figure stays the subject and the wings crop.
        let vw = Math.min(Math.max(vh, (cu1 - cu0) * 1.12), vh * 1.12);
        wv0 = top - vw; wv1 = top;
        wu0 = cu - vw / 2; wu1 = cu + vw / 2;
        if (vw > W * 1.3) { // a narrow model: keep it fully inside the frame
            vw = Math.max(W * 1.12, vh);
            wu0 = (minU + maxU) / 2 - vw / 2; wu1 = (minU + maxU) / 2 + vw / 2;
            wv1 = top; wv0 = top - vw;
        }
    } else {
        const margin = 0.06;
        // A heavy ship stands close enough that only its middle half fits
        // the frame; the necron monolith and the sisters' exorcist stand a
        // step closer than the other vehicles do, but still whole.
        let side = Math.max(W, H) * (1 + margin * 2);
        if (framing === 'half') side = Math.max(W * 0.55, H * (1 + margin * 2));
        if (framing === 'close') side = Math.max(W, H) * 1.03;
        const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
        wu0 = cu - side / 2; wu1 = cu + side / 2;
        wv0 = cv - side / 2; wv1 = cv + side / 2;
    }
    let span = Math.max(wu1 - wu0, wv1 - wv0);
    if (!(span > 0)) return null;
    // The tuner's distance: zoom above 1 stands closer (a smaller window
    // around the same centre), below 1 farther away.
    if (zoom !== 1 && Number.isFinite(zoom) && zoom > 0) {
        const cu = (wu0 + wu1) / 2, cv = (wv0 + wv1) / 2, side = span / zoom;
        wu0 = cu - side / 2; wu1 = cu + side / 2;
        wv0 = cv - side / 2; wv1 = cv + side / 2;
        span = side;
    }
    // The tuner's vertical shift: the camera rig rises or sinks and the
    // subject slides down or up in the frame. panY is a fraction of the
    // frame side — positive lifts the camera, so the figure drops.
    if (panY && Number.isFinite(panY)) {
        const dy = panY * span;
        wv0 += dy; wv1 += dy;
    }
    if (panX && Number.isFinite(panX)) {
        const dx = panX * span;
        wu0 += dx; wu1 += dx;
    }
    const S = (PORTRAIT * SS) / span;
    const ou = (PORTRAIT * SS) / 2 - ((wu0 + wu1) / 2) * S;
    const ov = (PORTRAIT * SS) / 2 + ((wv0 + wv1) / 2) * S;
    const toPx = p => [ou + p[0] * S, ov - p[1] * S];

    // The light: upper left of the viewer, and the rim along the silhouette.
    const light = (() => { const v = [-0.42, 0.72, 0.55]; const l = Math.hypot(...v); return v.map(x => x / l); })();
    const viewN = [0, sinE, cosE];
    const faces = [];
    for (const t of model.tris) {
        const a = verts[t[0]], b = verts[t[1]], c = verts[t[2]];
        const ux = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const vx = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let n = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        if (!l) continue;
        n = [n[0] / l, n[1] / l, n[2] / l];
        // OBJ windings disagree: turn the normal toward the viewer.
        if (n[0] * viewN[0] + n[1] * viewN[1] + n[2] * viewN[2] < 0) n = [-n[0], -n[1], -n[2]];
        const lam = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
        const facing = Math.min(1, Math.abs(n[0] * viewN[0] + n[1] * viewN[1] + n[2] * viewN[2]));
        const rim = Math.pow(1 - facing, 2.2) * 0.5;
        faces.push({ t, depth: (depthOf(a) + depthOf(b) + depthOf(c)) / 3, lam, rim });
    }
    faces.sort((f, g) => f.depth - g.depth); // farthest first

    // The supersampled canvas: RGBA, transparent outside the model.
    const N = PORTRAIT * SS;
    const big = new Float32Array(N * N * 4); // r, g, b, a(0..1)
    for (const f of faces) {
        const shade = 0.30 + 0.70 * f.lam;
        const r0 = Math.min(255, ALBEDO[0] * shade * (1 - f.rim) + RIM[0] * f.rim);
        const g0 = Math.min(255, ALBEDO[1] * shade * (1 - f.rim) + RIM[1] * f.rim);
        const b0 = Math.min(255, ALBEDO[2] * shade * (1 - f.rim) + RIM[2] * f.rim);
        const pa = toPx(pts[f.t[0]]), pb = toPx(pts[f.t[1]]), pc = toPx(pts[f.t[2]]);
        const x0 = Math.max(0, Math.floor(Math.min(pa[0], pb[0], pc[0])));
        const x1 = Math.min(N - 1, Math.ceil(Math.max(pa[0], pb[0], pc[0])));
        const y0 = Math.max(0, Math.floor(Math.min(pa[1], pb[1], pc[1])));
        const y1 = Math.min(N - 1, Math.ceil(Math.max(pa[1], pb[1], pc[1])));
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const px = x + 0.5, py = y + 0.5;
                const d1 = (pb[0] - pa[0]) * (py - pa[1]) - (pb[1] - pa[1]) * (px - pa[0]);
                const d2 = (pc[0] - pb[0]) * (py - pb[1]) - (pc[1] - pb[1]) * (px - pb[0]);
                const d3 = (pa[0] - pc[0]) * (py - pc[1]) - (pa[1] - pc[1]) * (px - pc[0]);
                const neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
                const pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
                if (neg && pos) continue;
                const o = (y * N + x) * 4;
                big[o] = r0; big[o + 1] = g0; big[o + 2] = b0; big[o + 3] = 1;
            }
        }
    }
    // Average down to the finished size: colour of the covered samples, alpha
    // by their count — clean edges with no dark fringe.
    const out = Buffer.alloc(PORTRAIT * PORTRAIT * 4);
    for (let y = 0; y < PORTRAIT; y++) {
        for (let x = 0; x < PORTRAIT; x++) {
            let r = 0, g = 0, b = 0, n = 0;
            for (let dy = 0; dy < SS; dy++) {
                for (let dx = 0; dx < SS; dx++) {
                    const o = ((y * SS + dy) * N + (x * SS + dx)) * 4;
                    if (big[o + 3] > 0) { r += big[o]; g += big[o + 1]; b += big[o + 2]; n++; }
                }
            }
            const o = (y * PORTRAIT + x) * 4;
            if (n > 0) {
                out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n); out[o + 2] = Math.round(b / n);
                out[o + 3] = Math.round(255 * n / (SS * SS));
            }
        }
    }
    return out;
}

/** The finished portrait of one unit model by its [folder, file] pair. */
export function unitPortrait(spec, unitType, yawAdd = 0, framing = 'auto', tier = 1, zoom = 1, tilt = 0, panY = 0, panX = 0) {
    const [folder, file] = spec;
    const model = loadModel(path.join(ROOT, folder, file));
    if (!model) return null;
    return renderPortrait(model, unitType, yawAdd, framing, tier, zoom, tilt, panY, panX);
}

// Units whose model file is authored facing away from the viewer, or in
// profile: their portrait yaw is turned so the figure faces the camera
// (a half turn for the back-facing, a quarter turn for the profile ones).
// Audited unit by unit against rendered yaw pairs; the style is unchanged.
export const YAW_ADDS = {
    // Authored facing away: a half turn brings the front to the viewer.
    'имперская-гвардия/гвардейцы': Math.PI,
    'космодесант/космодесант': Math.PI,
    'орки/атакующие-корабли-класса-натиск': Math.PI,
    'орки/килл-круизеры': Math.PI,
    'сестры-битвы/танки-экзорцист': Math.PI,
    'имперская-гвардия/танки-леман-русс': Math.PI,
    'имперская-гвардия/линкоры': Math.PI,
    'империя-тау/танки-рыба-молот': Math.PI,
    'космодесант/скауты': Math.PI,
    'инквизиция/черные-корабли': Math.PI,
    'космодесант-хаоса/отвратительные-тяжелые-крейсеры': Math.PI,
    // Authored in profile with the weapon forward: a quarter turn faces the
    // figure (and its gun) at the viewer instead of across the frame.
    'некроны/воины': -Math.PI / 2,
    'орки/нобзы': -Math.PI / 2,
    'тираниды/гаунты': -Math.PI / 2,
    'тираниды/воины': Math.PI / 2,
    'эльдары/боевые-титаны-класса-варлок': -Math.PI / 2,
    'сестры-битвы/сестры-ренетентии': -Math.PI / 2,
};

/** The file name of a unit's portrait: a hash of faction/unit, like the card art. */
export function portraitFile(factionId, unitId) {
    return path.join(ICON_DIR, crypto.createHash('md5').update(factionId + '/' + unitId).digest('hex') + '.png');
}

// The printed type of every unit ('ground' | 'ship'), read from FSData.js —
// the same data the board asks when it loads a miniature.
export function unitTypes() {
    const ctx = { console };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fs', 'FSData.js'), 'utf8'), ctx);
    const data = vm.runInContext('FS_DATA', ctx);
    const types = {};
    for (const f of (data && data.factions) || []) {
        for (const u of f.units || []) types[f.id + '/' + u.id] = u.type === 'ship' ? 'ship' : 'ground';
    }
    return types;
}

/** The tier (kl) of every unit, read from FSData.js like the types. */
let tiersCache = null;
export function unitTiers() {
    if (tiersCache) return tiersCache;
    const ctx = { console };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fs', 'FSData.js'), 'utf8'), ctx);
    const data = vm.runInContext('FS_DATA', ctx);
    const tiers = {};
    for (const f of (data && data.factions) || []) {
        for (const u of f.units || []) tiers[f.id + '/' + u.id] = u.kl;
    }
    tiersCache = tiers;
    return tiers;
}

/** The frame shape of a portrait, by tier: ground — circle, square,
 * hexagon, cross; ships — a triangle by weight (apex up for the light
 * hulls, apex down for the heavy ones). */
export function shapeFor(unitType, tier) {
    if (unitType === 'ship') return tier === 0 ? 'trap' : tier === 2 ? 'pent' : tier >= 3 ? 'tri-down' : 'tri-up';
    return tier === 0 ? 'circle' : tier === 2 ? 'hexagon' : tier === 3 ? 'cross' : 'square';
}

/** Clips a portrait buffer to its tier frame shape: a one-pixel feathered
 * alpha edge, so the bone paint ends where the frame ends. */
export function applyFrameMask(buf, shape) {
    if (!buf || !shape) return buf;
    const S = 96, cx = S / 2, cy = S / 2, R = 46;
    const boxSD = (x, y, hw, hh) => {
        const dx = Math.abs(x - cx) - hw, dy = Math.abs(y - cy) - hh;
        return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
    };
    const polySD = (poly, x, y) => {
        let minD = Infinity, pos = true, neg = true;
        for (let i = 0; i < poly.length; i++) {
            const x1 = poly[i][0], y1 = poly[i][1];
            const x2 = poly[(i + 1) % poly.length][0], y2 = poly[(i + 1) % poly.length][1];
            const ex = x2 - x1, ey = y2 - y1;
            const len2 = ex * ex + ey * ey || 1;
            let t = ((x - x1) * ex + (y - y1) * ey) / len2;
            t = Math.max(0, Math.min(1, t));
            minD = Math.min(minD, Math.hypot(x - (x1 + ex * t), y - (y1 + ey * t)));
            const cross = ex * (y - y1) - ey * (x - x1);
            if (cross < 0) pos = false;
            if (cross > 0) neg = false;
        }
        return (pos || neg) ? -minD : minD;
    };
    const HEX = [[48, 2], [87.8, 25], [87.8, 71], [48, 94], [8.2, 71], [8.2, 25]];
    const TRI_UP = [[48, 2], [94, 94], [2, 94]];
    const TRI_DOWN = [[48, 94], [94, 2], [2, 2]];
    // The fleet frames the owner drew for a trial: a trapezoid wide at the
    // top (tier 0) and a pentagon pointed down (tier 2).
    const TRAP = [[2, 23], [94, 23], [78, 73], [18, 73]];
    const PENT = [[2, 23], [94, 23], [94, 52], [48, 73], [2, 52]];
    const sdOf = (x, y) => {
        if (shape === 'circle') return Math.hypot(x - cx, y - cy) - R;
        if (shape === 'hexagon') return polySD(HEX, x, y);
        if (shape === 'tri-up') return polySD(TRI_UP, x, y);
        if (shape === 'tri-down') return polySD(TRI_DOWN, x, y);
        if (shape === 'trap') return polySD(TRAP, x, y);
        if (shape === 'pent') return polySD(PENT, x, y);
        if (shape === 'rect') return boxSD(x, y, R, 21); // the factory's wide banner
        if (shape === 'cross') return Math.min(boxSD(x, y, 26, R), boxSD(x, y, R, 26));
        return boxSD(x, y, R, R); // square
    };
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            const sd = sdOf(x + 0.5, y + 0.5);
            const cov = Math.min(1, Math.max(0, 0.5 - sd));
            const idx = (y * S + x) * 4;
            let a = buf[idx + 3] * cov;
            // The frame's own rim: a bone edge hugging the shape from inside.
            if (sd <= 0 && sd >= -5 && cov > 0) {
                const t = Math.min(1, Math.max(0, 1 + sd / 5));
                buf[idx] = buf[idx] * (1 - t) + 233 * t;
                buf[idx + 1] = buf[idx + 1] * (1 - t) + 223 * t;
                buf[idx + 2] = buf[idx + 2] * (1 - t) + 200 * t;
                a = Math.max(a, 255 * t * cov);
            }
            buf[idx + 3] = Math.round(a);
        }
    }
    return buf;
}

/**
 * How far the camera stands for a unit, by its tier: tier 0 troops stand
 * whole, to their feet, and tier 0 ships whole from afar; tier 1 figures
 * keep the close portrait, head to waist; tier 2 vehicles stand whole and
 * tier 2 ships close enough that only the middle half crosses the frame;
 * a tier 3 titan stands whole — except the necron monolith and the
 * sisters' exorcist a step closer, and the C'tan and the Living Saint,
 * being figures and not engines, keep the close portrait.
 */
export function portraitFraming(key, unitType) {
    const kl = unitTiers()[key];
    if (unitType === 'ship') return kl >= 2 ? 'half' : 'full';
    if (key === 'некроны/монолиты' || key === 'сестры-битвы/танки-экзорцист') return 'close';
    if (kl === 0 || kl === 2) return 'full';
    if (kl === 3) return (key === 'некроны/ктан' || key === 'сестры-битвы/живая-святая') ? 'portrait' : 'full';
    return 'auto'; // tier 1 (and anything unlisted): the figure decides
}

// Hand corrections from the in-game icon tuner (lobby test mode «Иконки
// юнитов»): the owner turns each miniature, picks its framing and distance
// there and sends the exported JSON file; its `units` map lands here as
// { yaw (extra degrees over the base turn), framing, zoom, tilt }. Empty
// until then — every portrait then renders exactly from the base below.
// Fields per unit: yaw (model turn, deg), azim (camera orbit from the
// portrait front, deg — folds into the portrait turn), tilt (camera
// elevation delta over the portrait base, deg), zoom (distance multiplier),
// panX/panY (frame shift, fraction of the frame side), framing. The
// export prunes defaults (0 / 1 / 'auto'), so absence means the base pose.
export const TUNER_OVERRIDES = {
    'адептус-механикус/боевые-ковчеги': { tilt: -12.8, azim: -154.5, panX: -0.052, panY: -0.059, zoom: 0.5 },
    'адептус-механикус/катафроны': { azim: -150.1, panX: -0.011, panY: -0.094, zoom: 0.5 },
    'адептус-механикус/крепкие-крейсеры': { tilt: -13.4, azim: -91.9, panX: 0.011, panY: -0.027, zoom: 0.75 },
    'адептус-механикус/онагры': { tilt: -15.7, azim: -156.8, panX: -0.084, panY: 0.004 },
    'адептус-механикус/скитарии': { tilt: -0.6, azim: -5.1, panX: -0.09, panY: 0.042 },
    'адептус-механикус/тяжелые-титаны': { tilt: -3.2, azim: -1, panX: -0.017, panY: 0.057 },
    'империя-тау/бронекостюмы': { tilt: 0.6, azim: -98.2, panX: 0.021, panY: -0.011 },
    'империя-тау/бронекостюмы-превосходство': { tilt: -1.9, azim: 83.5, panX: -0.05, panY: 0.048 },
    'империя-тау/воины-огня': { tilt: 1.6, azim: -19.5, panX: -0.047, panY: 0.046 },
    'империя-тау/крейсеры-защитник': { tilt: 1.6, panY: -0.027, zoom: 0.8 },
    'империя-тау/линкоры-хранитель': { tilt: -6.7, azim: 5.1, panX: 0.07, panY: -0.083, zoom: 0.5 },
    'империя-тау/танки-рыба-молот': { tilt: 5.5, azim: 20.5, panX: -0.031, panY: 0.023, zoom: 0.8 },
    'имперская-гвардия/гвардейцы': { tilt: -11.7, azim: 4.8, panX: -0.065, panY: 0.097 },
    'имперская-гвардия/крейсеры': { tilt: -8.7, azim: -9.3 },
    'имперская-гвардия/линкоры': { tilt: -16.3, azim: 32.7, zoom: 0.5 },
    'имперская-гвардия/огрины': { azim: -6.2, zoom: 0.65, panX: 0.028, panY: -0.067, tilt: -7.6 },
    'имперская-гвардия/танки-леман-русс': { tilt: -21.8, azim: 105.5, zoom: 0.75 },
    'имперская-гвардия/титаны': { tilt: -1, azim: -89.9, zoom: 0.75 },
    'инквизиция/вилькирии': { tilt: -13.8, azim: -90.6, panX: -0.042, panY: -0.047 },
    'инквизиция/инквизиторские-крейсеры': { tilt: -13.8, azim: -80.3, panX: -0.025, panY: -0.054, zoom: 0.8 },
    'инквизиция/инквизиторские-штурмовики': { tilt: -1.9, azim: -37.4, panX: 0.023, panY: 0.034 },
    'инквизиция/караул-смерти': { tilt: 2.2, azim: -6.1, panX: -0.036, panY: -0.066, zoom: 0.7 },
    'инквизиция/рыцари-немезиды': { tilt: -0.4, azim: -2.9, panX: 0.005, panY: 0.066, zoom: 1.4 },
    'инквизиция/черные-корабли': { tilt: -15.3, azim: 26.9, panX: -0.065, panY: 0.004, zoom: 0.5 },
    'космодесант-хаоса/космодесант-хаоса': { tilt: 1.2, azim: -7.4, panX: 0.014, panY: -0.152, zoom: 0.6 },
    'космодесант-хаоса/культисты': { tilt: -1.3, azim: -89.3, panX: 0.045, panY: 0.023 },
    'космодесант-хаоса/отвратительные-тяжелые-крейсеры': { tilt: -17.4, azim: 33.9, panX: -0.043, panY: -0.048, zoom: 0.5 },
    'космодесант-хаоса/титаны-хаоса-класса-налетчик': { tilt: -2.9, azim: -98.2, panX: -0.005, panY: 0.051 },
    'космодесант-хаоса/хелбруты': { panX: -0.061, panY: 0.021 },
    'космодесант-хаоса/эсминцы-класса-иконоборец': { tilt: -11.2, azim: -89.9, panX: 0.006, panY: -0.014, zoom: 0.75 },
    'космодесант/боевые-баржи': { tilt: -14.4, azim: -94.1, panX: 0.014, panY: -0.018, zoom: 0.5 },
    'космодесант/ленд-рейдеры': { tilt: -11.5, azim: -82.2, panX: 0.009, panY: 0.005 },
    'космодесант/скауты': { tilt: 5.8, azim: 94.7, panX: -0.032, panY: 0.136 },
    'космодесант/титаны-класса-варлорд': { tilt: -0.3, azim: -4.2, panX: -0.076, panY: 0.032 },
    'космодесант/ударные-крейсера': { tilt: -21.4, azim: 173.8, panX: 0.005, panY: -0.003, zoom: 0.65 },
    'некроны/бессмертные': { tilt: 10.3, panX: -0.039, panY: -0.126, zoom: 0.8 },
    'некроны/воины': { tilt: 11, azim: -2.6, zoom: 0.95 },
    'некроны/корабли-гробницы': { tilt: 3.9, azim: -73.3, panX: 0.004, panY: -0.046, zoom: 0.5 },
    'некроны/крейсеры-жнец': { tilt: 4.8, azim: -87.3, zoom: 1.12, panX: 0.204, panY: -0.18 },
    'некроны/ктан': { tilt: 2.6, azim: -98.2, panX: -0.007, panY: -0.169 },
    'некроны/монолиты': { zoom: 0.75 },
    'орки/атакующие-корабли-класса-натиск': { tilt: -13.4, azim: 36.2, panX: 0.009, panY: -0.065 },
    'орки/бойзы': { tilt: -1.3, azim: -179.2, panX: 0.067, panY: 0.023 },
    'орки/гарганты': { tilt: -6.1, azim: -105.9, panX: -0.003, panY: -0.014, zoom: 0.8 },
    'орки/килл-круизеры': { tilt: -8, azim: -89.6, panX: -0.005, panY: -0.037, zoom: 0.5 },
    'орки/нобзы': { tilt: -0.3, azim: 139.2, panX: -0.014, panY: -0.294, zoom: 1.05 },
    'сестры-битвы/гранд-крейсеры-месть': { tilt: -10.6, azim: -169.9, panX: 0.006, panY: -0.089, zoom: 0.5 },
    'сестры-битвы/живая-святая': { tilt: -4.2, azim: -11.2, panX: 0.04, panY: -0.563 },
    'сестры-битвы/легкие-крейсеры-непокорный': { tilt: -13.4, azim: -76.2, panX: -0.011, panY: -0.072, zoom: 0.75 },
    'сестры-битвы/сестры-битвы': { tilt: 0.6, azim: -1.9, panX: -0.034, panY: -0.011, zoom: 0.75 },
    'сестры-битвы/сестры-ренетентии': { tilt: -0.3, azim: -64.3, panX: -0.052, panY: 0.007, zoom: 1.75 },
    'сестры-битвы/танки-экзорцист': { tilt: 2.2, azim: 95.1, panX: 0.013, panY: -0.039, zoom: 0.7 },
    'темные-эльдары/ведьмы': { tilt: -2.5, azim: -2.8, panX: -0.027, panY: -0.045, zoom: 0.8 },
    'темные-эльдары/гаснущие-солнца': { tilt: -10.2, azim: -152.9, panX: 0.045, panY: -0.09, zoom: 0.5 },
    'темные-эльдары/каббалиты-воины': { tilt: -1, azim: -10.9, panX: -0.191, panY: 0.017 },
    'темные-эльдары/крейсеры-пыток': { tilt: -6.4, azim: -79.3, panX: -0.013, panY: -0.039, zoom: 0.75 },
    'темные-эльдары/опустошители': { tilt: 1.3, azim: -71, panX: -0.019, panY: -0.088 },
    'тираниды/био-титаны': { tilt: -5.8, azim: 21.4, panX: -0.085, panY: 0.031 },
    'тираниды/воины': { tilt: 1, azim: -57, panX: -0.058, panY: -0.097, zoom: 0.7 },
    'тираниды/гаунты': { tilt: 2.8, azim: 79.4, panX: -0.072, zoom: 0.85 },
    'тираниды/карнифексы': { tilt: -0.6, azim: -75.2, panX: 0.077, panY: -0.016 },
    'тираниды/корабли-ульи': { tilt: -13.7, azim: -142, zoom: 0.5 },
    'тираниды/пожиратели': { tilt: -8.6, azim: -77.1, panX: 0.04, panY: -0.003, zoom: 0.75 },
    'эльдары/боевые-титаны-класса-варлок': { tilt: -6.7, azim: -6, panX: -0.071, panY: 0.159, zoom: 1.35 },
    'эльдары/гравитанки-сокол': { tilt: -5.1, azim: 89.3, panX: -0.03, panY: -0.031, zoom: 0.9 },
    'эльдары/исследователи-пустоты': { tilt: -3.8, azim: -1.6, panX: -0.035, panY: -0.049, zoom: 0.6 },
    'эльдары/призрачные-стражи': { tilt: 5, azim: 45.1, panX: 0.003, panY: -0.166, zoom: 0.5 },
    'эльдары/фрегаты-класса-хелебор': { tilt: -4.1, azim: -79, panX: 0.006, panY: -0.053, zoom: 0.65 },
};

/** The stance the portraits ship with before any tuner correction: the
 * audited yaw turns and the tier framing. */
export function basePortraitParams(key, unitType) {
    return {
        yaw: YAW_ADDS[key] || 0,
        framing: portraitFraming(key, unitType),
        tier: unitTiers()[key],
        zoom: 1,
        tilt: 0,
    };
}

/** The full stance of one portrait: base plus the tuner's corrections. */
export function portraitParams(key, unitType) {
    const p = basePortraitParams(key, unitType);
    const o = TUNER_OVERRIDES[key] || {};
    return {
        yaw: p.yaw + ((Number.isFinite(o.yaw) ? o.yaw : 0) + (Number.isFinite(o.azim) ? o.azim : 0)) * Math.PI / 180,
        framing: o.framing || p.framing,
        tier: p.tier,
        zoom: Number.isFinite(o.zoom) && o.zoom > 0 ? o.zoom : 1,
        tilt: Number.isFinite(o.tilt) ? o.tilt : 0,
        panY: Number.isFinite(o.panY) ? o.panY : 0,
        panX: Number.isFinite(o.panX) ? o.panX : 0,
    };
}

/** The portrait's own start turn as the painter computes it — broadside by
 * the stand-stripped model's extents, plus the twist, plus the audited
 * base turn — and the painter's humanoid verdict. The tuning module
 * carries both so the in-game stage never re-derives them from the raw
 * bounds, whose base plate can tip the broadside a quarter turn away
 * from the painter (the Ogryn stood sideways on stage while his portrait
 * faced the camera). */
export function portraitStart(spec, unitType, key) {
    const [folder, file] = spec;
    const rawModel = loadModel(path.join(ROOT, folder, file));
    if (!rawModel || rawModel.verts.length < 3 || !rawModel.tris.length) return null;
    const P = basePortraitParams(key, unitType);
    const ship = unitType === 'ship';
    let model = stripBase(rawModel);
    model = stripShipStand(model, ship ? 80 : P.tier >= 2 ? 40 : 0);
    const used = new Set();
    for (const t of model.tris) for (const i of t) used.add(i);
    if (used.size < 3) return null;
    const box = modelBox(model.verts.filter((v, i) => used.has(i)));
    if (!(box.extX > 0) || !(box.extY > 0) || !(box.extZ > 0)) return null;
    const humanoid = !ship && box.extY >= 0.9 * Math.min(box.extX, box.extZ)
        && box.extY >= 0.45 * Math.max(box.extX, box.extZ);
    const baseYaw = (box.extX >= box.extZ) ? 0 : Math.PI / 2;
    const yaw0 = baseYaw + (humanoid ? 0.42 : 0.5) + (YAW_ADDS[key] || 0);
    // The stripped hull in the loader's normalised units (largest side 36
    // for ships, 27 on foot), and how high the stripped-away stand/base
    // lifts it: the stage frames and aims by these, not by the raw bounds
    // that include the stand — a cruiser's stand is a third of its height,
    // and aiming by the raw box put the hull low in the final portrait.
    const rawBox = modelBox(rawModel.verts);
    const loaderScale = (ship ? 36 : 27) / Math.max(rawBox.extX, rawBox.extY, rawBox.extZ);
    const ext = [box.extX, box.extY, box.extZ].map(v => Math.round(v * loaderScale * 100) / 100);
    const hullY0 = Math.round((box.minY - rawBox.minY) * loaderScale * 100) / 100;
    return { startYaw: Math.round(yaw0 * 180 / Math.PI * 10) / 10, humanoid, ext, hullY0 };
}

/** Every unit of every faction: key -> { src, img, portrait buffer }. */
/** The structure portraits: one model per kind for every faction (the
 * board's STRUCTURE_MODELS), framed whole — the city in a triangle, the
 * factory in a wide rectangle, the bastion in a square. */
export const STRUCTURE_PORTRAITS = {
    city: { spec: ['Warhammer/', 'Город.obj'], shape: 'tri-up', yaw: 0 },
    factory: { spec: ['Warhammer/', 'фабрика.obj'], shape: 'rect', yaw: 0 },
    bastion: { spec: ['Warhammer/', 'Бастион.obj'], shape: 'square', yaw: 0 },
};

export function generateAll() {
    const models = factionUnitModels();
    const types = unitTypes();
    const out = {};
    const starts = {};
    const missing = [];
    for (const [factionId, units] of Object.entries(models)) {
        for (const [unitId, spec] of Object.entries(units)) {
            const unitType = types[factionId + '/' + unitId] || 'ground';
            let portrait = null;
            const P = portraitParams(factionId + '/' + unitId, unitType);
            try { portrait = unitPortrait(spec, unitType, P.yaw, P.framing, P.tier, P.zoom, P.tilt, P.panY, P.panX); } catch (e) { portrait = null; }
            if (portrait) portrait = applyFrameMask(portrait, shapeFor(unitType, P.tier));
            if (!portrait) { missing.push(factionId + '/' + unitId + ' (' + spec[1] + ')'); continue; }
            starts[factionId + '/' + unitId] = portraitStart(spec, unitType, factionId + '/' + unitId);
            out[factionId + '/' + unitId] = { src: spec[1], img: portraitFile(factionId, unitId).split(path.sep).join('/'), portrait };
        }
    }
    for (const [type, sp] of Object.entries(STRUCTURE_PORTRAITS)) {
        const key = 'structure/' + type;
        let portrait = null;
        try { portrait = unitPortrait(sp.spec, 'ground', sp.yaw || 0, 'full', 1, 1, 0); } catch (e) { portrait = null; }
        if (portrait) portrait = applyFrameMask(portrait, sp.shape);
        if (!portrait) { missing.push(key + ' (' + sp.spec[1] + ')'); continue; }
        out[key] = { src: sp.spec[1], img: portraitFile('structure', type).split(path.sep).join('/'), portrait, frame: sp.shape };
    }
    return { icons: out, missing, starts };
}

function renderTuningModule(icons, types, starts) {
    const lines = [];
    lines.push('// FSUnitIconTuning.js — GENERATED by tools/fs-unit-icons.mjs.');
    lines.push('// The base stance of every unit portrait — the audited yaw turn');
    lines.push('// in degrees over the camera start, and the framing by tier —');
    lines.push('// as the in-game icon tuner (lobby test mode) reads it for its');
    lines.push('// preview. Corrections live in TUNER_OVERRIDES of the generator,');
    lines.push('// never here. Do not edit by hand: run');
    lines.push('// `node tools/fs-unit-icons.mjs` again.');
    lines.push('/** @satisfies {Record<string, any>} */');
    lines.push('const FS_ICON_TUNING_BASE = {');
    for (const key of Object.keys(icons).sort((a, b) => a.localeCompare(b, 'ru'))) {
        if (key.startsWith('structure/')) continue; // structures have no tuner stance
        const p = basePortraitParams(key, types[key] || 'ground');
        const yawDeg = Math.round(p.yaw * 180 / Math.PI * 10) / 10;
        const st = (starts && starts[key]) || null;
        lines.push('    ' + JSON.stringify(key) + ': { yaw: ' + yawDeg + ', framing: ' + JSON.stringify(p.framing) + ', tier: ' + p.tier + ', shape: ' + JSON.stringify(shapeFor(types[key] || 'ground', p.tier)) + (st ? ', startYaw: ' + st.startYaw + ', humanoid: ' + !!st.humanoid + ', ext: [' + st.ext.join(',') + '], hullY0: ' + st.hullY0 : '') + ' },');
    }
    lines.push('};');
    lines.push('');
    return lines.join('\n');
}

function renderModule(icons) {
    const lines = [];
    lines.push('// FSUnitIconData.js — GENERATED by tools/fs-unit-icons.mjs from the');
    lines.push('// Warhammer/ models the board loads (FSView.FACTION_UNIT_MODELS).');
    lines.push('// Do not edit by hand: run `node tools/fs-unit-icons.mjs` again.');
    lines.push('//');
    lines.push('// Every entry is a painted portrait of the unit\'s own miniature,');
    lines.push('// rendered the way strategy games draw their unit icons: lit,');
    lines.push('// shaded, transparent PNG under docs/forbidden-stars/unit-icons/.');
    lines.push('// src is the model file it was rendered from. A unit without an');
    lines.push('// entry keeps its hand-drawn glyph in FSIcons.js.');
    lines.push('/** @satisfies {Record<string, any>} */');
    lines.push('const FS_UNIT_ICON_DATA = {');
    for (const key of Object.keys(icons).sort((a, b) => a.localeCompare(b, 'ru'))) {
        const e = icons[key];
        lines.push('    ' + JSON.stringify(key) + ': { src: ' + JSON.stringify(e.src) + ', img: ' + JSON.stringify(e.img) + (e.frame ? ', frame: ' + JSON.stringify(e.frame) : '') + ' },');
    }
    lines.push('};');
    lines.push('');
    return lines.join('\n');
}

// --- PNG encoding -----------------------------------------------------------
export function encodePng(buf, W, H) {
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

// A tiny RGBA painter for the sheets, plus 3×5 digits to number the cells.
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
    const disc = (cx, cy, rr, [r, g, b], alpha, ring) => {
        const X = ox + cx * scale, Y = oy + cy * scale, R = rr * scale;
        for (let y = Math.floor(Y - R - 1); y <= Math.ceil(Y + R + 1); y++) {
            for (let x = Math.floor(X - R - 1); x <= Math.ceil(X + R + 1); x++) {
                const d = Math.hypot(x + 0.5 - X, y + 0.5 - Y);
                if (ring) {
                    const t = ring * scale / 2;
                    if (Math.abs(d - R) <= t + 0.5) setPx(x, y, r, g, b, alpha * Math.min(1, t + 0.5 - Math.abs(d - R)));
                } else if (d <= R) {
                    setPx(x, y, r, g, b, alpha * Math.min(1, R - d + 0.5));
                }
            }
        }
    };
    for (const part of parts) {
        if (part.t === 'c') disc(part.x, part.y, part.r, colorOf(part), part.alpha == null ? 1 : part.alpha, part.ring);
    }
}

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

// Blend one finished portrait RGBA buffer onto the sheet at (ox, oy), size px.
function blit(buf, W, H, portrait, ox, oy, size) {
    const k = PORTRAIT / size;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const sx = Math.min(PORTRAIT - 1, Math.floor(x * k)), sy = Math.min(PORTRAIT - 1, Math.floor(y * k));
            const s = (sy * PORTRAIT + sx) * 4;
            const a = portrait[s + 3] / 255;
            if (a <= 0) continue;
            const px = ox + x, py = oy + y;
            if (px < 0 || py < 0 || px >= W || py >= H) continue;
            const o = (py * W + px) * 4;
            const na = a + (buf[o + 3] / 255) * (1 - a);
            if (na <= 0) continue;
            buf[o] = (portrait[s] * a + buf[o] * (buf[o + 3] / 255) * (1 - a)) / na;
            buf[o + 1] = (portrait[s + 1] * a + buf[o + 1] * (buf[o + 3] / 255) * (1 - a)) / na;
            buf[o + 2] = (portrait[s + 2] * a + buf[o + 2] * (buf[o + 3] / 255) * (1 - a)) / na;
            buf[o + 3] = Math.round(na * 255);
        }
    }
}

/**
 * A contact sheet of every generated portrait on a dark badge, numbered in
 * the order of FACTION_UNIT_MODELS — enough to judge all of them at once.
 */
function renderSheet(icons, file) {
    const units = Object.keys(icons).sort((a, b) => a.localeCompare(b, 'ru'));
    const COLS = 6, CELL = 108, PAD = 6;
    const rows = Math.ceil(units.length / COLS);
    const W = COLS * CELL, H = rows * (CELL + 10);
    const buf = Buffer.alloc(W * H * 4);
    const badge = [{ t: 'c', x: 16, y: 16, r: 15.2, fill: '#0b1117', alpha: .94 },
        { t: 'c', x: 16, y: 16, r: 14.7, fill: 'none', ring: 1.25, stroke: 'main' }];
    units.forEach((key, i) => {
        const ox = (i % COLS) * CELL + PAD, oy = Math.floor(i / COLS) * (CELL + 10) + PAD;
        const size = CELL - PAD * 2 - 8;
        paintParts(buf, W, H, ox, oy, size / 32, badge, p => hex(p.fill === 'main' ? '#d8b873' : p.fill));
        blit(buf, W, H, icons[key].portrait, ox + 2, oy + 2, size - 4);
        drawNumber(buf, W, H, ox + 2, oy + size - 8, i, [200, 210, 220]);
    });
    fs.writeFileSync(file, encodePng(buf, W, H));
    return units;
}

/**
 * The raw models of every unit, shaded — the reference to compare the
 * portraits against. Same order and numbering as the icon sheet.
 */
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
        const model = loadModel(path.join(ROOT, spec[0], spec[1]));
        paintParts(buf, W, H, cx, cy, SCALE, [{ t: 'c', x: 16, y: 16, r: 15.2, fill: '#141c26' }], p => hex(p.fill));
        if (!model) { drawNumber(buf, W, H, cx + 2, cy + 2, i, [220, 120, 120]); continue; }
        const box = modelBox(model.verts);
        const elDeg = 20;
        const rad = elDeg * Math.PI / 180;
        const useX = box.extX >= box.extZ;
        const proj = v => {
            const u = useX ? v[0] - box.minX : v[2] - box.minZ;
            const d = useX ? v[2] - box.minZ : v[0] - box.minX;
            const y = v[1] - box.minY;
            return [u, y * Math.cos(rad) - d * Math.sin(rad)];
        };
        const depthOf = v => (useX ? v[2] - box.minZ : v[0] - box.minX) * Math.cos(rad) + (v[1] - box.minY) * Math.sin(rad);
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
        const light = [-0.42, 0.72, 0.55];
        const viewN = [0, Math.sin(rad), Math.cos(rad)];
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
            faces.push({ t, depth: (depthOf(a) + depthOf(b) + depthOf(c)) / 3, lam: Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) });
        }
        faces.sort((f, g) => f.depth - g.depth);
        for (const f of faces) {
            const pts = f.t.map(vi => {
                const p = proj(model.verts[vi]);
                return [ou + p[0] * S * SCALE, ov - p[1] * S * SCALE];
            });
            const shade = 0.35 + 0.65 * f.lam;
            fillTriangle(buf, W, H, pts, [207 * shade, 216 * shade, 226 * shade], 1);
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

// --- one unit, large: the raw model and its portrait side by side ------------
function renderDebug(pairs, file) {
    const CELL = 128, GAP = 12;
    const W = CELL * 2 + GAP + 8;
    const H = pairs.length * (CELL + GAP) + 8;
    const buf = Buffer.alloc(W * H * 4);
    const models = factionUnitModels();
    pairs.forEach((key, i) => {
        const [factionId, unitId] = key.split('/');
        const spec = models[factionId] && models[factionId][unitId];
        const top = i * (CELL + GAP) + 4;
        const model = spec ? loadModel(path.join(ROOT, spec[0], spec[1])) : null;
        // The portrait on its badge, right cell.
        if (model) {
            const unitType = /крейсер|корабл|линкор|фрегат/i.test(unitId) ? 'ship' : 'ground';
            const portrait = renderPortrait(model, unitType);
            const badge = [{ t: 'c', x: 16, y: 16, r: 15.2, fill: '#0b1117', alpha: .94 },
                { t: 'c', x: 16, y: 16, r: 14.7, fill: 'none', ring: 1.25, stroke: 'main' }];
            paintParts(buf, W, H, 4 + CELL + GAP, top, (CELL - 8) / 32, badge, p => hex(p.fill === 'main' ? '#d8b873' : p.fill));
            if (portrait) blit(buf, W, H, portrait, 4 + CELL + GAP + 4, top + 4, CELL - 16);
        }
        // The raw model, shaded, left cell.
        paintParts(buf, W, H, 4, top, (CELL - 8) / 32, [{ t: 'c', x: 16, y: 16, r: 15.2, fill: '#141c26' }], p => hex(p.fill));
        if (model) {
            const box = modelBox(model.verts);
            const elDeg = 20;
            const rad = elDeg * Math.PI / 180;
            const useX = box.extX >= box.extZ;
            const proj = v => {
                const u = useX ? v[0] - box.minX : v[2] - box.minZ;
                const d = useX ? v[2] - box.minZ : v[0] - box.minX;
                const y = v[1] - box.minY;
                return [u, y * Math.cos(rad) - d * Math.sin(rad)];
            };
            const depthOf = v => (useX ? v[2] - box.minZ : v[0] - box.minX) * Math.cos(rad) + (v[1] - box.minY) * Math.sin(rad);
            let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
            for (const v of model.verts) {
                const p = proj(v);
                if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
                if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
            }
            const w = maxU - minU, h = maxV - minV;
            const span = Math.max(w, h) || 1;
            const S = (CELL - 20) / span;
            const ou = 4 + (CELL - w * S) / 2 - minU * S;
            const ov = top + (CELL + h * S) / 2 + minV * S;
            const light = [-0.42, 0.72, 0.55];
            const viewN = [0, Math.sin(rad), Math.cos(rad)];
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
                faces.push({ t, depth: (depthOf(a) + depthOf(b) + depthOf(c)) / 3, lam: Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) });
            }
            faces.sort((f, g) => f.depth - g.depth);
            for (const f of faces) {
                const pts = f.t.map(vi => {
                    const p = proj(model.verts[vi]);
                    return [ou + p[0] * S, ov - p[1] * S];
                });
                const shade = 0.35 + 0.65 * f.lam;
                fillTriangle(buf, W, H, pts, [207 * shade, 216 * shade, 226 * shade], 1);
            }
        }
    });
    fs.writeFileSync(file, encodePng(buf, W, H));
}

// --- main -------------------------------------------------------------------
if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
    const check = process.argv.includes('--check');
    const sheetAt = process.argv.indexOf('--sheet');
    const { icons, missing, starts } = generateAll();
    const count = Object.keys(icons).length;
    if (missing.length) {
        console.log('  без модели остаются рисованными: ' + missing.join(', '));
    }
    const text = renderModule(icons);
    const tuningText = renderTuningModule(icons, unitTypes(), starts);
    let stale = 0;
    if (check) {
        const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
        if (old !== text) stale++;
        const oldTuning = fs.existsSync(TUNING_OUT) ? fs.readFileSync(TUNING_OUT, 'utf8') : '';
        if (oldTuning !== tuningText) stale++;
        for (const [key, e] of Object.entries(icons)) {
            const full = path.join(ROOT, e.img);
            if (!fs.existsSync(full) || !fs.readFileSync(full).equals(encodePng(e.portrait, PORTRAIT, PORTRAIT))) { stale++; }
        }
        if (stale) {
            console.error('иконки отрядов устарели — запустите: node tools/fs-unit-icons.mjs');
            process.exit(1);
        }
        console.log('  портреты отрядов: ' + count + ' актуальны');
    } else {
        fs.mkdirSync(path.join(ROOT, ICON_DIR), { recursive: true });
        // The icons are fully generated: a file that no unit claims anymore goes.
        const keep = new Set(Object.values(icons).map(e => path.basename(e.img)));
        const dir = path.join(ROOT, ICON_DIR);
        if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) {
            if (f.endsWith('.png') && !keep.has(f)) fs.unlinkSync(path.join(dir, f));
        }
        let written = 0;
        for (const e of Object.values(icons)) {
            const full = path.join(ROOT, e.img);
            const png = encodePng(e.portrait, PORTRAIT, PORTRAIT);
            if (!fs.existsSync(full) || !fs.readFileSync(full).equals(png)) { fs.writeFileSync(full, png); written++; }
        }
        fs.writeFileSync(OUT, text);
        fs.writeFileSync(TUNING_OUT, tuningText);
        console.log('  портреты отрядов: ' + count + ' готовы (' + written + ' обновлено), манифест в js/fs/FSUnitIconData.js');
    }
    if (sheetAt > 0 && process.argv[sheetAt + 1]) {
        const units = renderSheet(icons, process.argv[sheetAt + 1]);
        console.log('  лист иконок: ' + process.argv[sheetAt + 1]);
        units.forEach((u, i) => console.log('    ' + String(i).padStart(2) + ' ' + u));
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
