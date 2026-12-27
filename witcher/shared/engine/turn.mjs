// Player turn: phase I (movement, location actions, poker), phase II choice, phase III
// (discard, draw, mandatory purchase). База.md pp. 12–19, 35–36.
import { STEPS, push, ask, run, drive, spawn, ctxs, allBoxes, openTurn, holdTurn, inDuel } from './flow.mjs';
import { vulnPickup } from './vtoken.mjs';
import {
    CARDS, LOC, ADJ, MONSTER, POTION, card, log, fx, drawCards, removeFrom, shuffle, randInt, skillVal, maxShield, clampShield, potionOf, pname, rowOf, rowKey, rowSig, rowDeckOf, clearRowCard, allRowCards, handRoom, HAND_FULL,
} from './util.mjs';
import {
    SCHOOLS, ROW_MODS, LOC_ACTIONS, SKILL_NAME, LEVEL_DRAW, ELIXIR_LIMIT, PHASE3_HAND, TERRAIN_NAME, EXHAUST, TRACK_GOLD, TROPHIES_TO_WIN, trailOn,
    isMage, skillName, altOn, potionName, mutagenName,
} from '../data/rules-data.mjs';
import { MUTAGEN, MUTAGEN_GAIN } from '../data/trail-data.mjs';
import { SKILLTROPHIES } from '../data/gen-data.mjs';
import { hasTrophy, hasGear, keepOf, elixirCap, trainCost, GEAR_MOVES, takeElixirOfType, availablePotions } from './effects.mjs';
import { bombOfferError, askElixirOrBomb } from './bombs.mjs';
import { tutorialPayError, tutorialStackDraw } from './tutorial-rules.mjs';
import { skCanEnter, skArrived, gift04Pending } from './skellige.mjs';

export const SKILL_GEN = { combat: 'сражения', defense: 'защиты', alchemy: 'алхимии', spec: 'специализации' };
/** «Чародеи»: «навык мудрости» instead of «навык защиты» for a mage. */
export const skillGen = (p, s) => (s === 'defense' && isMage(p) ? 'мудрости' : SKILL_GEN[s]);

// ---------------------------------------------------------------------------------------------
// Turn start / end
// ---------------------------------------------------------------------------------------------
STEPS.startTurn = (state, step) => {
    const p = state.players[step.seat];
    state.turnSeq = (state.turnSeq || 0) + 1;
    state.turn = { seat: p.seat, phase: 1, seq: state.turnSeq, moved: false, startLoc: p.loc, usedLoc: [], pokered: [], drawDelta: 0, p3fixed: null, doubleMoveUsed: false };
    if (p.drawLater) { state.turn.drawDelta += p.drawLater; p.drawLater = 0; }
    p.turns++;
    log(state, `Ход: ${p.name}`, { kind: 'turn', seat: p.seat });
    fx(state, { k: 'turn', seat: p.seat });
};

STEPS.endTurn = (state) => {
    const t = state.turn;
    const p = state.players[t.seat];
    // «Скеллиге», gift 04: once per turn after phase III.
    if (gift04Pending(state, p)) { push(state, { op: 'skGift04Ask', seat: p.seat }, { op: 'endTurn' }); return; }
    // Trophies that trigger at the end of the turn.
    if (hasTrophy(p, 'MON-03') && LOC[p.loc].terrain === 'water') push(state, { op: 'gainElixir', seat: p.seat, n: 1, why: 'трофей «Гнездо гулей»' });
    if (hasTrophy(p, 'MON-20')) { p.gold += 1; log(state, `${p.name}: +1 золото (трофей «Водная баба»)`); }
    state.queue.push({ op: 'nextPlayer' }, { op: 'closeTurn' });
    push(state, { op: 'trapCheck', seat: p.seat, on: 'end' });
};
/** Ход закончен: его контекст (своя очередь, запрос и бой) закрывается. */
STEPS.closeTurn = (state) => {
    if (state.turn) state.turn.ended = true;
    resumePhase3(state);
};
/**
 * Фаза III ждёт тех, кто передал ход раньше: пока их ход не закрыт, свой третий этап
 * не начинается. Как только один закрывается — будим тех, кому он мешал.
 */
export function phase3Blockers(state, t) {
    if (!t || t.seq == null) return [];
    // Фаза III идёт строго в том порядке, в каком игроки передали ход: покупка из ряда меняет ряд
    // и снимает карту той же позиции из другого ряда («Чародеи», с. 5), поэтому никто не покупает,
    // пока не купил тот, кто передал ход раньше. Заказчик: «бот не ждёт, пока я куплю карту в
    // фазу III… не дожидаясь своей очереди».
    return allBoxes(state).filter(c => c.turn && c.turn !== t && c.turn.seq != null && c.turn.seq < t.seq && !c.turn.ended)
        .map(c => c.turn.seat);
}
function resumePhase3(state) {
    for (const c of ctxs(state)) {
        const t = c.turn;
        if (!t || !t.wait3 || t.ended) continue;
        if (phase3Blockers(state, t).length) continue;
        t.wait3 = false;
        c.queue.push({ op: 'phase3', resumed: true });
    }
}
/**
 * Передать ход следующему игроку. Фаза I следующего начинается в своём контексте, поэтому
 * вызывается уже в начале фазы II (конец фазы I), а не только в конце хода: пока один дерётся
 * или исследует, остальные спокойно ходят. Повторный вызов в конце хода ничего не делает.
 */
STEPS.nextPlayer = (state) => {
    const t = state.turn;
    if (!t || t.passed) return;
    const n = state.players.length;
    // Одному игроку передавать некому: следующий ход начинается только после конца текущего.
    if (n === 1) { if (t.phase === 3 && !t.ended) { t.passed = true; spawn(state, t.seat, [{ op: 'startTurn', seat: t.seat }, ...(state.legend ? [{ op: 'legendMove' }] : [])]); } return; }
    t.passed = true;
    const next = (t.seat + 1) % n;
    if (next === 0) state.round++;
    const steps = [{ op: 'startTurn', seat: next }];
    if (next === 0 && state.legend) steps.push({ op: 'legendMove' });
    // The next player still plays the previous turn, or is the target of the duel that starts now:
    // the new turn waits (see holdTurn) — nobody plays two turns at once.
    if (openTurn(state, next) || inDuel(state, next)) { holdTurn(state, next, steps); return; }
    spawn(state, next, steps);
};

