// The solo tutorial mission: setup, progress after every command, story scenes. The mission uses
// the normal engine actions; its few hooks in the rules are in engine/tutorial-rules.mjs and the
// lesson texts in tutorial-lessons.mjs.
import { createGame } from './engine/core.mjs';
import { TRAIL_PARTS } from './data/trail-data.mjs';
import { normalizeLobbyExp } from './data/rules-data.mjs';
import { LEGMOVES, RUINS } from './data/gen-data.mjs';
import { LOC, log, maxShield, removeFrom, shuffle } from './engine/util.mjs';
import { ensureExplore } from './engine/explore.mjs';
import { ARD_SKELLIG, HENGFORS, KAER_SEREN, NOVIGRAD, tutorialRoadHand, tutorialStep, vampireLoc } from './engine/tutorial-rules.mjs';
import { run } from './engine/flow.mjs';
import { TUTORIAL_BATTLES, TUTORIAL_DROWNER_ID, TUTORIAL_SHADOW_ID, TUTORIAL_SHADOW_LIFE, TUTORIAL_SORCERESS, TUTORIAL_VAMPIRE_ID } from './data/tutorial-data.mjs';

/** The first voyage: calm — +1 card in phase III; danger — lose an elixir (there is none yet). */
export const TUTORIAL_VOYAGE = 'SK-EX-26';
const QUEST = 'CITY1-16';
const story = (state, text) => log(state, text, { kind: 'story' });
const practiceSlot = (state) => state.slots.find(s => s.practice);
const toFront = (arr, id) => { if (removeFrom(arr, id)) arr.unshift(id); };

/** The mountain monster waits at the quest's destination; if it is already gone, a new one comes. */
export function stageTutorialVillage(state, quest) {
    if (!state?.tutorial || quest?.id !== QUEST || quest.terrain !== 'mountain') return false;
    const slot = state.slots.find(s => s.terrain === quest.terrain && !s.practice);
    if (!slot) return false;
    if (slot.token !== quest.loc) {
        if (slot.token != null) state.locPiles[quest.terrain].push(slot.token);
        slot.token = quest.loc;
    }
    slot.mon = slot.mon || state.monsterStacks[1].pop() || state.chased[1].pop() || 'MON-01';
    return true;
}

/** questDone returns the village token to its pile; the active monster still occupies that spot. */
export function finishTutorialVillage(state, quest) {
    if (!state?.tutorial || quest?.id !== QUEST || !quest.terrain) return false;
    if (state.slots.some(s => s.mon && !s.practice && s.token === quest.loc)) removeFrom(state.locPiles[quest.terrain], quest.loc);
    return true;
}

