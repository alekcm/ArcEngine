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
    });
    L.world = world; L.labels = []; L.pages = []; L.batches = []; L.dirty = true; L.signature = '';
    L.coats = new Map(); L.coatPages = []; L.medallions = new Map(); L.statusMat = null; L.seats = new Map(); L.areaGeometry = new Map();
    L.pickLabels = []; L.pickShields = [];
    // A vassal town of a Realm's closed land: no owner row reaches it, but the
    // status carries the overlord pair — the suzerain banner must still draw
    // like on owned towns, and the vassal mark is the round disc medallion.
    L.labels.push({ text: 'Волынь', province: 'Voluine', area: 'RED RUTHENIA', x: 200, z: 200, index: 0, cellWidth: 32, owner: null, status: { overlord: 'poland', vassalRealm: 'lithuania' } });
    L.labels.push({ text: 'Кешб', province: 'Keskb', area: 'RED RUTHENIA', x: 600, z: 600, index: 1, cellWidth: 32, owner: null, status: null });
    world.camera = { radius: 5400 };
    L._lastBuildAt = Date.now() - 500;
    L.update();
    const coatsNear = (x, z) => JSON.parse(JSON.stringify(L.pickShields.filter(s => Math.hypot(s.x - x, s.z - z) < 80)
        .map(s => s.meta && s.meta.id).sort()));
    assert.deepEqual(coatsNear(200, 200), ['poland'], 'the suzerain banner draws above the owner-less vassal town');
    assert.deepEqual(coatsNear(600, 600), [], 'a plain owner-less town draws no shields');
    // The vassal mark: a round medallion token among the disc slots, not a
    // rectangular shield on the pole.
    const slots = JSON.parse(JSON.stringify(world._cityDiscLayout(L.labels[0]) || []));
    assert.deepEqual(slots.filter(s => s.kind === 'vassal').map(s => s.realm), ['lithuania'], 'the vassal medallion takes a disc slot');
    assert.ok(L.medallions.has('lithuania'), 'the medallion material is built');
});
