import { removeCarnomorphMutation } from './carnomorphs.mjs';
import { isAdultEquivalent, findGear, REVOLVER_KEYS } from './core.mjs';
// actions2.mjs — action-card effects of the expansion characters (Pilot, Hacker, Scientist, Medic,
// Janitor, CEO, Lab Rat, Sentry, Android, Convict, Psychologist, Bounty Hunter, Captain) and the
// uses of their starting items. Shares helpers with actions.mjs.

import { OPS, ask, next, log, player, pname, intrudersIn, playersInRoom, room, roomName, tileOf, restoreHealth, removeFire,
    removeMalfunction, placeMalfunction, drawCards, discardCard, isContam, payCost, placeNoise, corridorsOf, secretTile,
    payableCards, gainContamination, gainWound, removeWound, woundChoiceOptions, applyWoundChoice, loseHealth, intruderLabel, HEAVY_NAMES, computerHere, breakWeapon, cardDef, removeSlime, recordTurretEntry,
    isInfected, removeCardFromGame, infectLarva } from './core.mjs';
import { ITEMS, dropLocked, canLoadWith, hasOpenQuest, connectedTo, COMPUTER_CARDS, COORDINATE_CARDS, DESTINATION_NAMES, WOUNDS } from '../data/cards.mjs';
import { EVENT_CARD_BY_ID } from '../data/deck-cards.mjs';
import { eventTextFor } from '../data/event-text.mjs';
import { ROOM_TILES } from '../ship.mjs';
import { repelIntruder } from './intruders.mjs';
import { dealHits, applyHitsNoRoll, canFire, availableAmmo, spendAmmo } from './combat.mjs';
import { drawItem, giveItem, roomActionAvailable, objName } from './rooms.mjs';
import { choice, doorOptions, repairOptions } from './actions.mjs';
import { publishExploreNotice } from './movement.mjs';
import { startSelfDestruct, stopSelfDestruct } from './events.mjs';
import { shuffle } from '../rng.mjs';

const BACK = { op: 'turn.choose' };
const compHere = (state, p) => computerHere(state, p);
const noMalf = (state, p) => !room(state, p.room).malfunction;
const others = (state, p, roomId) => state.players.filter(o => o.id !== p.id && o.status === 'active' && o.room === roomId && !o.pod);
const neighbours = (state, roomId) => state.ship.rooms[roomId].exits.map(e => e.to);
const unexploredOpts = state => Object.keys(state.ship.rooms).filter(r => !room(state, r).explored).map(r => ({ id: 'peek:' + r, label: 'Посмотреть тайл комнаты ' + r }));
const markers = (p, key) => p.items.find(i => i.item === key) || (p.quests || []).find(q => q.item === key);

/** Shared "peek:xxx" resolver — reveals the tile to the player only. */
function peek(state, p, roomId, then) {
    p.knownTiles = p.knownTiles || {}; p.knownTiles[roomId] = secretTile(state, roomId);
    ask(state, { kind: 'info', player: p.id, title: 'Только вы это видите', text: 'Комната ' + roomId + ': ' + ROOM_TILES[secretTile(state, roomId)].name }, { op: 'noop', then: then || BACK });
}
function useRoomOpt(state, p, opts, label = 'Использовать комнату', extra = {}) {
    const ra = roomActionAvailable(state, p, extra);
    if (ra.ok) opts.push({ id: 'room', label: label + ': ' + ROOM_TILES[tileOf(state, extra.room || p.room)].name });
    return ra.ok;
}
/** Room action that ignores the malfunction rule (Connection, Short temper, It should work). */
function useRoomIgnoringMalf(state, p, then) {
    const tile = tileOf(state, p.room); if (!tile) { next(state, then); return; }
    const rs = room(state, p.room); const had = rs.malfunction; rs.malfunction = false;
    const ra = roomActionAvailable(state, p); rs.malfunction = had;
    if (!ra.ok) { log(state, 'Комнату использовать нельзя: ' + ra.reason, 'minor'); next(state, then); return; }
    next(state, { op: 'room.action', player: p.id, then });
}

