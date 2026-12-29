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

test('the lobby board hides the towns of Realms that are not at the table instead of dimming them', () => {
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
    assert.equal(classes.get('Uppsala:lobby-hidden'), true, 'towns of an absent Realm are unnamed too');
});

test('capital labels name the player or the bot sitting on that Realm', () => {
    const w = app();
    // Who sits on a capital is an HTML plaque over the town (lobby only,
    // readable at the schematic zoom); the label itself carries the Realm's
    // coat, and an inactive town carries neither.
    const provinces = [
        { name: 'Paris', owner: 'france', area: 'FRANCE', board: 'europe', capital: true, size: 1 },
        { name: 'Stockholm', owner: 'sweden', area: 'SWEDEN', board: 'europe', capital: true, size: 1 }];
    w._map = { realms: {}, provinces, provinceByName: Object.fromEntries(provinces.map(p => [p.name, p])) };
    const live = globalThis.document;
    const made = [];
    globalThis.document = { createElement: () => ({ className: '', textContent: '', style: {}, classList: { toggle() {} }, addEventListener() {}, remove() {} }) };
    w._labelRoot = { appendChild: el => made.push(el) };
    try {
        w.setScenarioPreview({ realms: ['france'], offLimits: [], seats: { france: { name: 'Anna', bot: false } } });
        assert.equal(made.length, 1, 'the seat signature is a plaque on the label root');
        assert.equal(made[0].textContent, 'Anna');
        assert.equal(made[0].className, 'seat-sig');
        // A bot signs the same plaque with the bot tag.
        w.setScenarioPreview({ realms: ['france'], offLimits: [], seats: { france: { name: 'Бот', bot: true } } });
        assert.match(made[made.length - 1].className, /seat-sig bot/);
        // The label still names the Realm by its coat of arms…
        const el = { innerHTML: '', classList: { toggle() {} }, querySelector() { return null; } };
        const label = { el, province: 'Paris', capital: true };
        w._syncCityLabel(label, 'france', null);
        assert.match(el.innerHTML, /data-shield="france"/);
        // …and dropping the preview takes the plaque and the coat away.
        w.setScenarioPreview(null);
        assert.equal(w._seatLabels.size, 0, 'an inactive town carries no seat signature');
        w._syncCityLabel(label, null, null);
        assert.doesNotMatch(el.innerHTML, /data-shield/, 'an inactive town carries no coat of arms');
    } finally {
        if (live) globalThis.document = live; else delete globalThis.document;
    }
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
    // The empty lobby clears the map with a null preview; every chosen
    // Scenario still announces itself.
    assert.ok(previews.some(p => p && p.scenario === 'S1-01'), 'the app is told whenever the preview changes');
    hud._selectScenario('S2-04', false);
    const nap = hud.lobbyPreview();
    assert.ok(nap.realms.includes('russia'), 'Napoleon: Russia is at the table');
    assert.equal(nap.realms.length, 6);
    hud._selectScenario('S1-06', false);
    assert.ok(hud.lobbyPreview().bots.length >= 1, 'S1-06 seats printed bots');
});

test('a Realm whose card deals it another owner\u2019s atlas lands is shown on those lands (Persia on 1444, Netherlands options)', () => {
    const w = app();
    w.setScenarioPreview({ realms: ['persia', 'netherlands'], offLimits: [], seats: {}, holdings: { Tabriz: 'persia', Amsterdam: 'netherlands' } });
    assert.equal(w._displayOwnerOf('Tabriz', 'qara-qoyunlu'), 'persia', 'the setup card wins over the atlas owner');
    assert.equal(w._displayOwnerOf('Baghdad', 'qara-qoyunlu'), 'inactive', 'lands outside the card stay inactive');
    assert.equal(w._displayOwnerOf('Amsterdam', 'holland'), 'netherlands');
    w._lobby = false;
    assert.equal(w._displayOwnerOf('Tabriz', 'qara-qoyunlu'), 'qara-qoyunlu', 'the game board shows the real owner');
});

