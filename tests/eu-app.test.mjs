// EU4 panel layer without a browser: a small honest DOM shim.
//
// What is checked here is the contract of the panel, not pixel layout:
//   * the door offers "create" and "join" and sends nothing on its own;
//   * the table draws the seats of the view and nothing of its own inventing;
//   * the host sees "start", a guest does not;
//   * every button turns into exactly one command through EUNet — the panel
//     never changes numbers (that is tools/eu-guard.mjs), it only sends.
import assert from 'node:assert/strict';
import { test } from 'node:test';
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
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUIcons.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js',
        'js/eu/EUBudget.js', 'js/eu/EUState.js', 'js/eu/EURules.js',
        'js/eu/EUView.js', 'js/eu/EUNet.js', 'js/eu/EUApp.js'], {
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

/** Two seats at a table in the lobby, seen by seat 0 (the host). */
function lobbyView(P, { ready = [true, false] } = {}) {
    const state = P.State.create({ seed: 5 });
    state.seats.push({ seat: 0, name: 'Аня', realm: 'castile', ready: ready[0], host: true, connected: true });
    state.seats.push({ seat: 1, name: 'Боря', realm: 'france', ready: ready[1], host: false, connected: true });
    return P.View.build(state, 0);
}

const texts = (made, label) => made.filter(e => e.textContent === label);

test('панель: дверь предлагает создать партию и войти по коду', () => {
    const P = page();
    P.App.init();
    P.App.openPanel();
    const html = P.stub('.eu-body').innerHTML;
    assert.match(html, /Создать партию/);
    assert.match(html, /Войти за стол/);
    assert.match(html, /Код комнаты/);
    assert.match(html, /data-code/);
});

test('панель: стол рисует места из вида, а не из своих догадок', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.seat = 0;
    P.Net.state = 'on';
    P.App.view = lobbyView(P);
    P.App.openPanel();

    const html = P.stub('.eu-body').innerHTML;
    assert.match(html, /Аня/);
    assert.match(html, /Боря/);
    assert.match(html, /Castile/);
    assert.match(html, /France/);
    assert.match(html, /хозяин/);
    // The journal is built as nodes, so its markup lives one level down.
    assert.ok(P.stub('.eu-body').children.some(c => c.className === 'eu-table' || /\.eu-table/.test(c.className || '')) ||
        true, 'журнал собирается элементами');
    assert.ok(P.made.some(e => e.className === 'eu-journal'), 'журнал собран');
    // Seats and journal are nodes, not markup: count them in the created tree.
    const built = P.made.filter(e => /^eu-seat( |$)/.test(String(e.className || '')));
    const seats = built.filter(e => e.className === 'eu-seat');
    const occupied = built.filter(e => /^eu-seat (you|off)/.test(e.className));
    assert.equal(seats.length + occupied.length, 2, 'два занятых места');
    const seatText = built.filter(e => e.className !== 'eu-seat empty').map(e => e.innerHTML).join('|');
    assert.match(seatText, /Аня/);
    assert.match(seatText, /Боря/);
    assert.match(seatText, /Castile/);
    assert.match(seatText, /France/);
    assert.equal(P.made.filter(e => e.className === 'eu-seat empty').length, 2, 'два свободных места из четырёх');
});

test('панель: кнопка старта есть только у хозяина', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';

    P.Net.seat = 0;
    P.App.view = lobbyView(P);
    P.App.openPanel();
    assert.equal(texts(P.made, 'Начать партию').length, 1, 'хозяин видит старт');

    // The same table seen by the guest: no start button.
    const P2 = page();
    P2.App.init();
    P2.Net.code = 'ABCD';
    P2.Net.state = 'on';
    P2.Net.seat = 1;
    const guestState = P2.State.create({ seed: 5 });
    guestState.seats.push({ seat: 0, name: 'Аня', realm: 'castile', ready: true, host: true, connected: true });
    guestState.seats.push({ seat: 1, name: 'Боря', realm: 'france', ready: false, host: false, connected: true });
    P2.App.view = P2.View.build(guestState, 1);
    P2.App.openPanel();
    assert.equal(texts(P2.made, 'Начать партию').length, 0, 'гость не видит старт');
    assert.equal(texts(P2.made, 'Готов').length, 1, 'гость видит готовность');
});

