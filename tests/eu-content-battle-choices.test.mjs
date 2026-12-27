// Cards that trigger Battles must stop for their owners' printed decisions.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';
function units(P, seat, where, list) {
    const m = P.s.mats[seat]; m.armies = [{ where, units: list }]; m.units = list.map(u => ({ ...u, where })); m.manpowerExhausted = 0;
}
function battle(P, where = 'SEINE', from = null) {
    P.s.wars = [{ attacker: P.s.mats[0].id, defender: P.s.mats[1].id }];
    return P.get('startBattle')(P.s, where, 0, from);
}
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function pickLoss(P, predicate) {
    const q = P.s.contentEvent.question;
    const row = q.choices.find(c => predicate(JSON.parse(c.id)));
    assert.ok(row, 'must offer the printed casualty choice'); success(answer(P, row.id));
}

test('Land Battle: owner chooses type inside Mercenary → Regular → Allied rotation; decisions are private and replayable', () => {
    const P = contentTable(['france', 'england']);
    units(P, 0, 'SEINE', [{ type: 'infantry', count: 8 }]);
    units(P, 1, 'SEINE', [true, false, 'allied'].flatMap(kind => ['infantry', 'cavalry'].map(type => ({ type, count: 2,
        ...(kind === 'allied' ? { allied: true } : { mercenary: kind }) }))));
    const b = battle(P); P.env.get("rollDie = () => 'infantry'");
    success(P.run({ t: 'fight' })); const q = P.s.contentEvent.question;
    assert.equal(q.seat, 1); assert.ok(q.choices.every(c => JSON.parse(c.id)[1]));
    const decision = P.View.build(P.s, 1).eventResolution.decision;
    assert.equal(decision.kind, 'battleCasualties'); assert.ok(decision.remaining > 0);
    const html = P.get('EUContentUI').event(P.View.build(P.s, 1));
    assert.match(html, /battle-loss-choice/); assert.match(html, /Кавалерия/); assert.match(html, /порядок потерь/);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    reject(P, { t: 'fight' });
    const id = q.choices.find(c => JSON.parse(c.id)[0] === 'cavalry').id;
    const cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: id }, Q = reload(P), rng = P.s.rng;
    reject(P, cmd, 0); success(P.run(cmd, 1)); success(Q.run(cmd, 1));
    for (const R of [P, Q]) {
        assert.ok(R.s.contentEvent.question.choices.every(c => !JSON.parse(c.id)[1] && !JSON.parse(c.id)[2]));
        pickLoss(R, r => r[0] === 'cavalry');
        assert.ok(R.s.contentEvent.question.choices.every(c => JSON.parse(c.id)[2]));
        pickLoss(R, r => r[0] === 'cavalry');
    }
    for(const R of [P,Q])finishChoices(R,q=>q.choices.some(c=>c.id==='continue')?'continue':null);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.s.rng, rng);
    assert.equal(P.s.contentEvent, null); assert.equal(b.open, true); assert.equal(b.round, 2);
    assert.equal(P.s.mats[1].manpowerExhausted, 1);
    assert.ok(P.s.mats[1].units.filter(u => u.type === 'infantry').every(u => u.count === 2));
    assert.ok(P.s.mats[1].units.filter(u => u.type === 'cavalry').every(u => u.count === 1));
    reject(P, cmd, 1);
});

