// Focused behavior contracts for the routes through dealHits(). These scenarios intentionally
// distinguish Original base rules from each expansion rather than relying on a default setup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { spawnIntruder, OPS, syncOrigHealth, answer } from '../shared/engine/core.mjs';
import { dealHits } from '../shared/engine/combat.mjs';
import { spawnCarnomorph } from '../shared/engine/carnomorphs.mjs';
import { spawnChytrid } from '../shared/engine/chytrids.mjs';
import { spawnVoid } from '../shared/engine/voidseeders.mjs';
import { ORIGINAL_ATTACK_CARDS } from '../shared/data/original-cards.mjs';
import { CARNOMORPH_ATTACK_CARDS } from '../shared/data/carnomorphs.mjs';
import { CHYTRID_ATTACK_CARDS } from '../shared/data/chytrids.mjs';
import { VOID_ATTACK_CARDS } from '../shared/data/voidseeders.mjs';

function game(enemySet, seed) {
  const s = createGame({ rules: 'original', enemySet, seed, players: [{ name: 'А', charId: 'soldier' }] });
  s.queue = [];
  s.prompt = null;
  s.intruders = {};
  const p = s.players[0];
  p.status = 'active';
  p.room = '011';
  return { s, p };
}

test('Original base combat uses its printed Attack-deck toughness route, not the Voidseeder check', () => {
  const { s, p } = game('redux', 'combat-route-original-base');
  const it = spawnIntruder(s, 'adult', p.room);
  const card = ORIGINAL_ATTACK_CARDS.find((c) => c.wound === 2);
  assert.ok(it && card, 'the fixture needs an Adult and a two-wound Original Attack card');
  s.attackDeck = [card.id];
  s.attackDiscard = [];
  s.combatSeq = 4;

  assert.equal(dealHits(s, p, it, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'one' }), false);
  assert.equal(it.hits, 1, 'one wound is retained while the adult survives a two-wound check');
  assert.deepEqual(s.attackDiscard, [card.id], 'Original toughness draws the printed card');
  assert.equal(s.combatSeq, 5);
  assert.deepEqual(s.lastCombatAction, { n: 5, type: 'charAttacks', player: p.id, intruder: it.uid, room: it.room });
  assert.equal(dealHits(s, null, it, 1, 0, { forcedRoll: 'miss' }), false);
  assert.equal(s.combatSeq, 5, 'a damage resolution without an attacker does not create a character combat action');
});

test('Original Chytrid combat uses the expansion Attack deck, not the Voidseeder check', () => {
  const { s, p } = game('chytrids', 'combat-route-chytrid');
  const it = spawnChytrid(s, 'stinkhorn', p.room);
  const card = CHYTRID_ATTACK_CARDS.find((entry) => entry.targets.includes('stinkhorn'));
  assert.ok(it && card);
  s.attackDeck = [card.id];
  s.attackDiscard = [];

  dealHits(s, p, it, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'one' });
  assert.deepEqual(s.attackDiscard, [card.id], 'the Chytrid toughness check draws its own card');
  assert.equal(it.hits, 1);
});

test('Original Carnomorph fire resistance blocks a flamethrower before drawing a toughness card', () => {
  const { s, p } = game('carnomorphs', 'combat-route-fire-resistance');
  const it = spawnCarnomorph(s, 'shambler', p.room);
  const card = CARNOMORPH_ATTACK_CARDS.find((c) => c.other === 8);
  assert.ok(it && card);
  s.carnomorphAdaptations = Object.fromEntries(Object.keys(s.carnomorphAdaptations).map((type) => [type, null]));
  s.carnomorphAdaptations.shambler = 'fireResistance';
  s.attackDeck = [card.id];
  s.attackDiscard = [];

  assert.equal(dealHits(s, p, it, 1, 0, { weapon: { item: 'flamethrower' }, forcedRoll: 'one' }), false);
  assert.equal(it.hits, 0, 'the resistant Carnomorph takes no hit');
  const resistanceLog = s.log.find((entry) => entry.text.includes('Сопротивление огню'));
  assert.ok(resistanceLog, 'the resistance is shown in the combat log');
  assert.equal(resistanceLog.kind, 'combat');
  assert.deepEqual(s.attackDeck, [card.id], 'a blocked hit does not draw the toughness card');
  assert.deepEqual(s.attackDiscard, []);

  dealHits(s, p, it, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'one' });
  assert.equal(it.hits, 1, 'fire resistance only blocks the flamethrower, not ordinary bullets');
  assert.deepEqual(s.attackDiscard, [card.id]);
});

test('Original Carnomorphs without fire resistance still take flamethrower hits', () => {
  const { s, p } = game('carnomorphs', 'combat-route-no-fire-resistance');
  const it = spawnCarnomorph(s, 'shambler', p.room);
  const card = CARNOMORPH_ATTACK_CARDS.find((c) => c.other === 8);
  assert.ok(it && card);
  s.carnomorphAdaptations = Object.fromEntries(Object.keys(s.carnomorphAdaptations).map((type) => [type, null]));
  s.attackDeck = [card.id];
  s.attackDiscard = [];

  dealHits(s, p, it, 1, 0, { weapon: { item: 'flamethrower' }, forcedRoll: 'one' });
  assert.equal(it.hits, 1, 'the unresisted natural One deals its printed wound');
  assert.deepEqual(s.attackDiscard, [card.id]);
});

