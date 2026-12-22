// eu-walk: four Rounds played with every command, and the panel drawn after each.
//
// This is the cheap check of PLAN §12.4 that was missing. It does not check the
// rules — they have their own tests — it checks that no command leaves the view
// or the panels broken, and that every command really is reachable at a table.
// Steps follow the printed order (Events, Passes, Income, Cleanup, cards in
// their phases), not the order the commands were declared in.
//
// It also catches the other half: `EUView.ACTIONS` (the menu the client shows)
// and `EURules.INTENTS` (what the engine accepts) drifting apart. The walk
// compares the two lists before it plays, so a command forgotten in the menu, or
// a menu line with no command behind it, fails here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleContent, contentTable, reachPeaceD, finishPeacePhase } from './eu-content-support.mjs';
import { page } from './eu-page.mjs';

const ROUNDS = 4;

/**
 * The Event Action as a player really sends it: the leftmost open card of the
 * display, with option A when the card offers a choice (§05 step 1, §16.2).
 */
const takeEventCommand = (state, P) => {
    const slot = (state.eventDisplay || []).find(x => x.faceUp);
    if (!slot) return { t: 'takeEvent' };
    const card = (P.env.get('EU_DATA').events.cards || []).find(c => c.id === slot.id);
    return { t: 'takeEvent', event: slot.id, option: card && card.options.length ? 'A' : undefined,
        ...(['pair', 'other'].includes(card?.program?.recipients) ? { other: state.seats.find(s => s.seat !== state.turn.seat).seat } : {}) };
};

/**
 * What a Realm wants to try in the first Round, in an order that works: the
 * commands that take a Turn come one per Turn, the rest between them. A wish
 * that cannot be expressed right now (no Army, no neighbour, no face of this
 * Age) is dropped rather than waited on.
 */
const FIRST_ROUND = ['recruit', 'refreshManpower', 'disband', 'appoint', 'fireCharacter',
    'royalMarriage', 'influence', 'explore', 'colonize', 'alliance', 'research', 'scoreMission', 'scoreMilestone',
    'playCard', 'trade', 'tradePay',
    // V22 (§15): the Convert Area Action comes last, because it moves the Unrest
    // of the walk's Towns and is refused where the boards printed no faith.
    'convertArea'];

test('обход: меню команд и движок согласны друг с другом', () => {
    const P = page();
    const rules = P.env.get('EURules');
    const menu = new Set(P.View.ACTIONS.host.concat(P.View.ACTIONS.player));
    const hostOnly = new Set(['undo']);            // the one command a guest never gets
    for (const name of Object.keys(rules.INTENTS)) {
        if (hostOnly.has(name)) {
            assert.ok(P.View.ACTIONS.host.includes(name), `команда ${name} пропала из меню хозяина`);
            assert.ok(!P.View.ACTIONS.player.includes(name), `команда ${name} не должна быть у игрока`);
            continue;
        }
        assert.ok(menu.has(name), `команда ${name} не показана никому`);
    }
    for (const name of menu) assert.ok(rules.has(name), `в меню есть ${name}, а движок её не знает`);
    assert.equal(P.View.ACTIONS.spectator.length, 0, 'наблюдателю не предлагают команд');
});