test('Bot Naval: human chooses Ship types, must alternate them, and can sink a damaged Heavy instead of damaging a fresh one', () => {
    const P = contentTable(['venice', 'france']), bot = P.s.mats[0]; bot.bot = true; bot.botPower = 5; bot.botSpent = 0; bot.ideas = ['DIP-IDEA-01']; bot.towns = [];
    units(P, 0, 'ADRIATIC SEA', [{ type: 'lightShip', count: 1 }]);
    for (const where of P.get('EUGeography').seaNeighbours('ADRIATIC SEA').slice(0, 2)) {
        bot.armies.push({ where, units: [{ type: 'lightShip', count: 1 }] }); bot.units.push({ where, type: 'lightShip', count: 1 });
    }
    units(P, 1, 'ADRIATIC SEA', [{ type: 'heavyShip', count: 2 }, { type: 'lightShip', count: 1 }, { type: 'galley', count: 1 }]);
    const b = battle(P, 'ADRIATIC SEA'); P.env.get("rollDie = () => 'artillery'"); success(P.run({ t: 'fight' }));
    assert.equal(b.dice.atkHits, 4);
    pickLoss(P, r => r[0] === 'heavyShip' && r[3] === 'healthy');
    assert.ok(P.s.contentEvent.question.choices.every(c => JSON.parse(c.id)[0] !== 'heavyShip'));
    pickLoss(P, r => r[0] === 'lightShip'); // The only Galley is then removed automatically.
    assert.ok(P.s.contentEvent.question.choices.every(c => JSON.parse(c.id)[0] === 'heavyShip'));
    pickLoss(P, r => r[3] === 'damaged');
    assert.equal(P.s.contentEvent, null); assert.equal(b.open, false); assert.equal(b.winner, 1);
    assert.equal(P.s.mats[1].units.length, 1); assert.equal(P.s.mats[1].units[0].type, 'heavyShip'); assert.equal(P.s.mats[1].units[0].count, 1);
    assert.equal(P.s.mats[1].armies[0].units[0].hurt || 0, 0);
});

for (const winner of [0, 1]) test('Naval Capture: the defeated owner chooses the captured type, including a defending winner (' + winner + ')', () => {
    const P = contentTable(['venice', 'france']), loser = 1 - winner;
    units(P, winner, 'ADRIATIC SEA', [{ type: 'heavyShip', count: 2 }]);
    units(P, loser, 'ADRIATIC SEA', [{ type: 'lightShip', count: 1 }, { type: 'galley', count: 1 }]);
    const b = battle(P, 'ADRIATIC SEA');
    P.env.get("let captureRoll = 0; rollDie = () => captureRoll++ === " + (winner === 0 ? 0 : 3) + " ? 'infantry-double' : 'blank'");
    success(P.run({ t: 'fight' })); pickLoss(P, r => r[0] === 'lightShip');
    const q = P.s.contentEvent.question; assert.equal(q.seat, loser); assert.equal(q.task.step.op, 'battleCapture');
    assert.equal(P.View.build(P.s, winner).eventResolution.decision, undefined);
    success(answer(P, 'galley'));
    assert.equal(b.winner, winner); assert.equal(b.captured, 1); assert.ok(P.s.mats[winner].units.some(u => u.type === 'galley' && u.count === 1));
    assert.equal(P.s.mats[loser].units.length, 0);
});

test('309-2B → Battle → Ruler death: private free Reaction after Pass, saved Event parent, no duplicate Event or dice', () => {
    const P = contentTable(['sweden', 'france']), m = P.s.mats[1];
    units(P, 0, 'SVEALAND', [{ type: 'infantry', count: 9 }]); units(P, 1, 'GÖTALAND & SKÅNE', [{ type: 'infantry', count: 3 }]);
    for (const player of Object.values(P.s.mats)) player.alliances = [];
    m.ruler = { fromCard: 'ADM-08-1', name: 'Ruler', mortality: 'квадрат', illHealth: 1 };
    m.general = { ...m.ruler, ruler: true, where: 'GÖTALAND & SKÅNE' }; m.hasPassed = true;
    P.s.hands[1] = [{ id: 'ADM-02-3', instance: 'battle-ruler', paid: true }];
    P.s.turn.age = 3; P.s.wars = [{ attacker: 'sweden', defender: 'france' }];
    beginEvent(P, '309-2', 'B'); success(answer(P, 'yes'));
    success(answer(P, 'perform', null, { t: 'move', from: 'SVEALAND', to: 'GÖTALAND & SKÅNE' }));
    assert.ok(P.s.contentEvent.waitingBattle);
    P.env.get("rollDie = () => 'infantry-double'"); success(P.run({ t: 'fight' }));
    assert.equal(P.s.contentEvent.source, 'battle'); assert.equal(P.s.contentEvent.parent.id, '309-2');
    assert.equal(P.s.contentEvent.question.seat, 1); assert.equal(m.ruler, null); assert.equal(P.s.turn.seat, 0);
    const Q = reload(P), dice = plain(P.s.battles[0].dice), mil = m.monarch.mil;
    for (const R of [P, Q]) { success(answer(R, 'yes')); finishChoices(R, q => q.choices.some(c => c.id === 'h:battle-ruler') ? 'h:battle-ruler' : null); }
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.deepEqual(plain(P.s.battles[0].dice), dice);
    assert.equal(P.s.battles[0].open, false); assert.equal(m.ruler.fromCard, 'ADM-02-3'); assert.equal(m.monarch.mil, mil); assert.equal(m.hasPassed, true);
    assert.equal(P.s.decks.ADM.discard.filter(id => id === 'ADM-08-1').length, 1);
    assert.equal(P.s.mats[0].eventsTaken, 1); assert.equal(P.s.mats[0].ruler.event, '309-2'); assert.equal(P.s.eventDeck.discard.includes('309-2'), false);
});

