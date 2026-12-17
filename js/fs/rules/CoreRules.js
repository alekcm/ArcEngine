// FSRulesCore.js — the shared ground of every rule: ids, the log, the data,
// the board, a player, the economy and the state a seat sees.
//
// The methods here are state-first, like every rule service: a function of the
// state, never a hidden field. The engine (FSRules.js) delegates to this class;
// a command calls this.engine.log(state, seat, text) and lands here.

class CoreRules {
    /** @param {any} engine the rules facade (FSRules.js) */
    constructor(engine) {
        this.engine = engine;
    }

    // The dice and the ids are one object (Chance): the rules only ask it.
    rng(state) {
        return Chance.of(state).float();
    }

    rand(state, n) {
        return Chance.of(state).below(n);
    }

    shuffle(state, arr) {
        return Chance.of(state).shuffle(arr);
    }

    uid(state, prefix) {
        return Chance.of(state).id(prefix);
    }

    log(state, seat, text) {
        GameLog.of(state).add(seat, text);
    }

    board(state) {
        return Board.of(state);
    }

    /**
     * The queue of the areas that wait for their owner's choice: the places that
     * are over capacity after an order. It owns the field of the queue.
     */
    trimQueue(state) {
        return TrimQueue.of(state);
    }

    player(state, seat) {
        return PlayerEntity.of(state, seat);
    }

    /**
     * The order that is being resolved, if it is the order of `seat` and of the
     * named kind. Null otherwise. Every command of an order starts with the same
     * three questions («есть ли приказ, того ли он вида, вашего ли он игрока»);
     * they are asked here, once.
     */
    orderOf(state, seat, kind) {
        const context = OrderContext.of(state.order);
        if (!context || !context.mine(seat, kind)) return null;
        return context.order;
    }

    /**
     * The order the seat works under, of the named kind: his own, and in the coalition the
     * order of his teammate too — an order acts on the whole team. Null otherwise.
     */
    orderFor(state, seat, kind) {
        const context = OrderContext.of(state.order);
        if (!context || !context.works(seat, kind)) return null;
        return context.order;
    }

    /**
     * The players whose «finish» moves the order on: in the coalition BOTH players of the
     * team — the owner of the token no longer ends its activation alone
     * (docs/forbidden-stars/19-coalition.md). A player who is out of the game presses
     * nothing, so he is not waited for. Every other order has its owner alone.
     * @param {any} state @param {any} order
     * @returns {number[]}
     */
    finishSeats(state, order) {
        const context = OrderContext.of(order);
        if (!context) return [];
        const seats = context.seats.filter(seat => !(state.players[seat] || {}).eliminated);
        return seats.length ? seats : [context.seat];
    }

    /**
     * One more «finish» press of this seat under the order. True when every player who
     * must press has pressed — the step or the order moves on. False: the press is
     * remembered and the order waits for the teammate. A press by a seat who is not
     * waited for changes nothing and completes nothing by itself.
     * @param {any} state @param {number} seat @param {any} order
     * @returns {boolean}
     */
    pressFinished(state, seat, order) {
        const context = OrderContext.of(order);
        if (!context || !context.acts(seat)) return false;
        context.pressFinished(seat);
        return this.finishSeats(state, order).every(s => context.finished(s));
    }

    faction(state, seat) {
        const p = state.players[seat];
        return FS_CATALOG.factionOfPlayer(p);
    }

    factionById(id) {
        return FS_CATALOG.faction(id);
    }

    normalizePalette(pal, fallback) {
        return FS_CATALOG.palette(pal, fallback);
    }

    /**
     * The seat that owns an objective token. Tokens are keyed by the owner's
     * seat, not by his faction: two players may well play the same faction,
     * and each of them needs his own tokens. A token recorded with the
     * faction only (older fixtures) belongs to the first player of that faction.
     */
    objectiveOwnerSeat(state, objective) {
        if (!objective) return -1;
        if (Number.isInteger(objective.seat) && state.players[objective.seat]) return objective.seat;
        const p = state.players.find(x => x.faction === objective.faction);
        return p ? p.seat : -1;
    }

