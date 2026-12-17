// Defying Destiny Event decks: the scripted vocabulary added for Book IV.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { beginEvent, contentTable, finishChoices } from './eu-content-support.mjs';

const CONTENT = fs.readFileSync(new URL('../tools/eu-event-content.mjs', import.meta.url), 'utf8');
const DD_IDS = [...CONTENT.slice(CONTENT.indexOf('// Scenario Book IV')).matchAll(/^card\('([^']+)'/gm)].map(m => m[1]);

test('DD: every transcribed Event carries a version-2 program in the data', () => {
    const P = contentTable(['austria']);
    const cards = P.get('EU_DATA').events.cards;
    assert.ok(DD_IDS.length >= 130, 'DD scripts: ' + DD_IDS.length);
    for (const id of DD_IDS) {
        const card = cards.find(c => c.id === id);
        assert.ok(card, 'card in data: ' + id);
        assert.equal(card.program?.version, 2, 'program of ' + id);
    }
});

test('DD: every scripted Event resolves for both options with a plain table', () => {
    // The automatic answers take the first legal target of each decision; a
    // mandatory Declare War that needs an action command is the only stop.
    const stops = [];
    for (const id of DD_IDS) for (const option of ['A', 'B']) {
        const P = contentTable(['austria', 'france', 'castile'], 'S4-01');
        P.s.turn.age = Number(id[0]) || 1;
        P.s.eventDisplay = [{ id, faceUp: true, ducats: 2 }]; P.s.eventDeck = { age: P.s.turn.age, draw: [], discard: [] };
        const r = P.run({ t: 'takeEvent', event: id, option }, 0);
        if (!r.ok) { assert.match(r.reason, /вариант/, id + option + ': ' + r.reason); continue; }
        try { finishChoices(P, (q, d) => d.variants.find(v => !['no', 'decline'].includes(v.id))?.id); }
        catch (e) {
            const q = P.s.contentEvent?.question;
            if (q?.task?.step?.op === 'action' && q.task.step.mandatory) { stops.push(id + option); continue; }
            throw new Error(id + option + ': ' + e.message);
        }
    }
    assert.deepEqual(stops, ['125-2A', '322-1B', '425-2B']);
});

test('DD 135-2: a Trade Action that ignores Pirates counts them as Trade Power', () => {
    const P = contentTable(['genoa', 'france'], 'S4-01');
    const trade = P.get('EUTrade'), node = trade.nodes().find(n => n.id === 'genoa');
    const card = trade.deck().find(c => c.nodes.some(n => n.id === 'genoa'));
    P.s.trade = { seat: null, cards: [], merchants: {}, pirates: { genoa: 2 } };
    P.s.contentEvent = { actor: 0, id: '135-2', memory: { root: {} }, executing: { action: 'trade', seat: 0, spec: { action: 'trade', ignorePirates: true } } };
    const sheet = P.R.tradeSheet(P.s, card, 'genoa', { active: 0, placeMerchant: 0, seats: [0] });
    const mine = sheet.table.find(e => e.seat === 0);
    assert.ok(mine, 'Genoa competes in its own node');
    assert.equal(mine.row, mine.qualified, 'the Pirates do not shift the row down');
    const plain = P.R.tradeSheet({ ...P.s, contentEvent: null }, card, 'genoa', { active: 0, placeMerchant: 0, seats: [0] });
    assert.equal(mine.power, plain.table[0].power + 2, 'each Pirate is one Trade Power');
    assert.ok(node.maritime);
});

test('DD 368B: granted extra Trade Power applies to the named nodes only', () => {
    const P = contentTable(['muscovy', 'france'], 'S4-01');
    const trade = P.get('EUTrade');
    const card = trade.deck().find(c => c.nodes.some(n => n.id === 'astrakhan'));
    const read = spec => {
        P.s.contentEvent = spec ? { actor: 0, id: '368B', memory: { root: {} }, executing: { action: 'trade', seat: 0, spec } } : null;
        return P.R.tradeSheet(P.s, card, 'astrakhan', { active: 0, placeMerchant: 0, seats: [0], primary: true }).table[0].power;
    };
    const base = read(null);
    assert.equal(read({ action: 'trade', bonusNodes: ['Astrakhan', 'Black Sea', 'Indian Ocean'], bonusPower: 2 }), base + 2);
    assert.equal(read({ action: 'trade', bonusNodes: ['Genoa'], bonusPower: 2 }), base);
});

test('DD 462B: an Event White Peace ends the War without a Truce when printed', () => {
    const P = contentTable(['austria', 'france'], 'S4-01');
    P.s.wars = [{ id: 'w1', attacker: 'austria', defender: 'france', ended: false, allies: [], started: { age: 1, round: 1 } }];
    P.s.mats[0].monarch.dip = 3;
    P.s.contentEvent = { actor: 0, id: '462B', memory: { root: {} }, steps: [], affected: [], rejected: {}, qseq: 0, tasks: [] };
    const task = { who: 'austria', scope: 'root', step: { op: 'endWarWhitePeace', realm: 'france', keepBoard: true, noTruce: true } };
    P.get('scriptDdEffect')(P.s, task);
    assert.equal(P.s.wars.some(w => !w.ended && [w.attacker, w.defender].includes('france')), false, 'the War is over');
    assert.equal((P.s.truces || []).some(t => [t.a, t.b].includes('austria') && [t.a, t.b].includes('france')), false, 'no Truce was laid');
});

test('DD: a Mercenary Leader card may crown the Leader or appoint the General', () => {
    const P = contentTable(['austria', 'france'], 'S4-01');
    const card = P.get('EU_DATA').events.cards.find(c => c.id === '369B');
    assert.ok(card.ruler, '369B prints a Leader portrait');
    beginEvent(P, '369B', 'B');
    finishChoices(P, (q, d) => d.variants.find(v => !['no', 'decline'].includes(v.id))?.id);
    assert.equal(P.s.mats[0].general?.name, card.ruler.name, 'option B appoints the printed General');
    const P2 = contentTable(['austria', 'france'], 'S4-01');
    P2.s.mats[0].monarch.mil = 0;
    beginEvent(P2, '369B', 'A');
    finishChoices(P2, (q, d) => d.variants.find(v => !['no', 'decline'].includes(v.id))?.id);
    assert.ok(P2.s.mats[0].monarch.mil >= 2, 'option A pays the printed Power');
});

test('DD 12A-3: Claims cleared by the Treaty pay their owners Diplomatic Power', () => {
    const P = contentTable(['castile', 'portugal'], 'S4-01');
    P.s.mats[1].claims = ['ANDALUCIA']; P.s.mats[1].monarch.dip = 1;
    P.s.contentEvent = { actor: 0, id: '12A-3', memory: { root: {} }, steps: [], affected: [], rejected: {}, qseq: 0, tasks: [] };
    const task = { who: 'castile', scope: 'root', step: { op: 'clearClaimsOf', areas: ['ANDALUCIA'], dipPerClaim: 1 } };
    P.get('scriptSpecialEffect')(P.s, task);
    assert.deepEqual(P.s.mats[1].claims, []);
    assert.equal(P.s.contentEvent.tasks.length, 1, 'the payment is queued for the owner');
    assert.equal(P.s.contentEvent.memory.root.claimsRemoved, 1);
});
