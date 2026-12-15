// The command dock is a view of server-provided permissions, never a rules engine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.EUPresentation = require('../js/eu/EUPresentation.js');
globalThis.EUI18n = require('../js/eu/EUI18n.js');
const hud = require('../js/eu/EUHud.js');

function setup() {
    const elements = new Map();
    const classes = { toggle() {} };
    hud.root = {
        classList: classes,
        querySelector(selector) {
            if (!elements.has(selector)) elements.set(selector, { textContent: '', innerHTML: '' });
            return elements.get(selector);
        },
        querySelectorAll() { return []; },
    };
    hud._actions = Object.fromEntries(['draw', 'collect', 'end', 'bot', 'pass', 'move', 'build', 'siege', 'fight', 'retreat', 'phase']
        .map(key => [key, { hidden: false, disabled: false, classList: classes }]));
    hud._hand = []; hud._drawTaken = false;
    hud._view = { seats: [{ realm: 'england' }, { realm: 'france' }], action: { passed: [] } };
    return hud._actions;
}

test('draw prompt distinguishes drawing, settling unpaid cards and phase advance', () => {
    const actions = setup();
    hud.setControls({ phase: 'draw', isHost: true, canDraw: true });
    assert.equal(actions.draw.disabled, false);
    assert.equal(actions.phase.disabled, true);
    hud.setDrawTaken(true); hud._hand = [{ paid: false }];
    hud.setControls({ phase: 'draw', isHost: true });
    assert.equal(actions.draw.hidden, true);
    assert.equal(actions.phase.disabled, true);
    hud._hand = [{ paid: true }];
    hud.setControls({ phase: 'draw', isHost: true });
    assert.equal(actions.phase.disabled, false);
});

test('bot turns and all-passed action phases expose only the appropriate next step', () => {
    const actions = setup();
    hud.setControls({ phase: 'action', isHost: true, canBot: true });
    assert.equal(actions.bot.hidden, false);
    assert.equal(actions.end.hidden, true);
    assert.equal(actions.move.hidden, true);
    assert.equal(actions.phase.hidden, true);
    hud._view.action.passed = [0, 1];
    hud.setControls({ phase: 'action', isHost: true });
    assert.equal(actions.bot.hidden, true);
    assert.equal(actions.phase.hidden, false);
    assert.match(actions.phase.innerHTML, /К миру/);
});

test('income collection is one-shot and guests cannot advance the table clock', () => {
    const actions = setup();
    hud.setControls({ phase: 'income', isHost: true, canCollect: true });
    assert.equal(actions.collect.hidden, false);
    assert.equal(actions.collect.disabled, false);
    assert.equal(actions.phase.disabled, true);
    hud.setControls({ phase: 'income', isHost: true, incomeCollected: true });
    assert.equal(actions.collect.hidden, true);
    assert.equal(actions.phase.disabled, false);
    hud.setControls({ phase: 'cleanup', isHost: false });
    assert.equal(actions.phase.hidden, true);
});
