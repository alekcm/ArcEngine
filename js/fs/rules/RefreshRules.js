// FSRulesRefresh.js — the refresh phase: the objectives, the materiel, the
// rally of the routed units, the event cards and the end of the round.

class RefreshRules {
    /** @param {any} engine the rules facade (FSRules.js) */
    constructor(engine) {
        this.engine = engine;
    }

    /** The tie-breaks of the rules: objectives, then friendly worlds, then units. */
    rank(state, p) {
        return {
            objectives: p.objectives || 0,
            worlds: this.engine.friendlyWorlds(state, p.seat),
            units: this.engine.unitsOf(state, p.seat),
        };
    }

    /** The better of two ranks: negative when `b` wins, positive when `a` does. */
    byRank(a, b) {
        return (b.objectives - a.objectives) || (b.worlds - a.worlds) || (b.units - a.units);
    }

    /** Is `b` exactly as good as `a` on every tie-break? (a shared victory) */
    sameRank(a, b) {
        return a.objectives === b.objectives && a.worlds === b.worlds && a.units === b.units;
    }

    /** The best players of a list, sorted — with every player who ties with the first. */
    standings(state, players) {
        const ranked = players
            .map(p => ({ p, rank: this.rank(state, p) }))
            .sort((a, b) => this.byRank(a.rank, b.rank));
        if (!ranked.length) return { best: null, shared: [] };
        const top = ranked[0];
        const shared = ranked.filter(x => this.sameRank(x.rank, top.rank)).map(x => x.p);
        return { best: top.p, shared };
    }

    objectiveWinners(state) {
        if (Teams.of(state).active) return this.teamObjectiveWinners(state);
        const needed = state.players.length;
        const alive = state.players.filter(p => !p.eliminated && p.objectives >= needed);
        if (!alive.length) return null;
        const { best, shared } = this.standings(state, alive);
        return { winner: best.seat, shared: shared.length > 1 ? shared.map(p => p.seat) : null };
    }

    // --- the team game: the same tie-breaks, summed over the two players -------

    /** The tie-breaks of a team: the tokens its players collected, their worlds and their units. */
    teamRank(state, seats) {
        const rank = { objectives: 0, worlds: 0, units: 0 };
        const teams = Teams.of(state);
        for (const seat of seats) {
            const mine = this.rank(state, state.players[seat]);
            if (!teams.coalition) rank.objectives += mine.objectives;
            rank.worlds += mine.worlds;
            rank.units += mine.units;
        }
        if (teams.coalition && seats.length) rank.objectives = teams.objectiveCount(teams.teamOf(seats[0]));
        return rank;
    }

    /**
     * The teams that are still in the game (a player of the team has a world),
     * best first: `{ seats, rank }`. The collected tokens of an eliminated
     * player stay with the team — the tokens are common.
     */
    teamStandings(state, wanted) {
        const sides = Teams.of(state).sides()
            .filter(seats => seats.some(seat => !state.players[seat].eliminated));
        return sides.map(seats => ({ seats, rank: this.teamRank(state, seats) }))
            .filter(side => !wanted || wanted(side))
            .sort((a, b) => this.byRank(a.rank, b.rank));
    }

    /**
     * What a ranked list of teams decides: one team wins, or — when the
     * leaders tie on every break — the teams share the victory (a draw).
     * @returns {any} the `declare` argument; null for an empty list
     */
    teamResult(state, ranked) {
        if (!ranked.length) return null;
        const leaders = ranked.filter(side => this.sameRank(side.rank, ranked[0].rank));
        if (leaders.length > 1) {
            const seats = [].concat(...leaders.map(side => side.seats)).sort((a, b) => a - b);
            return { winner: seats[0], shared: seats, draw: true };
        }
        return { winner: ranked[0].seats[0], team: Teams.of(state).teamOf(ranked[0].seats[0]) };
    }

    /** «Eight tokens»: the team that collected enough of the common tokens wins at once. */
    teamObjectiveWinners(state) {
        const needed = Teams.of(state).objectivesNeeded();
        return this.teamResult(state, this.teamStandings(state, side => side.rank.objectives >= needed));
    }