// ---------------------------------------------------------------------------------------------
// Skills, level, elixirs, trophies
// ---------------------------------------------------------------------------------------------
STEPS.raiseSkill = (state, step) => {
    const p = state.players[step.seat];
    if (p.skills[step.skill] >= 5) return;
    p.skills[step.skill]++;
    log(state, `${p.name}: навык ${skillGen(p, step.skill)} → ${p.skills[step.skill]}${step.why ? ' (' + step.why + ')' : ''}`);
    fx(state, { k: 'skill', seat: p.seat, skill: step.skill, v: p.skills[step.skill] });
    const after = [];
    if (step.skill === 'defense') {
        p.shield = Math.min(maxShield(state, p), p.shield + 1);
        // The alternative balance: on levels 2/3/4 a free card of base cost 0/1/2 to the discard.
        if (altOn(state) && p.skills.defense >= 2 && p.skills.defense <= 4) after.push({ op: 'defReward', seat: p.seat, level: p.skills.defense });
    }
    if (step.skill === 'alchemy') {
        if (altOn(state)) {
            // Levels 2/3/4: one of 3 random recipes — declining it takes the mutagen pick of
            // «По следу монстра» instead (recipeAsk resolves that); level 5: the mutagen pick
            // directly. Instead of the random elixir; the secret-card check stays.
            if (p.skills.alchemy >= 2 && p.skills.alchemy <= 4) after.push({ op: 'recipeAsk', seat: p.seat });
            else if (trailOn(state, 'mutagens')) after.push({ op: 'mutagenPick2', seat: p.seat });
            after.push({ op: 'trapCheck', seat: p.seat, on: 'skillUp', skill: 'alchemy' });
        } else after.push({ op: 'gainElixir', seat: p.seat, n: 1, why: 'навык алхимии' }, { op: 'trapCheck', seat: p.seat, on: 'skillUp', skill: 'alchemy' });
    }
    after.push({ op: 'levelCheck', seat: p.seat, ...(step.noLevelCards ? { noCards: true } : {}) });
    push(state, ...after);
};
STEPS.lowerSkill = (state, step) => {
    const p = state.players[step.seat];
    const v = p.skills[step.skill];
    if (v >= 5 || v <= 1) { log(state, `${p.name}: навык ${skillGen(p, step.skill)} не понижается`); return; }
    p.skills[step.skill]--;
    log(state, `${p.name}: навык ${skillGen(p, step.skill)} ↓ ${p.skills[step.skill]}`);
    fx(state, { k: 'skill', seat: p.seat, skill: step.skill, v: p.skills[step.skill] });
    clampShield(state, p);
};
STEPS.levelCheck = (state, step) => {
    const p = state.players[step.seat];
    while (p.level < 5 && Object.values(p.skills).every(v => v > p.level)) {
        p.level++;
        // Ruin tokens («Легендарная охота»): «не берите карты за это» (no mutagens instead either).
        if (step.noCards) {
            log(state, `${p.name} достигает ${p.level}-го уровня ведьмака (без карт — бонус руин)`, { kind: 'level' });
            fx(state, { k: 'level', seat: p.seat, v: p.level });
            continue;
        }
        // The alternative balance: the character level grants neither cards nor mutagens —
        // the mutagen pick lives on the Alchemy skill (2 of 5), the cards on combat draws.
        if (altOn(state)) {
            log(state, `${p.name} достигает ${p.level}-го уровня ведьмака`, { kind: 'level' });
            fx(state, { k: 'level', seat: p.seat, v: p.level });
            continue;
        }
        // «По следу монстра», мутагены: mutagens instead of the cards for the new level.
        if (trailOn(state, 'mutagens')) {
            const m = MUTAGEN_GAIN[p.level] || 0;
            log(state, `${p.name} достигает ${p.level}-го уровня ведьмака и получает мутаген${m > 1 ? 'ы' : ''} (${m})`, { kind: 'level' });
            fx(state, { k: 'level', seat: p.seat, v: p.level });
            for (let i = 0; i < m; i++) push(state, { op: 'mutagenGain', seat: p.seat });
            continue;
        }
        const n = LEVEL_DRAW[p.level] || 0;
        log(state, `${p.name} достигает ${p.level}-го уровня ведьмака${n ? ` и берёт ${n} карт${n === 1 ? 'у' : 'ы'}` : ''}`, { kind: 'level' });
        fx(state, { k: 'level', seat: p.seat, v: p.level });
        drawCards(state, p, n);
    }
};
/** Item nouns: mages under the alternative balance see «алхимические составы» and «руны». */
const elixirNoun = (state, p) => (altOn(state) && isMage(p) ? 'алхимический состав' : 'эликсир');
const mutNoun = (state, p) => (altOn(state) && isMage(p) ? 'руну' : 'мутаген');
const mutNounPl = (state, p) => (altOn(state) && isMage(p) ? 'руны' : 'мутагена');

/** Mutagen: reveal 3, keep 1, shuffle the other 2 back (По следу монстра.md p. 3). */
STEPS.mutagenGain = (state, step) => {
    const p = state.players[step.seat];
    const deck = state.mutagenDeck || [];
    const top = deck.splice(0, 3);
    if (!top.length) { log(state, 'Колода мутагенов пуста'); return; }
    if (top.length === 1 || p.bot) { push(state, { op: 'mutagenTake', seat: p.seat, ids: [top[0]], rest: top.slice(1) }); return; }
    const w = mutNoun(state, p);
    ask(state, { seat: p.seat, kind: 'cards', from: 'mutagens', ids: top, min: 1, max: 1, big: true, title: w === 'руну' ? 'Руна' : 'Мутаген', text: `Выберите 1 ${w}. Эффект можно применять раз в каждой битве; остальные вернутся в колоду.`, op: 'mutagenTake', args: { seat: p.seat, rest: top } });
};
STEPS.mutagenTake = (state, step) => {
    const p = state.players[step.seat];
    const id = step.ids[0];
    p.mutagens = p.mutagens || [];
    p.mutagens.push(id);
    state.mutagenDeck.push(...step.rest.filter(x => x !== id));
    shuffle(state, state.mutagenDeck);
    log(state, `${p.name} получает ${mutNoun(state, p)}: ${mutagenName(state, p, id)} — ${MUTAGEN[id].cond.replace(/:$/, '')}`);
    fx(state, { k: 'mutagenGain', seat: p.seat, id });
};

/** Base cost of the card «Защита» lets you take to the discard on levels 2/3/4 (alt balance). */
const DEF_REWARD_COST = { 2: 0, 3: 1, 4: 2 };
/** The alternative balance, «Защита»: a free pick of one of 3 random cards of the printed cost. */
STEPS.defReward = (state, step) => {
    const p = state.players[step.seat];
    const level = step.level || p.skills.defense;
    if (!altOn(state) || level < 2 || level > 4 || level > p.skills.defense) return;
    p.altDefRewards = p.altDefRewards || [];
    if (p.altDefRewards.includes(level)) return;
    p.altDefRewards.push(level);
    const cost = DEF_REWARD_COST[level];
    // From the deck when it holds such a card, otherwise from the shared row (which refills).
    const deck = rowDeckOf(state, p);
    const inDeck = deck.filter(id => CARDS[id] && CARDS[id].cost === cost);
    const from = inDeck.length ? 'deck' : 'row';
    const pool = inDeck.length ? inDeck : allRowCards(state).filter(id => CARDS[id] && CARDS[id].cost === cost);
    if (!pool.length) { log(state, `${p.name}: навык ${isMage(p) ? 'Мудрости' : 'Защиты'} — карты стоимости ${cost} нет ни в колоде, ни в ряду`); return; }
    // Card IDs can have distinct mechanics but identical printed names. Offer no more than one
    // copy of each name so the three choices are genuinely different to the player.
    const distinct = [...new Map(pool.map(id => [CARDS[id].name, id])).values()];
    shuffle(state, distinct);
    const ids = distinct.slice(0, 3);
    const skillLabel = isMage(p) ? 'Мудрость' : 'Защита';
    ask(state, { seat: p.seat, kind: 'cards', from: 'row', ui: 'defReward', ids, min: 1, max: 1, title: `Навык ${skillGen(p, 'defense')}`, text: `${skillLabel} ${level}: бесплатно возьмите в сброс одну из этих карт базовой стоимости ${cost}.`, op: 'defRewardTake', args: { seat: p.seat, from } });
};
STEPS.defRewardTake = (state, step) => {
    const p = state.players[step.seat];
    const id = (step.ids || [])[0];
    if (!id || !CARDS[id]) return;
    let ok = false;
    if (step.from === 'deck') {
        const deck = rowDeckOf(state, p);
        ok = removeFrom(deck, id);
        if (ok) p.discard.push(id);
    } else {
        ok = clearRowCard(state, id);
        if (ok) { p.discard.push(id); refillRow(state); }
    }
    // The card may have moved between the prompt and the answer — fall back to the other source.
    if (!ok && step.from === 'deck') {
        ok = clearRowCard(state, id);
        if (ok) { p.discard.push(id); refillRow(state); }
    }
    if (!ok && step.from === 'row') {
        const deck = rowDeckOf(state, p);
        ok = removeFrom(deck, id);
        if (ok) p.discard.push(id);
    }
    // Another player took the card meanwhile: offer the reward again instead of losing it.
    if (!ok) {
        const level = Math.max(...(p.altDefRewards || []));
        removeFrom(p.altDefRewards, level);
        log(state, `${p.name}: «${CARDS[id].name}» уже недоступна — выбор награды повторяется`);
        push(state, { op: 'defReward', seat: p.seat, level });
        return;
    }
    log(state, `${p.name}: навык Защиты — «${CARDS[id].name}» (стоимость ${CARDS[id].cost}) бесплатно в сброс`);
    fx(state, { k: 'gain', seat: p.seat, id });
};
/** The alternative balance, «Алхимия»: 3 random not-yet-improved potions to choose the recipe
 *  from; with «По следу монстра» an empty answer declines it and takes the mutagen pick. */
