import { removeChySpore, revealChyWeakness, killChytrid, spawnChytrid } from './chytrids.mjs';
import { analyzeCarnomorphAdaptation, removeCarnomorphMutation, spawnCarnomorph } from './carnomorphs.mjs';
import { revealVoidWeakness, alterMadness, spawnVoid, killVoid, addVoidToken } from './voidseeders.mjs';
// rooms.mjs — Room Actions (Redux room sheet) and Computer Actions.

import { OPS, ask, next, log, player, pname, intrudersIn, playersInRoom, room, roomName, tileOf, secretTile, inCombat,
    gainKnowledge, restoreHealth, removeWound, removeFire, removeMalfunction, placeMalfunction, loseHealth, discardCard,
    removeCardFromGame, isContam, drawCards, spawnIntruder, HIBERNATION_TIME, handLimit, heavyCount, findRoomsByTile,
    clearNoiseAround, removeIntruder, corridorsOf, gainContamination, fx, intruderLabel, healthState, payableCards,
    askEngineKnown, askEngineReading, removeSlime, combatDieFor, roll, needDice, fmtRoll, isOriginal, isInfected, infectLarva, origWounds, woundChoiceOptions, applyWoundChoice, dressWound, cureDressed, maxAllowedHealth } from './core.mjs';
import { dealHits, phosphateWound } from './combat.mjs';
import { ROOM_TILES, ORIGINAL_ROOM_INFO, engineRooms, tileName } from '../ship.mjs';
import { ITEMS, WOUNDS, COMPUTER_CARDS, COORDINATE_CARDS, DESTINATION_NAMES, INTRUDER_NAMES, ADAPTATIONS, WEAKNESSES, canLoadWith } from '../data/cards.mjs';
import { EVENT_CARD_BY_ID } from '../data/deck-cards.mjs';
import { eventTextFor } from '../data/event-text.mjs';
import { shuffle } from '../rng.mjs';
import { startSelfDestruct, stopSelfDestruct } from './events.mjs';
import { repelIntruder, checkNest } from './intruders.mjs';
import { originalRetreatIntruder } from './original.mjs';
import { revealComputerCard } from './setup.mjs';
import { drawSupport, keepOneOf } from './items.mjs';
import { DECK_NAMES } from '../data/cards.mjs';

/** Aftermath p. 5 «Отсек оповещения»: every OTHER Room that holds no Character is a legal target for
 *  the Noise roll. Unexplored Rooms are skipped — there is nothing there yet to make noise in. */
function alarmRooms(state, roomId) {
    return Object.keys(state.ship.rooms).filter(r => r !== roomId && room(state, r).explored && !playersInRoom(state, r).length);
}

// Dashboard: a normal Room Action costs two cards. The Aftermath rooms print their own price in the
// corner instead — the Alarm System and the Workshop cost one card each.
export function roomActionCost(state, p) {
    const tile = state && p ? tileOf(state, p.room) : null;
    if (tile && isOriginal(state)) {
        const printed = (ORIGINAL_ROOM_INFO[tile] && ORIGINAL_ROOM_INFO[tile].cost) || (ROOM_TILES[tile] && ROOM_TILES[tile].roomCost);
        if (printed) return printed;
    }
    return 2;
}

export function roomActionAvailable(state, p, opts = {}) {
    const roomId = opts.room || p.room;
    const tile = tileOf(state, roomId), rs = room(state, roomId);
    if (!tile) return { ok: false, reason: 'Комната не разведана' };
    if (inCombat(state, p)) return { ok: false, reason: 'Нельзя в бою' };
    const origBase = isOriginal(state);
    // Original p. 25: the Engine Room may be read even with a Malfunction marker in it.
    if (rs.malfunction && tile !== 'engine' && !opts.allowMalfunction && !(origBase && tile === 'engineRoom')) return { ok: false, reason: 'Поломка в комнате' };
    switch (tile) {
        case 'cabins': return { ok: false, reason: 'У комнаты нет действия (свойство срабатывает при доборе карт)' };
        case 'observation': return Object.keys(state.ship.rooms).some(r => !room(state, r).explored) ? { ok: true } : { ok: false, reason: 'Все комнаты разведаны' };
        case 'shower': return { ok: true };
        case 'archives': return p.knowledgeActive ? { ok: false, reason: 'Жетон знаний уже активирован' } : { ok: true };
        case 'comms': return p.signal ? { ok: false, reason: 'Сигнал уже отправлен' } : { ok: true };
        case 'emergency': {
            // «Лечить нечего» used to eat a whole action: the Medbay is only offered when there
            // is something to treat on the character who would use it.
            if (origWounds(state)) return (p.wounds || []).length || (p.dressed || []).length || p.light ? { ok: true } : { ok: false, reason: 'Лечить нечего' };
            return p.health < maxAllowedHealth(p) || (p.wounds || []).length ? { ok: true } : { ok: false, reason: 'Лечить нечего' };
        }
        case 'evacA': case 'evacB': {
            const sec = tile === 'evacA' ? 'A' : 'B';
            const pods = state.pods.filter(x => x.section === sec && !x.locked && !x.launched && !x.removed && x.occupants.length < 2);
            return pods.length ? { ok: true } : { ok: false, reason: 'Нет разблокированной капсулы со свободным местом' };
        }
        case 'fireControl': return { ok: true };
        case 'generator': {
            if (state.selfDestruct > 0) return state.selfDestruct >= 4 ? { ok: false, reason: 'Отсчёт уже не остановить' } : { ok: true };
            return state.players.some(x => x.status === 'hibernating') ? { ok: false, reason: 'Кто-то уже в гибернации' } : { ok: true };
        }
        case 'laboratory': {
            // 18.3: any Heavy Object may be analyzed — including a character's corpse.
            const objs = [...p.heavy, ...rs.objects].filter(h => state.enemySet !== 'voidseeders' || h.type !== 'charCorpse');
            const canAnalyzeMind = state.enemySet === 'voidseeders' && playersInRoom(state, roomId).some(o => o.madness >= 3);
            return objs.length || canAnalyzeMind ? { ok: true } : { ok: false, reason: 'Нет объекта для анализа' };
        }
        case 'nest': return state.nestEggs > 0 ? { ok: true } : { ok: false, reason: 'Яиц не осталось' };
        case 'surgery': return { ok: true };
        case 'repository': return p.supportUsed ? { ok: false, reason: 'Уже использовано' } : { ok: true };
        case 'airlock': {
            // Original p. 25: any OTHER room whose corridors have no destroyed Door (no Intruder needed).
            const ok = origBase
                ? Object.keys(state.ship.rooms).some(r => r !== roomId && state.ship.rooms[r].exits.every(e => state.ship.corridors[e.corridor].door !== 'destroyed'))
                : Object.keys(state.ship.rooms).some(r => state.ship.rooms[r].tech && intrudersIn(state, r).length
                    && state.ship.rooms[r].exits.every(e => state.ship.corridors[e.corridor].door !== 'destroyed'));
            return ok ? { ok: true } : { ok: false, reason: origBase ? 'Нет комнаты с целыми дверями' : 'Нет комнаты с тех. входом, чужим и целыми дверями' };
        }
        case 'armory': {
            // Original p. 24: the Armory reloads an ENERGY Weapon only («Этим действием нельзя
            // перезарядить Классическое Оружие»). Redux lets it reload any weapon.
            const gun = i => ITEMS[i.item].weapon && (!isOriginal(state) || ITEMS[i.item].weapon.energy)
                && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'armory');
            return p.items.some(gun) ? { ok: true } : { ok: false, reason: 'Нечего заряжать' };
        }
        case 'cafeteria': return { ok: true };
        case 'commandCenter': return { ok: true };
        case 'containment': return Object.keys(state.ship.rooms).some(r => state.ship.rooms[r].tech && !intrudersIn(state, r).length) ? { ok: true } : { ok: false, reason: 'Нет подходящей комнаты' };
        case 'contaminated': return { ok: false, reason: 'У комнаты нет действия' };
        case 'decon': return { ok: true };
        case 'engineRoom': return { ok: true };
        case 'hatchControl': return { ok: true };
        case 'server': return { ok: true };
        case 'storage': return { ok: true };
        case 'alarmControl': {
            // Aftermath p. 5: the Noise roll must be made in ANOTHER Room that holds no Character.
            const rooms = alarmRooms(state, roomId);
            return rooms.length ? { ok: true } : { ok: false, reason: 'Нет другого отсека без персонажей' };
        }
        case 'defense': return state.rules === 'original' && (state.turrets || []).some(t => !t.destroyed)
            ? { ok: true } : { ok: false, reason: 'На поле нет турелей' };
        case 'cockpit': return { ok: true };
        case 'hibernatorium': return state.time <= HIBERNATION_TIME ? { ok: true } : { ok: false, reason: 'Гибернация недоступна (время > ' + HIBERNATION_TIME + ')' };
        case 'engine': return { ok: true };
    }
    return { ok: false, reason: '' };
}

