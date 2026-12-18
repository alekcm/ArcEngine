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

test('боты S2-01: полная партия доходит до подсчёта (phase over), сид 3', { timeout: 240000 }, () => {
    const out = playOne(3, { scenario: 'S2-01' });
    assert.equal(out.why, undefined, out.why);
    assert.equal(out.ok, true, 'партия закончена');
    assert.equal(out.phase, 'over');
    assert.ok(out.reason, 'причина окончания названа');
    assert.ok(Array.isArray(out.winners) && out.winners.length >= 1, 'победитель назван');
    assert.equal(out.standing.length, 6, 'шесть держав в подсчёте');
});

test('харнесс бота: сценарий с выбором стартовой пары (S1-02) стартует, а не падает', () => {
    // S1-02 seats the Dutch, whose card prints three alternative Province pairs:
    // the lobby needs the pick before `start` (DEBT-SETUP-1), so the harness
    // picks one exactly as a player would. It used to throw here.
    const out = playOne(7, { scenario: 'S1-02', limit: 40 });
    assert.equal(out.why, undefined, out.why);
    assert.equal(out.steps, 40, 'партия идёт, а не падает на старте');
});

// Scenarios whose bot tables used to refuse a chart step mid-game (sweep, seed 5):
// S2-04 claim on a Core'd Area, S1-02/S3-01 a granted alliance named `alliance`,
// S2-07 a Covert Action outside a War, S4-02/S4-04 passing before the variant's
// two Events, S3-08 an expansion card swapped into a printed deck.
for (const [id, seed, limit] of [['S2-04', 7, 200], ['S1-02', 5, 160], ['S3-01', 5, 200], ['S2-07', 5, 180], ['S4-02', 5, 60], ['S4-04', 5, 200], ['S3-08', 5, 200]]) {
    test(`боты ${id}: ${limit} шагов партии без отказов схемы (сид ${seed})`, { timeout: 240000 }, () => {
        const out = playOne(seed, { scenario: id, limit });
        assert.equal(out.why, undefined, out.why);
    });
}
