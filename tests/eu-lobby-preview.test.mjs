// The lobby's board shows the chosen Scenario's table: Realms not at the table
// are inactive, their capitals carry no seat badge, and the Scenario's closed
// Areas are closed before any server confirms the choice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { loadScripts } from './browser-scripts.mjs';
const require = createRequire(import.meta.url);
const world = require('../js/eu/EUWorld3D.js');

const P = { esc: s => String(s), city: n => n, shield: id => `<svg data-shield="${id}"></svg>`, color: id => id === 'france' ? '#111111' : '#222222', realm: id => id, owner: r => r.owner };

function app() {
    globalThis.EUPresentation = P;
    const w = Object.assign(Object.create(world), { _lobby: true, _preview: null, _previewKey: undefined, _t: (k, f) => f });
    return w;
}

test('a scenario preview greys Realms off the table and keeps the ones playing', () => {
    const w = app();
    assert.equal(w._displayOwner('sweden'), 'sweden', 'no preview: the printed owner');
    w.setScenarioPreview({ realms: ['france', 'castile', 'england', 'austria'], offLimits: ['KAZAN'], seats: { france: { name: 'Вы', bot: false }, austria: { name: 'Бот', bot: true } } });
    assert.equal(w._displayOwner('sweden'), 'inactive');
    assert.equal(w._displayOwner('papalStates'), 'inactive');
    assert.equal(w._displayOwner('france'), 'france');
    assert.equal(w._displayOwner(null), null);
    assert.equal(w.colorForRealm('inactive'), '#8b9388');
    w._lobby = false;
    assert.equal(w._displayOwner('sweden'), 'sweden', 'once the game runs the preview no longer tints anything');
    w._lobby = true;
    w.setScenarioPreview(null);
    assert.equal(w._displayOwner('sweden'), 'sweden');
});

test('the lobby board hides the capitals of Realms that are not at the table instead of dimming them', () => {
    const w = app();
    w.setScenarioPreview({ realms: ['france', 'england'], offLimits: [], seats: { france: { name: 'Вы', bot: false }, england: { name: 'Бот', bot: true } } });
    const classes = new Map();
    const mk = (province, capital) => ({ province, capital, el: { innerHTML: '', style: { setProperty() {} }, classList: { toggle: (c, on) => { classes.set(province + ':' + c, !!on); } }, querySelector() { return null; } } });
    w._labels = [mk('Paris', true), mk('Stockholm', true), mk('Uppsala', false)];
    w._labelRoot = { classList: { toggle() {} } };
    const provinces = [{ name: 'Paris', owner: 'france', area: 'FRANCE' }, { name: 'Stockholm', owner: 'sweden', area: 'SWEDEN' }, { name: 'Uppsala', owner: 'sweden', area: 'SWEDEN' }];
    w._map = { provinces, provinceByName: Object.fromEntries(provinces.map(p => [p.name, p])) };
    w._cityRadii = {}; w._ownerRows = new Map(); w._offLimits = new Set(); w._previewDirty = false; w._previewWasLobby = true;
    w._refreshInfluenceTokens = () => {}; w._syncAreaLabel = () => {};
    w.applyView({ phase: 'lobby', seats: [], mats: {} });
    assert.equal(classes.get('Paris:lobby-hidden'), false);
    assert.equal(classes.get('Stockholm:lobby-hidden'), true, 'an absent Realm shows no capital');
    assert.equal(classes.get('Uppsala:lobby-hidden'), false, 'ordinary towns stay as they were');
});

test('capital labels name the player or the bot sitting on that Realm', () => {
    const w = app();
    const el = { innerHTML: '', classList: { toggle() {} }, querySelector() { return null; } };
    const label = { el, province: 'Paris', capital: true };
    w._syncCityLabel(label, 'france', { seat: { name: 'Anna', bot: false } });
    assert.match(el.innerHTML, /<i class="cb cb-seat" title="Игрок">Anna<\/i>/);
    w._syncCityLabel(label, 'france', { seat: { name: 'Бот', bot: true } });
    assert.match(el.innerHTML, /cb cb-seat bot/);
    w._syncCityLabel(label, null, null);
    assert.doesNotMatch(el.innerHTML, /cb-seat/);
    assert.doesNotMatch(el.innerHTML, /data-shield/, 'an inactive town carries no coat of arms');
});

test('the HUD publishes the chosen scenario roster, bots and closed Areas as the map preview', () => {
    const registry = new Map();
    class El {
        constructor() { this.children = []; this.value = ''; this.dataset = {}; this.style = {}; this.innerHTML = ''; this.textContent = ''; this.hidden = false; this.disabled = false; this.classList = { toggle() {}, add() {}, remove() {} }; }
        get options() { return this.children; }
        appendChild(el) { this.children.push(el); return el; }
        querySelector(sel) { if (!registry.has(sel)) registry.set(sel, new El()); return registry.get(sel); }
        querySelectorAll() { return []; }
        addEventListener() {} setAttribute() {} focus() {} scrollIntoView() {}
    }
    const document = { body: new El(), activeElement: null, createElement: () => new El(), addEventListener() {} };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], { document, EUNet: { code: '', state: 'on' } });
    const hud = env.get('EUHud'); const previews = [];
    hud.init(); hud.onLobby((action, payload) => { if (action === 'preview') previews.push(payload); });
    hud.showLobby(null, false);
    hud._selectScenario('S1-01', false);
    const pv = hud.lobbyPreview();
    assert.equal(pv.scenario, 'S1-01');
    assert.equal(JSON.stringify(pv.realms), JSON.stringify(['france', 'castile', 'england', 'austria']));
    assert.ok(pv.offLimits.includes('KAZAN') && pv.offLimits.includes('EGYPT'), 'S1-01 closes the east and the Levant');
    assert.ok(!pv.realms.includes('sweden') && !pv.realms.includes('papalStates') && !pv.realms.includes('ottomans'));
    assert.ok(previews.some(p => p.scenario === 'S1-01'), 'the app is told whenever the preview changes');
    hud._selectScenario('S2-04', false);
    const nap = hud.lobbyPreview();
    assert.ok(nap.realms.includes('russia'), 'Napoleon: Russia is at the table');
    assert.equal(nap.realms.length, 6);
    hud._selectScenario('S1-06', false);
    assert.ok(hud.lobbyPreview().bots.length >= 1, 'S1-06 seats printed bots');
});