STEPS.recipeAsk = (state, step) => {
    const p = state.players[step.seat];
    if (!altOn(state) || p.skills.alchemy < 2 || p.skills.alchemy > 4) return;
    const owned = p.recipes || [];
    const pool = Object.keys(POTION).filter(id => !owned.includes(id));
    const ids = [];
    while (ids.length < Math.min(3, pool.length)) {
        const id = pool[randInt(state, pool.length)];
        if (!ids.includes(id)) ids.push(id);
    }
    const canMut = trailOn(state, 'mutagens') && (state.mutagenDeck || []).length > 0;
    const muts = altOn(state) && isMage(p) ? 'руны' : 'мутагена';
    // The pick opens the top cards of the deck — a nearly empty deck opens fewer than 5.
    const mlen = Math.min(5, (state.mutagenDeck || []).length);
    const mneed = Math.min(2, mlen);
    const mword = mneed === 1 ? (isMage(p) ? 'руну' : 'мутаген') : muts;
    ask(state, {
        seat: p.seat, kind: 'cards', from: 'elixirs', ui: 'potion', recipe: true, ids,
        min: canMut ? 0 : 1, max: 1, title: 'Алхимия',
        text: (canMut
            ? `Выберите зелье: его рецепт будет улучшен до конца партии — все копии этого зелья усилятся, и вы сразу возьмёте одну копию себе. Либо откажитесь: вместо рецепта возьмёте ${mneed} ${mword} из ${mlen} открытых.`
            : 'Выберите зелье: его рецепт будет улучшен до конца партии — все копии этого зелья усилятся, и вы сразу возьмёте одну копию себе.')
            + ' Наведите курсор на зелье — увидите улучшенную версию.',
        op: 'recipeTake', args: { seat: p.seat },
        ...(canMut ? { skipLabel: `Взять ${altOn(state) && isMage(p) ? 'руны' : 'мутагены'} вместо рецепта` } : {}),
    });
};
STEPS.recipeTake = (state, step) => {
    const p = state.players[step.seat];
    if (!altOn(state) || p.skills.alchemy < 2 || p.skills.alchemy > 4) return;
    const id = String((step.ids || [])[0] || '').split('#')[0];
    if (!id) {
        // Declined: the mutagen pick instead of the recipe — the choice cannot come back.
        const muts = isMage(p) ? 'руны' : 'мутагены';
        log(state, `${p.name}: отказывается от рецепта Алхимии — вместо него ${muts}`);
        if (trailOn(state, 'mutagens')) push(state, { op: 'mutagenPick2', seat: p.seat });
        return;
    }
    if (!POTION[id]) return;
    p.recipes = p.recipes || [];
    const first = !p.recipes.includes(id);
    if (first) p.recipes.push(id);
    let inst = takeElixirOfType(state, id);
    if (!inst) {
        // Every printed copy is with the players: mint a fresh one so the reward is never lost.
        state.elixirX = (state.elixirX || 0) + 1;
        inst = id + '#x' + state.elixirX;
    }
    p.elixirs.push(inst);
    log(state, `${p.name}: рецепт «${POTION[id].name}»${first ? ' улучшен' : ' уже был улучшен'} — берёт ${potionName(state, p, inst)}`);
    fx(state, { k: 'elixir', seat: p.seat, id: inst });
    push(state, { op: 'elixirLimit', seat: p.seat });
};
/** The alternative balance, «Алхимия»: 2 of the 5 top mutagens («По следу монстра»). */
STEPS.mutagenPick2 = (state, step) => {
    const p = state.players[step.seat];
    if (!altOn(state) || !trailOn(state, 'mutagens')) return;
    const top = state.mutagenDeck.splice(0, 5);
    if (!top.length) return;
    const need = Math.min(2, top.length);
    if (p.bot || p.away) { push(state, { op: 'mutagenPick2Do', seat: p.seat, ids: top.slice(0, need), rest: top }); return; }
    const word = need === 1 ? (isMage(p) ? 'руну' : 'мутаген') : mutNounPl(state, p);
    ask(state, { seat: p.seat, kind: 'cards', from: 'mutagens', big: true, ids: top, min: need, max: need, title: mutNounPl(state, p) === 'руны' ? 'Руны' : 'Мутагены', text: `Рост Алхимии: выберите ${need} ${word} из ${top.length} открытых — они останутся у вас, остальные вернутся в колоду.`, op: 'mutagenPick2Do', args: { seat: p.seat, rest: top } });
};
STEPS.mutagenPick2Do = (state, step) => {
    const p = state.players[step.seat];
    const rest = step.rest || [];
    p.mutagens = p.mutagens || [];
    for (const id of step.ids) p.mutagens.push(id);
    state.mutagenDeck.push(...rest.filter(x => !step.ids.includes(x)));
    shuffle(state, state.mutagenDeck);
    log(state, `${p.name} получает ${step.ids.length} ${mutNounPl(state, p)}(ов): ${step.ids.map(id => mutagenName(state, p, id)).join(', ')}`);
    for (const id of step.ids) fx(state, { k: 'mutagenGain', seat: p.seat, id });
};

