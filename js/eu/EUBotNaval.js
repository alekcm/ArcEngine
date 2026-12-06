// EUBotNaval.js — the Naval Action of the Solo & Bot booklet (p. 12).
//
// Six Questions, and two of their answers leave the chart: node 5 pays the Bot
// for Trade, and node 6 either hands the Turn to Explore or ends it. The page is
// read question by question, with the printed preferences (\"Prefer adjacent to
// Bot's Port, then alphabetical\") and no preference of our own: where the page
// says nothing, the Choice Processes of p. 3 decide — alphabetical, or a die.
//
// What the chart touches on the table: the Ships of the Bot's mat (a Sea Zone, or
// a Port key `port:<Province>`), the Trade Protection slots of a Zone (§9b), the
// Pirates of a Trade Node (state.trade.pirates), and the Trade Cards of the deck.
//
//   \"1. NAVAL → Any Hostile Sea Zone adjacent to Bot's Ports or Ships?¹ Yes →
//    Place Ship in such Sea Zone (Prefer adjacent to Bot's Port, then alphabetical)
//    → NAVAL BATTLE (p. 16), Gain 1 [Bot Power] if victorious → END TURN.\"
//
// Node 3's second branch reads \"Any Main Map Sea Zone without Bot's Ships adjacent
// to any of Bot's Ships?\" — the same Sea graph the Naval Activation walks.
/* global EU_DATA, EURulesData, EUNpr, EUGeography, EUColonies, EUTrade */

