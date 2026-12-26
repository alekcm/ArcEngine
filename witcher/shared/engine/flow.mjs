// The engine is an explicit step machine: every pending piece of work is a serialisable step
// in state.queue ({ op, ...args }). A step that needs a decision sets state.prompt and the
// queue stops until the prompted seat answers. Because the queue is plain JSON, saves, undo
// and reconnects work at any moment — even in the middle of a fight.

import { ATTACKS } from '../data/gen-data.mjs';
import { rowSig, log } from './util.mjs';

/** @type {Record<string, (state: any, step: any) => void>} */
export const STEPS = {};

/** Run next, before anything already queued (keeps the given order). */
export function push(state, ...steps) { state.queue.unshift(...steps); }
/** Run after everything already queued. */
export function later(state, ...steps) { state.queue.push(...steps); }

export function run(state) {
    // The previous decision has been made: the next ask is a new wait, even if it asks the same.
    if (!state.prompt) state.waitLogged = null;
    let guard = 0;
    while (!state.prompt && state.queue.length && state.stage !== 'over') {
        if (++guard > 20000) throw new Error('engine loop');
        const step = state.queue.shift();
        const h = STEPS[step.op];
        if (!h) throw new Error('unknown step ' + step.op);
        h(state, step);
    }
}

/**
 * Ask a seat to decide. Two generic shapes cover every decision in the game:
 *   kind 'cards'  — pick between min and max of `ids` (with `from` telling the UI where they lie)
 *   kind 'choice' — pick one of `options` [{ id, label, hint?, disabled? }]
 * The answer is turned into the step { op, ...args, ids | choice }.
 */
export function ask(state, prompt) {
    const p = { min: 0, max: 0, ...prompt };
    // A prompt is a parking brake for the whole table: the queue stops until *this* seat answers.
    // A seat that is absent (no such player — e.g. a monster "controller" in a solo game) or a
    // prompt that cannot be answered at all would stop the game for good, so both are refused
    // here instead of waiting silently. Cards that need a decision from a side the game plays
    // itself must automate it before asking (see vCheapAsk / vPoolPick / monsterAttack).
    const seats = Array.isArray(state.players) ? state.players.length : 0;
    if (!Number.isInteger(p.seat) || p.seat < 0 || p.seat >= seats) {
        throw new Error(`engine: запрос «${p.title || p.op || p.kind}» адресован месту ${p.seat}, которого нет за столом`);
    }
    if ((p.kind === 'cards' || p.kind === 'dice') && (p.ids || []).length < p.min) {
        throw new Error(`engine: запрос «${p.title || p.op}» требует выбрать ${p.min}, а предложено ${(p.ids || []).length}`);
    }
    if (p.kind === 'choice' && !(p.options || []).some(o => !o.disabled)) {
        throw new Error(`engine: запрос «${p.title || p.op}» без доступных вариантов`);
    }
    state.prompt = p;
    // Remember the row this choice was offered from (see refreshRowPrompts in turn.mjs).
    if (prompt.rowWatch) state.prompt.rowSig = rowSig(state, prompt.rowWatch);
    announceWait(state, p);
}

/**
 * A prompt parks the whole table until *this* seat answers, and a silent wait looks like a frozen
 * game. Everyone gets a line about who is deciding what; bots answer at once, so they are skipped,
 * and a repeated ask for the same decision (the row was re-dealt) is not announced twice.
 */
function announceWait(state, p) {
    const seat = state.players[p.seat];
    if (!seat || seat.bot) return;
    const title = String(p.title || 'решение');
    const key = `${p.seat}:${title}`;
    if (state.waitLogged === key) return;
    state.waitLogged = key;
    const short = title.startsWith(`${seat.name}: `) ? title.slice(seat.name.length + 2) : title;
    log(state, `Ждём: ${seat.name} — ${short}`, { kind: 'wait', seat: p.seat });
}

// ---------------------------------------------------------------------------------------------
// Контексты хода.
// У каждого игрока может быть свой ход в работе — фаза I, II или III — со своей очередью шагов,
// своим запросом и своим боем. Ровно один контекст «развёрнут» в сами поля state.turn / fight /
// queue / prompt (на нём и работает весь движок), остальные лежат в state.ctxs. Так игроки не
// ждут друг друга: пока один дерётся, следующий спокойно играет свою фазу I.
// ---------------------------------------------------------------------------------------------
const NO_CTX = [];
/** Отложенные ходы — только чтение (не создаёт поле в состоянии). */
export const ctxs = (state) => state.ctxs || NO_CTX;
const listFor = (state) => state.ctxs || (state.ctxs = []);

