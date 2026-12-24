// Bots see exactly the per-seat view a human gets and act through the same apply().
// botCommand(view, opts) returns one command or null: route planning to the best goal on the map,
// fight readiness by «hand + deck», phase III buying by deck fit (see docs/witcher/02-decisions.md).
import { CARDS, LOC, ADJ, MONSTER, homeOf, skillVal } from './engine/util.mjs';
import { LOC_ACTIONS, SCHOOLS, ELIXIR_LIMIT, SPEC_TABLE, isMage } from './data/rules-data.mjs';
import { autoReroll } from './engine/turn.mjs';
import { linkIndex, comboTotals, comboError, elixirError } from './engine/fight.mjs';
import { movePaymentError } from './engine/turn.mjs';
import { findChain } from './engine/vuln.mjs';
import { trainCost, hasWitcherTrophy } from './engine/effects.mjs';
import { ARMOR } from './data/legend-data.mjs';
import { freeNeighbours } from './engine/legend.mjs';
import { seaEdges, dagonUp, dagonLocOpen } from './engine/skellige.mjs';

/** «Чародеи»: a mage card — fitted on ~36 000 bot fights with random decks (it14): the base damage
 *  and the barrier win fights (a mage has no shield — the barrier is its only defence), the paid
 *  extras, energy and draw barely matter. Units: 1 damage = 3. */
const mageCardValue = (c) => {
    const f = c.fx, x = c.extra ? c.extra.fx : {};
    return (f.dmg || 0) * 3 + (f.barrier || 0) * 3.5 + (x.barrier || 0) * 1.8
        + ((x.dmg || 0) + (x.dmgE ? 2 : 0)) * 0.4 + (f.energy || 0) * 0.3 + ((f.draw || 0) + (x.draw || 0) / 2) * 0.3
        + (f.top ? 0.3 : 0) + c.links.reduce((a, l) => a + 0.5 + (l.fx.dmg || 0) * 0.5, 0);
};
export const cardValue = (id) => {
    const c = CARDS[id];
    if (!c) return 0;
    if (c.mageCard) return mageCardValue(c);
    const f = c.fx;
    // «По следу монстра»: dice, Река гнева, any colour; «убрать карту» cost counts as 3.
    return (f.dmg || 0) * 3 + (f.shield || 0) * 2 + (f.draw || 0) + (f.top ? 2 : 0) + c.links.length * 1.5 + (c.burn ? 3 : c.cost)
        + (f.dice ? 6 : 0) + (f.river ? 5 : 0) + (c.any ? 2 : 0) + (f.fixedDraw != null ? -2 : 0) + (c.onDiscard ? 1 : 0)
        // «Чародеи»: barrier, energy, energy-scaled symbols, the paid extra effect.
        + (f.barrier || 0) * 1.5 + (f.energy || 0) * 1.5 + (f.dmgE ? 5 : 0) + (f.barrierE ? 3 : 0) + (f.drawE ? 2 : 0) + (f.anyDiscard ? 3 : 0)
        + (c.extra ? 1.5 : 0);
};

/** «Чародеи»: the best mage combo — chains through printed links or a paid any-colour link, and
 *  the best set of energy payments for the extras (all subsets of up to 4 such cards, else greedy).
 *  Returns the ids array with `.pay` (indices). */
function bestMageCombo(view, p, useW = false) {
    const f = view.fight;
    const hand = p.hand;
    const forced = f.cur && f.cur.forcedFirst && hand.includes(f.cur.forcedFirst) ? f.cur.forcedFirst : null;
    const onlyOne = !!(f.cur && f.cur.onlyOne);
    const maxLen = f.cur && f.cur.r && f.cur.r.maxCombo != null ? f.cur.r.maxCombo : 7;
    let best = { ids: [], pay: [], wlink: null, score: -Infinity };
    // Weights checked in isolated bot fights (it14): barrier 0.7–2.5 and energy 0–0.8 per point
    // change the win rate by less than the noise, energy 1.5 loses ~20 % of the fights.
    const score = (t) => (t.dmg * 3 + Math.min(t.barrier || 0, 4) * 1.4 + (t.energyEnd || 0) * 0.8
        + (t.fixedDraw != null ? -4 : (t.draw + (t.drawE || 0) * (t.energyEnd || 0)) * 1.2) + t.top + (t.anyDiscard || 0) * 1.5 + t.ret.length * 2 + Math.min(t.shield, 4) * 0.5);
    const tryChain = (chain, wlink) => {
        const extras = chain.map((id, i) => (CARDS[id].extra ? i : -1)).filter(i => i >= 0);
        const sets = [];
        if (extras.length <= 4) for (let m = 0; m < (1 << extras.length); m++) sets.push(extras.filter((_, k) => m & (1 << k)));
        else { sets.push([]); sets.push(extras); }
        for (const pay of sets) {
            if (comboError(view, p, chain, { pay, wlink })) continue;
            const s = score(comboTotals(view, p, chain, { pay, wlink })) - (wlink != null ? W_COST : 0);
            if (s > best.score) best = { ids: chain.slice(), pay, wlink, score: s };
        }
    };
    let budget = useW ? 1500 : 600;
    const dfs = (chain, rest, wlink) => {
        if (budget-- <= 0) return;
        if (chain.length) {
            if (forced && chain[0] !== forced) return;
            tryChain(chain, wlink);
            if (onlyOne || chain.length >= maxLen) return;
        }
        for (const id of rest) {
            const prev = chain.length ? CARDS[chain[chain.length - 1]] : null;
            const linked = !prev || linkIndex(prev, CARDS[id]) >= 0 || !!(prev.extra && prev.extra.fx.anyLink) || !!prev.fx.anyLink;
            if (linked) dfs([...chain, id], rest.filter(x => x !== id), wlink);
            // Трофей Цири: a printed link of the previous card counts as the colour of this one.
            else if (useW && wlink == null && prev.links.length) dfs([...chain, id], rest.filter(x => x !== id), chain.length);
        }
    };
    dfs([], hand, null);
    const out = best.ids.slice();
    out.pay = best.pay;
    out.wlink = best.wlink;
    out.score = best.score;
    return out;
}
/** «Чародеи»: what the best combo of this turn loses when `n` energy is spent outside it first
 *  («Молнии», Кащей's «энергия −1 → урон»): the paid extras it can no longer afford and the
 *  energy left at the end (in the combo score's units: 1 damage = 3). */
function energyLoss(view, p, n) {
    if (p.shield < n) return Infinity;
    return bestMageCombo(view, p).score - bestMageCombo(view, { ...p, shield: p.shield - n }).score;
}
/** «Молнии» (Альзур): the expected damage of the die + the level modifier, in combo-score units. */
function lightningValue(p) {
    const [mod] = SPEC_TABLE.alzur[Math.max(0, p.skills.spec - 1)];
    let ev = 0;
    for (let r = 1; r <= 6; r++) { const v = r + mod; ev += (v >= 6 ? 3 : v >= 4 ? 2 : v >= 2 ? 1 : 0) / 6; }
    return ev * 3;
}

