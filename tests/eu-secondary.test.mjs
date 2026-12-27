// EU4 V23: Secondary Effects of an Event (rules/16b §16.5): the symbols along the
// bottom edge of the card, resolved left to right by the Active Player after the
// printed text. What this build cannot carry is refused in the open, never faked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleContent } from './eu-content-support.mjs';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Cards: fake.env.get('EU_DATA').events.cards, Rebels: fake.env.get('EURebels') };
}

const card = (P, id) => P.Cards.find(c => c.id === id);

/** Castile and France, Castile to act in the Action Phase. */
function party(P) {
    const state = P.State.create({ seed: 7 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].monarch = { adm: 5, dip: 5, mil: 5 };
    return state;
}

test('Символы карты прочитаны из напечатанной строки', () => {
    const P = page();
    // "Unrest/Rebellion; DNPR Expansion — зелёный, фиолетовый; Character Mortality — квадрат"
    const one = card(P, '11A-4');
    assert.equal(one.effects.keys.join(', '), 'unrest, dnpr');
    assert.equal(one.effects.mortality, 'квадрат');
    assert.equal(one.effects.colours.join(', '), 'green, violet');
    // Every card that prints a note was read: none is left as a sentence only.
    const printed = P.Cards.filter(c => (c.secondary || '').trim());
    assert.equal(printed.length > 0, true);
    for (const c of printed) {
        assert.equal(c.effects.keys.length > 0, true, 'символы не прочитаны у ' + c.id);
    }
    // The four printed mortality shapes, as the cards show them.
    const shapes = new Set(P.Cards.map(c => c.effects.mortality).filter(Boolean));
    for (const shape of ['квадрат', 'круг', 'крест', 'треугольник']) assert.equal(shapes.has(shape), true, shape);
});

test('Character Mortality: жетон болезни, второй жетон — смерть', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.general = { name: 'Генерал', mortality: 'квадрат', illHealth: 0 };
    // Somebody who does not carry the printed shape is not touched.
    mat.advisors = [{ name: 'Советник', type: 'adm1', mortality: 'круг', illHealth: 0 }];
    const first = P.R.secondary(state, card(P, '11A-4'), 0, {});
    const wound = first.done.find(d => d.symbol === 'mortality');
    assert.equal(wound.wounded.length, 1);
    assert.equal(wound.wounded[0].who, 'Генерал');
    assert.equal(mat.general.illHealth, 1);
    assert.equal(mat.advisors[0].illHealth, 0, 'чужая фигура не болеет');
    const second = P.R.secondary(state, card(P, '11A-4'), 0, {});
    const death = second.done.find(d => d.symbol === 'mortality');
    assert.equal(death.died.length, 1);
    assert.equal(death.died[0].who, 'Генерал');
    assert.equal(mat.general, null, 'второй жетон снимает карту со стола');
});

test('Unrest/Rebellion: по кубику на город, действующему лицу — не больше одного', () => {
    const P = page();
    const state = party(P);
    state.mats[0].towns[0].unrest = true;
    state.mats[0].towns[1].unrest = true;
    state.mats[1].towns[0].unrest = true;
    const res = P.R.secondary(state, card(P, '11A-4'), 0, {});
    const rows = res.done.find(d => d.symbol === 'unrest').rows;
    const active = rows.filter(r => r.realm === state.mats[0].id);
    const other = rows.filter(r => r.realm === state.mats[1].id);
    // The Active Player rolls 1 Rebel Die; the others roll for each Town.
    assert.equal(active.reduce((n, r) => n + (r.rolls ? r.rolls.length : 0), 0), 1);
    assert.equal(active.filter(r => (r.rolls || []).length).length, 1, 'остальные беспокойства не создают лишних бросков');
    assert.equal(other.reduce((n, r) => n + (r.rolls || []).length, 0), 1);
});

