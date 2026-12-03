// EU4 M8: the bot of the Solo & Bot booklet (rules/solo-bot-*).
//
// The booklet prints flowcharts, so this file tests the chart and the pieces the
// chart moves: the 24-card deck, the four difficulty rows, Bot Power (gained at
// the end of a Round, spent by cards, paid for a Pass), the Main Turn Structure of
// p. 7, and one bot Turn driven by `botTurn`.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Bot: fake.env.get('EUBot'), Book: fake.env.get('EU_DATA').bots };
}

const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** A started party of four, with the third place given to a bot. */
function party(P, level = 'Normal') {
    const state = P.State.create({ seed: 21, scenario: 'S1-01' });
    for (let i = 0; i < 4; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england'], [3, 'austria']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    const seated = P.R.apply(state, { t: 'botSeat', seat: 2, level }, { seat: 0 });
    assert.equal(seated.ok, true, seated.reason);
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    return state;
}

// --- the data the booklet prints -----------------------------------------

test('Боты: колода из 24 карт, силы и действия прочитаны из буклета', () => {
    const P = page();
    assert.equal(P.Book.deck.length, 24);
    assert.equal(P.Book.deck.map(c => c.id).join(','), Array.from({ length: 24 },
        (_, i) => String(i + 1).padStart(2, '0')).join(','));
    assert.equal(P.Bot.deck().length, 24);
    // The printed facts of p. 2-3, as numbers.
    const facts = P.Bot.facts();
    assert.equal(facts.deckSize, 24);
    assert.equal(facts.minManpower, P.Data.BOT.MIN_MANPOWER);
    assert.equal(facts.passFirst, P.Data.BOT.PASS_FIRST);
    assert.equal(facts.passSecond, P.Data.BOT.PASS_SECOND);
    assert.equal(facts.smallTownsForPower, P.Data.BOT.SMALL_TOWNS);
    assert.equal(facts.largeTownsForPower, P.Data.BOT.LARGE_TOWNS);
    // Card 01 is the Event; 24 is the Idea; 05-06 carry a War Action.
    const byId = id => P.Bot.deck().find(c => c.id === id);
    assert.equal(P.Bot.actionKey(byId('01').first), 'Event');
    assert.equal(P.Bot.actionKey(byId('24').first), 'Idea');
    assert.equal(byId('05').war, 'Military');
    // "Focus (Eco.)" and its sisters are the one printed Action `Focus`.
    assert.equal(P.Bot.actionKey(byId('16').second), 'Focus');
    assert.equal(byId('16').second, 'Focus (Eco)');
});

test('Боты: четыре строки сложности с печатными числами', () => {
    const P = page();
    const rows = P.Bot.levels();
    assert.equal(rows.length, 4);
    assert.equal(rows.map(l => l.level).join(', '), 'Easy, Normal, Hard, Very Hard');
    assert.equal(rows.map(l => l.power).join(','), '6,7,8,9');
    assert.equal(rows.map(l => l.focus).join(','), '3,2,2,2');
    assert.equal(rows.map(l => l.minPower).join(','), '5,5,6,7');
    assert.equal(rows.map(l => l.units).join(','), '7,9,9,11');
    // A level the booklet does not print is never invented.
    assert.equal(P.Bot.level('Сложная'), null);
    assert.equal(P.Bot.level('hard').level, 'Hard');
});

// --- seating -------------------------------------------------------------

test('Боты: посадка даёт колоду, сложность и стартовую силу', () => {
    const P = page();
    const state = party(P, 'Hard');
    const mat = state.mats[2];
    assert.equal(mat.bot, true);
    assert.equal(mat.botLevel, 'Hard');
    assert.equal(mat.botPower, 8, 'Hard: 8 Bot Power за раунд');
    assert.equal(mat.botSpent, 0);
    assert.equal(mat.botDeck.length, 24);
    assert.ok(mat.manpowerAvailable >= P.Data.BOT.MIN_MANPOWER, 'маньпауэр не ниже печатного минимума');
    assert.equal(state.bots[2].level, 'Hard');
    // A level the booklet does not print is refused, and the seat stays as it was.
    const other = P.State.create({ seed: 22 });
    other.seats.push({ seat: 0, name: 'Хозяин', realm: 'castile', ready: true, host: true, connected: true });
    other.seats.push({ seat: 1, name: 'Второй', realm: null, ready: false, host: false, connected: true });
    const bad = P.R.apply(other, { t: 'botSeat', seat: 1, level: 'Невозможная' }, { seat: 0 });
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /сложност/);
});

