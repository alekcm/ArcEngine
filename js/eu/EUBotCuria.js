// EUBotCuria.js — the Papal Curia Action of the Solo & Bot booklet (p. 12).
//
// Six Questions, and two of their arrows leave the chart altogether: "Perform
// second Action on card instead". The page therefore has to say *which* of its
// answers is a step of the table and which one hands the Turn back to the card.
//
//   "1. PAPAL CURIA → Has Catholic State Religion? Yes → 2. No → Perform second
//    Action on card instead."
//
// What is here: the walk and the printed preferences ("Prefer Area where Bot has
// [Town]"). What is NOT here: any preference of ours. Where the page says nothing
// the Choice Processes of p. 3 decide — alphabetical, or a die.
/* global EU_DATA, EURulesData, EUNpr, EURules */

const EUBotCuria = {
    /** The printed number of each Question of the page (p. 12). */
    N: EURulesData.BOT.NODE.PAPAL,

    /** "Has Catholic State Religion?" — read off the Realm's printed religion. */
    isCatholic(state, mat) {
        const realm = EUBotCuria.realmOf(mat.id);
        // The mat carries the current State Religion; the printed one is only the start.
        const faith = String(mat.religion || (realm && realm.religion1444) || '').toLowerCase();
        return EURulesData.CURIA.CATHOLIC.includes(faith);
    },

    /** The printed record of a Realm, or null. */
    realmOf(id) {
        return ((EU_DATA.realms && EU_DATA.realms.realms) || []).find(r => r && r.id === id) || null;
    },

    /**
     * "Is uncontested Papal Controller?" and "Is Papal Controller" are answered by
     * §19.2 (`EURules.curiaController`), never guessed here. The page also asks
     * "in Age I or II", which §19.3 prints as the only Ages the action exists in.
     */
    curia(state) {
        const control = EURules.curiaController(state);
        return {
            controller: control.realm,
            uncontested: !!control.uncontested || EURules.scenarioOf(state)?.id === 'S2-06' && !!control.realm,
            most: control.most,
            mine: control.realm,
            actsInAge: EURulesData.CURIA.AGES.includes(state.turn ? state.turn.age : 0),
        };
    },

    /**
     * An "Area with 2+ Provinces Owned by Muslim Realms" — the same reading the
     * table's own Crusade uses (`EURules`): the printed religion of a Realm, over
     * the Provinces the boards put in the Area, NPRs included.
     * @returns {{area:string, count:number, realm:string|null}[]} best first
     */
    crusadeAreas(state) {
        const muslim = ((EU_DATA.realms && EU_DATA.realms.realms) || [])
            .filter(r => r && String(r.religion1444 || '').toLowerCase() === 'muslim')
            .map(r => r.id);
        const per = new Map();
        for (const id of muslim) {
            for (const province of EUNpr.allProvinces(state, id)) {
                const area = String(province.area || '').toUpperCase();
                if (!area) continue;
                const row = per.get(area) || { area, count: 0, realms: [] };
                row.count += 1;
                if (!row.realms.includes(id)) row.realms.push(id);
                per.set(area, row);
            }
        }
        return [...per.values()]
            .filter(r => r.count >= EURulesData.CURIA.CRUSADE_MUSLIM_PROVINCES)
            .sort((a, b) => (b.count - a.count) || a.area.localeCompare(b.area))
            .map(r => ({ area: r.area, count: r.count, realm: r.realms[0] || null }));
    },

    /**
     * Node 3 opens with "Adjacent to Area with 2+ Provinces Owned by Muslim
     * Realms": an Area of the Bot's own land has to touch it, or the page's
     * Question is answered No. Without this the Bot called a Crusade on Crimea
     * from England — a War the page never offers.
     * @returns {typeof EUBotCuria.crusadeAreas extends (...a:any) => infer R ? R : never}
     */
    adjacentCrusadeAreas(state, mat) {
        // The Bot's own land, two ways. Its Towns print an Area; when the map
        // graph is silent about that Area (the Western Europe test map carries nine
        // Areas and no British one) the Town's NAME still resolves to an Area
        // through the boards — East Anglia is a name the map prints, and its
        // neighbours are what `state.adjacency` holds for it.
        const mine = new Set();
        for (const t of mat.towns || []) {
            const byArea = String(t.area || '').toUpperCase();
            if (byArea) mine.add(byArea);
            const byName = t.name ? EUNpr.areaName(t.name) : null;
            if (byName) mine.add(String(byName).toUpperCase());
        }
        const near = new Set();
        for (const area of mine) {
            for (const next of ((state.adjacency && state.adjacency[area]) || [])) {
                near.add(String(next).toUpperCase());
            }
            near.add(area);
        }
        return EUBotCuria.crusadeAreas(state).filter(r => near.has(r.area));
    },

    /**
     * The "Prefer Area where Bot has [Town]" of node 3: the Areas the Bot holds a
     * Town in come first, everything else after, and the printed order inside each
     * group is kept (most Muslim Provinces first, then alphabetical).
     */
    preferOwnTown(state, mat, list) {
        const mine = new Set((mat.towns || [])
            .map(t => String(t.area || t.name || '').toUpperCase()).filter(Boolean));
        const own = list.filter(r => mine.has(r.area));
        return own.length ? own : list;
    },

    /**
     * A Catholic Opponent of the Bot, for the Excommunication of node 5. An
     * Opponent is a Realm at War with the Bot (§9a); with no War there is no
     * Opponent, and the page's own No answers "perform second Action".
     * @returns {string|null}
     */
    catholicOpponent(state, mat) {
        const wars = (state.wars || []).filter(w => w.attacker === mat.id || w.defender === mat.id);
        const foes = wars.map(w => (w.attacker === mat.id ? w.defender : w.attacker));
        const catholic = foes.filter(id => {
            const realm = EUBotCuria.realmOf(id);
            const seated = Object.values(state.mats || {}).find(m => m && m.id === id);
            const faith = String((seated && seated.religion) || (realm && realm.religion1444) || '').toLowerCase();
            return EURulesData.CURIA.CATHOLIC.includes(faith);
        });
        // The page prints no tie-breaker here; alphabetical is p. 3's own rule for
        // "no preference printed".
        return catholic.sort((a, b) => String(a).localeCompare(String(b)))[0] || null;
    },

    /**
     * "In Age I or II, and can use Excommunication to remove an Opponent's
     * [Cardinal]?" — the printed condition of node 2's No arrow.
     */
    canExcommunicate(state, mat, realm) {
        if (!realm) return { ok: false, why: 'нет католического противника' };
        if (!EURulesData.CURIA.AGES.includes(state.turn ? state.turn.age : 0)) {
            return { ok: false, why: 'эпоха не I и не II: отлучения нет' };
        }
        const curia = state.curia || { track: [], roma: null };
        const has = (curia.track || []).filter(x => x === realm).length
            + (curia.roma === realm ? 1 : 0);
        if (!has) return { ok: false, why: 'у противника нет кардинала' };
        const dip = (mat.monarch && mat.monarch.dip) || 0;
        if (dip < EURulesData.CURIA.EXCOMMUNICATE_POWER) {
            return { ok: false, why: 'нужно ' + EURulesData.CURIA.EXCOMMUNICATE_POWER + ' дипломатии' };
        }
        if (state.excommunicated === realm) return { ok: false, why: 'уже отлучён' };
        return { ok: true, why: '' };
    },

    /**
     * One walk of the page. Every answer either names a step of the table or its
     * own printed escape: "Perform second Action on card instead".
     * @returns {{step:string, node:number, page:number, why:string, [k:string]:any}}
     */
    plan(state, seat) {
        const mat = state.mats[seat];
        const PAGE = EURulesData.BOT.PAGE.PAPAL;
        const N = EUBotCuria.N;
        const at = (node, rest) => Object.assign({ node, page: PAGE }, rest);
        if (!mat) return at(N.START, { step: 'end', why: 'у места нет планшета' });
        const second = (node, why) => at(node, { step: 'secondAction', why });

        // 1. "Has Catholic State Religion? Yes → 2. No → Perform second Action."
        if (!EUBotCuria.isCatholic(state, mat)) {
            return second(N.START, 'узел 1: держава не католическая — второе действие карты');
        }
        // A Scenario without the Papal Curia (S1-00) switches both commands off.
        const disabled = EURules.scenarioOf(state)?.rules?.disabled || [];
        if (disabled.includes('cardinal') || disabled.includes('papalAction')) {
            return second(N.START, 'Папская курия отключена правилами сценария — второе действие карты');
        }
        const curia = EUBotCuria.curia(state);

        // 2. "Is uncontested Papal Controller? Yes → Age I or II? Yes → 3 …
        //     No → Is Papal Controller, in Age I or II, and can use Excommunication
        //     to remove an Opponent's [Cardinal]? Yes → 5. No → Place [Cardinal] in
        //     the #1 slot … → END TURN."
        if (curia.controller === mat.id && curia.uncontested) {
            if (!curia.actsInAge) {
                return second(N.SECOND, 'узел 2: эпоха не I и не II — второе действие карты');
            }
            // 3. "Adjacent to Area with 2+ Provinces Owned by Muslim Realms, and no
            //     active Excom./Crusade? Yes → Place Crusade token and a [Claim] …
            //     → MILITARY: … skip directly to Declare War step."
            const noActive = !(state.curia && state.curia.crusade)
                && !state.excommunicated;
            const areas = EUBotCuria.adjacentCrusadeAreas(state, mat);
            const pool = EUBotCuria.preferOwnTown(state, mat, areas);
            if (noActive && pool.length) {
                const pick = pool[0];
                return at(N.CRUSADE, { step: 'crusade', area: pick.area, realm: pick.realm,
                    muslimProvinces: pick.count,
                    why: 'узел 3: в ' + pick.area + ' ' + pick.count + ' провинции мусульман — крестовый поход' });
            }
            // 4. "Any Catholic Opponents and no active Excom./Crusade? Yes → 5.
            //     No → Perform second Action on card instead."
            const foe = EUBotCuria.catholicOpponent(state, mat);
            const can = EUBotCuria.canExcommunicate(state, mat, foe);
            if (noActive && can.ok) {
                return at(N.CRUSADE, { step: 'excommunicate', realm: foe,
                    why: 'узел 4 + 5: католический противник ' + foe + ' — отлучение' });
            }
            return second(N.CRUSADE, 'узел 4: католических противников нет — второе действие карты');
        }
        if (curia.controller === mat.id) {
            // "Is Papal Controller, in Age I or II, and can use Excommunication …?"
            const foe = EUBotCuria.catholicOpponent(state, mat);
            const can = EUBotCuria.canExcommunicate(state, mat, foe);
            if (can.ok) {
                return at(N.EXCOMMUNICATE, { step: 'excommunicate', realm: foe,
                    why: 'узел 2: контролёр курии, отлучение противника ' + foe });
            }
            // "No → Place [Cardinal] in the #1 slot of the Papal Curia. (If now Papal
            // Controller: Remove Excommunication on own Realm, if any) → END TURN."
            const mine = (state.curia ? (state.curia.track || []).filter(x => x === mat.id).length : 0)
                + (state.curia && state.curia.roma === mat.id ? 1 : 0);
            if (mine >= EURulesData.CURIA.SLOTS) {
                return at(N.EXCOMMUNICATE, { step: 'end',
                    why: 'узел 2: все кардиналы уже наши, отлучение невозможно — ход кончен' });
            }
            const place = EURules.canPlaceCardinal ? EURules.canPlaceCardinal(state, mat.id) : { ok: true };
            if (!place.ok) return second(N.EXCOMMUNICATE, 'узел 2: кардинала поставить нельзя (' + place.reason + ') — второе действие карты');
            return at(N.EXCOMMUNICATE, { step: 'cardinal',
                why: 'узел 2: отлучение невозможно (' + can.why + ') — кардинал в слот 1' });
        }
        // 2 (No) with no Cardinal of the Bot anywhere: the same "No" of node 2 puts
        // a Cardinal in slot 1 — a Realm that controls no Curia still gets one.
        const place = EURules.canPlaceCardinal ? EURules.canPlaceCardinal(state, mat.id) : { ok: true };
        if (!place.ok) return second(N.SECOND, 'узел 2: кардинала поставить нельзя (' + place.reason + ') — второе действие карты');
        return at(N.SECOND, { step: 'cardinal',
            why: 'узел 2: не контролёр курии — кардинал в слот 1' });
    },
};
