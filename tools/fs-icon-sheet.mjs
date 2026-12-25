// fs-icon-sheet.mjs — contact sheets of unit portraits for eyeballing.
//
// Renders the given units (faction/unit keys) fresh through the portrait
// generator — or shows the PNGs already on disk with --png — and lays them
// out on a dark sheet at a smooth upscale, so a flipped figure or a
// cropped stand can be spotted at a glance. Cells are numbered; the
// mapping is printed to stdout. --yaws d,d,… renders each unit at several
// extra yaw turns (degrees) for facing audits.
//
//   node tools/fs-icon-sheet.mjs --out /tmp/sheet.png \
//       некроны/воины имперская-гвардия/танки-леман-русс
//   node tools/fs-icon-sheet.mjs --all --cols 8 --scale 2 --out /tmp/all.png
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { unitPortrait, factionUnitModels, unitTypes, portraitParams, encodePng } from './fs-unit-icons.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// --- arguments ---------------------------------------------------------------
const argv = process.argv.slice(2);
const opt = { out: '/tmp/icon-sheet.png', cols: 4, scale: 3, yaws: [0], png: false, bg: 'dark', all: false, onlyType: null };
const keys = [];
for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') opt.out = argv[++i];
    else if (a === '--cols') opt.cols = parseInt(argv[++i], 10) || 4;
    else if (a === '--scale') opt.scale = parseInt(argv[++i], 10) || 3;
    else if (a === '--yaws') opt.yaws = argv[++i].split(',').map(s => parseFloat(s) || 0);
    else if (a === '--bg') opt.bg = argv[++i];
    else if (a === '--png') opt.png = true;
    else if (a === '--all') opt.all = true;
    else if (a === '--ground') opt.onlyType = 'ground';
    else if (a === '--ship') opt.onlyType = 'ship';
    else if (a.startsWith('--')) { console.error('unknown option: ' + a); process.exit(2); }
    else keys.push(a);
}
if (opt.all) {
    const table = factionUnitModels();
    const typesNow = unitTypes();
    for (const fac of Object.keys(table).sort()) {
        for (const uid of Object.keys(table[fac]).sort()) {
            const key = fac + '/' + uid;
            if (opt.onlyType && (typesNow[key] || 'ground') !== opt.onlyType) continue;
            keys.push(key);
        }
    }
}
if (!keys.length) { console.error('usage: node tools/fs-icon-sheet.mjs [--out F] [--cols N] [--scale N] [--yaws d,…] [--png] [--bg dark|light] KEY…'); process.exit(2); }

// --- PNG reading (the generator writes RGBA8, filter per row) ----------------
function readPng(file) {
    const buf = fs.readFileSync(file);
    let off = 8, idat = [], w = 0, h = 0, depth = 0, color = 0;
    while (off < buf.length) {
        const len = buf.readUInt32BE(off);
        const type = buf.toString('ascii', off + 4, off + 8);
        const data = buf.subarray(off + 8, off + 8 + len);
        if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; color = data[9]; }
        if (type === 'IDAT') idat.push(data);
        off += 12 + len;
    }
    if (depth !== 8 || color !== 6) throw new Error('only RGBA8 PNGs: ' + file);
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const out = Buffer.alloc(w * h * 4);
    const stride = w * 4;
    for (let y = 0; y < h; y++) {
        const f = raw[y * (stride + 1)];
        const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
        const dst = out.subarray(y * stride);
        const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
        for (let x = 0; x < stride; x++) {
            const a = x >= 4 ? dst[x - 4] : 0;
            const b = prev ? prev[x] : 0;
            const c = prev && x >= 4 ? prev[x - 4] : 0;
            let p = 0;
            if (f === 1) p = a;
            else if (f === 2) p = b;
            else if (f === 3) p = (a + b) >> 1;
            else if (f === 4) {
                const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
                p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            }
            dst[x] = (row[x] + p) & 255;
        }
    }
    return [out, w, h];
}

// --- the stored portraits, by unit key ---------------------------------------
function storedPortraits() {
    const manifest = fs.readFileSync(path.join(ROOT, 'js/fs/FSUnitIconData.js'), 'utf-8');
    const map = {};
    for (const m of manifest.matchAll(/"([^"]+)": \{ src: "[^"]*", img: "([^"]+)" \}/g)) map[m[1]] = m[2];
    return map;
}

// --- rendering one cell --------------------------------------------------------
const table = factionUnitModels();
const types = unitTypes();
const stored = opt.png ? storedPortraits() : null;
function cellImage(key, yawDeg, usePng) {
    if (usePng) {
        const rel = stored[key];
        if (!rel) return null;
        const [px, w, h] = readPng(path.join(ROOT, rel));
        return [px, w, h];
    }
    const slash = key.indexOf('/');
    const spec = table[key.slice(0, slash)] && table[key.slice(0, slash)][key.slice(slash + 1)];
    if (!spec) return null;
    const type = types[key] || 'ground';
    const P = portraitParams(key, type);
    const yaw = P.yaw + yawDeg * Math.PI / 180;
    try {
        const buf = unitPortrait(spec, type, yaw, P.framing, P.tier, P.zoom, P.tilt, P.panY, P.panX);
        return buf ? [buf, 96, 96] : null;
    } catch (e) { return null; }
}