/** Best combo by DFS over the hand (at most ~7 cards, cheap). With Цири's «Старшая Кровь»
 *  available, one link of the chain may be the any-colour blood link: returns { ids, blood }. */
/** Трофей Цири and «Старшая Кровь» are once per fight: a link through them must gain more than
 *  this (in combo-score units, 1 damage = 3) to be spent now rather than in a later turn. */
const W_COST = 2.5;
/** Best combo by DFS over the hand. `useBlood` — Цири's «Старшая Кровь» is available: returns
 *  { ids, blood }. `useW` — the Ciri trophy is available: one printed link of a card may count as
 *  the colour of the next card; its index is `ids.wlink` (null when not used). */
export function bestCombo(view, p, useBlood = false, useW = false) {
    if (isMage(p)) { const ids = bestMageCombo(view, p, useW); return useBlood ? { ids, blood: null } : ids; }
    const hand = p.hand;
    const f = view.fight;
    const forced = f.cur && f.cur.forcedFirst && hand.includes(f.cur.forcedFirst) ? f.cur.forcedFirst : null;
    // Special attacks («Уязвимости и особые атаки») may forbid cards: only legal chains count,
    // and with no legal card at all the combo is empty.
    let best = { ids: [], blood: null, wlink: null, score: -Infinity };
    // Whole-fight limits (Пугач: at most 3 colours, legendary abilities) are checked the same way.
    const restricted = !!(f.cur && f.cur.r && Object.keys(f.cur.r).length) || !!(MONSTER[f.mon] && MONSTER[f.mon].legend) || !!(f.whole && Object.keys(f.whole).length);
    const legendFight = !!(f && MONSTER[f.mon] && MONSTER[f.mon].legend);
    // The legend's armor absorbs the first N points of every witcher turn (f.cur.armor), and a
    // few legends cap the damage per turn — only the net damage counts, and cards that cannot
    // get through the armor are better kept for one bigger combo (the armor eats per turn, so
    // two small combos pay it twice).
    const armorNow = legendFight ? ((f.cur && f.cur.armor) || 0) : 0;
    const capNow = legendFight && f.cur && f.cur.r && f.cur.r.dmgCap != null ? f.cur.r.dmgCap : Infinity;
    const score = (ids, blood, wlink) => {
        const t = comboTotals(view, p, ids, { blood, wlink });
        // Blood is once per fight: only spend it for a real gain.
        const diceEv = t.dice.reduce((a, d) => a + (d.kind === 'aard' ? 1 : 2.67), 0);
        const net = Math.min(Math.max(0, t.dmg + diceEv - armorNow), capNow);
        // The legendary hunt: a point of shield is a card the monster's hit does not discard
        // (hits eat the shield first, then the deck), so shield is worth a damage point there —
        // but the engine clamps shield at maxShield = skillVal(defense), so only the room
        // below the cap counts; scoring beyond it would buy shield the fight cannot hold.
        const shRoom = Math.max(0, (isMage(p) ? 4 : skillVal(p, 'defense')) - p.shield);
        const sh = legendFight ? Math.min(t.shield, shRoom) * 3 : Math.min(t.shield, 4 - p.shield) * 2;
        return net * 3 + sh + (t.fixedDraw != null ? -4 : t.draw * 1.2) + t.top + t.ret.length * 2 - (blood != null ? W_COST : 0) - (wlink != null ? W_COST : 0);
    };
    // Both any-colour links make every order of the hand a chain: the search is capped.
    let budget = 20000;
    const hold = (id) => legendFight && CARDS[id].onDiscard && CARDS[id].onDiscard.dmg;
    const dfs = (chain, rest, blood, wlink, allowHold) => {
        if (budget-- <= 0) return;
        if (chain.length) {
            if (forced && chain[0] !== forced) return;
            if (restricted && comboError(view, p, chain, { blood, wlink })) return;
            const s = score(chain, blood, wlink);
            if (s > best.score) best = { ids: chain.slice(), blood, wlink, score: s };
            if (f.cur && f.cur.onlyOne) return;
        }
        const last = chain.length ? CARDS[chain[chain.length - 1]] : null;
        for (const id of rest) {
            // «Контратака»:2 damage whenever an enemy attack discards it from hand or deck —
            // the legend attacks every turn, so in the legendary hunt the card is worth more
            // waiting in the piles than printed in a combo (the second pass below plays it
            // when nothing else chains).
            if (!allowHold && hold(id) && rest.some(x => !hold(x))) continue;
            const more = rest.filter(x => x !== id);
            const linked = !last || linkIndex(last, CARDS[id]) >= 0;
            if (linked) dfs([...chain, id], more, blood, wlink, allowHold);
            if (last && useBlood && blood == null) dfs([...chain, id], more, chain.length, wlink, allowHold);
            // Трофей Цири: the strongest printed link of the previous card takes this card's colour
            // (also worth it when a weaker link of the right colour exists).
            if (last && useW && wlink == null && last.links.length) dfs([...chain, id], more, blood, chain.length, allowHold);
        }
    };
    dfs([], hand, null, null, false);
    if (!best.ids.length && hand.length && legendFight) {
        // Everything legal was a held trigger: play it after all (an empty combo is illegal
        // while the hand has a playable card).
        best = { ids: [], blood: null, wlink: null, score: -Infinity };
        budget = 20000;
        dfs([], hand, null, null, true);
    }
    const ids = best.ids.slice();
    ids.wlink = best.wlink;
    return useBlood ? { ids, blood: best.blood } : ids;
}

