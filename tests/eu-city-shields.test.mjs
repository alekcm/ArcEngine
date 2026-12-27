// City coats: a vassal Town's row owner is its overlord, so the plate must
// never show the same shield twice ("Muscovy, vassal of Muscovy", S2-01).
// shieldPair() is the single rule both the DOM plates and the 3D batches use.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts, stub } from './browser-scripts.mjs';

// vm-realm objects fail deepStrictEqual's prototype check; compare by value.
function eqPair(actual, expected) { assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected); }

test('shieldPair never repeats a coat and keeps the vassal small shield', () => {
    const env = loadScripts(['js/eu/EUPresentation.js'], {
        EU_DATA: { realms: { realms: [{ id: 'muscovy' }, { id: 'beloozero' }, { id: 'france' }] } },
    });
    const P = env.get('EUPresentation');
    eqPair(P.shieldPair('france', {}), { big: 'france', small: null });
    eqPair(P.shieldPair('beloozero', { overlord: 'muscovy' }), { big: 'muscovy', small: 'beloozero' });
    // The bug: effective owner IS the overlord.
    eqPair(P.shieldPair('muscovy', { overlord: 'muscovy' }), { big: 'muscovy', small: null });
    eqPair(P.shieldPair('muscovy', { overlord: 'muscovy', vassalRealm: 'beloozero' }),
        { big: 'muscovy', small: 'beloozero' });
    // vassalRealm alone (overlord suppressed as self) still pairs correctly:
    eqPair(P.shieldPair('muscovy', { vassalRealm: 'beloozero' }), { big: 'muscovy', small: 'beloozero' });
    eqPair(P.shieldPair(null, { overlord: 'muscovy' }), { big: null, small: null });
    eqPair(P.shieldPair('', null), { big: null, small: null });
});

test('cityStatus suppresses the self-overlord for vassal towns', () => {
    const env = loadScripts(['js/eu/EUPresentation.js'], {
        EU_DATA: { realms: { realms: [{ id: 'muscovy' }, { id: 'beloozero' }] } },
    });
    const P = env.get('EUPresentation');
    const view = {
        you: { seat: 0 },
        mats: { 0: { id: 'muscovy', towns: [{ name: 'Moskva' }], vassals: [{ name: 'Beloozero', realm: 'beloozero' }], alliances: [] } },
        nprOverlords: {}, nprUnrest: {}, diplo: { wars: [] }, npr: { enemies: [] },
    };
    // Passed with the effective owner (the overlord itself):
    const eff = P.cityStatus(view, 'Beloozero', 'muscovy', null);
    assert.equal(eff.overlord, null);
    assert.equal(eff.vassalRealm, 'beloozero');
    eqPair(P.shieldPair('muscovy', eff), { big: 'muscovy', small: 'beloozero' });
    // Passed with the book owner:
    const book = P.cityStatus(view, 'Beloozero', 'beloozero', null);
    assert.equal(book.overlord, 'muscovy');
    eqPair(P.shieldPair('beloozero', book), { big: 'muscovy', small: 'beloozero' });
    // The overlord's own town stays plain.
    const own = P.cityStatus(view, 'Moskva', 'muscovy', null);
    assert.equal(own.overlord, null);
    assert.equal(own.vassalRealm, null);
});

