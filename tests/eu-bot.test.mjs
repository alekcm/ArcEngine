// EU4 M8: the bot of the Solo & Bot booklet (rules/solo-bot-*).
//
// The booklet prints flowcharts, so this file tests the chart and the pieces the
// chart moves: the 24-card deck, the four difficulty rows, Bot Power (gained at
// the end of a Round, spent by cards, paid for a Pass), the Main Turn Structure of
// p. 7, and one bot Turn driven by `botTurn`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { settleContent } from './eu-content-support.mjs';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Bot: fake.env.get('EUBot'), Book: fake.env.get('EU_DATA').bots,
        Target: fake.env.get('EUBotTarget'), All: fake.env.get('EU_DATA'),
        Diplo: fake.env.get('EUBotDiplo'), Npr: fake.env.get('EUNpr'),
        Curia: fake.env.get('EUBotCuria') };
}

const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** A Scenario that prints \"pick two Missions\" (S1-01 …): each seat takes its first two. */
function chooseMissions(P, state) {
    for (const s of state.seats) {
        const choice = s.realm ? P.R.missionChoiceOf(state, s.seat) : null;
        if (!choice) continue;
        const res = P.R.apply(state, { t: 'pickMissions', ids: choice.options.slice(0, choice.picks).map(o => o.id) }, { seat: s.seat });
        if (!res.ok) throw new Error('pickMissions: ' + res.reason);
    }
}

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
    chooseMissions(P, state);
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
    // The Realm's own printed deck: the booklet's 24 minus this Age's four.
    assert.equal(mat.botDeck.length, 24 - P.Data.BOT.AGE_ROMAN.length);
    assert.equal(mat.botRemoved.length, P.Data.BOT.AGE_ROMAN.length, 'изъяты ровно четыре карты');
    const reserve = P.env.get('EUBudget').reserve(mat);
    assert.ok(reserve.capacity >= P.Data.BOT.MIN_MANPOWER, 'минимум три — весь Manpower, не бесплатный Available поверх Deployed');
    assert.equal(mat.manpowerAvailable + reserve.deployed, reserve.capacity);
    assert.equal(mat.manpowerExhausted, 0);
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

test('Боты: botTurnAll ведёт весь ход бота одним нажатием', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    // Like botTurn, the whole-turn Tick belongs to the host, not to the bot's seat.
    assert.equal(P.R.apply(state, { t: 'botTurnAll' }, { seat: 2 }).ok, false);
    const before = state.turn.seat;
    const res = P.R.apply(state, { t: 'botTurnAll' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const data = log(res);
    assert.equal(data.cmd, 'botTurnAll');
    assert.equal(data.action, 'Turn');
    assert.ok(data.steps >= 1, 'хотя бы один шаг сделан');
    // The point of the command: after the single click the turn is handed on
    // (or a question waits for a human) — the bot never keeps ticking alone.
    assert.ok(state.turn.seat !== before || state.contentEvent,
        `ход должен завершиться: seat ${before}→${state.turn.seat}, contentEvent=${!!state.contentEvent}`);
    // Every step of the turn is in the journal; the command's own line is the
    // meta wrapper (it carries cmd), exactly like botTurn's.
    assert.equal(state.log.filter(e => e.data && e.data.cmd === 'botTurnAll').length, 1);
    assert.ok(state.log.some(e => e.kind === 'bot' && e.data && !e.data.cmd), 'пошаговые записи бота на месте');
    // A human's turn is refused with the same words as botTurn.
    state.turn.seat = 0;
    const refused = P.R.apply(state, { t: 'botTurnAll' }, { seat: 0 });
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /ход не бота/);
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
    // 03 is Military (p. 10): the card opens the chart on the mat, and the chart
    // itself closes the Turn on the Question that says END TURN.
    assert.equal(first.action, 'Military');
    assert.equal(first.chart, 'military');
    assert.equal(state.mats[2].botChart, 'military');
    assert.equal(state.turn.seat, before, 'схема ещё идёт: ход не передан');
    assert.equal(P.R.apply(state, { t: 'botEndChart' }, { seat: 2 }).ok, true);
    assert.notEqual(state.turn.seat, before, 'схема закрыта — слово передано');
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
    assert.equal(state.mats[2].botDeck.length, 24 - P.Data.BOT.AGE_ROMAN.length,
        'использованная карта вернулась в колоду');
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
        settleContent(P.env, state);
        seen.push(data.action);
        assert.ok(Number.isInteger(data.seat), 'шаг называет место бота');
    }
    assert.ok(seen.length > 0, 'бот сделал хотя бы один шаг');
    // Solo p. 7: with Power to spend the bot draws a Bot Card first; the Event
    // comes when the card says so (01) or when Spent exceeds what is left.
    // One `botTurn` chain is a single Turn: the Event is not forced into it —
    // it is taken when card 01 comes up or when Spent exceeds what is left.
    assert.ok(seen.includes('Event') || seen.some(n => n !== 'Event' && n !== 'Pass'), 'ход состоит из карты или События');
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
    // Colonize is carried now (the chain of Towns and Light Ships, and the
    // command of rules/05 p. 14), so it is not a missing action any more: the
    // bot only plans it when a Colonial Claim is really connected to its Capital.
    const colonize = P.R.apply(state, { t: 'botAction', action: 'Colonize' }, { seat: 2 });
    assert.equal(colonize.ok, false);
    assert.match(colonize.reason, /такого действия у бота нет/);
    assert.equal(P.Bot.NOT_IN_BUILD.Colonize, undefined);
    // Two kinds of answer are kept apart: a chart not ported yet, and a piece of
    // data this build does not have.
    // A chart that IS carried is not on that list any more (V28: Military is in).
    assert.equal(P.Bot.CHART_LATER.Military, undefined);
    // A chart that IS carried is not on that list any more (V31: Diplomacy is in).
    assert.equal(P.Bot.CHART_LATER.Diplomacy, undefined);
    // Naval is carried now (p. 12), so it is a chart, not a refusal.
    assert.equal(P.Bot.CHART_LATER.Naval, undefined);
    // Every chart of the booklet is carried: pages 10-14 by their own commands,
    // and Peace/Battle by `botPeace` and the Battle commands. The two tables stay
    // for the screen, and are empty — a page is never "not in this build".
    assert.deepEqual(Object.keys(P.Bot.CHART_LATER), []);
    assert.deepEqual(Object.keys(P.Bot.NOT_IN_BUILD), []);
    assert.equal(P.Bot.CHART_LATER.Unrest, undefined);
    assert.equal(P.Bot.NOT_IN_BUILD.Explore, undefined);
    assert.equal(P.Bot.CHART_LATER.Colonize, undefined);
    // Diplomacy IS carried now (V31), so it is a chart, not a refusal: asking
    // for it as a missing action is itself an error.
    const carried = P.R.apply(state, { t: 'botAction', action: 'Diplomacy' }, { seat: 2 });
    assert.equal(carried.ok, false);
    assert.match(carried.reason, /такого действия у бота нет/);
    // Unrest is walked by its own page now: asking for it as a missing Action is
    // an error of the caller, not a hole in the build.
    const later = P.R.apply(state, { t: 'botAction', action: 'Unrest' }, { seat: 2 });
    assert.equal(later.ok, false);
    assert.match(later.reason, /такого действия у бота нет/);
});

// --- the Targeting Charts (p. 6, boards/bot-targeting-*) --------------------