// --- bilinear upscale onto the sheet background ------------------------------
function blit(dst, W, H, src, sw, sh, ox, oy, scale, bg) {
    const dw = Math.round(sw * scale), dh = Math.round(sh * scale);
    for (let y = 0; y < dh; y++) {
        const sy = (y + 0.5) / scale - 0.5;
        const y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(sh - 1, y0 + 1);
        const fy = Math.min(1, Math.max(0, sy - y0));
        for (let x = 0; x < dw; x++) {
            const sx = (x + 0.5) / scale - 0.5;
            const x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(sw - 1, x0 + 1);
            const fx = Math.min(1, Math.max(0, sx - x0));
            let r = 0, g = 0, b = 0, a = 0;
            for (const [xx, yy, wgt] of [[x0, y0, (1 - fx) * (1 - fy)], [x1, y0, fx * (1 - fy)], [x0, y1, (1 - fx) * fy], [x1, y1, fx * fy]]) {
                const si = (yy * sw + xx) * 4;
                r += src[si] * wgt; g += src[si + 1] * wgt; b += src[si + 2] * wgt; a += src[si + 3] * wgt;
            }
            const al = a / 255;
            const di = ((oy + y) * W + (ox + x)) * 4;
            if (di < 0 || di >= dst.length) continue;
            dst[di] = r * al + bg[0] * (1 - al);
            dst[di + 1] = g * al + bg[1] * (1 - al);
            dst[di + 2] = b * al + bg[2] * (1 - al);
            dst[di + 3] = 255;
        }
    }
}

// --- tiny 3x5 digit font for the cell badges ---------------------------------
const DIGITS = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '011', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
};
function badge(dst, W, ox, oy, text) {
    const px = 2, fw = 3 * px + px, fh = 5 * px;
    for (let y = 0; y < fh + 4; y++) for (let x = 0; x < text.length * fw + 4; x++) {
        const di = ((oy + y) * W + (ox + x)) * 4;
        if (di < 0 || di + 3 >= dst.length) continue;
        dst[di] = 18; dst[di + 1] = 18; dst[di + 2] = 22; dst[di + 3] = 255;
    }
    [...text].forEach((ch, ci) => {
        const glyph = DIGITS[ch];
        if (!glyph) return;
        glyph.forEach((row, ry) => {
            [...row].forEach((bit, rx) => {
                if (bit !== '1') return;
                for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
                    const di = ((oy + 2 + ry * px + y) * W + (ox + 2 + ci * fw + rx * px + x)) * 4;
                    if (di < 0 || di + 3 >= dst.length) continue;
                    dst[di] = 245; dst[di + 1] = 240; dst[di + 2] = 220; dst[di + 3] = 255;
                }
            });
        });
    });
}

// --- compose -------------------------------------------------------------------
const bg = opt.bg === 'light' ? [232, 232, 234] : [33, 36, 42];
const cells = [];
for (const key of keys) {
    for (const yawDeg of opt.yaws) {
        let img = null;
        try { img = cellImage(key, yawDeg, opt.png); } catch (e) { img = null; }
        if (!img && opt.png) { try { img = cellImage(key, yawDeg, false); } catch (e) { img = null; } }
        cells.push({ key, yawDeg, img });
    }
}
const CELL = Math.round(96 * opt.scale), PAD = 8, COLS = Math.max(1, opt.cols);
const ROWS = Math.ceil(cells.length / COLS);
const W = COLS * CELL + PAD * (COLS + 1), H = ROWS * CELL + PAD * (ROWS + 1);
const sheet = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) { sheet[i * 4] = bg[0]; sheet[i * 4 + 1] = bg[1]; sheet[i * 4 + 2] = bg[2]; sheet[i * 4 + 3] = 255; }
cells.forEach((cell, n) => {
    const col = n % COLS, row = Math.floor(n / COLS);
    const ox = PAD + col * (CELL + PAD), oy = PAD + row * (CELL + PAD);
    if (cell.img) blit(sheet, W, H, cell.img[0], cell.img[1], cell.img[2], ox, oy, opt.scale, bg);
    badge(sheet, W, ox + 3, oy + 3, String(n));
    console.log(n + ': ' + cell.key + (cell.yawDeg ? ' +' + cell.yawDeg + 'deg' : '') + (cell.img ? '' : ' (NO IMAGE)'));
});
fs.writeFileSync(opt.out, encodePng(sheet, W, H));
console.log('wrote ' + opt.out + ' (' + W + 'x' + H + ', ' + cells.length + ' cells)');
