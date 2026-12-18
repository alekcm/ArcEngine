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
        plateau: [{ x: 320, y: 320, r: 32, h: 0.12 }],
        flat: [{ x: 480, y: 320, rx: 24, ry: 24 }, { x: 100, y: 560, rx: 24, ry: 24 }] });
    const at = (x, y) => sample(field, 80, 80, x / 8, y / 8);
    assert.ok(Math.abs(at(320, 320) - 0.12) < 1e-5);
    // A clearing is cut into the ground at the height it finds there: level, but neither a shelf
    // lifted off the plain nor a crater sunk into a mountainside.
    const slope = at(480, 320);
    for (const [dx, dy] of [[-8, 0], [8, 0], [0, -8], [0, 8]]) {
        assert.ok(Math.abs(at(480 + dx, 320 + dy) - slope) < 1e-5, 'the clearing is level');
    }
    assert.ok(slope > BASE_Y + 0.005 && slope < 0.12, 'on a mountainside it keeps to the slope');
    assert.ok(Math.abs(at(100, 560) - at(220, 560)) < 0.01, 'on the plain it rests on the plain');
});
