// EUView.js — what one seat is allowed to see.
//
// The server never sends the state itself. It sends view(state, seat): a fresh
// object built by an allowlist. Anything not mentioned here cannot leak, and a
// new state field without a decision here is a bug that tests/eu-guard.test.mjs
// reports (each field of EUState.SHAPE must be handled or explicitly 'hidden').
//
// The client is dumb on purpose: it draws this object. If a screen needs a
// number, the number appears HERE — screens never recompute rules.
/** @satisfies {Record<string, any>} */
const EUView = {
    /**
     * State fields nobody outside the server needs.
     * 'secret' fields (RNG, decks) stay in the process; 'seat' fields are sliced.
     */
    HIDDEN: ['v', 'seed', 'rng', 'decks'],

    /** Commands each role may send. EU_RULES checks roles; this is the menu the client shows. */
    ACTIONS: {
        host: ['setName', 'pickRealm', 'setReady', 'start', 'say', 'undo',
            'cutCosts', 'takeLoan', 'repayLoan', 'collect', 'nextPhase',
            'pass', 'takeEvent', 'endTurn'],
        player: ['setName', 'pickRealm', 'setReady', 'say',
            'cutCosts', 'takeLoan', 'repayLoan', 'collect', 'nextPhase',
            'pass', 'takeEvent', 'endTurn'],
        spectator: [],
    },

    /**
     * Build the view for one seat (-1 — an observer).
     * @param {any} state
     * @param {number} seat
     */
    build(state, seat) {
        const me = EUState.seatOf(state, seat);
        const role = EURules.roleOf(state, seat);
        return {
            seq: state.seq,
            phase: state.phase,
            opts: { maxSeats: state.opts.maxSeats },
            seats: state.seats.map(s => ({
                seat: s.seat,
                name: s.name,
                realm: s.realm,
                ready: s.ready,
                host: s.host,
                connected: s.connected,
                you: s.seat === seat,
            })),
            realms: Object.keys(state.realms),
            // Every mat is public on a real table: ducats, towns and units are
            // printed tokens. Hidden information arrives with the card hand (V2).
            mats: state.mats,
            pending: state.pending,
            round: state.round.slice(-3),
            // The Action Phase panel asks EUView, never EURules, for the turn clock.
            turn: state.turn,
            action: EURules.actionInfo(state),
            // A hand is a private field: only its owner sees it.
            hand: (state.hands && Number.isInteger(seat) && state.hands[seat]) || null,
            log: state.log.slice(-120),
            you: { seat: Number.isInteger(seat) ? seat : null, role, name: me ? me.name : null },
            actions: this.ACTIONS[role] || [],
        };
    },

    /** A stable fingerprint the client can use to skip identical redraws. */
    key(view) {
        return String(view.seq) + ':' + (view.log.length ? view.log[view.log.length - 1].seq : 0) + ':' + view.seats.length;
    },

    /** Which state fields does the view read? Used by the guard check. */
    USES: ['seq', 'phase', 'opts', 'seats', 'realms', 'mats', 'pending', 'round', 'turn', 'hands', 'log'],
};
