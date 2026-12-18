// EUColonies.js — Territories, the Colonist Pool and the rules the Explore and
// Colonize Actions read from them. Pure reads over `state`; the commands that
// change it live in EURules.js.
//
// Sources (transcription, rules/):
//   05-basic-actions  Explore (p. 12), Colonize (p. 14), Colonial Claims
//   04-phases         Cleanup A5: Colonists = Colonial Claims on the board, max 4 a PR (p. 10)
//   16b-events        Native Uprising: 1 Colonist from the Pool (p. 41)
//   review/areas.md   Territories are the Distant Areas with a circled number
//
// Known limits, stated where they bite and not hidden:
//   * The Exploration Die faces are read from its die sheet, not from the text;
//     see DIE_FACES below.

const EUColonies = {
    /** The printed numbers of the Colonies rules live in EURulesData.COLONIES. */
    C: EURulesData.COLONIES,

    /**
     * Faces of the Exploration Die, read from the die sheet (Без названия.jpg): 1 three
     * times, 2 once ordinary, and 2 and 3 each with the skull hazard. The text names
     * the hazard branch as "2 [skull] or 3 [skull]" and agrees with the sheet.
     */
    /** The faces of the Exploration Die, read from EURulesData.COLONIES. */
    DIE_FACES: EURulesData.COLONIES.DIE_FACES,

    upper(name) {
        return String(name || '').toUpperCase();
    },

    /** Every Territory the boards print as a circled number: [AREA, number]. */
    territories(stateOrYear) {
        const rows = EUGeography.snapshot(stateOrYear).areas;
        return rows
            .filter(a => Number.isFinite(a.territory))
            .map(a => [this.upper(a.name), a.territory]);
    },

    /** The circled number of a Territory, or null for any other Area. */
    territoryNumber(area, stateOrYear) {
        const key = this.upper(area);
        const hit = this.territories(stateOrYear).find(([name]) => name === key);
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
        return (mat.claims || []).filter(c => this.territoryNumber(c, state) !== null && this.vacant(state, c));
    },

    /** Colonists a Realm adds in Cleanup A5: its Colonial Claims, at most 4. */
    colonistGain(state, mat) {
        const scId = state?.opts?.scenario || state?.scenario;
        const sc = scId && typeof EU_DATA !== 'undefined'
            ? (EU_DATA.scenarios?.scenarios || []).find(s => s.id === scId) : null;
        const inti = sc?.rules?.intiReligion && mat?.id === 'inca' ? 1 : 0;
        return Math.min(this.C.CLEANUP_MAX, this.colonialClaims(state, mat).length) + inti;
    },

    /** The capital Area of a Realm, uppercased, or null. */
    capitalOf(mat, state) {
        const realm = (typeof EUPlayers !== 'undefined' && EUPlayers.realmById) ? EUPlayers.realmById(mat.id) : null;
        return (mat.towns || []).find(t => t.capital)?.area || EUGeography.capitalAreaFor(realm, state);
    },

    /** Land neighbours of an Area, uppercased. Adjacency is keyed in any case. */
    near(state, area) {
        const key = this.upper(area);
        const adj = state.adjacency || {};
        const hit = Object.keys(adj).find(k => this.upper(k) === key);
        return new Set((hit ? adj[hit] : []).map(a => this.upper(a)));
    },

    /**
     * "Requires ‘Quest for the New World’ to use Ships for Exploring" (rules/05,
     * Explore). The printed card is the only test: a Realm either has researched
     * that Idea face (`mat.ideas`) or it explores by land only.
     * @param {any} mat
     * @returns {boolean}
     */
    hasQftNW(mat) {
        const faces = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.ideas) || [];
        return (mat && mat.ideas || []).some(id => {
            const face = faces.find(f => f.id === id);
            return !!face && /quest for the new world/i.test(String(face.title || ''));
        });
    },

    /**
     * Sea Zones where this Realm keeps a Light Ship, uppercased. Explore step 1
     * allows one Light Ship to be sailed into a Zone of a Distant Continent, and
     * the Discovery "must be adjacent to your Realm or, if you have [QftNW], 1 of
     * your Ships" (rules/05) — so a Ship in a Zone is the other leg of adjacency.
     * @param {any} mat
     * @returns {Set<string>}
     */
    shipZones(mat) {
        const out = new Set();
        for (const army of (mat && mat.armies) || []) {
            if (!army || !army.where) continue;
            if (String(army.where).startsWith('port:')) continue;
            const light = (army.units || []).some(u => u.count > 0 && String(u.type) === 'lightShip');
            if (light) out.add(this.upper(army.where));
        }
        return out;
    },

    /**
     * The Sea Zones a Territory washes: the printed Port of the Area and the Zones
     * under it (geography `ports`). This is the other half of Explore's "adjacent
     * to … 1 of your Ships": a Light Ship in one of these Zones can Discover it.
     * @param {string} area
     * @param {any} state
     * @returns {Set<string>}
     */
    seasOfArea(area, state) {
        const out = new Set();
        const key = this.upper(area);
        const row = (EUGeography.snapshot(state).areas || []).find(a => this.upper(a.name) === key);
        for (const portName of (row && row.ports) || []) {
            const port = EUGeography.port(portName, state);
            if (port) for (const z of port.seas || []) out.add(this.upper(z));
        }
        // An unnamed Main-Flag Area (HRE & Italy board) faces the Sea Zones it is drawn against.
        for (const z of (row && row.seas) || []) out.add(this.upper(z));
        return out;
    },

    /**
     * The Areas a Realm stands in on land: its capital, its Towns, its Colonies and
     * its Influence. Adjacency to any of them is "adjacent to your Realm".
     */
    ownAreas(state, mat) {
        const out = new Set();
        const cap = this.capitalOf(mat, state);
        if (cap) out.add(cap);
        for (const t of mat.towns || []) if (t.area) out.add(this.upper(t.area));
        for (const c of mat.colonies || []) out.add(this.upper(c.area));
        for (const i of mat.influence || []) out.add(this.upper(i.area));
        return out;
    },

    /**
     * rules/05 Colonize: "This Colonial Claim must be connected to your Capital
     * Area through a continuous chain of intermediate Areas and Sea Zones with
     * your Towns and/or Light Ships." The chain walks Areas that hold this
     * Realm's Towns (or Colonies) and Sea Zones that hold its Light Ships; a Port
     * joins its Province's Area to the Zones the Port faces, so an Area with a
     * Ship in one of its Ports' Zones is one step from those Zones.
     *
     * The capital is a start of the chain even without a Town token of its own:
     * a Realm's Capital Area is where its chain begins.
     */
    connected(state, mat, area) {
        const start = this.capitalOf(mat, state);
        const target = this.upper(area);
        if (!start) return false;
        // The Sea Zones next to an Area, read through its Ports: a Zone and the
        // Port facing it are neighbours, exactly as a Ship enters and leaves it.
        const zones = this.seaZones(state);
        const portZones = new Map();     // AREA -> Set(Zone)
        for (const port of zones.ports) {
            if (!port.area) continue;
            const key = this.upper(port.area);
            if (!portZones.has(key)) portZones.set(key, new Set());
            for (const z of port.seas || []) portZones.get(key).add(this.upper(z));
        }
        const zonePorts = new Map();     // Zone -> [AREA]
        for (const [a, set] of portZones) {
            for (const z of set) {
                if (!zonePorts.has(z)) zonePorts.set(z, []);
                zonePorts.get(z).push(a);
            }
        }
        const ships = new Set();
        for (const army of mat.armies || []) {
            if (!army || !army.where) continue;
            if (String(army.where).startsWith('port:')) continue;
            if ((army.units || []).some(u => u.count > 0 && String(u.type).includes('Ship'))
                || (army.units || []).some(u => u.count > 0 && u.type === 'galley')) {
                ships.add(this.upper(army.where));
            }
        }
        const towns = new Set([
            ...(mat.towns || []).map(t => this.upper(t.area)).filter(Boolean),
            ...(mat.colonies || []).map(c => this.upper(c.area)),
        ]);
        const seen = new Set([start]);
        const queue = [start];
        while (queue.length) {
            const here = queue.shift();
            // The target is the end of the chain: an Area reached through the sea
            // is the claim's own Area, and its neighbours were printed as the
            // chain already. Without this the long leg over water never lands.
            if (here === target) return true;
            const land = this.near(state, here);
            if (land.has(target)) return true;
            for (const next of land) {
                if (seen.has(next) || !towns.has(next)) continue;
                seen.add(next);
                queue.push(next);
            }
            // The Sea: from a Zone with a Light Ship of mine, to any Port Zone the
            // Ship's Zone faces, and on through Zones joined by Ships.
            if (ships.has(here)) {
                for (const next of this.seaNear(state, here)) {
                    if (seen.has(next) || !ships.has(next)) continue;
                    seen.add(next);
                    queue.push(next);
                }
                for (const next of zonePorts.get(here) || []) {
                    if (seen.has(next)) continue;
                    seen.add(next);
                    queue.push(next);
                }
            } else if (portZones.has(here)) {
                for (const z of portZones.get(here)) {
                    if (seen.has(z) || !ships.has(z)) continue;
                    seen.add(z);
                    queue.push(z);
                }
            }
        }
        return false;
    },

    /** The printed Sea table of the board: Ports and Zone adjacency. */
    seaZones(state) {
        const book = EUGeography.book();
        const ports = [];
        for (const [name, entry] of Object.entries(EUGeography.snapshot(state).ports || {})) {
            // A Territory is a Port of its own: the Port table keys it by the Area
            // name and prints no Province, so the key is the Area in that case.
            // Without this fallback every overseas Port has no Area and the sea
            // chain of §05 "Colonize" can never reach a Colonial Claim.
            ports.push({ name, province: entry.province || name, area: entry.area || name,
                seas: (entry.seas || []).slice(), island: !!entry.island });
        }
        return { ports, adjacency: book.seas.adjacency };
    },

    /**
     * The Sea Zones that wash a Distant Continent: the Zones printed under the
     * Ports of the Territories (rules/05: a Territory is a circled Area of such a
     * continent). An Explore move of a Light Ship must end in one of them.
     */
    distantZones(state) {
        const out = new Set();
        for (const port of this.seaZones(state).ports) {
            const area = this.upper(port.area);
            if (this.territoryNumber(area, state) === null) continue;
            for (const z of port.seas || []) out.add(this.upper(z));
        }
        return out;
    },

    /** Sea Zones next to a Sea Zone, uppercased. */
    seaNear(state, zone) {
        const book = EUGeography.book();
        const key = Object.keys(book.seas.adjacency).find(k => this.upper(k) === this.upper(zone));
        return new Set((key ? book.seas.adjacency[key] : []).map(z => this.upper(z)));
    },

    /**
     * Territories a roll of `number` can discover for this Realm: matching the
     * number, next to one of its land Areas, without a Claim of its own already. A
     * hazard roll allows only the vacant ones.
     */
    discoverable(state, mat, number, hazard) {
        const own = this.ownAreas(state, mat);
        const mine = new Set((mat.claims || []).map(c => this.upper(c)));
        return this.territories(state)
            .filter(([name, n]) => n === number && !mine.has(name))
            .filter(([name]) => !hazard || this.vacant(state, name))
            // "Any Discovery made must be adjacent to your Realm or, if you have
            // ‘Quest for the New World’, 1 of your Ships" (rules/05, Explore). A
            // Territory is reached through the Areas that touch it — or, with the
            // Idea, through the Sea Zone a Light Ship of the Realm sits in.
            .filter(([name]) => [...this.near(state, name)].some(a => own.has(a))
                || (this.hasQftNW(mat) && [...this.shipZones(mat)]
                    .some(z => this.seasOfArea(name, state).has(this.upper(z)))))
            // A named Scenario may close Areas for good ("S2-01: the 23 Areas of
            // Russia, Siberia and the steppe are not in play"). The Action itself
            // refuses those, so the list must not offer them either — otherwise
            // the bot picks one and the player sees a dead button.
            .filter(([name]) => !(typeof EURules !== 'undefined' && EURules.isOffLimits
                && EURules.isOffLimits(state, name)))
            .map(([name]) => name);
    },

    /** The Territory a bot should colonize now: a connected colonial Claim, or null. */
    botColonyArea(state, mat) {
        return this.colonialClaims(state, mat).find(c => this.connected(state, mat, c)) || null;
    },
};
