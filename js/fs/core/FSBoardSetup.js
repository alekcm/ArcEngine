// FSBoardSetup.js — the building of the galaxy map, as one object.
//
// The interactive setup walks the tile, initial-force, objective and storm
// stages. Blitz adds its hidden requisition draft before tiles, then reveals and
// resolves one requisition after each tile is placed. Each player acts in the
// setup's own turn order, not the round's planning order.
//
// One question now: `BoardSetup.of(state)` — the stage, the acting seat, the
// current tile, and the hand machine. The record remains plain JSON in
// `state.setup`, so views, the server and tests share the same state.

class BoardSetup {
    /** @param {any} state the game state (the record lives on it) */
    constructor(state) {
        this.state = state || {};
    }

    /** The setup of a game; null when there is no state at all. */
    static of(state) {
        if (!state) return null;
        let setup = BoardSetup.cache.get(state);
        if (!setup) {
            setup = new BoardSetup(state);
            BoardSetup.cache.set(state, setup);
        }
        return setup;
    }

    /** The stages of the board, in the order they are played. */
    static DRAFT_SUIT = 'draft-suit';
    static DRAFT_CARD = 'draft-card';
    static TILES = 'tile';
    static REQUISITION = 'requisition';
    static REQUISITION_EFFECT = 'requisition-effect';
    static FORCES = 'forces';
    static OBJECTIVES = 'objectives';
    static STORMS = 'storms';

    /** The record itself, or null when the board is already built. */
    get record() {
        return this.state.setup || null;
    }

    /** Is the board being built at all? */
    get active() {
        return !!this.state.setup;
    }

    /** The stage of the build: `tile`, `forces`, `objectives` or `storms`. */
    get stage() {
        const setup = this.record;
        return setup ? setup.stage : null;
    }

    /** Is the build at one of these stages? */
    is(...stages) {
        const here = this.stage;
        for (const s of stages) if (s === here) return true;
        return false;
    }

    setStage(stage) {
        if (this.record) this.record.stage = stage;
        return this;
    }

    /** The seat whose hand is played now: the build has its own order. */
    get turn() {
        const setup = this.record;
        return setup ? setup.turn : null;
    }

    /** Does this seat build now? */
    isTurn(seat) {
        return this.active && this.turn === seat;
    }

    /** The system the forces are placed in (or the one just placed). */
    get currentSystem() {
        const setup = this.record;
        return setup ? setup.currentSystem : null;
    }

    setCurrentSystem(systemId) {
        if (this.record) this.record.currentSystem = systemId === undefined ? null : systemId;
        return this;
    }

    /** The tiles in the hand of a seat — in the coalition the hand of his team. */
    hand(seat) {
        const setup = this.record;
        if (!setup || !setup.hands) return [];
        const holder = Teams.of(this.state).holder(seat);
        return setup.hands[holder] || (setup.hands[holder] = []);
    }

    /** How many tiles are still to be laid, both hands together. */
    get totalTiles() {
        const setup = this.record;
        return setup ? setup.totalTiles : 0;
    }

    get placedTotal() {
        const setup = this.record;
        return setup ? setup.placedTotal : 0;
    }

    /** A tile of a seat is on the board: the hand gives it away. */
    placeTile(seat, systemId, index) {
        const setup = this.record;
        if (!setup) return null;
        const hand = this.hand(seat);
        const [tile] = hand.splice(index, 1);
        if (setup.placedBySeat) setup.placedBySeat[seat] = (setup.placedBySeat[seat] || 0) + 1;
        setup.placedTotal = (setup.placedTotal || 0) + 1;
        setup.currentSystem = systemId === undefined ? null : systemId;
        setup.stage = BoardSetup.FORCES;
        // The forces of a system are placed by the player who laid it and, in the coalition,
        // then by his teammate: the system belongs to both.
        const mates = Teams.of(this.state).partners(seat).filter(s => s !== seat);
        setup.forcesBy = [seat].concat(mates);
        setup.forcesIndex = 0;
        return tile;
    }

    /** Who places the forces on the system: the one who laid it, then his teammate. */
    get forcesBy() {
        const setup = this.record;
        return (setup && setup.forcesBy) || [];
    }

