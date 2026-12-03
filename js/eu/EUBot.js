// EUBot.js — the bot of the Solo & Bot booklet (rules/solo-bot-*), as a player
// at this table.
//
// The booklet prints flowcharts, not prose: a bot looks at the board, answers one
// question at a time and takes the Action the answer points to. This file is that
// chart, and nothing else:
//
//   plan(state, seat)   the printed questions in order → the Action to take now
//   move(state, seat)   the next legal command of that Action, or null
//
// The bot does not score its own moves and does not look ahead: the booklet does
// not ask it to. Where a chart needs a choice the table cannot print (which Area,
// which Realm), the printed preference is followed — "Prefer own Core Provinces
// Occupied by Enemy, then any Opponents' [Towns]" — and when no printed preference
// applies, the first legal one in a stable order, so a seed replays the same game.
//
// What this build cannot do is named where it happens (see `limits`): a Bot Action
// whose chart needs a piece this table does not have (Colonists in a Pool, Spy
// tokens, Explore) is skipped the way the chart itself skips it — the bot moves on
// to its next step — and the reason is written into the plan, not hidden.
/** @type {Record<string, any>} */
const EUBot = {
    /** The Bot Deck of the booklet, as data: 24 cards with their own Power costs. */
    deck() {
        if (typeof EU_DATA === 'undefined' || !EU_DATA.bots) return [];
        return (EU_DATA.bots.deck || []).slice();
    },

    /** The printed difficulty rows (Easy … Very Hard), or [] when the data is gone. */
    levels() {
        if (typeof EU_DATA === 'undefined' || !EU_DATA.bots) return [];
        return (EU_DATA.bots.levels || []).slice();
    },

    /** The printed facts of the booklet: deck size, Pass Power, minimums. */
    facts() {
        if (typeof EU_DATA === 'undefined' || !EU_DATA.bots) return {};
        return EU_DATA.bots.facts || {};
    },

    /** One difficulty row by name, or null. Never invents a level. */
    level(name) {
        const want = String(name || '').trim();
        return this.levels().find(l => l.level.toLowerCase() === want.toLowerCase()) || null;
    },

    /**
     * The bot's own numbers for a mat: the row of its difficulty, the Manpower
     * floor of the booklet, and its Power for this Round.
     * @returns {any}
     */
    sheet(state, mat) {
        const level = this.level(mat && mat.botLevel) || this.level(EURulesData.BOT.DEFAULT_LEVEL);
        return {
            level: level ? level.level : null,
            power: mat && typeof mat.botPower === 'number' ? mat.botPower : 0,
            spent: mat && typeof mat.botSpent === 'number' ? mat.botSpent : 0,
            focus: level ? level.focus : null,
            minPower: level ? level.minPower : null,
            units: level ? level.units : null,
            minManpower: EURulesData.BOT.MIN_MANPOWER,
            actions: EURulesData.BOT.ACTIONS.slice(),
        };
    },
};

// ---------------------------------------------------------------------------
//  The chart. Each question is its own function, so a page of the booklet is a
//  page of this file, and a reader can put the two side by side.
// ---------------------------------------------------------------------------

/** Is the Realm a bot? `state.bots` names the seats; the mat carries the level. */
function isBot(state, seat) {
    return !!state.bots && !!state.bots[seat];
}

/** Enemy or Rebel Units standing in an Area of this Realm's Towns (footnote 1). */
function underAttack(state, mat) {
    const own = new Set(EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()));
    const enemies = [];
    for (const [seat, other] of Object.entries(state.mats || {})) {
        if (!other || other === mat) continue;
        const atWar = (state.wars || []).some(w => (w.attacker === mat.id && w.defender === other.id)
            || (w.defender === mat.id && w.attacker === other.id));
        if (!atWar) continue;
        for (const army of other.armies || []) {
            if (own.has(String(army.where || '').toUpperCase())) {
                enemies.push({ kind: 'realm', realm: other.id, area: army.where,
                    force: (army.units || []).reduce((n, u) => n + (u.count || 1), 0) });
            }
        }
    }
    for (const rebel of state.rebels || []) {
        if (own.has(String(rebel.area || '').toUpperCase())) {
            enemies.push({ kind: 'rebel', area: rebel.area, force: rebel.units || 0 });
        }
    }
    return enemies;
}

/** An Army of this Realm that stands where it can Siege (§9.8). */
function armyToSiege(state, mat) {
    const hostile = new Set();
    for (const [seat, other] of Object.entries(state.mats || {})) {
        if (!other || other === mat) continue;
        const atWar = (state.wars || []).some(w => (w.attacker === mat.id && w.defender === other.id)
            || (w.defender === mat.id && w.attacker === other.id));
        if (!atWar) continue;
        for (const p of EURules.landOf(state, other)) hostile.add(String(p.name).toLowerCase());
    }
    for (const npr of EUNpr.realms()) {
        if (!EUNpr.isNpr(state, npr.id)) continue;
        const atWar = (state.wars || []).some(w => (w.attacker === mat.id && w.defender === npr.id)
            || (w.defender === mat.id && w.attacker === npr.id));
        if (!atWar) continue;
        for (const p of EUNpr.allProvinces(state, npr.id)) hostile.add(String(p.name).toLowerCase());
    }
    for (const army of mat.armies || []) {
        const siege = EUSiege.provinces(state).filter(p => String(p.area).toUpperCase()
            === String(army.where).toUpperCase() && hostile.has(String(p.name).toLowerCase()));
        if (siege.length) return { army, where: army.where, provinces: siege };
    }
    return null;
}

