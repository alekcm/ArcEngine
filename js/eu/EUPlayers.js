// EUPlayers.js — a Realm's mat, built from the printed starting position.
//
// The setup card of a Realm (data/realms.json) is the only source of what a
// player owns on the first Round: towns, vassals, influence, army, ruler. This
// file turns that record into the numbers a mat shows, once, and nowhere else.
//
// It does NOT compute income: that is EUBudget, so a panel and the printer of a
// mat always agree.
/** @satisfies {Record<string, any>} */
const EUPlayers = {
    /** Starting ducats and monarch power come from the aid + scenario, not the card. */
    START_DUCATS: 0,
    START_STABILITY: 0,

    /**
     * Turn one Realm record into a mat.
     * @param {any} realm a record of EU_DATA.realms.realms
     * @param {string} [religion] the state religion, when the scenario changes it
     */
    mat(realm, religion) {
        const s = realm.setup || {};
        const ruler = s.ruler || {};
        return {
            id: realm.id,
            name: realm.name.replace('*', ''),
            religion: religion || realm.religion1444 || null,
            stability: this.START_STABILITY,
            ducats: this.START_DUCATS,
            towns: this.towns(realm),
            vassals: this.vassals(realm),
            influence: (s.influence || []).map(i => ({ area: i.area.toLowerCase(), value: i.value })),
            merchants: (s.merchants || []).slice(),
            units: this.units(realm),
            advisors: [],
            interest: [],
            prestige: 0,
            monarch: { adm: 0, dip: 0, mil: 0 },
            ruler: ruler.abilities
                ? { name: ruler.name || null, skill: { ...ruler.abilities }, years: ruler.years || null }
                : null,
            interregnum: Boolean(ruler.interregnum || ruler.council),
            papalController: false,
            emperor: Boolean(realm.id === 'austria' && s.imperialInfluence && s.imperialInfluence.length),
            hasPassed: false,
            eventsTaken: 0,
            // The Round whose cards this Realm has already drawn; '' — none yet.
            drawnFor: '',
            // Display Cards in front of the Realm: `[{ id, uses, used }]`.
            display: [],
        };
    },

    /** Towns: the capital is large, anything printed "(L)" is large, the rest small. */
    towns(realm) {
        const s = realm.setup || {};
        const list = (s.provinces || []).map((p, i) => ({
            name: p.name,
            size: p.large ? 'large' : 'small',
            capital: i === 0,
            unrest: false,
        }));
        return list;
    },

    /** Vassals as separate mats tokens. */
    vassals(realm) {
        return ((realm.setup || {}).vassals || []).map(v => ({ name: v.name }));
    },

    /**
     * Starting units, parsed from the printed "Military" line.
     * The card writes them as "AREA (Army 1: 2 Infantry, 1 Cavalry)" and
     * "SEA (L. Ship, Fleet: 3 Galleys)"; a unit without a number is one unit.
     */
    units(realm) {
        const out = [];
        for (const entry of (realm.setup || {}).military || []) {
            const where = entry.where;
            for (const item of String(entry.what || '').split(/[,;]/)) {
                const text = item.trim();
                if (!text) continue;
                const m = /^(?:Army \d+:\s*|Fleet:\s*)?(?:(\d+)\s+)?(.*)$/.exec(text);
                if (!m) continue;
                const count = m[1] ? Number(m[1]) : 1;
                const type = this.unitType(m[2]);
                if (!type) continue;
                out.push({ type, count, where, mercenary: false });
            }
        }
        return out;
    },

    /** Printed unit name -> the id used by EURulesData.UNITS. */
    unitType(name) {
        const text = String(name).toLowerCase();
        if (/infantry/.test(text)) return 'infantry';
        if (/cavalry/.test(text)) return 'cavalry';
        if (/artillery/.test(text)) return 'artillery';
        if (/heavy/.test(text)) return 'heavyShip';
        if (/galley/.test(text)) return 'galley';
        if (/l\.\s*ship|light\s*ship|ship/.test(text)) return 'lightShip';
        return null;
    },

    /**
     * One Action Card as its owner sees it: the printed face, the price of
     * playing it, and — when this copy belongs to a Realm — its instance id.
     * The card text stays verbatim: the game resolves rules, not prose.
     * @param {string} cardId printed id, e.g. "ADM-01-1"
     * @param {string} [instance] the copy in a hand, e.g. "ADM-01-1#2"
     */
    card(cardId, instance) {
        const found = (EU_DATA.cards && EU_DATA.cards.cards || []).find(c => c.id === cardId);
        if (!found) return null;
        return Object.assign({}, found, instance ? { instance } : {});
    },

    /** The Realm record of one playable Realm id. */
    realm(id) {
        return (EU_DATA.realms.realms || []).find(r => r.id === id) || null;
    },
};
