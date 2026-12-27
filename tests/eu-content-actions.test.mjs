// Printed action-grant and endgame examples, not program-presence checks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, startScenario, beginEvent, answer, finishChoices, reject, success, plain } from './eu-content-support.mjs';

function reload(P) {
    const save = P.State.fromSave(P.State.toSave(P.s)); success(save);
    return { ...P, s: save.state, run: (cmd, seat = 0) => P.R.apply(save.state, cmd, { seat }) };
}
function units(P, seat, armies) {
    const m = P.s.mats[seat]; m.armies = armies;
    m.units = armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
}
function decision(P, reward, action) {
    return { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward, action };
}

test('114-1B: a granted Land Activation may Siege, waives only the initial MIL, and cannot become a Naval Activation', () => {
    const P = contentTable(['venice', 'france']), m = P.s.mats[0]; m.monarch.mil = 5;
    units(P, 0, [{ where: 'NAPLES', units: [{ type: 'infantry', count: 2 }] }]);
    P.s.wars = [{ id: 'naples', attacker: 'venice', defender: 'naples' }];
    beginEvent(P, '114-1', 'B'); success(answer(P, '0')); success(answer(P, 'yes'));
    const view = P.R.pendingEventView(P.s, 0).decision;
    const form = view.variants.find(v => v.id === 'siege').action;
    assert.equal(form.command, 'siege'); assert.equal(form.fields[1].kind, 'set');
    assert.equal(view.variants.some(v => v.id === 'naval'), false);
    reject(P, decision(P, 'perform', { t: 'naval', to: 'ADRIATIC SEA' }));
    reject(P, decision(P, 'siege', { t: 'siege', where: 'NAPLES', provinces: ['Napoli', 'Paris'] }));
    const Q = reload(P), cmd = decision(P, 'siege', { t: 'siege', where: 'NAPLES', provinces: ['Napoli'] });
    success(P.run(cmd)); success(Q.run(cmd)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(m.monarch.mil, 4, 'two Infantry: first is free, the second costs one MIL');
    assert.ok(m.occupied.some(t => t.name === 'Napoli' && t.npr === 'naples'));
    assert.equal(m.eventsTaken, 1); assert.equal(P.s.turn.seat, 1); reject(P, cmd);
});

test('414-2B: accepted Alliance gives each party 1 MIL and Venice a general Activation, including Naval Movement', () => {
    const P = contentTable(['venice', 'france']), m = P.s.mats[0], other = P.s.mats[1]; P.s.turn.age = 4;
    m.alliances = []; other.alliances = []; m.monarch.dip = 5; m.monarch.mil = 3;
    units(P, 0, [{ where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 1 }] }]);
    const otherMil = other.monarch.mil;
    beginEvent(P, '414-2', 'B'); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'yes'));
    assert.equal(m.monarch.dip, 4); assert.equal(m.monarch.mil, 4); assert.equal(other.monarch.mil, otherMil + 1);
    assert.equal(P.s.contentEvent.question.seat, 0); success(answer(P, 'yes'));
    assert.ok(P.R.pendingEventView(P.s, 0).decision.variants.some(v => v.id === 'naval' && v.action.command === 'naval'));
    success(answer(P, 'naval', null, { t: 'naval', to: 'CENTRAL MEDITERRANEAN' })); finishChoices(P);
    assert.equal(m.monarch.mil, 4, 'the activation itself is free');
    assert.ok(m.armies.some(a => a.where === 'CENTRAL MEDITERRANEAN' && a.units.some(u => u.type === 'lightShip' && u.count === 1)));
    assert.deepEqual(plain(m.alliances), ['france']); assert.deepEqual(plain(other.alliances), ['venice']);
});

