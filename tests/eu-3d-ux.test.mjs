// Focused tests for the 3D client UX and world-interaction redesign:
// authoritative EUView projections, controller army/navy/guide/autobot/infoAct
// wiring, Babylon NullEngine targeting meshes, HUD markup & listener hygiene,
// and i18n/icon completeness.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { loadScripts } from './browser-scripts.mjs';
import { page } from './eu-page.mjs';
const require = createRequire(import.meta.url);
const B = require('../libs/babylon.js');
const plain = x => JSON.parse(JSON.stringify(x));

function startS201(realm = 'ottomans') {
    const P = page(), R = P.env.get('EURules'), D = P.env.get('EURulesData');
    const state = P.State.create({ scenario: 'S2-01', seed: 1444 });
    state.seats.push({ seat: 0, name: 'Host', realm: null, host: true, ready: false, connected: true });
    const cmd = (c, seat = 0) => {
        const r = R.apply(state, c, { seat });
        assert.equal(r.ok, true, `${JSON.stringify(c)}: ${r.reason}`);
    };
    cmd({ t: 'pickRealm', realm });
    const mc = P.View.build(state, 0).missionChoice;
    cmd({ t: 'pickMissions', ids: mc.options.slice(0, mc.picks).map(m => m.id) });
    const others = ['ottomans', 'france', 'castile', 'england', 'austria', 'poland'].filter(r => r !== realm);
    others.forEach((r, i) => cmd({ t: 'botSeat', seat: i + 1, realm: r, difficulty: 'easy' }));
    cmd({ t: 'setReady', ready: true });
    cmd({ t: 'start' });
    return { P, R, D, state, cmd, view: () => P.View.build(state, 0) };
}

function makeController(opts = {}) {
    const sent = [], toasts = [], calls = [];
    const handlers = {};
    const map = {
        year: 1444,
        realms: {
            ottomans: { name: 'Османы' },
            austria: { name: 'Австрия' },
            byzantium: { name: 'Византия' },
        },
        provinces: [
            { name: 'Edirne', area: 'MACEDONIA & THRACE', owner: 'ottomans', tax: 3, port: true, capital: true, x: 100, z: 100, religion: 'orthodox' },
            { name: 'Selanik', area: 'MACEDONIA & THRACE', owner: 'ottomans', tax: 2, port: true, x: 120, z: 110, religion: 'orthodox' },
            { name: 'Silistre', area: 'WALLACHIA & BULGARIA', owner: 'ottomans', tax: 1, port: true, x: 140, z: 80, religion: 'orthodox' },
            { name: 'Athens', area: 'GREECE', owner: 'ottomans', tax: 2, port: true, x: 110, z: 160, religion: 'orthodox' },
            { name: 'Wien', area: 'AUSTRIA', owner: 'austria', tax: 4, port: false, capital: true, x: 20, z: 20, religion: 'catholic' },
            { name: 'Cuba', area: 'CARIBBEAN', owner: null, tax: 1, port: true, x: -500, z: 200, religion: null },
        ],
        provinceByName: {},
        areaByName: {
            'MACEDONIA & THRACE': { name: 'MACEDONIA & THRACE', religion: 'orthodox', board: 'europe' },
            'WALLACHIA & BULGARIA': { name: 'WALLACHIA & BULGARIA', religion: 'orthodox', board: 'europe' },
            'AUSTRIA': { name: 'AUSTRIA', religion: 'catholic', hre: true, board: 'europe' },
            'CARIBBEAN': { name: 'CARIBBEAN', religion: null, board: 'distant' },
        },
        seaPositionOf(where) { return { x: 200, z: 200, where }; },
    };
    for (const p of map.provinces) map.provinceByName[p.name] = p;
    const hud = {
        onAction: fn => { handlers.act = fn; },
        onViewAction: fn => { handlers.viewAct = fn; },
        onLobby: fn => { handlers.lobby = fn; },
        onCard: fn => { handlers.card = fn; },
        onEvent: fn => { handlers.event = fn; },
        onContent: fn => { handlers.content = fn; },
        showLobby() {},
        setControls: c => { hud._lastControls = c; calls.push(['controls', c]); },
        setStats: s => calls.push(['stats', s]),
        setHand() {}, setEvents() {}, setDrawTaken() {}, setYear() {}, setRealm() {},
        setActionEnabled: (a, on) => calls.push(['enabled', a, on]),
        setModeButton: (m, on) => calls.push(['mode', m, on]),
        setTargetState: (m, a, n) => calls.push(['target', m, a, n]),
        setForces: (list, sel) => calls.push(['forces', list, sel]),
        setGuide: (banner, steps) => calls.push(['guide', banner, steps]),
        setAutoBot: on => calls.push(['autobot', on]),
        setMapLayer: l => calls.push(['layer', l]),
        setTab: tab => calls.push(['tab', tab]),
        showInfo: (title, rows, tags, meta) => calls.push(['info', title, rows, tags, meta]),
        showArea: (area, cities, armies, meta) => calls.push(['area', area, cities, armies, meta]),
        hideInfo: () => calls.push(['hideInfo']),
        toast: msg => toasts.push(msg),
        ...(opts.withRecruit !== false ? { openRecruit: (v, o) => calls.push(['openRecruit', o]) } : {}),
        openCatalog: (v, c) => calls.push(['openCatalog', c]),
    };
    const world = {
        _layer: 'political',
        onSelect: fn => { handlers.select = fn; },
        applyView() {},
        select: name => calls.push(['wSelect', name]),
        selectArea: area => calls.push(['wSelectArea', area]),
        selectToken: (w, t) => calls.push(['wSelectToken', w, t]),
        showMoveTargets: (names, src, o) => calls.push(['moveTargets', names, o]),
        showNavalTargets: (targets, src, o) => calls.push(['navalTargets', targets, src, o]),
        setTargetCursor: mode => calls.push(['cursor', mode]),
        setCanAct: on => calls.push(['canAct', on]),
        focus() {}, resetView() {},
        seaLabel: w => w === 'port:Edirne' ? 'Порт Эдирне' : w,
        tradeNodeInfo: id => ({ id, name: 'Константинополь', maritime: true, expanded: false, merchants: [], zones: [], pirates: 0, provinces: ['Edirne'], x: 100, z: 100 }),
        setLayer: l => { world._layer = l; calls.push(['wLayer', l]); },
    };
    const client = {
        connected: true,
        init(cbs) { this.cbs = cbs; },
        send(cmd) { sent.push(plain(cmd)); return true; },
    };
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUGame3D.js'], {
        EUNet: { seat: 0, code: 'T' },
    });
    const game = env.get('EUGame3D');
    game.init({ map, world, hud, client });
    return { game, map, hud, world, client, sent, toasts, calls, handlers };
}

