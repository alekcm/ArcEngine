// EUView.js — what one seat is allowed to see.
//
// The server never sends the state itself. It sends view(state, seat): a fresh
// object built by an allowlist. Anything not mentioned here cannot leak, and a
// new state field without a decision here is a bug that tests/eu-guard.test.mjs
// reports (each field of EUState.SHAPE must be handled or explicitly 'hidden').
//
// The client is dumb on purpose: it draws this object. If a screen needs a
// number, the number appears HERE — screens never recompute rules.
/** @satisfies {Record<string, any>} */
const EUView = {
    /**
     * State fields nobody outside the server needs.
     * 'secret' fields (RNG, decks) stay in the process; 'seat' fields are sliced.
     */
    HIDDEN: [
        'procedureQueue', 'alliedReturnQueue', 'ideaEffectQueue', 'hreElectionQueue', 'scenarioTriggers','v', 'seed', 'rng', 'decks', 'cardSeq', 'battleSeq', 'warSeq', 'tradeSeq', 'eventPicked', 'eventTouched', 'pendingWar'],

    /** Approximate calendar for the HUD, not the year that selects geography.
     * The printed clock counts rounds. Interpolate their starts within each age,
     * anchoring a late-start scenario at its own first round and printed year. */
    calendarYear(turn, sc, boardYear) {
        const starts = [0, 1444, 1517, 1618, 1721, 1822];
        const start = sc?.startYear || boardYear, firstAge = sc?.startAge || (start >= 1618 ? 3 : 1);
        if (!turn?.age || turn.age < firstAge) return start;
        if (turn.age > 4) return 1821;
        const first = turn.age === firstAge, from = first ? start : starts[turn.age];
        const firstRound = first ? sc?.rules?.firstRound || 1 : 1;
        const rounds = sc?.rules?.roundsPerAge || EURulesData.ROUND.ROUNDS_PER_AGE;
        return from + Math.floor((starts[turn.age+1]-from) * Math.max(0,(turn.round || 1)-firstRound) / Math.max(1,rounds-firstRound+1));
    },

    /** Public, currently applicable NPR +1 Manpower markers by Province. */
    nprManpowerTokens(state) {
        if (state.phase !== 'play') return {};
        const occupiedByPlayers = new Set(Object.values(state.mats || {}).flatMap(m => [...(m?.towns || []), ...(m?.vassals || [])].map(t => t.name)));
        const names = new Set(Object.keys(state.nprManpower || {}));
        // Compatibility with saves made before whole-Area setup tokens were materialized.
        const sc = typeof EURules !== 'undefined' && EURules.scenarioOf ? EURules.scenarioOf(state) : null;
        for (const raw of sc?.opening?.extraNpr || []) if (/^each Province in /i.test(raw)) {
            const area = EUGeography.area(raw.replace(/^each Province in /i, ''), state);
            for (const p of area?.provinces || []) names.add(typeof p === 'string' ? p : p.name);
        }
        const out = {};
        for (const name of names) {
            if (occupiedByPlayers.has(name)) continue;
            const count = typeof EUNpr !== 'undefined' ? EUNpr.extraManpower(state, name) : Number(state.nprManpower?.[name]) || 0;
            if (count > 0) out[name] = count;
        }
        return out;
    },

    /** Commands each role may send. EU_RULES checks roles; this is the menu the client shows. */
    ACTIONS: {
        // The Scenario's lobby, before any Command is a Turn: which DNPRs start,
        // whether the printed variant is played, and who sits in every seat.
        host: ['setName', 'setScenario', 'pickRealm', 'dropRealm', 'setReady', 'pickMissions', 'confirmMissions', 'pickProvinces', 'pickSetupPower', 'start', 'say', 'undo',
            'electEmperor', 'nprEmperor', 'leaveHre', 'rejoinHre',
            'setDnprs', 'setVariant', 'setVariants', 'setOptionalRules', 'setSeventh', 'seatRoster',
            'cutCosts', 'takeLoan', 'repayLoan', 'collect', 'setAutoIncome', 'nextPhase',
            'pass', 'takeEvent', 'answerEvent', 'activatePowerStruggle',
            'drawCards', 'keepCard', 'playCard', 'useDisplay', 'discardCard',
            'recruit', 'disband', 'refreshManpower', 'move', 'finishArmyMoves', 'naval', 'fight', 'retreat',
            'influence', 'fabricateClaims', 'explore', 'colonize', 'royalMarriage', 'alliance', 'diplomacy', 'withdrawDiplomacy', 'forgeAlliance', 'declareWar', 'surrender', 'peace', 'peacePass', 'callToArms', 'ctaAnswer', 'subjugate',
            'research', 'swapIdea', 'changeFocus', 'increaseStability', 'cutTies',
            'scoreMission', 'swapMission', 'finishMissionChoice', 'coreToken', 'trade', 'tradePay',
            'appoint', 'fireCharacter', 'siege', 'suppressUnrest', 'unrest', 'rollRebels', 'peaceStep', 'rebelSiege', 'placeRebels',
            'imperialAuthority', 'raiseAuthority', 'cardinal',
            'warOnNpr', 'defendNpr', 'defendNprSea', 'nprInvade',
            'convertArea', 'stateReligion', 'papalAction', 'scorePrestige', 'seatCuria',
            'retire', 'botSeat', 'botTurn', 'botTurnAll', 'botEvent', 'botCard', 'botScore', 'botSiege',
            'botDefend', 'botAction', 'botPass', 'botClaim', 'botRecruit', 'botMarch', 'botEndChart', 'botDeclareWar',
            'botNaval', 'botInfluence', 'botAnnex', 'botAlliance', 'botMarriage', 'botCovert',
            'botSpendInfluence', 'botMilestone', 'botRaid', 'botCleanseHeresy', 'botExplore', 'botClearUnrest', 'botCore',
            'botConvert', 'botStateReligion', 'botFocus', 'botScoreFocus', 'botResearch', 'botSpy', 'cardinal', 'papalAction',
            'replaceDeadPaper', 'shiaDevelop'],
        player: ['setName', 'pickRealm', 'dropRealm', 'setReady', 'pickMissions', 'confirmMissions', 'pickProvinces', 'pickSetupPower', 'say',
            'leaveHre', 'rejoinHre',
            'cutCosts', 'takeLoan', 'repayLoan', 'collect', 'setAutoIncome', 'nextPhase',
            'pass', 'takeEvent', 'answerEvent',
            'drawCards', 'keepCard', 'playCard', 'useDisplay', 'discardCard',
            'recruit', 'disband', 'refreshManpower', 'move', 'finishArmyMoves', 'naval', 'fight', 'retreat',
            'influence', 'fabricateClaims', 'explore', 'colonize', 'royalMarriage', 'alliance', 'diplomacy', 'withdrawDiplomacy', 'forgeAlliance', 'declareWar', 'surrender', 'peace', 'peacePass', 'callToArms', 'ctaAnswer', 'subjugate',
            'research', 'swapIdea', 'changeFocus', 'increaseStability', 'cutTies',
            'scoreMission', 'swapMission', 'finishMissionChoice', 'coreToken', 'trade', 'tradePay',
            'appoint', 'fireCharacter', 'siege', 'suppressUnrest', 'unrest', 'rollRebels', 'peaceStep', 'rebelSiege', 'placeRebels',
            'imperialAuthority', 'raiseAuthority', 'cardinal',
            'warOnNpr', 'defendNpr', 'defendNprSea', 'nprInvade',
            'convertArea', 'stateReligion', 'papalAction', 'scorePrestige', 'seatCuria',
            'retire', 'botEvent', 'botCard', 'botScore', 'botSiege',
            'botDefend', 'botAction', 'botPass', 'botClaim', 'botRecruit', 'botMarch', 'botEndChart', 'botDeclareWar',
            'botNaval', 'botInfluence', 'botAnnex', 'botAlliance', 'botMarriage', 'botCovert',
            'botSpendInfluence', 'botMilestone', 'botRaid', 'botCleanseHeresy', 'botExplore', 'botClearUnrest', 'botCore',
            'botConvert', 'botStateReligion', 'botFocus', 'botScoreFocus', 'botResearch', 'botSpy', 'cardinal', 'papalAction',
            'replaceDeadPaper', 'shiaDevelop'],
        spectator: [],
    },

    /**
     * Build the view for one seat (-1 — an observer).
     * @param {any} state
     * @param {number} seat
     */
    build(state, seat, preview = false) {
        // §3 Age III identities: from the third Age — or from the start on a
        // 1618-side Scenario — names and shields read the 1618 side.
        if (typeof EUPresentation !== 'undefined' && EUPresentation.setSide1618) {
            const y1618 = typeof EURulesData !== 'undefined' ? EURulesData.SETUP.SIDE_1618 : 1618;
            EUPresentation.setSide1618(EUGeography.year(state) === y1618 || (state.turn && state.turn.age >= 3));
        }
        const me = EUState.seatOf(state, seat);
        const role = EURules.roleOf(state, seat);
        // Seat -1 is the observer: it has no hand, only the counts of the table.
        const own = seat >= 0;
        // One pass serves both fields: moveOptions fills the blocked list in the
        // same run it collects the legal targets — moveBlocked IS that list.
        const movementBlocked = [];
        const movement = EURules.moveOptions(state, seat, movementBlocked);
        // warVictory is a pure read of the State and one War: one answer per
        // War serves the peace panel, the war panel and every Term alike.
        const victories = new Map();
        const victoryOf = w => {
            if (!victories.has(w)) victories.set(w, EURules.warVictory(state, w));
            return victories.get(w);
        };
        // Setup tokens (including older saves) name the Province, not always its
        // Realm. Give the UI the subject's identity without changing siege ownership.
        const bookOwners = EU_DATA['holdings' + EUGeography.year(state)]?.provinces || {};
        const subjects = new Map();
        for (const mat of Object.values(state.mats || {})) for (const v of mat.vassals || []) {
            // In 1618 Denmark's flag is printed on Holstein, but 008-2
            // explicitly places a vassal there. Use the same-named subject
            // only when the realm aid also confirms this very overlord.
            const subject = bookOwners[v.name] === mat.id && !v.realm
                ? EU_DATA.realms.realms.find(r => r.name === v.name && r['overlordId' + EUGeography.year(state)] === mat.id) : null;
            const realm = v.realm || subject?.id || bookOwners[v.name];
            subjects.set(v.name, realm && realm !== mat.id ? realm : null);
        }
        const boardProvinces = EUSiege.provinces(state);
        const result = {
            seq: state.seq,
            phase: state.phase,
            opts: { maxSeats: state.opts.maxSeats, scenario: state.opts.scenario || '', startYear: EUGeography.year(state),
                variants: (state.opts.variants || []).slice(),
                optionalRules: (state.opts.optionalRules || []).slice() },
            // The starting Missions this seat chooses from before the start (S2-01):
            // only the owner sees the candidates and the picks made so far.
            missionChoice: own ? EURules.missionChoiceOf(state, seat) : null,
            provinceChoice: own ? EURules.provinceChoiceOf(state, seat) : null,
            setupPower: own ? EURules.setupPowerOf(state, seat) : null,
            seats: state.seats.map(s => ({
                seat: s.seat,
                name: s.name,
                realm: s.realm,
                ready: s.ready,
                host: s.host,
                connected: s.connected,
                you: s.seat === seat,
            })),
            realms: Object.keys(state.realms),
            // Every mat is public on a real table: ducats, towns and units are
            // printed tokens. Hidden information arrives with the card hand (V2).
            mats: Object.fromEntries(Object.entries(state.mats || {}).map(([key, mat]) => {
                const { missions, missionsAside, botDeck, ...publicMat } = mat;
                return [key, { ...publicMat, vassals: (mat.vassals || []).map(v =>
                    !v.realm && subjects.get(v.name) ? { ...v, realm: subjects.get(v.name) } : v), missionCount: (missions || []).length,
                    ...(Number(key) === seat ? { missions: missions || [] } : {}) }];
            })),
            // §13: the Unrest the table has laid on the Towns of Realms without a mat
            // — `{ bohemia: ['Praha', …] }`, read from the same list the rules write.
            nprUnrest: state.nprUnrest,
            dnprLand: state.dnprLand || {},
            dnprAssignments: { ...state.dnpr }, // Event-created realms also exist on tables without a scenario sheet.
            nprHoldings: state.nprHoldings || {},
            nprOverlords: state.nprOverlords || {},
            scenarioReplacements: state.scenarioReplacements || {},
            nprManpower: this.nprManpowerTokens(state),
            nprAllies: state.nprAllies || {},
            annexed: state.annexed || {},
            revolution: state.revolution || {},
            illHealthAreas: state.illHealthAreas || [],
            hreReligionLog: state.hreReligionLog || [],
            hreSweep: state.hreSweep || [],
            resolvedEvents: state.resolvedEvents || [],
            hre: { left: state.hreLeft || {}, religion: state.hreReligion || null,
                extraElectorAreas: (state.extraElectorAreas || []).slice() },
            powerStruggles: { active: (state.powerStruggles?.active || []).slice(),
                upcoming: state.powerStruggles?.upcoming || null,
                automation: Object.fromEntries([...new Set([...(state.powerStruggles?.active || []), state.powerStruggles?.upcoming].filter(Boolean))]
                    .map(id => [id, EURules.powerStruggleStatus(state, id)])) },
            battleground: (state.battleground || []).slice(),
            battlegroundProvinces: (state.battlegroundProvinces || []).slice(),
            pending: state.pending,
            round: state.round.slice(-3),
            // The Action Phase panel asks EUView, never EURules, for the turn clock.
            turn: state.turn,
            displayYear: this.calendarYear(state.turn, EURules.tableScenario(state), EUGeography.year(state)),
            action: EURules.actionInfo(state),
            // Income is a per-seat choice in phase 4. The HUD may show the button
            // as spent only from the authoritative Round ledger, never locally.
            income: { budget: own ? EURules.incomePreview(state, seat) : null, power: own && state.mats[seat] && !state.mats[seat].bot ? EURules.incomePowerPreview(state, seat) : null, collected: state.round.some(r => r.age === state.turn.age
                && r.round === state.turn.round && r.seat === seat) },
            // A hand is a private field: only its owner sees it — and what the
            // owner needs is the printed face plus whether it is paid, not the
            // instance id alone.
            hand: !own ? null
                : (state.hands[seat] || []).map(c => {
                    const face = EUPlayers.card(c.id);
                    const price = EURules.actionCardPrice(state.mats[seat] || {}, face);
                    return { instance: c.instance, id: c.id, paid: !!c.paid,
                        title: face ? face.title : c.id, deck: face ? face.deck : null,
                        type: face ? face.type : '', text: face ? face.text : [], uses: face ? face.uses : null,
                        character: face ? face.character : null, price, canPlay: EURules.canPlayCard(state, seat, c), play: EURules.cardDecisions(state, seat, face) };
                }),
            // Public counts only: how many cards each Realm holds, never which.
            hands: Object.fromEntries(Object.entries(state.hands || {}).map(([s, h]) => [s, h.length])),
            // The printed piles sit on the table, so their SIZES are public. The
            // cards and their order are not: this is a count, never the deck.
            piles: Object.fromEntries(Object.entries(state.decks || {}).map(([k, d]) =>
                [k, { draw: d.draw.length, discard: d.discard.length }])),
            // Sieges (§9.8): every Province of the table by Area, with who Owns it
            // and who Occupies it now, plus the Armies that could besiege. The
            // numbers (Strength, the price) come from EUSiege, never from here.
            // Peace (§10): the Terms of the table, which of them this seat may
            // enforce now, and what the Enemy holds of mine. `peaceCheck` is the
            // rule itself, so the panel and the command cannot disagree.
            peace: (() => {
                const mat = state.mats[seat] || {};
                const wars = (state.wars || []).filter(w => !w.ended && (w.attacker === mat.id || w.defender === mat.id));
                const inPeace = state.turn.phase === 'peace', inD = inPeace && (!state.turn.step || state.turn.step === 'D');
                const resolution = inPeace ? EURules.peaceResolution(state) : null;
                const available = inD && !state.contentEvent && resolution.seat === seat && !mat.bot;
                const stepName = ({A:'Снятие поводов для войны и перемирий', B:'Вторжения малых держав', C:'Осады и движение повстанцев', D:'Заключение мира', E:'Потери престижа', F:'Междуцарствие', G:'Религиозные разногласия', H:'Добавление и снятие беспорядков', I:'Бросок кубиков повстанцев'})[state.turn.step || 'D'];
                const phaseCommand = inPeace && !(state.turn.step === 'I' && state.peace?.I) ? 'peaceStep' : 'nextPhase';
                const hostCanStep = inPeace && !state.contentEvent && (!inD || resolution.complete || ['automatic', 'aftermath'].includes(resolution.stage)
                    || state.mats[resolution.seat]?.bot || !resolution.initialized);
                return {
                    available, resolution, stepName: inPeace ? stepName : null, step: inPeace ? state.turn.step || 'D' : null,
                    canPass: available && resolution.canPass,
                    canStep: role === 'host' && hostCanStep, phaseCommand,
                    stepLabel: inPeace && state.contentEvent ? 'Ожидаем решение'
                        : inPeace && !inD ? phaseCommand==='nextPhase'?'К доходу':stepName
                        : resolution?.stage === 'aftermath' ? 'Возврат войск после мира'
                        : resolution?.stage === 'automatic' ? 'Автоматический белый мир'
                        : !resolution?.complete && state.mats[resolution?.seat]?.bot ? 'Мир: шаг бота'
                            : inD ? resolution?.complete ? 'Мир завершён · далее' : 'Решения о мире'
                                : phaseCommand === 'nextPhase' ? 'К доходу' : 'Шаг ' + (state.turn.step || 'D'),
                    wars: wars.map(w => {
                        const enemy = w.attacker === mat.id ? w.defender : w.attacker;
                        const victory = victoryOf(w);
                        const opponent = Object.values(state.mats).find(m => m.id === enemy);
                        return {
                            enemy, name: EUNpr.realmById(enemy)?.name || enemy,
                            attacker: w.attacker,
                            canSurrender: !!opponent && !mat.bot && !w.surrendered && !state.contentEvent && (['draw', 'action'].includes(state.turn.phase) || inD),
                            mandatory: victory.winner === mat.id && (victory.kind === 'total' || !!w.surrendered),
                            victory: victory.winner === mat.id ? victory.kind : victory.winner ? 'loser' : 'inconclusive',
                            winner: victory.winner,
                            negotiations: available ? EURules.negotiatedPeaceOptions(state,w,seat) : [],
                            terms: Object.entries(EURules.PEACE_TERMS).filter(([id]) => id !== 'humiliation' || !!opponent).map(([id, def]) => {
                                // Only the resolution seat ever reads the verdict: the
                                // other seats' panels used to run a full peace check
                                // (and a war victory) for every Term, every seat.
                                const check = available ? EURules.peaceCheck(state, w, mat.id, id) : null;
                                const offer = id === 'white' && opponent && !opponent.bot && victory.winner !== mat.id;
                                const pastNegotiations = (inPeace && 'EFGHI'.includes(state.turn.step)) || ['income','cleanup'].includes(state.turn.phase);
                                const why = !inD ? pastNegotiations
                                    ? 'Переговоры этого раунда закончились. Дождитесь фазы «Мир и повстанцы» следующего раунда.'
                                    : 'После фазы действий дождитесь переговоров: сначала разыгрываются вторжения и действия повстанцев.'
                                    : state.contentEvent ? 'Завершите текущее решение.' : !available ? resolution.why || 'Дождитесь своей очереди на переговорах.' : check.reason || '';
                                let hint = def.hint, unlock = def.unlock;
                                if (id === 'succession') hint += !opponent ? ' Можно разместить 4 влияния в столичной области.'
                                    : !opponent.bot ? ' Можно выбрать побеждённой державе нового правителя из сброса.' : '';
                                if (id === 'white' && offer) unlock += ' Для предложения без вашей победы нужно согласие противника.';
                                if (id === 'annexation' && !opponent) {
                                    const left = EUSiege.realmProvinces(state, enemy, boardProvinces).filter(p => p.occupiedBy?.realm !== mat.id).length;
                                    unlock = 'Займите все провинции малой державы, включая зависимые земли. Осталось занять: '+left+'.';
                                }
                                if (def.victory === 'partial' && victory.winner !== mat.id) unlock += opponent && !opponent.bot
                                    ? ' Для частичной победы нужен хотя бы один сухопутный отряд и перевес по отрядам не менее 2:1.'
                                    : ' Для частичной победы выставьте больше сухопутных отрядов, чем у противника и повстанцев в ваших областях вместе.';
                                return {id, title:offer ? 'Предложить белый мир' : def.title, hint, unlock, why,
                                    help:[hint, 'Как получить: '+unlock, why && 'Сейчас: '+why].filter(Boolean).join('\n'), ok:available && !!check?.ok};
                            }),
                        };
                    }),
                };
            })(),
            // Events (§16.2): the row dealt for this Round, the Ducats piled on
            // each card, and whether this seat still owes its Event Action.
            events: (() => {
                const mat = state.mats[seat] || {}, row = EURules.eventRow(state);
                // The player about to take a card sees which option §16.3 rules out.
                if (state.phase === 'play' && state.turn.phase === 'action' && state.turn.seat === seat && !mat.bot && !mat.hasPassed && !state.contentEvent) {
                    for (const card of row.cards) if (card.id && !card.collective) for (const o of card.options) {
                        const why = EURules.eventOptionBlocked(state, card.id, o.key, seat);
                        if (why) o.blocked = why;
                    }
                }
                return {
                    ...row,
                    played: roundEventHistory(state),
                    taken: mat.eventsTaken || 0,
                    perRound: EURules.eventsNeeded(state),
                    clue: EURulesData.EVENT,
                };
            })(),
            suppression: own ? EURules.suppression(state, seat) : null,
            sieges: (() => {
                const mat = state.mats[seat] || {};
                const rows = boardProvinces;
                const areas = [...new Set(rows.map(p => p.area).filter(Boolean))].sort();
                return {
                    provinces: rows.map(p => ({ name: p.name, area: p.area, owner: p.owner,
                        npr: p.npr || null,
                        ...(p.kind === 'vassal' ? { vassal: true, vassalRealm: subjects.get(p.name) || null } : {}),
                        size: p.size, capital: p.capital,
                        occupiedBy: p.occupiedBy ? p.occupiedBy.realm : null,
                        ...(p.occupiedBy ? { occupationUnrest: state.mats[p.occupiedBy.seat]?.occupied?.find(t => t.name === p.name)?.unrest !== false } : {}),
                        occupiedByMe: !!(p.occupiedBy && p.occupiedBy.realm === mat.id),
                        mine: p.owner === mat.id })),
                    areas,
                    // Every Army of the table, not only mine: the panel asks "can I
                    // besiege from this Area", and the answer must name my Units
                    // with the same numbers the command would charge.
                    armies: Object.entries(state.mats || {}).flatMap(([key, m]) => (m.armies || [])
                        .filter(a => a.onMap !== false && (a.units || []).some(u => EURulesData.ARMY.LAND.includes(u.type)))
                        .map(a => ({ where: a.where, seat: Number(key), mine: Number(key) === seat,
                            realm: m.id,
                            // The composition the board shows on the standard:
                            // the Units by kind and the General's banner dice.
                            units: Object.fromEntries(EURulesData.ARMY.LAND.map(type => [type,
                                (a.units || []).filter(u => u.type === type).reduce((n, u) => n + (u.count || 0), 0)])),
                            leader: EURules.leaderBanner(m, a.where, false),
                            strength: EUSiege.strength(a),
                            power: EUSiege.powerFor((a.units || [])
                                .filter(u => EURulesData.ARMY.LAND.includes(u.type))
                                .reduce((n, u) => n + (u.count || 0), 0)),
                            // The Siege window's choices: which Provinces of this
                            // Area that Realm may siege right now (§9.8), with the
                            // printed Tax Value of each and the Island refusal.
                            targets: EURules.siegeTargets(state, m, a.where, rows).map(p => ({ name: p.name,
                                tax: EUSiege.taxValue(p), size: p.size, capital: !!p.capital,
                                blocked: p.blocked || null })) }))),
                    strengthOf: EURulesData.SIEGE.STRENGTH,
                    actionPower: EURulesData.SIEGE.ACTION_POWER,
                };
            })(),
            // Non-Player Realms at War (V18, §13.4): who has no seat at the table
            // but owns land next to mine, and how many Units would meet my Army
            // there. Every number comes from EUNpr and EURulesData.NPR.
            npr: (() => {
                const mat = state.mats[seat] || {};
                const enemies = EUNpr.enemiesOf(state, mat.id);
                const mine = (mat.armies || []).filter(a => a.onMap !== false).map(a => a.where);
                // One Province table for every defender question: the occupied
                // callback below used to rebuild all Province rows per Enemy×Area.
                const provinceRows = enemies.length && mine.length ? EUSiege.provinces(state) : null;
                const rows = enemies.map(id => ({
                    id,
                    name: (EUNpr.realmById(id) || {}).name || id,
                    strength: EUNpr.strength(state, id),
                    areas: EUNpr.areaNames(state, id),
                    provinces: EUNpr.provinces(state, id).length,
                    defence: mine.map(where => ({ where, ...(() => {
                        const realm = EUNpr.realmById(id) || {};
                        const ally = Object.values(state.mats).some(m => (m.activeAllies || []).some(a => (a.realm || a) === id));
                        const d = EUNpr.defenders(state, id, where, {
                            ally, occupied: name => (provinceRows || EUSiege.provinces(state))
                                .some(p => String(p.name).toLowerCase() === String(name).toLowerCase() && p.occupiedBy),
                        });
                        return { units: d.units, mc: d.mc, ally: d.ally,
                            capitalArea: EUGeography.capitalArea(realm, state) === EUGeography.areaName(where, state) };
                    })() })),
                }));
                // The NPRs a PR may still declare War on: every other Realm without
                // a seat that has Provinces on the map.
                const seats = new Set(Object.values(state.mats || {}).filter(Boolean).map(m => m.id));
                // One read context for the whole NPR list: areaNames rebuilt
                // every Realm's Province rows per row of this filter.
                const othersRead = EUNpr.liveContext(state);
                // The city inspector needs the local levy even at peace and far from a
                // marching army. Only nearby areas belong in the declaration dialog.
                const frontier = new Set((mat.armies || []).filter(a=>a.onMap!==false && a.units.some(u=>u.count>0 && EURulesData.ARMY.LAND.includes(u.type)))
                    .flatMap(a=>[a.where,...(state.adjacency[a.where]||[])]));
                const frontierDefence = {}, localDefence = {};
                const others = EUNpr.realms(state)
                    .filter(r => !seats.has(r.id))
                    .filter(r => {
                        const areas = EUNpr.areaNames(state,r.id,othersRead);
                        const near = areas.filter(a=>frontier.has(a));
                        if (!preview && areas.length && mat.id && state.phase === 'play') {
                            const projected = enemies.includes(r.id) ? state : {...state,wars:[...state.wars,{attacker:mat.id,defender:r.id}]};
                            const holdings = EUNpr.allProvinces(projected, r.id);
                            localDefence[r.id] = [...new Set(holdings.map(p => p.area))].map(area => {
                                const {units, ally, contributions} = nprDefence(projected,r.id,area,holdings);
                                return {area, units, ally, contributions};
                            });
                            if (near.length && !enemies.includes(r.id)) frontierDefence[r.id] = localDefence[r.id].filter(f => frontier.has(f.area)).map(({area,units}) => ({area,units}));
                        }
                        return areas.length;
                    })
                    .map(r => ({ id: r.id, name: r.name.replace('*', ''), tax: Number(r.tax1444) || 0 }))
                    .sort((a, b) => a.name.localeCompare(b.name));
                // Настоящие малые державы — у них есть печатная setup-карта
                // сценария (свои провинции); земли карты без setup — просто
                // территории, в ростер они не входят.
                const scOf = (typeof EURules !== 'undefined' && EURules.scenarioOf) ? EURules.scenarioOf(state) : null;
                const year1618 = Number((state.turn && state.turn.year) || 0) >= 1618;
                // В ростере ниже основных держав — только стартовые DNPR
                // сценария (тех, кого его страница печатает, с учётом лобби) и
                // уже активированные событиями 'dnpr-*'. Обычные земли карты
                // без места за столом в ростер не входят.
                const tableSc = (typeof EURules !== 'undefined' && EURules.tableScenario) ? EURules.tableScenario(state) : null;
                const dnprBases = new Set((((tableSc || scOf) || {}).dynamicNprs || []).map(e => e.realm));
                const printedByBase = new Map();
                for (const r of others) {
                    const baseId = String(r.id).startsWith('dnpr-') ? String(r.id).slice(5) : r.id;
                    if (!dnprBases.has(baseId) && !String(r.id).startsWith('dnpr-')) continue;
                    if (!printedByBase.has(baseId) || String(r.id).startsWith('dnpr-')) printedByBase.set(baseId, { id: r.id, name: r.name });
                }
                const printed = [...printedByBase.values()];
                return {
                    enemies: rows, frontierDefence, localDefence,
                    printed,
                    others: others.slice(0, 40),
                    othersTotal: others.length,
                    allyHalf: EURulesData.NPR.ALLY_HALF,
                    invasionUnrest: EURulesData.NPR.INVASION_UNREST,
                    canInvade: state.turn.phase === 'peace',
                    said: 'владения NPR 1444 читаются точной переписью стартовых карт; только провинция, которой в переписи нет, делится по области и налогу — это эвристика, а не карта владельцев',
                };
            })(),
            // §20.2 and §21 (V25): a table that plays without bots says so with
            // its own two numbers, and a Realm whose player left is named in the
            // open — its Towns stay on the map as an NPR, which is a fact, not a
            // gap in this build.
            twoPlayers: (() => {
                const variant = EURules.twoPlayerVariant(state);
                const info = EURules.actionInfo(state);
                return {
                    on: variant,
                    events: variant ? EURulesData.TWO_PLAYERS.EVENT_ACTIONS : EURulesData.TURN.EVENT_PER_ROUND,
                    firstPass: variant ? EURulesData.TWO_PLAYERS.FIRST_PASS_DUCATS : null,
                    extraTurns: variant && info ? info.extraTurns : {},
                    said: variant ? '' : 'обычная партия: событие одно, пас по печатной лестнице',
                };
            })(),
            // The bots of the Solo & Bot booklet (M8): who sits at the table as a
            // bot, its printed difficulty row, its Power for this Round and the
            // cards still in its deck. The chart itself is read from EUBot, so the
            // panel shows what the bot will do next without deciding it.
            bots: (() => {
                const seats = Object.keys(state.bots || {}).map(Number).sort((a, b) => a - b);
                const rows = seats.map(key => {
                    const mat = state.mats[key] || null;
                    const book = (state.bots || {})[key] || {};
                    const sheet = mat ? EUBot.sheet(state, mat) : null;
                    let plan = null;
                    // Planning a bot's next step costs tens of milliseconds in a
                    // late Age, and the panel only reads it while THAT bot's Turn
                    // is on the table: computing it for every bot on every view
                    // kept every command waiting ~300 ms on a full Age IV table.
                    // The chart cursor (chart/chartPage) still shows for all rows.
                    const plansStep = state.phase === 'play' && state.turn.phase === 'action'
                        && !!(state.mats[state.turn.seat] && state.mats[state.turn.seat].bot)
                        && Number(state.turn.seat) === Number(key);
                    // Chart planners advance their cursors when preparing a
                    // command. Rendering a preview must never advance the real
                    // Turn (or its RNG), regardless of how many clients refresh.
                    // No planner reads the journal: do not clone its growing tail.
                    try { plan = plansStep ? EUBot.move(EUState.clone({ ...state, log: [] }), key) : null; } catch { plan = null; }
                    return {
                        seat: key,
                        realm: book.realm || (mat && mat.id) || null,
                        level: (sheet && sheet.level) || book.level || null,
                        power: sheet ? sheet.power : 0,
                        spent: sheet ? sheet.spent : 0,
                        left: sheet ? sheet.power - sheet.spent : 0,
                        focus: sheet ? sheet.focus : null,
                        units: sheet ? sheet.units : null,
                        minPower: sheet ? sheet.minPower : null,
                        deck: mat ? (mat.botDeck || []).length : 0,
                        // The chart a card opened stays on the mat until its own
                        // END TURN, so the panel can say which page is being walked.
                        chart: mat ? (mat.botChart || null) : null,
                        chartPage: mat && mat.botChart ? EUBot.chartPage(mat.botChart) : null,
                        claims: mat ? (mat.claims || []).slice() : [],
                        // The Realm's own deck: the booklet's 24 minus the four its
                        // board removes in this Age. The panel names the four, so a
                        // player can see why the pile is 20 and not 24.
                        deckSize: EUBot.deckFor(mat && mat.id, state.turn && state.turn.age).deck.length,
                        deckRemoved: mat ? (mat.botRemoved || []).slice() : [],
                        next: plan ? { action: plan.action, why: plan.why } : null,
                        mine: key === seat,
                    };
                });
                const levels = EUBot.levels().map(l => ({ level: l.level, power: l.power,
                    focus: l.focus, minPower: l.minPower, units: l.units }));
                return {
                    on: seats.length > 0,
                    rows,
                    levels,
                    facts: EUBot.facts(),
                    passPower: { first: EURulesData.BOT.PASS_FIRST, second: EURulesData.BOT.PASS_SECOND },
                    defendPower: EURulesData.BOT.DEFEND_POWER,
                    minManpower: EURulesData.BOT.MIN_MANPOWER,
                    actions: EURulesData.BOT.ACTIONS.slice(),
                    // Why a step is skipped, in the booklet's terms: a chart not yet
                    // ported is one answer, a missing piece of data is another.
                    later: EUBot.CHART_LATER,
                    limits: EUBot.NOT_IN_BUILD,
                    defaultLevel: EURulesData.BOT.DEFAULT_LEVEL,
                    canSeat: state.phase === 'lobby',
                    canStep: state.phase === 'play' && state.turn.phase === 'action' && !state.contentEvent
                        && !!state.mats[state.turn.seat] && !!state.mats[state.turn.seat].bot,
                    said: seats.length ? '' : 'за столом нет ботов: их сажают в лобби',
                };
            })(),
            // The Scenario's lobby (S2-01 prints all three): what its page offers and
            // what this table chose. Everything here is the page's own text, so a
            // player who has the book in hand can check it word for word.
            // The page a table may play. A lobby with no Scenario named shows the
            // list, because nothing else can be chosen until one is: seats, board
            // side, Event decks and Mission picks all come from the Scenario page.
            scenarioPicker: (() => {
                if (state.phase !== 'lobby') return null;
                const list = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios
                    ? EU_DATA.scenarios.scenarios : []) || [];
                if (!list.length) return null;
                return {
                    current: (state.opts && state.opts.scenario) || '',
                    // Only the host sets the Scenario: everyone else just reads it.
                    canChoose: EURules.roleOf(state, seat) === 'host',
                    options: list.map(s2 => ({ id: s2.id, title: s2.title,
                        players: s2.players || (s2.realms || []).length }))
                        .sort((a, b) => String(a.id).localeCompare(String(b.id))),
                };
            })(),
            scenarioLobby: (() => {
                const sc = typeof EURules !== 'undefined' && EURules.tableScenario
                    ? EURules.tableScenario(state) : null;
                if (!sc) return null;
                const opts = state.opts || {};
                const chosen = new Map(((opts.dnprs) || []).map(r => [r.realm, r.colour]));
                const printed = (sc.dynamicNprs || []).map(r => ({ realm: r.realm, colour: r.colour }));
                const dnprActive = {};
                for (const r of printed) if (r.colour && r.realm) dnprActive[r.colour] = r.realm;
                for (const [colour, realm] of Object.entries(state.dnpr || {})) {
                    const base = String(realm).startsWith('dnpr-') ? String(realm).slice(5) : realm;
                    dnprActive[colour] = ((EU_DATA.realms && EU_DATA.realms.realms) || []).some(x => x.id === base) ? base : realm;
                }
                return {
                    id: sc.id,
                    title: sc.title,
                    offLimitsAreas: (sc.offLimitsAreas || []).slice(),
                    offLimitsSeas: (sc.offLimitsSeas || []).slice(),
                    // A replaced board (the HRE & Italy map) — the 3D client
                    // frames the first play view on its open theatre.
                    board: (sc.rules && sc.rules.board) || null,
                    firstPlayer: sc.firstPlayer || null,
                    startYear: sc.startYear || EUGeography.year(state),
                    canChoose: state.phase === 'lobby' && EURules.roleOf(state, seat) === 'host',
                    // "we suggest using ›Denmark (pink), ›Portugal (green), and
                    // ›Mamluks (orange)" — the suggested set, and the chosen one.
                    dnprs: { printed, active: dnprActive,
                        byColour: Object.fromEntries(Object.entries(dnprActive).map(([colour, realm]) => [colour,
                            [...new Set([...printed.filter(d => d.colour === colour).map(d => d.realm), realm])]])), chosen: [...chosen].map(([realm, colour]) => ({ realm, colour })),
                        on: !!(opts.dnprs && opts.dnprs.length) },
                    // Optional Rules из книг (OR8–OR15; S4-05 печатает OR17–OR19):
                    // напечатанные сценарием и выбор хоста из лобби.
                    optionalRules: (() => {
                        const page = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios ? EU_DATA.scenarios.scenarios : []).find(s2 => s2.id === sc.id);
                        const printedRules = ((page && page.rules && page.rules.optionalRules) || []).slice();
                        return { codes: ((typeof EURules !== 'undefined' && EURules.OPTIONAL_RULE_CODES) || []).slice(),
                            printed: printedRules,
                            active: Array.isArray(opts.optionalRules) ? opts.optionalRules.slice() : printedRules.slice() };
                    })(),
                    // "You can replace ›Austria with ›Muscovy, using Setup Card 005-1":
                    // read from the PAGE (not the table's copy), so the offer stands
                    // even while the choice is still off.
                    variant: (() => {
                        const page = (typeof EURules !== 'undefined' && EURules.scenarioOf)
                            ? EURules.scenarioOf(state) : null;
                        const v = page && page.variant;
                        if (!v) return null;
                        return { offered: true, on: opts.variant === true, title: v.title || null,
                            replaces: v.replaces || null, with: v.with || null, card: v.card || null,
                            swaps: (v.eventSwaps || []).slice() };
                    })(),
                    // DD p. 23 "7-Player Variants": the page's offers and the host's choice.
                    seventh: (() => {
                        const page = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios ? EU_DATA.scenarios.scenarios : []).find(s2 => s2.id === sc.id);
                        const options = (page?.variants || []).filter(v => v.seventh);
                        if (!options.length) return null;
                        return { offered: true, chosen: opts.seventh || null, noMissions: options.some(v => v.rules?.noMissions),
                            options: options.map(v => { const o = v.add?.[0] || {}; return { realm: v.seventh, colour: o.colour || null, order: o.order || null, cardinal: o.cardinal || null, card: o.card || null }; }) };
                    })(),
                    // Every printed variant of the page ("3-Player Variant", "Flavor
                    // Pack …"), which are on, and the printed prose the host applies by hand.
                    variants: (() => {
                        const page = (typeof EU_DATA !== 'undefined' && EU_DATA.scenarios ? EU_DATA.scenarios.scenarios : []).find(s2 => s2.id === sc.id);
                        const on = new Set(sc.picked || []);
                        return (page?.variants || []).map(v => ({ id: v.id, title: v.title, group: v.group || null, requires: v.requires || null,
                            manual: !!v.manual, on: on.has(v.id), seventh: v.seventh || null,
                            adds: (v.add || []).map(a => a.realm), removes: (v.remove || []).concat((v.replace || []).map(r => r.out)),
                            notes: (v.notes || []).slice() }));
                    })(),
                    notes: (sc.notes || []).slice(),
                    rounds: sc.rounds || null,
                    // Who plays whom: the printed roster, each seat a person or a Bot.
                    roster: (sc.realms || []).map(realm => {
                        const seat = (state.seats || []).find(x => x.realm === realm);
                        return { realm, seat: seat ? seat.seat : null,
                            bot: !!(seat && state.bots && state.bots[seat.seat]) };
                    }),
                    maxSeats: (state.opts || {}).maxSeats,
                };
            })(),
            retired: (state.retired || []).map(r => ({
                realm: r.realm, name: r.name, round: r.round,
                towns: r.towns.length, vassals: r.vassals.length,
                said: 'города и вассалы остались на карте без игрока; союзы расторгнуты',
            })),
            unpicked: state.unpickedResolved || null,
            // The Papal Curia itself (V24, §19.1-19.3): the track of Cardinal
            // slots, the Roma slot, who controls it and whether without dispute.
            curia: (() => {
                const track = (state.curia && state.curia.track ? state.curia.track : []).slice();
                const control = EURules.curiaController(state);
                const roman = (state.curia && state.curia.roma) || null;
                const sejm = !!EURules.scenarioOf(state)?.rules?.sejm;
                const opening = EURules.openingCuria(state);
                return {
                    slots: EURules.curiaSlots(state),
                    track: track.map((owner, at) => ({ slot: at + 1, realm: curiaEligibleOwner(state, owner) ? owner || null : null })),
                    roma: curiaEligibleOwner(state, roman) ? roman : null, sejm,
                    controller: control.realm,
                    uncontested: control.uncontested,
                    most: control.most,
                    catholics: Object.values(state.mats || {}).filter(m => m
                        && EURulesData.CURIA.CATHOLIC.includes(String(m.religion || '').toLowerCase()))
                        .map(m => m.id),
                    actions: (state.curia && state.curia.actions) || 0,
                    round: (state.curia && state.curia.round) || '',
                    crusade: (state.curia && state.curia.crusade) || null,
                    mine: !!(state.mats[seat] && control.realm === state.mats[seat].id),
                    unit: 'cube',
                    // What the printed Status Mat could not give: the Scenario's
                    // opening position, which this build seats when it is named.
                    opening: opening ? opening.id : null,
                    said: opening ? '' : 'сценарий не назван: печатная стартовая курия не разложена',
                };
            })(),
            // The Empire and the Curia (V17, §18.1 and §19.1): the Emperor's
            // Authority with its printed cap, and the Cardinals of every Realm.
            // The numbers are EURulesData.HRE, never the panel's.
            empire: (() => {
                const mats = Object.values(/** @type {Record<string, any>} */ (state.mats || {})).filter(Boolean);
                const emperor = mats.find(m => m.emperor) || state.nprEmpire || null;
                const mine = state.mats[seat] || {};
                return {
                    emperor: emperor ? { realm: emperor.id, seat: mats.indexOf(emperor),
                        authority: Number(emperor.imperialAuthority) || 0 } : null,
                    mine: { emperor: !!mine.emperor, authority: Number(mine.imperialAuthority) || 0,
                        cardinals: curiaEligibleOwner(state, mine.id) ? Number(mine.cardinals) || 0 : 0 },
                    limits: { min: EURulesData.HRE.MIN, max: EURulesData.HRE.MAX,
                        capBase: EURulesData.HRE.CAP_BASE, electors: EURulesData.HRE.ELECTOR_AREAS.slice() },
                    // §18.1/§18.3: "1 + the current number of Elector Areas", and an
                    // Area carrying a «Not HRE» token no longer counts (§18.6).
                    cap: EURules.authorityCap(state),
                    left: Object.keys(state.hreLeft || {}),
                    said: (Object.keys(state.hreLeft || {}).length)
                        ? 'вне HRE: ' + Object.keys(state.hreLeft).join(', ')
                        : null,
                    cardinals: mats.map(m => ({ realm: m.id, count: curiaEligibleOwner(state, m.id) ? Number(m.cardinals) || 0 : 0,
                        religion: m.religion || null })),
                    // §18.7: the Empire's own official Religion; §18.1: what the
                    // current Authority level pays the Emperor this Round.
                    religion: state.hreReligion === undefined ? 'catholic' : state.hreReligion,
                    religionFrom: EURulesData.HRE.RELIGION_FROM_AGE,
                    age: (state.turn && state.turn.age) || 1,
                    bonus: EURules.imperialBonus ? EURules.imperialBonus(emperor) : null,
                    raiseCost: emperor ? EURulesData.HRE.RAISE_COST_BASE
                        + (Number(emperor.imperialAuthority) || 0) : EURulesData.HRE.RAISE_COST_BASE,
                };
            })(),
            // Religion (V22, §15): the State Religion of the Realm at this seat and
            // the Areas where it faces Religious Dissent. The Areas whose faith the
            // boards never printed are counted apart — they are the map this build
            // has not read, and they are never called a Dissent.
            religion: (() => {
                const mat = state.mats[seat] || null;
                const read = mat ? EURules.dissent(state, mat.id) : { religion: null, areas: [], unprinted: 0 };
                const existing = read.areas.length ? rebelUnrestRows(state, mat) : [];
                return {
                    religion: read.religion || (mat && mat.religion) || null,
                    areas: read.areas.map(a => {
                        const affected = EUGeography.religionGroup(a.area,state);
                        const target = affected.flatMap(name => unrestPlacementRows(mat,name))[0]?.name || null;
                        const dice = new Set(existing.filter(r => affected.includes(r.area)).map(r => r.name));
                        if (target) dice.add(target);
                        return {...a, affected, influence:scenarioConversion(state,mat,a.area)?.influence || 0,
                            unrest:{target, dice:[...dice]}};
                    }),
                    unprinted: read.unprinted,
                    faiths: EURules.faiths(state),
                    steps: { dissent: EURulesData.RELIGION.DISSENT_UNREST,
                        convert: conversionCost(mat),
                        change: { prestige: EURulesData.RELIGION.CHANGE_PRESTIGE,
                            stability: EURulesData.RELIGION.CHANGE_STABILITY,
                            marriage: EURulesData.RELIGION.CHANGE_MARRIAGE,
                            counterReformed: EURulesData.RELIGION.COUNTER_REFORM_ADM,
                            influence: EURulesData.RELIGION.CHANGE_INFLUENCE } },
                    canConvert: state.turn.phase === 'action' && state.turn.seat === seat && !!mat,
                    said: 'вера области читается только там, где доска её подписала: остальные области в этой сборке — без веры',
                };
            })(),
            // Rebels (V16, §14): every Province with its Unrest, the Areas where a
            // Rebel Die is owed, and the Rebel Towns standing on the table. The
            // numbers are EURulesData.REBELS and EURebels, never the panel's.
            rebels: (() => {
                const mat = state.mats[seat] || {};
                const rows = EURebels.provinces(mat);
                const areas = EURebels.unrestAreas(mat);
                const anyRebel = Object.values(state.mats || {}).some(m => m && (m.rebels || []).length);
                return {
                    // Area pieces are public. Some effects store them directly on the
                    // board, others on a mat. Neither Unrest nor a Rebel Town is a Unit.
                    unitsByArea: (() => {
                        const totals = new Map();
                        const add = (where, n) => {
                            if (!where || !(n > 0)) return;
                            const area = String(EUGeography.areaName(where, state) || where).toUpperCase();
                            totals.set(area, (totals.get(area) || 0) + n);
                        };
                        for (const [area, n] of Object.entries(state.rebels || {})) add(area, n);
                        for (const m of Object.values(state.mats || {})) for (const u of m.rebelUnits || []) add(u.where, u.count);
                        return Object.fromEntries(totals);
                    })(),
                    provinces: rows.map(p => ({ ...p, mine: true })),
                    areas: areas.map(a => ({ ...a, rolled: false })),
                    // §4.3: which step of «Peace & Rebels» the table is on, so the
                    // panel offers the one button the phase is waiting for.
                    step: state.turn.phase === 'peace' ? (state.turn.step || 'G') : null,
                    done: Object.assign({ G: false, H: false, I: false }, state.peace || {}),
                    bankruptcies: state.bankruptcies || 0,
                    // What a roll would do to this Realm, printed before it happens.
                    dice: rows.filter(p => p.counted).length,
                    rebelUnits: (mat.rebelUnits || []).reduce((n, u) => n + (u.count || 0), 0),
                    rebels: (mat.rebels || []).slice(),
                    table: anyRebel ? Object.values(state.mats || {}).filter(m => m && (m.rebels || []).length)
                        .map(m => ({ realm: m.id, rebels: (m.rebels || []).slice() })) : [],
                    faces: EURulesData.REBELS.DIE_FACES.slice(),
                    ducats: EURulesData.REBELS.DUCATS,
                    substitute: EURulesData.REBELS.SUBSTITUTE_DUCATS,
                    stability: { bad: EURulesData.REBELS.H_BAD_STABILITY, good: EURulesData.REBELS.H_GOOD_STABILITY },
                };
            })(),
            // Characters (V11): who serves this Realm and what appointing a face
            // from the hand would cost. The prices are the card's printed ones,
            // read from the face — the panel never counts them.
            characters: (() => {
                const mat = state.mats[seat] || {};
                const mine = (state.hands[seat] || []).map(c => {
                    const face = EUPlayers.card(c.id);
                    /** @type {any} */
                    const ch = (face && face.character) || {};
                    return { instance: c.instance, id: c.id, name: ch.name || '',
                        kind: ch.kind || '', type: ch.type || null, skill: ch.skill || null,
                        skills: ch.skills || null, upkeep: ch.upkeep || 0,
                        appoint: ch.appoint === undefined ? null : ch.appoint,
                        dice: ch.dice || '', mortality: ch.mortality || '',
                        title: face ? face.title : c.id };
                });
                return {
                    advisors: (mat.advisors || []).map(a => ({ name: a.name, type: a.type,
                        skill: a.skill, upkeep: a.upkeep, mortality: a.mortality || '' })),
                    general: mat.general ? { name: mat.general.name, dice: mat.general.dice,
                        skills: mat.general.skills, mortality: mat.general.mortality || '', illHealth: mat.general.illHealth || 0,
                        where: mat.general.where || null } : null,
                    interregnum: !!mat.interregnum,
                    hand: mine,
                    minorPerTurn: EURulesData.CHARACTERS.MINOR_PER_TURN,
                };
            })(),
            // The Army panel: what the Reserve holds and what a unit costs. The
            // prices come from EUBudget, so the panel prints them, never counts.
            army: {
                reserve: EUBudget.reserve(state.mats[seat] || {}),
                mine: (state.mats[seat] && state.mats[seat].armies) || [],
                // A Unit the setup card prints "Not on Map" stands in the Supply: it
                // has no Army yet, so it is listed here rather than lost.
                supply: ((state.mats[seat] || {}).units || [])
                    .filter(u => !u.where && (u.count || 0) > 0)
                    .map(u => ({ type: u.type, count: u.count })),
                prices: Object.fromEntries(EURulesData.ARMY.LAND.concat(EURulesData.ARMY.SEA)
                    .map(t => [t, { regular: EUBudget.unitPrice(t, 'regular'), mercenary: EUBudget.unitPrice(t, 'mercenary'), allied: EUBudget.unitPrice(t, 'allied') }])),
                recruitMP: EURulesData.ARMY.RECRUIT_MP,
                mercenaryPerTurn: EURulesData.ARMY.MERCENARY_PER_TURN,
                refreshPerPower: EURulesData.ARMY.REFRESH_PER_POWER,
                recruitSources: EURules.recruitSources(state, seat, boardProvinces),
                recruitLimits: EURules.recruitLimits(state, seat, boardProvinces),
                ports: ((state.mats[seat] && state.mats[seat].towns) || [])
                    .map(t => t && t.name).filter(name => name && EUGeography.port(name, state)),
                mercenaryMax: EURulesData.ARMY.MERCENARY_PER_TURN,
            },
            // Economy & standard action costs straight from EURulesData so the UI
            // never embeds rule numbers or guesses fees.
            economy: (() => {
                const mat = state.mats[seat] || {};
                const stab = Number(mat.stability) || 0;
                const stabCfg = EURulesData.STABILITY;
                return {
                    loans: (mat.interest || []).length,
                    loanDucats: EURules.loanDucatsOf ? EURules.loanDucatsOf(mat) : EURulesData.ECONOMY.LOAN_DUCATS,
                    loanRepay: EURules.loanRepayOf ? EURules.loanRepayOf(mat) : EURulesData.ECONOMY.LOAN_REPAY,
                    loanLimit: EURules.loanLimitOf ? EURules.loanLimitOf(mat) : EURulesData.ECONOMY.LOAN_LIMIT,
                    stability: stab,
                    stabilityMax: stabCfg.MAX,
                    stabilityCost: stab >= stabCfg.MAX ? null : (EURules.stabilityIncreaseCost ? EURules.stabilityIncreaseCost(state, mat) : Math.max(1, stabCfg.INCREASE_BASE + stab)),
                    navalMP: EURulesData.NAVAL.ACTIVATION_MP,
                    fabricateDip: EURulesData.FABRICATE.DIP_PER_CLAIM,
                    exploreDip: EURulesData.COLONIES.EXPLORE_DIP,
                    exploreMil: EURulesData.COLONIES.EXPLORE_MIL,
                    colonizeCost: EURules.colonizeCostOf(mat),
                };
            })(),
            // The map of the table: the Areas each Realm holds and the battles
            // being fought. Dice and casualties are public, as on a real table.
            battles: (state.battles || []).filter(b => b.open || b.winner !== undefined).slice(-8).map(b => EURules.battleProjection(state,b,seat)),
            movement, movementBlocked,
            adjacency: state.adjacency || {},
            // The sea: Light Ships on Trade Protection slots, and the Final Scoring once
            // the game has ended (§4.7). Ships themselves are in `mats` armies.
            protection: state.protection || {},
            final: state.final || null,
            // The Sea spaces this Realm's Ships reach this turn (the rule's own list).
            naval: Number.isInteger(seat) ? EURules.navalTargets(state, seat) : [],
            // Movement and Battle numbers, so the panel prints instead of guessing.
            war: {
                move: EURulesData.WAR.LAND_MOVE,
                mountain: EURulesData.WAR.MOUNTAIN_UNITS,
                baseDice: EURulesData.WAR.BASE_DICE,
                retreatLoss: EURulesData.WAR.RETREAT_LOSS,
                winPower: EURulesData.WAR.WIN_POWER,
                mp: EURulesData.ARMY.RECRUIT_MP,
            },
            // The diplomatic face of the table (§11): Wars and Truces are printed
            // tokens, so every seat sees them; the numbers come from EURulesData.
            wars: state.wars || [],
            truces: state.truces || [],
            diplo: {
                wars: (state.wars || []).map(w => {
                    const atk = Object.values(state.mats).find(m => m && m.id === w.attacker);
                    const def = Object.values(state.mats).find(m => m && m.id === w.defender);
                    return { ...w, victory: victoryOf(w),
                        atkUnits: atk ? atk.armies.reduce((n, a) => n + a.units.filter(u => EURulesData.ARMY.LAND.includes(u.type)).reduce((k, u) => k + u.count, 0), 0) : 0,
                        defUnits: def ? def.armies.reduce((n, a) => n + a.units.filter(u => EURulesData.ARMY.LAND.includes(u.type)).reduce((k, u) => k + u.count, 0), 0) : 0 };
                }),
                // §11.2: a token may be on its Disputed Succession side; the panel
                // keeps the Realm's name and says which tokens are disputed.
                marriages: ((state.mats[seat] && state.mats[seat].marriages) || [])
                    .map(m => (m && typeof m === 'object' ? m.realm : m)).filter(Boolean),
                disputed: ((state.mats[seat] && state.mats[seat].marriages) || [])
                    .filter(m => m && typeof m === 'object' && m.disputed)
                    .map(m => m.realm),
                alliances: (state.mats[seat] && state.mats[seat].alliances) || [],
                options: EURules.diplomacyOptions(state, seat),
                influenceAction: EURules.influenceOptions(state, seat),
                cubes: EURules.cubeSupply(state.mats[seat]),
                cubesBySeat: Object.fromEntries(Object.entries(state.mats || {}).filter(([, m]) => m).map(([s, m]) => [s, EURules.cubeSupply(m)])),
                transactions: EURules.diplomaticTrades(state, seat),
                relationActions: EURules.relationActions(state, seat),
                maxMarriages: EURules.relationSupply(state, state.mats[seat] || {}, 'marriage').limit,
                maxAlliances: EURules.relationSupply(state, state.mats[seat] || {}, 'alliance').limit,
                influenceMax: EURulesData.DIPLO.INFLUENCE_MAX,
                influencePerTurn: EURulesData.DIPLO.INFLUENCE_PER_TURN,
                influenceDucats: EURulesData.DIPLO.INFLUENCE_DUCATS,
                // The printed Area names, so the panel never invents one. §18.6:
                // an Area carrying a «Not HRE» token says so on the same list.
                areas: EURules.areaNames().map(a => ({ name: a,
                    left: !!(state.hreLeft && state.hreLeft[String(a).toUpperCase()]) })),
                warPower: EURulesData.DIPLO.WAR_POWER,
                warStability: EURulesData.DIPLO.WAR_STABILITY,
                lawfulWars: EURules.lawfulWars(state, seat),
                cbMatches: this.cbReference(state, seat, boardProvinces),
                surrenderPrestige: EURulesData.DIPLO.SURRENDER_PRESTIGE,
            },
            // Ideas and Missions (§08, §17): the display with the Tag chits on
            // it, this Realm's own Ideas, its Mission hand and the Milestones.
            ideas: this.ideaSheet(state, seat),
            milestones: (state.milestones || []).map(({ earned, ...publicFace }) => publicFace),
            // What the finished Rounds did at their Cleanup: the refresh of the
            // Reserve and the hand sizes, as §4.5 A3 and C print them.
            rounds: state.rounds || [],
            eventResolution: EURules.pendingEventView(state, seat),
            displayActions: (() => {
                if (!own) return [];
                const decisions = EURules.displayDecisions(state, seat);
                return (state.mats[seat]?.display || []).map(d => {
                    const decision = decisions.find(row => row.id === d.id), face = EUPlayers.card(d.id);
                    return { id: d.id, title: face?.title || d.id, deck: face?.deck, type: face?.type, text: face?.text, remaining: Math.max(0, (d.uses || 0) - (d.used || 0)),
                        uses: d.uses || 0, decision: decision?.decision || null };
                });
            })(),
            missions: {
                hand: (state.mats[seat] ? EURules.missionHandView(state, state.mats[seat]) : []).map(h => {
                    const face = EURules.missionFaces(state)
                        .find(m => m.id === h.id) || null;
                    // §4.7: a Mission in hand is shown with the table's own verdict
                    // of its requirement — the player reveals the ones that hold.
                    const met = seat >= 0 && state.mats[seat] ? EURules.missionMet(state, state.mats[seat], h.id) : null;
                    return { id: h.id, scored: h.scored, title: face ? face.title : h.id,
                        prestige: face ? face.prestige : 0, requirement: face ? face.requirement : '', met,
                        reward: state.mats[seat] ? EURules.missionRewards(state, state.mats[seat], face) : null };
                }),
                canReplace: state.phase === 'play' && state.turn.phase === 'draw' && !state.contentEvent && (!state.turn.cardDraw || !state.turn.cardDraw.initial && state.turn.cardDraw.stage === 'missions' && !state.turn.cardDraw.ready.includes(seat)) && !EURules.scenarioOf(state)?.rules?.tierMissions && !EURules.tableScenario(state)?.rules?.noMissions
                    && !((EURules.scenarioOf(state) || {}).missions || {}).noReplace,
                candidates: state.turn.phase === 'draw' && state.mats[seat]
                    ? EURules.missionCandidates(state, state.mats[seat]).map(EURules.missionDisplayFace) : [],
                tree: state.phase === 'play' && state.mats[seat] ? EURules.missionPool(state, state.mats[seat].id).map(EURules.missionDisplayFace) : [],
                canScore: state.phase === 'play' && state.turn.phase !== 'draw' && !state.contentEvent,
                tiered: !!EURules.scenarioOf(state)?.rules?.tierMissions,
                size: EURules.scenarioOf(state)?.rules?.tierMissions ? (EURules.scenarioOf(state).tierMissions || []).length : EURulesData.CARDS.MISSIONS,
                milestonePrestige: EURulesData.MISSIONS.MILESTONE_PRESTIGE,
            },
            // Trade (§12): the three cards revealed to this seat, its Merchants,
            // the node table of the card it is looking at, and the numbers the
            // panel prints. No screen counts a row itself.
            trade: this.tradeSheet(state, seat),
            // rules/05 "Explore": the die this seat already rolled and the
            // Territories whose number it shows — the pick comes after the roll.
            explore: state.explore && state.explore.seat === seat ? {
                number: state.explore.face.n, hazard: !!state.explore.face.hazard,
                rolls: state.explore.rolls, dip: state.explore.dipSpent,
                options: EURules.exploreOptions(state, seat),
            } : null,
            // The Colonial Claims Colonize can settle right now.
            colonizeAreas: seat != null && state.mats[seat] ? EURules.colonizeOptions(state, seat) : [],
            // What the Draw Phase is waiting for, and what keeping a card costs.
            draw: { phase: state.turn.phase === 'draw', cost: state.turn.cardDraw?.initial ? 0 : EUBudget.keepCost(1),
                size: EURulesData.CARDS.DRAW,
                flow: state.turn.cardDraw ? { initial: state.turn.cardDraw.initial, stage: state.turn.cardDraw.parallel && state.turn.cardDraw.stage === 'choose' && state.turn.cardDraw.bonusBySeat?.[seat] ? 'bonus' : state.turn.cardDraw.stage,
                    seat: state.turn.cardDraw.order[state.turn.cardDraw.index] ?? null,
                    remaining: state.turn.cardDraw.parallel ? (state.turn.cardDraw.remainingBySeat[seat] ?? 0) : state.turn.cardDraw.remaining,
                    parallel: !!state.turn.cardDraw.parallel,
                    canKeep: canSettleCardDraw(state.turn.cardDraw, seat) && !state.contentEvent,
                    canChoose: (state.turn.cardDraw.parallel ? state.turn.cardDraw.stage === 'choose' && ((state.turn.cardDraw.remainingBySeat[seat] || 0) > 0 || !!state.turn.cardDraw.bonusBySeat?.[seat]) : state.turn.cardDraw.order[state.turn.cardDraw.index] === seat && ['choose', 'bonus'].includes(state.turn.cardDraw.stage)) && !state.contentEvent,
                    available: Object.fromEntries(EURulesData.CARDS.DECKS.map(k => [k, !!state.decks[k] && (state.decks[k].draw.length > 0 || state.decks[k].discard.length > EURulesData.CARDS.RESHUFFLE_KEEP)])),
                    kept: own ? (state.hands[seat] || []).filter(c => c.paid).length : 0,
                    maxKeep: EURulesData.CARDS.INITIAL_KEEP,
                    missionReady: state.turn.cardDraw.ready.includes(seat),
                    canFinishMissions: own && state.turn.cardDraw.stage === 'missions' && !state.turn.cardDraw.initial && state.turn.cardDraw.order.includes(seat) && !state.turn.cardDraw.ready.includes(seat) && !state.contentEvent,
                } : null },
            log: state.log.slice(-400).map(entry => {
                // Step I is one shared log entry. `who` is the affected mat at roll
                // time (including vassals), not necessarily the command's author.
                if (entry.kind === 'peaceStep' && entry.data?.step === 'I') {
                    const done = (entry.data.done || []).filter(s => s.who === state.mats[seat]?.id);
                    if (!done.some(s => s.op === 'rebelDice' && s.rolls?.length)) return null;
                    return {...entry, data:{...entry.data, done}};
                }
                if (entry.kind === 'ruleProcedure' && entry.data?.conversion && entry.data.conversion.who !== state.mats[seat]?.id) return null;
                // Hiding the private reveal panel is insufficient if its cards
                // still travel to every client in the shared journal payload.
                if (entry.seat === seat) return entry;
                if (entry.kind === 'tradeDraw' || entry.kind === 'draw') {
                    const { cards, ...data } = entry.data || {};
                    return { ...entry, data: { ...data, count: data.count ?? (cards || []).length } };
                }
                // A kept Action Card remains in a human's private hand. Bot deck
                // cards and discarded or played Action Cards are public instead.
                if (entry.kind === 'keep') {
                    const { card, ...data } = entry.data || {};
                    return { ...entry, data };
                }
                return entry;
            }).filter(Boolean),
            you: { seat: Number.isInteger(seat) ? seat : null, role, name: me ? me.name : null },
            actions: this.ACTIONS[role] || [],
        };
        // A speculative action sheet is computed from a private clone, never
        // applied or sent as a command. No hidden cards or deck are exposed.
        if (!preview && state.phase === 'play' && state.turn.phase === 'action'
            && Number.isInteger(seat) && seat >= 0 && state.mats[seat] && !state.mats[seat].bot
            && state.turn.seat !== seat && !state.contentEvent && !(state.battles || []).some(b => b.open)
            && !result.trade?.pending?.length) {
            const copy = EUState.clone(state);
            copy.turn.seat = seat; copy.mats[seat].hasPassed = false;
            const future = this.build(copy, seat, true);
            result.planning = Object.fromEntries(['hand','movement','movementBlocked','naval','diplo','religion','army','ideas','displayActions','missions','trade'].map(k => [k, future[k]]));
        }
        return result;
    },

    /**
     * The Idea display as the panel draws it: every face of the three columns,
     * its printed text and the seats whose Tag chits stand on it. Nothing here
     * is judged — a face is shown with the number the data carries.
     */
    ideaSheet(state, seat) {
        // Read, never write: a screen must not fill the display of the table.
        const book = EURules.displayOf(state);
        const faces = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas)
            ? [...(EU_DATA.ideas.ideas || []), ...(EU_DATA.ideas.ddIdeas || []), ...(EU_DATA.ideas.governmentForms || [])] : [];
        const mine = (state.mats[seat] && state.mats[seat].ideas) || [];
        const columns = {};
        for (const deck of ['adm', 'dip', 'mil']) {
            columns[deck] = (book.display[deck] || []).map(id => {
                const face = faces.find(f => f.id === id);
                if (!face) return null;
                return { id: face.id, title: face.title, deck: face.deck, cost: EURules.researchCost(state.mats[seat] || {}, face),
                    age: face.age, basic: face.basic, government: face.government, text: face.text,
                    done: mine.includes(face.id), owners: (book.researched[face.id] || []).length };
            }).filter(Boolean);
        }
        return {
            columns,
            mine: mine.map(id => {
                const face = faces.find(f => f.id === id);
                return face ? { id, title: face.title, deck: face.deck } : null;
            }).filter(Boolean),
            researched: Object.fromEntries(Object.entries(book.researched || {})
                .map(([id, seats]) => [id, (seats || []).length])),
            perType: EURulesData.IDEAS.DISPLAY_PER_TYPE,
            prestige: EURulesData.IDEAS.PRESTIGE,
            governmentForms: EURulesData.IDEAS.GOVERNMENT_FORMS,
            // "Scientific Revolution": the Ideas an unpicked display slot may be
            // swapped for (same deck, not on display, not researched, Age come).
            swapOptions: mine.some(id => faces.find(f => f.id === id)?.title === 'Scientific Revolution')
                ? Object.fromEntries(['adm', 'dip', 'mil'].map(deck => [deck, EURules.ideaFaces(state).filter(f => f.deck === deck
                    && !(book.display[deck] || []).includes(f.id) && !(book.researched[f.id] || []).length && !(f.age > (state.turn?.age || 1)))
                    .map(f => ({ id: f.id, title: f.title }))]))
                : null,
            swapPower: EURulesData.IDEAS.SWAP_POWER,
        };
    },

    // Printed CB conditions (§9.1), for the reference only. A call or an event
    // is not a reusable discount for the ordinary declareWar command.
    cbReference(state, seat, provinces) {
        const mat = state.mats?.[seat], matches = {};
        if (!mat || state.phase !== 'play') return matches;
        const add = (id, cause) => {
            if (!id || id === mat.id) return;
            const list = matches[id] ||= [];
            if (!list.includes(cause)) list.push(cause);
        };
        const catholic = EURulesData.CURIA.CATHOLIC.includes(mat.religion);
        const disputed = new Set(Object.values(state.mats).flatMap(m => (m.marriages || []).filter(marriageDisputed).map(marriageRealmOf)));
        for (const id of disputed) {
            add(id, 'succession');
            for (const w of state.wars || []) if (!w.ended && [w.attacker,w.defender].includes(id)) {
                const enemy = w.attacker === id ? w.defender : w.attacker;
                if (matOf(state,enemy)) add(enemy,'succession');
            }
        }
        for (const id of mat.casusBelli || []) add(id,'token');
        if (catholic) add(state.excommunicated?.realm || state.excommunicated,'excommunication');
        const ca = state.pendingWar;
        if (ca?.ally === mat.id) {
            const call = ctaContext(state,ca.of,mat.id,ca.war);
            if (call && ctaCanAccept(state,mat,call)) for (const id of call.enemies) add(id,'call');
        }
        const event = state.contentEvent, q = event?.question;
        if (event?.source === 'event' && q?.seat === seat && q.task?.who === mat.id) {
            if (q.task.step?.op === 'war' && q.kind === 'targets') for (const opt of q.choices) add(opt.id,'event');
            if (q.kind === 'action' && q.form?.command === 'declareWar') {
                for (const id of q.form.fields.find(f => f.name === 'realm')?.options || []) add(id,'event');
            }
        }
        const crusade = state.curia?.crusade?.area;
        if (hasContentIdea(mat,'Deus Vult')) for (const id of new Set(provinces.map(p => p.npr || p.owner))) {
            if (deusVultCasus(state,mat,id)) add(id,'deusVult');
        }
        const imperial = new Set(), capitals = new Map();
        for (const p of provinces) {
            const owner = p.npr || p.owner, control = p.occupiedBy?.realm || owner;
            if (mat.claims?.includes(p.area)) { add(owner,'claim'); add(control,'claim'); }
            if (mat.cores?.includes(p.area)) { add(owner,'core'); add(control,'core'); }
            if (catholic && crusade && p.area === crusade && scriptFaithMatches(missionRealmFaith(state,owner),'muslim')) add(owner,'crusade');
            if (mat.emperor && !p.territory) {
                const hre = EUGeography.province(p.name,state)?.hre === true && !areaLeftHre(state,p.area);
                if (p.capital && p.kind !== 'vassal') capitals.set(owner,hre);
                if (hre) { imperial.add(control); if (p.kind === 'vassal') imperial.add(owner); }
            }
        }
        for (const id of imperial) if (capitals.get(id) === false) add(id,'imperial');
        return matches;
    },

    /**
     * The Trade tab of one seat: its pending reveal (if it holds one), where its
     * Merchants stand, the faces it can read, and — for the node in question —
     * the Trade Power table with rows and Ducats, straight from EUTrade.
     */
    tradeSheet(state, seat) {
        const cards = EUTrade.deck();
        const table = (state.trade && state.trade.merchants) || {};
        const mine = seat >= 0 ? (table[seat] || []) : [];
        const pending = state.trade && state.trade.seat === seat && (state.trade.cards || []).length
            ? state.trade.cards.slice() : [];
        const faces = pending.map(id => {
            const card = cards.find(c => c.id === id);
            if (!card) return null;
            return {
                id: card.id, good: card.good, continents: card.continents,
                gold: card.gold, slaves: card.slaves, dagger: card.dagger, star: card.star,
                rows: card.rows,
                nodes: (card.nodes || []).flatMap(primary => [primary, ...(primary.secondary ? [primary.secondary] : [])].map(n => ({
                    id: n.id, name: n.name, maritime: n.maritime, secondary: n !== primary,
                    parent: n !== primary ? primary.name : null, requirement: n.requirement,
                    provinces: (n.provinces || []).map(p => ({ name: p.name, plus: p.plus })),
                }))),
            };
        }).filter(Boolean);
        const mark = state.turn ? state.turn.age + '.' + state.turn.round : '';
        // §12.4: every realm's Merchants on the board are public pawns (upright = ready,
        // laid on side = used this round). Only the active seat's revealed `pending` cards
        // remain private. Resolve abbreviated setup-card names (e.g. "Champ.") to canonical ids.
        const allMerchants = [];
        for (const [seatKey, list] of Object.entries(table)) {
            const ownerSeat = Number(seatKey);
            const realm = (state.mats && state.mats[seatKey] && state.mats[seatKey].id)
                || (state.seats && state.seats.find(s => s.seat === ownerSeat)?.realm) || '';
            for (const m of list || []) {
                if (!m || !m.node) continue;
                const nodeId = EUTrade.nodeId(state, m.node);
                if (!nodeId) continue;
                allMerchants.push({
                    id: m.id, seat: ownerSeat, realm, node: m.node, nodeId,
                    used: !!mark && m.usedRound === mark,
                    mine: ownerSeat === seat,
                });
            }
        }
        const mat = state.mats[seat], cost = EURulesData.TRADE.ACTION_POWER;
        const blocked = state.phase !== 'play' || state.turn.phase !== 'action' ? 'Торговлю начинают в фазе действий.'
            : state.turn.seat !== seat ? 'Сейчас ход другой державы.' : mat?.hasPassed ? 'Вы уже спасовали.'
            : mat?.bot ? 'Это место занимает бот.' : state.contentEvent ? 'Сначала завершите событие.'
            : (state.battles || []).some(b => b.open) ? 'Сначала завершите бой.' : state.trade?.seat != null ? 'Уже идёт торговля.'
            : EURules.scenarioOf(state)?.rules?.disabled?.includes('trade') ? 'Торговля отключена в этом сценарии.'
            : !mine.length ? 'У вашей державы нет купцов.' : mine.every(m => m.usedRound === mark) ? 'Все купцы уже торговали в этом раунде.'
            : (mat?.monarch.dip || 0) < cost ? `Дипломатическая власть: требуется ${cost}, у вас ${mat?.monarch.dip || 0}.` : '';
        return {
            pending: faces,
            merchants: mine.map(m => ({ id: m.id, node: m.node || '', usedRound: m.usedRound || '' })),
            allMerchants,
            pirates: { ...((state.trade && state.trade.pirates) || {}) },
            expanded: ((state.trade && state.trade.expanded) || []).slice(),
            canDecline: !!pending.length && !state.contentEvent,
            canStart: !blocked, blocked,
            // Authority previews ALL revealed faces and their nested nodes.
            // The UI neither invents a ranking nor requires a guaranteed payout.
            sheets: faces.map(face => ({
                card: face.id,
                nodes: face.nodes.map(n => {
                    const sheet = EURules.tradePreview(state, seat, cards.find(c => c.id === face.id), n.id);
                    return { id: n.id, table: sheet.table, paid: sheet.paid, tie: sheet.tie || null,
                        linked: sheet.linked, refused: sheet.refused, canChoose: sheet.canChoose };
                }),
            })),
            deck: {
                draw: (state.tradeDeck && state.tradeDeck.draw.length) || 0,
                discard: (state.tradeDeck && state.tradeDeck.discard.length) || 0,
            },
            numbers: {
                power: EURulesData.TRADE.ACTION_POWER, draw: EURulesData.TRADE.DRAW,
                decline: EURulesData.TRADE.DECLINE_DUCATS, merchants: EURulesData.TRADE.MERCHANTS,
            },
            // §12.3: Light Ships on Trade Protection slots add Trade Power, and the
            // pairing of node and Sea Zones is printed data (EUTrade.SHIP_ZONES).
            ships: { move: EURulesData.TRADE.SHIP_MOVE,
                zones: (state.protection ? Object.keys(state.protection) : []) },
            goods: [...new Set(cards.map(c => c.good))].sort(),
        };
    },

    /** A stable fingerprint the client can use to skip identical redraws. */
    key(view) {
        return String(view.seq) + ':' + (view.log.length ? view.log[view.log.length - 1].seq : 0) + ':' + view.seats.length;
    },

    /** Which state fields does the view read? Used by the guard check. */
    USES: ['seq', 'phase', 'opts', 'seats', 'realms', 'mats', 'pending', 'round', 'turn', 'hands', 'decks', 'log',
        'battles', 'adjacency', 'protection', 'final', 'wars', 'truces', 'ideas', 'milestones', 'rounds', 'trade', 'tradeDeck',
        'eventDeck', 'eventDisplay', 'roundEventHistory', 'bankruptcies', 'peace', 'areaFaiths',
        // §13/§14.1: Unrest on the Towns of a Realm with no mat is a printed token on
        // the board, and the panel shows who suffers it.
        'nprHoldings', 'nprOverlords', 'scenarioStartAreas', 'scenarioReplacements', 'nprUnrest', 'hreLeft', 'hreReligion', 'dnprLand', 'nprManpower', 'nprAllies', 'annexed', 'revolution', 'illHealthAreas', 'hreReligionLog', 'hreSweep', 'resolvedEvents', 'rebels',
        // §17.4: the face-up deck and the Battleground Areas are on the table.
        'powerStruggles', 'battleground', 'battlegroundProvinces', 'extraElectorAreas',
        'curia', 'excommunicated', 'prestigeScoredRound',
        'retired', 'eliminated', 'twoPlayers', 'unpickedResolved', 'bots', 'missionPicks', 'provinceChoices', 'powerChoices', 'nprEmpire',
        // §13.3: which Realm a Dynamic NPR colour belongs to is a fact of the
        // Scenario page, and the panel names it beside the token.
        'dnpr', 'contentEvent'],
};