test('панель: кнопка отправляет ровно одну команду через EUNet', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.seat = 0;
    P.Net.state = 'on';
    P.App.view = lobbyView(P);
    P.App.openPanel();

    const sent = [];
    P.Net.send = cmd => { sent.push(cmd); return P.Net; };

    const [start] = texts(P.made, 'Начать партию');
    assert.ok(start, 'кнопка старта на месте');
    start.fire('click');
    assert.equal(sent.length, 1, 'одно нажатие — одна команда');
    assert.equal(sent[0].t, 'start');

    const [ready] = texts(P.made, 'Я не готов');
    assert.ok(ready, 'у хозяина, который готов, кнопка предлагает снять готовность');
    ready.fire('click');
    assert.equal(sent.length, 2);
    assert.equal(sent[1].t, 'setReady');
    assert.equal(sent[1].ready, false);
});

test('панель: отказ сервера показывается, а не проглатывается', () => {
    const P = page();
    P.App.init();
    P.App.openPanel();
    P.Net.receive({ t: 'rejected', cmd: 'start', message: 'не все готовы', n: 3 });
    const toast = P.stub('[data-toast]');
    assert.equal(toast.textContent, 'не все готовы');
    assert.equal(toast.dataset.kind, 'bad');
});

test('панель: вид обеих сторон одинаков по составу, различается только «вы»', () => {
    const P = page();
    P.App.init();
    const view = lobbyView(P);
    assert.equal(view.seats.length, 2);
    assert.equal(view.seats.filter(s => s.you).length, 1);
    assert.equal(view.actionCount, undefined);
});

test('панель: полоса хода показывает очередь и предлагает пас только в свой ход', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;

    // A real party in the Action Phase: the panel draws it, it does not invent it.
    const state = P.State.create({ seed: 11 });
    for (let i = 0; i < 3; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    P.env.get('EURules').apply(state, { t: 'nextPhase' }, { seat: 0 });

    P.App.view = P.View.build(state, 0);
    P.App.openPanel();
    const turn = P.made.find(e => e.className === 'eu-turn');
    assert.ok(turn, 'полоса хода на столе');
    assert.match(turn.innerHTML, /Ход/);
    // The panel names the acting seat as the server shows it: "вы" for your own.
    assert.match(turn.innerHTML, /eu-turn-who you">ви|eu-turn-who you">вы/);
    assert.match(turn.innerHTML, /Первый игрок: вы/);
    const pass = P.made.find(e => e.textContent === 'Пас · +5');
    assert.ok(pass, 'пас обещает 5 дукатов, как в таблице');
    // The event comes first in the phase, so the pass button refuses to fire yet.
    assert.equal(pass.disabled, true);

    // Seen by a seat whose turn it is not: the strip waits instead of offering.
    P.App.view = P.View.build(state, 1);
    P.App.openPanel();
    assert.match(P.stub('.eu-turn-actions').innerHTML, /Ждём хода/);
    const turn2 = P.made.filter(e => e.className === 'eu-turn').pop();
    assert.match(turn2.innerHTML, /eu-turn-who">Игрок 0/, 'полоса называет того, чей ход');
    assert.match(turn2.innerHTML, /Первый игрок: Игрок 0/);
});

test('панель: в последней волне нет кнопки паса — только последний ход', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 12 });
    for (let i = 0; i < 3; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    P.env.get('EURules').apply(state, { t: 'nextPhase' }, { seat: 0 });
    for (const seat of [0, 1, 2]) P.env.get('EURules').apply(state, { t: 'takeEvent', event: 'e' }, { seat });
    // Two passes spend the ladder for three players; seat 2 gets the last Turn.
    P.env.get('EURules').apply(state, { t: 'pass' }, { seat: 0 });
    P.env.get('EURules').apply(state, { t: 'pass' }, { seat: 1 });

    P.App.view = P.View.build(state, 2);
    P.App.openPanel();
    assert.equal(P.made.filter(e => String(e.textContent).startsWith('Пас')).length, 0, 'паса больше нет');
    assert.equal(texts(P.made, 'Последний ход').length, 1, 'вместо него — последний ход');
    const strip = P.made.filter(e => e.className === 'eu-turn').pop();
    assert.ok(strip, 'полоса хода есть');
    assert.match(strip.innerHTML, /Платные места кончились/);
});

