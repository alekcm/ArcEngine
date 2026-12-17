// EUBotTarget.js — the Targeting Charts of the Bot Realms (boards/bot-targeting-*),
// read as the booklet prints them.
//
// The booklet (Solo & Bot Rules, "Bot Realms", p. 6) says: "When indicated by a
// Bot's action flowchart, roll a standard die to determine the Realm targeted by
// the Action". The charts themselves are per-Realm and live in `data/targeting.json`,
// transcribed from `boards/bot-targeting-*.md` — nothing here is a table of our
// own.
//
// This file does four things, and each one is a paragraph of the printed rules:
//
//   1. roll()        — "roll a standard die", and the walk of the chart
//                      (START → the branch whose range holds the die);
//   2. resolve()     — the three printed target types: "Realm" (>Venice),
//                      "Owner of [Province]" and "Realm in [Area]";
//   3. invalid()     — the printed lists of invalid Military and Diplomatic
//                      targets, and the printed substitutes;
//   4. reroll()      — "Invalid Targets: … roll between children nodes … if no
//                      valid descendant nodes, backtrack to sibling nodes,
//                      increasing the die value to the next branch with a valid
//                      target (wrap around if necessary)".
//
// What is NOT here: any preference of our own. Where the chart ends the rules say
// "then random" or "alphabetically", and that is what happens — a die, not a score.
//
/* global EU_DATA, EURulesData, EUNpr */

