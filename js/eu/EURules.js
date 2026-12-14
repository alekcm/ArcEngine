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
    /** Scenario helpers assigned below. */
    scenarioOf: null,
    isOffLimits: null,
    missionChoiceOf: null,
    provinceChoiceOf: null,

    /**
     * What the Action Phase looks like from outside; filled in below, once the
     * turn helpers exist. Declared here so the type of the singleton is complete.
     * @type {(state:any)=>any}
     */
    actionInfo: null,

    /**
     * Which victory condition a War meets right now (§10.1). The War sheet is
     * drawn from this one function, so the panel never judges a War itself.
     * @type {(state:any, war:any)=>any}
     */
    warVictory: null,

    /**
     * Roll Rebel Dice for one Area of one Realm (§14.2); assigned with the rule
     * below, declared here so the type of the singleton is complete.
     * @type {(state:any, mat:any, area:string)=>any}
     */
    rollRebelArea: null,
    /** The Idea display of the table, filled on first use (§08-ideas). */
    ideaDisplay: null,
    /** The same display read without writing it — what the panel draws. */
    displayOf: null,
    /** Prestige of one Research: the researcher and the earlier owners (§08). */
    researchPrestige: null,
    /** The Mission hand of a Realm, filled to the printed size (§17.2). */
    missionHand: null,
    /**
     * §4.7: the verdict of one Mission's printed requirement — met, not met, or
     * unreadable (null, never guessed into the score).
     * @type {(state:any, mat:any, id:string)=>boolean|null}
     */
    missionMet: null,
    /** The four Milestones of the Age, dealt from the data (§17.3). */
    dealMilestones: null,
    /** The Trade table of one node, read from the data (§12.5) — what the panel draws. */
    tradeSheet: null,
    /** Where each Merchant stands, made once and then only moved (§12.4). */
    merchantTable: null,
    /**
     * The Battle Dice a General adds, read from the banner (§09a). Declared here
     * so the type of the singleton is complete, assigned with the rule below.
     * @type {(mat:any, sea?:boolean)=>number}
     */
    leaderDice: null,
    /**
     * The Event Display of the Round: dealt in the Draw Phase, emptied when the
     * next Round deals. What a card shows and where its Ducats are is state, so
     * every panel reads the same row (§16.2).
     */
    /** @type {(state:any)=>any} */
    dealEvents: null,
    /**
     * The Event deck of an Age: every A-Event, the B-Events, and the Events of
     * the Realms actually seated (§16.1). Returns card ids, shuffled.
     * @type {(state:any, age:number, half?:number)=>string[]}
     */
    eventDeck: null,
    /**
     * The row of Events as a panel reads it: the card as printed, the Ducats on
     * it, and the back of a card not yet revealed (§16.2).
     * @type {(state:any)=>any}
     */
    eventRow: null,
    /**
     * What one Event would change if taken now: the steps its printed text gives,
     * and the sentences this game cannot execute yet. The panel shows both, so a
     * card never looks stronger than it is.
     * @type {(state:any, id:string, option?:string)=>any}
     */
    eventPreview: null,
    /**
     * Every Area name the boards print, in one list. The panel offers them as the
     * choices of "influence here", so a typed "Aragon" cannot become an Area of
     * its own next to the map's "ARAGON".
     * @returns {string[]}
     */
    areaNames: null,
    /**
     * §15 Religion & Faith: every Area's faith as the boards printed it, the faith
     * of one Area by any spelling of its name, the Areas where a Realm faces
     * Religious Dissent, and the Provinces it holds as this table reads them.
     * @param {any} [state] the table, when its changes are read too
     * @returns {Record<string, string|null>}
     */
    faiths: null,
    /** @type {(area:string, state?:any)=>string|null} */
    faithOf: null,
    /**
     * §15.3: the State Religion of a Realm and the Areas of Religious Dissent.
     * @type {(state:any, id:string)=>{religion:string|null, areas:Array<{area:string, faith:string}>, unprinted:number}}
     */
    dissent: null,
    /**
     * The Provinces of a Realm: the printed tables and its own setup card.
     * @type {(state:any, mat:any)=>Array<{name:string, area:string|null}>}
     */
    landOf: null,
    /**
     * §21: the Realm-Event of a Realm that left the game comes off the Event
     * display and the next card of the pile takes its place.
     * @type {(state:any)=>string[]}
     */
    dropRetiredEvents: null,
    /**
     * §21: the bottom edge of the Event nobody picked, resolved for the table.
     * @type {(state:any, seat?:number|null)=>any}
     */
    resolveUnpicked: null,
    /**
     * §20.2: is this table the two-player game without bots?
     * @type {(state:any)=>boolean}
     */
    twoPlayerVariant: null,
    /**
     * §19.1: the Curia's printed opening position of a Scenario, or null.
     * @type {(state:any)=>{track:Array<string>, roma:string|null, id:string}|null}
     */
    openingCuria: null,
    /**
     * §19.1: how many regular Cardinal slots are in play (Catholic PRs + 1).
     * @type {(state:any)=>number}
     */
    curiaSlots: null,
    /**
     * §19.1-19.2: the Papal Controller, and whether the control is Uncontested.
     * @type {(state:any)=>{realm:string|null, uncontested:boolean, most:number, tied:string[]}}
     */
    curiaController: null,
    /**
     * Lay a Religion token on an Area of this table (`state.areaFaiths`).
     * @type {(state:any, area:string, faith:string|null)=>string|null}
     */
    setFaith: null,
    /**
     * §16.5 Secondary Effects: the symbols of one Event card, resolved left to
     * right for the Active Player. Returns what took hold and what was refused.
     * @type {(state:any, card:any, activeSeat:number, cmd?:any)=>{done:Array<any>, refused:Array<{symbol:string, why:string}>}}
     */
    secondary: null,
    /**
     * Play the printed text of one Event (§16.3) on the table, for the Realm that
     * took it.
     * @type {(state:any, card:any, option:string, seat:number)=>any}
     */
    eventPlay: null,

    /**
     * M8 (solo-bot §p. 1-3): a bot's own pieces — deck, difficulty row, Power and
     * the printed Manpower floor — put on its mat when the party starts.
     * @type {(state:any)=>number}
     */
    seatBots: null,
    /**
     * M8 (solo-bot §p. 3): what the end of a Round does to every bot — the Spent
     * pile back to Supply, the difficulty row gained, the used cards reshuffled.
     * @type {(state:any)=>Record<string, any>}
     */
    endRoundBots: null,

    /**
     * The Final Scoring of §4.7, the reason the game ends, and the end itself.
     * @type {(state:any)=>Array<any>}
     */
    standings: null,
    /** @type {(state:any)=>string|null} */
    endReason: null,
    /** @type {(state:any, reason:string)=>any} */
    finish: null,
    /** The Sea spaces a Realm's Ships reach this Turn (§9b) — what the panel prints. */
    /** @type {(state:any, seat:number)=>Array<any>} */
    navalTargets: null,

    /** The Peace Terms of §10 and their printed requirements; see the table below. */
    /** @type {Record<string, any>} */
    PEACE_TERMS: {},
    /**
     * Can this Term be enforced right now? (§10.1 and 10-peace-terms.md)
     * @type {(state:any, war:any, victorId:string, term:string)=>{ok:boolean, reason?:string}}
     */
    peaceCheck: null,

    /**
     * Register one command.
     * @param {string} name
     * @param {{fields:Record<string,string>, roles?:string[], apply:(state:any, cmd:any, ctx:any)=>any,
     *          hint:string, mutates?:boolean}} def
     *   fields — payload name -> JSON type ('string'|'int'|'bool'|'array'|'object'|'any');
     *           a trailing '?' makes the field optional (checked only when sent)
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
        for (const [field, raw] of Object.entries(def.fields)) {
            // 'type?' — the field may be left out (a whole army, a default count).
            const optional = raw.endsWith('?');
            const type = optional ? raw.slice(0, -1) : raw;
            const v = cmd[field];
            if (v === undefined) {
                if (optional) continue;
                return `нет поля ${field}`;
            }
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
/**
 * Lobby only: the Scenario this table plays. `data/scenarios.json` lists what the
 * box prints; naming one fixes its seats, its board side, its Event decks and its
 * Mission picks. The host chooses it before anyone takes a Realm.
 *   { id: string }   — "" takes the Scenario off the table again
 */
EURules.add('setScenario', {
    hint: 'выбрать сценарий стола (лобби)',
    fields: { id: 'string' },
    roles: ['host'],
    apply(state, cmd, ctx) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'сценарий выбирают в лобби' };
        const id = String(cmd.id || '').trim();
        const list = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios
            ? EU_DATA.scenarios.scenarios : []) || [];
        if (id) {
            const found = list.find(s2 => s2.id === id);
            if (!found) return { ok: false, reason: 'такого сценария в коробке нет: ' + id };
            // A Scenario fixes the table: its printed Realms are the only ones on it.
            if (state.seats.some(s2 => s2.realm && !(found.realms || []).includes(s2.realm))) {
                return { ok: false, reason: 'сначала освободите державы, которых в ' + id + ' нет' };
            }
            state.opts.scenario = id;
            // The Scenario's own printed table fixes the number of seats.
            const want = Math.max((found.realms || []).length, found.players || 0, 0);
            if (want) state.opts.maxSeats = want;
            // Lobby choices belong to the previous page: a new Scenario starts clean.
            state.missionPicks = {};
            state.provinceChoices = {};
        } else {
            state.opts.scenario = '';
        }
        return { ok: true, log: { kind: 'scenario', data: { id: state.opts.scenario || null,
            title: id ? (list.find(s2 => s2.id === id) || {}).title || id : null,
            seats: state.opts.maxSeats } } };
    },
});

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
        // A Realm is playable when it has a printed setup card for THIS table's
        // board side: `setup` (1444) or `setup1618`. The 1618 cards are read from
        // the Scenario tables (S1-05, S3-03), so a 1618-only Realm — Spain,
        // Russia, Polish-Lithuania — is seated by the Scenario that prints it,
        // and a 1444-only Realm cannot leak into a 1618 lobby, or the reverse.
        // A named Scenario with a resolved Player Realms list (`data/scenarios.json`)
        // only seats the Realms it prints — S2-01 is 6 named Realms, not any 17.
        const sc = tableScenario(state);
        const playable = (typeof EU_DATA !== 'undefined' ? EU_DATA.realms.realms : [])
            .some(r => r.id === cmd.realm && !!EUPlayers.setupFor(r, state, sc));
        if (!playable) return { ok: false, reason: 'нет такой державы: ' + cmd.realm };
        if (sc && sc.realms && !sc.realms.includes(cmd.realm)) {
            return { ok: false, reason: `сценарий ${sc.id} не разыгрывает державу ${cmd.realm}` };
        }
        if (state.seats.some(s => s.seat !== ctx.seat && s.realm === cmd.realm)) {
            return { ok: false, reason: 'держава уже занята' };
        }
        const old = seat.realm;
        seat.realm = cmd.realm;
        seat.ready = false;
        if (old !== cmd.realm && state.missionPicks) delete state.missionPicks[ctx.seat];
        if (old !== cmd.realm && state.provinceChoices) delete state.provinceChoices[ctx.seat];
        // A free Realm goes back to the pool: sealed in the state, nothing else.
        if (old && old !== cmd.realm) delete state.realms[old];
        state.realms[cmd.realm] = { seat: ctx.seat };
        return { ok: true, log: { kind: 'pick', data: { realm: cmd.realm, from: old || null } } };
    },
});

/**
 * The lobby choices a Scenario page prints about the TABLE itself (S2-01):
 * which DNPRs start, whether the printed variant replaces a Realm, and who sits
 * in the seats. All three are the host's and all three are lobby-only — a table
 * that has begun is not re-dealt.
 *   { on: bool, dnprs?: string[], colours?: Record<string,string> }
 */
EURules.add('setDnprs', {
    hint: 'стартовые DNPR: включить/выключить и выбрать, кто именно выходит на карту (лобби)',
    fields: { on: 'bool', dnprs: 'array?', colours: 'object?' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'DNPR выбирают в лобби' };
        const sc = scenarioOf(state);
        if (!sc) return { ok: false, reason: 'сценарий не назван: DNPR печатает его страница' };
        if (!cmd.on) {
            state.opts.dnprs = [];
            return { ok: true, log: { kind: 'lobby', data: { dnprs: [] } } };
        }
        // The Realm list is the page's when it prints one ("we suggest using
        // ›Denmark (pink), ›Portugal (green), and ›Mamluks (orange)"); otherwise the
        // host names Realms and the colour comes from the card that will use it.
        const printed = (sc.dynamicNprs || []).map(r => r.realm);
        const wanted = Array.isArray(cmd.dnprs) && cmd.dnprs.length ? cmd.dnprs : printed;
        const colours = cmd.colours || {};
        const resolved = [];
        for (const raw of wanted) {
            const id = realmIdByTitle(raw) || (typeof raw === 'string' ? raw : null);
            if (!id) return { ok: false, reason: 'такой державы нет: ' + raw };
            const known = (sc.dynamicNprs || []).find(r => r.realm === id);
            const colour = String(colours[id] || (known && known.colour) || '').toLowerCase() || null;
            if (!colour) return { ok: false, reason: `укажите цвет DNPR для ${realmTitle(id)}` };
            // One colour, one DNPR: an Event symbol "picks a DNPR of that colour".
            if (resolved.some(r => r.colour === colour)) {
                return { ok: false, reason: `цвет ${colour} уже занят` };
            }
            resolved.push({ realm: id, colour });
        }
        state.opts.dnprs = resolved;
        return { ok: true, log: { kind: 'lobby', data: { dnprs: resolved } } };
    },
});

/**
 * Start with the printed variant (S2-01: "›Austria replaced by ›Muscovy, using
 * Setup Card 005-1"). The page prints both halves — the Realm swap and the Event
 * swaps — so the flag only says yes; what it means is read from the Scenario.
 *   { on: bool }
 */
EURules.add('setVariant', {
    hint: 'играть напечатанный вариант сценария (Muscovy вместо Austria) — лобби',
    fields: { on: 'bool' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'вариант выбирают в лобби' };
        const sc = scenarioOf(state);
        if (!sc) return { ok: false, reason: 'сценарий не назван' };
        if (!sc.variant || !sc.variant.replaces) {
            return { ok: false, reason: `у сценария ${sc.id} напечатанного варианта нет` };
        }
        if (!cmd.on) {
            state.opts.variant = false;
            return { ok: true, log: { kind: 'lobby', data: { variant: false } } };
        }
        // The swap takes a Realm OUT of the printed roster and puts one IN: a seat
        // already holding either of them would be left without a card.
        const out = realmIdByTitle(sc.variant.replaces);
        const into = realmIdByTitle(sc.variant.with);
        if (!out || !into) return { ok: false, reason: 'вариант называет державы, которых нет в книге' };
        const occupant = state.seats.find(s2 => s2.realm === out);
        if (occupant) {
            return { ok: false, reason: `сначала освободите место ${realmTitle(out)}: вариант заменяет её` };
        }
        state.opts.variant = true;
        return { ok: true, log: { kind: 'lobby', data: { variant: true, replaces: out, with: into } } };
    },
});

/**
 * Who plays whom: the Scenario's printed roster dealt to seats, each one a person
 * or a Bot, and the Realms nobody took played as Bots — "за кого играю я, за кого
 * другие, кто останется ботом". The host makes the deal; a seat the host names is
 * seated and ready, and every unclaimed printed PR gets a Bot in a free seat.
 *   { humans?: Array<{seat: int, realm: string}>, bots?: object|string[], level?: string, fill?: bool }
 */
EURules.add('seatRoster', {
    hint: 'раздать державы сценария: кто человек, кто бот, кто остаётся непринятым (лобби)',
    fields: { humans: 'array?', bots: 'array?', level: 'string?', fill: 'bool?' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'состав стола выбирают в лобби' };
        const sc = tableScenario(state);
        if (!sc || !Array.isArray(sc.realms) || !sc.realms.length) {
            return { ok: false, reason: 'у этого стола нет напечатанного состава держав' };
        }
        const level = EUBot.level(cmd.level || EURulesData.BOT.DEFAULT_LEVEL);
        if (!level) return { ok: false, reason: 'такой сложности буклет не печатает: ' + cmd.level };
        const humans = Array.isArray(cmd.humans) ? cmd.humans : [];
        const botsWanted = Array.isArray(cmd.bots) ? cmd.bots : [];
        const taken = new Map();
        for (const one of humans) {
            const seat = Number(one && one.seat);
            const realm = realmIdByTitle(one && one.realm) || (one && one.realm);
            if (!realm || !sc.realms.includes(realm)) {
                return { ok: false, reason: `сценарий ${sc.id} не разыгрывает державу ${one && one.realm}` };
            }
            if (!(seat >= 0 && seat < state.opts.maxSeats)) {
                return { ok: false, reason: 'нет такого места: ' + seat };
            }
            if (taken.has(realm)) return { ok: false, reason: 'держава названа дважды: ' + realmTitle(realm) };
            taken.set(realm, { seat, bot: false });
        }
        for (const raw of botsWanted) {
            const one = typeof raw === 'string' ? { realm: raw } : raw;
            const realm = realmIdByTitle(one.realm) || one.realm;
            if (!realm || !sc.realms.includes(realm)) {
                return { ok: false, reason: `сценарий ${sc.id} не разыгрывает державу ${one.realm}` };
            }
            if (taken.has(realm)) return { ok: false, reason: 'держава названа дважды: ' + realmTitle(realm) };
            taken.set(realm, { seat: null, bot: true });
        }
        // A Realm nobody took stays out of the game unless the host asks for Bots
        // to fill the rest; `fill: false` is how a two-person table is set up.
        const rest = sc.realms.filter(id => !taken.has(id));
        if (cmd.fill !== false && rest.length) {
            for (const id of rest) taken.set(id, { seat: null, bot: true });
        }
        // Seats: a person keeps the place they are already sitting in; a Bot takes
        // the first place nobody holds. A place that held a Realm the host is
        // re-dealing gives it up first — the deal is the whole table, not an add-on.
        state.bots = {};
        // The deal replaces the REALMS, never the people. A seat keeps its place,
        // its name and its role (the host stays the host) even when the Realm it
        // held is re-dealt to a Bot — otherwise the table loses whoever runs it.
        // A place with no Realm yet is a person waiting for one, not a leftover:
        // it keeps its place too, and the Realm they are dealt lands in it.
        state.seats = state.seats.filter(s2 => !s2.realm
            || (taken.has(s2.realm) && !taken.get(s2.realm).bot));
        for (const s2 of state.seats) {
            const how = taken.get(s2.realm);
            if (how && !how.bot) how.seat = s2.seat;
        }
        const occupants = new Set(state.seats.map(s2 => s2.seat));
        const rows = [];
        for (const [realm, how] of taken) {
            const human = !how.bot;
            let seat = human && how.seat !== null && how.seat !== undefined ? Number(how.seat) : null;
            if (seat === null) {
                seat = [...Array(state.opts.maxSeats).keys()].find(i => !occupants.has(i));
                if (seat === undefined) return { ok: false, reason: 'места за столом кончились' };
            }
            // A person may already hold the place; a Bot must not take a held one.
            const sitting = state.seats.find(s2 => s2.seat === seat);
            if (sitting && (!human || sitting.host === false && sitting.realm)) {
                return { ok: false, reason: 'место уже занято: ' + seat };
            }
            if (sitting) {
                sitting.realm = realm;
                sitting.ready = true;
            } else {
                state.seats.push({ seat, name: human ? 'Игрок ' + (seat + 1) : 'Бот ' + (seat + 1),
                    realm, ready: true, host: false, connected: true });
                occupants.add(seat);
            }
            if (!human) state.bots[seat] = { realm, level: level.level };
            rows.push({ seat, realm, bot: !human });
        }
        state.seats.sort((a, b) => a.seat - b.seat);
        state.realms = Object.fromEntries(state.seats.filter(s2 => s2.realm).map(s2 => [s2.realm, { seat: s2.seat }]));
        return { ok: true, log: { kind: 'lobby', data: { roster: rows } } };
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

/** The printed name of a Realm id, for a refusal that has to say which Realm. */
function realmTitle(id) {
    const hit = (typeof EU_DATA !== 'undefined' ? EU_DATA.realms.realms : []).find(r => r.id === id);
    return hit ? String(hit.name).replace(/\*/g, '') : String(id);
}

/**
 * The host starts the party: all seats ready, at least two seats. A named
 * Scenario with a printed Player Realms list (S2-01) starts only with exactly
 * those Realms at the table; its first player, the order of play and its
 * starting Missions come from the same record, and its printed opening Curia
 * is seated here (§19.1 — it is part of setting the table up, not a later step).
 */
EURules.add('start', {
    hint: 'начать партию',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'уже начато' };
        const sc = tableScenario(state);
        const seated = state.seats.filter(s => s.realm);
        // Every side of the board starts only from printed setup cards: a Realm
        // this build has no card for cannot be dealt a mat (§3).
        const side = EUGeography.year(state);
        const endless = seated.filter(s => !EUPlayers.setupFor(EUPlayers.realm(s.realm), state, sc));
        if (endless.length) {
            return { ok: false, reason: `нет стартовой карты ${side} года: `
                + endless.map(s => realmTitle(s.realm)).join(', ') };
        }
        // §03: a Realm whose setup prints alternative pairs of Provinces starts with the
        // pair its player chose in the lobby (DEBT-SETUP-1). Nothing is guessed.
        const unchosen = seated.filter(s => (EUPlayers.setupFor(EUPlayers.realm(s.realm), state, sc) || {}).provinceChoice
            && (state.provinceChoices || {})[s.seat] === undefined);
        if (unchosen.length) {
            return { ok: false, reason: 'выберите стартовые провинции: ' + unchosen.map(s => realmTitle(s.realm)).join(', ') };
        }
        // The printed roster is the table, unless the two-player variant (§20.2)
        // is on: that variant is a way of playing a Scenario with fewer seats.
        if (sc && sc.realms && !state.opts.twoPlayers) {
            const have = seated.map(s => s.realm);
            const missing = sc.realms.filter(r => !have.includes(r));
            if (seated.length !== sc.realms.length || missing.length) {
                const list = missing.map(realmTitle).join(', ');
                return { ok: false, reason: `сценарий ${sc.id} разыгрывают ${sc.realms.length} держав`
                    + (list ? `: не хватает ${list}` : ' — каждое место должно выбрать державу') };
            }
        }
        if (seated.length < 2) return { ok: false, reason: 'нужно хотя бы два игрока с державами' };
        if (state.seats.some(s => s.realm && !s.ready)) return { ok: false, reason: 'не все готовы' };
        const picks = sc && sc.missions && sc.missions.picks ? sc.missions.picks : 0;
        if (picks) {
            // A BOT does not choose: its starting Missions are the first of its own
            // green ones, taken here in the printed order, so a table of two people
            // and four Bots is not held up by four seats that never answer.
            for (const s of seated) {
                if (!state.bots || !state.bots[s.seat]) continue;
                if (((state.missionPicks || {})[s.seat] || []).length === picks) continue;
                state.missionPicks = state.missionPicks || {};
                state.missionPicks[s.seat] = startingMissions(state, s.realm)
                    .map(m => m.id).slice(0, picks);
            }
            const lacking = seated.filter(s => ((state.missionPicks || {})[s.seat] || []).length !== picks);
            if (lacking.length) {
                return { ok: false, reason: `выберите по ${picks} стартовые миссии: ${lacking.map(s => realmTitle(s.realm)).join(', ')}` };
            }
        }
        state.phase = 'play';
        // §20.2: the variant is a fact of this table once the game has begun.
        state.twoPlayers = !!state.opts.twoPlayers;
        // The order of play is the printed clockwise order of the Scenario, and
        // its first player holds the First Player token in Round 1.
        const order = seated.slice();
        if (sc && sc.realms) order.sort((a, b) => sc.realms.indexOf(a.realm) - sc.realms.indexOf(b.realm));
        const first = (sc && sc.firstPlayer && order.find(s => s.realm === sc.firstPlayer)) || order[0];
        // Laying out the mats is part of starting, not a second rule.
        for (const s of seated) {
            const realm = EUPlayers.realm(s.realm);
            const card = EUPlayers.setupFor(realm, state, sc);
            const pair = card && card.provinceChoice
                ? card.provinceOptions[(state.provinceChoices || {})[s.seat]] : null;
            // The chosen pair is the Realm's setup for this table; the rest of the mat is printed.
            const setUp = pair ? { ...realm,
                [side === EURulesData.SETUP.SIDE_1618 ? 'setup1618' : 'setup']:
                    { ...card, provinces: pair, provinceChoice: false } }
                : realm;
            if (realm) state.mats[s.seat] = EUPlayers.mat(setUp, undefined, state);
            const mat = state.mats[s.seat];
            if (!mat) continue;
            if (picks) {
                // The Missions this Realm chose from its green starting Missions;
                // the other starting Missions are set aside for later Rounds.
                const chosen = (state.missionPicks || {})[s.seat] || [];
                const pool = startingMissions(state, s.realm).map(m => m.id);
                mat.missions = chosen.map(id => ({ id, scored: false }));
                mat.missionsAside = pool.filter(id => !chosen.includes(id));
            } else if (sc && sc.missions && sc.missions.printed
                && Object.hasOwn(sc.missions.printed, s.realm)) {
                // A Scenario that underlines its starting Missions deals exactly
                // those (S1-05: Austria 2A, 2C, 2D; Spain I none at all).
                mat.missions = EUPlayers.printedMissionPool(state, s.realm)
                    .map(id => ({ id, scored: false }));
            } else {
                // §17.2: the Realm opens with its starting Missions in hand, so a
                // player never has to ask the table to deal them.
                missionHand(state, mat);
            }
        }
        // Mirror the printed Alliances and Royal Marriages on the other Realm's
        // mat, when that Realm sits at this table (rules §11.2-11.3: a token is
        // on both Capitals).
        for (const s of seated) {
            const mat = state.mats[s.seat];
            if (!mat) continue;
            for (const token of [...(mat.alliances || []), ...(mat.marriages || [])]) {
                const other = marriageRealmOf(token);
                const theirs = Object.values(state.mats).find(m => m && m.id === other);
                if (!theirs) continue;
                if (!theirs.alliances) theirs.alliances = [];
                if (!theirs.marriages) theirs.marriages = [];
                if ((mat.alliances || []).includes(other) && !theirs.alliances.includes(mat.id)) theirs.alliances.push(mat.id);
                if (marriageWith(mat, other) && !marriageWith(theirs, mat.id)) theirs.marriages.push(mat.id);
            }
        }
        // §08-ideas: the display of three Ideas per type is laid out at setup.
        ideaDisplay(state);
        // §17.3: four Milestones, one per deck, stand on the table from Round one.
        EURules.dealMilestones(state, state.turn.age || 1);
        // V1 plays the Round from Phase 3 (Peace) to Phase 5 (Cleanup); V2 adds the
        // Action Phase in front of it. Order of play starts with seat order, the
        // First Player token follows the printed rule at the end of the Round.
        // The three decks are shuffled once, at setup: their sizes are public
        // from the first screen, their order never leaves the server.
        for (const kind of EURulesData.CARDS.DECKS) state.decks[kind] = newDeck(state, kind);
        // §12.1: the Trade Deck is shuffled once, at setup. A named Scenario may
        // set the † and/or * cards aside first (rules/scenarios-i-s1-00) —
        // `newTradeDeck` reads that from `data/scenarios.json`, nothing is
        // narrowed here that the Scenario itself did not print.
        state.tradeDeck = newTradeDeck(state);
        // §12.4: the Merchants stand where the setup cards print them, from Round one.
        merchantTable(state, true);
        // The Round opens where the printed sequence opens: the Draw Phase. A
        // Scenario whose Time Period starts in a later Age (1618 opens in Age
        // III) opens the clock there, with that Age's own Event deck (§16.2).
        state.turn = {
            age: (sc && sc.startAge) || 1, round: 1, phase: 'draw', seat: first.seat, step: '',
            first: first.seat,            // who holds the First Player token
            order: [],                    // seats in pass order, filled while passing
            seating: order.map(s => s.seat), // the clockwise order of play
        };
        // §19.1: the printed opening Curia of a named Scenario is laid out with the
        // table (S2-01: Castile C #1, Austria C #2, France C #3, England C #4,
        // Poland C #5). A Scenario that prints none leaves the track empty.
        seatOpeningCuria(state);
        // §16.2: the first Round opens with its Events already on display.
        EURules.dealEvents(state);
        // M8: a bot's own pieces — its deck, its difficulty row and its Power.
        const bots = EURules.seatBots(state);
        state.pending = { kind: 'phase', seat: null, phase: 'draw' };
        return { ok: true, log: { kind: 'start', data: { seats: seated.length, bots } } };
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

/** Cut costs: fire an advisor, disband a unit or recall Ships. Step A of Phase 4. */
EURules.add('cutCosts', {
    hint: 'снять расход: уволить советника или распустить войска',
    fields: { kind: 'string', index: 'int?', count: 'int?', where: 'string?' },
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
        // Section 4.4 A3: recall Ships at sea, at no Military Power cost. A Ship in
        // a Sea Zone comes into a Friendly Port that Zone faces (a Port key); a
        // Port that is full stays as it is, as no rule gives a right to overfill.
        if (cmd.kind === 'recall') {
            const zone = cmd.where ? zoneOfKey(cmd.where) : null;
            if (cmd.where && !zone) return { ok: false, reason: 'это место — не морская зона' };
            const back = recallShips(state, mat, zone);
            if (!back.count) {
                return { ok: false, reason: zone
                    ? 'у этой зоны нет вашего дружественного порта со свободным местом'
                    : 'в море нет ваших кораблей у дружественных портов' };
            }
            return { ok: true, log: { kind: 'cut', data: { what: 'recall', ports: back.ports, count: back.count } } };
        }
        return { ok: false, reason: 'распускать можно советника, отряд или вывести корабли в порт' };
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
        // §4.4 A3: a Bot has no Treasury to spend on 1/2 Ducat per Ship at sea and
        // no hand to press the recall with, so its own Income step recalls first;
        // a player recalls through `cutCosts` and keeps the choice.
        if (mat.bot && EURulesData.ARMY.RECALL_FREE) recallShips(state, mat);
        const budget = EUBudget.budget(mat);
        const power = EUBudget.monarchPower(mat);

        // "Bot Mats … do not have Treasury or Stability tracks, since Bots do not
        // deal with Ducats or Stability" (solo-bot p. 1). A Bot's mat therefore
        // keeps no treasury to go negative or to go Bankrupt: the printed
        // conversion is the table's own — every 5 Ducats of income is 1 [Bot
        // Power], at most 5, and an Interest token is -1 [Bot Power] (p. 16,
        // the conversion the booklet prints for a Realm that becomes a Bot).
        if (mat.bot) {
            const perPower = EURulesData.BOT.DUCATS_PER_POWER;
            const cap = EURulesData.BOT.DUCATS_POWER_MAX;
            const ducatsIn = round1(budget.total);
            const gained = ducatsIn > 0 ? Math.min(cap, Math.floor(ducatsIn / perPower)) : 0;
            const debt = (mat.interest || []).length;
            mat.botPower = Math.max(0, (mat.botPower || 0) + gained - debt);
            mat.ducats = 0;
            state.round.push({
                age: state.turn.age, round: state.turn.round, seat: ctx.seat, realm: mat.id,
                income: budget.income, costs: budget.costs, total: budget.total,
                ducats: 0, botPower: mat.botPower, botGained: gained, botDebt: debt,
                forcedLoans: 0, bankrupt: false,
            });
            const seatsNow = state.seats.filter(s => s.realm).map(s => s.seat);
            const doneNow = state.round.filter(r => r.age === state.turn.age && r.round === state.turn.round).map(r => r.seat);
            if (seatsNow.every(s => doneNow.includes(s))) state.turn.step = 'collected';
            return { ok: true, log: { kind: 'income', data: {
                total: budget.total, ducats: 0, bot: true, power: mat.botPower,
                gained, debt } } };
        }

        let ducats = round1(mat.ducats + budget.total);
        // 07 Loans: a Realm that cannot cover its expenses is forced to take Loans
        // (5 Ducats and one Interest token each) until the Treasury is back at 0, or it
        // holds the 5 tokens of the limit. Only then is it Bankrupt (07 Bankruptcy).
        const forced = [];
        while (ducats < 0 && mat.interest.length < EURulesData.ECONOMY.LOAN_LIMIT) {
            mat.interest.push({ from: state.turn.round, forced: true });
            ducats = round1(ducats + EURulesData.ECONOMY.LOAN_DUCATS);
            forced.push(state.turn.round);
        }
        mat.ducats = ducats;
        const went = mat.ducats < 0;
        if (went) bankrupt(state, mat);
        for (const type of ['adm', 'dip', 'mil']) {
            mat.monarch[type] = Math.min(EURulesData.MONARCH.CAP, mat.monarch[type] + power[type]);
        }
        // §18.1: at +6 Imperial Authority the printed row also pays 1 Prestige.
        if (power.prestige) mat.prestige = (mat.prestige || 0) + power.prestige;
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
            forcedLoans: forced.length,
            bankrupt: went,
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
/** The income of every bot seat of this Round, collected as its own Collect (§4.4). */
function collectForBots(state) {
    const done = state.round.filter(r => r.age === state.turn.age && r.round === state.turn.round).map(r => r.seat);
    for (const seat of state.seats.filter(x => x.realm).map(x => x.seat)) {
        const mat = state.mats[seat];
        if (!mat || !mat.bot || done.includes(seat)) continue;
        EURules.apply(state, { t: 'collect' }, { seat });
    }
}

EURules.add('nextPhase', {
    hint: 'следующая фаза раунда',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const order = EURulesData.ROUND.PHASES;
        const at = order.indexOf(state.turn.phase);
        if (at < 0) return { ok: false, reason: 'неизвестная фаза' };
        // A bot has no hand to press Collect with: the host collects for each bot
        // seat that has not yet, through the same command a player uses (§4.4).
        if (state.turn.phase === 'income' && state.turn.step !== 'collected') {
            collectForBots(state);
        }
        if (state.turn.phase === 'income' && state.turn.step !== 'collected') {
            return { ok: false, reason: 'не все места собрали доход' };
        }
        if (state.turn.phase === 'action' && !allPassed(state)) {
            return { ok: false, reason: 'фаза действий кончается, когда спасовали все' };
        }
        const seated = state.seats.filter(s => s.realm).map(s => s.seat);
        if (state.turn.phase === 'draw') {
            const unpaid = seated.filter(seat => unpaidCards(state, seat) > 0);
            if (unpaid.length) {
                return { ok: false, reason: 'есть непокрытые карты: за них надо заплатить или сбросить' };
            }
        }
        if (state.turn.phase === 'cleanup') {
            const over = overLimit(state);
            if (over.length) {
                return { ok: false, reason: `в руке больше ${EURulesData.ROUND.HAND_LIMIT} карт: сбросьте лишние` };
            }
        }
        const next = order[at + 1];
        if (next) {
            // Entering the Action Phase hands the first Turn to the First Player.
            state.turn.phase = next;
            state.turn.step = next === 'income' ? 'open' : '';
            // §4.3: Phase 3 is walked once per Round, so its marks start clean.
            if (next === 'peace') {
                state.turn.step = 'G';
                state.peace = { G: false, H: false, I: false };
            }
            if (next === 'action') {
                beginActionPhase(state);
                return { ok: true, log: { kind: 'phase', data: { phase: next, seat: state.turn.seat } } };
            }
            state.pending = { kind: 'phase', seat: null, phase: next };
            return { ok: true, log: { kind: 'phase', data: { phase: next } } };
        }
        // Leaving the Cleanup Phase IS the Cleanup Phase: §4.5 A3 refreshes the
        // Reserve and §4.5 C cuts the hand, and the report of the finished Round
        // is written once, here, so no screen has to remember it.
        const report = runCleanup(state);
        // Solo §p. 3: the Cleanup Phase is also where a bot takes its Power and
        // deals its deck again, so the report names both.
        const bots = EURules.endRoundBots(state);
        if (Object.keys(bots).length) report.bots = bots;
        // §4.7: the game may end after this Round's Phase 5.
        const reason = finalReason(state);
        if (reason) {
            const result = finishGame(state, reason);
            return { ok: true, log: { kind: 'over', data: { age: state.turn.age, cleanup: report, final: result } } };
        }
        // Cleanup is the last phase: the Round ends and the next one begins.
        state.turn.round++;
        if (state.turn.round > EURulesData.ROUND.ROUNDS_PER_AGE) {
            state.turn.round = 1;
            state.turn.age++;
        }
        if (state.turn.age > EURulesData.ROUND.AGES) {
            const result = finishGame(state, 'ages');
            return { ok: true, log: { kind: 'over', data: { age: state.turn.age - 1, cleanup: report, final: result } } };
        }
        // §4.6 "End of Age Routine": new Milestones and new Ideas for the new Age.
        const ageEnd = state.turn.round === 1 && report && report.endedAge;
        if (ageEnd) runEndOfAge(state, state.turn.age);
        // A new Round starts with the Draw Phase and a clean status mat.
        for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats))) {
            mat.hasPassed = false;
            mat.eventsTaken = 0;
            mat.hasTakenTurn = false;
            mat.extraTurns = 0;
        }
        // The First Player token is decided by the order of passing (§4.2, §4.5 B6).
        state.turn.first = nextFirstPlayer(state);
        state.turn.order = [];
        state.turn.final = false;
        state.turn.phase = 'draw';
        state.turn.step = '';
        state.turn.seat = state.turn.first;
        // §16.2: the new Round's Events are dealt in this Draw Phase.
        EURules.dealEvents(state);
        // §21: "in those Rounds where none of that PR's Events show up, auto-resolve
        // any symbols on the additional Unpicked Event" — only once a Realm has left
        // the table, since that is the rule that asks for it.
        if ((state.retired || []).length) {
            state.unpickedResolved = EURules.resolveUnpicked(state, state.turn.first);
        }
        state.pending = { kind: 'phase', seat: null, phase: 'draw' };
        return { ok: true, log: { kind: 'round', data: { age: state.turn.age, round: state.turn.round,
            retired: (state.retired || []).map(r => r.realm) } } };
    },
});

/**
 * What the Action Phase looks like from outside: whose Turn it is and what the
 * next pass would pay. One function, so a panel never recomputes the order.
 */
EURules.actionInfo = function actionInfo(state) {
    if (!state.mats || state.phase !== 'play') return null;
    const seated = state.seats.filter(s => s.realm).map(s => s.seat);
    const order = state.turn.order || [];
    return {
        seat: state.turn.seat,
        first: state.turn.first,
        order: order.slice(),
        passed: seated.filter(s => state.mats[s] && state.mats[s].hasPassed),
        events: Object.fromEntries(seated.map(s => [s, state.mats[s] ? state.mats[s].eventsTaken : 0])),
        nextReward: EUBudget.passDucats(seated.length, order.length),
        nextFirst: nextFirstPlayer(state),
        // The last wave of Turns: the ladder is spent, so a Turn is the last one.
        final: !!state.turn.final,
        paidPlaces: paidPlaces(state),
        // §20.2: the table that plays without bots says so here, with its own two
        // numbers — Events per Action Phase and the Ducats of the first Pass.
        twoPlayers: twoPlayerVariant(state) ? {
            events: eventsNeeded(state),
            firstPassDucats: EURulesData.TWO_PLAYERS.FIRST_PASS_DUCATS,
            extraTurns: Object.fromEntries(seated.map(s => [s, extraTurnsFor(state, s)])),
        } : null,
    };
};



// ---------------------------------------------------------------------------
//  V18 — Non-Player Realms at War (§13.4): an NPR is not a seat, so it has no
//  mat and no Turn. It Owns Provinces by its flag, defends an Area with Infantry
//  equal to its MC there, and — if a PR marches into its land — a Battle takes
//  place at once. The numbers are EURulesData.NPR, and which Provinces an NPR
//  Owns is EUNpr (one answer, read by the map and by the rule).
// ---------------------------------------------------------------------------

/**
 * Declare War on a Non-Player Realm (§13.4). Allowed even with no seat at the
 * table: an NPR is a Realm of the map, not a player. The War joins `state.wars`
 * like any other, so §10 reads one list and the Cleanup sees it too.
 *   {realm, casus?}
 */
EURules.add('warOnNpr', {
    hint: 'объявить войну державе без игрока (§13.4)',
    fields: { realm: 'string', casus: 'bool?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        if (!EUNpr.isNpr(state, cmd.realm)) {
            return { ok: false, reason: 'за этим столом такой державы без игрока нет: ' + cmd.realm };
        }
        if (mat.id === cmd.realm) return { ok: false, reason: 'себе войну не объявляют' };
        if (hasToken(mat, 'alliances', cmd.realm)) return { ok: false, reason: 'на союзника войну не объявляют' };
        const truce = truceBetween(state, state.turn.round, mat.id, cmd.realm);
        if (truce) return { ok: false, reason: `перемирие до раунда ${truce.untilRound}` };
        if (warBetween(state, mat.id, cmd.realm)) return { ok: false, reason: 'война уже идёт' };
        if (mat.monarch.mil < EURulesData.DIPLO.WAR_POWER) return { ok: false, reason: 'нужна 1 военная власть' };
        mat.monarch.mil -= EURulesData.DIPLO.WAR_POWER;
        let stability = 0;
        if (!cmd.casus) stability += EURulesData.DIPLO.WAR_STABILITY;
        mat.stability = Math.max(EURulesData.STABILITY.MIN, (mat.stability || 0) - stability);
        state.wars = (state.wars || []).concat([{
            id: 'war-' + ((state.warSeq || 0) + 1),
            attacker: mat.id, defender: cmd.realm, npr: true,
            since: { age: state.turn.age, round: state.turn.round },
            casus: !!cmd.casus,
        }]);
        state.warSeq = (state.warSeq || 0) + 1;
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'war', data: { seat: ctx.seat, realm: cmd.realm, npr: true,
            casus: !!cmd.casus, stability, next: turned.data.seat } } };
    },
});

/** Is this Province Occupied by anyone, read from the mats (the one record). */
function occupiedByAnyone(state, name) {
    return EUSiege.provinces(state).some(p => p.seat >= 0
        && String(p.name).toLowerCase() === String(name).toLowerCase() && p.occupiedBy);
}

/** Take one of my Occupation tokens off an NPR's Province (§9.8 undo). */
function giveBackNpr(state, mat, name) {
    if (!mat || !Array.isArray(mat.occupied)) return false;
    const key = String(name).toLowerCase();
    const token = mat.occupied.find(o => o && o.owner === 'npr' && String(o.name).toLowerCase() === key);
    if (!token) return false;
    mat.occupied = mat.occupied.filter(o => o !== token);
    return true;
}

/**
 * The defence an NPR puts up in an Area, for the panel and the Battle: its MC
 * there, the Units that MC buys, and whether the NPR is somebody's Active Ally
 * (§13.4 "If an NPR is the Active Ally of a PR, they defend with only half").
 * @returns {{area:string, mc:number, units:number, ally:boolean, capitalArea:boolean}}
 */
function nprDefence(state, id, area) {
    const realm = EUNpr.realmById(id);
    const ally = Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
        .some(m => m && (m.alliances || []).includes(id));
    const units = EUNpr.defenders(state, id, area, { ally, occupied: name => occupiedByAnyone(state, name) });
    return {
        area,
        mc: units.mc,
        units: units.units,
        ally: units.ally,
        capitalArea: !!realm && EUGeography.capitalArea(realm, state) === EUGeography.areaName(area, state),
    };
}

/**
 * §13.4 "NPRs defending Sea Zones": "Each time a PR moves any of their Ships
 * into a Sea Zone adjacent to an Enemy NPR, they will engage you in a Naval
 * Battle with a number of Light Ships equal to their NC for that Sea Zone."
 * Only Ports that face this Zone count, and only NPRs at War with the mover do.
 * @returns {Array<{npr:string, nc:number, ports:string[]}>}
 */
function nprSeaDefences(state, zone, seat) {
    const mover = matOf(state, seat >= 0 ? (state.mats[seat] || {}).id : null);
    const out = [];
    for (const realm of EUNpr.realms()) {
        const id = realm.id;
        if (!EUNpr.isNpr(state, id)) continue;
        const atWar = state.wars.some(w => !w.ended && ((w.attacker === id && w.defender === (mover && mover.id))
            || (w.defender === id && w.attacker === (mover && mover.id))));
        if (!atWar) continue;
        const { nc, ports } = EUNpr.nc(state, id, zone);
        if (nc > 0) out.push({ npr: id, nc, ports });
    }
    return out.sort((a, b) => b.nc - a.nc);
}

/**
 * The Leader an NPR force gets for one Battle (§13.4 "NPR behavior in Battle"):
 * a card from the top of the Military deck, kept only if it carries a Leader, and
 * discarded when the Battle ends. The deck is the table's own, so the draw and
 * the discard go through the same `state.decks` every seat draws from.
 * @returns {{name:string, dice:string, id:string}|null}
 */
function nprLeader(state) {
    const pile = state.decks && state.decks.MIL;
    if (!pile) return null;
    const id = drawOne(state, 'MIL', []);
    if (!id) return null;
    const card = cardById(id);
    const ch = card && card.character;
    if (!ch || ch.kind !== 'leader' || !ch.dice) {
        // No Leader on the card: it goes back to the bottom of the discard pile.
        pile.discard.push(id);
        return null;
    }
    return { name: ch.name || (card && card.title) || 'вождь', dice: ch.dice, id };
}

/**
 * §13.4 "Beyond the first Round of Battle": an NPR Retreats whenever it has fewer
 * Units than its Enemy after a Round, unless it defends its Capital Area or the
 * last Area where it still holds Provinces — there it fights to the last Unit.
 * A Retreat removes every one of its Units: an NPR never keeps a standing Army.
 * @returns {{retreat:boolean, why:string}}
 */
function nprRetreats(state, battle) {
    if (!EURulesData.NPR.RETREAT_WHEN_FEWER) return { retreat: false, why: 'правило отступления выключено' };
    const mine = sideUnits(state, battle, -1);
    const theirs = sideUnits(state, battle, battle.attacker);
    if (mine >= theirs) return { retreat: false, why: 'у него не меньше отрядов, чем у врага' };
    const realm = EUNpr.realmById(battle.npr);
    const capital = EUGeography.capitalArea(realm, state);
    const held = EUNpr.areaNames(state, battle.npr);
    if (capital && String(battle.where).toUpperCase() === String(capital).toUpperCase()) {
        return { retreat: false, why: 'он защищает столичную область' };
    }
    if (held.length === 1 && String(held[0]).toUpperCase() === String(battle.where).toUpperCase()) {
        return { retreat: false, why: 'это последняя его область на карте' };
    }
    return { retreat: true, why: 'у него меньше отрядов, чем у врага' };
}

/**
 * Move Units into an Area with an Enemy NPR's Provinces (§13.4 "NPRs defending
 * Areas"): a Land Battle takes place at once, and the NPR's Units are on the
 * table for it — as Infantry, under the same Battle Dice as any other Army.
 * The NPR's Units are then removed (§13.4 "Aftermath"), because an NPR never
 * keeps a standing Army.
 *   {where, npr}
 */
EURules.add('defendNpr', {
    hint: 'бой с обороной NPR в области (§13.4)',
    fields: { where: 'string', npr: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        if (!EUNpr.isNpr(state, cmd.npr)) return { ok: false, reason: 'это не держава без игрока: ' + cmd.npr };
        if (!warBetween(state, mat.id, cmd.npr)) return { ok: false, reason: 'войны с этой державой нет' };
        const defence = nprDefence(state, cmd.npr, cmd.where);
        if (!defence.units) {
            return { ok: false, reason: 'NPR не обороняет эту область: в ней нет его провинций рядом' };
        }
        const army = (mat.armies || []).find(a => a.where === cmd.where) || null;
        if (!army) return { ok: false, reason: 'в этой области нет вашей армии' };
        const mine = (army.units || []).filter(u => EURulesData.ARMY.LAND.includes(u.type))
            .reduce((n, u) => n + (u.count || 0), 0);
        if (!mine) return { ok: false, reason: 'в этой области нет ваших сухопутных отрядов' };
        const open = (state.battles || []).find(b => b.open && b.where === cmd.where);
        if (open) return { ok: false, reason: 'бой в этой области уже идёт' };

        // §13.4 "NPR behavior in Battle": a force of 3+ Units draws a Military
        // card — a Leader on it adds his Battle Dice, and the card is discarded
        // when the Battle ends. The draw is from the shared deck, so it is the
        // same shuffle the seats draw from.
        const leader = defence.units >= EURulesData.NPR.LEADER_MIN_UNITS ? nprLeader(state) : null;
        // The NPR force is a Battle object like any other, so the same dice and
        // the same Casualty rules apply; `npr` marks whose Units they are.
        const battle = {
            id: 'battle-' + ((state.battleSeq || 0) + 1),
            where: cmd.where,
            attacker: ctx.seat,
            defender: -1,
            npr: cmd.npr,
            nprUnits: defence.units,
            nprHits: 0,
            nprLeader: leader,
            open: true,
            round: 1,
            dice: null,
            wounds: {},
            retreated: [],
        };
        state.battles = (state.battles || []).concat([battle]);
        state.battleSeq = (state.battleSeq || 0) + 1;
        return { ok: true, log: { kind: 'nprBattle', data: { seat: ctx.seat, npr: cmd.npr,
            where: cmd.where, units: defence.units, mc: defence.mc, ally: defence.ally,
            leader: leader ? { name: leader.name, dice: leader.dice } : null } } };
    },
});

/**
 * §13.4 "NPRs defending Sea Zones": the Naval Battle a PR fights when it sails
 * into a Zone an Enemy NPR's Ports face. The NPR fields Light Ships equal to its
 * NC there; the Battle object is the same shape as the land one (`defender: -1`),
 * so the dice, the Casualties and the Aftermath rules are the printed ones.
 *   {where, npr?}
 */
EURules.add('defendNprSea', {
    hint: 'морской бой с обороной NPR в зоне (§13.4)',
    fields: { where: 'string', npr: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const zone = String(cmd.where || '').toUpperCase();
        if (!zone) return { ok: false, reason: 'не указана зона' };
        const mine = shipCount(mat, zone, null);
        if (!mine) return { ok: false, reason: 'в этой зоне нет ваших кораблей' };
        const open = (state.battles || []).find(b => b.open && b.where === zone);
        if (open) return { ok: false, reason: 'бой в этой зоне уже идёт' };
        const defences = nprSeaDefences(state, zone, ctx.seat);
        if (!defences.length) return { ok: false, reason: 'NPR не обороняет эту зону' };
        const pick = cmd.npr ? defences.find(d => d.npr === cmd.npr) : defences[0];
        if (!pick) return { ok: false, reason: 'этот NPR не обороняет зону' };
        // "If there are Ships Hostile to your NPR Enemy already located in the Sea
        // Zone …, no Battle is triggered."
        if (thirdPartyShipsVs(state, ctx.seat, zone, pick.npr)) {
            return { ok: false, reason: 'в зоне уже стоят враждебные ему корабли: бой не начинается' };
        }
        const battle = {
            id: 'battle-' + ((state.battleSeq || 0) + 1),
            where: zone,
            attacker: ctx.seat,
            defender: -1,
            npr: pick.npr,
            nprUnits: pick.nc,
            sea: true,
            nprHits: 0,
            nprLeader: pick.nc >= EURulesData.NPR.LEADER_MIN_UNITS ? nprLeader(state) : null,
            open: true,
            round: 1,
            dice: null,
            wounds: {},
            retreated: [],
        };
        state.battles = (state.battles || []).concat([battle]);
        state.battleSeq = (state.battleSeq || 0) + 1;
        state.pending = { kind: 'battle', seat: ctx.seat, where: zone };
        return { ok: true, log: { kind: 'nprBattle', data: { seat: ctx.seat, npr: pick.npr,
            where: zone, sea: true, ships: pick.nc, nc: pick.nc, ports: pick.ports } } };
    },
});

/**
 * §13.5 NPR Invasions, Phase 3 Step B: an NPR at War with a PR may invade an
 * adjacent Area that holds that PR's Town and no Units of a Realm it is at peace
 * with. Step 1 picks the Area by the printed priority, step 2 adds Unrest to two
 * Towns of the players at War with it, step 3 places Units equal to ½ of the
 * NPR's Strength, and step 5 makes them behave as Rebel Units from then on.
 *   {npr?}  — one NPR, or every NPR at War, in alphabetical order (§13.5)
 */
EURules.add('nprInvade', {
    hint: 'вторжение NPR: фаза 3, шаг B (§13.5)',
    fields: { npr: 'string?' },
    apply(state, cmd) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (state.turn.phase !== 'peace') {
            return { ok: false, reason: 'вторжение NPR — в фазе «Мир и повстанцы» (§13.5)' };
        }
        const atWar = new Set();
        for (const war of state.wars || []) {
            if (war.ended) continue;
            if (EUNpr.isNpr(state, war.defender)) atWar.add(war.defender);
            if (EUNpr.isNpr(state, war.attacker)) atWar.add(war.attacker);
        }
        const list = (cmd.npr ? [cmd.npr] : [...atWar].sort()).filter(id => atWar.has(id));
        if (!list.length) return { ok: false, reason: 'ни одна держава без игрока не воюет с вами' };
        const done = [];
        const refused = [];
        for (const id of list) {
            const invasion = nprInvasion(state, id, atWar);
            if (invasion.ok) done.push(invasion);
            else refused.push({ npr: id, why: invasion.reason });
        }
        if (!done.length) return { ok: false, reason: refused[0] ? refused[0].why : 'вторжения не было' };
        return { ok: true, log: { kind: 'nprInvasion', data: { invasions: done, refused } } };
    },
});

/**
 * One NPR's invasion (§13.5), steps 1-5. Returns what it did, or the printed
 * criterion that failed — an Invasion that cannot happen says why.
 * @returns {{ok:boolean, reason?:string, npr?:string, area?:string, units?:number,
 *   unrest?:Array<{town:string, area:string}>, why?:string}}
 */
function nprInvasion(state, id, atWar) {
    const realm = EUNpr.realmById(id);
    if (!realm) return { ok: false, reason: 'нет такой державы без игрока: ' + id };
    const own = EUNpr.areaNames(state, id);
    if (!own.length) return { ok: false, reason: 'у державы нет провинций на карте' };
    // Criterion 2: it must hold 1+ Areas where no Provinces are Hostile to it —
    // that is, where no Realm at War with the NPR Occupies or Summons its land.
    const hostile = area => EUSiege.provinces(state).some(p => p.seat >= 0
        && p.area === area && p.occupiedBy && warBetween(state, p.occupiedBy.realm, id));
    if (own.every(hostile)) return { ok: false, reason: 'во всех его областях стоят вражеские войска' };
    // Criterion 3: an eligible target Area — adjacent to the NPR's land, holding
    // a Town of a Realm at War with it, and with no Units of a Realm at peace.
    const targets = [];
    const land = new Set(own.flatMap(a => [a].concat(state.adjacency[a] || [])));
    for (const area of land) {
        if (!(state.adjacency && state.adjacency[area])) continue;
        const near = [area].concat(state.adjacency[area] || []);
        for (const target of near) {
            if (targets.includes(target)) continue;
            const towns = EUSiege.provinces(state)
                .filter(p => p.seat >= 0 && p.area === target && !p.occupiedBy);
            // Step 1 speaks of "an Area containing a Town of a Realm at War": a Town is
            // a printed token on a mat, so an NPR's Province is not one of them — it
            // has no Town token to invade and to put Unrest on.
            const enemyTowns = towns.filter(p => warBetween(state, p.owner, id));
            if (!enemyTowns.length) continue;
            // Units of a Realm at peace with the NPR forbid the Invasion. Seats that
            // are not even at War with the NPR are not read here: only a War makes
            // an Area hostile, and a neutral Realm does not block its neighbour.
            const peaceful = Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
                .some(m => m && warBetween(state, m.id, id) === null
                    && (m.armies || []).some(a => a.where === target
                        && (a.units || []).some(u => EURulesData.ARMY.LAND.includes(u.type) && u.count > 0)));
            if (peaceful) continue;
            targets.push(target);
        }
    }
    if (!targets.length) return { ok: false, reason: 'рядом нет области, которую можно вторгнуть' };
    // Step 1, by the printed priority: its own Capital Area, then the Area with
    // most of its Core Provinces, then an Area adjacent by land, then any.
    const mine = EUNpr.provinces(state, id);
    const count = area => mine.filter(p => String(p.area).toUpperCase() === String(area).toUpperCase()).length;
    const capital = EUGeography.capitalArea(realm, state);
    const isCapital = targets.includes(capital);
    const chosen = (isCapital ? capital : null)
        || targets.slice().sort((a, b) => (count(b) - count(a)) || a.localeCompare(b))[0];
    const why = isCapital ? 'вторжение идёт в столичную область'
        : 'вторжение идёт в область с наибольшим числом его провинций';
    // Step 2: Unrest on 2 Towns of the players at War with it, alphabetically.
    const towns = EUSiege.provinces(state)
        .filter(p => p.seat >= 0 && p.area === chosen && warBetween(state, p.owner, id) && !p.occupiedBy)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const unrest = [];
    for (const town of towns) {
        const owner = matOf(state, town.owner);
        if (!owner) continue;
        const got = addUnrest(state, owner, town.name, 1);
        if (got.ok) unrest.push({ town: got.name, area: got.area });
        if (unrest.length >= EURulesData.NPR.INVASION_UNREST) break;
    }
    // Step 3: Units equal to ½ of the NPR Strength, ignoring Areas with Hostile
    // Units; step 5: they behave as Rebel Units from now on — so they stand on
    // the mat of the Realm whose land they came into, where a Siege reads them.
    // "½ of the NPR Strength, ignoring Areas with Hostile Units": the printed
    // Base Tax is the Strength of a Realm (§13), and the tables of the boards give fewer
    // Provinces than the aid prints — so a Realm standing unharassed fights with
    // what the aid says it is worth, not with what the tables happened to list.
    const held = mine.filter(p => !hostile(p.area)).reduce((n, p) => n + p.tax, 0);
    const strength = held === mine.reduce((n, p) => n + p.tax, 0)
        ? EUNpr.strength(state, id) : held;
    const units = Math.floor(strength * EURulesData.NPR.INVASION_HALF);
    if (!units) return { ok: false, reason: 'сила державы слишком мала для вторжения' };
    const invaded = EUSiege.provinces(state)
        .find(p => p.seat >= 0 && p.area === chosen && warBetween(state, p.owner, id));
    const holder = invaded ? matOf(state, invaded.owner)
        : Object.values(/** @type {Record<string, any>} */ (state.mats || {})).find(Boolean);
    if (holder) applyRebelUnits(holder, chosen, units);
    return { ok: true, npr: id, area: chosen, units, unrest, why };
}

// ---------------------------------------------------------------------------
//  V17 — the Holy Roman Emperor and Imperial Authority (§18.1), and the one
//  Papal fact an Event prints today: a Cardinal (§19.1). Both are counters on a
//  Realm's mat, so an Event's "[Imperial Authority]" line lands on the Emperor.
// ---------------------------------------------------------------------------

/** The Realm that is Holy Roman Emperor now, or null (§18.1, one holder). */
function emperorMat(state) {
    return Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
        .find(m => m && m.emperor) || null;
}

/**
 * The cap of Imperial Authority: "1 + the current number of Elector Areas"
 * (§18.1). §18.3: an Elector Area stops counting when a «Not HRE» token sits in
 * it, so the cap follows the tokens on the board.
 * @param {any} [state] the board; without it the printed five are assumed
 * @returns {number}
 */
function authorityCap(state) {
    const areas = EURulesData.HRE.ELECTOR_AREAS;
    const live = state
        ? areas.filter(a => !areaLeftHre(state, a)).length
        : areas.length;
    return Math.min(EURulesData.HRE.MAX, EURulesData.HRE.CAP_BASE + live);
}

/**
 * Move Imperial Authority by `amount`, with the printed floor and cap: reducing it
 * at 0 and raising it at the cap changes nothing (§18.1).
 * @returns {{before:number, after:number, clamped:boolean}|null}
 */
function moveAuthority(state, amount) {
    const emperor = emperorMat(state);
    if (!emperor) return null;
    const before = Number(emperor.imperialAuthority) || 0;
    const after = Math.max(EURulesData.HRE.MIN, Math.min(authorityCap(state), before + amount));
    emperor.imperialAuthority = after;
    return { before, after, clamped: after !== before + amount };
}

/**
 * Imperial Authority — a Matter of the table, like Unrest: an Event prints
 * "Increase/Reduce [Imperial Authority] by 1", and the rule moves the Emperor's
 * counter, not a player's Action.
 *   { amount: ±n }
 */
EURules.add('imperialAuthority', {
    hint: 'имперская власть: поднять или уронить на 1',
    fields: { amount: 'int' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (!emperorMat(state)) return { ok: false, reason: 'императора за столом нет' };
        if (!cmd.amount) return { ok: false, reason: 'на сколько менять власть: ±1' };
        const moved = moveAuthority(state, cmd.amount);
        return { ok: true, log: { kind: 'authority', data: { ...moved, cap: authorityCap(state) } } };
    },
});

/**
 * §18.1 "The Emperor can increase their Imperial Authority by 1 step as an
 * Action (by spending Administrative Power equal to 1 plus their current
 * Imperial Authority level)". The Emperor's own Turn, like any other Action.
 */
EURules.add('raiseAuthority', {
    hint: 'император: поднять имперскую власть действием (§18.1)',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        if (!mat.emperor) return { ok: false, reason: 'имперская власть есть только у императора' };
        const before = Number(mat.imperialAuthority) || 0;
        if (before >= authorityCap(state)) {
            return { ok: false, reason: 'имперская власть уже на пределе +' + authorityCap(state) };
        }
        const cost = EURulesData.HRE.RAISE_COST_BASE + before;
        if ((mat.monarch.adm || 0) < cost) return { ok: false, reason: `нужно ${cost} административной власти` };
        mat.monarch.adm -= cost;
        const moved = moveAuthority(state, EURulesData.HRE.RAISE_STEP);
        mat.hasTakenTurn = true;
        if (state.turn.final && mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) mat.hasPassed = true;
        const next = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'authority', data: { seat: ctx.seat, cost,
            before: moved.before, after: moved.after, next: next.data.seat === undefined ? null : next.data.seat } } };
    },
});

// ---------------------------------------------------------------------------
//  V25 — §21: PR Elimination (rules/20-21-two-players-elimination.md).
//  The game has no elimination by default; this is the rule for a player who
//  leaves before the end, and it runs at the end of a Round, after that PR's
//  Wars are resolved.
// ---------------------------------------------------------------------------

/**
 * §21, first (and printed) solution: the Towns and Vassals of the leaving Realm
 * stay on the boards as one NPR. Its Unrest is cleared, every other piece and
 * token of the Realm leaves the game, and all Alliances with it end. The new NPR
 * "cannot be Allied or Vassalized", so it is put on the list the table's rules
 * already ask about (`state.retired`) and the Alliance rule refuses it there.
 * @param {any} state
 * @param {any} mat the mat of the Realm that leaves
 * @returns {{realm:string, towns:string[], vassals:string[], unrest:number,
 *   alliances:string[], cardinals:number, endedWars:string[], round:string}}
 */
function retireRealm(state, mat) {
    const realm = mat.id;
    const towns = (mat.towns || []).map(t => t.name);
    const vassals = (mat.vassals || []).map(v => v.name);
    let unrest = 0;
    for (const town of mat.towns || []) {
        if (town.unrest) unrest += 1;
        // \"Remove any Unrest from those Towns/Vassals\": the board keeps the Town.
        town.unrest = false;
        town.unrestTokens = 0;
    }
    for (const vassal of mat.vassals || []) vassal.unrest = false;
    // \"Terminate all Alliances with that PR\" — both sides lose the token.
    const alliances = (mat.alliances || []).slice();
    for (const ally of alliances) {
        const other = matOf(state, ally);
        if (other) other.alliances = (other.alliances || []).filter(a => a !== realm);
    }
    mat.alliances = [];
    state.retired = (state.retired || []).concat([{
        realm,
        name: mat.name || realm,
        towns, vassals,
        // \"as if all of these belonged to an NPR\": the Realm is on the map, not
        // at the table, which is exactly what EUNpr.isNpr reads (`state.retired`).
        allied: EURulesData.TWO_PLAYERS.ELIMINATED.ALLIABLE,
        vassalized: false,
        round: state.turn.age + '.' + state.turn.round,
    }]);
    // \"remove all other pieces and tokens of that PR from the game\" — the mats,
    // the hand, the seat's Realm, the Cardinals of the track (Roma stays).
    const curia = curiaOf(state);
    const cardinals = curia.track.filter(x => x === realm).length;
    curia.track = curia.track.map(x => (x === realm ? null : x));
    if (curia.roma === realm) curia.roma = null;
    if (state.excommunicated === realm) state.excommunicated = null;
    if (curia.crusade && curia.crusade.by === realm) curia.crusade = null;
    const seat = state.seats.find(x => x.realm === realm);
    if (seat) {
        seat.realm = null;
        seat.retired = realm;
    }
    for (const key of Object.keys(state.hands || {})) {
        if (Number(key) === Number(seat && seat.seat)) state.hands[key] = [];
    }
    // Its Wars end with it: the journal keeps what was fought, the table drops
    // the War, which is what \"after resolving all of that PR's Wars\" leaves.
    const endedWars = [];
    state.wars = (state.wars || []).filter(w => {
        if (w.attacker !== realm && w.defender !== realm) return true;
        const other = w.attacker === realm ? w.defender : w.attacker;
        endedWars.push(other);
        const otherMat = matOf(state, other);
        if (otherMat) otherMat.atWar = (otherMat.atWar || []).filter(x => x !== realm);
        return false;
    });
    delete state.mats[seat ? seat.seat : realm];
    state.eliminated = (state.eliminated || []).concat([{ realm, round: state.turn.age + '.' + state.turn.round }]);
    return { realm, towns, vassals, unrest, alliances, cardinals, endedWars,
        round: state.turn.age + '.' + state.turn.round };
}

/**
 * §21: a Realm leaves the table. Allowed only at the end of a Round — the
 * Cleanup Phase — and only after that Realm's Wars are resolved, which the
 * printed rule asks of the table before it starts.
 *   { realm: id }
 */
EURules.add('retire', {
    hint: 'держава выходит из партии: города уходят без игрока, остальное — со стола (§21)',
    fields: { realm: 'string?' },
    roles: ['host'],
    apply(state, cmd, ctx) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (state.turn.phase !== 'cleanup') {
            return { ok: false, reason: 'выбывание — в конце раунда, в фазе «Уборка» (§21)' };
        }
        const target = cmd.realm ? matOf(state, cmd.realm)
            : (ctx.seat >= 0 && state.mats[ctx.seat] ? state.mats[ctx.seat] : null);
        if (!target) return { ok: false, reason: 'нет такой державы за столом: ' + (cmd.realm || '') };
        const report = retireRealm(state, target);
        return { ok: true, log: { kind: 'retire', data: report } };
    },
});

/**
 * §21: \"Whenever one of that PR's Events are revealed, simply remove it from the
 * Event display.\" A Realm-Event of a Realm no longer at the table is discarded
 * and the next card is drawn, so the row never shows a dead Realm's Event.
 * Called by the Draw Phase; returns the cards dropped.
 * @returns {string[]}
 */
EURules.dropRetiredEvents = null;

/**
 * §21: \"In those Rounds where none of that PR's Events show up, auto-resolve any
 * symbols on the additional Unpicked Event.\" The extra card of the row — the one
 * nobody takes — has its bottom edge resolved for the seats still at the table.
 * @returns {any}
 */
EURules.resolveUnpicked = null;

// ---------------------------------------------------------------------------
//  V24 — The Papal Curia (rules/19 §19.1-19.3): the track of Cardinal slots, the
//  Papal Controller, the Uncontested Controller's Prestige, and the two Papal
//  Actions of Ages I and II. The track is `state.curia.track` — one entry per
//  slot, left to right, exactly as the Status Mat prints it.
// ---------------------------------------------------------------------------

/**
 * The Scenario a host has named (`data/scenarios.json`), or null — for an empty
 * `state.opts.scenario`, one this build's data does not list, or one whose own
 * entry carries no override. Every restriction fed by this record is opt-in: a
 * table with no Scenario named plays exactly as it always has.
 * @returns {{id: string, realms: string[]|null, offLimitsAreas: string[],
 *   edition?: string, firstPlayer?: string, eventDecks?: Array<{age:number,first:string[],second:string[]}>,
 *   tradeDeck: {dagger: boolean, star: boolean}|null, startAge?: number|null,
 *   startYear?: number|null, eventDisplay?: number|null,
 *   missions: {picks: number|null, substitutions: Array<{realm:string,remove:string,add:string}>,
 *     printed?: Record<string, string[]>}}|null}
 */
function scenarioOf(state) {
    const data = /** @type {any} */ (typeof EU_DATA !== 'undefined' ? EU_DATA : null);
    const list = data && data.scenarios ? data.scenarios.scenarios : null;
    const want = state && state.opts && state.opts.scenario ? String(state.opts.scenario) : '';
    if (!list || !want) return null;
    return list.find(s2 => s2.id === want) || null;
}
EURules.scenarioOf = scenarioOf;

/**
 * The Scenario as THIS lobby has configured it: its own printed record, with the
 * choices the host made in the lobby applied on top. Only what the page itself
 * offers can be chosen — a variant the page does not print is not invented here.
 *
 * Choices live in `state.opts` (public: every seat sees the table it is buying
 * into), and they are three, each printed by a Scenario page:
 *   `variant`  — "### Variant with Muscovy" (S2-01): one PR replaced by another;
 *   `dnprs`    — "### Dynamic NPRs (æ)": which DNPRs start on the board, and the
 *                page's own colours, since an Event symbol matches a colour;
 *   `roster`   — who plays whom: each printed PR is a person or a Bot.
 * @returns {any|null} a shallow copy, so a caller may read `realms` freely
 */
function tableScenario(state) {
    const base = scenarioOf(state);
    if (!base) return null;
    const opts = (state && state.opts) || {};
    const sc = { ...base };
    // The printed variant is a CHOICE: with it off, the page's own record stands and
    // its Event swaps must not touch the deck. `variant: null` is what the Event
    // deck reads to know there is nothing to swap.
    if (!(opts.variant === true && base.variant)) sc.variant = null;
    if (base.variant && opts.variant === true && base.variant.replaces) {
        // The page names both sides in words; the Realm ids are the ones the
        // Scenario already seats, so nothing new is introduced by the swap.
        const out = realmIdByTitle(base.variant.replaces);
        const into = realmIdByTitle(base.variant.with);
        if (out && into) {
            sc.realms = (base.realms || []).map(id => (id === out ? into : id));
            // The replacement keeps the printed seat: turn order is by list index.
            sc.replaced = { out, in: into, card: base.variant.card || null };
        }
    }
    const picked = Array.isArray(opts.dnprs) ? opts.dnprs : null;
    if (picked) {
        // A colour is the page's ("Denmark (pink)"); an entry without one keeps the
        // colour the Scenario printed for that Realm, when it printed one.
        const printed = new Map(((base.dynamicNprs) || []).map(r => [r.realm, r.colour]));
        sc.dynamicNprs = picked
            .map(one => (typeof one === 'string' ? { realm: one } : one))
            .filter(one => one && one.realm)
            .map(one => ({ realm: one.realm, colour: one.colour || printed.get(one.realm) || null }));
    }
    return sc;
}
EURules.tableScenario = tableScenario;

/** A Realm id from its printed title ("Muscovy", "Austria"), or null. */
function realmIdByTitle(title) {
    const list = (typeof EU_DATA !== 'undefined' ? EU_DATA.realms.realms : []) || [];
    const key = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    return (list.find(r => String(r.name).replace(/\*/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '') === key)
        || list.find(r => String(r.id).replace(/[^a-z0-9]+/g, '') === key) || {}).id || null;
}

/**
 * Is this Area off-limits for the Scenario in play (§2 "Boards and Areas in
 * play" of a Scenario book — S2-01 shades out Russia and North Asia)? Matched
 * without case, because a mat and a board do not always agree on it.
 */
EURules.isOffLimits = function isOffLimits(state, area) {
    const sc = scenarioOf(state);
    if (!sc || !sc.offLimitsAreas || !sc.offLimitsAreas.length) return false;
    const here = String(area || '').toLowerCase();
    return sc.offLimitsAreas.some(a => String(a).toLowerCase() === here);
};

/** The Curia of this table, made once; the opening position is the Scenario's. */
function curiaOf(state) {
    if (!state.curia) state.curia = { track: [], roma: null, actions: 0, round: '', crusade: null };
    if (!Array.isArray(state.curia.track)) state.curia.track = [];
    return state.curia;
}

/**
 * The printed opening Curia of a Scenario (`data/curia.json`): the Roma slot and
 * the numbered slots left to right. A Scenario this build cannot name is empty,
 * and the panel says so instead of inventing cubes.
 * @returns {{track: Array<string>, roma: string|null, id: string}|null}
 */
EURules.openingCuria = function openingCuria(state) {
    const data = /** @type {any} */ (typeof EU_DATA !== 'undefined' ? EU_DATA : {});
    const book = data.curia ? data.curia : { scenarios: [] };
    const list = book.scenarios || [];
    if (!list.length) return null;
    const want = state.opts && state.opts.scenario ? String(state.opts.scenario) : '';
    const hit = list.find(s => s.id === want) || null;
    if (!hit) return null;
    const track = [];
    for (const card of hit.cards.slice().sort((a, b) => a.slot - b.slot)) track.push(card.realm || null);
    return { id: hit.id, roma: hit.roma || null, track };
};

/** §19.2: the Realms whose State Religion is Catholic (Counter-Reformed counts). */
function catholicRealms(state) {
    const catholic = EURulesData.CURIA.CATHOLIC;
    return Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
        .filter(m => m && catholic.includes(String(m.religion || '').toLowerCase()));
}

/**
 * §19.1 \"Cardinals\": the number of regular slots in play is always 1 more than the
 * number of Catholic PRs; the Roma slot comes in addition.
 */
EURules.curiaSlots = function curiaSlots(state) {
    const cfg = EURulesData.CURIA;
    const count = catholicRealms(state).length;
    return Math.max(1, Math.min(cfg.SLOTS, count + cfg.SLOTS_OVER_CATHOLICS));
};

/**
 * §19.1-19.2: who controls the Curia. Most Cardinals wins; on a tie, the leftmost
 * Cardinal among the tied Realms wins, and the Prestige bonus is then withheld.
 * @returns {{realm: string|null, uncontested: boolean, most: number,
 *   leftmost: string|null, tied: string[]}}
 */
EURules.curiaController = function curiaController(state) {
    const curia = curiaOf(state);
    const seats = new Map();
    curia.track.forEach((owner, at) => {
        if (!owner) return;
        if (!seats.has(owner)) seats.set(owner, { count: 0, leftmost: at });
        seats.get(owner).count += 1;
    });
    const roma = curia.roma;
    const rows = [...seats.entries()].map(([realm, info]) => ({ realm, ...info }));
    if (roma) {
        // The Roma Cardinal is the leftmost slot of the track, so it decides ties.
        const row = rows.find(r => r.realm === roma);
        if (row) row.leftmost = -1;
        else rows.push({ realm: roma, count: 0, leftmost: -1 });
    }
    if (!rows.length) return { realm: null, uncontested: false, most: 0, leftmost: null, tied: [] };
    const most = Math.max(...rows.map(r => r.count));
    const tied = rows.filter(r => r.count === most)
        .sort((a, b) => a.leftmost - b.leftmost || String(a.realm).localeCompare(String(b.realm)));
    const winner = tied[0];
    return {
        realm: winner.realm,
        // \"at least 2 Cardinals, and most Cardinals with no tie\"
        uncontested: most >= EURulesData.CURIA.UNCONTESTED_MIN && tied.length === 1,
        most,
        leftmost: winner.realm,
        tied: tied.map(t => t.realm),
    };
};

/**
 * §19.1: a new Cardinal goes into slot 1, every Cardinal already on the track is
 * slid one place right, and the one in the rightmost slot of the track goes home
 * to its owner. The Roma slot is not part of the slide.
 * @returns {{realm: string, slot: number, slid: number, returned: string|null}}
 */
function gainCardinal(state, realm) {
    const curia = curiaOf(state);
    const slots = EURules.curiaSlots(state);
    curia.track = curia.track.slice(0, slots);
    while (curia.track.length < slots) curia.track.push(null);
    const returned = curia.track[slots - 1] || null;
    curia.track.pop();
    curia.track.unshift(realm);
    return { realm, slot: 1, slid: slots - 1, returned };
}

/**
 * §19.1 at the start: the printed opening Curia of the Scenario in play goes on
 * the track, Realms absent from the table are dropped from it (their cube has
 * no owner here). Returns what was laid out, or null for a Scenario that prints
 * no Curia.
 */
function seatOpeningCuria(state) {
    const opening = EURules.openingCuria(state);
    if (!opening) return null;
    const absent = [];
    opening.track = opening.track.map(realm => {
        if (realm && !matOf(state, realm)) { absent.push(realm); return null; }
        return realm;
    });
    const curia = seatCuria(state, opening);
    curia.actions = 0;
    curia.round = state.turn.age + '.' + state.turn.round;
    return { id: opening.id, track: curia.track.slice(), roma: curia.roma, absent };
}

/** Put the printed opening Curia on the table (§19.1, the Scenario's setup). */
function seatCuria(state, opening) {
    const curia = curiaOf(state);
    curia.track = opening.track.slice();
    curia.roma = opening.roma;
    return curia;
}

/**
 * A Cardinal (§19.1): a cube on the Papal Curia track. Gaining one slides the
 * track and may return the rightmost Cardinal to its owner; losing one (an
 * Excommunication, a dying Cardinal) takes the card's own choice of cube.
 *   { realm?: id, count?: ±n, slot?: number, roma?: bool }
 */
EURules.add('cardinal', {
    hint: 'кардинал: кубик на трек курии (§19.1)',
    fields: { realm: 'string?', count: 'int?', slot: 'int?' },
    // The host places a Cardinal for any Realm (a scenario's opening Curia, an
    // Event card); a bot's own Papal Curia chart places its own (p. 12 node 2).
    roles: ['host', 'player'],
    apply(state, cmd) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const target = cmd.realm ? matOf(state, cmd.realm) : null;
        if (!target) return { ok: false, reason: 'нет такой державы: ' + (cmd.realm || '') };
        const count = cmd.count === undefined ? 1 : cmd.count | 0;
        if (!count) return { ok: false, reason: 'сколько кардиналов: ±1' };
        const catholic = EURulesData.CURIA.CATHOLIC.includes(String(target.religion || '').toLowerCase());
        if (count > 0 && !catholic) {
            // §19: "Only PRs whose State Religion is Catholic may have Cardinals".
            return { ok: false, reason: 'кардиналы бывают только у католических держав' };
        }
        const curia = curiaOf(state);
        const before = curia.track.filter(x => x === target.id).length + (curia.roma === target.id ? 1 : 0);
        const log = [];
        if (count > 0) {
            for (let i = 0; i < count; i++) log.push(gainCardinal(state, target.id));
        } else {
            // Taking a Cardinal off: the card names the slot; without one, the
            // rightmost cube of that Realm goes home (as \"Cardinal Dies\" prints).
            let left = -count;
            const named = cmd.slot === undefined ? null : Math.max(1, cmd.slot | 0) - 1;
            while (left > 0) {
                let at = -1;
                if (named !== null && curia.track[named] === target.id) at = named;
                for (let i = curia.track.length - 1; i >= 0 && at < 0; i--) {
                    if (curia.track[i] === target.id) at = i;
                }
                if (at < 0) break;
                curia.track[at] = null;
                left -= 1;
            }
        }
        target.cardinals = curia.track.filter(x => x === target.id).length
            + (curia.roma === target.id ? 1 : 0);
        const control = EURules.curiaController(state);
        return { ok: true, log: { kind: 'cardinal', data: {
            realm: target.id, before, after: target.cardinals,
            track: curia.track.slice(), roma: curia.roma,
            controller: control.realm, uncontested: control.uncontested,
            returned: log.map(x => x.returned).filter(Boolean) } } };
    },
});

/**
 * Put the Scenario's printed opening Curia on the table (§19.1, §19 of the
 * Scenario book). The setup prints the cubes, so this is a reading of the page,
 * never a shuffle: a Scenario this build does not print is refused in the open.
 *   {}
 */
EURules.add('seatCuria', {
    hint: 'разложить печатную стартовую курию сценария (§19.1)',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const opening = EURules.openingCuria(state);
        if (!opening) {
            return { ok: false, reason: 'стартовая курия этого сценария не напечатана: назовите сценарий' };
        }
        // The start already lays the printed Curia out (§19.1); a second laying
        // would move cubes that have been played since.
        if (curiaOf(state).track.some(Boolean)) {
            return { ok: false, reason: 'курия уже разложена' };
        }
        const laid = seatOpeningCuria(state);
        const control = EURules.curiaController(state);
        return { ok: true, log: { kind: 'papal', data: {
            scenario: laid.id, track: laid.track, roma: laid.roma, absent: laid.absent,
            controller: control.realm, uncontested: control.uncontested } } };
    },
});

/**
 * §19.3 Papal Actions, 1 per Round in Ages I and II, at 2 Diplomatic Power each.
 *   { action: 'excommunicate'|'crusade', realm?: id, area?: string }
 */
EURules.add('papalAction', {
    hint: 'папское действие: отлучение или крестовый поход (§19.3)',
    fields: { action: 'string', realm: 'string?', area: 'string?',
        // For a Crusade, `realm` is the free Declare War target with Provinces there.
        war: 'bool?' },
    roles: ['host', 'player'],
    apply(state, cmd, ctx) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const cfg = EURulesData.CURIA;
        if (!cfg.AGES.includes(state.turn.age)) {
            return { ok: false, reason: 'папские действия — только в эпохах I и II' };
        }
        const curia = curiaOf(state);
        const control = EURules.curiaController(state);
        if (!control.realm) return { ok: false, reason: 'курия пуста: папских действий нет' };
        // The Controller is the Active Player in a player's game, and the host
        // sends it in a hot-seat one: the seat of the Controller is the check.
        const controllerSeat = matsAtTable(state).find(x => x.mat.id === control.realm);
        if (!controllerSeat) return { ok: false, reason: 'державы-контролёра нет за столом' };
        if (ctx.seat >= 0 && ctx.seat !== controllerSeat.seat) {
            return { ok: false, reason: 'папское действие делает контролёр курии' };
        }
        const mark = state.turn.age + '.' + state.turn.round;
        if (curia.round === mark && curia.actions >= cfg.ACTIONS_PER_ROUND) {
            return { ok: false, reason: 'в этом раунде папские действия уже сделаны' };
        }
        const mat = controllerSeat.mat;
        const power = cmd.action === 'excommunicate' ? cfg.EXCOMMUNICATE_POWER
            : cmd.action === 'crusade' ? cfg.CRUSADE_POWER : 0;
        if (!power) return { ok: false, reason: 'такого папского действия в §19.3 нет' };
        if ((mat.monarch.dip || 0) < power) return { ok: false, reason: 'нужно ' + power + ' дипломатии' };

        if (cmd.action === 'excommunicate') {
            const target = cmd.realm ? matOf(state, cmd.realm) : null;
            if (!target) return { ok: false, reason: 'нет такой державы: ' + (cmd.realm || '') };
            if (!cfg.CATHOLIC.includes(String(target.religion || '').toLowerCase())) {
                return { ok: false, reason: 'отлучить можно только католическую державу' };
            }
            if (target.id === mat.id) return { ok: false, reason: 'себя не отлучают' };
            mat.monarch.dip -= power;
            state.excommunicated = target.id;
            // The Ruler's Realm: -1 Prestige, -1 Cardinal (never the Roma one), and
            // 4 Influence out of Catholic Areas.
            target.prestige = Math.max(0, (target.prestige || 0) - cfg.EXCOMMUNICATE_PRESTIGE);
            let takenCardinal = false;
            if (curia.roma !== target.id) {
                const at = curia.track.lastIndexOf(target.id);
                if (at >= 0) { curia.track[at] = null; takenCardinal = true; }
            }
            target.cardinals = curia.track.filter(x => x === target.id).length
                + (curia.roma === target.id ? 1 : 0);
            // Influence is taken out of Areas of the Catholic faith only.
            const faiths = EURules.faiths(state);
            const catholicAreas = new Set(Object.keys(faiths).filter(a => faiths[a] === 'catholic'
                || faiths[a] === 'counter-reformed').map(a => a.toUpperCase()));
            const gone = removeInfluence(state, target, cfg.EXCOMMUNICATE_INFLUENCE, catholicAreas);
            curia.round = mark;
            curia.actions += 1;
            return { ok: true, log: { kind: 'papal', data: {
                action: 'excommunicate', controller: mat.id, target: target.id, power,
                prestige: target.prestige, cardinal: takenCardinal,
                influence: gone.removed, roma: curia.roma } } };
        }
        // Call Crusade: an Area with at least 2 Provinces owned by Muslim Realms.
        // The Muslim Realms include the NPRs, which are on the map and not at the
        // table: the printed religion of the Realm is what counts, not the seat.
        const area = areaNameOf(cmd.area);
        if (!area) return { ok: false, reason: 'такой области на карте нет' };
        const muslim = (EU_DATA.realms.realms || [])
            .filter(r => r && String(r.religion1444 || '').toLowerCase() === 'muslim')
            .map(r => r.id);
        let count = 0;
        for (const nprId of muslim) {
            count += EUNpr.allProvinces(state, nprId)
                .filter(p => String(p.area || '').toUpperCase() === area).length;
        }
        if (count < cfg.CRUSADE_MUSLIM_PROVINCES) {
            return { ok: false, reason: 'в области меньше ' + cfg.CRUSADE_MUSLIM_PROVINCES + ' провинций мусульманских держав' };
        }
        mat.monarch.dip -= power;
        curia.crusade = { area, by: mat.id, round: mark, committed: [] };
        curia.round = mark;
        curia.actions += 1;
        // §19.3: "You may immediately take a free Declare War Action targeting any
        // Muslim Realm(s) with Provinces in the target Area" — 1 Prestige and 2
        // Mercenary Infantry for free, and the Controller is tagged Committed.
        let war = null;
        if (cmd.realm) {
            const foe = EU_DATA.realms.realms.find(r => r.id === cmd.realm) || null;
            if (!foe || String(foe.religion1444 || '').toLowerCase() !== 'muslim') {
                return { ok: false, reason: 'крестовый поход объявляют мусульманской державе' };
            }
            const inArea = typeof EUNpr !== 'undefined' && EUNpr
                ? EUNpr.allProvinces(state, foe.id).filter(p => String(p.area || '').toUpperCase() === area)
                : [];
            if (!inArea.length) {
                return { ok: false, reason: 'у этой державы нет провинций в области похода' };
            }
            if (warBetween(state, mat.id, foe.id)) {
                return { ok: false, reason: 'война с этой державой уже идёт' };
            }
            war = { id: 'war-' + ((state.warSeq || 0) + 1), attacker: mat.id, defender: foe.id,
                npr: !matOf(state, foe.id), since: { age: state.turn.age, round: state.turn.round },
                casus: true, crusade: area };
            state.warSeq = (state.warSeq || 0) + 1;
            state.wars = (state.wars || []).concat([war]);
            mat.prestige = (mat.prestige || 0) + cfg.CRUSADE_PRESTIGE;
            for (let i = 0; i < cfg.CRUSADE_MERCENARIES; i++) {
                addUnits(mat, area, 'infantry', 1, true);
            }
            curia.crusade.committed = [mat.id];
        }
        return { ok: true, log: { kind: 'papal', data: {
            action: 'crusade', controller: mat.id, area, power, muslimProvinces: count,
            war: war ? war.defender : null, mercenaries: war ? cfg.CRUSADE_MERCENARIES : 0,
            committed: curia.crusade.committed.slice() } } };
    },
});

/**
 * §4.4 Step E — the Prestige of the Round, as the printed list gives it: the
 * Uncontested Papal Controller, the Emperor at full Imperial Authority, the
 * \"Absolute Monarchy\" Idea with positive Stability, and an active Crusade.
 * The host sends it once per Round; every line is its own printed rule.
 *   {}
 */
EURules.add('scorePrestige', {
    hint: 'престиж фазы 4, шаг E: курия, император, Absolute Monarchy, крестовый поход',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (state.turn.phase !== 'income') {
            return { ok: false, reason: 'шаг E — в фазе «Доход и содержание»' };
        }
        const cfg = EURulesData.CURIA;
        const mark = state.turn.age + '.' + state.turn.round;
        if (state.prestigeScoredRound === mark) return { ok: false, reason: 'престиж этого раунда уже посчитан' };
        const rows = [];
        // 1. Uncontested Papal Controller: Catholic PRs - 1, max 3.
        const catholics = catholicRealms(state).length;
        const control = EURules.curiaController(state);
        if (control.realm && control.uncontested) {
            const amount = Math.min(cfg.UNCONTESTED_PRESTIGE_MAX, Math.max(0, catholics - 1));
            const mat = matOf(state, control.realm);
            if (mat && amount) {
                mat.prestige = (mat.prestige || 0) + amount;
                rows.push({ reason: 'курия без спора', realm: mat.id, prestige: amount });
            }
        }
        // 2. The Emperor at Imperial Authority 6 scores 1.
        for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
            if (!mat) continue;
            if (mat.emperor && Number(mat.imperialAuthority) >= EURulesData.HRE.MAX) {
                mat.prestige = (mat.prestige || 0) + 1;
                rows.push({ reason: 'империя на пределе', realm: mat.id, prestige: 1 });
            }
            // 3. \"Absolute Monarchy\" with positive Stability scores 1.
            const ideas = (mat.ideas || []).map(id => (ideaFace(id) || {}).title || '');
            if ((mat.stability || 0) > 0 && ideas.some(t => /absolute monarchy/i.test(t))) {
                mat.prestige = (mat.prestige || 0) + 1;
                rows.push({ reason: 'Absolute Monarchy', realm: mat.id, prestige: 1 });
            }
        }
        // 4. Crusade scoring, then the token comes off the board.
        const curia = curiaOf(state);
        if (curia.crusade) {
            // §19.3: "no Provinces Owned by Muslim Realms left there" — the map's
            // Muslim Realms, NPRs included, are the ones that own the Provinces.
            const area = curia.crusade.area;
            let muslimLeft = 0;
            for (const realm of (EU_DATA.realms.realms || [])) {
                if (!realm || String(realm.religion1444 || '').toLowerCase() !== 'muslim') continue;
                if (typeof EUNpr === 'undefined' || !EUNpr) continue;
                muslimLeft += EUNpr.allProvinces(state, realm.id)
                    .filter(p => String(p.area || '').toUpperCase() === area).length;
            }
            const committed = curia.crusade.committed || [];
            if (!committed.length) {
                const mat = matOf(state, curia.crusade.by);
                if (mat) {
                    mat.prestige = Math.max(0, (mat.prestige || 0) - cfg.CRUSADE_FAIL);
                    rows.push({ reason: 'крестовый поход без участников', realm: mat.id, prestige: -cfg.CRUSADE_FAIL });
                }
            } else {
                for (const realm of committed) {
                    const mat = matOf(state, realm);
                    if (!mat) continue;
                    // "any Units in the Crusade's target Area" is the Unit's `where`,
                    // the same place the Battle rules read an Army from.
                    const holds = (mat.units || []).some(u => String(u.where || '').toUpperCase() === area)
                        || (mat.armies || []).some(a => String(a.where || '').toUpperCase() === area);
                    const amount = muslimLeft === 0 && holds ? cfg.CRUSADE_SCORE : -cfg.CRUSADE_FAIL;
                    mat.prestige = Math.max(0, (mat.prestige || 0) + amount);
                    rows.push({ reason: amount > 0 ? 'крестовый поход удался' : 'крестовый поход провалился',
                        realm: mat.id, prestige: amount });
                }
            }
            curia.crusade = null;
        }
        // §4.4 E: \"remove the Crusade/Excommunicated token … in Step E\".
        if (state.excommunicated) {
            rows.push({ reason: 'отлучение снято', realm: state.excommunicated, prestige: 0 });
            state.excommunicated = null;
        }
        // 5. §17.4: any Active Power Struggle is scored here and discarded.
        const struggles = scorePowerStruggles(state);
        for (const row of struggles.rows) {
            rows.push({ reason: 'борьба за власть: ' + row.why, realm: row.realm,
                prestige: row.prestige, area: row.area });
        }
        state.prestigeScoredRound = mark;
        return { ok: true, log: { kind: 'prestige', data: { round: mark, rows,
            controller: control.realm, uncontested: control.uncontested, catholics,
            struggles: struggles.cards } } };
    },
});



// ---------------------------------------------------------------------------
//  V16 — Unrest, Rebel Dice and Rebels (§14, and steps G-I of §4.3).
//  Unrest sits on a Town or a Vassal of one Province; a Rebel Die is rolled per
//  AREA, not per Province; a Rebel Unit sieges one Small Province or half of a
//  Large one. The printed numbers are EURulesData.REBELS, and which Province can
//  take Unrest at all is EURebels — one answer, read by the rule and the panel.
// ---------------------------------------------------------------------------

/**
 * One Province of a Realm that can take Unrest, by printed name. A Province
 * Occupied by someone else or already held by Rebels cannot (§14.1: Unrest that
 * is covered by a Rebel Town or an Occupant's Town does not count).
 * @returns {{town:any, row:any}|null}
 */
function unrestSeat(mat, name) {
    for (const list of ['towns', 'vassals']) {
        const town = (mat[list] || []).find(t => String(t.name).toLowerCase() === String(name || '').toLowerCase());
        if (!town) continue;
        return { town, row: EURebels.row(town) };
    }
    return null;
}

/**
 * Put Unrest on one Town/Vassal of a Realm: the printed token, face up (§14.1).
 * @returns {{ok:boolean, name?:string, area?:string|null, reason?:string}}
 */
function addUnrest(state, mat, name, count) {
    const seat = unrestSeat(mat, name);
    if (!seat) return { ok: false, reason: 'у державы нет провинции «' + name + '»' };
    if (seat.row.rebel) return { ok: false, reason: 'провинция уже под повстанцами' };
    if (seat.row.occupied) return { ok: false, reason: 'провинция занята: беспокойство в ней не считается' };
    if (seat.town.unrest) return { ok: false, reason: 'в провинции уже есть беспокойство' };
    seat.town.unrest = true;
    void count;
    return { ok: true, name: seat.town.name, area: seat.town.area || null };
}

/** Take Unrest off one Town/Vassal of a Realm (§14.2 "Remove 1 Unrest"). */
function removeUnrest(mat, name) {
    const seat = unrestSeat(mat, name);
    if (!seat || !seat.town.unrest) return null;
    seat.town.unrest = false;
    return { name: seat.town.name, area: seat.town.area || null };
}

/**
 * The Rebel Die of one roll: one face of the printed result table (§14.2).
 * The table prints six results; the corpus does not print which face is which,
 * so the shape lives in EURulesData.REBELS.DIE_FACES and is declared as an
 * engine decision, exactly like the Battle Die.
 * @returns {string} one of REBELS.DIE_FACES
 */
function rollRebelDie(state) {
    const faces = EURulesData.REBELS.DIE_FACES;
    return faces[EUState.pick(state, faces.length)];
}

/**
 * Pay one Rebel Die result (§14.2), with the printed substitution: when Power or
 * Manpower cannot be paid, it is 2 Ducats instead, and a Realm that cannot pay
 * that either takes a Loan (or goes Bankrupt at 5+ Interest tokens).
 * @returns {{result:string, paid:string, amount:number, note?:string}}
 */
function payRebelResult(state, mat, result) {
    const R = EURulesData.REBELS;
    const payDucats = (amount) => {
        let left = amount;
        if (mat.ducats >= left) { mat.ducats = round1(mat.ducats - left); return { paid: 'ducats', amount: left }; }
        const have = Math.max(0, mat.ducats);
        left = round1(left - have);
        mat.ducats = 0;
        // §7.4 and §14.2: a Loan is 5 Ducats and one Interest token; at the printed
        // limit of Interest tokens the Realm goes Bankrupt instead.
        while (left > 0) {
            if ((mat.interest || []).length >= EURulesData.ECONOMY.LOAN_LIMIT) {
                bankrupt(state, mat);
                return { paid: 'bankrupt', amount: left };
            }
            mat.interest.push({ from: state.turn.round, reason: 'rebel' });
            mat.ducats = round1(mat.ducats + EURulesData.ECONOMY.LOAN_DUCATS);
            const take = Math.min(left, mat.ducats);
            mat.ducats = round1(mat.ducats - take);
            left = round1(left - take);
        }
        return { paid: 'loan', amount: amount };
    };
    if (result === 'power') {
        const pool = ['adm', 'dip', 'mil'].filter(f => (mat.monarch || {})[f] > 0)
            .sort((a, b) => (mat.monarch[b] - mat.monarch[a]) || a.localeCompare(b))[0];
        if (pool) { mat.monarch[pool] -= R.POWER; return { result, paid: pool, amount: R.POWER }; }
        const sub = payDucats(R.SUBSTITUTE_DUCATS);
        return { result, paid: sub.paid, amount: sub.amount, note: 'власти нет — заплачено дукатами' };
    }
    if (result === 'manpower') {
        const available = EUBudget.reserve(mat).available;
        if (available > 0) {
            mat.manpowerAvailable = available - R.MANPOWER;
            mat.manpowerExhausted = (mat.manpowerExhausted || 0) + R.MANPOWER;
            return { result, paid: 'manpower', amount: R.MANPOWER };
        }
        const sub = payDucats(R.SUBSTITUTE_DUCATS);
        return { result, paid: sub.paid, amount: sub.amount, note: 'людских резервов нет — заплачено дукатами' };
    }
    if (result === 'ducats') {
        const sub = payDucats(R.DUCATS);
        return { result, paid: sub.paid, amount: sub.amount };
    }
    return { result, paid: 'nothing', amount: 0 };
}

/**
 * Roll the Rebel Dice of one Area of one Realm (§14.2, "Roll Rebel Dice Area by
 * Area"): one die per Town/Vassal with Unrest there, resolved in the printed
 * order of the table. This is the heart of the slice: an ordinary Event can now
 * end in a lost Unit, a lost Power or a Rebel Town standing on a Province.
 * @returns {{ok:boolean, reason?:string, area?:string, seats?:string[], rolls?:Array<any>,
 *            removed?:string[], taken?:string[], rebel?:number}}
 */
function rollRebelArea(state, mat, area) {
    const rows = EURebels.provinces(mat).filter(p => p.counted && p.area
        && String(p.area).toUpperCase() === String(area || '').toUpperCase());
    if (!rows.length) return { ok: false, reason: 'в этой области нет беспокойства' };
    const rebel = EURebels.rebelUnits(mat, area);
    let units = (mat.armies || []).find(a => String(a.where).toUpperCase() === String(area).toUpperCase());
    let landLeft = units ? (units.units || [])
        .filter(u => EURulesData.ARMY.LAND.includes(u.type))
        .reduce((n, u) => n + (u.count || 0), 0) : 0;
    const rolls = [];
    const removed = [];
    const taken = [];
    for (const row of rows) {
        const result = rollRebelDie(state);
        rolls.push({ province: row.name, result });
        if (result === 'rebellion') {
            // §14.2 "Rebellion": Units first — one Casualty for each result.
            if (landLeft > 0) {
                landLeft -= 1;
                removeUnit(units, 1);
                rolls[rolls.length - 1].lost = 'unit';
                removed.push(row.name);
            } else {
                // No Units: Rebels Siege the Province (a Core Province gets a Rebel
                // Town on top, a non-Core one or an Occupied one is Liberated).
                const outcome = rebelTake(state, mat, row.name, 1);
                rolls[rolls.length - 1].lost = outcome.what;
                if (outcome.what === 'rebel-town') taken.push(row.name);
            }
            continue;
        }
        if (result === 'unrest') {
            const gone = removeUnrest(mat, row.name);
            if (gone) rolls[rolls.length - 1].removed = gone.name;
            else {
                const other = EURebels.provinces(mat).filter(p => p.counted && p.name !== row.name)[0];
                const back = other ? removeUnrest(mat, other.name) : null;
                rolls[rolls.length - 1].removed = back ? back.name : null;
            }
            continue;
        }
        rolls[rolls.length - 1].pay = payRebelResult(state, mat, result);
    }
    return { ok: true, area: rows[0].area, seats: rows.map(r => r.name), rolls,
        removed: removed.length ? removed : undefined, taken: taken.length ? taken : undefined,
        rebel: rebel };
}

/**
 * Put Rebel Units into an Area of a Realm (§14.3) — the one writer of that list.
 * @returns {{area:string, before:number, after:number, refused?:string}}
 */
function applyRebelUnits(mat, area, amount) {
    const name = areaNameOf(area);
    if (!name) return { area: String(area || ''), before: 0, after: 0, refused: 'на карте нет области «' + area + '»' };
    mat.rebelUnits = mat.rebelUnits || [];
    const slot = mat.rebelUnits.find(u => String(u.where).toUpperCase() === name.toUpperCase());
    const before = slot ? slot.count : 0;
    const after = Math.max(0, before + amount);
    if (slot) slot.count = after;
    else if (after > 0) mat.rebelUnits.push({ where: name, count: after });
    mat.rebelUnits = mat.rebelUnits.filter(u => (u.count || 0) > 0);
    return { area: name, before, after };
}

/**
 * A step of §14: Unrest lands on the Towns of the named Area, Rebel Units stand
 * in that Area. An Area the map does not print, or a Realm with no Town there,
 * is a refusal with its reason — the card says it, nothing is written.
 * @returns {{field:string, who:string, amount:number, before:number, after:number,
 *   printed:string, clamped:boolean, area?:string, refused?:string,
 *   returned?:string[]}}
 */
/**
 * The Area a step's ORDER names without spelling (§16.3 "the chosen Realm", "an
 * Area adjacent to your Realm"): answered from the board, never guessed. The
 * answer is the first candidate in map order, so a replay reads the same one.
 * @returns {{area:string, why:string}|null}
 */
function answerPlace(state, mat, step) {
    const place = step.place || {};
    const land = EURules.landOf(state, mat)
        .map(p => String(p.area || '').toUpperCase()).filter(Boolean);
    const nearOf = area => new Set((((state.adjacency || {})[area] || []).map(a => String(a).toUpperCase())));
    // "on ›Hungarian Core Provinces" — the land the named Realm holds, read from
    // its mat when it sits here, else from the boards.
    if (place.kind === 'realm' || place.kind === 'chosen') {
        // "on ›Hungarian Core Provinces": the card prints the ADJECTIVE, and the earlier
        // resolution step (in `answerPlace`) only ran when the name did not resolve.
        // The reader already resolved it to `of`, so nothing is left to guess here.
        // A Realm with no mat (§13) is read from the boards, exactly as a seat is:
        // `landOf` takes a mat, so an NPR's land comes from `EUNpr.provinces`.
        if (place.of && !matOf(state, place.of) && typeof EUNpr !== 'undefined'
            && EUNpr.realmById(String(place.of))) {
            const nprLand = EUNpr.provinces(state, place.of)
                .map(p => String(p.area || '').toUpperCase()).filter(Boolean);
            // "‹Hungarian› Core Provinces" is the land the Realm's own name prints —
            // ROYAL HUNGARY and HUNGARIAN PLAIN — not the Areas it happens to hold
            // through a Vassal (SERBIA & ALBANIA is Serbia's, not Hungarian).
            const word = String(place.word || place.of).toLowerCase()
                .replace(/(?:i?an|ese|ish|ic|n)$/, '');
            // The name may stand at the start or the end of the Area's own name:
            // "HUNGARIAN PLAIN" and "ROYAL HUNGARY" are both the Hungarian land.
            const own = [...new Set(nprLand)].filter(a => EUGeography.area(a)
                && (!place.core || a.toLowerCase().split(/[^a-z]+/).some(w => w.startsWith(word))));
            const names = (place.core && own.length ? own : [...new Set(nprLand)].filter(a => EUGeography.area(a))).sort();
            if (names.length) {
                return place.all
                    ? { areas: names, area: names[0], why: 'все области державы ' + place.of }
                    : { area: names[0], why: 'земли державы ' + place.of };
            }
        }
        // A ›Adjective the Realm table cannot resolve is still a word the map may
        // print: the Area named after it is the answer (`word` carries it).
        if (!place.of && place.word) {
            const stem = String(place.word).toLowerCase().replace(/(?:i?an|ese|ish|ic|n)$/, '');
            const areas = Object.keys(EURules.faiths(state)).filter(a =>
                a.toLowerCase().split(/[^a-z]+/).includes(stem));
            if (areas.length) return { area: areas.sort()[0], why: 'область на карте носит имя «' + place.word + '»' };
            return null;
        }
        // "any ›Hungarian Areas" — the ADJECTIVE of a Realm's name ("Hungary" is
        // printed as "Hungarian" in front of the noun). The Realm is the one whose
        // name starts with that word; a word that names no Realm stays as printed,
        // and the answer then comes from the Areas the map itself calls so.
        let of = place.of;
        if (!matOf(state, of) && !EUNpr.realmById(String(of))) {
            const stem = String(of).replace(/(?:ian|ese|ish|ic|an|n)$/i, '');
            const hit = EUNpr.realms().find(r => {
                const name = String(r.id).toLowerCase();
                return stem && stem.length > 2
                    && (name.startsWith(stem.toLowerCase()) || stem.toLowerCase().startsWith(name));
            });
            if (hit) of = hit.id;
        }
        place.of = of;
        // "all [Towns] … on ›Hungarian Core Provinces": the Realm's land is many
        // Areas, and the token goes in each one (`answerAreas` below).
        if (place.all) {
            const other0 = matOf(state, of);
            const land0 = other0
                ? EURules.landOf(state, other0).map(p => String(p.area || '').toUpperCase())
                : (EUNpr.realmById(String(of)) ? EUNpr.provinces(state, of).map(p => String(p.area || '').toUpperCase()) : []);
            const names0 = [...new Set(land0)].filter(a => EUGeography.area(a)).sort();
            if (names0.length) return { areas: names0, area: names0[0], why: 'все области державы ' + of };
        }
        const other = matOf(state, of);
        const theirs = other
            ? EURules.landOf(state, other).map(p => String(p.area || '').toUpperCase())
            : (EUNpr.realmById(String(of)) ? EUNpr.provinces(state, of).map(p => String(p.area || '').toUpperCase()) : []);
        const hit = theirs.filter(a => EUGeography.area(a)).sort();
        if (hit.length) return { area: hit[0], why: 'земли державы ' + of };
        // No Realm of that name: the Area the map names after the word itself
        // ("HUNGARIAN PLAIN" for "Hungarian", "ENGLAND" for "English").
        const word = String(of).toLowerCase().replace(/(?:ian|ese|ish|ic|an|n)$/, '');
        if (word.length < 3) return null;
        const areas = Object.keys(EURules.faiths(state)).filter(a => a.toLowerCase().split(/[^a-z]+/).includes(word));
        if (!areas.length) return null;
        return { area: areas.sort()[0], why: 'область на карте носит это имя: ' + areas[0] };
    }
    // "in one of BOHEMIA, AUSTRIA, or ROYAL HUNGARY" — the choice is the card's, and
    // the table's default is the first Area of the list the map prints. A caller
    // that names one (`eventPick.chooseArea`) gets its own.
    if (place.kind === 'oneOf') {
        const named = state.eventPicked && state.eventPicked.chooseArea;
        if (named && (!place.list || place.list.some(n => String(n).toUpperCase() === String(named).toUpperCase()))) {
            return { area: String(named).toUpperCase(), why: 'область выбрана по карте' };
        }
        if (place.of) return { area: place.of, why: 'первая из областей, названных картой' };
        return null;
    }
    if (place.kind === 'nearOwn') {
        const near = new Set();
        for (const area of land) for (const next of nearOf(area)) near.add(next);
        for (const area of land) near.delete(area);
        const names = [...near].filter(a => EUGeography.area(a)).sort();
        if (!names.length) return null;
        return { area: names[0], why: 'область рядом с владениями' };
    }
    // "one Area adjacent by land to either CRIMEA or SARATOV" — a neighbour of the
    // named Area, and one the acting Realm can reach.
    if (place.kind === 'near') {
        const around = [...nearOf(String(place.of).toUpperCase())].filter(a => EUGeography.area(a)).sort();
        if (!around.length) return null;
        return { area: around[0], why: 'сосед области ' + place.of };
    }
    if (place.kind === 'capital') {
        const cap = capitalOf(mat);
        return cap && EUGeography.area(cap) ? { area: cap, why: 'столичная область' } : null;
    }
    if (place.kind === 'above') {
        const area = state.eventPicked && (state.eventPicked.chooseArea || state.eventPicked.aboveArea);
        if (area) return { area: String(area).toUpperCase(), why: 'область, выбранная выше по карте' };
        return null;
    }
    return null;
}

/** What a place answer's absence means, in the card's own words. */
function placeRefusal(place) {
    if (!place) return 'место токена не названо';
    if (place.kind === 'chosen') return 'выбранная держава не названа картой или у неё нет областей';
    if (place.kind === 'realm') {
        return 'у державы «' + (place.word || place.of || '') + '» нет областей на карте';
    }
    if (place.kind === 'near' || place.kind === 'nearOwn') return 'рядом с владениями нет области на карте';
    if (place.kind === 'above') return 'карта ссылается на область выше, но ни одна не выбрана';
    return 'место токена не читается';
}

/**
 * The Towns of the Realms that have NO mat, inside one Area (§13: an NPR owns its
 * Provinces the same way a seat owns its Towns). Read from `EUNpr.provinces`, the
 * same table the Siege rules read.
 * @returns {Array<{realm:string, town:string}>}
 */
function nprTownsIn(state, area) {
    if (typeof EUNpr === 'undefined') return [];
    const key = String(area || '').toUpperCase();
    if (!key) return [];
    const seated = new Set(Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
        .filter(Boolean).map(m => m.id));
    const out = [];
    for (const realm of EUNpr.realms()) {
        if (seated.has(realm.id)) continue;
        for (const province of EUNpr.provinces(state, realm.id)) {
            if (String(province.area || '').toUpperCase() === key) {
                out.push({ realm: realm.id, town: province.name });
            }
        }
    }
    return out;
}

/**
 * Unrest on a Town of a Realm with no mat (§14.1). The token is the same token a
 * seat's Town carries; it lives in `state.nprUnrest` because there is no mat.
 * @returns {boolean} whether anything changed
 */
/**
 * One Event step aimed at a Realm that has no mat (§13): Unrest lands on its Towns,
 * a Rebel Unit on the board of its Area. A field with no NPR track is refused in
 * the open — never silently lost.
 * @returns {{field:string, who:string, amount:number, before:any, after:any,
 *   printed:string, clamped:boolean, areas?:string[], rows?:Array<any>, refused?:string}}
 */
function applyNprStep(state, step) {
    const realmId = String(step.who);
    // The Areas the step is about: the place it carries (answered from the boards),
    // or the Area it names outright.
    const answer = step.place ? answerPlace(state, null, step) : null;
    const areas = step.area ? [String(step.area).toUpperCase()]
        : (answer && answer.areas ? answer.areas
            : (answer && answer.area ? [String(answer.area).toUpperCase()] : []));
    if (!areas.length) {
        return { field: step.field, who: realmId, amount: step.amount, before: null, after: null,
            printed: step.printed, clamped: false,
            refused: step.place ? placeRefusal(step.place) : 'карта не назвала область' };
    }
    if (step.field === 'unrest') {
        // "all [Towns]" is every Town of the Realm in those Areas; "2 [Towns]" is two.
        const rows = [];
        let left = (step.allTowns || step.everyOwner) ? Infinity : Math.abs(step.amount);
        for (const area of areas) {
            for (const town of nprTownsIn(state, area)) {
                if (town.realm !== realmId) continue;
                if (left <= 0) break;
                const moved = applyNprUnrest(state, realmId, town.town, step.amount > 0);
                if (moved) { rows.push({ area, town: town.town, after: step.amount > 0 ? 1 : 0, npr: true }); left -= 1; }
            }
        }
        return { field: 'unrest', who: realmId, amount: step.amount, areas, rows, before: null,
            after: rows.length, printed: step.printed, clamped: left > 0 && left !== Infinity,
            refused: rows.length ? undefined : 'у державы «' + realmId + '» нет городов в этой области' };
    }
    if (step.field === 'rebelUnits') {
        // §14.1: Rebel Units stand in the Area, not on a mat — the board carries them
        // for the whole table, whoever owns the land.
        state.rebels = state.rebels || {};
        const rows = [];
        let left = Math.abs(step.amount);
        for (const area of areas) {
            if (left <= 0) break;
            state.rebels[area] = (state.rebels[area] || 0) + left;
            rows.push({ area, count: left });
            left = 0;
        }
        return { field: 'rebelUnits', who: realmId, amount: step.amount, areas, rows,
            before: null, after: rows.reduce((n, r) => n + r.count, 0), printed: step.printed,
            clamped: false };
    }
    return { field: step.field, who: realmId, amount: step.amount, before: null, after: null,
        printed: step.printed, clamped: false,
        refused: 'у державы «' + realmId + '» нет планшета: [' + (step.resource || step.field) + '] ставить некуда' };
}

function applyNprUnrest(state, realmId, town, on) {
    state.nprUnrest = state.nprUnrest || {};
    const list = state.nprUnrest[realmId] = state.nprUnrest[realmId] || [];
    const at = list.findIndex(t => String(t).toLowerCase() === String(town).toLowerCase());
    if (on && at < 0) { list.push(town); return true; }
    if (!on && at >= 0) { list.splice(at, 1); return true; }
    return false;
}

function applyRebelStep(state, mat, step) {
    // "Add [Unrest] to all [Towns] … in NAPLES": the token goes on the Towns of
    // every Realm standing there, one per Realm, and each is written on its own mat.
    if (step.everyOwner) {
        const area = areaNameOf(step.area);
        if (!area) {
            return { field: step.field, who: mat.id, amount: 0, before: 0, after: 0,
                printed: step.printed, clamped: false, refused: 'на карте нет области «' + step.area + '»' };
        }
        const rows = [];
        for (const { mat: owner } of matsAtTable(state)) {
            const got = applyRebelStep(state, owner, Object.assign({}, step, { everyOwner: false }));
            if (!got.refused) rows.push({ realm: owner.id, ...got });
        }
        // §13: an NPR owns Towns too. "add [Unrest] to all [Towns] in BOHEMIA" names
        // the Towns of the Area, and Bohemia has no mat — its Unrest is written to
        // `state.nprUnrest` so a card that says it did something did it.
        for (const npr of nprTownsIn(state, area)) {
            const moved = applyNprUnrest(state, npr.realm, npr.town, step.amount > 0);
            if (moved) rows.push({ realm: npr.realm, area, town: npr.town,
                after: step.amount > 0 ? 1 : 0, npr: true });
        }
        return { field: step.field, who: mat.id, area, amount: step.amount, before: null,
            after: rows.length, printed: step.printed, clamped: false,
            rows, refused: rows.length ? undefined
                : 'в области «' + area + '» ни у кого нет городов под беспокойство' };
    }
    const area = areaNameOf(step.area);
    if (!area) {
        return { field: step.field, who: mat.id, amount: 0, before: 0, after: 0,
            printed: step.printed, clamped: false, refused: 'на карте нет области «' + step.area + '»' };
    }
    if (step.field === 'rebelUnits') {
        const moved = applyRebelUnits(mat, area, step.amount);
        return { field: 'rebelUnits', who: mat.id, area, amount: step.amount,
            before: moved.before, after: moved.after, printed: step.printed,
            clamped: false, refused: moved.refused };
    }
    // §14.1: the token goes on a Town/Vassal of this Realm in that Area; a Province
    // that cannot take it (Occupied, already rebel, already in Unrest) is skipped,
    // and the count that really landed is returned.
    const rows = EURebels.provinces(mat).filter(p => p.area
        && String(p.area).toUpperCase() === area.toUpperCase() && !p.unrest && !p.rebel && !p.occupied);
    const before = EURebels.provinces(mat).filter(p => p.area
        && String(p.area).toUpperCase() === area.toUpperCase() && p.counted).length;
    let added = 0;
    if (step.amount > 0) {
        for (const row of rows.slice(0, step.amount)) {
            const got = addUnrest(state, mat, row.name, 1);
            if (got.ok) added += 1;
        }
    } else {
        for (const row of EURebels.provinces(mat).filter(p => p.counted
            && String(p.area).toUpperCase() === area.toUpperCase()).slice(0, -step.amount)) {
            if (removeUnrest(mat, row.name)) added -= 1;
        }
    }
    if (!added) {
        return { field: 'unrest', who: mat.id, area, amount: step.amount, before, after: before,
            printed: step.printed, clamped: false,
            refused: 'в области «' + area + '» некуда ставить беспокойство' };
    }
    return { field: 'unrest', who: mat.id, area, amount: step.amount, before, after: before + added,
        printed: step.printed, clamped: added !== step.amount };
}

/** One Area of one Realm rolled, for a panel that offers the button. */
EURules.rollRebelArea = function (state, mat, area) {
    return rollRebelArea(state, mat, area);
};

/** Take one Unit off an Army of the board (§14.2 "Rebellion"). */
function removeUnit(army, count) {
    if (!army) return 0;
    let left = count;
    for (const unit of army.units || []) {
        if (!EURulesData.ARMY.LAND.includes(unit.type)) continue;
        const take = Math.min(left, unit.count || 0);
        unit.count -= take;
        left -= take;
        if (left <= 0) break;
    }
    army.units = (army.units || []).filter(u => (u.count || 0) > 0);
    return count - left;
}

/**
 * §14.3 "Rebel Units Sieging" / §14.2 "Rebellion": the Rebels take one Province.
 * A Core Province of its Owner gets a Rebel Town on top of the Owner's Town; the
 * Province is Liberated when it is Occupied or is not that Owner's Core Province.
 * Liberation (§14.3 a-c) — the Owner returns the token to its mat and places a CB
 * token on the new Owner's Capital; a Territory becomes a DNPR token.
 * @returns {{what:'rebel-town'|'liberated'|'nothing', province:string, area?:string|null}}
 */
function rebelTake(state, mat, name, units) {
    const seat = unrestSeat(mat, name);
    if (!seat) return { what: 'nothing', province: name };
    const town = seat.town;
    // §14.1: NPR Provinces can never have Unrest, and a Realm's own Town not
    // Occupied and shielded by this Realm is its Core Province — "Core tokens and
    // DNPR tokens supersede flags" (§02), and the corpus prints no Core tokens on
    // the setup cards, so the Owner's own Town is taken as Core here, one rule,
    // stated once.
    if (town.occupiedBy) {
        // §14.3 a: an Enemy Occupant's Town goes back to their mat.
        const other = matOf(state, town.occupiedBy.realm);
        if (other) other.occupied = (other.occupied || []).filter(o => String(o.name).toLowerCase() !== String(name).toLowerCase());
        town.occupiedBy = null;
        town.unrest = false;
        return { what: 'liberated', province: name, area: town.area || null };
    }
    town.rebel = { size: town.size || 'small', since: state.turn.round, units: Math.max(1, units | 0) };
    if (!Array.isArray(mat.rebels)) mat.rebels = [];
    if (!mat.rebels.some(r => String(r.name).toLowerCase() === String(name).toLowerCase())) {
        mat.rebels.push({ name: town.name, area: town.area || null, size: town.size || 'small' });
    }
    return { what: 'rebel-town', province: town.name, area: town.area || null };
}

/** Going Bankrupt (§7.4, §14.2): the printed penalties, once. */
/**
 * 07 Bankruptcy, in the printed order: pays as many Ducats as it can (so none are
 * left), loses 3 Stability and 5 Prestige, discards 3 Interest tokens, disbands its
 * Mercenaries, fires all Advisors, and loses half of its Monarch Power of each type
 * (rounded up, at most 3 of one type — 02 "Rounding up").
 */
function bankrupt(state, mat) {
    const E = EURulesData.ECONOMY;
    mat.ducats = 0;
    mat.stability = Math.max(EURulesData.STABILITY.MIN, (mat.stability || 0) + E.BANKRUPTCY_STABILITY);
    mat.prestige = Math.max(0, (mat.prestige || 0) + E.BANKRUPTCY_PRESTIGE);
    mat.interest = (mat.interest || []).slice(Math.min(E.BANKRUPTCY_DISCARD_INTEREST, (mat.interest || []).length));
    mat.units = (mat.units || []).filter(u => !u.mercenary);
    for (const army of mat.armies || []) army.units = (army.units || []).filter(u => !u.mercenary);
    mat.armies = (mat.armies || []).filter(army => army.units.length > 0);
    mat.advisors = [];
    for (const type of ['adm', 'dip', 'mil']) {
        const lose = Math.min(E.BANKRUPTCY_MONARCH_MAX, Math.ceil((mat.monarch[type] || 0) / 2));
        mat.monarch[type] = Math.max(0, (mat.monarch[type] || 0) - lose);
    }
    mat.bankrupt = (mat.bankrupt || 0) + 1;
    state.bankruptcies = (state.bankruptcies || 0) + 1;
}

/**
 * Unrest — a Matter of the table, not of a Turn: an Event (§16.3) and Phase 3
 * steps G/H both add it, and a Rebel Die may remove it.
 *   { realm: 'self'|id, province: name, count?: n }
 */
EURules.add('unrest', {
    hint: 'беспокойство: перевернуть жетон провинции лицом «беспокойство»',
    fields: { realm: 'string?', province: 'string?', count: 'int?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mine = gate.mat;
        const target = !cmd.realm || cmd.realm === 'self' || cmd.realm === mine.id
            ? mine : matOf(state, cmd.realm);
        if (!target) return { ok: false, reason: 'нет такой державы: ' + cmd.realm };
        if (target.id !== mine.id) {
            // Another Realm's Unrest is an Event's business, not a rival's: only the
            // card may write it, and the card goes through this same rule.
            return { ok: false, reason: 'беспокойство ставит событие, а не соперник' };
        }
        const rows = EURebels.provinces(mine).filter(p => !p.counted && !p.unrest && !p.rebel && !p.occupied);
        if (!cmd.province) {
            // Without a named Province the rule picks the first one that can take
            // it, so a caller can never leave the Realm half-served.
            if (!rows.length) return { ok: false, reason: 'все провинции уже под беспокойством' };
            cmd = Object.assign({}, cmd, { province: rows[0].name });
        }
        const count = Math.max(1, cmd.count | 0 || 1);
        const done = [];
        const left = rows.filter(p => String(p.name).toLowerCase() !== String(cmd.province).toLowerCase());
        const first = addUnrest(state, mine, cmd.province, count);
        if (!first.ok) return { ok: false, reason: first.reason };
        done.push(first);
        for (const row of left) {
            if (done.length >= count) break;
            const more = addUnrest(state, mine, row.name, 1);
            if (more.ok) done.push(more);
        }
        return { ok: true, log: { kind: 'unrest', data: { seat: ctx.seat, added: done } } };
    },
});

/**
 * Roll Rebel Dice — §14.2. One roll per Area of the Realm, in the printed order
 * of the map (a Realm whose Areas are rolled one by one stays readable on screen).
 *   { area?: name }  — one Area, or every Area with Unrest.
 * The Turn is NOT spent: §14.2 has Events and Phase 3 roll these dice, not a
 * player's Action, so the command is a Matter of the table like Unrest itself.
 */
EURules.add('rollRebels', {
    hint: 'бросить кубики повстанцев за области с беспокойством (§14.2)',
    fields: { area: 'string?', realm: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mine = gate.mat;
        const target = !cmd.realm || cmd.realm === mine.id ? mine : matOf(state, cmd.realm);
        if (!target) return { ok: false, reason: 'нет такой державы: ' + cmd.realm };
        if (target.id !== mine.id) return { ok: false, reason: 'кубики повстанцев бросает сама держава' };
        const areas = EURebels.unrestAreas(mine);
        if (!areas.length) return { ok: false, reason: 'беспокойства нет: кубики не за что бросать' };
        const wanted = cmd.area ? areas.filter(a => String(a.area).toUpperCase() === String(cmd.area).toUpperCase()) : areas;
        if (!wanted.length) return { ok: false, reason: 'в этой области нет беспокойства' };
        const done = [];
        const refused = [];
        for (const row of wanted) {
            const rolled = rollRebelArea(state, mine, row.area);
            if (rolled.ok) done.push(rolled);
            else refused.push({ area: row.area, why: rolled.reason });
        }
        if (!done.length) return { ok: false, reason: refused[0] ? refused[0].why : 'кубики не брошены' };
        return { ok: true, log: { kind: 'rebels', data: { seat: ctx.seat, areas: done, refused } } };
    },
});

// ---------------------------------------------------------------------------
//  V16 — Phase 3 «Peace & Rebels», steps G, H and I (§4.3), and the Rebel Units
//  of step C sieging (§14.3). One command, one step of the printed sequence, so
//  the table can walk the phase without a screen deciding the order.
// ---------------------------------------------------------------------------

/** Realms still at War, by realm id (§4.3 H1 reads `state.wars`). */
function realmsAtWar(state) {
    const out = new Set();
    for (const war of state.wars || []) {
        if (war.ended) continue;
        out.add(war.attacker);
        out.add(war.defender);
    }
    return out;
}

/**
 * Phase 3, steps G-I (§4.3), one printed step at a time:
 *   G. Religious Dissent — the corpus prints the Religion token on the map, and
 *      this table has no Religion tokens yet, so the step says so instead of
 *      guessing which Areas are in Dissent.
 *   H. Gain/Remove Unrest — 2 Towns for a Realm at War, 1 at −2 Stability, and
 *      1 removed at +2.
 *   I. Roll Rebel Dice — one die per Town/Vassal with Unrest, per Area.
 * The step is the host's: it moves the clock of the phase, not a player's Turn.
 *   { }
 */
EURules.add('peaceStep', {
    hint: 'шаг фазы «Мир и повстанцы» (G — религия, H — беспокойство, I — кубики)',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (state.turn.phase !== 'peace') {
            return { ok: false, reason: 'это шаг фазы «Мир и повстанцы», а сейчас «' + state.turn.phase + '»' };
        }
        const step = !state.turn.step ? 'G' : state.turn.step;
        const served = state.peace || (state.peace = { G: false, H: false, I: false });
        if (served[step]) {
            const next = { G: 'H', H: 'I', I: null }[step];
            if (!next) return { ok: false, reason: 'все шаги фазы уже сделаны' };
            state.turn.step = next;
            return { ok: true, log: { kind: 'peaceStep', data: { step: next, done: [] } } };
        }
        const done = [];
        const said = [];
        if (step === 'G') {
            // §15.3 Religious Dissent: Unrest in 1 own Town in each Area whose
            // printed faith is not the Realm's, and either 1 Influence less or
            // Unrest in 1 Vassal there. Areas whose faith the boards never printed
            // are counted, not guessed: they are the map this build has not read.
            let unprinted = 0;
            for (const [key, mat] of Object.entries(/** @type {Record<string, any>} */ (state.mats || {}))) {
                if (!mat) continue;
                const read = EURules.dissent(state, mat.id);
                unprinted += read.unprinted;
                if (!read.areas.length) continue;
                for (const area of read.areas) {
                    // "must add Unrest to 1 of their own Towns in each Area": the
                    // Town is in THAT Area, not the first free Town of the Realm.
                    const unrest = addUnrestSomewhereIn(state, mat, area.area, 1);
                    done.push({ seat: Number(key), realm: mat.id, area: area.area, faith: area.faith,
                        unrest: unrest.added });
                }
                // "…and either remove 1 Influence, or add Unrest to 1 of their
                // Vassals in 1 Area with Religious Dissent where they have Vassals":
                // one such Area, and one of the two prices. The step is the host's,
                // so the engine takes the Vassal first where there is one and falls
                // back to the Influence; the player's own choice of Area is not
                // printed and is not invented.
                const held = new Set(read.areas.map(a => String(a.area).toUpperCase()));
                const there = (mat.vassals || []).find(v => held.has(String(v.area || '').toUpperCase()));
                if (there) {
                    const vassal = addUnrestSomewhereIn(state, mat, there.area, 1);
                    const seat = done[done.length - 1];
                    if (seat) seat.vassal = vassal.added;
                } else if ((mat.influence || []).length) {
                    const influence = removeInfluence(state, mat, EURulesData.RELIGION.DISSENT_INFLUENCE);
                    const seat = done[done.length - 1];
                    if (seat) seat.influence = influence.removed;
                }
            }
            if (!done.length) said.push('религиозного разномыслия нет: в прочитанных областях вера совпадает с государственной');
            if (unprinted) said.push('областей с непереданной верой: ' + unprinted + ' — они не считаются разномыслием');
        }
        if (step === 'H') {
            const atWar = realmsAtWar(state);
            for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
                if (!mat) continue;
                let count = 0;
                if (atWar.has(mat.id)) count += EURulesData.REBELS.H_WAR_UNREST;
                if ((mat.stability || 0) <= EURulesData.REBELS.H_BAD_STABILITY) count += 1;
                if (count) {
                    const got = addUnrestSomewhere(state, mat, count);
                    done.push({ realm: mat.id, added: got.added, why: got.why });
                }
                if ((mat.stability || 0) >= EURulesData.REBELS.H_GOOD_STABILITY) {
                    const row = EURebels.provinces(mat).find(p => p.counted);
                    if (row) {
                        removeUnrest(mat, row.name);
                        done.push({ realm: mat.id, removed: row.name });
                    }
                }
            }
            if (!done.length) said.push('беспокойство добавлять некому: войн нет и стабильность в норме');
        }
        if (step === 'I') {
            for (const [key, mat] of Object.entries(/** @type {Record<string, any>} */ (state.mats || {}))) {
                if (!mat) continue;
                for (const area of EURebels.unrestAreas(mat)) {
                    const rolled = rollRebelArea(state, mat, area.area);
                    if (rolled.ok) done.push({ seat: Number(key), realm: mat.id, ...rolled });
                }
            }
            if (!done.length) said.push('кубики повстанцев бросать не за что: беспокойства нет');
        }
        served[step] = true;
        const next = { G: 'H', H: 'I', I: null }[step];
        if (next) state.turn.step = next;
        return { ok: true, log: { kind: 'peaceStep', data: { step, done, said, next } } };
    },
});

/**
 * The Milestone the Focus chart scores (p. 14 node 3): "Score Milestone matching
 * Focus type. Gain 2 [Bot Power] and score [Prestige] as normal." A Bot ignores
 * the printed requirement of the sheet — the page asks the *type*, not the board —
 * and the Prestige of the place on the ladder still follows every scorer.
 *   { id }
 */
EURules.add('botMilestone', {
    hint: 'бот закрывает веху по типу Focus, без проверки напечатанного требования (solo §p. 14)',
    fields: { id: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const mark = (state.milestones || []).find(m => m.id === cmd.id);
        if (!mark) return { ok: false, reason: 'такой вехи нет' };
        if (mark.scored.includes(ctx.seat)) return { ok: false, reason: 'веха уже закрыта этим ботом' };
        const place = mark.scored.length;
        const table = EURulesData.MISSIONS.MILESTONE_PRESTIGE;
        const prestige = place < table.length ? table[place] : 0;
        mark.scored = mark.scored.concat([ctx.seat]);
        addPrestige(mat, prestige);
        const reward = payMilestoneReward(mat, mark);
        return { ok: true, log: { kind: 'milestone', data: {
            seat: ctx.seat, title: mark.title, place: place + 1, prestige, reward, bot: true } } };
    },
});

/**
 * Rebel Units on the map (§14.3): the black Units that only Events and Religious
 * Dissent bring in. The host places them, because the printed instruction ("Add 3
 * Rebel Units in LEON") is on the card, not on a player's Turn — and this command
 * writes them through the same helper the Event step uses, so there is one door.
 *   { area: name, count?: n, realm?: id }
 */
EURules.add('placeRebels', {
    hint: 'поставить повстанцев в область (так велит напечатанная карта, §14.3)',
    fields: { area: 'string', count: 'int?', realm: 'string?' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const target = cmd.realm ? matOf(state, cmd.realm)
            : Object.values(/** @type {Record<string, any>} */ (state.mats || {})).find(Boolean);
        if (!target) return { ok: false, reason: 'нет такой державы: ' + (cmd.realm || '') };
        if (EURules.isOffLimits(state, cmd.area)) return { ok: false, reason: 'область вне игры по сценарию' };
        const count = Math.max(1, cmd.count | 0 || 1);
        const applied = applyRebelUnits(target, cmd.area, count);
        if (applied.refused) return { ok: false, reason: applied.refused };
        return { ok: true, log: { kind: 'rebels', data: { realm: target.id, placed: applied } } };
    },
});

/** Take Influence off a mat of a Realm, last token first; never below 0 (§11.1). */
function removeInfluence(state, mat, count, from) {
    // `count | 0` truncated anything past 2^31 and turned "all of it" into 0; the
    // printed rules ask for "all Influence" in more than one place.
    let left = Math.max(0, Math.floor(Number(count) || 0));
    const taken = [];
    // Only the Areas the caller names take the loss (the Areas of a faith being
    // abandoned); no list means any Area.
    const tokens = (mat.influence || []).filter(t => !from || from.has(String(t.area).toUpperCase()));
    const keep = (mat.influence || []).filter(t => from && !from.has(String(t.area).toUpperCase()));
    while (left > 0 && tokens.length) {
        const token = tokens.pop();
        const took = Math.min(left, token.value);
        token.value -= took;
        left -= took;
        taken.push(token.area);
        if (token.value > 0) tokens.push(token);
    }
    mat.influence = keep.concat(tokens.filter(t => t.value > 0));
    void state;
    return { removed: count - left, areas: taken };
}

/** Add Unrest to the first `count` Provinces of one Area of a Realm that can take it. */
function addUnrestSomewhereIn(state, mat, area, count) {
    const key = String(area || '').toUpperCase();
    const rows = EURebels.provinces(mat)
        .filter(p => String(p.area || '').toUpperCase() === key && !p.unrest && !p.rebel && !p.occupied);
    const added = [];
    for (const row of rows.slice(0, Math.max(0, count))) {
        const got = addUnrest(state, mat, row.name, 1);
        if (got.ok) added.push(got.name);
    }
    return { added };
}

/** Add Unrest to the first `count` Provinces of a Realm that can take it (§4.3 H). */
function addUnrestSomewhere(state, mat, count) {
    const rows = EURebels.provinces(mat).filter(p => !p.unrest && !p.rebel && !p.occupied);
    const added = [];
    for (const row of rows.slice(0, Math.max(0, count))) {
        const got = addUnrest(state, mat, row.name, 1);
        if (got.ok) added.push(got.name);
    }
    return { added, why: added.length < count ? 'свободных провинций меньше, чем требует шаг' : '' };
}

/**
 * §4.3 step C: Rebel Units siege the Provinces with Unrest they can take.
 * One command for the whole map — the Rebels are nobody's Turn, and their order
 * is printed (most Rebel Units first, ties alphabetically).
 *   { }
 */
EURules.add('rebelSiege', {
    hint: 'повстанцы осаждают провинции с беспокойством (§4.3 C, §14.3)',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (state.turn.phase !== 'peace') {
            return { ok: false, reason: 'повстанцы осаждают в фазе «Мир и повстанцы»' };
        }
        const areas = [];
        for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
            if (!mat) continue;
            for (const area of EURebels.unrestAreas(mat)) areas.push({ mat, area });
        }
        areas.sort((a, b) => (b.area.rebelUnits - a.area.rebelUnits) || a.area.area.localeCompare(b.area.area));
        const taken = [];
        for (const { mat, area } of areas) {
            if (!area.rebelUnits) continue;
            const rows = EURebels.provinces(mat).filter(p => p.counted && p.area === area.area);
            for (const name of EURebels.siegeTargets(rows, area.rebelUnits)) {
                const outcome = rebelTake(state, mat, name, 1);
                taken.push({ realm: mat.id, province: name, what: outcome.what });
            }
        }
        if (!taken.length) return { ok: false, reason: 'повстанцам нечего осаждать: в областях с беспокойством их нет' };
        return { ok: true, log: { kind: 'rebelSiege', data: { taken } } };
    },
});

// ---------------------------------------------------------------------------
//  V4 — the Army: recruiting and disbanding. Moving and fighting are V5.
//  Prices are EUBudget.unitPrice, the Reserve is EUBudget.reserve, and the
//  numbers of the rule are EURulesData.ARMY. This section only moves units.
// ---------------------------------------------------------------------------

/** The Army mat of this Realm in an Area, created when the Area has none. */
function armyAt(mat, where) {
    const found = (mat.armies || []).find(a => a.where === where);
    if (found) return found;
    return null;
}

/** Put `count` units of `type` into the army of `where`, creating it if needed. */
function addUnits(mat, where, type, count, mercenary) {
    let army = armyAt(mat, where);
    if (!army) {
        army = { id: 'army-' + ((mat.armies || []).length + 1), where, units: [] };
        mat.armies.push(army);
    }
    const slot = army.units.find(u => u.type === type && !!u.mercenary === !!mercenary);
    if (slot) slot.count += count;
    else army.units.push({ type, count, mercenary: !!mercenary });
    // The mat keeps the same list the budget reads, so a second screen cannot
    // disagree with the treasury about how many units are on the table.
    const flat = mat.units.find(u => u.type === type && !!u.mercenary === !!mercenary);
    if (flat) flat.count += count;
    else mat.units.push({ type, count, mercenary: !!mercenary, where });
}

/**
 * Recruit Units — rules/05-basic-actions.md: ONE Action, 1 Military Power, then
 * as many units as you like and can pay for, placed in any of your Areas. The
 * command takes a list of lines, so a single Turn recruits a whole army.
 *   lines: [{ where, type, count, mercenary }]
 */
EURules.add('recruit', {
    hint: 'набрать войска: 1 военная власть и цена отрядов (стоит хода)',
    fields: { lines: 'array' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const lines = Array.isArray(cmd.lines) ? cmd.lines : [];
        if (!lines.length) return { ok: false, reason: 'нечего набирать' };
        if (mat.monarch.mil < EURulesData.ARMY.RECRUIT_MP) {
            return { ok: false, reason: `нужна ${EURulesData.ARMY.RECRUIT_MP} военная власть` };
        }

        // Check every line before paying a single Ducat: a refusal must leave
        // the treasury exactly as it was.
        const reserve = EUBudget.reserve(mat);
        let men = 0;                  // Regular Units taken out of Available Manpower
        let mercenaries = 0;
        let total = 0;
        const ports = new Set();
        const planned = [];
        for (const line of lines) {
            const type = line && line.type;
            const land = EURulesData.ARMY.LAND.includes(type);
            const sea = EURulesData.ARMY.SEA.includes(type);
            if (!land && !sea) return { ok: false, reason: 'такого отряда нет' };
            if (line.mercenary && !land) return { ok: false, reason: 'наёмников из кораблей не бывает' };
            if (typeof line.where !== 'string' || !line.where) return { ok: false, reason: 'не указана область' };
            let where = line.where;
            const count = Math.max(1, line.count | 0);
            if (sea) {
                // A Ship comes from your Supply into a Port you own (rules/09b).
                const port = isPortKey(where) ? portOfKey(state, where) : EUGeography.port(where, state);
                if (!port || !friendlyPort(state, mat, port)) {
                    return { ok: false, reason: 'корабль строят в своём порту' };
                }
                where = portKeyOf(port);
                const large = townOf(mat, port.province).size === 'large';
                const perTurn = large ? EURulesData.ARMY.SHIPS_PER_LARGE_PORT : EURulesData.ARMY.SHIPS_PER_PORT;
                const already = planned.filter(p => p.where === where && EURulesData.ARMY.SEA.includes(p.type))
                    .reduce((n, p) => n + p.count, 0);
                if (count + already > perTurn) {
                    return { ok: false, reason: `в каждом порту строят не больше ${perTurn} кораблей за ход` };
                }
                if (shipCount(mat, where, null) + count + already > portRoom(mat, port)) {
                    return { ok: false, reason: `в порту помещается ${portRoom(mat, port)} кораблей` };
                }
                ports.add(where);
            } else if (EURules.isOffLimits(state, where)) {
                return { ok: false, reason: 'область вне игры по сценарию' };
            }
            if (line.mercenary) mercenaries += count;
            else if (land) men += count;
            const price = EUBudget.unitPrice(type, line.mercenary ? 'mercenary' : 'regular');
            if (price === null) return { ok: false, reason: 'у этого отряда нет цены' };
            total = round1(total + price * count);
            planned.push({ where, type, count, mercenary: !!line.mercenary });
        }
        if (mercenaries > EURulesData.ARMY.MERCENARY_PER_TURN) {
            return { ok: false, reason: `наёмников набирают не больше ${EURulesData.ARMY.MERCENARY_PER_TURN} за ход` };
        }
        // §9.2 "Military Capacity … is used to determine how many Regular and
        // Allied Units a PR can place into an Area during a Recruit Units Action
        // (Mercenaries are not limited by MC)." Capacity is per Area, counts the
        // Realm's own and Vassal Provinces in and adjacent to it, and a Province
        // pays into only one Area per Turn — the Area being recruited into here.
        const regularByArea = new Map();
        for (const line of planned) {
            if (line.mercenary || !EURulesData.ARMY.LAND.includes(line.type)) continue;
            regularByArea.set(line.where, (regularByArea.get(line.where) || 0) + line.count);
        }
        for (const [area, count] of regularByArea) {
            // A hand-drawn board (the tests set their own `state.adjacency`) has no
            // Provinces to read a Tax Value from; `state.mcOverride` lets such a
            // board state what the printed map would give, and never fires in play.
            const capacity = (state.mcOverride && Number.isFinite(state.mcOverride[area]))
                ? Number(state.mcOverride[area])
                : EUNpr.mc(state, mat.id, area);
            const standing = landUnitsIn(mat, area);
            if (standing + count > capacity) {
                return { ok: false, reason: `в ${area} помещается ${capacity} отрядов по Military Capacity`
                    + (standing ? ` (уже стоит ${standing})` : '') };
            }
        }
        if (men > reserve.available) return { ok: false, reason: `в резерве только ${reserve.available} отрядов` };
        if (mat.ducats < total) return { ok: false, reason: `нужно ${total} дукатов` };

        mat.monarch.mil -= EURulesData.ARMY.RECRUIT_MP;
        mat.ducats = round1(mat.ducats - total);
        if (men) mat.manpowerAvailable = reserve.available - men;
        for (const line of planned) addUnits(mat, line.where, line.type, line.count, line.mercenary);
        mat.hasTakenTurn = true;
        if (state.turn.final && mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return {
            ok: true,
            log: { kind: 'recruit', data: { seat: ctx.seat, units: planned.reduce((n, l) => n + l.count, 0),
                ducats: total, where: planned[0].where, type: planned[0].type, lines: planned,
                next: moved.data.seat === undefined ? null : moved.data.seat } },
        };
    },
});

/**
 * Disband — rules/04 §4.4 A: Regular Units go back to Available Manpower,
 * Mercenaries to the General Supply, Ships back to the Supply. Free, no Turn.
 */
EURules.add('disband', {
    hint: 'распустить отряд: регулярные возвращаются в резерв',
    fields: { where: 'string', type: 'string', count: 'int', mercenary: 'bool' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const army = armyAt(mat, cmd.where);
        if (!army) return { ok: false, reason: 'в этой области нет войска' };
        const slot = army.units.find(u => u.type === cmd.type && !!u.mercenary === !!cmd.mercenary);
        if (!slot) return { ok: false, reason: 'такого отряда там нет' };
        const count = Math.max(1, Math.min(cmd.count | 0 || 1, slot.count));
        slot.count -= count;
        if (slot.count <= 0) army.units.splice(army.units.indexOf(slot), 1);
        const flat = mat.units.find(u => u.type === cmd.type && !!u.mercenary === !!cmd.mercenary);
        if (flat) {
            flat.count -= count;
            if (flat.count <= 0) mat.units.splice(mat.units.indexOf(flat), 1);
        }
        if (army.units.length === 0) mat.armies.splice(mat.armies.indexOf(army), 1);
        // A Regular Unit is not destroyed: it goes back to Available Manpower.
        if (EURulesData.ARMY.LAND.includes(cmd.type) && !cmd.mercenary) {
            const reserve = EUBudget.reserve(mat);
            mat.manpowerAvailable = reserve.available + count;
        }
        return { ok: true, log: { kind: 'disband', data: { where: cmd.where, type: cmd.type, count } } };
    },
});

/**
 * Refresh Manpower — rules/05-basic-actions.md: 1 Military Power per 3 Units
 * moved from Exhausted to Available; a Minor Action, so it does not take the Turn.
 */
EURules.add('refreshManpower', {
    hint: 'восстановить уставшие отряды: 1 военная власть за 3 (без траты хода)',
    fields: { count: 'int' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const reserve = EUBudget.reserve(mat);
        const count = Math.max(1, Math.min(cmd.count | 0, reserve.exhausted));
        if (!count) return { ok: false, reason: 'уставших отрядов нет' };
        const steps = Math.ceil(count / EURulesData.ARMY.REFRESH_PER_POWER);
        const cost = steps * EURulesData.ARMY.RECRUIT_MP;
        if (mat.monarch.mil < cost) return { ok: false, reason: `нужно ${cost} военной власти` };
        mat.monarch.mil -= cost;
        mat.manpowerExhausted = reserve.exhausted - count;
        mat.manpowerAvailable = reserve.available + count;
        return { ok: true, log: { kind: 'refresh', data: { count, power: cost } } };
    },
});

// ---------------------------------------------------------------------------
//  V3 — Action Cards: the three decks, the hand, and playing a card.
//  The printed face of a card is data (EU_DATA.cards); its price is
//  EUBudget.cardCost; this section only moves cards and asks for the price.
// ---------------------------------------------------------------------------

/** One card record by printed id. */
function cardById(id) {
    return EUPlayers.card(id);
}

/**
 * Did this Realm finish the Draw Phase? Unpaid cards are not kept by anybody:
 * the printed rule says an unpaid card "must be discarded" (rules §6, 4.1 C).
 */
function unpaidCards(state, seat) {
    return (state.hands[seat] || []).filter(c => !c.paid).length;
}

/** Hand sizes over the printed limit, for the Cleanup check (§4.5 C). */
function overLimit(state) {
    return Object.entries(state.hands || {})
        .filter(([, hand]) => hand.length > EURulesData.ROUND.HAND_LIMIT)
        .map(([seat]) => Number(seat));
}

/** A fresh shuffled deck of every copy printed for one letter deck. */
function newDeck(state, deck) {
    const ids = (EU_DATA.cards.cards || []).filter(c => c.deck === deck).map(c => c.id);
    return { draw: EUState.shuffle(state, ids), discard: [] };
}

/** Name of the deck a card belongs to, from its own record. */
function deckOf(card) {
    return card ? card.deck : null;
}

/**
 * Draw one card into `hand`. When the deck runs out, the discard pile is
 * reshuffled but the top RESHUFFLE_KEEP discards stay behind (rules §6).
 * @returns {string|null} the card id, or null when nothing is left to draw
 */
function drawOne(state, deck, hand) {
    const pile = state.decks[deck];
    if (!pile) return null;
    if (!pile.draw.length) {
        const top = pile.discard.slice(-Math.min(pile.discard.length, EURulesData.CARDS.RESHUFFLE_KEEP));
        const rest = pile.discard.slice(0, pile.discard.length - top.length);
        pile.draw = EUState.shuffle(state, rest);
        pile.discard = top;                       // the printed top-5 stay behind
        if (!pile.draw.length) return null;
    }
    const id = pile.draw.pop();
    state.cardSeq = (state.cardSeq || 0) + 1;
    hand.push({ instance: id + '#' + state.cardSeq, id, paid: false });
    return id;
}

/** The hand of a seat, created on first use. */
function handOf(state, seat) {
    if (!state.hands[seat]) state.hands[seat] = [];
    return state.hands[seat];
}

/**
 * Can this Realm pay for this card? The one answer both the rule and the panel
 * use, so the panel never invents a second price.
 * @returns {{ok:boolean, reason?:string}}
 */
function payAbility(mat, face) {
    const price = EUBudget.cardCost(face);
    const pool = EUBudget.monarchPool(mat);
    for (const kind of ['adm', 'dip', 'mil']) {
        if (price.power[kind] > pool[kind]) {
            return { ok: false, reason: `не хватает ${kind === 'adm' ? 'административной'
                : kind === 'dip' ? 'дипломатической' : 'военной'} власти` };
        }
    }
    if (mat.ducats < price.ducats) return { ok: false, reason: 'не хватает дукатов' };
    return { ok: true };
}

/** Spend a card's price from the mat: stored power first, then the Ducats. */
function cardInHand(state, seat, instance) {
    const hand = state.hands[seat] || [];
    return hand.find(c => c.instance === instance) || null;
}

/**
 * Draw the cards of Phase 1 B for one Realm. The deck is chosen per card
 * (`kinds` is a list of deck ids), because the printed rule draws "in any
 * combination, from any of the 3 decks". Keeping them is a separate command.
 */
EURules.add('drawCards', {
    hint: 'взять свои карты действий в фазе «Карты» (по 3 на державу)',
    fields: {},
    apply(state, cmd, ctx) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        if (state.turn.phase !== 'draw') return { ok: false, reason: 'карты берут только в фазе «Карты»' };
        const seat = ctx.seat;
        const gate = myMat(state, seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        // Phase 1 B happens once a Round: the mat remembers which Round it drew for.
        const mark = state.turn.age + '.' + state.turn.round;
        if (gate.mat.drawnFor === mark) return { ok: false, reason: 'карты этого раунда уже взяты' };
        gate.mat.drawnFor = mark;
        const hand = handOf(state, seat);
        const drawn = [];
        for (const kind of EURulesData.CARDS.DECKS) {
            if (!state.decks[kind]) state.decks[kind] = newDeck(state, kind);
        }
        for (let i = 0; i < EURulesData.CARDS.DRAW; i++) {
            const kind = EURulesData.CARDS.DECKS[(ctx.seat + i) % EURulesData.CARDS.DECKS.length];
            const id = drawOne(state, kind, hand);
            if (id) drawn.push(id);
        }
        if (!drawn.length) return { ok: false, reason: 'в колодах не осталось карт' };
        return { ok: true, log: { kind: 'draw', data: { seat, count: drawn.length, cards: drawn } } };
    },
});

/**
 * Phase 1 C: pay KEEP_COST for a drawn card to keep it, or throw it away.
 * The hand stops being secret at this point only as much as the rule says:
 * the printed card is public once it is played or discarded, not before.
 */
EURules.add('keepCard', {
    hint: 'оставить взятую карту, заплатив 2 дуката (или сбросить её)',
    fields: { instance: 'string', keep: 'bool' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (state.turn.phase !== 'draw') return { ok: false, reason: 'оставить карту можно только в фазе «Карты»' };
        const card = cardInHand(state, ctx.seat, cmd.instance);
        if (!card) return { ok: false, reason: 'такой карты нет в руке' };
        if (card.paid) return { ok: false, reason: 'за эту карту уже заплачено' };
        const mat = gate.mat;
        if (!cmd.keep) {
            const hand = state.hands[ctx.seat];
            hand.splice(hand.indexOf(card), 1);
            if (state.decks[deckOf(cardById(card.id))]) state.decks[deckOf(cardById(card.id))].discard.push(card.id);
            return { ok: true, log: { kind: 'discard', data: { seat: ctx.seat, card: card.id } } };
        }
        const price = EUBudget.keepCost(1);
        if (mat.ducats < price) return { ok: false, reason: `нужно ${price} дуката: в казне ${mat.ducats}` };
        mat.ducats = round1(mat.ducats - price);
        card.paid = true;
        return { ok: true, log: { kind: 'keep', data: { seat: ctx.seat, card: card.id, paid: price } } };
    },
});

// ---------------------------------------------------------------------------
//  V2 — one Turn, Pass, and the First Player token.
//  rules/04-sequence-page-08.md §4.2. The turn order is computed in ONE place
//  (nextTurn) so cards, war and events ask it instead of inventing their own.
// ---------------------------------------------------------------------------

/** Seats in play, in turn order, starting from the First Player. */
function playOrder(state) {
    const live = seat => state.seats.some(x => x.seat === seat && x.realm);
    // A named Scenario fixes the clockwise order of play at the start (S2-01);
    // without one the seats play in seat order, as always.
    const printed = Array.isArray(state.turn.seating) ? state.turn.seating.filter(live) : [];
    const seated = printed.length ? printed
        : state.seats.filter(s => s.realm).map(s => s.seat).sort((a, b) => a - b);
    const first = state.turn.first;
    const at = seated.indexOf(first);
    return at < 0 ? seated : seated.slice(at).concat(seated.slice(0, at));
}

/** The next seat that may still act; a passed Realm is skipped. */
function nextAfter(state, seat) {
    const order = playOrder(state);
    const at = order.indexOf(seat);
    for (let i = 1; i <= order.length; i++) {
        const candidate = order[(at + i) % order.length];
        const mat = state.mats[candidate];
        if (mat && !mat.hasPassed) return candidate;
    }
    return null;
}

/** Has everyone passed? The phase ends then (rules §4.2). */
function allPassed(state) {
    const seated = state.seats.filter(s => s.realm).map(s => s.seat);
    return seated.every(s => state.mats[s] && state.mats[s].hasPassed);
}

EURules.dropRetiredEvents = function dropRetiredEvents(state) {
    const row = state.eventDisplay || [];
    const gone = new Set((state.retired || []).map(r => r.realm));
    if (!gone.size) return [];
    const dropped = [];
    const kept = [];
    for (const slot of row) {
        const card = eventById(slot.id);
        // Only a REVEALED Realm-Event can be seen to belong to a dead Realm: a
        // face-down card is turned over by taking the one before it (§16.2).
        if (slot.faceUp && card && card.realm && gone.has(card.realm)) {
            dropped.push(slot.id);
            continue;
        }
        kept.push(slot);
    }
    if (!dropped.length) return [];
    const pile = state.eventDeck;
    // \"simply remove it\": the next card of the pile takes the empty place, face
    // up, so the row keeps the width the printed game gives it.
    while (kept.length < row.length && pile && pile.draw.length) {
        kept.push({ id: pile.draw.shift(), faceUp: true, ducats: 0 });
    }
    state.eventDisplay = kept;
    return dropped;
};

EURules.resolveUnpicked = function resolveUnpicked(state, seat) {
    const row = state.eventDisplay || [];
    const extras = row.filter(s => s.extra);
    const done = [];
    for (const slot of extras) {
        const card = eventById(slot.id);
        if (!card) continue;
        // The bottom edge of the card nobody picks (§16.5) is resolved against
        // the Active Player of the Round, so its \"acting person\" is a real seat.
        const run = EURules.secondary(state, card,
            seat === undefined || seat === null ? state.turn.first : seat, {});
        done.push(Object.assign({ id: slot.id, title: card.title || '' }, run));
    }
    return { cards: done, resolved: done.length > 0 };
};

/**
 * §20.2: is this table the two-player game without bots?
 * The variant is named on the state (`opts.twoPlayers`) and needs exactly two
 * seated Realms; with anybody else the standard ladder is the one that applies.
 */
EURules.twoPlayerVariant = twoPlayerVariant;
function twoPlayerVariant(state) {
    // Once the party has begun the variant is a fact of the table, written at
    // `start`: a Realm that later leaves must not switch the rules back to the
    // standard game behind the remaining player's back.
    if (state.phase === 'play' || state.phase === 'over') {
        if (state.twoPlayers) return true;
    }
    const named = !!state.twoPlayers || !!(state.opts && state.opts.twoPlayers);
    return named && state.seats.filter(s => s.realm).length === 2;
}

/** Ducats a pass pays, by the printed table and the order of passing. */
function passReward(state, orderIndex) {
    const players = state.seats.filter(s => s.realm).length;
    // §20.2 prints its own first place: three Ducats, not the ladder's five.
    if (twoPlayerVariant(state) && orderIndex === 0) {
        return EURulesData.TWO_PLAYERS.FIRST_PASS_DUCATS;
    }
    return EUBudget.passDucats(players, orderIndex);
}

/**
 * §20.2: "Each player must take 2 Event Actions each Action Phase before they may
 * Pass" — one Action Card plus one Event, where the standard game takes one.
 */
function eventsNeeded(state) {
    return twoPlayerVariant(state) ? EURulesData.TWO_PLAYERS.EVENT_ACTIONS
        : EURulesData.TURN.EVENT_PER_ROUND;
}

/**
 * §20.2: "the remaining player may take 2 Turns before they must Pass".
 * The seat that stays after the first pass gets a second Turn before its Pass is
 * due; the counter lives on the mat (`extraTurns`) so a save keeps it.
 */
function extraTurnsFor(state, seat) {
    if (!twoPlayerVariant(state)) return 0;
    const order = state.turn.order || [];
    if (order.length !== 1 || order[0] === seat) return 0;
    const mat = state.mats[seat];
    return mat ? Math.max(0, mat.extraTurns || 0) : 0;
}

/**
 * How many places the printed ladder pays for this many players. Once they are
 * taken, "there are no more players eligible to receive Ducats for Passing",
 * and the last wave of turns begins (rules §4.2).
 */
function paidPlaces(state) {
    const players = state.seats.filter(s => s.realm).length;
    // §20.2 replaces the ladder with its own rule: the first pass pays, the second
    // pays nothing, and the last Turns are closed by an Action, not by a price.
    if (twoPlayerVariant(state)) return Number.MAX_SAFE_INTEGER;
    const ladder = EURulesData.PASS[players];
    return ladder ? ladder.length : 0;
}

// ---------------------------------------------------------------------------
//  V7 — Ideas and Missions: rules/08-ideas.md (Research, Prestige, display,
//  Government Forms) and rules/17 §17.2-17.3 (Missions and Milestones).
//  The faces are data (EU_DATA.ideas); the numbers are EURulesData.IDEAS.
// ---------------------------------------------------------------------------

/** Every Idea face by id, from the generated data. */
function ideaFace(id) {
    const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.ideas) || [];
    return all.find(i => i.id === id) || null;
}

/** Every Idea face of the data (a thin helper: the faces are data, not rules). */
function ideaFaces() {
    return (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.ideas) || [];
}

/** The faces of the Milestone sheets, one sheet per Age (data/ideas.json). */
function milestoneFaces() {
    return (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.milestones) || [];
}

/**
 * Lay out the Milestones of an Age — rules/17 §17.3: "there are always 4
 * available Milestones", one drawn from each of the four decks. The draw is
 * random but comes from the state's own RNG, so a replay deals the same faces.
 * A face already on the table of this Age is not dealt twice.
 */
function dealMilestones(state, age) {
    const faces = milestoneFaces().filter(f => f.age === age);
    const taken = new Set((state.milestones || []).map(m => m.id));
    const out = [];
    for (const category of EURulesData.MISSIONS.MILESTONE_CATEGORIES) {
        const pool = faces.filter(f => f.category === category && !taken.has(f.id));
        if (!pool.length) continue;
        const face = pool[EUState.pick(state, pool.length)];
        taken.add(face.id);
        out.push({
            id: face.id,
            age: face.age,
            category: face.category,
            title: face.title,
            requirement: face.requirement,
            reward: { kind: face.rewardKind, amount: face.rewardAmount, power: face.rewardPower || null },
            scored: [],
        });
    }
    state.milestones = out;
    return out;
}

/** The extra reward of a Milestone face, given to every player who scores it. */
function payMilestoneReward(mat, milestone) {
    const reward = milestone && milestone.reward;
    if (!reward) return null;
    if (reward.kind === 'ducats') {
        mat.ducats = (mat.ducats || 0) + reward.amount;
        return { ducats: reward.amount };
    }
    if (reward.kind === 'power' && reward.power && mat.monarch) {
        mat.monarch[reward.power] = (mat.monarch[reward.power] || 0) + reward.amount;
        return { power: reward.power, amount: reward.amount };
    }
    return null;
}

/**
 * The three starting columns of the display, one per Monarch Power type.
 * rules/08-ideas: "At the start of the game there are normally 3 Ideas of each
 * type available to Research, with 1 of each type being a Basic Idea… laid out
 * in a 3 x 3 grid". A face whose card prints an Age is not in the game before
 * that Age, so the starting three are the faces that print no Age at all — not
 * simply the first three of the sheet, which are the late ones.
 */
function defaultDisplay() {
    const out = { adm: [], dip: [], mil: [] };
    for (const deck of ['adm', 'dip', 'mil']) {
        const faces = ideaFaces().filter(i => i.deck === deck && !i.age);
        // One Basic Idea per type stands in the grid; the rest are any others.
        const basic = faces.filter(i => i.basic);
        const rest = faces.filter(i => !i.basic);
        out[deck] = basic.concat(rest).slice(0, EURulesData.IDEAS.DISPLAY_PER_TYPE).map(i => i.id);
    }
    return out;
}

/**
 * What the display holds, without touching the state: the panel reads this, so
 * drawing a tab never changes the game (§08-ideas "Available Ideas").
 */
function displayOf(state) {
    const book = state.ideas || {};
    const display = (book.display && (book.display.adm.length || book.display.dip.length || book.display.mil.length))
        ? book.display : defaultDisplay();
    return { display, researched: book.researched || {} };
}

/** The Idea display of the table, filled on first use (the rules may write it). */
function ideaDisplay(state) {
    if (!state.ideas) state.ideas = { display: { adm: [], dip: [], mil: [] }, researched: {} };
    if (!state.ideas.display.adm.length && !state.ideas.display.dip.length && !state.ideas.display.mil.length) {
        state.ideas.display = defaultDisplay();
    }
    return state.ideas;
}

/** Prestige for a Research: 2 for the researcher, 1 to earlier owners while
 *  the Idea has fewer than 3 owners (rules/08-ideas.md). */
function researchPrestige(state, ideaId, seat) {
    const owners = (state.ideas.researched[ideaId] || []);
    const earlier = owners.filter(s => s !== seat);
    const shared = owners.length < EURulesData.IDEAS.SHARED_UP_TO ? earlier : [];
    return { mine: EURulesData.IDEAS.PRESTIGE, earlier: shared };
}

/**
 * Does the Realm Own every Province of an Area? The question the Core token asks
 * (rules/07 "Core tokens": "a PR needs to Own all the Provinces in the target
 * Area") and the Convert Area Action asks (05-basic-actions). The Provinces of an
 * Area are read from the map boards, and an Area the boards do not print is not
 * owned — never guessed to be.
 * @returns {boolean}
 */
EURules.effectiveClaims = effectiveClaims;
EURules.sweepHreAreas = sweepHreAreas;
EURules.provinceOwners = provinceOwners;
EURules.provinceOwnerId = provinceOwnerId;
EURules.areaLeftHre = areaLeftHre;
EURules.ownsAllProvinces = function ownsAllProvinces(state, realmId, area) {
    const key = String(area || '').toUpperCase();
    if (!key) return false;
    const rows = EUSiege.provinces(state).filter(p => String(p.area || '').toUpperCase() === key);
    if (!rows.length) return false;
    const seen = new Set();
    for (const row of rows) {
        if (seen.has(String(row.name).toLowerCase())) continue;
        seen.add(String(row.name).toLowerCase());
        const mine = row.owner === realmId
            || (row.owner === 'npr' && row.npr === realmId);
        if (!mine) return false;
    }
    return seen.size > 0;
};

/**
 * What a Convert Area Action would do, without taking it: the same tests the
 * command makes, in the same order, so the bot's chart and a player's command
 * can never disagree about whether an Area may be converted.
 * @returns {{ok:boolean, reason?:string, from?:string}}
 */
EURules.convertCheck = function convertCheck(state, realmId, area) {
    const mat = matOf(state, realmId);
    if (!mat) return { ok: false, reason: 'нет такой державы: ' + realmId };
    const name = areaNameOf(area);
    if (!name) return { ok: false, reason: 'такой области на карте нет' };
    if (EURules.isOffLimits(state, name)) return { ok: false, reason: 'область вне игры по сценарию' };
    const target = EURules.faithOf(name, state);
    if (!target) return { ok: false, reason: 'вера области «' + name + '» на досках не напечатана' };
    if (target === 'diverse') return { ok: false, reason: 'область «Diverse Faiths» не обращается' };
    if (!mat.religion) return { ok: false, reason: 'у державы нет государственной веры' };
    if (target === mat.religion) return { ok: false, reason: 'область уже вашей веры' };
    const inArea = p => String(p.area || '').toUpperCase() === name.toUpperCase();
    const mine = EURules.landOf(state, mat).filter(inArea);
    if (!mine.length) return { ok: false, reason: 'у вас нет провинций в этой области' };
    const held = new Set(mine.map(p => String(p.name).toLowerCase()));
    const foreign = [];
    for (const other of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (!other || other.id === mat.id) continue;
        for (const province of EURules.landOf(state, other).filter(inArea)) {
            if (held.has(String(province.name).toLowerCase())) continue;
            if (other.religion !== mat.religion) foreign.push(province.name);
        }
    }
    if (foreign.length) return { ok: false, reason: 'не все провинции области ваши или единоверцев' };
    for (const realm of (typeof EUNpr !== 'undefined' ? EUNpr.realms() : [])) {
        if (realm.id === mat.id) continue;
        if (Object.values(state.mats || {}).some(m => m && m.id === realm.id)) continue;
        const faith = realm.religion1444 || null;
        for (const province of (typeof EUNpr !== 'undefined' ? EUNpr.allProvinces(state, realm.id) : []).filter(inArea)) {
            if (held.has(String(province.name).toLowerCase())) continue;
            if (!faith) return { ok: false, reason: 'в области есть провинции держав без напечатанной веры' };
            if (faith !== mat.religion) foreign.push(province.name);
        }
    }
    if (foreign.length) return { ok: false, reason: 'не все провинции области ваши или единоверцев' };
    return { ok: true, from: target };
};

/**
 * Research — rules/05-basic-actions.md §5.3 "Research Idea (X Monarch Power)":
 * pay the printed cost in the Idea's own Monarch Power, place a Tag chit, score
 * Prestige. The Idea must be on display; a Government Form replaces the old one.
 */
EURules.add('research', {
    hint: 'исследовать идею: цена в её власти, жетон на карту, престиж',
    fields: { idea: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const face = ideaFace(cmd.idea);
        if (!face) return { ok: false, reason: 'такой идеи нет' };
        const book = ideaDisplay(state);
        const onDisplay = (book.display[face.deck] || []).includes(face.id);
        if (!onDisplay && !(book.researched[face.id] || []).length) {
            return { ok: false, reason: 'этой идеи нет на витрине' };
        }
        if ((book.researched[face.id] || []).includes(ctx.seat)) {
            return { ok: false, reason: 'вы уже исследовали эту идею' };
        }
        if (face.age && face.age > state.turn.age) {
            return { ok: false, reason: `идея появляется в эпохе ${face.age}` };
        }
        const power = face.deck;                       // the Idea's own Monarch Power
        if ((mat.monarch[power] || 0) < face.cost) {
            return { ok: false, reason: `нужно ${face.cost} власти (${power})` };
        }
        // §18.3 "PRs as Imperial Subjects": "They may not Research Government Ideas
        // if Imperial Authority is three or higher."
        if (face.government && capitalInHre(state, mat) === true) {
            const emperor = emperorMat(state);
            if (emperor && mat.id !== emperor.id
                && (Number(emperor.imperialAuthority) || 0) >= EURulesData.HRE.SUBJECT_RESEARCH_LIMIT) {
                return { ok: false, reason: 'подданный HRE: имперская власть достигла порога исследования '
                    + 'Government Idea не исследуют' };
            }
        }
        // "You may only ever have 1 Government Form Researched at any given time."
        let dropped = null;
        if (face.government) {
            const old = (mat.ideas || []).find(id => {
                const f = ideaFace(id);
                return f && f.government;
            });
            if (old && old !== face.id) {
                dropped = old;
                mat.ideas = mat.ideas.filter(id => id !== old);
                book.researched[old] = (book.researched[old] || []).filter(s => s !== ctx.seat);
            }
        }
        mat.monarch[power] -= face.cost;
        mat.ideas = (mat.ideas || []).concat([face.id]);
        book.researched[face.id] = (book.researched[face.id] || []).concat([ctx.seat]);
        const prestige = researchPrestige(state, face.id, ctx.seat);
        mat.prestige = (mat.prestige || 0) + prestige.mine;
        for (const other of prestige.earlier) {
            const otherMat = state.mats[other];
            if (otherMat) otherMat.prestige = (otherMat.prestige || 0) + EURulesData.IDEAS.PRESTIGE_EARLIER;
        }
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'research', data: {
            seat: ctx.seat, idea: face.title, deck: face.deck, cost: face.cost,
            prestige: prestige.mine, dropped: dropped ? (ideaFace(dropped) || {}).title || dropped : null,
            next: turned.data.seat } } };
    },
});

/**
 * The green starting Missions of a Realm (rules/17 §17.2): the Missions whose own
 * printed Mission number starts with 1 (\"Chain: **1A** → 2A\"). The Scenario's
 * substitutions are applied first, so a swapped Mission is the one offered.
 * @returns {Array<any>} the Mission faces of EU_DATA
 */
function startingMissions(state, realmId) {
    const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
    let own = all.filter(m => m.realm === realmId);
    const sc = scenarioOf(state);
    for (const sub of (sc && sc.missions && sc.missions.substitutions) || []) {
        if (sub.realm !== realmId) continue;
        const replacement = all.find(m => m.id === sub.add);
        if (replacement) own = own.map(m => (m.id === sub.remove ? replacement : m));
    }
    // A Scenario that COMPOSES the Realm's deck (S3-07: "›Portugal: Native: 1F, 2B,
    // …") names its cards by the green number and the deck they come from, so the
    // pool is those cards and not the Realm's own printed deck.
    const composed = sc && sc.missions && sc.missions.decks && sc.missions.decks[realmId];
    if (Array.isArray(composed) && composed.length) {
        const picked = [];
        for (const row of composed) {
            // A composed deck is drawn from the Realm's own sheet when it has one
            // (S3-07's ›Aragon prints "Gen:": its generic-looking missions are the
            // Realm-specific DD cards) and from the Generic deck otherwise.
            const own = all.filter(m => String(m.realm) === realmId && String(m.deck).startsWith('dd-'));
            const pools = String(row.deck) === 'native'
                ? [all.filter(m => String(m.realm) === 'generic')]
                : (own.length ? [own, all.filter(m => String(m.realm) === 'generic')]
                    : [all.filter(m => String(m.realm) === 'generic')]);
            // The printed `chain` lists every step ("**1B** → 2B, 2D."): a label the
            // Scenario names may sit anywhere in it, bold or plain.
            const label = new RegExp('(^|[\\s,>*])' + row.label + '(?=[\\s,.<]|$)');
            for (const pool of pools) {
                const hit = pool.find(m => label.test(String(m.chain || '')));
                if (hit) { if (!picked.includes(hit)) picked.push(hit); break; }
            }
        }
        // A composed pool is the printed one even when a label finds no card: the
        // number the Scenario prints is the fact, and a missing card stays missing.
        if (picked.length) return picked;
    }
    const pool = own.length ? own : all.filter(m => m.realm === 'generic');
    return pool.filter(m => {
        const label = /\*\*(\d[A-Z])\*\*/.exec(String(m.chain || ''));
        return !!label && label[1].startsWith('1');
    });
}

/**
 * Choose the starting Missions of a Scenario that lets players pick them
 * (S2-01: \"All players may pick two Missions from their green starting
 * Missions\"). Lobby only, secret: the choice sits in `state.missionPicks` and
 * reaches the table with `start`.
 *   { ids: [missionId…] }
 */
EURules.add('pickMissions', {
    hint: 'выбрать стартовые миссии (тайно, до старта)',
    fields: { ids: 'array' },
    apply(state, cmd, ctx) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'партия уже началась' };
        const seat = EUState.seatOf(state, ctx.seat);
        if (!seat) return { ok: false, reason: 'вы не за столом' };
        if (!seat.realm) return { ok: false, reason: 'сначала выберите державу' };
        const sc = scenarioOf(state);
        const picks = sc && sc.missions && sc.missions.picks ? sc.missions.picks : 0;
        if (!picks) return { ok: false, reason: 'в этом сценарии стартовые миссии раздаются без выбора' };
        const ids = (Array.isArray(cmd.ids) ? cmd.ids : []).map(String);
        if (new Set(ids).size !== ids.length) return { ok: false, reason: 'миссия выбрана дважды' };
        // A click picks ONE card: the seat builds its choice card by card, so the
        // command takes any number up to the printed count. `start` is where the
        // full set is required — it names the seats that still owe one.
        if (ids.length > picks) return { ok: false, reason: `выбрать можно не больше ${picks}` };
        const pool = startingMissions(state, seat.realm).map(m => m.id);
        const foreign = ids.filter(id => !pool.includes(id));
        if (foreign.length) return { ok: false, reason: 'такой стартовой миссии у державы нет: ' + foreign[0] };
        state.missionPicks = state.missionPicks || {};
        state.missionPicks[ctx.seat] = ids;
        return { ok: true };
    },
});

/**
 * Lobby only, secret: which of a Realm's alternative starting Province pairs the seat
 * takes (§03 setup; Netherlands). `state.provinceChoices[seat]` is the index in the
 * printed `setup.provinceOptions`. Nothing is written past the lobby.
 *   { index: number }
 */
EURules.add('pickProvinces', {
    hint: 'выбрать стартовую пару провинций (тайно, до старта)',
    fields: { index: 'number' },
    apply(state, cmd, ctx) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'партия уже началась' };
        const seat = EUState.seatOf(state, ctx.seat);
        if (!seat) return { ok: false, reason: 'вы не за столом' };
        if (!seat.realm) return { ok: false, reason: 'сначала выберите державу' };
        const setup = EUPlayers.setupFor(EUPlayers.realm(seat.realm), state) || {};
        if (!setup.provinceChoice) return { ok: false, reason: 'у этой державы стартовая пара провинций одна' };
        const options = setup.provinceOptions || [];
        const index = Number(cmd.index);
        if (!Number.isInteger(index) || index < 0 || index >= options.length) {
            return { ok: false, reason: 'такой стартовой пары у державы нет' };
        }
        state.provinceChoices = state.provinceChoices || {};
        state.provinceChoices[ctx.seat] = index;
        return { ok: true };
    },
});

/**
 * What the lobby shows a seat about its starting Missions: how many it must pick,
 * the candidates (printed title, prestige, requirement) and its picks so far.
 * Null when the table's Scenario does not let players pick.
 */
/**
 * What the lobby shows a seat about its starting Province pair: the printed options
 * (names only) and the index picked so far. Null for a Realm with one fixed pair.
 */
EURules.provinceChoiceOf = function provinceChoiceOf(state, seat) {
    const me = EUState.seatOf(state, seat);
    const realm = me && me.realm ? EUPlayers.realm(me.realm) : null;
    const setup = (realm && EUPlayers.setupFor(realm, state)) || {};
    if (!setup.provinceChoice || state.phase !== 'lobby') return null;
    const picked = (state.provinceChoices || {})[seat];
    return {
        picked: picked === undefined ? null : picked,
        options: (setup.provinceOptions || []).map(pair => pair.map(p => p.name)),
    };
};

EURules.missionChoiceOf = function missionChoiceOf(state, seat) {
    const sc = scenarioOf(state);
    const picks = sc && sc.missions && sc.missions.picks ? sc.missions.picks : 0;
    const me = EUState.seatOf(state, seat);
    if (!picks || !me || !me.realm || state.phase !== 'lobby') return null;
    return {
        picks,
        chosen: ((state.missionPicks || {})[seat] || []).slice(),
        options: startingMissions(state, me.realm).map(m => ({
            id: m.id, title: m.title, prestige: m.prestige, requirement: m.requirement || '',
        })),
    };
};

/** The Mission hand of a Realm, filled to the printed size when it is empty. */
/**
 * §17.2 "Mission Prerequisites": the printed chain `1A → 2A` says which Missions
 * of the same Realm must be completed before another one can be picked. The arrow
 * splits the chain: IDs to its left are the prerequisites, IDs to its right are
 * what this one unlocks. A bold mark in the source text is just emphasis.
 * @param {string} chain the printed `chain` of a Mission face
 * @returns {{before:string[], after:string[]}}
 */
function missionChain(chain) {
    const text = String(chain || '');
    if (!text.trim()) return { before: [], after: [] };
    // The bold mark is the Mission's OWN ID; what stands to its left is the list
    // of Missions that must be completed first, what stands to its right is what
    // completing this one unlocks ("1A → **2A** → 3A" = needs 1A, unlocks 3A).
    const parts = text.split(/→|->/);
    const markIndex = Math.max(0, parts.findIndex(p => /\*\*/.test(p)));
    const ids = str => String(str || '').replace(/\*/g, '').split(/,| or /i)
        .map(x => x.trim().toUpperCase()).filter(x => /^\d[A-E]$/.test(x));
    return {
        before: ids(parts.slice(0, markIndex).join(',')),
        after: ids(parts.slice(markIndex + 1).join(',')),
    };
}

/** The printed `N A` mark of a Mission face, or null. */
function missionMark(face) {
    const hit = String((face && face.chain) || '').match(/\*\*(\d[A-E])\*\*/);
    return hit ? hit[1].toUpperCase() : null;
}

/**
 * May this Mission be picked now? §17.2: "Certain Missions require you to have
 * completed at least 1 of the listed prerequisite Missions before they can be
 * picked." A Mission with no prerequisites is always eligible.
 */
function missionEligible(face, doneFaces, all) {
    const { before } = missionChain(face.chain);
    if (!before.length) return true;
    const doneMarks = new Set(doneFaces.map(id => {
        const f = all.find(x => x.id === id);
        return missionMark(f);
    }).filter(Boolean));
    const doneIds = new Set(doneFaces);
    // "at least 1 of the listed" — the printed IDs are marks within the Realm's
    // own chain, and a chain mark names the Mission that carries it.
    return before.some(mark => doneMarks.has(mark)
        || doneFaces.some(id => (missionChain((all.find(x => x.id === id) || {}).chain).after).includes(mark)));
}

function missionHand(state, mat) {
    if (!Array.isArray(mat.missions)) mat.missions = [];
    const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
    // A Realm plays the deck of its own sheet; without one it plays the generic
    // Missions, which the rules provide exactly for that (17.2).
    let own = all.filter(m => m.realm === mat.id);
    // A named Scenario may swap one printed Mission for another in the same slot
    // (S2-01: "›Poland, instead of their native Mission 3A, has the generic
    // Mission 2F") — read from `data/scenarios.json`, never guessed here.
    const sc = scenarioOf(state);
    for (const sub of (sc && sc.missions && sc.missions.substitutions) || []) {
        if (sub.realm !== mat.id) continue;
        const replacement = all.find(m => m.id === sub.add);
        if (replacement) own = own.map(m => (m.id === sub.remove ? replacement : m));
    }
    const pool = own.length ? own : all.filter(m => m.realm === 'generic');
    // A completed Mission is done for good: it never comes back to the hand.
    const done = mat.missionsDone || [];
    const aside = mat.missionsAside || [];
    while (pool.length && mat.missions.length < EURulesData.CARDS.MISSIONS) {
        const next = pool.find(m => !done.includes(m.id) && !aside.includes(m.id)
            && !mat.missions.some(x => x.id === m.id)
            // §17.2: a Mission whose chain names a prerequisite waits for it.
            && missionEligible(m, done, all));
        if (!next) break;
        mat.missions.push({ id: next.id, scored: false });
    }
    return mat.missions;
}

/**
 * §7.6: "Each Core token in play counts as a Claim in its Area." The Claims of a
 * Realm are therefore its Claim shields plus the Areas it has a Core token in;
 * every rule that asks "do you have a Claim here" reads this list.
 * @param {any} mat
 * @returns {string[]} Area names, uppercased
 */
function effectiveClaims(mat) {
    const out = new Set((mat.claims || []).map(c => String(c).toUpperCase()));
    for (const c of (mat.cores || [])) out.add(String(c).toUpperCase());
    return [...out];
}

/**
 * Integrate Area — the Development card (ADM-02) and §7.6 "Core tokens": "Place
 * a [Core] token. (Cost = # of active [Core tokens]. Min. 1 [Administrative
 * Power].)" A Core token may only go where the Realm Owns all the Provinces, it
 * displaces any other Core token in the Area, and each token counts as a Claim
 * there and is worth 1 Prestige in Final Scoring.
 *   {area}
 */
EURules.add('coreToken', {
    hint: 'включить область в державу: жетон Core за адм. власть (Integrate Area)',
    fields: { area: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const area = EUGeography.areaName(cmd.area, state);
        if (!area) return { ok: false, reason: 'такой области нет' };
        if (EURules.isOffLimits(state, area)) return { ok: false, reason: 'область вне игры по сценарию' };
        if (!EURules.ownsAllProvinces(state, mat.id, area)) {
            return { ok: false, reason: 'нужно владеть всеми провинциями области' };
        }
        const mine = new Set((mat.cores || []).map(c => String(c).toUpperCase()));
        if (mine.has(String(area).toUpperCase())) {
            return { ok: false, reason: 'здесь уже стоит ваш жетон Core' };
        }
        // "A Core token cannot be placed in an Area where all Provinces are already
        // the PR's Core Provinces" (§7.6): the printed cores of the Realm's own sheet.
        const realm = EUPlayers.realm(mat.id, state) || {};
        const printed = (realm.cores || []).map(c => String(EUGeography.areaName(c, state) || '').toUpperCase());
        if (printed.includes(String(area).toUpperCase())) {
            return { ok: false, reason: 'все провинции этой области уже ваши исконные (printed Cores)' };
        }
        const active = (mat.cores || []).length;
        const cost = Math.max(1, active);
        if ((mat.monarch.adm || 0) < cost) {
            return { ok: false, reason: `нужно ${cost} административной власти` };
        }
        mat.monarch.adm -= cost;
        // "Doing so displaces any DNPR token or other Core token … in the same Area."
        for (const other of Object.values(state.mats || {})) {
            if (!other || other === mat) continue;
            other.cores = (other.cores || []).filter(c => String(c).toUpperCase() !== String(area).toUpperCase());
        }
        mat.cores = (mat.cores || []).concat([area]);
        mat.hasTakenTurn = true;
        if (state.turn.final && mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) mat.hasPassed = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'core', data: { seat: ctx.seat, area, cost,
            active: mat.cores.length, next: turned.data.seat === undefined ? null : turned.data.seat } } };
    },
});

/**
 * §17.2 "Selecting New Missions": in the Draw Cards Phase a player may put any
 * Mission in their hand back in the deck and take a new, eligible one instead —
 * "so that they once again have 2 Missions in hand" once at least one has been
 * scored. The returned Mission is set aside, never re-drawn this turn.
 *   {id}
 */
EURules.add('swapMission', {
    hint: 'обменять миссию в руке на новую из колоды (фаза добора)',
    fields: { id: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (state.turn.phase !== 'draw') {
            return { ok: false, reason: 'миссии меняют в фазе добора карт (§17.2)' };
        }
        const mat = gate.mat;
        const hand = missionHand(state, mat);
        const held = hand.find(m => m.id === cmd.id);
        if (!held) return { ok: false, reason: 'такой миссии в руке нет' };
        if (held.scored) return { ok: false, reason: 'выполненную миссию не меняют' };
        // The printed trigger: a new Mission comes only after at least one scored.
        if (!(mat.missionsDone || []).length) {
            return { ok: false, reason: 'новую миссию берут после первой выполненной' };
        }
        const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
        const pool = all.filter(m => m.realm === mat.id);
        const source = pool.length ? pool : all.filter(m => m.realm === 'generic');
        const done = mat.missionsDone || [];
        const aside = mat.missionsAside || [];
        const next = source.find(m => m.id !== held.id && !done.includes(m.id) && !aside.includes(m.id)
            && !mat.missions.some(x => x.id === m.id && x !== held));
        if (!next) return { ok: false, reason: 'в колоде не осталось подходящих миссий' };
        mat.missionsAside = aside.concat([held.id]);
        mat.missions = mat.missions.filter(m => m !== held).concat([{ id: next.id, scored: false }]);
        return { ok: true, log: { kind: 'missionSwap', data: {
            seat: ctx.seat, returned: held.id, taken: next.id, title: next.title || '' } } };
    },
});

/**
 * Score a Mission — rules/17 §17.2 "Completing a Mission": the requirements must
 * hold now, the printed Prestige is scored at once, and the hand keeps its size.
 */
EURules.add('scoreMission', {
    hint: 'выполнить миссию: престиж с карты и новая миссия в руку',
    fields: { id: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const hand = missionHand(state, mat);
        const held = hand.find(m => m.id === cmd.id);
        if (!held) return { ok: false, reason: 'такой миссии в руке нет' };
        if (held.scored) return { ok: false, reason: 'миссия уже выполнена' };
        const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
        const face = all.find(m => m.id === cmd.id);
        if (!face) return { ok: false, reason: 'такой миссии нет в данных' };
        held.scored = true;
        mat.missionsDone = (mat.missionsDone || []).concat([held.id]);
        mat.prestige = (mat.prestige || 0) + face.prestige;
        // A completed Mission leaves the hand and the next one takes its place.
        mat.missions = hand.filter(m => !m.scored);
        missionHand(state, mat);
        return { ok: true, log: { kind: 'mission', data: {
            seat: ctx.seat, title: face.title, prestige: face.prestige } } };
    },
});

/**
 * §18.6 as an Action of the table: place a «Not HRE» token in an Area.
 *   { t: 'leaveHre', area }
 * The printed causes are a Mission effect ("Place [Not HRE tokens] in all HRE
 * Areas where you Own all Provinces") and Events ("choose 1–3 Areas that leave
 * the HRE"). The token itself is the same printed counter either way, and the
 * Emperor loses 1 Imperial Authority — unless the Event already accounted for
 * it, which `cmd.free` says.
 */
EURules.add('leaveHre', {
    hint: 'положить значок «Not HRE» в область (§18.6)',
    fields: { area: 'string', free: 'boolean?' },
    apply(state, cmd, ctx) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const area = EUGeography.areaName(cmd.area, state);
        if (!area) return { ok: false, reason: 'такой области на карте нет' };
        const book = EUGeography.area(area, state);
        if (!book || book.hre !== 'inside') return { ok: false, reason: area + ' и так вне границы HRE' };
        if (areaLeftHre(state, area)) return { ok: false, reason: 'в этой области уже стоит «Not HRE»' };
        if (!state.hreLeft) state.hreLeft = {};
        state.hreLeft[EUColonies.upper(area)] = true;
        const cubes = dropImperialInfluence(state, area);
        const moved = cmd.free ? null : moveAuthority(state, -1);
        return { ok: true, log: { kind: 'notHre', data: {
            seat: ctx.seat, area, place: true, influence: cubes,
            ia: moved ? moved.after : (emperorMat(state) ? emperorMat(state).imperialAuthority : null) } } };
    },
});

/**
 * §18.6 "Reincorporating Areas": lift the token by hand when an Event or a
 * peace settlement puts the Area back. The automatic sweep in `runEndOfAge`
 * does the same check at the end of an Age; this is the table doing it at once.
 *   { t: 'rejoinHre', area }
 */
/**
 * §18.9 "Imperial Elections": hold the election now. The printed trigger is the
 * Emperor's Ruler being replaced or discarded at +4 Authority or less; this
 * command is that trigger, and the host calls it.
 */
EURules.add('electEmperor', {
    hint: 'провести имперские выборы (§18.9)',
    fields: {},
    roles: ['host'],
    apply(state) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const emperor = emperorMat(state);
        if (!emperor) return { ok: false, reason: 'императора за столом нет' };
        const ran = electEmperor(state);
        if (!ran.ok) return { ok: false, reason: ran.reason };
        return { ok: true, log: { kind: 'election', data: { ...ran } } };
    },
});

/**
 * §18.8 "NPR Emperor": the end-of-Round die for an Emperor nobody plays. The
 * caller hands the printed d6 face; the table moves Imperial Authority by the
 * printed table and says which step it took.
 *   { roll: 1..6 }
 */
EURules.add('nprEmperor', {
    hint: 'бросок NPR-императора в конце раунда (§18.8)',
    fields: { roll: 'int' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const roll = Number(cmd.roll);
        if (!(roll >= 1 && roll <= 6)) return { ok: false, reason: 'нужен напечатанный результат d6: 1-6' };
        const moved = nprEmperorRoll(state, roll);
        if (!moved) return { ok: false, reason: 'императора за столом нет' };
        return { ok: true, log: { kind: 'nprEmperor', data: moved } };
    },
});

EURules.add('rejoinHre', {
    hint: 'снять значок «Not HRE» с области (§18.6)',
    fields: { area: 'string' },
    apply(state, cmd, ctx) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const area = EUGeography.areaName(cmd.area, state);
        if (!area) return { ok: false, reason: 'такой области на карте нет' };
        if (!areaLeftHre(state, area)) return { ok: false, reason: 'в этой области нет значка «Not HRE»' };
        delete state.hreLeft[EUColonies.upper(area)];
        const moved = moveAuthority(state, 1);
        return { ok: true, log: { kind: 'notHre', data: {
            seat: ctx.seat, area, place: false,
            ia: moved ? moved.after : (emperorMat(state) ? emperorMat(state).imperialAuthority : null) } } };
    },
});

/**
 * Score a Milestone — rules/17 §17.3: the first three players score 5/3/1, and
 * a Milestone is public, so anyone at the table may claim it.
 */
EURules.add('scoreMilestone', {
    hint: 'закрыть веху: чем раньше, тем больше престижа',
    fields: { id: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mark = (state.milestones || []).find(m => m.id === cmd.id);
        if (!mark) return { ok: false, reason: 'такой вехи нет' };
        if (mark.scored.includes(ctx.seat)) return { ok: false, reason: 'вы уже закрыли эту веху' };
        const place = mark.scored.length;
        const table = EURulesData.MISSIONS.MILESTONE_PRESTIGE;
        const prestige = place < table.length ? table[place] : 0;
        mark.scored = mark.scored.concat([ctx.seat]);
        gate.mat.prestige = (gate.mat.prestige || 0) + prestige;
        // "All players completing a Milestone receive this same reward" (17.3):
        // the corner of the card pays Monarch Power or Ducats to every scorer.
        const reward = payMilestoneReward(gate.mat, mark);
        return { ok: true, log: { kind: 'milestone', data: {
            seat: ctx.seat, title: mark.title, place: place + 1, prestige, reward } } };
    },
});

EURules.researchPrestige = researchPrestige;
EURules.ideaDisplay = ideaDisplay;
EURules.displayOf = displayOf;
EURules.missionHand = missionHand;
EURules.authorityCap = authorityCap;
EURules.checkHreReligion = checkHreReligion;
EURules.electEmperor = electEmperor;
EURules.hreDefence = hreDefence;
EURules.imperialBonus = (realm) => EUBudget.imperialPowers(realm);
EURules.nprEmperorRoll = nprEmperorRoll;
EURules.dissolveHreIfRevolutionary = dissolveHreIfRevolutionary;
EURules.capitalInHre = capitalInHre;
EURules.dealMilestones = dealMilestones;

// ---------------------------------------------------------------------------
//  V6 — Diplomacy: rules/11 §11.1-11.3 (Influence, Marriages, Alliances),
//  09a §9.1 (Declare War) and 10 (Peace, Truces). Tokens are mats lists, so
//  every limit of the rule is a count, not a flag.
// ---------------------------------------------------------------------------

/** The mat of another Realm by its id, or null. */
function matOf(state, realm) {
    return Object.values(state.mats).find(m => m && m.id === realm) || null;
}

/** The seat that plays a Realm, or null. */
function seatOfRealm(state, realm) {
    const found = Object.values(state.mats).find(m => m && m.id === realm);
    if (!found) return null;
    const entry = Object.entries(state.mats).find(([, m]) => m === found);
    return entry ? Number(entry[0]) : null;
}

/** A running War between two Realms, or null. */
function warBetween(state, a, b) {
    return (state.wars || []).find(w =>
        (w.attacker === a && w.defender === b) || (w.attacker === b && w.defender === a)) || null;
}

/** A Truce between two Realms that still holds, or null. */
function truceBetween(state, round, a, b) {
    return (state.truces || []).find(t =>
        ((t.a === a && t.b === b) || (t.a === b && t.b === a)) && t.untilRound >= round) || null;
}

/** The capital Area of a Realm — the printed place of its tokens. */
function capitalOf(mat) {
    return mat && mat.capital ? mat.capital : (mat && mat.towns && mat.towns[0] ? mat.towns[0].name : null);
}

/**
 * What a bot's Diplomacy chart has done this Turn (p. 11 nodes 10-11 speak of
 * "Areas where no [Influence] has been placed this Turn" and of "any previous
 * target this Turn"). The record lives on the Turn, so it is wiped with it.
 * @returns {{placed:string[], targets:string[], allies:string[], marriages:string[]}}
 */
function diploTurn(state, mat) {
    const turn = state.turn.diplo = state.turn.diplo || {};
    return turn[mat.id] = turn[mat.id] || { placed: [], targets: [], allies: [], marriages: [] };
}

/** Does this Realm have a token (marriage / alliance) with another Realm? */
function hasToken(mat, list, realm) {
    if (list === 'marriages') return marriageWith(mat, realm);
    return (mat[list] || []).includes(realm);
}

/**
 * Influence — rules/05-basic-actions.md "Influence": 1 Diplomacy for the first
 * Influence of the Turn, then 1 Diplomacy or 3 Ducats each. An Area holds 5 at
 * most and takes 2 a Turn, and the Area must touch the Towns of the Realm, Vassals,
 * Alliances, Marriages or its existing Influence (§11.1).
 */
EURules.add('influence', {
    hint: 'влияние: 1 дипломатия за первое, дальше 1 дипломатия или 3 дуката (стоит хода)',
    fields: { area: 'string', count: 'int?', ducats: 'bool?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const area = cmd.area;
        if (!area) return { ok: false, reason: 'не указана область' };
        if (EURules.isOffLimits(state, area)) return { ok: false, reason: 'область вне игры по сценарию' };
        const count = Math.max(1, Math.min(cmd.count | 0 || EURulesData.DIPLO.INFLUENCE_PER_TURN, EURulesData.DIPLO.INFLUENCE_PER_TURN));
        if (influenceIn(mat, area) + count > EURulesData.DIPLO.INFLUENCE_MAX) {
            return { ok: false, reason: `в области уже ${influenceIn(mat, area)} из ${EURulesData.DIPLO.INFLUENCE_MAX} влияния` };
        }
        // Reach: the Area must be adjacent to one that already holds a token.
        // Areas are spelled differently on the map and on the mat, so the search
        // is done in one case; the Area itself counts as reached.
        const holds = new Set((mat.influence || []).map(i => String(i.area).toLowerCase())
            .concat((mat.towns || []).map(t => String(t.name).toLowerCase())));
        const near = ((state.adjacency && state.adjacency[area]) || []).map(a => String(a).toLowerCase());
        const here = String(area).toLowerCase();
        if (![...holds].some(h => near.includes(h) || h === here)) {
            return { ok: false, reason: 'область вне досягаемости: рядом нет ваших городов или влияния' };
        }
        // The first Influence of the Turn is always paid in Diplomacy.
        const firstFree = !(mat.influencePaidTurn === state.turn.round + ':' + state.turn.age);
        const power = firstFree ? 1 : 0;
        const inDucats = cmd.ducats ? count - power : 0;
        const inPower = count - inDucats;
        const ducats = inDucats * EURulesData.DIPLO.INFLUENCE_DUCATS;
        if (mat.monarch.dip < inPower) return { ok: false, reason: `нужно ${inPower} дипломатии` };
        if (mat.ducats < ducats) return { ok: false, reason: `нужно ${ducats} дукатов` };
        mat.monarch.dip -= inPower;
        mat.ducats = round1(mat.ducats - ducats);
        // One Area is one record, whatever case the caller used: the setup card
        // prints "Aragon", the map prints "ARAGON", and both are the same token.
        const same = (mat.influence || []).find(i => String(i.area).toLowerCase() === String(area).toLowerCase());
        if (same) same.value += count;
        else mat.influence = (mat.influence || []).concat([{ area, value: count }]);
        mat.influencePaidTurn = state.turn.round + ':' + state.turn.age;
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'influence', data: {
            seat: ctx.seat, area, count, power: inPower, ducats, next: turned.data.seat } } };
    },
});

/**
 * Change National Focus (rules/05 p. 16): a Turn's Action, once a Round.
 *  1. Move up to 2 Monarch Power, at most 1 out of each of the other two pools.
 *  2. Discard up to 3 Action Cards and draw one fewer, from any Action Decks.
 * The optional pick from the top 5 discards of a deck costs 1 Monarch Power
 * (of that deck's kind) and 2 Ducats.
 * A Realm that takes this Action uses its Turn: the card is its Action.
 *   { t: 'changeFocus', to?: 'adm'|'dip'|'mil', discard?: [instance…], deck?: id, pick?: true }
 */
EURules.add('changeFocus', {
    hint: 'сменить национальный фокус (раз в раунд): до 2 власти и до 3 карт (стоит хода)',
    fields: { to: 'string?', discard: 'array?', deck: 'string?', pick: 'bool?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const cfg = EURulesData.FOCUS_ACTION;
        const mark = state.turn.age + '.' + state.turn.round;
        if (mat.focusTakenRound === mark) {
            return { ok: false, reason: 'фокус в этом раунде уже меняли: действие — раз в раунд' };
        }
        const discard = (cmd.discard || []).map(String).filter(Boolean);
        if (discard.length > cfg.DISCARD_MAX) {
            return { ok: false, reason: 'сбросить можно не больше ' + cfg.DISCARD_MAX + ' карт' };
        }
        const to = cmd.to ? String(cmd.to).toLowerCase() : '';
        if (to && !cfg.POWERS.includes(to)) return { ok: false, reason: 'неизвестный вид власти: ' + cmd.to };
        // Every card the caller names must be in the hand BEFORE anything moves: a
        // refusal leaves the mat exactly as it was.
        const hand = handOf(state, ctx.seat);
        for (const instance of discard) {
            if (!hand.some(c => c.instance === instance)) {
                return { ok: false, reason: 'в руке нет карты ' + instance };
            }
        }
        // Option 1: the moves out of the other pools, at most 1 from each.
        const from = [];
        if (to) {
            const others = cfg.POWERS.filter(k => k !== to);
            for (const kind of others) {
                const room = Math.min(cfg.FROM_EACH_MAX, Math.max(0, (mat.monarch[kind] || 0)));
                if (room > 0) from.push({ kind, take: room });
            }
            const total = from.reduce((n, x) => n + x.take, 0);
            if (total < 1 && !discard.length) {
                return { ok: false, reason: 'переносить нечего: в двух других пулах нет власти' };
            }
            const move = Math.min(cfg.MOVE_MAX, total);
            let left = move;
            for (const row of from) {
                const take = Math.min(row.take, left);
                row.take = take;
                left -= take;
            }
            for (const row of from) mat.monarch[row.kind] -= row.take;
            const gained = from.reduce((n, x) => n + x.take, 0);
            mat.monarch[to] = (mat.monarch[to] || 0) + gained;
        } else if (!discard.length && !cmd.pick) {
            return { ok: false, reason: 'фокус не меняется: не указан ни перенос власти, ни сброс карт' };
        }
        // Whatever the card is, it leaves the hand and joins that deck's discard pile.
        const gone = [];
        for (const instance of discard) {
            const at = hand.findIndex(c => c.instance === instance);
            if (at < 0) return { ok: false, reason: 'в руке нет карты ' + instance };
            const [card] = hand.splice(at, 1);
            const pile = state.decks[deckOf(cardById(card.id))];
            if (pile) pile.discard.push(card.id);
            gone.push({ instance, id: card.id });
        }
        // Option 2: draw one fewer than discarded, from any Action Decks. A deck
        // the caller names is the one drawn from; otherwise the first card's own.
        const drawn = [];
        if (gone.length) {
            const want = gone.length - 1;
            const named = String(cmd.deck || '').toUpperCase();
            const deck = state.decks[named] ? named : deckOf(cardById(gone[0].id));
            for (let i = 0; i < want; i++) {
                const id = drawOne(state, deck, hand);
                if (!id) break;
                drawn.push(id);
            }
        }
        // The optional pick: the newest cards of a deck's discard remain, and one
        // may be bought for 1 Monarch Power of that deck and 2 Ducats.
        let picked = null;
        if (cmd.pick) {
            const deckKey = String(cmd.deck || '').toUpperCase();
            const pile = state.decks[deckKey];
            if (!pile) return { ok: false, reason: 'укажите колоду для покупки карты из сброса' };
            const kind = deckKey === 'ADM' ? 'adm' : deckKey === 'DIP' ? 'dip' : 'mil';
            const window = pile.discard.slice(-cfg.PICK_WINDOW);
            if (!window.length) return { ok: false, reason: 'в сбросе этой колоды нет карт' };
            if ((mat.monarch[kind] || 0) < cfg.PICK_POWER) {
                return { ok: false, reason: 'нужна 1 ' + kind + '-власть на выбор из сброса' };
            }
            if ((mat.ducats || 0) < cfg.PICK_DUCATS) return { ok: false, reason: 'нужно 2 дуката' };
            const id = window.pop();
            const at = pile.discard.lastIndexOf(id);
            if (at >= 0) pile.discard.splice(at, 1);
            mat.monarch[kind] -= cfg.PICK_POWER;
            mat.ducats = round1(mat.ducats - cfg.PICK_DUCATS);
            state.cardSeq = (state.cardSeq || 0) + 1;
            hand.push({ instance: id + '#' + state.cardSeq, id, paid: false });
            picked = id;
        }
        if (!to && !gone.length && !picked) {
            return { ok: false, reason: 'фокус не меняется: ничего не сделано' };
        }
        mat.focusTakenRound = mark;
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'focus', data: {
            seat: ctx.seat, to: to || null, moved: from, discarded: gone, drawn, picked,
            next: turned.data.seat } } };
    },
});

/**
 * Cut Ties (rules/05 p. 16, minor Action): return any number of Influence or Claims
 * to the Supply and end any number of Alliances. Ending an Alliance through this
 * Action discards 5 Influence from the former Ally's Areas and places a Truce token
 * on their Capital (p. 33). With that Ally at War it also costs 2 Stability and all
 * the Influence from their Areas, and an Active Ally's Units leave with it.
 *   { t: 'cutTies', influence?: [area…], claims?: [area…], alliances?: [realm…] }
 */
EURules.add('cutTies', {
    hint: 'разорвать связи: вернуть влияние и щиты, расторгнуть союзы (малое действие)',
    fields: { influence: 'array?', claims: 'array?', alliances: 'array?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const cfg = EURulesData.CUT_TIES;
        const returned = { influence: [], claims: [] };
        const ended = [];
        // Influence comes back to the Supply, one Area at a time.
        for (const raw of (cmd.influence || [])) {
            const area = String(raw || '').toUpperCase();
            const token = (mat.influence || []).find(i => String(i.area).toUpperCase() === area);
            if (!token) return { ok: false, reason: 'у вас нет влияния в области ' + raw };
            mat.influence = mat.influence.filter(i => i !== token);
            returned.influence.push({ area, value: token.value });
        }
        for (const raw of (cmd.claims || [])) {
            const area = String(raw || '').toUpperCase();
            const at = mat.claims.findIndex(c => String(c).toUpperCase() === area);
            if (at < 0) return { ok: false, reason: 'у вас нет щита в области ' + raw };
            mat.claims.splice(at, 1);
            returned.claims.push(area);
        }
        for (const raw of (cmd.alliances || [])) {
            const partner = String(raw || '').toLowerCase();
            if (!(mat.alliances || []).includes(partner)) {
                return { ok: false, reason: 'союза с ' + raw + ' нет' };
            }
            const row = { realm: partner, atWar: false, influence: 0, truce: false, stability: 0, units: 0 };
            // "…discarding 5 Influence from Areas belonging to your former Ally, and
            // then placing a Truce token on their Capital."
            const allyLand = new Set();
            const allyMat = matOf(state, partner);
            if (allyMat) {
                for (const one of EURules.landOf(state, allyMat)) {
                    if (one.area) allyLand.add(String(one.area).toUpperCase());
                }
            } else if (typeof EUNpr !== 'undefined' && EUNpr) {
                for (const one of EUNpr.provinces(state, partner)) {
                    if (one.area) allyLand.add(String(one.area).toUpperCase());
                }
            }
            const atWar = (state.wars || []).some(w => w.attacker === partner || w.defender === partner);
            row.atWar = atWar;
            // An Ally at War: ALL the Influence in its Areas, and 2 Stability.
            const want = atWar ? Infinity : cfg.INFLUENCE;
            const taken = removeInfluence(state, mat, want, allyLand);
            row.influence = taken.removed;
            if (atWar) {
                mat.stability = Math.max(EURulesData.STABILITY.MIN,
                    (mat.stability || 0) - cfg.STABILITY_AT_WAR);
                row.stability = -cfg.STABILITY_AT_WAR;
                // An Active Ally's Units leave the Manpower Reserve with it.
                const strength = Number(allyMat && allyMat.activeAllyStrength || 0);
                if (strength) {
                    const reserve = EUBudget.reserve(mat);
                    const take = Math.max(0, Math.min(reserve.available, Math.ceil(strength / 2)));
                    mat.manpowerAvailable = reserve.available - take;
                    row.units = take;
                }
            }
            mat.alliances = (mat.alliances || []).filter(x => x !== partner);
            // The Truce token on the former Ally's Capital.
            const untilRound = state.turn.round + EURulesData.DIPLO.TRUCE_PHASES;
            state.truces = (state.truces || []).concat([{ a: mat.id, b: partner, untilRound }]);
            row.truce = true;
            ended.push(row);
        }
        if (!returned.influence.length && !returned.claims.length && !ended.length) {
            return { ok: false, reason: 'нечего рвать: не указано ни влияния, ни щитов, ни союзов' };
        }
        return { ok: true, log: { kind: 'cutTies', data: { seat: ctx.seat, returned, ended } } };
    },
});

/**
 * Increase Stability (rules/05 §5.3): 5 Administrative Power +/– the current
 * Stability — from −3 to −2 costs 2, from +1 to +2 costs 6. At +3 the Action is
 * not available: §7.3 turns the gained step into Administrative Power instead.
 *   { t: 'increaseStability' }
 */
EURules.add('increaseStability', {
    hint: 'повысить стабильность: админ. власть по шкале §5.3 плюс текущая стабильность',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const cfg = EURulesData.STABILITY;
        if ((mat.stability || 0) >= cfg.MAX) {
            return { ok: false, reason: 'стабильность уже на пределе ' + cfg.MAX };
        }
        const power = cfg.INCREASE_BASE + (mat.stability || 0);
        if (power < 0) return { ok: false, reason: 'повышение не стоит ничего: так быть не должно' };
        if ((mat.monarch.adm || 0) < power) {
            return { ok: false, reason: `нужно ${power} административной власти` };
        }
        mat.monarch.adm -= power;
        mat.stability = (mat.stability || 0) + 1;
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'stability', data: {
            seat: ctx.seat, power, stability: mat.stability, next: turned.data.seat } } };
    },
});

/**
 * Fabricate Claims (rules/05 p. 15): a Covert Action — 2 Diplomatic Power per Claim
 * in an Area adjacent to the Realm, at Peace, not in an Area that already has the
 * Realm's Claim or is wholly its own. §17.4 lowers the price to 1 Diplomatic Power
 * per Claim inside any Area named by the Active or the Upcoming Power Struggle.
 * A Distant Area needs the Realm next to it by land and a Province/Vassal/Town of
 * an NPR in it.
 *   { t: 'fabricateClaims', area: name, count?: n }
 */
EURules.add('fabricateClaims', {
    hint: 'фабриковать щиты в соседних областях; в области борьбы за власть — дешевле (§17.4)',
    fields: { area: 'string', count: 'int?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const area = EUGeography.areaName(cmd.area) || String(cmd.area || '').toUpperCase();
        if (!area) return { ok: false, reason: 'не указана область' };
        if (EURules.isOffLimits(state, area)) return { ok: false, reason: 'область вне игры по сценарию' };
        const row = EUGeography.area(area, state);
        if (!row) return { ok: false, reason: 'такой области нет на карте: ' + cmd.area };
        // "You must be at Peace to Fabricate Claims."
        if (atWarEverywhere(state, mat)) return { ok: false, reason: 'щиты куют только в мире: держава воюет' };
        // "You cannot place Claims in Areas where you have Claims or you Own all
        // the Provinces."
        mat.claims = mat.claims || [];
        if (mat.claims.some(c => String(c).toUpperCase() === area)) {
            return { ok: false, reason: 'щит в этой области уже стоит' };
        }
        if (EURules.ownsAllProvinces(state, mat.id, area)) {
            return { ok: false, reason: 'вы владеете всеми провинциями области: щит не нужен' };
        }
        // "Areas adjacent to your Realm": the whole land the Realm holds, plus the
        // Sea Zones a claim may border through a Port, is not printed here — the
        // rule says Areas adjacent to the Realm, so the Realm's Areas and the Areas
        // touching them are read.
        const own = new Set(EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()).filter(Boolean));
        const near = new Set();
        for (const one of own) {
            near.add(one);
            for (const other of ((state.adjacency || {})[one] || [])) near.add(String(other).toUpperCase());
        }
        if (!near.has(area)) return { ok: false, reason: 'область не соседствует с вашей державой' };
        // A Distant Area: "adjacent to your Realm by Land, and contain an NPR
        // Province, Vassal, or Town."
        if (row.distant) {
            const touchesLand = [...own].some(one => ((state.adjacency || {})[one] || [])
                .map(a => String(a).toUpperCase()).includes(area));
            if (!touchesLand) return { ok: false, reason: 'дальняя область не граничит с вашей державой по земле' };
            // An NPR Province: any Province of the Area the map gives a Realm
            // that is not the claimant. A Vassal or a Town: a token of one there.
            const holds = (row.provinces || []).some(name => {
                const holder = EUNpr.holderOf(name);
                return holder && holder !== mat.id;
            })
                || [...matsAtTable(state)].some(x => x.mat.id !== mat.id
                    && [...EURules.landOf(state, x.mat), ...(x.mat.vassals || [])]
                        .some(p => String(p.area || '').toUpperCase() === area))
                || (typeof EUNpr !== 'undefined' && EUNpr
                    ? EUNpr.realms().some(realm => realm && realm.id !== mat.id
                        && EUNpr.provinces(state, realm.id)
                            .some(p => String(p.area || '').toUpperCase() === area))
                    : false);
            if (!holds) return { ok: false, reason: 'в дальней области нет провинции, вассала или города другой державы' };
        }
        const count = Math.max(1, cmd.count | 0 || 1);
        // §17.4: a Battleground Area of the Active OR the Upcoming Power Struggle
        // costs 1 Diplomatic Power per Claim.
        const bg = new Set((state.battleground || []).map(a => String(a).toUpperCase()));
        if (state.powerStruggles) {
            const up = powerStruggleById(state.powerStruggles.upcoming);
            for (const name of (up && up.battleground) || []) {
                const key = EUGeography.areaName(name) || EUGeography.seaName(name);
                if (key) bg.add(String(key).toUpperCase());
            }
        }
        const cfg = EURulesData.POWER_STRUGGLE;
        const each = bg.has(area) ? cfg.CLAIM_DIP_COST : EURulesData.FABRICATE.DIP_PER_CLAIM;
        const dip = count * each;
        if ((mat.monarch.dip || 0) < dip) {
            return { ok: false, reason: `нужно ${dip} дипломатии (щитов ${count} по ${each})` };
        }
        mat.monarch.dip -= dip;
        for (let i = 0; i < count; i++) mat.claims.push(area);
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'fabricateClaims', data: {
            seat: ctx.seat, area, count, each, dip, battleground: bg.has(area),
            next: turned.data.seat } } };
    },
});

/**
 * Explore (rules/05 p. 12): 1 Diplomatic Power and 1 Military Power. The Exploration
 * Die is rolled; a re-roll costs 1 Diplomatic Power, at most twice, and the last roll
 * counts. A roll that matches a Territory next to the Realm places a Claim on it. A
 * hazard face costs 1 more Diplomatic Power and allows only a vacant Territory.
 * §09b "Naval Movement during other Actions": `ship {from,to}` sails one Light Ship
 * onto a Distant Continent before the Die is rolled, so the Action itself reaches
 * the far map. The rng is restored when the Action is refused, so a refusal
 * leaves no trace.
 *   { t: 'explore', area: name, rerolls?: 0..2 }
 */
EURules.add('explore', {
    hint: 'исследовать территорию дальнего континента (Explore, rules/05 p. 12)',
    fields: { area: 'string', rerolls: 'int?', ship: 'object?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const K = EUColonies;
        // 09b "Naval Movement during other Actions": during an Explore Action one
        // Light Ship may sail one space, and it has to end on a Distant Continent.
        // The move is planned before anything is paid, so a bad Ship changes nothing.
        let sail = null;
        if (cmd.ship) {
            const from = spaceKeyOf(state, cmd.ship.from);
            const to = spaceKeyOf(state, cmd.ship.to);
            if (!from || !to) return { ok: false, reason: 'такого места отплытия или зоны нет' };
            if (portOfKey(state, from) && !friendlyPort(state, mat, portOfKey(state, from))) {
                return { ok: false, reason: 'корабль стоит в чужом порту' };
            }
            if (shipCount(mat, from, 'lightShip') < 1) return { ok: false, reason: 'в этом месте нет вашего лёгкого корабля' };
            if (portOfKey(state, to)) return { ok: false, reason: 'лёгкий корабль идёт в море, а не в порт' };
            if (from === to) return { ok: false, reason: 'корабль уже там' };
            if (!spaceNeighbours(state, from).includes(to)) return { ok: false, reason: 'корабль идёт на одно пространство' };
            if (hostileZone(state, ctx.seat, to)) return { ok: false, reason: 'зона враждебна: корабль не входит в неё исследовательским ходом' };
            if (!K.distantZones(state).has(K.upper(to))) {
                return { ok: false, reason: 'исследовательский ход кончается в зоне Дальнего континента' };
            }
            sail = { from, to };
        }
        const wanted = Math.max(0, Math.min(K.C.REROLLS_MAX, cmd.rerolls | 0));
        const rngBefore = state.rng;
        const refuse = reason => { state.rng = rngBefore; return { ok: false, reason }; };

        // Roll, then re-roll as asked. Each re-roll is paid when it is made, so the
        // last roll is the one that counts (rules/05 step 2).
        let rolls = 1;
        let face = K.DIE_FACES[EUState.pick(state, K.DIE_FACES.length)];
        let dipSpent = K.C.EXPLORE_DIP;
        if (mat.monarch.mil < K.C.EXPLORE_MIL) return refuse(`нужно ${K.C.EXPLORE_MIL} военной власти`);
        if (mat.monarch.dip < dipSpent) return refuse(`нужно ${dipSpent} дипломатии`);
        for (let i = 0; i < wanted; i++) {
            if (mat.monarch.dip < dipSpent + K.C.REROLL_DIP) break;
            dipSpent += K.C.REROLL_DIP;
            rolls += 1;
            face = K.DIE_FACES[EUState.pick(state, K.DIE_FACES.length)];
        }
        if (face.hazard) {
            if (mat.monarch.dip < dipSpent + K.C.HAZARD_DIP) {
                return refuse(`при опасности нужно ещё ${K.C.HAZARD_DIP} дипломатии`);
            }
            dipSpent += K.C.HAZARD_DIP;
        }
        const area = K.upper(cmd.area);
        if (!area) return refuse('не указана территория');
        if (K.territoryNumber(area) === null) return refuse('это не территория (Territory с кружком)');
        if (K.territoryNumber(area) !== face.n) {
            return refuse(`выпало ${face.n}: открыть можно территорию с этим числом`);
        }
        if (EURules.isOffLimits(state, area)) return refuse('область вне игры по сценарию');
        if (!K.discoverable(state, mat, face.n, face.hazard).includes(area)) {
            return refuse(face.hazard
                ? 'при опасности открыть можно только свободную территорию рядом с вашей державой'
                : 'территория не рядом с вашей державой или уже ваша');
        }

        mat.monarch.mil -= K.C.EXPLORE_MIL;
        mat.monarch.dip -= dipSpent;
        if (sail) {
            moveShips(mat, sail.from, sail.to, 'lightShip', 1);
            if (!isPortKey(sail.from)) syncSlots(state, sail.from, ctx.seat);
        }
        mat.claims = (mat.claims || []).concat([area]);
        // Explore step 3 (rules/05): "When the first Area on a Distant Continent is
        // Discovered (a Claim has been placed), add all unused Trade Cards matching
        // the number for this continent, and reshuffle the deck." A Scenario that
        // took the marked cards out (§12.6, the † of S2-01) gets them back here —
        // the Bot path has always done this, the player's Action has to as well.
        const first = !(mat.explored || []).includes(area);
        mat.explored = (mat.explored || []).concat([area]);
        const cardsBack = openDistantTrade(state, area);
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'explore', data: {
            seat: ctx.seat, area, number: face.n, hazard: face.hazard, rolls,
            dip: dipSpent, ship: sail, first: !!first, cardsBack,
            next: turned.data.seat } } };
    },
});

/**
 * Colonize (rules/05 p. 14): 4 Administrative Power, or 4 Colonists from the Pool, or
 * any mix totaling 4. Replaces one of the Realm's Colonial Claims with a Small Town,
 * and that Claim must connect to the capital through Areas with the Realm's Towns.
 *   { t: 'colonize', area: name, colonists?: 0..4 }
 */
EURules.add('colonize', {
    hint: 'колонизовать вакантную территорию Малым городом (Colonize, rules/05 p. 14)',
    fields: { area: 'string', colonists: 'int?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const K = EUColonies;
        const area = K.upper(cmd.area);
        const claim = K.colonialClaims(state, mat).find(c => K.upper(c) === area);
        if (!claim) return { ok: false, reason: 'у вас нет колониального щита на вакантной территории' };
        if (!K.connected(state, mat, area)) {
            return { ok: false, reason: 'щит не связан с столицей цепью городов и морских зон с вашими лёгкими кораблями' };
        }
        const pool = mat.colonists || 0;
        const useColonists = Math.max(0, Math.min(pool, K.C.COLONIZE_COST, cmd.colonists | 0));
        const useAdmin = K.C.COLONIZE_COST - useColonists;
        if ((mat.monarch.adm || 0) < useAdmin) {
            return { ok: false, reason: `нужно ${useAdmin} административной власти (или больше колонистов)` };
        }
        mat.monarch.adm -= useAdmin;
        mat.colonists = pool - useColonists;
        const at = mat.claims.findIndex(c => K.upper(c) === area);
        mat.claims.splice(at, 1);
        mat.colonies = (mat.colonies || []).concat([{ area: claim, type: 'small' }]);
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'colonize', data: {
            seat: ctx.seat, area: claim, adm: useAdmin, colonists: useColonists, next: turned.data.seat } } };
    },
});

/**
 * Convert Area (§15.3, 05-basic-actions «Convert Area»): 2 Administrative Power and
 * 3 Ducats turn an Area's faith to the State Religion of the Realm. The Realm must Own
 * every Province of the Area, or all the others must be Owned by Realms of the
 * same faith. Then the Area gets the new token, 1 of the Towns of the Realm there takes
 * Unrest, and the Rebel Dice are rolled for its Unrest in that Area. The Area's
 * faith has to be printed on a board: an Area this build never read cannot be
 * called Catholic or Muslim, so the Action is refused there in the open.
 *   { area }
 */
EURules.add('convertArea', {
    hint: 'обратить область в свою веру: админ. сила и дукаты по печатной цене (стоит хода)',
    fields: { area: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const area = areaNameOf(cmd.area);
        if (!area) return { ok: false, reason: 'такой области на карте нет' };
        if (EURules.isOffLimits(state, area)) return { ok: false, reason: 'область вне игры по сценарию' };
        // One test, shared with the bot's Convert chart: a chart and a player's
        // command must never disagree about whether an Area may be converted.
        const check = EURules.convertCheck(state, mat.id, area);
        if (!check.ok) return { ok: false, reason: check.reason };
        const target = check.from;
        const power = Math.max(0, EURulesData.RELIGION.CONVERT_POWER
            - (mat.religion === 'protestant' ? EURulesData.RELIGION.PROTESTANT_CONVERT_DISCOUNT : 0));
        if (mat.monarch.adm < power) return { ok: false, reason: 'нужно ' + power + ' админ. силы' };
        if (mat.ducats < EURulesData.RELIGION.CONVERT_DUCATS) {
            return { ok: false, reason: 'нужно ' + EURulesData.RELIGION.CONVERT_DUCATS + ' дукатов' };
        }
        mat.monarch.adm -= power;
        mat.ducats = round1(mat.ducats - EURulesData.RELIGION.CONVERT_DUCATS);
        EURules.setFaith(state, area, mat.religion);
        // "add Unrest to 1 of your affected Towns, and roll Rebel Dice for all your
        // Unrest in the affected Area(s)."
        const unrest = addUnrestSomewhereIn(state, mat, area, 1);
        const rolled = rollRebelArea(state, mat, area);
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'religion', data: {
            seat: ctx.seat, action: 'convertArea', area, from: target, to: mat.religion,
            power, ducats: EURulesData.RELIGION.CONVERT_DUCATS, unrest: unrest.added,
            rebel: rolled.ok ? rolled : null, next: turned.data.seat } } };
    },
});

/**
 * Change State Religion (§15.2, 05-basic-actions «Change State Religion»): from Age
 * II, Catholic to Protestant or back, no Power — and the price below: 2 Prestige,
 * 1 Stability, 1 Royal Marriage and 5 Influence out of the Areas of the faith being
 * abandoned, that Influence into Areas of the new faith, 1 Unrest in each own Area
 * of the abandoned faith, and the Rebel Dice for them.
 *   { religion }
 */
EURules.add('stateReligion', {
    hint: 'сменить государственную веру (с эпохи II): −2 престижа, −1 стабильности',
    fields: { religion: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const want = String(cmd.religion || '').toLowerCase();
        const from = mat.religion;
        // "Catholic to Protestant, or the opposite, from Age II onwards" — and
        // Counter-Reformed Catholicism is still Catholic (§15 Catholicism).
        // "Counter-Reformed Realms and Areas are still considered to be Catholic"
        // (§15 Catholicism), so leaving them for Catholicism is no change at all;
        // adopting Counter-Reformed Catholicism is the printed 3 Power Action.
        if (want === 'counter-reformed') {
            return { ok: false, reason: 'контрреформация принимается за 3 админ. силы, когда на карте есть её жетон' };
        }
        if (from === 'counter-reformed' && want === 'catholic') {
            return { ok: false, reason: 'контрреформированная держава и так считается католической' };
        }
        const catholic = from === 'catholic' || from === 'counter-reformed';
        const pair = (catholic && want === 'protestant') || (from === 'protestant' && want === 'catholic');
        if (!pair) return { ok: false, reason: 'из «' + from + '» в «' + want + '» эта карта не переходит' };
        if ((state.turn.age | 0) < EURulesData.RELIGION.CONVERT_FROM_AGE) {
            return { ok: false, reason: 'смена государственной веры — с эпохи II' };
        }
        if (String(mat.id) === EURulesData.RELIGION.PAPAL_ALWAYS_CATHOLIC) {
            return { ok: false, reason: 'Папская область всегда остаётся католической' };
        }
        // The Areas of the abandoned faith: those whose printed faith is the one
        // being left. An Area whose faith the boards never printed is not one.
        const faiths = EURules.faiths(state);
        const held = new Set(EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()));
        const left = Object.keys(faiths).filter(a => faiths[a] === from && held.has(a));
        // 1 Royal Marriage and 5 Influence, in total, out of those Areas.
        const marriage = (mat.marriages || [])[0] || null;
        if (marriage) mat.marriages = mat.marriages.slice(1);
        // "…from any Area(s) that belong to the Religion that you are abandoning":
        // Influence elsewhere is not touched.
        const taken = removeInfluence(state, mat, EURulesData.RELIGION.CHANGE_INFLUENCE,
            new Set(left.map(a => a.toUpperCase())));
        // …and that Influence into Areas of the new faith.
        const right = Object.keys(faiths).filter(a => faiths[a] === want && held.has(a));
        const into = right[0] || capitalOf(mat);
        if (into && taken.removed) {
            mat.influence = (mat.influence || []).concat([{ area: into, value: taken.removed }]);
        }
        mat.prestige = Math.max(0, (mat.prestige || 0) - EURulesData.RELIGION.CHANGE_PRESTIGE);
        mat.stability = Math.max(-3, Math.min(3, (mat.stability || 0) - EURulesData.RELIGION.CHANGE_STABILITY));
        mat.religion = want;
        // "Gain 1 Unrest in each of your Areas of the Religion you abandoned."
        const unrest = [];
        for (const area of left) {
            const got = addUnrestSomewhereIn(state, mat, area, EURulesData.RELIGION.CHANGE_UNREST);
            for (const name of got.added) unrest.push({ area, name });
        }
        // "Then roll Rebel Dice for these Areas."
        const rolled = [];
        for (const area of left) {
            const row = rollRebelArea(state, mat, area);
            if (row.ok) rolled.push(row);
        }
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'religion', data: {
            seat: ctx.seat, action: 'stateReligion', from, to: want, marriage,
            influence: { removed: taken.removed, into }, prestige: mat.prestige,
            stability: mat.stability, unrest, rebel: rolled, next: turned.data.seat } } };
    },
});

/**
 * Royal Marriage (§11.2) — one of at most 3, 1 Diplomatic Power, both sides get
 * the token. It counts as Influence and gives a −1 Stability DoW penalty later.
 */
EURules.add('royalMarriage', {
    hint: 'династический брак с другой державой: 1 дипломатия, не больше 3 браков',
    fields: { realm: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const other = matOf(state, cmd.realm);
        if (!other) return { ok: false, reason: 'такой державы за столом нет' };
        if (other === mat) return { ok: false, reason: 'с собой брак не заключают' };
        if (hasToken(mat, 'marriages', cmd.realm)) return { ok: false, reason: 'брак уже заключён' };
        if ((mat.marriages || []).length >= EURulesData.DIPLO.MARRIAGES) {
            return { ok: false, reason: `браков не больше ${EURulesData.DIPLO.MARRIAGES}` };
        }
        if (mat.monarch.dip < EURulesData.DIPLO.MARRIAGE_POWER) return { ok: false, reason: 'нужна 1 дипломатия' };
        mat.monarch.dip -= EURulesData.DIPLO.MARRIAGE_POWER;
        mat.marriages = (mat.marriages || []).concat([cmd.realm]);
        other.marriages = (other.marriages || []).concat([mat.id]);
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'marriage', data: {
            seat: ctx.seat, realm: cmd.realm, next: turned.data.seat } } };
    },
});

/**
 * Forge Alliance / Player-to-Player Diplomacy (§11.3, 05-basic-actions §5.4):
 * at most 3 Alliances, 1 Diplomatic Power, both Realms at Peace with each other.
 */
EURules.add('alliance', {
    hint: 'союз с другой державой: 1 дипломатия, не больше 3 союзов, только в мире',
    fields: { realm: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const other = matOf(state, cmd.realm);
        if (!other) return { ok: false, reason: 'такой державы за столом нет' };
        if (other === mat) return { ok: false, reason: 'с собой союз не заключают' };
        if (hasToken(mat, 'alliances', cmd.realm)) return { ok: false, reason: 'союз уже заключён' };
        if (warBetween(state, mat.id, cmd.realm)) return { ok: false, reason: 'с этой державой идёт война' };
        if ((mat.alliances || []).length >= EURulesData.DIPLO.ALLIANCES) {
            return { ok: false, reason: `союзов не больше ${EURulesData.DIPLO.ALLIANCES}` };
        }
        if (mat.monarch.dip < EURulesData.DIPLO.ALLIANCE_POWER) return { ok: false, reason: 'нужна 1 дипломатия' };
        mat.monarch.dip -= EURulesData.DIPLO.ALLIANCE_POWER;
        mat.alliances = (mat.alliances || []).concat([cmd.realm]);
        other.alliances = (other.alliances || []).concat([mat.id]);
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'alliance', data: {
            seat: ctx.seat, realm: cmd.realm, next: turned.data.seat } } };
    },
});

/**
 * Call to Arms — rules/05 §5.2 "Call to Arms (0–2 Influence per Alliance)" and
 * rules/11 §11.3. An NPR Ally answers by rule: the token flips to the Active
 * Ally side, ½ of its Tax Value (max 5) arrives in your Available Manpower as
 * Allied Units, and 1 Military Power comes back when it borders a new Enemy.
 * Costs: 2 Influence (Offensive CtA) or 1 (Defensive CtA) for each NPR Ally.
 *   {realm, defensive?: bool, influence?: [{area, count}]}
 */
EURules.add('callToArms', {
    hint: 'позвать союзника в войну: NPR — за влияние, PR — бесплатно (реакция)',
    fields: { realm: 'string', defensive: 'bool?', influence: 'array?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const ally = matOf(state, cmd.realm);
        const isNpr = EUNpr.isNpr(state, cmd.realm);
        if (!ally && !isNpr) return { ok: false, reason: 'такой державы нет' };
        if (!hasToken(mat, 'alliances', cmd.realm)) {
            return { ok: false, reason: 'с этой державой нет союза' };
        }
        const war = state.pendingWar && state.pendingWar.of === mat.id ? state.pendingWar : null;
        const defensive = !!cmd.defensive;
        if (!war && !defensive) {
            return { ok: false, reason: 'CtA отправляют вместе со своей войной или в ответ на нападение' };
        }
        // A PR answer is the receiver's own Reaction (`ctaAnswer`), never this one.
        if (ally && !isNpr) return { ok: false, reason: 'игрока зовут отдельно: он отвечает сам' };

        // "They are at Peace." A called NPR must not already be in a War.
        const inWar = state.wars.some(w => !w.ended && (w.attacker === cmd.realm || w.defender === cmd.realm));
        if (inWar) return { ok: false, reason: 'этот союзник уже в войне' };
        // "adjacent either to your Realm, or to a new Enemy".
        const enemy = defensive
            ? (state.pendingWar && state.wars.find(w => w.id === state.pendingWar.war) && state.wars.find(w => w.id === state.pendingWar.war).attacker)
            : (cmd.casus === undefined ? (war && war.defender) : cmd.defender);
        const adjacent = (realm, other) => {
            if (!other) return false;
            const mine = new Set(EUNpr.areaNames(state, realm).map(a => String(a).toUpperCase()));
            const theirs = new Set([...(EUNpr.areaNames(state, other).map(a => String(a).toUpperCase())),
                ...(state.adjacency && Object.keys(state.adjacency).filter(k => (state.adjacency[k] || [])
                    .some(a => String(a).toUpperCase() === other.toUpperCase())) || [])]);
            for (const a of mine) {
                if (theirs.has(a)) return true;
                for (const n of (state.adjacency[a] || [])) {
                    if (theirs.has(String(n).toUpperCase())) return true;
                }
            }
            return false;
        };
        const nearEnemy = !!enemy && adjacent(cmd.realm, enemy);
        if (!nearEnemy && !adjacent(cmd.realm, mat.id)) {
            return { ok: false, reason: 'союзник не граничит ни с вами, ни с новым врагом' };
        }

        // The Influence price: 2 Offensive, 1 Defensive, per NPR Ally.
        const price = defensive ? EURulesData.DIPLO.CTA_DEFENSIVE : EURulesData.DIPLO.CTA_OFFENSIVE;
        const named = new Set((Array.isArray(cmd.influence) ? cmd.influence : [])
            .map(row => String(EUGeography.areaName(row.area, state) || '').toUpperCase())
            .filter(Boolean));
        if (named.size) {
            const held = (mat.influence || [])
                .filter(i => named.has(String(i.area).toUpperCase()))
                .reduce((n, i) => n + (i.value || 0), 0);
            if (held < price) {
                return { ok: false, reason: `в названных областях только ${held} влияния, нужно ${price}` };
            }
        }
        const paid = removeInfluence(state, mat, price, named.size ? named : null);
        if (paid.removed < price) {
            return { ok: false, reason: `нужно ${price} влияния за союзника` };
        }

        // "Flip the Alliance token to the Active Ally side."
        mat.activeAllies = (mat.activeAllies || []).includes(cmd.realm)
            ? mat.activeAllies : (mat.activeAllies || []).concat([cmd.realm]);
        // "Add NPR Units to your Available Manpower equal to ½ of the Tax Value of
        // all Provinces Owned by that NPR Ally and their Vassals (max. 5 Units)."
        const tax = EUNpr.strength(state, cmd.realm);
        const units = Math.min(EURulesData.DIPLO.CTA_MAX_UNITS, Math.floor(tax * EURulesData.DIPLO.CTA_HALF));
        // The Allied Units land in Available Manpower; the Reserve is read from
        // the mat, and an untouched mat has no number of its own yet (EUBudget
        // falls back to the printed setup), so the gain is applied to that number.
        const reserve = EUBudget.reserve(mat);
        mat.alliedUnits = (mat.alliedUnits || 0) + units;
        mat.manpowerAvailable = reserve.available + units;
        // "Gain 1 Military Power if the NPR Ally is adjacent to a new Enemy."
        const mp = nearEnemy ? EURulesData.DIPLO.CTA_ADJACENT_MP : 0;
        mat.monarch.mil = (mat.monarch.mil || 0) + mp;

        // The NPR joins the War on your side: War tokens against the Enemy.
        const foes = defensive
            ? (state.wars || []).filter(w => !w.ended && w.defender === mat.id).map(w => w.attacker)
            : (war ? [war.defender] : []);
        for (const foe of [...new Set(foes)]) {
            if (warBetween(state, cmd.realm, foe)) continue;
            state.wars = (state.wars || []).concat([{
                id: 'war-' + ((state.warSeq || 0) + 1),
                attacker: cmd.realm, defender: foe,
                since: { age: state.turn.age, round: state.turn.round },
                casus: true, allyOf: mat.id,
            }]);
            state.warSeq = (state.warSeq || 0) + 1;
        }
        return { ok: true, log: { kind: 'cta', data: {
            seat: ctx.seat, ally: cmd.realm, defensive, price, spent: paid.areas, units, tax, mp,
            active: true, adjacent: nearEnemy } } };
    },
});

/**
 * Answering a CtA — rules/11 §11.3 "Receiving a CtA", "Accepting a CtA" and
 * "Refusing a CtA". The caller is the Realm that was called; `accept` joins the
 * War on the sender's side, `accept: false` runs the refusal steps: the Alliance
 * ends, and a Refused Defensive CtA costs 2 Prestige and 5 Influence.
 *   {from, accept, war?: id, token?: bool}
 */
EURules.add('ctaAnswer', {
    hint: 'ответ на зов в войну: принять или отказаться (реакция, правила §11.3)',
    fields: { from: 'string', accept: 'bool', token: 'bool?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        // The sender may be a PR at this table or an NPR the Realm is Allied to;
        // only a Realm's own Alliance list can carry the token, so the NPR side is
        // a record with that one list.
        const caller = matOf(state, cmd.from) || (EUNpr.isNpr(state, cmd.from)
            ? { id: cmd.from, alliances: [mat.id] } : null);
        if (!caller) return { ok: false, reason: 'зовущей державы нет' };
        if (!hasToken(mat, 'alliances', cmd.from)) {
            return { ok: false, reason: 'с этой державой нет союза' };
        }
        const accept = !!cmd.accept;
        const defensive = !!cmd.defensive || (state.pendingWar && state.pendingWar.of === cmd.from
            && state.wars.some(w => w.id === state.pendingWar.war && w.defender === cmd.from));
        if (!accept) {
            // "When you refuse a CtA, the Alliance with the sender is terminated."
            mat.alliances = (mat.alliances || []).filter(a => a !== cmd.from);
            caller.alliances = (caller.alliances || []).filter(a => a !== mat.id);
            mat.activeAllies = (mat.activeAllies || []).filter(a => a !== cmd.from);
            // "If this is a Defensive CtA, you lose 2 Prestige and must remove 5
            // Influence from your former Ally's Areas."
            let prestige = 0;
            let influence = 0;
            if (defensive) {
                mat.prestige = (mat.prestige || 0) - EURulesData.DIPLO.CTA_REFUSE_PRESTIGE;
                prestige = EURulesData.DIPLO.CTA_REFUSE_PRESTIGE;
                // "remove 5 Influence from your former Ally's Areas" — only there,
                // so 5 is the most it can take; when the Ally's Areas hold fewer,
                // the removal stops at what they hold and no other Area is touched.
                const areas = new Set(EUNpr.areaNames(state, cmd.from).map(a => String(a).toUpperCase()));
                const paid = removeInfluence(state, mat, EURulesData.DIPLO.CTA_REFUSE_INFLUENCE,
                    areas.size ? areas : null);
                influence = paid.removed;
            }
            // "If your former Ally is an NPR … you must place a Truce token on their
            // Capital (and if a PR, they must on yours)."
            if (EURulesData.DIPLO.CTA_REFUSE_TRUCE) {
                state.truces = (state.truces || []).concat([{ a: mat.id, b: cmd.from,
                    untilRound: state.turn.round + EURulesData.DIPLO.TRUCE_PHASES }]);
            }
            return { ok: true, log: { kind: 'ctaRefused', data: {
                seat: ctx.seat, from: cmd.from, defensive, prestige, influence } } };
        }
        // Accepting: join the War on the caller's side.
        const foe = state.wars.find(w => !w.ended && w.id === (cmd.war || (state.pendingWar && state.pendingWar.war)))
            || state.wars.find(w => !w.ended && w.defender === cmd.from && w.attacker !== mat.id)
            || state.wars.find(w => !w.ended && w.attacker === cmd.from && w.defender !== mat.id);
        if (!foe) return { ok: false, reason: 'войны, к которой зовут, нет' };
        const enemy = foe.attacker === cmd.from ? foe.defender : foe.attacker;
        if (enemy === mat.id) return { ok: false, reason: 'это ваша собственная война' };
        if (!warBetween(state, mat.id, enemy)) {
            state.wars = (state.wars || []).concat([{
                id: 'war-' + ((state.warSeq || 0) + 1),
                attacker: mat.id, defender: enemy,
                since: { age: state.turn.age, round: state.turn.round },
                casus: true, joined: foe.id,
            }]);
            state.warSeq = (state.warSeq || 0) + 1;
        }
        // "Return to the appropriate step of the Declare War Action sequence" — no
        // Turn is spent by answering; the War itself already spent the caller's.
        return { ok: true, log: { kind: 'ctaAccepted', data: {
            seat: ctx.seat, from: cmd.from, defensive, war: foe.id, enemy } } };
    },
});

/**
 * Declare War — 05-basic-actions §5.5 "Declare War", 09a §9.1: 1 Military Power,
 * War tokens on both capitals, −2 Stability without a Casus Belli and −1 more
 * against a Realm you are Married to. An Ally or a Realm under Truce cannot be
 * attacked at all; a War token already on the table is not doubled.
 */
EURules.add('declareWar', {
    hint: 'объявить войну: 1 военная власть, без повода — минус стабильность (стоит хода)',
    fields: { realm: 'string', casus: 'bool?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const other = matOf(state, cmd.realm);
        if (!other) return { ok: false, reason: 'такой державы за столом нет' };
        if (other === mat) return { ok: false, reason: 'себе войну не объявляют' };
        if (hasToken(mat, 'alliances', cmd.realm)) return { ok: false, reason: 'на союзника войну не объявляют' };
        const truce = truceBetween(state, state.turn.round, mat.id, cmd.realm);
        if (truce) return { ok: false, reason: `перемирие до раунда ${truce.untilRound}` };
        if (warBetween(state, mat.id, cmd.realm)) return { ok: false, reason: 'война уже идёт' };
        if (mat.monarch.mil < EURulesData.DIPLO.WAR_POWER) return { ok: false, reason: 'нужна 1 военная власть' };

        mat.monarch.mil -= EURulesData.DIPLO.WAR_POWER;
        let stability = 0;
        if (!cmd.casus) stability += EURulesData.DIPLO.WAR_STABILITY;
        // §11.2: -1 Stability for attacking a Realm you are Married to, "unless the
        // Disputed Succession side is face-up" — that side IS the Casus Belli (p. 22).
        if (marriageWith(mat, cmd.realm) && !marriageIsDisputed(state, mat.id, cmd.realm)) {
            stability += EURulesData.DIPLO.WAR_MARRIAGE_STABILITY;
        }
        mat.stability = Math.max(EURulesData.STABILITY.MIN, (mat.stability || 0) - stability);
        state.wars = (state.wars || []).concat([{
            id: 'war-' + ((state.warSeq || 0) + 1),
            attacker: mat.id, defender: cmd.realm,
            since: { age: state.turn.age, round: state.turn.round },
            casus: !!cmd.casus,
        }]);
        state.warSeq = (state.warSeq || 0) + 1;
        // §18.4 "Defending the HRE": an external Aggressor (a Realm whose Capital is
        // outside the HRE) attacking an Imperial Subject hands the PR Emperor a
        // Defensive CtA — when Imperial Authority is at +1 or higher and the Subject
        // is not already at War with the Emperor.
        const defend = hreDefence(state, mat.id, cmd.realm);
        // §18.5 "Internal Wars": the Emperor attacking a Subject without a CB loses
        // 1 Imperial Authority and removes 3 Influence from HRE Areas.
        let internal = null;
        if (mat.emperor && capitalInHre(state, mat) !== false && !cmd.casus) {
            const target = Object.values(state.mats || {}).find(m => m && m.id === cmd.realm);
            const isSubject = target && target.id !== mat.id && capitalInHre(state, target) === true;
            if (isSubject) {
                const moved = moveAuthority(state, -1);
                let left = EURulesData.HRE.INFLUENCE_PENALTY;
                const dropped = [];
                for (const cube of (mat.influence || [])) {
                    if (left <= 0) break;
                    const row = EUGeography.area(cube.area, state);
                    if (!row || row.hre !== 'inside') continue;
                    const take = Math.min(left, Number(cube.value) || 0);
                    if (take <= 0) continue;
                    cube.value -= take;
                    left -= take;
                    dropped.push({ area: cube.area, value: take });
                }
                mat.influence = (mat.influence || []).filter(c => (Number(c.value) || 0) > 0);
                internal = { ia: moved ? moved.after : null, dropped, left };
            }
        }
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'war', data: {
            seat: ctx.seat, realm: cmd.realm, casus: !!cmd.casus, stability,
            defendHre: defend, internal, next: turned.data.seat } } };
    },
});

/**
 * Victory of a War (§10.1): Total Victory holds when every Province of the Enemy
 * is occupied and it has no Land Units; Partial Victory when the Victor's Land
 * Units are 2:1. An enemy may always Surrender (§10.2).
 */
EURules.add('surrender', {
    hint: 'сдаться в войне: враг получает право на условия мира',
    fields: { realm: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const war = warBetween(state, mat.id, cmd.realm);
        if (!war) return { ok: false, reason: 'войны с этой державой нет' };
        if (war.surrendered === mat.id) return { ok: false, reason: 'вы уже сдались' };
        war.surrendered = mat.id;
        const winner = matOf(state, cmd.realm);
        mat.prestige = (mat.prestige || 0) - EURulesData.DIPLO.SURRENDER_PRESTIGE;
        if (winner) winner.prestige = (winner.prestige || 0) + EURulesData.DIPLO.SURRENDER_PRESTIGE;
        return { ok: true, log: { kind: 'surrender', data: {
            seat: ctx.seat, realm: cmd.realm, prestige: EURulesData.DIPLO.SURRENDER_PRESTIGE } } };
    },
});

/** Land Units a Realm has on the table — the measure of §10.1. */
function deployedLand(mat) {
    if (!mat) return 0;
    return (mat.armies || []).reduce((n, a) => n + a.units
        .filter(u => EURulesData.ARMY.LAND.includes(u.type))
        .reduce((k, u) => k + u.count, 0), 0);
}

/** What the War tab may claim: which victory condition the War now meets. */
function warVictory(state, war) {
    // A War on a Realm without a seat has no mat to count Units on (§13.4): nobody
    // surrenders to a card, so the printed victory conditions do not apply and the
    // panel says so instead of calling the first Army a total victory.
    if (war.npr) return { winner: null, kind: 'npr' };
    const atk = state.mats[seatOfRealm(state, war.attacker)];
    const def = state.mats[seatOfRealm(state, war.defender)];
    if (war.surrendered === war.defender) return { winner: war.attacker, kind: 'surrender' };
    if (war.surrendered === war.attacker) return { winner: war.defender, kind: 'surrender' };
    const atkUnits = deployedLand(atk);
    const defUnits = deployedLand(def);
    if (defUnits === 0 && atkUnits > 0) return { winner: war.attacker, kind: 'total' };
    if (atkUnits === 0 && defUnits > 0) return { winner: war.defender, kind: 'total' };
    if (defUnits > 0 && atkUnits >= defUnits * EURulesData.DIPLO.PARTIAL_VICTORY_RATIO) {
        return { winner: war.attacker, kind: 'partial' };
    }
    if (atkUnits > 0 && defUnits >= atkUnits * EURulesData.DIPLO.PARTIAL_VICTORY_RATIO) {
        return { winner: war.defender, kind: 'partial' };
    }
    return { winner: null, kind: 'inconclusive' };
}

EURules.warVictory = warVictory;

/**
 * The Peace Terms §10 allows, with their printed requirements (10-peace-terms.md).
 * A Term is a table here, not a branch in the command: the panel lists what is
 * possible and the command refuses what the table forbids, from one source.
 */
const PEACE_TERMS = {
    white: {
        title: 'Белый мир', victory: 'any', capital: false,
        hint: 'всё возвращается, компенсации нет; каждая держава теряет 1 престиж',
    },
    board: {
        title: 'Оставить доску как есть', victory: 'partial', capital: false,
        hint: 'оккупированные столицы возвращаются за выкуп, провинции остаются у оккупанта',
    },
    humiliation: {
        title: 'Унижение', victory: 'partial', capital: true,
        hint: 'столица занята или сдача: престиж за возвращённые провинции, до 10',
    },
    annexation: {
        title: 'Полная аннексия', victory: 'total', capital: false,
        hint: 'только полная победа: провинции побеждённого входят в державу победителя',
    },
    vassalization: {
        title: 'Вассализация', victory: 'partial', capital: true,
        hint: 'столица занята: побеждённый становится вассалом',
    },
    conversion: {
        title: 'Смена веры', victory: 'partial', capital: true,
        hint: 'столица занята, веры разные: побеждённый меняет государственную веру',
    },
    succession: {
        title: 'Желаемое наследство', victory: 'partial', capital: true,
        hint: 'на столице побеждённого лежит спорное наследство',
    },
};
EURules.PEACE_TERMS = PEACE_TERMS;

/**
 * Can this Term be enforced by this Victor right now? §10.1 conditions and the
 * per-Term requirements of 10-peace-terms.md, in one place.
 * @returns {{ok:boolean, reason?:string}}
 */
EURules.peaceCheck = function peaceCheck(state, war, victorId, term) {
    const def = PEACE_TERMS[term];
    if (!def) return { ok: false, reason: 'такого условия мира нет' };
    if (term === 'white') return { ok: true };
    const victory = warVictory(state, war);
    const kind = victory.winner === victorId ? victory.kind : null;
    if (!kind) return { ok: false, reason: 'условия ставит только победитель этой войны' };
    if (def.victory === 'total' && kind !== 'total') {
        return { ok: false, reason: 'для этого условия нужна полная победа' };
    }
    if (def.victory === 'partial' && kind !== 'partial' && kind !== 'total' && kind !== 'surrender') {
        return { ok: false, reason: 'для этого условия нужна хотя бы частичная победа' };
    }
    const loser = victorId === war.attacker ? war.defender : war.attacker;
    const victorSeat = seatOfRealm(state, victorId);
    if (def.capital) {
        // "Victor must Occupy Loser's Capital or Loser must have Surrendered"
        const cap = EUSiege.provinces(state).find(p => p.owner === loser && p.capital);
        const occupied = cap && cap.occupiedBy && cap.occupiedBy.realm === victorId;
        if (war.surrendered !== loser && !occupied) {
            return { ok: false, reason: 'нужно занять столицу побеждённого (или его сдача)' };
        }
    }
    if (term === 'annexation') {
        const seat = seatOfRealm(state, loser);
        if (seat >= 0 && state.seats[seat] && state.seats[seat].realm) {
            return { ok: false, reason: 'аннексия — только для NPR: за столом сидит игрок' };
        }
    }
    if (term === 'conversion') {
        const victor = state.mats[victorSeat];
        const other = matOf(state, loser);
        if (victor && other && victor.religion === other.religion) {
            return { ok: false, reason: 'веры совпадают: обращать некого' };
        }
        if (!EUSiege.controlsCapitalArea(state, loser, victorSeat)) {
            return { ok: false, reason: 'нужно контролировать всю столичную область побеждённого' };
        }
    }
    if (term === 'vassalization') {
        const seat = seatOfRealm(state, loser);
        if (seat >= 0 && state.seats[seat] && state.seats[seat].realm) {
            return { ok: false, reason: 'вассализация — только для NPR' };
        }
    }
    if (term === 'succession') {
        // "The Victor has a Disputed Marriage on Loser's Capital" (10-peace-terms.md):
        // the disputed marriage is the one between the two belligerents, asked of
        // the Victor's mat — the Loser's is not in scope here.
        const disputed = marriageIsDisputed(state, victorId, loser);
        if (!disputed) return { ok: false, reason: 'на столице побеждённого нет спорного наследства' };
    }
    return { ok: true };
};

/**
 * Peace (§10.1-10.4) — the Victor with a Total or Partial Victory may end the
 * War; both sides start a Truce that holds until Phase 3 of the next Round.
 * A White Peace is always available, as in §10.1 "Automatic White Peace".
 *   {realm, white?, term?, keep?: [province names], return?: ['capital', name…]}
 */
EURules.add('peace', {
    hint: 'мир: белый мир или условие победителя; после мира — перемирие',
    fields: { realm: 'string', white: 'bool?', term: 'string?', keep: 'array?', giveBack: 'array?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const war = warBetween(state, mat.id, cmd.realm);
        if (!war) return { ok: false, reason: 'войны с этой державой нет' };
        const other = matOf(state, cmd.realm);
        const term = cmd.white ? 'white' : (cmd.term || 'white');
        const check = EURules.peaceCheck(state, war, mat.id, term);
        if (!check.ok) return check;

        const terms = term;
        state.wars = (state.wars || []).filter(w => w !== war);
        const untilRound = state.turn.round + EURulesData.DIPLO.TRUCE_PHASES;
        state.truces = (state.truces || []).concat([{ a: mat.id, b: cmd.realm, untilRound }]);

        /** Every Province my Towns stand on, and every Province of the loser I hold. */
        const detail = { returned: [], kept: [], ducats: 0, prestige: 0 };

        /** Give an Occupied Province back to its Lawful Owner (§9.8 undo). */
        const giveBack = name => {
            const row = EUSiege.province(state, name);
            if (!row || row.occupiedBy === null) return null;
            const owner = matOf(state, row.owner);
            const seat = row.seat;
            if (!owner) return null;
            const town = townOf(owner, row.name);
            if (town) { town.occupiedBy = null; town.unrest = false; }
            const occ = state.mats[row.occupiedBy.seat];
            if (occ && Array.isArray(occ.occupied)) {
                occ.occupied = occ.occupied.filter(o => String(o.name).toLowerCase() !== String(row.name).toLowerCase());
            }
            void seat;
            return row;
        };

        // §10.1: an Automatic White Peace returns every Occupied Province; the same
        // is the printed body of the White Peace and of every Term that says
        // "All Occupied Provinces must be returned" (Humiliation, Conversion,
        // Succession).
        const returnAll = term === 'white' || term === 'humiliation'
            || term === 'conversion' || term === 'succession';
        if (returnAll) {
            for (const row of EUSiege.provinces(state)) {
                if (row.occupiedBy && (row.occupiedBy.realm === mat.id || row.occupiedBy.realm === cmd.realm)) {
                    // An NPR's land has no mat to hand it back to: the token on my
                    // mat is taken off, and that is the whole of the return.
                    if (row.owner === 'npr') {
                        if (giveBackNpr(state, mat, row.name) || giveBackNpr(state, other, row.name)) {
                            detail.returned.push(row.name);
                        }
                        continue;
                    }
                    if (row.owner === mat.id || row.owner === cmd.realm) {
                        if (giveBack(row.name)) detail.returned.push(row.name);
                    }
                }
            }
        }

        if (term === 'white') {
            const p = EURulesData.DIPLO.WHITE_PRESTIGE;
            mat.prestige = (mat.prestige || 0) - p;
            if (other) other.prestige = (other.prestige || 0) - p;
        } else if (term === 'humiliation') {
            // "2 x Tax Value of the Provinces returned to the Loser (max. 10)"
            const mine = detail.returned.map(n => EUSiege.province(state, n))
                .filter(p => p && p.owner === cmd.realm);
            const tax = mine.reduce((n, p) => n + EUSiege.taxValue(p), 0);
            const gain = Math.min(EURulesData.DIPLO.HUMILIATION_MAX, tax * EURulesData.DIPLO.HUMILIATION_PER_TAX);
            mat.prestige = (mat.prestige || 0) + gain;
            if (other) other.prestige = (other.prestige || 0) - gain;
            detail.prestige = gain;
        } else if (term === 'conversion') {
            // "The Loser must change their State Religion … to match the Victor's"
            if (other) other.religion = mat.religion;
            mat.prestige = (mat.prestige || 0) + EURulesData.DIPLO.CONVERSION_WIN_PRESTIGE;
            if (other) {
                other.prestige = (other.prestige || 0) - EURulesData.DIPLO.CONVERSION_LOSE_PRESTIGE;
                other.influence = (other.influence || []).slice(0, Math.max(0,
                    (other.influence || []).length - EURulesData.DIPLO.CONVERSION_INFLUENCE_REMOVED));
            }
        } else if (term === 'succession') {
            // "3 Prestige per Royal Marriage / Disputed Succession token removed"
            if (other) {
                const tokens = (other.marriages || []).length;
                other.marriages = [];
                other.alliances = [];
                const gain = tokens * EURulesData.DIPLO.SUCCESSION_PER_TOKEN;
                mat.prestige = (mat.prestige || 0) + gain;
                other.prestige = (other.prestige || 0) - gain;
                detail.prestige = gain;
            }
        } else if (term === 'board') {
            // "Occupied Capitals must be returned … who must pay a ransom of 10" and
            // "3 Ducats per Tax Value" for a Province the Victor gives back; what is
            // not returned stays with its Occupier.
            const cap = EUSiege.provinces(state).find(p => p.owner === cmd.realm && p.capital);
            const returned = new Set((cmd.giveBack || []).map(n => String(n).toLowerCase()));
            let ducats = 0;
            for (const row of EUSiege.provinces(state)) {
                if (!row.occupiedBy || row.owner !== cmd.realm) continue;
                if (row.capital) {
                    if (giveBack(row.name)) { detail.returned.push(row.name); ducats += EURulesData.DIPLO.CAPITAL_RANSOM; }
                    continue;
                }
                if (returned.has(String(row.name).toLowerCase())) {
                    if (giveBack(row.name)) {
                        detail.returned.push(row.name);
                        ducats += EUSiege.taxValue(row) * EURulesData.DIPLO.RETURN_PER_TAX;
                    }
                } else {
                    // Kept: the Town on it becomes mine, the owner loses the token.
                    const owner = matOf(state, row.owner);
                    const town = owner && townOf(owner, row.name);
                    if (town && row.occupiedBy.realm === mat.id) {
                        owner.towns = (owner.towns || []).filter(t => t !== town);
                        mat.towns = (mat.towns || []).concat([{ name: town.name, area: town.area,
                            size: town.size, capital: false, unrest: false }]);
                        detail.kept.push(town.name);
                    }
                }
            }
            void cap;
            // "the total Ducats demanded … capped at 2 x Tax Income of the Loser"
            if (other) {
                const capTax = EUBudget.taxIncome(other).ducats * EURulesData.DIPLO.DEMAND_CAP_TAX;
                ducats = Math.min(ducats, capTax);
            }
            if (other) { other.ducats = round1((other.ducats || 0) - ducats); mat.ducats = round1((mat.ducats || 0) + ducats); }
            detail.ducats = ducats;
        } else if (term === 'annexation' || term === 'vassalization') {
            // The loser's Provinces leave its mat: annexed into the Victor's Realm,
            // or become Vassal tokens of the Victor (§7.5, p. 33).
            if (other) {
                const towns = (other.towns || []).slice();
                other.towns = [];
                if (term === 'annexation') {
                    // §18.5 "Full Annexation by Emperor": annexing an HRE Member of the
                    // Emperor's own State Religion costs 1 Imperial Authority.
                    if (mat.emperor && other && capitalInHre(state, other) === true
                        && mat.religion && other.religion === mat.religion) {
                        const moved = moveAuthority(state, -1);
                        detail.hreAuthority = moved ? moved.after : null;
                    }
                    mat.towns = (mat.towns || []).concat(towns.map(t => ({ name: t.name, area: t.area,
                        size: t.size, capital: false, unrest: false })));
                } else {
                    mat.vassals = (mat.vassals || []).concat(towns.map(t => ({ name: t.name, realm: other.id })));
                }
                other.units = [];
                other.armies = [];
                detail.kept = towns.map(t => t.name);
            }
        }

        // §10.4: "Remove any War/Truce tokens from Realms that have been Vassalized".
        if (term === 'vassalization' && other) other.vassalOf = mat.id;
        return { ok: true, log: { kind: 'peace', data: {
            seat: ctx.seat, realm: cmd.realm, terms, untilRound,
            returned: detail.returned, kept: detail.kept,
            ducats: detail.ducats, prestige: detail.prestige,
            hreAuthority: detail.hreAuthority ?? null } } };
    },
});

// ---------------------------------------------------------------------------
//  V5 — Movement and Battle: rules/09b §9.5 (movement) and 09c §9.6-9.7.
//  A Battle is an object in the state, not a loop: every step of the printed
//  sequence is a command, so the table sees the dice and answers them.
// ---------------------------------------------------------------------------

/** The open battle in an Area (or the first open one when no Area is named). */
function battleAt(state, where) {
    const list = state.battles || [];
    return where ? list.find(b => b.where === where && b.open) || null : list.find(b => b.open) || null;
}

/**
 * The areas two armies may stand in. The corpus has no adjacency table of its
 * own yet, so the state carries one (`adjacency`, Area -> Areas) and this rule
 * only reads it; an Area is always adjacent to itself.
 */
function areAdjacent(state, a, b) {
    if (a === b) return true;
    const map = state.adjacency || {};
    return (map[a] || []).includes(b) || (map[b] || []).includes(a);
}

/** Total units of a list. */
function countUnits(list) {
    return list.reduce((n, u) => n + u.count, 0);
}

/** Take `count` units of `type` out of an army; drop the army when it empties. */
function takeUnits(mat, where, type, count, mercenary) {
    const army = armyAt(mat, where);
    if (!army) return 0;
    const slot = army.units.find(u => u.type === type && !!u.mercenary === !!mercenary);
    if (!slot) return 0;
    const gone = Math.min(count, slot.count);
    slot.count -= gone;
    // A damaged Heavy Ship cannot outnumber the Ships that remain (§9c step 4).
    if (slot.hurt) slot.hurt = Math.min(slot.hurt, Math.max(0, slot.count));
    if (slot.count <= 0) army.units.splice(army.units.indexOf(slot), 1);
    const flat = (mat.units || []).find(u => u.type === type && !!u.mercenary === !!mercenary);
    if (flat) {
        flat.count -= gone;
        if (flat.count <= 0) mat.units.splice(mat.units.indexOf(flat), 1);
    }
    if (!army.units.length) mat.armies.splice(mat.armies.indexOf(army), 1);
    return gone;
}

/** Move a whole army (every type) from one Area to another. */
function moveArmy(mat, from, to) {
    const army = armyAt(mat, from);
    if (!army) return 0;
    const parts = army.units.map(u => ({ ...u }));
    mat.armies.splice(mat.armies.indexOf(army), 1);
    for (const p of parts) {
        addUnits(mat, to, p.type, p.count, p.mercenary);
        if (p.hurt) {
            const slot = armyAt(mat, to).units.find(u => u.type === p.type && !!u.mercenary === !!p.mercenary);
            if (slot) slot.hurt = (slot.hurt || 0) + p.hurt;
        }
    }
    return countUnits(parts);
}

/**
 * Casualties go to Regular Units first and to Mercenaries after, one at a time
 * (§9.7 step 4: alternate between categories, the player picks the type). The
 * removed Regulars land on the Exhausted Manpower area; Mercenaries leave.
 * @returns {{removed:number, exhausted:number}}
 */
function applyCasualties(state, mat, where, count) {
    let left = count;
    let exhausted = 0;
    for (const merc of [false, true]) {
        const army = armyAt(mat, where);
        if (!army || left <= 0) break;
        const pool = army.units.filter(u => !!u.mercenary === merc && EURulesData.ARMY.LAND.includes(u.type));
        for (const slot of pool) {
            if (left <= 0) break;
            const gone = takeUnits(mat, where, slot.type, Math.min(left, slot.count), merc);
            left -= gone;
            if (!merc) exhausted += gone;
        }
    }
    if (exhausted && mat.manpowerExhausted !== undefined) {
        const reserve = EUBudget.reserve(mat);
        mat.manpowerExhausted = reserve.exhausted + exhausted;
    }
    return { removed: count - left, exhausted };
}

/** The kinds of Battle Die, and the name each printed face of a die hits by. */
const DIE_FACE_NAMES = {
    infantry: 'infantry',
    infantryDouble: 'infantry-double',
    cavalry: 'cavalry',
    artillery: 'artillery',
    blank: 'blank',
};

/** The six faces of a Battle Die of one kind (Infantry if the kind is unknown). */
function dieFaces(kind) {
    const table = EURulesData.WAR.DIE[kind] || EURulesData.WAR.DIE.infantry;
    const faces = [];
    for (const key of Object.keys(DIE_FACE_NAMES)) {
        for (let i = 0; i < (table[key] || 0); i++) faces.push(DIE_FACE_NAMES[key]);
    }
    return faces;
}

/** One face of a Battle Die of a kind: which units it hits. */
function rollDie(state, kind) {
    const faces = dieFaces(kind);
    return faces[EUState.pick(state, faces.length)];
}

/**
 * Roll the dice of one side: the base Infantry dice plus the extra Battle Dice
 * of a Battle Action or a General, each of the kind it names (`extraKinds`).
 * A hit only counts when there is a Unit of that kind on the side — Infantry
 * symbols do nothing to an army of Cavalry alone.
 */
function rollSide(state, units, extraKinds, sea) {
    const W = EURulesData.WAR;
    // §9c step 3: a Naval Battle rolls Artillery dice; each Ship is hit by an
    // Artillery result. Infantry and Cavalry symbols do nothing at sea.
    const fleet = units.filter(u => (sea ? EURulesData.ARMY.SEA : EURulesData.ARMY.LAND).includes(u.type));
    const has = type => (sea ? type === 'artillery' && fleet.length > 0
        : fleet.some(u => u.type === type && u.count > 0));
    const kinds = [];
    for (let i = 0; i < W.BASE_DICE; i++) kinds.push(sea ? 'artillery' : 'infantry');
    for (const k of extraKinds || []) kinds.push(k);
    const rolls = kinds.map(k => rollDie(state, k));
    const hits = { infantry: 0, cavalry: 0, artillery: 0 };
    for (const r of rolls) {
        if (r === 'infantry' || r === 'infantry-double') hits.infantry++;
        else if (r === 'cavalry') hits.cavalry++;
        else if (r === 'artillery') hits.artillery++;
    }
    if (!has('infantry')) hits.infantry = 0;
    if (!has('cavalry')) hits.cavalry = 0;
    if (!has('artillery')) hits.artillery = 0;
    return {
        rolls,
        hits,
        total: hits.infantry + hits.cavalry + hits.artillery,
        doubles: rolls.filter(r => r === 'infantry-double').length,
    };
}

/**
 * The Battle Dice a General gives one side (§09a): the number printed on the
 * banner, one Leader per side — and only of the kind the Battle has. A banner
 * of "2 cavalry" adds nothing to a Naval Battle, and "Battle Dice" of a General
 * add to either. A Ruler in command and a General both count through the same
 * rule: only what the banner prints.
 * @returns {number}
 */
function leaderDice(mat, sea) {
    const g = mat && mat.general;
    if (!g || !g.dice) return 0;
    const m = /^(\d+)\s+(.*)$/.exec(String(g.dice));
    if (!m) return 0;
    const kind = m[2].toLowerCase();
    if (sea && /infantry|cavalry|artillery/.test(kind)) return 0;
    if (!sea && /naval/.test(kind)) return 0;
    return Number(m[1]);
}

/**
 * The kind of the Battle Dice a General's banner prints ("2 cavalry" is a
 * cavalry die). Plain "Battle Dice" are rolled as Infantry dice, the base die.
 * @returns {'infantry'|'cavalry'|'artillery'}
 */
function leaderDieKind(mat) {
    const g = mat && mat.general;
    const m = g && g.dice ? /^(\d+)\s+(.*)$/.exec(String(g.dice)) : null;
    const kind = m ? m[2].toLowerCase() : '';
    if (/cavalry/.test(kind)) return 'cavalry';
    if (/artillery/.test(kind)) return 'artillery';
    return 'infantry';
}

/**
 * The kinds of the extra Battle Dice one side rolls: the dice of its Battle
 * Action (of the kind the card names, Infantry when it names none), then the
 * dice its General's banner adds in this Battle (§09a).
 */
function extraDieKinds(actionDice, actionKind, mat, sea) {
    const kinds = [];
    const action = Math.max(0, actionDice | 0);
    for (let i = 0; i < action; i++) kinds.push(actionKind || 'infantry');
    const leader = leaderDice(mat, sea);
    const kind = leaderDieKind(mat);
    for (let i = 0; i < leader; i++) kinds.push(kind);
    return kinds;
}

/** Heavy Ships add an automatic hit every time their side rolls (§9a). */
function navalHits(units) {
    return units.reduce((n, u) => n + (u.type === 'heavyShip' ? u.count * EURulesData.WAR.HEAVY_SHIP_HITS : 0), 0);
}

/** Units a Realm has in an Area. */
function unitsIn(state, seat, where) {
    const mat = state.mats[seat];
    const army = mat ? armyAt(mat, where) : null;
    return army ? countUnits(army.units) : 0;
}

/**
 * The Units one side of a Battle has left in its Area. Seat -1 is an NPR's
 * defence (§13.4): it is not on a mat, so it lives on the Battle itself — its
 * paper Infantry, minus the hits it has already taken.
 * @returns {number}
 */
function sideUnits(state, battle, seat) {
    if (seat >= 0) return unitsIn(state, seat, battle.where);
    return Math.max(0, (battle.nprUnits || 0) - (battle.nprHits || 0));
}

/**
 * Close a Battle (§9.7 step 7): the side with Units left in the Area wins; the
 * Active Player earns 1 Military Power once per Turn for an Action-Phase win.
 * The Turn that began the Battle is spent, so it moves on.
 */
function finishBattle(state, battle, atk, def, opts = {}) {
    battle.open = false;
    const atkLeft = sideUnits(state, battle, battle.attacker);
    const defLeft = opts.retreated ? 0 : sideUnits(state, battle, battle.defender);
    let winner = null;
    if (atkLeft && !defLeft) winner = battle.attacker;
    // An NPR never takes a Turn at this table, so `-1` can never be the winner
    // that earns Military Power and passes the clock: its win is no one's win.
    else if (defLeft && !atkLeft) winner = battle.defender < 0 ? null : battle.defender;
    if (opts.retreated) winner = atkLeft ? battle.attacker : null;
    battle.winner = winner;
    battle.retreatedBy = opts.retreated ? -1 : null;
    battle.left = { [battle.attacker]: atkLeft, [battle.defender]: defLeft };
    let power = 0;
    if (winner !== null && winner >= 0 && state.turn.phase === 'action' && state.turn.seat === winner) {
        const mat = state.mats[winner];
        mat.monarch.mil += EURulesData.WAR.WIN_POWER;
        mat.tookWinPower = true;
        power = EURulesData.WAR.WIN_POWER;
    }
    // The Military card an NPR drew for a Leader is discarded with the Battle
    // (§13.4), so the next draw does not promise a Leader that already fought.
    if (battle.nprLeader && battle.nprLeader.id) {
        const pile = state.decks && state.decks.MIL;
        if (pile) pile.discard.push(battle.nprLeader.id);
        battle.nprLeaderSpent = battle.nprLeader.id;
        battle.nprLeader = { ...battle.nprLeader, id: null };
    }
    let next = null;
    if (state.turn.phase === 'action' && state.turn.seat === battle.attacker) {
        next = advanceTurn(state, battle.attacker).data.seat;
    }
    state.pending = next === null ? { kind: 'turn', seat: state.turn.seat } : { kind: 'turn', seat: next };
    return { ok: true, log: { kind: 'battleEnd', data: {
        where: battle.where, winner, atkLeft, defLeft, power, next,
        atk: atk ? atk.atkHits : null, def: def ? def.defHits : null } } };
}

/**
 * Move Units — a Land Activation (§9.5): 1 Military Power, one Army to a
 * neighbouring Area. Entering an Area with Enemy Units opens a Battle at once.
 *   {from, to}               — the whole army
 *   {from, to, type, count}  — only some of its units
 */
EURules.add('move', {
    hint: 'переместить войско в соседнюю область: 1 военная власть (стоит хода)',
    fields: { from: 'string', to: 'string', type: 'string?', count: 'int?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const from = cmd.from;
        const to = cmd.to;
        if (!from || !to) return { ok: false, reason: 'укажите, откуда и куда' };
        if (from === to) return { ok: false, reason: 'войско уже там' };
        if (EURules.isOffLimits(state, to)) return { ok: false, reason: 'область вне игры по сценарию' };
        const army = armyAt(mat, from);
        if (!army) return { ok: false, reason: 'в этой области нет вашего войска' };
        if (battleAt(state, from)) return { ok: false, reason: 'сначала закончите бой в этой области' };
        // Land Units may cross the Sea on a Naval Bridge of Friendly Ships (§9b).
        const bridge = areAdjacent(state, from, to) ? null : navalBridge(state, ctx.seat, mat, from, to);
        if (!areAdjacent(state, from, to) && !bridge) return { ok: false, reason: 'области не соседние' };
        if (battleAt(state, to)) return { ok: false, reason: 'в этой области уже идёт бой' };
        const cost = EURulesData.ARMY.RECRUIT_MP;
        if (mat.monarch.mil < cost) return { ok: false, reason: `нужна ${cost} военная власть` };
        if (bridge) {
            const slotNow = cmd.type ? army.units.find(u => u.type === cmd.type) : null;
            const load = cmd.type
                ? Math.min(Math.max(1, (cmd.count | 0) || 1), slotNow ? slotNow.count : 0)
                : countUnits(army.units);
            if (load > bridge.capacity) {
                return { ok: false, reason: `мост через море несёт ${bridge.capacity} отрядов, а не ${load}` };
            }
        }

        let moved;
        if (cmd.type) {
            const slot = army.units.find(u => u.type === cmd.type);
            if (!slot) return { ok: false, reason: 'такого отряда там нет' };
            const count = Math.max(1, Math.min(cmd.count | 0 || 1, slot.count));
            takeUnits(mat, from, slot.type, count, slot.mercenary);
            addUnits(mat, to, slot.type, count, slot.mercenary);
            moved = count;
        } else {
            moved = moveArmy(mat, from, to);
        }
        mat.monarch.mil -= cost;
        mat.hasTakenTurn = true;

        const battle = startBattle(state, to, ctx.seat, from);
        if (battle) {
            return { ok: true, battle, log: { kind: 'move', data: {
                seat: ctx.seat, from, to, units: moved, mp: cost, battle: true, strength: battle.strength } } };
        }
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'move', data: {
            seat: ctx.seat, from, to, units: moved, mp: cost, battle: false, next: turned.data.seat } } };
    },
});

/**
 * Start a Battle in an Area where two sides have Units (§9.6 step 1). The
 * attacker is the Active Player; the defender is whoever was already there,
 * and when several Realms hold the Area, the one with the most Units defends.
 */
function startBattle(state, where, attackerSeat, from) {
    const rivals = Object.keys(state.mats).map(Number)
        .filter(s => s !== attackerSeat && unitsIn(state, s, where) > 0)
        .sort((a, b) => unitsIn(state, b, where) - unitsIn(state, a, where));
    if (!rivals.length) return null;
    // §9c: Ships in Trade Protection slots must vacate them to fight a Naval Battle.
    if (state.protection) delete state.protection[where];
    const defenderSeat = rivals[0];
    const battle = {
        id: 'battle-' + ((state.battleSeq || 0) + 1),
        where, open: true, round: 1,
        attacker: attackerSeat, defender: defenderSeat, from: from || null,
        strength: { [attackerSeat]: unitsIn(state, attackerSeat, where), [defenderSeat]: unitsIn(state, defenderSeat, where) },
        dice: null, wounds: {}, retreated: [],
    };
    state.battleSeq = (state.battleSeq || 0) + 1;
    state.battles = (state.battles || []).concat([battle]);
    state.pending = { kind: 'battle', seat: attackerSeat, where };
    return battle;
}

/**
 * Fight — one Round of Battle (§9.6 steps 2-4): both sides roll at once, then
 * casualties come off. The attacker rolls; the dice of both sides are public.
 *   {where, dice, dieKind} — `dice` adds Battle Dice of a Battle Action or a
 *   General; `dieKind` is the kind of those dice (infantry, cavalry, artillery).
 */
EURules.add('fight', {
    hint: 'бросить кубики боя: попадания за обе стороны',
    fields: { where: 'string?', dice: 'int?', dieKind: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const battle = battleAt(state, cmd.where || null);
        if (!battle) return { ok: false, reason: 'боя здесь нет' };
        if (battle.attacker !== ctx.seat) return { ok: false, reason: 'кубики бросает нападающий' };
        // An NPR's force is Infantry on the Battle itself (§13.4): it is read from
        // the Battle, every other side from its mat.
        const nprSide = battle.defender < 0;
        const atkArmy = armyAt(state.mats[battle.attacker], battle.where);
        const paper = nprSide ? sideUnits(state, battle, -1) : 0;
        // A sea Battle (§13.4 "NPRs defending Sea Zones") is fought by Light Ships,
        // which hit on the Artillery result exactly as any other Ship does (§9.9);
        // a land Battle keeps the NPR's Infantry.
        const nprUnit = battle.sea ? 'lightShip' : 'infantry';
        const defArmy = nprSide
            ? (paper ? { where: battle.where, units: [{ type: nprUnit, count: paper, mercenary: false }] } : null)
            : armyAt(state.mats[battle.defender], battle.where);
        if (!atkArmy || !defArmy) return finishBattle(state, battle, null, null);

        const sea = battle.sea
            ? true
            : atkArmy.units.every(u => EURulesData.ARMY.SEA.includes(u.type));
        // §09a: a General with Battle Dice on its banner adds them, one Leader per
        // side. A Battle Action's own dice come on top, capped by the printed limit.
        if (cmd.dieKind && !Object.prototype.hasOwnProperty.call(EURulesData.WAR.DIE, cmd.dieKind)) {
            return { ok: false, reason: 'такого вида кубов нет' };
        }
        const atkExtra = extraDieKinds(cmd.dice, cmd.dieKind, state.mats[battle.attacker], sea);
        // An NPR's Leader comes from the Military deck (§13.4), not from a mat.
        const defMat = nprSide ? (battle.nprLeader ? { general: battle.nprLeader } : null) : state.mats[battle.defender];
        const defExtra = extraDieKinds(0, null, defMat, sea);
        const atk = rollSide(state, atkArmy.units, atkExtra, sea);
        const def = rollSide(state, defArmy.units, defExtra, sea);
        const atkHits = atk.total + (sea ? navalHits(atkArmy.units) : 0);
        const defHits = def.total + (sea ? navalHits(defArmy.units) : 0);
        const hitSide = (seat, count) => (sea
            ? applyShipCasualties(state, state.mats[seat], battle.where, count)
            : applyCasualties(state, state.mats[seat], battle.where, count));
        const atkLoss = hitSide(battle.attacker, defHits);
        // Hits on an NPR kill its paper Infantry: there is no mat to take them from.
        const defLoss = nprSide
            ? { removed: Math.min(atkHits, paper), exhausted: 0, sunk: 0, types: [] }
            : hitSide(battle.defender, atkHits);
        if (nprSide) battle.nprHits = (battle.nprHits || 0) + defLoss.removed;

        battle.dice = { attacker: atk, defender: def, atkHits, defHits, sea };
        battle.round += 1;

        // A wounded General (§9.7 step 5): a token per 2 double results, and only
        // when that side also lost a Unit.
        for (const [seat, mine, loss] of [[battle.attacker, atk, atkLoss.removed], [battle.defender, def, defLoss.removed]]) {
            const leader = state.mats[seat] && state.mats[seat].general;
            const tokens = Math.floor(mine.doubles / EURulesData.WAR.WOUNDS_PER_DOUBLE);
            if (tokens && leader && loss > 0) {
                leader.illHealth = (leader.illHealth || 0) + tokens;
                battle.wounds[seat] = leader.illHealth;
            }
        }

        // §13.4 "Beyond the first Round of Battle": an NPR with fewer Units than
        // its Enemy Retreats, and every one of its Units leaves the board. The
        // Battle is then closed as a Retreat, not as a victory by elimination.
        if (nprSide && battle.npr && sideUnits(state, battle, -1) > 0 && sideUnits(state, battle, battle.attacker) > 0) {
            const step = nprRetreats(state, battle);
            if (step.retreat) {
                const end = finishBattle(state, battle, atk, def, { retreated: true });
                end.log.data.nprRetreat = step.why;
                end.log.data.atkHits = atkHits;
                end.log.data.defHits = defHits;
                end.log.data.atkLoss = atkLoss.removed;
                end.log.data.defLoss = defLoss.removed;
                return { ok: true, dice: battle.dice, log: end.log };
            }
        }

        // §9c step 5B: when the Enemy's Ships are all gone, the winner captures one
        // of them for each double Infantry rolled in this last Round, out of the
        // Ships sunk in it. The Enemy decides which ones go (here: in order).
        if (sea && !nprSide && sideUnits(state, battle, battle.defender) === 0
            && sideUnits(state, battle, battle.attacker) > 0) {
            const sunk = /** @type {any} */ (defLoss).types || [];
            const taken = Math.min(atk.doubles, sunk.length);
            for (let i = 0; i < taken; i++) addUnits(state.mats[battle.attacker], battle.where, sunk[i], 1, false);
            battle.captured = taken;
        }

        // Step 6: a side with nothing left cannot continue, so the Battle closes.
        if (sideUnits(state, battle, battle.attacker) === 0
            || sideUnits(state, battle, battle.defender) === 0) {
            const end = finishBattle(state, battle, atk, def);
            // The Battle is over, so its closing line carries what it cost: the
            // last round of casualties is still this Turn's answer (§9.7 step 6).
            end.log.data.atkHits = atkHits;
            end.log.data.defHits = defHits;
            end.log.data.atkLoss = atkLoss.removed;
            end.log.data.defLoss = defLoss.removed;
            return { ok: true, dice: battle.dice, log: end.log };
        }
        state.pending = { kind: 'battle', seat: battle.attacker, where: battle.where };
        return { ok: true, dice: battle.dice, log: { kind: 'fight', data: {
            where: battle.where, round: battle.round - 1, attacker: battle.attacker,
            atk: atkHits, def: defHits, atkLoss: atkLoss.removed, defLoss: defLoss.removed, next: null } } };
    },
});

/**
 * Retreat — §9.6 step 6, §9.7: a side quits the Battle and loses 1 more Unit as
 * a Casualty; its Units go to the Area they came from (or the one it names).
 */
EURules.add('retreat', {
    hint: 'отступить из боя: потерять ещё один отряд и уйти в соседнюю область',
    fields: { where: 'string', to: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const battle = battleAt(state, cmd.where || null);
        if (!battle) return { ok: false, reason: 'боя здесь нет' };
        if (battle.attacker !== ctx.seat && battle.defender !== ctx.seat) {
            return { ok: false, reason: 'вы не в этом бою' };
        }
        const mat = gate.mat;
        if (!armyAt(mat, battle.where)) return { ok: false, reason: 'ваших войск в этой области нет' };
        const seaWhere = !!zoneOfKey(battle.where);
        const to = cmd.to || battle.from;
        if (seaWhere) {
            // §9c step 6: Ships retreat only into an adjacent non-Hostile Sea Zone
            // or an adjacent Friendly Port.
            const port = portOfKey(state, to);
            const ok = port
                ? friendlyPort(state, mat, port) && spaceNeighbours(state, battle.where).includes(to)
                : !!to && spaceNeighbours(state, battle.where).includes(to) && !hostileZone(state, ctx.seat, to);
            if (!ok) return { ok: false, reason: 'отступить можно в соседнее не враждебное море или в свой порт' };
        }
        // One Unit is lost whatever happens (§9.6); a Regular one goes to Exhausted.
        if (seaWhere) applyShipCasualties(state, mat, battle.where, EURulesData.WAR.RETREAT_LOSS);
        else applyCasualties(state, mat, battle.where, EURulesData.WAR.RETREAT_LOSS);
        if (to && armyAt(mat, battle.where)) moveArmy(mat, battle.where, to);
        battle.retreated = (battle.retreated || []).concat([ctx.seat]);

        // With one side gone the Battle is over and the side that stays wins.
        if (sideUnits(state, battle, battle.attacker) === 0
            || sideUnits(state, battle, battle.defender) === 0) {
            // The last dice of the Battle are the ones printed on it, not this Turn's.
            const end = finishBattle(state, battle, battle.dice, battle.dice);
            return { ok: true, log: end.log };
        }
        return { ok: true, log: { kind: 'retreat', data: {
            seat: ctx.seat, where: battle.where, to: to || null } } };
    },
});

// ---------------------------------------------------------------------------
//  V-Naval — the sea: rules/05 (Naval Activation, Undock, Naval Transport),
//  09b (Naval Movement, Ships in Port, Naval Bridge, Trade Protection slots),
//  09c §9.9 (Naval Battle), 12.3 (Ships in Trade), 16b (Lost at Sea).
//  A Ship is a Unit of an Army whose `where` is a Sea Zone name, or the key of a
//  Port (`port:<Province>`) when it lies in harbour. Every rule reads the map
//  through the few functions below, so no rule keeps its own copy of the sea.
// ---------------------------------------------------------------------------

const PORT_KEY = 'port:';
const isPortKey = key => typeof key === 'string' && key.indexOf(PORT_KEY) === 0;
const portKeyOf = port => PORT_KEY + port.province;

/** The Port record a key names, or null. */
function portOfKey(state, key) {
    return isPortKey(key) ? EUGeography.port(key.slice(PORT_KEY.length), state) : null;
}

/** The Sea Zone name a key names, or null (a Port is not a Sea Zone). */
function zoneOfKey(key) {
    if (!key || isPortKey(key)) return null;
    const zone = EUGeography.sea(key);
    return zone ? zone.name : null;
}

/** The key of a space a command named: a Sea Zone, or a Port by its Province. */
function spaceKeyOf(state, raw) {
    if (!raw) return null;
    if (isPortKey(raw)) return portOfKey(state, raw) ? raw : null;
    const zone = zoneOfKey(raw);
    if (zone) return zone;
    const port = EUGeography.port(raw, state);
    return port ? portKeyOf(port) : null;
}

/** Every Port record of the year. */
function portList(state) {
    return Object.values(EUGeography.snapshot(state).ports || {});
}

/** The Ports that face a Sea Zone. */
function portsFacing(state, zone) {
    return portList(state).filter(p => (p.seas || []).includes(zone));
}

/**
 * Regular and Allied Land Units standing in one Area (§9.2: MC limits how many
 * a Recruit Units Action may place there). Mercenaries are counted out.
 * @returns {number}
 */
function landUnitsIn(mat, area) {
    const army = armyAt(mat, area);
    if (!army) return 0;
    return army.units.reduce((n, u) => n + (EURulesData.ARMY.LAND.includes(u.type) && !u.mercenary
        ? u.count : 0), 0);
}

/** Ships of one Army (a Sea Zone or a Port): of one kind, or any kind when null. */
function shipCount(mat, key, kind) {
    const army = mat ? armyAt(mat, key) : null;
    if (!army) return 0;
    return army.units.reduce((n, u) => n + (EURulesData.ARMY.SEA.includes(u.type)
        && (!kind || u.type === kind) ? u.count : 0), 0);
}

/**
 * Tax Value the Realm holds across a list of Areas and Provinces ("in any of A, B",
 * "among Kazan, or any Provinces in SARATOV"). An Area token counts all its Provinces;
 * a Province token counts itself; each Province counts once. Null if a name is unread.
 */
function taxValueIn(state, mat, text, withVassals) {
    const tokens = missionList(text).map(t => t.replace(/^any\s+(?:Provinces\s+in\s+)?/i, '').trim()).filter(Boolean);
    if (!tokens.length) return null;
    const names = new Set();
    for (const token of tokens) {
        const area = EUGeography.areaName(token, state);
        if (area) { areaProvinces(state, area).forEach(n => names.add(n)); continue; }
        const province = EUGeography.provinceName(token, state);
        if (province) { names.add(province); continue; }
        return null;
    }
    const owned = ownedProvinceNames(mat, withVassals);
    const snapshot = EUGeography.snapshot(state);
    let total = 0;
    for (const n of names) if (owned.has(n)) total += Number(snapshot.provinces[n].tax) || 0;
    return total;
}

/** Owned Provinces with a Port, in the listed Areas (or any Province when the list is null). */
function ownedPortCount(state, mat, areaText, withVassals) {
    const owned = ownedProvinceNames(mat, withVassals);
    const snapshot = EUGeography.snapshot(state);
    let names;
    if (areaText === null) names = Object.keys(snapshot.provinces);
    else {
        const target = missionTargets(state, areaText, 'areas');
        if (!target) return null;
        names = target.areas.flatMap(name => areaProvinces(state, name));
    }
    return names.filter(n => owned.has(n) && (snapshot.provinces[n].ports || []).length > 0).length;
}

/**
 * Distinct owned Provinces across a mixed list: an Area token counts its Provinces, a
 * Province token counts itself, a Territory token counts 1 when a Colony stands in it.
 * "any 2+ of Kazan, Volga, or any Provinces in SARATOV" counts the owned ones among all.
 */
function countDistinctOwned(state, mat, text, withVassals) {
    const tokens = missionList(text).map(t => t.replace(/^any\s+(?:Provinces\s+in\s+)?/i, '').trim()).filter(Boolean);
    if (!tokens.length) return null;
    const names = new Set();
    const territories = new Set();
    for (const token of tokens) {
        const area = EUGeography.areaName(token, state);
        if (area && EUColonies.territoryNumber(area, state) !== null) { territories.add(EUColonies.upper(area)); continue; }
        if (area) { areaProvinces(state, area).forEach(n => names.add(n)); continue; }
        const province = EUGeography.provinceName(token, state);
        if (province) { names.add(province); continue; }
        return null;
    }
    const owned = ownedProvinceNames(mat, withVassals);
    const held = ownedTerritoryNames(mat);
    return [...names].filter(n => owned.has(n)).length + [...territories].filter(t => held.has(t)).length;
}

/** Influence the Realm holds in one Area (imperial Influence included: it sits in mat.influence).
 * The setup cards print an Area in lower case; the map prints it in capitals, so the compare ignores case. */
function influenceIn(mat, areaName) {
    return (mat.influence || []).filter(t => String(t.area).toUpperCase() === EUColonies.upper(areaName))
        .reduce((n, t) => n + (Number(t.value) || 0), 0);
}

/** The Realm has the most Influence in the Area: at least 1, and more than every other Realm at the table. */
function hasMostInfluence(state, mat, areaName) {
    const mine = influenceIn(mat, areaName);
    if (mine < 1) return false;
    return Object.values(state.mats || {}).every(o => !o || o === mat || influenceIn(o, areaName) < mine);
}

/** "either X or Y": all Provinces of one of the Areas (not of every one). */
function anyAreaAllOwned(state, mat, text, withVassals) {
    const target = missionTargets(state, text, 'areas');
    if (!target) return null;
    return target.areas.some(a => allOwned(state, mat, a, withVassals, 'areas') === true);
}

/** The Areas where the Realm holds a Town or a Vassal (§04 G: "their Areas"), canonical names. */
function realmAreas(state, mat) {
    const names = new Set();
    for (const t of [...(mat.towns || []), ...(mat.vassals || [])]) {
        const a = t && t.area && EUGeography.areaName(t.area, state);
        if (a) names.add(a);
    }
    return [...names];
}

/** The faith an Area was printed with on the board (its starting faith, §15.3). */
function printedFaith(state, areaName) {
    const area = EUGeography.snapshot(state).areas.find(a => a.name === areaName);
    return area ? (area.religion || null) : null;
}

/** Towns of the Realm (not Vassals) in the listed Areas that are Large. */
function largeTownsIn(mat, areaNames) {
    const keys = new Set(areaNames.map(a => EUColonies.upper(a)));
    return (mat.towns || []).filter(t => t.size === 'large' && keys.has(EUColonies.upper(t.area))).length;
}

/** Are the Areas one land-connected group (§02 Adjacency: they share borders)? */
function connectedByLand(areaNames) {
    if (areaNames.length <= 1) return true;
    const adj = EUGeography.adjacency();
    const neighbours = a => {
        const key = Object.keys(adj).find(k => EUColonies.upper(k) === EUColonies.upper(a));
        return new Set((key ? adj[key] : []).map(n => EUColonies.upper(n)));
    };
    const want = new Set(areaNames.map(a => EUColonies.upper(a)));
    const seen = new Set([EUColonies.upper(areaNames[0])]);
    const queue = [areaNames[0]];
    while (queue.length) {
        const here = queue.shift();
        for (const n of neighbours(here)) {
            if (want.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
        }
    }
    return seen.size === want.size;
}

/** Any Rebel Units or Rebel Towns in one Area, of any Realm at the table (§14). */
function rebelsInArea(state, areaName) {
    const key = EUColonies.upper(areaName);
    return Object.values(state.mats || {}).some(o => o && (
        EURebels.rebelUnits(o, areaName) > 0
        || EURebels.provinces(o).some(p => p.rebel && p.area && EUColonies.upper(p.area) === key)));
}

/** Any Rebel Units or Rebel Towns in the Realm's own mat (§14). */
function rebelsInOwnRealm(mat) {
    const units = (mat.rebelUnits || []).reduce((n, u) => n + (u.count || 0), 0);
    return units > 0 || EURebels.provinces(mat).some(p => p.rebel);
}

/**
 * Owned Provinces adjacent to the listed Areas (§02 Adjacency): a Province in an Area is
 * adjacent to that Area and to every Area that shares a land border with it.
 */
function countAdjacentOwned(state, mat, areaText, withVassals) {
    const target = missionTargets(state, areaText, 'areas');
    if (!target) return null;
    const adj = EUGeography.adjacency();
    const region = new Set();
    for (const area of target.areas) {
        region.add(EUColonies.upper(area));
        const key = Object.keys(adj).find(k => EUColonies.upper(k) === EUColonies.upper(area));
        for (const n of (key ? adj[key] : [])) region.add(EUColonies.upper(n));
    }
    const owned = ownedProvinceNames(mat, withVassals);
    const snapshot = EUGeography.snapshot(state);
    return [...owned].filter(n => snapshot.provinces[n] && region.has(EUColonies.upper(snapshot.provinces[n].area))).length;
}

/** The Realm's seat key in state.mats (the table keys mats by seat). */
function seatOf(state, mat) {
    return Object.keys(state.mats || {}).find(k => state.mats[k] === mat);
}

/** Trade Protection slots the Realm occupies, per Sea Zone, with the Trade Nodes next to each (§09b). */
function occupiedSlots(state, mat) {
    const seat = seatOf(state, mat);
    if (seat === undefined) return [];
    const out = [];
    for (const [zone, row] of Object.entries(state.protection || {})) {
        const count = Number(row && row[seat]) || 0;
        if (count > 0) out.push({ zone, count, nodes: (EUGeography.sea(zone) || {}).nodes || [] });
    }
    return out;
}

/** Sea Zones where the Realm has Light Ships at sea, with the Trade Nodes next to each. */
function lightShipZones(mat) {
    const out = [];
    for (const army of mat.armies || []) {
        const light = (army.units || []).reduce((n, u) => n + (u.type === 'lightShip' ? u.count : 0), 0);
        const zone = light > 0 && EUGeography.sea(army.where);
        if (zone) out.push({ zone: zone.name, nodes: zone.nodes || [] });
    }
    return out;
}

/** Distinct Trade Nodes next to a list of Sea Zones. */
function distinctNodes(zones) {
    return new Set(zones.flatMap(z => z.nodes)).size;
}

/**
 * Trade Protection slots the Realm occupies in Sea Zones next to a named Trade Node.
 * Null when no Sea Zone of this build lists that node: it cannot be read (§02).
 */
function occupiedAdjacentTo(state, mat, nodeName) {
    const key = EUColonies.upper(nodeName);
    const listsNode = z => (z.nodes || []).some(n => EUColonies.upper(n) === key);
    if (!EUGeography.book().seas.zones.some(listsNode)) return null;
    return occupiedSlots(state, mat).filter(listsNode).reduce((n, z) => n + z.count, 0);
}

/** Provinces the Realm Occupies: an Occupation token of its own on another Realm's Town (§05 Suppress). */
function occupiedBy(state, mat) {
    return EUSiege.provinces(state).filter(p => p.occupiedBy && p.occupiedBy.realm === mat.id).map(p => p.name);
}

/** Ships of one kind the Realm holds, in every Army and Fleet (mission checks). */
function fleetCount(mat, kind) {
    return (mat.armies || []).reduce((n, a) => n + (a.units || [])
        .reduce((k, u) => k + (u.type === kind ? u.count : 0), 0), 0);
}

/** A Port is Friendly when the Realm holds its Town and its Area is on the table. */
function friendlyPort(state, mat, port) {
    if (!mat || !port || !townOf(mat, port.province)) return false;
    return !EURules.isOffLimits(state, port.area);
}

/** How many Ships the Port of a Town may hold: 2, or 6 in a Large Port (one Fleet). */
function portRoom(mat, port) {
    const town = mat && port ? townOf(mat, port.province) : null;
    return town && town.size === 'large' ? EURulesData.ARMY.PORT_SHIPS_LARGE : EURulesData.ARMY.PORT_SHIPS;
}

/**
 * The Ports this Realm holds, as space keys (a Port is keyed by its Province). A
 * Port is the Realm's when its Town stands on the mat and an off-limits Area does
 * not withdraw it — the same test `friendlyPort` makes for a destination.
 * @returns {string[]}
 */
EURules.portsOf = function portsOf(state, mat) {
    if (!mat) return [];
    return portList(state)
        .filter(p => friendlyPort(state, mat, p))
        .map(p => portKeyOf(p));
};

/** A Sea Zone holds Ships of another Realm, or faces a Port of an NPR at War with the seat. */
function hostileZone(state, seat, zone) {
    for (const [key, mat] of Object.entries(state.mats || {})) {
        if (!mat || Number(key) === seat) continue;
        if (shipCount(mat, zone, null) > 0) return true;
    }
    return nprHostileZone(state, seat, zone);
}

/** A Sea Zone that faces a Port held by an NPR at War with the seat (§9c). */
function nprHostileZone(state, seat, zone) {
    const me = state.mats[seat];
    if (!me) return false;
    return portsFacing(state, zone).some(port => {
        const holder = EUNpr.holderOf(port.province);
        return !!holder && EUNpr.isNpr(state, holder) && !!warBetween(state, me.id, holder);
    });
}

/** The spaces next to a space: a Port's Sea Zones, or a Sea Zone's neighbours and Ports. */
function spaceNeighbours(state, key) {
    const port = portOfKey(state, key);
    if (port) return (port.seas || []).slice();
    const zone = zoneOfKey(key);
    if (!zone) return [];
    return EUGeography.seaNeighbours(zone).concat(portsFacing(state, zone).map(portKeyOf));
}

/**
 * A route of at most NAVAL.RANGE spaces for one Realm's Ships (§9b): they may
 * not pass a Hostile Sea Zone or an enemy Port, and may end in a Hostile Sea
 * Zone only as a Naval Battle. Returns the spaces entered, last one `to`, or null.
 */
function navalRoute(state, seat, mat, from, to) {
    let frontier = [[from]];
    for (let step = 0; step < EURulesData.NAVAL.RANGE; step++) {
        const next = [];
        for (const path of frontier) {
            for (const n of spaceNeighbours(state, path[path.length - 1])) {
                if (path.includes(n)) continue;
                const port = portOfKey(state, n);
                if (port) {
                    if (!friendlyPort(state, mat, port)) continue;
                } else if (n !== to && hostileZone(state, seat, n)) {
                    continue;
                }
                const route = path.concat([n]);
                if (n === to) return route.slice(1);
                next.push(route);
            }
        }
        frontier = next;
    }
    return null;
}

/**
 * Naval Transport (rules/05, 09b): Land Units cross Sea Zones along an unbroken
 * chain of this Realm's Ships, as if the two Areas were next to each other.
 * Each Ship in the chain carries BRIDGE_PER_SHIP Land Units. Returns the chain
 * and its capacity (the weakest Zone decides), or null when no chain joins them.
 */
function navalBridge(state, seat, mat, fromArea, toArea) {
    const usable = zone => shipCount(mat, zone, null) > 0 && !hostileZone(state, seat, zone);
    const ports = area => portList(state).filter(p => p.area === area);
    const ends = new Set(ports(toArea).flatMap(p => p.seas || []));
    const starts = [];
    for (const p of ports(fromArea)) {
        for (const z of p.seas || []) if (usable(z) && !starts.some(s => s[0] === z)) starts.push([z]);
    }
    const seen = new Set();
    let frontier = starts;
    while (frontier.length) {
        const path = frontier.shift();
        const last = path[path.length - 1];
        if (ends.has(last)) {
            const weakest = Math.min(...path.map(z => shipCount(mat, z, null)));
            return { zones: path, capacity: weakest * EURulesData.NAVAL.BRIDGE_PER_SHIP };
        }
        if (seen.has(last)) continue;
        seen.add(last);
        for (const n of EUGeography.seaNeighbours(last)) {
            if (!seen.has(n) && !path.includes(n) && usable(n)) frontier.push(path.concat([n]));
        }
    }
    return null;
}

/** Move `count` Ships of a type between two spaces and keep the damage on them (§9c). */
function moveShips(mat, from, to, type, count) {
    const army = armyAt(mat, from);
    const slot = army && army.units.find(u => u.type === type && !u.mercenary);
    const hurt = slot ? Math.min(slot.hurt || 0, count) : 0;
    const moved = takeUnits(mat, from, type, count, false);
    if (!moved) return 0;
    addUnits(mat, to, type, moved, false);
    if (hurt) {
        const dest = armyAt(mat, to).units.find(u => u.type === type && !u.mercenary);
        if (dest) dest.hurt = (dest.hurt || 0) + Math.min(hurt, moved);
    }
    return moved;
}

/**
 * §4.4 A3 "Recall Ships at sea": at no Military Power cost, the Ships in a Sea
 * Zone come into a Friendly Port whose Zone they already stand in — the first
 * step of their normal Movement, so the printed reach is kept. Ships are only
 * recalled when doing so saves Upkeep (a Port is free, §4.4 B), and a Port that
 * is full stays as it is: the print gives no right to overfill it.
 * Returns the Port keys that took Ships, in the printed order of Ports.
 */
function recallShips(state, mat, only) {
    const ports = [];
    let count = 0;
    for (const army of (mat.armies || []).slice()) {
        if (isPortKey(army.where)) continue;
        const here = zoneOfKey(army.where);
        if (!here) continue;
        if (only && here !== only) continue;
        const ships = (army.units || []).filter(u => EURulesData.ARMY.SEA.includes(u.type) && u.count > 0);
        if (!ships.length) continue;
        const port = portList(state).find(p => (p.seas || []).includes(here) && friendlyPort(state, mat, p));
        if (!port) continue;
        const key = portKeyOf(port);
        let room = portRoom(mat, port) - shipCount(mat, key, null);
        if (room <= 0) continue;
        for (const u of ships) {
            const moved = room > 0 ? moveShips(mat, here, key, u.type, Math.min(u.count, room)) : 0;
            if (moved) { count += moved; room -= moved; if (!ports.includes(key)) ports.push(key); }
        }
    }
    return { count, ports };
}

/** Heavy Ships in a Port are repaired when they end a Turn or Round there (§9b). */
function repairShips(mat, where) {
    const army = mat ? armyAt(mat, where) : null;
    if (army) for (const u of army.units) if (u.hurt) u.hurt = 0;
}

/**
 * Casualties among Ships (§9c step 4): hits go to Light Ships and Galleys first;
 * a Heavy Ship takes a hit and lies on its side, and the next one sinks it.
 * `removed` counts hits taken; `types` lists the Ships sunk, in order.
 */
function applyShipCasualties(state, mat, where, count) {
    let left = count;
    let sunk = 0;
    const types = [];
    for (const kind of ['lightShip', 'galley']) {
        const gone = left > 0 ? takeUnits(mat, where, kind, left, false) : 0;
        left -= gone;
        sunk += gone;
        for (let i = 0; i < gone; i++) types.push(kind);
    }
    while (left > 0) {
        const army = armyAt(mat, where);
        const slot = army && army.units.find(u => u.type === 'heavyShip');
        if (!slot) break;
        if (slot.count - (slot.hurt || 0) > 0) {
            slot.hurt = (slot.hurt || 0) + 1;
            left--;
            continue;
        }
        slot.hurt = Math.max(0, (slot.hurt || 0) - 1);
        const gone = takeUnits(mat, where, 'heavyShip', 1, false);
        left -= gone;
        sunk += gone;
        types.push('heavyShip');
    }
    return { removed: count - left, sunk, exhausted: 0, types };
}

/** Light Ships a Realm has on the Trade Protection slots of one Sea Zone. */
function slotsOf(state, zone, seat) {
    const row = (state.protection || {})[zone] || {};
    return row[seat] | 0;
}

/** Trade Protection slots taken in one Sea Zone by every Realm. */
function slotsTaken(state, zone) {
    const row = (state.protection || {})[zone] || {};
    return Object.values(row).reduce((n, c) => n + (c | 0), 0);
}

/** Set a Realm's Light Ships on the slots of a Sea Zone (0 frees them). */
function setSlots(state, zone, seat, count) {
    state.protection = state.protection || {};
    const row = state.protection[zone] || {};
    if (count > 0) row[seat] = count;
    else delete row[seat];
    if (Object.keys(row).length) state.protection[zone] = row;
    else delete state.protection[zone];
}

/** A Light Ship that leaves its Sea Zone frees its slot (§9b). */
function syncSlots(state, zone, seat) {
    const mat = state.mats[seat];
    const light = mat ? shipCount(mat, zone, 'lightShip') : 0;
    if (slotsOf(state, zone, seat) > light) setSlots(state, zone, seat, light);
}

/**
 * Naval Activation — rules/05 Activate Units, §9b Naval Movement: 1 Military
 * Power, then Ships move up to NAVAL.RANGE spaces to one destination (a Sea
 * Zone or a Friendly Port). A Hostile Sea Zone is a Naval Battle at once. Ships
 * that end in a non-Hostile Sea Zone may occupy Trade Protection slots (`slots`).
 * Undock is the same action from a Port, so it needs no command of its own.
 *   {to, lines: [{from, type, count}], slots?}
 */
EURules.add('naval', {
    hint: 'морская активация: корабли до двух пространств к морю или порту (1 военная власть)',
    // "lines" is a default, not a demand: with none given, one line is the whole
    // garrison of the nearest Friendly Port that can reach `to` — the Action still
    // names WHERE the Ships go, and the panel's own list fills `lines` when it has
    // one. A caller that sends `lines` gets exactly that.
    fields: { to: 'string', lines: 'array?', slots: 'int?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const toKey = spaceKeyOf(state, cmd.to);
        if (!toKey) return { ok: false, reason: 'такого моря или порта нет' };
        const toPort = portOfKey(state, toKey);
        if (toPort && !friendlyPort(state, mat, toPort)) {
            return { ok: false, reason: 'порт не ваш: в чужой порт корабли не входят' };
        }
        const toZone = toPort ? null : toKey;
        // §13.4 "NPRs defending Sea Zones": sailing into a Zone an Enemy NPR's
        // Ports face is a Naval Battle. When there are no hostile Ships in the
        // Zone already, the fight is opened here and its dice are rolled as any
        // other; `hostileZoneShips` is the rule's own exception.
        if (toZone && nprHostileZone(state, ctx.seat, toZone) && !hostileZoneShips(state, ctx.seat, toZone)) {
            const foes = nprSeaDefences(state, toZone, ctx.seat);
            if (!foes.length) {
                return { ok: false, reason: 'там стоят порты державы без игрока, с которой нет войны' };
            }
            cmd.engage = foes[0];
        }
        const cost = EURulesData.NAVAL.ACTIVATION_MP;
        if (mat.monarch.mil < cost) return { ok: false, reason: `нужна ${cost} военная власть` };
        let lines = Array.isArray(cmd.lines) && cmd.lines.length ? cmd.lines : null;
        if (!lines) {
            // Ships stand either in a Port of this Realm or already at Sea (a Fleet
            // that sailed last turn): both are places the Action may start from. The
            // nearest one with Ships wins; ties go to the stronger Fleet.
            const froms = [];
            for (const where of EURules.portsOf(state, mat)) froms.push(where);
            for (const army of mat.armies || []) {
                const key = spaceKeyOf(state, army.where);
                if (key && shipCount(mat, key, null) > 0) froms.push(key);
            }
            const viable = [...new Set(froms)].filter(place => place !== toKey
                && shipCount(mat, place, null) > 0
                && navalRoute(state, ctx.seat, mat, place, toKey));
            viable.sort((a, b) => shipCount(mat, b, null) - shipCount(mat, a, null)
                || String(a).localeCompare(String(b)));
            if (!viable.length) {
                return { ok: false, reason: 'корабли есть, но до этого места им не дойти за один ход' };
            }
            const from = viable[0];
            lines = [];
            for (const type of EURulesData.ARMY.SEA) {
                const count = shipCount(mat, from, type);
                if (count > 0) lines.push({ from, type, count });
            }
        }

        // Plan every line before a single Ship moves: a refusal changes nothing.
        const planned = [];
        const taken = {};
        for (const line of lines) {
            const type = line && line.type;
            if (!EURulesData.ARMY.SEA.includes(type)) return { ok: false, reason: 'это не корабль' };
            const count = Math.max(1, (line.count | 0) || 1);
            const from = spaceKeyOf(state, line.from);
            if (!from) return { ok: false, reason: 'такого места отплытия нет' };
            if (from === toKey) return { ok: false, reason: 'корабли уже там' };
            const tag = from + '|' + type;
            taken[tag] = (taken[tag] || 0) + count;
            if (taken[tag] > shipCount(mat, from, type)) {
                return { ok: false, reason: `в этом месте нет столько кораблей: ${type}` };
            }
            const route = navalRoute(state, ctx.seat, mat, from, toKey);
            if (!route) return { ok: false, reason: 'путь длиннее двух пространств, через враждебное море или не найден' };
            planned.push({ from, type, count });
        }
        const arriving = planned.reduce((n, p) => n + p.count, 0);
        if (toPort && shipCount(mat, toKey, null) + arriving > portRoom(mat, toPort)) {
            return { ok: false, reason: `в порту помещается ${portRoom(mat, toPort)} кораблей` };
        }

        const battleAtSea = !!toZone && hostileZoneShips(state, ctx.seat, toZone);
        const slots = cmd.slots | 0;
        if (slots) {
            if (toPort) return { ok: false, reason: 'торговый слот — в море, а не в порту' };
            if (battleAtSea) return { ok: false, reason: 'на торговые слоты не встают в морском бою' };
            const light = planned.filter(p => p.type === 'lightShip').reduce((n, p) => n + p.count, 0);
            if (slots > light) return { ok: false, reason: 'на торговые слоты встают только лёгкие корабли' };
            const zone = EUGeography.sea(toZone);
            const free = (zone && zone.slots ? zone.slots : 0) - slotsTaken(state, toZone);
            if (slots > free) return { ok: false, reason: `свободных торговых слотов: ${Math.max(0, free)}` };
        }

        for (const p of planned) {
            moveShips(mat, p.from, toKey, p.type, p.count);
            if (!isPortKey(p.from)) syncSlots(state, p.from, ctx.seat);
        }
        if (toPort) repairShips(mat, toKey);
        if (slots) setSlots(state, toZone, ctx.seat, slots);
        mat.monarch.mil -= cost;
        mat.hasTakenTurn = true;

        const battle = battleAtSea ? startBattle(state, toZone, ctx.seat, planned[0].from) : null;
        if (battle) {
            return { ok: true, battle, log: { kind: 'naval', data: {
                seat: ctx.seat, to: toKey, ships: arriving, mp: cost, battle: true, strength: battle.strength } } };
        }
        // §13.4: the Zone belongs to an Enemy NPR — the Naval Battle opens with the
        // Ships in it, and the Turn stays with the mover until the dice are rolled.
        if (cmd.engage) {
            const foe = cmd.engage;
            const openBattle = {
                id: 'battle-' + ((state.battleSeq || 0) + 1),
                where: toZone, attacker: ctx.seat, defender: -1,
                npr: foe.npr, nprUnits: foe.nc, sea: true, nprHits: 0,
                nprLeader: foe.nc >= EURulesData.NPR.LEADER_MIN_UNITS ? nprLeader(state) : null,
                open: true, round: 1, dice: null, wounds: {}, retreated: [],
            };
            state.battles = (state.battles || []).concat([openBattle]);
            state.battleSeq = (state.battleSeq || 0) + 1;
            state.pending = { kind: 'battle', seat: ctx.seat, where: toZone };
            return { ok: true, log: { kind: 'naval', data: {
                seat: ctx.seat, to: toKey, ships: arriving, mp: cost, battle: true,
                npr: foe.npr, nprShips: foe.nc, strength: { [ctx.seat]: arriving, [-1]: foe.nc } } } };
        }
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'naval', data: {
            seat: ctx.seat, to: toKey, ships: arriving, mp: cost, battle: false, next: turned.data.seat } } };
    },
});

/** Another Realm's Ships in a Sea Zone (a Naval Battle waits there). */
function hostileZoneShips(state, seat, zone) {
    return Object.entries(state.mats || {}).some(([key, mat]) => mat && Number(key) !== seat
        && shipCount(mat, zone, null) > 0);
}

/**
 * §13.4 "NPRs defending Sea Zones": "If there are Ships Hostile to your NPR
 * Enemy already located in the Sea Zone …, no Battle is triggered." These are
 * somebody else's Ships at War with that NPR — not the mover's own Fleet, which
 * is the very thing sailing in.
 * @param {any} state
 * @param {number} seat the mover
 * @param {string} zone
 * @param {string} npr
 * @returns {boolean}
 */
function thirdPartyShipsVs(state, seat, zone, npr) {
    for (const [key, mat] of Object.entries(state.mats || {})) {
        if (!mat || Number(key) === seat) continue;
        if (shipCount(mat, zone, null) <= 0) continue;
        if (state.wars.some(w => !w.ended && ((w.attacker === mat.id && w.defender === npr)
            || (w.defender === mat.id && w.attacker === npr)))) return true;
    }
    return false;
}

/**
 * Cleanup for the sea (rules/04 §4.5 A3, 09b): Heavy Ships are repaired in a
 * Friendly Port; a Port that stopped being Friendly sends its Ships to a
 * non-Hostile Sea Zone, or disbands them when there is none (09b); slots hold
 * only Ships still in their Zone.
 */
function navalCleanup(state) {
    for (const [key, mat] of Object.entries(state.mats || {})) {
        if (!mat) continue;
        const seat = Number(key);
        for (const army of (mat.armies || []).slice()) {
            if (!isPortKey(army.where)) continue;
            const port = portOfKey(state, army.where);
            if (friendlyPort(state, mat, port)) {
                repairShips(mat, army.where);
                continue;
            }
            const zone = ((port && port.seas) || []).find(z => !hostileZone(state, seat, z)) || null;
            for (const u of army.units.filter(x => EURulesData.ARMY.SEA.includes(x.type)).map(x => ({ ...x }))) {
                if (zone) moveShips(mat, army.where, zone, u.type, u.count);
                else takeUnits(mat, army.where, u.type, u.count, false);
            }
        }
        for (const zone of Object.keys(state.protection || {})) syncSlots(state, zone, seat);
    }
}

/**
 * Lost at Sea — rules/16b: each Opponent loses 1 Ship that is in a Sea Zone with
 * no Friendly Port of theirs next to it. A damaged Heavy Ship is lost too, so
 * the removal is taken directly rather than as a hit. Auto-resolution (16b).
 * @returns {Array<{seat:number, where:string, type:string}>}
 */
function applyLostAtSea(state, activeSeat) {
    const out = [];
    for (const [key, mat] of Object.entries(state.mats || {})) {
        const seat = Number(key);
        if (!mat || seat === activeSeat) continue;
        for (const army of (mat.armies || []).slice()) {
            if (isPortKey(army.where) || !shipCount(mat, army.where, null)) continue;
            const nearOwn = portsFacing(state, army.where).some(p => friendlyPort(state, mat, p));
            if (nearOwn) continue;
            const type = ['lightShip', 'galley', 'heavyShip'].find(t => shipCount(mat, army.where, t) > 0);
            takeUnits(mat, army.where, type, 1, false);
            out.push({ seat, where: army.where, type });
            break;
        }
    }
    return out;
}

/** The Realm's Tax Value of its Towns that Rebels or an Enemy occupy (§4.7). */
function lostTaxValue(mat) {
    const towns = mat.towns || [];
    const names = new Set();
    for (const t of towns) if (t.occupiedBy) names.add(String(t.name).toLowerCase());
    for (const row of EURebels.provinces(mat)) {
        if (row.rebel || row.occupied) names.add(String(row.name).toLowerCase());
    }
    let value = 0;
    for (const t of towns) {
        if (names.has(String(t.name).toLowerCase())) value += t.size === 'large' ? 2 : 1;
    }
    return value;
}

/**
 * Final Scoring — rules/04 §4.7. Each Realm adds the printed list to the
 * Prestige it has on the track. The most Prestige wins; ties go to Monarch Power,
 * then Ducats; a tie after that shares the victory.
 * Missions are scored by the player (`scoreMission`) before the end: this build
 * counts Missions in hand whose requirement the table can read (see missionsInHand);
 * the others are listed in `missionsUnchecked` and are not added.
 */
function finalRows(state) {
    const control = EURules.curiaController(state);
    const catholics = catholicRealms(state).length;
    const rows = [];
    for (const [key, mat] of Object.entries(state.mats || {})) {
        if (!mat) continue;
        const tax = EUBudget.taxIncome(mat).ducats;
        const parts = {
            tax,
            cores: (mat.cores || []).length,
            marriages: (mat.marriages || []).length,
            alliances: 2 * (mat.alliances || []).length,
            papal: control.realm === mat.id ? catholics : 0,
            emperor: mat.emperor ? (Number(mat.imperialAuthority) || 0) : 0,
            stability: 2 * (mat.stability || 0),
            occupied: -lostTaxValue(mat),
            interest: -((mat.interest || []).length),
        };
        // §4.7: Missions in hand whose requirement holds count their printed Prestige.
        // Only requirements the table can read from its own state are checked here;
        // the rest are listed as unchecked, never guessed.
        const hand = missionsInHand(state, mat);
        parts.missions = hand.met.reduce((n, m) => n + m.prestige, 0);
        const bonus = Object.values(parts).reduce((n, v) => n + v, 0);
        const monarch = mat.monarch ? (mat.monarch.adm | 0) + (mat.monarch.dip | 0) + (mat.monarch.mil | 0) : 0;
        rows.push({
            seat: Number(key), realm: mat.id, track: mat.prestige || 0, parts,
            missionsUnchecked: hand.unchecked,
            prestige: round1((mat.prestige || 0) + bonus), monarch, ducats: mat.ducats || 0,
        });
    }
    rows.sort((a, b) => b.prestige - a.prestige || b.monarch - a.monarch || b.ducats - a.ducats);
    return rows;
}

/**
 * Missions in hand for the final count (§4.7). A requirement is checked only when
 * its text is one the table can read from state (MISSION_CHECKS): the Prestige is
 * counted if it holds, and a text that is not read goes to `unchecked` — it is never
 * guessed. Province ownership is the Towns a Realm holds plus its Vassalized
 * Provinces (`mat.vassals`); "Own" counts the Towns only.
 */
function missionList(text) {
    // "A, B, or C" / "A, B, and C" / "A or B" / "A and B" -> ['A','B','C']
    const cleaned = String(text || '').replace(/^any\s+/i, '').replace(/\s+(?:or|and)\s+/gi, ', ');
    return cleaned.split(',').map(t => t.trim().replace(/^(?:or|and)\s+/i, '')).filter(Boolean);
}

/**
 * Resolve a list to canonical Provinces, Areas or Territories, or null if any name is
 * not read. `kind` is fixed by the requirement's wording: "Provinces in X" names
 * Areas, "of A, B" and "A, B" name Provinces (a name can be both: Basra is an Area and
 * a Province). A Territory (a circled-number Area with no Province, §02 map board) is
 * owned by a Colony — a Small Town on it (EUColonies), so it is read from `mat.colonies`.
 */
function missionTargets(state, text, kind) {
    const tokens = missionList(text);
    if (!tokens.length || !EUGeography) return null;
    const provinces = [], areas = [], territories = [];
    for (const token of tokens) {
        if (kind === 'areas') {
            const area = EUGeography.areaName(token, state);
            if (!area) return null;
            areas.push(area);
            continue;
        }
        const province = EUGeography.province(token, state);
        if (province) { provinces.push(province.name); continue; }
        const area = EUGeography.areaName(token, state);
        if (area && EUColonies.territoryNumber(area, state) !== null) { territories.push(area); continue; }
        return null;
    }
    return { provinces, areas, territories };
}

/** Province names of one Area, read from its printed list in the snapshot. */
function areaProvinces(state, areaName) {
    const area = EUGeography.snapshot(state).areas.find(a => a.name === areaName);
    return area ? [...area.provinces] : [];
}

function ownedProvinceNames(mat, withVassals) {
    const names = new Set((mat.towns || []).map(t => t.name));
    if (withVassals) for (const v of mat.vassals || []) if (v && v.name) names.add(v.name);
    return names;
}

/** Territories this Realm holds: a Colony (Small Town) stands in each. */
function ownedTerritoryNames(mat) {
    return new Set((mat.colonies || []).map(c => EUColonies.upper(c.area)));
}

function countOwned(state, mat, text, withVassals, kind) {
    const target = missionTargets(state, text, kind);
    if (!target) return null;
    if (target.areas.length) {
        const owned = ownedProvinceNames(mat, withVassals);
        const inAreas = new Set(target.areas.flatMap(name => areaProvinces(state, name)));
        return [...inAreas].filter(n => owned.has(n)).length;
    }
    const owned = ownedProvinceNames(mat, withVassals);
    const held = ownedTerritoryNames(mat);
    return target.provinces.filter(n => owned.has(n)).length
        + target.territories.filter(n => held.has(EUColonies.upper(n))).length;
}

function allOwned(state, mat, text, withVassals, kind) {
    const target = missionTargets(state, text, kind);
    if (!target) return null;
    if (target.areas.length) {
        const owned = ownedProvinceNames(mat, withVassals);
        return target.areas.every(name => {
            const list = areaProvinces(state, name);
            return list.length > 0 && list.every(n => owned.has(n));
        });
    }
    const owned = ownedProvinceNames(mat, withVassals);
    const held = ownedTerritoryNames(mat);
    return target.provinces.every(n => owned.has(n))
        && target.territories.every(n => held.has(EUColonies.upper(n)));
}

/** How many of the named Areas the Realm holds entirely (every Province, Towns and Vassals). */
function fullAreas(state, mat, text, withVassals) {
    const target = missionTargets(state, text, 'areas');
    if (!target) return null;
    const owned = ownedProvinceNames(mat, withVassals);
    const snapshot = EUGeography.snapshot(state);
    return target.areas.filter(name => {
        const area = snapshot.areas.find(a => a.name === name);
        return !!area && area.provinces.every(n => owned.has(n));
    }).length;
}

/** Owned Towns (and Vassalized Provinces) that are Ports facing any of the named Sea Zones. */
function countPorts(state, mat, text, withVassals) {
    const seas = missionList(text).map(token => EUGeography.seaName(token));
    if (!seas.length || seas.some(sea => !sea)) return null;
    const owned = ownedProvinceNames(mat, withVassals);
    let count = 0;
    for (const name of owned) {
        const province = EUGeography.province(name, state);
        if (province && (province.ports || []).some(sea => seas.includes(sea))) count++;
    }
    return count;
}

/**
 * §18.4 "Defending the HRE": is the defender an Imperial Subject attacked by an
 * external Aggressor, with the Emperor allowed to answer? Returns the CtA the
 * Emperor receives, or null when the rule does not fire.
 * @param {any} state
 * @param {string} attacker the Realm that declared the War
 * @param {string} defender the Realm that was attacked
 * @returns {{emperor:string, subject:string, aggressor:string, ia:number}|null}
 */
function hreDefence(state, attacker, defender) {
    const emperor = emperorMat(state);
    if (!emperor || !emperor.emperor) return null;
    if (emperor.id === defender || emperor.id === attacker) return null;
    const ia = Number(emperor.imperialAuthority) || 0;
    if (ia < 1) return null;
    // The attacker must be external: its Capital outside the HRE.
    const foe = Object.values(state.mats || {}).find(m => m && m.id === attacker);
    if (!foe || capitalInHre(state, foe) !== false) return null;
    // The defender must be an Imperial Subject.
    const subject = Object.values(state.mats || {}).find(m => m && m.id === defender);
    const subjectIsHre = subject ? capitalInHre(state, subject) === true
        : (() => {
            const realm = EUNpr.realmById(defender);
            const capital = realm ? EUGeography.capitalArea(realm, state) : null;
            if (!capital) return false;
            const row = EUGeography.area(capital, state);
            return !!row && row.hre === 'inside' && !areaLeftHre(state, capital);
        })();
    if (!subjectIsHre) return null;
    // The Subject must not already be at War with the Emperor.
    if (warBetween(state, emperor.id, defender)) return null;
    return { emperor: emperor.id, subject: defender, aggressor: attacker, ia };
}

/** §15: Counter-Reformed is still Catholic, so both count as the Catholic family. */
const CATHOLIC_FAMILY = ['catholic', 'counter-reformed'];

/** §18.7: the HRE may only be Catholic, Protestant or have no official Religion. */
const HRE_RELIGIONS = ['catholic', 'protestant'];

/** Is this faith one of the two the HRE can have? (Counter-Reformed is Catholic.) */
function hreFaithFamily(faith) {
    if (!faith) return null;
    if (CATHOLIC_FAMILY.includes(faith)) return 'catholic';
    if (faith === 'protestant') return 'protestant';
    return null;
}

/**
 * §18.7 "HRE Religion": from Age III on, the Empire's official Religion is checked
 * at the end of each Round against the Elector Areas. All Protestant turns the
 * HRE Protestant (−1 Imperial Authority, once); all Catholic keeps it Catholic;
 * a mix leaves it with no official Religion. Before Age III nothing is checked
 * and the HRE stays as it began: Catholic.
 * @param {any} state
 * @returns {{from:string|null, to:string|null, changed:boolean, said:string}}
 */
function checkHreReligion(state) {
    const now = state.hreReligion || 'catholic';
    if (now === 'dissolved') return { from: now, to: now, changed: false, said: 'HRE распущена' };
    const age = (state.turn && state.turn.age) || 1;
    const from = now;
    if (age < EURulesData.HRE.RELIGION_FROM_AGE) {
        return { from, to: now, changed: false, said: 'до эпохи III религия HRE не проверяется' };
    }
    const areas = EURulesData.HRE.ELECTOR_AREAS.filter(a => !areaLeftHre(state, a));
    if (!areas.length) {
        return { from, to: now, changed: false, said: 'областей-выборщиков не осталось' };
    }
    const families = areas.map(a => hreFaithFamily(EURules.faithOf(a, state)));
    if (families.some(f => !f)) {
        return { from, to: now, changed: false, said: 'вера части областей-выборщиков неизвестна' };
    }
    const allProtestant = families.every(f => f === 'protestant');
    const allCatholic = families.every(f => f === 'catholic');
    if (allProtestant) {
        if (now === 'protestant') return { from, to: now, changed: false, said: 'HRE уже протестантская' };
        state.hreReligion = 'protestant';
        const moved = moveAuthority(state, -1);
        return { from, to: 'protestant', changed: true,
            said: 'все области-выборщики протестантские: HRE становится протестантской',
            ia: moved ? moved.after : null };
    }
    if (allCatholic) {
        if (now === 'catholic') return { from, to: now, changed: false, said: 'HRE уже католическая' };
        state.hreReligion = 'catholic';
        return { from, to: 'catholic', changed: true, said: 'все области-выборщики католические: HRE католическая' };
    }
    if (now === null) return { from, to: now, changed: false, said: 'у HRE уже нет официальной религии' };
    state.hreReligion = null;
    return { from, to: null, changed: true, said: 'области-выборщики разных вер: у HRE нет официальной религии' };
}

/**
 * §18.7: "If the Emperor adopts Revolutionary Ideology as their State Religion, the
 * HRE is permanently dissolved, and ceases to exist."
 * @param {any} state
 * @returns {boolean} whether the HRE ended with this call
 */
function dissolveHreIfRevolutionary(state) {
    const emperor = emperorMat(state);
    if (!emperor) return false;
    if (String(emperor.religion || '').toLowerCase() !== 'revolutionary') return false;
    if (state.hreReligion === 'dissolved') return false;
    state.hreReligion = 'dissolved';
    return true;
}

/** The printed Elector Areas (§18.3) and the faith each one has now (null = not known). */
function electorFaiths(state) {
    return EURulesData.HRE.ELECTOR_AREAS.map(a => ({ area: a, faith: EURules.faithOf(a, state) || null }));
}

/**
 * Towns the other Realms own in the Elector Areas, Vassals not counted (the
 * same Towns the Realm count uses). Each entry carries the owner's State Religion.
 */
function opponentElectorTowns(state, mat) {
    const keys = new Set(EURulesData.HRE.ELECTOR_AREAS.map(a => EUColonies.upper(a)));
    const out = [];
    for (const other of Object.values(state.mats || {})) {
        if (!other || other.id === mat.id) continue;
        for (const t of other.towns || []) {
            if (keys.has(EUColonies.upper(t.area))) out.push({ owner: other, town: t });
        }
    }
    return out;
}

/** The Capital Province of a Realm: the Town flagged capital on its mat (null if none). */
function capitalProvinceOf(mat) {
    const town = (mat.towns || []).find(t => t && t.capital);
    return town ? town.name : null;
}

/**
 * §18.6 «Not HRE»: an Area that has left the HRE. The token lives in
 * `state.hreLeft`, and an Area inside the printed border loses it here.
 * @param {any} state
 * @param {string} area
 * @returns {boolean}
 */
function areaLeftHre(state, area) {
    const key = String(area || '').toUpperCase();
    return !!(state.hreLeft && state.hreLeft[key]);
}

/**
 * Is the Capital inside the printed HRE border (rules/18 «HRE Members»)? Null = not known.
 * §18.6: leaving the HRE (a «Not HRE» token) makes the Capital count as outside —
 * that is exactly what the token is for.
 */
function capitalInHre(state, mat) {
    const name = capitalProvinceOf(mat);
    const province = name ? EUGeography.province(name, state) : null;
    if (!province) return null;
    if (province.hre !== true) return false;
    return province.area && areaLeftHre(state, province.area) ? false : true;
}

/**
 * §18.6 "Leaving & Rejoining the HRE": an HRE Area whose Provinces all belong to
 * external Realms leaves the HRE. "external" = its owner has its Capital outside
 * the HRE and is not the Emperor. The Emperor loses 1 Imperial Authority for each
 * such Area; an Area whose inside-border Provinces are once again held by HRE
 * Members or by the Emperor is reincorporated, and the Emperor gains 1.
 * @param {any} state
 * @returns {{left:{area:string,ia:number}[], back:{area:string,ia:number}[]}}
 */
function sweepHreAreas(state) {
    const emperor = emperorMat(state);
    const left = [];
    const back = [];
    const snapshot = EUGeography.snapshot(state);
    // Owner per Province, resolved once; EUNpr caches its own answers too.
    const owners = provinceOwners(state);
    for (const row of snapshot.areas || []) {
        if (row.hre === 'outside' || row.hre === false) continue;
        const area = String(row.name).toUpperCase();
        // Every Province of the Area on the inside of the printed border.
        const inside = (row.provinces || []).filter(name => {
            const p = snapshot.provinces[name];
            return p && p.hre === true;
        });
        if (!inside.length) continue;
        const holders = [];
        let unknown = false;
        for (const name of inside) {
            const owner = owners.get(String(name).toLowerCase());
            if (!owner) { unknown = true; continue; }
            holders.push(owner);
        }
        if (unknown || !holders.length) continue;
        const external = holders.every(owner => {
            if (emperor && owner === emperor.id) return false;
            const holder = Object.values(state.mats || {}).find(m => m && m.id === owner);
            if (!holder) {
                // An NPR: its Capital's side of the border decides membership.
                const realm = EUNpr.realmById(owner);
                const capital = realm ? EUGeography.capitalArea(realm, state) : null;
                if (!capital) return true;
                const capRow = (snapshot.areas || []).find(a => String(a.name).toUpperCase() === String(capital).toUpperCase());
                return !capRow || capRow.hre === 'outside' || capRow.hre === false;
            }
            return capitalInHre(state, holder) === false;
        });
        const gone = areaLeftHre(state, area);
        if (external && !gone) {
            if (!state.hreLeft) state.hreLeft = {};
            state.hreLeft[area] = true;
            // §18.2: "If an HRE Area with Imperial Influence leaves the HRE, that
            // Imperial Influence is immediately removed from the board".
            const cubes = dropImperialInfluence(state, area);
            const moved = moveAuthority(state, -1);
            left.push({ area, ia: moved ? moved.after : null, influence: cubes });
        } else if (!external && gone) {
            delete state.hreLeft[area];
            const moved = moveAuthority(state, 1);
            back.push({ area, ia: moved ? moved.after : null });
        }
    }
    return { left, back };
}

/**
 * §18.2: the Imperial Influence placed in an Area that has just left the HRE is
 * returned to the Supply at once. Influence lives on the Emperor's mat as
 * `mat.influence[area]`; the cubes are taken off the area and recorded so the
 * view can say where they went.
 * @param {any} state
 * @param {string} area
 * @returns {number} how many cubes left the board
 */
function dropImperialInfluence(state, area) {
    const key = String(area || '').toLowerCase();
    let removed = 0;
    for (const mat of Object.values(state.mats || {})) {
        if (!mat || !Array.isArray(mat.influence)) continue;
        const keep = [];
        for (const cube of mat.influence) {
            if (cube && String(cube.area || '').toLowerCase() === key) {
                removed += Number(cube.value) || 0;
            } else {
                keep.push(cube);
            }
        }
        mat.influence = keep;
    }
    return removed;
}

/**
 * Who owns every Province on the board, as `{ provinceName: realmId }`.
 * A seat owns its Towns and the Towns of its Vassals; an NPR with no mat owns
 * what its printed setup card hands it. Built once per sweep — asking
 * `EUNpr.provinces` per Province would walk every NPR for every Area.
 * @param {any} state
 * @returns {Map<string, string>}
 */
function provinceOwners(state) {
    const out = new Map();
    for (const mat of Object.values(state.mats || {})) {
        if (!mat) continue;
        for (const town of (mat.towns || [])) {
            if (town && town.name) out.set(String(town.name).toLowerCase(), mat.id);
        }
        for (const v of (mat.vassals || [])) {
            if (v && v.name) out.set(String(v.name).toLowerCase(), mat.id);
        }
    }
    const seated = new Set(Object.values(state.mats || {}).filter(Boolean).map(m => m.id));
    for (const realm of EUNpr.realms()) {
        const id = realm.id || realm;
        if (seated.has(id)) continue;
        for (const prov of EUNpr.provinces(state, id)) {
            const name = prov && prov.name ? String(prov.name).toLowerCase() : '';
            if (name && !out.has(name)) out.set(name, id);
        }
    }
    return out;
}

/**
 * §18.9 "Imperial Elections": when the Emperor's Ruler is replaced or discarded
 * while Imperial Authority is +4 or less, the Elector Areas vote. The Realm with
 * the most Influence (Imperial Influence counted) in an Elector Area takes its
 * vote; a Realm whose Capital is in the Area takes it if eligible. An Area with
 * no NPR Provinces where every Vassal token belongs to one Realm votes for it.
 *
 * The candidates are the seats at the table that follow the HRE's official
 * Religion when it has one. A Realm that is not an HRE Member may still be
 * elected; an Interregnum does not bar it either.
 *
 * @param {any} state
 * @returns {{ok:boolean, reason?:string, emperor?:string|null, votes?:Array<any>,
 *            tied?:string[], ia?:number|null}}
 */
function electEmperor(state) {
    if (state.hreReligion === 'dissolved') return { ok: false, reason: 'HRE распущена' };
    const current = emperorMat(state);
    const official = state.hreReligion;
    const eligible = Object.values(state.mats || {}).filter(mat => mat
        && (!official || (official === 'catholic' ? CATHOLIC_FAMILY.includes(mat.religion)
            : mat.religion === official)));
    if (!eligible.length) {
        // "If no PR is eligible … the title remains with the current Emperor, but
        // Imperial Authority drops by 2."
        const moved = moveAuthority(state, -EURulesData.HRE.ELECTION_NOBODY);
        return { ok: true, emperor: current ? current.id : null, votes: [], ia: moved ? moved.after : null,
            reason: 'никто не подходит: титул остаётся, власть −' + EURulesData.HRE.ELECTION_NOBODY };
    }
    // Influence in each Elector Area, the printed source of a vote.
    const influenceIn = (mat, area) => {
        const key = String(area).toLowerCase();
        return (mat.influence || []).reduce((n, cube) => n
            + (cube && String(cube.area || '').toLowerCase() === key ? (Number(cube.value) || 0) : 0), 0);
    };
    const votes = [];
    for (const area of EURulesData.HRE.ELECTOR_AREAS) {
        if (areaLeftHre(state, area)) continue;
        // "A PR that has its Capital in an Elector Area gets the vote from that Area
        // if eligible."
        const sitting = eligible.filter(mat => {
            const realm = EUNpr.realmById(mat.id);
            const capital = realm ? EUGeography.capitalArea(realm, state) : null;
            return capital && String(capital).toUpperCase() === String(area).toUpperCase();
        });
        if (sitting.length) {
            votes.push({ area, seat: state.mats ? Object.keys(state.mats).find(k => state.mats[k] === sitting[0]) : null,
                realm: sitting[0].id, why: 'столица в области-выборщике' });
            continue;
        }
        // Otherwise the most Influence wins; a tie is decided by the current Emperor.
        const ranked = eligible.map(mat => ({ mat, power: influenceIn(mat, area) }))
            .filter(r => r.power > 0).sort((a, b) => b.power - a.power);
        if (!ranked.length) { votes.push({ area, realm: null, why: 'влияния нет ни у кого' }); continue; }
        const top = ranked.filter(r => r.power === ranked[0].power);
        const winner = top.find(r => current && r.mat.id === current.id) || top[0];
        votes.push({ area, realm: winner.mat.id, why: top.length > 1
            ? `ничья по влиянию (${top.map(t => t.mat.id).join(', ')}), решает император`
            : 'наибольшее влияние: ' + winner.power });
    }
    // The Realm with the most Areas wins; a tie is decided by the current Emperor.
    const tally = new Map();
    for (const v of votes) if (v.realm) tally.set(v.realm, (tally.get(v.realm) || 0) + 1);
    const ranked = [...tally].sort((a, b) => b[1] - a[1]);
    let winnerId = null;
    if (ranked.length) {
        const top = ranked.filter(r => r[1] === ranked[0][1]);
        winnerId = (current && top.some(t => t[0] === current.id)) ? current.id : top[0][0];
    }
    if (!winnerId) {
        return { ok: true, emperor: current ? current.id : null, votes,
            reason: 'голосов не подано: титул остаётся у нынешнего императора' };
    }
    // Move the title.
    for (const mat of Object.values(state.mats || {})) {
        if (mat) mat.emperor = mat.id === winnerId;
    }
    // "If Imperial Authority is below +3 following the election … increases by 1."
    const emperor = emperorMat(state);
    let ia = emperor ? Number(emperor.imperialAuthority) || 0 : null;
    if (emperor && ia < EURulesData.HRE.ELECTION_FLOOR) {
        const moved = moveAuthority(state, 1);
        ia = moved ? moved.after : ia;
    }
    return { ok: true, emperor: winnerId, votes, ia };
}

/**
 * §18.8 "NPR Emperor": when the Emperor is not a seat at this table, the die at
 * the end of the Round moves Imperial Authority on its printed table.
 * @param {any} state
 * @param {number} roll a printed d6 face, 1-6
 * @returns {{roll:number, before:number, after:number, said:string}|null}
 */
function nprEmperorRoll(state, roll) {
    const emperor = emperorMat(state);
    if (!emperor) return null;
    const before = Number(emperor.imperialAuthority) || 0;
    let delta = 0;
    if (roll === 1) delta = -1;
    else if (roll === 6) delta = 1;
    else if (roll <= before - 2) delta = 1;
    else if (roll >= before + 2) delta = -1;
    const moved = delta ? moveAuthority(state, delta) : null;
    return { roll, before, after: moved ? moved.after : before,
        said: delta > 0 ? 'власть растёт' : (delta < 0 ? 'власть падает' : 'власть не меняется') };
}

/** The Realm that owns one Province on the board, or null. */
function provinceOwnerId(state, province) {
    const key = String(province || '').toLowerCase();
    if (!key) return null;
    return provinceOwners(state).get(key) || null;
}

/** The HRE Member status of a Realm at the table; an NPR has no mat here, so it is not known (null). */
function hreMemberOf(state, realmId) {
    const mat = Object.values(state.mats || {}).find(m => m && m.id === realmId);
    return mat ? capitalInHre(state, mat) : null;
}

/** Realm ids the Realm is allied with, with their mat when they sit at the table (NPRs have none). */
function alliedMats(state, mat) {
    return (mat.alliances || []).map(id => ({
        id, mat: Object.values(state.mats || {}).find(m => m && m.id === id) || null,
    }));
}

const MISSION_CHECKS = [
    // HRE (§18, data/geography hre flags from review/hre-boundary.md). Placed first: the general
    // \"Own or Vassalize N+ Provinces in …\" patterns below would read \"original HRE Areas\" as a list of Areas.
    { re: /^Capital is within the initial HRE borders\.$/,
        test: (state, mat) => capitalInHre(state, mat) },
    { re: /^Own all Provinces in Capital Area\.$/,
        test: (state, mat) => {
            const cap = capitalProvinceOf(mat);
            const province = cap ? EUGeography.province(cap, state) : null;
            return province ? allOwned(state, mat, province.area, true, 'areas') === true : null;
        } },
    { re: /^Have a Government Idea, a Base Tax Income of (\d+)\+ \[Ducats\], or Own (\d+)\+ \[Towns\] outside of the HRE\.$/,
        test: (state, mat, m) => {
            const government = (mat.ideas || []).some(id => !!(ideaFace(id) || {}).government);
            if (government) return true;
            if (EUBudget.taxIncome(mat).ducats >= Number(m[1])) return true;
            const outside = (mat.towns || []).map(t => EUGeography.province(t.name, state));
            if (outside.some(p => !p)) return null;
            return outside.filter(p => p.hre === false).length >= Number(m[2]) ? true : false;
        } },
    { re: /^No HRE Provinces Owned by Non-HRE Opponents\.$/,
        test: (state, mat) => {
            let unknown = false;
            for (const other of Object.values(state.mats || {})) {
                if (!other || other.id === mat.id) continue;
                const holdsHre = (other.towns || []).some(t => {
                    const p = EUGeography.province(t.name, state);
                    return p && p.hre === true;
                });
                if (!holdsHre) continue;
                const member = capitalInHre(state, other);
                if (member === null) unknown = true;
                else if (member === false) return false;
            }
            return unknown ? null : true;
        } },
    { re: /^Own or Vassalize (\d+)\+ Provinces in original HRE Areas\.$/,
        // \"original HRE Areas\": the Areas the printed border touches (inside or split), as the map board lists them.
        test: (state, mat, m) => {
            const snapshot = EUGeography.snapshot(state);
            const list = snapshot.hre && snapshot.hre.areas;
            if (!list) return null;
            const hreAreas = new Set(list.map(a => EUColonies.upper(a)));
            const owned = ownedProvinceNames(mat, true);
            const n = Object.entries(snapshot.provinces)
                .filter(([name, p]) => owned.has(name) && hreAreas.has(EUColonies.upper(p.area))).length;
            return n >= Number(m[1]);
        } },
    { re: /^Have (\d+)\+ \[Alliances\] with HRE member Realms\.$/,
        test: (state, mat, m) => {
            const members = alliedMats(state, mat).map(a => hreMemberOf(state, a.id));
            const yes = members.filter(v => v === true).length;
            if (yes >= Number(m[1])) return true;
            return members.some(v => v === null) ? null : false;
        } },
    { re: /^Have Protestant State Religion and \[Alliances\] with (\d+)\+ Protestant Realms within the HRE\.$/,
        test: (state, mat, m) => {
            if (mat.religion !== 'protestant') return false;
            const partners = alliedMats(state, mat);
            let yes = 0, unknown = false;
            for (const a of partners) {
                if (!a.mat) { unknown = true; continue; }
                const member = capitalInHre(state, a.mat);
                if (member === null) { unknown = true; continue; }
                if (member && a.mat.religion === 'protestant') yes++;
            }
            if (yes >= Number(m[1])) return true;
            return unknown ? null : false;
        } },
    { re: /^Occupy or Own (\d+)\+ non-Coastal original HRE Provinces\.$/,
        // Coastal Province = a Province with a Port (rules/02-important-terms, 02-map-board §Ports).
        test: (state, mat, m) => {
            const snapshot = EUGeography.snapshot(state);
            const held = new Set([...ownedProvinceNames(mat, true), ...occupiedBy(state, mat)]);
            const n = [...held].filter(name => {
                const p = snapshot.provinces[name];
                return p && p.hre === true && (p.ports || []).length === 0;
            }).length;
            return n >= Number(m[1]);
        } },
    { re: /^All of your Areas and (\d+)\+ HRE Elector Areas are Catholic\.$/,
        test: (state, mat, m) => {
            const faiths = realmAreas(state, mat).map(a => EURules.faithOf(a, state));
            if (faiths.some(f => !f)) return null;
            if (!faiths.every(f => CATHOLIC_FAMILY.includes(f))) return false;
            const electors = electorFaiths(state);
            const catholic = electors.filter(e => CATHOLIC_FAMILY.includes(e.faith)).length;
            if (catholic >= Number(m[1])) return true;
            return electors.some(e => !e.faith) ? null : false;
        } },
    // Compound texts first: the general patterns below would read a second sentence as part of a list.
    { re: /^Own all Provinces in (.+?)\. Have (\d+)\+ Large \[Towns\] in these Areas\.$/,
        test: (state, mat, m) => {
            const target = missionTargets(state, m[1], 'areas');
            if (!target) return null;
            return allOwned(state, mat, m[1], false, 'areas') === true && largeTownsIn(mat, target.areas) >= Number(m[2]);
        } },
    { re: /^Own all Provinces in (.+?)\. Have at least \+(\d+) \[Stability\]\.$/,
        test: (state, mat, m) => allOwned(state, mat, m[1], false, 'areas') === true && (mat.stability || 0) >= Number(m[2]) },
    { re: /^Own or Vassalize (\d+)\+ Provinces in (.+?)\. No Opponents have \[Towns\] or \[Vassals\] in (.+)\.$/,
        test: (state, mat, m) => {
            const n = countOwned(state, mat, m[2], true, 'areas');
            const target = missionTargets(state, m[3], 'areas');
            if (n === null || !target) return null;
            const others = Object.values(state.mats || {}).filter(o => o && o !== mat);
            const held = others.some(o => [...(o.towns || []), ...(o.vassals || [])]
                .some(t => target.areas.some(a => EUColonies.upper(a) === EUColonies.upper(t.area))));
            return n >= Number(m[1]) && !held;
        } },
    { re: /^Have a Base Tax Income of (\d+)\+ \[Ducats\], all in Areas connected to each other by land\.$/,
        test: (state, mat, m) => {
            const tax = EUBudget.taxIncome(mat).ducats;
            return tax >= Number(m[1]) && connectedByLand(realmAreas(state, mat));
        } },
    // Compound texts first: a general pattern below would read the second sentence as part of its list.
    { re: /^Own all Provinces in (.+?)\. Have no \[Rebel Units\] or \[Rebel Towns\] in any of these Areas\.$/,
        test: (state, mat, m) => {
            const target = missionTargets(state, m[1], 'areas');
            if (!target) return null;
            return allOwned(state, mat, m[1], false, 'areas') === true && !target.areas.some(a => rebelsInArea(state, a));
        } },
    { re: /^Own or Vassalize all Provinces in either (.+?)\. Have no \[Rebel Units\] or \[Rebel Towns\] in own Realm\.$/,
        test: (state, mat, m) => {
            const one = anyAreaAllOwned(state, mat, m[1], true);
            if (one === null) return null;
            return one === true && !rebelsInOwnRealm(mat);
        } },
    { re: /^Own or Vassalize all Provinces in (.+?)\. Have no \[Rebel Units\] or \[Rebel Towns\] in own Realm\.$/,
        test: (state, mat, m) => {
            const all = allOwned(state, mat, m[1], true, 'areas');
            if (all === null) return null;
            return all === true && !rebelsInOwnRealm(mat);
        } },
    { re: /^Have a Base Tax Income of (\d+)\+ \[Ducats\]\.?$/,
        test: (state, mat, m) => EUBudget.taxIncome(mat).ducats >= Number(m[1]) },
    { re: /^Be the current Emperor of the Holy Roman Empire\.?$/,
        test: (state, mat) => !!mat.emperor },
    { re: /^Own or Vassalize any (\d+)\+ Provinces in (.+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[2], true, 'areas'); return n === null ? null : n >= Number(m[1]); } },
    { re: /^([A-Za-z ]+?) has no \[Towns\] in (.+)\.$/,
        test: (state, mat, m) => {
            const key = m[1].trim().toLowerCase();
            const other = Object.values(state.mats || {}).find(x => x && x.id === key);
            if (!other) return true;
            if (missionTargets(state, m[2], 'areas') === null) return null;
            const names = missionList(m[2]).flatMap(t => {
                const area = EUGeography.areaName(t, state);
                return area ? areaProvinces(state, area) : [];
            });
            return !(other.towns || []).some(t => names.includes(t.name));
        } },
    { re: /^Own or Vassalize (\d+)\+ Provinces in (.+), and have a \[Manpower\] of (\d+)\+\.$/,
        // §03/§02: [Manpower] is the Available Manpower on the Player Mat (the Regular Units to recruit from).
        test: (state, mat, m) => {
            const n = countOwned(state, mat, m[2], true, 'areas');
            if (n === null) return null;
            return n >= Number(m[1]) && EUBudget.reserve(mat).available >= Number(m[3]);
        } },
    { re: /^Own or Vassalize (\d+)\+ Provinces in ((?:(?!, of which ).)+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[2], true, 'areas'); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own (\d+)\+ of these Distant Provinces: (.+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[2], false, 'provinces'); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own (\d+)\+ Provinces in (.+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[2], false, 'areas'); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own or Vassalize (\d+)\+ of (.+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[2], true, 'provinces'); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own (\d+)\+ of (.+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[2], false, 'provinces'); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own or Vassalize Provinces with a total Tax Value of (\d+)\+ \[Ducats\] among (.+)\.$/,
        test: (state, mat, m) => { const t = taxValueIn(state, mat, m[2], true); return t === null ? null : t >= Number(m[1]); } },
    { re: /^Own or Vassalize (.+?) and at least one of (.+)\.$/,
        test: (state, mat, m) => {
            const all = countOwned(state, mat, m[1], true, 'provinces');
            const any = countOwned(state, mat, m[2], true, 'provinces');
            if (all === null || any === null) return null;
            return all === missionList(m[1]).length && any >= 1;
        } },
    { re: /^Own or Vassalize (?:any )?(\d+)\+ (?:of |among )(.+)\.$/,
        test: (state, mat, m) => { const n = countDistinctOwned(state, mat, m[2], true); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own or Vassalize (\d+)\+ Provinces in (.+), of which (\d+)\+ must be Ports\.$/,
        test: (state, mat, m) => {
            const n = countOwned(state, mat, m[2], true, 'areas');
            const ports = ownedPortCount(state, mat, m[2], true);
            if (n === null || ports === null) return null;
            return n >= Number(m[1]) && ports >= Number(m[3]);
        } },
    { re: /^Own (\d+)\+ Ports and (\d+)\+ Light Ships\.$/,
        test: (state, mat, m) => ownedPortCount(state, mat, null, false) >= Number(m[1]) && fleetCount(mat, 'lightShip') >= Number(m[2]) },
    { re: /^Have more Heavy Ships than each Opponent \(min\. (\d+)\)\.$/,
        test: (state, mat, m) => {
            const mine = fleetCount(mat, 'heavyShip');
            if (mine < Number(m[1])) return false;
            return Object.values(state.mats || {}).every(o => !o || o === mat || fleetCount(o, 'heavyShip') < mine);
        } },
    { re: /^Own or Vassalize Provinces worth (\d+)\+ \[Ducats\] of Tax Value in any of (.+)\.$/,
        test: (state, mat, m) => { const t = taxValueIn(state, mat, m[2], true); return t === null ? null : t >= Number(m[1]); } },
    { re: /^Own or Vassalize all Provinces in (.+?), plus (.+)\.$/,
        test: (state, mat, m) => {
            const areas = allOwned(state, mat, m[1], true, 'areas');
            const list = missionTargets(state, m[2], 'provinces');
            if (areas === null || !list || list.areas.length || list.territories.length) return null;
            const owned = ownedProvinceNames(mat, true);
            return areas === true && list.provinces.length === missionList(m[2]).length && list.provinces.every(p => owned.has(p));
        } },
    { re: /^Own or Vassalize all Provinces in (\d+)\+ of (.+)\.$/,
        test: (state, mat, m) => { const n = fullAreas(state, mat, m[2], true); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own or Vassalize all Provinces in either (.+)\.$/,
        test: (state, mat, m) => anyAreaAllOwned(state, mat, m[1], true) },
    { re: /^Own or Vassalize all Provinces in (.+)\.$/,
        test: (state, mat, m) => allOwned(state, mat, m[1], true, 'areas') },
    { re: /^Own all Provinces in (.+)\.$/,
        test: (state, mat, m) => allOwned(state, mat, m[1], false, 'areas') },
    { re: /^Have at least \+(\d+) \[Stability\]\.$/,
        test: (state, mat, m) => (mat.stability || 0) >= Number(m[1]) },
    { re: /^Have at least \+(\d+) \[Stability\], while also having Researched (\d+)\+ Ideas\.$/,
        test: (state, mat, m) => (mat.stability || 0) >= Number(m[1]) && (mat.ideas || []).length >= Number(m[2]) },
    { re: /^Have all your \[Manpower\] Deployed\.$/,
        test: (state, mat) => { const r = EUBudget.reserve(mat); return r.available === 0 && r.exhausted === 0; } },
    { re: /^Have (\d+)\+ Heavy Ships and (\d+)\+ Light Ships\.$/,
        test: (state, mat, m) => fleetCount(mat, 'heavyShip') >= Number(m[1]) && fleetCount(mat, 'lightShip') >= Number(m[2]) },
    { re: /^Own (\d+)\+ Provinces adjacent to (?:the )?(.+?) Sea Zones?\.$/,
        test: (state, mat, m) => { const n = countPorts(state, mat, m[2], false); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own(?: or Vassalize)? (\d+)\+ Ports facing (?:the )?([^.]+)\.$/,
        test: (state, mat, m) => { const n = countPorts(state, mat, m[2], /^Own or Vassalize/.test(m[0])); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own (.+?), and have (\d+)\+ Large \[Towns\]\.$/,
        test: (state, mat, m) => {
            const owned = countOwned(state, mat, m[1], false, 'provinces');
            if (owned === null) return null;
            const large = (mat.towns || []).filter(t => t.size === 'large').length;
            return owned === missionList(m[1]).length && large >= Number(m[2]);
        } },
    { re: /^Have the most \[Influence\] in (\d+)\+ of (.+?), with (\d+)\+ \[Influence\] in each of these \d+ Areas\.$/,
        test: (state, mat, m) => {
            const target = missionTargets(state, m[2], 'areas');
            if (!target) return null;
            const ok = target.areas.filter(a => hasMostInfluence(state, mat, a) && influenceIn(mat, a) >= Number(m[3]));
            return ok.length >= Number(m[1]);
        } },
    { re: /^In (\d+)\+ of (.+?), either have the most \[Influence\] \(min\. (\d+), no tie\) or Own all Provinces in the Area\.$/,
        test: (state, mat, m) => {
            const target = missionTargets(state, m[2], 'areas');
            if (!target) return null;
            const owned = ownedProvinceNames(mat, false);
            const ok = target.areas.filter(a => {
                const list = areaProvinces(state, a);
                const most = influenceIn(mat, a) >= Number(m[3]) && hasMostInfluence(state, mat, a);
                return most || (list.length > 0 && list.every(n => owned.has(n)));
            });
            return ok.length >= Number(m[1]);
        } },
    { re: /^Have (\d+)\+ \[Alliances\], a \[Royal Marriage\], and a Ruler \(not Interregnum\), in play\.$/,
        test: (state, mat, m) => (mat.alliances || []).length >= Number(m[1]) && (mat.marriages || []).length >= 1
            && !!mat.ruler && !mat.interregnum },
    { re: /^State Religion is ([^.]+)\.$/,
        test: (state, mat, m) => {
            const faiths = m[1].split(/\s+or\s+/i).map(f => f.trim().toLowerCase());
            const known = ['catholic', 'orthodox', 'muslim', 'protestant', 'counter-reformed', 'diverse'];
            if (!faiths.every(f => known.includes(f))) return null;
            return faiths.includes(String(mat.religion || '').toLowerCase());
        } },
    { re: /^All your Areas follow your State Religion\.$/,
        test: (state, mat) => {
            const areas = realmAreas(state, mat);
            const faiths = areas.map(a => EURules.faithOf(a, state));
            if (faiths.some(f => !f)) return null;
            return faiths.every(f => f === mat.religion);
        } },
    { re: /^Maximum one of your Areas does not have the State Religion\.$/,
        test: (state, mat) => {
            const faiths = realmAreas(state, mat).map(a => EURules.faithOf(a, state));
            if (faiths.some(f => !f)) return null;
            return faiths.filter(f => f !== mat.religion).length <= 1;
        } },
    { re: /^At least one of these Areas has been converted from another starting Religion\.$/,
        test: (state, mat) => {
            const areas = realmAreas(state, mat);
            const verdicts = areas.map(a => {
                const now = EURules.faithOf(a, state);
                const start = printedFaith(state, a);
                if (!now || !start) return null;
                return now === mat.religion && start !== now;
            });
            if (verdicts.some(v => v === null)) return null;
            return verdicts.some(Boolean);
        } },
    { re: /^Own or Vassalize (\d+)\+ Provinces adjacent to (?!the )((?![^.]*Sea Zone)[^.]+)\.$/,
        test: (state, mat, m) => { const n = countAdjacentOwned(state, mat, m[2], true); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Own (\d+)\+ Provinces adjacent to (?!the )((?![^.]*Sea Zone)[^.]+)\.$/,
        test: (state, mat, m) => { const n = countAdjacentOwned(state, mat, m[2], false); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Occupy (\d+)\+ Trade Protection [Ss]lots, adjacent to (?:a total of )?at least (\d+) Trade Nodes(?: in total)?\.$/,
        test: (state, mat, m) => {
            const slots = occupiedSlots(state, mat);
            const count = slots.reduce((n, z) => n + z.count, 0);
            return count >= Number(m[1]) && distinctNodes(slots) >= Number(m[2]);
        } },
    { re: /^Have Light Ships adjacent to (\d+)\+ Maritime Trade Nodes\.$/,
        test: (state, mat, m) => distinctNodes(lightShipZones(mat)) >= Number(m[1]) },
    { re: /^There are (\d+)\+ Catholic Elector Areas\.$/,
        test: (state, mat, m) => {
            const faiths = electorFaiths(state);
            const n = faiths.filter(e => CATHOLIC_FAMILY.includes(e.faith)).length;
            if (n >= Number(m[1])) return true;
            return faiths.some(e => !e.faith) ? null : false;
        } },
    { re: /^There are (\d+)\+ Elector Areas that have the same Religion as you\.$/,
        test: (state, mat, m) => {
            // Counter-Reformed and Catholic are one family (§15), but "the same Religion" is not
            // said to join them: where that choice would change the answer, the check is unknown.
            const faiths = electorFaiths(state);
            if (faiths.some(e => !e.faith)) return null;
            const exact = faiths.filter(e => e.faith === mat.religion).length;
            if (exact >= Number(m[1])) return true;
            const ambiguous = mat.religion === 'counter-reformed' || mat.religion === 'catholic'
                ? faiths.some(e => e.faith !== mat.religion && CATHOLIC_FAMILY.includes(e.faith) && CATHOLIC_FAMILY.includes(mat.religion))
                : false;
            return ambiguous ? null : false;
        } },
    { re: /^(?:Maximum|Max\.) (\d+) \[Towns\] in Elector Areas are Owned by (non-Catholic Opponents|Opponents of a different State Religion)\.$/,
        test: (state, mat, m) => {
            const towns = opponentElectorTowns(state, mat);
            if (towns.some(t => !t.owner.religion)) return null;
            if (m[2] === 'non-Catholic Opponents') {
                return towns.filter(t => !CATHOLIC_FAMILY.includes(t.owner.religion)).length <= Number(m[1]);
            }
            // "a different State Religion": Catholic and Counter-Reformed are one family (§15), but a
            // strict reading would call them different. Where that matters the check is unknown.
            const sameFamily = o => CATHOLIC_FAMILY.includes(o) && CATHOLIC_FAMILY.includes(mat.religion) && o !== mat.religion;
            if (towns.some(t => sameFamily(t.owner.religion))) return null;
            return towns.filter(t => t.owner.religion !== mat.religion).length <= Number(m[1]);
        } },
    { re: /^Own or Vassalize (\d+)\+ Ports in (.+)\.$/,
        test: (state, mat, m) => { const n = ownedPortCount(state, mat, m[2], true); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Occupy (\d+)\+ Trade Protection slots adjacent to the (.+?) \[Trade Node\] and (\d+)\+ Trade Protection slots adjacent to the (.+?) \[Trade Node\]\.$/,
        test: (state, mat, m) => {
            const a = occupiedAdjacentTo(state, mat, m[2]);
            const b = occupiedAdjacentTo(state, mat, m[4]);
            if (a === null || b === null) return null;
            return a >= Number(m[1]) && b >= Number(m[3]);
        } },
    { re: /^Occupy (\d+)\+ Trade Protection slots adjacent to the (.+?) \[Trade Node\]\.$/,
        test: (state, mat, m) => { const n = occupiedAdjacentTo(state, mat, m[2]); return n === null ? null : n >= Number(m[1]); } },
    { re: /^Occupy, Own, or Vassalize (\d+)\+ Provinces in (.+)\.$/,
        test: (state, mat, m) => {
            const target = missionTargets(state, m[2], 'areas');
            if (!target) return null;
            const names = new Set([...ownedProvinceNames(mat, true), ...occupiedBy(state, mat)]);
            const snapshot = EUGeography.snapshot(state);
            const inArea = [...names].filter(n => snapshot.provinces[n] && target.areas.some(a => EUColonies.upper(a) === EUColonies.upper(snapshot.provinces[n].area)));
            return inArea.length >= Number(m[1]);
        } },
    { re: /^Own (?!or |all |\d)([^.]+)\.$/,
        test: (state, mat, m) => { const n = countOwned(state, mat, m[1], false, 'provinces'); return n === null ? null : n === missionList(m[1]).length; } },
    { re: /^Own or Vassalize ((?!\d)[^.]+)\.$/,
        test: (state, mat, m) => allOwned(state, mat, m[1], true, 'provinces') },
];

/** The verdict of one printed sentence, or null when no check reads it. */
function verdictOf(state, mat, text) {
    for (const check of MISSION_CHECKS) {
        const m = check.re.exec(text);
        if (m) return check.test(state, mat, m);
    }
    return null;
}

/**
 * The verdict of a whole requirement. A requirement is one or more sentences that must all
 * hold ("Own X. Have Y."). A sentence no check reads makes the whole unchecked (null).
 */
function requirementVerdict(state, mat, text) {
    const whole = verdictOf(state, mat, text);
    if (whole !== null && whole !== undefined) return whole;
    const sentences = String(text || '').split(/(?<=\.)\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean);
    if (sentences.length < 2) return whole;
    let all = true;
    for (const sentence of sentences) {
        const v = verdictOf(state, mat, sentence);
        if (v === null || v === undefined) return null;
        if (!v) all = false;
    }
    return all;
}

/**
 * §4.7 "Players may reveal and score any Missions in their hands whose
 * requirements have been met": the verdict of one Mission's printed requirement
 * on this table. `true` — met; `false` — not met; `null` — the table cannot read
 * the requirement, so the Mission is never guessed into the score.
 * A Mission the player already completed (`scored`) answers false: it left the
 * hand when it was scored, and its Prestige is already on the track.
 * @param {any} state
 * @param {any} mat
 * @param {string} id the printed Mission id
 * @returns {boolean|null}
 */
function missionMet(state, mat, id) {
    const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
    const face = all.find(f => f.id === id);
    if (!face) return null;
    const held = (mat.missions || []).find(m => m.id === id);
    if (held && held.scored) return false;
    return requirementVerdict(state, mat, face.requirement || '');
}
EURules.missionMet = missionMet;

function missionsInHand(state, mat) {
    const all = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
    const met = [];
    let unchecked = 0;
    for (const held of (mat.missions || [])) {
        if (held.scored) continue;
        const face = all.find(f => f.id === held.id);
        if (!face) { unchecked++; continue; }
        const verdict = missionMet(state, mat, face.id);
        if (verdict === null || verdict === undefined) unchecked++;
        else if (verdict) met.push({ id: face.id, prestige: Number(face.prestige) || 0 });
    }
    return { met, unchecked };
}

/** End the game: record the standings and the winners (§4.7). */
function finishGame(state, reason) {
    const rows = finalRows(state);
    const top = rows[0] || null;
    const winners = top ? rows.filter(r => r.prestige === top.prestige && r.monarch === top.monarch
        && r.ducats === top.ducats).map(r => r.seat) : [];
    state.final = { reason, rows, winners, age: state.turn.age, round: state.turn.round };
    state.phase = 'over';
    state.pending = { kind: 'over', seat: null };
    return state.final;
}

/**
 * Does the game end after this Round? §4.7: the Event decks of the last Age are
 * spent; a Realm has 100+ Prestige and 20 more than any other; or a Realm has all
 * its Towns and Vassals on the board. Returns the reason or null.
 */
function finalReason(state) {
    const pile = state.eventDeck;
    // §4.7: "no more Event Cards remaining in the decks". A Scenario that prints its
    // decks in halves (S2-01) still has the second half of the Age to deal while the
    // first half is empty, so only the last half counts as the end of the decks.
    const sc = scenarioOf(state);
    const lastHalf = !(sc && sc.eventDecks) || (pile && pile.half === 2);
    if (state.turn.age >= EURulesData.ROUND.AGES && pile && !pile.draw.length && lastHalf) return 'events';
    const mats = Object.values(state.mats || {}).filter(Boolean);
    for (const mat of mats) {
        const others = mats.filter(m => m !== mat).map(m => m.prestige || 0);
        const top = Math.max(0, ...others);
        if ((mat.prestige || 0) >= 100 && (mat.prestige || 0) - top >= 20) return 'prestige';
    }
    return null;
}

/**
 * The Cleanup Phase of a finished Round — rules/04 §4.5.
 *   A3: move ½ of the Exhausted Manpower to Available, at least 3 and at most 6
 *       (numbers of the rule: ARMY.REFRESH_HALF / REFRESH_MIN / REFRESH_MAX);
 *   A5: the report also carries the hand cut, which the host may have done by
 *       hand already (§4.5 C) — the count is what matters, not who pressed it;
 *   B7: the Round Status markers go back to "Event not taken", which is what the
 *       new Round sets up anyway.
 * The report is returned and also appended to state.rounds, one line per Round.
 * @returns {any}
 */
function runCleanup(state) {
    navalCleanup(state);
    const refreshed = {};
    for (const [key, mat] of Object.entries(state.mats || {})) {
        if (!mat) continue;
        const reserve = EUBudget.reserve(mat);
        const exhausted = reserve.exhausted || 0;
        if (!exhausted) continue;
        // ½ of the Exhausted Manpower, but never below the printed floor and
        // never above its ceiling, and never more than is actually there.
        const half = Math.ceil(exhausted * EURulesData.ARMY.REFRESH_HALF);
        const count = Math.min(exhausted, Math.max(EURulesData.ARMY.REFRESH_MIN,
            Math.min(EURulesData.ARMY.REFRESH_MAX, half)));
        mat.manpowerExhausted = exhausted - count;
        mat.manpowerAvailable = reserve.available + count;
        refreshed[key] = count;
    }
    // §4.5 B1: an Ally that is a DNPR with a Base Tax of DNPR_TAX_DROP or more
    // has grown out of the Alliance, and its token comes off. A DNPR is any Realm
    // that no seat plays, so the test is "not at this table" plus the printed tax.
    const droppedAlliances = [];
    const seatedRealms = new Set(Object.values(state.mats || {}).filter(Boolean).map(m => m.id));
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (!mat) continue;
        const keep = [];
        for (const ally of (mat.alliances || [])) {
            const realm = EUPlayers.realmById(ally);
            const dnpr = !seatedRealms.has(ally);
            const tax = realm ? Number(realm.tax1444) : null;
            if (dnpr && Number.isFinite(tax) && tax >= EURulesData.CLEANUP.DNPR_TAX_DROP) {
                droppedAlliances.push({ realm: mat.id, ally, tax });
                // The other side loses the token too: it is one Alliance, not two.
                const other = matOf(state, ally);
                if (other) other.alliances = (other.alliances || []).filter(a => a !== mat.id);
                continue;
            }
            keep.push(ally);
        }
        mat.alliances = keep;
    }
    // §4.5 B2: Ill Health tokens come off the map boards; on this table they sit
    // on the General of a Realm (V5 wounds him during a Battle).
    const healed = [];
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (!mat || !mat.general) continue;
        if (mat.general.illHealth) {
            healed.push({ realm: mat.id, tokens: mat.general.illHealth });
            mat.general.illHealth = 0;
        }
    }
    const endedAge = state.turn.round >= EURulesData.ROUND.ROUNDS_PER_AGE;
    // §4.5 A5: Colonists for the Colonial Claims on the board, at most 4 a PR.
    const colonistsAdded = {};
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (!mat) continue;
        const gain = EUColonies.colonistGain(state, mat);
        mat.colonists = (mat.colonists || 0) + gain;
        if (gain) colonistsAdded[mat.id] = gain;
    }
    const report = {
        round: state.turn.round,
        age: state.turn.age,
        refreshed,
        colonists: colonistsAdded,
        hands: Object.fromEntries(Object.entries(state.hands || {}).map(([seat, hand]) => [seat, hand.length])),
        // What the board gave up in step B: Alliances that outgrew their Base Tax
        // and the Generals relieved of Ill Health.
        alliancesDropped: droppedAlliances,
        healed,
        endedAge,
    };
    state.rounds = (state.rounds || []).concat([report]);
    return report;
}

/**
 * The End of Age Routine — rules/04 §4.6, the part this slice can do faithfully:
 *  1-2. new Milestones for the new Age replace every old one;
 *  3.   Ideas of the new Age reach the display, and an unresearched, non-Basic
 *       face of the display is replaced by a face of the same type.
 * The Event deck of the new Age is dealt by `eventDeck(state, age, half)` from
 * the Scenario's own printed lists (§16, S2-01 prints 14 + 14 per Age), so step 1
 * of the printed order is the caller's `eventDeck` call on the new Age.
 * @returns {any}
 */
function runEndOfAge(state, age) {
    // §4.6 step 2: the Milestones of the old Age leave the game and four new
    // ones come from the decks of the new Age, one per deck.
    dealMilestones(state, age);
    const book = ideaDisplay(state);
    const faces = ideaFaces();
    const replaced = [];
    for (const deck of ['adm', 'dip', 'mil']) {
        const column = book.display[deck] || [];
        const fresh = column.slice();
        for (let i = 0; i < fresh.length; i++) {
            const id = fresh[i];
            const face = faces.find(f => f.id === id);
            if (!face || face.basic) continue;
            // A face that belongs to an earlier Age leaves the display for one of
            // the new Age that nobody has taken yet. A face with no printed Age
            // marker is available from the start of the game, so it leaves too.
            const taken = book.researched[id] || [];
            if (taken.length) continue;
            if (face.age && face.age >= age) continue;
            const next = faces.find(f => f.deck === deck && f.age === age
                && !column.includes(f.id) && !(book.researched[f.id] || []).length);
            if (next) {
                fresh[i] = next.id;
                replaced.push({ from: face.title, to: next.title });
            }
        }
        book.display[deck] = fresh;
    }
    // §18.6: every HRE Area is checked against who holds its Provinces now, so a
    // «Not HRE» token is placed or lifted the moment the board says so.
    const hre = sweepHreAreas(state);
    // §18.7: Age III onward, the Elector Areas decide the Empire's Religion.
    const religion = checkHreReligion(state);
    if (religion.changed) state.hreReligionLog = (state.hreReligionLog || []).concat([religion]);
    state.hreSweep = (state.hreSweep || []).concat([{ age, ...hre }]);
    return { age, replaced, hre, religion };
}

/**
 * Open the Action Phase: clean status, the Turn to the First Player.
 * The only place that resets `hasPassed`/`hasTakenTurn` on entering the phase.
 */
function beginActionPhase(state) {
    state.turn.order = [];
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats))) {
        mat.hasPassed = false;
        mat.hasTakenTurn = false;
        mat.extraTurns = 0;
    }
    state.turn.final = false;
    state.turn.seat = state.turn.first;
    state.pending = { kind: 'turn', seat: state.turn.seat };
}

/**
 * Hand the Turn to the next Realm, or close the Action Phase when everyone has
 * passed. Also moves the First Player token at the end of the Round (§4.5 B6).
 */
/**
 * @returns {{kind:string, data:any}} the journal line describing where the Turn went
 */
function advanceTurn(state, fromSeat) {
    if (allPassed(state)) {
        state.turn.phase = 'peace';
        state.turn.step = '';
        state.turn.seat = null;
        state.pending = { kind: 'phase', seat: null, phase: 'peace' };
        return { kind: 'phase', data: { phase: 'peace' } };
    }
    const next = nextAfter(state, fromSeat);
    // §20.2: a Turn that has just been taken is one of the two the remaining
    // player owes before it must Pass. The credit is set by the first Pass.
    const done = state.mats[fromSeat];
    if (done && done.extraTurns > 0) done.extraTurns -= 1;
    // The Diplomacy chart counts what it placed "this Turn" (nodes 10-11) and the
    // Naval chart remembers its node and whether it placed a Ship, so those
    // records live with the Turn, not with the mat, and die with it.
    delete state.turn.diplo;
    delete state.turn.naval;
    state.turn.seat = next;
    state.pending = { kind: 'turn', seat: next };
    return { kind: 'turn', data: { seat: next } };
}

/**
 * The First Player token for the next Round, by the printed rule:
 * the first to pass takes it; if the holder passed first, the second to pass does.
 * @returns {number|null}
 */
function nextFirstPlayer(state) {
    const order = state.turn.order || [];
    if (!order.length) return state.turn.first;
    // §20.2: "The First Player is allowed to retain the First Player token by
    // Passing first" — in the two-player variant the token is never taken from
    // the seat that passed first, which the standard rule does give away.
    if (twoPlayerVariant(state)) return order[0];
    if (order[0] !== state.turn.first) return order[0];
    return order.length > 1 ? order[1] : order[0];
}

/** Is this seat the one to act now? */
function isActive(state, seat) {
    return state.phase === 'play' && state.turn.phase === 'action' && state.turn.seat === seat;
}

/**
 * Pass: takes the Turn, pays the printed Ducats by the order of passing, and
 * hands the Turn on. The First Player token moves at the end of the Round, not
 * now — that is step B6 of the Cleanup Phase.
 */
// ---------------------------------------------------------------------------
//  M8 — the bot as a player at this table (rules/solo-bot-*). A bot is a seat
//  whose mat carries `bot: true`, and every command here is sent by that seat
//  like any other: the table sees a bot take its Turn, not a special mode.
//  The chart lives in EUBot (js/eu/EUBot.js); this section only moves the
//  printed pieces its answers ask for.
// ---------------------------------------------------------------------------

/** The mat of a bot seat, or a refusal naming what is missing. */
function botMat(state, ctx) {
    const gate = myMat(state, ctx.seat);
    if (!gate.mat) return { error: gate.error };
    if (!gate.mat.bot) return { error: 'место не бота: этим ходом распоряжается игрок' };
    if (!isActive(state, ctx.seat)) return { error: 'сейчас не ваш ход' };
    return { mat: gate.mat };
}

/** A small whole number of Prestige, never below the printed floor of 0. */
function addPrestige(mat, n) {
    mat.prestige = Math.max(0, (mat.prestige || 0) + (n | 0));
    return mat.prestige;
}

/**
 * The bot takes its Event Action (p. 9). The die decides WHICH card, exactly as the
 * chart prints it: 1 leftmost, 2 second, 3 rightmost, 4 an opponent's Event,
 * 5-6 no card of its own — then the card's option (A for its own, B for another's).
 *   {}
 */
EURules.add('botEvent', {
    hint: 'бот берёт событие раунда по своему броску кубика (solo §p. 9)',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        if (pickedEvent(state, mat)) return { ok: false, reason: 'событие этого раунда уже взято' };
        const row = (state.eventDisplay || []).filter(s => s.faceUp);
        if (!row.length) return { ok: false, reason: 'на столе нет открытых событий' };
        const roll = 1 + EUState.pick(state, 6);
        const card = id => eventById(id) || null;
        let slot = null;
        let own = false;
        if (roll === 1) slot = row[0];
        else if (roll === 2) slot = row[1] || row[0];
        else if (roll === 3) slot = row[row.length - 1];
        else if (roll === 4) {
            // "Opponent Event is revealed? Yes → Pick such Event … No → node 3."
            slot = row.find(s => card(s.id) && card(s.id).realm && card(s.id).realm !== mat.id) || null;
        }
        if (!slot) {
            // Node 3: own Event first, then the Event of an Opponent at War, then
            // the leftmost revealed one — the same order the page prints.
            slot = row.find(s => card(s.id) && card(s.id).realm === mat.id) || null;
            own = !!slot;
            if (!slot) {
                const atWar = new Set((state.wars || [])
                    .filter(w => (w.attacker === mat.id) || (w.defender === mat.id))
                    .map(w => (w.attacker === mat.id ? w.defender : w.attacker)));
                slot = row.find(s => card(s.id) && atWar.has(card(s.id).realm)) || row[0];
            }
        }
        const picked = card(slot.id);
        if (!picked) return { ok: false, reason: 'карты события нет в данных: ' + slot.id };
        // "Resolve option B) on Event" for another Realm's card, "option A)" for its
        // own. A card with one option has one key, and A is that one.
        const mine = picked.realm === mat.id;
        const options = picked.options || [];
        const want = mine ? (options.find(o => /^A$/i.test(o.choice || '')) || options[0])
            : (options.find(o => /^B$/i.test(o.choice || '')) || options[options.length - 1]);
        const res = EURules.apply(state, { t: 'takeEvent', event: slot.id, option: want ? (want.key || want.choice) : undefined },
            { seat: ctx.seat, now: ctx.now });
        // Taking an Event spends the Turn; the bot's own counter is what the chart
        // reads, and `takeEvent` already moved the Turn on.
        if (!res.ok) return res;
        const ducats = slot.ducats || 0;
        mat.botPower = (mat.botPower || 0) + ducats;
        return { ok: true, log: res.result && res.result.log ? res.result.log : { kind: 'bot', data: { roll } } };
    },
});

/**
 * Node 8/12 of the chart without a legal Action: "Spend 1 [Bot Power], Score
 * 1 [Prestige] → END TURN".
 *   {}
 */
EURules.add('botScore', {
    hint: 'бот тратит 1 силу и получает 1 престиж, если у карты нет действия (solo §p. 7)',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        if (left < 1) return { ok: false, reason: 'у бота нет свободной силы' };
        mat.botSpent = (mat.botSpent || 0) + 1;
        addPrestige(mat, 1);
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'Score', prestige: 1,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * The Card Action at War or out of it (nodes 9-12). The Bot Card of the deck names
 * the Action; the Action itself is taken by its own command, which the bot then
 * sends on its next Tick. Power is spent here, once per card, as the card prints.
 *   { id: the Bot Card }
 */
EURules.add('botCard', {
    hint: 'бот берёт карту колоды и платит её силу (solo §p. 7)',
    fields: { id: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const card = EUBot.deck().find(c => c.id === cmd.id) || null;
        if (!card) return { ok: false, reason: 'такой карты бота нет: ' + cmd.id };
        // "If Bot has less [Bot Power] left than card's cost, spend remaining and
        // execute card" — the page's own footnote.
        const left = Math.max(0, (mat.botPower || 0) - (mat.botSpent || 0));
        const paid = Math.min(left, card.power);
        mat.botSpent = (mat.botSpent || 0) + paid;
        // The card leaves the deck; a deck that runs out is shuffled back by the
        // Cleanup Phase, which is what "All Bot decks are reshuffled" means.
        mat.botDeck = (mat.botDeck || []).filter(id => id !== card.id);
        const next = EUBot.cardAction(state, ctx.seat, card);
        // "Event" on a card IS the Event Action of p. 9: the bot takes it now.
        if (EUBot.actionKey(next.action) === 'Event' && !EUBot.pickedEvent(state, mat)) {
            const res = EURules.apply(state, { t: 'botEvent' }, { seat: ctx.seat, now: ctx.now });
            if (res.ok) {
                return { ok: true, log: { kind: 'bot', data: { card: card.id, paid,
                    action: 'Event', page: next.page, why: next.why } } };
            }
            return res;
        }
        // A chart this slice DOES carry is played now, inside the card's own Turn:
        // the card is paid above, and the chart's steps follow as their own
        // commands (the Military card is the first of them, p. 10).
        const carried = { Military: 'military', Diplomacy: 'diplomacy', 'Papal Curia': 'papal', Naval: 'naval',
            Unrest: 'unrest', Convert: 'convert', Focus: 'focus', Idea: 'idea', Spy: 'spy', Explore: 'explore' };
        if (carried[EUBot.actionKey(next.action)]) {
            // The chart is played inside the card's own Turn: it stays "open" on
            // the mat until one of its Questions answers END TURN, and every step
            // of it is a command of the table (`botClaim`, `botRecruit`, …).
            const which = carried[EUBot.actionKey(next.action)];
            mat.botChart = which;
            // A new Action rolls its own die: the previous Turn's roll is gone.
            mat.botRoll = null;
            return { ok: true, log: { kind: 'bot', data: { card: card.id, paid,
                action: next.action, page: next.page, why: next.why, chart: which } } };
        }
        // Cards whose Action opens a page this table walks are started here: the
        // six charts of pages 13-14 (Unrest, Convert, Focus, Idea, Spy, Explore)
        // run inside the card's own Turn, exactly like the Military card's page.
        const pages = { Unrest: 'unrest', Convert: 'convert', Focus: 'focus', Idea: 'idea',
            Spy: 'spy', Explore: 'explore' };
        const page = pages[EUBot.actionKey(next.action)] || null;
        if (page) {
            mat.botChart = page;
            mat.botChartCard = { id: card.id, action: card.first || card.second || card.war || '',
                paid: card.power | 0 };
            mat.botRoll = null;
            // Explore and Spy open on a fact of the board, and page 14's four open
            // on the card's own Focus or target: the chart takes its first step
            // inside this very Turn.
            const first = EUBot.adminMove(state, ctx.seat, page);
            if (first) {
                const res = EURules.apply(state, first.cmd, { seat: ctx.seat, now: ctx.now });
                if (res.ok) {
                    return { ok: true, log: { kind: 'bot', data: { card: card.id, paid,
                        action: next.action, page: next.page, why: next.why, chart: page,
                        first: first.cmd.t } } };
                }
                // A step the table refuses ends the page and the Turn, with its
                // reason in the journal — never a silent pass.
                mat.botChart = null;
                mat.hasTakenTurn = true;
                if (state.turn.final) mat.hasPassed = true;
                const moved = advanceTurn(state, ctx.seat);
                return { ok: true, log: { kind: 'bot', data: { card: card.id, paid,
                    action: next.action, page: next.page, why: first.why, chart: page,
                    refused: res.reason, next: moved.data.seat === undefined ? null : moved.data.seat } } };
            }
        }
        // Every printed Bot Action chart ends in END TURN, and a card is one Turn.
        // A chart this slice does not carry yet is named, never faked: the card is
        // paid and spent, the Turn ends, and the journal says which page is missing.
        const chart = EUBot.CHART_LATER[EUBot.actionKey(next.action)] || null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { card: card.id, paid,
            action: next.action, page: next.page, why: next.why, chart,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * A Bot Action that is not one of the printed charts of this build (Colonize,
 * Explore, Spy): the command refuses with the booklet's own reason, so the bot's
 * plan can move on instead of the table looking stuck.
 *   { action: 'Colonize' }
 */
EURules.add('botAction', {
    hint: 'действие бота, которого в этой сборке нет: отказ называет причину',
    fields: { action: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const why = EUBot.NOT_IN_BUILD[cmd.action] || EUBot.CHART_LATER[cmd.action];
        if (!why) return { ok: false, reason: 'такого действия у бота нет: ' + cmd.action };
        return { ok: false, reason: cmd.action + ': ' + why };
    },
});

/**
 * The Explore chart (p. 13) of the Solo & Bot booklet. Eight Questions, and the
 * page's own steps: the Quest for the New World researched for free, the
 * Exploration die, a Claim on a Territory that matches it, and the close that
 * scores what the Bot found. The three printed shapes of this chart are:
 *   * node 6 "Yes" — a Claim on an eligible Territory, 2 Prestige;
 *   * node 6 "No"  — a Claim on a suitable Distant Province, and a Colonist;
 *   * node 9 "No"  — 2 + Colonists Prestige, the Colonists and Claims discarded.
 *   { action, area?, roll?, ship? }
 */
EURules.add('botExplore', {
    hint: 'бот исследует по печатной схеме: бросок, щит, престиж (solo §p. 13)',
    fields: { action: 'string', area: 'string?', ship: 'object?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const K = EUColonies;
        const B = EURulesData.BOT;
        const action = String(cmd.action || '');
        if (action === 'quest') {
            // "Research the Quest for the New World Idea for free. (Score [Prestige]
            // as normal and update Bot's Idea Track)"
            const face = ((typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.ideas) || [])
                .find(i => i.title === B.EXPLORE_IDEA);
            if (!face) return { ok: false, reason: 'идеи «' + B.EXPLORE_IDEA + '» нет в данных' };
            if ((mat.ideas || []).includes(face.id)) {
                return { ok: false, reason: 'бот уже исследовал «' + B.EXPLORE_IDEA + '»' };
            }
            mat.ideas = (mat.ideas || []).concat([face.id]);
            state.ideas = state.ideas || { display: { adm: [], dip: [], mil: [] }, researched: {} };
            state.ideas.researched[face.id] = (state.ideas.researched[face.id] || []).concat([ctx.seat]);
            addPrestige(mat, EURulesData.IDEAS.PRESTIGE);
            mat.botChart = null;
            mat.hasTakenTurn = true;
            if (state.turn.final) mat.hasPassed = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'ExploreQuest',
                idea: face.id, prestige: EURulesData.IDEAS.PRESTIGE,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        if (action === 'sail') {
            // Node 4 "Can place a Ship in a Sea Zone where it can Explore? Yes →
            // Place Ship in such a Sea Zone. (Prefer adjacent to new Distant Trade
            // Node when possible) → Triggers a Naval Battle? … → END TURN."
            const to = EUGeography.seaName(cmd.ship && cmd.ship.to);
            if (!to) return { ok: false, reason: 'такой морской зоны нет' };
            const zones = EUBotNaval.zones(state, mat);
            if (zones.includes(to)) return { ok: false, reason: 'в этой зоне уже стоят корабли бота' };
            const near = new Set();
            for (const z of zones) for (const n of EUBotNaval.near(state, z)) near.add(n);
            for (const z of EUBotNaval.portZones(state, mat)) near.add(z);
            if (!near.has(to) && zones.length) {
                return { ok: false, reason: 'зона не рядом с кораблём или портом бота' };
            }
            addUnits(mat, to, B.NAVAL_SHIP, 1, false);
            const naval = state.turn.naval = state.turn.naval || {};
            naval[mat.id] = Object.assign({}, naval[mat.id] || {}, { placed: true, node: null });
            const hostile = EUBotNaval.hostile(state, mat, to);
            const battle = hostile ? startBattle(state, to, ctx.seat, null) : null;
            mat.botChart = null;
            mat.hasTakenTurn = true;
            if (state.turn.final) mat.hasPassed = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'ExploreSail', to,
                battle: !!battle, strength: battle ? battle.strength : null,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        if (action === 'hazard') {
            // Node 5's No: "Remove a Ship from a Distant Continent (if any) → END
            // TURN." The Ship that comes off is the first the mat has on a Distant
            // Sea Zone, in zone order, so a seed replays the same loss.
            const zones = [...K.distantZones(state)].sort();
            let removed = null;
            for (const zone of zones) {
                if (shipCount(mat, zone, 'lightShip') > 0) { removed = { zone, type: 'lightShip', count: 1 }; break; }
                if (shipCount(mat, zone, 'heavyShip') > 0) { removed = { zone, type: 'heavyShip', count: 1 }; break; }
                if (shipCount(mat, zone, 'galley') > 0) { removed = { zone, type: 'galley', count: 1 }; break; }
            }
            if (removed) takeUnits(mat, removed.zone, removed.type, 1, false);
            mat.exploreRoll = null;
            mat.botChart = null;
            mat.hasTakenTurn = true;
            if (state.turn.final) mat.hasPassed = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'ExploreHazard', removed,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        if (action === 'claim') {
            // Node 6: "Place [Claim] on an eligible Territory. Score 2 [Prestige]" —
            // or, for a Distant Province, the Claim without the Territory's score.
            let area = K.upper(cmd.area);
            if (!area) {
                // "No → Any eligible Distant Provinces to discover?" — the Areas of
                // the Distant NPRs, the Town-bearing Areas and the Territories next
                // to the Realm or its Ships, in alphabetical order (Choice Process).
                const own = K.ownAreas(state, mat);
                const zones = new Set(EUBotNaval.zones(state, mat));
                const candidates = new Set();
                for (const row of EUGeography.snapshot(state).areas || []) {
                    if (!row || !row.distant || !row.name) continue;
                    const name = row.name;
                    const near = [...K.near(state, name)].some(a => own.has(a));
                    const bySea = (row.ports || []).some(z => zones.has(K.upper(z)));
                    if (!near && !bySea) continue;
                    if ((mat.claims || []).map(K.upper).includes(name)) continue;
                    if (!EUColonies.vacant(state, name) && K.territoryNumber(name, state) !== null) continue;
                    candidates.add(name);
                }
                area = [...candidates].sort()[0] || '';
                if (!area) return { ok: false, reason: 'подходящей дальней области для щита нет' };
            }
            const number = K.territoryNumber(area, state);
            if (number === null) {
                // A Distant Province: the printed "Any eligible Distant Provinces to
                // discover?" branch. The Claim is placed and a Colonist comes along.
                const row = EUSiege.province(state, cmd.area);
                if (!row) return { ok: false, reason: 'такой провинции на карте нет' };
                const own = K.ownAreas(state, mat);
                const nearIt = [...K.near(state, area)].some(a => own.has(a));
                mat.claims = (mat.claims || []).concat([area]);
                const out = { action: 'ExploreClaim', area, territory: false, near: nearIt };
                mat.botChart = null;
                mat.hasTakenTurn = true;
                if (state.turn.final) mat.hasPassed = true;
                const moved = advanceTurn(state, ctx.seat);
                out.next = moved.data.seat === undefined ? null : moved.data.seat;
                return { ok: true, log: { kind: 'bot', data: out } };
            }
            const mine = (mat.claims || []).map(c => K.upper(c));
            if (mine.includes(area)) return { ok: false, reason: 'щит в этой области уже есть' };
            mat.claims = (mat.claims || []).concat([area]);
            addPrestige(mat, B.EXPLORE_TERRITORY_PRESTIGE);
            // "If this is the first [Claim] on this Distant Continent, add all
            // matching Trade cards" (§12.6): the cards a Scenario set aside come
            // back into the deck, shuffled with the discard pile.
            const first = !(mat.explored || []).includes(area);
            mat.explored = (mat.explored || []).concat([area]);
            const cardsBack = openDistantTrade(state, area);
            mat.botChart = null;
            mat.hasTakenTurn = true;
            if (state.turn.final) mat.hasPassed = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'ExploreClaim', area,
                territory: true, prestige: B.EXPLORE_TERRITORY_PRESTIGE, first: !!first,
                cardsBack,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        if (action === 'gain') {
            // Node 9's Yes: "Gain 1 [Bot Power] + 1 [Colonist]".
            mat.botPower = (mat.botPower || 0) + B.EXPLORE_NO_CONNECT_POWER;
            mat.colonists = (mat.colonists || 0) + B.EXPLORE_NO_CONNECT_COLONISTS;
            mat.botChart = null;
            mat.hasTakenTurn = true;
            if (state.turn.final) mat.hasPassed = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'ExploreGain',
                power: B.EXPLORE_NO_CONNECT_POWER, colonists: B.EXPLORE_NO_CONNECT_COLONISTS,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        if (action === 'close') {
            // Node 9's No: "Score [Prestige] = 2 + [Colonists]. Discard Bot's
            // [Colonists] + Colonial [Claims]".
            const claims = K.colonialClaims(state, mat);
            const colonists = mat.colonists || 0;
            const prestige = B.EXPLORE_CLOSE_PRESTIGE + colonists;
            addPrestige(mat, prestige);
            mat.claims = (mat.claims || []).filter(c => !claims.includes(c));
            mat.colonists = 0;
            mat.botChart = null;
            mat.hasTakenTurn = true;
            if (state.turn.final) mat.hasPassed = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'ExploreClose',
                prestige, colonists, claims: claims.length,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        return { ok: false, reason: 'такого шага схемы Explore нет: ' + action };
    },
});

/**
 * The Unrest chart's first answer (p. 14 node 1): "Remove [Unrest] from 2
 * Provinces Owned by Bot. (Prefer Capital, then Large [Town])". The Areas the
 * chart names are cleared Town by Town, in the order the page prints.
 *   { areas: ['LEON', …] }
 */
EURules.add('botClearUnrest', {
    hint: 'бот снимает беспокойство в двух своих городах (solo §p. 14, узел 1)',
    fields: { areas: 'array?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const areas = new Set((Array.isArray(cmd.areas) ? cmd.areas : [])
            .map(a => String(a || '').toUpperCase()).filter(Boolean));
        const want = Math.min(EURulesData.BOT.UNREST_REMOVE, areas.size || EURulesData.BOT.UNREST_REMOVE);
        const rows = (mat.towns || []).filter(t => t.unrest === true
            && (!areas.size || areas.has(String(t.area || '').toUpperCase())));
        const rank = t => (t.capital ? 0 : t.size === 'large' ? 1 : 2);
        rows.sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)));
        const cleared = [];
        for (const town of rows) {
            if (cleared.length >= want) break;
            const off = removeUnrest(mat, town.name);
            if (off) cleared.push(off.name);
        }
        if (!cleared.length) return { ok: false, reason: 'снимать беспокойство не с чего' };
        mat.botChart = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'ClearUnrest', cleared,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * The Unrest chart's last answer (p. 14 node 4): "Place [Core] in eligible Area
 * with highest total Tax Value.¹ Remove all other Bots' [Claims] from Areas where
 * [Cores] are placed." The page prints no Power for it; the footnote only says the
 * other Bots lose their Claims there, which is the token this writes.
 *   { area, remove?: the Area whose Core is taken off }
 */
EURules.add('botCore', {
    hint: 'бот ставит жетон ядра в своей области (solo §p. 14, узел 4)',
    fields: { area: 'string', remove: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const area = String(cmd.area || '').toUpperCase();
        if (!area) return { ok: false, reason: 'не указана область' };
        if (!EURules.ownsAllProvinces(state, mat.id, area)) {
            return { ok: false, reason: 'держава владеет не всеми провинциями области' };
        }
        mat.cores = mat.cores || [];
        if (mat.cores.some(a => String(a).toUpperCase() === area)) {
            return { ok: false, reason: 'ядро в этой области уже стоит' };
        }
        const removed = [];
        if (cmd.remove) {
            const off = String(cmd.remove).toUpperCase();
            mat.cores = mat.cores.filter(a => String(a).toUpperCase() !== off);
            removed.push(off);
        }
        mat.cores.push(area);
        // Footnote 1: the other Bots' Claims in that Area come off the table.
        for (const [key, other] of Object.entries(state.mats || {})) {
            if (!other || other === mat || !other.bot) continue;
            const had = (other.claims || []).filter(a => String(a).toUpperCase() === area);
            if (!had.length) continue;
            other.claims = (other.claims || []).filter(a => String(a).toUpperCase() !== area);
            if (other.claimNos) delete other.claimNos[area];
            removed.push(...had.map(() => area));
            void key;
        }
        mat.botChart = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'Core', area, removed,
            cores: mat.cores.length, next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * The Convert chart's last answer (p. 14 node 3): "Convert Area to State
 * Religion. Score 2 [Prestige]." The conversion itself is the table's own
 * `convertArea` (the same price of 2 Administrative Power and 3 Ducats), and the
 * chart only adds the printed Prestige on top of it.
 *   { area }
 */
EURules.add('botConvert', {
    hint: 'бот обращает область по схеме и получает 2 престижа (solo §p. 14)',
    fields: { area: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const res = EURules.apply(state, { t: 'convertArea', area: cmd.area }, ctx);
        if (!res.ok) return res;
        const mat = state.mats[ctx.seat];
        addPrestige(mat, EURulesData.BOT.CONVERT_PRESTIGE);
        mat.botChart = null;
        return { ok: true, log: { kind: 'bot', data: { action: 'Convert', area: cmd.area,
            prestige: EURulesData.BOT.CONVERT_PRESTIGE,
            converted: res.result && res.result.log ? res.result.log.data : null } } };
    },
});

/**
 * The Convert chart's node 2: "Change State Religion to majority Religion. Gain
 * 1 [Bot Power]. (Lose 3 [Prestige] and one [Royal Marriage]. Move 5 [Influence].
 * Add [Unrest] and roll Rebel Dice.)²" — the procedure is the table's own
 * `stateReligion`, and the chart adds the Power and the Rebel Dice.
 *   { religion }
 */
EURules.add('botStateReligion', {
    hint: 'бот меняет государственную веру по схеме (solo §p. 14, узел 2)',
    fields: { religion: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const res = EURules.apply(state, { t: 'stateReligion', religion: cmd.religion }, ctx);
        if (!res.ok) return res;
        const mat = state.mats[ctx.seat];
        mat.botPower = (mat.botPower || 0) + 1;
        mat.botChart = null;
        return { ok: true, log: { kind: 'bot', data: { action: 'StateReligion',
            religion: cmd.religion, power: 1,
            changed: res.result && res.result.log ? res.result.log.data : null } } };
    },
});

/**
 * The Focus chart's placement (p. 14 node 1): "Place the [Bot Power] spent in
 * this Focus area" — the Power is banked as Cubes in the Area of the Bot Mat.
 *   { focus: 'Economic', amount?: n }
 */
EURules.add('botFocus', {
    hint: 'бот кладёт силу в поле Focus (solo §p. 14, узел 1)',
    fields: { focus: 'string', amount: 'int?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const focus = String(cmd.focus || '');
        if (!EUBotAdmin.FOCUSES.includes(focus)) {
            return { ok: false, reason: 'на планшете бота нет поля Focus «' + focus + '»' };
        }
        const amount = Math.max(1, cmd.amount | 0 || EURulesData.BOT.FOCUS_MIN_POWER);
        const book = EUBotAdmin.focus(state, mat);
        book[focus].cubes += amount;
        mat.botChart = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'Focus', focus,
            amount, cubes: book[focus].cubes,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * The Focus chart's close (p. 14 node 3): "Score Milestone matching Focus type.
 * Gain 2 [Bot Power] and score [Prestige] as normal → Discard all [Cubes] from
 * Focus area", or, with no such Milestone, "Score 3 [Prestige] → Discard all
 * [Cubes]". The Milestone itself is scored through the table's own command.
 *   { focus, milestone?: id }
 */
EURules.add('botScoreFocus', {
    hint: 'бот считает веху своего поля Focus и снимает кубы (solo §p. 14, узел 3)',
    fields: { focus: 'string', milestone: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const focus = String(cmd.focus || '');
        const book = EUBotAdmin.focus(state, mat);
        if (!book[focus]) return { ok: false, reason: 'на планшете бота нет поля Focus «' + focus + '»' };
        const cubes = book[focus].cubes;
        const out = { action: 'ScoreFocus', focus, cubes, milestone: null };
        if (cmd.milestone) {
            const res = EURules.apply(state, { t: 'botMilestone', id: cmd.milestone }, ctx);
            if (!res.ok) return res;
            out.milestone = cmd.milestone;
            out.scored = res.result && res.result.log ? res.result.log.data : null;
            mat.botPower = (mat.botPower || 0) + EURulesData.BOT.FOCUS_MILESTONE_POWER;
            out.power = EURulesData.BOT.FOCUS_MILESTONE_POWER;
        } else {
            addPrestige(mat, EURulesData.BOT.FOCUS_MILESTONE_PRESTIGE);
            out.prestige = EURulesData.BOT.FOCUS_MILESTONE_PRESTIGE;
        }
        book[focus].cubes = 0;
        mat.botChart = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        out.next = moved.data.seat === undefined ? null : moved.data.seat;
        return { ok: true, log: { kind: 'bot', data: out } };
    },
});

/**
 * The Idea chart's last answer (p. 14 node 4): "Pick Idea matching Focus type. …
 * Score [Prestige] as normal." The Research is the table's own command; the page
 * only chooses the face.
 *   { idea }
 */
EURules.add('botResearch', {
    hint: 'бот исследует идею по схеме Focus (solo §p. 14, узел 4)',
    fields: { idea: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const res = EURules.apply(state, { t: 'research', idea: cmd.idea }, ctx);
        if (!res.ok) return res;
        const mat = state.mats[ctx.seat];
        mat.botChart = null;
        mat.ideaRoll = null;
        return { ok: true, log: { kind: 'bot', data: { action: 'Research', idea: cmd.idea,
            researched: res.result && res.result.log ? res.result.log.data : null } } };
    },
});

/**
 * The Spy chart (p. 13): "Covert Action: Add 2 [Unrest] to Opponent's [Towns]" or,
 * with 3+ Unrest already there, "Opponent must roll Rebel Dice". The Unrest is the
 * printed token, and the Rebel Dice are the table's own (`rollRebels`).
 *   { target, area?: 'ROLL' | a name }
 */
EURules.add('botSpy', {
    hint: 'бот ведёт тайное действие: беспокойство соперника или кубики (solo §p. 13)',
    fields: { target: 'string', area: 'string?', roll: 'bool?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const target = matOf(state, String(cmd.target || ''));
        if (!target) return { ok: false, reason: 'такой державы за столом нет: ' + cmd.target };
        const atWar = (state.wars || []).some(w => !w.ended
            && ((w.attacker === mat.id && w.defender === target.id)
                || (w.defender === mat.id && w.attacker === target.id)));
        if (cmd.roll) {
            if (!atWar) return { ok: false, reason: 'кубики повстанцев — в войне' };
            const rolled = EURules.apply(state, { t: 'rollRebels' }, { seat: ctx.seat });
            if (!rolled.ok) return rolled;
            mat.botChart = null;
            return { ok: true, log: { kind: 'bot', data: { action: 'SpyRoll', target: target.id,
                rolled: rolled.result && rolled.result.log ? rolled.result.log.data : null } } };
        }
        // "Covert Action: Add 2 [Unrest] to Opponent's [Towns]" — the Areas of the
        // Opponent's Towns, read in the printed order (Capital, then Large).
        const want = Array.isArray(cmd.area) ? cmd.area : (cmd.area ? [cmd.area] : []);
        const rows = EUBotAdmin.spyTargets(state, mat, target.id);
        const areas = want.length ? want.map(a => String(a).toUpperCase()) : rows.slice(0, EURulesData.BOT.SPY_UNREST_ADD)
            .map(t => String(t.area || t.name).toUpperCase());
        const added = [];
        for (const area of areas) {
            if (added.length >= EURulesData.BOT.SPY_UNREST_ADD) break;
            const got = addUnrestSomewhereIn(state, target, area, 1);
            added.push(...got.added);
        }
        if (!added.length) return { ok: false, reason: 'в городах соперника некуда положить беспокойство' };
        mat.botChart = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'Spy', target: target.id, added,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * The Siege Action (p. 8): "Siege Hostile Provinces of up to 3 Tax Value … Spend
 * 1 [Bot Power] per Tax Value sieged." The bot picks the first Province of its
 * Army's Area that the printed preference names (own Core Occupied by an Enemy,
 * then any Opponent's Town, then an NPR's), and does one point of Tax per Tick.
 *   {}
 */
EURules.add('botSiege', {
    hint: 'бот осаждает по печатной схеме: до 3 налога, 1 сила за налог (solo §p. 8)',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const found = EUBot.armyToSiege(state, mat);
        if (!found) return { ok: false, reason: 'армия стоит не там, где есть что осаждать' };
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        if (left < 1) return { ok: false, reason: 'у бота нет свободной силы на осаду' };
        // The chart's preference, in its own order: the bot's own Core Province
        // held by an Enemy, then any Opponent's Town, then an NPR's Province.
        const rows = found.provinces.slice().sort((a, b) => siegeRank(state, mat, a) - siegeRank(state, mat, b));
        // "Siege Hostile Provinces of up to 3 Tax Value … Spend 1 [Bot Power] per
        // Tax Value sieged. Bot ignores Siege Strength."
        const picked = [];
        let tax = 0;
        let power = 0;
        for (const row of rows) {
            const value = EUSiege.taxValue(row);
            // "If Bot only has 1 [Bot Power] and no Small Provinces to Siege, it
            // Sieges a Large Province" — one point of Power still buys the big one.
            const price = Math.max(1, Math.min(value, left - power));
            if (power >= left) break;
            if (tax + value > EURulesData.BOT.SIEGE_TAX) break;
            picked.push(row);
            tax += value;
            power += price;
        }
        if (!picked.length) return { ok: false, reason: 'в этой области нечего осаждать за ' + left + ' силы' };
        mat.botSpent = (mat.botSpent || 0) + power;
        const taken = [];
        for (const row of picked) {
            const got = occupyProvince(state, mat, ctx.seat, row);
            if (got) taken.push({ name: row.name, owner: row.owner, size: row.size, tax: EUSiege.taxValue(row) });
        }
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        // "At War, or has [Towns] with [Unrest] … in this Area? Yes → END TURN;
        // No → Remove Army from map." The mat's Army list is the map here, so an
        // Area with nothing left to besiege takes the miniature off.
        const stillHostile = EUSiege.provinces(state).some(p => String(p.area).toUpperCase()
            === String(found.where).toUpperCase() && p.owner !== mat.id
            && (p.owner === 'npr' ? warBetween(state, mat.id, p.npr) : warBetween(state, mat.id, p.owner)));
        const unrestHere = (mat.towns || []).some(t => String(t.area || t.name).toUpperCase()
            === String(found.where).toUpperCase() && t.unrest);
        // "At War, or has [Towns] with [Unrest] on them in this Area? Yes → END
        // TURN; No → Remove Army from map." The mat keeps its Armies, so standing
        // down is written on the Army itself (`onMap: false`), not deleted.
        const standDown = !stillHostile && !unrestHere && !atWarEverywhere(state, mat);
        const army = (mat.armies || []).find(a => String(a.where).toUpperCase() === String(found.where).toUpperCase());
        if (army) army.onMap = !standDown;
        const stoodDown = !!standDown;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'Siege', area: found.where,
            provinces: taken, tax, power, stoodDown,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/** Is this Realm at War with anybody at all? (The Siege chart's second question.) */
function atWarEverywhere(state, mat) {
    return (state.wars || []).some(w => w.attacker === mat.id || w.defender === mat.id);
}

/** The printed order of the Siege chart: own Core, then an Opponent, then an NPR. */
function siegeRank(state, mat, row) {
    const ownCore = (mat.cores || []).some(a => String(a).toUpperCase() === String(row.area).toUpperCase());
    if (ownCore) return 0;
    if (row.owner === 'npr') return 2;
    void state;
    return 1;
}

/**
 * Lay this Realm's occupation token on one Province — the same token the `siege`
 * command lays, so a bot's Siege and a player's Siege cannot disagree.
 * @returns {boolean} whether anything was taken
 */
function occupyProvince(state, mat, seat, row) {
    if (!Array.isArray(mat.occupied)) mat.occupied = [];
    if (mat.occupied.some(o => String(o.name).toLowerCase() === String(row.name).toLowerCase())) return false;
    if (row.owner === 'npr') {
        mat.occupied.push({ name: row.name, owner: 'npr', npr: row.npr, size: row.size });
        return true;
    }
    const owner = ownerOfProvince(state, row.name);
    const town = owner && townOf(owner, row.name);
    if (!town) return false;
    town.occupiedBy = { seat, realm: mat.id, size: town.size };
    town.unrest = true;
    mat.occupied.push({ name: town.name, owner: owner.id, size: town.size });
    return true;
}

/**
 * The Defend Action (p. 8) at its first printed branch the table can take: the
 * recruits of node 4 — "Spend 2 [Bot Power] to recruit 7/9/11 Units", the number
 * of the difficulty row. Then the Turn ends; the Battle itself is the table's.
 *   {}
 */
EURules.add('botDefend', {
    hint: 'бот защищается по схеме: наём за 2 силы и бой в своей области (solo §p. 8)',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const sheet = EUBot.sheet(state, mat);
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        // "Bots always have a minimum of 3 [Manpower]", and they never exhaust it.
        mat.manpowerAvailable = Math.max(EURulesData.BOT.MIN_MANPOWER, mat.manpowerAvailable || 0);
        const invaders = EUBot.underAttack(state, mat);
        const mine = landUnits(mat);
        // Node 3: "Army ≥ 2x any Invading force?" — the largest force decides.
        const largest = invaders.reduce((n, x) => Math.max(n, x.force || 0), 0);
        let recruited = 0;
        let why = 'врагов нет: ход кончен';
        if (invaders.length && mine < largest * EURulesData.BOT.ARMY_RATIO
            && left >= EURulesData.BOT.DEFEND_POWER && (mat.manpowerAvailable || 0) > 0) {
            // Node 4: "Spend 2 [Bot Power] to recruit 7/9/11 Units" — the row of
            // the difficulty, taken from Manpower, in the Area they defend.
            const want = Math.min(sheet.units || 0, mat.manpowerAvailable);
            const where = defenseArea(mat, invaders);
            mat.botSpent = (mat.botSpent || 0) + EURulesData.BOT.DEFEND_POWER;
            mat.manpowerAvailable -= want;
            if (where) addUnits(mat, where, 'infantry', want, false);
            recruited = want;
            why = 'армия слабее врага вдвое: наём за ' + EURulesData.BOT.DEFEND_POWER + ' силы';
        } else {
            // Nodes 5-7 and 13: the Army stands where the Invaders are and takes
            // the Battle; the Battle itself is the table's own `fight`.
            const spot = invaders.find(x => x.kind === 'realm' && x.force > 0) || invaders[0] || null;
            const army = landArmy(mat);
            if (spot && army && String(army.where).toUpperCase() !== String(spot.area).toUpperCase()) {
                // "The DEFEND Action allows the Bot's Army to 'teleport' inside its
                // own Realm if necessary" (p. 5) — into its own Area, and into the
                // one the Invaders stand in.
                army.where = spot.area;
                army.onMap = true;
            }
            why = invaders.length ? 'армия стоит там, где враг: бой за столом' : why;
        }
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        mat.botChart = null;
        const fighters = (state.battles || []).filter(b => b.open).length;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'Defend', recruited,
            level: sheet.level, invaders: invaders.length, battles: fighters, why,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * The Area the Defend chart recruits into and fights in: where the Invaders
 * stand, or — with no Invader on the map — the Town of its own that is Occupied,
 * then its Capital Area ("Prefer Area with the highest Tax Value of own [Towns]
 * that are Occupied by Enemies/Rebels, then own Capital Area", node 10).
 */
function defenseArea(mat, invaders) {
    const spot = (invaders || []).find(x => x.area) || null;
    if (spot) return String(spot.area).toUpperCase();
    const held = (mat.towns || []).find(t => t.occupiedBy) || null;
    const area = held ? (held.area || held.name) : (mat.towns || []).map(t => t.area || t.name)[0];
    return String(area || '').toUpperCase();
}

/** The Army of a mat that carries Land Units — the one a chart moves. */
function landArmy(mat) {
    return (mat.armies || []).find(a => (a.units || []).some(u => EURulesData.ARMY.LAND.includes(u.type)
        && (u.count || 0) > 0)) || (mat.armies || [])[0] || null;
}

/** The Land Units of a mat, wherever its Armies stand. */
function landUnits(mat) {
    return (mat.armies || []).reduce((n, a) => n + (a.units || [])
        .filter(u => EURulesData.ARMY.LAND.includes(u.type))
        .reduce((k, u) => k + (u.count || 0), 0), 0);
}

/**
 * Declare War as a bot does it (p. 10, node 9): the Claim is the Casus Belli, the
 * War costs Bot Power and not Monarch Power (a bot has none), and the Turn goes on
 * to the Army the chart then walks — so the War itself does not end the Turn.
 *   { realm: id, cost?: Bot Power }
 */
EURules.add('botDeclareWar', {
    hint: 'бот объявляет войну по щиту за силу (solo §p. 10, узел 9)',
    fields: { realm: 'string', cost: 'int?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const other = matOf(state, cmd.realm);
        const npr = !other && EUNpr.isNpr(state, cmd.realm) ? cmd.realm : null;
        if (!other && !npr) return { ok: false, reason: 'такой державы нет: ' + cmd.realm };
        const id = cmd.realm;
        if (id === mat.id) return { ok: false, reason: 'себе войну не объявляют' };
        if ((mat.alliances || []).includes(id)) return { ok: false, reason: 'на союзника войну не объявляют' };
        if (truceBetween(state, state.turn.round, mat.id, id)) {
            return { ok: false, reason: 'перемирие ещё держится' };
        }
        if (warBetween(state, mat.id, id)) return { ok: false, reason: 'война уже идёт' };
        const cost = Math.max(0, cmd.cost | 0);
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        if (cost > left) return { ok: false, reason: `нужно ${cost} силы, а свободно ${left}` };
        mat.botSpent = (mat.botSpent || 0) + cost;
        state.wars = (state.wars || []).concat([{
            id: 'war-' + ((state.warSeq || 0) + 1),
            attacker: mat.id, defender: id,
            since: { age: state.turn.age, round: state.turn.round },
            casus: true,
            npr: npr || undefined,
        }]);
        state.warSeq = (state.warSeq || 0) + 1;
        // "DoW on a Bot": a targeted bot gains Power up to its printed minimum and
        // recruits at once (p. 5). A War on a human player is the table's own.
        const defenders = Object.entries(state.mats || {}).filter(([, m]) => m && m.id === id);
        const notes = [];
        for (const [key, target] of defenders) {
            if (!target.bot) continue;
            const level = EUBot.level(target.botLevel);
            const floor = level ? level.minPower : 0;
            if ((target.botPower || 0) < floor) {
                notes.push({ seat: Number(key), power: floor - (target.botPower || 0) });
                target.botPower = floor;
            }
        }
        return { ok: true, log: { kind: 'bot', data: { action: 'War', realm: id, cost,
            npr: !!npr, ai: notes } } };
    },
});

/**
 * Close the chart a card opened (p. 10, "END TURN"): the Question the chart ended
 * on is printed in the journal, the mat is cleaned, and the Turn goes on.
 *   {}
 */
EURules.add('botEndChart', {
    hint: 'бот закончил схему карты: её последний шаг назван, ход передан',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const chart = mat.botChart || null;
        if (!chart) return { ok: false, reason: 'у бота нет открытой схемы' };
        const step = chart === 'military' ? EUBot.militaryPlan(state, ctx.seat)
            : chart === 'diplomacy' ? EUBotDiplo.plan(state, ctx.seat)
                : chart === 'papal' ? EUBotCuria.plan(state, ctx.seat)
                    : chart === 'naval' ? EUBotNaval.plan(state, ctx.seat)
                        : EUBot.adminMove(state, ctx.seat, chart) || null;
        const walked = step && step.cmd ? step : { why: step ? step.why : '' };
        mat.botChart = null;
        mat.botRoll = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'EndChart', chart,
            why: walked.why || '', answered: step && step.step ? step.step : (step && step.answer ? step.answer : null),
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * A [Claim] on an Area, as the Military chart of the booklet places it (p. 10
 * node 3, and the footnote of p. 6 for the substitute target). The token is the
 * table's own: one Claim per Area, and the Area has to be next to the bot's land.
 *   { area: 'AQUITAINE', realm?: id }
 */
EURules.add('botClaim', {
    hint: 'бот кладёт щит на соседнюю область (solo §p. 10, стр. 6)',
    fields: { area: 'string', realm: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const area = String(cmd.area || '').toUpperCase();
        if (!area) return { ok: false, reason: 'не указана область' };
        mat.claims = mat.claims || [];
        if (effectiveClaims(mat).includes(String(area).toUpperCase())) {
            return { ok: false, reason: 'щит в этой области уже стоит (Core token тоже считается щитом)' };
        }
        // The page counts the Bot's Claims ("Does roll match # on a non-Colonial
        // [Claim]?"): the tokens are numbered 1-6 on their face, so a Claim placed
        // here is the next free number, kept beside the Areas in `mat.claimNos`.
        const nos = mat.claimNos = mat.claimNos || {};
        if (!nos[area]) {
            const used = Object.values(nos);
            for (let n = 1; n <= EURulesData.BOT.CLAIM_DIE; n++) {
                if (!used.includes(n)) { nos[area] = n; break; }
            }
        }
        if (cmd.realm) {
            const other = matOf(state, cmd.realm);
            if (other && (mat.alliances || []).includes(cmd.realm)) {
                return { ok: false, reason: 'на союзника щит не кладут' };
            }
        }
        mat.claims.push(area);
        // A Claim is not an Action of the Turn: the chart's node 3 places one, and
        // the Turn goes on to the War the claim justifies.
        return { ok: true, log: { kind: 'bot', data: { action: 'Claim', area, realm: cmd.realm || null,
            no: nos[area] || null } } };
    },
});

/**
 * The recruits of the Military chart (p. 10, nodes 9 and 12): "spend 1 [Bot
 * Power] to recruit 7/9/11 Units" and "spend 2 [Bot Power] to recruit 7/9/11
 * Units" — the row of the bot's difficulty, paid in Bot Power, not in Ducats,
 * and taken from Available Manpower, which the booklet never exhausts.
 *   { count?: n, cost?: Bot Power, where?: Area }
 */
EURules.add('botRecruit', {
    hint: 'бот набирает отряды за силу по своей сложности (solo §p. 10)',
    fields: { count: 'int?', cost: 'int?', where: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        if (cmd.where && EURules.isOffLimits(state, cmd.where)) return { ok: false, reason: 'область вне игры по сценарию' };
        const sheet = EUBot.sheet(state, mat);
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        const cost = Math.max(0, cmd.cost | 0);
        if (cost > left) return { ok: false, reason: `нужно ${cost} силы, а свободно ${left}` };
        const want = Math.max(0, cmd.count | 0) || (sheet.units || 0);
        // "If [Manpower] is lower than the number of Units they have paid to
        // recruit, the Bot still spends the [Bot Power] in full but only gets the
        // number of Units that remain in [Manpower]" (p. 5).
        const men = Math.max(0, mat.manpowerAvailable || 0);
        const taken = Math.min(want, men);
        if (!taken) return { ok: false, reason: 'в резерве нет людей: набирать некого' };
        const where = String(cmd.where || (mat.capital || (mat.towns[0] || {}).area || '')).toUpperCase();
        if (!where) return { ok: false, reason: 'некуда ставить отряды: у державы нет области' };
        mat.botSpent = (mat.botSpent || 0) + cost;
        mat.manpowerAvailable = men - taken;
        addUnits(mat, where, 'infantry', taken, false);
        return { ok: true, log: { kind: 'bot', data: { action: 'Recruit', units: taken,
            asked: want, cost, where, manpower: mat.manpowerAvailable } } };
    },
});

/**
 * The march of the Military chart (p. 10, nodes 13-16): the Army goes to the Area
 * the chart names, and the table's own Battle follows from the map — one Move is
 * one command, and this one costs the bot no Monarch Power (it has none).
 *   { from: Area, to: Area }
 */
EURules.add('botMarch', {
    hint: 'бот ведёт армию в названную схемой область (solo §p. 10)',
    fields: { from: 'string', to: 'string', place: 'bool?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const from = String(cmd.from || '').toUpperCase();
        const to = String(cmd.to || '').toUpperCase();
        if (!from || !to) return { ok: false, reason: 'укажите, откуда и куда' };
        if (from === to) return { ok: false, reason: 'армия уже там' };
        if (EURules.isOffLimits(state, to)) return { ok: false, reason: 'область вне игры по сценарию' };
        const army = armyAt(mat, from);
        if (!army) return { ok: false, reason: 'в этой области нет армии бота' };
        // "For the MILITARY Action, the Army can be placed in any of the Bot's Areas
        // on the map, if it is not already on the map" (p. 5) — that placement is
        // no walk, so adjacency is asked only of a march.
        if (cmd.place) {
            const own = [...new Set((mat.towns || []).map(t => String(t.area || t.name).toUpperCase()))];
            if (army.onMap === true) return { ok: false, reason: 'армия уже на карте: её ведут, а не ставят' };
            if (!own.includes(to)) return { ok: false, reason: 'ставить армию можно только в своей области' };
        } else if (!areAdjacent(state, from, to)) {
            return { ok: false, reason: 'области не соседние' };
        }
        if (battleAt(state, to)) return { ok: false, reason: 'в этой области уже идёт бой' };
        const moved = moveArmy(mat, from, to);
        // `moveArmy` takes the old Army record apart and makes a new one in the
        // Area it reached: the `onMap` mark has to ride on the new record, or the
        // chart places the very same Army on the map again, Turn after Turn.
        for (const unit of (mat.armies || [])) if (String(unit.where) === to) unit.onMap = true;
        mat.hasTakenTurn = true;
        const battle = startBattle(state, to, ctx.seat, from);
        if (battle) {
            return { ok: true, battle, log: { kind: 'bot', data: { action: 'March', from, to,
                units: moved, battle: true, strength: battle.strength } } };
        }
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'March', from, to, units: moved,
            battle: false, next: turned.data.seat === undefined ? null : turned.data.seat } } };
    },
});

/**
 * The Naval Action of the booklet (p. 12), as the chart's answers:
 *   {action:'battle', zone}  — node 1: put a Ship into the Hostile Zone and let the
 *                              table's Naval Battle follow from the map. The Bot
 *                              pays 1 Bot Power only when it wins (the chart's own
 *                              reward), which the Battle's log settles.
 *   {action:'place', zone}   — nodes 2-3: a Ship from a home Port (or from a Zone
 *                              next to the target) goes to sea, at no Bot Power.
 *   {action:'pirates', node} — node 4: remove all Pirates of that Trade Node, and
 *                              the Rival Ships that fed them leave the node.
 *   {action:'trade', card, node} — node 5: the Bot's share of the Trade Action it
 *                              cannot take: Bot Power for a Distant/Home node less
 *                              the Pirates there, its Merchant moved to the node,
 *                              and 2 Prestige per human who collects Income.
 *   {action:'explore'}       — node 6's Yes: the page hands the Turn to Explore
 *                              (p. 13), which this build does not carry; the Turn
 *                              ends here and the journal names the page.
 * Every ending is the page's END TURN: the Turn is spent and the next seat acts.
 */
EURules.add('botNaval', {
    hint: 'морской ход бота по печатной схеме (solo §p. 12)',
    fields: { action: 'string', zone: 'string?', node: 'string?', card: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const B = EURulesData.BOT;
        const zones = EUBotNaval.zones(state, mat);
        let log = { action: cmd.action };

        if (cmd.action === 'battle' || cmd.action === 'place') {
            const to = EUGeography.seaName(cmd.zone);
            if (!to) return { ok: false, reason: 'такой морской зоны нет: ' + cmd.zone };
            if (zones.includes(to)) return { ok: false, reason: 'в этой зоне уже стоят корабли бота' };
            // "Place Ship": a Bot places a Ship TOKEN, and never moves one — "Bots
            // place just one Ship token in each Sea Zone, and they never …
            // actually move around. Each Ship token represents the presence of the
            // Bot's navy, and not a single Ship" (solo-bot, Ship Placement). The
            // Zone must touch one of the Bot's Ships or Ports; the token itself is
            // new, so a Zone it leaves never empties behind it.
            const kind = B.NAVAL_SHIP;
            if (!zones.length) {
                const nearPort = EUBotNaval.ports(state, mat)
                    .some(p => (p.seas || []).some(z => EUGeography.seaName(z) === to));
                const nearShip = Object.keys(state.mats || {}).some(key => Number(key) === ctx.seat
                    && shipCount(mat, null, null) > 0);
                if (!nearPort && !nearShip) {
                    return { ok: false, reason: 'у бота нет ни корабля рядом с зоной, ни порта у неё' };
                }
            }
            addUnits(mat, to, kind, 1, false);
            log = { action: cmd.action, to, ship: kind };
            // Node 1 ends in a Battle when the Zone is Hostile to the Bot.
            const foes = state.mats && Object.entries(state.mats).filter(([key, m]) => m && Number(key) !== ctx.seat
                && shipCount(m, to, null) > 0
                && warBetween(state, mat.id, m.id));
            if (cmd.action === 'battle' || (foes && foes.length)) {
                const battle = startBattle(state, to, ctx.seat, null);
                if (battle) {
                    log.battle = true;
                    log.strength = battle.strength;
                    return { ok: true, battle, log: { kind: 'bot', data: log } };
                }
            }
        } else if (cmd.action === 'pirates') {
            const node = String(cmd.node || '');
            const pirates = ((state.trade && state.trade.pirates) || {})[node] || 0;
            if (!(pirates > 0)) return { ok: false, reason: 'в этом узле нет пиратов' };
            state.trade = state.trade || {};
            state.trade.pirates[node] = 0;
            log = { action: 'pirates', node, removed: pirates };
        } else if (cmd.action === 'trade') {
            const card = EUTrade.card(cmd.card || '');
            if (!card) return { ok: false, reason: 'такой торговой карты нет' };
            const node = EUTrade.node(card, cmd.node || '');
            if (!node) return { ok: false, reason: 'на этой карте нет такого узла' };
            if (!EUBotNaval.qualifies(state, mat, node)) {
                return { ok: false, reason: 'бот не может торговать в этом узле' };
            }
            const distant = EUBotNaval.isDistant(node);
            const pirates = ((state.trade && state.trade.pirates) || {})[node.id] || 0;
            const power = (distant ? B.NAVAL_TRADE_POWER.distant : B.NAVAL_TRADE_POWER.home)
                - pirates * B.NAVAL_PIRATE_POWER;
            mat.botPower = (mat.botPower || 0) + Math.max(0, power);
            // "Move Merchant of Bots that gained [Bot Power] to topmost valid node
            // on the card": the Merchant of the mat goes to that node.
            const seatKey = String(ctx.seat);
            state.trade = state.trade || {};
            state.trade.merchants = state.trade.merchants || {};
            state.trade.merchants[seatKey] = node.id;
            // "Gain 2 [Prestige] per human player who collects Income" — this
            // reading pays for the humans whose Merchant already stands in the node.
            const humans = Object.entries(state.mats || {}).filter(([key, m]) => m && !m.bot
                && Number(key) !== ctx.seat
                && (state.trade.merchants || {})[key] === node.id).length;
            const prestige = humans * B.NAVAL_TRADE_PRESTIGE;
            if (prestige) mat.prestige = (mat.prestige || 0) + prestige;
            log = { action: 'trade', card: card.id, node: node.id, distant, pirates,
                power: Math.max(0, power), prestige, humans };
        } else if (cmd.action === 'explore') {
            // Node 6's Yes: the Explore chart (p. 13) is not in this build — the
            // Turn still ends, and the journal names the page the page sent it to.
            log = { action: 'explore', chart: 'explore', page: EURulesData.BOT.PAGE.EXPLORE,
                why: 'схема Explore (стр. 13) — следующая веха порта' };
        } else {
            return { ok: false, reason: 'такого морского шага у бота нет: ' + cmd.action };
        }

        // The page's own arrows: a Battle (node 1), the Pirates (node 4) and
        // EXPLORE (node 6) each print END TURN, so the chart closes with the
        // Turn. Nodes 2, 3 and 5 lead on to the next Question and keep it open.
        if (['battle', 'pirates', 'explore'].includes(cmd.action)) mat.botChart = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        log.next = moved.data.seat === undefined ? null : moved.data.seat;
        return { ok: true, log: { kind: 'bot', data: log } };
    },
});

/**
 * Pass, as a bot does it (solo §p. 2): "If a Bot Passes first, it gains 2 [Bot
 * Power], and if it Passes second it gains 1" — Bot Power for the ladder, and no
 * Ducats, which a bot never spends. The table's own `pass` keeps every other
 * printed condition, so this command delegates the order of passing to it and
 * moves the cubes after it succeeded.
 *   {}
 */
EURules.add('botPass', {
    hint: 'бот пасует: сила за первый и за второй пас (solo §p. 2)',
    fields: {},
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const place = (state.turn.order || []).length;
        const reward = place === 0 ? EURulesData.BOT.PASS_FIRST
            : (place === 1 ? EURulesData.BOT.PASS_SECOND : 0);
        const ducats = mat.ducats;
        // The bot's last Turn of the Round (§4.7 final round) with less than 1 Bot Power
        // unspent: it has no Action to pay for, so this Turn is a plain Pass with no
        // reward (a Pass gives no Power by itself). The Turn still ends, logged as
        // `unpaidLastTurn`, so the log shows why the reward is 0.
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        if (state.turn.final && left < 1) {
            mat.hasPassed = true;
            mat.hasTakenTurn = true;
            const moved = advanceTurn(state, ctx.seat);
            return { ok: true, log: { kind: 'bot', data: { action: 'Pass', reward: 0, unpaidLastTurn: true,
                next: moved.data.seat === undefined ? null : moved.data.seat } } };
        }
        const res = EURules.apply(state, { t: 'pass' }, { seat: ctx.seat, now: ctx.now });
        if (!res.ok) return res;
        // A bot has no treasury to spend, so the Ducats ladder is put back; the
        // printed reward of a bot's Pass is Bot Power.
        mat.ducats = ducats;
        if (reward) mat.botPower = (mat.botPower || 0) + reward;
        return { ok: true, log: { kind: 'bot', data: { action: 'Pass', reward,
            place: place + 1, power: mat.botPower || 0, next: res.result && res.result.log
                ? (res.result.log.data || {}).next : null } } };
    },
});

/**
 * Seat a bot at a free table place and give it its deck, its Difficulty level and
 * its starting Bot Power. The host sends it — bots belong to the room, not to a
 * player — and the mat of the Realm is laid out by `start` as usual.
 *   { seat: n, realm?: id, level?: 'Easy'…'Very Hard' }
 */
EURules.add('botSeat', {
    hint: 'посадить бота за место: колода, сложность и стартовая сила (solo §p. 1-2)',
    fields: { seat: 'int', realm: 'string?', level: 'string?' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'lobby') return { ok: false, reason: 'бота сажают в лобби' };
        if (!(cmd.seat >= 0 && cmd.seat < state.opts.maxSeats)) {
            return { ok: false, reason: 'нет такого места: ' + cmd.seat };
        }
        // A bot takes a place at the table, not a connection: a room of one host
        // still has the other three places, and a bot sits in one of them.
        let seat = EUState.seatOf(state, cmd.seat);
        if (!seat) {
            seat = { seat: cmd.seat, name: 'Бот ' + (cmd.seat + 1), realm: null, ready: false,
                host: false, connected: true };
            state.seats.push(seat);
            state.seats.sort((a, b) => a.seat - b.seat);
        }
        const level = EUBot.level(cmd.level || EURulesData.BOT.DEFAULT_LEVEL);
        if (!level) {
            return { ok: false, reason: 'такой сложности буклет не печатает: ' + cmd.level };
        }
        if (cmd.realm) {
            // A bot sits down like a player: only a Realm with a setup card for
            // this table's side of the board (the 1618 side of a 1618 table).
            const known = (typeof EU_DATA !== 'undefined' ? EU_DATA.realms.realms : [])
                .some(r => r.id === cmd.realm
                    && EUPlayers.setupFor(r, state, scenarioOf(state)));
            if (!known) return { ok: false, reason: 'нет такой державы: ' + cmd.realm };
            if (state.seats.some(s => s.seat !== seat.seat && s.realm === cmd.realm)) {
                return { ok: false, reason: 'держава уже занята' };
            }
            seat.realm = cmd.realm;
            state.realms[cmd.realm] = { seat: seat.seat };
            seat.ready = true;
        }
        state.bots = state.bots || {};
        state.bots[seat.seat] = { realm: seat.realm, level: level.level };
        // A bot seated while the party is already under way (`start` has laid out
        // the mats) gets its pieces at once. A bot seated in the lobby gets them
        // from `start`, which is where a mat is created.
        if (state.mats[seat.seat]) EURules.seatBots(state);
        return { ok: true, log: { kind: 'bot', data: { seat: seat.seat, realm: seat.realm,
            level: level.level } } };
    },
});

/**
 * One Tick of the bot: it looks at the board through `EUBot.move` and sends that
 * one command. The host sends the Tick (the room's clock), and the command it
 * produces is applied with the bot's own seat, so every rule of the table holds.
 *   {}
 */
EURules.add('botTurn', {
    hint: 'один шаг бота по напечатанной схеме (solo §p. 7-9)',
    fields: {},
    roles: ['host'],
    apply(state, cmd, ctx) {
        if (state.phase !== 'play' || state.turn.phase !== 'action') {
            return { ok: false, reason: 'шаги бота — в фазе действий' };
        }
        const seat = state.turn.seat;
        const mat = state.mats[seat];
        if (!mat || !mat.bot) return { ok: false, reason: 'сейчас ход не бота' };
        const step = EUBot.move(state, seat);
        if (!step) return { ok: false, reason: 'бот не нашёл законного хода: ' + JSON.stringify(EUBot.plan(state, seat)) };
        const res = EURules.apply(state, step.cmd, { seat, now: ctx && ctx.now });
        if (!res.ok) return { ok: false, reason: step.action + ': ' + res.reason };
        return { ok: true, log: { kind: 'bot', data: { seat, action: step.action, why: step.why,
            cmd: step.cmd.t } } };
    },
});

/**
 * The end of a Round for every bot (solo §p. 3, "Bot Power" and "Reshuffle Bot
 * Deck"): the Spent pile goes back to Supply in Phase 4, the difficulty row pays
 * the new Bot Power, and used cards return to the deck — Events and Ideas always,
 * half (round up) of the rest. A card set aside by Focus is not reshuffled; this
 * slice has no Focus chart yet, so no card is set aside and the whole rest comes
 * back, which the journal says out loud.
 * @returns {any} what the Round did to each bot, for the report of the Cleanup
 */
EURules.endRoundBots = function endRoundBots(state) {
    const out = {};
    for (const [key, mat] of Object.entries(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (!mat || !mat.bot) continue;
        const level = EUBot.level(mat.botLevel) || EUBot.level(EURulesData.BOT.DEFAULT_LEVEL);
        const spent = Math.max(0, mat.botSpent || 0);
        // "All cubes in Spent [Bot Power] are discarded in Phase 4", then the
        // difficulty row is gained at the end of the Round.
        const gained = level ? level.power : 0;
        // Spent cubes go back to Supply, not to the bot: only what it did not spend
        // stays Available, and the row of its difficulty is added on top.
        const keep = Math.max(0, (mat.botPower || 0) - spent);
        mat.botSpent = 0;
        mat.botPower = keep + gained;
        // The deck of the Realm, put together again: every card it started the Age
        // with, minus the ones not yet played. "Started the Age with" is its own
        // printed list, not the booklet's 24: the Age it enters may remove others.
        const dealt = EUBot.deckFor(mat.id, state.turn ? state.turn.age : 1);
        const full = dealt.deck;
        mat.botRemoved = dealt.removed;
        const inDeck = (mat.botDeck || []).slice();
        const used = full.filter(id => !inDeck.includes(id));
        const always = used.filter(id => {
            const card = EUBot.deck().find(c => c.id === id);
            const key = card ? EUBot.actionKey(card.first) : '';
            return key === 'Event' || key === 'Idea';
        });
        const rest = used.filter(id => !always.includes(id));
        const half = rest.slice(0, Math.ceil(rest.length * EURulesData.BOT.RESHUFFLE_HALF));
        const back = always.concat(half);
        mat.botDeck = full.filter(id => !used.includes(id) || back.includes(id));
        // "Manpower is calculated as normal … except that Bots always have a minimum
        // of 3": the floor is re-stated after the Reserve's own refresh.
        mat.manpowerAvailable = Math.max(EURulesData.BOT.MIN_MANPOWER, mat.manpowerAvailable || 0);
        out[key] = { power: mat.botPower, gained, spent, reshuffled: back.length,
            setAside: used.length - back.length, deck: mat.botDeck.length };
    }
    return out;
};

/**
 * Put a bot's own pieces in place when the party starts: the deck, the difficulty
 * row, the starting Power, and the printed minimum Manpower. Called by `start`.
 * @returns {number} how many bots were given their pieces
 */
EURules.seatBots = function seatBots(state) {
    const sheet = EUBot.facts();
    for (const [key, book] of Object.entries(state.bots || {})) {
        const mat = state.mats[key];
        if (!mat) continue;
        const level = EUBot.level(book.level) || EUBot.level(EURulesData.BOT.DEFAULT_LEVEL);
        mat.bot = true;
        mat.botLevel = level ? level.level : null;
        // "Bots gain [Bot Power] according to the chosen difficulty level at the
        // end of a Round" — the first Round starts with that same Power.
        mat.botPower = level ? level.power : 0;
        mat.botSpent = 0;
        // "…the same 24 cards": the deck is the booklet's, minus the four cards
        // this Realm's own board removes in this Age. Eleven of the twenty-one
        // bots print a different four, so the deck belongs to the Realm.
        const dealt = EUBot.deckFor(mat.id, state.turn ? state.turn.age : 1);
        mat.botDeck = dealt.deck;
        mat.botRemoved = dealt.removed;
        mat.manpowerAvailable = Math.max(EURulesData.BOT.MIN_MANPOWER, mat.manpowerAvailable || 0);
    }
    return Object.keys(state.bots || {}).length;
};

/**
 * The Influence a bot places by its Diplomacy chart (p. 11 node 6): "Add 2
 * [Influence] in target's Areas. (Prefer target's Capital)". The bot pays nothing
 * — the page prints no cost for these cubes, and its Bot Power is spent by cards
 * and by the chart's own steps (nodes 10–11), not by the cubes of node 6.
 *   { area: 'LIGURIA', count?: 2, reason?: '…' }
 */
EURules.add('botInfluence', {
    hint: 'бот кладёт влияние в области цели (solo §p. 11, узлы 6 и 10)',
    fields: { area: 'string', count: 'int?', region: 'string?', fresh: 'bool?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const area = String(cmd.area || '');
        if (!area) return { ok: false, reason: 'не указана область' };
        if (EURules.isOffLimits(state, area)) return { ok: false, reason: 'область вне игры по сценарию' };
        const want = Math.max(1, Math.min(cmd.count | 0 || EURulesData.BOT.DIPLO_INFLUENCE_ADD,
            EURulesData.DIPLO.INFLUENCE_PER_TURN));
        // "Bot ignores limit of placing max. 2 [Influence] in the same Area" only
        // for Ideas (footnote 3); the 5-cube ceiling of the Area still holds.
        const room = EURulesData.DIPLO.INFLUENCE_MAX - influenceIn(mat, area);
        if (room <= 0) return { ok: false, reason: `в области ${area} уже ${EURulesData.DIPLO.INFLUENCE_MAX} влияния` };
        // Node 10: "Add 2 [Influence] in Areas where no [Influence] has been placed
        // this Turn" — the Turn's own record answers, not a fresh look at the mat.
        const log = diploTurn(state, mat);
        if (cmd.fresh && log.placed.some(a => String(a).toUpperCase() === area.toUpperCase())) {
            return { ok: false, reason: `в ${area} влияние уже клали за этот ход` };
        }
        const add = Math.min(want, room);
        const same = (mat.influence || []).find(i => String(i.area).toLowerCase() === area.toLowerCase());
        if (same) same.value += add;
        else mat.influence = (mat.influence || []).concat([{ area, value: add }]);
        log.placed.push(area);
        return { ok: true, log: { kind: 'bot', data: { action: 'Influence', area, count: add,
            reason: cmd.reason || '', total: influenceIn(mat, area) } } };
    },
});

/**
 * The Alliance of a bot's Diplomacy chart (p. 11 node 7): "Place [Alliance] on
 * target's Capital, and add 1 [Influence] there if space". The bot pays nothing
 * here — the page prints no Power for it — and the printed limits of footnote 1
 * were already checked by the chart that asked for this step.
 *   { realm: 'milan' }
 */
EURules.add('botAlliance', {
    hint: 'бот заключает союз по схеме (solo §p. 11, узел 7)',
    fields: { realm: 'string', area: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const id = String(cmd.realm || '');
        if (!id) return { ok: false, reason: 'не указана держава' };
        if ((mat.alliances || []).includes(id)) return { ok: false, reason: 'союз уже заключён' };
        if ((mat.alliances || []).length >= EURulesData.BOT.DIPLO_ALLIANCES) {
            return { ok: false, reason: `у бота уже ${EURulesData.BOT.DIPLO_ALLIANCES} союза` };
        }
        mat.alliances = (mat.alliances || []).concat([id]);
        const other = Object.values(state.mats || {}).find(m => m && m.id === id);
        if (other) other.alliances = (other.alliances || []).concat([mat.id]);
        else state.nprAllies = (state.nprAllies || []).concat([{ bot: mat.id, realm: id }]);
        const log = diploTurn(state, mat);
        log.allies.push(id);
        log.targets.push(id);
        // Node 7: "…and add 1 [Influence] there if space".
        const capital = String(cmd.area || '').toUpperCase();
        if (capital && influenceIn(mat, capital) < EURulesData.DIPLO.INFLUENCE_MAX) {
            const same = (mat.influence || []).find(i => String(i.area).toLowerCase() === capital.toLowerCase());
            if (same) same.value += 1;
            else mat.influence = (mat.influence || []).concat([{ area: capital, value: 1 }]);
            log.placed.push(capital);
        }
        return { ok: true, log: { kind: 'bot', data: { action: 'Alliance', realm: id } } };
    },
});

/**
 * The Royal Marriage of a bot's Diplomacy chart (p. 11 node 9): "Place [Royal
 * Marriage] on target's Capital". Three marriages at most, as for a player.
 *   { realm: 'milan' }
 */
EURules.add('botMarriage', {
    hint: 'бот заключает брак по схеме (solo §p. 11, узел 9)',
    fields: { realm: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const id = String(cmd.realm || '');
        if (!id) return { ok: false, reason: 'не указана держава' };
        if (marriageWith(mat, id)) return { ok: false, reason: 'брак уже заключён' };
        if ((mat.marriages || []).length >= EURulesData.DIPLO.MARRIAGES) {
            return { ok: false, reason: `браков не больше ${EURulesData.DIPLO.MARRIAGES}` };
        }
        mat.marriages = (mat.marriages || []).concat([id]);
        const other = Object.values(state.mats || {}).find(m => m && m.id === id);
        if (other) other.marriages = (other.marriages || []).concat([mat.id]);
        const log = diploTurn(state, mat);
        log.marriages.push(id);
        log.targets.push(id);
        return { ok: true, log: { kind: 'bot', data: { action: 'Marriage', realm: id } } };
    },
});

/**
 * The Annexation of a bot's Diplomacy chart (p. 11 node 4): "Annex this NPR.
 * Remove Bot's [Influence], equal to target's Base Tax + Opponent [Influence],
 * from target Realm. Score 3 [Prestige]." The NPR's Towns become the bot's, and
 * the published table of the page is the only thing that decides.
 *   { realm: 'milan', tax?: 9 }
 */
/**
 * Subjugate — rules/11 §11.4 and the Subjugate Action Card (DIP-07): vassalize an
 * NPR Ally, or annex a Vassal or a 1-Tax Ally. Both Realms must be at Peace; the
 * Influence price is the target's Base Tax plus any Opponent Influence in its
 * Realm; and the tax test is 2× without a Royal Marriage, merely greater with one.
 *   {realm, mode?: 'vassalize'|'annex'}
 */
EURules.add('subjugate', {
    hint: 'присоединить союзника-NPR: вассализация картой Subjugate (§11.4)',
    fields: { realm: 'string', mode: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const id = String(cmd.realm || '');
        if (!EUNpr.isNpr(state, id)) return { ok: false, reason: 'подчиняют державу без игрока' };
        if (warBetween(state, mat.id, id)) return { ok: false, reason: 'сначала мир: карта требует мира' };
        if (!hasToken(mat, 'alliances', id) && mat.vassalsOf !== id) {
            return { ok: false, reason: 'этот NPR должен быть вашим союзником' };
        }
        const realm = EUNpr.realmById(id) || {};
        const theirTax = Number(EUNpr.strength(state, id)) || 0;
        const myTax = EUBudget.taxIncome(mat).ducats;
        const married = (mat.marriages || []).some(m => m === id);
        // "With Royal Marriage: Your Base Tax > target's. W/o: ≥ 2× target's."
        if (married ? myTax <= theirTax : myTax < theirTax * 2) {
            return { ok: false, reason: married
                ? `с браком нужен налог больше ${theirTax}`
                : `без брака нужен налог не меньше ${theirTax * 2}` };
        }
        // "Discard Influence … equal to target's Base Tax plus any Opponent
        // Influence in target's Realm."
        const areas = new Set(EUNpr.areaNames(state, id).map(a => String(a).toUpperCase()));
        let opponents = 0;
        for (const other of Object.values(state.mats || {})) {
            if (!other || other === mat) continue;
            for (const i of (other.influence || [])) {
                if (areas.has(String(i.area).toUpperCase())) opponents += i.value || 0;
            }
        }
        const price = theirTax + opponents;
        const paid = removeInfluence(state, mat, price, areas.size ? areas : null);
        if (paid.removed < price) {
            return { ok: false, reason: `нужно ${price} влияния в областях цели, есть ${paid.removed}` };
        }
        const mode = cmd.mode === 'annex' ? 'annex' : 'vassalize';
        if (mode === 'annex' && !(theirTax <= 1 || mat.vassalOf === id || (mat.vassals || []).length)) {
            return { ok: false, reason: 'аннексируют своего вассала или союзника с налогом 1' };
        }
        const provinces = EUNpr.allProvinces(state, id).map(p => ({ name: p.name, area: p.area,
            size: p.size || 'small' }));
        if (!provinces.length && areas.size) {
            const area = [...areas][0];
            provinces.push({ name: area.charAt(0) + area.slice(1).toLowerCase(), area, size: 'small' });
        }
        // "remove your Alliance token from their Realm"; the other side loses it too.
        mat.alliances = (mat.alliances || []).filter(a => a !== id);
        mat.activeAllies = (mat.activeAllies || []).filter(a => a !== id);
        if (mode === 'annex') {
            // "Replace all your Vassal tokens … with your Towns."
            mat.towns = (mat.towns || []).concat(provinces.map(p => ({ name: p.name, area: p.area,
                size: p.size, capital: false, unrest: false })));
            mat.vassals = (mat.vassals || []).filter(v => v.realm !== id);
            mat.annexed = (mat.annexed || []).concat([id]);
        } else {
            // "place Vassal tokens on each of their Provinces (2 on Large Provinces)."
            mat.vassals = (mat.vassals || []).concat(provinces.map(p => ({ name: p.name,
                realm: id, size: p.size })));
            mat.vassalized = (mat.vassalized || []).concat([id]);
        }
        // "All other PRs must remove any Royal Marriage they had on this Realm."
        for (const other of Object.values(state.mats || {})) {
            if (!other || other === mat) continue;
            other.marriages = (other.marriages || []).filter(m => m !== id);
        }
        mat.hasTakenTurn = true;
        const turned = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'subjugate', data: { seat: ctx.seat, realm: id, mode,
            price, opponents, provinces: provinces.map(p => p.name),
            next: turned.data.seat === undefined ? null : turned.data.seat } } };
    },
});

EURules.add('botAnnex', {
    hint: 'бот аннексирует NPR по схеме (solo §p. 11, узел 4)',
    fields: { realm: 'string', tax: 'number?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const id = String(cmd.realm || '');
        if (!id) return { ok: false, reason: 'не указана держава' };
        if (!EUNpr.isNpr(state, id)) return { ok: false, reason: 'аннексируют только державу без игрока' };
        // "target's Areas" is the same list the chart read when it set the price
        // (`EUBotDiplo.areasOf`): the land the boards print for the NPR, and its
        // printed Capital Area when they print none — an NPR with no Province row
        // (Brunswick on this corpus's tables) is still annexable where the chart
        // found the Influence to pay for it.
        const areas = EUBotDiplo.areasOf(state, id).map(a => String(a).toUpperCase());
        if (areas.some(a => EURules.isOffLimits(state, a))) return { ok: false, reason: 'область вне игры по сценарию' };
        const cubes = (mat.influence || []);
        const mine = areas.reduce((n, a) => n + cubes.filter(i => String(i.area).toUpperCase() === a)
            .reduce((x, i) => x + (i.value || 0), 0), 0);
        if (!mine) return { ok: false, reason: 'у бота нет влияния в областях цели' };
        // "Score 3 [Prestige]" and the towns of the annexed Realm become the bot's.
        mat.prestige = (mat.prestige || 0) + EURulesData.BOT.ANNEX_PRESTIGE;
        const taken = [];
        for (const p of EUNpr.allProvinces(state, id)) {
            taken.push({ name: p.name, area: p.area, size: p.size || 'small' });
        }
        // An NPR whose land the tables leave unwritten hands over the Town of its
        // printed Capital Area: the same Area the chart counted the cubes in.
        if (!taken.length && areas.length) {
            const area = areas[0];
            taken.push({ name: area.charAt(0) + area.slice(1).toLowerCase(), area, size: 'small' });
        }
        mat.towns = (mat.towns || []).concat(taken.map(t => ({ name: t.name, area: t.area,
            size: t.size, capital: false, unrest: false })));
        // The Influence spent is "Base Tax + Opponent [Influence]"; the chart
        // computed it, and the cube bookkeeping follows the same Areas.
        const spend = Number(cmd.tax || 0);
        let left = spend;
        for (const i of mat.influence.slice()) {
            if (left <= 0) break;
            if (!areas.includes(String(i.area).toUpperCase())) continue;
            const use = Math.min(left, i.value || 0);
            i.value -= use;
            left -= use;
        }
        mat.influence = (mat.influence || []).filter(i => (i.value || 0) > 0);
        state.annexed = (state.annexed || []).concat([{ realm: id, by: mat.id,
            towns: taken.map(t => t.name) }]);
        return { ok: true, log: { kind: 'bot', data: { action: 'Annex', realm: id,
            prestige: EURulesData.BOT.ANNEX_PRESTIGE, towns: taken.length, spent: spend } } };
    },
});

/**
 * "Covert Action: Replace 2 Opponent [Influence] with 2 of Bot's [Influence] in
 * target's Areas. (Prefer target's Capital)" (p. 11 node 6). The opponent cubes
 * come out first; the bot's go in by the same printed ceiling of the Area.
 *   { target: 'milan', area: 'LOMBARDY' }
 */
EURules.add('botCovert', {
    hint: 'тайное действие бота: заменить чужое влияние своим (solo §p. 11, узел 6)',
    fields: { target: 'string', area: 'string' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const area = String(cmd.area || '');
        const target = String(cmd.target || '');
        if (!area || !target) return { ok: false, reason: 'нужна цель и её область' };
        if (EURules.isOffLimits(state, area)) return { ok: false, reason: 'область вне игры по сценарию' };
        if (!EUBotDiplo.enemies(state, mat).includes(target)) {
            return { ok: false, reason: 'тайное действие только против противника по войне' };
        }
        const other = Object.values(state.mats || {}).find(m => m && m.id === target);
        if (!other) return { ok: false, reason: 'у цели нет планшета с влиянием' };
        const theirs = (other.influence || []).find(i => String(i.area).toLowerCase() === area.toLowerCase());
        if (!theirs || !(theirs.value > 0)) return { ok: false, reason: 'у цели нет влияния в этой области' };
        const take = Math.min(EURulesData.BOT.DIPLO_INFLUENCE_ADD, theirs.value,
            EURulesData.DIPLO.INFLUENCE_MAX - influenceIn(mat, area));
        if (take <= 0) return { ok: false, reason: 'в области нет места для своего влияния' };
        theirs.value -= take;
        other.influence = (other.influence || []).filter(i => (i.value || 0) > 0);
        const same = (mat.influence || []).find(i => String(i.area).toLowerCase() === area.toLowerCase());
        if (same) same.value += take;
        else mat.influence = (mat.influence || []).concat([{ area, value: take }]);
        return { ok: true, log: { kind: 'bot', data: { action: 'Covert', target, area, count: take } } };
    },
});

/**
 * Node 11 of the bot's Diplomacy chart (p. 11): "Spend 2 [Bot Power] to add 2
 * [Influence]" in the Areas of a Realm the Target Chart named. One command for
 * one printed step: the Power and the cubes are paid together, so a refusal
 * spends nothing.
 *   { area: 'PORTUGAL', count?: 2, cost?: 2 }
 */
EURules.add('botSpendInfluence', {
    hint: 'бот тратит силу и кладёт влияние по узлу 11 (solo §p. 11)',
    fields: { area: 'string', count: 'int?', cost: 'int?', reason: 'string?' },
    roles: ['player'],
    apply(state, cmd, ctx) {
        const gate = botMat(state, ctx);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const mat = gate.mat;
        const area = String(cmd.area || '');
        if (!area) return { ok: false, reason: 'не указана область' };
        const add = Math.max(1, Math.min(cmd.count | 0 || EURulesData.BOT.DIPLO_INFLUENCE_ADD,
            EURulesData.DIPLO.INFLUENCE_PER_TURN));
        const cost = Math.max(0, cmd.cost | 0 || EURulesData.BOT.DIPLO_CHART_POWER);
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        if (left < cost) return { ok: false, reason: `силы в запасе ${left}, нужно ${cost}` };
        const room = EURulesData.DIPLO.INFLUENCE_MAX - influenceIn(mat, area);
        if (room <= 0) return { ok: false, reason: `в области ${area} уже ${EURulesData.DIPLO.INFLUENCE_MAX} влияния` };
        const put = Math.min(add, room);
        mat.botSpent = (mat.botSpent || 0) + cost;
        const same = (mat.influence || []).find(i => String(i.area).toLowerCase() === area.toLowerCase());
        if (same) same.value += put;
        else mat.influence = (mat.influence || []).concat([{ area, value: put }]);
        const log = diploTurn(state, mat);
        log.placed.push(area);
        // "→ END TURN": the chart is closed by the step itself.
        mat.botChart = null;
        mat.botRoll = null;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'bot', data: { action: 'SpendInfluence', area, count: put,
            cost, reason: cmd.reason || '', next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

/**
 * §17.4 "Activating Power Struggles": a player may not take this on their own — it
 * is the Event symbol's job — but a Scenario or a table setting up its deck needs
 * a way to deal the first card. The command is the host's, and a table that never
 * uses Power Struggles never sends it.
 */
EURules.add('activatePowerStruggle', {
    hint: '§17.4: разложить/активировать карту борьбы за власть (верхняя карта -> активная)',
    fields: { card: 'string?' },
    roles: ['host'],
    apply(state, cmd) {
        if (state.phase !== 'play') return { ok: false, reason: 'партия ещё не началась' };
        const one = activatePowerStruggle(state, cmd.card);
        if (!one || one.refused) return { ok: false, reason: one ? one.refused : 'карта не найдена' };
        return { ok: true, log: { kind: 'powerStruggle', data: one } };
    },
});

EURules.add('pass', {
    hint: 'спасовать: получить дукаты за порядок паса и закончить ходы в раунде',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        if (mat.eventsTaken < eventsNeeded(state)) {
            const need = eventsNeeded(state);
            return { ok: false, reason: need > 1
                ? `сначала возьмите события: за ход их ${need}, без них пасовать нельзя`
                : 'сначала возьмите событие: без него пасовать нельзя' };
        }
        // §20.2: the second player to Pass takes no Ducats, and in this variant it
        // may only Pass once its two Turns are spent.
        if (twoPlayerVariant(state) && (state.turn.order || []).length === 1
            && extraTurnsFor(state, ctx.seat) > 0) {
            return { ok: false, reason: 'после первого паса у вас ещё ' + extraTurnsFor(state, ctx.seat)
                + ' ход(а) до паса (§20.2)' };
        }
        if (state.turn.final) {
            return { ok: false, reason: 'платные места кончились: последний ход закрывается действием' };
        }
        const order = state.turn.order || [];
        const reward = passReward(state, order.length);
        state.turn.order = order.concat([ctx.seat]);
        // §20.2: "the remaining player may take 2 Turns before they must Pass" —
        // the credit is put on its mat here, where the first Pass happens.
        if (twoPlayerVariant(state) && state.turn.order.length === 1) {
            for (const other of state.seats.filter(x => x.realm).map(x => x.seat)) {
                if (other === ctx.seat || !state.mats[other]) continue;
                state.mats[other].extraTurns = EURulesData.TWO_PLAYERS.SECOND_TURNS;
            }
        }
        mat.hasPassed = true;
        mat.ducats = round1(mat.ducats + reward);
        // The token itself moves at the end of the Round; the order of passing is
        // the only thing recorded now, and nextFirstPlayer reads it then.
        // The ladder is exhausted: everyone still standing gets one last Action.
        if (state.turn.order.length >= paidPlaces(state)) state.turn.final = true;
        const moved = advanceTurn(state, ctx.seat);
        return {
            ok: true,
            log: {
                kind: 'pass',
                data: {
                    reward,
                    place: order.length + 1,
                    next: moved.data.seat === undefined ? null : moved.data.seat,
                    phase: moved.kind === 'phase' ? moved.data.phase : null,
                },
            },
        };
    },
});

// ---------------------------------------------------------------------------
//  V13 — the Event Display (§16.2) and the Event Action (05-basic-actions).
//  The deck and the cards are data; the rules below only move them and count
//  the Ducats that pile up on the Events nobody picked.
// ---------------------------------------------------------------------------

/** Every Event card of the data, by id. */
function eventCards() {
    const book = typeof EU_DATA !== 'undefined' && EU_DATA.events ? EU_DATA.events : { cards: [] };
    return book.cards || [];
}

function eventById(id) {
    return eventCards().find(c => c.id === id) || null;
}

/**
 * The Event deck of one Age. §16.1: every A-Event of the Age is in it, B-Events
 * too, and the Realm-specific Events only of the Realms in play. The Age's own
 * cards are the ones whose printed ID starts with the Age's digit.
 * @returns {string[]} card ids, in deck order for this table's shuffle
 */
EURules.eventDeck = function eventDeck(state, age, half) {
    const seated = new Set(state.seats.filter(s => s.realm).map(s => s.realm));
    // A named Scenario that prints its own Event decks (S2-01) deals each half of
    // the Age from its printed list, shuffled on its own (§16.1 and the book).
    const sc = tableScenario(state);
    const printed = sc && sc.eventDecks ? sc.eventDecks.find(d => d.age === age) : null;
    if (printed && half) {
        // "Replace Events as follows" (S2-01's Muscovy variant): the printed pair
        // is a swap of one card for another, read from the Scenario's own table.
        const swaps = new Map(((sc.variant && sc.variant.eventSwaps) || [])
            .filter(x => x.age === Number(age)).map(x => [x.out, x.in]));
        const ids = (half === 2 ? printed.second : printed.first) || [];
        return EUState.shuffle(state, (swaps.size
            ? ids.map(id => swaps.get(id) || id)
            : ids.slice()).filter(id => {
            const card = eventById(id);
            if (!card) return false;
            // A Realm-Event of a Realm not at this table is never dealt (§16.1).
            return !(card.kind === 'realm' && card.realm && !seated.has(card.realm));
        }));
    }
    // §20.2: without bots the decks are organized as for 4 players — the two
    // Realms keep their own Events, B-Events stand in for the third and fourth,
    // and no Realm-Event of an absent Realm is ever dealt. The `seated` set above
    // is what does the last part, in both variants.
    return EUState.shuffle(state, eventCards()
        .filter(c => c.age === age)
        .filter(c => {
            // §16.1: "an A in the ID indicates an A-Event" — the letter of the ID
            // is the fact, not the field the parser wrote next to it.
            const letter = /A/.test(c.id) ? 'A' : (/B/.test(c.id) ? 'B' : 'REALM');
            // A Realm-Event of a Realm not at this table is never dealt: in the
            // 2-player variant the B-Events of the pile take its place, which the
            // `letter` above already includes (§20.2).
            if (letter === 'REALM') return !!(c.realm && seated.has(c.realm));
            return EURulesData.EVENT.DECK[letter] === true;
        })
        .map(c => c.id));
};

/**
 * The Draw Phase of a Round, §16.2: deal `players + 1` Events from the top of
 * the Age deck, the first three facing up and the rest face down. Called once
 * when a Round opens; a Round that already has a display keeps it.
 */
EURules.dealEvents = function dealEvents(state) {
    const seated = state.seats.filter(s => s.realm).length;
    // §20.2: "reveal Events as in a 4-player game" — five cards, not three. A
    // Scenario that prints its own display size (S1-05: "place only 4 Events on
    // display … even if it has 4 players") overrides the generic +1.
    const sc = tableScenario(state);
    const size = sc && sc.eventDisplay
        ? sc.eventDisplay
        : (twoPlayerVariant(state) ? EURulesData.TWO_PLAYERS.DECK_AS_PLAYERS : seated)
            + EURulesData.EVENT.DISPLAY_EXTRA;
    const age = state.turn.age;
    // Two Rounds per half of an Age where the Scenario prints its halves.
    const half = sc && sc.eventDecks ? (state.turn.round <= 2 ? 1 : 2) : 0;
    const pile = state.eventDeck && state.eventDeck.age === age && (state.eventDeck.half || 0) === half
        ? state.eventDeck
        : { age, half, draw: EURules.eventDeck(state, age, half), discard: [] };
    state.eventDeck = pile;
    const row = [];
    for (let i = 0; i < size && pile.draw.length; i++) {
        row.push({
            id: pile.draw.shift(),
            // §16.2: "The first 3 Events (from the left) are placed face-up".
            faceUp: i < EURulesData.EVENT.FACE_UP,
            ducats: 0,
            // The card at the far right is the additional Unpicked Event: nobody
            // takes it, so its bottom edge is auto-resolved (§16.2, §21).
            extra: i === size - 1,
        });
    }
    state.eventDisplay = row;
    // §21: a Realm no longer at the table has no Events in the display — the next
    // card of the pile takes the place of each one removed.
    EURules.dropRetiredEvents(state);
    return state.eventDisplay;
};

/**
 * The row of Events on the table, read for a panel: the card as printed plus
 * the Ducats piled on it. Undealt Events stay hidden — only their count is shown,
 * because the deck order is the shuffle (§16.2).
 */
EURules.eventRow = function eventRow(state) {
    const row = state.eventDisplay || [];
    const pile = state.eventDeck || { draw: [] };
    return {
        cards: row.map(slot => {
            const card = eventById(slot.id) || {};
            return {
                id: slot.id,
                faceUp: slot.faceUp,
                ducats: slot.ducats || 0,
                // A face-down card shows nothing until it is revealed: the panel
                // prints the back, not the card.
                title: slot.faceUp ? card.title || '' : '',
                mark: slot.faceUp ? card.mark || '' : '',
                kind: slot.faceUp ? card.kind || '' : '',
                options: slot.faceUp
                    ? (card.options || []).map(o => ({ choice: o.choice, key: o.key || o.choice,
                        title: o.title, text: o.text,
                        // What taking THIS option would change — the rules' own answer.
                        preview: EURules.eventPreview(state, slot.id, o.key || o.choice) }))
                    : [],
                text: slot.faceUp ? card.text || '' : '',
                // A card without an A/B choice has one preview: its own text.
                preview: slot.faceUp ? EURules.eventPreview(state, slot.id, '') : null,
                character: slot.faceUp ? card.character || '' : '',
                // §16.5: the symbols printed along the bottom edge, in the order
                // the card resolves them, so the panel shows what comes after the
                // text — and which of the symbols this build cannot carry.
                secondary: slot.faceUp ? (() => {
                    const effects = eventEffects(card);
                    return { keys: effects.keys, mortality: effects.mortality,
                        refused: effects.keys.filter(k => NOT_PRINTED[k]).map(k => k) };
                })() : null,
            };
        }),
        left: pile.draw ? pile.draw.length : 0,
        dealt: row.length,
    };
};

/**
 * Take the Event Action: once per Round, and a Realm cannot Pass before it.
 * The Event itself is a card; V2 only records that the obligation is met.
 */
/**
 * Who is at the table, by Realm id: the Event reader names Realms as the card
 * prints them, and a card about a Realm that is not seated has nobody to act on.
 */
/**
 * The fact a printed condition asks (§16.3), answered from the board. `who` is
 * the Realm the sentence acts for, and `other` the Realm it names, when it names
 * one. A fact the table cannot check is `null` — never a quiet yes.
 * @returns {boolean|null}
 */
function conditionHolds(state, when, who, other) {
    if (!when) return null;
    const mat = matOf(state, who);
    // "If ›Castile has already taken an Event this Round" — the Turn's own record.
    if (when.kind === 'eventTaken') {
        const named = matOf(state, other) || mat;
        return !!named && (named.eventsTaken || 0) > 0;
    }
    // "If you have any [Influence] in ›Burgundian Areas" — one cube anywhere in
    // the Areas the named Realm stands on. The Areas come from the map, not a guess.
    if (when.kind === 'influenceAny') {
        if (!mat) return null;
        const spell = String(when.realm || '').toLowerCase();
        const mine = (mat.influence || []).filter(i => (i.value || 0) > 0);
        if (!mine.length) return false;
        // The Areas of the named Realm: its Towns and Vassals where it sits at the
        // table, else the land the boards print for it (§13). A Realm whose name
        // the Area prints ("BURGUNDY") is matched on that word too.
        const mate = matOf(state, when.realm);
        const areas = new Set((mate
            ? EURules.landOf(state, mate)
            : EUBotDiplo.areasOf(state, when.realm).map(a => ({ area: a })))
            .map(p => String(p.area || '').toUpperCase()));
        return mine.some(i => areas.has(String(i.area).toUpperCase())
            || (spell && String(i.area).toLowerCase().includes(spell.split('-')[0])));
    }
    // "you have [Town] or [Influence] in CRIMEA" — either token, and the Area is
    // the card's own.
    if (when.kind === 'holdOrInfluence') {
        if (!mat) return null;
        const area = areaNameOf(when.area);
        if (!area) return null;
        const town = EURules.landOf(state, mat).some(p => String(p.area || '').toUpperCase() === area);
        const cube = (mat.influence || []).some(i => String(i.area).toUpperCase() === area && (i.value || 0) > 0);
        return town || cube;
    }
    if (when.kind === 'war') {
        if (!other) return null;
        const at = (state.wars || []).some(w => !w.ended
            && ((w.attacker === who && w.defender === other) || (w.defender === who && w.attacker === other)));
        const holds = when.peace ? !at : at;
        return when.negated ? !holds : holds;
    }
    if (when.kind === 'faith') {
        if (!mat) return null;
        // "other than ›England": the named Realm never satisfies the condition.
        if (when.not && when.not === who) return false;
        const faith = String(mat.religion || '').toLowerCase();
        const want = when.faith;
        const catholic = faith === 'catholic' || faith === 'counter-reformed';
        if (want === 'catholic') return catholic;
        return faith === want;
    }
    // "If they do" / "If not": the result of the branch printed just before.
    // Nothing about the table answers it; `eventPlay` records what happened.
    if (when.kind === 'chain') return null;
    if (when.kind === 'control') {
        const area = areaNameOf(when.area);
        if (!area) return null;
        // "Control every Province of the Area" — the owner is the Realm where the
        // map says so, and an Occupation counts as Control (§9.8).
        const rows = EUSiege.provinces(state).filter(p => String(p.area || '').toUpperCase() === area);
        if (!rows.length) return null;
        return rows.every(p => p.owner === who || (p.occupiedBy && p.occupiedBy.realm === who));
    }
    if (when.kind === 'adjacent') {
        const area = areaNameOf(when.area);
        if (!area || !mat) return null;
        const mine = new Set(EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()));
        return (state.adjacency || {})[area] && state.adjacency[area]
            ? state.adjacency[area].some(a => mine.has(String(a).toUpperCase()))
            : [...EURebels.provinces(mat)].length > 0;
    }
    if (when.kind === 'influence') {
        if (!mat) return null;
        return (mat.influence || []).reduce((n, i) => n + (i.value || 0), 0) >= when.min;
    }
    return null;
}

/**
 * The Realms an Event may name. A card speaks of the whole board, not only of the
 * seats: "›Burgundy", "›Great Horde", "›Teutonic Order" are Realms of the game
 * with no player, and §13 makes them part of the table all the same. A name the
 * game knows is read as a step for that Realm; a name it does not know is the
 * refusal. `then` is the pair the sentence before named, for "they both".
 * @returns {Record<string, any>}
 */
function realmNamesOf(state) {
    const out = /** @type {Record<string, any>} */ ({});
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (mat && mat.id) out[mat.id] = true;
    }
    if (typeof EUNpr !== 'undefined' && EUNpr.realms) {
        for (const realm of EUNpr.realms()) out[realm.id] = out[realm.id] || 'npr';
    }
    return out;
}

/**
 * One step of an Event, applied to the Realm it names. A step that would take the
 * treasury or a pool below zero is clamped at the printed floor, not refused: the
 * card is already played and the Event Action taken (§05 "Event — mandatory").
 * @returns {{field:string, who:string, amount:number, before:any, after:any, printed:string, clamped:boolean,
 *   area?:string, with?:string, refused?:string, target?:string,
 *   returned?:string[]}|null}
 */
function applyEventStep(state, step) {
    // A printed War between two Realms (§16.3): neither side may be a seat, so it is
    // read before the mat is: the card says the War happened, and a War needs no
    // mat to exist.
    if (step.field === 'war' || step.field === 'warOnOwners') return applyFactWar(state, step);
    const target = Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
        .find(m => m && m.id === step.who);
    if (!target) return null;
    const field = step.field;
    // §11.2: a Disputed Succession flips the Marriage tokens standing on a Realm.
    // The card names the Realm (a ›Name or an Area whose holders it asks); when it
    // says "Pick an independent Realm …", the pick is the first Realm at the table
    // that holds such a token — the table's own order, never a guess on the map.
    if (field === 'dispute') {
        // The Area form ("in BOHEMIA") names the Realm that prints it as its Capital
        // Area — a Realm whose Marriage is being disputed is a Realm on the board.
        const byArea = step.area
            ? (typeof EUNpr !== 'undefined' ? EUNpr.areaOwner(String(step.area).toUpperCase()) : null)
            : null;
        // "Pick an independent Realm with 1+ [Royal Marriage tokens] on it": the
        // tokens ON a Realm are the marriages somebody else made with it, so the
        // pick is the first Realm (in seat order) that carries an incoming token.
        const pickFirst = () => {
            for (const { mat } of matsAtTable(state)) {
                const incoming = matsAtTable(state).some(x => marriageWith(x.mat, mat.id));
                if (incoming) return mat.id;
            }
            return null;
        };
        const picked = step.realm || byArea
            || (step.pick ? (state.eventPicked && state.eventPicked.pickSuccession) || pickFirst() : null);
        if (!picked) {
            return { field: 'dispute', who: target.id, amount: 0, before: null, after: null,
                printed: step.printed, clamped: false,
                refused: 'в предложении не названа держава со спорным браком' };
        }
        const flipped = flipMarriagesOn(state, picked);
        return { field: 'dispute', who: target.id, realm: picked, flipped, amount: flipped.length,
            before: null, after: flipped.length, printed: step.printed, clamped: false };
    }
    // "Add [Unrest] to 2 [Towns] in each Area" — the Areas of the card's own
    // "Choose …" sentence. Each Area takes the count on the Towns of the Realm
    // holding it (the actor for its own Area), and an Area with fewer Towns takes
    // what it has — the printed "(if possible)" of the same shape.
    if (field === 'unrest' && step.eachChosen) {
        const areas = (state.eventPicked && state.eventPicked.chooseAreas)
            || (state.eventPicked && state.eventPicked.chooseArea ? [state.eventPicked.chooseArea] : []);
        if (!areas.length) {
            return { field: 'unrest', who: target.id, amount: step.amount, before: null, after: 0,
                printed: step.printed, clamped: false,
                refused: 'карта не назвала область для беспокойства' };
        }
        const rows = [];
        for (const area of areas) {
            // The Realm that holds Towns in the Area: the actor when it does, else
            // the first seat of the table that does (the card says "in each Area").
            const holder = matsAtTable(state).find(x => EURules.landOf(state, x.mat)
                .some(p => String(p.area || '').toUpperCase() === String(area).toUpperCase()));
            if (!holder) continue;
            const got = applyRebelStep(state, holder.mat, { field: 'unrest', area,
                amount: step.amount, printed: step.printed });
            if (!got.refused) rows.push({ area, realm: holder.mat.id, after: got.after - got.before });
        }
        return { field: 'unrest', who: target.id, amount: step.amount, areas, before: null,
            after: rows.reduce((n, r) => n + r.after, 0), printed: step.printed,
            clamped: rows.reduce((n, r) => n + r.after, 0) < step.amount * areas.length,
            rows, refused: rows.length ? undefined
                : 'в областях карты нет городов под беспокойство' };
    }
    // "… may discard up to 3 Milestones and/or unpicked non-Basic Ideas …"
    // (§16.3): the card trades dead paper for fresh faces of the matching type.
    if (field === 'deadPaper') {
        const moved = replaceDeadPaper(state, Math.max(0, Number(step.amount) || 0));
        return { field: 'deadPaper', who: target.id, amount: step.amount, before: null,
            after: moved.milestones.length + moved.ideas.length, printed: step.printed,
            clamped: moved.left > 0, replaced: moved };
    }
    // A step of an Event that names a Realm with NO mat (§13): the card still says
    // what happens, and what happens to it lands on the Towns it owns — the same
    // `EUNpr.provinces` table the Siege rules read. Nothing is written to a mat, and
    // nothing is guessed: a field with no NPR track is refused in the open.
    if (step.who && !matOf(state, step.who)
        && typeof EUNpr !== 'undefined' && EUNpr.realmById(String(step.who))) {
        return applyNprStep(state, step);
    }
    // "Place a total of 4 [Rebel Units] in the affected Areas": the Areas this
    // card has already touched are the ones the Units go to, one Unit each until
    // the card's own count is spent. A card that touched none says so.
    if (field === 'rebelUnits' && step.affected) {
        // "Place a TOTAL of 4 [Rebel Units] in the affected Areas": all four Units
        // are placed, spread one Area at a time until the printed count is spent —
        // the card's own word "total" is the bound, not a per-Area rate.
        const touched = [...new Set(((state.eventTouched || []).map(x => String(x || '').toUpperCase())).filter(Boolean))];
        const landed = [];
        let left = step.amount;
        for (const area of touched) {
            if (left <= 0) break;
            const moved = applyRebelUnits(target, area, left);
            if (moved.after > moved.before) { landed.push(area); left -= moved.after - moved.before; }
        }
        // Every Area took what it could: the rest goes where the card pointed first.
        if (left > 0 && touched.length) {
            const first = touched[0];
            const more = applyRebelUnits(target, first, left);
            if (more.after > more.before) left -= more.after - more.before;
        }
        // `after` is how many Units stand in the Areas once the card is done — the
        // printed count less whatever the board had no room for.
        return { field: 'rebelUnits', who: target.id, amount: step.amount, areas: touched,
            landed: [...new Set(landed)], placed: step.amount - left,
            before: null, after: step.amount - left, printed: step.printed, clamped: left > 0,
            refused: touched.length || left <= 0 ? undefined
                : 'карта не назвала ни одной затронутой области' };
    }
    // "Take a free *Declare War* Action, targeting only that Realm" — the grant is
    // recorded on the mat; the Action itself is a command the table takes next.
    if (field === 'freeAction') {
        target.freeActions = (target.freeActions || []).concat([{ action: step.action,
            printed: step.printed, round: (state.turn || {}).round || 0 }]);
        return { field: 'freeAction', who: target.id, action: step.action, amount: 1,
            before: null, after: target.freeActions.length, printed: step.printed, clamped: false };
    }
    // A place the ORDER names but does not spell ("on ›Hungarian Core Provinces",
    // "the chosen Realm", "an Area adjacent to your Realm"): the board answers it,
    // and the step keeps the answer so the panel shows where the token went.
    if (step.place) {
        const answered = answerPlace(state, target, step);
        if (!answered) {
            return { field: step.field, who: target.id, amount: 0, before: null, after: null,
                printed: step.printed, clamped: false,
                refused: placeRefusal(step.place) };
        }
        // "all [Towns] … on ›Hungarian Core Provinces": the card names a Realm, and
        // its land is many Areas — the token goes in EVERY one of them, and the
        // count of Towns is the card's own number printed beside the symbol.
        if (answered.areas && answered.areas.length > 1) {
            const rows = [];
            // "all [Towns] …": every Town of the Realm in every one of its Areas.
            // "2 [Towns] …": two Towns in total, one Area at a time. The token goes
            // to whoever HOLDS the Town — the card names the place, not the owner —
            // so `everyOwner` stays on, and a Realm with no mat is written to its
            // own Unrest list by `applyRebelStep`.
            let left = step.allTowns ? Infinity : Math.abs(step.amount);
            for (const area of answered.areas) {
                if (left <= 0) break;
                const want = Math.min(left, step.allTowns ? 99 : 1);
                const applied = applyEventStep(state, Object.assign({}, step, { place: null,
                    area, everyOwner: step.everyOwner, amount: step.amount > 0 ? want : -want }));
                if (applied && !applied.refused) {
                    rows.push({ area, after: applied.after, rows: applied.rows || null });
                    left -= (applied.rows && applied.rows.length ? applied.rows.length : 1);
                }
            }
            return rows.length
                ? { field: step.field, who: target.id, amount: step.amount, area: answered.areas[0],
                    areas: rows.map(r => r.area), rows, before: null,
                    after: rows.reduce((n, r) => n + (r.after || 0), 0), printed: step.printed,
                    clamped: left > 0 && left !== Infinity, placeOf: answered.why }
                : { field: step.field, who: target.id, amount: 0, before: null, after: null,
                    printed: step.printed, clamped: false, refused: placeRefusal(step.place) };
        }
        step = Object.assign({}, step, { area: answered.area, place: null, placeOf: answered.why });
    }
    // A token goes somewhere: an Area for Influence and a Claim, a Realm for an
    // Alliance and a Royal Marriage. Those are placed, not counted.
    if (field === 'influence' || field === 'claim' || field === 'alliance' || field === 'marriage') {
        return applyTokenStep(state, target, step);
    }
    // V16 (§14.1): Unrest goes onto a Town of the printed Area, one Province at a
    // time, and Rebel Units stand in that Area.
    if (field === 'unrest' || field === 'rebelUnits') {
        return applyRebelStep(state, target, step);
    }
    // V17 (§18.1, §19.1): Imperial Authority belongs to the Emperor, whoever the
    // card names; a Cardinal is a cube on the Curia track of the named Realm.
    if (field === 'authority') {
        const moved = moveAuthority(state, step.amount);
        if (!moved) {
            return { field: 'authority', who: target.id, amount: step.amount, before: 0, after: 0,
                printed: step.printed, clamped: false, refused: 'императора за столом нет' };
        }
        return { field: 'authority', who: (emperorMat(state) || target).id, amount: step.amount,
            before: moved.before, after: moved.after, printed: step.printed, clamped: moved.clamped };
    }
    if (field === 'cardinal') {
        // §19.1: a Cardinal is a cube on the shared track, so gaining one slides
        // the track (and may send the rightmost cube home). Losing one is the
        // card's own removal, handled by the same `cardinal` command.
        const curia = curiaOf(state);
        const before = curia.track.filter(x => x === target.id).length
            + (curia.roma === target.id ? 1 : 0);
        const moves = [];
        if (step.amount > 0) {
            for (let i = 0; i < step.amount; i++) moves.push(gainCardinal(state, target.id));
        } else {
            let left = -step.amount;
            while (left > 0) {
                const at = curia.track.lastIndexOf(target.id);
                if (at < 0) break;
                curia.track[at] = null;
                left -= 1;
            }
        }
        target.cardinals = curia.track.filter(x => x === target.id).length
            + (curia.roma === target.id ? 1 : 0);
        return { field: 'cardinal', who: target.id, amount: step.amount, before,
            after: target.cardinals, printed: step.printed, clamped: false,
            returned: moves.map(m => m.returned).filter(Boolean) };
    }
    // The three Monarch Powers are one pool object on the mat, not three fields.
    const where = field === 'adm' || field === 'dip' || field === 'mil' ? (target.monarch || {})[field] : undefined;
    let before = field === 'ducats' ? target.ducats
        : (field === 'manpower' ? target.manpowerAvailable
            : (where !== undefined ? where : target[field]));
    if (before === undefined || before === null) return null;
    let after = typeof before === 'number' ? before + step.amount : before;
    let clamped = false;
    if (field === 'ducats' && after < 0) { after = 0; clamped = true; }
    if (field === 'manpower' && after < 0) { after = 0; clamped = true; }
    if (field === 'stability') {
        after = Math.max(EURulesData.STABILITY.MIN, Math.min(EURulesData.STABILITY.MAX, after));
        clamped = after !== before + step.amount;
    }
    if (field === 'prestige') after = Math.max(0, after);
    if (field === 'adm' || field === 'dip' || field === 'mil') {
        after = Math.max(0, Math.min(EURulesData.MONARCH.CAP, after));
        clamped = after !== before + step.amount;
    }
    if (field === 'ducats') target.ducats = round1(after);
    else if (field === 'manpower') target.manpowerAvailable = after;
    else if (field === 'adm' || field === 'dip' || field === 'mil') {
        // The three Monarch Powers live in their own pools on the mat (§4.4).
        target.monarch = target.monarch || {};
        target.monarch[field] = after;
    } else target[field] = after;
    return { field, who: target.id, amount: step.amount, before, after, printed: step.printed, clamped };
}

// ---------------------------------------------------------------------------
//  V22 — §15 Religion & Faith: the faith of an Area, the State Religion of a
//  Realm, the Religious Dissent of Phase 3 Step G, and the actions that change
//  them. The approved Area review supplies both years and inherited marks.
//  An Area without a printed faith stays null, never filled in by region.
// ---------------------------------------------------------------------------

/**
 * Every Area's faith: the selected board side in data/geography.json, then what
 * the table has changed since (`state.areaFaiths` — a converted Area, a token of a
 * Secondary Effect). The printed board is the source, the overlay is the history.
 * @param {any} [state] the table, when its changes are to be read too
 * @returns {Record<string, string|null>}
 */
EURules.faiths = function faiths(state) {
    const book = EUGeography.snapshot(state);
    const out = {};
    for (const area of book.areas || []) out[area.name] = area.religion || null;
    const changed = (state && state.areaFaiths) || {};
    for (const [area, faith] of Object.entries(changed)) out[area] = faith || null;
    return out;
};

/** The one writer of `state.areaFaiths`: a Religion token laid on an Area. */
EURules.setFaith = function setFaith(state, area, faith) {
    const name = areaNameOf(area);
    if (!name) return null;
    state.areaFaiths = state.areaFaiths || {};
    state.areaFaiths[name] = faith || null;
    return name;
};

/**
 * The faith of one Area by any printed spelling of its name.
 * @returns {string|null} the faith, or null when the boards did not print one
 */
EURules.faithOf = function faithOf(area, state) {
    const name = areaNameOf(area);
    if (!name) return null;
    return EURules.faiths(state)[name] || null;
};

/**
 * The State Religion of a Realm, and the Areas where it faces Religious Dissent
 * (§15.3): it holds a Province in an Area whose faith is printed and differs from
 * its own. An Area with no printed faith is skipped and counted in `unprinted`,
 * because a map slot this build has not read cannot be called a Dissent.
 * @returns {{religion: string|null, areas: Array<{area: string, faith: string}>, unprinted: number}}
 */
EURules.dissent = function dissent(state, id) {
    // The mats are keyed by seat, and a id of a Realm is what the caller has.
    const mat = Object.values(/** @type {Record<string, any>} */ (state.mats || {}))
        .find(m => m && m.id === id) || null;
    if (!mat) return { religion: null, areas: [], unprinted: 0 };
    const faiths = this.faiths(state);
    const seen = new Set();
    const areas = [];
    let unprinted = 0;
    for (const province of this.landOf(state, mat)) {
        const area = province.area ? areaNameOf(province.area) : null;
        if (!area || seen.has(area)) continue;
        seen.add(area);
        const faith = faiths[area] || null;
        if (!faith) { unprinted += 1; continue; }
        // "Areas with Diverse Faiths are ALWAYS in a state of Religious Dissent for
        // all PRs, regardless of their State Religion" (§15 Diverse Faiths).
        if (faith === 'diverse' || faith !== mat.religion) areas.push({ area, faith });
    }
    return { religion: mat.religion || null, areas, unprinted };
};

/**
 * The Provinces a Realm holds, as this table knows them: what the NPR tables give
 * its Capital Area, and what its own setup card prints as Towns and Vassals. The
 * two disagree for some Realms (the setup card of Poland prints Kraków, the map
 * prints it under WIELKOPOLSKA), and neither is a guess, so both are read.
 * @returns {Array<{name: string, area: string|null}>}
 */
EURules.landOf = function landOf(state, mat) {
    const out = [];
    const seen = new Set();
    const add = (name, area) => {
        const key = String(name).toLowerCase();
        if (!name || seen.has(key)) return;
        seen.add(key);
        out.push({ name, area: area ? areaNameOf(area) || String(area).toUpperCase() : null });
    };
    if (typeof EUNpr !== 'undefined' && EUNpr) {
        for (const p of EUNpr.allProvinces(state, mat.id)) add(p.name, p.area);
    }
    for (const town of (mat.towns || []).concat(mat.vassals || [])) add(town.name, town.area);
    return out;
};

EURules.areaNames = function areaNames(state) {
    const book = EUGeography.snapshot(state);
    return (book.areas || []).map(a => a.name).slice().sort();
};

/**
 * The Area an Event's sentence names, matched against the Areas the boards print.
 * "C. ITALY" is CENTRAL ITALY, "LOMBARD" is LOMBARDY: the card abbreviates, the map
 * does not. A name that matches nothing is null — the step is then refused in the
 * open, never placed in an Area of the reader's invention.
 * @returns {string|null} the Area as the map prints it
 */
function areaNameOf(raw) {
    return EUGeography.areaName(raw);
}

/** The Realm a token is placed on, by id or by printed name; null when not at the table. */
function realmAtTable(state, raw) {
    const norm = s => String(s || '').toLowerCase().replace(/[.’']/g, '').trim();
    const mats = Object.values(/** @type {Record<string, any>} */ (state.mats || {})).filter(Boolean);
    return mats.find(m => m.id === norm(raw))
        || mats.find(m => norm(m.name) === norm(raw)) || null;
}

/**
 * A War printed on an Event card (§16.3): "›Poland Declares War on ›Teutonic
 * Order". Either side may be a Realm with no seat, so the War is written to
 * `state.wars` with `byEvent`; a War that already holds is not doubled.
 * @returns {{field:string, who:string, target:string, amount:number, before:any, after:any,
 *   printed:string, clamped:boolean, refused?:string}}
 */
function applyFactWar(state, step) {
    // "›Hungary, if an NPR, Declares War on the [Town]/[Vassal token] Owners": the
    // target is not a Realm but whoever holds the Towns the card just marked. One
    // War per Owner, declared by the named Realm (an NPR: `onlyNpr` skips a seat).
    if (step.field === 'warOnOwners') {
        const who = EUNpr.realmById(String(step.who)) ? step.who : null;
        const skipSeat = step.onlyNpr && Object.values(state.mats || {}).some(m => m && m.id === step.who);
        if (!who || skipSeat) {
            return { field: 'war', who: step.who, target: null, amount: 0, before: 0, after: 0,
                printed: step.printed, clamped: false,
                refused: skipSeat ? 'держава «' + step.who + '» не NPR: условие карты не выполнено'
                    : 'державы «' + step.who + '» нет ни за столом, ни без игрока' };
        }
        const areas = (state.eventTouched || []).map(a => String(a || '').toUpperCase());
        const owners = [];
        for (const { mat } of matsAtTable(state)) {
            const holds = EURules.landOf(state, mat)
                .some(p => areas.includes(String(p.area || '').toUpperCase())
                    && (p.town || p.vassal || (mat.towns || []).some(t => String(t.area || '').toUpperCase() === String(p.area || '').toUpperCase())));
            if (holds) owners.push(mat.id);
        }
        // §13: an NPR holding a Town in those Areas is an Owner too, and a War on it
        // is a War the rules already allow (`state.wars` keeps NPR sides by id).
        for (const area of areas) {
            for (const npr of nprTownsIn(state, area)) {
                if (!owners.includes(npr.realm)) owners.push(npr.realm);
            }
        }
        const done = [];
        for (const owner of owners) {
            const got = applyFactWar(state, { who: step.who, target: owner, printed: step.printed });
            if (got && !got.refused) done.push(owner);
        }
        return { field: 'war', who: step.who, target: done, amount: done.length, before: 0,
            after: done.length, printed: step.printed, clamped: false,
            refused: done.length ? undefined : 'в названных областях нет держав с городами' };
    }
    const norm = s => String(s || '').toLowerCase().replace(/[.’']/g, '').trim();
    const seats = Object.values(/** @type {Record<string, any>} */ (state.mats || {})).filter(Boolean);
    const a = seats.find(m => m.id === step.who) ? step.who : step.who;
    const b = seats.find(m => m.id === norm(step.target)) ? seats.find(m => m.id === norm(step.target)).id : norm(step.target);
    const known = id => seats.some(m => m.id === id)
        || (typeof EUNpr !== 'undefined' && !!EUNpr.realmById(id));
    if (!known(a) || !known(b)) {
        return { field: 'war', who: a, target: b, amount: 0, before: 0, after: 0,
            printed: step.printed, clamped: false,
            refused: 'державы «' + (!known(a) ? step.who : step.target) + '» нет ни за столом, ни без игрока' };
    }
    const already = (state.wars || []).some(w => !w.ended
        && ((w.attacker === a && w.defender === b) || (w.attacker === b && w.defender === a)));
    if (already) {
        return { field: 'war', who: a, target: b, amount: 0, before: 1, after: 1,
            printed: step.printed, clamped: false, refused: 'война ' + a + ' и ' + b + ' уже идёт' };
    }
    state.wars = (state.wars || []).concat([{
        id: 'war-' + ((state.warSeq || 0) + 1),
        attacker: a, defender: b,
        since: { age: state.turn.age, round: state.turn.round },
        byEvent: true,
        casus: true,
    }]);
    state.warSeq = (state.warSeq || 0) + 1;
    // "… (any Truce or [Alliance] is removed)": the card says the War also ends the
    // Truce and the Alliance, so both tokens come off with it.
    if (step.unTruce) {
        state.truces = (state.truces || []).filter(t => !((t.a === a && t.b === b) || (t.a === b && t.b === a)));
    }
    if (step.unAlliance) {
        // The card removes the Alliance between the two Realms that go to War — not
        // a third party's Alliance with either of them. A Realm with no mat keeps
        // its own lists, so only the seats' mats are touched.
        for (const mat of seats) {
            const partner = mat.id === a ? b : (mat.id === b ? a : null);
            if (!partner) continue;
            mat.alliances = (mat.alliances || []).filter(x => x !== partner);
        }
    }
    return { field: 'war', who: a, target: b, amount: 1, before: 0, after: 1,
        printed: step.printed, clamped: false };
}

/**
 * A token step: Influence or a Claim in an Area, an Alliance or a Royal Marriage
 * with a Realm. The printed limits hold (§11.1: 5 Influence per Area), and a step
 * that cannot be placed is refused with the reason, not dropped.
 * @returns {{field:string, who:string, amount:number, before:any, after:any, printed:string, clamped:boolean,
 *   area?:string, with?:string, refused?:string}}
 */
function applyTokenStep(state, mat, step) {
    if (step.field === 'influence' || step.field === 'claim') {
        const area = areaNameOf(step.area);
        if (!area) {
            return { field: step.field, who: mat.id, amount: 0, before: null, after: null,
                printed: step.printed, clamped: false, refused: 'на карте нет области «' + step.area + '»' };
        }
        if (step.field === 'influence') {
            const before = influenceIn(mat, area);
            const after = Math.max(0, Math.min(EURulesData.DIPLO.INFLUENCE_MAX, before + step.amount));
            if (after !== before) (mat.influence = mat.influence || []).push({ area, value: after - before });
            return { field: 'influence', who: mat.id, area, amount: step.amount, before, after,
                printed: step.printed, clamped: after !== before + step.amount };
        }
        // "You can only have 1 Claim in each Area" (§16.3).
        mat.claims = mat.claims || [];
        const before = mat.claims.filter(c => c === area).length;
        if (step.amount > 0 && before === 0) mat.claims.push(area);
        if (step.amount < 0) mat.claims = mat.claims.filter(c => c !== area);
        const after = mat.claims.filter(c => c === area).length;
        return { field: 'claim', who: mat.id, area, amount: step.amount, before, after,
            printed: step.printed, clamped: false };
    }
    const other = realmAtTable(state, step.realm);
    if (!other) {
        // A Realm with no seat still takes an Alliance or a Marriage token: §13
        // keeps those tokens on the NPR itself, so it is written to its own list
        // and a War with it does not erase it.
        const npr = typeof EUNpr !== 'undefined' ? EUNpr.realmById(String(step.realm || '')) : null;
        if (npr) {
            // §21: the Realm that left the game "cannot be Allied or Vassalized".
            // Its Towns still stand on the map under its flag, but no new Alliance
            // token goes to it; an existing one was already terminated.
            const retired = (state.retired || []).some(r => r.realm === npr.id);
            if (retired && step.field === 'alliance' && step.amount > 0) {
                return { field: step.field, who: mat.id, amount: 0, before: null, after: null,
                    printed: step.printed, clamped: false,
                    refused: 'выбывшая держава «' + npr.id + '» не может быть союзником (§21)' };
            }
            const list = step.field === 'alliance' ? 'alliances' : 'marriages';
            const mine = mat[list] = mat[list] || [];
            const before = mine.includes(npr.id);
            if (step.amount > 0 && !before) mine.push(npr.id);
            if (step.amount < 0 && before) mat[list] = mine.filter(a => a !== npr.id);
            return { field: step.field, who: mat.id, with: npr.id, amount: step.amount,
                before, after: (mat[list] || []).includes(npr.id), printed: step.printed, clamped: false };
        }
        return { field: step.field, who: mat.id, amount: 0, before: null, after: null,
            printed: step.printed, clamped: false, refused: 'державы «' + step.realm + '» нет за столом' };
    }
    const list = step.field === 'alliance' ? 'alliances' : 'marriages';
    const mine = mat[list] = mat[list] || [];
    const theirs = other[list] = other[list] || [];
    const before = mine.includes(other.id);
    if (step.amount > 0 && !before) { mine.push(other.id); theirs.push(mat.id); }
    if (step.amount < 0 && before) {
        mat[list] = mine.filter(a => a !== other.id);
        other[list] = theirs.filter(a => a !== mat.id);
    }
    const after = (mat[list] || []).includes(other.id);
    return { field: step.field, who: mat.id, with: other.id, amount: step.amount,
        before, after, printed: step.printed, clamped: false };
}

/**
 * The unpicked, non-Basic Ideas of one type on the display (rules/08-ideas), which
 * is what a card's "unpicked non-Basic Ideas" shuffles back into the deck.
 * @returns {string[]} idea ids in display order
 */
function unpickedIdeas(state, deck) {
    const book = ideaDisplay(state);
    return (book.display[deck] || []).filter(id => {
        const face = ideaFaces().find(i => i.id === id);
        if (!face) return false;
        return !face.basic && !(book.researched[id] || []).length;
    });
}

/**
 * §16.3 / rules/08-ideas: "discard up to 3 Milestones and/or unpicked non-Basic
 * Ideas and draw random replacements of matching type" — the card lets the player
 * trade the dead paper of the Age for fresh faces.
 *
 * What is replaced is the FIRST face of each list, in the order the card prints
 * them (Milestones first, then Ideas by their columns, adm → dip → mil): the card
 * gives a bound, not a pick, so the table's default is the top of each list.
 *   - a Milestone whose row is already scored by somebody is not discarded: the
 *     scores on it are the table's, and the card cannot unscore them;
 *   - an Idea goes back to its own column's deck and a face of the same type that
 *     is neither on display nor researched takes its place — no new deck is opened.
 * @returns {{milestones:Array<{id:string,title:string,replacement:any}>, ideas:Array<{id:string,deck:string,replacement:string|null}>,
 *   left:number, notes:string[]}}
 */
function replaceDeadPaper(state, limit) {
    const out = { milestones: [], ideas: [], left: limit, notes: [] };
    if (!(limit > 0)) return out;
    // Milestones of the Age, unscored only, in the order they were dealt.
    for (const milestone of (state.milestones || [])) {
        if (out.left <= 0) break;
        if ((milestone.scored || []).length) continue;
        const age = milestone.age;
        const taken = new Set((state.milestones || []).map(m => m.id));
        const pool = milestoneFaces().filter(f => f.age === age && f.category === milestone.category
            && !taken.has(f.id));
        out.left -= 1;
        if (!pool.length) {
            out.notes.push('мевех эпохи больше нет: ' + (milestone.title || milestone.id));
            continue;
        }
        const face = pool[EUState.pick(state, pool.length)];
        const replacement = { id: face.id, age: face.age, category: face.category, title: face.title,
            requirement: face.requirement,
            reward: { kind: face.rewardKind, amount: face.rewardAmount, power: face.rewardPower || null },
            scored: [] };
        const at = state.milestones.indexOf(milestone);
        state.milestones[at] = replacement;
        out.milestones.push({ id: milestone.id, title: milestone.title, replacement: replacement.id });
    }
    // Ideas: one column at a time, the top unpicked face of each.
    for (const deck of EURulesData.IDEAS.DECKS) {
        if (out.left <= 0) break;
        const book = ideaDisplay(state);
        const list = book.display[deck] || [];
        const at = list.findIndex(id => unpickedIdeas(state, deck).includes(id));
        if (at < 0) continue;
        const old = list[at];
        const used = new Set([].concat(...EURulesData.IDEAS.DECKS.map(d => book.display[d] || []),
            Object.keys(book.researched || {})));
        const pool = ideaFaces().filter(i => i.deck === deck && !i.basic && !used.has(i.id));
        out.left -= 1;
        if (!pool.length) {
            out.notes.push('в колоде ' + deck + ' не осталось новых идей');
            continue;
        }
        const face = pool[EUState.pick(state, pool.length)];
        list[at] = face.id;
        out.ideas.push({ id: old, deck, replacement: face.id });
    }
    return out;
}

/**
 * A card's "may discard up to 3 Milestones and/or unpicked non-Basic Ideas and draw
 * random replacements of matching type" (§16.3): the count is the card's, the
 * faces are the ones the decks still hold.
 */
EURules.add('replaceDeadPaper', {
    hint: 'заменить до N вех и/или неисследованных не-базовых идей случайными того же типа',
    fields: { limit: 'number' },
    apply(state, cmd) {
        const moved = replaceDeadPaper(state, Math.max(0, Number(cmd.limit) || 0));
        return { ok: true, log: { kind: 'event', data: { deadPaper: moved } } };
    },
});

/**
 * Play the printed text of one Event (§16.3): read it into steps (EUEffects), then
 * apply each step. "You" is the player who took the card. Everything the reader
 * could not turn into a step comes back in `refused`, with its sentence and the
 * reason, so the screen says "this card did not do this" instead of pretending.
 * @returns {{steps:Array<any>, refused:Array<{sentence:string, why:string}>}}
 */
EURules.eventPlay = function eventPlay(state, card, option, seat) {
    const read = EUEffects.read(card, option, realmNamesOf(state));
    const actor = state.mats[seat] && state.mats[seat].id;
    const done = [];
    const refused = read.refused.slice();
    // §16.3: the choices the card hands the table ("Choose an Area adjacent to your
    // Realm", "Pick an independent Realm …"). A caller may name them; otherwise the
    // board answers, in the same order a replay would read it.
    const picked = state.eventPick || {};
    state.eventPicked = state.eventPicked || {};
    // The Areas this card has already touched, for the sentences that say "the
    // affected Areas" — a track of the card being played, wiped with each card.
    state.eventTouched = [];
    const apply = (step) => {
        // "Choose an Area adjacent to your Realm." — the choice the sentences after
        // it live on: an Area of the map touching the actor's land.
        if (step.field === 'chooseArea' && step.ownTown) {
            // "Choose an Area where you have a [Town] without [Unrest], and another
            // Area adjacent to it" (§16.3): the first Area is the actor's own, the
            // second a neighbour of it. Both are kept for "in each Area".
            const mat = matOf(state, actor);
            const land = mat ? EURules.landOf(state, mat) : [];
            const own = [...new Set(land.map(p => String(p.area || '').toUpperCase()))]
                .filter(a => EURebels.provinces(mat).some(p => String(p.area || '').toUpperCase() === a && !p.unrest))
                .sort();
            const want = picked.chooseArea || state.eventPicked.chooseArea;
            const first = (want ? EUGeography.areaName(want) : null) || own[0] || null;
            if (!first) {
                refused.push({ sentence: step.printed, why: 'у державы нет области с городом без беспокойства' });
                return;
            }
            const near = ((state.adjacency || {})[first] || []).map(a => String(a).toUpperCase())
                .filter(a => EUGeography.area(a)).sort();
            const second = (picked.chooseAreaTwo || state.eventPicked.chooseAreaTwo || near[0] || null);
            if (!second) {
                refused.push({ sentence: step.printed, why: 'у области «' + first + '» нет соседней на карте' });
                return;
            }
            state.eventPicked.chooseArea = first;
            state.eventPicked.chooseAreaTwo = second;
            state.eventPicked.chooseAreas = [first, second];
            done.push({ field: 'chooseArea', who: actor, area: first, also: second, amount: 2,
                printed: step.printed, chosen: true,
                notes: ['область своей земли: ' + first, 'соседняя область: ' + second] });
            return;
        }
        if (step.field === 'chooseArea') {
            const key = 'chooseArea';
            const want = picked[key] || state.eventPicked[key];
            const mat = matOf(state, actor);
            const mine = mat ? EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()) : [];
            const near = new Set();
            for (const area of mine) for (const next of ((state.adjacency || {})[area] || [])) near.add(String(next).toUpperCase());
            for (const area of mine) near.delete(area);
            const names = [...near].filter(a => EUGeography.area(a));
            const chosen = (want ? EUGeography.areaName(want) : null) || names.sort()[0] || null;
            if (!chosen) {
                refused.push({ sentence: step.printed, why: 'у державы нет соседней области на карте' });
                return;
            }
            state.eventPicked[key] = chosen;
            done.push({ field: 'chooseArea', who: actor, area: chosen, amount: 1, printed: step.printed,
                chosen: true, notes: [want && EUGeography.areaName(want) === chosen ? 'выбрано вызывающим' : 'выбрано по карте'] });
            return;
        }
        // "Pick an independent Realm with 1+ [Royal Marriage tokens] on it": the
        // Realm carrying an incoming Marriage token, first in seat order — the
        // table's own answer, kept for the flip that follows.
        if (step.field === 'pickSuccession') {
            const list = matsAtTable(state).filter(x => matsAtTable(state).some(y => marriageWith(y.mat, x.mat.id)));
            const chosen = picked.pickSuccession || state.eventPicked.pickSuccession
                || (list.length ? list[0].mat.id : null);
            if (!chosen) {
                refused.push({ sentence: step.printed, why: 'ни на одной державе нет чужого брачного токена' });
                return;
            }
            state.eventPicked.pickSuccession = chosen;
            done.push({ field: 'pickSuccession', who: actor, realm: chosen, amount: 1,
                printed: step.printed, chosen: true, notes: ['держава со спорным браком: ' + chosen] });
            return;
        }
        // "All players with [Town] in this Area" — the seats holding a Town in the
        // Area the card just chose.
        if (step.who === 'townsIn') {
            const area = String(state.eventPicked.chooseArea || picked.chooseArea || '').toUpperCase();
            if (!area) {
                refused.push({ sentence: step.printed, why: 'карта не назвала область для этого эффекта' });
                return;
            }
            for (const { mat } of matsAtTable(state)) {
                if (!EURules.landOf(state, mat).some(p => String(p.area || '').toUpperCase() === area)) continue;
                apply(Object.assign({}, step, { who: mat.id }));
            }
            return;
        }
        // "›France and ›England gain 1 [Military Power]": one step for each of the pair.
        if (step.who === 'both' && step.pair) {
            for (const id of step.pair) apply(Object.assign({}, step, { who: id, pair: null }));
            return;
        }
        // "All players …" / "Each other player …": one step per seat at the table.
        if (step.who === 'all' || step.who === 'others') {
            for (const { seat: seatKey, mat } of matsAtTable(state)) {
                if (step.who === 'others' && actor && mat.id === actor) continue;
                if (!mat.id) continue;
                apply(Object.assign({}, step, { who: mat.id }));
                void seatKey;
            }
            return;
        }
        const who = step.who === 'you' ? actor : step.who;
        const owner = matOf(state, who);
        // p. 9 "General Event Rules": when the card acts on a BOT, the Bot's own
        // counters stand in for the mat a player keeps — never a silent skip.
        if (owner && owner.bot) {
            const ruled = botEventRule(state, card, step, owner);
            if (ruled) {
                for (const row of ruled.steps) done.push(row);
                for (const why of ruled.refused) refused.push(why);
                return;
            }
            // "Event/option has no applicable effects: Gain 1 [Bot Power]" — the
            // printed consolation of the Bot page, once per card, when the card's
            // own words give the Bot nothing it can take.
            refused.push({ sentence: step.printed, why: 'боту этот эффект не применяется' });
            return;
        }
        const applied = applyEventStep(state, Object.assign({}, step, { who: who || step.who }));
        // Only an Area that actually took the token counts as \"affected\": a refused
        // step touched nothing, and the \"Place N [Rebel Units] in the affected Areas\"
        // after it must not read it as a place that happened.
        if (applied && applied.area && !applied.refused) state.eventTouched.push(applied.area);
        // A token that found no Area on the map or no Realm at the table is a
        // refusal, not a step: the card says it, and nothing was written.
        if (applied && applied.refused) refused.push({ sentence: step.printed, why: applied.refused });
        else if (applied) done.push(applied);
        else refused.push({ sentence: step.printed, why: 'у этой державы нет такого запаса' });
    };
    for (const step of read.steps) apply(step);
    // §16.3: the sentences that print a CHOICE or a CONDITION are not dropped —
    // the branch the table takes is applied here, by the same step writer, and a
    // branch nobody can take is refused in the open.
    const choices = EUEffects.choices(card, option);
    const branches = [];
    // Alternatives of one sentence ("either X or Y") are one choice: only the
    // first is applied, unless the caller names another. Everything else that the
    // board allows is applied in the order printed.
    const altGroups = new Map();
    for (const branch of choices.choices) {
        if (branch.kind !== 'alt') continue;
        if (!altGroups.has(branch.group)) altGroups.set(branch.group, []);
        altGroups.get(branch.group).push(branch);
    }
    const takeAlt = new Set([...altGroups.values()].map(list => list[0].id));
    // The outcome of the branch just taken, for the "If they do / If not" chain.
    let chain = null;
    for (const branch of choices.choices) {
        if (branch.kind === 'alt' && !takeAlt.has(branch.id)) {
            branches.push({ id: branch.id, kind: branch.kind, text: branch.text,
                condition: null, cost: null, steps: [], refused: [], notTaken: true });
            continue;
        }
        // "If they do … / If not …" is the outcome of the branch printed just
        // before it, not a fact about the board: the chain holds it, and a chain
        // whose first branch was refused is not taken — never an effect applied on
        // a condition nobody could check. Any other condition is a fact the
        // table answers.
        let holds = null;
        if (branch.condition && branch.condition.kind === 'chain') {
            holds = chain ? (branch.condition.negated ? chain !== 'done' : chain === 'done') : null;
        } else if (branch.condition) {
            holds = conditionHolds(state, branch.condition, actor || 'you',
                EUEffects.realmIn(branch.text, realmNamesOf(state)));
        }
        if (branch.condition && holds !== true) {
            branches.push({ id: branch.id, kind: branch.kind, text: branch.text,
                condition: branch.condition, cost: branch.cost, steps: [], refused: [], notTaken: true });
            continue;
        }
        const applied = EURules.eventBranch(state, branch, realmNamesOf(state),
            { actor, who: 'you' });
        branches.push({ id: branch.id, kind: branch.kind, text: branch.text,
            condition: branch.condition, cost: branch.cost,
            steps: applied.steps, refused: applied.refused });
        // The chain reads the ACTUAL result: a branch that refused did not happen.
        if (applied.steps.length && !applied.refused.length) chain = 'done';
        else if (applied.refused.length) chain = 'refused';
        for (const step of applied.steps) done.push(Object.assign({ branch: branch.id }, step));
        for (const why of applied.refused) refused.push(why);
    }
    for (const why of choices.refused) refused.push(why);
    // A sentence whose only content was a branch was already refused as "a
    // condition or a choice" by `read`: its branch is applied above, so the
    // blanket refusal goes away and the branch's own lines stand in its place.
    const branched = new Set(choices.choices.map(c => c.sentence));
    const kept = refused.filter(r => !(r.sentence && branched.has(r.sentence)
        && /условие или выбор/.test(r.why || '')));
    return { steps: done, refused: kept, branches };
};

/**
 * The printed rules a BOT follows when an Event acts on it (solo-bot p. 9,
 * "General Event Rules"). A Bot has no Monarch Power, no Treasury and no mat
 * tracks of its own: each of them becomes the Bot's own counter, at the printed
 * rate. A rule that is not written on that page is `null` — never invented.
 * @returns {{steps:Array<any>, refused:Array<any>}|null}
 */
function botEventRule(state, card, step, mat) {
    const B = EURulesData.BOT;
    const amount = step.amount;
    const done = [];
    const same = (field, sign, notes) => {
        const before = field === 'botPower' ? (mat.botPower || 0) : null;
        if (field === 'botPower') mat.botPower = Math.max(0, (mat.botPower || 0) + sign);
        done.push({ field, who: mat.id, amount: sign, before, after: mat.botPower,
            printed: step.printed, clamped: false, bot: true, notes });
        return { steps: done, refused: [] };
    };
    const notes = [];
    // "Gaining/losing [Monarch Power]: Gain/lose [Bot Power]" — one for one.
    if (step.field === 'adm' || step.field === 'dip' || step.field === 'mil') {
        notes.push('власть монарха у бота — его сила');
        return same('botPower', Math.sign(amount) * Math.abs(amount), notes);
    }
    // "Gaining/losing [Ducats]: Gain/lose 1 [Bot Power] per 10 [Ducats], rounded
    // up. Maximum 3 [Bot Power]."
    if (step.field === 'ducats') {
        const power = Math.min(B.EVENT_DUCATS_POWER_MAX, Math.ceil(Math.abs(amount) / B.EVENT_DUCATS_PER_POWER));
        notes.push(Math.abs(amount) + ' дукатов — ' + power + ' силы ('
            + B.EVENT_DUCATS_PER_POWER + ' за 1, не больше ' + B.EVENT_DUCATS_POWER_MAX + ')');
        return same('botPower', Math.sign(amount) * power, notes);
    }
    // "Gaining [Stability]: Remove 1 [Unrest] per step. Gain 2 [Bot Power] per
    // step if Bot has no [Unrest]. Losing [Stability]: Gain 1 [Unrest] per step."
    if (step.field === 'stability') {
        if (amount > 0) {
            let power = 0;
            for (let i = 0; i < amount; i++) {
                const rest = (mat.towns || []).find(t => t.unrest === true);
                if (rest) removeUnrest(mat, rest.name);
                else power += B.STABILITY_POWER;
            }
            if (power) return same('botPower', power, ['стабильность без беспокойства — сила']);
            return { steps: [{ field: 'stability', who: mat.id, amount, printed: step.printed,
                bot: true, notes: ['беспокойство снято вместо стабильности'] }], refused: [] };
        }
        const added = addUnrestSomewhere(state, mat, Math.abs(amount));
        return { steps: [{ field: 'unrest', who: mat.id, amount: added.added.length,
            printed: step.printed, bot: true, notes: added.added }], refused: [] };
    }
    // "Gaining/losing [Royal Marriage]/[Alliance]: Pick NPR with, respectively, the
    // highest (gain) or lowest (lose) Base Tax possible."
    if (step.field === 'marriage' || step.field === 'alliance') {
        const near = EUBotDiplo.around ? EUBotDiplo.around(state, mat) : [];
        const pool = near.filter(r => !r.opponent).slice()
            .sort((a, b) => (amount > 0 ? b.tax - a.tax : a.tax - b.tax) || a.id.localeCompare(b.id));
        const pick = pool[0] || null;
        if (!pick) return { steps: [], refused: [{ sentence: step.printed, why: 'у бота нет соседней державы без игрока' }] };
        if (amount > 0) {
            if (step.field === 'alliance') mat.alliances = (mat.alliances || []).concat([pick.id]);
            else mat.marriages = (mat.marriages || []).concat([{ realm: pick.id, area: pick.capital || null }]);
        } else {
            if (step.field === 'alliance') mat.alliances = (mat.alliances || []).filter(x => x !== pick.id);
            else mat.marriages = (mat.marriages || []).slice(1);
        }
        return { steps: [{ field: step.field, who: mat.id, amount, realm: pick.id,
            printed: step.printed, bot: true, notes: ['по печатной привилегии: ' + pick.id] }], refused: [] };
    }
    // "Ignore non-applicable effects" — a Battle Action, a Trade card, a General.
    return null;
}

/**
 * Take one printed BRANCH of an Event (§16.3): a clause the card offers with a
 * condition ("If at Peace with them …") or a price ("you may pay 5 [Ducats] to
 * …"), or one of two alternatives ("either … or …"). The branch's own words are
 * read by the same sentence reader, and applied by the same step writer, so a
 * conditional Event can never move numbers a plain Event could not.
 * @param {any} branch one row of `EUEffects.choices(card, option).choices`
 * @param {string[]} realmNames the Realms of the table, by id
 * @param {{who?:string, other?:string}} ctx the acting Realm and the one named
 * @returns {{steps:Array<any>, refused:Array<any>, cost?:any}}
 */
EURules.eventBranch = function eventBranch(state, branch, realmNames, ctx) {
    const done = [];
    const refused = [];
    if (!branch) return { steps: done, refused: [{ why: 'такой ветки на карте нет' }] };
    const who = (ctx && ctx.who) || 'you';
    if (branch.cost) {
        const mat = matOf(state, who === 'you' ? (ctx && ctx.actor) : who);
        if (!mat) return { steps: done, refused: [{ why: 'нет державы, которая платит цену' }] };
        const field = branch.cost.field;
        const before = field === 'ducats' ? mat.ducats
            : field === 'adm' || field === 'dip' || field === 'mil' ? (mat.monarch || {})[field]
                : mat[field];
        if ((before || 0) < branch.cost.amount) {
            return { steps: done, refused: [{ why: 'цена ветки не по карману: ' + branch.cost.amount + ' [' + branch.cost.resource + ']' }] };
        }
        if (field === 'ducats') mat.ducats = round1((mat.ducats || 0) - branch.cost.amount);
        else if (field === 'adm' || field === 'dip' || field === 'mil') mat.monarch[field] -= branch.cost.amount;
        else mat[field] = (mat[field] || 0) - branch.cost.amount;
        done.push({ field, who: mat.id, amount: -branch.cost.amount, before, after: mat[field],
            printed: branch.cost.amount + ' [' + branch.cost.resource + ']', clamped: false });
    }
    // The branch's own clause, read and written by one door.
    const actor = EUEffects.actorOf(branch.text, realmNames);
    if (actor.error) {
        // No subject: the branch belongs to the Event's own Realm (§16.3 "you").
        const read = EUEffects.steps(branch.text, { who });
        if (read.error) refused.push({ sentence: branch.text, why: read.error });
        else {
            for (const step of read.steps) {
                const applied = applyEventStep(state, Object.assign({}, step,
                    { who: step.who === 'you' ? (ctx && ctx.actor) || step.who : step.who }));
                if (applied && applied.refused) refused.push({ sentence: step.printed, why: applied.refused });
                else if (applied) done.push(applied);
                else refused.push({ sentence: step.printed, why: 'у этой державы нет такого запаса' });
            }
        }
        return { steps: done, refused, cost: branch.cost || null };
    }
    const read = EUEffects.steps(branch.text, actor);
    if (read.error) refused.push({ sentence: branch.text, why: read.error });
    else {
        for (const step of read.steps) {
            const applied = applyEventStep(state, Object.assign({}, step,
                { who: step.who === 'you' ? (ctx && ctx.actor) || step.who : step.who }));
            if (applied && applied.refused) refused.push({ sentence: step.printed, why: applied.refused });
            else if (applied) done.push(applied);
            else refused.push({ sentence: step.printed, why: 'у этой державы нет такого запаса' });
        }
    }
    return { steps: done, refused, cost: branch.cost || null };
};

/**
 * The branch a table takes when nobody chooses one — the printed preferences of
 * the bot pages, in the order they bind a Realm that cannot speak: an affordable
 * price is paid when the clause gains more than it costs, a satisfied condition
 * is taken, and of two alternatives the first is kept. Used for the Events of a
 * Realm whose seat is a bot, so an unheld card is never a silent card.
 * @returns {any|null}
 */
EURules.pickBranch = function pickBranch(state, card, option, realmId) {
    const read = EUEffects.choices(card, option);
    const names = realmNamesOf(state);
    const usable = [];
    for (const branch of read.choices) {
        if (branch.kind === 'pay') {
            const mat = matOf(state, realmId);
            if (!mat) continue;
            const field = branch.cost.field;
            const before = field === 'ducats' ? mat.ducats
                : field === 'adm' || field === 'dip' || field === 'mil' ? (mat.monarch || {})[field] : mat[field];
            if ((before || 0) < branch.cost.amount) continue;
            usable.push(branch);
            continue;
        }
        if (branch.kind === 'if') {
            const holds = conditionHolds(state, branch.condition, realmId,
                EUEffects.realmIn(branch.text, names));
            if (holds === true) usable.push(branch);
            continue;
        }
        usable.push(branch);
    }
    usable.sort((a, b) => (a.kind === 'alt' ? 0 : 1) - (b.kind === 'alt' ? 0 : 1));
    return usable[0] || null;
};

/** What one Event would change, without changing anything — the panel's answer. */
EURules.eventPreview = function eventPreview(state, id, option) {
    const card = eventById(id);
    if (!card) return { steps: [], refused: [] };
    const read = EUEffects.read(card, option || '', realmNamesOf(state));
    const named = new Map();
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) named.set(mat.id, mat.name);
    return {
        steps: read.steps.map(s => ({ who: s.who, field: s.field, amount: s.amount,
            resource: s.resource, printed: s.printed,
            name: s.who === 'you' ? 'вы' : (named.get(s.who) || s.who),
            // Where a token goes, as the card prints it: the panel shows the card's
            // own words, not the map's name, so the player can find them again.
            where: s.area || s.realm || '' })),
        refused: read.refused,
        // §16.5: what the bottom edge of the card will do, and what it cannot do
        // here, so the panel can say it before the card is taken.
        secondary: (() => {
            const effects = eventEffects(card);
            return {
                keys: effects.keys,
                mortality: effects.mortality,
                colours: effects.colours,
                refused: effects.keys.filter(k => NOT_PRINTED[k])
                    .map(k => ({ symbol: k, why: NOT_PRINTED[k] })),
            };
        })(),
    };
};

EURules.add('takeEvent', {
    hint: 'взять событие раунда (обязательно до паса)',
    // `event` is the card on the display; a table that has no display yet (an old
    // journal, a test that only checks the obligation) may omit it.
    fields: { event: 'string?', option: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        if (mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) {
            return { ok: false, reason: 'событие этого раунда уже взято' };
        }
        const row = state.eventDisplay || [];
        let slot = null;
        let picked = cmd.event || '';
        if (row.length) {
            // Only a FACE-UP Event may be taken (§05 step 1): a card face down is
            // revealed by taking the one before it, not by picking it.
            const open = row.filter(s => s.faceUp);
            if (!open.length) return { ok: false, reason: 'на столе нет открытых событий' };
            if (!picked) return { ok: false, reason: 'выберите открытое событие: ' + open.map(s => s.id).join(', ') };
            slot = open.find(s => s.id === picked) || null;
            if (!slot) return { ok: false, reason: 'это событие не лежит открытым на столе' };
        }
        const card = eventById(picked);
        // A card may offer A or B; nothing else is a choice.
        const option = cmd.option ? String(cmd.option).toUpperCase() : '';
        if (card && (card.options || []).length) {
            if (!option) return { ok: false, reason: 'у события есть выбор: укажите A или B' };
            // A card may print its letter twice (134-1, 229-2): the second option
            // carries the key "A2", and the letter alone still means the first.
            const hit = card.options.find(o => o.key === option) || card.options.find(o => o.choice === option);
            if (!hit) return { ok: false, reason: 'у события нет варианта ' + option };
        }
        // Step 3 of the Event Action: play the Event. What its text says in plain
        // numbers is applied here; what it says in conditions is refused in the
        // open, so the panel can print what this card did and did not do.
        const played = card ? EURules.eventPlay(state, card, option, ctx.seat) : { steps: [], refused: [] };
        // §16.5: the symbols along the bottom edge, after the printed text, left to
        // right, by the Active Player. A symbol this build cannot carry is refused
        // with its reason and travels in the same log as the text's own refusals.
        const secondary = card ? EURules.secondary(state, card, ctx.seat, cmd) : { done: [], refused: [] };
        // 05-basic-actions step 1: "collect any Ducats that are on it".
        const collected = slot ? slot.ducats || 0 : 0;
        if (collected) mat.ducats = round1(mat.ducats + collected);
        if (slot) {
            // The taken Event leaves the table; the Age deck keeps it as played,
            // so an Age can be counted but never dealt twice.
            slot.ducats = 0;
            state.eventDisplay = row.filter(s => s !== slot);
            if (state.eventDeck) state.eventDeck.discard.push(slot.id);
        }
        // Step 2: 2 Ducats from the General Supply onto each Event still face-up.
        for (const left of state.eventDisplay || []) {
            if (left.faceUp) left.ducats = (left.ducats || 0) + EURulesData.EVENT.ADD_PER_LEFT;
        }
        // Step 7: turn over a face-down Event, if any remain.
        const hidden = (state.eventDisplay || []).find(s => !s.faceUp);
        if (hidden) hidden.faceUp = true;
        mat.eventsTaken++;
        mat.hasTakenTurn = true;
        if (state.turn.final) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return {
            ok: true,
            log: {
                kind: 'event',
                data: {
                    event: picked || null,
                    option: option || null,
                    ducats: collected,
                    title: card ? card.title : '',
                    // The printed effects that took hold, and the ones left to the
                    // table with the reason — never a silent "done".
                    steps: played.steps,
                    refused: played.refused.concat(secondary.refused.map(r => r.symbol + ': ' + r.why)),
                    // §16.5: what the bottom edge of the card did, symbol by symbol.
                    secondary: secondary.done,
                    next: moved.data.seat === undefined ? null : moved.data.seat,
                },
            },
        };
    },
});

// ---------------------------------------------------------------------------
//  V23 — §16.5 Secondary Effects: the symbols along the bottom edge of an Event
//  card, resolved left to right by the Active Player after the printed text.
//  Every symbol is a rule of §16.5 and writes through the helpers above; a symbol
//  this table cannot carry (the map tokens of the Distant Continents, the ships of
//  a Sea Zone the boards have not printed) is *refused in the open* with its
//  reason, never pretended.
// ---------------------------------------------------------------------------

/** The printed symbols of one Event card, in the order the card prints them. */
function eventEffects(card) {
    const read = card && card.effects ? card.effects : null;
    if (!read) return { keys: [], mortality: '', colours: [] };
    return { keys: Array.isArray(read.keys) ? read.keys.slice() : [],
        mortality: read.mortality || '', colours: Array.isArray(read.colours) ? read.colours.slice() : [] };
}

/** The Realm id a Marriage token names, old shape (string) or new (object). */
function marriageRealmOf(token) {
    return token && typeof token === 'object' ? token.realm : token;
}

/** Is this Marriage token on its Disputed Succession side (§11.2)? */
function marriageDisputed(token) {
    return !!(token && typeof token === 'object' && token.disputed);
}

/** Replace a Realm's Marriage list, keeping the old and new shapes readable. */
function setMarriages(mat, list) {
    mat.marriages = list.map(m => (typeof m === 'string' ? m : m.realm)).filter(Boolean);
}

/**
 * §11.2: a Disputed Succession is triggered for a Realm — every Marriage token
 * standing on it flips to its Disputed Succession side. A flipped token stays in
 * both lists as `{ realm, disputed: true }`: it still is a Marriage, and it now is
 * a Casus Belli for everyone (§11.2, p. 22). A token already flipped is left as is.
 * @returns {string[]} the Realm ids whose token changed side
 */
function flipMarriagesOn(state, realm) {
    const id = String(realm || '');
    if (!id) return [];
    const flipped = [];
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (!mat) continue;
        let touched = false;
        const next = (mat.marriages || []).map(m => {
            const other = marriageRealmOf(m);
            if (other !== id) return m;
            if (marriageDisputed(m)) return m;
            touched = true;
            return { realm: id, disputed: true };
        });
        if (touched) { mat.marriages = next; flipped.push(mat.id); }
    }
    return flipped;
}

/** Does this Realm hold a Marriage token of the named Realm, disputed or not? */
function marriageWith(mat, realm) {
    return (mat.marriages || []).some(m => marriageRealmOf(m) === realm);
}

/** Is the Marriage between two Realms on its Disputed Succession side? */
function marriageIsDisputed(state, a, b) {
    const A = matOf(state, a);
    const B = matOf(state, b);
    const one = A ? (A.marriages || []).find(m => marriageRealmOf(m) === b) : null;
    const two = B ? (B.marriages || []).find(m => marriageRealmOf(m) === a) : null;
    return marriageDisputed(one) || marriageDisputed(two);
}

/** Every Realm at the table whose mat is known, in seat order. */
function matsAtTable(state) {
    return Object.entries(/** @type {Record<string, any>} */ (state.mats || {}))
        .filter(([, mat]) => Boolean(mat))
        .map(([seat, mat]) => ({ seat: Number(seat), mat }));
}

/** The name of a Character the card may sicken: its printed name, or none. */
function characterLabel(who) {
    return who && who.name ? who.name : '';
}

/**
 * §16.5 Character Mortality: every character whose portrait carries the shape the
 * card prints takes an Ill Health token; a second token kills him and his card
 * leaves the table. On this table the characters are the General and the Advisors
 * of every Realm's mat — the same tokens the Battle wounds (§09c).
 */
function applyMortality(state, card) {
    const shape = eventEffects(card).mortality;
    if (!shape) return { died: [], wounded: [], said: '' };
    const died = [];
    const wounded = [];
    for (const { mat } of matsAtTable(state)) {
        const chars = [];
        // §16.5: the shape beside the RULER's portrait is the Ruler's own — the
        // realm card prints it, and the Ruler is the one character every Realm
        // always has. A General and an Advisor are the shapes of their own cards.
        if (mat.ruler) chars.push({ list: 'ruler', who: mat.ruler });
        if (mat.general) chars.push({ list: 'general', who: mat.general });
        for (const advisor of mat.advisors || []) chars.push({ list: 'advisors', who: advisor });
        for (const entry of chars) {
            if (!entry.who || entry.who.mortality !== shape) continue;
            entry.who.illHealth = (entry.who.illHealth || 0) + 1;
            const label = characterLabel(entry.who) || entry.who.type || entry.list;
            const limit = Number(entry.who.health) || 2;
            if (entry.who.illHealth >= limit) {
                // \"they die and their card is discarded\"
                if (entry.list === 'general') mat.general = null;
                else if (entry.list === 'ruler') {
                    // §16.5: the Ruler's card is discarded, and the Realm stands in
                    // Interregnum until a Character is Appointed (rules/09a §9.4:
                    // an Interregnum Ruler costs nothing to appoint).
                    mat.ruler = null;
                    mat.interregnum = true;
                } else mat.advisors = (mat.advisors || []).filter(a => a !== entry.who);
                died.push({ realm: mat.id, who: label, shape });
            } else {
                wounded.push({ realm: mat.id, who: label, shape, tokens: entry.who.illHealth });
            }
        }
    }
    return { died, wounded, said: '' };
}

/**
 * §16.5 Unrest/Rebellion: every player rolls a Rebel Die for each Town/Vassal with
 * Unrest by the procedure of §14.2; the Active Player rolls only one die.
 */
function applyUnrestSymbol(state, activeSeat) {
    const limit = EURulesData.EVENT.SECONDARY.UNREST_ACTIVE_DICE;
    const done = [];
    for (const { seat, mat } of matsAtTable(state)) {
        const areas = EURebels.unrestAreas(mat);
        const rows = [];
        for (const area of areas) {
            const rolled = rollRebelArea(state, mat, area.area);
            if (rolled.ok) rows.push(rolled);
        }
        if (!rows.length) continue;
        // The Active Player's dice are cut to the printed maximum; the last Areas
        // of his realm wait for the next card, exactly as the printed cap says.
        if (seat === activeSeat) {
            let left = limit;
            for (const row of rows) {
                if (left <= 0) { done.push({ realm: mat.id, area: row.area, skipped: 'предел одного кубика' }); continue; }
                done.push({ realm: mat.id, area: row.area, rolls: row.rolls.slice(0, left) });
                left -= 1;
            }
            continue;
        }
        for (const row of rows) done.push({ realm: mat.id, area: row.area, rolls: row.rolls });
    }
    return done;
}

/**
 * §16.5 Attrition: every PR at War, except the Active Player, loses 1 Land Unit per
 * 4 Deployed Land Units (a Casualty, so the printed fractions are rounded down).
 */
function applyAttrition(state, activeSeat) {
    const ratio = EURulesData.EVENT.SECONDARY.ATTRITION_RATIO;
    const each = EURulesData.EVENT.SECONDARY.ATTRITION_UNITS;
    const atWar = realmsAtWar(state);
    const losses = [];
    for (const { seat, mat } of matsAtTable(state)) {
        if (seat === activeSeat || !atWar.has(mat.id)) continue;
        let land = 0;
        for (const army of mat.armies || []) {
            for (const line of army.units || []) {
                if (!EURulesData.ARMY.LAND.includes(line.type)) continue;
                land += line.count || 0;
            }
        }
        const lose = Math.floor(land / ratio) * each;
        if (!lose) continue;
        let left = lose;
        const gone = [];
        for (const army of mat.armies || []) {
            for (const line of army.units || []) {
                if (left <= 0) break;
                if (!EURulesData.ARMY.LAND.includes(line.type)) continue;
                const take = Math.min(left, line.count || 0);
                line.count = (line.count || 0) - take;
                left -= take;
                gone.push({ where: army.where, type: line.type, count: take });
            }
        }
        for (const army of mat.armies || []) army.units = (army.units || []).filter(u => (u.count || 0) > 0);
        mat.armies = (mat.armies || []).filter(a => (a.units || []).length);
        losses.push({ realm: mat.id, land, lost: lose - left, units: gone });
    }
    return losses;
}

/**
 * §16.5 Native Uprising: every player loses 1 Colonist from the Pool and gains
 * Unrest in a Distant Town. Both halves are taken here — a Distant Town is an
 * ordinary Town of the Realm, and `addUnrest` puts the token on it; a seat with
 * none of its own puts it on an NPR's Distant Town (`nprDistantUnrest`). The
 * printed choice to ignore one of the two effects is carried by `ignore`.
 */
function applyNative(state, activeSeat) {
    const cfg = EURulesData.EVENT.SECONDARY;
    const said = [];
    for (const { seat, mat } of matsAtTable(state)) {
        const lost = (mat.colonists || 0) > 0 ? cfg.NATIVE_COLONISTS : 0;
        mat.colonists = (mat.colonists || 0) - lost;
        // "one of the two may be ignored": a Bot always ignores the Unrest (p. 9,
        // "Native Uprising: Bots always ignore [Unrest]"), and a human player
        // takes it in a Distant Town of its own — the first such Town, in the
        // printed order of the map, never a European one.
        const ignored = !!mat.bot;
        const unrest = [];
        if (!ignored) {
            const distant = (mat.towns || []).filter(t => {
                const row = EUGeography.area(t.area, state);
                return !!(row && row.distant) && !t.unrest;
            });
            for (const town of distant.slice(0, cfg.NATIVE_UNREST)) {
                const got = addUnrest(state, mat, town.name, 1);
                if (got.ok) unrest.push(got.name);
            }
        }
        // A seat with no Distant Town of its own is not the end of the symbol: the
        // card says the Uprising hits the table, so the unrest goes to an NPR's
        // Distant Town as well — the board carries it (`state.nprUnrest`), and the
        // sentence names whose Town took it. A Bot still ignores it (p. 9).
        const npr = ignored ? [] : nprDistantUnrest(state, cfg.NATIVE_UNREST);
        said.push({ realm: mat.id, colonist: !!lost, unrest, ignored,
            active: seat === activeSeat, npr });
    }
    // The symbol is refused only when NOTHING anywhere could take the Uprising:
    // no seat's Town, no NPR's Town, and every human seat already in Unrest there.
    const anySeat = said.some(s => s.unrest.length);
    const anyNpr = said.some(s => (s.npr || []).length);
    const everyIgnored = said.every(s => s.ignored);
    const note = (anySeat || anyNpr || everyIgnored) ? ''
        : 'в дальних городах ставить беспокойство некуда';
    return { said, note };
}

/**
 * §16.5 Native Uprising on a Realm with no mat: the Unrest goes to the Distant
 * Towns an NPR owns, in map order, until the printed count is spent. Nothing is
 * invented: a board with no Distant NPR Town answers with an empty list.
 * @returns {Array<{realm:string, town:string}>}
 */
function nprDistantUnrest(state, limit) {
    if (typeof EUNpr === 'undefined' || !(limit > 0)) return [];
    const out = [];
    const seated = new Set(matsAtTable(state).map(x => x.mat.id));
    for (const realm of EUNpr.realms()) {
        if (seated.has(realm.id)) continue;
        for (const province of EUNpr.provinces(state, realm.id)) {
            if (out.length >= limit) return out;
            const row = EUGeography.area(province.area, state);
            if (!row || !row.distant) continue;
            if (applyNprUnrest(state, realm.id, province.name, true)) {
                out.push({ realm: realm.id, town: province.name });
            }
        }
    }
    return out;
}

/**
 * §16.5 Pirates: one Pirate Ship into a Maritime Trade Node of the Active Player's
 * choice (auto-resolution: the node with the most Merchants, ties by Expanded node,
 * then random). The Ships of a node are state, so every Trade table reads them.
 */
function applyPirates(state, activeSeat, cmd) {
    const table = tradeTable(state);
    const nodes = (typeof EUTrade !== 'undefined' && EUTrade.nodes ? EUTrade.nodes() : []);
    if (!nodes.length) return { refused: 'на карте нет морских торговых узлов' };
    // Merchants are matched by the node id of their printed name: the deck and the
    // setup card spell the same node differently (§12.4).
    const tally = new Map();
    for (const list of Object.values(/** @type {Record<string, any>} */ (table.merchants || {}))) {
        for (const m of list || []) {
            if (!m.node) continue;
            const id = tradeNodeId(state, m.node);
            if (!id) continue;
            tally.set(id, (tally.get(id) || 0) + 1);
        }
    }
    const wanted = cmd && cmd.node ? tradeNodeId(state, cmd.node) : '';
    let node = wanted ? nodes.find(n => n.id === wanted) || null : null;
    if (wanted && !node) return { refused: 'на карте нет торгового узла «' + cmd.node + '»' };
    if (!node) {
        const ranked = nodes.slice().sort((a, b) => (tally.get(b.id) || 0) - (tally.get(a.id) || 0)
            || (b.expanded ? 1 : 0) - (a.expanded ? 1 : 0) || a.id.localeCompare(b.id));
        node = ranked[0] || null;
    }
    if (!node) return { refused: 'на карте нет торгового узла для пирата' };
    table.pirates = table.pirates || {};
    table.pirates[node.id] = (table.pirates[node.id] || 0) + EURulesData.EVENT.SECONDARY.PIRATE_SHIPS;
    return { node: node.id, name: node.name, ships: table.pirates[node.id],
        merchants: tally.get(node.id) || 0 };
}

/**
 * §16.5 Cardinal Dies: remove any Cardinal except the Roma Cardinal from the Curia
 * and slide the rest left. Cardinals live on the mats as a count (§19.1), so the
 * rightmost of them — the card's own order — leaves the Realm that holds them.
 */
function applyCardinalDies(state) {
    const holders = [];
    for (const { mat } of matsAtTable(state)) {
        const n = Number(mat.cardinals) || 0;
        if (n > 0) holders.push({ mat, n });
    }
    if (!holders.length) return { removed: null, said: 'на курии нет кардиналов' };
    holders.sort((a, b) => b.n - a.n || String(a.mat.id).localeCompare(String(b.mat.id)));
    const top = holders[0];
    top.mat.cardinals = top.n - EURulesData.EVENT.SECONDARY.CARDINAL_DEATH;
    return { removed: { realm: top.mat.id, left: top.mat.cardinals }, said: '' };
}

/**
 * §16.5 Disloyal Vassals: every PR with an Area where its Vassal tokens have no
 * Influence/Royal Marriage, or fewer Influence than any Opponent, picks the Area
 * with the most of its Vassal tokens, puts Unrest on all of them there, and places
 * Rebel Units equal to the Tax Value of those Vassals. The Active Player takes the
 * Unrest but places no Rebel Units.
 */
function applyDisloyal(state, activeSeat) {
    const applied = [];
    for (const { seat, mat } of matsAtTable(state)) {
        const byArea = new Map();
        for (const vassal of mat.vassals || []) {
            const area = vassal.area ? areaNameOf(vassal.area) : null;
            if (!area) continue;
            if (!byArea.has(area)) byArea.set(area, []);
            byArea.get(area).push(vassal);
        }
        let best = null;
        for (const [area, vassals] of byArea) {
            const mine = influenceIn(mat, area);
            const rivals = matsAtTable(state)
                .filter(x => x.mat.id !== mat.id)
                .map(x => influenceIn(x.mat, area))
                .reduce((n, v) => Math.max(n, v), 0);
            // §11.2: a Royal Marriage counts as Influence in the partner's Capital Area.
            const married = (mat.marriages || []).some(m => {
                const partner = matOf(state, marriageRealmOf(m));
                return partner && String(capitalOf(partner) || '').toUpperCase() === area;
            });
            // "with either no Influence/Royal Marriage, or with fewer Influence in
            // the Area than any Opponent": holding Influence (or a marriage) is
            // enough unless an Opponent holds more than this Realm.
            if ((mine > 0 || married) && rivals <= mine) continue;
            if (!best || vassals.length > best.vassals.length) best = { area, vassals };
        }
        if (!best) continue;
        const unrest = [];
        let tax = 0;
        for (const vassal of best.vassals) {
            const got = addUnrest(state, mat, vassal.name, 1);
            if (got.ok) unrest.push(vassal.name);
            tax += vassal.tax || 1;
        }
        const rebels = seat === activeSeat
            ? { area: best.area, count: 0, said: 'действующее лицо ставит беспокойство, но не повстанцев' }
            : { ...applyRebelUnits(mat, best.area, tax * EURulesData.EVENT.SECONDARY.DISLOYAL_REBEL_PER_TAX) };
        applied.push({ realm: mat.id, area: best.area, vassals: unrest, rebels });
    }
    return applied;
}

/**
 * §16.5 Spread of Religious Ideas: one Infectious token (Protestant/Counter-
 * Reformed) into an Area adjacent by Land to a cluster of the same faith, then
 * again while clusters remain, up to 4 tokens a Turn and 2 of one type; with no
 * cluster at all, 2 Diverse Faiths tokens into Catholic Areas instead. The faiths
 * of the Areas are read from the boards (§15.3); an Area the boards never gave a
 * faith is not a cluster and not a target.
 */
function applySpread(state, activeSeat) {
    const cfg = EURulesData.EVENT.SECONDARY;
    const faiths = EURules.faiths(state);
    const adjacency = state.adjacency || {};
    const areaOf = area => (String(area || '').toUpperCase());
    // Adjacent by Land: the server's Area graph, which the boards' tables built.
    const near = area => (adjacency[area] || []).map(areaOf);
    const placed = [];
    const clusters = kind => Object.keys(faiths).filter(a => faiths[a] === kind);
    for (const kind of cfg.INFECTIOUS) {
        if (!clusters(kind).length) continue;
        let made = 0;
        while (placed.length < cfg.SPREAD_MAX && made < cfg.SPREAD_MAX_ONE_TYPE) {
            const same = new Set(placed.filter(p => p.faith === kind).map(p => p.area));
            const targets = [];
            for (const area of clusters(kind)) {
                for (const next of near(area)) {
                    if (!faiths[next]) continue;
                    // \"Orthodox or Muslim Areas may not be chosen.\"
                    if (faiths[next] === 'orthodox' || faiths[next] === 'muslim') continue;
                    if (faiths[next] === kind) continue;
                    if (same.has(next)) continue;
                    if (placed.some(p => p.area === next)) continue;
                    if (!targets.includes(next)) targets.push(next);
                }
            }
            if (!targets.length) break;
            // Auto-resolution: an Area with a Town first, then the most Tax Value.
            const score = area => {
                const towns = matsAtTable(state)
                    .flatMap(({ mat }) => (mat.towns || []).filter(t => areaOf(t.area) === area))
                    .reduce((n, t) => n + 1, 0);
                const tax = matsAtTable(state)
                    .flatMap(({ mat }) => (mat.towns || []).filter(t => areaOf(t.area) === area))
                    .reduce((n, t) => n + (t.size === 'large' ? 2 : 1), 0);
                return { towns, tax };
            };
            targets.sort((a, b) => (score(b).towns - score(a).towns) || (score(b).tax - score(a).tax)
                || a.localeCompare(b));
            const hit = targets[0];
            faiths[hit] = kind;
            EURules.setFaith(state, hit, kind);
            placed.push({ area: hit, faith: kind, seat: activeSeat });
            made += 1;
        }
    }
    if (!placed.length) {
        // No cluster: Diverse Faiths into 2 Catholic Areas, alphabetically.
        const catholic = Object.keys(faiths).filter(a => faiths[a] === 'catholic' && !/\bdiverse\b/.test(a))
            .sort((a, b) => a.localeCompare(b)).slice(0, cfg.SPREAD_NO_CLUSTER_TOKENS);
        for (const area of catholic) {
            faiths[area] = 'diverse';
            EURules.setFaith(state, area, 'diverse');
            placed.push({ area, faith: 'diverse', seat: activeSeat });
        }
    }
    return placed;
}

/**
 * §16.5 "Spread of the Revolution": the same walk as the Infectious Faiths, with
 * the printed Revolutionary token instead of a Religion. The Areas it may not
 * take are the ones the Religious rule names (§16.5 "Spread of Religious Ideas"
 * is what the page points at: "As above").
 * @returns {Array<{area:string}>}
 */
function applyRevolution(state, activeSeat) {
    const faiths = EURules.faiths(state);
    const adjacency = state.adjacency || {};
    const cfg = EURulesData.EVENT.SECONDARY;
    const near = area => (adjacency[area] || []).map(a => String(a).toUpperCase());
    const placed = [];
    // "Spread of the Revolution: As above" (p. 9) — one token into an Area
    // adjacent to a Revolutionary cluster, preferring Areas whose taking would
    // NOT cause Religious Dissent for the resolving Realm (the page's own note).
    const clusters = () => Object.keys(state.revolution || {}).filter(a => state.revolution[a]);
    for (const area of clusters()) {
        for (const next of near(area)) {
            if (placed.length >= cfg.SPREAD_MAX_ONE_TYPE) break;
            if (state.revolution[next]) continue;
            placed.push({ area: next, seat: activeSeat });
            break;
        }
    }
    if (!placed.length) {
        // No cluster yet: the first Area of the map, alphabetically, becomes the
        // seed — the printed rule is silent about WHICH one, so the Choice
        // Process of p. 3 (alphabetical) answers.
        const seed = Object.keys(faiths).sort()[0];
        if (seed) placed.push({ area: seed, seat: activeSeat });
    }
    state.revolution = state.revolution || {};
    for (const row of placed) state.revolution[row.area] = true;
    return placed;
}

/**
 * §16.5 "Activate Power Struggle": "the Upcoming becomes the Active Struggle".
 * The deck is the scenario's own (17.4: "Scenario setups have different
 * recommended Power Struggle Deck compositions"); its top card is the Upcoming,
 * and the symbol moves it to the Active slot and scores nothing by itself.
 */
/**
 * The Power Struggle cards the data holds (§17.4), by id.
 * @returns {Array<any>}
 */
function powerStruggleCards() {
    const data = /** @type {any} */ (typeof EU_DATA !== 'undefined' ? EU_DATA : null);
    return (data && data.powerstruggles && data.powerstruggles.cards) || [];
}

/**
 * The Power Struggle a step names: by id ("PS-3", "PSB-4"), by number ("3"), or
 * by the card's printed TITLE — the base deck and the Deluxe deck number their
 * cards independently, and the Scenario pages name them in words ("The Italian
 * Wars", "Seven Years' War"). A title is compared by its word set, so a curly
 * apostrophe or the trailing "I/II" of an Event does not decide the match.
 */
function powerStruggleById(id) {
    const want = String(id || '').trim().toUpperCase();
    if (!want) return null;
    const cards = powerStruggleCards();
    const key = s => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    // A TITLE is matched first: "The Italian Wars" ends in a numeral, and looking
    // at numbers first would hand it back as PS-4 "Silk Route Rivalry", which
    // carries the same number in the OTHER deck.
    const title = cards.find(c => key(c.title) === key(want));
    if (title) return title;
    // "PS-3" is one deck's id, "PSB-3" the other's; a bare number belongs to the
    // id space of the deck the caller named, and to the base deck otherwise.
    const idHit = cards.find(c => String(c.id).toUpperCase() === want);
    if (idHit) return idHit;
    const num = /^(PSB?)-?\s*(\d+)$/.exec(want);
    if (num) {
        const prefix = num[1];
        return cards.find(c => String(c.id).toUpperCase() === prefix + '-' + Number(num[2])) || null;
    }
    return null;
}

/**
 * §17.4 "Activating Power Struggles": the Upcoming card moves to the Active space,
 * its Battleground Areas are marked on the board, and the next card of the deck
 * becomes Upcoming. A deck that was never dealt is dealt first (the Scenario's own
 * order, else the sheet's order) — a card that prints the symbol must be able to
 * do what it says.
 * @returns {{active:any, upcoming:any, areas:string[], left:number, refused?:string}|null}
 */
function activatePowerStruggle(state, pick) {
    if (!state.powerStruggles) {
        state.powerStruggles = { draw: [], active: [], upcoming: null, discard: [], dealt: false };
    }
    const deck = state.powerStruggles;
    if (!deck.dealt) {
        // First use: the deck is the Scenario's own order when its page prints one
        // (S2-01 recommends: Italian Wars, Balkans, Thirty Years, Spanish
        // Succession, Seven Years, Napoleonic) — those are the BASE deck's cards,
        // named in words — else the sheet's order, face-up (§17.4).
        const named = (scenarioOf(state) || {}).powerStruggles || [];
        const picked = named.map(name => powerStruggleById(name)).filter(Boolean).map(c => c.id);
        const rest = powerStruggleCards().map(c => c.id).filter(id => !picked.includes(id));
        deck.draw = picked.length ? picked.concat(rest) : powerStruggleCards().map(c => c.id);
        deck.upcoming = deck.draw[0] || null;
        deck.dealt = true;
    }
    if (!Array.isArray(deck.draw)) return { refused: 'колода борьбы за власть не разложена' };
    // "The top-most card" is the Upcoming one when the deck was dealt; otherwise the
    // first of the draw pile is revealed as Upcoming and immediately activated.
    let card = null;
    if (pick) card = powerStruggleById(pick);
    if (!card && deck.upcoming) card = powerStruggleById(deck.upcoming);
    if (!card && deck.draw.length) card = powerStruggleById(deck.draw[0]);
    if (!card) return { refused: 'в колоде борьбы за власть не осталось карт' };
    deck.draw = deck.draw.filter(id => id !== card.id);
    deck.active = (deck.active || []).concat([card.id]);
    // The Areas the card prints are marked on the board; a card whose Areas are a
    // RULE ("all Areas adjacent to SAXONY") marks the Areas the rule names, and the
    // sentence it could not turn into Areas is kept on the card, not guessed at.
    const areas = [];
    for (const name of card.battleground || []) {
        // A Battleground may be a Land Area or a Sea Zone (PS-1 names three Sea
        // Zones); both are marked on the board the same way.
        const key = EUGeography.areaName(name) || EUGeography.seaName(name);
        if (key) areas.push(key);
    }
    state.battleground = (state.battleground || []).concat(areas.filter(a => !(state.battleground || []).includes(a)));
    deck.upcoming = deck.draw.length ? deck.draw[0] : null;
    return { active: card.id, title: card.title, areas, upcoming: deck.upcoming,
        left: deck.draw.length, raw: card.battlegroundRaw || '' };
}

/**
 * §16.5 "Activate Power Struggle": "the Upcoming becomes the Active Struggle".
 * The deck is the Scenario's own (17.4 notes that setups recommend different
 * compositions); this is the symbol's entry point, and it scores nothing itself.
 */
function applyPowerStruggle(state) {
    const one = activatePowerStruggle(state, null);
    if (!one || one.refused) return { refused: one ? one.refused : 'карта не найдена' };
    return { active: one.active, title: one.title, areas: one.areas,
        left: one.left, upcoming: one.upcoming };
}

/**
 * §17.4 "Scoring Battleground Areas": for each Battleground Area a Realm scores
 * 1 Prestige per Tax Value of the Provinces it Controls there (a Vassal's Province
 * counts as half), 1 for being the only PR with Towns/Vassals there (Main Map
 * Areas), and 1 for having an Alliance or Royal Marriage with a Realm there.
 * @returns {Array<{realm:string, area:string, prestige:number, why:string}>}
 */
function scoreBattleground(state, area, cfg) {
    const rows = [];
    const key = String(area || '').toUpperCase();
    if (!key) return rows;
    const seated = matsAtTable(state);
    for (const { mat } of seated) {
        let tax = 0;
        for (const province of EURules.landOf(state, mat)) {
            if (String(province.area || '').toUpperCase() !== key) continue;
            const row = EUGeography.province(province.name);
            const value = row ? (row.tax || (row.size === 'large' ? 2 : 1)) : 1;
            tax += value;
        }
        for (const vassal of (mat.vassals || [])) {
            if (String(vassal.area || '').toUpperCase() !== key) continue;
            tax += 1 / cfg.VASSAL_TAX_HALF;
        }
        let total = 0;
        if (tax > 0) {
            total += Math.ceil(tax) * cfg.PRESTIGE_PER_TAX;
            rows.push({ realm: mat.id, area: key, prestige: Math.ceil(tax) * cfg.PRESTIGE_PER_TAX,
                why: 'налог в области: ' + tax });
        }
        // "Only PR with Towns/Vassals there": the Main Map Areas only — a Distant
        // Area prints its own restriction and is not counted here.
        const areaRow = EUGeography.area(key, state);
        const others = seated.filter(x => x.mat.id !== mat.id
            && [...EURules.landOf(state, x.mat), ...(x.mat.vassals || [])]
                .some(p => String(p.area || '').toUpperCase() === key));
        if (areaRow && !areaRow.distant && total > 0 && !others.length) {
            total += cfg.SOLE_PRESENCE;
            rows.push({ realm: mat.id, area: key, prestige: cfg.SOLE_PRESENCE, why: 'единственная держава в области' });
        }
        // "At least 1 Alliance/Royal Marriage there": a partner of this Realm that
        // holds something in the Area.
        const partners = [...(mat.alliances || []), ...(mat.marriages || [])];
        const there = partners.some(id => {
            const other = matsAtTable(state).find(x => x.mat.id === id);
            if (other) {
                return [...EURules.landOf(state, other.mat), ...(other.mat.vassals || [])]
                    .some(p => String(p.area || '').toUpperCase() === key);
            }
            // A partner with no mat (§13) is read from the boards, the same way.
            return typeof EUNpr !== 'undefined' && EUNpr
                ? EUNpr.allProvinces(state, id).some(p => String(p.area || '').toUpperCase() === key)
                : false;
        });
        if (total > 0 && there) {
            total += cfg.DIPLOMACY_THERE;
            rows.push({ realm: mat.id, area: key, prestige: cfg.DIPLOMACY_THERE, why: 'союз или брак в области' });
        }
    }
    return rows;
}

/**
 * §17.4: score every Active Power Struggle and discard it — Phase 4 Step E. The
 * additional criteria BELOW the line are printed per card and are not arithmetic
 * this build invents: the Areas are scored, and the criteria stay printed on the
 * card for the table to read.
 */
function scorePowerStruggles(state) {
    const deck = state.powerStruggles;
    if (!deck || !(deck.active || []).length) return { rows: [], cards: [] };
    const cfg = EURulesData.POWER_STRUGGLE;
    const rows = [];
    const cards = [];
    for (const id of deck.active) {
        const card = powerStruggleById(id);
        if (!card) continue;
        const areas = (card.battleground || [])
            .map(n => EUGeography.areaName(n) || EUGeography.seaName(n)).filter(Boolean);
        const scored = [];
        for (const area of areas) scored.push(...scoreBattleground(state, area, cfg));
        for (const row of scored) {
            const mat = matOf(state, row.realm);
            if (!mat) continue;
            mat.prestige = Math.max(0, (mat.prestige || 0) + row.prestige);
        }
        rows.push(...scored);
        cards.push({ id: card.id, title: card.title, areas, criteria: card.criteria || [] });
    }
    deck.discard = (deck.discard || []).concat(deck.active);
    deck.active = [];
    // "remove all Battleground Area tokens" (§4.4 E) once no Active card names them.
    state.battleground = [];
    return { rows, cards };
}

/**
 * §13.3 / §16.5 "DNPR Expansion": every Realm the Scenario's own "Dynamic NPRs"
 * line prints beside a colour, by colour. The colour is printed on the Scenario
 * page, never on the map board, so it is read from the data and not guessed.
 * @returns {Record<string, string>} colour -> Realm id
 */
function dnprByColour(state) {
    const sc = tableScenario(state);
    const out = {};
    for (const row of (sc && sc.dynamicNprs) || []) {
        if (row && row.colour && row.realm) out[row.colour] = row.realm;
    }
    return Object.assign(out, state.dnpr || {});
}

/**
 * §16.5 "DNPR Expansion", auto-resolution: a DNPR of the symbol's colour annexes
 * an adjacent NPR Province — preferring Provinces of Areas where it already
 * Owns one, then Areas adjacent to it by land, then the eligible NPR with the
 * lowest NPR Strength, ties alphabetically. A Capital is not taken unless it is
 * the last Province of its NPR, and a Province another Realm holds is not taken
 * at all. The token goes UNDER a Town/Vassal token there and that token takes
 * Unrest; on bare NPR land it simply takes the Province.
 * @returns {{realm:string, colour:string, area:string|null, province:string, under:string|null}|null}
 */
function dnprExpand(state, colour) {
    const realmId = dnprByColour(state)[colour];
    if (!realmId) return null;
    const mine = new Set(EUNpr.provinces(state, realmId).map(p => String(p.area || '').toUpperCase()));
    const near = (state.adjacency || {});
    const seated = new Set(matsAtTable(state).map(x => x.mat.id));
    // Every Province another Realm owns is off the table: the maps' holders, the
    // mats' Towns and the DNPR's own land are read once, so no token is doubled.
    const towns = new Set();
    for (const { mat } of matsAtTable(state)) for (const t of mat.towns || []) towns.add(String(t.name).toLowerCase());
    const candidates = [];
    for (const realm of EUNpr.realms()) {
        if (seated.has(realm.id) || realm.id === realmId) continue;
        // "which is not currently an Active Ally" — an allied NPR is not a target.
        const mate = (state.mats || {})[realmId];
        if (mate && (mate.allies || []).includes(realm.id)) continue;
        const land = EUNpr.provinces(state, realm.id);
        if (!land.length) continue;
        const tax = Number(realm.tax1444 === null || realm.tax1444 === undefined ? 0 : realm.tax1444);
        for (const province of land) {
            const area = String(province.area || '').toUpperCase();
            if (towns.has(String(province.name).toLowerCase())) continue;
            if (!EUGeography.area(area)) continue;
            const adjacent = mine.has(area) || (near[area] || []).some(a => mine.has(String(a).toUpperCase()));
            if (!adjacent) continue;
            // A Player Realm's Core Province is never taken; a Realm already held by
            // the expanding DNPR (its own land) is not a target either.
            const priority = mine.has(area) ? 0 : 1;
            candidates.push({ realm: realm.id, area, province: province.name,
                tax, priority, last: land.length === 1, capital: !!province.capital });
        }
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => (a.priority - b.priority) || (a.tax - b.tax)
        || String(a.area).localeCompare(String(b.area)) || String(a.province).localeCompare(String(b.province)));
    const pick = candidates[0];
    state.dnprLand = state.dnprLand || {};
    state.dnprLand[pick.province] = realmId;
    // "If the Province selected has a Town/Vassal token, place the DNPR token
    // underneath it and add Unrest to the Town/Vassal token."
    let under = null;
    for (const { mat } of matsAtTable(state)) {
        const row = (mat.occupied || []).find(o => String(o.name).toLowerCase() === String(pick.province).toLowerCase());
        if (row) under = row.name;
    }
    return { realm: realmId, colour, area: pick.area, province: pick.province,
        under, capital: pick.capital, last: pick.last };
}

/**
 * §16.5 DNPR Expansion / the Revolution / the Power Struggle: the symbols of the
 * expansions this table does not carry. Said aloud, with the reason, once.
 */
const NOT_PRINTED = {};

/**
 * Resolve the printed symbols of one Event card, left to right, for the Active
 * Player (§16.5). One door for both the card taken at the table and the Events of
 * a Realm whose seat is empty, so an unpicked card never resolves differently.
 * @returns {{done: Array<any>, refused: Array<{symbol:string, why:string}>}}
 */
EURules.secondary = function secondary(state, card, activeSeat, cmd) {
    const effects = eventEffects(card);
    const done = [];
    const refused = [];
    for (const key of effects.keys) {
        if (NOT_PRINTED[key]) {
            refused.push({ symbol: key, why: NOT_PRINTED[key] });
            continue;
        }
        if (key === 'unrest') {
            const rows = applyUnrestSymbol(state, activeSeat);
            // The card is printed, the step is taken, and the table sees both: an
            // empty list is a fact about the board, not a missing symbol.
            done.push({ symbol: key, rows,
                said: rows.length ? '' : 'беспокойства на столе нет: кубики бросать не за что' });
            continue;
        }
        if (key === 'attrition') {
            const losses = applyAttrition(state, activeSeat);
            done.push({ symbol: key, losses,
                said: losses.length ? '' : 'в войне никого, кроме действующего лица: потерь нет' });
            continue;
        }
        if (key === 'cardinal') {
            const one = applyCardinalDies(state);
            done.push({ symbol: key, ...one });
            continue;
        }
        if (key === 'lostAtSea') {
            // §16b auto-resolution: each Opponent loses 1 Ship that is not next to a
            // Friendly Port of theirs (the first such one, in Sea Zone order).
            const removed = applyLostAtSea(state, activeSeat);
            done.push({ symbol: key, removed,
                said: removed.length ? '' : 'у соперников нет кораблей вне своих портов: потерь нет' });
            continue;
        }
        if (key === 'pirates') {
            const one = applyPirates(state, activeSeat, cmd);
            if (one.refused) refused.push({ symbol: key, why: one.refused });
            else done.push({ symbol: key, ...one });
            continue;
        }
        if (key === 'native') {
            const read = applyNative(state, activeSeat);
            if (read.note) refused.push({ symbol: key, why: read.note });
            else done.push({ symbol: key, said: read.said });
            continue;
        }
        if (key === 'dnpr') {
            // §16.5: one Realm of each colour the card prints Annexes one Province.
            // The colours are the card's own; the Realm behind each is the Scenario's
            // "Dynamic NPRs" line.
            const coloursMap = dnprByColour(state);
            const rows = [];
            const missing = [];
            for (const colour of effects.colours) {
                if (!coloursMap[colour]) { missing.push(colour); continue; }
                const one = dnprExpand(state, colour);
                if (one) rows.push(one);
                else missing.push(colour);
            }
            // "For each such symbol that matches the colour of a DNPR IN PLAY": a
            // colour the Scenario has no DNPR for changes nothing, which is the
            // printed rule and not a missing mechanic. It is said, not refused.
            const said = [];
            if (missing.length) said.push('DNPR этих цветов в партии нет: ' + missing.join(', '));
            if (rows.length) done.push({ symbol: key, rows, said: missing.length ? said : '' });
            else done.push({ symbol: key, rows: [],
                said: said.concat(['расширяться некуда: у DNPR нет соседней провинции NPR']).join('; ') });
            continue;
        }
        if (key === 'disloyal') {
            const rows = applyDisloyal(state, activeSeat);
            if (rows.length) done.push({ symbol: key, rows });
            else refused.push({ symbol: key, why: 'непослушных вассалов нет' });
            continue;
        }
        if (key === 'religious') {
            const rows = applySpread(state, activeSeat);
            if (rows.length) done.push({ symbol: key, rows });
            else refused.push({ symbol: key, why: 'кластеров заразной веры на карте нет' });
            continue;
        }
        if (key === 'revolution') {
            const rows = applyRevolution(state, activeSeat);
            if (rows.length) done.push({ symbol: key, rows });
            else refused.push({ symbol: key, why: 'на карте нет областей для жетона революции' });
            continue;
        }
        if (key === 'powerStruggle') {
            const one = applyPowerStruggle(state);
            if (one.refused) refused.push({ symbol: key, why: one.refused });
            else done.push({ symbol: key, ...one });
            continue;
        }
        refused.push({ symbol: key, why: 'символ не назван в §16.5' });
    }
    // Character Mortality is printed on the same edge and resolves with the rest;
    // it is not a "symbol key" but the shape beside the portrait.
    const mortality = applyMortality(state, card);
    if (mortality.died.length || mortality.wounded.length) {
        done.push({ symbol: 'mortality', died: mortality.died, wounded: mortality.wounded });
    }
    return { done, refused };
};

/**
 * Phase 5 C: discard down to the hand limit. The only way a card leaves a hand
 * in Cleanup; the printed hand size is ROUND.HAND_LIMIT.
 */
EURules.add('discardCard', {
    hint: 'сбросить карту из руки (до лимита руки в уборке)',
    fields: { instance: 'string' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (state.turn.phase !== 'cleanup') return { ok: false, reason: 'сброс до лимита — в фазе «Уборка»' };
        const card = cardInHand(state, ctx.seat, cmd.instance);
        if (!card) return { ok: false, reason: 'такой карты нет в руке' };
        const face = cardById(card.id);
        const deck = deckOf(face);
        if (deck && state.decks[deck]) state.decks[deck].discard.push(card.id);
        const hand = state.hands[ctx.seat];
        hand.splice(hand.indexOf(card), 1);
        return { ok: true, log: { kind: 'discard', data: { seat: ctx.seat, card: card.id, cleanup: true } } };
    },
});

/**
 * Play an Action Card as a Turn. The card is paid for (Monarch Power of its own
 * type + Ducats, never below 0), moved from the hand to the discard pile, and
 * the Turn goes to the next Realm. Cards whose effect changes the board are
 * V4+ work: until then the card is played, paid for and discarded, and the log
 * says so instead of pretending the effect happened.
 */
EURules.add('playCard', {
    hint: 'сыграть карту действия (стоит хода)',
    fields: { instance: 'string', realm: 'string?', mode: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        // The hand comes first: a card that is not yours says nothing about the clock.
        const card = cardInHand(state, ctx.seat, cmd.instance);
        if (!card) return { ok: false, reason: 'такой карты нет в руке' };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        if (!card.paid) return { ok: false, reason: 'за карту не заплачено: сбросьте её' };
        const face = cardById(card.id);
        const mat = gate.mat;
        // The Subjugate card is the one card whose whole effect is a rules Action
        // (rules/11 §11.4): playing it runs that Action, and a refusal leaves the
        // hand, the Influence and the clock exactly as they were.
        if (/^Subjugate$/i.test(String(face.title || ''))) {
            if (!cmd.realm) return { ok: false, reason: 'выберите, кого подчинять' };
            const run = EURules.subjugate.apply(state, { t: 'subjugate', realm: cmd.realm,
                mode: cmd.mode }, ctx);
            if (!run.ok) return run;
            const c2 = cardInHand(state, ctx.seat, cmd.instance);
            if (c2) {
                const h2 = state.hands[ctx.seat];
                h2.splice(h2.indexOf(c2), 1);
                state.decks.DIP.discard.push(c2.id);
            }
            return run;
        }
        const able = payAbility(mat, face);
        if (!able.ok) return { ok: false, reason: able.reason };
        const price = EUBudget.spendCard(mat, face);

        const hand = state.hands[ctx.seat];
        hand.splice(hand.indexOf(card), 1);
        const deck = deckOf(face);
        // A Display Card does not go to the discard pile: it stays on the table
        // with its printed Uses. Its Actions are V4+ work; the card is kept.
        if (/Display/.test(face.type)) {
            if (!Array.isArray(mat.display)) mat.display = [];
            mat.display.push({ id: face.id, uses: face.uses, used: 0 });
        } else if (deck && state.decks[deck]) {
            state.decks[deck].discard.push(card.id);
        }
        mat.hasTakenTurn = true;
        if (state.turn.final && mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return {
            ok: true,
            log: { kind: 'playCard', data: { seat: ctx.seat, card: card.id, title: face.title,
                price: { power: price.power, ducats: price.ducats },
                next: moved.data.seat === undefined ? null : moved.data.seat } },
        };
    },
});

/** A Turn spent on any Action: the clock moves on. Cards and war call this. */
EURules.add('endTurn', {
    hint: 'закончить ход действием',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        gate.mat.hasTakenTurn = true;
        // In the final wave a Turn is the last only once the Event is taken: a
        // Realm without one gets another Turn for the Event alone (rules §4.2).
        if (state.turn.final && gate.mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) {
            gate.mat.hasPassed = true;
        }
        const moved = advanceTurn(state, ctx.seat);
        return {
            ok: true,
            log: { kind: 'turn', data: { seat: ctx.seat, passed: !!state.turn.final,
                next: moved.data.seat === undefined ? null : moved.data.seat } },
        };
    },
});

// ---------------------------------------------------------------------------
//  V10 — Trade: rules/12-trade.md §12.1-12.5 and rules/05-basic-actions (Trade).
//  The cards are data (data/trade.json); this section owns the deck, the
//  Merchants and the two commands of the Trade Action. The sums are EUTrade,
//  the numbers are EURulesData.TRADE, and the panel draws EUView's sheet.
// ---------------------------------------------------------------------------

/**
 * The Trade Deck of the table: every face of the data, shuffled once — unless a
 * named Scenario sets some marks aside at setup ("Take out all cards marked
 * with a †…", rules/scenarios-i-s1-00). §12.6 "adds them later"; this build has
 * no deck-growing mechanic yet, so a set-aside card simply never joins the deck.
 */
function newTradeDeck(state) {
    const sc = scenarioOf(state);
    const marks = sc && sc.tradeDeck;
    const cards = EUTrade.deck();
    // Shuffle the full deck first and only then set a Scenario's marked cards
    // aside: the RNG draws a shuffle spends depend only on how many Trade Cards
    // exist, never on which Scenario is in play, so every later draw of the
    // Round (Events, the Action decks) lands on the same card with or without
    // one — the Scenario narrows what was dealt, it does not reseed the table.
    const order = EUState.shuffle(state, cards.map(c => c.id));
    const byId = new Map(cards.map(c => [c.id, c]));
    const ids = marks
        ? order.filter(id => { const c = byId.get(id); return !(c && ((marks.dagger && c.dagger) || (marks.star && c.star))); })
        : order;
    // §12.6 "Distant Trade": the cards set aside are kept, by their Distant
    // Continent, so the first Claim on that Continent can shuffle them back in.
    const setAside = order.filter(id => !ids.includes(id));
    return { draw: ids, discard: [], setAside };
}

/**
 * §12.6 "Distant Trade": "Whenever the first Claim or DNPR token is placed on an
 * Area of a Distant Continent, shuffle all unused Trade Cards marked with that
 * Continent's number into the Trade Deck, along with the discard pile." The
 * Continent's printed number is on the boards (TRADE.CONTINENTS) and on every
 * Trade Card's left edge (`card.continents`).
 * @returns {number} how many cards came back
 */
function openDistantTrade(state, area) {
    const row = EUGeography.area(area, state);
    if (!row || !row.distant) return 0;
    const number = EURulesData.TRADE.CONTINENTS[row.region];
    if (!number) return 0;
    const pile = state.tradeDeck = state.tradeDeck || { draw: [], discard: [] };
    pile.setAside = pile.setAside || [];
    const back = pile.setAside.filter(id => {
        const card = EUTrade.card(id);
        return !!card && Array.isArray(card.continents) && card.continents.includes(number);
    });
    if (!back.length) return 0;
    pile.setAside = pile.setAside.filter(id => !back.includes(id));
    pile.draw = EUState.shuffle(state, (pile.draw || []).concat(back));
    if (pile.discard && pile.discard.length) {
        pile.draw = EUState.shuffle(state, pile.draw.concat(pile.discard));
        pile.discard = [];
    }
    return back.length;
}

/**
 * Draw one Trade Card id, reshuffling the discard pile when the deck is empty —
 * §05 step 1 says exactly that ("reshuffle the discard pile if the Trade Deck is
 * empty"). The top RESHUFFLE_KEEP discards stay behind, as with the Action decks.
 * @returns {string|null}
 */
function drawTrade(state) {
    const pile = state.tradeDeck || (state.tradeDeck = { draw: [], discard: [] });
    if (!pile.draw.length) {
        if (!pile.discard.length) return null;
        const keep = Math.min(pile.discard.length, EURulesData.CARDS.RESHUFFLE_KEEP);
        const top = pile.discard.slice(-keep);
        pile.draw = EUState.shuffle(state, pile.discard.slice(0, pile.discard.length - keep));
        pile.discard = top;
        if (!pile.draw.length) return null;
    }
    return pile.draw.pop() || null;
}

/**
 * Where each Merchant stands: one table for the whole party, filled once at setup
 * from the printed setup cards (§12.4) and afterwards only moved by the Trade
 * Action. `create` is false on a read path (a screen must not write the state);
 * the party fills the table when it starts.
 */
function merchantTable(state, create) {
    const t = state.trade;
    if (!t || !t.merchants) {
        if (!create) return {};
        if (!state.trade) state.trade = { seat: null, cards: [], merchants: {}, pirates: {} };
        state.trade.merchants = state.trade.merchants || {};
    }
    const table = state.trade.merchants;
    for (const [key, mat] of Object.entries(state.mats || {})) {
        if (!mat || table[key]) continue;
        table[key] = (mat.merchants || []).map((node, i) => ({ id: 'm' + key + '-' + (i + 1), node: String(node) }));
    }
    return table;
}

/** The same table for a rule: it may take the table into being. */
EURules.merchantTable = function (state) {
    return merchantTable(state, true);
};

/**
 * The id of a printed node name, or "" when the deck does not print it.
 *
 * A name arrives in two spellings: the deck's own ("Sevilla", "English Channel",
 * "China & Japan") and the short token of a setup card ("Champ.", "Eng. Ch.",
 * "E. Indies"). They are reconciled HERE and nowhere else — the Merchants keep the
 * printed name they were dealt, the deck keeps its own, and both are read by id.
 * The abbreviation is matched on its first word and only when exactly one node
 * answers it, so "N. America" and "N. Amer." find one node and nothing guesses.
 * @returns {string}
 */
function tradeNodeId(state, name) {
    return EUTrade.nodeId(state, name);
}

/** The 3 revealed cards of the Trade Action of a seat, if it is holding one. */
function tradePending(state, seat) {
    const t = state.trade;
    return t && t.seat === seat && Array.isArray(t.cards) && t.cards.length ? t : null;
}

/** Take the table into being before the first Trade Action of the party. */
function tradeTable(state) {
    if (!state.trade) state.trade = { seat: null, cards: [], merchants: {}, pirates: {} };
    return state.trade;
}

/**
 * The Trade Action in the printed sequence (§05 "Trade (1 Diplomatic Power)").
 * Step 1 is its own command — `trade` reveals DRAW cards; steps 3-6 are `tradePay`;
 * step 7 (discard the cards) is done by `tradePay` or by declining.
 */
EURules.add('trade', {
    hint: 'торговля: 1 дипломатия — открыть 3 торговые карты (стоит хода)',
    fields: {},
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        if (tradePending(state, ctx.seat)) return { ok: false, reason: 'сначала закончите начатую торговлю' };
        const mat = gate.mat;
        const cost = EURulesData.TRADE.ACTION_POWER;
        if ((mat.monarch.dip || 0) < cost) return { ok: false, reason: `нужна ${cost} дипломатическая власть` };
        // §12.4: a Trade Action needs an available Merchant — one still upright.
        if (!(EURules.merchantTable(state)[ctx.seat] || []).length) {
            return { ok: false, reason: 'нет свободного купца' };
        }
        const cards = [];
        for (let i = 0; i < EURulesData.TRADE.DRAW; i++) {
            const id = drawTrade(state);
            if (id) cards.push(id);
        }
        if (!cards.length) return { ok: false, reason: 'в торговой колоде не осталось карт' };
        mat.monarch.dip -= cost;
        state.tradeSeq = (state.tradeSeq || 0) + 1;
        const tableNow = tradeTable(state);
        tableNow.seat = ctx.seat;
        tableNow.seq = state.tradeSeq;
        tableNow.cards = cards.slice();
        // The reveal is not a spent Turn yet: the Action ends when its income is
        // settled (or declined), so a seat may look at the cards first.
        return { ok: true, log: { kind: 'tradeDraw', data: { seat: ctx.seat, cards, dip: cost } } };
    },
});

/**
 * Settle the Trade Action: take the income of a node, or decline it (§05 step 2).
 * Everything the command computes comes back in the log, so the journal can
 * explain the row it paid. §12.2's connection to the Capital Area is checked
 * before the node is paid: EUTrade.reachable walks the printed Area and Sea Zone
 * graph and refuses a node with no chain of the Realm's own Areas and Zones.
 *   {}                 — decline: discard the 3 cards, collect DECLINE_DUCATS
 *   {card, node}       — trade in that node of that card
 *   {card, node, ship} — the same, and 1 Light Ship moves into a Sea Zone of the
 *                        node (§9b "Naval Movement during other Actions"):
 *                        `{ from, to, displace? }`. The Ship may take a Trade
 *                        Protection slot of the destination Zone, displacing an
 *                        Opponent's Ship when no slot is free.
 */
EURules.add('tradePay', {
    hint: 'завершить торговлю: доход узла, отказ за 2 дуката или ход лёгкого корабля',
    fields: { card: 'string?', node: 'string?', ship: 'object?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        const pending = tradePending(state, ctx.seat);
        if (!pending) return { ok: false, reason: 'торговля не начата' };
        const mat = gate.mat;

        // §05 step 2: no card is used, the three are discarded, 2 Ducats are paid
        // out, and the remaining steps are skipped.
        if (!cmd.card) {
            state.tradeDeck.discard.push(...pending.cards);
            mat.ducats = round1(mat.ducats + EURulesData.TRADE.DECLINE_DUCATS);
            const end = tradeEnd(state, ctx.seat, mat);
            return { ok: true, log: { kind: 'tradeDecline', data: {
                seat: ctx.seat, ducats: EURulesData.TRADE.DECLINE_DUCATS, next: end } } };
        }

        const card = EUTrade.card(cmd.card);
        if (!card || !pending.cards.includes(card.id)) return { ok: false, reason: 'этой карты нет среди открытых' };
        const node = EUTrade.node(card, cmd.node || '');
        if (!node) return { ok: false, reason: 'на этой карте нет такого узла' };
        const primary = !node.secondary;
        const nodeId = node.id;

        // §12.4: one Merchant per Realm per node, and a Merchant that was activated
        // this Round cannot be activated again — so the Action needs a free one.
        const mark = state.turn.age + '.' + state.turn.round;
        const table = EURules.merchantTable(state);
        const mine = table[ctx.seat] || [];
        const at = mine.find(m => m.node && tradeNodeId(state, m.node) === nodeId) || null;
        if (at && at.usedRound === mark) {
            return { ok: false, reason: 'купец в этом узле уже активирован в этом раунде' };
        }
        const free = at || mine.find(m => m.usedRound !== mark) || null;
        if (!free) return { ok: false, reason: 'нет свободного купца' };

        // §05 step 5: the Merchant stands in the node. The chosen Merchant moves
        // there first, so the Action counts its own presence (§12.5 needs one).
        const from = free.node;
        free.node = node.name;
        free.usedRound = mark;

        // §12.5: Trade Power of every Realm with an available Merchant in the node,
        // the row each one ends on, and the Ducats of that row. All of it is EUTrade.
        const seats = state.seats.filter(s => s.realm).map(s => s.seat).filter(s => state.mats[s]);
        const pirates = (state.trade && state.trade.pirates && state.trade.pirates[nodeId]) || 0;
        const sheet = EURules.tradeSheet(state, card, nodeId, {
            seats, active: ctx.seat, expanded: !!node.expanded, pirates, primary,
        });
        if (sheet.refused) {
            // The merchant goes back where it came from: a refused Action changes nothing.
            free.node = from;
            free.usedRound = '';
            return { ok: false, reason: sheet.refused };
        }
        // §12.2 "Eligible Trade Nodes": a node is selected only across a continuous
        // chain of the Realm's Areas and Sea Zones from its Capital Area.
        const reach = EUTrade.reachable(state, mat, nodeId);
        if (!reach.ok) {
            free.node = from;
            free.usedRound = '';
            return { ok: false, reason: reach.reason };
        }
        for (const entry of sheet.paid) {
            const payer = state.mats[entry.seat];
            if (payer) payer.ducats = round1(payer.ducats + entry.ducats);
        }
        // §12.1 "Gold and Inflation": trade income above 1/2 of Base Tax costs 1
        // Administrative Power, or 1 Interest token when the power is short.
        let gold = null;
        const mineRow = sheet.paid.find(e => e.seat === ctx.seat) || null;
        if (card.gold && mineRow) {
            const tax = EUBudget.taxIncome(mat).ducats;
            if (mineRow.ducats > tax / EURulesData.TRADE.GOLD_DIVISOR) {
                const ap = EURulesData.TRADE.GOLD_AP;
                if ((mat.monarch.adm || 0) >= ap) mat.monarch.adm -= ap;
                else mat.interest.push({ reason: 'gold' });
                gold = { ducats: mineRow.ducats, tax, ap };
            }
        }
        // §12.1 "Slaves": the card in Age III or IV costs 1 Prestige.
        let slaves = null;
        if (card.slaves && state.turn.age >= EURulesData.TRADE.SLAVES_AGE) {
            mat.prestige = (mat.prestige || 0) - EURulesData.TRADE.SLAVES_PRESTIGE;
            slaves = { prestige: EURulesData.TRADE.SLAVES_PRESTIGE };
        }

        // §9b "Naval Movement during other Actions": during a Trade Action one
        // Light Ship may move to a non-Hostile Sea Zone next to this node, and it
        // may take (or displace a rival from) a Trade Protection slot there. The
        // move is planned before the cards are burnt, so a refusal changes nothing.
        let shipMoved = null;
        if (cmd.ship && typeof cmd.ship === 'object') {
            const plan = planTradeShip(state, ctx.seat, mat, nodeId, card, cmd.ship);
            if (plan.error) {
                free.node = from;
                free.usedRound = '';
                return { ok: false, reason: plan.error };
            }
            shipMoved = plan;
        }

        state.tradeDeck.discard.push(...pending.cards);
        const end = tradeEnd(state, ctx.seat, mat);
        if (shipMoved) moveTradeShip(state, mat, ctx.seat, shipMoved);
        return { ok: true, log: { kind: 'tradePay', data: {
            seat: ctx.seat, card: card.id, good: card.good, node: node.name,
            primary, rows: sheet.table, paid: sheet.paid, gold, slaves,
            ship: shipMoved ? shipMoved.log : null, next: end } } };
    },
});

/**
 * Plan the Light Ship of a Trade Action (§9b). The Ship moves one space, to a
 * Sea Zone the trade node of the card lists (`EUTrade.SHIP_ZONES`), from a space
 * of the same Realm — a Port or a Sea Zone. The destination must not be Hostile,
 * and the slot it takes must be free or held by an Opponent ("the Ship that was
 * moved may be used to displace an Opponent's Ship from a Trade Protection Slot
 * in its destination Sea Zone if no free slots").
 * @returns {{error?:string, from?:string, to?:string, wantSlot?:boolean, displace?:number|null, log?:any}}
 */
function planTradeShip(state, seat, mat, nodeId, card, ship) {
    const node = EUTrade.node(card, nodeId);
    const zones = (EUTrade.SHIP_ZONES[nodeId] || []).map(z => EUGeography.seaName(z)).filter(Boolean);
    if (!zones.length) return { error: 'у этого узла нет морских зон' };
    const to = spaceKeyOf(state, ship.to);
    if (!to) return { error: 'такой морской зоны нет' };
    if (portOfKey(state, to)) return { error: 'лёгкий корабль идёт в море, а не в порт' };
    if (!zones.includes(EUGeography.seaName(to))) {
        return { error: 'эта зона не торгует этим узлом: выберите зону узла ' + node.name };
    }
    const from = spaceKeyOf(state, ship.from);
    if (!from) return { error: 'такого места отплытия нет' };
    if (from === to) return { error: 'корабль уже там' };
    if (!spaceNeighbours(state, from).includes(to)) return { error: 'корабль идёт на одно пространство' };
    if (shipCount(mat, from, 'lightShip') < 1) return { error: 'в этом месте нет лёгкого корабля' };
    if (hostileZone(state, seat, to)) return { error: 'зона враждебна: корабль не входит в неё торговым ходом' };
    const zone = EUGeography.sea(to);
    const free = Math.max(0, (zone && zone.slots ? zone.slots : 0) - slotsTaken(state, to))
        + slotsOf(state, to, seat);
    const wantSlot = ship.slots !== false;
    let displace = null;
    if (wantSlot && free < 1) {
        // "displace an Opponent's Ship": the Realm whose Ships are at War with
        // mine goes first, then the largest holder, by seat for a stable order.
        const row = (state.protection || {})[to] || {};
        const rivals = Object.entries(row).map(([k, v]) => [Number(k), v | 0])
            .filter(([who, n]) => who !== seat && n > 0)
            .sort((a, b) => (Number(warBetween(state, mat.id, (state.mats[a[0]] || {}).id)) - Number(warBetween(state, mat.id, (state.mats[b[0]] || {}).id)))
                || (b[1] - a[1]) || (a[0] - b[0]));
        if (!rivals.length) {
            return { error: 'свободных торговых слотов нет, а вытеснять некого' };
        }
        displace = rivals[0][0];
    }
    return { from, to, wantSlot, displace,
        log: { from, to, zone: to, slot: wantSlot, displaced: displace } };
}

/** Carry out the planned Trade Ship move: the Ship sails, and the slot changes hands. */
function moveTradeShip(state, mat, seat, plan) {
    moveShips(mat, plan.from, plan.to, 'lightShip', 1);
    if (!isPortKey(plan.from)) syncSlots(state, plan.from, seat);
    if (!plan.wantSlot) return;
    if (plan.displace !== null) {
        // The displaced Ship is not sunk: it leaves the slot and stays in the Zone.
        setSlots(state, plan.to, plan.displace, Math.max(0, slotsOf(state, plan.to, plan.displace) - 1));
    }
    setSlots(state, plan.to, seat, slotsOf(state, plan.to, seat) + 1);
}

/** Close the Trade Action and hand the Turn on: one place, both endings use it. */
function tradeEnd(state, seat, mat) {
    const t = tradeTable(state);
    t.seat = null;
    t.cards = [];
    mat.hasTakenTurn = true;
    if (state.turn.final && mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) mat.hasPassed = true;
    const moved = advanceTurn(state, seat);
    return moved.data.seat === undefined ? null : moved.data.seat;
}

/**
 * The Trade table of one node as the panel and the command read it: the same
 * EUTrade.sheet, with the pieces of every Realm taken from the state here and
 * not in a screen.
 * @returns {any}
 */
EURules.tradeSheet = function tradeSheet(state, card, nodeId, opts) {
    const node = EUTrade.node(card, nodeId);
    if (!node) return { nodeId, table: [], paid: [], total: 0 };
    const table = merchantTable(state, false);
    const piecesOf = seat => {
        const mat = state.mats[seat] || {};
        return {
            hasMerchant: id => (table[seat] || []).some(m => m.node && tradeNodeId(state, m.node) === id),
            ownsProvince: name => (mat.towns || []).some(t =>
                EUGeography.provinceName(t.name, state) === EUGeography.provinceName(name, state)
                && EUGeography.provinceName(name, state) !== null),
            // §12.3: each Light Ship on a Trade Protection slot of a Sea Zone next to
            // the node is 1 Trade Power (state.protection, set by the Naval Activation).
            shipsFor: nodeId => (EUTrade.SHIP_ZONES[nodeId] || [])
                .reduce((n, zone) => n + slotsOf(state, zone, seat), 0),
        };
    };
    return EUTrade.sheet(card, nodeId, {
        seats: (opts && opts.seats) || Object.keys(state.mats).map(Number),
        active: (opts && opts.active) ?? -1,
        expanded: !!(opts && opts.expanded),
        pirates: (opts && opts.pirates) || 0,
        primary: !(opts && opts.primary === false),
        piecesOf,
    });
};

// ---------------------------------------------------------------------------
//  V11 — Characters: Appointing an Advisor or a Leader, and what a General
//  gives a Battle. rules/07-governing.md §7.2-7.3, rules/05-basic-actions.md
//  §5.2 (a Minor Action: it does not spend the Turn's Action), rules/09a
//  (a Leader adds its Battle Dice; a Leader without a printed price can only
//  rule or advise). The faces and their prices are data (cards.json), the
//  numbers of the rule are EURulesData.CHARACTERS.
// ---------------------------------------------------------------------------

/** The face of an Action Card by instance id in a hand, or null. */
function characterFace(state, seat, instance) {
    const card = cardInHand(state, seat, instance);
    return card ? cardById(card.id) : null;
}

/**
 * Does this Realm still have a Character to appoint of that kind? One Advisor
 * per type (§7.2), one Leader in command (§09a).
 * @returns {{ok:boolean, reason?:string}}
 */
function canAppoint(mat, face, opts) {
    const ch = (face && face.character) || {};
    if (ch.kind === 'advisor') {
        const same = (mat.advisors || []).filter(a => a.type === ch.type).length;
        if (same >= EURulesData.CHARACTERS.ADVISORS_PER_TYPE) {
            return { ok: false, reason: 'советник этого типа уже служит' };
        }
        return { ok: true };
    }
    if (ch.kind === 'leader') {
        if (ch.appoint === null) return { ok: false, reason: 'этот лидер не может командовать: у него нет цены генерала' };
        if (opts && opts.ruler) return { ok: true };      // a Ruler commands for free (§09a)
        if (mat.general) return { ok: false, reason: 'уже есть полководец: сначала снимите его' };
        return { ok: true };
    }
    return { ok: false, reason: 'у карты нет персонажа' };
}

/**
 * Appoint an Advisor or a Leader from the hand — a Minor Action (§5.2):
 *  - Advisor: pay the printed Ducats, tuck the card under its Advisor slot;
 *  - General: pay the printed Military Power, tuck the card under an Army;
 *  - Ruler: free, only when the Realm has no Ruler (§7.2 Interregnum).
 * The card leaves the hand for the mat, so it is no longer a card to play.
 *   {instance, as: 'advisor'|'general'|'ruler'}
 */
EURules.add('appoint', {
    hint: 'назначить советника или полководца с карты из руки (малое действие, ход не тратит)',
    fields: { instance: 'string', as: 'string?', where: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (state.turn.phase !== 'action') return { ok: false, reason: 'назначают в фазе действий' };
        const mat = gate.mat;
        if (mat.hasPassed) return { ok: false, reason: 'после паса малое действие — только реакцией' };
        const face = characterFace(state, ctx.seat, cmd.instance);
        if (!face) return { ok: false, reason: 'такой карты нет в руке' };
        /** @type {any} */
        const ch = face.character || {};
        const as = cmd.as || (ch.kind === 'advisor' ? 'advisor' : 'general');
        if (as === 'advisor' && ch.kind !== 'advisor') return { ok: false, reason: 'на этой карте не советник' };
        if (as !== 'advisor' && ch.kind !== 'leader') return { ok: false, reason: 'на этой карте не лидер' };
        if (as === 'ruler' && !mat.interregnum) return { ok: false, reason: 'у державы уже есть правитель' };

        const able = canAppoint(mat, face, { ruler: as === 'ruler' });
        if (!able.ok) return { ok: false, reason: able.reason };

        // The price is the character's, not the Action's: Ducats for an Advisor,
        // Military Power for a General, nothing for a Ruler.
        if (as === 'advisor') {
            const price = ch.upkeep || 0;
            if (mat.ducats < price) return { ok: false, reason: `нужно ${price} дуката` };
            mat.ducats = round1(mat.ducats - price);
            mat.advisors.push({ name: ch.name, type: ch.type, skill: ch.skill,
                upkeep: ch.upkeep || 0, mortality: ch.mortality || '', id: face.id });
        } else {
            const price = as === 'ruler' ? 0 : (ch.appoint || 0);
            if ((mat.monarch.mil || 0) < price) return { ok: false, reason: `нужно ${price} военной власти` };
            mat.monarch.mil -= price;
            const leader = { name: ch.name, skills: ch.skills, dice: ch.dice || '',
                appoint: ch.appoint, mortality: ch.mortality || '', illHealth: 0, id: face.id,
                where: cmd.where || null, ruler: as === 'ruler' };
            if (as === 'ruler') {
                mat.ruler = { name: ch.name, skill: { ...ch.skills }, years: null, fromCard: face.id };
                mat.interregnum = false;
            } else {
                mat.general = leader;
            }
        }
        // The card leaves the hand and does not go to the discard pile: it is on
        // the mat now, and comes back only when the character dies or is fired.
        const hand = state.hands[ctx.seat];
        const card = hand.find(c => c.instance === cmd.instance);
        hand.splice(hand.indexOf(card), 1);
        return { ok: true, log: { kind: 'appoint', data: {
            seat: ctx.seat, card: face.id, as, name: ch.name,
            ducats: as === 'advisor' ? (ch.upkeep || 0) : 0,
            power: as === 'advisor' || as === 'ruler' ? 0 : (ch.appoint || 0),
        } } };
    },
});

/**
 * Fire an Advisor or relieve a General — the other half of the same Minor Action
 * (§5.2: "hire Advisors and Leaders … and/or fire active ones"). The card goes to
 * the discard pile of its deck. A General is relieved without a price; a Leader
 * that has nowhere to go is discarded, which is what this does.
 *   {who: 'advisor'|'general', type?: 'adm'|'dip'|'mil'}
 */
EURules.leaderDice = (mat, sea) => leaderDice(mat, sea || false);

EURules.add('fireCharacter', {
    hint: 'уволить советника или снять полководца (малое действие)',
    fields: { who: 'string', type: 'string?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (state.turn.phase !== 'action') return { ok: false, reason: 'увольняют в фазе действий' };
        const mat = gate.mat;
        let gone = null;
        if (cmd.who === 'advisor') {
            const at = (mat.advisors || []).findIndex(a => !cmd.type || a.type === cmd.type);
            if (at < 0) return { ok: false, reason: 'такого советника нет' };
            [gone] = mat.advisors.splice(at, 1);
        } else if (cmd.who === 'general') {
            if (!mat.general) return { ok: false, reason: 'полководца нет' };
            gone = mat.general;
            mat.general = null;
        } else {
            return { ok: false, reason: 'уволить можно советника или полководца' };
        }
        // A fired character's card returns to the discard pile of its own deck.
        const face = gone && gone.id ? cardById(gone.id) : null;
        const deck = face ? deckOf(face) : null;
        if (deck && state.decks[deck]) state.decks[deck].discard.push(gone.id);
        return { ok: true, log: { kind: 'fire', data: { seat: ctx.seat, who: cmd.who, name: gone.name || '' } } };
    },
});

// ---------------------------------------------------------------------------
//  V12 — Sieges and Occupation: rules/09c-battles-sieges.md §9.8. A Province is
//  Occupied by placing the Occupier's Town on top of the owner's, so the fact
//  lives on the owner's Town (`occupiedBy`) and the map is the only record.
//  EUSiege is the one reader of the numbers; this section only moves tokens.
// ---------------------------------------------------------------------------

/** The Town of a Realm on the table by printed name, or null. */
function townOf(mat, name) {
    const key = String(name || '').toLowerCase();
    return (mat.towns || []).find(t => String(t.name).toLowerCase() === key) || null;
}

/** The Realm (mat) that Lawfully Owns a Province, or null. */
function ownerOfProvince(state, name) {
    for (const mat of Object.values(/** @type {Record<string, any>} */ (state.mats || {}))) {
        if (mat && townOf(mat, name)) return mat;
    }
    return null;
}

/**
 * Siege — §9.8, one Land Activation of the Siege option:
 *  1. an Area with Enemy Provinces but no Enemy Units, and my Land Units in it;
 *  2. Siege Strength of the Units taking part, 1 Military Power for each Unit
 *     beyond the first;
 *  3. the Enemy Provinces there must total no more Tax Value than the Strength;
 *  5. each of them gets my Town with the Unrest side up on top of the owner's.
 * The Siege is a Turn's Action, like any other Land Activation.
 *   {where, provinces?: [names]}
 */
EURules.add('siege', {
    hint: 'осада: занять вражеские провинции области силой осады (стоит хода)',
    fields: { where: 'string', provinces: 'array?' },
    apply(state, cmd, ctx) {
        const gate = myMat(state, ctx.seat);
        if (!gate.mat) return { ok: false, reason: gate.error };
        if (!isActive(state, ctx.seat)) return { ok: false, reason: 'сейчас не ваш ход' };
        const mat = gate.mat;
        const where = cmd.where;
        const army = armyAt(mat, where);
        if (!army) return { ok: false, reason: 'в этой области нет вашей армии' };

        // §9.8 step 1: no Enemy Units in the Area — a Siege is not a Battle. An
        // Army whose Area is the besieged one belongs to whoever stands there.
        for (const [key, other] of Object.entries(/** @type {Record<string, any>} */ (state.mats || {}))) {
            if (!other || Number(key) === ctx.seat) continue;
            const theirs = armyAt(other, where);
            if (!theirs || !theirs.units.length) continue;
            const atWar = warBetween(state, mat.id, other.id)
                || !!(state.battles || []).some(b => b.open && b.where === where
                    && (b.attacker === Number(key) || b.defender === Number(key)));
            if (atWar) return { ok: false, reason: 'в области стоят вражеские войска: сначала бой' };
        }
        // Enemy Provinces of the Area: Owned by a Realm I am at War with — a seat's
        // as much as an NPR's (§9.8 "Owned by an Enemy"), and not already mine.
        const rows = EUSiege.provinces(state)
            .filter(p => p.area === where && p.owner !== mat.id && p.occupiedBy !== ctx.seat)
            .filter(p => p.owner === 'npr'
                ? warBetween(state, mat.id, p.npr)          // an NPR's land: War on it
                : warBetween(state, mat.id, p.owner));
        const named = Array.isArray(cmd.provinces) && cmd.provinces.length
            ? rows.filter(p => cmd.provinces.some(n => String(n).toLowerCase() === String(p.name).toLowerCase()))
            : rows;
        if (!named.length) return { ok: false, reason: 'в области нет вражеских провинций для осады' };
        // §9.8 step 3: "If you wish to Siege an Island Province (blue Port), you
        // need to have 1+ Ships in a Sea Zone that the Port is facing." An island
        // Province of the Area with no Ship of mine in a Zone its Port faces
        // cannot be sieged at all — the Army stands on the mainland side.
        const islandPort = row => {
            const port = EUGeography.port(/** @type {string} */ (row.name), state);
            return port && port.island ? port : null;
        };
        const facingShip = port => (port.seas || []).some(zone => shipCount(mat, zone, null) > 0);
        const noFleet = named.filter(row => { const port = islandPort(row); return port && !facingShip(port); });
        if (noFleet.length) {
            return { ok: false, reason: `островная провинция ${noFleet[0].name} требует 1+ корабль в её море` };
        }

        // Steps 2-3: the price of the Units and the printed Strength limit.
        const land = (army.units || []).filter(u => EURulesData.ARMY.LAND.includes(u.type));
        const units = land.reduce((n, u) => n + (u.count || 0), 0);
        if (!units) return { ok: false, reason: 'в области нет сухопутных отрядов' };
        const power = EUSiege.powerFor(units);
        const strength = EUSiege.strength(army);
        const tax = named.reduce((n, p) => n + EUSiege.taxValue(p), 0);
        if (strength < tax) {
            return { ok: false, reason: `сила осады ${strength} меньше цены провинций ${tax}` };
        }
        if ((mat.monarch.mil || 0) < power) return { ok: false, reason: `нужно ${power} военной власти` };

        mat.monarch.mil -= power;
        const taken = [];
        for (const row of named) {
            // An NPR Province is not on a mat: taking it is a token of mine laid on
            // it, and from then on my mat is where a Peace and the panel read it.
            if (row.owner === 'npr') {
                const entry = { name: row.name, owner: 'npr', npr: row.npr, size: row.size };
                if (!Array.isArray(mat.occupied)) mat.occupied = [];
                if (mat.occupied.some(o => String(o.name).toLowerCase() === String(row.name).toLowerCase())) continue;
                mat.occupied.push(entry);
                taken.push({ name: row.name, owner: 'npr', npr: row.npr, size: row.size });
                continue;
            }
            const owner = ownerOfProvince(state, row.name);
            const town = owner && townOf(owner, row.name);
            if (!town) continue;
            // §9.8 step 5: my Town, Unrest side up, on top of the owner's token.
            town.occupiedBy = { seat: ctx.seat, realm: mat.id, size: town.size };
            town.unrest = true;
            taken.push({ name: town.name, owner: owner.id, size: town.size });
            if (!Array.isArray(mat.occupied)) mat.occupied = [];
            mat.occupied.push({ name: town.name, owner: owner.id, size: town.size });
        }
        // §9.8 step 6: "Ships in the Port of a Sieged Province must immediately be
        // moved into an adjacent Sea Zone – if this is a Hostile Sea Zone, a Naval
        // Battle will immediately take place." The Ships of the owner (a seat or an
        // NPR) leave harbour for the first Zone the Port faces and that is not
        // Hostile to them; otherwise the Ship is disbanded (09b, "Ships in Ports").
        const harbour = [];
        for (const row of taken) {
            const port = EUGeography.port(/** @type {string} */ (row.name), state);
            if (!port) continue;
            const key = portKeyOf(port);
            // A Seat's Ships stand on its mat; an NPR has none of its own.
            const ownerSeat = row.owner === 'npr' ? null
                : Object.entries(state.mats || {}).find(([, m]) => m && m.id === row.owner);
            if (!ownerSeat) continue;
            const ownerMat = /** @type {any} */ (ownerSeat[1]);
            const ownerIndex = Number(ownerSeat[0]);
            if (!shipCount(ownerMat, key, null)) continue;
            const zones = (port.seas || []).slice();
            const out = zones.find(z => !hostileZone(state, ownerIndex, z)) || null;
            const left = [];
            for (const u of (armyAt(ownerMat, key) || { units: [] }).units.filter(x => EURulesData.ARMY.SEA.includes(x.type)).map(x => ({ ...x }))) {
                if (out) { moveShips(ownerMat, key, out, u.type, u.count); left.push(u.type); }
                else takeUnits(ownerMat, key, u.type, u.count, false);
            }
            harbour.push({ province: row.name, seat: ownerIndex, realm: ownerMat.id,
                to: out, disbanded: out ? 0 : left.length });
        }
        mat.hasTakenTurn = true;
        if (state.turn.final && mat.eventsTaken >= EURulesData.TURN.EVENT_PER_ROUND) mat.hasPassed = true;
        const moved = advanceTurn(state, ctx.seat);
        return { ok: true, log: { kind: 'siege', data: {
            seat: ctx.seat, where, power, strength, provinces: taken,
            npr: taken.filter(t => t.owner === 'npr').length, harbour,
            next: moved.data.seat === undefined ? null : moved.data.seat } } };
    },
});

// Read helpers for the table, the panels and the tests: the standings of the
// Final Scoring (§4.7), the reason the game ends after a Round, and the end itself.
// Declared on the singleton above (see the shape at the top of this file) and
// assigned here, where the helpers themselves live.
EURules.standings = finalRows;
EURules.endReason = finalReason;
EURules.finish = finishGame;

/**
 * The Sea spaces a Realm's Ships can reach this turn (§9b, the same route `naval`
 * uses): from each space that holds its Ships, every space within NAVAL.RANGE.
 * The table prints this list; the rule itself stays here.
 */
EURules.navalTargets = function navalTargets(state, seat) {
    const mat = state.mats && state.mats[seat];
    if (!mat) return [];
    const from = (mat.armies || []).filter(a => shipCount(mat, a.where, null) > 0).map(a => a.where);
    const out = [];
    for (const start of from) {
        const seen = new Set([start]);
        let frontier = [start];
        for (let step = 0; step < EURulesData.NAVAL.RANGE; step++) {
            const next = [];
            for (const key of frontier) {
                for (const n of spaceNeighbours(state, key)) {
                    if (seen.has(n)) continue;
                    if (navalRoute(state, seat, mat, start, n)) {
                        seen.add(n);
                        next.push(n);
                        const zone = portOfKey(state, n) ? null : n;
                        const slots = zone ? (EUGeography.sea(zone) || {}).slots || 0 : 0;
                        out.push({ from: start, to: n, battle: !!zone && hostileZone(state, seat, zone),
                            slots });
                    }
                }
            }
            frontier = next;
        }
    }
    return out;
};