/** The alternative balance, cities: choose the exact potion (no recipe upgrade, no bomb swap). */
/** The alternative city pick: 1 of 3 random potions — take the chosen one (no re-offer). */
STEPS.cityElixirPickDo = (state, step) => {
    const p = state.players[step.seat];
    const base = String((step.ids || [])[0] || '').split('#')[0];
    if (!POTION[base]) { push(state, { op: 'gainElixir', seat: step.seat, n: step.n == null ? 1 : step.n, why: step.why, pick3: true, asked: true }); return; }
    let inst = takeElixirOfType(state, base);
    if (!inst) {
        state.elixirX = (state.elixirX || 0) + 1;
        inst = base + '#x' + state.elixirX;
    }
    p.elixirs.push(inst);
    log(state, `${p.name} берёт ${potionName(state, p, inst)}${step.why ? ` (${step.why})` : ''}`);
    fx(state, { k: 'elixir', seat: p.seat, id: inst });
    push(state, { op: 'elixirLimit', seat: p.seat });
};
STEPS.gainElixir = (state, step) => {
    const p = state.players[step.seat];
    const n = step.n == null ? 1 : step.n;
    // «Возьмите до 5 эликсиров (игнорируя лимит)»: no limit check for this gain.
    if (n <= 0) { if (!step.noLimit) push(state, { op: 'elixirLimit', seat: p.seat, ...(step.fight ? { fight: 1 } : {}) }); return; }
    const next = { ...step, n: n - 1, asked: false };
    // «По следу монстра»: each elixir may be taken as a bomb instead (one question per elixir).
    if (!step.asked && !bombOfferError(state, p)) { askElixirOrBomb(state, p, step); return; }
    // The alternative balance: the player picks 1 of 3 random potions (the bomb offer comes
    // first and is answered before the pick). One available potion — no prompt, take it at once.
    if (step.pick3 && !p.away) {
        const pool = shuffle(state, availablePotions(state).slice()).slice(0, 3);
        if (pool.length > 1) {
            ask(state, {
                seat: p.seat, kind: 'cards', from: 'elixirs', ui: 'potion', ids: pool, min: 1, max: 1,
                title: String(step.why || 'Зелье'), text: 'Выберите 1 из 3 случайных зелий.',
                op: 'cityElixirPickDo', args: { seat: step.seat, why: step.why, n: step.n, pick3: true },
            });
            return;
        }
    }
    if (hasTrophy(p, 'MON-25')) { push(state, { op: 'elixirLook3', seat: p.seat, ...(step.noLimit ? { noLimit: true } : {}), ...(step.fight ? { fight: 1 } : {}) }, next); return; }
    const e = drawElixir(state);
    if (!e) { push(state, { ...next, n: 0 }); return; }
    p.elixirs.push(e);
    log(state, `${p.name} берёт ${elixirNoun(state, p)} «${potionName(state, p, e)}»${step.why ? ' (' + step.why + ')' : ''}`);
    fx(state, { k: 'elixir', seat: p.seat, id: e });
    push(state, next);
};
export function drawElixir(state) {
    if (!state.elixirDeck.length) {
        if (!state.elixirDiscard.length) return null;
        state.elixirDeck = shuffle(state, state.elixirDiscard.splice(0));
    }
    return state.elixirDeck.shift();
}
STEPS.elixirLook3 = (state, step) => {
    const p = state.players[step.seat];
    const look = [];
    for (let i = 0; i < 3; i++) { const e = drawElixir(state); if (e) look.push(e); }
    if (!look.length) return;
    // The alternative balance: the trophy gives two of the three looked at cards, not one.
    const take = Math.min(look.length, altOn(state) ? 2 : 1);
    ask(state, { seat: p.seat, kind: 'cards', from: 'elixirs', ids: look, min: take, max: take, title: 'Трофей «Кладбищенская баба»', text: `Выберите ${take === 1 ? '1 эликсир' : `${take} эликсира`} из 3 верхних. Остальные уходят под низ колоды.`, op: 'elixirLook3Done', args: { seat: p.seat, look, take, ...(step.noLimit ? { noLimit: true } : {}) } });
};
STEPS.elixirLook3Done = (state, step) => {
    const p = state.players[step.seat];
    const look = step.look || state.elixirLook || [];
    const ids = (step.ids || []).filter(id => look.includes(id));
    if (!ids.length) return;
    for (const take of ids) p.elixirs.push(take);
    // The revealed elixirs travel with the prompt: parallel turns must not overwrite each other's.
    state.elixirDeck.push(...look.filter(e => !ids.includes(e)));
    delete state.elixirLook;
    for (const take of ids) log(state, `${p.name} берёт ${elixirNoun(state, p)} «${potionName(state, p, take)}»`);
    if (!step.noLimit) push(state, { op: 'elixirLimit', seat: p.seat });
};
STEPS.elixirLimit = (state, step) => {
    const p = state.players[step.seat];
    const cap = elixirCap(p);
    if (p.elixirs.length <= cap) return;
    const over = p.elixirs.length - cap;
    ask(state, { seat: p.seat, kind: 'cards', from: 'elixirs', ids: p.elixirs.slice(), min: over, max: over, title: 'Лимит эликсиров', text: `Не больше ${cap} эликсиров: сбросьте ${over}.`, op: 'elixirDiscard', args: { seat: p.seat } });
};
STEPS.elixirDiscard = (state, step) => {
    const p = state.players[step.seat];
    for (const id of step.ids) { removeFrom(p.elixirs, id); state.elixirDiscard.push(id); }
};

/** A trophy moves the marker up and causes exhaustion (База.md p. 29). */
STEPS.gainTrophy = (state, step) => {
    const p = state.players[step.seat];
    p.trophies.push({ kind: step.kind, id: step.id, ...(step.card ? { card: step.card } : {}) });
    // «Скеллиге»: «получите трофей … (не перемещайте свой жетон трофеев)» — no track, no exhaustion.
    if (step.noTrack) { fx(state, { k: 'trophy', seat: p.seat, kind: step.kind, id: step.id, track: p.track }); return; }
    const meditation = step.kind === 'skill';
    if (state.legend) {
        // «Легендарная охота»: the top division does not end the game; the token stops there.
        if (p.track >= TROPHIES_TO_WIN) { log(state, `${p.name}: жетон трофеев уже на верхнем делении`); return; }
        p.track++;
        fx(state, { k: 'trophy', seat: p.seat, kind: step.kind, id: step.id, track: p.track });
        const ex = EXHAUST[p.track] || 0;
        if (ex > 0) push(state, { op: 'exhaustAsk', seat: p.seat, n: ex });
        return;
    }
    if (meditation && p.track + 1 >= TROPHIES_TO_WIN && !state.solo) {
        log(state, `${p.name} получает трофей за медитацию, но победить медитацией нельзя: жетон трофеев не двигается`);
        return;
    }
    p.track++;
    fx(state, { k: 'trophy', seat: p.seat, kind: step.kind, id: step.id, track: p.track });
    if (state.solo) {
        const won = p.monstersDefeated >= 3 && p.trophies.some(t => t.kind === 'skill');
        if (won) { push(state, { op: 'gameOver', seat: p.seat }); return; }
    } else if (p.track >= TROPHIES_TO_WIN) { push(state, { op: 'gameOver', seat: p.seat }); return; }
    const ex = EXHAUST[Math.min(p.track, EXHAUST.length - 1)];
    if (ex > 0) push(state, { op: 'exhaustAsk', seat: p.seat, n: ex });
};
STEPS.exhaustAsk = (state, step) => {
    const p = state.players[step.seat];
    const all = [...p.hand, ...p.deck, ...p.discard];
    const n = Math.min(step.n, all.length);
    if (!n) return;
    ask(state, { seat: p.seat, kind: 'cards', from: 'own', ids: all, min: n, max: n, title: 'Истощение', text: `Уберите из игры ${n} сво${n === 1 ? 'ю карту' : 'и карты'} действий (рука, колода, сброс).`, op: 'exhaustDo', args: { seat: p.seat } });
};
STEPS.exhaustDo = (state, step) => {
    const p = state.players[step.seat];
    for (const id of step.ids) {
        removeFrom(p.hand, id) || removeFrom(p.deck, id) || removeFrom(p.discard, id);
        p.removed.push(id);
    }
    log(state, `${p.name}: истощение — убрано из игры ${step.ids.map(id => '«' + CARDS[id].name + '»').join(', ')}`);
};
STEPS.gameOver = (state, step) => {
    state.winner = step.seat;
    state.stage = 'over';
    state.prompt = null;
    const p = state.players[step.seat];
    log(state, step.legend ? `${p.name} побеждает легендарного монстра и выигрывает партию!${state.solo ? ` (ходов: ${p.turns})` : ''}` : state.solo ? `Победа! ${p.name} справился за ${p.turns} ход(ов)` : `${p.name} собирает ${TROPHIES_TO_WIN} трофея и побеждает!`, { kind: 'win' });
    fx(state, { k: 'win', seat: step.seat });
};

