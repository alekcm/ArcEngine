// EU4 V3: the Action Cards. Every number here is the printed one, and every
// command goes through EURules — the panel never holds a card or a price.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

/** A started party in the Draw Phase, two Realms. */
function party(P) {
    const state = P.State.create({ seed: 21 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    return state;
}

const hand = (state, seat) => state.hands[seat] || [];

test('карты: данные несут 108 карт трёх колод, по 36 на колоду', () => {
    const P = page();
    const cards = P.Data0.cards.cards;
    assert.equal(cards.length, 108);
    for (const deck of P.Data.CARDS.DECKS) {
        assert.equal(cards.filter(c => c.deck === deck).length, 36, 'колода ' + deck);
    }
    // Every card prints its own power type, its character and its action text.
    for (const c of cards) {
        assert.ok(c.cost[deckPower(c.deck)] > 0, c.id + ': цена в своей власти');
        assert.ok(c.character && c.character.kind, c.id + ': персонаж');
        assert.ok(c.text.length, c.id + ': текст действия');
    }
    const groups = P.Data0.cards.groups;
    assert.equal(groups.length, 27, 'карты с общим текстом — группы');
});

function deckPower(deck) {
    return { ADM: 'adm', DIP: 'dip', MIL: 'mil' }[deck];
}

test('карты: в начале раунда берут 3 карты, по одной из каждой колоды', () => {
    const P = page();
    const state = party(P);
    assert.equal(state.turn.phase, 'draw');
    const res = P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    assert.equal(res.ok, true);
    assert.equal(hand(state, 0).length, P.Data.CARDS.DRAW);
    assert.equal(res.result.log.data.cards.map(id => id.slice(0, 3)).sort().join(','), 'ADM,DIP,MIL',
        'по одной карте из каждой колоды');

    // The printed Draw Phase happens once a Round.
    const again = P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    assert.equal(again.ok, false);
    assert.match(again.reason, /уже взяты/);
    // And only in that phase.
    state.turn.phase = 'action';
    assert.equal(P.Rules.apply(state, { t: 'drawCards' }, { seat: 1 }).ok, false);
});

test('карты: колода тасуется детерминированно — повтор партии даёт те же карты', () => {
    const P = page();
    const a = party(P);
    const b = party(P);
    P.Rules.apply(a, { t: 'drawCards' }, { seat: 0 });
    P.Rules.apply(b, { t: 'drawCards' }, { seat: 0 });
    assert.equal(hand(a, 0).map(c => c.id).join(), hand(b, 0).map(c => c.id).join());
    // A different seed is a different deal.
    const c = P.State.create({ seed: 22 });
    for (let i = 0; i < 2; i++) c.seats.push({ seat: i, name: 'X', realm: null, ready: false, host: i === 0, connected: true });
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(c, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(c, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(c, { t: 'start' }, { seat: 0 });
    P.Rules.apply(c, { t: 'drawCards' }, { seat: 0 });
    assert.notEqual(hand(c, 0).map(x => x.id).join(), hand(a, 0).map(x => x.id).join());
});

test('карты: оставить карту стоит 2 дуката, без денег нельзя, чужую — нельзя', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    const inst = hand(state, 0)[0].instance;
    const mat = state.mats[0];
    mat.ducats = 1;
    const poor = P.Rules.apply(state, { t: 'keepCard', instance: inst, keep: true }, { seat: 0 });
    assert.equal(poor.ok, false);
    assert.match(poor.reason, /дуката/);

    mat.ducats = 5;
    const kept = P.Rules.apply(state, { t: 'keepCard', instance: inst, keep: true }, { seat: 0 });
    assert.equal(kept.ok, true);
    assert.equal(kept.result.log.data.paid, P.Data.CARDS.KEEP_COST);
    assert.equal(mat.ducats, 5 - P.Data.CARDS.KEEP_COST);
    assert.equal(hand(state, 0)[0].paid, true);
    // Paying twice for the same card is not a thing.
    assert.equal(P.Rules.apply(state, { t: 'keepCard', instance: inst, keep: true }, { seat: 0 }).ok, false);
    // Seat 1 cannot touch the cards of seat 0.
    assert.equal(P.Rules.apply(state, { t: 'keepCard', instance: inst, keep: true }, { seat: 1 }).ok, false);
});

test('карты: непокрытая карта обязательно сбрасывается, иначе фаза не закроется', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    const dm = state.decks.ADM.discard.length;
    for (const c of hand(state, 0).slice()) {
        assert.equal(P.Rules.apply(state, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 0 }).ok, true);
    }
    assert.equal(hand(state, 0).length, 0);
    assert.equal(state.decks.ADM.discard.length + state.decks.DIP.discard.length + state.decks.MIL.discard.length, dm + 3);
    assert.equal(P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 }).ok, true, 'без непокрытых карт фаза закрывается');
});

