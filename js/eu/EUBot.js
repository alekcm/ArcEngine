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

    /**
     * The Bot Deck a Realm plays with, as its own printed board says it: the 24
     * cards of the booklet minus the four the board removes in this Age
     * ("Remove the following cards from their Bot Deck: Age I: 8/11/12/18 …").
     * Eleven of the twenty-one bots print a different four cards each Age, so one
     * shared deck would hand every Realm somebody else's cards.
     * @returns {{deck:string[], removed:string[], age:string|null}} the deck, the
     *   cards this Age takes out, and the Age as the booklet numbers it
     */
    /** The DD "New Bot Realms" row a Realm plays by (GermanyBot for ›Bavaria/›Saxony …), or null. */
    ddBot(realmId) {
        const id = String(realmId || '').toLowerCase();
        const dd = (typeof EU_DATA !== 'undefined' && EU_DATA.bots ? EU_DATA.bots.ddBots : []) || [];
        return dd.find(b => (b.realms || []).includes(id) || b.id === id) || null;
    },

    deckFor(realmId, age) {
        const full = this.deck().map(c => c.id);
        const book = (typeof EU_DATA !== 'undefined' && EU_DATA.targeting ? EU_DATA.targeting.bots : []) || [];
        // DD p. 24: the eight new Bot Realms print their own four removals per Age.
        const bot = book.find(b => b.id === realmId) || this.ddBot(realmId) || null;
        const roman = EURulesData.BOT.AGE_ROMAN[Math.max(0, (Number(age) || 1) - 1)] || 'I';
        const removed = (bot && bot.removed && bot.removed[roman]) || [];
        return { deck: full.filter(id => !removed.includes(id)), removed: removed.slice(), age: bot ? roman : null };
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

/** The page of the booklet each chart is printed on (the plan names it). */
const PAGE = EURulesData.BOT.PAGE;

/** A Realm the booklet prints no Targeting Chart for: the page has no target to
 *  roll for, and the bot says so instead of picking a neighbour of its own. */
const NO_CHART = 'у державы нет печатной таблицы целей: выбирать нечем';

/**
 * The printed thresholds a chart asks about, in the numbers its own page prints:
 * the Main Turn Structure's power questions, and the Military chart's army floor
 * and its "2x" ratio.
 */
const ASK = { ...EURulesData.BOT.ASK, ARMY_FLOOR: EURulesData.BOT.ARMY_FLOOR,
    ARMY_RATIO: EURulesData.BOT.ARMY_RATIO, MIL_POWER_LEFT: EURulesData.BOT.MIL_POWER_LEFT,
    MIL_RECRUIT_POWER: EURulesData.BOT.MIL_RECRUIT_POWER, DOW_POWER: EURulesData.BOT.DOW_POWER };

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
        for (const army of (other.armies || []).filter(a => a.onMap !== false)) {
            // Only Land Units can be Invaders: a fleet in a Sea Zone is not one,
            // and an Area is the bot's own only where its Towns stand.
            const force = (army.units || [])
                .filter(u => EURulesData.ARMY.LAND.includes(u.type))
                .reduce((n, u) => n + (u.count || 1), 0);
            if (force > 0 && own.has(String(army.where || '').toUpperCase())) {
                enemies.push({ kind: 'realm', realm: other.id, area: army.where, force });
            }
        }
    }
    const globalRebels = Array.isArray(state.rebels) ? state.rebels : Object.entries(state.rebels || {}).map(([area, units]) => ({ area, units }));
    for (const rebel of globalRebels.concat(Object.values(state.mats).flatMap(m => m.rebelUnits || []))) {
        const area = String(rebel.area || rebel.where || '').toUpperCase(), force = rebel.units ?? rebel.count ?? 0;
        if (force > 0 && own.has(area)) {
            const other = enemies.find(r => r.kind === 'rebel' && r.area === area);
            if (other) other.force += force;
            else enemies.push({ kind: 'rebel', area, force });
        }
    }
    // The footnote includes occupied Towns even when no hostile Army remains.
    for (const town of mat.towns || []) if ((town.occupiedBy || town.rebel)
        && !enemies.some(r => r.area === town.area)) enemies.push({ kind: 'occupation', area: town.area, force: 0 });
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
    for (const army of (mat.armies || []).filter(a => a.onMap !== false)) {
        const siege = EUSiege.provinces(state).filter(p => String(p.area).toUpperCase()
            === String(army.where).toUpperCase() && hostile.has(String(p.name).toLowerCase()));
        if (siege.length) return { army, where: army.where, provinces: siege };
    }
    return null;
}

/** Has this bot taken its Event Action of the Round? (§4.2, one per Action Phase) */
function pickedEvent(state, mat) {
    // S4-04 "Even Faster", the 2-player variant: the table prints its own count.
    const need = typeof EURules.eventsNeeded === 'function' ? EURules.eventsNeeded(state) : EURulesData.TURN.EVENT_PER_ROUND;
    return (mat.eventsTaken || 0) >= need;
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
    const noTurns = mat.hasPassed || left <= 0 || (state.turn.final && mat.finalEventOnly);
    if (!noTurns) {
        // 3. "Is under attack by Enemies or Rebels?" — by the booklet's footnote.
        const invaders = underAttack(state, mat);
        if (invaders.length) {
            return { action: 'Defend', page: PAGE.DEFEND, why: 'враги или мятежники в области с нашими городами',
                invaders, cost: 1 };
        }
        // 4. "Army on map board and can Siege in same Area?"
        const siege = armyToSiege(state, mat);
        if (siege) return { action: 'Siege', page: PAGE.SIEGE, why: 'армия стоит там, где можно осаждать', siege };
        // 5. "Has 3+ [Bot Power] left and 1+ [Colonist]?" The Colonize chart of
        //    p. 9 opens on a Colonial Claim "connected to Capital via a
        //    continuous chain of Bot's [Towns] and/or Ships": without one its own
        //    arrow leaves the page (No → EXPLORE), so the bot does not stop on a
        //    Colonize it could not finish.
        if (sheet.power >= ASK.COLONIZE_POWER && (mat.colonists || 0) > 0
            && EUColonies.botColonyArea(state, mat)) {
            return { action: 'Colonize', page: PAGE.COLONIZE, why: 'есть колонист, сила и связный щит',
                cost: ASK.COLONIZE_COST };
        }
        // 6–7: "Spent [Bot Power] > [Bot Power] left?" and "At War, and has 4+?"
        const atWar = (state.wars || []).some(w => (w.attacker === mat.id) || (w.defender === mat.id));
        if (sheet.spent > left && !(atWar && left >= ASK.WAR_POWER)) {
            return this._eventStep(state, mat, seat);
        }
        // 8. "Has any Bot cards left?" — the deck of the mat; without one the bot
        //    spends 1 Power for 1 Prestige and ends its Turn.
        return actionStep(this, mat);
    }
    // The last Turn of the Round closes with an Action, never with a Pass (§20.2
    // \"one last Action\"): after the Event, the bot plays its card or scores.
    if (state.turn.final && pickedEvent(state, mat)) return actionStep(this, mat);
    return this._eventStep(state, mat, seat);
};

/** Node 8 of the chart: the next Bot card, or the Score when the deck is spent. */
function actionStep(bot, mat) {
    const hand = (mat.botDeck || []).slice();
    if (!hand.length) {
        return { action: 'Score', page: PAGE.TURN, why: 'карты бота кончились: 1 сила за 1 престиж', cost: 1 };
    }
    const id = hand[0];
    const card = bot.deck().find(c => c.id === id) || null;
    return { action: 'Card', page: PAGE.TURN, why: 'карта бота ' + id, card, id };
}

/**
 * The Action a Bot Card itself names, as the chart it opens — the page the
 * booklet prints for it, or null when the card's Action is not one of the pages
 * this file walks. `EUBot.move` reads this to open the page inside the card's own
 * Turn, so a card whose Action is Unrest walks page 14 rather than a Turn that
 * merely pays for it.
 * @returns {string|null}
 */
