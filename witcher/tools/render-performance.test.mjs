import test from 'node:test';
import assert from 'node:assert/strict';
import { boardScaling } from '../client/render-performance.mjs';

test('resolution budget leaves normal displays alone and limits 4K fill rate', () => {
    assert.equal(boardScaling(1280, 720), 1);
    assert.equal(boardScaling(1920, 1080), 1);
    assert.equal(boardScaling(3840, 2160), 2);
    assert.equal(boardScaling(0, 0), 1);
});
