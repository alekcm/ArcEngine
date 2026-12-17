// FSPlayers.js — one player of the state as an object.
//
// The rules used to carry the accounting of a player around as bare fields:
// `p.assets[asset] < (p.faction === 'тираниды' ? 4 : 3)` was written five
// times in FSRules and once more in FSEffects, and a card that raised the
// asset limit was seen by only some of those copies. Now the limit, the
// income, the command level and the supply of models have single methods.
//
// The object is a read/write VIEW of the plain player record: the state is
// still serialisable, the server still sends it as JSON, and a command that
// writes `p.assets.forge++` through this object is a command that writes the
// state.
//
// In the coalition (docs/forbidden-stars/19-coalition.md) the two players of a
// team share one stock: the materiel and the forge, cache and reinforcement
// tokens. The stock lives in the record of the team's keeper (`Teams.keeper`);
// every writer here changes it there and copies the number into the record of
// the teammate, so any reader of `players[seat].materiel` — a panel, a bot, a
// card — sees the common number. Nothing outside this class writes either field.

/** The three kinds of asset tokens (prosperity is a choice, not a token). */
const FS_ASSET_KINDS = ['forge', 'cache', 'reinforcement'];

const FS_ASSET_NAMES = {
    forge: 'кузница',
    cache: 'тайник',
    reinforcement: 'подкрепление',
    prosperity: 'процветание',
};

class PlayerEntity {
    /** @param {any} state @param {number} seat */
    constructor(state, seat) {
        this.state = state;
        this.seat = seat;
    }

    /** The entity of one seat; null for a seat that does not exist. */
    static of(state, seat) {
        const data = state && state.players ? state.players[seat] : null;
        if (!data) return null;
        /** @type {WeakMap<any, Map<number, PlayerEntity>>} */
        const cache = PlayerEntity.cache;
        let bySeat = cache.get(state);
        if (!bySeat) {
            bySeat = new Map();
            cache.set(state, bySeat);
        }
        let entity = bySeat.get(seat);
        if (!entity) {
            entity = new PlayerEntity(state, seat);
            bySeat.set(seat, entity);
        }
        return entity;
    }

    /** Every seat of the state, from the first player around. */
    static all(state) {
        return (state.players || []).map((/** @type {any} */ _p, seat) => PlayerEntity.of(state, seat)).filter(Boolean);
    }

    // --- the printed side -----------------------------------------------------

    get data() {
        return this.state.players[this.seat];
    }

    get factionId() {
        return this.data ? this.data.faction : '';
    }

    get faction() {
        return FS_CATALOG.faction(this.factionId);
    }

    get name() {
        return this.data ? this.data.name : '';
    }

    get board() {
        return Board.of(this.state);
    }

    // --- the stock of a team ---------------------------------------------------

    /** The record that holds the stock: his own, or the keeper's when the team shares it. */
    get pool() {
        const teams = Teams.of(this.state);
        return teams.coalition ? this.state.players[teams.keeper(this.seat)] || this.data : this.data;
    }

    /**
     * The tokens of one kind. The three kinds of tokens lie in one pile per team in the
     * coalition; the prosperity tokens (a choice to be made, not a stock) stay personal.
     * @param {string} kind
     */
    stock(kind) {
        const record = FS_ASSET_KINDS.includes(kind) ? this.pool : this.data;
        return record.assets || (record.assets = {});
    }

    /**
     * Copy a number of the pool into the records of the teammates: the stock is common,
     * and a reader of a mate's record sees it. A free-for-all and the 2×2 party have no
     * pool, so nothing happens.
     * @param {string} what 'materiel' or the kind of the tokens
     */
    mirror(what) {
        const teams = Teams.of(this.state);
        if (!teams.coalition) return;
        const pool = this.pool;
        for (const seat of teams.members(this.seat)) {
            const record = this.state.players[seat];
            if (!record || record === pool) continue;
            if (what === 'materiel') record.materiel = pool.materiel || 0;
            else (record.assets || (record.assets = {}))[what] = (pool.assets || {})[what] || 0;
        }
    }

    // --- assets ---------------------------------------------------------------

    get assets() {
        return this.data.assets || (this.data.assets = {});
    }

