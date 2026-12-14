// FSUpgrades.js — the purchases of a Strategize Order as one object.
//
// A strategize order buys cards and keeps a receipt for each: which combat pair
// left the deck and which card came in, the name and price of the order card, how
// many upgrades the card of the turn allows. The rules kept that in plain fields
// of the order (`order.upgradesBought`, `order.combatUpgrade`, `order.combatBuy`,
// `order.orderUpgrade`, `order.orderUpgradeName`, `order.orderBuy`,
// `order.upgradeLimit`) and the panel read them one by one.
//
// The object is a read/write VIEW of those fields: the state stays serialisable.

class UpgradeOrder {
    /**
     * @param {any} order the strategize order (the limit lives on it)
     * @param {any} [record] where the purchases are written: the order itself, or the sheet of a
     *   coalition teammate who buys under the same order
     */
    constructor(order, record) {
        this.order = order || {};
        this.rec = record || this.order;
    }

    /**
     * The purchases of an order; null when there is no order at all. The two players of a
     * coalition team each buy their own upgrades under one order: name the seat and the
     * teammate of the owner gets his own receipts.
     * @param {any} order @param {number} [seat]
     */
    static of(order, seat) {
        if (!order) return null;
        const context = OrderContext.of(order);
        const own = seat === undefined || context.isSeat(seat) || !context.acts(seat);
        const key = own ? 'owner' : String(seat);
        let byKey = UpgradeOrder.cache.get(order);
        if (!byKey) {
            byKey = new Map();
            UpgradeOrder.cache.set(order, byKey);
        }
        let plan = byKey.get(key);
        // The sheet of a teammate is looked up every time: a new order of the same record may
        // have wiped it.
        let record = order;
        if (!own) {
            order.mateUpgrades = order.mateUpgrades || {};
            record = order.mateUpgrades[seat] = order.mateUpgrades[seat] || {};
        }
        if (!plan) {
            plan = new UpgradeOrder(order, record);
            byKey.set(key, plan);
        }
        plan.rec = record;
        return plan;
    }

    /**
     * Was anything bought with this order — by its owner or, in the coalition, by his teammate?
     * «Once something was bought with the strategize order, it is a strategize order.»
     * @param {any} order
     */
    static anyBought(order) {
        const own = UpgradeOrder.of(order);
        if (!own) return false;
        if (own.combat || own.orderCard) return true;
        return Object.values(order.mateUpgrades || {}).some(r => !!(r && (r.combatUpgrade || r.orderUpgrade)));
    }

    // --- how many upgrades the order allows ----------------------------------

    /** «… можно купить только одно улучшение» — 0 means no limit of its own. */
    get limit() {
        return this.order.upgradeLimit || 0;
    }

    setLimit(n) {
        this.order.upgradeLimit = n || 0;
        return this;
    }

    get bought() {
        return this.rec.upgradesBought || 0;
    }

    setBought(n) {
        this.rec.upgradesBought = Math.max(0, n || 0);
        return this;
    }

    /** The purchase joins the count; the refund takes it back. */
    sold() {
        return this.setBought(this.bought + 1);
    }

    refunded() {
        return this.setBought(this.bought - 1);
    }

    /** «Можно купить только N улучшение(я).» — the answer of the limit. */
    get full() {
        return !!this.limit && this.bought >= this.limit;
    }

    // --- the combat upgrade --------------------------------------------------

    get combat() {
        return !!this.rec.combatUpgrade;
    }

    /** The receipt of the combat purchase: card, the pair that left, price. */
    get combatBuy() {
        return this.rec.combatBuy || null;
    }

    buyCombat(cardName, removed, price) {
        this.rec.combatUpgrade = true;
        this.rec.combatBuy = { card: cardName, removed: [removed, removed], price: price || 0 };
        this.sold();
        return this.combatBuy;
    }

    refundCombat() {
        const buy = this.combatBuy;
        this.rec.combatUpgrade = false;
        this.rec.combatBuy = null;
        this.refunded();
        return buy;
    }

    // --- the order upgrade ---------------------------------------------------

    get orderCard() {
        return !!this.rec.orderUpgrade;
    }

    get orderName() {
        return this.rec.orderUpgradeName || null;
    }

    get orderBuy() {
        return this.rec.orderBuy || null;
    }

    buyOrder(cardName, price) {
        this.rec.orderUpgrade = true;
        this.rec.orderUpgradeName = cardName;
        this.rec.orderBuy = { name: cardName, price: price || 0 };
        this.sold();
        return this.orderBuy;
    }

    refundOrder() {
        const name = this.orderName;
        const buy = this.orderBuy;
        this.rec.orderUpgrade = false;
        this.rec.orderUpgradeName = null;
        this.rec.orderBuy = null;
        this.refunded();
        return { name, price: buy && buy.price };
    }

    /** A new order starts with no purchases. */
    reset() {
        if (this.rec === this.order) this.order.mateUpgrades = null;
        this.rec.upgradesBought = 0;
        this.rec.combatUpgrade = false;
        this.rec.combatBuy = null;
        this.rec.orderUpgrade = false;
        this.rec.orderUpgradeName = null;
        this.rec.orderBuy = null;
        return this;
    }
}

/**
 * One set of purchases per order and buyer, like one board per state.
 * @type {WeakMap<any, Map<string, UpgradeOrder>>}
 */
UpgradeOrder.cache = new WeakMap();
