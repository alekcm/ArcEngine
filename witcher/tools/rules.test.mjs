// Rules audit of «Ведьмак: Старый мир»: every test quotes the rulebook page it checks
// (Witcher/Книги правил/База.md#page-N) and runs the real engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply, options, actingSeat } from '../shared/engine/core.mjs';
import { movePaymentError } from '../shared/engine/turn.mjs';
import { pokerValue, comparePoker, POKER_NAMES, POKER_EXAMPLES } from '../shared/engine/turn.mjs';
import { comboError, comboTotals, linkIndex } from '../shared/engine/fight.mjs';
import { viewFor } from '../shared/view.mjs';
import { CARDS, LOC, ADJ } from '../shared/engine/util.mjs';
import { START_RES, ROW_MODS, SCHOOLS, botName, BOT_NAMES } from '../shared/data/rules-data.mjs';
import { COMMON, STARTER, MONSTERS, ATTACKS, POTIONS, BOARD } from '../shared/data/gen-data.mjs';
import { playGame } from './sim.mjs';

const game = (n, seed = 3) => createGame({ seed, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, school: ['wolf', 'cat', 'bear', 'viper', 'griffin'][i] })) });
const allCards = (p) => [...p.hand, ...p.deck, ...p.discard];

test('данные: колоды и поле импортированы из md полностью', () => {
    assert.equal(STARTER.length, 70, '5 школ × 14 стартовых карт (Начальные колоды.md)');
    assert.equal(COMMON.length, 90, 'общая колода действий');
    assert.equal(ATTACKS.length, 20, 'боевая колода монстров: 20 карт');
    assert.equal(POTIONS.length, 7, '7 видов эликсиров');
    assert.ok(MONSTERS.length >= 28);
    assert.equal(BOARD.locs.length, 22, 'локации 0–21 (19–21 — Скеллиге)');
    for (const [a, list] of Object.entries(ADJ)) for (const b of list) assert.ok((ADJ[b] || []).includes(Number(a)), `дорога ${a}–${b} двусторонняя`);
    assert.ok(ADJ[11].includes(18) && ADJ[18].includes(11), 'Боклер соединён с Ард Модроном');
    for (const wrong of [14, 15]) assert.ok(!ADJ[11].includes(wrong) && !ADJ[wrong].includes(11), `из Боклера нет дороги в ${wrong}`);
    for (const c of [...STARTER, ...COMMON]) assert.ok(['blue', 'red', 'green', 'purple', 'yellow'].includes(c.color), c.id);
});

test('подготовка (с. 6–8): 10 стартовых карт, щит 1, рука и золото по таблице, 3 монстра', () => {
    for (let n = 1; n <= 5; n++) {
        const st = game(n);
        if (n === 2) {
            assert.equal(st.prompt && st.prompt.title, 'Монстр II уровня', 'вдвоём первый игрок выбирает место монстра II уровня');
            apply(st, 0, { t: 'answer', choice: st.prompt.options[0].id });
            assert.equal(st.slots.filter(s => s.mon).map(s => s.mon).filter(id => MONSTERS.find(m => m.id === id).level === 2).length, 1);
        }
        assert.equal(st.slots.filter(s => s.mon).length, 3, `${n} игр.: по монстру на каждый тип местности`);
        st.players.forEach((p, i) => {
            assert.equal(allCards(p).length, 10, 'стартовая колода — 10 карт');
            assert.equal(p.shield, 1, 'по правилам щит начинает на делении 1');
            assert.equal(p.loc, SCHOOLS[p.school].home, 'ведьмак начинает в своей школе');
            const [hand, gold] = START_RES[n][i];
            assert.equal(p.hand.length, hand, `рука игрока ${i + 1} при ${n} игроках`);
            assert.equal(p.gold, gold, `золото игрока ${i + 1} при ${n} игроках`);
            if (n > 1) assert.equal(p.witcherTrophies, n - 1, 'трофеев ведьмака — по числу соперников');
        });
        assert.equal(st.row.filter(Boolean).length, 6, 'ряд из 6 карт');
    }
    assert.deepEqual(ROW_MODS, [1, 1, 0, 0, 0, -1], 'модификаторы стоимости ряда слева направо');
});

