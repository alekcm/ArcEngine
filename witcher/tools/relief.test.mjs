// Relief of the board (client/relief-height.mjs): the height field read from the painting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heightField, sample, inpaint, isForest, riverMask, limitSlope, rockDetail, classify, ridgeField, seaMask, SEA_LEVEL, waterWeight, PLAIN, boardFloor, dug } from '../client/relief-height.mjs';
import { PLATES, MEDALLIONS, levelPlates, onPlate } from '../client/plates.mjs';
import { axisSamples } from '../client/relief-grid.mjs';

const W = 240, H = 160, BASE = PLAIN;

test('integrated-GPU relief LOD retains exact shared-edge sample positions', () => {
    const a = axisSamples(1950, 952, 6).map(x => 1950 + x).filter(x => x >= 1950 && x <= 2901);
    const b = axisSamples(1251, 1651, 6).map(x => 1251 + x).filter(x => x >= 1950 && x <= 2901);
    assert.deepEqual(a, b);
});

/** A synthetic "painting": green grass, a blue-grey massif (left), a thin pale-blue river
 *  through the grass, a parchment plate inside the massif. */
function painting() {
    const px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let c = [70, 110, 50];                                            // grass
        if (x < 110) c = (x + y) % 9 < 3 ? [190, 200, 220] : [110, 125, 150];   // rock with snowy streaks
        if (x >= 150 && x < 157) c = [120, 140, 165];                    // a river through the grass
        if (x >= 30 && x < 80 && y >= 60 && y < 90) c = [200, 180, 150]; // parchment plate
        px.set([...c, 255], (y * W + x) * 4);
    }
    return px;
}

test('рельеф: горы поднимаются, равнина — чуть выше стола с холмами, река врезана, табличка ровная, край уходит в стол', () => {
    const f = heightField(painting(), W, H, { maxH: 0.3, edge: 30 });
    const at = (x, y) => sample(f, W, H, x, y);
    assert.ok(at(50, 30) > BASE + 0.08, `massif ${at(50, 30)}`);
    assert.ok(Math.abs(at(200, 80) - BASE) < 0.035, `the plain is near the base: ${at(200, 80)}`);
    assert.ok(at(153, 80) < at(200, 80) - 0.005, `the river is a bed, not a ridge: ${at(153, 80)} vs ${at(200, 80)}`);
    assert.ok(Math.abs(at(55, 75) - BASE) < 0.008, `the plate is level: ${at(55, 75)}`);
    assert.ok(at(0, 30) < 0.003 && at(50, 0) < 0.003, 'the region border meets the flat board');
    assert.ok(f.every(v => v >= 0 && v <= 0.36));
});

test('рельеф: река — тонкий мазок в траве, а не светлый край скалы', () => {
    const r = riverMask(painting(), W, H);
    assert.ok(r[80 * W + 153] > 0.5, 'river found');
    assert.ok(r[30 * W + 50] < 0.05, 'the rock is not a river');
    assert.ok(r[80 * W + 200] < 0.05, 'the grass is not a river');
});

test('рельеф: ровные зоны у локаций, терраса под замком, русло под мостом, ограничение крутизны', () => {
    const f = heightField(painting(), W, H, { edge: 30, flat: [{ x: 60, y: 30, rx: 12, ry: 12 }], plateau: [{ x: 90, y: 120, r: 10, h: 0.2 }], carve: [{ x: 200, y: 120, len: 20, width: 6, angle: Math.PI / 2 }] });
    assert.ok(Math.abs(sample(f, W, H, 60, 30) - BASE) < 0.005, 'flat zone at the base');
    assert.ok(Math.abs(sample(f, W, H, 90, 120) - 0.2) < 0.012, 'the terrace has its height');
    assert.ok(sample(f, W, H, 200, 120) < sample(f, W, H, 215, 120) - 0.005, 'a bed is carved under the bridge');
    const g = new Float32Array(100); g[55] = 1;
    limitSlope(g, 10, 10, 0.1);
    assert.ok(Math.abs(g[55] - 0.1) < 1e-6, 'a lone spike is cut down to a neighbour plus one step of slope');
});

