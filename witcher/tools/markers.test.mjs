import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { specialLocationMarkers, markerArtwork } from '../client/markers.mjs';
import { specDecal, MAGE_SPEC_CELLS, SPEC_FRAME, shipOffset } from '../client/marker-positions.mjs';
import { MONSTERS } from '../shared/data/gen-data.mjs';
import { SCHOOLS } from '../shared/data/rules-data.mjs';
import { createGame } from '../shared/engine/core.mjs';
import { viewFor } from '../shared/view.mjs';

test('closed tavern and face-down ruins have independent markers and artwork', () => {
    const st = createGame({ seed: 5, exp: ['legendary', 'legendary:mon:kayran'], players: [{ name: 'A', school: 'wolf' }, { name: 'B', school: 'cat' }] });
    st.legend.ruins = { 5: 'RUIN-01', 7: 'RUIN-02' };
    st.closedTavern = 5;
    const view = viewFor(st, 0);
    const markers = specialLocationMarkers(view);
    assert.deepEqual(markers.map(m => [m.loc, markerArtwork(m)]), [[5, 'ruin-city'], [7, 'ruin-city'], [5, 'ruin-tavern']]);
    assert.ok(!JSON.stringify(markers).includes('RUIN-01'), 'face-down bonus stays hidden');
    for (const m of markers) assert.ok(existsSync(new URL(`../client/assets/tokens/${markerArtwork(m)}.png`, import.meta.url)));
    st.closedTavern = 9;
    const moved = specialLocationMarkers(viewFor(st, 0));
    assert.equal(moved.find(m => m.tavern).loc, 9);
    assert.ok(!moved.some(m => m.key === 'tavern-5'));
    st.closedTavern = null;
    assert.ok(!specialLocationMarkers(viewFor(st, 0)).some(m => m.tavern));
});

test('siren is not in the generated playable monster roster or new games', () => {
    assert.ok(!MONSTERS.some(m => m.id === 'MON-31'));
    for (const exp of [[], ['skellige'], ['mages', 'mages:koshchei'], ['trail', 'trail:troll']]) {
        const st = createGame({ seed: 13, exp, players: [{ name: 'A', school: 'wolf' }, { name: 'B', school: 'cat' }] });
        assert.ok(!JSON.stringify({ slots: st.slots, stacks: st.monsterStacks, extra: st.extraStack }).includes('MON-31'));
    }
});


test('mage home crest remains at the chosen school after the player moves', () => {
    const view = { players: [{ seat: 0, mage: true, home: 3, loc: 7, school: 'alzur' }], closedTavern: null };
    const marker = specialLocationMarkers(view).find(m => m.mageHome);
    assert.equal(marker.loc, 3);
    // The medallion carries the MAGE's own token (alzur.png at Kaer Morhen — the player chose
    // Alzur and this home), and the ability decal gets the mage id (in the state p.mage is
    // just `true`, the id lives in p.school).
    assert.equal(markerArtwork(marker), 'alzur');
    assert.equal(marker.mage, 'alzur');
    view.players[0].home = null;
    assert.equal(specialLocationMarkers(view).length, 0);
});

test('map markers use measured terrain and port symbols, including the bottom row', async () => {
    const { BADGE_OFFSETS, SHIELD_OFFSETS, markerOffset, SHIP_OFFSETS } = await import('../client/marker-positions.mjs');
    assert.equal(BADGE_OFFSETS.length, 22);
    for (let loc = 0; loc < 22; loc++) {
        const [x, y] = markerOffset(loc);
        assert.ok(Math.abs(x) <= 16 && y <= -56 && y >= -92, `terrain badge ${loc}`);
    }
    for (const loc of [2, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 16, 18]) {
        assert.ok(SHIELD_OFFSETS[loc], `printed shield ${loc}`);
        assert.ok(markerOffset(loc, true)[1] >= 60, `shield is below number at ${loc}`);
    }
    for (const loc of [5, 6, 9, 12, 13]) assert.ok(markerOffset(loc, true)[0] > 300, `duel shield, not anchor, at port ${loc}`);
    for (const loc of [1, 5, 6, 9, 12, 13, 19, 20, 21, 31, 32, 33, 34, 35]) {
        // Ships were pulled closer to their cities, but must still clear the terrain badge disc.
        const [sx, sy] = SHIP_OFFSETS[loc], [bx, by] = markerOffset(loc);
        assert.ok(Math.hypot(sx - bx, sy - by) >= 130, `ship clears badge at ${loc}`);
    }
});

