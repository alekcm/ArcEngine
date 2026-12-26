// endgame.mjs — final checks: engines, destination, infection, objectives.

import { OPS, ask, next, log, pname, isContam, isInfected, gainContamination, isOriginal, CARCASS_SUPPLY, carcassesInPlay } from './core.mjs';
import { eclosionProcedure } from './actions.mjs';
import { shuffle } from '../rng.mjs';
import { OBJECTIVES, COORDINATE_CARDS, DESTINATION_NAMES, ITEMS, FEATS, objectiveTextOf } from '../data/cards.mjs';
import { CARNOMORPH_MUTATIONS } from '../data/carnomorphs.mjs';
import { isReduxCarnomorphs } from '../dlc.mjs';
import { mutationOptions } from './carnomorphs.mjs';

function objectiveOf(p) { return p.objective || p.objectives[0]; }
function defOf(p) { const ob = objectiveOf(p); return OBJECTIVES[ob.kind][ob.id]; }

OPS['game.end'] = (state, step = {}) => {
    if (state.result) return;
    // 23.4: a surviving player who still holds 2 Objectives must choose 1 first.
    const undecided = state.players.find(p => p.status !== 'dead' && p.objectives.length === 2);
    if (undecided) {
        ask(state, { kind: 'choice', player: undecided.id, title: 'Конец игры: выберите цель, которую оставите', options: undecided.objectives.map(o => ({ id: o.id, label: OBJECTIVES[o.kind][o.id].name, desc: objectiveTextOf(OBJECTIVES[o.kind][o.id], state.players, state.enemySet) })) },
            { op: 'game.endPick', player: undecided.id });
        return;
    }
    const prepared = step.finalized ? { reasons: step.reasons || {}, destination: step.destination } : state.enemySet === 'carnomorphs' ? state.carnomorphEnd : state.enemySet === 'voidseeders' ? state.voidEnd : null;
    if (!prepared) log(state, '═══ КОНЕЦ ИГРЫ ═══', 'event');
    const onBoard = p => p.status === 'active' || p.status === 'hibernating';
    const reasons = prepared ? prepared.reasons : {};
    const fail = (p, why) => { if (p.status !== 'dead') { p.status = 'dead'; reasons[p.id] = why; log(state, '☠ ' + pname(p) + ': ' + why + '.', 'death'); } };

    let destination = prepared ? prepared.destination : null;
    if (!prepared && !state.shipDestroyed) {
        // 22.2: the ship jumps — awake characters aboard die
        for (const p of state.players.filter(p => p.status === 'active')) fail(p, 'прыжок в гиперпространство без гибернации');
        // 1. Engines
        const working = state.secret.engines.filter(e => e.working).length;
        log(state, 'Двигатели: исправно ' + working + ' из 3.', 'event');
        if (working < 2) { for (const p of state.players.filter(onBoard)) fail(p, 'корабль не смог уйти в гиперпространство'); state.shipDestroyed = true; }
        else {
            // 2. Destination
            const card = COORDINATE_CARDS.find(c => c.id === state.secret.coordinates);
            destination = card[state.destination];
            log(state, 'Пункт назначения ' + state.destination + ' — ' + DESTINATION_NAMES[destination] + '.', 'event');
            // 23.2: hibernating characters die unless the ship reaches Earth (or their Objective makes an exception)
            for (const p of state.players.filter(onBoard)) {
                const d = defOf(p);
                // "Best Friends Forever" also inherits the printed hibernation exception of the
                // hibernating friend it coexists with.
                const friendSafe = d.check === 'bff' && state.players.some(o => o.id !== p.id && o.status === 'hibernating'
                    && (o.objective || o.objectives[0]) && (OBJECTIVES[(o.objective || o.objectives[0]).kind][(o.objective || o.objectives[0]).id].hiberSafe === destination));
                const safe = d.hiberSafe === destination || friendSafe;
                if (destination !== 'earth' && !safe) fail(p, 'гибернация: корабль прибыл не на Землю (' + DESTINATION_NAMES[destination] + ')');
            }
        }
    }
    if (state.enemySet === 'carnomorphs' && !prepared) {
        state.carnomorphEnd = { reasons, destination };
        next(state, { op: 'game.carnomorphFinal', index: 0 });
        return;
    }
    if (state.enemySet === 'voidseeders' && !prepared) {
        state.voidEnd = { reasons, destination };
        next(state, { op: 'game.voidFinal', index: 0 });
        return;
    }
    // Table flow: the final infection check owns the middle of the screen and resolves one survivor
    // at a time. The facilitator never publishes a premature alive/dead result.
    if (state.ui && state.ui.finalDraw && !step.finalized && state.enemySet !== 'carnomorphs' && state.enemySet !== 'voidseeders') {
        next(state, { op: 'game.finalBase', index: 0, destination, reasons });
        return;
    }
    // 3. Infection → Contamination → shuffle → Eclosion (23.3). A Larva is NOT an automatic death:
    // the character adds one Contamination, merges and shuffles the deck, then resolves Eclosion
    // (draw 4); only a Contamination among those four cards kills.
    if (!step.finalized) for (const p of (state.enemySet === 'carnomorphs' || state.enemySet === 'voidseeders' ? [] : state.players.filter(p => p.status !== 'dead'))) {
        const all = [...p.hand, ...p.deck, ...p.discard].filter(isContam);
        const infected = p.larva || (state.enemySet === 'chytrids' && p.chySpore) || all.some(c => isInfected(state, c));
        log(state, pname(p) + ': проверка заражения — карт ' + all.length + (p.larva ? ', личинка' : '') + ' → ' + (infected ? 'ЗАРАЖЁН' : 'чист') + '.', infected ? 'bad' : 'good');
        if (!infected) continue;
        // Original p. 11 step Б: shuffle ALL cards (Action + Contamination) into a new deck and draw
        // 4 — no extra Contamination card is added; that is the Redux 23.3 procedure.
        if (!(isOriginal(state))) gainContamination(state, p, 1);
        p.deck = shuffle(state, [...p.deck, ...p.hand.splice(0), ...p.discard.splice(0)]);
        const before = p.status;
        eclosionProcedure(state, p, { final: true });
        if (p.status === 'dead') {
            if (reasons[p.id] === undefined) reasons[p.id] = 'вылупление личинки при финальной проверке';
            log(state, '☠ ' + pname(p) + ': финальная процедура вылупления — заражение в четырёх картах.', 'death');
        } else if (before !== 'dead') {
            log(state, pname(p) + ': финальная процедура вылупления пройдена — заражения среди четырёх карт нет.', 'good');
        }
    }
    // 4. Objectives
    const results = state.players.map(p => {
        const alive = p.status !== 'dead';
        const ob = objectiveOf(p);
        const def = OBJECTIVES[ob.kind][ob.id];
        const done = checkObjective(state, p, def, destination);
        const win = alive && done;
        const why = !alive ? (reasons[p.id] || 'погиб') : done ? 'цель выполнена' : 'цель не выполнена';
        log(state, (win ? '🏆 ' : '✖ ') + pname(p) + ' — ' + (win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ') + ' (' + why + ').', win ? 'good' : 'bad');
        return { player: p.id, win, alive, objective: def.name, objectiveText: objectiveTextOf(def, state.players, state.enemySet), why };
    });
    state.result = { destination, shipDestroyed: state.shipDestroyed, results };
    delete state.carnomorphEnd; delete state.voidEnd;
    state.queue = []; state.prompt = null; state.resume = null;
};

// Public, table-led ending: each player sees the parasite/analogue first, then personally reveals
// every card in the final draw. The server may inspect the selected set to put contamination last,
// but neither the order nor the outcome is exposed until the player's own clicks reveal it.
function finalParasiteText(state, p) {
    if (state.enemySet === 'chytrids') return 'Спора хитрида: ' + (p.chySpore ? 'есть' : 'нет') + '.';
    if (state.enemySet === 'carnomorphs') return 'Мутация: ' + (p.mutationCard ? 'есть' : 'нет') + ' · фишки мутации: ' + (p.mutationMarkers || 0) + '.';
    if (state.enemySet === 'voidseeders') return 'Безумие: ' + (p.madness || 0) + ' из 5.';
    return 'Личинка: ' + (p.larva ? 'есть' : 'нет') + '.';
}
function askFinalNotice(state, p, then, title = 'Финальная проверка выживания') {
    ask(state, { kind: 'finalNotice', player: p.id, title, text: finalParasiteText(state, p) + '\nИгроки за столом: дождитесь, пока ' + p.name + ' начнёт проверку.' }, then);
}
function beginPublicDraw(state, p, count, then, title, resolveOp = 'game.finalDrawResolved', resolveData = {}) {
    const all = shuffle(state, [...p.hand.splice(0), ...p.deck.splice(0), ...p.discard.splice(0)]);
    const selected = all.splice(0, count);
    // Keep precisely the shuffled selection, but make every normal card precede contamination.
    // This is intentionally an open-table theatrical convenience, not an extra information leak.
    selected.sort((a, b) => Number(isContam(a)) - Number(isContam(b)));
    p.deck = all;
    state.finalDraw = { player: p.id, count: selected.length, drawPile: selected, revealed: [], resolveOp, resolveData };
    if (!selected.length) { delete state.finalDraw; next(state, then); return; }
        ask(state, { kind: 'finalDraw', player: p.id, title, text: 'Вытяните и покажите карты по одной. Все остальные наблюдают.', count: selected.length },
        { op: 'game.finalDrawOne', player: p.id, then, resolveOp });
}
OPS['game.finalDrawOne'] = (state, step) => {
    const d = state.finalDraw, p = d && state.players[d.player];
    if (!d || !p) { next(state, step.then); return; }
    const card = d.drawPile.shift();
    if (card !== undefined) {
        p.hand.push(card); d.revealed.push(card);
    }
    if (d.drawPile.length) {
        ask(state, { kind: 'finalDraw', player: p.id, title: 'Финальная проверка · ' + d.revealed.length + ' из ' + d.count,
            text: 'Следующую карту тянет ' + p.name + '.', count: d.count }, { op: 'game.finalDrawOne', player: p.id, then: step.then, resolveOp: d.resolveOp });
        return;
    }
    d.complete = true;
    ask(state, { kind: 'finalReveal', player: p.id, title: 'Все карты открыты',
        text: 'Теперь проверьте результат. Все карты остаются открыты перед итоговым разрешением.', count: d.count },
        { op: 'game.finalDrawFinish', player: p.id, then: step.then, resolveOp: d.resolveOp });
};
OPS['game.finalDrawFinish'] = (state, step) => {
    const d = state.finalDraw;
    delete state.finalDraw;
    next(state, { ...(d?.resolveData || {}), op: d?.resolveOp || 'game.finalDrawResolved', player: step.player, then: step.then });
};
OPS['game.finalDrawResolved'] = (state, step) => {
    const p = state.players[step.player];
    eclosionProcedure(state, p, { final: true, drawnAlready: true });
    if (p.status === 'dead') log(state, '☠ ' + pname(p) + ': погибает при финальной проверке заражения.', 'death');
    // Eclosion may queue an attack; keep it ahead of the next survivor's check.
    state.queue.push(step.then);
};
OPS['game.finalBase'] = (state, step) => {
    const p = state.players[step.index];
    if (!p) { next(state, { op: 'game.end', finalized: true, destination: step.destination, reasons: step.reasons }); return; }
    const after = { op: 'game.finalBase', index: step.index + 1, destination: step.destination, reasons: step.reasons };
    if (p.status === 'dead') { next(state, after); return; }
    const contaminants = [...p.hand, ...p.deck, ...p.discard].filter(isContam);
    const infected = p.larva || (state.enemySet === 'chytrids' && p.chySpore) || contaminants.some(c => isInfected(state, c));
    askFinalNotice(state, p, { op: 'game.finalBaseResolve', player: p.id, infected, after });
};
OPS['game.finalBaseResolve'] = (state, step) => {
    const p = state.players[step.player];
    if (!step.infected) {
        log(state, pname(p) + ': финальная проверка пройдена — заражения нет.', 'good');
        next(state, step.after); return;
    }
    if (!isOriginal(state)) gainContamination(state, p, 1);
    const n = state.enemySet === 'chytrids' && (state.chyWeaknesses || []).includes('parasitism') ? 3 : 4;
    beginPublicDraw(state, p, n, { op: 'game.finalBaseResolveAfterDraw', player: p.id, after: step.after }, 'Финальная процедура вылупления');
};
OPS['game.finalBaseResolveAfterDraw'] = (state, step) => {
    const p = state.players[step.player];
    if (p.status === 'dead' && step.after.reasons[p.id] === undefined) step.after.reasons[p.id] = 'заражение при финальной проверке';
    next(state, step.after);
};

// Voidseeder final check: count all infections without exceeding 5; at level 5 shuffle the
// complete hand/deck/discard once and check the top four (or three with the revealed weakness).
OPS['game.voidFinal'] = (state, step) => {
    const p = state.players[step.index];
    if (!p) { next(state, { op: 'game.end' }); return; }
    const after = { op: 'game.voidFinal', index: step.index + 1 };
    if (p.status === 'dead') { next(state, after); return; }
    if (state.ui && state.ui.finalDraw && !step.announced) {
        askFinalNotice(state, p, { op: 'game.voidFinal', index: step.index, announced: true }, 'Финальная проверка · Кошмары');
        return;
    }
    const infections = [...p.hand, ...p.deck, ...p.discard].filter(isContam).length;
    p.madness = Math.min(5, p.madness + infections);
    if (!(state.ui && state.ui.finalDraw && p.madness === 5))
        log(state, pname(p) + ': финальная проверка — инфекций ' + infections + ', безумие ' + p.madness + '.', 'event');
    if (p.madness === 5) {
        const count = (state.voidWeaknesses || []).includes('mentalResilience') ? 3 : 4;
        if (state.ui && state.ui.finalDraw) {
            beginPublicDraw(state, p, count, after, 'Финальная проверка безумия', 'game.voidDrawResolved');
            return;
        }
        p.deck = shuffle(state, [...p.hand.splice(0), ...p.deck.splice(0), ...p.discard.splice(0)]);
        p.hand = p.deck.splice(0, count);
        if (p.hand.some(isContam)) {
            p.status = 'dead'; p.health = 0;
            state.voidEnd.reasons[p.id] = 'инфекция среди карт финальной проверки безумия';
            log(state, '☠ ' + pname(p) + ': инфекция среди карт финальной проверки безумия.', 'death');
        } else log(state, pname(p) + ': финальная проверка безумия пройдена.', 'good');
    }
    next(state, after);
};
OPS['game.voidDrawResolved'] = (state, step) => {
    const p = state.players[step.player];
    if (p.hand.some(isContam)) {
        p.status = 'dead'; p.health = 0;
        state.voidEnd.reasons[p.id] = 'инфекция среди карт финальной проверки безумия';
        log(state, '☠ ' + pname(p) + ': погибает — инфекция среди открытых карт финальной проверки безумия.', 'death');
    } else log(state, pname(p) + ': финальная проверка безумия пройдена.', 'good');
    next(state, step.then);
};

// Expansion final check: when a survivor lacks a mutation card, scan all their infection
// cards first. The ordinary two-card selection is secret even in a saved end-game prompt.
OPS['game.carnomorphFinal'] = (state, step) => {
    const p = state.players[step.index];
    if (!p) { next(state, { op: 'game.end' }); return; }
    const after = { op: 'game.carnomorphFinal', index: step.index + 1 };
    if (p.status === 'dead') { next(state, after); return; }
    if (state.ui && state.ui.finalDraw && !step.announced) {
        askFinalNotice(state, p, { op: 'game.carnomorphFinal', index: step.index, announced: true }, 'Финальная проверка · Карноморфы');
        return;
    }
    if (!p.mutationCard) {
        const cards = [...p.hand, ...p.deck, ...p.discard].filter(isContam);
        if (!cards.some(c => isInfected(state, c))) {
            log(state, pname(p) + ': финальная проверка мутации — заражённых карт нет.', 'good');
            next(state, after); return;
        }
        const offered = state.mutationDeck.splice(0, 2);
        if (!offered.length) { log(state, 'Финальная проверка: колода мутаций пуста.', 'minor'); next(state, after); return; }
        if (offered.length === 1) {
            p.mutationCard = offered[0]; p.mutationRedux = isReduxCarnomorphs(state);
            p.mutationRevealed = p.mutationRedux;   // Redux: «Reveal the chosen card immediately»
            next(state, { op: 'game.carnomorphDraw', player: p.id, then: after }); return;
        }
        ask(state, { kind: 'choice', secret: true, player: p.id, title: 'Финальная проверка: выберите карту мутации',
            options: mutationOptions(offered, state) },
            { op: 'game.carnomorphPick', player: p.id, offered, then: after });
        return;
    }
    next(state, { op: 'game.carnomorphDraw', player: p.id, then: after });
};
OPS['game.carnomorphPick'] = (state, step) => {
    const p = state.players[step.player];
    p.mutationCard = step.answer; p.mutationRedux = isReduxCarnomorphs(state);
    p.mutationRevealed = p.mutationRedux;
    state.mutationDeck.push(...step.offered.filter(id => id !== step.answer));
    shuffle(state, state.mutationDeck);
    next(state, { op: 'game.carnomorphDraw', player: p.id, then: step.then });
};
OPS['game.carnomorphDraw'] = (state, step) => {
    const p = state.players[step.player];
    if (p.status === 'dead') { next(state, step.then); return; }
    // Printed Step 2 (p. 6): everyone who has a Mutation card after the infection check gains
    // 1 Contamination card, and only that card is shuffled in with deck, discard and hand.
    if (!step.contaminationGiven) {
        gainContamination(state, p, 1);
        log(state, pname(p) + ': финальная проверка мутации — получена 1 карта заражения за карту мутации.', 'event');
        return next(state, { ...step, contaminationGiven: true });
    }
    // Final check is a single shuffle of all cards, not the regular draw routine (which can
    // reshuffle mid-draw or invoke an Android's in-game drawing abilities). Table mode lets the
    // player expose this selected four-card set one card at a time before resolving markers.
    if (state.ui && state.ui.finalDraw && !step.drawStaged) {
        beginPublicDraw(state, p, 4, step.then, 'Финальная проверка мутации', 'game.carnomorphDraw', { contaminationGiven: true, drawStaged: true });
        return;
    }
    if (!step.drawStaged) {
        p.deck = shuffle(state, [...p.hand.splice(0), ...p.deck.splice(0), ...p.discard.splice(0)]);
        p.hand = p.deck.splice(0, 4);
    }
    const count = p.hand.filter(isContam).length;
    p.mutationMarkers = (p.mutationMarkers || 0) + count;
    log(state, pname(p) + ': финальная проверка мутации — заражений среди четырёх карт: ' + count + ', фишек: ' + p.mutationMarkers + '.', count ? 'bad' : 'good');
    if (p.mutationMarkers >= 4) {
        p.status = 'dead'; p.health = 0;
        state.carnomorphEnd.reasons[p.id] = 'четвёртая фишка мутации при финальной проверке';
        log(state, '☠ ' + pname(p) + ': погибает от мутации при финальной проверке.', 'death');
    }
    next(state, step.then);
};

OPS['game.endPick'] = (state, step) => {
    const p = state.players[step.player];
    const keep = p.objectives.find(o => o.id === step.answer);
    p.objective = keep; p.objectives = [keep];
    log(state, pname(p) + ' выбирает цель перед финальной проверкой.', 'action');
    // 5.3: ...and removes 1 available Feat without resolving it
    if (state.feats && state.feats.length) {
        ask(state, { kind: 'choice', player: p.id, title: 'Уберите 1 доступный подвиг из игры (без розыгрыша)', options: state.feats.map(k => ({ id: k, label: FEATS[k].name, desc: FEATS[k].text })) }, { op: 'game.endFeat', player: p.id });
        return;
    }
    next(state, { op: 'game.end' });
};
OPS['game.endFeat'] = (state, step) => {
    const wasInPool = state.feats.includes(step.answer);
    state.feats = state.feats.filter(k => k !== step.answer);
    if (wasInPool) (state.featsUsed || (state.featsUsed = [])).push(step.answer);
    log(state, 'Подвиг «' + FEATS[step.answer].name + '» убран из игры.', 'minor');
    next(state, { op: 'game.end' });
};

/** Evaluate an objective definition for player `p`. `arrived` is the destination the ship reached (null if destroyed). */
export function checkObjective(state, p, def, destination) {
    const arrived = !state.shipDestroyed && destination;
    const bossDead = state.enemySet === 'carnomorphs' ? !!state.carnomorphButcherDead : state.enemySet === 'chytrids' ? !!state.chyQueenDead : state.enemySet === 'voidseeders' ? !!state.voidDespoilerDead : !!state.queenDead;
    const alive = o => o.status !== 'dead';
    const others = state.players.filter(o => o.id !== p.id);
    const onlySurvivor = alive(p) && others.every(o => !alive(o));
    const escaped = p.status === 'escaped';
    const hibernating = p.status === 'hibernating';
    const othersAlive = others.filter(alive);
    const othersOnBoardAlive = othersAlive.filter(o => o.status === 'active' || o.status === 'hibernating');
    const hasHeavy = t => p.heavy.some(h => h.type === t);
    const signal = !!p.signal;
    const nestDestroyed = !!state.nestDestroyed || (state.nestDiscovered && state.nestEggs <= 0);
    const fires = Object.values(state.roomState).filter(r => r.fire).length;
    const engines = state.secret.engines.filter(e => e.working).length;
    const last = state.finishOrder.length ? state.finishOrder[state.finishOrder.length - 1] : null;
    const finishedLast = last === p.id;
    // Cards that need an analysed Object say "… must be Analyzed" without naming a character, and
    // the rulebook settles it (rules p. 12, "Изучение слабостей Чужих"): «Не имеет значения, кто
    // Изучит Слабость, для выполнения этой Цели достаточно, чтобы Слабость была Изучена.» So the
    // analysis is table-wide: any character's Lab action counts. `p.analyzed` is written by the Lab
    // action only; `analyzedEgg` is the older per-character flag kept for saved games.
    const analyzed = type => state.players.some(o => !!o.analyzed?.[type])
        || (type === 'egg' && state.players.some(o => !!o.analyzedEgg));
    switch (def.check) {
        case 'bff': return (escaped && othersOnBoardAlive.length >= 1) || (hibernating && othersAlive.some(o => o.status === 'hibernating'));
        case 'disclosure': return p.knowledgeActive && hasHeavy('carcass');
        case 'disposing': return signal && state.shipDestroyed;
        case 'postMortem': return p.knowledgeActive && analyzed('corpse');
        case 'heroicEscape': return (finishedLast && othersAlive.length >= 1) || (escaped && othersOnBoardAlive.length >= 1);
        case 'highestBidder': return arrived === 'venus' || (escaped && [...p.items, ...(p.armor ? [p.armor] : [])].some(i => ITEMS[i.item].deck === 'support'));
        case 'hoarder': {
            const its = [...p.items, ...(p.armor ? [p.armor] : [])].filter(i => !i.start);
            const col = c => its.some(i => ITEMS[i.item].deck === c);
            return escaped && its.length >= 5 && col('green') && col('red') && col('yellow');
        }
        case 'insuranceFraud': return (escaped && arrived === 'space') || (signal && state.shipDestroyed);
        case 'oldestFriend': return (signal && arrived === 'earth') || onlySurvivor;
        case 'pristine': return arrived === 'earth' && (fires <= 1 || engines === 3);
        case 'pursuit': return p.knowledgeActive && p.knowledge >= 8;   // "have the maximum Knowledge" = 8
        case 'quarantine': return arrived === 'mars' || (arrived === 'earth' && nestDestroyed);
        // "a Red Character Corpse": the token of a dead Character (who != null). The blue crew
        // Corpse token (charCorpse without `who`, lying in the Hibernatorium in the original game)
        // is a different object and does not satisfy this Objective.
        case 'trophyHunter': return bossDead || p.heavy.some(h => h.type === 'charCorpse' && h.who != null);
        case 'veniVidiVici': return signal && nestDestroyed;
        case 'abOvo': return analyzed('egg');
        case 'alienCoverUp': return signal && !othersAlive.some(o => o.knowledge >= 7);
        case 'bugHunt': {
            // Printed: «к концу игры все доступные туши чужих должны быть выложены на корабле,
            // находиться в руках персонажей или быть сброшены» — so the whole supply has to be on the
            // table (Ship or hands) and nothing may leave the game another way.
            const supply = state.carcassSupply || CARCASS_SUPPLY;
            return (state.carcassesLost || 0) === 0 && carcassesInPlay(state) >= supply;
        }
        case 'seat': {
            const t = state.players.find(o => o.number === def.seat) || state.players[def.seat - 1];
            if (!t || t.id === p.id) return onlySurvivor;
            return !alive(t) || onlySurvivor;
        }
        case 'extremeBiology': return state.enemySet === 'chytrids' ? (state.chyWeaknesses || []).length >= 2 : state.enemySet === 'voidseeders' ? (state.voidWeaknesses || []).length >= 2 : state.weaknessMode ? (state.weaknesses || []).length >= 2 : (state.adaptationsRemoved || 0) >= 2;
        case 'fortune': return arrived === 'venus' || (signal && state.shipDestroyed);
        case 'necroscopy': return signal && analyzed('carcass');
        case 'priceless': return p.knowledgeActive && !state.shipDestroyed;
        case 'priorityOne': return (arrived === 'earth' && !bossDead && !nestDestroyed) || onlySurvivor;
        case 'perfectSpecimen': return hasHeavy('egg') && (escaped || p.knowledgeActive);
    }
    return false;
}
