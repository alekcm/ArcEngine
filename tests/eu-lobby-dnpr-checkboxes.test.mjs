// DNPR toggles live on the Realm buttons in the lobby choice grid: a
// checkbox with a light-green background when the minor faction is in,
// a tooltip explaining the state, and a click that toggles WITHOUT seating
// the player. By default exactly the book-printed DNPRs are included.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts, stub } from './browser-scripts.mjs';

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

test('unticking a DNPR refreshes the painted preview even before the room is connected', () => {
    const env = loadScripts(LAYER);
    const sc = byId(env, 'S2-01');
    const { ctx } = harness(env, sc);
    const sent = [];
    ctx._onLobby = (action, payload) => sent.push([action, payload]);
    ctx._lobbyConnected = false;
    ctx._lobbyPreview = { scenario: 'S2-01', dnprs: ['denmark', 'portugal', 'mamluks'] };
    ctx._toggleDnpr('denmark');
    assert.deepEqual(JSON.parse(JSON.stringify(ctx._lobbyPreview.dnprs)).sort(), ['mamluks', 'portugal'],
        'the map preview no longer paints the unticked DNPR');
    const previews = sent.filter(([a]) => a === 'preview');
    assert.equal(previews.length, 1, 'preview action fired while not connected');
    assert.deepEqual(JSON.parse(JSON.stringify(previews[0][1].dnprs)).sort(), ['mamluks', 'portugal']);
});

test('lobby seat signatures are HTML plaques: player name, bot tag, minor tag', () => {
    const el = () => ({ style: {}, className: '', textContent: '', listeners: {}, remove() {},
        addEventListener(type, fn) { this.listeners[type] = fn; } });
    const doc = { createElement: () => el() };
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: stub(), document: doc });
    const W = env.get('EUWorld3D');
    const prov = (name, owner, capital) => ({ name, owner, capital: !!capital, size: true, board: 'europe', area: name + 'Area', x: 0, z: 0 });
    W._lobby = true;
    W._labelRoot = { children: [], appendChild(e) { this.children.push(e); } };
    W._map = {
        realms: { france: {}, spain: {}, portugal: {} },
        provinces: [prov('Paris', 'france', true), prov('Madrid', 'spain', true), prov('Lisboa', 'portugal', true)],
        provinceByName: {},
    };
    for (const p of W._map.provinces) W._map.provinceByName[p.name] = p;
    W.setScenarioPreview({
        realms: ['france', 'spain'], dnprs: ['portugal'],
        seats: {
            france: { name: 'Alice', bot: false },
            spain: { name: 'Бот', bot: true },
            portugal: { name: 'Малая держава', bot: false, minor: true },
        },
        holdings: { Paris: 'france', Madrid: 'spain', Lisboa: 'portugal' },
        offLimits: [], offLimitsSeas: [],
    });
    assert.equal(W._seatLabels.size, 3, 'one signature per capital at the table');
    assert.equal(W._seatLabels.get('france').el.textContent, 'Alice');
    assert.equal(W._seatLabels.get('france').el.className, 'seat-sig');
    assert.equal(W._seatLabels.get('spain').el.textContent, 'Бот');
    assert.equal(W._seatLabels.get('spain').el.className, 'seat-sig bot');
    assert.equal(W._seatLabels.get('portugal').el.textContent, 'Малая держава');
    assert.equal(W._seatLabels.get('portugal').el.className, 'seat-sig minor');
    assert.equal(W._preview.capitalOf.portugal, 'Lisboa', 'DNPR capital resolved from its painted holdings');
    // Clicking a plaque routes exactly like clicking its capital city.
    const clicks = [];
    W._selectCb = meta => clicks.push(meta);
    W._seatLabels.get('france').el.listeners.click({ stopPropagation() {} });
    W._seatLabels.get('portugal').el.listeners.click({ stopPropagation() {} });
    assert.deepEqual(JSON.parse(JSON.stringify(clicks)), [{ kind: 'province', name: 'Paris' }, { kind: 'province', name: 'Lisboa' }]);
    W.setScenarioPreview(null);
    assert.equal(W._seatLabels.size, 0, 'signatures exist only in the lobby preview');
});

test('every scenario carries the book Historical Background text', () => {
    const env = loadScripts(LAYER);
    const all = env.get('EU_DATA').scenarios.scenarios.filter(s => /^S[1-4]-/.test(s.id));
    assert.equal(all.length, 32);
    for (const sc of all)
        assert.ok(typeof sc.background === 'string' && sc.background.length > 100,
            `${sc.id}: historical background text present`);
    assert.ok(all.find(s => s.id === 'S2-01').background.includes('Varna'), 'S2-01 text is the book section');
});

test('historical background opens the book text; setup changes lists the setup bullets', () => {
    const FULL = ['EUData', 'EUI18n', 'EUPresentation', 'EUGeography', 'EURulesData', 'EUPlayers', 'EUBudget', 'EUTrade',
        'EUEffects', 'EURebels', 'EUNpr', 'EUSiege', 'EUState', 'EUBot', 'EUColonies', 'EURules', 'EUHud']
        .map(f => 'js/eu/' + f + '.js');
    const env = loadScripts(FULL);
    const H = env.get('EUHud');
    const dlg = { open: false, showModal() { this.open = true; } };
    const ctx = Object.create(H);
    ctx._scenarioChoice = 'S2-01';
    ctx._variantChoice = [];
    ctx._els = { dialog: dlg, dialogBody: { innerHTML: '' } };
    ctx._openHistoricalBackground();
    assert.equal(dlg.open, true, 'historical background window opens');
    assert.ok(ctx._els.dialogBody.innerHTML.includes('Varna'), 'shows the book Historical Background, not rules');
    assert.ok(!ctx._els.dialogBody.innerHTML.includes('Области вне игры'), 'no setup-change bullets in the historical text');
    dlg.open = false;
    ctx._openSetupChanges();
    assert.equal(dlg.open, true, 'setup changes window opens');
    assert.ok(ctx._els.dialogBody.innerHTML.includes('Области вне игры'), 'lists the preparation changes');
});
