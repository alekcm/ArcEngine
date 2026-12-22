// Scripted solo onboarding setup. The mission uses normal engine actions and real cards/data.
import { createGame } from './engine/core.mjs';
import { TRAIL_PARTS } from './data/trail-data.mjs';
import { normalizeLobbyExp } from './data/rules-data.mjs';
import { LEGMOVES, RUINS } from './data/gen-data.mjs';
import { removeFrom, shuffle } from './engine/util.mjs';
import { ensureExplore } from './engine/explore.mjs';
import { TUTORIAL_VAMPIRE_ID } from './data/tutorial-data.mjs';

export const TUTORIAL_ROUTE_HAND = ['W-START-01', 'W-START-06', 'W-START-04', 'W-START-03'];

/** Keep the normal mountain marker on the quest's destination so the existing monster is the encounter. */
export function stageTutorialVillage(state, quest) {
    if (!state?.tutorial || quest?.id !== 'CITY1-16' || quest.terrain !== 'mountain') return false;
    const slot = state.slots.find(s => s.terrain === quest.terrain);
    if (!slot) return false;
    if (slot.token !== quest.loc) {
        state.locPiles[quest.terrain].push(slot.token);
        slot.token = quest.loc;
    }
    return true;
}

/** questDone returns the village token to its pile; the active monster still occupies that map spot. */
export function finishTutorialVillage(state, quest) {
    if (!state?.tutorial || quest?.id !== 'CITY1-16' || !quest.terrain) return false;
    const pile = state.locPiles[quest.terrain];
    const i = pile.indexOf(quest.loc);
    if (i >= 0) pile.splice(i, 1);
    return true;
}

export function createTutorialGame(name) {
    // The legendary hunt is introduced only at the finale so the true antagonist is not revealed
    // on the opening board. The remaining supported expansions are active throughout the mission.
    const exp = normalizeLobbyExp(['skellige', 'trail', ...TRAIL_PARTS.map(x => 'trail:' + x.id)], 'custom');
    const state = createGame({ seed: 20261221, players: [{ name, school: 'wolf' }], mode: 'custom', exp, balance: 'classic' });
    ensureExplore(state);
    if (state.explore.city.includes('CITY1-16')) {
        removeFrom(state.explore.city, 'CITY1-16');
        state.explore.city.unshift('CITY1-16');
    }
    // The opening itinerary is deterministic, but every move and action is still validated by
    // the regular engine. One guaranteed ship at the named port makes the sailing lesson reliable.
    state.sk.ships = [1, ...state.sk.ships.filter(n => n !== 1).slice(0, 2)];
    // Keep the opening route and island free of a coincidental monster encounter; the scripted
    // village battle reuses this already-dealt mountain monster later in the mission.
    const mountainSlot = state.slots.find(s => s.terrain === 'mountain');
    if (mountainSlot && [1, 2, 3, 6, 19].includes(mountainSlot.token)) {
        const pick = state.locPiles.mountain.findIndex(n => ![1, 2, 3, 6, 19].includes(n));
        if (pick >= 0) {
            const old = mountainSlot.token;
            mountainSlot.token = state.locPiles.mountain.splice(pick, 1)[0];
            state.locPiles.mountain.push(old);
        }
    }
    // A simple level-I monster is reserved for the village battle; no extra monster is spawned.
    if (mountainSlot && removeFrom(state.monsterStacks[1], 'MON-01')) {
        state.monsterStacks[2].push(mountainSlot.mon);
        mountainSlot.mon = 'MON-01';
    }
    const p = state.players[0];
    const available = [...p.hand, ...p.deck, ...p.discard];
    if (!TUTORIAL_ROUTE_HAND.every(id => available.includes(id))) throw new Error('Tutorial route cards are missing from the Wolf starter deck');
    const route = new Set(TUTORIAL_ROUTE_HAND);
    p.deck = available.filter(id => !route.has(id));
    p.hand = TUTORIAL_ROUTE_HAND.slice();
    p.discard = [];
    state.tutorial = { id: 'old-world', version: 1, chapter: 'route', practice: {}, scenes: {} };
    state.log.push({ text: 'Обучающая миссия: путь начинается в Каэр Морхене. В стартовой руке — 4 карты действий.', kind: 'story' });
    return state;
}

/** The first real monster victory unlocks a small, legal preparation kit for the later practice fight. */
export function grantTutorialKit(state, seat) {
    const p = state.players[seat];
    if (!p || !state.tutorial || state.tutorial.practice.kitReady) return;
    const elixir = state.elixirDeck.shift();
    const bomb = state.bombDeck?.shift();
    const mutagen = removeFrom(state.mutagenDeck || [], 'MUT-05') ? 'MUT-05' : null;
    if (elixir) p.elixirs.push(elixir);
    if (bomb) p.bombs.push(bomb);
    if (mutagen) p.mutagens.push(mutagen);
    state.tutorial.practice.kitReady = !!(elixir && bomb && mutagen);
    state.tutorial.chapter = 'preparation';
    state.log.push({ text: 'После первой победы: в запас добавлены эликсир, бомба и мутаген для практики перед финалом.', kind: 'story' });
}

/** Start the authored final encounter, using the actual Legendary Hunt combat and movement rules. */
export function revealTutorialVampire(state, seat) {
    const p = state.players[seat];
    if (!p || !state.tutorial || state.legend) return false;
    state.exp = [...new Set([...(state.exp || []), 'legendary'])];
    const moveDeck = shuffle(state, LEGMOVES.map(x => x.id)).slice(0, 9);
    state.legend = {
        mon: TUTORIAL_VAMPIRE_ID,
        loc: p.loc,
        side: 'A',
        solo: 'easy',
        moveDeck,
        moveDiscard: [],
        lastMove: null,
        ruinPool: shuffle(state, RUINS.map(x => x.id)),
        ruins: {},
    };
    state.tutorial.chapter = 'finale';
    state.tutorial.bossRevealed = true;
    state.log.push({ text: 'Раскрытие: истинный источник бед — высший вампир. Начинается легендарная охота по правилам игры.', kind: 'story' });
    return true;
}
