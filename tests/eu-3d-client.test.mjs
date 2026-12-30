import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const S2_REALMS = ['ottomans', 'france', 'castile', 'england', 'austria', 'poland'];
const EU_DATA = { scenarios: { scenarios: [{ id: 'S2-01', realms: S2_REALMS }] }, realms: { realms: [
    { id: 'england', setup: { provinces: [{ name: 'London' }] } },
    { id: 'france', setup: { provinces: [{ name: 'Paris' }] } },
    { id: 'castile', setup: { provinces: [{ name: 'Toledo' }] } },
] } };
globalThis.EU_DATA = EU_DATA;
globalThis.EUPresentation = require('../js/eu/EUPresentation.js');
globalThis.EUI18n = require('../js/eu/EUI18n.js');
globalThis.EUNet = { seat: 0, code: 'TEST' };
const EUGame3D = require('../js/eu/EUGame3D.js');

function setup() {
    const sent = [], calls = { views: [], stats: [], controls: [], toasts: [], moveTargets: [], enabled: [], cards: null, rooms: [], layers: [], viewAction: null, setupStage: 0 };
    const map = {
        year: 1444,
        realms: { england: { id: 'england', name: 'England', colorHex: '#123456' } },
        provinces: [
            { name: 'London', area: 'South England', tax: 2 },
            { name: 'Paris', area: 'Ile de France', tax: 3 },
        ],
        provinceByName: {},
        neighborsOf: () => ['Paris'],
    };
    map.provinces.forEach(p => { map.provinceByName[p.name] = p; });
    const world = {
        applyView: view => calls.views.push(view),
        setLayer: layer => { calls.layers.push(layer); return true; },
        onSelect() {}, select() {}, selectArea() {}, focus() {}, showMoveTargets: names => calls.moveTargets.push(names),
    };
    const hud = {
        onViewAction(cb) { calls.viewAction = cb; },
        onAction() {}, onLobby() {}, onCard(cb) { calls.cards = cb; }, onEvent() {}, showLobby() {}, setControls: x => calls.controls.push(x),
        setStats: x => calls.stats.push(x), setHand() {}, setEvents() {}, setDrawTaken() {}, setYear() {},
        setRealm() {}, showInfo() {}, setModeButton() {}, setActionEnabled: (action, enabled) => calls.enabled.push({ action, enabled }), toast: x => calls.toasts.push(x), enterSetupStage: () => { calls.setupStage++; },
    };
    const client = {
        connected: true,
        init: callbacks => { client.callbacks = callbacks; },
        send: cmd => { sent.push(cmd); return true; },
        createRoom(name, scenario) { calls.rooms.push({ name, scenario }); },
    };
    EUGame3D.init({ map, world, hud, client });
    return { map, world, hud, client, sent, calls };
}

function lobbyView(seats = [{ seat: 0, you: true, host: true, realm: 'england', ready: false }], chosen = ['mission-a', 'mission-b']) {
    return { phase: 'lobby', opts: { scenario: 'S2-01', maxSeats: 6 }, seats,
        missionChoice: { picks: 2, chosen, options: [] },
        scenarioLobby: { id: 'S2-01', maxSeats: 6, roster: S2_REALMS.map(realm => {
            const seat = seats.find(s => s.realm === realm);
            return { realm, seat: seat?.seat ?? null, bot: !!seat?.bot };
        }) } };
}

test('a generic lobby must acknowledge S2-01 before any realms, bots or start can be sent', () => {
    const c = setup();
    EUGame3D.view = { phase: 'lobby', opts: { maxSeats: 4, scenario: '' },
        seats: [{ seat: 0, you: true, host: true, realm: null }], scenarioLobby: null };
    EUGame3D._startCampaign('england');
    assert.deepEqual(c.sent, [{ t: 'setScenario', id: 'S2-01' }]);
    EUGame3D.applyView(EUGame3D.view); // duplicate/old snapshot
    assert.equal(c.sent.length, 1);
    EUGame3D.applyView(lobbyView([{ seat: 0, you: true, host: true, realm: null }], []));
    assert.deepEqual(c.sent.at(-1), { t: 'pickRealm', realm: 'england' });
    EUGame3D.applyView(lobbyView(undefined, []));
    assert.equal(c.sent.length, 3, 'no guessed missions: the start goes on, Missions are chosen at the table');
    assert.equal(c.sent.at(-1).t, 'botSeat');
    assert.equal(c.calls.setupStage, 0);
    // Extra setup Power is placed at the table with the Missions: it does not stop the start either.
    c.sent.length = 0; EUGame3D._pendingStart = null;
    EUGame3D.applyView({ ...lobbyView(undefined, []), setupPower: { count: 4, cap: 6, base: 3, chosen: null } });
    EUGame3D._startCampaign('england');
    assert.equal(c.calls.setupStage, 0, 'no setup stage for extra power');
    assert.equal(c.sent.at(-1)?.t, 'botSeat', 'the start goes on');
    // A printed province pair is the one lobby choice that still stops at the setup stage.
    c.sent.length = 0; EUGame3D._pendingStart = null;
    EUGame3D.applyView({ ...lobbyView(undefined, []), provinceChoice: { picked: null, options: [['A'], ['B']] } });
    EUGame3D._startCampaign('england');
    assert.equal(EUGame3D._pendingStart, null);
    assert.equal(c.sent.length, 0);
    assert.equal(c.calls.setupStage, 1, 'setup is chosen over the open map, after the lobby');
});

