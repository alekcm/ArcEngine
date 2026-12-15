// The Book-I/II scenarios need real Naval/Explore/Colonize chart continuations.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, finishChoices, answer, reject, success, plain } from './eu-content-support.mjs';
function ships(P, seat, zones) {
    const m = P.s.mats[seat]; m.armies = zones.map(where => ({ where, units: [{ type: 'lightShip', count: 1 }] }));
    m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
}
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function explore(hazard = false) {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0], K = P.get('EUColonies');
    m.bot = true; m.botPower = 5; m.botSpent = 0; m.botChart = 'explore'; m.ideas = ['DIP-IDEA-08']; m.claims = [];
    ships(P, 0, ['BAY OF BISCAY', 'EASTERN ATLANTIC', 'NORTHWESTERN ATLANTIC']);
    P.s.tradeDeck = { draw: [], discard: [], setAside: [] };
    for (let seed = 1; seed < 500; seed++) {
        const face = K.DIE_FACES[P.State.pick({ seed: P.s.seed, rng: seed }, K.DIE_FACES.length)];
        if (hazard ? face.hazard : face.n === 1 && !face.hazard) { P.s.rng = seed; return P; }
    }
    throw Error('fixture must find an Exploration die seed');
}

for (const take of [false, true]) test('Naval Trade: one real card, all Bots paid, recipient-owned optional human income (' + take + ')', () => {
    const P = contentTable(['england', 'france', 'castile']);
    for (const i of [0, 1]) { P.s.mats[i].bot = true; P.s.mats[i].botPower = 5; P.s.mats[i].botSpent = 0; }
    P.s.tradeDeck = { draw: ['T13-2'], discard: [], setAside: [] };
    P.s.protection = { 'BAY OF BISCAY': { 2: 2 } };
    P.s.trade.pirates = { bordeaux: 1 }; P.s.trade.merchants[2][0].node = 'Bordeaux'; P.s.mats[2].hasPassed = true;
    const before = { ducats: P.s.mats[2].ducats, prestige: P.s.mats[0].prestige, dip: P.s.mats[2].monarch.dip };
    reject(P, { t: 'botNaval', action: 'trade', card: 'T01-1', node: 'bordeaux' });
    success(P.run({ t: 'botNaval', action: 'trade' }));
    assert.equal(P.s.tradeDeck.draw.length, 0); assert.equal(P.s.contentEvent.botTrade.card, 'T13-2');
    assert.equal(P.s.contentEvent.question.seat, 2); assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    for (const i of [0, 1]) { assert.equal(P.s.mats[i].botPower, 6); assert.ok(Array.isArray(P.s.trade.merchants[i])); assert.equal(P.s.trade.merchants[i][0].node, 'Bordeaux'); }
    assert.equal(P.s.turn.seat, 0);
    const q = P.s.contentEvent.question, Q = reload(P), cmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: take ? 'bordeaux' : 'no' };
    reject(P, cmd, 0); success(P.run(cmd, 2)); success(Q.run(cmd, 2)); assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.equal(P.s.contentEvent, null); assert.equal(P.s.mats[0].eventsTaken, 0); assert.deepEqual(plain(P.s.tradeDeck.discard), ['T13-2']);
    assert.equal(P.s.mats[2].monarch.dip, before.dip); assert.equal(P.s.mats[2].hasPassed, true);
    assert.equal(P.s.mats[0].prestige, before.prestige + (take ? 2 : 0));
    assert.equal(P.s.mats[2].ducats > before.ducats, take); assert.equal(P.s.turn.seat, 0);
});

test('Naval → Explore really researches QftNW and spends one Turn, not a logged placeholder', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0]; m.bot = true; m.botPower = 5; m.botSpent = 1; m.botChart = 'naval'; m.ideas = [];
    success(P.run({ t: 'botNaval', action: 'explore' })); assert.equal(m.botChart, 'explore'); assert.equal(P.s.turn.seat, 0);
    success(P.run({ t: 'botTurn' }));
    assert.ok(P.get('EUColonies').hasQftNW(m)); assert.equal(P.s.turn.seat, 1); assert.equal(m.botSpent, 1);
});