OPS['room.alarm'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const roomId = step.answer;
    if (!alarmRooms(state, p.room).includes(roomId)) {
        log(state, 'В этом отсеке нельзя создать шум.', 'minor');
        next(state, back);
        return;
    }
    log(state, '📢 ' + pname(p) + ' включает аварийное оповещение: шум в отсеке ' + roomName(state, roomId) + '.', 'action');
    // A Noise roll in a Room where nobody stands: the intruder that walks in finds no Character, so
    // the printed rule's «внезапной атаки не будет» is carried by `noSurprise`, not by that alone.
    next(state, { op: 'noise.roll', player: p.id, room: roomId, source: 'alarm', remote: true, noSurprise: true }, back);
};
OPS['room.action'] = (state, step) => {
    const p = player(state, step.player);
    const tile = step.tile || tileOf(state, p.room);
    const roomId = step.room || p.room;
    const back = step.then || { op: 'turn.choose' };
    const rs = room(state, roomId);
    log(state, pname(p) + ' использует комнату «' + tileName(tile, state.rules) + '».', 'action');
    switch (tile) {
        case 'archives':
            p.knowledgeActive = true; gainKnowledge(state, p, 2); log(state, 'Жетон знаний активирован.', 'good'); next(state, back); return;
        case 'comms':
            p.signal = true; log(state, '📡 ' + pname(p) + ' отправляет сигнал!', 'good'); next(state, back); return;
        case 'emergency':
            if (origWounds(state)) {
                // Original «Лазарет»: dress ALL your Serious Wounds OR heal 1 dressed one OR heal all Light Wounds.
                const opts = [];
                if (p.wounds.length) opts.push({ id: 'dressAll', label: 'Обработать все тяжёлые травмы (' + p.wounds.length + ')' });
                for (const w of new Set(p.dressed || [])) opts.push({ id: 'cure:' + w, label: 'Вылечить обработанную: ' + WOUNDS[w].name });
                if (p.light) opts.push({ id: 'light', label: 'Вылечить все лёгкие травмы' });
                if (!opts.length) { log(state, 'Лечить нечего.', 'minor'); next(state, back); return; }
                ask(state, { kind: 'choice', player: p.id, title: 'Лазарет: первая помощь', options: opts }, { op: 'room.origEmergency', player: p.id, then: back });
                return;
            }
            healChoice(state, p, 3, back); return;
        case 'evacA': case 'evacB': {
            next(state, { op: 'noise.roll', player: p.id, room: p.room }, { op: 'pod.enter', player: p.id, section: tile === 'evacA' ? 'A' : 'B', then: back });
            return;
        }
        case 'fireControl': {
            const rooms = Object.keys(state.ship.rooms).filter(r => room(state, r).fire || intrudersIn(state, r).length);
            if (!rooms.length) { log(state, 'Нет комнат с огнём или чужими.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'room', player: p.id, title: 'Пожарный пост: какую комнату обработать?', rooms }, { op: 'room.fireControl', player: p.id, then: back });
            return;
        }
        case 'generator':
            if (state.selfDestruct > 0) { stopSelfDestruct(state); next(state, back); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Генератор', options: [{ id: 'start', label: 'Запустить самоуничтожение' }, { id: 'no', label: 'Ничего не делать' }] },
                { op: 'room.generator', player: p.id, then: back });
            return;
        case 'laboratory': {
            const opts = [];
            p.heavy.forEach((h, i) => { if (state.enemySet !== 'voidseeders' || h.type !== 'charCorpse') opts.push({ id: 'mine:' + i, label: 'В руках: ' + objName(h) }); });
            rs.objects.forEach((h, i) => { if (state.enemySet !== 'voidseeders' || h.type !== 'charCorpse') opts.push({ id: 'room:' + i, label: 'В комнате: ' + objName(h) }); });
            if (state.enemySet === 'voidseeders') for (const o of playersInRoom(state, roomId)) if (o.madness >= 3) opts.push({ id: 'mind:' + o.id, label: 'Безумие: ' + pname(o) + ' (' + o.madness + ')' });
            if (!opts.length) { log(state, 'Нечего анализировать.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Лаборатория: что анализировать?', options: opts }, { op: 'room.lab', player: p.id, room: roomId, then: back });
            return;
        }
        case 'nest':
            ask(state, { kind: 'choice', player: p.id, title: 'Гнездо (яиц: ' + state.nestEggs + ')', options: [
                { id: 'take', label: 'Взять яйцо', disabled: heavyCount(p) >= handLimit(p) }, { id: 'destroy', label: 'Уничтожить яйцо' }] },
                { op: 'room.nest', player: p.id, then: back, noNoise: step.noNoise });
            return;
        case 'surgery':
            if (isOriginal(state)) {
                // Original p. 25: scan ALL Contamination cards (deck, hand, discard) and remove only the
                // INFECTED ones; remove the Larva; 1 Light Wound; Pass; shuffle every Action card
                // (hand included) back into the deck.
                const all = [...p.hand, ...p.deck, ...p.discard].filter(isContam);
                const bad = all.filter(c => isInfected(state, c));
                for (const c of bad) removeCardFromGame(state, p, c);
                log(state, pname(p) + ': операция — просканировано заражений ' + all.length + ', удалено с ИНФЕКЦИЕЙ — ' + bad.length + '.', bad.length ? 'bad' : 'good');
                if (p.larva) { p.larva = false; log(state, 'Личинка удалена.', 'good'); }
                removeSlime(state, p);
                if (state.enemySet === 'chytrids' && removeChySpore(state, p)) log(state, 'Спора удалена.', 'good');
                removeCarnomorphMutation(state, p);
                if (state.enemySet === 'voidseeders' && p.madness > 3) alterMadness(state, p, 3 - p.madness);
                p.deck = shuffle(state, [...p.deck, ...p.hand.splice(0), ...p.discard.splice(0)]);
                log(state, pname(p) + ': все карты (включая руку) замешаны в колоду.', 'minor');
                loseHealth(state, p, 1, 'операция');
                if (p.status === 'active') { p.passed = true; log(state, pname(p) + ' пасует после операции.', 'action'); next(state, { op: 'turn.end' }); }
                return;
            }
            // Printed: discard ALL Action cards from your deck and hand, THEN remove every
            // Contamination card from your discard (without scanning), remove a Larva, lose 1 HP, Pass.
            for (const c of [...p.hand]) discardCard(state, p, c);
            for (const c of [...p.deck]) { p.deck.splice(p.deck.indexOf(c), 1); p.discard.push(c); }
            p.discard = p.discard.filter(c => !isContam(c));
            if (p.larva) { p.larva = false; log(state, 'Личинка удалена.', 'good'); }
            removeSlime(state, p);
            if (state.enemySet === 'chytrids' && removeChySpore(state, p)) log(state, 'Спора удалена.', 'good');
            removeCarnomorphMutation(state, p);
            if (state.enemySet === 'voidseeders' && p.madness > 3) alterMadness(state, p, 3 - p.madness);
            log(state, pname(p) + ': все заражения удалены из колоды.', 'good');
            loseHealth(state, p, 1, 'операция');
            if (p.status === 'active') { p.passed = true; log(state, pname(p) + ' пасует после операции.', 'action'); next(state, { op: 'turn.end' }); }
            return;
        case 'repository':
            p.supportUsed = true;
            keepOneOf(state, p, drawSupport(state, 3), 'support', back, 1, true);
            return;
        case 'observation': {
            const rooms = Object.keys(state.ship.rooms).filter(r => !room(state, r).explored);
            ask(state, { kind: 'room', player: p.id, title: 'Комната наблюдения: какую неисследованную комнату посмотреть?', rooms }, { op: 'room.observation', player: p.id, then: back });
            return;
        }
        case 'shower':
            // Original p. 25 «Душевая»: discard your Slime marker; you MAY scan the Contamination cards in hand.
            removeSlime(state, p);
            ask(state, { kind: 'choice', player: p.id, title: 'Душевая: просканировать карты заражения в руке?',
                options: [{ id: 'yes', label: 'Сканировать (чистые удаляются, инфекция — личинка)' }, { id: 'no', label: 'Не сканировать' }] },
                { op: 'room.origScanHand', player: p.id, then: back });
            return;
        case 'airlock': {
            const origBase = isOriginal(state);
            const rooms = Object.keys(state.ship.rooms).filter(r => origBase
                ? r !== roomId && state.ship.rooms[r].exits.every(e => state.ship.corridors[e.corridor].door !== 'destroyed')
                : state.ship.rooms[r].tech && intrudersIn(state, r).length && state.ship.rooms[r].exits.every(e => state.ship.corridors[e.corridor].door !== 'destroyed'));
            ask(state, { kind: 'room', player: p.id, title: 'Шлюзование: какую комнату продуть? (всё в ней погибнет)', rooms }, { op: 'room.airlock', player: p.id, then: back });
            return;
        }
        case 'armory': {
            const w = p.items.filter(i => ITEMS[i.item].weapon && (!isOriginal(state) || ITEMS[i.item].weapon.energy)
                && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'armory'));
            ask(state, { kind: 'choice', player: p.id, title: 'Оружейная: что зарядить (+2)?', options: w.map(i => ({ id: i.uid, item: i.item, label: ITEMS[i.item].name + ' (' + i.ammo + '/' + ITEMS[i.item].weapon.max + ')' })) },
                { op: 'room.reload', player: p.id, n: 2, then: back });
            return;
        }
        case 'cafeteria':
            if (state.enemySet === 'voidseeders') { restoreHealth(state, p, 1); next(state, { op: 'void.rest', player: p.id }, back); return; }
            if (isOriginal(state)) {
                // Original p. 25 «Столовая»: heal 1 Light Wound; you MAY scan the Contamination cards
                // in hand — clean ones are removed, any INFECTED one gives a Larva (second Larva kills).
                restoreHealth(state, p, 1);
                ask(state, { kind: 'choice', player: p.id, title: 'Столовая: просканировать карты заражения в руке?',
                    options: [{ id: 'yes', label: 'Сканировать (чистые удаляются, инфекция — личинка)' }, { id: 'no', label: 'Не сканировать' }] },
                    { op: 'room.origScanHand', player: p.id, then: back });
                return;
            }
            restoreHealth(state, p, 2);
            removeOneContam(state, p);
            next(state, back); return;
        case 'commandCenter': {
            ask(state, { kind: 'room', player: p.id, title: 'Командный центр: двери какой комнаты переключить?', rooms: Object.keys(state.ship.rooms) }, { op: 'room.doors', player: p.id, then: back });
            return;
        }
        case 'containment': {
            const rooms = Object.keys(state.ship.rooms).filter(r => state.ship.rooms[r].tech && !intrudersIn(state, r).length);
            ask(state, { kind: 'room', player: p.id, title: state.enemySet === 'carnomorphs' ? 'Изолятор: куда выпустить падальщика?' : state.enemySet === 'voidseeders' ? 'Изолятор: куда выпустить шепчущего?' : state.enemySet === 'chytrids' ? 'Изолятор: куда выпустить отросток?' : 'Изолятор: куда выпустить взрослого чужого?', rooms }, { op: 'room.containment', player: p.id, then: back });
            return;
        }
        case 'decon': {
            if (state.enemySet === 'voidseeders') { next(state, { op: 'void.rest', player: p.id }, back); return; }
            const n = p.hand.filter(isContam).length;
            p.hand = p.hand.filter(c => !isContam(c));
            if (p.larva) { p.larva = false; log(state, 'Личинка удалена.', 'good'); }
            removeSlime(state, p);
            if (state.enemySet === 'chytrids' && removeChySpore(state, p)) log(state, 'Спора удалена.', 'good');
            log(state, pname(p) + ': удалено заражений из руки — ' + n + '.', 'good');
            next(state, back); return;
        }
        case 'engineRoom': {
            // Reading all four engines is the same reveal as one engine at a time, so each one gets the
            // same optional "tell the table what you say" question (a lie is allowed).
            askEngineReading(state, p, state.secret.engines.map(e => ({ no: e.no, working: e.working })), back);
            return;
        }
        case 'hatchControl': {
            const pods = state.pods.filter(x => !x.launched && !x.removed);
            ask(state, { kind: 'choice', player: p.id, title: 'Контроль шлюзов: какую капсулу переключить?', options: pods.map(x => ({ id: String(x.num), label: 'Капсула №' + x.num + ' (' + x.section + ') — ' + (x.locked ? 'заблокирована' : 'открыта') })) },
                { op: 'room.hatch', player: p.id, then: back });
            return;
        }
        case 'server': {
            const rooms = Object.keys(state.ship.rooms).filter(r => r !== roomId && room(state, r).explored && tileOf(state, r) && ROOM_TILES[tileOf(state, r)].computer && tileOf(state, r) !== 'server');
            if (!rooms.length) { log(state, 'Нет других разведанных комнат с компьютером.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'room', player: p.id, title: 'Серверная: действие какой комнаты использовать?', rooms }, { op: 'room.server', player: p.id, then: back });
            return;
        }
        case 'storage': {
            if (isOriginal(state)) {
                // Original p. 25 «Склад»: choose ONE Item deck, draw 2, keep 1, the other goes to the
                // bottom. No Noise roll (that is the Redux tile).
                ask(state, { kind: 'choice', player: p.id, title: 'Склад: из какой колоды предметов искать?',
                    options: ['red', 'yellow', 'green'].map(d => ({ id: d, label: DECK_NAMES[d] || d })) },
                    { op: 'room.origStorage', player: p.id, then: back });
                return;
            }
            const drawn = [];
            for (const d of ['green', 'red', 'yellow']) { const c = drawItem(state, d); if (c) drawn.push(c); }
            keepOneOf(state, p, drawn, 'items', { op: 'noise.roll', player: p.id, room: p.room, thenAfter: back });
            return;
        }
        case 'alarmControl':
            ask(state, { kind: 'room', player: p.id, title: 'Управление системой оповещения: в каком отсеке создать шум?', rooms: alarmRooms(state, roomId) },
                { op: 'room.alarm', player: p.id, then: back });
            return;
        case 'defense': {
            const turrets = (state.turrets || []).filter(t => !t.destroyed);
            if (!turrets.length) { log(state, 'На поле нет турелей.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Отсек обороны: какую турель переключить?',
                options: turrets.map(t => ({ id: String(t.id), label: 'Турель в ' + roomName(state, t.room) + ' (' + ({ inactive: 'неактивна', all: 'цель: все', intruders: 'цель: пришельцы' }[t.status] || 'статус скрыт') + ')' })) },
                { op: 'room.defense', player: p.id, then: back });
            return;
        }
        case 'cockpit': {
            const options = [
                { id: 'check', label: 'Проверить координаты (тайно)' },
                { id: 'dest', label: 'Изменить пункт назначения (сейчас: ' + state.destination + ')', disabled: state.players.some(x => x.status === 'hibernating') }];
            // Pilot «Авторизация» (printed): the Bridge action may also open or close one door.
            const doors = Object.values(state.ship.corridors).filter(c => c.id !== 'tech' && c.door !== 'destroyed');
            if (p.charId === 'pilot' && doors.length) options.push({ id: 'door', label: 'Авторизация: открыть/закрыть 1 дверь' });
            ask(state, { kind: 'choice', player: p.id, title: 'Рубка', options }, { op: 'room.cockpit', player: p.id, then: back });
            return;
        }
        case 'hibernatorium':
            next(state, { op: 'noise.roll', player: p.id, room: p.room }, { op: 'room.hibernate', player: p.id, then: back });
            return;
        case 'engine': {
            const no = state.ship.rooms[roomId].engineNo;
            const e = state.secret.engines.find(x => x.no === no);
            askEngineKnown(state, p, e, back);
            return;
        }
    }
    next(state, back);
};
OPS['noop'] = (state, step) => { if (step.then) next(state, step.then); };

export function objName(h) { return ({ corpse: 'человеческий труп', charCorpse: 'труп персонажа', carcass: 'туша чужого', egg: 'яйцо' })[h.type] || 'объект'; }

/** Label of the «restore N Health» option: under the original model it heals Light Wounds. */
function healLabel(state, hp) {
    return origWounds(state) ? (hp >= 2 ? 'Вылечить все лёгкие травмы' : 'Вылечить 1 лёгкую травму') : 'Восстановить ' + hp + ' здоровья';
}
export function healChoice(state, p, hp, back, maxEffects = 1) {
    // 14.8: healing items may also target another consenting character in the room
    const targets = [p, ...playersInRoom(state, p.room).filter(o => o.id !== p.id && o.status === 'active')];
    const opts = [];
    for (const t of targets) {
        const who = t === p ? '' : ' — ' + pname(t);
        if (hp > 0) opts.push({ id: 'heal:' + t.id, label: healLabel(state, hp) + who });
        opts.push(...woundChoiceOptions(state, t, 'w:' + t.id + ':', who));
    }
    if (!opts.length) { log(state, 'Лечить нечего.', 'minor'); next(state, back); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Лечение', options: opts }, { op: 'heal.choice', player: p.id, hp, then: back, maxEffects });
}
OPS['heal.choice'] = (state, step) => {
    const p = player(state, step.player);
    const parts = step.answer.split(':');
    const t = player(state, parts[1]);
    if (t.id !== p.id && !step.consent) {
        ask(state, { kind: 'choice', player: t.id, title: pname(p) + ' хочет вылечить вас (' + (parts[0] === 'heal' ? healLabel(state, step.hp) : WOUNDS[parts.slice(2).join(':').replace(/^d:/, '')].name) + '). Согласны?',
            options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] }, { op: 'heal.consent', player: p.id, hp: step.hp, choice: step.answer, then: step.then });
        return;
    }
    const healed = parts[0] === 'heal', wounded = !healed;
    if (healed) restoreHealth(state, t, step.hp);
    else applyWoundChoice(state, t, parts.slice(2).join(':'));
    // "…and/or…" cards (Medkit) may apply a second, different effect in the same use.
    const used = step.used || {};
    used[healed ? 'heal' : 'wound'] = true;
    const left = (step.maxEffects || 1) - (used.heal ? 1 : 0) - (used.wound ? 1 : 0);
    if (left > 0 && !(used.heal && used.wound) && t.status === 'active') {
        const opts = [];
        if (!used.heal && step.hp > 0) opts.push({ id: 'heal:' + t.id, label: healLabel(state, step.hp) + (t === p ? '' : ' — ' + pname(t)) });
        if (!used.wound) opts.push(...woundChoiceOptions(state, t, 'w:' + t.id + ':'));
        if (opts.length) {
            ask(state, { kind: 'choice', player: p.id, title: 'Лечение: ещё один эффект?', options: [...opts, { id: 'stop', label: 'Достаточно' }], cancel: true },
                { op: 'heal.choice2', player: p.id, hp: step.hp, then: step.then, maxEffects: step.maxEffects, used, consent: true });
            return;
        }
    }
    next(state, step.then);
};
OPS['heal.choice2'] = (state, step) => {
    if (step.answer === 'stop' || step.answer === 'cancel') { next(state, step.then); return; }
    next(state, { op: 'heal.choice', player: step.player, hp: step.hp, answer: step.answer, consent: true, then: step.then, maxEffects: step.maxEffects, used: step.used });
};
OPS['heal.consent'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer !== 'yes') { log(state, 'Персонаж отказался от лечения — ' + pname(p) + ' лечит себя.', 'minor'); healChoiceSelf(state, p, step.hp, step.then); return; }
    next(state, { op: 'heal.choice', player: p.id, hp: step.hp, answer: step.choice, consent: true, then: step.then });
};
function healChoiceSelf(state, p, hp, back) {
    const opts = hp > 0 ? [{ id: 'heal:' + p.id, label: healLabel(state, hp) }] : [];
    opts.push(...woundChoiceOptions(state, p, 'w:' + p.id + ':'));
    if (!opts.length) { next(state, back); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Лечение', options: opts }, { op: 'heal.choice', player: p.id, hp, then: back });
}
export function removeOneContam(state, p) {
    const i = p.hand.findIndex(isContam);
    if (i >= 0) { p.hand.splice(i, 1); log(state, pname(p) + ': 1 заражение удалено из руки.', 'good'); return true; }
    return false;
}

OPS['room.fireControl'] = (state, step) => {
    const r = step.answer;
    removeFire(state, r);
    // Original p. 24: every Intruder here retreats «в случайном направлении, определяемом вытягиванием
    // 1 карты События на каждого Чужого» — one Event card per Intruder gives the corridor number.
    // Redux instead simply repels them to a neighbouring Room.
    for (const it of intrudersIn(state, r)) {
        if (isOriginal(state) && state.intruders[it.uid]) originalRetreatIntruder(state, it);
        else repelIntruder(state, it);
        phosphateWound(state, it);
    }
    next(state, step.then);
};
/** Original Cafeteria / Shower scan: clean Contamination cards in hand are removed from the game,
 *  an INFECTED one stays in hand and places a Larva (a second Larva kills, p. 20). */
OPS['room.origScanHand'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'yes' && p.status === 'active') {
        const cards = p.hand.filter(isContam);
        let bad = 0;
        for (const c of cards) { if (isInfected(state, c)) bad++; else removeCardFromGame(state, p, c); }
        log(state, pname(p) + ' сканирует заражения в руке: ' + cards.length + ' карт, с ИНФЕКЦИЕЙ — ' + bad + '; чистые удалены из игры.', bad ? 'bad' : 'good');
        if (bad) infectLarva(state, p);
    }
    next(state, step.then);
};
OPS['room.origStorage'] = (state, step) => {
    const p = player(state, step.player);
    const d = String(step.answer);
    const drawn = [];
    for (let i = 0; i < 2; i++) { const c = drawItem(state, d); if (c) drawn.push(c); }
    keepOneOf(state, p, drawn, 'items', step.then);
};
OPS['room.generator'] = (state, step) => { if (step.answer === 'start') startSelfDestruct(state); next(state, step.then); };
OPS['room.lab'] = (state, step) => {
    const p = player(state, step.player);
    const [where, idx] = step.answer.split(':');
    if (where === 'mind' && state.enemySet === 'voidseeders') {
        const target = state.players[Number(idx)];
        if (target && target.status === 'active' && !target.pod && target.room === (step.room || p.room) && target.madness >= 3) { gainKnowledge(state, p, 2); revealVoidWeakness(state, 'madness'); }
        next(state, step.then); return;
    }
    const list = where === 'mine' ? p.heavy : room(state, step.room || p.room).objects;
    // Original p. 24: «Объект не удаляется из игры после исследования» — only Redux consumes it.
    const origBase = isOriginal(state);
    const h = origBase ? list[Number(idx)] : list.splice(Number(idx), 1)[0];
    if (!h) { next(state, step.then); return; }
    if (!origBase) gainKnowledge(state, p, 2);
    if (h.type === 'egg') p.analyzedEgg = true;
    // The blue Crew Corpse token and the plain Human Corpse are the same object type for the
    // printed analysis objectives ("проанализируйте человеческий труп"); the red Character
    // Corpse (who != null) is a different token and does not satisfy them.
    const analyzedType = h.type === 'charCorpse' && h.who == null ? 'corpse' : h.type;
    p.analyzed = p.analyzed || {}; p.analyzed[analyzedType] = true;
    log(state, pname(p) + ' анализирует объект «' + objName(h) + '».', 'good');
    analyzeAdaptation(state, p, h.type, step.then);
};
/** Lab rule: the first analyzed object of each type removes one active intruder Adaptation. */
export function analyzeAdaptation(state, p, type, then) {
    if (state.enemySet === 'carnomorphs') { analyzeCarnomorphAdaptation(state, type); next(state, then); return; }
    if (state.enemySet === 'voidseeders') { revealVoidWeakness(state, type); next(state, then); return; }
    if (state.enemySet === 'chytrids') { revealChyWeakness(state, type); next(state, then); return; }
    if (type === 'charCorpse') type = 'corpse';   // a character's corpse is a Human Corpse (18.3: one object type)
    // Weakness variant: the same first analysis reveals the Weakness bound to this object type.
    if (state.weaknessMode) { revealWeakness(state, type, then); return; }
    if (state.analyzed[type] || !state.adaptations.length) { if (state.analyzed[type]) log(state, 'Объект этого типа уже использовался против адаптаций.', 'minor'); next(state, then); return; }
    state.analyzed[type] = true;
    ask(state, { kind: 'choice', player: p.id, title: 'Анализ «' + objName({ type }) + '»: какую адаптацию чужих удалить?',
        options: state.adaptations.map(k => ({ id: k, label: ADAPTATIONS[k].name, desc: ADAPTATIONS[k].text })) }, { op: 'adaptation.remove', player: p.id, then });
}
/** Weakness variant of the Lab rule: the first analyzed object of each type reveals its Weakness. */
function revealWeakness(state, type, then) {
    if (state.analyzed[type]) { log(state, 'Объект этого типа уже открывал слабость чужих.', 'minor'); next(state, then); return; }
    state.analyzed[type] = true;
    const k = state.secret.weaknesses && state.secret.weaknesses[type];
    if (!k || !WEAKNESSES[k]) { next(state, then); return; }
    state.weaknesses = state.weaknesses || [];
    state.weaknesses.push(k);
    log(state, '🔬 Открыта слабость чужих «' + WEAKNESSES[k].name + '»: ' + WEAKNESSES[k].text, 'good');
    next(state, then);
}
OPS['adaptation.remove'] = (state, step) => {
    const k = step.answer;
    state.adaptations = state.adaptations.filter(x => x !== k);
    state.adaptationsRemoved = (state.adaptationsRemoved || 0) + 1;
    log(state, '🧬 Адаптация чужих «' + ADAPTATIONS[k].name + '» удалена! Осталось: ' + (state.adaptations.length ? state.adaptations.map(x => ADAPTATIONS[x].name).join(', ') : 'нет') + '.', 'good');
    next(state, step.then);
};
OPS['room.nest'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'take') { state.nestEggs--; p.heavy.push({ type: 'egg' }); log(state, pname(p) + ' берёт яйцо из Гнезда (осталось ' + state.nestEggs + ').', 'action'); }
    else if (state.rules === 'original') {
        next(state, { op: 'room.nestMelee', player: p.id, then: step.then, noNoise: step.noNoise });
        return;
    } else { state.nestEggs--; log(state, pname(p) + ' уничтожает яйцо (осталось ' + state.nestEggs + ').', 'action'); }
    checkNest(state);
    if (step.noNoise) next(state, step.then); else next(state, { op: 'noise.roll', player: p.id, room: p.room }, step.then);
};
OPS['room.nestMelee'] = (state, step) => {
    const p = player(state, step.player), then = step.then || { op: 'turn.choose' };
    if (!p || p.status !== 'active' || state.nestEggs <= 0) { next(state, then); return; }
    const die = combatDieFor(state, p);
    if (!step.rerollResolved && needDice(state, step, 'combatOriginal', p.id, 'Бросок боя — удар по яйцу', { room: p.room })) return;
    const face = roll(state, die);
    state.lastCombatFace = face;
    if (face === 'miss') log(state, '🎲 Удар по яйцу: ' + fmtRoll(face) + ' — промах; ран и заражения нет.', 'minor');
    else {
        state.nestEggs--;
        log(state, '🎲 Удар по яйцу: ' + fmtRoll(face) + ' — яйцо уничтожено (осталось ' + state.nestEggs + ').', 'combat');
        checkNest(state);
    }
    if (step.noNoise) next(state, then);
    else next(state, { op: 'noise.roll', player: p.id, room: p.room }, then);
};
OPS['room.observation'] = (state, step) => {
    const p = player(state, step.player), r = step.answer;
    p.knownTiles = p.knownTiles || {}; p.knownTiles[r] = secretTile(state, r);
    const tok = state.secret.tokens[r];
    const TOK = { malfunction: 'поломка', fire: 'огонь', corpse: 'труп', door: 'закрытая дверь' };
    const tokenLabel = tok ? (typeof tok === 'object' ? (tok.label || TOK[tok.effect] || tok.effect || 'жетон') : (TOK[tok] || tok)) : 'нет';
    ask(state, { kind: 'info', player: p.id, title: 'Комната наблюдения (только вы это видите)', text: 'Комната ' + r + ': ' + tileName(secretTile(state, r), state.rules) + '\nЖетон исследования: ' + tokenLabel }, { op: 'noop', then: step.then });
};
OPS['room.airlock'] = (state, step) => {
    const r = step.answer;
    if (isOriginal(state) && room(state, r).fire) removeFire(state, r);   // original: the Fire there goes out
    // Printed: close all nearby Doors and place the Airlock Procedure token; characters there are
    // Unpassed. The room is vented at the END of the Player Phase, not immediately.
    for (const c of corridorsOf(state, r)) if (c.id !== 'tech' && state.ship.corridors[c.id].door === 'open') state.ship.corridors[c.id].door = 'closed';
    state.roomState[r].airlock = true;
    for (const o of playersInRoom(state, r)) {
        if (o.passed) {
            o.passed = false;
            log(state, pname(o) + ' в шлюзуемой комнате — снимает пас, чтобы попытаться спастись.', 'action');
        }
    }
    log(state, '🌀 Жетон шлюзования: ' + roomName(state, r) + '. Комната будет продута в конце фазы игроков.', 'event');
    next(state, step.then);
};
/** Resolve every Airlock Procedure token (end of the Player Phase). */
export function resolveAirlocks(state) {
    for (const [r, rs] of Object.entries(state.roomState)) {
        if (!rs.airlock) continue;
        rs.airlock = false;
        const allClosed = corridorsOf(state, r).every(c => c.id === 'tech' || state.ship.corridors[c.id].door === 'closed');
        if (!allClosed) {
            log(state, '🌀 Шлюзование в комнате ' + roomName(state, r) + ' сорвано: одна из дверей открыта или уничтожена.', 'event');
            continue;
        }
        for (const it of intrudersIn(state, r)) {
            if (!state.intruders[it.uid]) continue;
            if (state.enemySet === 'voidseeders') {
                if (it.type === 'despoiler') { removeIntruder(state, it.uid, false); addVoidToken(state); log(state, 'Гнетущий выброшен, но не уничтожен.', 'event'); }
                else killVoid(state, it, { space: true });
                continue;
            }
            if (state.enemySet === 'chytrids') { killChytrid(state, it, { space: true }); continue; }
            if (it.type === 'queen') { state.queenDead = true; log(state, 'Королева выброшена в космос!', 'good'); }
            if (state.enemySet === 'carnomorphs' && it.type === 'butcher') state.carnomorphButcherDead = true;
            removeIntruder(state, it.uid, false);
        }
        for (const o of playersInRoom(state, r)) loseHealth(state, o, 99, 'разгерметизация');
        removeFire(state, r);
        log(state, '🌀 Комната ' + roomName(state, r) + ' продута в космос.', 'event');
    }
}
OPS['room.reload'] = (state, step) => {
    const p = player(state, step.player);
    const w = p.items.find(i => i.uid === step.answer);
    if (w && ITEMS[w.item].weapon.grenadeOnly) { log(state, '«' + ITEMS[w.item].name + '» заряжается только «Гранадой».', 'minor'); next(state, step.then); return; }
    if (w) { const max = ITEMS[w.item].weapon.max; const before = w.ammo; w.ammo = Math.min(max, w.ammo + step.n); log(state, '«' + ITEMS[w.item].name + '» заряжено: ' + before + ' → ' + w.ammo + '.', 'good'); }
    next(state, step.then);
};
OPS['room.doors'] = (state, step) => {
    const p = player(state, step.player);
    const r = step.answer;
    const cors = state.ship.rooms[r].exits.map(e => state.ship.corridors[e.corridor]).filter(c => c.door !== 'destroyed');
    if (!cors.length) { next(state, step.then); return; }
    ask(state, { kind: 'cards', player: p.id, title: 'Выберите коридоры, двери в которых переключить', cards: cors.map(c => c.id), labels: Object.fromEntries(cors.map(c => [c.id, c.id + ' (' + (c.door === 'closed' ? 'закрыта → открыть' : 'открыта → закрыть') + ')'])), min: 0, max: cors.length },
        { op: 'room.doors.done', player: p.id, then: step.then });
};
OPS['room.doors.done'] = (state, step) => {
    for (const id of step.answer) { const c = state.ship.corridors[id]; c.door = c.door === 'closed' ? 'open' : 'closed'; log(state, 'Дверь ' + id + ': ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'event'); }
    next(state, step.then);
};
OPS['room.containment'] = (state, step) => {
    const p = player(state, step.player);
    if (state.enemySet === 'carnomorphs') spawnCarnomorph(state, 'shambler', step.answer);
    else if (state.enemySet === 'voidseeders') spawnVoid(state, 'whisperer', step.answer);
    else if (state.enemySet === 'chytrids') spawnChytrid(state, 'stinkhorn', step.answer);
    else spawnIntruder(state, 'adult', step.answer);
    placeMalfunction(state, p.room, 'изолятор');
    next(state, step.then);
};
OPS['room.hatch'] = (state, step) => {
    const pod = state.pods.find(x => x.num === Number(step.answer));
    pod.locked = !pod.locked;
    log(state, 'Капсула №' + pod.num + ' теперь ' + (pod.locked ? 'заблокирована' : 'разблокирована') + '.', 'event');
    next(state, step.then);
};
OPS['room.defense'] = (state, step) => next(state, { op: 'turret.control', player: step.player, turretId: step.answer, then: step.then });
OPS['room.server'] = (state, step) => {
    const p = player(state, step.player);
    const av = roomActionAvailable(state, p, { room: step.answer, allowMalfunction: true });
    if (!av.ok) { log(state, 'Действие комнаты недоступно: ' + av.reason + '.', 'minor'); next(state, { op: 'computer.afterServer', then: step.then }); return; }
    next(state, { op: 'room.action', player: p.id, tile: tileOf(state, step.answer), room: step.answer, then: { op: 'computer.afterServer', then: step.then } });
};
OPS['computer.afterServer'] = (state, step) => {
    revealComputerCard(state);
    log(state, 'Новая карта компьютера: «' + COMPUTER_CARDS[state.computerCard].name + '».', 'info');
    next(state, step.then);
};
OPS['room.cockpit'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'check') {
        p.knownCoords = state.secret.coordinates;
        const card = COORDINATE_CARDS.find(c => c.id === state.secret.coordinates);
        ask(state, { kind: 'info', player: p.id, title: 'Карта координат (только вы это видите)', text: ['A', 'B', 'C', 'D'].map(k => k + ': ' + DESTINATION_NAMES[card[k]]).join('\n') + '\nТекущий пункт назначения: ' + state.destination }, { op: 'noop', then: step.then });
        return;
    }
    if (step.answer === 'door') {
        const doors = Object.values(state.ship.corridors).filter(c => c.id !== 'tech' && c.door !== 'destroyed');
        ask(state, { kind: 'choice', player: p.id, title: 'Авторизация: какую дверь переключить?',
            options: doors.map(c => ({ id: c.id, label: 'Дверь ' + c.id + ' (' + (c.door === 'open' ? 'открыта' : 'закрыта') + ')' })) },
            { op: 'room.cockpitDoor', player: p.id, then: step.then });
        return;
    }
    ask(state, { kind: 'choice', player: p.id, title: 'Новый пункт назначения', options: ['A', 'B', 'C', 'D'].map(k => ({ id: k, label: k, disabled: k === state.destination })) }, { op: 'room.destination', player: p.id, then: step.then });
};
OPS['room.cockpitDoor'] = (state, step) => {
    const c = state.ship.corridors[step.answer];
    if (c && c.door !== 'destroyed') {
        c.door = c.door === 'open' ? 'closed' : 'open';
        log(state, '🔓 «Авторизация»: дверь ' + c.id + (c.door === 'open' ? ' открыта' : ' закрыта') + '.', 'event');
    }
    next(state, step.then);
};
OPS['room.destination'] = (state, step) => { state.destination = step.answer; log(state, 'Пункт назначения изменён: ' + step.answer + '.', 'event'); next(state, step.then); };
OPS['room.hibernate'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active') return;
    if (intrudersIn(state, p.room).length) { log(state, pname(p) + ': гибернация не удалась — в комнате чужой.', 'bad'); next(state, step.then); return; }
    p.status = 'hibernating'; state.finishOrder.push(p.id);
    log(state, '❄ ' + pname(p) + ' уходит в гибернацию.', 'event');
    // 22.1: with no awake characters left the game ends AT ONCE — no Intruder/Event/Cleanup phase.
    if (!state.players.some(o => o.status === 'active')) { next(state, { op: 'game.end' }); return; }
    next(state, { op: 'turn.end' });
};
OPS['pod.enter'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active') return;
    if (intrudersIn(state, p.room).length) { log(state, 'Чужой в отсеке — попытка войти в капсулу провалилась.', 'bad'); next(state, step.then); return; }
    const pods = state.pods.filter(x => x.section === step.section && !x.locked && !x.launched && !x.removed && x.occupants.length < 2);
    if (!pods.length) { next(state, step.then); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'В какую капсулу сесть?', options: pods.map(x => ({ id: String(x.num), label: 'Капсула №' + x.num + ' (занято ' + x.occupants.length + '/2)' })) },
        { op: 'pod.sit', player: p.id, then: step.then });
};
OPS['pod.sit'] = (state, step) => {
    const p = player(state, step.player);
    const pod = state.pods.find(x => x.num === Number(step.answer));
    pod.occupants.push(p.id); p.pod = pod.num;
    log(state, pname(p) + ' садится в капсулу №' + pod.num + '.', 'event');
    ask(state, { kind: 'choice', player: p.id, title: 'Отстрелить капсулу сейчас?', options: [{ id: 'launch', label: 'Да, стартовать' }, { id: 'wait', label: 'Ждать' }] }, { op: 'pod.sitDecide', player: p.id, then: step.then });
};
OPS['pod.sitDecide'] = (state, step) => {
    const p = player(state, step.player);
    const pod = state.pods.find(x => x.num === p.pod);
    if (step.answer === 'launch') {
        for (const pid of pod.occupants) { const o = state.players[pid]; o.status = 'escaped'; o.pod = null; state.finishOrder.push(o.id); log(state, '🚀 ' + pname(o) + ' покидает корабль в капсуле №' + pod.num + '.', 'event'); }
        pod.launched = true; pod.occupants = [];
        next(state, { op: 'turn.end' });
    } else { p.passed = true; next(state, { op: 'turn.end' }); }
};

// ---------------------------------------------------------------------------------------------
// Computer action
// ---------------------------------------------------------------------------------------------
function consumeBreachAllowance(step, field) {
    if (!step || typeof step !== 'object') return;
    if (step.op === 'feat.breach.next' && Number.isInteger(step[field])) {
        step[field] = Math.max(0, step[field] - 1);
        return;
    }
    consumeBreachAllowance(step.then, field);
}

OPS['computer.start'] = (state, step) => {
    const p = player(state, step.player);
    if (state.rules === 'original') {
        log(state, 'Классические правила: у компьютера нет отдельного действия — выполняйте действие комнаты.', 'minor');
        next(state, step.then || { op: 'turn.choose' });
        return;
    }
    const card = state.computerCard;
    const back = step.then || { op: 'turn.choose' };
    if (!card) { next(state, back); return; }
    log(state, pname(p) + ' использует компьютер: «' + COMPUTER_CARDS[card].name + '».', 'action');
    if (card === 'lockdown') {
        if (state.noLockdownMalf) { state.noLockdownMalf--; consumeBreachAllowance(back, 'lockdownLeft'); }
        else placeMalfunction(state, p.room, 'блокировка');
        state.computerDeck.push(...state.computerDiscard.splice(0), card); shuffle(state, state.computerDeck); state.computerCard = null;
        revealComputerCard(state, true);   // 16.2: Lockdown revealed right after reshuffling goes to the bottom
        log(state, 'Колода компьютера перемешана. Новая карта: «' + COMPUTER_CARDS[state.computerCard].name + '».', 'info');
        next(state, back); return;
    }
    const done = { op: 'computer.done', player: p.id, card, then: back, keepAsk: step.keepAsk };
    const opts = Object.entries(COMPUTER_CARDS[card].options).map(([id, text]) => {
        const why = computerOptionBlocked(state, p, id);
        return { id, label: text, disabled: !!why, desc: why || '' };
    });
    const list = () => ask(state, { kind: 'choice', player: p.id, title: 'Выберите компьютерное действие:',
        text: 'Компьютер — «' + COMPUTER_CARDS[card].name + '»', options: opts }, { op: 'computer.option', player: p.id, card, then: done });
    if (opts.every(o => o.disabled)) { log(state, 'Ни один вариант карты компьютера сейчас невозможен.', 'minor'); next(state, done); return; }
    // A click on the console on the board names the action straight away (no list first). An option
    // that is blocked right now is not silently dropped: the reason goes to the log and the list
    // opens, so the player sees why and picks another one.
    if (step.pick) {
        const pick = opts.find(o => o.id === step.pick);
        if (pick && !pick.disabled) { next(state, { op: 'computer.option', player: p.id, card, answer: pick.id, then: done }); return; }
        if (pick) log(state, 'Компьютер: «' + pick.label + '» сейчас нельзя — ' + pick.desc + '.', 'minor');
        list(); return;
    }
    list();
};
const computerRooms = (state) => Object.keys(state.ship.rooms).filter(r => { const t = tileOf(state, r); return t && ROOM_TILES[t].computer && room(state, r).explored; });
const noisyFarCorridors = (state, p) => {
    const near = new Set(corridorsOf(state, p.room).map(c => c.id));
    const list = Object.values(state.ship.corridors).filter(c => c.noise && !near.has(c.id)).map(c => c.id);
    if (state.ship.techNoise && !near.has('tech')) list.push('tech');
    return list;
};
/** Returns a reason string if the option cannot be used right now, else ''. */
function computerOptionBlocked(state, p, id) {
    switch (id) {
        case 'draw': return state.players.some(o => o.status === 'active' && o.deck.length + o.discard.length > 0) ? '' : 'Некому брать карты';
        case 'scan': return Object.keys(state.ship.rooms).some(r => !room(state, r).explored) ? '' : 'Все комнаты разведаны';
        case 'noise': return Object.keys(state.ship.rooms).some(r => !playersInRoom(state, r).length) ? '' : 'Нет комнаты без персонажей';
        case 'know': return payableCards(p).length ? '' : 'Нет карт действий в руке';
        case 'heal': return '';
        case 'fixComp': return computerRooms(state).some(r => room(state, r).malfunction) ? '' : 'Нет поломки в комнате с компьютером';
        case 'purge': return '';
        case 'ammo': return p.items.some(i => ITEMS[i.item].weapon && !ITEMS[i.item].weapon.noAmmo && !i.broken && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'computer')) ? '' : 'Нет оружия, которое можно зарядить';
        case 'door': return Object.values(state.ship.corridors).some(c => c.door !== 'destroyed') ? '' : 'Нет дверей';
        case 'hit2': return Object.keys(state.intruders).length ? '' : 'На корабле нет чужих';
        case 'item': return payableCards(p).length ? '' : 'Нет карт действий в руке';
        case 'quiet': return noisyFarCorridors(state, p).length ? '' : 'Нет шума в дальних коридорах';
        case 'malf': return computerRooms(state).some(r => !room(state, r).malfunction) ? '' : 'Во всех комнатах с компьютером уже поломка';
        case 'event': return state.eventDeck.length ? '' : 'Колода событий пуста';
    }
    return '';
}
OPS['computer.option'] = (state, step) => {
    const p = player(state, step.player);
    const id = step.answer, done = step.then;
    // The table sees the card that was just played with the one action that was chosen on it (the
    // client shows it in the middle of the screen). seq lets a client tell one play from the next.
    state.lastComputerAction = { card: step.card, option: id, by: p.id, seq: ((state.lastComputerAction && state.lastComputerAction.seq) || 0) + 1 };
    const sel = (title, options, op, extra) => ask(state, { kind: 'choice', player: p.id, title, options }, { op, player: p.id, then: done, ...extra });
    log(state, 'Вариант: ' + COMPUTER_CARDS[step.card].options[id], 'minor');
    switch (id) {
        case 'draw':
            sel('Кто берёт 1 карту?', state.players.filter(o => o.status === 'active').map(o => ({ id: String(o.id), label: pname(o) })), 'computer.draw');
            return;
        case 'scan': {
            const rooms = Object.keys(state.ship.rooms).filter(r => !room(state, r).explored);
            ask(state, { kind: 'room', player: p.id, title: 'Какую неразведанную комнату посмотреть?', rooms }, { op: 'computer.scan', player: p.id, then: done });
            return;
        }
        case 'noise': {
            const rooms = Object.keys(state.ship.rooms).filter(r => !playersInRoom(state, r).length);
            ask(state, { kind: 'room', player: p.id, title: 'В какой комнате сделать бросок шума?', rooms }, { op: 'computer.noise', player: p.id, then: done });
            return;
        }
        case 'know':
            if (state.noComputerCost > 0) {   // Feat Breach: ignore additional Action card costs
                state.noComputerCost--; consumeBreachAllowance(done, 'costLeft');
                gainKnowledge(state, p, 1);
                next(state, done); return;
            }
            ask(state, { kind: 'cards', player: p.id, title: 'Сбросьте 1 карту действия — получите 1 знание', cards: payableCards(p), min: 1, max: 1 }, { op: 'computer.know', player: p.id, then: done });
            return;
        case 'heal': restoreHealth(state, p, 1); next(state, done); return;
        case 'fixComp': {
            const rooms = computerRooms(state).filter(r => room(state, r).malfunction);
            if (rooms.length === 1) { removeMalfunction(state, rooms[0]); next(state, done); return; }
            ask(state, { kind: 'room', player: p.id, title: 'В какой комнате с компьютером убрать поломку?', rooms }, { op: 'computer.fixComp', player: p.id, then: done });
            return;
        }
        case 'purge':
            ask(state, { kind: 'room', player: p.id, title: 'Какую комнату очистить (огонь + отогнать чужих)?', rooms: Object.keys(state.ship.rooms) }, { op: 'computer.purge', player: p.id, then: done });
            return;
        case 'ammo': {
            const ws = p.items.filter(i => ITEMS[i.item].weapon && !ITEMS[i.item].weapon.noAmmo && !i.broken && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'computer'));
            if (ws.length === 1) { ws[0].ammo++; log(state, '«' + ITEMS[ws[0].item].name + '»: +1 патрон (' + ws[0].ammo + ').', 'good'); next(state, done); return; }
            sel('Какое оружие зарядить?', ws.map(w => ({ id: w.uid, item: w.item, label: ITEMS[w.item].name + ' (' + w.ammo + '/' + ITEMS[w.item].weapon.max + ')' })), 'computer.ammo');
            return;
        }
        case 'door':
            sel('Какую дверь переключить?', Object.values(state.ship.corridors).filter(c => c.door !== 'destroyed').map(c => ({ id: c.id, label: 'Коридор ' + c.id + ' — ' + (c.door === 'closed' ? 'открыть' : 'закрыть') })), 'computer.door');
            return;
        case 'hit2':
            sel('Какому чужому нанести 2 ранения?', Object.values(state.intruders).map(it => ({ id: it.uid, label: intruderLabel(state, it) + ' — ' + roomName(state, it.room) })), 'computer.hit2');
            return;
        case 'item':
            if (state.noComputerCost > 0) {
                state.noComputerCost--; consumeBreachAllowance(done, 'costLeft');
                ask(state, { kind: 'choice', player: p.id, title: 'Из какой колоды взять предмет?', options: ['green', 'red', 'yellow'].map(d => ({ id: d, label: ({ green: 'Зелёная', red: 'Красная', yellow: 'Жёлтая' })[d] + ' (' + state.itemDecks[d].length + ')', disabled: !state.itemDecks[d].length && !(state.itemDiscard[d] || []).length })) },
                    { op: 'computer.itemDeck', player: p.id, then: done });
                return;
            }
            ask(state, { kind: 'cards', player: p.id, title: 'Сбросьте 1 карту действия — возьмите предмет', cards: payableCards(p), min: 1, max: 1 }, { op: 'computer.itemPay', player: p.id, then: done });
            return;
        case 'quiet':
            sel('Из какого коридора убрать шум?', noisyFarCorridors(state, p).map(c => ({ id: c, label: c === 'tech' ? 'Тех. коридоры' : 'Коридор ' + c })), 'computer.quiet');
            return;
        case 'malf': {
            const rooms = computerRooms(state).filter(r => !room(state, r).malfunction);
            ask(state, { kind: 'room', player: p.id, title: 'В какую комнату с компьютером положить поломку?', rooms }, { op: 'computer.malf', player: p.id, then: done });
            return;
        }
        case 'event': {
            // Any deck in the box: an original table, a DLC pack and the Redux Carnomorph pack each
            // peek at their own top card instead of at a Redux base card that is not in their deck.
            const ev = EVENT_CARD_BY_ID[state.eventDeck[0]];
            const desc = ev ? '«' + ev.name + '» — ' + eventTextFor(ev) : '';
            ask(state, { kind: 'choice', player: p.id, title: 'Верхняя карта событий (только вы это видите)',
                text: desc,
                options: [{ id: 'top', label: 'Оставить сверху', desc }, { id: 'bottom', label: 'Положить под низ', desc }] }, { op: 'computer.event', player: p.id, then: done });
            return;
        }
    }
    next(state, done);
};
OPS['computer.draw'] = (state, step) => { const o = player(state, Number(step.answer)); drawCards(state, o, 1); next(state, step.then); };
OPS['computer.noise'] = (state, step) => { next(state, { op: 'noise.roll', player: step.player, room: step.answer }, step.then); };
OPS['computer.know'] = (state, step) => { const p = player(state, step.player); for (const c of step.answer) discardCard(state, p, c); gainKnowledge(state, p, 1); next(state, step.then); };
OPS['computer.fixComp'] = (state, step) => { removeMalfunction(state, step.answer); next(state, step.then); };
OPS['computer.purge'] = (state, step) => {
    const r = step.answer;
    if (room(state, r).fire) removeFire(state, r);
    for (const it of intrudersIn(state, r)) repelIntruder(state, it);
    next(state, step.then);
};
OPS['computer.ammo'] = (state, step) => { const p = player(state, step.player); const w = p.items.find(i => i.uid === step.answer); if (w) { w.ammo++; log(state, '«' + ITEMS[w.item].name + '»: +1 патрон (' + w.ammo + ').', 'good'); } next(state, step.then); };
OPS['computer.door'] = (state, step) => { const c = state.ship.corridors[step.answer]; c.door = c.door === 'closed' ? 'open' : 'closed'; log(state, 'Дверь ' + c.id + ' теперь ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'event'); next(state, step.then); };
OPS['computer.hit2'] = (state, step) => { const p = player(state, step.player); const it = state.intruders[step.answer]; if (it) { log(state, 'Компьютер: 2 ранения ' + intruderLabel(state, it) + '.', 'combat'); dealHits(state, p, it, 2, 0, {}); } next(state, step.then); };
OPS['computer.itemPay'] = (state, step) => {
    const p = player(state, step.player);
    for (const c of step.answer) discardCard(state, p, c);
    ask(state, { kind: 'choice', player: p.id, title: 'Из какой колоды взять предмет?', options: ['green', 'red', 'yellow'].map(d => ({ id: d, label: ({ green: 'Зелёная', red: 'Красная', yellow: 'Жёлтая' })[d] + ' (' + state.itemDecks[d].length + ')', disabled: !state.itemDecks[d].length && !(state.itemDiscard[d] || []).length })) },
        { op: 'computer.itemDeck', player: p.id, then: step.then });
};
OPS['computer.itemDeck'] = (state, step) => {
    const p = player(state, step.player);
    const it = drawItem(state, step.answer);
    if (!it) { next(state, step.then); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Предмет: «' + ITEMS[it].name + '» — ' + ITEMS[it].text, options: [{ id: 'keep', label: 'Оставить' }, { id: 'discard', label: 'Сбросить' }] }, { op: 'computer.itemKeep', player: p.id, item: it, deck: step.answer, then: step.then });
};
OPS['computer.itemKeep'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'keep') giveItem(state, p, step.item); else { (state.itemDiscard[step.deck] = state.itemDiscard[step.deck] || []).push(step.item); log(state, '«' + ITEMS[step.item].name + '» сброшен.', 'minor'); }
    next(state, step.then);
};
OPS['computer.quiet'] = (state, step) => { if (step.answer === 'tech') state.ship.techNoise = false; else state.ship.corridors[step.answer].noise = false; log(state, 'Шум убран: ' + (step.answer === 'tech' ? 'тех. коридоры' : 'коридор ' + step.answer) + '.', 'good'); next(state, step.then); };
OPS['computer.malf'] = (state, step) => { placeMalfunction(state, step.answer, 'компьютер'); next(state, step.then); };
OPS['computer.event'] = (state, step) => { if (step.answer === 'bottom') { state.eventDeck.push(state.eventDeck.shift()); log(state, 'Карта событий положена под низ колоды.', 'minor'); } else log(state, 'Карта событий оставлена сверху.', 'minor'); next(state, step.then); };
OPS['computer.done'] = (state, step) => {
    const p = player(state, step.player);
    // Neuralink (printed): "You may choose not to reveal a new Computer card."
    if (step.keepAsk && !step.answer) {
        ask(state, { kind: 'choice', player: p.id, title: 'Нейроинтерфейс: открыть новую карту компьютера?',
            options: [{ id: 'reveal', label: 'Да, открыть новую' }, { id: 'keep', label: 'Нет, оставить текущую' }] }, step);
        return;
    }
    if (step.keepAsk && step.answer === 'keep') { log(state, pname(p) + ': карта компьютера остаётся прежней.', 'info'); next(state, step.then); return; }
    revealComputerCard(state);
    log(state, 'Новая карта компьютера: «' + COMPUTER_CARDS[state.computerCard].name + '».', 'info');
    // 16.2: a Lockdown revealed AFTER a Computer Action is resolved right away: a malfunction in
    // the acting room, the Computer deck is shuffled and a new card is revealed.
    if (state.computerCard === 'lockdown') {
        if (state.noLockdownMalf) { state.noLockdownMalf--; consumeBreachAllowance(step.then, 'lockdownLeft'); }
        else placeMalfunction(state, p.room, 'блокировка');
        state.computerDeck.push(...state.computerDiscard.splice(0), state.computerCard);
        state.computerCard = null;
        shuffle(state, state.computerDeck);
        revealComputerCard(state, true);
        log(state, 'Блокировка разыграна сразу: поломка в комнате, колода компьютера перемешана. Новая карта: «' + COMPUTER_CARDS[state.computerCard].name + '».', 'bad');
    }
    next(state, step.then);
};
OPS['computer.engine'] = (state, step) => {
    const p = player(state, step.player);
    const e = state.secret.engines.find(x => x.no === Number(step.answer));
    askEngineKnown(state, p, e, step.then);
};
OPS['computer.scan'] = (state, step) => {
    const p = player(state, step.player);
    p.knownTiles = p.knownTiles || {};
    p.knownTiles[step.answer] = secretTile(state, step.answer);
    const tok = state.secret.tokens[step.answer];
    const TOK = { malfunction: 'поломка', fire: 'огонь', corpse: 'труп', door: 'закрытая дверь' };
    const tokenLabel = tok ? (typeof tok === 'object' ? (tok.label || TOK[tok.effect] || tok.effect || 'жетон') : (TOK[tok] || tok)) : 'нет';
    ask(state, { kind: 'info', player: p.id, title: 'Сканер (только вы это видите)', text: 'Комната ' + step.answer + ': ' + tileName(secretTile(state, step.answer), state.rules) + '\nЖетон исследования: ' + tokenLabel }, { op: 'noop', then: step.then });
};

// ---------------------------------------------------------------------------------------------
// Item deck helpers
// ---------------------------------------------------------------------------------------------
export function drawItem(state, deck, quiet) {
    const d = state.itemDecks[deck];
    if (!d.length) { const disc = state.itemDiscard[deck]; if (disc && disc.length) { d.push(...shuffle(state, disc.splice(0))); } }
    const c = d.shift() || null;
    // `quiet` is a bulk draw behind a picker (Search): a card flying out of the deck towards the
    // hand would be pulled back and forth before the player has even chosen, and it covers the list.
    if (c) fx(state, { type: 'item', deck, quiet: !!quiet });
    return c;
}
OPS['armor.swapAsk'] = (state, step) => {
    const p = player(state, step.player), def = ITEMS[step.inst.item];
    if (!p.armor) { p.armor = step.inst; log(state, pname(p) + ' надевает броню «' + def.name + '».', 'good'); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Новая броня «' + def.name + '». Сменить текущую «' + ITEMS[p.armor.item].name + '»?',
        options: [{ id: 'yes', label: 'Надеть новую', desc: def.text }, { id: 'no', label: 'Оставить текущую', desc: ITEMS[p.armor.item].text }] },
        { op: 'armor.swap', player: p.id, inst: step.inst });
};
OPS['armor.swap'] = (state, step) => {
    const p = player(state, step.player);
    const old = step.answer === 'yes' ? p.armor : step.inst;
    (state.itemDiscard[ITEMS[old.item].deck] = state.itemDiscard[ITEMS[old.item].deck] || []).push(old.item);
    if (step.answer === 'yes') { p.armor = step.inst; log(state, pname(p) + ' надевает броню «' + ITEMS[step.inst.item].name + '», старая сброшена.', 'good'); }
    else log(state, pname(p) + ' оставляет текущую броню; «' + ITEMS[step.inst.item].name + '» сброшена.', 'minor');
};
export function giveItem(state, p, itemKey, ammo) {
    const def = ITEMS[itemKey];
    const inst = { uid: 'it' + (++state.itemSeq), item: itemKey, ammo: def.weapon ? (ammo ?? (def.deck === 'support' ? def.weapon.max : 1)) : def.ammoMax !== undefined ? (ammo ?? def.ammoMax) : undefined, broken: false };
    if (def.kind === 'armor') {
        if (healthState(p) === 'heavy') {   // 13.4: cannot gain Armor while Heavily Injured
            (state.itemDiscard[def.deck] = state.itemDiscard[def.deck] || []).push(itemKey);
            log(state, pname(p) + ' тяжело ранен(а) и не может надеть броню «' + def.name + '» — карта сброшена.', 'bad');
            return inst;
        }
        if (p.armor) { next(state, { op: 'armor.swapAsk', player: p.id, inst }); return inst; }   // 13.4: you MAY swap
        p.armor = inst;
        log(state, pname(p) + ' надевает броню «' + def.name + '».', 'good');
    } else {
        p.items.push(inst);
        log(state, pname(p) + ' получает предмет «' + def.name + '».', 'good');
    }
    if (tileOf(state, p.room) === 'contaminated' && !(state.rules === 'original')) gainContamination(state, p, 1);
    if (def.kind === 'heavy' && heavyCount(p) > handLimit(p)) next(state, { op: 'wound.armCheck', player: p.id });
    return inst;
}

OPS['room.origEmergency'] = (state, step) => {
    const p = player(state, step.player); const a = String(step.answer);
    if (a === 'dressAll') { for (const w of [...p.wounds]) dressWound(state, p, w); }
    else if (a === 'light') restoreHealth(state, p, 99);
    else if (a.startsWith('cure:')) cureDressed(state, p, a.slice(5));
    next(state, step.then);
};