test('the lobby camera fits the theatre into the window between the panels (projection-free fallback)', () => {
    const w = app();
    w.camera = { fov: .68, lowerRadiusLimit: 700, upperRadiusLimit: 29000 };
    w.engine = { getRenderingCanvas: () => ({ clientWidth: 1920, clientHeight: 920 }), getRenderWidth: () => 1920, getRenderHeight: () => 920 };
    const pose = w.fitPoints([[-1500, 2000], [1500, 4000]], { left: 600, top: 46, right: 1418, bottom: 874 }, .5);
    assert.ok(pose && pose.radius > 700 && pose.radius < 29000);
    // The free window sits right of the screen centre, so the target moves left of the theatre's centre.
    assert.ok(pose.x < 0, 'target west of the theatre centre: ' + pose.x);
    assert.equal(w.fitPoints([], { left: 0, top: 0, right: 100, bottom: 100 }), null);
});

test('every Realm at the table gets a named town in the lobby, capital symbol or not, at any lobby zoom', () => {
    const w = app();
    w._map = { realms: { poland: { capitalArea: 'MAZOVIA & MALOPOLSKA' }, england: { capitalArea: 'WALES & WESSEX' } }, provinceByName: {}, provinces: [
        { name: 'London', owner: 'england', area: 'WALES & WESSEX', board: 'europe', capital: true, size: 1 },
        { name: 'Kraków', owner: 'poland', area: 'MAZOVIA & MALOPOLSKA', board: 'europe', capital: false, size: 1 },
        { name: 'Lublin', owner: 'poland', area: 'MAZOVIA & MALOPOLSKA', board: 'europe', capital: false, size: 0 },
        { name: 'Paris', owner: 'france', area: 'SEINE', board: 'europe', capital: true, size: 1 }] };
    for (const p of w._map.provinces) w._map.provinceByName[p.name] = p;
    w.setScenarioPreview({ realms: ['poland', 'england'], offLimits: [], seats: {} });
    assert.deepEqual([...w._preview.capitals].sort(), ['Kraków', 'London']);
    const mk = (name, capital) => ({ province: name, capital, x: 0, z: 0, y: 57, el: { hidden: false, textContent: name, style: {}, classList: { toggle() {}, has: () => false } } });
    const krk = mk('Kraków', false), lon = mk('London', true), par = mk('Paris', true);
    Object.assign(w, { engine: { getRenderWidth: () => 1600, getRenderHeight: () => 1000 }, camera: { alpha: 0, beta: .5, radius: 8300, fov: .68, target: { x: 0, y: 0, z: 0 } },
        _labelRoot: { clientWidth: 1600, clientHeight: 1000 }, _labels: [krk, lon, par], _tokens: [], _moving: [], _moveNames: new Set(), _labelsOn: true,
        _selection: null, _selectionArea: null, _hoverName: null, _schematic: true, _layer: 'political', _lastPose: '', _ownerRows: new Map() });
    let i = 0; w.project = () => ({ x: 300 + 200 * (i++ % 3), y: 400, visible: true });
    w._updateLabels();
    assert.equal(krk.el.hidden, false, 'Kraków is named though Poland has no capital symbol and the camera is far out');
    assert.equal(lon.el.hidden, false, 'London is named');
    assert.equal(par.el.hidden, true, 'France is not at the table: Paris is not named');
});

test('NPR Manpower badge updates and disappears alongside other city statuses', () => {
    const w = app();
    P.icon = glyph => `<svg data-icon="${glyph}"></svg>`;
    const el = {innerHTML:'', classList:{toggle(){}}, querySelector(){return null;}};
    const label = {el, province:'Poznań'};
    w._syncCityLabel(label, 'poland', {nprManpower:1});
    assert.match(el.innerHTML, /cb-npr-manpower/);
    assert.match(el.innerHTML, /\+1<svg data-icon="reserve"/);
    assert.match(el.innerHTML, /Жетон \+1/);
    w._syncCityLabel(label, 'poland', {nprManpower:2, unrest:true});
    assert.match(el.innerHTML, /\+2<svg/);
    assert.match(el.innerHTML, /cb-unrest/);
    assert.match(el.innerHTML, /cb-fire/);
    assert.match(el.innerHTML, /data-icon="flame"/);
    w._syncCityLabel(label, 'poland', null);
    assert.doesNotMatch(el.innerHTML, /cb-npr-manpower/);
});

