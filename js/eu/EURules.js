// EURules.js — the ONLY writer of the game state.
//
// Every change in this game is a command: { t: <name>, ...payload }. A command is
// checked against its schema, then applied by exactly one function here. Panels,
// the bot, events and scripts all go through the same door, so a rule is
// implemented once and its side effects (log line, sound flag, notification) are
// in one place — adding one cannot miss another screen.
//
// Adding a command means three edits and nothing else:
//   1. INTENTS[name] = { fields, schema, apply }  (below)
//   2. EU_VIEW.ACTIONS[name] — who may send it
//   3. a test in tests/eu-rules.test.mjs
//
// A command NEVER touches the DOM, never reads a file and never throws on bad
// input: it returns { ok: false, reason } and the state stays as it was.
/** @satisfies {Record<string, any>} */
const EURules = {
    /** Commands a client may send at all; everything else is refused before apply. */
    INTENTS: {},
    /** Commands that change the state (all of them do, except queries). */
    MUTATING: [],

    /**
     * Register one command.
     * @param {string} name
     * @param {{fields:Record<string,string>, roles?:string[], apply:(state:any, cmd:any, ctx:any)=>any,
     *          hint:string, mutates?:boolean}} def
     *   fields — payload name -> JSON type ('string'|'int'|'bool'|'array'|'object'|'any')
     *   roles  — seats allowed to send it; default: any seated player
     */
    add(name, def) {
        if (this.INTENTS[name]) throw new Error('команда уже объявлена: ' + name);
        this.INTENTS[name] = def;
        if (def.mutates !== false) this.MUTATING.push(name);
        return this;
    },

    /** Is this command known? */
    has(name) {
        return Object.prototype.hasOwnProperty.call(this.INTENTS, name);
    },

    /**
     * Validate a payload against the schema of its command.
     * @returns {string|null} reason it is invalid, or null when it fits
     */
    validate(name, cmd) {
        const def = this.INTENTS[name];
        if (!def) return 'неизвестная команда: ' + name;
        for (const [field, type] of Object.entries(def.fields)) {
            const v = cmd[field];
            if (v === undefined) return `нет поля ${field}`;
            if (type === 'int' && !Number.isInteger(v)) return `${field} — целое число`;
            if (type === 'string' && typeof v !== 'string') return `${field} — строка`;
            if (type === 'bool' && typeof v !== 'boolean') return `${field} — да/нет`;
            if (type === 'array' && !Array.isArray(v)) return `${field} — массив`;
            if (type === 'object' && (typeof v !== 'object' || v === null || Array.isArray(v))) return `${field} — объект`;
        }
        return null;
    },

    /**
     * The single entrance. The caller (server, test, bot harness) hands over the
     * state, the command and the context { seat }; the state changes in place and
     * the result says what happened.
     * @returns {{ok:boolean, reason?:string, result?:any, changed:boolean}}
     */
    apply(state, cmd, ctx) {
        const name = cmd && cmd.t;
        const def = this.INTENTS[name];
        if (!def) return { ok: false, reason: 'неизвестная команда: ' + String(name), changed: false };
        const bad = this.validate(name, cmd);
        if (bad) return { ok: false, reason: bad, changed: false };

        const seat = ctx && Number.isInteger(ctx.seat) ? ctx.seat : -1;
        // The host is a player too: a command open to 'player' is open to the host.
        const roles = def.roles || ['player'];
        const role = EURules.roleOf(state, seat);
        const allowed = roles.includes(role) || (role === 'host' && roles.includes('player'));
        if (!allowed) {
            return { ok: false, reason: `${name}: действие недоступно (${role})`, changed: false };
        }

        // The counter itself is not a change: compare the state without it, so a
        // command whose only effect is a journal line still counts as a change.
        const before = EUState.hash({ ...state, seq: 0 });
        let result;
        try {
            result = def.apply(state, cmd, { seat, role, now: ctx && ctx.now ? ctx.now : 0 });
        } catch (e) {
            return { ok: false, reason: `${name}: ${e && e.message ? e.message : 'сбой'}`, changed: false };
        }
        if (result && result.ok === false) return { ok: false, reason: result.reason || 'отклонено', changed: false };

        // The journal line is part of the command's effect and appears exactly once,
        // here — no screen writes its own "игрок сказал" line.
        if (result && result.log) EURules.log(state, result.log, seat);
        const changed = EUState.hash({ ...state, seq: 0 }) !== before;
        if (changed) state.seq++;
        return { ok: true, changed, result };
    },

    /** 'host' — the seat that runs the room, 'player' — a seated player, 'spectator' — a viewer. */
    roleOf(state, seat) {
        if (seat < 0) return 'spectator';
        const s = EUState.seatOf(state, seat);
        if (!s) return 'spectator';
        return s.host ? 'host' : 'player';
    },

    /** One line in the shared journal. Text is rendered by the client from `kind`+`data`. */
    log(state, entry, seat) {
        state.log.push({
            seq: state.seq + 1,
            at: state.turn ? `${state.turn.age}.${state.turn.round}` : '0.0',
            seat: Number.isInteger(seat) ? seat : null,
            kind: entry.kind || 'note',
            data: entry.data || {},
        });
        if (state.log.length > 400) state.log.splice(0, state.log.length - 400);
    },
};

