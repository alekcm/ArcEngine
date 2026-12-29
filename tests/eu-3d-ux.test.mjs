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
        openSiege: (v, o) => calls.push(['openSiege', o]),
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
        ...(opts.document ? { document: opts.document } : {}),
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

test('turn and pending-decision notices fire once per transition', () => {
    const c = makeController();
    const apply = overrides => c.game.applyView(sampleActionView(overrides));
    apply({ turn: { age: 1, round: 1, phase: 'action', seat: 1 } });
    apply({ turn: { age: 1, round: 1, phase: 'draw', seat: 0 } });
    apply({ turn: { age: 1, round: 1, phase: 'draw', seat: 0 } });
    assert.deepEqual(c.toasts, ['Начало раунда: возьмите карты.']);
    const decision = { id: 'EVENT', decision: { token: 17 } };
    apply({ turn: { age: 1, round: 1, phase: 'peace', seat: null }, eventResolution: decision });
    apply({ turn: { age: 1, round: 1, phase: 'peace', seat: null }, eventResolution: decision });
    apply({ turn: { age: 1, round: 1, phase: 'peace', seat: null }, eventResolution: { id: 'EVENT', decision: { token: 18 } } });
    apply({ turn: { age: 1, round: 1, phase: 'action', seat: 0 }, eventResolution: null });
    assert.deepEqual(c.toasts, [
        'Начало раунда: возьмите карты.',
        'Примите решение — оно ожидает вашего выбора.',
        'Примите решение — оно ожидает вашего выбора.',
        'До вас дошёл ход.',
    ]);
});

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
    assert.ok(wienMeta.badges.some(b => /претенз|Claim/i.test(b.label) && b.icon === 'scroll'));

    for (const [payload, expected] of [
        [{ act: 'fabricate', area: 'AUSTRIA' }, { t: 'fabricateClaims', area: 'AUSTRIA', count: 1 }],
        [{ act: 'core', area: 'MACEDONIA & THRACE' }, { t: 'coreToken', area: 'MACEDONIA & THRACE' }],
        [{ act: 'convert', area: 'MACEDONIA & THRACE' }, { t: 'convertArea', area: 'MACEDONIA & THRACE' }],
        [{ act: 'explore', area: 'CARIBBEAN' }, { t: 'explore', area: 'CARIBBEAN' }],
        [{ act: 'influence', area: 'AUSTRIA' }, { t: 'influence', area: 'AUSTRIA', count: 1 }],
    ]) {
        c.handlers.viewAct('infoAct', payload);
        assert.deepEqual(c.sent.at(-1), expected);
    }
    c.hud.openColonize = (view, area) => c.calls.push(['colonizeChoice', area]);
    c.handlers.viewAct('infoAct', { act: 'colonize', area: 'CARIBBEAN' });
    assert.deepEqual(c.calls.at(-1), ['colonizeChoice', 'CARIBBEAN']);
    c.handlers.viewAct('undo');
    assert.deepEqual(c.sent.at(-1), { t: 'undo', steps: 1 });
    c.game.action('trade');
    assert.deepEqual(c.sent.at(-1), { t: 'trade' });
});

test('A Territory without a printed Province answers a click: Explore and Colonize reach it by mouse', () => {
    const c = makeController(), names = [];
    c.map.areaByName.URAL = { name: 'URAL', provinces: [], distant: true, territory: 1 };
    c.map.areaByName['WEST SIBERIA'] = { name: 'WEST SIBERIA', provinces: [], distant: true, territory: 1 };
    c.game.world.showMoveTargets = list => names.push(...list);
    c.game.applyView({ ...sampleActionView(), explore: { number: 1, hazard: false, rolls: 1, dip: 1, options: ['URAL', 'WEST SIBERIA'] } });
    assert.equal(c.game.pendingAreaAct, 'explore', 'выбор начинается сразу после броска');
    assert.ok(names.includes('URAL') && names.includes('WEST SIBERIA'), 'обе территории подсвечены');
    const before = c.sent.length;
    c.game.select({ kind: 'province', name: 'Wien' });
    assert.equal(c.sent.length, before, 'чужая область не принимается');
    c.game.select({ kind: 'area', name: 'WEST SIBERIA' });
    assert.deepEqual(c.sent.at(-1), { t: 'explore', area: 'WEST SIBERIA' });
});

test('EUGame3D autobot starts only when canStep, stops on reject/disconnect, and pauses through the human turn', () => {
    const c = makeController();
    const botView = sampleActionView({ turn: { age: 1, round: 1, phase: 'action', seat: 1 }, bots: { canStep: true } });
    c.game.applyView(botView);
    c.handlers.viewAct('autobot');
    assert.equal(c.game._autoBot, true);
    // The whole bot turn runs as one command: per-Tick chains made each round
    // wait for dozens of paced views.
    assert.deepEqual(c.sent.at(-1), { t: 'botTurnAll' });

    c.client.cbs.onReject({ message: 'err' });
    assert.equal(c.game._autoBot, false);

    c.handlers.viewAct('autobot');
    assert.equal(c.game._autoBot, true);
    // The human's turn only pauses the chain: the flag survives, nothing runs.
    const sent = c.sent.length;
    c.game.applyView(sampleActionView({ bots: { canStep: false } }));
    assert.equal(c.game._autoBot, true, 'the toggle survives the human turn');
    assert.equal(c.game._autoBotTimer, 0, 'a paused view schedules no bot step');
    assert.equal(c.sent.length, sent, 'a paused view sends nothing');

    // …and the next bot-ready view resumes the chain by itself.
    c.game.applyView(botView);
    assert.equal(c.game._autoBot, true);
    assert.ok(c.game._autoBotTimer, 'a ready view re-arms the timer');
    c.handlers.viewAct('autobot');
    c.client.cbs.onDisconnect();
    assert.equal(c.game._autoBot, false);
});