    /**
     * How many tokens of a kind the player may hold: three, four for the
     * reinforcement tokens of the Tyranids (07-tokens.md), and more when a card
     * raises the limit for the whole game (`assetLimit` of the player record).
     * A team that shares its stock holds as many as the greater limit of its two players.
     */
    assetLimit(kind) {
        const teams = Teams.of(this.state);
        const seats = teams.coalition ? teams.members(this.seat) : [this.seat];
        return Math.max(...seats.map(s => FS_CATALOG.assetLimitFor(this.state.players[s] || this.data, kind)));
    }

    hasRoomFor(kind) {
        return (this.stock(kind)[kind] || 0) < this.assetLimit(kind);
    }

    /** The asset kinds with free room, cheapest first as the engine hands them out. */
    freeAssetKinds(kinds) {
        return (kinds || FS_ASSET_KINDS)
            .filter(k => this.hasRoomFor(k))
            .sort((a, b) => (this.stock(a)[a] || 0) - (this.stock(b)[b] || 0));
    }

    /**
     * Add tokens of one kind up to the limit; returns how many were added.
     * Matters for the cards: a token over the limit is lost, not banked.
     */
    addAsset(kind, n = 1) {
        if (!kind) return 0;
        const limit = this.assetLimit(kind);
        const have = this.stock(kind)[kind] || 0;
        const add = Math.max(0, Math.min(n, limit - have));
        if (add) {
            this.stock(kind)[kind] = have + add;
            this.mirror(kind);
        }
        return add;
    }

    /** Spend tokens; returns false (and changes nothing) when there are not enough. */
    payAsset(kind, n = 1) {
        if ((this.stock(kind)[kind] || 0) < n) return false;
        this.stock(kind)[kind] -= n;
        this.mirror(kind);
        return true;
    }

    /**
     * Put exactly this many tokens in place — for the setup and the tests, where
     * the board is built rather than earned. The limit is NOT applied: a test
     * may hand out five tokens to see what the rules do with them.
     */
    setAsset(kind, n) {
        if (!kind) return 0;
        this.stock(kind)[kind] = Math.max(0, Number(n) || 0);
        this.mirror(kind);
        return this.stock(kind)[kind];
    }

    /** How many tokens of a kind the player holds. The only reader of the record. */
    assetCount(kind) {
        return this.stock(kind)[kind] || 0;
    }

    /** Take tokens away down to zero; returns how many were taken. */
    takeAsset(kind, n = 1) {
        if (!kind) return 0;
        const have = this.stock(kind)[kind] || 0;
        const take = Math.max(0, Math.min(n, have));
        if (take) {
            this.stock(kind)[kind] = have - take;
            this.mirror(kind);
        }
        return take;
    }

    /** Spend one asset of any kind the player chooses (an "asset of your choice"). */
    payAnyAsset(kinds) {
        for (const kind of (kinds || FS_ASSET_KINDS)) {
            if ((this.stock(kind)[kind] || 0) > 0) {
                this.stock(kind)[kind]--;
                this.mirror(kind);
                return kind;
            }
        }
        return null;
    }

    assetName(kind) {
        return FS_ASSET_NAMES[kind] || kind;
    }

    // --- the combat deck -------------------------------------------------------

    /**
     * The combat deck of the player as one object: the cards, the pair that a
     * purchase replaces, the draw. Every writer of the deck (a purchase, a
     * card that returns a card, the clean-up of a combat) goes through this
     * account, so the rules about the deck are written once.
     */
    get combatDeck() {
        return FS_CARDS.combatDeck(FS_RULES, this.state, this.seat);
    }

    /** The hand of this player in the battle that is running, as one object. */
    get combatHand() {
        return FS_CARDS.combatHand(FS_RULES, this.state, this.seat);
    }

    // --- materiel and command -------------------------------------------------

    /** The materiel the player may spend: his own, or the common one of a coalition team. */
    get materiel() {
        return this.pool.materiel || 0;
    }

    /** The top of the materiel dial: 14, and twice that for a team that shares it. */
    get materielMax() {
        return this.shared ? FS_RULES_CONFIG.COALITION_MATERIEL_MAX : FS_RULES_CONFIG.MATERIEL_MAX;
    }

    /** Do the two players of this team spend one stock? */
    get shared() {
        return Teams.of(this.state).coalition;
    }

    /** Pay materiel; never below zero. Returns false when there is not enough. */
    payMateriel(n) {
        const cost = Math.max(0, Number(n) || 0);
        if (this.materiel < cost) return false;
        this.pool.materiel = this.materiel - cost;
        this.mirror('materiel');
        return true;
    }

    gainMateriel(n) {
        this.pool.materiel = Math.min(this.materielMax, this.materiel + Math.max(0, Number(n) || 0));
        this.mirror('materiel');
    }