test('a lethal Carnomorph check removes the figure and grants the Scout Rifle draw-on-kill', () => {
  const { s, p } = game('carnomorphs', 'combat-route-kill-reward');
  const it = spawnCarnomorph(s, 'shambler', p.room);
  const card = CARNOMORPH_ATTACK_CARDS.find((c) => c.other === 3);
  assert.ok(it && card);
  s.carnomorphAdaptations = Object.fromEntries(Object.keys(s.carnomorphAdaptations).map((type) => [type, null]));
  p.hand = [];
  p.deck = ['soldier.move#0'];
  p.rifleDrawUsed = false;
  s.attackDeck = [card.id];
  s.attackDiscard = [];

  assert.equal(dealHits(s, p, it, 3, 0, { weapon: { item: 'scoutRifle' }, forcedRoll: 'one' }), true);
  assert.equal(s.intruders[it.uid], undefined, 'the failed toughness threshold removes the figure');
  assert.ok(s.roomState[p.room].objects.some((obj) => obj.type === 'carcass'));
  assert.deepEqual(p.hand, ['soldier.move#0'], 'the Scout Rifle draws one card on a kill');
  assert.equal(p.rifleDrawUsed, true);
});

test('a lethal Voidseeder check grants the Scout Rifle draw-on-kill', () => {
  const { s, p } = game('voidseeders', 'combat-route-void-kill');
  const it = spawnVoid(s, 'whisperer', p.room);
  assert.ok(it);
  it.hits = 1;
  p.hand = [];
  p.deck = ['soldier.move#0'];
  p.rifleDrawUsed = false;
  s.attackDeck = ['voidAttack3'];
  s.attackDiscard = [];

  assert.equal(dealHits(s, p, it, 1, 0, { weapon: { item: 'scoutRifle' }, forcedRoll: 'one' }), true);
  assert.equal(s.intruders[it.uid], undefined);
  assert.deepEqual(p.hand, ['soldier.move#0']);
  assert.equal(p.rifleDrawUsed, true);
});

test('Original Fury kills characters with two serious wounds and wounds every other character in the room', () => {
  const s = createGame({
    rules: 'original', enemySet: 'redux', seed: 'combat-route-original-fury',
    players: [
      { name: 'А', charId: 'soldier' },
      { name: 'Б', charId: 'scout' },
      { name: 'В', charId: 'scientist' },
    ],
  });
  s.queue = [];
  s.prompt = null;
  const [doomed, injured, healthy] = s.players;
  for (const p of s.players) {
    p.status = 'active';
    p.room = doomed.room;
  }
  doomed.wounds = ['arm', 'leg'];
  injured.wounds = ['arm'];
  healthy.wounds = [];
  for (const p of s.players) syncOrigHealth(p);
  const drone = spawnIntruder(s, 'drone', doomed.room);
  assert.ok(drone);

  OPS.attack(s, { player: doomed.id, intruder: drone.uid, cardId: 'origAtk17', noReaction: true });

  assert.equal(doomed.status, 'dead', 'the attacker is also subject to Fury in the room');
  assert.equal(injured.status, 'active');
  assert.equal(injured.wounds.length, 2, 'a character with fewer than two serious wounds receives one');
  assert.equal(healthy.status, 'active');
  assert.equal(healthy.wounds.length, 1, 'uninjured characters receive one serious wound too');
  assert.ok(s.log.some((entry) => entry.text.includes('ярость чужого')),
    'the log identifies Fury as the cause of death');
  // The attack itself resolves across all characters without stopping. The one prompt it leaves is
  // the Intruder-player offer to the dead Character's owner (original p. 27), which nobody else sees.
  assert.ok(s.prompt && s.prompt.player === doomed.id, 'only the death prompt remains');
  assert.match(s.prompt.title, /Возглавить Чужих/);
  assert.equal(answer(s, doomed.id, s.prompt.id, 'no'), true);
  assert.ok(!s.prompt || !/Возглавить Чужих/.test(s.prompt.title || ''), 'declining ends the offer');
});

test('Carnomorph agility turns only the Small face into a miss, not every Original die face', () => {
  const { s, p } = game('carnomorphs', 'combat-route-agility');
  const it = spawnCarnomorph(s, 'shambler', p.room);
  const card = CARNOMORPH_ATTACK_CARDS.find((c) => c.other === 8);
  assert.ok(it && card);
  s.carnomorphAdaptations.shambler = 'agility';

  s.attackDeck = [card.id];
  s.attackDiscard = [];
  dealHits(s, p, it, 1, 0, { weapon: { item: 'scientistPistol' }, forcedRoll: 'one' });
  assert.equal(it.hits, 1, 'a natural One remains a hit with Agility');
  assert.deepEqual(s.attackDiscard, [card.id]);

  s.attackDeck = [card.id];
  s.attackDiscard = [];
  dealHits(s, p, it, 1, 0, { weapon: { item: 'scientistPistol' }, forcedRoll: 'small' });
  assert.equal(it.hits, 1, 'the Small face is negated by Agility');
  assert.equal(s.lastCombatFace, 'miss', 'the transformed face remains visible to follow-up effects');
  assert.deepEqual(s.attackDeck, [card.id], 'a converted miss does not draw a toughness card');
  assert.deepEqual(s.attackDiscard, []);
});