test('рельеф: закраска нарисованного замка — дыра заполняется цветом краёв', () => {
    const w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4), mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) px.set([100, 120, 140, 255], i * 4);
    for (let y = 12; y < 28; y++) for (let x = 12; x < 28; x++) { mask[y * w + x] = 1; px.set([250, 250, 250, 255], (y * w + x) * 4); }
    inpaint(px, w, h, mask);
    const i = (20 * w + 20) * 4;
    assert.ok(Math.abs(px[i] - 100) < 15 && Math.abs(px[i + 2] - 140) < 15, `filled ${px[i]},${px[i + 1]},${px[i + 2]}`);
    assert.ok(isForest(33, 49, 46) && !isForest(70, 110, 50) && !isForest(110, 125, 150));
});

test('рельеф: терраса замка ровная по всему основанию и стоит на отроге (ничего не висит в воздухе), табличка рядом остаётся ровной', () => {
    // the castle over the grass east of the massif, a name banner just south of its footprint
    const pl = { x: 172, y: 62, r: 26, h: 0.13, mound: 0.005 };
    const f = heightField(painting(), W, H, { edge: 30, plateau: [pl], flat: [{ x: 172, y: 120, rx: 40, ry: 12 }] });
    for (let a = 0; a < 6.28; a += 0.3) for (const rr of [0, 10, 20, 26]) {
        const v = sample(f, W, H, pl.x + Math.cos(a) * rr, pl.y + Math.sin(a) * rr);
        assert.ok(Math.abs(v - 0.13) < 0.006, `footprint level at r ${rr}: ${v}`);
    }
    // just outside, the ground falls gently (the spur), not a cliff
    for (let a = 0; a < 6.28; a += 0.5) {
        const v = sample(f, W, H, pl.x + Math.cos(a) * (pl.r + 6), pl.y + Math.sin(a) * (pl.r + 6));
        assert.ok(v > 0.13 - 6 * 0.0066, `spur at angle ${a.toFixed(1)}: ${v}`);
    }
    assert.ok(Math.abs(sample(f, W, H, 172, 120) - PLAIN) < 0.004, 'the banner stays level');
});

test('рельеф: текстура скалы бесшовная, средняя яркость 128, с контрастом', () => {
    const S = 64, r = rockDetail(S);
    const mean = r.reduce((a, b) => a + b, 0) / r.length;
    assert.ok(Math.abs(mean - 128) < 4, `mean ${mean}`);
    let sd = 0; for (const v of r) sd += (v - mean) ** 2;
    assert.ok(Math.sqrt(sd / r.length) > 25, 'contrast');
    // the seam: neighbours across the wrap differ no more than neighbours inside
    let edge = 0, inner = 0;
    for (let y = 0; y < S; y++) { edge += Math.abs(r[y * S] - r[y * S + S - 1]); inner += Math.abs(r[y * S + 31] - r[y * S + 32]); }
    assert.ok(edge < inner * 1.8 + S * 4, `seam ${edge} vs ${inner}`);
});

test('рельеф: закраска переносит нарисованную фактуру (не «мыло») и не берёт её из запретных мест', () => {
    const w = 120, h = 120, px = new Uint8ClampedArray(w * h * 4), mask = new Uint8Array(w * h), avoid = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = 110 + ((x * 7 + y * 3) % 23) * 3;   // a painted grain
        px.set([v - 20, v - 5, v + 15, 255], (y * w + x) * 4);
        if (x > 95) { px.set([220, 40, 40, 255], (y * w + x) * 4); avoid[y * w + x] = 1; }   // a red token
    }
    for (let y = 45; y < 75; y++) for (let x = 45; x < 75; x++) mask[y * w + x] = 1;
    inpaint(px, w, h, mask, 60, { avoid });
    let sd = 0, mean = 0, red = 0;
    const vals = [];
    for (let y = 48; y < 72; y++) for (let x = 48; x < 72; x++) { const i = (y * w + x) * 4; vals.push(px[i + 2]); if (px[i] > px[i + 2] + 40) red++; }
    mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    for (const v of vals) sd += (v - mean) ** 2;
    sd = Math.sqrt(sd / vals.length);
    assert.ok(sd > 8, `the patch keeps the grain: sd ${sd.toFixed(1)}`);
    assert.ok(Math.abs(mean - (110 + 33 + 15)) < 15, `and the colour of the surroundings: ${mean.toFixed(0)}`);
    assert.equal(red, 0, 'nothing copied from the token');
});