    /**
     * The game is won: the objectives are collected. Both moments of the
     * refresh phase (the first step and the end of the round) end the same way —
     * only at the first step the log says why the tokens were collected.
     */
    declareWin(state, won, byObjectives) {
        // The outcome of the game is one object: it writes the three fields and
        // says the same sentence the rules say.
        const outcome = GameOutcome.of(state).declare(won);
        const why = byObjectives ? 'цели собраны' : '';
        const nameOf = seat => (state.players[seat] ? state.players[seat].name : '—');
        if (Teams.of(state).active) {
            this.engine.log(state, -1, outcome.note(why, nameOf));
            return;
        }
        this.engine.log(state, -1, outcome.tied
            ? 'Игра закончена вничью' + (why ? ': ' + why : '') + '.'
            : 'Игра закончена. Побеждает ' + nameOf(outcome.winner) + (why ? ': ' + why : '') + '.');
    }

    // «…чтобы собрать маркер цели … в дружественном мире» («Триумфальный
    // отход»): the token leaves the board and lies on the sheet of its owner.
    // The refresh phase collects the tokens of the worlds a player controls —
    // a card that collects them earlier does the very same thing, so the rule
    // lives here, once, and the card only names the token.
    collectObjective(state, objectiveId, seat) {
        const at = (state.objectives || []).findIndex(o => o.id === objectiveId);
        if (at < 0) return false;
        const obj = state.objectives[at];
        const p = state.players[seat];
        if (!p) return false;
        state.objectives.splice(at, 1);
        Teams.of(state).addObjective(seat);
        const sys = this.engine.system(state, obj.system);
        const area = sys ? this.engine.area(sys, obj.area) : null;
        this.engine.log(state, seat, p.name + ' собирает маркер цели'
            + (area && area.world ? ' с мира ' + area.world.name : '') + '.');
        return true;
    }

    startRefresh(state) {
        GamePhase.of(state).start(GamePhase.REFRESH);
        this.engine.closeOrder(state);
        // A new round wipes the marks of the storms: every strip is bright again.
        for (const st of state.storms) st.moved = false;
        // 1. the objective tokens on friendly worlds
        // A collected token leaves the board: it lies on the faction sheet of its
        // owner and is never counted again (the rules, "Objective Tokens" —
        // "During step 1 of each Refresh Phase, each player collects each of his
        // faction's objective tokens that are on worlds he controls").
        const left = [];
        for (const obj of state.objectives) {
            // The owner takes his token on a world he holds alone; in a team
            // game his teammate does too — the tokens of a team are common.
            const p = this.engine.objectiveCollector(state, obj);
            if (!p) { left.push(obj); continue; }
            Teams.of(state).addObjective(p.seat);
            const owner = this.engine.objectiveOwnerSeat(state, obj);
            const name = (this.engine.area(this.engine.system(state, obj.system), obj.area).world || {}).name;
            if (Teams.of(state).coalition) {
                this.engine.log(state, p.seat, p.name + ' забирает жетон ' + Teams.label(Teams.of(state).objectiveTeam(obj))
                    + ' с мира ' + name + '.');
            } else {
                this.engine.log(state, p.seat, p.name + ' забрал цель' + (owner !== p.seat ? ' союзника ' + state.players[owner].name : '')
                    + ' с мира ' + name + '.');
            }
        }
        state.objectives = left;
        // «When a player has collected a number of his objective tokens equal to
        // or exceeding the number of players, the game ends and he wins the
        // game» — immediately at step 1; the materiel, the rally, the storms and
        // the event cards of this refresh never happen.
        const won = this.objectiveWinners(state);
        if (won) {
            this.declareWin(state, won, true);
            return;
        }
        // 2. the materiel
        for (const p of state.players) {
            const income = this.engine.materielIncome(state, p.seat);
            if (income > 0) {
                this.engine.player(state, p.seat).gainMateriel(income);
                this.engine.log(state, p.seat, p.name + ' получил материи: ' + income + '.');
            }
        }
        // 3. rally the routed units
        // The rally of the round: every unit stands up again — through the
        // same restore the cards use, so the round it fell in is cleared too.
        for (const u of state.units) this.engine.restoreUnit(state, u);
        // 4. the event cards and the warp storms
        // The first player may be out of the game: the events begin with the next one.
        const table = GamePhase.of(state);
        const opener = table.circle().find(seat => !state.players[seat].eliminated);
        table.turn = opener === undefined ? table.firstPlayer : opener;
        EventRound.of(state).begin();
        StormPhase.of(state).clearReaction();
        OrderScheme.of(state).reset();
        StormPhase.of(state).allowIcons();
        this.engine.log(state, -1, 'Фаза обновления: события и варп-штормы.');
        this.nextEventPlayer(state);
    }