// ---------------------------------------------------------------------------
//  Commands of the lobby and of the session (V0). Game rules arrive in V1+.
// ---------------------------------------------------------------------------

/** Set your name in the lobby. */
EURules.add('setName', {
    hint: 'представиться в лобби',
    fields: { name: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const seat = EUState.seatOf(state, ctx.seat);
        if (!seat) return { ok: false, reason: 'вы не за столом' };
        const name = cmd.name.trim().slice(0, 40);
        if (!name) return { ok: false, reason: 'пустое имя' };
        seat.name = name;
        return { ok: true };
    },
});

/** Take a Realm as your own. One Realm, one seat. */
EURules.add('pickRealm', {
    hint: 'взять державу',
    fields: { realm: 'string' },
    apply(state, cmd, ctx) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'партия уже началась' };
        const seat = EUState.seatOf(state, ctx.seat);
        if (!seat) return { ok: false, reason: 'вы не за столом' };
        const known = (typeof EU_DATA !== 'undefined' ? EU_DATA.realms.realms : [])
            .some(r => r.id === cmd.realm && r.setup);
        if (!known) return { ok: false, reason: 'нет такой державы: ' + cmd.realm };
        if (state.seats.some(s => s.seat !== ctx.seat && s.realm === cmd.realm)) {
            return { ok: false, reason: 'держава уже занята' };
        }
        const old = seat.realm;
        seat.realm = cmd.realm;
        seat.ready = false;
        // A free Realm goes back to the pool: sealed in the state, nothing else.
        if (old && old !== cmd.realm) delete state.realms[old];
        state.realms[cmd.realm] = { seat: ctx.seat };
        return { ok: true, log: { kind: 'pick', data: { realm: cmd.realm, from: old || null } } };
    },
});

/** Ready / not ready. */
EURules.add('setReady', {
    hint: 'готовность к старту',
    fields: { ready: 'bool' },
    apply(state, cmd, ctx) {
        const seat = EUState.seatOf(state, ctx.seat);
        if (!seat) return { ok: false, reason: 'вы не за столом' };
        if (cmd.ready && !seat.realm) return { ok: false, reason: 'сначала выберите державу' };
        seat.ready = cmd.ready;
        return { ok: true };
    },
});

/** The host starts the party: all seats ready, at least two seats. */
EURules.add('start', {
    hint: 'начать партию',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'уже начато' };
        const seated = state.seats.filter(s => s.realm);
        if (seated.length < 2) return { ok: false, reason: 'нужно хотя бы два игрока с державами' };
        if (state.seats.some(s => s.realm && !s.ready)) return { ok: false, reason: 'не все готовы' };
        state.phase = 'play';
        state.turn = { age: 1, round: 1, phase: 'draw', seat: seated[0].seat, step: 0 };
        // Laying out the mats is part of starting, not a second rule.
        for (const s of seated) {
            const realm = EUPlayers.realm(s.realm);
            if (realm) state.mats[s.seat] = EUPlayers.mat(realm);
        }
        // V1 plays the Round from Phase 3 (Peace) to Phase 5 (Cleanup): the
        // printed income and the treasury come first, draws and cards follow in V2.
        state.turn.phase = 'peace';
        state.pending = { kind: 'phase', seat: null, phase: 'peace' };
        return { ok: true, log: { kind: 'start', data: { seats: seated.length } } };
    },
});

