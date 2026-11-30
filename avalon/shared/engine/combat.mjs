import { ENCOUNTERS } from '../data/cards-catalog.mjs';

/**
 * Initializes a combat encounter.
 */
export function startCombat(state, playerIndex, encounterData = null) {
  const player = state.players[playerIndex];

  // Draw 3 combat cards if hand is empty
  while (player.combatHand.length < 3 && (player.combatDeck.length > 0 || player.combatDiscard.length > 0)) {
    if (player.combatDeck.length === 0) {
      player.combatDeck = player.combatDiscard.sort(() => Math.random() - 0.5);
      player.combatDiscard = [];
    }
    const card = player.combatDeck.pop();
    if (card) player.combatHand.push(card);
  }

  // Pick encounter from catalog or fallback
  const enemy = encounterData || ENCOUNTERS[Math.floor(Math.random() * ENCOUNTERS.length)] || {
    id: 'enc_default',
    name: 'Одинокий разбойник',
    toughness: 6,
    attackTable: [
      { min: 0, max: 2, damage: 2, terror: 0, removeMarkers: 1 },
      { min: 3, max: 5, damage: 1, terror: 0, removeMarkers: 0 },
      { min: 6, max: 99, damage: 1, terror: 1, removeMarkers: 0 }
    ],
    tacticDamage: 2,
    reward: { exp: 1, food: 1 }
  };

  // Ensure default attack table and reward if missing
  if (!enemy.attackTable) {
    enemy.attackTable = [
      { min: 0, max: Math.floor(enemy.toughness / 2), damage: 2, terror: 0, removeMarkers: 0 },
      { min: Math.floor(enemy.toughness / 2) + 1, max: 99, damage: 1, terror: 0, removeMarkers: 0 }
    ];
  }
  if (!enemy.reward) enemy.reward = { exp: 1, food: 1 };
  if (!enemy.tacticDamage) enemy.tacticDamage = 2;

  state.activeCombat = {
    playerIndex,
    enemy,
    chain: [],
    markers: 0,
    block: 0,
    cardsPlayedThisTurn: 0,
    round: 1,
    turnPhase: 'player', // 'player' | 'resolved'
    log: [`Бой начался с врагом: ${enemy.name} (Стойкость: ${enemy.toughness})`]
  };

  return state.activeCombat;
}

/**
 * Evaluates whether a card can connect to the current combo chain.
 */
export function canConnectCard(card, chain, heroTraits) {
  // First card in chain always connects!
  if (chain.length === 0) return { canConnect: true, bonus: card.bonus || {} };

  // Free key unconditionally connects
  if (card.freeKey) return { canConnect: true, bonus: card.bonus || {} };

  // Trait requirements
  if (card.keyReq) {
    for (const [trait, reqVal] of Object.entries(card.keyReq)) {
      if ((heroTraits[trait] || 0) < reqVal) {
        return { canConnect: false, reason: `Требуется навык ${trait} >= ${reqVal}` };
      }
    }
  }

  return { canConnect: true, bonus: card.bonus || {} };
}

/**
 * Plays a combat card from hand into the chain.
 */
export function playCombatCard(state, cardIndex) {
  const combat = state.activeCombat;
  if (!combat) throw new Error('Бой не активен');
  if (combat.turnPhase !== 'player') throw new Error('Сейчас ход противника');

  const player = state.players[combat.playerIndex];
  if (cardIndex < 0 || cardIndex >= player.combatHand.length) {
    throw new Error('Карта не найдена в руке');
  }

  const card = player.combatHand[cardIndex];
  const connectResult = canConnectCard(card, combat.chain, player.traits);
  if (!connectResult.canConnect) {
    throw new Error(connectResult.reason || 'Ключи карты не соединяются');
  }

  // Remove card from hand and append to chain
  player.combatHand.splice(cardIndex, 1);
  combat.chain.push(card);
  combat.cardsPlayedThisTurn += 1;

  // Apply card bonuses
  const bonus = card.bonus || {};
  if (bonus.markers) {
    combat.markers += bonus.markers;
    combat.log.push(`${player.name} разыгрывает «${card.name}»: +${bonus.markers} маркер(ов).`);
  }
  if (bonus.block) {
    combat.block += bonus.block;
    combat.log.push(`Усилен блок: +${bonus.block}.`);
  }
  if (bonus.draw) {
    // Draw card
    if (player.combatDeck.length === 0 && player.combatDiscard.length > 0) {
      player.combatDeck = player.combatDiscard.sort(() => Math.random() - 0.5);
      player.combatDiscard = [];
    }
    const drawn = player.combatDeck.pop();
    if (drawn) {
      player.combatHand.push(drawn);
      combat.log.push(`Взята карта из колоды: «${drawn.name}».`);
    }
  }

  // Check victory condition
  if (combat.markers >= combat.enemy.toughness) {
    // Victory!
    return resolveCombatVictory(state);
  }

  return { status: 'continue', combat };
}

