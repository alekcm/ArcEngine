// EU4 V13: the Event Display (§16.2) and the mandatory Event Action. The cards
// are printed data; this file proves the deck, the row, the Ducats and the choice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, settleContent } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';
import { page as fakePage } from './eu-page.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), State: env.get('EUState'), Rules: env.get('EURules'),
        View: env.get('EUView'), Data0: env.get('EU_DATA'), Page: fakePage() };
}

const REALMS = ['castile', 'france', 'england', 'ottomans', 'portugal', 'ulm'];

/** A started party with `n` Realms. */
function party(P, n = 3) {
    const state = P.State.create({ seed: 11 });
    for (let i = 0; i < n; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < n; i++) {
        assert.equal(P.Rules.apply(state, { t: 'pickRealm', realm: REALMS[i] }, { seat: i }).ok, true);
        assert.equal(P.Rules.apply(state, { t: 'setReady', ready: true }, { seat: i }).ok, true);
    }
    assert.equal(P.Rules.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    return state;
}

/** The first face-up card on the table. */
const open = state => state.eventDisplay.find(s => s.faceUp);

/** The option a card needs: "A" when it offers a choice, nothing otherwise. */
function optionFor(state, id) {
    const card = (state.__lib || {})[id] || {};
    return card.options && card.options.length ? 'A' : undefined;
}

/** Remember the dealt card's shape, so the test can pick a plain one. */
function learn(state, P) {
    const byId = new Map(P.Data0.events.cards.map(c => [c.id, c]));
    state.__lib = {};
    for (const slot of state.eventDisplay) state.__lib[slot.id] = byId.get(slot.id) || {};
    return state;
}

/** Open the Action Phase and hand the Turn to `seat`. */
function turnOf(state, P, seat) {
    if (state.turn.phase !== 'action') P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = seat;
    if (state.mats[seat]) state.mats[seat].hasTakenTurn = false;
    return state;
}

test('события: напечатанные карты разобраны по эпохам и по типу', () => {
    const P = page();
    const book = P.Data0.events;
    assert.ok(book.cards.length > 150, 'карты событий найдены: ' + book.cards.length);
    // §16.1: the first digit of the ID is the Age; a letter marks A- and B-Events,
    // and a card without one is a Realm-specific Event.
    for (const c of book.cards) {
        assert.equal(c.age >= 1 && c.age <= 4, true, 'эпоха карты ' + c.id);
        assert.equal(['A', 'B', 'realm'].includes(c.kind), true, 'тип карты ' + c.id);
        assert.ok(c.title.length > 2, 'название карты ' + c.id);
        assert.ok(c.options.length || c.text, 'у карты ' + c.id + ' нет текста');
    }
    const a11 = book.cards.find(c => c.id === '11A-4');
    assert.equal(a11.age, 1);
    assert.equal(a11.kind, 'A');
    assert.equal(a11.mark, 'X');
    assert.equal(a11.options.length, 2, 'у карты два варианта');
    assert.equal(a11.options[0].choice, 'A');
    assert.match(a11.options[0].title, /Attract Serfs/);
    // A Realm-specific Event names its Realm as the transcription prints it.
    const realm = book.cards.find(c => c.id === '118-1');
    assert.equal(realm.kind, 'realm');
    assert.equal(realm.realm, 'aragon');
});

test('события: колода эпохи — A-события, B-события и только державы за столом', () => {
    const P = page();
    const state = party(P, 3);
    const deck = P.Rules.eventDeck(state, 1);
    const all = P.Data0.events.cards.filter(c => c.age === 1 && !c.source.includes('dd-') && !/\/fp\d-/.test(c.source));
    // Every A- and B-Event of the Age is in the deck…
    for (const c of all.filter(c => c.kind !== 'realm')) {
        assert.equal(deck.includes(c.id), true, 'в колоде нет ' + c.id);
    }
    // …and Realm-specific Events only of the seated Realms (§16.1).
    const seated = new Set(state.seats.map(s => s.realm));
    for (const c of all.filter(c => c.kind === 'realm')) {
        assert.equal(deck.includes(c.id), seated.has(c.realm), 'державное событие ' + c.id);
    }
    // The Realm-specific cards of the seated Realms are on top of the shared ones.
    const shared = all.filter(c => c.kind !== 'realm').length;
    assert.ok(deck.length > shared, 'в колоде есть и общие, и державные события');
    // The second Age is a different deck, not a continuation.
    assert.equal(P.Rules.eventDeck(state, 2).some(id => deck.includes(id)), false);
});

test('события: Papal States и Brandenburg/Prussia остаются в колодах соответствующих игроков', () => {
    const P = page();
    const state = P.State.create();
    state.seats.push({ seat: 0, realm: 'papal-states' }, { seat: 1, realm: 'brandenburg' });
    for (const [age, ids] of [[1, ['112-1', '112-2']], [3, ['313-1', '313-2']], [4, ['413-1', '413-2']]]) {
        const deck = P.Rules.eventDeck(state, age);
        for (const id of ids) assert.ok(deck.includes(id), id);
    }
    for (const id of ['313-1', '313-2', '413-1', '413-2']) {
        assert.equal(P.Data0.events.cards.find(c => c.id === id).realm, 'brandenburg', id);
    }
});

test('события: уточнение белого/серого значка не удаляет эффект и не смешивается с цветами DNPR', () => {
    const P = page();
    for (const [id, colour] of [['34A-3', 'white'], ['34A-2', 'gray']]) {
        const effects = P.Data0.events.cards.find(c => c.id === id).effects;
        assert.equal(effects.keys[0], 'powerStruggle', id);
        assert.equal(effects.powerStruggleColour, colour, id);
        assert.deepEqual(Array.from(effects.colours), [], id);
    }
    const unmarked = P.Data0.events.cards.find(c => c.id === '34A-1').effects;
    assert.ok(unmarked.keys.includes('powerStruggle'));
    assert.equal(unmarked.powerStruggleColour, undefined, 'неподписанный цвет не достраивается');
});

test('события: стол — «игроков плюс один», первые три открыты (§16.2)', () => {
    const P = page();
    const state = party(P, 4);
    const row = state.eventDisplay;
    assert.equal(row.length, 4 + P.Data.EVENT.DISPLAY_EXTRA, 'событий на столе');
    assert.equal(row.filter(s => s.faceUp).length, P.Data.EVENT.FACE_UP);
    assert.equal(row.filter(s => !s.faceUp).length, 4 + P.Data.EVENT.DISPLAY_EXTRA - P.Data.EVENT.FACE_UP);
    // The view shows the row and never the deck order.
    const v = P.View.build(state, 0);
    assert.equal(v.events.cards.length, row.length);
    assert.equal(v.events.cards[0].faceUp, true);
    assert.ok(v.events.cards[0].title.length > 0, 'открытая карта читается');
    const back = v.events.cards.find(c => !c.faceUp);
    assert.equal(back.title, '', 'закрытая карта не выдаёт название');
    assert.equal(back.options.length, 0, 'закрытая карта не выдаёт варианты');
    assert.equal(v.events.dealt, row.length);
    assert.equal(typeof v.events.left, 'number', 'остаток колоды виден числом');
});

test('события: взятие даёт дукаты с карты и кладёт 2 на оставшиеся открытые', () => {
    const P = page();
    const state = turnOf(learn(party(P, 3), P), P, 0);
    const first = open(state);
    assert.ok(first, 'на столе есть открытая карта');
    first.ducats = 5;                          // as if two players had taken before
    const ducats = state.mats[0].ducats;
    const openBefore = state.eventDisplay.filter(s => s.faceUp).map(s => s.id);
    const before = state.eventDisplay.filter(s => s.faceUp && s !== first).map(s => s.ducats || 0);
    const r = P.Rules.apply(state, { t: 'takeEvent', event: first.id, option: optionFor(state, first.id) }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    // A card with a printed decision waits for its owner: decline, the Ducats are the point.
    if (state.contentEvent) settleContent(P.env, state, null, q => (q.choices || []).some(c => c.id === 'no') ? 'no' : null);
    assert.equal(state.mats[0].ducats, ducats + 5, 'дукаты с карты забраны');
    assert.equal(state.eventDisplay.some(s => s.id === first.id), false, 'карта ушла со стола');
    // §05 step 2: every Event still face-up got 2 Ducats more.
    const kept = state.eventDisplay.filter(s => before.length >= 0 && s.faceUp && openBefore.includes(s.id)).map(s => s.ducats || 0);
    for (let i = 0; i < before.length; i++) {
        assert.equal(kept[i], before[i] + P.Data.EVENT.ADD_PER_LEFT, 'на открытую карту легли дукаты');
    }
    // §05 step 7: one face-down Event is turned over, so the open row keeps its size.
    assert.equal(state.eventDisplay.filter(s => s.faceUp).length, openBefore.length,
        'на месте взятой карты лежит вскрытая');
    const revealed = state.eventDisplay.find(s => s.faceUp && !openBefore.includes(s.id));
    assert.ok(revealed, 'закрытая карта вскрыта');
    assert.equal(revealed.ducats, 0, 'на вскрытую карту дукаты в этот раз не кладут');
});

test('события: выбор A или B обязателен, и один вариант — один раз', () => {
    const P = page();
    const state = party(P, 3);
    turnOf(state, P, 0);
    const pick = state.eventDisplay.find(s => s.faceUp);
    // Put an unscripted card with an explicit choice on the table, so the test
    // checks the legacy A/B option validation without depending on shuffle order.
    pick.id = '219-1';
    delete P.Data0.events.cards.find(c => c.id === '219-1').program;
    const taken = state.eventDeck.draw.indexOf('219-1');
    if (taken >= 0) state.eventDeck.draw.splice(taken, 1);
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: '219-1' }, { seat: 0 }).ok, false,
        'без варианта карта с выбором не берётся');
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: '219-1', option: 'C' }, { seat: 0 }).ok, false,
        'варианта C не существует');
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: '219-1', option: 'B' }, { seat: 0 }).ok, true);
    // The taken card left the display for good.
    assert.equal(state.eventDisplay.some(s => s.id === '219-1'), false);
    assert.equal(state.eventDeck.discard.includes('219-1'), true, 'карта осталась в эпохе как сыгранная');
});