test('changing the scenario or realm in the lobby sets the table but never opens the setup stage', () => {
    const c = setup();
    EUGame3D.view = { phase: 'lobby', opts: { maxSeats: 4, scenario: '' },
        seats: [{ seat: 0, you: true, host: true, realm: null }], scenarioLobby: null };
    EUGame3D.lobbyAction('scenario', { scenario: 'S2-01', realm: 'england', variants: [] });
    assert.deepEqual(c.sent, [{ t: 'setScenario', id: 'S2-01' }]);
    EUGame3D.applyView(lobbyView([{ seat: 0, you: true, host: true, realm: null }], []));
    assert.deepEqual(c.sent.at(-1), { t: 'pickRealm', realm: 'england' });
    EUGame3D.applyView(lobbyView(undefined, []));
    assert.equal(EUGame3D._pendingStart, null);
    assert.equal(c.calls.setupStage, 0, 'the lobby stays open: only Start leads to the setup stage');
    assert.equal(c.sent.length, 2);
});

test('3D renderer consumes server views and sends recruit/move/end-turn intents only', () => {
    const c = setup();
    EUNet.seat = 0;
    const view = {
        phase: 'play', seq: 9, opts: { startYear: 1444 },
        seats: [{ seat: 0, you: true, host: true, realm: 'england' }],
        mats: { '0': { id: 'england', ducats: 80, manpowerAvailable: 7, stability: 1, prestige: 4,
            armies: [{ where: 'South England', units: [{ type: 'infantry', count: 2 }] }] } },
        sieges: {
            provinces: [{ name: 'London', owner: 'england' }, { name: 'Paris', owner: 'france' }],
            armies: [{ where: 'South England', realm: 'england', mine: true, strength: 2 }],
        },
        turn: { phase: 'action', seat: 0, age: 1, round: 1 },
        movement: [{ from: 'South England', to: 'Ile de France' }],
        action: { events: { '0': 1 } }, events: { perRound: 1 },
        income: { collected: false }, hand: [],
    };
    EUGame3D.applyView(view);
    assert.equal(c.calls.views.at(-1), view);
    assert.equal(c.calls.stats.at(-1).ducats, 80);
    // Army strength prints as «land units / land + reserve».
    assert.equal(c.calls.stats.at(-1).army, '2/2');
    EUGame3D.action('end');
    assert.equal(c.sent.length, 0, 'старый клиент не может передать пустой ход');
    EUGame3D.selected = 'London';
    EUGame3D.action('build');
    EUGame3D.selectedArmy = { area: 'South England', province: 'London' };
    EUGame3D.moveMode = true;
    EUGame3D.select({ kind: 'province', name: 'Paris' });
    assert.deepEqual(c.sent.map(x => x.t), ['recruit', 'move']);
    assert.deepEqual(c.sent[0].lines, [{ type: 'infantry', where: 'South England', count: 1 }]);
    assert.deepEqual({ from: c.sent[1].from, to: c.sent[1].to }, { from: 'South England', to: 'Ile de France' });
});

test('march mode never silently picks the first of several armies', () => {
    const c = setup();
    EUNet.seat = 0;
    EUGame3D.player = 'england';
    EUGame3D.playerSeat = 0;
    EUGame3D.selectedArmy = null;
    EUGame3D.moveMode = false;
    EUGame3D.view = {
        phase: 'play', turn: { phase: 'action', seat: 0 },
        sieges: { armies: [
            { mine: true, where: 'South England', realm: 'england' },
            { mine: true, where: 'Ile de France', realm: 'england' },
        ] },
    };
    EUGame3D.action('move');
    assert.equal(EUGame3D.moveMode, true);
    assert.equal(EUGame3D.selectedArmy, null);
    assert.match(c.calls.toasts.at(-1), /Выберите свою армию/);
    assert.deepEqual(c.sent, []);
    assert.deepEqual(c.calls.moveTargets.at(-1), []);
});


