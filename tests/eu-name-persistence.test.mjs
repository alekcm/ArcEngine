import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function browser(storage) {
    const registry = new Map();
    class El {
        constructor() {
            this.children = []; this.value = ''; this.dataset = {}; this.style = { setProperty() {} };
            this.innerHTML = ''; this.textContent = ''; this.hidden = false; this.disabled = false; this.open = false;
            this.listeners = {}; this.classList = { toggle() {}, add() {}, remove() {}, contains() { return false; } };
        }
        get options() { return this.children; }
        appendChild(child) { this.children.push(child); return child; }
        querySelector(sel) {
            if (!registry.has(sel)) {
                const el = new El();
                if (sel === '[data-lobby-name]') el.value = 'Игрок';
                registry.set(sel, el);
            }
            return registry.get(sel);
        }
        querySelectorAll() { return []; }
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
        dispatch(type) { for (const fn of this.listeners[type] || []) fn({ target: this }); }
        setAttribute() {} removeAttribute() {} focus() {} scrollIntoView() {} closest() { return null; }
    }
    const document = { body: new El(), activeElement: null, createElement: () => new El(), addEventListener() {} };
    const env = loadScripts(['js/Constants.js', 'js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'],
        { document, localStorage: storage });
    const hud = env.get('EUHud'); hud.init();
    return hud;
}

function storage(initial = {}) {
    const values = new Map(Object.entries(initial));
    return { getItem: key => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
}

function press(hud, dataset) {
    hud._click({ target: { closest: sel => sel === 'button' ? { dataset, disabled: false } : null } });
}

test('player names persist per browser and are passed to create, join and start', () => {
    const mine = storage(), friend = storage({ euName: 'Друг' });
    const first = browser(mine);
    assert.equal(first.lobbyName(), 'Игрок');
    first._els.lobbyName.value = '  Екатерина  ';
    first._els.lobbyName.dispatch('input');
    assert.equal(mine.getItem('euName'), 'Екатерина', 'persist immediately, without waiting for the server');
    assert.equal(friend.getItem('euName'), 'Друг', 'each browser keeps its own name');
    const next = browser(mine), other = browser(friend);
    assert.equal(next.lobbyName(), 'Екатерина');
    assert.equal(other.lobbyName(), 'Друг');
    const events = [];
    next._onLobby = (action, payload) => events.push({ action, payload });
    next._els.lobbyCode.value = 'abcd';
    press(next, { lobbyCreate: '' }); press(next, { lobbyJoin: '' }); press(next, { lobbyStart: '' });
    assert.deepEqual(events.map(e => [e.action, e.payload.name]), [
        ['create', 'Екатерина'], ['join', 'Екатерина'], ['start', 'Екатерина'],
    ]);
    assert.equal(events[1].payload.code, 'ABCD');
    next._els.lobbyName.value = 'Новое имя'; next._els.lobbyName.dispatch('input');
    assert.equal(browser(mine).lobbyName(), 'Новое имя', 'changing the name updates the next game');
    next._els.lobbyName.value = ''; next._els.lobbyName.dispatch('input');
    assert.equal(browser(mine).lobbyName(), 'Игрок', 'clearing the name restores the default');
});

test('existing classic-lobby name is reused safely and unavailable storage never breaks the lobby', () => {
    const legacy = browser(storage({ euName: 'Игрок <svg onload=alert(1)>' }));
    assert.equal(legacy.lobbyName(), 'Игрок <svg onload=alert(1)>');
    assert.doesNotMatch(legacy.root.innerHTML, /onload=alert/);
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    const hud = browser(blocked);
    assert.equal(hud.lobbyName(), 'Игрок');
    hud._els.lobbyName.value = 'Гость';
    assert.doesNotThrow(() => hud._els.lobbyName.dispatch('input'));
    assert.equal(hud.lobbyName(), 'Гость');
});