    objectiveOwner(state, objective) {
        const seat = this.objectiveOwnerSeat(state, objective);
        return seat >= 0 ? state.players[seat] : null;
    }

    /**
     * The player who may collect an objective token: the owner — and, in a team
     * game, his teammate: the tokens of a team are common, whoever of the two
     * holds the world alone takes the token. Null while nobody of the team does.
     */
    objectiveCollector(state, objective) {
        const owner = this.objectiveOwnerSeat(state, objective);
        if (owner < 0) return null;
        for (const seat of Teams.of(state).members(owner)) {
            if (this.control(state, seat, objective.system, objective.area) === 'friendly') return state.players[seat];
        }
        return null;
    }

    /** The teams of a party: who is a foe, who is a teammate (every player alone in a free-for-all). */
    teams(state) {
        return Teams.of(state);
    }

    /**
     * The seat whose decision the game waits for right now: the excess of an
     * area, the question of an effect, the hits of an orbital strike, the step
     * of a combat, the placement of a tile, the event of the refresh or the
     * ordinary turn. The server drives the bots by it, a solo party shows this
     * chair, and the bot checks it before acting. Works on a view as well.
     */
    activeSeat(state) {
        if (!state) return 0;
        for (const p of state.players || []) {
            if (this.trimQueue(state).blocked(p.seat)) return p.seat;
        }
        const question = Question.of(state);
        if (question.waiting) return question.answerSeat;
        const strike = StrikeDamage.of(state);
        if (strike.pending && strike.seat !== null) return strike.seat;
        const c = state.combat;
        if (c) {
            const turn = CombatTurn.of(c);
            // The allies of a side name the fighter: the first player of a coalition
            // team, in a 2×2 party the first of them (the others may answer as well).
            if (turn.is('pick-fighter') && c.pick && c.pick.length) {
                const pick = c.pick[0];
                return pick.decider !== null ? pick.decider : pick.seats[0];
            }
            if (turn.is('retreat')) {
                const loser = CombatOutcome.of(c).loserSeat;
                return loser !== null ? loser : CombatSides.seatOf(c, 'defender');
            }
            const seat = CombatSides.seatOf(c, turn.side);
            // A card may hand the assignment of the hits to the other player.
            if (turn.damaging) return CombatHooks.of(c).assignSeat(seat);
            return seat;
        }
        const phase = GamePhase.of(state);
        const setup = BoardSetup.of(state);
        if (setup.active) return setup.turn;
        const event = EventPhase.of(state);
        if (phase.is(GamePhase.REFRESH) && event.current && event.seat !== null) return event.seat;
        return phase.turn;
    }

    /**
     * May this seat act right now? The active seat may; so may the side of a battle that
     * still owes its card while the cards are chosen: both players lay their card down at
     * the same time, in either order — and every player who may choose the units over the
     * capacity of an area (the allies who share it settle it between themselves). Works on
     * a view as well (a view keeps the flag that a card lies on the table, and the hand of
     * the viewer himself).
     * @param {any} state
     * @param {number} seat
     * @returns {boolean}
     */
    canAct(state, seat) {
        if (this.activeSeat(state) === seat) return true;
        if (this.trimQueue(state).blocked(seat)) return true;
        const c = state && state.combat;
        // A coalition order acts on the whole team: while nothing else is being decided, the
        // teammate of its owner moves, buys and chooses under it as well (the owner ends it).
        if (!c && state && state.order && !Question.of(state).waiting && this.teammateWorks(state, seat)) return true;
        if (c && CombatTurn.of(c).is('pick-fighter') && c.pick) {
            return c.pick.some(pick => this.engine.pickDeciders(pick).includes(seat));
        }
        if (!c || Question.of(state).waiting || !CombatTurn.of(c).choosing) return false;
        // Only the fighter lays the cards: his allies on the side watch.
        const side = CombatSides.isFighter(c, seat) ? CombatSides.sideOf(c, seat) : null;
        return !!side && this.engine.cardOwed(state, side);
    }

