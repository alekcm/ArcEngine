// EUNpr.js — Non-Player Realms on the map (§13): their Provinces, their Strength
// and the Units they defend an Area with (§13.4).
//
// Why a separate file: an NPR is not a Realm with a mat. It Owns Provinces by its
// flag and defends with Units that only exist for the length of one Battle. Two
// readers need that answer — the map (who owns what, where a PR may march) and
// the rules (how many Units stand in the way) — and if each of them counted the
// Provinces of an NPR on its own, the panel would promise a defence the Battle
// does not field.
//
// Where the Provinces of an NPR come from: the boards print a Capital Area and a
// Base Tax for every Realm (`data/realms.json`), and the map prints which Area
// each Province belongs to (`data/areas.json`). An NPR therefore Owns every
// Province of its Capital Area that no Realm with a setup card claims — that is
// the only reading of the two printed tables that does not invent land. When the
// transcription grows a Province list per NPR, this one function is where it
// enters, and nothing else changes.
//
// Pure: nothing is written here.
/** @satisfies {Record<string, any>} */
const EUNpr = {
    /** The Province -> Area table of the map, built once. */
    areaOf() {
        if (this._areaOf) return this._areaOf;
        const book = typeof EU_DATA !== 'undefined' && EU_DATA.areas ? EU_DATA.areas : { province: {} };
        this._areaOf = book.province || {};
        return this._areaOf;
    },

    /**
     * The Area name as the map prints it. The boards abbreviate ("Moscow & R.",
     * "Wall. & Bul."), the map does not ("MOSCOW & RYAZAN"), so a printed name is
     * matched word by word: same number of words, each one a beginning of the
     * map's word. A name that matches nothing is null — never a guess.
     * @returns {string|null}
     */
    resolveArea(name) {
        const norm = s => String(s || '').toUpperCase().replace(/[.’']/g, '').replace(/\s+/g, ' ').trim();
        const book = (typeof EU_DATA !== 'undefined' && EU_DATA.areas ? EU_DATA.areas.areas : []) || [];
        const want = norm(name);
        if (!want) return null;
        const exact = book.find(a => norm(a.name) === want);
        if (exact) return exact.name;
        const words = want.replace(/\./g, '').split(' ').filter(Boolean);
        const fits = book.filter(a => {
            const full = norm(a.name).replace(/\./g, '').split(' ').filter(Boolean);
            return full.length === words.length && words.every((w, i) => full[i].startsWith(w));
        });
        return fits.length === 1 ? fits[0].name : null;
    },

    /** The Area a printed Province belongs to, or null. */
    areaName(province) {
        const table = this.areaOf();
        if (!province) return null;
        const hit = table[province]
            || Object.keys(table).find(k => String(k).toLowerCase() === String(province).toLowerCase());
        return hit ? table[hit] : null;
    },

    /** Every Realm record of the transcription: playable (a setup card) or NPR. */
    realms() {
        return (typeof EU_DATA !== 'undefined' && EU_DATA.realms ? EU_DATA.realms.realms : []) || [];
    },

    /**
     * Provinces the setup cards of the table give to a Realm that has none here.
     * PRs print their Provinces; NPRs print a Capital Area and a Base Tax.
     * @returns {Set<string>} lower-cased Province names
     */
    claimedProvinces() {
        if (this._claimed) return this._claimed;
        const taken = new Set();
        for (const realm of this.realms()) {
            for (const p of (realm.setup && realm.setup.provinces) || []) {
                if (p && p.name) taken.add(String(p.name).toLowerCase());
            }
        }
        this._claimed = taken;
        return taken;
    },

    /** Is this Realm an NPR — a Realm with no setup card at the table? */
    isNpr(state, id) {
        if (Object.values(state.mats || {}).some(m => m && m.id === id)) return false;
        return !!this.realmById(id);
    },

    /** The Realm record of an NPR, or null. */
    realmById(id) {
        return this.realms().find(r => r.id === id) || null;
    },

    /**
     * The Realm an Area belongs to when 2+ Realms print the same Capital Area
     * ("Aragon" is the Capital Area of both Aragon and Navarra, "Moscow & R." of
     * Muscovy, Tver, Ryazan and Odoyev). The map shows one flag per Province and
     * the transcription records Areas, not flags, so the only reading the two
     * printed tables allow is: the Area goes to the Realm with the largest printed
     * Base Tax — the one whose host the Area is named after. A Realm printed with
     * no Tax for 1444 (a 1618-only entry) owns none of it.
     * @returns {string|null} the Realm id, or null when the Area is unknown
     */
    areaOwner(name) {
        const want = String(name || '').toUpperCase();
        if (!want) return null;
        this._owner = this._owner || new Map();
        if (this._owner.has(want)) return this._owner.get(want);
        const mine = this.realms().filter(r => {
            const capital = this.resolveArea(r.capitalArea);
            return capital && String(capital).toUpperCase() === want;
        });
        if (!mine.length) return null;
        const tax = r => (r.tax1444 === null || r.tax1444 === undefined ? -1 : Number(r.tax1444));
        const owner = mine.slice().sort((a, b) => (tax(b) - tax(a)) || String(a.id).localeCompare(String(b.id)))[0].id;
        this._owner.set(want, owner);
        return owner;
    },

    /**
     * The Provinces an NPR Owns: the unclaimed Provinces of the Areas its capital
     * and its Vassals are printed in (§13 "Each NPR ... Owns all Provinces bearing
     * its flag"). The reading used here is declared above — Capital Area, minus
     * what a setup card claims, and only the Area's one owner — and `said` on the
     * screen carries that sentence to the player.
     * @returns {Array<{name:string, area:string, size:string, tax:number}>}
     */
    provinces(state, id) {
        // The answer is the same for the whole game (it reads printed tables, not
        // the board), and every Siege row asks it for every NPR: one cache, and a
        // copy out so a caller cannot edit the shared list.
        this._prov = this._prov || new Map();
        if (this._prov.has(id)) return this._prov.get(id).slice();
        const realm = this.realmById(id);
        if (!realm) return [];
        const areas = new Set();
        const capital = this.resolveArea(realm.capitalArea);
        if (capital) areas.add(capital);
        const claimed = this.claimedProvinces();
        const sizes = this.sizes();
        const out = [];
        const book = (typeof EU_DATA !== 'undefined' && EU_DATA.areas ? EU_DATA.areas.areas : []) || [];
        for (const area of areas) {
            if (this.areaOwner(area) !== id) continue;      // one Area, one owner
            const entry = book.find(a => String(a.name).toUpperCase() === area);
            if (!entry) continue;
            for (const name of entry.provinces || []) {
                if (claimed.has(String(name).toLowerCase())) continue;
                out.push({ name, area: entry.name, size: sizes[String(name).toLowerCase()] || 'small',
                    tax: sizes[String(name).toLowerCase()] === 'large' ? 2 : 1 });
            }
        }
        this._prov.set(id, out);
        return out.slice();
    },

    /** Province -> printed size (the setup cards mark a Large Province). */
    sizes() {
        if (this._sizes) return this._sizes;
        const out = {};
        for (const realm of this.realms()) {
            for (const p of (realm.setup && realm.setup.provinces) || []) {
                if (p && p.name) out[String(p.name).toLowerCase()] = p.large ? 'large' : 'small';
            }
        }
        this._sizes = out;
        return out;
    },

    /** The Areas an NPR Owns Provinces in. */
    areaNames(state, id) {
        return [...new Set(this.provinces(state, id).map(p => p.area))];
    },

    /**
     * §§13.4, 09a: Military Capacity — the combined Tax Value of the Provinces an
     * NPR Owns in and adjacent to an Area. An Occupied Province never counts, and
     * a +1 Manpower token would count as one more Tax Value (this build has none).
     * @param {any} state
     * @param {string} id the NPR
     * @param {string} area the Area under attack
     * @param {Function} [occupied] (provinceName) => is it Occupied by someone
     * @returns {number}
     */
    mc(state, id, area, occupied) {
        const near = new Set([String(area).toUpperCase()]
            .concat(((state.adjacency && state.adjacency[area]) || []).map(a => String(a).toUpperCase())));
        return this.provinces(state, id)
            .filter(p => near.has(String(p.area).toUpperCase()))
            .filter(p => !(occupied && occupied(p.name)))
            .reduce((n, p) => n + p.tax, 0);
    },

    /** §§13.4, 13 "NPR Strength": the Tax Value of all its Provinces and Vassals'. */
    strength(state, id) {
        return this.provinces(state, id).reduce((n, p) => n + p.tax, 0);
    },

    /**
     * The Units an NPR fields to defend one Area: one Infantry per point of MC
     * (§13.4 "The NPR will always defend their Areas with a number of Infantry
     * Units equal to their MC for this Area"), halved when it is a PR's Active Ally.
     * @returns {{units:number, mc:number, ally:boolean}}
     */
    defenders(state, id, area, opts = {}) {
        const mc = this.mc(state, id, area, opts.occupied);
        const ally = !!opts.ally;
        return { units: ally ? Math.floor(mc * EURulesData.NPR.ALLY_HALF) : mc, mc, ally };
    },

    /**
     * Every NPR on the map that stands at War with this PR (§13.4 "Warfare vs.
     * NPRs"): a War the table declared on it, or one an Event forced. Wars live in
     * `state.wars` like any other, so there is one list.
     * @returns {Array<string>}
     */
    enemiesOf(state, realmId) {
        const out = new Set();
        for (const war of state.wars || []) {
            if (war.ended) continue;
            if (war.attacker === realmId) out.add(war.defender);
            if (war.defender === realmId) out.add(war.attacker);
        }
        return [...out].filter(id => this.isNpr(state, id));
    },
};
