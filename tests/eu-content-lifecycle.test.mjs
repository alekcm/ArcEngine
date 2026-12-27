// Content depends on the lifetime of physical cards/units, not just counters.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';

function units(P, seat, armies) {
    const m = P.s.mats[seat]; m.armies = armies;
    m.units = armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
}
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function tick(P) {
    const q = P.s.contentEvent.question, v = P.R.pendingEventView(P.s, q.seat).decision.variants;
    const variant = v.find(v => v.id === 'no') || v[0];
    const targets = Object.fromEntries(variant.choices.map(c => [c.key, c.repeated
        ? c.options.flatMap(id => Array(q.choices.find(r => r.id === id)?.limit ?? c.count).fill(id)).slice(0, c.count)
        : c.options.slice(0, c.count)]));
    success(answer(P, variant.id, targets));
}

test('CtA → Recruit → casualties → terminated Alliance: black Allied cubes never become Regular Manpower', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0], B = P.get('EUBudget');
    units(P, 0, []); m.manpowerAvailable = 0; m.manpowerExhausted = 0; m.ducats = 100; m.monarch.mil = 5;
    m.alliances = ['portugal']; m.influence = [{ area: 'PORTUGAL', value: 3 }];
    P.s.wars = [{ id: 'cta', attacker: 'england', defender: 'castile' }];
    P.s.pendingWar = { war: 'cta', of: 'england', defender: 'castile' };
    success(P.run({ t: 'callToArms', realm: 'portugal' }));
    assert.equal(m.alliedManpower, 3); assert.equal(m.manpowerAvailable, 3);
    assert.equal(B.reserve(m).regularAvailable, 0); assert.equal(B.reserve(m).deficit, B.manpower(m).units);
    success(P.run({ t: 'recruit', lines: [{ where: 'EAST ANGLIA', type: 'infantry', count: 2, allied: true }] }));
    assert.equal(m.alliedManpower, 1); assert.equal(m.manpowerAvailable, 1); assert.equal(B.reserve(m).deployed, 0);
    assert.equal(m.units[0].allied, true);
    assert.equal(P.get('applyCasualties')(P.s, m, 'EAST ANGLIA', 1).exhausted, 0);
    assert.equal(m.manpowerExhausted, 0);
    P.get('scriptEndAlliance')(P.s, m, 'portugal');
    assert.equal(m.manpowerAvailable, 0); assert.equal(m.alliedManpower, 0); assert.equal(m.units.length, 0);
    assert.equal(m.activeAllies.includes('portugal'), false);
});

test('314-1: the private casualty picker distinguishes identical Regular, Mercenary and Allied Unit types', () => {
    const P = contentTable(['venice', 'france']), m = P.s.mats[1]; P.s.turn.age = 3;
    units(P, 0, []); m.manpowerExhausted = 0;
    units(P, 1, [{ where: 'VENETIA', units: [
        { type: 'infantry', count: 2 }, { type: 'infantry', count: 2, mercenary: true }, { type: 'infantry', count: 2, allied: true },
    ] }]);
    beginEvent(P, '314-1', 'A'); success(answer(P, 'resolve', { pick: ['VENETIA'] }));
    const q = P.s.contentEvent.question;
    assert.equal(q.seat, 1); assert.equal(q.task.step.op, 'casualties');
    assert.equal(new Set(q.choices.map(c => c.id)).size, 3);
    const allied = q.choices.find(c => JSON.parse(c.id)[4]).id;
    const merc = q.choices.find(c => JSON.parse(c.id)[3]).id;
    const saved = reload(P), cmd = { t: 'answerEvent', event: '314-1', decision: q.token, reward: 'resolve', targets: { pick: [allied, allied, merc] } };
    reject(P, cmd, 0); success(P.run(cmd, 1)); success(saved.run(cmd, 1)); finishChoices(P); finishChoices(saved);
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.s));
    assert.equal(m.units.find(u => !u.allied && !u.mercenary).count, 2);
    assert.equal(m.units.some(u => u.allied), false); assert.equal(m.manpowerExhausted, 0);
});

