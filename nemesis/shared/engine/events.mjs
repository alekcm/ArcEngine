// events.mjs — Event Phase (event card, intruder movement, effects, noise rolls, bag development)
// and Cleanup Phase (first player, draw up, time, self-destruct, end checks).

import { OPS, ask, askAck, next, log, player, pname, intrudersIn, playersInRoom, room, roomName, tileOf, secretTile, placeFire, placeMalfunction,
    placeNoise, corridorsOf, spawnIntruder, removeIntruder, turnOrder, drawCards, drawLimit, gainContamination, inCombat,
    findRoomsByTile, HIBERNATION_TIME, SELF_DESTRUCT_LENGTH, destroyShip, discardCard, fx, cardDef, payCost, payableCards, infectLarva, killPlayer,
    roll, noiseDieFor, fmtRoll, canDestroyDoor, recordTurretEntry, orderIndex, roomCanMalfunction } from './core.mjs';
import { shuffle, randInt } from '../rng.mjs';
import { EVENT_CARDS, INTRUDER_NAMES, ITEMS } from '../data/cards.mjs';
import { ORIGINAL_EVENT_BY_ID } from '../data/original-cards.mjs';
import { ROOM_TILES, roomOfKind } from '../ship.mjs';
import { CARNOMORPH_EVENT_BY_ID } from '../data/carnomorph-events.mjs';
import { RX_CARNOMORPH_EVENT_BY_ID } from '../data/carnomorphs-redux.mjs';
import { isReduxCarnomorphs } from '../dlc.mjs';
import { CHYTRID_EVENT_BY_ID } from '../data/chytrids.mjs';
import { VOID_EVENT_BY_ID } from '../data/voidseeders.mjs';
import { eventTextFor } from '../data/event-text.mjs';
import { moveIntrudersByCorridor, moveIntrudersToClosest, bagDevelopment, checkNest, hyperAttackStep } from './intruders.mjs';
import { countAvailable } from './movement.mjs';
import { surpriseAttack } from './surprise.mjs';
import { isOriginal, originalDrawPhase } from './original.mjs';
import { infectionProcedure, eclosionProcedure } from './actions.mjs';

const EVENT_BY_ID = Object.fromEntries(EVENT_CARDS.map(e => [e.id, e]));
const eventById = (state, id) => state.enemySet === 'carnomorphs'
    ? (isReduxCarnomorphs(state) ? RX_CARNOMORPH_EVENT_BY_ID[id] : CARNOMORPH_EVENT_BY_ID[id])
    : state.enemySet === 'voidseeders' ? VOID_EVENT_BY_ID[id]
        : state.enemySet === 'chytrids' ? CHYTRID_EVENT_BY_ID[id] : (ORIGINAL_EVENT_BY_ID[id] || EVENT_BY_ID[id]);

function eventEncounterChain(state, p, encounter) {
    let chain = encounter;
    const dev = p.items.find(i => ITEMS[i.item].perimeter && !i.broken);
    if (dev && payableCards(p).length)
        chain = { op: 'perimeter.ask', player: p.id, uid: dev.uid, eventEncounter: true, then: chain };
    for (const card of p.hand.filter(c => ['fdRisk', 'inconspicuous'].includes((cardDef(state, c) || {}).effect)))
        chain = { op: 'risk.ask', player: p.id, card, eventEncounter: true, then: chain };
    return chain;
}

const cap = (t) => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
/** What the intruders do on this card, in one line. */
function moveLine(ev) {
    const m = ev.move || {};
    if (m.type === 'corridor') return 'Все чужие движутся по коридору ' + m.num + '.';
    if (m.type === 'closest') return 'Все чужие движутся к ближайшему персонажу. При равенстве — персонаж с наименьшим числом карт в руке, затем по порядку хода.';
    return 'Чужие не движутся.';
}
/** What the card asks the characters to do, in one line: a Noise roll, an Encounter, or nothing.
 *  Derived from the card's own noise field, so a card that rolls for every character says so even
 *  when the printed text only implies it.
 *  Printed icon on the last band of a card is one of two things: "makes a Noise roll in turn order"
 *  (the twelve cards that say so) or "resolves an Encounter in turn order" — the yellow alien head.
 *  Damaging Fire says «Each Character with no A in hand resolves [Encounter] in turn order», and so
 *  do the other three cards of that kind: an empty hand is an Encounter from the bag, not a die. */
function rollLine(ev) {
    return cap({
        all: 'каждый персонаж делает бросок шума.',
        noCards: 'персонажи без карт действий в руке разрешают встречу.',
        fireMalf: 'персонажи в комнате с поломкой или огнём разрешают встречу.',
    }[ev.noise] || 'броска кубика нет.');
}
/** The label of the card's third line: not every event asks for a die. */
function rollLabel(ev) {
    return ev.noise === 'all' ? 'Бросок кубика: ' : ev.noise === 'none' ? '' : 'Встреча: ';
}
/** Name of the pack in the plural, for the one-direction movement line. */
function packName(ev) {
    return String(ev.id || '').startsWith('voidEvent') ? 'кошмары' : 'карноморфы';
}
/** The journal entry for an event: three separate lines inside one card — the intruders' movement,
 *  the effect of the card and the dice it demands. The table reads them one at a time instead of
 *  picking the requirement out of a single wall of printed text. */