test('Explore sailing cannot teleport without any Ship, and a triggered Battle retains the active seat', () => {
    const P = contentTable(['venice', 'france']), m = P.s.mats[0]; m.bot = true; m.botPower = 5; m.botSpent = 0;
    ships(P, 0, []); ships(P, 1, ['ADRIATIC SEA']); m.towns = [{ name: 'Venezia', area: 'VENETIA', size: 'large' }];
    reject(P, { t: 'botExplore', action: 'sail', ship: { to: 'NORTH SEA' } });
    P.s.wars = [{ attacker: 'venice', defender: 'france' }];
    success(P.run({ t: 'botExplore', action: 'sail', ship: { to: 'ADRIATIC SEA' } }));
    assert.ok(P.s.battles[0].open); assert.equal(P.s.turn.seat, 0);
});

test('Explore node 4: place, roll, match and restore the set-aside Trade cards in the SAME Turn', () => {
    const P = explore(), m = P.s.mats[0], K = P.get('EUColonies'); ships(P, 0, ['EASTERN ATLANTIC']);
    const distant = P.get('EUTrade').deck().find(c => c.continents.includes(1));
    P.s.tradeDeck.setAside = [distant.id];
    success(P.run({ t: 'botExplore', action: 'sail', ship: { to: 'NORTHWESTERN ATLANTIC', explore: true } }));
    assert.equal(P.s.turn.seat, 0); assert.equal(m.botChart, 'explore');
    const Q = reload(P); success(P.run({ t: 'botTurn' })); success(Q.run({ t: 'botTurn' }));
    assert.equal(m.exploreRoll.n, 1); assert.equal(P.s.turn.seat, 0); reject(P, { t: 'botExplore', action: 'roll' });
    const target = P.get('EUBotAdmin').discoveryTargets(P.s, m, 1)[0]; assert.ok(target);
    reject(P, { t: 'botExplore', action: 'claim', area: 'EASTERN AUSTRALIA' });
    const prestige = m.prestige;
    success(P.run({ t: 'botTurn' })); success(Q.run({ t: 'botTurn' }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s)); assert.ok(m.claims.includes(target.id)); assert.equal(m.prestige, prestige + 2);
    assert.ok(P.s.tradeDeck.draw.includes(distant.id)); assert.equal(P.s.turn.seat, 1); assert.equal(m.exploreRoll, null); assert.equal(P.s.turn.charts, undefined);
    assert.ok(K.colonialClaims(P.s, m).includes(target.id));
});

for (const left of [1, 2]) test('Explore hazard requires 2 Available Power, spends 1 exactly once (' + left + ' left)', () => {
    const P = explore(true), m = P.s.mats[0]; m.botPower = 5; m.botSpent = 5 - left;
    const before = m.botSpent, count = m.units.length;
    success(P.run({ t: 'botExplore', action: 'roll' }));
    if (left === 1) { assert.equal(m.units.length, count - 1); assert.equal(P.s.turn.seat, 1); assert.equal(m.botSpent, before); }
    else { assert.equal(m.botSpent, before + 1); assert.equal(P.s.turn.seat, 0); assert.equal(m.units.length, count); reject(P, { t: 'botExplore', action: 'roll' }); }
});

for (const colonists of [2, 3, 4]) test('Bot Colonize consumes 2 or 3 Colonists, never human ADM, and awards +1 Power at three (' + colonists + ')', () => {
    const P = explore(), m = P.s.mats[0], K = P.get('EUColonies'); m.colonists = colonists; m.claims = ['NEW ENGLAND']; m.botChart = 'colonize'; m.monarch.adm = 0;
    assert.ok(K.connected(P.s, m, 'NEW ENGLAND'));
    const power = m.botPower;
    success(P.run({ t: 'botTurn' }));
    assert.ok(m.colonies.some(c => c.area === 'NEW ENGLAND')); assert.equal(m.claims.length, 0);
    assert.equal(m.colonists, Math.max(0, colonists - 3)); assert.equal(m.monarch.adm, 0);
    assert.equal(m.botPower, power + (colonists >= 3 ? 1 : 0)); assert.equal(P.s.turn.seat, 1); assert.equal(m.botChart, null);
});