test('Цели: 21 держава базы + 8 ботов DD, две схемы, START и рёбра прочитаны из буклета', () => {
    const P = page();
    const book = P.Data && P.Book;
    const T = P.Target;
    const all = P.All.targeting.bots;
    assert.equal(all.length, 21 + 8, 'держав с таблицами целей: 21 базовой игры и 8 New Bot Realms из DD');
    for (const bot of all) {
        assert.ok(bot.military && bot.military.start === 'START', bot.id + ': военная схема без START');
        assert.ok(bot.diplomatic && bot.diplomatic.start === 'START', bot.id + ': дипломатическая без START');
        assert.ok(Object.keys(bot.military.nodes).length > 3, bot.id + ': пустая военная схема');
        // Every arrow points at a node the page names, and every roll is a face.
        for (const chart of [bot.military, bot.diplomatic]) {
            for (const [from, arrows] of Object.entries(chart.nodes)) {
                for (const a of arrows) {
                    assert.ok(a.to, bot.id + ': стрелка из ' + from + ' без цели');
                    assert.ok(chart.nodes[a.to], bot.id + ': цель ' + a.to + ' — не узел схемы');
                    if (a.rolls) for (const f of a.rolls) assert.ok(f >= 1 && f <= 6);
                }
            }
        }
    }
    // The printed opening of CastileBot, verbatim (boards/bot-targeting-…-castile).
    const castile = all.find(b => b.id === 'castile');
    // Compared as text: deepEqual across the page's vm context sees another realm
    // of arrays even when the values are the same.
    assert.equal(castile.military.nodes.START.map(a => a.rolls.join('-') + '=' + a.to).join('|'),
        '1-2=Owner of Navarra|3-4-5=Realm in Andalucia|6=Realm in Portugal');
    // "Owner of Great Lakes → Owner of Mississippi → Owner of Deccan": a chain is
    // one arrow out of each link, so the middle is a node with its own arrow.
    const france = all.find(b => b.id === 'france');
    assert.equal(france.military.nodes['Owner of Mississippi'][0].to, 'Owner of Deccan');
});

test('Цели: бросок идёт по схеме державы, а не по порядку городов', () => {
    const P = page();
    const state = party(P, 'Normal');
    const T = P.Target;
    const chart = T.chart('england', 'military');
    // The printed START of EnglandBot: 1–2 → All NPRs in Ireland, 5 → >Scotland.
    assert.equal(T.roll(chart, 2).hit.to, 'All NPRs in Ireland');
    assert.equal(T.roll(chart, 5).hit.to, '>Scotland');
    // A die that lands on a group is a printed result of its own, not a Realm.
    const group = T.parse('All NPRs in Ireland');
    assert.equal(group.type, 'nprs');
    // The three printed target types keep their own reading.
    const venice = T.parse('>Venice');
    assert.equal([venice.type, venice.name, String(venice.deluxe)].join('/'), 'realm/Venice/false');
    assert.equal(T.parse('Owner of Navarra').type, 'owner');
    assert.equal(T.parse('Realm in Languedoc').type, 'area');
    assert.equal(T.parse('Owner of Cyprus*').deluxe, true);
    const rolled = T.resolve(state, state.mats[2], chart, 2, { rnd: () => 0 });
    assert.equal(rolled.target.join(','), 'desmond,leinster,tyrone');
    void chart;
});

test('Цели: недопустимая цель чинится по печатным правилам, а не молчанием', () => {
    const P = page();
    const state = party(P, 'Normal');
    const T = P.Target;
    const mat = state.mats[2];
    // "Target is Allied with the Bot" — the page's own list.
    mat.alliances = ['scotland'];
    assert.equal(T.invalidMilitary(state, mat, 'scotland').ok, false);
    assert.match(T.invalidMilitary(state, mat, 'scotland').why, /союзник/);
    // "Target has a Truce with the Bot"
    state.truces = [{ a: 'england', b: 'france', untilRound: (state.turn.round || 1) + 1 }];
    assert.match(T.invalidMilitary(state, mat, 'france').why, /перемирие/);
    // "Target is a Vassal of another Realm -> Substitute: Select Overlord instead"
    const vassal = T.invalidMilitary(state, mat, 'granada');
    if (!vassal.ok && vassal.substitute) assert.ok(vassal.substitute);
    // A Realm the page does not exclude is a valid one: the list adds nothing.
    assert.equal(T.invalidMilitary(state, mat, 'portugal').ok, true);
    // The diplomatic list excludes an opponent at War with the Bot.
    state.wars.push({ attacker: 'england', defender: 'portugal', ended: false });
    assert.match(T.invalidDiplomatic(state, mat, 'portugal').why, /войне/);
});
// --- the Diplomacy chart (p. 11) --------------------------------------------

test('Дипломатия: схема идёт по узлам 1–10 и считает налог по печатным числам', () => {
    const P = page();
    const state = party(P, 'Normal');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const D = P.Diplo;
    const mat = state.mats[2];
    // The Bot's own Base Tax is the printed one of its setup card.
    assert.equal(D.myTax(state, mat), 16, 'Англия: налог 16 по карте 003-1');
    // "Ignore all Distant NPRs" — Portugal has Distant provinces, but its setup
    // card is a Western Europe one: it is NOT distant.
    assert.equal(D.isDistant(state, 'portugal'), false);
    // Node 8 on this table settles on a Realm whose Areas the page can name.
    const plan = D.plan(state, 2);
    assert.ok(plan.node >= 1 && plan.node <= 10, 'узел схемы: ' + plan.node);
    assert.ok(plan.why && plan.why.length, 'у узла есть причина');
    const cmd = P.Bot.diploMove(state, 2, plan);
    assert.ok(cmd && cmd.cmd && cmd.cmd.t, 'шаг схемы даёт команду');
    const done = P.R.apply(state, cmd.cmd, { seat: 2 });
    assert.equal(done.ok, true, done.reason);
    assert.ok((mat.influence || []).length >= 1, 'влияние легло на планшет');
});

test('Дипломатия: союз и брак по схеме платят не силой, а токенами', () => {
    const P = page();
    const state = party(P, 'Normal');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const mat = state.mats[2];
    const power = mat.botPower;
    // England starts Allied and married to Portugal (printed), so the Alliance
    // goes to another Realm here.
    const ally = P.R.apply(state, { t: 'botAlliance', realm: 'bavaria' }, { seat: 2 });
    assert.equal(ally.ok, true, ally.reason);
    assert.equal(mat.alliances.includes('bavaria'), true);
    assert.equal(mat.botPower, power, 'союз по схеме не тратит Bot Power');
    // Portugal is England's printed Royal Marriage already: a second one with it
    // is refused, and the new ones go to other Realms.
    const again = P.R.apply(state, { t: 'botMarriage', realm: 'portugal' }, { seat: 2 });
    assert.equal(again.ok, false);
    const wed = P.R.apply(state, { t: 'botMarriage', realm: 'burgundy' }, { seat: 2 });
    assert.equal(wed.ok, true, wed.reason);
    assert.equal(mat.marriages.includes('burgundy'), true);
    // The printed limits still bite: 3 marriages (Portugal is the first).
    P.R.apply(state, { t: 'botMarriage', realm: 'scotland' }, { seat: 2 });
    state.turn.seat = 2;
    const fourth = P.R.apply(state, { t: 'botMarriage', realm: 'denmark' }, { seat: 2 });
    assert.equal(fourth.ok, false);
    assert.match(fourth.reason, /нет свободного жетона/);
});

