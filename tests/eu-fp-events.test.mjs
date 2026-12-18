// Flavor Pack 1 (Britannia) and 2 (Holy Roman Empire): the swapped-in Event
// cards of the Scenario variants resolve at the table for both options.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { beginEvent, contentTable, finishChoices } from './eu-content-support.mjs';

const CONTENT = fs.readFileSync(new URL('../tools/eu-event-content.mjs', import.meta.url), 'utf8');
const FP_IDS = [...CONTENT.slice(CONTENT.indexOf('// --- Flavor Pack 1: Britannia')).matchAll(/^card\('([^']+)'/gm)].map(m => m[1]);

test('FP: the eighteen Flavor Pack cards are transcribed, scripted and realm-tagged', () => {
    const cards = contentTable(['austria']).get('EU_DATA').events.cards;
    assert.deepEqual(FP_IDS.sort(), ['101-3', '101-4', '103-3', '103-4', '180B', '181B', '201-3', '203-4', '280B', '281B', '301-3', '303-3', '380B', '381B', '401-3', '403-4', '480B', '481B']);
    for (const id of FP_IDS) {
        const card = cards.find(c => c.id === id);
        assert.ok(card, 'card in data: ' + id);
        assert.equal(card.program?.version, 2, 'program of ' + id);
        assert.equal(card.options.length, 2, 'two options on ' + id);
        if (/^\d0[13]-\d$/.test(id)) assert.equal(card.realm, id.startsWith('10') || id.startsWith('20') || id.startsWith('30') || id.startsWith('40') ? (id[2] === '1' ? 'austria' : 'england') : '', id);
    }
    assert.equal(cards.find(c => c.id === '280B').ruler?.kind, 'leader');
    assert.equal(cards.find(c => c.id === '303-3').ruler?.name, 'Oliver Cromwell');
});

test('FP: every Flavor Pack Event resolves for both options with England and Austria seated', () => {
    const stops = [];
    for (const id of FP_IDS) for (const option of ['A', 'B']) {
        const P = contentTable(['austria', 'england', 'france'], 'S4-01');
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
        assert.ok(!P.s.contentEvent, id + option + ' finished');
    }
    assert.deepEqual(stops, []);
});
