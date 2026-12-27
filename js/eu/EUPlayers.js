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
    /**
     * The scenario's opening position (rules/03-game-setup.md): the setup card
     * of a Realm gives towns and units, the scenario gives these three numbers.
     */
    START_DUCATS: EURulesData.SETUP.DUCATS,
    START_STABILITY: EURulesData.SETUP.STABILITY,

    /**
     * The printed setup card of a Realm for one side of the board: `setup` is the
     * 1444 card, `setup1618` the 1618 one. A missing card is null, never a guess.
     * @param {any} realm
     * @param {number} year
     * @returns {any|null}
     */
    setupOf(realm, year) {
        if (!realm) return null;
        return year === EURulesData.SETUP.SIDE_1618 ? (realm.setup1618 || null) : (realm.setup || null);
    },

    /**
     * The card THIS TABLE deals a Realm. A Scenario that prints a Player Realm
     * Setups row of its own (S2-01 prints different Ottomans vassals than S3-04)
     * keeps it in `scenario.setups`, and that row wins over the book's default
     * card: two Scenarios never overwrite each other's printed setups.
     * @param {any} realm
     * @param {any} stateOrYear board side or state
     * @param {any} [scenario] the Scenario, when the caller already has it
     * @returns {any|null}
     */
    setupFor(realm, stateOrYear, scenario) {
        const year = EUGeography.year(stateOrYear);
        const base = this.setupOf(realm, year);
        // EUState does not own the Scenario table: EURules.scenarioOf is the one
        // reader of `state.scenario`, and it is defined before any mat is laid out.
        const sc = scenario !== undefined ? scenario
            : (typeof EURules !== 'undefined' && EURules.scenarioOf ? EURules.scenarioOf(stateOrYear) : null);
        const own = sc && sc.setups && realm ? sc.setups[realm.id] : null;
        // A Scenario row is one side's card: it is used only on that side. A row
        // merged from the printed 1444 Setup Card carries no `set` of its own, so
        // the side is the Scenario's `edition` — which is the page's own calendar
        // and never contradicts a card that does print one (checked over the book).
        const side = own && (own.set || sc.edition || null);
        if (own && (!side || Number(side) === year)) return own;
        // DD Setup Cards (Book IV): a Realm with no base Setup Card (Bohemia,
        // Florence, Great Horde, Hungary, …) uses its printed DD 1444 card when the
        // Scenario allows DD Setups.
        if (!base && realm && realm.setupDd && sc && sc.rules && sc.rules.allowDdSetup) {
            const dd = realm.setupDd;
            const ddSide = dd.set || sc.edition || null;
            if (!ddSide || Number(ddSide) === year) return dd;
        }
        return base;
    },

    /**
     * Turn one Realm record into a mat.
     * @param {any} realm a record of EU_DATA.realms.realms
     * @param {string} [religion] the state religion, when the scenario changes it
     * @param {any} [stateOrYear] board side for geographic facts
     * @param {any} [setup] printed scenario setup override
     */
    mat(realm, religion, stateOrYear, setup) {
        const year = EUGeography.year(stateOrYear);
        // A Realm's starting position comes from the printed setup card of its
        // board side: the 1444 card (`realm.setup`) or the 1618 one
        // (`realm.setup1618`, read from the Scenario tables and the Deluxe 1618
        // map). A side with no card throws: a mat is never assembled by guess.
        // The 1444 side is the book's default: a Realm the aid gives no card
        // starts as an empty mat (an NPR the rules seat without Towns). Any
        // other side needs its own card — a 1618 mat is never a 1444 one.
        let s = setup || this.setupFor(realm, stateOrYear);
        if (!s) {
            if (year !== EUGeography.book().defaultYear) {
                throw new Error('Нет полного комплекта стартов ' + year + ': ' + realm.id);
            }
            s = {};
        }
        const ruler = s.ruler || {};
        const mat0 = {
            id: realm.id,
            name: ((typeof EURules !== 'undefined' && EURules.scenarioOf(stateOrYear)?.rules?.realmNames || {})[realm.id] || realm.name).replace('*', ''),
            // Setup cards print the faith capitalised ("Catholic"); the rules, the
            // Areas and the commands all compare the lowercase id.
            religion: String(religion || s.religion
                || (year === EURulesData.SETUP.SIDE_1618 ? realm.religion1618 : realm.religion1444) || '').toLowerCase() || null,
            governmentForm: s.governmentForm || null,
            stability: this.START_STABILITY,
            ducats: this.START_DUCATS,
            towns: this.towns(realm, stateOrYear, s),
            vassals: this.vassals(realm, stateOrYear, s),
            influence: (s.influence || []).map(i => ({ area: (EUGeography.areaName(i.area, stateOrYear) || i.area).toLowerCase(), value: i.value })),
            merchants: (s.merchants || []).slice(),
            units: this.units(realm, s, stateOrYear),
            advisors: [],
            // One Military Leader in command (§09a): `{ name, skills, dice, … }`.
            general: null,
            interest: [],
            prestige: 0,
            monarch: { adm: EURulesData.SETUP.MONARCH, dip: EURulesData.SETUP.MONARCH, mil: EURulesData.SETUP.MONARCH },
            // §16.5 Character Mortality prints a shape beside the Ruler's portrait;
            // the mat keeps it, so the card that prints the same shape sickens him.
            ruler: ruler.abilities
                ? { name: ruler.name || ruler.council || null, skill: { ...ruler.abilities }, years: ruler.years || null,
                    mortality: ruler.mortality || null, health: ruler.health || null,
                    // The card's own banner: Battle Dice, a printed Ill Health token,
                    // and a Regent's printed restrictions (010-2 Portugal: "May not
                    // Declare War or enter [Royal Marriage]" — Interregnum Player Aid:
                    // a Regent is not an Interregnum, but keeps such restrictions).
                    dice: ruler.battleDice || '',
                    ...(ruler.illHealth ? { illHealth: 1, health: Math.max(ruler.health || 0, 1) } : {}),
                    ...(ruler.regent ? { regent: true, noWar: !!ruler.noWar, noMarriage: !!ruler.noMarriage } : {}) }
                : null,
            interregnum: Boolean(ruler.interregnum),
            papalController: false,
            // §18.1: the Holy Roman Emperor has an Imperial Authority from 0 to +6,
            // and the 1444 setup starts him at +3. The title is a printed setup fact
            // (Austria in 1444), the authority is a counter on the mat.
            emperor: Boolean(s.emperor || realm.id === 'austria' && s.imperialInfluence && s.imperialInfluence.length),
            // A 1618 card prints the Emperor's own Authority ("Emperor of the HRE (2 IA)").
            imperialAuthority: Number.isFinite(s.imperialAuthority) ? s.imperialAuthority : EURulesData.HRE.SETUP_AUTHORITY,
            // §19.1: Cardinals on the Papal Curia track, leftmost first.
            cardinals: 0,
            hasPassed: false,
            eventsTaken: 0,
            // The Round whose cards this Realm has already drawn; '' — none yet.
            drawnFor: '',
            // Display Cards in front of the Realm: `[{ id, uses, used }]`.
            display: [],
            // Manpower Reserve (rules §3, §4.5 A2): filled in below, once units
            // are known, so the starting Armies are already taken out of it.
            manpowerAvailable: 0,
            manpowerExhausted: 0,
            // Diplomacy of the Realm (rules 11.2-11.3): marriages and alliances
            // are tokens on the other Realm's Capital, so they live on the mat.
            marriages: [],
            alliances: [],
            // Colonists in the Colonist Pool (rules/05 Colonize, 04 A5) and the
            // Small Towns this Realm has set on Territories (`{area, type}`).
            colonists: s.colonists || 0,
            colonies: (s.distantProvinces || []).filter(p => !EUGeography.province(p.name, stateOrYear)
                && EUGeography.area(p.name, stateOrYear)?.territory && this.setupPlaceOpen(realm, stateOrYear, p.name)).map(p => ({ area: EUGeography.areaName(p.name, stateOrYear), type: p.large ? 'large' : 'small', unrest: !!p.unrest })),
            // V7: Idea faces this Realm has Researched, its Targets and the
            // Missions in its hand `[{ id, scored }]`.
            ideas: [],
            targets: [],
            missions: [],
            // Missions already completed: they never return to the hand (§17.2).
            missionsDone: [],
            // Army mats in play: `[{ id, where, units: [{ type, count }] }]`. The
            // printed setup card already places Armies in Areas (`units[].where`),
            // so the mats of the table start from those and not from an empty list.
            armies: [],
        };
        // The starting Armies were placed from Available Manpower (rules §3),
        // so the Reserve starts at the capacity minus what is already deployed.
        const capacity = EUBudget.manpower(mat0).units;
        let deployed = 0;
        for (const unit of mat0.units) {
            if (EURulesData.ARMY.LAND.includes(unit.type)) deployed += unit.count;
        }
        mat0.manpowerAvailable = Math.max(0, capacity - deployed);
        // The printed diplomacy of the setup card: Claims are shields on Areas,
        // Alliances and Royal Marriages are tokens on the other Realm's Capital
        // (they live on this mat, and `start` mirrors them on the other mat when
        // that Realm sits at the table). A name no Realm carries is not guessed.
        const rel = this.relations(realm, s);
        mat0.cores = (s.cores || []).slice();
        mat0.claims = rel.claims.map(name => EUGeography.areaName(name, stateOrYear) || name);
        mat0.alliances = rel.alliances.map(n => this.realmIdOf(n)).filter(Boolean);
        mat0.marriages = rel.marriages.map(n => this.realmIdOf(n)).filter(Boolean);
        // The Holy Roman Emperor's Imperial Influence (rules §18.2): ordinary
        // Influence cubes in HRE Areas, printed on the setup card and counted as
        // Influence everywhere else.
        for (const i of s.imperialInfluence || []) {
            mat0.influence.push({ area: (EUGeography.areaName(i.area, stateOrYear) || i.area).toLowerCase(), value: i.value, imperial: true });
        }
        // The starting Armies stand in the Areas the setup card prints (§3).
        for (const unit of mat0.units) {
            const where = unit.where;
            if (!where) continue;
            let army = mat0.armies.find(a => a.where === where);
            if (!army) {
                army = { id: 'army-' + (mat0.armies.length + 1), where, units: [] };
                mat0.armies.push(army);
            }
            const slot = army.units.find(u => u.type === unit.type && !!u.mercenary === !!unit.mercenary);
            if (slot) slot.count += unit.count;
            else army.units.push({ type: unit.type, count: unit.count, mercenary: !!unit.mercenary });
        }
        return mat0;
    },

    /** A Realm record by id, or null: needed by the Cleanup, which names a DNPR. */
    realmById(id) {
        return (EU_DATA.realms.realms || []).find(r => r.id === id) || null;
    },

    /** Ownership comes from the setup card; size and Area from the approved board. */
    towns(realm, stateOrYear, card) {
        const s = card || this.setupOf(realm, EUGeography.year(stateOrYear)) || {};
        const sc = typeof EURules !== 'undefined' ? EURules.scenarioOf(stateOrYear) : null;
        const cap = sc?.rules?.capitals?.[realm.id] || s.capital || (typeof EUNpr !== 'undefined' && EUNpr ? EUNpr.capitalProvince(realm.id) : null);
        const yearly = EUGeography.snapshot(stateOrYear);
        const list = [];
        // A Scenario card writes "All Provinces in X" into `areas` rather than
        // into `provinces`: every Province of that Area is a starting Town too.
        const all = (s.provinces || []).concat(s.distantProvinces || [])
            .concat((s.areas || []).map(area => ({ area })));
        for (const p of all) {
            // "All in AUSTRIA, TIROL, …, plus Sundgau" — a Scenario table prints a
            // whole Area by name: every Province of that Area is a starting Town,
            // read from the Army book, never typed out a second time.
            if (p.area) {
                const row = yearly.areas.find(a => a.name === EUGeography.areaName(p.area, stateOrYear));
                if (!row) throw new Error(realm.id + ': неизвестная стартовая область ' + p.area);
                for (const name of row.provinces || []) list.push({ name, large: false });
                continue;
            }
            list.push(p);
        }
        return [...new Map(list.map(p => [EUGeography.provinceName(p.name, stateOrYear) || p.name, p])).values()].filter(p => {
            // A Scenario that deals its seats from the printed Setup Cards says
            // outright that a starting piece on an Area "not in play" is IGNORED
            // (S3-03: "players noting that any starting pieces listed on the Setup
            // Cards for Areas that are not in play are ignored and not placed on the
            // map board"). Such a name is dropped, not a typo of a real one: a
            // misspelling of a Province that IS on the board still throws below.
            if (EUGeography.province(p.name, stateOrYear)) return this.setupPlaceOpen(realm, stateOrYear, p.name);
            const sc = typeof EURules !== 'undefined' && EURules.scenarioOf
                ? EURules.scenarioOf(stateOrYear) : null;
            if (EUGeography.area(p.name, stateOrYear)?.territory) return false;
            // A Province printed on the other Board side only (EU4/review/areas.md:
            // AYDIN "Kütahya/нет" for 1618) is not in play here: ignored, not a typo.
            const otherSide = Object.keys(EUGeography.book().years).some(y => EUGeography.province(p.name, Number(y)));
            if (otherSide) return false;
            throw new Error(realm.id + ': неизвестная стартовая провинция ' + p.name);
        }).map(p => {
            const province = EUGeography.province(p.name, stateOrYear);
            return {
                name: province.name, area: province.area, size: p.large ? 'large' : province.size,
                capital: !!cap && EUGeography.provinceName(cap, stateOrYear) === province.name, unrest: !!p.unrest,
            };
        });
    },

    /**
     * The printed diplomacy of a setup card ("[Alliance]: ›Scotland, ›Provence,
     * [Claim]: AQUITAINE, BRIT. & NORMANDY"), read into its three kinds of token.
     * Names are kept as printed (without the ›) and resolved by `realmIdOf`; a
     * label-less lead-in such as the Emperor's note is not a token and is skipped.
     * @returns {{claims: string[], alliances: string[], marriages: string[]}}
     */
    relations(realm, card) {
        const s = card || this.setupOf(realm, 1444) || {};
        const out = { claims: [], alliances: [], marriages: [] };
        const text = String(s.relations || '');
        const parts = text.split(/\[(Alliance|Royal Marriage|Claim)\]/);
        let pending = [];
        for (let i = 1; i < parts.length; i += 2) {
            // Labels joined by "+" ("[Alliance] + [Royal Marriage]: ›Portugal")
            // share the list that follows them.
            const label = parts[i];
            const list = parts[i + 1] || '';
            const names = list.replace(/^\s*\+\s*/, '');
            if (/^\s*\+\s*$/.test(list)) { pending.push(label); continue; }
            const kinds = pending.concat([label]);
            pending = [];
            // The card separates one label's names with commas and labels with
            // semicolons: "›Portugal; [Alliance]: ›Spain II" — the `;` ends the
            // list of that label and is not part of the Realm's name.
            const body = names.replace(/^\s*:\s*/, '').replace(/\)\s*,?\s*$/, ')')
                .split(/[,;]/);
            for (const raw of body) {
                const name = raw.replace(/^\s*[,:]?\s*/, '').replace(/[›»]/g, '').trim();
                if (/Emperor|Imperial Authority/i.test(name)) continue;
                if (!name) continue;
                for (const kind of kinds) {
                    if (kind === 'Claim') out.claims.push(name.toUpperCase());
                    else if (kind === 'Alliance') out.alliances.push(name);
                    else out.marriages.push(name);
                }
            }
        }
        return out;
    },

    /**
     * The playable or NPR Realm a printed name stands for ("Hungary", "Scotland"),
     * or null when no Realm of the book carries that name. The match is on the
     * printed name, never on position.
     */
    realmIdOf(name) {
        // The 1618 sheet prints "Palatinate" (003-2, 013-2) for the aid's "The
        // Palatinate", and numbers the two Ottoman seats (Ottomans I = Rumelia,
        // the Realm `ottomans`; Ottomans II = Egypt, the Realm the aid calls Mamluks).
        const aliases = { 'spain i': 'Castile', 'spain ii': 'Aragon', 'great britain': 'England', 'habsburgs': 'Castile', 'protestant league': 'Brandenburg',
            'palatinate': 'The Palatinate', 'ottomans i': 'Ottomans', 'ottomans ii': 'Mamluks' };
        const raw = String(name || '').replace(/\*/g, '').trim().toLowerCase();
        const want = (aliases[raw] || raw).toLowerCase();
        if (!want) return null;
        const hit = (EU_DATA.realms.realms || []).find(r => String(r.name).replace(/\*/g, '').trim().toLowerCase() === want);
        return hit ? hit.id : null;
    },

    setupPlaceOpen(realm, state, name) {
        // The HRE/Italy variants explicitly keep certain PRs' off-board tax towns.
        if (!state?.opts || typeof EURules === 'undefined') return true;
        return EURules.scenarioOf(state)?.rules?.offMapPlayers?.includes(realm.id) || !EURules.isOffLimits(state, name);
    },

    /** Vassals as separate mats tokens. */
    vassals(realm, stateOrYear, card) {
        const s = card || this.setupOf(realm, EUGeography.year(stateOrYear)) || {};
        // "Distant [Vassal token]: Kongo (L), Kilwa" — a Vassal on a distant Area is a Vassal.
        return (s.vassals || []).concat(s.distantVassals || []).flatMap(v => {
            const p = EUGeography.province(v.name, stateOrYear);
            if (!p) throw new Error(realm.id + ': неизвестная вассальная провинция ' + v.name);
            if (!this.setupPlaceOpen(realm, stateOrYear, p.name)) return [];
            const size = v.large ? 'large' : p.size;
            return Array.from({ length: size === 'large' ? EURulesData.ECONOMY.VASSAL_PAIR : 1 }, () => ({ name: p.name, area: p.area, size, unrest: !!v.unrest }));
        });
    },

    /**
     * Starting units, parsed from the printed "Military" line.
     * The card writes them as "AREA (Army 1: 2 Infantry, 1 Cavalry)" and
     * "SEA (L. Ship, Fleet: 3 Galleys)"; a unit without a number is one unit.
     */
    units(realm, card, stateOrYear) {
        const s = card || this.setupOf(realm, 1444) || {};
        const out = [];
        for (const entry of s.military || []) {
            const where = entry.where;
            for (const item of String(entry.what || '').split(/[,;]/)) {
                const text = item.trim();
                if (!text) continue;
                const m = /^(?:Army(?: \d+)?:\s*|Fleet(?: \d+)?:\s*)?(?:(\d+)\s+)?(.*)$/.exec(text);
                if (!m) continue;
                const count = m[1] ? Number(m[1]) : 1;
                const type = this.unitType(m[2]);
                if (!type) continue;
                // An Army stands in an Area (§09a). A distant Realm's card may
                // name its own Town ("Cusco (Army 1: 1 Infantry)") where no Area
                // carries that name in the same spelling: the Town's Area is then
                // the place, read off the board rather than guessed.
                const landPlace = () => {
                    const area = EUGeography.areaName(where, stateOrYear);
                    if (area) return area;
                    const province = EUGeography.province(where, stateOrYear);
                    return province ? province.area : null;
                };
                const location = EURulesData.ARMY.LAND.includes(type)
                    ? landPlace() : EUGeography.seaName(where);
                // "… (L. Ship), not on the map" / "Not on Map (Army 1: …)": the card
                // prints the unit with no place, which is a place of its own — the
                // Supply. It is kept with `where: null` so the mat's Reserve counts
                // it and the panel can list it, instead of dropping the piece.
                if (!location && !/not\s+on\s+(the\s+)?map/i.test(String(where))) {
                    throw new Error(realm.id + ': неизвестное место войск ' + where);
                }
                out.push({ type, count, where: location || null, mercenary: /\bmercenar/i.test(m[2]) });
            }
        }
        return out;
    },

    /** Printed unit name -> the id used by EURulesData.UNITS. */
    unitType(name) {
        const text = String(name).toLowerCase();
        // The 1618 cards abbreviate: "2 Inf., 1 Cav., 1 Art.".
        if (/infantry|^units?$|^inf\.?$/.test(text)) return 'infantry';
        if (/cavalry|^cav\.?$/.test(text)) return 'cavalry';
        if (/artillery|^art\.?$/.test(text)) return 'artillery';
        // The card abbreviates a Heavy Ship as "H. Ship" ("L. Ship, Fleet: H. Ship").
        if (/heavy|\bh\.\s*ship\b/.test(text)) return 'heavyShip';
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

    /**
     * The starting Missions a Scenario underlines for a Realm (S1-05: "Austria:
     * 2A, 2C, 2D, 3A, 3C (completed: 1A, 1B, 1C, 2B, 3B)" — the underlined
     * numbers are the ones a player may pick). The underlined set is a fact of
     * the page; a Mission it names that this build has no card for is not guessed.
     * @param {any} state
     * @param {string} realmId
     * @returns {string[]} Mission ids, in the printed order
     */
    printedMissionPool(state, realmId) {
        const sc = state && state.opts ? EU_DATA.scenarios.scenarios.find(s => s.id === (state.opts.scenario || '')) : null;
        const table = (sc && sc.missions && sc.missions.printed) || null;
        // A Realm the table does not name at all gets no Mission hand; a Realm it
        // names with no underline ("Spain I: None") has an entry and an empty list.
        if (!table || !Object.hasOwn(table, realmId)) return [];
        const printed = table[realmId];
        if (!printed || !printed.length) return [];
        return EURules.startingMissions(state, realmId).map(m => m.id);
    },

    /** The Realm record of one playable Realm id. */
    realm(id) {
        return (EU_DATA.realms.realms || []).find(r => r.id === id) || null;
    },
};