// ---------------------------------------------------------------------------------------------
// Pilot
// ---------------------------------------------------------------------------------------------
OPS['card.determination'] = (state, step) => {
    const p = player(state, step.player);
    const rs = room(state, p.room);
    if (rs.malfunction || rs.fire) { log(state, 'В комнате поломка или огонь — карта потрачена впустую.', 'minor'); next(state, BACK); return; }
    drawCards(state, p, 2);
    ask(state, { kind: 'cards', player: p.id, title: 'Сбросьте 1 карту', cards: [...p.hand], min: 1, max: 1 }, { op: 'card.discardPicked', player: p.id, then: BACK });
};
OPS['card.knowledgeOfShip'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (!compHere(state, p)) useRoomOpt(state, p, opts);
    // Printed: "Open or Close 1 Door" (no "any Corridor on the Ship" like Computer Skills) — local doors only.
    opts.push(...doorOptions(state, p.room), ...unexploredOpts(state));
    choice(state, p, 'Знание корабля', opts, 'card.generic.pick');
};
OPS['card.generic.pick'] = (state, step) => {
    const p = player(state, step.player); const a = step.answer;
    if (a === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    if (a.startsWith('peek:')) { peek(state, p, a.slice(5)); return; }
    if (a === 'comp') { next(state, { op: 'computer.start', player: p.id, then: BACK }); return; }
    OPS['card.repairPick'](state, step);
};
OPS['card.piloting'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    const tile = tileOf(state, p.room);
    if ((tile === 'cockpit' || compHere(state, p)) && noMalf(state, p)) useRoomOpt(state, p, opts);
    if (compHere(state, p) && noMalf(state, p)) opts.push({ id: 'coords', label: 'Тайно посмотреть координаты' });
    choice(state, p, 'Пилотирование', opts, 'card.piloting.pick');
};
OPS['card.piloting.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    p.knownCoords = state.secret.coordinates;
    const c = COORDINATE_CARDS.find(x => x.id === state.secret.coordinates);
    ask(state, { kind: 'info', player: p.id, title: 'Координаты (только вы это видите)', text: ['A', 'B', 'C', 'D'].map(k => k + ': ' + DESTINATION_NAMES[c[k]]).join('\n') + '\nПункт назначения: ' + state.destination }, { op: 'noop', then: BACK });
};

// ---------------------------------------------------------------------------------------------
// Hacker
// ---------------------------------------------------------------------------------------------
OPS['card.masterPlan'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (compHere(state, p) && noMalf(state, p) && state.computerCard) opts.push({ id: 'two', label: 'Два действия компьютера' });
    opts.push(...unexploredOpts(state));
    choice(state, p, 'Генеральный план', opts, 'card.masterPlan.pick');
};
OPS['card.masterPlan.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'two') { state.noLockdownMalf = 2; next(state, { op: 'computer.start', player: p.id, then: { op: 'computer.start', player: p.id, then: { op: 'card.masterPlan.end' } } }); return; }
    peek(state, p, step.answer.slice(5));
};
OPS['card.masterPlan.end'] = (state) => { state.noLockdownMalf = 0; next(state, BACK); };
OPS['card.neuralink'] = (state, step) => {
    const p = player(state, step.player);
    if (!state.computerCard) { log(state, 'Нет карты компьютера.', 'minor'); next(state, BACK); return; }
    next(state, { op: 'computer.start', player: p.id, keepAsk: true, then: BACK });
};
OPS['card.override'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (compHere(state, p) && noMalf(state, p)) for (const id of Object.keys(COMPUTER_CARDS)) opts.push({ id: 'set:' + id, label: 'Сделать текущей: «' + COMPUTER_CARDS[id].name + '»', desc: COMPUTER_CARDS[id].text });
    if (compHere(state, p) && !noMalf(state, p)) opts.push({ id: 'malf', label: 'Убрать поломку в комнате' });
    choice(state, p, 'Переопределение', opts, 'card.override.pick');
};
OPS['card.override.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'malf') { removeMalfunction(state, p.room); next(state, BACK); return; }
    const id = step.answer.slice(4);
    const all = [...state.computerDeck, ...state.computerDiscard, state.computerCard].filter(Boolean);
    const idx = all.indexOf(id); if (idx >= 0) all.splice(idx, 1);
    state.computerDeck = shuffle(state, all); state.computerDiscard = []; state.computerCard = id;
    log(state, pname(p) + ' переопределяет компьютер: «' + COMPUTER_CARDS[id].name + '».', 'action');
    next(state, BACK);
};
OPS['card.recharge'] = (state, step) => {
    const p = player(state, step.player);
    const g = p.items.find(i => i.item === 'smartGun');
    if (!g) { log(state, 'Умного пистолета нет.', 'minor'); next(state, BACK); return; }
    g.ammo = Math.min(ITEMS.smartGun.weapon.max, g.ammo + 2);
    log(state, 'Умный пистолет заряжен: ' + g.ammo + '/' + ITEMS.smartGun.weapon.max + '.', 'good');
    next(state, BACK);
};

// ---------------------------------------------------------------------------------------------
// Scientist
// ---------------------------------------------------------------------------------------------
const otherCompRooms = (state, p, onlyExplored) => Object.keys(state.ship.rooms).filter(r => r !== p.room && (!onlyExplored || room(state, r).explored) && tileOf(state, r) && ROOM_TILES[tileOf(state, r)].computer);
OPS['card.connection'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (compHere(state, p)) opts.push({ id: 'room', label: 'Использовать комнату (даже с поломкой)' });
    if (compHere(state, p) && noMalf(state, p)) for (const r of otherCompRooms(state, p, true)) opts.push({ id: 'malf:' + r, label: (room(state, r).malfunction ? 'Убрать' : 'Поставить') + ' поломку: ' + roomName(state, r) });
    choice(state, p, 'Соединение', opts, 'card.connection.pick');
};
OPS['card.connection.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'room') { useRoomIgnoringMalf(state, p, BACK); return; }
    const r = step.answer.slice(5);
    if (room(state, r).malfunction) removeMalfunction(state, r); else placeMalfunction(state, r, 'учёный');
    next(state, BACK);
};
OPS['card.intranet'] = (state, step) => {
    const p = player(state, step.player);
    if (!compHere(state, p) || !noMalf(state, p)) { log(state, 'Нужна комната с компьютером без поломки.', 'minor'); next(state, BACK); return; }
    const opts = [];
    for (const r of otherCompRooms(state, p, true)) { const ra = roomActionAvailable(state, p, { room: r }); if (ra.ok) opts.push({ id: r, label: roomName(state, r) }); }
    choice(state, p, 'Интранет: какую комнату использовать?', opts, 'card.intranet.pick');
};
OPS['card.intranet.pick'] = (state, step) => { next(state, { op: 'room.action', player: step.player, room: step.answer, tile: tileOf(state, step.answer), then: BACK }); };
OPS['card.riskAssessment'] = (state, step) => {
    const p = player(state, step.player);
    if (!compHere(state, p) || !noMalf(state, p)) { log(state, 'Нужна комната с компьютером без поломки.', 'minor'); next(state, BACK); return; }
    if (!state.eventDeck.length) state.eventDeck = shuffle(state, state.eventDiscard.splice(0));
    const id = state.eventDeck[0];
    // Any deck in the box: the top card of an original table, of a DLC pack and of the Redux
    // Carnomorph pack is named and described by its own printing, never by the Redux base card.
    const ev = EVENT_CARD_BY_ID[id];
    const desc = ev ? '«' + ev.name + '» — ' + eventTextFor(ev) : id;
    ask(state, { kind: 'choice', player: p.id, title: 'Верхняя карта событий (только вы это видите)', text: desc,
        options: [{ id: 'top', label: 'Оставить сверху', desc }, { id: 'bottom', label: 'Положить вниз', desc }] }, { op: 'card.riskAssessment.pick', player: p.id });
};
OPS['card.riskAssessment.pick'] = (state, step) => {
    if (step.answer === 'bottom') state.eventDeck.push(state.eventDeck.shift());
    log(state, pname(player(state, step.player)) + ' оценивает риски.', 'minor');
    next(state, BACK);
};

// ---------------------------------------------------------------------------------------------
// Medic
// ---------------------------------------------------------------------------------------------
const greenHere = (state, p) => { const t = tileOf(state, p.room); return !!(t && ROOM_TILES[t].items.includes('green')); };
OPS['card.fieldSurgery'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const o of [p, ...others(state, p, p.room)]) opts.push(...woundChoiceOptions(state, o, o.id + ':', ' — ' + pname(o)));
    choice(state, p, 'Полевая хирургия: какую травму убрать?', opts, 'card.fieldSurgery.pick');
};
OPS['card.fieldSurgery.pick'] = (state, step) => {
    const a = String(step.answer); const i = a.indexOf(':'); const t = player(state, Number(a.slice(0, i)));
    const medic = player(state, step.player);
    applyWoundChoice(state, t, a.slice(i + 1));
    // Medic «Альтруист» (printed): dressing or healing another Character's wounds draws 1 card.
    if (medic.charId === 'medic' && t.id !== medic.id) {
        drawCards(state, medic, 1);
        log(state, '⚕ «Альтруист»: ' + pname(medic) + ' помогает ' + pname(t) + ' и берёт 1 карту действия.', 'good');
    }
    const opts = [{ id: 'contam', label: 'Получить заражение' }];
    if (t.hand.length) opts.push({ id: 'discard', label: 'Сбросить 1 карту' });
    ask(state, { kind: 'choice', player: t.id, title: 'Полевая хирургия: плата', options: opts }, { op: 'card.fieldSurgery.pay', player: t.id });
};
OPS['card.fieldSurgery.pay'] = (state, step) => {
    const t = player(state, step.player);
    if (step.answer === 'contam') { gainContamination(state, t, 1); next(state, BACK); return; }
    ask(state, { kind: 'cards', player: t.id, title: 'Сбросьте 1 карту', cards: [...t.hand], min: 1, max: 1 }, { op: 'card.discardPicked', player: t.id, then: BACK });
};
OPS['card.firstAid'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [{ id: 'heal', label: 'Восстановить 2 здоровья' }];
    if (greenHere(state, p) && noMalf(state, p)) opts.push({ id: 'item', label: 'Взять 1 зелёный предмет' });
    choice(state, p, 'Первая помощь', opts, 'card.firstAid.pick');
};
OPS['card.firstAid.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'heal') { restoreHealth(state, p, 2); next(state, BACK); return; }
    const key = drawItem(state, 'green');
    if (!key) { next(state, BACK); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Найдено: «' + ITEMS[key].name + '»', text: ITEMS[key].text, options: [{ id: 'keep', label: 'Оставить' }, { id: 'drop', label: 'Сбросить' }] }, { op: 'card.keepOrDrop', player: p.id, key });
};
OPS['card.keepOrDrop'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'keep') giveItem(state, p, step.key); else (state.itemDiscard[ITEMS[step.key].deck] = state.itemDiscard[ITEMS[step.key].deck] || []).push(step.key);
    next(state, BACK);
};
OPS['card.neurotoxicGas'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Нейротоксин: какой зелёный предмет сбросить?', p.items.filter(i => ITEMS[i.item].deck === 'green').map(i => ({ id: i.uid, item: i.item, label: ITEMS[i.item].name })), 'card.neurotoxicGas.pick');
};
OPS['card.neurotoxicGas.pick'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.answer);
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard.green = state.itemDiscard.green || []).push(inst.item); }
    const comp = others(state, p, p.room).map(o => ({ id: String(o.id), label: 'Взять с собой: ' + pname(o) }));
    const go = { op: 'move.start', player: p.id, noAttacks: true, then: { op: 'card.neurotoxicGas.after', player: p.id, from: p.room } };
    if (comp.length) { ask(state, { kind: 'choice', player: p.id, title: 'Кого взять с собой?', options: [{ id: 'none', label: 'Никого' }, ...comp] }, { op: 'card.neurotoxicGas.go', player: p.id, go }); return; }
    next(state, go);
};
OPS['card.neurotoxicGas.go'] = (state, step) => { next(state, { ...step.go, companion: step.answer === 'none' ? undefined : Number(step.answer) }); };
OPS['card.neurotoxicGas.after'] = (state, step) => {
    // Printed: "Any other Character still in the Room discards 1 [Action card] if possible."
    // Contamination is not an Action card, and the owner picks which card goes.
    const p = player(state, step.player);
    const steps = others(state, p, step.from).filter(o => payableCards(o).length)
        .map(o => ({ op: 'card.neurotoxicGas.payOne', player: o.id }));
    next(state, ...steps, BACK);
};
OPS['card.neurotoxicGas.payOne'] = (state, step) => {
    const o = player(state, step.player);
    if (!o || o.status !== 'active' || !payableCards(o).length) return;
    payCost(state, o, 1, undefined, 'Нейротоксин: сбросьте 1 карту действия');
};
OPS['card.synthesizedDrugs'] = (state, step) => {
    const p = player(state, step.player);
    const rs = room(state, p.room);
    if (!greenHere(state, p) || rs.malfunction || rs.fire) { log(state, 'Нужна комната с зелёным значком без поломки и огня.', 'minor'); next(state, BACK); return; }
    choice(state, p, 'Стимуляторы: кому?', [p, ...others(state, p, p.room)].map(o => ({ id: String(o.id), label: pname(o) + ' (карт: ' + o.hand.length + (o.passed ? ', спасовал' : '') + ')' })), 'card.synthesizedDrugs.pick');
};
OPS['card.synthesizedDrugs.pick'] = (state, step) => {
    const t = player(state, Number(step.answer));
    const n = Math.max(0, Math.min(2, 3 - t.hand.length));
    if (n) drawCards(state, t, n);
    if (t.passed) { t.passed = false; log(state, pname(t) + ' снова в игре!', 'good'); }
    next(state, BACK);
};

