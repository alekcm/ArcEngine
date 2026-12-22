// Tutorial-only hooks of the rules engine. Every function is a no-op without `state.tutorial`,
// so ordinary games are not affected. Decisions: docs/witcher/02-decisions.md.
//
// The mission always takes exactly five turns. Each turn has its own list of tasks: everything else
// is closed until they are done, so a turn can be neither ended early nor stretched.
import { ADJ, CARDS, LOC, removeFrom } from './util.mjs';
import { TERRAIN_NAME } from '../data/rules-data.mjs';
import { TUTORIAL_BATTLES } from '../data/tutorial-data.mjs';

export const HENGFORS = 2, KAER_SEREN = 1, ARD_SKELLIG = 19, NOVIGRAD = 6;

export const TUTORIAL_TURNS = [
    ['go', 'hunt', 'firstFight'],
    ['training', 'island', 'islandSkill', 'novigrad', 'endTurn'],
    ['poker', 'villageTask'],
    ['villageFound', 'monster'],
    ['spirit', 'lastStand', 'defeat', 'falseLead', 'finale'],
];
/** The first unfinished task of the mission; the lesson text and the hooks are derived from it. */
export const TUTORIAL_STEPS = TUTORIAL_TURNS.flat();
export function tutorialStep(state) {
    const done = state.tutorial?.practice || {};
    return TUTORIAL_STEPS.find(s => !done[s]) || 'complete';
}
/** Where the task is done and which command does it. */
const PLACE = { go: () => HENGFORS, hunt: () => HENGFORS, firstFight: () => HENGFORS, training: () => KAER_SEREN, island: () => ARD_SKELLIG, islandSkill: () => ARD_SKELLIG, novigrad: () => NOVIGRAD, endTurn: () => NOVIGRAD, poker: () => NOVIGRAD, villageTask: () => NOVIGRAD, villageFound: (s) => s.tutorial.villageLoc, monster: (s) => s.tutorial.villageLoc, finale: (s) => s.legend?.loc };
const ACTION = { hunt: 'loc', firstFight: 'fight', training: 'loc', islandSkill: 'loc', endTurn: 'skipPhase2', poker: 'loc', villageTask: 'explore-city', villageFound: 'quest', monster: 'fight', finale: 'legend' };
/** The vampire waits next to the village: one short move, then the battle. */
export const vampireLoc = (state) => { const v = state.tutorial.villageLoc; return (ADJ[v] || []).includes(8) ? 8 : (ADJ[v] || []).find(n => !LOC[n].island && !LOC[n].dagon); };

/** Locations on the way through `goals`, by land and by the ships of the lesson. */
function path(from, goals) {
    const near = (n) => [...(ADJ[n] || []), ...(n === KAER_SEREN ? [ARD_SKELLIG] : []), ...(n === ARD_SKELLIG ? [NOVIGRAD] : [])];
    const out = [];
    let at = from;
    for (const goal of goals) {
        if (goal == null || goal === at) continue;
        const prev = new Map([[at, null]]), q = [at];
        while (q.length && !prev.has(goal)) { const n = q.shift(); for (const m of near(n)) if (!prev.has(m)) { prev.set(m, n); q.push(m); } }
        if (!prev.has(goal)) break;
        const leg = [];
        for (let n = goal; n !== at; n = prev.get(n)) leg.unshift(n);
        out.push(...leg);
        at = goal;
    }
    return out;
}
const way = (state, p) => path(p.loc, [PLACE[tutorialStep(state)]?.(state)]);

export function tutorialMoveError(state, p, to) {
    if (!state.tutorial || way(state, p).includes(to)) return null;
    const next = way(state, p).at(-1);
    return next ? `Обучение: сейчас путь ведёт в ${LOC[next].name}` : 'Обучение: сначала закончите дела в этой локации';
}
/** `id`: loc, quest, fight, legend, meditate, explore-city, explore-wild, skipPhase2, chase, gearMove… */
export function tutorialActionError(state, p, id) {
    if (!state.tutorial || (ACTION[tutorialStep(state)] === id && !way(state, p).length)) return null;
    return id === 'skipPhase2' ? 'Обучение: в этом ходу ещё есть задание' : 'Обучение: сейчас другое задание — смотрите карточку урока';
}
/** The lesson's location action does not need a move first (the poker opens the third turn). */
export function tutorialStay(state, p) { return !!state.tutorial && !tutorialActionError(state, p, 'loc'); }