test('board coat atlas rasterizes shields with an intrinsic size', () => {
    const srcs = [];
    class FakeImage {
        set src(v) { srcs.push(v); }
    }
    const env = loadScripts(['js/eu/EUPresentation.js', 'js/eu/EUBoardLabels.js'], {
        EU_DATA: { realms: { realms: [{ id: 'france' }, { id: 'muscovy' }] } },
        BABYLON: stub(),
        Image: FakeImage,
        requestAnimationFrame: () => 0,
    });
    const L = env.get('EUBoardLabels');
    const world = { scene: stub(), colorForRealm: () => '#244e82' };
    env.get('EUBoardLabels').init(world);
    L.coatMaterial('france');
    L.coatMaterial('muscovy');
    assert.equal(srcs.length, 2);
    for (const src of srcs) {
        const svg = decodeURIComponent(src.replace('data:image/svg+xml;charset=utf-8,', ''));
        assert.match(svg, /width="40"/, 'SVG needs a width to rasterize as an <img>');
        assert.match(svg, /height="46"/);
        assert.match(svg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    }
});

test('an owner-less vassal town draws the suzerain banner and the round vassal medallion', () => {
    const env = loadScripts(['js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js', 'js/eu/EUBoardLabels.js'], { BABYLON: stub(), requestAnimationFrame: () => 0 });
    const L = env.get('EUBoardLabels');
    const W = env.get('EUWorld3D');
    const world = Object.assign(Object.create(W), {
        _labelsOn: true, _schematic: false, _lobby: false, _layer: 'political',
        _selection: null, _selectionArea: '', _hoverName: '', _moveNames: new Set(), _highlight: null,
        _map: { provinceByName: { Voluine: { name: 'Voluine', board: 'europe', area: 'RED RUTHENIA' }, Keskb: { name: 'Keskb', board: 'europe', area: 'RED RUTHENIA' } } },
        _tiles: { Voluine: { isVisible: true }, Keskb: { isVisible: true } },
        _cityRadii: { Voluine: 16, Keskb: 16 },
        _portTokens: {}, _distantOverviewCities: null, _areaTokenObstacles: [], _offLimits: new Set(),
        _preview: { realms: new Set(['france']) }, t: s => s,
    });
    L.world = world; L.labels = []; L.pages = []; L.batches = []; L.dirty = true; L.signature = '';
    L.coats = new Map(); L.coatPages = []; L.medallions = new Map(); L.statusMat = null; L.seats = new Map(); L.areaGeometry = new Map();
    L.pickLabels = []; L.pickShields = [];
    // A vassal town of a Realm's closed land: no owner row reaches it, but the
    // status carries the overlord pair — the suzerain banner must still draw
    // like on owned towns, and the vassal mark is the round disc medallion.
    L.labels.push({ text: 'Волынь', province: 'Voluine', area: 'RED RUTHENIA', x: 200, z: 200, index: 0, cellWidth: 32, owner: null, status: { overlord: 'poland', vassalRealm: 'lithuania' } });
    L.labels.push({ text: 'Кешб', province: 'Keskb', area: 'RED RUTHENIA', x: 600, z: 600, index: 1, cellWidth: 32, owner: null, status: null });
    world.camera = { radius: 2000 };
    L._lastBuildAt = Date.now() - 500;
    L.update();
    const coatsNear = (x, z) => JSON.parse(JSON.stringify(L.pickShields.filter(s => Math.hypot(s.x - x, s.z - z) < 80)
        .map(s => ({ id: s.meta && s.meta.id, size: Math.round(s.size), dx: Math.round(s.x - x), y: Math.round(s.y) }))
        .sort((a, b) => a.id.localeCompare(b.id))));
    // The suzerain's big shield plus the vassal's own half-size shield at its
    // bottom-right; the disc medallion below stays the pedestal mark.
    const shields = coatsNear(200, 200);
    assert.deepEqual(shields.map(s => s.id), ['lithuania', 'poland'], 'the suzerain banner and the vassal shield both draw');
    const big = shields.find(s => s.id === 'poland'), small = shields.find(s => s.id === 'lithuania');
    assert.equal(small.size, Math.round(big.size * .5), 'the vassal shield is half the suzerain shield');
    assert.ok(small.dx > big.dx && small.y < big.y, 'the vassal shield sits right of and below the suzerain shield');
    assert.deepEqual(coatsNear(600, 600), [], 'a plain owner-less town draws no shields');
    // The vassal mark: a round medallion token among the disc slots, not a
    // rectangular shield on the pole.
    const slots = JSON.parse(JSON.stringify(world._cityDiscLayout(L.labels[0]) || []));
    assert.deepEqual(slots.filter(s => s.kind === 'vassal').map(s => s.realm), ['lithuania'], 'the vassal medallion takes a disc slot');
    assert.ok(L.medallions.has('lithuania'), 'the medallion material is built');
});

test('city status badges carry codex terms so hover explains them', () => {
    const env = loadScripts(['js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js'], { BABYLON: stub(), requestAnimationFrame: () => 0 });
    const W = env.get('EUWorld3D');
    const world = Object.create(W);
    const el = { innerHTML: '', querySelector: () => null, classList: { toggle: () => {} } };
    world._syncCityLabel({ province: 'X', el }, 'muscovy', {
        nprManpower: 1, war: true, siege: true, occupiedBy: 'poland', rebel: true,
        overlord: 'novgorod', ally: 'denmark', allyKind: 'marriage',
    });
    const html = String(el.innerHTML);
    for (const term of ['npr', 'act.declareWar', 'occupation', 'rebels', 'vassal', 'marriage']) {
        assert.ok(html.includes(`data-term="${term}"`), `the badge carries data-term="${term}"`);
    }
    assert.doesNotMatch(html, /cb-siege|data-term="act.siege"/);
    assert.ok(html.includes(env.get('EUPresentation').icon('fist')));
    assert.ok(html.includes('data-codex-title="Оккупация: Польша"'), 'the occupation badge names the occupier');
    assert.ok(html.includes('data-codex-title="Сюзерен: Новгород"'), 'the vassal badge names the suzerain');
    // A plain owned town: the coat chip joins the codex map cards.
    world._syncCityLabel({ province: 'X', el }, 'muscovy', null);
    assert.ok(String(el.innerHTML).includes('data-map-kind="realm"'), 'the city coat opens the realm codex card');
});

// A BABYLON stub that stores assignments: batch meshes must yield their
// metadata.faces back, which the default stub (set: () => true) discards.
function storingStub() {
    const make = () => new Proxy(function () {}, {
        get(t, k) { if (k === 'then' || typeof k === 'symbol') return undefined; if (k in t) return t[k]; return make(); },
        set(t, k, v) { t[k] = v; return true; },
        apply: () => make(),
        construct: () => make(),
    });
    return make();
}

test('city status badges are separate hover targets with their own metas', () => {
    const env = loadScripts(['js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js', 'js/eu/EUBoardLabels.js'], { BABYLON: storingStub(), requestAnimationFrame: () => 0 });
    const L = env.get('EUBoardLabels');
    const W = env.get('EUWorld3D');
    const world = Object.assign(Object.create(W), {
        _labelsOn: true, _schematic: false, _lobby: false, _layer: 'political',
        _selection: null, _selectionArea: '', _hoverName: '', _moveNames: new Set(), _highlight: null,
        _map: { provinceByName: { Voluine: { name: 'Voluine', board: 'europe', area: 'RED RUTHENIA' } } },
        _tiles: { Voluine: { isVisible: true } },
        _cityRadii: { Voluine: 16 },
        _portTokens: {}, _distantOverviewCities: null, _areaTokenObstacles: [], _offLimits: new Set(),
        _preview: { realms: new Set(['france']) }, t: s => s,
    });
    L.world = world; L.labels = []; L.pages = []; L.batches = []; L.dirty = true; L.signature = '';
    L.coats = new Map(); L.coatPages = []; L.medallions = new Map(); L.statusMat = { }; L.seats = new Map(); L.areaGeometry = new Map();
    L.pickLabels = []; L.pickShields = [];
    L.labels.push({ text: 'Волынь', province: 'Voluine', area: 'RED RUTHENIA', x: 200, z: 200, index: 0, cellWidth: 32, owner: 'france', capital: true, status: { war: true, siege: true, occupiedBy: 'poland', rebel: true } });
    world.camera = { radius: 2000 };
    L._lastBuildAt = Date.now() - 500;
    L.update();
    const badges = [];
    for (const mesh of L.batches) {
        if (!mesh.metadata || mesh.metadata.kind !== 'boardLabelBatch') continue;
        for (const face of mesh.metadata.faces || []) if (face && face.cityBadge) badges.push(face.cityBadge + (face.badgeRealm ? ':' + face.badgeRealm : ''));
    }
    assert.deepEqual([...new Set(badges)].sort(), ['occupation:poland', 'rebel', 'war'], 'each badge quad names its mark and occupier: ' + badges.join(','));
});

test('hovering a badge emits a badge popup, not the city panel', () => {
    const env = loadScripts(['js/eu/EUPresentation.js', 'js/eu/EUWorld3D.js'], { BABYLON: stub(), requestAnimationFrame: () => 0 });
    const W = env.get('EUWorld3D');
    const world = Object.create(W);
    world._map = { provinceByName: {} };
    const seen = [];
    world._hoverCb = (info, pos) => seen.push({ info, pos });
    world._emitHover({ kind: 'province', name: 'X', cityBadge: 'occupation', badgeRealm: 'france' }, { clientX: 30, clientY: 40 });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].info.kind, 'cityBadge');
    assert.equal(seen[0].info.badge, 'occupation');
    assert.equal(seen[0].info.occupier, 'france');
    assert.equal(seen[0].pos && seen[0].pos.x, 30);
    assert.equal(seen[0].pos && seen[0].pos.y, 40);
});

test('the built-in popup explains a city badge in words', () => {
    const env = loadScripts(['js/eu/EUPresentation.js', 'js/eu/EUI18n.js', 'js/eu/EUHud.js'], { EU_DATA: { realms: { realms: [{ id: 'france' }] } },
        window: { innerWidth: 1920, innerHeight: 1080, addEventListener: () => {} },
        document: { addEventListener: () => {} } });
    const hud = env.get('EUHud');
    try {
        hud._els = hud._els || {};
        hud._els.hover = { innerHTML: '', hidden: true, style: {}, getBoundingClientRect: () => ({ left: 0, right: 10, top: 0, bottom: 10 }) };
        hud._els.dialog = { open: false };
        hud._hoverShowKey = null; hud._hoverRect = null; hud._hoverWatchdog = false;
        hud.showHover({ kind: 'cityBadge', badge: 'occupation', province: 'X', occupier: 'france' }, { x: 100, y: 100 });
        const html = String(hud._els.hover.innerHTML);
        assert.ok(html.includes('Оккупация'), 'the popup names the mark');
        assert.ok(html.includes('Франция'), 'the popup names the occupier');
        assert.equal(hud._els.hover.hidden, false);
    } catch (e) { assert.fail(e && e.message || String(e)); }
});
