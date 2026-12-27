// DD p. 24 "New Bot Realms": deck removals, Manpower, RAID and CLEANSE HERESY.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable } from './eu-content-support.mjs';

test('DD Bot rows are read per Realm: GermanyBot plays for Bavaria and Saxony, four removals per Age', () => {
    const P = contentTable(['bavaria'], 'S4-05'), B = P.get('EUBot');
    const row = B.ddBot('saxony'); assert.equal(row.id, 'germany'); assert.equal(row.manpower, 1);
    assert.deepEqual([...B.deckFor('bavaria', 1).removed], ['09', '10', '11', '12']);
    assert.deepEqual([...B.deckFor('bavaria', 2).removed], ['10', '11', '12', '17']);
    assert.equal(B.deckFor('bavaria', 4).deck.length, 20);
    assert.equal(B.ddBot('teutonic-order').id, 'teutonic'); assert.ok(B.ddBot('teutonic-order').cleanseHeresy);
    assert.ok(B.ddBot('tunis').raid && B.ddBot('great-horde').raid); assert.equal(B.ddBot('great-horde').manpower, 0);
    assert.equal(B.ddBot('france'), null);
});

test('RAID: a d6 names the Node, foreign Merchants there are Exhausted, affected PRs get a Battleground Province, the Bot scores 2', () => {
    const P = contentTable(['tunis', 'castile', 'france'], 'S4-01'), s = P.s, R = P.R;
    s.bots[0] = { realm: 'tunis', level: 'normal' }; s.mats[0].bot = true;
    s.mats[1].merchants = ['Sevilla', 'Genoa']; s.mats[2].merchants = ['Genoa'];
    s.mats[0].merchants = ['Sevilla'];
    delete s.trade;
    s.turn.phase = 'action'; s.turn.seat = 0;
    const before = s.mats[0].prestige || 0;
    const r = P.run({ t: 'botRaid', die: 1 }, 0); assert.equal(r.ok, true, r.reason);
    const d = r.result.log.data; assert.equal(d.node, 'Sevilla'); assert.deepEqual([...d.affected], ['castile']);
    assert.equal(s.mats[0].prestige, before + 2);
    const table = P.get('merchantTable')(s);
    assert.ok(table[1].find(m => m.node === 'Sevilla').usedRound, 'Castile\'s Merchant is Exhausted');
    assert.ok(!table[0][0].usedRound, 'the Bot\'s own Merchant is not');
    assert.ok(!table[1].find(m => m.node === 'Genoa').usedRound);
    assert.equal(d.marked.length, 1); assert.equal(d.marked[0].realm, 'castile');
    assert.ok(s.battlegroundProvinces.includes(d.marked[0].province));
    assert.ok(s.mats[1].towns.some(t => t.name === d.marked[0].province), 'a Castilian Town near Sevilla');
    assert.equal(s.turn.seat, 1, 'the Turn passes on');
    // A human cannot RAID; a Bot without the printed action cannot either.
    assert.equal(P.run({ t: 'botRaid' }, 1).ok, false);
});

test('CLEANSE HERESY: +1 Manpower, a shield on an adjacent Area of another faith, else a Small Town grows', () => {
    const P = contentTable(['teutonic-order', 'poland'], 'S4-01'), s = P.s;
    s.bots[0] = { realm: 'teutonic-order', level: 'normal' }; s.mats[0].bot = true;
    const m = s.mats[0]; m.religion = 'catholic';
    const G = P.get('EUGeography');
    m.towns = [{ name: 'Königsberg', area: G.province('Königsberg', s).area, size: 'small', capital: true }, { name: 'Danzig', area: G.province('Danzig', s).area, size: 'small', capital: false }];
    s.turn.phase = 'action'; s.turn.seat = 0;
    const bonus = m.manpowerBonus || 0;
    const r = P.run({ t: 'botCleanseHeresy' }, 0); assert.equal(r.ok, true, r.reason);
    assert.equal(m.manpowerBonus, bonus + 1);
    const d = r.result.log.data;
    if (d.claim) assert.notEqual(String(P.R.faithOf(d.claim, s)).toLowerCase(), 'catholic');
    else assert.equal(m.towns.find(t => t.name === 'Danzig').size, 'large');
    // With every neighbour Catholic, the Town develops.
    const Q = contentTable(['teutonic-order', 'poland'], 'S4-01'); Q.s.bots[0] = { realm: 'teutonic-order', level: 'normal' }; Q.s.mats[0].bot = true;
    const q = Q.s.mats[0]; q.religion = 'catholic';
    q.towns = [{ name: 'Königsberg', area: G.province('Königsberg', Q.s).area, size: 'small', capital: true }, { name: 'Danzig', area: G.province('Danzig', Q.s).area, size: 'small', capital: false }];
    for (const a of Object.keys(Q.s.adjacency || {})) Q.R.setFaith(Q.s, a, 'catholic');
    Q.s.turn.phase = 'action'; Q.s.turn.seat = 0;
    const r2 = Q.run({ t: 'botCleanseHeresy' }, 0); assert.equal(r2.ok, true, r2.reason);
    assert.equal(r2.result.log.data.developed, 'Danzig');
});