const EUBotTarget = {
    /**
     * The chart of one Realm and one kind: `military` or `diplomatic`. The data is
     * keyed by the Realm id of the chart (castile, france, …); a Realm without a
     * printed chart has none, and a caller must say so instead of guessing.
     * @returns {any|null}
     */
    chart(realmId, kind) {
        const book = (EU_DATA && EU_DATA.targeting && EU_DATA.targeting.bots) || [];
        const id = String(realmId || '').toLowerCase();
        // The Realm's own chart first; a Scenario may seat it under a spelling the
        // chart does not use ("Ottomans" vs "OttomanBot"), so the printed aliases
        // are tried next.
        // DD pp. 24–27: a "New Bot Realm" chart is printed for a group of Realms
        // (GermanyBot for ›Bavaria/›Saxony …); the dd-variants row names them.
        const dd = (EU_DATA && EU_DATA.bots && EU_DATA.bots.ddBots) || [];
        const ddRow = dd.find(b => b.id === id || (b.realms || []).includes(id)) || null;
        const row = book.find(b => b.id === id)
            || book.find(b => (EURulesData.BOT.CHART_ALIAS[b.id] || []).includes(id))
            || (ddRow && book.find(b => b.id === ddRow.id))
            || null;
        if (!row) return null;
        return row[kind === 'diplomatic' ? 'diplomatic' : 'military'] || null;
    },

    /** The Bot Cards this Realm's chart removes from its deck, in one Age. */
    removed(realmId, age) {
        const id = String(realmId || '').toLowerCase();
        const book = (EU_DATA && EU_DATA.targeting && EU_DATA.targeting.bots) || [];
        const dd = (EU_DATA && EU_DATA.bots && EU_DATA.bots.ddBots) || [];
        const row = book.find(b => b.id === id) || dd.find(b => b.id === id) || null;
        if (!row || !row.removed) return [];
        // "Age I" is written "I" in the data; a Round knows its Age by number.
        const key = typeof age === 'number' ? ['I', 'II', 'III', 'IV'][age - 1] : String(age || 'I');
        return (row.removed[key] || []).slice();
    },

    /**
     * One roll: the die picks the branch of START, and the name it points at is
     * the target. This is how the page is read — "START: 1–2–3 → Realm in
     * Aquitaine" means one die, one node; the arrows out of a target are the
     * **repair routes** the Invalid Targets rule walks when that target is no
     * good, not a chain to be followed on the same roll.
     * @returns {{node:string, arrows:any[], hit:any, die:number}}
     */
    roll(chart, die) {
        const out = { node: 'START', arrows: [], hit: null, die };
        if (!chart || !chart.nodes) return out;
        out.arrows = chart.nodes.START || [];
        out.hit = out.arrows.find(a => a && (a.rolls === null || (a.rolls || []).includes(die))) || null;
        return out;
    },

    /**
     * The name a die lands on at a node: the branch whose range holds the die, or
     * the single unlabelled arrow. `null` when the node has no such branch.
     */
    branch(chart, node, die) {
        const arrows = (chart && chart.nodes && chart.nodes[node]) || [];
        const hit = arrows.find(a => a && (a.rolls === null || (a.rolls || []).includes(die)));
        return hit ? hit.to : null;
    },

    /**
     * The printed type of a target name, and the name without its `>` marker:
     *   ">Venice"            -> { type: 'realm', name: 'Venice' }
     *   "Owner of Navarra"   -> { type: 'owner', name: 'Navarra' }
     *   "Realm in Andalucia" -> { type: 'area', name: 'Andalucia' }
     *   "All NPRs in Ireland" -> { type: 'nprs', name: 'Ireland', group: true }
     * @returns {{type:string, name:string, deluxe:boolean, group?:boolean, condition?:string, maxTax?:number, land?:boolean}|null}
     */
    parse(name) {
        const raw = String(name || '').trim();
        if (!raw) return null;
        const deluxe = /\*$/.test(raw);
        const text = raw.replace(/\*+$/, '').trim();
        // DD pp. 24–27: "RAID*" / "*CLEANSE HERESY" — a printed special Military
        // Action in place of a target, not a Realm.
        const special = /^\*?\s*(RAID|CLEANSE HERESY)\s*\*?$/i.exec(text.replace(/^\*/, ''));
        if (special) return { type: 'special', name: /raid/i.test(special[1]) ? 'raid' : 'cleanseHeresy', deluxe: false };
        // "Realm in Bot's Capital Area" / "Realm in own Capital Area" (GermanyBot).
        if (/^Realm in (?:Bot's|own) Capital Area$/i.test(text)) return { type: 'capital', name: '', deluxe };
        // "NPR in Ireland" / "1-Tax NPR in Moscow & Ryazan": an NPR of the Area,
        // the printed Tax cap kept as printed.
        let m = /^(?:(\d)-Tax )?NPR in\s+(.+)$/i.exec(text);
        if (m) return { type: 'npr-area', name: m[2].trim(), deluxe, ...(m[1] ? { maxTax: Number(m[1]) } : {}) };
        // "NPR adjacent to Leon" / "NPR adjacent by land to Algiers".
        m = /^NPR adjacent(?: by land)? to\s+(.+)$/i.exec(text);
        if (m) return { type: 'npr-adjacent', name: m[1].trim(), deluxe, land: /by land/i.test(text) };
        // "All NPRs in Ireland": a group of Realms, printed as one result.
        m = /^All NPRs in\s+(.+)$/i.exec(text);
        if (m) return { type: 'nprs', name: m[1].trim(), deluxe, group: true };
        m = /^>\s*(.+)$/.exec(text);
        if (m) {
            // ">France, if adjacent by land" — the printed condition, kept as
            // printed and read where the map can answer it.
            const cond = /^(.*?)\s*,\s*if\s+(.+)$/i.exec(m[1].trim());
            if (cond) return { type: 'realm', name: cond[1].trim(), condition: cond[2].trim(), deluxe };
            return { type: 'realm', name: m[1].trim(), deluxe };
        }
        m = /^Owner of\s+(.+)$/i.exec(text);
        if (m) return { type: 'owner', name: m[1].trim(), deluxe };
        m = /^Realm in\s+(.+)$/i.exec(text);
        if (m) return { type: 'area', name: m[1].trim(), deluxe };
        return { type: 'realm', name: text, deluxe };
    },

    /**
     * "Owner of [Province]", read as its printed note says: "read as 'Lawful
     * Owner of' if Occupied". The owner is the Realm whose land the Province is;
     * an Area owns the name of its whole Area in this corpus, so a Province is
     * looked up in the map, then the Area name is looked up on its own.
     * @returns {string|null} the Realm id the Province belongs to
     */
    ownerOf(state, province) {
        const name = EUGeography.provinceName(province, state);
        const seats = Object.values(state.mats || {}).filter(Boolean);
        if (name) {
            const seat = seats.find(m => (m.towns || []).some(t =>
                EUGeography.provinceName(t.name, state) === name));
            if (seat) return seat.id;
            return EUNpr.holderOf(name);
        }
        // Some chart targets name an Area, rather than a Province. Do not map
        // an unknown Province to a similar-looking one in a different Area.
        const area = EUGeography.areaName(province, state);
        if (!area) return null;
        const seat = seats.find(m => (m.towns || []).some(t => t.area === area));
        return seat ? seat.id : EUNpr.areaOwner(area);
    },

    /**
     * "Realm in [Area]", by the printed order of the Choice Processes (p. 3):
     * "prioritize Realms with a Capital in this Area, then by highest Tax Value of
     * Provinces Owned in this Area, then random". The random tie-break is a die.
     * @returns {string|null}
     */
    realmInArea(state, area, rnd) {
        // "Mac. & Thrace", "E. Ukraine": the chart abbreviates; the map's own
        // name list answers which Area is meant, or the raw name stands.
        const want = String(EUGeography.areaName(area, state) || area || '').toUpperCase();
        if (!want) return null;
        const found = [];
        for (const mat of Object.values(state.mats || {})) {
            if (!mat) continue;
            const towns = (mat.towns || []).filter(t => String(t.area || t.name).toUpperCase() === want);
            if (!towns.length) continue;
            const book = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === mat.id);
            const capital = EUGeography.capitalArea(book, state) === want;
            const tax = towns.reduce((n, t) => n + (t.tax || 0), 0);
            found.push({ id: mat.id, capital: !!capital, tax });
        }
        // An NPR holds its Areas by the land the boards print: the Area itself, or
        // the Areas of its Provinces when a chart names a wider region.
        for (const id of EUBotTarget.nprIds(state)) {
            const own = new Set(EUNpr.areaNames(state, id).map(a => String(a).toUpperCase()));
            if (!own.has(want)) continue;
            if (found.some(f => f.id === id)) continue;
            const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === id);
            found.push({ id, capital: EUGeography.capitalArea(realm, state) === want, tax: 0, npr: true });
        }
        if (!found.length) return null;
        found.sort((a, b) => (b.capital - a.capital) || (b.tax - a.tax));
        const top = found.filter(f => f.capital === found[0].capital && f.tax === found[0].tax);
        // "then random" — the printed tie-break, and it is a die, not a preference.
        return top[Math.floor((rnd ? rnd() : 0) * top.length)].id;
    },
};
/**
 * The printed list of invalid Military targets ("Bot Realms", p. 6), each line a
 * test on the board, and the printed *Substitute* where the page gives one.
 * Nothing is added to the list: a Realm the page does not exclude is a valid one.
 * @returns {{ok:boolean, why:string, substitute?:string}}
 */