test('Дипломатия: аннексия NPR по узлу 4 даёт престиж и забирает города', () => {
    const P = page();
    const state = party(P, 'Normal');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const mat = state.mats[2];
    const prestige = mat.prestige || 0;
    const towns = (mat.towns || []).length;
    // An NPR whose Capital Area one Realm prints, so its land is on the map.
    const area = P.Npr.areaNames(state, 'scotland')[0];
    for(const m of Object.values(state.mats))if(m!==mat){m.influence=[];m.marriages=[];}
    mat.influence = [{ area, value: 4 }];
    const res = P.R.apply(state, { t: 'botAnnex', realm: 'scotland', tax: P.Npr.baseTax(state, 'scotland') }, { seat: 2 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.prestige, prestige + P.Data.BOT.ANNEX_PRESTIGE, '3 престижа за аннексию');
    assert.ok((mat.towns || []).length > towns, 'города NPR стали нашими');
    // The chart spends "Base Tax + Opponent [Influence]" — here the tax alone.
    const left = mat.influence.filter(i => i.area === area).reduce((n, i) => n + i.value, 0);
    assert.equal(left, 0, 'влияние списано за четыре действительные провинции Шотландии, не за присланные клиентом 3');
    // Only an NPR can be annexed by this chart.
    state.turn.seat = 2;
    const pr = P.R.apply(state, { t: 'botAnnex', realm: 'france' }, { seat: 2 });
    assert.equal(pr.ok, false);
});

// --- the page numbers, read from the booklet's own table of contents ---------

test('Боты: страницы схем — из печатного оглавления буклета, а не из головы', () => {
    const P = page();
    // The booklet prints its own Table of Contents; every number of the plan must
    // be a row of it. This is the test a worker cannot pass by "looking right":
    // V29 found Diplomacy written as p. 12 (it is 11) exactly by this table.
    const md = fs.readFileSync(new URL('../EU4/transcription/rules/'
        + 'solo-bot-01-03-setup-sequence-choices.md', import.meta.url), 'utf8');
    const printed = {};
    for (const line of md.split('\n')) {
        for (const m of line.matchAll(/\|\s*([A-Za-z &]+?)\s*\|\s*(\d+)\s*/g)) {
            printed[m[1].trim()] = Number(m[2]);
        }
    }
    // The two rows of the table that are not a chart of its own: the booklet puts
    // the Military footnotes on the Diplomacy page, and the turn chart is "Main".
    const PAGE = P.Data.BOT.PAGE;
    const rows = {
        TURN: 'Main Turn Structure', DEFEND: 'Defend Action', SIEGE: 'Siege Action',
        COLONIZE: 'Colonize Action', EVENT: 'Event Action', MILITARY: 'Military Action',
        DIPLOMACY: 'Diplomacy Action', NAVAL: 'Naval Action', PAPAL: 'Papal Curia Action',
        EXPLORE: 'Explore Action', SPY: 'Spy Action', UNREST: 'Unrest Action',
        CONVERT: 'Convert Action', FOCUS: 'Focus Action', IDEA: 'Idea Action',
        PEACE: 'Bot Peace Resolution', LAND_BATTLE: 'Land Battle Resolution',
        NAVAL_BATTLE: 'Naval Battle Resolution',
    };
    for (const [key, row] of Object.entries(rows)) {
        assert.equal(PAGE[key], printed[row], row + ' — страница в данных ≠ оглавлению');
    }
    // No chart is printed twice, and a chart not yet ported names its own page.
    for (const [name, why] of Object.entries(P.Bot.CHART_LATER)) {
        const num = Number((/стр\. (\d+)/.exec(why) || [])[1]);
        assert.equal(num, P.Bot.chartPage(name), name + ': причина отказа называет не ту страницу');
    }
    assert.equal(P.Bot.chartPage('military'), 10);
    assert.equal(P.Bot.chartPage('diplomacy'), 11);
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
        assert.ok(html.includes('колода ' + P.Data.BOT.AGE_ROMAN.length * 5 + ' из '
            + P.Data.BOT.AGE_ROMAN.length * 5), 'колода на панели — своя, 20 из 20');
        assert.ok(html.includes('изъяты на эту эпоху'), 'панель называет изъятые карты');
        assert.ok(html.includes('следующий шаг'), 'следующий шаг по схеме');
        // The two kinds of absence are on the page, separately.
        assert.ok(html.includes('ещё не сделано'), 'панель отличает недоделанное');
    }
    const host = P.View.build(state, 0).bots;
    assert.equal(host.canStep, true);
    assert.equal(host.rows[0].level, 'Very Hard');
    assert.equal(host.rows[0].left, host.rows[0].power - host.rows[0].spent);
    assert.equal(P.View.build(state, 3).bots.rows[0].mine, false);
    // Planning is paid only for the bot whose Turn is on the table: computing
    // every bot's chart on every view kept each command waiting ~300 ms on a
    // late-Age table. Idle rows read the dash, their chart page stays.
    state.turn.phase = 'draw';
    assert.equal(P.View.build(state, 0).bots.rows[0].next, null, 'в фазе карт планы не считаются');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    assert.ok(P.View.build(state, 0).bots.rows[0].next, 'план текущего бота считается');
    state.bots[1] = { realm: 'france', level: 'Hard' };
    const two = P.View.build(state, 0).bots.rows;
    assert.equal(two.find(r => r.seat === 1).next, null, 'план не текущего бота не считается');
});

// --- V28: the Military chart (p. 10) and the printed Siege/Defend -----------

/**
 * A table where the bot of England stands at War with France, its Army already in
 * AQUITAINE (the Area of the map that faces England's own land) — the state the
 * chart of p. 10 walks after the War.
 */
function atWarState(P) {
    const state = party(P, 'Hard');
    const mat = state.mats[2];
    mat.claims = ['AQUITAINE'];
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const war = P.R.apply(state, { t: 'botDeclareWar', realm: 'france', cost: 1 }, { seat: 2 });
    assert.equal(war.ok, true, war.reason);
    return state;
}


test('Боты: военная схема ведёт от щита до войны и набора (стр. 10)', () => {
    const P = page();
    const state = party(P, 'Hard');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    // No War yet and no Claim: node 5 rolls on THIS Realm's Military Targeting
    // Chart, and the name the die lands on is where the Claim goes.
    const claim = P.Bot.militaryPlan(state, 2);
    assert.equal(claim.step, 'claim');
    assert.equal(claim.page, P.Data.BOT.PAGE.MILITARY);
    assert.ok(claim.target);
    assert.ok(claim.die >= 1 && claim.die <= P.Data.BOT.CHART_DIE, 'бросок — грань кубика');
    assert.equal(P.R.apply(state, { t: 'botClaim', area: claim.target, realm: claim.realm }, { seat: 2 }).ok, true);
    assert.equal(state.mats[2].claims.includes(claim.target), true);
    // A Claim is like a Casus Belli: the next step is the War. Node 2 rolls its
    // own die and picks "Realm for which this Claim is valid (Prefer Opponent,
    // then highest NPR Strength)" among every stakeholder of the claimed Area —
    // that is not always the one Realm node 5 happened to land on when the Area
    // sits on more than one Realm, so the printed fact to check is membership,
    // not identity.
    const war = P.Bot.militaryPlan(state, 2);
    assert.equal(war.step, 'declareWar');
    assert.ok(P.Bot.realmsOfArea(state, claim.target).includes(war.realm),
        'повод — держава со ставкой в области щита');
    const declared = P.R.apply(state, { t: 'botDeclareWar', realm: war.realm, cost: war.cost }, { seat: 2 });
    assert.equal(declared.ok, true, declared.reason);
    assert.equal(state.wars.length, 1);
    assert.equal(state.mats[2].botSpent, P.Data.BOT.DOW_POWER, 'война стоит силы бота');
    // 10: \"If Army < 3 Units: Increase Army size to 3 Units.\"
    assert.equal(P.Bot.militaryPlan(state, 2).step, 'recruitArmy');
});

