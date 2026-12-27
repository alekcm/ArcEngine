// original-decks.mjs — effects of the ORIGINAL (2018) crew Action cards that have no Redux twin.
// Data: ../data/original-characters.mjs. Cards whose printed text matches a Redux card reuse the
// Redux handler (`card.<effect>` in actions*.mjs); only the `orig*` effects live here.
//
// Known approximations (the engine tracks Health and Serious Wounds the Redux way, it has no
// "dressed" wound state): "bandage a Serious Wound" removes the wound, "heal Light Wounds" restores
// Health, and the Medic's injector ammo is the Needle Gun's.

import { OPS, ask, next, log, player, pname, intrudersIn, room, roomName, drawCards, restoreHealth, removeWound, woundChoiceOptions, applyWoundChoice,
    placeMalfunction, removeMalfunction, computerHere, gainContamination, discardCard, roll, fmtRoll, combatDieFor,
    secretTile, askEngineKnown, intruderLabel, needDice, dieId, findGear, REVOLVER_KEYS, SOLDIER_RIFLE_KEYS, INJECTOR_KEYS } from './core.mjs';
import { choice, doorOptions } from './actions.mjs';
import { applyHitsNoRoll, canFire, availableAmmo, spendAmmo } from './combat.mjs';
import { roomActionAvailable } from './rooms.mjs';
import { ITEMS, COORDINATE_CARDS, DESTINATION_NAMES, WOUNDS, dropLocked } from '../data/cards.mjs';
import { ROOM_TILES } from '../ship.mjs';
import { tileName } from '../ship.mjs';
import { tileOf } from './movement.mjs';

