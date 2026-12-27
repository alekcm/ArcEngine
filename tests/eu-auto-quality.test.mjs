import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const world = require('../js/eu/EUWorld3D.js');

function device(baseScale = 2 / 3) {
    const changes = [], scales = [];
    const w = Object.assign(Object.create(world), {
        camera: {alpha:0, beta:0.5, radius:1000, target:{x:0,y:0,z:0}},
        engine: {setHardwareScalingLevel(n) {scales.push(n);}}, scene:{shadowsEnabled:true},
        _quality:{level:0,baseScale,started:null,lastNow:null,lastPose:null,lastMotion:0,sampleMs:0,frames:0,slow:0,lastChange:0,lastLabels:0},
        _onQualityChange: level => changes.push(level),
    });
    return {w, scales, changes};
}
function frames(w, start, count, step, move = true, visible = true) {
    for (let i = 1; i <= count; i++) {
        if (move) w.camera.target.x += 1;
        w.observePerformance(start + i * step, visible);
    }
    return start + count * step;
}

test('only sustained slow camera movement lowers local quality, in stages', () => {
    const slow = device(), fast = device();
    let t = 0;
    slow.w.observePerformance(t); fast.w.observePerformance(t);
    t = frames(slow.w, t, 310, 16, false); // startup, without camera movement
    frames(fast.w, 0, 310, 16, false);
    t = frames(slow.w, t, 55, 50);
    assert.equal(slow.w._quality.level, 1);
    assert.equal(slow.w.scene.shadowsEnabled, false);
    assert.deepEqual(slow.scales, [1]);
    assert.deepEqual(slow.changes, [1]);
    assert.equal(fast.w._quality.level, 0);
    assert.deepEqual(fast.scales, []);
    t = frames(slow.w, t, 170, 50); // cooldown is measured in real time
    t = frames(slow.w, t, 55, 50);
    assert.equal(slow.w._quality.level, 2);
    assert.deepEqual(slow.scales, [1, 1.5]);
    assert.deepEqual(slow.changes, [1, 2]);
    frames(slow.w, t, 300, 50);
    assert.equal(slow.w._quality.level, 2);
});

test('good frame rates, isolated stalls, idle frames and hidden tabs do not reduce quality', () => {
    const {w, scales} = device();
    let t = 0; w.observePerformance(t);
    t = frames(w, t, 320, 16, false);
    t = frames(w, t, 500, 16);
    t = frames(w, t, 1, 700); // one stall cannot dominate a window
    t = frames(w, t, 300, 16);
    t = frames(w, t, 100, 100, false); // slow but not moving
    t = frames(w, t, 100, 100, true, false); // background tab
    t = frames(w, t, 200, 16);
    assert.equal(w._quality.level, 0);
    assert.equal(w.scene.shadowsEnabled, true);
    assert.deepEqual(scales, []);
});

test('lower-quality label projection is throttled but catches up and rendering continues', () => {
    const {w} = device(); let renders = 0, updates = 0;
    w.scene.render = () => renders++; w._updateLabels = () => updates++;
    w.renderFrame(100); w.renderFrame(116);
    assert.equal(updates, 2, 'normal quality remains unchanged');
    w._quality.level = 1;
    w.renderFrame(120); w.renderFrame(145); w.renderFrame(160);
    assert.equal(renders, 5);
    assert.equal(updates, 3);
    w.renderFrame(205);
    assert.equal(updates, 4, 'latest pose is projected after the interval');
});

test('sustained smooth motion restores quality in stages without flicker', () => {
    const {w,scales,changes}=device(); let t=0; w.observePerformance(t);
    t=frames(w,t,320,16,false); t=frames(w,t,60,50);
    t=frames(w,t,220,50); assert.equal(w._quality.level,2);
    t=frames(w,t,700,16); assert.equal(w._quality.level,2);
    t=frames(w,t,400,16); assert.equal(w._quality.level,1);
    t=frames(w,t,1000,16); assert.equal(w._quality.level,0);
    assert.equal(w.scene.shadowsEnabled,true);
    assert.equal(scales.at(-1),w._quality.baseScale);
    assert.deepEqual(changes,[1,2,1,0]);
});
