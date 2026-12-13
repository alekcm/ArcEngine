// FSTeams.js — the teams of a party, as one object.
//
// The printed game is a free-for-all: every other player is a foe and a player
// wins alone. The team game (2 against 2, docs/forbidden-stars/18-team-play.md)
// seats four players as two teams of two, and only a few questions change:
// «is that player my foe?», «whose objective tokens may I collect?», «who has
// won?» and «who is still in the game?». Each of them is asked here, so a state
// without teams answers exactly as it always did — every player is a team of one.
//
// The state keeps one field, `state.teams`: the team (0 or 1) of every seat,
// `[0, 1, 0, 1]`. The seats alternate between the teams like the players around
// a table, so the turn passes from one team to the other. A free-for-all state
// has no such field; the lobby of the LAN server writes it when the host starts
// a team party.

class Teams {
    /** @param {any} state the game state (or a view of it); the field lives on it */
    constructor(state) {
        this.state = state || {};
    }

    /**
     * The teams of a state. A missing state is a free-for-all too, so a panel
     * that has no state yet may ask without a guard.
     * @param {any} state
     * @returns {Teams}
     */
    static of(state) {
        if (!state) return new Teams(null);
        let teams = Teams.cache.get(state);
        if (!teams) {
            teams = new Teams(state);
            Teams.cache.set(state, teams);
        }
        return teams;
    }

    // --- the lobby: picks and the table ---------------------------------------

    /**
     * Is this a legal split of `count` players into two teams of two?
     * @param {any} teams the team of every player: an array of 0 and 1
     * @param {number} count how many players sit at the table
     */
    static valid(teams, count) {
        if (!Array.isArray(teams) || count !== FS_RULES_CONFIG.TEAM_PLAYERS || teams.length !== count) return false;
        const sizes = [0, 0];
        for (const team of teams) {
            if (team !== 0 && team !== 1) return false;
            sizes[team]++;
        }
        return sizes[0] === count / 2 && sizes[1] === count / 2;
    }

    /**
     * The table order of a lobby: the teams take turns (A, B, A, B), each team in
     * the order its players joined. The result is the lobby index of the player
     * who takes each seat; null when the picks are not two and two.
     * @param {number[]} picks the team (0 or 1) each lobby player chose, in lobby order
     * @returns {number[] | null}
     */
    static seatOrder(picks) {
        if (!Teams.valid(picks, picks ? picks.length : 0)) return null;
        /** @type {number[][]} */
        const sides = [[], []];
        picks.forEach((team, index) => sides[team].push(index));
        const order = [];
        for (let i = 0; i < sides[0].length; i++) order.push(sides[0][i], sides[1][i]);
        return order;
    }

    /** The team of every seat once the lobby is seated by `seatOrder`: [0, 1, 0, 1]. */
    static tableTeams() {
        const out = [];
        for (let seat = 0; seat < FS_RULES_CONFIG.TEAM_PLAYERS; seat++) out.push(seat % 2);
        return out;
    }

    /** The letter a team is called by: «А» and «Б». */
    static letter(team) {
        return Teams.LETTERS[team] || '?';
    }

    /**
     * «Команда А» — the name of a team for the lobby, the panel and the log.
     * @param {number} team
     * @param {boolean} [inline] mid-sentence: «команда А»
     */
    static label(team, inline = false) {
        return (inline ? 'команда ' : 'Команда ') + Teams.letter(team);
    }

    // --- the party ------------------------------------------------------------

    /**
     * Seat the teams of a new party. The only writer of `state.teams`: a split
     * that is not two and two leaves the party a free-for-all.
     * @param {any} teams the team (0 or 1) of every seat
     * @returns {boolean} was the party made a team party
     */
    assign(teams) {
        const count = Array.isArray(this.state.players) ? this.state.players.length : 0;
        if (!Teams.valid(teams, count)) return false;
        this.state.teams = teams.slice();
        return true;
    }

    /** The team of every seat, or null in a free-for-all. */
    get list() {
        const list = this.state.teams;
        return Array.isArray(list) ? list : null;
    }

    /** Is this a team party? */
    get active() {
        return !!this.list;
    }

    /** The team (0 or 1) of a seat; null in a free-for-all. */
    teamOf(seat) {
        const list = this.list;
        return list && list[seat] !== undefined ? list[seat] : null;
    }

    /** Are the two seats one player or two players of one team? */
    sameTeam(a, b) {
        if (a === b) return true;
        const list = this.list;
        return !!list && list[a] !== undefined && list[a] === list[b];
    }

    /** Is the other seat a foe — somebody the seat may fight, strike and target? */
    isFoe(a, b) {
        return !this.sameTeam(a, b);
    }

    /** Every seat of the party, in the order of the table. */
    seats() {
        const players = this.state.players;
        return Array.isArray(players) ? players.map((p, index) => (p && p.seat !== undefined ? p.seat : index)) : [];
    }

    /** The team of the seat with the seat itself — a team of one in a free-for-all. */
    members(seat) {
        const list = this.list;
        if (!list || list[seat] === undefined) return [seat];
        return this.seats().filter(s => list[s] === list[seat]);
    }

    /** The teammates of the seat; nobody in a free-for-all. */
    mates(seat) {
        return this.members(seat).filter(s => s !== seat);
    }

    /** The seats the seat may fight: everybody who is not on his team. */
    foes(seat) {
        return this.seats().filter(s => this.isFoe(seat, s));
    }

    /**
     * The foe a card means by «the opponent» when it names none. A team party:
     * the first foe, never the teammate. The free-for-all keeps its answer of the
     * printed duel — the other seat of the first two; nobody when there is none.
     * @param {number} seat
     * @returns {number | null}
     */
    opponentOf(seat) {
        if (this.active) {
            const foes = this.foes(seat);
            return foes.length ? foes[0] : null;
        }
        const players = this.state.players;
        return Array.isArray(players) && players[1 - seat] ? 1 - seat : null;
    }

    /** The two teams as lists of seats (every player alone in a free-for-all). */
    sides() {
        const list = this.list;
        if (!list) return this.seats().map(s => [s]);
        return [0, 1].map(team => this.seats().filter(s => list[s] === team));
    }

    /** «Команда А» for a seat of a team party; an empty line otherwise. */
    labelOf(seat) {
        const team = this.teamOf(seat);
        return team === null ? '' : Teams.label(team);
    }
}

/** The letters of the two teams. */
Teams.LETTERS = ['А', 'Б'];

/**
 * One Teams per state, like one board and one outcome.
 * @type {WeakMap<any, Teams>}
 */
Teams.cache = new WeakMap();
