// ---------------------------------------------------------------------------------------------
// «Игра за Чужого» — the original (2018) rulebook's optional Intruder-player mode (p. 27).
//
// The player whose Character dies first is ASKED whether they want to take control of the
// Intruders (there is no lobby switch for it: the dead player decides for themselves). If they
// accept, they steer the Intruders from the start of the next Player Phase. Each Player Phase they
// draw 3 Intruder Action cards (hand limit 4), take turns in the normal order with ONE action per
// turn (Move / Attack / Special effect of a card) or Pass (keeping 1 card). The Event Phase then
// only moves Time and resolves Fire Damage — no Intruder Attacks, no Event card, no Hive
// Development. Surprise Attacks (Contact, Escape) still happen. The Intruder player cannot win;
// their goal is to stop everybody else.
// Only the original base game (rules 'original', enemySet 'redux') knows this mode.
// ---------------------------------------------------------------------------------------------
import { OPS, ask, next, log, player, pname, playersInRoom, roomName, isOriginal, isContam, isInfected, deathHooks,
    infectLarva, killPlayer, spawnIntruder, removeIntruder, canDestroyDoor, recordTurretEntry, intruderLabel, drawCards, discardCard, fx } from './core.mjs';
import { EVENT_CARD_BY_ID } from '../data/deck-cards.mjs';
import { ORIGINAL_INTRUDER_ACTION_CARDS, ORIGINAL_INTRUDER_ACTION_BY_ID, ORIGINAL_ATTACK_BY_ID, ORIGINAL_EVENT_BY_ID } from '../data/original-cards.mjs';
import { attackEffectText } from './combat.mjs';
import { shuffle } from '../rng.mjs';

const CARD = id => ORIGINAL_INTRUDER_ACTION_BY_ID[id];
const HAND_LIMIT = 4, DRAW = 3;

/** Is the mode available on this table at all? */
export function intruderPlayerMode(state) { return !!state.intruderPlayerMode && isOriginal(state) && state.enemySet === 'redux'; }
/** The Intruder player record, or null. */
export function intruderPlayer(state) { return state.intruderPlayer || null; }
/** Is `p` the (already active) Intruder player? */
export function isIntruderPlayer(state, p) { const ip = state.intruderPlayer; return !!(ip && ip.active && p && ip.id === p.id); }
/** Is the Intruder player currently steering the table (changes the Event Phase)? */
export function intruderPlayerActive(state) { return !!(state.intruderPlayer && state.intruderPlayer.active); }

/** Hooked into killPlayer: the first dead Character's owner is offered the Intruders. The offer is
 *  theirs alone (the host may answer for an away player so the table never freezes), and a refusal
 *  closes the mode for the whole game. The current round finishes under the normal rules; an
 *  accepted change applies at the next Player Phase. */
export function onCharacterDeath(state, p) {
    if (!intruderPlayerMode(state) || state.intruderPlayer || state.intruderPlayerDeclined) return;
    ask(state, {
        kind: 'choice', player: p.id, hostMayAnswer: true,
        title: '☠ ' + pname(p) + ' погибает первым(ой). Возглавить Чужих?',
        text: 'Правило «Игра за Чужого»: игрок первого погибшего персонажа может взять на себя Чужих. '
            + 'Со следующей фазы игроков вы будете разыгрывать их действия (3 карты действий в фазе, '
            + 'одно действие за ход); фаза событий тогда только двигает время и тушит пожары. '
            + 'Победить в этой роли нельзя — только помешать остальным. Отказ закрывает режим до конца партии.',
        options: [
            { id: 'yes', label: 'Играть за Чужих' },
            { id: 'no', label: 'Нет, наблюдаю' },
        ],
    }, { op: 'ip.accept', player: p.id });
}

OPS['ip.accept'] = (state, step) => {
    const p = player(state, step.player);
    if (String(step.answer) !== 'yes') {
        state.intruderPlayerDeclined = true;
        log(state, '👾 ' + pname(p) + ' отказался(ась) играть за Чужих: остальная партия идёт по обычным правилам.', 'event');
        return;
    }
    state.intruderPlayer = { id: p.id, active: false, deck: shuffle(state, ORIGINAL_INTRUDER_ACTION_CARDS.map(c => c.id)), hand: [], discard: [] };
    log(state, '👾 ' + pname(p) + ' берёт на себя Чужих (режим «Игра за Чужого») со следующей фазы игроков.', 'event');
};

function drawIp(state, ip, n) {
    for (let i = 0; i < n && ip.hand.length < HAND_LIMIT; i++) {
        if (!ip.deck.length) { if (!ip.discard.length) break; ip.deck = shuffle(state, ip.discard.splice(0)); log(state, 'Колода действий Чужих перемешана.', 'minor'); }
        ip.hand.push(ip.deck.shift());
    }
}

