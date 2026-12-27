// EU4 V1: the money of a Round. The numbers are checked against the printed
// rules, because a budget that drifts is worse than no budget at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishPeacePhase, settleContent } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return {
        env,
        Data: env.get('EURulesData'),
        Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'),
        State: env.get('EUState'),
        Rules: env.get('EURules'),
        View: env.get('EUView'),
    };
}

/** A Realm mat straight from the printed setup card. */
function matOf(P, id) {
    const realm = (P.env.get('EU_DATA').realms.realms).find(r => r.id === id);
    return P.Players.mat(realm);
}

/** Two seated Realms, party started, phase as asked. */
function party(P, phase = 'income') {
    const state = P.State.create({ seed: 3 });
    state.seats.push({ seat: 0, name: 'Аня', realm: null, ready: false, host: true, connected: true });
    state.seats.push({ seat: 1, name: 'Боря', realm: null, ready: false, host: false, connected: true });
    P.Rules.apply(state, { t: 'pickRealm', realm: 'castile' }, { seat: 0 });
    P.Rules.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 1 });
    P.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 0 });
    P.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 1 });
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    // The party now starts in the Draw Phase; the fixture pins the clock where
    // the case needs it, including `peace`.
    state.turn.phase = phase;
    state.turn.step = phase === 'income' ? 'open' : '';
    return state;
}

test('бюджет: налог с городов и вассалов сходится с напечатанным', () => {
    const P = page();
    const castile = matOf(P, 'castile');
    const tax = P.Budget.taxIncome(castile);
    // The aid prints Castile 1444 as 12 Ducats; the setup card lists 9 towns.
    assert.equal(tax.ducats, 12);
    assert.equal(tax.small + tax.large, 9);

    // The aid prints Venice as "7+v": 7 ducats and one Vassal token. A Vassal counts
    // in pairs (the owner's rule), so the single odd Vassal adds nothing: Venice is 7.
    const venice = matOf(P, 'venice');
    assert.equal(P.Budget.taxIncome(venice).ducats, 7);
    assert.equal(P.Budget.taxIncome(venice).vassalsTaxed, 0);

    // A vassal is half a ducat (07-governing §7.5): two of them are one ducat.
    const withVassals = { ...castile, vassals: [{ name: 'a' }, { name: 'b' }] };
    assert.equal(P.Budget.taxIncome(withVassals).ducats, 13);

    // Vassals count in pairs (the owner's rule): an odd Vassal adds nothing until
    // its pair comes, so seven Vassals pay exactly as six (12 + 3 = 15).
    const six = { ...castile, vassals: Array.from({ length: 6 }, (_, i) => ({ name: 'v' + i })) };
    const seven = { ...castile, vassals: Array.from({ length: 7 }, (_, i) => ({ name: 'v' + i })) };
    assert.equal(P.Budget.taxIncome(six).ducats, 15);
    assert.equal(P.Budget.taxIncome(seven).ducats, 15, '7 вассалов платят как 6');
    assert.equal(P.Budget.taxIncome(seven).vassalsTaxed, 6);
});

test('бюджет: содержание войск — 1 за регуляр, 2 за наёмника, ½ за корабль', () => {
    const P = page();
    const mat = {
        towns: [], vassals: [], advisors: [], interest: [],
        stability: 0,
        units: [
            { type: 'infantry', count: 3 },
            { type: 'cavalry', count: 1 },
            { type: 'infantry', count: 2, mercenary: true },
        ],
        // rules/04 §4.4 B: ½ Ducat for each Ship at sea; a Ship in a Port is not paid for.
        armies: [
            { where: 'AEGEAN SEA', units: [{ type: 'lightShip', count: 2 }, { type: 'galley', count: 1 }] },
            { where: 'port:Venezia', units: [{ type: 'lightShip', count: 5 }] },
        ],
    };
    const upkeep = P.Budget.upkeep(mat);
    assert.equal(upkeep.regular, 4);
    assert.equal(upkeep.mercenary, 2);
    assert.equal(upkeep.ships, 3);
    assert.equal(upkeep.ducats, 4 * 1 + 2 * 2 + 3 * 0.5);
});

