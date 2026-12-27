// explore-notice.test.mjs — the exploration-token banner waits for the Noise die.
//   node --test nemesis/tools/explore-notice.test.mjs
// The table used to learn which exploration token lay in a room at the same moment the tile was
// turned over, i.e. BEFORE the Noise roll for that entry — a token saying «Опасность» or «Тишина»
// spoils the roll it is about to change. The engine now holds the announcement in
// `pendingExploreNotices` and publishes it only when the entry's noise has been resolved: by the
// die (its own prompt is the roll, so it shows with the result) or by the token that replaces it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, answer, run } from '../shared/engine/core.mjs';
import { viewFor } from '../shared/view.mjs';
import { publishExploreNotice } from '../shared/engine/movement.mjs';

function fresh(extra = {}) {
    const s = createGame({
        rules: 'original', enemySet: 'redux', seed: 'explore-notice', draft: false,
        players: [{ name: 'Анна', charId: 'soldier' }, { name: 'Борис', charId: 'scout' }],
        ...extra,
    });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null;
    s.phase = 'player'; s.current = 0; s.firstTurn = true;
    s.players.forEach(p => { p.status = 'active'; });
    return s;
}

/** Walk the first Character into an unexplored neighbour of the Hibernatorium. */
function walkIntoUnexplored(s, token) {
    const p = s.players[0];
    p.room = '001';
    for (const o of s.players.slice(1)) o.room = '011';   // nobody waits in the target room
    const exit = s.ship.rooms['001'].exits.find(e => e.to !== '011' && s.ship.corridors[e.corridor].door !== 'closed');
    assert.ok(exit, 'the Hibernatorium has a walkable exit');
    s.ship.corridors[exit.corridor].door = 'open';
    const dest = exit.to;
    s.roomState[dest].explored = false;
    s.secret.tokens[dest] = token;
    OPS['move.go'](s, { player: p.id, dest, then: { op: 'noop' } });
    return dest;
}

test('EXPLORE-01: the token is not announced while the Noise die is still waiting to be rolled', () => {
    const s = fresh();
    const dest = walkIntoUnexplored(s, { effect: 'corpse', items: 2, label: 'Труп (2 предм.)' });
    run(s);
    assert.equal(s.roomState[dest].explored, true, 'the tile is turned over right away');
    assert.equal(s.prompt.kind, 'dice', 'the entry asks for the Noise roll');
    assert.equal(s.prompt.die, 'noise');
    assert.equal(s.exploreNotice, undefined, 'no token announcement before the roll');
    assert.equal(viewFor(s, 0).exploreNotice, undefined, 'the clients see nothing either');
    assert.equal(Array.isArray(s.pendingExploreNotices) && s.pendingExploreNotices.length, 1, 'the announcement waits its turn');

    assert.equal(answer(s, 0, s.prompt.id, 'roll'), true);
    assert.ok(s.exploreNotice, 'the roll happened: now the token is public');
    assert.equal(s.exploreNotice.room, dest);
    assert.equal(s.exploreNotice.n, 1);
    assert.equal(s.pendingExploreNotices, undefined, 'the queue is empty after publishing');
    assert.equal(viewFor(s, 1).exploreNotice.room, dest, 'every seat reads the same token');
});

test('EXPLORE-02: a token that replaces the die (Silence) is announced at once, with no roll', () => {
    const s = fresh();
    const dest = walkIntoUnexplored(s, { effect: 'silence', items: 1, label: 'Тишина (1 предм.)' });
    run(s);
    assert.equal(s.roomState[dest].explored, true);
    assert.equal(s.prompt && s.prompt.kind, 'turn', 'a Silence token means no Noise roll');
    assert.ok(s.exploreNotice, 'nothing waits, so the token shows immediately');
    assert.equal(s.exploreNotice.room, dest);
    assert.equal(s.pendingExploreNotices, undefined);
});

test('EXPLORE-03: an occupied destination skips the die and publishes the token', () => {
    const s = fresh();
    const p = s.players[0];
    p.room = '001';
    const exit = s.ship.rooms['001'].exits.find(e => e.to !== '011' && s.ship.corridors[e.corridor].door !== 'closed');
    s.ship.corridors[exit.corridor].door = 'open';
    const dest = exit.to;
    s.roomState[dest].explored = false;
    s.secret.tokens[dest] = { effect: 'corpse', items: 1, label: 'Труп (1 предм.)' };
    s.players[1].room = dest;   // a Character is already there: no Noise roll for the second one
    OPS['move.go'](s, { player: p.id, dest, then: { op: 'noop' } });
    run(s);
    assert.equal(s.prompt && s.prompt.kind, 'turn', 'no die is offered');
    assert.ok(s.exploreNotice, 'no die is rolled, so the token is public right after the entry');
    assert.equal(s.exploreNotice.room, dest);
});

test('EXPLORE-04: publishing twice is harmless and numbering stays monotonic', () => {
    const s = fresh();
    publishExploreNotice(s);   // nothing pending
    assert.equal(s.exploreNotice, undefined);
    s.pendingExploreNotices = [{ n: 1, player: 0, room: '002', token: null }];
    publishExploreNotice(s);
    assert.equal(s.exploreNotice.n, 1);
    publishExploreNotice(s);
    assert.equal(s.exploreNotice.n, 1);
});