// ---- the cards for the road ----------------------------------------------------------------------
/** What is left to walk this turn (`turn` — from its first task): one location, one card. */
function road(state, p, turn) {
    const step = tutorialStep(state), tasks = TUTORIAL_TURNS[turn - 1] || [];
    const goals = tasks.slice(Math.max(0, tasks.indexOf(step)))
        .map(t => ['spirit', 'lastStand', 'defeat', 'falseLead', 'finale'].includes(t) ? vampireLoc(state) : PLACE[t]?.(state));
    return path(p.loc, goals);
}
/** One card of the location's terrain for one step: the hand is dealt exactly like that. */
export function tutorialPayError(p, to, cards, gold) {
    const t = LOC[to].terrain;
    return cards.length === 1 && !gold && CARDS[cards[0]].terrain === t ? null : `Обучение: оплата — одна карта с символом «${TERRAIN_NAME[t].toLowerCase()}» — такая карта есть в руке`;
}
/** Phase I: the hand is exactly the cards of the road, no more and no less; the rest is in the deck. */
export function tutorialRoadHand(state, p) {
    if (!state.tutorial || state.prompt || state.fight || state.turn?.phase !== 1 || state.stage === 'over') return;
    const need = road(state, p, p.turns).map(n => LOC[n].terrain), hand = [];
    for (const t of need) {
        const from = [p.hand, p.deck, p.discard].find(arr => arr.some(id => CARDS[id].terrain === t));
        if (from) hand.push(from.splice(from.findIndex(id => CARDS[id].terrain === t), 1)[0]);
    }
    p.deck.unshift(...p.hand);
    p.hand = hand;
}
/** Phase III: the draw brings the cards of the next turn's road first. */
export function tutorialStackDraw(state, p) {
    if (!state.tutorial) return;
    const top = [];
    for (const n of road(state, p, p.turns + 1)) {
        const from = [p.deck, p.discard].find(arr => arr.some(id => CARDS[id].terrain === LOC[n].terrain));
        if (from) top.push(from.splice(from.findIndex(id => CARDS[id].terrain === LOC[n].terrain), 1)[0]);
    }
    p.deck.unshift(...top);
}

// ---- the battles: every one is stacked by hand, so the pupil always wins --------------------------
const plan = (state, f) => state.tutorial && !f.memory ? TUTORIAL_BATTLES[f.mon] : null;
/** Before the battle: the authored cards in the hand, everything else in the deck. */
export function tutorialBattleHand(state, p, f) {
    const b = plan(state, f);
    if (!b) return;
    p.deck.push(...p.hand.splice(0), ...p.discard.splice(0));
    for (const id of b.hand) if (removeFrom(p.deck, id)) p.hand.push(id);
}
/** The life pools: the authored order of the witcher's deck and the monster's attacks. */
export function tutorialBattleLife(state, p, f) {
    const b = plan(state, f);
    if (!b) return false;
    const top = b.deck.filter(id => removeFrom(p.deck, id));
    p.deck.unshift(...top);
    for (const id of b.life) removeFrom(state.attackDeck, id);
    f.life = b.life.slice();
    return true;
}
/** The village battle teaches alchemy: the elixir and the bomb come before the first combination.
 *  `weak`: the combination does not wound the monster although another one from this hand would. */
export function tutorialComboError(state, { canElixir, canBomb }) {
    const done = state.tutorial.practice;
    if (tutorialStep(state) === 'monster') {
        if (!done.elixir && canElixir) return 'Обучение: сначала примените эликсир «Ласточка»';
        if (!done.bomb && canBomb) return 'Обучение: сначала бросьте бомбу';
    }
    return null;
}
