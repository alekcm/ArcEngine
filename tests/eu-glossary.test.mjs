// Tests for EUGlossary, interactive card term/icon/map-link annotations,
// '?' help buttons, 1-second hover-hold popover, modal dialog top-layer
// reparenting, return-to-card chip, and EUWorld3D.highlightEntity.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { loadScripts } from './browser-scripts.mjs';

const require = createRequire(import.meta.url);
const B = require('../libs/babylon.js');

function loadGlossaryEnv() {
    return loadScripts([
        'js/eu/EUData.js',
        'js/eu/EUI18n.js',
        'js/eu/EULocaleRu.js',
        'js/eu/EULocaleRuEvents.js',
        'js/eu/EUGlossary.js',
        'js/eu/EUPresentation.js',
    ]);
}

function makeFakeClock() {
    let now = 0, nextId = 1;
    const timers = new Map();
    return {
        setTimeout(fn, ms = 0) {
            const id = nextId++;
            timers.set(id, { fn, at: now + Number(ms || 0) });
            return id;
        },
        clearTimeout(id) { timers.delete(id); },
        advance(ms) {
            const target = now + ms;
            while (true) {
                let dueId = null, dueAt = Infinity;
                for (const [id, rec] of timers) {
                    if (rec.at <= target && rec.at < dueAt) { dueAt = rec.at; dueId = id; }
                }
                if (dueId == null) break;
                const rec = timers.get(dueId);
                timers.delete(dueId);
                now = rec.at;
                rec.fn();
            }
            now = target;
        },
        pending() { return timers.size; },
    };
}