for (const accept of ['yes', 'no']) test('106-1A: defender owns CtA, third player owns its answer (' + accept + '), no free Recruit/Activate after Event DoW', () => {
    const P = contentTable(['ottomans', 'venice', 'france']), m = P.s.mats[0], v = P.s.mats[1], f = P.s.mats[2];
    m.alliances = []; v.alliances = ['france']; f.alliances = ['venice'];
    for (const seat of [0, 1, 2]) units(P, seat, []);
    m.influence = [{ area: 'VENETIA', value: 2 }, { area: 'SERBIA & ALBANIA', value: 1 }];
    const mil = m.monarch.mil, defenderMil = v.monarch.mil, manpower = m.manpowerAvailable;
    beginEvent(P, '106-1', 'A'); success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.seat, 1, 'Venice chooses whether to call France');
    assert.equal(v.monarch.mil, defenderMil, 'defender bonus follows CtAs');
    success(answer(P, 'yes'));
    assert.equal(P.s.contentEvent.question.seat, 2, 'France alone answers');
    const Q = reload(P), cmd = decision(P, accept);
    reject(P, cmd, 0); success(P.run(cmd, 2)); success(Q.run(cmd, 2)); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(P.s.wars.some(w => [w.attacker, w.defender].includes('france')), accept === 'yes');
    assert.equal(v.monarch.mil, defenderMil + 1); assert.equal(m.monarch.mil, mil + 2);
    assert.equal(m.influence.some(i => i.area === 'VENETIA' && i.value), false);
    assert.equal(m.influence.find(i => i.area === 'SERBIA & ALBANIA').value, 1);
    assert.equal(m.manpowerAvailable, manpower); assert.equal(m.armies.length, 0);
    assert.equal(m.claims.filter(a => ['GREECE', 'AEGEAN ARCHIPELAGO'].includes(a)).length, 1, 'printed OR, not both Claims');
});

test('106-1A: shared Sea Zone battles precede Land battles; the continuation and outer Turn remain locked', () => {
    const P = contentTable(['ottomans', 'venice']), a = P.s.mats[0], d = P.s.mats[1];
    a.alliances = []; d.alliances = [];
    for (const seat of [0, 1]) units(P, seat, [
        { where: 'DALMATIA', units: [{ type: 'infantry', count: 3 }] },
        { where: 'ADRIATIC SEA', units: [{ type: 'lightShip', count: 2 }] },
    ]);
    beginEvent(P, '106-1', 'A'); success(answer(P, 'yes'));
    assert.ok(P.s.contentEvent.waitingBattle);
    assert.equal(P.s.battles.find(b => b.open).where, 'ADRIATIC SEA');
    reject(P, { t: 'endTurn' }); reject(P, { t: 'nextPhase' });
    const Q = reload(P); finishChoices(P); finishChoices(Q);
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.deepEqual(plain(P.s.battles.slice(0, 2).map(b => b.where)), ['ADRIATIC SEA', 'DALMATIA']);
    assert.equal(P.s.turn.seat, 1); assert.equal(a.eventsTaken, 1);
});

function allPieces(P, { bot = false, small = 40, large = 8, vassals = 19 } = {}) {
    const m = P.s.mats[0]; m.bot = bot;
    const provinces = Object.values(P.get('EUGeography').snapshot(P.s).provinces);
    for (const other of Object.values(P.s.mats)) { other.towns = []; other.vassals = []; other.colonies = []; other.occupied = []; }
    const token = (p, size) => ({ name: p.name, area: p.area, size, unrest: false });
    m.towns = provinces.slice(0, small).map(p => token(p, 'small')).concat(provinces.slice(small, small + large).map(p => token(p, 'large')));
    m.vassals = provinces.slice(small + large, small + large + vassals).map(p => token(p, 'small'));
    return m;
}

test('normal endgame: all 40 Small Towns, eight Large Towns and nineteen Vassal pieces, not just the twenty-slot track', () => {
    const P = contentTable();
    const m = allPieces(P, { small: 20 }); assert.equal(P.R.endReason(P.s), null);
    allPieces(P, { vassals: 18 }); assert.equal(P.R.endReason(P.s), null);
    allPieces(P); assert.equal(P.R.endReason(P.s), 'tokens');
    const town = m.towns.shift(); m.occupied.push({ name: town.name, size: town.size, owner: 'france' });
    assert.equal(P.R.endReason(P.s), 'tokens', 'an occupation consumes the occupier’s Town, too');
    m.occupied = []; assert.equal(P.R.endReason(P.s), null);
    m.colonies = [{ area: 'CANADA', type: 'small' }]; assert.equal(P.R.endReason(P.s), 'tokens', 'Distant Towns use the same supply');
});