    nextEventPlayer(state) {
        // The suppression belongs to the one event whose three cards were
        // revealed, not to the next player's event.
        StormPhase.of(state).allowIcons();
        if (!EventRound.of(state).pending) {
            // The end of the event phase: the capacity of every area is checked
            // again, and every player chooses his own excess troops.
            for (const p of state.players) this.engine.trimPlayer(state, p.seat);
            if (this.engine.trimQueue(state).any()) {
                // Capacity is settled before the round advances or a new
                // planning scheme can ask another question.
                state.eventTrimPending = true;
                return;
            }
            this.endRound(state);
            return;
        }
        const seat = GamePhase.of(state).turn;
        const p = state.players[seat];
        this.initializeEventDeck(state, seat);
        if (!p.decks.event.length && (p.eventDiscard || []).length) this.shuffleEventCards(state, seat);
        const drawn = [];
        for (let i = 0; i < p.eventTokens; i++) {
            const name = this.drawEventCard(state, seat);
            if (name) drawn.push(name);
        }
        const phase = EventPhase.of(state);
        phase.begin(seat, drawn);
        p.eventTokens = 0;
        if (!drawn.length) {
            // No token on the deck: the top card is revealed for the storm only.
            phase.revealTop(this.drawEventCard(state, seat));
        }
        // The next player plays the next event.
        GamePhase.of(state).nextTurn();
    }

    /** Keep an event out of the deck while its effect is still resolving. */
    holdEventCard(state, seat, name) {
        const p = state.players[seat];
        if (!name || !p) return false;
        this.initializeEventDeck(state, seat);
        p.decks.event = p.decks.event.filter(n => n !== name);
        const held = p.eventDiscard || (p.eventDiscard = []);
        if (!held.includes(name)) held.push(name);
        return true;
    }

    /** Discarded cards are immediately shuffled back (Rules Reference, Discarding Cards). */
    discardEventCard(state, seat, name) {
        const p = state.players[seat];
        if (!name || !p || (p.schemes || []).some(s => s.name === name)) return false;
        this.initializeEventDeck(state, seat);
        p.eventDiscard = (p.eventDiscard || []).filter(n => n !== name);
        if (!p.decks.event.includes(name)) p.decks.event.push(name);
        if (p.noEventShuffleRound !== GamePhase.of(state).round) p.decks.event = this.engine.shuffle(state, p.decks.event);
        return true;
    }

    /** Return the event held during its effect, then shuffle at the end of refresh. */
    shuffleEventCards(state, seat) {
        this.initializeEventDeck(state, seat);
        const p = state.players[seat];
        const inPlay = new Set((p.schemes || []).map(s => s.name));
        const cards = [...new Set(p.decks.event.concat(p.eventDiscard || []))]
            .filter(name => !inPlay.has(name));
        p.decks.event = p.noEventShuffleRound === GamePhase.of(state).round ? cards : this.engine.shuffle(state, cards);
        p.eventDiscard = [];
    }

    /** A tactic activated outside the refresh returns after it resolves. */
    returnActivatedEvent(state, seat, name) {
        this.discardEventCard(state, seat, name);
    }

