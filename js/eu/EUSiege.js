// EUSiege.js — Sieges and Occupation (§9.8), read by the rule and the panel.
//
// Why a separate file: who Controls a Province is one fact with two readers —
// the Siege command (which places the Occupier's Town) and the Peace terms of §10
// (which ask "is the Enemy's Capital Occupied?"). If each of them compared Town
// names on its own, the two would drift and a Peace could be enforced on a board
// the map does not show. Here is the only answer.
//
// Pure functions: nothing is written. The numbers come from EURulesData.SIEGE,
// the Provinces and their Areas from the state.
/** @satisfies {Record<string, any>} */
const EUSiege = {
    /**
     * Siege Strength of one Army: the printed strength of each Unit, added and
     * rounded down (§09a: "Cavalry — Siege Strength ½ (rounded down)").
     * @param {any} army `{ where, units: [{ type, count }] }`
     * @returns {number}
     */
    strength(army) {
        if (!army) return 0;
        let total = 0;
        for (const unit of army.units || []) {
            const piece = EURulesData.SIEGE.STRENGTH[unit.type];
            if (piece === undefined) continue;            // Ships do not besiege
            total += piece * (unit.count || 0);
        }
        return EURulesData.SIEGE.ROUND_DOWN ? Math.floor(total) : total;
    },

    /**
     * Units a Siege needs to be paid for: the first is covered by the Action, the
     * rest cost 1 Military Power each (§9.8 step 2).
     * @param {number} units
     * @returns {number}
     */
    powerFor(units) {
        return Math.max(0, (units | 0) - 1) + EURulesData.SIEGE.ACTION_POWER;
    },

    /**
     * Every Province on the table with its Area, the Realm that Lawfully Owns it
     * (the mat it sits on) and who Occupies it now (§9.8 "Occupied Provinces").
     * One list, built from the mats, so a screen and a command read the same rows.
     * @returns {Array<{name:string, area:string|null, owner:string, seat:number, size:string,
     *                  capital:boolean, occupiedBy:{seat:number, realm:string, size:string}|null,
     *                  npr?:string, kind?:string, territory?:boolean}>}  `npr` is set on the land of a Realm with no seat.
     */
    provinces(state) {
        const out = [];
        // NPR Provinces (§13): they stand for no mat, so they are read from the
        // NPR's Owned land, and an Occupation is the token on a PR's mat.
        out.push(...this.nprRows(state));
        for (const [seat, mat] of Object.entries(state.mats || {})) {
            if (!mat) continue;
            const seen = new Set();
            const tokens = (mat.towns || []).map(t => ({ ...t, kind: 'town' })).concat((mat.vassals || []).map(t => ({ ...t, kind: 'vassal' })), (mat.colonies || []).map(t => ({ ...t, name: t.area, size: t.type, kind: 'colony', territory: true })));
            for (const town of tokens) {
                if (seen.has(town.name)) continue; seen.add(town.name);
                out.push({
                    name: town.name,
                    area: town.area || null,
                    owner: mat.id,
                    kind: town.kind, territory: !!town.territory,
                    seat: Number(seat),
                    size: town.size || 'small',
                    capital: !!town.capital,
                    // An Occupied Town stands on top of the owner's Town; the token
                    // below stays on the board, so the owner is never lost.
                    occupiedBy: town.occupiedBy || null,
                });
            }
        }
        return out;
    },

    /**
     * The Provinces of the Realms without a seat, and who Occupies each of them.
     * An NPR owns land by its printed Capital Area (§13.4, `EUNpr.provinces`), and
     * a PR that has taken it carries a token of that name on its own mat — one
     * record, read here, so a Siege and a Peace cannot disagree about who holds it.
     * @returns {Array<{name:string, area:string, owner:string, seat:number, npr:string,
     *   size:string, capital:boolean, occupiedBy:null|{seat:number, realm:string, size:string}}>}
     */
    nprRows(state) {
        if (typeof EUNpr === 'undefined') return [];
        const out = [];
        const read = EUNpr.liveContext(state), seated = new Set(read.players.keys());
        const holders = new Map();          // Province (lower case) -> the token on a mat
        for (const [key, mat] of Object.entries(state.mats || {})) {
            if (!mat) continue;
            for (const token of mat.occupied || []) {
                if (token && token.owner === 'npr') {
                    holders.set(String(token.name).toLowerCase(), { seat: Number(key), realm: mat.id, token });
                }
            }
        }
        for (const realm of EUNpr.realms(state)) {
            if (seated.has(realm.id)) continue;
            for (const province of EUNpr.provinces(state, realm.id, read)) {
                const holder = holders.get(String(province.name).toLowerCase());
                out.push({
                    name: province.name,
                    area: province.area,
                    owner: 'npr',
                    npr: realm.id,
                    seat: -1,
                    size: province.size,
                    capital: EUGeography.province(province.name, state)?.capital === true || EUNpr.capitalProvince(realm.id) === province.name,
                    occupiedBy: holder ? { seat: holder.seat, realm: holder.realm, size: province.size } : null,
                });
            }
        }
        return out;
    },

    /** One Province by printed name (the names are unique on the table). */
    province(state, name) {
        const key = String(name || '').toLowerCase();
        return this.provinces(state).find(p => String(p.name).toLowerCase() === key) || null;
    },

    /**
     * Is every Province this Realm Owns in its Capital Area Occupied by `seat`?
     * (§10.1 "Control all Provinces in Loser's Capital Area", terms: Conversion).
     * Every Province the Realm Owns there must be Occupied — a Province of the
     * Area that nobody Owns is not one of "the Provinces".
     */
    controlsCapitalArea(state, realmId, seat) {
        const mine = this.provinces(state).filter(p => p.owner === realmId);
        const cap = mine.find(p => p.capital);
        if (!cap || !cap.area) return false;
        const same = mine.filter(p => p.area === cap.area);
        return same.length > 0 && same.every(p => p.occupiedBy && p.occupiedBy.seat === seat);
    },

    /** Does all of a Realm's de jure land stand Occupied by this seat? (§10.1 Total) */
    occupiesAll(state, realmId, seat) {
        const mine = this.provinces(state).filter(p => p.owner === realmId);
        return mine.length > 0 && mine.every(p => p.occupiedBy && p.occupiedBy.seat === seat);
    },

    /** Tax Value of one Province as the game counts it (§7.5): small 1, large 2. */
    taxValue(province) {
        return province && province.size === 'large' ? 2 : 1;
    },

    /**
     * What a Siege of this Area would cost and take, for the panel and the
     * command: the Enemy Provinces there, the Army that would besiege, its
     * Strength, and whether the printed limit (§9.8 step 3) is met.
     * @returns {any}
     */
    sheet(state, seat, area, where) {
        const mat = state.mats[seat];
        if (!mat) return null;
        const army = (mat.armies || []).find(a => a.where === where) || null;
        const strength = this.strength(army);
        const units = army ? (army.units || []).filter(u => EURulesData.ARMY.LAND.includes(u.type))
            .reduce((n, u) => n + (u.count || 0), 0) : 0;
        // Enemy Provinces of the Area that are not already mine: an Occupied one
        // belongs to the Occupier for the purposes of a Siege (§9.8 step 5).
        const targets = this.provinces(state)
            .filter(p => p.area === area && p.owner !== mat.id && p.occupiedBy !== seat);
        const tax = targets.reduce((n, p) => n + this.taxValue(p), 0);
        return {
            area, where, strength, units,
            power: this.powerFor(units),
            targets: targets.map(p => ({ name: p.name, owner: p.owner, size: p.size,
                capital: p.capital, occupiedBy: p.occupiedBy, tax: this.taxValue(p) })),
            tax, affordable: strength >= tax,
        };
    },
};
