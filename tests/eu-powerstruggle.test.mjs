// EU4: Power Struggles — rules/17 §17.4 (the deck, activation, Battleground Areas,
// scoring) and rules/16b §16.5 (the Event symbol that activates one). The cards are
// the extracted sheet (data/powerstruggles.json); nothing here invents a number.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Geo: fake.env.get('EUGeography'), State: fake.env.get('EUState'),
        All: fake.env.get('EU_DATA') };
}

/** A started six-seat party in the Action Phase. */
function party(P) {
    const state = P.State.create({ seed: 5 });
    for (let i = 0; i < 6; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false,
            host: i === 0, connected: true });
    }
    const realms = ['ottomans', 'france', 'castile', 'england', 'austria', 'poland'];
    for (const [seat, realm] of realms.entries()) {
        P.R.apply(state, { t: 'pickRealm', realm }, { seat });
        P.R.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.R.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    for (const mat of Object.values(state.mats)) {
        mat.monarch = { adm: 9, dip: 9, mil: 9 };
        mat.hasTakenTurn = false;
    }
    return state;
}

test('§17.4 the sheet is extracted with its Battleground Areas and criteria', () => {
    const P = page();
    // §17.4 has TWO printed decks that number their cards independently: the Deluxe
    // add-on's six (`PS-*`, dd-power-struggles.md) and the base sheet's ten
    // (`PSB-*`, power-struggles-fronts.md). Both are in the book, so both are here.
    const cards = P.All.powerstruggles.cards;
    const deluxe = cards.filter(c => /^PS-\d+$/.test(c.id));
    const base = cards.filter(c => /^PSB-\d+$/.test(c.id));
    assert.equal(deluxe.length, 6, 'the Deluxe sheet prints six cards');
    assert.equal(base.length, 10, 'the base sheet prints ten cards');
    const byId = Object.fromEntries(cards.map(c => [c.id, c]));
    // A Sea-Zone Battleground: the card names Zones, and the map has them as Zones.
    for (const zone of ['WESTERN MEDITERRANEAN', 'CENTRAL MEDITERRANEAN', 'GULF OF LION']) {
        assert.ok(byId['PS-1'].battleground.includes(zone), 'PS-1 names ' + zone);
        assert.ok(P.Geo.sea(zone), zone + ' is a Sea Zone of the map');
    }
    // A Land-Area Battleground, with the card's own abbreviation resolved by the map.
    assert.ok(byId['PS-2'].battleground.includes('POMERANIA'));
    // The card abbreviates ("C. ITALY") and the shipped sentence keeps it; the
    // board resolves it at activation, which the activation test below reads.
    assert.ok(/C\. ITALY/.test(byId['PS-3'].battlegroundRaw), 'PS-3 prints C. ITALY');
    for (const id of Object.keys(byId)) {
        assert.ok((byId[id].criteria || []).length >= 1, id + ' prints its criteria');
        assert.ok(byId[id].battlegroundRaw, id + ' keeps the printed sentence');
    }
});

test('§17.4 a deck dealt on first use: Upcoming is the top card', () => {
    const P = page();
    const state = party(P);
    assert.equal(state.powerStruggles.draw.length, 0, 'nothing is dealt before it is used');
    const first = P.R.apply(state, { t: 'activatePowerStruggle', card: 'PS-1' }, { seat: 0 });
    assert.equal(first.ok, true, first.reason);
    assert.equal(state.powerStruggles.active.join(','), 'PS-1', 'the card moved to Active');
    // Both printed decks are in the book (6 Deluxe + 10 base), so the pile after
    // the first card is every OTHER card, and the next one in it is Upcoming.
    const total = P.All.powerstruggles.cards.length;
    assert.equal(state.powerStruggles.draw.length, total - 1, 'the rest of the deck is the pile');
    assert.equal(state.powerStruggles.draw[0], state.powerStruggles.upcoming,
        'Upcoming is the top card of the pile');
    assert.notEqual(state.powerStruggles.upcoming, 'PS-1', 'the active card left the pile');
    // The Areas the card prints are marked on the board — a Sea Zone is one.
    assert.equal(state.battleground.slice().sort().join(','),
        'CENTRAL MEDITERRANEAN,GULF OF LION,WESTERN MEDITERRANEAN');
});