test('a DD Bot gets its printed +1 Manpower at setup; the bot plan plays RAID when its chart rolls "6 → RAID*"', () => {
    const P = contentTable(['tunis', 'castile'], 'S4-01'), s = P.s, B = P.get('EUBot'), T = P.get('EUBotTarget');
    s.bots[0] = { realm: 'tunis', level: 'normal' }; s.mats[0].bot = true; s.mats[0].botChart = 'military';
    s.turn.phase = 'action'; s.turn.seat = 0;
    // DD p. 25, BarbaryBot Military chart: "6 → RAID*" — ›Tunis plays BarbaryBot's chart.
    const chart = T.chart('tunis', 'military'); assert.ok(chart, 'BarbaryBot chart found for ›Tunis');
    assert.equal(T.branch(chart, 'START', 6), 'RAID*');
    s.mats[0].botRoll = { chart: 'military', die: 6, name: 'RAID*' };
    const step = B.militaryPlan(s, 0); assert.equal(step.step, 'raid', step.why);
    assert.equal(B.militaryMove(s, 0, step).cmd.t, 'botRaid');
    // Another face is an ordinary target of the printed chart (2–3 → >Granada).
    s.mats[0].botRoll = { chart: 'military', die: 2, name: '>Granada' };
    assert.notEqual(B.militaryPlan(s, 0).step, 'raid');
    // TeutonicBot: "6 → *CLEANSE HERESY".
    assert.equal(T.branch(T.chart('teutonic-order', 'military'), 'START', 6), '*CLEANSE HERESY');
    assert.equal(T.parse('*CLEANSE HERESY').name, 'cleanseHeresy');
});

test('DD charts: the eight New Bot Realms resolve by their Realm ids, with the DD node shapes', () => {
    const P = contentTable(['bavaria', 'castile'], 'S4-05'), s = P.s, T = P.get('EUBotTarget');
    s.mats[0].bot = true;
    for (const [realm, bot] of [['saxony', 'GermanyBot'], ['milan', 'ItalyBot'], ['crimea', 'HordeBot'], ['morocco', 'BarbaryBot'],
        ['norway', 'NorwayBot'], ['scotland', 'ScotlandBot'], ['persia', 'PersiaBot'], ['teutonic-order', 'TeutonicBot']]) {
        const row = P.get('EU_DATA').targeting.bots.find(b => b.name === bot);
        assert.ok(row && T.chart(realm, 'military') === row.military && T.chart(realm, 'diplomatic') === row.diplomatic, realm + ' → ' + bot);
    }
    // "Realm in Bot's Capital Area" (GermanyBot): another Realm with land in the Bot's own Capital Area.
    assert.equal(T.parse("Realm in Bot's Capital Area").type, 'capital');
    const r = T.resolve(s, s.mats[0], T.chart('bavaria', 'military'), 2, { rnd: () => 0 });
    assert.equal(r.name, "Realm in Bot's Capital Area"); assert.ok(r.target && r.target !== 'bavaria', r.why);
    assert.deepEqual(JSON.parse(JSON.stringify(T.parse('1-Tax NPR in Moscow & Ryazan'))), { type: 'npr-area', name: 'Moscow & Ryazan', deluxe: false, maxTax: 1 });
    assert.equal(T.parse('NPR adjacent by land to Algiers').type, 'npr-adjacent');
    assert.equal(T.realmOf(s, T.parse('>Mantova')), 'mantua');
    assert.equal(T.realmOf(s, T.parse('>Castile/Spain')), 'castile');
});