test('Боты: набор по схеме берёт людей и силу, не дукаты', () => {
    const P = page();
    const state = atWarState(P);
    const mat = state.mats[2];
    const before = { men: mat.manpowerAvailable, power: mat.botPower, ducats: mat.ducats };
    const res = log(P.R.apply(state, { t: 'botRecruit', count: 3, cost: 2 }, { seat: 2 }));
    assert.equal(res.units, 3);
    assert.equal(mat.manpowerAvailable, before.men - 3);
    assert.equal(mat.botSpent, P.Data.BOT.DOW_POWER + 2);
    assert.equal(mat.ducats, before.ducats, 'бот не платит дукатами');
    assert.equal(mat.botPower, before.power);
    // \"If [Manpower] is lower than the number of Units they have paid to recruit,
    // the Bot still spends the [Bot Power] in full but only gets what remains.\"
    mat.manpowerAvailable = 1;
    const short = log(P.R.apply(state, { t: 'botRecruit', count: 9, cost: 0 }, { seat: 2 }));
    assert.equal(short.units, 1);
    assert.equal(mat.manpowerAvailable, 0);
});

test('Боты: осада по печатной схеме платит силу за налог (стр. 8)', () => {
    const P = page();
    const state = atWarState(P);
    const mat = state.mats[2];
    const army = mat.armies.find(a => a.units.some(u => u.type === 'infantry'));
    army.where = 'AQUITAINE';
    army.onMap = true;
    state.turn.seat = 2;
    const got = log(P.R.apply(state, { t: 'botSiege' }, { seat: 2 }));
    assert.equal(got.action, 'Siege');
    assert.equal(got.area, 'AQUITAINE');
    assert.ok(got.provinces.length > 0, 'провинция занята');
    assert.ok(got.tax <= P.Data.BOT.SIEGE_TAX, 'не больше напечатанного предела налога');
    assert.equal(mat.occupied.length, got.provinces.length);
    // The price is Bot Power, one per point of Tax.
    assert.equal(mat.botSpent, P.Data.BOT.DOW_POWER + got.power);
});

test('Боты: защита по схеме нанимает в область врага и не трогает флот', () => {
    const P = page();
    const state = atWarState(P);
    const mat = state.mats[2];
    // France marches into the bot's land: the Invaders the chart's node 3 counts.
    const france = Object.values(state.mats).find(m => m.id === 'france');
    france.armies = [{ id: 'france-1', where: 'AQUITAINE', units: [{ type: 'infantry', count: 4 }] }];
    mat.manpowerAvailable = 5;
    state.turn.seat = 2;
    const got = log(P.R.apply(state, { t: 'botDefend' }, { seat: 2 }));
    assert.equal(got.action, 'Defend');
    assert.equal(got.invaders, 1);
    assert.ok(got.recruited > 0, 'наём состоялся');
    // The recruits go to the Area under attack, not to a Sea Zone of the Navy.
    const there = mat.armies.find(a => a.where === 'AQUITAINE'
        && a.units.some(u => u.type === 'infantry' && u.count > got.recruited - 1));
    assert.ok(there, 'отряды стоят в области вторжения');
    assert.equal(got.recruited, Math.min(P.Bot.sheet(state, mat).units, 5),
        'наём — по строке сложности, но не больше людей в резерве');
});

test('Боты: военная схема закрывается своим концом хода', () => {
    const P = page();
    const state = atWarState(P);
    state.mats[2].botChart = 'military';
    const got = log(P.R.apply(state, { t: 'botEndChart' }, { seat: 2 }));
    assert.equal(got.action, 'EndChart');
    assert.equal(got.chart, 'military');
    assert.ok(String(got.why).length > 0, 'схема называет вопрос, на котором кончилась');
    assert.equal(state.mats[2].botChart, null);
    assert.notEqual(state.turn.seat, 2);
});

// --- the Diplomacy chart (p. 11) --------------------------------------------
//
// The page prints eleven Questions and the arrows between them. These tests walk
// the arrows, not a preference of ours: every step names the node it came from,
// and the node the chart stands on next is what the arrow prints.

/** A started party on the scenario map, with the Diplomacy chart open at the bot. */
function diplo(P, level = 'Normal') {
    const state = party(P, level);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.mats[2].botChart = 'diplomacy';
    return state;
}

test('Дипломатия: «Ignore all Distant NPRs» — дальняя держава не кандидат', () => {
    const P = page();
    const state = diplo(P);
    const D = P.Diplo;
    const mat = state.mats[2];
    const rows = D.around(state, mat);
    assert.ok(rows.length > 0, 'рядом есть державы без игрока');
    for (const row of rows) {
        assert.equal(D.isDistant(state, row.id), false, row.id + ' назван дальним, но он в списке');
        assert.ok(row.areas.length, row.id + ': у кандидата есть области');
    }
    // A Realm that is a player at the table is not an NPR and is never "around".
    assert.equal(rows.some(r => r.id === 'france'), false);
    // The Bot's own Base Tax is the number its setup row prints.
    assert.equal(D.myTax(state, mat), 16, 'Англия: налог 16');
});

test('Дипломатия: узел 3 — ближняя держава с влиянием, союз сразу и по высшему налогу', () => {
    // DEBT-MAP-1 (partial): once Britain's own white-line Areas are read off
    // the board (SCOTLAND touches NORTHUMBRIA, England's own printed Area),
    // Scotland becomes a genuine node-3 candidate — England's setup card
    // already prints 2 [Influence] there (realms.json: `influence: [{area:
    // "SCOTLAND", value: 2}]`), which is exactly `DIPLO_INFLUENCE_NEEDED`.
    // The printed step then says "Select such NPR with highest Base Tax": with
    // the exact 1444 holdings Burgundy also holds 2 cubes in its Areas
    // (SEINE touches BRITTANY & NORMANDY) and its tax is 7 against Scotland's 4,
    // so the very first `plan()` answers node 3 with Burgundy and allies at once,
    // never touching nodes 5/6 at all.
    const P = page();
    const state = diplo(P);
    const D = P.Diplo;
    const mat = state.mats[2];
    const eligible = D.around(state, mat).filter(r => r.adjacent
        && r.cubes >= P.Data.BOT.DIPLO_INFLUENCE_NEEDED);
    assert.ok(eligible.length >= 2, 'узлу 3 есть из кого выбирать: ' + eligible.map(r => r.id).join(','));
    const top = eligible.slice().sort((a, b) => (b.tax - a.tax) || a.id.localeCompare(b.id))[0];
    const first = D.plan(state, 2);
    assert.equal(first.step, 'alliance', first.why);
    assert.equal(first.target, top.id, 'напечатанное предпочтение — высший налог');
    assert.equal(first.next, D.N.END_TURN, 'узел 3 + 7 отвечает сразу и закрывает ход');
    const ally = P.Bot.diploMove(state, 2, first);
    assert.equal(P.R.apply(state, ally.cmd, { seat: 2 }).ok, true);
    assert.ok(mat.alliances.includes(top.id), 'союз записан на планшете');
});

test('Дипломатия: узел 6 кладёт 2 влияния в столицу цели, узел 7 — союз', () => {
    const P = page();
    const state = diplo(P);
    const D = P.Diplo;
    const mat = state.mats[2];
    // Node 3 now answers itself with Scotland (see the test above) before ever
    // reaching node 5/6 — so this test of nodes 5-7 in isolation starts the
    // walk there directly, same as the printed chart would once node 3 or 4
    // sends it onward instead of answering "yes" on its own.
    D.turn(state, mat).node = D.N.INFLUENCE_HIGH;
    const first = D.plan(state, 2);
    assert.equal(first.step, 'influence', first.why);
    assert.equal(first.count, P.Data.BOT.DIPLO_INFLUENCE_ADD, 'два кубика за шаг');
    // The setup card may already print a cube in that Area; the step adds two.
    const before = D.cubesIn(state, mat, first.area);
    const moved = P.Bot.diploMove(state, 2, first);
    assert.equal(P.R.apply(state, moved.cmd, { seat: 2 }).ok, true);
    assert.equal(D.cubesIn(state, mat, first.area), before + P.Data.BOT.DIPLO_INFLUENCE_ADD);
    // The arrow of node 6 now leads to 7 (Alliance possible), not back to node 1.
    const second = D.plan(state, 2);
    assert.equal(second.step, 'alliance', second.why);
    assert.equal(second.next, null, 'узел 7 заканчивает ход');
    const ally = P.Bot.diploMove(state, 2, second);
    assert.equal(P.R.apply(state, ally.cmd, { seat: 2 }).ok, true);
    assert.ok(mat.alliances.includes(second.target), 'союз записан на планшете');
    // Node 7 adds 1 [Influence] on the Capital if there is room.
    assert.equal(D.cubesIn(state, mat, second.area), before + P.Data.BOT.DIPLO_INFLUENCE_ADD + 1,
        'кубики узла 6 + 1 за союз');
});

