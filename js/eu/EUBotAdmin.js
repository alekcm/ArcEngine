// EUBotAdmin.js — the five administrative charts of the Solo & Bot booklet:
// Unrest, Convert, Focus and Idea (p. 14) and Spy (p. 13).
//
// Each page is a short flowchart, and each Question is answered by the board —
// never by a preference of this file. Where the page prints an order of choice
// ("Prefer Capital, then Large [Town]"), that order is the sort key; where it
// prints none, the Choice Processes of p. 3 decide: alphabetical, or a die.
//
// What the charts touch, in the words of the table:
//   Unrest  — the Unrest of the Realm's own Towns, and its Core tokens;
//   Convert — the Religions of the Areas (`EURules.faiths`) and §15.3's
//             Religious Dissent (`EURules.dissent`);
//   Focus   — the four Focus Areas of the Bot Mat and the Cubes standing in
//             them, plus the Milestones of the Age;
//   Idea    — the Idea display and the Bot's own Idea Track;
//   Spy     — the Unrest of an Opponent's Towns and the Rebel Dice.
//
// Nothing is guessed: a node whose question the table cannot answer says so and
// ends the page, which is what the printed "Perform second Action instead" and
// "END TURN" are, seen from this side.
/* global EU_DATA, EURulesData, EURules, EURebels, EUGeography, EUState, EUColonies, EUBotNaval, EUTrade, EUNpr */

