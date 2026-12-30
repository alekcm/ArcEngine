import { isAdultEquivalent, robotEnergy, spendRobotEnergy, ORIGINAL_FACE_TEXT, REVOLVER_KEYS } from './core.mjs';
// combat.mjs — intruder attacks, shooting, melee, hits and the Queen's health deck.

import { OPS, ask, next, log, player, pname, intrudersIn, playersInRoom, room, roomName, healthState, loseHealth, loseAttackHealth, gainWound,
    gainContamination, killPlayer, discardCard, COMBAT_DIE, BLUE_DIE, roll, fmtRoll, needDice, fx, removeIntruder, intruderLabel, INTRUDER_RANK, combatDieFor, isOriginal, woundTotal,
    drawCards, placeFire, placeNoise, cardDef, orderIndex, hasAdapt, targetingHandCount, hasWeak, placeMalfunction, removeCardFromGame, infectLarva, heavyCount, handLimit,
    handSlots, dropHeavy, dieId, breakWeapon, isContam, giveSlime, drawBagToken, spawnIntruder, recordTurretEntry } from './core.mjs';
import { repelIntruder, moveOneToward, hyperAttackStep } from './intruders.mjs';
import { countAvailable } from './movement.mjs';
import { originalDealHits, originalApplyWounds, originalAttackEffects, originalShootWounds, originalMeleeWounds } from './original.mjs';
import { ITEMS, dropLocked, hasOpenQuest, connectedTo, QUEEN_CARDS, INTRUDER_NAMES } from '../data/cards.mjs';
import { ATTACK_CARD_BY_ID } from '../data/deck-cards.mjs';
import { RX_CARNOMORPH_BUTCHER_BY_ID } from '../data/carnomorphs-redux.mjs';
import { carnomorphAttackEffects, spawnCarnomorph, killCarnomorph, hasCarnomorphAdaptation, carnPowerCheck, carnDiceCheck } from './carnomorphs.mjs';
import { shuffle } from '../rng.mjs';
import { isReduxCarnomorphs } from '../dlc.mjs';
import { voidPowerCheck, voidAttackEffects, spawnVoid, killVoid, hasVoidWeakness } from './voidseeders.mjs';
import { VOID_ATTACK_CARDS } from '../data/voidseeders.mjs';
import { CHYTRID_ATTACK_CARDS } from '../data/chytrids.mjs';
import { hasChyWeakness, giveChySpore, placeGerminator, placeMycelium, spawnChytrid, killChytrid, damageGerminator, chyPowerCheck } from './chytrids.mjs';

/** A kill printed on an Attack card. Augmented Body (Redux Convict): "You only die from Attacks when
 *  your Health marker reaches the skull; ignore effects from Attacks that would immediately kill you
 *  otherwise" — such a kill is dropped while the character still has Health. */
function killByAttack(state, p, reason) {
    if (p && p.status === 'active' && p.health > 0 && (p.items || []).some(i => i.item === 'augmentedBody')) {
        log(state, '«Усиленное тело»: ' + pname(p) + ' игнорирует смертельный эффект атаки (' + reason + ').', 'good');
        return;
    }
    killPlayer(state, p, reason);
}

// Every Attack card in the box, by id — the deck of the table's own rules and Enemy set, never the
// Redux base deck standing in for another printing.
const ATTACK_BY_ID = ATTACK_CARD_BY_ID;
/** Printed rank names used inside the attack card texts. */
const ATTACK_RANK = { adult: 'Взрослый', drone: 'Дрон', queen: 'Королева' };
/** The part of an attack card that applies to this intruder: «−1 здоровье.» out of a card that
 *  lists all three ranks ("Взрослый: … Дрон/Королева: …"). Only the line that is being resolved now
 *  belongs on the table — the card that hits you must not read like a table of contents for the
 *  other two monsters. Cards printed without a rank split are returned whole, since every rank
 *  suffers the same thing. */
export function attackEffectText(card, type) {
    if (card && card.lines) {
        const line = card.lines[type];
        return line ? line.text : 'Атака не попала по этой цели.';
    }
    const text = String((card && card.text) || '');
    if (card && card.targets) return card.targets.includes(type) ? text : 'Атака не попала по этой цели.';
    const word = ATTACK_RANK[type];
    if (!word || !text) return text;
    // Each "rank:" or "rank/rank:" label opens a segment that runs up to the next label: splitting
    // on the labels themselves (not with a lookahead) is what makes «Дрон/Королева:» one segment
    // instead of two halves of one.
    const label = /(Взрослый|Дрон|Королева)(?:\s*\/\s*(Взрослый|Дрон|Королева))?\s*:/g;
    const segs = [];
    let m, open = null;
    while ((m = label.exec(text))) {
        if (open) segs.push({ labels: open.labels, start: open.end, end: m.index });
        open = { labels: [m[1], m[2]].filter(Boolean), end: label.lastIndex };
    }
    if (!open) return text;                      // no rank split printed: one effect for everybody
    segs.push({ labels: open.labels, start: open.end, end: text.length });
    const hit = segs.find(s => s.labels.includes(word));
    return hit ? text.slice(hit.start, hit.end).trim() : text;
}
const OBJECT_NAMES = { corpse: 'Человеческий труп', charCorpse: 'Труп персонажа', carcass: 'Туша чужого', egg: 'Яйцо чужого' };
export function objectName(o) { return OBJECT_NAMES[o && o.type] || 'объект'; }

/** Target choice: the fewest Action cards (original p. 20) or the fewest cards in hand (Redux §3.2),
 *  ties by turn order from the First Player. Contamination never pays for anything, so under the
 *  original rules it is not an Action card and does not count. */
export function pickTarget(state, roomId) {
    const ps = playersInRoom(state, roomId);
    if (!ps.length) return null;
    ps.sort((a, b) => targetingHandCount(state, a) - targetingHandCount(state, b) || orderIndex(state, a) - orderIndex(state, b));
    return ps[0];
}