test('undo stops autobot so a restored bot turn cannot be immediately replayed', () => {
    const c=makeController();
    const botView=sampleActionView({turn:{age:1,round:1,phase:'action',seat:1},bots:{canStep:true}});
    c.game.applyView(botView); c.handlers.viewAct('autobot');
    assert.equal(c.game._autoBot,true);
    c.handlers.viewAct('undo');
    assert.equal(c.game._autoBot,false); assert.equal(c.game._autoBotTimer,0);
    assert.deepEqual(c.sent.at(-1),{t:'undo',steps:1});
    const sent=c.sent.length; c.game.applyView(botView);
    assert.equal(c.game._autoBot,false); assert.equal(c.game._autoBotTimer,0); assert.equal(c.sent.length,sent);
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
    // The Mission tree draws the printed chains as arrows (left to right, tier by tier).
    assert.equal(JSON.stringify(hud.missionTreeEdges([
        { id: 'm1', mark: '1A', chain: { before: [], after: ['2A', '2B'] } },
        { id: 'm2', mark: '2A', chain: { before: ['1A'], after: ['3A'] } },
        { id: 'm3', mark: '2B', chain: { before: ['1A'], after: [] } },
        { id: 'm4', mark: '3A', chain: { before: ['2A'], after: ['9Z'] } },
    ]).map(e => e.join('>')).sort()), JSON.stringify(['1A>2A', '1A>2B', '2A>3A']));
    assert.doesNotMatch(html, />stat\.(ducats|manpower|stability|prestige|army|provinces)</);
    assert.doesNotMatch(html, />phase\.(draw|action|peace|income|cleanup)</);
    assert.match(html, /id="eu-powers"/);
    assert.match(html, /id="eu-guide-banner"/);
    assert.match(html, /id="eu-forces"/);
    assert.match(html, /id="eu-realm-panel"/);
    assert.match(html, /data-i18n-html="lobby\.subtitle"/);
    assert.match(html, /data-i18n-placeholder="lobby\.codePlaceholder"/);

    hud.showRealm({ id: 'byzantium', isPr: false, badges: [], actions: [], cities: [], allies: [] }, true);
    assert.equal(hud._els.dialog.open, false, 'NPR dossiers stay in the compact right inspector');
    assert.match(hud._els.info.innerHTML, /realm-compact/);
    hud.showRealm({ id: 'byzantium', isPr: true, badges: [], actions: [], cities: [], armies: [], wars: [], allies: [], marriages: [], ideas: [], missionsDone: [], milestones: [], mat: { towns: [], vassals: [], interest: [] } }, true, true);
    assert.equal(hud._els.dialog.open, true, 'only an explicit full dossier request opens the modal');
    assert.match(hud._els.dialogBody.innerHTML, /realm-dossier-content/);
    assert.equal(hud._dialogKind, 'realm');
    hud.closeDialog();
    assert.equal(hud._els.dialog.open, false);
    hud.showRealm({ id: 'byzantium', isPr: true, badges: [], actions: [], cities: [], armies: [], wars: [], allies: [], marriages: [], ideas: [], missionsDone: [], milestones: [], mat: { towns: [], vassals: [], interest: [] } }, false);
    assert.equal(hud._els.dialog.open, false, 'background updates do not reopen a closed dossier');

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

test('EUPresentation Russian localization covers events, missions, maps, tokens, and EN passthrough', () => {
    const env = loadScripts([
        'js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EULocaleRu.js',
        'js/eu/EULocaleRuEvents.js', 'js/eu/EUPresentation.js', 'js/eu/EUContentUI.js',
    ]);
    const D = env.get('EU_DATA'), I = env.get('EUI18n'), P = env.get('EUPresentation'), C = env.get('EUContentUI');
    I.set('ru');
    assert.equal(P.area('EAST ANGLIA'), 'Восточная Англия');
    assert.equal(P.city('London'), 'Лондон');
    assert.notEqual(P.realm('Habsburgs'), 'Habsburgs');
    assert.notEqual(P.realm('Protestant League'), 'Protestant League');
    assert.notEqual(P.title('Death of Charles the Bold'), 'Death of Charles the Bold');
    assert.notEqual(P.title('Veneto-Turkish Conflict'), 'Veneto-Turkish Conflict');
    assert.equal(P.religion('catholic').label, 'Католичество');

    // Every mission and event card option has a Russian entry without empty requirements or raw [Tokens].
    const tokens = new Set();
    const scanTokens = s => { for (const m of String(s || '').matchAll(/\[([^\]]+)\]/g)) tokens.add(m[1]); };
    for (const m of D.ideas.missions) {
        const loc = P.mission(m);
        assert.ok(loc.title && loc.req && loc.rew, `mission ${m.id} incomplete`);
        scanTokens(m.requirement); scanTokens(m.reward?.text);
        scanTokens(loc.req); scanTokens(loc.rew);
    }
    for (const ev of D.events.cards) {
        assert.notEqual(P.title(ev.title), '', `event ${ev.id} missing title`);
        if (ev.text) { const t = P.eventText(ev); assert.ok(t); scanTokens(ev.text); scanTokens(t); }
        for (const opt of ev.options || []) {
            const loc = P.eventOption(ev.id, opt);
            assert.ok(loc.title || loc.text, `event ${ev.id}:${opt.choice} empty`);
            scanTokens(opt.text); scanTokens(loc.text);
        }
    }
    for (const c of D.cards.cards || []) { scanTokens(Array.isArray(c.text) ? c.text.join(' ') : c.text); scanTokens(Array.isArray(P.cardText(c)) ? P.cardText(c).join(' ') : P.cardText(c)); }
    for (const it of D.ideas.ideas || []) { const loc = P.idea(it); scanTokens(Array.isArray(loc.text) ? loc.text.join(' ') : loc.text); }
    for (const ms of D.ideas.milestones || []) { const loc = P.milestone(ms); scanTokens(loc.req); scanTokens(loc.rew); }
    for (const ps of D.powerstruggles.cards || []) { const loc = P.powerStruggle(ps); scanTokens(loc.bg); for (const cr of loc.criteria || []) scanTokens(cr); }
    // Duplicate choice letters disambiguate via opt.title before choice letter.
    const dupA1 = P.eventOption('134-1', { choice: 'A', title: 'Escalate the conflict', text: '' });
    const dupA2 = P.eventOption('134-1', { choice: 'A', title: 'Grant merchant rights', text: '' });
    assert.notEqual(dupA1.title, dupA2.title);
    const dupB1 = P.eventOption('229-2', { choice: 'B', title: 'Form Russia', text: '' });
    const dupB2 = P.eventOption('229-2', { choice: 'B', title: 'Massacre of Novgorod', text: '' });
    assert.notEqual(dupB1.title, dupB2.title);

    // Every token renders an SVG glyph (not an unmapped fallback).
    assert.ok(tokens.size >= 70);
    for (const tok of tokens) {
        assert.ok(P._tokenSpec(tok), `unmapped [Token]: [${tok}]`);
        assert.match(P.tokenHtml(tok), /<svg[\s\S]*<(path|circle|rect|polygon|line|polyline)/, `token ${tok} missing SVG`);
    }
    assert.doesNotMatch(P.rich('Получите 2 [Administrative Power] и 3 [Ducats].'), /\[|\]/);

    // costHtml emits inline SVG chips matching top-bar glyphs for both strings and objects.
    const cardCost = P.costHtml({ adm: 1, ducats: 2 });
    assert.match(cardCost, /eu-tok-adm/); assert.match(cardCost, /eu-tok-ducat/);
    for (const resource of ['influence','colonists']) {
        const chip = P.costHtml({[resource]:2});
        assert.match(chip,/<b>2<\/b><svg/);
        assert.match(chip,/aria-label="2 [^"]+"/);
    }
    const strCost = P.costHtml('1 УПР · 2 DIP · 1 MIL · 3 дук.');
    assert.match(strCost, /eu-tok-adm/); assert.match(strCost, /eu-tok-dip/);
    assert.match(strCost, /eu-tok-mil/); assert.match(strCost, /eu-tok-ducat/);

    // EUContentUI renders localized Russian trade/diplomacy with icons and preserves canonical data-* attrs.
    const tradeHtml = C.trade({ trade: { canStart: true, pending: [], numbers: { draw: 3, power: 1, decline: 2 } } });
    assert.match(tradeHtml, /class="primary" data-trade-start/);
    assert.match(tradeHtml, /eu-tok-dip/);

    // EN passthrough returns original geography and English religion.
    I.set('en');
    assert.equal(P.area('EAST ANGLIA'), 'EAST ANGLIA');
    assert.equal(P.city('London'), 'London');
    assert.equal(P.religion('catholic').label, 'Catholic');
});

test('EUWorld3D 3-tier city LOD, dimming, refreshLabels, and CSS defect fixes', () => {
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EULocaleRu.js', 'js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js']);
    const I = env.get('EUI18n'), W = env.get('EUWorld3D');
    I.set('ru');
    const mk = (text, meta) => {
        const classes = new Set();
        return {
            x: 0, z: 0, y: 57, ...meta,
            el: { textContent: text, hidden: false, style: {}, classList: { toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)), has: c => classes.has(c) } },
        };
    };
    const cap = mk('Лондон', { province: 'London', area: 'EAST ANGLIA', capital: true, major: true });
    const maj = mk('Йорк', { province: 'York', area: 'NORTHERN ENGLAND', capital: false, major: true });
    const min = mk('Оксфорд', { province: 'Oxford', area: 'WESSEX', capital: false, major: false });
    const area = mk('Восточная Англия', { area: 'EAST ANGLIA', areaLabel: true });
    const world = Object.assign(Object.create(W), {
        engine: { getRenderWidth: () => 1600, getRenderHeight: () => 1000 },
        camera: { alpha: 0, beta: .52, radius: 5000, fov: .8, target: { x: 0, y: 0, z: 0 } },
        _labelRoot: { clientWidth: 1600, clientHeight: 1000 },
        project: (_, __, y) => ({ x: 400 + y, y: 300, visible: true }),
        _labels: [cap, maj, min, area], _tokens: [], _moving: [], _moveNames: new Set(), _labelsOn: true,
        _selection: null, _selectionArea: null, _hoverName: null, _schematic: false, _layer: 'political', _lastPose: '', _lobby: false,
    });
    // Distinct screen positions so collision culling does not confound LOD checks.
    const pos = new Map([[0, [300, 300]], [1, [500, 300]], [2, [700, 300]], [3, [900, 300]]]);
    cap.x = 0; maj.x = 1; min.x = 2; area.x = 3;
    world.project = x => ({ x: pos.get(x)[0], y: pos.get(x)[1], visible: true });

    world._updateLabels();
    assert.equal(cap.el.hidden, false); assert.equal(maj.el.hidden, true); assert.equal(min.el.hidden, true);
    world.camera.radius = 3500; world._lastPose = ''; world._updateLabels();
    assert.equal(cap.el.hidden, false); assert.equal(maj.el.hidden, false); assert.equal(min.el.hidden, true);
    world.camera.radius = 2000; world._lastPose = ''; world._updateLabels();
    assert.equal(cap.el.hidden, false); assert.equal(maj.el.hidden, false); assert.equal(min.el.hidden, false);
    // In the lobby no town is named unless its Realm sits at the table.
    world._lobby = true; world._preview = null; world._ownerRows = new Map(); world._map = { provinceByName: { London: { owner: 'england' }, York: { owner: 'england' }, Oxford: { owner: 'england' } } };
    world._lastPose = ''; world._updateLabels();
    assert.equal(cap.el.hidden, true); assert.equal(maj.el.hidden, true); assert.equal(min.el.hidden, true);
    world._preview = { realms: new Set(['england']), holdings: {} }; world._lastPose = ''; world._updateLabels();
    assert.equal(cap.el.hidden, false);
    // ...and no Area name at all, whatever the zoom.
    world.camera.radius = 2000; world._lastPose = ''; world._updateLabels();
    assert.equal(area.el.hidden, true, 'lobby: Area names stay off');
    world._preview = { realms: new Set(['france']), holdings: {} }; world._lastPose = ''; world._updateLabels();
    assert.equal(cap.el.hidden, true);
    world._lobby = false;
    world._lastPose = ''; world._updateLabels();
    assert.equal(area.el.hidden, false, 'in play the Area name is back at this zoom');

    // Move targets dim non-target cities.
    world._moveNames = new Set(['London']); world._lastPose = ''; world._updateLabels();
    assert.equal(cap.el.classList.has('dimmed'), false);
    assert.equal(maj.el.classList.has('dimmed'), true);

    // Language switch refreshes floating map labels.
    I.set('en'); world.refreshLabels();
    assert.equal(cap.el.textContent, 'London'); assert.equal(area.el.textContent, 'EAST ANGLIA');
    I.set('ru'); world.refreshLabels();
    assert.equal(cap.el.textContent, 'Лондон'); assert.equal(area.el.textContent, 'Восточная Англия');

    // CSS regression guards for screenshot defects.
    const css = fs.readFileSync('assets/eu/eu3d.css', 'utf8');
    assert.match(css, /\.city-label\s*\{[^}]*background:\s*transparent/);
    assert.match(css, /\.area-label\s*\{[^}]*text-transform:\s*uppercase/);
    assert.match(css, /\.content-trade button\s*\{[^}]*background:\s*#183239[^}]*color:\s*#eee5d6/);
    assert.match(css, /\.content-choice button,\.content-replace button\s*\{[^}]*background:\s*#183239[^}]*color:\s*#eee5d6/);
    assert.match(css, /\.eu-tok-adm\s*\{/);
});


test('EUGame3D catalog picks: an area order goes out at once with a selected area, otherwise the next map click targets it', () => {
    const c = makeController();
    c.game.applyView(sampleActionView());
    c.calls.length = 0; c.sent.length = 0;

    // Nothing selected: the order waits, lights its candidates and the next area click sends it.
    c.handlers.viewAct('pickArea', 'influence');
    assert.equal(c.game.pendingAreaAct, 'influence');
    assert.deepEqual(c.calls.findLast(x => x[0] === 'cursor'), ['cursor', 'pick']);
    assert.deepEqual(plain(c.calls.findLast(x => x[0] === 'moveTargets')[1]), ['Wien']);
    assert.match(c.toasts.at(-1), /щёлкните по области/);
    c.game.select({ kind: 'province', name: 'Wien' });
    assert.deepEqual(c.sent.at(-1), { t: 'influence', area: 'AUSTRIA', count: 1 });
    assert.equal(c.game.pendingAreaAct, null);

    // An empty click cancels a waiting order without sending anything.
    c.sent.length = 0;
    c.handlers.viewAct('pickArea', 'fabricate');
    c.game.select({ kind: 'empty' });
    assert.equal(c.game.pendingAreaAct, null);
    assert.deepEqual(c.sent, []);

    // With an area already selected the order is sent immediately.
    c.game.select({ kind: 'province', name: 'Wien' });
    c.handlers.viewAct('pickArea', 'fabricate');
    assert.deepEqual(c.sent.at(-1), { t: 'fabricateClaims', area: 'AUSTRIA', count: 1 });
    c.handlers.viewAct('pickArea', 'siege');
    assert.deepEqual(c.sent.at(-1), { t: 'siege', where: 'AUSTRIA' });

    // Declaring war through a pick opens the confirmation for the owner of the clicked area.
    const wars = [];
    c.hud.openConfirmWar = (realm, name, npr) => wars.push([realm, npr]);
    c.handlers.viewAct('pickArea', 'declareWar');
    assert.deepEqual(wars, [['austria', false]]);

    // Outside your action phase nothing starts.
    c.game.applyView(sampleActionView({ turn: { age: 1, round: 1, phase: 'action', seat: 1 } }));
    c.game._clearSelection();
    c.handlers.viewAct('pickArea', 'influence');
    assert.equal(c.game.pendingAreaAct, null);
});

test('EUGame3D siege: my Army in the Area opens the window, a foreign Area still sends the plain order', () => {
    const c = makeController();
    c.game.applyView(sampleActionView());
    c.calls.length = 0; c.sent.length = 0;

    // Context action on my own Army's Area: the window opens, nothing is sent.
    c.game.select({ kind: 'province', name: 'Selanik' });
    c.handlers.viewAct('infoAct', { act: 'siege', area: 'MACEDONIA & THRACE' });
    const opened = c.calls.findLast(x => x[0] === 'openSiege');
    assert.ok(opened, 'окно осады открылось');
    assert.equal(opened[1].where, 'MACEDONIA & THRACE');
    assert.equal(opened[1].provinces, null);
    assert.deepEqual(c.sent, []);

    // The HUD «Осада» button takes the same path for the selected Area.
    c.handlers.act('siege');
    assert.equal(c.calls.filter(x => x[0] === 'openSiege').length, 2);
    assert.deepEqual(c.sent, []);

    // An Area where no Army of mine stands: the plain order goes to the server.
    c.game.select({ kind: 'province', name: 'Wien' });
    c.handlers.viewAct('infoAct', { act: 'siege', area: 'AUSTRIA' });
    assert.deepEqual(c.sent.at(-1), { t: 'siege', where: 'AUSTRIA' });
});

test('EUHud siege window: −/+ steppers move the live price and the submit sends the selection', () => {
    const registry = new Map();
    let dialogChild = null;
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
            if (sel === '.siege-dialog') {
                const child = new El('div');
                child.addEventListener = (ev, fn) => child.listeners.push([ev, fn]);
                dialogChild = child;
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
    const sent = [];
    hud.onContent(cmd => sent.push(cmd));
    const v = sampleActionView();
    v.mats['0'].monarch.mil = 5;

    // No Army of mine, or no Unit data on the row: the window declines.
    assert.equal(hud.openSiege(v, { where: 'AUSTRIA' }), false);
    assert.equal(hud.openSiege(v, { where: 'MACEDONIA & THRACE' }), false, 'без данных об отрядах окно не открывается');

    v.sieges.armies = [{ where: 'MACEDONIA & THRACE', realm: 'ottomans', mine: true, strength: 3,
        units: { infantry: 3, cavalry: 0, artillery: 0 }, power: 3,
        targets: [
            { name: 'Durres', tax: 1, size: 'small', capital: false, blocked: null },
            { name: 'Creta', tax: 1, size: 'small', capital: false, blocked: 'островная провинция Creta требует 1+ корабль в её море' },
        ] }];
    assert.equal(hud.openSiege(v, { where: 'MACEDONIA & THRACE' }), true);
    assert.equal(hud._els.dialog.open, true);
    const html = hud._els.dialogBody.innerHTML;
    assert.match(html, /data-siege-step="-1" data-siege-type="infantry"/);
    assert.match(html, /data-siege-prov="Durres"/);
    assert.match(html, /disabled title="островная провинция Creta/);
    // The live totals open at the minimum: 1 Participant, Strength 1, Tax 1.
    assert.equal(registry.get('[data-siege-units]').textContent, '1');
    assert.equal(registry.get('[data-siege-strength]').textContent, '1');
    assert.equal(registry.get('[data-siege-tax]').textContent, '1');
    assert.match(registry.get('[data-siege-price]').innerHTML, /<b>1<\/b>/);
    assert.equal(registry.get('[data-siege-warn]').textContent, '');

    // + on the stepper: the price follows the Participants, no typed numbers anywhere.
    const click = dialogChild.listeners.find(([ev]) => ev === 'click')[1];
    click({ target: { closest: sel => sel === '[data-siege-step]' ? { dataset: { siegeStep: '1', siegeType: 'infantry' } } : null } });
    assert.equal(registry.get('[data-siege-units]').textContent, '2');
    assert.match(registry.get('[data-siege-price]').innerHTML, /<b>2<\/b>/);
    assert.equal(registry.get('[data-siege-warn]').textContent, '');

    // Submit sends exactly the selection: two Participants, the open Province.
    const submitBtn = { disabled: false };
    click({ target: { closest: sel => sel === '[data-siege-submit]' ? submitBtn : null } });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].t, 'siege');
    assert.equal(sent[0].where, 'MACEDONIA & THRACE');
    assert.equal(JSON.stringify(sent[0].units), '{"infantry":2}');
    assert.equal(JSON.stringify(sent[0].provinces), '["Durres"]');
    assert.equal(hud._els.dialog.open, false, 'окно закрылось');
});

test('claim body matches the face orientation and has a front-facing top', () => {
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const env = loadScripts(['js/eu/EUWorld3D.js'], { BABYLON: B });
    const world = env.get('EUWorld3D'); world.scene = scene;
    const mesh = world._shieldBody('claim', 128, 4);
    const p = mesh.getVerticesData(B.VertexBuffer.PositionKind), ix = mesh.getIndices();
    assert.equal(p[2], 50); // flat edge: canvas y=14
    assert.ok(Array.from(p).some((v, i) => i % 3 === 2 && v === -56)); // point: canvas y=120
    const a = ix[0] * 3, b = ix[1] * 3, c = ix[2] * 3;
    const crossY = (p[b+2]-p[a+2])*(p[c]-p[a]) - (p[b]-p[a])*(p[c+2]-p[a+2]);
    assert.ok(crossY < 0, 'top winding matches Babylon ground');
    engine.dispose();
});

test('vassal realm dossier lists its provinces from the Overlord mat', () => {
    const c = makeController(), dossiers = [];
    const view = sampleActionView();
    const province = { name: 'Dijon', area: 'BURGUNDY', owner: 'ottomans', tax: 2, x: 80, z: 90 };
    c.map.provinces.push(province); c.map.provinceByName.Dijon = province;
    view.sieges.provinces.push({ name: 'Dijon', area: 'BURGUNDY', owner: 'ottomans', size: 'large', capital: true });
    view.mats['0'].vassals = [{ name: 'Dijon', area: 'BURGUNDY', size: 'large', realm: 'burgundy', capital: true }];
    c.game.view = view; c.game.player = 'ottomans';
    c.hud.showRealm = (data, open, full) => dossiers.push({ data, open, full });
    c.game._showRealm('burgundy');
    assert.equal(dossiers.length, 1);
    assert.deepEqual(plain(dossiers[0].data.cities), [{ name: 'Dijon', area: 'BURGUNDY', capital: true, tax: 2, occupiedBy: null }]);
    assert.equal(dossiers[0].data.overlord, 'ottomans');
    assert.equal(dossiers[0].data.isVassal, true);
    assert.deepEqual(plain(dossiers[0].data.actions), [], 'a player cannot declare war on their own Vassal or themself');

    view.mats['0'].vassals = [];
    view.mats['1'].vassals = [{ name: 'Dijon', area: 'BURGUNDY', size: 'large', realm: 'burgundy', capital: true }];
    view.sieges.provinces.find(row => row.name === 'Dijon').owner = 'austria';
    c.game._showRealm('burgundy');
    assert.equal(dossiers[1].data.actions[0].confirmWar, 'austria', 'War against a PR Vassal is directed at its Overlord');
    assert.equal(dossiers[1].data.actions[0].npr, false);
});

test('vassal city labels carry the round vassal medallion — no stacked shields', () => {
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js']);
    const W = env.get('EUWorld3D');
    const el = { innerHTML: '', querySelector: () => null, classList: { toggle() {} } };
    const world = Object.assign(Object.create(W), {
        _t: (_key, fallback) => fallback,
        colorForRealm: id => id === 'france' ? '#335577' : '#775533',
    });
    world._syncCityLabel({ el, province: 'Dijon' }, 'burgundy', { overlord: 'france' });
    // The suzerain coat is the 3D banner; the label shows the round vassal badge only.
    assert.match(el.innerHTML, /city-vassal/);
    assert.match(el.innerHTML, /data-city-realm="burgundy"/);
    assert.match(el.innerHTML, /city-vassal-shield/);
    assert.doesNotMatch(el.innerHTML, /city-authority|city-shield"/, 'no rectangular shields in the label');
    // A plain town keeps its own coat.
    const plain = { innerHTML: '', querySelector: () => null, classList: { toggle() {} } };
    world._syncCityLabel({ el: plain, province: 'Paris' }, 'france', {});
    assert.match(plain.innerHTML, /data-city-realm="france"/);
    assert.match(plain.innerHTML, /city-coat/);
});

test('selected city explains an NPR Manpower marker in its inspector', () => {
    const c = makeController();
    c.game.applyView(sampleActionView({nprManpower:{Edirne:1},
    }));
    c.calls.length = 0;
    c.game.select({kind:'province', name:'Edirne'});
    const rows = c.calls.findLast(x => x[0] === 'info')[2];
    assert.ok(rows.some(row => row[1] === '+1' && row[2] === 'nprManpowerToken'));
});

test('gold Province and uncolonized gold Territory expose the rules term in their inspectors', () => {
    const c = makeController();
    c.game.applyView(sampleActionView());
    c.game.map.provinceByName.Edirne.gold = true;
    c.game.select({kind:'province',name:'Edirne'});
    const rows = c.calls.findLast(x => x[0] === 'info')[2];
    assert.ok(rows.some(row => row[2] === 'goldProvince'));
    c.game.map.areaByName = {'WALLACHIA & BULGARIA':{territory:2,gold:true}};
    c.game._showArea('WALLACHIA & BULGARIA');
    assert.equal(c.calls.findLast(x => x[0] === 'area')[4].gold,true);
});

test('generic map targets support realm options and clicks on a realm or its province', () => {
    const c = makeController(), picked = [];
    const option = { value: 'austria', dataset: { mapRealm: 'austria' } };
    const field = { dataset: { actionField: 'realm' } };
    const select = {
        value: '', disabled: false, dataset: {}, options: [option],
        closest: selector => selector === '[hidden]' ? null : field,
    };
    const form = {
        dataset: { contentForm: 'answer', contentId: 'decision' },
        querySelectorAll: () => [select],
    };
    c.hud.root = { querySelectorAll: selector => selector === '[data-content-form]' ? [form] : [] };
    c.hud.pickEventProvince = (name, decision, targets, command, id) => {
        picked.push({ name, decision, options: targets[0].options, command, id }); return true;
    };
    c.game.view = sampleActionView();
    c.game._syncGenericMapTargets();
    assert.deepEqual([...c.game._genericMapTargets.names], ['Wien']);
    c.game.select({ kind: 'realm', id: 'austria' });
    c.game.select({ kind: 'province', name: 'Wien' });
    assert.deepEqual(picked.map(p => p.name), ['austria', 'austria']);
    assert.deepEqual(plain(picked[0]), { name: 'austria', decision: null, options: { austria: 'austria' }, command: 'answer', id: 'decision' });
    select.options.push({ value: 'other-austria-token', dataset: { mapRealm: 'austria' } });
    c.game._syncGenericMapTargets();
    assert.equal(c.game._genericMapTargets, null, 'ambiguous realm targets are neither offered nor highlighted');
    c.game.select({ kind: 'province', name: 'Wien' });
    assert.equal(picked.length, 2, 'ambiguous realm option is never selected by guessing');
});

test('tutorial mission reward choices use localized terms and interactive glossary tokens', () => {
    const env = loadScripts(['js/eu/EUData.js','js/eu/EUI18n.js','js/eu/EULocaleRu.js',
        'js/eu/EULocaleRuEvents.js','js/eu/EUGlossary.js','js/eu/EUPresentation.js','js/eu/EUContentUI.js']);
    env.get('EUI18n').set('ru');
    const ui = env.get('EUContentUI');
    const html = ui.form({variants:[{id:'0',label:'1 претензия; 2 влияние',choices:[{key:'0',label:'1 претензия',options:['SEINE'],count:1}]},{id:'1',label:'1 союз',choices:[]}]}, 'scoreMission', 'test');
    const realmTarget = ui.actionField({ name: 'realm', kind: 'select', options: ['austria'] });
    assert.match(realmTarget, /data-map-realm="austria"/);
    assert.match(html, /data-term="claim"/i);
    assert.match(html, /data-term="influence"/i);
    assert.match(html, /data-term="alliance"/i);
    assert.doesNotMatch(html, /\[Claim\]|\[Influence\]/);
});


test('event province targets are highlighted and map clicks fill the decision without submitting', () => {
    const c = makeController(), picked = [];
    c.hud.pickEventProvince = (name, token) => { picked.push([name, token]); return true; };
    const eventResolution = { id: 'EVENT', decision: { token: 17, variants: [{ id: 'resolve', choices: [{ key: 'pick', options: ['Edirne', 'Wien'], count: 1 }] }] } };
    c.game.applyView(sampleActionView({ eventResolution }));
    assert.ok(c.calls.some(x => x[0] === 'moveTargets' && x[2]?.provinceTargets));
    c.game.select({ kind: 'eventProvince', name: 'Wien' });
    assert.deepEqual(picked, [['Wien', 17]]);
    assert.equal(c.sent.length, 0, 'selection still requires confirmation');
    c.game.applyView(sampleActionView({ eventResolution: null }));
    assert.equal(c.game._eventMapTargets, null);
});

test('map confirmation is a window above the cursor: it blocks nothing and closes on any other press', async () => {
    const listeners = {};
    const body = { children: [], appendChild(el) { el.parentNode = body; body.children.push(el); }, removeChild(el) { body.children = body.children.filter(c => c !== el); el.parentNode = null; } };
    const doc = {
        body,
        createElement: () => {
            const el = {
                style: {}, textContent: '', className: '', type: '', parentNode: null, listeners: {}, children: [],
                appendChild(child) { this.children.push(child); child.parentNode = el; return child; },
                addEventListener(kind, fn) { (this.listeners[kind] || (this.listeners[kind] = [])).push(fn); },
                remove() { if (this.parentNode) this.parentNode.removeChild(this); },
                contains(other) { return other === this || this.children.some(c => typeof c.contains === 'function' && c.contains(other)); },
                fire(kind, ev = {}) { for (const fn of this.listeners[kind] || []) fn(ev); },
            };
            return el;
        },
        addEventListener(kind, fn) { (listeners[kind] || (listeners[kind] = [])).push(fn); },
        removeEventListener(kind, fn) { listeners[kind] = (listeners[kind] || []).filter(f => f !== fn); },
    };
    const c = makeController({ document: doc });
    const projected = [];
    c.world.project = (x, z, y) => { projected.push([x, z, y]); return { x: x + 400, y: z + 300, visible: true }; };
    c.game.applyView(sampleActionView());

    // A waiting catalog order asks through the window; nothing is sent yet.
    c.handlers.viewAct('pickArea', 'influence');
    c.game.select({ kind: 'province', name: 'Wien' });
    assert.equal(c.sent.length, 0, 'the order waits for the window, not a browser dialog');
    const chip = body.children.at(-1);
    assert.equal(chip.className, 'eu-map-confirm');
    assert.equal(chip.children.length, 2, 'the window holds its question and a Confirm button');
    assert.match(chip.children[0].textContent, /Подтвердите/);
    assert.equal(chip.children[1].textContent, 'Подтвердить');
    assert.match(chip.children[1].className, /emc-go/);
    assert.deepEqual(projected[0], [20, 20, 46], 'without a cursor the window falls back to the picked province');
    assert.equal(chip.style.left, '420px');
    assert.equal(chip.style.top, '320px');
    await new Promise(resolve => setTimeout(resolve, 5)); // outside-press watchers attach after the opening click

    // A press somewhere else closes the window and sends nothing.
    for (const fn of listeners.pointerdown || []) fn({ target: {} });
    assert.equal(body.children.length, 0, 'the window closed itself');
    assert.equal(c.sent.length, 0, 'a dismissed window sends nothing');

    // Pressing the inner Confirm button sends the order and the window leaves.
    c.game.select({ kind: 'province', name: 'Wien' });
    const chip2 = body.children.at(-1);
    chip2.children[1].fire('click', { stopPropagation() {} });
    assert.deepEqual(c.sent.at(-1), { t: 'influence', area: 'AUSTRIA', count: 1 });
    assert.equal(body.children.length, 0, 'the window removes itself after confirming');
    assert.equal(c.game.pendingAreaAct, null);
});

test('province diplomacy shortcut is not offered for non-player realms', () => {
    const c = makeController(); c.game.applyView(sampleActionView());
    const p = c.map.provinceByName.Wien;
    const npr = c.game._areaActions('AUSTRIA', p, { owner: 'npr', npr: 'byzantium' });
    assert.ok(!npr.some(a => a.act === 'openDiplo'));
    const pr = c.game._areaActions('AUSTRIA', p, { owner: 'austria' });
    assert.ok(pr.some(a => a.act === 'openDiplo'));
});

test('a playable live Mercenaries reaction is sent rather than saved as a draft', () => {
    const c=makeController(); c.game.applyView(sampleActionView({turn:{age:1,round:1,phase:'action',seat:1},hand:[{instance:'merc',id:'MIL-04-1',paid:true,canPlay:true}]}));
    c.game.view.planningMode=true;
    c.game._order({t:'playCard',instance:'merc',reward:'resolve',targets:{area:['SEINE']}});
    assert.equal(c.sent.length,1); assert.equal(c.sent[0].instance,'merc');
});

test('event opinion is prepared locally, confirmed only at its matching decision, and cleared after it advances', () => {
    const c=makeController(); c.hud.setContent=v=>c.calls.push(['content',v]);
    const preview={token:9,text:'Общее решение',variants:[{id:'yes',label:'Согласен',choices:[]},{id:'no',label:'Нет',choices:[]}]};
    c.game.applyView(sampleActionView({eventResolution:{id:'452B',seat:1,actor:1,preview}}));
    c.game._order({t:'prepareEventAnswer',id:'452B',reward:'yes',targets:{}});
    assert.equal(c.sent.length,0); assert.equal(c.game._eventDraft.reward,'yes');
    assert.equal(c.game._order({t:'confirmEventDraft'}),false);
    const current={...preview,token:15};
    c.game.applyView(sampleActionView({eventResolution:{id:'452B',seat:0,actor:1,decision:current}}));
    assert.equal(c.calls.findLast(x=>x[0]==='content')[1].preparedEvent.matches,true);
    c.game._order({t:'confirmEventDraft'});
    assert.equal(c.sent[0].t,'answerEvent'); assert.equal(c.sent[0].decision,15); assert.equal(c.sent[0].reward,'yes');
    c.game.applyView(sampleActionView({eventResolution:{id:'452B',seat:1,actor:1}}));
    assert.equal(c.game._eventDraft,null);
});

test('multiple named province target fields can be selected on the map for legacy events', () => {
    const c=makeController(), picked=[];
    c.hud.pickEventProvince=(name,token,targets)=>{ picked.push({name,token,keys:targets.map(t=>t.key)}); return true; };
    const eventResolution={id:'legacy',decision:{variants:[{id:'A',choices:[
        {key:'town0',options:['Edirne','Wien'],count:1}, {key:'town1',options:['Wien'],count:1},
        {key:'realm',options:['austria'],count:1}]}]}};
    c.game.applyView(sampleActionView({eventResolution}));
    c.game.select({kind:'eventProvince',name:'Wien'});
    assert.deepEqual(picked,[{name:'Wien',token:undefined,keys:['town0','town1']}]);
    assert.equal(c.sent.length,0);
});

test('map choice populates matching enabled event fields and never selects a hidden target', () => {
    class FakeEvent { constructor(type,options) { this.type=type; this.bubbles=options.bubbles; } }
    const env=loadScripts(['js/eu/EUHud.js'], { Event:FakeEvent });
    const hud=env.get('EUHud'); const changes=[];
    const field=(key, opts={})=>({dataset:{contentTarget:key}, disabled:!!opts.disabled, value:opts.value||'',
        options:(opts.options||['Wien']).map(value=>({value})), closest:()=>opts.hidden?{}:null,
        dispatchEvent(e) {changes.push([key,e.type,e.bubbles]);}});
    const hidden=field('first',{hidden:true}), disabled=field('first',{disabled:true}), first=field('first',{value:'Edirne',options:['Edirne','Wien']}), second=field('second');
    const form={dataset:{contentForm:'answerEvent'},querySelectorAll:()=>[hidden,disabled,first,second]};
    hud.root={querySelectorAll:()=>[form]};
    assert.equal(hud.pickEventProvince('Wien',undefined,[{key:'first',options:{Wien:'Wien'}},{key:'second',options:{Wien:'Wien'}}]),true);
    assert.equal(first.value,'Edirne'); assert.equal(second.value,'Wien');
    assert.deepEqual(changes,[['second','change',true]]);
    assert.equal(hud.pickEventProvince('Wien',17,[{key:'first',options:{Wien:'Wien'}},{key:'second',options:{Wien:'Wien'}}]),false,'old decision token cannot be applied');
});

test('event map targets follow the selected variant without resolving the event', () => {
    const c=makeController(); let selected='a';
    c.hud.activeEventVariant=()=>selected;
    const eventResolution={id:'multi',decision:{token:5,variants:[
        {id:'a',choices:[{key:'a-town',options:['Edirne'],count:1}]},
        {id:'b',choices:[{key:'b-town',options:['Wien'],count:1}]}]}};
    c.game.applyView(sampleActionView({eventResolution}));
    assert.deepEqual([...c.game._eventMapTargets.names],['Edirne']);
    selected='b'; c.game._order({t:'eventMapVariantChanged'});
    assert.deepEqual([...c.game._eventMapTargets.names],['Wien']);
    assert.deepEqual(Array.from(c.game._eventMapTargets.targets,t=>t.key),['b-town']); assert.equal(c.sent.length,0);
});

test('income power choice opens before collection and does not send an implicit allocation', () => {
    const c=makeController(); const choices=[];
    c.hud.openIncomePowerChoice=power=>choices.push(power);
    c.game.applyView(sampleActionView({turn:{age:1,round:1,phase:'income',seat:null},income:{collected:false,power:{bonus:2,adm:1,dip:2,mil:1}}}));
    c.game.action('collect'); assert.equal(choices.length,1); assert.equal(c.sent.length,0);
    c.game.applyView(sampleActionView({turn:{age:1,round:1,phase:'income',seat:null},income:{collected:false,power:{bonus:0}}}));
    c.game.action('collect'); assert.deepEqual(c.sent.at(-1),{t:'collect'});
});

test('scripted town ids are mapped to their real province without guessing ambiguous tokens', () => {
    const c=makeController(), picked=[];
    c.hud.pickEventProvince=(name,token,targets)=>{picked.push({name,token,targets:plain(targets)});return true;};
    const eventResolution={id:'towns',decision:{token:7,variants:[{id:'resolve',choices:[{key:'pick',count:1,
        options:['0:Edirne','0:v:0:Wien','1:v:0:Wien'], labels:{'0:Edirne':'Edirne · Ottomans','0:v:0:Wien':'Wien · Austria','1:v:0:Wien':'Wien · Other'}}]}]}};
    c.game.applyView(sampleActionView({eventResolution}));
    assert.deepEqual([...c.game._eventMapTargets.names],['Edirne']);
    c.game.select({kind:'eventProvince',name:'Edirne'});
    assert.deepEqual(picked,[{name:'Edirne',token:7,targets:[{key:'pick',options:{Edirne:'0:Edirne'}}]}]);
    assert.equal(c.sent.length,0);
});

test('waiting players can pick a private event preparation target from the map', () => {
    const c=makeController(), picked=[];
    c.hud.pickEventProvince=(name,token,targets,command)=>{picked.push({name,token,command,targets:plain(targets)});return true;};
    const eventResolution={id:'waiting',preview:{token:12,variants:[{id:'resolve',choices:[{key:'pick',count:1,
        options:['1:Wien'],labels:{'1:Wien':'Wien · Austria'}}]}]}};
    c.game.applyView(sampleActionView({eventResolution}));
    c.game.select({kind:'eventProvince',name:'Wien'});
    assert.deepEqual(picked,[{name:'Wien',token:12,command:'prepareEventAnswer',targets:[{key:'pick',options:{Wien:'1:Wien'}}]}]);
    assert.equal(c.sent.length,0);
});

test('saved event drafts remove preview target highlights until edited', () => {
    const c=makeController();
    const preview={token:12,variants:[{id:'resolve',label:'Город',choices:[{key:'pick',count:1,options:['1:Wien'],labels:{'1:Wien':'Wien · Austria'}}]}]};
    c.game.applyView(sampleActionView({eventResolution:{id:'waiting',preview}}));
    assert.ok(c.game._eventMapTargets);
    c.game._order({t:'prepareEventAnswer',id:'waiting',reward:'resolve',targets:{pick:['1:Wien']}});
    assert.equal(c.game._eventMapTargets,null);
    c.game._order({t:'discardEventDraft'}); assert.ok(c.game._eventMapTargets);
});

test('the middle powers readout is static and the top rail boxes are uniform', () => {
    const registry = new Map();
    const El = class {
        constructor(tag) { this.tag = tag || 'div'; this.innerHTML = ''; this.listeners = []; this.dataset = {}; this.style = {}; }
        set innerHTML(v) { this._html = v; }
        get innerHTML() { return this._html; }
        setAttribute() {} removeAttribute() {} appendChild() {} remove() {} focus() {} showModal() {} close() {}
        querySelector(sel) { if (!registry.has(sel)) registry.set(sel, new El()); return registry.get(sel); }
        querySelectorAll() { return []; }
        addEventListener(ev, fn) { this.listeners.push([ev, fn]); }
        closest() { return null; } scrollIntoView() {} classList = { add() {}, remove() {}, toggle() {} };
    };
    const document = { body: new El(), activeElement: null, createElement: tag => new El(tag), addEventListener() {} };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], {
        document, EUNet: { code: 'TEST', state: 'on' },
    });
    const hud = env.get('EUHud');
    hud.init();
    const html = hud.root.innerHTML;
    const powers = html.match(/<(\w+)[^>]*id="eu-powers"[^>]*>/);
    assert.ok(powers, 'the powers readout exists');
    assert.equal(powers[1], 'div', 'the powers readout is not a button — nothing to click');
    assert.doesNotMatch(html, /<button[^>]*id="eu-powers"/);
    // The three rails share one box recipe: 48px tall, the same border/background.
    const css = env.get('EU_DATA') ? require('node:fs').readFileSync('assets/eu/eu3d.css', 'utf8') : '';
    const box = sel => css.match(new RegExp(sel.replace(/[.#]/g, m => '\\' + m) + '[^{}]*\\{[^}]*\\}'))[0];
    assert.match(box('#eu-realm'), /min-height:\s*56px/); // Three lines, including the ruler.
    for (const sel of ['.stat-btn', '#eu-realm-tools button', '.save-game-button', '.top-right-group .icon-button']) {
        assert.match(box(sel), /height:\s*48px/, `${sel} is a 48px box like the rest of the rail`);
    }
    assert.doesNotMatch(box('.power-pills'), /cursor:\\s*pointer/, 'the powers readout shows no hand cursor');
});

test('S2-01: Muscovy starts with four subjects, not fourteen owned towns in its dossier', () => {
    const P = page(), R = P.env.get('EURules');
    const state = P.State.create({ scenario: 'S2-01', seed: 51 });
    state.seats.push({ seat: 0, name: 'Host', realm: null, host: true, ready: false, connected: true });
    for (const cmd of [{ t: 'setVariants', ids: ['seven-muscovy'] },
        { t: 'seatRoster', humans: [{ seat: 0, realm: 'muscovy' }], level: 'Hard' }, { t: 'start' }]) {
        const r = R.apply(state, cmd, { seat: 0 }); assert.ok(r.ok, r.reason);
    }
    // Card 005-1, compared with the actual start, independently of the dossier.
    const mat = state.mats[0];
    const owned = ['Moskva', 'Rzhev', 'Vladimir', 'Kasimov', 'Murom', 'Suzdal', 'Vologda', 'Galich', 'Viatka', 'Nizhny Novgorod'];
    const subjects = ['Beloozero', 'Perm', 'Yaroslavl', 'Pskov'];
    assert.deepEqual(Array.from(mat.towns, t => t.name).sort(), owned.sort());
    assert.deepEqual(Array.from(mat.vassals, t => t.name).sort(), subjects.slice().sort());
    assert.deepEqual(Array.from(mat.marriages).sort(), ['odoyev', 'tver']);
    const targets = [...subjects, 'Tver', 'Odoyev', 'Ryazan'];
    for (let mask = 0; mask < 1 << targets.length; mask++) {
        const joined = targets.filter((_, i) => mask & (1 << i));
        const simulated = { ...mat, towns: mat.towns.concat(joined.map(name => ({ name }))),
            vassals: mat.vassals.filter(t => !joined.includes(t.name)) };
        assert.equal(R.missionMet(state, simulated, 'MUSCOVY-RUSSIA-r01c01'), joined.length >= 3, joined.join(', '));
    }
    const c = makeController(); c.game.view = P.View.build(state, 0); c.game.player = 'muscovy';
    for (const name of ['Tver', 'Odoyev', 'Ryazan']) {
        const rows = c.game.view.sieges.provinces.filter(r => r.name === name);
        assert.deepEqual(Array.from(rows, r => [r.owner, r.npr]), [['npr', name.toLowerCase()]], name);
    }
    // Player Mat, card 005-1: 10 small Towns uncover 5 manpower, 4 Vassal
    // tokens uncover slots 1 and 2. The starting army draws three Regulars.
    const reserve = c.game.view.army.reserve;
    assert.deepEqual([reserve.capacity, reserve.deployed, reserve.available, reserve.exhausted], [7, 3, 4, 0]);
    const budget = c.game.view.income.budget;
    assert.deepEqual(['tax', 'vassalTax', 'army'].map(id => budget.rows.find(r => r.id === id).value), [10, 2, -3]);
    assert.equal(budget.total, 9);
    let dossier; c.hud.showRealm = data => { dossier = data; };
    c.game._showRealm('muscovy');
    assert.deepEqual(dossier.cities.map(p => p.name).sort().join(), state.mats[0].towns.map(p => p.name).sort().join());
    for (const name of ['Beloozero', 'Perm', 'Yaroslavl', 'Pskov']) {
        const id = name.toLowerCase();
        const row = c.game.view.sieges.provinces.find(r => r.name === name);
        c.map.provinceByName[name] = { ...row, owner: id };
        c.game._showProvince(name);
        const [, , facts, , meta] = c.calls.at(-1);
        assert.equal(meta.owner, id);
        assert.ok(facts.some(([label]) => label === 'Сюзерен'));
        c.game._showRealm(id);
        assert.equal(dossier.overlord, 'muscovy');
        assert.equal(dossier.cities.map(p => p.name).join(), name);
    }
});

test('Recruit dialog stops all rows sharing a spent reserve or port and unlocks them on minus', () => {
    const env = loadScripts(['js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], { document: { activeElement: null } });
    const hud = env.get('EUHud'), view = sampleActionView(), army = view.army;
    army.reserve.available = 2;
    army.prices = { infantry: {regular: 2, mercenary: 3}, cavalry: {regular: 5}, lightShip: {regular: 3}, galley: {regular: 2} };
    army.recruitLimits = {land: {A: 3, B: 1}, ports: {P: {max: 1}}, cannons: false};
    const unit = (type, sea, merc) => {
        const count = {textContent: '0'}, button = n => ({ dataset: {rStep: String(n)},
            closest: s => s === '[data-r-step]' ? (n > 0 ? plus : minus) : null, parentElement: { querySelector: () => count } });
        const plus = button(1), minus = button(-1);
        return { dataset: {rType:type, rSea: String(+sea), rMerc: String(+merc)}, plus, minus, count,
            querySelector: s => s.includes('count') ? count : s.includes('-1') ? minus : plus };
    };
    const rows = [unit('infantry',false,false), unit('cavalry',false,false), unit('infantry',false,true), unit('lightShip',true,false), unit('galley',true,false)];
    const handlers = {}, land = {value:'A'}, submit = {}, dlg = { addEventListener: (k,fn) => handlers[k] = fn };
    const selectors = { '.recruit-dialog':dlg, '[data-r-land-where]':land, '[data-r-sea-where]':{value:'P'}, '[data-r-submit]':submit };
    hud._els = { dialog:{open:true}, dialogBody:{ querySelector:s => selectors[s], querySelectorAll:() => rows } };
    hud.openRecruit(view);
    const click = target => handlers.click({target});
    click(rows[0].plus); click(rows[1].plus);
    assert.ok(rows[0].plus.disabled && rows[1].plus.disabled); assert.equal(rows[2].plus.disabled,false);
    click(rows[0].plus); assert.equal(rows[0].count.textContent,'1');
    click(rows[3].plus); assert.ok(rows[4].plus.disabled); click(rows[3].minus); assert.equal(rows[4].plus.disabled,false);
    land.value = 'B'; handlers.change(); assert.ok(submit.disabled);
    click(rows[1].minus); assert.ok(rows[0].plus.disabled); assert.equal(submit.disabled,false);
    land.value = 'A'; handlers.change(); assert.equal(rows[0].plus.disabled,false);
});

test('siege defaults minimize participants within the MIL budget and respect fractional cavalry', () => {
    const hud = loadScripts(['js/eu/EUHud.js']).get('EUHud');
    const strength = {infantry:1, cavalry:.5, artillery:2};
    const draft = (avail, tax, mil) => plain(hud._initialSiegeUnits(avail, strength, tax, mil));
    assert.deepEqual(draft({infantry:3,artillery:3},3,2), {infantry:1,artillery:1});
    assert.deepEqual(draft({cavalry:3},1,2), {cavalry:2});
    assert.deepEqual(draft({cavalry:3},1,1), {cavalry:0});
    assert.deepEqual(draft({infantry:3},null,3), {infantry:0});
});

test('core shortcut appears on a numbered distant territory only when populated', () => {
    const c = makeController(); c.game.applyView(sampleActionView());
    c.map.areaByName ||= {}; c.map.areaByName.URAL = {territory:1,distant:true};
    const button = () => c.game._areaActions('URAL',null,null).find(a=>a.act==='core');
    assert.equal(button(),undefined);
    c.game.view.sieges.provinces.push({name:'URAL',area:'URAL',size:'small',owner:c.game.player});
    assert.ok(button());
});
