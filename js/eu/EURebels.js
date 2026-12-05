// EURebels.js — Unrest, Rebel Dice, Rebel Units and Liberation (§14), read by the
// rule and by the panel.
//
// Why a separate file: the same facts are asked from two sides. The Event reader
// must know WHICH Provinces can take Unrest at all; the Rebel Dice step must know
// where Unrest already stands and which Towns are Core; the map must be able to
// show a Rebel Town. If each of them walked the mats on its own, the three would
// drift and a Rebellion could land on a Province that is not on the board.
//
// The rule is one page (rules/14-rebels.md) and it is short:
//   * Unrest sits on a Town or a Vassal — one Province, one token face-up;
//   * Unrest covered by a Rebel Town or by an Occupant does not count (§14.1);
//   * NPR Provinces can never have Unrest (§14.1);
//   * Rebel Dice are rolled per AREA, not per Province (§14.2);
//   * a Rebel Unit sieges one Small Province or half of a Large one (§14.3).
//
// Pure functions: nothing is written. Writing is the rule's job (EURules).
/** @satisfies {Record<string, any>} */
const EURebels = {
    /**
     * Every Province of one Realm with what a Rebel roll needs to know about it:
     * its Area, its printed size, whether it is a Core Province (the Realm's own
     * Town, not one it merely Occupies) and whether its Unrest counts (§14.1).
     * @param {any} mat the Realm's mat
     * @returns {Array<{name:string, area:string|null, size:string, capital:boolean,
     *   unrest:boolean, counted:boolean, rebel:boolean, occupied:boolean}>}
     */
    provinces(mat) {
        if (!mat) return [];
        const out = [];
        for (const town of mat.towns || []) {
            out.push(this.row(town));
        }
        for (const vassal of mat.vassals || []) {
            out.push(this.row(vassal));
        }
        return out;
    },

    /** One Town/Vassal as a row: the size, the Unrest and whether it counts. */
    row(town) {
        const rebel = !!(town && town.rebel);
        const occupied = !!(town && town.occupiedBy);
        return {
            name: town.name,
            area: town.area || null,
            size: town.size || 'small',
            capital: !!town.capital,
            unrest: !!town.unrest,
            // §14.1: "Unrest that is covered by a Rebel Town or Town of a PR
            // Occupant does not count for any purpose."
            counted: !!town.unrest && !rebel && !occupied,
            rebel,
            occupied,
        };
    },

    /**
     * The Areas of one Realm that hold counted Unrest, in the printed order of the
     * map — one entry per Area, because a Rebel Die is rolled per Area (§14.2).
     * @returns {Array<{area:string, provinces:string[], unrest:number, rebelUnits:number}>}
     */
    unrestAreas(mat) {
        const rows = this.provinces(mat).filter(p => p.counted && p.area);
        const byArea = new Map();
        for (const row of rows) {
            if (!byArea.has(row.area)) byArea.set(row.area, []);
            byArea.get(row.area).push(row.name);
        }
        return [...byArea.entries()].map(([area, provinces]) => ({
            area,
            provinces,
            unrest: provinces.length,
            // §14.2: one Rebel Die for each Town/Vassal with Unrest.
            dice: provinces.length,
            rebelUnits: this.rebelUnits(mat, area),
        }));
    },

    /** Rebel Units of one Realm standing in an Area (they are on the Realm's mat). */
    rebelUnits(mat, area) {
        return (mat && mat.rebelUnits || []).filter(u => String(u.where).toUpperCase() === String(area).toUpperCase())
            .reduce((n, u) => n + (u.count || 0), 0);
    },

    /**
     * §14.3: "1 Rebel Unit can Siege 1 Small Province. 2 Rebel Units can siege 1
     * Large Province". Which Provinces the Rebels take, in the order the rule
     * picks them: Large first, then alphabetically.
     * @returns {string[]} the Provinces the given Units can take
     */
    siegeTargets(rows, rebelUnits) {
        // §14.3: "The Rebels prefer to Siege Large Provinces, if they have the
        // required Siege Strength" — so the order is Large first (alphabetical
        // among themselves), then Small. A Province they cannot pay for is
        // skipped, and the rest of the strength is spent on what they can take.
        let left = Math.max(0, rebelUnits | 0);
        const out = [];
        const cost = row => (row.size === 'large' ? 2 : 1);
        const sorted = rows.slice().sort((a, b) => (cost(a) === cost(b)
            ? String(a.name).localeCompare(String(b.name))
            : cost(b) - cost(a)));
        for (const row of sorted) {
            if (left < cost(row)) continue;
            out.push(row.name);
            left -= cost(row);
        }
        return out;
    },
};
