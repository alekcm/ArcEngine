import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

// Parse the JPEG frame, without requiring external image tools in the test suite.
function size(file) {
    const b = readFileSync(file); assert.equal(b.readUInt16BE(0), 0xffd8, file);
    let p = 2;
    while (p + 9 < b.length) {
        assert.equal(b[p++], 0xff, file); let marker = b[p++];
        while (marker === 0xff) marker = b[p++];
        if ([0xc0,0xc1,0xc2].includes(marker)) return [b.readUInt16BE(p+5), b.readUInt16BE(p+3)];
        p += b.readUInt16BE(p);
    }
    throw new Error('Missing JPEG frame: ' + file);
}

test('all catalogued artwork uses compact frame-free source-sheet crops', () => {
    const env = loadScripts(['js/eu/EUCardArt.js']);
    const files = Object.values(env.get('EU_CARD_ART'));
    assert.equal(files.length, 217);
    assert.equal(new Set(files).size, files.length);
    assert.deepEqual(new Set(files.map(f => f.split('/').pop())), new Set(readdirSync('assets/eu/art')));
    for (const file of files) {
        const [w,h] = size(file);
        if (/event-/.test(file)) { assert.ok(w >= 275 && w <= 277, file); assert.ok(h >= 135 && h <= 137, file); }
        else { assert.ok(w >= 195 && w <= 197, file); assert.ok(h >= 93 && h <= 95, file); }
    }
    const builder = readFileSync('tools/make-eu-atlas.py', 'utf8');
    assert.match(builder, /extract-eu-card-art\.py/);
});