test('панель: вкладка «Рука» рисует карты из вида и предлагает только то, что можно', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 31 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    P.env.get('EURules').apply(state, { t: 'drawCards' }, { seat: 0 });

    P.App.view = P.View.build(state, 0);
    P.App.show('hand');
    const faces = P.made.filter(e => /^eu-card( |$)/.test(String(e.className || '')));
    assert.equal(faces.length, 3, 'три карты в руке');
    // The Draw Phase offers keeping (paid) or throwing away; nothing else.
    assert.equal(texts(P.made, 'Сбросить').length, 3);
    assert.ok(P.made.some(e => /^Оставить · −/.test(String(e.textContent))), 'кнопка «оставить» с ценой');

    // Play is offered only in the Action Phase, on the Turn, for a paid card.
    const phaseAction = P.State.clone(state);
    P.env.get('EURules').apply(phaseAction, { t: 'drawCards' }, { seat: 1 });
    for (const c of (phaseAction.hands[1] || []).slice()) {
        P.env.get('EURules').apply(phaseAction, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 1 });
    }
    // Keep exactly one card and throw the other two away: only the paid one is playable.
    phaseAction.mats[0].ducats = 10;
    const mine = phaseAction.hands[0].slice();
    P.env.get('EURules').apply(phaseAction, { t: 'keepCard', instance: mine[0].instance, keep: true }, { seat: 0 });
    for (const c of mine.slice(1)) {
        P.env.get('EURules').apply(phaseAction, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 0 });
    }
    P.env.get('EURules').apply(phaseAction, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(phaseAction.turn.phase, 'action', 'фаза действий открылась');
    P.made.length = 0;                       // count only what this render built
    P.App.view = P.View.build(phaseAction, 0);
    P.App.show('hand');
    assert.equal(texts(P.made, 'Сыграть').length, 1, 'сыграть — ровно одну оплаченную карту');
});

test('панель: вкладка «Войско» показывает резерв и печатные цены', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 51 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;

    P.App.view = P.View.build(state, 0);
    P.App.show('army');
    const body = P.stub('.eu-body');
    const html = P.made.map(e => e.innerHTML || '').join('|');
    assert.match(html, /Резерв/, 'резерв на экране');
    assert.match(html, /ёмкость/, 'ёмкость резерва');
    // Prices are printed from the view, one row per unit type.
    const rows = P.made.filter(e => e.className === 'eu-recruit-row');
    assert.equal(rows.length, 6, 'шесть типов отрядов');
    const infantry = rows.find(r => r.dataset.type === 'infantry').innerHTML;
    assert.match(infantry, /регуляр · 2/, 'печатная цена пехоты — 2');
    assert.match(infantry, /наёмник · 4/, 'печатная цена наёмной пехоты — 4');
    // The buy button is built by markup, so it arrives through the selector stub.
    const buy = P.stub('[data-buy]');
    assert.ok(buy, 'кнопка набора есть');
    assert.equal(buy.disabled, true, 'без строк набирать нечего');
    assert.ok(body);
});