test('board scan keeps its full lower edge without stretching the bottom-row locations', async () => {
    const { readFile } = await import('node:fs/promises');
    const jpeg = await readFile(new URL('../client/assets/continent.jpg', import.meta.url));
    let size;
    for (let i = 2; i < jpeg.length - 9;) {
        if (jpeg[i] !== 0xff) { i++; continue; }
        const marker = jpeg[i + 1];
        if (marker === 0xd9 || marker === 0xda) break;
        if (marker === 0xff || marker === 0xd8) { i++; continue; }
        const length = jpeg.readUInt16BE(i + 2);
        if ([0xc0, 0xc1, 0xc2].includes(marker)) { size = [jpeg.readUInt16BE(i + 7), jpeg.readUInt16BE(i + 5)]; break; }
        if (length < 2) break;
        i += 2 + length;
    }
    assert.deepEqual(size, [4096, 3370]);
});

test('mage home marker: medallion token and ability decal both keyed by mage id (real state shape)', () => {
    // Real game-state shape: p.mage is the boolean true, p.school holds the mage id.
    const view = { legend: null, players: [{ seat: 0, mage: true, home: 17, school: 'alzur' }, { seat: 1, school: 'wolf' }], closedTavern: null };
    const markers = specialLocationMarkers(view);
    const home = markers.find(m => m.mageHome);
    assert.equal(home.loc, 17);
    assert.equal(home.mage, 'alzur', 'marker carries the mage id for the ability decal');
    assert.equal(home.school, 'alzur', 'medallion token is the mage own token, not the home school crest');
    assert.equal(markerArtwork(home), 'alzur');
    assert.ok(specDecal(home.loc, home.mage), 'ability decal geometry exists for the marker mage');
    // Every mage id draws their own medallion token at whichever home they chose.
    for (const id of Object.keys(SCHOOLS).filter(k => SCHOOLS[k].mage)) {
        const v = { legend: null, players: [{ seat: 0, mage: true, home: 3, school: id }], closedTavern: null };
        const mk = specialLocationMarkers(v).find(m => m.mageHome);
        assert.equal(markerArtwork(mk), id, `${id} token at Kaer Morhen`);
        assert.ok(specDecal(3, mk.mage), `${id} ability decal at loc 3`);
    }
});

test('mage ability tile: its frame sits centred on the printed symbol, inside the measured box', () => {
    for (const [loc, cell] of Object.entries(MAGE_SPEC_CELLS)) {
        for (const [mage, fr] of Object.entries(SPEC_FRAME)) {
            const d = specDecal(Number(loc), mage);
            assert.ok(d && d.size > 0, `${loc}/${mage} decal exists`);
            const fx0 = d.x + (fr.x0 - 0.5) * d.size, fx1 = d.x + (fr.x1 - 0.5) * d.size;
            const fy0 = d.y + (fr.y0 - 0.5) * d.size, fy1 = d.y + (fr.y1 - 0.5) * d.size;
            assert.ok(Math.abs((fx0 + fx1) / 2 - cell.cx) < 1.5 && Math.abs((fy0 + fy1) / 2 - cell.cy) < 1.5,
                `${loc}/${mage}: frame centred on the printed symbol`);
            assert.ok(fx1 - fx0 <= cell.w + 0.5 && fy1 - fy0 <= cell.h + 0.5,
                `${loc}/${mage}: frame fits the measured symbol box`);
        }
    }
});

test('the quest token is a round printed chip, not a square sprite', () => {
    // It sits on the board as a thick disc like a vulnerability token; the artwork must be round,
    // otherwise its square corners hang over the printed cardboard rim.
    const img = pngAlphas(new URL('../client/assets/tokens/quest.png', import.meta.url));
    for (const [x, y] of [[2, 2], [img.w - 3, 2], [2, img.h - 3], [img.w - 3, img.h - 3]])
        assert.ok(img.alpha(x, y) < 8, `quest corner (${x},${y}) transparent`);
    assert.ok(img.alpha(img.w >> 1, img.h >> 1) > 250, 'quest centre opaque');
    assert.ok(img.alpha(img.w >> 1, 2) > 250, 'the face reaches the rim: no gap between the picture and the edge');
});