test('события: закрытое событие взять нельзя, и без события пасовать нельзя', () => {
    const P = page();
    const state = party(P, 3);
    turnOf(state, P, 0);
    const back = state.eventDisplay.find(s => !s.faceUp);
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: back.id }, { seat: 0 }).ok, false);
    assert.match(String(P.Rules.apply(state, { t: 'takeEvent', event: back.id }, { seat: 0 }).reason), /открыт/);
    assert.equal(P.Rules.apply(state, { t: 'pass' }, { seat: 0 }).ok, false, 'без события пас не идёт');
});

test('события: взятие стоит хода, и за раунд оно одно', () => {
    const P = page();
    const state = party(P, 3);
    turnOf(state, P, 0);
    const slot = open(learn(state, P));
    assert.ok(slot, 'на столе есть открытая карта');
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: slot.id, option: optionFor(state, slot.id) }, { seat: 0 }).ok, true);
    if (state.contentEvent) settleContent(P.env, state, null, q => (q.choices || []).some(c => c.id === 'no') ? 'no' : null);
    assert.equal(state.turn.seat, 1, 'ход ушёл следующему');
    assert.equal(state.mats[0].eventsTaken, P.Data.TURN.EVENT_PER_ROUND);
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: slot.id }, { seat: 0 }).ok, false);
});

