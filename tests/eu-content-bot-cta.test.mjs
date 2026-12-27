// Regression reached by the full S2-01 seed-3 game after postwar Claims changed
// its lawful targets: 204-1A must not call HUMAN Allied recruitment for a Bot.
// Solo pp.5/10: pay 1/2 Influence, activate an adjacent NPR, gain 2 Bot Power.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain, success, reject, beginEvent } from './eu-content-support.mjs';

function table(defensive = false) {
    const P = contentTable(['france', 'venice', 'castile']), m = P.s.mats[0];
    for (const other of Object.values(P.s.mats)) { other.alliances = []; other.activeAllies = []; other.marriages = []; other.emperor = false; }
    Object.assign(m, { bot: true, botPower: 3, botSpent: 1, alliances: ['provence'], influence: [{ area: 'LANGUEDOC', value: 2 }, { area: 'AQUITAINE', value: 1 }] });
    const war = { id: 'test-war', attacker: defensive ? 'venice' : 'france', defender: defensive ? 'france' : 'venice' };
    P.s.wars = [war]; P.s.warSeq = 1; P.s.pendingWar = { war: war.id, of: 'france', attacker: war.attacker, defender: war.defender };
    return P;
}
function unchanged(m) { return plain({ available: m.manpowerAvailable, exhausted: m.manpowerExhausted, monarch: m.monarch, ducats: m.ducats,
    allied: m.alliedUnits || 0, reserve: m.alliedManpower || 0, armies: m.armies, units: m.units, spent: m.botSpent }); }
for (const defensive of [false, true]) test('Bot ' + (defensive ? 'Defensive' : 'Offensive') + ' NPR CtA pays printed Influence and grants Power, never Allied Units/MIL/Manpower', () => {
    const P = table(defensive), m = P.s.mats[0], before = unchanged(m), turn = plain(P.s.turn);
    const result = success(P.run({ t: 'callToArms', realm: 'provence', defensive })).result.log.data;
    assert.equal(result.price, defensive ? 1 : 2); assert.equal(result.units, 0); assert.equal(result.mp, 0); assert.equal(result.botPower, 2);
    assert.equal(m.botPower, 5); assert.deepEqual(unchanged(m), before); assert.deepEqual(plain(P.s.turn), turn);
    assert.deepEqual(plain(m.activeAllies), ['provence']); assert.deepEqual(plain(m.influence), [{ area: 'LANGUEDOC', value: defensive ? 2 : 1 }]);
    assert.equal(P.s.wars.filter(w => w.attacker === 'provence' && w.defender === 'venice' && w.allyOf === 'france').length, 1);
    reject(P, { t: 'callToArms', realm: 'provence', defensive });
});

test('Bot CtA cannot substitute Power for missing Influence or activate an Ally adjacent only to itself', () => {
    const P = table(), m = P.s.mats[0]; m.influence = [{ area: 'LANGUEDOC', value: 1 }]; m.botPower = 20;
    reject(P, { t: 'callToArms', realm: 'provence' });
    m.alliances = ['scotland']; m.influence = [{ area: 'SCOTLAND', value: 2 }];
    m.towns.push({ name: 'Northumberland', area: 'NORTHUMBRIA', size: 'small' });
    reject(P, { t: 'callToArms', realm: 'scotland' });
    assert.equal(m.botPower, 20); assert.deepEqual(plain(m.activeAllies), []);
});

test('204-1A continues through both eligible Bot NPR Calls to Arms without human Allied recruitment or an extra turn', () => {
    const P = table(), m = P.s.mats[0]; P.s.wars = []; P.s.pendingWar = null; P.s.turn.age = 2;
    for (const other of Object.values(P.s.mats)) { other.armies = []; other.units = []; }
    m.botSpent = 0; m.alliances = ['provence', 'florence']; m.influence = [{ area: 'LANGUEDOC', value: 2 }, { area: 'CENTRAL ITALY', value: 2 }];
    beginEvent(P, '204-1', 'A'); assert.equal(P.s.contentEvent, null);
    assert.equal(m.botPower, 8, 'one printed MIL plus two Power for EACH activated NPR');
    assert.deepEqual(plain(m.activeAllies).sort(), ['florence', 'provence']); assert.equal(m.influence.length, 0);
    assert.equal(m.alliedUnits || 0, 0); assert.equal(m.alliedManpower || 0, 0); assert.ok(m.units.every(u => !u.allied));
    assert.equal(P.s.wars.filter(w => w.allyOf === 'france' && w.defender === 'venice').length, 2);
    assert.equal(m.eventsTaken, 1); assert.equal(P.s.turn.seat, 1);
});