const EUBotAdmin = {
    N: {
        UNREST: EURulesData.BOT.NODE.UNREST,
        CONVERT: EURulesData.BOT.NODE.CONVERT,
        FOCUS: EURulesData.BOT.NODE.FOCUS,
        IDEA: EURulesData.BOT.NODE.IDEA,
        SPY: EURulesData.BOT.NODE.SPY,
        EXPLORE: EURulesData.BOT.NODE.EXPLORE,
    },

    /** The Focus Areas the Bot Mat prints ("Economic", "Expansion", …). */
    FOCUSES: EURulesData.BOT.FOCUS_AREAS,

    /** The Milestone category each Focus Area scores (p. 14, node 3). */
    FOCUS_MILESTONE: EURulesData.BOT.FOCUS_MILESTONE,

    /** The Focus a Bot Card names ("Focus (Eco)" -> "Economic"), or null. */
    focusOf(action) {
        const hit = /focus\s*\(([^)]+)\)/i.exec(String(action || ''));
        if (!hit) return null;
        const word = hit[1].trim().toLowerCase();
        return EUBotAdmin.FOCUSES.find(f => f.toLowerCase().indexOf(word.slice(0, 3)) === 0) || null;
    },

    /**
     * The Focus Areas of a mat: `{ Economic: {cubes}, … }`. The Cubes are the
     * Bot Power the page banks in the Area until a Milestone is scored.
     * @returns {Record<string, {cubes:number}>}
     */
    focus(state, mat) {
        void state;
        mat.focus = mat.focus || {};
        for (const name of EUBotAdmin.FOCUSES) {
            if (!mat.focus[name]) mat.focus[name] = { cubes: 0 };
        }
        return mat.focus;
    },

    /**
     * The record of one Turn of a chart: the node it stands on and the steps it
     * took. It dies with the Turn (the table drops `state.turn.charts` when the
     * Turn passes), so a page never leaks into the next Turn.
     */
    turn(state, mat, which) {
        const book = state.turn.charts = state.turn.charts || {};
        const key = mat.id + ':' + which;
        const mine = book[key] = book[key] || {};
        const nodes = EUBotAdmin.N[which.toUpperCase()];
        mine.node = Number.isFinite(mine.node) ? mine.node : nodes.START;
        if (!Array.isArray(mine.done)) mine.done = [];
        return mine;
    },

    /** Follow an arrow: the node the chart stands on after a step. */
    advance(state, mat, which, step) {
        const turn = EUBotAdmin.turn(state, mat, which);
        turn.node = step && Number.isFinite(step.next) ? step.next : null;
        if (step && step.done) turn.done.push(step.done);
        return turn;
    },

    /** Has the Bot placed a Ship this Turn? (Explore's own record, shared with Naval.) */
    placedShip(state, mat) {
        const naval = (state.turn.naval || {})[mat.id] || {};
        return !!naval.placed;
    },

    /**
     * Every Area the Realm Owns a Town or Vassal in, by the Area's printed name.
     * @returns {string[]} sorted, so a seed replays the same game
     */
    ownAreas(state, mat) {
        void state;
        const out = new Set();
        for (const town of (mat.towns || []).concat(mat.vassals || [])) {
            const area = town.area ? String(town.area).toUpperCase() : null;
            if (area) out.add(area);
        }
        return [...out].sort();
    },

    /** The Tax Value of the Towns the Realm Owns in one Area (§7.5: small 1, large 2). */
    taxIn(mat, area) {
        return (mat.towns || []).filter(t => String(t.area || '').toUpperCase() === area)
            .reduce((n, t) => n + (t.size === 'large' ? 2 : 1), 0);
    },

    // -----------------------------------------------------------------------
    //  p. 14 — Unrest Action
    // -----------------------------------------------------------------------

    /**
     * Unrest node 1: "Owns any Provinces with [Unrest]? Yes → Remove [Unrest]
     * from 2 Provinces Owned by Bot. (Prefer Capital, then Large [Town])".
     * @returns {Array<{name:string, area:string}>} the Towns to clear, best first
     */
    unrestTargets(state, mat) {
        void state;
        const rows = (mat.towns || []).filter(t => t.unrest === true);
        const rank = t => (t.capital ? 0 : t.size === 'large' ? 1 : 2);
        return rows.slice().sort((a, b) => rank(a) - rank(b)
            || String(a.name).localeCompare(String(b.name)));
    },

    /**
     * Unrest nodes 2-4: an eligible Core Area is one the Realm Owns every
     * Province of (rules/07 "Core tokens") and none of its Cores yet.
     * @returns {{area:string, tax:number}|null} the best new Core Area, or null
     */
    bestCoreArea(state, mat) {
        const cores = new Set((mat.cores || []).map(a => String(a).toUpperCase()));
        let best = null;
        for (const area of EUBotAdmin.ownAreas(state, mat)) {
            if (cores.has(area)) continue;
            if (!EURules.ownsAllProvinces(state, mat.id, area)) continue;
            const tax = EUBotAdmin.taxIn(mat, area);
            if (!best || tax > best.tax) best = { area, tax };
        }
        return best;
    },

    /** The lowest-tax Core Area in play, the one node 3 removes. */
    worstCoreArea(state, mat) {
        const rows = (mat.cores || []).map(area => {
            const key = String(area).toUpperCase();
            return { area: key, tax: EUBotAdmin.taxIn(mat, key) };
        });
        rows.sort((a, b) => a.tax - b.tax || a.area.localeCompare(b.area));
        return rows[0] || null;
    },

    // -----------------------------------------------------------------------
    //  p. 14 — Convert Action
    // -----------------------------------------------------------------------

    /** The Areas whose faith differs from the Realm's (§15.3, its own reader). */
    dissentAreas(state, mat) {
        const read = EURules.dissent(state, mat.id);
        return (read.areas || []).slice().sort((a, b) => a.area.localeCompare(b.area));
    },

    /** "All Provinces in a dissenting Area Owned by Bot, or by same-religion Realms?" */
    canConvert(state, mat, area) {
        const read = EURules.convertCheck(state, mat.id, area);
        return !!read.ok;
    },

    /** The religion most Areas of the Realm follow (Change State Religion, §15.2). */
    majorityFaith(state, mat) {
        const faiths = EURules.faiths(state);
        const mine = new Set(EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()));
        const tally = new Map();
        for (const area of mine) {
            const faith = faiths[area];
            if (!faith || faith === 'diverse') continue;
            tally.set(faith, (tally.get(faith) || 0) + 1);
        }
        const rows = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        return rows[0] ? rows[0][0] : null;
    },

    // -----------------------------------------------------------------------
    //  p. 13 — Spy Action
    // -----------------------------------------------------------------------

    /** The Realms the Bot is at War with, by realm id (sorted). */
    enemies(state, mat) {
        const out = [];
        for (const war of state.wars || []) {
            if (war.ended) continue;
            if (war.attacker === mat.id) out.push(war.defender);
            else if (war.defender === mat.id) out.push(war.attacker);
        }
        return [...new Set(out)].sort();
    },

    /** The Towns of a Realm, read from its mat (`null` for an NPR). */
    matOf(state, realmId) {
        return Object.values(state.mats || {}).find(m => m && m.id === realmId) || null;
    },

    /**
     * The Unrest of a Realm's Towns — the number the Spy chart's first Question
     * counts ("Opponent has 3+ [Unrest]?").
     * @returns {number}
     */
    unrestCount(state, realmId) {
        const mat = EUBotAdmin.matOf(state, realmId);
        if (!mat) return 0;
        return EURebels.unrestAreas(mat).reduce((n, a) => n + (a.unrest || 0), 0);
    },

    /** The Towns of the Opponent that can take the Covert Action's Unrest. */
    spyTargets(state, mat, enemyId) {
        void mat;
        const other = EUBotAdmin.matOf(state, enemyId);
        if (!other) return [];
        const rows = (other.towns || []).filter(t => !t.unrest);
        const rank = t => (t.capital ? 0 : t.size === 'large' ? 1 : 2);
        return rows.slice().sort((a, b) => rank(a) - rank(b)
            || String(a.name).localeCompare(String(b.name)));
    },

    // -----------------------------------------------------------------------
    //  p. 14 — Focus and Idea
    // -----------------------------------------------------------------------

    /** The Milestone of the Age whose category matches a Focus Area, or null. */
    milestoneFor(state, focus) {
        const category = EUBotAdmin.FOCUS_MILESTONE[focus];
        if (!category) return null;
        return (state.milestones || []).find(m => m.category === category) || null;
    },

    /**
     * An unresearched Idea of the display whose deck matches a Focus Area, best
     * first (the page's own preference: unresearched, then random — this walks
     * the display's printed order, so a replay deals the same game).
     * @returns {string|null} the Idea id
     */
    ideaFor(state, mat, focus, seat) {
        const deck = EURulesData.BOT.FOCUS_DECK[focus];
        if (!deck) return null;
        const book = state.ideas || { display: { adm: [], dip: [], mil: [] }, researched: {} };
        const ids = (book.display && book.display[deck]) || [];
        return ids.find(id => !(book.researched[id] || []).includes(seat)
            && !EURules.governmentIdeaBlocked(state, mat, id)) || null;
    },

    // -----------------------------------------------------------------------
    //  p. 13 — Explore Action
    // -----------------------------------------------------------------------

    /** The Colonial Claims the Realm holds (a Claim on a vacant Territory). */
    colonialClaims(state, mat) {
        return EUColonies.colonialClaims(state, mat);
    },

    /**
     * Node 2: "Vacant Territory with a \"1\" adjacent to Bot's [Town]?" — a
     * Territory that a roll of 1 discovers, with no Claim of the Realm's on it and
     * a Town of the Realm in an Area next to it.
     * @returns {string[]} the Territories, sorted
     */
    territoriesNextToTowns(state, mat) {
        return this.discoveryTargets(state, { ...mat, armies: [] }, 1).map(t => t.id);
    },
    territoriesNextToShips(state, mat) {
        return this.discoveryTargets(state, { ...mat, towns: [], colonies: [] }, 1).map(t => t.id);
    },

    /** A Bot must discover next to an actual Town or Ship, never Influence alone. */
    discoveryTargets(state, mat, number = null) {
        const own = new Set((mat.towns || []).map(t => t.area || EUNpr.areaName(t.name, state))
            .concat((mat.colonies || []).map(c => c.area)).map(EUColonies.upper));
        const ships = new Set(EUBotNaval.zones(state, mat)), claims = new Set((mat.claims || []).map(EUColonies.upper));
        const near = area => [...EUColonies.near(state, area)].some(a => own.has(a)) || own.has(area);
        const bySea = area => EUColonies.hasQftNW(mat) && [...EUColonies.seasOfArea(area, state)].some(z => ships.has(z));
        if (number !== null) return EUColonies.territories(state).filter(([area, n]) => n === number && !claims.has(area)
            && EUColonies.vacant(state, area) && !EURules.isOffLimits(state, area) && (near(area) || bySea(area)))
            .map(([area]) => ({ id: area, area, territory: true })).sort((a, b) => a.id.localeCompare(b.id));
        return Object.values(EUGeography.snapshot(state).provinces)
            .filter(p => EUGeography.area(p.area, state)?.distant && !EURules.isOffLimits(state, p.area)
                && !claims.has(EUColonies.upper(p.name)) && !claims.has(p.area) && !own.has(p.area) && (near(p.area) || bySea(p.area)))
            .map(p => ({ id: p.name, area: p.area, territory: false, near: near(p.area),
                tax: EUNpr.baseTax(state, EURules.provinceOwnerId(state, p.name)) || 0 }))
            .sort((a, b) => Number(b.near) - Number(a.near) || b.tax - a.tax || a.id.localeCompare(b.id));
    },

    newExplorableZones(state, mat) {
        const claims = new Set((mat.claims || []).map(EUColonies.upper));
        const own = new Set((mat.towns || []).map(t => t.name).concat((mat.colonies || []).map(c => c.area)).map(EUColonies.upper));
        const targets = EUGeography.snapshot(state).areas.filter(a => a.distant && !claims.has(a.name) && !own.has(a.name)
            && !EURules.isOffLimits(state, a.name) && (Number.isFinite(a.territory) ? EUColonies.vacant(state, a.name)
                : (a.provinces || []).some(p => !own.has(EUColonies.upper(p.name || p)) && !claims.has(EUColonies.upper(p.name || p)))));
        return [...new Set(targets.flatMap(a => [...EUColonies.seasOfArea(a.name, state)]))];
    },

    placementZones(state, mat) {
        const mine = new Set(EUBotNaval.zones(state, mat));
        return [...new Set(EUBotNaval.portZones(state, mat).concat([...mine].flatMap(z => EUBotNaval.near(state, z))))]
            .filter(z => !mine.has(z) && !EURules.isOffLimits(state, z))
            .filter(z => EUColonies.hasQftNW(mat) || !EUBotNaval.distantZone(state, z)).sort();
    },

    /** Node 4: prefer a newly reachable Distant Trade Node, then alphabetical. */
    exploreShipZone(state, mat) {
        if (this.placedShip(state, mat)) return null;
        const targets = new Set(this.newExplorableZones(state, mat));
        const known = new Set(EUBotNaval.zones(state, mat).flatMap(z => EUGeography.sea(z)?.nodes || []));
        const fresh = z => (EUGeography.sea(z)?.nodes || []).some(n => !known.has(n));
        return this.placementZones(state, mat).filter(z => targets.has(z))
            .sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || a.localeCompare(b))[0] || null;
    },

    /** Node 9: the Colonial Claims connected to the Capital by Towns and Ships. */
    connectedClaims(state, mat) {
        return EUColonies.colonialClaims(state, mat).filter(c => EUColonies.connected(state, mat, c));
    },

    /** A shortest path toward a new explorable zone (node 8), or a Claim
     * connection (node 9). The first placed token must join the current chain. */
    helpZone(state, mat, connect = false) {
        if (this.placedShip(state, mat)) return null;
        const targets = connect ? EUColonies.colonialClaims(state, mat).flatMap(c => [...EUColonies.seasOfArea(c, state)]) : this.newExplorableZones(state, mat);
        if (!targets.length) return null;
        const distance = start => {
            const q = [[start, 0]], seen = new Set([start]);
            for (let i = 0; i < q.length; i++) {
                const [z, d] = q[i]; if (targets.includes(z)) return d;
                for (const n of EUBotNaval.near(state, z)) if (!seen.has(n)) { seen.add(n); q.push([n, Number(d) + 1]); }
            }
            return Infinity;
        };
        const best = Math.min(...EUBotNaval.zones(state, mat).map(distance),
            ...EUBotNaval.portZones(state, mat).map(z => distance(z) + 1));
        const choices = this.placementZones(state, mat).map(zone => ({ zone, distance: distance(zone) }))
            .filter(r => r.distance < best && (connect || r.distance <= EURulesData.BOT.EXPLORE_SHIP_REACH))
            .sort((a, b) => a.distance - b.distance || a.zone.localeCompare(b.zone));
        return choices[0]?.zone || null;
    },

};