/** attack { intruder, player?, context, moving?, dest? } */
OPS['attack'] = (state, step) => {
    const it = state.intruders[step.intruder];
    if (!it || (state.enemySet === 'voidseeders' && it.type === 'lair')) return;
    let p = step.player !== undefined ? player(state, step.player) : pickTarget(state, it.room);
    if (!p || p.status !== 'active') return;
    if (p.noAttacks) { log(state, pname(p) + ' деактивирован(а) до конца раунда — атака не происходит.', 'minor'); return; }
    if (state.enemySet === 'carnomorphs' && step.context === 'phase' && !step.mutationOffered &&
        p.mutationCard === 'mimicry' && p.hand.some(isContam)) {
        ask(state, { kind: 'choice', secret: !p.mutationRevealed, reaction: true, player: p.id,
            title: 'Использовать мутацию перед атакой?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] },
            { op: 'mutation.offerMimicry', player: p.id, attack: { ...step, player: p.id, mutationOffered: true } });
        return;
    }
    // 12.1: the Attack card is revealed FIRST; every reaction is played "after revealing an
    // Attack card", so nothing may be decided before the card is face up.
    let cardId = step.cardId || null;
    if (it.type !== 'larva' && it.type !== 'metagorger' && !(state.enemySet === 'voidseeders' && step.context === 'surprise') && !cardId) {
        if (!state.attackDeck.length) { state.attackDeck = shuffle(state, state.attackDiscard.splice(0)); log(state, 'Колода атак перемешана.', 'minor'); }
        cardId = state.attackDeck.shift();
        state.attackDiscard.push(cardId);
        const card = ATTACK_BY_ID[cardId];
        // `effect` is what this rank suffers, `text` is the whole printed card — the card face on the
        // table shows both, so the effect is readable without digging through the chat log.
        fx(state, { type: 'attack', card: cardId, name: card.name, intruder: it.type, player: p.id,
            effect: attackEffectText(card, it.type), text: card.text });
        log(state, '⚔ ' + intruderLabel(state, it) + ' атакует ' + pname(p) + ': «' + card.name + '».', 'combat');
        next(state, { ...step, cardId });
        return;
    }
    // Redux Escape Master (passive): an attack suffered while Moving draws two Action cards,
    // lets the owner resolve one for free, then discards both. The pending attack is replayed by
    // turn.choose after the played card's own chain finishes, so no reaction can skip the attack.
    if (isReduxCarnomorphs(state) && p.mutationCard === 'escapeMaster' && step.moving && !step.escapeMasterOffered) {
        const before = p.hand.length;
        drawCards(state, p, 2, true);
        const drawn = p.hand.slice(before);
        for (const c of drawn) discardCard(state, p, c);
        const playable = drawn.filter(c => !isContam(c));
        if (!playable.length) { next(state, { ...step, escapeMasterOffered: true }); return; }
        (state.pendingFleeAttacks || (state.pendingFleeAttacks = [])).push({ ...step, op: 'attack', escapeMasterOffered: true });
        ask(state, { kind: 'cards', secret: true, player: p.id,
            title: 'Мастер побега: выберите карту действия, которую разыграете вместо атаки',
            cards: playable, min: 1, max: 1 },
            { op: 'escapeMaster.resolve', player: p.id, cards: playable });
        return;
    }
    // "Don't Panic" held by ANOTHER character in the room: that player decides first.
    if (!step.noReaction) {
        const asked = step.askedPanic || [];
        const holds = o => !asked.includes(o.id) && o.hand.some(c => (cardDef(state, c) || {}).effect === 'dontPanic');
        // Oculobe Drone (printed): Don't Panic may be played on a Character anywhere on the ship if
        // they carry a Connection token from the Psychologist.
        // The Redux drone reaches its Connection tokens; the original «Сканер эмоций» prints a
        // shorter reach — the Psychologist may play these cards on a Character in a NEIGHBOURING Room.
        const scannerReach = o => hasOpenQuest(o, 'emotionScanner')
            && ((state.ship.rooms[o.room] || {}).exits || []).some(e => e.to === p.room);
        const remote = state.players.find(o => o.id !== p.id && o.status === 'active' && holds(o)
            && ((hasOpenQuest(o, 'oculobe') && connectedTo(o, p)) || scannerReach(o)));
        const holder = playersInRoom(state, it.room).find(o => o.id !== p.id && o.status === 'active' && holds(o)) || remote;
        if (holder) {
            const card = holder.hand.find(c => (cardDef(state, c) || {}).effect === 'dontPanic');
            ask(state, { kind: 'choice', player: holder.id, title: intruderLabel(state, it) + ' атакует ' + pname(p) + '. Сыграть «Без паники», чтобы предотвратить атаку?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] },
                { ...step, op: 'attack.panic', holder: holder.id, card, target: p.id, askedPanic: [...asked, holder.id] });
            return;
        }
    }
    // Reactions of the target that prevent or redirect the attack
    const find = eff => p.hand.find(c => (cardDef(state, c) || {}).effect === eff);
    const findR = eff => p.hand.find(c => (cardDef(state, c) || {}).reactionToo === eff);
    const nerves = find('preventAttack'), strafe = find('fdCircleStrafe'), panic = find('dontPanic'), deact = find('deactivation'), sentinel = find('sentinel');
    const stopItCard = find('stopIt');
    const stopItDef = stopItCard && cardDef(state, stopItCard);
    const stopIt = stopItCard && (!stopItDef.robot || robotEnergy(p) > 0) ? stopItCard : null;
    const pher = findR('pheromonesReaction'), duck = findR('duckReaction');
    const opts = [];
    if (nerves) opts.push({ id: 'card', label: 'Сыграть «Стальные нервы»' });
    if (strafe) opts.push({ id: 'strafe', label: 'Сыграть «Стрейф по кругу» (предотвратить и выстрелить)' });
    if (panic) opts.push({ id: 'panic', label: 'Сыграть «Без паники» (предотвратить атаку)' });
    if (deact) opts.push({ id: 'deact', label: 'Сыграть «Деактивация» (проигнорировать атаку' + (state.phase === 'player' ? ', можно спасовать' : '') + ')' });
    if (stopIt) opts.push({ id: 'stopit', label: 'Сыграть «Stop It!»: убрать карту из игры и проигнорировать атаку' });
    if (sentinel && step.context === 'surprise' && p.laika === 'board') opts.push({ id: 'sentinel', label: 'Сыграть «Страж»: Лайка предотвращает внезапную атаку' });
    if (pher && step.context === 'surprise' && p.tissue > 0) opts.push({ id: 'pher', label: 'Сыграть «Феромоны»: сбросить 1 образец ткани — предотвратить атаку' });
    const othersHere = playersInRoom(state, it.room).filter(o => o.id !== p.id && o.status === 'active');
    if (duck && othersHere.length && !step.redirected) opts.push({ id: 'duck', label: 'Сыграть «Пригнуться»: чужой атакует другого персонажа' });
    if (isAdultEquivalent(state, it)) {
        for (const i of p.items) {
            const d = ITEMS[i.item];
            if (d.preventAttack === 'allAmmo' && availableAmmo(p, i) > 0 && !i.broken) opts.push({ id: 'item:' + i.uid, label: '«' + d.name + '»: сбросить все патроны (' + availableAmmo(p, i) + ') — 1 ранение чужому' });
            if (d.preventAttack === 'marker' && !i.broken) opts.push({ id: 'item:' + i.uid, label: '«' + d.name + '»: положить поломку' });
        }
    }
    // Heavy Armor (printed): an Intruder's attack can be prevented for 1 Health.
    if (p.armor && ITEMS[p.armor.item].adultGuard)
        opts.push({ id: 'armorGuard', label: '«' + ITEMS[p.armor.item].name + '»: предотвратить атаку и потерять 1 здоровье' });
    // Bloody Camouflage (printed): the attack hits another Character in the Room instead.
    if (p.armor && ITEMS[p.armor.item].redirectAttack && othersHere.length && !step.redirected)
        opts.push({ id: 'armorRedirect', label: '«' + ITEMS[p.armor.item].name + '»: атака переходит на другого персонажа' });
    // «Модуль деактивации» (the original Android's Quest Item, printed): БОЕЗАПАС: 3 — in the Event
    // Phase discard 1 Action card and 1 energy of the module to ignore one Intruder Attack effect.
    const deactModule = p.items.find(i => i.item === 'deactivationModule' && (i.charge || 0) > 0);
    if (deactModule && state.phase === 'event' && p.hand.some(c => !isContam(c)))
        opts.push({ id: 'module', label: '«Модуль деактивации» (энергия ' + deactModule.charge + '/3): сбросить карту Действия — проигнорировать атаку' });
    if (opts.length && !step.noReaction) {
        opts.push({ id: 'no', label: 'Принять атаку' });
        ask(state, { kind: 'choice', reaction: true, player: p.id, title: intruderLabel(state, it) + ' атакует вас. Предотвратить?', options: opts },
            { ...step, op: 'attack.reaction', player: p.id, card: nerves, strafe, panic, deact, sentinel, pher, duck, stopIt,
                module: deactModule ? deactModule.uid : undefined });
        return;
    }
    if (state.enemySet === 'voidseeders' && step.context === 'surprise') { next(state, { op: 'void.surprise', player: p.id }); return; }
    if (state.enemySet === 'carnomorphs' && it.type === 'metagorger') {
        next(state, { op: 'carnomorph.metagorgerAttack', player: p.id, intruder: it.uid }); return;
    }
    if (it.type === 'larva') {
        log(state, 'Личинка атакует ' + pname(p) + '.', 'combat');
        gainContamination(state, p, 1);
        infectLarva(state, p);
        removeIntruder(state, it.uid, false);
        return;
    }
    resolveAttack(state, step, it, p);
};
OPS['escapeMaster.resolve'] = (state, step) => {
    const p = player(state, step.player);
    const chosen = Array.isArray(step.answer) ? step.answer[0] : step.answer;
    if (!p || p.status !== 'active' || !chosen || !(step.cards || []).includes(chosen)) return;
    const def = cardDef(state, chosen);
    fx(state, { type: 'play', player: p.id, card: chosen });
    log(state, pname(p) + ' разыгрывает карту «' + def.name + '» по «Мастеру побега».', 'good');
    // Card effects end on turn.choose; that op replays the parked attack before opening the menu.
    OPS['card.effect'](state, { op: 'card.effect', player: p.id, effect: def.effect, cardId: chosen });
};
OPS['attack.panic'] = (state, step) => {
    const h = player(state, step.holder);
    if (step.answer === 'yes' && h.hand.includes(step.card)) {
        discardCard(state, h, step.card);
        const t = player(state, step.target);
        if (h.id !== t.id && hasOpenQuest(h, 'oculobe')) {
            t.connections = t.connections || [];
            if (!t.connections.includes(h.id)) { t.connections.push(h.id); log(state, pname(t) + ' получает жетон связи от дрона «Окулоб».', 'minor'); }
        }
        log(state, pname(h) + ' играет «Без паники»: атака на ' + pname(t) + ' предотвращена.', 'good');
        return;
    }
    next(state, { ...step, op: 'attack', answer: undefined, holder: undefined, card: undefined });
};
OPS['attack.reaction'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.intruder];
    const play = (c, msg) => { discardCard(state, p, c); log(state, pname(p) + ' играет ' + msg, 'good'); };
    if (step.answer === 'card' && step.card) { play(step.card, '«Стальные нервы»: атака предотвращена.'); return; }
    if (step.answer === 'panic' && step.panic) { play(step.panic, '«Без паники»: атака предотвращена.'); return; }
    if (step.answer === 'sentinel' && step.sentinel) { play(step.sentinel, '«Страж»: Лайка предотвращает внезапную атаку.'); return; }
    if (step.answer === 'stopit' && step.stopIt) {
        removeCardFromGame(state, p, step.stopIt);
        if ((cardDef(state, step.stopIt) || {}).robot) spendRobotEnergy(state, p);
        log(state, pname(p) + ' играет «Stop It!»: карта убрана из игры, атака проигнорирована.', 'good');
        return;
    }
    if (step.answer === 'pher' && step.pher) { p.tissue--; play(step.pher, '«Феромоны» (−1 образец ткани): внезапная атака предотвращена.'); return; }
    if (step.answer === 'deact' && step.deact) {
        play(step.deact, '«Деактивация»: атака проигнорирована.');
        if (state.phase === 'player') ask(state, { kind: 'choice', player: p.id, title: 'Деактивация: спасовать? (до конца раунда вас больше не атакуют)', options: [{ id: 'yes', label: 'Да, спасовать' }, { id: 'no', label: 'Нет' }] }, { op: 'attack.deactPass', player: p.id });
        return;
    }
    if (step.answer === 'duck' && step.duck) {
        play(step.duck, '«Пригнуться»: чужой атакует другого персонажа.');
        const others = playersInRoom(state, it ? it.room : p.room).filter(o => o.id !== p.id && o.status === 'active');
        if (others.length === 1) { next(state, { ...step, op: 'attack', player: others[0].id, redirected: true, answer: undefined }); return; }
        ask(state, { kind: 'choice', player: p.id, title: 'Кого атакует чужой вместо вас?', options: others.map(o => ({ id: String(o.id), label: pname(o) })) }, { ...step, op: 'attack.duckPick' });
        return;
    }
    if (step.answer === 'strafe' && step.strafe) {
        play(step.strafe, '«Стрейф по кругу»: атака предотвращена.');
        if (state.intruders[step.intruder] && p.items.some(i => canFire(p, i))) {
            ask(state, { kind: 'choice', player: p.id, title: 'Стрейф по кругу: выстрелить в атакующего?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] },
                { op: 'attack.strafeShoot', player: p.id, intruder: step.intruder });
        }
        return;
    }
    if (step.answer === 'armorGuard') {
        loseHealth(state, p, 1, 'тяжёлая броня');
        log(state, pname(p) + ': тяжёлая броня предотвратила атаку.', 'good');
        return;
    }
    if (step.answer === 'armorRedirect') {
        const others = playersInRoom(state, it ? it.room : p.room).filter(o => o.id !== p.id && o.status === 'active');
        log(state, pname(p) + ': кровавый камуфляж — чужой атакует другого персонажа.', 'minor');
        if (others.length === 1) { next(state, { ...step, op: 'attack', player: others[0].id, redirected: true, answer: undefined }); return; }
        ask(state, { kind: 'choice', player: p.id, title: 'Кого атакует чужой вместо вас?', options: others.map(o => ({ id: String(o.id), label: pname(o) })) }, { ...step, op: 'attack.duckPick' });
        return;
    }
    if (step.answer === 'module' && step.module) {
        const m = p.items.find(i => i.uid === step.module);
        const card = p.hand.find(c => !isContam(c));
        if (m && (m.charge || 0) > 0 && card) {
            discardCard(state, p, card);
            m.charge--;
            log(state, pname(p) + ' включает «Модуль деактивации» (энергия ' + m.charge + '/3): сброшена карта Действия, атака проигнорирована.', 'good');
            return;
        }
        next(state, { ...step, op: 'attack', noReaction: true, answer: undefined });
        return;
    }
    if (String(step.answer).startsWith('item:')) {
        const i = p.items.find(x => x.uid === step.answer.slice(5));
        if (i && ITEMS[i.item].preventAttack === 'allAmmo') { spendAmmo(p, i, availableAmmo(p, i)); if (it) applyHitsNoRoll(state, it, 1); }
        else if (i) i.broken = true;
        log(state, pname(p) + ': «' + ITEMS[i.item].name + '» — атака предотвращена.', 'good');
        return;
    }
    next(state, { ...step, op: 'attack', noReaction: true, answer: undefined });
};
OPS['attack.duckPick'] = (state, step) => next(state, { ...step, op: 'attack', player: Number(step.answer), redirected: true, answer: undefined });
OPS['attack.deactPass'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'yes') { p.passed = true; p.noAttacks = true; log(state, pname(p) + ' пасует: до конца раунда атак не получает.', 'good'); }
};

OPS['attack.strafeShoot'] = (state, step) => {
    if (step.answer === 'yes' && state.intruders[step.intruder]) next(state, { op: 'shoot.start', player: step.player, forcedTarget: step.intruder, then: { op: 'noop' } });
};
/** Attack-card effects for this intruder's rank, with the Attack Habits weakness applied:
 *  an Adult's Bite («Трутень» on the printed card) gives a Light Injury (−1 health here)
 *  instead of a Serious Wound. */

export function chytridAttackEffects(card, it, p) {
    if (!card.targets.includes(it.type)) return [{ op: 'chyMiss' }];
    switch (card.effect) {
        case 'infection': return [{ op: 'chyInfection' }];
        case 'blow': return [woundTotal(p) >= 2 ? { op: 'chyKill' } : { op: 'wound', n: 1 }];
        case 'cut': return [{ op: 'dmg', n: 1 }, { op: 'contam' }];
        case 'charge': return [{ op: 'dmg', n: 2 }, { op: 'origSlime' }];
        case 'smallGrowth': return [{ op: 'chyGrowth' }, { op: 'origSlime' }];
        case 'entangle': return [{ op: 'chyEntangle' }];
        case 'pseudopod': return [{ op: 'chyPseudopod' }];
        case 'spikes': return [{ op: 'chySpikes' }];
        default: throw new Error('Invalid Chytrid attack effect');
    }
}

function attackEffectsFor(state, card, it, p) {
    if (card.id.startsWith('origAtk')) return originalAttackEffects(state, card, it, p);
    if (state.enemySet === 'carnomorphs' && (card.id.startsWith('carnoAttack') || card.id.startsWith('rxAtk-'))) return carnomorphAttackEffects(card, it, p);
    if (state.enemySet === 'voidseeders' && card.id.startsWith('voidAttack')) return voidAttackEffects(card, it, p);
    if (state.enemySet === 'chytrids' && card.id.startsWith('chyAttack')) return chytridAttackEffects(card, it, p);
    let effects = card[it.type];
    if (typeof effects === 'string') effects = card[effects];
    if (card.id === 'bite' && it.type === 'adult' && hasWeak(state, 'attackHabits'))
        effects = (effects || []).map(e => e.op === 'wound' ? { op: 'dmg', n: e.n } : e);
    return effects;
}
function resolveAttack(state, step, it, p) {
    if (p && it && it.uid) {
        state.combatSeq = (state.combatSeq || 0) + 1;
        state.lastCombatAction = { n: state.combatSeq, type: 'intruderAttacks', player: p.id, intruder: it.uid, room: p.room };
    }
    let cardId = step.cardId;
    if (!cardId) {
        if (!state.attackDeck.length) { state.attackDeck = shuffle(state, state.attackDiscard.splice(0)); log(state, 'Колода атак перемешана.', 'minor'); }
        cardId = state.attackDeck.shift();
        state.attackDiscard.push(cardId);
    }
    const card = ATTACK_BY_ID[cardId];
    let effects = attackEffectsFor(state, card, it, p);
    if (!step.cardId) log(state, '⚔ ' + intruderLabel(state, it) + ' атакует ' + pname(p) + ': «' + card.name + '».', 'combat');
    if ((card.id === 'bite' || card.effect === 'bite') && it.type === 'adult' && hasWeak(state, 'attackHabits')) log(state, '🦷 Повадки атаки: Укус Взрослого даёт лёгкую травму вместо тяжёлой.', 'good');
    if (p.armor && ITEMS[p.armor.item].discardArmor && isAdultEquivalent(state, it) && !effects.some(e => ['miss', 'origMiss', 'carnoMiss', 'voidMiss', 'chyMiss'].includes(e.op))) {
        ask(state, { kind: 'choice', player: p.id, title: intruderLabel(state, it) + ': «' + card.name + '». Сбросить броню и проигнорировать атаку?',
            options: [{ id: 'yes', label: 'Да, сбросить броню' }, { id: 'no', label: 'Нет, принять атаку' }] },
            { op: 'attack.armor', player: p.id, intruder: it.uid, phantom: it.uid === '_phantom' ? it : undefined, cardId, moving: step.moving, dest: step.dest, context: step.context, ravenous: step.ravenous });
        return;
    }
    // Hardened Armor: replacing the wound with 2 health is the player's call, never automatic.
    const hpPerWound = p.armor ? ITEMS[p.armor.item].woundToHp : 0;
    if (!step.armorReplaced && hpPerWound && ITEMS[p.armor.item].woundToHpOptional &&
        p.health > hpPerWound && effects.some(e => e.op === 'wound')) {
        ask(state, { kind: 'choice', player: p.id, title: 'Усиленная броня: заменить тяжёлую травму на −' + hpPerWound + ' здоровья?',
            options: [{ id: 'yes', label: 'Да, потерять ' + hpPerWound + ' здоровья' }, { id: 'no', label: 'Нет, получить травму' }] },
            { op: 'attack.armorReplace', player: p.id, intruder: it.uid, phantom: it.uid === '_phantom' ? it : undefined, cardId, moving: step.moving, dest: step.dest, context: step.context, ravenous: step.ravenous });
        return;
    }
    applyAttackEffects(state, effects, it, p, step);
}
OPS['attack.armorReplace'] = (state, step) => {
    const p = player(state, step.player), it = step.phantom || state.intruders[step.intruder];
    const card = ATTACK_BY_ID[step.cardId];
    let effects = attackEffectsFor(state, card, it, p);
    if (step.answer === 'yes' && p.armor) {
        const cost = ITEMS[p.armor.item].woundToHp;
        const at = effects.findIndex(e => e.op === 'wound');
        if (at >= 0) effects = effects.slice(0, at).concat(effects.slice(at + 1));
        applyAttackEffects(state, effects, it, p, { ...step, armorReplaced: true });
        if (p.status === 'active') loseHealth(state, p, cost, 'усиленная броня');
        return;
    }
    applyAttackEffects(state, effects, it, p, { ...step, armorReplaced: true });
};
OPS['attack.armor'] = (state, step) => {
    const p = player(state, step.player), it = step.phantom || state.intruders[step.intruder];
    if (step.answer === 'yes') {
        if (p.armor) {
            const def = ITEMS[p.armor.item];
            (state.itemDiscard[def.deck] = state.itemDiscard[def.deck] || []).push(p.armor.item);
            p.armor = null;
        }
        log(state, pname(p) + ' сбрасывает броню: атака проигнорирована.', 'good');
        return;
    }
    const card = ATTACK_BY_ID[step.cardId];
    let effects = attackEffectsFor(state, card, it, p);
    applyAttackEffects(state, effects, it, p, step);
};

/** Would this attack card kill `p` outright? Used for the Sentinel "Laika dies instead" reaction. */
function lethalEffect(state, effects, p) {
    const hs = healthState(p);
    let hp = p.health;
    for (const e of effects) {
        switch (e.op) {
            case 'dmg': case 'rxDmg': hp -= e.n + (hasAdapt(state, 'razorAppendages') ? 1 : 0); if (hp <= 0) return true; break;
            case 'rxBite': if (healthState(p) === 'heavy') return true; break;
            case 'rxDevourButcher': if (hs !== 'healthy') return true; break;
            case 'dieIf': if (e.state === 'heavy' ? hs === 'heavy' : (hs === 'injured' || hs === 'heavy')) return true; break;
            case 'if': if (lethalEffect(state, (e.state === 'injured' ? hs === 'injured' : hs === e.state) ? e.then : e.else, p)) return true; break;
            case 'furyRoom': if (hs === 'heavy') return true; break;
            case 'origKill': case 'carnoKill': case 'voidKill': case 'chyKill': return true;
            case 'origFrenzy': if (woundTotal(p) >= 2) return true; break;
            case 'chyEntangle': if (woundTotal(p) || p.health <= state.chyQueenSlots.filter(Boolean).length) return true; break;
            case 'chyInfection': if (p.chySpore) return true; break;
            case 'chySpikes': if (woundTotal(p) >= 2) return true; break;
            case 'voidFrenzy': if (woundTotal(p) >= 2) return true; break;
            case 'wound': if (woundTotal(p) + e.n > 3) return true; break;
        }
    }
    return false;
}
function applyAttackEffects(state, effects, it, p, step, nested) {
    if (!nested) {
        // Sentinel (Bounty Hunter): when the revealed attack card would kill you, Laika dies instead.
        const sentinel = p.hand.find(c => (cardDef(state, c) || {}).effect === 'sentinel');
        if (sentinel && p.laika && !step.noSentinel && lethalEffect(state, effects, p)) {
            ask(state, { kind: 'choice', player: p.id, title: 'Эта атака убьёт вас. Сыграть «Страж» — пожертвовать Лайкой, чтобы проигнорировать атаку?', options: [{ id: 'yes', label: 'Да, Лайка спасает меня' }, { id: 'no', label: 'Нет' }] },
                { op: 'attack.sentinelLethal', player: p.id, card: sentinel, intruder: it.uid, phantom: it.uid === '_phantom' ? it : undefined, effects, moving: step.moving, dest: step.dest, context: step.context });
            return;
        }
        step._hp = p.health; step._w = p.wounds.length; step._contam = state.contamSeq;
    }
    for (const e of effects) {
        if (p.status !== 'active') return;
        const hs = healthState(p);
        switch (e.op) {
            case 'dmg': loseAttackHealth(state, p, e.n + (hasAdapt(state, 'razorAppendages') ? 1 : 0), 'атака', step); break;
            case 'rxDmg': loseAttackHealth(state, p, e.n, 'атака карноморфа', step); break;
            case 'rxBite':
                if (healthState(p) === 'heavy') killByAttack(state, p, 'укус карноморфа');
                else gainWound(state, p, 1);
                break;
            case 'rxDevourButcher':
                if (healthState(p) !== 'healthy') killByAttack(state, p, 'пожирание мясника');
                else gainWound(state, p, 1);
                break;
            case 'rxSpawn':
                spawnCarnomorph(state, 'metagorger', p.room);
                log(state, 'Вылупление: метагоргер помещён в отсек без столкновения и внезапной атаки.', 'combat');
                break;
            case 'rxHeal':
                if (it && state.intruders[it.uid]) {
                    // The Butcher's wounds live on its own track (`butcherHits`), not on the token:
                    // DEVOUR clears the whole track, REGURGITATE removes exactly one marker.
                    if (isReduxCarnomorphs(state) && it.type === 'butcher') {
                        const hits = state.butcherHits || 0;
                        state.butcherHits = Math.max(0, hits - (e.all ? hits : (e.n || 1)));
                    } else it.hits = Math.max(0, (it.hits || 0) - (e.all ? (it.hits || 0) : (e.n || 1)));
                    log(state, 'Атака карноморфа: снято ' + (e.all ? 'все жетоны ранений' : (e.n || 1)) + '.', 'combat');
                }
                break;
            case 'rxMiss':
                log(state, 'Атака карноморфа промахнулась: колода атак перемешана.', 'good');
                state.attackDeck.push(...state.attackDiscard.splice(0));
                shuffle(state, state.attackDeck);
                break;
            case 'carnoKill': killByAttack(state, p, 'смертельная атака карноморфа'); break;
            case 'voidKill': killByAttack(state, p, 'смертельная атака кошмара'); break;
            case 'chyKill': killByAttack(state, p, 'смертельная атака хитрида'); break;
            case 'chyMiss': log(state, 'Атака хитрида не попала.', 'good'); break;
            case 'chyGrowth': placeGerminator(state, p.room); break;
            case 'chyInfection': {
                const others = playersInRoom(state, p.room);
                giveChySpore(state, p);
                for (const o of others) if (o.status === 'active') gainContamination(state, o, 1);
                break;
            }
            case 'chyEntangle':
                placeMycelium(state, p.room);
                if (p.status === 'active') {
                    if (woundTotal(p)) killByAttack(state, p, 'опутывание');
                    else loseAttackHealth(state, p, state.chyQueenSlots.filter(Boolean).length, 'опутывание', step);
                }
                break;
            case 'chyPseudopod':
                placeGerminator(state, p.room);
                spawnChytrid(state, 'chyQueen', p.room);
                break;
            case 'chySpikes':
                for (const o of playersInRoom(state, it.room)) {
                    if (woundTotal(o) >= 2) killByAttack(state, o, 'шипы хитрида');
                    else gainWound(state, o, 1);
                }
                break;
            case 'voidFrenzy':
                for (const o of playersInRoom(state, it.room)) {
                    if (woundTotal(o) >= 2) killByAttack(state, o, 'бешенство кошмара');
                    else gainWound(state, o, 1);
                }
                break;
            case 'voidPanic': next(state, { op: 'void.panic', player: p.id }); break;
            case 'voidSpawn': spawnVoid(state, it.type, it.room); break;
            case 'voidMiss': log(state, 'Атака кошмара не попала.', 'good'); break;
            case 'carnoHeal': it.hits = 0; break;
            case 'carnoSpawn': spawnCarnomorph(state, 'metagorger', p.room); break;
            case 'carnoCarcass':
                room(state, p.room).objects.push({ type: 'carcass' });
                state.carcassCount = (state.carcassCount || 0) + 1;
                break;
            case 'carnoMiss':
                log(state, 'Атака карноморфа не попала.', 'good');
                if (hasCarnomorphAdaptation(state, 'genomeError')) gainContamination(state, p, 1);
                if (p.status === 'active' && hasCarnomorphAdaptation(state, 'tentacles')) loseAttackHealth(state, p, 1, 'атака', step);
                break;
            case 'wound': gainWound(state, p, e.n); break;
            case 'contam': gainContamination(state, p, 1); break;
            case 'dieIf': {
                const cond = e.state === 'heavy' ? hs === 'heavy' : (hs === 'injured' || hs === 'heavy');
                if (cond) { killByAttack(state, p, 'смертельная атака'); return; }
                break;
            }
            case 'if': {
                const cond = e.state === 'injured' ? hs === 'injured' : hs === e.state;
                applyAttackEffects(state, cond ? e.then : e.else, it, p, step, true);
                break;
            }
            case 'followIfMoving':
                if (step.moving && step.dest) next(state, { op: 'attack.follow', intruder: it.uid, player: p.id, dest: step.dest });
                break;
            case 'furyRoom':
                for (const o of playersInRoom(state, it.room)) {
                    if (healthState(o) === 'heavy') killByAttack(state, o, 'ярость чужого');
                    else if (o.id !== p.id) gainWound(state, o, 1);
                }
                if (p.status === 'active') gainWound(state, p, 1);
                break;
            case 'larva':
                infectLarva(state, p);
                break;
            case 'origMiss':
                log(state, 'Атака чужого проходит мимо.', 'good');
                break;
            case 'origKill':
                killByAttack(state, p, 'смертельная атака чужого');
                return;
            case 'origSlime':
                giveSlime(state, p);
                break;
            case 'origSummon': {
                const tok = drawBagToken(state);
                if (!tok) { log(state, 'Призыв: мешок пуст.', 'minor'); break; }
                if (tok === 'blank') {
                    const wasEmpty = state.bag.length === 0;
                    state.bag.push('blank');
                    if (wasEmpty && countAvailable(state, 'adult') > 0) state.bag.push('adult');
                    for (const ex of state.ship.rooms[it.room].exits) placeNoise(state, ex.corridor);
                    if (state.ship.rooms[it.room].tech) placeNoise(state, 'tech');
                    log(state, 'Призыв: пустой жетон — шум во всех коридорах вокруг комнаты.', 'noise');
                } else {
                    const spawned = spawnIntruder(state, tok, it.room);
                    log(state, 'Призыв: из мешка — ' + INTRUDER_NAMES[tok] + (spawned ? ' (без внезапной атаки).' : '.'), 'combat');
                }
                break;
            }
            case 'origTransform': {
                const roomHere = it.room;
                removeIntruder(state, it.uid, false);
                const d = spawnIntruder(state, 'drone', roomHere);
                log(state, 'Трансформация: Ползун превращается в Дрона (Охотника)!', 'combat');
                if (d && p.status === 'active' && p.hand.length === 0) {
                    log(state, 'В руке 0 карт — внезапная атака Дрона!', 'combat');
                    next(state, { op: 'attack', intruder: d.uid, player: p.id, context: 'surprise' });
                }
                break;
            }
            case 'origFrenzy':
                for (const o of playersInRoom(state, it.room)) {
                    if (woundTotal(o) >= 2) killByAttack(state, o, 'ярость чужого');
                    else gainWound(state, o, 1);
                }
                break;
            case 'miss':
                log(state, 'Промах! Колода атак перемешивается.', 'good');
                state.attackDeck.push(...state.attackDiscard.splice(0));
                shuffle(state, state.attackDeck);
                break;
        }
    }
    if (nested) return;
    if (!nested && isReduxCarnomorphs(state) && p.mutationCard === 'boilingBlood' &&
        p.status === 'active' && (p.health < step._hp || p.wounds.length > step._w) &&
        it && state.intruders[it.uid]) {
        log(state, '🧬 Кипящая кровь: атакующий карноморф получает 1 ранение.', 'good');
        applyHitsNoRoll(state, it, 1);
    }
    if (!nested && isReduxCarnomorphs(state) && hasCarnomorphAdaptation(state, 'tentacle') &&
        p.status === 'active' && !step._tentacleDone && (p.health < step._hp || p.wounds.length > step._w)) {
        step._tentacleDone = true;
        log(state, '🧬 Щупальце: цель теряет ещё 1 здоровье.', 'bad');
        loseAttackHealth(state, p, 1, 'щупальце карноморфа', step);
    }
    const miss = effects.some(e => e.op === 'miss' || e.op === 'rxMiss' || e.op === 'origMiss' || e.op === 'carnoMiss' || e.op === 'voidMiss' || e.op === 'chyMiss');
    // Venomous: every non-miss attack contaminates if it did not already
    if (!miss && hasAdapt(state, 'venomous') && p.status === 'active' && state.contamSeq === step._contam) {
        log(state, '🧬 Ядовитость: атака даёт заражение.', 'bad');
        gainContamination(state, p, 1);
    }
    // Redux mutation: gaining Contamination from an Attack draws one Action card.
    if (!nested && isReduxCarnomorphs(state) && p.mutationCard === 'geneticMalfunction' &&
        p.status === 'active' && state.contamSeq > step._contam) {
        drawCards(state, p, 1);
        log(state, '🧬 Генетическая неисправность: заражение от атаки даёт 1 карту действия.', 'good');
    }
    // Ravenous: in the Intruder-phase attack step an adult/drone that drew blood attacks again
    if (hasAdapt(state, 'ravenous') && step.context === 'phase' && !step.ravenous && (it.type === 'adult' || it.type === 'drone') && p.status === 'active'
        && (p.health < step._hp || p.wounds.length > step._w) && state.intruders[it.uid]) {
        log(state, '🧬 Ненасытность: ' + INTRUDER_NAMES[it.type] + ' атакует ещё раз!', 'combat');
        next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'phase', ravenous: true });
    }
}
OPS['attack.sentinelLethal'] = (state, step) => {
    const p = player(state, step.player), it = step.phantom || state.intruders[step.intruder];
    if (step.answer === 'yes' && p.hand.includes(step.card)) {
        discardCard(state, p, step.card);
        p.items = p.items.filter(i => i.item !== 'laika'); p.laika = null;
        log(state, '🐕 ' + pname(p) + ' играет «Страж»: Лайка погибает, спасая хозяина — атака проигнорирована.', 'good');
        return;
    }
    if (!it) return;
    applyAttackEffects(state, step.effects, it, p, { ...step, noSentinel: true });
};
/** Attack from an intruder that is not on the board (Survivor's Vents): draws and applies an attack card of the given type. */
export function phantomAttack(state, p, type) {
    resolveAttack(state, { noReaction: true }, { uid: '_phantom', type, room: p.room, hits: 0 }, p);
}
OPS['shoot.critDiscard'] = (state, step) => { const p = player(state, step.player); if (!p.hand.length) { next(state, step.then); return; } ask(state, { kind: 'cards', player: p.id, title: 'Пистолет ксенобиолога: КРИТ — сбросьте 1 карту', cards: [...p.hand], min: 1, max: 1 }, { op: 'card.discardPicked', player: p.id, then: step.then }); };
OPS['attack.follow'] = (state, step) => {
    // The attack happens while the character is still leaving: remember the intent, and move the
    // intruder once the character has actually arrived.
    (state.pendingFollows = state.pendingFollows || []).push({ intruder: step.intruder, player: step.player, dest: step.dest });
};
export function resolveFollows(state) {
    const list = state.pendingFollows || [];
    state.pendingFollows = [];
    for (const f of list) {
        const it = state.intruders[f.intruder], p = player(state, f.player);
        if (!it || !p || p.status !== 'active' || p.room !== f.dest || it.room === f.dest) continue;
        it.room = f.dest;
        recordTurretEntry(state, 'intruder', it.uid, f.dest);
        log(state, INTRUDER_NAMES[it.type] + ' следует за ' + pname(p) + ' в ' + roomName(state, f.dest) + '.', 'combat');
    }
}