EUBot.chartOf = function chartOf(state, seat, card) {
    if (!card) return null;
    const mat = state.mats[seat];
    if (!mat) return null;
    const next = EUBot.cardAction(state, seat, card);
    const key = EUBot.actionKey(next.action);
    const carried = { Military: 'military', Diplomacy: 'diplomacy', 'Papal Curia': 'papal', Naval: 'naval',
        Unrest: 'unrest', Convert: 'convert', Focus: 'focus', Idea: 'idea', Spy: 'spy', Explore: 'explore' };
    return carried[key] || null;
};

/** Node 2 of the chart: the Event Action, or the Pass once it is taken. */
EUBot._eventStep = function _eventStep(state, mat, seat) {
    if (pickedEvent(state, mat)) {
        // The last Turn of the Round closes with an Action (§20.2), never a Pass.
        if (state.turn.final) return actionStep(this, mat);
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
    if (atWar && card && card.war) return { action: card.war, page: PAGE.TURN, stage: 'war', why: 'военная карта в войне' };
    if (card && card.first) return { action: card.first, page: PAGE.TURN, stage: 'first', why: 'первое действие карты' };
    if (card && card.second) return { action: card.second, page: PAGE.TURN, stage: 'second', why: 'второе действие карты' };
    return { action: 'Score', page: PAGE.TURN, why: 'карта без действия: престиж за силу' };
};

/** The chart each printed Action opens, by its `actionKey`. */
EUBot.CHART_KEY = { Military: 'military', Diplomacy: 'diplomacy', 'Papal Curia': 'papal', Naval: 'naval',
    Unrest: 'unrest', Convert: 'convert', Focus: 'focus', Idea: 'idea', Spy: 'spy', Explore: 'explore', Colonize: 'colonize' };

/**
 * Nodes 10-12 of p. 7: the Action a card goes on with after the one at `stage`
 * had no effect — War Action, then first, then second — or null after the last.
 * @returns {{action:string, stage:string}|null}
 */
EUBot.nextCardAction = function nextCardAction(card, stage) {
    const order = ['war', 'first', 'second'];
    for (const next of order.slice(order.indexOf(stage) + 1)) {
        if (card && card[next] && EUBot.CHART_KEY[EUBot.actionKey(card[next])]) return { action: card[next], stage: next };
    }
    return null;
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

/**
 * Is this Realm on either side of any War right now?
 * The booklet asks "At War?" in four charts, so the answer is written once.
 */
function atWarWith(state, mat) {
    if (!mat) return [];
    return (state.wars || []).filter(w => w.attacker === mat.id || w.defender === mat.id);
}

/** The other side of a War, by Realm id. */
function enemyOf(war, id) {
    return war.attacker === id ? war.defender : war.attacker;
}

/** The Army of a mat that carries Land Units — the piece a chart walks. */
function landArmy(mat) {
    return (mat.armies || []).find(a => (a.units || []).some(u => EURulesData.ARMY.LAND.includes(u.type)
        && (u.count || 0) > 0)) || null;
}

/** Land Units of a mat on the table, and of one Army. */
function landCount(mat) {
    return (mat && mat.armies || []).reduce((n, a) => n + (a.units || [])
        .filter(u => EURulesData.ARMY.LAND.includes(u.type))
        .reduce((k, u) => k + (u.count || 0), 0), 0);
}

/**
 * What stands against a bot in a War: the Land Units of an enemy seat, or the
 * strength of an NPR (§13.4, and footnote 2 of p. 10 for a PR's Manpower).
 */
function enemyStrength(state, id) {
    if (EUNpr.isNpr(state, id)) return EUNpr.strength(state, id);
    const found = Object.values(state.mats || {}).find(m => m && m.id === id);
    if (!found) return 0;
    return landCount(found) + Math.max(0, found.manpowerAvailable || 0);
}

/**
 * The Areas of a Realm's Towns — where its own land is. The mat prints the Area of
 * each Town (`{ name, area }`), and a Town without one is named after the Area it
 * stands in, so both spellings are read here.
 */
function ownAreas(mat) {
    return [...new Set((mat.towns || []).map(t => String(t.area || t.name || '').toUpperCase())
        .filter(Boolean))];
}

/** The Areas of another Realm: a seat's Towns, an NPR's Provinces. */
function areasOf(state, id) {
    const found = Object.values(state.mats || {}).find(m => m && m.id === id);
    if (found) return ownAreas(found);
    return EUNpr.areaNames(state, id).map(a => String(a).toUpperCase());
}

/**
 * Is this Realm a lawful Military target for a bot ("Invalid Military Targets",
 * p. 6)? A truce, an Alliance and a Realm already at War are all named there; so
 * is an Opponent who has Passed, which a bot never attacks.
 * @returns {{ok:boolean, why:string}}
 */
function targetValid(state, mat, id) {
    if (!id || id === mat.id) return { ok: false, why: 'сама себя' };
    if ((mat.alliances || []).includes(id)) return { ok: false, why: 'союзник' };
    if ((state.truces || []).some(t => ((t.a === mat.id && t.b === id) || (t.a === id && t.b === mat.id))
        && t.untilRound >= state.turn.round)) return { ok: false, why: 'перемирие' };
    const other = Object.values(state.mats || {}).find(m => m && m.id === id);
    if (other && other.hasPassed) return { ok: false, why: 'противник уже спасовал' };
    // A Realm that owns no land of its own is no target at all.
    if (!areasOf(state, id).length) return { ok: false, why: 'у державы нет своих областей' };
    return { ok: true, why: '' };
}

/**
 * Node 22 of p. 10: "Is Papal Controller, can Call Crusade, and target is
 * Muslim?" — "Papal Controller" here is §19.2's plain Controller, not the
 * Curia page's own "uncontested" Controller (that word is printed only at
 * Curia node 2; p. 10 prints none). "Can Call Crusade" is §19.3's own
 * conditions: Age I or II, no Crusade/Excommunication token already on the
 * board this Round, enough Diplomatic Power, and the Area has at least 2
 * Provinces Owned by Muslim Realms (`EUBotCuria.crusadeAreas` reads the same
 * Realms' printed religion that `papalAction` itself checks at apply time).
 * @returns {{ok:boolean, why:string}}
 */
EUBot.canCallCrusade = function canCallCrusade(state, mat, area) {
    if (!area) return { ok: false, why: 'нет области для похода' };
    const turn = state.turn || {};
    if (!EURulesData.CURIA.AGES.includes(turn.age)) {
        return { ok: false, why: 'эпоха не I и не II: крестовый поход недоступен' };
    }
    if (EURules.curiaController(state).realm !== mat.id) {
        return { ok: false, why: 'не папский контролёр' };
    }
    if ((state.curia && state.curia.crusade) || state.excommunicated) {
        return { ok: false, why: 'папское действие в этом раунде уже на столе' };
    }
    const curia = state.curia || {};
    const mark = turn.age + '.' + turn.round;
    if (curia.round === mark && (curia.actions || 0) >= EURulesData.CURIA.ACTIONS_PER_ROUND) {
        return { ok: false, why: 'в этом раунде папские действия уже сделаны' };
    }
    const dip = (mat.monarch && mat.monarch.dip) || 0;
    if (dip < EURulesData.CURIA.CRUSADE_POWER) {
        return { ok: false, why: 'нужно ' + EURulesData.CURIA.CRUSADE_POWER + ' дипломатии' };
    }
    const row = EUBotCuria.crusadeAreas(state).find(r => r.area === area);
    if (!row) {
        return { ok: false, why: 'в области меньше ' + EURulesData.CURIA.CRUSADE_MUSLIM_PROVINCES
            + ' провинций мусульманских держав' };
    }
    return { ok: true, why: '' };
};

/**
 * Node 1 of p. 10: "At War? Yes → Select Enemy Realm with greatest strength.
 * (Prefer Opponent)" — the Realm with the most Land Units/Manpower (a seated
 * Realm) or NPR Strength (§13.4) wins; a tie goes to a seated Realm (human or
 * Bot) over an NPR, per p. 3's "Opponent selection".
 * @returns {string|null}
 */
EUBot.warTarget = function warTarget(state, mat, wars) {
    const list = wars || atWarWith(state, mat);
    return list.map(w => enemyOf(w, mat.id))
        .sort((a, b) => (enemyStrength(state, b) - enemyStrength(state, a))
            || ((isOpponent(state, b) ? 1 : 0) - (isOpponent(state, a) ? 1 : 0)))[0] || null;
};

/**
 * The Military Action (p. 10) of a bot, one Question at a time, the way the
 * booklet prints it. The Answer is a step of `EUBot.move`; the chart is read
 * here and moves nothing itself — every number it moves is moved by a command.
 * @returns {{step:string, page:number|string, why:string, [key:string]:any}}
 */
EUBot.militaryPlan = function militaryPlan(state, seat) {
    const mat = state.mats[seat];
    if (!mat) return { step: 'none', page: PAGE.MILITARY, why: 'у места нет планшета' };
    const wars = atWarWith(state, mat);
    const power = (mat.botPower || 0) - (mat.botSpent || 0);
    const mine = landCount(mat);
    // The Army a chart moves is the one that carries Land Units: a bot's Navy
    // stands in a Sea Zone and is not the piece a Military Action walks.
    const army = landArmy(mat);
    const myAreas = ownAreas(mat);

    // 1. "MILITARY → At War? Yes → Select Enemy Realm with greatest strength.
    //    (Prefer Opponent)" — greatest strength decides first, and a tie goes
    //    to a seated Realm (human or Bot) over an NPR.
    const target = EUBot.warTarget(state, mat, wars);

    if (!target) {
        // Continue node 3 after its Claim command, without rolling node 2 again.
        const pending = mat.botRoll;
        if (pending?.chart === 'battleground') {
            const war = EUBot.marchToWar(state, mat, pending.realm, { area: pending.area,
                why: 'щит в области борьбы за власть: ' + pending.area });
            if (war.step === 'declareWar') return war;
            mat.botRoll = { chart: 'battleground-skip' };
        }
        const claims = mat.botRoll?.chart === 'battleground-skip' ? [] : (mat.claims || []).map(a => String(a).toUpperCase());
        // 2. "Has [Claim]? Yes -> roll a die -> Does roll match # on a non-Colonial
        //    [Claim]? Yes -> Select Realm for which this [Claim] is valid ... -> 7.
        //    No -> 3."
        if (claims.length) {
            const die = EUBot.claimDie(state, mat, claims);
            if (die.hit) {
                // "Select Realm for which this [Claim] is valid (Prefer Opponent,
                // then highest NPR Strength)" — every Realm with a stake in the
                // Area the Claim sits on, not just the one `realmOfArea` names (an
                // Area two NPRs split offers either as a valid target). The Bot's
                // own Realm can hold land in that same Area (a shared border Area)
                // but is never a Realm "for which this Claim is valid" against
                // itself, so it is never a candidate here.
                const realm = preferOpponent(state, realmsOfArea(state, die.claim).filter(id => id !== mat.id));
                const war = realm ? EUBot.marchToWar(state, mat, realm, { area: die.claim, die: die.die,
                    why: 'щит ' + die.claim + ' совпал с броском ' + die.die
                        + ' — повод для войны: ' + realm }) : null;
                if (war && war.step === 'declareWar') return war;
                // Node 7 or 8 said No, and their arrow is "No → узел 5".
            }
        }
        // 3. A Battleground next to the Bot supplies a Claim before the war gates.
        if (mat.botRoll?.chart !== 'battleground-skip') {
            const near = new Set(myAreas.flatMap(a => (state.adjacency || {})[a] || []).map(a => String(a).toUpperCase()));
            const existing = new Set(EURules.effectiveClaims(mat).map(a => String(a).toUpperCase()));
            const choices = battlegroundAreas(state)
                .filter(a => near.has(a) && !existing.has(a) && !EURules.isOffLimits(state, a))
                .flatMap(area => realmsOfArea(state, area)
                    .filter(id => id !== mat.id && !(mat.alliances || []).includes(id)).map(realm => ({ area, realm })));
            const chosenRealm = preferOpponent(state, choices.map(c => c.realm));
            const chosen = choices.filter(c => c.realm === chosenRealm).sort((a, b) => a.area.localeCompare(b.area))[0];
            if (chosen) return { step: 'claim', page: PAGE.MILITARY, target: chosen.area, realm: chosen.realm,
                battleground: true, why: 'соседняя область борьбы за власть: ' + chosen.area };
        }
        // 4. "Bot has [Royal Marriage] with [Disputed Succession] side up, in Area
        //    adjacent to Bot? Yes -> Select Realm for which this [Claim]/
        //    [Disputed Succession] is valid (Prefer Opponent) -> 7." A Disputed
        //    Succession IS in this build, as `marriages[].disputed`; several at
        //    once favour a seated Realm over an NPR, same as nodes 1-3.
        const disputed = (mat.marriages || []).filter(m => m && typeof m === 'object' && m.disputed)
            .map(m => m.realm).filter(Boolean)
            .sort((a, b) => (isOpponent(state, b) ? 1 : 0) - (isOpponent(state, a) ? 1 : 0));
        if (disputed.length) {
            const area = claimedAreaOf(state, mat, disputed[0]);
            if (area) {
                const war = EUBot.marchToWar(state, mat, disputed[0], { area,
                    why: 'спорное наследство с ' + disputed[0] + ' в ' + area + ' — повод для войны' });
                if (war.step === 'declareWar') return war;
            }
        }

        const N = EURulesData.BOT.NODE.MILITARY;
        // 5. "Go to Military Target Chart (roll for target: if an NPR, place a
        //    Claim)" — the chart of THIS Realm, one roll of a standard die, and
        //    the Invalid Targets procedure when the roll lands on a Realm the page
        //    excludes. Nothing of ours is preferred: the die decides.
        const chart = EUBotTarget.chart(mat.id, 'military');
        // DD pp. 24–27: HordeBot/BarbaryBot RAID and TeutonicBot CLEANSE HERESY
        // are printed "instead of a normal Military Action" as the die face 6 of
        // their Military chart; without a chart the printed special Action is
        // the one Military Action this build can play for them.
        const dd = EUBot.ddBot(mat.id);
        if (!chart && dd?.raid) return { step: 'raid', page: PAGE.MILITARY, why: dd.name + ': RAID вместо обычного военного действия' };
        if (!chart && dd?.cleanseHeresy) return { step: 'cleanseHeresy', page: PAGE.MILITARY, why: dd.name + ': CLEANSE HERESY вместо обычного военного действия' };
        if (!chart) return { step: 'end', page: PAGE.MILITARY, why: NO_CHART };

        // ONE roll per Action: node 5 is walked once, and the chart remembers the
        // die and the name it landed on. Without that, a plan asked twice would
        // roll twice — and the second answer would contradict the first.
        const picked = EUBot.militaryRoll(state, mat, chart);
        if (!picked) return { step: 'end', page: PAGE.MILITARY, why: NO_CHART };
        const { die, rolled } = picked;
        const line = 'бросок ' + die + ' → ' + rolled.name;
        // "6 → RAID*" / "6 → *CLEANSE HERESY": the die chose the printed special Action.
        if (rolled.special === 'raid' && dd?.raid) return { step: 'raid', page: PAGE.MILITARY, die, why: line };
        if (rolled.special === 'cleanseHeresy' && dd?.cleanseHeresy) return { step: 'cleanseHeresy', page: PAGE.MILITARY, die, why: line };
        if (!rolled.target) {
            return { step: 'end', page: PAGE.MILITARY, die, why: line + ': ' + rolled.why };
        }
        // A printed group ("All NPRs in Ireland") is a list of Realms, not one:
        // "select valid Opponent" sends the Claim to the one that can be fought.
        const realmId = Array.isArray(rolled.target) ? rolled.target[0] : rolled.target;
        // Where the Claim goes: "Normally the Claim is placed in the NPR's Capital
        // Area, but for all 'Owner of [Province]' and 'Realm in [Area]' results,
        // the Claim is placed in the named Area or where the named Province is."
        const parsed = rolled.parsed || {};
        const named = parsed.type === 'area' ? parsed.name
            : parsed.type === 'owner' ? provinceAreaOf(state, parsed.name) : null;
        const where = named ? String(named).toUpperCase()
            : String(capitalAreaOf(state, realmId) || '').toUpperCase();
        if (!where) {
            return { step: 'end', page: PAGE.MILITARY, die, why: line + ': у цели нет области для щита' };
        }
        // 6. "Has Casus Belli? Yes → 7. No → 22." A Claim on the target's Area IS
        //    the Casus Belli the page accepts (§9a "Conquest (Claim)": a Claim on an
        //    Area is a CB against its Lawful Owners), and a War already declared is
        //    one too. Without either, node 22 places a Claim on the target instead
        //    of declaring a War nobody can justify.
        // 6. "Has Casus Belli? Yes → 7. No → 22." A Claim on the target's Area IS the
        //    Casus Belli the page accepts (§9a "Conquest (Claim)": a Claim on an Area
        //    is a CB against its Lawful Owners), and a War already declared is one.
        //    Node 5 also says "if an NPR, place a [Claim]" — that Claim is the one
        //    this Action places, and it is a Casus Belli already.
        const casus = claimsOn(state, mat, realmId, where);
        if (!casus) {
            // 22. "Is Papal Controller, can Call Crusade, and target is Muslim?
            //     Yes → Place Crusade token and [Claim] on target's Area. Score
            //     1 [Prestige]. Recruit 2 Units → END TURN.
            //     No → Place [Claim] on target. (Prefer adjacent, then Capital)
            //     → END TURN."
            const area = claimedAreaOf(state, mat, realmId) || where;
            const foe = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === realmId);
            const muslimTarget = foe && String(foe.religion1444 || '').toLowerCase() === 'muslim';
            if (muslimTarget) {
                const can = EUBot.canCallCrusade(state, mat, area);
                if (can.ok) {
                    return { step: 'crusade', page: PAGE.MILITARY, node: N.CRUSADE, target: area,
                        realm: realmId, die, roll: rolled.path,
                        why: line + ': папский контролёр, ' + area
                            + ' мусульманская — крестовый поход (узел 22)' };
                }
            }
            // A Core token counts as the Claim on its Area (§7.6): no second shield there.
            if (EURules.effectiveClaims(mat).map(a => String(a).toUpperCase()).includes(area)) {
                return { step: 'end', page: PAGE.MILITARY, node: N.CRUSADE, die,
                    why: line + ': щит на ' + area + ' уже стоит, а повода нет — ход кончен' };
            }
            return { step: 'claim', page: PAGE.MILITARY, node: N.CRUSADE, target: area,
                realm: realmId, die, roll: rolled.path,
                why: line + ': повода нет — щит на ' + area + ' (узел 22)' };
        }
        // 7. "Target is eligible?, and Bot has < 4 [Influence] in target's Areas if
        //    it is an NPR? Yes → 8. No → 5." The only arrow out of 7 named on the
        //    page is its No; the Yes is the walk to 8 and then 9.
        const gate = EUBotTarget.invalidMilitary(state, mat, realmId);
        if (!gate.ok) {
            return { step: 'end', page: PAGE.MILITARY, node: N.ELIGIBLE, die,
                why: line + ': цель не годится (' + gate.why + '), к узлу 5' };
        }
        if (EUNpr.isNpr(state, realmId)) {
            const there = areasOf(state, realmId).reduce((n, a) => n + EURules.effectiveInfluence(state, mat, a), 0);
            if (there >= EURulesData.BOT.NPR_INFLUENCE_LIMIT) {
                return { step: 'end', page: PAGE.MILITARY, node: N.ELIGIBLE, die,
                    why: line + ': у цели ' + there + ' влияния бота (предел '
                        + EURulesData.BOT.NPR_INFLUENCE_LIMIT + '), к узлу 5' };
            }
        }
        const deny = targetValid(state, mat, realmId);
        if (!deny.ok) {
            return { step: 'end', page: PAGE.MILITARY, node: N.ELIGIBLE, die,
                why: line + ': цель не годится (' + deny.why + '), к узлу 5' };
        }
        // 8-9. "Target's strength ≥ 2x Bot's strength? Yes → 5. No → 9. Declare War."
        return EUBot.marchToWar(state, mat, realmId, { area: where, die, node: N.WAR,
            why: line + ': щит ' + where + ' — повод для войны: ' + realmId });
    }


    // p. 10 node 15 targets Hostile Units as well as Enemy Areas: an invading
    // Army in our own Realm must not be ignored in favour of distant enemy land.
    const enemy = Object.values(state.mats || {}).find(m => m.id === target);
    const targetAreas = [...new Set([...areasOf(state, target), ...(enemy?.armies || [])
        .filter(a => a.units.some(u => EURulesData.ARMY.LAND.includes(u.type) && u.count > 0)).map(a => a.where)])];

    // The War is already on: the page walks 9-16, an army against that enemy.
    // 10. "If Army < 3 Units: Increase Army size to 3 Units."
    if (mine < ASK.ARMY_FLOOR) {
        const want = ASK.ARMY_FLOOR - mine;
        if ((mat.manpowerAvailable || 0) > 0 && mat.ducats >= 0) {
            return { step: 'recruitArmy', page: PAGE.MILITARY, count: want,
                why: 'армия меньше ' + ASK.ARMY_FLOOR + ' отрядов: доукомплектовать' };
        }
        return { step: 'end', page: PAGE.MILITARY, why: 'набрать нечем: нет людей или денег' };
    }

    const theirStrength = enemyStrength(state, target);
    // 11-12. "Army ≥ 2x target's strength? No → 4+ Power and more Manpower?
    //        Yes → spend 2 [Bot Power] to recruit 7/9/11 Units."
    if (theirStrength && mine < theirStrength * ASK.ARMY_RATIO
        && power >= ASK.MIL_POWER_LEFT && (mat.manpowerAvailable || 0) > 0) {
        return { step: 'recruitArmy', page: PAGE.MILITARY,
            count: Math.min(EUBot.sheet(state, mat).units || 0, mat.manpowerAvailable),
            cost: ASK.MIL_RECRUIT_POWER,
            why: 'армия слабее цели вдвое: наём за ' + ASK.MIL_RECRUIT_POWER + ' силы' };
    }

    // 13. "Army is on the map board? Yes → Check for MAC → 14. No → Place Army in
    //     own Area closest to Enemy." A Navy is not the piece this Question walks:
    //     `landArmy` is, and a Land Army already on the map is never placed again.
    if (army && army.onMap !== true) {
        const from = String(army.where || '');
        const facing = myAreas.find(a => (state.adjacency && state.adjacency[a] || [])
                .map(x => String(x).toUpperCase()).some(x => targetAreas.includes(x)));
        const spot = facing || myAreas[0];
        if (spot) {
            return { step: 'move', page: PAGE.MILITARY, from, to: spot, place: true,
                why: 'армия выходит на карту: ' + spot };
        }
    }
    const here = army && String(army.where).toUpperCase();
    // "DoW triggers Land Battles? Yes → LAND BATTLE → END TURN": a Battle on the
    // Army's own Area is that Battle, and the table's `fight` resolves it.
    const battle = here && (state.battles || []).find(b => String(b.where).toUpperCase() === here
        && b.open !== false);
    if (battle) {
        return { step: 'end', page: PAGE.MILITARY, battle: battle.id,
            why: 'в области ' + here + ' идёт бой: его решает стол, а не схема' };
    }
    // 15. "Hostile Units or Area 1–2 spaces away? Yes → Move Army to Enemy Area in
    //     range … No → 16. 16. … No → Move Army up to 4 spaces to non-Hostile Area
    //     closest to Enemy → END TURN."
    // The chart asks Siege (14) before the walk (15): an Army in an Enemy Area that
    // can Siege here sieges; one that stands in an Enemy Area and cannot, waits.
    // Without this, the walk takes it to the next Enemy Area and back, forever.
    const standing = !!(here && targetAreas.includes(here));
    const spare = (mat.botPower || 0) - (mat.botSpent || 0);
    const sieged = standing && spare >= 1 ? armyToSiege(state, mat) : null;
    if (sieged) return { step: 'siege', page: PAGE.SIEGE, why: 'армия стоит там, где можно осаждать', siege: sieged };
    const walk = standing ? null : marchToward(state, mat, army, targetAreas, myAreas);
    if (walk) {
        return { step: 'move', page: PAGE.MILITARY, ...walk,
            why: 'армия идёт к врагу: ' + walk.to };
    }
    if (!(here && targetAreas.includes(here))) {
        return { step: 'end', page: PAGE.MILITARY,
            why: 'дороги к врагу нет: армия стоит в ' + (here || '—') + ', ход кончен' };
    }

    // 14. "Can Siege in current Area? Yes → SIEGE."
    // A Siege costs at least 1 Bot Power (§9.8): without it the Army only waits.
    const siege = (mat.botPower || 0) - (mat.botSpent || 0) >= 1 ? armyToSiege(state, mat) : null;
    if (siege) return { step: 'siege', page: PAGE.SIEGE, why: 'армия стоит там, где можно осаждать', siege };
    // "END TURN: Gain 1 [Bot Power] if won a Battle this Turn" — a Battle is the
    // table's own command (`fight`), so the bot's Army waits for its die.
    return { step: 'end', page: PAGE.MILITARY, why: 'армия на месте: ждём боя' };
};

/**
 * Node 2 of the Military chart: "Has [Claim]? → roll a die → Does roll match # on
 * a non-Colonial [Claim]?". The number a Claim prints is the printed Tax Value of
 * its Area (`EU_DATA.geography`), and the die is the chart's own — one `EUState.pick`,
 * so the same seed reaches the same face. A Claim of a Colonial Area is skipped:
 * the page says "non-Colonial", and Colonists are not in this build.
 * @returns {{die:number, hit:boolean, claim:string|null}}
 */
EUBot.claimDie = function claimDie(state, mat, claims) {
    const die = EUState.pick(state, Math.min(EURulesData.BOT.CLAIM_DIE, EURulesData.BOT.CHART_DIE)) + 1;
    const nos = mat.claimNos || {};
    // "a non-Colonial [Claim]" — exclude the Territory/Distant entries read
    // from the selected board side; their numbers belong to colonial actions.
    const book = EUGeography.snapshot(state).areas;
    const hit = claims.find(area => {
        if (Number(nos[area]) !== die) return false;
        const entry = book.find(a => String(a.name).toUpperCase() === area);
        const colonial = entry && (entry.boards || []).some(b => /dc|distant|colonial/i.test(String(b)));
        return !colonial;
    });
    return { die, hit: !!hit, claim: hit || null };
};

/**
 * Nodes 7-9 for a Realm that a Claim or a Royal Marriage just named: "Target is
 * eligible, and Bot has < 4 [Influence] in target's Areas if it is an NPR? Yes →
 * 8. No → 5." then "Target's strength >= 2x Bot's strength? Yes → 5. No → 9",
 * and node 9 declares the War.
 */
EUBot.marchToWar = function marchToWar(state, mat, realm, opts = {}) {
    const N = EURulesData.BOT.NODE.MILITARY;
    const area = opts.area || capitalAreaOf(state, realm);
    if (!realm || !area) {
        return { step: 'end', page: PAGE.MILITARY, why: 'у цели нет области для щита' };
    }
    const mine = landCount(mat);
    // 7: "Bot has < 4 [Influence] in target's Areas if it is an NPR".
    if (EUNpr.isNpr(state, realm)) {
        const there = areasOf(state, realm).reduce((n, a) => n + EURules.effectiveInfluence(state, mat, a), 0);
        if (there >= EURulesData.BOT.NPR_INFLUENCE_LIMIT) {
            return { step: 'end', node: N.ELIGIBLE, page: PAGE.MILITARY,
                why: 'у цели ' + there + ' влияния бота (предел ' + EURulesData.BOT.NPR_INFLUENCE_LIMIT
                    + ') — войну не начинают, к узлу 5' };
        }
    }
    const deny = targetValid(state, mat, realm);
    if (!deny.ok) {
        return { step: 'end', node: N.ELIGIBLE, page: PAGE.MILITARY,
            why: 'цель не годится (' + deny.why + ')' };
    }
    // 8: "Target's strength ≥ 2x Bot's strength? Yes → 5."
    const theirs = enemyStrength(state, realm);
    if (theirs && mine * EURulesData.BOT.DOW_STRENGTH_RATIO <= theirs) {
        return { step: 'end', node: N.STRENGTH, page: PAGE.MILITARY,
            why: 'сила цели ' + theirs + ' вдвое больше нашей ' + mine + ' — войны нет, к узлу 5' };
    }
    return { step: 'declareWar', page: PAGE.MILITARY, realm, area, node: N.WAR,
        cost: ASK.DOW_POWER, die: opts.die, why: opts.why || ('война: ' + realm) };
};

/**
 * Node 6 of the Military chart: "Has Casus Belli?". A Claim the Bot holds on one
 * of the target's Areas is the CB the page accepts (§9a "Conquest (Claim)"), the
 * Claim of this very Action included; a War already declared is one too.
 * @returns {{kind:string, area:string|null}|null}
 */
function claimsOn(state, mat, realm, where) {
    const theirs = new Set(areasOf(state, realm).concat(where ? [String(where).toUpperCase()] : []));
    const on = (mat.claims || []).map(a => String(a).toUpperCase()).find(a => theirs.has(a));
    if (on) return { kind: 'claim', area: on };
    const war = (state.wars || []).find(w => (w.attacker === mat.id && w.defender === realm)
        || (w.defender === mat.id && w.attacker === realm));
    return war ? { kind: 'war', area: null } : null;
}

/**
 * The Area a Realm's land runs to for a Claim: a neighbour of the bot's own land
 * first, then the Realm's Capital Area. Both are printed facts — the map's Areas
 * and the setup card's Capital Area.
 */
function claimedAreaOf(state, mat, realm) {
    const mine = ownAreas(mat);
    const near = a => [].concat(state.adjacency && state.adjacency[a] ? state.adjacency[a] : [])
        .map(x => String(x).toUpperCase());
    const theirs = areasOf(state, realm);
    const touching = theirs.find(a => mine.some(m => near(m).includes(a)));
    return touching || capitalAreaOf(state, realm) || theirs[0] || null;
}

/**
 * One Military Targeting Chart looked up for a Realm and rolled once: the die,
 * the walk with the printed repair, and the first pick that came out of it. The
 * die is taken from the state RNG, so a replay reaches the same target.
 * @returns {{die:number, rolled:any}|null} null when the Realm has no chart
 */
EUBot.militaryPick = function militaryPick(state, mat, chart, opts) {
    if (!chart) return null;
    const die = EUState.pick(state, EURulesData.BOT.CHART_DIE) + 1;
    const rolled = EUBotTarget.resolve(state, mat, chart, die, {
        rnd: () => EUState.random(state),
        valid: opts && opts.valid,
    });
    return { die, rolled };
};

/**
 * The roll of node 5, kept on the mat for the Turn that made it: "roll a standard
 * die" happens once, and every later Question of the same chart reads the same
 * answer. `mat.botRoll` is `{ chart, die, name }` — a printed, open die face.
 * @returns {{die:number, rolled:any}|null}
 */
EUBot.militaryRoll = function militaryRoll(state, mat, chart) {
    if (!chart) return null;
    const kept = mat.botRoll;
    if (kept && kept.chart === 'military' && kept.die >= 1
        && kept.die <= EURulesData.BOT.CHART_DIE) {
        const rolled = EUBotTarget.resolve(state, mat, chart, kept.die, { rnd: () => 0 });
        return { die: kept.die, rolled };
    }
    const picked = EUBot.militaryPick(state, mat, chart, {
        valid: id => EUBotTarget.invalidMilitary(state, mat, id).ok,
    });
    if (picked) mat.botRoll = { chart: 'military', die: picked.die, name: picked.rolled.name };
    return picked;
};

/** The Area a Claim goes in when the chart named a Province: its Area on the boards. */
function provinceAreaOf(state, province) {
    const want = String(province || '').toLowerCase();
    const book = EUGeography.snapshot(state).province;
    const hit = Object.keys(book).find(p => p.toLowerCase() === want);
    return hit ? String(book[hit]).toUpperCase() : null;
}

/** The Capital Area of a Realm, as the boards print it. */
function capitalAreaOf(state, realmId) {
    const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === realmId);
    const area = EUGeography.capitalArea(realm, state);
    if (area) return area;
    return (EUNpr.areaNames(state, realmId) || [])[0] || null;
}

