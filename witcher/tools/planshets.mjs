// One-off asset tool: cuts the BATTLE PORTRAITS out of the printed character plates in Witcher/
// into client/assets/planshets/<hero>.webp (the fight screen) and <hero>-tall.webp (the bet tiles).
//
// Two cuts of one plate, both from the cleaned picture (see clean() below):
//   * bust — 4:3, centred on the character's head: the face is the subject of the fight portrait
//     instead of the armpit that a scaled-down whole board shows in the middle of the frame;
//   * tall — the whole stand from just right of the printed scale down to the name plate, for the
//     bet tiles, without the scale's numbers or the school emblem in it.
// The geometry (window on the plate, head box, printed pieces) lives in tools/planshet-layout.mjs.
//
// Needs `sharp`, which is NOT a dependency of the game — run once on a developer machine:
//   SHARP=/path/to/node_modules/sharp node witcher/tools/planshets.mjs [wolf|cat|…]
// Output (committed): client/assets/planshets/*.webp.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { createRequire } from 'node:module';
import { PLATES, bustRect, tallRect, printRects } from './planshet-layout.mjs';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP || 'sharp');
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '../../Witcher');
const OUT = path.join(HERE, '../client/assets/planshets');
const BUST_OUT = [480, 360];   // 4:3, twice the 240 × 180 cut
const TALL_OUT = 660;

// A soft vignette over the cut: the portrait sits in a dark card frame anyway, and the corners are
// where the filled print ends up — shadow there reads as a lens, not as a patch.
function vignette(w, h, opacity) {
    const out = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x + 0.5) / w - 0.5, dy = (y + 0.5) / h - 0.42;
        const r = Math.hypot(dx * 0.92, dy) / 0.62;            // 1 at the corners, 0 in the middle
        const k = Math.max(0, Math.min(1, (r - 0.62) / 0.38));
        out[(y * w + x) * 4 + 3] = Math.round(255 * opacity * k * k);
    }
    return out;
}

/**
 * The plate with everything printed on top of the illustration removed: the scale, the emblem, the
 * name plate and the wood. Each printed piece is filled by a push-pull interpolation of the picture
 * around it (Gortler et al. 2012) — the coarse levels carry the colours into the middle of the hole,
 * the fine ones keep its rim true, and the print itself is never part of an average, so its gold and
 * violet cannot bleed back in. What is left behind is the brushwork around the piece, out of focus.
 */