test('рельеф: две соседние области с полем на запас у общей стороны сходятся по шву без обрыва', () => {
    // the painting split at x = 120 as in relief.js: each half computed with a 96 px margin over
    // the seam and no falloff there; along the seam both fields must (almost) agree
    const full = painting(), P = 96, S = 120;
    const crop = (x0, w) => {
        const out = new Uint8ClampedArray(w * H * 4);
        for (let y = 0; y < H; y++) out.set(full.subarray((y * W + x0) * 4, (y * W + x0 + w) * 4), y * w * 4);
        return out;
    };
    const lw = S + 1 + P, rx0 = S - P, rw = W - rx0;
    const L = heightField(crop(0, lw), lw, H, { maxH: 0.3, edge: 30, none: { right: true } });
    const R = heightField(crop(rx0, rw), rw, H, { maxH: 0.3, edge: 30, none: { left: true } });
    let worst = 0;
    for (let y = 40; y < H - 40; y++) worst = Math.max(worst, Math.abs(L[y * lw + S] - R[y * rw + S - rx0]));
    assert.ok(worst < 0.02, `seam mismatch ${worst}`);
    // and no falloff toward the shared side: the massif edge of the left half stays up near x = 110
    assert.ok(sample(L, lw, H, S, 30) > 0.008, `no drop at the shared side: ${sample(L, lw, H, S, 30)}`);
});


test('water stays level even where a nearby building terrace extends into the sea', () => {
    const sea = [[[20, 20], [130, 20], [130, 140], [20, 140]]];
    const island = [[[85, 45], [115, 45], [115, 115], [85, 115]]];
    const f = heightField(painting(), W, H, { edge: 5, sea, land: island, plateau: [{ x: 100, y: 80, r: 12, h: 0.2, mound: 0.002 }] });
    assert.ok(Math.abs(sample(f, W, H, 60, 80) - SEA_LEVEL) < 1e-6, 'the water lies on the printed board');
    assert.ok(sample(f, W, H, 100, 80) > 0.18, 'the island and its building remain raised');
});

test('printed bays in Kaer Seren and Ard Skellig remain water', async () => {
    // These points are in the painted water, while the other two are on the islands/coast.
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { REGIONS } = await import('../client/relief.js');
    const inside = (poly, x, y) => {
        let hit = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [xi, yi] = poly[i], [xj, yj] = poly[j];
            if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
        }
        return hit;
    };
    const west = REGIONS.find(r => r.id === 'west');
    const islands = REGIONS.find(r => r.id === 'skellige');
    assert.ok(west.sea.some(p => inside(p, 1840, 490)), 'Kaer Seren inlet');
    assert.ok(!west.sea.some(p => inside(p, 1840, 660)), 'shore south of inlet');
    assert.ok(islands.sea.some(p => inside(p, 460, 1705)), 'Ard Skellig inlet is within sea');
    assert.ok(!islands.land.some(p => inside(p, 460, 1705)), 'Ard Skellig inlet is not land');
    assert.ok(islands.land.some(p => inside(p, 550, 1660)), 'Ard Skellig mountain stays land');
});

test('printed duel shields have a level area for the closed-tavern marker', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { Relief } = await import('../client/relief.js');
    const zones = Relief.prototype.flatZones.call({ o: { pins: [[1000, 1000, true, 9], [1500, 1500, false, 7]] } });
    assert.ok(zones.some(z => z.x === 1315 && z.y === 1076 && z.rx >= 40), 'Cintra duel symbol, not the anchor');
    assert.ok(zones.some(z => z.x === 1502 && z.y === 1584 && z.rx >= 40), 'Vizima duel symbol');
});

test('рельеф: boost-зона поднимает тёмный горный массив, пропущенный классификатором по цвету', () => {
    // A dark forested massif (greenish-dark: the colour test reads it as forest) and plain grass.
    const px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = x < 120 ? [58, 74, 54] : [70, 110, 50];
        px.set([...c, 255], (y * W + x) * 4);
    }
    const plain = heightField(px, W, H, { maxH: 0.3, edge: 30 });
    const boosted = heightField(px, W, H, { maxH: 0.3, edge: 30, boost: [{ x: 60, y: 80, rx: 55, ry: 55, k: 0.9 }] });
    assert.ok(sample(plain, W, H, 60, 80) < BASE + 0.03, `without boost the dark massif stays low: ${sample(plain, W, H, 60, 80)}`);
    assert.ok(sample(boosted, W, H, 60, 80) > BASE + 0.12, `with boost it rises as mountains: ${sample(boosted, W, H, 60, 80)}`);
    assert.ok(Math.abs(sample(boosted, W, H, 200, 80) - BASE) < 0.035, 'the plain outside the zone is unchanged');
});