test('обход: четыре раунда всеми командами, каждый шаг — с панелью', () => {
    const P = page();
    const R = P.env.get('EURules');
    const Data = P.env.get('EURulesData');
    const state = P.State.create({ seed: 2024 });
    const used = new Set();
    const retreatApply=R.INTENTS.retreat.apply;
    R.INTENTS.retreat.apply=(s,c,x)=>{const r=retreatApply(s,c,x);if(r.ok)used.add('retreat');return r;};
    const refused = [];

    /**
     * Draw every tab every seat sees: none may throw, none may come up empty. An
     * empty screen is a screen that lost its data — that is what a walk is for.
     */
    const panels = (after) => {
        for (const seat of [0, 1, 2]) {
            P.App.view = P.View.build(state, seat);
            P.App.init();
            for (const [tab] of P.App.TABS) {
                if (tab === 'icons') continue;         // the legend has its own test
                P.made.length = 0;
                P.App.show(tab);
                const drawn = P.made.map(e => e.innerHTML || '').join('|') + P.stub('.eu-body').innerHTML;
                assert.ok(drawn.trim().length > 0, `вкладка «${tab}» пуста (место ${seat}, ${after})`);
                used.add(tab);
            }
        }
    };

    /** Send one command and draw the panel after it; a refusal is not fatal. */
    const act = (seat, cmd, { must = true, reached = false, settle = true } = {}) => {
        // The payload is checked by the engine's own schema before it is sent: a
        // walk that hands a command a field it does not take is a bug in the walk.
        const bad = R.validate(cmd.t, cmd);
        assert.equal(bad, null, `payload of ${cmd.t}: ${bad}`);
        const r = R.apply(state, cmd, { seat });
        if (!r.ok) {
            refused.push(`${cmd.t} (место ${seat}): ${r.reason}`);
            // `reached` is for a command whose printed answer IS a refusal — a Bot
            // Action this build has no pieces for. The walk reached it; the reason
            // it gave is the point of the step.
            if (reached) used.add(cmd.t);
            assert.equal(must, false, `${cmd.t} места ${seat}: ${r.reason}`);
            return null;
        }
        used.add(cmd.t);
        panels(cmd.t);
        if (settle) settleContent(P.env,state,name=>used.add(name),q=>{
            if(q.task.step.op==='battleRetreatChoice'&&q.choices.length>1&&q.seat===state.battles.find(b=>b.open)?.defender){return q.choices[1].id;}return null;
        });
        return r;
    };

    // --- the lobby, through the same door as everything else ----------------
    for (let i = 0; i < 3; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    act(0, { t: 'setName', name: 'Хозяин' });
    act(1, { t: 'setName', name: 'Первый сосед' });
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england']]) {
        act(seat, { t: 'pickRealm', realm });
        act(seat, { t: 'setReady', ready: true });
    }
    // An unnamed table prints no starting Missions or Province pairs to pick:
    // the refusal is the answer, and the walk reaches the commands that way.
    act(0, { t: 'pickMissions', ids: [] }, { must: false, reached: true });
    act(0, { t: 'confirmMissions' }, { must: false, reached: true });
    // The Scenario's own lobby (S2-01 prints all three): the walking table is
    // unnamed, so the DNPR and the variant answer that they need a Scenario page —
    // the refusal IS the answer the walk reaches. The roster deal works anywhere.
    act(0, { t: 'setDnprs', on: true }, { must: false, reached: true });
    act(0, { t: 'setVariant', on: true }, { must: false, reached: true });
    act(0, { t: 'setSeventh', realm: 'tunis' }, { must: false, reached: true });
    act(0, { t: 'setVariants', ids: ['3p'] }, { must: false, reached: true });
    act(0, { t: 'seatRoster', humans: [{ seat: 0, realm: 'castile' }, { seat: 1, realm: 'france' }],
        level: 'normal' }, { must: false, reached: true });
    act(0, { t: 'pickProvinces', index: 0 }, { must: false, reached: true });
    act(0, { t: 'start' });
    const seats = [0, 1, 2];

    /** The command a Realm wants to try next, with the payload it needs right now. */
    const want = (seat, what) => {
        const mat = state.mats[seat];
        const army = (mat.armies || [])[0] || null;
        const others = seats.filter(s => s !== seat);
        switch (what) {
            case 'recruit': {
                if (!army) return null;
                const line = army.units[0];
                return { t: 'recruit', lines: [{ where: army.where, type: line.type, count: 1 }] };
            }
            case 'refreshManpower': return { t: 'refreshManpower', count: 1 };
            case 'disband': {
                if (!army) return null;
                const line = army.units[0];
                return { t: 'disband', where: army.where, type: line.type, count: 1, mercenary: !!line.mercenary };
            }
            case 'royalMarriage': return { t: 'royalMarriage', realm: state.mats[others[0]].id };
            // Explore (rules/05): a Territory of the number the die may show; the walk
            // reaches the command, and the die decides whether the Claim lands.
            case 'explore': return { t: 'explore', area: 'VIRGINIA', rerolls: 0 };
            // Colonize (rules/05): the Colonial Claim the walk holds, if any.
            case 'colonize': {
                // The walk asks the colony rules for its own Colonial Claim, if it holds one.
                const claim = P.env.get('EUColonies').colonialClaims(state, mat)[0];
                return { t: 'colonize', area: claim || 'VIRGINIA' };
            }
            case 'influence': {
                const area = (mat.influence[0] || {}).area || (mat.towns[0] || {}).name;
                return area ? { t: 'influence', area } : null;
            }
            // The two seats of the war are 0 and 1; seat 2 keeps the peace and is
            // the third party an Alliance is forged with (a war forbids it).
            case 'alliance': {
                if (seat !== 2) return null;
                const partner = Object.values(state.mats).find(m => m && m.id !== mat.id);
                return partner ? { t: 'alliance', realm: partner.id } : null;
            }
            case 'declareWar': return seat === 0 ? { t: 'declareWar', realm: state.mats[1].id } : null;
            case 'surrender': return seat === 1 ? { t: 'surrender', realm: state.mats[0].id } : null;
            case 'peace': return null; // resolved in Phase 3 D, not as an Action
            case 'fight': {
                const battle = (state.battles || []).find(b => b.open);
                return battle ? { t: 'fight', where: battle.where } : null;
            }
            case 'retreat': {
                const battle = (state.battles || []).find(b => b.open);
                return battle ? { t: 'retreat', where: battle.where } : null;
            }
            case 'move': {
                if (!army) return null;
                const to = (state.adjacency[army.where] || [])[0];
                return to ? { t: 'move', from: army.where, to } : null;
            }
            case 'research': {
                // A face of the current Age, on the display, not yet mine, payable.
                const book = R.displayOf(state);
                for (const deck of ['adm', 'dip', 'mil']) {
                    for (const id of book.display[deck] || []) {
                        const face = (P.env.get('EU_DATA').ideas.ideas || []).find(i => i.id === id);
                        if (!face || (face.age && face.age > state.turn.age)) continue;
                        if ((book.researched[id] || []).includes(seat)) continue;
                        if (mat.monarch[deck] < face.cost) continue;
                        return { t: 'research', idea: id };
                    }
                }
                return null;
            }
            case 'scoreMission': {
                const mission = (mat.missions || [])[0];
                return mission ? { t: 'scoreMission', id: mission.id } : null;
            }
            case 'scoreMilestone': {
                const mark = (state.milestones || []).find(m => !m.scored.includes(seat));
                return mark ? { t: 'scoreMilestone', id: mark.id } : null;
            }
            case 'playCard': {
                const card = (state.hands[seat] || []).find(c => c.paid);
                return card ? { t: 'playCard', instance: card.instance } : null;
            }
            // Trade (§12): reveal, then settle on the first revealed card whose
            // first node this Realm can read — or decline when nothing fits.
            case 'trade': {
                if (state.trade && state.trade.seat === seat) return null;
                if (!mat.monarch.dip) return null;
                const free = (R.merchantTable(state)[seat] || []).filter(m => !m.usedRound);
                return free.length ? { t: 'trade' } : null;
            }
            case 'tradePay': {
                const pending = state.trade && state.trade.seat === seat ? state.trade : null;
                if (!pending) return null;
                for (const id of pending.cards || []) {
                    const card = (P.env.get('EU_DATA').trade.cards || []).find(c => c.id === id);
                    if (!card) continue;
                    for (const node of card.nodes) {
                        const sheet = R.tradeSheet(state, card, node.id, { seats, active: seat });
                        if (!sheet.refused && sheet.paid.some(e => e.seat === seat)) {
                            return { t: 'tradePay', card: id, node: node.id };
                        }
                    }
                }
                return { t: 'tradePay' };
            }
            // Characters (§7.2, §5.2): appoint a face from the hand, then relieve
            // it in the same Round — the walk has to reach both halves of the
            // Minor Action. The general is taken before the advisors, because a
            // General needs its printed price and the advisors do not.
            case 'appoint': {
                const faces = (state.hands[seat] || []).map(c => {
                    const card = (P.env.get('EU_DATA').cards.cards || []).find(x => x.id === c.id);
                    return card && card.character ? { instance: c.instance, ch: card.character } : null;
                }).filter(Boolean);
                if (seat !== 0) return null;
                const general = faces.find(f => f.ch.kind === 'leader' && f.ch.appoint
                    && /cavalry|infantry|artillery/.test(f.ch.dice || ''));
                if (general) return { t: 'appoint', instance: general.instance, where: army ? army.where : null };
                const advisor = faces.find(f => f.ch.kind === 'advisor');
                return advisor ? { t: 'appoint', instance: advisor.instance } : null;
            }
            // §15.3 «Convert Area»: an Area the boards gave a faith, held whole by
            // this Realm or by Realms of the same faith. Andalucia is Diverse
            // Faiths and never converts; the first Catholic Area of the mat is the
            // one to try, and the rule says no when the land is not all ours.
            case 'convertArea': {
                const faiths = R.faiths();
                const areas = [...new Set((mat.towns || []).map(t => t.area).filter(Boolean))]
                    .filter(a => faiths[a] && faiths[a] !== 'diverse');
                if (!areas.length) return null;
                // Every Area of this mat is already of its faith, and the Action
                // needs a differing one: the walk gives the Realm another State
                // Religion to reach the command, as it gives it money elsewhere.
                if (!areas.some(a => faiths[a] !== mat.religion)) mat.religion = 'orthodox';
                return { t: 'convertArea', area: areas[0] };
            }
            case 'fireCharacter': {
                if (seat !== 0) return null;
                if (mat.general) return { t: 'fireCharacter', who: 'general' };
                const advisor = (mat.advisors || [])[0];
                return advisor ? { t: 'fireCharacter', who: 'advisor', type: advisor.type } : null;
            }
            default: return null;
        }
    };

    for (let round = 1; round <= ROUNDS; round++) {
        // Phase 1: each player chooses three decks in order; all then settle.
        while (state.turn.cardDraw && ['choose', 'bonus'].includes(state.turn.cardDraw.stage)) {
            const flow = state.turn.cardDraw, seat = flow.order[flow.index];
            state.mats[seat].ducats = Math.max(state.mats[seat].ducats, 20);
            act(seat, flow.stage === 'bonus' ? { t:'drawCards', skipBonus:true }
                : { t:'drawCards', deck:['ADM','DIP','MIL'][3-flow.remaining] });
        }
        for (const seat of seats) {
            const fresh = (state.hands[seat] || []).filter(c => !c.paid);
            fresh.forEach((card, i) => act(seat, { t: 'keepCard', instance: card.instance, keep: i < 2 }));
        }
        while (state.turn.cardDraw?.stage === 'missions') {
            const flow = state.turn.cardDraw, seat = flow.order.find(n => !flow.ready.includes(n));
            assert.notEqual(seat, undefined, 'нет незавершённых обязательных стартовых решений');
            act(seat, {t:'finishMissionChoice'});
        }
        assert.equal(state.turn.phase, 'action', 'раунд открылся автоматически');

        // --- Round 1 is scripted: a War, a Battle, a Surrender, a Peace ------
        // A walk needs a Battle to exist, and a Battle needs two Armies in one
        // Area, which needs a War first. So Round 1 follows an order that really
        // produces one; every other wish of the seats fills the turns between.
        const objectives = round === 1 ? [
            // A War needs no Battle, but a Battle needs two Armies in one Area
            // and enough Units on both sides to survive the first roll: the walk
            // recruits into its staging Areas before it marches.
            { forSeat: () => 0, done: () => state.wars.length > 0,
                cmd: () => ({ t: 'declareWar', realm: state.mats[1].id }) },
            { forSeat: () => 0, done: () => unitsAt(0, 'CASTILE') >= 4,
                cmd: () => ({ t: 'recruit', lines: [{ where: 'CASTILE', type: 'infantry', count: 2 }] }),
                // The Reserve may refuse the second batch: the march goes anyway.
                possible: () => unitsAt(0, 'CASTILE') >= 2 },
            // The approved graph reaches AQUITAINE through ARAGON; Navarra is
            // a Province of ARAGON, not a separate Area.
            { forSeat: () => 0, done: () => state.mats[0].armies.some(a => a.where === 'ARAGON'),
                cmd: () => march(0, 'CASTILE', 'ARAGON') },
            { forSeat: () => 0, done: () => state.mats[0].armies.some(a => a.where === 'AQUITAINE'),
                cmd: () => march(0, 'ARAGON', 'AQUITAINE') },
            // France already stands in AQUITAINE from setup: reinforce that Area
            // (not the staging one) so the first roll cannot wipe the defender out
            // and Retreat has a Battle to be taken from.
            // France needs more than three Units in the Area: one roll of three
            // Battle Dice can take three of them, and a Battle wiped out in one
            // roll gives Retreat nothing to retreat from.
            { forSeat: () => 1, done: () => unitsAt(1, 'AQUITAINE') >= 4,
                cmd: () => ({ t: 'recruit', lines: [{ where: 'AQUITAINE', type: 'infantry', count: 1 }] }),
                possible: () => unitsAt(1, 'AQUITAINE') >= 1
                    && P.env.get('EUBudget').reserve(state.mats[1]).available > 0 },
            // One roll of the dice with no extra Battle Dice: with four Units a
            // side the Battle is still open afterwards, which is what Retreat and
            // the Surrender below need. (The war test rolls the big dice.)
            { forSeat: () => { const b = (state.battles || []).find(x => x.open); return b ? b.attacker : null; },
                done: () => (state.battles || []).some(b => b.round >= 2),
                possible: () => (state.battles || []).some(b => b.open),
                cmd: () => ({ t: 'fight' }) },
            { forSeat: () => { const b = (state.battles || []).find(x => x.open); return b ? b.defender : null; },
                done: () => (state.battles || []).some(b => (b.retreated || []).length > 0),
                possible: () => (state.battles || []).some(b => b.open),
                cmd: () => ({ t: 'retreat', where: (state.battles.find(b => b.open) || {}).where }) },
            { forSeat: () => 1, done: () => state.wars.some(w => w.surrendered),
                cmd: () => ({ t: 'surrender', realm: state.mats[0].id }) },
            // A Siege needs a beaten Enemy holding a Province in the Area of my
            // Army and no Enemy Units there — which is exactly the state after the
            // Battle above: France retreated out of AQUITAINE, Castile stands in it.
            { forSeat: () => 0, done: () => (state.mats[0].occupied || []).length > 0,
                possible: () => state.wars.length > 0 && !(state.battles || []).some(b => b.open),
                cmd: () => ({ t: 'siege', where: 'AQUITAINE', provinces: ['Poitou'] }) },
        ] : [];
        /** Land Units of a seat in one Area, read from the mat the rules keep. */
        function unitsAt(seat, where) {
            const army = (state.mats[seat].armies || []).find(a => a.where === where);
            return army ? army.units.reduce((n, u) => n + u.count, 0) : 0;
        }
        /** March everything from one Area to the next: the whole Army. */
        function march(seat, from, to) {
            const army = state.mats[seat].armies.find(a => a.where === from) || state.mats[seat].armies[0];
            return { t: 'move', from: army.where, to, type: army.units[0].type, count: army.units[0].count };
        }
        let step = 0;
        // A wish that is not due yet waits; one that cannot ever be expressed
        // now (no Army, no neighbour, no face of this Age) is dropped.
        const queue = {};
        for (const seat of seats) queue[seat] = round === 1 ? FIRST_ROUND.slice() : [];

        for (let guard = 0; guard < 120 && state.turn.phase === 'action'; guard++) {
            const seat = state.turn.seat;
            const mat = state.mats[seat];
            if (!mat || mat.hasPassed) break;
            // Money for the Actions that need it, granted here and only here: a
            // walk is about reach, not about a budget (that has its own tests).
            mat.monarch = { adm: 10, dip: 10, mil: 10 };
            mat.ducats = Math.max(mat.ducats, 40);
            // The scripted order of Round 1 comes first, whenever its seat is up:
            // the War, the two Armies and the Battle must exist before the rest of
            // the table's Actions depend on them. A step is passed when it is done,
            // or when the table moved past it.
            const passed = (o) => o.done() || (o.possible && !o.possible());
            while (step < objectives.length && passed(objectives[step])) step += 1;
            const objective = objectives[step];
            if (objective && objective.forSeat() === seat) {
                act(seat, objective.cmd(), { must: false });
                while (step < objectives.length && passed(objectives[step])) step += 1;
                continue;
            }
            if (mat.eventsTaken < 1) {
                act(seat, takeEventCommand(state, P));
                continue;
            }
            let cmd = null;
            while (!cmd && queue[seat].length) cmd = want(seat, queue[seat].shift());
            if (cmd) {
                // Explore and Colonize answer with a printed refusal when the map or
                // the chain does not allow them; the walk reached the command.
                act(seat, cmd, { must: false, reached: cmd.t === 'explore' || cmd.t === 'colonize' });
                continue;
            }
            if (state.turn.final) {
                const before = state.turn.seat;
                act(seat, { t: 'endTurn' });
                if (state.turn.phase === 'action' && state.turn.seat === before) break;
            } else {
                act(seat, { t: 'pass' });
            }
        }
        if (round === 1) {
            assert.equal(state.turn.phase, 'peace', 'everyone passed before Peace Resolution: ' + JSON.stringify({step,turn:state.turn.seat,refused:refused.slice(-6),pending:state.contentEvent?.source,battles:state.battles.filter(b=>b.open).map(b=>({where:b.where,window:b.window,round:b.round,retreated:b.retreated}))}));
            reachPeaceD({env:P.env,s:state,R,get:n=>P.env.get(n),run:(cmd,seat=0)=>R.apply(state,cmd,{seat})});
            // Resolve the war through the real Phase D command. Complete any
            // mandatory Total Victory first, in server-projected order.
            for (let n = 0; n < 12 && state.wars.some(w => !w.npr); n++) {
                let resolved = false;
                for (const seat of seats) {
                    const term = P.View.build(state, seat).peace.wars.find(w => w.terms.some(t => t.id === 'white' && t.ok));
                    if (term) { act(seat, { t: 'peace', realm: term.enemy, term: 'white' }); resolved = true; break; }
                }
                if (!resolved) break;
            }
            assert.ok(state.wars.filter(w => !w.npr).length === 0, 'война закончилась миром: ' + JSON.stringify({ step, wars: state.wars, refused: refused.slice(-3) }));
            assert.ok((state.battles || []).length > 0, 'бой состоялся');
        }

        // Phases 3-5: peace, income (with the money commands), cleanup.
        for (let guard = 0; guard < 8 && state.turn.phase !== 'cleanup' && state.phase === 'play'; guard++) {
            // §14/§4.3: Unrest before the phase, then the three steps of «Peace &
            // Rebels» as the table walks them, then the Rebels sieging.
            if(state.turn.phase==='peace')finishPeacePhase(P.env,state,name=>used.add(name));
            if (state.turn.phase === 'income') {
                for (const seat of seats) {
                    const power = P.View.build(state, seat).income.power;
                    const choices = ['adm', 'dip', 'mil'];
                    const type = power?.bonus < 0 ? choices.find(k => power[k] > 0) || choices[0] : choices[0];
                    act(seat, { t: 'collect', ...(power?.bonus ? { powerChoice: Array(Math.abs(power.bonus)).fill(type) } : {}) }, { must: false });
                }
                act(2, { t: 'takeLoan' }, { must: false });
                act(2, { t: 'takeLoan' }, { must: false });
                act(2, { t: 'repayLoan' }, { must: false });
                act(2, { t: 'cutCosts', kind: 'unit', index: 0, count: 1 }, { must: false });
                // The income preference itself: the walk keeps auto-collection
                // off, so its manual collect and the Phase 4 cuts above stay the
                // road every Round takes.
                act(0, { t: 'setAutoIncome', enabled: false }, { must: false });
            }
            act(0, { t: 'nextPhase' });
        }

        // Phase 5 C: cut the hand to the limit, then close the Round.
        for (const seat of seats) {
            let hand = (state.hands[seat] || []).slice();
            let over = hand.length - Data.ROUND.HAND_LIMIT;
            while (over > 0 && hand.length) {
                const card = hand.pop();
                act(seat, { t: 'discardCard', instance: card.instance }, { must: false });
                over -= 1;
            }
        }
        act(0, { t: 'nextPhase' });
        assert.equal(state.rounds.length, round, 'уборка пишет отчёт каждый раунд');
    }

    // V18 (§13.4-13.5): a War on a Realm without a seat, its defence, and an
    // Invasion of step B. Which NPR can be fought and which one can invade is the
    // rule's own answer, so the walk asks and reads the refusal: a Battle needs a
    // Land Army in the Area, and an Invasion needs a neighbour it may enter.
    const Npr = P.env.get('EUNpr');
    const seated = new Set(Object.values(state.mats).map(m => m.id));
    const homelands = [...new Set((state.mats[0].towns || []).map(t => t.area || t.name))];
    const near = (area) => [area].concat(state.adjacency[area] || []);
    /** Settle every open Battle: a march out of a fighting Area is refused. */
    const clearBattles = () => {
        for (let guard = 0; guard < 8; guard++) {
            const open = (state.battles || []).find(b => b.open);
            if (!open) return;
            act(0, { t: 'fight', where: open.where }, { must: false });
            const still = (state.battles || []).find(b => b.open && b.where === open.where);
            if (still) act(0, { t: 'retreat', where: still.where }, { must: false });
        }
    };
    /** The settled state a step is read in: a Turn of a seat, or the peace phase. */
    const put = (what, who = 0) => {
        state.turn.phase = what;
        if (what === 'peace') return;
        state.turn.seat = who;
        state.mats[who].hasPassed = false;
        state.mats[who].monarch.mil = Math.max(state.mats[who].monarch.mil, 9);
        state.mats[who].monarch.adm = Math.max(state.mats[who].monarch.adm, 9);
    };
    const land = (where) => (state.mats[0].armies || []).find(a => a.where === where
        && (a.units || []).some(u => Data.ARMY.LAND.includes(u.type) && u.count > 0));
    const was = { phase: state.turn.phase, seat: state.turn.seat };
    const mark = refused.length;
    clearBattles();
    // Every Realm without a seat whose land touches mine: the walk declares War on
    // them one by one, because only a Realm at War can defend or invade.
    const nprs = Npr.realms()
        .filter(r => !seated.has(r.id))
        .map(r => ({ id: r.id, areas: Npr.areaNames(state, r.id) }))
        .filter(x => x.areas.length && x.areas.some(a => near(a).some(y => homelands.includes(y))));
    let fought = false;
    for (const npr of nprs) {
        put('action');
        if (!act(0, { t: 'warOnNpr', realm: npr.id, casus: true }, { must: false })) continue;
        // An NPR invades an Area only where no Army of a Realm at peace with it
        // stands (§13.5 step 1), so the whole table declares: one War, three seats.
        for (const seat of seats.slice(1)) {
            put('action', seat);
            act(seat, { t: 'warOnNpr', realm: npr.id, casus: true }, { must: false });
        }
        // The Battle: a Land Army has to stand where the NPR defends its land. The
        // walk buys it in an Area of its own Towns and marches it if it must.
        for (const area of npr.areas) {
            if (fought) break;
            if (!land(area)) {
                put('action');
                state.mats[0].ducats = Math.max(state.mats[0].ducats, 30);
                const spot = near(area).find(x => homelands.includes(x));
                if (!spot) continue;
                act(0, { t: 'recruit', lines: [{ where: spot, type: 'infantry', count: 2 }] }, { must: false });
                if (spot !== area) {
                    put('action');
                    act(0, { t: 'move', from: spot, to: area }, { must: false });
                }
            }
            // The sea (V-Naval, 09b): a Light Ship is built in a Port the Realm owns,
            // then sails out of it — Undock is the same Naval Activation.
            const harbour = (state.mats[0].towns || []).map(t => P.env.get('EUGeography').port(t.name, state))
                .find(p => p && p.seas.length);
            if (harbour) {
                put('action');
                act(0, { t: 'recruit', lines: [{ where: harbour.province, type: 'lightShip', count: 1, mercenary: false }] }, { must: false });
                put('action');
                act(0, { t: 'naval', to: harbour.seas[0], lines: [{ from: 'port:' + harbour.province, type: 'lightShip', count: 1 }] }, { must: false });
            }
            put('action');
            if (act(0, { t: 'defendNpr', where: area, npr: npr.id }, { must: false })) fought = true;
            clearBattles();
            // §13.4 "NPRs defending Sea Zones": the same fight when the Ships sail
            // in — a War with an NPR whose Ports face a Zone that holds this
            // Realm's Ships.
            // §13.4 "NPRs defending Sea Zones": a War with an NPR whose Ports face a
            // Zone that holds this Realm's Ships. The NPR is called by name, so the
            // walk asks every NPR at War whether it has NC in any Zone where the
            // Realm keeps Ships, and fights the first such answer.
            // The NPR the walk fights at sea must actually hold Ports on that Sea,
            // so when nobody at War has NC there, the walk Declares War on one that
            // does — that is what a table would have to do to reach this battle.
            const EUNPR = P.env.get('EUNpr');
            const myZones = [...new Set((state.mats[0].armies || [])
                .map(a => String(a.where || '').toUpperCase())
                .filter(k => k && !k.startsWith('PORT:')))];
            const findSeaFoe = () => {
                const holders = Object.values(state.mats).filter(Boolean).map(m => m.id);
                for (const realm of EUNPR.realms()) {
                    if (holders.includes(realm.id)) continue;
                    const atWar = (state.wars || []).some(w => !w.ended
                        && ((w.attacker === state.mats[0].id && w.defender === realm.id)
                            || (w.defender === state.mats[0].id && w.attacker === realm.id)));
                    if (!atWar) continue;
                    for (const zone of myZones) {
                        if (EUNPR.nc(state, realm.id, zone).nc > 0) return { npr: realm.id, zone };
                    }
                }
                return null;
            };
            let zoneFoe = findSeaFoe();
            if (!zoneFoe) {
                const holders = Object.values(state.mats).filter(Boolean).map(m => m.id);
                const seaNpr = EUNPR.realms().find(realm => !holders.includes(realm.id)
                    && myZones.some(zone => EUNPR.nc(state, realm.id, zone).nc > 0));
                if (seaNpr) {
                    put('action');
                    if (act(0, { t: 'warOnNpr', realm: seaNpr.id, casus: true }, { must: false })) zoneFoe = findSeaFoe();
                }
            }
            put('action');
            if (zoneFoe) act(0, { t: 'defendNprSea', where: zoneFoe.zone, npr: zoneFoe.npr }, { must: false });
            clearBattles();
            // §5.2 "Call to Arms" and §11.3 "Receiving a CtA": the influence price
            // and the answering of a call, as a Reaction.
            // An Alliance must exist before either CtA command has anything to do;
            // the walk grants it the way the board would (the Alliance Action costs
            // the Turn the walk is not spending here).
            if (!(state.mats[0].alliances || []).includes(npr.id)) {
                state.mats[0].alliances = (state.mats[0].alliances || []).concat([npr.id]);
            }
            // A CtA is a Reaction to a War: the walk marks the War the mat is in so
            // the command has its printed trigger, then clears the mark.
            const myWar = (state.wars || []).find(w => !w.ended && w.attacker === state.mats[0].id);
            // "NPR Allies can only be Called to Arms if … They are at Peace", so the
            // walk allies itself with an NPR that is not already fighting.
            // "adjacent either to your Realm, or to a new Enemy": the walk picks one
            // that borders the seat's own Areas, as a real table would have to.
            const myAreas = new Set(P.env.get('EUNpr').areaNames(state, state.mats[0].id)
                .map(a => String(a).toUpperCase()));
            const borders = id => P.env.get('EUNpr').areaNames(state, id)
                .some(a => myAreas.has(String(a).toUpperCase())
                    || (state.adjacency[String(a).toUpperCase()] || [])
                        .some(n => myAreas.has(String(n).toUpperCase())));
            const peaceful = P.env.get('EUNpr').realms()
                .filter(r => r.id !== npr.id && borders(r.id))
                .find(r => !state.wars.some(w => !w.ended && (w.attacker === r.id || w.defender === r.id)));
            if (peaceful) {
                if (!(state.mats[0].alliances || []).includes(peaceful.id)) {
                    state.mats[0].alliances = (state.mats[0].alliances || []).concat([peaceful.id]);
                }
                state.pendingWar = myWar ? { of: state.mats[0].id, war: myWar.id, defender: myWar.defender } : null;
                put('action');
                if (act(0, { t: 'callToArms', realm: peaceful.id, influence: [] }, { must: false })) {
                    act(0, { t: 'ctaAnswer', from: peaceful.id, accept: false }, { must: false });
                }
            }
            state.pendingWar = null;
        }
        // The Invasion, Phase 3 step B: the rule names the Area or says why not.
        put('peace');
        act(0, { t: 'nprInvade', npr: npr.id }, { must: false });
        state.turn.phase = 'action';
        clearBattles();
    }
    // Round 1 opens in the card phase: the walk gives the clock back as it found
    // it, so the Rounds that follow run their own script.
    state.turn.phase = was.phase;
    state.turn.seat = was.seat;
    state.mats[0].hasPassed = false;

    // V17 (§18.1, §19.1): the Empire and the Curia. The Emperor raises his own
    // Authority by an Action (the walk gives him a Turn to do it); the rest are
    // Matters of the table, so the host moves them outside the clock.
    // The three seats play Castile, France and England, so no Emperor sits at this
    // table. The walk needs one to reach the command, so it crowns Austria's
    // neighbour the way a 1444 setup does: the printed title, not a free number.
    const seatOfEmpire = 0;
    state.mats[seatOfEmpire].emperor = true;
    state.mats[seatOfEmpire].imperialAuthority = P.env.get('EURulesData').HRE.SETUP_AUTHORITY;
    state.mats[seatOfEmpire].monarch.adm = Math.max(state.mats[seatOfEmpire].monarch.adm, 9);
    act(0, { t: 'imperialAuthority', amount: -1 });
    state.turn.phase = 'action';
    state.turn.seat = seatOfEmpire;
    state.mats[seatOfEmpire].hasPassed = false;
    act(seatOfEmpire, { t: 'raiseAuthority' }, { must: false });
    // §19.1: a Cardinal is a Catholic cube. The real Realm religion seeds the walk
    // (Castile is Catholic at 1444); the printed track must reach the top only
    // through a Catholic at this table.
    // The walk's own history may have changed the State Religion by now, so the
    // cube is laid under the Catholic faith and the previous faith is put back.
    const faithBefore = state.mats[0].religion;
    state.mats[0].religion = 'catholic';
    act(0, { t: 'cardinal', realm: state.mats[0].id, count: 1 });
    state.mats[0].religion = faithBefore;
    // V24 (§19.1): the Scenario's printed opening Curia, then the two Papal
    // Actions and the Prestige of Step E. All of them are matters of the table,
    // so the host moves them outside the clock — the walk's own turn order has
    // already passed the Action Phase where a player would send them.
    state.opts.scenario = 'S1-01';   // a printed Curia, so the page can be seated
    // The cardinals above already stand on the track, so a second laying-out is
    // refused (§19.1 guard): the refusal is the answer the walk reaches here.
    act(0, { t: 'seatCuria' }, { must: false, reached: true });
    // Without a printed opening, the track is filled by hand, the way the Status
    // Mat is: the Catholic cube of seat 0 and one for the neighbour who shares it.
    if (!state.curia.track.some(x => x)) {
        const keep = [state.mats[0].religion, state.mats[1].religion];
        state.mats[0].religion = 'catholic';
        state.mats[1].religion = 'catholic';
        act(0, { t: 'cardinal', realm: state.mats[0].id, count: 2 });
        state.mats[0].religion = keep[0];
        state.mats[1].religion = keep[1];
    }
    // The Papal Actions of Ages I and II are the Controller's; the walk gives the
    // Controller the Diplomatic Power the card prints and the Round's two uses.
    const controller = R.curiaController(state);
    const cSeat = Object.keys(state.mats).find(k => state.mats[k].id === controller.realm);
    if (cSeat !== undefined && Number(state.turn.age) <= 2) {
        state.curia.actions = 0;
        state.curia.round = state.turn.age + '.' + state.turn.round;
        state.mats[cSeat].monarch.dip = Math.max(state.mats[cSeat].monarch.dip, 6);
        // A Catholic Realm other than the Controller, for the Excommunication.
        const other = Object.keys(state.mats).find(k => k !== cSeat && state.mats[k].religion === 'catholic');
        const keepFaith = other === undefined ? null : state.mats[other].religion;
        if (other !== undefined) state.mats[other].religion = 'catholic';
        act(Number(cSeat), { t: 'papalAction', action: 'excommunicate', realm: state.mats[other !== undefined ? other : cSeat].id }, { must: false });
        if (other !== undefined) state.mats[other].religion = keepFaith;
        // ANDALUCIA is the printed Area whose Provinces are Muslim at 1444.
        act(Number(cSeat), { t: 'papalAction', action: 'crusade', area: 'ANDALUCIA' }, { must: false });
    }
    // Step E is scored once a Round, in the Income Phase: the walk opens the phase
    // with the mat the seat already has.
    const phaseBefore = state.turn.phase;
    const roundBefore = state.prestigeScoredRound;
    state.turn.phase = 'income';
    state.mats[0].papalController = true;
    act(0, { t: 'scorePrestige' }, { must: false });
    state.turn.phase = phaseBefore;
    void roundBefore;

    // §15.2 «Change State Religion» (V22): the fourth Cleanup closed Age I, so the
    // printed "from Age II onwards" now holds. The walk gives the seat a Turn of
    // the Action Phase to take it, and reads the printed price afterwards.
    put('action');
    state.mats[0].religion = 'catholic';
    state.mats[0].prestige = Math.max(state.mats[0].prestige, 4);
    act(0, { t: 'stateReligion', religion: 'protestant' }, { must: false });

    // M8 (solo-bot §p. 1-9): a bot at the table. The walk seats one on the third
    // place after the four human Rounds, because a bot's Pass pays Bot Power and
    // those Rounds have their own prices. The lobby is put back for the seating,
    // the Action Phase is opened by hand, and the bot's Turns are stepped the way
    // the host steps them. The seat is seated before the Realm retires below, so
    // the leave still has a mat to leave.
    state.phase = 'lobby';
    state.turn.phase = 'draw';
    const seatTwoRealm = state.seats.find(x => x.seat === 2).realm;
    state.seats.find(x => x.seat === 2).realm = null;
    state.seats.find(x => x.seat === 2).ready = false;
    act(0, { t: 'botSeat', seat: 2, realm: seatTwoRealm, level: 'Hard' });
    state.phase = 'play';
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.turn.final = false;
    state.mats[2].hasPassed = false;
    state.mats[2].eventsTaken = 0;
    // One Turn of the bot is a chain of steps, so the clock is handed back to the
    // bot before every one of them: the walk is about reach, not about the ladder.
    const botTurn = (cmd, who = 2, opts = {}) => {
        state.turn.phase = 'action';
        state.turn.seat = 2;
        state.turn.final = false;
        state.mats[2].hasPassed = false;
        return act(who, cmd, Object.assign({ must: false }, opts));
    };
    // A whole Turn of the chart, step by step, until the bot hands the clock over.
    for (let i = 0; i < 6 && state.turn.seat === 2; i++) botTurn({ t: 'botTurn' }, 0);
    // The host's whole-Tick (botTurnAll) runs the whole Turn in one click; this
    // walk drives the chart step by step on purpose, so the Tick is reached
    // with the clock on a human seat — its printed answer there is the refusal.
    state.turn.seat = 0;
    act(0, { t: 'botTurnAll' }, { must: false, reached: true });
    state.turn.seat = 2;
    // The commands of the chart a driven Turn does not always reach: a card of a
    // chart this slice does not carry, the score of node 8, the Event by the die,
    // the Pass that pays Bot Power, the defence and the siege.
    botTurn({ t: 'botCard', id: '09' });
    botTurn({ t: 'botScore' });
    botTurn({ t: 'botEvent' }, 2, { reached: true });
    botTurn({ t: 'botPass' });
    botTurn({ t: 'botDefend' });
    botTurn({ t: 'botSiege' }, 2, { reached: true });
    botTurn({ t: 'botAction', action: 'Colonize' }, 2, { reached: true });
    // V28 (solo-bot §p. 10): the Military chart's own steps. The Area is read off
    // the walk's own map, not invented: a neighbour of England's land, and the
    // Army the bot really keeps.
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.turn.final = false;
    state.mats[2].hasPassed = false;
    state.mats[2].botChart = 'military';
    const england = [...new Set(state.mats[2].towns.map(t => t.area))];
    // A neighbour of England's land, and a Realm there that is neither England
    // itself nor its Ally (a War on an Ally is refused by the same page, p. 6).
    const allied = new Set(state.mats[2].alliances || []);
    const nextArea = england.flatMap(a => state.adjacency[a] || []).find(a => !england.includes(a));
    const foe = Object.values(state.mats).find(m => m.id !== state.mats[2].id
        && !allied.has(m.id) && nextArea && [...new Set(m.towns.map(t => t.area))].includes(nextArea));
    act(2, { t: 'botClaim', area: nextArea || england[0] }, { must: false });
    // The prior chart may have deployed the entire reserve. Returning a Bot
    // miniature at Peace does NOT refund those Units. Prepare one recruitable
    // Regular by transferring an existing Unit, preserving total Manpower.
    const recruiting = state.mats[2];
    if (!recruiting.manpowerAvailable) {
        const from = recruiting.armies.find(a => a.units.some(u => Data.ARMY.LAND.includes(u.type) && !u.mercenary && !u.allied && u.count > 0));
        assert.ok(from, 'one existing Regular is available for the recruitment fixture');
        const unit = from.units.find(u => Data.ARMY.LAND.includes(u.type) && !u.mercenary && !u.allied && u.count > 0);
        recruiting.manpowerAvailable = P.env.get('takeUnits')(recruiting, from.where, unit.type, 1, false);
    }
    act(2, { t: 'botRecruit', count: 1, cost: 1 });
    // Exercise a NEW off-map Land Army. Defend may already have placed the
    // existing Army, and a Ship is never a substitute for an Army (p. 5).
    const marching = state.mats[2].armies.find(a => a.units.some(u => Data.ARMY.LAND.includes(u.type) && u.count > 0));
    assert.ok(marching, 'Recruit provided a Land Army');
    const destination = england.find(a => a !== marching.where);
    assert.ok(destination, 'England has another own Area for placement');
    marching.onMap = false;
    act(2, { t: 'botMarch', from: marching.where, to: destination, place: true });
    assert.equal(state.mats[2].armies.find(a => a.where === destination).onMap, true);
    act(2, { t: 'botEndChart' }, { must: false, reached: true });
    botTurn({ t: 'botDeclareWar', realm: foe ? foe.id : 'france', cost: 1 });

    // V31 (solo-bot §p. 11): the Diplomacy chart's own steps. The Areas are read
    // off the walk's own board — the Capital Areas of Realms without a player —
    // and the target of the marriage is a Realm with no token against it yet.
    const partner = ['scotland', 'portugal', 'holland'].find(id => !(state.mats[2].alliances || []).includes(id));
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.turn.final = false;
    state.mats[2].hasPassed = false;
    state.mats[2].botChart = 'diplomacy';
    const home = [...new Set(state.mats[2].towns.map(t => t.area))][0] || 'EAST ANGLIA';
    act(2, { t: 'botInfluence', area: home, count: 2 }, { must: false });
    act(2, { t: 'botAlliance', realm: partner || 'scotland', area: home }, { must: false });
    act(2, { t: 'botMarriage', realm: partner || 'scotland' }, { must: false });
    act(2, { t: 'botAnnex', realm: 'scotland' }, { must: false, reached: true });
    act(2, { t: 'botCovert', target: partner || 'scotland', area: home }, { must: false, reached: true });
    act(2, { t: 'botSpendInfluence', area: home, count: 2 }, { must: false, reached: true });
    // V34 (solo-bot §p. 12): the Papal Curia chart's own steps — a Cardinal, a
    // Crusade into a Muslim Area, and the Excommunication of an Opponent.
    state.mats[2].botChart = 'papal';
    act(2, { t: 'cardinal', realm: state.mats[2].id }, { must: false });
    act(2, { t: 'papalAction', action: 'crusade', area: home }, { must: false, reached: true });
    act(2, { t: 'papalAction', action: 'excommunicate', realm: partner || 'scotland' }, { must: false, reached: true });
    state.mats[2].botChart = null;
    // V35 (solo-bot §p. 12): the Naval chart's own steps — a Ship to sea, the
    // Pirates of a node, the Trade share the bot reads, and the hand-over to
    // Explore. Every Area and Zone is read off the walk's own board.
    state.turn.phase = 'action';
    state.turn.seat = 2;
    state.turn.final = false;
    state.mats[2].hasPassed = false;
    state.mats[2].botChart = 'naval';
    const zone = (P.env.get('EUBotNaval').portZones(state, state.mats[2])[0])
        || Object.keys(state.seaAdjacency || {})[0] || null;
    const abroad = state.mats[2].armies.find(a => String(a.where).indexOf('port:') === 0);
    const openZone = zone || (state.adjacency && Object.keys(state.adjacency)[0]) || null;
    act(2, { t: 'botNaval', action: 'place', zone: openZone }, { must: false, reached: true });
    act(2, { t: 'botNaval', action: 'battle', zone: abroad ? String(abroad.where) : '' }, { must: false, reached: true });
    act(2, { t: 'botNaval', action: 'pirates', node: 'genoa' }, { must: false, reached: true });
    act(2, { t: 'botNaval', action: 'trade', card: 'T01-1', node: 'genoa' }, { must: false, reached: true });
    act(2, { t: 'botNaval', action: 'explore' }, { must: false, reached: true });
    state.mats[2].botChart = null;

    // V36 (rules/05 p.15-16, §5.3, §7.2, §17.4, solo-bot §p.13-14): the commands of
    // the paper that no earlier step of the walk reached. Each is given the Turn
    // and the printed price it needs, and reads the answer the rule itself gives.
    const FOCUS = P.env.get('EURulesData').FOCUS_ACTION;
    put('action');
    act(0, { t: 'changeFocus', to: 'adm' }, { must: false, reached: true });
    act(0, { t: 'swapIdea', idea: 'ADM-IDEA-02', replacement: 'ADM-IDEA-03' }, { must: false, reached: true });
    state.mats[0].stability = 0;
    act(0, { t: 'increaseStability' }, { must: false, reached: true });
    // Cut Ties returns what is on the mat: the Influence and Claim the walk has,
    // read from the mat rather than invented.
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    const heldInfluence = (state.mats[0].influence || []).map(i => i.area).filter(Boolean);
    const heldClaims = (state.mats[0].claims || []).map(c => (typeof c === 'string' ? c : c.area)).filter(Boolean);
    act(0, { t: 'cutTies', influence: heldInfluence, claims: heldClaims,
        alliances: (state.mats[0].alliances || []).slice() }, { must: false, reached: true });
    // Fabricate Claims (p.15): a neighbour Area of the Realm's own land, at the
    // printed 1 Dip — or the Battleground price when the Area is one (§17.4).
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].hasPassed = false;
    state.mats[0].monarch.dip = 9;
    const claimArea = [...new Set(state.mats[0].towns.map(t => t.area))]
        .flatMap(a => state.adjacency[a] || [])[0] || 'ARAGON';
    act(0, { t: 'fabricateClaims', area: claimArea, count: 1 }, { must: false, reached: true });
    // §17.4: the deck dealt by the host, then the top card activated.
    act(0, { t: 'activatePowerStruggle' }, { must: false, reached: true });
    // An Event symbol the build has no replacement for: the command is the host's
    // and reads a dead face out of its own book.
    act(0, { t: 'replaceDeadPaper', limit: 1 }, { must: false, reached: true });

    // --- the bot's own chart commands (§p.13-14) ---------------------------
    // The bot seat exists from M8 above; these are the chart steps a driven Turn
    // does not always reach, so each is given its own Turn the way the host gives
    // one — the bot's power is topped up, since a chart step costs it.
    const botStep = (cmd) => {
        state.turn.phase = 'action';
        state.turn.seat = 2;
        state.turn.final = false;
        state.mats[2].hasPassed = false;
        state.mats[2].botPower = Math.max(state.mats[2].botPower || 0, 6);
        state.mats[2].botSpent = 0;
        return act(2, cmd, { must: false, reached: true });
    };
    // §p.14 узлы 1-4: a Focus cube, its milestone, a Core in a whole Area, a
    // conversion, the State Religion, a research, and the removal of Unrest.
    // §p.14 «Milestone»: the chart closes a printed Milestone of its own Focus, so
    // the walk hands it one the book carries and the seat has not scored yet.
    const openMark = (state.milestones || []).find(m => !(m.scored || []).includes(2));
    if (openMark) botStep({ t: 'botMilestone', id: openMark.id });
    const botFocusName = (P.env.get('EUBotAdmin').FOCUSES || [])[0];
    if (botFocusName) {
        botStep({ t: 'botFocus', focus: botFocusName, amount: 1 });
        botStep({ t: 'botScoreFocus', focus: botFocusName });
    }
    const whole = [...new Set(state.mats[2].towns.map(t => t.area))]
        .find(a => R.ownsAllProvinces(state, state.mats[2].id, a));
    botStep({ t: 'botCore', area: whole || [...new Set(state.mats[2].towns.map(t => t.area))][0] });
    const botAreas = [...new Set(state.mats[2].towns.map(t => t.area).filter(Boolean))];
    botStep({ t: 'botClearUnrest', areas: botAreas.slice(0, 2) });
    botStep({ t: 'botConvert', area: botAreas[0] });
    botStep({ t: 'botStateReligion', religion: state.mats[2].religion === 'catholic' ? 'protestant' : 'catholic' });
    // §p.13-14: a face of the bot's own Age it has not researched yet.
    const botBook = R.displayOf(state);
    const botFace = ['adm', 'dip', 'mil'].flatMap(d => botBook.display[d] || [])
        .find(id => !(botBook.researched[id] || []).includes(2));
    if (botFace) botStep({ t: 'botResearch', idea: botFace });
    // §p.13: the Explore chart, then the Covert action against an Opponent.
    botStep({ t: 'botExplore', action: 'quest' });
    // DD p. 24: the special Military Actions of the new Bot Realms; a Realm
    // without that printed row answers with the refusal, which the walk reaches.
    botStep({ t: 'botRaid' });
    botStep({ t: 'botCleanseHeresy' });
    const spyTarget = Object.values(state.mats).find(m => m && m.id !== state.mats[2].id);
    if (spyTarget) botStep({ t: 'botSpy', target: spyTarget.id, area: [botAreas[0]] });

    // V25 (§21): a Realm leaves the table at the end of a Round, in Cleanup, after
    // its Wars are resolved. The walk gives the third seat's Realm the leave; its
    // Towns stay on the map as an NPR, which is the shape of the rule itself.
    put('cleanup');
    act(0, { t: 'retire', realm: state.mats[2].id }, { must: false });
    assert.ok(Array.isArray(state.retired));

    // Table commands, outside the clock; undo is last, because the server, not
    // the rule, is what turns it back.
    act(2, { t: 'say', text: 'обход закончен' });
    act(0, { t: 'undo', steps: 1 });

    // Separate legal situations for commands that the four-round war walk
    // cannot naturally keep available at the same time. These still traverse
    // the public command schemas and draw every panel after each success.
    const walked = P.State.clone(state), restore = P.env.get('restoreRuleState');
    restore(state, P.State.create({ seed: 37 }));
    state.seats = [{ seat: 0, name: 'Host', host: true, connected: true }];
    act(0, { t: 'setScenario', id: 'S1-05' }); act(0, { t: 'pickRealm', realm: 'france' });
    act(0, { t: 'dropRealm' }); act(0, { t: 'pickRealm', realm: 'austria' });
    act(0, { t: 'pickSetupPower', power: { adm: 1, dip: 1, mil: 1 } });
    restore(state, contentTable(['austria', 'france', 'castile']).s);
    const m = state.mats[0]; m.emperor = true; m.imperialAuthority = 3; m.stability = 2;
    for (const name of P.env.get('EUGeography').area('BOHEMIA', state).provinces) {
        const p = P.env.get('EUGeography').province(name, state);
        m.towns.push({ name: p.name, area: p.area, size: p.size });
    }
    act(0, { t: 'coreToken', area: 'BOHEMIA' });
    state.turn.phase = 'draw'; m.missions = [];
    const nextMission = R.missionCandidates(state, m)[0];
    act(0, { t: 'swapMission', replacement: nextMission.id });
    state.turn.phase = 'action'; state.turn.seat = 0;
    m.missions = [{ id: 'GENERIC-r02c07' }];
    act(0, { t: 'scoreMission', id: 'GENERIC-r02c07', reward: '1' });
    act(0, { t: 'leaveHre', area: 'BOHEMIA' }); act(0, { t: 'rejoinHre', area: 'BOHEMIA' });
    act(0, { t: 'electEmperor' }); act(0, { t: 'nprEmperor', roll: 6 });
    state.wars = [{ id: 'walk-cta', attacker: 'austria', defender: 'france' }];
    m.alliances = ['milan', 'castile']; m.influence = [{ area: 'LOMBARDY', value: 3 }];
    state.pendingWar = { war: 'walk-cta', of: 'austria' };
    act(0, { t: 'callToArms', realm: 'milan' });
    state.pendingWar = { war: 'walk-cta', of: 'austria', ally: 'castile' };
    state.mats[2].alliances = ['austria']; act(2, { t: 'ctaAnswer', from: 'austria', accept: true });
    state.wars = []; state.turn.seat = 0; state.pendingWar = null;
    m.alliances = ['saxony']; m.influence = [{ area: 'SAXONY', value: 5 }];
    for (const other of Object.values(state.mats)) if (other !== m) other.influence = [];
    act(0, { t: 'subjugate', realm: 'saxony' });
    state.turn.seat = 0; m.monarch.mil = 9; m.display = [{ id: 'MIL-05-1', uses: 4, used: 0 }];
    act(0, { t: 'useDisplay', id: 'MIL-05-1', reward: 'manpower' });
    // A stable coast/War fixture rather than relying on random events to leave
    // a usable Fleet and an optional War after the four-round campaign.
    restore(state, contentTable(['castile', 'france', 'england']).s);
    const sailor = state.mats[0], port = sailor.towns.map(t => P.env.get('EUGeography').port(t.name, state)).find(p => p?.seas.length);
    assert.ok(port); sailor.monarch.mil = 9;
    sailor.armies = [{ where: 'port:' + port.province, units: [{ type: 'lightShip', count: 1, mercenary: false }] }];
    sailor.units = sailor.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
    act(0, { t: 'naval', to: port.seas[0], lines: [{ from: 'port:' + port.province, type: 'lightShip', count: 1 }] });
    state.turn.phase = 'peace'; state.turn.step = 'D';
    state.wars = [{ id: 'walk-remaining', attacker: 'castile', defender: 'france' }];
    const occupied = state.mats[1].towns.find(t => !t.capital);
    occupied.occupiedBy = { seat: 0, realm: 'castile', size: occupied.size };
    sailor.occupied = [{ name: occupied.name, owner: 'france', size: occupied.size }];
    act(0, { t: 'peacePass' }); act(1, { t: 'peacePass' });
    assert.equal(state.wars.length, 1, 'both declined optional Peace');
    // Separate legal fixtures for commands whose strict preconditions (peacetime,
    // exact Peace phase step, open diplomatic offer, NPR adjacency or advisor slot)
    // are not guaranteed to align during the four-round war walk above.
    restore(state, contentTable(['castile', 'france', 'england']).s);
    const fx0 = state.mats[0];
    const readyTurn = (seat = 0) => {
        state.turn.phase = 'action'; state.turn.seat = seat; state.turn.final = false;
        state.turn.reach = null; state.turn.influencePlaced = {}; state.turn.influenceActions = {};
        state.mats[seat].hasPassed = false; state.mats[seat].hasTakenTurn = false;
    };
    state.wars = []; state.battles = []; state.contentEvent = null;
    for (const om of Object.values(state.mats)) { om.influence = []; om.alliances = []; om.marriages = []; }
    fx0.monarch = { adm: 3, dip: 6, mil: 3 }; fx0.ducats = 60;
    readyTurn(0); act(0, { t: 'influence', area: 'PORTUGAL', count: 2 });
    fx0.influence = [{ area: 'PORTUGAL', value: 3 }];
    readyTurn(0); act(0, { t: 'forgeAlliance', realm: 'portugal' });
    readyTurn(0); act(0, { t: 'royalMarriage', realm: 'france' });
    readyTurn(0); act(0, { t: 'alliance', realm: 'france' });
    readyTurn(0); act(0, { t: 'diplomacy', realm: 'england', marriage: true }, { settle: false });
    assert.equal(state.contentEvent?.source, 'diplomacy');
    act(0, { t: 'withdrawDiplomacy', event: state.contentEvent.id });
    const advisorCard = (P.env.get('EU_DATA').cards.cards || []).find(c => c.character?.kind === 'advisor');
    assert.ok(advisorCard, 'an advisor card exists for appoint/fireCharacter');
    state.hands[0] = [{ id: advisorCard.id, instance: 'walk-advisor', paid: true }];
    fx0.advisors = [];
    readyTurn(0); act(0, { t: 'appoint', instance: 'walk-advisor' });
    act(0, { t: 'fireCharacter', who: 'advisor', type: advisorCard.character.type });
    act(0, { t: 'unrest' });
    act(0, { t: 'placeRebels', area: 'CASTILE', count: 1, realm: 'castile' });
    act(0, { t: 'rollRebels' }, { must: false, reached: true });
    state.turn.phase = 'peace'; state.turn.step = 'C'; state.peace = {};
    act(0, { t: 'rebelSiege' });
    restore(state, contentTable(['castile', 'france', 'england']).s);
    const nf0 = state.mats[0];
    const nprId = Npr.realms().map(r => r.id).find(id => Npr.mcSources(state, id, Npr.areaNames(state, id)[0] || '').length);
    const nprArea = Npr.areaNames(state, nprId)[0];
    state.wars = [{ id: 'walk-npr', attacker: 'castile', defender: nprId, npr: true }];
    state.turn.nprCapacity = { mc: {}, nc: {}, plan: {} }; state.turn.hostileAtStart = {};
    nf0.armies = [{ where: nprArea, onMap: true, units: [{ type: 'infantry', count: 3, mercenary: false }] }];
    nf0.units = nf0.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
    readyTurn(0); act(0, { t: 'defendNpr', where: nprArea, npr: nprId });
    state.battles = []; state.contentEvent = null;
    const seaZones = (P.env.get('EU_DATA').geography.seas.zones || []).map(z => z.name);
    const seaPair = Npr.realms().map(r => r.id).filter(id => Npr.isNpr(state, id))
        .flatMap(id => seaZones.filter(z => Npr.nc(state, id, z).nc > 0).map(z => ({ id, z })))[0];
    assert.ok(seaPair, 'an NPR with naval capacity exists for defendNprSea');
    if (seaPair.id !== nprId) state.wars.push({ id: 'walk-npr-sea', attacker: 'castile', defender: seaPair.id, npr: true });
    state.turn.nprCapacity = { mc: {}, nc: {}, plan: {} }; state.turn.hostileAtStart = {};
    nf0.armies.push({ where: seaPair.z, onMap: true, units: [{ type: 'lightShip', count: 2, mercenary: false }] });
    nf0.units = nf0.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
    readyTurn(0); act(0, { t: 'defendNprSea', where: seaPair.z, npr: seaPair.id });
    state.battles = []; state.contentEvent = null;
    state.turn.phase = 'peace'; state.turn.step = 'B'; state.peace = {};
    act(0, { t: 'nprInvade' });
    restore(state, contentTable(['castile', 'france', 'england']).s);
    state.wars = []; state.battles = []; state.contentEvent = null;
    for (const om of Object.values(state.mats)) { om.influence = []; om.alliances = []; om.marriages = []; }
    state.seats[2].bot = true;
    Object.assign(state.mats[2], { bot: true, botChart: 'diplomacy', botPower: 6, alliances: [], marriages: [], influence: [] });
    const botPartner = ['scotland', 'portugal', 'navarra'].find(id => Npr.isNpr(state, id) && !(state.mats[2].alliances || []).includes(id));
    readyTurn(2); act(2, { t: 'botAlliance', realm: botPartner });
    readyTurn(2); act(2, { t: 'botMarriage', realm: botPartner });
    // The Shia-only income ability needs a Book IV table and an owned small
    // Town in India & Arabia; the ordinary four-Round walk has neither.
    restore(state, contentTable(['persia', 'france', 'england'], 'S4-03').s);
    const basra = P.env.get('EUGeography').province('Basra', state);
    state.mats[0].towns = [{ name: basra.name, area: basra.area, size: 'small' }];
    state.mats[0].religion = 'shia'; state.mats[0].ducats = 2;
    state.turn.phase = 'income'; state.turn.seat = 0;
    act(0, { t: 'shiaDevelop', province: 'Basra' });
    restore(state, walked);

    // --- what the walk was for: every command was really reached -------------
    const missed = Object.keys(R.INTENTS).filter(name => !used.has(name) && name !== 'undo');
    assert.equal(missed.length, 0, 'обход не выполнил: ' + missed.join(', ') + ' | ' + refused.slice(mark).join(' | '));
    for (const [tab] of P.App.TABS) {
        if (tab === 'icons') continue;
        assert.ok(used.has(tab), `вкладка «${tab}» ни разу не собрана`);
    }
    // The four Rounds really were played: each Cleanup wrote its report and the
    // fourth one closed the first Age.
    assert.equal(state.rounds.length, ROUNDS);
    assert.ok(state.rounds.at(-1).endedAge, 'четвёртая уборка закрыла эпоху');
    assert.equal(state.turn.age, 2);
    assert.equal(state.turn.round, 1);
    // A refusal is data, not silence: the walk keeps the reasons the engine gave.
    assert.ok(refused.length > 0, 'обход ни разу не получил отказа — сценарий слишком снисходителен');
});
