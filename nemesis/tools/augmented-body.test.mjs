// augmented-body.test.mjs — the back of the Redux Convict's Cuffs: the Augmented Body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { run, next } from '../shared/engine/core.mjs';
import { interruptible } from '../shared/engine/turn.mjs';
import { ITEMS } from '../shared/data/cards.mjs';

function convictWithImplants() {
    const s = createGame({ seed: 'aug', players: [{ name: 'A', charId: 'convict' }, { name: 'B', charId: 'medic' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    const p = s.players[0];
    const c = p.items.find(i => i.item === 'cuffs'); c.item = 'augmentedBody'; delete c.charge;
    return { s, p, c };
}
function execute(s, step) { s.prompt = null; s.resume = null; s.queue = []; next(s, step); run(s); }

test('AUG-01 the item cannot be traded or discarded and is a light item without markers', () => {
    const d = ITEMS.augmentedBody;
    assert.ok(d.noDrop); assert.equal(d.kind, undefined); assert.equal(d.markers, undefined);
    assert.equal(d.use, 'augmentedBody');
    assert.match(ITEMS.cuffs.text, /Усиленное тело/);
});

test('AUG-02 item action: the Infection Procedure where an Infected card may be treated for 1 Health', () => {
    const { s, p, c } = convictWithImplants();
    p.hand = ['contam#1', 'contam#2', 'convict.rest#0']; s.secret.contamInfected['contam#1'] = true; p.health = 5;
    execute(s, { op: 'item.use', player: p.id, uid: c.uid });
    assert.ok(s.prompt && s.prompt.secret, 'the infected card is asked about privately');
    assert.deepEqual(s.prompt.options.map(o => o.id), ['pay', 'keep']);
    execute(s, { ...s.resume, answer: 'pay' });
    assert.deepEqual(p.hand, ['convict.rest#0']);
    assert.equal(p.health, 4);
    assert.ok(!p.larva, 'treated as Uninfected: no larva');

    // keeping the card infected: it is discarded and the larva arrives
    p.hand = ['contam#3']; s.secret.contamInfected['contam#3'] = true;
    execute(s, { op: 'item.use', player: p.id, uid: c.uid });
    execute(s, { ...s.resume, answer: 'keep' });
    assert.ok(p.larva, 'infected card kept: larva');
});

test('AUG-03 passive: actions cannot be Interrupted', () => {
    const { s, p } = convictWithImplants();
    const then = { op: 'noop' };
    assert.equal(interruptible(s, p, then, 'x'), then);
    const q = s.players[1];
    assert.equal(interruptible(s, q, then, 'x').op, 'react.interrupt');
});