// ---------------------------------------------------------------------------------------------
// Shooting
// ---------------------------------------------------------------------------------------------
OPS['shoot.start'] = (state, step) => {
    const p = player(state, step.player);
    const weapons = p.items.filter(i => canFire(p, i) && (!step.onlyItem || i.item === step.onlyItem));
    if (!weapons.length) { log(state, 'Нет заряженного оружия.', 'bad'); next(state, step.then || { op: 'turn.choose' }); return; }
    // The weapon may already be picked (a click on the intruder asks "with what?" on the board).
    const picked = step.weapon ? weapons.find(w => w.uid === step.weapon) : null;
    if (picked) { next(state, { ...step, op: 'shoot.mode', weapon: picked.uid }); return; }
    if (weapons.length === 1) { next(state, { ...step, op: 'shoot.mode', weapon: weapons[0].uid }); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Каким оружием стрелять?', options: weapons.map(w => ({ id: w.uid, item: w.item, label: ITEMS[w.item].name + (ITEMS[w.item].weapon.noAmmo ? '' : ' (патронов ' + availableAmmo(p, w) + ')') })) },
        { ...step, op: 'shoot.weaponChosen' });
};
OPS['shoot.weaponChosen'] = (state, step) => next(state, { ...step, op: 'shoot.mode', weapon: step.answer, answer: undefined });
/** Belt ammo counts as ammo for weapons except the Grenade Launcher, which needs a Grenade charge. */
export function beltAmmo(p) { return p.armor && ITEMS[p.armor.item].ammoMax ? p.armor.ammo : 0; }
export function availableAmmo(p, w) {
    const weapon = w && ITEMS[w.item] && ITEMS[w.item].weapon;
    if (!weapon) return 0;
    // The Grenade Launcher requires a Grenade charge; generic Belt rounds cannot load it.
    return (w?.ammo || 0) + (weapon.grenadeOnly ? 0 : beltAmmo(p));
}
export function canFire(p, i) {
    const d = ITEMS[i.item];
    return !!d.weapon && !i.broken && (d.weapon.noAmmo || availableAmmo(p, i) > 0);
}
export function spendAmmo(p, w, n = 1) {
    if (!w || !ITEMS[w.item]?.weapon) return;
    for (let k = 0; k < n; k++) {
        if (w.ammo > 0) w.ammo--;
        else if (!ITEMS[w.item].weapon.grenadeOnly && beltAmmo(p) > 0) p.armor.ammo--;
    }
}
/** Weapon-specific firing modes (Gatling/SMG boost, Riotgun repel, Grenade Launcher blast). */
OPS['shoot.mode'] = (state, step) => {
    const p = player(state, step.player);
    const w = p.items.find(i => i.uid === step.weapon);
    const wd = w ? ITEMS[w.item].weapon : null;
    if (!wd || step.mode) { next(state, { ...step, op: 'shoot.target' }); return; }
    const ammo = availableAmmo(p, w);
    if (wd.grenadeMode) {
        // Printed: "Instead of a normal Shot: …" — the Grenade Launcher has no single-target mode.
        ask(state, { kind: 'choice', player: p.id, title: '«' + ITEMS[w.item].name + '»: режим стрельбы',
            options: [{ id: 'grenade', label: 'Гранатный выстрел по комнате' }] }, { ...step, op: 'shoot.modeChosen' });
        return;
    }
    const opts = [{ id: 'normal', label: 'Обычный выстрел' }];
    if (wd.boost && ammo >= 1 + wd.boost.ammo) opts.push({ id: 'boost', label: 'Усиленный: +' + wd.boost.hits + ' ранения (ещё ' + wd.boost.ammo + ' патр.)' });
    if (wd.repelMode && ammo >= 2 && intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i))) opts.push({ id: 'repel', label: 'Отогнать взрослого (2 патрона)' });
    // Needle Gun (printed): "Instead of a normal Shot, Repel 1 Larva or Adult from the Room."
    if (wd.repelShot && ammo >= 1 && intrudersIn(state, p.room).some(i => isAdultEquivalent(state, i) || i.type === 'larva')) opts.push({ id: 'repelShot', label: 'Отогнать личинку или взрослого (1 патрон)' });
    if (wd.grenadeMode) opts.push({ id: 'grenade', label: 'Гранатный выстрел по комнате' });
    if (opts.length === 1) { next(state, { ...step, op: 'shoot.target', mode: 'normal' }); return; }
    ask(state, { kind: 'choice', player: p.id, title: '«' + ITEMS[w.item].name + '»: режим стрельбы', options: opts }, { ...step, op: 'shoot.modeChosen' });
};
OPS['shoot.modeChosen'] = (state, step) => {
    const p = player(state, step.player);
    const w = p.items.find(i => i.uid === step.weapon);
    const then = step.then || { op: 'turn.choose' };
    const mode = step.answer;
    if (mode === 'repel') {
        const targets = intrudersIn(state, p.room).filter(i => isAdultEquivalent(state, i));
        spendAmmo(p, w, 2);
        if (!targets.length) { next(state, then); return; }
        if (targets.length === 1) { next(state, { op: 'shoot.repelAdult', player: p.id, target: targets[0].uid, weapon: w.uid, then }); return; }
        ask(state, { kind: 'choice', player: p.id, title: 'Штурмовое ружьё: какого взрослого отогнать?', options: targets.map(i => ({ id: i.uid, label: intruderLabel(state, i) })) },
            { op: 'shoot.repelAdult', player: p.id, weapon: w.uid, then });
        return;
    }
    if (mode === 'repelShot') {
        const targets = intrudersIn(state, p.room).filter(i => isAdultEquivalent(state, i) || i.type === 'larva');
        spendAmmo(p, w, 1);
        if (!targets.length) { next(state, then); return; }
        if (targets.length === 1) { next(state, { op: 'shoot.repelShot', player: p.id, target: targets[0].uid, then }); return; }
        ask(state, { kind: 'choice', player: p.id, title: 'Игольник: кого отогнать?', options: targets.map(i => ({ id: i.uid, label: intruderLabel(state, i) })) },
            { op: 'shoot.repelShot', player: p.id, then });
        return;
    }
    if (mode === 'grenade') {
        const rooms = [p.room, ...state.ship.rooms[p.room].exits.filter(e => state.ship.corridors[e.corridor].door !== 'closed').map(e => e.to)];
        ask(state, { kind: 'room', player: p.id, title: 'Гранатомёт: по какой комнате?', rooms }, { op: 'shoot.grenade', player: p.id, weapon: w.uid, then });
        return;
    }
    const extra = mode === 'boost' ? ITEMS[w.item].weapon.boost : null;
    if (extra) spendAmmo(p, w, extra.ammo);
    next(state, { ...step, op: 'shoot.target', mode, bonusHits: (step.bonusHits || 0) + (extra ? extra.hits : 0), answer: undefined });
};
OPS['shoot.repelAdult'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.answer || step.target];
    const then = step.then || { op: 'turn.choose' };
    if (!it || !isAdultEquivalent(state, it) || it.room !== p.room) { next(state, then); return; }
    log(state, pname(p) + ' отгоняет взрослого выстрелом из «Штурмового ружья».', 'combat');
    repelIntruder(state, it);
    next(state, then);
};
OPS['shoot.repelShot'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.answer || step.target];
    const then = step.then || { op: 'turn.choose' };
    if (!it) { next(state, then); return; }
    log(state, pname(p) + ': игольник отгоняет ' + intruderLabel(state, it) + '.', 'combat');
    if (it) repelIntruder(state, it);
    next(state, then);
};
OPS['shoot.grenade'] = (state, step) => {
    const p = player(state, step.player);
    const w = p.items.find(i => i.uid === step.weapon);
    const r = step.answer;
    spendAmmo(p, w, 1);
    log(state, '💥 ' + pname(p) + ' стреляет из гранатомёта по ' + roomName(state, r) + '!', 'combat');
    for (const e of state.ship.rooms[r].exits) { const c = state.ship.corridors[e.corridor]; if (c.door !== 'destroyed') c.door = 'destroyed'; }
    // Printed: every Intruder there suffers a Critical result.
    for (const it of intrudersIn(state, r)) {
        if (!state.intruders[it.uid]) continue;
        if (it.type === 'queen' && !(isOriginal(state) && state.enemySet === 'redux')) { next(state, { op: 'queen.card', player: p.id }); continue; }
        if (state.enemySet === 'voidseeders') {
            if (killVoid(state, it)) log(state, INTRUDER_NAMES[it.type] + ' уничтожен взрывом.', 'combat');
            else log(state, 'Гнетущий защищён логовами и не уничтожен взрывом.', 'combat');
        } else {
            log(state, INTRUDER_NAMES[it.type] + ' уничтожен взрывом (критический результат).', 'combat');
            if (isReduxCarnomorphs(state) && it.type === 'butcher') { next(state, { op: 'butcher.card', player: p.id }); continue; }
            if (state.enemySet === 'carnomorphs') killCarnomorph(state, it);
            else if (state.enemySet === 'chytrids') killChytrid(state, it);
            else {
                if (it.type === 'queen') { state.queenDead = true; log(state, '👑 КОРОЛЕВА МЕРТВА!', 'good'); }
                removeIntruder(state, it.uid, it.type !== 'larva');
            }
        }
    }
    // Growth is not an Intruder for the launcher's room-wide item effect.
    for (const o of playersInRoom(state, r)) gainWound(state, o, 1);
    next(state, step.then);
};
OPS['shoot.target'] = (state, step) => {
    const p = player(state, step.player), w = p.items.find(i => i.uid === step.weapon);
    const sniper = w && ITEMS[w.item].weapon.sniper;
    let targets = intrudersIn(state, p.room).map(t => ({ id: t.uid, label: intruderLabel(state, t), room: t.room }));
    const rooms = [p.room];
    if (sniper) for (const e of state.ship.rooms[p.room].exits) if (state.ship.corridors[e.corridor].door !== 'closed') {
        rooms.push(e.to); targets.push(...intrudersIn(state, e.to).map(t => ({ id: t.uid, label: intruderLabel(state, t), room: t.room })));
    }
    if (state.enemySet === 'chytrids') for (const id of rooms) if (room(state,id).chyGerm) targets.push({ id:'germ:'+id, label:'Нарост', room:id });
    if (step.forcedTarget) targets = targets.filter(t => t.id === step.forcedTarget);
    const select = target => next(state, { ...step, op: target.startsWith('germ:') ? 'chy.germShoot' : 'shoot.fire', target });
    if (step.target && targets.some(t => t.id === step.target)) { select(step.target); return; }
    if (!targets.length) { log(state, 'Целей нет.', 'bad'); next(state, step.then || { op: 'turn.choose' }); return; }
    if (targets.length === 1) { select(targets[0].id); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'В кого стрелять?', options: targets.map(t => ({ id:t.id, label:t.label + (t.room !== p.room ? ' ('+roomName(state,t.room)+', +1 ранение)' : '') })) }, { ...step, op:'shoot.targetChosen' });
};
OPS['shoot.targetChosen'] = (state, step) => next(state, { ...step, op: String(step.answer).startsWith('germ:') ? 'chy.germShoot' : 'shoot.fire', target:step.answer, answer:undefined });
OPS['shoot.precisionSecond'] = (state, step) => {
    const p = player(state, step.player);
    const second = roll(state, step.blue ? BLUE_DIE : combatDieFor(state, p));
    log(state, '🎲 Точный выстрел: выпало ' + fmtRoll(step.first) + ' и ' + fmtRoll(second) + '.', 'combat');
    ask(state, { kind: 'choice', player: step.player, title: 'Точный выстрел: выберите результат боевого кубика',
        options: [
            { id: 'first', label: 'Первый: ' + fmtRoll(step.first) },
            { id: 'second', label: 'Второй: ' + fmtRoll(second) },
        ] }, { op: 'shoot.precisionChoose', player: step.player, first: step.first, second, step: step.step });
};
OPS['shoot.precisionChoose'] = (state, step) => {
    const chosen = step.answer === 'second' ? step.second : step.first;
    log(state, '🎯 Выбран результат ' + fmtRoll(chosen) + '.', 'combat');
    next(state, { ...step.step, forcedRoll: chosen, rerollResolved: true, precisionResolved: true });
};
OPS['chy.germShoot'] = (state, step) => {
    const p=player(state,step.player), id=step.target.slice(5), w=p.items.find(i=>i.uid===step.weapon), rs=room(state,id), then=step.then || {op:'turn.choose'};
    if (!w || !rs || !rs.chyGerm || !canFire(p,w)) { next(state,then); return; }
    const die=shootDie(state,p), dieName=dieId(die), wd=ITEMS[w.item].weapon;
    if (!step.rerollResolved && needDice(state,step,dieName,p.id,'Бросок боя — выстрел по наросту')) return;
    if (wd.reroll && !step.rerollResolved) {
        step.blue = dieName === 'blue'; const first=forcedRollOnce(state,step);
        ask(state,{kind:'choice',player:p.id,title:'Перебросить кубик боя? Второй результат окончателен.', options:[{id:'reroll',label:'Перебросить'},{id:'keep',label:'Оставить'}]},
            {op:'shoot.rerollAns',player:p.id,first,blue:step.blue,step:{...step}}); return;
    }
    if (step.chooseBetweenTwo && !step.precisionResolved) {
        const first = step.forcedRoll !== undefined ? step.forcedRoll : roll(state, die);
        const second = { op: 'shoot.precisionSecond', player: p.id, blue: dieName === 'blue',
            first, step: { ...step, forcedRoll: undefined, rerollResolved: true } };
        if (needDice(state, second, dieName, p.id, 'Точный выстрел: второй бросок боевого кубика')) return;
        next(state, second);
        return;
    }
    let natural=step.forcedRoll !== undefined ? step.forcedRoll : roll(state,die);
    if (step.bestOfTwo) {
        const second = roll(state, die);
        // A growth does not have a kill check; prefer bonus damage and then avoid
        // weapon penalties on otherwise equivalent faces.
        const score = face => (wd.plusOn5 && face === 5 ? 100 : 0)
            - (wd.fireOn?.includes(face) ? 1 : 0) - (wd.malfOn?.includes(face) ? 1 : 0)
            - (wd.plasma && [2,6].includes(face) ? 1 : 0) - (wd.critDiscard && face === 'crit' ? 1 : 0);
        log(state, '🎲 Два броска — ' + fmtRoll(natural) + ' и ' + fmtRoll(second) + '.', 'combat');
        if (score(second) > score(natural)) natural = second;
    }
    if (!wd.noAmmo) spendAmmo(p,w,1);
    let hits=1+(step.bonusHits||0)+(wd.bonusHit||0)+(id!==p.room?1:0);
    if(wd.firstShotBonus&&!p.firstShotUsed){hits++;p.firstShotUsed=true;}
    if(wd.plusOn5 && natural===5) hits++;
    if(w.item==='flamethrower' && hasChyWeakness(state,'fireVulnerability')) hits++;
    if (isOriginal(state)) {
        // Lockdown p. 6: a growth is damaged only on the Adult face or better of the original Battle
        // die (blank and the small-figure face miss); «2 Wounds» removes two levels.
        const base = originalShootWounds({ type: 'stinkhorn' }, natural);
        if (base <= 0) { log(state, '🎲 Выстрел по наросту: ' + (ORIGINAL_FACE_TEXT[natural] || natural) + ' — без эффекта.', 'combat'); hits = 0; }
        else hits += base - 1;
    }
    if (hits > 0) damageGerminator(state,id,hits);
    if(wd.fire || (wd.fireOn && wd.fireOn.includes(natural))) placeFire(state,p.room,'огнемёт');
    if(wd.malfOn && wd.malfOn.includes(natural)) placeMalfunction(state,p.room,'звуковая пушка');
    if(wd.plasma && [2,6].includes(natural)){ const m=w.charge||0;if(m)loseHealth(state,p,2*m,'перегрев плазмы');w.charge=m+1; }
    if(wd.spread) for(const other of intrudersIn(state,p.room)) if(state.intruders[other.uid]) applyHitsNoRoll(state,other,1);
    if(wd.spreadChars) for(const o of playersInRoom(state,p.room)) if(o.id!==p.id) gainWound(state,o,1);
    if(wd.upsOn && wd.upsOn.includes(natural)) {
        const ups=p.items.find(i=>i.item==='ups')||(p.quests||[]).find(i=>i.item==='ups');
        if(ups){ups.charge=Math.max(0,(ups.charge??ITEMS.ups.markers)-1);for(const i of [...p.items,...(p.quests||[])])if(i.item==='ups')i.charge=ups.charge;}
    }
    log(state, '🔫 Нарост получает '+hits+' ранений.', 'combat');
    if(step.repeat && rs.chyGerm && availableAmmo(p, w) > 0){ const again={...step};delete again.forcedRoll;delete again.rerollResolved;delete again.blue;next(state,again);return; }
    if(wd.critDiscard && natural==='crit' && p.hand.length){next(state,{op:'shoot.critDiscard',player:p.id,then});return;}
    next(state,then);
};
OPS['shoot.captainRepeat'] = (state, step) => {
    const p = player(state, step.player);
    // The next trigger has to offer the repeat again: clear the flag before re-entering the shot.
    const again = { ...step.again };
    delete again.captainAsked;
    if (step.answer === 'again' && p.status === 'active') next(state, again);
    else next(state, step.then || { op: 'turn.choose' });
};
OPS['shoot.fire'] = (state, step) => {
    const p = player(state, step.player);
    const w = p.items.find(i => i.uid === step.weapon);
    const it = state.intruders[step.target];
    const then = step.then || { op: 'turn.choose' };
    if (!w || !it || !canFire(p, w)) { next(state, then); return; }
    const origBase = isOriginal(state);
    const needsRoll = origBase || it.type !== 'larva';
    const sdie = shootDie(state,p), sdieId = dieId(sdie);
    if (sdieId === 'blue') step.blue = true;
    if (needsRoll && !step.rerollResolved && !step.precisionResolved && needDice(state, step, sdieId, p.id, sdieId === 'blue' ? 'Бросок боя — выстрел (синий кубик)' : 'Бросок боя — выстрел')) return;
    const def = ITEMS[w.item], wd = def.weapon;
    // Weapons that allow a reroll ("may reroll the first roll, accept the second result") turn it
    // into the player's decision. The first die is rolled here, before ammo is spent.
    // `step.reroll`: a card grants the one reroll (original Aimed Fire).
    if ((wd.reroll || step.reroll || (state.enemySet === 'voidseeders' && it.type === 'lair' && hasVoidWeakness(state, 'determination'))) && !step.rerollResolved && needsRoll) {
        const first = forcedRollOnce(state, step);
        ask(state, { kind: 'choice', player: p.id, title: (wd.reroll ? '«' + def.name + '»' : step.reroll ? 'Прицельный огонь' : 'Решительность') + ': выпало ' + fmtRoll(first) + '. Перебросить кубик боя? Второй результат окончателен.',
            options: [{ id: 'reroll', label: 'Перебросить' }, { id: 'keep', label: 'Оставить' }] },
            { op: 'shoot.rerollAns', player: p.id, first, blue: step.blue, step: { ...step, answer: undefined } });
        return;
    }
    if (step.chooseBetweenTwo && needsRoll && !step.precisionResolved) {
        const first = step.forcedRoll !== undefined ? step.forcedRoll : roll(state, sdie);
        const second = { op: 'shoot.precisionSecond', player: p.id, blue: sdieId === 'blue',
            first, step: { ...step, forcedRoll: undefined, rerollResolved: true } };
        if (needDice(state, second, sdieId, p.id, 'Точный выстрел: второй бросок боевого кубика')) return;
        next(state, second);
        return;
    }
    state.shotSeq = (state.shotSeq || 0) + 1;
    state.lastShot = { n: state.shotSeq, player: p.id, target: it.uid, room: it.room };
    state.combatSeq = (state.combatSeq || 0) + 1;
    state.lastCombatAction = { n: state.combatSeq, type: 'charAttacks', player: p.id, intruder: it.uid, room: it.room };
    if (!wd.noAmmo) spendAmmo(p, w, 1);
    let hits = 1 + (step.bonusHits || 0) + (wd.bonusHit || 0) + (it.room !== p.room ? 1 : 0);
    if (wd.firstShotBonus && !p.firstShotUsed) { hits++; p.firstShotUsed = true; }
    let mod = (wd.plusOne ? 1 : 0) - (wd.minusOne ? 1 : 0) + (p.wounds.includes('eyes') ? 1 : 0) + (step.rollBonus || 0);
    log(state, '🔫 ' + pname(p) + ' стреляет из «' + def.name + '» в ' + intruderLabel(state, it) + ' (патронов осталось ' + availableAmmo(p, w) + ').', 'combat');
    const hitsBefore = it.hits || 0;
    dealHits(state, p, it, hits, mod, { weapon: w, retaliate: false, bestOfTwo: step.bestOfTwo, forcedRoll: step.forcedRoll, die: sdie });
    // Captain «Да сдохни ты уже!» (printed): a Six-Shooter shot that dealt a wound to a still
    // standing target may be repeated at the same target, free and outside the Round's actions.
    if (p.charId === 'captain' && REVOLVER_KEYS.includes(w.item) && !step.captainAsked
        && state.intruders[it.uid] !== undefined && (it.hits || 0) > hitsBefore && availableAmmo(p, w) > 0) {
        const again = { ...step, answer: undefined, forcedRoll: undefined, rerollResolved: false, precisionResolved: false, blue: undefined, captainAsked: true };
        ask(state, { kind: 'choice', player: p.id, title: '«Да сдохни ты уже!»: рана нанесена. Повторить выстрел по той же цели бесплатно?',
            options: [{ id: 'again', label: 'Стрелять ещё раз' }, { id: 'stop', label: 'Хватит' }] },
            { op: 'shoot.captainRepeat', player: p.id, again, then });
        return;
    }
    const rolled = state.lastCombatNatural;
    if (wd.fire) placeFire(state, p.room, 'огнемёт');
    if (wd.fireOn && wd.fireOn.includes(rolled)) placeFire(state, p.room, 'огнемёт');
    if (wd.malfOn && wd.malfOn.includes(rolled)) { placeMalfunction(state, p.room, 'звуковая пушка'); log(state, 'Звуковая пушка: поломка в вашей комнате.', 'bad'); }
    if (wd.plasma && [2, 6].includes(rolled)) { const m = w.charge || 0; if (m) loseHealth(state, p, 2 * m, 'перегрев плазмы'); w.charge = m + 1; log(state, 'Плазменная пушка перегревается: жетонов ' + w.charge + '.', 'bad'); }
    if (wd.spread) for (const o of intrudersIn(state, p.room)) if (o.uid !== it.uid && state.intruders[o.uid]) applyHitsNoRoll(state, o, 1);
    // Pilot's Shotgun (printed): "every other Character in the Room suffers 1 Hit" — Characters, not Intruders.
    if (wd.spreadChars) for (const o of playersInRoom(state, p.room)) if (o.id !== p.id && o.status === 'active') gainWound(state, o, 1);
    // Android Arm Gun (printed): on a 2 or a Critical, discard 1 marker from your UPS.
    if (wd.upsOn && wd.upsOn.includes(rolled)) {
        const ups = p.items.find(i => i.item === 'ups') || (p.quests || []).find(i => i.item === 'ups');
        if (ups) {
            ups.charge = Math.max(0, (ups.charge ?? ITEMS.ups.markers) - 1);
            const q = (p.quests || []).find(x => x.item === 'ups'); if (q) q.charge = ups.charge;
            const it = p.items.find(x => x.item === 'ups'); if (it) it.charge = ups.charge;
            log(state, 'Ручная пушка: с ИБП сброшен 1 жетон (осталось ' + ups.charge + ').', 'minor');
        }
    }
    if (step.repeat && state.intruders[it.uid] === undefined && availableAmmo(p, w) > 0 && intrudersIn(state, p.room).length) { next(state, { ...step, op: 'shoot.target', answer: undefined }); return; }
    if (step.repeat && state.intruders[it.uid] !== undefined && availableAmmo(p, w) > 0) { next(state, { ...step, op: 'shoot.fire' }); return; }
    if (wd.critDiscard && rolled === 'crit' && p.hand.length) { next(state, { op: 'shoot.critDiscard', player: p.id, then }); return; }
    next(state, then);
};

