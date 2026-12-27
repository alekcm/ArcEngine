// Thematic layers consume the public view and the printed board, not the owner
// of a city or the state religion of a realm. No layer sends a rules command.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { loadScripts } from './browser-scripts.mjs';
import { page } from './eu-page.mjs';
const require = createRequire(import.meta.url);
const P = require('../js/eu/EUPresentation.js');

function table() {
    const { State, View, env } = page();
    const state = State.create({ scenario: 'S2-01' });
    const map = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js',
        'js/eu/EUPresentation.js', 'js/eu/EUMap.js']).get('EUMap').build();
    return { state, map, view: () => View.build(state, 0), rules: env.get('EURulesData') };
}

test('faith palette covers the rules identifiers, expansion faiths and an unknown faith', () => {
    const { rules } = table();
    const faiths = [...rules.RELIGION.FAITHS, 'sunni', 'shia', 'inti'];
    assert.deepEqual(new Set(Object.keys(P.religions)), new Set([...faiths, 'unknown']));
    assert.equal(new Set(Object.values(P.religions).map(f => f.color)).size, faiths.length + 1);
    for (const id of faiths) {
        assert.match(P.religion(id).color, /^#[0-9a-f]{6}$/);
        assert.ok(P.religion(id).label);
    }
    for (const unknown of [null, undefined, '', 'pagan', 'toString', '__proto__']) {
        assert.equal(P.religion(unknown), P.religions.unknown);
    }
});

test('Area faith uses current authoritative values, including conversions and explicit nulls', () => {
    const { state, map, view } = table();
    let v = view();
    assert.equal(P.areaFaith('MACEDONIA & THRACE', v), 'orthodox', 'Ottoman ownership does not make the land Muslim');
    assert.equal(P.areaFaith('BOHEMIA', v), 'diverse');
    assert.equal(P.areaFaith('ANDALUCIA', v), 'diverse');
    assert.equal(P.areaFaith('KAZAN', v), P.areaFaith('SARATOV', v), 'inherited board marks are already resolved');
    for (const a of Object.values(map.areaByName)) assert.equal(P.areaFaith(a.name, v), a.religion, a.name);
    state.areaFaiths = { SEINE: 'protestant', BOHEMIA: 'counter-reformed', ANDALUCIA: null };
    v = view();
    assert.equal(P.areaFaith('SEINE', v, 'catholic'), 'protestant');
    assert.equal(P.areaFaith('BOHEMIA', v, 'diverse'), 'counter-reformed');
    assert.equal(P.areaFaith('ANDALUCIA', v, 'diverse'), null);
    assert.equal(P.areaFaith('SEINE', null, map.areaByName.SEINE.religion), 'catholic', 'printed fallback before connection');
    assert.equal(map.areaByName.ANDALUCIA.religion, 'diverse', 'view changes never mutate the fixed board');
});

test('printed imperial territory, electors and Not HRE tokens are separate facts', () => {
    const { state, map, view } = table();
    assert.equal(map.areaByName.BURGUNDY.hre, 'partial');
    assert.equal(map.provinceByName['Franche-Comté'].hre, true);
    assert.equal(map.provinceByName.Bourgogne.hre, false);
    const electors = Object.values(map.areaByName).filter(a => a.elector).map(a => a.name).sort();
    assert.deepEqual(electors, ['BOHEMIA', 'BRANDENBURG', 'RHINELAND', 'SAXONY', 'WESTPHALIA']);
    assert.equal(P.leftHre('BOHEMIA', view()), false);
    state.hreLeft = { BOHEMIA: true, BURGUNDY: true };
    assert.equal(P.leftHre('bohemia', view()), true);
    assert.equal(P.leftHre('SEINE', view()), false);
    assert.equal(map.provinceByName.Praha.hre, true);
    assert.match(P.hreDescription('partial', true), /Частично внутри границы СРИ.*Вне СРИ/);
});

function hudTable() {
    const registry = new Map(), actions = [];
    class El {
        constructor() {
            this.children = []; this.dataset = {}; this.attrs = {}; this.value = ''; this.style = {};
            this.textContent = ''; this.hidden = false; this.disabled = false; this.htmlWrites = 0;
            this.classList = { toggle() {}, add() {}, remove() {} };
        }
        set innerHTML(value) { this._html = value; this.htmlWrites++; }
        get innerHTML() { return this._html || ''; }
        get options() { return this.children; }
        appendChild(el) { this.children.push(el); return el; }
        querySelector(sel) { if (!registry.has(sel)) registry.set(sel, new El()); return registry.get(sel); }
        querySelectorAll(sel) { return sel === '[data-layer]' ? buttons : []; }
        setAttribute(name, value) { this.attrs[name] = value; }
        removeAttribute(name) { delete this.attrs[name]; }
        addEventListener() {} focus() {}
    }
    const buttons = Object.keys(P.mapLayers).map(layer => {
        const el = new El(); el.dataset.layer = layer; return el;
    });
    const document = { body: new El(), createElement: () => new El(), addEventListener() {} };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], { document });
    const hud = env.get('EUHud'); hud.init();
    const { state, view, map } = table();
    hud.onViewAction((action, value) => actions.push({ action, value }));
    hud.setMapLayer('political', map); hud.setTurn(view());
    const click = layer => hud._click({ target: { closest: () => buttons.find(b => b.dataset.layer === layer) } });
    return { hud, state, view, buttons, click, actions, legend: registry.get('#eu-layer-legend') };
}

