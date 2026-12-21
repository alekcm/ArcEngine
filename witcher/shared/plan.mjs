// Заготовка фазы I («подготовленный ход»).
// Пока ход у другого игрока, можно отрепетировать собственную фазу I: репетиция идёт на
// приватной копии состояния, настоящий стол она не трогает. Сами шаги хранит только клиент;
// `replayPlan` — единственное место, где они разыгрываются на настоящем столе, и там всё
// либо проходит целиком, либо стол остаётся нетронутым.
import { apply } from './engine/core.mjs';

/** Копия состояния, в которой сейчас фаза I игрока `seat` (или null, если это невозможно). */
export function planStateOf(state, seat) {
    if (!state || state.stage !== 'turn' || state.winner != null) return null;
    const mine = state.players && state.players[seat];
    if (!mine) return null;
    const st = JSON.parse(JSON.stringify(state));
    // Репетируется только фаза I: чужой бой, чужой выбор и очередь шагов в копию не переходят.
    st.fight = null;
    st.prompt = null;
    st.queue = [];
    st.events = [];
    // Parked turns of the others (their fights/queues/prompts frozen mid-step) must not ride
    // along either: apply() would resume their queued steps inside the copy (the copy is a deep
    // clone, so the real table is safe — but the rehearsal would diverge from its stated rules).
    st.ctxs = [];
    st.turn = {
        seat, phase: 1, moved: false, startLoc: st.players[seat].loc, usedLoc: [], pokered: [],
        drawDelta: 0, p3fixed: null, doubleMoveUsed: false,
    };
    return st;
}

/**
 * Шаг репетиции на копии состояния. Заготовить можно только фазу I: шаг, который её завершает
 * (бой, исследование, медитация, отказ от фазы II), в заготовку не принимается.
 * Возвращает { ok: true, state } с новой копией или { ok: false, err } — тогда копия не тронута.
 */
export function applyPlanStep(state, seat, cmd) {
    const trial = JSON.parse(JSON.stringify(state));
    let r;
    try {
        r = apply(trial, seat, cmd);
    } catch (e) {
        r = { ok: false, err: e && e.message ? e.message : 'шаг заготовки не удался' };
    }
    if (!r || !r.ok) return { ok: false, err: (r && r.err) || 'шаг заготовки недоступен' };
    if (trial.stage !== 'turn' || !trial.turn || trial.turn.seat !== seat || trial.turn.phase !== 1 || trial.fight) {
        return { ok: false, err: 'Заготовить можно только фазу I: фазы II и III играются в свой ход' };
    }
    return { ok: true, state: trial };
}

function restore(state, json) {
    const fresh = JSON.parse(json);
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, fresh);
}

/**
 * Разыграть заготовленные шаги на настоящем состоянии: все или ничего.
 * Возвращает { ok: true, snapshot } (snapshot — состояние до розыгрыша, для отмены) или
 * { ok: false, at, err } — и тогда состояние уже восстановлено.
 */
export function replayPlan(state, seat, cmds) {
    if (!Array.isArray(cmds) || !cmds.length) return { ok: false, at: 0, err: 'Заготовка пуста' };
    // Розыгрыш — только в свою фазу I: список шагов приходит от клиента, поэтому те же
    // проверки, что держит репетиция (applyPlanStep), повторяются здесь на настоящем столе.
    if (!state || state.stage !== 'turn' || !state.turn || state.turn.seat !== seat || state.turn.phase !== 1) {
        return { ok: false, at: 0, err: 'Разыграть заготовку можно только в свою фазу I' };
    }
    // Не отбрасываем повреждённые элементы молча: иначе розыгрыш может незаметно
    // выполнить только часть сохранённой пользователем последовательности.
    if (cmds.length > 100) return { ok: false, at: 0, err: 'В заготовке слишком много шагов' };
    const invalid = cmds.findIndex(c => !c || typeof c !== 'object' || Array.isArray(c) || typeof c.t !== 'string');
    if (invalid >= 0) return { ok: false, at: invalid, err: 'Повреждённый шаг заготовки' };
    const list = cmds;
    const snapshot = JSON.stringify(state);
    for (let i = 0; i < list.length; i++) {
        let r;
        try {
            r = apply(state, seat, list[i]);
        } catch (e) {
            r = { ok: false, err: e && e.message ? e.message : 'шаг заготовки не удался' };
        }
        if (!r || !r.ok) {
            restore(state, snapshot);
            return { ok: false, at: i, err: (r && r.err) || 'шаг заготовки недоступен' };
        }
        // Шаг увёл стол из фазы I играющего (бой, конец фазы, чужой ход) — заготовка обещала
        // только фазу I, поэтому такой шаг заставляет весь розыгрыш откатиться.
        if (state.stage !== 'turn' || !state.turn || state.turn.seat !== seat || state.turn.phase !== 1 || state.fight) {
            restore(state, snapshot);
            return { ok: false, at: i, err: 'Заготовка может содержать только фазу I: фазы II и III играются в свой ход' };
        }
    }
    return { ok: true, snapshot };
}

/**
 * Маршрут заготовки для фантомного пути на карте: локации по порядку, от стартовой.
 * Считается только по командам перемещения — остальные шаги (действия локации, выбор карт)
 * путь не меняют.
 */
export function planPath(cmds, startLoc) {
    const path = Number.isFinite(Number(startLoc)) ? [Number(startLoc)] : [];
    for (const c of Array.isArray(cmds) ? cmds : []) {
        if (!c || c.t !== 'move') continue;
        const to = Number(c.to);
        if (Array.isArray(c.route) && c.route.length) path.push(...c.route.map(Number));
        else if (c.via != null) path.push(Number(c.via), to);
        else path.push(to);
    }
    return path.filter((x, i, a) => Number.isFinite(x) && a[i - 1] !== x);
}

/** Сколько в заготовке шагов и что они делают — подпись для полосы внизу. */
export function planSummary(cmds) {
    const list = Array.isArray(cmds) ? cmds : [];
    const moves = list.filter(c => c && c.t === 'move').length;
    const acts = list.filter(c => c && (c.t === 'loc' || c.t === 'answer' || c.t === 'quest')).length;
    const parts = [];
    if (moves) parts.push(`перемещений: ${moves}`);
    if (acts) parts.push(`действий: ${acts}`);
    return { steps: list.length, moves, acts, text: parts.join(', ') || 'пусто' };
}