/** Intruder Adaptations that alter the natural combat roll: Agile (2 / icon → 6), Hardened Carapace (2–6 → +1). */
/**
 * The Battle Suit (printed): "Use the special Blue Combat die when Shooting." The die is the
 * shooter's, so a wearer replaces the red die for every Shot they make, including rerolls.
 */
/** The Battle die is a property of the ruleset, not only of the shooter's armour. */
function shootDie(state, p) { return combatDieFor(state, p); }
/** The first combat die of a shot: interactive when the player already rolled, else a normal roll. */
function forcedRollOnce(state, step) {
    return roll(state, step.blue ? BLUE_DIE : (isOriginal(state) ? combatDieFor(state) : COMBAT_DIE));
}
function adaptRoll(state, r) {
    if (hasAdapt(state, 'agile') && (r === 'crit' || r === 2)) { log(state, '🧬 Проворство: результат «' + fmtRoll(r) + '» считается «6».', 'combat'); r = 6; }
    if (hasAdapt(state, 'hardenedCarapace') && typeof r === 'number') { log(state, '🧬 Прочный панцирь: ' + r + ' → ' + (r + 1) + '.', 'combat'); r = r + 1; }
    return r;
}
/**
 * Printed die-face rewrites: "2 and Critical : treat these results as 6" (Scientist's Pistol) and
 * "2 and 3 : +1 to these results" (Lab Rat's Gun). Both act on the natural face of the Combat die,
 * before any Adaptation changes it.
 */