test('карты: цена карты — власть своей колоды плюс дукаты, ниже нуля не бывает', () => {
    const P = page();
    const card = P.Data0.cards.cards.find(c => c.id === 'ADM-01-1');
    const price = P.Budget.cardCost(card);
    assert.equal(price.power.adm, 2);
    assert.equal(price.power.dip, 0);
    assert.equal(price.ducats, 2);
    // A card never pays power: a zero or missing cost stays zero.
    assert.equal(P.Budget.cardCost({ cost: { adm: 0, dip: 0, mil: 0, cost: 0 } }).power.adm, 0);
    assert.equal(P.Budget.cardCost({ cost: { adm: 0, dip: 0, mil: 0, cost: 0 } }).ducats, 0);
});

test('карты: сыграть карту можно только в свой ход, оплатив её цену', () => {
    const P = page();
    const state = party(P);
    // The printed pool of a Realm is small (ruler + advisor), so the King of
    // Castile holds 3 of each power here: enough to pay any single card.
    state.mats[0].ducats = 20;
    state.mats[0].monarch = { adm: 3, dip: 3, mil: 3 };
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    const card = hand(state, 0)[0];
    P.Rules.apply(state, { t: 'keepCard', instance: card.instance, keep: true }, { seat: 0 });
    for (const c of hand(state, 0).filter(x => !x.paid).slice()) {
        P.Rules.apply(state, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 0 });
    }
    // Not in the Draw Phase.
    const early = P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /фаза|ход/);

    // A Realm that has drawn nothing yet has nothing unpaid, so the phase closes;
    // the printed obligation is about the cards actually drawn (rules §4.1 C).
    assert.equal(P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 }).ok, true);
    assert.equal(state.turn.phase, 'action');
    // A seat cannot play a card it does not hold — the hand is the only path.
    assert.equal(P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 1 }).ok, false);
    assert.match(P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 1 }).reason, /руке/);

    const face = P.Players.card(card.id);
    const price = P.Budget.cardCost(face);
    const ducatsBefore = state.mats[0].ducats;
    const powerBefore = { ...state.mats[0].monarch };
    const res = P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(state.mats[0].ducats, ducatsBefore - price.ducats);
    for (const kind of ['adm', 'dip', 'mil']) {
        assert.equal(state.mats[0].monarch[kind], powerBefore[kind] - price.power[kind], 'списана власть ' + kind);
    }
    assert.equal(hand(state, 0).length, 0, 'карта ушла из руки');
    if (/Display/.test(face.type)) {
        // A Display Card stays in front of the Realm with its printed Uses.
        assert.equal(state.mats[0].display.length, 1);
        assert.equal(state.mats[0].display[0].id, card.id);
        assert.equal(state.mats[0].display[0].uses, face.uses);
    } else {
        assert.equal(state.decks[face.deck].discard.at(-1), card.id, 'и легла в сброс колоды');
    }
    assert.equal(state.turn.seat, 1, 'карта стоит хода');
});

test('карты: без власти карту не сыграть — отказ, а не тихая правка казны', () => {
    const P = page();
    const state = party(P);
    state.mats[0].monarch = { adm: 3, dip: 3, mil: 3 };
    state.mats[0].ducats = 10;      // keeping a drawn card costs Ducats (§4.1 C)
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    const card = hand(state, 0)[0];
    assert.equal(P.Rules.apply(state, { t: 'keepCard', instance: card.instance, keep: true }, { seat: 0 }).ok, true);
    for (const c of hand(state, 0).filter(x => !x.paid).slice()) {
        P.Rules.apply(state, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 0 });
    }
    // The Realms must both finish the Draw Phase before the Action Phase opens,
    // so seat 1 deals and throws its cards away (nothing owed, nothing kept).
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 1 });
    for (const c of hand(state, 1).slice()) {
        P.Rules.apply(state, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 1 });
    }
    const opened = P.Rules.apply(state, { t: 'nextPhase' }, { seat: 0 });
    assert.equal(opened.ok, true, opened.reason);
    const face = P.Players.card(card.id);
    const price = P.Budget.cardCost(face);
    // Strip the mat of everything the card needs, then try.
    state.mats[0].monarch = { adm: 0, dip: 0, mil: 0 };
    state.mats[0].advisors = [];
    state.mats[0].ruler.skill = { adm: 0, dip: 0, mil: 0 };
    state.mats[0].interregnum = false;
    state.mats[0].ducats = 0;
    const res = P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.equal(state.mats[0].ducats, 0, 'казну отказ не трогает');
    assert.equal(hand(state, 0).length, 1, 'карта осталась в руке');
    assert.ok(price.power.adm + price.power.dip + price.power.mil + price.ducats > 0);
});