test('the map places the NPR Manpower badge only on the cities supplied by the view', () => {
    const w = app(); P.icon = glyph => `<svg data-icon="${glyph}"></svg>`;
    const mk = province => ({province, area:'WIELKOPOLSKA', el:{innerHTML:'', style:{setProperty(){}}, classList:{toggle(){}}, querySelector(){return null;}}});
    const labels = [mk('Poznań'),mk('Kalisz')];
    w._labels = labels; w._labelRoot = {classList:{toggle(){}}};
    const provinces = labels.map(l => ({name:l.province,owner:'poland',area:l.area}));
    w._map = {provinces,provinceByName:Object.fromEntries(provinces.map(p => [p.name,p]))};
    w._cityRadii = {}; w._ownerRows = new Map(); w._offLimits = new Set(); w._previewDirty=false; w._previewWasLobby=false;
    w._refreshInfluenceTokens=()=>{}; w._syncAreaLabel=()=>{};
    w.applyView({phase:'play',seats:[],mats:{},nprManpower:{'Poznań':1}});
    assert.match(labels[0].el.innerHTML, /cb-npr-manpower/);
    assert.doesNotMatch(labels[1].el.innerHTML, /cb-npr-manpower/);
    w.applyView({phase:'play',seats:[],mats:{},nprManpower:{Kalisz:1}});
    assert.doesNotMatch(labels[0].el.innerHTML, /cb-npr-manpower/);
    assert.match(labels[1].el.innerHTML, /cb-npr-manpower/);
});

test('gold and NPR manpower become separate offset 3D city coin meshes and disappear with their state', () => {
    const w = app(), previous = globalThis.BABYLON, previousLabels = globalThis.EUBoardLabels, meshes = [];
    globalThis.BABYLON = { Vector4: class { constructor() {} }, MeshBuilder: { CreateCylinder(name, options) {
        const mesh = { name, options, position: { set(x,y,z) { this.x=x; this.y=y; this.z=z; } },
            scaling: { set() {} }, rotation: { z: 0, y: 0 }, setEnabled() {}, dispose() { this.disposed = true; } };
        meshes.push(mesh); return mesh;
    } } };
    globalThis.EUBoardLabels = { labels: [{ province: 'Rudohori', status: { nprManpower: true } }] };
    try {
        const prov = { name: 'Rudohori', x: 12, z: 18, gold: true };
        w._map = { provinces: [prov], provinceByName: { Rudohori: prov } };
        w._cityRadii = { Rudohori: 10 }; w._portTokens = { Rudohori: { position: { x: 22, z: 18 } } };
        w._resourceTokens = new Map(); w._materials = {}; w._tiles = {}; w.scene = {};
        w._mat = () => ({}); w._resourceTokenMaterial = kind => ({ kind });
        w._syncCityResourceTokens({ nprManpower: { Rudohori: 2 } });
        assert.deepEqual([...w._resourceTokens.keys()].sort(), ['Rudohori|gold', 'Rudohori|manpower']);
        const gold = w._resourceTokens.get('Rudohori|gold'), power = w._resourceTokens.get('Rudohori|manpower');
        // Each coin is pickable as its own province, never as a bare disc.
        assert.equal(gold.isPickable, true); assert.equal(power.isPickable, true);
        assert.ok(Math.hypot(gold.position.x - power.position.x, gold.position.z - power.position.z) > gold.options.diameter,
            'coins remain separated from one another and the port token');
        w._syncCityResourceTokens({ nprManpower: {} });
        assert.deepEqual([...w._resourceTokens.keys()], ['Rudohori|gold']);
        assert.equal(power.disposed, true);
    } finally {
        if (previous === undefined) delete globalThis.BABYLON; else globalThis.BABYLON = previous;
        if (previousLabels === undefined) delete globalThis.EUBoardLabels; else globalThis.EUBoardLabels = previousLabels;
    }
});

