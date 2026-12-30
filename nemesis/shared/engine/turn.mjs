import { isAdultEquivalent, hasAttackTarget, taserTargets, robotEnergy, spendRobotEnergy, findGear, REVOLVER_KEYS, SOLDIER_RIFLE_KEYS } from './core.mjs';
// turn.mjs — Player Phase: turns, the main action prompt and dispatch to the action procedures.

import { OPS, ask, next, later, log, player, pname, removeCardFromGame, intrudersIn, inCombat, turnOrder, cardDef, isContam, payableCards,
    discardCard, payCost, tileOf, room, roomName, handLimit, heavyCount, loseHealth, gainContamination, drawCards, restoreHealth,
    HEAVY_NAMES, itemDef, healthState, activePlayers, fx, playersInRoom, corridorsOf, computerHere, HIBERNATION_TIME,
    maxAllowedHealth, origWounds } from './core.mjs';
import { isReduxCarnomorphs } from '../dlc.mjs';
import { repairOptions } from './actions.mjs';
import { ITEMS, dropLocked, CHARACTERS, OBJECTIVES, WOUNDS, FEATS, objectiveTextOf, hasOpenQuest, canLoadWith } from '../data/cards.mjs';
import { ROOM_TILES } from '../ship.mjs';
import { tileName } from '../ship.mjs';
import { canFire, availableAmmo } from './combat.mjs';
import { mutationActionAvailability } from './carnomorph-mutations.mjs';
import { isOriginal, originalDrawPhase } from './original.mjs';
import { intruderPlayerPhaseStart, isIntruderPlayer } from './intruder-player.mjs';
import { roomActionAvailable, roomActionCost } from './rooms.mjs';
import { craftStatus } from './items.mjs';

OPS['phase.player'] = (state) => {
    state.phase = 'player';
    for (const p of state.players) { p.passed = p.status !== 'active'; p.movedThisRound = false; p.firstShotUsed = false; p.rifleDrawUsed = false; p.adrenalineTurn = false; p.noAttacks = false; }
    state.turnCursor = -1;
    log(state, '— Раунд ' + state.round + ': фаза игроков —', 'phase');
    // Original p. 10, step 2 (Redux passes it in the Cleanup phase): after the cards are drawn the
    // First Player token moves clockwise; the first round skips this step.
    if (state.round > 1) passFirstPlayerToken(state);
    // Original rules, p. 10: the round opens with every character drawing up to five cards.
    if (isOriginal(state) && state.round > 1) originalDrawPhase(state);
    intruderPlayerPhaseStart(state);
    next(state, { op: 'turn.start' });
};

/** p. 10 step 2: the First Player token goes to the player on the left, i.e. the next seat in
 *  clockwise order. Dead, hibernating and escaped seats are skipped; with nobody left it stays put. */
export function passFirstPlayerToken(state) {
    const seat = state.seating || state.players.map(p => p.id);
    const n = seat.length;
    const from = Math.max(0, seat.indexOf(state.firstPlayer));
    for (let k = 1; k <= n; k++) {
        const p = state.players[seat[(from + k) % n]];
        if (p && p.status === 'active' && p.id !== state.firstPlayer) {
            state.firstPlayer = p.id;
            log(state, 'Жетон Первого Игрока переходит к ' + pname(p) + '.', 'info');
            return p;
        }
    }
    return null;
}

OPS['turn.start'] = (state) => {
    state.turnSeq = (state.turnSeq || 0) + 1;
    if (state.selfDestruct > 0) fx(state, { type: 'sdBeep', count: state.selfDestruct });
    const order = turnOrder(state);
    let found = null;
    for (let k = 1; k <= order.length; k++) {
        const idx = (state.turnCursor + k) % order.length;
        const p = order[idx];
        if ((p.status === 'active' || isIntruderPlayer(state, p)) && !p.passed) { found = idx; break; }
    }
    if (found === null) { next(state, { op: 'phase.intruder' }); return; }
    state.turnCursor = found;
    const p = order[found];
    state.current = p.id;
    if (isIntruderPlayer(state, p)) { log(state, 'Ход: ' + pname(p) + ' (за Чужих).', 'turn'); next(state, { op: 'ip.turn' }); return; }
    // "First Shot in your Turn" (Soldier's Gun, Sawed-Off) and "once per Turn" (Scout's Rifle)
    // are per turn, not per round: a player takes several turns in a round.
    p.firstShotUsed = false; p.rifleDrawUsed = false; p.surgeUsed = false;
    state.actionsLeft = 2;
    p.adrenalineTurn = false;
    log(state, 'Ход: ' + pname(p) + '.', 'turn');
    if (p.pod) { next(state, { op: 'pod.turn', player: p.id }); return; }
    if (p.laika && p.laikaRound !== state.round) { next(state, { op: 'laika.offer', player: p.id, then: { op: 'turn.choose' } }); return; }
    next(state, { op: 'turn.choose' });
};

OPS['turn.choose'] = (state) => {
    // Escape Master (Redux mutation) resolves a drawn card as a reaction to an attack while
    // Moving. Card effects finish on this op, so replay the parked attack before the menu or any
    // other queued reaction can take over.
    if (state.pendingFleeAttacks && state.pendingFleeAttacks.length) {
        const step = state.pendingFleeAttacks.shift();
        const p = step && player(state, step.player);
        if (p && p.status === 'active') next(state, step);
        return;
    }
    // p. 1: an action is fully resolved before the next action may be chosen. Handlers that
    // return to the menu while mandatory procedures are still queued (a Knowledge threshold,
    // a Queen Health card, a hand-capacity check) must not overtake them. Defer the menu to the
    // end of the queue instead of prompting early.
    if (state.queue.some(step => step.op !== 'turn.choose')) {
        later(state, { op: 'turn.choose' });
        return;
    }
    const p = player(state, state.current);
    if (p.status !== 'active' || p.passed) { next(state, { op: 'turn.end' }); return; }
    if (state.actionsLeft <= 0 && !p.adrenalineTurn) { next(state, { op: 'turn.end' }); return; }
    const menu = buildMenu(state, p);
    ask(state, { kind: 'turn', player: p.id, title: 'Ваш ход — действий осталось: ' + (p.adrenalineTurn ? '∞' : state.actionsLeft), ...menu },
        { op: 'turn.do', player: p.id });
};

