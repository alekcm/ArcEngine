// FSGameOutcome.js — the end of a game, as one object.
//
// «The game ends when a player collects enough objectives, when only one player
// is left, or when the last round is over.» The rules wrote that end in three
// places of the refresh phase, each with its own three fields (`state.over`,
// `state.winner`, `state.shared`) and each with its own sentence for the log;
// the panel and the board then asked the same three fields to know whether the
// game goes on and who won.
//
// One question now: `GameOutcome.of(state).over`, `.winner`, `.winnerSeat`,
// `.tied`, and the two ways a game ends — `declare({ winner, shared })` and
// `byElimination(seat)`. The lines the log and the panel print come from here
// too: a name is the only thing the caller has to bring.
//
// The team game (FSTeams.js) is one more kind of end: a TEAM wins —
// `declare({ winner, team })`, `.team`, both players are the victors — or the
// teams draw (`shared` lists the seats of the tied teams, `.tied` is true).

class GameOutcome {
    /** @param {any} state the game state (the fields live on it) */
    constructor(state) {
        this.state = state || {};
    }

    /** The end of a game; null when there is no state at all. */
    static of(state) {
        if (!state) return null;
        let outcome = GameOutcome.cache.get(state);
        if (!outcome) {
            outcome = new GameOutcome(state);
            GameOutcome.cache.set(state, outcome);
        }
        return outcome;
    }

    /** Is the game over? */
    get over() {
        return !!this.state.over;
    }

    /** The game is over. */
    end() {
        this.state.over = true;
        return this;
    }

    /** The seat that won, or null when nobody did (all players are out). */
    get winner() {
        return this.state.winner === undefined ? null : this.state.winner;
    }

    /** The team that won a team game; null in a free-for-all, in a draw and while the game is on. */
    get team() {
        const team = this.state.winnerTeam;
        return team === undefined ? null : team;
    }

    /** Is this seat the winner — or, in a team game, a player of the winning team? */
    isWinner(seat) {
        if (this.winner !== null && this.winner === seat) return true;
        return this.team !== null && Teams.of(this.state).teamOf(seat) === this.team;
    }

    /** The seats that share the victory; empty when the victory is not shared. */
    get shared() {
        return Array.isArray(this.state.shared) ? this.state.shared : [];
    }

    /** Is the victory shared by more than one player? */
    get tied() {
        return this.shared.length > 1;
    }

    /** Does this seat take part in the victory? */
    shares(seat) {
        return this.tied ? this.shared.includes(seat) : this.isWinner(seat);
    }

    /** The game is won: the objectives are collected or the round ran out. */
    declare(won) {
        this.state.over = true;
        this.state.winner = won && won.winner !== undefined ? won.winner : null;
        this.state.shared = won && won.shared && won.shared.length > 1 ? won.shared.slice() : undefined;
        if (!this.state.shared) delete this.state.shared;
        // A team game is won by a team, not by the seat that stands for it.
        if (won && won.team !== undefined && won.team !== null) this.state.winnerTeam = won.team;
        else delete this.state.winnerTeam;
        return this;
    }

    /** Only one player is left on the map: he wins, or nobody does. */
    byElimination(seat) {
        return this.declare({ winner: seat === undefined ? null : seat });
    }

    /** The last round is over: the leader wins, or the victory is shared. */
    byRound(seat, shared) {
        return this.declare({ winner: seat, shared });
    }

    /** The seats of the victory, winner first: both players of a winning team. */
    victors() {
        if (this.tied) return this.shared.slice();
        if (this.winner === null) return [];
        return this.team !== null ? Teams.of(this.state).members(this.winner) : [this.winner];
    }

    /**
     * «Побеждает: X» or «Победа делится: X и Y»; empty while the game is on. A
     * team game says «Побеждает команда А — X и Y» or «Ничья: команда А и команда Б».
     */
    headline(nameOf) {
        if (!this.over) return '';
        const name = seat => (nameOf ? nameOf(seat) : String(seat));
        const teams = Teams.of(this.state);
        if (this.tied && teams.active) {
            const sides = [...new Set(this.shared.map(seat => teams.teamOf(seat)))].sort();
            return 'Ничья: ' + sides.map(team => Teams.label(team, true)).join(' и ');
        }
        if (this.tied) return 'Победа делится: ' + this.shared.map(name).join(' и ');
        if (this.team !== null) {
            return 'Побеждает ' + Teams.label(this.team, true) + ' — ' + this.victors().map(name).join(' и ');
        }
        return 'Побеждает: ' + (this.winner === null ? '—' : name(this.winner));
    }

    /** The chronicle of the end of the game. */
    note(why, nameOf) {
        const tail = why ? ': ' + why : '';
        if (this.tied) return 'Игра закончена вничью' + tail + '.';
        return 'Игра закончена. ' + this.headline(nameOf) + tail + '.';
    }
}

/** One outcome per state, like one result per game. */
GameOutcome.cache = new WeakMap();