// ---------------------------------------------------------------------------------------------
// Janitor
// ---------------------------------------------------------------------------------------------
OPS['card.cleanUp'] = (state, step) => {
    const p = player(state, step.player); const rs = room(state, p.room);
    const opts = [];
    if (rs.malfunction) opts.push({ id: 'malf', label: 'Убрать поломку' });
    if (rs.fire) opts.push({ id: 'fire', label: 'Убрать огонь' });
    choice(state, p, 'Уборка', opts, 'card.cleanUp.pick');
};
OPS['card.cleanUp.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'malf') removeMalfunction(state, p.room); else removeFire(state, p.room);
    next(state, BACK);
};
OPS['card.emergencyKey'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (state.ship.rooms[p.room].tech) opts.push({ id: 'tech', label: 'Перейти по тех. коридорам' });
    // Printed: "Open or Close 1 Door" — a door of the room you are in.
    opts.push(...doorOptions(state, p.room));
    choice(state, p, 'Аварийный ключ', opts, 'card.emergencyKey.pick');
};
OPS['card.emergencyKey.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'tech') { const rooms = Object.keys(state.ship.rooms).filter(r => state.ship.rooms[r].tech && r !== p.room); ask(state, { kind: 'room', player: p.id, title: 'Куда?', rooms }, { op: 'card.techDest', player: p.id }); return; }
    OPS['card.repairPick'](state, step);
};
OPS['card.techDest'] = (state, step) => { next(state, { op: 'move.direct', player: step.player, dest: step.answer, then: BACK }); };
OPS['card.itShouldWork'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const w of p.items.filter(i => ITEMS[i.item].weapon && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'itShouldWork'))) opts.push({ id: 'load:' + w.uid, label: 'Зарядить: ' + ITEMS[w.item].name + ' (' + w.ammo + '/' + ITEMS[w.item].weapon.max + ')' });
    for (const w of p.items.filter(i => i.broken)) opts.push({ id: 'fix:' + w.uid, label: 'Починить: ' + ITEMS[w.item].name });
    if (tileOf(state, p.room) && payableCards(p).length) opts.push({ id: 'room', label: 'Сбросить 1 карту: использовать комнату (даже с поломкой)' });
    choice(state, p, 'Должно работать', opts, 'card.itShouldWork.pick');
};
OPS['card.itShouldWork.pick'] = (state, step) => {
    const p = player(state, step.player); const a = step.answer;
    if (a === 'room') { payCost(state, p, 1, { op: 'card.roomIgnoringMalf', player: p.id }, 'Должно работать: оплата'); return; }
    const w = p.items.find(i => i.uid === a.slice(a.indexOf(':') + 1));
    if (w && a.startsWith('load:')) { w.ammo++; log(state, '«' + ITEMS[w.item].name + '» заряжено: ' + w.ammo + '.', 'good'); }
    if (w && a.startsWith('fix:')) { w.broken = false; if (ITEMS[w.item].hatchet) delete w.charge; log(state, '«' + ITEMS[w.item].name + '» починено.', 'good'); }
    next(state, BACK);
};
OPS['card.roomIgnoringMalf'] = (state, step) => useRoomIgnoringMalf(state, player(state, step.player), BACK);
OPS['card.maintenancePlan'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (compHere(state, p) && noMalf(state, p) && payableCards(p).length) for (const r of Object.keys(state.ship.rooms)) { const t = tileOf(state, r); if (t && ROOM_TILES[t].items.includes('yellow') && room(state, r).malfunction) opts.push({ id: 'malf:' + r, label: 'Сбросить 1 карту: убрать поломку в ' + roomName(state, r) }); }
    opts.push(...unexploredOpts(state));
    choice(state, p, 'План обслуживания', opts, 'card.maintenancePlan.pick');
};
OPS['card.maintenancePlan.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer.startsWith('peek:')) { peek(state, p, step.answer.slice(5)); return; }
    payCost(state, p, 1, { op: 'card.removeMalfAt', player: p.id, room: step.answer.slice(5) }, 'План обслуживания: оплата');
};
OPS['card.removeMalfAt'] = (state, step) => { removeMalfunction(state, step.room); next(state, BACK); };