// ---------------------------------------------------------------------------------------------
// Row helpers
// ---------------------------------------------------------------------------------------------
export const rowCost = (state, slot, key = 'row') => {
    const id = state[key][slot];
    return id ? (CARDS[id].burn ? -1 : Math.max(0, CARDS[id].cost + ROW_MODS[slot])) : null;
};
/** What `p` pays for row cell `slot` this turn: free / discounted by an event, Гертруда ignores
 *  the +1 cell modifier (CONT80-39). */
export function buyCost(state, p, slot) {
    const id = rowOf(state, p)[slot];
    if (!id) return null;
    const t = state.turn;
    if (t && t.freeBuy) return 0;
    // «Убрать из игры 1 карту из руки» — not a number, the cell does not change it (shown as -1).
    if (CARDS[id].burn) return -1;
    const mod = ROW_MODS[slot] > 0 && hasGear(p, 'CONT80-39') ? 0 : ROW_MODS[slot];
    return Math.max(0, CARDS[id].cost + mod - ((t && t.buyDiscount) || 0));
}
/** Shift right so that the empty cells are on the left, then reveal into them (База.md p. 19).
 *  «Чародеи»: the mage row (if any) is refilled the same way from the mage deck. */
export function refillRow(state) {
    for (const [key, deck] of [['row', 'actionDeck'], ['mrow', 'mactionDeck']]) {
        if (!state[key]) continue;
        const cards = state[key].filter(Boolean);
        const empty = state[key].length - cards.length;
        const fresh = [];
        for (let i = 0; i < empty; i++) fresh.push(state[deck].shift() || null);
        state[key] = [...fresh, ...cards];
    }
    fx(state, { k: 'row' });
}
// Parallel turns share the action row: while one player chooses a card, another may take it. A prompt
// that depends on the row carries `rowWatch`; once the watched cells change, its step is asked anew —
// otherwise the player would pay for another card, or two players would get the same one.
export function refreshRowPrompts(state) {
    for (let guard = 0; guard < 50 && state.stage !== 'over'; guard++) {
        const stale = (pr) => !!(pr && pr.rowWatch) && pr.rowSig !== rowSig(state, pr.rowWatch);
        const c = stale(state.prompt) ? state : ctxs(state).find(x => stale(x.prompt));
        if (!c) return;
        const w = c.prompt.rowWatch;
        c.prompt = null;
        c.queue.unshift(w.step);
        log(state, `${state.players[w.seat].name}: ряд изменился, пока шёл выбор, — нужно выбрать заново`);
        if (c === state) run(state);
        drive(state);
    }
}
STEPS.takeZeroCard = (state, step) => {
    const p = state.players[step.seat];
    const zero = rowOf(state, p).map((id, i) => ({ id, i })).filter(x => x.id && CARDS[x.id].cost === 0);
    if (zero.length === 0) {
        const revealed = [];
        let got = null;
        const deck = rowDeckOf(state, p);
        while (deck.length) {
            const id = deck.shift();
            if (CARDS[id].cost === 0) { got = id; break; }
            revealed.push(id);
        }
        deck.push(...revealed);
        shuffle(state, deck);
        if (got) { p.discard.push(got); log(state, `${p.name} берёт карту стоимости 0 «${CARDS[got].name}» из колоды в сброс`); }
        return;
    }
    if (zero.length === 1 || p.bot) { push(state, { op: 'takeZeroDone', seat: p.seat, ids: [zero[0].id] }); return; }
    ask(state, { seat: p.seat, kind: 'cards', from: 'row', ids: zero.map(z => z.id), min: 1, max: 1, title: 'Карта стоимости 0', text: 'Возьмите карту стоимости 0 из ряда в свой сброс.', op: 'takeZeroDone', args: { seat: p.seat }, rowWatch: { seat: p.seat, step: { op: 'takeZeroCard', seat: p.seat } } });
};
STEPS.takeZeroDone = (state, step) => {
    const p = state.players[step.seat];
    const id = step.ids[0];
    clearRowCard(state, id);
    p.discard.push(id);
    fx(state, { k: 'gain', seat: p.seat, id, to: 'discard' });
    log(state, `${p.name} берёт «${CARDS[id].name}» (стоимость 0) в сброс`);
    refillRow(state);
};

// ---------------------------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------------------------
/** Can these cards/gold pay for entering `to`? (База.md p. 12) */
export function movePaymentError(state, p, to, cards, gold, via, route = null) {
    const dest = LOC[to];
    if (!cards.every(id => p.hand.includes(id)) || new Set(cards).size !== cards.length) return 'Этих карт нет в руке';
    if (gold > p.gold) return 'Не хватает золота';
    if (state.tutorial) return tutorialPayError(p, to, cards, gold);
    if (cards.length === 1 && CARDS[cards[0]].special === 'portal' && !gold && via == null) {
        const path = route || ((ADJ[p.loc] || []).includes(to) ? [to] : null);
        if (path && path.length >= 1 && path.length <= 3 && path[path.length - 1] === to) {
            let from = p.loc;
            const valid = path.every(next => { const ok = (ADJ[from] || []).includes(next) && canEnter(state, next); from = next; return ok; });
            if (valid) return null;
        }
        return 'Портал позволяет выполнить до 3 последовательных перемещений по соседним локациям';
    }
    if (cards.some(id => CARDS[id].special === 'portal')) return 'Портал оплачивает маршрут только без золота и одной картой';
    // Выносливость («По следу монстра»): one card pays for two moves through `via`.
    if (via != null) return cards.length === 1 && !gold && CARDS[cards[0]].endurance ? null : `Два перемещения (через ${LOC[via].name}) — только картой «Выносливость»`;
    const matches = (id) => { const c = CARDS[id]; return c.terrain === 'joker' || dest.terrain === 'joker' || c.terrain === dest.terrain; };
    if (cards.length === 1 && gold === 0 && matches(cards[0])) return null;
    if (cards.length === 2 && gold === 0) return null;
    if (cards.length === 1 && gold === 1) return null;
    return 'Оплата: 1 карта местности ' + TERRAIN_NAME[dest.terrain].toLowerCase() + ' (или джокер), 2 любые карты или 1 карта и 1 золото';
}
export function canEnter(state, to) {
    const l = LOC[to];
    if (!l) return false;
    // «Скеллиге»: the islands, the event islands once placed, the Dagon location while open.
    if (l.island || l.dagon) return skCanEnter(state, to);
    return true;
}
STEPS.arrive = (state, step) => {
    const p = state.players[step.seat];
    // Мартин (companion): +1 gold on entering Хенфорс (2) or Лок Ихор (14).
    if (hasGear(p, 'CONT79-11') && (p.loc === 2 || p.loc === 14)) { p.gold += 1; log(state, `${p.name}: +1 золото (Мартин поёт в ${LOC[p.loc].name})`); fx(state, { k: 'gold', seat: p.seat, n: 1 }); }
    // Hunting quests: arriving at the token's location turns it into a track token (База.md p. 36).
    for (const h of p.hunts.slice()) {
        if (h.loc === p.loc) {
            p.gold += h.gold;
            removeFrom(p.hunts, h);
            if (!p.trackTokens[h.terrain]) p.trackTokens[h.terrain] = h.loc;
            else state.locPiles[h.terrain].push(h.loc);
            log(state, `${p.name} выполняет задание на выслеживание: +${h.gold} золото и жетон следа (${TERRAIN_NAME[h.terrain].toLowerCase()})`);
            fx(state, { k: 'track', seat: p.seat, terrain: h.terrain });
        }
    }
    // Quest tokens of other players / secret cards («Цири и доп. события», explore.mjs).
    push(state, { op: 'trapCheck', seat: p.seat, on: 'move' });
    // «Уязвимости и особые атаки»: a vulnerability token in this location is taken face up.
    vulnPickup(state, p);
    // «Скеллиге»: gift 05 (a Continent location with a ship).
    skArrived(state, p);
};

