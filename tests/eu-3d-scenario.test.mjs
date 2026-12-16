// Exercise the actual 3D controller against the same Rules/View modules the
// socket server uses, not just a mock six-seat lobby or a cosmetic selector.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { page } from './eu-page.mjs';
const require = createRequire(import.meta.url);
const game = require('../js/eu/EUGame3D.js');
const bridge = require('../js/eu/EUClient.js');
const REALMS = ['ottomans', 'france', 'castile', 'england', 'austria', 'poland'];
const plain = x => JSON.parse(JSON.stringify(x));

function table(scenario = 'S2-01', realm = 'england', guest = null) {
    const P = page(), R = P.env.get('EURules');
    const state = P.State.create({ scenario, seed: 1444 });
    state.seats.push({ seat: 0, name: 'Alice', realm: null, host: true, ready: false, connected: true });
    if (guest) state.seats.push({ seat: 1, name: 'Boris', realm: null, host: false, ready: false, connected: true });
    globalThis.EUNet = { seat: 0, code: 'TEST' };
    const queue = [], sent = [], notices = [];
    const client = { connected: true, init(cbs) { this.callbacks = cbs; },
        send(cmd) { sent.push(cmd); queue.push(cmd); return true; } };
    const hud = { onAction() {}, onLobby() {}, onCard() {}, onEvent() {}, showLobby() {}, setControls() {},
        setStats() {}, setHand() {}, setEvents() {}, setDrawTaken() {}, setYear() {}, setRealm() {},
        toast(message) { notices.push(message); } };
    const world = { onSelect() {}, applyView() {} };
    game.init({ map: { year: 1444, realms: {}, provinces: [], provinceByName: {} }, world, hud, client });
    const refresh = () => game.applyView(P.View.build(state, 0));
    const command = (cmd, seat = 0) => {
        const res = R.apply(state, cmd, { seat });
        assert.equal(res.ok, true, `${JSON.stringify(cmd)}: ${res.reason}`);
    };
    function pump() {
        let count = 0;
        while (queue.length) {
            assert.ok(count++ < 20, 'no setup intent loop');
            command(queue.shift()); refresh(); refresh(); // duplicate broadcast must be harmless
        }
    }
    const missions = seat => {
        const choice = P.View.build(state, seat).missionChoice;
        const ids = choice.options.slice(-choice.picks).map(m => m.id);
        command({ t: 'pickMissions', ids }, seat); return plain(ids);
    };
    if (scenario) command({ t: 'pickRealm', realm });
    if (guest) { command({ t: 'pickRealm', realm: guest }, 1); missions(1); command({ t: 'setReady', ready: true }, 1); }
    refresh();
    return { P, R, state, queue, sent, notices, client, refresh, command, pump, missions };
}

test('3D bridge creates all 22 imported Book I–III scenarios, never an empty, DD or unknown scenario', () => {
    const requests = [], P = page();
    globalThis.EU_DATA = P.env.get('EU_DATA');
    globalThis.EUNet = { create: (...args) => requests.push(args) };
    bridge.scenario = 'S2-01';
    assert.equal(bridge.createRoom('Alice'), true);
    const ids = EU_DATA.scenarios.scenarios.filter(s => /^S[123]-/.test(s.id)).map(s => s.id);
    assert.equal(ids.length, 22);
    for (const id of ids) assert.equal(bridge.createRoom('Bob', id), true, id);
    for (const bad of ['', 'unknown', 'S1-99', 'S2-99', 'S3-99', 'S4-01', null]) assert.equal(bridge.createRoom('No', bad), false);
    assert.deepEqual(requests, [['Alice', 'S2-01'], ...ids.map(id => ['Bob', id])]);
});

test('real S2-01 startup preserves human mission picks, fills five bots and applies the printed order/setup', () => {
    const t = table();
    game._startCampaign('england'); t.pump();
    assert.equal(t.state.phase, 'lobby');
    assert.equal(t.state.seats.length, 1, 'no bots before the human chooses missions');
    assert.equal(game._pendingStart, null);
    const chosen = t.missions(0); t.refresh();
    game._startCampaign('england'); t.pump();
    assert.equal(t.state.phase, 'play');
    assert.equal(t.state.opts.scenario, 'S2-01'); assert.equal(t.state.opts.maxSeats, 6);
    assert.deepEqual(plain(t.state.seats.map(s => s.realm).sort()), [...REALMS].sort());
    const realmOf = seat => t.state.seats.find(s => s.seat === seat).realm;
    assert.deepEqual(plain(t.state.turn.seating.map(realmOf)), REALMS);
    assert.equal(realmOf(t.state.turn.first), 'ottomans');
    assert.equal(realmOf(t.state.turn.seat), 'ottomans');
    assert.deepEqual(plain(t.state.mats[0].missions.map(m => m.id)), chosen);
    assert.equal(Object.keys(t.state.bots).length, 5);
    assert.equal(t.sent.filter(c => c.t === 'botSeat').length, 5);
    assert.equal(t.sent.filter(c => c.t === 'start').length, 1);
    const ottomans = Object.values(t.state.mats).find(m => m.id === 'ottomans');
    assert.equal(ottomans.ruler.name, 'Mehmed II Osmanlı', 'the 1444 Setup Card 006-1 named by S2-01');
    assert.equal(ottomans.towns.length, 13);
    assert.ok(ottomans.claims.includes('MACEDONIA & THRACE'));
    const poland = Object.values(t.state.mats).find(m => m.id === 'poland');
    assert.equal(poland.interregnum, true);
    assert.ok(poland.marriages.includes('lithuania'));
    const view = t.P.View.build(t.state, 0);
    assert.equal(view.scenarioLobby.offLimitsAreas.length, 23);
    assert.equal(view.scenarioLobby.firstPlayer, 'ottomans');
    assert.equal(view.scenarioLobby.startYear, 1444);
    assert.equal(view.missionChoice, null, 'lobby choices are no longer exposed in play');
});

test('real network startup retains the guest and fills only four genuinely empty places', () => {
    const t = table('S2-01', 'castile', 'france');
    const guestBefore = plain(t.state.seats[1]);
    const guestPicks = plain(t.state.missionPicks[1]);
    t.missions(0); t.refresh();
    game._startCampaign('castile'); t.pump();
    assert.equal(t.state.phase, 'play');
    assert.deepEqual(plain(t.state.seats[1]), guestBefore);
    assert.deepEqual(plain(t.state.mats[1].missions.map(m => m.id)), guestPicks);
    assert.equal(Object.keys(t.state.bots).length, 4);
    assert.ok(t.sent.filter(c => c.t === 'botSeat').every(c => c.seat >= 2 && c.realm !== 'france'));
    assert.equal(t.state.mats[1].bot, undefined);
});

test('a pre-existing generic room is explicitly converted to S2-01 before mission selection or setup', () => {
    const t = table('');
    assert.equal(t.state.opts.maxSeats, 4);
    game._startCampaign('england'); t.pump();
    assert.deepEqual(t.sent.map(c => c.t), ['setScenario', 'pickRealm']);
    assert.equal(t.state.opts.scenario, 'S2-01'); assert.equal(t.state.opts.maxSeats, 6);
    assert.equal(t.state.phase, 'lobby');
    assert.equal(t.P.View.build(t.state, 0).missionChoice.picks, 2);
    t.missions(0); t.refresh();
    game._startCampaign('england'); t.pump();
    assert.equal(t.state.phase, 'play'); assert.equal(t.state.seats.length, 6);
});