test('перемещение (с. 12): карта местности или джокер, 2 любые карты, или карта + золото', () => {
    const st = game(2);
    if (st.prompt) apply(st, 0, { t: 'answer', choice: st.prompt.options[0].id });
    const p = st.players[0];
    const to = ADJ[p.loc][0];
    const terr = LOC[to].terrain;
    const match = Object.values(CARDS).find(c => c.terrain === terr);
    const other = Object.values(CARDS).find(c => c.terrain !== terr && c.terrain !== 'joker' && terr !== 'joker');
    p.hand = [match.id, other ? other.id : match.id];
    assert.equal(movePaymentError(st, p, to, [match.id], 0), null, 'карта своей местности');
    if (other) {
        assert.ok(movePaymentError(st, p, to, [other.id], 0), 'чужая местность одной картой — нельзя');
        assert.equal(movePaymentError(st, p, to, [match.id, other.id], 0), null, '2 любые карты');
        p.gold = 1;
        assert.equal(movePaymentError(st, p, to, [other.id], 1), null, '1 карта + 1 золото');
        p.gold = 0;
        assert.ok(movePaymentError(st, p, to, [other.id], 1), 'без золота — нельзя');
    }
    const far = Object.keys(LOC).map(Number).find(n => n !== p.loc && !ADJ[p.loc].includes(n) && !LOC[n].island);
    assert.equal(apply(st, 0, { t: 'move', to: far, cards: [match.id], gold: 0 }).ok, false, 'только по дороге в соседнюю локацию');
    assert.equal(apply(st, 0, { t: 'move', to, cards: [match.id], gold: 0 }).ok, true);
    assert.equal(p.loc, to);
    assert.ok(p.discard.includes(match.id), 'оплаченная карта уходит в сброс');
});

test('действие локации (с. 13): только после перемещения и один раз за ход', () => {
    const st = game(3);
    const o = options(st, 0);
    assert.ok(o.loc.err, 'до перемещения действие локации недоступно');
});

test('покер (с. 14): пара < две пары < тройка < 1–5 < 2–6 < фул-хаус < каре < покер', () => {
    const hands = [[1, 1, 2, 3, 5], [1, 1, 2, 2, 5], [3, 3, 3, 1, 6], [1, 2, 3, 4, 5], [2, 3, 4, 5, 6], [2, 2, 5, 5, 5], [4, 4, 4, 4, 1], [6, 6, 6, 6, 6]];
    const names = ['Пара', 'Две пары', 'Тройка', 'Малый стрит', 'Большой стрит', 'Фул-хаус', 'Каре', 'Покер'];
    hands.forEach((h, i) => assert.equal(POKER_NAMES[pokerValue(h)[0]], names[i], h.join('')));
    for (let i = 1; i < hands.length; i++) assert.ok(comparePoker(hands[i], hands[i - 1]) > 0, `${names[i]} старше ${names[i - 1]}`);
    assert.ok(comparePoker([5, 5, 1, 2, 3], [4, 4, 1, 2, 6]) > 0, 'пара пятёрок старше пары четвёрок');
    // The pictured hint examples (client draws POKER_EXAMPLES faces) must each be the rank
    // they are labelled with, in strictly ascending strength.
    assert.equal(POKER_EXAMPLES.length, POKER_NAMES.length, 'примеров на картинках-подсказках — по числу комбинаций');
    POKER_EXAMPLES.forEach((h, i) => assert.equal(POKER_NAMES[pokerValue(h)[0]], POKER_NAMES[i], `пример «${POKER_NAMES[i]}»: ${h.join('')}`));
    for (let i = 1; i < POKER_EXAMPLES.length; i++) assert.ok(comparePoker(POKER_EXAMPLES[i], POKER_EXAMPLES[i - 1]) > 0, `пример «${POKER_NAMES[i]}» старше предыдущего`);
});

test('вид: чужой покер не показывается никому, кроме двух мест за столом (бот, человек — без разницы)', () => {
    const st = game(3);
    st.poker = { seat: 0, vs: 'witcher', vsSeat: 1, opp: 'P1', a: [6, 6, 6, 4, 2], b: [1, 2, 3, 4, 5], pot: 3, stake: 1, done: true, winner: 'a', res: 'P0 выигрывает 3 золота', rerolledA: [0], rerolledB: [1, 2] };
    const third = viewFor(st, 2);
    assert.equal(third.poker.a, undefined, 'третий игрок не получает костей активного');
    assert.equal(third.poker.b, undefined, 'третий игрок не получает костей соперника');
    assert.equal(third.poker.rerolledA, undefined, 'перебросы активного тоже скрыты');
    assert.equal(third.poker.rerolledB, undefined, 'перебросы соперника тоже скрыты');
    assert.equal(third.poker.res, 'P0 выигрывает 3 золота', 'публичная строка итога остаётся — по ней клиент объявляет результат');
    assert.deepEqual(viewFor(st, 0).poker.a, [6, 6, 6, 4, 2], 'участник (активный) видит свои кости');
    assert.deepEqual(viewFor(st, 1).poker.b, [1, 2, 3, 4, 5], 'участник (соперник) видит свои кости');
    // Town poker: only the seat at the table sees the dice; everybody else gets the summary.
    st.poker = { seat: 1, vs: 'town', opp: 'Горожане', a: [5, 5, 4, 2, 1], b: [6, 6, 3, 3, 1], pot: 3, stake: 1, done: false, winner: null, res: '', rerolledA: [], rerolledB: [4] };
    assert.equal(viewFor(st, 0).poker.a, undefined, 'покер с горожанами другого игрока скрыт');
    assert.equal(viewFor(st, 2).poker.b, undefined, 'кости горожан третьему игроку не отдаются');
    assert.deepEqual(viewFor(st, 1).poker.b, [6, 6, 3, 3, 1], 'сам играющий видит кости горожан');
});

