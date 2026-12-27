// Printed board: Inland Trade Node ↔ Area adjacency (§02 map; DD RAID; PS cards).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable } from './eu-content-support.mjs';

test('Inland Nodes name the Areas around their circle; maritime Nodes still rest on Key Provinces', () => {
    const P = contentTable(['france'], 'S4-01'), T = P.get('EUTrade'), s = P.s;
    assert.deepEqual([...T.nodeAreas(s, T.location('maghreb'))], ['SOUTHERN MOROCCO', 'ALGIERS', 'NORTH SAHARA', 'TUNISIA', 'TRIPOLITANIA']);
    assert.deepEqual([...T.nodeAreas(s, T.location('aleppo'))], ['SYRIA', 'KURDISTAN', 'IRAQ']);
    assert.ok(T.nodeAreas(s, T.location('saxony')).includes('WESTPHALIA'));
    assert.ok(!T.nodeAreas(s, T.location('saxony')).includes('BRANDENBURG'), 'Berlin is a Key Province, not a neighbour of the circle');
    assert.equal(T.inlandNodeAreas('lubeck'), null);
    assert.ok(T.nodeAreas(s, T.location('lubeck')).length > 0);
    for (const n of T.nodes().filter(n => !n.maritime)) assert.ok(T.inlandNodeAreas(n.id), 'table covers ' + n.id);
    const G = P.get('EUGeography');
    for (const [id, areas] of Object.entries(P.get('EURulesData').TRADE.INLAND_NODE_AREAS)) for (const a of areas) assert.ok(G.areaName(a, s), id + ': ' + a);
});

test('RAID looks only at Towns adjacent to the Node circle; Power Struggle Area lists include the printed Areas', () => {
    const P = contentTable(['tunis', 'castile'], 'S4-01'), s = P.s;
    const near = P.get('provincesNearTradeNode');
    s.mats[1].towns = [{ name: 'Tunis', area: 'TUNISIA' }, { name: 'Oran', area: 'ALGIERS' }, { name: 'Sevilla', area: 'ANDALUCIA' }];
    assert.deepEqual([...near(s, s.mats[1], 'maghreb')], ['Tunis', 'Oran']);
    s.mats[1].towns = [{ name: 'Berlin', area: 'BRANDENBURG' }, { name: 'Frankfurt', area: 'WESTPHALIA' }];
    assert.deepEqual([...near(s, s.mats[1], 'saxony')], ['Frankfurt']);
    const ps = P.get('powerStruggleNodeAreas');
    assert.ok(ps(s, 'Aleppo').includes('SYRIA') && ps(s, 'Aleppo').includes('IRAQ'));
});