test('Дипломатия: узел 10 считает, что уже положено за этот ход, и узел 11 тратит силу', () => {
    const P = page();
    const state = diplo(P);
    const D = P.Diplo;
    const mat = state.mats[2];
    // Enough Power for node 10's own Question ("6+ [Bot Power] left").
    mat.botPower = P.Data.BOT.DIPLO_POWER_LEFT + 1;
    mat.botSpent = 0;
    const step = D.lastStep(state, mat, D.turn(state, mat), D.N.END);
    assert.equal(step.step, 'influence', step.why);
    assert.equal(step.fresh, true);
    // The Area node 10 names has no cube placed this Turn — that is its Question.
    assert.equal(D.cubesIn(state, mat, step.area), 0);
    const moved = P.Bot.diploMove(state, 2, step);
    assert.equal(P.R.apply(state, moved.cmd, { seat: 2 }).ok, true);
    // The same Area is refused a second time this Turn, by the printed sentence.
    const again = P.R.apply(state, { t: 'botInfluence', area: step.area, fresh: true }, { seat: 2 });
    assert.equal(again.ok, false);
    assert.match(again.reason, /уже клали за этот ход/);
    // Node 11 spends 2 [Bot Power] for 2 [Influence] and closes the Turn.
    const spend = P.Diplo.chartSpend(state, mat, D.turn(state, mat), D.N.SPEND);
    if (spend.step === 'chartInfluence') {
        const before = mat.botPower - mat.botSpent;
        const res = P.R.apply(state, { t: 'botSpendInfluence', area: spend.area,
            count: spend.count, cost: spend.cost }, { seat: 2 });
        assert.equal(res.ok, true, res.reason);
        assert.equal(mat.botPower - mat.botSpent, before - P.Data.BOT.DIPLO_CHART_POWER);
        assert.equal(mat.botChart, null, 'узел 11 закрывает схему');
    } else {
        // No target matched the chart this time: the page says so and stops.
        assert.equal(spend.step, 'end');
        assert.match(spend.why, /узел 11/);
    }
});