test('Bot endgame: all Towns in play is sufficient, as Bots do not use Vassal tokens; Phase 5 is still required', () => {
    const P = contentTable(), m = allPieces(P, { bot: true, vassals: 0 });
    assert.equal(P.R.endReason(P.s), 'tokens');
    success(P.run({ t: 'say', text: 'still in the Action Phase' })); assert.equal(P.s.phase, 'play');
    P.s.turn.phase = 'cleanup'; success(P.run({ t: 'nextPhase' })); finishChoices(P);
    assert.equal(P.s.phase, 'over'); assert.equal(P.s.final.reason, 'tokens');
    assert.equal(m.vassals.length, 0);
});

for (const id of ['S1-00', 'S2-05']) test(id + ': the printed fixed Round ending overrides normal early scoring', () => {
    const P = startScenario(id), m = P.s.mats[0]; m.prestige = 150;
    assert.equal(P.R.endReason(P.s), null);
    allPieces(P); assert.equal(P.R.endReason(P.s), null);
    P.s.turn.playedRounds = P.sc.rounds - 1; assert.equal(P.R.endReason(P.s), 'scenario-rounds');
});

test('309-2B: three chosen Battle Dice are bound to the granted Army activation, including mixed types', () => {
    const P = contentTable(['sweden', 'france']), m = P.s.mats[0]; P.s.turn.age = 3; m.monarch.mil = 3;
    units(P, 0, [{ where: 'SVEALAND', units: [{ type: 'infantry', count: 12 }] }]);
    units(P, 1, [{ where: 'GÖTALAND & SKÅNE', units: [{ type: 'infantry', count: 12 }] }]);
    P.s.wars = [{ id: 'shock', attacker: 'sweden', defender: 'france' }];
    beginEvent(P, '309-2', 'B'); success(answer(P, 'yes'));
    const form = P.R.pendingEventView(P.s, 0).decision.variants.find(v => v.id === 'perform').action;
    assert.equal(form.fields.find(f => f.name === 'battleDice').columns.length, 3);
    const move = { t: 'move', from: 'SVEALAND', to: 'GÖTALAND & SKÅNE', battleDice: { 1: 'infantry', 2: 'cavalry', 3: 'artillery' } };
    reject(P, decision(P, 'perform', { ...move, battleDice: { ...move.battleDice, 4: 'infantry' } }));
    success(answer(P, 'perform', null, move));
    const battle = P.s.battles.find(b => b.open); assert.ok(battle);
    assert.deepEqual(plain(battle.eventDiceKinds), ['infantry', 'cavalry', 'artillery']);
    assert.equal(m.monarch.mil, 3, 'free activation; the final +2 MIL is still after this Battle');
    assert.equal(P.get('EUBudget').reserve(m).deployed, 12, 'movement must not double the flat unit ledger');
    const Q = reload(P); success(P.run({ t: 'fight', where: battle.where }));
    success(Q.run({ t: 'fight', where: battle.where }));
    assert.equal(battle.dice.attacker.rolls.length, 6, 'three base + exactly three Event dice');
    finishChoices(P); finishChoices(Q); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(m.monarch.mil, 6, 'printed +2 MIL and +1 for winning the first Battle');
});

