// EU4 V2: the order of the Turn and the Pass. One engine function owns who acts
// next; this file proves the printed ladder, the event obligation and the token.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishPeacePhase } from './eu-content-support.mjs';
import { settleContent } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView') };
}

const REALMS = ['castile', 'france', 'england', 'ottomans', 'portugal', 'ulm'];

/** A started party with `n` Realms, the Action Phase open. */
function actionPhase(P, n = 3) {
    const state = P.State.create({ seed: 7 });
    for (let i = 0; i < n; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < n; i++) {
        P.Rules.apply(state, { t: 'pickRealm', realm: REALMS[i] }, { seat: i });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat: i });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    finishDraw(P, state);
    return state;
}

/** Finish each player's independent draw and optional mission selection. */
function finishDraw(P, state) {
    const R=P.Rules, order=state.turn.cardDraw.order.slice();
    for (const seat of order) {
        while (state.turn.cardDraw?.remainingBySeat?.[seat] > 0)
            assert.equal(R.apply(state, {t:'drawCards', deck:'ADM'}, {seat}).ok, true);
        for (const card of state.hands[seat].filter(c=>!c.paid).slice())
            assert.equal(R.apply(state, {t:'keepCard', instance:card.instance, keep:false}, {seat}).ok, true);
    }
    if (state.turn.cardDraw?.stage === 'missions') for (const seat of order)
        if (!state.turn.cardDraw.ready.includes(seat)) assert.equal(R.apply(state,{t:'finishMissionChoice'},{seat}).ok,true);
    assert.equal(state.turn.phase, 'action');
}

function influence(P, state, seat) {
    const area = P.Rules.influenceOptions(state, seat).areas[0].area;
    const result = P.Rules.apply(state, { t: 'influence', area, count: 1 }, { seat });
    assert.ok(result.ok, result.reason);
}

/** Take the leftmost open Event, choosing A when the card offers a choice. */
function takeOne(state, P, seat) {
    const slot = (state.eventDisplay || []).find(s => s.faceUp);
    if (!slot) return { ok: false, reason: 'на столе нет открытого события' };
    const card = (P.env.get('EU_DATA').events.cards || []).find(c => c.id === slot.id);
    const option = card && card.options.length ? 'A' : undefined;
    const result = P.Rules.apply(state, { t: 'takeEvent', event: slot.id, option, other: (seat + 1) % state.seats.length }, { seat });
    if (result.ok) settleContent(P.env, state);
    return result;
}

/**
 * Everyone takes the Event Action in turn order, so the phase is ready to pass.
 * The Event is the card lying open on the display (§16.2) — this file tests the
 * order of Turns, not the cards, so it always takes the leftmost open one.
 */
function takeEvents(state, P, n) {
    for (let i = 0; i < n; i++) {
        const seat = state.turn.seat;
        assert.equal(takeOne(state, P, seat).ok, true, 'событие берётся на месте ' + seat);
    }
    // Taking an Event collects the Ducats piled on its card (§05 step 1). That is
    // the Event's money, not the Pass ladder's: this file counts the ladder, so
    // every treasury goes back to its printed start first.
    for (const mat of Object.values(state.mats)) mat.ducats = P.Data.SETUP.DUCATS;
}

test('пас: ход открывается первым игроком и идёт по местам', () => {
    const P = page();
    const state = actionPhase(P, 3);
    assert.equal(state.turn.phase, 'action');
    assert.equal(state.turn.first, 0);
    assert.equal(state.turn.seat, 0, 'первый ход — у первого игрока');

    takeEvents(state, P, 3);
    assert.equal(state.turn.seat, 0, 'круг вернулся к первому');
    assert.equal(state.turn.order.length, 0);
});

test('пас: без события пасовать нельзя, и ход чужой не взять', () => {
    const P = page();
    const state = actionPhase(P, 3);
    assert.equal(P.Rules.apply(state, { t: 'pass' }, { seat: 1 }).ok, false, 'чужой ход не взять');
    const noEvent = P.Rules.apply(state, { t: 'pass' }, { seat: 0 });
    assert.equal(noEvent.ok, false);
    assert.match(noEvent.reason, /событие/);

    // Every Realm takes its event once, in turn order; the clock comes back to 0.
    takeEvents(state, P, 3);
    assert.equal(state.turn.seat, 0);
    assert.equal(P.Rules.apply(state, { t: 'pass' }, { seat: 0 }).ok, true);
});