// ---------------------------------------------------------------------------------------------
// CEO (robot markers) / Captain / Psychologist "command" family
// ---------------------------------------------------------------------------------------------
OPS['card.backupBattery'] = (state, step) => {
    const p = player(state, step.player); const r = markers(p, 'robot');
    if (r) { r.charge = ITEMS.robot.markers; log(state, 'Робот полностью заряжен (' + r.charge + ').', 'good'); }
    next(state, BACK);
};
OPS['card.protect'] = (state, step) => { next(state, { op: 'move.start', player: step.player, noAttacks: true, then: BACK }); };
OPS['card.roboticPunch'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Удар робота: цель', intrudersIn(state, p.room).map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'card.roboticPunch.target');
};
OPS['card.roboticPunch.target'] = (state, step) => {
    const p = player(state, step.player); const r = markers(p, 'robot'); const charge = r ? (r.charge ?? ITEMS.robot.markers) : 0;
    // The Robot icon's own marker was already spent on play; these are the additional ones.
    const opts = []; for (let k = 0; k <= charge; k++) opts.push({ id: String(k), label: 'Потратить ещё ' + k + ' жетонов (' + (1 + k) + ' ранений)' });
    ask(state, { kind: 'choice', player: p.id, title: 'Сколько жетонов энергии потратить?', options: opts }, { op: 'card.roboticPunch.hit', player: p.id, target: step.answer });
};
OPS['card.roboticPunch.hit'] = (state, step) => {
    const p = player(state, step.player); const r = markers(p, 'robot'); const k = Number(step.answer);
    if (r) r.charge = (r.charge ?? ITEMS.robot.markers) - k;
    const it = state.intruders[step.target];
    if (it) { log(state, '🤖 Робот бьёт ' + intruderLabel(state, it) + ' (' + (1 + k) + ' ран.).', 'combat'); dealHits(state, p, it, 1 + k, 0, { noRetaliation: true }); }
    next(state, BACK);
};
OPS['card.command'] = (state, step) => {
    const p = player(state, step.player);
    // Intercom (printed): Authority may be used on a Character in any Room of the Nemesis.
    // Oculobe Drone (printed): a Character with a Connection token may be reached anywhere too.
    const everywhere = hasOpenQuest(p, 'intercom');
    const near = step.effectOnlyRoom && !everywhere ? [p.room] : everywhere ? Object.keys(state.ship.rooms) : [p.room, ...neighbours(state, p.room)];
    const opts = [];
    for (const r of near) for (const o of others(state, p, r)) {
        opts.push({ id: String(o.id), label: pname(o) + ' — ' + roomName(state, r) });
    }
    if (hasOpenQuest(p, 'oculobe')) for (const o of state.players) {
        if (o.id === p.id || o.status !== 'active' || !connectedTo(p, o)) continue;
        if (opts.some(x => x.id === String(o.id))) continue;
        opts.push({ id: String(o.id), label: pname(o) + ' — ' + roomName(state, o.room) + ' (жетон связи)' });
    }
    choice(state, p, 'Приказ: кому?', opts, 'card.command.who', { draw: !['wouldYouKindly', 'authority'].includes(step.effect), follow: step.effect === 'wouldYouKindly' });
};
OPS['card.command.who'] = (state, step) => {
    const p = player(state, step.player); const t = player(state, Number(step.answer));
    if (step.draw !== false) drawCards(state, t, 1);
    const opts = [];
    if (!intrudersIn(state, t.room).length) opts.push({ id: 'move', label: 'Переместиться' });
    if (intrudersIn(state, t.room).length && t.items.some(i => canFire(t, i))) opts.push({ id: 'shoot', label: 'Стрелять' });
    if (!opts.length) { log(state, pname(t) + ' не может выполнить приказ.', 'minor'); next(state, BACK); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Что делает ' + pname(t) + '?', options: opts }, { op: 'card.command.do', player: p.id, target: t.id, follow: step.follow });
};
OPS['card.command.do'] = (state, step) => {
    const t = player(state, step.target);
    // Would You Kindly? (printed): "If you made the Move, you may Move with them after they Noise roll."
    const after = step.answer === 'move' && step.follow ? { op: 'card.command.follow', player: step.player, target: t.id, from: t.room } : BACK;
    if (step.answer === 'move') next(state, { op: 'move.start', player: t.id, then: after });
    else next(state, { op: 'shoot.start', player: t.id, then: BACK });
};
OPS['card.command.follow'] = (state, step) => {
    const p = player(state, step.player); const t = player(state, step.target);
    if (step.answer === undefined) {
        if (p.status !== 'active' || t.status !== 'active' || t.pod || t.room === step.from || t.room === p.room) { next(state, BACK); return; }
        ask(state, { kind: 'choice', player: p.id, title: '«Будьте так любезны»: переместиться вместе с ' + pname(t) + ' в ' + roomName(state, t.room) + '?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] }, { ...step });
        return;
    }
    if (step.answer !== 'yes' || t.room === p.room) { next(state, BACK); return; }
    // Moving together: the Noise roll was already made by the commanded Character.
    next(state, { op: 'move.direct', player: p.id, dest: t.room, noNoise: true, then: BACK });
};
// Authority (printed): like Command, but the chosen Character does not draw a card.
OPS['card.authority'] = (state, step) => OPS['card.command'](state, { ...step, effect: 'authority' });
OPS['card.wouldYouKindly'] = (state, step) => OPS['card.command'](state, { ...step, effectOnlyRoom: true, effect: 'wouldYouKindly' });
OPS['card.fanning'] = (state, step) => {
    const p = player(state, step.player); const g = findGear(p, REVOLVER_KEYS);
    if (!g || g.broken || availableAmmo(p, g) <= 0) { log(state, 'Револьвер пуст.', 'minor'); next(state, BACK); return; }
    const targets = intrudersIn(state, p.room);
    if (!targets.length) { next(state, BACK); return; }
    const opts = []; for (let k = 1; k <= availableAmmo(p, g); k++) opts.push({ id: String(k), label: k + ' патрон(ов) — ' + k + ' ранений' });
    ask(state, { kind: 'choice', player: p.id, title: 'Веер: сколько патронов потратить?', options: opts }, { op: 'card.fanning.n', player: p.id, uid: g.uid });
};
OPS['card.fanning.n'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Веер: цель', intrudersIn(state, p.room).map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'card.fanning.hit', { n: Number(step.answer), uid: step.uid });
};
OPS['card.fanning.hit'] = (state, step) => {
    const p = player(state, step.player); const g = p.items.find(i => i.uid === step.uid); const it = state.intruders[step.answer];
    if (g) spendAmmo(p, g, step.n);
    if (it) { log(state, '🔫 Веер: ' + step.n + ' выстрелов в ' + intruderLabel(state, it) + '.', 'combat'); dealHits(state, p, it, step.n, 0, { noRetaliation: true }); }
    next(state, BACK);
};
OPS['card.motivation'] = (state, step) => {
    const p = player(state, step.player);
    // Intercom (printed): Motivation may be used on a Character in any Room of the Nemesis.
    const everywhere = hasOpenQuest(p, 'intercom') || hasOpenQuest(p, 'origIntercom');
    const rooms = new Set(everywhere ? Object.keys(state.ship.rooms) : [p.room, ...neighbours(state, p.room)]);
    for (const o of state.players) if (o.status === 'active' && rooms.has(o.room) && o.hand.length < 7) drawCards(state, o, 1);
    next(state, BACK);
};
OPS['card.reload'] = (state, step) => {
    const p = player(state, step.player); const g = findGear(p, REVOLVER_KEYS);
    if (!g) { log(state, 'Револьвера нет.', 'minor'); next(state, BACK); return; }
    const max = ITEMS[g.item].weapon.max;
    g.ammo = Math.min(max, g.ammo + 1); log(state, 'Шестизарядник: ' + g.ammo + '/' + max + '.', 'good');
    if (g.ammo < max && payableCards(p).length) { ask(state, { kind: 'choice', player: p.id, title: 'Сбросить ещё 1 карту, чтобы зарядить ещё 1 патрон?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] }, { op: 'card.reload.more', player: p.id, uid: g.uid }); return; }
    next(state, BACK);
};
OPS['card.reload.more'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'yes') { payCost(state, p, 1, { op: 'card.reload.add', player: p.id, uid: step.uid }, 'Перезарядка: оплата'); return; }
    next(state, BACK);
};
OPS['card.reload.add'] = (state, step) => { const p = player(state, step.player); const g = p.items.find(i => i.uid === step.uid); if (g) g.ammo++; next(state, BACK); };

// ---------------------------------------------------------------------------------------------
// Lab Rat
// ---------------------------------------------------------------------------------------------
OPS['card.feelOfDark'] = (state, step) => { next(state, { op: 'move.start', player: step.player, preventOne: true, noNoise: true, then: BACK }); };   // extra discard is charged centrally
OPS['card.sensitiveHearing'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (state.ship.techNoise) opts.push({ id: 'rm:tech', label: 'Убрать шум: тех. коридоры' });
    for (const c of Object.values(state.ship.corridors)) opts.push(c.noise ? { id: 'rm:' + c.id, label: 'Убрать шум: коридор ' + c.id } : { id: 'add:' + c.id, label: 'Положить шум: коридор ' + c.id });
    choice(state, p, 'Острый слух', opts, 'card.sensitiveHearing.pick');
};
OPS['card.sensitiveHearing.pick'] = (state, step) => {
    const a = step.answer;
    if (a === 'rm:tech') state.ship.techNoise = false;
    else if (a.startsWith('rm:')) { state.ship.corridors[a.slice(3)].noise = false; log(state, 'Шум убран из коридора ' + a.slice(3) + '.', 'good'); }
    else placeNoise(state, a.slice(4));
    next(state, BACK);
};
OPS['card.shriek'] = (state, step) => {
    const p = player(state, step.player);
    const adults = intrudersIn(state, p.room).filter(i => isAdultEquivalent(state, i));
    if (!adults.length) { log(state, 'Взрослых чужих нет.', 'minor'); next(state, BACK); return; }
    if (adults.length === 1) { OPS['card.shriek.pick'](state, { ...step, answer: adults[0].uid }); return; }
    choice(state, p, 'Визг: кого отогнать?', adults.map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'card.shriek.pick');
};
OPS['card.shriek.pick'] = (state, step) => {
    const p = player(state, step.player); const a = state.intruders[step.answer];
    if (!a) { next(state, BACK); return; }
    gainContamination(state, p, 1);
    repelIntruder(state, a);
    next(state, BACK);
};
OPS['card.weirdMetabolism'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (p.hand.some(isContam)) opts.push({ id: 'contam', label: 'Сбросить 1 заражение: взять 2 карты' });
    room(state, p.room).objects.forEach((o, i) => opts.push({ id: 'eat:' + i, label: 'Уничтожить объект «' + HEAVY_NAMES[o.type] + '»: лечение' }));
    choice(state, p, 'Странный метаболизм', opts, 'card.weirdMetabolism.pick');
};
OPS['card.weirdMetabolism.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'contam') { const c = p.hand.find(isContam); discardCard(state, p, c); drawCards(state, p, 2); next(state, BACK); return; }
    const rs = room(state, p.room); const idx = Number(step.answer.slice(4)); const o = rs.objects[idx];
    if (o) { rs.objects.splice(idx, 1); log(state, pname(p) + ' поглощает объект «' + HEAVY_NAMES[o.type] + '».', 'action'); }
    restoreHealth(state, p, 2);
    // Printed: "(Noise roll if used on the Nest)".
    const after = tileOf(state, p.room) === 'nest' ? [{ op: 'noise.roll', player: p.id, room: p.room }, BACK] : [BACK];
    if (woundChoiceOptions(state, p).length) { ask(state, { kind: 'choice', player: p.id, title: 'Убрать тяжёлую травму?', options: [{ id: 'none', label: 'Нет' }, ...woundChoiceOptions(state, p)] }, { op: 'card.removeWoundPick', player: p.id, after }); return; }
    next(state, ...after);
};
OPS['card.removeWoundPick'] = (state, step) => { if (step.answer !== 'none') applyWoundChoice(state, player(state, step.player), step.answer); next(state, ...(step.after || [BACK])); };

// ---------------------------------------------------------------------------------------------
// Sentry
// ---------------------------------------------------------------------------------------------
OPS['card.defensePlan'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const c of corridorsOf(state, p.room)) if (c.id !== 'tech' && state.ship.corridors[c.id].noise) opts.push({ id: 'rm:' + c.id, label: 'Убрать шум из коридора ' + c.id });
    opts.push(...unexploredOpts(state));
    choice(state, p, 'План обороны', opts, 'card.defensePlan.pick');
};
OPS['card.defensePlan.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer.startsWith('peek:')) { peek(state, p, step.answer.slice(5)); return; }
    state.ship.corridors[step.answer.slice(3)].noise = false; log(state, 'Шум убран из коридора ' + step.answer.slice(3) + '.', 'good');
    const doors = corridorsOf(state, p.room).filter(c => c.id !== 'tech' && state.ship.corridors[c.id].door === 'open').map(c => ({ id: c.id, label: 'Закрыть дверь ' + c.id }));
    if (!doors.length) { next(state, BACK); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Закрыть дверь?', options: [{ id: 'none', label: 'Нет' }, ...doors] }, { op: 'card.defensePlan.door', player: p.id });
};
OPS['card.defensePlan.door'] = (state, step) => { if (step.answer !== 'none') { state.ship.corridors[step.answer].door = 'closed'; log(state, 'Дверь ' + step.answer + ' закрыта.', 'event'); } next(state, BACK); };
OPS['card.facilityTour'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [{ id: String(p.id), label: 'Вы сами' }, ...others(state, p, p.room).map(o => ({ id: String(o.id), label: pname(o) }))];
    choice(state, p, 'Обход объекта: кто перемещается?', opts, 'card.facilityTour.pick');
};
OPS['card.facilityTour.pick'] = (state, step) => {
    // extra discard is charged centrally
    next(state, { op: 'move.start', player: Number(step.answer), noAttacks: true, ignoreToken: true, then: BACK });
};
OPS['card.securityControl'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (compHere(state, p) && noMalf(state, p)) for (const i of Object.values(state.intruders)) opts.push({ id: 'hit:' + i.uid, label: '2 ранения: ' + intruderLabel(state, i) + ' в ' + roomName(state, i.room) });
    opts.push(...doorOptions(state, null));
    choice(state, p, 'Пульт охраны', opts, 'card.securityControl.pick');
};
OPS['card.securityControl.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer.startsWith('hit:')) { const it = state.intruders[step.answer.slice(4)]; if (it) dealHits(state, p, it, 2, 0, { noRetaliation: true }); next(state, BACK); return; }
    OPS['card.repairPick'](state, step);
};
OPS['card.stun'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const o of playersInRoom(state, p.room)) {
        if (o.id !== p.id && o.status === 'active' && o.hand.length <= 3 && !o.passed) {
            opts.push({ id: 'stun:' + o.id, label: 'Оглушить: ' + pname(o) + ' (карт: ' + o.hand.length + ')' });
        }
    }
    if (intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i))) {
        for (const w of p.items.filter(i => ITEMS[i.item].weapon)) {
            opts.push({
                id: 'break:' + w.uid,
                label: (w.broken ? 'Сломать второй раз (уничтожить «' : 'Сломать «') + ITEMS[w.item].name + (w.broken ? '»)' : '» — жетон поломки') + ': отогнать взрослого',
            });
        }
    }
    choice(state, p, 'Оглушение', opts, 'card.stun.pick');
};
OPS['card.stun.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer.startsWith('stun:')) {
        const t = player(state, Number(step.answer.slice(5)));
        for (const c of [...t.hand]) discardCard(state, t, c);
        t.passed = true; log(state, pname(t) + ' оглушён: сбрасывает карты и пасует.', 'event');
        if (t.id === p.id) { next(state, { op: 'turn.end' }); return; }
        next(state, BACK); return;
    }
    const w = p.items.find(i => i.uid === step.answer.slice(6));
    if (w) breakWeapon(state, p, w);
    const a = intrudersIn(state, p.room).find(i => isAdultEquivalent(state, i));
    if (a) repelIntruder(state, a);
    next(state, BACK);
};

// ---------------------------------------------------------------------------------------------
// Android (UPS markers)
// ---------------------------------------------------------------------------------------------
const upsOf = p => markers(p, 'ups');
OPS['card.alwaysPrepared'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    const intr = intrudersIn(state, p.room);
    { const rs = room(state, p.room); const t = tileOf(state, p.room); if (t) { const saved = intr.map(i => i.uid); const ra = (() => { const tmp = Object.entries(state.intruders).filter(([, i]) => i.room === p.room); for (const [k] of tmp) delete state.intruders[k]; const r = roomActionAvailable(state, p); for (const [k, v] of tmp) state.intruders[k] = v; return r; })(); void saved; void rs; if (ra.ok) opts.push({ id: 'room', label: 'Использовать комнату (затем атаки чужих)' }); } }
    if (!intr.length && payableCards(p).length) for (const d of ['green', 'red', 'yellow']) opts.push({ id: 'item:' + d, label: 'Сбросить 1 карту: взять ' + ({ green: 'зелёный', red: 'красный', yellow: 'жёлтый' })[d] + ' предмет' });
    choice(state, p, 'Всегда готов', opts, 'card.alwaysPrepared.pick');
};
OPS['card.alwaysPrepared.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'room') {
        const attacks = intrudersIn(state, p.room).map(i => ({ op: 'attack', intruder: i.uid, player: p.id, context: 'retaliation' }));
        const tmp = Object.entries(state.intruders).filter(([, i]) => i.room === p.room); for (const [k] of tmp) delete state.intruders[k];
        // The card lets the Room be used as if it were empty and the Intruders strike afterwards, so
        // they are lifted off the board for the length of the Room action. `parkedIntruders` keeps the
        // hidden ones visible to the table's miniature accounting while they wait.
        state.parkedIntruders = tmp.length;
        next(state, { op: 'room.action', player: p.id, then: { op: 'card.alwaysPrepared.restore', saved: tmp, attacks } });
        return;
    }
    payCost(state, p, 1, { op: 'card.alwaysPrepared.item', player: p.id, deck: step.answer.slice(5) }, 'Всегда готов: оплата');
};
OPS['card.alwaysPrepared.restore'] = (state, step) => { for (const [k, v] of step.saved) state.intruders[k] = v; state.parkedIntruders = 0; next(state, ...step.attacks, BACK); };
OPS['card.alwaysPrepared.item'] = (state, step) => {
    const p = player(state, step.player); const key = drawItem(state, step.deck);
    if (!key) { next(state, BACK); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Найдено: «' + ITEMS[key].name + '»', text: ITEMS[key].text, options: [{ id: 'keep', label: 'Оставить' }, { id: 'drop', label: 'Сбросить' }] }, { op: 'card.keepOrDrop', player: p.id, key });
};
OPS['card.powerUp'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (noMalf(state, p)) opts.push({ id: 'malf', label: 'Поставить поломку: +1 жетон ИБП' });
    for (const i of p.items.filter(i => i.item === 'energyCharge')) opts.push({ id: 'en:' + i.uid, label: 'Сбросить «Энергозаряд»: +2 жетона ИБП' });
    choice(state, p, 'Подзарядка', opts, 'card.powerUp.pick');
};
const syncUps = (p, charge) => {
    const q = (p.quests || []).find(x => x.item === 'ups'); if (q) q.charge = charge;
    const it = p.items.find(x => x.item === 'ups'); if (it) it.charge = charge;
};
OPS['card.powerUp.pick'] = (state, step) => {
    const p = player(state, step.player); const u = upsOf(p);
    const max = (p.items.some(i => i.item === 'ups') || (p.quests || []).some(q => q.item === 'ups' && q.open)) ? (ITEMS.ups.markersMax || 5) : ITEMS.ups.markers;
    if (step.answer === 'malf') { placeMalfunction(state, p.room, 'андроид'); if (u) u.charge = Math.min(max, (u.charge ?? ITEMS.ups.markers) + 1); }
    else { const inst = p.items.find(i => i.uid === step.answer.slice(3)); if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); } if (u) u.charge = Math.min(max, (u.charge ?? ITEMS.ups.markers) + 2); }
    if (u) { syncUps(p, u.charge); log(state, 'ИБП: ' + u.charge + ' жетонов.', 'good'); }
    next(state, BACK);
};
OPS['card.protocolOverride'] = (state, step) => {
    const p = player(state, step.player); const u = upsOf(p);
    if (!u || (u.charge ?? ITEMS.ups.markers) <= 0) { log(state, 'Нет жетонов ИБП.', 'minor'); next(state, BACK); return; }
    const opts = state.players.filter(o => o.status === 'active').map(o => ({ id: 'wound:' + o.id, label: 'Тяжёлая травма: ' + pname(o) }));
    if (compHere(state, p) && noMalf(state, p) && state.time > 8) opts.push({ id: 'coords', label: 'Сменить карту координат' });
    choice(state, p, 'Обход протокола', opts, 'card.protocolOverride.pick');
};
OPS['card.protocolOverride.pick'] = (state, step) => {
    const p = player(state, step.player); const u = upsOf(p);
    if (u) { u.charge = (u.charge ?? ITEMS.ups.markers) - 1; syncUps(p, u.charge); }
    if (step.answer === 'coords') {
        const other = COORDINATE_CARDS.filter(c => c.id !== state.secret.coordinates);
        state.secret.coordinates = other[Math.floor(state.time) % other.length].id;
        for (const o of state.players) o.knownCoords = null;
        log(state, 'Карта координат заменена.', 'event');
    } else gainWound(state, player(state, Number(step.answer.slice(6))), 1);
    next(state, BACK);
};
OPS['card.selfRepair'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const i of p.items.filter(i => ['ductTape', 'tools', 'cables'].includes(i.item))) opts.push({ id: 'use:' + i.uid, label: 'Сбросить «' + ITEMS[i.item].name + '»: лечение' });
    if (!noMalf(state, p)) opts.push({ id: 'malf', label: 'Убрать поломку в комнате' });
    choice(state, p, 'Самопочинка', opts, 'card.selfRepair.pick');
};
OPS['card.selfRepair.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'malf') { removeMalfunction(state, p.room); next(state, BACK); return; }
    const inst = p.items.find(i => i.uid === step.answer.slice(4));
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); }
    restoreHealth(state, p, 2);
    if (woundChoiceOptions(state, p).length) { ask(state, { kind: 'choice', player: p.id, title: 'Убрать тяжёлую травму?', options: [{ id: 'none', label: 'Нет' }, ...woundChoiceOptions(state, p)] }, { op: 'card.removeWoundPick', player: p.id }); return; }
    next(state, BACK);
};