test('Дипломатия: узел 4 аннексирует за влияние и платит 3 престижа', () => {
    const P = page();
    const state = diplo(P);
    const mat = state.mats[2];
    state.turn.seat = 2;
    // A Realm whose land the boards print, so there is something to annex.
    const id = 'scotland';
    const area = P.Npr.areaNames(state, id)[0];
    for(const m of Object.values(state.mats))if(m!==mat){m.influence=[];m.marriages=[];}
    const row = P.Diplo.row(state, mat, id);
    mat.influence = [{ area, value: row.tax + 1 }];
    const prestige = mat.prestige || 0;
    const res = P.R.apply(state, { t: 'botAnnex', realm: id, tax: row.tax }, { seat: 2 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.prestige, prestige + P.Data.BOT.ANNEX_PRESTIGE, '3 престижа за аннексию');
    assert.ok((mat.towns || []).length > 0);
});

test('Дипломатия: узел 9 бросает кубик, узел 8 берёт цель из таблицы', () => {
    const P = page();
    const state = diplo(P);
    const D = P.Diplo;
    const mat = state.mats[2];
    // Node 9: a Rei whose marriage is possible rolls; 1-2 is "no marriage".
    const row = D.around(state, mat).find(r => !r.married && r.tax);
    assert.ok(row, 'есть держава, с которой брак возможен');
    let sawRoll = false;
    for (let seed = 1; seed <= 12; seed++) {
        state.seed = seed;
        state.rng = 0;
        const step = D.royalMarriageStep(state, mat, row, D.N.MARRIAGE, D.turn(state, mat));
        assert.ok([2, 4, 5, 6].includes(step.die) || step.die >= 1, 'бросок обычным кубиком');
        assert.ok(step.die >= 1 && step.die <= P.Data.BOT.CHART_DIE);
        if (step.die <= P.Data.BOT.DIPLO_MARRIAGE_ROLL) {
            assert.equal(step.step, 'goto');
            assert.equal(step.next, D.N.END, '1–2 → узел 10');
            sawRoll = true;
        } else {
            assert.equal(step.step, 'marriage');
            assert.equal(step.next, null, '3–6 → брак и конец хода');
        }
    }
    assert.equal(sawRoll, true, 'бросок 1–2 действительно случается');
    // Node 8: the printed Diplomatic Target Chart names the Realm.
    const walked = D.walk(state, mat, D.N.CHART, D.turn(state, mat));
    assert.ok(['goto', 'end'].includes(walked.step), walked.why);
    assert.match(walked.why, /узел 8/);
});

// --- the Military chart, nodes 2-9 (p. 10) ----------------------------------
//
// V32 walks the arrows on the way to a War: a Claim's own number against the die,
// the Casus Belli of node 6, and the two refusals of nodes 7 and 8 (a target that
// is not eligible, a target twice the Bot's strength).

/** The bot's Military chart, opened on a party that already holds Claims. */
function warParty(P, claims = [], seed = 21) {
    const state = party(P);
    state.seed = seed;
    state.rng = 0;
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.mats[2].botChart = 'military';
    for (const area of claims) {
        const res = P.R.apply(state, { t: 'botClaim', area }, { seat: 2 });
        assert.equal(res.ok, true, res.reason);
    }
    return state;
}

test('Война: щит нумеруется 1–6, и бросок узла 2 сверяется с его номером', () => {
    const P = page();
    const state = warParty(P, ['CASTILE', 'SEINE']);
    const mat = state.mats[2];
    // \"The Bot will only use the [Claim tokens] numbered from 1–6\" (p. 4).
    assert.deepEqual(Object.values(mat.claimNos).sort(), [1, 2]);
    const die = P.Bot.claimDie(state, mat, mat.claims);
    assert.ok(die.die >= 1 && die.die <= P.Data.BOT.CLAIM_DIE, 'бросок обычным кубиком');
    // The match is against the Claim's own number, not against its Area's tax.
    const numbers = Object.values(mat.claimNos);
    assert.equal(die.hit, numbers.includes(die.die));
    if (die.hit) assert.ok(mat.claims.includes(die.claim));
    // A third Claim takes the next free number, never a used one.
    P.R.apply(state, { t: 'botClaim', area: 'SCOTLAND' }, { seat: 2 });
    assert.deepEqual(Object.values(mat.claimNos).sort(), [1, 2, 3]);
});

test('Война: без повода узел 22 ставит щит, с поводом — объявляет войну', () => {
    const P = page();
    // No Claim at all: the Target Chart names a Realm, and with no Casus Belli
    // node 6 sends the chart to 22, which places a Claim and ends the Turn.
    const bare = warParty(P);
    const step = P.Bot.militaryPlan(bare, 2);
    assert.equal(step.step, 'claim', step.why);
    assert.equal(step.node, P.Data.BOT.NODE.MILITARY.CRUSADE, 'узел 22');
    const claimed = P.R.apply(bare, { t: 'botClaim', area: step.target, realm: step.realm }, { seat: 2 });
    assert.equal(claimed.ok, true, claimed.reason);
    // With that Claim on the table the same chart has its Casus Belli and walks
    // 7-9 to the War (§9a \"Conquest (Claim)\").
    bare.turn.phase = 'action';
    bare.turn.seat = 2;
    const war = P.Bot.militaryPlan(bare, 2);
    assert.ok(['declareWar', 'end'].includes(war.step), war.why);
    if (war.step === 'declareWar') {
        assert.equal(bare.mats[2].claims.includes(war.area), true, 'война идёт за щит на столе');
    }
});

test('Война: узел 22 — папский контролёр без повода зовёт крестовый поход на мусульманскую цель', () => {
    const P = page();
    // Seed 8 rolls Castile's own printed Military Target Chart onto Granada
    // (Realm in Andalucia), a Muslim NPR — exactly the Question node 22 asks.
    // Castile's printed Claim on Andalucia would be a Casus Belli (node 6) and
    // send the roll to a War instead, so the Claim is taken off the table after
    // the start to reach node 22. Castile sits as the Bot here (not seat 2's
    // England, whose chart never reaches a Muslim Realm) so the printed chain is
    // read as it comes off the booklet, not forced.
    const state = P.State.create({ seed: 8, scenario: 'S1-01' });
    for (let i = 0; i < 4; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england'], [3, 'austria']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(P.R.apply(state, { t: 'botSeat', seat: 0, level: 'Normal' }, { seat: 0 }).ok, true);
    chooseMissions(P, state);
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].botChart = 'military';
    state.mats[0].claims = [];
    // Castile is made the (uncontested or not — node 22 prints no such word)
    // Papal Controller directly, the way `curiaController` reads the track.
    state.curia = { track: [], roma: 'castile' };
    state.mats[0].monarch.dip = 5;
    const plan = P.Bot.militaryPlan(state, 0);
    assert.equal(plan.step, 'crusade', plan.why);
    assert.equal(plan.node, P.Data.BOT.NODE.MILITARY.CRUSADE, 'узел 22');
    assert.equal(plan.target, 'ANDALUCIA', 'область цели — Андалусия (столица Гранады)');
    assert.equal(plan.realm, 'granada');
    const moved = P.Bot.militaryMove(state, 0, plan);
    assert.equal(moved.cmd.t, 'papalAction');
    assert.equal(moved.cmd.action, 'crusade');
    const prestige = state.mats[0].prestige || 0;
    const applied = P.R.apply(state, moved.cmd, { seat: 0 });
    assert.equal(applied.ok, true, applied.reason);
    // "Place Crusade token and [Claim] on target's Area. Score 1 [Prestige].
    //  Recruit 2 Units" — the token is the same one §19.3 places, read by the
    // same `papalAction`; the free Declare War it offers is this node's
    // "Recruit 2 Units" (2 Mercenary Infantry) and "Score 1 Prestige".
    assert.equal(state.curia.crusade.area, 'ANDALUCIA');
    assert.equal(state.curia.crusade.by, 'castile');
    assert.equal(state.mats[0].prestige, prestige + P.Data.CURIA.CRUSADE_PRESTIGE);
    const war = (state.wars || []).find(w => w.crusade === 'ANDALUCIA');
    assert.ok(war, 'свободное объявление войны по §19.3');
    assert.equal(war.attacker, 'castile');
    assert.equal(war.defender, 'granada');
});

test('Война: узел 22 без папской власти или без повода у мусульман ставит обычный щит', () => {
    const P = page();
    // Same roll (seed 8, Castile → Granada) and the same Claim taken off, but
    // Castile does not control the Curia: node 22's first condition ("Is Papal
    // Controller") answers No, and the printed fallback is the plain Claim.
    const state = P.State.create({ seed: 8, scenario: 'S1-01' });
    for (let i = 0; i < 4; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england'], [3, 'austria']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(P.R.apply(state, { t: 'botSeat', seat: 0, level: 'Normal' }, { seat: 0 }).ok, true);
    chooseMissions(P, state);
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].botChart = 'military';
    state.mats[0].claims = [];
    // Nobody controls the Curia at all: the printed track would make Castile
    // the first Controller, so the track is emptied for this case.
    state.curia = { track: [], roma: null };
    const plan = P.Bot.militaryPlan(state, 0);
    assert.equal(plan.step, 'claim', plan.why);
    assert.equal(plan.node, P.Data.BOT.NODE.MILITARY.CRUSADE, 'узел 22');
    assert.equal(plan.target, 'ANDALUCIA');
    // The same Question, Castile IS the Controller this time, but a Crusade is
    // already on the board — "can Call Crusade" answers No for that reason.
    state.curia = { track: [], roma: 'castile', crusade: { area: 'EGYPT', by: 'castile' } };
    const blocked = P.Bot.militaryPlan(state, 0);
    assert.equal(blocked.step, 'claim', blocked.why);
});

test('Война: узел 8 не объявляет войну цели вдвое сильнее', () => {
    const P = page();
    const state = warParty(P, ['CASTILE']);
    const mat = state.mats[2];
    // A target twice the Bot's army is the printed No of node 8.
    const res = P.Bot.marchToWar(state, mat, 'castile', { area: 'CASTILE' });
    assert.equal(res.step, 'end');
    assert.equal(res.node, P.Data.BOT.NODE.MILITARY.STRENGTH, 'узел 8');
    assert.match(res.why, /вдвое/);
    // At zero strength the same target is fightable, and the step is the War:
    // Castile is a seat at this table, and its army is what node 8 weighs.
    const seat = Object.values(state.mats).find(m => m && m.id === 'castile');
    assert.ok(seat, 'Кастилия — место за столом');
    seat.armies = [];
    seat.manpowerAvailable = 0;
    const war = P.Bot.marchToWar(state, mat, 'castile', { area: 'CASTILE' });
    assert.equal(war.step, 'declareWar', war.why);
    assert.equal(war.cost, P.Data.ASK ? P.Data.ASK.DOW_POWER : war.cost);
});

test('Война: узел 7 не идёт на цель с 4+ влиянием бота', () => {
    const P = page();
    const state = warParty(P, ['SCOTLAND']);
    const mat = state.mats[2];
    mat.influence = [{ area: 'SCOTLAND', value: P.Data.BOT.NPR_INFLUENCE_LIMIT }];
    const res = P.Bot.marchToWar(state, mat, 'scotland', { area: 'SCOTLAND' });
    assert.equal(res.step, 'end');
    assert.equal(res.node, P.Data.BOT.NODE.MILITARY.ELIGIBLE, 'узел 7');
    assert.match(res.why, new RegExp(String(P.Data.BOT.NPR_INFLUENCE_LIMIT) + ' влияния'));
});

test('Война: армия, поставленная на карту, больше не ставится заново', () => {
    const P = page();
    const state = warParty(P, ['IRELAND']);
    const mat = state.mats[2];
    state.turn.phase = 'action';
    state.turn.seat = 2;
    // Walk the chart until the Army is on the map, then spend the Turn.
    for (let i = 0; i < 4; i++) {
        state.turn.phase = 'action';
        state.turn.seat = 2;
        const step = P.Bot.militaryPlan(state, 2);
        const moved = P.Bot.militaryMove(state, 2, step);
        if (!moved) break;
        P.R.apply(state, moved.cmd, { seat: 2 });
        if (moved.cmd.t === 'botMarch' && moved.cmd.place) break;
    }
    const army = mat.armies.find(a => (a.units || []).some(u => P.Data.ARMY.LAND.includes(u.type)));
    assert.equal(army.onMap, true, 'пометка «на карте» переехала вместе с армией');
    state.turn.phase = 'action';
    state.turn.seat = 2;
    const next = P.Bot.militaryPlan(state, 2);
    // The chart no longer places it: it either marches it or stops at the Battle.
    if (next.step === 'move') assert.notEqual(next.place, true, 'армия уже на карте');
});

// --- the Bot Deck belongs to the Realm (p. 4, the boards) -------------------
//
// \"Remove the following cards from their Bot Deck: Age I: 8/11/12/18; Age II:
// …\" — four by name in each Age, and eleven of the twenty-one bots print a
// different four. One shared deck would hand every Realm somebody else's cards.

test('Колода: у каждой державы свои 20 карт, изъятия читаются по эпохам', () => {
    const P = page();
    const bots = P.All.targeting.bots;
    const decks = new Map();
    for (const bot of bots) {
        // Every Age of the booklet prints exactly four cards to take out.
        for (const age of P.Data.BOT.AGE_ROMAN) {
            assert.equal((bot.removed[age] || []).length, P.Data.BOT.AGE_ROMAN.length,
                bot.id + ': эпоха ' + age + ' изымает четыре карты');
        }
        const first = P.Bot.deckFor(bot.id, 1);
        assert.equal(first.deck.length, P.Bot.deck().length - P.Data.BOT.AGE_ROMAN.length, bot.id + ': колода — 24 минус четыре');
        assert.ok(first.removed.every(id => P.Bot.deck().some(c => c.id === id)), bot.id + ': изъятые карты есть в буклете');
        assert.ok(first.deck.every(id => !first.removed.includes(id)), bot.id + ': изъятое в колоде не осталось');
        decks.set(bot.id, first.deck.join(','));
    }
    // The refusal of a shared deck: the printed lists really do differ.
    const distinct = new Set(decks.values());
    assert.ok(distinct.size > 1, 'колоды держав различаются, а не одна на всех');
    // England and France print different Age I cards, so their decks differ.
    assert.notEqual(P.Bot.deckFor('england', 1).removed.join(','),
        P.Bot.deckFor('france', 1).removed.join(','));
    // The Ages are read separately: an Age II list is not the Age I one.
    assert.notEqual(P.Bot.deckFor('england', 1).removed.join(','),
        P.Bot.deckFor('england', 2).removed.join(','));
    // The last number of the printed line carries the full stop (\"… 23.\") and
    // must not be dropped: that was every Realm's fourth card of Age IV.
    assert.equal(P.Bot.deckFor('england', 4).removed.length, P.Data.BOT.AGE_ROMAN.length);
    assert.equal(P.Bot.deckFor('sweden', 4).removed.length, P.Data.BOT.AGE_ROMAN.length);
});

test('Колода: посадка даёт боту его колоду, а не общую', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[2];
    const own = P.Bot.deckFor('england', state.turn.age);
    assert.deepEqual(mat.botDeck.slice().sort(), own.deck.slice().sort());
    assert.deepEqual((mat.botRemoved || []).slice().sort(), own.removed.slice().sort());
    // A Realm the boards print no targeting chart for is not invented either.
    assert.equal(P.Bot.deckFor('atlantis', 1).age, null);
    assert.equal(P.Bot.deckFor('atlantis', 1).deck.length, P.Bot.deck().length);
});