/**
 * p. 3 "Opponent selection" reads p. 2's own definition: "Opponent: This term
 * refers to the other players in the game: humans and bots." A seat at the
 * table is a player, whether a human or a Bot runs it; an NPR never sits down.
 */
function isOpponent(state, realmId) {
    return Object.values(state.mats || {}).some(m => m && m.id === realmId);
}

/**
 * Every Realm "for which [a Claim] is valid" on an Area — p. 10 nodes 2-4 ask
 * for one of these: an Area the boards split between two NPRs (Macedonia &
 * Thrace: Ottomans and Byzantium) offers either as a target, and a seated
 * Realm with Towns there is one too.
 * @returns {string[]}
 */
function realmsOfArea(state, area) {
    const up = String(area).toUpperCase();
    const out = new Set();
    for (const m of Object.values(state.mats || {})) {
        if (m && ownAreas(m).includes(up)) out.add(m.id);
    }
    for (const npr of EUNpr.realms()) {
        if (!EUNpr.isNpr(state, npr.id)) continue;
        if (EUNpr.allProvinces(state, npr.id).some(p => String(p.area || '').toUpperCase() === up)) {
            out.add(npr.id);
        }
    }
    return [...out];
}

/**
 * "(Prefer Opponent[, then highest NPR Strength])" — printed at p. 10 nodes 1-4
 * every time a choice is made among Realms. A seated Realm (human or Bot) always
 * outranks an NPR; among several seated Realms — or with none — p. 3's own
 * fallback for "no other criteria" (alphabetical) decides, except the explicit
 * NPR branch nodes 2-4 print ("then highest NPR Strength").
 * @returns {string|null}
 */