    /** Is the player who is placing the forces now the last of those who may? */
    get lastForces() {
        const setup = this.record;
        return !setup || !setup.forcesBy || (setup.forcesIndex || 0) + 1 >= setup.forcesBy.length;
    }

    /** The teammate of the player who laid the system places his forces next. */
    passForces() {
        const setup = this.record;
        if (!setup || this.lastForces) return null;
        setup.forcesIndex = (setup.forcesIndex || 0) + 1;
        setup.turn = setup.forcesBy[setup.forcesIndex];
        return setup.turn;
    }

    /** The forces are placed: the one who laid the system places the objective tokens. */
    backToLayer() {
        const setup = this.record;
        if (setup && setup.forcesBy) setup.turn = setup.forcesBy[0];
        return this;
    }

    // --- the order of the players --------------------------------------------

    /** The order the board is built in. */
    get turnOrder() {
        const setup = this.record;
        return (setup && setup.turnOrder) || [];
    }

    /** Every tile of every hand is laid: the storms come next. */
    get tilesDone() {
        return this.placedTotal >= this.totalTiles;
    }

    /** The next player whose hand still has a tile — in the coalition the next one of its order of laying. */
    nextPlayer() {
        const setup = this.record;
        if (!setup) return null;
        if (Array.isArray(setup.pickSeq)) {
            setup.pickIndex = (setup.pickIndex || 0) + 1;
            if (setup.pickIndex >= setup.pickSeq.length) {
                this.startStorms();
                return null;
            }
            setup.turn = setup.pickSeq[setup.pickIndex];
            setup.stage = BoardSetup.TILES;
            setup.currentSystem = null;
            return setup.turn;
        }
        const order = this.turnOrder;
        if (!order.length) return null;
        let index = setup.turnIndex || 0;
        for (let step = 1; step <= order.length; step++) {
            const at = (index + step) % order.length;
            const next = order[at];
            if (!this.hand(next).length) continue;
            setup.turnIndex = at;
            setup.turn = next;
            setup.stage = BoardSetup.TILES;
            setup.currentSystem = null;
            return next;
        }
        this.startStorms();
        return null;
    }

    /** The drafting is over (or there was none): the first player lays the first system. */
    openTiles() {
        const setup = this.record;
        if (!setup) return null;
        setup.turnIndex = 0;
        setup.pickIndex = 0;
        setup.turn = Array.isArray(setup.pickSeq) && setup.pickSeq.length ? setup.pickSeq[0] : this.turnOrder[0];
        setup.stage = BoardSetup.TILES;
        return setup.turn;
    }

    /** Every system is laid: the storms come next; the coalition names who places them. */
    startStorms() {
        const setup = this.record;
        if (!setup) return this;
        setup.stage = BoardSetup.STORMS;
        setup.currentSystem = null;
        setup.stormsPlaced = 0;
        if (Array.isArray(setup.stormSeq) && setup.stormSeq.length) setup.turn = setup.stormSeq[0];
        return this;
    }

    /**
     * «в обратном порядке хода»: one storm is on the table, and the next one is
     * placed by the previous player of the build order. Returns that seat, or
     * null when every player has placed his storm.
     */
    nextStorm() {
        const setup = this.record;
        if (!setup) return null;
        setup.stormsPlaced = (setup.stormsPlaced || 0) + 1;
        if (setup.stormsPlaced >= Teams.of(this.state).stormCount()) return null;
        if (Array.isArray(setup.stormSeq) && setup.stormSeq.length) {
            setup.turn = setup.stormSeq[setup.stormsPlaced % setup.stormSeq.length];
            return setup.turn;
        }
        const order = this.turnOrder;
        if (!order.length) return null;
        const index = ((setup.turnIndex || 0) - 1 + order.length) % order.length;
        setup.turnIndex = index;
        setup.turn = order[index];
        return setup.turn;
    }

    /** How many storms are already on the edges. */
    get stormsPlaced() {
        const setup = this.record;
        return (setup && setup.stormsPlaced) || 0;
    }

    /** The board is built: the record goes away and the game begins. */
    finish() {
        this.state.setup = null;
        return this;
    }
}

/** One board setup per state, like one board per state. */
BoardSetup.cache = new WeakMap();