test('campaign preparation creates S2-01 explicitly and starts the table without waiting for mission choices', () => {
    const c = setup(); c.client.connected = false;
    EUGame3D.view = null;
    EUGame3D.lobbyAction('start', { realm: 'england', scenario: 'S2-01', name: 'Alice' });
    EUGame3D.lobbyAction('start', { realm: 'england', scenario: 'S2-01', name: 'Alice' });
    assert.deepEqual(c.calls.rooms, [{ name: 'Alice', scenario: 'S2-01' }]);
    assert.deepEqual(c.sent, []);
    c.client.connected = true;
    EUGame3D.applyView(lobbyView([{ seat: 0, you: true, host: true, realm: null }], []));
    assert.deepEqual(c.sent, [{ t: 'pickRealm', realm: 'england' }]);
    EUGame3D.applyView(lobbyView(undefined, []));
    assert.equal(c.sent.length, 2, 'Missions are chosen at the table: the start seats the bots');
    assert.equal(c.sent.at(-1).t, 'botSeat');
});

test('starting a network table preserves human realms and seats each missing bot only after confirmation', () => {
    const c = setup();
    const seats = [
        { seat: 0, you: true, host: true, realm: 'england', ready: false },
        { seat: 1, you: false, host: false, realm: 'france', ready: true, name: 'Guest' },
    ];
    EUGame3D.view = lobbyView(seats);
    EUGame3D._startCampaign('england');
    assert.deepEqual(c.sent, [{ t: 'botSeat', seat: 2, realm: 'ottomans', level: 'easy' }]);
    EUGame3D._startCampaign('england'); EUGame3D.applyView(lobbyView(seats));
    assert.equal(c.sent.length, 1, 'do not race or duplicate the in-flight bot');
    for (let i = 2; i < 6; i++) {
        const cmd = c.sent.at(-1);
        assert.equal(cmd.t, 'botSeat'); assert.equal(cmd.seat, i);
        seats.push({ seat: i, realm: cmd.realm, bot: true, ready: true });
        EUGame3D.applyView(lobbyView(seats));
    }
    assert.equal(c.sent.at(-1).t, 'setReady');
    seats[0].ready = true;
    EUGame3D.applyView(lobbyView(seats));
    assert.equal(c.sent.at(-1).t, 'start');
    EUGame3D.applyView(lobbyView(seats));
    assert.equal(c.sent.filter(c => c.t === 'start').length, 1);
    assert.equal(seats[1].realm, 'france'); assert.equal(seats[1].name, 'Guest');
    assert.deepEqual(c.sent.filter(c => c.t === 'botSeat').map(c => c.realm), ['ottomans', 'castile', 'austria', 'poland']);
});

test('unclaimed or unready human places cannot be filled or bypassed by bots', () => {
    for (const guest of [{ realm: null, ready: false }, { realm: 'france', ready: false }]) {
        const c = setup();
        EUGame3D.view = lobbyView([{ seat: 0, you: true, host: true, realm: 'england' },
            { seat: 1, name: 'Guest', ...guest }]);
        EUGame3D._startCampaign('england');
        assert.deepEqual(c.sent, []);
        assert.equal(EUGame3D._pendingStart, null);
        assert.match(c.calls.toasts.at(-1), /Guest/);
    }
});

test('rejected setup and disconnect cancel pending startup instead of replaying it on reconnect', () => {
    const c = setup();
    EUGame3D.view = lobbyView(); EUGame3D._startCampaign('england');
    c.client.callbacks.onReject({ message: 'place taken' });
    assert.equal(EUGame3D._pendingStart, null);
    assert.equal(c.calls.toasts.at(-1), 'place taken');
    EUGame3D._startCampaign('england');
    c.client.connected = false; c.client.callbacks.onDisconnect();
    assert.equal(EUGame3D._pendingStart, null);
    const before = c.sent.length;
    c.client.connected = true; c.client.callbacks.onConnect(); EUGame3D.applyView(lobbyView());
    assert.equal(c.sent.length, before);
});

test('guests and unsupported scenarios cannot initiate a campaign', () => {
    const c = setup();
    EUGame3D.view = lobbyView([{ seat: 0, you: true, host: false, realm: 'england' }]);
    EUGame3D._startCampaign('england');
    assert.deepEqual(c.sent, []);
    c.client.connected = false;
    EUGame3D.lobbyAction('create', { scenario: 'S5-01', name: 'Wrong' });
    assert.deepEqual(c.calls.rooms, []);
});

