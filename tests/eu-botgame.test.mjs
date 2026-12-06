// EU4: a game of bots from S2-01's own six seats (tools/eu-botgame.mjs). The
// bots take their Turns, Phases and Collects through the engine's own commands;
// a refusal is a bug in the chart or the table, and fails here with its reason.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { playOne } from '../tools/eu-botgame.mjs';

test('боты S2-01: первые шаги партии идут без отказов схемы (место 0–5, сид 7)', () => {
    const out = playOne(7, { scenario: 'S2-01', limit: 240 });
    assert.equal(out.why, undefined, out.why);
    assert.equal(out.steps, 240, 'партия дошла до лимита шагов, без тупика');
    assert.equal(out.phase, 'play');
});

test('боты S2-01: полная партия доходит до подсчёта (phase over), сид 3', { timeout: 600000 }, () => {
    const out = playOne(3, { scenario: 'S2-01' });
    assert.equal(out.why, undefined, out.why);
    assert.equal(out.ok, true, 'партия закончена');
    assert.equal(out.phase, 'over');
    assert.ok(out.reason, 'причина окончания названа');
    assert.ok(Array.isArray(out.winners) && out.winners.length >= 1, 'победитель назван');
    assert.equal(out.standing.length, 6, 'шесть держав в подсчёте');
});
