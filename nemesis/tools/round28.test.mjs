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

test('Original: 3 Serious Wounds kill on the next Light Wound, not only on the next Serious one', () => {
    const s = originalGame(), p = s.players[0];
    gainWound(s, p, 3); run(s);
    assert.equal(woundTotal(p), 3); assert.equal(p.status, 'active');
    p.light = 0;
    loseHealth(s, p, 1, 'пожар'); run(s);
    assert.equal(p.status, 'dead', 'p. 21: any wound, Light or Serious, kills at 3 Serious Wounds');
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

test('Original: the 2018 tile pool is dealt (11 Basic, 4 of 9 Additional + the Aftermath Defense bay); Redux keeps its pool', () => {
    const s = originalGame();
    const dealt = Object.values(s.secret.tiles);
    const basic = dealt.filter(t => ORIGINAL_BASIC_TILES.includes(t)), add = dealt.filter(t => ORIGINAL_ADDITIONAL_TILES.includes(t));
    assert.equal(basic.length, 11); assert.equal(new Set(basic).size, 11);
    // Every expansion is always in play, so the fifth «2» slot is the Aftermath Defense bay.
    assert.equal(add.length, 4);
    assert.equal(dealt.filter(t => t === 'defense').length, 1, 'the Defense bay always fills the last slot');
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

// ---- D: «Игра за Чужого» (Intruder player) ---------------------------------------------------
import { killPlayer, answer, orderIndex } from '../shared/engine/core.mjs';
import { ORIGINAL_INTRUDER_ACTION_BY_ID } from '../shared/data/original-cards.mjs';

function ipGame() {
    // No lobby switch: the mode is part of every original base game, and the dead player decides.
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'round28-ip',
        players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }, { name: 'C', charId: 'mechanic' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.firstContact = true;
    return s;
}
function ipHand(s, ...ids) { s.intruderPlayer.hand = ids; }
/** Kill a Character and let its player accept the Intruders. */
function acceptIp(s, p) {
    killPlayer(s, p, 'тест');
    assert.ok(s.prompt && s.prompt.player === p.id, 'the dying player is asked');
    answer(s, p.id, s.prompt.id, 'yes');
    s.queue = []; s.prompt = null; s.resume = null;
}

test('Intruder player: the first dead Character is asked and takes the Intruders from the next Player Phase', () => {
    const s = ipGame(), a = s.players[0], b = s.players[1];
    assert.equal(s.intruderPlayerMode, true); assert.equal(s.intruderPlayer, null);
    killPlayer(s, a, 'тест');
    assert.equal(s.prompt.kind, 'choice');
    assert.equal(s.prompt.player, a.id, 'only the player who lost the Character decides');
    assert.match(s.prompt.title, /Возглавить Чужих/);
    assert.ok(s.prompt.options.some(o => o.id === 'no'), 'declining is a real option');
    answer(s, a.id, s.prompt.id, 'yes');
    assert.equal(s.intruderPlayer.id, a.id); assert.equal(s.intruderPlayer.active, false, 'the current round finishes normally');
    assert.equal(s.intruderPlayer.deck.length, 10);
    s.prompt = null; s.queue = [];
    killPlayer(s, b, 'тест');
    assert.equal(s.prompt, null, 'the second death asks nobody');
    assert.equal(s.intruderPlayer.id, a.id, 'only one Intruder player');
    s.round = 2;
    OPS['phase.player'](s);
    assert.equal(s.intruderPlayer.active, true); assert.equal(s.intruderPlayer.hand.length, 3); assert.equal(a.passed, false);
    const v = viewFor(s, a.id); assert.equal(v.intruderPlayer.hand.length, 3);
    assert.equal(viewFor(s, b.id).intruderPlayer.hand, undefined, 'the hand is private');
    const r = reduxGame(); assert.equal(r.intruderPlayerMode, false);
});

test('Intruder player: refusing closes the mode for the whole game', () => {
    const s = ipGame(), a = s.players[0], b = s.players[1];
    killPlayer(s, a, 'тест');
    answer(s, a.id, s.prompt.id, 'no');
    assert.equal(s.intruderPlayer, null, 'no Intruder player after a refusal');
    assert.equal(s.intruderPlayerDeclined, true);
    s.queue = []; s.prompt = null;
    killPlayer(s, b, 'тест');
    assert.equal(s.prompt, null, 'the next death is not offered the mode again');
});

test('Intruder player: one action per turn — Move an Intruder through the printed corridor, then Pass keeping one card', () => {
    const s = ipGame(), a = s.players[0], c = s.players[2];
    acceptIp(s, a); s.intruderPlayer.active = true;
    const it = spawnIntruder(s, 'adult', '002'); s.queue = [];
    const exit = s.ship.rooms['002'].exits[0];
    const num = (exit.nums || [exit.num])[0];
    const card = Object.values(ORIGINAL_INTRUDER_ACTION_BY_ID).find(k => k.dir === num) || ORIGINAL_INTRUDER_ACTION_BY_ID.ia1;
    ipHand(s, card.id, 'ia10');
    s.current = a.id; s.phase = 'player'; a.passed = false; s.turnCursor = orderIndex(s, a);
    OPS['ip.turn'](s);
    assert.equal(s.prompt.player, a.id);
    assert.ok(s.prompt.options.some(o => o.id === 'move:' + card.id));
    answer(s, a.id, s.prompt.id, 'move:' + card.id);
    assert.ok(s.prompt.options.some(o => o.id === it.uid + ':' + exit.corridor));
    answer(s, a.id, s.prompt.id, it.uid + ':' + exit.corridor);
    assert.equal(it.room, exit.to, 'the Intruder moved');
    assert.deepEqual(s.intruderPlayer.hand, ['ia10']); assert.ok(s.intruderPlayer.discard.includes(card.id));
    // the turn ended after a single action: the next prompt belongs to a living character
    assert.ok(s.prompt && s.prompt.player !== a.id, 'turn passed to a Character');
    s.prompt = null; s.queue = [];
    ipHand(s, 'ia1', 'ia2', 'ia3');
    OPS['ip.turn'](s); answer(s, a.id, s.prompt.id, 'pass');
    assert.equal(s.prompt.player, a.id); answer(s, a.id, s.prompt.id, 'ia2');
    assert.deepEqual(s.intruderPlayer.hand, ['ia2']); assert.equal(a.passed, true);
    assert.ok(c.status === 'active');
});

test('Intruder player: Attack draws N Attack cards, plays the chosen one, the rest go under the deck', () => {
    const s = ipGame(), a = s.players[0], b = s.players[1];
    acceptIp(s, a); s.intruderPlayer.active = true;
    b.room = '002'; const it = spawnIntruder(s, 'adult', '002'); s.queue = []; s.prompt = null;
    ipHand(s, 'ia1');   // Chase: draw 3 Attack cards
    s.attackDeck = ['origAtk1', 'origAtk5', 'origAtk8', 'origAtk14']; s.attackDiscard = [];
    s.current = a.id; s.phase = 'player';
    OPS['ip.turn'](s); answer(s, a.id, s.prompt.id, 'attack:ia1');
    answer(s, a.id, s.prompt.id, it.uid + ':' + b.id);
    assert.equal(s.prompt.options.length, 3, 'three Attack cards offered');
    answer(s, a.id, s.prompt.id, 'origAtk5');   // Claws: two Light Wounds
    assert.equal(b.light, 2);
    assert.deepEqual(s.attackDeck, ['origAtk14', 'origAtk1', 'origAtk8'], 'unplayed cards under the deck');
    assert.ok(s.attackDiscard.includes('origAtk5'));
});

test('Intruder player: Special effects — Regenerate, Chase, Pack Hunt, Metamorphosis', () => {
    const s = ipGame(), a = s.players[0], b = s.players[1], c = s.players[2];
    acceptIp(s, a); s.intruderPlayer.active = true; s.current = a.id; s.phase = 'player';
    const it = spawnIntruder(s, 'adult', '002'); s.queue = []; s.prompt = null; it.hits = 3;
    ipHand(s, 'ia10'); OPS['ip.turn'](s); answer(s, a.id, s.prompt.id, 'fx:ia10'); answer(s, a.id, s.prompt.id, it.uid);
    assert.equal(it.hits, 1, 'Regenerate removes 2 Injuries');
    s.prompt = null; s.queue = [];
    ipHand(s, 'ia1'); OPS['ip.turn'](s); answer(s, a.id, s.prompt.id, 'fx:ia1');
    assert.ok(s.prompt.options.some(o => o.id === String(b.id)));
    answer(s, a.id, s.prompt.id, String(b.id));
    assert.ok(s.log.some(l => l.text.includes('Погоня')) , 'Chase resolved a Noise roll for the chosen Character');
    s.prompt = null; s.queue = [];
    // Pack Hunt: the Adult moves into an adjacent room holding a Character
    const exit = s.ship.rooms[it.room].exits[0]; s.ship.corridors[exit.corridor].door = 'open';
    b.room = exit.to; c.room = exit.to;
    ipHand(s, 'ia5'); OPS['ip.turn'](s); answer(s, a.id, s.prompt.id, 'fx:ia5');
    assert.equal(it.room, exit.to, 'Pack Hunt moved the Adult next to the Characters');
    s.prompt = null; s.queue = [];
    // Metamorphosis: a Character with a Larva dies and leaves a Crawler; the others draw 4 and scan.
    b.larva = true; const crawlersBefore = Object.values(s.intruders).filter(i => i.type === 'crawler').length;
    c.hand.push('contam#z'); s.secret.contamInfected['contam#z'] = true; const cHand = c.hand.length;
    ipHand(s, 'ia9'); OPS['ip.turn'](s); answer(s, a.id, s.prompt.id, 'fx:ia9'); run(s);
    assert.equal(b.status, 'dead');
    assert.equal(Object.values(s.intruders).filter(i => i.type === 'crawler').length, crawlersBefore + 1);
    assert.equal(c.larva, true, 'an INFECTED card in hand places a Larva');
    assert.equal(c.hand.length, cHand, 'the four drawn cards were discarded again');
});

test('Intruder player: the Event Phase keeps only Time and Fire Damage', () => {
    const s = ipGame(), a = s.players[0], b = s.players[1];
    acceptIp(s, a); s.intruderPlayer.active = true;
    b.room = '002'; const it = spawnIntruder(s, 'adult', '002'); s.queue = []; s.prompt = null;
    s.roomState['003'].fire = true; const burning = spawnIntruder(s, 'adult', '003'); s.queue = [];
    const time = s.time, evDeck = s.eventDeck.length, bag = s.bag.length;
    OPS['phase.intruder'](s); run(s);
    assert.equal(s.time, time - 1, 'Time moved');
    assert.equal(burning.hits, 1, 'Fire Damage dealt');
    assert.equal(b.light, 0, 'no Intruder Attacks');
    assert.equal(s.eventDeck.length, evDeck, 'no Event card');
    assert.equal(s.bag.length, bag, 'no Hive Development');
    assert.ok(it.room === '002');
});