function preferOpponent(state, ids) {
    const list = [...new Set((ids || []).filter(Boolean))];
    if (!list.length) return null;
    const opponents = list.filter(id => isOpponent(state, id)).sort();
    if (opponents.length) return opponents[0];
    return list.slice().sort((a, b) => enemyStrength(state, b) - enemyStrength(state, a)
        || a.localeCompare(b))[0];
}

/**
 * The Areas the Bot Military Action treats as [Battleground]: the tokens on the
 * map, plus the Baltic port Areas S3-06 "Baltic focus" counts as if they had one.
 * The chart and the `botClaim` command read this same list.
 * @returns {string[]}
 */
function battlegroundAreas(state) {
    const out = new Set((state.battleground || []).map(a => String(a).toUpperCase()));
    if (EURules.scenarioOf(state)?.rules?.balticFocus) {
        const zones = new Set((EURulesData.SCENARIO.BALTIC_SEAS || []).map(z => String(z).toUpperCase()));
        for (const a of EUGeography.snapshot(state).areas || []) {
            if ((a.ports || []).some(pn => { const port = EUGeography.port(pn, state); return port && (port.seas || []).some(z => zones.has(String(z).toUpperCase())); })) out.add(String(a.name).toUpperCase());
        }
    }
    return [...out];
}