const BACK = { op: 'turn.choose' };
const others = (state, p, roomId) => state.players.filter(o => o.id !== p.id && o.status === 'active' && o.room === roomId && !o.pod);
const neighbours = (state, roomId) => state.ship.rooms[roomId].exits.map(e => e.to);
const compOk = (state, p) => computerHere(state, p) && !room(state, p.room).malfunction;
const roomOpt = (state, p, opts, label = 'Выполнить действие комнаты бесплатно') => {
    const ra = roomActionAvailable(state, p);
    if (ra.ok) opts.push({ id: 'room', label: label + ': ' + tileName(tileOf(state, p.room), state.rules) });
    return ra.ok;
};
const doorsAround = (state, p) => doorOptions(state, p.room);
const toggleDoor = (state, a) => { const c = state.ship.corridors[a.slice(5)]; c.door = c.door === 'closed' ? 'open' : 'closed'; log(state, 'Дверь ' + c.id + ' теперь ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'event'); };
const engineHere = (state, p) => !!state.ship.rooms[p.room].engineNo;
const showCoords = (state, p, then) => {
    p.knownCoords = state.secret.coordinates;
    const c = COORDINATE_CARDS.find(x => x.id === state.secret.coordinates);
    ask(state, { kind: 'info', player: p.id, title: 'Координаты (только вы это видите)', text: ['A', 'B', 'C', 'D'].map(k => k + ': ' + DESTINATION_NAMES[c[k]]).join('\n') + '\nПункт назначения: ' + state.destination }, { op: 'noop', then });
};

// --- Common cards --------------------------------------------------------------------------------
// Demolition (original): only a door of a corridor leading to YOUR room, and only a closed one.
OPS['card.origDemolition'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (!room(state, p.room).malfunction) opts.push({ id: 'malf', label: 'Поместить маркер неисправности в вашу комнату' });
    for (const e of state.ship.rooms[p.room].exits) { const c = state.ship.corridors[e.corridor]; if (c.door === 'closed') opts.push({ id: 'door:' + c.id, label: 'Разрушить закрытую дверь ' + c.id }); }
    choice(state, p, 'Разрушение', opts, 'card.origDemolition.pick');
};
OPS['card.origDemolition.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'malf') placeMalfunction(state, p.room, 'разрушение');
    else { const c = state.ship.corridors[step.answer.slice(5)]; c.door = 'destroyed'; log(state, pname(p) + ' разрушает дверь ' + c.id + '.', 'event'); }
    next(state, BACK);
};
// Repairs / Basic Repairs / Fast Repairs: malfunction OR the engine of the room you stand in.
OPS['card.origRepairs'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (room(state, p.room).malfunction) opts.push({ id: 'malf', label: 'Сбросить маркер неисправности из комнаты' });
    if (engineHere(state, p)) opts.push({ id: 'engine', label: 'Починить/повредить двигатель №' + state.ship.rooms[p.room].engineNo });
    choice(state, p, 'Ремонт', opts, 'card.origRepairs.pick');
};
OPS['card.origRepairs.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'malf') { removeMalfunction(state, p.room); next(state, BACK); return; }
    next(state, { op: 'engine.toggle', player: p.id, then: BACK });
};
// Computer Skills / Programming: a door of your room's corridors OR the computer room's action.
OPS['card.origComputerSkills'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (compOk(state, p)) roomOpt(state, p, opts);
    opts.push(...doorsAround(state, p));
    choice(state, p, 'Владение компьютером', opts, 'card.origDoorOrRoom.pick');
};
OPS['card.origDoorOrRoom.pick'] = (state, step) => {
    const p = player(state, step.player); const a = String(step.answer);
    if (a === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    if (a.startsWith('door:')) toggleDoor(state, a);
    next(state, BACK);
};
// Suppressing Fire / Covering Fire: 1 ammo, move yourself and/or a willing character without attacks.
OPS['card.origSuppressingFire'] = (state, step) => {
    const p = player(state, step.player);
    const guns = p.items.filter(i => ITEMS[i.item].weapon && availableAmmo(p, i) >= 1);
    choice(state, p, 'Огонь на подавление: из какого оружия сбросить 1 боезапас?', guns.map(w => ({ id: w.uid, item: w.item, label: ITEMS[w.item].name + ' (' + availableAmmo(p, w) + ')' })), 'card.origSuppressingFire.gun');
};
OPS['card.origSuppressingFire.gun'] = (state, step) => {
    const p = player(state, step.player);
    const w = p.items.find(i => i.uid === step.answer); if (w) spendAmmo(p, w, 1);
    const comp = others(state, p, p.room).map(o => ({ id: String(o.id), label: 'Взять с собой: ' + pname(o) }));
    if (!comp.length) { next(state, { op: 'move.start', player: p.id, noAttacks: true, then: BACK }); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Кого переместить без атак чужих?', options: [{ id: 'self', label: 'Только себя' }, ...comp.map(c => ({ id: c.id, label: 'Себя и ' + pname(player(state, Number(c.id))) })), ...comp.map(c => ({ id: 'only:' + c.id, label: 'Только ' + pname(player(state, Number(c.id))) }))] },
        { op: 'card.origSuppressingFire.go', player: p.id });
};
OPS['card.origSuppressingFire.go'] = (state, step) => {
    const a = String(step.answer);
    if (a === 'self') { next(state, { op: 'move.start', player: step.player, noAttacks: true, then: BACK }); return; }
    if (a.startsWith('only:')) { next(state, { op: 'move.start', player: Number(a.slice(5)), noAttacks: true, then: BACK }); return; }
    next(state, { op: 'move.start', player: step.player, noAttacks: true, companion: Number(a), then: BACK });
};
// Aimed Fire: a Shot with the character's energy weapon, the Battle die may be rerolled once.
OPS['card.origAimedShot'] = (state, step) => {
    const p = player(state, step.player);
    const energy = p.items.filter(i => canFire(p, i) && ITEMS[i.item].weapon.energy);
    const weapon = energy.length === 1 ? energy[0].uid : undefined;
    if (!energy.length && !p.items.some(i => canFire(p, i))) { log(state, 'Нет заряженного оружия.', 'minor'); next(state, BACK); return; }
    next(state, { op: 'shoot.start', player: p.id, weapon, reroll: true, then: BACK });
};

// --- Captain ---------------------------------------------------------------------------------------
OPS['card.origMotivation'] = (state, step) => {
    const p = player(state, step.player);
    for (const o of state.players) if (o.status === 'active' && o.room === p.room && !o.pod) drawCards(state, o, 1);
    next(state, BACK);
};
OPS['card.origOrder'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Приказ: кого переместить?', others(state, p, p.room).map(o => ({ id: String(o.id), label: pname(o) })), 'card.origOrder.who');
};
OPS['card.origOrder.who'] = (state, step) => {
    const t = player(state, Number(step.answer));
    if (step.draw) drawCards(state, t, 1);
    // The captain picks the room: the ordered character then walks there (noise, attacks as usual).
    const rooms = state.ship.rooms[t.room].exits.filter(e => state.ship.corridors[e.corridor].door !== 'closed').map(e => e.to);
    if (!rooms.length) { log(state, pname(t) + ' некуда идти.', 'minor'); next(state, BACK); return; }
    ask(state, { kind: 'room', player: step.player, title: 'Куда отправить ' + pname(t) + '?', rooms }, { op: 'card.origOrder.go', player: step.player, target: t.id });
};
OPS['card.origOrder.go'] = (state, step) => {
    const t = player(state, step.target);
    const dest = step.answer;
    const exit = state.ship.rooms[t.room].exits.find(e => e.to === dest);
    next(state, { op: 'move.go', player: t.id, dest, corridor: exit && exit.corridor, then: BACK });
};
OPS['card.origReload'] = (state, step) => {
    const p = player(state, step.player); const g = findGear(p, REVOLVER_KEYS);
    if (!g) { log(state, 'Револьвера нет.', 'minor'); next(state, BACK); return; }
    const max = ITEMS[g.item].weapon.max;
    g.ammo = Math.min(max, g.ammo + 1); log(state, 'Револьвер: ' + g.ammo + '/' + max + '.', 'good');
    next(state, BACK);
};

// --- Mechanic --------------------------------------------------------------------------------------
OPS['card.origIngenuity'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (room(state, p.room).malfunction) opts.push({ id: 'malf', label: 'Сбросить маркер неисправности из комнаты' });
    if (engineHere(state, p)) opts.push({ id: 'engine', label: 'Починить/повредить двигатель №' + state.ship.rooms[p.room].engineNo });
    // "Craft an item": the engine has no crafting recipes in the original ruleset; the yellow-as-tools
    // clause is a passive, so the card offers the two repair options.
    choice(state, p, 'Смекалка', opts, 'card.origRepairs.pick');
};

// --- Pilot -----------------------------------------------------------------------------------------
OPS['card.origPiloting'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    const tile = tileOf(state, p.room);
    if ((tile === 'cockpit' || computerHere(state, p)) && !room(state, p.room).malfunction) roomOpt(state, p, opts);
    if (computerHere(state, p)) opts.push({ id: 'coords', label: 'Проверить координаты' });
    choice(state, p, 'Пилотирование', opts, 'card.origPiloting.pick');
};
OPS['card.origPiloting.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    showCoords(state, p, BACK);
};
OPS['card.origOldFriend'] = (state, step) => {
    const p = player(state, step.player);
    if (room(state, p.room).malfunction || intrudersIn(state, p.room).length) { log(state, 'Старый друг: комната неисправна или в ней чужой.', 'minor'); next(state, BACK); return; }
    const ra = roomActionAvailable(state, p);
    if (!ra.ok) { log(state, 'Комнату использовать нельзя: ' + ra.reason, 'minor'); next(state, BACK); return; }
    next(state, { op: 'room.action', player: p.id, then: BACK });
};
OPS['card.origKnowledgeOfShip'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [...doorsAround(state, p)];
    for (const r of Object.keys(state.ship.rooms)) if (!room(state, r).explored) opts.push({ id: 'peek:' + r, label: 'Посмотреть оборот комнаты ' + r });
    choice(state, p, 'Знание корабля', opts, 'card.origPeekOrDoor.pick');
};
OPS['card.origPeekOrDoor.pick'] = (state, step) => {
    const p = player(state, step.player); const a = String(step.answer);
    if (a.startsWith('door:')) { toggleDoor(state, a); next(state, BACK); return; }
    if (a === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    const r = a.slice(5);
    p.knownTiles = p.knownTiles || {}; p.knownTiles[r] = secretTile(state, r);
    let text = 'Комната ' + r + ': ' + tileName(secretTile(state, r), state.rules);
    if (step.withToken) {
        const tok = state.secret.tokens && state.secret.tokens[r];
        if (tok) text += '\nЖетон исследования: ' + (typeof tok === 'object' ? tok.label || tok.effect : tok);
    }
    ask(state, { kind: 'info', player: p.id, title: 'Только вы это видите', text }, { op: 'noop', then: BACK });
};

// --- Scientist -------------------------------------------------------------------------------------
OPS['card.origAccessDenied'] = (state, step) => {
    const p = player(state, step.player);
    if (!computerHere(state, p)) { log(state, 'Нужна комната с компьютером.', 'minor'); next(state, BACK); return; }
    const opts = [];
    if (!room(state, p.room).malfunction) roomOpt(state, p, opts);
    for (const r of Object.keys(state.ship.rooms)) {
        const t = tileOf(state, r);
        if (t && ROOM_TILES[t].computer && !room(state, r).malfunction) opts.push({ id: 'malf:' + r, label: 'Неисправность в комнате с компьютером: ' + roomName(state, r) });
    }
    choice(state, p, 'Отказ в доступе', opts, 'card.origAccessDenied.pick');
};
OPS['card.origAccessDenied.pick'] = (state, step) => {
    const p = player(state, step.player); const a = String(step.answer);
    if (a === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    placeMalfunction(state, a.slice(5), 'отказ в доступе');
    next(state, BACK);
};

// --- Scout -----------------------------------------------------------------------------------------
OPS['card.origReconnaissance'] = (state, step) => next(state, { op: 'move.start', player: step.player, noNoise: true, then: BACK });
OPS['card.origAdrenaline'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (p.items.some(i => canFire(p, i)) && intrudersIn(state, p.room).length) opts.push({ id: 'shoot', label: 'Стрельба, затем взять карту' });
    opts.push({ id: 'escape', label: 'Побег (перемещение), затем взять карту' });
    choice(state, p, 'Адреналин', opts, 'card.origAdrenaline.pick');
};
OPS['card.origAdrenaline.pick'] = (state, step) => {
    const p = player(state, step.player);
    const then = { op: 'card.origDraw1', player: p.id };
    if (step.answer === 'shoot') next(state, { op: 'shoot.start', player: p.id, then });
    else next(state, { op: 'move.start', player: p.id, then });
};
OPS['card.origDraw1'] = (state, step) => { const p = player(state, step.player); if (p.status === 'active') drawCards(state, p, 1); next(state, BACK); };

// --- Soldier ---------------------------------------------------------------------------------------
OPS['card.origBurstFire'] = (state, step) => {
    const p = player(state, step.player);
    const rifle = (p.items || []).find(i => SOLDIER_RIFLE_KEYS.includes(i.item) && !i.broken && availableAmmo(p, i) > 0);
    if (!rifle) { log(state, 'Боевая винтовка пуста.', 'minor'); next(state, BACK); return; }
    const spent = availableAmmo(p, rifle);
    spendAmmo(p, rifle, spent - 1);   // reserve the final shared round for the Shot itself
    const bonus = Math.floor(spent / 2);
    log(state, pname(p) + ' стреляет очередью: сброшено ' + spent + ' ед. боезапаса (+' + bonus + ' ран.).', 'combat');
    next(state, { op: 'shoot.start', player: p.id, weapon: rifle.uid, bonusHits: bonus, then: BACK });
};

// --- CEO -------------------------------------------------------------------------------------------
OPS['card.origRobotAttack'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Атака робота: цель', intrudersIn(state, p.room).map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'card.origRobotAttack.roll');
};
// "Roll the Battle die. On any result except a miss deal at least 1 Wound; if you wounded, +1 Wound
// per discarded Energy token." The die is the original Battle die (miss / small / adult / 1 / 2).
OPS['card.origRobotAttack.roll'] = (state, step) => {
    const p = player(state, step.player); const it = state.intruders[step.answer || step.target];
    if (!it) { next(state, BACK); return; }
    const die = combatDieFor(state, p);
    if (needDice(state, { ...step, target: it.uid }, dieId(die), p.id, 'Бросок боя — атака робота')) return;
    const r = roll(state, die);
    log(state, '🤖 Атака робота: выпало ' + fmtRoll(r) + '.', 'combat');
    if (r === 'miss') { log(state, 'Робот промахивается.', 'minor'); next(state, BACK); return; }
    const robot = p.items.find(i => i.item === 'robot');
    const charge = robot ? (robot.charge ?? ITEMS.robot.markers) : 0;
    const opts = []; for (let k = 0; k <= charge; k++) opts.push({ id: String(k), label: 'Сбросить ' + k + ' жетонов энергии (' + (1 + k) + ' ран.)' });
    if (opts.length === 1) { next(state, { op: 'card.origRobotAttack.hit', player: p.id, target: it.uid, answer: '0' }); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Робот попал. Сколько жетонов энергии сбросить?', options: opts }, { op: 'card.origRobotAttack.hit', player: p.id, target: it.uid });
};
OPS['card.origRobotAttack.hit'] = (state, step) => {
    const p = player(state, step.player); const k = Number(step.answer);
    const robot = p.items.find(i => i.item === 'robot'); if (robot) robot.charge = (robot.charge ?? ITEMS.robot.markers) - k;
    const it = state.intruders[step.target];
    if (it) { log(state, '🤖 Робот наносит ' + intruderLabel(state, it) + ' ' + (1 + k) + ' ран.', 'combat'); applyHitsNoRoll(state, it, 1 + k); }
    next(state, BACK);
};
OPS['card.origAuthority'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Авторитет: кого?', others(state, p, p.room).map(o => ({ id: String(o.id), label: pname(o) })), 'card.origOrder.who', { draw: true });
};

// --- Android ---------------------------------------------------------------------------------------
OPS['card.origSelfRecovery'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const i of p.items.filter(i => ['ductTape', 'tools'].includes(i.item))) opts.push({ id: 'use:' + i.uid, label: 'Сбросить «' + ITEMS[i.item].name + '»: лечение' });
    if (room(state, p.room).malfunction) opts.push({ id: 'malf', label: 'Сбросить маркер неисправности из комнаты' });
    choice(state, p, 'Самовосстановление', opts, 'card.origSelfRecovery.pick');
};
OPS['card.origSelfRecovery.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'malf') { removeMalfunction(state, p.room); next(state, BACK); return; }
    const inst = p.items.find(i => i.uid === String(step.answer).slice(4));
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); }
    healOrBandage(state, p, p, BACK);
};
/** "Bandage 1 Serious Wound OR heal all Light Wounds" of `t`, chosen by `p`. */
function healOrBandage(state, p, t, then, draw) {
    const opts = [{ id: 'light', label: 'Вылечить все лёгкие травмы' + (t.id !== p.id ? ' (' + pname(t) + ')' : '') }];
    opts.push(...woundChoiceOptions(state, t, 'wound:', t.id !== p.id ? ' (' + pname(t) + ')' : ''));
    ask(state, { kind: 'choice', player: p.id, title: 'Лечение', options: opts }, { op: 'card.origHeal.pick', player: p.id, target: t.id, then, draw });
}
OPS['card.origHeal.pick'] = (state, step) => {
    const t = player(state, step.target); const a = String(step.answer);
    if (a === 'light') restoreHealth(state, t, 99);
    else applyWoundChoice(state, t, a.slice(6));
    if (step.draw) drawCards(state, t, 1);
    next(state, step.then || BACK);
};
OPS['card.origDirectAccess'] = (state, step) => {
    const p = player(state, step.player);
    if (!computerHere(state, p)) { log(state, 'Нужна комната с компьютером.', 'minor'); next(state, BACK); return; }
    const opts = [...doorOptions(state, null)];
    for (const r of Object.keys(state.ship.rooms)) if (!room(state, r).explored) opts.push({ id: 'peek:' + r, label: 'Посмотреть комнату ' + r + ' и её жетон' });
    choice(state, p, 'Прямой доступ', opts, 'card.origPeekOrDoor.pick', { withToken: true });
};
OPS['card.origBuiltInTerminal'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    if (computerHere(state, p)) opts.push({ id: 'coords', label: 'Проверить координаты' });
    for (const e of state.secret.engines) opts.push({ id: 'engine:' + e.no, label: 'Проверить двигатель №' + e.no });
    choice(state, p, 'Встроенный терминал', opts, 'card.origBuiltInTerminal.pick');
};
OPS['card.origBuiltInTerminal.pick'] = (state, step) => {
    const p = player(state, step.player); const a = String(step.answer);
    if (a === 'coords') { showCoords(state, p, BACK); return; }
    askEngineKnown(state, p, state.secret.engines.find(x => x.no === Number(a.slice(7))), BACK);
};
OPS['card.origEfficiency'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    roomOpt(state, p, opts);
    if (p.hand.length) opts.push({ id: 'swap', label: 'Сбросить любое число карт и взять столько же' });
    choice(state, p, 'Эффективность', opts, 'card.origEfficiency.pick');
};
OPS['card.origEfficiency.pick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'room') { next(state, { op: 'room.action', player: p.id, then: BACK }); return; }
    ask(state, { kind: 'cards', player: p.id, title: 'Эффективность: какие карты сбросить?', cards: [...p.hand], min: 1, max: p.hand.length }, { op: 'card.origEfficiency.swap', player: p.id });
};
OPS['card.origEfficiency.swap'] = (state, step) => {
    const p = player(state, step.player);
    for (const c of step.answer) discardCard(state, p, c);
    drawCards(state, p, step.answer.length);
    next(state, BACK);
};

// --- Convict ---------------------------------------------------------------------------------------
OPS['card.origShortTemper'] = (state, step) => {
    const p = player(state, step.player);
    const rs = room(state, p.room); const had = rs.malfunction; rs.malfunction = false;
    const ra = roomActionAvailable(state, p); rs.malfunction = had;
    const noise = { op: 'noise.roll', player: p.id, room: p.room };
    if (!ra.ok) { log(state, 'Комнату использовать нельзя: ' + ra.reason, 'minor'); next(state, noise, BACK); return; }
    next(state, { op: 'room.action', player: p.id, then: { op: 'card.origShortTemper.noise', player: p.id } });
};
OPS['card.origShortTemper.noise'] = (state, step) => { const p = player(state, step.player); next(state, { op: 'noise.roll', player: p.id, room: p.room }, BACK); };
OPS['card.origCatchThis'] = (state, step) => {
    const p = player(state, step.player);
    choice(state, p, 'Лови! Какой тяжёлый предмет сбросить?', p.items.filter(i => ITEMS[i.item].kind === 'heavy' && !dropLocked(i.item)).map(i => ({ id: i.uid, item: i.item, label: ITEMS[i.item].name })), 'card.origCatchThis.pick');
};
OPS['card.origCatchThis.pick'] = (state, step) => {
    const p = player(state, step.player);
    const inst = p.items.find(i => i.uid === step.answer);
    if (inst) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); log(state, pname(p) + ' швыряет «' + ITEMS[inst.item].name + '».', 'action'); }
    next(state, { op: 'move.start', player: p.id, noAttacks: true, then: BACK });
};
OPS['card.origColdCalculation'] = (state, step) => {
    const p = player(state, step.player);
    if (!others(state, p, p.room).length) { log(state, 'Холодный расчёт: в комнате нет другого персонажа.', 'minor'); next(state, BACK); return; }
    next(state, { op: 'move.start', player: p.id, noAttacks: true, then: { op: 'card.origColdCalculation.door', player: p.id, from: p.room } });
};
OPS['card.origColdCalculation.door'] = (state, step) => {
    const p = player(state, step.player);
    const exit = state.ship.rooms[p.room].exits.find(e => e.to === step.from);
    const c = exit && state.ship.corridors[exit.corridor];
    if (c && c.door === 'open') { c.door = 'closed'; log(state, pname(p) + ' закрывает за собой дверь ' + c.id + '.', 'event'); }
    next(state, BACK);
};
OPS['card.origBash'] = (state, step) => next(state, { op: 'melee.start', player: step.player, bonusHits: 1, then: BACK });

// --- Medic -----------------------------------------------------------------------------------------
OPS['card.origInjection'] = (state, step) => {
    const p = player(state, step.player);
    const gun = (p.items || []).find(i => INJECTOR_KEYS.includes(i.item) && availableAmmo(p, i) > 0);
    if (!gun) { log(state, 'Инъектор пуст.', 'minor'); next(state, BACK); return; }
    const all = [p, ...others(state, p, p.room)];
    choice(state, p, 'Инъекция: кому?', all.map(o => ({ id: String(o.id), label: pname(o) })), 'card.origInjection.who', { gun: gun.uid });
};
OPS['card.origInjection.who'] = (state, step) => {
    const p = player(state, step.player); const t = player(state, Number(step.answer));
    const gun = p.items.find(i => i.uid === step.gun); if (gun) spendAmmo(p, gun, 1);
    const opts = [{ id: 'draw', label: pname(t) + ' берёт 3 карты действий' }];
    if (t.hand.length) opts.push({ id: 'contam', label: pname(t) + ' сбрасывает 1 карту и получает 1 заражение' });
    ask(state, { kind: 'choice', player: p.id, title: 'Инъекция: эффект', options: opts }, { op: 'card.origInjection.do', player: p.id, target: t.id });
};
OPS['card.origInjection.do'] = (state, step) => {
    const t = player(state, step.target);
    if (step.answer === 'draw') { drawCards(state, t, 3); next(state, BACK); return; }
    ask(state, { kind: 'cards', player: t.id, title: 'Инъекция: сбросьте 1 карту', cards: [...t.hand], min: 1, max: 1 }, { op: 'card.origInjection.contam', player: t.id });
};
OPS['card.origInjection.contam'] = (state, step) => {
    const t = player(state, step.player);
    for (const c of step.answer) discardCard(state, t, c);
    gainContamination(state, t, 1);
    next(state, BACK);
};
const greenHere = (state, p) => { const t = tileOf(state, p.room); return !!(t && ROOM_TILES[t].items.includes('green')); };
OPS['card.origHealer'] = (state, step) => {
    const p = player(state, step.player);
    const opts = [];
    for (const o of [p, ...others(state, p, p.room)]) opts.push(...woundChoiceOptions(state, o, o.id + ':', ' — ' + pname(o)));
    choice(state, p, 'Лекарь: обработать тяжёлую травму или вылечить обработанную?', opts, 'card.origHealer.pick');
};
OPS['card.origHealer.pick'] = (state, step) => {
    const p = player(state, step.player);
    const a = String(step.answer); const i = a.indexOf(':');
    const t = player(state, Number(a.slice(0, i)));
    applyWoundChoice(state, t, a.slice(i + 1));
    if (greenHere(state, p)) drawCards(state, t, 1);
    next(state, BACK);
};
OPS['card.origFirstAid'] = (state, step) => {
    const p = player(state, step.player);
    const all = [p, ...others(state, p, p.room)];
    if (all.length === 1) { healOrBandage(state, p, p, BACK, greenHere(state, p)); return; }
    choice(state, p, 'Первая помощь: кому?', all.map(o => ({ id: String(o.id), label: pname(o) })), 'card.origFirstAid.who');
};
OPS['card.origFirstAid.who'] = (state, step) => {
    const p = player(state, step.player);
    healOrBandage(state, p, player(state, Number(step.answer)), BACK, greenHere(state, p));
};