test('typed movement and disbanding preserve Allied identity and the selected Area of the flat unit ledger', () => {
    const P = contentTable(['france', 'austria', 'castile']), m = P.s.mats[0]; m.monarch.mil = 5;
    units(P, 0, [{ where: 'SEINE', units: [{ type: 'infantry', count: 2, allied: true }, { type: 'infantry', count: 2 }] },
        { where: 'LOIRE', units: [{ type: 'infantry', count: 3 }] }]);
    success(P.run({ t: 'move', from: 'SEINE', to: 'LOIRE', type: 'infantry', count: 1 }));
    assert.equal(m.units.find(u => u.where === 'LOIRE' && u.allied).count, 1);
    assert.equal(m.units.find(u => u.where === 'SEINE' && u.allied).count, 1);
    const available = m.manpowerAvailable;
    success(P.run({ t: 'disband', where: 'LOIRE', type: 'infantry', count: 1, mercenary: false, allied: true }));
    assert.equal(m.manpowerAvailable, available); assert.equal(m.units.some(u => u.where === 'LOIRE' && u.allied), false);
    success(P.run({ t: 'disband', where: 'LOIRE', type: 'infantry', count: 1, mercenary: false }));
    assert.equal(m.units.find(u => u.where === 'LOIRE').count, 2); assert.equal(m.units.find(u => u.where === 'SEINE' && !u.allied).count, 2);
});

test('Character Mortality: actual discard routing, one Ruler-in-command life, and Bot exemption', () => {
    const P = contentTable(['france', 'england']), m = P.s.mats[0], bot = P.s.mats[1];
    P.s.eventDeck = { age: 1, draw: [], discard: [] };
    m.ruler = { name: 'Louis XI', event: '104-1', mortality: 'квадрат', illHealth: 0 };
    m.general = { ...m.ruler, ruler: true, where: 'SEINE' };
    m.admiral = { name: 'Robert', id: 'ADM-08-1', mortality: 'квадрат', illHealth: 1 };
    m.advisors = [{ name: 'Johannes', id: 'ADM-01-2', mortality: 'квадрат', illHealth: 1 }];
    bot.bot = true; bot.ruler = { name: 'Bot', mortality: 'квадрат', illHealth: 1 };
    const apply = P.get('applyMortality'), card = P.get('eventById')('11A-1');
    const first = apply(P.s, card);
    assert.equal(m.ruler.illHealth, 1); assert.equal(m.general.illHealth, 1, 'the portrait is wounded once, not once per role');
    assert.equal(m.admiral, null); assert.equal(m.advisors.length, 0); assert.equal(bot.ruler.illHealth, 1);
    assert.equal(first.died.length, 2);
    for (const id of ['ADM-08-1', 'ADM-01-2']) assert.equal(P.s.decks.ADM.discard.filter(c => c === id).length, 1);
    apply(P.s, card);
    assert.equal(m.ruler, null); assert.equal(m.general, null); assert.equal(m.interregnum, true);
    assert.deepEqual(plain(P.s.eventDeck.discard), ['104-1']);
    apply(P.s, card); assert.deepEqual(plain(P.s.eventDeck.discard), ['104-1']);
});

