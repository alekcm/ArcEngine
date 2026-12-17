// trade.test.mjs — Redux 14.7: Trade lets crew in the same Room exchange Items and Heavy Objects,
// with the receiver's consent and the carrying limits checked afterwards.
// Run: node --test nemesis/tools/trade.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, next, run } from '../shared/engine/core.mjs';
import { heavyCount, handLimit } from '../shared/engine/core.mjs';

function fresh() {
    const s = createGame({ seed: 'trade-2026', draft: false,
        players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.phase = 'player'; s.fx = [];
    const [a, b] = s.players;
    a.room = '002'; b.room = '002';
    a.status = 'active'; b.status = 'active';
    s.activePlayer = a.id; s.actionsLeft = 2;
    return s;
}
function inst(s, item) { return { uid: 'tr' + (++s.itemSeq), item, broken: false }; }
function act(s, step) { s.prompt = null; s.queue = []; next(s, step); run(s); }
function answerPrompt(s, value) {
    assert.ok(s.prompt, 'expected a prompt');
    assert.equal(answer(s, s.prompt.player, s.prompt.id, value), true);
    run(s);
}

test('TRADE-01: a one-way hand-over needs the receiver\'s consent and moves the card', () => {
    const s = fresh(), [a, b] = s.players;
    a.items = [inst(s, 'medkit')];
    b.items = [];
    act(s, { op: 'trade.start', player: a.id, then: { op: 'turn.choose' } });
    const choice = s.prompt.options.find(o => o.item === 'medkit');
    answerPrompt(s, choice.id);
    assert.equal(s.prompt.player, b.id, 'the receiver answers the transfer');
    assert.match(s.prompt.title, /Принять/);
    answerPrompt(s, 'yes');
    // The receiver owns nothing, so there is nothing to hand back and the transfer is already done.
    assert.doesNotMatch(s.prompt.title || '', /взамен/);
    assert.equal(a.items.length, 0); assert.equal(b.items.some(i => i.item === 'medkit'), true);
    assert.match(s.log.at(-1).text, /передаёт/);
});

test('TRADE-02: the receiver can hand one thing back — an exchange, not only a gift', () => {
    const s = fresh(), [a, b] = s.players;
    a.items = [inst(s, 'medkit')];
    b.items = [inst(s, 'tools')];
    act(s, { op: 'trade.start', player: a.id, then: { op: 'turn.choose' } });
    answerPrompt(s, s.prompt.options.find(o => o.item === 'medkit').id);
    answerPrompt(s, 'yes');
    assert.equal(s.prompt.player, b.id);
    assert.match(s.prompt.title, /взамен/);
    answerPrompt(s, s.prompt.options.find(o => o.item === 'tools').id);
    assert.equal(a.items.some(i => i.item === 'tools'), true, 'the soldier got the tools');
    assert.equal(a.items.some(i => i.item === 'medkit'), false);
    assert.equal(b.items.some(i => i.item === 'medkit'), true);
    assert.equal(b.items.some(i => i.item === 'tools'), false);
});

test('TRADE-03: a Heavy Object can be swapped for an Item, and a refusal moves nothing', () => {
    const s = fresh(), [a, b] = s.players;
    a.heavy = [{ type: 'corpse' }];
    b.items = [inst(s, 'energyCharge')];
    act(s, { op: 'trade.start', player: a.id, then: { op: 'turn.choose' } });
    const corpse = s.prompt.options.find(o => /Труп/.test(o.label));
    assert.ok(corpse, 'the corpse is offered as a heavy object');
    answerPrompt(s, corpse.id);
    answerPrompt(s, 'no');
    assert.equal(a.heavy.length, 1, 'refusal keeps the corpse');
    assert.equal(b.items.length, 1);
    assert.equal(s.log.at(-1).text, 'Передача отклонена.');
    act(s, { op: 'trade.start', player: a.id, then: { op: 'turn.choose' } });
    answerPrompt(s, s.prompt.options.find(o => /Труп/.test(o.label)).id);
    answerPrompt(s, 'yes');
    answerPrompt(s, s.prompt.options.find(o => o.item === 'energyCharge').id);
    assert.equal(b.heavy.length, 1); assert.equal(a.items.some(i => i.item === 'energyCharge'), true);
    assert.equal(a.heavy.length, 0); assert.equal(b.items.length, 0);
});

test('TRADE-04: the carrying limit is checked for both sides after the exchange', () => {
    const s = fresh(), [a, b] = s.players;
    a.heavy = [{ type: 'corpse' }];
    b.heavy = [{ type: 'corpse' }, { type: 'corpse' }];
    b.items = [];
    assert.equal(heavyCount(b), handLimit(b), 'the receiver starts exactly at the limit');
    act(s, { op: 'trade.start', player: a.id, then: { op: 'turn.choose' } });
    answerPrompt(s, s.prompt.options.find(o => /Труп/.test(o.label)).id);
    answerPrompt(s, 'yes');
    answerPrompt(s, 'none');
    assert.equal(heavyCount(b) > handLimit(b), true);
    assert.equal(s.prompt.player, b.id, 'the over-limit receiver gets the arm check');
});

test('TRADE-05: locked cards (Arm Gun, Laika) are never offered for trade', () => {
    const s = fresh(), [a] = s.players;
    a.items = [inst(s, 'armGun'), inst(s, 'medkit')];
    next(s, { op: 'trade.start', player: a.id, then: { op: 'turn.choose' } }); run(s);
    assert.deepEqual(s.prompt.options.map(o => o.item), ['medkit']);
});