EUBotTarget.invalidMilitary = function invalidMilitary(state, mat, target) {
    if (!target || target === mat.id) return { ok: false, why: 'это сама держава' };
    const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === target) || null;
    const areas = EUBotTarget.areasOf(state, target);
    // "Target is a Vassal of another Realm -> Substitute: Select Overlord instead"
    if (realm && realm.overlord1444) {
        return { ok: false, why: 'вассал другой державы', substitute: realm.overlord1444 };
    }
    // "All of target's Provinces are Owned by PRs or DNPRs ->
    //  Substitute: Select Owner of target's Capital instead."
    const provinces = EUBotTarget.provincesOf(state, target);
    if (realm && provinces.length && provinces.every(p => !EUBotTarget.holdingArea(state, target, p))) {
        return { ok: false, why: 'все провинции уже чужие', substitute: 'owner-capital:' + target };
    }
    // "Target is Allied with the Bot"
    if ((mat.alliances || []).some(a => a === target)) return { ok: false, why: 'союзник' };
    // "Target has a Truce with the Bot"
    if ((state.truces || []).some(t => ((t.a === mat.id && t.b === target)
        || (t.a === target && t.b === mat.id)) && t.untilRound >= (state.turn || {}).round)) {
        return { ok: false, why: 'перемирие' };
    }
    // "Target is an Opponent who has Passed, or an NPR Ally or HRE Subject of such"
    for (const other of Object.values(state.mats || {})) {
        if (!other || other.id !== target) continue;
        if (other.hasPassed) return { ok: false, why: 'противник уже спасовал' };
    }
    // "Bot has 4+ [Influence] in NPR target's Areas"
    if (EUNpr.isNpr(state, target)) {
        const cubes = EUBotTarget.influenceOn(state, mat, areas);
        if (cubes >= EURulesData.BOT.NPR_INFLUENCE_LIMIT) {
            return { ok: false, why: 'у бота ' + EURulesData.BOT.NPR_INFLUENCE_LIMIT + '+ влияния в областях цели' };
        }
    }
    // "All of target's Provinces are already Owned by the Bot" — asked of the
    // Provinces, not of the Area: an NPR's Towns stand on the Area's Provinces,
    // and the Area itself is a name on the map, not a piece on the board.
    if (provinces.length && provinces.every(p => EUBotTarget.holdingArea(state, mat.id, p))) {
        return { ok: false, why: 'все провинции уже наши' };
    }
    return { ok: true, why: '' };
};

