import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseFigureSpot, intersectsCircleRect } from '../client/figure-layout.mjs';

test('figure footprint clears plaques and neighbouring buildings', () => {
    const obstacles = [{ x0: 80, y0: -40, x1: 290, y1: 65 }, { x: -160, y: -100, r: 90 }, { x: 0, y: 0, r: 70 }];
    const radius = 100;
    const spot = chooseFigureSpot([0, 0], radius, obstacles, { x0: -600, y0: -600, x1: 600, y1: 600 });
    assert.equal(spot.collisions, 0);
    assert.ok(!intersectsCircleRect(spot.x, spot.y, radius, obstacles[0]));
    assert.ok(Math.hypot(spot.x + 160, spot.y + 100) >= radius + 90);
    assert.ok(Math.hypot(spot.x, spot.y) >= radius + 70);
});

test('layout stays within the board, including for large legendary figures', () => {
    const spot = chooseFigureSpot([3900, 3150], 170, [{ x: 3900, y: 3150, r: 90 }], { x0: 0, y0: 0, x1: 4096, y1: 3370 });
    assert.equal(spot.collisions, 0);
    assert.ok(spot.x + 170 <= 4096 && spot.y + 170 <= 3370);
});
