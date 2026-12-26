// FSIconRender.js — the portrait painter in the browser: a faithful port of
// tools/fs-unit-icons.mjs (OBJ/Unity parsing, stand stripping, tier framing,
// bone shading, supersampling, tier frame mask), so the icon tuner can show
// the exact final portrait on the owner's machine. The generator remains the
// source of the shipped PNGs — keep the two in sync when either changes.
const FSIconRender = (() => {
    const PORTRAIT = 96;   // the finished icon, as in the generator
    const SS = 2;          // rendered at double size and averaged down
    const ALBEDO = [233, 223, 200];
    const RIM = [248, 240, 222];

function parseObj(text) {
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

function stripBase(model) {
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

function stripShipStand(model, sparseLimit = 0) {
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

function shapeFor(unitType, tier) {
    if (unitType === 'ship') return tier === 0 ? 'trap' : tier === 2 ? 'pent' : tier >= 3 ? 'tri-down' : 'tri-up';
    return tier === 0 ? 'circle' : tier === 2 ? 'hexagon' : tier === 3 ? 'cross' : 'square';
}

function applyFrameMask(buf, shape) {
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
        if (shape === 'rect') return boxSD(x, y, R, 21);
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
                buf[idx] = Math.floor(buf[idx] * (1 - t) + 233 * t);
                buf[idx + 1] = Math.floor(buf[idx + 1] * (1 - t) + 223 * t);
                buf[idx + 2] = Math.floor(buf[idx + 2] * (1 - t) + 200 * t);
                a = Math.max(a, 255 * t * cov);
            }
            buf[idx + 3] = Math.round(a);
        }
    }
    return buf;
}

function renderPortrait(rawModel, opts) {
        const ship = !!opts.ship;
        const tier = opts.tier == null ? 1 : opts.tier;
        const yawAdd = opts.yawAdd || 0;
        const framing = opts.framing || 'auto';
        const zoom = opts.zoom || 1;
        const tilt = opts.tilt || 0;
        const panY = opts.panY || 0;
        const panX = opts.panX || 0;
    if (!rawModel || rawModel.verts.length < 3 || !rawModel.tris.length) return null;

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
    const out = new Uint8ClampedArray(PORTRAIT * PORTRAIT * 4);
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

    const modelCache = new Map();

    /** One model file by its [folder, file] spec → { verts, tris } or null. */
    async function loadModel(spec) {
        if (!spec || typeof fetch !== 'function') return null;
        const path = spec[0] + spec[1];
        if (modelCache.has(path)) return modelCache.get(path);
        let model = null;
        try {
            const res = await fetch(path);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            if (/\.unity3d$/i.test(path)) {
                const loaders = (typeof FSModelLoaders !== 'undefined' && FSModelLoaders) || null;
                if (loaders && loaders.parseUnityBundle) {
                    const meshes = loaders.parseUnityBundle(new Uint8Array(await res.arrayBuffer())) || [];
                    const verts = [], tris = [];
                    for (const m of meshes) {
                        if (!m || !m.positions || !m.indices) continue;
                        const base = verts.length;
                        for (let i = 0; i + 2 < m.positions.length; i += 3) verts.push([m.positions[i], m.positions[i + 1], m.positions[i + 2]]);
                        for (let i = 0; i + 2 < m.indices.length; i += 3) tris.push([base + m.indices[i], base + m.indices[i + 1], base + m.indices[i + 2]]);
                    }
                    model = verts.length ? { verts, tris } : null;
                }
            } else {
                const text = await res.text();
                model = /^\s*v\s/m.test(text) ? parseObj(text) : null;
            }
        } catch (e) { model = null; }
        modelCache.set(path, model);
        return model;
    }

    /**
     * The finished portrait of one unit as a PNG data URL, rendered exactly
     * as the generator renders it: opts = { ship, tier, yawAdd (rad),
     * framing, zoom, tilt }. Null when the model cannot be read here.
     */
    async function renderFinalIcon(spec, opts) {
        if (!spec || !opts) return null;
        const model = await loadModel(spec);
        if (!model) return null;
        const buf = renderPortrait(model, opts);
        if (!buf) return null;
        applyFrameMask(buf, shapeFor(opts.ship ? 'ship' : 'ground', opts.tier));
        if (typeof ImageData === 'undefined' || typeof document === 'undefined') return null;
        const cnv = document.createElement('canvas');
        cnv.width = PORTRAIT; cnv.height = PORTRAIT;
        const ctx = cnv.getContext && cnv.getContext('2d');
        if (!ctx) return null;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(buf), PORTRAIT, PORTRAIT), 0, 0);
        return cnv.toDataURL('image/png');
    }

    return { renderFinalIcon, renderPortrait, shapeFor, applyFrameMask, parseObj, loadModel };
})();