for (const [realm, event, extraCost] of [['castile', '102-2', 1], ['portugal', '110-2', 0]]) {
    test('Explore footnote 2: ' + realm + ' actually takes ' + event + 'A, without charging QftNW a second time', () => {
        const P = contentTable([realm, 'france']), m = P.s.mats[0];
        m.bot = true; m.botPower = 3; m.botSpent = 1; m.botChart = 'explore'; m.ideas = []; m.claims = [];
        P.s.eventDisplay = [{ id: event, faceUp: true, ducats: 0 }]; P.s.eventDeck = { draw: [], discard: [] };
        const Q = reload(P); success(P.run({ t: 'botExplore', action: 'quest' })); success(Q.run({ t: 'botExplore', action: 'quest' }));
        assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
        assert.ok(P.get('EUColonies').hasQftNW(m)); assert.equal(m.eventsTaken, 1); assert.equal(m.botSpent, 1 + extraCost);
        assert.equal(m.ruler.event, event); assert.equal(P.s.eventDeck.discard.includes(event), false); assert.equal(P.s.eventDisplay.length, 0); assert.equal(P.s.turn.seat, 1);
        assert.ok(P.s.log.at(-1).data.steps.some(s => s.op === 'botGrantedAction' && s.command === 'botExplore'), 'free Explore uses the Bot chart, not a human stub');
        assert.equal(P.s.log.at(-1).data.option, 'A');
    });
    for (const gate of ['taken', 'hidden', 'other realm']) test('Explore Event substitution refuses the ' + gate + ' shortcut for ' + event, () => {
        const P = contentTable([gate === 'other realm' ? 'france' : realm, 'england']), m = P.s.mats[0];
        m.bot = true; m.botPower = 3; m.botSpent = 1; m.ideas = []; m.eventsTaken = gate === 'taken' ? 1 : 0;
        P.s.eventDisplay = [{ id: event, faceUp: gate !== 'hidden', ducats: 0 }]; P.s.eventDeck = { draw: [], discard: [] };
        success(P.run({ t: 'botExplore', action: 'quest' }));
        assert.ok(P.get('EUColonies').hasQftNW(m)); assert.equal(P.s.eventDisplay.length, 1); assert.equal(P.s.eventDeck.discard.length, 0);
        assert.equal(m.eventsTaken, gate === 'taken' ? 1 : 0); assert.equal(m.botSpent, 1);
    });
}

test('Naval Trade: all discards reshuffle; no human Missions means no Bot Prestige for human income', () => {
    const P = contentTable(['england', 'castile'], 'S2-04'), m = P.s.mats[0]; m.bot = true; m.botPower = 3; m.botSpent = 0;
    P.s.tradeDeck = { draw: [], discard: ['T13-2', 'T18-2', 'T25-1'], setAside: [] };
    P.s.trade.merchants[1][0].node = 'Bordeaux'; P.s.protection = { 'BAY OF BISCAY': { 1: 2 } };
    ships(P, 1, ['BAY OF BISCAY']); const prestige = m.prestige, ducats = P.s.mats[1].ducats;
    success(P.run({ t: 'botNaval', action: 'trade' }));
    assert.equal(P.s.tradeDeck.draw.length, 2); assert.equal(P.s.tradeDeck.discard.length, 0);
    success(answer(P, 'bordeaux'));
    assert.equal(m.prestige, prestige); assert.ok(P.s.mats[1].ducats > ducats); assert.equal(P.s.tradeDeck.discard.length, 1);
});

test('Trade Additional Requirements apply to actual card nodes and cannot be replaced by a capital connection', () => {
    const P = contentTable(['austria', 'france']), m = P.s.mats[0], gold = P.get('EUTrade').card('T11-1');
    m.towns = m.towns.filter(t => t.name === 'Wien'); m.vassals = [];
    assert.equal(P.get('EUTrade').reachable(P.s, m, 'wien').ok, true);
    assert.equal(P.R.tradeEligible(P.s, m, gold, gold.nodes[0]), false);
    m.towns.push({ name: 'Tirol', area: 'TIROL', size: 'small' });
    assert.equal(P.R.tradeEligible(P.s, m, gold, gold.nodes[0]), true);
    m.towns[1].occupiedBy = { realm: 'france', seat: 1 };
    assert.equal(P.R.tradeEligible(P.s, m, gold, gold.nodes[0]), false);
    const cocoa = P.get('EUTrade').card('T03-1'); P.env.get('EUTrade.reachable = () => ({ ok: true })');
    assert.equal(P.R.tradeEligible(P.s, m, cocoa, cocoa.nodes[0]), false);
    P.s.dnprLand.BAHIA = 'portugal';
    assert.equal(P.R.tradeEligible(P.s, m, cocoa, cocoa.nodes[0]), true, 'DNPR existence satisfies the token requirement without ownership');
});