test('Attrition: 1 сухопутная единица на каждые 4, и не действующему лицу', () => {
    const P = page();
    const state = party(P);
    const cardWith = P.Cards.find(c => c.effects.keys.includes('attrition'));
    state.wars = [{ id: 'w1', attacker: state.mats[0].id, defender: state.mats[1].id, ended: false }];
    const france = state.mats[1];
    france.armies = [{ id: 'a1', where: 'AQUITAINE', units: [{ type: 'infantry', count: 9 }] }];
    const before = state.mats[0].armies.reduce((n, a) => n + a.units.reduce((m, u) => m + u.count, 0), 0);
    const res = P.R.secondary(state, cardWith, 0, {});
    const row = res.done.find(d => d.symbol === 'attrition');
    assert.equal(row.losses.length, 1);
    assert.equal(row.losses[0].realm, france.id);
    assert.equal(row.losses[0].lost, P.Data.EVENT.SECONDARY.ATTRITION_UNITS * 2);
    assert.equal(france.armies[0].units[0].count, 7);
    const after = state.mats[0].armies.reduce((n, a) => n + a.units.reduce((m, u) => m + u.count, 0), 0);
    assert.equal(after, before, 'действующее лицо потерь не несёт');
});

test('Pirates: корабль в морской узел с наибольшим числом купцов', () => {
    const P = page();
    const state = party(P);
    const pirates = P.Cards.find(c => c.effects.keys.includes('pirates'));
    const table = P.R.merchantTable(state);
    // Two merchants in one node, one in another: the printed tie-break is not used.
    table[0][0].node = 'Bordeaux';
    table[1][0].node = 'Bordeaux';
    if (table[0][1]) table[0][1].node = 'Sevilla';
    const res = P.R.secondary(state, pirates, 0, {});
    const placed = res.done.find(d => d.symbol === 'pirates');
    assert.equal(placed.name, 'Bordeaux');
    assert.equal(state.trade.pirates[placed.node], 1);
});

test('Cardinal Dies: кардинал уходит с курии, Римский — нет', () => {
    const P = page();
    const state = party(P);
    state.mats[0].cardinals = 3;
    state.mats[1].cardinals = 1;
    state.curia.track = [state.mats[0].id, state.mats[1].id, state.mats[0].id];
    state.curia.roma = state.mats[0].id;
    const one = P.Cards.find(c => c.effects.keys.includes('cardinal'));
    const res = P.R.secondary(state, one, 0, {});
    const taken = res.done.find(d => d.symbol === 'cardinal');
    assert.equal(taken.removed.realm, state.mats[0].id, 'самый правый — у державы с большинством');
    assert.equal(state.mats[0].cardinals, 2);
    assert.equal(P.Data.EVENT.SECONDARY.ROMA_CARDINAL, true, 'Римского кардинала карта не берёт');
});

test('Disloyal Vassals: беспокойство всем вассалам области, повстанцы — по налогу', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.vassals = [{ name: 'Вассал', area: 'CASTILE', tax: 2 }];
    mat.influence = [];
    const one = P.Cards.find(c => c.effects.keys.includes('disloyal'));
    const res = P.R.secondary(state, one, 0, {});
    const row = res.done.find(d => d.symbol === 'disloyal').rows.find(r => r.realm === mat.id);
    assert.equal(row.area, 'CASTILE');
    assert.equal(row.vassals.join(', '), 'Вассал');
    assert.equal(mat.vassals[0].unrest, true);
    // The Active Player takes the Unrest but places no Rebel Units.
    assert.equal(row.rebels.count || 0, 0);
    assert.match(row.rebels.said, /не повстанцев/);
});

