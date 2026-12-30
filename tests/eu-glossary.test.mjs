// Tests for EUGlossary, interactive card term/icon/map-link annotations,
// '?' help buttons, 0.5-second hover-hold popover, modal dialog top-layer
// reparenting, return-to-card chip, and EUWorld3D.highlightEntity.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

    // Mission imperatives: "Оккупируйте, владейте или вассализируйте" each lead to their term.
    const s4 = P.rich('Оккупируйте, владейте или вассализируйте все провинции в 3+ областях курфюрстов.');
    assert.match(s4, /data-term="occupation">Оккупируйте<\/span>/);
    assert.match(s4, /data-term="own">владейте<\/span>/);
    assert.match(s4, /data-term="vassal">вассализируйте<\/span>/);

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

test('EUHud codex enforces 500ms hover hold, opens on disabled action ?, reparents into dialog, and returns from map link', () => {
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

    // 1. Hover must wait strictly 500 ms
    termEl.dispatch('mouseover');
    assert.equal(termEl.classList.contains('is-charging'), true);
    clock.advance(499);
    assert.equal(tip.hidden, true, 'must stay hidden before 500ms');
    clock.advance(1);
    assert.equal(tip.hidden, false, 'must open at 500ms');
    assert.match(tip.innerHTML, /Династический брак/);
    assert.equal(tip.parentNode, dialog, 'must reparent into open modal dialog top layer');
    assert.equal(H._tipPinned, false);

    // 2. Leaving before 500ms cancels opening
    H._hideCodex(true);
    termEl.dispatch('mouseover');
    clock.advance(250);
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

    // Help buttons show the same glossary on hover as on click.
    H._hideCodex(true);
    siegeQ.dispatch('mouseover'); clock.advance(500);
    assert.equal(tip.hidden, false); assert.match(tip.innerHTML, /Осада/);
    H._hideCodex(true); siegeQ.click();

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

    // The effect description itself contains navigable explanations, not plain text.
    H._showCodexTerm('secondaryUnrest', termEl, true);
    assert.match(tip.innerHTML, /data-term="unrest">беспорядками/);
    assert.match(tip.innerHTML, /data-term="rebelDice">кубик мятежников/);
    assert.doesNotMatch(tip.innerHTML, /игроки бросают/i);
    const nestedDie = new MockEl('span', { classes: ['eu-term'], dataset: { term: 'rebelDice' } });
    tip.appendChild(nestedDie); nestedDie.click();
    assert.match(tip.innerHTML, /Кубики мятежников/);
    assert.equal(H._tipHistory.at(-1).id, 'secondaryUnrest');
    H._codexBack();
    assert.match(tip.innerHTML, /Беспокойство и восстания/);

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
    assert.deepEqual(JSON.parse(JSON.stringify(viewActions[0])), ['mapLink', { kind: 'realm', id: 'muscovy', label: 'Московия', alt: '', pick: false }]);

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

test('UX overhaul: unique NPR coats, localized reactive event with ruler compare, cube reserve, bot log dedup, open-info dossier, and CSS guards', () => {
    const { get } = loadScripts([
        'js/eu/EUData.js',
        'js/eu/EUGeography.js',
        'js/eu/EURulesData.js',
        'js/eu/EULocaleRu.js',
        'js/eu/EULocaleRuEvents.js',
        'js/eu/EUI18n.js',
        'js/eu/EUGlossary.js',
        'js/eu/EUPresentation.js',
        'js/eu/EUContentUI.js',
    ]);
    const P = get('EUPresentation');
    const CUI = get('EUContentUI');
    const DATA = get('EU_DATA');
    get('EUI18n').set('ru');

    // 1. Every printed realm gets a unique coat of arms SVG (no shared star fallback).
    const seen = new Set();
    for (const r of DATA.realms.realms) {
        const svg = P.shield(r.id);
        assert.equal(seen.has(svg), false, `duplicate shield for ${r.id}`);
        seen.add(svg);
    }
    assert.ok(seen.size >= 180);

    // 2. Reactive event text (Wars of the Roses 103-1 B) resolves to Russian with interactive tokens + ruler comparison.
    const view = {
        you: { seat: 0 },
        seats: [
            { seat: 0, name: 'Host', realm: 'england', you: true },
            { seat: 2, name: 'Bot', realm: 'france' },
        ],
        mats: {
            0: { id: 'england', ruler: { name: 'Henry VI Lancaster', skill: { adm: 1, dip: 1, mil: 1 }, mortality: 'квадрат' }, influence: [{ area: 'FRANCE', value: 2 }] },
            2: { id: 'france', bot: true, ruler: { name: 'Charles VII', skill: { adm: 3, dip: 3, mil: 2 } }, influence: [{ area: 'FRANCE', value: 1 }], missionCount: 2, missionsDone: ['M-01'] },
        },
        diplo: {
            marriages: [], alliances: [], maxMarriages: 3, maxAlliances: 3,
            influencePerTurn: 2, influenceMax: 5,
            cubes: { free: 24, used: 6, max: 30 },
            options: { marriage: [], alliance: [], combined: [], forge: [] },
        },
        nprOverlords: { burgundy: 'france' },
        nprAllies: [{ bot: 'france', realm: 'scotland' }],
        nprUnrest: { scotland: ['Lothian'] },
        eventResolution: {
            id: '103-1', title: 'Wars of the Roses', actor: 2, seat: 0, option: 'B', waitingBattle: false,
            decision: {
                token: 2,
                text: '›England loses 1 [Stability] and 1 [Prestige]. You gain 1 [Diplomatic Power].',
                variants: [
                    { id: 'yes', label: 'Назначить: Edward IV', choices: [] },
                    { id: 'no', label: 'Сохранить правителя', choices: [] },
                ],
            },
        },
    };
    const evHtml = CUI.event(view);
    assert.match(evHtml, /data-map-id="england"[^>]*>Англия<\/span>\s+теряет 1/);
    assert.doesNotMatch(evHtml, /›England loses/);
    assert.match(evHtml, /eu-tok-/);
    // Ruler stats live only in the opened card («Открыть карту»), never inline in the panel.
    assert.doesNotMatch(evHtml, /ruler-compare/);
    assert.match(evHtml, /Эдуард IV/);
    assert.match(evHtml, /Франция/);

    // 3. Cube reserve is always rendered in diplomacy panel even when influenceAction is empty.
    const dipHtml = CUI.diplomacy(view);
    assert.match(dipHtml, /24\/30/);

    // 4. Shared status/influence helpers reflect exact state shapes (nprAllies array, nprUnrest array, nprOverlords).
    assert.equal(P.overlordOf(view, 'burgundy'), 'france');
    assert.deepEqual([...P.alliesOf(view, 'scotland')], ['france']);
    assert.equal(P.cityStatus(view, 'Lothian', 'scotland', null).unrest, true);
    assert.equal(P.cityStatus(view, 'Ayrshire', 'scotland', null).unrest, false);
    const inf = P.areaInfluence(view, 'france');
    assert.deepEqual(JSON.parse(JSON.stringify(inf)), [
        { realm: 'england', value: 2, mine: true },
        { realm: 'france', value: 1, mine: false },
    ]);

    // 5. CSS enforces 0.5s charge animation, high-contrast dark-backed area labels, and visible MIL token icon on primary buttons.
    const css = readFileSync('assets/eu/eu3d.css', 'utf8');
    assert.match(css, /animation:\s*euCodexCharge\s+0\.5s/);
    assert.match(css, /button\.primary\s+\.eu-tok-mil\s*\{[^}]*color:\s*#ffc5b8/);
    assert.match(css, /\.inspector-actions\s+button\.primary\s*>\s*\.eu-icon/);
    assert.match(css, /\.area-label\s*\{[^}]*background:\s*#0c1c21a8/);
});

test('tooltip audit: accurate rules, ship classes, no tabletop jargon, valid UI data-terms & map aliases', () => {
    const ctx = loadScripts([
        'js/eu/EUData.js',
        'js/eu/EUGeography.js',
        'js/eu/EUAtlasData.js',
        'js/eu/EUMap.js',
        'js/eu/EULocaleRu.js',
        'js/eu/EULocaleRuEvents.js',
        'js/eu/EUI18n.js',
        'js/eu/EUGlossary.js',
        'js/eu/EUPresentation.js',
    ]);
    const G = ctx.get('EUGlossary');
    const P = ctx.get('EUPresentation');
    const D = ctx.get('EU_DATA');
    const RUC = ctx.get('EU_LOCALE_RU_CONTENT');
    const I = ctx.get('EUI18n');
    const map = ctx.get('EUMap').build(1444);

    // 1. Manpower stays free of mercenary comparison; mercenary owns exact hire/upkeep costs.
    const mp = G.entries.manpower;
    const mpText = [...(mp.summary || []), ...(mp.rules || []).flat(), ...(mp.tip || [])].join(' ');
    assert.doesNotMatch(mpText, /наёмник|mercenar|вдвое/i);
    const mercRu = G.entries.mercenary.summary[0] + ' ' + G.entries.mercenary.rules.map(r => r[0]).join(' ');
    assert.match(mercRu, /на 2 дуката/);
    assert.match(mercRu, /2 дуката за раунд вместо 1/);

    // 2. No wrong ½-per-pair math or awkward tabletop phrasing.
    const allGlossaryRu = Object.values(G.entries).map(e => [e.summary?.[0], ...(e.rules || []).map(r => r[0]), e.tip?.[0]].join(' ')).join('\n');
    assert.doesNotMatch(allGlossaryRu, /½ дуката за пару|считаются парами|деревянных кубиков|стоящий купец|на планшете/i);
    assert.doesNotMatch(G.entries.battleDice.rules.map(r => r[0]).join(' '), /череп/i);
    assert.match(G.entries.vassal.rules[0][0], /два вассала.*1 дукат/);
    assert.match(G.entries.ships.rules.map(r => r[0]).join(' '), /в порту.*бесплатно/i);

    // 3. Dedicated ship-class, army, port, and ruler entries exist and ENGLAND-r01c02 links both ship classes + admiral.
    for (const id of ['lightShip', 'heavyShip', 'galley', 'army', 'port', 'ruler']) {
        assert.ok(G.entries[id], `missing glossary entry: ${id}`);
        assert.ok(G.entries[id].title[0] && G.entries[id].title[1], `missing bilingual title: ${id}`);
        assert.ok(P.paths[G.entries[id].icon], `invalid icon for ${id}: ${G.entries[id].icon}`);
    }
    const [engReq, engRew] = RUC.missions['ENGLAND-r01c02'];
    const reqHtml = P.rich(engReq);
    const rewHtml = P.rich(engRew);
    assert.match(reqHtml, /data-term="heavyShip"[^>]*>тяжёлых корабля<\/span>/);
    assert.match(reqHtml, /data-term="lightShip"[^>]*>лёгких корабля<\/span>/);
    assert.match(rewHtml, /data-term="leader"[^>]*>адмирала<\/span>/);

    // 4. EN stability includes +3 overflow clause; termForAction maps openEvents -> event.
    assert.match(G.entries.stability.rules.map(r => r[1]).join(' '), /\+2 ADM/);
    assert.equal(G.termForAction('openEvents'), 'event');

    // 5. Phase IV incomeTip does not claim trade is collected in Income phase.
    assert.doesNotMatch(I.table.ru['phase.incomeTip'], /торговл/i);
    assert.doesNotMatch(I.table.en['phase.incomeTip'], /trade/i);

    // 6. Every ruMapAliases target exists in EU_DATA / EUMap.
    const realmIds = new Set(D.realms.realms.map(r => r.id));
    const areaIds = new Set(Object.keys(map.areaByName));
    const cityIds = new Set(Object.keys(map.provinceByName));
    for (const [alias, kind, id] of G.ruMapAliases) {
        if (kind === 'realm') assert.ok(realmIds.has(id), `broken realm alias: ${alias} -> ${id}`);
        if (kind === 'area') assert.ok(areaIds.has(id), `broken area alias: ${alias} -> ${id}`);
        if (kind === 'city') assert.ok(cityIds.has(id), `broken city alias: ${alias} -> ${id}`);
    }

    // 7. Every literal data-term / helpBtn / _help identifier in UI files resolves in EUGlossary.
    for (const file of ['js/eu/EUHud.js', 'js/eu/EUContentUI.js', 'js/eu/EUPresentation.js']) {
        const src = readFileSync(file, 'utf8');
        for (const m of src.matchAll(/(?:data-term="([a-zA-Z0-9.]+)"|(?:helpBtn|_help)\('([a-zA-Z0-9.]+)')/g)) {
            const id = m[1] || m[2];
            assert.ok(G.resolveId(id), `unresolved glossary term "${id}" in ${file}`);
        }
    }
});




test('"own" and "occupy" are distinct rulebook terms, each with its own help entry and annotated verbs', () => {
    const G = loadGlossaryEnv().get('EUGlossary');
    assert.ok(G.entries.own && G.entries.occupation);
    assert.match(G.entries.own.summary[0], /ваш город.*жетон оккупации исключают владение/);
    assert.match(G.entries.occupation.summary[0], /временно контролирует/);
    const terms = html => [...html.matchAll(/data-term="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(terms(G.annotateHtml('Победа: владеть или занимать Вену.', { map: false })), ['own', 'occupation']);
    assert.deepEqual(terms(G.annotateHtml('You win if you Own or Occupy Wien.', { lang: 'en', map: false })), ['own', 'occupation']);
});

test('every printed faith has its own hint and the area label points at it', () => {
    const EUGlossary = loadGlossaryEnv().get('EUGlossary');
    for (const faith of ['catholic', 'orthodox', 'muslim', 'protestant', 'counter-reformed', 'diverse']) {
        const id = EUGlossary.faithTerm(faith);
        assert.ok(id && EUGlossary.entries[id], faith + ' has a glossary entry');
        assert.ok(EUGlossary.entries[id].rules.length >= 2, faith + ' says what it does');
    }
    assert.equal(EUGlossary.faithTerm('sunni'), 'muslim');
    assert.equal(EUGlossary.faithTerm('inti'), null);
    assert.match(EUGlossary.entries.orthodox.rules[0][0], /−1 до 0/);
});

test('colonist help explains spending, colonization and distant alliances rather than acquisition', () => {
    const {get} = loadGlossaryEnv();
    const entry = get('EUGlossary').get('colonist');
    const text = [entry.summary[0], ...entry.rules.map(row => row[0])].join(' ');
    assert.match(text, /Обычно цена — 4/);
    assert.match(text, /заменяет 1 административную власть/);
    assert.match(text, /знак претензии исчезнет, а вместо него появится ваш малый город/);
    assert.match(text, /учитывайте колонистов как влияние.*Не тратьте их при заключении союза/);
    assert.match(text, /При призыве этого союзника на войну потратьте колонистов вместо влияния/);
    assert.doesNotMatch(text, /получается по событиям/i);
});

test('Cardinal and Curia help renders income and discounts as interactive resource icons', () => {
    const env = loadGlossaryEnv(), G = env.get('EUGlossary'), P = env.get('EUPresentation');
    const entry = G.get('cardinal');
    for (const [lang, index] of [['ru', 0], ['en', 1]]) {
        env.get('EUI18n').lang = lang;
        const html = P.rich(entry.rules[0][index], {excludeTerm:'cardinal', map:false});
        for (const term of ['dip', 'adm', 'ducats']) {
            assert.match(html, new RegExp('data-term="' + term + '"'));
        }
        assert.match(html, /\+1\s*<span[^>]+data-term="dip"/);
        assert.match(html, /−1\s*<span[^>]+data-term="adm"/);
        assert.match(html, /−1\s*<span[^>]+data-term="ducats"/);
        assert.doesNotMatch(html, /\bADM\b|\bDIP\b|УПР|ДИП|\[Administrative Power\]/);
    }
});

test('CB reference vocabulary resolves to the same explanations in causes and peace terms', () => {
    const G = loadGlossaryEnv().get('EUGlossary');
    for (const [lang, text, id] of [
        ['ru', 'жетон спорного наследства', 'disputedSuccession'], ['ru', 'с жетоном спорного наследства', 'disputedSuccession'],
        ['en', 'disputed succession token', 'disputedSuccession'], ['en', 'CB token', 'cbToken'], ['ru', 'жетон CB', 'cbToken'],
        ['ru', 'жетон отлучения', 'excommunication'], ['en', 'excommunicated', 'excommunication'],
        ['ru', 'действующего крестового похода', 'crusade'], ['en', 'current crusade area', 'crusade'],
    ]) assert.ok(G.annotateHtml(text, {lang, map:false}).includes(`data-term="${id}"`), text);
});