    /**
     * Put exactly this much materiel in place — for the setup and the tests. The top of
     * the dial is NOT applied.
     */
    setMateriel(n) {
        this.pool.materiel = Math.max(0, Number(n) || 0);
        this.mirror('materiel');
    }

    /**
     * The cities the player controls: one command level each. A shared city of the coalition
     * belongs to the team: its level goes to both players, whichever of them paid for it.
     */
    cities() {
        const teams = Teams.of(this.state);
        return (this.state.structures || []).filter(s => s.type === 'city' && teams.shares(this.seat, s)).length;
    }

    /** Command level: the cities, plus whatever the active order adds («Сила воли»). */
    commandLevel() {
        const order = this.state.order;
        const fight = OrderFight.of(order);
        const bonus = order && OrderContext.of(order).isSeat(this.seat) && fight ? fight.klBonus : 0;
        return this.cities() + bonus;
    }

    /** The number of materiel gained in the refresh phase. */
    materielIncome() {
        return this.board.materielIncome(this.seat);
    }

    // --- order tokens ---------------------------------------------------------

    /** The orders the player may still place this round: four, and two in the coalition. */
    orderLimit() {
        const base = this.shared ? FS_RULES_CONFIG.COALITION_ORDER_TOKENS : FS_RULES_CONFIG.ORDER_TOKENS;
        return base + (this.data.extraOrderTokens || 0);
    }

    /** Are there orders to place this round? (the planning panel asks this) */
    ordersLeft() {
        return Math.max(0, this.orderLimit() - (this.data.placedTokens || 0));
    }

    /**
     * How many tokens of one kind are still in hand (two of every kind, less the laid ones).
     * The supply of a coalition belongs to the team: what the teammate laid is gone for both.
     */
    orderKindLeft(kind) {
        let used = 0;
        for (const seat of Teams.of(this.state).partners(this.seat)) {
            const record = this.state.players[seat];
            used += record && record.placedOf ? (record.placedOf[kind] || 0) : 0;
        }
        return Math.max(0, FS_RULES_CONFIG.ORDER_SUPPLY - used);
    }

    /** The order tokens lying in the play area (placed, minus the board and the event deck). */
    usedOrderTokens() {
        // A coalition counts the tokens of the team: a token may lie on the event deck of the
        // teammate who is the first player.
        const seats = Teams.of(this.state).partners(this.seat);
        const onBoard = (this.state.systems || []).reduce((n, sys) =>
            n + (sys.tokens || []).filter((/** @type {any} */ t) => seats.includes(t.seat)).length, 0);
        let placed = 0, onDeck = 0;
        for (const seat of seats) {
            const record = this.state.players[seat];
            placed += (record && record.placedTokens) || 0;
            onDeck += (record && record.eventTokens) || 0;
        }
        return Math.max(0, placed - onBoard - onDeck);
    }

    // --- supply of the models -------------------------------------------------

    /** How many models of a unit are left in the supply. */
    supplyLeft(unitId) {
        const supply = this.data.supply && this.data.supply.units;
        return supply ? (supply[unitId] || 0) : 0;
    }

    /** Take models out of the supply; false when the supply is short. */
    takeSupply(unitId, n = 1) {
        if (this.supplyLeft(unitId) < n) return false;
        this.data.supply.units[unitId] -= n;
        return true;
    }

    returnSupply(unitId, n = 1) {
        if (!this.data.supply) this.data.supply = { units: {}, structures: {} };
        if (!this.data.supply.units) this.data.supply.units = {};
        this.data.supply.units[unitId] = (this.data.supply.units[unitId] || 0) + n;
    }

    // --- structures -----------------------------------------------------------

    /** The structure control tokens left: the Coalition draws from one team pool. */
    structureTokensLeft() {
        const teams = Teams.of(this.state);
        if (teams.coalition) {
            const used = (this.state.structures || []).filter(s => teams.structureOnTeam(this.seat, s)).length;
            return Math.max(0, FS_RULES_CONFIG.STRUCTURE_TOKENS * teams.members(this.seat).length - used);
        }
        const used = (this.state.structures || []).filter(s => s.seat === this.seat).length;
        return Math.max(0, FS_RULES_CONFIG.STRUCTURE_TOKENS - used);
    }
}

/** @type {WeakMap<any, Map<number, PlayerEntity>>} */
PlayerEntity.cache = new WeakMap();
