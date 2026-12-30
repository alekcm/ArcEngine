import { burnChytrids, returnStinkhornToQueen, moveLargeChytrid } from './chytrids.mjs';
// intruders.mjs — Intruder Phase (burning, attacks), intruder movement rules, bag development.

import { OPS, next, log, player, pname, intrudersIn, playersInRoom, room, roomName, tileOf, removeIntruder, spawnIntruder,
    INTRUDER_RANK, intruderLabel, orderIndex, drawBagToken, hasAdapt, hasWeak, canDestroyDoor, recordTurretEntry, targetingHandCount } from './core.mjs';
import { distances, roomOfKind } from '../ship.mjs';
import { INTRUDER_NAMES } from '../data/cards.mjs';
import { countAvailable, fieldExpAsk } from './movement.mjs';
import { isOriginal, originalBagDevelopment, originalBagTokenMeaning, originalTimeStep } from './original.mjs';
import { intruderPlayerActive } from './intruder-player.mjs';
import { VOID_TYPES } from '../data/voidseeders.mjs';
import { addVoidToken } from './void-bag.mjs';
import { addCarnomorphToken, hasCarnomorphAdaptation } from './carnomorphs.mjs';
import { isReduxCarnomorphs } from '../dlc.mjs';

OPS['phase.intruder'] = (state) => {
    state.phase = 'intruder';
    log(state, '— Фаза чужих —', 'phase');
    if (state.enemySet === 'carnomorphs') { next(state, { op: 'carnomorph.phaseStart' }); return; }
    if (state.enemySet === 'voidseeders') { next(state, { op: 'void.phaseStart' }); return; }
    if (isOriginal(state) && (state.enemySet === 'redux' || state.enemySet === 'chytrids')) {
        // Original base-game rules, p. 10: 4. Time -> 5. Intruder Attacks -> 6. Fire Damage -> 7. Event Card -> 8. Hive Development.
        // Lockdown p. 6 keeps steps 4–7 and 10 unchanged, so Chytrids follow the same order (fire burns growths/spores at step 8).
        if (originalTimeStep(state)) return;
        if (intruderPlayerActive(state)) {
            // p. 27: with an Intruder player only Time and Fire Damage remain of the Event Phase.
            log(state, '👾 Игра за Чужого: атаки, карта события и развитие улья пропускаются.', 'info');
            next(state, { op: 'original.phaseFire' }, { op: 'phase.cleanup' });
            return;
        }
        const steps = [];
        const byPosition = (a, b) => (state.ship.rooms[a].y - state.ship.rooms[b].y) || (state.ship.rooms[a].x - state.ship.rooms[b].x) || a.localeCompare(b);
        for (const id of Object.keys(state.ship.rooms).sort(byPosition)) {
            if (!playersInRoom(state, id).length) continue;
            const list = intrudersIn(state, id).sort((a, b) => INTRUDER_RANK[a.type] - INTRUDER_RANK[b.type]);
            for (const it of list) steps.push({ op: 'attack', intruder: it.uid, context: 'phase' });
        }
        if (steps.length) log(state, 'Чужие атакуют персонажей в своих комнатах.', 'combat');
        next(state, ...steps, { op: 'original.phaseFire' }, { op: 'phase.event' });
        return;
    }
    // 1. Burning
    if (state.enemySet === 'chytrids') burnChytrids(state);
    for (const [id, rs] of Object.entries(state.roomState)) {
        if (!rs.fire) continue;
        for (const it of intrudersIn(state, id)) {
            if (state.enemySet === 'chytrids') continue; // already wounded by burnChytrids
            if (it.type === 'larva') { log(state, 'Личинка сгорает в ' + roomName(state, id) + '.', 'good'); removeIntruder(state, it.uid, false); continue; }
            const fireHits = hasWeak(state, 'fireVuln') ? 2 : 1;   // Vulnerability to Fire: +1 Injury from Fire
            if (it.type === 'queen') { state.queenHits += fireHits; log(state, 'Королева получает ранение от огня (' + state.queenHits + ')' + (fireHits > 1 ? ' — уязвимость к огню: 2 ранения.' : '.'), 'combat'); if (state.queenHits >= 6) next(state, { op: 'queen.card' }); continue; }
            it.hits += fireHits;
            log(state, INTRUDER_NAMES[it.type] + ' в ' + roomName(state, id) + ' получает ранение от огня (' + it.hits + ')' + (fireHits > 1 ? ' — уязвимость к огню: 2 ранения.' : '.'), 'combat');
        }
        if (tileOf(state, id) === 'nest' && state.nestEggs > 0) { state.nestEggs--; log(state, 'Огонь в Гнезде уничтожает яйцо (осталось ' + state.nestEggs + ').', 'event'); checkNest(state); }
    }
    // 2. Attacks: rooms top-to-bottom as printed on the board; bigger intruders first.
    const steps = [];
    const byPosition = (a, b) => (state.ship.rooms[a].y - state.ship.rooms[b].y) || (state.ship.rooms[a].x - state.ship.rooms[b].x) || a.localeCompare(b);
    for (const id of Object.keys(state.ship.rooms).sort(byPosition)) {
        if (!playersInRoom(state, id).length) continue;
        const list = intrudersIn(state, id).sort((a, b) => INTRUDER_RANK[a.type] - INTRUDER_RANK[b.type]);
        for (const it of list) steps.push({ op: 'attack', intruder: it.uid, context: 'phase' });
    }
    if (steps.length) log(state, 'Чужие атакуют персонажей в своих комнатах.', 'combat');
    next(state, ...steps, { op: 'phase.event' });
};