test('бюджет: стабильность меняет доход на 2 дуката, проценты — по жетону', () => {
    const P = page();
    const base = { towns: [{ size: 'small' }], vassals: [], units: [], advisors: [], interest: [] };
    assert.equal(P.Budget.budget({ ...base, stability: 0 }).total, 1);
    assert.equal(P.Budget.budget({ ...base, stability: 2 }).total, 3);
    assert.equal(P.Budget.budget({ ...base, stability: -2 }).total, -1);
    assert.equal(P.Budget.budget({ ...base, stability: 0, interest: [{}, {}] }).total, -1);
});

test('бюджет: налог с вассалов не удваивается в итоге раунда', () => {
    const P = page();
    // 07-governing §7.5: "Налог с городов" and "Налог с вассалов" are the two
    // halves of one Base Tax Income — `taxIncome().ducats` already adds both, so
    // a Round with 3 Vassals must pay exactly that once into `mat.ducats`, not
    // the Vassal half a second time through its own display row.
    const mat = { towns: [{ size: 'large' }], vassals: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
        units: [], advisors: [], interest: [], stability: 0 };
    const budget = P.Budget.budget(mat);
    // Three Vassals pay as two (a pair, ½ each): 2 (город) + 1 (пара вассалов).
    assert.equal(budget.tax.ducats, 3, '2 (город) + 1 (пара вассалов по ½)');
    assert.equal(budget.income, 3);
    assert.equal(budget.total, 3, 'итог раунда равен доходу — вассалы не считаются дважды');
    assert.equal(budget.rows.find(r => r.id === 'tax').value, 2, 'строка — только налог с городов');
    assert.equal(budget.rows.find(r => r.id === 'vassalTax').value, 1);
});

test('бюджет: §18.1 — Imperial Authority Императора добавляется к Манпауэру и Налогу', () => {
    const P = page();
    const base = { towns: [{ size: 'large' }], vassals: [], units: [], advisors: [], interest: [], stability: 0 };
    // Not the Emperor: no bonus anywhere, by the printed condition alone.
    assert.equal(P.Budget.imperialBonus(base), 0);
    assert.equal(P.Budget.manpower(base).units >= P.Data.ARMY.REFRESH_MIN, true);
    // S1-01/S2-01's own printed fact: the 1444 Emperor starts at +3 Imperial
    // Authority ("+3 Manpower", "+3 Tax Income" on Austria's setup card) — the
    // mechanic itself is checked here, on a minimal mat.
    const emperor = { ...base, emperor: true, imperialAuthority: 3 };
    assert.equal(P.Budget.imperialBonus(emperor), 3);
    const noEmperorManpower = P.Budget.manpower(base).units;
    assert.equal(P.Budget.manpower(emperor).units, noEmperorManpower + 3,
        'Манпауэр Императора — обычный расчёт плюс Imperial Authority');
    const budget = P.Budget.budget(emperor);
    assert.equal(budget.rows.find(r => r.id === 'imperial').value, 3);
    assert.equal(budget.imperial, 3);
    assert.equal(budget.income, budget.tax.ducats + 3, 'налоговый бонус Императора не часть Base Tax Income');
    assert.equal(budget.total, budget.income);
    // A Realm not seated as Emperor never gets a row for it, printed or not.
    assert.equal(P.Budget.budget(base).rows.some(r => r.id === 'imperial'), false);
});

