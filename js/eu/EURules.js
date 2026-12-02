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
