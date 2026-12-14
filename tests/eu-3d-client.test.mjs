import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const EU_DATA = { realms: { realms: [
    { id: 'england', setup: { provinces: [{ name: 'London' }] } },
    { id: 'france', setup: { provinces: [{ name: 'Paris' }] } },
    { id: 'castile', setup: { provinces: [{ name: 'Toledo' }] } },
] } };
globalThis.EU_DATA = EU_DATA;
globalThis.EUNet = { seat: 0, code: 'TEST' };
const EUGame3D = require('../js/eu/EUGame3D.js');

function setup() {
    const sent = [], calls = { views: [], stats: [], controls: [], toasts: [], moveTargets: [], enabled: [], cards: null, rooms: [] };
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
        onSelect() {}, select() {}, focus() {}, showMoveTargets: names => calls.moveTargets.push(names),
    };
    const hud = {
        onAction() {}, onLobby() {}, onCard(cb) { calls.cards = cb; }, onEvent() {}, showLobby() {}, setControls: x => calls.controls.push(x),
        setStats: x => calls.stats.push(x), setHand() {}, setEvents() {}, setDrawTaken() {}, setYear() {},
        setRealm() {}, showInfo() {}, setModeButton() {}, setActionEnabled: (action, enabled) => calls.enabled.push({ action, enabled }), toast: x => calls.toasts.push(x),
    };
    const client = {
        connected: true,
        init: callbacks => { client.callbacks = callbacks; },
        send: cmd => { sent.push(cmd); return true; },
        createRoom(name) { calls.rooms.push(name); },
    };
    EUGame3D.init({ map, world, hud, client });
    return { map, world, hud, client, sent, calls };
}

test('3D host creates a real lobby with server-seated bot realms and starts through intents', () => {
    const c = setup();
    EUNet.seat = 0;
    EUGame3D.view = {
        phase: 'lobby', opts: { maxSeats: 3 }, seats: [{ seat: 0, you: true, host: true, realm: null }],
        scenarioLobby: null,
    };
    EUGame3D._startCampaign('england');
    assert.deepEqual(c.sent.map(x => x.t), ['pickRealm', 'botSeat', 'botSeat', 'setReady', 'start']);
    assert.deepEqual(c.sent.slice(1, 3).map(x => x.realm), ['france', 'castile']);
    assert.equal(c.sent.at(-1).t, 'start');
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
        action: { events: { '0': 1 } }, events: { perRound: 1 },
        income: { collected: false }, hand: [],
    };
    EUGame3D.applyView(view);
    assert.equal(c.calls.views.at(-1), view);
    assert.equal(c.calls.stats.at(-1).ducats, 80);
    assert.equal(c.calls.stats.at(-1).army, 2);
    EUGame3D.action('end');
    EUGame3D.selected = 'London';
    EUGame3D.action('build');
    EUGame3D.selectedArmy = { area: 'South England', province: 'London' };
    EUGame3D.moveMode = true;
    EUGame3D.select({ kind: 'province', name: 'Paris' });
    assert.deepEqual(c.sent.map(x => x.t), ['endTurn', 'recruit', 'move']);
    assert.deepEqual(c.sent[1].lines, [{ type: 'infantry', where: 'South England', count: 1 }]);
    assert.deepEqual({ from: c.sent[2].from, to: c.sent[2].to }, { from: 'South England', to: 'Ile de France' });
});

test('march mode never silently picks the first of several armies', () => {
    const c = setup();
    EUNet.seat = 0;
    EUGame3D.player = 'england';
    EUGame3D.playerSeat = 0;
    EUGame3D.selectedArmy = null;
    EUGame3D.moveMode = false;
    EUGame3D.view = {
        turn: { phase: 'action', seat: 0 },
        sieges: { armies: [
            { mine: true, where: 'South England', realm: 'england' },
            { mine: true, where: 'Ile de France', realm: 'england' },
        ] },
    };
    EUGame3D.action('move');
    assert.equal(EUGame3D.moveMode, true);
    assert.equal(EUGame3D.selectedArmy, null);
    assert.match(c.calls.toasts.at(-1), /Щёлкните по своему войску/);
    assert.deepEqual(c.sent, []);
    assert.deepEqual(c.calls.moveTargets.at(-1), []);
});


test('one-click campaign waits for the authoritative room before sending setup intents', () => {
    const c = setup(); c.client.connected = false;
    EUGame3D.view = null;
    EUGame3D.lobbyAction('start', { realm: 'england', name: 'Alice' });
    assert.deepEqual(c.calls.rooms, ['Alice']);
    assert.deepEqual(c.sent, []);
    c.client.connected = true;
    EUGame3D.applyView({ phase: 'lobby', opts: { maxSeats: 3 },
        seats: [{ seat: 0, you: true, host: true, realm: null }] });
    assert.deepEqual(c.sent.map(x => x.t), ['pickRealm', 'botSeat', 'botSeat', 'setReady', 'start']);
    assert.equal(EUGame3D._pendingStart, null);
});

test('starting a network table leaves human seats and their realms intact', () => {
    const c = setup();
    EUGame3D.view = { phase: 'lobby', opts: { maxSeats: 3 }, seats: [
        { seat: 0, you: true, host: true, realm: 'england' },
        { seat: 1, you: false, host: false, realm: 'france' },
    ] };
    EUGame3D._startCampaign('england');
    assert.deepEqual(c.sent.filter(cmd => cmd.t === 'botSeat'), [
        { t: 'botSeat', seat: 2, realm: 'castile', level: 'easy' },
    ]);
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
    assert.deepEqual(c.sent, [{ t: 'botTurn' }]);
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
