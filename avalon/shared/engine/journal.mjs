import { JOURNAL_ENTRIES } from '../data/journal-data.mjs';
import { SECRETS_DATA } from '../data/secrets-data.mjs';

/**
 * Starts exploring the current location.
 */
export function startExploration(state, playerIndex) {
  const player = state.players[playerIndex];
  const locId = player.locationId;
  const journal = JOURNAL_ENTRIES[locId];

  if (!journal) {
    return {
      status: 'error',
      message: `В журнале исследований нет записей для локации ${locId}`
    };
  }

  // Cost: 1 energy to explore (rulebook p. 9)
  if (player.energy < 1) {
    return {
      status: 'error',
      message: 'Недостаточно энергии для исследования локации (требуется 1)'
    };
  }
  player.energy -= 1;

  // Check redirects from intro
  const intro = journal.strophes.intro;
  let currentStropheId = 'intro';

  if (intro && intro.redirects) {
    for (const r of intro.redirects) {
      if (r.cond?.achievement && state.achievements.has(r.cond.achievement)) {
        currentStropheId = r.to;
        break;
      }
      if (r.cond?.secret && state.secrets.has(r.cond.secret)) {
        currentStropheId = r.to;
        break;
      }
    }
  }

  const strophe = journal.strophes[currentStropheId] || intro;

  state.activeJournal = {
    locationId: locId,
    playerIndex,
    currentStropheId,
    history: [currentStropheId]
  };

  return {
    status: 'ok',
    strophe,
    locationName: journal.name
  };
}

/**
 * Resolves a choice made by player in the journal dialog.
 */
export function makeJournalChoice(state, choiceIndex, rollValue = null) {
  if (!state.activeJournal) {
    throw new Error('Нет активного исследования');
  }

  const { locationId, playerIndex, currentStropheId } = state.activeJournal;
  const player = state.players[playerIndex];
  const journal = JOURNAL_ENTRIES[locationId];
  if (!journal) throw new Error('Данные локации не найдены');

  const currentStrophe = journal.strophes[currentStropheId];
  if (!currentStrophe || !currentStrophe.choices || !currentStrophe.choices[choiceIndex]) {
    throw new Error('Недопустимый выбор строфы');
  }

  const choice = currentStrophe.choices[choiceIndex];

  // Validate requirements
  if (choice.req) {
    if (choice.req.noMenhir) {
      const hasMenhir = state.menhirs.some(m => m.locationId === locationId);
      if (hasMenhir) throw new Error('Действие доступно только если менгир угас');
    }
    for (const [trait, val] of Object.entries(choice.req)) {
      if (trait !== 'noMenhir' && (player.traits[trait] || 0) < val) {
        throw new Error(`Требуется ${trait} >= ${val}`);
      }
    }
  }

  // Pay costs
  if (choice.cost) {
    for (const [res, val] of Object.entries(choice.cost)) {
      if (res === 'energy') {
        if (player.energy < val) throw new Error(`Недостаточно энергии (${val})`);
        player.energy -= val;
      } else {
        if ((player.resources[res] || 0) < val) throw new Error(`Недостаточно ресурса ${res} (${val})`);
        player.resources[res] -= val;
      }
    }
  }

  // Handle direct gains from choice
  if (choice.gain) {
    for (const [res, val] of Object.entries(choice.gain)) {
      if (res === 'energy') player.energy = Math.min(player.maxEnergy, player.energy + val);
      else if (res === 'health') player.health = Math.min(player.maxHealth, player.health + val);
      else if (res === 'terror') player.terror = Math.max(0, Math.min(player.maxTerror, player.terror + val));
      else player.resources[res] = (player.resources[res] || 0) + val;
    }
  }

  // Navigation / destination
  const target = choice.to;

  if (target === 'exit') {
    state.activeJournal = null;
    return { status: 'closed', message: 'Исследование окончено.' };
  }

  if (target === 'encounter') {
    state.activeJournal = null;
    // Trigger encounter
    return { status: 'encounter', encounterType: currentStrophe.encounter || 'gray' };
  }

  if (String(target).startsWith('secret_')) {
    const secretNum = parseInt(target.replace('secret_', ''), 10);
    const secret = SECRETS_DATA[secretNum];
    state.secrets.add(secretNum);
    state.activeJournal = null;
    return {
      status: 'secret',
      secretNum,
      secret
    };
  }

  // Move to next strophe
  const nextStrophe = journal.strophes[target];
  if (!nextStrophe) {
    state.activeJournal = null;
    return { status: 'closed', message: `Строфа ${target} отсутствует. Исследование окончено.` };
  }

  state.activeJournal.currentStropheId = target;
  state.activeJournal.history.push(target);

  // Apply strophe rewards or rolls
  if (nextStrophe.reward?.achievement) {
    state.achievements.add(`${nextStrophe.reward.achievement}_${nextStrophe.reward.part || 1}`);
  }
  if (nextStrophe.gain) {
    for (const [res, val] of Object.entries(nextStrophe.gain)) {
      if (res === 'energy') player.energy = Math.min(player.maxEnergy, player.energy + val);
      else if (res === 'health') player.health = Math.min(player.maxHealth, player.health + val);
      else if (res === 'terror') player.terror = Math.max(0, Math.min(player.maxTerror, player.terror + val));
      else player.resources[res] = (player.resources[res] || 0) + val;
    }
  }

  return {
    status: 'ok',
    strophe: nextStrophe
  };
}
