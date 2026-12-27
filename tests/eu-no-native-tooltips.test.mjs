// Native browser tooltips are banned: the title attribute must never reach
// the DOM, whatever the UI code writes into `title` properties (hints stay
// readable for logic, the browser just never pops them up). The shim loads
// in index.html before Constants.js so it covers every UI builder.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts, ROOT } from './browser-scripts.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// A minimal Element stand-in with the platform's real title-attribute
// semantics: the IDL accessor mirrors the attribute, setAttribute writes it.
class FakeElement {
    constructor() { this.attrs = new Map(); }
    getAttribute(n) { return this.attrs.has(n) ? this.attrs.get(n) : null; }
    hasAttribute(n) { return this.attrs.has(n); }
    setAttribute(n, v) { this.attrs.set(String(n), String(v)); }
}
Object.defineProperty(FakeElement.prototype, 'title', {
    get() { return this.attrs.get('title') || ''; },
    set(v) { if (v == null) this.attrs.delete('title'); else this.attrs.set('title', String(v)); },
    configurable: true, enumerable: true,
});

function shimEnv() {
    const ctx = vm.createContext({ Element: FakeElement, HTMLElement: undefined, WeakMap });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/eu/EUNativeTooltips.js'), 'utf8'), ctx, { filename: 'js/eu/EUNativeTooltips.js' });
    return ctx;
}

test('the shim is wired in before Constants.js, before any UI is built', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const shim = html.indexOf('js/eu/EUNativeTooltips.js');
    const constants = html.indexOf('js/Constants.js');
    assert.ok(shim >= 0, 'index.html loads the shim');
    assert.ok(constants > shim, 'the shim runs before the first game script');
});

test('writing .title never creates the attribute, but stays readable', () => {
    const ctx = shimEnv();
    const el = vm.runInContext('new Element()', ctx);
    el.title = 'Доступно только в ваш ход в фазе действий';
    assert.equal(el.hasAttribute('title'), false, 'no title attribute in the DOM — nothing for the browser to pop up');
    assert.equal(el.getAttribute('title'), null);
    assert.equal(el.title, 'Доступно только в ваш ход в фазе действий', 'logic that reads .title back still works');
    el.title = '';
    assert.equal(el.title, '');
});

test('setAttribute("title") is intercepted too; other attributes pass through', () => {
    const ctx = shimEnv();
    const el = vm.runInContext('new Element()', ctx);
    el.setAttribute('title', 'Очистить только уведомления; записи останутся в журнале');
    assert.equal(el.hasAttribute('title'), false);
    assert.equal(el.title, 'Очистить только уведомления; записи останутся в журнале');
    el.setAttribute('aria-label', 'Власть монарха · Двор');
    assert.equal(el.getAttribute('aria-label'), 'Власть монарха · Двор', 'non-title attributes are untouched');
    assert.equal(el.getAttribute('title'), null);
});

test('i18n title refreshes (setAttribute after boot) stay suppressed as well', () => {
    const ctx = shimEnv();
    const el = vm.runInContext('new Element()', ctx);
    el.title = 'первый';
    el.setAttribute('title', 'второй');
    assert.equal(el.hasAttribute('title'), false);
    assert.equal(el.title, 'второй');
});

test('without Element (test stubs, non-browser contexts) the shim is a no-op', () => {
    const ctx = vm.createContext({});
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/eu/EUNativeTooltips.js'), 'utf8'), ctx, { filename: 'js/eu/EUNativeTooltips.js' });
    assert.ok(true, 'loaded without throwing');
});
