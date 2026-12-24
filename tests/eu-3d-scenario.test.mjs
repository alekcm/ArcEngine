// Exercise the actual 3D controller against the same Rules/View modules the
// socket server uses, not just a mock six-seat lobby or a cosmetic selector.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { page } from './eu-page.mjs';
import { loadScripts } from './browser-scripts.mjs';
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
    const emptyMap = year => ({ year, realms: {}, provinces: [], provinceByName: {} });
    globalThis.EUMap = { build: emptyMap };
    game.init({ map: emptyMap(P.env.get('EUGeography').year(state)), world, hud, client });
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

test('3D bridge creates all 32 imported Book I–IV scenarios, never an empty, DD or unknown scenario', () => {
    const requests = [], P = page();
    globalThis.EU_DATA = P.env.get('EU_DATA');
    globalThis.EUNet = { create: (...args) => requests.push(args) };
    bridge.scenario = 'S2-01';
    assert.equal(bridge.createRoom('Alice'), true);
    const ids = EU_DATA.scenarios.scenarios.filter(s => /^S[1-4]-/.test(s.id)).map(s => s.id);
    assert.equal(ids.length, 32);
    for (const id of ids) assert.equal(bridge.createRoom('Bob', id), true, id);
    for (const bad of ['', 'unknown', 'S1-99', 'S2-99', 'S3-99', 'S4-99', null]) assert.equal(bridge.createRoom('No', bad), false);
    assert.deepEqual(requests, [['Alice', 'S2-01'], ...ids.map(id => ['Bob', id])]);
});

test('real S2-01 startup preserves human mission picks, fills five bots and applies the printed order/setup', () => {
    const t = table();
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

test('S1-06 starts with the selected three-bot variant', () => {
    const t = table('S1-06', 'brandenburg');
    game._startCampaign('brandenburg', 'S1-06', true, ['3-bots']); t.pump();
    assert.equal(t.state.phase, 'play', t.notices.join('; '));
    assert.deepEqual(plain(t.state.opts.variants), ['3-bots']);
    assert.equal(t.state.seats[0].realm, 'brandenburg');
    assert.deepEqual(plain(Object.values(t.state.bots).map(b => b.realm).sort()), ['austria', 'denmark', 'poland']);
    assert.equal(t.sent.filter(c => c.t === 'setVariants').length, 1);
    assert.equal(t.sent.filter(c => c.t === 'start').length, 1);
});

test('all scenario variants are acknowledged by the real view and startup controller', () => {
    const P = page(), scenarios = P.env.get('EU_DATA').scenarios.scenarios;
    let checked = 0;
    for (const sc of scenarios.filter(s => /^S[1-4]-/.test(s.id))) {
        for (const variant of sc.variants || []) {
            const probe = P.State.create({ scenario: sc.id, seed: 1 });
            probe.seats.push({ seat: 0, realm: null, host: true, ready: false, name: 'host', connected: true });
            const result = P.env.get('EURules').apply(probe, { t: 'setVariants', ids: [variant.id] }, { seat: 0 });
            assert.equal(result.ok, true, `${sc.id}/${variant.id}: ${result.reason}`);
            const active = P.env.get('EURules').tableScenario(probe);
            const realm = sc.realms.find(r => active.realms.includes(r)
                && !(sc.requiredBots || []).includes(r) && !(active.requiredBots || []).includes(r));
            if (!realm) continue; // variant replaces every human realm
            const T = table(sc.id, realm);
            T.refresh();
            game._startCampaign(realm, sc.id, false, [variant.id]); T.pump();
            assert.equal(game._pendingStart, null, `${sc.id}/${variant.id}: setup stalled`);
            assert.deepEqual(plain(T.P.View.build(T.state, 0).opts.variants), [variant.id], `${sc.id}/${variant.id}`);
            assert.equal(T.state.seats[0].realm, realm);
            assert.ok(active.realms.includes(realm));
            checked++;
        }
    }
    assert.ok(checked > 20, `only ${checked} variants checked`);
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
    assert.deepEqual(t.sent.map(c => c.t).slice(0, 2), ['setScenario', 'pickRealm']);
    assert.equal(t.state.opts.scenario, 'S2-01'); assert.equal(t.state.opts.maxSeats, 6);
    assert.equal(t.state.phase, 'play', 'Missions are chosen at the table, not before the start');
    assert.equal(t.state.seats.length, 6);
    const choice = t.P.View.build(t.state, 0).missionChoice;
    assert.equal(choice.picks, 2); assert.equal(choice.inGame, true);
    assert.equal(t.state.mats[0].missionsPending, 2);
    assert.ok(Object.values(t.state.mats).filter(m => m.id !== 'england').every(m => m.missions.length === 2), 'bots took theirs');
});

test('the lobby camera frames the open European board only: no distant boards, no closed Areas', () => {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js', 'js/eu/EUCardArt.js', 'js/eu/EUPresentation.js', 'js/eu/EUMap.js']);
    const EUMap = env.get('EUMap'), EU_DATA = env.get('EU_DATA');
    const calls = [];
    const world = { onSelect() {}, applyView() {}, fitPoints(points) { calls.push(points); return null; }, focus() {}, project: null };
    const hud = { onAction() {}, onLobby() {}, onCard() {}, onEvent() {}, showLobby() {}, setControls() {}, toast() {} };
    for (const id of ['S1-00', 'S1-06', 'S2-04', 'S4-01']) {
        const sc = EU_DATA.scenarios.scenarios.find(s => s.id === id);
        const map = EUMap.build(sc.edition === '1618' ? 1618 : 1444);
        game.init({ map, world, hud, client: { connected: true, init() {}, send() { return true; } } });
        game._lobbyFrameKey = id;
        calls.length = 0;
        game._frameLobbyScenario(sc.realms, sc.offLimitsAreas || [], null);
        assert.ok(calls.length, `${id}: the camera was pointed`);
        const pts = calls[0], closed = new Set(sc.offLimitsAreas || []);
        const byXZ = new Map(map.provinces.map(p => [p.x + ':' + p.z, p]));
        const used = pts.map(([x, z]) => byXZ.get(x + ':' + z)).filter(Boolean);
        assert.equal(used.length, pts.length, `${id}: every framed point is a Province`);
        assert.ok(used.every(p => p.board === 'europe'), `${id}: no distant board in the frame`);
        assert.ok(used.every(p => !closed.has(p.area)), `${id}: no closed Area in the frame`);
        const open = map.provinces.filter(p => p.board === 'europe' && !closed.has(p.area));
        assert.equal(used.length, open.length, `${id}: the whole open European board is framed`);
    }
});

test('two people swap Realms in the lobby: drop, pick, pick — no third command needed', () => {
    const P = page(), R = P.env.get('EURules');
    const state = P.State.create({ scenario: 'S2-01', seed: 1 });
    state.seats.push({ seat: 0, name: 'Alice', realm: null, host: true, ready: false, connected: true });
    state.seats.push({ seat: 1, name: 'Boris', realm: null, host: false, ready: false, connected: true });
    const ok = (cmd, seat) => { const r = R.apply(state, cmd, { seat }); assert.equal(r.ok, true, `${cmd.t}: ${r.reason}`); return r; };
    ok({ t: 'pickRealm', realm: 'france' }, 0); ok({ t: 'pickRealm', realm: 'england' }, 1);
    assert.equal(R.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 1 }).ok, false, 'France is held');
    ok({ t: 'dropRealm' }, 0);
    assert.equal(state.seats[0].realm, null); assert.equal(state.realms.france, undefined);
    ok({ t: 'pickRealm', realm: 'france' }, 1); ok({ t: 'pickRealm', realm: 'england' }, 0);
    assert.equal(state.seats[0].realm, 'england'); assert.equal(state.seats[1].realm, 'france');
    assert.equal(state.realms.france.seat, 1); assert.equal(state.realms.england.seat, 0);
    assert.equal(P.env.get('EUView').ACTIONS.player.includes('dropRealm'), true);
});