/**
 * Resolves player ending their attack turn, triggers enemy attack.
 */
export function endCombatPlayerTurn(state) {
  const combat = state.activeCombat;
  if (!combat) throw new Error('Бой не активен');
  const player = state.players[combat.playerIndex];

  let incomingDamage = 0;
  let horrorGain = 0;
  let markersLost = 0;

  if (combat.cardsPlayedThisTurn === 0) {
    // Tactic attack triggered!
    incomingDamage = combat.enemy.tacticDamage || 2;
    combat.log.push(`Вы не разыграли карт! Срабатывает тактика врага: урон ${incomingDamage}.`);
  } else {
    // Look up attack in attack table
    const row = combat.enemy.attackTable.find(
      r => combat.markers >= r.min && combat.markers <= r.max
    ) || combat.enemy.attackTable[0];

    incomingDamage = row.damage || 0;
    horrorGain = row.terror || 0;
    markersLost = row.removeMarkers || 0;

    combat.log.push(`Атака врага (строка ${row.min}-${row.max}): урон ${incomingDamage}, ужас +${horrorGain}.`);
  }

  // Apply block
  const actualDamage = Math.max(0, incomingDamage - combat.block);
  combat.block = 0; // Block resets each round
  if (markersLost > 0) {
    combat.markers = Math.max(0, combat.markers - markersLost);
    combat.log.push(`Потеряно маркеров превосходства: ${markersLost}.`);
  }

  if (actualDamage > 0) {
    player.health = Math.max(0, player.health - actualDamage);
    combat.log.push(`${player.name} получает ${actualDamage} урона! (Здоровье: ${player.health})`);
  } else {
    combat.log.push(`Атака врага полностью заблокирована!`);
  }

  if (horrorGain > 0) {
    player.terror = Math.min(player.maxTerror, player.terror + horrorGain);
    combat.log.push(`${player.name} получает ${horrorGain} ужаса.`);
  }

  // Check defeat
  if (player.health <= 0) {
    player.isDying = true;
    combat.log.push(`Персонаж ${player.name} повержен и находится при смерти!`);
    state.activeCombat = null;
    return { status: 'defeat', player };
  }

  // Round reset: draw 1 card
  combat.cardsPlayedThisTurn = 0;
  combat.round += 1;

  if (player.combatDeck.length === 0 && player.combatDiscard.length > 0) {
    player.combatDeck = player.combatDiscard.sort(() => Math.random() - 0.5);
    player.combatDiscard = [];
  }
  const drawn = player.combatDeck.pop();
  if (drawn) {
    player.combatHand.push(drawn);
  }

  return { status: 'round_start', combat };
}

/**
 * Resolves victory when markers >= toughness.
 */
function resolveCombatVictory(state) {
  const combat = state.activeCombat;
  const player = state.players[combat.playerIndex];
  const enemy = combat.enemy;

  combat.log.push(`Враг ${enemy.name} повержен! Победа!`);

  // Award loot
  const reward = enemy.reward || { exp: 1 };
  if (reward.exp) player.resources.exp = (player.resources.exp || 0) + reward.exp;
  if (reward.food) player.resources.food = (player.resources.food || 0) + reward.food;
  if (reward.wealth) player.resources.wealth = (player.resources.wealth || 0) + reward.wealth;

  // Discard chain into player combat discard
  player.combatDiscard.push(...combat.chain);
  state.activeCombat = null;

  return {
    status: 'victory',
    enemyName: enemy.name,
    reward
  };
}

/**
 * Player retreats from combat.
 */
export function retreatCombat(state) {
  const combat = state.activeCombat;
  if (!combat) throw new Error('Бой не активен');
  const player = state.players[combat.playerIndex];

  // Spend 1 energy to retreat
  if (player.energy < 1) throw new Error('Недостаточно энергии для отступления (требуется 1)');
  player.energy -= 1;

  // Suffer opportunity attack
  const retreatDamage = 1;
  player.health = Math.max(1, player.health - retreatDamage);

  // Discard chain
  player.combatDiscard.push(...combat.chain);
  state.activeCombat = null;

  return {
    status: 'retreated',
    message: `${player.name} успешно отступил из боя, получив ${retreatDamage} урона.`
  };
}
