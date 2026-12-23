// DNPR toggles live on the Realm buttons in the lobby choice grid: a
// checkbox with a light-green background when the minor faction is in,
// a tooltip explaining the state, and a click that toggles WITHOUT seating
// the player. By default exactly the book-printed DNPRs are included.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'];

function harness(env, sc, picked = []) {
    const H = env.get('EUHud');
    const box = { hidden: false, innerHTML: 'stale' };
    const buttons = new Map();
    const makeButton = realm => ({
        dataset: { realmPick: realm },
        title: '', textContent: '',
        classList: (() => { const s = new Set(); return {
            contains: c => s.has(c), toggle: (c, f) => { f ? s.add(c) : s.delete(c); }, _set: s }; })(),
        setAttribute() {},
        querySelector: () => ({ textContent: '' }),
    });
    const ctx = Object.assign(Object.create(H), {
        root: {
            querySelector: sel => sel === '#eu-scenario-dnprs' ? box : null,
            querySelectorAll: sel => { const m = String(sel).match(/data-realm-pick="([^"]+)"/); const b = m && buttons.get(m[1]); return b ? [b] : []; },
        },
        _variantChoice: picked, _dnprChoice: null, _dnprFor: null, _dnprTouched: false,
        _dnprListNow: null, _dnprPrinted: null, _dnprScenario: null, _dnprSeen: null,
        _lobbyConnected: false, _onLobby: null, _lobbyPreview: null,
        _scenarioChoice: sc.id,
    });
    ctx._renderLobbyDnprs(sc);
    return { ctx, box, buttons, makeButton };
}

const byId = (env, id) => env.get('EU_DATA').scenarios.scenarios.find(s => s.id === id);

test('by default only the book-printed DNPRs are included; the old section is gone', () => {
    const env = loadScripts(LAYER);
    const sc = byId(env, 'S2-01');
    const { ctx, box } = harness(env, sc);
    assert.deepEqual([...ctx._dnprChoice].sort(), ['denmark', 'mamluks', 'portugal']);
    assert.equal(box.hidden, true, 'no separate DNPR section anymore');
    assert.equal(box.innerHTML, '');
    assert.equal(ctx._dnprsPayload(), null, 'untouched sends nothing (server default = printed)');
    assert.deepEqual(JSON.parse(JSON.stringify(ctx._lobbyDnprPaint(sc, []))).sort(), ['denmark', 'mamluks', 'portugal']);
});

test('unticking a DNPR updates choice, payload colours and the painted set', () => {
    const env = loadScripts(LAYER);
    const sc = byId(env, 'S2-01');
    const { ctx } = harness(env, sc);
    ctx._toggleDnpr('denmark');
    assert.equal(ctx._dnprChoice.has('denmark'), false);
    const payload = ctx._dnprsPayload();
    assert.deepEqual(JSON.parse(JSON.stringify(payload.dnprs)).sort(), ['mamluks', 'portugal']);
    assert.equal(payload.colours.denmark, undefined);
    assert.ok(payload.colours.portugal && payload.colours.mamluks, 'remaining DNPRs keep their printed colours');
    assert.deepEqual(JSON.parse(JSON.stringify(ctx._lobbyDnprPaint(sc, []))).sort(), ['mamluks', 'portugal']);
    ctx._toggleDnpr('denmark');
    assert.equal(ctx._dnprChoice.has('denmark'), true);
});

test('variant-forced DNPRs are always on and cannot be unticked', () => {
    const env = loadScripts(LAYER);
    const sc = byId(env, 'S3-02');
    const { ctx } = harness(env, sc, ['no-bots']);
    const forced = ctx._dnprListNow.filter(d => d.forced).map(d => d.realm);
    assert.deepEqual(JSON.parse(JSON.stringify(forced)).sort(), ['france', 'spain']);
    assert.ok(ctx._dnprChoice.has('france') && ctx._dnprChoice.has('spain'));
    ctx._toggleDnpr('france');
    assert.equal(ctx._dnprChoice.has('france'), true, 'forced stays on');
    assert.equal(ctx._dnprTouched, false, 'a blocked toggle does not dirty the payload');
});

test('removeDnprs variants drop the ticked-off DNPR from the effective list', () => {
    const env = loadScripts(LAYER);
    const sc = byId(env, 'S3-06');
    const { ctx } = harness(env, sc, ['solo-3-bots']);
    assert.equal(ctx._dnprListNow.some(d => d.realm === 'austria'), false);
    assert.equal(ctx._dnprChoice.has('austria'), false);
});

test('a DNPR realm click toggles the faction instead of seating the player', () => {
    const env = loadScripts(LAYER);
    const H = env.get('EUHud');
    const sc = byId(env, 'S2-01');
    const { ctx } = harness(env, sc);
    let chosen = null, dropped = false;
    ctx._chooseRealm = id => { chosen = id; };
    ctx._dropRealm = () => { dropped = true; };
    // Route exactly like the real click handler's DNPR branch.
    const route = id => {
        if ((ctx._dnprListNow || []).some(x => x.realm === id)) { ctx._toggleDnpr(id); return; }
        if (id === ctx._realmChoice) ctx._dropRealm(); else ctx._chooseRealm(id);
    };
    route('denmark');
    assert.equal(chosen, null, 'not seated');
    assert.equal(dropped, false);
    assert.equal(ctx._dnprChoice.has('denmark'), false, 'faction toggled off');
    assert.equal(typeof H._toggleDnpr, 'function');
});