export function checkNest(state) {
    if (state.nestEggs <= 0 && !state.nestDestroyed) { state.nestDestroyed = true; log(state, '🥚 Гнездо уничтожено!', 'event'); }
}

/** A Nightmare ignores a closed door until Solid Bulkheads has been revealed. */
export function ignoresIntruderDoor(state, it) {
    return (state.enemySet === 'carnomorphs' && (hasCarnomorphAdaptation(state, 'substitution') ||
        (isReduxCarnomorphs(state) && hasCarnomorphAdaptation(state, 'changeling')))) ||
        (state.enemySet === 'voidseeders' && VOID_TYPES.includes(it.type) && !(state.voidWeaknesses || []).includes('solidBulkheads'));
}

// ---------------------------------------------------------------------------------------------
// Movement helpers
// ---------------------------------------------------------------------------------------------
/** Move every intruder not in combat through the corridor with the given number. */
export function moveIntrudersByCorridor(state, num, types = null) {
    const attacks = [];
    // Printed (p. 17): Intruders leaving one Room move simultaneously, so a closed Door stops the
    // whole group — it is destroyed (if any of them can) and every one of them stays in that Room.
    const groups = new Map();          // room id → { exit, list }
    for (const it of Object.values(state.intruders)) {
        if (state.enemySet === 'voidseeders' && it.type === 'lair') continue;
        if (types && !types.includes(it.type)) continue;
        if (playersInRoom(state, it.room).length) continue;
        const r = state.ship.rooms[it.room];
        const exit = r.exits.find(e => (e.nums || [e.num]).includes(num));
        if (!exit) {
            if (r.tech && (r.techNums || []).includes(num)) {   // route into technical corridors: leaves the board
                // Redux p. 5, «07 Technical Corridors»: Fleshbeasts and all Boss/Queen-type Intruders,
                // including the Butcher, cannot enter Technical Corridors — they stay where they are
                // and the blocked movement adds no token to the bag.
                if (state.enemySet === 'carnomorphs' && (it.type === 'butcher' ||
                    (isReduxCarnomorphs(state) && it.type === 'fleshbeast'))) continue;
                log(state, INTRUDER_NAMES[it.type] + ' уходит в тех. коридоры из ' + roomName(state, it.room) + '.', 'event');
                if (state.enemySet === 'chytrids' && it.type === 'stinkhorn') { returnStinkhornToQueen(state, it); continue; }
                if (state.enemySet === 'chytrids' && (it.type === 'deathcap' || it.type === 'chyQueen')) continue;
                removeIntruder(state, it.uid, false);
                if (state.enemySet === 'carnomorphs') addCarnomorphToken(state, it.type);
                else if (state.enemySet === 'voidseeders' && VOID_TYPES.includes(it.type)) addVoidToken(state);
                else state.bag.push(it.type);
            }
            continue;
        }
        const g = groups.get(it.room) || { exit, list: [] };
        g.list.push(it);
        groups.set(it.room, g);
    }
    for (const g of groups.values()) {
        const c = state.ship.corridors[g.exit.corridor];
        const walking = c.door === 'closed' ? g.list.filter(it => ignoresIntruderDoor(state, it)) : g.list;
        const stopped = g.list.filter(it => !walking.includes(it));
        if (c.door === 'closed' && stopped.length) {
            const breaker = stopped.find(it => canDestroyDoor(state, it));
            if (breaker) { c.door = 'destroyed'; log(state, INTRUDER_NAMES[breaker.type] + ' ломает дверь ' + c.id + '.' + (stopped.length > 1 ? ' Вся группа остаётся в ' + roomName(state, breaker.room) + '.' : ''), 'event'); }
            else log(state, INTRUDER_NAMES[stopped[0].type] + ' упирается в закрытую дверь ' + c.id + ' и не может её разрушить (повадки движения).', 'event');
        }
        for (const it of walking) {
            it.room = g.exit.to;
            recordTurretEntry(state, 'intruder', it.uid, g.exit.to);
            log(state, INTRUDER_NAMES[it.type] + ' переходит по коридору ' + num + ' в ' + roomName(state, g.exit.to) + '.', 'event');
            const h = hyperAttackStep(state, it); if (h) attacks.push(h);
        }
    }
    return attacks;
}