/** Start of the Player Phase: activate a pending Intruder player and deal their cards. */
export function intruderPlayerPhaseStart(state) {
    const ip = state.intruderPlayer;
    if (!ip) return;
    const p = player(state, ip.id);
    if (!ip.active) { ip.active = true; log(state, '👾 ' + pname(p) + ' теперь играет за Чужих.', 'event'); }
    drawIp(state, ip, DRAW);
    p.passed = false;
    log(state, '👾 Игрок за Чужих берёт карты действий Чужих (в руке: ' + ip.hand.length + ').', 'info');
}

// ---------------------------------------------------------------------------------------------
// Helpers for the three uses of a card
// ---------------------------------------------------------------------------------------------
const MOVABLE = it => it.type !== 'larva' && it.type !== 'egg';
/** Corridors an Intruder may use with this card: [{ exit, label }]. 'tech' = leave through the vents. */
function moveOptions(state, it, dir) {
    const r = state.ship.rooms[it.room]; const out = [];
    for (const e of r.exits) {
        const nums = e.nums || [e.num];
        if (dir !== 'any' && !nums.includes(dir)) continue;
        out.push({ id: it.uid + ':' + e.corridor, label: intruderLabel(state, it) + ' → ' + roomName(state, e.to) + ' (коридор ' + nums.join('/') + ')' });
    }
    if (r.tech && (dir === 'any' || (r.techNums || []).includes(dir))) out.push({ id: it.uid + ':tech', label: intruderLabel(state, it) + ' → технические коридоры' });
    return out;
}
function allMoveOptions(state, dir) {
    return Object.values(state.intruders).filter(MOVABLE).flatMap(it => moveOptions(state, it, dir));
}
function attackers(state) {
    return Object.values(state.intruders).filter(it => it.type !== 'larva' && playersInRoom(state, it.room).length);
}
function moveIntruder(state, it, corridor) {
    if (corridor === 'tech') {
        log(state, intruderLabel(state, it) + ' уходит в тех. коридоры из ' + roomName(state, it.room) + '.', 'event');
        removeIntruder(state, it.uid, false); state.bag.push(it.type);
        return;
    }
    const exit = state.ship.rooms[it.room].exits.find(e => e.corridor === corridor);
    if (!exit) return;
    const c = state.ship.corridors[corridor];
    if (c.door === 'closed') {
        if (canDestroyDoor(state, it)) { c.door = 'destroyed'; log(state, intruderLabel(state, it) + ' ломает дверь ' + c.id + '.', 'event'); }
        else { log(state, intruderLabel(state, it) + ' упирается в закрытую дверь ' + c.id + ' (повадки движения).', 'event'); return; }
    }
    it.room = exit.to;
    recordTurretEntry(state, 'intruder', it.uid, exit.to);
    log(state, '👾 ' + intruderLabel(state, it) + ' переходит в ' + roomName(state, exit.to) + '.', 'event');
}