// ---------------------------------------------------------------------------------------------
// Convict (cuffs)
// ---------------------------------------------------------------------------------------------
/** The Cuffs are off: flipped under the original rules, or already turned into the Augmented Body (Redux). */
export const cuffsRemoved = p => !!(p.items || []).some(i => i.item === 'augmentedBody' || (i.item === 'cuffs' && (i.flipped || (i.charge ?? ITEMS.cuffs.markers) <= 0)));
/** Flip the Cuffs. Redux prints the Augmented Body on their back: the card instance becomes that
 *  item (same uid, no markers) and never turns back. The original rules only put the flipped
 *  Cuffs into the backpack. */
function flipCuffs(state, p, c) {
    c.flipped = true;
    if (state.rules === 'original') return;
    c.item = 'augmentedBody'; delete c.charge; delete c.flipped;
}
const cuffsOn = p => {
    const c = markers(p, 'cuffs');
    if (!c) return false;
    if ((c.charge ?? ITEMS.cuffs.markers) <= 0) {
        c.flipped = true;
        return false;
    }
    return !c.flipped;
};
function dropCuffMarker(state, p) {
    const c = markers(p, 'cuffs'); if (!c) return;
    c.charge = Math.max(0, (c.charge ?? ITEMS.cuffs.markers) - 1);
    if (c.charge <= 0) {
        flipCuffs(state, p, c);
        log(state, state.rules === 'original'
            ? 'Наручники: снят последний жетон — наручники перевёрнуты, сняты с рук и убраны в рюкзак!'
            : 'Наручники: снят последний жетон — наручники перевёрнуты: теперь это «Усиленное тело» (обратно их не надеть).', 'good');
    } else {
        log(state, 'Наручники: осталось жетонов ' + c.charge + '.', 'minor');
    }
}
/** Augmented Body (Redux Convict): the printed passive. */
export const hasAugmentedBody = p => !!(p && (p.items || []).some(i => i.item === 'augmentedBody'));
// Item action: the Infection Procedure where every Infected card may be "treated" for 1 Health.
OPS['item.augmentedBody'] = (state, step) => {
    const p = player(state, step.player); const back = step.then || BACK;
    const cards = p.hand.filter(isContam);
    if (!cards.length) { log(state, pname(p) + ': заражений в руке нет.', 'minor'); next(state, back); return; }
    const infected = [], clean = [];
    for (const c of cards) (isInfected(state, c) ? infected : clean).push(c);
    for (const c of clean) removeCardFromGame(state, p, c);
    log(state, pname(p) + ' («Усиленное тело») проверяет заражения: ' + cards.length + ' карт, заражено — ' + infected.length + (clean.length ? '; незаражённые убраны из игры' : '') + '.', infected.length ? 'bad' : 'good');
    next(state, { op: 'item.augmentedBody.next', player: p.id, left: infected, bad: 0, then: back });
};
OPS['item.augmentedBody.next'] = (state, step) => {
    const p = player(state, step.player);
    const left = [...step.left];
    if (!left.length) {
        if (step.bad) infectLarva(state, p);
        next(state, step.then); return;
    }
    const c = left.shift();
    if (p.health <= 1) {
        // The last point of Health cannot pay: the card stays Infected.
        discardCard(state, p, c);
        next(state, { ...step, left, bad: step.bad + 1 }); return;
    }
    ask(state, { kind: 'choice', player: p.id, secret: true, title: 'Усиленное тело: заражённая карта (' + (step.bad + (step.left.length - left.length)) + '/' + (step.bad + step.left.length) + '). Потерять 1 здоровье, чтобы считать её незаражённой?',
        options: [{ id: 'pay', label: 'Да: −1 здоровье, карта уходит из игры' }, { id: 'keep', label: 'Нет: карта заражена' }] },
        { ...step, op: 'item.augmentedBody.pick', card: c, left });
};
OPS['item.augmentedBody.pick'] = (state, step) => {
    const p = player(state, step.player);
    let bad = step.bad;
    if (step.answer === 'pay') { loseHealth(state, p, 1, 'усиленное тело'); removeCardFromGame(state, p, step.card); log(state, 'Усиленное тело: заражённая карта обезврежена ценой 1 здоровья.', 'good'); }
    else { discardCard(state, p, step.card); bad++; }
    if (p.status !== 'active') { next(state, step.then); return; }
    next(state, { op: 'item.augmentedBody.next', player: p.id, left: step.left, bad, then: step.then });
};
OPS['card.bash'] = (state, step) => {
    const p = player(state, step.player);
    let bonus = 1;
    if (cuffsOn(p)) dropCuffMarker(state, p); else bonus = 2;
    next(state, { op: 'melee.start', player: p.id, bonusHits: bonus, then: BACK });
};
OPS['card.catchThis'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Лови! Какой тяжёлый предмет бросить?', p.items.filter(i => ITEMS[i.item].kind === 'heavy' && !dropLocked(i.item)).map(i => ({ id: i.uid, item: i.item, label: ITEMS[i.item].name })), 'card.catchThis.pick');
};
OPS['card.catchThis.pick'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.answer);
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); log(state, pname(p) + ' швыряет «' + ITEMS[inst.item].name + '».', 'action'); }
    next(state, { op: 'move.start', player: p.id, noAttacks: true, noNoise: !cuffsOn(p), then: BACK });
};
OPS['card.intimidate'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Запугивание: кого?', others(state, p, p.room).map(o => ({ id: String(o.id), label: pname(o) })), 'card.intimidate.pick');
};
OPS['card.intimidate.pick'] = (state, step) => {
    const p = player(state, step.player); const t = player(state, Number(step.answer));
    const opts = [{ id: 'hp', label: 'Потерять 2 здоровья' }];
    if (cuffsOn(p)) opts.push({ id: 'cuff', label: 'Снять 1 жетон с наручников заключённого' });
    if (t.hand.length >= 2) opts.push({ id: 'cards', label: 'Сбросить 2 карты' });
    ask(state, { kind: 'choice', player: t.id, title: pname(p) + ' запугивает вас. Что выбираете?', options: opts }, { op: 'card.intimidate.resolve', player: t.id, convict: p.id });
};
OPS['card.intimidate.resolve'] = (state, step) => {
    const t = player(state, step.player); const p = player(state, step.convict);
    if (step.answer === 'hp') { loseHealth(state, t, 2, 'запугивание'); next(state, BACK); return; }
    if (step.answer === 'cuff') { dropCuffMarker(state, p); next(state, BACK); return; }
    ask(state, { kind: 'cards', player: t.id, title: 'Сбросьте 2 карты', cards: [...t.hand], min: 2, max: 2 }, { op: 'card.discardPicked', player: t.id, then: BACK });
};
OPS['card.shortTemper'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (tileOf(state, p.room)) opts.push({ id: 'room', label: 'Использовать комнату (даже с поломкой)' });
    if (cuffsOn(p)) opts.push({ id: 'cuff', label: 'Снять 1 жетон с наручников' });
    choice(state, p, 'Вспыльчивость', opts, 'card.shortTemper.pick');
};
OPS['card.shortTemper.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'cuff') { dropCuffMarker(state, p); next(state, { op: 'card.shortTemper.noise', player: p.id }); return; }
    useRoomIgnoringMalf(state, p, { op: 'card.shortTemper.noise', player: p.id });
};
OPS['card.shortTemper.noise'] = (state, step) => {
    const p = player(state, step.player);
    // Printed: "If the Cuffs are removed, you may have another Character in the Room Noise roll, instead of you."
    const who = cuffsRemoved(p) ? others(state, p, p.room) : [];
    if (step.answer === undefined && who.length) {
        ask(state, { kind: 'choice', player: p.id, title: 'Вспыльчивость: кто делает бросок шума?', options: [{ id: String(p.id), label: 'Вы сами' }, ...who.map(o => ({ id: String(o.id), label: pname(o) }))] }, { ...step });
        return;
    }
    const roller = step.answer !== undefined ? (player(state, Number(step.answer)) || p) : p;
    next(state, { op: 'noise.roll', player: roller.id, room: p.room }, BACK);
};

