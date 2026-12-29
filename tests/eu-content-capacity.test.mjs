// Granted Recruit Actions obey the same physical Province MC allocation as a
// normal Recruit Action. Neither overlapping Areas nor a second Event grant
// may count a Province twice in the same Turn (§9.2).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success, reject, answer, plain } from './eu-content-support.mjs';
function table(towns = [['Paris', 'large'], ['Berry', 'small']]) {
    const P = contentTable(['france', 'castile']), m = P.s.mats[0], G = P.get('EUGeography');
    m.towns = towns.map(([name, size]) => ({ name, size, area: G.province(name, P.s).area })); m.vassals = [];
    m.ducats = 100; m.monarch.mil = 10; m.manpowerAvailable = 20; m.alliedManpower = 0; m.armies = []; m.units = [];
    return P;
}
const line = (where, count, sources) => ({ where, count, type: 'infantry', ...(sources ? { sources } : {}) });

test('overlapping Recruit Areas cannot each count the same Province; existing garrisons do not consume MC', () => {
    const P = table(), N = P.get('EUNpr'), m = P.s.mats[0];
    assert.equal(N.mc(P.s, m.id, 'SEINE'), 3); assert.equal(N.mc(P.s, m.id, 'LOIRE'), 3);
    reject(P, { t: 'recruit', lines: [line('SEINE', 2), line('LOIRE', 2)] });
    m.armies = [{ where: 'SEINE', units: [{ type: 'infantry', count: 8 }] }]; m.units = [{ where: 'SEINE', type: 'infantry', count: 8 }];
    const r = success(P.run({ t: 'recruit', lines: [line('SEINE', 2), line('LOIRE', 1)] }));
    assert.deepEqual(plain(r.result.log.data.capacity), { Paris: 'SEINE', Berry: 'LOIRE' });
    assert.equal(m.armies[0].units[0].count, 10); assert.equal(P.s.turn.recruitMC, undefined);
});

test('a Large Province cannot be split between two recruiting Areas, even when total Tax equals total recruits', () => {
    const P = table([['Paris', 'large'], ['Orléans', 'large']]);
    reject(P, { t: 'recruit', lines: [line('SEINE', 3), line('LOIRE', 1)] });
    reject(P, { t: 'recruit', lines: [line('SEINE', 2, ['Paris']), line('LOIRE', 2, ['Paris'])] });
    const r = success(P.run({ t: 'recruit', lines: [line('SEINE', 2, ['Orléans']), line('LOIRE', 2, ['Paris'])] }));
    assert.deepEqual(plain(r.result.log.data.capacity), { Orléans: 'SEINE', Paris: 'LOIRE' }, 'the player may choose either legal allocation');
});

test('MC: hostile troops block outward support, but the Province still supports its own Area; occupied Provinces supply none', () => {
    const P = table([['Paris', 'large'], ['Orléans', 'large']]), N = P.get('EUNpr');
    P.s.wars = [{ attacker: 'france', defender: 'castile' }];
    P.s.mats[1].armies = [{ where: 'SEINE', units: [{ type: 'infantry', count: 1 }] }];
    assert.equal(N.mc(P.s, 'france', 'LOIRE'), 2); assert.equal(N.mc(P.s, 'france', 'SEINE'), 4);
    P.s.mats[0].towns[1].occupiedBy = { realm: 'castile', seat: 1 };
    assert.equal(N.mc(P.s, 'france', 'LOIRE'), 0); assert.equal(N.mc(P.s, 'france', 'SEINE'), 2);
});

test('MC: sea-only support needs a common non-Hostile Sea Zone and an actual Port', () => {
    const P = table([['Normandie', 'small'], ['London', 'large']]), N = P.get('EUNpr');
    assert.equal(N.mc(P.s, 'france', 'BRITTANY & NORMANDY'), 3);
    P.s.wars = [{ attacker: 'france', defender: 'castile' }];
    P.s.mats[1].armies = [{ where: 'ENGLISH CHANNEL', units: [{ type: 'lightShip', count: 1 }] }];
    assert.equal(N.mc(P.s, 'france', 'BRITTANY & NORMANDY'), 1);
});

test('two granted Recruit Actions share a serializable per-Turn MC ledger; refusal rolls back the private question too', () => {
    const P = table();
    P.s.contentEvent = { version: 2, id: 'TEST:capacity-grants', title: 'Recruit grants', source: 'scenario', actor: 0,
        qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [],
        tasks: [0, 1].map(() => ({ who: 'france', scope: 'root', step: { op: 'action', action: 'recruit', mandatory: true } })) };
    P.get('scriptRun')(P.s);
    // Each mandatory grant's "yes" is the only legal answer (§16.3): both
    // resolved themselves, leaving the two Recruit forms in turn.
    success(answer(P, 'perform', null, { t: 'recruit', lines: [line('SEINE', 2, ['Paris'])] }));
    const q = P.s.contentEvent.question;
    assert.deepEqual(plain(P.s.turn.recruitMC), { Paris: 'SEINE' });
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    reject(P, { t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: 'perform',
        action: { t: 'recruit', lines: [line('LOIRE', 1, ['Paris'])] } });
    const cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: 'perform', action: { t: 'recruit', lines: [line('LOIRE', 1, ['Berry'])] } };
    success(P.run(cmd)); success(P.R.apply(saved.state, cmd, { seat: 0 }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(saved.state)); assert.equal(P.s.contentEvent, null);
    assert.deepEqual(plain(P.s.turn.recruitMC), { Paris: 'SEINE', Berry: 'LOIRE' });
    success(P.run({ t: 'changeFocus', to: 'mil' })); assert.equal(P.s.turn.recruitMC, undefined);
});

