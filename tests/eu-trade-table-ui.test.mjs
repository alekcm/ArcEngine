// The revealed Trade Cards: specific refusals, no dead secondary nodes, one glyph per good.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function env() {
    return loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUI18n.js', 'js/eu/EUIcons.js', 'js/eu/EULocaleRu.js',
        'js/eu/EUGlossary.js', 'js/eu/EUPresentation.js', 'js/eu/EUContentUI.js']);
}

test('every printed Trade Good has its own glyph', () => {
    const e = env(), I = e.get('EUIcons'), P = e.get('EUPresentation');
    const goods = new Set((e.get('EU_DATA').trade?.cards || e.get('EU_DATA').tradeCards?.cards || []).map(c => c.good).filter(Boolean));
    assert.ok(goods.size >= 20, 'goods found in data: ' + goods.size);
    const svgs = new Map();
    for (const g of goods) {
        assert.ok(I.SHAPES[I.goodId(g)], `no glyph for ${g}`);
        const svg = P.goodIcon(g);
        assert.match(svg, /<svg/);
        assert.ok(!svgs.has(svg), `${g} shares a glyph with ${svgs.get(svg)}`);
        svgs.set(svg, g);
    }
});

test('trade table hides unplayable secondary nodes and names the exact reason on blocked primaries', () => {
    const e = env(), UI = e.get('EUContentUI');
    const view = { you: { seat: 0 }, mats: { 0: { id: 'england', name: 'England' }, 1: { id: 'france', name: 'France' } }, seats: [],
        trade: { canStart: false, canDecline: true, numbers: { draw: 3, power: 1, decline: 2 }, pending: [{
            id: 'T01-1', good: 'Wool', rows: [{ regular: 5 }, { regular: 3 }],
            nodes: [
                { id: 'london', name: 'London', provinces: [] },
                { id: 'sevilla', name: 'Sevilla', provinces: [{ name: 'Sevilla' }], requirement: 'Own a Key Province' },
                { id: 'wien', name: 'Wien', secondary: true, provinces: [] },
            ] }],
            sheets: [{ card: 'T01-1', nodes: [
                { id: 'london', canChoose: true, table: [{ seat: 0, power: 2, row: 0, ducats: 5 }, { seat: 1, power: 1, row: 1, ducats: 3 }] },
                { id: 'sevilla', canChoose: false, refused: 'нужно владеть ключевой провинцией узла: Sevilla', table: [{ seat: 1, power: 1, row: 0, ducats: 5 }] },
                { id: 'wien', canChoose: false, refused: 'цепочка обрывается в области Austria: нужен ваш город, вассал или влияние там', linked: { node: 'black-sea', name: 'Black Sea' }, table: [] },
            ] }] } };
    const html = UI.tradeTable(view);
    assert.match(html, /data-trade-node="london"/);
    assert.match(html, /data-trade-pay="london"/);
    assert.doesNotMatch(html, /data-trade-node="wien"/, 'a secondary node you cannot take is not shown');
    assert.doesNotMatch(html, /без вас/);
    assert.match(html, /data-trade-node="sevilla"[^>]*>/);
    assert.match(html, /is-compact/);
    assert.match(html, /ключевой провинцией/);
    assert.doesNotMatch(html, /data-trade-pay="sevilla"/, 'no dead button on a blocked primary');
    assert.match(html, /good-ico/, 'the card header carries the good glyph');
});