const BASE_ATTACK_IDS = ATTACKS.map(a => a.id);
/** The whole monster combat deck (every fight shuffles it when its life pool is formed). */
const wholeAttackDeck = (state) => (Array.isArray(state.atkSet) && state.atkSet.length ? state.atkSet : BASE_ATTACK_IDS).slice();
// Parallel fights must not share one physical combat deck: the second monster would get only the
// cards the first one left (a 12-life monster with 4 cards). Each fight keeps its own deck.
function loadIn(state, c) {
    // Outside a fight the deck is whole; what the unpacked fight has left of it went along (see box).
    if (c.fight) state.attackDeck = c.attackDeck || wholeAttackDeck(state);
    else if (state.fight) state.attackDeck = wholeAttackDeck(state);
    state.turn = c.turn; state.fight = c.fight; state.queue = c.queue; state.prompt = c.prompt;
}
function detach(state) {
    if (state.fight) state.attackDeck = wholeAttackDeck(state);
    state.turn = null; state.fight = null; state.queue = []; state.prompt = null;
}
function box(state) {
    return { seat: state.turn ? state.turn.seat : null, turn: state.turn, fight: state.fight, queue: state.queue, prompt: state.prompt, ...(state.fight ? { attackDeck: state.attackDeck } : {}) };
}
/** Положить текущий ход в парковку; закрытый (endTurn) ход просто выбрасывается. */
function parkBox(state, list) {
    if (!state.turn && !state.fight && !state.prompt) return;
    if (state.turn && state.turn.ended && !state.fight && !state.prompt) return;
    list.push(box(state));
}

/** Чей это ход: своя фаза, свой запрос или бой, в котором место участвует (дуэль — двое). */
export function inContext(c, seat) {
    if (!c) return false;
    if (c.turn && c.turn.ended) return false;      // ход закрыт — команд у него уже нет
    if (c.turn && c.turn.seat === seat) return true;
    if (c.prompt && c.prompt.seat === seat) return true;
    const f = c.fight;
    return !!(f && (f.seat === seat || f.att === seat || f.def === seat));
}

/**
 * Контекст, который сейчас представляет место: сперва тот, где лежит его запрос (в битве с
 * монстром решает контролёр, в дуэли — защитник), затем свой ход или свой бой.
 */
export function ownBox(state, seat) {
    if (state.prompt && state.prompt.seat === seat) return { active: true, ref: null, ...box(state) };
    const list = ctxs(state);
    const pr = list.find(c => c.prompt && c.prompt.seat === seat);
    if (pr) return { active: false, ref: pr, ...pr };
    if (inContext(box(state), seat)) return { active: true, ref: null, ...box(state) };
    const c = list.find(x => inContext(x, seat));
    return c ? { active: false, ref: c, ...c } : null;
}

/** Контекст места `seat` (развёрнутый или отложенный) — только для чтения полей. */
export function contextOf(state, seat) {
    const b = ownBox(state, seat);
    if (!b) return null;
    const { ref, ...rest } = b;
    return rest;
}

/** Развернуть тот ход, в котором у места `seat` запрос (он может лежать в чужом ходе). */
export function activatePrompt(state, seat) {
    if (state.prompt && state.prompt.seat === seat) return true;
    const list = ctxs(state);
    const i = list.findIndex(c => c.prompt && c.prompt.seat === seat);
    if (i < 0) return false;
    const c = list.splice(i, 1)[0];
    parkBox(state, list);
    loadIn(state, c);
    return true;
}

/** Все ходы в работе: развёрнутый и отложенные (только чтение). */
export function allBoxes(state) {
    const out = ctxs(state).slice();
    if (state.turn || state.fight || state.prompt) out.unshift(box(state));
    return out;
}

/** Все бои в работе — параллельные ходы могут держать их одновременно. */
export function fightsAll(state) {
    return allBoxes(state).map(c => c.fight).filter(Boolean);
}

/** Кто уже дерётся с монстром в этом слоте (null — никто). */
export function slotFighter(state, slot) {
    const f = fightsAll(state).find(x => x.kind === 'monster' && x.slot === slot && !x.over);
    return f ? f.seat : null;
}

/** Чем занято место: свой бой с монстром, дуэль или чужая дуэль против него. */
export function seatBusy(state, seat) {
    const f = fightsAll(state).find(x => !x.over && (x.seat === seat || x.att === seat || x.def === seat));
    if (!f) return null;
    const vs = f.kind === 'duel' ? (f.att === seat ? f.def : f.att) : null;
    return { seat: f.seat, kind: f.kind, vs };
}

/** Сделать ход места `seat` развёрнутым; текущий развёрнутый уходит в парковку. */
export function activate(state, seat) {
    if (inContext(box(state), seat)) return true;
    const list = listFor(state);
    const i = list.findIndex(c => inContext(c, seat));
    if (i < 0) return false;
    const c = list.splice(i, 1)[0];
    parkBox(state, list);
    loadIn(state, c);
    return true;
}

/** Новый контекст: свои шаги, свой запрос, свой бой. Сам ход создаст первый шаг (startTurn). */
export function spawn(state, seat, steps = []) {
    listFor(state).push({ seat, turn: null, fight: null, queue: steps.slice(), prompt: null });
}

/** The seat's own turn that is still being played (phase I, II or III), or null. */
export function openTurn(state, seat) {
    const c = allBoxes(state).find(x => x.turn && !x.turn.ended && x.turn.seat === seat);
    return c ? c.turn : null;
}
/**
 * Is the seat still tied up by somebody's witcher fight — in the fight itself or in what follows it
 * (the consolation card, the returned elixirs)? Its hand and deck are reshuffled at the very end.
 */