/**
 * The printed list of invalid Diplomatic targets ("Bot Realms", p. 6).
 * @returns {{ok:boolean, why:string}}
 */
EUBotTarget.invalidDiplomatic = function invalidDiplomatic(state, mat, target) {
    if (!target || target === mat.id) return { ok: false, why: 'это сама держава' };
    // "Target is an Opponent" / "Target is at War with the Bot"
    const atWar = (state.wars || []).some(w => (w.attacker === mat.id && w.defender === target)
        || (w.defender === mat.id && w.attacker === target));
    if (atWar) return { ok: false, why: 'в войне с ботом' };
    const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === target) || null;
    // "Target is a DNPR with 10+ Base Tax"
    if (realm && EUNpr.isNpr(state, target) && (realm.tax1444 || 0) >= EURulesData.BOT.DNPR_TAX_LIMIT) {
        return { ok: false, why: 'NPR с налогом ' + EURulesData.BOT.DNPR_TAX_LIMIT + '+' };
    }
    // "All of target's Provinces are already Owned by other Realms (PRs or DNPRs)"
    const provinces = EUBotTarget.provincesOf(state, target);
    if (provinces.length && provinces.every(p => !EUBotTarget.holdingArea(state, target, p))) {
        return { ok: false, why: 'все провинции уже чужие' };
    }
    return { ok: true, why: '' };
};

/**
 * "Invalid Targets" ("Bot Realms", p. 6) — the whole repair procedure, in the
 * booklet's words:
 *
 *   If a target Realm is not valid, roll between children nodes unless a
 *   preferred substitute is listed. If no (valid) descendant nodes, backtrack to
 *   sibling nodes, increasing the die value to the next branch with a valid
 *   target (wrap around if necessary). If no valid sibling nodes, backtrack to
 *   cousin nodes (increasing the die value as described above).
 *
 * A "child node" of a target is a node the chart draws an arrow to *from* it.
 * The die is not re-rolled for a repair: it is stepped to the next face, wrapping
 * from 6 to 1 — which is what "increasing the die value … (wrap around if
 * necessary)" means, and why a chart is a graph and not a table.
 *
 * @returns {{target:string|null, name:string|null, die:number, why:string, path:string[]}}
 */
/**
 * @returns {any} the resolved target (see the doc block above): a Realm id, a
 *   list of them for a printed group, or null with the page's own reason.
 */
