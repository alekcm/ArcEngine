// FSTeams.js — the teams of a party, as one object.
//
// The printed game is a free-for-all: every other player is a foe and a player
// wins alone. The team game (2 against 2, docs/forbidden-stars/18-team-play.md; the
// coalition on top of it, docs/forbidden-stars/19-coalition.md)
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
//
// The coalition (docs/forbidden-stars/19-coalition.md) is the same table with
// more teams: two to four teams of two players, `state.teams[seat] = seat mod N`,
// and one more field, `state.coalition = { map }`, that makes the two players of
// a team share their stock. The allies of both modes stand in one area and fight
// as one side, so "is this piece on my side?" is a question of the team, never of
// the seat — `sameTeam` and `key` answer it.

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
     * Is this a legal split of `count` players into teams? The 2×2 party seats
     * four players as two teams of two; the coalition seats 2·N players (N = 2…4)
     * as N teams of two, the teams numbered from 0 without a gap.
     * @param {any} teams the team of every player: an array of team numbers
     * @param {number} count how many players sit at the table
     * @param {boolean} [coalition] the coalition rules instead of the 2×2 ones
     */
    static valid(teams, count, coalition = false) {
        if (!Array.isArray(teams) || teams.length !== count) return false;
        const cfg = FS_RULES_CONFIG;
        const sides = coalition ? count / cfg.COALITION_TEAM_SIZE : 2;
        if (coalition) {
            if (!Number.isInteger(sides) || sides < cfg.COALITION_TEAMS_MIN || sides > cfg.COALITION_TEAMS_MAX) return false;
        } else if (count !== cfg.TEAM_PLAYERS) return false;
        const sizes = new Array(sides).fill(0);
        for (const team of teams) {
            if (!Number.isInteger(team) || team < 0 || team >= sides) return false;
            sizes[team]++;
        }
        return sizes.every(n => n === count / sides);
    }

    /**
     * The table order of a lobby: the teams take turns (A, B, A, B — or A, B, C,
     * A, B, C), each team in the order its players joined. The result is the
     * lobby index of the player who takes each seat; null when the picks are
     * not a legal split.
     * @param {number[]} picks the team each lobby player chose, in lobby order
     * @param {boolean} [coalition] the coalition split instead of the 2×2 one
     * @returns {number[] | null}
     */
    static seatOrder(picks, coalition = false) {
        if (!Teams.valid(picks, picks ? picks.length : 0, coalition)) return null;
        /** @type {number[][]} */
        const sides = [];
        picks.forEach((team, index) => { (sides[team] = sides[team] || []).push(index); });
        const order = [];
        const size = sides[0].length;
        for (let i = 0; i < size; i++) for (const side of sides) order.push(side[i]);
        return order;
    }

    /** The team of every seat once the lobby is seated by `seatOrder`: [0, 1, 0, 1] — seat mod the number of teams. */
    static tableTeams(count = FS_RULES_CONFIG.TEAM_PLAYERS, coalition = false) {
        const sides = coalition ? count / FS_RULES_CONFIG.COALITION_TEAM_SIZE : 2;
        const out = [];
        for (let seat = 0; seat < count; seat++) out.push(seat % sides);
        return out;
    }

    /** The symbol a team is called by: «α» and «β». */
    static letter(team) {
        return Teams.LETTERS[team] || '?';
    }

    /**
     * «Команда α» — the name of a team for the lobby, the panel and the log.
     * @param {number} team
     * @param {boolean} [inline] mid-sentence: «команда α»
     */
    static label(team, inline = false) {
        return (inline ? 'команда ' : 'Команда ') + Teams.letter(team);
    }

    // --- the party ------------------------------------------------------------

    /**
     * Seat the teams of a new party. The only writer of `state.teams` and
     * `state.coalition`: a split that is not legal leaves the party a
     * free-for-all.
     * @param {any} teams the team of every seat
     * @param {any} [coalition] `{ map: 1 | 2 }` for the coalition party
     * @returns {boolean} was the party made a team party
     */
    assign(teams, coalition) {
        const count = Array.isArray(this.state.players) ? this.state.players.length : 0;
        const mode = !!coalition;
        if (!Teams.valid(teams, count, mode)) return false;
        if (mode) this.state.coalition = { map: coalition.map === 2 ? 2 : 1 };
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

    /** Is this the coalition: the two players of a team share their stock and their orders? */
    get coalition() {
        return this.active && !!this.state.coalition;
    }

    /** The map of the coalition: 1 — three systems a team, 2 — four systems a team; null outside it. */
    get map() {
        return this.coalition ? (this.state.coalition.map === 2 ? 2 : 1) : null;
    }

    /** How many systems each team lays: three on map 1, four on map 2 (the two homes and the random ones). */
    get tilesPerTeam() {
        return FS_RULES_CONFIG.COALITION_TILES[this.map || 1];
    }

    /** Neutral tiles in the middle of the board: one on map 2 with two teams, none anywhere else. */
    get neutralTiles() {
        return this.map === 2 && this.count === 2 ? FS_RULES_CONFIG.COALITION_NEUTRAL_TILES : 0;
    }

    /**
     * The room of the board, in systems: `[short, long]`. A free-for-all and the 2×2 party
     * build it as wide as the party is big; map 1 of the coalition is `teams × 3`, map 2 is
     * 3×3, 3×4 or 4×4 by the number of teams.
     * @returns {number[]}
     */
    boardBox() {
        const players = Array.isArray(this.state.players) ? this.state.players.length : 0;
        if (!this.coalition) return [players, 3];
        if (this.map === 2) return FS_RULES_CONFIG.COALITION_BOX[this.count].slice();
        return [this.count, 3];
    }

    /**
     * How many tokens a team needs to win. The 2×2 party: eight of the common twelve.
     * Map 1: as many as there are teams. Map 2: three of four with two teams, else as many
     * as there are teams. A free-for-all keeps its own rule (as many as there are players).
     */
    objectivesNeeded() {
        if (!this.active) return this.seats().length;
        if (!this.coalition) return FS_RULES_CONFIG.TEAM_OBJECTIVES_NEEDED;
        return this.map === 2 && this.count === 2 ? FS_RULES_CONFIG.COALITION_CENTRE_NEEDED : this.count;
    }

    /**
     * The rows of the board that is built without a choice (the audit and the simulations):
     * how many systems lie in each. A free-for-all and the 2×2 party build it as wide as the
     * party is big; the coalition by its teams; map 2 is the whole box.
     * @returns {number[]}
     */
    layoutRows() {
        const cfg = FS_RULES_CONFIG;
        const players = Array.isArray(this.state.players) ? this.state.players.length : 0;
        if (this.coalition && this.map === 2) {
            const [rows, columns] = cfg.COALITION_BOX[this.count];
            return new Array(rows).fill(columns);
        }
        return (cfg.LAYOUTS[this.coalition ? this.count : players] || cfg.LAYOUTS[2]).slice();
    }

    /**
     * How many objective tokens each player of a team hands out to every other team: one of
     * his faction for a team of two to give two (map 1), two with the four tokens of map 2
     * for two teams.
     */
    tokensPerMember() {
        if (!this.coalition) return 0;
        const cfg = FS_RULES_CONFIG;
        const total = this.map === 2 && this.count === 2 ? cfg.COALITION_CENTRE_TOKENS : cfg.COALITION_TOKENS_PER_FOE;
        return total / cfg.COALITION_TEAM_SIZE;
    }

    /** The placement slot of a team-owned token. */
    teamTokenSlot(team) {
        return 't' + team;
    }

    /** The placement slot of a legacy seat-owned token. */
    tokenSlot(owner) {
        if (this.coalition) {
            const team = Number.isInteger(owner) ? this.teamOf(owner) : null;
            return team === null ? this.key(owner) : this.teamTokenSlot(team);
        }
        return 's' + owner;
    }

    /** The token's owner slot, without converting a team id back into a seat. */
    objectiveSlot(objective) {
        const team = this.objectiveTeam(objective);
        if (this.coalition && team !== null) return this.teamTokenSlot(team);
        if (Number.isInteger(objective && objective.seat)) return this.tokenSlot(objective.seat);
        const player = this.seats().find(seat => this.state.players[seat].faction === (objective || {}).faction);
        return this.tokenSlot(player);
    }

    /** How many warp storms the setup places: one for a player, in the coalition one for a team. */
    stormCount() {
        const players = Array.isArray(this.state.players) ? this.state.players.length : 0;
        return this.coalition ? this.count : players;
    }

    /** How many teams sit at the table: 0 in a free-for-all. */
    get count() {
        const list = this.list;
        return list ? Math.max(...list) + 1 : 0;
    }

    /**
     * Who stands on the same side: the key of a seat. Two pieces are allies when
     * their keys are equal — the team in a team party, the seat itself in a
     * free-for-all.
     * @param {number} seat
     */
    key(seat) {
        const list = this.list;
        return list && list[seat] !== undefined ? 't' + list[seat] : 's' + seat;
    }

    /** The team (0 or 1…) of a seat; null in a free-for-all. */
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

    /**
     * The seats that work together with this one: the two players of a coalition team, who
     * act under one another's orders and spend one stock; the seat alone anywhere else.
     * @param {number} seat
     */
    partners(seat) {
        return this.coalition ? this.members(seat) : [seat];
    }

    /**
     * The team that owns a coalition structure. Factories and bastions are team entities;
     * a shared city is too. Older saved states may still carry the placing seat, so those
     * are read as team-owned until the next structure mutation writes the canonical form.
     * @param {{ team?: number, seat?: number, type: string, shared?: boolean }} structure
     * @returns {number | null}
     */
    structureTeam(structure) {
        if (!this.coalition || !structure) return null;
        if (Number.isInteger(structure.team)) return structure.team;
        if (structure.type === 'factory' || structure.type === 'bastion'
            || (structure.type === 'city' && structure.shared)) {
            return Number.isInteger(structure.seat) ? this.teamOf(structure.seat) : null;
        }
        return null;
    }

    /** The team-side owner of a structure, including a legacy seat-owned structure. */
    structureSide(structure) {
        const team = this.structureTeam(structure);
        if (team !== null) return 't' + team;
        if (Number.isInteger(structure && structure.seat)) return this.key(structure.seat);
        return null;
    }

    /** Is this structure part of the seat's team, even if a city stays personal? */
    structureOnTeam(seat, structure) {
        return this.structureSide(structure) === this.key(seat);
    }

    /** Is this structure on the seat's fighting side? Allied personal structures still fight together. */
    structureOnSide(seat, structure) {
        return this.structureSeats(structure).some(owner => this.sameTeam(seat, owner));
    }

    /** Is a structure controlled by a foe of `seat`? */
    structureIsFoe(seat, structure) {
        const team = this.structureTeam(structure);
        if (team !== null) return this.teamOf(seat) !== team;
        return !Number.isInteger(structure && structure.seat) || this.isFoe(seat, structure.seat);
    }

    /** The members who stand here through a team-owned structure, or its personal owner. */
    structureSeats(structure) {
        const team = this.structureTeam(structure);
        if (team !== null) return (this.sides()[team] || []).slice();
        return Number.isInteger(structure && structure.seat) ? [structure.seat] : [];
    }

    /**
     * Does the team own this structure? In a coalition, factories and bastions are always
     * team-owned; only a personal city remains tied to its seat unless marked shared.
     * Legacy states with a seat on a shared structure are interpreted by team.
     * @param {number} seat @param {{ team?: number, seat?: number, type: string, shared?: boolean }} structure
     */
    shares(seat, structure) {
        if (!structure) return false;
        const team = this.structureTeam(structure);
        if (team !== null) return this.teamOf(seat) === team;
        return structure.seat === seat;
    }

    /** Change ownership to a team for common Coalition structures, otherwise to a seat. */
    setStructureOwner(structure, seat) {
        if (!structure) return structure;
        const team = this.coalition && (structure.type === 'factory' || structure.type === 'bastion'
            || (structure.type === 'city' && structure.shared)) ? this.teamOf(seat) : null;
        if (team !== null) {
            structure.team = team;
            delete structure.seat;
        } else {
            structure.seat = seat;
            delete structure.team;
        }
        if (!(structure.type === 'city' && structure.shared)) delete structure.shared;
        return structure;
    }

    /** A representative seat for rules or logs that still need an actor for a team structure. */
    structureOwnerSeat(structure) {
        if (Number.isInteger(structure && structure.seat)) return structure.seat;
        const team = this.structureTeam(structure);
        return team === null ? -1 : ((this.sides()[team] || [])[0] ?? -1);
    }

    /** Objective-token owner side. Coalition tokens store a team id, never a player seat. */
    objectiveTeam(objective) {
        if (!objective) return null;
        if (Number.isInteger(objective.team)) return objective.team;
        if (Number.isInteger(objective.seat)) return this.teamOf(objective.seat);
        const player = this.state.players && this.state.players.find(p => p.faction === objective.faction);
        return player ? this.teamOf(player.seat) : null;
    }

    /** Is this objective token owned by the seat's side? */
    ownsObjective(seat, objective) {
        const team = this.objectiveTeam(objective);
        if (team !== null) return this.teamOf(seat) === team;
        if (Number.isInteger(objective && objective.seat)) return objective.seat === seat;
        const player = this.state.players && this.state.players.find(p => p.faction === (objective || {}).faction);
        return !!player && player.seat === seat;
    }

    /** Does a foe own this objective token? */
    objectiveIsFoe(seat, objective) {
        if (this.active) {
            const team = this.objectiveTeam(objective);
            return team === null || this.teamOf(seat) !== team;
        }
        const owner = objective && Number.isInteger(objective.seat) ? objective.seat
            : ((this.state.players || []).find(p => p.faction === (objective || {}).faction) || {}).seat;
        return !Number.isInteger(owner) || owner !== seat;
    }

    /** A collected Coalition token belongs to the team, not to its collector seat. */
    objectiveCount(team) {
        const legacy = (this.sides()[team] || []).reduce((sum, seat) =>
            sum + ((this.state.players[seat] || {}).objectives || 0), 0);
        if (!this.coalition || !Array.isArray(this.state.teamObjectives)) return legacy;
        // Older saved games tracked the team's collected tokens on its players;
        // use that count until the shared counter catches up after a reload.
        return Math.max(this.state.teamObjectives[team] || 0, legacy);
    }

    addObjective(seat, n = 1) {
        const player = this.state.players && this.state.players[seat];
        if (!player) return false;
        const team = this.teamOf(seat);
        if (this.coalition) {
            if (!Number.isInteger(team)) return false;
            const total = this.objectiveCount(team) + n;
            if (!Array.isArray(this.state.teamObjectives)) this.state.teamObjectives = Array(this.count).fill(0);
            this.state.teamObjectives[team] = total;
            return true;
        }
        player.objectives = (player.objectives || 0) + n;
        return true;
    }

    /** The objective-token pool of a Coalition team. */
    objectivePool(seat) {
        if (!this.coalition) {
            const pool = (this.state.players[seat] || {}).objectivePool;
            return Array.isArray(pool) ? pool : [];
        }
        const team = this.teamOf(seat);
        const pool = ((this.state.teamObjectivePools || [])[team]);
        return Array.isArray(pool) ? pool : [];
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

    /** The teams as lists of seats (every player alone in a free-for-all). */
    sides() {
        const list = this.list;
        if (!list) return this.seats().map(s => [s]);
        return Array.from({ length: this.count }, (_, team) => this.seats().filter(s => list[s] === team));
    }

    /**
     * The first player of the seat's team: the member who is first in the circle
     * of the round, counted from the first-player token («первый в команде»).
     * The first player of a team changes every round with the token.
     * @param {number} seat
     */
    firstOf(seat) {
        const members = this.members(seat);
        if (members.length < 2) return seat;
        const circle = GamePhase.of(this.state).circle();
        // An eliminated teammate decides nothing and holds no event deck.
        const players = this.state.players || [];
        const alive = members.filter(s => players[s] && !players[s].eliminated);
        const able = alive.length ? alive : members;
        for (const s of circle) if (able.includes(s)) return s;
        return able[0];
    }

    /**
     * The seat whose record keeps what a team holds in common: the tiles it still has to lay
     * in the setup and the objective tokens it has to place. The seat itself outside the
     * coalition.
     * @param {number} seat
     */
    holder(seat) {
        return this.coalition ? this.keeper(seat) : seat;
    }

    /**
     * The first players of the teams in the order of the table, counted from the first-player
     * token: who lays a system first, who places a storm.
     * @returns {number[]}
     */
    firstPlayers() {
        const out = [];
        const seen = new Set();
        for (const seat of GamePhase.of(this.state).circle()) {
            const team = this.teamOf(seat);
            if (team === null || seen.has(team)) continue;
            seen.add(team);
            out.push(this.firstOf(seat));
        }
        return out;
    }

    /**
     * The coalition lays its systems like the players of the printed game, a team at a time:
     * the first player of the first team, the first player of the second, …, then the second
     * players, and so on, so a team's first system is laid by its first player, the second by
     * its second player, the third by the first again. One seat per system of every team.
     * @returns {number[]}
     */
    pickOrder() {
        if (!this.coalition) return [];
        const pairs = this.firstPlayers().map(first => [first, this.members(first).find(s => s !== first)]);
        const out = [];
        for (let i = 0; i < this.tilesPerTeam; i++) for (const pair of pairs) out.push(pair[i % 2]);
        return out;
    }

    /** The coalition places its storms by the first players of the teams, the last team first. */
    stormOrder() {
        return this.firstPlayers().reverse();
    }

    /**
     * The player whose event deck takes the order token the seat has put aside — the token of a
     * strategize order, or one laid there instead of being resolved. A coalition lays it on the
     * deck of the first player of the team; everybody else on his own.
     * @param {number} seat
     */
    deckOf(seat) {
        return this.coalition ? this.firstOf(seat) : seat;
    }

    /**
     * The seat that keeps the stock of the seat's team in the coalition: the
     * lowest seat of the team. The other player's record mirrors it, so any
     * reader of `players[seat].materiel` sees the common number.
     * @param {number} seat
     */
    keeper(seat) {
        return Math.min(...this.members(seat));
    }

    /** «Команда α» for a seat of a team party; an empty line otherwise. */
    labelOf(seat) {
        const team = this.teamOf(seat);
        return team === null ? '' : Teams.label(team);
    }
}

/** The symbols of the teams: alpha, beta, gamma, epsilon. */
Teams.LETTERS = ['α', 'β', 'γ', 'ε'];
/** The same four teams as the suffix of a style class: is-team-a … is-team-d. */
Teams.LETTERS_LATIN = ['a', 'b', 'c', 'd'];

/**
 * One Teams per state, like one board and one outcome.
 * @type {WeakMap<any, Teams>}
 */
Teams.cache = new WeakMap();