test('бюджет: монаршая власть — навык правителя + советники + стабильность', () => {
    const P = page();
    const castile = matOf(P, 'castile');
    const power = P.Budget.monarchPower(castile);
    assert.deepEqual([power.adm, power.dip, power.mil], [1, 1, 2], 'Фердинанд/Изабелла по карте');

    const interregnum = { ...castile, interregnum: true, ruler: null };
    const r = P.Budget.monarchPower(interregnum);
    assert.deepEqual([r.adm, r.dip, r.mil], [1, 1, 1], 'междуцарствие: 1 везде');

    const withAdvisor = { ...castile, advisors: [{ type: 'mil', skill: 2, upkeep: 3 }] };
    assert.equal(P.Budget.monarchPower(withAdvisor).mil, 4);

    assert.equal(P.Budget.monarchPower({ ...castile, stability: 3 }).bonus, 2, '+3 стабильности: 2 свободные');
    assert.equal(P.Budget.monarchPower({ ...castile, stability: -3 }).bonus, -1, '−3 стабильности: 1 меньше');
});

test('бюджет: цены отрядов и стоимость стабильности — из правил', () => {
    const P = page();
    assert.equal(P.Budget.unitPrice('infantry'), 2);
    assert.equal(P.Budget.unitPrice('cavalry'), 5);
    assert.equal(P.Budget.unitPrice('artillery'), 6);
    assert.equal(P.Budget.unitPrice('infantry', 'mercenary'), 4);
    assert.equal(P.Budget.unitPrice('lightShip'), 4);
    assert.equal(P.Budget.unitPrice('heavyShip'), 10);
    assert.equal(P.Budget.unitPrice('galley'), 2);
    assert.equal(P.Budget.unitPrice('dragon'), null);
    // 5 Administrative Power +/– current Stability (05-basic-actions §5.3).
    assert.equal(P.Budget.stabilityCost(0), 5);
    assert.equal(P.Budget.stabilityCost(-3), 2);
    assert.equal(P.Budget.stabilityCost(2), 7);
});

test('бюджет: дукаты за пас — по таблице на число игроков', () => {
    const P = page();
    assert.deepEqual([0, 1, 2].map(i => P.Budget.passDucats(3, i)), [5, 2, 0]);
    assert.deepEqual([0, 1, 2, 3].map(i => P.Budget.passDucats(4, i)), [5, 3, 2, 0]);
    assert.deepEqual([0, 1, 2, 3].map(i => P.Budget.passDucats(6, i)), [5, 3, 2, 1]);
});

test('партия: старт раскладывает планшеты из стартовых карт', () => {
    const P = page();
    const state = party(P, 'peace');
    const castile = state.mats[0];
    assert.equal(castile.id, 'castile');
    assert.equal(castile.towns.length, 9);
    assert.ok(castile.units.length > 0);
    assert.equal(castile.ruler.skill.mil, 2);
    assert.equal(state.mats[1].id, 'france');
    // The party opens in the Draw Phase; this fixture puts the clock on Peace.
    assert.equal(state.turn.phase, 'peace');
});

test('партия: доход собирается только в своей фазе и только один раз', () => {
    const P = page();
    const state = party(P, 'peace');
    const early = P.Rules.apply(state, { t: 'collect' }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /фаза/);

    state.turn.phase = 'income';
    state.turn.step = 'open';
    const first = P.Rules.apply(state, { t: 'collect' }, { seat: 0 });
    assert.equal(first.ok, true);
    // The Treasury opens with the scenario's 15 Ducats (rules §3), so the
    // printed income of 8 lands on 23; the pools add their income to the 3.
    assert.equal(state.mats[0].ducats, P.Data.SETUP.DUCATS + 8, 'Кастилия: 12 налог − 4 содержание');
    assert.equal(state.mats[0].monarch.adm, P.Data.SETUP.MONARCH + 1);
    assert.equal(state.mats[0].monarch.dip, P.Data.SETUP.MONARCH + 1);
    assert.equal(state.mats[0].monarch.mil, P.Data.SETUP.MONARCH + 2);

    const again = P.Rules.apply(state, { t: 'collect' }, { seat: 0 });
    assert.equal(again.ok, false, 'доход раунда собирают раз');

    assert.equal(P.Rules.apply(state, { t: 'collect' }, { seat: 1 }).ok, true);
    assert.equal(state.turn.step, 'collected', 'все места собрали — шаг закрыт');
    assert.equal(state.round.length, 2);
});