    /**
     * Does this seat work under the order of his teammate right now? Only in the coalition
     * and only in the steps both players of a team take part in: the march of the ships and
     * the armies — and the «finish» presses of the strike and corsair windows, where the
     * teammate's press is what ends the order — the purchases of a deploy order and of a
     * strategize order, and the prosperity and finish of a dominate order.
     * @param {any} state @param {number} seat
     */
    teammateWorks(state, seat) {
        const context = OrderContext.of(state.order);
        if (!context || context.isSeat(seat) || !context.acts(seat)) return false;
        const plan = PhasePlan.of(state.order);
        if (context.isKind('advance')) return plan.is('move', 'strike', 'corsair');
        if (context.isKind('deploy')) return !plan.is('guardDeploy', 'done');
        if (context.isKind('strategize')) return !plan.is('done');
        if (context.isKind('dominate')) return !plan.is('guardDeploy', 'done');
        return false;
    }

    /**
     * Every seat that may act right now, the active one first: the server lets a bot lay
     * its card down while a human is still choosing his.
     * @param {any} state
     * @returns {number[]}
     */
    actingSeats(state) {
        const out = [this.activeSeat(state)];
        for (const p of (state && state.players) || []) {
            if (!out.includes(p.seat) && this.canAct(state, p.seat)) out.push(p.seat);
        }
        return out;
    }

    /**
     * The seats a bot may move for right now, in the order they are asked: an acting seat played
     * by a bot that is allowed to decide. Two allies on one side of a battle agree on the
     * fighter, and the allies of an over-full area on the units that go, between themselves: a
     * bot decides for them only when no human stands among them. A bot that only works under
     * the order of its teammate comes first: the owner of the token ends the order, so the
     * helper must have had its say before. It answers `null` when it has nothing more to do.
     * @param {any} state
     * @param {(seat: number) => boolean} isBot is this seat played by a bot
     * @returns {number[]} empty: no bot has a move
     */
    botSeats(state, isBot) {
        const seats = this.actingSeats(state).filter(seat => isBot(seat)
            && this.engine.botMayPick(state, seat, isBot) && this.engine.botMayTrim(state, seat, isBot));
        const helpers = seats.filter(seat => this.teammateWorks(state, seat));
        return helpers.concat(seats.filter(seat => !helpers.includes(seat)));
    }

    /**
     * The seat a bot decides for right now: the first of `botSeats` that is not just a helper
     * working under the order of its teammate.
     * @param {any} state
     * @param {(seat: number) => boolean} isBot is this seat played by a bot
     * @returns {number | undefined} undefined: no bot has a move
     */
    botSeat(state, isBot) {
        return this.botSeats(state, isBot).find(seat => !this.teammateWorks(state, seat));
    }

    unitDef(state, seat, unitId) {
        const p = state.players[seat];
        return p ? FS_CATALOG.unit(p.faction, unitId) : null;
    }

    unitOf(state, unit) {
        return FS_CATALOG.unitOfUnit(unit);
    }

    system(state, id) {
        return this.board(state).system(id);
    }

    area(system, pos) {
        return system ? system.areas.find(a => a.pos === pos) : null;
    }

    areaIndex(pos) {
        return TileGeometry.index(pos);
    }

    /** Is there a structure of anybody on this world? */
    hasStructure(state, systemId, pos) {
        return this.board(state).hasStructure(systemId, pos);
    }

    unitsAt(state, systemId, pos) {
        return this.board(state).unitsAt(systemId, pos);
    }

    structuresAt(state, systemId, pos) {
        return this.board(state).structuresAt(systemId, pos);
    }

    capacity(state, systemId, pos, def) {
        return this.board(state).capacity(systemId, pos, def);
    }