export function buildMenu(state, p) {
    const combat = inCombat(state, p);
    const rs = room(state, p.room);
    const tile = tileOf(state, p.room);
    const payable = payableCards(p).length;
    const moveCost = 1 + (p.wounds.includes('knee') && !p.movedThisRound ? 1 : 0) + (p.wounds.includes('leg') && combat ? 1 : 0);
    const actions = [];
    const add = (id, label, cost, ok, reason) => actions.push({ id, label, cost, enabled: ok && payable >= cost, reason: !ok ? reason : payable < cost ? 'Не хватает карт' : '' });
    // Field Data "Containment" reaction: ignore the "not in combat" requirement once
    const containment = p.hand.find(c => (cardDef(state, c) || {}).reactionToo === 'containmentReaction');
    const noCombatOk = !combat || !!containment;

    add('move', 'Перемещение', moveCost, true);
    // The destination needs one corridor without a token — the token has to go somewhere. Which one
    // of the corridors is picked swings open in noise.place, where a corridor that already carries a
    // token is a legal choice and means an encounter.
    const carefulDest = state.ship.rooms[p.room].exits.some(e => corridorsOf(state, e.to).some(c => !(c.id === 'tech' ? state.ship.techNoise : state.ship.corridors[c.id].noise)));
    add('careful', 'Осторожное перемещение', moveCost + 1, noCombatOk && carefulDest, !noCombatOk ? 'Нельзя в бою' : 'Вокруг всех соседних комнат уже шум');
    const weapons = p.items.filter(i => canFire(p, i));
    const sniperHere = weapons.some(i => ITEMS[i.item].weapon.sniper);
    const germHere = state.enemySet === 'chytrids' && !!rs.chyGerm;
    const nearbyTarget = sniperHere && state.ship.rooms[p.room].exits.some(e => state.ship.corridors[e.corridor].door !== 'closed' && (intrudersIn(state, e.to).length || (state.enemySet === 'chytrids' && room(state, e.to).chyGerm)));
    add('shoot', 'Стрелять', 1, (combat || germHere || nearbyTarget) && weapons.length > 0, !weapons.length ? 'Нет заряженного оружия' : 'Нет чужих в комнате');
    add('melee', 'Ближний бой', 1, combat || germHere, 'Нет чужих в комнате');
    const objs = rs.objects.length > 0;
    // Hands full is no longer a hard "no": the pickup prompt offers to free a slot (dropping is free).
    add('pickup', 'Поднять тяжёлый объект', 1, objs && noCombatOk, !objs ? 'В комнате нет объектов' : 'Нельзя в бою');
    const others = state.players.filter(o => o.id !== p.id && o.status === 'active' && o.room === p.room && !o.pod);
    add('trade', 'Передать предмет', 1, others.length > 0 && noCombatOk && (p.items.length + p.heavy.length) > 0, !noCombatOk ? 'Нельзя в бою' : others.length ? 'Нечего передать' : 'Нет других персонажей');
    // The Computer action (a card from the Computer Action deck) is Redux-only: in the 2018 game the
    // room's printed action is what a character performs, and it is the «Действие комнаты» entry.
    const comp = state.rules !== 'original' && computerHere(state, p);
    if (state.rules !== 'original') {
        add('computer', 'Компьютер', 1, !!comp && !rs.malfunction && !!state.computerCard && noCombatOk, !comp ? 'Нет компьютера' : rs.malfunction ? 'Поломка' : !state.computerCard ? 'Нет карты' : 'Нельзя в бою');
    }
    const ra = roomActionAvailable(state, p);
    add('room', 'Действие комнаты' + (tile ? ': ' + tileName(tile, state.rules) : ''), roomActionCost(state, p), ra.ok, ra.reason);
    // «Создание предмета» (original rules, p. 13): 1 Action card, components from the inventory.
    const craft = craftStatus(state, p);
    add('craft', 'Создать предмет', 1, craft.options.length > 0, craft.reason);
    const closedQuest = (p.quests || []).find(q => !q.open);
    if (closedQuest) {
        const qd = ITEMS[closedQuest.item];
        // `OPS['quest.open']` is the authority on the printed shirt; the menu only mirrors its gates.
        // A Redux card prints extra hoops (a Room without Intruders, a marker paid off an item) that
        // the 2018 cards do not have.
        const orig = state.rules === 'original';
        const where = !qd.questRoom || qd.questRoom === 'any' ? null : qd.questRoom;
        const here = !where || (qd.questRoom === 'engine' ? (tile === 'engine' || tile === 'engineRoom') : where === tile);
        let ok = here, reason = !here ? 'Нужна комната «' + ((ROOM_TILES[where] || {}).name || where) + '»' : '';
        if (ok && qd.questTime && state.time !== qd.questTime) {
            ok = false; reason = 'Нужно деление №' + qd.questTime + ' Трека Времени';
        }
        if (ok && !orig && qd.questComputer && (!computerHere(state, p) || rs.malfunction)) {
            ok = false; reason = 'Нужен компьютер без поломки';
        }
        if (ok && !orig && qd.questBlue && state.time > HIBERNATION_TIME) {
            ok = false; reason = 'Маркер времени должен быть в синей зоне (≤ ' + HIBERNATION_TIME + ')';
        }
        if (ok && qd.questDiscard && !p.items.some(i => i.item === qd.questDiscard)) {
            ok = false; reason = 'Нужен предмет «' + ((ITEMS[qd.questDiscard] || {}).name || qd.questDiscard) + '» для сброса';
        }
        if (ok && !orig && qd.questGreen && !p.items.some(i => ITEMS[i.item] && ITEMS[i.item].deck === 'green')) {
            ok = false; reason = 'Нужен зелёный предмет (медицина) для сброса';
        }
        if (ok && qd.questEnergy && !p.items.some(i => i.item === 'energyCharge')) {
            ok = false; reason = 'Нужен предмет «Заряд энергии»';
        }
        if (ok && !orig && intrudersIn(state, p.room).length) {
            ok = false; reason = 'В комнате не должно быть чужих';
        }
        add('quest', 'Открыть квестовый предмет: «' + ((state.rules === 'original' && qd.origName) || qd.name) + '»', 1, ok, reason);
    }
    if (state.enemySet === 'carnomorphs' && p.mutationCard) {
        const mutation = mutationActionAvailability(state, p);
        if (mutation) actions.push({ id: 'mutation', label: mutation.label, cost: 0, enabled: mutation.ok, reason: mutation.reason });
    }
    add('pass', 'Спасовать', 0, true);
    // Redux lets a player pick one of the two Objectives at any time as a free action. The 2018
    // rules only allow it at the FIRST CONTACT (p. 12): the engine forces that choice the moment the
    // first Intruder miniature appears, so no menu entry is offered here under the original rules.
    if (p.objectives.length === 2 && state.rules !== 'original') {
        actions.push({ id: 'objective', label: 'Выбрать цель (бесплатно)', cost: 0, enabled: true, reason: '' });
    }
    // Soldier «Натиск» (printed): 1 Light Wound buys one more Action this round.
    if (p.charId === 'soldier' && !p.surgeUsed) actions.push({ id: 'surge', label: 'Натиск: +1 действие за 1 лёгкую рану', cost: 0,
        enabled: p.health > 1, reason: p.health > 1 ? '' : 'Нельзя потратить последнее здоровье' });
    // Cards printed «нельзя передать или сбросить» (Laika, the Robot, Cuffs, the Wheelchair…)
    // never make the drop action: an empty «Что выбросить?» prompt used to be unreachable-cancel.
    if (droppableItems(p).length) actions.push({ id: 'drop', label: 'Выбросить предмет (бесплатно)', cost: 0, enabled: true, reason: '' });

    const cards = p.hand.map(c => {
        const d = cardDef(state, c);
        if (!d || d.contamination) return { id: c, enabled: false, reason: 'Заражение' };
        if (d.reaction) return { id: c, enabled: false, reason: 'Реакция — играется автоматически' };
        if (d.noCombat && combat && !(containment && containment !== c)) return { id: c, enabled: false, reason: 'Нельзя в бою' };
        const req = cardRequirement(state, p, d);
        if (req) return { id: c, enabled: false, reason: req };
        // Containment is spent to lift the restriction and cannot also pay this card's cost.
        const available = payable - (d.noCombat && combat && containment && containment !== c ? 1 : 0);
        const enough = available >= (d.cost || 1) + extraCost(state, p, d);
        return { id: c, enabled: enough, reason: enough ? '' : 'Не хватает карт' };
    });
    const items = [...p.items, ...(p.armor ? [p.armor] : [])].filter(i => ITEMS[i.item].use).map(i => {
        const d = ITEMS[i.item];
        const cost = (d.free ? 0 : 1) + (p.wounds.includes('hand') && !d.free ? 1 : 0);
        if (i.broken) return { uid: i.uid, enabled: false, reason: 'Поломка', cost };
        if (d.noCombat && !noCombatOk) return { uid: i.uid, enabled: false, reason: 'Нельзя в бою', cost };
        const req = itemRequirement(state, p, i);
        return { uid: i.uid, enabled: !req && payable >= cost, reason: req || (payable < cost ? 'Не хватает карт' : ''), cost };
    });
    return { actions, cards, items };
}