test('партия: заём даёт 5, возврат стоит 6, больше пяти займов нельзя', () => {
    const P = page();
    const state = party(P, 'income');
    // A loan must be repayable by the Realm that takes it.
    state.mats[0].ducats = 10;
    const mat = state.mats[0];
    const before = mat.ducats;
    assert.equal(P.Rules.apply(state, { t: 'takeLoan' }, { seat: 0 }).ok, true);
    assert.equal(mat.ducats, before + 5);
    assert.equal(mat.interest.length, 1);
    assert.equal(P.Rules.apply(state, { t: 'repayLoan' }, { seat: 0 }).ok, true);
    assert.equal(mat.ducats, before - 1);
    assert.equal(mat.interest.length, 0);

    for (let i = 0; i < 5; i++) P.Rules.apply(state, { t: 'takeLoan' }, { seat: 0 });
    const over = P.Rules.apply(state, { t: 'takeLoan' }, { seat: 0 });
    assert.equal(over.ok, false);
    assert.match(over.reason, /5\+/);
});

test('партия: 07 Loans — дефицит закрывается принудительными займами по 5 до нуля казны', () => {
    const P = page();
    const state = party(P, 'income');
    const mat = state.mats[0];
    // 20 regulars and nothing else: the round costs 20 Ducats more than it brings.
    Object.assign(mat, { ducats: 0, towns: [], vassals: [], armies: [], advisors: [], interest: [],
        stability: 0, units: [{ type: 'infantry', count: 20 }] });
    const total = P.Budget.budget(mat).total;
    assert.equal(total, -20);
    const first = P.Rules.apply(state, { t: 'collect' }, { seat: 0 });
    assert.equal(first.ok, true);
    // Four Loans of 5 bring the Treasury back to 0; no Bankruptcy.
    assert.equal(mat.interest.length, 4, 'четыре принудительных займа');
    assert.equal(mat.ducats, 0);
    assert.ok(!mat.bankrupt, 'банкротства нет, казна дошла до нуля');
    assert.equal(state.round[state.round.length - 1].forcedLoans, 4);
});

test('партия: 07 Bankruptcy — дефицит сверх пяти займов: казна 0, штрафы и наёмники уходят', () => {
    const P = page();
    const state = party(P, 'income');
    const mat = state.mats[0];
    // 40 regulars and 2 mercenaries against 0 Ducats: five Loans (25) still leave it at −19.
    Object.assign(mat, { ducats: 0, towns: [], vassals: [], armies: [], advisors: [{ name: 'a' }], interest: [],
        stability: 0, prestige: 10,
        units: [{ type: 'infantry', count: 40 }, { type: 'infantry', count: 2, mercenary: true }] });
    const apply = P.Rules.apply(state, { t: 'collect', powerChoice: ['adm'] }, { seat: 0 });
    assert.equal(apply.ok, true);
    assert.equal(mat.bankrupt, 1, 'банкротство записано один раз');
    assert.equal(mat.ducats, 0, 'казна — 0, а не отрицательная');
    assert.equal(mat.stability, -3, 'стабильность −3');
    assert.equal(mat.prestige, 5, 'престиж −5');
    assert.equal(mat.interest.length, 2, 'пять займов минус три жетона, сброшенных при банкротстве');
    assert.ok(mat.units.every(u => !u.mercenary), 'наёмники распущены');
    assert.equal(mat.advisors.length, 0, 'все советники уволены');
});

test('партия: фазы идут по порядку, уборка заканчивает раунд', () => {
    const P = page();
    const state = party(P, 'peace');
    finishPeacePhase(P.env,state);
    assert.equal(state.turn.phase, 'income');

    const early = P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(early.ok, false, 'из дохода нельзя уйти, пока не собрали все');

    P.Rules.apply(state, { t: 'collect' }, { seat: 0 });
    P.Rules.apply(state, { t: 'collect' }, { seat: 1 });
    assert.equal(P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 }).ok, true);
    assert.equal(state.turn.phase, 'cleanup');
    assert.equal(P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 }).ok, true);
    settleContent(P.env,state);
    assert.equal(state.turn.round, 2, 'уборка закрывает раунд');
    assert.equal(state.turn.phase, 'draw');
    // The mat resets for the new Round through the one place that owns it.
    assert.equal(state.mats[0].hasPassed, false);
});

