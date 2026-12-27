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
function contamCardsOf(p) { return [...p.hand, ...p.deck, ...p.discard].filter(isContam); }

// The public contamination scan that opens the printed endgame (Original p. 11 step A; Redux
// 23.3 phase 1; Carnomorphs §10 step 1): every contamination card in hand+deck+discard is turned
// over one by one in front of the whole table. `mode` says what an infected card grants:
// a Larva (base game), a spore (chytrids) or a Mutation card (carnomorphs). Players who already
// carry the parasite/mutation skip the scan entirely — their caller checks that before staging.
function beginPublicScan(state, p, mode, then, title = 'Проверка заражения') {
    const pile = shuffle(state, contamCardsOf(p));
    state.finalScan = { player: p.id, mode, pile, revealed: [], then, order: [...pile] }; // order: view.mjs keeps scanAll in it, so a turned card never leaves its cell
    ask(state, { kind: 'finalScan', player: p.id, title, count: pile.length,
        text: 'Карты заражения переворачиваются по одной перед всем столом.' },
        { op: 'game.finalScanOne', player: p.id });
}
OPS['game.finalScanOne'] = (state, step) => {
    const sc = state.finalScan, p = sc && state.players[sc.player];
    if (!sc || !p) { next(state, step.then); return; }
    // Any card may be checked, in any order: the answer can name the pile card to turn
    // (step.answer.card); a plain 'flip' turns the pile top, as before.
    let card;
    const want = step.answer && typeof step.answer === 'object' ? step.answer.card : null;
    const at = want ? sc.pile.indexOf(want) : -1;
    if (at >= 0) card = sc.pile.splice(at, 1)[0];
    else card = sc.pile.shift();
    if (card !== undefined) sc.revealed.push(card);
    if (sc.pile.length) {
        ask(state, { kind: 'finalScan', player: p.id, title: 'Проверка заражения · ' + sc.revealed.length + ' из ' + (sc.revealed.length + sc.pile.length),
            count: sc.revealed.length + sc.pile.length, text: 'Следующую карту заражения переворачивает ' + p.name + '.' },
            { op: 'game.finalScanOne', player: p.id });
        return;
    }
    sc.found = sc.revealed.filter(c => isInfected(state, c)).length;
    ask(state, { kind: 'finalScanResult', player: p.id, title: 'Проверка заражения завершена',
        lastInFinale: !finaleContinuesAfter(state, sc.then),
        text: 'Заражённых карт: ' + sc.found + ' из ' + sc.revealed.length + '.', count: sc.revealed.length, found: sc.found },
        { op: 'game.finalScanDone', player: p.id, then: sc.then });
};
OPS['game.finalScanDone'] = (state, step) => {
    const sc = state.finalScan, p = sc && state.players[sc.player];
    delete state.finalScan;
    if (!sc || !p) { next(state, step.then); return; }
    const total = sc.revealed.length, found = sc.found || 0;
    if (sc.mode === 'carnomorph') {
        if (!found) {
            log(state, pname(p) + ': проверка заражения мутации — заражённых карт нет (' + total + '), карты мутации не будет.', 'good');
            next(state, step.then); return;
        }
        log(state, '☣ ' + pname(p) + ': проверка заражения мутации — заражённых карт ' + found + ' из ' + total + '. Выдаётся карта мутации.', 'bad');
        carnomorphGrantMutation(state, p, step.then);
        return;
    }
    if (!found) {
        log(state, pname(p) + ': проверка заражения — заражённых карт нет (' + total + ' карт).', 'good');
    } else if (state.enemySet === 'chytrids') {
        p.chySpore = true;
        log(state, '☣ ' + pname(p) + ': проверка заражения — заражённых карт ' + found + ' из ' + total + ': поставлена спора хитрида.', 'bad');
    } else {
        p.larva = true;
        log(state, '☣ ' + pname(p) + ': проверка заражения — заражённых карт ' + found + ' из ' + total + ': поставлена личинка.', 'bad');
    }
    next(state, step.then);
};

// Silent (non-table) scan with the same outcome: is any contamination card infected?
function scanFindsInfected(state, p) {
    const cards = contamCardsOf(p);
    return { total: cards.length, found: cards.filter(c => isInfected(state, c)).length };
}

