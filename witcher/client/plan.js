// Заготовка фазы I — клиентская часть.
// Пока ход у другого игрока, можно отрепетировать свою фазу I: репетиция идёт на приватной
// копии партии (её держит сервер и показывает только этому игроку), а сами шаги остаются здесь,
// в браузере. Когда ход возвращается, внизу появляется предложение разыграть заготовку, а на
// карте — фантомный путь, которым она пройдёт.
import { S, $, send, btn, toast } from './ctx.js';
import { Store } from './store.js';
import { esc } from './cards.js';
import { planPath, planSummary } from '/shared/plan.mjs';

export const PLAN = {
    mode: false,      // идёт репетиция: команды уходят в приватную копию, а не на стол
    cmds: [],         // шаги заготовки: { cmd, label }
    key: '',          // партия, к которой относится заготовка
    asking: false,    // предложение «разыграть?» показано в этом ходу
    startLoc: null,   // начало маршрута; не зависит от того, чей ход сейчас отображает стол
};

/** Партия определяется составом стола: новая игра или загрузка сейва даёт другой ключ. */
function gameKey(v) {
    if (!v || !v.players) return '';
    return v.players.map(p => `${p.school}:${p.name}`).join('|');
}

function load(v) {
    const key = gameKey(v);
    if (!key || PLAN.key === key) return;      // уже загружено для этой партии
    const saved = Store.get('plan', null);
    PLAN.asking = false;
    if (saved && saved.key === key && Array.isArray(saved.cmds)) {
        // localStorage may outlive a client version or be partially corrupted. Keep only
        // well-formed step records so rendering/replay never crashes on stale data.
        PLAN.cmds = saved.cmds.slice(0, 100).filter(x => x && typeof x === 'object' && x.cmd && typeof x.cmd === 'object' && typeof x.cmd.t === 'string');
        PLAN.startLoc = saved.startLoc != null && Number.isFinite(Number(saved.startLoc)) ? Number(saved.startLoc) : null;
        PLAN.key = key;
    } else {
        PLAN.cmds = [];                        // другая партия — старая заготовка не нужна
        PLAN.startLoc = null;
        PLAN.key = key;
    }
}

function save() {
    PLAN.key = PLAN.key || gameKey(S.view);
    Store.set('plan', { key: PLAN.key, cmds: PLAN.cmds, startLoc: PLAN.startLoc });
}

export function clearPlan() {
    PLAN.cmds = [];
    PLAN.asking = false;
    PLAN.startLoc = null;
    PLAN.key = '';
    Store.set('plan', { key: '', cmds: [] });
}

// Заготовить можно только фазу I: команды, которые её завершают, в репетицию не пускаем.
const PHASE2 = new Set(['fight', 'duel', 'skFight', 'legend', 'meditate', 'explore', 'skipPhase2', 'endExplore']);
const PHASE2_TEXT = 'Фазу II заготовить нельзя: она начинается, когда ход уже ваш';

/** Хук из ctx.cmd: пока идёт репетиция, команды не уходят на настоящий стол. */
export function planCmd(c, label) {
    if (PHASE2.has(c.t)) { toast(PHASE2_TEXT); return; }
    if (PLAN.cmds.length >= 100) { toast('В заготовке максимум 100 шагов'); return; }
    send({ t: 'planCmd', cmd: c, label });
}

/** Сервер принял шаг: только теперь он попадает в заготовку (отклонённый шаг её не портит). */
export function onPlanStep(m) {
    if (!m || !m.cmd) return;
    PLAN.cmds.push({ cmd: m.cmd, label: m.label || m.cmd.t });
    save();
    renderPlanBar();
}

/** A reconnect drops the server-side rehearsal copy; leave rehearsal mode but retain saved steps. */
export function onPlanDisconnect() {
    PLAN.mode = false;
}

export function startPlan() {
    if (!S.view || S.view.stage !== 'turn') return;
    const cmds = PLAN.cmds.map(x => x.cmd);
    if (S.you >= 0 && S.view.players[S.you]) PLAN.startLoc = S.view.players[S.you].loc;
    PLAN.asking = false;
    send({ t: 'plan', on: true });
    // Продолжаем с уже собранного: сервер заново наполнит черновик этими шагами.
    if (cmds.length) { PLAN.key = gameKey(S.view); save(); send({ t: 'planReset', cmds }); }
}

/** Черновик репетиции пришёл с сервера: дальше рисуем его как обычный стол. */
export function onPlanState(m) {
    PLAN.mode = true;
    const loc = m && m.view && m.view.turn && m.view.turn.startLoc;
    if (loc != null && Number.isFinite(Number(loc))) PLAN.startLoc = Number(loc);
    save();
}

/** Настоящий стол пришёл, пока шла репетиция: возвращаемся, если ход уже мой. */
export function planRealState(m) {
    const v = m.view;
    const mine = !!(m.options && m.options.acting);
    const over = !v || v.stage !== 'turn';
    const myPrompt = !!(v && v.prompt && v.prompt.seat === S.you);
    if (over || mine || myPrompt) {
        PLAN.mode = false;
        send({ t: 'plan', on: false });   // черновик на сервере больше не нужен
        return true;                      // рисуем настоящий стол
    }
    renderPlanBar();
    return false;
}

export function stopPlan(keep = true) {
    PLAN.mode = false;
    send({ t: 'plan', on: false });
    if (!keep) clearPlan();
    renderPlanBar();
}

export function stepBack() {
    PLAN.cmds.pop();
    save();
    send({ t: 'planReset', cmds: PLAN.cmds.map(x => x.cmd) });
    renderPlanBar();
    syncPhantom();
}