test('host exposes the bot tick and closes orders after passing, even on a province click', () => {
    const c = setup();
    const view = { phase: 'play', opts: {}, turn: { phase: 'action', seat: 0 },
        seats: [{ seat: 0, you: true, host: true, realm: 'england' }],
        mats: { 0: { id: 'england', hasPassed: true, armies: [] } },
        sieges: { provinces: [{ name: 'London', owner: 'england' }],
            armies: [{ mine: true, realm: 'england', where: 'South England', strength: 2 }] },
        bots: { canStep: true }, hand: [] };
    EUGame3D.applyView(view);
    assert.equal(c.calls.controls.at(-1).canBot, true);
    assert.equal(c.calls.controls.at(-1).canAct, false);
    assert.equal(c.calls.controls.at(-1).canMove, false);
    EUGame3D.select({ kind: 'province', name: 'London' });
    assert.deepEqual(c.calls.enabled.slice(-2), [{ action: 'siege', enabled: false }, { action: 'build', enabled: false }]);
    EUGame3D.action('bot');
    assert.deepEqual(c.sent, [{ t: 'botTurnAll' }]);
});

test('card purchase and cleanup discard are distinct server intents', () => {
    const c = setup();
    c.calls.cards({ instance: 'card-1', keep: true });
    c.calls.cards({ instance: 'card-2', keep: false });
    c.calls.cards({ instance: 'card-1', discard: true });
    assert.deepEqual(c.sent, [
        { t: 'keepCard', instance: 'card-1', keep: true },
        { t: 'keepCard', instance: 'card-2', keep: false },
        { t: 'discardCard', instance: 'card-1' },
    ]);
});


test('area inspection is distinct from a city selection and can send area-level march intents', () => {
    const c = setup(), inspected = [];
    c.hud.showArea = (...args) => inspected.push(args);
    EUGame3D.view = { phase: 'play', turn: { phase: 'action', seat: 0 }, mats: {},
        movement: [{ from: 'South England', to: 'Ile de France' }],
        sieges: { provinces: [], armies: [] } };
    EUGame3D.select({ kind: 'area', name: 'Ile de France' });
    assert.equal(EUGame3D.selected, null);
    assert.equal(EUGame3D.selectedArea, 'Ile de France');
    assert.equal(inspected[0][0], 'Ile de France');
    assert.deepEqual(inspected[0][1].map(p => p.name), ['Paris']);
    EUGame3D.selectedArmy = { area: 'South England', province: 'London' };
    EUGame3D.moveMode = true;
    EUGame3D.select({ kind: 'area', name: 'Ile de France' });
    assert.deepEqual(c.sent, [{ t: 'move', from: 'South England', to: 'Ile de France' }]);
});

test('closed scenario Areas are inspectable but never offered or sent as march destinations', () => {
    const c = setup();
    EUGame3D.view = { scenarioLobby: { offLimitsAreas: ['Ile de France'] } };
    const army = { area: 'South England', province: 'London' };
    assert.deepEqual(EUGame3D._moveTargetsFor(army), []);
    EUGame3D.selectedArmy = army; EUGame3D.moveMode = true;
    EUGame3D.select({ kind: 'area', name: 'Ile de France' });
    assert.deepEqual(c.sent, []);
    assert.match(c.calls.toasts.at(-1), /вне сценария/);
});


test('map layer controls route explicit modes to the renderer without sending game intents', () => {
    const c = setup();
    for (const mode of ['religion', 'hre', 'trade', 'political']) c.calls.viewAction('layer', mode);
    assert.deepEqual(c.calls.layers, ['religion', 'hre', 'trade', 'political']);
    assert.deepEqual(c.sent, []);
});

test('a lobby map rendering error cannot prevent an existing room from finishing setup', () => {
    const c=setup(); c.client.connected=false; EUGame3D.view=null;
    EUGame3D.lobbyAction('create',{realm:'england',scenario:'S2-01',name:'Alice'});
    c.client.connected=true; c.world.applyView=()=>{throw new Error('test map failure');};
    const old=console.error; console.error=()=>{};
    try {
        EUGame3D.applyView(lobbyView([{seat:0,you:true,host:true,realm:null}],[]));
        assert.equal(c.sent.at(-1).t,'pickRealm');
        EUGame3D.applyView(lobbyView());
        assert.equal(EUGame3D._pendingStart,null);
    } finally {console.error=old;}
});