async function clean(plate) {
    const src = path.join(SRC, plate.file);
    const { width: W, height: H } = await sharp(src).metadata();
    const [L, T, R, B] = plate.win;
    // Wood, frame and name plate go too: the portrait must not inherit the board's edges.
    const outside = [[0, 0, W, T], [0, B, W, H - B], [0, T, L, B - T], [R, T, W - R, B - T]];
    const rects = [...outside, ...printRects(plate)]
        .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`).join('');
    const maskPng = await sharp(Buffer.from(`<svg width="${W}" height="${H}">${rects}</svg>`)).png().toBuffer();
    const mask = await sharp(maskPng).blur(6).toColourspace('b-w').raw().toBuffer();

    const S = 8, w = Math.round(W / S), h = Math.round(H / S);
    const small = await sharp(src).removeAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
    // sharp hands a resized single-band mask back as three equal bands, so step through the bands.
    const cov = await sharp(mask, { raw: { width: W, height: H, channels: 1 } })
        .resize(w, h, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    const step = cov.info.channels;

    // Push: the illustration, hole where the print is, and each level the weighted average below it.
    const levels = [{ w, h, c: new Float32Array(w * h * 3), a: new Float32Array(w * h) }];
    for (let i = 0; i < w * h; i++) {
        const k = cov.data[i * step] > 110 ? 0 : 1;
        levels[0].a[i] = k;
        for (let ch = 0; ch < 3; ch++) levels[0].c[i * 3 + ch] = small[i * 3 + ch] * k;
    }
    for (;;) {
        const f = levels[levels.length - 1];
        if (f.w <= 1 && f.h <= 1) break;
        const nw = Math.max(1, f.w >> 1), nh = Math.max(1, f.h >> 1);
        const lv = { w: nw, h: nh, c: new Float32Array(nw * nh * 3), a: new Float32Array(nw * nh) };
        for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
            let a = 0, r = 0, g = 0, b = 0;
            for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
                const sx = Math.min(f.w - 1, x * 2 + dx), sy = Math.min(f.h - 1, y * 2 + dy), si = sy * f.w + sx;
                const k = f.a[si]; a += k;
                r += f.c[si * 3] * k; g += f.c[si * 3 + 1] * k; b += f.c[si * 3 + 2] * k;
            }
            const i = y * nw + x;
            lv.a[i] = Math.min(1, a / 4);
            if (a > 0) { lv.c[i * 3] = r / a; lv.c[i * 3 + 1] = g / a; lv.c[i * 3 + 2] = b / a; }
        }
        levels.push(lv);
    }
    // Pull: finer levels take the picture back where they have it, the coarse fill elsewhere.
    for (let l = levels.length - 2; l >= 0; l--) {
        const f = levels[l], co = levels[l + 1];
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
            const i = y * f.w + x, k = f.a[i];
            if (k >= 1) continue;
            const fx = Math.min(co.w - 1, x / 2), fy = Math.min(co.h - 1, y / 2);
            const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(co.w - 1, x0 + 1), y1 = Math.min(co.h - 1, y0 + 1);
            const tx = fx - x0, ty = fy - y0;
            for (let ch = 0; ch < 3; ch++) {
                const c00 = co.c[(y0 * co.w + x0) * 3 + ch], c10 = co.c[(y0 * co.w + x1) * 3 + ch];
                const c01 = co.c[(y1 * co.w + x0) * 3 + ch], c11 = co.c[(y1 * co.w + x1) * 3 + ch];
                const c = (c00 * (1 - tx) + c10 * tx) * (1 - ty) + (c01 * (1 - tx) + c11 * tx) * ty;
                f.c[i * 3 + ch] = f.c[i * 3 + ch] * k + c * (1 - k);
            }
            f.a[i] = 1;
        }
    }
    const filled = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h * 3; i++) filled[i] = Math.max(0, Math.min(255, Math.round(levels[0].c[i])));
    const fill = await sharp(filled, { raw: { width: w, height: h, channels: 3 } })
        .resize(W, H, { fit: 'fill' }).blur(1.2).raw().toBuffer();

    const overlay = Buffer.alloc(W * H * 4);
    for (let i = 0; i < W * H; i++) {
        overlay[i * 4] = fill[i * 3]; overlay[i * 4 + 1] = fill[i * 3 + 1]; overlay[i * 4 + 2] = fill[i * 3 + 2];
        overlay[i * 4 + 3] = mask[i];
    }
    const cleaned = await sharp(src).removeAlpha()
        .composite([{ input: overlay, raw: { width: W, height: H, channels: 4 }, blend: 'over' }])
        .png().toBuffer();
    return sharp(cleaned);
}

async function cut(id, plate) {
    const cleaned = await clean(plate);
    const [bx, by, bw, bh] = bustRect(plate);
    await sharp(await cleaned.png().toBuffer())
        .extract({ left: bx, top: by, width: bw, height: bh })
        .resize(BUST_OUT[0], BUST_OUT[1], { fit: 'fill' })
        .composite([{ input: vignette(BUST_OUT[0], BUST_OUT[1], 0.5), raw: { width: BUST_OUT[0], height: BUST_OUT[1], channels: 4 }, blend: 'over' }])
        .webp({ quality: 82 }).toFile(path.join(OUT, `${id}.webp`));
    const [tx, ty, tw, th] = tallRect(plate);
    const tallW = Math.round(tw * TALL_OUT / th);
    await sharp(await cleaned.png().toBuffer())
        .extract({ left: tx, top: ty, width: tw, height: th })
        .resize({ height: TALL_OUT })
        .composite([{ input: vignette(tallW, TALL_OUT, 0.45), raw: { width: tallW, height: TALL_OUT, channels: 4 }, blend: 'over' }])
        .webp({ quality: 80 }).toFile(path.join(OUT, `${id}-tall.webp`));
    return { bust: bustRect(plate), tall: tallRect(plate) };
}

const only = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
for (const [id, plate] of Object.entries(PLATES)) {
    if (only && only !== id) continue;
    const r = await cut(id, plate);
    console.log(`${id}: bust ${r.bust.join(',')} · tall ${r.tall.join(',')}`);
}
