// EU4 layer: the data pipeline (markdown -> JSON -> EUData.js) and the icon drawings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadScripts } from './browser-scripts.mjs';
import { build, write, symbolTokens } from '../tools/eu-extract.mjs';
import { buildData, render } from '../tools/eu-import.mjs';

test('извлечение: 17 играбельных держав со стартовой картой', () => {
    const data = build();
    const realms = data['realms.json'].realms;
    const playable = realms.filter(r => r.setup);
    // The book prints 17 Setup Cards (001-1 … 017-1). A Realm with no printed
    // card of its own takes the row a Scenario's Player Realm Setups table prints
    // for it (Aragon and Burgundy in S3-07, Spain in S3-02, the Inca in S3-05),
    // and that row is a card too — so the count is 17 printed + those seats.
    const printed = playable.filter(r => /cards\/setup-/.test(r.setup.source || ''));
    assert.equal(printed.length, 17);
    const fromScenario = playable.filter(r => !/cards\/setup-/.test(r.setup.source || ''));
    assert.deepEqual(fromScenario.map(r => r.id).sort(),
        ['aragon', 'burgundy', 'inca', 'spain']);
    for (const r of playable) {
        assert.ok(r.setup.provinces.length > 0 || r.setup.provinceChoice, `${r.name}: пустой список провинций`);
        // The Inca card prints no Influence line at all (it prints Colonists
        // instead), so a card must carry a starting POSITION, not one field.
        assert.ok(r.setup.influence.length || r.setup.imperialInfluence.length
            || r.setup.military.length || r.setup.colonists,
        `${r.name}: пустая карта`);
        assert.ok(r.name, `${r.id}: нет имени`);
    }
});

test('извлечение: сюзерен из памятки разрешается в id державы', () => {
    const realms = build()['realms.json'].realms;
    const vassals = realms.filter(r => r.overlord1444);
    assert.ok(vassals.length > 0, 'в памятке нет вассалов');
    for (const r of vassals) {
        if (r.overlordId1444) assert.ok(realms.some(x => x.id === r.overlordId1444));
    }
    const athens = realms.find(r => r.id === 'athens');
    assert.equal(athens.overlordId1444, 'byzantium');
});

test('извлечение: ни одного несопоставленного обозначения', () => {
    const icons = build()['icons.json'];
    const unknown = icons.aliases.filter(a => a.kind === 'unknown');
    assert.deepEqual(unknown.map(a => a.raw), []);
    assert.ok(icons.aliases.some(a => a.kind === 'icon'), 'иконки не распознаны вовсе');
});

test('данные на диске совпадают с извлечением (нет дрейфа)', () => {
    const data = build();
    const stale = write(data, { check: true });
    assert.deepEqual(stale, []);
});

test('EUData.js совпадает с JSON', () => {
    const file = path.join(ROOT, 'js', 'eu', 'EUData.js');
    assert.equal(fs.readFileSync(file, 'utf8'), render(buildData()));
});

test('иконки: каждая каноническая нарисована, геометрия в коробке 24×24', () => {
    const page = loadScripts(['js/eu/EUData.js', 'js/eu/EUIcons.js']);
    const IDs = page.get('EU_DATA.icons.canonical');
    const Icons = page.get('EUIcons').setIds(IDs);
    assert.ok(IDs.length > 50, 'канонических иконок слишком мало');
    const goods = Object.keys(Icons.SHAPES).filter(id => id.startsWith('good-'));
    assert.ok(goods.length > 0, 'значки торговых товаров');
    assert.deepEqual(Object.keys(Icons.SHAPES).filter(id => !IDs.includes(id) && !id.startsWith('good-')), [], 'рисунок без канонического id');
    for (const id of [...IDs, ...goods]) {
        const shape = Icons.shape(id);
        assert.ok(shape.parts.length, `${id}: пустой рисунок`);
        assert.equal(shape.fallback, undefined, `${id}: рисуется заглушкой`);
        for (const p of shape.parts) {
            if (p.t === 'c') {
                for (const v of [p.x, p.y, p.r]) assert.ok(Number.isFinite(v) && v >= 0 && v <= 24, `${id}: точка вне коробки`);
            } else if (p.t === 'p') {
                for (const [x, y] of p.pts) assert.ok(x >= -0.5 && x <= 24.5 && y >= -0.5 && y <= 24.5, `${id}: вершина вне коробки`);
            }
        }
    }
});

test('иконки: svg и canvas-рисование не бросают, неизвестный id даёт читаемую заглушку', () => {
    const page = loadScripts(['js/eu/EUData.js', 'js/eu/EUIcons.js']);
    const Icons = page.get('EUIcons');
    const html = Icons.svg('ducats', 24);
    assert.match(html, /^<svg class="eu-ico/);
    assert.match(html, /<circle/);
    const calls = [];
    const ctx = new Proxy({}, { get: (t, k) => (k === 'canvas' ? { width: 24, height: 24 }
        : (...a) => { calls.push([k, ...a]); }), set: () => true });
    Icons.paint(ctx, 'town', 0, 0, 24);
    assert.ok(calls.some(c => c[0] === 'fill'), 'paint ничего не нарисовал');
    assert.match(Icons.svg('нет-такой-иконки'), /<text[^>]*>[^<]/);
});

test('извлечение: только отмеченные столицы, с правильной стороной поля', () => {
    const years = build()['geography.json'].years;
    for (const year of [1444, 1618]) {
        const capitals = years[year].capitals;
        assert.equal(capitals.length, 8);
        const names = capitals.map(c => c.province);
        for (const name of ['London', 'Paris', 'Madrid', 'Stockholm', 'Wien', 'København', 'Roma']) {
            assert.ok(names.includes(name), name);
        }
        assert.equal(capitals.find(c => c.province === 'Roma').realm, 'papal-states');
        for (const name of ['Dresden', 'Salamanca', 'Sevilla', 'Lyon']) assert.ok(!names.includes(name), name);
        assert.ok(names.includes(year === 1444 ? 'Edirne' : 'Constantinople'));
    }
});

// Documentation links must not become printed game icons or change data artifacts.
test('symbol scanner ignores Markdown links without hiding printed bracketed symbols', () => {
    assert.deepEqual(symbolTokens('[content-status.md](../review/content-status.md) [content-coverage.json](../review/content-coverage.json)'), []);
    assert.deepEqual(symbolTokens('[ADM][DIP] [Influence] (in the Area) [Town] and [Town]'), ['ADM', 'DIP', 'Influence', 'Town', 'Town']);
    assert.deepEqual(symbolTokens('[`code`] [стр. 12] ![cover](images/cover.png) [Prestige]'), ['Prestige']);
});