test('рельеф: calm-зона гасит ложные «горы» (светлая равнина и дорога)', () => {
    const f0 = heightField(painting(), W, H, { maxH: 0.3, edge: 30 });
    const f1 = heightField(painting(), W, H, { maxH: 0.3, edge: 30, calm: [{ x: 50, y: 30, rx: 60, ry: 40, k: 1 }] });
    assert.ok(sample(f0, W, H, 50, 30) > BASE + 0.08, `the massif rises before calming: ${sample(f0, W, H, 50, 30)}`);
    assert.ok(Math.abs(sample(f1, W, H, 50, 30) - BASE) < 0.03, `calmed to the plain: ${sample(f1, W, H, 50, 30)}`);
    assert.ok(sample(f1, W, H, 200, 80) < BASE + 0.02, 'the rest of the map is untouched');
});

test('рельеф: landLift приподнимает остров над уровнем моря внутри его контура', () => {
    const sea = { sea: [[[10, 10], [230, 10], [230, 150], [10, 150]]], land: [[[90, 50], [150, 50], [150, 110], [90, 110]]] };
    const flat = heightField(painting(), W, H, { maxH: 0.3, edge: 30, ...sea });
    const lifted = heightField(painting(), W, H, { maxH: 0.3, edge: 30, ...sea, landLift: 0.05 });
    const open = Math.abs(sample(flat, W, H, 200, 80) - SEA_LEVEL) < 1e-6;
    assert.ok(open, `open sea is level: ${sample(flat, W, H, 200, 80)}`);
    const d = sample(lifted, W, H, 120, 80) - sample(flat, W, H, 120, 80);
    assert.ok(Math.abs(d - 0.05) < 0.01, `island lifted by landLift: +${d}`);
    const dOut = sample(lifted, W, H, 40, 80) - sample(flat, W, H, 40, 80);
    assert.ok(Math.abs(dOut) < 0.002, 'sea outside the island is not lifted');
});

test('рельеф: озёра у Цинтры и залив у Каэр Серена — море; горы и город остаются землёй', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { REGIONS } = await import('../client/relief.js');
    const inside = (poly, x, y) => {
        let hit = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [xi, yi] = poly[i], [xj, yj] = poly[j];
            if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
        }
        return hit;
    };
    const west = REGIONS.find(r => r.id === 'west');
    const seaAt = (x, y) => west.sea.some(poly => inside(poly, x, y));
    // lake centres read off the painting (blue water blobs): above and below Cintra, the inlet NE of Kaer Seren
    assert.ok(seaAt(1495, 1485), 'lake above Cintra is sea');
    assert.ok(seaAt(1650, 1900), 'lake below Cintra is sea');
    assert.ok(seaAt(1765, 200), 'inlet NE of Kaer Seren is sea');
    // the mountains and the city themselves must stay land
    assert.ok(!seaAt(1520, 1700), 'land between Cintra and its lake stays land');
    assert.ok(!seaAt(1555, 1585), 'Cintra stays land');
    assert.ok(!seaAt(1580, 442), 'Kaer Seren stays land');
    assert.ok(!seaAt(1450, 350), 'flat land north of Kaer Seren stays land (calmed by zone, not sea)');
});

test('manual sculpt layer interpolates across the edit grid and moves only touched mesh vertices', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    globalThis.BABYLON.VertexBuffer ||= { PositionKind: 'position', NormalKind: 'normal' };
    const { Relief } = await import('../client/relief.js');
    const relief = Object.create(Relief.prototype);
    relief.sculptStep = 6; relief.sculptGridW = 4; relief.sculptGridH = 4;
    relief.sculptEdits = new Map([[0, 0.1], [1, 0.2], [4, 0.3], [5, 0.4]]);
    relief.parts = [{ reg: { px: [0, 0, 12, 12] }, field: new Float32Array(12 * 12).fill(0.1), w: 12, h: 12 }];
    assert.ok(Math.abs(relief.heightPx(3, 3) - 0.35) < 1e-6, 'offset is bilinearly interpolated between brush grid points');

    const part = relief.parts[0], positions = new Float32Array(12), calls = [];
    part.mesh = { updateVerticesDataDirectly: (...args) => calls.push(args) };
    part.positions = positions; part.indices = new Uint32Array(); part.xs = [0, 6]; part.ys = [0, 6];
    relief.updateSculptMesh({ x0: 0, y0: 0, x1: 1, y1: 1 });
    assert.ok(Math.abs(positions[1] - 0.2) < 1e-6, 'first vertex receives the offset');
    assert.equal(positions[4], 0, 'vertices outside the brush bounds are not touched');
    assert.equal(calls.length, 1, 'only the intersecting mesh row is uploaded');
});