function extraCost(state, p, d) {
    const printed = ({ coveringFire: 1, forcingFire: 1, scavenging: 1, techCorridors: 1, duckAndCover: 1, neurotoxicGas: 1, feelOfDark: 1, facilityTour: 1, fdEvasive: 1, fdHunker: 1, fdQuickHands: 1, fdReposition: 1 })[d.effect] || 0;
    // These Field Data effects always move the Character. Serious Wounds add their printed
    // surcharge to any Action that moves: Knee on the first Move this round, Leg when leaving
    // a room containing Intruders. Basic Move actions calculate the same surcharge separately.
    if (d.effect === 'fdEvasive' || d.effect === 'fdReposition')
        return printed + (p.wounds.includes('knee') && !p.movedThisRound ? 1 : 0)
            + (p.wounds.includes('leg') && inCombat(state, p) ? 1 : 0);
    return printed;
}

function cardRequirement(state, p, d) {
    const rs = room(state, p.room), tile = tileOf(state, p.room);
    if (d.robot && robotEnergy(p) <= 0) return 'У Робота нет энергии';
    switch (d.effect) {
        case 'search': case 'scavenging': {
            const originalBase = state.rules === 'original';
            const hasOriginalSearch = r => !!(r && state.roomState[r] && state.roomState[r].itemsLeft > 0 && tileOf(state, r) !== 'contaminated');
            if (originalBase && !hasOriginalSearch(p.room)
                && !(p.charId === 'bounty' && hasOpenQuest(p, 'canineUpgrades') && p.laika && p.laika !== 'board' && hasOriginalSearch(p.laika))) return 'В комнате закончились предметы';
            if (p.charId === 'bounty' && hasOpenQuest(p, 'canineUpgrades') && p.laika && p.laika !== 'board' && p.laika !== p.room) {
                const laikaTile = tileOf(state, p.laika);
                const laikaHasItems = laikaTile && ROOM_TILES[laikaTile].items.length > 0;
                const hereHasItems = tile && ROOM_TILES[tile].items.length > 0;
                if (!hereHasItems && !laikaHasItems) return 'В комнате нет предметов';
                return '';
            }
            if (!tile || !ROOM_TILES[tile].items.length) return 'В комнате нет предметов';
            if (d.effect === 'scavenging' && rs.malfunction) return 'Поломка в комнате';
            return '';
        }
        case 'weakSpot': return hasAttackTarget(state, p.room) ? '' : 'Нет цели для атаки';
        case 'scoutAdrenaline': return inCombat(state, p) ? '' : 'Только в комнате с чужим';
        case 'coveringFire': return p.items.some(i => ITEMS[i.item].weapon && availableAmmo(p, i) >= 2 && !i.broken) ? '' : 'Нужно 2 патрона';
        case 'forcingFire': return p.items.some(i => ITEMS[i.item].weapon && availableAmmo(p, i) >= 1 && !i.broken) ? (intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i)) ? '' : 'Нет взрослого чужого') : 'Нужен патрон';
        case 'myLittleFriend': return findGear(p, SOLDIER_RIFLE_KEYS) && !findGear(p, SOLDIER_RIFLE_KEYS).broken ? '' : 'Нет винтовки солдата';
        case 'distraction': return p.items.length ? '' : 'Нет предмета для сброса';
        case 'techCorridors': return state.ship.rooms[p.room].tech ? '' : 'Нет входа в тех. коридоры';
        case 'fdPrecision': return hasAttackTarget(state, p.room) && p.items.some(i => canFire(p, i)) ? '' : 'Нужно оружие и чужой';
        case 'fdAsymptomatic': return p.hand.some(isContam) ? '' : 'Нет заражений в руке';
        case 'fdInsight': {
            const hasNest = tileOf(state, p.room) === 'nest';
            const hasAdult = intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i));
            // Repelling costs an extra Action card after the card itself is played; Nest use does not.
            return hasNest || (hasAdult && payableCards(p).length >= 2) ? '' : 'Нет допустимого эффекта или карты для доплаты';
        }
        case 'fdQuickHands': return tile && ROOM_TILES[tile].items.length ? '' : 'В комнате нет предметов';
        case 'fdReposition': return state.ship.rooms[p.room].exits.some(e => state.ship.corridors[e.corridor].door !== 'closed' && intrudersIn(state, e.to).length) ? '' : 'Нет чужого в соседней комнате';
        case 'fdSafety': return playersInRoom(state, p.room).length > 1 ? '' : 'Нет другого персонажа в комнате';
        case 'fdDamage': return Object.values(state.roomState).some(r => r.malfunction)
            || state.ship.rooms[p.room].kind === 'engine'
            || Object.values(state.ship.corridors).some(c => c.id !== 'tech' && c.door !== undefined)
            ? '' : 'Нет поломки, двигателя или двери для действия';
        case 'ingenuity': return '';
        case 'recharge': return p.items.some(i => i.item === 'smartGun') ? '' : 'Нет умного пистолета';
        case 'reload': return findGear(p, REVOLVER_KEYS) ? '' : 'Нет револьвера';
        case 'fanning': return findGear(p, REVOLVER_KEYS) && availableAmmo(p, findGear(p, REVOLVER_KEYS)) > 0 && !findGear(p, REVOLVER_KEYS).broken ? (inCombat(state, p) ? '' : 'Нет чужих') : 'Револьвер пуст';
        case 'bash': return hasAttackTarget(state, p.room) ? '' : 'Нет цели для атаки';
        case 'roboticPunch': return inCombat(state, p) ? '' : 'Нет чужих';
        case 'shriek': return intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i)) ? '' : 'Нет взрослого чужого';
        case 'stun': {
            const canStunPlayer = playersInRoom(state, p.room).some(o => o.id !== p.id && o.status === 'active' && o.hand.length <= 3 && !o.passed);
            const canRepel = intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i)) && p.items.some(i => ITEMS[i.item].weapon);
            return canStunPlayer || canRepel ? '' : 'Нет персонажа с ≤3 картами в комнате или взрослого чужого с оружием для поломки';
        }
        case 'neurotoxicGas': return p.items.some(i => ITEMS[i.item].deck === 'green') ? '' : 'Нужен зелёный предмет';
        case 'catchThis': return p.items.some(i => ITEMS[i.item].kind === 'heavy' && !dropLocked(i.item)) ? '' : 'Нет тяжёлого предмета';
        case 'tacticalMove': return p.items.some(i => ITEMS[i.item].weapon && availableAmmo(p, i) > 0 && !i.broken) ? '' : 'Нужен патрон';
        case 'intimidate': return state.players.some(o => o.id !== p.id && o.status === 'active' && o.room === p.room && !o.pod) ? '' : 'Нет других персонажей';
        case 'determination': return rs.malfunction || rs.fire ? 'Поломка или огонь в комнате' : '';
        case 'intranet': case 'riskAssessment': return computerHere(state, p) && !rs.malfunction ? '' : 'Нужен компьютер без поломки';
        case 'neuralink': return state.computerCard ? '' : 'Нет карты компьютера';
        case 'cleanUp': return rs.malfunction || rs.fire ? '' : 'Нет поломки или огня';
        case 'synthesizedDrugs': return tile && ROOM_TILES[tile].items.includes('green') && !rs.malfunction && !rs.fire ? '' : 'Нужна зелёная комната без поломки и огня';
        case 'fieldSurgery': return state.players.some(o => o.status === 'active' && o.room === p.room && o.wounds.length) ? '' : 'Нет тяжёлых травм';
        case 'weirdMetabolism': return p.hand.some(isContam) || rs.objects.length ? '' : 'Нет заражения и объектов';
        case 'protocolOverride': { const u = p.items.find(i => i.item === 'ups') || (p.quests || []).find(i => i.item === 'ups'); return u && (u.charge ?? 0) > 0 ? '' : 'Нет жетонов ИБП'; }
        case 'emotionScanner': case 'lendAHand': case 'command': case 'wouldYouKindly': return '';
        default: return '';
    }
}