let R = Math.random;
export function botCommand(view, opts = {}) {
    R = opts.rand || Math.random;
    const me = view.you;
    const p = view.players[me];
    const pr = view.prompt;
    if (pr && pr.seat === me && !pr.foreign) return answerPrompt(view, p, pr);
    if (pr) return null;
    const f = view.fight;
    if (f && f.seat === me && f.stage === 'witcher') {
        // The alchemy skill caps the uses per fight, so the quota goes to the best potion first.
        // The damage engine — «Пурга» (one extra card in the combo) and «Зелье Петри» (discard 1
        // → 2 damage) — is the legendary hunt's: the armor absorbs a flat slice per turn, so the
        // bigger the turn, the more gets through. A normal fight spends them only to convert a
        // near kill into a trophy (each trophy tracks up, and every armor point off the legend is
        // worth more than a potion); otherwise only the hand-gated refills fire.
        const legendFight = !!(f && f.legend);
        const finishing = !legendFight && (f.lifeCount || 0) <= 6;
        // The potions and the bomb charges decide the one fight that must be won: spend them
        // when the fitted odds say the fight is real, or when the movement deck runs out and
        // hoarding them no longer buys anything. In the solo hunt a normal monster is worth a
        // trophy, not the inventory — the bombs stay holstered there unless the monster is
        // already in finishing range, because one bomb in the last legend attempt out-damages
        // the armor a track step would shave off.
        const worthIt = !legendFight || (view.legend && view.legend.moveDeck <= 1)
            || legendChance(view, p) >= 0.25;
        if (legendFight) {
            // The quota (alchemy skill, 1–4 per fight) is small, so the potions are tried in
            // damage order rather than pickup order: Пурга extends the combo (the armor eats a
            // flat slice per turn — the bigger the turn, the more gets through), then Петри's
            // damage, the refills, and the shield potions last.
            const prio = ['POTION-05', 'POTION-02', 'POTION-04', 'POTION-06', 'POTION-07', 'POTION-01'];
            if (worthIt) for (const id of prio) {
                const inst = p.elixirs.find(e => e.split('#')[0] === id);
                if (!inst || elixirError(view, p, inst)) continue;
                if (id === 'POTION-05' && p.hand.length < 3) continue;
                if (id === 'POTION-02' && p.hand.length < 3) continue;
                if (id === 'POTION-01' && p.shield >= 2) continue;
                if (id === 'POTION-04' && !(p.shield >= 1 && p.deckCount >= 4)) continue;
                return { t: 'elixir', id: inst };
            }
        } else for (const e of p.elixirs) {
            if (elixirError(view, p, e)) continue;
            const id = e.split('#')[0];
            if (!finishing) {
                if (id === 'POTION-06' || id === 'POTION-07') return { t: 'elixir', id: e };
                continue;
            }
            if (id === 'POTION-05' && p.hand.length >= 3) return { t: 'elixir', id: e };
            if (id === 'POTION-02' && p.hand.length >= 3) return { t: 'elixir', id: e };
            if (id === 'POTION-01' && p.shield < 2) return { t: 'elixir', id: e };
            if (id === 'POTION-06' || id === 'POTION-07') return { t: 'elixir', id: e };
            if (id === 'POTION-04' && p.shield >= 1 && p.deckCount >= 4) return { t: 'elixir', id: e };
        }
        // «Молнии» costs 1 energy: only when the die is worth more than what the combo loses.
        if (opts.options && opts.options.fight && !opts.options.fight.spec
            && (p.school !== 'alzur' || lightningValue(p) >= energyLoss(view, p, 1))) return { t: 'spec' };
        // Bombs: damage ones at once, «Самум» with a short hand, «Лунная пыль» when the shield is
        // low. «Северный ветер» (a life card out of the monster's pool) is kept for the legendary
        // hunt, where one card of its twenty decides races. A bomb spends the alchemy quota too
        // (bombUse in fight.mjs) — in the legend fight with elixirs in hand, at least one charge
        // stays for «Пурга»/«Зелье Петри»: the armor turns a one-damage bomb into nothing.
        const saveCharge = !!(f && f.legend) && p.elixirs.length > 0
            && skillVal(p, 'alchemy') - ((f && f.elixirsUsed) || 0) <= 1;
        for (const b of (opts.options && opts.options.fight && opts.options.fight.bombs) || []) {
            if (b.err) continue;
            if (saveCharge || !worthIt) continue;
            const id = b.id.split('#')[0];
            if (id === 'BOMB-04' && !(f && f.legend)) continue;
            if (id === 'BOMB-02' || id === 'BOMB-03' || id === 'BOMB-04') return { t: 'bomb', id: b.id };
            if (id === 'BOMB-01' && p.hand.length <= 3) return { t: 'bomb', id: b.id };
            if (id === 'BOMB-05' && p.shield <= 1) return { t: 'bomb', id: b.id };
        }
        // Equipment / companions: free damage at once, «discard 1 → 2 damage» with a full hand.
        const act = (opts.options && opts.options.fight && opts.options.fight.active || []).filter(a => !a.err);
        const gear = act.find(a => a.key === 'CONT79-14' || a.key === 'CONT79-20' || a.key === 'CONT79-56'
            || ((a.key === 'CONT79-15' || a.key === 'CONT79-01') && p.hand.length >= 3));
        if (gear) return { t: 'active', key: gear.key };
        // Кащей's vulnerabilities: the die at once; «shield −1 → damage» with shield to spare; a mage
        // pays energy when the damage is worth more than what the combo loses without it.
        const va = ((opts.options && opts.options.fight && opts.options.fight.vulnActs) || []).find(a => !a.err
            && (a.k === 'kDie' || (isMage(p) ? a.dmg * 3 >= energyLoss(view, p, a.cost) : p.shield >= 2)));
        if (va) return { t: 'vulnAct', i: va.i };
        const canBlood = !!(opts.options && opts.options.fight && opts.options.fight.blood === null);
        const canW = !!(opts.options && opts.options.fight && opts.options.fight.wlink === null);
        const best = bestCombo(view, p, canBlood, canW);
        const ids = canBlood ? best.ids : best, blood = canBlood ? best.blood : null;
        const cmd = { t: 'combo', ids: ids.slice() };
        if (ids.pay && ids.pay.length) cmd.pay = ids.pay;
        if (blood != null) cmd.blood = blood;
        if (ids.wlink != null) cmd.wlink = ids.wlink;
        return cmd;
    }
    const t = view.turn;
    if (!t || t.seat !== me || t.phase !== 1 || f) return null;
    const o = opts.options;
    if (!o) return null;
    // Quests: complete whenever standing on the location.
    const qd = (o.quests || []).find(q => !q.err);
    if (qd) return { t: 'quest', i: qd.i };
    if (t.afterExplore) {
        if (o.loc && !o.loc.err) { const a = locActionCommand(view, p, o.loc); if (a) return a; }
        return { t: 'endExplore' };
    }
    // Location action of the place we stand on (after moving): take it when it is useful.
    if (t.moved && o.loc && !o.loc.err) {
        const a = locActionCommand(view, p, o.loc);
        if (a) return a;
    }
    // Poker with a witcher met here: with spare gold, now and then (pp. 13–14).
    const wp = (o.pokers || []).find(x => !x.err);
    if (wp && p.gold >= 2 && R() < 0.5) return { t: 'wpoker', seat: wp.seat };
    // «Легендарная охота» first: the legendary monster here wins the game outright — it outranks
    // a normal fight standing at the same spot.
    const legOpt = o.phase2.find(x => x.id === 'legend' && !x.err);
    if (legOpt && legendEngage(view, p)) return { t: 'legend' };
    // Phase II right here when it is the best thing to do: a fight costs no more cards this way.
    const fightOpt = o.phase2.find(x => x.id === 'fight');
    const here = view.slots.find(s => s.mon && s.token === p.loc);
    if (fightOpt && !fightOpt.err && here && winChance(view, p, here) >= (raceCompleter(view, p) ? 0.3 : soloLegendRush(view, p) > 1 ? 0.45 : FIGHT_NOW)) return { t: 'fight' };
    // «Прогнать» (p. 5): 1 card — the monster leaves a ruin token right here, and ending phase I on
    // it gives its bonus (and −1 life of the monster in the fight; solo: −1 per 2 tokens).
    if (chaseWorth(view, p, p.loc) && o.chase && !o.chase.err) return { t: 'chase' };
    const duel = duelTarget(view, p, o);
    if (duel != null && (t.moved || !o.moves.length)) return { t: 'duel', seat: duel };
    // Route: the best goal on the map (monsters, quests, hunting tokens, useful actions), one
    // step along the shortest path; the turn loop calls us again after every step.
    const step = o.moves.length ? planStep(view, p, o) : null;
    if (step) return step;
    return phase2(view, p, o, fightOpt, here);
}

