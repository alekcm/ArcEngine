// §2 "Boards and Areas in play": an Area the Scenario closes is out of play —
// a Province there belongs to nobody. The lobby board preview must never
// paint a city in a closed Area as held by anyone, DNPRs included (S4-04 on
// the HRE & Italy board: France's Seine towns and the off-map Ottomans'
// Balkan cities used to be painted as owned, tax and all).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUAtlasData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js',
    'js/eu/EUGame3D.js', 'js/eu/EUWorld3D.js'];

const PROVINCE_AREAS = {
    Paris: 'SEINE', Champagne: 'SEINE', 'Orléans': 'LOIRE', Saintonge: 'AQUITAINE',
    Poitou: 'AQUITAINE', Armagnac: 'AQUITAINE', Limousin: 'LOIRE', Berry: 'LOIRE', Bourbon: 'LOIRE',
    Lyon: 'BURGUNDY', Toulouse: 'LANGUEDOC', Montpellier: 'LANGUEDOC', Bourgogne: 'BURGUNDY', Provence: 'PROVENCE',
    Wien: 'AUSTRIA', 'València': 'ARAGON', Barcelona: 'ARAGON', Zaragoza: 'ARAGON', Baleares: 'ARAGON',
    Sardenya: 'SARDINIA', Palermo: 'SICILY', Mesina: 'SICILY', Malta: 'MALTA',
    Edirne: 'MACEDONIA & THRACE', Selanik: 'MACEDONIA & THRACE', Yanya: 'GREECE',
    Sofya: 'WALLACHIA & BULGARIA', Silistre: 'WALLACHIA & BULGARIA',
    'Hüdavendigar': 'NORTHERN ANATOLIA', Ankara: 'NORTHERN ANATOLIA',
};

function env() {
    const e = loadScripts(LAYER);
    const sc = e.get('EU_DATA').scenarios.scenarios.find(s => s.id === 'S4-04');
    const game = Object.create(e.get('EUGame3D'));
    game.map = { provinceByName: Object.fromEntries(Object.entries(PROVINCE_AREAS).map(([name, area]) => [name, { name, area }])) };
    const holdings = game._previewHoldings('S4-04', ['florence', 'milan', 'papal-states', 'savoy'], 1444,
        ['france', 'austria', 'aragon', 'ottomans'], sc.offLimitsAreas);
    return { e, sc, game, holdings };
}

test('S4-04 lobby preview: no city in a closed Area is painted as held', () => {
    const { holdings } = env();
    assert.equal(holdings.Paris, undefined, 'Paris (SEINE, out of play) is nobody\'s');
    assert.equal(holdings.Champagne, undefined);
    assert.equal(holdings['Orléans'], undefined);
    assert.equal(holdings.Saintonge, undefined);
    assert.equal(holdings.Edirne, undefined, 'Edirne (MACEDONIA & THRACE, out of play) is nobody\'s');
    assert.equal(holdings.Selanik, undefined);
    assert.equal(holdings.Yanya, undefined);
    assert.equal(holdings.Sofya, undefined);
    assert.equal(holdings['València'], undefined, 'València (ARAGON, out of play) is nobody\'s');
    assert.equal(holdings.Barcelona, undefined);
    assert.equal(Object.values(holdings).includes('ottomans'), false, 'the off-map Ottomans hold no city on this board');
    // The in-play lands of the same DNPRs are still painted.
    assert.equal(holdings.Lyon, 'france');
    assert.equal(holdings.Toulouse, 'france');
    assert.equal(holdings.Wien, 'austria');
    assert.equal(holdings.Sardenya, 'aragon');
});

test('S4-04 lobby preview: a Realm with only closed lands has no capital on the board', () => {
    const { e, sc, holdings } = env();
    const world = Object.create(e.get('EUWorld3D'));
    world._lobby = true;
    const provinces = [
        { name: 'Paris', area: 'SEINE', owner: 'france', board: 'europe', capital: true },
        { name: 'Lyon', area: 'BURGUNDY', owner: 'france', board: 'europe', size: 'large' },
        { name: 'Edirne', area: 'MACEDONIA & THRACE', owner: 'ottomans', board: 'europe', capital: true },
    ];
    world._map = {
        realms: { france: { capitalArea: 'SEINE' }, ottomans: { capitalArea: 'MACEDONIA & THRACE' } },
        provinces,
        provinceByName: Object.fromEntries(provinces.map(p => [p.name, p])),
    };
    const preview = _preview(world, sc, holdings);
    const capitals = world._previewCapitals(preview);
    assert.equal(capitals.has('Edirne'), false, 'no Ottoman capital is crowned in a closed Area');
    assert.equal(preview.capitalOf.ottomans, undefined);
    assert.equal(preview.capitalOf.france, 'Lyon', 'France\'s capital falls back to its in-play land');
    // Display ownership agrees: closed cities read as nobody's, open ones as held.
    assert.equal(world._displayOwnerOf('Paris', 'france'), 'inactive');
    assert.equal(world._displayOwnerOf('Edirne', 'ottomans'), 'inactive');
    assert.equal(world._displayOwnerOf('Lyon', 'france'), 'france');
});

function _preview(world, sc, holdings) {
    world._preview = { realms: new Set(['france', 'austria', 'aragon', 'ottomans']), dnprs: ['france', 'austria', 'aragon', 'ottomans'],
        offLimits: new Set(sc.offLimitsAreas), holdings, seats: {} };
    return world._preview;
}