test('a hunt token shows the hunted monster and the gold coin stays a corner badge', () => {
    // The monster is named by the token itself; the coin is the small badge printed in its corner.
    for (let i = 1; i <= 30; i++) {
        const id = 'MON-' + String(i).padStart(2, '0');
        assert.equal(markerArtwork({ hunt: true, mon: id }), `hunt-${id}`, `${id} token art`);
        assert.ok(existsSync(new URL(`../client/assets/tokens/hunt-${id}.png`, import.meta.url)), `${id} hunt token exists`);
    }
    // A track token kept after its monster left the board has no face to show: the plain coin.
    assert.equal(markerArtwork({ hunt: true }), 'hunt');
    assert.ok(existsSync(new URL('../client/assets/tokens/hunt.png', import.meta.url)), 'plain gold coin exists');
});

// Minimal PNG alpha reader (8-bit RGBA, non-interlaced) for the roundness checks below.
function pngAlphas(path) {
    const buf = readFileSync(path);
    assert.equal(buf.subarray(0, 8).toString('latin1'), '\x89PNG\r\n\x1a\n', 'PNG signature');
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    assert.equal(buf[24], 8, '8-bit channels'); assert.equal(buf[25], 6, 'RGBA colour type'); assert.equal(buf[28], 0, 'non-interlaced');
    const idat = [];
    for (let o = 8; o < buf.length;) {
        const len = buf.readUInt32BE(o), type = buf.subarray(o + 4, o + 8).toString('latin1');
        if (type === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
        o += 12 + len;
        if (type === 'IEND') break;
    }
    const raw = inflateSync(Buffer.concat(idat)), stride = w * 4, out = Buffer.alloc(h * stride);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
        for (let x = 0; x < stride; x++) {
            const a = x >= 4 ? out[y * stride + x - 4] : 0;
            const b = y > 0 ? out[(y - 1) * stride + x] : 0;
            const c = y > 0 && x >= 4 ? out[(y - 1) * stride + x - 4] : 0;
            let v = row[x];
            if (f === 1) v += a;
            else if (f === 2) v += b;
            else if (f === 3) v += (a + b) >> 1;
            else if (f === 4) {
                const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
                v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            } else assert.equal(f, 0, 'filter type');
            out[y * stride + x] = v & 255;
        }
    }
    return { w, h, alpha: (x, y) => out[(y * w + x) * 4 + 3], pixel: (x, y) => [...out.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)] };
}

test('hunt tokens are fully round: transparent corners, opaque centre (monster and coin)', () => {
    for (let i = 1; i <= 30; i++) {
        const id = 'MON-' + String(i).padStart(2, '0');
        const img = pngAlphas(new URL(`../client/assets/tokens/hunt-${id}.png`, import.meta.url));
        for (const [x, y] of [[2, 2], [img.w - 3, 2], [2, img.h - 3], [img.w - 3, img.h - 3]])
            assert.ok(img.alpha(x, y) < 8, `${id} corner (${x},${y}) transparent — token is round, not square`);
        assert.ok(img.alpha(img.w >> 1, img.h >> 1) > 250, `${id} centre opaque`);
        // The coin badge: gold in the lower right corner, small (the monster face keeps the middle).
        const [r, g, b, a] = img.pixel(Math.round(img.w * 0.79), Math.round(img.h * 0.79));
        assert.ok(a > 250, `${id} coin badge opaque`);
        assert.ok(r > 150 && g > 110 && b < 130 && r > b + 60, `${id} coin badge is gold: ${r},${g},${b}`);
    }
});

test('ciri gets her Elder Blood decal marker at her home (Kaer Morhen)', () => {
    const view = { legend: null, players: [{ seat: 0, school: 'ciri', home: 3 }, { seat: 1, school: 'wolf', home: 3 }], closedTavern: null };
    const markers = specialLocationMarkers(view);
    const ciri = markers.find(m => m.ciriSpec);
    assert.ok(ciri && ciri.loc === 3, 'ciri-spec marker at Kaer Morhen');
    assert.equal(markers.filter(m => m.ciriSpec).length, 1, 'only for the Ciri player');
    const d = specDecal(3, 'ciri');
    assert.ok(d && d.size > 0, 'ciri decal geometry exists');
});

test('ships sit closer to their cities than before', () => {
    for (const loc of [1, 5, 9, 12, 13]) assert.ok(Math.abs(shipOffset(loc)[0]) <= 130, `loc ${loc} ship pulled in`);
    for (const loc of [19, 20, 21]) assert.ok(Math.abs(shipOffset(loc)[0]) <= 125, `loc ${loc} ship pulled in`);
    assert.ok(Math.abs(shipOffset(31)[0]) <= 205, 'island ships pulled in');
});