for (const choice of ['yes', 'no']) test('11A-1: a passed opponent privately accepts/declines the immediate free Ruler Reaction (' + choice + ')', () => {
    const P = contentTable(['france', 'england', 'castile']), m = P.s.mats[1];
    m.ruler = { name: 'Robert', fromCard: 'ADM-08-1', mortality: 'квадрат', illHealth: 1 };
    m.hasPassed = true; P.s.hands[1] = [{ id: 'ADM-02-3', instance: 'ruler-reaction', paid: true }];
    const mil = m.monarch.mil;
    beginEvent(P, '11A-1', 'B');
    for (let i = 0; i < 40 && !P.s.contentEvent?.question?.task.step.label?.startsWith('Правитель'); i++) tick(P);
    const q = P.s.contentEvent.question;
    assert.equal(q.seat, 1); assert.ok(q.task.step.label.startsWith('Правитель'));
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    const cmd = { t: 'answerEvent', event: '11A-1', decision: q.token, reward: choice }, Q = reload(P);
    reject(P, cmd, 0); success(P.run(cmd, 1)); success(Q.run(cmd, 1));
    finishChoices(P); finishChoices(Q); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(m.monarch.mil, mil); assert.equal(m.hasPassed, true); assert.equal(m.interregnum, choice === 'no');
    if (choice === 'yes') { assert.equal(m.ruler.fromCard, 'ADM-02-3'); assert.equal(m.ruler.mortality, 'треугольник'); assert.equal(m.ruler.illHealth, 0); }
    assert.equal(P.s.decks.ADM.discard.filter(id => id === 'ADM-08-1').length, 1);
    assert.equal(P.s.mats[0].eventsTaken, 1); reject(P, cmd, 1);
});

test('104-1 → 104-2: a historical portrait is in play OR discarded, never both; printed initial Ill Health is retained', () => {
    const P = contentTable(['france', 'england']);
    beginEvent(P, '104-1', 'A'); finishChoices(P);
    assert.equal(P.s.mats[0].ruler.event, '104-1'); assert.equal(P.s.eventDeck.discard.includes('104-1'), false);
    P.s.mats[0].eventsTaken = 0;
    beginEvent(P, '104-2', 'B'); finishChoices(P);
    assert.equal(P.s.eventDeck.discard.filter(id => id === '104-1').length, 1);
    assert.equal(P.s.eventDeck.discard.includes('104-2'), false);
    const V = contentTable(['venice', 'france']); beginEvent(V, '114-1', 'B'); finishChoices(V);
    assert.equal(V.s.mats[0].ruler.illHealth, 1); assert.equal(V.s.eventDeck.discard.includes('114-1'), false);
});

test('a Leader without a General price may rule for free, while an Admiral goes to the Fleet role, not the General slot', () => {
    const P = contentTable(), m = P.s.mats[0]; m.ruler = null; m.interregnum = true;
    P.s.hands[0] = [{ id: 'ADM-02-3', instance: 'ruler', paid: true }, { id: 'ADM-08-1', instance: 'admiral', paid: true }];
    const mil = m.monarch.mil;
    success(P.run({ t: 'appoint', instance: 'ruler', as: 'ruler' }));
    assert.equal(m.monarch.mil, mil); assert.equal(m.ruler.mortality, 'треугольник');
    reject(P, { t: 'appoint', instance: 'admiral', as: 'other' });
    success(P.run({ t: 'appoint', instance: 'admiral', as: 'admiral', where: 'NORTH SEA' }));
    assert.equal(m.admiral.id, 'ADM-08-1'); assert.equal(m.general, null);
});

function navalFixture({ humanFirst = false, bothBots = false, ports = 0, neighbours = 0 } = {}) {
    const P = contentTable(['venice', 'france']);
    for (const m of Object.values(P.s.mats)) { m.towns = []; m.ideas = []; m.botPower = 7; m.botSpent = 0; m.admiral = null; }
    P.s.mats[humanFirst ? 1 : 0].bot = true;
    if (bothBots) P.s.mats[1].bot = true;
    const botSeat = humanFirst ? 1 : 0, humanSeat = 1 - botSeat;
    const portRows = Object.values(P.get('EUGeography').snapshot(P.s).ports).filter(p => p.seas.includes('ADRIATIC SEA')).slice(0, ports);
    P.s.mats[botSeat].towns = portRows.map(p => ({ name: p.province, area: p.area, size: 'small' }));
    units(P, botSeat, [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 1 }] },
        ...P.get('EUGeography').seaNeighbours('ADRIATIC SEA').slice(0, neighbours).map(where => ({ where, units: [{ type: 'lightShip', count: 1 }] }))]);
    units(P, humanSeat, [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: bothBots ? 1 : 6 }] }]);
    P.s.wars = [{ attacker: 'venice', defender: 'france' }];
    const battle = P.get('startBattle')(P.s, 'ADRIATIC SEA', 0, null);
    return { ...P, battle, bot: P.s.mats[botSeat], human: P.s.mats[humanSeat], botSeat, humanSeat };
}

