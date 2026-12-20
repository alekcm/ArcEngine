// The engine is an explicit step machine: every pending piece of work is a serialisable step
// in state.queue ({ op, ...args }). A step that needs a decision sets state.prompt and the
// queue stops until the prompted seat answers. Because the queue is plain JSON, saves, undo
// and reconnects work at any moment — even in the middle of a fight.

/** @type {Record<string, (state: any, step: any) => void>} */
export const STEPS = {};

/** Run next, before anything already queued (keeps the given order). */
export function push(state, ...steps) { state.queue.unshift(...steps); }
/** Run after everything already queued. */
export function later(state, ...steps) { state.queue.push(...steps); }

export function run(state) {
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
    state.prompt = { min: 0, max: 0, ...prompt };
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

function loadIn(state, c) {
    state.turn = c.turn; state.fight = c.fight; state.queue = c.queue; state.prompt = c.prompt;
}
function detach(state) {
    state.turn = null; state.fight = null; state.queue = []; state.prompt = null;
}
function box(state) {
    return { seat: state.turn ? state.turn.seat : null, turn: state.turn, fight: state.fight, queue: state.queue, prompt: state.prompt };
}

/** Чей это ход: своя фаза, свой запрос или бой, в котором место участвует (дуэль — двое). */
export function inContext(c, seat) {
    if (!c) return false;
    if (c.turn && c.turn.seat === seat) return true;
    if (c.prompt && c.prompt.seat === seat) return true;
    const f = c.fight;
    return !!(f && (f.seat === seat || f.att === seat || f.def === seat));
}

/** Контекст места `seat` (развёрнутый или отложенный) — только для чтения полей. */
export function contextOf(state, seat) {
    if (inContext(box(state), seat)) return { active: true, ...box(state) };
    const c = ctxs(state).find(x => inContext(x, seat));
    return c ? { active: false, ...c } : null;
}

/** Сделать ход места `seat` развёрнутым; текущий развёрнутый уходит в парковку. */
export function activate(state, seat) {
    if (inContext(box(state), seat)) return true;
    const list = listFor(state);
    const i = list.findIndex(c => inContext(c, seat));
    if (i < 0) return false;
    const c = list.splice(i, 1)[0];
    if (state.turn || state.fight || state.prompt) list.push(box(state));
    loadIn(state, c);
    return true;
}

/** Новый контекст: свои шаги, свой запрос, свой бой. Сам ход создаст первый шаг (startTurn). */
export function spawn(state, seat, steps = []) {
    listFor(state).push({ seat, turn: null, fight: null, queue: steps.slice(), prompt: null });
}

/** Прогнать все контексты, у которых есть готовые шаги и нет запроса. */
export function drive(state) {
    for (let guard = 0; guard < 500; guard++) {
        if (state.stage === 'over') return;
        const list = listFor(state);
        const i = list.findIndex(c => !c.prompt && c.queue.length);
        if (i < 0) return;
        const c = list.splice(i, 1)[0];
        if (state.turn || state.fight || state.prompt) list.push(box(state));
        loadIn(state, c);
        run(state);
        const after = box(state);
        detach(state);
        // Завершённый ход (endTurn) выбрасываем, остальные возвращаем в парковку.
        if (!(after.turn && after.turn.ended)) list.push(after);
    }
}

/** Развернуть ход фазы I: её владелец — тот, кто сейчас «ходит» для интерфейса и ботов. */
export function focus(state) {
    if (state.turn && (state.turn.phase === 1 || state.turn.ended)) return;
    const list = listFor(state);
    const i = list.findIndex(c => c.turn && c.turn.phase === 1 && !c.turn.ended);
    if (i < 0) return;
    const c = list.splice(i, 1)[0];
    if (state.turn || state.fight || state.prompt) list.push(box(state));
    loadIn(state, c);
}

/** Выполнить `fn` с развёрнутым контекстом места `seat` (для расчётов «что я могу»). */
export function withSeat(state, seat, fn) {
    if (inContext(box(state), seat)) return fn();
    const list = ctxs(state);
    const c = list.find(x => inContext(x, seat));
    if (!c) return fn();
    const saved = box(state);
    loadIn(state, c);
    try { return fn(); } finally {
        c.seat = state.turn ? state.turn.seat : c.seat;
        c.turn = state.turn; c.fight = state.fight; c.queue = state.queue; c.prompt = state.prompt;
        state.turn = saved.turn; state.fight = saved.fight; state.queue = saved.queue; state.prompt = saved.prompt;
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

/** Все идущие бои: [{ seat, fight }] — развёрнутый первым. */
export function fightsOf(state) {
    const out = [];
    if (state.fight) out.push({ seat: state.fight.seat, fight: state.fight });
    for (const c of ctxs(state)) if (c.fight) out.push({ seat: c.fight.seat, fight: c.fight });
    return out;
}