test('all four native map buttons expose one pressed mode; switching restores or hides its legend', () => {
    const { hud, buttons, click, legend, actions } = hudTable();
    for (const layer of Object.keys(P.mapLayers)) assert.match(hud.root.innerHTML, new RegExp(`data-layer="${layer}"`));
    for (const layer of ['religion', 'hre', 'trade', 'political', 'religion']) {
        click(layer);
        assert.equal(hud._mapLayer, layer);
        assert.equal(buttons.filter(b => b.attrs['aria-pressed'] === 'true').length, 1);
        assert.equal(buttons.find(b => b.dataset.layer === layer).attrs['aria-pressed'], 'true');
        assert.equal(legend.hidden, !['religion', 'hre', 'trade'].includes(layer));
    }
    assert.deepEqual(actions.map(a => a.value), ['religion', 'hre', 'trade', 'political', 'religion']);
    assert.ok(actions.every(a => a.action === 'layer'));
    assert.match(legend.innerHTML, /Католичество/);
    const writes = legend.htmlWrites;
    hud.setMapLayer('religion'); assert.equal(legend.htmlWrites, writes, 'no repeated live-region announcements for the same key');
    hud.setMapLayer('trade'); assert.equal(legend.hidden, false, 'trade carries its own legend');
    hud.setMapLayer('religion'); assert.equal(legend.hidden, false); assert.equal(hud._mapLayer, 'religion');
    assert.equal(hud.setMapLayer('__proto__'), false); assert.equal(hud._mapLayer, 'religion');
});

test('religion legend follows new snapshots and shows only faiths actually present on the map', () => {
    const { hud, state, view, legend, click } = hudTable();
    click('religion');
    assert.doesNotMatch(legend.innerHTML, /Протестантизм|Контрреформация/);
    for (const id of ['catholic', 'orthodox', 'muslim', 'diverse']) {
        assert.ok(legend.innerHTML.includes(P.religions[id].label));
        assert.ok(legend.innerHTML.includes(P.religions[id].color));
    }
    // "Не указаны" is a painter's fallback, not a faith: the legend omits it.
    assert.ok(!legend.innerHTML.includes(P.religions.unknown.label));
    state.areaFaiths = { SEINE: 'protestant', BOHEMIA: 'counter-reformed' };
    hud.setTurn(view());
    assert.equal(hud._mapLayer, 'religion');
    assert.match(legend.innerHTML, /Протестантизм/); assert.match(legend.innerHTML, /Контрреформация/);
    state.areaFaiths = {}; hud.setTurn(view());
    assert.doesNotMatch(legend.innerHTML, /Протестантизм|Контрреформация/);
});

test('imperial legend and Area inspector distinguish the fixed boundary from current exclusion', () => {
    const { hud, state, view, legend, click } = hudTable();
    click('hre');
    assert.match(legend.innerHTML, /Священная Римская империя · 1444/);
    assert.match(legend.innerHTML, /Курфюршеские области/);
    assert.doesNotMatch(legend.innerHTML, /Жетон «Вне СРИ»/);
    state.hreLeft = { BOHEMIA: true }; hud.setTurn(view());
    assert.match(legend.innerHTML, /Жетон «Вне СРИ»/);
    assert.ok(legend.innerHTML.includes(P.empireColors.left));
    hud.showArea('BOHEMIA', [], [], { faith: 'diverse', hre: 'inside', hreLeft: true, open: false });
    assert.match(hud._els.info.innerHTML, /Смешанная вера/);
    assert.match(hud._els.info.innerHTML, /Внутри границы СРИ.*Вне СРИ/);
    state.hreLeft = {}; hud.setTurn(view());
    assert.doesNotMatch(legend.innerHTML, /Жетон «Вне СРИ»/);
    assert.equal(hud._mapLayer, 'hre');
});