function sampleActionView(overrides = {}) {
    return {
        phase: 'play',
        opts: { startYear: 1444 },
        turn: { age: 1, round: 1, phase: 'action', seat: 0 },
        seats: [{ seat: 0, realm: 'ottomans', host: true, you: true, name: 'Host' }],
        mats: {
            '0': {
                id: 'ottomans', ducats: 15, manpowerAvailable: 5, stability: 0, prestige: 3,
                monarch: { adm: 3, dip: 4, mil: 2 },
                claims: ['AUSTRIA'], cores: [], influence: [{ area: 'AUSTRIA', value: 2 }],
                armies: [
                    { where: 'MACEDONIA & THRACE', units: [{ type: 'infantry', count: 2 }] },
                    { where: 'AEGEAN SEA', units: [{ type: 'lightShip', count: 1 }, { type: 'galley', count: 3 }] },
                ],
            },
            '1': { id: 'austria' },
        },
        sieges: {
            provinces: [
                { name: 'Edirne', area: 'MACEDONIA & THRACE', owner: 'ottomans' },
                { name: 'Selanik', area: 'MACEDONIA & THRACE', owner: 'ottomans' },
                { name: 'Silistre', area: 'WALLACHIA & BULGARIA', owner: 'ottomans' },
                { name: 'Wien', area: 'AUSTRIA', owner: 'austria' },
            ],
            armies: [{ where: 'MACEDONIA & THRACE', realm: 'ottomans', mine: true, strength: 2 }],
        },
        movement: [{ from: 'MACEDONIA & THRACE', to: 'WALLACHIA & BULGARIA', mil: 1 }],
        naval: [
            { from: 'AEGEAN SEA', to: 'EASTERN MEDITERRANEAN', battle: false, slots: 3 },
            { from: 'AEGEAN SEA', to: 'BLACK SEA', battle: true, slots: 3 },
        ],
        army: { recruitMP: 1, refreshPerPower: 3, ports: ['Edirne'], prices: { infantry: { regular: 2 } }, reserve: { available: 5, exhausted: 0, capacity: 8 } },
        economy: { loans: 0, loanDucats: 5, loanRepay: 6, loanLimit: 5, stability: 0, stabilityMax: 3, stabilityCost: 5, navalMP: 1, fabricateDip: 2, exploreDip: 1, exploreMil: 1, colonizeCost: 4 },
        trade: { canStart: true, pending: [], numbers: { power: 1 } },
        diplo: { warPower: 1, wars: [], influenceAction: { areas: [{ area: 'AUSTRIA' }] } },
        religion: { canConvert: true, areas: [{ area: 'MACEDONIA & THRACE', faith: 'orthodox' }], steps: { convert: { power: 1 } } },
        events: { perRound: 1, cards: [] },
        action: { events: { '0': 0 }, passed: [] },
        battles: [],
        hand: [],
        bots: { canStep: false },
        ...overrides,
    };
}

