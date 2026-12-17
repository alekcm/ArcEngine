import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proceduralField, sample, fillPolys } from '../client/relief-height.mjs';
import { ATLAS_REGIONS, PEAKS, RIVERS, FORESTS, WEST_SEA, LAKES, BASE_Y, WATER_Y, STEP } from '../client/terrain-data.mjs';

test('authored terrain has finite heights, mountains, sea and island land', () => {
    const w = 512, h = 414;
    const sea = [WEST_SEA, ...ATLAS_REGIONS.flatMap(r => r.sea || []), ...LAKES];
    const land = ATLAS_REGIONS.flatMap(r => r.land || []);
    const field = proceduralField(w, h, { step: STEP, peaks: PEAKS, rivers: RIVERS, sea, land, edge: 0 });
    assert.ok(field.every(Number.isFinite));
    const at = (x, y) => sample(field, w, h, x / STEP, y / STEP);
    assert.ok(at(3600, 200) > BASE_Y + 0.1, 'mountain rises');
    assert.ok(at(1000, 1700) < WATER_Y, 'western sea is below water');
    assert.ok(at(550, 1750) > WATER_Y, 'Skellige remains land');
    assert.ok(FORESTS.length > 0);
    assert.equal(fillPolys(w, h, STEP, land)[Math.round(1750 / STEP) * w + Math.round(550 / STEP)], 1);
});

test('building terraces and location clearings remain level', () => {
    const field = proceduralField(80, 80, { step: 8, edge: 0, peaks: [[320, 320, 180, 0.25]],
        plateau: [{ x: 320, y: 320, r: 32, h: 0.12 }], flat: [{ x: 480, y: 320, rx: 24, ry: 24 }] });
    const at = (x, y) => sample(field, 80, 80, x / 8, y / 8);
    assert.ok(Math.abs(at(320, 320) - 0.12) < 1e-5);
    assert.ok(Math.abs(at(480, 320) - BASE_Y) < 1e-5);
});