test('партия: расходы режутся в фазе дохода, до расчёта', () => {
    const P = page();
    const state = party(P, 'peace');
    const mat = state.mats[0];
    mat.advisors.push({ name: 'Советник', type: 'mil', skill: 1, upkeep: 3 });
    const wrongPhase = P.Rules.apply(state, { t: 'cutCosts', kind: 'advisor', index: 0, count: 0 }, { seat: 0 });
    assert.equal(wrongPhase.ok, false, 'не в фазе дохода расходы не режутся');

    state.turn.phase = 'income';
    state.turn.step = 'open';
    assert.equal(P.Rules.apply(state, { t: 'cutCosts', kind: 'advisor', index: 0, count: 0 }, { seat: 0 }).ok, true);
    assert.equal(mat.advisors.length, 0);
    const units = mat.units.length;
    assert.equal(P.Rules.apply(state, { t: 'cutCosts', kind: 'unit', index: 0, count: 1 }, { seat: 0 }).ok, true);
    assert.ok(mat.units.length <= units, 'отряд распущен или уменьшен');
});

test('фаза 4 A: корабли в море уходят в порт бесплатно, у бота — на своём шаге', () => {
    const P = page();
    const state = party(P, 'income');
    const mat = state.mats[0];
    // Castile's fleet at sea: 2 Light Ships, 1/2 Ducat each in Upkeep (§4.4 B).
    const atSea = () => mat.armies.filter(a => !String(a.where).startsWith('port:'))
        .flatMap(a => a.units.filter(u => P.Data.ARMY.SEA.includes(u.type)));
    assert.ok(atSea().length > 0, 'флот Кастилии на море');
    const before = P.Budget.upkeep(mat);
    assert.ok(before.ships > 0);
    // A player keeps the choice and recalls through cutCosts at no Power cost.
    const power = JSON.parse(JSON.stringify(mat.monarch));
    const res = P.Rules.apply(state, { t: 'cutCosts', kind: 'recall' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(res.result.log.data.what, 'recall');
    assert.deepEqual({ ...mat.monarch }, power, 'возврат в порт бесплатен');
    const after = P.Budget.upkeep(mat);
    assert.equal(after.ships, 0, 'в порту корабли не содержатся');
    assert.ok(after.ducats < before.ducats);
    // A Port is filled to its printed room, never beyond (§9b).
    const again = P.Rules.apply(state, { t: 'cutCosts', kind: 'recall' }, { seat: 0 });
    assert.equal(again.ok, false, 'в море больше нет кораблей');
    // The Bot has no hand: its own Income step recalls first, then bills.
    const botState = party(P, 'income');
    const bot = botState.mats[1];
    bot.bot = true;
    bot.ducats = 0;
    // A Zone one of France's own Ports faces, else no Port can take the Ship.
    const seaZone = 'BAY OF BISCAY';
    bot.armies.push({ id: 'bot-sea', where: seaZone, units: [{ type: 'lightShip', count: 1, mercenary: false }] });
    bot.units.push({ type: 'lightShip', count: 1, mercenary: false });
    const botRes = P.Rules.apply(botState, { t: 'collect' }, { seat: 1 });
    assert.equal(botRes.ok, true, botRes.reason);
    assert.equal(botRes.result.log.data.bot, true, 'бот собирает доход как бот');
    assert.equal(bot.armies.filter(a => a.where === seaZone && a.units.length).length, 0,
        'корабль бота вернулся в порт до подсчёта');
    assert.ok(bot.armies.some(a => String(a.where).startsWith('port:')), 'корабль стоит в порту');
});