/**
 * The opening Questions of each page that are read from the board only: a node
 * whose answer is a fact, not a step. Kept apart so the walk reads as the page.
 * @param {'unrest'|'convert'|'focus'|'idea'|'spy'} which
 * @returns {Array<number>} the nodes that are questions
 */
EUBotAdmin.QUESTION_NODES = {
    unrest: ['START', 'CORES', 'SWAP'],
    convert: ['START', 'RELIGION', 'AREA'],
    focus: ['START', 'CUBES', 'MILESTONE'],
    idea: ['START', 'FOCUS_MATCH', 'ROLL'],
    spy: ['START', 'WAR_OPPONENT', 'WAR_NPR'],
};

/**
 * Walk one page. Each chart shares the same shape: a Question, the arrow its
 * printed answer follows, and a step of the table where the page names one.
 * @param {'unrest'|'convert'|'focus'|'idea'|'spy'} which
 * @returns {{step:string, node:number, page:number, why:string, [k:string]:any}}
 */
EUBotAdmin.plan = function plan(state, seat, which) {
    const mat = state.mats[seat];
    const page = EURulesData.BOT.PAGE[which.toUpperCase()];
    if (!mat) return { step: 'end', node: 0, page, why: 'у места нет планшета' };
    const nodes = EUBotAdmin.N[which.toUpperCase()];
    const turn = EUBotAdmin.turn(state, mat, which);
    let node = Number.isFinite(turn.node) ? turn.node : nodes.START;
    // The Bot Card that opened the page, for the Focus and Idea charts that read
    // it (its Focus name and the Power it cost).
    const opened = mat.botChartCard || null;
    for (let i = 0; i <= Object.keys(nodes).length + 2; i++) {
        const step = EUBotAdmin.walk(state, mat, which, node, turn, opened);
        if (!step) return { step: 'end', node, page, why: 'узел ' + node + ' не дал ответа' };
        if (step.step !== 'goto') return Object.assign({ node, page }, step);
        if (!Number.isFinite(step.next)) break;
        node = step.next;
    }
    return { step: 'end', node, page, why: 'схема зациклилась на узлах — ход кончен' };
};