/** Move every intruder not in combat one room toward the closest character. */
export function moveIntrudersToClosest(state) {
    const targets = state.players.filter(p => p.status === 'active' && !p.pod);
    const attacks = [];
    if (!targets.length) return attacks;
    for (const it of Object.values(state.intruders)) {
        if (playersInRoom(state, it.room).length) continue;
        if (moveOneToward(state, it, targets)) { const h = hyperAttackStep(state, it); if (h) attacks.push(h); }
    }
    return attacks;
}
export function moveOneToward(state, it, targets) {
    if (state.enemySet === 'voidseeders' && it.type === 'lair') return;
    const dist = distances(state.ship, it.room);
    let best = null;
    for (const p of targets) {
        const d = dist[p.room];
        if (d === undefined) continue;
        // Equally close Characters: Redux §8.5 picks «the one with the fewest cards in hand»
        // (Contamination included), original p. 20 counts only Action cards. `targetingHandCount`
        // reads the rule the table plays with; ties go to the earlier Character in turn order.
        const n = targetingHandCount(state, p);
        if (!best || d < best.d || (d === best.d && (n < best.n
            || (n === best.n && orderIndex(state, p) < orderIndex(state, best.p))))) best = { p, d, n };
    }
    if (!best || best.d === 0) return;
    const fromTarget = distances(state.ship, best.p.room);
    const options = state.ship.rooms[it.room].exits.filter(e => fromTarget[e.to] === best.d - 1).sort((a, b) => a.to.localeCompare(b.to));
    if (!options.length) return;
    const e = options[0];
    if (state.enemySet === 'chytrids' && ['deathcap','chyQueen'].includes(it.type)) return moveLargeChytrid(state, it, e.to);
    const c = state.ship.corridors[e.corridor];
    if (c.door === 'closed' && !ignoresIntruderDoor(state, it)) {
        if (canDestroyDoor(state, it)) { c.door = 'destroyed'; log(state, INTRUDER_NAMES[it.type] + ' ломает дверь ' + c.id + '.', 'event'); }
        else log(state, INTRUDER_NAMES[it.type] + ' упирается в закрытую дверь ' + c.id + ' и не может её разрушить (повадки движения).', 'event');
        return;
    }
    it.room = e.to;
    recordTurretEntry(state, 'intruder', it.uid, e.to);
    log(state, INTRUDER_NAMES[it.type] + ' движется к ' + pname(best.p) + ': ' + roomName(state, e.to) + '.', 'event');
    return true;
}