test('lobby board clicks: roster capital picks the Realm, DNPR capital toggles the minor faction', () => {
    const toggled = [], chosen = [], toasts = [];
    const hud = {
        _chooseRealm: id => chosen.push(id), _dropRealm: () => chosen.push('drop'),
        _toggleDnpr: id => toggled.push(id),
        _dnprListNow: [{ realm: 'portugal' }, { realm: 'denmark' }],
        _realmChoice: null,
        lobbyPreview: () => ({ realms: ['france'], dnprs: ['denmark'], bots: [] }),
        toast: m => toasts.push(m),
    };
    const ctx = Object.create(game);
    ctx.hud = hud;
    ctx.view = { phase: 'lobby', seats: [{ seat: 0, you: true, host: true, realm: null, connected: true }] };
    ctx.world = null;
    ctx.map = { provinceByName: {
        Paris: { name: 'Paris', owner: 'france' },
        Lisboa: { name: 'Lisboa', owner: 'portugal' },
        København: { name: 'København', owner: 'denmark' },
        Madrid: { name: 'Madrid', owner: 'spain' },
    } };
    assert.equal(ctx._lobbyPickFromBoard({ kind: 'province', name: 'Paris' }), true);
    assert.deepEqual(chosen, ['france'], 'roster capital click picks the Realm');
    assert.equal(ctx._lobbyPickFromBoard({ kind: 'province', name: 'København' }), true);
    assert.deepEqual(toggled, ['denmark'], 'ticked DNPR capital toggles it off');
    assert.equal(ctx._lobbyPickFromBoard({ kind: 'province', name: 'Lisboa' }), true);
    assert.deepEqual(toggled, ['denmark', 'portugal'], 'unticked DNPR capital toggles it on');
    assert.equal(ctx._lobbyPickFromBoard({ kind: 'province', name: 'Madrid' }), true);
    assert.equal(toasts.length, 1, 'a Realm outside the scenario still only toasts');
    // A guest (not host) cannot flip DNPRs from the board, like the grid.
    ctx.view = { phase: 'lobby', seats: [{ seat: 1, you: true, host: false, realm: null, connected: true }] };
    assert.equal(ctx._lobbyPickFromBoard({ kind: 'province', name: 'Lisboa' }), true);
    assert.deepEqual(toggled, ['denmark', 'portugal'], 'guest board click does not toggle');
});
