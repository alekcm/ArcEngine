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
    // The printed pairing of Trade Nodes and Sea Zones (§12.5). Light Ships on the
    // slots of these Sea Zones add Trade Power when TRADE.SHIP_MOVE is on (§9b).
    SHIP_ZONES: EUGeography.book().seas.tradeZones,
    /** Areas touching an Inland Node's circle on the printed board (uppercase). */
    inlandNodeAreas(id) { return (EURulesData.TRADE.INLAND_NODE_AREAS || {})[id] || null; },
    /** Areas where a Node "sits": the printed table for Inland Nodes, else its Key Provinces' Areas. */
    nodeAreas(state, node) {
        const printed = node && !node.maritime ? this.inlandNodeAreas(node.id) : null;
        if (printed) return printed.slice();
        return [...new Set((node?.provinces || []).map(p => EUGeography.province(p.name, state))
            .filter(Boolean).map(p => String(p.area || '').toUpperCase()).filter(Boolean))];
    },

    deck() {
        return (typeof EU_DATA !== 'undefined' && EU_DATA.trade && EU_DATA.trade.cards) || [];
    },

    /** Defying Destiny extra Trade Cards (T16-2, T27-1, T12-3-DD, T26-3). */
    ddDeck() {
        return (typeof EU_DATA !== 'undefined' && EU_DATA.trade && EU_DATA.trade.ddCards) || [];
    },

    /** One card face by its printed id ("T02-3" or DD id), or null. */
    card(id) {
        return this.deck().find(c => c.id === id)
            || this.ddDeck().find(c => c.id === id) || null;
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
        const aliased = alias[key] || EUGeography.tradeNodeId(raw);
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

    /** A primary can HAVE a secondary without BEING one. */
    isPrimary(card, nodeId) { return !!card?.nodes?.some(n => n.id === nodeId); },
    parent(card, nodeId) { return card?.nodes?.find(n => n.secondary?.id === nodeId) || null; },

    /** Secondary printings omit Key Provinces; the node's physical location does
     * not disappear. Use a fully specified printing for geography, never Power. */
    location(nodeId) {
        return this.nodes().find(n => n.id === nodeId && n.provinces?.length)
            || this.nodes().find(n => n.id === nodeId) || null;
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
     *          shipsFor:(nodeId:string)=>number, primary?:boolean,
     *          extraPower?:(nodeId:string)=>number}} pieces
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
        if (EURulesData.TRADE.SHIP_MOVE && node.maritime && EUTrade.SHIP_ZONES[node.id]) {
            power += Math.max(0, (pieces.shipsFor ? pieces.shipsFor(node.id) : 0));
        }
        // Event-granted extra Trade Power (DD 135-2, 368B) is a plain addend.
        if (pieces.extraPower) power += pieces.extraPower(node.id) | 0;
        return power;
    },

    /**
     * §12.2 "Eligible Trade Nodes": a node is eligible when a continuous chain of
     * Areas and/or Sea Zones runs between it and the Realm's Capital Area, and the
     * Realm has a Town, a Vassal, Influence or a Light Ship in every Area/Zone of
     * that chain. The Area of an Inland Node is exempt.
     *
     * The search walks the printed Area adjacency and the Sea Zone graph together;
     * an Area counts as held when the Realm owns a Town or a Vassal there, has
     * Influence there, or has a Light Ship in the Zone. Towns and Vassals on
     * Occupied Provinces count too (§12.2).
     *
     * @param {any} state
     * @param {any} mat
     * @param {string} nodeId
     * @param {(area:string)=>boolean} [holds] override of the "has something here" test
     * @param {(zone:string)=>boolean} [zoneHolds] extra "holds this Zone" test (an Idea's)
     * @returns {{ok:boolean, reason?:string}}
     */
    reachable(state, mat, nodeId, holds, zoneHolds) {
        const node = this.location(nodeId);
        if (!node) return { ok: false, reason: 'нет такого узла на карте' };
        const realm = EUNpr.realmById(mat.id);
        const capital = (mat.towns || []).find(t => t.capital)?.area || (realm ? EUGeography.capitalAreaFor(realm, state) : null);
        if (!capital) return { ok: false, reason: 'у державы нет столичной области на карте' };
        const hold = holds || ((area) => this.holdsArea(state, mat, area));
        // A Sea Zone counts when a Light Ship of the Realm protects trade in it
        // (§12.2: "Towns, Vassals, Influence, or Light Ships").
        const seatOf = (state.seats || []).find(s => s && s.realm === mat.id);
        const holdZone = (zone) => {
            const row = (state.protection || {})[zone] || {};
            return (mat.armies || []).some(a => String(a.where).toUpperCase() === zone
                && (a.units || []).some(u => u.count > 0 && u.type === 'lightShip'))
                || !!seatOf && (Number(row[seatOf.seat]) || 0) > 0
                || !!zoneHolds && zoneHolds(zone);
        };
        // Where the node itself sits: the Areas of its Provinces, and its Zones.
        const nodeAreas = new Set(this.nodeAreas(state, node));
        const nodeZones = new Set((this.SHIP_ZONES[node.id] || []).map(z => String(z).toUpperCase()));

        const startArea = String(EUGeography.areaName(capital, state) || capital).toUpperCase();
        const seen = new Set(['A:' + startArea]);
        const queue = [{ kind: 'area', name: startArea }];
        const frontier = new Map();
        while (queue.length) {
            const at = queue.shift();
            const landed = at.kind === 'area' ? nodeAreas.has(at.name) : nodeZones.has(at.name);
            if (landed) return { ok: true };
            const next = [];
            if (at.kind === 'area') {
                for (const near of this.areaNeighbours(state, at.name)) next.push({ kind: 'area', name: near });
                for (const zone of this.areaZones(state, at.name)) next.push({ kind: 'zone', name: zone });
            } else {
                for (const near of (EUGeography.book().seas.adjacency[at.name] || [])) {
                    next.push({ kind: 'zone', name: String(near).toUpperCase() });
                }
                for (const area of this.zoneAreas(state, at.name)) next.push({ kind: 'area', name: area });
            }
            for (const step of next) {
                const id = step.kind === 'area' ? 'A:' + step.name : 'Z:' + step.name;
                if (seen.has(id)) continue;
                // Every link of the chain must hold something of the Realm. An Area
                // holds a Town, a Vassal or Influence; a Zone holds a Light Ship.
                const held = step.kind === 'area' ? hold(step.name) || !node.maritime && nodeAreas.has(step.name) : holdZone(step.name);
                if (!held) { if (!frontier.has(id)) frontier.set(id, step); continue; }
                seen.add(id);
                queue.push(step);
            }
        }
        return { ok: false, reason: this._breakReason(state, node, nodeAreas, nodeZones, frontier, capital) };
    },

    /** The most useful link to name when a chain fails: among the Areas/Zones
     *  the Realm's reach touches but does not hold, the one closest (by printed
     *  adjacency) to the node — the place to put a Town, Influence or a Light Ship. */
    _breakReason(state, node, nodeAreas, nodeZones, frontier, capital) {
        const label = step => step.kind === 'area'
            ? (EUGeography.areaName ? (EUGeography.areaName(step.name, state) || step.name) : step.name)
            : (EUGeography.seaName ? (EUGeography.seaName(step.name) || step.name) : step.name);
        if (!frontier.size) return 'нет соединения: ' + label({ kind: 'area', name: String(capital).toUpperCase() }) + ' не граничит ни с чем, где вы держите город, вассала, влияние или лёгкий корабль';
        // Unrestricted distance from the node outward.
        const dist = new Map();
        const queue = [];
        for (const a of nodeAreas) { dist.set('A:' + a, 0); queue.push({ kind: 'area', name: a }); }
        for (const z of nodeZones) { dist.set('Z:' + z, 0); queue.push({ kind: 'zone', name: z }); }
        while (queue.length) {
            const at = queue.shift(), d = dist.get((at.kind === 'area' ? 'A:' : 'Z:') + at.name);
            const next = [];
            if (at.kind === 'area') {
                for (const near of this.areaNeighbours(state, at.name)) next.push({ kind: 'area', name: near });
                for (const zone of this.areaZones(state, at.name)) next.push({ kind: 'zone', name: zone });
            } else {
                for (const near of (EUGeography.book().seas.adjacency[at.name] || [])) next.push({ kind: 'zone', name: String(near).toUpperCase() });
                for (const area of this.zoneAreas(state, at.name)) next.push({ kind: 'area', name: area });
            }
            for (const step of next) {
                const id = (step.kind === 'area' ? 'A:' : 'Z:') + step.name;
                if (dist.has(id)) continue;
                dist.set(id, d + 1); queue.push(step);
            }
        }
        let best = null, bestD = Infinity;
        for (const [id, step] of frontier) {
            const d = dist.has(id) ? dist.get(id) : Infinity;
            if (d < bestD) { bestD = d; best = step; }
        }
        if (!best) return 'нет непрерывной цепочки от столичной области ' + label({ kind: 'area', name: String(capital).toUpperCase() }) + ' до узла';
        return best.kind === 'area'
            ? 'цепочка обрывается в области ' + label(best) + ': нужен ваш город, вассал или влияние там'
            : 'цепочка обрывается в море ' + label(best) + ': нужен ваш лёгкий корабль на охране торговли там';
    },

    /** Areas that share a land border with an Area, uppercase. */
    areaNeighbours(state, area) {
        this._near = this._near || new Map();
        const key = String(area).toUpperCase();
        if (!this._near.has(key)) {
            const out = new Set();
            // `state.adjacency` is Area-to-Area on the printed land graph.
            const graph = state.adjacency || {};
            const name = EUGeography.areaName(key, state) || key;
            for (const near of (graph[name] || [])) {
                const where = EUGeography.areaName(near, state);
                if (where && String(where).toUpperCase() !== key) out.add(String(where).toUpperCase());
            }
            // A two-sided Area name ("Mazovia & Malopolska") is the same Area.
            for (const other of (EUGeography.snapshot(state).areas || [])) {
                const name = String(other.name || '').toUpperCase();
                if (name === key) continue;
                if (EUGeography.areaName(name, state) === EUGeography.areaName(key, state)) out.add(name);
            }
            this._near.set(key, [...out]);
        }
        return this._near.get(key).slice();
    },

    /** Sea Zones that print a Province of the Area as a port (§12.2 chain). */
    areaZones(state, area) {
        this._az = this._az || new Map();
        const key = String(area).toUpperCase();
        if (!this._az.has(key)) {
            const out = new Set();
            const ports = (EUGeography.area(EUGeography.areaName(key, state) || key, state) || {}).provinces || [];
            const names = new Set(ports.map(n => String(n).toUpperCase()));
            for (const zone of Object.values(EUGeography.book().seas.zones || {})) {
                const touch = (zone.ports || []).some(p => names.has(String(p.name || '').toUpperCase()));
                if (touch) out.add(String(zone.name).toUpperCase());
            }
            this._az.set(key, [...out]);
        }
        return this._az.get(key).slice();
    },

    /** Areas whose Provinces a Sea Zone prints as ports — the same link from the sea side. */
    zoneAreas(state, zone) {
        this._za = this._za || new Map();
        const key = String(zone).toUpperCase();
        if (!this._za.has(key)) {
            const out = new Set();
            for (const zoneRow of Object.values(EUGeography.book().seas.zones || {})) {
                if (String(zoneRow.name).toUpperCase() !== key) continue;
                for (const port of (zoneRow.ports || [])) {
                    const province = EUGeography.province(port.name, state);
                    if (province && province.area) out.add(String(province.area).toUpperCase());
                }
            }
            this._za.set(key, [...out]);
        }
        return this._za.get(key).slice();
    },

    /**
     * Does the Realm have something in an Area: a Town, a Vassal, or Influence.
     * Occupied Provinces count too (§12.2) — the Occupied Town is on the board,
     * so it is read from where the board keeps it, not from who owns it.
     */
    holdsArea(state, mat, area) {
        const key = String(area).toUpperCase();
        for (const town of (mat.towns || [])) {
            if (String(town.area || '').toUpperCase() === key) return true;
        }
        for (const v of (mat.vassals || [])) {
            if (String(v.area || '').toUpperCase() === key) return true;
        }
        return EURules.effectiveInfluence(state, mat, key) > 0;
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
     * Rows are filled from the top by Trade Power. An unresolved tie returns
     * its candidates and row, NEVER an implicit seat-order or active-seat win.
     * The authoritative caller supplies the decider's saved priority in order.
     *
     * @param {any} card the face being read
     * @param {string} nodeId the node the Active Player selected
     * @param {{seats:number[], active:number, expanded:boolean, pirates:number,
     *          primary:boolean, order?:number[],
     *          ignoresPirates?:(seat:number)=>boolean, doubleFor?:(seat:number)=>boolean,
     *          piecesOf:(seat:number)=>{ownsProvince:(n:string)=>boolean,
     *              hasMerchant:(id:string)=>boolean, shipsFor:(id:string)=>number,
     *              extraPower?:(id:string)=>number}}} ctx
     * @returns {{nodeId:string, node:any, rows:any[], table:any[], paid:any[], total:number,
     *           refused?:string, tie?:{seats:number[],power:number,row:number}|null}}
     */
    sheet(card, nodeId, ctx) {
        const node = this.node(card, nodeId);
        if (!node) return { nodeId, node: null, rows: [], table: [], paid: [], total: 0, refused: 'нет такого узла на карте' };
        const rows = card.rows || [];
        const pirates = Math.max(0, ctx.pirates | 0);

        if (ctx.primary === false) {
            // §12.5 "Secondary Trade Nodes": a Pirate forbids the choice, a higher
            // Trade Power elsewhere forbids the income, and only the bottom row pays.
            // A seat whose Event grant ignores Pirates (DD 135-2) may still pick it.
            if (pirates && !(ctx.ignoresPirates && ctx.ignoresPirates(ctx.active))) return { nodeId: node.id, node, rows, table: [], paid: [], total: 0,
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
            const entry = { seat: ctx.active, power: mine, qualified: row, row,
                ducats: this.income(card, row, !!ctx.expanded) * (ctx.doubleFor && ctx.doubleFor(ctx.active) ? 2 : 1) };
            return { nodeId: node.id, node, rows, table: [entry], paid: [entry], total: entry.ducats };
        }

        const contenders = [];
        for (const seat of ctx.seats) {
            const pieces = ctx.piecesOf(seat);
            if (!pieces.hasMerchant(node.id)) continue;       // §12.5: a Merchant is required
            contenders.push({ seat, power: this.power(node, pieces) });
        }
        contenders.sort((a, b) => b.power - a.power);
        const table = [], paid = [], order = ctx.order || [];
        let next = 0, tie = null;
        while (contenders.length) {
            const group = contenders.filter(c => c.power === contenders[0].power);
            const preferred = order.find(seat => group.some(c => c.seat === seat));
            const qualified = this.rowOf(card, group[0].power), row = Math.max(qualified + pirates, next);
            if (group.length > 1 && preferred === undefined && qualified >= 0 && row < rows.length) {
                tie = { seats: group.map(c => c.seat), power: group[0].power, row };
                table.push(...contenders.map(c => ({ ...c, qualified: this.rowOf(card, c.power), row: null, ducats: 0, pending: true })));
                break;
            }
            // Once no row remains, ordering the zero-income remainder has no
            // rules consequence and does not require a meaningless prompt.
            const c = group.find(c => c.seat === preferred) || group[0];
            contenders.splice(contenders.indexOf(c), 1);
            // A seat that ignores Pirates (DD 135-2) is not shifted down by them.
            const shift = ctx.ignoresPirates && ctx.ignoresPirates(c.seat) ? Math.max(qualified, next) : row;
            const collect = qualified >= 0 && shift < rows.length;
            const entry = { seat: c.seat, power: c.power, qualified, row: collect ? shift : null,
                ducats: collect ? this.income(card, shift, !!ctx.expanded) * (ctx.doubleFor && ctx.doubleFor(c.seat) ? 2 : 1) : 0 };
            table.push(entry);
            if (collect) paid.push(entry);
            next = shift + 1;
        }
        return { nodeId: node.id, node, rows, table, paid, tie,
            total: paid.reduce((n, e) => n + e.ducats, 0) };

    },
};
