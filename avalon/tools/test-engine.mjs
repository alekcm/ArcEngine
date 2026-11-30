import assert from 'node:assert';
import { createGame, applyAction, serializeState, deserializeState } from '../shared/engine/core.mjs';
import { areLocationsAdjacent } from '../shared/engine/locations.mjs';
import { canConnectCard } from '../shared/engine/combat.mjs';

console.log('--- RUNNING AVALON ENGINE TEST SUITE ---');

// Test 1: Game Creation
console.log('Test 1: Game Creation');
const game = createGame({
  playerConfigs: [
    { seatIndex: 0, charId: 'beor' },
    { seatIndex: 1, charId: 'ailei' }
  ]
});
assert.strictEqual(game.players.length, 2, 'Should have 2 players');
assert.strictEqual(game.players[0].name, 'Беор');
assert.strictEqual(game.players[1].name, 'Айлей');
assert.strictEqual(game.locations[101].name, 'Деревня Куанахт');
assert.strictEqual(game.menhirs.length, 1);
assert.strictEqual(game.menhirs[0].locationId, 101);
assert.strictEqual(game.menhirs[0].dial, 6); // 8 - 2 players = 6
console.log('✓ Game creation passed.');

// Test 2: Location Adjacency
console.log('Test 2: Location Adjacency');
assert.ok(areLocationsAdjacent(101, 102), '101 is adjacent to 102');
assert.ok(areLocationsAdjacent(101, 103), '101 is adjacent to 103');
assert.ok(areLocationsAdjacent(101, 104), '101 is adjacent to 104');
assert.ok(areLocationsAdjacent(101, 105), '101 is adjacent to 105');
assert.ok(!areLocationsAdjacent(101, 108), '101 is not adjacent to 108');
console.log('✓ Adjacency passed.');

// Test 3: Travel
console.log('Test 3: Travel');
const initialEnergy = game.players[0].energy;
const travelCost = 1 + (game.currentEvent?.travelCostMod || 0);
applyAction(game, { type: 'TRAVEL', targetLocationId: 102 });
assert.strictEqual(game.players[0].locationId, 102, 'Hero moved to 102');
assert.strictEqual(game.players[0].energy, initialEnergy - travelCost, 'Energy reduced by travel cost');
console.log('✓ Travel passed.');

// Test 4: Exploration Journal
console.log('Test 4: Exploration Journal');
// Move back to 101
game.players[0].energy = 6;
applyAction(game, { type: 'TRAVEL', targetLocationId: 101 });
applyAction(game, { type: 'EXPLORE' });
assert.strictEqual(game.phase, 'journal');
assert.ok(game.activeJournal, 'Active journal initialized');

// Make choice 0 in intro: "Посетить тех, кто хорошо знал участников..."
applyAction(game, { type: 'JOURNAL_CHOICE', choiceIndex: 0 });
assert.strictEqual(game.activeJournal.currentStropheId, 3);

// In strophe 3, choice 0: pay 1 food to get strophe 2
applyAction(game, { type: 'JOURNAL_CHOICE', choiceIndex: 0 });
assert.strictEqual(game.activeJournal.currentStropheId, 2);
assert.ok(game.achievements.has('Судьба экспедиции_1'), 'Earned achievement part 1');

// Exit journal
applyAction(game, { type: 'JOURNAL_CHOICE', choiceIndex: 0 });
assert.strictEqual(game.phase, 'day');
console.log('✓ Journal exploration passed.');

// Test 5: Hero Action & Crafting
console.log('Test 5: Hero Action & Crafting');
game.players[0].energy = 4;
applyAction(game, { type: 'HERO_ACTION' });
assert.strictEqual(game.players[0].items.length, 1, 'Beor crafted an item');
console.log('✓ Hero action passed.');

// Test 6: Menhir Activation & Chapter 1 Completion
console.log('Test 6: Menhir Activation');
game.players[0].energy = 6;
game.players[0].resources.magic = 3;
applyAction(game, { type: 'TRAVEL', targetLocationId: 104 });
applyAction(game, { type: 'TRAVEL', targetLocationId: 106 });
applyAction(game, { type: 'ACTIVATE_MENHIR' });

assert.strictEqual(game.menhirs.length, 2, 'Two menhirs now active');
assert.strictEqual(game.currentChapter, 2, 'Chapter 1 completed!');
assert.strictEqual(game.currentMission.chapter, 2, 'Chapter 2 started');
console.log('✓ Menhir activation & Chapter completion passed.');

// Test 7: Combat
console.log('Test 7: Combat System');
import { startCombat } from '../shared/engine/combat.mjs';
startCombat(game, 0, {
  name: 'Бродячий мертвец',
  toughness: 3,
  attackTable: [{ min: 0, max: 99, damage: 1, terror: 0 }],
  reward: { exp: 2 }
});
assert.strictEqual(game.activeCombat.enemy.toughness, 3);

// Play a playable card
let rounds = 0;
while (game.activeCombat && rounds < 10) {
  rounds++;
  const hand = game.players[0].combatHand;
  const playableIdx = hand.findIndex(c => canConnectCard(c, game.activeCombat.chain, game.players[0].traits).canConnect);
  if (playableIdx >= 0) {
    applyAction(game, { type: 'COMBAT_PLAY_CARD', cardIndex: playableIdx });
  } else {
    applyAction(game, { type: 'COMBAT_END_TURN' });
  }
}
console.log('✓ Combat simulation passed.');

// Test 8: Serialization / Deserialization
console.log('Test 8: State Serialization');
const serialized = serializeState(game);
const deserialized = deserializeState(serialized);
assert.strictEqual(deserialized.day, game.day);
assert.strictEqual(deserialized.players[0].name, game.players[0].name);
assert.ok(deserialized.achievements instanceof Set, 'Achievements restored as Set');
console.log('✓ Serialization round-trip passed.');

console.log('--- ALL TESTS PASSED SUCCESSFULLY! ---');

// Test 9: Level Up Formula & Equipment
console.log('Test 9: Level Up Formula & Equipment');
game.players[0].resources.exp = 10;
const initialAggression = game.players[0].traits.aggression;
applyAction(game, { type: 'LEVEL_UP', trait: 'aggression' });
assert.strictEqual(game.players[0].traits.aggression, initialAggression + 1);
assert.strictEqual(game.players[0].resources.exp, 4); // 10 - 6 = 4

// Equipment
applyAction(game, { type: 'EQUIP_ITEM', itemIndex: 0 });
assert.ok(game.players[0].equipped.weapon, 'Equipped weapon');
applyAction(game, { type: 'UNEQUIP_ITEM', slot: 'weapon' });
assert.strictEqual(game.players[0].equipped.weapon, null, 'Unequipped weapon');
console.log('✓ Level Up & Equipment passed.');