export function eventLogLines(ev) {
    if (String(ev.id || '').startsWith('origEv') || String(ev.id || '').startsWith('carnoEvent')) {
        const types = ((ev.move && ev.move.types) || []).map(t => INTRUDER_NAMES[t] || t).join(', ');
        return [
            '📜 Событие: «' + ev.name + '».',
            'Движение (' + types + '): коридор ' + ev.move.num + '.',
            'Эффект: ' + ev.text,
        ];
    }
    if (ev.move && ev.move.types) return [
        '📜 Событие: «' + ev.name + '».',
        'Движение: все ' + packName(ev) + ' — коридор ' + ev.move.num + '.',
        'Эффект: ' + ev.text,
        'Бросок кубика: каждый персонаж делает бросок шума.',
    ];
    const sentences = String(ev.text || '').split(/(?<=\.)\s+/).map(x => x.trim()).filter(Boolean);
    const isRoll = x => /бросок|встреч/i.test(x);
    // «Ties determined by lowest [card] in hand, then Turn order» is printed inside the movement
    // band of the card, so it is logged with the movement and not with the effect.
    const isTie = x => /^При равенстве — персонаж с наименьшим числом карт в руке/.test(x);
    const move = sentences.filter(x => /движ/i.test(x) || isTie(x));
    const roll = sentences.filter(x => !/движ/i.test(x) && !isTie(x) && isRoll(x));
    const effect = sentences.filter(x => !/движ/i.test(x) && !isTie(x) && !isRoll(x));
    const lines = ['📜 Событие: «' + ev.name + '».'];
    lines.push('Движение чужих: ' + (move.length ? move.join(' ') : moveLine(ev)));
    if (effect.length) lines.push('Эффект: ' + effect.join(' '));
    lines.push(rollLabel(ev) + (roll.length ? roll.join(' ') : rollLine(ev)));
    if (['carnomorphs', 'voidseeders', 'chytrids'].includes(ev.enemySet) || ev.id.startsWith('carno') || ev.id.startsWith('void') || ev.id.startsWith('chy')) lines.push('Игроки также бросают кубик шума по правилам события.');
    return lines.filter(Boolean);
}

OPS['phase.event'] = (state) => {
    state.phase = 'event';
    log(state, '— Фаза событий —', 'phase');
    if (!state.eventDeck.length) { state.eventDeck = shuffle(state, state.eventDiscard.splice(0)); }
    const id = state.eventDeck.shift();
    if (!id && state.enemySet === 'voidseeders') {
        log(state, 'Колода событий пуста.', 'minor');
        next(state, { op: 'void.dissipate' }, { op: 'phase.cleanup' }); return;
    }
    if (!id && state.enemySet === 'chytrids') { next(state, { op: 'bag.develop' }, { op: 'phase.cleanup' }); return; }
    if (!id && state.enemySet === 'carnomorphs') {
        log(state, 'Колода событий пуста.', 'minor');
        next(state, { op: 'bag.develop' }, { op: 'phase.cleanup' });
        return;
    }
    next(state, { op: 'event.reveal', id });
};

/** Reveal the card and let the whole table read it. In table mode (state.ui.eventAck) the card
 *  stays face up until every player on board has pressed "Готово"; only then do its effects run. */
OPS['event.reveal'] = (state, step) => {
    const id = step.id, ev = eventById(state, id);
    state.lastEvent = id;
    state.lastEventN = (state.lastEventN || 0) + 1;
    const text = eventTextFor(ev);
    fx(state, { type: 'event', card: id, name: ev.name, text });
    log(state, state.enemySet === 'chytrids' ? '📜 Событие: «' + ev.name + '». ' + text + '\nИгроки также бросают кубик шума по правилам события.' : eventLogLines(ev).join('\n'), 'event');
    if (state.ui && state.ui.eventAck) {
        const waiting = state.players.filter(p => p.status === 'active' || p.status === 'hibernating').map(p => p.id);
        if (askAck(state, { title: 'Событие: «' + ev.name + '»', text, event: id, players: waiting },
            { op: 'event.movement', id, then: step.then })) return;
    }
    next(state, { op: 'event.movement', id, then: step.then });
};