test('MIL-05 Tactics: once each Battle Round, dice persist for the whole Battle and can accumulate; a new Battle resets them', () => {
    const P = contentTable(), m = P.s.mats[0]; m.monarch.mil = 8;
    for (const seat of [0, 1]) units(P, seat, [{ where: 'SEINE', units: [{ type: 'infantry', count: 20 }] }]);
    m.display = [{ id: 'MIL-05-1', uses: 4, used: 0 }];
    P.s.wars = [{ id: 'tactics', attacker: 'austria', defender: 'france' }];
    const battle = P.get('startBattle')(P.s, 'SEINE', 0, null), turn = plain(P.s.turn);
    const cmd={t:'useDisplay',id:'MIL-05-1',reward:'tactics',targets:{pick:['infantry','cavalry','artillery','artillery']}};
    reject(P,cmd); // not before the Appoint/Preparation steps
    P.env.get("rollDie = () => 'blank'");
    for(let round=1;round<=2;round++){
        success(P.run({t:'fight',where:'SEINE'}));
        while(P.s.contentEvent.question.task.step.stage!=='actions')success(answer(P,'no'));
        // The Actions window names the Display Card's own Battle Action, so one
        // card can offer Innovatory Tactics, Superior Cavalry and Veterans apart.
        success(answer(P,'display:MIL-05-1:tactics'));
        success(answer(P,'resolve',{pick:['infantry','cavalry','artillery','artillery']}));
        finishChoices(P,q=>q.choices.some(c=>c.id==='continue')?'continue':null);
        assert.equal(m.monarch.mil,8-round);assert.deepEqual(plain(P.s.turn),turn);
        assert.equal(battle.dice.attacker.rolls.length,3+round*4);
        assert.equal(battle.displayDice[0].length,round*4);
        reject(P,cmd); // already used this Battle Round; must wait for the next window
    }
    battle.open = false;
    const next = P.get('startBattle')(P.s, 'SEINE', 0, null); assert.equal(next.displayDice, undefined);
    next.sea = true; reject(P, cmd); next.open = false; reject(P, cmd);
});

test('typed Land ledger: movement conserves deployed Regulars, losses affect their own Area, Mercenaries never consume the reserve', () => {
    const P = contentTable(), m = P.s.mats[0], B = P.get('EUBudget');
    units(P, 0, [{ where: 'AUSTRIA', units: [{ type: 'infantry', count: 2 }] },
        { where: 'TYROL', units: [{ type: 'infantry', count: 3 }, { type: 'infantry', count: 4, mercenary: true }] }]);
    assert.equal(B.reserve(m).deployed, 5);
    P.get('moveArmy')(m, 'AUSTRIA', 'BOHEMIA');
    assert.equal(B.reserve(m).deployed, 5); assert.equal(m.units.some(u => u.where === 'AUSTRIA'), false);
    P.get('takeUnits')(m, 'TYROL', 'infantry', 1, false);
    assert.equal(m.units.find(u => u.where === 'TYROL' && !u.mercenary).count, 2);
    assert.equal(m.units.find(u => u.where === 'BOHEMIA').count, 2); assert.equal(B.reserve(m).deployed, 4);
});

for (const released of ['alliance', 'claim:AEGEAN ARCHIPELAGO']) test('DIP-07 dependent Naxos may be released with ' + released + ', not silently inherited', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0];
    m.alliances = ['venice']; m.marriages = ['venice']; P.s.mats[1].influence = [];
    m.influence = [{ area: 'VENETIA', value: 5 }, { area: 'LOMBARDY', value: 2 }, { area: 'DALMATIA', value: 2 }, { area: 'AEGEAN ARCHIPELAGO', value: 3 }];
    P.s.hands[0] = [{ id: 'DIP-07-1', instance: 'release-naxos', paid: true }];
    const view = P.View.build(P.s, 0).hand[0].play.variants.find(v => v.id === 'venice:vassalize');
    const price = view.choices.find(c => c.key === 'pay').count;
    const pay = Array(Math.min(price, 5)).fill('VENETIA').concat(Array(Math.max(0, price - 5)).fill('LOMBARDY'));
    success(P.run({ t: 'playCard', instance: 'release-naxos', reward: view.id, targets: { pay, 'vassal:naxos': [released] } }));
    assert.equal(P.get('EUNpr').overlord(P.s, 'naxos'), null); assert.equal(m.vassals.some(v => v.name === 'Naxos'), false);
    if (released === 'alliance') assert.ok(m.alliances.includes('naxos'));
    else assert.ok(m.claims.includes('AEGEAN ARCHIPELAGO'));
    assert.equal(m.influence.find(i => i.area === 'AEGEAN ARCHIPELAGO').value, 3);
});