function faceEffect(state, wd, natural, name) {
    if (!wd || natural === undefined) return natural;
    if (wd.facesTo && wd.facesTo[natural] !== undefined) {
        log(state, name + ': результат «' + fmtRoll(natural) + '» считается «' + wd.facesTo[natural] + '».', 'combat');
        return wd.facesTo[natural];
    }
    if (wd.facesPlus && wd.facesPlus.includes(natural)) {
        log(state, name + ': результат «' + fmtRoll(natural) + '» получает +1.', 'combat');
        return natural + 1;
    }
    return natural;
}
/** Rank a Chytrid weakness die after the weapon's printed face changes, not just by face value.
 * A kill is preferable to survival; among equal outcomes, additional injury is preferable.
 * This mirrors the actual resolution below without consuming a roll or mutating the state. */
function chyRollScore(state, it, natural, wd, hits, mod) {
    // The original Battle die has no numbers; only theRedux die can be ranked this way.
    if (typeof natural !== 'number' && natural !== 'crit') return 0;
    let face = natural;
    if (wd.facesTo && wd.facesTo[face] !== undefined) face = wd.facesTo[face];
    else if (wd.facesPlus && wd.facesPlus.includes(face)) face += 1;
    let result = wd.critOn2 && natural === 2 ? 'crit' : face;
    if (hasAdapt(state, 'agile') && (result === 'crit' || result === 2)) result = 6;
    if (hasAdapt(state, 'hardenedCarapace') && typeof result === 'number') result++;
    if (natural === 6 && it.type === 'stinkhorn' && hasChyWeakness(state, 'predictableMovements')) result = 'crit';
    const extra = wd.plusOn5 && natural === 5 ? 1 : 0;
    const lethal = result === 'crit' || result + mod <= it.hits + hits + extra;
    return (lethal ? 10000 : 0) + extra * 100 - (result === 'crit' ? 0 : result + mod);
}