/** Destinations of a kept-card move (Лошадь / гильдия купцов): adjacent locations of its terrain. */
export function gearMoveDests(state, p, key) {
    const g = GEAR_MOVES[key];
    return (ADJ[p.loc] || []).filter(n => canEnter(state, n) && LOC[n].terrain === g.terrain);
}
/** Why the kept card `key` cannot move the witcher now, or null. Once per turn, in phase I. */
export function gearMoveError(state, p, key) {
    const g = GEAR_MOVES[key];
    if (!g) return 'Нет такого эффекта';
    const own = key === 'CONT79-16' ? hasGear(p, key) : (p.keeps || []).some(k => k.id === key);
    if (!own) return 'Этой карты у вас нет';
    const t = state.turn;
    if (!t || t.seat !== p.seat || t.phase !== 1 || t.afterExplore) return 'Только в фазе I своего хода';
    if ((t.gearMoved || []).includes(key)) return 'Уже использовано в этот ход';
    if (g.cost && p.hand.length < g.cost) return 'Нужна карта в руке';
    if (!gearMoveDests(state, p, key).length) return g.terrain === 'forest' ? 'Рядом нет лесной локации' : 'Рядом нет водной локации';
    return null;
}
STEPS.gearMoveAsk = (state, step) => {
    const p = state.players[step.seat];
    const g = GEAR_MOVES[step.key];
    const opts = gearMoveDests(state, p, step.key).map(n => ({ id: String(n), label: LOC[n].name, hint: TERRAIN_NAME[LOC[n].terrain] }));
    ask(state, {
        seat: p.seat, kind: 'choice', ui: 'move', title: g.label.split(':')[0],
        text: g.cost ? 'Куда переместиться? Затем сбросьте 1 карту из руки.' : 'Куда переместиться (без сброса карт)?',
        options: [...opts, { id: 'cancel', label: 'Отмена' }], op: 'gearMoveTo', args: { seat: p.seat, key: step.key },
    });
};
STEPS.gearMoveTo = (state, step) => {
    const p = state.players[step.seat];
    if (step.choice === 'cancel') return;
    const g = GEAR_MOVES[step.key];
    if (g.cost) {
        ask(state, { seat: p.seat, kind: 'cards', from: 'hand', ui: 'hand', ids: p.hand.slice(), min: 1, max: 1, title: 'Гильдия купцов', text: `Сбросьте 1 карту из руки, чтобы переместиться в ${LOC[Number(step.choice)].name}.`, op: 'gearMoveDo', args: { seat: p.seat, key: step.key, to: Number(step.choice) } });
        return;
    }
    push(state, { op: 'gearMoveDo', seat: p.seat, key: step.key, to: Number(step.choice), ids: [] });
};
STEPS.gearMoveDo = (state, step) => {
    const p = state.players[step.seat];
    const t = state.turn;
    for (const id of step.ids || []) { removeFrom(p.hand, id); p.discard.push(id); }
    (t.gearMoved || (t.gearMoved = [])).push(step.key);
    const from = p.loc;
    p.loc = step.to;
    t.moved = true;
    log(state, `${p.name}: ${LOC[from].name} → ${LOC[step.to].name} (${GEAR_MOVES[step.key].label.split(':')[0]})`, { kind: 'move' });
    fx(state, { k: 'move', seat: p.seat, from, to: step.to, cards: step.ids || [] });
    push(state, { op: 'arrive', seat: p.seat });
};

// ---------------------------------------------------------------------------------------------
// Location actions
// ---------------------------------------------------------------------------------------------
STEPS.locSchool = (state, step) => {
    const p = state.players[step.seat];
    const cost = trainCost(p, step.skill);
    p.gold -= cost;
    log(state, `${p.name} тренируется в школе (${skillName(p, step.skill)}) за ${cost} золота`);
    const page = keepOf(p, 'train');
    if (page) { removeFrom(p.keeps, page); log(state, `${p.name} сбрасывает карту «${page.name}» (скидка 3 золота)`); }
    push(state, { op: 'raiseSkill', seat: p.seat, skill: step.skill, why: 'тренировка' });
};
STEPS.locHunt = (state, step) => {
    const p = state.players[step.seat];
    const slot = state.slots[step.slot];
    const pile = state.locPiles[slot.terrain];
    let tok = pile.pop();
    if (tok === p.loc && pile.length) { const other = pile.pop(); pile.push(tok); shuffle(state, pile); tok = other; }
    p.hunts.push({ terrain: slot.terrain, loc: tok, gold: 1 });
    log(state, `${p.name} берёт задание на выслеживание (${MONSTER[slot.mon].name}): идти в ${LOC[tok].name}`);
    fx(state, { k: 'hunt', seat: p.seat, loc: tok });
};
/** Cards of the hand that can be swapped for a card of the row. */
export const swapCards = (state, p) => p.hand.filter(h => !CARDS[h].burn && rowOf(state, p).some(r => r && !CARDS[r].burn && CARDS[r].cost <= CARDS[h].cost + 1));
STEPS.locSwapAsk = (state, step) => {
    const p = state.players[step.seat];
    const ids = swapCards(state, p);
    if (!ids.length) {
        // The row changed under the choice: nothing was spent, the action is available again.
        removeFrom(state.turn.usedLoc, p.loc);
        log(state, `${p.name}: в ряду больше нет подходящей карты — обмен не состоялся`);
        return;
    }
    ask(state, { seat: p.seat, kind: 'cards', from: 'hand', ui: 'hand', ids, min: 1, max: 1, title: 'Обмен карты', text: 'Уберите из игры 1 карту из руки; затем возьмите из ряда карту с напечатанной стоимостью не больше чем на 1 выше.', op: 'locSwapPick', args: { seat: p.seat }, rowWatch: { seat: p.seat, step: { op: 'locSwapAsk', seat: p.seat } } });
};
STEPS.locPoorAsk = (state, step) => {
    const p = state.players[step.seat];
    ask(state, { seat: p.seat, kind: 'cards', from: 'row', ui: 'row', ids: allRowCards(state), min: 0, max: 2, title: LOC[p.loc].name, text: state.mrow ? 'Можно убрать из игры до 2 карт любого из рядов (ряды пополнятся).' : 'Можно убрать из игры до 2 карт ряда (ряд пополнится).', op: 'locPoorRemove', args: {}, rowWatch: { seat: p.seat, step: { op: 'locPoorAsk', seat: p.seat }, both: true } });
};
STEPS.locSwapPick = (state, step) => {
    const p = state.players[step.seat];
    const removed = step.ids[0];
    removeFrom(p.hand, removed);
    p.removed.push(removed);
    const lim = CARDS[removed].burn ? -1 : CARDS[removed].cost + 1;
    log(state, `${p.name} убирает из игры «${CARDS[removed].name}»`);
    push(state, { op: 'locSwapOffer', seat: p.seat, lim });
};
STEPS.locSwapOffer = (state, step) => {
    const p = state.players[step.seat], lim = step.lim;
    const ok = rowOf(state, p).filter(id => id && !CARDS[id].burn && CARDS[id].cost <= lim);
    if (!ok.length) { log(state, `${p.name}: подходящей карты в ряду нет`); return; }
    ask(state, { seat: p.seat, kind: 'cards', from: 'row', ids: ok, min: 1, max: 1, title: 'Обмен карты', text: `Возьмите в руку карту из ряда с напечатанной стоимостью не больше ${lim}.`, op: 'locSwapTake', args: { seat: p.seat }, rowWatch: { seat: p.seat, step: { op: 'locSwapOffer', seat: p.seat, lim } } });
};
STEPS.locSwapTake = (state, step) => {
    const p = state.players[step.seat];
    const id = step.ids[0];
    clearRowCard(state, id);
    p.hand.push(id);
    fx(state, { k: 'gain', seat: p.seat, id, to: 'hand' });
    log(state, `${p.name} берёт «${CARDS[id].name}» из ряда`);
    refillRow(state);
};
STEPS.locPoorRemove = (state, step) => {
    if (!step.ids.length) return;
    for (const id of step.ids) if (clearRowCard(state, id)) state.removedRow.push(id);
    log(state, `Из ряда убраны: ${step.ids.map(id => '«' + CARDS[id].name + '»').join(', ')}`);
    refillRow(state);
};