test('§17.4 the Upcoming card is the one the symbol activates', () => {
    const P = page();
    const state = party(P);
    P.R.apply(state, { t: 'activatePowerStruggle', card: 'PS-1' }, { seat: 0 });
    const next = P.R.apply(state, { t: 'activatePowerStruggle' }, { seat: 0 });
    assert.equal(next.ok, true, next.reason);
    assert.equal(state.powerStruggles.active.join(','), 'PS-1,PS-2');
    assert.equal(state.powerStruggles.upcoming, 'PS-3');
    // Both cards' Areas are on the board at once.
    assert.ok(state.battleground.includes('POMERANIA'));
    assert.ok(state.battleground.includes('WESTERN MEDITERRANEAN'));
});

test('§17.4 Step E scores the Battleground Areas and discards the card', () => {
    const P = page();
    const state = party(P);
    // PS-3 names AUSTRIA, and the Austrian seat holds Wien there.
    P.R.apply(state, { t: 'activatePowerStruggle', card: 'PS-3' }, { seat: 0 });
    const austria = state.mats[4];
    const before = austria.prestige || 0;
    // The printed Tax Value of every Province Austria holds in the Areas the card
    // names, counted per Area — the same two numbers §17.4 prints.
    const areas = ['RHINELAND', 'WESTPHALIA', 'BOHEMIA', 'AUSTRIA', 'ROYAL HUNGARY',
        'CROATIA & BOSNIA', 'LOMBARDY', 'CENTRAL ITALY'];
    const taxOf = area => P.R.landOf(state, austria)
        .filter(p => String(p.area).toUpperCase() === area)
        .reduce((sum, p) => {
            const row = P.Geo.province(p.name);
            return sum + (row ? (row.tax || (row.size === 'large' ? 2 : 1)) : 1);
        }, 0);
    const tax = areas.reduce((sum, area) => sum + taxOf(area), 0);
    const alone = areas.filter(area => taxOf(area) > 0).length;
    assert.ok(tax > 0, 'Austria holds Towns in the Areas the card names');
    state.turn.phase = 'income';
    state.turn.step = 'collected';
    const scored = P.R.apply(state, { t: 'scorePrestige' }, { seat: 0 });
    assert.equal(scored.ok, true, scored.reason);
    // 1 per Tax Value in AUSTRIA, plus 1 for being alone with Towns there.
    assert.ok((austria.prestige || 0) > before, 'the Austrian seat scored Prestige');
    assert.equal((austria.prestige || 0) - before, tax + alone * P.Data.POWER_STRUGGLE.SOLE_PRESENCE,
        'one Prestige per Tax Value, one more for each Area where it alone has Towns');
    assert.equal(state.powerStruggles.active.length, 0, 'the Active card is gone');
    assert.equal(state.powerStruggles.discard.join(','), 'PS-3', 'and it went to the discard pile');
    assert.equal(state.battleground.length, 0, 'the Battleground tokens came off the board');
});

test('§17.4 a Battleground Area of the Upcoming card also lowers a Claim to 1', () => {
    const P = page();
    const state = party(P);
    const austria = state.mats[4];
    // LOMBARDY is an Area next to the Austrian land (VENETIA touches it).
    state.turn.seat = 4;
    const plain = P.R.apply(state, { t: 'fabricateClaims', area: 'LOMBARDY', count: 2 }, { seat: 4 });
    assert.equal(plain.ok, true, plain.reason);
    assert.equal(plain.result.log.data.each, P.Data.FABRICATE.DIP_PER_CLAIM);
    // Now PS-3 sits Upcoming: its Battleground Areas cost 1 Diplomatic Power a Claim.
    state.powerStruggles = { draw: ['PS-3', 'PS-6'], active: [], upcoming: 'PS-3',
        discard: [], dealt: true };
    austria.claims = [];
    austria.monarch.dip = 9;
    austria.hasTakenTurn = false;
    state.turn.seat = 4;
    const cheap = P.R.apply(state, { t: 'fabricateClaims', area: 'LOMBARDY', count: 2 }, { seat: 4 });
    assert.equal(cheap.ok, true, cheap.reason);
    assert.equal(cheap.result.log.data.each, P.Data.POWER_STRUGGLE.CLAIM_DIP_COST);
    assert.equal(cheap.result.log.data.dip, 2 * P.Data.POWER_STRUGGLE.CLAIM_DIP_COST);
    assert.equal(cheap.result.log.data.battleground, true);
});

test('§17.4 an Active card\'s Areas lower the Claims too, and the rule is card-wide', () => {
    const P = page();
    const state = party(P);
    state.powerStruggles = { draw: ['PS-6'], active: ['PS-3'], upcoming: 'PS-6',
        discard: [], dealt: true };
    state.battleground = ['LOMBARDY'];
    const austria = state.mats[4];
    austria.claims = [];
    austria.monarch.dip = 9;
    austria.hasTakenTurn = false;
    state.turn.seat = 4;
    const cheap = P.R.apply(state, { t: 'fabricateClaims', area: 'LOMBARDY' }, { seat: 4 });
    assert.equal(cheap.ok, true, cheap.reason);
    assert.equal(cheap.result.log.data.each, P.Data.POWER_STRUGGLE.CLAIM_DIP_COST);
});