test('the water mask marks the open sea, cuts the islands out and softens the shore', () => {
    const sea = [[[10, 10], [190, 10], [190, 90], [10, 90]]];
    const island = [[[60, 30], [120, 30], [120, 70], [60, 70]]];
    const m = seaMask(200, 120, sea, island);
    assert.equal(m[50 * 200 + 30], 1, 'open water is fully sea');
    assert.equal(m[50 * 200 + 90], 0, 'an island cut out of the sea is land');
    assert.equal(m[110 * 200 + 30], 0, 'outside the outline is not sea');
    const shore = m[8 * 200 + 170];
    assert.ok(shore > 0 && shore < 1, `the shore fades instead of cutting: ${shore}`);
    assert.equal(waterWeight(1), 1);
    assert.equal(waterWeight(0), 0);
});

test('the painted water stays dead level on the board and the hand sculpt keeps out of it', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { Relief } = await import('../client/relief.js');
    // Two neighbouring parts of the map that share a border in the open sea, each with a big brush
    // stroke over the water — the shipped sculpt has both a dug-down sea and a raised one. Neither
    // may show: the water lies on the printed board, equally on both sides of the seam.
    const relief = Object.create(Relief.prototype);
    relief.o = { mapW: 16, mapH: 16 }; relief.imgW = 24; relief.imgH = 24;
    relief.sculptStep = 6; relief.sculptGridW = 4; relief.sculptGridH = 4;
    relief.sculptEdits = new Map([[0, -0.5], [1, 0.5], [4, -0.5], [5, 0.5]]);
    const water = new Uint8Array(6 * 12).fill(255);
    const part = (x0) => ({ reg: { px: [x0, 0, 6, 12] }, field: new Float32Array(6 * 12).fill(SEA_LEVEL), sea: water, w: 6, h: 12 });
    relief.parts = [part(0), part(6)];
    for (const [lx, ly] of [[0, 0], [2, 5], [5, 11]]) {
        for (const p of relief.parts) assert.equal(relief.vertexHeight(p, lx, ly), SEA_LEVEL, 'no sculpt on the water');
    }
    for (const [x, y] of [[0, 0], [2, 5], [5, 11], [6, 5], [11, 11]]) assert.equal(relief.heightPx(x, y), SEA_LEVEL, 'water queries see the board level');
    // the same stroke on dry land still shapes the ground, but never under the printed board
    const dry = { ...part(0), sea: new Uint8Array(6 * 12) };
    assert.equal(relief.vertexHeight(dry, 0, 0), SEA_LEVEL, 'a dug-down patch stops on the board');
    const up = Object.assign(Object.create(Relief.prototype), relief, { sculptEdits: new Map([[0, 0.5]]) });
    assert.ok(Math.abs(up.vertexHeight(dry, 0, 0) - 0.5) < 1e-6, 'on land the sculpt still raises the ground');
});

test('a hand stroke cannot eat the whole ground under it, so no dig leaves a flat patch on the board', () => {
    // raising is free
    assert.ok(Math.abs(dug(0.05, 0.2) - 0.25) < 1e-9);
    // a dig that fits in the hill is applied as it was painted
    assert.ok(Math.abs(dug(0.3, -0.05) - 0.25) < 1e-9);
    // a dig deeper than the ground stops at half of it — the shape stays, the level does not spread
    assert.ok(Math.abs(dug(0.3, -0.9) - 0.15) < 1e-9);
    assert.ok(Math.abs(dug(0.3, -0.3) - 0.15) < 1e-9);
    // the scraped "sink the sea to the board" strokes of the shipped layer: a plain dug to nothing
    // now dips to half a plain instead of landing flat on the board with a rim round it
    const sunk = dug(PLAIN, -0.4);
    assert.ok(sunk > 0.004 && sunk < PLAIN, `a sunk plain keeps a shape: ${sunk}`);
    // and it is continuous where the cap starts, so the cap leaves no crease of its own
    const a = dug(0.3, -0.1499), c = dug(0.3, -0.1501);
    assert.ok(Math.abs(a - c) < 1e-3, `no step at the cap: ${a} vs ${c}`);
    // dug ground is still above the board and boardFloor has nothing left to flatten
    assert.ok(boardFloor(dug(0.002, -1)) < 0.001, 'a hair of a hill still eases onto the board');
});