/** Deal `hits` to an intruder, then the kill-check roll. */
export function dealHits(state, p, it, hits, mod, opts = {}) {
    if (p && it && it.uid) {
        state.combatSeq = (state.combatSeq || 0) + 1;
        state.lastCombatAction = { n: state.combatSeq, type: 'charAttacks', player: p.id, intruder: it.uid, room: it.room };
    }
    state.lastCombatNatural = null;
    // Only the base intruders use the original wound rules; each expansion keeps the toughness
    // check printed in its own book.
    if (isOriginal(state) && state.enemySet === 'redux') return originalDealHits(state, p, it, hits, mod, opts);
    if (isOriginal(state) && state.enemySet === 'carnomorphs') {
        if (opts.weapon && opts.weapon.item === 'flamethrower' && hasCarnomorphAdaptation(state, 'fireResistance')) {
            log(state, '🧬 Сопротивление огню: огнемёт не наносит карноморфу урон.', 'combat');
            return false;
        }
        return originalDealHits(state, p, it, hits, mod, { ...opts,
            faceModifier: face => face === 'small' && hasCarnomorphAdaptation(state, 'agility') ? 'miss' : face,
            damageCheck: wounds => {
                const result = carnPowerCheck(state, it, wounds);
                if (result && result.result === 'killed') { onKill(state, p, opts); return true; }
                return false;
            },
        });
    }
    if (isOriginal(state) && state.enemySet === 'voidseeders') {
        // Voidseeders p. 4–5 under the original rules: the original Battle die decides the Wounds,
        // the Nightmare Attack cards decide the kill (Lair: better of two, arrows protect it).
        return originalDealHits(state, p, it, hits, mod, { ...opts,
            // «Сильные убеждения» (карта уязвимости): при атаке Кошмаров пустая грань кубика боя
            // считается попаданием. Грань «miss» есть только у оригинального кубика боя.
            faceModifier: face => face === 'miss' && hasVoidWeakness(state, 'strongBeliefs') ? 'one' : face,
            damageCheck: wounds => {
                const result = voidPowerCheck(state, it, wounds);
                if (result && result.result === 'killed') { onKill(state, p, opts); return true; }
                return false;
            },
        });
    }
    if (isOriginal(state) && state.enemySet === 'chytrids') {
        // Lockdown p. 6–7 under the original rules: the original Battle die decides the Wounds, the
        // Chytrid Attack cards decide the kill. «Предсказуемость движений»: the blank face counts as
        // the Adult face against a Stinkhorn. «Уязвимость к огню»: +1 Wound from a flamethrower or explosive.
        return originalDealHits(state, p, it, hits, mod, { ...opts,
            faceModifier: face => face === 'miss' && it.type === 'stinkhorn' && hasChyWeakness(state, 'predictableMovements') ? 'adult' : face,
            damageCheck: wounds => {
                if (hasChyWeakness(state, 'fireVulnerability') && (opts.explosive || (opts.weapon && opts.weapon.item === 'flamethrower'))) { wounds++; log(state, '🔥 Уязвимость к огню: +1 рана.', 'good'); }
                const result = chyPowerCheck(state, it, wounds);
                if (result && result.result === 'killed') { onKill(state, p, opts); return true; }
                return false;
            },
        });
    }
    if (it.type === 'larva') { log(state, 'Личинка погибает.', 'good'); removeIntruder(state, it.uid, false); return true; }
    // Energy Vulnerability: an Energy-weapon attack that deals at least 1 Injury deals +1.
    if (hits >= 1 && opts.weapon && ITEMS[opts.weapon.item].weapon.energy && hasWeak(state, 'energyVuln')) { hits += 1; log(state, '⚡ Уязвимость к энергии: +1 ранение.', 'good'); }
    if (it.type === 'queen') return queenHits(state, p, it, hits, mod, opts);
    if (state.enemySet === 'chytrids' && hasChyWeakness(state, 'fireVulnerability') && hits > 0 && (opts.explosive || (opts.weapon && opts.weapon.item === 'flamethrower'))) { hits++; log(state, '🔥 Уязвимость к огню: +1 ранение.', 'good'); }
    it.hits += hits;
    const wd = opts.weapon ? ITEMS[opts.weapon.item].weapon : {};
    const die = opts.die || combatDieFor(state, p);
    let r = opts.forcedRoll !== undefined ? opts.forcedRoll : roll(state, die);
    if (opts.bestOfTwo || (state.enemySet === 'chytrids' && it.type === 'stinkhorn' && hasChyWeakness(state, 'chitinDepletion'))) {
        const r2 = roll(state, die);
        const score = v => state.enemySet === 'chytrids'
            ? chyRollScore(state, it, v, wd, 0, mod)
            : (v === 'crit' ? 100 : -v);
        log(state, '🎲 Два броска — ' + fmtRoll(r) + ' и ' + fmtRoll(r2) + '.', 'combat');
        if (score(r2) > score(r)) r = r2;
        log(state, '🎲 Выбран результат ' + fmtRoll(r) + '.', 'combat');
    }
    state.lastCombatNatural = r;
    // "even if an effect changes the result": the weapon's natural-2 Critical is checked on the
    // natural die, before any Adaptation changes it.
    const natural = r;
    const face = faceEffect(state, wd, natural, opts.weapon ? ITEMS[opts.weapon.item].name : '');
    if (wd.critOn2 && natural === 2) { r = 'crit'; log(state, 'Штурмовая винтовка: «2» считается КРИТОМ.', 'combat'); }
    else r = adaptRoll(state, face);
    // Weak Spots: against Adults («Трутни» on the printed card) a natural 6 counts as a Critical.
    if (natural === 6 && state.enemySet === 'chytrids' && it.type === 'stinkhorn' && hasChyWeakness(state, 'predictableMovements')) { r = 'crit'; log(state, '🎯 Предсказуемость движений: натуральная 6 — крит по отростку.', 'good'); }
    if (natural === 6 && it.type === 'adult' && hasWeak(state, 'weakSpots')) { r = 'crit'; log(state, '🎯 Уязвимые места: «6» против Взрослого считается КРИТом.', 'good'); }
    // The Convict's Pipe: a Melee Attack contaminates only on the faces the card names.
    if (opts.contamFaces && opts.contamFaces.includes(natural)) gainContamination(state, p, 1);
    if (wd.plusOn5 && natural === 5) { hits++; it.hits++; log(state, 'BF-пушка: «5» — дополнительное ранение.', 'combat'); }
    if (isReduxCarnomorphs(state)) {
        let val = r;
        if (hasCarnomorphAdaptation(state, 'agile') && (natural === 2 || natural === 'crit')) {
            val = 6;
            log(state, '🧬 Проворство: результат кубика боя считается 6.', 'good');
        } else if (hasCarnomorphAdaptation(state, 'regenerativeTissue') && Number.isInteger(val)) {
            val += 1;
            log(state, '🧬 Регенерирующая ткань: результат кубика боя увеличен на 1.', 'good');
        }
        if (it.type === 'butcher') return butcherHits(state, p, it, hits, val, mod, opts);
        val = val === 'crit' ? 'crit' : val + mod;
        log(state, '🎲 Бой (Redux): ' + fmtRoll(val) + ' против ранений ' + it.hits + '.', 'combat');
        if (val === 'crit' || val - (hasWeak(state, 'endangered') ? 1 : 0) <= it.hits) {
            log(state, '✔ ' + INTRUDER_NAMES[it.type] + ' убит!', 'good');
            killCarnomorph(state, it);
            onKill(state, p, opts);
            return true;
        }
        log(state, INTRUDER_NAMES[it.type] + ' выживает (ранений ' + it.hits + ').', 'combat');
        if (opts.retaliate && state.intruders[it.uid]) next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' });
        return false;
    }
    // Classic Carnomorphs use a separate two-die toughness check; the ordinary kill-roll is ignored.
    if (state.enemySet === 'carnomorphs') {
        it.hits -= hits; // The two-die toughness check adds the injuries back exactly once.
        if (opts.weapon && opts.weapon.item === 'flamethrower' && hasCarnomorphAdaptation(state, 'fireResistance')) {
            log(state, '🧬 Сопротивление огню: огнемёт не наносит карноморфу урон.', 'combat');
            if (opts.retaliate && state.intruders[it.uid]) next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' });
            return false;
        }
        const carnoRoll1 = natural;
        const carnoRoll2 = roll(state, die);
        log(state, '🎲 Карноморф: два кубика атаки — ' + fmtRoll(carnoRoll1) + ' и ' + fmtRoll(carnoRoll2) + '.', 'combat');
        if (carnoRoll1 === 'crit' && carnoRoll2 === 'crit' && hasCarnomorphAdaptation(state, 'agility')) {
            log(state, '🧬 Проворность: двойной крит — промах, урон не нанесён.', 'combat');
            if (opts.retaliate && state.intruders[it.uid]) next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' });
            return false;
        }
        const result = carnDiceCheck(state, it, hits, [carnoRoll1, carnoRoll2]);
        if (result && result.result === 'killed') { onKill(state, p, opts); return true; }
        if (opts.retaliate && state.intruders[it.uid]) next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' });
        return false;
    }
    if (state.enemySet === 'voidseeders') {
        it.hits -= hits; // Redux's die still resolves weapon effects; the DLC card determines toughness.
        const result = voidPowerCheck(state, it, hits);
        if (result && result.result === 'killed') { onKill(state, p, opts); return true; }
        if (opts.retaliate && state.intruders[it.uid] && it.room === p.room) next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' });
        return false;
    }
    let val = r === 'crit' ? 'crit' : r + mod;
    const frail = hasWeak(state, 'endangered') ? 1 : 0;   // Dying Species: Toughness of all Intruders −1
    log(state, '🎲 Бой: ' + fmtRoll(r) + (mod ? ' +' + mod + ' = ' + val : '') + ' против ранений ' + it.hits + (frail ? ' (стойкость −1)' : '') + '.', 'combat');
    if (val === 'crit' || val - frail <= it.hits) {
        log(state, '✔ ' + INTRUDER_NAMES[it.type] + ' убит!', 'good');
        if (state.enemySet === 'chytrids') killChytrid(state, it);
        else removeIntruder(state, it.uid, true);
        onKill(state, p, opts);
        return true;
    }
    log(state, INTRUDER_NAMES[it.type] + ' выживает (ранений ' + it.hits + ').', 'combat');
    if (opts.retaliate) next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' });
    return false;
}
OPS['shoot.rerollAns'] = (state, step) => {
    // "You may reroll the first roll, accept the second": the second value is final.
    const second = step.answer === 'reroll' ? roll(state, step.blue ? BLUE_DIE : combatDieFor(state, player(state, step.player))) : step.first;
    if (step.answer === 'reroll') log(state, pname(player(state, step.player)) + ' перебрасывает кубик боя.', 'combat');
    next(state, { ...step.step, rerollResolved: true, forcedRoll: second });
};
export function applyHitsNoRoll(state, it, n) {
    if (state.enemySet === 'voidseeders') { const result = voidPowerCheck(state, it, n); return !!result && result.result === 'killed'; }
    if (isOriginal(state) && state.enemySet === 'redux') return originalApplyWounds(state, it, n);
    if (isReduxCarnomorphs(state)) {
        if (it.type === 'butcher') {
            state.butcherHits = (state.butcherHits || 0) + n;
            if (state.butcherHits >= 6) next(state, { op: 'butcher.card', player: null });
            return false;
        }
        it.hits += n;
        log(state, INTRUDER_NAMES[it.type] + ' получает ' + n + ' ранений (всего ' + it.hits + ').', 'combat');
        return false;
    }
    if (state.enemySet === 'carnomorphs') {
        const result = isOriginal(state) ? carnPowerCheck(state, it, n) : carnDiceCheck(state, it, n, [roll(state, COMBAT_DIE), roll(state, COMBAT_DIE)]);
        return !!result && result.result === 'killed';
    }
    if (isOriginal(state) && state.enemySet === 'chytrids') {
        const result = chyPowerCheck(state, it, n);
        return !!result && result.result === 'killed';
    }
    if (it.type === 'larva') { removeIntruder(state, it.uid, false); log(state, 'Личинка погибает.', 'good'); return; }
    if (it.type === 'queen') { state.queenHits += n; log(state, 'Королева получает ' + n + ' ранений (всего ' + state.queenHits + ').', 'combat'); if (state.queenHits >= 6) next(state, { op: 'queen.card', player: null }); return; }
    it.hits += n;
    log(state, INTRUDER_NAMES[it.type] + ' получает ' + n + ' ранений (всего ' + it.hits + ').', 'combat');
}
/** Phosphates weakness: a Fire Extinguisher / Fire Control System also inflicts 1 Injury. */
export function phosphateWound(state, it) {
    if (!it || !state.intruders[it.uid] || !hasWeak(state, 'phosphates')) return;
    log(state, '🧪 Восприимчивость к фосфатам: ' + INTRUDER_NAMES[it.type] + ' получает 1 рану.', 'good');
    applyHitsNoRoll(state, it, 1);
}
function onKill(state, p, opts) {
    if (opts.weapon && ITEMS[opts.weapon.item].weapon.drawOnKill && !p.rifleDrawUsed) { p.rifleDrawUsed = true; drawCards(state, p, 1); }
}

