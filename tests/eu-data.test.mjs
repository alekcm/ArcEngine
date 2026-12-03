// EU4 layer: the data pipeline (markdown -> JSON -> EUData.js) and the icon drawings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadScripts } from './browser-scripts.mjs';
import { build, write } from '../tools/eu-extract.mjs';
import { buildData, render } from '../tools/eu-import.mjs';

test('извлечение: 17 играбельных держав со стартовой картой', () => {
    const data = build();
    const realms = data['realms.json'].realms;
    const playable = realms.filter(r => r.setup);
    assert.equal(playable.length, 17);
    for (const r of playable) {
        assert.ok(r.setup.provinces.length > 0 || r.setup.provinceChoice, `${r.name}: пустой список провинций`);
        assert.ok(r.setup.influence.length, `${r.name}: нет влияния`);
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
    assert.deepEqual(Object.keys(Icons.SHAPES).filter(id => !IDs.includes(id)), [], 'рисунок без канонического id');
    for (const id of IDs) {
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

test('извлечение: столицы читаются из печатных пометок досок, а не из порядка строк', () => {
    const areas = build()['areas.json'];
    assert.ok(Array.isArray(areas.capitals) && areas.capitals.length > 20, 'пометки столиц не прочитаны');
    const byProvince = new Map(areas.capitals.map(c => [c.province.toLowerCase(), c]));
    // \"London — столица\", \"Paris — столица\", \"Salamanca — картуш столицы\".
    for (const name of ['London', 'Paris', 'Salamanca', 'Stockholm', 'Wien']) {
        assert.ok(byProvince.has(name.toLowerCase()), name + ': картуш не прочитан');
    }
    // \"Dresden (… = столица ›Saxony)\" names its Realm outright.
    assert.equal((byProvince.get('dresden') || {}).realm, 'saxony');
    // A flagged reading is not a fact: Sevilla has a cartouche the reader doubted.
    assert.equal(byProvince.has('sevilla'), false, 'сомнение записано как факт');
    // \"Lyon без подчёркивания (не столица)\" denies the marker in words.
    assert.equal(byProvince.has('lyon'), false, 'отрицание записано как столица');
});