EUBot.battlegroundAreas = battlegroundAreas;
EUBot.isOpponent = isOpponent;
EUBot.realmsOfArea = realmsOfArea;
EUBot.preferOpponent = preferOpponent;

/** The nearest Area of another Realm that touches one of the bot's own. */

/**
 * One step of the Army toward the Enemy: the next Area on the shortest walk over
 * the bot's own land. The page says "Move Army to Enemy Area in range" and lets
 * the Army stand in any of its own Areas (p. 5), so a walk of several Areas is
 * several steps of the same chart — each one a `botMarch`.
 * @returns {{from:string, to:string, steps:number}|null}
 */
function marchToward(state, mat, army, targetAreas, myAreas) {
    if (!army) return null;
    const here = String(army.where).toUpperCase();
    const near = a => [].concat(state.adjacency && state.adjacency[a] ? state.adjacency[a] : [])
        .map(x => String(x).toUpperCase());
    const target = new Set(targetAreas);
    const own = new Set(myAreas);
    // Breadth-first from the Army's Area, over the enemy's Areas and the bot's own
    // — never through land of a third party: an Army crosses its own land first.
    const seen = new Set([here]);
    const queue = [[here]];
    while (queue.length) {
        const path = queue.shift();
        const at = path[path.length - 1];
        if (target.has(at) && at !== here) {
            const to = path[1];
            return to ? { from: army.where, to, steps: path.length - 1 } : null;
        }
        for (const next of near(at)) {
            if (seen.has(next)) continue;
            if (next === here) continue;
            if (!own.has(next) && !target.has(next)) continue;
            seen.add(next);
            queue.push(path.concat([next]));
        }
    }
    return null;
}