// ---------------------------------------------------------------------------------------------
// Meditation (База.md p. 15)
// ---------------------------------------------------------------------------------------------
export function meditationOptions(state, p) {
    const out = [];
    for (const t of SKILLTROPHIES) {
        if (p.skills[t.skill] < 5) continue;
        if (!state.skillTrophies.some(x => x.startsWith(t.id + '#'))) continue;
        if (p.trophies.some(x => x.kind === 'skill' && x.id.startsWith(t.id))) continue;
        out.push(t);
    }
    return out;
}
STEPS.meditate = (state, step) => {
    const p = state.players[step.seat];
    const inst = state.skillTrophies.find(x => x.startsWith(step.trophy + '#'));
    removeFrom(state.skillTrophies, inst);
    log(state, `${p.name} медитирует и получает трофей за навык`, { kind: 'trophy' });
    push(state, { op: 'gainTrophy', seat: p.seat, kind: 'skill', id: inst }, { op: 'phase3' });
};

// ---------------------------------------------------------------------------------------------
// Phase III (База.md pp. 18–19)
// ---------------------------------------------------------------------------------------------
STEPS.phase3 = (state) => {
    const t = state.turn;
    const p = state.players[t.seat];
    // Фаза III идёт только после того, как отыграли свой третий этап те, кто передал ход раньше.
    if (phase3Blockers(state, t).length) { t.wait3 = true; return; }
    t.wait3 = false;
    t.phase = 3;
    // Monster trophies that grant an extra draw for ending phase II in a terrain.
    if (hasTrophy(p, 'MON-12') && LOC[p.loc].terrain === 'mountain') t.drawDelta++;
    if (hasTrophy(p, 'MON-19') && LOC[p.loc].terrain === 'water') t.drawDelta++;
    // Медвежьи меха (SK-EV-07): phase II ended on an island.
    if (hasGear(p, 'SK-EV-07') && LOC[p.loc].island) { t.drawDelta++; log(state, `${p.name}: медвежьи меха — +1 карта в фазу III`); }
    push(state, { op: 'p3discardAsk' });
};
STEPS.p3discardAsk = (state) => {
    const p = state.players[state.turn.seat];
    const min = Math.max(0, p.hand.length - PHASE3_HAND);
    if (!p.hand.length) { push(state, { op: 'p3draw' }); return; }
    ask(state, {
        seat: p.seat, kind: 'cards', from: 'hand', ids: p.hand.slice(), min, max: p.hand.length, ui: 'hand', big: true,
        title: 'Фаза III: сброс', text: min ? `Сбросьте карты, чтобы в руке осталось не больше 3 (минимум ${min}).` : 'Можно сбросить любые карты (необязательно).',
        op: 'p3discard', args: {},
    });
};
STEPS.p3discard = (state, step) => {
    const p = state.players[state.turn.seat];
    for (const id of step.ids) { removeFrom(p.hand, id); p.discard.push(id); }
    if (step.ids.length) { log(state, `${p.name} сбрасывает ${step.ids.length} карт(ы)`); fx(state, { k: 'discard', seat: p.seat, ids: step.ids }); }
    push(state, { op: 'p3draw' });
};
STEPS.p3draw = (state) => {
    const t = state.turn;
    const p = state.players[t.seat];
    let n = Math.max(0, PHASE3_HAND - p.hand.length) + t.drawDelta;
    if (t.p3fixed != null) n = t.p3fixed;
    n = Math.max(0, n);
    tutorialStackDraw(state, p);
    const got = drawCards(state, p, n);
    if (got) log(state, `${p.name} берёт ${got} карт(ы)`);
    push(state, { op: 'p3buyAsk' });
};
export function buyOptions(state, p) {
    return rowOf(state, p).map((id, slot) => {
        if (!id) return null;
        const cost = buyCost(state, p, slot);
        if (cost < 0) return { slot, id, cost, burn: true, ok: p.hand.length >= 1 };
        // A free card does not fit into a full hand (База.md p. 9); a paid one frees its place.
        const full = cost === 0 && !handRoom(p);
        return { slot, id, cost, full, ok: !full && p.hand.length >= cost };
    }).filter(Boolean);
}
STEPS.p3buyAsk = (state) => {
    const p = state.players[state.turn.seat];
    const opts = buyOptions(state, p);
    if (!opts.some(o => o.ok)) { log(state, opts.some(o => o.full) ? `${p.name}: в руке уже 7 карт — карта из ряда не берётся` : `${p.name} не может оплатить ни одну карту ряда`); push(state, { op: 'endTurn' }); return; }
    ask(state, {
        seat: p.seat, kind: 'choice', ui: 'row', title: 'Фаза III: новая карта',
        text: 'Обязательно возьмите 1 карту из ряда, сбросив из руки карты по её стоимости.',
        options: opts.map(o => ({ id: String(o.slot), label: `${CARDS[o.id].name} — ${o.burn ? 'убрать 1 карту' : o.cost}`, cost: o.cost, burn: !!o.burn, disabled: !o.ok, hint: o.ok ? '' : o.full ? HAND_FULL : o.burn ? 'Нужна карта в руке, чтобы убрать её из игры' : 'Мало карт в руке' })),
        op: 'p3buyPick', args: {}, row: rowKey(state, p), rowWatch: { seat: p.seat, step: { op: 'p3buyAsk' } },
    });
};
STEPS.p3buyPick = (state, step) => {
    const p = state.players[state.turn.seat];
    const slot = Number(step.choice);
    const cost = buyCost(state, p, slot);
    if (cost < 0) {
        ask(state, {
            seat: p.seat, kind: 'cards', from: 'hand', ui: 'hand', ids: p.hand.slice(), min: 1, max: 1, big: true,
            title: 'Оплата: убрать карту из игры', text: `Чтобы взять «${CARDS[rowOf(state, p)[slot]].name}», уберите из игры 1 карту из руки.`,
            op: 'p3buyPay', args: { slot, burn: true }, rowWatch: { seat: p.seat, step: { op: 'p3buyAsk' }, slot },
        });
        return;
    }
    if (cost === 0) { push(state, { op: 'p3buyPay', slot, ids: [] }); return; }
    ask(state, {
        seat: p.seat, kind: 'cards', from: 'hand', ui: 'hand', ids: p.hand.slice(), min: cost, max: cost,
        title: `Оплата «${CARDS[rowOf(state, p)[slot]].name}»: сбросьте ${cost}`,
        text: `Выделите в руке ровно ${cost} ${cost === 1 ? 'карту' : cost < 5 ? 'карты' : 'карт'} и нажмите «Готово» — карта «${CARDS[rowOf(state, p)[slot]].name}» перейдёт к вам.`,
        op: 'p3buyPay', args: { slot }, rowWatch: { seat: p.seat, step: { op: 'p3buyAsk' }, slot },
    });
};
STEPS.p3buyPay = (state, step) => {
    const p = state.players[state.turn.seat];
    const row = rowOf(state, p);
    const id = row[step.slot];
    if (step.burn) for (const c of step.ids) { removeFrom(p.hand, c); p.removed.push(c); log(state, `${p.name} убирает из игры «${CARDS[c].name}»`); }
    else for (const c of step.ids) { removeFrom(p.hand, c); p.discard.push(c); }
    row[step.slot] = null;
    p.hand.push(id);
    fx(state, { k: 'gain', seat: p.seat, id, to: 'hand', slot: step.slot, row: rowKey(state, p) });
    log(state, `${p.name} получает «${CARDS[id].name}»${step.burn ? '' : step.ids.length ? `, сбросив ${step.ids.length}` : ''}`);
    // Solo: if the card was not taken from the rightmost cell, that cell's card leaves the game.
    if (state.solo && step.slot !== 5 && state.row[5]) {
        const gone = state.row[5];
        state.row[5] = null;
        state.removedRow.push(gone);
        log(state, `Одиночная игра: «${CARDS[gone].name}» из правой ячейки убрана из игры`);
    }
    // «Чародеи» (p. 5): the card at the same position of the other row leaves the game.
    if (state.mrow) {
        const other = state[rowKey(state, p) === 'mrow' ? 'row' : 'mrow'];
        const gone = other[step.slot];
        if (gone) {
            other[step.slot] = null;
            state.removedRow.push(gone);
            log(state, `«${CARDS[gone].name}» из ${rowKey(state, p) === 'mrow' ? 'обычного ряда' : 'ряда чародеев'} (та же позиция) убрана из игры`);
        }
    }
    refillRow(state);
    push(state, { op: 'endTurn' });
};

