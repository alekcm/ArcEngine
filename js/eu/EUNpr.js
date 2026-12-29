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
// The approved geography supplies Areas, sizes and capital markers, not owners.
// Owners come from the printed 1444 holdings (review/holdings-1444.txt ->
// data/holdings1444.json): `areaHolders` asks the exact census first and only a
// Province the census does not name falls back to the capital-Area share, so that
// heuristic is never confused with an imported shield census. Never use its
// output as a source for geography or invent capital markers to make every Realm
// own a Province. The state selects the approved 1444 or 1618 census.
//
// Pure: nothing is written here.
/** The words of an Area's printed name, lower case: "CROATIA & BOSNIA" -> croatia, bosnia. */
function wordsOf(name) {
    return String(name || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
}

/** @satisfies {Record<string, any>} */
const EUNpr = {
    /** The approved Province -> Area table, selected by board year. */
    areaOf(stateOrYear) {
        return EUGeography.snapshot(stateOrYear).province;
    },

    resolveArea(name, stateOrYear) {
        return EUGeography.areaName(name, stateOrYear);
    },

    /** Exact spelling/explicit alias only: an absent Province stays absent. */
    areaName(province, stateOrYear) {
        const row = EUGeography.province(province, stateOrYear);
        return row ? row.area : null;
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
        const key = EUGeography.provinceName(province);
        return key ? holders.get(key) || null : null;
    },

    /** Every Realm record of the transcription: playable (a setup card) or NPR. */
    /** @returns {Array<any>} */
    // Named minor realms printed only on scenario pages, not in the general Realm aid.
    scenarioRealms: {
        quillacos: 'Quillacos', charcas: 'Charcas', mapuche: 'Mapuche',
        'dnpr-peru': 'Viceroyalty of Peru', 'dnpr-new-spain': 'Viceroyalty of New Spain',
        'dnpr-united-states': 'United States of America', 'dnpr-two-sicilies': 'Two Sicilies',
    },
    realms(state) {
        const printed = (typeof EU_DATA !== 'undefined' && EU_DATA.realms ? EU_DATA.realms.realms : []) || [];
        const added = this._scenario(state)?.rules?.asianBoardExtra?.realms || [];
        return [...printed, ...added.filter(r => !printed.some(p => p.id === r.id)),
            ...[...new Set([...Object.values(state?.dnpr || {}), ...Object.values(state?.dnprLand || {})])].filter(id => String(id).startsWith('dnpr-') || Object.hasOwn(this.scenarioRealms, id)).map(id => ({ ...this.realmById(id), capitalArea: state?.dnprCapital?.[id] || null }))];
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
    claimedBy(stateOrScenario) {
        // The cards of THIS TABLE, not every card the book prints: two Scenarios
        // may give one Province to different Realms (S3-07 seats Aragon with
        // Palermo, S3-02 seats the SpainBot with it) and neither is a conflict.
        // The book's own card stays the fallback, so a table without a row still
        // reads what its Realm prints.
        const sc = this._scenario(stateOrScenario);
        // One table read at a time: the cache is keyed by that table's id, so a
        // second Scenario (or a state with no Scenario at all) re-reads its cards.
        const year = EUGeography.year(stateOrScenario);
        const key = (sc ? sc.id : '') + ':' + year;
        if (this._claimedBy && this._claimedFor === key) return this._claimedBy;
        // The other caches are read off this map (owners, Provinces, Strength), so
        // a new table invalidates them together: a stale Palermo owner would make
        // a Siege read a defender who is not on this board.
        const taken = new Map();
        // At a NAMED table only the Realms that table seats are read, and only
        // from that table's own cards: a Scenario must not inherit the card a
        // different book printed (S2-01 is six seats, and Aragon's S3-07 card is
        // no part of it).
        const seated = sc && Array.isArray(sc.realms) ? new Set(sc.realms) : null;
        // S1-05 separates the two Spanish flags. The red-bordered NPR is
        // Spain II even without a player mat; its provinces are on card 018-2.
        if (sc?.id === 'S1-05') seated?.add('aragon');
        for (const realm of this.realms()) {
            if (seated && !seated.has(realm.id)) continue;
            const card = (sc && sc.setups && sc.setups[realm.id]) || (year === 1618 ? realm.setup1618 : realm.setup) || null;
            for (const p of ((card && card.provinces) || []).concat((card && card.distantProvinces) || [],
                (card?.areas || []).flatMap(a => (EUGeography.area(a, year)?.provinces || []).map(name => ({ name }))))) {
                if (!p || !p.name) continue;
                const name = EUGeography.provinceName(p.name, year);
                if (!name) continue;
                const provinceKey = name.toLowerCase();
                if (taken.has(provinceKey) && taken.get(provinceKey) !== realm.id) {
                    // Inside ONE table a Province has one owner: that is the rule
                    // the error states. With no Scenario in play the two cards
                    // being read belong to different Scenario books (Aragon's
                    // 1444 card and the 1618 "Spain" card both print Palermo),
                    // and the first card read keeps the Province.
                    if (sc) throw new Error(name + ': две стартовые карты задают разных владельцев');
                    continue;
                }
                taken.set(provinceKey, realm.id);
            }
        }
        this._claimedBy = taken;
        this._claimedFor = key;
        // The caches read off this map are dropped AFTER the new map exists, so a
        // reader that comes in later rebuilds them from the new table.
        this._claimed = null;
        if (this._provFor !== key) { this._prov = null; this._all = null; }
        this._provFor = key;
        return taken;
    },

    /** A Scenario record from a state, an id, or nothing: the table's own cards. */
    _scenario(stateOrScenario) {
        if (!stateOrScenario) return null;
        if (typeof stateOrScenario === 'object' && stateOrScenario.setups !== undefined) return stateOrScenario;
        const id = typeof stateOrScenario === 'string' ? stateOrScenario
            : (stateOrScenario.opts && stateOrScenario.opts.scenario);
        if (!id || typeof EU_DATA === 'undefined' || !EU_DATA.scenarios) return null;
        // The scenario record is data-pure over its id: resolved once, dropped
        // when EU_DATA itself is replaced (a fresh page loads fresh data).
        if (this._scnData !== EU_DATA.scenarios) {
            this._scnData = EU_DATA.scenarios;
            this._scnCache = new Map();
        }
        if (!this._scnCache.has(id)) this._scnCache.set(id, (EU_DATA.scenarios.scenarios || []).find(x => x.id === id) || null);
        return this._scnCache.get(id);
    },

    claimedProvinces(state) {
        if (this._claimed) return this._claimed;
        this._claimed = new Set(this.claimedBy(state).keys());
        return this._claimed;
    },

    /** Is this Realm an NPR — a Realm with no setup card at the table? */
    isNpr(state, id) {
        if (Object.values(state.mats || {}).some(m => m && m.id === id)) return false;
        if (id === 'tsang' && !this._scenario(state)?.rules?.asianBoardExtra?.realms?.some(r => r.id === id)) return false;
        return !!this.realmById(id);
    },

    /** The Realm record of an NPR, or null. */
    /** @returns {any} */
    realmById(id) {
        if (Object.hasOwn(this.scenarioRealms, id)) return { id, name: this.scenarioRealms[id], capitalArea: null };
        if (String(id).startsWith('dnpr-')) return { id, name: 'Independent DNPR · ' + id.slice(5), capitalArea: null, tax1444: null, tax1618: null };
        // The printed record never depends on the live State — only on the
        // imported data — so it is resolved once per id. The entry is dropped
        // whenever EU_DATA itself is replaced (a fresh page loads fresh data).
        if (this._rbData !== (typeof EU_DATA !== 'undefined' ? EU_DATA.realms : undefined)
            || this._rbScnData !== (typeof EU_DATA !== 'undefined' ? EU_DATA.scenarios : undefined)) {
            this._rbData = typeof EU_DATA !== 'undefined' ? EU_DATA.realms : undefined;
            this._rbScnData = typeof EU_DATA !== 'undefined' ? EU_DATA.scenarios : undefined;
            this._rbCache = new Map();
        }
        const key = String(id);
        if (this._rbCache.has(key)) return this._rbCache.get(key);
        const found = this.realms().find(r => r.id === id)
            || (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios?.scenarios || [])
                .flatMap(s => s.rules?.asianBoardExtra?.realms || []).find(r => r.id === id) || null;
        this._rbCache.set(key, found);
        return found;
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
            const capital = EUGeography.capitalArea(realm);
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
     * A Province nobody can hold stays with the first in that order. No owner is
     * imported here: this is a fallback allocation, not a printed ownership fact.
     * @returns {Map<string, string>} Province (as the map prints it) -> Realm id
     */
    /** The printed 1444 holdings, Province (map name) -> Realm id; null if absent. */
    exactHoldings() {
        if (this._exact !== undefined) return this._exact;
        const h = (typeof EU_DATA !== 'undefined' && EU_DATA.holdings1444) || null;
        this._exact = h && h.provinces ? h.provinces : null;
        return this._exact;
    },

    areaHolders(name, state) {
        const want = String(name || '').toUpperCase();
        this._holders = this._holders || new Map();
        if (this._holders.has(want)) return this._holders.get(want);
        const out = new Map();
        const mine = this.areaClaims().get(want) || [];
        const entry = EUGeography.area(want);
        // The printed 1444 holdings (EU4/review/holdings-1444.txt ->
        // data/holdings1444.json) are the owners of record; the allocation below is
        // the fallback for a Province the census does not name.
        const exact = this.exactHoldings();
        if (exact && entry) {
            for (const province of entry.provinces || []) {
                const key = EUGeography.provinceName(province) || province;
                if (exact[key]) out.set(key, exact[key]);
            }
            this._holders.set(want, out);
            return out;
        }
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
        const real = name => !!EUGeography.province(name);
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
            const on = this.claimedBy(state).get(String(province).toLowerCase());
            // A Town on somebody's setup card is that Realm's land and is drawn
            // from the map — but the card is ALSO the only record of it, so a card
            // naming a Realm that prints this Area stays on the map: `provinces()`
            // hands it back to that Realm. A card of a Realm that prints nothing
            // here takes the Town off the map.
            if (on) {
                const prints = (this.areaClaims().get(want) || []).some(r => r.id === on);
                if (!prints) continue;
                // Explicit setup holdings outrank the fallback split. In a shared
                // Area Selanik must not leave the Ottoman setup for Byzantium.
                out.set(province, on);
                got.set(on, (got.get(on) || 0) + 1);
                continue;
            }
            // Only the approved Province -> Area mapping is used here.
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

    liveContext(state) {
        const mats = Object.values(state.mats || {}).filter(Boolean);
        // Live boundaries follow the chosen variant, not just the base scenario ID.
        const sc = (typeof EURules !== 'undefined' && EURules.scenarioOf?.(state)) || this._scenario(state);
        return { players: new Map(mats.map(m => [m.id, m])),
            closed: new Set(sc?.offLimitsAreas || []), excluded: sc?.rules?.closedProvinces || [],
            held: new Set(mats.flatMap(m => (m.towns || []).concat(m.vassals || []).map(t => t.name).concat((m.colonies || []).map(c => c.area)))),
            dynamic: state.dnprLand || {} };
    },

    // A bulk map read passes a short-lived context: never retained across a
    // command, so ownership, DNPR expansion and board changes cannot go stale.
    /**
     * The Provinces a Realm Owns on the map: its capital Area — shared by a
     * distribution of Provinces (`areaHolders`) when 2+ Realms print it — minus
     * what a setup card claims, plus the Provinces of its Vassals' Areas (§13
     * "Each NPR ... Owns all Provinces bearing its flag"). `said` on the screen
     * carries that sentence to the player.
     * @returns {Array<{name:string, area:string, size:string, tax:number}>}
     */
    provinces(state, id, context = null) {
        const read = context || this.liveContext(state), mat = read.players.get(id);
        if (mat) return [...(mat.towns || []), ...(mat.colonies || []).map(c => ({ ...c, name: c.area, size: c.type }))]
            .map(t => ({ name: t.name, area: t.area, size: t.size, tax: t.size === 'large' ? 2 : 1, capital: !!t.capital }));
        const { closed, held, dynamic, excluded } = read;
        const extra = this._scenario(state)?.rules?.asianBoardExtra;
        const explicit = (extra?.provinces || []).filter(p => extra.owners?.[p.name.toLowerCase()] === id);
        const original = state.nprHoldings?.[id] || (explicit.length ? explicit : this.printedProvinces(state, id));
        const rows = original.filter(p => !held.has(p.name) && (!dynamic[p.name] || dynamic[p.name] === id));
        for (const [name, owner] of Object.entries(dynamic)) if (owner === id && !held.has(name) && !rows.some(p => p.name === name)) {
            const province = EUGeography.province(name, state), area = province?.area || EUGeography.areaName(name, state);
            if (area) rows.push({ name, area, size: province?.size || 'small', tax: province?.size === 'large' ? 2 : 1 });
        }
        return rows.filter(p => !closed.has(p.area) && !excluded.includes(p.name));
    },

    printedProvinces(state, id) {
        // Select the table BEFORE looking in the cache; two rooms can use this
        // module consecutively and may not borrow one another's setup owners.
        this.claimedBy(state);
        if (EUGeography.year(state) !== EUGeography.book().defaultYear) return this.yearlyProvinces(state, id);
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
        const by = this.claimedBy(state);
        const claimed = new Set([...by].filter(([, who]) => who !== id).map(([name]) => name));
        const sizes = this.sizes();
        const out = [];
        const areas = new Set();
        const capital = EUGeography.capitalArea(realm);
        if (capital) areas.add(capital);
        // §13.2: the Provinces of an NPR's Vassals count as its own, and a Vassal
        // keeps its own land too — the Areas of both sides are read, so an Overlord
        // does not take the single Province of its Vassal (Novgorod and Pskov).
        for (const realm2 of this.realms()) {
            if (!realm2.overlordId1444 || realm2.overlordId1444 !== id) continue;
            const over = EUGeography.capitalArea(realm);
            const vassalArea = EUGeography.capitalArea(realm2);
            if (vassalArea) areas.add(vassalArea);
            if (over) areas.add(over);
        }
        // Only a retained capital marker, linked to an explicit setup holder,
        // can identify a capital Province; the fallback split cannot create one.
        const own = this.capitalProvince(id);
        const seenOwn = new Set();
        if (own) {
            const area = this.areaName(own) || EUGeography.capitalArea(realm);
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
        const mineCards = this.claimedBy(state);
        // The card of THIS table (a Scenario's own row when it prints one), read
        // exactly as `claimedBy` read it, so owner and land never disagree.
        const tableCard = this._scenario(state)?.setups?.[realm.id] || realm.setup;
        for (const p of ((tableCard && tableCard.provinces) || []).concat((tableCard && tableCard.distantProvinces) || [])) {
            if (!p || !p.name) continue;
            const canonical = EUGeography.provinceName(p.name);
            if (!canonical) continue;
            const key = canonical.toLowerCase();
            // A printed choice ("Amsterdam and Zeeland, or Brugge and Gent") is not
            // a Town list: none of its words is a Province the map prints.
            const row = this.areaName(p.name);
            if (!row) continue;
            if (mineCards.get(key) !== id) continue;
            if (seenOwn.has(key)) continue;
            // The shared-Area reader respects explicit setup holdings before
            // distributing any remaining, unidentified NPR holdings.
            const holder = this.holderOf(p.name);
            if (holder && holder !== id) continue;
            const province = EUGeography.province(canonical);
            out.push({ name: canonical, area: row, size: province.size, tax: province.tax });
            seenOwn.add(key);
        }
        // The printed 1444 holdings are the owners of record (EU4/review/
        // holdings-1444.txt -> holdings1444.json): every Province a Realm holds is
        // its land, in whatever Area it lies, not only in its Capital Area. A
        // Realm that prints Provinces of four Areas (Hungary: Royal Hungary,
        // Hungarian Plain, Transylvania, Serbia & Albania) holds all of them —
        // reading one Area lost three quarters of its land.
        const exactMap = this.exactHoldings();
        if (exactMap) {
            for (const [name, who] of Object.entries(exactMap)) {
                if (who !== id) continue;
                const canonical = EUGeography.provinceName(name);
                if (!canonical || seenOwn.has(canonical.toLowerCase())) continue;
                // A Town another Realm's setup card names is that Realm's land
                // (one Town, one Realm), exactly as the card loop above reads it.
                if (claimed.has(canonical.toLowerCase())) continue;
                const row = EUGeography.province(canonical);
                if (!row) continue;
                out.push({ name: canonical, area: row.area, size: row.size, tax: row.tax || (row.size === 'large' ? 2 : 1) });
                seenOwn.add(canonical.toLowerCase());
            }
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
        // Retained capital markers outrank the fallback allocation.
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

    yearlyProvinces(state, id) {
        const year = EUGeography.year(state), snap = EUGeography.snapshot(year);
        const holdings = (EU_DATA['holdings' + year] || {}).provinces || {};
        const claims = this.claimedBy(state), out = new Map();
        for (const [raw, realm] of Object.entries(holdings)) {
            if (realm !== id) continue;
            const name = EUGeography.provinceName(raw, state), p = snap.provinces[name];
            if (!p || claims.has(name.toLowerCase()) && claims.get(name.toLowerCase()) !== id) continue;
            out.set(name, { name, area: p.area, size: p.size, tax: p.tax });
        }
        // A PR setup card from a different table cannot overwrite the printed 1618 flags.
        const sc = this._scenario(state);
        const card = sc?.setups?.[id] || (sc?.id === 'S1-05' && id === 'aragon' ? this.realmById(id)?.setup1618 : null);
        for (const raw of [...(card?.provinces || []), ...(card?.distantProvinces || []),
            ...(card?.areas || []).flatMap(a => (EUGeography.area(a, state)?.provinces || []).map(name => ({ name })))]) {
            const p = EUGeography.province(raw.name, state);
            if (!p) continue;
            const size = raw.large ? 'large' : p.size;
            out.set(p.name, { name: p.name, area: p.area, size, tax: size === 'large' ? 2 : 1 });
        }
        return [...out.values()];
    },

    /**
     * The Province that carries a Realm's capital marker. The boards print the
     * marker on ONE Province (London for England, Paris for France), and a setup
     * card lists its Provinces alphabetically, so "the first Town is the capital"
     * was a guess that named Bourges and Badajoz. The markers are read from the
     * approved review by the extractor (`geography.json`): the source names the
     * Realm only when printed (Roma / Papal St.); otherwise ("London —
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
        for (const mark of EUGeography.snapshot().capitals) {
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
                && (r.setup.provinces || []).some(p => p && EUGeography.provinceName(p.name) === province)
                && EUGeography.capitalArea(r) === area);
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

    /** Every Province's approved size, not just the playable setup cards. */
    sizes(stateOrYear) {
        return Object.fromEntries(Object.values(EUGeography.snapshot(stateOrYear).provinces)
            .map(p => [p.name.toLowerCase(), p.size]));
    },

    /** The Areas an NPR Owns Provinces in. */
    areaNames(state, id, context = null) {
        return [...new Set(this.provinces(state, id, context).map(p => p.area))];
    },

    /**
     * §§13.4, 09a: Military Capacity — the combined Tax Value of the Provinces an
     * NPR Owns in and adjacent to an Area. An Occupied Province never counts, and
     * a +1 Manpower token adds one MC. Distant NPR defense doubles Province Tax,
     * except where Ill Health removes that doubling (§13.4).
     * @param {any} state
     * @param {string} id the NPR
     * @param {string} area the Area under attack
     * @param {Function} [occupied] (provinceName) => is it Occupied by someone
     * @returns {number}
     */
    mc(state, id, area, occupied) {
        const defending = this.isNpr(state, id);
        return Math.floor(this.mcSources(state, id, area, occupied, { offMapBattle: defending })
            .reduce((n, p) => n + p.capacity + (defending ? this.defenseTax(state, p) - p.tax : 0), 0));
    },

    /** The physical Provinces contributing MC (§9.2). A Province is indivisible
     * between destinations: the recruitment allocator consumes these records,
     * not independent per-Area totals. Hostile troops block outward support;
     * sea-only neighbours need a non-Hostile common Sea Zone. */
    mcSources(state, id, area, occupied, options = {}) {
        const key = String(area).toUpperCase(), upper = v => String(v || '').toUpperCase();
        const adjacent = new Set((state.adjacency?.[Object.keys(state.adjacency || {}).find(a => upper(a) === key)] || []).map(upper));
        const atWar = other => (state.wars || []).some(w => !w.ended && (w.attacker === id && w.defender === other || w.defender === id && w.attacker === other));
        const blockedAreas = new Set(), blockedSeas = new Set();
        const occupiedNames = new Set();
        for (const m of Object.values(state.mats || {})) {
            for (const t of [...(m.towns || []), ...(m.vassals || [])]) if (t.occupiedBy || t.rebel || (m.rebelTowns || []).some(r => (r.name || r) === t.name)) occupiedNames.add(upper(t.name));
            for (const o of m.occupied || []) occupiedNames.add(upper(o.name));
            for (const r of m.rebelUnits || []) if (r.count > 0) blockedAreas.add(upper(r.where));
            if (!atWar(m.id)) continue;
            for (const a of m.armies || []) {
                if (a.onMap === false) continue;
                if ((a.units || []).some(u => u.count > 0 && EURulesData.ARMY.LAND.includes(u.type))) blockedAreas.add(upper(a.where));
                if ((a.units || []).some(u => u.count > 0 && EURulesData.ARMY.SEA.includes(u.type))) blockedSeas.add(upper(a.where));
            }
        }
        for (const r of this.realms(state)) if (atWar(r.id) && this.isNpr(state, r.id)) {
            for (const p of this.allProvinces(state, r.id)) if (!occupiedNames.has(upper(p.name))) {
                if(this.portActive(state,p.name))for (const z of EUGeography.port(p.name, state)?.seas || []) blockedSeas.add(upper(z));
            }
        }
        const targetSeas = new Set(Object.values(EUGeography.snapshot(state).ports).filter(p => upper(p.area) === key).flatMap(p => p.seas).map(upper));
        const sources = (options.provinces || this.allProvinces(state, id)).filter(p => !occupiedNames.has(upper(p.name)) && !(occupied && occupied(p.name)))
            .filter(p => {
                if (upper(p.area) === key) return true;
                if (blockedAreas.has(upper(p.area))) return false;
                if (adjacent.has(upper(p.area))) return true;
                return (EUGeography.port(p.name, state)?.seas || []).some(z => targetSeas.has(upper(z)) && !blockedSeas.has(upper(z)));
            }).map(p => ({ ...p, capacity: p.tax + this.extraManpower(state, p.name) }));
        // The fleet icons count as Ports facing their printed Sea Zones. Where a
        // playable Area faces the same non-Hostile Zone, its land Battle is
        // adjacent by Sea to this off-map Realm. Land-only flag boundaries still
        // require a replacement-board graph and are deliberately not guessed.
        const offMap = options.offMapBattle && this.isNpr(state, id) && this._scenario(state)?.rules?.hreItalyOffMap?.[id];
        if (offMap && !EURules.isOffLimits(state, key) && Object.keys(offMap.fleets || {}).some(zone =>
            targetSeas.has(upper(zone)) && !blockedSeas.has(upper(zone)) && !EURules.isOffLimits(state, zone))) {
            sources.push({ name: 'off-map:manpower:' + id, area: key, size: 'small', tax: 0, capacity: offMap.manpower });
        }
        return sources;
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

    /** Current Overlord id, including explicit release of a printed Vassal.
     * @returns {string|null} */
    overlord(state, id) {
        if (Object.hasOwn(state.nprOverlords || {}, id)) return state.nprOverlords[id];
        return this._scenario(state)?.rules?.asianBoardExtra?.vassals?.[id]
            || this.realmById(id)?.['overlordId' + EUGeography.year(state)] || null;
    },

    /**
     * The Provinces that count for an NPR in War and Peace: its own and its
     * Vassals' (§13.2 "An NPR's Vassal Provinces count as part of their Overlord's
     * Realm for all purposes during War and Peace Resolution").
     * @returns {Array<{name:string, area:string, size:string, tax:number}>}
     */
    allProvinces(state, id) {
        this.claimedBy(state);
        const out = this.provinces(state, id).slice();
        const mat = Object.values(state.mats || {}).find(m => m?.id === id);
        if (mat) for (const v of mat.vassals || []) if (!out.some(p => p.name === v.name)) out.push({ name: v.name, area: v.area, size: v.size, tax: v.size === 'large' ? 2 : 1 });
        const seen = new Set(out.map(p => String(p.name).toLowerCase()));
        for (const realm of this.realms(state)) {
            if (this.overlord(state, realm.id) !== id) continue;
            for (const province of this.provinces(state, realm.id)) {
                if (seen.has(String(province.name).toLowerCase())) continue;
                seen.add(String(province.name).toLowerCase());
                out.push(province);
            }
        }
        return out.slice();
    },

    /**
     * §9.2 Naval Capacity of an NPR in one Sea Zone: the Tax Value of its own
     * Ports and its Vassals' Ports facing that Zone. Used by §13.4 "NPRs
     * defending Sea Zones": a PR moving Ships into an Enemy NPR's Zone is met by
     * Light Ships equal to this number.
     * @param {any} state
     * @param {string} id
     * @param {string} zone
     * @returns {{nc:number, ports:string[]}}
     */
    nc(state,id,zone) {
        const sources=this.ncSources(state,id,zone);
        return {nc:sources.reduce((n,p)=>n+p.capacity,0),ports:sources.map(p=>p.name)};
    },
    portActive(state,province) {
        const port=EUGeography.port(province,state);if(!port)return false;
        if(!port.inactive)return true;
        return !!state.dnprLand?.[province]||Object.values(state.mats||{}).some(m=>
            [...(m.towns||[]),...(m.vassals||[])].some(t=>t.name===province)
            ||(m.colonies||[]).some(t=>t.area===province||t.area===port.area));
    },
    ncSources(state,id,zone) {
        const key=String(zone).toUpperCase(),npr=this.isNpr(state,id);
        const occupied=new Set(Object.values(state.mats||{}).flatMap(m=>[...(m.occupied||[]).map(t=>t.name),
            ...[...(m.towns||[]),...(m.vassals||[])].filter(t=>t.occupiedBy||t.rebel).map(t=>t.name)]));
        const atWar=other=>(state.wars||[]).some(w=>!w.ended&&(w.attacker===id&&w.defender===other||w.defender===id&&w.attacker===other));
        const blocked=new Set((state.turn.startForces||[]).filter(f=>f.sea>0&&(f.enemies||[]).includes(id)).map(f=>f.where));
        const sources = (npr?this.allProvinces(state,id):this.provinces(state,id)).filter(p=>!occupied.has(p.name)).filter(p=>{
            const port=EUGeography.port(p.name,state)||EUGeography.port(p.area,state);
            return port&&(port.seas||[]).includes(key)&&!(npr&&!this.portActive(state,p.name))&&!(npr&&(port.seas||[]).some(z=>blocked.has(z)));
        }).map(p=>({...p,capacity:(npr?this.defenseTax(state,p):p.tax)*(this._scenario(state)?.id==='S1-05'&&id==='england'?2:1)}));
        // HRE & Italy, p. 11: each printed Fleet Strength is equivalent to
        // that many Ports facing its own Sea Zone, not to a Province or Town.
        const fleet = npr && this._scenario(state)?.rules?.hreItalyOffMap?.[id]?.fleets?.[key];
        if (fleet && !blocked.has(key) && !EURules.isOffLimits(state, key)) sources.push({
            name: 'off-map:' + id + ':' + key, area: key, size: 'small', tax: 0, capacity: fleet,
        });
        return sources;
    },

    /** §13.4 doubles Distant Tax for NPR defense only. Ill Health removes the
     * doubling; it never halves normal Tax or Allied recruitment capacity. */
    defenseTax(state, province, attacker = null) {
        const distant = EUGeography.area(province.area, state)?.distant;
        const ill = (state.illHealthAreas || []).includes(province.area);
        const sc = this._scenario(state);
        const holder = state?.dnprLand?.[province.name];
        const weakNative = !!(sc?.rules?.incaRules && attacker === 'inca'
            && EURulesData.SCENARIO.INCA_NATIVE_DNPRS.includes(holder));
        return (Number(province.tax) || 0) * (distant && !ill && !weakNative ? EURulesData.NPR.DISTANT_DEFENSE_MULTIPLIER : 1);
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
    baseTax(state, id) {
        return this.provinces(state, id).reduce((n, p) => n + p.tax + this.extraManpower(state, p.name), 0);
    },

    extraManpower(state, name) {
        // The setup already places individually named tokens in nprManpower.
        // Do not add the printed list again: that would count each token twice.
        // Old saves may predate materializing an "each Province in" entry.
        if (Object.values(state.mats || {}).some(m => [...(m?.towns || []), ...(m?.vassals || [])].some(t => t.name === name))) return 0;
        const stored = state.nprManpower?.[name];
        if (stored != null) return Math.max(0, Number(stored) || 0);
        const province = EUGeography.province(name, state);
        if (!province) return 0;
        return (this._scenario(state)?.opening?.extraNpr || []).some(raw => /^each Province in /i.test(raw)
            && EUGeography.areaName(raw.replace(/^each Province in /i, ''), state) === province.area) ? 1 : 0;
    },
    strength(state, id) {
        // A Scenario's printed "initial NPR Strength" (S3-06 1618-Start: ›Ottomans 36)
        // stands in for the sum of Provinces until the Realm's land changes.
        // The difference to the printed number is fixed at the start of the game
        // (`EURules` opening) and rides along as the Realm's land changes.
        const offset = state.nprStrengthOffset?.[id] || 0;
        const offMap = this._scenario(state)?.rules?.hreItalyOffMap?.[id];
        if (offMap && this.isNpr(state, id)) {
            return offset + offMap.manpower * EURulesData.NPR.OFF_MAP_STRENGTH_MULTIPLIER
                + this.provinces(state, id).reduce((n, p) => n + p.tax, 0);
        }
        return offset + this.allProvinces(state, id).reduce((n, p) => n + p.tax + this.extraManpower(state, p.name), 0);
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
        // §9.3 printed example: Genoa MC 3 defends with 2 as an Active Ally.
        return { units: ally ? Math.ceil(mc * EURulesData.NPR.ALLY_HALF) : mc, mc, ally };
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
