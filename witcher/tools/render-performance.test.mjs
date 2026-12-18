import test from 'node:test';
import assert from 'node:assert/strict';
import { boardScaling, reliefStepForAdapter } from '../client/render-performance.mjs';

test('terrain detail stays full on NVIDIA and falls back only for integrated/software renderers', () => {
    assert.equal(reliefStepForAdapter('ANGLE (NVIDIA GeForce RTX 3060)'), 3);
    assert.equal(reliefStepForAdapter('ANGLE (Intel UHD Graphics 770)'), 6);
    assert.equal(reliefStepForAdapter('llvmpipe (LLVM 18)'), 6);
});

test('resolution budget leaves normal displays alone and limits 4K fill rate', () => {
    assert.equal(boardScaling(1280, 720), 1);
    assert.equal(boardScaling(1920, 1080), 1);
    assert.equal(boardScaling(3840, 2160), 2);
    assert.equal(boardScaling(0, 0), 1);
});