test('пас: дукаты идут по напечатанной таблице в порядке паса', () => {
    const P = page();
    for (const n of [3, 4, 5, 6]) {
        const state = actionPhase(P, n);
        takeEvents(state, P, n);
        const ladder = P.Data.PASS[n];
        const paid = [];
        // Pass in strict turn order: the order of passing is the whole table.
        for (let i = 0; i < ladder.length; i++) {
            const seat = state.turn.seat;
            const before = state.mats[seat].ducats;
            const r = P.Rules.apply(state, { t: 'pass' }, { seat });
            assert.equal(r.ok, true, 'пас ' + (i + 1) + ' из ' + ladder.length + ' при ' + n + ' игроках');
            paid.push(r.result.log.data.reward);
            assert.equal(state.mats[seat].ducats - before, r.result.log.data.reward, 'дукаты на планшете');
        }
        assert.equal(paid.join(','), ladder.join(','), 'лестница на ' + n + ' игроков');

        // The ladder is spent: the rest of the table gets a last Turn, unpaid,
        // and a pass is refused there instead of paying a phantom zero.
        assert.equal(P.View.build(state, 0).action.final, true);
        const refused = P.Rules.apply(state, { t: 'pass' }, { seat: state.turn.seat });
        assert.equal(refused.ok, false);
        assert.match(refused.reason, /последний ход/);
        while (state.turn.phase === 'action') {
            const seat = state.turn.seat;
            influence(P, state, seat);
        }
        assert.equal(state.turn.phase, 'peace');
    }
});

test('пас: таблица паса совпадает с планшетом и EUBudget', () => {
    const P = page();
    // The printed table groups 4–5 players into one column (rules §4.2).
    assert.deepEqual(P.Data.PASS[5], P.Data.PASS[4], '5 игроков идут по колонке 4–5');
    for (const players of [3, 4, 5, 6]) {
        const ladder = P.Data.PASS[players];
        for (let i = 0; i < ladder.length; i++) {
            assert.equal(P.env.get('EUBudget').passDucats(players, i), ladder[i]);
        }
    }
    // Two players are not printed because a 2-player party is not in the rules.
    assert.equal(P.env.get('EUBudget').passDucats(2, 0), 0);
});

test('пас: спасовавшие места пропускаются, фаза закрывается когда спасовали все', () => {
    const P = page();
    const state = actionPhase(P, 3);
    // Everyone takes the event first; the turn order is 0 -> 1 -> 2.
    takeEvents(state, P, 3);
    assert.equal(state.turn.seat, 0);

    const a = P.Rules.apply(state, { t: 'pass' }, { seat: 0 });
    assert.equal(a.ok, true);
    assert.equal(a.result.log.data.next, 1, 'ход уходит следующему');
    assert.equal(state.mats[0].hasPassed, true);
    assert.equal(state.mats[0].ducats, P.Data.SETUP.DUCATS + 5, 'стартовая казна + 5 за пас');

    const blocked = P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(blocked.ok, false, 'пока не спасовали все, фаза не закрывается');

    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });
    assert.equal(state.mats[1].ducats, P.Data.SETUP.DUCATS + 2);
    // Seat 1 has passed, so the next turn is 2, never back to 0.
    assert.equal(state.turn.seat, 2);

    // The ladder for 3 players pays two places, so this is the last wave: seat 2
    // gets a Turn (not a paid pass), and the phase closes after it.
    influence(P, state, 2);
    assert.equal(state.mats[2].ducats, P.Data.SETUP.DUCATS, 'за последний ход дукаты не платят');
    assert.equal(state.turn.phase, 'peace', 'все прошли — фаза действий закрыта');
    assert.equal(state.pending.kind, 'phase');
    finishPeacePhase(P.env,state);
    assert.equal(state.turn.phase, 'income');
});