// ---------------------------------------------------------------------------------------------
// Dice poker (База.md p. 14, p. 35; solo table p. 33)
// ---------------------------------------------------------------------------------------------
export const POKER_NAMES = ['Ничего', 'Пара', 'Две пары', 'Тройка', 'Малый стрит', 'Большой стрит', 'Фул-хаус', 'Каре', 'Покер'];
/** One illustrative roll per hand rank, in the same order as POKER_NAMES — the client's
 *  combination hint draws these faces instead of only naming the ranks. */
export const POKER_EXAMPLES = [
    [6, 4, 3, 2, 1], // ничего: нет пары и нет стрита
    [5, 5, 4, 2, 1], // пара пятёрок
    [6, 6, 3, 3, 1], // две пары: шестёрки и тройки
    [6, 6, 6, 4, 2], // тройка шестёрок
    [5, 4, 3, 2, 1], // малый стрит 1–5
    [6, 5, 4, 3, 2], // большой стрит 2–6
    [5, 5, 5, 3, 3], // фул-хаус: тройка пятёрок и пара троек
    [4, 4, 4, 4, 1], // каре четвёрок
    [6, 6, 6, 6, 6], // покер: пять шестёров
];
export const SOLO_POKER = [0, 0, 1, 2, 3, 3, 4, 5, 6];
/** Hand value as a comparable array: [rank, ...tie-breakers]. */
export function pokerValue(dice) {
    const cnt = {};
    for (const d of dice) cnt[d] = (cnt[d] || 0) + 1;
    const groups = Object.entries(cnt).map(([v, c]) => ({ v: Number(v), c })).sort((a, b) => b.c - a.c || b.v - a.v);
    const sorted = dice.slice().sort((a, b) => b - a);
    const kick = (used) => sorted.filter(d => !used.includes(d));
    const sig = groups.map(g => g.c).join('');
    if (sig === '5') return [8, groups[0].v];
    if (sig === '41') return [7, groups[0].v, groups[1].v];
    if (sig === '32') return [6, groups[0].v, groups[1].v];
    if (groups.length === 5 && sorted[0] === 6 && sorted[4] === 2) return [5];
    if (groups.length === 5 && sorted[0] === 5 && sorted[4] === 1) return [4];
    if (sig === '311') return [3, groups[0].v, ...kick([groups[0].v])];
    if (sig === '221') return [2, Math.max(groups[0].v, groups[1].v), Math.min(groups[0].v, groups[1].v), groups[2].v];
    if (sig === '2111') return [1, groups[0].v, ...kick([groups[0].v])];
    return [0, ...sorted];
}
export function comparePoker(a, b) {
    const va = pokerValue(a), vb = pokerValue(b);
    for (let i = 0; i < Math.max(va.length, vb.length); i++) {
        const x = va[i] ?? 0, y = vb[i] ?? 0;
        if (x !== y) return x - y;
    }
    return 0;
}
/** Which dice an automatic opponent rerolls: keep groups (or a near straight), reroll the rest. */
export function autoReroll(dice) {
    const v = pokerValue(dice);
    if (v[0] >= 4) return [];
    const cnt = {};
    dice.forEach(d => { cnt[d] = (cnt[d] || 0) + 1; });
    const keepVals = Object.keys(cnt).map(Number).filter(k => cnt[k] >= 2);
    if (keepVals.length) return dice.map((d, i) => keepVals.includes(d) ? -1 : i).filter(i => i >= 0);
    // No pair: keep the 2..6 or 1..5 run if four distinct dice already fit it.
    for (const run of [[2, 3, 4, 5, 6], [1, 2, 3, 4, 5]]) {
        const fit = dice.filter(d => run.includes(d));
        if (new Set(fit).size >= 4) {
            const seen = new Set();
            return dice.map((d, i) => { if (run.includes(d) && !seen.has(d)) { seen.add(d); return -1; } return i; }).filter(i => i >= 0);
        }
    }
    const hi = Math.max(...dice);
    return dice.map((d, i) => d === hi ? -1 : i).filter(i => i >= 0).slice(0, 4);
}
