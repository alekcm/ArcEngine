// EUTrade.js — the arithmetic of Trade (§12), in ONE place.
//
// The same reason EUBudget exists: Trade Power is shown in three screens (the
// panel's node table, the journal line of a Trade Action, and the bot's own
// planning) and the income of a row is read by both the rule that pays it and
// the screen that explains it. If each of them adds up its own way, they drift.
//
// Pure functions: no state is written, nothing is drawn, Math only. Every number
// comes from EURulesData.TRADE, every rule from rules/12-trade.md. The cards
// themselves are data (EU_DATA.trade), never prose parsed at run time.
/** @satisfies {Record<string, any>} */
const EUTrade = {
    /** The trade data: 44 faces with nodes, key provinces and income rows. */
    /**
     * §12.3: the Sea Zones whose Trade Protection slot counts for a node. The
     * board prints this pairing, but the transcription carries no machine copy of
     * it (boards/e1*-e4 name the nodes, not their Zones), so the table is EMPTY
     * on purpose: no Ship bonus is counted until a source prints the pairs, and
     * the panel says so instead of guessing a neighbour.
     */
    SHIP_ZONES: {},           // node id -> [Sea Zone names]


    deck() {
        return (typeof EU_DATA !== 'undefined' && EU_DATA.trade && EU_DATA.trade.cards) || [];
    },

    /** One card face by its printed id ("T02-3"), or null. */
    card(id) {
        return this.deck().find(c => c.id === id) || null;
    },

    /** Every node of the deck once, primary and secondary, by printed name. */
    nodes() {
        if (!this._nodes) {
            const out = [];
            for (const card of this.deck()) {
                for (const n of card.nodes || []) {
                    out.push(n);
                    if (n.secondary) out.push(n.secondary);
                }
            }
            this._nodes = out;
        }
        return this._nodes;
    },

    /** Cache of `nodeId`, keyed by the printed spelling. */
    _ids: null,
    /** node id of a printed name, "" when the deck does not print that node. */
    nodeId(state, name) {
        const raw = String(name || '').trim();
        if (!raw) return '';
        const key = raw.toLowerCase();
        if (!this._ids) this._ids = new Map();
        if (this._ids.has(key)) return this._ids.get(key);
        const nodes = this.nodes();
        // The printed short token of a setup card, from the data, first: it is the
        // only spelling that is a fact of the sheet rather than a reading of it.
        const alias = (EU_DATA.trade && EU_DATA.trade.alias) || {};
        const aliased = alias[key];
        let hit = aliased ? nodes.find(n => n.id === aliased) : null;
        if (!hit) hit = nodes.find(n => n.name.toLowerCase() === key || n.id === key);
        if (!hit) {
            // A setup card's short token: "Champ." -> "Champagne", "Eng. Ch." ->
            // "English Channel". First word only, and only when it is unambiguous.
            const first = raw.split(/[\s.&]+/)[0].toLowerCase();
            const byFirst = [...new Set(nodes
                .filter(n => n.name.toLowerCase().split(/[\s.&]+/)[0] === first)
                .map(n => n.id))];
            if (byFirst.length === 1) hit = nodes.find(n => n.id === byFirst[0]);
        }
        const id = hit ? hit.id : '';
        this._ids.set(key, id);
        return id;
    },

    /** The node of a face with this id (primary or secondary), or null. */
    node(card, nodeId) {
        if (!card) return null;
        for (const n of card.nodes || []) {
            if (n.id === nodeId) return n;
            if (n.secondary && n.secondary.id === nodeId) return n.secondary;
        }
        return null;
    },

    /**
     * Trade Power of one Realm in one node (§12.5), counted from printed pieces:
     *   1  — its Merchant in the node,
     *   +1 — every Key Province it Owns that the card lists for this node,
     *   +1 — every Light Ship on a Trade Protection slot of an adjacent Sea Zone
     *        (maritime nodes only),
     *   +N — the extra "+" signs printed after a Key Province.
     * Key Provinces count for the primary node only, never for a secondary one.
     * @param {{ownsProvince:(name:string)=>boolean, hasMerchant:(nodeId:string)=>boolean,
     *          shipsFor:(nodeId:string)=>number, primary?:boolean}} pieces
     */
    power(node, pieces) {
        if (!node) return 0;
        let power = pieces.hasMerchant(node.id) ? EURulesData.TRADE.POWER_MERCHANT : 0;
        // §12.5: "Key Provinces only count for the primary Trade Nodes, and never
        // for the secondary nodes." — hence the explicit flag, not a guess.
        if (pieces.primary !== false) {
            for (const province of node.provinces || []) {
                if (!pieces.ownsProvince(province.name)) continue;
                power += EURulesData.TRADE.POWER_PROVINCE + (province.plus || 0);
            }
        }
        if (node.maritime && EUTrade.SHIP_ZONES[node.id]) {
            power += Math.max(0, (pieces.shipsFor ? pieces.shipsFor(node.id) : 0));
        }
        return power;
    },

    /**
     * The income row a Trade Power reaches, or -1 for none: rows are printed from
     * the top down (6+, 3–5, 1–2) and a row pays when the Power fits its band.
     * @param {any} card
     * @param {number} power
     */
    rowOf(card, power) {
        return (card.rows || []).findIndex(row => power >= row.power.min
            && (row.power.max === null || power <= row.power.max));
    },

    /** Ducats a row pays in the given column; `expanded` cards of one column pay it in both. */
    income(card, row, expanded) {
        const r = (card.rows || [])[row];
        if (!r) return 0;
        return expanded && r.expanded !== null ? r.expanded : r.regular;
    },

    /**
     * The whole table of one card face for one node, exactly as §12.5 reads it:
     * every Realm with an available Merchant there, its Trade Power, the row it
     * qualifies for, who ends on which row after the higher Power pushes the
     * others down, and the Ducats each one collects. Pirates push everybody one
     * row lower; a Realm that ends below the bottom row collects nothing.
     *
     * A secondary node is a different rule, not a smaller table: only the Active
     * Player collects there, only from the lowest printed row, and only when no
     * other player's Trade Power (Key Provinces excluded) is higher. A Pirate in
     * a secondary node forbids selecting it at all.
     *
     * The rows are filled from the top by Trade Power; the Active Player breaks
     * ties (the printed rule), and seat order makes that answer stable.
     *
     * @param {any} card the face being read
     * @param {string} nodeId the node the Active Player selected
     * @param {{seats:number[], active:number, expanded:boolean, pirates:number,
     *          primary:boolean,
     *          piecesOf:(seat:number)=>{ownsProvince:(n:string)=>boolean,
     *              hasMerchant:(id:string)=>boolean, shipsFor:(id:string)=>number}}} ctx
     * @returns {{nodeId:string, node:any, rows:any[], table:any[], paid:any[], total:number,
     *           refused?:string}}
     */
    sheet(card, nodeId, ctx) {
        const node = this.node(card, nodeId);
        if (!node) return { nodeId, node: null, rows: [], table: [], paid: [], total: 0, refused: 'нет такого узла на карте' };
        const rows = card.rows || [];
        const pirates = Math.max(0, ctx.pirates | 0);

        if (ctx.primary === false) {
            // §12.5 "Secondary Trade Nodes": a Pirate forbids the choice, a higher
            // Trade Power elsewhere forbids the income, and only the bottom row pays.
            if (pirates) return { nodeId: node.id, node, rows, table: [], paid: [], total: 0,
                refused: 'в этом узле пират: вторичный узел выбрать нельзя' };
            const pieces = ctx.piecesOf(ctx.active);
            if (!pieces.hasMerchant(node.id)) return { nodeId: node.id, node, rows, table: [], paid: [], total: 0,
                refused: 'в этом узле нет вашего купца' };
            const mine = this.power(node, { ...pieces, primary: false });
            const rivals = ctx.seats.filter(s => s !== ctx.active)
                .map(seat => ({ seat, power: this.power(node, { ...ctx.piecesOf(seat), primary: false }) }))
                .filter(r => r.power > mine);
            if (rivals.length) return { nodeId: node.id, node, rows, table: [], paid: [], total: 0,
                refused: 'у соперника больше торгового могущества: ' + rivals.map(r => r.seat + '=' + r.power).join(', ') };
            const row = rows.length - 1;
            const entry = { seat: ctx.active, power: mine, qualified: row, row, ducats: this.income(card, row, !!ctx.expanded) };
            return { nodeId: node.id, node, rows, table: [entry], paid: [entry], total: entry.ducats };
        }

        const contenders = [];
        for (const seat of ctx.seats) {
            const pieces = ctx.piecesOf(seat);
            if (!pieces.hasMerchant(node.id)) continue;       // §12.5: a Merchant is required
            contenders.push({ seat, power: this.power(node, pieces) });
        }
        // The Active Player breaks ties (§12.5); seat order makes that stable.
        contenders.sort((a, b) => Number(b.seat === ctx.active) - Number(a.seat === ctx.active)
            || b.power - a.power || a.seat - b.seat);

        const table = [];
        const paid = [];
        let next = 0;
        for (const c of contenders) {
            const qualified = this.rowOf(card, c.power);
            const row = Math.max(qualified, next) + pirates;
            const collect = qualified >= 0 && row < rows.length;
            const entry = { seat: c.seat, power: c.power, qualified, row: collect ? row : null,
                ducats: collect ? this.income(card, row, !!ctx.expanded) : 0 };
            table.push(entry);
            if (collect) paid.push(entry);
            next = row + 1;
        }
        return { nodeId: node.id, node, rows, table, paid,
            total: paid.reduce((n, e) => n + e.ducats, 0) };
    },
};
