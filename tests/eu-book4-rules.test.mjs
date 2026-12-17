import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable } from './eu-content-support.mjs';

function holdings(P, towns, vassals = []) {
    const geo = P.get('EUGeography');
    const make = n => { const p = geo.province(n, P.s); assert.ok(p, n); return { name: p.name, area: p.area, size: p.size }; };
    P.s.mats[0].towns = towns.map(make);
    P.s.mats[0].vassals = vassals.map(make);
}

test('S3-02 generic 1D requires five slots adjacent to two rather than three nodes', () => {
    const P = contentTable(['venice'], 'S3-02'), m = P.s.mats[0], id = 'GENERIC-r01c06';
    P.s.protection = { 'CENTRAL MEDITERRANEAN': { 0: 5 } };
    assert.equal(P.R.missionMet(P.s, m, id), true);
    P.s.protection['CENTRAL MEDITERRANEAN'][0] = 4;
    assert.equal(P.R.missionMet(P.s, m, id), false);
    P.s.protection['CENTRAL MEDITERRANEAN'][0] = 5;
    P.s.opts.scenario = 'S2-01';
    assert.equal(P.R.missionMet(P.s, m, id), false, 'other scenarios retain the printed three nodes');
});

test('S3-02 generic 3A counts four tax, with no core and an adjacent owned Area', () => {
    const P = contentTable(['papal-states'], 'S3-02'), m = P.s.mats[0], id = 'GENERIC-r03c04';
    holdings(P, ['Milano', 'Parma', 'Cremona', 'Verona']);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    holdings(P, ['Milano', 'Parma', 'Verona']);
    assert.equal(P.R.missionMet(P.s, m, id), false);
    holdings(P, ['Milano', 'Parma', 'Cremona']);
    assert.equal(P.R.missionMet(P.s, m, id), false, 'the neighbour remains required');
    holdings(P, ['Milano', 'Parma', 'Cremona', 'Verona']); m.cores = ['LOMBARDY'];
    assert.equal(P.R.missionMet(P.s, m, id), false);
    m.cores = []; P.s.opts.scenario = 'S2-01';
    assert.equal(P.R.missionMet(P.s, m, id), false, 'other scenarios still require four provinces');
});

test('S4-03 Ottoman 3A ignores Pest but still requires Beograd and two other original cores', () => {
    const P = contentTable(['ottomans'], 'S4-03'), m = P.s.mats[0], id = 'OTTOMANS-r01c07';
    holdings(P, ['Beograd'], ['Pozsony', 'Sopron']);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    holdings(P, ['Beograd'], ['Pozsony']); assert.equal(P.R.missionMet(P.s, m, id), false);
    holdings(P, [], ['Pozsony', 'Sopron']); assert.equal(P.R.missionMet(P.s, m, id), false);
    holdings(P, ['Beograd'], ['Pozsony', 'Sopron']); P.s.opts.scenario = 'S2-01';
    assert.equal(P.R.missionMet(P.s, m, id), false);
});

test('S4-08 Austrian 1C requires owning Brescia and retains the HRE condition', () => {
    const P = contentTable(['austria', 'ottomans'], 'S4-08'), m = P.s.mats[0], id = 'AUSTRIA-r01c03';
    P.s.mats[1].towns = P.s.mats[1].towns.filter(t => t.capital); P.s.mats[1].vassals = [];
    holdings(P, ['Brescia']);
    assert.equal(P.R.missionMet(P.s, m, id), true);
    holdings(P, [], ['Brescia']); assert.equal(P.R.missionMet(P.s, m, id), false, 'vassal is not ownership');
    holdings(P, ['Brescia']);
    const p = P.get('EUGeography').province('Praha', P.s);
    P.s.mats[1].towns.push({ name: p.name, area: p.area, size: p.size });
    assert.equal(P.R.missionMet(P.s, m, id), false, 'non-HRE opponent owns an HRE province');
});

test('Shia development is available only in scenarios where Shia is in play', () => {
    const P = contentTable(['persia'], 'S4-03'), m = P.s.mats[0];
    m.religion = 'shia'; m.ducats = 5; P.s.turn.phase = 'income';
    holdings(P, ['Basra']); m.towns[0].size = 'small';
    P.s.opts.scenario = 'S2-01';
    const before = JSON.stringify(P.s);
    assert.equal(P.run({ t: 'shiaDevelop', province: 'Basra' }).ok, false);
    assert.equal(JSON.stringify(P.s), before);
    P.s.opts.scenario = 'S4-03';
    const result = P.run({ t: 'shiaDevelop', province: 'Basra' });
    assert.equal(result.ok, true, result.reason);
    assert.equal(m.towns[0].size, 'large'); assert.equal(m.ducats, 4);
    assert.equal(P.run({ t: 'shiaDevelop', province: 'Basra' }).ok, false);
});