/** Chat is state too: it must survive a reconnect and appear in the same journal. */
EURules.add('say', {
    hint: 'сообщение в чат',
    fields: { text: 'string' },
    apply(state, cmd, ctx) {
        const text = cmd.text.trim().slice(0, 300);
        if (!text) return { ok: false, reason: 'пустое сообщение' };
        return { ok: true, log: { kind: 'chat', data: { text } } };
    },
});

/**
 * Undo: the server replaces the state with a snapshot from its own history.
 * It is a command like any other, so the client cannot invent a state.
 */
EURules.add('undo', {
    hint: 'откат на N команд назад',
    fields: { steps: 'int' },
    roles: ['host'],
    apply(state, cmd) {
        if (cmd.steps < 1) return { ok: false, reason: 'шагов должно быть не меньше одного' };
        return { ok: true, undo: cmd.steps };
    },
});

// ---------------------------------------------------------------------------
//  V1 — the Round's money: costs, treasury, monarch power, the next phase.
//  Every number is read from EURulesData, every sum from EUBudget.
// ---------------------------------------------------------------------------

/**
 * The mat of the sender, or a refusal.
 * @returns {{mat?:any, error?:string}}
 */
function myMat(state, seat) {
    const mat = state.mats[seat];
    if (!mat) return { error: 'у вашего места нет планшета' };
    if (state.phase !== 'play') return { error: 'партия ещё не началась' };
    return { mat };
}

/**
 * A Realm may only act in the phases where the printed rules let it.
 * @returns {string|null}
 */
function inPhase(state, allowed) {
    if (!allowed.includes(state.turn.phase)) {
        return `сейчас фаза «${state.turn.phase}», а действие — в «${allowed.join('/')}»`;
    }
    return null;
}

/** Cut costs: fire an advisor or disband a unit. Allowed in step A of Phase 4. */
EURules.add('cutCosts', {
    hint: 'снять расход: уволить советника или распустить войска',
    fields: { kind: 'string', index: 'int', count: 'int' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const phaseError = inPhase(state, ['income']);
        if (phaseError) return { ok: false, reason: phaseError };
        const mat = gate.mat;

        if (cmd.kind === 'advisor') {
            if (!mat.advisors[cmd.index]) return { ok: false, reason: 'нет такого советника' };
            const [gone] = mat.advisors.splice(cmd.index, 1);
            return { ok: true, log: { kind: 'cut', data: { what: 'advisor', name: gone.name || 'советник' } } };
        }
        if (cmd.kind === 'unit') {
            const unit = mat.units[cmd.index];
            if (!unit) return { ok: false, reason: 'нет такого отряда' };
            const count = Math.max(1, Math.min(cmd.count || 1, unit.count));
            unit.count -= count;
            if (unit.count <= 0) mat.units.splice(cmd.index, 1);
            return { ok: true, log: { kind: 'cut', data: { what: unit.type, count } } };
        }
        return { ok: false, reason: 'распускать можно советника или отряд' };
    },
});

/** Take a Loan: 5 Ducats now, an Interest token until repaid (rules §7.4). */
EURules.add('takeLoan', {
    hint: 'взять заём (5 дукатов, 1 жетон процентов)',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        if (mat.interest.length >= EURulesData.ECONOMY.LOAN_LIMIT) {
            return { ok: false, reason: 'в казне уже 5+ жетонов процентов: новые займы запрещены' };
        }
        mat.interest.push({ from: state.turn.round });
        mat.ducats += EURulesData.ECONOMY.LOAN_DUCATS;
        return { ok: true, log: { kind: 'loan', data: { ducats: EURulesData.ECONOMY.LOAN_DUCATS } } };
    },
});

/** Repay a Loan: 6 Ducats, one Interest token back to the supply. */
EURules.add('repayLoan', {
    hint: 'вернуть заём (6 дукатов)',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        if (!mat.interest.length) return { ok: false, reason: 'займов нет' };
        const cost = EURulesData.ECONOMY.LOAN_REPAY;
        if (mat.ducats < cost) return { ok: false, reason: `нужно ${cost} дукатов` };
        mat.ducats -= cost;
        mat.interest.pop();
        return { ok: true, log: { kind: 'repay', data: { ducats: cost } } };
    },
});