test('distant gold and manpower coins ride the city overview root and shrink with it', () => {
    const w = app(), previous = globalThis.BABYLON, previousLabels = globalThis.EUBoardLabels, meshes = [];
    globalThis.BABYLON = { Vector4: class { constructor() {} }, MeshBuilder: { CreateCylinder(name, options) {
        const mesh = { name, options, position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
            scaling: { set() {} }, rotation: { z: 0, y: 0 }, setEnabled() {}, dispose() { this.disposed = true; }, parent: null };
        meshes.push(mesh); return mesh;
    } } };
    globalThis.EUBoardLabels = { labels: [{ province: 'Rudohori', status: {} }] };
    try {
        const prov = { name: 'Rudohori', x: 12, z: 18, gold: true, board: 'india' };
        w._map = { provinces: [prov], provinceByName: { Rudohori: prov } };
        w._cityRadii = { Rudohori: 10 }; w._portTokens = {}; w._tiles = {}; w._schematic = false;
        w._resourceTokens = new Map(); w._materials = {}; w.scene = {};
        w._mat = () => ({}); w._resourceTokenMaterial = kind => ({ kind });
        const root = { position: { x: 12, y: 39, z: 18 }, scaling: { set() {} } };
        w._distantOverviewCities = { Rudohori: { root, radius: 70, visible: true, zoomFactor: 7 } };
        w._syncCityResourceTokens({});
        const gold = w._resourceTokens.get('Rudohori|gold');
        assert.equal(gold.parent, root, 'the coin is a child of the city root, not a world-space cylinder');
        const offset = Math.hypot(gold.position.x, gold.position.z);
        assert.ok(Math.abs(offset - 70 * .65) < 1e-9, 'local offset sits on the overview disc (radius×.65)');
        assert.ok(Math.abs(gold.position.y - (46.6 - 39)) < 1e-9, 'local height rides above the root origin');
        // The root scale runs 1/zoomFactor (close) … 1 (overview). At the closed
        // end the inherited 1/7 puts the coin exactly where a normal-size disc
        // of radius 10 puts it: the coin shrinks with the city, not to zero.
        assert.ok(Math.abs(offset / 7 - 10 * .65) < 1e-9, 'closed-in scale lands the coin on the normal disc');
        const local = { x: gold.position.x, y: gold.position.y, z: gold.position.z };
        w._syncCityResourceTokens({});
        assert.deepEqual([gold.position.x, gold.position.y, gold.position.z], [local.x, local.y, local.z],
            're-sync does not drift the parented coin');
    } finally {
        if (previous === undefined) delete globalThis.BABYLON; else globalThis.BABYLON = previous;
        if (previousLabels === undefined) delete globalThis.EUBoardLabels; else globalThis.EUBoardLabels = previousLabels;
    }
});

test('gold and NPR manpower use separate 3D city tokens; territories keep their atlas marker', () => {
    const w = app(); P.icon = glyph => `<svg data-icon="${glyph}"></svg>`;
    const el = {innerHTML:'', classList:{toggle(){}}, querySelector(){return null;}};
    const label = {el, province:'Rudohori', gold:true};
    w._syncCityLabel(label, 'ottomans', {nprManpower:1});
    assert.doesNotMatch(el.innerHTML, /map-gold-marker|goldBar/);
    assert.match(el.innerHTML, /cb-npr-manpower/);
    assert.equal(typeof w._syncCityResourceTokens, 'function');
    assert.match(w._territoryLabelHtml({gold:true, territory:3}, 'Minas'), /data-term="goldProvince"/);
    assert.doesNotMatch(w._territoryLabelHtml({gold:false, territory:3}, 'Territory'), /map-gold-marker/);
});

test('scenario list shows printed human and round bounds, independent of the selected setup', () => {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js']);
    const hud = env.get('EUHud');
    hud._els = { scenarioList: {} };
    function stats() {
        hud._renderScenarioList();
        return Object.fromEntries([...hud._els.scenarioList.innerHTML.matchAll(/data-scenario-pick="([^"]+)"[^>]*>[\s\S]*?class="scenario-opt-stat">([^<]+)</g)].map(m => m.slice(1)));
    }
    const rows = stats();
    assert.equal(Object.keys(rows).length, 32);
    assert.equal(rows['S1-01'], 'Игроки: 3–5 · Раунды: 4–12');
    assert.equal(rows['S4-08'], 'Игроки: 5 · Раунды: 8–12'); // Five humans plus OttomanBot.
    assert.equal(rows['S1-06'], 'Игроки: 1 · Раунды: 12');
    assert.equal(rows['S2-02'], 'Игроки: 3–6 · Раунды: 12–16'); // Optional Age IV.
    hud._scenarioChoice = 'S1-01'; hud._variantChoice = ['3p', 'one-age'];
    assert.deepEqual(stats(), rows);
});