test('Bot Naval Battle: DIP Ideas + adjacent Ships + every two Ports, no human roll and no one-hit cap for the navy token', () => {
    const P = navalFixture({ ports: 4, neighbours: 2 }); P.bot.ideas = ['DIP-IDEA-01'];
    units(P, P.humanSeat, [{ where: 'ADRIATIC SEA', units: [
        { type: 'lightShip', count: 3 }, { type: 'heavyShip', count: 2 }, { type: 'galley', count: 3 },
    ] }]);
    P.env.get("rollDie = () => 'artillery'");
    success(P.run({ t: 'fight' }));
    assert.equal(P.battle.dice.attacker.rolls.length, 4); assert.equal(P.battle.dice.defender.rolls.length, 0);
    assert.equal(P.battle.dice.atkHits, 6); assert.equal(P.battle.dice.attacker.automatic, 2);
    assert.equal(P.s.contentEvent.question.seat, P.humanSeat); finishChoices(P);
    assert.equal(P.battle.open, false); assert.equal(P.battle.winner, 1);
    assert.equal(P.human.units.find(u => u.type === 'lightShip').count, 1);
    assert.equal(P.human.units.find(u => u.type === 'galley').count, 1);
    assert.equal(P.human.armies[0].units.find(u => u.type === 'heavyShip').hurt, 2);
    assert.equal(P.bot.botPower, 7);
});

test('Bot Naval Battle: an Admiral OR a Battle Action reduces dice once and a surviving active human captures one Light Ship', () => {
    const P = navalFixture({ humanFirst: true });
    P.human.admiral = { id: 'ADM-08-1', where: 'ADRIATIC SEA', illHealth: 0 };
    P.battle.displayDice = { 0: ['infantry', 'artillery', 'artillery', 'cavalry'] };
    const mil = P.human.monarch.mil;
    success(P.run({ t: 'fight' }));
    assert.equal(P.battle.dice.attacker.rolls.length, 0); assert.equal(P.battle.dice.defender.rolls.length, 0);
    assert.equal(P.battle.captured, 1); assert.equal(P.human.units[0].count, 7);
    assert.equal(P.human.monarch.mil, mil + 1); assert.equal(P.battle.winner, 0);
});

test('Bot Naval Battle: destroyed human Fleet leaves the Bot Ship in play and pays only the active Bot one Power', () => {
    const P = navalFixture({ ports: 4 }); units(P, 1, [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 1 }] }]);
    P.env.get("rollDie = () => 'artillery'"); success(P.run({ t: 'fight' }));
    assert.equal(P.battle.winner, 0); assert.equal(P.bot.botPower, 8); assert.equal(P.bot.units[0].count, 1);
    assert.equal(P.human.units.length, 0); reject(P, { t: 'fight' });
});