/** 1. Intruder movement printed on the card. */
OPS['event.movement'] = (state, step) => {
    const id = step.id, ev = eventById(state, id);
    let attacks = [];
    if (state.enemySet === 'chytrids') { next(state, { op: 'chy.eventMovement', id }, { op: 'chy.eventEffect', id }, { op: 'event.noise', id }, { op: 'event.finish', id }, { op: 'phase.cleanup' }); return; }
    // Redux wording: «Все чужие движутся по коридору N». The DLC icon strips used to name only
    // some of the miniatures; the table now moves the whole pack the same way, which is what a
    // single direction on the card means. Movements printed inside the effect (a queen going to
    // her nest, a figure stepping into a vent) stay exactly as that effect says.
    if (ev.move.type === 'corridor') {
        const printedTypes = isOriginal(state) && (state.enemySet === 'redux' || state.enemySet === 'carnomorphs');
        attacks = moveIntrudersByCorridor(state, ev.move.num, printedTypes ? ev.move.types : null);
    }
    else if (ev.move.type === 'closest') { attacks = moveIntrudersToClosest(state); if (id === 'onTheHunt') attacks = attacks.concat(moveIntrudersToClosest(state)); }
    else if (ev.move.type === 'closestTwice') attacks = moveIntrudersToClosest(state).concat(moveIntrudersToClosest(state));
    if (state.enemySet === 'voidseeders') {
        next(state, ...attacks, { op: 'void.eventEffect', id }, { op: 'event.noise', id }, { op: 'event.finish', id }, { op: 'void.dissipate' }, { op: 'phase.cleanup' });
        return;
    }
    if (state.enemySet === 'carnomorphs') {
        next(state, ...attacks, { op: 'carnomorph.eventEffect', id }, { op: 'event.noise', id }, { op: 'event.finish', id }, { op: 'phase.cleanup' });
        return;
    }
    // `then` replaces the Cleanup continuation when a card is played outside the Event Phase
    // (the Intruder player's «Подготовка»).
    next(state, ...attacks, { op: 'event.effect', id }, { op: 'event.noise', id }, { op: 'event.finish', id }, step.then || { op: 'phase.cleanup' });
};