EUBotTarget.resolve = function resolve(state, mat, chart, die, opts) {
    const kind = opts && opts.kind === 'diplomatic' ? 'diplomatic' : 'military';
    const valid = kind === 'diplomatic'
        ? t => EUBotTarget.invalidDiplomatic(state, mat, t)
        : t => EUBotTarget.invalidMilitary(state, mat, t);
    const rnd = (opts && opts.rnd) || (() => 0);
    const faces = EURulesData.BOT.CHART_DIE;
    const path = [];
    // "All NPRs in Ireland" is a printed result of its own (a whole group of
    // Realms), not a Realm: it is resolved by realmOf(), and it is never read as
    // an invalid target whose repair route would pick one of the group.
    const tryName = name => {
        const parsed = EUBotTarget.parse(name);
        const group = parsed && parsed.type === 'nprs';
        const realm = parsed ? EUBotTarget.realmOf(state, parsed, rnd, mat, valid) : null;
        return { parsed, group, realm,
            check: realm ? (group ? { ok: true, why: '' } : valid(realm))
                : { ok: false, why: 'цель не найдена' } };
    };
    // 1. The roll itself.
    const first = EUBotTarget.branch(chart, 'START', die);
    if (first) {
        path.push('START: ' + die + ' → ' + first);
        // DD: "6 → RAID*" / "6 → *CLEANSE HERESY" is the printed Action itself.
        const sp = EUBotTarget.parse(first);
        if (sp && sp.type === 'special') {
            return { target: null, name: first, die, why: 'особое действие', path, special: sp.name };
        }
        const got = tryName(first);
        if (got.check.ok) {
            return { target: got.realm, name: first, die, why: '', path };
        }
        // A printed group result is taken as it stands: the Claim goes on all of
        // the group's Areas ("if the target is a vacant Territory … places a Claim
        // here"), and there is no single Realm to test.
        if (got.group) {
            return { target: got.realm, name: first, die, why: 'группа целей', path, group: true };
        }
        // 1a. "unless a preferred substitute is listed"
        if (got.check.substitute) {
            const sub = got.check.substitute.startsWith('owner-capital:')
                ? EUBotTarget.ownerOfCapital(state, got.check.substitute.split(':')[1])
                : got.check.substitute;
            if (sub && valid(sub).ok) {
                return { target: sub, name: first, die, why: 'подстановка: ' + got.check.why, path };
            }
        }
        // 1b. "roll between children nodes" — the children of the rolled node,
        //     with the same die, then the next faces.
        for (let step = 0; step < faces; step++) {
            const face = ((die - 1 + step) % faces) + 1;
            const child = EUBotTarget.branch(chart, first, face);
            if (!child) continue;
            const c = tryName(child);
            path.push(first + ': ' + face + ' → ' + child);
            if (c.check.ok) return { target: c.realm, name: child, die: face, why: 'по стрелке схемы', path };
        }
    }
    // 2. "backtrack to sibling nodes, increasing the die value": the other START
    //    branches, die face by face, wrapping around.
    for (let step = 1; step <= faces; step++) {
        const face = ((die - 1 + step) % faces) + 1;
        if (face === die) continue;
        const name = EUBotTarget.branch(chart, 'START', face);
        if (!name) continue;
        const got = tryName(name);
        path.push('START: ' + face + ' → ' + name);
        if (got.check.ok) return { target: got.realm, name, die: face, why: got.check.why, path };
        // 2a. And that sibling's own children, by the same walk.
        for (let s2 = 0; s2 < faces; s2++) {
            const f2 = ((face - 1 + s2) % faces) + 1;
            const child = EUBotTarget.branch(chart, name, f2);
            if (!child) continue;
            const c = tryName(child);
            if (c.check.ok) {
                path.push(name + ': ' + f2 + ' → ' + child);
                return { target: c.realm, name: child, die: f2, why: 'по стрелке схемы', path };
            }
        }
    }
    return { target: null, name: null, die, path,
        why: 'у схемы нет законной цели ни для одной грани кубика' };
};

/**
 * ">France, if adjacent by land": the Realm the name points at, but only when it
 * touches the Bot — the map's own land border decides, and a target that does not
 * touch is no target (the printed condition, not a preference).
 */
EUBotTarget.landNeighbour = function landNeighbour(state, parsed) {
    const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r =>
        String(r.name).toLowerCase() === String(parsed.name).toLowerCase()
        || r.id === String(parsed.name).toLowerCase().replace(/[^a-z]+/g, '-'));
    return realm ? realm.id : null;
};

/** Every Realm without a player at the table (an NPR), by the boards' own list. */
EUBotTarget.nprIds = function nprIds(state) {
    return EUNpr.realms().map(r => r.id).filter(id => EUNpr.isNpr(state, id));
};