/** Phase II once the moving is over. */
function phase2(view, p, o, fightOpt, here) {
    const canFight = fightOpt && !fightOpt.err;
    const wc = canFight && here ? winChance(view, p, here) : 0;
    const med = o.phase2.find(x => x.id === 'meditate');
    const leg = o.phase2.find(x => x.id === 'legend' && !x.err);
    // The solo hunt: the skill trophy unlocks the third monster (one track step, one armor
    // point off the legend) — a free action, so it takes the turn before the fights that
    // would otherwise consume every phase II until the clock runs out. Never the last turns:
    // the third monster and the legend still need two of them.
    // The skill trophy is a free action and the armor point it unlocks decides the final fight —
    // take it as soon as the skill is at 5, even on the last movement card (the forced legend
    // fight still happens next turn, now with one armor point less).
    if (view.solo && view.legend && view.legend.moveDeck >= 1 && p.track < 4 && med && !med.err) return { t: 'meditate', trophy: med.trophies[0] };
    if (leg && legendEngage(view, p)) return { t: 'legend' };
    // On the clock's last cards a local monster is a detour: the turn goes to reaching the
    // legend (exploring refills the hand for the road payments when no step is affordable).
    const clockOut = view.solo && view.legend && view.legend.moveDeck <= 3
        && !(view.legend.loc === p.loc);
    if (canFight && !clockOut && wc >= (raceCompleter(view, p) ? 0.3 : soloLegendRush(view, p) > 1 ? 0.45 : 0.7)) return { t: 'fight' };
    const sea = o.phase2.find(x => x.id === 'skFight' && !x.err);
    if (sea && seaFoe(view) && winChance(view, p, { mon: seaFoe(view), terrain: 'joker' }) >= 0.5) return { t: 'skFight' };
    if (med && !med.err) return { t: 'meditate', trophy: med.trophies[0] };
    if (canFight && !clockOut && wc >= 0.3) return { t: 'fight' };
    const ex = o.phase2.filter(x => x.id.startsWith('explore-') && !x.err);
    if (ex.length) return { t: 'explore', deck: ex[Math.floor(R() * ex.length)].id === 'explore-city' ? 'city' : 'wild' };
    if (canFight) return { t: 'fight' };
    // Phase II is obligatory: when a witcher fight is the only action left, it is fought.
    const anyDuel = o.phase2.find(x => x.id.startsWith('duel-') && !x.err);
    if (anyDuel) return { t: 'duel', seat: anyDuel.seat };
    // A lost legendary fight still gives a ruin token (and the deck is reshuffled anyway).
    if (o.phase2.some(x => x.id === 'legend' && !x.err)) return { t: 'legend' };
    const skip = o.phase2.find(x => x.id === 'skipPhase2' && !x.err);
    if (skip) return { t: 'skipPhase2' };
    return null;
}
/** «Легендарная охота»: chance against the legendary monster — like winChance, with 20 life
 *  cards minus ruins, the first turn for any ruin, and the armor absorbing damage every turn. */
export function legendChance(view, p, handLoss = 0) {
    const L = view.legend;
    if (!L) return 0;
    const ruins = p.ruins ? p.ruins.length : (p.ruinCount || 0);
    if (view.solo) {
        // Fitted to solo simulations (30 seeds × the eight legends, fresh decks): logit 0.71 at
        // pool 21 / legend armor 1 / ruins 12 / combat 4 / 4 elixirs / a bomb ≈ 67%, +0.53 per
        // card, −1.86 per armor point (a lost fight tracks up), +0.2 per ruin, +0.3 per combat,
        // +0.2 per elixir, −0.5 with no bomb. The old scale reported ~99% where the measured
        // rate was ~0–20%, which made every engage/chase decision noise.
        const armor = ARMOR[L.side][Math.max(0, Math.min(4, p.track))];
        // Same pool as the fight itself: hand + deck + discard (merged by formLife before the
        // first turn); travel payments only move cards between those piles.
        const pool = (p.hand ? p.hand.length : p.handCount || 0) + (p.deckCount || 0) + (p.discard ? p.discard.length : 0);
        const z = 0.71 + 0.525 * (pool - 21) - 1.86 * (armor - 1) + 0.2 * (ruins - 12)
            + 0.3 * ((p.skills ? p.skills.combat : 1) - 4) + 0.2 * ((p.elixirs ? p.elixirs.length : 0) - 4)
            - ((p.bombs && p.bombs.length) ? 0 : 0.5) + 0.15 * ((p.level || 3) - 3);
        return 1 / (1 + Math.exp(-z));
    }
    const armor = ARMOR[L.side][Math.max(0, Math.min(4, p.track))];
    let hp = Math.max(0, p.hand.length - handLoss) + (p.deckCount || 0) + p.shield + (p.skills.combat - 1) * 0.5 + (p.level - 3) * 0.75;
    hp += ruins * 1.2 + (ruins ? 3 : 0) - armor * 3 - 4;
    return 1 / (1 + Math.exp(-(hp - 15) / 2));
}
/** Solo «Легендарная охота»: the movement deck is the clock and the armor falls with every trophy —
 *  normal monsters first (×1.6 while the armor is up), with the last cards — only the legend. */
function soloLegendRush(view, p) {
    if (!view.solo || !view.legend) return 1;
    if (view.legend.moveDeck <= 2) return 0.3;
    return ARMOR[view.legend.side][Math.max(0, Math.min(4, p.track))] > 0 ? 1.6 : 1;
}
/** «Прогнать» is worth a card when the fight is not on yet and a new ruin token stays at `loc`
 * — a ruin for one card instead of a hopeless battle. The legend engage gate runs first, so
 * the last moves of the clock always fight rather than chase (see legendEngage). */
function chaseWorth(view, p, loc, handLoss = 0) {
    const L = view.legend;
    if (!L || L.loc !== loc || !L.ruinPool || L.ruins.includes(loc)) return false;
    if (!freeNeighbours(view, loc).length || p.hand.length - handLoss < 2) return false;
    // Solo: chase only while the engage gate is closed — one card for a ruin token (the bonus
    // fires at the end of phase I) is the turn's best play here. Once the gate opens the fight
    // beats the chase: the same ruin without the card, plus the win chance.
    if (view.solo) return !legendEngage(view, p, handLoss + 1);
    return legendChance(view, p, handLoss + 1) < legendNeed(view);
}
/** The odds a bot wants (multiplayer). Solo does not consult this — its engage gate is the
 *  trophy count (see legendEngage). */
function legendNeed(view) {
    const L = view.legend;
    if (view.solo && L) return L.moveDeck <= 6 ? 0 : L.moveDeck <= 7 ? 0.15 : 0.5;
    return 0.55;
}
/** Solo: provoke the legend only with four trophies (the memo armor is 0 by then), or with
 *  three trophies and preparation good enough to call the fight a calculated risk. Below that
 *  the armor eats ~2 of damage every round and the fight is a wasted turn. On the last
 *  movement card the fight is forced — any chance beats a certain «легендарный ускользает». */