const EUBotNaval = {
    /** The printed number of each Question of the page (p. 12), from the data. */
    N: EURulesData.BOT.NODE.NAVAL,

    /**
     * Every Sea Zone the Bot's Ships stand in (a Port is not a Sea Zone: a Ship in
     * harbour is not \"on Main Map\"). Sorted, so a seed replays the same game.
     * @returns {string[]}
     */
    zones(state, mat) {
        const out = new Set();
        for (const army of mat.armies || []) {
            if (!army || !army.where) continue;
            if (String(army.where).indexOf('port:') === 0) continue;
            if (!EUGeography.sea(army.where)) continue;
            if ((army.units || []).some(u => u.count > 0 && EURulesData.ARMY.SEA.includes(u.type))) {
                out.add(EUGeography.sea(army.where).name);
            }
        }
        return [...out].sort();
    },

    /** Ships of the Bot on the Main Map, in Sea Zones only (node 3's count). */
    shipCount(state, mat) {
        let n = 0;
        for (const army of mat.armies || []) {
            if (!army || String(army.where).indexOf('port:') === 0) continue;
            n += (army.units || []).reduce((k, u) => k + (EURulesData.ARMY.SEA.includes(u.type) ? u.count : 0), 0);
        }
        return n;
    },

    /**
     * The Home Ports of the Bot: Ports of its own Towns. \"Adjacent to Bot's Ports\"
     * is read through the Port table of the board — the Zones the Port faces.
     * @returns {Array<{province:string, area:string, seas:string[]}>}
     */
    ports(state, mat) {
        const out = [];
        const seen = new Set();
        for (const town of mat.towns || []) {
            const port = EUGeography.port(town.name, state);
            // A Territory is a Port of its own: the table keys it by the Area and
            // prints no Province, so the Town's own name stands in for both.
            const province = port ? (port.province || town.name) : null;
            if (!province || seen.has(province)) continue;
            seen.add(province);
            out.push({ province, area: (port && port.area) || town.name, seas: ((port && port.seas) || []).slice() });
        }
        return out.sort((a, b) => String(a.province).localeCompare(String(b.province)));
    },

    /** The Zones a Bot's Ports face, in the printed order of its Ports. */
    portZones(state, mat) {
        const out = [];
        for (const port of this.ports(state, mat)) {
            for (const z of port.seas) {
                const name = EUGeography.seaName(z);
                if (name && !out.includes(name)) out.push(name);
            }
        }
        return out;
    },

    /** Sea Zones next to a Zone (the Naval Activation's own graph), sorted. */
    near(state, zone) {
        return EUGeography.seaNeighbours(zone).slice().sort();
    },

    /**
     * A Sea Zone is Hostile when it holds a Ship of a Realm at War with the Bot.
     * The table's `naval` refuses any other reading (Ships in a Zone without a War
     * cannot be attacked), so the chart asks only about War.
     * @returns {boolean}
     */
    hostile(state, mat, zone) {
        for (const [key, other] of Object.entries(state.mats || {})) {
            if (!other || other.id === mat.id) continue;
            const atWar = (state.wars || []).some(w => !w.ended
                && ((w.attacker === mat.id && w.defender === other.id)
                    || (w.defender === mat.id && w.attacker === other.id)));
            if (!atWar) continue;
            const ships = (other.armies || []).some(a => a && EUGeography.sea(a.where)
                && EUGeography.sea(a.where).name === zone
                && (a.units || []).some(u => u.count > 0 && EURulesData.ARMY.SEA.includes(u.type)));
            if (ships) return true;
        }
        return false;
    },

    /**
     * Node 1: a Hostile Zone next to the Bot's Ports or Ships. The printed
     * preference — \"adjacent to Bot's Port, then alphabetical\" — is the sort key.
     */
    hostileTargets(state, mat) {
        const near = new Set();
        for (const z of this.portZones(state, mat)) for (const n of this.near(state, z)) near.add(n);
        for (const z of this.zones(state, mat)) for (const n of this.near(state, z)) near.add(n);
        const portZones = new Set(this.portZones(state, mat));
        return [...near]
            .filter(z => this.hostile(state, mat, z))
            .sort((a, b) => (Number(portZones.has(b)) - Number(portZones.has(a))) || a.localeCompare(b));
    },

    /**
     * Node 2: a Zone without the Bot's Ships next to one of its Ports, the one
     * next to the most Trade Nodes first, then alphabetical.
     */
    emptyZoneTargets(state, mat) {
        const mine = new Set(this.zones(state, mat));
        const list = this.portZones(state, mat).filter(z => !mine.has(z));
        return list.sort((a, b) => (this.nodeCount(b) - this.nodeCount(a)) || a.localeCompare(b));
    },

    /** Trade Nodes a Zone lists (the printed table of the seas, `z.nodes`). */
    nodeCount(zone) {
        const row = EUGeography.sea(zone);
        return row && Array.isArray(row.nodes) ? row.nodes.length : 0;
    },

    /**
     * Node 3's No-answer: a Zone without the Bot's Ships next to one of its Ships,
     * the one next to the most Trade Nodes first, then alphabetical.
     */
    extendTargets(state, mat) {
        const mine = new Set(this.zones(state, mat));
        const near = new Set();
        for (const z of mine) for (const n of this.near(state, z)) near.add(n);
        return [...near].filter(z => !mine.has(z))
            .sort((a, b) => (this.nodeCount(b) - this.nodeCount(a)) || a.localeCompare(b));
    },

    /**
     * Node 4: \"Has Ship adjacent to any Pirates? Yes → Remove all Pirates from such
     * Trade Node. (Prefer node with own Merchant, then fewest Merchants)\". A Pirate
     * stands in a Trade Node, and a Node is \"adjacent\" to the Ships in the Zones
     * that list it (`EUTrade.SHIP_ZONES`).
     * @returns {Array<{node:string, zone:string, pirates:number, ownMerchant:boolean}>}
     */
    pirateTargets(state, mat) {
        const mine = new Set(this.zones(state, mat));
        const table = this.merchantTable(state);
        const out = [];
        for (const [nodeId, pirates] of Object.entries((state.trade && state.trade.pirates) || {})) {
            if (!(pirates > 0)) continue;
            const zones = (EUTrade.SHIP_ZONES[nodeId] || []).map(z => EUGeography.seaName(z)).filter(Boolean);
            if (!zones.some(z => mine.has(z))) continue;
            const merchants = table.filter(row => row.node && row.node === nodeId).length;
            out.push({ node: nodeId, zone: zones.find(z => mine.has(z)) || zones[0],
                pirates: Number(pirates),
                ownMerchant: table.some(row => row.seat === mat.id && row.node === nodeId),
                merchants });
        }
        return out.sort((a, b) => (Number(b.ownMerchant) - Number(a.ownMerchant))
            || (a.merchants - b.merchants) || String(a.node).localeCompare(String(b.node)));
    },

    /** The Merchants of the table, one row each: `{seat, node}` (state.trade.merchants). */
    merchantTable(state) {
        const out = [];
        for (const [key, node] of Object.entries((state.trade && state.trade.merchants) || {})) {
            if (!node) continue;
            out.push({ seat: Number(key), node: String(node) });
        }
        return out;
    },

    /**
     * Node 5: the Trade Card the Bot draws, and the topmost node it may trade in.
     * \"All Bots that are eligible to trade in any node listed on this card will
     * trade in the topmost node that they qualify for (for Inland Nodes, Bots also
     * need an adjacent [Town]).\" A Bot is eligible when it has a Merchant, a Key
     * Province in the node, or a Light Ship on a slot of a Zone next to it — the
     * very pieces `EUTrade.power` counts.
     * @returns {{card:any, node:any, distant:boolean, power:number, pirates:number}|null}
     */
    tradeTarget(state, mat) {
        const hand = (state.tradeDraw || []).slice();
        if (!hand.length) return null;
        // The card is the first of the draw: `trade` deals three, and the Bot
        // reads them in the printed order of the deck, as the page says.
        const cards = hand.map(id => EUTrade.card(id)).filter(Boolean);
        for (const card of cards) {
            for (const node of card.nodes || []) {
                if (!this.qualifies(state, mat, node)) continue;
                const distant = this.isDistant(node);
                const pirates = ((state.trade && state.trade.pirates) || {})[node.id] || 0;
                return { card, node, distant, pirates: Number(pirates) || 0,
                    power: (distant ? EURulesData.BOT.NAVAL_TRADE_POWER.distant : EURulesData.BOT.NAVAL_TRADE_POWER.home)
                        - (Number(pirates) || 0) * EURulesData.BOT.NAVAL_PIRATE_POWER };
            }
        }
        return null;
    },

    /** \"For Inland Nodes, Bots also need an adjacent [Town]\": `node.maritime === false`. */
    inland(node) {
        return node && node.maritime === false;
    },

    /** A node the Bot may trade in, by the pieces of `EUTrade.power` (node 5). */
    qualifies(state, mat, node) {
        if (!node) return false;
        const table = this.merchantTable(state);
        if (table.some(row => row.seat === mat.id && row.node === node.id)) return true;
        const owns = name => (mat.towns || []).some(t => EUNpr.areaName(t.name, state)
            && String(t.name).toLowerCase() === String(name).toLowerCase());
        if ((node.provinces || []).some(p => owns(p.name))) return true;
        const ships = (EUTrade.SHIP_ZONES[node.id] || []).length
            && this.zones(state, mat).some(z => (EUTrade.SHIP_ZONES[node.id] || [])
                .map(x => EUGeography.seaName(x)).includes(z));
        if (ships) return true;
        // An Inland Node needs an adjacent Town of the Bot as well.
        if (this.inland(node)) {
            return (node.provinces || []).some(p => owns(p.name))
                || this.adjacentTown(state, mat, node);
        }
        return false;
    },

    /** An Inland Node's Area next to a Town of the Bot: the node's Key Provinces' Areas. */
    adjacentTown(state, mat, node) {
        const mine = new Set((mat.towns || []).map(t => String(EUNpr.areaName(t.name, state) || '').toUpperCase()).filter(Boolean));
        const adj = state.adjacency || {};
        for (const p of node.provinces || []) {
            const area = EUNpr.areaName(p.name, state);
            if (!area) continue;
            const near = [area, ...((adj[area]) || [])].map(a => String(a).toUpperCase());
            if (near.some(a => mine.has(a))) return true;
        }
        return false;
    },

    /** A Distant node: its Province lies on a Distant Continent (§02 map board). */
    isDistant(node) {
        const area = (node.provinces || []).map(p => EUGeography.area(p.name)).find(Boolean);
        return !!(area && area.distant);
    },

    /**
     * Node 6: \"Has < 3 Colonial [Claims] and any Ship in, or adjacent to, an
     * Explorable Sea Zone?\" An Explorable Zone faces a Territory (a circled number
     * with no Province, §02). Read from the Port table, which lists the Zones each
     * Port faces.
     */
    exploreable(state, mat) {
        if (EUColonies.colonialClaims(state, mat).length >= EURulesData.BOT.NAVAL_EXPLORE_CLAIMS) return false;
        const zones = new Set(this.zones(state, mat));
        for (const z of this.zones(state, mat)) for (const n of this.near(state, z)) zones.add(n);
        return this.explorableZones(state).some(z => zones.has(z));
    },

    /** Every Sea Zone that touches a Territory (a circled-number Area with no Province). */
    explorableZones(state) {
        if (this._explorable) return this._explorable;
        const out = new Set();
        for (const [name, port] of Object.entries(EUGeography.snapshot(state).ports || {})) {
            const area = EUGeography.area(port.area, state);
            if (area && Number.isFinite(area.territory)) for (const z of port.seas || []) out.add(EUGeography.seaName(z));
        }
        this._explorable = [...out].filter(Boolean);
        return this._explorable;
    },

    /**
     * The record of what this Turn has done on the page: the node the chart
     * stands on and whether a Ship token was placed. "Has placed a Ship this
     * Turn?" (node 6) needs it, and it dies with the Turn.
     */
    turn(state, mat) {
        const turn = state.turn.naval = state.turn.naval || {};
        const mine = turn[mat.id] = turn[mat.id] || {};
        mine.node = Number.isFinite(mine.node) ? mine.node : this.N.START;
        mine.placed = !!mine.placed;
        return mine;
    },

    /** Follow an arrow after a step was taken: the node the chart stands on now. */
    advance(state, mat, step) {
        const turn = this.turn(state, mat);
        turn.node = step && Number.isFinite(step.next) ? step.next : null;
        if (step && step.step === 'place') turn.placed = true;
        return turn;
    },

    /**
     * One walk of the page. Every answer names a step of the table, and a step
     * names the node it leads to (a `next` of null closes the page).
     * @returns {{step:string, node:number, page:number, why:string, [k:string]:any}}
     */
    plan(state, seat) {
        const mat = state.mats[seat];
        const PAGE = EURulesData.BOT.PAGE.NAVAL;
        const at = (node, rest) => Object.assign({ node, page: PAGE }, rest);
        if (!mat) return at(this.N.START, { step: 'end', why: 'у места нет планшета' });
        const turn = this.turn(state, mat);
        let node = Number.isFinite(turn.node) ? turn.node : this.N.START;
        for (let i = 0; i <= Object.keys(this.N).length + 1; i++) {
            const step = this.walk(state, mat, node, turn);
            if (!step) return at(node, { step: 'end', why: 'узел ' + node + ' не дал ответа' });
            if (step.step !== 'goto') return at(node, step);
            if (!Number.isFinite(step.next)) break;
            node = step.next;
        }
        return at(node, { step: 'end', why: 'схема зациклилась на узлах — ход кончен' });
    },

    /**
     * One Question of the page and the arrow its printed answer follows.
     * @returns {{step:string, next?:number|null, why:string, [k:string]:any}}
     */
    walk(state, mat, node, turn) {
        const N = this.N;
        switch (node) {
            // 1. "Any Hostile Sea Zone adjacent to Bot's Ports or Ships?"
            case N.START: {
                const hostile = this.hostileTargets(state, mat);
                if (hostile.length) {
                    return { step: 'battle', zone: hostile[0], next: null,
                        why: 'узел 1: враждебная зона ' + hostile[0] + ' рядом с портом или кораблём' };
                }
                return { step: 'goto', next: N.EMPTY_ZONE, why: 'узел 1: враждебной зоны нет — к узлу 2' };
            }
            // 2. "Any Sea Zone without Bot's Ships adjacent to Bot's Ports?"
            case N.EMPTY_ZONE: {
                const empty = this.emptyZoneTargets(state, mat);
                if (empty.length) {
                    return { step: 'place', zone: empty[0], next: N.PIRATES,
                        why: 'узел 2: пустая зона ' + empty[0] + ' рядом с портом' };
                }
                return { step: 'goto', next: N.FIVE_SHIPS, why: 'узел 2: пустой зоны нет — к узлу 3' };
            }
            // 3. "Has 5+ Ships on Main Map?"
            case N.FIVE_SHIPS: {
                if (this.shipCount(state, mat) >= EURulesData.BOT.NAVAL_SHIPS) {
                    return { step: 'goto', next: N.PIRATES, why: 'узел 3: кораблей 5+ — к узлу 4' };
                }
                const extend = this.extendTargets(state, mat);
                if (extend.length) {
                    return { step: 'place', zone: extend[0], next: N.PIRATES,
                        why: 'узел 3: зона ' + extend[0] + ' рядом с кораблём' };
                }
                return { step: 'goto', next: N.TRADE, why: 'узел 3: кораблей меньше пяти, зоны рядом нет — к узлу 5' };
            }
            // 4. "Has Ship adjacent to any Pirates?"
            case N.PIRATES: {
                const pirates = this.pirateTargets(state, mat);
                if (pirates.length) {
                    return { step: 'pirates', ...pirates[0], next: null,
                        why: 'узел 4: пираты в ' + pirates[0].node };
                }
                return { step: 'goto', next: N.TRADE, why: 'узел 4: пиратов рядом нет — к узлу 5' };
            }
            // 5. "Draw a Trade Card" — the Bot's share of a Trade Action it
            //    cannot take (it has no Monarch Power).
            case N.TRADE: {
                const trade = this.tradeTarget(state, mat);
                if (trade) {
                    return { step: 'trade', card: trade.card, node: trade.node, next: N.PLACED_SHIP,
                        power: trade.power, pirates: trade.pirates,
                        why: 'узел 5: торговая карта ' + trade.card.id + ' — узел ' + trade.node.name };
                }
                return { step: 'goto', next: N.PLACED_SHIP, why: 'узел 5: торговать нечем — к узлу 6' };
            }
            // 6. "Has placed a Ship this Turn? No → EXPLORE when it can."
            case N.PLACED_SHIP: {
                if (turn.placed) {
                    return { step: 'end', next: null, why: 'узел 6: корабль выставлен — END TURN' };
                }
                if (this.exploreable(state, mat)) {
                    return { step: 'explore', next: null,
                        why: 'узел 6: меньше трёх колониальных щитов и есть корабль у исследуемой зоны' };
                }
                return { step: 'end', next: null, why: 'узел 6: корабль не выставлен, искать нечего — END TURN' };
            }
            default:
                return { step: 'end', next: null, why: 'узел ' + node + ' на этой странице не напечатан' };
        }
    },
};

EUBotNaval.NODE = EUBotNaval.N;