test('S2-01 называет свой порядок картами базовой колоды, и он уважается', () => {
    const P = page();
    const sc = P.All.scenarios.scenarios.find(s => s.id === 'S2-01');
    // "1. The Italian Wars, 2. Struggle for the Balkans, 3. Thirty Years' War,
    // 4. War of Spanish Succession, 5. Seven Years' War, 6. Napoleonic Wars"
    assert.deepEqual([...sc.powerStruggles], ['The Italian Wars', 'Struggle for the Balkans',
        "Thirty Years' War", 'War of Spanish Succession', "Seven Years' War", 'Napoleonic Wars']);
    const state = P.State.create({ seed: 21, scenario: 'S2-01' });
    sc.realms.forEach((rid, i) => state.seats.push(
        { seat: i, name: rid, realm: rid, ready: true, host: i === 0, connected: true }));
    for (const seat of state.seats) {
        const pick = P.R.missionChoiceOf(state, seat.seat);
        P.R.apply(state, { t: 'pickMissions', ids: pick.options.slice(0, 2).map(m => m.id) },
            { seat: seat.seat });
    }
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    // §17.4: the deck is dealt on first use, so the page's order shows itself in
    // the first activation. "The Italian Wars" must not resolve to PS-4, whose
    // number collides with it in the OTHER printed deck.
    const byId = Object.fromEntries(P.All.powerstruggles.cards.map(c => [c.id, c]));
    const first = P.R.apply(state, { t: 'activatePowerStruggle' }, { seat: 0 });
    assert.equal(first.ok, true, first.reason);
    assert.equal(first.result.log.data.active, 'PSB-4');
    assert.equal(first.result.log.data.title, 'The Italian Wars');
    assert.ok(first.result.log.data.areas.includes('LOMBARDY'));
    // The rest of the pile follows the page, in the page's words, all from the base
    // deck; every other printed card keeps its place behind them.
    // The card prints a curly apostrophe ("Thirty Years’ War"), the page a straight
    // one: the same title, compared as text rather than bytes.
    const flat = t => String(t).replace(/[’']/g, "'");
    assert.deepEqual([...state.powerStruggles.draw.slice(0, 5)].map(id => flat(byId[id].title)),
        [...sc.powerStruggles].slice(1).map(flat));
    assert.ok(state.powerStruggles.draw.slice(0, 5).every(id => /^PSB-/.test(id)),
        'остаток порядка — карты базовой колоды');
    assert.equal(state.powerStruggles.draw.length, P.All.powerstruggles.cards.length - 1,
        'ни одна печатная карта не потеряна');
});

test('public view exposes face-up struggles and scenario markers without the draw pile', () => {
    const P = page();
    const state = party(P);
    const result = P.R.apply(state, { t: 'activatePowerStruggle', card: 'PS-1' }, { seat: 0 });
    assert.equal(result.ok, true, result.reason);
    state.battlegroundProvinces = ['Roma'];
    state.extraElectorAreas = ['BAVARIA & SWABIA'];
    const view = P.View.build(state, 0);
    assert.equal(view.powerStruggles.active.join(','), 'PS-1');
    assert.equal(view.powerStruggles.upcoming, state.powerStruggles.upcoming);
    assert.equal('draw' in view.powerStruggles, false);
    assert.equal(view.battleground.join(','), state.battleground.join(','));
    assert.equal(view.battlegroundProvinces.join(','), 'Roma');
    assert.equal(view.hre.extraElectorAreas.join(','), 'BAVARIA & SWABIA');
    view.battleground.push('changed');
    view.powerStruggles.active.push('changed');
    assert.equal(state.battleground.includes('changed'), false);
    assert.equal(state.powerStruggles.active.includes('changed'), false);
});

test('DD Mission headings specify two picks without replacing printed suggested decks', () => {
    const P = page();
    const scenarios = P.All.scenarios.scenarios;
    for (const id of ['S4-01', 'S4-02', 'S4-09', 'S4-10']) {
        assert.equal(scenarios.find(s => s.id === id).missions.picks, 2, id);
    }
    const s = scenarios.find(s => s.id === 'S4-05');
    assert.equal(s.missions.printed.brandenburg.join(','), '1C,1E,1F');
});