for (const mercantilism of [false, true]) test('Human Trade: eligible Bots receive Power without a Merchant, never take human income rows (' + mercantilism + ')', () => {
    const P = contentTable(['england', 'france']), m = P.s.mats[0], bot = P.s.mats[1]; bot.bot = true; bot.botPower = 5; bot.botSpent = 0;
    for (const name of ['Bordeaux', 'Bourbon', 'Navarra']) {
        for (const mat of Object.values(P.s.mats)) mat.towns = mat.towns.filter(t => t.name !== name);
        m.towns.push({ name, area: P.get('EUGeography').province(name, P.s).area, size: 'small' });
    }
    if (mercantilism) m.ideas = ['DIP-IDEA-06'];
    m.monarch.dip = 5; P.s.tradeDeck = { draw: ['T13-2'], discard: [], setAside: [] };
    for (const row of P.s.trade.merchants[1]) row.node = null;
    const botDucats = bot.ducats;
    success(P.run({ t: 'trade' })); const r = success(P.run({ t: 'tradePay', card: 'T13-2', node: 'bordeaux' }));
    assert.equal(bot.botPower, 7 - Number(mercantilism)); assert.equal(bot.ducats, botDucats);
    assert.ok(r.result.log.data.rows.every(r => r.seat === 0)); assert.equal(P.s.trade.merchants[1][0].node, 'Bordeaux');
});

test('one Pirate shifts every human once, not an additional time for each occupied income row', () => {
    const P = contentTable(), T = P.get('EUTrade'), card = T.card('T08-1');
    const sheet = T.sheet(card, 'sevilla', { seats: [0, 1, 2], active: 0, primary: true, pirates: 1, expanded: false, order: [0, 1],
        piecesOf: () => ({ hasMerchant: () => true, ownsProvince: () => true, shipsFor: () => 5 }) });
    assert.deepEqual(plain(sheet.paid.map(r => r.row)), [1, 2]); assert.equal(sheet.paid.length, 2);
});

test('rendering Bot previews never advances chart cursors, changes the chosen chart or consumes server RNG', () => {
    for (const chart of ['naval', 'explore', 'focus', 'idea', 'unrest', 'convert', 'spy', 'colonize', 'military', 'diplomacy', 'papal']) {
        const P = contentTable(['castile', 'france']), m = P.s.mats[0];
        m.bot = true; m.botPower = 5; m.botSpent = 1; m.botChart = chart; P.s.bots[0] = { realm: m.id, level: 'normal' };
        const before = JSON.stringify(P.s);
        for (const seat of [0, 1, -1, 0]) P.View.build(P.s, seat);
        assert.equal(JSON.stringify(P.s), before, chart + ': all client/spectator views must be read-only');
    }
});

test('different numbers of view broadcasts produce the identical next Bot command and saved result', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0]; m.bot = true; m.botPower = 5; m.botSpent = 1; m.botChart = 'naval';
    P.s.bots[0] = { realm: m.id, level: 'normal' }; ships(P, 0, []);
    const Q = reload(P);
    for (let i = 0; i < 5; i++) for (const seat of [0, 1, -1]) P.View.build(P.s, seat);
    success(P.run({ t: 'botTurn' })); success(Q.run({ t: 'botTurn' }));
    assert.equal(JSON.stringify(P.s), JSON.stringify(Q.s));
    assert.ok(m.units.some(u => u.type === 'lightShip')); assert.equal(P.s.turn.seat, 0);
});

test('Bot step is disabled while a human answers its saved Trade decision', () => {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0];
    m.bot = true; m.botPower = 5; m.botChart = 'naval'; P.s.bots[0] = { realm: m.id, level: 'normal' };
    assert.equal(P.View.build(P.s, 1).bots.canStep, true);
    P.s.contentEvent = { version: 2, id: 'TEST:private-trade', title: 'Trade', source: 'scenario', actor: 0, tasks: [],
        memory: { root: {} }, rejected: {}, affected: [], steps: [], qseq: 0, question: null };
    P.get('scriptQuestion')(P.s, { who: 'france', scope: 'root', step: { op: 'choice' } }, 'choice', [{ id: 'no', label: 'No', steps: [] }]);
    assert.equal(P.View.build(P.s, 1).bots.canStep, false);
    assert.equal(P.View.build(P.s, 0).eventResolution.decision, undefined);
    reject(P, { t: 'botTurn' });
});
