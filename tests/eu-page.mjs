// A fake DOM for the EU panel: enough for the panel's contract, nothing more.
//
// The panel builds its shell with innerHTML and then picks parts of it out by
// selector; the fake page answers selectors from one registry, so a test can
// read exactly what the panel drew. It is shared by tests that walk the whole
// panel, so the shape of the fake page is written once.
import { loadScripts } from './browser-scripts.mjs';

/** An element good enough for the panel: children, innerHTML, listeners. */
class FakeEl {
    constructor(tag = 'div') {
        this.tagName = tag;
        this.children = [];
        this.dataset = {};
        this.style = {};
        this.textContent = '';
        this._html = '';
        this._attrs = {};
        this.listeners = {};
        this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    }
    /** Markup plus the things appended to it; appended "data-" elements win. */
    set innerHTML(v) { this._html = v; if (v === '') this.children.length = 0; }
    get innerHTML() { return this._html + this.children.map(c => c.innerHTML || '').join(''); }
    /** What innerHTML "contains" for the checks: markup of this element and its tree. */
    get html() { return this.innerHTML; }
    setAttribute(k, v) { this._attrs[k] = String(v); }
    getAttribute(k) { return this._attrs[k] ?? null; }
    appendChild(c) { this.children.push(c); return c; }
    addEventListener(kind, fn) { (this.listeners[kind] || (this.listeners[kind] = [])).push(fn); }
    fire(kind, event = {}) { for (const fn of this.listeners[kind] || []) fn(event); }
    querySelector(sel) { return null; }
    querySelectorAll() { return []; }
    focus() {}
}

/** The page: one body, a registry of everything created, a selector stub. */
function page() {
    const body = new FakeEl('body');
    const made = [];
    const bySelector = new Map();
    const stub = sel => {
        if (!bySelector.has(sel)) {
            const el = new FakeEl('div');
            el.selector = sel;
            bySelector.set(sel, el);
        }
        return bySelector.get(sel);
    };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUI18n.js', 'js/eu/EUIcons.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js',
        'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js', 'js/eu/EUColonies.js', 'js/eu/EUState.js', 'js/eu/EUBotTarget.js', 'js/eu/EUBotDiplo.js', 'js/eu/EUBotCuria.js', 'js/eu/EUBotNaval.js', 'js/eu/EUBotAdmin.js', 'js/eu/EUBot.js', 'js/eu/EURules.js',
        'js/eu/EUView.js', 'js/eu/EUNet.js', 'js/eu/EUContentUI.js', 'js/eu/EUApp.js'], {
        document: { createElement: tag => { const el = new FakeEl(tag); made.push(el); return el; }, body, addEventListener() {} },
        location: { search: '', protocol: 'http:', host: '127.0.0.1:8090' },
        Store: { get: () => null, set: () => true, remove: () => {} },
        WebSocket: class { constructor() { this.readyState = 0; } addEventListener() {} send() {} close() {} },
        addEventListener() {},
    });
    // Every element resolves its selectors through the same registry: the panel
    // builds its shell with innerHTML and then picks parts of it out by name.
    // A selector finds the element the panel itself created for it: selectors
    // used by name ('.eu-body', '[data-toast]') get one stable instance each.
    const rootProto = FakeEl.prototype;
    rootProto.querySelector = function (sel) { return stub(sel); };
    return { env, body, made, stub, App: env.get('EUApp'), Net: env.get('EUNet'),
        State: env.get('EUState'), View: env.get('EUView') };
}

/** The texts of the created elements equal to a label: a button by its caption. */
export const texts = (made, label) => made.filter(e => e.textContent === label);

export { FakeEl, page };