test('MIL-05 play: a third Display requires a private replacement choice, with atomic price and no false Spy Network completion', () => {
    const P = contentTable(), m = P.s.mats[0];
    m.display = [{ id: 'DIP-05-1', uses: 4, used: 3 }, { id: 'ADM-01-1', uses: 3, used: 0 }];
    P.s.hands[0] = [{ id: 'MIL-05-1', instance: 'third-display', paid: true }];
    const view = P.View.build(P.s, 0).hand[0].play.variants[0];
    assert.deepEqual(plain(view.choices.find(c => c.key === 'replaceDisplay').options), ['DIP-05-1', 'ADM-01-1']);
    reject(P, { t: 'playCard', instance: 'third-display', reward: 'play' });
    reject(P, { t: 'playCard', instance: 'third-display', reward: 'play', targets: { replaceDisplay: ['MIL-06-1'] } });
    success(P.run({ t: 'playCard', instance: 'third-display', reward: 'play', targets: { replaceDisplay: ['DIP-05-1'] } }));
    assert.deepEqual(plain(m.display.map(d => d.id)), ['ADM-01-1', 'MIL-05-1']);
    assert.equal(P.s.decks.DIP.discard.filter(id => id === 'DIP-05-1').length, 1);
    assert.equal(m.spyNetworksUsed || 0, 0, 'Ulm 1A requires spending all uses, not discarding a partially used card');
});

test('309-1A: Military Reforms from the discard replaces a chosen Display, costs no play price and waives the Stability loss', () => {
    const P = contentTable(['sweden', 'france']), m = P.s.mats[0]; P.s.turn.age = 3;
    m.display = [{ id: 'DIP-05-1', uses: 4 }, { id: 'ADM-01-1', uses: 3 }];
    P.s.decks.MIL.draw = P.s.decks.MIL.draw.filter(id => id !== 'MIL-05-1'); P.s.decks.MIL.discard = ['MIL-05-1'];
    const ducats = m.ducats, stability = m.stability, mil = m.monarch.mil;
    beginEvent(P, '309-1', 'A'); success(answer(P, 'yes')); success(answer(P, '0'));
    // The only available Reform card (MIL-05-1) was a single legal pick: §16.3
    // makes it no choice, so it resolved itself — what waits is the real one.
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['DIP-05-1', 'ADM-01-1']);
    assert.equal(P.View.build(P.s, 1).eventResolution.decision, undefined);
    success(answer(P, 'ADM-01-1')); finishChoices(P);
    assert.deepEqual(plain(m.display.map(d => d.id)), ['DIP-05-1', 'MIL-05-1']);
    assert.equal(m.ducats, ducats); assert.equal(m.stability, stability); assert.equal(m.monarch.mil, mil + 2);
    assert.equal(P.s.decks.MIL.discard.includes('MIL-05-1'), false); assert.ok(P.s.decks.ADM.discard.includes('ADM-01-1'));
});

test('Battle Dice from 309-2/MIL-05 cannot be forged by a fight command; each Unit inflicts at most one casualty', () => {
    const P = contentTable();
    for (const seat of [0, 1]) units(P, seat, [{ where: 'SEINE', units: [{ type: 'infantry', count: 1 }] }]);
    P.s.wars = [{ attacker: 'austria', defender: 'france' }]; P.get('startBattle')(P.s, 'SEINE', 0, null);
    reject(P, { t: 'fight', dice: 999, dieKind: 'infantry' }); reject(P, { t: 'fight', dieKind: 'cavalry' });
    P.env.get("rollDie = () => 'infantry-double'");
    success(P.run({ t: 'fight' }));
    assert.equal(P.s.battles[0].dice.atkHits, 1); assert.equal(P.s.battles[0].dice.defHits, 1);
    const roll = P.get('rollSide');
    P.env.get("rollDie = () => 'artillery'");
    assert.equal(roll(P.s, [{ type: 'lightShip', count: 1 }], Array(4).fill('artillery'), true).total, 1);
    assert.equal(roll(P.s, [{ type: 'artillery', count: 2 }], Array(4).fill('artillery'), false).total, 2);
});