/** Will any later finale prompt still happen after the current draw resolves? The client labels
 *  its resolve button from this («next player» vs «to the results»): base/voidseeders announce a
 *  notice to every later survivor, carnomorphs only to later mutation holders. */
function finaleContinuesAfter(state, then) {
    // The continuation step may sit behind a resolver step (base game: ...AfterDraw -> finalBase),
    // so walk the after/then chain to the step that carries the next player index.
    let step = then, idx = null;
    for (let d = 0; step && d < 4 && idx === null; d++) {
        if (typeof step.index === 'number') idx = step.index;
        else step = step.after || step.then;
    }
    if (idx === null) return true;
    const rest = state.players.slice(idx);
    if (state.enemySet === 'carnomorphs') return rest.some(x => x.status !== 'dead' && x.mutationCard);
    return rest.some(x => x.status !== 'dead');
}

function beginPublicDraw(state, p, count, then, title, resolveOp = 'game.finalDrawResolved', resolveData = {}, sealMode = null) {
    const all = shuffle(state, [...p.hand.splice(0), ...p.deck.splice(0), ...p.discard.splice(0)]);
    const selected = all.splice(0, count);
    // Keep precisely the shuffled selection, but make every normal card precede contamination.
    // This is intentionally an open-table theatrical convenience, not an extra information leak.
    selected.sort((a, b) => Number(isContam(a)) - Number(isContam(b)));
    p.deck = all;
    // `sealMode` marks when the outcome can no longer change: 'firstContam' (base/chytrids/
    // voidseeders — one contamination card among the drawn set is lethal) or 'markers'
    // (carnomorphs — lethal once earlier mutation points plus drawn contamination reach 4).
    // From that card on, the rest of the pile is turned over automatically instead of asking
    // the player to keep drawing into a settled death.
    state.finalDraw = { player: p.id, count: selected.length, drawPile: selected, revealed: [], resolveOp, resolveData,
        sealMode, sealMarkers: sealMode === 'markers' ? (p.mutationMarkers || 0) : 0, autoRevealed: false };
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
    // Once the outcome is sealed (a lethal contamination card is face up), turn the rest of the
    // pile over at once: nothing the remaining cards show can change the result.
    const contamSeen = d.revealed.filter(isContam).length;
    const sealed = d.sealMode === 'firstContam' ? contamSeen > 0
        : d.sealMode === 'markers' ? (d.sealMarkers || 0) + contamSeen >= 4 : false;
    if (sealed && d.drawPile.length) {
        while (d.drawPile.length) {
            const rest = d.drawPile.shift();
            p.hand.push(rest); d.revealed.push(rest);
        }
        d.autoRevealed = true;
    }
    if (d.drawPile.length) {
        ask(state, { kind: 'finalDraw', player: p.id, title: 'Финальная проверка · ' + d.revealed.length + ' из ' + d.count,
            text: 'Следующую карту тянет ' + p.name + '.', count: d.count }, { op: 'game.finalDrawOne', player: p.id, then: step.then, resolveOp: d.resolveOp });
        return;
    }
    d.complete = true;
    ask(state, { kind: 'finalReveal', player: p.id, title: 'Все карты открыты', autoRevealed: !!d.autoRevealed,
        lastInFinale: !finaleContinuesAfter(state, step.then),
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
const baseHasParasite = (state, p) => !!p.larva || (state.enemySet === 'chytrids' && !!p.chySpore);
// Printed two-phase ending (Redux 23.3; Original p. 11 step 3): phase 'scan' walks every survivor
// without a larva/spore through the public contamination scan — an infected card places the
// larva/spore — and only then does phase 'draw' announce the eclosion draw to everyone who now
// carries one. Players who already had a larva skip the scan straight to the draw.
OPS['game.finalBase'] = (state, step) => {
    const phase = step.phase || 'scan';
    const p = state.players[step.index];
    if (!p) {
        if (phase === 'scan') { next(state, { op: 'game.finalBase', phase: 'draw', index: 0, destination: step.destination, reasons: step.reasons }); return; }
        next(state, { op: 'game.end', finalized: true, destination: step.destination, reasons: step.reasons }); return;
    }
    const after = { op: 'game.finalBase', phase, index: step.index + 1, destination: step.destination, reasons: step.reasons };
    if (p.status === 'dead') { next(state, after); return; }
    if (phase === 'scan') {
        if (baseHasParasite(state, p)) {
            log(state, pname(p) + ': ' + (state.enemySet === 'chytrids' ? 'спора уже есть' : 'личинка уже есть') + ' — шаг сканирования пропущен.', 'minor');
            next(state, after); return;
        }
        const contaminants = contamCardsOf(p);
        if (!contaminants.length) {
            log(state, pname(p) + ': карт заражения нет — проверка чиста.', 'good');
            next(state, after); return;
        }
        if (state.ui && state.ui.finalDraw) { beginPublicScan(state, p, 'base', after); return; }
        const { total, found } = scanFindsInfected(state, p);
        if (found) {
            if (state.enemySet === 'chytrids') p.chySpore = true; else p.larva = true;
            log(state, '☣ ' + pname(p) + ': проверка заражения — заражённых карт ' + found + ' из ' + total + ': поставлена ' + (state.enemySet === 'chytrids' ? 'спора хитрида' : 'личинка') + '.', 'bad');
        } else {
            log(state, pname(p) + ': проверка заражения — заражённых карт нет (' + total + ' карт).', 'good');
        }
        next(state, after); return;
    }
    // Phase 'draw': the eclosion announcement reaches only carriers of larva/spore — a player
    // the scan left clean is already done, so no 'start the check' screen may follow their
    // scan result (carnomorphs already skipped theirs the same way).
    if (!baseHasParasite(state, p)) {
        log(state, pname(p) + ': финальная проверка пройдена — ' + (state.enemySet === 'chytrids' ? 'споры нет' : 'личинки нет') + '.', 'good');
        next(state, after); return;
    }
    askFinalNotice(state, p, { op: 'game.finalBaseResolve', player: p.id, after });
};
OPS['game.finalBaseResolve'] = (state, step) => {
    const p = state.players[step.player];
    if (!baseHasParasite(state, p)) {
        log(state, pname(p) + ': финальная проверка пройдена — заражения нет.', 'good');
        next(state, step.after); return;
    }
    if (!isOriginal(state)) gainContamination(state, p, 1);
    const n = state.enemySet === 'chytrids' && (state.chyWeaknesses || []).includes('parasitism') ? 3 : 4;
    beginPublicDraw(state, p, n, { op: 'game.finalBaseResolveAfterDraw', player: p.id, after: step.after }, 'Финальная процедура вылупления', 'game.finalDrawResolved', {}, 'firstContam');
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
            beginPublicDraw(state, p, count, after, 'Финальная проверка безумия', 'game.voidDrawResolved', {}, 'firstContam');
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

// Expansion final check, printed §10 in two global phases: step 1 walks every survivor without a
// Mutation card through the public contamination scan (an infected card grants a Mutation card
// instead of a Larva); step 2 then draws for everyone who holds a Mutation card by then.
// The ordinary two-card selection is secret even in a saved end-game prompt.
function carnomorphGrantMutation(state, p, after) {
    const offered = state.mutationDeck.splice(0, 2);
    if (!offered.length) { log(state, 'Финальная проверка: колода мутаций пуста.', 'minor'); next(state, after); return; }
    if (offered.length === 1) {
        p.mutationCard = offered[0]; p.mutationRedux = isReduxCarnomorphs(state);
        p.mutationRevealed = p.mutationRedux;   // Redux: «Reveal the chosen card immediately»
        next(state, after); return;
    }
    ask(state, { kind: 'choice', secret: true, player: p.id, title: 'Финальная проверка: выберите карту мутации', options: mutationOptions(offered, state) },
        { op: 'game.carnomorphPick', player: p.id, offered, then: after });
}
OPS['game.carnomorphFinal'] = (state, step) => {
    const phase = step.phase || 'scan';
    const p = state.players[step.index];
    if (!p) {
        if (phase === 'scan') { next(state, { op: 'game.carnomorphFinal', phase: 'draw', index: 0 }); return; }
        next(state, { op: 'game.end' }); return;
    }
    const after = { op: 'game.carnomorphFinal', phase, index: step.index + 1 };
    if (p.status === 'dead') { next(state, after); return; }
    if (phase === 'scan') {
        if (p.mutationCard) { next(state, after); return; }
        const cards = contamCardsOf(p);
        if (!cards.length) {
            log(state, pname(p) + ': карт заражения нет — карты мутации при сканировании не будет.', 'good');
            next(state, after); return;
        }
        if (state.ui && state.ui.finalDraw) { beginPublicScan(state, p, 'carnomorph', after, 'Проверка заражения · Карноморфы'); return; }
        const { found } = scanFindsInfected(state, p);
        if (!found) {
            log(state, pname(p) + ': проверка заражения мутации — заражённых карт нет (' + cards.length + '), карты мутации не будет.', 'good');
            next(state, after); return;
        }
        log(state, '☣ ' + pname(p) + ': проверка заражения мутации — заражённых карт ' + found + ' из ' + cards.length + '. Выдаётся карта мутации.', 'bad');
        carnomorphGrantMutation(state, p, after);
        return;
    }
    if (!p.mutationCard) { next(state, after); return; }
    if (state.ui && state.ui.finalDraw && !step.announced) {
        askFinalNotice(state, p, { op: 'game.carnomorphFinal', phase: 'draw', index: step.index, announced: true }, 'Финальная проверка · Карноморфы');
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
    next(state, step.then);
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
        beginPublicDraw(state, p, 4, step.then, 'Финальная проверка мутации', 'game.carnomorphDraw', { contaminationGiven: true, drawStaged: true }, 'markers');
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
        // ---- the printed 2018 Objectives (sheet Objective2) ------------------------------------
        case 'origKeepProperty': return arrived === 'earth' || onlySurvivor;
        case 'origAliensOnBoard': return signal && (nestDestroyed || state.shipDestroyed);
        case 'origSurviveWithOne': return alive(p) && othersAlive.length >= 1;
        case 'origBigHunt': return signal && (state.shipDestroyed || bossDead);
        case 'origPackrat': {
            // «Неактивированные Квестовые Предметы не учитываются»: an unopened Quest item lives in
            // `p.quests`, not in `p.items`, so the load-out alone is the count.
            const held = p.items.length + (p.armor ? 1 : 0);
            return escaped && held >= 7;
        }
        case 'origExplorer': return signal && Object.values(state.roomState).every(r => r.explored);
        // The BLUE crew Corpse token has no `who`; a Character Corpse always does.
        case 'origBurial': return signal && (escaped || hibernating) && p.heavy.some(h => h.type === 'charCorpse' && h.who == null);
        case 'origUsOrThem': return nestDestroyed
            && !state.players.some(o => (o.status === 'escaped' || o.status === 'hibernating') && (o.heavy || []).some(h => h.type === 'egg'));
        case 'origInsanity': return state.players.some(o => /разгерметизация/i.test(o.deathReason || ''));
        case 'origPreparation': {
            const cockpit = Object.keys(state.ship.rooms).find(r => state.ship.rooms[r].kind === 'cockpit');
            return state.secret.engines.every(e => e.working)
                && !(cockpit && state.roomState[cockpit].malfunction)
                && !state.secret.engines.some(e => e.malfunction);
        }
        case 'origReadyForWar': {
            const guns = [...p.items, ...(p.armor ? [p.armor] : [])].filter(i => ITEMS[i.item] && ITEMS[i.item].weapon && !ITEMS[i.item].weapon.noAmmo);
            return guns.length >= 2 && p.items.some(i => i.item === 'grenade');
        }
        case 'origMyPrecious': return signal && (escaped || hibernating) && hasHeavy('egg');
        case 'origRivalSpy': return nestDestroyed && (escaped || hibernating) && hasHeavy('egg');
        case 'origSpecimen': return hibernating && !!p.larva;
        case 'origContainment': return !state.players.some(o => o.status === 'escaped');
        case 'origSampling': return (escaped || hibernating) && hasHeavy('carcass') && !!p.slime;
        case 'origSixFires': return fires >= 6;
    }
    return false;
}