/**
 * The Provinces of a Realm, as the boards put them on the map: a seat's Towns
 * stand on Provinces, an NPR's land is the land its Areas print. The lists are
 * what "target's Provinces" means in the Invalid Targets rules.
 * @returns {string[]} Province names
 */
EUBotTarget.provincesOf = function provincesOf(state, realmId) {
    const seat = Object.values(state.mats || {}).find(m => m && m.id === realmId);
    if (seat) {
        return (seat.towns || []).map(t => String(t.name || t.area || '')).filter(Boolean);
    }
    const book = EUGeography.snapshot(state).province;
    const areas = new Set(EUBotTarget.areasOf(state, realmId));
    return Object.keys(book).filter(p => areas.has(String(book[p]).toUpperCase()));
};

/** Does this Realm stand on this Province (its Town, or its Area's land)? */
EUBotTarget.holdingArea = function holdingArea(state, realmId, province) {
    const seat = Object.values(state.mats || {}).find(m => m && m.id === realmId);
    if (seat) {
        return (seat.towns || []).some(t => String(t.name || t.area || '').toLowerCase()
            === String(province).toLowerCase());
    }
    const book = EUGeography.snapshot(state).province;
    const name = EUGeography.provinceName(province, state);
    const area = (name && book[name]) || province;
    return EUBotTarget.ownedBy(state, area, realmId);
};

/** Does this Realm hold any of the Area's land? */
EUBotTarget.ownedBy = function ownedBy(state, area, realmId) {
    return EUBotTarget.areasOf(state, realmId).includes(String(area).toUpperCase());
};

/** The Areas of a Realm: a seat's Towns, else the land the boards print for an NPR. */
EUBotTarget.areasOf = function areasOf(state, realmId) {
    const seat = Object.values(state.mats || {}).find(m => m && m.id === realmId);
    if (seat) {
        return [...new Set((seat.towns || []).map(t => String(t.area || t.name || '').toUpperCase())
            .filter(Boolean))];
    }
    return EUNpr.areaNames(state, realmId).map(a => String(a).toUpperCase());
};

/** Effective Influence in these Areas, including Marriage at the Capital. */
EUBotTarget.influenceOn = function influenceOn(state, mat, areas) {
    const want = new Set((areas || []).map(a => String(a).toUpperCase()));
    return [...want].reduce((n, area) => n + EURules.effectiveInfluence(state, mat, area), 0);
};

/** "Owner of target's Capital": the Realm that holds the capital Area now. */
EUBotTarget.ownerOfCapital = function ownerOfCapital(state, realmId) {
    const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === realmId);
    const want = EUGeography.capitalArea(realm, state);
    if (!want) return null;
    for (const mat of Object.values(state.mats || {})) {
        if (!mat) continue;
        if ((mat.towns || []).some(t => String(t.area || t.name).toUpperCase() === want)) return mat.id;
    }
    return EUNpr.areaOwner(want) || null;
};

