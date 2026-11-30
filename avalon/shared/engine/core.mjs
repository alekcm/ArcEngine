import { initCharacter } from './characters.mjs';
import { initLocations, areLocationsAdjacent, revealAroundMenhir, LOCATION_COORDS } from './locations.mjs';
import { LOCATIONS } from '../data/cards-catalog.mjs';
import { initMenhirs, decayMenhirsAtDawn, activateMenhir as activateMenhirInternal, isLocationProtectedByMenhir } from './menhirs.mjs';
import { startExploration, makeJournalChoice } from './journal.mjs';
import { startCombat, playCombatCard, endCombatPlayerTurn, retreatCombat } from './combat.mjs';
import { startDiplomacy, playDiplomacyCard, endDiplomacyPlayerTurn } from './diplomacy.mjs';
import { CHAPTER_MISSIONS, drawDailyEvent } from './events.mjs';
import { addItemToPlayer, equipItem as equipItemInternal, unequipItem as unequipItemInternal } from './items.mjs';

/**
 * Calculates EXP cost to increase a characteristic following the rulebook p. 11 formula:
 * 2 EXP for 1st in pair, 4 for 2nd, 6 for 3rd, 8 for 4th, 10 for 5th+.
 */
export function getTraitUpgradeCost(player, traitName) {
  const PAIRS = [
    ['aggression', 'empathy'],
    ['courage', 'caution'],
    ['practicality', 'spirituality']
  ];
  const pair = PAIRS.find(p => p.includes(traitName));
  if (!pair) return 2;
  const currentTotal = (player.traits[pair[0]] || 0) + (player.traits[pair[1]] || 0);
  return Math.min(10, (currentTotal + 1) * 2);
}

/**
 * Creates a brand new Fall of Avalon game state.
 */
export function createGame(options = {}) {
  const configs = options.playerConfigs || [{ seatIndex: 0, charId: 'beor' }];
  const players = configs.map((cfg, idx) => initCharacter(cfg.charId, cfg.seatIndex ?? idx));
  const locations = initLocations();
  const menhirs = initMenhirs(players.length);

  const state = {
    day: 1,
    phase: 'day', // 'day' | 'combat' | 'diplomacy' | 'journal' | 'night'
    activePlayerIndex: 0,
    players,
    locations,
    menhirs,
    currentChapter: 1,
    currentMission: { ...CHAPTER_MISSIONS[1] },
    currentEvent: drawDailyEvent(1),
    achievements: new Set(),
    secrets: new Set(),
    activeCombat: null,
    activeDiplomacy: null,
    activeJournal: null,
    log: [
      'Добро пожаловать в «Осквернённый Грааль: Падение Авалона»!',
      'Глава 1: Странствие начинается. Менгир в Куанахте (101) угасает.'
    ]
  };

  return state;
}

/**
 * Executes a player action in the game.
 */