test('EUView exposes read-only economy and army port/refresh projections matching EURulesData', () => {
    const { D, cmd, view } = startS201('ottomans');
    const v0 = view();
    assert.equal(v0.economy.loans, 0);
    assert.equal(v0.economy.loanDucats, D.LOAN_DUCATS ?? 5);
    assert.equal(v0.economy.loanRepay, D.LOAN_REPAY ?? 6);
    assert.equal(v0.economy.loanLimit, D.LOAN_LIMIT ?? 5);
    assert.equal(v0.economy.stability, 0);
    assert.equal(v0.economy.stabilityMax, D.STABILITY.MAX);
    assert.equal(v0.economy.stabilityCost, D.STABILITY.INCREASE_BASE);
    assert.equal(v0.economy.navalMP, D.NAVAL.ACTIVATION_MP);
    assert.equal(v0.economy.fabricateDip, D.FABRICATE.DIP_PER_CLAIM);
    assert.equal(v0.economy.exploreDip, D.COLONIES.EXPLORE_DIP);
    assert.equal(v0.economy.exploreMil, D.COLONIES.EXPLORE_MIL);
    assert.equal(v0.economy.colonizeCost, D.COLONIES.COLONIZE_COST);
    assert.equal(v0.army.refreshPerPower, 3);
    assert.ok(Array.isArray(v0.army.ports) && v0.army.ports.includes('Edirne'));
    cmd({ t: 'takeLoan' });
    assert.equal(view().economy.loans, 1);
    cmd({ t: 'repayLoan' });
    assert.equal(view().economy.loans, 0);
});

test('EUGame3D stats, controls, guide, forces, and recruit modal/fallback', () => {
    const c = makeController({ withRecruit: true });
    c.game.applyView(sampleActionView());
    const lastStats = c.calls.findLast(x => x[0] === 'stats')[1];
    assert.equal(lastStats.adm, 3);
    assert.equal(lastStats.dip, 4);
    assert.equal(lastStats.mil, 2);
    const lastCtrl = c.calls.findLast(x => x[0] === 'controls')[1];
    assert.equal(lastCtrl.canNaval, true);
    assert.equal(lastCtrl.canTrade, true);
    assert.equal(lastCtrl.canRecruitAny, true);
    assert.equal(lastCtrl.hasArmy, true);
    assert.equal(lastCtrl.hasNavy, true);
    const forces = c.calls.findLast(x => x[0] === 'forces')[1];
    assert.equal(forces.length, 2);
    assert.equal(forces[0].type, 'army');
    assert.equal(forces[1].type, 'navy');
    c.game.action('build');
    assert.ok(c.calls.some(x => x[0] === 'openRecruit'));
    assert.equal(c.sent.length, 0);

    // Without hud.openRecruit, action('build') preserves the 1-infantry fallback.
    const fb = makeController({ withRecruit: false });
    fb.game.applyView(sampleActionView());
    fb.game.select({ kind: 'province', name: 'Edirne' });
    fb.game.action('build');
    assert.deepEqual(fb.sent, [{ t: 'recruit', lines: [{ type: 'infantry', where: 'MACEDONIA & THRACE', count: 1 }] }]);
});

