// Screen-space map labels must use the same pose as the rendered board, with no
// second CSS animation and no coarse angular cache that skips visible motion.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const world = require('../js/eu/EUWorld3D.js');

function labels() {
    let writes = 0, projections = 0, transform = '';
    const style = { set transform(value) { writes++; transform = value; }, get transform() { return transform; } };
    const label = { x: 200, z: 200, y: 57, province: 'Paris', area: 'SEINE',
        el: { textContent: 'Paris', style, classList: { toggle() {} } } };
    const app = Object.assign(Object.create(world), {
        camera: { alpha: 0, beta: .52, radius: 2200, fov: .68, target: { x: 0, y: 25, z: 0 } },
        engine: { getRenderWidth: () => 1600, getRenderHeight: () => 1000 },
        _labelRoot: { clientWidth: 1600, clientHeight: 1000 },
        _labels: [label], _tokens: [], _moving: [], _moveNames: new Set(),
        _selection: 'Paris', _selectionArea: 'SEINE', _labelsOn: true, _lastPose: '', _lobby: false,
        project() {
            projections++;
            const c = this.camera;
            return { x: 600 + c.alpha * 1000 + c.target.x + c.fov * 20,
                y: 200 + c.beta * 1000 + c.target.y - c.radius / 100, visible: true };
        },
    });
    return { app, label, writes: () => writes, projections: () => projections };
}

test('map buttons preserve colour feedback but never transition their projected transform', () => {
    const css = readFileSync(new URL('../assets/eu/eu3d.css', import.meta.url), 'utf8');
    const rule = /#eu-map-labels\s+button\s*\{([^}]+)\}/.exec(css);
    assert.ok(rule, 'city and army buttons must override the generic animated button transform');
    const transition = /(?:^|;)\s*transition\s*:\s*([^;]+)/.exec(rule[1]);
    assert.ok(transition, 'an explicit scoped shorthand prevents inherited timing from moving the label');
    assert.doesNotMatch(transition[1], /(?:^|,)\s*(?:all|transform|translate|rotate|scale)\b/);
    assert.match(transition[1], /\bcolor\b/);
});

test('small orbit and tilt changes update labels every rendered pose, not every .01 radians', () => {
    for (const axis of ['alpha', 'beta']) {
        const { app, label, writes } = labels();
        app._updateLabels(); const initial = label.el.style.transform;
        for (let frame = 0; frame < 4; frame++) {
            app.camera[axis] += .0005;
            app._updateLabels();
            assert.equal(writes(), frame + 2, axis + ': a sub-degree motion must not reuse a stale position');
        }
        assert.notEqual(label.el.style.transform, initial);
        const at = app.project();
        assert.equal(label.el.style.transform, `translate(${at.x}px,${at.y + 8}px) translateX(-50%)`);
    }
});

test('vertical focus and lens changes also invalidate the label projection', () => {
    const { app, writes } = labels();
    app._updateLabels();
    app.camera.target.y += 1; app._updateLabels(); assert.equal(writes(), 2);
    app.camera.fov += .001; app._updateLabels(); assert.equal(writes(), 3);
});

test('a stationary camera still skips label writes, while explicit invalidation refreshes once', () => {
    const { app, writes, projections } = labels();
    app._updateLabels();
    for (let i = 0; i < 8; i++) app._updateLabels();
    assert.equal(writes(), 1); assert.equal(projections(), 1);
    app._lastPose = ''; app._updateLabels();
    assert.equal(writes(), 2); assert.equal(projections(), 2);
});

test('labels project after the scene has updated and rendered the current camera, in the same frame', () => {
    const { app, label } = labels();
    const calls = [];
    app.scene = { render() { calls.push('scene'); app.camera.alpha += .0005; } };
    const update = app._updateLabels;
    app._updateLabels = function () { calls.push('labels'); update.call(this); };
    app.renderFrame();
    assert.deepEqual(calls, ['scene', 'labels']);
    const p = app.project();
    assert.equal(label.el.style.transform, `translate(${p.x}px,${p.y + 8}px) translateX(-50%)`);
});

test('off-zoom labels are not projected and sort cache responds to priority changes', () => {
    const { app, label, projections } = labels();
    const other = { x: 0, y: 1, z: 0, province: 'Other', area: 'OTHER',
        el: { textContent: 'Other', style: {}, classList: { toggle() {} } } };
    app._labels.push(other); app.camera.radius = 5000;
    app._updateLabels();
    assert.equal(projections(), 1); assert.equal(other.el.hidden, true);
    const sorted = app._labelSortCache.labels;
    app.camera.alpha += .001; app._updateLabels();
    assert.equal(app._labelSortCache.labels, sorted);
    app._selection = 'Other'; app._lastPose = ''; app._updateLabels();
    assert.notEqual(app._labelSortCache.labels, sorted);
    assert.equal(other.el.hidden, false);
    assert.equal(label.el.hidden, true);
});