/** Has this bot taken its Event Action of the Round? (§4.2, one per Action Phase) */
function pickedEvent(state, mat) {
    return (mat.eventsTaken || 0) >= EURulesData.TURN.EVENT_PER_ROUND;
}

/**
 * The Main Turn Structure (p. 7), question by question. The answer is the Action
 * the bot takes now, with the page of its chart — never a score.
 * `card` and `id` name the Bot Card of a Card answer; `invaders`, `siege`, `cost`
 * and `limit` carry what the answering node found, so a caller never re-reads the
 * board to explain the answer.
 * @returns {{action:string, page:number|string, why:string, card?:any, id?:string,
 *   invaders?:any[], siege?:any, cost?:number, limit?:string}}
 */
EUBot.plan = function plan(state, seat) {
    const mat = state.mats[seat];
    if (!mat) return { action: 'none', page: PAGE.TURN, why: 'у места нет планшета' };
    const sheet = this.sheet(state, mat);
    const left = sheet.power - sheet.spent;

    // 1. "[Bot Power] left = 0, or cannot take more Turns this Round?" — both
    //    answers lead to the Event (2): a bot without Power still takes its Event.
    const noTurns = mat.hasPassed || left <= 0;
    if (!noTurns) {
        // 3. "Is under attack by Enemies or Rebels?" — by the booklet's footnote.
        const invaders = underAttack(state, mat);
        if (invaders.length) {
            return { action: 'Defend', page: PAGE.DEFEND, why: 'враги или мятежники в области с нашими городами',
                invaders, cost: 1 };
        }
        // 4. "Army on map board and can Siege in same Area?"
        const siege = armyToSiege(state, mat);
        if (siege) return { action: 'Siege', page: PAGE.DEFEND, why: 'армия стоит там, где можно осаждать', siege };
        // 5. "Has 3+ [Bot Power] left and 1+ [Colonist]?" — a Realm has no Colonist
        //    Pool in this build (the Colonial Claims cards are not transcribed), so
        //    `mat.colonists` is always absent and the chart really answers No. The
        //    answer is written here so a reader sees why the step is skipped.
        if (sheet.power >= ASK.COLONIZE_POWER && (mat.colonists || 0) > 0) {
            return { action: 'Colonize', page: PAGE.EVENT, why: 'есть колонист и сила',
                cost: ASK.COLONIZE_COST, limit: EUBot.NOT_IN_BUILD.Colonize };
        }
        // 6–7: "Spent [Bot Power] > [Bot Power] left?" and "At War, and has 4+?"
        const atWar = (state.wars || []).some(w => (w.attacker === mat.id) || (w.defender === mat.id));
        if (sheet.spent > left && !(atWar && left >= ASK.WAR_POWER)) {
            return this._eventStep(state, mat, seat);
        }
        // 8. "Has any Bot cards left?" — the deck of the mat; without one the bot
        //    spends 1 Power for 1 Prestige and ends its Turn.
        const hand = (mat.botDeck || []).slice();
        if (!hand.length) {
            return { action: 'Score', page: PAGE.TURN, why: 'карты бота кончились: 1 сила за 1 престиж', cost: 1 };
        }
        const id = hand[0];
        const card = this.deck().find(c => c.id === id) || null;
        return { action: 'Card', page: PAGE.TURN, why: 'карта бота ' + id, card, id };
    }
    return this._eventStep(state, mat, seat);
};

/** Node 2 of the chart: the Event Action, or the Pass once it is taken. */
EUBot._eventStep = function _eventStep(state, mat, seat) {
    if (pickedEvent(state, mat)) {
        return { action: 'Pass', page: PAGE.TURN, why: 'событие раунда взято: пас' };
    }
    return { action: 'Event', page: PAGE.EVENT, why: 'событие раунда ещё не взято' };
};

/**
 * Move on the board the same way a player's Turn is: the card's War Action at War,
 * else the first Action, else the second (nodes 9–12). Each name is the booklet's.
 */
EUBot.cardAction = function cardAction(state, seat, card) {
    const mat = state.mats[seat];
    const atWar = (state.wars || []).some(w => (w.attacker === (mat && mat.id)) || (w.defender === (mat && mat.id)));
    if (atWar && card && card.war) return { action: card.war, page: PAGE.TURN, why: 'военная карта в войне' };
    if (card && card.first) return { action: card.first, page: PAGE.TURN, why: 'первое действие карты' };
    if (card && card.second) return { action: card.second, page: PAGE.TURN, why: 'второе действие карты' };
    return { action: 'Score', page: PAGE.TURN, why: 'карта без действия: престиж за силу' };
};