/** A parsed target name -> the Realm id it names, by the printed target types. */
EUBotTarget.realmOf = function realmOf(state, parsed, rnd, mat, valid) {
    if (!parsed) return null;
    if (parsed.type === 'special') return null;
    // `valid` answers either as the page's {ok, why} or as a plain yes/no.
    const okBy = id => { if (!valid) return true; const v = valid(id); return v && typeof v === 'object' ? !!v.ok : !!v; };
    const byName = name => {
        const want = String(name || '').trim().toLowerCase();
        const alias = EURulesData.BOT.CHART_NAME_ALIAS[want] || want;
        const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r =>
            String(r.name).toLowerCase() === alias
            || r.id === alias.replace(/[^a-z]+/g, '-'));
        return realm ? realm.id : null;
    };
    if (parsed.type === 'owner') {
        // "Owner of Muscovy" (PersiaBot): a Realm's name where a Province is
        // usual — the holder of its Capital Area, else the Realm itself.
        const owner = EUBotTarget.ownerOf(state, parsed.name);
        if (owner) return owner;
        const realm = byName(parsed.name);
        return realm ? (EUBotTarget.ownerOfCapital(state, realm) || realm) : null;
    }
    if (parsed.type === 'area') return EUBotTarget.realmInArea(state, parsed.name, rnd);
    // "Realm in Bot's Capital Area": the Bot's own Capital Area, read on the map.
    if (parsed.type === 'capital') {
        if (!mat) return null;
        const book = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === mat.id);
        const area = EUGeography.capitalArea(book, state)
            || (EUNpr.areaNames(state, mat.id) || [])[0] || null;
        if (!area) return null;
        const ids = EUBotTarget.realmsInArea(state, area).filter(id => id !== mat.id)
            .filter(okBy);
        return ids.length ? ids[Math.floor((rnd ? rnd() : 0) * ids.length)] : null;
    }
    // "NPR in Ireland" / "1-Tax NPR in Moscow & Ryazan": an NPR holding the Area,
    // the lowest Base Tax first when the chart caps it, then random.
    if (parsed.type === 'npr-area') {
        const want = String(EUGeography.areaName(parsed.name, state) || parsed.name).toUpperCase();
        let ids = EUBotTarget.nprIds(state).filter(id => EUBotTarget.areasOf(state, id).includes(want));
        if (parsed.maxTax) {
            const capped = ids.filter(id => EUNpr.baseTax(state, id) <= parsed.maxTax);
            if (capped.length) ids = capped;
        }
        ids = ids.filter(okBy);
        return ids.length ? ids.sort()[Math.floor((rnd ? rnd() : 0) * ids.length)] : null;
    }
    // "NPR adjacent to Leon" / "NPR adjacent by land to Algiers": an NPR whose
    // land touches the named Area (a Province's Area when a Province is named).
    if (parsed.type === 'npr-adjacent') {
        const province = EUGeography.province(parsed.name, state);
        const area = province ? province.area : EUGeography.areaName(parsed.name, state);
        if (!area) return null;
        const graph = state.adjacency || EUGeography.adjacency(state);
        const near = new Set((graph[area] || []).map(a => String(a).toUpperCase()));
        const ids = EUBotTarget.nprIds(state)
            .filter(id => EUBotTarget.areasOf(state, id).some(a => near.has(a)))
            .filter(okBy);
        return ids.length ? ids.sort()[Math.floor((rnd ? rnd() : 0) * ids.length)] : null;
    }
    // "All NPRs in [Area]": the group of Realms the boards print as holding land
    // there — a printed result, answered by a list rather than by one Realm id.
    if (parsed.type === 'nprs') {
        const want = String(parsed.name).toUpperCase();
        const ids = EUBotTarget.nprIds(state).filter(id =>
            EUBotTarget.areasOf(state, id).includes(want))
            .filter(id => !valid || !mat || valid(id));
        return ids.length ? ids.sort() : null;
    }
    // ">France, if adjacent by land": the printed condition — the Realm must share
    // a land border with the Bot, and the map answers that, not a preference.
    if (parsed.condition && /adjacent by land/i.test(parsed.condition)) {
        const neighbour = EUBotTarget.landNeighbour(state, parsed);
        if (!neighbour) return null;
        return neighbour;
    }
    // ">Venice": the Realm itself, by its printed name. ">Castile/Spain",
    // ">Poland/P-L Commonwealth": the two names of one seat across the Ages —
    // the first of them the boards know.
    const direct = byName(parsed.name);
    if (direct) return direct;
    for (const part of String(parsed.name).split('/')) {
        const hit = byName(part);
        if (hit) return hit;
    }
    return null;
};

/** Every Realm with land in an Area: seats by their Towns, NPRs by the boards. */
EUBotTarget.realmsInArea = function realmsInArea(state, area) {
    const want = String(EUGeography.areaName(area, state) || area || '').toUpperCase();
    const out = [];
    for (const m of Object.values(state.mats || {})) {
        if (m && (m.towns || []).some(t => String(t.area || t.name).toUpperCase() === want)) out.push(m.id);
    }
    for (const id of EUBotTarget.nprIds(state)) {
        if (!out.includes(id) && EUBotTarget.areasOf(state, id).includes(want)) out.push(id);
    }
    return out;
};