test('Bot vs Bot Naval Battle: ties keep both Ships, the reroll is a replayable command, and the loser loses only its zone token', () => {
    const P = navalFixture({ bothBots: true }); P.env.get("rollDie = () => 'blank'");
    success(P.run({ t: 'fight' })); assert.equal(P.battle.open, true); assert.equal(P.bot.botPower, 7);
    P.s.rng = 2;
    const Q = reload(P); P.env.get("rollDie = state => state.rng++ % 2 ? 'blank' : 'artillery'");
    success(P.run({ t: 'fight' })); success(Q.run({ t: 'fight' }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.equal(P.battle.winner, 0); assert.equal(P.battle.open, false);
});

for (const nprShips of [2, 3]) test('Bot vs NPR navy: ' + nprShips + ' hits compared with 2 + one adjacent Port, not a standard fleet roll', () => {
    const P = navalFixture({ ports: 1 }); const b = P.battle;
    b.defender = -1; b.npr = 'naples'; b.nprUnits = nprShips; b.nprHits = 0;
    delete b.sides; P.s.mats[1].armies=[]; P.s.mats[1].units=[];
    P.env.get("rollDie = () => 'artillery'"); success(P.run({ t: 'fight' }));
    assert.equal(b.dice.defender.rolls.length, nprShips); assert.equal(b.dice.attacker.rolls.length, 0);
    assert.equal(b.winner, nprShips === 2 ? 0 : null); assert.equal(P.bot.botPower, nprShips === 2 ? 8 : 7);
});

test('Bot placement cannot teleport after its first Ship, and hostile targets include the Sea Zone directly facing a Port', () => {
    const P = contentTable(['venice', 'france']), m = P.s.mats[0], N = P.get('EUBotNaval');
    m.bot = true; m.botPower = 5; m.botSpent = 0; m.towns = [{ name: 'Venezia', area: 'VENETIA', size: 'large' }];
    units(P, 0, [{ where: 'EASTERN MEDITERRANEAN', units: [{ type: 'lightShip', count: 1 }] }]);
    units(P, 1, [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 2 }] }]);
    P.s.wars = [{ attacker: 'venice', defender: 'france' }];
    assert.ok(N.hostileTargets(P.s, m).includes('ADRIATIC SEA'));
    reject(P, { t: 'botNaval', action: 'place', zone: 'NORTH SEA' });
    success(P.run({ t: 'botNaval', action: 'battle', zone: 'ADRIATIC SEA' }));
    assert.equal(P.s.battles[0].sea, true); assert.equal(P.s.battles[0].open, true);
});

for (const type of ['infantry', 'lightShip']) test('botMarch refuses a ' + (type === 'infantry' ? 'zero-strength Land' : 'Ship-only') + ' stack without moving or spending the Turn', () => {
    const P = contentTable(), m = P.s.mats[0]; m.bot = true; m.botPower = 5; m.botSpent = 0;
    units(P, 0, [{ where: 'AUSTRIA', units: [{ type, count: type === 'infantry' ? 0 : 1 }] }]);
    reject(P, { t: 'botMarch', from: 'AUSTRIA', to: 'TYROL' });
});

test('309-2B: Bot Military Activation attacks an invading Army, binds exactly three Infantry dice and resumes the Event once', () => {
    const P = contentTable(['sweden', 'france']), m = P.s.mats[0]; P.s.turn.age = 3;
    m.bot = true; m.botPower = 5; m.botSpent = 0;
    for (const seat of [0, 1]) {
        const where = seat ? 'GÖTALAND & SKÅNE' : 'SVEALAND';
        units(P, seat, [{ where, onMap: true, units: [{ type: 'infantry', count: 12 }] }]);
        P.s.mats[seat].manpowerAvailable = 0; P.s.mats[seat].alliances = [];
    }
    P.s.wars = [{ id: 'shock', attacker: 'sweden', defender: 'france' }];
    beginEvent(P, '309-2', 'B');
    const battle = P.s.battles.find(b => b.open); assert.ok(battle);
    assert.deepEqual(plain(battle.eventDiceKinds), ['infantry', 'infantry', 'infantry']);
    assert.equal(battle.eventDice, undefined); assert.equal(P.s.turn.seat, 0); assert.equal(m.botPower, 5);
    const Q = reload(P);
    for (const R of [P, Q]) {
        assert.equal(R.s.contentEvent.question.task.step.op, 'battleRetreatChoice');
        success(answer(R, 'continue'));
    }
    assert.equal(battle.dice.attacker.rolls.length, 8, 'five Bot dice and exactly three Event dice');
    finishChoices(P); finishChoices(Q); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(m.eventsTaken, 1); assert.equal(m.manpowerExhausted, 0); assert.equal(P.s.turn.seat, 1);
    assert.equal(m.botPower, 8, '+2 for the Event, +1 first Battle victory');
});