/** Repel: move an intruder to a neighbouring room (chooser picks if several). */
export function repelIntruder(state, it, toRoom, force) {
    if (state.enemySet === 'voidseeders' && it.type === 'lair') return false;
    const fearless = hasAdapt(state, 'fearless') ||
        (isReduxCarnomorphs(state) && hasCarnomorphAdaptation(state, 'fearless'));
    if (fearless && !force) { log(state, '🧬 Бесстрашие: ' + INTRUDER_NAMES[it.type] + ' нельзя отогнать.', 'bad'); return false; }
    const exits = state.ship.rooms[it.room].exits;
    const e = toRoom ? exits.find(x => x.to === toRoom) : exits[0];
    if (!e) return false;
    if (state.enemySet === 'chytrids' && ['deathcap', 'chyQueen'].includes(it.type)) return moveLargeChytrid(state, it, e.to);
    const c = state.ship.corridors[e.corridor];
    if (c.door === 'closed' && !ignoresIntruderDoor(state, it)) {
        if (canDestroyDoor(state, it)) { c.door = 'destroyed'; log(state, 'Дверь ' + c.id + ' уничтожена при отступлении чужого.', 'event'); }
        else log(state, 'Закрытая дверь ' + c.id + ' останавливает отступление: разрушить её чужой не может (повадки движения).', 'event');
        return false;
    }
    it.room = e.to;
    recordTurretEntry(state, 'intruder', it.uid, e.to);
    log(state, INTRUDER_NAMES[it.type] + ' отогнан в ' + roomName(state, e.to) + '.', 'good');
    const h = hyperAttackStep(state, it); if (h) next(state, h);
    return true;
}
/** Hyper Aggression adaptation: an intruder entering a room with characters attacks at once. Returns the attack step or null. */
export function hyperAttackStep(state, it) {
    const aggressive = hasAdapt(state, 'hyperAggression') ||
        (isReduxCarnomorphs(state) && hasCarnomorphAdaptation(state, 'hyperAggression'));
    if (!aggressive || !state.intruders[it.uid] || it.type === 'larva') return null;
    const targets = playersInRoom(state, it.room);
    if (!targets.length) return null;
    targets.sort((a, b) => targetingHandCount(state, a) - targetingHandCount(state, b) || orderIndex(state, a) - orderIndex(state, b));
    log(state, '🧬 Гиперагрессия: ' + INTRUDER_NAMES[it.type] + ' немедленно атакует в ' + roomName(state, it.room) + '!', 'combat');
    return { op: 'attack', intruder: it.uid, player: targets[0].id, context: 'hyper' };
}

