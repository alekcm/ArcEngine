import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, run, loseHealth, gainWound, restoreHealth, spawnIntruder, woundTotal } from '../shared/engine/core.mjs';
import '../shared/engine/items.mjs';
import { viewFor } from '../shared/view.mjs';

function originalGame(players = 2) {
    const chars = ['soldier', 'scout', 'mechanic', 'pilot', 'scientist'];
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'round28-original', players: chars.slice(0, players).map((charId, i) => ({ name: `P${i}`, charId })) });
    s.queue = []; s.prompt = null; s.resume = null; s.firstContact = true;
    return s;
}
function reduxGame() {
    const s = createGame({ rules: 'redux', enemySet: 'redux', seed: 'round28-redux', players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null;
    return s;
}

test('Original: characters use the Light/Serious wound model, Redux keeps the 10-Health track', () => {
    const s = originalGame(), p = s.players[0];
    assert.equal(p.origWounds, true); assert.equal(p.light, 0); assert.deepEqual(p.dressed, []);
    assert.ok(!s.woundDeck.includes('eyes') && !s.woundDeck.includes('guts') && !s.woundDeck.includes('knee'), 'original Serious Wound deck has no Redux cards');
    const r = reduxGame();
    assert.equal(r.players[0].origWounds, undefined); assert.equal(r.players[0].health, 10);
    const v = viewFor(s, p.id).players.find(q => q.id === p.id);
    assert.equal(v.origWounds, true); assert.equal(v.light, 0);
});

test('Original: the third Light Wound clears the counter and becomes a Serious Wound', () => {
    const s = originalGame(), p = s.players[0];
    loseHealth(s, p, 2, 'тест');
    assert.equal(p.light, 2); assert.equal(p.wounds.length, 0); assert.equal(p.status, 'active');
    loseHealth(s, p, 1, 'тест'); run(s);
    assert.equal(p.light, 0, 'counter reset'); assert.equal(p.wounds.length, 1, 'one Serious Wound drawn');
});

test('Original: 3 Serious Wounds (dressed ones count) + any wound kills', () => {
    const s = originalGame(), p = s.players[0];
    gainWound(s, p, 3); run(s);
    assert.equal(p.status, 'active'); assert.equal(woundTotal(p), 3);
    const w = p.wounds[0];
    OPS['heal.choice'](s, { op: 'heal.choice', player: p.id, hp: 0, answer: 'w:' + p.id + ':' + w, consent: true, then: { op: 'noop' } }); run(s);
    assert.equal(p.wounds.length, 2); assert.equal(p.dressed.length, 1, 'first heal only dresses the wound');
    assert.equal(woundTotal(p), 3);
    loseHealth(s, p, 3, 'тест'); run(s);
    assert.equal(p.status, 'dead', 'fourth Serious Wound (via three Light) kills even with one dressed');
});

test('Original: a dressed Serious Wound is cured by a second heal and leaves the character', () => {
    const s = originalGame(), p = s.players[0];
    p.wounds.push('leg');
    OPS['heal.choice'](s, { op: 'heal.choice', player: p.id, hp: 0, answer: 'w:' + p.id + ':leg', consent: true, then: { op: 'noop' } }); run(s);
    assert.deepEqual(p.wounds, []); assert.deepEqual(p.dressed, ['leg']);
    OPS['heal.choice'](s, { op: 'heal.choice', player: p.id, hp: 0, answer: 'w:' + p.id + ':d:leg', consent: true, then: { op: 'noop' } }); run(s);
    assert.deepEqual(p.dressed, []); assert.ok(s.woundDiscard.includes('leg'));
});

test('Original: healing Health means Light Wounds; printed effects heal all of them', () => {
    const s = originalGame(), p = s.players[0];
    p.light = 2;
    restoreHealth(s, p, 2);
    assert.equal(p.light, 0);
    p.light = 2; restoreHealth(s, p, 1); assert.equal(p.light, 1);
});

test('Original: Medkit offers dress / cure only, never Light-Wound healing; Emergency Room dresses all', () => {
    const s = originalGame(), p = s.players[0];
    s.current = p.id; s.phase = 'player'; p.light = 2; p.wounds.push('arm', 'hand'); p.dressed.push('leg');
    p.items.push({ uid: 'mk', item: 'medkit' });
    OPS['item.use'](s, { op: 'item.use', player: p.id, uid: 'mk', then: { op: 'noop' } });
    assert.ok(s.prompt, 'a choice is asked');
    const ids = s.prompt.options.map(o => o.id);
    assert.ok(!ids.some(i => i.startsWith('heal:')), 'no Light-Wound option on the original Medkit');
    assert.ok(ids.includes('w:' + p.id + ':arm') && ids.includes('w:' + p.id + ':d:leg'));
    s.prompt = null; s.queue = [];
    p.room = '002'; s.roomState['002'].tile = 'emergency';
    OPS['room.action'](s, { player: p.id, tile: 'emergency', then: { op: 'noop' } });
    assert.ok(s.prompt.options.some(o => o.id === 'dressAll') && s.prompt.options.some(o => o.id === 'light'));
    OPS['room.origEmergency'](s, { player: p.id, answer: 'dressAll', then: { op: 'noop' } }); run(s);
    assert.deepEqual(p.wounds, []); assert.equal(p.dressed.length, 3); assert.equal(p.light, 2);
});

test('Original: Bite kills at 2 Serious Wounds counting dressed ones; Tail at 1', () => {
    const s = originalGame(), p = s.players[0]; p.room = '002';
    const it = spawnIntruder(s, 'adult', '002'); s.queue = [];
    p.dressed.push('arm', 'leg');
    s.attackDeck = ['origAtk14']; s.attackDiscard = [];
    OPS.attack(s, { op: 'attack', player: p.id, intruder: it.uid, context: 'phase', noReaction: true }); run(s);
    assert.equal(p.status, 'dead', 'two dressed Serious Wounds still count for Bite');
});

// ---- B: original room pool -------------------------------------------------------------------
import { ORIGINAL_BASIC_TILES, ORIGINAL_ADDITIONAL_TILES, tileName } from '../shared/ship.mjs';
import { originalDrawPhase } from '../shared/engine/original.mjs';
import { roomActionAvailable } from '../shared/engine/rooms.mjs';

test('Original: the 2018 tile pool is dealt (11 Basic, 5 of 9 Additional); Redux keeps its pool', () => {
    const s = originalGame();
    const dealt = Object.values(s.secret.tiles);
    const basic = dealt.filter(t => ORIGINAL_BASIC_TILES.includes(t)), add = dealt.filter(t => ORIGINAL_ADDITIONAL_TILES.includes(t));
    assert.equal(basic.length, 11); assert.equal(new Set(basic).size, 11); assert.equal(add.length, 5);
    assert.ok(!dealt.some(t => ['archives', 'repository', 'containment', 'decon', 'server'].includes(t)), 'no Redux-only rooms');
    assert.equal(tileName('comms', 'original'), 'Радиорубка'); assert.equal(tileName('comms', 'redux'), 'Пункт связи');
    assert.equal(tileName('contaminated', 'original'), 'Комната, покрытая слизью');
    const r = reduxGame();
    assert.ok(!Object.values(r.secret.tiles).some(t => ['cabins', 'observation', 'shower'].includes(t)));
});

test('Original: Cabins draw +1 at the Player Phase start; Cafeteria has no such passive', () => {
    const s = originalGame(), p = s.players[0], q = s.players[1];
    p.room = '002'; s.roomState['002'].tile = 'cabins'; q.room = '003'; s.roomState['003'].tile = 'cafeteria';
    p.deck = p.deck.concat(p.hand); p.hand = []; q.deck = q.deck.concat(q.hand); q.hand = [];
    originalDrawPhase(s);
    assert.equal(p.hand.length, 6); assert.equal(q.hand.length, 5);
    s.roomState['002'].malfunction = true; p.deck = p.deck.concat(p.hand); p.hand = [];
    originalDrawPhase(s);
    assert.equal(p.hand.length, 5, 'a Malfunction switches the Cabins off');
});

test('Original: Observation Room shows an unexplored tile and its token privately; Shower removes Slime', () => {
    const s = originalGame(), p = s.players[0];
    s.current = p.id; s.phase = 'player'; p.room = '002'; s.roomState['002'].tile = 'observation';
    const target = Object.keys(s.ship.rooms).find(r => !s.roomState[r].explored && r !== '002');
    assert.ok(roomActionAvailable(s, p).ok);
    OPS['room.action'](s, { player: p.id, tile: 'observation', then: { op: 'noop' } });
    assert.equal(s.prompt.kind, 'room');
    OPS['room.observation'](s, { player: p.id, answer: target, then: { op: 'noop' } });
    assert.equal(p.knownTiles[target], s.secret.tiles[target]);
    assert.ok(s.prompt.text.includes('Жетон исследования'));
    s.prompt = null; s.queue = [];
    s.roomState['002'].tile = 'shower'; p.slime = true;
    OPS['room.action'](s, { player: p.id, tile: 'shower', then: { op: 'noop' } });
    assert.equal(!!p.slime, false); assert.equal(s.prompt.title.startsWith('Душевая'), true);
});

test('Original: Airlock control targets any other room with intact doors and puts out its Fire; Engine Room works under Malfunction', () => {
    const s = originalGame(), p = s.players[0];
    s.current = p.id; s.phase = 'player'; p.room = '002'; s.roomState['002'].tile = 'airlock';
    assert.ok(roomActionAvailable(s, p).ok, 'no Intruder requirement');
    s.roomState['003'].fire = true;
    OPS['room.airlock'](s, { player: p.id, answer: '003', then: { op: 'noop' } }); run(s);
    assert.equal(s.roomState['003'].fire, false); assert.equal(s.roomState['003'].airlock, true);
    s.roomState['002'].tile = 'engineRoom'; s.roomState['002'].malfunction = true;
    assert.ok(roomActionAvailable(s, p).ok, 'Engine Room readable with a Malfunction marker');
});

// ---- C: finite Contamination deck ------------------------------------------------------------
import { gainContamination, ORIG_CONTAM_DECK, ORIG_CONTAM_INFECTED } from '../shared/engine/core.mjs';

test('Original: Contamination cards come from one finite 25-card deck with a fixed INFECTED count', () => {
    const s = originalGame(), p = s.players[0];
    assert.equal(s.secret.contamDeck.length, ORIG_CONTAM_DECK);
    assert.equal(s.secret.contamDeck.filter(Boolean).length, ORIG_CONTAM_INFECTED);
    for (let i = 0; i < ORIG_CONTAM_DECK; i++) gainContamination(s, p, 1);
    const ids = p.discard.filter(c => String(c).startsWith('contam#'));
    assert.equal(ids.length, ORIG_CONTAM_DECK);
    assert.equal(ids.filter(c => s.secret.contamInfected[c]).length, ORIG_CONTAM_INFECTED, 'exactly the printed number of INFECTED cards were dealt');
    assert.equal(s.secret.contamDeck.length, 0);
    gainContamination(s, p, 1);
    assert.equal(s.secret.contamDeck.length, ORIG_CONTAM_DECK - 1, 'an exhausted deck is rebuilt');
    const r = reduxGame();
    assert.equal(r.secret.contamDeck, undefined, 'Redux keeps its endless deck');
});