test('карты: вид отдаёт свою руку с лицом карты, а чужую — только числом', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 1 });
    const v = P.View.build(state, 0);
    // Two deals of three: one card of each deck per Realm.
    assert.equal(v.piles.ADM.draw, 34);
    assert.equal(v.hand.length, P.Data.CARDS.DRAW);
    for (const c of v.hand) {
        assert.ok(c.title, 'печатное название');
        assert.ok(c.price && c.price.power, 'цена');
        assert.ok(Array.isArray(c.text) && c.text.length, 'текст действия');
    }
    assert.equal(v.hands[0], P.Data.CARDS.DRAW);
    assert.equal(v.hands[1], P.Data.CARDS.DRAW);
    // The counter is a number, never the cards themselves.
    assert.equal(typeof v.piles.ADM.draw, 'number');
    assert.equal(P.View.build(state, -1).hand, null, 'наблюдатель руки не видит');
    // No card identity leaks through the public counters.
    assert.ok(!JSON.stringify(v.hands).includes('ADM-'));
});

test('карты: сброс в уборке — до лимита руки, и только там', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'cleanup';
    state.hands[0] = [];
    for (let i = 0; i < P.Data.ROUND.HAND_LIMIT + 2; i++) {
        const id = P.Data0.cards.cards[i].id;
        state.hands[0].push({ instance: id + '#t' + i, id, paid: true });
    }
    const inst=state.hands[0][0].instance;
    state.turn.phase='draw';assert.equal(P.Rules.apply(state,{t:'discardCard',instance:inst},{seat:0}).ok,false);
    state.turn.phase='cleanup';assert.equal(P.Rules.apply(state,{t:'discardCard',instance:inst},{seat:0}).ok,true);
    assert.equal(state.hands[0].length,P.Data.ROUND.HAND_LIMIT+1);
    const pending=P.Rules.apply(state,{t:'nextPhase'},{seat:0});assert.equal(pending.ok,true);
    assert.equal(state.turn.phase,'cleanup');assert.equal(state.contentEvent.question.seat,0);
    const q=state.contentEvent.question;
    assert.equal(P.Rules.apply(state,{t:'answerEvent',event:state.contentEvent.id,decision:q.token,reward:q.choices[0].id},{seat:0}).ok,true);
    assert.equal(state.hands[0].length,P.Data.ROUND.HAND_LIMIT);assert.equal(state.turn.phase,'draw');
});

test('карты: пустая колода перемешивает сброс, оставляя верхние 5 в сбросе', () => {
    const P = page();
    const state = party(P);
    // Empty the ADM deck by hand and put 8 known cards in its discard pile.
    const ids = P.Data0.cards.cards.filter(c => c.deck === 'ADM').map(c => c.id);
    state.decks.ADM = { draw: [], discard: ids.slice(0, 8) };
    P.Rules.apply(state, { t: 'drawCards' }, { seat: 0 });
    const pile = state.decks.ADM;
    assert.equal(pile.discard.length, P.Data.CARDS.RESHUFFLE_KEEP, 'верхние 5 остались сбросом');
    assert.equal(pile.draw.length, 8 - P.Data.CARDS.RESHUFFLE_KEEP - 1, 'остальное вернулось в колоду минус одна взятая');
});

test('battle action cards cannot be played as normal turns, without spending or losing them', () => {
    const P = page(), state = party(P);
    state.turn.phase = 'action'; state.turn.seat = 0;
    state.mats[0].monarch.mil = 10; state.mats[0].ducats = 20;
    const faces = P.Data0.cards.cards.filter(c => c.type === 'Battle Action');
    assert.ok(faces.length > 0);
    for (const face of faces) {
        const card = { id: face.id, instance: 'battle-' + face.id, paid: true };
        state.hands[0] = [card];
        assert.equal(P.Rules.canPlayCard(state, 0, card), false, face.id);
        assert.equal(P.View.build(state, 0).hand[0].canPlay, false, face.id);
        const before = JSON.stringify(state);
        const res = P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 0 });
        assert.equal(res.ok, false, face.id); assert.match(res.reason, /окне боя/);
        assert.equal(JSON.stringify(state), before, face.id);
    }
});