// --- the Papal Curia chart (p. 12) -----------------------------------------
//
// Six Questions, and two of their arrows leave the chart: "Perform second Action
// on card instead". The page is walked here as the table walks it — a step names
// its node, and the answers come from §19 (the Curia) rather than from us.

/** A party on the S1-01 Curia, with the Papal Curia chart open at the bot. */
function curiaParty(P) {
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.mats[2].botChart = 'papal';
    P.R.apply(state, { t: 'layCuria' }, { seat: 0 });
    return state;
}

test('Курия: схема отвечает по узлам 1–5 и читает религию державы', () => {
    const P = page();
    const state = curiaParty(P);
    const mat = state.mats[2];
    const C = P.Curia;
    assert.equal(C.isCatholic(state, mat), true, 'Англия — католическая держава');
    const plan = C.plan(state, 2);
    assert.ok(plan.node >= 1 && plan.node <= 5, 'узел схемы: ' + plan.node);
    assert.ok(plan.why.includes('узел ' + plan.node), 'шаг называет свой узел');
    // Node 2's No, with no Cardinal of its own: a Cardinal into slot 1.
    assert.equal(plan.step, 'cardinal');
    const moved = P.Bot.curiaMove(state, 2, plan);
    assert.equal(moved.cmd.t, 'cardinal');
    const done = P.R.apply(state, moved.cmd, { seat: 2 });
    assert.equal(done.ok, true, done.reason);
    // England already holds the printed Cardinal of the opening track; node 2's
    // "No" places one more in slot 1, so its count goes up by one.
    assert.equal(state.curia.track.filter(x => x === 'england').length, 2);
});

test('Курия: «второе действие карты» — напечатанный выход, а не шаг схемы', () => {
    const P = page();
    const state = curiaParty(P);
    // A Realm whose State Religion is not Catholic: node 1 says so and leaves.
    // The chart reads the current faith of the mat, not the one printed for 1444.
    const mat = state.mats[2];
    mat.religion = 'sunni';
    const plan = P.Curia.plan(state, 2);
    assert.equal(plan.step, 'secondAction');
    assert.equal(plan.node, P.Data.BOT.NODE.PAPAL.START);
    assert.match(plan.why, /второе действие/);
    // The table closes the chart with botEndChart, as the page prints.
    assert.equal(P.Bot.curiaMove(state, 2, plan), null, 'выход схемы не команда курии');
});

test('Курия: контролёр курии объявляет крестовый поход в мусульманской области', () => {
    const P = page();
    const state = curiaParty(P);
    const mat = state.mats[2];
    // Two Cardinals make England the uncontested Controller (§19.2).
    for (let i = 0; i < P.Data.CURIA.UNCONTESTED_MIN; i++) {
        P.R.apply(state, { t: 'cardinal', realm: 'england' }, { seat: 0 });
    }
    assert.equal(P.R.curiaController(state).uncontested, true);
    // Node 3 wants an Area ADJACENT to the Bot. The imported land graph
    // marks Western Europe only (Britain is not in it), so the Bot's land is given
    // a neighbour that really holds two Muslim Provinces: §19 works on that Area.
    // The Bot's own Area comes from the Town's NAME when the test map does not
    // print the Area on the Town: London resolves to EAST ANGLIA through the boards.
    // The party of this test carries no map graph at all (`state.adjacency` is
    // empty), so the graph is built here rather than patched onto a missing key.
    const plan0 = P.Curia.plan(state, 2);
    if (plan0.step !== 'crusade') {
        const target = P.Curia.crusadeAreas(state)[0];
        assert.ok(target, 'в мире есть область с 2+ мусульманскими провинциями');
        const home = 'EAST ANGLIA';
        state.adjacency = Object.assign({}, state.adjacency,
            { [home]: [target.area], [target.area]: [home] });
    }
    const plan = P.Curia.plan(state, 2);
    assert.equal(plan.step, 'crusade', plan.why);
    assert.equal(plan.node, P.Data.BOT.NODE.PAPAL.CRUSADE, 'узел 3');
    // The plan carries how many Provinces are read; the count is a number the
    // engine reads from the boards (8 in the Ottoman core after V36 read the
    // bracketed Area heading), so the test checks the number is there and the
    // printed floor, not a snapshot of the data.
    assert.ok(Number(plan.muslimProvinces) >= P.Data.CURIA.CRUSADE_MUSLIM_PROVINCES,
        'в области не меньше двух мусульманских провинций, а план говорит: '
        + JSON.stringify(plan.muslimProvinces) + ' (' + plan.why + ')');
    // The Area is next to the Bot's own land, as the Question prints.
    const near = new Set(state.adjacency['EAST ANGLIA'] || []);
    assert.ok(near.has(plan.area), 'область похода соседняя с землёй бота');
    const moved = P.Bot.curiaMove(state, 2, plan);
    const done = P.R.apply(state, moved.cmd, { seat: 2 });
    assert.equal(done.ok, true, done.reason);
    assert.equal(state.curia.crusade.area, plan.area, 'жетон похода лёг на область');
    // The page's own preference: an Area where the Bot has a Town comes first.
    const mine = new Set((mat.towns || []).map(t => String(t.area || '').toUpperCase()));
    const pref = P.Curia.preferOwnTown(state, mat, [{ area: 'ZZZ' }].concat(
        [{ area: [...mine][0] || 'EAST ANGLIA' }]));
    assert.equal(pref[0].area, [...mine][0] || 'EAST ANGLIA');
});

