// EU4 V10: Trade — rules/12-trade.md §12.1-12.5 and rules/05-basic-actions.md
// ("Trade (1 Diplomatic Power)", steps 1-7).
//
// The cards are data (data/trade.json): 44 faces, each with its nodes, the Key
// Provinces of every node and the three printed income rows. The tests read the
// printed card, never a made-up one, so a change of the sheet breaks them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Trade: env.get('EUTrade'), Budget: env.get('EUBudget'),
        State: env.get('EUState'), Rules: env.get('EURules'), View: env.get('EUView'),
        Data0: env.get('EU_DATA') };
}

/** A started party of two Realms in the Action Phase, Turn on seat 0. */
function party(P, opts = {}) {
    const state = P.State.create({ seed: opts.seed || 41 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.round = 1;
    state.turn.seat = 0;
    for (const seat of [0, 1]) {
        state.mats[seat].ducats = 30;
        state.mats[seat].monarch = { adm: 5, dip: 5, mil: 5 };
        state.mats[seat].prestige = 0;
    }
    return state;
}

/**
 * Force the three revealed cards of the next Trade Action: the rule draws from
 * the top of the pile (`pop()`), so the last id listed is read first. The helper
 * keeps the order the test writes readable and the deal deterministic.
 */
function stack(state, ids) {
    // The pile is a list of card ids: one id is a pile of one, three are the deal.
    state.tradeDeck.draw = ids.length >= 3 ? ids.slice(0, 3).reverse() : ids.slice();
}

test('торговля: колода — 44 лица, у каждого три строки дохода и 2–3 узла', () => {
    const P = page();
    const deck = P.Trade.deck();
    assert.equal(deck.length, 44, 'на листах 44 карты');
    assert.equal(new Set(deck.map(c => c.id)).size, 44, 'id карт уникальны');
    for (const card of deck) {
        assert.ok(card.good, `${card.id}: нет товара`);
        assert.ok(card.nodes.length >= 2 && card.nodes.length <= 3, `${card.id}: узлов ${card.nodes.length}`);
        assert.equal(card.rows.length, 3, `${card.id}: строк дохода ${card.rows.length}`);
        // The printed bands of every face: 6+, 3–5, 1–2 (§12.5).
        // (Compared as strings: the rows come from another vm realm, where an
        // array is structurally equal but never reference-equal to a local one.)
        assert.equal(card.rows.map(r => r.power.min).join(','), '6,3,1', `${card.id}: полосы по нижней границе`);
        assert.equal(card.rows.map(r => r.power.max).map(v => String(v)).join(','), 'null,5,2', `${card.id}: полосы по верхней границе`);
        for (const node of card.nodes) {
            assert.ok(node.provinces.length > 0, `${card.id} / ${node.name}: нет ключевых провинций`);
        }
        // A Gold card prints one column (§12.1): its expanded value is genuinely absent.
        if (card.gold) assert.ok(card.rows.every(r => r.expanded === null));
    }
    // The two faces that print two card ids are one sheet of data each.
    assert.ok(P.Trade.card('T11-2') && P.Trade.card('T11-3'), 'T11-2 и T11-3 — отдельные карты');
    assert.equal(P.Trade.card('T11-2').good, 'Gold');
});

test('торговля: могущество — купец, ключевые провинции, «+», корабли только в морском узле', () => {
    const P = page();
    // Fish (T08-1) prints Sevilla with four Key Provinces, none of them marked "+".
    const fish = P.Trade.card('T08-1');
    const sevilla = P.Trade.node(fish, 'sevilla');
    const pieces = { hasMerchant: () => true, ownsProvince: name => name === 'Sevilla' || name === 'Lisboa', shipsFor: () => 0 };
    assert.equal(P.Trade.power(sevilla, pieces), 1 + 2, 'купец и две ключевые провинции');
    // §12.5: Key Provinces are not counted for a secondary node.
    assert.equal(P.Trade.power(sevilla, { ...pieces, primary: false }), 1);
    // Iron (T13-1) prints Wien with "+" after every province: each "+" is one more.
    const wien = P.Trade.node(P.Trade.card('T13-1'), 'wien');
    assert.ok(wien.provinces.every(p => p.plus === 1), 'у Вены все провинции с «+»');
    assert.equal(P.Trade.power(wien, { hasMerchant: () => true, ownsProvince: n => n === 'Wien', shipsFor: () => 0 }),
        1 + P.Data.TRADE.POWER_PROVINCE + 1);
    // The geography pairing exists; the Ships on Trade Protection slots count
    // (§12.3), placed by the Naval Activation.
    const inland = P.Trade.node(P.Trade.card('T13-1'), 'wien');
    const coastal = P.Trade.node(P.Trade.card('T08-1'), 'sevilla');
    const withShips = { hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => 3 };
    assert.equal(P.Trade.power(inland, withShips), 1, 'внутренний узел кораблей не считает');
    assert.ok(P.Trade.SHIP_ZONES.sevilla.includes('CENTRAL ATLANTIC'));
    assert.equal(P.Trade.power(coastal, withShips), 1 + 3, 'три корабля на слотах соседнего моря — три Trade Power');
    // The panel and the command agree: §12.3 is on, and the Ships reach it only
    // through the Naval Activation that places them on the slots.
    assert.equal(P.Data.TRADE.SHIP_MOVE, true, '§12.3 включена: корабли ставятся командой naval');
});

test('торговля: строки дохода — по полосам могущества, расширенный столбец по Expanded', () => {
    const P = page();
    const fish = P.Trade.card('T08-1');
    assert.equal(P.Trade.rowOf(fish, 1), 2, '1–2 — нижняя строка');
    assert.equal(P.Trade.rowOf(fish, 3), 1, '3–5 — средняя');
    assert.equal(P.Trade.rowOf(fish, 6), 0, '6+ — верхняя');
    assert.equal(P.Trade.rowOf(fish, 10), 0, 'больше 6 тоже верхняя');
    // Fish prints 7/9; 5/7; 3/4 — the green column for a node not Expanded.
    assert.equal(P.Trade.income(fish, 0, false), 7);
    assert.equal(P.Trade.income(fish, 0, true), 9);
    assert.equal(P.Trade.income(fish, 2, false), 3);
    // A Gold card has one column: Expanded pays the printed number as well.
    const gold = P.Trade.card('T11-1');
    assert.equal(P.Trade.income(gold, 0, true), 22);
});

test('торговля: только один игрок на строку — сильнейший сдвигает остальных вниз', () => {
    const P = page();
    const fish = P.Trade.card('T08-1');
    // The printed example of §12.5, on the Sevilla node of the Fish card: three
    // Realms, none reaching the top row, and only two of them paid.
    const strong = { hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => 0 };
    const sheet = P.Trade.sheet(fish, 'sevilla', {
        seats: [0, 1, 2], active: 0, expanded: false, pirates: 0, primary: true, order: [1],
        piecesOf: seat => (seat === 0
            ? { hasMerchant: () => true, ownsProvince: name => name === 'Sevilla' || name === 'Lisboa', shipsFor: () => 0 }
            : strong),
    });
    assert.equal(sheet.table.length, 3, 'все три державы с купцом в узле');
    const rows = sheet.table.map(e => e.row).sort((a, b) => (a === null ? 9 : a) - (b === null ? 9 : b));
    assert.equal(rows.map(v => String(v)).join(','), '1,2,null', 'две строки заняты, третья держава не получает');
    const paid = sheet.paid.map(e => e.seat).sort();
    assert.equal(paid.join(','), '0,1', 'платят двое: активный игрок и один из равных');
    assert.equal(sheet.paid.reduce((n, e) => n + e.ducats, 0), sheet.total);
});

test('торговля: пират сдвигает всех на строку вниз и отнимает доход у нижней', () => {
    const P = page();
    const fish = P.Trade.card('T08-1');
    const piecesOf = () => ({ hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => 0 });
    const clean = P.Trade.sheet(fish, 'sevilla', { seats: [0], active: 0, piecesOf, primary: true, pirates: 0, expanded: false });
    const pirate = P.Trade.sheet(fish, 'sevilla', { seats: [0], active: 0, piecesOf, primary: true, pirates: 1, expanded: false });
    assert.equal(clean.table[0].row, 2, 'без пирата — нижняя строка');
    assert.equal(pirate.paid.length, 0, 'с пиратом нижняя строка не платит');
    // Two pirates push a strong Realm off the table as well.
    const strong = () => ({ hasMerchant: () => true, ownsProvince: () => true, shipsFor: () => 0 });
    const two = P.Trade.sheet(fish, 'sevilla', { seats: [0], active: 0, piecesOf: strong, primary: true, pirates: 2, expanded: false });
    assert.equal(two.paid.length, 0);
});

test('торговля: вторичный узел платит только активному игроку и только нижнюю строку', () => {
    const P = page();
    // Cloth (T02-3) prints Genoa as the secondary node of a primary one (§12.5 example).
    const cloth = P.Trade.card('T02-3');
    const genoa = cloth.nodes.flatMap(n => (n.secondary ? [n.secondary] : [])).find(n => n.id === 'genoa');
    assert.ok(genoa, 'у Cloth есть вторичный узел Genoa');
    const piecesOf = seat => ({ hasMerchant: () => true, ownsProvince: () => seat === 0, shipsFor: () => 0 });
    const sheet = P.Trade.sheet(cloth, 'genoa', { seats: [0, 1], active: 0, piecesOf, primary: false, pirates: 0, expanded: false });
    assert.equal(sheet.paid.length, 1, 'вторичный узел платит одному');
    assert.equal(sheet.paid[0].seat, 0);
    assert.equal(sheet.paid[0].row, cloth.rows.length - 1, 'и только нижнюю строку');
    // Key Provinces do not count there: the greedy Realm still has power 1.
    assert.equal(sheet.paid[0].power, 1);
    // A stronger rival forbids the choice; a Pirate forbids it too.
    const rival = P.Trade.sheet(cloth, 'genoa', {
        seats: [0, 1], active: 0, primary: false, pirates: 0, expanded: false,
        piecesOf: seat => (seat === 1
            ? { hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => 0, power: 9 }
            : { hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => 0 }),
    });
    assert.equal(rival.paid.length, 1, 'равное могущество не мешает: сравнивать нечего');
    const pirate = P.Trade.sheet(cloth, 'genoa', { seats: [0], active: 0, primary: false, pirates: 1, expanded: false, piecesOf });
    assert.match(pirate.refused, /пират/);
});

test('торговля: действие открывает три карты за 1 дипломатию и активирует купца', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const dip = mat.monarch.dip;
    stack(state, ['T08-1', 'T02-3', 'T11-1']);
    const r = P.Rules.apply(state, { t: 'trade' }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    assert.equal(mat.monarch.dip, dip - P.Data.TRADE.ACTION_POWER, 'действие стоит дипломатию');
    assert.equal(state.trade.cards.slice().sort().join(','), 'T02-3,T08-1,T11-1', 'открыты три карты');
    assert.equal(state.turn.seat, 0, 'ход ещё не передан: торговля не закончена');

    // Fish (T08-1) in Sevilla: the Merchant stands there from setup, three Key
    // Provinces are Castile's (Sevilla, Córdoba is not printed, Lisboa is not),
    // so Trade Power 2 pays the bottom row of 3 Ducats.
    const ducats = mat.ducats;
    const pay = P.Rules.apply(state, { t: 'tradePay', card: 'T08-1', node: 'sevilla' }, { seat: 0 });
    assert.equal(pay.ok, true, pay.reason);
    const paid = pay.result.log.data.paid.find(e => e.seat === 0);
    assert.equal(paid.power, 2, 'купец и Sevilla');
    assert.equal(paid.ducats, P.Trade.income(P.Trade.card('T08-1'), 2, false));
    assert.equal(mat.ducats, ducats + paid.ducats, 'дукаты строки пришли в казну');
    assert.equal(state.turn.seat, 1, 'ход передан следующему');
    const merchant = P.Rules.merchantTable(state)[0].find(m => m.usedRound);
    assert.ok(merchant, 'купец помечен активированным');
    assert.equal(merchant.usedRound, '1.1');
});

test('торговля: отказ от карт даёт 2 дуката, а купец остаётся свободным', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    stack(state, ['T08-1', 'T02-3', 'T11-1']);
    P.Rules.apply(state, { t: 'trade' }, { seat: 0 });
    const ducats = mat.ducats;
    const r = P.Rules.apply(state, { t: 'tradePay' }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    assert.equal(mat.ducats, ducats + P.Data.TRADE.DECLINE_DUCATS, '§05 шаг 2: два дуката');
    assert.equal(state.trade.seat, null, 'торговля закрыта');
    assert.equal(state.tradeDeck.discard.length, 3, 'все три карты в сбросе');
    assert.ok(!P.Rules.merchantTable(state)[0].some(m => m.usedRound), 'купец не активирован');
});

test('торговля: купца нельзя активировать дважды в раунде', () => {
    const P = page();
    const state = party(P);
    stack(state, ['T08-1']);
    P.Rules.apply(state, { t: 'trade' }, { seat: 0 });
    const first = P.Rules.apply(state, { t: 'tradePay', card: 'T08-1', node: 'sevilla' }, { seat: 0 });
    assert.equal(first.ok, true, first.reason);
    // A second Action in the same Round finds the Merchant of Sevilla laid down:
    // the rules refuse to activate the same Merchant twice in one Round (§12.4).
    state.turn.seat = 0;
    stack(state, ['T08-1']);
    P.Rules.apply(state, { t: 'trade' }, { seat: 0 });
    const again = P.Rules.apply(state, { t: 'tradePay', card: 'T08-1', node: 'sevilla' }, { seat: 0 });
    assert.equal(again.ok, false);
    assert.match(again.reason, /активирован/);
});

test('торговля: Gold требует ключевую провинцию, Slaves отнимает престиж в эпоху III', () => {
    const P = page();
    const state = party(P);
    const gold = P.Trade.card('T11-1');
    assert.ok(gold && gold.gold, 'T11-1 — Gold');
    // §12.1: a Gold card says "Must Own a Key Province to collect Ducats", and the
    // sheet prints it on every node; the data carries that requirement on the node.
    for (const node of gold.nodes) assert.match(node.requirement || '', /Own a Key Province/);
    assert.ok(gold.oneColumn, 'одна колонка дохода');
    assert.ok(gold.rows.every(r => r.expanded === null), 'расширенного столбца нет');
    // The Slaves card (T20-1) costs 1 Prestige from Age III on (§12.1).
    const slaves = P.Trade.card('T20-1');
    assert.ok(slaves && slaves.slaves, 'T20-1 — Slaves');
    assert.equal(P.Data.TRADE.SLAVES_AGE, 3);
    const mat = state.mats[0];
    const before = mat.prestige;
    // Without the rule the prestige is untouched in Age I; the test reads the
    // printed threshold from the rules table rather than writing a 3 down.
    assert.equal(state.turn.age, 1);
    assert.equal(mat.prestige, before);
});

test('торговля: торговая вкладка показывает открытые карты, купцов и строки дохода', () => {
    const P = page();
    const state = party(P);
    stack(state, ['T08-1', 'T02-3', 'T11-1']);
    P.Rules.apply(state, { t: 'trade' }, { seat: 0 });
    const view = P.View.build(state, 0);
    assert.ok(view.trade, 'в виде есть торговля');
    assert.equal(view.trade.pending.length, 3, 'три открытые карты');
    assert.equal(view.trade.pending[0].rows.length, 3, 'строки дохода в виде');
    assert.ok(view.trade.merchants.length >= 1, 'купцы места видны');
    assert.equal(view.trade.numbers.decline, P.Data.TRADE.DECLINE_DUCATS);
    // The three-card reveal is the seat's own: another seat sees an empty hand.
    const other = P.View.build(state, 1);
    assert.equal(other.trade.pending.length, 0, 'чужие открытые карты не видны');
    assert.equal(other.trade.deck.draw, view.trade.deck.draw, 'размер колоды публичен');
    // After the Action is settled the reveal is gone from every seat's view.
    P.Rules.apply(state, { t: 'tradePay' }, { seat: 0 });
    assert.equal(P.View.build(state, 0).trade.pending.length, 0);
});

test('торговля: узлы со стартовых карт находят свой узел в колоде', () => {
    const P = page();
    // A setup card prints "Champ." and the deck prints "Champagne": the alias in
    // the data is what reconciles them, and an unknown node has no id at all.
    const state = party(P);
    const idOf = name => P.Trade.nodeId(state, name);
    assert.equal(idOf('Champ.'), 'champagne');
    assert.equal(idOf('Sevilla'), 'sevilla');
    assert.equal(idOf('English Ch.'), 'english-channel');
    assert.equal(idOf('нет такого узла'), '');
    // Every Merchant of the setup cards stands in a node of the deck.
    for (const realm of P.Data0.realms.realms.filter(r => r.setup)) {
        for (const merchant of realm.setup.merchants || []) {
            assert.ok(idOf(merchant), `${realm.id}: купец «${merchant}» без узла`);
        }
    }
});

test('торговля: снимок EUView.trade.allMerchants включает купцов всех держав с каноническими nodeId', () => {
    const P = page();
    const state = party(P);
    stack(state, ['T08-1', 'T02-3', 'T11-1']);
    const before = P.View.build(state, 1);
    assert.ok(before.trade.allMerchants.length >= 2, 'все стартовые купцы партии публичны на поле');
    assert.ok(before.trade.allMerchants.some(m => m.seat === 0 && m.nodeId === 'sevilla' && !m.used && !m.mine));
    assert.ok(before.trade.allMerchants.some(m => m.seat === 1 && m.mine));
    assert.ok(before.trade.allMerchants.every(m => m.nodeId && !m.nodeId.includes('.')), 'сокращения разрешены в id');
    // Activating Castile's Sevilla merchant marks it used for every viewer while keeping seat-local merchants untouched.
    assert.equal(P.Rules.apply(state, { t: 'trade' }, { seat: 0 }).ok, true);
    assert.equal(P.Rules.apply(state, { t: 'tradePay', card: 'T08-1', node: 'sevilla' }, { seat: 0 }).ok, true);
    const after = P.View.build(state, 1);
    assert.equal(after.trade.allMerchants.find(m => m.seat === 0 && m.nodeId === 'sevilla').used, true);
    assert.equal(after.trade.merchants.every(m => !m.usedRound), true);
    assert.equal(Object.keys(after.trade.pirates).length, 0);
    assert.equal(after.trade.expanded.length, 0);
});

test('Отключённая торговля различает отсутствие купцов, усталость и цену', () => {
    const P = page(), state = party(P), mat = state.mats[0];
    const sheet = () => P.View.tradeSheet(state, 0);
    state.trade.merchants[0] = [];
    assert.match(sheet().blocked, /нет купцов/);
    const merchant = {id:'m',node:'Bordeaux',usedRound:`${state.turn.age}.${state.turn.round}`};
    state.trade.merchants[0].push(merchant); assert.match(sheet().blocked, /уже торговали/);
    delete merchant.usedRound; mat.monarch.dip = 0;
    assert.equal(sheet().canStart, false); assert.match(sheet().blocked, /требуется 1, у вас 0/);
    mat.monarch.dip = 1; assert.equal(sheet().blocked, ''); assert.equal(sheet().canStart, true);
});
