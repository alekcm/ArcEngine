// EUBotDiplo.js — the Diplomacy Action of the Solo & Bot booklet (p. 11).
//
// Eleven Questions, the printed branches, and the printed tie-breakers. The page
// opens with two sentences that change everything after them:
//
//   "Вход: Bot Cards: 05, 06, 07, 08. Ignore all Distant NPRs for the purpose of
//    this Action."
//
// so a Distant Realm is not a candidate at all — not a bad one, not a worse one:
// absent. And every node speaks of "target's Areas", which are the Areas the
// boards print for that Realm (its Towns, or an NPR's land), never a guess.
//
// What is here: the walk. What is NOT here: any preference of ours. Where the page
// says "(Prefer NPR Married to Bot)" that preference is read; where it says
// "highest Base Tax" that number is read; where it says nothing the Choice
// Processes of p. 3 decide, and those are alphabetical or a die.
//
/* global EU_DATA, EURulesData, EUNpr */

const EUBotDiplo = {
    /** The printed number of each Question of the page (p. 11), from data. */
    N: EURulesData.BOT.NODE.DIPLO,

    /**
     * The candidate NPRs adjacent to the Bot, by the page's own filter: an NPR
     * next to the Bot's land, "Ignore all Distant NPRs".
     * @returns {{id:string, areas:string[], capital:string|null, tax:number, married:boolean,
     *   ally:boolean, spaces:number, cubes:number, influence:number, adjacent:boolean}[]}
     */
    around(state, mat) {
        const out = [];
        const mine = EUBotDiplo.ownAreas(mat);
        for (const id of EUBotDiplo.nprIds(state)) {
            if (id === mat.id) continue;
            if (EUBotDiplo.isDistant(state, id)) continue; // "Ignore all Distant NPRs"
            const areas = EUBotDiplo.openAreas(state, id);
            // A Realm with no land on these boards is not a candidate for a node
            // that speaks of "target's Areas": there would be nowhere to put a
            // cube, so the page has nothing to answer.
            if (!areas.length) continue;
            const adjacent = areas.some(a => mine.some(m => EUBotDiplo.touches(state, m, a)));
            out.push(EUBotDiplo.row(state, mat, id, areas, adjacent));
        }
        return out;
    },

    /**
     * One NPR as the page sees it: its Areas, its Capital, its Base Tax, its tokens,
     * and how many of the Bot's Influence cubes already stand in those Areas.
     */
    /** The Areas of a Realm's Provinces, when the boards lay its Area out elsewhere. */
    areasFromProvinces(state, id) {
        const areas = new Set(EUNpr.provinces(state, id).map(p => String(p.area || '').toUpperCase())
            .filter(Boolean));
        return [...areas];
    },

    /** The Areas of an NPR the table keeps open: an Area the Scenario sets aside is no place to act. */
    openAreas(state, id) {
        return EUBotDiplo.areasOf(state, id).filter(a => !EURules.isOffLimits(state, a));
    },

    row(state, mat, id, areas, adjacent) {
        const list = areas || EUBotDiplo.openAreas(state, id);
        const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === id) || null;
        const capital = EUGeography.capitalArea(realm, state);
        // §13: current NPR Towns and extra Manpower, not a stale opening tax
        // after it has lost Provinces or received an Event token.
        const tax = EUNpr.baseTax(state, id);
        // §11.2: a Marriage token may sit as a string (old shape) or an object with
        // its Disputed Succession side up — either way the Realm is Married to it.
        const married = (mat.marriages || []).some(m => (m && typeof m === 'object' ? m.realm : m) === id);
        const ally = (mat.alliances || []).includes(id);
        let spaces = 0;
        for (const a of list) spaces += Math.max(0, EURulesData.DIPLO.INFLUENCE_MAX - EUBotDiplo.cubesIn(state, mat, a));
        const cubes = list.reduce((n, a) => n + EUBotDiplo.cubesIn(state, mat, a), 0);
        const influence = list.reduce((n, a) => n + EURules.effectiveInfluence(state, mat, a), 0);
        return { id, areas: list, capital, tax, married, ally, spaces, cubes, influence, adjacent: !!adjacent };
    },

    /**
     * The Areas a Realm stands on: a seat's Towns, else the land the boards print
     * for an NPR. A Realm at the table may hold no Town of its own and still own
     * land (a Scenario can print it that way); the setup card's Provinces answer
     * then, so "target's Areas" is never empty for a Realm that exists.
     * @returns {string[]}
     */
    areasOf(state, id) {
        const seat = Object.values(state.mats || {}).find(m => m && m.id === id);
        if (seat) {
            const tongues = [...new Set((seat.towns || [])
                .map(t => String(t.area || t.name || '').toUpperCase()).filter(Boolean))];
            if (tongues.length) return tongues;
            const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === id);
            const capital = EUGeography.capitalArea(realm, state);
            if (capital) return [capital];
            return [];
        }
        const named = EUNpr.areaNames(state, id).map(a => String(a).toUpperCase());
        if (named.length) return named;
        const fromProvinces = EUBotDiplo.areasFromProvinces(state, id);
        if (fromProvinces.length) return fromProvinces;
        // A Realm whose land the boards leave unwritten (its Capital Area and its
        // Provinces are both absent from this corpus's tables) still has ONE Area
        // the page can name: the Capital Area its setup card prints. That is a
        // printed fact, not a guess — and with it the page has somewhere to go.
        const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === id);
        const capital = EUGeography.capitalArea(realm, state);
        if (capital) return [capital];
        return [];
    },

    /** The Bot's own Areas. */
    ownAreas(mat) {
        return [...new Set((mat.towns || [])
            .map(t => String(t.area || t.name || '').toUpperCase()).filter(Boolean))];
    },

    /** Do two Areas touch? The scenario's map answers; without it, nothing touches. */
    touches(state, a, b) {
        const near = (state.adjacency && state.adjacency[a]) || [];
        return near.map(x => String(x).toUpperCase()).includes(String(b).toUpperCase());
    },

    /**
     * "Ignore all Distant NPRs": a Realm whose HOME is a Distant Continent.
     * A European Realm with colonial holdings is not distant — its first board is
     * the one its setup card is printed on, and Portugal (WE, with DC provinces)
     * is a Western Europe Realm by that rule, not a Distant one.
     */
    isDistant(state, id) {
        if (EUNpr.isDistant) return !!EUNpr.isDistant(state, id);
        const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === id);
        if (!realm) return false;
        const boards = (realm.boards || []).map(b => String(b).toUpperCase());
        if (!boards.length) return false;
        return boards[0] !== 'WE' && boards.every(b => b === 'DC' || b === 'DISTANT');
    },

    /** Every Realm without a player at the table (an NPR), by the boards' own list. */
    nprIds(state) {
        return EUNpr.realms().map(r => r.id).filter(id => EUNpr.isNpr(state, id));
    },

    /** How many of this Bot's Influence cubes stand in an Area. */
    cubesIn(state, mat, area) {
        const want = String(area || '').toLowerCase();
        return (mat.influence || []).filter(i => String(i.area).toLowerCase() === want)
            .reduce((n, i) => n + (i.value || 0), 0);
    },

    /** The highest Base Tax of the list; the page's own criterion. */
    highestTax(list) {
        if (!list.length) return null;
        const top = list.reduce((n, r) => Math.max(n, r.tax), 0);
        return list.filter(r => r.tax === top);
    },

    /**
     * Footnote 1, verbatim: "Alliance requires: Bot is at Peace and has < 3
     * [Alliances] in play, target is at Peace and is not Bot's Ally, and any Ally
     * of target has fewer [Influence] than Bot in target's Areas."
     * @returns {{ok:boolean, why:string}}
     */
    alliancePossible(state, mat, row) {
        if (EUBotDiplo.atWar(state, mat.id)) return { ok: false, why: 'бот в войне' };
        if ((mat.alliances || []).length >= EURulesData.BOT.DIPLO_ALLIANCES) {
            return { ok: false, why: 'у бота уже ' + EURulesData.BOT.DIPLO_ALLIANCES + ' союза' };
        }
        if (EUBotDiplo.atWar(state, row.id)) return { ok: false, why: 'цель в войне' };
        if (row.ally) return { ok: false, why: 'уже союзник' };
        const legal=EURules.nprAllianceInfo(state,mat,row.id,0);if(!legal.ok)return {ok:false,why:legal.reason};
        const mine = row.areas.reduce((n, a) => n + EURules.effectiveInfluence(state, mat, a), 0);
        for (const otherId of EUBotDiplo.alliesOf(state, row.id)) {
            if (otherId === mat.id) continue;
            const ally = Object.values(state.mats || {}).find(m => m && m.id === otherId);
            const theirs = ally ? row.areas.reduce((n, a) => n + EURules.effectiveInfluence(state, ally, a), 0)
                : EUBotDiplo.influenceOf(state, otherId, row.areas);
            if (theirs >= mine) return { ok: false, why: 'у союзника цели не меньше влияния' };
        }
        return { ok: true, why: '' };
    },

    /** Is this Realm at War with anybody? ("at Peace" in the footnotes.) */
    atWar(state, id) {
        return (state.wars || []).some(w => !w.ended && (w.attacker === id || w.defender === id));
    },

    /** The Allies of a Realm, as the table keeps them. */
    alliesOf(state, id) {
        const seat = Object.values(state.mats || {}).find(m => m && m.id === id);
        if (seat) return (seat.alliances || []).slice();
        return Object.values(state.mats||{}).filter(m=>(m.alliances||[]).includes(id)).map(m=>m.id);
    },

    /** The Influence of another Realm in these Areas — the bot's own model of it. */
    influenceOf(state, realmId, areas) {
        const seat = Object.values(state.mats || {}).find(m => m && m.id === realmId);
        if (!seat) return 0;
        const want = new Set((areas || []).map(a => String(a).toUpperCase()));
        return [...want].reduce((n, area) => n + EURules.effectiveInfluence(state, seat, area), 0);
    },

    /**
     * "Opponent [Influence] in NPR's Areas" (node 4): Influence of every other PR, not just enemies. "Ignore >Papal States and Imperial [Influence]".
     */
    opponentInfluence(state, mat, areas) {
        const want = new Set((areas || []).map(a => String(a).toUpperCase()));
        let n = 0;
        for (const other of Object.values(state.mats || {})) {
            if (!other || other === mat) continue;
            if (other.id === 'papal-states') continue;
            n += [...want].reduce((sum, area) => sum + EURules.effectiveInfluence(state, other, area)
                - (other.influence || []).filter(i => i.imperial && String(i.area).toUpperCase() === area).reduce((n,i) => n + i.value, 0), 0);
        }
        return n;
    },

    /** The Realms this Bot is at War with. */
    enemies(state, mat) {
        const out = [];
        for (const w of state.wars || []) {
            if (w.ended) continue;
            if (w.attacker === mat.id) out.push(w.defender);
            if (w.defender === mat.id) out.push(w.attacker);
        }
        return out;
    },

    /**
     * The page, node by node. Returns ONE step at a time, in the shape
     * `EUBot.diploMove` turns into a command; `why` always names the node.
     * @returns {{step:string, page:number, why:string, node:number, [key:string]:any}}
     */
    plan(state, seat) {
        const mat = state.mats[seat];
        const PAGE = EURulesData.BOT.PAGE.DIPLOMACY;
        if (!mat) return { step: 'end', node: 0, page: PAGE, why: 'у места нет планшета' };
        const turn = EUBotDiplo.turn(state, mat);
        // The chart is walked in the order its arrows print: a node that only
        // answers questions says "goto", and the walk follows it until a node has
        // a step the table can take. The guard is the page's own node count.
        let node = Number.isFinite(turn.node) ? turn.node : EUBotDiplo.N.START;
        for (let i = 0; i <= Object.keys(EUBotDiplo.N).length + 1; i++) {
            const step = EUBotDiplo.walk(state, mat, node, turn);
            if (!step) return { step: 'end', node, page: PAGE, why: 'узел ' + node + ' не дал ответа' };
            if (step.step !== 'goto') return Object.assign({ node, page: PAGE }, step);
            node = step.next;
        }
        return { step: 'end', node, page: PAGE, why: 'схема зациклилась на узлах — ход кончен' };
    },

    /**
     * The record of what this Turn has done on the page: the node it stands on,
     * the Areas that already took a cube, and the targets already used. The two
     * Questions that speak of "this Turn" (10 and 11) need it, and it dies with
     * the Turn (EURules drops `state.turn.diplo` when the Turn passes).
     */
    turn(state, mat) {
        const turn = state.turn.diplo = state.turn.diplo || {};
        const mine = turn[mat.id] = turn[mat.id] || {};
        mine.node = Number.isFinite(mine.node) ? mine.node : EURulesData.BOT.NODE.DIPLO.START;
        for (const key of ['placed', 'targets', 'allies', 'marriages']) {
            if (!Array.isArray(mine[key])) mine[key] = [];
        }
        return mine;
    },

    /**
     * Follow an arrow after a step was taken: the node the chart stands on now.
     * A step with no `next` closes the page (END TURN).
     */
    advance(state, mat, step) {
        const turn = EUBotDiplo.turn(state, mat);
        turn.node = step && Number.isFinite(step.next) ? step.next : null;
        return turn;
    },

    /**
     * One Question of the page, its printed answer, and the arrow it follows.
     * A node that prints a step of the table names it; a node that only asks
     * answers with `goto`.
     * @returns {{step:string, next?:number, why:string, [k:string]:any}}
     */
    walk(state, mat, node, turn) {
        const N = EUBotDiplo.N;
        const D = EUBotDiplo;
        const around = D.around(state, mat);
        const adjacent = around.filter(r => r.adjacent);
        const used = id => turn.targets.includes(id);
        switch (node) {
            // 1. "[Alliance] + [Royal Marriage] on any NPR adjacent to Bot?"
            case N.START: {
                const wed = adjacent.filter(r => r.ally && r.married);
                if (!wed.length) return { step: 'goto', next: N.ALLIANCE_TAX, why: 'узел 1: союза с браком нет — к узлу 2' };
                const best = wed.slice().sort((a, b) => b.tax - a.tax)[0];
                if (D.myTax(state, mat) > best.tax) {
                    turn.targets = [best.id];
                    turn.annex = [best.id];
                    return D.annexStep(state, mat, best, N.MARRIAGE_TAX, turn);
                }
                return { step: 'goto', next: N.ALLIANCE_TAX, why: 'узел 1: налог не выше — к узлу 2' };
            }
            // 2. "[Alliance] on any NPR adjacent to Bot?"
            case N.ALLIANCE_TAX: {
                const allied = adjacent.filter(r => r.ally);
                if (!allied.length) return { step: 'goto', next: N.INFLUENCE, why: 'узел 2: союза нет — к узлу 3' };
                const best = allied.slice().sort((a, b) => b.tax - a.tax)[0];
                if (D.myTax(state, mat) >= best.tax * EURulesData.BOT.DIPLO_TAX_RATIO) {
                    turn.targets = [best.id];
                    turn.annex = [best.id];
                    return D.annexStep(state, mat, best, N.ALLIANCE_TAX, turn);
                }
                if (D.canMarry(state, mat, best)) {
                    turn.targets = [best.id];
                    return { step: 'goto', next: N.MARRIAGE, why: 'узел 2: союз есть, двойного налога нет — к браку' };
                }
                return { step: 'goto', next: N.INFLUENCE, why: 'узел 2: брак невозможен — к узлу 3' };
            }
            // 3. "2+ [Influence] and no [Alliance] in any NPR adjacent to Bot?"
            case N.INFLUENCE: {
                const withInfluence = adjacent.filter(r => !r.ally && r.areas.length
                    && r.influence >= EURulesData.BOT.DIPLO_INFLUENCE_NEEDED);
                if (withInfluence.length) {
                    const row = D.preferMarried(D.highestTax(withInfluence))[0];
                    turn.targets = [row.id];
                    turn.annex = [row.id];
                    const possible = D.alliancePossible(state, mat, row);
                    if (possible.ok) {
                        return { step: 'alliance', next: N.END_TURN, target: row.id,
                            why: 'узел 3 + 7: влияния хватает, союз возможен' };
                    }
                    return D.influenceStep(state, mat, row, N.INFLUENCE_ADD, turn, possible.why);
                }
                const thin = around.filter(r => r.ally && r.influence < EURulesData.BOT.DIPLO_INFLUENCE_NEEDED);
                if (thin.length) {
                    const pool = D.highestTax(thin);
                    const near = pool.filter(r => r.adjacent);
                    const row = (near.length ? near : pool)[0];
                    turn.targets = [row.id];
                    return { step: 'goto', next: N.INFLUENCE_ADD,
                        why: 'узел 3 + 5: у союзника ' + row.id + ' меньше 2 влияния — к узлу 6' };
                }
                return { step: 'goto', next: N.CHART, why: 'узел 3: ни влияния, ни тонкого союза — к узлу 8' };
            }
            // 4. "Has [Influence] ≥ NPR's Base Tax + Opponent [Influence]?"
            case N.ANNEX: {
                const row = D.pick(state, mat, turn, 'annex');
                if (!row) return { step: 'goto', next: N.INFLUENCE_HIGH, why: 'узел 4: цель не названа — к узлу 5' };
                return D.annexStep(state, mat, row, N.ANNEX, turn);
            }
            // 5. "Select such NPR with highest Base Tax. (Prefer adjacent to Bot)" → 6
            case N.INFLUENCE_HIGH: {
                const pool = D.highestTax(adjacent.filter(r => !used(r.id)));
                if (!pool || !pool.length) {
                    return { step: 'end', node: N.INFLUENCE_ADD, next: null,
                        why: 'узел 5: рядом нет державы без игрока, куда можно положить влияние' };
                }
                const near = pool.filter(r => r.adjacent);
                const row = (near.length ? near : pool)[0];
                turn.targets = [row.id];
                return D.influenceStep(state, mat, row, N.INFLUENCE_ADD, turn, 'узел 5: наибольший налог');
            }
            // 6. "Any free space in target's Areas?"
            case N.INFLUENCE_ADD: {
                const row = D.pick(state, mat, turn, 'target');
                if (!row) return { step: 'end', next: null, why: 'узел 6: цели нет — влияние класть некуда' };
                return D.influenceStep(state, mat, row, N.INFLUENCE_ADD, turn);
            }
            // 7. "Place [Alliance] on target's Capital…" → END TURN
            case N.ALLIANCE: {
                const row = D.pick(state, mat, turn, 'target');
                if (!row) return { step: 'end', next: null, why: 'узел 7: цели союза нет' };
                if (!D.alliancePossible(state, mat, row).ok) {
                    return D.royalMarriageStep(state, mat, row, N.ALLIANCE, turn);
                }
                const capital = row.capital && row.areas.includes(String(row.capital).toUpperCase())
                    ? String(row.capital).toUpperCase() : row.areas[0];
                return { step: 'alliance', next: null, target: row.id, area: capital,
                    why: 'узел 7: союз на столицу ' + capital };
            }
            // 8. "Go to Diplomatic Target Chart (roll for target) → [Alliance] on
            //     target NPR? Yes → 9; No → 6."
            case N.CHART: {
                const die = D.roll(state);
                const chart = EUBotTarget.chart(mat.id, 'diplomatic');
                if (!chart) return { step: 'end', next: null,
                    why: 'у державы нет печатной дипломатической таблицы целей' };
                const rolled = EUBotTarget.resolve(state, mat, chart, die, {
                    kind: 'diplomatic', rnd: () => EUState.random(state),
                    valid: id => EUBotTarget.invalidDiplomatic(state, mat, id).ok,
                });
                if (!rolled.target || Array.isArray(rolled.target)) {
                    return { step: 'end', next: null, die,
                        why: 'бросок ' + die + ' → ' + (rolled.name || '—') + ': ' + (rolled.why || 'группа целей') };
                }
                turn.targets = [rolled.target];
                const row = D.row(state, mat, rolled.target);
                if (row.ally) return { step: 'goto', next: N.MARRIAGE, die,
                    why: 'узел 8: бросок ' + die + ' → ' + rolled.target + ', союз есть — к узлу 9' };
                return { step: 'goto', next: N.INFLUENCE_ADD, die,
                    why: 'узел 8: бросок ' + die + ' → ' + rolled.target + ', союза нет — к узлу 6' };
            }
            // 9. "Can enter Royal Marriage?" → "roll: 1–2 → 10; 3–6 → place"
            case N.MARRIAGE: {
                const row = D.pick(state, mat, turn, 'target');
                if (!row) return { step: 'goto', next: N.END, why: 'узел 9: цели брака нет — к узлу 10' };
                return D.royalMarriageStep(state, mat, row, N.MARRIAGE, turn);
            }
            // 10. "Add 2 [Influence] in Areas where no [Influence] has been placed
            //      this Turn… At Peace and has 6+ [Bot Power] left?"
            case N.END:
                return D.lastStep(state, mat, turn, N.END);
            // 11. "Go to Diplomatic Target Chart… re-roll… Spend 2 [Bot Power]"
            case N.SPEND:
                return D.chartSpend(state, mat, turn, N.SPEND);
            case N.END_TURN:
                return { step: 'end', next: null, why: 'узел 7: END TURN' };
            default:
                return { step: 'end', next: null, why: 'узел ' + node + ' на этой странице не напечатан' };
        }
    },

    /** The row of the Realm the chart is about, from the Turn's own record. */
    pick(state, mat, turn, key) {
        const id = key === 'annex' ? (turn.annex || [])[0] : (turn.targets || [])[0];
        if (!id) return null;
        return EUBotDiplo.row(state, mat, id);
    },

    /**
     * Node 4, the Annexation: "Has [Influence] ≥ NPR's Base Tax + Opponent
     * [Influence] in NPR's Areas? … Yes → Annex this NPR … Score 3 [Prestige]".""
     */
    annexStep(state, mat, row, node, turn) {
        const need = row.tax + EUBotDiplo.opponentInfluence(state, mat, row.areas);
        const have = (row.areas || []).reduce((n, a) => n + EURules.effectiveInfluence(state, mat, a), 0);
        // The table never lets a Bot annex the Papal States (`botAnnex`), so the
        // answer of node 4 is No for it, like for a target short of Influence.
        const allowed = row.id !== 'papal-states';
        if (allowed && have >= need && row.cubes >= Math.max(0, need - Number(row.married))) {
            return { step: 'annex', next: null, node, target: row.id, need, have,
                prestige: EURulesData.BOT.ANNEX_PRESTIGE,
                why: 'узел ' + node + ' + 4: влияния ' + have + ' ≥ ' + need + ' — аннексия' };
        }
        // "No → node 5": the same Realm is the one node 5 selects, by highest Tax.
        if (turn) turn.targets = [row.id];
        return { step: 'goto', next: EUBotDiplo.N.INFLUENCE_HIGH,
            why: 'узел ' + node + ': на аннексию нужно ' + need + ', есть ' + have + ' — к узлу 5' };
    },

    /**
     * Node 6: "Any free space in target's Areas? Yes → Add 2 [Influence] (Prefer
     * target's Capital) → Alliance possible? Yes → 7; No → 9.
     * No → Covert Action: Replace 2 Opponent [Influence] with 2 of Bot's."
     */
    influenceStep(state, mat, row, node, turn, why) {
        // `head` leaves `next` to the caller: the arrow is the answer of the step,
        // and a default written here would overwrite it.
        const head = type => ({ node, target: row.id,
            why: (why ? why + '; ' : '') + 'узел ' + node + ': ' + type });
        if (!row || !(row.areas || []).length) {
            return { step: 'end', next: null, node,
                why: (why ? why + '; ' : '') + 'у цели нет областей на этих планшетах: класть влияние некуда' };
        }
        const capital = row.capital && row.areas.includes(String(row.capital).toUpperCase())
            ? String(row.capital).toUpperCase() : null;
        const room = row.areas.filter(a => EUBotDiplo.cubesIn(state, mat, a) < EURulesData.DIPLO.INFLUENCE_MAX);
        if (!room.length) {
            // A Covert Action is only legal against a Realm the bot is at War with.
            const covert = EUBotDiplo.enemies(state, mat).includes(row.id)
                && row.areas.some(a => EUBotDiplo.opponentInfluence(state, mat, [a]) > 0);
            if (covert) {
                return Object.assign({ step: 'covert', next: null, area: capital || row.areas[0] },
                    head('места нет — тайное действие'));
            }
            return { step: 'end', next: null, node,
                why: 'узел ' + node + ': у цели нет ни места, ни чужого влияния' };
        }
        const area = room.includes(capital) ? capital : room[0];
        // After the cube: "Alliance possible? Yes → 7; No → 9" — or, when the cube
        // came from the Chart (node 8), END TURN, as the page prints for node 6.
        const possible = EUBotDiplo.alliancePossible(state, mat, row);
        return Object.assign({ step: 'influence', area, count: EURulesData.BOT.DIPLO_INFLUENCE_ADD,
            next: possible.ok ? EUBotDiplo.N.ALLIANCE : EUBotDiplo.N.MARRIAGE },
        head('влияние в ' + area));
    },

    /**
     * Node 9: "Can enter Royal Marriage? Yes → Select such NPR with highest Base
     * Tax → roll: 1–2 → 10; 3–6 → Place [Royal Marriage] → END TURN."
     */
    royalMarriageStep(state, mat, row, node, turn) {
        if (!EUBotDiplo.canMarry(state, mat, row)) {
            return { step: 'goto', next: EUBotDiplo.N.END, why: 'узел 9: брак невозможен — к узлу 10' };
        }
        const die = EUBotDiplo.roll(state);
        if (die <= EURulesData.BOT.DIPLO_MARRIAGE_ROLL) {
            return { step: 'goto', next: EUBotDiplo.N.END, die,
                why: 'узел 9: бросок ' + die + ' — брака нет, к узлу 10' };
        }
        return { step: 'marriage', next: null, node, target: row.id, die,
            why: 'узел 9: бросок ' + die + ' — брак на столицу' };
    },

    /**
     * Node 10: "Add 2 [Influence] in Areas where no [Influence] has been placed
     * this Turn. (Prefer target's Areas, then adjacent to Bot) → At Peace and has
     * 6+ [Bot Power] left? Yes → node 11; No → END TURN."
     */
    lastStep(state, mat, turn, node) {
        // "At Peace and has 6+ [Bot Power] left?" is asked first here: with no
        // Power the page closes the Turn before it adds anything.
        const left = (mat.botPower || 0) - (mat.botSpent || 0);
        if (EUBotDiplo.atWar(state, mat.id) || left < EURulesData.BOT.DIPLO_POWER_LEFT) {
            return { step: 'end', next: null, node,
                why: 'узел 10: силы в запасе ' + left + ' (нужно ' + EURulesData.BOT.DIPLO_POWER_LEFT
                    + ') или бот в войне — ход кончен' };
        }
        // "Areas where no [Influence] has been placed this Turn" — the Turn's own
        // record answers, and the target's Areas are preferred over the Bot's own.
        const placed = (turn.placed || []).map(a => String(a).toUpperCase());
        const prefer = EUBotDiplo.areasOf(state, (turn.targets || [])[0]).map(a => String(a).toUpperCase());
        const mine = EUBotDiplo.ownAreas(mat);
        const room = a => EURulesData.DIPLO.INFLUENCE_MAX - EUBotDiplo.cubesIn(state, mat, a) > 0;
        const pool = [...new Set(prefer.concat(mine))].filter(a => !placed.includes(a) && room(a));
        if (!pool.length) {
            return { step: 'goto', next: EUBotDiplo.N.SPEND,
                why: 'узел 10: все области, где есть место, уже получили жетон за этот ход — к узлу 11' };
        }
        return { step: 'influence', next: EUBotDiplo.N.SPEND, node, area: pool[0],
            count: EURulesData.BOT.DIPLO_INFLUENCE_ADD, fresh: true,
            why: 'узел 10: 2 влияния в ' + pool[0] + ', где за этот ход влияния не было' };
    },

    /**
     * Node 11: "Go to Diplomatic Target Chart (roll for target, re-roll if same as
     * any previous target this Turn) → Any free space in target's Areas? No → roll
     * again at узел 11. Yes → Has [Influence] < target's Base Tax? No → roll again;
     * Yes → Spend 2 [Bot Power] to add 2 [Influence] → END TURN."
     */
    chartSpend(state, mat, turn, node) {
        const chart = EUBotTarget.chart(mat.id, 'diplomatic');
        if (!chart) {
            return { step: 'end', next: null, node,
                why: 'узел 11: у державы нет печатной дипломатической таблицы целей' };
        }
        const seen = (turn.targets || []).slice();
        let why = 'узел 11: таблица не дала цели';
        for (let i = 0; i < EURulesData.BOT.DIPLO_CHART_REROLLS; i++) {
            const die = EUBotDiplo.roll(state);
            const rolled = EUBotTarget.resolve(state, mat, chart, die, {
                kind: 'diplomatic', rnd: () => EUState.random(state),
                valid: id => EUBotTarget.invalidDiplomatic(state, mat, id).ok,
            });
            if (!rolled.target || Array.isArray(rolled.target)) {
                why = 'узел 11: бросок ' + die + ' → ' + (rolled.name || '—') + ': '
                    + (rolled.why || 'группа целей');
                continue;
            }
            if (seen.includes(rolled.target)) {
                why = 'узел 11: бросок ' + die + ' → ' + rolled.target + ', уже был целью за этот ход';
                continue;
            }
            seen.push(rolled.target);
            const row = EUBotDiplo.row(state, mat, rolled.target);
            const free = (row.areas || []).filter(a => EURulesData.DIPLO.INFLUENCE_MAX
                - EUBotDiplo.cubesIn(state, mat, a) > 0);
            if (!free.length) { why = 'узел 11: у ' + rolled.target + ' нет свободного места'; continue; }
            // "Has [Influence] < target's Base Tax?" — the Bot's cubes in the
            // target's Areas against the printed Base Tax of the Realm.
            const have = (row.areas || []).reduce((n, a) => n + EURules.effectiveInfluence(state, mat, a), 0);
            if (have >= row.tax) {
                why = 'узел 11: влияния ' + have + ' уже не меньше налога ' + row.tax + ' державы ' + rolled.target;
                continue;
            }
            const capital = String(row.capital || '').toUpperCase();
            const area = free.includes(capital) ? capital : free[0];
            return { step: 'chartInfluence', next: null, node, area, target: rolled.target, die,
                count: EURulesData.BOT.DIPLO_INFLUENCE_ADD, cost: EURulesData.BOT.DIPLO_CHART_POWER,
                why: 'узел 11: бросок ' + die + ' → ' + rolled.target + ': 2 силы за 2 влияния в ' + area };
        }
        return { step: 'end', next: null, node, why };
    },

    /** "Can enter Royal Marriage?" — the printed limits: 3 marriages, both at Peace. */
    canMarry(state, mat, row) {
        if (!row || row.married) return false;
        if (EURules.relationSupply(state, mat, 'marriage').needed) return false;
        return EUNpr.isNpr(state, row.id) && EURules.marriageTargetEligible(state, mat, row.id)
            && !EUBotDiplo.atWar(state, mat.id) && !EUBotDiplo.atWar(state, row.id);
    },

    /** The Bot's own Base Tax, as its setup row prints it. */
    myTax(state, mat) {
        const realm = (EU_DATA.realms && EU_DATA.realms.realms || []).find(r => r.id === mat.id);
        return Number((realm && realm['tax' + EUGeography.year(state)]) || 0);
    },

    /** "(Prefer NPR Married to Bot)": the same list, the married ones first. */
    preferMarried(list) {
        if (!list.length) return list;
        const wed = list.filter(r => r.married);
        return wed.length ? wed : list;
    },

    /** "roll a standard die" — the charts' own die, from the table's RNG. */
    roll(state) {
        return EUState.pick(state, EURulesData.BOT.CHART_DIE) + 1;
    },
};
