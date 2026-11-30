import { CHARACTERS } from '../data/cards-catalog.mjs';

/**
 * Creates default combat and diplomacy deck for a character.
 */
export function createStarterDecks(charId) {
  const combatDeck = [
    { id: `${charId}_c1`, name: 'Нападение', type: 'combat', keyReq: { aggression: 1 }, freeKey: true, bonus: { markers: 1 }, text: 'Нанесите 1 урон врагу.' },
    { id: `${charId}_c2`, name: 'Оборона', type: 'combat', keyReq: { caution: 1 }, magicKey: true, bonus: { block: 2 }, text: 'Уменьшите урон следующей атаки на 2.' },
    { id: `${charId}_c3`, name: 'Бросок', type: 'combat', keyReq: { courage: 1 }, freeKey: true, bonus: { markers: 2 }, text: 'Добавьте 2 маркера превосходства.' },
    { id: `${charId}_c4`, name: 'Бешенство', type: 'combat', keyReq: { aggression: 2 }, magicKey: true, bonus: { markers: 3 }, text: 'Потеряйте 1 энергию: нанесите 3 урона.' },
    { id: `${charId}_c5`, name: 'Быстрый выпад', type: 'combat', keyReq: { practicality: 1 }, freeKey: true, bonus: { draw: 1 }, text: 'Возьмите 1 карту из колоды.' },
    { id: `${charId}_c6`, name: 'Удар щитом', type: 'combat', keyReq: { courage: 1 }, bonus: { block: 1, markers: 1 }, text: 'Блокируйте 1 урон и добавьте 1 маркер.' },
    { id: `${charId}_c7`, name: 'Яростный натиск', type: 'combat', keyReq: { aggression: 1 }, bonus: { markers: 2 }, text: 'Добавьте 2 маркера.' },
    { id: `${charId}_c8`, name: 'Хладнокровие', type: 'combat', keyReq: { caution: 1 }, bonus: { block: 1 }, text: 'Уменьшите урон на 1.' },
    { id: `${charId}_c9`, name: 'Рассекающий взмах', type: 'combat', keyReq: { aggression: 2 }, bonus: { markers: 2 }, text: 'Нанесите 2 урона.' },
    { id: `${charId}_c10`, name: 'Второе дыхание', type: 'combat', keyReq: { spirituality: 1 }, bonus: { energy: 1 }, text: 'Восстановите 1 энергию.' },
    { id: `${charId}_c11`, name: 'Удар исподтишка', type: 'combat', keyReq: { practicality: 1 }, bonus: { markers: 1, draw: 1 }, text: '1 урон и добор карты.' },
    { id: `${charId}_c12`, name: 'Каменная стойка', type: 'combat', keyReq: { courage: 2 }, bonus: { block: 3 }, text: 'Блокируйте 3 урона.' },
    { id: `${charId}_c13`, name: 'Разрубание', type: 'combat', keyReq: { aggression: 1 }, bonus: { markers: 1 }, text: '1 урон.' },
    { id: `${charId}_c14`, name: 'Точный укол', type: 'combat', keyReq: { practicality: 1 }, bonus: { markers: 2 }, text: '2 урона.' },
    { id: `${charId}_c15`, name: 'Преодоление боли', type: 'combat', keyReq: { courage: 1 }, bonus: { markers: 1 }, text: 'Добавьте 1 маркер.' }
  ];

  const diplomacyDeck = [
    { id: `${charId}_d1`, name: 'Внушение', type: 'diplomacy', keyReq: { empathy: 1 }, bonus: { sympathy: 1 }, text: 'Сдвиньте маркер симпатии на +1.' },
    { id: `${charId}_d2`, name: 'Терпение', type: 'diplomacy', keyReq: { caution: 1 }, bonus: { sympathy: 1 }, text: 'Сдвиньте маркер симпатии на +1.' },
    { id: `${charId}_d3`, name: 'Убеждение', type: 'diplomacy', keyReq: { empathy: 2 }, bonus: { sympathy: 2 }, text: 'Сдвиньте маркер симпатии на +2.' },
    { id: `${charId}_d4`, name: 'Твёрдость духа', type: 'diplomacy', keyReq: { spirituality: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d5`, name: 'Ловкий довод', type: 'diplomacy', keyReq: { practicality: 1 }, bonus: { draw: 1 }, text: 'Возьмите 1 карту.' },
    { id: `${charId}_d6`, name: 'Сочувствие', type: 'diplomacy', keyReq: { empathy: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d7`, name: 'Авторитет', type: 'diplomacy', keyReq: { courage: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d8`, name: 'Осторожное слово', type: 'diplomacy', keyReq: { caution: 1 }, bonus: { blockReaction: true }, text: 'Отмените следующую реакцию.' },
    { id: `${charId}_d9`, name: 'Взгляд в душу', type: 'diplomacy', keyReq: { spirituality: 2 }, bonus: { sympathy: 2 }, text: '+2 к симпатии.' },
    { id: `${charId}_d10`, name: 'Дипломатический такт', type: 'diplomacy', keyReq: { empathy: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d11`, name: 'Веский аргумент', type: 'diplomacy', keyReq: { practicality: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d12`, name: 'Искренность', type: 'diplomacy', keyReq: { empathy: 2 }, bonus: { sympathy: 2 }, text: '+2 к симпатии.' },
    { id: `${charId}_d13`, name: 'Внимательность', type: 'diplomacy', keyReq: { caution: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d14`, name: 'Сдержанность', type: 'diplomacy', keyReq: { spirituality: 1 }, bonus: { sympathy: 1 }, text: '+1 к симпатии.' },
    { id: `${charId}_d15`, name: 'Призыв к разуму', type: 'diplomacy', keyReq: { practicality: 2 }, bonus: { sympathy: 2 }, text: '+2 к симпатии.' }
  ];

  return { combatDeck, diplomacyDeck };
}

/**
 * Initializes a player character for the game.
 */
export function initCharacter(charId, seatIndex = 0) {
  const def = CHARACTERS[charId] || CHARACTERS.beor;
  const { combatDeck, diplomacyDeck } = createStarterDecks(charId);

  // Shuffle decks
  const shuffle = (arr) => arr.slice().sort(() => Math.random() - 0.5);

  return {
    seatIndex,
    id: def.id,
    name: def.name,
    title: def.title,
    color: def.color,
    colorCode: def.colorCode,
    model: def.model,
    texture: def.texture,
    // Life tracks
    health: def.health,
    maxHealth: def.health,
    energy: def.energy,
    maxEnergy: def.maxEnergy,
    terror: def.terror,
    maxTerror: 12,
    isExhausted: false,
    isDying: false,
    isMad: false,
    // Attributes
    traits: { ...def.traits },
    // Resources
    resources: { ...def.resources },
    // Action & Flaw
    action: { ...def.action },
    flaw: { ...def.flaw },
    // Decks & Hands
    combatDeck: shuffle(combatDeck),
    combatHand: [],
    combatDiscard: [],
    diplomacyDeck: shuffle(diplomacyDeck),
    diplomacyHand: [],
    diplomacyDiscard: [],
    // Inventory
    items: [],
    equipped: { weapon: null, shield: null, armor: null, companion: null, relic: null },
    // Location
    locationId: 101,
    passed: false
  };
}