    /** Install a drawn scheme and discard the plans it replaces. */
    keepEventScheme(state, seat, card) {
        const p = state.players[seat];
        const old = p.schemes || [];
        const keep = /не больше 2/i.test(card.text || '') ? old.slice(0, 1) : [];
        p.schemes = keep;
        for (const scheme of old) if (!keep.includes(scheme)) this.discardEventCard(state, seat, scheme.name);
        p.decks.event = p.decks.event.filter(name => name !== card.name);
        p.eventDiscard = (p.eventDiscard || []).filter(name => name !== card.name);
        const steps = FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: p.faction });
        const trig = steps.find(s => s.op === 'trigger');
        p.schemes.push({
            name: card.name, text: card.text || '',
            trigger: trig ? trig.trigger : null, steps: trig ? trig.steps : [],
            note: trig ? !!trig.note : true, defer: trig ? !!trig.defer : false,
            orderType: trig ? trig.orderType || null : null,
            insteadOfOrder: trig ? !!trig.insteadOfOrder : false,
            lastRound: trig ? !!trig.lastRound : false,
        });
        this.engine.log(state, seat, p.name + ' держит план «' + card.name + '».');
    }

    initializeEventDeck(state, seat) {
        const p = state.players[seat];
        // Old saves started with an empty, lazily created event deck. Initialize
        // those once; a genuinely exhausted deck must not invent cards.
        if (p.eventDeckInitialized) return;
        if (!p.decks.event.length) {
            const event = EventPhase.of(state);
            const held = event.isSeat(seat) ? event.drawn.concat(event.top ? [event.top] : []) : [];
            const unavailable = new Set((p.schemes || []).map(s => s.name)
                .concat(p.eventDiscard || [], p.eventHand || [], held));
            const cards = FS_CATALOG.eventCards(p.faction).map(c => c.name).filter(name => !unavailable.has(name));
            p.decks.event = p.noEventShuffleRound === GamePhase.of(state).round ? cards : this.engine.shuffle(state, cards);
        }
        p.eventDeckInitialized = true;
    }

    drawEventCard(state, seat) {
        this.initializeEventDeck(state, seat);
        return state.players[seat].decks.event.shift() || null;
    }

    cmdDrawEvent(state, seat, cmd) {
        if (!GamePhase.of(state).is(GamePhase.REFRESH)) return { ok: false, error: 'Сейчас не фаза обновления.' };
        const phase = EventPhase.of(state);
        if (!phase.isSeat(seat)) return { ok: false, error: 'Сейчас ход другого игрока.' };
        if (phase.chosen) return { ok: false, error: 'Карта уже выбрана.' };
        const name = cmd.card;
        if (!phase.drawn.includes(name)) return { ok: false, error: 'Такой карты нет на руке.' };
        phase.choose(name);
        const card = FS_CATALOG.card('events', state.players[seat].faction, name);
        phase.setCard(card);
        // The other drawn cards are discarded during substep a, before the
        // storm and before the chosen effect. Discarding shuffles immediately.
        for (const other of phase.drawn) if (other !== name) this.discardEventCard(state, seat, other);
        phase.record.othersDiscarded = true;
        this.engine.log(state, seat, state.players[seat].name + ' выбрал карту события «' + name + '».');
        return { ok: true };
    }

    cmdResolveEvent(state, seat, cmd) {
        if (!GamePhase.of(state).is(GamePhase.REFRESH)) return { ok: false, error: 'Сейчас не фаза обновления.' };
        const phase = EventPhase.of(state);
        if (!phase.isSeat(seat)) return { ok: false, error: 'Сейчас ход другого игрока.' };
        if (phase.drawn.length && !phase.chosen) return { ok: false, error: 'Сначала выберите карту события.' };
        // The storm movement of the card is not a choice — only its ability is.
        // «A player can choose not to resolve the ability on his chosen event
        // card, but must resolve the card's Warp Storm movement icon.»
        const canMove = StormPhase.of(state).iconsMove && this.engine.stormOptions(state, seat).length;
        if (canMove && !phase.stormMoved) {
            return { ok: false, error: 'Сначала сдвиньте варп-шторм по иконке карты.' };
        }
        const card = phase.card;
        // Older saves and test states can already have a chosen card without
        // having passed cmdDrawEvent. Discard their unchosen cards here once.
        if (!phase.record.othersDiscarded) {
            for (const other of phase.drawn) if (other !== phase.chosen) this.discardEventCard(state, seat, other);
        }
        if (card && card.type === 'scheme' && !cmd.skip) this.keepEventScheme(state, seat, card);
        else if (card && !cmd.skip) this.holdEventCard(state, seat, card.name);
        else if (card) this.discardEventCard(state, seat, card.name);
        if (!phase.drawn.length && phase.top) {
            // The card opened for the storm alone is never played.
            this.discardEventCard(state, seat, phase.top);
        }
        const p = state.players[seat];
        if (card) this.engine.log(state, seat, p.name + ' разыграл(а) карту «' + card.name + '».');
        phase.end();
        EventRound.of(state).played();
        // The text of the card is the rule: the engine performs it.
        if (card && card.type !== 'scheme' && !cmd.skip) {
            const steps = FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: state.players[seat].faction });
            // «Быстрый ответ» asks for a system first: the limited advance is
            // born only when that question is answered. The event phase must
            // wait until THEN — a premature nextEventPlayer() would already
            // draw the next player's card and corrupt the snapshot.
            if (steps.some(step => step && step.op === 'chooseSystem' && step.quickResponse)) {
                const quick = QuickResponse.of(state);
                quick.suspend().wait();
            }
            if (steps.length) {
                // The next player and the end of the round must wait for every
                // question of this tactic, even across a network reconnect.
                this.engine.runEffects(state, seat, steps, { kind: 'event', ctx: { afterEvent: true } });
                return { ok: true };
            }
        }
        this.shuffleEventCards(state, seat);
        this.nextEventPlayer(state);
        return { ok: true };
    }

    endRound(state) {
        // The end of the round: the first player token passes, the marker moves.
        GamePhase.of(state).passFirst();
        GamePhase.of(state).startRound(GamePhase.of(state).round + 1);
        for (const p of state.players) {
            p.placedTokens = 0;
            p.placedOf = {};
            // «В этой Фазе Планирования вы положите 5 жетонов приказов»
            // («Абсолютные полномочия»): the fifth token is of ONE round.
            p.extraOrderTokens = 0;
            p.planningPass = false;
            for (const u of p.upgrades) u.used = false;
        }
        for (const s of state.storms) s.moved = false;
        const teams = Teams.of(state);
        // The players without a friendly world are out of the game. A world,
        // not just an area: «a player is eliminated if he does not have any
        // friendly worlds» — a lone ship in a void holds no world, and the
        // player who holds only voids is still out.
        for (const p of state.players) {
            const has = this.engine.friendlyWorlds(state, p.seat) > 0;
            if (!has && !p.eliminated) {
                p.eliminated = true;
                this.engine.log(state, p.seat, p.name + ' выбывает: у него не осталось миров.');
                for (const u of state.units.filter(u => u.seat === p.seat)) this.engine.destroyUnit(state, u);
                for (const s of state.structures.filter(s => s.seat === p.seat
                    && (!teams.coalition || teams.structureTeam(s) === null))) this.engine.destroyStructure(state, s);
            }
        }
        // A common structure survives the elimination of one teammate, but
        // leaves play when the whole Coalition team is eliminated.
        if (teams.coalition) {
            for (const structure of state.structures.slice()) {
                const team = teams.structureTeam(structure);
                if (team === null) continue;
                const aliveMate = (teams.sides()[team] || []).some(seat => !state.players[seat].eliminated);
                if (!aliveMate) this.engine.destroyStructure(state, structure);
            }
        }
        const alive = state.players.filter(p => !p.eliminated);
        // The team game: the party is over when one team is left, whatever
        // number of its players are still in.
        if (Teams.of(state).active) {
            const sides = this.teamStandings(state);
            if (sides.length <= 1) {
                const won = this.teamResult(state, sides);
                const outcome = GameOutcome.of(state).declare(won || { winner: null });
                this.engine.log(state, -1, outcome.note('', seat => (state.players[seat] ? state.players[seat].name : '—')));
                return;
            }
        } else if (alive.length <= 1) {
            const outcome = GameOutcome.of(state).byElimination(alive.length ? alive[0].seat : null);
            const name = outcome.winner === null ? '—' : state.players[outcome.winner].name;
            this.engine.log(state, -1, 'Игра закончена. Побеждает ' + name + '.');
            return;
        }
        // The victory conditions: the objectives needed do not shrink when a
        // player is eliminated (the rules). The tie-breaks are the same as at
        // the first step of the refresh phase.
        const won = this.objectiveWinners(state);
        if (won) {
            this.declareWin(state, won, false);
            return;
        }
        const length = GamePhase.of(state).rounds;
        if (GamePhase.of(state).round > length) {
            // The tie-breaks of the rules: objectives, friendly worlds, units, and
            // only then a shared victory. The last round is the one the lobby
            // chose — eight in the printed game, fewer in a short party.
            if (Teams.of(state).active) {
                const outcome = GameOutcome.of(state).declare(this.teamResult(state, this.teamStandings(state)));
                this.engine.log(state, -1, 'Раунд ' + length + ' закончен. '
                    + outcome.headline(seat => (state.players[seat] ? state.players[seat].name : '—')) + '.');
                return;
            }
            const { best, shared } = this.standings(state, alive);
            GameOutcome.of(state).byRound(best.seat, shared.map(p => p.seat));
            if (shared.length > 1) {
                this.engine.log(state, -1, 'Раунд ' + length + ' закончен. Победа делится между '
                    + shared.map(p => p.name).join(' и ') + '.');
                return;
            }
            this.engine.log(state, -1, 'Раунд ' + length + ' закончен. Побеждает ' + best.name + '.');
            return;
        }
        GamePhase.of(state).start(GamePhase.PLANNING);
        // The first player may be out of the game: the planning starts with the
        // first player who still has tokens in hand.
        GamePhase.of(state).turn = GamePhase.of(state).opener(this.engine.nextPlanner);
        this.engine.log(state, -1, 'Раунд ' + GamePhase.of(state).round + ': фаза планирования.');
        this.offerPlanningSchemes(state, 0);
    }

    offerPlanningSchemes(state, index) {
        const circle = GamePhase.of(state).circle();
        for (let i = index || 0; i < circle.length; i++) {
            const seat = circle[i];
            if (state.players[seat].eliminated) continue;
            if (this.engine.maybeScheme(state, seat, 'planning', {
                kind: 'event', ctx: { resumePlanningSchemes: i + 1 },
            })) return;
        }
    }

}
