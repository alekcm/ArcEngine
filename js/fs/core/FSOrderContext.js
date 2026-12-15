// FSOrderContext.js — what an order is, as one object.
//
// Every reader of an order starts with the same three questions: is there an
// order at all, whose is it, and of what kind? And an order is also a place: the
// active system everything happens in. The rules kept that in plain fields
// (`order.seat`, `order.order`, `order.system`, `order.nested`,
// `order.nestedKind`) and every rule, panel and card step picked what it needed —
// `state.order.order === 'deploy'` in eight places, `order.system` in twelve.
//
// The object is a read/write VIEW of those fields: the state stays serialisable.

class OrderContext {
    /** @param {any} order the order being resolved (the fields live on it) */
    constructor(order) {
        this.order = order || {};
    }

    /** The context of an order; null when there is no order at all. */
    static of(order) {
        if (!order) return null;
        let context = OrderContext.cache.get(order);
        if (!context) {
            context = new OrderContext(order);
            OrderContext.cache.set(order, context);
        }
        return context;
    }

    /** The player who is resolving the order. */
    get seat() {
        return this.order.seat;
    }

    /** The kind of the order: 'advance' | 'deploy' | 'strategize' | 'dominate'. */
    get kind() {
        return this.order.order || null;
    }

    /** The active system: where the order happens. */
    get system() {
        return this.order.system || null;
    }

    /** Is this the order of this player? */
    isSeat(seat) {
        return this.order.seat === seat;
    }

    /** Is this an order of this kind? */
    isKind(kind) {
        return this.order.order === kind;
    }

    /** The question every command of an order starts with, in one line. */
    mine(seat, kind) {
        if (!this.isSeat(seat)) return false;
        return !kind || this.isKind(kind);
    }

    /**
     * Everybody who works under the order: its owner and, in the coalition, his teammate
     * (the revealing of the token writes the list). Any other order has the owner alone.
     * @returns {number[]}
     */
    get seats() {
        const list = this.order.seats;
        return Array.isArray(list) && list.length ? list : [this.order.seat];
    }

    /** Does this player act in the order — the owner, or the teammate of a coalition order? */
    acts(seat) {
        return this.seats.includes(seat);
    }

    /** The question of a command that both players of a coalition team may give. */
    works(seat, kind) {
        if (!this.acts(seat)) return false;
        return !kind || this.isKind(kind);
    }

    setKind(kind) {
        this.order.order = kind;
        return this;
    }

    // --- the «finish» presses of the order -------------------------------------
    //
    // In the coalition there is no owner who ends the order alone: the token
    // finishes its activation only when BOTH players of the team press
    // «finish» (docs/forbidden-stars/19-coalition.md). Every step that such a
    // press moves on — the march of the ships, the march of the armies, the
    // purchases of a deploy, the end of an order — waits for the presses of
    // all who must give them, and a new step starts from a clean sheet.

    /** The seats that have pressed «finish» for the current step of the order. */
    finishedBy() {
        if (!Array.isArray(this.order.finishedBy)) this.order.finishedBy = [];
        return this.order.finishedBy;
    }

    /** Has this seat pressed «finish» for the current step? */
    finished(seat) {
        return this.finishedBy().includes(seat);
    }

    /** Record the «finish» press of a seat; returns every seat that has pressed. */
    pressFinished(seat) {
        const list = this.finishedBy();
        if (!list.includes(seat)) list.push(seat);
        return list;
    }

    /** A new step of the order: nobody has pressed «finish» for it yet. */
    clearFinished() {
        this.order.finishedBy = [];
        return this;
    }

    // --- the order inside the order («Департаменто муниторум») ----------------

    /** The kind of the limited order the strategize order will turn into. */
    get nestedKind() {
        return this.order.nestedKind || null;
    }

    setNestedKind(kind) {
        this.order.nestedKind = kind || null;
        return this;
    }

    /** This order is the second, limited one. */
    get nested() {
        return !!this.order.nested;
    }

    /** The order becomes the nested one: its kind, its own list, its own limits. */
    turnInto() {
        const kind = this.nestedKind;
        this.order.nestedKind = null;
        this.order.nested = true;
        if (kind) this.order.order = kind;
        // The limited order is a new activation: its «finish» waits again.
        this.clearFinished();
        return kind;
    }
}

/** One context per order, like one board per state. */
OrderContext.cache = new WeakMap();