// ---------------------------------------------------------------------------------------------
// Psychologist
// ---------------------------------------------------------------------------------------------
OPS['card.emotionScanner'] = (state, step) => {
    const p = player(state, step.player);
    const nbrs = neighbours(state, p.room);
    const hasOculobe = hasOpenQuest(p, 'oculobe');
    const opts = [];
    for (const o of state.players) {
        if (o.id === p.id || o.status !== 'active') continue;
        const inReach = o.room === p.room || nbrs.includes(o.room) || (hasOculobe && connectedTo(p, o));
        if (!inReach) continue;
        const totalCards = o.deck.length + o.discard.length;
        if (totalCards > 0) {
            let label = pname(o);
            if (o.room === p.room) label += ' (в вашей комнате)';
            else if (nbrs.includes(o.room)) label += ' (в соседней комнате: ' + roomName(state, o.room) + ')';
            else label += ' (жетон связи: ' + roomName(state, o.room) + ')';
            opts.push({ id: String(o.id), label });
        }
    }
    if (!opts.length) {
        log(state, 'Сканер эмоций: рядом нет других персонажей с картами в колоде.', 'minor');
        next(state, BACK);
        return;
    }
    choice(state, p, 'Сканер эмоций: чью колоду посмотреть?', opts, 'card.emotionScanner.pick');
};
OPS['card.emotionScanner.pick'] = (state, step) => {
    const p = player(state, step.player);
    const t = player(state, Number(step.answer));
    if (!t.deck.length && t.discard.length) {
        t.deck = shuffle(state, t.discard.splice(0));
    }
    const c = t.deck[0];
    if (!c) {
        ask(state, { kind: 'info', player: p.id, title: 'Сканер эмоций', text: 'У ' + pname(t) + ' нет карт в колоде.' }, { op: 'noop', then: BACK });
        return;
    }
    const def = cardDef(state, c) || { name: c, text: '' };
    const title = 'Сканер эмоций: верхняя карта ' + pname(t);
    const text = '«' + def.name + '»\n\n' + (def.text || '');
    ask(state, {
        kind: 'choice',
        player: p.id,
        title,
        text,
        scannedCard: { name: def.name, text: def.text || '', cardId: c, target: pname(t) },
        options: [
            { id: 'discard', label: 'Сбросить карту в сброс' },
            { id: 'hand', label: 'Отдать карту в руку' }
        ]
    }, { op: 'card.emotionScanner.do', player: p.id, target: t.id });
};
OPS['card.emotionScanner.do'] = (state, step) => {
    const p = player(state, step.player);
    const t = player(state, step.target);
    const c = t.deck.shift();
    if (c) {
        const def = cardDef(state, c) || { name: c, text: '' };
        if (step.answer === 'discard') {
            t.discard.push(c);
            log(state, pname(p) + ' («Сканер эмоций»): сбрасывает верхнюю карту колоды ' + pname(t) + ' («' + def.name + '»).', 'action');
        } else {
            t.hand.push(c);
            log(state, pname(p) + ' («Сканер эмоций»): отдаёт верхнюю карту колоды ' + pname(t) + ' в руку («' + def.name + '»).', 'action');
        }
    }
    next(state, BACK);
};
OPS['card.lendAHand'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Помощь: кто берёт 2 карты?', [p, ...others(state, p, p.room)].map(o => ({ id: String(o.id), label: pname(o) })), 'card.lendAHand.pick');
};
OPS['card.lendAHand.pick'] = (state, step) => {
    const p = player(state, step.player); const chosen = Number(step.answer);
    // Oculobe Drone (printed): a Character who accepts your Lend a Hand gets a Connection token.
    if (chosen !== p.id && hasOpenQuest(p, 'oculobe')) {
        const t = player(state, chosen);
        t.connections = t.connections || [];
        if (!t.connections.includes(p.id)) { t.connections.push(p.id); log(state, pname(t) + ' получает жетон связи от дрона «Окулоб».', 'minor'); }
    }
    const all = [p, ...others(state, p, p.room)];
    for (const o of all) drawCards(state, o, o.id === chosen ? 2 : 1);
    const steps = all.filter(o => o.hand.length).map(o => ({ op: 'card.lendAHand.discard', player: o.id }));
    next(state, ...steps, BACK);
};
OPS['card.lendAHand.discard'] = (state, step) => {
    const o = player(state, step.player);
    if (!o.hand.length) { return; }
    ask(state, { kind: 'cards', player: o.id, title: 'Помощь: сбросьте 1 карту', cards: [...o.hand], min: 1, max: 1 }, { op: 'card.discardPicked', player: o.id, then: null });
};