test('события: новый раунд приносит новый стол из той же эпохи', () => {
    const P = page();
    const state = party(P, 3);
    const first = state.eventDisplay.map(s => s.id);
    const left = state.eventDeck.draw.length;
    P.Rules.dealEvents(state);
    assert.equal(state.eventDisplay.length, first.length, 'стол тот же по размеру');
    // §16.2: the row is dealt off the top, so the pile shrinks by exactly the row.
    assert.equal(state.eventDeck.draw.length, left - first.length);
    // The Age's deck is fixed: what was dealt plus what is left is the whole Age.
    const whole = P.Rules.eventDeck(state, 1);
    assert.equal(whole.length, first.length + left, 'эпоха целиком на месте');
    assert.equal(state.eventDisplay.some(s => first.includes(s.id)), false, 'второй раз те же карты не выпадают');
});

test('события: экран показывает стол и берёт карту с выбором', () => {
    const P = page();
    const state = party(P, 3);
    turnOf(state, P, 0);
    const fake = P.Page;
    fake.App.view = P.View.build(state, 0);
    fake.App.init();
    fake.made.length = 0;
    fake.App.show('events');
    const html = fake.made.map(e => e.innerHTML || '').join('');
    assert.match(html, /События/);
    assert.match(html, /Взять/);
    assert.match(html, /data-event=/);
});

test('события: повтор буквы на карте не теряет второй вариант (134-1, 229-2)', () => {
    const P = page();
    const book = P.Data0.events;
    // The transcription prints both options of 134-1 with the letter A and says
    // so in a note. The data keeps the print and gives each option a stable key.
    const card = book.cards.find(c => c.id === '134-1');
    assert.equal(card.misprint, true);
    assert.equal(card.options.length, 2);
    assert.equal(card.options[0].key, 'A');
    assert.equal(card.options[1].key, 'A2');
    // Both are takeable: the letter alone picks the first, the key picks the second.
    const state = turnOf(party(P, 3), P, 0);
    const slot = state.eventDisplay.find(s => s.faceUp);
    slot.id = '134-1';
    const left = state.eventDeck.draw.indexOf('134-1');
    if (left >= 0) state.eventDeck.draw.splice(left, 1);
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: '134-1', option: 'A2' }, { seat: 0 }).ok, true,
        'второй вариант с той же буквой берётся по ключу');
});

// Test the same legality check the view and an actual takeEvent command use.
test('157B: the blocked outcome explains the exact cost, without spending power in preview', () => {
    const P = contentTable(['england','france']), mat = P.s.mats[0];
    P.s.eventDisplay = [{id:'157B', faceUp:true, ducats:0}]; mat.monarch.dip = 1;
    const blocked = key => P.R.eventOptionBlocked(P.s, '157B', key, 0);
    assert.equal(blocked('A'), null);
    assert.match(blocked('B'), /Дипломатическая власть: требуется 2, у вас 1/);
    assert.equal(P.run({t:'takeEvent', event:'157B', option:'B'}).reason, 'takeEvent: ' + blocked('B'));
    assert.equal(mat.monarch.dip, 1);
    P.s.mats[0].monarch.dip = 2; assert.equal(blocked('B'), null);
});