test('§9.7 casualties alternate Mercenary → Regular → Allied, and only Regulars become Exhausted', () => {
    const P = contentTable(), m = P.s.mats[0]; m.manpowerExhausted = 0;
    units(P, 0, [{ where: 'SEINE', units: [
        { type: 'infantry', count: 4 }, { type: 'infantry', count: 4, mercenary: true }, { type: 'infantry', count: 4, allied: true },
    ] }]);
    const r = P.get('applyCasualties')(P.s, m, 'SEINE', 4);
    assert.equal(r.removed, 4); assert.equal(r.exhausted, 1); assert.equal(m.manpowerExhausted, 1);
    assert.deepEqual(plain(m.armies[0].units.map(u => u.count)), [3, 2, 3]);
    assert.deepEqual(plain(m.units.map(u => u.count)), [3, 2, 3]);
    P.get('moveArmy')(m, 'SEINE', 'LOIRE');
    assert.equal(m.units.find(u => u.allied).where, 'LOIRE'); assert.equal(P.get('EUBudget').reserve(m).deployed, 3);
});

for (const sea of [false, true]) test('§9.7/§9.9: enemy double symbols wound and kill the ' + (sea ? 'Admiral' : 'General') + ', never the roller’s leader', () => {
    const P = contentTable(), where = sea ? 'NORTH SEA' : 'SEINE', role = sea ? 'admiral' : 'general';
    for (const seat of [0, 1]) {
        units(P, seat, [{ where, units: [{ type: sea ? 'lightShip' : 'infantry', count: 10 }] }]);
        P.s.mats[seat][role] = { id: seat ? 'MIL-03-1' : 'MIL-02-1', illHealth: seat, dice: '' };
    }
    P.s.wars = [{ attacker: 'austria', defender: 'france' }]; P.get('startBattle')(P.s, where, 0, null);
    P.env.ctx.fixtureRolls = ['infantry-double', 'infantry-double', sea ? 'artillery' : 'blank', 'blank', 'blank', 'blank'];
    P.env.get('rollDie = () => fixtureRolls.shift()');
    success(P.run({ t: 'fight' }));
    assert.equal(P.s.mats[0][role].illHealth, 0); assert.equal(P.s.mats[1][role], null);
    assert.equal(P.s.battles[0].wounds[1], 2); assert.equal(P.s.decks.MIL.discard.filter(id => id === 'MIL-03-1').length, 1);
});

test('Military research rewards: Line Infantry doubles outlined symbols and cancels the opposing Tercios bonus, still capped by Units', () => {
    const P = contentTable();
    for (const seat of [0, 1]) units(P, seat, [{ where: 'SEINE', units: [{ type: 'infantry', count: 10 }] }]);
    P.s.mats[0].ideas = ['MIL-IDEA-04']; P.s.mats[1].ideas = ['MIL-IDEA-10'];
    P.s.wars = [{ attacker: 'austria', defender: 'france' }]; P.get('startBattle')(P.s, 'SEINE', 0, null);
    P.env.get("rollDie = () => 'infantry-double'"); success(P.run({ t: 'fight' }));
    assert.equal(P.s.battles[0].dice.atkHits, 6); assert.equal(P.s.battles[0].dice.defHits, 3);
});

test('§7.5: Town ending counts two Small substitutes per excess Large Province, then Vassal substitutes after Small Town forty', () => {
    const P = contentTable();
    allPieces(P, { small: 36, large: 9 }); assert.equal(P.R.endReason(P.s), null);
    allPieces(P, { small: 36, large: 10 }); assert.equal(P.R.endReason(P.s), 'tokens');
    allPieces(P, { small: 44, vassals: 14 }); assert.equal(P.R.endReason(P.s), null);
    allPieces(P, { small: 45, vassals: 14 }); assert.equal(P.R.endReason(P.s), 'tokens');
});