export function applyAction(state, action) {
  const player = state.players[state.activePlayerIndex];
  if (!player) throw new Error('Активный игрок не найден');

  switch (action.type) {
    case 'TRAVEL': {
      const targetId = action.targetLocationId;
      if (!areLocationsAdjacent(player.locationId, targetId)) {
        throw new Error(`Локация ${targetId} не граничит с вашей текущей локацией (${player.locationId})`);
      }

      // If location is not yet placed, check if it's protected by menhir and reveal it
      if (!state.locations[targetId]) {
        if (!isLocationProtectedByMenhir(targetId, state.menhirs)) {
          throw new Error('Локация поглощена тьмой искаженья');
        }
        const def = LOCATIONS[targetId];
        state.locations[targetId] = {
          id: targetId,
          name: def ? def.name : `Локация ${targetId}`,
          action: def ? def.action : null,
          hasMenhir: !!(def && def.hasMenhir),
          hasDream: !!(def && def.hasDream),
          cardId: def ? def.cardId : null,
          image: def ? def.image : null,
          coords: LOCATION_COORDS[targetId] || { x: 0, y: 0 },
          isRevealed: true,
          timeCounters: 0
        };
      }

      const travelCost = 1 + (state.currentEvent?.travelCostMod || 0);
      if (player.energy < travelCost) {
        throw new Error(`Недостаточно энергии для перехода (требуется ${travelCost})`);
      }

      player.energy -= travelCost;
      const prevLoc = player.locationId;
      player.locationId = targetId;
      state.log.push(`${player.name} перемещается из ${prevLoc} в ${state.locations[targetId].name} (${targetId}). Потрачено ${travelCost} энергии.`);
      return { ok: true };
    }

    case 'EXPLORE': {
      const res = startExploration(state, state.activePlayerIndex);
      if (res.status === 'error') throw new Error(res.message);
      state.phase = 'journal';
      state.log.push(`${player.name} исследует локацию ${state.locations[player.locationId].name}.`);
      return { ok: true, journal: res };
    }

    case 'JOURNAL_CHOICE': {
      const res = makeJournalChoice(state, action.choiceIndex, action.roll);
      if (res.status === 'closed') {
        state.phase = 'day';
        state.log.push(`Исследование завершено: ${res.message || ''}`);
      } else if (res.status === 'encounter') {
        state.phase = 'combat';
        startCombat(state, state.activePlayerIndex);
      } else if (res.status === 'secret') {
        state.phase = 'day';
        state.log.push(`Открыта тайна #${res.secretNum}: «${res.secret?.title || ''}»!`);
      }
      return { ok: true, result: res };
    }

    case 'ACTIVATE_MENHIR': {
      const locId = player.locationId;
      const costEnergy = 2;
      const costMagic = 1;
      if (player.energy < costEnergy) throw new Error(`Для активации менгира нужно ${costEnergy} энергии`);
      if ((player.resources.magic || 0) < costMagic) throw new Error(`Для активации менгира нужно ${costMagic} магии`);

      player.energy -= costEnergy;
      player.resources.magic -= costMagic;

      const res = activateMenhirInternal(state, locId, state.activePlayerIndex);
      const newlyRevealed = revealAroundMenhir(state.locations, locId);

      state.log.push(`${player.name} пробуждает древний Менгир в ${state.locations[locId].name}! Счётчик установлен на ${res.dial}.`);
      if (newlyRevealed.length > 0) {
        state.log.push(`Свет менгира разгоняет туман искаженья, открыты локации: ${newlyRevealed.join(', ')}.`);
      }

      if (state.currentChapter === 1 && state.currentMission.targetMenhirs?.includes(locId)) {
        state.log.push(`*** ЗАДАНИЕ ВЫПОЛНЕНО: Глава 1 завершена! ***`);
        state.log.push(`Получена награда: +2 опыта, +1 магия каждому герою.`);
        for (const p of state.players) {
          p.resources.exp += 2;
          p.resources.magic += 1;
        }
        state.currentChapter = 2;
        state.currentMission = { ...CHAPTER_MISSIONS[2] };
      }

      return { ok: true, res, newlyRevealed };
    }

    case 'HERO_ACTION': {
      if (player.energy < 1) throw new Error('Недостаточно энергии (требуется 1)');
      player.energy -= 1;

      if (player.id === 'beor') {
        const forged = addItemToPlayer(player, {
          id: `item_craft_${Date.now()}`,
          name: 'Кованый топор',
          type: 'weapon',
          text: '+2 маркера в бою при трате 1 энергии'
        });
        state.log.push(`${player.name} выковал предмет: «${forged.name}»!`);
      } else if (player.id === 'ailei') {
        player.health = Math.min(player.maxHealth, player.health + 1);
        state.log.push(`${player.name} применяет целебные травы и восстанавливает 1 здоровье (текущее: ${player.health}).`);
      } else if (player.id === 'maggot') {
        player.resources.magic = Math.min(4, (player.resources.magic || 0) + 1);
        state.log.push(`${player.name} погружается в транс и восстанавливает 1 магию.`);
      } else if (player.id === 'arev') {
        player.resources.exp += 1;
        state.log.push(`${player.name} исследует окрестные тропы и получает 1 опыт.`);
      } else {
        player.resources.wealth += 1;
        state.log.push(`${player.name} находит полезные припасы (+1 богатство).`);
      }
      return { ok: true };
    }

    case 'LOCATION_ACTION': {
      const loc = state.locations[player.locationId];
      if (player.energy < 1) throw new Error('Недостаточно энергии (требуется 1)');
      player.energy -= 1;

      player.resources.food = (player.resources.food || 0) + 1;
      state.log.push(`${player.name} выполняет действие локации «${loc.name}» и добывает 1 еду.`);
      return { ok: true };
    }

    case 'COMBAT_PLAY_CARD': {
      const res = playCombatCard(state, action.cardIndex);
      if (res.status === 'victory') {
        state.phase = 'day';
        state.log.push(`Бой выигран! Получена награда: опыт +${res.reward?.exp || 1}.`);
      }
      return { ok: true, result: res };
    }

    case 'COMBAT_END_TURN': {
      const res = endCombatPlayerTurn(state);
      if (res.status === 'defeat') {
        state.phase = 'day';
        state.log.push(`Поражение в бою! Герой теряет силы.`);
      }
      return { ok: true, result: res };
    }

    case 'COMBAT_RETREAT': {
      const res = retreatCombat(state);
      state.phase = 'day';
      state.log.push(res.message);
      return { ok: true, result: res };
    }

    case 'DIPLOMACY_PLAY_CARD': {
      const res = playDiplomacyCard(state, action.cardIndex);
      if (res.status === 'victory') {
        state.phase = 'day';
        state.log.push(`Переговоры завершены успехом!`);
      }
      return { ok: true, result: res };
    }

    case 'DIPLOMACY_END_TURN': {
      const res = endDiplomacyPlayerTurn(state);
      if (res.status === 'failure') {
        state.phase = 'day';
        state.log.push(`Провал переговоров.`);
      }
      return { ok: true, result: res };
    }

    case 'EQUIP_ITEM': {
      const res = equipItemInternal(player, action.itemIndex);
      state.log.push(`${player.name} экипирует: «${res.item.name}».`);
      return { ok: true, result: res };
    }

    case 'UNEQUIP_ITEM': {
      const res = unequipItemInternal(player, action.slot);
      if (res) state.log.push(`${player.name} снимает: «${res.name}».`);
      return { ok: true, result: res };
    }

    case 'LEVEL_UP': {
      const trait = action.trait;
      if (player.traits[trait] === undefined) throw new Error('Неизвестная характеристика');
      const cost = getTraitUpgradeCost(player, trait);
      if ((player.resources.exp || 0) < cost) {
        throw new Error(`Недостаточно опыта: требуется ${cost} EXP (текущий: ${player.resources.exp || 0})`);
      }

      player.resources.exp -= cost;
      player.traits[trait] += 1;
      state.log.push(`${player.name} развивает «${trait}» до уровня ${player.traits[trait]} (потрачено ${cost} опыта)!`);
      return { ok: true, newLevel: player.traits[trait], cost };
    }

    case 'PASS': {
      player.passed = true;
      state.log.push(`${player.name} заканчивает свои действия на сегодня.`);

      const allPassed = state.players.every(p => p.passed);
      if (allPassed) {
        endDay(state);
      } else {
        let nextIdx = (state.activePlayerIndex + 1) % state.players.length;
        while (state.players[nextIdx].passed) {
          nextIdx = (nextIdx + 1) % state.players.length;
        }
        state.activePlayerIndex = nextIdx;
      }
      return { ok: true };
    }

    default:
      throw new Error(`Неизвестное действие: ${action.type}`);
  }
}