test('manual height layer survives an export and import, and nothing is stored in the browser', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { Relief } = await import('../client/relief.js');
    const previous = globalThis.localStorage;
    let touched = 0;
    globalThis.localStorage = { getItem: () => { touched++; return null; }, setItem: () => { touched++; } };
    try {
        const size = { imgW: 24, imgH: 24, sculptStep: 6, sculptGridW: 4, sculptGridH: 4 };
        const edited = Object.assign(Object.create(Relief.prototype), size, { sculptEdits: new Map([[5, 0.1234], [11, -0.08]]) });
        const loaded = Object.assign(Object.create(Relief.prototype), size, { sculptEdits: new Map() });
        assert.equal(loaded.applySculpt(JSON.parse(JSON.stringify(edited.exportSculpt()))), true);
        assert.ok(Math.abs(loaded.sculptEdits.get(5) - 0.1234) < 1e-6);
        assert.ok(Math.abs(loaded.sculptEdits.get(11) + 0.08) < 1e-6);
        assert.equal(touched, 0);
    } finally {
        if (previous === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = previous;
    }
});

test('authored regional relief overrides reach the height field in crop-local coordinates', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { REGIONS, regionHeightOverrides } = await import('../client/relief.js');
    const north = regionHeightOverrides(REGIONS.find(r => r.id === 'north'), 1950, 0);
    assert.deepEqual(north.boost[0], { x: 770, y: 380, rx: 110, ry: 110, angle: 0, k: 0.75 });

    const southEast = regionHeightOverrides(REGIONS.find(r => r.id === 'south-east'), 2901, 2199);
    assert.deepEqual(southEast.calm[0], { x: 659, y: 321, rx: 200, ry: 55, angle: 0.65, k: 0.85 });

    const skellige = regionHeightOverrides(REGIONS.find(r => r.id === 'skellige'), 150, 1520);
    assert.equal(skellige.landLift, 0.02);
    assert.deepEqual(skellige.boost[1], { x: 550, y: 1370, rx: 85, ry: 110, angle: 0, k: 0.85 });
    assert.ok(skellige.boost.every(z => z.x < 720 && z.y < 1460), 'Skellige boost zones are local to the island crop');
});

test('рельеф: подставки Стигги и Гортур Гваэда не достают до табличек с названиями', async () => {
    globalThis.BABYLON ||= { MaterialPluginBase: class {} };
    const { REGIONS } = await import('../client/relief.js');
    const se = REGIONS.find(r => r.id === 'south-east');
    const holeOf = kind => [].concat(se.buildings.find(b => b.kind === kind).hole);
    // banner tops measured on the painting (parchment name plates south of the castle icons)
    const stigga = holeOf('stygga')[0];
    assert.ok(stigga.y + stigga.ry < 3045, `Stigga podium bottom ${stigga.y + stigga.ry} above the banner (3045)`);
    const gorthur = holeOf('gorthurGvaed')[0];
    assert.ok(gorthur.y + gorthur.ry < 2500, `Gorthur podium bottom ${gorthur.y + gorthur.ry} above the banner (2500)`);
    // and the painted house west of Stigga got its 3D hut (south-west region, by the river bend)
    const sw = REGIONS.find(r => r.id === 'south-west');
    assert.ok(sw.props.some(pr => pr.kind === 'hut' && pr.x === 2755 && pr.y === 2920), 'hut west of Stigga is built');
});

test('the ground under every printed city plate and school medallion is level', () => {
    assert.equal(PLATES.length, 19);
    for (const { rect: [x0, y0, x1, y1], level, badge } of PLATES) {
        for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2], badge]) {
            assert.ok(Math.abs(levelPlates(x, y, 0.3) - level) < 1e-9);
            assert.ok(onPlate(x, y));
        }
    }
    for (const [x, y, , level] of MEDALLIONS) assert.ok(Math.abs(levelPlates(x, y, 0.3) - level) < 1e-9);
    assert.equal(levelPlates(10, 10, 0.3), 0.3);
});

test('a hand-drawn ridge field rises along its ridge and is flat outside the coast', () => {
    const w = 100, h = 100, rgba = new Uint8ClampedArray(w * h * 4).fill(200);
    const f = ridgeField({ coast: [[10, 10], [90, 10], [90, 90], [10, 90]], ridges: [[[30, 50, 0.2, 25], [70, 50, 0.2, 25]]] }, rgba, w, h);
    assert.ok(f[50 * w + 50] > 0.18);
    assert.ok(f[20 * w + 50] < 0.03);
    assert.equal(f[5 * w + 5], 0);
});