export function inDuel(state, seat) {
    return allBoxes(state).some(c => {
        if (!c.turn || c.turn.ended) return false;
        const f = c.fight;
        if (f && f.kind === 'duel') return f.att === seat || f.def === seat;
        if (c.queue.some(s => s.op === 'duelStart' && s.target === seat)) return true; // about to begin
        if (c.turn.duelVs !== seat) return false;
        return !!(c.prompt && c.prompt.seat === seat) || c.queue.some(s => s.seat === seat);
    });
}
/**
 * The turn came back to a player who is still finishing the previous one (or is being attacked):
 * one player cannot play two turns at once, so the new turn waits here until the seat is free.
 */
export function holdTurn(state, seat, steps) { state.heldTurn = { seat, steps }; }
function releaseHeldTurn(state) {
    const h = state.heldTurn;
    if (!h || openTurn(state, h.seat) || inDuel(state, h.seat)) return false;
    delete state.heldTurn;
    spawn(state, h.seat, h.steps);
    return true;
}

/** Прогнать все контексты, у которых есть готовые шаги и нет запроса. */
export function drive(state) {
    for (let guard = 0; guard < 500; guard++) {
        if (state.stage === 'over') return;
        const list = listFor(state);
        const i = list.findIndex(c => !c.prompt && c.queue.length);
        if (i < 0) { if (releaseHeldTurn(state)) continue; return; }
        const c = list.splice(i, 1)[0];
        parkBox(state, list);
        loadIn(state, c);
        run(state);
        // Завершённый ход (endTurn) выбрасываем, остальные возвращаем в парковку.
        parkBox(state, list);
        detach(state);
    }
}

/** Развернуть ход фазы I: её владелец — тот, кто сейчас «ходит» для интерфейса и ботов. */
export function focus(state) {
    if (state.turn && (state.turn.phase === 1 || state.turn.ended)) return;
    const list = listFor(state);
    const i = list.findIndex(c => c.turn && c.turn.phase === 1 && !c.turn.ended);
    if (i < 0) return;
    const c = list.splice(i, 1)[0];
    parkBox(state, list);
    loadIn(state, c);
}

/** Выполнить `fn` с развёрнутым контекстом места `seat` (для расчётов «что я могу»). */
export function withSeat(state, seat, fn) {
    const own = ownBox(state, seat);
    if (!own || own.active) return fn();
    const c = own.ref;
    if (!c) return fn();
    const saved = box(state), attackDeck = state.attackDeck;
    loadIn(state, c);
    try { return fn(); } finally {
        c.seat = state.turn ? state.turn.seat : c.seat;
        c.turn = state.turn; c.fight = state.fight; c.queue = state.queue; c.prompt = state.prompt;
        if (state.fight) c.attackDeck = state.attackDeck;
        state.turn = saved.turn; state.fight = saved.fight; state.queue = saved.queue; state.prompt = saved.prompt;
        state.attackDeck = attackDeck;
    }
}

/** Все ходы, которые сейчас ждут действия: запрос, бой ведьмака или своя фаза I. */
export function actingSeats(state) {
    if (state.stage === 'over') return [];
    const out = [];
    const add = (c) => {
        if (c.prompt) out.push(c.prompt.seat);
        else if (c.fight && c.fight.stage === 'witcher') out.push(c.fight.seat);
        else if (c.turn && c.turn.phase === 1 && !c.turn.ended) out.push(c.turn.seat);
    };
    add(box(state));
    for (const c of ctxs(state)) add(c);
    return [...new Set(out.filter(s => s != null && s >= 0))];
}

/** Кто действует первым из ждущих (для ботов и подсказок). */
export function actingSeat(state) {
    const all = actingSeats(state);
    return all.length ? all[0] : null;
}

/** Ход фазы I (её владелец «ходит» для интерфейса) — развёрнутый или отложенный. */
export function phase1Context(state) {
    if (state.turn && state.turn.phase === 1 && !state.turn.ended) return box(state);
    return ctxs(state).find(c => c.turn && c.turn.phase === 1 && !c.turn.ended) || null;
}

/** Все ожидающие решения: [{ seat, prompt }] — развёрнутый первым. */
export function promptsOf(state) {
    const out = [];
    if (state.prompt) out.push({ seat: state.prompt.seat, prompt: state.prompt });
    for (const c of ctxs(state)) if (c.prompt) out.push({ seat: c.prompt.seat, prompt: c.prompt });
    return out;
}

/** Запрос другого места в ходе, в котором `seat` участвует (дуэль, битва контролёра). */
export function foreignPrompt(state, seat) {
    for (const c of allBoxes(state)) {
        if (!c.prompt || c.prompt.seat === seat) continue;
        if (inContext(c, seat)) return c.prompt;
    }
    return null;
}

/** Все идущие бои: [{ seat, fight }] — развёрнутый первым. */
export function fightsOf(state) {
    const out = [];
    if (state.fight) out.push({ seat: state.fight.seat, fight: state.fight });
    for (const c of ctxs(state)) if (c.fight) out.push({ seat: c.fight.seat, fight: c.fight });
    return out;
}