test('204-1A: mandatory free Declare War cannot be declined or retargeted and does not grant free recruitment', () => {
    const P = contentTable(['france', 'venice']), m = P.s.mats[0]; P.s.turn.age = 2;
    for (const seat of [0, 1]) { units(P, seat, []); P.s.mats[seat].alliances = []; }
    const mil = m.monarch.mil, mp = m.manpowerAvailable;
    beginEvent(P, '204-1', 'A');
    // The printed step offers only "yes": §16.3 resolves it without a click, and
    // the mandatory Declare War stays — the target realm is a real choice.
    assert.deepEqual(plain(P.s.contentEvent.question.choices.map(c => c.id)), ['perform']);
    assert.equal(P.R.pendingEventView(P.s, 0).decision.variants.some(v => v.id === 'decline'), false);
    reject(P, decision(P, 'perform', { t: 'declareWar', realm: 'austria' }));
    success(answer(P, 'perform', null, { t: 'declareWar', realm: 'venice' })); finishChoices(P);
    assert.equal(m.monarch.mil, mil + 1); assert.equal(m.manpowerAvailable, mp); assert.equal(m.armies.length, 0);
    assert.ok(m.claims.includes('LOMBARDY')); assert.ok(m.claims.includes('VENETIA'));
    assert.ok(P.s.wars.some(w => w.attacker === 'france' && w.defender === 'venice'));
});

test('314-1: choose one or both Areas, half casualties for every owner, halved Tax until map Cleanup without reducing Base Tax/Manpower', () => {
    const P = contentTable(['venice', 'france']), m = P.s.mats[0], B = P.get('EUBudget'); P.s.turn.age = 3;
    m.towns = [{ name: 'Venezia', area: 'VENETIA', size: 'large', capital: true }, { name: 'Verona', area: 'VENETIA', size: 'small' }];
    m.vassals = []; m.colonies = []; units(P, 0, []);
    units(P, 1, [{ where: 'VENETIA', units: [{ type: 'infantry', count: 4 }] }]);
    const capacity = B.manpower(m).units, ducats = m.ducats;
    beginEvent(P, '314-1', 'A');
    const choice = P.R.pendingEventView(P.s, 0).decision.variants[0].choices[0];
    assert.equal(choice.minimum, 1); assert.equal(choice.count, 2); assert.equal(choice.optional, true);
    reject(P, { ...decision(P, 'resolve'), targets: { pick: [] } });
    success(answer(P, 'resolve', { pick: ['VENETIA'] })); finishChoices(P);
    assert.equal(P.s.mats[1].units[0].count, 2); assert.equal(P.s.mats[1].manpowerExhausted, 2);
    assert.equal(B.taxIncome(m).ducats, 3); assert.equal(B.manpower(m).units, capacity);
    assert.equal(B.budget(m, P.s).plague, 2); assert.equal(B.budget(m, P.s).total, 1);
    assert.equal(B.plagueLoss({ towns: [{ area: 'VENETIA', size: 'small' }] }, P.s), 1, 'later arrivals use the Area marker, not only an old token flag');
    P.s.turn.phase = 'income'; success(P.run({ t: 'collect' })); assert.equal(m.ducats, ducats + 1);
    P.s.turn.phase = 'cleanup'; success(P.run({ t: 'nextPhase' })); finishChoices(P);
    assert.equal(P.s.illHealthAreas.length, 0); assert.equal(B.budget(m, P.s).plague, 0);
});

test('252B: American Ill Health halves NPR defensive MC, not European Strength or Base Tax', () => {
    const P = contentTable(['castile', 'france']), N = P.get('EUNpr'); P.s.turn.age = 2; P.s.mats[0].claims = ['MEXICO'];
    assert.equal(N.mc(P.s, 'aztec', 'MEXICO'), 4, 'a Large Distant Province supplies twice its Tax before Ill Health');
    beginEvent(P, '252B'); success(answer(P, 'resolve', { pick: ['MEXICO'] })); success(answer(P, 'resolve', { pick: ['CENTRAL AMERICA'] })); finishChoices(P);
    assert.equal(N.mc(P.s, 'aztec', 'MEXICO'), 2); assert.equal(N.baseTax(P.s, 'aztec'), 2);
    const saxony = N.mc(P.s, 'saxony', 'SAXONY'); P.s.illHealthAreas.push('SAXONY');
    assert.equal(N.mc(P.s, 'saxony', 'SAXONY'), saxony, 'the special MC rule is for Distant Provinces');
});