export function createTutorialGame(name) {
    // The legendary hunt is introduced only at the finale so the true antagonist is not revealed
    // on the opening board. The remaining supported expansions are active throughout the mission.
    const exp = normalizeLobbyExp(['skellige', 'trail', ...TRAIL_PARTS.map(x => 'trail:' + x.id)], 'custom');
    const state = createGame({ seed: 20261221, players: [{ name, school: 'wolf' }], mode: 'custom', exp, balance: 'classic' });
    ensureExplore(state);
    toFront(state.explore.city, QUEST);
    toFront(state.sk.deck, TUTORIAL_VOYAGE);
    // One guaranteed ship at Каэр Серен, and Новиград stays free for the way back.
    state.sk.ships = [KAER_SEREN, ...state.sk.ships.filter(n => n !== KAER_SEREN && n !== NOVIGRAD).slice(0, 2)];
    // No random monster on the route of the first turns.
    const pile = state.locPiles.mountain;
    const slot = state.slots.find(s => s.terrain === 'mountain');
    if ([HENGFORS, 3, 11, ARD_SKELLIG].includes(slot.token)) {
        const pick = pile.findIndex(n => ![HENGFORS, 3, 11, ARD_SKELLIG].includes(n));
        [slot.token, pile[pick]] = [pile[pick], slot.token];
    }
    // The simplest level-I monster is reserved for the village battle.
    if (removeFrom(state.monsterStacks[1], 'MON-01')) {
        state.monsterStacks[2].push(slot.mon);
        slot.mon = 'MON-01';
    }
    // The hunting token (drawn from the end of the pile) lies on Ард Скеллиг, where the lessons go anyway.
    if (removeFrom(pile, ARD_SKELLIG)) pile.push(ARD_SKELLIG);
    // The first practice fight is an extra slot: it does not touch the three monsters of the game.
    removeFrom(pile, HENGFORS);
    state.slots.push({ terrain: 'mountain', token: HENGFORS, mon: TUTORIAL_DROWNER_ID, practice: true });
    const p = state.players[0];
    p.deck.unshift(...p.hand.splice(0));
    // One step to Хенгфорс — one mountain card, the red one.
    toFront(p.deck, 'W-START-04');
    // The cards Ламберт gives before the village battle must not be bought before.
    for (const id of TUTORIAL_BATTLES['MON-01'].gift) {
        const i = state.row.indexOf(id);
        if (i >= 0) state.row[i] = state.actionDeck.shift();
        removeFrom(state.actionDeck, id);
    }
    p.discard = [];
    state.tutorial = { id: 'old-world', version: 4, practice: {} };
    tutorialRoadHand(state, p);
    story(state, 'У ворот Каэр Морхена ждало письмо без подписи. Ламберт предлагает начать поиски в Хенгфорсе.');
    return state;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const skillSum = (p) => Object.values(p.skills).reduce((a, b) => a + b, 0);

/** Progress of the mission after an accepted command; `before` is the state in front of it. */
export function tutorialAfterCommand(state, before, seat, cmd) {
    const tut = state.tutorial, p = state.players[seat], old = before.players[seat];
    if (!tut || !p || !old) return;
    const done = tut.practice = tut.practice || {};
    if (p.loc === HENGFORS) done.go = true;
    if (p.hunts.length > old.hunts.length || p.trackTokens.mountain != null) done.hunt = true;
    if (cmd?.t === 'combo' && (cmd.ids || []).length >= 2) done.linkedCombo = true;
    const slot = practiceSlot(state);
    if (!state.fight && slot && !slot.mon && !done.firstFight) {
        done.firstFight = true;
        state.locPiles.mountain.unshift(HENGFORS);
        state.slots = state.slots.filter(s => !s.practice);
    }
    if (cmd?.t === 'loc' && p.loc === KAER_SEREN && skillSum(p) > skillSum(old)) done.training = true;
    if (p.loc === ARD_SKELLIG) done.island = true;
    if (p.loc === ARD_SKELLIG && old.loc === ARD_SKELLIG && skillSum(p) > skillSum(old)) done.islandSkill = true;
    if (p.loc === NOVIGRAD && done.islandSkill) done.novigrad = true;
    if (p.loc === NOVIGRAD && state.poker?.done && state.lastPoker && !same(state.poker, before.poker)) done.poker = true;
    // The monster at the village is gone: defeated or driven away, both save the people there.
    const mark = before.slots.find(s => s.mon && !s.practice && s.token === tut.villageLoc);
    if (mark && !state.slots.some(s => s.mon === mark.mon && s.token === mark.token)) done.monster = true;
    const taken = p.quests.find(q => q.id === QUEST), had = old.quests.find(q => q.id === QUEST);
    if (taken && !had) {
        done.villageTask = true;
        tut.villageLoc = taken.loc;
        stageTutorialVillage(state, taken);
        story(state, `Кмет просит осмотреть заросший плющом дом: ${LOC[taken.loc].name}.`);
    }
    if (had && !taken) {
        done.villageFound = true;
        finishTutorialVillage(state, had);
        tut.bandage = true;
    }
    // The quest event may lower the shield right before the battle; Ламберт patches the witcher up.
    if (tut.bandage && !state.prompt && !state.fight) {
        delete tut.bandage;
        p.shield = Math.max(p.shield, maxShield(state, p));
        alchemyKit(state, p);
        p.deck.unshift(...TUTORIAL_BATTLES['MON-01'].gift);
        story(state, 'Ламберт затягивает повязку и подаёт сумку: «Возьми. На площади это пригодится». В ней эликсир, бомба и мутаген; к бою добавлены пять сильных карт.');
    }
    if (cmd?.t === 'elixir') done.elixir = true;
    if (cmd?.t === 'bomb') done.bomb = true;
    if ((state.events || []).some(e => e.k === 'mutagen')) done.mutagen = true;
    if (p.turns >= 3 && done.novigrad) done.endTurn = true;
    if (state.stage === 'over' && state.legend?.mon === TUTORIAL_VAMPIRE_ID && state.winner === seat) done.finale = true;
    tutorialRoadHand(state, p);
}

/** An elixir, a bomb and a mutagen for the battle ahead, and the skill to use both potions in it. */
function alchemyKit(state, p) {
    const give = (deck, own, ids) => {
        if (own.some(x => ids.includes(x.split('#')[0]))) return;
        const i = deck.findIndex(x => ids.includes(x.split('#')[0]));
        own.push(i >= 0 ? deck.splice(i, 1)[0] : ids[0] + '#tut');
    };
    give(state.elixirDeck, p.elixirs, ['POTION-01']);
    give(state.bombDeck, p.bombs, ['BOMB-02', 'BOMB-03']);
    give(state.mutagenDeck, p.mutagens, ['MUT-05']);
    // The monster attacks first, and its bite («Алхимия −1») lands before the lesson's turn: one
    // spare charge keeps the crafted lesson («elixir, then bomb, then the combination») playable.
    p.skills.alchemy = Math.max(3, p.skills.alchemy);
}

/** Story buttons of the lesson card. They open the fifth turn. */
export function tutorialScene(state, seat, action) {
    const p = state.players[seat], step = tutorialStep(state), done = state.tutorial?.practice;
    if (!p || !state.tutorial || state.prompt || state.fight || state.turn?.phase !== 1) return { ok: false, err: 'Сначала завершите текущее решение.' };
    if (action === 'continue' && step === 'spirit') {
        done.spirit = true;
        state.events = [];
        state.queue.unshift({ op: 'memoryFight', seat, mon: TUTORIAL_SHADOW_ID, hero: TUTORIAL_SORCERESS, life: TUTORIAL_SHADOW_LIFE });
        run(state);
        return { ok: true };
    }
    if (action === 'continue' && step === 'defeat') {
        done.defeat = true;
        story(state, 'Воспоминание угасает. Чародейку убило существо, принявшее человеческий облик.');
        return { ok: true };
    }
    if (action === 'reveal' && step === 'falseLead') {
        alchemyKit(state, p);
        const ok = revealTutorialVampire(state, seat);
        tutorialRoadHand(state, p);
        return { ok };
    }
    return { ok: false };
}

/** Start the authored final encounter, using the actual Legendary Hunt combat and movement rules. */
export function revealTutorialVampire(state, seat) {
    const p = state.players[seat];
    if (!p || !state.tutorial || state.legend) return false;
    state.exp = [...new Set([...(state.exp || []), 'legendary'])];
    state.legend = {
        mon: TUTORIAL_VAMPIRE_ID, loc: vampireLoc(state) ?? p.loc, side: 'A', solo: 'easy',
        moveDeck: shuffle(state, LEGMOVES.map(x => x.id)).slice(0, 9), moveDiscard: [], lastMove: null,
        ruinPool: shuffle(state, RUINS.map(x => x.id)), ruins: {},
    };
    state.tutorial.practice.falseLead = true;
    story(state, 'След с площади ведёт к высшему вампиру. Начинается легендарная охота.');
    return true;
}