// ---------------------------------------------------------------------------------------------
// Bounty Hunter (Laika)
// ---------------------------------------------------------------------------------------------
/** Laika's movement options: to a nearby explored room (from her current position) or back to the hunter. */
export function laikaOptions(state, p) {
    const opts = [];
    // Canine Upgrades (printed): «When Laika should move from the Room the Bounty Hunter is in,
    // you can deal 1 Hit to any Intruder in that Room instead of moving» — only while she is with him.
    if (hasOpenQuest(p, 'canineUpgrades') && (!p.laika || p.laika === 'board') && intrudersIn(state, p.room).length) {
        opts.push({ id: 'upgrade', label: 'Апгрейды Лайки: 1 ранение чужому вместо перемещения' });
    }
    if (p.laika && p.laika !== 'board') opts.push({ id: 'back', label: 'Отозвать Лайку (на свой планшет)' });
    const from = p.laika && p.laika !== 'board' ? p.laika : p.room;
    for (const e of state.ship.rooms[from].exits) {
        const c = state.ship.corridors[e.corridor];
        if (c.door === 'closed') continue;
        opts.push({ id: 'go:' + e.to, label: 'Отправить в ' + roomName(state, e.to) + (!room(state, e.to).explored ? ' (неразведана)' : intrudersIn(state, e.to).length ? ' (там чужой — сразу вернётся)' : '') });
    }
    return opts;
}
/** laika.pick { player, then, answer } — apply a Laika move; she noise-rolls like a character when entering an empty room. */
OPS['laika.pick'] = (state, step) => {
    const p = player(state, step.player);
    const then = step.then || BACK;
    if (step.answer === 'stay') { next(state, then); return; }
    if (step.answer === 'back') { p.laika = 'board'; log(state, '🐕 Лайка возвращается к охотнику.', 'good'); next(state, then); return; }
    if (step.answer === 'upgrade') {
        const targets = intrudersIn(state, p.room);
        if (!targets.length) { next(state, then); return; }
        if (targets.length === 1) { next(state, { op: 'laika.upgrade', player: p.id, target: targets[0].uid, then }); return; }
        ask(state, { kind: 'choice', player: p.id, title: 'Апгрейды Лайки: кому 1 ранение?', options: targets.map(i => ({ id: i.uid, label: intruderLabel(state, i) })) },
            { op: 'laika.upgrade', player: p.id, then });
        return;
    }
    const r = step.answer.slice(3);
    const from = p.laika && p.laika !== 'board' ? p.laika : p.room;
    p.laika = r; log(state, '🐕 Лайка бежит в ' + roomName(state, r) + '.', 'action');
    // Like a character, Laika explores an unexplored room (tile + exploration token), then resolves noise.
    if (!room(state, r).explored) { next(state, { op: 'explore', player: p.id, room: r, from }, { op: 'laika.arrived', player: p.id, room: r, then }); return; }
    next(state, { op: 'laika.arrived', player: p.id, room: r, then });
};
OPS['laika.upgrade'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.answer || step.target];
    const then = step.then || BACK;
    if (it) { log(state, '🐕 Апгрейды Лайки: 1 ранение ' + intruderLabel(state, it) + ' вместо перемещения.', 'combat'); applyHitsNoRoll(state, it, 1); }
    next(state, then);
};
OPS['laika.arrived'] = (state, step) => {
    const p = player(state, step.player);
    const r = step.room, then = step.then;
    // Laika's exploration token is announced with the same delay as a Character's: after the noise
    // die she does not roll (she turned back / the room is occupied), the token shows right away.
    if (p.laika !== r) { publishExploreNotice(state); next(state, then); return; }
    if (p.room === r || intrudersIn(state, r).length) { p.laika = 'board'; log(state, '🐕 Лайка тут же возвращается к охотнику.', 'minor'); publishExploreNotice(state); next(state, then); return; }
    if (playersInRoom(state, r).length) { log(state, 'В комнате есть персонаж — Лайка не бросает шум.', 'minor'); publishExploreNotice(state); next(state, then); return; }
    next(state, { op: 'noise.roll', player: p.id, room: r, laika: true }, then);
};
OPS['card.goGirl'] = (state, step) => {
    const p = player(state, step.player);
    const opts = laikaOptions(state, p);
    if (!opts.length) { log(state, 'Лайке некуда идти.', 'minor'); next(state, BACK); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Вперёд, девочка!', options: opts }, { op: 'laika.pick', player: p.id, then: BACK });
};
/** Passive: before the first action of each Player Phase the hunter may move Laika or call her back. */
OPS['laika.offer'] = (state, step) => {
    const p = player(state, step.player);
    if (!p.laika || p.status !== 'active' || p.laikaRound === state.round) { next(state, step.then); return; }
    p.laikaRound = state.round;
    const opts = laikaOptions(state, p);
    if (!opts.length) { next(state, step.then); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Лайка (' + (p.laika === 'board' ? 'рядом с вами' : 'в ' + roomName(state, p.laika)) + '): переместить её перед первым действием?',
        options: [{ id: 'stay', label: 'Оставить как есть' }, ...opts] }, { op: 'laika.pick', player: p.id, then: step.then });
};
OPS['card.tacticalMove'] = (state, step) => {
    const p = player(state, step.player);
    const guns = p.items.filter(i => ITEMS[i.item].weapon && !i.broken && availableAmmo(p, i) > 0);
    if (!guns.length) { log(state, 'Нет патронов.', 'minor'); next(state, BACK); return; }
    const dests = neighbours(state, p.room).filter(r => state.ship.corridors[state.ship.rooms[p.room].exits.find(e => e.to === r).corridor].door !== 'closed');
    if (!dests.length) { log(state, 'Нет открытого прохода в соседнюю комнату.', 'minor'); next(state, BACK); return; }
    if (guns.length === 1) { OPS['card.tacticalMove.gun'](state, { ...step, answer: guns[0].uid, dests }); return; }
    choice(state, p, 'Тактический манёвр: из какого оружия потратить патрон?', guns.map(g => ({ id: g.uid, item: g.item, label: ITEMS[g.item].name + ' (' + availableAmmo(p, g) + ')' })), 'card.tacticalMove.gun', { dests });
};
OPS['card.tacticalMove.gun'] = (state, step) => {
    const p = player(state, step.player); const w = p.items.find(i => i.uid === step.answer);
    if (!w || availableAmmo(p, w) <= 0) { next(state, BACK); return; }
    spendAmmo(p, w, 1);
    const intr = intrudersIn(state, p.room);
    if (intr.length > 1) { choice(state, p, 'Тактический манёвр: какого чужого увести с собой?', intr.map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'card.tacticalMove.intr', { dests: step.dests }); return; }
    OPS['card.tacticalMove.intr'](state, { ...step, answer: intr.length ? intr[0].uid : null });
};
OPS['card.tacticalMove.intr'] = (state, step) => {
    const p = player(state, step.player);
    ask(state, { kind: 'room', player: p.id, title: 'Тактический манёвр: куда?', rooms: step.dests }, { op: 'card.tacticalMove.go', player: p.id, intr: step.answer || null });
};
OPS['card.tacticalMove.go'] = (state, step) => {
    const p = player(state, step.player);
    const it = step.intr && state.intruders[step.intr];
    if (it) { it.room = step.answer; recordTurretEntry(state, 'intruder', it.uid, step.answer); log(state, intruderLabel(state, it) + ' следует за охотником.', 'combat'); }
    next(state, { op: 'move.direct', player: p.id, dest: step.answer, noNoise: true, then: BACK });
};