/**
 * One Question of a page and the arrow its printed answer follows.
 * @returns {{step:string, next?:number|null, why:string, [k:string]:any}|null}
 */
EUBotAdmin.walk = function walk(state, mat, which, node, turn, opened) {
    const N = EUBotAdmin.N[which.toUpperCase()];
    const A = EUBotAdmin;
    const BOT = EURulesData.BOT;
    if (which === 'unrest') {
        switch (node) {
            // 1. "Owns any Provinces with [Unrest]? Yes → Remove [Unrest] from 2
            //    Provinces Owned by Bot. (Prefer Capital, then Large [Town])"
            case N.START: {
                const rows = A.unrestTargets(state, mat);
                if (!rows.length) return { step: 'goto', next: N.CORES, why: 'узел 1: беспокойства в своих городах нет — к узлу 2' };
                return { step: 'clearUnrest', areas: rows.slice(0, BOT.UNREST_REMOVE).map(t => t.area),
                    next: null, why: 'узел 1: снять беспокойство в ' + rows.slice(0, BOT.UNREST_REMOVE)
                        .map(t => t.name).join(', ') };
            }
            // 2. "Has < 2 [Cores] in play, and can place a [Core]?"
            case N.CORES: {
                const cores = (mat.cores || []).length;
                const best = A.bestCoreArea(state, mat);
                if (cores < BOT.UNREST_CORES && best) {
                    return { step: 'goto', next: N.PLACE_CORE,
                        why: 'узел 2: ядер меньше двух, область ' + best.area + ' годится — к узлу 4' };
                }
                return { step: 'goto', next: N.SWAP, why: 'узел 2: ядер не меньше двух или области нет — к узлу 3' };
            }
            // 3. "Owns all Provinces in eligible Area with higher total Tax Value
            //    than any current [Core] Area? Yes → Remove [Core] … → node 4"
            case N.SWAP: {
                const worst = A.worstCoreArea(state, mat);
                const best = A.bestCoreArea(state, mat);
                if (worst && best && best.tax > worst.tax) {
                    return { step: 'swapCore', remove: worst.area, place: best.area,
                        next: null, why: 'узел 3: ' + best.area + ' богаче ядра ' + worst.area + ' — ядро меняется' };
                }
                return { step: 'end', next: null,
                    why: 'узел 3: богаче ядра нет — вместо этого второе действие карты' };
            }
            // 4. "Place [Core] in eligible Area with highest total Tax Value.¹"
            case N.PLACE_CORE: {
                const best = A.bestCoreArea(state, mat);
                if (!best) return { step: 'end', next: null, why: 'узел 4: подходящей области нет' };
                return { step: 'placeCore', area: best.area, next: null,
                    why: 'узел 4: ядро в ' + best.area + ' (налог ' + best.tax + ')' };
            }
            default:
                return null;
        }
    }
    if (which === 'convert') {
        switch (node) {
            // 1. "Any Areas with Religious Dissent?"
            case N.START: {
                const areas = A.dissentAreas(state, mat);
                if (!areas.length) return { step: 'end', next: null, why: 'узел 1: разномыслия нет — вместо этого второе действие карты' };
                return { step: 'goto', next: N.RELIGION,
                    why: 'узел 1: разномыслие в ' + areas.map(a => a.area).join(', ') + ' — к узлу 2' };
            }
            // 2. "Is Catholic and all its Areas are Protestant, or vice versa?"
            case N.RELIGION: {
                const faith = String(mat.religion || '').toLowerCase();
                const mine = new Set(EURules.landOf(state, mat).map(p => String(p.area || '').toUpperCase()));
                const faiths = EURules.faiths(state);
                const held = [...mine].map(a => faiths[a]).filter(Boolean);
                const opposite = faith === 'catholic' ? 'protestant' : faith === 'protestant' ? 'catholic' : null;
                if (opposite && held.length && held.every(f => f === opposite)) {
                    return { step: 'changeReligion', religion: opposite, next: null,
                        why: 'узел 2: все области ' + opposite + ', а держава ' + faith + ' — смена веры' };
                }
                return { step: 'goto', next: N.AREA, why: 'узел 2: половины нет — к узлу 3' };
            }
            // 3. "All Provinces in a dissenting Area Owned by Bot, or by Realms
            //    with same State Religion? Yes → Convert Area to State Religion."
            case N.AREA: {
                const areas = A.dissentAreas(state, mat);
                const usable = areas.find(a => A.canConvert(state, mat, a.area));
                if (!usable) {
                    return { step: 'end', next: null,
                        why: 'узел 3: ни одна разномыслящая область не подходит — вместо этого второе действие карты' };
                }
                return { step: 'convertArea', area: usable.area, next: null,
                    why: 'узел 3: ' + usable.area + ' обращается в ' + mat.religion };
            }
            default:
                return null;
        }
    }
    if (which === 'focus') {
        const focusName = (opened && A.focusOf(opened.action)) || null;
        const focus = A.focus(state, mat);
        // Node 1: "[Cube] in any Focus area already? Yes → Place the [Bot Power]
        // spent in this Focus area. No → Place it in the Focus area named on the
        // card." The Power is the cost of the card that opened the page.
        const spent = Math.max(EURulesData.BOT.FOCUS_MIN_POWER, (opened && opened.paid) | 0);
        const target = (A.FOCUSES.find(f => focus[f] && focus[f].cubes > 0)) || focusName || null;
        switch (node) {
            case N.START: {
                if (!target) return { step: 'end', next: null, why: 'узел 1: ни жетонов на планшете, ни Focus на карте' };
                return { step: 'placeCube', focus: target, amount: spent, next: null,
                    why: 'узел 1: ' + spent + ' силы в Focus ' + target };
            }
            // The page's nodes 2-4 are one printed outcome: the Cube is placed, and
            // when the Area now holds enough of them the Milestone is scored. They
            // are read in the same step because the placement is its own command.
            case N.CUBES:
            case N.MILESTONE:
            case N.DISCARD: {
                const have = (focus[target] ? focus[target].cubes : 0);
                const need = EURulesData.BOT.FOCUS_CUBES;
                if (have < need) {
                    return { step: 'end', next: null,
                        why: 'узлы 2-4: жетонов ' + have + ' из ' + need + ' — карта откладывается' };
                }
                const milestone = A.milestoneFor(state, target);
                if (milestone && !milestone.scored.includes(Number(Object.keys(state.mats).find(k => state.mats[k] === mat)))) {
                    return { step: 'scoreFocus', focus: target, milestone: milestone.id,
                        power: EURulesData.BOT.FOCUS_MILESTONE_POWER, next: null,
                        why: 'узлы 2-4: веха «' + milestone.title + '» — счёт и 2 силы' };
                }
                return { step: 'scoreFocus', focus: target, milestone: null,
                    prestige: EURulesData.BOT.FOCUS_MILESTONE_PRESTIGE, next: null,
                    why: 'узлы 2-4: вехи такого типа нет — 3 престижа, жетоны снимаются' };
            }
            default:
                return null;
        }
    }
    if (which === 'idea') {
        // Node 1: "[Cube] in any Focus area other than Economic?" — the Area the
        // chart names is the one holding Cubes; the Roll of node 3 picks one when
        // no Cube settles it.
        const focus = A.focus(state, mat);
        const withCubes = A.FOCUSES.filter(f => focus[f] && focus[f].cubes > 0);
        const other = withCubes.filter(f => f !== 'Economic');
        switch (node) {
            case N.START: {
                if (other.length) return { step: 'goto', next: N.FOCUS_MATCH,
                    why: 'узел 1: жетон в Focus ' + other[0] + ' — к узлу 2' };
                return { step: 'goto', next: N.ROLL, why: 'узел 1: жетонов вне Economic нет — к узлу 3' };
            }
            case N.FOCUS_MATCH: {
                for (const name of other.concat(withCubes)) {
                    const idea = A.ideaFor(state, mat, name, state.turn.seat);
                    if (!idea) continue;
                    return { step: 'research', idea, next: null,
                        why: 'узел 2: у Focus ' + name + ' есть неисследованная идея ' + idea };
                }
                return { step: 'goto', next: N.ROLL, why: 'узел 2: подходящей идеи нет — к узлу 3' };
            }
            case N.ROLL: {
                // "1–2: Administrative, 3–4: Diplomatic, 5–6: Military". The die is
                // rolled once and kept on the mat, so the walk can be asked twice.
                if (!Number.isFinite(mat.ideaRoll)) {
                    mat.ideaRoll = 1 + EUState.pick(state, EURulesData.BOT.CHART_DIE);
                }
                const roll = mat.ideaRoll;
                const decks = ['adm', 'dip', 'mil'];
                const pick = decks[Math.min(decks.length - 1,
                    Math.floor((roll - 1) / EURulesData.BOT.IDEA_ROLL_FACES))];
                const name = A.FOCUSES.find(f => EURulesData.BOT.FOCUS_DECK[f] === pick) || A.FOCUSES[0];
                const idea = A.ideaFor(state, mat, name, state.turn.seat);
                if (!idea) return { step: 'end', next: null,
                    why: 'узел 3: бросок ' + roll + ' — Focus ' + name + ', но идей этого типа на витрине нет' };
                return { step: 'research', idea, next: null,
                    why: 'узел 3: бросок ' + roll + ' — Focus ' + name + ', идея ' + idea };
            }
            case N.PICK:
                return { step: 'end', next: null, why: 'узел 4: идея выбрана выше' };
            default:
                return null;
        }
    }
    if (which === 'explore') {
        const K = EUColonies;
        const B = EURulesData.BOT;
        switch (node) {
            // 1. "Has 3+ Colonial [Claims]? Yes → 9. No → 2."
            case N.START: {
                const claims = A.colonialClaims(state, mat);
                if (claims.length >= B.EXPLORE_CLAIM_LIMIT) {
                    return { step: 'goto', next: N.CONNECTED,
                        why: 'узел 1: колониальных щитов ' + claims.length + ' — к узлу 9' };
                }
                return { step: 'goto', next: N.VACANT_ONE, why: 'узел 1: щитов меньше трёх — к узлу 2' };
            }
            // 2. "Vacant Territory with a \"1\" adjacent to Bot's [Town]?"
            case N.VACANT_ONE: {
                const list = A.territoriesNextToTowns(state, mat);
                if (list.length) {
                    return { step: 'goto', next: N.ROLL,
                        why: 'узел 2: вакантная территория «1» ' + list[0] + ' рядом с городом — к узлу 5' };
                }
                return { step: 'goto', next: N.QUEST, why: 'узел 2: такой территории нет — к узлу 3' };
            }
            // 3. "Has \"Quest for the New World\" Idea? Yes → 4. No → Research it for free → END TURN."
            case N.QUEST: {
                const face = ((typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.ideas) || [])
                    .find(i => i.title === B.EXPLORE_IDEA);
                if (face && (mat.ideas || []).includes(face.id)) {
                    return { step: 'goto', next: N.VACANT_SHIP, why: 'узел 3: «' + B.EXPLORE_IDEA + '» уже есть — к узлу 4' };
                }
                return { step: 'quest', idea: face ? face.id : null, next: null,
                    why: 'узел 3: идея не исследована — бесплатное исследование и конец хода' };
            }
            // 4. "Vacant Territory with a \"1\" adjacent to Bot's Ships? Yes → 5.
            //    No → Can place a Ship where it can Explore? Yes → place it → 5
            //    (a Naval Battle instead ends the Turn). No → 8."
            case N.VACANT_SHIP: {
                const list = A.territoriesNextToShips(state, mat);
                if (list.length) {
                    return { step: 'goto', next: N.ROLL,
                        why: 'узел 4: территория «1» ' + list[0] + ' рядом с кораблём — к узлу 5' };
                }
                if (A.placedShip(state, mat)) {
                    return { step: 'goto', next: N.SHIP_HELP, why: 'узел 4: корабль уже выставлен — к узлу 8' };
                }
                const zone = A.exploreShipZone(state, mat);
                if (zone) {
                    return { step: 'sail', zone, next: N.ROLL, explore: true,
                        why: 'узел 4: корабль в ' + zone + ' открывает исследование — к броску' };
                }
                return { step: 'goto', next: N.SHIP_HELP, why: 'узел 4: искать нечем и ставить некуда — к узлу 8' };
            }
            // 5. "Roll Exploration die: 1 or 2 → 6. 2 [skull] or 3 [skull] → pay 1
            //    [Bot Power] → 6, or remove a Ship and END TURN."
            case N.ROLL:
                return { step: 'rollExplore', next: N.MATCH, why: 'узел 5: бросить кубик исследования на сервере' };
            case N.MATCH: {
                const face = mat.exploreRoll;
                if (!face) return { step: 'goto', next: N.ROLL, why: 'сначала нужен бросок исследования' };
                const territory = A.discoveryTargets(state, mat, face.n)[0];
                const province = !territory && A.discoveryTargets(state, mat)[0];
                const target = territory || province;
                if (target) return { step: 'claim', area: target.id, next: null, why: 'узел 6: открытие ' + target.id };
                return { step: 'goto', next: N.SHIP_HELP, why: 'узел 6: нет допустимых открытий — к узлу 8' };
            }
            case N.SPREAD:
            case N.SHIP_HELP: {
                const zone = A.helpZone(state, mat);
                if (zone) return { step: 'sail', zone, next: null, why: 'узел 8: продлить путь к исследуемой зоне' };
                return { step: 'goto', next: N.CONNECTED, why: 'узел 8: корабль не приближает — к узлу 9' };
            }
            case N.CONNECTED: {
                const connected = A.connectedClaims(state, mat);
                if (connected.length) {
                    if ((mat.colonists || 0) >= B.COLONIZE_MIN) return { step: 'colonize', area: connected[0], next: null,
                        why: 'узел 9: связный щит и 2+ колониста — COLONIZE' };
                    return { step: 'gain', next: null, why: 'узел 9: связный щит, мало колонистов — 1 сила и 1 колонист' };
                }
                const zone = A.helpZone(state, mat, true);
                if (zone) return { step: 'sail', zone, next: null, why: 'узел 9: продлить соединение к колониальному щиту' };
                return { step: 'close', next: null, why: 'узел 9: связать нечем — престиж 2 + колонисты, щиты снимаются' };
            }
            case N.PLACE: {
                const zone = A.helpZone(state, mat) || A.helpZone(state, mat, true);
                return zone ? { step: 'sail', zone, next: null, why: 'узел 10: выставить корабль' }
                    : { step: 'close', next: null, why: 'узел 10: подходящей зоны нет' };
            }
            default:
                return null;
        }
    }
    if (which === 'spy') {
        switch (node) {
            // 1. "At War with any Opponent? Yes → Select such Opponent → Opponent
            //    has 3+ [Unrest]? Yes → Covert Action: Opponent must roll Rebel
            //    Dice. No → Covert Action: Add 2 [Unrest] to Opponent's [Towns]."
            case N.START: {
                const enemies = A.enemies(state, mat);
                const pr = enemies.find(id => A.matOf(state, id));
                if (pr) {
                    const unrest = A.unrestCount(state, pr);
                    if (unrest >= BOT.SPY_UNREST_LIMIT) {
                        return { step: 'spyRoll', target: pr, next: null,
                            why: 'узел 1: у ' + pr + ' уже ' + unrest + ' беспокойства — кубики повстанцев' };
                    }
                    const rows = A.spyTargets(state, mat, pr);
                    if (rows.length) {
                        return { step: 'spyUnrest', target: pr, areas: rows.slice(0, BOT.SPY_UNREST_ADD).map(t => t.area),
                            next: null, why: 'узел 1: тайное действие — беспокойство у ' + pr };
                    }
                    return { step: 'goto', next: N.WAR_NPR, why: 'узел 1: городов без беспокойства нет — к узлу 2' };
                }
                if (enemies.length) return { step: 'goto', next: N.WAR_NPR,
                    why: 'узел 1: соперник-держава не выбран — к узлу 2' };
                return { step: 'goto', next: N.WAR_NPR, why: 'узел 1: войны с соперником нет — к узлу 2' };
            }
            // 2. "At War with NPR? Yes → MILITARY."
            case N.WAR_NPR: {
                const enemies = A.enemies(state, mat);
                const npr = enemies.find(id => !A.matOf(state, id));
                if (npr) {
                    return { step: 'military', target: npr, next: null,
                        why: 'узел 2: война с неигровой державой ' + npr + ' — к военной схеме' };
                }
                return { step: 'goto', next: N.START, why: 'узел 2: войны с неигровой державой нет — к выбору соперника' };
            }
            default:
                return null;
        }
    }
    return null;
};

EUBotAdmin.NODE = EUBotAdmin.N;