export function itemRequirement(state, p, it) {
    const d = ITEMS[it.item], rs = room(state, p.room), tile = tileOf(state, p.room);
    const comp = tile && ROOM_TILES[tile].computer;
    switch (d.use) {
        case 'selfDestructKey': case 'toggleSelfDestruct': case 'logCodes': case 'engineKey':
            if (d.use === 'engineKey') return '';
            return comp && !rs.malfunction ? '' : 'Только у компьютера без поломки';
        case 'cables': {
            const reloadable = p.items.some(i => ITEMS[i.item].weapon && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'cables'));
            return reloadable || (computerHere(state, p) && rs.malfunction) ? '' : 'Нет оружия для зарядки или неисправного компьютера';
        }
        case 'ductTape':
            return rs.malfunction || state.ship.rooms[p.room].kind === 'engine' || heavyCount(p) >= 2
                ? '' : 'Нечего ремонтировать/склеивать';
        case 'tools':
            return rs.malfunction || state.ship.rooms[p.room].kind === 'engine' || (p.quests || []).some(q => !q.open)
                ? '' : 'Нет ремонта, двигателя или закрытого квестового предмета';
        case 'cartridge': {
            const gun = findGear(p, REVOLVER_KEYS);
            return gun && gun.ammo < ITEMS[gun.item].weapon.max ? '' : 'Нет незаряженного револьвера';
        }
        case 'flashbangMove':
            return state.ship.rooms[p.room].exits.some(e => state.ship.corridors[e.corridor].door !== 'closed')
                ? '' : 'Нет доступного коридора для перемещения';
        case 'glowstick':
            return hasAttackTarget(state, p.room) || state.ship.rooms[p.room].exits.some(e =>
                state.ship.corridors[e.corridor].door !== 'closed' && !room(state, e.to).explored)
                ? '' : 'Нет цели для ближнего боя или неразведанной комнаты';
        case 'energyCharge': {
            const canOpenDoor = Object.values(state.ship.corridors).some(c => c.door !== 'destroyed');
            const canReloadWeapon = p.items.some(i => ITEMS[i.item].weapon && i.ammo < ITEMS[i.item].weapon.max
                && !ITEMS[i.item].weapon.grenadeOnly && canLoadWith(i.item, 'energyCharge'))
                || [...p.items, p.armor].some(i => i && ITEMS[i.item].ammoMax && i.ammo < ITEMS[i.item].ammoMax);
            return canOpenDoor || canReloadWeapon ? '' : 'Нет двери или оружия для энергозаряда';
        }
        case 'nemesisPlans':
            return Object.keys(state.ship.rooms).some(r => !room(state, r).explored) ? '' : 'Все комнаты уже разведаны';
        case 'detonator':
            return Object.keys(state.ship.rooms).some(r => {
                const t = tileOf(state, r); return t && ROOM_TILES[t].items.includes('red');
            }) ? '' : 'Нет разведанной комнаты с военным снаряжением';
        case 'engEquip':
            // Local markers only (rules 1.1); the Door branch stays ship-wide.
            return rs.malfunction || rs.fire || Object.values(state.ship.corridors).some(c => c.door !== 'destroyed')
                ? '' : 'Нет поломки, пожара или доступной двери';
        case 'repelAdult':
            return intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i)) ? '' : 'В комнате нет взрослого чужого';
        case 'evacKey': return tile === 'evacA' || tile === 'evacB' ? '' : 'Только в эвакуационном отсеке';
        case 'techPlan': return state.ship.rooms[p.room].tech ? '' : 'Нужен вход в тех. коридоры';
        case 'probeArm': return !intrudersIn(state, p.room).length ? 'В комнате нет чужих' : (it.charge ?? ITEMS.probeArm.markers) <= 0 ? 'На предмете жетон поломки' : '';
        case 'grenade': {
            const ok = [p.room, ...state.ship.rooms[p.room].exits.map(e => e.to)].some(r => intrudersIn(state, r).length || room(state, r).objects.some(o => o.type === 'egg') || (tileOf(state, r) === 'nest' && state.nestEggs > 0));
            if (p.items.some(i => ITEMS[i.item].weapon && ITEMS[i.item].weapon.grenadeOnly && i.ammo < ITEMS[i.item].weapon.max)) return '';
            return ok ? '' : 'Нет цели рядом';
        }
        case 'secControl': return Object.keys(state.ship.rooms).some(r => intrudersIn(state, r).length && tileOf(state, r) && ROOM_TILES[tileOf(state, r)].items.includes('red')) ? '' : 'Нет комнаты с военным снаряжением и чужими';
        case 'reagent': return '';
        case 'extinguisher': return rs.fire || intrudersIn(state, p.room).length ? '' : 'В комнате нет пожара или чужого';
        case 'taser': {
            const targets = taserTargets(state, p);
            // Using the item costs one card (two with a Hand wound); a lone user
            // must still have a card to discard if they choose themselves as target.
            const cost = 1 + (p.wounds.includes('hand') ? 1 : 0);
            return targets.intruders.length || targets.players.some(o => o.id !== p.id || o.hand.length > cost) ? '' : 'Нет цели в комнате';
        }
        case 'medkit': case 'woundOrHeal2': {
            if (p.charId === 'android') return 'Синтетик не может лечиться этим предметом';
            // 14.8: a healing Item may also target another consenting Character in the room, so the
            // user's own board is not the only place a treatable Wound or missing Health can be.
            const canTreat = o => o.wounds.length > 0 || (origWounds(state) && (o.light || 0) > 0) || o.health < maxAllowedHealth(o);
            const targets = [p, ...playersInRoom(state, p.room).filter(o => o.id !== p.id)];
            return targets.some(o => o.status === 'active' && canTreat(o)) ? '' : 'Нет травмы или здоровья для лечения';
        }
        case 'autodoc': return p.charId === 'android' ? 'Синтетик не может использовать Автодок' : '';
        case 'removeContam1': case 'sampleJar': return p.hand.some(isContam) ? '' : 'Нет заражений в руке';
        case 'wrench': return rs.malfunction || rs.fire ? '' : 'Нет поломки или огня';
        case 'pipeMelee': return inCombat(state, p) ? '' : 'Нет чужих';
        case 'torchDoor': return corridorsOf(state, p.room).length ? '' : 'В комнате нет дверей';
        case 'karcher': return rs.fire ? '' : 'В комнате нет огня';
        case 'cheatCodes': return computerHere(state, p) && !rs.malfunction ? '' : 'Нужен компьютер без поломки';
        case 'surgeryKit': case 'shipCodes': return intrudersIn(state, p.room).length ? 'В комнате не должно быть чужих' : '';
        case 'research': return intrudersIn(state, p.room).length ? 'В комнате есть чужие' : !rs.objects.length ? 'В комнате нет тяжёлого объекта' : '';
        default: return '';
    }
}

