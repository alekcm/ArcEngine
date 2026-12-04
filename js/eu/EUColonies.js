// EUColonies.js — Territories, the Colonist Pool and the rules the Explore and
// Colonize Actions read from them. Pure reads over `state`; the commands that
// change it live in EURules.js.
//
// Sources (transcription, rules/):
//   05-basic-actions  Explore (p. 12), Colonize (p. 14), Colonial Claims
//   04-phases         Cleanup A5: Colonists = Colonial Claims on the board, max 4 a PR (p. 10)
//   16b-events        Native Uprising: 1 Colonist from the Pool (p. 41)
//   boards/e3         Territories are the Distant Areas with a circled number
//
// Known limits, stated where they bite and not hidden:
//   * Sea connections (Light Ships, Sea Zones, port → Sea Zone links) are not on
//     the corpus as data (DEBT-PORT-1). Colonize chains are read over land only.
//   * The Exploration Die faces are not printed as text; see DIE_FACES below.

const EUColonies = {
    /** The printed numbers of the Colonies rules live in EURulesData.COLONIES. */
    C: EURulesData.COLONIES,

    /**
     * Faces of the Exploration Die as the two charts allow. The text names the hazard
     * branch as "2 [skull] or 3 [skull]" and the ordinary branch as "1 or 2" (solo
     * chart, node 5), so the faces are: 1 and 2 ordinary, 2 and 3 with hazard. The
     * number of each face is not printed in the text. Check against a physical die.
     */
    /** The faces of the Exploration Die, read from EURulesData.COLONIES. */
    DIE_FACES: EURulesData.COLONIES.DIE_FACES,

    upper(name) {
        return String(name || '').toUpperCase();
    },

    /** Every Territory the boards print as a circled number: [AREA, number]. */
    territories() {
        const rows = (typeof EU_DATA !== 'undefined' && EU_DATA.areas && EU_DATA.areas.areas) || [];
        return rows
            .filter(a => Number.isFinite(a.territory))
            .map(a => [this.upper(a.name), a.territory]);
    },

    /** The circled number of a Territory, or null for any other Area. */
    territoryNumber(area) {
        const key = this.upper(area);
        const hit = this.territories().find(([name]) => name === key);
        return hit ? hit[1] : null;
    },

    /** Colonies (Small Towns on Territories) of every Realm: [{area, realm}]. */
    colonies(state) {
        const out = [];
        for (const mat of Object.values(state.mats || {})) {
            if (!mat) continue;
            for (const c of mat.colonies || []) out.push({ area: this.upper(c.area), realm: mat.id });
        }
        return out;
    },

    /** A Territory nobody has settled: no Colony of any Realm stands in it. */
    vacant(state, area) {
        const key = this.upper(area);
        return !this.colonies(state).some(c => c.area === key);
    },

    /**
     * Colonial Claims of a Realm: its Claims on vacant Territories. A Claim on an
     * occupied Territory is an ordinary Claim, not a Colonial one.
     */
    colonialClaims(state, mat) {
        return (mat.claims || []).filter(c => this.territoryNumber(c) !== null && this.vacant(state, c));
    },

    /** Colonists a Realm adds in Cleanup A5: its Colonial Claims, at most 4. */
    colonistGain(state, mat) {
        return Math.min(this.C.CLEANUP_MAX, this.colonialClaims(state, mat).length);
    },

    /** The capital Area of a Realm, uppercased, or null. */
    capitalOf(mat) {
        const realm = (typeof EUPlayers !== 'undefined' && EUPlayers.realmById) ? EUPlayers.realmById(mat.id) : null;
        return realm && realm.capitalArea ? this.upper(realm.capitalArea) : null;
    },

    /** Land neighbours of an Area, uppercased. Adjacency is keyed in any case. */
    near(state, area) {
        const key = this.upper(area);
        const adj = state.adjacency || {};
        const hit = Object.keys(adj).find(k => this.upper(k) === key);
        return new Set((hit ? adj[hit] : []).map(a => this.upper(a)));
    },

    /**
     * The Areas a Realm stands in on land: its capital, its Towns, its Colonies and
     * its Influence. Adjacency to any of them is "adjacent to your Realm".
     */
    ownAreas(state, mat) {
        const out = new Set();
        const cap = this.capitalOf(mat);
        if (cap) out.add(cap);
        for (const t of mat.towns || []) if (t.area) out.add(this.upper(t.area));
        for (const c of mat.colonies || []) out.add(this.upper(c.area));
        for (const i of mat.influence || []) out.add(this.upper(i.area));
        return out;
    },

    /**
     * rules/05 Colonize: a continuous chain from the capital Area through Areas that
     * hold this Realm's Towns (or Colonies) ends next to the target. Land only; Sea
     * Zones are not on the map data yet.
     */
    connected(state, mat, area) {
        const start = this.capitalOf(mat);
        const target = this.upper(area);
        if (!start) return false;
        const towns = new Set([
            ...(mat.towns || []).map(t => this.upper(t.area)).filter(Boolean),
            ...(mat.colonies || []).map(c => this.upper(c.area)),
        ]);
        const seen = new Set([start]);
        const queue = [start];
        while (queue.length) {
            const here = queue.shift();
            const nbrs = this.near(state, here);
            if (nbrs.has(target)) return true;
            for (const next of nbrs) {
                if (seen.has(next) || !towns.has(next)) continue;
                seen.add(next);
                queue.push(next);
            }
        }
        return false;
    },

    /**
     * Territories a roll of `number` can discover for this Realm: matching the
     * number, next to one of its land Areas, without a Claim of its own already. A
     * hazard roll allows only the vacant ones.
     */
    discoverable(state, mat, number, hazard) {
        const own = this.ownAreas(state, mat);
        const mine = new Set((mat.claims || []).map(c => this.upper(c)));
        return this.territories()
            .filter(([name, n]) => n === number && !mine.has(name))
            .filter(([name]) => !hazard || this.vacant(state, name))
            .filter(([name]) => [...this.near(state, name)].some(a => own.has(a)))
            .map(([name]) => name);
    },

    /** The Territory a bot should colonize now: a connected colonial Claim, or null. */
    botColonyArea(state, mat) {
        return this.colonialClaims(state, mat).find(c => this.connected(state, mat, c)) || null;
    },
};