function legendEngage(view, p, handLoss = 0) {
    const L = view.legend;
    if (!L) return false;
    if (view.solo) {
        if (p.track >= 4) return true;
        if (p.track === 3 && legendChance(view, p, handLoss) >= 0.75) return true;
        return L.moveDeck <= 1;
    }
    return legendChance(view, p, handLoss) >= legendNeed(view);
}

// ---------------------------------------------------------------------------------------------
// Fight readiness. In a monster fight the witcher is knocked out when hand and deck are empty,
// so «hand + deck» is the life of the witcher: bot games show ~10–25% wins at 8–12 cards, ~50%
// at 15–16 and 85%+ from 20. A track token (first turn) is worth about 3 cards.
// ---------------------------------------------------------------------------------------------
const FIGHT_NOW = 0.6;
export function winChance(view, p, slot, handLoss = 0) {
    const mon = MONSTER[slot.mon];
    // The fight pool is hand + deck + discard: `formLife` merges the discard into the deck before
    // the fight, and move payments only change piles — travel costs no cards (handLoss stays in
    // the signature for callers, it no longer models a real loss).
    let hp = p.hand.length + (p.deckCount || 0) + (p.discard ? p.discard.length : 0);
    if (p.trackTokens[slot.terrain] || (slot.mon === 'DAGON' && p.skToken)) hp += 3;
    // «Чародеи»: the mage's «щит» is energy — it pays for damage and extras, it does not absorb
    // hits. Fitted on ~1100 bot fights of mages (it13) to the scale of the witchers' estimate: the
    // level gap decides (a mage's level grows with its four skills, its deck — with the level),
    // the energy at the start barely matters, and the same cards are worth less than a witcher's.
    if (isMage(p)) hp += p.shield * 0.25 + (p.level - mon.level) * 6 - 3;
    else hp += p.shield + (p.skills.combat - 1) * 0.5 + (p.level - mon.level) * 0.75;
    // A level-3 monster (life ~17, hits for 4–6) grinds the pool far harder than a level-1 one
    // (life ~11): measured solo games lost 4 straight «Брукса» fights the old scale called 56%.
    hp -= (mon.level - 1) * 2;
    return 1 / (1 + Math.exp(-(hp - 15) / 2));
}
/** Can this monster be attacked at all (solo lock on the last monster, Архиспора)? */
function fightable(view, p, slot) {
    if (slot.mon === 'MON-06' && !p.elixirs.length) return false;
    if (view.solo && view.slots.filter(s => s.mon).length === 1 && p.monstersDefeated === 2 && !p.trophies.some(x => x.kind === 'skill')) return false;
    return true;
}
/** Solo: the monster that completes the trophy race — two wins and the skill trophy are in,
 *  so this win is the fourth trophy and the last armor point off the legend. It is a level-3
 *  foe (the odds sit near 0.3–0.45), and it is worth the gamble the normal race rejects. */
function raceCompleter(view, p) {
    return !!(view.solo && view.legend && p.track === 3 && p.monstersDefeated === 2
        && view.slots.some(s => s.mon));
}

// ---------------------------------------------------------------------------------------------
// Witcher fight (pp. 20–23): only clearly stronger than the opponent in cards and shield.
// ---------------------------------------------------------------------------------------------
const power = (q, handLoss = 0) => Math.max(0, (q.hand ? q.hand.length : q.handCount) - handLoss) + q.deckCount + q.shield * 2;
/** A witcher worth attacking: clearly weaker; in alt the trophy needs a target that is not
 * behind on the track (see duelTarget), so only the school card is checked here. */
const duelWorth = (view, p, q, handLoss = 0) => !view.solo && q.seat !== p.seat && !hasWitcherTrophy(p, q.school)
    && p.hand.length - handLoss >= 3 && power(p, handLoss) >= 12 && power(p, handLoss) >= power(q) + 2;
const SCHOOL_HOMES = new Set(Object.values(SCHOOLS).map(s => s.home));
function duelTarget(view, p, o) {
    // Alt balance: the trophy only moves when the target is not behind — aim at a division at
    // or above your own first; a trailer still pays gold as a fallback.
    const tier = view.balance === 'alt' ? (q) => (q.track >= p.track ? 0 : 1) : () => 0;
    const c = o.phase2.filter(x => x.id.startsWith('duel-') && !x.err).map(x => view.players[x.seat])
        .filter(q => duelWorth(view, p, q)).sort((a, b) => tier(a) - tier(b) || power(a) - power(b))[0];
    return c ? c.seat : null;
}

// ---------------------------------------------------------------------------------------------
// Location actions
// ---------------------------------------------------------------------------------------------
/** The one skill that can meditate in solo: the single trophy rolled at setup. The whole hunt
 *  races this skill to 5 — the meditation trophy unlocks the third monster and the armor point. */