test('Distant NPR defense doubles Province Tax, not +1 Manpower, Strength or recruitment MC; Ill Health removes doubling', () => {
    const P = table(), N = P.get('EUNpr');
    P.s.nprManpower = { Mexico: 1 };
    P.s.dnprLand = { Mexico: 'aztec' };
    assert.equal(N.baseTax(P.s, 'aztec'), 3); assert.equal(N.strength(P.s, 'aztec'), 3);
    assert.equal(N.mc(P.s, 'aztec', 'MEXICO'), 5);
    assert.equal(N.mcSources(P.s, 'aztec', 'MEXICO').reduce((n, p) => n + p.capacity, 0), 3, 'Allied recruitment uses normal Tax and extra Manpower');
    assert.equal(N.nc(P.s, 'aztec', 'CARIBBEAN SEA').nc, 4, '+1 Manpower does not add NC');
    P.s.illHealthAreas = ['MEXICO'];
    assert.equal(N.mc(P.s, 'aztec', 'MEXICO'), 3); assert.equal(N.nc(P.s, 'aztec', 'CARIBBEAN SEA').nc, 2);
    assert.equal(N.mcSources(P.s, 'aztec', 'MEXICO').reduce((n, p) => n + p.capacity, 0), 3);
    P.s.illHealthAreas = [];
    P.s.mats[0].occupied = [{ name: 'Mexico', area: 'MEXICO', owner: 'npr', npr: 'aztec' }];
    assert.equal(N.mc(P.s, 'aztec', 'MEXICO'), 0); assert.equal(N.nc(P.s, 'aztec', 'CARIBBEAN SEA').nc, 0, 'occupied Ports provide neither MC nor NC');
});

test('Active NPR ally halves defense rounded up, while Distant PR recruitment never doubles or halves Province Tax', () => {
    const P = table([['Mexico', 'large']]), N = P.get('EUNpr');
    const full = N.defenders(P.s, 'saxony', 'SAXONY');
    assert.equal(full.mc % 2, 1, 'fixture exercises odd MC');
    assert.equal(N.defenders(P.s, 'saxony', 'SAXONY', { ally: true }).units, Math.ceil(full.mc / 2));
    assert.equal(N.mc(P.s, 'france', 'MEXICO'), 2);
    P.s.illHealthAreas = ['MEXICO']; assert.equal(N.mc(P.s, 'france', 'MEXICO'), 2);
});

test('scenario NPR Manpower markers count once and project to the map only for NPR Provinces', async () => {
    const {startScenario} = await import('./eu-content-support.mjs');
    const P = startScenario('S1-02'), N = P.get('EUNpr'), V = P.get('EUView');
    for (const name of ['Poznań', 'Kalisz', 'Sieradz']) {
        assert.equal(P.s.nprManpower[name], 1);
        assert.equal(N.extraManpower(P.s, name), 1, name + ' must not count the same printed marker twice');
        assert.equal(V.build(P.s, 0).nprManpower[name], 1);
    }
    const player = P.s.mats[0];
    player.towns.push({name:'Poznań', area:'WIELKOPOLSKA', size:'small'});
    assert.equal(V.build(P.s, 0).nprManpower['Poznań'], undefined);
    P.s.nprManpower.Kalisz = 0;
    assert.equal(V.build(P.s, 0).nprManpower.Kalisz, undefined);
});

test('whole-Area NPR markers are materialized and old saves still show them', async () => {
    const {startScenario} = await import('./eu-content-support.mjs');
    const P = startScenario('S2-05'), N = P.get('EUNpr'), V = P.get('EUView');
    for (const name of ['Kraków','Warszawa','Sandomierz','Lublin']) {
        assert.equal(P.s.nprManpower[name], 1);
        assert.equal(N.extraManpower(P.s, name), 1);
        assert.equal(V.build(P.s, 0).nprManpower[name], 1);
    }
    delete P.s.nprManpower['Kraków'];
    assert.equal(V.build(P.s, 0).nprManpower['Kraków'], 1, 'old save without materialized marker');
    const actor = P.s.mats[0], row = P.get('EUGeography').province('Kraków', P.s);
    P.get('scriptGrantProvince')(P.s, actor.id, {...row, name:'Kraków', owner:'poland'}, {kind:'town'});
    assert.equal(P.s.nprManpower['Kraków'], 0, 'annexation removes the marker');
    assert.equal(V.build(P.s, 0).nprManpower['Kraków'], undefined);
    actor.towns = actor.towns.filter(t => t.name !== 'Kraków');
    assert.equal(N.extraManpower(P.s, 'Kraków'), 0, 'removed marker does not reappear after liberation');
});
