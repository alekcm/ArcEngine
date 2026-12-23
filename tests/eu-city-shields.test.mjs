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