function medSkill(view) {
    if (!view.solo || !view.legend || !view.skillTrophies || !view.skillTrophies.length) return null;
    return SKILL_OF[view.skillTrophies[0].split('#')[0]] || null;
}
/** The skill the bot trains: the solo skill trophy first, then the one that raises the level. */
function trainOrder(view, p) {
    const soloSkill = medSkill(view);
    // The solo legendary hunt: the meditable skill first — without its 5 there is no meditation,
    // no third monster and no armor point. Then the skill closest to 5; combat leads the ties
    // (the end-of-turn draw sizes the legend combos), alchemy next (the elixir quota).
    if (view.solo && view.legend) {
        const pref = ['combat', 'alchemy', 'defense', 'spec'];
        return pref.slice().sort((a, b) =>
            (b === soloSkill) - (a === soloSkill) || p.skills[b] - p.skills[a] || pref.indexOf(a) - pref.indexOf(b));
    }
    // The lowest skill first — the level-up cards are worth more than a high skill: «Сражение» first
    // looks strong in isolated fights, but in whole games (200, it14) the mages won 72 instead of 84.
    return ['combat', 'defense', 'alchemy', 'spec'].slice().sort((a, b) =>
        (b === soloSkill) - (a === soloSkill) || p.skills[a] - p.skills[b] || (b === 'combat') - (a === 'combat'));
}
const SKILL_OF = { 'SKILL-COMBAT': 'combat', 'SKILL-DEFENSE': 'defense', 'SKILL-ALCHEMY': 'alchemy', 'SKILL-SPEC': 'spec' };
function locActionCommand(view, p, info) {
    switch (info.kind) {
        case 'school': {
            const ok = info.choices.filter(x => !x.err);
            for (const s of trainOrder(view, p)) {
                const c = ok.find(x => x.id === s);
                if (c && p.gold - c.cost >= 0) return { t: 'loc', skill: c.id };
            }
            return null;
        }
        case 'hunt': {
            const c = info.choices.find(x => !x.err);
            return { t: 'loc', slot: c ? c.id : undefined };
        }
        // Solo: a pool-neutral quality upgrade — the weakest hand card out of the game, a row
        // card up to one cost better in. The answer prompt removes the weakest card by value.
        case 'swap': return view.solo && view.legend ? { t: 'loc' } : null;
        case 'poor': return null;
        default: return { t: 'loc' };
    }
}
/** What doing the action of location `n` is worth to the bot now (0 = useless). */
function actionValue(view, p, n) {
    const a = LOC_ACTIONS[n];
    if (!a) return 0;
    const t = view.turn;
    if (t.usedLoc.includes(n)) return 0;
    if (view.legend && view.legend.loc === n) return 0;   // the legendary monster blocks the action
    switch (a.kind) {
        case 'raise': return p.skills[a.skill] < 5 && p.skills[a.skill] <= p.level
            ? 6 + (p.skills[a.skill] === p.level ? 2 : 0) + (view.solo && view.legend
                ? (a.skill === medSkill(view) ? (p.skills[a.skill] === 4 ? 14 : 10) : (p.skills[a.skill] === 4 ? 4 : 0))
                : 0) : 0;
        case 'school': {
            const home = homeOf(p) === n;
            let best = 0;
            for (const s of trainOrder(view, p)) {
                if (p.skills[s] >= 5 || (s === 'spec' && !home)) continue;
                if (trainCost(p, s) <= p.gold) best = Math.max(best, 5 + (p.skills[s] === p.level ? 2 : 0)
                    + (view.solo && view.legend
                        ? (s === medSkill(view) ? (p.skills[s] === 4 ? 14 : 10) : (p.skills[s] === 4 ? 8 : p.skills[s] === 3 ? 4 : 0))
                        : 0));
            }
            return best;
        }
        // Solo: every elixir is a legend-fight damage turn (the armor eats a flat slice each
        // round), so the free shops are worth a detour until the limit is full — close to a
        // ruin token, because the potions decide the one fight that must be won.
        case 'elixir': return p.elixirs.length < ELIXIR_LIMIT ? (view.solo && view.legend ? 11 : 2.5) : 0;
        case 'poker': return p.gold >= 1 ? (view.solo ? 1.5 : 2) : 0;
        // Solo: the hand card leaves the game and a row card up to +1 cost comes in — pool-neutral,
        // strictly better for the fights ahead (the error gate already checks a pair exists).
        case 'swap': return view.solo && view.legend ? 4 : 0;
        // «Скеллиге» islands.
        case 'skAnySkill': return ['combat', 'defense', 'alchemy', 'spec'].some(s => p.skills[s] < 5) ? 6 : 0;
        case 'skMist': return 2;
        case 'skEyna': return 4;
        case 'skHenInis': return 4;
        case 'skGold3': return 3;
        case 'skElixir4': return p.elixirs.length < 3 ? 3 : 0;
        case 'skTracks': return 2;
        case 'hunt': return view.slots.some(s => s.mon && !p.trackTokens[s.terrain] && !p.hunts.some(h => h.terrain === s.terrain)) ? 3 : 0;
        default: return 0;
    }
}

// ---------------------------------------------------------------------------------------------
// Route planning
// ---------------------------------------------------------------------------------------------
const enterable = (view, n) => !!LOC[n] && (!LOC[n].island || !!view.skellige) && (!LOC[n].dagon || dagonLocOpen(view));
/** «Скеллиге»: Dagon appears in the sea location when his track reaches the top. */
const seaFoe = (view) => (dagonUp(view) ? 'DAGON' : null);
/** Shortest path lengths from `from` over the land and sea routes (BFS); `rev` — towards `from`
 *  («Скеллиге»: the ship routes are one-way at a given moment). */
export function distances(view, from, rev = false) {
    const d = { [from]: 0 }, q = [from];
    while (q.length) {
        const x = q.shift();
        for (const y of [...(ADJ[x] || []), ...seaEdges(view, x, rev)]) if (d[y] == null && enterable(view, y)) { d[y] = d[x] + 1; q.push(y); }
    }
    return d;
}
/** How many moves the hand can still pay for — one card per move, roughly. */
const movesLeft = (p) => p.hand.length;