test('missing creation response eventually releases the lobby and reports the problem', () => {
    const c=setup(); c.client.connected=false; EUGame3D.view=null;
    let fire; const original=globalThis.setTimeout;
    globalThis.setTimeout=fn=>{fire=fn;return 1;};
    try {
        EUGame3D.lobbyAction('create',{realm:'england',scenario:'S2-01'});
        assert.ok(EUGame3D._pendingStart); fire();
        assert.equal(EUGame3D._pendingStart,null); assert.match(c.calls.toasts.at(-1),/не подтвердил создание комнаты/);
    } finally {globalThis.setTimeout=original;}
});

test('rejection toasts always carry the server\'s reason, resource shortage included', () => {
    const c=setup();
    c.client.callbacks.onReject({message:'нужно 2 военной власти'});
    assert.equal(c.calls.toasts.at(-1),'нужно 2 военной власти');
    c.client.callbacks.onReject({message:'сейчас не ваш ход'});
    assert.equal(c.calls.toasts.at(-1),'Сейчас ход другой державы.');
});

// --- Realm targets answer on the 3D map, not through walls of buttons -------
const ContentUI = require('../js/eu/EUContentUI.js');

test('a single-target card (DIP-04 style) keeps an explicit play button — never auto-submits', () => {
    const decision = { kind: 'play', variants: [{ id: 'relation', label: 'Royal Marriage',
        choices: [{ key: 'realm', label: 'Держава', count: 1, options: ['france', 'castile'] }] }] };
    const html = ContentUI.form(decision, 'playCard', 'inst-1');
    assert.ok(!html.includes('data-content-auto="1"'), 'a map pick does not submit the card — play is explicit only');
    assert.ok(html.includes('type="submit"'), 'the play button is always rendered');
    assert.ok(html.includes('Сыграть карту'), 'the button reads «Сыграть карту»');
    assert.ok(html.includes('data-map-realm="france"'), 'realm options carry map ids');
    assert.ok(html.includes('data-content-target="realm"'), 'the target select is map-wired');
    assert.ok(html.includes('<option value="relation"'), 'the lone variant is the reward');
});

test('realm-keyed variants keep a locate chip that flies to the Realm on the 3D map', () => {
    const decision = { kind: 'play', variants: [
        { id: 'france', realm: 'france', label: 'Идея соседа · Франция', choices: [{ key: 'idea', label: 'Идея', count: 1, options: ['x'] }] },
        { id: 'castile', realm: 'castile', label: 'Идея соседа · Кастилия', choices: [{ key: 'idea', label: 'Идея', count: 1, options: ['y'] }] }] };
    const html = ContentUI.form(decision, 'playCard', 'inst-2');
    assert.ok(html.includes('variant-locate'), 'the locate chip renders');
    assert.ok(html.includes('data-map-kind="realm" data-map-id="france"'), 'the chip names the Realm');
    assert.ok(html.includes('data-content-pick="france"'), 'the pick button still selects the variant');
});

test('diplomacy relations and deals expose their realm targets to the 3D map', () => {
    const view = { you: { seat: 0 }, mats: { 0: { id: 'england', name: 'England' } },
        diplo: { options: { marriage: ['france', 'castile'], alliance: ['france'], combined: ['france'], forge: [] } } };
    const html = ContentUI.relationForms(view);
    assert.ok(html.includes('data-content-form="relations"'), 'the relations form joins the map scanner');
    assert.ok(html.includes('data-content-target="realm"'), 'the realm select is a map target');
    assert.ok(html.includes('data-map-realm="france"'), 'candidates carry map ids');
    assert.ok(html.includes('data-combined="true"'), 'the combined flag survives');
});

test('city inspector distinguishes a route forecast, a conditional levy and an unknown defence', () => {
    setup();
    const game = EUGame3D, levy = {area:'TARGET', units:2, ally:true, contributions:[{name:'Paris',value:3}]};
    game.player = 'england'; game.selectedArmy = null;
    game.view = {phase:'play', movement:[], npr:{localDefence:{france:[levy]}}};
    const inspect = (owner, status = {}) => game._cityDefence('TARGET', owner, status, false, []);
    assert.match(inspect('france'), /Пехота: 2/);
    assert.match(inspect('france'), /Округлите вверх/);
    assert.equal(inspect('england'), '');
    assert.doesNotMatch(inspect('france', {occupiedBy:'castile'}), /Пехота: 2/);
    assert.match(inspect('castile'), /нет расчёта боя/);
    game.view.movement.push({from:'ORIGIN', to:'TARGET', opposition:{forces:[{realm:'france',units:1,npr:true}]}});
    assert.match(inspect('france'), /Пехота: 1/);
    assert.doesNotMatch(inspect('france'), /Пехота: 2/);
});
