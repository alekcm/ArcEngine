// EUGeography.js — read the one imported map book, in browser and on server.
// A board year is its starting side, NOT the current Age/round. Both board sides
// are available here; this does not provide the missing 1618 setup/deck rules.
// The HRE fields describe the PRINTED boundary, never a Realm's membership or
// the scenario's Not HRE tokens. Ownership is not part of this geography book.
/** @satisfies {Record<string, any>} */
const EUGeography = {
    book() {
        const book = typeof EU_DATA !== 'undefined' && EU_DATA.geography;
        if (!book || !book.years || !book.adjacency || !book.seas) {
            throw new Error('География не импортирована: выполните eu-extract.mjs и eu-import.mjs');
        }
        return book;
    },

    /** Accept an explicit board year, or a state with opts.startYear. */
    year(stateOrYear) {
        // The board side is read on every snapshot/area/province lookup, so a
        // State keeps its resolved year: the entry is revalidated against the
        // opts object and startYear it was computed from, so an in-place
        // scenario change (setScenario writes startYear) can never go stale.
        if (stateOrYear && typeof stateOrYear === 'object') {
            this._yearByState ||= new WeakMap();
            const opts = stateOrYear.opts, start = opts && opts.startYear;
            const hit = this._yearByState.get(stateOrYear);
            if (hit && hit.opts === opts && hit.start === start) return hit.year;
            const year = this._yearOf(start);
            this._yearByState.set(stateOrYear, { opts, start, year });
            return year;
        }
        return this._yearOf(stateOrYear);
    },

    /** The validated number behind {@link year}: book side, or the default. */
    _yearOf(value) {
        const year = value == null ? this.book().defaultYear : Number(value);
        if (!Object.hasOwn(this.book().years, year)) throw new Error('Нет географии для года ' + value);
        return year;
    },

    /** Scenario replacement boards must never mutate the shared base atlas. */
    scenarioRules(state) {
        const id = state && typeof state === 'object' && state.opts?.scenario;
        if (!id) return {};
        // The page with the host's variants applied (S2-02 "Asian Continent Map")
        // when the rules layer is loaded; the printed page otherwise.
        if (typeof EURules !== 'undefined' && EURules && typeof EURules.scenarioOf === 'function') {
            const sc = EURules.scenarioOf(state);
            if (sc) return sc.rules || {};
        }
        return (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios?.scenarios || [])
            .find(s => s.id === id)?.rules || {};
    },

    snapshot(stateOrYear) {
        const base = this.book().years[this.year(stateOrYear)];
        const rules = this.scenarioRules(stateOrYear);
        const extra = rules.asianBoardExtra;
        const flags = rules.offMapFlags;
        if (flags && Object.keys(flags).length) return this.flagSnapshot(this.asianSnapshot(base, extra, stateOrYear), flags);
        return this.asianSnapshot(base, extra, stateOrYear);
    },

    /**
     * HRE & Italy Map Board (DD p. 11, 17): the Main Flag of each Off-map Realm
     * stands in an unnamed Area of its own — "not counted as a Province", but
     * "considered as their Capital Area", adjacent by land and sea as the board
     * draws it. The unnamed Areas are added to the side's atlas with no
     * Provinces, so Armies can stand there and nothing else is invented.
     */
    flagSnapshot(base, flags) {
        this._flagSnapshots ||= new WeakMap();
        if (this._flagSnapshots.has(flags)) return this._flagSnapshots.get(flags);
        const snapshot = { ...base, areas: base.areas.slice(), faiths: { ...base.faiths } };
        for (const [realm, flag] of Object.entries(flags)) {
            if (!flag?.area || snapshot.areas.some(a => a.name === flag.area)) continue;
            snapshot.areas.push({ name: flag.area, region: 'Off-map', distant: false, provinces: [], religion: null,
                elector: false, ports: [], hre: 'outside', flagOf: realm, seas: (flag.seas || []).slice(),
                source: 'EU4/Допчик/27131f88-ab46-41f8-8a74-62c77cce7859.webp' });
            snapshot.faiths[flag.area] = null;
        }
        this._flagSnapshots.set(flags, snapshot);
        return snapshot;
    },

    asianSnapshot(base, extra, stateOrYear) {
        if (!extra?.provinces || this.year(stateOrYear) !== this.book().defaultYear) return base;
        this._replacementSnapshots ||= new WeakMap();
        if (this._replacementSnapshots.has(extra)) return this._replacementSnapshots.get(extra);
        const snapshot = { ...base, areas: base.areas.slice(), provinces: { ...base.provinces },
            province: { ...base.province }, faiths: { ...base.faiths }, capitals: base.capitals.slice() };
        for (const row of extra.provinces) {
            const source = 'EU4/Допчик/ddaeff23-f6bc-49e7-b6f5-61f65500ee18.webp';
            snapshot.areas.push({ name: row.area, region: 'Индия и Аравия', distant: true,
                provinces: [row.name], religion: null, elector: false, ports: [], hre: 'outside', source });
            snapshot.province[row.name] = row.area;
            snapshot.provinces[row.name] = { ...row, gold: false, capital: true, realm: extra.owners[row.name.toLowerCase()],
                crown: false, hre: false, ports: [], island: false, source };
            snapshot.faiths[row.area] = null;
            snapshot.capitals.push({ province: row.name, realm: extra.owners[row.name.toLowerCase()], source });
        }
        this._replacementSnapshots.set(extra, snapshot);
        return snapshot;
    },

    /** Typography only. Different words need explicit aliases in generated data. */
    nameKey(value) {
        // Pure string → string: memoized, because every area/province/sea
        // lookup normalizes both the query and each candidate name.
        const raw = String(value || '');
        this._nameKeys ||= new Map();
        const cached = this._nameKeys.get(raw);
        if (cached !== undefined) return cached;
        const letters = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd' };
        const key = raw.toLowerCase().replace(/[øæœßłđ]/g, c => letters[c])
            .normalize('NFD').replace(/\p{M}/gu, '').replace(/[’'`]/g, '')
            .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
        if (this._nameKeys.size > 8192) this._nameKeys.clear();
        this._nameKeys.set(raw, key);
        return key;
    },

    /** Exact name, explicit alias, or one unambiguous word-for-word abbreviation. */
    resolveName(raw, names, aliases = {}) {
        const key = this.nameKey(raw);
        if (!key) return null;
        const exact = names.find(n => this.nameKey(n) === key);
        if (exact) return exact;
        if (aliases[key] && names.includes(aliases[key])) return aliases[key];
        // A two-sided Area ("Mazovia & Malopolska") is printed in either order
        // (S2-01: "Malopolska & Mazovia"): the two halves name the same Area, and
        // nameKey drops the "&" — so the test is the reversed word pair.
        if (key.includes(' ')) {
            const words = key.split(' ');
            const flipped = names.find(n => this.nameKey(n) === words.slice().reverse().join(' '));
            if (flipped) return flipped;
            // A two-sided name printed with its connector kept ("Malopolska &
            // Mazovia") is the same Area as the board's "MAZOVIA & MALOPOLSKA".
            const plain = words.filter(w => w !== '&');
            if (plain.length === words.length - 1) {
                const swapped = names.find(n => this.nameKey(n).split(' ').filter(w => w !== '&')
                    .join(' ') === plain.slice().reverse().join(' '));
                if (swapped) return swapped;
            }
        }
        const words = key.split(' ');
        const fits = names.filter(n => {
            const full = this.nameKey(n).split(' ');
            return full.length === words.length && words.every((w, i) => w && full[i].startsWith(w));
        });
        return fits.length === 1 ? fits[0] : null;
    },

    provinceName(raw, stateOrYear) {
        const s = this.snapshot(stateOrYear);
        // One index per snapshot, not one global 1444 cache reused for 1618.
        this._provinceNames = this._provinceNames || new WeakMap();
        if (!this._provinceNames.has(s)) {
            this._provinceNames.set(s, new Map(Object.keys(s.provinces).map(n => [this.nameKey(n), n])));
        }
        const key = this.nameKey(raw), alias = this.book().provinceAliases[key];
        return this._provinceNames.get(s).get(key)
            || (alias && Object.hasOwn(s.provinces, alias) ? alias : null);
    },

    province(raw, stateOrYear) {
        const name = this.provinceName(raw, stateOrYear);
        return name ? this.snapshot(stateOrYear).provinces[name] : null;
    },

    areaName(raw, stateOrYear) {
        const snapshot = this.snapshot(stateOrYear);
        this._areaNames = this._areaNames || new WeakMap();
        if (!this._areaNames.has(snapshot)) this._areaNames.set(snapshot, new Map());
        const names = this._areaNames.get(snapshot), key = String(raw || '');
        if (!names.has(key)) names.set(key, this.resolveName(raw, snapshot.areas.map(a => a.name), this.book().areaAliases));
        return names.get(key);
    },

    /** The printed arrows name the area holding the shared religion token.
     * The holder is first, including when reading older area-keyed overlays. */
    religionGroup(name, stateOrYear) {
        const book = this.snapshot(stateOrYear);
        this._religionGroups ||= new WeakMap();
        if (!this._religionGroups.has(book)) {
            const groups = new Map(), byArea = new Map();
            for (const a of book.areas) {
                const slot = a.religionFrom || a.name;
                if (!groups.has(slot)) groups.set(slot,[slot]);
                if (a.religionFrom) groups.get(slot).push(a.name);
                byArea.set(a.name,groups.get(slot));
            }
            this._religionGroups.set(book,byArea);
        }
        return this._religionGroups.get(book).get(name) || [name];
    },

    area(raw, stateOrYear) {
        const name = this.areaName(raw, stateOrYear);
        return this.snapshot(stateOrYear).areas.find(a => a.name === name) || null;
    },

    /**
     * The board side a printed calendar year is played on: the latest side the
     * book has that is not after the year, else the earliest (a 1783 Scenario is
     * the 1618 map, whose board covers every later Age of the box).
     * @param {number|string} year
     * @returns {number}
     */
    sideOfYear(year) {
        const sides = Object.keys(this.book().years).map(Number).sort((a, b) => a - b);
        const notAfter = sides.filter(s => s <= Number(year));
        return notAfter.length ? notAfter[notAfter.length - 1] : sides[0];
    },

    /** Capital AREA from the realm aid. This never invents a capital PROVINCE. */
    capitalArea(realm, stateOrYear) {
        if (!realm) return null;
        const year = this.year(stateOrYear), field = 'capitalArea' + year;
        const raw = Object.hasOwn(realm, field) ? realm[field] : realm.capitalArea;
        return raw ? this.areaName(raw, stateOrYear) : null;
    },

    /**
     * The capital AREA a Realm's card shows on one side of the board. It is the
     * aid's own column for that year; when the aid lists the power only under
     * another name (`Spain*` is Castile's 1618 row), the Realm's own printed
     * Area stands, since that is the same board Area.
     * @param {any} realm
     * @param {any} [stateOrYear]
     * @returns {string|null}
     */
    capitalAreaFor(realm, stateOrYear) {
        const own = this.capitalArea(realm, stateOrYear);
        if (own) return own;
        const raw = realm && realm.capitalArea ? realm.capitalArea : '';
        return raw ? this.areaName(raw, stateOrYear) : null;
    },

    /** A room owns its mutable copy: never write into the generated book. */
    adjacency(state = null) {
        const graph = Object.fromEntries(Object.entries(this.book().adjacency).map(([name, list]) => [name, list.slice()]));
        return this.applyScenarioAdjacency(graph, state);
    },

    /** Overlay only the replacement-board edges on a room's existing graph. */
    applyScenarioAdjacency(graph, state = null) {
        const rules = this.scenarioRules(state);
        // The unnamed Main-Flag Areas border the named Areas the board draws them against.
        for (const flag of Object.values(rules.offMapFlags || {})) {
            if (!flag?.area) continue;
            graph[flag.area] ||= [];
            for (const b of flag.land || []) {
                graph[b] ||= [];
                if (!graph[flag.area].includes(b)) graph[flag.area].push(b);
                if (!graph[b].includes(flag.area)) graph[b].push(flag.area);
            }
        }
        const extra = rules.asianBoardExtra;
        if (!extra || this.year(state) !== this.book().defaultYear) return graph;
        for (const [a, b] of extra.removeEdges || []) {
            if (graph[a]) graph[a] = graph[a].filter(n => n !== b);
            if (graph[b]) graph[b] = graph[b].filter(n => n !== a);
        }
        for (const [a, b] of extra.addEdges || []) {
            graph[a] ||= []; graph[b] ||= [];
            if (!graph[a].includes(b)) graph[a].push(b);
            if (!graph[b].includes(a)) graph[b].push(a);
        }
        return graph;
    },

    border(from, to) {
        const a = this.areaName(from), b = this.areaName(to);
        return this.book().edges.find(e => (e.from === a && e.to === b) || (e.from === b && e.to === a)) || null;
    },

    seaName(raw) {
        return this.resolveName(raw, this.book().seas.zones.map(z => z.name), this.book().seas.aliases);
    },

    sea(raw) {
        const name = this.seaName(raw);
        return this.book().seas.zones.find(z => z.name === name) || null;
    },

    seaLink(from, to) {
        const a = this.seaName(from), b = this.seaName(to);
        return this.book().seas.edges.find(e => (e.from === a && e.to === b) || (e.from === b && e.to === a)) || null;
    },

    /** Sea Zones next to a Sea Zone (letters A–I included), a fresh list. */
    seaNeighbours(raw) {
        const name = this.seaName(raw);
        return name ? (this.book().seas.adjacency[name] || []).slice() : [];
    },

    port(raw, stateOrYear) {
        const key = this.provinceName(raw, stateOrYear) || this.areaName(raw, stateOrYear);
        return key ? this.snapshot(stateOrYear).ports[key] || null : null;
    },

    /** null = unknown Province, false = outside the printed boundary. */
    inHre(raw, stateOrYear) {
        const province = this.province(raw, stateOrYear);
        return province ? province.hre : null;
    },

    tradeNodeId(raw) {
        const key = this.nameKey(raw);
        return this.book().seas.tradeNodeAliases[key] || key.replaceAll(' ', '-');
    },
};