/**
 * One step of the bot's Turn, as a command the table accepts.
 * @param {any} state
 * @param {number} seat a seat whose mat carries `bot: true`
 * @returns {{cmd:any, action:string, why:string}|null} null when nothing legal is left
 */
EUBot.move = function move(state, seat) {
    const mat = state.mats[seat];
    if (!mat) return null;
    const battle = (state.battles || []).find(b => b.open && b.attacker === seat);
    if (battle) return { cmd: { t: 'fight', where: battle.where }, action: 'Battle', why: 'продолжается начатый бой' };
    // Passing is a Turn too, and the chart asks for it once the Event is taken and
    // the Power is gone. On the last Turn of the Round a Pass is refused by the
    // table; botPass closes that Turn itself (no reward, the printed ducats stay). The table's own `pass` already knows the printed answers,
    // and the last Turn of the Round is closed by an Action, never by a Pass — so
    // a bot with no Power left on that Turn scores instead (§4.2, node 8).
    const left = (mat.botPower || 0) - (mat.botSpent || 0);
    if (!mat.botChart && pickedEvent(state, mat) && left <= 0) {
        return { cmd: { t: 'botPass' }, action: 'Pass', why: 'сила кончилась, событие взято' };
    }
    // A chart a card opened is finished first: its remaining Questions come
    // before any new card, and its own END TURN closes it.
    if (mat.botChart === 'colonize') {
        const area = EUColonies.botColonyArea(state, mat);
        if (area && (mat.colonists || 0) >= EURulesData.BOT.COLONIZE_MIN) return { cmd: { t: 'colonize', area }, action: 'Colonize', why: 'связный щит и 2+ колониста' };
        mat.botChart = 'explore';
    }
    if (mat.botChart) {
        const admin = ['unrest', 'convert', 'focus', 'idea', 'spy', 'explore'].includes(mat.botChart);
        const step = mat.botChart === 'military' ? this.militaryPlan(state, seat)
            : mat.botChart === 'diplomacy' ? this.diploPlan(state, seat)
                : mat.botChart === 'papal' ? EUBotCuria.plan(state, seat)
                    : mat.botChart === 'naval' ? EUBotNaval.plan(state, seat)
                        : admin ? EUBotAdmin.plan(state, seat, mat.botChart)
                            : { step: 'end', why: 'такой схемы у бота нет: ' + mat.botChart };
        if (step.step === 'end') return { cmd: { t: 'botEndChart' }, action: 'EndChart', why: step.why };
        const cmd = mat.botChart === 'military' ? this.militaryMove(state, seat, step)
            : mat.botChart === 'diplomacy' ? this.diploMove(state, seat, step)
                : mat.botChart === 'naval' ? this.navalMove(state, seat, step)
                    : admin ? this.adminMove(state, seat, mat.botChart, step)
                        : this.curiaMove(state, seat, step);
        if (cmd) return cmd;
        return { cmd: { t: 'botEndChart' }, action: 'EndChart', why: step.why };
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
        case 'Colonize': {
            const area = EUColonies.botColonyArea(state, mat);
            if (area && (mat.colonists || 0) >= EURulesData.BOT.COLONIZE_MIN) return { cmd: { t: 'colonize', area }, action: plan.action, why: plan.why };
            mat.botChart = 'explore';
            return this.adminMove(state, seat, 'explore');
        }
        case 'Card': {
            const next = this.cardAction(state, seat, plan.card);
            // A chart this slice has is played as the card's own Action: the card
            // is paid first (it is one Turn), then the Action inside the Turn —
            // which is why `move` answers with two commands in a row for it.
            return { cmd: { t: 'botCard', id: plan.id }, action: next.action, why: next.why };
        }
        // The Military chart (p. 10). Every step of it is a command of the table:
        // a Claim, a War, a recruit, a march, a Siege.
        case 'Military':
            return this.militaryMove(state, seat, plan);
        // The Diplomacy chart (p. 11), one step at a time, like the Military one.
        case 'Diplomacy':
            return this.diploMove(state, seat, this.diploPlan(state, seat));
        // The Papal Curia chart (p. 12), one step at a time.
        case 'Papal Curia':
            return this.curiaMove(state, seat, EUBotCuria.plan(state, seat));
        // The Naval chart (p. 12), one step at a time. Its first Question is
        // answered by the board, so a Bot whose card says Naval always has a
        // command: a place for a Ship, a Pirate hunt, or the Trade it reads.
        case 'Naval':
            return this.navalMove(state, seat, EUBotNaval.plan(state, seat));
        // The five administrative charts of pages 13-14, walked the same way. The
        // card that names them opens the page and stays on the mat while it runs.
        case 'Unrest':
        case 'Convert':
        case 'Focus':
        case 'Idea':
        case 'Spy':
        case 'Explore': {
            const which = plan.action.toLowerCase();
            if (this.CHART_LATER[plan.action] || this.NOT_IN_BUILD[plan.action]) {
                return { cmd: { t: 'botAction', action: plan.action }, action: plan.action, why: plan.why };
            }
            mat.botChartCard = { id: plan.card ? plan.card.id : null,
                action: plan.card ? (plan.card.first || plan.card.second || plan.card.war || '') : '',
                paid: plan.card ? (plan.card.power | 0) : 0 };
            if (which === 'explore' || which === 'spy') {
                // A page whose first Question is a fact of the board (Explore's
                // Claims, Spy's Wars) takes its Turn directly.
                const cmd = this.adminMove(state, seat, which);
                return cmd || { cmd: { t: 'botEndChart' }, action: 'EndChart', why: plan.why };
            }
            // The other four are opened by their card, and the card's own Turn
            // pays for them: the chart then runs inside that Turn.
            const card = plan.card || null;
            if (!card) return { cmd: { t: 'botEndChart' }, action: 'EndChart', why: plan.why };
            mat.botChart = which;
            mat.botRoll = null;
            return { cmd: { t: 'botCard', id: card.id }, action: plan.action, why: plan.why };
        }
        default:
            return null;
    }
};