OPS['event.effect'] = (state, step) => {
    const id = step.id;
    const allRooms = Object.keys(state.ship.rooms).sort();
    const roomsWithIcons = (color, n) => allRooms.filter(r => { const t = tileOf(state, r); return t && ROOM_TILES[t].items.filter(x => x === color).length >= n; });
    const neighborsNoDoor = (r) => state.ship.rooms[r].exits.filter(e => e.corridor !== 'tech' && state.ship.corridors[e.corridor].door !== 'closed').map(e => e.to);
    if (isOriginal(state) && state.enemySet === 'redux' && String(id).startsWith('origEv')) {
        const ev = ORIGINAL_EVENT_BY_ID[id];
        switch (ev && ev.effect) {
            case 'eggProtection': {
                const nest = findRoomsByTile(state, 'nest')[0];
                const targets = turnOrder(state).filter(p => p.status === 'active' && !p.pod && (p.room === nest || p.heavy.some(h => h.type === 'egg')));
                next(state, ...targets.map(p => eventEncounterChain(state, p,
                    { op: 'encounter', room: p.room, player: p.id, reason: 'Событие «Защита кладки»: Контакт' })));
                break;
            }
            case 'brood': {
                if (state.nestEggs > 0) { state.nestEggs--; log(state, '«Выводок»: сброшено 1 яйцо Улья (осталось ' + state.nestEggs + ').', 'event'); checkNest(state); }
                const nest = findRoomsByTile(state, 'nest')[0];
                let infected = false;
                if (nest) for (const p of turnOrder(state)) {
                    if (p.status === 'active' && !p.pod && p.room === nest && !p.hand.some(c => !String(c).startsWith('contam#')) && !p.larva) {
                        if (p.charId !== 'android') infected = true;
                        infectLarva(state, p);
                    }
                }
                if (!infected && countAvailable(state, 'larva') > 0) { state.bag.push('larva'); log(state, 'Никто не заражён — жетон Личинки добавлен в мешок.', 'event'); }
                break;
            }
            case 'regeneration':
                for (const it of Object.values(state.intruders)) {
                    it.hits = Math.max(0, (it.hits || 0) - 2);
                    log(state, 'Регенерация: ' + INTRUDER_NAMES[it.type] + ' сбрасывает 2 раны (осталось ' + it.hits + ').', 'event');
                }
                break;
            case 'rampage':
                for (const r of allRooms) if (intrudersIn(state, r).some(it => ['adult', 'drone', 'queen'].includes(it.type))) placeMalfunction(state, r, 'разгром');
                break;
            case 'lurking':
                for (const it of Object.values({ ...state.intruders })) if (!playersInRoom(state, it.room).length) {
                    removeIntruder(state, it.uid, false); state.bag.push(it.type);
                    log(state, '«Затаившиеся»: ' + INTRUDER_NAMES[it.type] + ' убран с поля, жетон возвращён в мешок.', 'event');
                }
                break;
            case 'hunt':
                // Printed: «переместите всех Трутней…». The cards call the two-arc miniature
                // «Трутень» (rulebook p. 6 legend), which is the Adult — «Охотник» on those same
                // cards is the three-arc Drone. The attack deck prints both words on one card
                // next to its two toughness columns, which fixes the mapping.
                for (const it of Object.values(state.intruders)) {
                    if (it.type !== 'adult' || playersInRoom(state, it.room).length) continue;
                    const candidates = state.ship.rooms[it.room].exits
                        .filter(e => e.corridor !== 'tech' && playersInRoom(state, e.to).length)
                        .map(e => e.to).sort();
                    if (candidates.length) {
                        const destination = candidates[0];
                        const exit = state.ship.rooms[it.room].exits.find(e => e.to === destination && e.corridor !== 'tech');
                        const corridor = state.ship.corridors[exit.corridor];
                        if (corridor.door === 'closed') {
                            if (canDestroyDoor(state, it)) {
                                corridor.door = 'destroyed';
                                log(state, '«Охота»: ' + INTRUDER_NAMES[it.type] + ' уничтожает закрытую дверь ' + corridor.id + ' и остаётся на месте.', 'event');
                            }
                            continue;
                        }
                        it.room = destination;
                        recordTurretEntry(state, 'intruder', it.uid, destination);
                        log(state, '«Охота»: ' + INTRUDER_NAMES[it.type] + ' движется в ' + roomName(state, destination) + '.', 'event');
                    }
                }
                break;
            case 'scentOfPrey': {
                const roomsWithSlime = new Set(state.players.filter(p => p.status === 'active' && !p.pod && p.slime).map(p => p.room));
                for (const r of roomsWithSlime) for (const c of corridorsOf(state, r)) if (!c.noise) placeNoise(state, c.id);
                break;
            }
            case 'malfunction': {
                // Printed: «Поместите маркер Неисправности в Комнату под наименьшим номером.»
                // The card does not require the Room to be explored, and 19.3 only forbids markers
                // in Rooms that cannot malfunction, so that is the single filter here.
                const r = allRooms.find(id => !room(state, id).malfunction && roomCanMalfunction(state, id));
                if (r) placeMalfunction(state, r, 'событие');
                break;
            }
            case 'consumingFire': {
                const burning = allRooms.filter(r => room(state, r).fire);
                for (const r of burning) { room(state, r).itemsLeft = 0; room(state, r).itemsDepleted = true; }
                for (const r of burning) for (const n of neighborsNoDoor(r)) placeFire(state, n, 'распространение');
                break;
            }
            case 'eclosion': {
                const steps = [];
                for (const p of turnOrder(state)) if (p.status === 'active' && !p.pod) {
                    steps.push({ op: p.larva ? 'event.origHatch' : 'event.origInfect4', player: p.id });
                }
                next(state, ...steps);
                break;
            }
            case 'techNoise':
                if (!state.ship.techNoise) placeNoise(state, 'tech');
                else next(state, ...turnOrder(state).filter(p => p.status === 'active' && !p.pod && state.ship.rooms[p.room].tech)
                    .map(p => ({ op: 'noise.roll', player: p.id, room: p.room })));
                break;
            case 'hiveNoise': {
                const nest = findRoomsByTile(state, 'nest')[0];
                if (nest && room(state, nest).explored) for (const c of corridorsOf(state, nest)) if (!c.noise) placeNoise(state, c.id);
                break;
            }
            case 'flammable': {
                const h = roomOfKind(state.ship, 'hibernatorium').id;
                if (!room(state, h).fire) placeFire(state, h, 'событие');
                else for (const n of neighborsNoDoor(h)) placeFire(state, n, 'событие');
                break;
            }
            case 'bulkheadsOpen':
                for (const c of Object.values(state.ship.corridors)) if (c.door === 'closed') c.door = 'open';
                log(state, 'Тревога: все закрытые двери открыты.', 'event');
                break;
            case 'damagingFire': {
                const burning = allRooms.filter(r => room(state, r).fire);
                for (const r of burning) placeMalfunction(state, r, 'разрушения');
                for (const r of burning) for (const n of neighborsNoDoor(r)) placeFire(state, n, 'распространение');
                break;
            }
            case 'generatorOverheats': {
                const gen = findRoomsByTile(state, 'generator').find(r => room(state, r).malfunction);
                if (gen) startSelfDestruct(state);
                break;
            }
            case 'lifeSupport':
                for (const r of allRooms) { const t = secretTile(state, r); if (t && ROOM_TILES[t].items.includes('green')) placeMalfunction(state, r, 'сбой жизнеобеспечения'); }
                break;
            case 'podEjection': {
                const pod = state.pods.filter(x => !x.removed && !x.launched).sort((a, b) => a.num - b.num)[0];
                if (pod) { pod.removed = true; for (const pid of pod.occupants) { const p = player(state, pid); if (p) p.pod = null; } pod.occupants = []; log(state, 'Капсула №' + pod.num + ' удалена из игры.', 'event'); }
                break;
            }
            case 'coolantLeak': {
                const gen = findRoomsByTile(state, 'generator').find(r => room(state, r).malfunction);
                if (gen) startSelfDestruct(state);
                break;
            }
            case 'shortCircuit':
                for (const r of allRooms) { const t = secretTile(state, r); if (t && ROOM_TILES[t].computer && ROOM_TILES[t].items.includes('yellow')) placeMalfunction(state, r, 'короткое замыкание'); }
                break;
        }
        return;
    }
    switch (id) {
        case 'breakingIn': {
            // Printed: place Noise in the Tech entrance IF THERE ISN'T ONE; only when one is already
            // there does every character in a Tech Room place Noise in nearby Corridors.
            const hadTech = state.ship.techNoise;
            if (!hadTech) placeNoise(state, 'tech');
            else for (const p of state.players) if (p.status === 'active' && !p.pod && state.ship.rooms[p.room].tech) for (const c of corridorsOf(state, p.room)) if (c.id !== 'tech') placeNoise(state, c.id);
            break;
        }
        case 'bulkheadsOpen':
            for (const c of Object.values(state.ship.corridors)) if (c.door === 'closed') c.door = 'open';
            log(state, 'Все двери открыты.', 'event');
            break;
        case 'damage':
            for (const r of allRooms) if (intrudersIn(state, r).length) placeMalfunction(state, r, 'событие');
            break;
        case 'damagingFire': {
            const burning = allRooms.filter(r => room(state, r).fire);
            for (const r of burning) placeMalfunction(state, r, 'событие');
            for (const r of burning) for (const n of neighborsNoDoor(r)) placeFire(state, n, 'распространение');
            break;
        }
        case 'eggProtection': {
            // Printed: «Place 1 Drone in the Nest and in any Room that is not the Nest with a
            // Character carrying an Egg. They immediately Attack if any Character is there
            // (prioritizing Characters with an Egg, then the least cards in hand, then turn order).»
            // An Egg lying on the floor is NOT a carried Egg, so it spawns nothing.
            const nest = findRoomsByTile(state, 'nest')[0];
            const eggOf = p => p.heavy.some(h => h.type === 'egg');
            const printedTarget = roomId => {
                const ps = playersInRoom(state, roomId).slice();
                ps.sort((a, b) => Number(eggOf(b)) - Number(eggOf(a))
                    || a.hand.length - b.hand.length || orderIndex(state, a) - orderIndex(state, b));
                return ps[0] || null;
            };
            const steps = [];
            const spawnAt = r => {
                const d = spawnIntruder(state, 'drone', r);
                const target = d ? printedTarget(r) : null;
                if (d && target) steps.push({ op: 'attack', intruder: d.uid, player: target.id });
            };
            if (nest) spawnAt(nest);
            const eggRooms = new Set(state.players
                .filter(p => p.status === 'active' && !p.pod && eggOf(p)).map(p => p.room));
            for (const r of eggRooms) if (r !== nest) spawnAt(r);
            next(state, ...steps);
            break;
        }
        case 'podEjection': {
            const pod = state.pods.find(x => x.num === 1 && !x.removed && !x.launched);
            if (pod) { pod.removed = true; for (const pid of pod.occupants) { const o = state.players[pid]; o.pod = null; } pod.occupants = []; log(state, 'Капсула №1 отстрелена пустой.', 'event'); }
            else for (const t of ['evacA', 'evacB']) for (const r of findRoomsByTile(state, t)) placeMalfunction(state, r, 'событие');
            break;
        }
        case 'fireWave': {
            const burning = allRooms.filter(r => room(state, r).fire);
            if (burning.length) for (const n of neighborsNoDoor(burning[0])) placeFire(state, n, 'волна огня');
            break;
        }
        case 'flammable': {
            const h = roomOfKind(state.ship, 'hibernatorium').id;
            if (!room(state, h).fire) placeFire(state, h, 'событие');
            else for (const n of neighborsNoDoor(h)) placeFire(state, n, 'событие');
            break;
        }
        case 'generatorOverheats': {
            const gens = findRoomsByTile(state, 'generator');
            if (gens.length && room(state, gens[0]).malfunction) { startSelfDestruct(state); }
            else if (gens.length) placeMalfunction(state, gens[0], 'событие');
            break;
        }
        case 'hatching': {
            // Printed: «Discard 1 Egg … Any Character in the Nest or in a neighboring Room with no
            // Action cards in hand is Infested by a Larva. If no Character was Infested, AND AN EGG
            // WAS DISCARDED, put a Larva token into the Intruder bag.»
            const nest = findRoomsByTile(state, 'nest')[0];
            let discardedEgg = false;
            if (state.nestEggs > 0) { state.nestEggs--; discardedEgg = true; log(state, 'Яйцо в Гнезде вылупилось (осталось ' + state.nestEggs + ').', 'event'); checkNest(state); }
            let infected = false;
            if (nest) {
                const near = [nest, ...state.ship.rooms[nest].exits.map(e => e.to)];
                // "without Action cards in hand": Contamination is not an Action card.
            for (const p of state.players) if (p.status === 'active' && near.includes(p.room) && !p.hand.some(c => !String(c).startsWith('contam#')) && !p.larva) { if (p.charId !== 'android') infected = true; infectLarva(state, p); }
            }
            if (!infected && discardedEgg && countAvailable(state, 'larva') > 0) { state.bag.push('larva'); log(state, 'Жетон личинки добавлен в мешок.', 'event'); }
            break;
        }
        case 'leavingShell': {
            const steps = [];
            for (const p of state.players) {
                if (p.status !== 'active') continue;
                if (p.larva) steps.push({ op: 'event.shell', player: p.id });
                else steps.push({ op: 'event.infect4', player: p.id });
            }
            next(state, ...steps);
            break;
        }
        case 'lifeSupport': for (const r of roomsWithIcons('green', 3)) placeMalfunction(state, r, 'событие'); break;
        case 'lurking':
            for (const it of Object.values(state.intruders)) if (!playersInRoom(state, it.room).length) { log(state, INTRUDER_NAMES[it.type] + ' прячется (в мешок).', 'event'); removeIntruder(state, it.uid, false); state.bag.push(it.type); }
            break;
        case 'malfunction': { const r = allRooms.find(r => !room(state, r).malfunction && roomCanMalfunction(state, r)); if (r) placeMalfunction(state, r, 'событие'); break; }
        case 'onTheHunt': break;
        case 'protectAndServe': {
            const q = Object.values(state.intruders).find(i => i.type === 'queen');
            if (q) spawnIntruder(state, 'drone', q.room);
            else { let k = 0; for (let i = 0; i < 2; i++) if (countAvailable(state, 'drone') > 0) { state.bag.push('drone'); k++; } log(state, 'В мешок добавлено дронов: ' + k + '.', 'event'); }
            break;
        }
        case 'scentOfPrey':
            for (const p of state.players) if (p.status === 'active' && !p.pod && (p.wounds.length || (p.dressed || []).length)) for (const c of corridorsOf(state, p.room)) placeNoise(state, c.id);
            break;
        case 'shortCircuit': for (const r of roomsWithIcons('yellow', 3)) placeMalfunction(state, r, 'событие'); break;
        case 'systemFailure': for (const r of roomsWithIcons('red', 3)) placeMalfunction(state, r, 'событие'); break;
        case 'queenAwakens': {
            let k = 0;
            if (!state.queenDead) { for (let i = 0; i < 3; i++) if (countAvailable(state, 'queen') > 0) { state.bag.push('queen'); k++; } log(state, 'В мешок добавлено жетонов Королевы: ' + k + '.', 'event'); }
            else { for (let i = 0; i < 2; i++) if (countAvailable(state, 'drone') > 0) { state.bag.push('drone'); k++; } log(state, 'В мешок добавлено дронов: ' + k + '.', 'event'); }
            break;
        }

    }
};
OPS['event.origHatch'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active' || !p.larva) return;
    const r = p.room;
    p.larva = false;
    killPlayer(state, p, 'событие «Созревание»');
    const crawler = spawnIntruder(state, 'crawler', r);
    log(state, crawler ? 'Из тела ' + pname(p) + ' вырывается Ползун.' : 'Личинка погибает, но Ползун не выставлен: миниатюры закончились.', 'death');
};
OPS['event.origInfect4'] = (state, step) => {
    const p = player(state, step.player);
    if (!p || p.status !== 'active') return;
    const handBefore = new Set(p.hand);
    drawCards(state, p, 4, true);
    const drawn = p.hand.filter(c => !handBefore.has(c));
    infectionProcedure(state, p, false, 'event');
    for (const c of drawn) if (p.hand.includes(c)) discardCard(state, p, c);
};
OPS['event.shell'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active') return;
    gainContamination(state, p, 1);
    for (const c of [...p.hand]) discardCard(state, p, c);
    p.deck = shuffle(state, [...p.deck, ...p.discard.splice(0)]);
    eclosionProcedure(state, p);
};
OPS['event.infect4'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active') return;
    drawCards(state, p, 4, true);
    infectionProcedure(state, p);
    for (const c of [...p.hand]) discardCard(state, p, c);
    log(state, pname(p) + ' сбрасывает руку.', 'minor');
};