/**
 * Collect the printed income of the Round for my Realm: Tax minus Upkeep,
 * the Stability modifier, then Monarch Power. The sum is EUBudget's, never here.
 */
EURules.add('collect', {
    hint: 'собрать доход и монаршую власть раунда',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const phaseError = inPhase(state, ['income']);
        if (phaseError) return { ok: false, reason: phaseError };
        // Each Realm collects once per Round: the round log is the register.
        if (state.round.some(r => r.age === state.turn.age && r.round === state.turn.round && r.seat === ctx.seat)) {
            return { ok: false, reason: 'доход этого раунда уже собран' };
        }

        const mat = gate.mat;
        const budget = EUBudget.budget(mat);
        const power = EUBudget.monarchPower(mat);

        mat.ducats = round1(mat.ducats + budget.total);
        for (const type of ['adm', 'dip', 'mil']) {
            mat.monarch[type] = Math.min(EURulesData.MONARCH.CAP, mat.monarch[type] + power[type]);
        }
        // Corruption is a cost of the treasury, printed per bracket. The last
        // bracket says "each 10 above" in words, so only numeric brackets pay now.
        const bracket = EURulesData.ECONOMY.CORRUPTION.find(b => mat.ducats <= b.upTo);
        const apCost = bracket && typeof bracket.ap === 'number' ? bracket.ap : 0;
        if (apCost > 0) mat.monarch.adm = Math.max(0, mat.monarch.adm - apCost);

        state.round.push({
            age: state.turn.age,
            round: state.turn.round,
            seat: ctx.seat,
            realm: mat.id,
            income: budget.income,
            costs: budget.costs,
            total: budget.total,
            ducats: round1(mat.ducats),
            corruption: apCost,
        });
        // Every seat collects in the same pass; the step closes when the last one has.
        const seats = state.seats.filter(s => s.realm).map(s => s.seat);
        const done = state.round.filter(r => r.age === state.turn.age && r.round === state.turn.round).map(r => r.seat);
        if (seats.every(s => done.includes(s))) state.turn.step = 'collected';

        return {
            ok: true,
            log: { kind: 'income', data: { total: budget.total, ducats: round1(mat.ducats), corruption: apCost } },
        };
    },
});

/**
 * Move to the next phase of the Round. The host drives the clock; the steps of
 * each phase are its own commands, so this only opens and closes them.
 */
EURules.add('nextPhase', {
    hint: 'следующая фаза раунда',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const order = EURulesData.ROUND.PHASES;
        const at = order.indexOf(state.turn.phase);
        if (at < 0) return { ok: false, reason: 'неизвестная фаза' };
        if (state.turn.phase === 'income' && state.turn.step !== 'collected') {
            return { ok: false, reason: 'не все места собрали доход' };
        }
        const next = order[at + 1];
        if (next) {
            state.turn.phase = next;
            state.turn.step = next === 'income' ? 'open' : '';
            state.pending = { kind: 'phase', seat: null, phase: next };
            return { ok: true, log: { kind: 'phase', data: { phase: next } } };
        }
        // Cleanup is the last phase: the Round ends and the next one begins.
        state.turn.round++;
        if (state.turn.round > EURulesData.ROUND.ROUNDS_PER_AGE) {
            state.turn.round = 1;
            state.turn.age++;
        }
        if (state.turn.age > EURulesData.ROUND.AGES) {
            state.phase = 'over';
            state.pending = { kind: 'over', seat: null };
            return { ok: true, log: { kind: 'over', data: { age: state.turn.age - 1 } } };
        }
        for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats))) {
            mat.hasPassed = false;
            mat.eventsTaken = 0;
        }
        state.turn.phase = 'draw';
        state.turn.step = '';
        state.turn.seat = state.seats.filter(s => s.realm)[0].seat;
        state.pending = { kind: 'phase', seat: null, phase: 'draw' };
        return { ok: true, log: { kind: 'round', data: { age: state.turn.age, round: state.turn.round } } };
    },
});