test('Боты: несложность и чужая команда не проходят мимо правила', () => {
    const P = page();
    const state = party(P);
    // A human seat cannot use a bot command.
    state.turn.phase = 'action';
    state.turn.seat = 0;
    assert.equal(P.R.apply(state, { t: 'botCard', id: '01' }, { seat: 0 }).ok, false);
    // A bot's own Turn is made by the host, not by the bot's seat.
    state.turn.seat = 2;
    assert.equal(P.R.apply(state, { t: 'botTurn' }, { seat: 2 }).ok, false);
    assert.equal(P.R.apply(state, { t: 'botTurn' }, { seat: 0 }).ok, true);
});

// --- Bot Power -----------------------------------------------------------

test('Боты: карта платит силу по колоде и заканчивает ход', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const before = state.turn.seat;
    const first = log(P.R.apply(state, { t: 'botCard', id: '03' }, { seat: 2 }));
    // Card 03 costs 1 Bot Power, per the printed deck.
    assert.equal(first.paid, 1);
    assert.equal(state.mats[2].botSpent, 1);
    assert.equal(state.mats[2].botDeck.includes('03'), false, 'карта ушла из колоды');
    assert.notEqual(state.turn.seat, before, 'карта — это ход, его конец передаёт слово');
    // 03 is Military: the chart of that page is not in this slice, and the journal
    // says so instead of pretending the Action happened.
    assert.equal(first.action, 'Military');
    assert.match(String(first.chart), /стр\. 10/);
});

test('Боты: карта без силы платит остаток, а не отказывает (сноска буклета)', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.mats[2].botSpent = 7;                   // Normal pays 7 a Round: 0 left
    const res = P.R.apply(state, { t: 'botCard', id: '04' }, { seat: 2 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(log(res).paid, 0, 'платится столько, сколько есть');
    assert.equal(state.mats[2].botSpent, 7);
});

test('Боты: пас приносит силу по печатной лестнице, а не дукаты', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.mats[2].eventsTaken = 1;
    const ducats = state.mats[2].ducats;
    const power = state.mats[2].botPower;
    const res = log(P.R.apply(state, { t: 'botPass' }, { seat: 2 }));
    assert.equal(res.action, 'Pass');
    assert.equal(res.reward, P.Data.BOT.PASS_FIRST);
    assert.equal(state.mats[2].botPower, power + P.Data.BOT.PASS_FIRST);
    assert.equal(state.mats[2].ducats, ducats, 'бот не получает дукатов за пас');
    assert.equal(state.mats[2].hasPassed, true);
});

test('Боты: конец раунда отдаёт силу по сложности и тасует колоду', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    P.R.apply(state, { t: 'botCard', id: '03' }, { seat: 2 });
    const spent = state.mats[2].botSpent;
    assert.ok(spent > 0);
    // The Cleanup Phase calls this function, and so does the test: one place, so
    // the panel and the report cannot disagree about what a Round did to a bot.
    const report = P.R.endRoundBots(state)[2];
    assert.ok(report, 'уборка пишет, что раунд сделал с ботами');
    assert.equal(report.spent, spent, 'потраченная сила ушла в запас');
    assert.equal(state.mats[2].botSpent, 0);
    assert.ok(state.mats[2].botPower >= P.Data.BOT.PASS_FIRST, 'сила сложности начислена');
    assert.equal(state.mats[2].botDeck.length, 24, 'использованная карта вернулась в колоду');
});

// --- the chart -----------------------------------------------------------