export function startSelfDestruct(state) {
    if (state.selfDestruct > 0) return;
    if (state.players.some(p => p.status === 'hibernating')) { log(state, 'Самоуничтожение невозможно: есть персонажи в гибернации.', 'minor'); return; }
    state.selfDestruct = 1;
    fx(state, { type: 'siren' });
    log(state, '☢ ЗАПУЩЕНО САМОУНИЧТОЖЕНИЕ! Отсчёт: ' + state.selfDestruct + '/' + SELF_DESTRUCT_LENGTH + '.', 'death');
}
export function stopSelfDestruct(state) {
    if (state.selfDestruct <= 0) return false;
    if (state.selfDestruct >= 4) { log(state, 'Самоуничтожение в жёлтой зоне — остановить нельзя.', 'bad'); return false; }
    state.selfDestruct = 0;
    log(state, 'Самоуничтожение остановлено.', 'good');
    return true;
}

OPS['event.noise'] = (state, step) => {
    // The noise band is read from the card of the pack in play; DLC cards carry `noise: 'all'` too.
    const ev = eventById(state, step.id);
    if (!ev) return;
    // The original Carnomorph event sheet has no universal noise-roll band; only explicit card
    // effects and the later bag-development step can call for one.
    if (isOriginal(state) && state.enemySet === 'carnomorphs') return;
    // Two kinds of event end in an Encounter instead of a die — the printed card says «resolves
    // [Encounter] in turn order», not «makes a Noise roll»:
    //  * no Action cards in hand (Bulkheads Open, Damaging Fire, On the Hunt, System Failure);
    //  * a Room with Malfunction or Fire (Damage, Short Circuit).
    // Characters already in Combat (intruders present in room) do NOT resolve Encounters or Noise rolls.
    const encounters = [];
    const addEncounter = (p, encounter) => encounters.push(eventEncounterChain(state, p, encounter));
    if (ev.noise === 'noCards') {
        for (const p of turnOrder(state)) {
            if (p.status !== 'active' || p.pod) continue;
            if (inCombat(state, p)) continue;
            if (p.hand.some(c => !String(c).startsWith('contam#'))) continue;   // Contamination is not an Action card
            addEncounter(p, { op: 'encounter', room: p.room, player: p.id, reason: 'Событие «' + ev.name + '»: в руке нет карт действий' });
        }
    } else if (ev.noise === 'fireMalf') {
        for (const p of turnOrder(state)) {
            if (p.status !== 'active' || p.pod) continue;
            if (inCombat(state, p)) continue;
            const rs = room(state, p.room);
            if (!rs.fire && !rs.malfunction) continue;
            addEncounter(p, { op: 'encounter', room: p.room, player: p.id, noSurprise: false,
                reason: 'Событие «' + ev.name + '»: комната с поломкой или огнём' });
        }
    }
    if (encounters.length) { log(state, 'Броска нет — встреча.', 'noise'); next(state, ...encounters); return; }
    const steps = [];
    for (const p of turnOrder(state)) {
        if (p.status !== 'active' || p.pod) continue;
        const crowded = ev.noise === 'all' && playersInRoom(state, p.room).length >= 3;   // 7.8 overcrowding
        if (inCombat(state, p) || crowded) continue;
        if (ev.noise !== 'all') continue;   // everything else has been answered above, as Encounters
        const dev = p.items.find(i => ITEMS[i.item].perimeter && !i.broken && payableCards(p).length > 0);
        // Reactions that skip the roll: Risk Prevention (Field Data), Inconspicuous (Lab Rat), Perimeter device
        let chain = { op: 'noise.roll', player: p.id, room: p.room };
        if (dev) chain = { op: 'perimeter.ask', player: p.id, uid: dev.uid, then: chain };
        for (const c of p.hand.filter(c => ['fdRisk', 'inconspicuous'].includes((cardDef(state, c) || {}).effect))) chain = { op: 'risk.ask', player: p.id, card: c, then: chain };
        steps.push(chain);
    }
    // Laika on the main board rolls like a character; she counts as the player to the left of the Bounty Hunter
    for (const h of state.players) {
        if (!h.laika || h.laika === 'board' || h.status !== 'active') continue;
        const order = turnOrder(state);
        const left = order[(order.indexOf(h) + 1) % order.length] || h;
        if (intrudersIn(state, h.laika).length || playersInRoom(state, h.laika).length) continue;
        if (ev.noise === 'all') steps.push({ op: 'noise.roll', player: left.status === 'active' ? left.id : h.id, room: h.laika, laika: true });
    }
    if (steps.length) { log(state, 'Броски шума по событию.', 'noise'); next(state, ...steps); }
};
OPS['risk.ask'] = (state, step) => {
    const p = player(state, step.player);
    const name = (cardDef(state, step.card) || {}).name || 'реакцию';
    if (step.answer === 'yes' && p.hand.includes(step.card)) {
        discardCard(state, p, step.card);
        log(state, pname(p) + ' играет «' + name + '»: ' + (step.eventEncounter ? 'встречи нет.' : 'броска шума нет.'), 'good');
        return;
    }
    if (step.answer) { next(state, step.then); return; }
    if (!p.hand.includes(step.card)) { next(state, step.then); return; }
    ask(state, { kind: 'choice', reaction: true, player: p.id,
        title: 'Сыграть «' + name + '», чтобы ' + (step.eventEncounter ? 'не разыгрывать встречу?' : 'не бросать шум?'),
        options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] }, step);
};
OPS['perimeter.ask'] = (state, step) => {
    const p = player(state, step.player);
    const dev = p.items.find(i => i.uid === step.uid);
    if (!dev || dev.broken) { next(state, step.then); return; }
    if (step.answer === 'yes') {
        // Printed: discard 1 Action card — no charges are tracked on this device.
        if (!payableCards(p).length) { log(state, pname(p) + ': нет карт действий для охранного периметра.', 'minor'); next(state, step.then); return; }
        payCost(state, p, 1, undefined, 'Охранный периметр: сбросьте 1 карту действия');
        log(state, pname(p) + ': охранный периметр — ' + (step.eventEncounter ? 'встречи нет.' : 'броска шума нет.'), 'good');
        return;
    }
    if (step.answer) { next(state, step.then); return; }
    if (!payableCards(p).length) { next(state, step.then); return; }
    ask(state, { kind: 'choice', reaction: true, player: p.id, title: 'Охранный периметр: сбросить 1 карту действия, чтобы не бросать шум?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] }, step);
};
OPS['event.finish'] = (state, step) => {
    const ev = eventById(state, step.id);
    if (state.enemySet === 'chytrids' && ev) {
        if (ev.finish === 'remove') { (state.chyEventRemoved || (state.chyEventRemoved = [])).push(step.id); state.eventDeck.push(...state.eventDiscard.splice(0)); shuffle(state, state.eventDeck); }
        else state.eventDiscard.push(step.id);
        next(state, { op: 'bag.develop' }); return;
    }
    if (state.enemySet === 'voidseeders' && ev) {
        if (ev.finish === 'remove') {
            (state.voidEventRemoved || (state.voidEventRemoved = [])).push(step.id);
            state.eventDeck.push(...state.eventDiscard.splice(0)); shuffle(state, state.eventDeck);
        } else if (ev.finish === 'shuffleDiscard') {
            state.eventDeck.push(...state.eventDiscard.splice(0), step.id); shuffle(state, state.eventDeck);
        } else state.eventDiscard.push(step.id);
        return;
    }
    if (state.enemySet === 'carnomorphs' && ev) {
        if (ev.finish === 'remove') {
            (state.carnomorphEventRemoved || (state.carnomorphEventRemoved = [])).push(step.id);
            state.eventDeck.push(...state.eventDiscard.splice(0));
            shuffle(state, state.eventDeck);
            log(state, 'Карта события удалена, сброс замешан в колоду.', 'minor');
        } else if (ev.finish === 'self') {
            state.eventDeck.push(step.id);
            shuffle(state, state.eventDeck);
            log(state, 'Карта события замешана обратно в колоду.', 'minor');
        } else if (ev.finish === 'shuffle') {
            state.eventDeck.push(...state.eventDiscard.splice(0), step.id);
            shuffle(state, state.eventDeck);
            log(state, 'Карта события и сброс замешаны обратно в колоду.', 'minor');
        } else state.eventDiscard.push(step.id);
        next(state, { op: 'bag.develop' });
        return;
    }
    if (ev && String(step.id || '').startsWith('origEv')) {
        if (ev.finish === 'remove') {
            (state.origEventRemoved || (state.origEventRemoved = [])).push(step.id);
            state.eventDeck.push(...state.eventDiscard.splice(0));
            shuffle(state, state.eventDeck);
            log(state, 'Карта события удалена из игры, сброс замешан в колоду.', 'minor');
        } else if (ev.finish === 'self') {
            state.eventDeck.push(step.id);
            shuffle(state, state.eventDeck);
            log(state, 'Карта события замешана обратно в колоду.', 'minor');
        } else {
            state.eventDiscard.push(step.id);
        }
        next(state, { op: 'bag.develop' });
        return;
    }
    if (ev && ev.reshuffle) { state.eventDeck.push(...state.eventDiscard.splice(0), step.id); shuffle(state, state.eventDeck); log(state, 'Колода событий перемешана.', 'minor'); }
    else if (step.id) state.eventDiscard.push(step.id);
    next(state, { op: 'bag.develop' });
};

// ---------------------------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------------------------
OPS['phase.cleanup'] = (state) => {
    // Original Turrets shoot before the Event Phase, so entries made by the Event card or Hive
    // Development are already too late for this round's Fire Damage and expire at turn cleanup.
    if (isOriginal(state)) state.turretEntries = [];
    state.phase = 'cleanup';
    log(state, '— Фаза уборки —', 'phase');
    const n = state.players.length;
    { const order = turnOrder(state); for (let k = 1; k <= n; k++) { const q = order[k % n]; if (q.status === 'active') { state.firstPlayer = q.id; break; } } }
    log(state, 'Жетон первого игрока → ' + pname(state.players[state.firstPlayer]) + '.', 'info');
    // Original rules draw at the START of the next Player Phase (originalDrawPhase), not here.
    if (!isOriginal(state)) for (const p of state.players) {
        if (p.status !== 'active') continue;
        let limit = drawLimit(p);
        if (isReduxCarnomorphs(state) && p.mutationCard === 'adaptation') limit++;
        if (tileOf(state, p.room) === 'cafeteria' && !room(state, p.room).malfunction && !inCombat(state, p)) limit++;
        const need = Math.max(0, limit - p.hand.length);
        if (need) drawCards(state, p, need);
    }
    // Carnomorphs and Voidseeders advance time in their own phase-start handlers; the Original base
    // (and Chytrids under it) advance it at the start of the Intruder Phase.
    if (!isOriginal(state) && state.enemySet !== 'carnomorphs' && state.enemySet !== 'voidseeders') {
        state.time--;
        log(state, '⏱ Время: ' + state.time + (state.time <= HIBERNATION_TIME ? ' (гибернация доступна)' : '') + '.', 'info');
        if (state.selfDestruct > 0) {
            state.selfDestruct++;
            log(state, '☢ Самоуничтожение: ' + state.selfDestruct + '/' + SELF_DESTRUCT_LENGTH + '.', 'death');
            if (state.selfDestruct === 4 && !state.podsUnlocked) { state.podsUnlocked = true; for (const pod of state.pods) pod.locked = false; log(state, 'Жёлтая зона: капсулы разблокированы, отсчёт не остановить.', 'event'); }
            if (state.selfDestruct >= SELF_DESTRUCT_LENGTH) { destroyShip(state, 'самоуничтожение'); return; }
        }
    }
    if (state.time <= 0) { log(state, 'Время вышло — корабль уходит в гиперпространство.', 'event'); next(state, { op: 'game.end' }); return; }
    if (!state.players.some(p => p.status === 'active')) {
        log(state, 'На борту не осталось активных персонажей.', 'event');
        if (state.selfDestruct > 0) { destroyShip(state, 'самоуничтожение без экипажа'); return; }
        state.time = 0;
        next(state, { op: 'game.end' }); return;
    }
    state.round++;
    next(state, { op: 'phase.player' });
};