// ---------------------------------------------------------------------------------------------
// Starting item uses
// ---------------------------------------------------------------------------------------------
OPS['item2.use'] = (state, step) => {
    const p = player(state, step.player); const inst = p.items.find(i => i.uid === step.uid) || (p.armor && p.armor.uid === step.uid ? p.armor : null); const back = step.then || BACK;
    if (!inst) { next(state, back); return; }
    switch (ITEMS[inst.item].use) {
        case 'pipeMelee': {
            // Printed: contamination only on the "5" and "6" faces; once the Cuffs are removed the
            // item may be discarded for +1 Hit, and a discard flips it over instead.
            const faces = [5, 6];
            if (cuffsOn(p)) { next(state, { op: 'melee.start', player: p.id, contamFaces: faces, then: back }); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Труба: сбросить предмет ради +1 ранения?', options: [
                { id: 'keep', label: 'Оставить трубу' },
                { id: 'burn', label: 'Сбросить (+1 ранение, вместо сброса — переворот)' },
            ] }, { op: 'item2.pipeBurn', player: p.id, uid: inst.uid, then: back });
            return;
        }
        case 'karcher': {
            const rs = room(state, p.room), opts = [];
            for (const i of intrudersIn(state, p.room)) opts.push({ id: 'i:' + i.uid, label: 'Отогнать: ' + intruderLabel(state, i) });
            if (!rs.fire) {
                log(state, 'Карчер: в комнате нет огня — жетон огня некуда положить на предмет.', 'minor');
                next(state, back); return;
            }
            if (opts.length) ask(state, { kind: 'choice', player: p.id, title: 'Карчер: положить жетон огня — что сделать?', options: [
                { id: 'fire', label: 'Убрать огонь из комнаты' }, ...opts,
            ] }, { op: 'item.karcher', player: p.id, uid: inst.uid, then: back });
            else ask(state, { kind: 'choice', player: p.id, title: 'Карчер: положить жетон огня на предмет и убрать огонь из комнаты?', options: [
                { id: 'fire', label: 'Убрать огонь' }, { id: 'no', label: 'Отмена' },
            ] }, { op: 'item.karcher', player: p.id, uid: inst.uid, then: back });
            return;
        }
        case 'probeArm': OPS['item3.probeArm'](state, { ...step, then: back }); return;
        case 'wrench': {
            const rs = room(state, p.room); const opts = [];
            if (rs.malfunction) opts.push({ id: 'malf', label: 'Убрать поломку' });
            if (rs.fire) opts.push({ id: 'fire', label: 'Убрать огонь' });
            choice(state, p, ITEMS[inst.item].name, opts, 'card.cleanUp.pick'); return;
        }
        case 'fieldKit': {
            const opts = [p, ...others(state, p, p.room)].map(o => ({ id: String(o.id), label: pname(o) + ' (' + o.health + ')' }));
            ask(state, { kind: 'choice', player: p.id, title: ITEMS[inst.item].name + ': кого лечить (+1)?', options: opts }, { op: 'item2.heal1', player: p.id, then: back }); return;
        }
        case 'sampleJar': { const c = p.hand.find(isContam); if (c) { p.hand = p.hand.filter(x => x !== c); log(state, pname(p) + ' убирает заражение в контейнер.', 'good'); } next(state, back); return; }
        case 'torchDoor': {
            // Printed: open or close 1 Door; a destroyed Door can be closed this way.
            const cs = corridorsOf(state, p.room).map(c => c.id).filter(cid => cid !== 'tech' && state.ship.corridors[cid]);
            if (!cs.length) { log(state, 'В комнате нет дверей.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'choice', player: p.id, title: ITEMS[inst.item].name + ': какую дверь переключить?',
                options: cs.map(cid => ({ id: cid, label: 'Дверь ' + cid + ' — ' + (state.ship.corridors[cid].door === 'closed' ? 'закрыта' : state.ship.corridors[cid].door === 'destroyed' ? 'разрушена' : 'открыта') })) },
                { op: 'item.torchDoor', player: p.id, then: back });
            return;
        }
        case 'surgeryKit': {
            // Printed: a Character in your Room discards all Contamination from hand and deck, clears the
            // discard pile of Contamination without Scanning, loses a Larva and must Pass.
            const opts = [p, ...others(state, p, p.room)].map(o => ({ id: String(o.id), label: pname(o) + ' (' + o.health + ' HP)' }));
            ask(state, { kind: 'choice', player: p.id, title: ITEMS[inst.item].name + ': кого оперировать?', options: opts },
                { op: 'item.surgeryKit', player: p.id, uid: inst.uid, then: back });
            return;
        }
        case 'shipCodes': {
            // Printed: discard the Coordinates card and choose a new one (not after the Time marker
            // reached a blue space); OR remove any 1 Escape Pod from the game; OR repair/break
            // (remotely) 1 Engine of your choice.
            const opts = [];
            if (state.time > 8) opts.push({ id: 'coords', label: 'Сменить карту координат' });
            const pods = (state.pods || []).filter(x => !x.removed && !x.launched);
            if (pods.length) opts.push({ id: 'pod', label: 'Убрать из игры 1 спасательную капсулу' });
            opts.push({ id: 'engine', label: 'Починить/сломать (удалённо) 1 двигатель' });
            ask(state, { kind: 'choice', player: p.id, title: ITEMS[inst.item].name + ': что сделать?', options: opts },
                { op: 'item.shipCodes', player: p.id, uid: inst.uid, then: back });
            return;
        }
        case 'cheatCodes': {
            const tile = tileOf(state, p.room);
            const rs = room(state, p.room);
            if (!computerHere(state, p) || rs.malfunction) {
                log(state, '«' + ITEMS[inst.item].name + '»: нужна комната с компьютером без поломки.', 'minor');
                next(state, back); return;
            }
            ask(state, { kind: 'choice', player: p.id, title: ITEMS[inst.item].name + ': что сделать?', options: [
                { id: 'selfdestruct', label: state.selfDestruct > 0 ? 'Остановить самоликвидацию' : 'Запустить самоликвидацию' },
                { id: 'computer', label: 'Выполнить 3 действия компьютера' },
                { id: 'doors', label: 'Открыть/закрыть до 5 дверей в разных коридорах' },
            ] }, { op: 'item.cheatCodes', player: p.id, uid: inst.uid, then: back });
            return;
        }
        case 'research': {
            // Printed: analyze 1 Heavy Object in your Room (not carried by a Character) for 2 Knowledge.
            const rs = room(state, p.room);
            if (intrudersIn(state, p.room).length) { log(state, '«' + ITEMS[inst.item].name + '»: в комнате есть чужие.', 'minor'); next(state, back); return; }
            const objs = (rs.objects || []).map((h, i) => ({ id: 'room:' + i, label: objName(h) }));
            if (!objs.length) { log(state, '«' + ITEMS[inst.item].name + '»: в комнате нет тяжёлого объекта.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'choice', player: p.id, title: ITEMS[inst.item].name + ': какой объект проанализировать?', options: objs },
                { op: 'item.research', player: p.id, uid: inst.uid, then: back });
            return;
        }
        case 'augmentedBody': next(state, { op: 'item.augmentedBody', player: p.id, then: back }); return;
        case 'navTablet': {
            p.items = p.items.filter(i => i !== inst);
            ask(state, { kind: 'choice', player: p.id, title: 'Какой двигатель проверить?', options: [1, 2, 3].map(n => ({ id: String(n), label: 'Двигатель №' + n })) }, { op: 'computer.engine', player: p.id, then: back }); return;
        }
    }
    next(state, back);
};
OPS['item.torchDoor'] = (state, step) => {
    const c = state.ship.corridors[step.answer];
    if (c) {
        c.door = c.door === 'closed' ? 'open' : 'closed';   // a destroyed Door can be Closed too
        log(state, 'Плазменный резак: дверь ' + c.id + ' ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'good');
    }
    next(state, step.then);
};
OPS['item.surgeryKit'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    const o = player(state, Number(step.answer)) || p;
    let n = 0;
    for (const c of [...o.hand]) {
        if (isContam(c)) n++;
        else o.discard.push(c);
    }
    o.hand = [];
    for (const c of [...o.deck]) {
        if (isContam(c)) n++;
        else o.discard.push(c);
    }
    o.deck = [];
    for (const c of [...o.discard]) {
        if (isContam(c)) n++;
    }
    o.discard = o.discard.filter(c => !isContam(c));
    if (o.larva) { o.larva = false; log(state, pname(o) + ': личинка удалена.', 'good'); }
    removeSlime(state, o);
    removeCarnomorphMutation(state, o);
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); }
    o.passed = true;
    log(state, pname(o) + ': операция — рука и колода сброшены, заражения удалены (' + n + ' карт), обязательный пас.', 'good');
    next(state, step.then);
};
OPS['item.shipCodes'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    const back = step.then || BACK;
    const spend = () => { if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard.start = state.itemDiscard.start || []).push(inst.item); } };
    if (step.answer === 'coords') {
        spend();
        const other = COORDINATE_CARDS.filter(c => c.id !== state.secret.coordinates);
        state.secret.coordinates = other[Math.floor(state.time) % other.length].id;
        for (const o of state.players) o.knownCoords = null;
        log(state, 'Коды корабля: карта координат заменена.', 'event');
    } else if (step.answer === 'pod') {
        const pods = (state.pods || []).filter(x => !x.removed && !x.launched);
        if (pods.length === 1) next(state, { op: 'item.shipCodes.pod', player: p.id, uid: step.uid, answer: String(pods[0].num), then: back });
        else ask(state, { kind: 'choice', player: p.id, title: 'Коды корабля: какую капсулу убрать из игры?', options: pods.map(x => ({ id: String(x.num), label: 'Капсула №' + x.num + ' (' + x.section + ')' })) },
            { op: 'item.shipCodes.pod', player: p.id, uid: step.uid, then: back });
        return;
    } else {
        spend();
        ask(state, { kind: 'choice', player: p.id, title: 'Коды корабля: какой двигатель?', options: state.secret.engines.map(e => ({ id: String(e.no), label: 'Двигатель №' + e.no })) },
            { op: 'item.shipCodes.engine', player: p.id, then: back });
        return;
    }
    next(state, back);
};
OPS['item.shipCodes.pod'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard.start = state.itemDiscard.start || []).push(inst.item); }
    const pod = state.pods.find(x => x.num === Number(step.answer));
    if (pod) { pod.removed = true; log(state, 'Коды корабля: капсула №' + pod.num + ' убрана из игры.', 'event'); }
    next(state, step.then);
};
OPS['item.shipCodes.engine'] = (state, step) => {
    const e = state.secret.engines.find(x => x.no === Number(step.answer));
    if (e) { e.working = !e.working; log(state, 'Коды корабля: двигатель №' + e.no + ' — ' + (e.working ? 'исправен' : 'повреждён') + ' (остальные не видят).', 'event'); }
    next(state, step.then);
};
OPS['item.cheatCodes'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    const back = step.then || BACK;
    const spend = () => { if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard.start = state.itemDiscard.start || []).push(inst.item); } };
    if (step.answer === 'selfdestruct') {
        spend();
        if (state.selfDestruct > 0) stopSelfDestruct(state); else startSelfDestruct(state);
        next(state, back); return;
    }
    if (step.answer === 'computer') {
        spend();
        // Three free Computer Actions: the console menu simply opens three times.
        next(state, { op: 'computer.start', player: p.id, then:
            { op: 'computer.start', player: p.id, then:
                { op: 'computer.start', player: p.id, then: back } } });
        return;
    }
    spend();
    const doors = Object.values(state.ship.corridors).filter(c => c.door !== 'destroyed');
    if (!doors.length) { next(state, back); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Читерские коды: какие двери переключить (до 5)?', multi: 5,
        options: doors.map(c => ({ id: c.id, label: 'Коридор ' + c.id + ' — ' + (c.door === 'closed' ? 'открыть' : 'закрыть') })) },
        { op: 'item.cheatCodes.doors', player: p.id, then: back });
};
OPS['item.cheatCodes.doors'] = (state, step) => {
    const ids = Array.isArray(step.answer) ? step.answer : [step.answer];
    for (const id of ids.slice(0, 5)) {
        const c = state.ship.corridors[id];
        if (!c) continue;
        c.door = c.door === 'closed' ? 'open' : 'closed';
        log(state, 'Читерские коды: дверь ' + c.id + ' ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'good');
    }
    next(state, step.then);
};
OPS['item.research'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    if (inst) {
        p.items = p.items.filter(i => i !== inst);
        (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item);
    }
    // Same analysis as the Laboratory action: 2 Knowledge, and the first object of a type removes an
    // active Adaptation.
    OPS['room.lab'](state, { player: step.player, answer: step.answer, then: step.then });
};
OPS['item2.pipeBurn'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    const extra = step.answer === 'burn' ? 1 : 0;
    // Printed: "If you are to discard this Item, flip it over instead." — the card stays, face down.
    if (extra && inst) { inst.flipped = true; log(state, 'Труба перевёрнута вместо сброса.', 'minor'); }
    next(state, { op: 'melee.start', player: p.id, contamFaces: [5, 6], bonusHits: extra, then: step.then });
};
OPS['item.karcher'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.uid);
    const rs = room(state, p.room);
    if (step.answer === 'no') { next(state, step.then); return; }
    // Printed: place a Fire token on the item (it moves off the Room), then remove that Fire or
    // repel 1 Intruder.
    if (rs.fire) {
        rs.fire = false;
        if (inst) inst.fireTokens = (inst.fireTokens || 0) + 1;
        log(state, 'Карчер: жетон огня перенесён с комнаты на предмет.', 'minor');
    }
    if (step.answer !== 'fire') { const it = state.intruders[step.answer.slice(2)]; if (it) repelIntruder(state, it); }
    next(state, step.then);
};
OPS['item2.heal1'] = (state, step) => { restoreHealth(state, player(state, Number(step.answer)), 1); next(state, step.then); };