/** Redux Carnomorph Butcher uses the Queen Health procedure of the Redux rulebook. */
function butcherHits(state, p, it, hits, dieValue, mod = 0) {
    // The Queen-style track is the only toughness the Butcher has; `it.hits` is not used.
    it.hits = 0;
    state.butcherHits = (state.butcherHits || 0) + hits;
    const frail = hasWeak(state, 'endangered') ? 1 : 0;
    const val = dieValue === 'crit' ? 'crit' : dieValue + mod;
    log(state, '🎲 Бой с Мясником: ' + fmtRoll(dieValue) + (mod ? ' +' + mod : '') +
        ', попаданий на треке ' + state.butcherHits + (frail ? ' (стойкость −1)' : '') + '.', 'combat');
    if (val === 'crit' || val - frail <= state.butcherHits || state.butcherHits >= 6) {
        next(state, { op: 'butcher.card', player: p ? p.id : null });
    } else log(state, 'Мясник держится.', 'combat');
    return false;
}
OPS['butcher.card'] = (state, step) => {
    if (!state.butcherDeck || !state.butcherDeck.length) return;
    const idx = state.butcherDeck.shift();
    (state.butcherPlayed || (state.butcherPlayed = [])).push(idx);
    const card = RX_CARNOMORPH_BUTCHER_BY_ID[idx];
    if (!card) throw new Error('Missing Butcher health card: ' + idx);
    fx(state, { type: 'butcher', card: card.id, name: card.name, text: card.text });
    log(state, '🥩 Карта здоровья Мясника: «' + card.name + '» — ' + card.text, 'combat');
    if (card.extra) state.butcherDeck.splice(0, card.extra);
    state.butcherHits = 0;
    const dead = !state.butcherDeck.length;
    if (dead) {
        state.butcherDead = true;
        state.carnomorphButcherDead = true;
        log(state, '🥩 МЯСНИК МЁРТВ!', 'good');
    } else log(state, 'Карт здоровья Мясника осталось: ' + state.butcherDeck.length + '.', 'combat');
    const butcher = Object.values(state.intruders).find(i => i.type === 'butcher');
    if (butcher && (step.player != null || !card.byChar)) {
        const ps = playersInRoom(state, butcher.room);
        switch (card.effect) {
            case 'mutationMarkers':
                next(state, ...ps.filter(x => x.status === 'active' && (x.mutationMarkers || 0) > 0)
                    .map(x => ({ op: 'butcher.marker', player: x.id })));
                break;
            case 'draw2': for (const x of ps) drawCards(state, x, 2); break;
            case 'repel': if (!dead) repelIntruder(state, butcher, null, true); break;
            case 'noise': next(state, ...ps.map(x => ({ op: 'noise.roll', player: x.id, room: x.room }))); break;
            case 'malf': placeMalfunction(state, butcher.room, 'Мясник'); break;
            case 'contam': for (const x of ps) if (x.status === 'active') gainContamination(state, x, 1); break;
            case 'spawn': for (let i = 0; i < 2; i++) spawnCarnomorph(state, 'metagorger', butcher.room); break;
            case 'bag':
                for (let i = 0; i < 3; i++) if (addButcherToken(state)) { /* the bag is updated inside */ }
                break;
        }
    }
    if (dead && state.intruders[butcher && butcher.uid]) killCarnomorph(state, butcher);
};
OPS['butcher.marker'] = (state, step) => {
    const p = player(state, step.player);
    if (!p || p.status !== 'active' || !(p.mutationMarkers > 0)) return;
    ask(state, { kind: 'choice', reaction: true, player: p.id,
        title: 'Карта здоровья Мясника: сбросить 1 фишку мутации?',
        options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] },
        { op: 'butcher.markerAnswer', player: p.id });
};
OPS['butcher.markerAnswer'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'yes' && p && p.mutationMarkers > 0) {
        p.mutationMarkers--;
        log(state, pname(p) + ': фишка мутации сброшена.', 'good');
    }
};

function addButcherToken(state) {
    const i = (state.carnomorphSupply || []).findIndex(t => t.type === 'butcher');
    if (i < 0) return false;
    state.bag.push(state.carnomorphSupply.splice(i, 1)[0]);
    log(state, 'В мешок добавлен жетон Мясника.', 'event');
    return true;
}

function queenHits(state, p, it, hits, mod, opts = {}) {
    state.queenHits += hits;
    const wd = opts.weapon ? ITEMS[opts.weapon.item].weapon : {};
    const natural = opts.forcedRoll !== undefined ? opts.forcedRoll : roll(state, opts.die || combatDieFor(state, p));
    state.lastCombatNatural = natural;
    const face = faceEffect(state, wd, natural, opts.weapon ? ITEMS[opts.weapon.item].name : '');
    let r = natural;
    if (wd.critOn2 && natural === 2) { r = 'crit'; log(state, 'Штурмовая винтовка: «2» — КРИТ по Королеве.', 'combat'); }
    else r = adaptRoll(state, face);
    const val = r === 'crit' ? 'crit' : r + mod;
    const frail = hasWeak(state, 'endangered') ? 1 : 0;   // Dying Species: Toughness of all Intruders −1
    log(state, '🎲 Бой с Королевой: ' + fmtRoll(r) + (mod ? ' +' + mod : '') + ', ранений на треке ' + state.queenHits + (frail ? ' (стойкость −1)' : '') + '.', 'combat');
    if (val === 'crit' || val - frail <= state.queenHits || state.queenHits >= 6) next(state, { op: 'queen.card', player: p.id });
    else log(state, 'Королева держится.', 'combat');
    return false;
}
OPS['queen.card'] = (state, step) => {
    if (!state.queenDeck.length) return;
    const idx = state.queenDeck.shift();
    state.queenPlayed = state.queenPlayed || [];
    state.queenPlayed.push(idx);          // drawn cards stay face up next to the board
    const card = QUEEN_CARDS[idx];
    const byChar = step.player != null;
    fx(state, { type: 'queen', card: card.id, name: card.name, text: card.text });
    log(state, '👑 Карта здоровья Королевы: «' + card.name + '» — ' + card.text, 'combat');
    if (card.extra) state.queenDeck.splice(0, card.extra);
    state.queenHits = 0;
    const q = Object.values(state.intruders).find(i => i.type === 'queen');
    const dead = !state.queenDeck.length;
    if (dead) { state.queenDead = true; log(state, '👑 КОРОЛЕВА МЕРТВА!', 'good'); }
    else log(state, 'Карт здоровья Королевы осталось: ' + state.queenDeck.length + '.', 'combat');
    // 11.3: the card's effect is resolved even if discarding the extra cards kills the Queen.
    if (q && (byChar || !card.byChar)) {
        const ps = playersInRoom(state, q.room);
        switch (card.effect) {
            case 'pool': removeIntruder(state, q.uid, false); log(state, 'Королева возвращается в запас.', 'good'); break;
            case 'draw2': for (const x of ps) drawCards(state, x, 2); break;
            case 'repel': repelIntruder(state, q, null, true); break;
            case 'noise': next(state, ...ps.map(x => ({ op: 'noise.roll', player: x.id, room: x.room }))); break;
            case 'malf': placeMalfunction(state, q.room, 'Королева'); break;
            case 'bag': { let k = 0; for (let i = 0; i < 3; i++) if (countAvailable(state, 'queen') > 0) { state.bag.push('queen'); k++; } log(state, 'В мешок добавлено жетонов Королевы: ' + k + '.', 'event'); break; }
            case 'activate':
                if (ps.length) next(state, { op: 'attack', intruder: q.uid, player: byChar && ps.some(x => x.id === step.player) ? step.player : undefined, context: 'queen' });
                else if (moveOneToward(state, q, state.players.filter(x => x.status === 'active' && !x.pod))) { const h = hyperAttackStep(state, q); if (h) next(state, h); }
                break;
        }
    }
    if (dead && state.intruders[q && q.uid]) removeIntruder(state, q.uid, true);
};