test('EUGame3D army click previews march targets; naval mode sails and guards trade', () => {
    const c = makeController();
    c.game.applyView(sampleActionView());
    c.calls.length = 0;

    // Clicking own army outside march mode shows preview targets.
    c.game.select({ kind: 'token', token: { type: 'army', realm: 'ottomans', province: 'Edirne', area: 'MACEDONIA & THRACE', mine: true } });
    const mt = c.calls.findLast(x => x[0] === 'moveTargets');
    assert.deepEqual(plain(mt[1]), ['Silistre']);
    assert.equal(mt[2].preview, true);

    // Entering move mode turns targets active and sets cursor.
    c.game.action('move');
    assert.equal(c.game.moveMode, true);
    assert.deepEqual(c.calls.findLast(x => x[0] === 'cursor'), ['cursor', 'march']);
    assert.equal(c.calls.findLast(x => x[0] === 'moveTargets')[2].preview, false);

    // Clicking empty exits targeting mode.
    c.game.select({ kind: 'empty' });
    assert.equal(c.game.moveMode, false);
    assert.deepEqual(c.calls.findLast(x => x[0] === 'cursor'), ['cursor', null]);

    // Naval mode auto-selects the single fleet and dispatches navalTarget pick.
    c.game.action('naval');
    assert.equal(c.game.navalMode, true);
    assert.equal(c.game.selectedNavy.where, 'AEGEAN SEA');
    c.game.select({ kind: 'navalTarget', to: 'EASTERN MEDITERRANEAN' });
    assert.deepEqual(c.sent.at(-1), {
        t: 'naval',
        to: 'EASTERN MEDITERRANEAN',
        lines: [
            { from: 'AEGEAN SEA', type: 'lightShip', count: 1 },
            { from: 'AEGEAN SEA', type: 'galley', count: 3 },
        ],
    });
    assert.equal(c.game.navalMode, false);

    // Guard slot sends only lightShip with slots: 1.
    c.handlers.viewAct('infoAct', { act: 'sailTo', area: 'AEGEAN SEA', to: 'EASTERN MEDITERRANEAN', slot: true });
    assert.deepEqual(c.sent.at(-1), {
        t: 'naval',
        to: 'EASTERN MEDITERRANEAN',
        lines: [{ from: 'AEGEAN SEA', type: 'lightShip', count: 1 }],
        slots: 1,
    });
});

test('EUGame3D infoAct dispatches server intents and contextual actions stay last-before-siege/build', () => {
    const c = makeController();
    c.game.applyView(sampleActionView());
    c.calls.length = 0;

    c.game.select({ kind: 'province', name: 'Edirne' });
    const enabled = c.calls.filter(x => x[0] === 'enabled').slice(-2);
    assert.deepEqual(enabled, [['enabled', 'siege', true], ['enabled', 'build', true]]);
    const infoMeta = c.calls.findLast(x => x[0] === 'info')[4];
    const acts = infoMeta.actions.map(a => a.act);
    assert.ok(acts.includes('marchFrom'));
    assert.ok(acts.includes('recruit'));
    assert.ok(acts.includes('convert'));
    assert.ok(acts.includes('core'));

    // Foreign province gets influence, fabricate, declareWar confirmation.
    c.game.select({ kind: 'province', name: 'Wien' });
    const wienMeta = c.calls.findLast(x => x[0] === 'info')[4];
    assert.ok(wienMeta.actions.some(a => a.act === 'fabricate'));
    assert.ok(wienMeta.actions.some(a => a.act === 'influence'));
    assert.ok(wienMeta.actions.some(a => a.confirmWar === 'austria'));
    assert.ok(wienMeta.badges.some(b => /Claim/.test(b.label)));

    for (const [payload, expected] of [
        [{ act: 'fabricate', area: 'AUSTRIA' }, { t: 'fabricateClaims', area: 'AUSTRIA', count: 1 }],
        [{ act: 'core', area: 'MACEDONIA & THRACE' }, { t: 'coreToken', area: 'MACEDONIA & THRACE' }],
        [{ act: 'convert', area: 'MACEDONIA & THRACE' }, { t: 'convertArea', area: 'MACEDONIA & THRACE' }],
        [{ act: 'explore', area: 'CARIBBEAN' }, { t: 'explore', area: 'CARIBBEAN' }],
        [{ act: 'colonize', area: 'CARIBBEAN' }, { t: 'colonize', area: 'CARIBBEAN' }],
        [{ act: 'influence', area: 'AUSTRIA' }, { t: 'influence', area: 'AUSTRIA', count: 1 }],
    ]) {
        c.handlers.viewAct('infoAct', payload);
        assert.deepEqual(c.sent.at(-1), expected);
    }
    c.handlers.viewAct('undo');
    assert.deepEqual(c.sent.at(-1), { t: 'undo', steps: 1 });
    c.game.action('trade');
    assert.deepEqual(c.sent.at(-1), { t: 'trade' });
});