test('a Leader commanding another Army supplies no dice and suffers no wound in this Battle', () => {
    const P = contentTable(['france', 'england']); for (const seat of [0, 1]) units(P, seat, 'SEINE', [{ type: 'infantry', count: 9 }]);
    P.s.mats[1].general = { name: 'Elsewhere', where: 'NORTHUMBRIA', dice: '3 cavalry', illHealth: 1 };
    const b = battle(P); P.env.get("rollDie = () => 'infantry-double'"); success(P.run({ t: 'fight' }));
    assert.equal(b.dice.defender.rolls.length, 3); assert.equal(P.s.mats[1].general.illHealth, 1);
});

test('Land Retreat refuses teleporting, the wrong attack origin, and destinations that would trigger another Battle', () => {
    const P = contentTable(['france', 'england']);
    for (const seat of [0, 1]) units(P, seat, 'SEINE', [{ type: 'infantry', count: 8 }]);
    const b = battle(P, 'SEINE', 'LOIRE');
    reject(P, { t: 'retreat', where: 'SEINE', to: 'NEW ENGLAND' }); reject(P, { t: 'retreat', where: 'SEINE', to: 'PICARDY' });
    P.s.mats[1].armies.push({ where: 'LOIRE', units: [{ type: 'infantry', count: 1 }] });
    reject(P, { t: 'retreat', where: 'SEINE', to: 'LOIRE' }); P.s.mats[1].armies.pop();
    P.env.get("rollDie = () => 'blank'"); success(P.run({t:'fight'}));
    assert.ok(P.s.contentEvent.question.choices.some(c=>c.id==='LOIRE'));
    success(answer(P,'LOIRE')); finishChoices(P);
    assert.equal(b.open, false); assert.equal(P.s.mats[0].armies[0].where, 'LOIRE'); assert.equal(P.s.mats[0].armies[0].units[0].count, 7);
});

test('Naval Retreat loses one whole Heavy Ship, not merely one hit point', () => {
    const P = contentTable(['venice', 'france']);
    for (const seat of [0, 1]) units(P, seat, 'WESTERN MEDITERRANEAN', [{ type: 'heavyShip', count: 2 }]);
    const b = battle(P, 'WESTERN MEDITERRANEAN');
    reject(P,{t:'retreat',where:b.where,to:'GULF OF LION'});
    P.env.get("rollDie = () => 'blank'");success(P.run({t:'fight'}));
    while(P.s.contentEvent.source==='battle')success(answer(P,P.s.contentEvent.question.choices[0].id));
    success(answer(P,'GULF OF LION'));finishChoices(P);
    assert.equal(P.s.mats[0].units[0].count, 1); assert.equal(P.s.mats[0].units[0].where, 'GULF OF LION'); assert.equal(b.winner, 1);
});

test('winning Power is once per Turn, not once per entire game; the server exposes only legal retreat destinations', () => {
    const P = contentTable(['france', 'england']); P.env.get("rollDie = () => 'infantry'");
    for (let turn = 0; turn < 2; turn++) {
        P.s.turn.seat = 0;
        units(P, 0, 'SEINE', [{ type: 'infantry', count: 8 }]); units(P, 1, 'SEINE', [{ type: 'infantry', count: 1 }]);
        const b = battle(P, 'SEINE', 'LOIRE'), before = P.s.mats[0].monarch.mil;
        assert.deepEqual(plain(P.View.build(P.s, 0).battles.at(-1).retreatOptions), [], 'no retreat before the first roll');
        assert.equal(P.View.build(P.s, -1).battles.at(-1).retreatOptions.length, 0);
        success(P.run({ t: 'fight' }));
        assert.equal(b.winner, 0); assert.equal(P.s.mats[0].monarch.mil, before + 1);
    }
});