// Retaliation for the Queen when the player only "skipped" — handled through the generic attack op.
// ---------------------------------------------------------------------------------------------
// Melee
// ---------------------------------------------------------------------------------------------
OPS['melee.start'] = (state, step) => {
    const p=player(state,step.player), targets=intrudersIn(state,p.room).map(t=>({id:t.uid,label:intruderLabel(state,t)}));
    if(state.enemySet==='chytrids' && room(state,p.room).chyGerm) targets.push({id:'germ:'+p.room,label:'Нарост'});
    const choose=target=>next(state,{...step,op:target.startsWith('germ:')?'chy.germMelee':'melee.hit',target});
    if(step.target && targets.some(t=>t.id===step.target)){choose(step.target);return;}
    if(!targets.length){next(state,step.then||{op:'turn.choose'});return;}
    if(targets.length===1){choose(targets[0].id);return;}
    ask(state,{kind:'choice',player:p.id,title:'Кого атаковать в ближнем бою?',options:targets},{...step,op:'melee.targetChosen'});
};
OPS['melee.targetChosen'] = (state, step) => next(state, { ...step, op: String(step.answer).startsWith('germ:')?'chy.germMelee':'melee.hit', target: step.answer, answer: undefined });
OPS['chy.germMelee'] = (state, step) => {
    const p=player(state,step.player), id=step.target.slice(5), rs=room(state,id), then=step.then||{op:'turn.choose'};
    if(!rs?.chyGerm || p.room!==id){next(state,then);return;}
    const hatchet=p.items.find(i=>ITEMS[i.item].hatchet && !i.charge && !i.broken);
    if(!hatchet && needDice(state,step,'combat',p.id,'Бросок боя — нарост'))return;
    if(!step.noContam && !step.contamFaces)gainContamination(state,p,1);
    let hits=(hatchet?2:1)+(step.bonusHits||0);
    if(hatchet){hatchet.broken=true;hatchet.charge=1;} else {
        const value=roll(state,combatDieFor(state,p)); if(step.contamFaces?.includes(value))gainContamination(state,p,1);
        // Lockdown p. 6: a missed melee attack on a growth costs no Serious Wound.
        if (isOriginal(state) && originalMeleeWounds({ type: 'stinkhorn' }, value) <= 0) { log(state, '🎲 Удар по наросту: ' + (ORIGINAL_FACE_TEXT[value] || value) + ' — промах.', 'combat'); hits = 0; }
    }
    if (hits > 0) damageGerminator(state,id,hits);
    log(state,'🗡 Нарост получает '+hits+' ранений.','combat');next(state,then);
};
OPS['melee.hit'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.target];
    const then = step.then || { op: 'turn.choose' };
    if (!it) { next(state, then); return; }
    const origBase = isOriginal(state);
    const mdie = combatDieFor(state);
    const mdieId = dieId(mdie);
    // The Tactical Hatchet's printed effect replaces the combat roll entirely, so the die is not
    // even requested when it is used.
    const hatchet = p.items.find(i => ITEMS[i.item].hatchet && !i.charge && !i.broken);
    if (!hatchet && (origBase || it.type !== 'larva') && !step.rerollResolved && needDice(state, step, mdieId, p.id, 'Бросок боя — ближний бой')) return;
    if (!hatchet && state.enemySet === 'voidseeders' && it.type === 'lair' && hasVoidWeakness(state, 'determination') && !step.rerollResolved) {
        const first = forcedRollOnce(state, step);
        ask(state, { kind: 'choice', player: p.id, title: 'Решительность: выпало ' + fmtRoll(first) + '. Перебросить кубик боя?',
            options: [{ id: 'reroll', label: 'Перебросить' }, { id: 'keep', label: 'Оставить' }] },
            { op: 'shoot.rerollAns', player: p.id, first, step: { ...step, answer: undefined } });
        return;
    }
    if (!step.noContam && !step.contamFaces) gainContamination(state, p, 1);
    log(state, '🗡 ' + pname(p) + ' атакует ' + intruderLabel(state, it) + ' в ближнем бою.', 'combat');
    // 19.4: the Hatchet is limited by its Malfunction marker alone — a repaired Hatchet can be used
    // again, so no separate "used" flag is kept (it would survive the repair).
    if (hatchet) { hatchet.broken = true; delete hatchet.charge; }
    // Printed: "Deal 2 Hits instead of rolling the Combat die, and place an Orange Malfunction
    // on this Weapon." — no die is rolled at all.
    const hits = (hatchet ? 2 : 1) + (step.bonusHits || 0);
    if (hatchet) log(state, 'Тактический топорик: 2 ранения без броска, оранжевая поломка на оружии.', 'combat');
    // 10.3: a Melee Attack deals 1 Hit and then makes a Combat roll, exactly like a shot — the
    // intruder dies on the same check. Only the Hatchet replaces the roll.
    // Original rules (p. 19): Melee rolls the Battle die (double-crosshair = 1W); a miss deals 1
    // Serious Wound directly, and a surviving intruder does NOT retaliate.
    const survived = hatchet ? !applyHitsNoRoll(state, it, hits)
        : !dealHits(state, p, it, hits, 0, { retaliate: false, contamFaces: step.contamFaces, forcedRoll: step.forcedRoll, noMissWound: step.noMissWound, die: mdie });
    const clawNoRetaliation = isReduxCarnomorphs(state) && p.mutationCard === 'claw';
    if (!origBase && survived && state.intruders[it.uid] && !step.noRetaliation && !clawNoRetaliation && !(state.enemySet === 'voidseeders' && (it.type === 'lair' || it.room !== p.room))) {
        const weapons = p.items.filter(i => ITEMS[i.item].weapon);
        if (weapons.length) {
            ask(state, { kind: 'choice', player: p.id, title: 'Чужой выжил и отвечает атакой. Подставить оружие (первая поломка — жетон поломки; уже сломанное — уничтожается), чтобы избежать атаки?',
                options: [{ id: 'none', label: 'Принять атаку' }, ...weapons.map(w => ({ id: w.uid, label: (w.broken ? 'Уничтожить сломанное «' : 'Сломать «') + ITEMS[w.item].name + (w.broken ? '»' : '» (жетон поломки)') }))] },
                { op: 'melee.block', player: p.id, target: it.uid, then });
            return;
        }
        next(state, { op: 'attack', intruder: it.uid, player: p.id, context: 'retaliation' }, then);
        return;
    }
    next(state, then);
};
OPS['melee.block'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'none') { next(state, { op: 'attack', intruder: step.target, player: p.id, context: 'retaliation' }, step.then); return; }
    const w = p.items.find(i => i.uid === step.answer);
    if (w) breakWeapon(state, p, w);
    next(state, step.then);
};

// ---------------------------------------------------------------------------------------------
// Pick up heavy objects
// ---------------------------------------------------------------------------------------------
OPS['pickup.start'] = (state, step) => {
    const p = player(state, step.player);
    const rs = room(state, p.room);
    if (!rs.objects.length) { next(state, { op: 'turn.choose' }); return; }
    // `object` comes from a click on the object itself; `free` is the slot the player picked there.
    if (step.object != null && rs.objects[Number(step.object)]) { next(state, { op: 'pickup.hand', player: p.id, object: Number(step.object), free: step.free }); return; }
    if (rs.objects.length === 1) { next(state, { op: 'pickup.hand', player: p.id, object: 0 }); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Что поднять?', options: rs.objects.map((o, i) => ({ id: String(i), label: objectName(o) })) },
        { op: 'pickup.object', player: p.id });
};
OPS['pickup.object'] = (state, step) => next(state, { op: 'pickup.hand', player: step.player, object: Number(step.answer) });
/** Ask which hand the object goes to and what already lies there (dropping it is free). */
OPS['pickup.hand'] = (state, step) => {
    const p = player(state, step.player);
    const rs = room(state, p.room);
    const o = rs.objects[step.object];
    if (!o) { next(state, { op: 'turn.choose' }); return; }
    if (step.free !== undefined) { next(state, { op: 'pickup.take', player: p.id, object: step.object, free: step.free }); return; }
    const slots = handSlots(state, p);
    const options = slots.map((s, k) => {
        const n = slots.length > 1 ? 'Слот ' + (k + 1) : 'Рука';
        if (s.kind === 'empty') return { id: 'slot:' + k, label: n + ': пусто', desc: 'Положить «' + objectName(o) + '»' };
        if (s.kind === 'filler') return { id: 'slot:' + k, label: n + ': ' + s.name + ' (двуручное)', desc: 'Выбросить «' + s.name + '» и взять объект' };
        return { id: 'slot:' + k, label: n + ': ' + s.name, desc: 'Выбросить «' + s.name + '» и взять объект (выброс бесплатный)',
            item: s.kind === 'item' ? s.ref.slice(5) : undefined };
    });
    ask(state, { kind: 'choice', player: p.id, title: 'Куда положить «' + objectName(o) + '»?', options }, { op: 'pickup.take', player: p.id, object: step.object });
};
OPS['pickup.take'] = (state, step) => {
    const p = player(state, step.player);
    const rs = room(state, p.room);
    const o = rs.objects[step.object];
    if (!o) { next(state, { op: 'turn.choose' }); return; }
    let free = step.free;
    if (free === undefined) {
        const slots = handSlots(state, p);
        const k = Number(String(step.answer || '').split(':')[1]);
        const slot = slots[k] || null;
        if (!slot || slot.kind === 'empty') free = null;
        else if (slot.kind === 'filler') { const real = slots.find(s => s.kind === 'item' && s.two); free = real ? real.ref : null; }
        else free = slot.ref;
    }
    if (free) dropHeavy(state, p, free);
    rs.objects.splice(step.object, 1);
    p.heavy.push(o);
    log(state, pname(p) + ' поднимает: ' + objectName(o) + '.', 'action');
    next(state, { op: 'turn.choose' });
};

// ---------------------------------------------------------------------------------------------
// Trade (give an item / heavy object to another character in the room)
// ---------------------------------------------------------------------------------------------
export function heavyName(h) {
    return ({ corpse: 'Труп', charCorpse: 'Труп персонажа', carcass: 'Туша', egg: 'Яйцо' })[h.type] || 'Тяжёлый объект';
}
function tradeGive(from, target, kind, key) {
    if (!kind) return null;
    if (kind === 'item') {
        const i = from.items.findIndex(x => x.uid === key);
        if (i < 0) return null;
        const it = from.items.splice(i, 1)[0];
        target.items.push(it);
        return { item: it.item, name: ITEMS[it.item].name };
    }
    const h = from.heavy.splice(Number(key), 1)[0];
    if (!h) return null;
    target.heavy.push(h);
    return { heavy: h, name: heavyName(h) };
}
OPS['trade.start'] = (state, step) => {
    const p = player(state, step.player);
    const others = playersInRoom(state, p.room).filter(o => o.id !== p.id);
    const opts = [];
    for (const o of others) {
        for (const i of p.items) if (!dropLocked(i.item)) opts.push({ id: o.id + ':item:' + i.uid, item: i.item, label: ITEMS[i.item].name + ' → ' + pname(o) });
        p.heavy.forEach((h, idx) => opts.push({ id: o.id + ':heavy:' + idx, label: heavyName(h) + ' → ' + pname(o) }));
    }
    if (!opts.length) { next(state, { op: 'turn.choose' }); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Что и кому передать?', options: opts }, { op: 'trade.done', player: p.id });
};
OPS['trade.done'] = (state, step) => {
    const p = player(state, step.player);
    const [to, kind, key] = step.answer.split(':');
    const o = player(state, Number(to));
    // 14: a transfer needs the receiving character's agreement.
    if (!step.agreed) {
        ask(state, { kind: 'choice', player: o.id, title: pname(p) + ' хочет передать вам предмет. Принять?',
            options: [{ id: 'yes', label: 'Да, принять' }, { id: 'no', label: 'Нет' }] },
            { op: 'trade.consent', player: p.id, transfer: step.answer, then: step.then });
        return;
    }
    if (step.accepted === false) { log(state, pname(p) + ': передача отклонена.', 'minor'); next(state, step.then || { op: 'turn.choose' }); return; }
    if (step.agreed) { next(state, { op: 'trade.apply', player: p.id, transfer: step.answer, then: step.then }); return; }
    if (kind === 'item') {
        const i = p.items.findIndex(x => x.uid === key);
        const it = p.items.splice(i, 1)[0];
        o.items.push(it);
        log(state, pname(p) + ' передаёт «' + ITEMS[it.item].name + '» → ' + pname(o) + '.', 'action');
    } else {
        const h = p.heavy.splice(Number(key), 1)[0];
        o.heavy.push(h);
        log(state, pname(p) + ' передаёт тяжёлый объект → ' + pname(o) + '.', 'action');
    }
    // The recipient must respect their own hand capacity immediately.
    if (heavyCount(o) > handLimit(o)) next(state, { op: 'wound.armCheck', player: o.id }, step.then || { op: 'turn.choose' });
    else next(state, step.then || { op: 'turn.choose' });
};
OPS['trade.consent'] = (state, step) => {
    if (step.answer !== 'yes') { log(state, 'Передача отклонена.', 'minor'); next(state, step.then || { op: 'turn.choose' }); return; }
    const p = player(state, step.player);
    const o = player(state, Number(step.transfer.split(':')[0]));
    // 14.7: characters may agree to *exchange* Items and Heavy Objects — the receiver can hand
    // something back in the same Trade. Giving without receiving anything back stays possible.
    const back = [];
    for (const i of o.items) if (!dropLocked(i.item)) back.push({ id: 'item:' + i.uid, item: i.item, label: '«' + ITEMS[i.item].name + '» → ' + pname(p) });
    o.heavy.forEach((h, idx) => { if (!(h.item && dropLocked(h.item))) back.push({ id: 'heavy:' + idx, label: heavyName(h) + ' → ' + pname(p) }); });
    if (!back.length) { next(state, { op: 'trade.apply', player: p.id, transfer: step.transfer, then: step.then }); return; }
    ask(state, { kind: 'choice', player: o.id, title: 'Передать что-нибудь взамен? (можно ничего)', options: [{ id: 'none', label: 'Ничего — просто принять' }, ...back] },
        { op: 'trade.apply', player: p.id, transfer: step.transfer, then: step.then });
};
OPS['trade.apply'] = (state, step) => {
    const p = player(state, step.player);
    const o = player(state, Number(step.transfer.split(':')[0]));
    const [, kind, key] = step.transfer.split(':');
    const given = tradeGive(p, o, kind, key);
    if (given) log(state, pname(p) + ' передаёт «' + given.name + '» → ' + pname(o) + '.', 'action');
    if (step.answer && step.answer !== 'none') {
        const [k2, k2key] = step.answer.split(':');
        const back = tradeGive(o, p, k2, k2key);
        if (back) log(state, pname(o) + ' передаёт «' + back.name + '» → ' + pname(p) + '.', 'action');
    }
    // 14.7: follow the carrying limits after the exchange — both sides.
    for (const pl of [p, o]) {
        if (heavyCount(pl) > handLimit(pl)) { next(state, { op: 'wound.armCheck', player: pl.id }, step.then || { op: 'turn.choose' }); return; }
    }
    next(state, step.then || { op: 'turn.choose' });
};