test('EUGame3D autobot starts only when canStep and stops on reject, disconnect, or human turn', () => {
    const c = makeController();
    const botView = sampleActionView({ turn: { age: 1, round: 1, phase: 'action', seat: 1 }, bots: { canStep: true } });
    c.game.applyView(botView);
    c.handlers.viewAct('autobot');
    assert.equal(c.game._autoBot, true);
    assert.deepEqual(c.sent.at(-1), { t: 'botTurn' });

    c.client.cbs.onReject({ message: 'err' });
    assert.equal(c.game._autoBot, false);

    c.handlers.viewAct('autobot');
    assert.equal(c.game._autoBot, true);
    c.game.applyView(sampleActionView({ bots: { canStep: false } }));
    assert.equal(c.game._autoBot, false);

    c.game.applyView(botView);
    c.handlers.viewAct('autobot');
    c.client.cbs.onDisconnect();
    assert.equal(c.game._autoBot, false);
});

test('EUGame3D guide banner distinguishes draw, battle, and mode states', () => {
    const c = makeController();
    c.game.applyView(sampleActionView({ turn: { age: 1, round: 1, phase: 'draw', seat: 0 } }));
    let guide = c.calls.findLast(x => x[0] === 'guide');
    assert.equal(guide[1].tone, 'info');
    assert.ok(guide[2].length === 3);

    c.game.applyView(sampleActionView({ battles: [{ open: true, mine: true, attacker: 0, canFight: true, where: 'GREECE', retreatOptions: ['MACEDONIA & THRACE'] }] }));
    guide = c.calls.findLast(x => x[0] === 'guide');
    assert.equal(guide[1].tone, 'urgent');
    assert.ok(guide[1].buttons.some(b => b.act === 'fight'));
    assert.ok(guide[1].buttons.some(b => b.act === 'retreat'));
});

test('EUWorld3D targeting overlays, cursor, selection, and pulse update run cleanly in NullEngine', () => {
    const created = [];
    const makeEl = tag => ({
        tagName: tag, className: '', textContent: '', innerHTML: '', dataset: {}, style: {},
        classList: { set: new Set(), toggle(k, f) { f ? this.set.add(k) : this.set.delete(k); }, add(k) { this.set.add(k); }, remove(k) { this.set.delete(k); } },
        setAttribute() {}, addEventListener() {}, remove() { this.removed = true; },
        appendChild(ch) { created.push(ch); return ch; },
    });
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js'], {
        BABYLON: B,
        document: { createElement: makeEl },
    });
    const w = env.get('EUWorld3D');
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    try {
        w.scene = scene;
        w._canvas = makeEl('canvas');
        w._labelRoot = makeEl('div');
        w._map = {
            provinceByName: {
                Edirne: { name: 'Edirne', area: 'MACEDONIA & THRACE', x: 100, z: 100 },
                Silistre: { name: 'Silistre', area: 'WALLACHIA & BULGARIA', x: 200, z: 150 },
            },
            seaPositionOf: name => ({ x: name === 'BLACK SEA' ? 300 : 180, z: 220 }),
        };
        w._atlas = { areas: {} };
        w._tokens = [];
        w._moveMarks = [];
        w._navalMarks = [];
        w._navalLabels = [];
        w._pulseMeshes = [];
        w._reducedMotion = false;
        w._pulseTime = 0;

        w.setTargetCursor('march');
        assert.equal(w._canvas.classList.set.has('targeting'), true);
        assert.equal(w._labelRoot.classList.set.has('targeting-march'), true);
        w.setTargetCursor('naval');
        assert.equal(w._canvas.classList.set.has('targeting-naval'), true);
        w.setTargetCursor(null);
        assert.equal(w._canvas.classList.set.has('targeting'), false);

        w.showMoveTargets(['Silistre'], w._map.provinceByName.Edirne, { preview: true });
        assert.ok(w._moveMarks.length > 0);
        w.showMoveTargets(['Silistre'], w._map.provinceByName.Edirne, { preview: false });
        assert.ok(w._pulseMeshes.length > 0);
        w.showMoveTargets([]);
        assert.equal(w._moveMarks.length, 0);

        w.showNavalTargets([
            { from: 'AEGEAN SEA', to: 'BLACK SEA', battle: true, slots: 2 },
            { from: 'AEGEAN SEA', to: 'port:Edirne', battle: false, slots: 0 },
        ], 'AEGEAN SEA', { preview: false });
        assert.ok(w._navalMarks.length > 0);
        assert.equal(w._navalLabels.length, 2);
        w.showNavalTargets([]);
        assert.equal(w._navalMarks.length, 0);
        assert.equal(w._navalLabels.length, 0);

        assert.match(w.seaLabel('port:Edirne'), /порт|port/i);
        w.selectToken('AEGEAN SEA', 'navy');
        w.setCanAct(true);
    } finally {
        scene.dispose();
        engine.dispose();
    }
});

