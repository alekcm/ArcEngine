import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { contentTable, startScenario } from './eu-content-support.mjs';
const require = createRequire(import.meta.url);

// §3 Age III identities: Realms whose 1618 Setup Card prints another name and
// arms take them at the third Age (or from the start on a 1618-side Scenario),
// everywhere — mats in the engine, names and shields in the Presentation.

test('Age III: mats are renamed by the End of Age routine at Age III, not before', () => {
    const P = contentTable(['austria', 'castile', 'ottomans']);
    const castile = P.s.mats[1], ottomans = P.s.mats[2];
    castile.name = 'Castile'; ottomans.name = 'Ottomans';
    const before = P.get('runEndOfAge')(P.s, 2);
    assert.equal(castile.name, 'Castile');
    assert.equal(before.renamedAgeIII.length, 0);
    const report = P.get('runEndOfAge')(P.s, 3);
    assert.equal(castile.name, 'Spain I (Castile)');
    assert.equal(ottomans.name, 'Ottomans I (Rumelia)');
    assert.ok(report.renamedAgeIII.some(r => r.id === 'castile' && r.from === 'Castile' && r.to === 'Spain I (Castile)'));
    const again = P.get('runEndOfAge')(P.s, 4);
    assert.equal(again.renamedAgeIII.length, 0); // idempotent
});

test('Age III: a 1618-side scenario names its mats from the start', () => {
    const P = startScenario('S1-05'); // 1618 start: austria, castile, netherlands, france
    const castile = Object.values(P.s.mats).find(m => m.id === 'castile');
    assert.equal(castile.name, 'Spain I (Castile)');
});

test('Age III: the Presentation reads 1618 names and shields on the 1618 side', () => {
    const P = contentTable(['austria', 'castile']);
    globalThis.EURulesData = P.get('EURulesData');
    globalThis.EU_DATA = P.get('EU_DATA');
    globalThis.EUI18n = { lang: 'en' };
    delete require.cache[require.resolve('../js/eu/EUPresentation.js')];
    const Pr = require('../js/eu/EUPresentation.js');
    const table = Pr.RENAME_1618 && Object.fromEntries(Object.entries(Pr.RENAME_1618).map(([k, v]) => [k, { name: v.en, ru: v.ru }]));
    Pr.setSide1618(false);
    const name1444 = Pr.realm('castile'), shield1444 = Pr.shield('castile'), poland1444 = Pr.shield('poland');
    Pr.setSide1618(true);
    assert.equal(Pr.realm('castile'), table.castile.name);
    assert.notEqual(Pr.realm('castile'), name1444);
    assert.notEqual(Pr.shield('castile'), shield1444);
    assert.equal(Pr.shield('castile'), Pr.shield('spain')); // the printed 1618 spec, reused
    assert.equal(Pr.shield('muscovy'), Pr.shield('russia'));
    assert.equal(Pr.shield('brandenburg'), Pr.shield('prussia'));
    assert.notEqual(Pr.shield('poland'), poland1444); // PLC arms drawn for the 1618 side
    assert.equal(Pr.shield('poland'), Pr.shield('polish-lithuania'));
    assert.equal(Pr.realm('austria'), 'Austria'); // untouched realms keep their name
    Pr.setSide1618(false);
    assert.equal(Pr.realm('castile'), name1444);
    assert.equal(Pr.shield('castile'), shield1444);
});