/** Utility Vest's free second Item use follows the same live requirements as the Item menu. */
function vestSecondCandidates(state, p, used) {
    const candidates = [...p.items, ...(p.armor ? [p.armor] : [])];
    return candidates.filter(i => {
        const d = ITEMS[i.item];
        return i.uid !== used && !i.broken && d?.use && !itemRequirement(state, p, i)
            && !(d.noCombat && inCombat(state, p) && !p.hand.some(c => (cardDef(state, c) || {}).reactionToo === 'containmentReaction'));
    });
}
OPS['vest.second'] = (state, step) => {
    const p = player(state, step.player), back = { op: 'turn.choose' };
    if (step.answer === 'none' || p.status !== 'active') { next(state, back); return; }
    if (step.answer) {
        const inst = vestSecondCandidates(state, p, step.used).find(i => i.uid === step.answer);
        if (!inst) { log(state, pname(p) + ': второй предмет сейчас использовать нельзя.', 'minor'); next(state, back); return; }
        if (ITEMS[inst.item].noCombat && inCombat(state, p)) useContainment(state, p);
        next(state, { op: 'item.use', player: p.id, uid: inst.uid, then: back });
        return;
    }
    const opts = vestSecondCandidates(state, p, step.used).map(i => ({ id: i.uid, item: i.item,
        label: ITEMS[i.item].name, desc: ITEMS[i.item].text }));
    if (!opts.length) { next(state, back); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Разгрузочный жилет: использовать второй предмет бесплатно?',
        options: [{ id: 'none', label: 'Нет' }, ...opts] }, step);
};