class MockEl {
    constructor(tag = 'div', attrs = {}) {
        this.tagName = tag.toUpperCase();
        this.id = attrs.id || '';
        this.children = [];
        this.parentNode = null;
        this.dataset = Object.assign({}, attrs.dataset);
        this.style = {};
        this.innerHTML = '';
        this.textContent = attrs.text || '';
        this.value = '';
        this.hidden = !!attrs.hidden;
        this.disabled = !!attrs.disabled;
        this.open = !!attrs.open;
        this.title = '';
        this.isConnected = true;
        this._listeners = {};
        this._classes = new Set(attrs.classes || []);
        this.classList = {
            add: (...cs) => cs.forEach(c => this._classes.add(c)),
            remove: (...cs) => cs.forEach(c => this._classes.delete(c)),
            toggle: (c, force) => {
                const on = force === undefined ? !this._classes.has(c) : !!force;
                if (on) this._classes.add(c); else this._classes.delete(c);
                return on;
            },
            contains: c => this._classes.has(c),
        };
    }
    set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get className() { return [...this._classes].join(' '); }
    appendChild(child) {
        if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(c => c !== child);
        child.parentNode = this;
        this.children.push(child);
        return child;
    }
    contains(other) {
        let cur = other;
        while (cur) { if (cur === this) return true; cur = cur.parentNode; }
        return false;
    }
    setAttribute(k, v) {
        if (k === 'id') this.id = v;
        if (k === 'aria-label') this.ariaLabel = v;
        if (k === 'title') this.title = v;
    }
    focus() {}
    click() { this.dispatch('click', {}); }
    getBoundingClientRect() { return { left: 200, top: 200, right: 280, bottom: 224, width: 80, height: 24 }; }
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); }
    dispatch(type, extra = {}) {
        const ev = Object.assign({ type, target: this, relatedTarget: null, stopPropagation() {}, preventDefault() {} }, extra);
        let cur = this;
        while (cur) {
            for (const fn of (cur._listeners[type] || [])) fn(ev);
            cur = cur.parentNode;
        }
    }
    _matches(sel) {
        return sel.split(',').some(part => {
            const s = part.trim();
            if (!s) return false;
            if (s === 'dialog[open]') return this.tagName === 'DIALOG' && this.open;
            if (s === 'button[data-act]') return this.tagName === 'BUTTON' && 'act' in this.dataset;
            if (s === 'button[data-view-act]') return this.tagName === 'BUTTON' && 'viewAct' in this.dataset;
            if (s.startsWith('#')) return this.id === s.slice(1);
            if (s.startsWith('.')) {
                const m = s.match(/^\.([a-zA-Z0-9_-]+)(?:\[data-([a-z-]+)\])?$/);
                if (!m) return false;
                if (!this._classes.has(m[1])) return false;
                if (m[2]) {
                    const dk = m[2].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
                    return dk in this.dataset;
                }
                return true;
            }
            const am = s.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/);
            if (am) {
                const dk = am[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
                return am[2] !== undefined ? this.dataset[dk] === am[2] : dk in this.dataset;
            }
            return this.tagName.toLowerCase() === s.toLowerCase();
        });
    }
    closest(sel) {
        let cur = this;
        while (cur) { if (cur._matches && cur._matches(sel)) return cur; cur = cur.parentNode; }
        return null;
    }
    querySelectorAll(sel) {
        const out = [];
        const walk = n => { for (const c of n.children) { if (c._matches && c._matches(sel)) out.push(c); walk(c); } };
        walk(this);
        return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

test('EUGlossary covers all EU_DATA tokens, valid icons, valid related links, and RU/EN entries', () => {
    const env = loadGlossaryEnv();
    const G = env.get('EUGlossary'), P = env.get('EUPresentation'), D = env.get('EU_DATA');
    const tokens = new Set();
    for (const m of JSON.stringify(D).matchAll(/\[([A-Za-z0-9 ,;/-]+)\]/g)) {
        const s = m[1].trim();
        if (s.length <= 40 && /[A-Za-z]/.test(s) && !/^[A-Z]+-r\d/.test(s)) tokens.add(s);
    }
    assert.ok(tokens.size >= 80, `expected >= 80 tokens, got ${tokens.size}`);
    const unmapped = [...tokens].filter(t => !G.termForToken(t));
    assert.deepEqual(unmapped, [], 'all card tokens must map to a glossary entry');

    for (const [id, entry] of Object.entries(G.entries)) {
        assert.ok(P.paths[entry.icon], `${id}: icon "${entry.icon}" missing from EUPresentation.paths`);
        assert.ok(entry.title[0] && entry.title[1], `${id}: needs RU and EN titles`);
        assert.ok(entry.summary[0] && entry.summary[1], `${id}: needs RU and EN summaries`);
        for (const rel of entry.related || []) {
            assert.ok(G.resolveId(rel), `${id}: related "${rel}" does not resolve`);
        }
    }
});

test('EUPresentation.rich annotates Russian inflections, map links, icons, and avoids false positives', () => {
    const env = loadGlossaryEnv();
    const P = env.get('EUPresentation'), I = env.get('EUI18n');
    I.set('ru');

    const s1 = P.rich('Заключите брак с Мусковией и Московией.');
    assert.match(s1, /class="eu-term"[^>]*data-term="marriage">брак<\/span>/);
    assert.match(s1, /data-map-kind="realm" data-map-id="muscovy"[^>]*>Мусковией<\/span>/);
    assert.match(s1, /data-map-kind="realm" data-map-id="muscovy"[^>]*>Московией<\/span>/);

    const s2 = P.rich('Установите 4 [Influence] и 2 влияния в Королевской Венгрии или Венгерской равнине.');
    assert.match(s2, /class="eu-tok [^"]*has-term" data-term="influence"/);
    assert.match(s2, /class="eu-term"[^>]*data-term="influence">влияния<\/span>/);
    assert.match(s2, /data-map-kind="area" data-map-id="ROYAL HUNGARY"[^>]*>Королевской Венгрии<\/span>/);
    assert.match(s2, /data-map-kind="area" data-map-id="HUNGARIAN PLAIN"[^>]*>Венгерской равнине<\/span>/);

    // No false positive on capitalized preposition "Ко" (Caux)
    const s3 = P.rich('Ко двору прибыл советник. Ни одной провинции СРИ вне СРИ.');
    assert.doesNotMatch(s3, /data-map-id="Caux"/);
    assert.match(s3, /data-term="advisor">советник<\/span>/);
    assert.match(s3, /data-term="hre">СРИ<\/span>/);
    assert.match(s3, /data-term="notHre">вне СРИ<\/span>/);

    // Context disambiguation
    assert.match(P.rich('в городе Венеция'), /data-map-kind="city" data-map-id="Venezia"/);
    assert.match(P.rich('в области Богемии'), /data-map-kind="area" data-map-id="BOHEMIA"/);
    assert.match(P.rich('в Чёрном море'), /data-map-kind="sea" data-map-id="Black Sea"/);
    assert.match(P.rich('в торговом узле Саксонии'), /data-map-kind="tradeNode"/);

    // plain() stays markup-free for <option>
    assert.equal(P.plain('Заключите [Royal Marriage] с **Московией**'), 'Заключите Династический брак с Московией');

    // English passthrough
    I.set('en');
    const en = P.rich('Arrange a Royal Marriage with Muscovy and gain [Influence].');
    assert.match(en, /data-term="marriage">Royal Marriage<\/span>/);
    assert.match(en, /data-map-kind="realm" data-map-id="muscovy"[^>]*>Muscovy<\/span>/);
    assert.match(en, /data-term="influence"/);
});

test('EUHud codex enforces 1000ms hover hold, opens on disabled action ?, reparents into dialog, and returns from map link', () => {
    const clock = makeFakeClock();
    const env = loadScripts([
        'js/eu/EUData.js',
        'js/eu/EUI18n.js',
        'js/eu/EULocaleRu.js',
        'js/eu/EULocaleRuEvents.js',
        'js/eu/EUGlossary.js',
        'js/eu/EUPresentation.js',
        'js/eu/EUHud.js',
    ], {
        setTimeout: clock.setTimeout,
        clearTimeout: clock.clearTimeout,
        window: { innerWidth: 1280, innerHeight: 720 },
    });
    const H = env.get('EUHud'), I = env.get('EUI18n');
    I.set('ru');

    const root = new MockEl('div', { id: 'eu-hud' });
    const tip = new MockEl('aside', { id: 'eu-codex-tip', classes: ['eu-codex-tip'], hidden: true });
    const ret = new MockEl('div', { id: 'eu-return-card', classes: ['eu-return-card'], hidden: true });
    const dialog = new MockEl('dialog', { id: 'eu-card-dialog', open: true });
    const dialogBody = new MockEl('div');
    const titleEl = new MockEl('h2', { id: 'eu-dialog-title', text: 'Русский брак' });
    const termEl = new MockEl('span', { classes: ['eu-term'], dataset: { term: 'marriage' }, text: 'брак' });
    const mapEl = new MockEl('span', { classes: ['eu-maplink'], dataset: { mapKind: 'realm', mapId: 'muscovy', mapLabel: 'Московия' }, text: 'Московией' });
    dialogBody.appendChild(titleEl);
    dialogBody.appendChild(termEl);
    dialogBody.appendChild(mapEl);
    dialog.appendChild(dialogBody);
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => {
        dialog.open = false;
        H._hideCodex(true);
        H._dialogCard = null;
        H._dialogKind = null;
    };

    const group = new MockEl('div', { classes: ['action-group'] });
    const siegeWrap = new MockEl('span', { classes: ['act-wrap'], dataset: { wrapFor: 'siege' } });
    const siegeBtn = new MockEl('button', { dataset: { act: 'siege' }, disabled: true });
    const siegeQ = new MockEl('button', { classes: ['eu-help-q'], dataset: { helpTerm: 'act.siege' }, text: '?' });
    siegeWrap.appendChild(siegeBtn);
    siegeWrap.appendChild(siegeQ);
    group.appendChild(siegeWrap);

    root.appendChild(group);
    root.appendChild(dialog);
    root.appendChild(tip);
    root.appendChild(ret);

    H.root = root;
    H._els = { codexTip: tip, returnCard: ret, dialog, dialogBody, toast: new MockEl('div') };
    H._actions = { siege: siegeBtn };
    H._events = [{ id: 'EV-1', faceUp: true, title: 'Test', options: [] }];
    H._dialogCard = 'EV-1';
    H._dialogKind = 'event';
    H._lastControls = { canAct: true, phase: 'action' };
    const viewActions = [];
    H._onViewAction = (act, payload) => viewActions.push([act, payload]);
    root.addEventListener('click', ev => H._click(ev));
    root.addEventListener('mouseover', ev => H._codexOver(ev));
    root.addEventListener('mouseout', ev => H._codexOut(ev));

    // 1. Hover must wait strictly 1000 ms
    termEl.dispatch('mouseover');
    assert.equal(termEl.classList.contains('is-charging'), true);
    clock.advance(999);
    assert.equal(tip.hidden, true, 'must stay hidden before 1000ms');
    clock.advance(1);
    assert.equal(tip.hidden, false, 'must open at 1000ms');
    assert.match(tip.innerHTML, /Династический брак/);
    assert.equal(tip.parentNode, dialog, 'must reparent into open modal dialog top layer');
    assert.equal(H._tipPinned, false);

    // 2. Leaving before 1000ms cancels opening
    H._hideCodex(true);
    termEl.dispatch('mouseover');
    clock.advance(500);
    termEl.dispatch('mouseout', { relatedTarget: root });
    assert.equal(termEl.classList.contains('is-charging'), false);
    clock.advance(600);
    assert.equal(tip.hidden, true, 'must stay hidden when cursor leaves early');

    // 3. Clicking '?' next to a DISABLED action button opens & pins immediately
    dialog.open = false;
    siegeQ.click();
    assert.equal(tip.hidden, false);
    assert.equal(H._tipPinned, true);
    assert.equal(tip.parentNode, root);
    assert.match(tip.innerHTML, /Осада/);
    assert.deepEqual(viewActions, [], 'clicking ? must not trigger action');

    // 4. Related navigation & back button inside tooltip
    const relChip = new MockEl('span', { classes: ['codex-rel'], dataset: { term: 'artillery' } });
    tip.appendChild(relChip);
    relChip.click();
    assert.match(tip.innerHTML, /Артиллерия/);
    assert.equal(H._tipHistory.length, 1);
    const backBtn = new MockEl('button', { dataset: { tipBack: '' } });
    tip.appendChild(backBtn);
    backBtn.click();
    assert.match(tip.innerHTML, /Осада/);

    // 5. Clicking a map link inside an open card dialog emits mapLink, closes dialog, shows return chip, and reopens
    dialog.open = true;
    H._dialogCard = 'EV-1';
    H._dialogKind = 'event';
    mapEl.click();
    assert.equal(dialog.open, false);
    assert.equal(tip.hidden, true);
    assert.equal(tip.parentNode, root);
    assert.equal(ret.hidden, false);
    assert.match(ret.innerHTML, /Русский брак/);
    assert.equal(viewActions.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(viewActions[0])), ['mapLink', { kind: 'realm', id: 'muscovy', label: 'Московия', alt: '' }]);

    const retBtn = new MockEl('button', { dataset: { returnOpen: '' } });
    ret.appendChild(retBtn);
    let reopened = null;
    H.openCard = (id, kind) => { reopened = [id, kind]; H._hideReturnCard(); };
    retBtn.click();
    assert.deepEqual(reopened, ['EV-1', 'event']);
    assert.equal(ret.hidden, true);

    // 6. Hiding action hides .act-wrap and marks action-group empty
    H._lastControls = { canAct: false, phase: 'draw' };
    H.setActionEnabled('siege', false);
    assert.equal(siegeBtn.hidden, true);
    assert.equal(siegeWrap.hidden, true);
    assert.equal(group.classList.contains('empty'), true);
});

