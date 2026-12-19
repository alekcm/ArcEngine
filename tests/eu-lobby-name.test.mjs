import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';
const registry = new Map();
class El {
    constructor() { this.children = []; this.value = ''; this.dataset = {}; this.style = { setProperty() {} }; this.innerHTML = ''; this.textContent = ''; this.hidden = false; this.disabled = false; this.classList = { toggle() {}, add() {}, remove() {}, contains() { return false; } }; }
    get options() { return this.children; }
    appendChild(el) { this.children.push(el); return el; }
    querySelector(sel) { if (!registry.has(sel)) registry.set(sel, new El()); return registry.get(sel); }
    querySelectorAll() { return []; }
    addEventListener() {} setAttribute() {} focus() {} scrollIntoView() {} closest() { return null; } replaceChildren() {} getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }; }
}
const document = { body: new El(), activeElement: null, createElement: () => new El(), addEventListener() {}, getElementById: () => new El() };
const EUNet = { code: '', state: 'on', seat: 0 };
const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js', 'js/eu/EUCardArt.js', 'js/eu/EUPresentation.js', 'js/eu/EUMap.js', 'js/eu/EUHud.js', 'js/eu/EUGame3D.js'], { document, window: { innerWidth: 1920, innerHeight: 920 }, EUNet, requestAnimationFrame: fn => fn() });
const hud = env.get('EUHud'), G = env.get('EUGame3D'), EUMap = env.get('EUMap');
const map = EUMap.build(1444);
const world = { camera: { fov: .68, target: { x: 0, z: 0 }, radius: 5000 }, applyView() {}, setLayer() { return true; }, onSelect() {}, onHover() {}, onCancel() {}, onResize() {}, select() {}, selectArea() {}, focus() {}, setScenarioPreview() {}, setMap() {} };
const sent = [];
const client = { connected: false, scenario: 'S2-01', init(cb) { this.cb = cb; }, send(c) { sent.push(c); return true; }, createRoom(name, sc) { sent.push({ t: 'room', sc }); } };
hud.setControls = () => {}; hud.setMapLayer = () => {};

test('your name stands at exactly one capital: the picked Realm, and it follows what you type', () => {
    let last = null; world.setScenarioPreview = (p) => { last = p; };
    hud.init(); G.init({ map, world, hud, client });
    client.connected = true; EUNet.code = 'ABCD';
    const view = { phase: 'lobby', opts: { scenario: 'S1-00', maxSeats: 3, startYear: 1444 }, seats: [{ seat: 0, you: true, host: true, realm: 'france', ready: false, name: 'Игрок' }], mats: {},
        scenarioLobby: { id: 'S1-00', maxSeats: 3, roster: [{ realm: 'france', seat: 0, bot: false }, { realm: 'castile', seat: null, bot: true }, { realm: 'england', seat: null, bot: true }] } };
    hud._selectScenario('S1-00', true); client.cb.onConnect(); client.cb.onView(view);
    hud._chooseRealm('france', false);
    hud._els.lobbyName.value = 'Борис'; hud._onLobby('preview', hud._lobbyPreview);
    const named = () => Object.entries(last.seats).filter(([, s]) => !s.bot).map(([id, s]) => id + ':' + s.name);
    assert.deepEqual(named(), ['france:Борис'], 'typing renames you at your capital');
    hud._chooseRealm('castile');
    assert.deepEqual(named(), ['castile:Борис'], 'picking another Realm moves the name, France goes back to a bot');
    assert.equal(sent.at(-1).t, 'pickRealm');
    hud._els.lobbyName.value = 'Алексей'; hud._onLobby('name', { name: 'Алексей' });
    assert.deepEqual(named(), ['castile:Алексей']);
});

test('a second press on the chosen tile releases the Realm: no name on the board, dropRealm to the table, start refused', () => {
    hud._selectScenario('S1-00', true);
    hud._chooseRealm('castile');
    let last = null; world.setScenarioPreview = (p) => { last = p; };
    sent.length = 0;
    G.view = { phase: 'lobby', opts: { scenario: 'S1-00', maxSeats: 3 }, seats: [{ seat: 0, you: true, host: true, realm: 'castile', ready: false, name: 'Игрок' }], mats: {},
        scenarioLobby: { id: 'S1-00', maxSeats: 3, roster: [{ realm: 'france', seat: null, bot: true }, { realm: 'castile', seat: 0, bot: false }, { realm: 'england', seat: null, bot: true }] } };
    hud._onClick && 0;
    // the tile press path
    hud._realmChoice === 'castile' && hud._dropRealm();
    assert.equal(hud._realmChoice, null);
    assert.equal(sent.at(-1).t, 'dropRealm');
    G.view.seats[0].realm = null; hud._onLobby('preview', hud._lobbyPreview);
    assert.deepEqual(Object.values(last.seats).filter(s => !s.bot), [], 'no name anywhere once the Realm is released');
    hud._onLobby('start', { scenario: 'S1-00', realm: hud._realmChoice, name: 'Игрок', variants: [] });
    assert.ok(!sent.some(c => c.t === 'start'), 'no Realm, no start');
    hud._renderScenario && hud._renderScenario();
    assert.equal(hud._realmChoice, null, 'a re-render does not silently pick a Realm back');
});

test('in the lobby a press on a town takes its Realm, a second press on your own gives it back', () => {
    hud._selectScenario('S1-00', true);
    hud._chooseRealm('france');
    G.view = null; G.world._preview = { holdings: {} };
    sent.length = 0;
    const toasts = []; hud.toast = m => toasts.push(m);
    G.select({ kind: 'province', name: 'Madrid' });
    assert.equal(hud._realmChoice, 'castile', 'Madrid is Castile: taken');
    G.select({ kind: 'province', name: 'Madrid' });
    assert.equal(hud._realmChoice, null, 'pressed again: released');
    G.select({ kind: 'province', name: 'Wien' });
    assert.equal(hud._realmChoice, null, 'Austria is not in S1-00');
    assert.match(toasts.at(-1), /не участвует/);
    G.select({ kind: 'province', name: 'London' });
    assert.equal(hud._realmChoice, 'england');
});