function resetPlan() {
    PLAN.cmds = [];
    save();
    send({ t: 'planReset', cmds: [] });
    renderPlanBar();
    syncPhantom();
}

function replay() {
    if (!PLAN.cmds.length) return;
    send({ t: 'replay', cmds: PLAN.cmds.map(x => x.cmd) });
    clearPlan();          // заготовка разыграна: второй раз она не понадобится
    syncPhantom();
}

/** Разыграть не удалось: заготовка больше не подходит столу, играем как обычно. */
export function replayFailed(err, at) {
    clearPlan();
    syncPhantom();
    renderPlanBar();
    toast(`Заготовка не подошла: ${err}${at != null ? ` (шаг ${at + 1})` : ''}. Играйте фазу I как обычно.`);
}

// ctx.cmd спрашивает этот хук перед отправкой: пока идёт репетиция, ни одна команда
// не должна дойти до настоящего стола.
S.planCmd = (c, label) => {
    if (!PLAN.mode) return false;
    planCmd(c, label);
    return true;
};

/** Фантомный путь заготовки на карте. */
export function syncPhantom() {
    if (!S.board) return;
    const v = S.view;
    // Путь рисуется от начала фазы I: за время репетиции ведьмак уже сдвинулся, а маршрут — тот же.
    const start = PLAN.startLoc != null ? PLAN.startLoc
        : v && S.you >= 0 && v.players[S.you] ? v.players[S.you].loc : null;
    const path = PLAN.cmds.length && start != null ? planPath(PLAN.cmds.map(x => x.cmd), start) : [];
    if (S.board.setPhantomPath) S.board.setPhantomPath(path);
}

/** Полоса внизу: вход в репетицию, ход репетиции и предложение разыграть заготовку. */
export function renderPlanBar() {
    const el = $('planbar');
    if (!el) return;
    const v = S.view;
    // Заготовка — личное дело игрока: зрителям и в бою полоса не нужна.
    if (!v || v.stage !== 'turn' || v.fight || S.you < 0) { el.classList.add('hidden'); syncPhantom(); return; }
    load(v);
    // Ход прошёл, а заготовку так и не разыграли — она устарела.
    if (!PLAN.mode && PLAN.asking && PLAN.cmds.length && !(S.options && S.options.acting)) clearPlan();
    const sum = planSummary(PLAN.cmds.map(x => x.cmd));
    const mine = !!(S.options && S.options.acting);
    const other = v.turn && v.players[v.turn.seat] ? v.players[v.turn.seat].name : '';
    // Not my turn: the plan is recorded by itself, once for each turn — no start or save button.
    const turnKey = v.turn ? `${v.turn.seat}:${v.turn.phase || ''}:${v.turn.seq || ''}` : '';
    if (!mine && !PLAN.mode && PLAN.autoFor !== turnKey) { PLAN.autoFor = turnKey; startPlan(); }
    // My turn: the repetition ends first, so the replay goes to the real table.
    if (mine && PLAN.mode) { stopPlan(true); return; }
    let html = '';
    if (PLAN.mode) {
        html = `<span class="pb-t">Ходит ${esc(other)}</span><span class="pb-s">Заготовка фазы I: ${PLAN.cmds.length ? `шагов: ${sum.steps} (${sum.text})` : 'кликните локацию на карте — шаг запишется в заготовку'}</span>
            ${btn({ id: 'pbBack', label: 'Шаг назад', small: true, why: PLAN.cmds.length ? null : 'В заготовке нет шагов' })}
            ${btn({ id: 'pbReset', label: 'Сбросить', small: true, why: PLAN.cmds.length ? null : 'В заготовке нет шагов' })}`;
    } else if (mine && PLAN.cmds.length) {
        PLAN.asking = true;      // ход прошёл без ответа — заготовка устареет
        html = `<span class="pb-t">Ваш ход</span><span class="pb-s">Разыграть заготовленную фазу I? В ней шагов: ${sum.steps} (${sum.text}). На карте — её путь.</span>
            ${btn({ id: 'pbReplay', label: 'Разыграть', small: true, primary: true })}
            ${btn({ id: 'pbNo', label: 'Нет, я передумал', small: true })}`;
    } else if (mine) {
        el.classList.add('hidden');
        syncPhantom();
        return;
    } else if (PLAN.cmds.length) {
        html = `<span class="pb-t">Заготовка фазы I</span><span class="pb-s">Готова: шагов ${sum.steps} (${sum.text}). Ходит ${esc(other)}.</span>
            ${btn({ id: 'pbEdit', label: 'Доработать', small: true })}
            ${btn({ id: 'pbDrop', label: 'Удалить', small: true })}`;
    } else {
        html = `<span class="pb-t">Ходит ${esc(other)}</span><span class="pb-s">Пока ждём — можно заготовить свою фазу I и разыграть её, когда ход дойдёт до вас.</span>
            ${btn({ id: 'pbStart', label: 'Заготовить ход', small: true })}`;
    }
    el.innerHTML = html;
    el.classList.remove('hidden');
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
    on('pbStart', () => startPlan());
    on('pbEdit', () => startPlan());
    on('pbBack', () => stepBack());
    on('pbReset', () => resetPlan());
    on('pbDrop', () => { stopPlan(false); syncPhantom(); });
    on('pbReplay', () => replay());
    on('pbNo', () => { PLAN.asking = false; stopPlan(false); syncPhantom(); toast('Заготовка отменена — играйте фазу I как обычно', 'info'); });
    syncPhantom();
}