    /** Remaining room under the five-unit Advance movement limit. */
    unitLimit(state, systemId, pos, seat) {
        return this.board(state).unitLimit(systemId, pos, seat);
    }

    hasRoom(state, systemId, pos, seat, n) {
        return this.board(state).hasRoom(systemId, pos, seat, n);
    }

    /**
     * The refusal of the hard limit, worded once. «Five» is the number of the
     * printed rules and the tests quote them; the count itself stays in the
     * config.
     */
    unitLimitText() {
        return 'В области не может стоять больше пяти отрядов.';
    }

    countFor(state, seat, kind) {
        const p = state.players[seat];
        if (!kind) return 0;
        if (kind === 'friendlyBastion') {
            return state.systems.reduce((sum, sys) => sum + sys.areas.filter(a => {
                if (this.control(state, seat, sys.id, a.pos) !== 'friendly') return false;
                // The bastions of a coalition are common: the one of the teammate counts too.
                return this.structuresAt(state, sys.id, a.pos).some(s => Teams.of(state).shares(seat, s) && s.type === 'bastion');
            }).length, 0);
        }
        if (kind === 'yourCity') {
            // The shared city of a coalition is the city of both players.
            return state.systems.reduce((sum, sys) => sum + sys.areas.filter(a =>
                this.structuresAt(state, sys.id, a.pos).some(s => Teams.of(state).shares(seat, s) && s.type === 'city')).length, 0);
        }
        if (kind === 'cultist') {
            const sys = OrderContext.of(state.order) ? OrderContext.of(state.order).system : null;
            return state.units.filter(u => u.seat === seat && (!sys || u.system === sys)
                && /культист/i.test((this.unitOf(state, u) || {}).name || '')).length;
        }
        if (kind === 'reinforcement') return this.engine.player(state, seat).assetCount('reinforcement');
        // «Враг» — тот, кто не в команде: союзник в системе не делает её смешанной.
        const teams = Teams.of(state);
        if (kind === 'mixedSystem') {
            return state.systems.filter(sys => {
                const mine = state.units.some(u => u.system === sys.id && u.seat === seat);
                const theirs = state.units.some(u => u.system === sys.id && teams.isFoe(seat, u.seat));
                return mine && theirs;
            }).length;
        }
        if (kind === 'noFoeSystem') {
            return state.systems.filter(sys => !state.units.some(u => u.system === sys.id && teams.isFoe(seat, u.seat))).length;
        }
        return 0;
    }

    control(state, seat, systemId, pos) {
        return this.board(state).control(seat, systemId, pos);
    }

    areaState(state, seat, systemId, pos) {
        return this.board(state).areaState(seat, systemId, pos);
    }

    warSeatsAt(state, systemId, pos) {
        return this.board(state).warSeatsAt(systemId, pos);
    }

    commandLevel(state, seat) {
        const p = this.player(state, seat);
        return p ? p.commandLevel() : 0;
    }

    materielIncome(state, seat) {
        return this.board(state).materielIncome(seat);
    }

    neighbors(state, systemId) {
        return this.board(state).neighbors(systemId);
    }

    sideBetween(state, aId, bId) {
        return this.board(state).sideBetween(aId, bId);
    }

    across(state, systemId, side) {
        return this.board(state).across(systemId, side);
    }

    stormOn(state, aId, bId) {
        return this.board(state).stormOn(aId, bId);
    }

    pathExists(state, seat, fromSystem, fromPos, toSystem, toPos, opts) {
        return this.board(state).pathExists(seat, fromSystem, fromPos, toSystem, toPos, opts);
    }

    areasAround(state, systemId, pos) {
        return this.board(state).areasAround(systemId, pos);
    }

    rotateArea(pos, turns) {
        return TileGeometry.rotate(pos, turns);
    }

    tileFaces(id) {
        return FS_CATALOG.tileFaces(id);
    }

    setupAdjacent(a, b) {
        return TileGeometry.cellsTouch(a, b);
    }

    structureStats(type) {
        return FS_CATALOG.structure(type);
    }