/** "Focus (Eco.)" and its sisters are one printed Action, `Focus`. */
EUBot.actionKey = function actionKey(name) {
    const raw = String(name || '').trim();
    if (/^focus/i.test(raw)) return 'Focus';
    const hit = EURulesData.BOT.ACTIONS.find(a => a.toLowerCase() === raw.toLowerCase());
    return hit || raw;
};

EUBot.isBot = isBot;
EUBot.underAttack = underAttack;
EUBot.armyToSiege = armyToSiege;
EUBot.pickedEvent = pickedEvent;

// ---------------------------------------------------------------------------
//  The move: one legal command per Tick. The chart decides the Action; this
//  decides which of its legal commands to send now, and only ever sends what
//  `EURules.validate` already accepts.
// ---------------------------------------------------------------------------

/** The commonest legal command of the end of a Turn: the bot ends it there. */
const END = { t: 'endTurn', done: true };

/** The page of the booklet each chart is printed on (the plan names it). */
const PAGE = EURulesData.BOT.PAGE;

/** The printed thresholds a chart asks about, named where the page prints them. */
const ASK = EURulesData.BOT.ASK;

/**
 * One step of the bot's Turn, as a command the table accepts.
 * @param {any} state
 * @param {number} seat a seat whose mat carries `bot: true`
 * @returns {{cmd:any, action:string, why:string}|null} null when nothing legal is left
 */
EUBot.move = function move(state, seat) {
    const mat = state.mats[seat];
    if (!mat) return null;
    // Passing is a Turn too, and the chart asks for it once the Event is taken and
    // the Power is gone. The table's own `pass` already knows the printed answers,
    // and the last Turn of the Round is closed by an Action, never by a Pass — so
    // a bot with no Power left on that Turn scores instead (§4.2, node 8).
    const left = (mat.botPower || 0) - (mat.botSpent || 0);
    if (pickedEvent(state, mat) && left <= 0 && !state.turn.final) {
        return { cmd: { t: 'botPass' }, action: 'Pass', why: 'сила кончилась, событие взято' };
    }
    let plan;
    try { plan = this.plan(state, seat); } catch { return null; }
    switch (plan.action) {
        case 'Event':
            return { cmd: { t: 'botEvent' }, action: plan.action, why: plan.why };
        case 'Pass':
            // A bot's Pass pays Bot Power, not Ducats (solo §p. 2).
            return { cmd: { t: 'botPass' }, action: plan.action, why: plan.why };
        case 'Score':
            return { cmd: { t: 'botScore' }, action: plan.action, why: plan.why };
        case 'Siege':
            return { cmd: { t: 'botSiege' }, action: plan.action, why: plan.why };
        case 'Defend':
            return { cmd: { t: 'botDefend' }, action: plan.action, why: plan.why };
        case 'Colonize':
            // The Colonist Pool is not in this build's data: the form is here, and
            // the command refuses with that reason, so the bot never pretends.
            return { cmd: { t: 'botAction', action: 'Colonize' }, action: plan.action, why: plan.why };
        case 'Card': {
            const next = this.cardAction(state, seat, plan.card);
            return { cmd: { t: 'botCard', id: plan.id }, action: next.action, why: next.why };
        }
        default:
            return null;
    }
};

/**
 * What a Bot Action needs that this build does not have, in the booklet's own
 * terms — so the screen can say why a bot skips a step instead of looking idle.
 * Two different reasons are written apart, because they are different answers:
 *   CHART_LATER — the rule is printed, but this slice of the port has not done
 *                 that page yet (a later worker takes it);
 *   NOT_IN_BUILD — the piece the chart itself needs is not in this build's data.
 */
EUBot.CHART_LATER = {
    Military: 'схема Military (стр. 10) — следующая веха порта; карта оплачена, ход закончен',
    Diplomacy: 'схема Diplomacy (стр. 12) — следующая веха порта; карта оплачена, ход закончен',
    Naval: 'схема Naval (стр. 13) — следующая веха порта; карта оплачена, ход закончен',
    Unrest: 'схема Unrest (стр. 14) — следующая веха порта; карта оплачена, ход закончен',
    'Papal Curia': 'схема Papal Curia (стр. 11) — следующая веха порта; карта оплачена, ход закончен',
    Convert: 'схема Convert (стр. 14) — следующая веха порта; карта оплачена, ход закончен',
    Focus: 'схема Focus (стр. 14) — следующая веха порта; карта оплачена, ход закончен',
    Idea: 'схема Idea (стр. 14) — следующая веха порта; карта оплачена, ход закончен',
};

EUBot.NOT_IN_BUILD = {
    Colonize: 'нет пула колонистов: карты Colonial Claims не транскрибированы',
    Explore: 'нет морских зон и дальних территорий: карта мира размечена только по областям',
    Spy: 'нет жетонов шпионажа в разметке буклета',
};