test('EUHud init renders translated stat/phase labels, power pills, 6 tabs, and does not stack openRecruit listeners', () => {
    const registry = new Map();
    let dialogChildListeners = 0;
    class El {
        constructor(tag = 'div') {
            this.tagName = tag; this.children = []; this.value = ''; this.dataset = {}; this.style = {};
            this.innerHTML = ''; this.textContent = ''; this.hidden = false; this.disabled = false; this.open = false;
            this.listeners = [];
            this.classList = { toggle() {}, add() {}, remove() {}, contains() { return false; } };
        }
        get options() { return this.children; }
        appendChild(el) { this.children.push(el); return el; }
        querySelector(sel) {
            if (sel === '.recruit-dialog') {
                const child = new El('div');
                child.addEventListener = (ev, fn) => { child.listeners.push(ev); dialogChildListeners++; };
                this._lastChild = child;
                return child;
            }
            if (!registry.has(sel)) registry.set(sel, new El());
            return registry.get(sel);
        }
        querySelectorAll() { return []; }
        addEventListener(ev, fn) { this.listeners.push([ev, fn]); }
        setAttribute() {} removeAttribute() {} focus() {} showModal() { this.open = true; } close() { this.open = false; }
        closest() { return null; } scrollIntoView() {}
    }
    const document = { body: new El(), activeElement: null, createElement: tag => new El(tag), addEventListener() {} };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], {
        document, EUNet: { code: 'TEST', state: 'on' },
    });
    const hud = env.get('EUHud');
    hud.init();
    const html = hud.root.innerHTML;
    assert.doesNotMatch(html, />stat\.(ducats|manpower|stability|prestige|army|provinces)</);
    assert.doesNotMatch(html, />phase\.(draw|action|peace|income|cleanup)</);
    assert.match(html, /id="eu-powers"/);
    assert.match(html, /id="eu-guide-banner"/);
    assert.match(html, /id="eu-forces"/);
    assert.match(html, /id="eu-realm-panel"/);
    assert.match(html, /data-i18n-html="lobby\.subtitle"/);
    assert.match(html, /data-i18n-placeholder="lobby\.codePlaceholder"/);

    // openRecruit binds listeners on the fresh .recruit-dialog child, never stacking on dialogBody.
    const bodyListenersBefore = hud._els.dialogBody.listeners.length;
    const v = sampleActionView();
    hud.openRecruit(v, { area: 'MACEDONIA & THRACE' });
    hud.openRecruit(v, { area: 'MACEDONIA & THRACE' });
    assert.equal(hud._els.dialogBody.listeners.length, bodyListenersBefore);
    assert.equal(dialogChildListeners, 6); // 3 listeners per fresh dialog instance (click, change, input)
});

test('all quoted i18n keys and icons used by EUHud and EUGame3D exist in ru/en and EUPresentation', () => {
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EUPresentation.js']);
    const I = env.get('EUI18n'), P = env.get('EUPresentation');
    const ru = new Set(Object.keys(I.table.ru)), en = new Set(Object.keys(I.table.en));
    assert.deepEqual([...ru].sort(), [...en].sort());
    for (const file of ['js/eu/EUHud.js', 'js/eu/EUGame3D.js', 'js/eu/EUWorld3D.js']) {
        const src = fs.readFileSync(file, 'utf8');
        for (const m of src.matchAll(/'((?:hud|stat|phase|action|guide|hover|hand|info|realm|recruit|catalog|war|help|search|lobby|prompt|turn|roster|log|trade|layer|legend|power|leave)\.[a-zA-Z0-9_.]+)'/g)) {
            assert.ok(ru.has(m[1]), `${file}: missing i18n key ${m[1]}`);
        }
        for (const m of src.matchAll(/\b(?:P\.|EUPresentation\.)?icon\(\s*'([a-zA-Z0-9_-]+)'\s*\)/g)) {
            assert.match(P.icon(m[1]), /<(path|circle|rect|polygon|line|polyline)/, `${file}: missing icon ${m[1]}`);
        }
    }
});