test('106-1A: the Active Player chooses among simultaneous Land Battles, with an atomic private decision and exact replay', () => {
    const P = contentTable(['ottomans', 'venice']);
    for (const seat of [0, 1]) {
        P.s.mats[seat].alliances = [];
        units(P, seat, ['DALMATIA', 'VENETIA'].map(where => ({ where, units: [{ type: 'infantry', count: 3 }] })));
    }
    beginEvent(P, '106-1', 'A'); success(answer(P, 'yes'));
    const q = P.s.contentEvent.question;
    assert.equal(q.seat, 0); assert.equal(q.choices.length, 2); assert.equal(P.s.battles.length, 0);
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    const choose = q.choices.find(c => c.label.startsWith('VENETIA')).id;
    const cmd = { t: 'answerEvent', event: '106-1', decision: q.token, reward: choose }, Q = reload(P);
    reject(P, { ...cmd, reward: 'invented' }); reject(P, cmd, 1);
    success(P.run(cmd)); success(Q.run(cmd)); assert.equal(P.s.battles[0].where, 'VENETIA');
    finishChoices(P); finishChoices(Q); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(plain(P.s.battles.map(b => b.where)), ['VENETIA', 'DALMATIA']);
    assert.equal(P.s.mats[0].eventsTaken, 1);
});

test('inactive Alliance preserves full NPR defence; only Active Alliance halves it', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0], defence = P.get('nprDefence');
    m.alliances = ['portugal']; m.activeAllies = [];
    const full = defence(P.s, 'portugal', 'PORTUGAL');
    assert.equal(full.ally, false); assert.equal(full.units, full.mc);
    m.activeAllies = ['portugal'];
    const half = defence(P.s, 'portugal', 'PORTUGAL');
    assert.equal(half.ally, true); assert.equal(half.units, Math.ceil(full.mc / 2));
});

test('Allied recruitment: free Infantry / 3 Ducat Cavalry, Active Ally Areas, no Artillery and no garrison MC cap', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0];
    m.alliances = ['portugal']; m.activeAllies = ['portugal']; m.manpowerAvailable = 5; m.alliedManpower = 5; m.ducats = 100; m.monarch.mil = 6;
    units(P, 0, [{ where: 'PORTUGAL', units: [{ type: 'infantry', count: 20, allied: true }] }]);
    reject(P, { t: 'recruit', lines: [{ where: 'PORTUGAL', type: 'artillery', count: 1, allied: true }] });
    reject(P, { t: 'recruit', lines: [{ where: 'SEINE', type: 'infantry', count: 1, allied: true }] });
    success(P.run({ t: 'recruit', lines: [
        { where: 'PORTUGAL', type: 'infantry', count: 2, allied: true }, { where: 'PORTUGAL', type: 'cavalry', count: 1, allied: true },
    ] }));
    assert.equal(m.ducats, 97); assert.equal(m.alliedManpower, 2); assert.equal(m.manpowerAvailable, 2);
    assert.equal(m.units.find(u => u.type === 'infantry').count, 22);
    assert.equal(P.View.build(P.s, 0).army.prices.infantry.allied, 0);
    assert.equal(P.View.build(P.s, 0).army.prices.artillery.allied, null);
    P.s.turn.seat = 0; m.activeAllies = [];
    reject(P, { t: 'recruit', lines: [{ where: 'PORTUGAL', type: 'infantry', count: 1, allied: true }] });
});

test('Regular-only reward Units cannot convert Allied cubes into Regular Manpower', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0]; m.manpowerAvailable = 3; m.alliedManpower = 3; m.manpowerExhausted = 0;
    const plan = P.get('applyContentPlan')(P.s, m, [{ op: 'units', target: 'EAST ANGLIA', type: 'infantry', amount: 2 }]);
    success(plan); assert.equal(m.manpowerAvailable, 3); assert.equal(m.alliedManpower, 3);
});