/** Goal value of every location for this turn, given the distance to it. */
function goalValue(view, p, n, d, reach) {
    let v = 0;
    const slot = view.slots.find(s => s.mon && s.token === n);
    if (slot && fightable(view, p, slot)) {
        // Road payments land in the discard and return at fight start (formLife) — distance
        // costs turns, not fight cards; a far monster is a plan for later turns.
        const wc = reach ? winChance(view, p, slot, d) : winChance(view, p, slot, 0) * 0.7;
        let fv = 16 * wc * (wc >= 0.45 ? 1 : 0.5) * soloLegendRush(view, p);
        // Solo: three wins are three trophies — each one tracks up, and every track step takes an
        // armor point off the legend. Only a winnable monster is worth the race: a lost fight
        // costs the turn and the trophy never comes. The race completer (the level-3 last
        // monster) is worth the race even at the odds the normal gate rejects.
        if (view.solo && view.legend && p.track < 4 && wc >= (raceCompleter(view, p) ? 0.25 : 0.45)) fv *= 3;
        v += fv;
    }
    // «Скеллиге»: Dagon (gold, a card and a gift).
    // Sailing there starts the fight at once, so only a good chance makes it a goal.
    if (LOC[n] && LOC[n].dagon && seaFoe(view)) {
        const foe = seaFoe(view);
        const wc = winChance(view, p, { mon: foe, terrain: 'joker' }, reach ? d : 0) * (reach ? 1 : 0.7);
        v += 12 * wc * (wc >= 0.55 ? 1 : 0.2);
    }
    if (p.hunts.some(h => h.loc === n)) v += 6;
    // A weaker witcher there: a witcher trophy within reach (no fights in school locations, p. 20).
    if (reach && !SCHOOL_HOMES.has(n) && view.closedTavern !== n && view.players.some(q => q.loc === n && duelWorth(view, p, q, d))) v += 9;
    if ((p.quests || []).some(q => q.loc === n)) v += 5;
    v += actionValue(view, p, n);
    // «Легендарная охота»: the legendary monster (the game's goal) and ruin tokens (bonus + easier fight).
    if (view.legend) {
        if (view.legend.loc === n) {
            const wc = legendChance(view, p, reach ? d : 0);
            v += 24 * wc * (legendEngage(view, p, reach ? d : 0) ? 1 : 0.3);
            // Solo: the movement deck is the clock — from two cards on, reaching the monster is
            // the game whatever the odds. The pull yields while the race completer is alive and
            // the clock allows the detour: that trophy is the last armor point, worth more than
            // positioning. On the very last card the forced fight is the only play.
            const pull = view.solo && view.legend && (view.legend.moveDeck <= 1
                || !(p.track === 3 && view.slots.some(s => s.mon)));
            if (pull && view.legend.moveDeck <= 2) v += 30;
            else if (pull && view.legend.moveDeck <= 3) v += 12;
            // Not ready yet: chasing it from there is a ruin token for one card.
            else if (reach && chaseWorth(view, p, n, d)) v += view.solo ? 9 : 5;
            // Solo: from the last six movement cards on, reaching the monster is the game —
            // the trip outweighs one more ruin token on the way (the pool grows by buys
            // every turn either way).
            if (view.solo && view.legend.moveDeck <= 4) v += 10;
        }
        // Solo: every ruin token is −0.5 of the legend's life and a skill pick (half of the pool
        // raises a skill — the race to alchemy 5) — worth chasing while the clock allows it.
        // Solo: a ruin token is −0.5 of the legend's life, the witcher's first turn in the
        // final fight, and half of the pool effects raise a skill — the med race rides on them
        // too. Measured games end at ~4 ruins against the ~12 the fitted odds need: the trail
        // outranks every errand but the trophy itself.
        if (reach && view.legend.ruins.includes(n)) v += view.solo ? 20 : 3.5;
    }
    return v;
}
function planStep(view, p, o) {
    const t = view.turn;
    // Solo: standing on a ruin token, end the movement here — the pickup fires at the end of
    // phase 1 and the turn still runs explore and the fight. Every goal is still there next
    // turn; the token underfoot is not, and the greedy score comparison (a thirty-point goal
    // two steps away beats a twenty-point token) would otherwise walk straight over it. The
    // last two movement cards excepted: then the trip to the legend outranks the loot.
    if (view.solo && view.legend && view.legend.ruins.includes(p.loc)
        && view.legend.moveDeck > 2) return null;
    const dist = distances(view, p.loc);
    const budget = movesLeft(p);
    let best = null;
    for (const key of Object.keys(dist)) {
        const n = Number(key);
        let d = dist[n];
        // The starting location's action needs leaving and coming back.
        if (n === p.loc) { if (t.moved) continue; d = 2; }
        const reach = d <= budget;
        const v = goalValue(view, p, n, d, reach);
        if (v <= 0) continue;
        const score = reach ? v - 1.2 * d : v * 0.6 - 1.2 * d;
        if (!best || score > best.score) best = { n, d, score, reach };
    }
    // Staying is worth something too: the value of the current place for phase II.
    const stay = (() => {
        const slot = view.slots.find(s => s.mon && s.token === p.loc);
        let leg = view.legend && view.legend.loc === p.loc ? 24 * legendChance(view, p) * (legendEngage(view, p) ? 1 : 0.3) : 0;
        // A ruin token here is taken at the end of phase I (e.g. just left by «Прогнать»).
        let ruin = view.legend && view.legend.ruins.includes(p.loc) ? (view.solo ? 20 : 3.5) : 0;
        const wcHere = slot && fightable(view, p, slot) ? winChance(view, p, slot) : 0;
        let fvHere = 16 * wcHere * (view.solo && view.legend && p.track < 4
            && wcHere >= (raceCompleter(view, p) ? 0.25 : 0.45) ? 2 : 1);
        // Meditation (a skill at 5): the third trophy and the only one past two monster wins —
        // worth stopping the route for.
        const med = (o.phase2 || []).find(x => x.id === 'meditate' && !x.err) ? 14 : 0;
        if (view.solo && view.legend) {
            const L = view.legend;
            if (L.moveDeck <= 3) {
                // The clock is the game: the legend fight itself is worth everything here, and
                // a local monster is never worth stopping for on the way — but a token under
                // your feet is free (picked up at the end of phase I, before the fight).
                return Math.max(leg > 0 ? leg + 40 : 0, med, ruin);
            }
            if (L.moveDeck <= 4) { fvHere *= 0.5; ruin *= 0.5; }
            if (leg > 0) leg += 10;
        }
        return Math.max(leg, fvHere, med) + ruin;
    })();
    if (!best || best.score <= Math.max(1, stay)) return null;
    // A far goal: spend only the cards above 3 (phase III draws back up to 3 anyway).
    if (!best.reach && p.hand.length <= 1) return null;
    const goalDist = best.n === p.loc ? null : distances(view, best.n, true);
    const steps = o.moves.filter(m => m.via == null).map(m => {
        const pay = cheapestPayment(view, p, m.to, m.portalPath || null);
        if (!pay) return null;
        const left = goalDist ? goalDist[m.to] : 1;
        if (left == null || left !== best.d - 1 && !(best.n === p.loc)) return null;
        const terrainPay = pay.cards.length === 1 && !pay.gold ? 0 : 1;
        return { m, pay, s: terrainPay + R() * 0.1 };
    }).filter(Boolean).sort((a, b) => a.s - b.s);
    const st = steps[0];
    if (!st) return null;
    return { t: 'move', to: st.m.to, cards: st.pay.cards, gold: st.pay.gold, ...(st.m.portalPath ? { route: st.m.portalPath } : {}) };
}

export function cheapestPayment(view, p, to, route = null) {
    const byVal = p.hand.slice().sort((a, b) => cardValue(a) - cardValue(b));
    const portal = byVal.find(id => CARDS[id]?.special === 'portal');
    if (portal && movePaymentError(view, p, to, [portal], 0, null, route) === null) return { cards: [portal], gold: 0 };
    for (const id of byVal) if (!movePaymentError(view, p, to, [id], 0, null, route)) {
        if (p.hand.length > 2 || cardValue(id) < 6) return { cards: [id], gold: 0 };
    }
    if (p.gold >= 2 && byVal.length >= 1) return { cards: [byVal[0]], gold: 1 };
    if (byVal.length >= 4) return { cards: [byVal[0], byVal[1]], gold: 0 };
    for (const id of byVal) if (!movePaymentError(view, p, to, [id], 0, null, route)) return { cards: [id], gold: 0 };
    return null;
}