test('пас: после круга ходов спасовавшее место больше не получает ход', () => {
    const P = page();
    const state = actionPhase(P, 4);
    takeEvents(state, P, 4);
    P.Rules.apply(state, { t: 'pass' }, { seat: 0 });
    // 1 and 2 end their turns with an action; the clock must never return to 0.
    for (const seat of [1, 2, 3]) {
        influence(P, state, seat);
    }
    // Only one pass so far, so the wheel keeps turning among those still in:
    // the clock came back to seat 1 and never to the passed seat 0.
    assert.equal(state.turn.phase, 'action');
    assert.equal(state.turn.seat, 1);
    assert.equal(state.mats[0].hasPassed, true);

    // Finish it: passes 2 and 3 spend the ladder, seat 3 gets the last Turn.
    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });
    P.Rules.apply(state, { t: 'pass' }, { seat: 2 });
    assert.equal(state.turn.seat, 3);
    assert.equal(P.View.build(state, 0).action.final, true);
    influence(P, state, 3);
    assert.equal(state.turn.phase, 'peace');
    assert.equal(state.mats[3].hasPassed, true, 'последний ход считается пасом');
});

test('пас: жетон первого игрока переходит по порядку паса', () => {
    const P = page();
    // A Realm other than the holder passes first: it takes the token next Round.
    const state = actionPhase(P, 3);
    takeEvents(state, P, 3);
    influence(P, state, 0);
    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });
    assert.equal(state.turn.seat, 2);
    P.Rules.apply(state, { t: 'pass' }, { seat: 2 });        // ladder spent
    assert.equal(state.turn.seat, 0);
    // The holder's last Turn goes to the first passer: seat 1 becomes First Player.
    influence(P, state, 0);
    assert.equal(state.turn.phase, 'peace');
    assert.equal(state.mats[0].hasPassed, true);
    assert.equal(P.View.build(state, 0).action.nextFirst, 1);

    // Round runs to the end: the token really moves.
    finishPeacePhase(P.env,state);   // all mandatory A-I and Income
    for (const seat of [0, 1, 2]) P.Rules.apply(state, { t: 'collect' }, { seat });
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });   // cleanup
    P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });   // round 2, draw
    assert.equal(state.turn.round, 2);
    assert.equal(state.turn.first, 1);
    assert.equal(state.mats[0].hasPassed, false, 'новый раунд — чистый статус');

    // And the new Round's Action Phase opens with the new holder.
    finishDraw(P, state);
    assert.equal(state.turn.phase, 'action');
    assert.equal(state.turn.seat, 1);
});

test('пас: если первый игрок спасовал первым, жетон берёт второй', () => {
    const P = page();
    const state = actionPhase(P, 3);
    takeEvents(state, P, 3);
    P.Rules.apply(state, { t: 'pass' }, { seat: 0 });
    // Alone, one pass cannot settle it: the holder stays the fallback.
    assert.equal(P.View.build(state, 0).action.nextFirst, 0);
    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });
    assert.equal(P.View.build(state, 0).action.nextFirst, 1, 'второй спасовавший берёт жетон');
});

test('пас: событие берётся раз в раунд, и после него ход уходит', () => {
    const P = page();
    const state = actionPhase(P, 3);
    const first = (state.eventDisplay || []).find(s => s.faceUp);
    assert.equal(takeOne(state, P, 0).ok, true);
    assert.equal(state.turn.seat, 1);
    assert.equal(P.Rules.apply(state, { t: 'takeEvent', event: first.id }, { seat: 0 }).ok, false,
        'второе событие в раунде не берётся');
    assert.equal(state.mats[0].eventsTaken, P.Data.TURN.EVENT_PER_ROUND);
});

test('пас: вид отдаёт фазу действий одним полем', () => {
    const P = page();
    const state = actionPhase(P, 3);
    const v = P.View.build(state, 0);
    assert.equal(v.action.seat, 0);
    assert.equal(v.action.first, 0);
    assert.equal(v.action.nextReward, 5);
    assert.equal(v.action.passed.length, 0);
    assert.equal(v.actions.includes('pass'), true);
    assert.equal(v.actions.includes('takeEvent'), true);
    assert.equal(v.actions.includes('endTurn'), false);
    // Nothing in the view recomputes the order: the lobby phase has no turn panel.
    assert.equal(P.View.build(P.State.create({ seed: 1 }), 0).action, null);
});

