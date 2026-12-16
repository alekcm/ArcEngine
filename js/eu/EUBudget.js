// EUBudget.js — the arithmetic of one Realm's Round, in ONE place.
//
// Why a separate file: the income of a Realm is shown on four screens (player
// mat, preview card, journal line, bot's own planning). If each screen adds up
// its own way, they drift. Here is the only sum; every screen renders its result.
//
// Pure functions: no state is changed, nothing is written, Math only. Every
// number comes from EURulesData, every rule from the transcription.
/** @satisfies {Record<string, any>} */
const EUBudget = {
    /**
     * Tax Income of a Realm: its Town Track plus Vassals.
     * rules/07-governing.md §7.5: "Each Small Town provides 1, Large 2, Vassal ½".
     * @param {any} realm the per-seat realm record of the state
     */
    taxIncome(realm) {
        const colonies = (realm.colonies || []).filter(c => !(realm.towns || []).some(t => t.area === c.area));
        const small = (realm.towns || []).filter(t => t.size === 'small').length + colonies.filter(c => c.type !== 'large').length;
        const large = (realm.towns || []).filter(t => t.size === 'large').length + colonies.filter(c => c.type === 'large').length;
        const vassals = (realm.vassals || []).length;
        // Vassals pay in pairs, as the table plays it (confirmed by the owner of the
        // game): an odd Vassal adds nothing until its pair comes, so 7 Vassals pay as 6.
        // This is the only place the Vassal Tax is counted: §4.7 reads it from here too.
        const pair = EURulesData.ECONOMY.VASSAL_PAIR;
        const vassalsTaxed = vassals - (vassals % pair);
        // Each Small Town is 1 Ducat, each Large Town 2 (07-governing §7.5); the
        // tax table of the mat only grows when towns are placed back on the map.
        const E = EURulesData.ECONOMY;
        const ducats = small * E.SMALL_TOWN_TAX + large * E.LARGE_TOWN_TAX + vassalsTaxed * E.VASSAL_TAX;
        return { small, large, vassals, vassalsTaxed, ducats: round1(ducats) };
    },

    /**
     * §18.1 "Increased Manpower and Income": "The Holy Roman Emperor's Imperial
     * Authority value is added directly to their Manpower value [and,] during
     * Phase 4, … directly to the Emperor's Tax Income. This additional Tax
     * Income is not considered to be part of Base Tax Income, and it is not
     * included when calculating Manpower" — one number, read off the mat, added
     * to Manpower Capacity and (separately) to a Round's Tax Income, never
     * folded into Base Tax Income itself.
     * @param {any} realm
     * @returns {number}
     */
    imperialBonus(realm) {
        return realm.emperor ? Math.max(0, Number(realm.imperialAuthority) || 0) : 0;
    },

    /**
     * §18.1 "Additional Bonuses": what the Emperor's current Imperial Authority adds
     * to the Round's Monarch Power and Prestige. A Realm that is not the Emperor
     * gets nothing; the rows are the printed ones, taken from the top down.
     * @param {any} realm
     * @returns {{dip:number, mil:number, prestige:number, defend:boolean, ia:number}}
     */
    imperialPowers(realm) {
        const none = { dip: 0, mil: 0, prestige: 0, defend: false, ia: 0 };
        if (!realm || !realm.emperor) return none;
        const ia = Math.max(0, Number(realm.imperialAuthority) || 0);
        const rows = EURulesData.HRE.BONUS_ROWS || [];
        const row = rows.filter(r => ia >= r.at).pop();
        if (!row) return { ...none, ia };
        return { dip: row.dip || 0, mil: row.mil || 0, prestige: row.prestige || 0,
            defend: !!row.defend && ia >= 1, ia };
    },

    /**
     * Manpower Capacity of the mat: the town track, position by position
     * (boards/status-and-player-mats.md). A Small Town gives 1 Manpower per two
     * positions of Base Tax, a Large Town 1 per position, a Vassal 1.
     * The Capital counts as its Large Town track position — the setup card
     * prints it with the same 2 Ducats / 1 Manpower as any Large Town.
     * @param {any} realm the per-seat realm record of the state
     */
    manpower(realm) {
        const tax = this.taxIncome(realm);
        const small = EURulesData.MAT.smallManpower(tax.small);
        const large = EURulesData.MAT.largeManpower(tax.large);
        const vassals = tax.vassals;
        // A mat never shows an empty Manpower Reserve: the printed floor is 3,
        // and only then does the Emperor's own Imperial Authority add on top —
        // it is a bonus to the Realm's Manpower value, not part of the floor.
        const units = Math.max(EURulesData.ARMY.REFRESH_MIN, small + large + vassals)
            + this.imperialBonus(realm) + (realm.manpowerBonus || 0);
        return { small, large, vassals, units };
    },

    /**
     * The Manpower Reserve: what is available to recruit, what is exhausted,
     * and what is already deployed (deployed Regular Units still count towards
     * the total — rules §4.5 A2).
     */
    reserve(realm) {
        const capacity = this.manpower(realm).units;
        let deployed = 0;
        for (const unit of realm.units || []) {
            if (EURulesData.ARMY.LAND.includes(unit.type) && !unit.mercenary && !unit.allied) deployed += unit.count ?? 1;
        }
        const exhausted = Math.max(0, Number.isFinite(realm.manpowerExhausted) ? realm.manpowerExhausted : 0);
        // Before the first change the Reserve is simply the printed setup: the
        // starting Armies were taken out of Available Manpower (rules §3).
        const known = Number.isFinite(realm.manpowerAvailable);
        const available = known ? Math.max(0, realm.manpowerAvailable) : Math.max(0, capacity - deployed - exhausted);
        // The printed rule: the total (deployed included) is updated to the
        // capacity in Cleanup, so a deficit only ever fills up in Cleanup.
        const alliedAvailable = Math.min(available, Math.max(0, realm.alliedManpower || 0));
        const regularAvailable = available - alliedAvailable;
        return { capacity, available, regularAvailable, alliedAvailable, exhausted, deployed, deficit: Math.max(0, capacity - (regularAvailable + exhausted + deployed)) };
    },

    /**
     * Upkeep of the deployed units.
     * rules/04 §4.4 B: 1 Ducat per Regular Unit, 2 per Mercenary, ½ per Ship at sea.
     */
    upkeep(realm) {
        let regular = 0;
        let mercenary = 0;
        let ships = 0;
        for (const unit of realm.units || []) {
            const k = EURulesData.UNITS[unit.type];
            if (!k) continue;
            if (unit.type === 'lightShip' || unit.type === 'heavyShip' || unit.type === 'galley') continue;
            else if (unit.mercenary) mercenary += unit.count || 1;
            else regular += unit.count || 1;
        }
        // Only Ships at sea cost upkeep; a Ship in a Port is not paid for (§4.4 B).
        for (const army of realm.armies || []) {
            if (String(army.where).indexOf('port:') === 0) continue;
            for (const unit of army.units || []) {
                if (EURulesData.ARMY.SEA.includes(unit.type)) ships += unit.count || 0;
            }
        }
        // §19.2: the Papal Controller pays 1 Ducat fewer per Advisor.
        const list = realm.advisors || [];
        const advisors = list.reduce((n, a) => n + (a.upkeep || 0), 0)
            - (realm.papalController ? list.length * EURulesData.CURIA.ADVISOR_DISCOUNT : 0);
        const total = regular * EURulesData.UNITS.infantry.upkeep
            + mercenary * EURulesData.UNITS.infantry.mercenaryUpkeep
            + ships * EURulesData.UNITS.lightShip.upkeep
            + advisors;
        return { regular, mercenary, ships, advisors, ducats: round1(total) };
    },

    /** Map Ill Health is an income penalty, not lower Base Tax/Manpower.
     * Use the Area marker as well as the legacy token flag, so a newly acquired
     * Province in a plagued Area is affected until Cleanup, too. */
    plagueLoss(realm, state = null) {
        const affected = t => t.illHealth || (state?.illHealthAreas || []).includes(t.area);
        const towns = (realm.towns || []).concat((realm.colonies || []).filter(c => !(realm.towns || []).some(t => t.area === c.area)));
        const tax = towns.filter(affected).reduce((n, t) => n + ((t.size || t.type) === 'large' ? EURulesData.ECONOMY.LARGE_TOWN_TAX : EURulesData.ECONOMY.SMALL_TOWN_TAX), 0)
            + (realm.vassals || []).filter(affected).length * EURulesData.ECONOMY.VASSAL_TAX;
        return Math.min(this.taxIncome(realm).ducats, Math.ceil(tax * EURulesData.ECONOMY.PLAGUE_TAX_LOSS));
    },

    /**
     * The whole budget of one Round, item by item, so a panel can show the sum
     * instead of a black box.
     * rules/04 §4.4 B, in the printed order.
     * @param {any} realm
     */
    budget(realm, state = null) {
        const tax = this.taxIncome(realm);
        const upkeep = this.upkeep(realm);
        const stability = realm.stability || 0;
        const rows = [];
        // "Налог с городов" and "Налог с вассалов" are the two halves of one Base
        // Tax Income (07-governing §7.5): `tax.ducats` already adds both, so the
        // Town-only row here is `tax.ducats` minus the Vassal half printed right
        // below it — two full-amount rows would count Vassals twice into `total`,
        // which is what a Round actually pays into `mat.ducats`.
        const scId = state?.opts?.scenario || state?.scenario;
        const sc = scId && typeof EU_DATA !== 'undefined'
            ? (EU_DATA.scenarios?.scenarios || []).find(s => s.id === scId) : null;
        const rules = sc?.rules || {};
        const taxMult = rules.doubleTaxIncome ? EURulesData.SCENARIO.DOUBLE : 1;
        const vassalTax = round1(tax.vassalsTaxed * EURulesData.ECONOMY.VASSAL_TAX * taxMult);
        const townTax = round1(tax.ducats * taxMult - vassalTax);
        const extraTax = Number(rules.extraTaxIncome?.[realm.id] || 0);
        rows.push({ id: 'tax', label: 'Налог с городов', value: townTax });
        rows.push({ id: 'vassalTax', label: 'Налог с вассалов', value: vassalTax });
        if (extraTax) rows.push({ id: 'extraTax', label: 'Доп. налог сценария', value: extraTax });
        // §18.1: the Emperor's Tax Income bonus — Imperial Authority added once,
        // in Phase 4, "not considered to be part of Base Tax Income" (the two
        // rows above), so it is its own row and its own addition to `income`.
        const imperial = this.imperialBonus(realm);
        if (imperial) rows.push({ id: 'imperial', label: 'Императорская власть', value: imperial });
        if (stability > 0) rows.push({ id: 'stability', label: 'Стабильность', value: EURulesData.ECONOMY.STABILITY_INCOME });
        if (stability < 0) rows.push({ id: 'stability', label: 'Стабильность', value: -EURulesData.ECONOMY.STABILITY_INCOME });
        rows.push({ id: 'advisors', label: 'Содержание советников', value: -upkeep.advisors });
        rows.push({ id: 'army', label: 'Содержание войск', value: -round1(upkeep.regular + upkeep.mercenary) });
        rows.push({ id: 'ships', label: 'Флот в море', value: -upkeep.ships });
        const plague = this.plagueLoss(realm, state);
        if (plague) rows.push({ id: 'plague', label: 'Чума', value: -plague });
        const interest = (realm.interest || []).length;
        if (interest) rows.push({ id: 'interest', label: 'Проценты по займам', value: -interest * EURulesData.ECONOMY.INTEREST_PER_TOKEN });

        const total = round1(rows.reduce((n, r) => n + r.value, 0));
        return {
            rows,
            tax,
            upkeep,
            interest,
            imperial,
            plague,
            income: round1(tax.ducats * taxMult + extraTax + imperial + (stability > 0 ? EURulesData.ECONOMY.STABILITY_INCOME : 0)),
            costs: round1(upkeep.ducats + interest * EURulesData.ECONOMY.INTEREST_PER_TOKEN + plague),
            total,
        };
    },

    /**
     * Monarch Power collected in step D.
     * rules/07-governing.md §7.1 and §4.4 D: ruler skill + advisor skill, stability
     * modifiers, Papal Controller; capped on the mat at 10.
     * @param {any} realm
     */
    monarchPower(realm) {
        const ruler = realm.ruler && !realm.interregnum ? realm.ruler.skill : null;
        const base = ruler || { adm: EURulesData.MONARCH.INTERREGNUM_SKILL, dip: EURulesData.MONARCH.INTERREGNUM_SKILL, mil: EURulesData.MONARCH.INTERREGNUM_SKILL };
        const advisor = { adm: 0, dip: 0, mil: 0 };
        for (const a of realm.advisors || []) {
            if (a.skill && advisor[a.type] !== undefined) advisor[a.type] += a.skill;
        }
        const stability = realm.stability || 0;
        let bonus = 0;
        // The thresholds are the ends of the Stability track, not new numbers.
        if (stability >= EURulesData.STABILITY.MAX) bonus += EURulesData.MONARCH.STABILITY_BONUS;
        if (stability <= EURulesData.STABILITY.MIN) bonus -= EURulesData.MONARCH.STABILITY_PENALTY;
        // §18.1 "Additional Bonuses": the Emperor's Imperial Authority adds to the
        // Round's Monarch Power (and, at +6, to Prestige) by the printed table.
        const imperial = this.imperialPowers(realm);
        return {
            adm: base.adm + advisor.adm,
            dip: base.dip + advisor.dip + imperial.dip
                + (realm.papalController ? EURulesData.MONARCH.PAPAL_CONTROLLER_DIP : 0),
            mil: base.mil + advisor.mil + imperial.mil,
            prestige: imperial.prestige,
            imperial: imperial.ia,
            bonus,                       // free Monarch Power the player assigns
            cap: EURulesData.MONARCH.CAP,
        };
    },

    /** Ducats from passing, for the number of players and the order of passing. */
    passDucats(players, order) {
        // Only 3, 4 and 6 players are printed: a table for another count is no
        // table at all, and inventing a 5-player ladder would be a new rule.
        const table = EURulesData.PASS[players];
        if (!table || !(order >= 0)) return 0;
        return typeof table[order] === 'number' ? table[order] : 0;
    },

    /**
     * What playing this card costs the Realm: its own deck's Monarch Power plus
     * any Ducats, with the printed floor of 0 (a card never pays you power).
     * @param {any} card one record of EU_DATA.cards.cards
     */
    cardCost(card) {
        const power = { adm: 0, dip: 0, mil: 0 };
        if (card && card.cost) {
            for (const kind of ['adm', 'dip', 'mil']) {
                power[kind] = Math.max(EURulesData.CARDS.MIN_COST, Number(card.cost[kind]) || 0);
            }
        }
        return { power, ducats: Math.max(0, Number(card && card.cost && card.cost.cost) || 0) };
    },

    /**
     * Monarch Power a Realm can still spend: the tokens on the mat plus the
     * printed income of the Round (what the mat shows as "+N").
     */
    monarchPool(mat) {
        const power = this.monarchPower(mat);
        return {
            adm: (mat.monarch.adm || 0) + power.adm,
            dip: (mat.monarch.dip || 0) + power.dip,
            mil: (mat.monarch.mil || 0) + power.mil,
        };
    },

    /** Does the Realm hold the power and Ducats to play this card? */
    canAffordCard(mat, card) {
        const price = this.cardCost(card);
        const pool = this.monarchPool(mat);
        for (const kind of ['adm', 'dip', 'mil']) {
            if (price.power[kind] > pool[kind]) return false;
        }
        return price.ducats <= (mat.ducats || 0);
    },

    /**
     * Pay for a card and return what was paid. Stored power is spent first;
     * the rest comes out of the printed income of the Round. Ducats follow.
     */
    spendCard(mat, card) {
        const price = this.cardCost(card);
        for (const kind of ['adm', 'dip', 'mil']) {
            let left = price.power[kind];
            const fromToken = Math.min(mat.monarch[kind] || 0, left);
            mat.monarch[kind] = (mat.monarch[kind] || 0) - fromToken;
            left -= fromToken;
            // Income not yet collected cannot go negative: a card costs at most
            // what the pool holds, and the pool was checked before paying.
            if (left > 0) mat.monarch[kind] = Math.min(0, mat.monarch[kind] || 0);
        }
        mat.ducats = round1((mat.ducats || 0) - price.ducats);
        return price;
    },

    /** The Ducats spent keeping drawn cards (Phase 1 C). */
    keepCost(count) {
        return Math.max(0, count | 0) * EURulesData.CARDS.KEEP_COST;
    },

    /**
     * What it costs to raise Stability by one step from where it is now.
     * §19.2: the Papal Controller pays 1 Administrative Power fewer.
     * @param {number} stability
     * @param {boolean} [controller] the Realm holds the Papal Curia
     */
    stabilityCost(stability, controller) {
        return Math.max(0, EURulesData.STABILITY.INCREASE_BASE + (stability || 0)
            - (controller ? EURulesData.CURIA.STABILITY_DISCOUNT : 0));
    },

    /** The price of recruiting one unit; null when the type does not exist. */
    unitPrice(type, kind = 'regular') {
        const u = EURulesData.UNITS[type];
        if (!u) return null;
        if (kind === 'mercenary') return u.mercenary === undefined ? null : u.mercenary;
        if (kind === 'allied') return u.allied === undefined ? null : u.allied;
        return u.recruit;
    },

    /** Whether a Realm can pay for something without going below zero. */
    canPay(realm, ducats) {
        return (realm.ducats || 0) >= ducats;
    },
};

/** One decimal at most: half-ducats are printed values, not floating noise. */
function round1(n) {
    const scale = 1 / EURulesData.ECONOMY.VASSAL_TAX;   // halves live on this scale
    return Math.round((Number(n) + Number.EPSILON) * scale) / scale;
}