    assetName(asset) {
        return FS_ASSET_NAMES[asset] || asset;
    }

    /**
     * The ability of a faction as it is printed in the panel of the Dominate
     * order: «Название: текст». One place names it — the rule of the order and
     * the beginning of the phase both ask here.
     */
    factionAbilityText(state, seat) {
        const f = this.faction(state, seat);
        return f && f.ability ? f.ability.name + ': ' + f.ability.text : '';
    }

    friendlyWorlds(state, seat) {
        let n = 0;
        for (const sys of state.systems) {
            for (const area of sys.areas) {
                if (area.world && this.control(state, seat, sys.id, area.pos) === 'friendly') n++;
            }
        }
        return n;
    }

    unitsOf(state, seat) {
        return state.units.filter(u => u.seat === seat).length;
    }

    rollDice(state, n) {
        return Chance.of(state).roll(n);
    }

    view(state, seat) {
        const copy = JSON.parse(JSON.stringify(state));
        FS_WARP_STORMS.normalize(copy);
        // Only a player's own top order may be inspected. Other facedown
        // orders, even his own below the top, have no face in the LAN view.
        // The two players of a coalition team lay their orders together: they see the faces of
        // each other's tokens that lie on top.
        const partners = Teams.of(state).partners(seat);
        for (const sys of copy.systems || []) {
            const tokens = sys.tokens || [];
            tokens.forEach((token, index) => {
                if (!token.faceUp && !(partners.includes(token.seat) && index === tokens.length - 1)) delete token.order;
            });
        }
        // Older saved logs included the hidden type when placing an order.
        for (const entry of copy.log || []) {
            if (typeof entry.text === 'string') entry.text = entry.text
                .replace(/выложил приказ «[^»]+» в систему /, 'выложил закрытый приказ в систему ')
                .replace(/перекладывает приказ «[^»]+» из системы /, 'перекладывает закрытый приказ из системы ');
        }
        for (const p of copy.players) {
            // Totals by kind are useful for one's own hand, but would disclose
            // the other player's facedown orders.
            if (!partners.includes(p.seat)) delete p.placedOf;
            // Event cards and unrevealed Blitz requisitions are hands, not
            // public state. Keep only their counts for observers; the owner
            // still receives the exact cards needed to make a choice.
            p.eventHand = Array.isArray(p.eventHand) ? p.eventHand : [];
            p.eventHandCount = p.eventHand.length;
            p.requisitions = Array.isArray(p.requisitions) ? p.requisitions : [];
            p.requisitionCount = p.requisitions.length;
            if (p.seat !== seat) {
                delete p.eventHand;
                p.requisitions = [];
            }
            // Only the count leaves the server: the deck itself is known to all
            // players through decksCombatKnown below, and the rest is the pile
            // of a player. One loop, one shape.
            // The combat deck is counted WHOLE, the hand of a battle
            // included: the pile alone would tell how many cards are in hand.
            p.decks = {
                combat: FS_CARDS.combatDeck(this.engine, state, p.seat).whole().length,
                event: (p.decks.event || []).length,
                upgradeCombat: (p.decks.upgradeCombat || []).length,
                upgradeOrder: (p.decks.upgradeOrder || []).length,
            };
            p.objectivePool = p.objectivePool.length;
            p.supply = {
                units: p.supply.units,
                structures: p.supply.structures,
            };
        }
        // A player chooses one of the event cards he drew. Other players see the
        // chosen card (and a card opened only for storm movement), never the
        // unchosen cards in that player's draw. Keep only a count for the UI.
        if (copy.event && copy.event.seat !== seat) {
            copy.event.drawnCount = Array.isArray(copy.event.drawn) ? copy.event.drawn.length : 0;
            delete copy.event.drawn;
            if (!copy.event.chosen && !copy.event.top) delete copy.event.card;
        }
        // The cards of the combat: only the player sees his own hand. The card that
        // was chosen stays closed — the other side only knows that it is there.
        if (copy.combat) {
            // The hand of the copy is hidden from the other players, and the card
            // that lies face down is closed for everybody: one object knows what a
            // seat may see.
            CombatCards.of(copy.combat).hideFrom(seat);
        }
        // A private explanation (for example the face seen by «Обход») only
        // goes to the seat answering the question, not merely to the UI hidden
        // by CSS. The authoritative pending question remains untouched.
        if (copy.pending && copy.pending.question) {
            const answerSeat = copy.pending.answerSeat === undefined ? copy.pending.seat : copy.pending.answerSeat;
            if (answerSeat !== seat) delete copy.pending.question.privateText;
            // Cards from another player's hand are likewise not sent as options.
            if (copy.pending.question.kind === 'cards' && copy.pending.seat !== seat)
                copy.pending.question.options = [];
        }
        if (copy.setup) {
            const holder = Teams.of(state).holder(seat);
            copy.setup.hand = ((copy.setup.hands && copy.setup.hands[holder]) || copy.setup.hand || []).slice();
            delete copy.setup.hands;
            copy.setup.legalCells = copy.setup.stage === BoardSetup.TILES ? this.engine.setupLegalCells(copy) : [];
            copy.setup.objectiveOptions = [];
            if (copy.setup.stage === BoardSetup.OBJECTIVES && copy.setup.turn === seat) copy.setup.objectiveOptions = this.engine.setupObjectiveOptions(state);
            copy.setup.stormEdges = copy.setup.stage === BoardSetup.STORMS ? this.engine.setupStormEdges(state) : [];
            copy.setup.requisitionOptions = [];
            const pendingRequisition = copy.setup.pendingRequisition;
            if (copy.setup.stage === BoardSetup.REQUISITION_EFFECT && pendingRequisition && pendingRequisition.seat === seat) {
                copy.setup.requisitionOptions = this.engine.requisitionOptions(state, seat, pendingRequisition.card);
            }
            // Whether each of the player's own closed Requisitions can be
            // resolved right now. The cards are public knowledge to their owner
            // and the board is public to everybody, so this only saves him from
            // revealing a card that is bound to be discarded without effect.
            copy.setup.requisitionHints = [];
            if (copy.setup.stage === BoardSetup.REQUISITION && copy.setup.turn === seat) {
                for (const id of (state.players[seat].requisitions || [])) {
                    const requisition = FS_REQUISITIONS.card(id);
                    if (!requisition) continue;
                    copy.setup.requisitionHints.push({ card: id, resolvable: !!this.engine.requisitionCanResolve(state, seat, requisition) });
                }
            }
            if (copy.setup.blitzDraft) {
                const draft = copy.setup.blitzDraft;
                draft.cardHandCount = (draft.cardHand || []).length;
                if (draft.cardChooser !== seat) draft.cardHand = [];
            }
            copy.setup.myTurn = copy.setup.turn === seat;
        }
        // The combat deck is not hidden information: every player sees every
        // deck's contents (sorted names only — the draw order stays on the
        // server). The WHOLE deck: the cards of a battle's hand, table and
        // discard are part of it, so the list never says which cards are in
        // the hand and which stayed in the pile — that is hidden information.
        for (let i = 0; i < copy.players.length; i++) {
            const src = state.players[i];
            if (src && src.decks) {
                copy.players[i].decksCombatKnown = FS_CARDS.combatDeck(this.engine, state, i).whole().sort();
                copy.players[i].decksUpgradeCombatKnown = (src.decks.upgradeCombat || []).slice().sort();
                copy.players[i].decksUpgradeOrderKnown = (src.decks.upgradeOrder || []).slice().sort();
            }
        }
        Seat.of(copy).stateOf(seat);
        return copy;
    }


    /** @param {string} type @param {boolean} [shared] a shared city of the coalition */
    structureName(type, shared) {
        if (shared && type === 'city') return 'общий город';
        return { city: 'город', factory: 'фабрика', bastion: 'бастион' }[type] || type;
    }
}