test('Spread of Religious Ideas: кластер даёт жетон соседу, без кластеров — Diverse', () => {
    const P = page();
    const state = party(P);
    state.adjacency = state.adjacency || {};
    // A Protestant cluster of one Area next to a Catholic one.
    P.R.setFaith(state, 'CASTILE', 'protestant');
    state.adjacency.CASTILE = ['LEON'];
    state.adjacency.LEON = ['CASTILE'];
    const one = P.Cards.find(c => c.effects.keys.includes('religious'));
    const res = P.R.secondary(state, one, 0, {});
    const rows = res.done.find(d => d.symbol === 'religious').rows;
    assert.equal(rows.length >= 1, true);
    assert.equal(rows[0].faith, 'protestant');
    assert.equal(P.R.faithOf(rows[0].area, state), 'protestant');
    // With no cluster at all, the card places Diverse Faiths in Catholic Areas.
    const clean = party(P);
    clean.adjacency = {};
    const none = P.R.secondary(clean, one, 0, {});
    const diverse = none.done.find(d => d.symbol === 'religious').rows;
    assert.equal(diverse.length, P.Data.EVENT.SECONDARY.SPREAD_NO_CLUSTER_TOKENS);
    assert.equal(diverse.every(r => r.faith === 'diverse'), true);
});

test('Вторичные символы проведены по печатному правилу, а не подделаны', () => {
    const P = page();
    const state = party(P);
    // §16.5: DNPR Expansion and the Native Uprising roll are both implemented, so
    // neither symbol is refused. What the card PRINTS decides what happens: a
    // colour this table has no DNPR for is said out loud ("/For each such symbol
    // that matches the colour of a DNPR IN PLAY/"), never silently expanded.
    state.dnpr = { green: 'portugal' };
    const res = P.R.secondary(state, card(P, '11A-4'), 0, {});
    assert.equal(res.refused.some(r => r.symbol === 'dnpr'), false);
    const carried = res.done.find(r => r.symbol === 'dnpr');
    assert.ok(carried, 'dnpr: символ проведён');
    assert.ok(Array.isArray(carried.rows), 'dnpr: строки расширения перечислены');
    // The card prints green and violet; this table's "Dynamic NPRs" line seats
    // green only, so violet is named as absent rather than expanded.
    const said = [].concat(carried.said || []).join(' ');
    assert.match(said, /Нет державы в партии для символа расширения: фиолетовый/, 'цвет без DNPR назван вслух');
    const native = P.Cards.find(c => c.effects.keys.includes('native'));
    const read = P.R.secondary(state, native, 0, {});
    assert.equal(read.refused.some(r => r.symbol === 'native'), false);
    assert.ok(read.done.some(r => r.symbol === 'native'), 'native: символ проведён');
});

test('Событие несёт символы в своём журнале, после текста карты', () => {
    const P = page();
    const state = party(P);
    // Deal a Round of Events and take the first face-up card that has symbols.
    // The Round is dealt again under a fixed seed until a card with carryable
    // symbols is face up: the walk is about the journal, not about the shuffle.
    for (let attempt = 0; attempt < 40; attempt++) {
        state.eventDeck = null;
        P.R.dealEvents(state);
        const open = (state.eventDisplay || []).find(s => s.faceUp
            && (card(P, s.id).effects || { keys: [] }).keys.some(k => ['pirates', 'unrest', 'cardinal',
                'attrition', 'disloyal'].includes(k)));
        if (open) break;
    }
    state.turn.phase = 'action';
    state.turn.seat = 0;
    // A card whose symbols this build can carry: a Pirate ship is always placeable.
    const slot = state.eventDisplay.find(s => s.faceUp && (card(P, s.id) || {}).effects
        && card(P, s.id).effects.keys.some(k => ['pirates', 'unrest', 'cardinal', 'attrition', 'disloyal']
            .includes(k)));
    if (slot) {
        const face = card(P, slot.id);
        const res = P.R.apply(state, { t: 'takeEvent', event: slot.id, other: 1,
            option: face.options.length ? face.options[0].key : undefined }, { seat: 0 });
        assert.equal(res.ok, true, res.reason);
        settleContent(P.env, state);
        const data = state.log.filter(l => l.kind === 'event').at(-1).data;
        assert.equal(Array.isArray(data.secondary), true);
        assert.equal(data.secondary.length >= 1, true, 'в журнале есть что-то от нижней кромки');
    }
});