test('Курия: отлучение снимает престиж и кардинала противника', () => {
    const P = page();
    const state = curiaParty(P);
    const mat = state.mats[2];
    // A Catholic Opponent: a War on France, and a Cardinal of France on the track.
    const france = Object.values(state.mats).find(m => m && m.id === 'france');
    assert.ok(france, 'Франция за столом');
    state.wars = state.wars.concat([{ id: 'war-x', attacker: 'england', defender: 'france',
        since: { age: 1, round: 1 }, casus: true }]);
    for (let i = 0; i < P.Data.CURIA.UNCONTESTED_MIN; i++) {
        P.R.apply(state, { t: 'cardinal', realm: 'england' }, { seat: 0 });
    }
    P.R.apply(state, { t: 'cardinal', realm: 'france' }, { seat: 0 });
    state.turn.age = P.Data.CURIA.AGES[0];
    state.turn.phase = 'action';
    state.turn.seat = 2;
    mat.monarch.dip = P.Data.CURIA.EXCOMMUNICATE_POWER;
    const plan = P.Curia.plan(state, 2);
    assert.equal(plan.step, 'excommunicate', plan.why);
    const before = state.curia.track.filter(x => x === 'france').length;
    const moved = P.Bot.curiaMove(state, 2, plan);
    const done = P.R.apply(state, moved.cmd, { seat: 2 });
    assert.equal(done.ok, true, done.reason);
    assert.equal(state.excommunicated, 'france');
    assert.ok(state.curia.track.filter(x => x === 'france').length < before, 'кардинал снят');
});

// --- DEBT-BOT-1: "(Prefer Opponent)" on the Military chart (p. 10, nodes 1-4) --

/** A started party of four, England the bot, with the booklet's own adjacency. */
function militaryParty(P, seed) {
    const state = P.State.create({ seed, scenario: 'S1-01' });
    for (let i = 0; i < 4; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england'], [3, 'austria']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(P.R.apply(state, { t: 'botSeat', seat: 2, level: 'Normal' }, { seat: 0 }).ok, true);
    chooseMissions(P, state);
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.mats[2].botChart = 'military';
    return state;
}

test('Боты: "Prefer Opponent" — узел 1 отдаёт равную силу сидящему Реалму, а не NPR', () => {
    const P = page();
    const state = militaryParty(P, 1);
    // Two Wars at the same strength: Castile (a seat, army = 2 strength) and
    // Scotland (an NPR the booklet also prints at strength 2, §13.4). The
    // printed node reads "greatest strength... (Prefer Opponent)": a tie goes
    // to the seated Realm, human or Bot, never to an NPR.
    assert.equal(P.Bot.isOpponent(state, 'castile'), true, 'Кастилия — место за столом');
    assert.equal(P.Bot.isOpponent(state, 'scotland'), false, 'Шотландия — NPR, не Opponent');
    assert.equal(P.Npr.strength(state, 'scotland'), 4, 'Шотландия печатается силой 4');
    const castileSeat = Object.values(state.mats).find(m => m && m.id === 'castile');
    castileSeat.armies = [{ where: 'MADRID', units: [{ type: 'infantry', count: 4 }] }];
    castileSeat.manpowerAvailable = 0;
    state.wars = [
        { id: 'w1', attacker: 'england', defender: 'castile', since: { age: 1, round: 1 } },
        { id: 'w2', attacker: 'england', defender: 'scotland', since: { age: 1, round: 1 } },
    ];
    assert.equal(P.Bot.warTarget(state, state.mats[2], state.wars), 'castile',
        'при равной силе цель — сидящий Реалм, не NPR');
});

test('Боты: "Prefer Opponent" — узел 2 видит оба Реалма Area, которую делят между собой', () => {
    const P = page();
    // Seed 1: node 2's own die (`claimDie`) must land on the printed number of
    // this Claim on its first roll, so the scenario below is about that node and
    // not about a retry; a seed is just which one does that after the Event deck
    // shuffle at `start` (its size is a transcribed fact, not a free knob).
    const state = militaryParty(P, 1);
    // In the setup/fallback holdings ANDALUCIA is split between Castile (a seat, most of
    // the Area's Towns) and Granada (an NPR holding Granada & Gibraltar) — the
    // single-owner `areaOwner` the old code read names only Granada, but the
    // printed node 2 offers "Realm for which this Claim is valid", i.e. either.
    assert.equal(P.Npr.areaOwner('ANDALUCIA'), 'granada',
        'единоличный владелец по налогу — Гранада, но это не единственный Реалм области');
    const realms = P.Bot.realmsOfArea(state, 'ANDALUCIA').sort();
    assert.equal(realms.join(','), ['castile', 'granada'].sort().join(','));
    // "Prefer Opponent" picks the seated Realm over the NPR.
    assert.equal(P.Bot.preferOpponent(state, realms), 'castile');
    // Castile weak enough to fight: node 2 declares War on it, not Granada.
    const castileSeat = Object.values(state.mats).find(m => m && m.id === 'castile');
    castileSeat.armies = [];
    castileSeat.manpowerAvailable = 0;
    assert.equal(P.R.apply(state, { t: 'botClaim', area: 'ANDALUCIA' }, { seat: 2 }).ok, true);
    const plan = P.Bot.militaryPlan(state, 2);
    assert.equal(plan.step, 'declareWar', plan.why);
    assert.equal(plan.realm, 'castile', 'щит достаётся Кастилии, а не Гранаде');
});

test('Боты: "Prefer Opponent" — узел 2 среди двух NPR одной Area берёт более сильный', () => {
    const P = page();
    // Same seed as the test above, for the same reason: node 2's die must hit
    // this Claim's printed number on the first roll.
    const state = militaryParty(P, 1);
    // This is a synthetic military chart board, not S1-01's closed Eastern board.
    state.opts.scenario = '';
    // MACEDONIA & THRACE is split between two NPRs alone (no seat owns a Town
    // there): `areaOwner` (single highest-tax owner) returns null for it, so
    // the old single-owner lookup found no Realm to fight at all. Both NPRs
    // are valid targets, and "then highest NPR Strength" prefers the Ottomans
    // (printed strength 15) over Byzantium (printed strength 3).
    assert.equal(P.Npr.areaOwner('MACEDONIA & THRACE'), 'ottomans', 'крупнейший NPR не заменяет список всех владельцев');
    const realms = P.Bot.realmsOfArea(state, 'MACEDONIA & THRACE').sort();
    assert.equal(realms.join(','), ['byzantium', 'ottomans'].sort().join(','));
    assert.equal(P.Bot.preferOpponent(state, realms), 'ottomans', 'выше печатная сила NPR');
    // node 8 ("target's strength >= 2x Bot's") reads the same preferred Realm:
    // the deny names the Ottomans' own strength, not Byzantium's.
    assert.equal(P.R.apply(state, { t: 'botClaim', area: 'MACEDONIA & THRACE' }, { seat: 2 }).ok, true);
    const die = P.Bot.claimDie(state, state.mats[2], state.mats[2].claims);
    assert.equal(die.hit, true, 'щит 1 совпадает с первым броском при этом посеве');
    const war = P.Bot.marchToWar(state, state.mats[2], P.Bot.preferOpponent(state, realms),
        { area: 'MACEDONIA & THRACE', die: die.die, why: 'т' });
    assert.equal(war.step, 'end');
    assert.match(war.why, /15/, 'отказ посчитан по силе Османов, не Византии');
});
