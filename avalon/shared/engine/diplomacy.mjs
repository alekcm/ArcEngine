/**
 * Initializes a diplomacy encounter.
 */
export function startDiplomacy(state, playerIndex, encounterData = null) {
  const player = state.players[playerIndex];

  // Draw 3 diplomacy cards if needed
  while (player.diplomacyHand.length < 3 && (player.diplomacyDeck.length > 0 || player.diplomacyDiscard.length > 0)) {
    if (player.diplomacyDeck.length === 0) {
      player.diplomacyDeck = player.diplomacyDiscard.sort(() => Math.random() - 0.5);
      player.diplomacyDiscard = [];
    }
    const card = player.diplomacyDeck.pop();
    if (card) player.diplomacyHand.push(card);
  }

  const opponent = encounterData || {
    name: 'Подозрительный страж',
    targetSympathy: 3,
    failSympathy: -3,
    reactionTable: [
      { min: -3, max: -1, shift: -1, terror: 1 },
      { min: 0, max: 1, shift: 0, terror: 0 },
      { min: 2, max: 3, shift: 1, terror: 0 }
    ],
    reward: { glory: 1, exp: 1 }
  };

  state.activeDiplomacy = {
    playerIndex,
    opponent,
    sympathy: 0,
    chain: [],
    round: 1,
    cardsPlayedThisTurn: 0,
    log: [`Начаты переговоры: ${opponent.name}. Шкала симпатии: 0.`]
  };

  return state.activeDiplomacy;
}

/**
 * Plays a diplomacy card.
 */
export function playDiplomacyCard(state, cardIndex) {
  const dip = state.activeDiplomacy;
  if (!dip) throw new Error('Переговоры не активны');

  const player = state.players[dip.playerIndex];
  if (cardIndex < 0 || cardIndex >= player.diplomacyHand.length) {
    throw new Error('Карта не найдена в руке');
  }

  const card = player.diplomacyHand[cardIndex];

  // Validate trait requirement if any
  if (card.keyReq) {
    for (const [trait, val] of Object.entries(card.keyReq)) {
      if ((player.traits[trait] || 0) < val) {
        throw new Error(`Требуется ${trait} >= ${val}`);
      }
    }
  }

  player.diplomacyHand.splice(cardIndex, 1);
  dip.chain.push(card);
  dip.cardsPlayedThisTurn += 1;

  if (card.bonus?.sympathy) {
    dip.sympathy = Math.min(dip.opponent.targetSympathy, dip.sympathy + card.bonus.sympathy);
    dip.log.push(`${player.name} разыгрывает «${card.name}»: симпатия ${dip.sympathy}.`);
  }

  if (dip.sympathy >= dip.opponent.targetSympathy) {
    // Diplomacy victory!
    return resolveDiplomacyVictory(state);
  }

  return { status: 'continue', diplomacy: dip };
}

/**
 * Ends player turn in diplomacy, resolves opponent reaction.
 */
export function endDiplomacyPlayerTurn(state) {
  const dip = state.activeDiplomacy;
  if (!dip) throw new Error('Переговоры не активны');
  const player = state.players[dip.playerIndex];

  // Opponent reaction
  const row = (dip.opponent.reactionTable || []).find(
    r => dip.sympathy >= r.min && dip.sympathy <= r.max
  ) || { shift: 0, terror: 0 };

  dip.sympathy += row.shift;
  dip.log.push(`Реакция собеседника: сдвиг симпатии на ${row.shift} (итого: ${dip.sympathy}).`);

  if (row.terror) {
    player.terror = Math.min(player.maxTerror, player.terror + row.terror);
    dip.log.push(`${player.name} получает ${row.terror} ужаса от недоверия.`);
  }

  if (dip.sympathy <= dip.opponent.failSympathy) {
    dip.log.push('Переговоры с треском провалились!');
    state.activeDiplomacy = null;
    return { status: 'failure', player };
  }

  // Draw 1 card
  dip.cardsPlayedThisTurn = 0;
  dip.round += 1;

  if (player.diplomacyDeck.length === 0 && player.diplomacyDiscard.length > 0) {
    player.diplomacyDeck = player.diplomacyDiscard.sort(() => Math.random() - 0.5);
    player.diplomacyDiscard = [];
  }
  const drawn = player.diplomacyDeck.pop();
  if (drawn) player.diplomacyHand.push(drawn);

  return { status: 'round_start', diplomacy: dip };
}

function resolveDiplomacyVictory(state) {
  const dip = state.activeDiplomacy;
  const player = state.players[dip.playerIndex];
  dip.log.push(`Переговоры успешно завершены! Вы завоевали расположение.`);

  const reward = dip.opponent.reward || { glory: 1 };
  if (reward.glory) player.resources.glory = (player.resources.glory || 0) + reward.glory;
  if (reward.exp) player.resources.exp = (player.resources.exp || 0) + reward.exp;

  player.diplomacyDiscard.push(...dip.chain);
  state.activeDiplomacy = null;

  return {
    status: 'victory',
    reward
  };
}