test('EUWorld3D.highlightEntity frames Muscovy, flashes labels, and clears meshes after duration', () => {
    const env = loadScripts([
        'js/eu/EUData.js',
        'js/eu/EUGeography.js',
        'js/eu/EUAtlasData.js',
        'js/eu/EUMap.js',
        'js/eu/EULocaleRu.js',
        'js/eu/EUPresentation.js',
        'js/eu/EUWorld3D.js',
    ], { BABYLON: B });
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    try {
        const W = env.get('EUWorld3D');
        const map = env.get('EUMap').build(1444);
        const moskvaLabel = { province: 'Moskva', el: new MockEl('button', { text: 'Москва' }) };
        const focusCalls = [];
        W.scene = scene;
        W._map = map;
        W._atlas = env.get('EU_ATLAS');
        W._ownerRows = new Map();
        W._cityRadii = {};
        W._labels = [moskvaLabel];
        W._tradeNodes = new Map([['saxony', { id: 'saxony', name: 'Saxony', x: 500, z: 300, baseY: 34, radius: 40, distant: false }]]);
        W._highlight = null;
        W._pulseMeshes = [];
        W._moving = [];
        W._time = 0;
        W._reducedMotion = false;
        W.camera = { target: new B.Vector3(0, 0, 0), radius: 5000, beta: 0.7 };
        W._applySchematic = () => {};
        W.focus = (x, z, r) => focusCalls.push({ x, z, r });

        const ok = W.highlightEntity({ kind: 'realm', id: 'muscovy', duration: 2.5 });
        assert.equal(ok, true);
        assert.ok(W._highlight.meshes.length >= 10, 'must create border/wash/ring meshes for Muscovy');
        assert.equal(moskvaLabel.el.classList.contains('flash-highlight'), true);
        assert.equal(focusCalls.length, 1);
        const moskva = map.provinceByName['Moskva'];
        assert.ok(Math.abs(focusCalls[0].x - moskva.x) < 1200, 'camera focused near Muscovy');
        assert.ok(Math.abs(focusCalls[0].z - moskva.z) < 1200);

        const created = W._highlight.meshes.slice();
        W.update(1.0);
        assert.ok(W._highlight, 'highlight remains active at 1.0s');
        W.update(1.6);
        assert.equal(W._highlight, null, 'highlight expires and clears at 2.6s');
        assert.equal(moskvaLabel.el.classList.contains('flash-highlight'), false);
        assert.ok(created.every(m => m.isDisposed()), 'all highlight meshes disposed');

        assert.equal(W.highlightEntity({ kind: 'area', id: 'ROYAL HUNGARY' }), true);
        assert.equal(W.highlightEntity({ kind: 'city', id: 'Brescia' }), true);
        assert.equal(W.highlightEntity({ kind: 'tradeNode', id: 'saxony' }), true);
        assert.equal(W.highlightEntity({ kind: 'realm', id: 'nonexistent', alt: 'area:BOHEMIA' }), true);
        assert.equal(W.highlightEntity({ kind: 'realm', id: 'nonexistent' }), false);
        W.clearHighlight();
    } finally {
        scene.dispose();
        engine.dispose();
    }
});