/**
 * Turn one step of the Military chart into the command the table accepts. The
 * chart's own numbers are paid from data, and a step the table refuses is not a
 * step: `move` returns null and `botTurn` writes the refusal into the journal.
 * @returns {{cmd:any, action:string, why:string}|null}
 */
EUBot.militaryMove = function militaryMove(state, seat, plan) {
    const mat = state.mats[seat];
    if (!mat) return null;
    const step = plan || this.militaryPlan(state, seat);
    switch (step.step) {
        case 'raid':
            return { cmd: { t: 'botRaid' }, action: 'Military', why: step.why };
        case 'cleanseHeresy':
            return { cmd: { t: 'botCleanseHeresy' }, action: 'Military', why: step.why };
        case 'declareWar':
            return { cmd: { t: 'botDeclareWar', realm: step.realm, cost: step.cost },
                action: 'Military', why: step.why };
        case 'claim':
            // "Place a [Claim] in the Area" — a token step of the table's own.
            return { cmd: { t: 'botClaim', area: step.target, realm: step.realm, ...(step.battleground ? { battleground: true } : {}) },
                action: 'Military', why: step.why };
        case 'crusade':
            // Node 22's Yes answer: the same §19.3 Call Crusade the Papal Curia
            // page uses (node 3), reached here because the Military chart was
            // already looking at this Muslim Realm as its target. `realm` asks
            // `papalAction` for the free Declare War against it too — the same
            // 1 Prestige / 2 Mercenary Infantry the printed numbers on this node
            // match exactly, so one command does what the two sentences print.
            return { cmd: { t: 'papalAction', action: 'crusade', area: step.target, realm: step.realm },
                action: 'Military', why: step.why };
        case 'recruitArmy':
            return { cmd: { t: 'botRecruit', count: step.count, cost: step.cost || 0, where: mat.capital },
                action: 'Military', why: step.why };
        case 'move':
            return { cmd: { t: 'botMarch', from: step.from, to: step.to, place: !!step.place },
                action: 'Military', why: step.why };
        case 'siege':
            return { cmd: { t: 'botSiege' }, action: 'Siege', why: step.why };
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
/**
 * The name of a chart as the booklet prints it -> the row of PAGE it is printed
 * on. One table, because "Papal Curia" is two words in the deck and one row in
 * the booklet, and a page number must never be typed twice.
 */
const CHART_PAGE = {
    military: 'MILITARY', diplomacy: 'DIPLOMACY', naval: 'NAVAL',
    unrest: 'UNREST', 'papal curia': 'PAPAL', papal: 'PAPAL', convert: 'CONVERT',
    focus: 'FOCUS', idea: 'IDEA', explore: 'EXPLORE', spy: 'SPY', colonize: 'COLONIZE',
    event: 'EVENT', defend: 'DEFEND', siege: 'SIEGE',
};

/** The printed page of a chart, by any of the names the deck and the plan use. */
EUBot.chartPage = function chartPage(chart) {
    const key = CHART_PAGE[String(chart || '').trim().toLowerCase()];
    return key ? PAGE[key] : null;
};

const chartLater = name => 'схема ' + name + ' (стр. ' + EUBot.chartPage(name)
    + ') — следующая веха порта; карта оплачена, ход закончен';

/** The Diplomacy chart (p. 11) of a seat, node by node. */
EUBot.diploPlan = function diploPlan(state, seat) {
    return EUBotDiplo.plan(state, seat);
};

/**
 * Turn one step of the Diplomacy chart into the command the table accepts. A step
 * the table refuses is not a step: `move` returns null and `botTurn` writes the
 * refusal into the journal, so a missing piece is named, never faked.
 * @returns {{cmd:any, action:string, why:string}|null}
 */
EUBot.diploMove = function diploMove(state, seat, plan) {
    const mat = state.mats[seat];
    const step = plan || (mat ? EUBotDiplo.plan(state, seat) : null);
    if (!step) return null;
    const why = step.why;
    const cmd = (() => {
        switch (step.step) {
            case 'influence':
                return { t: 'botInfluence', area: step.area, count: step.count,
                    fresh: !!step.fresh, reason: why };
            case 'alliance':
                return { t: 'botAlliance', realm: step.target, area: step.area };
            case 'marriage':
                return { t: 'botMarriage', realm: step.target };
            case 'annex':
                return { t: 'botAnnex', realm: step.target, tax: step.need };
            case 'covert':
                return { t: 'botCovert', target: step.target, area: step.area };
            // Node 11: "Spend 2 [Bot Power] to add 2 [Influence]" — one command,
            // because the page prints one step.
            case 'chartInfluence':
                return { t: 'botSpendInfluence', area: step.area, count: step.count,
                    cost: step.cost, reason: why };
            default:
                return null;
        }
    })();
    // The arrow of the step is what the chart stands on next Turn of this chart.
    if (cmd && mat) EUBotDiplo.advance(state, mat, step);
    return cmd ? { cmd, action: 'Diplomacy', why } : null;
};

/**
 * Turn one step of the Papal Curia chart into the command the table accepts.
 * The page's own escape — "Perform second Action on card instead" — is not a
 * command of the Curia chart: it hands the Turn back to the card, and the table
 * closes the chart with `botEndChart`.
 * @returns {{cmd:any, action:string, why:string}|null}
 */
EUBot.curiaMove = function curiaMove(state, seat, plan) {
    const step = plan || EUBotCuria.plan(state, seat);
    const why = step.why;
    switch (step.step) {
        case 'cardinal':
            // §19.1: a Cardinal is a cube on the Curia track, and the command that
            // places it names the Realm it belongs to.
            return { cmd: { t: 'cardinal', realm: state.mats[seat].id }, action: 'Papal Curia', why };
        case 'crusade':
            return { cmd: { t: 'papalAction', action: 'crusade', area: step.area,
                realm: step.realm || undefined }, action: 'Papal Curia', why };
        case 'excommunicate':
            return { cmd: { t: 'papalAction', action: 'excommunicate', realm: step.realm },
                action: 'Papal Curia', why };
        // "Perform second Action on card instead" — the printed escape of the
        // Papal Curia page. The card's second Action (if it prints one) is taken
        // by the table's own chart; with no second Action the Turn just ends.
        case 'secondAction':
            return null;
        default:
            return null;
    }
};

/**
 * Turn one step of the Naval chart into the command the table accepts. The page
 * places a Ship, hunts Pirates, reads a Trade Card, or hands the Turn to Explore;
 * every one of those is a command of `EURules` (`botNaval`), paid in Bot Power
 * where the page pays and ending the Turn where the page ends it.
 * @returns {{cmd:any, action:string, why:string}|null}
 */
EUBot.navalMove = function navalMove(state, seat, plan) {
    const step = plan || EUBotNaval.plan(state, seat);
    const why = step.why;
    // The arrow of the step is the node the chart stands on next: node 2 leads to
    // 4, node 4 to 5, and node 6 (which asks whether a Ship was placed) closes it.
    const mat = state.mats[seat];
    if (mat) EUBotNaval.advance(state, mat, step);
    switch (step.step) {
        case 'battle':
            // "Place Ship in such Sea Zone → NAVAL BATTLE": the Ship is one from
            // the map (the first the mat lists) and the Zone is the target.
            return { cmd: { t: 'botNaval', action: 'battle', zone: step.zone },
                action: 'Naval', why };
        case 'place':
            return { cmd: { t: 'botNaval', action: 'place', zone: step.zone },
                action: 'Naval', why };
        case 'pirates':
            return { cmd: { t: 'botNaval', action: 'pirates', node: step.node },
                action: 'Naval', why };
        case 'trade':
            return { cmd: { t: 'botNaval', action: 'trade' },
                action: 'Naval', why };
        case 'explore':
            // Same Turn, same paid Bot Card: continue at Explore node 1.
            return { cmd: { t: 'botNaval', action: 'explore' }, action: 'Naval', why };
        default:
            return null;
    }
};

// Every chart of the booklet is carried: the pages of 10-14 are walked by their
// own commands, and the Peace and Battle pages of 15-16 by `botPeace` and the
// Battle commands. The two tables stay because the screen reads them (a page that
// ever falls out of the build must still be named), and they are empty.
EUBot.CHART_LATER = {};
EUBot.NOT_IN_BUILD = {};

/**
 * Turn one step of an administrative chart (Unrest, Convert, Focus, Idea, Spy,
 * Explore — pages 13-14) into the command the table accepts. A step the table
 * refuses is not a step: `move` returns null and `botTurn` writes the refusal into
 * the journal, so a missing piece is named, never faked.
 * @returns {{cmd:any, action:string, why:string}|null}
 */
EUBot.adminMove = function adminMove(state, seat, chart, plan) {
    const mat = state.mats[seat];
    if (!mat) return null;
    const which = String(chart || '').toLowerCase();
    const step = plan || EUBotAdmin.plan(state, seat, which);
    if (!step) return null;
    const why = step.why;
    const cmd = (() => {
        switch (step.step) {
            case 'placeCube':
                return { t: 'botFocus', focus: step.focus, amount: step.amount || 1 };
            case 'scoreFocus':
                return { t: 'botScoreFocus', focus: step.focus, milestone: step.milestone || undefined };
            case 'clearUnrest':
                return { t: 'botClearUnrest', areas: step.areas || [] };
            case 'placeCore':
                return { t: 'botCore', area: step.area };
            case 'swapCore':
                return { t: 'botCore', area: step.place, remove: step.remove };
            case 'convertArea':
                return { t: 'botConvert', area: step.area };
            case 'changeReligion':
                return { t: 'botStateReligion', religion: step.religion };
            case 'research':
                return { t: 'botResearch', idea: step.idea };
            case 'quest':
                return { t: 'botExplore', action: 'quest' };
            case 'rollExplore':
                return { t: 'botExplore', action: 'roll' };
            case 'colonize':
                return { t: 'colonize', area: step.area };
            case 'sail': {
                // The page says "Place Ship in such a Sea Zone" — the naval command
                // places it, and a Battle the Zone holds is the table's own.
                const zone = step.zone || step.to;
                return { t: 'botExplore', action: 'sail', ship: { to: zone, explore: !!step.explore } };
            }
            case 'claim':
                return { t: 'botExplore', action: 'claim', area: step.area || undefined };
            case 'hazard':
                return { t: 'botExplore', action: 'hazard' };
            case 'gain':
                return { t: 'botExplore', action: 'gain' };
            case 'close':
                return { t: 'botExplore', action: 'close' };
            case 'spyUnrest':
                return { t: 'botSpy', target: step.target, area: Array.isArray(step.areas) ? step.areas : step.areas ? [step.areas] : [] };
            case 'spyRoll':
                return { t: 'botSpy', target: step.target, roll: true };
            case 'military':
                // The Spy chart's Yes: "At War with NPR → MILITARY" — the page
                // hands the Turn to the Military chart, which the card opens.
                mat.botChart = 'military';
                mat.botRoll = null;
                return this.militaryMove(state, seat)?.cmd || { t: 'botEndChart' };
            default:
                return null;
        }
    })();
    // The arrow of the step is the node the chart stands on next.
    if (cmd && EUBotAdmin.N[which.toUpperCase()]) EUBotAdmin.advance(state, mat, which, step);
    return cmd ? { cmd, action: EUBot.PAGE_NAME[which] || which, why } : null;
};

/** The printed name of each chart page, for a log line. */
EUBot.PAGE_NAME = {
    unrest: 'Unrest', convert: 'Convert', focus: 'Focus', idea: 'Idea', spy: 'Spy', explore: 'Explore',
};

