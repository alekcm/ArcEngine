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
function chooseAll(P, state, decks = ['ADM','DIP','MIL']) {
    while (state.turn.cardDraw && ['choose','bonus'].includes(state.turn.cardDraw.stage)) {
        const flow = state.turn.cardDraw, seat = flow.order[flow.index];
        const cmd = flow.stage === 'bonus' ? {t:'drawCards',skipBonus:true} : {t:'drawCards',deck:decks[(3-flow.remaining)%decks.length]};
        const r = P.Rules.apply(state,cmd,{seat}); assert.equal(r.ok,true,r.reason);
    }
}
function settleAll(P, state, keep = () => false) {
    for (const seat of state.turn.cardDraw.order.slice()) for (const [i,c] of hand(state,seat).slice().entries()) {
        const r=P.Rules.apply(state,{t:'keepCard',instance:c.instance,keep:keep(seat,c,i)},{seat}); assert.equal(r.ok,true,r.reason);
    }
}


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

test('карты: стартовые карты и три карты из выбранных колод одновременно', () => {
    const P = page(), state = party(P), first = state.turn.cardDraw.order[0], other = state.turn.cardDraw.order[1];
    assert.equal(hand(state,first).length,3);
    assert.equal(hand(state,first).map(c=>c.id.slice(0,3)).sort().join(','),'ADM,DIP,MIL');
    assert.equal(P.Rules.apply(state,{t:'drawCards',deck:'ADM'},{seat:other}).ok,true);
    chooseAll(P,state,['ADM','ADM','MIL']);
    assert.equal(hand(state,first).length,6); assert.equal(hand(state,other).length,6);
    assert.equal(P.Rules.apply(state,{t:'drawCards',deck:'ADM'},{seat:first}).ok,false);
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

test('карты: в обычном раунде оставить карту стоит 2 дуката, чужую — нельзя', () => {
    const P=page(), state=party(P); chooseAll(P,state); settleAll(P,state);
    state.turn.phase='draw'; P.env.get('beginCardDraw')(state,false); chooseAll(P,state);
    const inst=hand(state,0)[0].instance, mat=state.mats[0]; mat.ducats=1;
    const poor=P.Rules.apply(state,{t:'keepCard',instance:inst,keep:true},{seat:0});
    assert.equal(poor.ok,false); assert.match(poor.reason,/дуката/);
    mat.ducats=5; const kept=P.Rules.apply(state,{t:'keepCard',instance:inst,keep:true},{seat:0});
    assert.equal(kept.ok,true); assert.equal(kept.result.log.data.paid,2); assert.equal(mat.ducats,3);
    assert.equal(P.Rules.apply(state,{t:'keepCard',instance:inst,keep:true},{seat:0}).ok,false);
    assert.equal(P.Rules.apply(state,{t:'keepCard',instance:inst,keep:true},{seat:1}).ok,false);
});

test('карты: пока остались неоплаченные карты, фаза не закрывается', () => {
    const P=page(), state=party(P); chooseAll(P,state);
    for (const c of hand(state,0).slice()) assert.equal(P.Rules.apply(state,{t:'keepCard',instance:c.instance,keep:false},{seat:0}).ok,true);
    assert.equal(state.turn.phase,'draw');
    assert.equal(P.Rules.apply(state,{t:'nextPhase'},{seat:0}).ok,false);
    for (const c of hand(state,1).slice()) assert.equal(P.Rules.apply(state,{t:'keepCard',instance:c.instance,keep:false},{seat:1}).ok,true);
    assert.equal(state.turn.phase,'action');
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
    chooseAll(P, state);
    // A card whose whole Action is its own printed sentence (or a Reaction a
    // Battle window plays) refuses without its decision — the price rule is
    // shown on a Display Card, which is a complete Action when it is laid down.
    const plain = c => /Display/.test(P.Players.card(c.id).type);
    const card = hand(state, 0).find(plain) || hand(state, 0)[0];
    P.Rules.apply(state, { t: 'keepCard', instance: card.instance, keep: true }, { seat: 0 });
    for (const c of hand(state, 0).filter(x => !x.paid).slice()) {
        P.Rules.apply(state, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 0 });
    }
    // Not in the Draw Phase.
    const early = P.Rules.apply(state, { t: 'playCard', instance: card.instance }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /фаза|ход/);

    for (const c of hand(state, 1).slice()) P.Rules.apply(state, { t:'keepCard', instance:c.instance, keep:false }, {seat:1});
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
    chooseAll(P, state);
    const card = hand(state, 0)[0];
    assert.equal(P.Rules.apply(state, { t: 'keepCard', instance: card.instance, keep: true }, { seat: 0 }).ok, true);
    for (const c of hand(state, 0).filter(x => !x.paid).slice()) {
        P.Rules.apply(state, { t: 'keepCard', instance: c.instance, keep: false }, { seat: 0 });
    }
    for (const c of hand(state, 1).slice()) P.Rules.apply(state, { t:'keepCard', instance:c.instance, keep:false }, {seat:1});
    assert.equal(state.turn.phase, 'action');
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
    const P=page(), state=party(P); chooseAll(P,state);
    const v=P.View.build(state,0), other=P.View.build(state,1);
    assert.equal(v.hand.length,6); assert.equal(v.hands[0],6); assert.equal(v.hands[1],6);
    for (const c of v.hand) { assert.ok(c.title); assert.ok(c.price && c.price.power); assert.ok(c.text.length); }
    assert.equal(P.View.build(state,-1).hand,null);
    assert.ok(!JSON.stringify(v.hands).includes('ADM-'));
    for (const e of v.log.filter(e=>e.kind==='draw' && e.seat===1)) assert.equal(e.data.cards,undefined);
    for (const e of other.log.filter(e=>e.kind==='draw' && e.seat===0)) assert.equal(e.data.cards,undefined);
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
    P.Rules.apply(state, { t: 'drawCards', deck: 'ADM' }, { seat: state.turn.cardDraw.order[0] });
    const pile = state.decks.ADM;
    assert.equal(pile.discard.length, P.Data.CARDS.RESHUFFLE_KEEP, 'верхние 5 остались сбросом');
    assert.equal(pile.draw.length, 8 - P.Data.CARDS.RESHUFFLE_KEEP - 1, 'остальное вернулось в колоду минус одна взятая');
});

test('battle action cards cannot be played as normal turns, without spending or losing them', () => {
    const P = page(), state = party(P);
    state.turn.phase = 'action'; state.turn.seat = 0;
    state.mats[0].monarch.mil = 10; state.mats[0].ducats = 20;
    const faces = P.Data0.cards.cards.filter(c => c.type === 'Battle Action' && c.group !== 'MIL-10');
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

test('Superior Tactics can recruit outside battle using up to three exhausted manpower, paying only the card cost', () => {
    const P = page(), state = party(P), mat = state.mats[0];
    state.turn.phase = 'action'; state.turn.seat = 0; state.turn.final = false;
    mat.monarch.mil = 5; mat.ducats = 20; mat.manpowerAvailable = 0; mat.alliedManpower = 0; mat.manpowerExhausted = 3;
    state.hands[0] = [{id:'MIL-10-1', instance:'tactics', paid:true}];
    const area = mat.towns[0].area; state.mcOverride = {[area]: 5};
    assert.equal(P.View.build(state,0).hand[0].canPlay, true);
    const command = { t:'playCard', instance:'tactics', reward:'recruit', action:{t:'recruit', exhausted:3, lines:[{where:area, type:'infantry', count:3}]} };
    const before = JSON.stringify(state);
    const invalid = P.Rules.apply(state, {...command, action:{...command.action, exhausted:4}}, {seat:0});
    assert.equal(invalid.ok,false); assert.equal(JSON.stringify(state),before);
    const result = P.Rules.apply(state,command,{seat:0});
    assert.equal(result.ok,true,result.reason); assert.equal(mat.monarch.mil,4); assert.equal(mat.ducats,14);
    assert.equal(mat.manpowerExhausted,0); assert.equal(mat.manpowerAvailable,0);
    assert.equal(state.hands[0].length,0); assert.ok(state.decks.MIL.discard.includes('MIL-10-1'));
    assert.equal(state.log.at(-1).data.card,'MIL-10-1');
});

test('MIL-09 Siege Assault: only the card price stays paid — the §9.8 action cost comes back', () => {
    const P = page(), state = party(P), mat = state.mats[0];
    state.turn.phase = 'action'; state.turn.seat = 0; state.turn.final = false;
    state.wars.push({ id: 'w', attacker: 'castile', defender: 'france' });
    state.mats[1].armies = state.mats[1].armies.filter(a => a.where !== 'AQUITAINE');
    mat.armies = [{ id: 'a1', where: 'AQUITAINE', units: [{ type: 'infantry', count: 3 }] }];
    mat.monarch = { adm: 5, dip: 5, mil: 9 };
    state.hands[0] = [{ id: 'MIL-09-1', instance: 'm9', paid: true }];
    const face = P.Players.card('MIL-09-1');
    const variant = P.Rules.cardDecisions(state, 0, face).variants.find(v => v.id.includes('AQUITAINE'));
    assert.ok(variant, 'вариант штурма AQUITAINE есть');
    const result = P.Rules.apply(state, { t: 'playCard', instance: 'm9', reward: variant.id }, { seat: 0 });
    assert.equal(result.ok, true, result.reason);
    // −1 for the card, −3 for three Infantry, +3 back: «at no extra Military Power cost».
    assert.equal(mat.monarch.mil, 8, 'net −1: карта, не осада');
    assert.equal(state.hands[0].length, 0, 'карта ушла из руки');
    assert.ok(state.decks.MIL.discard.includes('MIL-09-1'), 'и легла в сброс колоды');
    const log = state.log.at(-1);
    assert.equal(log.data.card, 'MIL-09-1');
    assert.equal(log.data.provinces.length, 3, 'взяты все три вражеские провинции области');
    assert.equal(log.data.tax, 3);
});