function answerPrompt(view, p, pr) {
    if (pr.kind === 'dice') {
        const dice = view.poker ? (pr.side === 'b' ? view.poker.b : view.poker.a) : [1, 2, 3, 4, 5];
        return { t: 'answer', ids: autoReroll(dice) };
    }
    if (pr.kind === 'choice') {
        const okOpts = pr.options.filter(o => !o.disabled);
        if (pr.ui === 'row') {
            const best = okOpts.map(o => ({ o, v: buyValue(view, p, (view.mrow && isMage(p) ? view.mrow : view.row)[Number(o.id)], o) })).sort((a, b) => b.v - a.v)[0];
            return { t: 'answer', choice: best.o.id };
        }
        // A skill to raise (events, vulnerability tokens): the hunt races the meditable skill
        // to 5 for the meditation trophy — that skill first, then the one closest to 5, combat
        // leading the ties (its level is the per-turn draw that sizes the legend combos).
        const SK = ['combat', 'defense', 'alchemy', 'spec'];
        if (okOpts.length && okOpts.every(o => SK.includes(o.id)) && /повышается/i.test(pr.text || '')) {
            const pref = ['combat', 'alchemy', 'spec', 'defense'];
            const med = medSkill(view);
            const best = okOpts.slice().sort((a, b) =>
                (b.id === med) - (a.id === med) || (p.skills[b.id] - p.skills[a.id]) || pref.indexOf(a.id) - pref.indexOf(b.id))[0];
            return { t: 'answer', choice: best.id };
        }
        return { t: 'answer', choice: okOpts[Math.floor(R() * okOpts.length)].id };
    }
    // Шептуха's special attack: exactly 3 linked cards.
    if (pr.ui === 'combo' && pr.min > 1) { const ch = findChain(pr.ids, pr.min); if (ch) return { t: 'answer', ids: ch }; }
    // Event combo outside a fight: the hardest-hitting single card is always a legal chain.
    if (pr.ui === 'combo') return { t: 'answer', ids: pr.ids.slice().sort((a, b) => (CARDS[b].fx.dmg || 0) - (CARDS[a].fx.dmg || 0)).slice(0, 1) };
    // House rule: buy back drunk elixirs while keeping 2 gold for training/movement.
    if (pr.ui === 'elixirReturn') return { t: 'answer', ids: pr.ids.slice(0, Math.max(0, Math.min(pr.max, p.gold - 2))) };
    // After-battle elixir return — a flat cost (alt) or the classic price table; keep 2 gold for
    // training/movement unless the return is free.
    if (pr.ui === 'elixirBack') {
        const price = Array.isArray(pr.price) ? pr.price : null;
        const cost = pr.cost || 0;
        const total = (n) => (price ? (price[n] || 0) : cost);
        let n = Math.min(pr.max, pr.ids.length);
        while (n > 0 && total(n) > 0 && p.gold - total(n) < 2) n--;
        return { t: 'answer', ids: pr.ids.slice(0, n) };
    }
    // The alternative balance: the Alchemy recipe pick and the city potion pick — a preference
    // list (enhanced effects first for the recipe, drinking utility for the city).
    if (pr.ui === 'potion') {
        const pref = pr.recipe
            ? ['POTION-07', 'POTION-01', 'POTION-02', 'POTION-04', 'POTION-03', 'POTION-06', 'POTION-05']
            : ['POTION-07', 'POTION-06', 'POTION-01', 'POTION-02', 'POTION-04', 'POTION-03', 'POTION-05'];
        const have = new Set(pr.ids);
        const up = new Set(p.recipes || []);
        for (const id of pref) if (have.has(id) && (!pr.recipe || !up.has(id))) return { t: 'answer', ids: [id] };
        return { t: 'answer', ids: [pr.ids[0]] };
    }
    // The alternative balance: the free card of «Защита» — the strongest of the three.
    if (pr.ui === 'defReward') return { t: 'answer', ids: pr.ids.slice().sort((a, b) => value(b) - value(a)).slice(0, 1) };
    // Vulnerability tokens: take the best card offered; pay with the weakest card while the hand is
    // big enough (4+); elixirs and the rest only when the prompt requires them.
    if (pr.vt) {
        const best = pr.ids.slice().sort((a, b) => value(b) - value(a)), worst = best.slice().reverse();
        if (['fetch', 'take', 'tutor2', 'row2', 'elixirPick'].includes(pr.vt)) return { t: 'answer', ids: best.slice(0, Math.max(pr.min, 1)).slice(0, pr.max) };
        if (pr.vt === 'pay' && pr.from !== 'elixirs' && p.hand.length >= 4 && CARDS[pr.ids[0]]) return { t: 'answer', ids: worst.slice(0, Math.max(pr.min, 1)) };
        if (pr.ordered) return { t: 'answer', ids: pr.ids.slice() };
    }
    if (pr.waterAlt) {
        const w = pr.ids.filter(id => CARDS[id].terrain === 'water').sort((a, b) => value(a) - value(b))[0];
        return { t: 'answer', ids: w ? [w] : pr.ids.slice().sort((a, b) => value(a) - value(b)).slice(0, pr.max) };
    }
    // cards: discard/remove -> weakest; take -> strongest
    const takeLike = ['deckTop', 'discard', 'row', 'elixirs'].includes(pr.from) && !/Сброс|сбрось|убер/i.test(pr.text || '');
    const sorted = pr.ids.slice().sort((a, b) => takeLike ? value(b) - value(a) : value(a) - value(b));
    const n = pr.min;
    return { t: 'answer', ids: sorted.slice(0, n) };
}
const value = (id) => CARDS[id] ? cardValue(id) : 0;

// ---------------------------------------------------------------------------------------------
// Phase III: a card is worth its own effect plus how well it chains with the deck — links from
// the deck's colours into it and from it into the deck's colours — minus the cards paid for it
// (each paid card is one card less in the next turn).
// ---------------------------------------------------------------------------------------------
const linkFx = (fx) => (fx.dmg || 0) * 3 + (fx.shield || 0) * 2 + (fx.draw || 0) + (fx.top ? 2 : 0) + (fx.ret ? 2 : 0) + (fx.dice ? 4 : 0) + 1;
/** Cards the bot knows it owns: hand, discard and the starting deck of its school. */
function knownDeck(view, p) {
    const own = [...p.hand, ...p.discard];
    if (own.length < 8) for (const c of Object.values(CARDS)) if (c.starter && (c.school === p.school || c.mage === p.school)) own.push(c.id);
    return own.filter(id => CARDS[id]);
}
export function deckFit(view, p, id) {
    const c = CARDS[id];
    if (!c || c.burn) return 0;
    const own = knownDeck(view, p);
    if (!own.length) return 0;
    const share = (col) => own.filter(x => CARDS[x].color === col || CARDS[x].any).length / own.length;
    let fit = 0;
    for (const l of c.links) fit += linkFx(l.fx) * (c.any ? 1 : share(l.color));
    for (const x of own) for (const l of CARDS[x].links) if (c.any || l.color === c.color) fit += linkFx(l.fx) / own.length;
    return fit;
}
export function buyValue(view, p, id, opt) {
    const c = CARDS[id];
    if (!c) return -Infinity;
    // «Убрать карту из игры»: thinning the deck of a weak starter is worth a little. Solo: a burn
    // forgoes the free +1 of a normal buy (payment cards only change piles, the row card does
    // not come back), and the legendary hunt is decided by the size of the fight pool. A normal
    // payment is chosen as the weakest cards (see answerPrompt), so it costs far less than the
    // printed price — only a light weight keeps strong row cards in view.
    const pay = opt.burn ? (view.solo && view.legend ? 6 : 1.5) : Math.max(0, opt.cost || 0) * 1.5;
    // «Контратака»: in the legendary hunt every legend attack that catches it in hand or deck
    // is2 free damage — worth more than any printed effect of a cost-0 card.
    const counter = view.solo && view.legend && c.onDiscard && c.onDiscard.dmg ? 4 : 0;
    if (counter && opt.burn) return -Infinity;   // never burn the trigger away
    // The hunt is won on chain length: the armor eats a flat slice per round, so three cards
    // through one armor beat two cards through two armors — and «Владение мечом» fires on a
    // chain of three. Colour coherence (and the any-colour jokers that bridge it) is worth
    // double out there.
    const hunt = view.solo && view.legend;
    return cardValue(id) + deckFit(view, p, id) * (hunt ? 3 : 1.5) + (hunt && c.any ? 2 : 0) + counter - pay;
}
