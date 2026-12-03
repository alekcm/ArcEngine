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
/** The words of an Area's printed name, lower case: "CROATIA & BOSNIA" -> croatia, bosnia. */
function wordsOf(name) {
    return String(name || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
}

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
        // The aid abbreviates freely — "Cro. & Bosn." is CROATIA & BOSNIA, "Maz. &
        // Malop." is MAZOVIA & MALOPOLSKA, "Lower Saxony" is LOWER SAXONY — so the
        // name is matched word by word: every word of the short form must begin a
        // word of the Area, and every word of the Area must be covered by one of
        // the short form's words (an abbreviation may stand for two: "Cro." =
        // CROATIA). One fit is the answer; two are a doubt, never a guess.
        const words = want.replace(/\./g, '').split(' ').filter(w => w && w !== 'AND' && w !== '&');
        const fits = book.filter(a => {
            const full = norm(a.name).replace(/[&]/g, ' ').replace(/\./g, '')
                .replace(/\s+/g, ' ').trim().split(' ').filter(w => w && w !== 'AND');
            const covered = full.map((_, i) => false);
            const used = full.map(() => false);
            const open = words.slice();
            // A word of the short form covers the longest run of Area words it is a
            // beginning of ("maz" -> "MAZOVIA", "malop" -> "MALOPOLSKA").
            for (const word of open) {
                const at = full.findIndex((f, i) => !used[i] && f.startsWith(word));
                if (at < 0) {
                    // "CROATIA" printed as "Cro.": the short word is a beginning of
                    // the Area's word, never the other way round — a long form that
                    // merely starts with the short one is the same Area under a
                    // fuller name ("Lombardy" for LOMBARDI).
                    const loose = full.findIndex((f, i) => !used[i] && word.startsWith(f));
                    if (loose < 0) return false;
                    used[loose] = true; covered[loose] = true;
                    continue;
                }
                used[at] = true; covered[at] = true;
            }
            return covered.every(Boolean);
        });
        return fits.length === 1 ? fits[0].name : null;
    },

    /** The Area a printed Province belongs to, or null. */
    areaName(province) {
        const table = this.areaOf();
        if (!province) return null;
        const key = Object.keys(table).find(k => String(k).toLowerCase() === String(province).toLowerCase());
        return key ? table[key] : null;
    },

    /**
     * The Realm the map's Area split gives a Province to, if any Realm prints its
     * Area. `null` when the Province's Area has nobody to split it among.
     * @param {string} province
     * @returns {string|null}
     */
    holderOf(province) {
        const area = this.areaName(province);
        if (!area) return null;
        const holders = this.areaHolders(area);
        const key = Object.keys(holders).find(k => String(k).toLowerCase() === String(province).toLowerCase());
        return key ? holders[key] : null;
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
    /**
     * The Provinces that are on somebody's setup card, by Realm id. A Province on
     * a card is that Realm's land and is drawn from the map: it is not the map's
     * to hand out. The Realm ASKED ABOUT is the one exception its caller makes —
     * a Realm's own card names its own Provinces.
     * @returns {Map<string, string>} Province (lower case) -> Realm id
     */
    claimedBy() {
        if (this._claimedBy) return this._claimedBy;
        const taken = new Map();
        for (const realm of this.realms()) {
            for (const p of (realm.setup && realm.setup.provinces) || []) {
                if (!p || !p.name) continue;
                const key = String(p.name).toLowerCase();
                // Two cards may list the same Town (Constantinople is on the cards
                // of both the Ottomans and Byzantium — the map prints both shields
                // there). The FIRST card that names it keeps it: a later write would
                // silently hand the Town, and every Province ranked behind it in a
                // shared Area, to whichever Realm the data file happens to list last.
                if (!taken.has(key)) taken.set(key, realm.id);
            }
        }
        this._claimedBy = taken;
        return taken;
    },

    claimedProvinces() {
        if (this._claimed) return this._claimed;
        this._claimed = new Set(this.claimedBy().keys());
        return this._claimed;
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
     * The printed Capital Area -> the Realms that print it as theirs. One Area may
     * be the Capital Area of several Realms ("Aragon" of both Aragon and Navarra;
     * "Moscow & R." of Muscovy, Tver, Ryazan and Odoyev).
     * @returns {Map<string, Array<any>>}
     */
    areaClaims() {
        if (this._claims) return this._claims;
        const out = new Map();
        for (const realm of this.realms()) {
            const capital = this.resolveArea(realm.capitalArea);
            if (!capital) continue;
            const key = String(capital).toUpperCase();
            if (!out.has(key)) out.set(key, []);
            out.get(key).push(realm);
        }
        this._claims = out;
        return out;
    },

    /**
     * The Realm an Area belongs to when 2+ Realms print the same Capital Area. The
     * map shows one flag per Province and the transcription records Areas, not
     * flags, so a Realm named in the Area's own name answers first ("Saxony" in
     * SAXONY, "Croatia" in CROATIA & BOSNIA): the Area is named after its host.
     * Otherwise the largest printed Base Tax answers. A Realm printed with no Tax
     * for 1444 (a 1618-only entry) owns none of it.
     * @returns {string|null} the Realm id, or null when the Area is unknown
     */
    areaOwner(name) {
        const want = String(name || '').toUpperCase();
        if (!want) return null;
        this._owner = this._owner || new Map();
        if (this._owner.has(want)) return this._owner.get(want);
        const mine = this.areaClaims().get(want) || [];
        if (!mine.length) return null;
        const tax = r => (r.tax1444 === null || r.tax1444 === undefined ? -1 : Number(r.tax1444));
        // The host the Area is named after, when the name prints one of them —
        // and only when that Realm is not a 1618-only entry.
        const words = want.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
        const named = mine.filter(r => tax(r) >= 0
            && (r.setup ? (r.setup.provinces || []).length : true)
            && words.includes(String(r.id).toLowerCase().split('-')[0]));
        const pool = named.length ? named : mine;
        const owner = pool.slice().sort((a, b) => (tax(b) - tax(a))
            || String(a.id).localeCompare(String(b.id)))[0].id;
        this._owner.set(want, owner);
        return owner;
    },

    /**
     * Who Owns each Province of an Area, one row per Province, when an Area is
     * shared: its Capital Area is printed by 2+ Realms.
     *
     * The printed facts are two and they disagree in size — an Area, a Base Tax
     * per Realm — so the reading is stated rather than guessed away:
     *  1. the Province the boards mark with a Realm's capital cartouche is that
     *     Realm's (`capitalProvince`);
     *  2. the rest of the Area goes to the Realm whose printed Base Tax is the
     *     largest, in the order `areaOwner` sorts them, until each Realm has as
     *     many Provinces as it has Tax Value to hold (its Tax Value counts the
     *     Towns of its setup card too, which are on their own mats).
     * A Province nobody can hold stays with the first in that order. Nothing is
     * invented: every Province lands on a Realm that prints this Area.
     * @returns {Map<string, string>} Province (as the map prints it) -> Realm id
     */
    areaHolders(name) {
        const want = String(name || '').toUpperCase();
        this._holders = this._holders || new Map();
        if (this._holders.has(want)) return this._holders.get(want);
        const out = new Map();
        const mine = this.areaClaims().get(want) || [];
        const entry = ((typeof EU_DATA !== 'undefined' && EU_DATA.areas && EU_DATA.areas.areas) || [])
            .find(a => String(a.name).toUpperCase() === want);
        if (!mine.length || !entry) {
            this._holders.set(want, out);
            return out;
        }
        const tax = r => (r.tax1444 === null || r.tax1444 === undefined ? -1 : Number(r.tax1444));
        // An Area whose printed name the map does not carry has no Province table,
        // so nothing can be shared: a Realm that prints "Naples" must not be given
        // land of an Area it does not print. (The vote of the name is read here too,
        // so a 1618-only entry never takes a 1444 Province.)
        const here = wordsOf(want);
        // A Realm with no Base Tax for 1444 is a 1618 entry: it prints this Area
        // and holds none of it. It must not stand in the order either — the Tax
        // is the only measure of "how much of the Area"; a null read as 0 would
        // put it behind every neighbour and a null read as -1 would hide it.
        const order = mine.filter(r => tax(r) >= 0).slice().sort((a, b) => {
            const host = x => here.includes(String(x.id).toLowerCase().split('-')[0]) ? 1 : 0;
            return (host(b) - host(a)) || (tax(b) - tax(a)) || String(a.id).localeCompare(String(b.id));
        });
        if (!order.length) {
            this._holders.set(want, out);
            return out;
        }
        // How many Provinces a Realm wants: its printed Tax Value, less the Towns
        // its setup card already puts on its own mat. This is the printed rule of
        // §13 — an NPR's Base Tax equals the total Tax Value of its Provinces.
        //
        // But a card only counts for a REALM WITHOUT a card of its own. A Realm the
        // table plays already holds the Towns its card lists — they are on its mat,
        // not on the map — so the map's Area is shared among the NPRs that print
        // it, and the Realm's own land lives on the card. Charging a card twice
        // (Towns on the mat AND Towns the map then refuses to hand out) is what
        // left Muscovy, Poland, the Ottomans, Byzantium, the Netherlands and
        // Portugal with no land at all on the map.
        // A card's Towns hold part of the Realm's Tax already — they sit on the
        // mat, not on the map — so they are subtracted. The exception is a Town the
        // Area ITSELF prints: that one is on the map and takes a Province here.
        const here_ = new Set((entry.provinces || []).map(p => String(p).toLowerCase()));
        // A card is a CARD, not a word: "Amsterdam and Zeeland, or Brugge and Gent"
        // is a printed choice, and counting its four Towns as four Provinces read a
        // whole Area as already on the mat.
        const real = name => !/\s|,|(^|\s)(and|or)($|\s)/i.test(String(name || ''));
        const offMap = r => ((r.setup && r.setup.provinces) || [])
            .filter(p => p && p.name && real(p.name) && !here_.has(String(p.name).toLowerCase())).length;
        const want_ = new Map(order.map(r => [r.id, Math.max(0, tax(r) - offMap(r))]));
        const got = new Map(order.map(r => [r.id, 0]));
        const free = [];
        for (const province of entry.provinces || []) {
            // A Town on somebody's setup card is off the map for everyone — except
            // for the Realm that card belongs to, and except for the map itself:
            // Moskva stands on Muscovy's card AND in MOSCOW & RYAZAN, and reading
            // the card as "not on the map" left the Area's host with no land while
            // its three one-Tax neighbours took every Province. `provinces()` drops
            // another Realm's card itself, and it also adds the Realm's own card,
            // so nothing is invented here.
            // The claim is read per Realm at the point of the split below, so a
            // Province on the host's own card is not skipped here.
            const on = this.claimedBy().get(String(province).toLowerCase());
            // A Town on somebody's setup card is that Realm's land and is drawn
            // from the map — but the card is ALSO the only record of it, so a card
            // naming a Realm that prints this Area stays on the map: `provinces()`
            // hands it back to that Realm. A card of a Realm that prints nothing
            // here takes the Town off the map.
            if (on) {
                const prints = (this.areaClaims().get(want) || []).some(r => r.id === on);
                if (!prints) continue;
            }
            // A Province the boards print in two Areas (Köln, Nürnberg, Bremen,
            // Rudohori) belongs to the one the map's own table gives it, so two
            // Areas never hand the same Province to two Realms.
            // A Province the boards print in two Areas (Köln, Nürnberg, Bremen,
            // Rudohori, Trier, Frankfurt) belongs to the one the map's own table
            // gives it. Two Areas must never hand the same Province to two Realms.
            const given = this.areaName(province);
            if (given && String(given).toUpperCase() !== want) continue;
            const key = String(province).toLowerCase();
            // Two printed facts name a Province's owner outright: the Realm whose
            // capital cartouche stands on it, and the Realm that carries its name
            // (the Province of Bitlis is the Realm of Bitlis).
            const byMark = order.find(r => String(this.capitalProvince(r.id) || '').toLowerCase() === key);
            const byName = byMark ? null : order.filter(r => String(r.id).toLowerCase() === key
                || String(r.name).toLowerCase() === key)[0];
            const fixed = byMark || byName;
            if (fixed) {
                out.set(province, fixed.id);
                got.set(fixed.id, got.get(fixed.id) + 1);
            } else {
                free.push(province);
            }
        }
        // A Province that names a Realm of this Area is that Realm's (the Province
        // of Sandomierz names no Realm, but the Province of Mazovia would), and
        // when every Province is claimed that way nobody is left a share.
        // The rest is shared in the proportion the aid prints: one Province at a
        // time to the Realm furthest from its printed Tax Value ("Aragon C 9",
        // "Navarra C 1"), so a shared Area is split, not handed over whole. A
        // Realm whose Tax Value never reaches the Provinces printed keeps what the
        // cartouche gave it (Navarra's capital Area, Aragon, prints no Navarrese
        // Province at all): the printed facts do not reach further than this, and
        // a Province invented for it would be worse than a small Realm.
        while (free.length) {
            // A Realm the aid prints with land but which the Area's split left
            // empty is not a reading of the printed tables: the aid's Tax Value
            // says it holds Provinces of this very Area (Mazovia, whose single
            // Province of Tax is in MAZOVIA & MALOPOLSKA). It answers first.
            const bare = order.filter(r => got.get(r.id) === 0
                && (want_.get(r.id) > 0 || (r.setup && r.setup.provinces && r.setup.provinces.length && tax(r) > 0)));
            if (bare.length) {
                const next = bare.sort((a, b) => (tax(b) - tax(a)) || String(a.id).localeCompare(String(b.id)))[0];
                out.set(free.splice(0, 1)[0], next.id);
                got.set(next.id, got.get(next.id) + 1);
                continue;
            }
            const next = order.slice().sort((a, b) => {
                const room = x => want_.get(x.id) - got.get(x.id);
                const host = x => here.includes(String(x.id).toLowerCase().split('-')[0]) ? 1 : 0;
                // A Realm with no Province at all answers before any arithmetic:
                // the aid prints its Tax Value, so it holds land.
                const bare = x => (got.get(x.id) === 0
                    && (want_.get(x.id) > 0 || (x.setup && x.setup.provinces && x.setup.provinces.length && tax(x) > 0))) ? 1 : 0;
                return (bare(b) - bare(a)) || (room(b) - room(a)) || (host(b) - host(a))
                    || (tax(b) - tax(a)) || String(a.id).localeCompare(String(b.id));
            })[0];
            const province = free.splice(0, 1)[0];
            out.set(province, next.id);
            got.set(next.id, got.get(next.id) + 1);
        }
        this._holders.set(want, out);
        return out;
    },

    /**
     * The Provinces a Realm Owns on the map: its capital Area — shared by a
     * distribution of Provinces (`areaHolders`) when 2+ Realms print it — minus
     * what a setup card claims, plus the Provinces of its Vassals' Areas (§13
     * "Each NPR ... Owns all Provinces bearing its flag"). `said` on the screen
     * carries that sentence to the player.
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
        // A Province on the setup card of the Realm being asked about is that
        // Realm's land, not a rival's claim: subtracting it emptied every Realm
        // whose Provinces are all on its own card (England, France, Castile …).
        const by = this.claimedBy();
        const claimed = new Set([...by].filter(([, who]) => who !== id).map(([name]) => name));
        const sizes = this.sizes();
        const out = [];
        const areas = new Set();
        const capital = this.resolveArea(realm.capitalArea);
        if (capital) areas.add(capital);
        // §13.2: the Provinces of an NPR's Vassals count as its own, and a Vassal
        // keeps its own land too — the Areas of both sides are read, so an Overlord
        // does not take the single Province of its Vassal (Novgorod and Pskov).
        for (const realm2 of this.realms()) {
            if (!realm2.overlordId1444 || realm2.overlordId1444 !== id) continue;
            const over = this.resolveArea(realm && realm.capitalArea);
            const vassalArea = this.resolveArea(realm2.capitalArea);
            if (vassalArea) areas.add(vassalArea);
            if (over) areas.add(over);
        }
        // The Province a Realm's capital cartouche stands on is its own, whatever
        // the boards' Area tables say about the Area around it (the cartouche on
        // Bremen's Town is Bremen's Realm, even where two boards disagree about
        // whether that Town sits in WESTPHALIA or in LOWER SAXONY).
        const own = this.capitalProvince(id);
        const seenOwn = new Set();
        if (own) {
            const area = this.areaName(own) || this.resolveArea(realm.capitalArea);
            if (area) {
                out.push({ name: own, area, size: sizes[String(own).toLowerCase()] || 'small',
                    tax: sizes[String(own).toLowerCase()] === 'large' ? 2 : 1 });
                seenOwn.add(String(own).toLowerCase());
            }
        }
        // The Realm's own setup card. A card lists the Towns that stand on the
        // Realm's mat: they are its land, and the map prints them under its shield
        // (Edirne, Ankara and Amasya are Ottoman Towns on the Ottoman card and in
        // the printed Area). `provinces()` never used the card at all, so a Realm
        // whose Towns lie in an Area the boards give no name — or in an Area that
        // also prints three one-Tax neighbours — came out with less than it holds.
        // A Town another Realm's card ALSO names (`claimedBy` keeps the first card)
        // is not added here: one Town belongs to one Realm.
        const mineCards = this.claimedBy();
        for (const p of (realm.setup && realm.setup.provinces) || []) {
            if (!p || !p.name) continue;
            const key = String(p.name).toLowerCase();
            // A printed choice ("Amsterdam and Zeeland, or Brugge and Gent") is not
            // a Town list: none of its words is a Province the map prints.
            const row = this.areaName(p.name);
            if (!row) continue;
            if (mineCards.get(key) !== id) continue;
            if (seenOwn.has(key)) continue;
            // A Town the Area's split already handed to another Realm stays there:
            // the split is the map's reading, the card is the mat's, and a Town on
            // both is the map's (Selanik is a Town of the Ottoman card AND the one
            // Province of MACEDONIA & THRACE that Byzantium also prints).
            const holder = this.holderOf(p.name);
            if (holder && holder !== id) continue;
            out.push({ name: p.name, area: row, size: p.large ? 'large' : 'small',
                tax: p.large ? 2 : 1 });
            seenOwn.add(key);
        }
        // The Realm's own land. A Vassal's Provinces are read in `allProvinces`
        // instead: they count for War and Peace (§13.2) but the map prints them
        // under the Vassal's flag, and one Province belongs to one Realm.
        const share = new Map();
        for (const area of areas) {
            for (const [name, owner] of this.areaHolders(area)) {
                if (!share.has(name)) share.set(name, { area, owner });
            }
        }
        // A Province the boards mark with another Realm's capital cartouche is
        // that Realm's, whatever the Area's split says (Frankfurt's cartouche is
        // Frankfurt's Realm, not the neighbour the split happened to reach).
        const capitals = this.capitals().byRealm;
        const marked = new Map([...capitals].map(([who, province]) => [String(province).toLowerCase(), who]));
        for (const [name, own] of share) {
            if (own.owner !== id) continue;
            if (claimed.has(String(name).toLowerCase())) continue;
            if (seenOwn.has(String(name).toLowerCase())) continue;
            const mark = marked.get(String(name).toLowerCase());
            if (mark && mark !== id) continue;
            out.push({ name, area: own.area, size: sizes[String(name).toLowerCase()] || 'small',
                tax: sizes[String(name).toLowerCase()] === 'large' ? 2 : 1 });
        }
        this._prov.set(id, out);
        return out.slice();
    },

    /**
     * The Province that carries a Realm's capital marker. The boards print the
     * marker on ONE Province (London for England, Paris for France), and a setup
     * card lists its Provinces alphabetically, so "the first Town is the capital"
     * was a guess that named Bourges and Badajoz. The markers are read from the
     * boards by the extractor (`areas.json`): the board names the Realm when it
     * prints that ("Dresden … столица ›Saxony"), and when it does not ("London —
     * столица") the marker belongs to the Realm whose Capital Area prints it and
     * that holds the Province. No marker promises nothing: a Realm without one has
     * no Capital here, and a Peace term that must Occupy a Capital says so instead
     * of naming a wrong Town.
     * @param {string} id Realm id
     * @returns {string|null}
     */
    capitalProvince(id) {
        if (!this._capById) this.capitals();
        return this._capById.get(String(id || '')) || null;
    },

    /**
     * Every Capital marker the boards print, read once: `{ realm, province }` per
     * Realm, and the Provinces whose marker names no Realm.
     * @returns {{ byRealm: Map<string,string>, unnamed: Array<{province:string, area:string|null}> }}
     */
    capitals() {
        if (this._capById) return { byRealm: this._capById, unnamed: this._capOrphans };
        /** @type {Map<string,string>} */
        const byRealm = new Map();
        const pool = [];                    // markers that name no Realm
        for (const mark of (EU_DATA.areas && EU_DATA.areas.capitals) || []) {
            const province = mark && mark.province;
            if (!province) continue;
            if (mark.realm) {
                if (!byRealm.has(mark.realm)) byRealm.set(mark.realm, province);
            } else {
                pool.push(province);
            }
        }
        const orphans = [];
        for (const province of pool) {
            const area = this.areaName(province);
            // A marker the board did not name goes to the Realm whose Capital Area
            // prints it and that holds the Province ("London" -> England).
            const here = this.realms().filter(r => r.setup
                && (r.setup.provinces || []).some(p => p && String(p.name).toLowerCase() === province.toLowerCase())
                && this.resolveArea(r.capitalArea) === area);
            // 2+ claimants of one Province is a doubt, not a fact: the marker is
            // left unread rather than handed to the louder Realm, and the screen
            // says which Provinces the boards mark without naming a Realm.
            if (here.length !== 1 || byRealm.has(here[0].id)) orphans.push({ province, area });
            else byRealm.set(here[0].id, province);
        }
        this._capById = byRealm;
        this._capOrphans = orphans;
        return { byRealm, unnamed: orphans };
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
        return this.allProvinces(state, id)
            .filter(p => near.has(String(p.area).toUpperCase()))
            .filter(p => !(occupied && occupied(p.name)))
            .reduce((n, p) => n + p.tax, 0);
    },

    /**
     * "Ignore all Distant NPRs" (solo p. 11): a Realm whose home is a Distant
     * Continent. A European Realm with colonial holdings is not distant — its
     * setup card is printed on its home board, and Portugal (WE, with Distant
     * Provinces) is a Western Europe Realm by that rule.
     * @returns {boolean}
     */
    isDistant(state, id) {
        const realm = this.realmById(id);
        if (!realm) return false;
        const boards = (realm.boards || []).map(b => String(b).toUpperCase());
        if (!boards.length) return false;
        return boards[0] !== 'WE' && boards.every(b => b === 'DC' || b === 'DISTANT');
    },

    /**
     * The Provinces that count for an NPR in War and Peace: its own and its
     * Vassals' (§13.2 "An NPR's Vassal Provinces count as part of their Overlord's
     * Realm for all purposes during War and Peace Resolution").
     * @returns {Array<{name:string, area:string, size:string, tax:number}>}
     */
    allProvinces(state, id) {
        this._all = this._all || new Map();
        if (this._all.has(id)) return this._all.get(id).slice();
        const out = this.provinces(state, id).slice();
        const seen = new Set(out.map(p => String(p.name).toLowerCase()));
        for (const realm of this.realms()) {
            if (realm.overlordId1444 !== id) continue;
            for (const province of this.provinces(state, realm.id)) {
                if (seen.has(String(province.name).toLowerCase())) continue;
                seen.add(String(province.name).toLowerCase());
                out.push(province);
            }
        }
        this._all.set(id, out);
        return out.slice();
    },

    /**
     * §§13.4, 13 "NPR Strength": the Tax Value of all its Provinces and Vassals'.
     * The aid prints the Realm's 1444 Base Tax, and §13 makes that the total of
     * its Provinces, so the printed number answers whenever the boards' tables
     * give fewer Provinces than it ("Novgorod C 7" over one printed Province):
     * the tables are incomplete, the aid is not. A Realm with no printed Tax for
     * this year is read from its Provinces alone.
     * @returns {number}
     */
    strength(state, id) {
        const realm = this.realmById(id);
        const printed = realm && realm.tax1444 !== null && realm.tax1444 !== undefined
            ? Number(realm.tax1444) : null;
        const held = this.allProvinces(state, id).reduce((n, p) => n + p.tax, 0);
        return printed === null ? held : Math.max(printed, held);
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