OPS['turn.do'] = (state, step) => {
    const p = player(state, step.player);
    const a = step.answer;
    const menu = buildMenu(state, p);
    const back = { op: 'turn.choose' };
    const spend = () => { if (!p.adrenalineTurn) state.actionsLeft--; };

    if (a.action === 'card') {
        const c = menu.cards.find(x => x.id === a.cardId);
        if (!c || !c.enabled) { next(state, back); return; }
        const d = cardDef(state, a.cardId);
        if (d.noCombat && inCombat(state, p)) useContainment(state, p);
        fx(state, { type: 'play', player: p.id, card: a.cardId });
        if (d.removeAfter) removeCardFromGame(state, p, a.cardId); else discardCard(state, p, a.cardId);
        log(state, pname(p) + ' играет карту «' + d.name + '».', 'action');
        if (d.robot) spendRobotEnergy(state, p);
        spend();
        payCost(state, p, (d.cost || 1) - 1 + extraCost(state, p, d), interruptible(state, p, { op: 'card.effect', player: p.id, effect: d.effect, cardId: a.cardId }, 'играет карту «' + d.name + '»'), 'Доплата за карту «' + d.name + '»');
        return;
    }
    if (a.action === 'quest') {
        const q = (p.quests || []).find(x => !x.open);
        if (!q) { next(state, back); return; }
        spend();
        next(state, { op: 'quest.open', player: p.id, uid: q.uid });
        return;
    }
    if (a.action === 'item') {
        const it = menu.items.find(x => x.uid === a.itemId);
        if (!it || !it.enabled) { next(state, back); return; }
        const inst = p.items.find(x => x.uid === a.itemId) || p.armor;
        const d = ITEMS[inst.item];
        if (d.noCombat && inCombat(state, p)) useContainment(state, p);
        log(state, pname(p) + ' использует предмет «' + d.name + '».', 'action');
        fx(state, { type: 'useItem', player: p.id, item: inst.item });
        if (!d.free) spend();
        const vest = p.armor && ITEMS[p.armor.item].vest && !d.free;
        payCost(state, p, it.cost, interruptible(state, p, { op: 'item.use', player: p.id, uid: a.itemId, then: vest ? { op: 'vest.second', player: p.id, used: a.itemId } : undefined }, 'использует «' + d.name + '»', a.itemId), 'Оплата использования «' + d.name + '»');
        return;
    }
    const act = menu.actions.find(x => x.id === a.action);
    if (!act || !act.enabled) { next(state, back); return; }
    switch (a.action) {
        case 'mutation':
            spend();
            next(state, { op: 'mutation.start', player: p.id, then: back });
            return;
        case 'surge': {
            if (p.surgeUsed || p.health <= 1) { next(state, back); return; }
            p.surgeUsed = true;
            log(state, '💪 «Натиск»: ' + pname(p) + ' жертвует 1 здоровье ради третьего действия в этом раунде.', 'action');
            loseHealth(state, p, 1, 'Натиск');
            state.actionsLeft++;
            next(state, back);
            return;
        }
        case 'pass':
            p.passed = true;
            if (isReduxCarnomorphs(state) && p.mutationCard === 'regenerativeTissue') {
                restoreHealth(state, p, 1);
                log(state, '🧬 Регенерирующая ткань: ' + pname(p) + ' восстанавливает 1 здоровье после паса.', 'good');
            }
            log(state, pname(p) + ' пасует.', 'action');
            next(state, { op: 'pass.discard', player: p.id });
            return;
        case 'objective': {
            if (state.rules === 'original') {
                log(state, 'Классические правила: цель выбирается при первом контакте с Чужим, а не по желанию.', 'minor');
                next(state, back);
                return;
            }
            // The deck viewer lets a player start this action by clicking a Feat in the shared pool:
            // the clicked Feat is remembered and taken once the Objective has been kept, so the
            // player is not asked a second time which Feat they wanted.
            const feat = typeof a.feat === 'string' && (state.feats || []).includes(a.feat) ? a.feat : undefined;
            ask(state, { kind: 'choice', player: p.id, secret: true, title: 'Выберите цель, которую оставите (вторая уходит из игры)' + (feat ? ' — затем подвиг «' + FEATS[feat].name + '»' : ''),
                options: p.objectives.map(o => ({ id: o.id, label: OBJECTIVES[o.kind][o.id].name, desc: objectiveText(state, o) })) },
                { op: 'objective.pick', player: p.id, feat });
            return;
        }
        case 'drop': {
            const opts = droppableItems(p).map(i => ({ id: 'item:' + i.uid, item: i.item, label: ITEMS[i.item].name }));
            p.heavy.forEach((h, idx) => opts.push({ id: 'heavy:' + idx, label: HEAVY_NAMES[h.type] }));
            ask(state, { kind: 'choice', player: p.id, title: 'Что выбросить?', options: opts, cancel: true }, { op: 'drop.choice', player: p.id });
            return;
        }
        case 'move': case 'careful':
            if (a.action === 'careful' && inCombat(state, p)) useContainment(state, p);
            spend();
            // Destination first, payment second (the noise roll comes after both). A click on a room on
            // the board already knows the destination — pass it on so the room prompt is skipped.
            next(state, { op: 'move.start', player: p.id, careful: a.action === 'careful', pay: act.cost,
                dest: typeof a.dest === 'string' ? a.dest : undefined });
            return;
        case 'shoot':
            spend();
            payCost(state, p, 1, interruptible(state, p, { op: 'shoot.start', player: p.id,
                weapon: typeof a.weapon === 'string' ? a.weapon : undefined,
                target: typeof a.target === 'string' ? a.target : undefined }, 'стреляет'), 'Стрельба: оплата');
            return;
        case 'melee':
            spend();
            payCost(state, p, 1, interruptible(state, p, { op: 'melee.start', player: p.id,
                target: typeof a.target === 'string' ? a.target : undefined }, 'бьёт в ближнем бою'), 'Ближний бой: оплата');
            return;
        case 'pickup':
            spend();
            payCost(state, p, 1, interruptible(state, p, { op: 'pickup.start', player: p.id,
                object: a.object != null ? Number(a.object) : undefined,
                free: a.free === undefined ? undefined : (a.free || null) }, 'поднимает объект'), 'Поднять объект: оплата');
            return;
        case 'trade':
            if (inCombat(state, p)) useContainment(state, p);
            spend();
            payCost(state, p, 1, interruptible(state, p, { op: 'trade.start', player: p.id }, 'передаёт предмет'), 'Передача: оплата');
            return;
        case 'computer':
            if (state.rules === 'original') {
                log(state, 'Классические правила: у компьютера нет отдельного действия — выполняйте действие комнаты.', 'minor');
                next(state, back);
                return;
            }
            spend();
            // `pick` comes from a click on the console: the action is already named, no list is asked.
            payCost(state, p, 1, interruptible(state, p, { op: 'computer.start', player: p.id,
                pick: a.pick ? String(a.pick) : undefined }, 'использует компьютер'), 'Компьютер: оплата');
            return;
        case 'room':
            spend();
            payCost(state, p, act.cost, interruptible(state, p, { op: 'room.action', player: p.id }, 'использует действие комнаты'), 'Действие комнаты: оплата');
            return;
        case 'craft':
            spend();
            payCost(state, p, 1, { op: 'craft.pick', player: p.id, then: back }, 'Создание предмета: оплата');
            return;
    }
    next(state, back);
};