test('Боты: схема p. 7 отвечает «Event», пока событие раунда не взято', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    // Node 3 of the chart comes first while the bot still has Power: it draws a
    // Bot Card, and the Event of p. 9 is reached through it (card 01 names it).
    const plan = P.Bot.plan(state, 2);
    assert.equal(plan.action, 'Card');
    assert.equal(plan.page, P.Data.BOT.PAGE.TURN);
    // Node 1: no Power left leads to node 2, and an Event already taken is a Pass.
    state.mats[2].eventsTaken = 1;
    state.mats[2].botSpent = state.mats[2].botPower;
    assert.equal(P.Bot.plan(state, 2).action, 'Pass');
    // Node 8: a bot without cards spends 1 Power for 1 Prestige.
    state.mats[2].botSpent = 0;
    state.mats[2].botDeck = [];
    assert.equal(P.Bot.plan(state, 2).action, 'Score');
});

test('Боты: ход бота идёт по шагам и заканчивается сам', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const seen = [];
    for (let i = 0; i < 40 && state.turn.seat === 2 && state.turn.phase === 'action'; i++) {
        const res = P.R.apply(state, { t: 'botTurn' }, { seat: 0 });
        assert.equal(res.ok, true, res.reason);
        const data = log(res);
        seen.push(data.action);
        assert.ok(Number.isInteger(data.seat), 'шаг называет место бота');
    }
    assert.ok(seen.length > 0, 'бот сделал хотя бы один шаг');
    assert.equal(seen[0], 'Event', 'первым делом событие раунда');
    // Every step is one of the booklet's answers, never an invented one.
    const known = new Set(['Event', 'Pass', 'Score', 'Card', 'Siege', 'Defend', 'Colonize',
        'Military', 'Diplomacy', 'Naval', 'Unrest', 'Papal Curia', 'Convert', 'Focus', 'Idea']);
    for (const name of seen) assert.ok(known.has(name), name);
    assert.notEqual(state.turn.seat, 2, 'бот освободил ход');
});

test('Боты: «чего нет в сборке» названо причиной, а не молчанием', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const colonize = P.R.apply(state, { t: 'botAction', action: 'Colonize' }, { seat: 2 });
    assert.equal(colonize.ok, false);
    assert.match(colonize.reason, /Colonize: .*колонист/);
    // Two kinds of answer are kept apart: a chart not ported yet, and a piece of
    // data this build does not have.
    assert.ok(P.Bot.CHART_LATER.Military);
    assert.ok(P.Bot.NOT_IN_BUILD.Explore);
    assert.equal(P.Bot.CHART_LATER.Colonize, undefined);
    const later = P.R.apply(state, { t: 'botAction', action: 'Military' }, { seat: 2 });
    assert.equal(later.ok, false);
    assert.match(later.reason, /следующая веха/);
});

// --- the view and the panel ----------------------------------------------

test('Боты: вкладка «Боты» рисует стол, сложность и следующий шаг', () => {
    const P = page();
    const state = party(P, 'Very Hard');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    P.env.get('EUNet').code = 'ABCD';
    for (const seat of [0, 2]) {
        P.App.view = P.View.build(state, seat);
        P.App.init();
        P.made.length = 0;
        P.App.show('bots');
        const html = P.made.map(e => e.innerHTML || '').join('|');
        assert.ok(html.includes('Very Hard'), 'сложность бота на панели');
        assert.ok(html.includes('Bot Power'), 'сила бота на панели');
        assert.ok(html.includes('колода 24 из 24'), 'колода на панели');
        assert.ok(html.includes('следующий шаг'), 'следующий шаг по схеме');
        // The two kinds of absence are on the page, separately.
        assert.ok(html.includes('ещё не сделано'), 'панель отличает недоделанное');
    }
    const host = P.View.build(state, 0).bots;
    assert.equal(host.canStep, true);
    assert.equal(host.rows[0].level, 'Very Hard');
    assert.equal(host.rows[0].left, host.rows[0].power - host.rows[0].spent);
    assert.equal(P.View.build(state, 3).bots.rows[0].mine, false);
});