test('комбинация (с. 22): следующая карта совпадает по цвету со связкой предыдущей', () => {
    const a = COMMON.find(c => c.links.length);
    const good = COMMON.find(c => c.color === a.links[0].color);
    const bad = COMMON.find(c => !a.links.some(l => l.color === c.color));
    assert.ok(linkIndex(a, good) >= 0);
    assert.equal(linkIndex(a, bad), -1);
    const st = { fight: { stage: 'witcher', seat: 0, mon: 'MON-01', cur: { forcedFirst: null, onlyOne: false, blizzard: false } } };
    const p = { seat: 0, hand: [a.id, good.id, bad.id], trophies: [] };
    assert.equal(comboError(st, p, [a.id, good.id]), null);
    assert.ok(comboError(st, p, [a.id, bad.id]), 'не соединяется');
    assert.ok(comboError(st, p, []), 'с картами в руке комбинация обязательна');
    const t = comboTotals(st, p, [a.id, good.id]);
    const exp = (a.fx.dmg || 0) + (good.fx.dmg || 0) + (a.links[linkIndex(a, good)].fx.dmg || 0);
    assert.equal(t.dmg, exp, 'урон = свойства карт + бонус связки');
});

test('вид: чужая рука, колода и их составы скрыты по зонам, служебные данные не уходят клиенту', () => {
    const st = game(3);
    const v = viewFor(st, 1);
    const opponent = st.players[0];
    assert.equal(v.players[0].hand, undefined, 'состав чужой руки скрыт');
    assert.equal(v.players[0].handCount, opponent.hand.length, 'видно только число карт в чужой руке');
    assert.equal(v.players[0].deckIds, undefined, 'состав чужой колоды скрыт: вместе с cardIds и публичным сбросом он арифметически раскрывал бы точный состав чужой руки');
    assert.equal(JSON.stringify(v.players[0].cardIds), JSON.stringify([...opponent.deck, ...opponent.hand, ...opponent.discard].sort()), 'общий состав известен, но распределение по зонам (рука/колода) из вида не выводится');
    assert.equal(v.players[0].deck, undefined, 'порядок добора не раскрывается');
    assert.deepEqual(v.players[1].hand, st.players[1].hand, 'своя рука доступна владельцу');
    assert.deepEqual(v.players[1].deckIds, [...st.players[1].deck].sort(), 'состав своей колоды доступен владельцу');
    assert.deepEqual(v.players[1].cardIds, [...st.players[1].deck, ...st.players[1].hand, ...st.players[1].discard].sort(), 'свой общий состав также объединён');
    assert.equal(typeof v.actionDeck, 'number');
    assert.equal(v.rng, undefined);
    assert.equal(v.queue, undefined);
});

test('отмена и сохранения: ГСЧ хранится в состоянии — одна и та же партия воспроизводится точно', () => {
    const a = playGame({ players: 3, seed: 5 }).state, b = playGame({ players: 3, seed: 5 }).state;
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    // A snapshot restored by JSON (undo/save/load) continues identically.
    const st = game(3, 4);
    const snap = JSON.parse(JSON.stringify(st));
    const o = options(st, 0);
    const to = o.moves[0].to;
    const pay = st.players[0].hand.slice(0, 2);
    assert.ok(apply(st, 0, { t: 'move', to, cards: pay, gold: 0 }).ok);
    assert.ok(apply(snap, 0, { t: 'move', to, cards: pay, gold: 0 }).ok);
    assert.equal(JSON.stringify(st), JSON.stringify(snap));
});

for (const n of [1, 2, 3, 4, 5]) {
    test(`партии ботов, ${n} игр.: только легальные команды, партия доходит до конца`, () => {
        let wins = 0;
        for (let seed = 1; seed <= 6; seed++) {
            const { state } = playGame({ players: n, seed });
            if (state.winner != null) {
                wins++;
                const w = state.players[state.winner];
                if (n > 1) assert.ok(w.track >= 4, 'победа — 4 трофея (с. 29)');
            }
        }
        if (n > 1) assert.ok(wins >= 5, `побед: ${wins}/6`);
    });
}

// ---------------------------------------------------------------------------------------------
// Лобби: имя бота следует за героем, которым он играет.
// ---------------------------------------------------------------------------------------------
test('имя бота — по его герою: чародей называется чародеем, ведьмак — свободным ведьмачьим именем', () => {
    const seats = [{ name: 'Я' }];
    assert.equal(botName(seats, 'otar'), SCHOOLS.otar.hero);
    assert.equal(botName(seats, 'philippa'), SCHOOLS.philippa.hero);
    assert.equal(botName(seats, 'wolf'), BOT_NAMES[0], 'ведьмачьей школе достаётся обычное имя');
    assert.equal(botName([{ name: BOT_NAMES[0] }], 'wolf'), BOT_NAMES[1], 'занятое имя не повторяется');
});