// ---------------------------------------------------------------------------------------------
// "Interruption" reaction: after the acting player has paid, every other character in the room
// holding the card may cancel the effect. The action is still spent and paid for.
// ---------------------------------------------------------------------------------------------
/** Discard the "Containment" card to ignore a "not in combat" requirement. */
function useContainment(state, p) {
    const c = p.hand.find(c => (cardDef(state, c) || {}).reactionToo === 'containmentReaction');
    if (!c) return;
    discardCard(state, p, c);
    log(state, pname(p) + ' играет «Изоляция» (реакция): требование «не в бою» проигнорировано.', 'good');
}
export function interruptible(state, p, then, label, itemUid) {
    // Augmented Body (Redux Convict, printed): "Your Actions and cards cannot be Interrupted."
    if ((p.items || []).some(i => i.item === 'augmentedBody')) return then;
    return { op: 'react.interrupt', player: p.id, label, itemUid, then };
}
const hasEffect = (state, o, eff) => o.hand.find(c => (cardDef(state, c) || {}).effect === eff);
OPS['react.interrupt'] = (state, step) => {
    const p = player(state, step.player);
    const asked = step.asked || [];
    const holder = playersInRoom(state, p.room).find(o => o.id !== p.id && o.status === 'active' && !asked.includes(o.id) && hasEffect(state, o, 'interruption'));
    if (!holder) { next(state, step.then); return; }
    const card = hasEffect(state, holder, 'interruption');
    ask(state, { kind: 'choice', reaction: true, player: holder.id, title: pname(p) + ' ' + step.label + '. Сыграть «Вмешательство» и отменить эффект?', options: [{ id: 'yes', label: 'Да, вмешаться' }, { id: 'no', label: 'Нет' }] },
        { ...step, op: 'react.interruptAns', holder: holder.id, card, asked: [...asked, holder.id] });
};
OPS['react.interruptAns'] = (state, step) => {
    const h = player(state, step.holder);
    const p = player(state, step.player);
    if (step.answer === 'yes' && h.hand.includes(step.card)) {
        discardCard(state, h, step.card);
        log(state, '✋ ' + pname(h) + ' играет «Вмешательство»: ' + pname(p) + ' ' + step.label + ' — эффект отменён (оплата не возвращается).', 'bad');
        if (step.itemUid) {
            const inst = p.items.find(i => i.uid === step.itemUid);
            if (inst && ITEMS[inst.item].oneUse) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[ITEMS[inst.item].deck] = state.itemDiscard[ITEMS[inst.item].deck] || []).push(inst.item); log(state, '«' + ITEMS[inst.item].name + '» сброшен.', 'minor'); }
        }
        next(state, step.cancelTo || { op: 'turn.choose' });
        return;
    }
    next(state, { ...step, op: 'react.interrupt', answer: undefined, holder: undefined, card: undefined });
};

export function objectiveText(state, o) { return objectiveTextOf(OBJECTIVES[o.kind][o.id], state.players, state.enemySet); }

/** First-contact forced choice (original p. 12): ask, then keep the chosen card without the Redux
 *  Feat offer and without returning to the action menu (the interrupted flow continues). */
OPS['objective.force'] = (state, step) => {
    const p = player(state, step.player);
    if (!p.objectives || p.objectives.length !== 2) return;
    if (step.answer !== undefined) {
        const keep = p.objectives.find(o => o.id === step.answer);
        if (!keep) return;
        p.objective = keep; p.objectives = [keep];
        log(state, pname(p) + ' выбирает цель (первый контакт).', 'action');
        return;
    }
    ask(state, { kind: 'choice', player: p.id, secret: true, title: 'Первый контакт! Выберите цель, которую оставите (вторая уходит из игры)',
        options: p.objectives.map(o => ({ id: o.id, label: OBJECTIVES[o.kind][o.id].name, desc: objectiveText(state, o) })) }, step);
};
OPS['objective.pick'] = (state, step) => {
    const p = player(state, step.player);
    const keep = p.objectives.find(o => o.id === step.answer);
    p.objective = keep; p.objectives = [keep];
    log(state, pname(p) + ' выбирает цель.', 'action');
    if (step.feat && (state.feats || []).includes(step.feat)) { next(state, { op: 'feat.pick', player: p.id, answer: step.feat, then: { op: 'turn.choose' } }); return; }
    next(state, { op: 'feat.offer', player: p.id, then: { op: 'turn.choose' } });
};
OPS['drop.choice'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer && step.answer !== 'cancel') dropAnything(state, p, step.answer);
    next(state, { op: 'turn.choose' });
};
/** Items a character may leave on the floor: everything except Laika and the printed
 *  «cannot be traded or dropped» cards. */
export function droppableItems(p) {
    return p.items.filter(i => i.item !== 'laika' && !ITEMS[i.item].noDrop);
}
export function dropAnything(state, p, id) {
    const rs = room(state, p.room);
    if (!id) return;
    if (id.startsWith('item:')) {
        const uid = id.slice(5);
        const i = p.items.findIndex(x => x.uid === uid);
        if (i >= 0) {
            const it = p.items.splice(i, 1)[0];
            const d = ITEMS[it.item];
            (state.itemDiscard[d.deck] = state.itemDiscard[d.deck] || []).push(it.item);
            log(state, pname(p) + ' выбрасывает «' + d.name + '».', 'minor');
        }
    } else {
        const idx = Number(id.slice(6));
        const h = p.heavy.splice(idx, 1)[0];
        if (h) { rs.objects.push(h); log(state, pname(p) + ' оставляет «' + HEAVY_NAMES[h.type] + '» в комнате.', 'minor'); }
    }
}