test('пас: когда платные места кончились, оставшиеся получают последний ход', () => {
    const P = page();
    // Three players: the ladder pays only the first two passes.
    const state = actionPhase(P, 3);
    takeEvents(state, P, 3);
    assert.equal(P.View.build(state, 0).action.final, false);
    assert.equal(P.View.build(state, 0).action.paidPlaces, P.Data.PASS[3].length);

    P.Rules.apply(state, { t: 'pass' }, { seat: 0 });   // 1st, +5
    assert.equal(P.View.build(state, 0).action.final, false);
    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });   // 2nd, +2 — ladder spent
    assert.equal(P.View.build(state, 0).action.final, true, 'платные места кончились');

    // The remaining Realm still has its Turn; nothing is paid for it.
    assert.equal(state.turn.seat, 2);
    assert.equal(state.mats[2].hasPassed, false);
    influence(P, state, 2);
    assert.equal(state.mats[2].hasPassed, true);
    assert.equal(state.mats[2].ducats, P.Data.SETUP.DUCATS, 'за последний ход дукаты не платят');
    assert.equal(state.turn.phase, 'peace', 'все прошли — фаза закрыта');
});

test('пас: за последним ходом нельзя вернуться к спасовавшим', () => {
    const P = page();
    const state = actionPhase(P, 4);
    takeEvents(state, P, 4);
    // Four players pay three places: after the third pass a last wave begins.
    P.Rules.apply(state, { t: 'pass' }, { seat: 0 });
    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });
    P.Rules.apply(state, { t: 'pass' }, { seat: 2 });
    assert.equal(P.View.build(state, 0).action.final, true);
    assert.equal(state.turn.seat, 3, 'четвёртый получает последний ход');
    influence(P, state, 3);
    assert.equal(state.turn.phase, 'peace');
});

test('пас: в последней волне без события дают ещё один ход — на событие', () => {
    const P = page();
    const state = actionPhase(P, 3);
    // Seats 0 and 1 take their Event and Pass; seat 2 defers its Event.
    assert.equal(takeOne(state, P, 0).ok, true);
    assert.equal(takeOne(state, P, 1).ok, true);
    assert.equal(state.turn.seat, 2);
    assert.equal(P.Rules.apply(state, { t: 'pass' }, { seat: 0 }).ok, false, 'не свой ход');
    // Seat 2 spends its Turn without an Event and the wheel comes round to 0.
    influence(P, state, 2);
    assert.equal(state.turn.seat, 0);
    // Seats 0 and 1 have their Events: they Pass in order, spending the ladder.
    P.Rules.apply(state, { t: 'pass' }, { seat: 0 });
    P.Rules.apply(state, { t: 'pass' }, { seat: 1 });
    assert.equal(P.View.build(state, 0).action.final, true, 'лестница на 3 игроков исчерпана');
    assert.equal(state.turn.seat, 2);

    // Seat 2 has no Event yet: a Turn there is not a Pass, and the clock stays on it.
    influence(P, state, 2);
    assert.equal(state.mats[2].hasPassed, false, 'ход без события не считается пасом');
    assert.equal(state.turn.phase, 'action');
    assert.equal(state.turn.seat, 2, 'без события место получает ещё ход');

    const before = JSON.stringify(state);
    const extra = P.Rules.apply(state, { t: 'changeFocus', to: 'mil' }, { seat: 2 });
    assert.equal(extra.ok, false);
    assert.match(extra.reason, /событие/);
    assert.equal(JSON.stringify(state), before);

    // Taking the Event is what ends its Round: the phase closes right after.
    const last = takeOne(state, P, 2);
    assert.equal(last.ok, true);
    assert.equal(state.mats[2].hasPassed, true);
    assert.equal(state.turn.phase, 'peace');
});

test('малое действие не тратит ход, а пустой ход не принимается', () => {
    const P = page(), state = actionPhase(P, 3);
    assert.equal(P.Rules.apply(state, { t: 'takeLoan' }, { seat: 0 }).ok, true);
    assert.equal(state.turn.seat, 0);
    const before = JSON.stringify(state);
    assert.equal(P.Rules.apply(state, { t: 'endTurn' }, { seat: 0 }).ok, false);
    assert.equal(JSON.stringify(state), before);
    assert.equal(P.Rules.apply(state, { t: 'changeFocus', to: 'mil' }, { seat: 0 }).ok, true);
    assert.equal(state.turn.seat, 1);
    assert.equal(state.mats[0].hasPassed, false);
});