// ---------------------------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------------------------
OPS['ip.turn'] = (state) => {
    const ip = state.intruderPlayer; const p = player(state, ip.id);
    if (!ip.hand.length) { log(state, '👾 У игрока за Чужих нет карт — пас.', 'action'); p.passed = true; next(state, { op: 'turn.end' }); return; }
    const opts = [];
    const canAttack = attackers(state).length > 0;
    for (const id of ip.hand) {
        const c = CARD(id);
        const dirLabel = c.dir === 'any' ? 'любой коридор' : 'коридор ' + c.dir;
        if (allMoveOptions(state, c.dir).length) opts.push({ id: 'move:' + id, label: '«' + c.name + '» — движение (' + dirLabel + ')' });
        if (canAttack) opts.push({ id: 'attack:' + id, label: '«' + c.name + '» — атака (взять карт атаки: ' + c.draw + ', разыграть 1)' });
        opts.push({ id: 'fx:' + id, label: '«' + c.name + '» — ' + c.text });
    }
    opts.push({ id: 'pass', label: 'Спасовать (оставить 1 карту)' });
    ask(state, { kind: 'choice', player: p.id, title: '👾 Ход игрока за Чужих — 1 действие', options: opts }, { op: 'ip.play', player: p.id });
};
function spend(state, ip, id) {
    const i = ip.hand.indexOf(id); if (i >= 0) ip.hand.splice(i, 1);
    ip.discard.push(id);
}
const END = { op: 'turn.end' };
OPS['ip.play'] = (state, step) => {
    const ip = state.intruderPlayer; const p = player(state, ip.id);
    const a = String(step.answer);
    if (a === 'pass') {
        p.passed = true;
        log(state, '👾 Игрок за Чужих пасует.', 'action');
        if (ip.hand.length > 1) {
            ask(state, { kind: 'choice', player: p.id, title: 'Какую карту оставить на руке?', options: ip.hand.map(id => ({ id, label: '«' + CARD(id).name + '» — ' + CARD(id).text })) }, { op: 'ip.keep', player: p.id });
            return;
        }
        next(state, END); return;
    }
    const [kind, id] = a.split(':'); const c = CARD(id);
    if (!c || !ip.hand.includes(id)) { next(state, { op: 'ip.turn' }); return; }
    if (kind === 'move') {
        const opts = allMoveOptions(state, c.dir);
        if (!opts.length) { next(state, { op: 'ip.turn' }); return; }
        ask(state, { kind: 'choice', player: p.id, title: '«' + c.name + '»: кого и куда переместить?', options: [...opts, { id: 'cancel', label: 'Назад' }] }, { op: 'ip.move', player: p.id, card: id });
        return;
    }
    if (kind === 'attack') {
        const list = attackers(state);
        if (!list.length) { next(state, { op: 'ip.turn' }); return; }
        const opts = [];
        for (const it of list) for (const t of playersInRoom(state, it.room)) opts.push({ id: it.uid + ':' + t.id, label: intruderLabel(state, it) + ' атакует ' + pname(t) + ' (' + roomName(state, it.room) + ')' });
        ask(state, { kind: 'choice', player: p.id, title: '«' + c.name + '»: кто кого атакует?', options: [...opts, { id: 'cancel', label: 'Назад' }] }, { op: 'ip.attackPick', player: p.id, card: id });
        return;
    }
    // Special effect
    spend(state, ip, id);
    log(state, '👾 Игрок за Чужих разыгрывает «' + c.name + '»: ' + c.text, 'event');
    switch (c.effect) {
        case 'chase': {
            const targets = state.players.filter(o => o.status === 'active' && !o.pod);
            if (!targets.length) { next(state, END); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Погоня: кто бросает кубик шума?', options: targets.map(o => ({ id: String(o.id), label: pname(o) + ' (' + roomName(state, o.room) + ')' })) }, { op: 'ip.chase', player: p.id });
            return;
        }
        case 'packHunt': {
            let moved = 0;
            for (const it of Object.values(state.intruders).filter(i => i.type === 'adult')) {
                const r = state.ship.rooms[it.room];
                const dests = r.exits.filter(e => playersInRoom(state, e.to).length && state.ship.corridors[e.corridor].door !== 'closed').map(e => e).sort((x, y) => x.to.localeCompare(y.to));
                if (!dests.length) continue;
                moveIntruder(state, it, dests[0].corridor); moved++;
            }
            if (!moved) log(state, 'Охота стаей: ни одна Взрослая особь не нашла соседней комнаты с персонажем.', 'minor');
            next(state, END); return;
        }
        case 'prepare': {
            if (!state.eventDeck.length) state.eventDeck = shuffle(state, state.eventDiscard.splice(0));
            const three = state.eventDeck.splice(0, 3);
            if (!three.length) { log(state, 'Колода событий пуста.', 'minor'); next(state, END); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Подготовка: какую карту события разыграть?', options: three.map(e => ({ id: e, label: eventLabel(state, e) })) }, { op: 'ip.prepare', player: p.id, cards: three });
            return;
        }
        case 'metamorphosis': {
            for (const o of state.players.filter(o => o.status === 'active' && o.larva)) {
                const r = o.room;
                killPlayer(state, o, 'метаморфоза личинки');
                if (!spawnIntruder(state, 'crawler', r)) log(state, 'Ползун не выставлен: миниатюры закончились.', 'minor');
            }
            for (const o of state.players.filter(o => o.status === 'active')) {
                const before = o.hand.length;
                drawCards(state, o, 4, true);
                const drawn = o.hand.slice(before);
                const contam = o.hand.filter(isContam);
                const bad = contam.filter(c2 => isInfected(state, c2)).length;
                log(state, pname(o) + ' берёт ' + drawn.length + ' карт и сканирует заражения на руке: ' + contam.length + ', с ИНФЕКЦИЕЙ — ' + bad + '.', bad ? 'bad' : 'info');
                if (bad) infectLarva(state, o);
                if (o.status === 'active') for (const c2 of drawn) discardCard(state, o, c2);
            }
            next(state, END); return;
        }
        case 'regenerate': {
            const hurt = Object.values(state.intruders).filter(it => it.hits > 0);
            if (!hurt.length) { log(state, 'Восстановление: раненых чужих нет.', 'minor'); next(state, END); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Восстановление: с кого снять 2 раны?', options: hurt.map(it => ({ id: it.uid, label: intruderLabel(state, it) + ' (' + roomName(state, it.room) + ', ран: ' + it.hits + ')' })) }, { op: 'ip.regenerate', player: p.id });
            return;
        }
    }
    next(state, END);
};
function eventLabel(state, id) {
    const ev = EVENT_CARD_BY_ID[id] || ORIGINAL_EVENT_BY_ID[id];
    return ev ? ev.name : id;
}
OPS['ip.keep'] = (state, step) => {
    const ip = state.intruderPlayer;
    const keep = String(step.answer);
    const rest = ip.hand.splice(0);
    const k = rest.indexOf(keep);
    if (k >= 0) ip.hand.push(rest.splice(k, 1)[0]);
    ip.discard.push(...rest);
    next(state, END);
};
OPS['ip.move'] = (state, step) => {
    const ip = state.intruderPlayer; const a = String(step.answer);
    if (a === 'cancel') { next(state, { op: 'ip.turn' }); return; }
    const i = a.lastIndexOf(':'); const it = state.intruders[a.slice(0, i)];
    if (!it) { next(state, { op: 'ip.turn' }); return; }
    spend(state, ip, step.card);
    moveIntruder(state, it, a.slice(i + 1));
    next(state, END);
};
OPS['ip.attackPick'] = (state, step) => {
    const ip = state.intruderPlayer; const p = player(state, ip.id); const a = String(step.answer);
    if (a === 'cancel') { next(state, { op: 'ip.turn' }); return; }
    const [uid, tid] = a.split(':'); const it = state.intruders[uid]; const t = player(state, Number(tid));
    if (!it || !t || t.status !== 'active') { next(state, { op: 'ip.turn' }); return; }
    const c = CARD(step.card);
    spend(state, ip, step.card);
    // Draw `c.draw` Attack cards, play one, the rest go under the deck (p. 27).
    const drawn = [];
    for (let k = 0; k < c.draw; k++) {
        if (!state.attackDeck.length) { state.attackDeck = shuffle(state, state.attackDiscard.splice(0)); log(state, 'Колода атак перемешана.', 'minor'); }
        if (state.attackDeck.length) drawn.push(state.attackDeck.shift());
    }
    if (drawn.length <= 1) { next(state, { op: 'ip.attackResolve', player: p.id, intruder: uid, target: t.id, cardId: drawn[0], rest: [] }); return; }
    ask(state, { kind: 'choice', player: p.id, title: intruderLabel(state, it) + ' атакует ' + pname(t) + ': какую карту атаки разыграть?',
        options: drawn.map(id => ({ id, label: '«' + ORIGINAL_ATTACK_BY_ID[id].name + '» — ' + attackEffectText(ORIGINAL_ATTACK_BY_ID[id], it.type) })) },
        { op: 'ip.attackChoose', player: p.id, intruder: uid, target: t.id, drawn });
};
OPS['ip.attackChoose'] = (state, step) => {
    const cardId = String(step.answer);
    next(state, { op: 'ip.attackResolve', player: step.player, intruder: step.intruder, target: step.target, cardId, rest: step.drawn.filter(x => x !== cardId) });
};
OPS['ip.attackResolve'] = (state, step) => {
    const it = state.intruders[step.intruder]; const t = player(state, step.target);
    state.attackDeck.push(...(step.rest || []));   // the unplayed cards go under the deck
    if (!it || !t || t.status !== 'active' || !step.cardId) { next(state, END); return; }
    const card = ORIGINAL_ATTACK_BY_ID[step.cardId];
    state.attackDiscard.push(step.cardId);
    fx(state, { type: 'attack', card: step.cardId, name: card.name, intruder: it.type, player: t.id, effect: attackEffectText(card, it.type), text: card.text });
    log(state, '⚔ ' + intruderLabel(state, it) + ' атакует ' + pname(t) + ': «' + card.name + '» (выбор игрока за Чужих).', 'combat');
    next(state, { op: 'attack', intruder: it.uid, player: t.id, cardId: step.cardId, context: 'phase' }, END);
};
OPS['ip.chase'] = (state, step) => {
    const t = player(state, Number(step.answer));
    if (!t || t.status !== 'active') { next(state, END); return; }
    log(state, 'Погоня: ' + pname(t) + ' бросает кубик шума.', 'event');
    next(state, { op: 'noise.roll', player: t.id, room: t.room }, END);
};
OPS['ip.prepare'] = (state, step) => {
    const id = String(step.answer);
    for (const e of step.cards) if (e !== id) state.eventDiscard.push(e);
    log(state, '👾 Подготовка: разыгрывается карта события.', 'event');
    next(state, { op: 'event.reveal', id, then: END });
};
OPS['ip.regenerate'] = (state, step) => {
    const it = state.intruders[String(step.answer)];
    if (it) { const before = it.hits; it.hits = Math.max(0, it.hits - 2); log(state, 'Восстановление: ' + intruderLabel(state, it) + ' — ран ' + before + ' → ' + it.hits + '.', 'event'); }
    next(state, END);
};
deathHooks.push(onCharacterDeath);