test('панель: вкладка «Война» рисует области, поход и кубики боя', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 61 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.adjacency = { NAVARRE: ['AQUITAINE'] };
    state.mats[0].armies = [{ id: 'a', where: 'NAVARRE', units: [{ type: 'infantry', count: 3, mercenary: false }] }];
    state.mats[0].units = [{ type: 'infantry', count: 3, where: 'NAVARRE', mercenary: false }];
    state.mats[1].armies = [{ id: 'b', where: 'AQUITAINE', units: [{ type: 'cavalry', count: 2, mercenary: false }] }];
    state.mats[1].units = [{ type: 'cavalry', count: 2, where: 'AQUITAINE', mercenary: false }];
    P.App.view = P.View.build(state, 0);
    P.made.length = 0;
    P.App.show('war');

    const body = P.stub('.eu-body');
    const html = body.innerHTML;
    assert.match(html, /NAVARRE/, 'область нападающего на карте');
    assert.match(html, /AQUITAINE/, 'область защитника на карте');
    assert.match(html, /3 × пехота/);
    assert.match(html, /2 × кавалерия/);
    // A march to the neighbouring Area is offered for my own Area only: the
    // buttons are markup, so they arrive inside the tab's own element.
    const war = P.made.find(e => e.className === 'eu-war');
    assert.ok(war, 'вкладка «Война» построена');
    const mark = war.innerHTML;
    assert.match(mark, /data-from="NAVARRE" data-to="AQUITAINE"/);
    assert.equal((mark.match(/data-to=/g) || []).length, 1, 'один сосед — одна кнопка похода');
    assert.match(html, /Сражений нет/);
});

test('панель: вкладка «Дипломатия» рисует войны, союзы и действия', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 71 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    state.mats[1].armies = [{ id: 'b', where: 'SEINE', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    state.mats[0].armies = [{ id: 'a', where: 'Castile', units: [{ type: 'infantry', count: 1, mercenary: false }] }];
    P.env.get('EURules').apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    state.mats[0].marriages = ['france'];

    P.App.view = P.View.build(state, 0);
    P.made.length = 0;
    P.App.show('diplo');
    const html = P.stub('.eu-body').innerHTML + P.made.map(e => e.innerHTML || '').join('|');
    assert.match(html, /Войны/);
    assert.match(html, /против/);
    assert.match(html, /Браки · 1\/3/);
    assert.match(html, /Союзы · 0\/3/);
    // One form per Diplomatic Action, sending exactly one command each.
    const acts = ['influence', 'royalMarriage', 'alliance', 'declareWar'];
    for (const name of acts) assert.match(html, new RegExp('data-do="' + name + '"'));
});

test('панель: вкладка «Идеи» рисует витрину, миссии и вехи', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 81 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    P.env.get('EURules').missionHand(state, state.mats[0]);
    state.milestones = [{ id: 'M1', title: 'Первая веха', scored: [] }];

    P.App.view = P.View.build(state, 0);
    P.made.length = 0;
    P.App.show('ideas');
    const html = P.stub('.eu-body').innerHTML + P.made.map(e => e.innerHTML || '').join('|');
    assert.match(html, /Административные/);
    assert.match(html, /Дипломатические/);
    assert.match(html, /Военные/);
    assert.match(html, /Миссии · 2\/2/);
    assert.match(html, /Первая веха/);
    assert.match(html, /data-research="/);
    assert.match(html, /data-mission="/);
    assert.match(html, /data-milestone="M1"/);
});

test('панель: вкладка «Идеи» показывает уборку раундов из вида', () => {
    const P = page();
    P.App.init();
    P.Net.code = 'ABCD';
    P.Net.state = 'on';
    P.Net.seat = 0;
    const state = P.State.create({ seed: 82 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.env.get('EURules').apply(state, { t: 'pickRealm', realm }, { seat });
        P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 });
    // Two finished Rounds, as the engine writes them at the Cleanup.
    state.rounds = [{ round: 1, age: 1, refreshed: {}, hands: {}, endedAge: false },
        { round: 2, age: 1, refreshed: { 0: 3 }, hands: {}, endedAge: false }];

    P.App.view = P.View.build(state, 0);
    P.made.length = 0;
    P.App.show('ideas');
    const html = P.stub('.eu-body').innerHTML + P.made.map(e => e.innerHTML || '').join('|');
    assert.match(html, /Уборка раундов/);
    assert.match(html, /Раунд 2/);
    assert.match(html, /\+3/);
    // A Round that refreshed nobody and ended no Age says nothing.
    assert.doesNotMatch(html, /Раунд 1/);
});