OPS['pass.discard'] = (state, step) => {
    const p = player(state, step.player);
    if (p.wounds.includes('bleeding')) loseHealth(state, p, 1, 'кровотечение');
    if (p.status === 'active' && p.wounds.includes('guts')) gainContamination(state, p, 1);
    if (p.status !== 'active' || !p.hand.length) { next(state, { op: 'turn.end' }); return; }
    // Passing lets you discard any number of cards, contamination included — but only the ones you
    // select. A contamination card left unselected stays in hand (and still has to be scanned later).
    ask(state, { kind: 'cards', player: p.id, title: 'Пас: можете сбросить любые карты, в том числе заражения', cards: [...p.hand], min: 0, max: p.hand.length },
        { op: 'pass.discard.done', player: p.id });
};
/* The same optional window for a Pass that does not start in the turn menu — the forced Pass after
 * «Ещё одну вещь», waiting inside a pod, Technical Corridors. Contamination is discarded only when
 * it is ticked, exactly as at the ordinary Pass; nothing is swept away behind the player's back. */
OPS['pass.offer'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active' || !p.hand.length) { next(state, { op: 'turn.end' }); return; }
    ask(state, { kind: 'cards', player: p.id, title: 'Пас: можете сбросить любые карты, в том числе заражения',
        cards: [...p.hand], min: 0, max: p.hand.length }, { op: 'pass.discard.done', player: p.id, quiet: true });
};
OPS['pass.discard.done'] = (state, step) => {
    const p = player(state, step.player);
    const chosen = (Array.isArray(step.answer) ? step.answer : []).filter(c => p.hand.includes(c));
    for (const c of chosen) discardCard(state, p, c);
    if (chosen.length) log(state, pname(p) + ' сбрасывает ' + chosen.length + ' карт при пасе.', 'minor');
    // A quiet window belongs to a Pass that was already forced: there is nothing to react to.
    if (step.quiet) { next(state, { op: 'turn.end' }); return; }
    // CEO "Just One More Thing": after you have Passed, draw 1 and take an extra Turn,
    // after which you must Pass.
    const card = p.justOneMoreUsed ? null : p.hand.find(c => (cardDef(state, c) || {}).effect === 'justOneMoreThing');
    if (card) {
        ask(state, { kind: 'choice', reaction: true, player: p.id, title: '«Ещё одну вещь»: возьмите 1 карту и выполните дополнительный ход? После него вы обязаны спасовать.',
            options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] }, { op: 'card.justOneMore', player: p.id, card });
        return;
    }
    next(state, { op: 'turn.end' });
};
OPS['card.justOneMore'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer !== 'yes' || !p.hand.includes(step.card)) { next(state, { op: 'turn.end' }); return; }
    removeCardFromGame(state, p, step.card);
    p.justOneMoreUsed = true; p.justOneMore = true; p.passed = false;
    drawCards(state, p, 1);
    const order = turnOrder(state);
    state.turnCursor = (order.indexOf(p) - 1 + order.length) % order.length;
    log(state, pname(p) + ' играет «Ещё одну вещь»: дополнительный ход, после него — обязательный пас.', 'good');
    next(state, { op: 'turn.start' });
};

OPS['turn.end'] = (state) => {
    const p = player(state, state.current);
    if (p.justOneMore) {
        p.justOneMore = false;
        p.passed = true;
        log(state, pname(p) + ' обязан(а) спасовать после дополнительного хода.', 'action');
        // The forced Pass still lets the player choose what to discard, contamination included.
        next(state, { op: 'pass.offer', player: p.id });
        return;
    }
    // Battle Suit (printed): "You never lose health as a result of a Fire at the End of your Turn."
    const fireProof = !!(p.armor && p.armor.item === 'battleSuit');
    if (p.status === 'active' && !p.pod && room(state, p.room).fire && !p.firePaidThisTurn && !fireProof) {
        loseHealth(state, p, 1, 'пожар в комнате');
    } else if (fireProof && p.status === 'active' && !p.pod && room(state, p.room).fire) {
        log(state, pname(p) + ': боевой костюм не даёт пожару навредить.', 'minor');
    }
    p.firePaidThisTurn = false;
    if (state.enemySet === 'voidseeders' && p.status === 'active' && !p.pod && intrudersIn(state, p.room).some(it => it.type === 'lair')) {
        next(state, { op: 'noise.roll', player: p.id, room: p.room, allowCombat: true }, { op: 'turn.start' });
    } else next(state, { op: 'turn.start' });
};

// Card effects dispatch — implemented in actions.mjs; the op is registered here so the order of
// module loading does not matter.
OPS['card.effect'] = (state, step) => {
    const h = OPS['card.' + step.effect];
    if (!h) { log(state, 'Эффект карты «' + step.effect + '» ещё не реализован: карта сброшена.', 'bad'); next(state, { op: 'turn.choose' }); return; }
    h(state, step);
};

// Escape pod: a character sitting in a pod decides at the start of their turn.
OPS['pod.turn'] = (state, step) => {
    const p = player(state, step.player);
    const pod = state.pods.find(x => x.num === p.pod);
    ask(state, { kind: 'choice', player: p.id, title: 'Вы в спасательной капсуле №' + pod.num + '. Что делаете?', options: [
        { id: 'launch', label: 'Отстрелить капсулу', desc: 'Покинуть корабль: вы больше не участвуете, результат — при подсчёте.' },
        { id: 'wait', label: 'Ждать', desc: 'Остаться в капсуле и спасовать в этом раунде.' },
        { id: 'exit', label: 'Выйти', desc: 'Вернуться в эвакуационный отсек и ходить как обычно.' },
    ] }, { op: 'pod.decide', player: p.id });
};
OPS['pod.decide'] = (state, step) => {
    const p = player(state, step.player);
    const pod = state.pods.find(x => x.num === p.pod);
    if (step.answer === 'launch') {
        for (const pid of pod.occupants) { const o = state.players[pid]; o.status = 'escaped'; o.pod = null; state.finishOrder.push(o.id); log(state, '🚀 ' + pname(o) + ' покидает корабль в капсуле №' + pod.num + '.', 'event'); }
        pod.launched = true; pod.occupants = [];
        next(state, { op: 'turn.end' });
    } else if (step.answer === 'wait') {
        p.passed = true;
        // Waiting in a pod is a Pass: the player still picks what to discard, contamination included.
        next(state, { op: 'pass.offer', player: p.id });
    } else {
        pod.occupants = pod.occupants.filter(x => x !== p.id); p.pod = null;
        log(state, pname(p) + ' выходит из капсулы.', 'action');
        next(state, { op: 'turn.choose' });
    }
};

export { CHARACTERS, WOUNDS, healthState, activePlayers, drawCards, itemDef, roomName };