// ---------------------------------------------------------------------------------------------
// Bag development
// ---------------------------------------------------------------------------------------------
OPS['bag.develop'] = (state, step) => {
    // The first player pulls the token out of the bag themselves (table flow, state.ui.bagClick).
    if (step.token === undefined) {
        const reason = step.reason || 'Развитие мешка — конец фазы событий';
        next(state, { op: 'bag.ask', player: state.firstPlayer, reason, then: { op: 'bag.develop', reason } });
        return;
    }
    const token = step.token;
    if (state.enemySet === 'carnomorphs') {
        if (token && !step.noFE && fieldExpAsk(state, token, { op: 'bag.develop' })) return;
        next(state, { op: 'carnomorph.bagDevelop', token }); return;
    }
    if (state.enemySet === 'voidseeders') {
        if (token && !step.noFE && fieldExpAsk(state, token, { op: 'bag.develop' })) return;
        next(state, { op: 'void.bagDevelop', token }); return;
    }
    if (state.enemySet === 'chytrids') {
        if (token && !step.noFE && fieldExpAsk(state, token, { op: 'bag.develop' })) return;
        next(state, { op: 'chy.bagDevelop', token }); return;
    }
    if (!token) { log(state, 'Развитие мешка: мешок пуст.', 'minor'); return; }
    log(state, '🎒 Развитие мешка: ' + INTRUDER_NAMES[token] + '.', 'event');
    if (isOriginal(state)) { originalDevelop(state, token); return; }
    if (!step.noFE && fieldExpAsk(state, token, { op: 'bag.develop' })) return;
    bagDevelopment(state, token);
};
/** Hive Development under the original rules (p. 11). Tokens leave the bag and only Adults go in. */
function originalDevelop(state, token) {
    const add = (type, n = 1) => {
        let k = 0;
        for (let i = 0; i < n; i++) if (countAvailable(state, type) > 0) { state.bag.push(type); k++; }
        if (k) log(state, 'В мешок добавлено: ' + INTRUDER_NAMES[type] + ' ×' + k + '.', 'event');
    };
    const res = originalBagDevelopment(state, token, add);
    for (const line of res.notes) log(state, line, 'event');
    if (state.bagLast) state.bagLast.effect = res.notes.join(' ');
    next(state, ...res.steps);
}

export function bagDevelopment(state, token) {
    const added = [], notes = [];
    const add = (type, n = 1) => { let k = 0; for (let i = 0; i < n; i++) if (countAvailable(state, type) > 0) { state.bag.push(type); k++; } if (k) { added.push(INTRUDER_NAMES[type] + ' ×' + k); log(state, 'В мешок добавлено: ' + INTRUDER_NAMES[type] + ' ×' + k + '.', 'event'); } };
    if (!state.queenDead) {
        switch (token) {
            case 'queen': {
                const q = Object.values(state.intruders).find(i => i.type === 'queen');
                if (q) {
                    const ps = playersInRoom(state, q.room);
                    if (ps.length) { next(state, { op: 'attack', intruder: q.uid, context: 'queen' }); notes.push('Королева атакует в ' + roomName(state, q.room) + '.'); }
                    else if (moveOneToward(state, q, state.players.filter(p => p.status === 'active' && !p.pod))) { notes.push('Королева идёт к ближайшему персонажу.'); const h = hyperAttackStep(state, q); if (h) next(state, h); }
                } else {
                    add('larva');
                    const hiber = roomOfKind(state.ship, 'hibernatorium').id;
                    spawnIntruder(state, 'queen', hiber);
                    notes.push('Королева выставлена в Гибернатории.');
                }
                break;
            }
            case 'adult': case 'drone': add('queen'); break;
            case 'larva': add('drone'); break;
            case 'blank': add('adult', 2); state.bag.push('blank'); break;
        }
    } else {
        switch (token) {
            case 'queen': add('drone'); notes.push('Королева мертва — жетон уходит из игры.'); break;
            case 'adult': case 'drone': add('larva'); break;
            case 'larva': add('drone'); break;
            case 'blank': add('adult', 2); state.bag.push('blank'); break;
        }
        if (token === 'queen') { /* nothing else */ }
    }
    // Drawn tokens (other than the Blank) go back to their pools, not into the bag.
    if (state.bagLast) {
        const parts = [];
        if (added.length) parts.push('в мешок: ' + added.join(', '));
        if (notes.length) parts.push(notes.join(' '));
        state.bagLast.effect = parts.length ? parts.join('; ') + '.' : 'Эффекта нет.';
    }
}