/**
 * Resolves Night phase and triggers Dawn of the next day.
 */
export function endDay(state) {
  state.phase = 'night';
  state.log.push(`--- Наступает ночь Дня ${state.day} ---`);

  for (const p of state.players) {
    if (p.resources.food > 0) {
      p.resources.food -= 1;
      p.health = Math.min(p.maxHealth, p.health + 1);
      p.terror = Math.max(0, p.terror - 1);
      state.log.push(`${p.name} поел: +1 здоровье, -1 ужас.`);
    } else {
      p.health = Math.max(1, p.health - 1);
      p.terror = Math.min(p.maxTerror, p.terror + 1);
      state.log.push(`${p.name} голодает: -1 здоровье, +1 ужас.`);
    }

    p.energy = p.maxEnergy;
    p.passed = false;
  }

  state.day += 1;
  state.log.push(`=== Рассвет Дня ${state.day} ===`);

  const decayRes = decayMenhirsAtDawn(state.menhirs, state.locations, state.players);
  state.menhirs = decayRes.menhirs;
  state.locations = decayRes.locations;
  state.players = decayRes.players;

  if (decayRes.extinguished.length > 0) {
    state.log.push(`ВНИМАНИЕ! Менгир в локации ${decayRes.extinguished.join(', ')} угас!`);
  }
  if (decayRes.lostLocations.length > 0) {
    state.log.push(`Туман искаженья поглотил локации: ${decayRes.lostLocations.join(', ')}.`);
  }

  state.currentEvent = drawDailyEvent(state.day);
  state.log.push(`Событие дня: «${state.currentEvent.name}» — ${state.currentEvent.desc}`);

  state.activePlayerIndex = 0;
  state.phase = 'day';
}

/**
 * Serializes state to pure JSON for saving/networking.
 */
export function serializeState(state) {
  return JSON.stringify(state, (key, value) => {
    if (value instanceof Set) {
      return { _isSet: true, values: Array.from(value) };
    }
    return value;
  });
}

/**
 * Deserializes state from JSON.
 */
export function deserializeState(json) {
  return JSON.parse(json, (key, value) => {
    if (value && value._isSet) {
      return new Set(value.values);
    }
    return value;
  });
}
