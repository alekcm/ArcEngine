import { removeChySpore, killChytrid } from './chytrids.mjs';
import { isAdultEquivalent, hasAttackTarget, taserTargets, origWounds, isOriginal, findGear, REVOLVER_KEYS, INJECTOR_KEYS } from './core.mjs';
import { killCarnomorph, removeCarnomorphMutation } from './carnomorphs.mjs';
import { killVoid } from './voidseeders.mjs';
// items.mjs — item actions, searching, the support deck.

import { OPS, ask, next, log, player, pname, intrudersIn, playersInRoom, room, roomName, tileOf, restoreHealth, removeWound,
    removeFire, removeMalfunction, placeFire, placeMalfunction, drawCards, discardCard, isContam, gainContamination,
    loseHealth, handLimit, heavyCount, findRoomsByTile, intruderLabel, dropHeavy, corridorsOf, needDice, computerHere, HIBERNATION_TIME, removeIntruder,
    askEngineKnown, removeSlime, isInfected, removeCardFromGame, woundChoiceOptions, applyWoundChoice } from './core.mjs';
import { ITEMS, WOUNDS, DECK_NAMES, canLoadWith, INTRUDER_NAMES, CRAFT_RECIPES, COMPONENT_NAMES, wildcardComponent } from '../data/cards.mjs';
import { ROOM_TILES, ORIGINAL_ROOM_INFO, searchDecks } from '../ship.mjs';
import { shuffle } from '../rng.mjs';
import { isReduxCarnomorphs } from '../dlc.mjs';
import { repelIntruder, checkNest } from './intruders.mjs';
import { startSelfDestruct, stopSelfDestruct } from './events.mjs';
import { drawItem, giveItem, healChoice, removeOneContam } from './rooms.mjs';
import { dealHits, phosphateWound, applyHitsNoRoll, pickTarget } from './combat.mjs';

// -------------------------------------------------------------------------------------------------
// «Создание предметов» (original rules, p. 13 and 23) — a Basic Action costing 1 Action card.
// The shelf is the blue deck: four Craftable Items, each printing two Component symbols. An Item
// whose own corner carries the blue twin of a symbol is discarded as that component.
// -------------------------------------------------------------------------------------------------
const neighboursOf = (state, roomId) => state.ship.rooms[roomId].exits.map(e => e.to);

/** Copies of one Craftable Item left in the blue deck and its discard pile. */
export function craftStock(state, itemKey) {
    const deck = state.itemDecks.blue || [];
    const disc = (state.itemDiscard && state.itemDiscard.blue) || [];
    return deck.filter(k => k === itemKey).length + disc.filter(k => k === itemKey).length;
}

/** Items that may pay one Component symbol: the printed ones first, then (Mechanic) wildcards. */
function componentCandidates(state, p, sym, used = []) {
    const out = [];
    const push = (inst, from) => {
        const def = inst && ITEMS[inst.item];
        if (!def || used.includes(inst.uid) || out.some(c => c.inst.uid === inst.uid)) return;
        if (def.component !== sym && !wildcardComponent(p, inst, def)) return;
        out.push({ inst, def, from, wild: def.component !== sym });
    };
    for (const inst of p.items) push(inst, 'items');
    for (const q of (p.quests || [])) if (q.open) push(q, 'quests');
    return out.sort((a, b) => (a.wild ? 1 : 0) - (b.wild ? 1 : 0));
}

export function componentsAvailable(state, p, recipe) {
    const used = [];
    for (const sym of recipe.components) {
        const pick = componentCandidates(state, p, sym, used)[0];
        if (!pick) return false;
        used.push(pick.inst.uid);
    }
    return true;
}

/** Recipes the character could craft right now, plus the reason the menu button is greyed out. */
export function craftStatus(state, p) {
    const stocked = CRAFT_RECIPES.filter(r => craftStock(state, r.item) > 0);
    if (!stocked.length) return { options: [], reason: 'Создаваемых предметов в колоде не осталось' };
    const options = stocked.filter(r => componentsAvailable(state, p, r));
    return { options, reason: options.length ? '' : 'Нет подходящих компонентов' };
}

OPS['craft.pick'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const { options } = craftStatus(state, p);
    if (!options.length) { log(state, 'Создавать нечего: нет компонентов или карт в синей колоде.', 'minor'); next(state, back); return; }
    // Every recipe still on the shelf is listed: a greyed one tells the table which components are
    // missing instead of pretending the card does not exist.
    const shelf = CRAFT_RECIPES.filter(r => craftStock(state, r.item) > 0).map(r => ({
        id: r.id, label: r.name, disabled: !componentsAvailable(state, p, r),
        desc: 'Сбросить: ' + r.components.map(c => COMPONENT_NAMES[c]).join(' + ') + ' · карт в колоде: ' + craftStock(state, r.item) }));
    ask(state, { kind: 'choice', player: p.id, title: 'Создание предмета: что мастерим?', cancel: true, options: shelf },
        { op: 'craft.start', player: p.id, then: back });
};
OPS['craft.start'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const r = CRAFT_RECIPES.find(x => x.id === step.answer);
    if (!r || !componentsAvailable(state, p, r)) { next(state, back); return; }
    next(state, { op: 'craft.slot', player: p.id, recipe: r.id, slot: 0, used: [], then: back });
};
OPS['craft.slot'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const r = CRAFT_RECIPES.find(x => x.id === step.recipe);
    if (!r) { next(state, back); return; }
    const sym = r.components[step.slot];
    const opts = componentCandidates(state, p, sym, step.used || []).map(c => ({
        id: c.inst.uid, item: c.inst.item,
        label: c.def.name + (c.wild ? ' — как любой компонент' : ''),
        desc: (c.def.component ? COMPONENT_NAMES[c.def.component] : 'без символа компонента') + (c.from === 'quests' ? ' · квестовый предмет' : '') }));
    if (!opts.length) { log(state, 'Компонент «' + COMPONENT_NAMES[sym] + '» не найден — создание отменено.', 'minor'); next(state, back); return; }
    ask(state, { kind: 'choice', player: p.id, cancel: true,
        title: 'Компонент ' + (step.slot + 1) + ' из ' + r.components.length + ': ' + COMPONENT_NAMES[sym], options: opts },
        { op: 'craft.take', player: p.id, recipe: r.id, slot: step.slot, used: step.used || [], then: back });
};
OPS['craft.take'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const r = CRAFT_RECIPES.find(x => x.id === step.recipe);
    if (!r || step.answer == null || step.answer === 'cancel') { next(state, back); return; }
    const uid = String(step.answer);
    const inItems = p.items.find(i => i.uid === uid);
    const inQuests = (p.quests || []).find(q => q.uid === uid);
    const key = inItems ? inItems.item : inQuests ? inQuests.item : null;
    const def = key ? ITEMS[key] : null;
    if (!def) { next(state, back); return; }
    if (inItems) p.items = p.items.filter(i => i !== inItems);
    else p.quests = p.quests.filter(q => q !== inQuests);
    (state.itemDiscard[def.deck] = state.itemDiscard[def.deck] || []).push(key);
    log(state, '🔧 ' + pname(p) + ' тратит «' + def.name + '» как компонент.', 'minor');
    const used = [...(step.used || []), uid];
    if (step.slot + 1 < r.components.length) { next(state, { op: 'craft.slot', player: p.id, recipe: r.id, slot: step.slot + 1, used, then: back }); return; }
    next(state, { op: 'craft.finish', player: p.id, recipe: r.id, then: back });
};
OPS['craft.finish'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const r = CRAFT_RECIPES.find(x => x.id === step.recipe);
    if (!r) { next(state, back); return; }
    const deck = state.itemDecks.blue || [];
    let key = null;
    let i = deck.indexOf(r.item);
    if (i >= 0) { deck.splice(i, 1); key = r.item; }
    else {
        const disc = state.itemDiscard.blue || [];
        i = disc.indexOf(r.item);
        if (i >= 0) { disc.splice(i, 1); key = r.item; }
    }
    // Printed p. 23: an item whose deck AND discard pile are empty cannot be crafted at all.
    if (!key) { log(state, '«' + r.name + '»: карт этого предмета не осталось — создание отменено.', 'bad'); next(state, back); return; }
    giveItem(state, p, key);
    log(state, '🔧 ' + pname(p) + ' создаёт «' + ITEMS[key].name + '».', 'good');
    next(state, back);
};

export function drawSupport(state, n) {
    const out = [];
    for (let i = 0; i < n; i++) { const c = drawItem(state, 'support'); if (c) out.push(c); }
    return out;
}

/** Offer `cards` (item keys); the chosen one is gained, the rest go to the bottom of their decks. */
export function keepOneOf(state, p, cards, label, then, keep = 1, optional = false, opts = {}) {
    if (!cards.length) { log(state, 'Колода пуста — ничего не найдено.', 'minor'); next(state, then); return; }
    const options = cards.map((c, i) => {
        const d = ITEMS[c];
        const weight = d.kind === 'heavy' ? 'Тяжёлый' : d.kind === 'armor' ? 'Броня' : 'Лёгкий';
        return { id: String(i), item: c, label: d.name, desc: d.text, kind: d.kind, weight, tag: DECK_NAMES[d.deck] };
    });
    if (optional) options.push({ id: 'none', label: 'Ничего не брать', desc: 'Все карты — под низ колоды.' });
    ask(state, { kind: 'choice', player: p.id, title: keep > 1 ? 'Выберите предмет (можно оставить ещё ' + keep + ')' : 'Выберите 1 предмет (остальные — под низ колод)', secret: true, options },
        { op: 'item.keepOne', player: p.id, cards, then, keep, discardRest: !!opts.discardRest });
}
OPS['item.keepOne'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'none') { step.cards.forEach(c => state.itemDecks[ITEMS[c].deck].push(c)); log(state, pname(p) + ' ничего не берёт.', 'minor'); next(state, step.then); return; }
    const idx = Number(step.answer);
    const key = step.cards[idx];
    const rest = step.cards.filter((c, i) => i !== idx);
    const keep = (step.keep || 1) - 1;
    if (keep > 0 && rest.length) {
        giveItem(state, p, key);
        ask(state, { kind: 'choice', player: p.id, title: 'Разгрузочный жилет: оставить ещё один предмет?', secret: true,
            options: [{ id: 'none', label: 'Нет — остальные под низ колод' }, ...rest.map((c, i) => {
                const d = ITEMS[c];
                const weight = d.kind === 'heavy' ? 'Тяжёлый' : d.kind === 'armor' ? 'Броня' : 'Лёгкий';
                return { id: String(i), item: c, label: d.name, desc: d.text, kind: d.kind, weight, tag: DECK_NAMES[d.deck] };
            })] },
            { op: 'item.keepMore', player: p.id, cards: rest, then: step.then });
        return;
    }
    // The Scout's printed trait says «discard» the other two, not «put them under the deck».
    if (step.discardRest) rest.forEach(c => (state.itemDiscard[ITEMS[c].deck] = state.itemDiscard[ITEMS[c].deck] || []).push(c));
    else rest.forEach(c => state.itemDecks[ITEMS[c].deck].push(c));
    giveItem(state, p, key);
    const then = step.then;
    if (ITEMS[key].free) {
        ask(state, { kind: 'choice', player: p.id, title: '«' + ITEMS[key].name + '» можно использовать бесплатно сейчас. Использовать?', options: [{ id: 'yes', label: 'Да' }, { id: 'no', label: 'Нет' }] },
            { op: 'item.freeUse', player: p.id, key, then });
        return;
    }
    if (then && then.thenAfter) next(state, { ...then, thenAfter: undefined }, then.thenAfter); else next(state, then);
};
OPS['item.keepMore'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer !== 'none') { const key = step.cards.splice(Number(step.answer), 1)[0]; giveItem(state, p, key); }
    step.cards.forEach(c => state.itemDecks[ITEMS[c].deck].push(c));
    next(state, step.then);
};
OPS['item.freeUse'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'yes') {
        const inst = p.items.find(i => i.item === step.key);
        if (inst) { next(state, { op: 'item.use', player: p.id, uid: inst.uid, then: step.then }); return; }
    }
    next(state, step.then);
};

/** Search: one item per icon in the room, keep one.
 *
 *  The two rulesets read the room colour differently. Redux prints one item icon per card that may be
 *  drawn. The original (2018) game takes its colour from the NAME BAND of the tile («Цвет Комнаты —
 *  это цвет фона с названием этой Комнаты», p. 23): a green/orange/yellow/red Room draws from that one
 *  deck, a WHITE Room lets the player pick any of the three, and the Nest and the slime-covered Room
 *  cannot be searched at all. Nothing here may fall back to the Redux icons in an original game. */
export function searchRoom(state, p, then, roomId = p.room, { scavenging = false, color } = {}) {
    const tile = tileOf(state, roomId);
    const icons = tile ? ROOM_TILES[tile].items : [];
    const drawn = [];
    const originalBase = state.rules === 'original';
    const rs = state.roomState[roomId];
    if (originalBase) {
        const info = tile ? ORIGINAL_ROOM_INFO[tile] : null;
        const decks = tile ? searchDecks(tile, 'original') : [];
        if (!rs || !(rs.itemsLeft > 0) || !decks.length || (info && info.color === 'dark')) {
            log(state, 'В этой комнате больше нет доступных предметов для поиска.', 'minor');
            next(state, then);
            return;
        }
        const white = !!(info && info.color === 'white');
        // Scout «Собиратель» (printed): in a white Room the Search takes one card from each of the
        // three decks, keeps one and discards the other two.
        if (p.charId === 'scout' && white && !color) {
            if (!scavenging) rs.itemsLeft--;
            const three = ['red', 'green', 'yellow'].map(d => drawItem(state, d, true)).filter(Boolean);
            log(state, pname(p) + ': «Собиратель» — по карте из красной, зелёной и жёлтой колод, остаётся одна.', 'action');
            keepOneOf(state, p, three, 'items', then, 1, false, { discardRest: true });
            return;
        }
        const colors = [...new Set(decks)];
        if (!color && colors.length > 1) {
            ask(state, { kind: 'choice', player: p.id, title: 'Поиск: выберите цвет колоды предметов (белая комната — любая колода)',
                options: colors.map(c => ({ id: c, label: DECK_NAMES[c] || c })) },
                { op: 'search.originalColor', player: p.id, then, roomId, scavenging });
            return;
        }
        if (!scavenging) rs.itemsLeft--;
        // Original Search draws two cards from the Room's own deck, keeping one.
        const deck = color || colors[0];
        if (deck && colors.includes(deck)) for (let i = 0; i < 2; i++) { const c = drawItem(state, deck, true); if (c) drawn.push(c); }
    } else {
        // Quiet: the drawn items are already on the table as a picker, no card has to fly anywhere.
        for (const color of icons) { const c = drawItem(state, color, true); if (c) drawn.push(c); }
    }
    log(state, pname(p) + ' обыскивает комнату' + (roomId !== p.room ? ' (' + roomName(state, roomId) + ')' : '') + ' (' + (originalBase ? 2 : icons.length) + ' предм.).', 'action');
    keepOneOf(state, p, drawn, 'items', then, p.armor && ITEMS[p.armor.item].vest ? 2 : 1);
}
OPS['search.originalColor'] = (state, step) => {
    const p = player(state, step.player);
    if (!p) return;
    searchRoom(state, p, step.then, step.roomId, { scavenging: step.scavenging, color: step.answer });
};

// ---------------------------------------------------------------------------------------------
// Using items
// ---------------------------------------------------------------------------------------------
OPS['item.use'] = (state, step) => {
    const p = player(state, step.player);
    // `ignoreRequirement` marks an activation forced by Tools.
    const inst = p.items.find(i => i.uid === step.uid) || (p.armor && p.armor.uid === step.uid ? p.armor : null);
    const back = step.then || { op: 'turn.choose' };
    if (!inst) { next(state, back); return; }
    const def = ITEMS[inst.item];
    const consume = () => { if (def.oneUse) { p.items = p.items.filter(i => i !== inst); (state.itemDiscard[def.deck] = state.itemDiscard[def.deck] || []).push(inst.item); } };
    const choose = (title, options, op, extra) => ask(state, { kind: 'choice', player: p.id, title, options, cancel: false }, { op, player: p.id, uid: inst.uid, then: back, ...extra });
    // Synthetic (printed): "You can only restore or discard Serious Wounds using your Self-Repair
    // card. You cannot use 🩹 Items on yourself." — a healing card does nothing for the Android.
    // Printed: "…by using Reagent or Stimulant Items (instead of their normal effect)".
    const needleAmmoSource = ['reagent', 'stimulants'].includes(inst.item);
    const needleGun = needleAmmoSource
        ? (p.items || []).find(i => INJECTOR_KEYS.includes(i.item) && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, inst.item))
        : null;
    if (needleGun && !step.itemMode) {
        ask(state, { kind: 'choice', player: p.id, title: 'Использовать «' + def.name + '» как обычно или зарядить Игольник?',
            options: [{ id: 'effect', label: 'Обычный эффект «' + def.name + '»' }, { id: 'load', label: 'Зарядить Игольник (+1 патрон)' }] },
            { op: 'item.needleLoadChoice', player: p.id, uid: inst.uid, needleUid: needleGun.uid, then: back });
        return;
    }
    if (p.charId === 'android' && ['medkit', 'woundOrHeal2', 'autodoc'].includes(def.use)) {
        log(state, pname(p) + ': «Синтетик» — карты лечения на себе не работают, нужна «Самопочинка».', 'minor');
        next(state, back); return;
    }
    if (p.charId === 'android' && def.use === 'draw2orHeal2') {
        consume(); drawCards(state, p, 2);
        log(state, pname(p) + ': «Синтетик» — вместо лечения берёт 2 карты.', 'minor');
        next(state, back); return;
    }
    switch (def.use) {
        // ---- printed 2018 cards (no Redux twin) -------------------------------------------------
        case 'origBandages':
            // «Обработайте 1 Тяжёлую Травму ИЛИ вылечите все Лёгкие Травмы» — `healChoice` with hp 2
            // under the original wound model offers exactly those two options.
            consume(); healChoice(state, p, 2, back, 1); return;
        case 'origAlcohol': {
            consume();
            const contam = p.hand.filter(isContam);
            if (!contam.length) { log(state, 'В руке нет карт Заражения, сканировать нечего.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'cards', secret: true, player: p.id, title: 'Алкоголь: какую карту Заражения просканировать?',
                cards: contam, min: 1, max: 1 }, { op: 'item.origAlcohol', player: p.id, then: back });
            return;
        }
        case 'origClothing': {
            consume();
            const opts = [];
            if (p.slime) opts.push({ id: 'slime', label: 'Сбросить маркер Слизи' });
            opts.push(...woundChoiceOptions(state, p, 'w:'));
            if (!opts.length) { log(state, 'Одежда: ни слизи, ни тяжёлых травм.', 'minor'); next(state, back); return; }
            choose(def.name, opts, 'item.origClothing');
            return;
        }
        case 'origMilitaryDrugs': {
            consume();
            ask(state, { kind: 'cards', player: p.id, title: 'Военные препараты: сколько карт сбросить? (берёте на 1 больше)',
                cards: [...p.hand], min: 0, max: p.hand.length }, { op: 'item.origDrugsDrawn', player: p.id, then: back });
            return;
        }
        case 'origDecoy': {
            consume();
            ask(state, { kind: 'room', player: p.id, title: 'Приманка: в какую соседнюю Комнату сманить Чужих?',
                rooms: neighboursOf(state, p.room) }, { op: 'item.origDecoy', player: p.id, then: back });
            return;
        }
        case 'origReconDrone': {
            consume();
            const un = Object.keys(state.ship.rooms).filter(r => !room(state, r).explored);
            if (!un.length) { log(state, 'Неразведанных Комнат нет.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'room', player: p.id, title: 'Дрон-разведчик: какую неразведанную Комнату посмотреть?', rooms: un },
                { op: 'item.origReconDrone', player: p.id, then: back });
            return;
        }
        case 'origExtendedMag': {
            const guns = [...p.items, p.armor].filter(i => i && ITEMS[i.item].weapon && ITEMS[i.item].weapon.energy);
            if (!guns.length) { log(state, 'Увеличенный магазин: нет энергооружия.', 'minor'); next(state, back); return; }
            if (guns.length === 1) { next(state, { op: 'item.origExtendedMag', player: p.id, answer: guns[0].uid, itemUid: inst.uid, then: back }); return; }
            ask(state, { kind: 'choice', player: p.id, title: 'Увеличенный магазин: к какому энергооружию прикрепить?',
                options: guns.map(g => ({ id: g.uid, label: ITEMS[g.item].name })) },
                { op: 'item.origExtendedMag', player: p.id, itemUid: inst.uid, then: back });
            return;
        }
        case 'cuffKey': {
            // «Ключ от наручников» (printed): discard it to remove the Convict's Cuffs — the only
            // card that takes them off under the original rules.
            const wearer = state.players.find(o => (o.items || []).some(i => i.item === 'cuffs' && !i.flipped));
            if (!wearer) { log(state, 'Ключ от наручников: наручников в игре нет.', 'minor'); next(state, back); return; }
            consume();
            const c = wearer.items.find(i => i.item === 'cuffs' && !i.flipped);
            c.charge = 0; c.flipped = true;
            log(state, 'Ключ от наручников: ' + pname(wearer) + ' снимает наручники.', 'good');
            next(state, back); return;
        }
        case 'origSmokeGrenade': {
            consume();
            for (const o of playersInRoom(state, p.room)) {
                if (o.id === p.id || o.status !== 'active') continue;
                const pick = o.hand.find(c => !isContam(c));
                if (pick) discardCard(state, o, pick);
            }
            log(state, pname(p) + ' бросает дымовую гранату и уходит: Чужие не атакуют.', 'action');
            next(state, { op: 'move.start', player: p.id, noAttacks: true, then: back });
            return;
        }
        case 'origCommKey': {
            if (!computerHere(state, p)) { log(state, 'Ключ связи работает только в Комнате с Компьютером.', 'minor'); next(state, back); return; }
            const marked = state.players.filter(o => o.id !== p.id && o.status === 'active' && o.signal);
            if (!marked.length) { log(state, 'Ключ связи: нет Персонажа с маркером Сигнала.', 'minor'); next(state, back); return; }
            consume();
            ask(state, { kind: 'choice', player: p.id, title: 'Ключ связи: чью карту Цели посмотреть?',
                options: marked.map(o => ({ id: String(o.id), label: pname(o) })) }, { op: 'item.origCommKey', player: p.id, then: back });
            return;
        }
        case 'origChemicals': {
            consume();
            const flamer = [...p.items, p.armor].find(i => i && i.item === 'craftFlamethrower');
            if (!flamer) { log(state, 'Химикаты: у вас нет Огнемёта.', 'minor'); next(state, back); return; }
            flamer.ammo = ITEMS.craftFlamethrower.weapon.max;
            log(state, pname(p) + ': «Огнемёт» заряжен полностью.', 'good');
            next(state, back); return;
        }
        case 'origSpaceSuit': {
            const here = tileOf(state, p.room);
            const yellow = r => { const t = tileOf(state, r); return !!(t && ORIGINAL_ROOM_INFO[t] && ORIGINAL_ROOM_INFO[t].color === 'yellow'); };
            if (!here || !yellow(p.room)) { log(state, 'Скафандр работает только в Жёлтой Комнате.', 'minor'); next(state, back); return; }
            const targets = Object.keys(state.ship.rooms).filter(r => r !== p.room && yellow(r));
            if (!targets.length) { log(state, 'Скафандр: другой Жёлтой Комнаты нет.', 'minor'); next(state, back); return; }
            consume();
            ask(state, { kind: 'room', player: p.id, title: 'Скафандр: в какую Жёлтую Комнату?', rooms: targets },
                { op: 'item.origSpaceSuit', player: p.id, then: back });
            return;
        }
        case 'deactivationModule': {
            // Printed: the card is a REACTION in the Event Phase, not a turn action. Using it from the
            // item menu therefore only tells the table where it fires — the Intruder Attack window in
            // the Event Phase offers it (see engine/combat.mjs).
            log(state, '«' + def.name + '» — реакция: он предлагается в окне атаки чужого в Фазе Событий (БОЕЗАПАС: ' + (inst.charge || 0) + ').', 'minor');
            next(state, back); return;
        }
        case 'repelAdult': {
            // Printed original «Синтетическая еда»: 「Возьмите 2 карты Действия из своей колоды」.
            // The Redux card of the same name repels an Adult — the two are not the same card.
            if (isOriginal(state) && inst.item === 'synthFood') {
                consume(); drawCards(state, p, 2);
                log(state, pname(p) + ': «Синтетическая еда» — взято 2 карты Действия.', 'minor');
                next(state, back); return;
            }
            const adults = intrudersIn(state, p.room).filter(i => isAdultEquivalent(state, i));
            consume();
            if (!adults.length) { log(state, 'Взрослых чужих нет.', 'minor'); next(state, back); return; }
            if (adults.length === 1) { OPS['item.repelAdult'](state, { player: p.id, answer: adults[0].uid, then: back }); return; }
            choose(def.name + ': кого отогнать?', adults.map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'item.repelAdult');
            return;
        }
        case 'draw2orHeal2':
            consume();
            choose('Стимуляторы', [{ id: 'draw', label: 'Взять 2 карты' }, { id: 'heal', label: 'Восстановить 2 здоровья' }], 'item.simpleChoice');
            return;
        case 'draw3': consume(); drawCards(state, p, 3); next(state, back); return;
        case 'autodoc':
            consume();
            for (const c of [...p.hand]) discardCard(state, p, c);
            for (const c of [...p.deck]) { p.deck.splice(p.deck.indexOf(c), 1); p.discard.push(c); }
            p.discard = p.discard.filter(c => !isContam(c));
            if (p.larva) { p.larva = false; log(state, 'Личинка удалена.', 'good'); }
            removeSlime(state, p);
            if (state.enemySet === 'chytrids' && removeChySpore(state, p)) log(state, 'Спора удалена.', 'good');
            removeCarnomorphMutation(state, p);
            log(state, pname(p) + ': автодок удалил все заражения.', 'good');
            p.passed = true; next(state, { op: 'turn.end' }); return;
        case 'medkit':
            consume();
            // Original «Аптечка»: dress 1 Serious Wound OR heal 1 dressed one — no Light-Wound healing.
            if (origWounds(state)) { healChoice(state, p, 0, back, 1); return; }
            healChoice(state, p, 3, back, 2); return;   // Serious Wound and/or 3 Health
        case 'woundOrHeal2':
            consume();
            if (inst.item === 'stapler') removeSlime(state, p);
            healChoice(state, p, 2, back); return;
        case 'removeContam1': consume(); removeOneContam(state, p); next(state, back); return;
        case 'adrenaline':
            // Printed original «Инъекция адреналина» draws 1 card; the Redux card draws 2.
            consume(); drawCards(state, p, isOriginal(state) ? 1 : 2); p.adrenalineTurn = true;
            log(state, pname(p) + ': любое число действий в этом ходу!', 'good');
            next(state, back); return;
        case 'supportCrate': consume(); keepOneOf(state, p, drawSupport(state, 3), 'support', back); return;
        case 'toggleSelfDestruct': {
            // Printed original: 「Если вы находитесь в Комнате с Компьютером…」 — the Redux card also
            // requires the computer to be free of a Malfunction marker. The yellow division of the
            // counter already blocks stopping it (`stopSelfDestruct`).
            if (!computerHere(state, p) || (!isOriginal(state) && room(state, p.room).malfunction)) {
                log(state, '«Ключ самоуничтожения» работает только в Комнате с Компьютером'
                    + (isOriginal(state) ? '.' : ' без поломки.'), 'minor');
                next(state, back); return;
            }
            consume(); if (state.selfDestruct > 0) stopSelfDestruct(state); else startSelfDestruct(state); next(state, back); return;
        }
        case 'grenade': {
            // Printed original «Граната»: one Intruder in your or a neighbouring Room takes 2 Wounds,
            // and everybody sharing his Room (you included) takes 1 Wound/Serious Wound. No eggs, no
            // 3 Health for the thrower's Room — that is the Redux card.
            if (isOriginal(state)) {
                const opts = [];
                for (const r of [p.room, ...state.ship.rooms[p.room].exits.map(e => e.to)]) {
                    for (const it of intrudersIn(state, r)) opts.push({ id: it.uid, label: intruderLabel(state, it) + ' — ' + roomName(state, r) });
                }
                if (!opts.length) { log(state, 'Граната: поблизости нет Чужого.', 'minor'); next(state, back); return; }
                consume();
                choose('Граната: по кому? (2 Раны ему, 1 всем в его Комнате)', opts, 'item.grenadeOrig');
                return;
            }
            const launcher = p.items.find(i => ITEMS[i.item].weapon && ITEMS[i.item].weapon.grenadeOnly && i.ammo < ITEMS[i.item].weapon.max);
            if (launcher && !step.thrown) {
                choose('Граната', [{ id: 'throw', label: 'Бросить' }, { id: 'load', label: 'Зарядить гранатомёт' }], 'item.grenadeLoad', { launcher: launcher.uid });
                return;
            }
            const rooms = [p.room, ...state.ship.rooms[p.room].exits.map(e => e.to)].filter(r => intrudersIn(state, r).length || room(state, r).objects.some(o => o.type === 'egg') || (tileOf(state, r) === 'nest' && state.nestEggs > 0));
            if (!rooms.length) { log(state, 'Граната: поблизости нет цели.', 'minor'); next(state, back); return; }
            consume();
            ask(state, { kind: 'room', player: p.id, title: 'Граната: куда бросить?', rooms }, { op: 'item.grenade', player: p.id, then: back });
            return;
        }
        case 'flashbangMove': consume(); next(state, { op: 'move.start', player: p.id, noAttacks: true, then: back }); return;
        case 'energyCharge': {
            consume();
            const opts = [];
            if (isOriginal(state)) {
                // Printed original «Энергозаряд»: fully reload one ENERGY Weapon, or open/close a Door
                // in a corridor leading to YOUR Room.
                for (const w of [...p.items, p.armor].filter(i => i && ITEMS[i.item].weapon && ITEMS[i.item].weapon.energy && i.ammo < (ITEMS[i.item].weapon.max + (i.ammoMaxBonus || 0)))) {
                    opts.push({ id: 'w:' + w.uid, label: 'Зарядить полностью: ' + ITEMS[w.item].name });
                }
                for (const c of corridorsOf(state, p.room)) {
                    if (c.id !== 'tech' && state.ship.corridors[c.id].door !== 'destroyed') opts.push({ id: 'door:' + c.id, label: 'Открыть/закрыть дверь ' + c.id });
                }
                if (!opts.length) { log(state, 'Нет энергооружия или двери у вашей Комнаты.', 'minor'); next(state, back); return; }
                choose('Энергозаряд', opts, 'item.energyOrig');
                return;
            }
            if (Object.values(state.ship.corridors).some(c => c.door !== 'destroyed')) opts.push({ id: 'door', label: 'Открыть/закрыть дверь' });
            for (const w of p.items.filter(i => ITEMS[i.item].weapon && i.ammo < ITEMS[i.item].weapon.max && !ITEMS[i.item].weapon.grenadeOnly && canLoadWith(i.item, 'energyCharge'))) opts.push({ id: 'w:' + w.uid, label: 'Зарядить (+3): ' + ITEMS[w.item].name });
            for (const w of [...p.items, p.armor].filter(i => i && ITEMS[i.item].ammoMax && i.ammo < ITEMS[i.item].ammoMax)) opts.push({ id: 'w:' + w.uid, label: 'Зарядить (+3): ' + ITEMS[w.item].name });
            if (!opts.length) { log(state, 'Нет двери или оружия для энергозаряда.', 'minor'); next(state, back); return; }
            choose('Энергозаряд', opts, 'item.energy');
            return;
        }
        case 'evacKey': {
            // Printed: "If you are in an Evacuation Section Room …" — anywhere else the card does nothing.
            if (!['evacA', 'evacB'].includes(tileOf(state, p.room))) {
                log(state, '«' + def.name + '»: нужно быть в комнате эвакуационной секции.', 'minor');
                next(state, back); return;
            }
            const sec = tileOf(state, p.room) === 'evacA' ? 'A' : 'B';
            const pods = state.pods.filter(x => x.section === sec && !x.launched && !x.removed);
            if (!pods.length) {
                log(state, '«' + def.name + '»: в этой секции не осталось капсул.', 'minor');
                next(state, back); return;
            }
            consume();
            choose('Ключ эвакуации: какую капсулу переключить?', pods.map(x => ({ id: String(x.num), label: 'Капсула №' + x.num + ' — ' + (x.locked ? 'заблокирована' : 'открыта') })), 'item.hatch');
            return;
        }
        case 'taser': {
            const targets = taserTargets(state, p);
            // The crafted Taser (blue deck) prints «он получает 1 рану И отступает».
            const wound = !!def.taserWound;
            const opts = targets.intruders.map(i => ({ id: 'i:' + i.uid, label: (wound ? '1 рана и отступит: ' : 'Отогнать: ') + intruderLabel(state, i) }));
            for (const o of targets.players) opts.push({ id: 'p:' + o.id, label: pname(o) + ' сбрасывает все карты' });
            if (!opts.length) { log(state, 'Для шокера нет цели в комнате.', 'minor'); next(state, back); return; }
            consume();
            choose(wound ? 'Тазер' : 'Шокер', opts, 'item.taser', { wound });
            return;
        }
        case 'molotov': {
            const rooms = [p.room, ...state.ship.rooms[p.room].exits.map(e => e.to)].filter(r => intrudersIn(state, r).length);
            if (!rooms.length) { log(state, 'Коктейль Молотова: в вашей и соседних комнатах нет чужих.', 'minor'); next(state, back); return; }
            consume();
            ask(state, { kind: 'room', player: p.id, title: 'Коктейль Молотова: в какую комнату?', rooms }, { op: 'item.molotov', player: p.id, then: back });
            return;
        }
        case 'antidote': {
            // Printed: scan every card of your deck, remove all INFECTED cards and the Larva, then
            // take 1 Contamination, reshuffle your Action cards and Pass.
            consume();
            let removed = 0;
            for (const c of [...p.deck]) if (isInfected(state, c)) { removeCardFromGame(state, p, c); removed++; }
            for (const c of [...p.hand]) if (isInfected(state, c)) { removeCardFromGame(state, p, c); removed++; }
            if (p.larva) { p.larva = false; removed++; log(state, 'Антидот убирает личинку.', 'good'); }
            log(state, removed ? '💉 Антидот: удалено карт с заражением — ' + removed + '.' : '💉 Антидот: заражения не нашлось.', removed ? 'good' : 'minor');
            p.deck = shuffle(state, [...p.deck, ...p.discard.splice(0)]);
            gainContamination(state, p, 1);
            p.passed = true;
            log(state, pname(p) + ' обязан(а) спасовать (Антидот).', 'minor');
            next(state, back);
            return;
        }
        case 'logCodes': {
            consume();
            const others = state.players.filter(o => o.id !== p.id);
            choose('Чьи цели посмотреть?', others.map(o => ({ id: String(o.id), label: pname(o) })), 'item.logCodes');
            return;
        }
        case 'detonator': {
            consume();
            const rooms = Object.keys(state.ship.rooms).filter(r => { const t = tileOf(state, r); return t && ROOM_TILES[t].items.includes('red'); });
            if (!rooms.length) { log(state, 'Нет разведанных комнат с военным снаряжением.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'room', player: p.id, title: 'Детонатор: какую комнату взорвать?', rooms }, { op: 'item.detonate', player: p.id, then: back });
            return;
        }
        case 'cables': {
            consume();
            const opts = p.items.filter(i => ITEMS[i.item].weapon && i.ammo < ITEMS[i.item].weapon.max && canLoadWith(i.item, 'cables')).map(w => ({ id: 'w:' + w.uid, label: 'Зарядить (+3): ' + ITEMS[w.item].name }));
            const tile = tileOf(state, p.room);
            if (computerHere(state, p) && room(state, p.room).malfunction) opts.push({ id: 'fix', label: 'Устранить поломку и использовать компьютер' });
            if (!opts.length) { next(state, back); return; }
            choose('Кабели', opts, 'item.cables');
            return;
        }
        case 'ductTape': case 'tools': case 'mechTools': {
            if (def.oneUse) consume();
            const opts = [];
            if (room(state, p.room).malfunction) opts.push({ id: 'malf', label: 'Устранить поломку в комнате' });
            if (state.ship.rooms[p.room].kind === 'engine') opts.push({ id: 'engine', label: 'Починить/сломать двигатель' });
            if (def.use === 'ductTape' && heavyCount(p) >= 2) {
                opts.push({ id: 'tape', label: 'Склеить 2 тяжёлых предмета (+1 к вместимости рук)' });
            }
            // Printed on the Redux Tools card: "you may activate your Quest Item ignoring its
            // activation requirement". The original Tools card prints no such thing.
            // Printed original «Инструменты» (Docs: CARDS_ORIGINAL_ITEMS_RU.md): the third option is a
            // Door of any corridor leading to YOUR Room.
            if (isOriginal(state)) {
                for (const c of corridorsOf(state, p.room)) {
                    if (c.id !== 'tech' && state.ship.corridors[c.id].door !== 'destroyed') { opts.push({ id: 'door:' + c.id, label: 'Открыть/закрыть дверь ' + c.id }); }
                }
            }
            if (def.use === 'tools' && state.rules !== 'original') {
                const quest = (p.quests || []).find(q => !q.open);
                if (quest) opts.push({ id: 'quest', label: 'Активировать квестовый предмет: «' + ITEMS[quest.item].name + '» (игнорируя требование)' });
            }
            if (!opts.length) { log(state, 'Нечего чинить здесь.', 'minor'); next(state, back); return; }
            choose(def.name, opts, 'item.repair');
            return;
        }
        case 'engineKey': {
            consume();
            const tile = tileOf(state, p.room);
            const opts = [];
            if (computerHere(state, p) && !room(state, p.room).malfunction) [1, 2, 3].forEach(n => opts.push({ id: 'chk:' + n, label: 'Проверить двигатель №' + n }));
            for (const r of Object.values(state.ship.rooms).filter(r => r.kind === 'engine')) opts.push({ id: 'go:' + r.id, label: 'Переместиться к двигателю №' + r.engineNo + ' и спасовать' });
            choose('Ключ двигателя', opts, 'item.engineKey');
            return;
        }
        case 'extinguisher': {
            consume();
            // Printed: "Repel 1 Intruder from the Room. OR Discard a Fire." Neither target names
            // another Room, and rules 1.1 (Local effects) resolves an unspecified target in the
            // Room of the Character performing the effect — so both stay in the user's Room.
            const opts = [];
            if (room(state, p.room).fire) opts.push({ id: 'fire', label: 'Потушить огонь' });
            for (const i of intrudersIn(state, p.room)) opts.push({ id: 'i:' + i.uid, label: 'Отогнать: ' + intruderLabel(state, i) });
            if (!opts.length) { next(state, back); return; }
            choose('Огнетушитель', opts, 'item.extinguisher');
            return;
        }
        case 'cartridge': {
            consume();
            const gun = findGear(p, REVOLVER_KEYS);
            if (gun) { gun.ammo = ITEMS[gun.item].weapon.max; log(state, 'Револьвер перезаряжен полностью.', 'good'); }
            else log(state, 'Нечего перезаряжать.', 'minor');
            next(state, back); return;
        }
        case 'glowstick': {
            consume();
            const canMove = state.ship.rooms[p.room].exits.some(e => state.ship.corridors[e.corridor].door !== 'closed' && !room(state, e.to).explored);
            const opts = [];
            if (canMove) opts.push({ id: 'move', label: 'Перейти в неразведанную комнату без шума' });
            if (hasAttackTarget(state, p.room)) opts.push({ id: 'melee', label: 'Ближний бой без заражения и ответа' });
            if (!opts.length) { log(state, 'Для химического фонаря нет допустимого эффекта.', 'minor'); next(state, back); return; }
            choose('Химический фонарь', opts, 'item.glowstick');
            return;
        }
        case 'nemesisPlans': {
            consume();
            const un = Object.keys(state.ship.rooms).filter(r => !room(state, r).explored);
            if (!un.length) {
                ask(state, { kind: 'info', player: p.id, title: 'Чертежи «Немезиды»', text: 'Неразведанных комнат нет.' }, { op: 'noop', then: back });
                return;
            }
            if (un.length === 1) {
                const r = un[0];
                p.knownTiles = p.knownTiles || {};
                p.knownTiles[r] = state.secret.tiles[r];
                log(state, pname(p) + ' изучает чертежи корабля («Чертежи «Немезиды»»).', 'action');
                ask(state, { kind: 'info', player: p.id, title: 'Чертежи «Немезиды» (только вы это видите)', text: 'Комната ' + r + ': ' + ROOM_TILES[state.secret.tiles[r]].name }, { op: 'noop', then: back });
                return;
            }
            log(state, pname(p) + ' изучает чертежи корабля («Чертежи «Немезиды»»).', 'action');
            ask(state, { kind: 'room', player: p.id, title: 'Чертежи «Немезиды»: выберите первую неразведанную комнату (1 из 2)', rooms: un },
                { op: 'item.nemesisPlans.first', player: p.id, then: back });
            return;
        }
        case 'reagent': {
            consume();
            placeFire(state, p.room, 'реагент');
            const adults = intrudersIn(state, p.room).filter(i => isAdultEquivalent(state, i));
            if (adults.length <= 1) { if (adults[0]) repelIntruder(state, adults[0]); next(state, back); return; }
            choose('Реагент: кого отогнать?', adults.map(i => ({ id: i.uid, label: intruderLabel(state, i) })), 'item.repelOnly');
            return;
        }
        case 'techPlan': {
            consume();
            const rooms = Object.keys(state.ship.rooms).filter(r => state.ship.rooms[r].tech && r !== p.room);
            ask(state, { kind: 'room', player: p.id, title: 'План тех. коридоров: куда?', rooms }, { op: 'item.techMove', player: p.id, then: back });
            return;
        }
        case 'engEquip': {
            // Printed: "Discard a Malfunction or a Fire. OR Open or Close 1 Door." The markers are
            // local (rules 1.1: an unspecified target is resolved in your Room); the Door was always
            // resolved ship-wide by the engine, which the card does not forbid either way.
            const rs = room(state, p.room);
            const opts = [];
            if (rs.malfunction) opts.push({ id: 'malf', label: 'Убрать поломку в комнате' });
            if (rs.fire) opts.push({ id: 'fire', label: 'Потушить пожар в комнате' });
            if (Object.values(state.ship.corridors).some(c => c.door !== 'destroyed')) opts.push({ id: 'door', label: 'Открыть/закрыть дверь' });
            if (!opts.length) { log(state, '«' + def.name + '»: нет поломки, пожара или целой двери.', 'minor'); next(state, back); return; }
            choose('Инженерный набор', opts, 'item.engEquip');
            return;
        }
        case 'secControl': {
            const rooms = Object.keys(state.ship.rooms).filter(r => intrudersIn(state, r).length && tileOf(state, r) && ROOM_TILES[tileOf(state, r)].items.includes('red'));
            if (!rooms.length) { log(state, 'Нет комнат с военным снаряжением и чужими.', 'minor'); next(state, back); return; }
            ask(state, { kind: 'room', player: p.id, title: 'Пульт охраны: в какой комнате стрелять?', rooms }, { op: 'item.secRoom', player: p.id, uid: inst.uid, then: back });
            return;
        }
    }
    if (OPS['item2.use']) { OPS['item2.use'](state, { ...step, then: back }); return; }
    log(state, 'Эффект предмета не реализован.', 'bad');
    next(state, back);
};

OPS['item.engEquip'] = (state, step) => {
    const p = player(state, step.player);
    const tok = String(step.answer || '');
    // Rules 1.1: the marker is discarded in the user's own Room, so a stale or forged answer that
    // names another Room must not clear it.
    if (tok === 'malf' || tok === 'malf:' + p.room) {
        if (state.roomState[p.room]?.malfunction) removeMalfunction(state, p.room); else log(state, 'В этой комнате нет поломки.', 'minor');
        next(state, step.then); return;
    }
    if (tok === 'fire' || tok === 'fire:' + p.room) {
        if (state.roomState[p.room]?.fire) removeFire(state, p.room); else log(state, 'В этой комнате нет пожара.', 'minor');
        next(state, step.then); return;
    }
    const cors = Object.values(state.ship.corridors).filter(c => c.door !== 'destroyed');
    if (!cors.length) { const own = p.items.find(i => i.uid === step.uid); log(state, '«' + (own ? ITEMS[own.item].name : 'Инженерный набор') + '»: целых дверей не осталось.', 'minor'); next(state, step.then); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Какую дверь переключить?', options: cors.map(c => ({ id: c.id, label: c.id + ' (' + (c.door === 'closed' ? 'закрыта' : 'открыта') + ')' })) }, { op: 'item.toggleDoor', player: p.id, then: step.then });
};
OPS['item.secRoom'] = (state, step) => {
    const p = player(state, step.player);
    const its = intrudersIn(state, step.answer);
    if (!its.length) { next(state, step.then); return; }
    if (its.length === 1) { next(state, { op: 'item.secFire', player: p.id, uid: step.uid, target: its[0].uid, then: step.then }); return; }
    ask(state, { kind: 'choice', player: p.id, title: 'Пульт охраны: в кого стрелять?', options: its.map(t => ({ id: t.uid, label: intruderLabel(state, t) })) }, { op: 'item.secTarget', player: p.id, uid: step.uid, then: step.then });
};
OPS['item.secTarget'] = (state, step) => next(state, { op: 'item.secFire', player: step.player, uid: step.uid, target: step.answer, then: step.then });
OPS['item.secFire'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.target];
    const inst = p.items.find(i => i.uid === step.uid);
    if (!it || !inst) { next(state, step.then); return; }
    if (it.type !== 'larva' && needDice(state, step, 'combat', p.id, 'Бросок боя — пульт охраны')) return;
    log(state, '🔫 Пульт охраны: турель стреляет в ' + intruderLabel(state, it) + ' (' + roomName(state, it.room) + ').', 'combat');
    dealHits(state, p, it, 1, 0, {});
    if (state.lastRoll && state.lastRoll.die === 'combat' && state.lastRoll.value === 6) { inst.broken = true; log(state, 'На пульт охраны положен жетон — он выходит из строя.', 'bad'); }
    next(state, step.then);
};
OPS['perimeter.pay'] = (state, step) => {
    const p = player(state, step.player);
    const dev = p.items.find(i => i.uid === step.uid);
    if (step.answer !== 'yes' || !dev) { next(state, step.then); return; }
    // Printed: discard 1 Action card to skip the Noise roll / Encounter in the Event Phase.
    payCost(state, p, 1, step.then, 'Охранный периметр: сбросьте 1 карту действия');
};
/** Synthetic Food: repel the chosen Adult, then a Noise roll in the Room it moved to. */
OPS['item.repelAdult'] = (state, step) => {
    const p = player(state, step.player); const it = state.intruders[step.answer];
    if (it && repelIntruder(state, it)) next(state, { op: 'noise.roll', player: p.id, room: it.room }, step.then); else next(state, step.then);
};
OPS['item.repelOnly'] = (state, step) => { const it = state.intruders[step.answer]; if (it) repelIntruder(state, it); next(state, step.then); };
OPS['item.needleLoadChoice'] = (state, step) => {
    const p = player(state, step.player), item = p.items.find(i => i.uid === step.uid), gun = p.items.find(i => i.uid === step.needleUid);
    const source = item?.item;
    if (step.answer === 'load' && item && gun && source && canLoadWith(gun.item, source)
        && gun.ammo < ITEMS[gun.item].weapon.max && ITEMS[item.item].oneUse) {
        gun.ammo++;
        p.items = p.items.filter(i => i !== item);
        (state.itemDiscard[ITEMS[item.item].deck] = state.itemDiscard[ITEMS[item.item].deck] || []).push(item.item);
        log(state, '«' + ITEMS[gun.item].name + '» заряжен картой «' + ITEMS[item.item].name + '»: ' + gun.ammo + '/' + ITEMS[gun.item].weapon.max + '.', 'good');
        next(state, step.then);
        return;
    }
    next(state, { op: 'item.use', player: p.id, uid: step.uid, itemMode: 'normal', then: step.then });
};
OPS['item.simpleChoice'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'draw') drawCards(state, p, 2); else restoreHealth(state, p, 2);
    next(state, step.then);
};
OPS['item.grenadeLoad'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'load') {
        const l = p.items.find(i => i.uid === step.launcher), g = p.items.find(i => i.uid === step.uid);
        if (l && g) { l.ammo = ITEMS[l.item].weapon.max; p.items = p.items.filter(i => i !== g); (state.itemDiscard.red = state.itemDiscard.red || []).push(g.item); log(state, 'Гранатомёт заряжен.', 'good'); }
        next(state, step.then); return;
    }
    next(state, { op: 'item.use', player: p.id, uid: step.uid, thrown: true, then: step.then });
};
OPS['item.grenade'] = (state, step) => {
    const p = player(state, step.player);
    const r = step.answer;
    log(state, '💣 ' + pname(p) + ' бросает гранату в ' + roomName(state, r) + '!', 'combat');
    for (const it of intrudersIn(state, r)) { if (!state.intruders[it.uid]) continue; dealHits(state, p, it, 2, 0, { explosive: true }); }
    // Growth is not an Intruder for item effects; only an actual attack can target it.
    const rs = room(state, r);
    let eggs = 0;
    for (let i = rs.objects.length - 1; i >= 0 && eggs < 2; i--) if (rs.objects[i].type === 'egg') { rs.objects.splice(i, 1); eggs++; }
    let nestNoise = null;
    if (tileOf(state, r) === 'nest') { while (eggs < 2 && state.nestEggs > 0) { state.nestEggs--; eggs++; } checkNest(state); nestNoise = { op: 'noise.roll', player: p.id, room: p.room }; }
    if (eggs) log(state, 'Уничтожено яиц: ' + eggs + '.', 'event');
    for (const o of playersInRoom(state, r)) loseHealth(state, o, 3, 'взрыв гранаты');
    // The Nest noise roll must happen before control returns to the player (queue is LIFO).
    next(state, nestNoise, step.then);
};
OPS['item.origAlcohol'] = (state, step) => {
    const p = player(state, step.player);
    const id = Array.isArray(step.answer) ? step.answer[0] : step.answer;
    const infected = !!state.secret.contamInfected[id];
    p.hand = p.hand.filter(c => c !== id);
    p.discard = p.discard.filter(c => c !== id);
    delete state.secret.contamInfected[id];
    if (infected) {
        log(state, 'Алкоголь: карта была с ИНФЕКЦИЕЙ — удалена, но вы берёте 1 карту Заражения.', 'bad');
        gainContamination(state, p, 1);
    } else log(state, 'Алкоголь: карта чистая — удалена из игры.', 'good');
    next(state, step.then);
};
OPS['item.origClothing'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'slime') { removeSlime(state, p); next(state, step.then); return; }
    applyWoundChoice(state, p, String(step.answer).slice(2));
    log(state, pname(p) + ': «Одежда» обработала Тяжёлую Травму.', 'good');
    next(state, step.then);
};
OPS['item.origDrugsDrawn'] = (state, step) => {
    const p = player(state, step.player);
    const picked = Array.isArray(step.answer) ? step.answer : (step.answer ? [step.answer] : []);
    for (const c of picked) { p.hand = p.hand.filter(x => x !== c); p.discard.push(c); }
    drawCards(state, p, picked.length + 1);
    log(state, pname(p) + ': «Военные препараты» — сброшено ' + picked.length + ', взято ' + (picked.length + 1) + '.', 'good');
    next(state, step.then);
};
// «Приманка»: every Intruder in a Room next to yours moves into the chosen Room; one that was in
// combat attacks once before it goes.
OPS['item.origDecoy'] = (state, step) => {
    const p = player(state, step.player);
    const dest = step.answer;
    const from = neighboursOf(state, p.room).filter(r => r !== dest);
    const movers = [];
    for (const r of from) for (const it of intrudersIn(state, r)) movers.push(it);
    if (!movers.length) { log(state, 'Приманка: в соседних Комнатах нет Чужих.', 'minor'); next(state, step.then); return; }
    log(state, pname(p) + ' использует «Приманку»: Чужие идут в ' + roomName(state, dest) + '.', 'action');
    const steps = [];
    for (const it of movers) {
        const victim = pickTargetForDecoy(state, it.room);
        if (victim) steps.push({ op: 'attack', player: victim.id, intruder: it.uid, context: 'decoy' });
    }
    // «Каждый Чужой, находившийся в Бою, проводит 1 Атаку перед перемещением» — the attacks are
    // queued ahead of the move, and `next` keeps the order of the list.
    steps.push({ op: 'item.origDecoyMove', player: p.id, uids: movers.map(m => m.uid), dest, then: step.then });
    next(state, ...steps);
};
OPS['item.origDecoyMove'] = (state, step) => {
    for (const uid of step.uids) { const it = state.intruders[uid]; if (!it) continue; it.room = step.dest; log(state, intruderLabel(state, it) + ' перемещён в ' + roomName(state, step.dest) + '.', 'minor'); }
    next(state, step.then);
};
/** The Character a Decoy attack lands on: the same target choice as any other Intruder attack
 *  (original p. 20 / Redux §3.2 via `pickTarget`), not simply the first one seated in the Room. */
function pickTargetForDecoy(state, roomId) {
    return pickTarget(state, roomId);
}
OPS['item.origReconDrone'] = (state, step) => {
    const p = player(state, step.player);
    const r = step.answer;
    const tile = state.secret.tiles[r];
    const token = state.secret.tokens[r];
    p.knownTiles = p.knownTiles || {};
    p.knownTiles[r] = tile;
    p.knownTokens = p.knownTokens || {};
    p.knownTokens[r] = token;
    const tokenText = !token ? 'нет' : (token.effect === 'items' ? 'Предметы: ' + token.items
        : ({ danger: 'Опасность', silence: 'Тишина', slime: 'Слизь', lair: 'Логово (' + token.items + ' предм.)' }[token.effect] || token.effect));
    ask(state, { kind: 'info', player: p.id, title: 'Дрон-разведчик (только вы это видите)',
        text: 'Комната ' + r + ': ' + (ROOM_TILES[tile] ? ROOM_TILES[tile].name : tile) + '\nЖетон исследования: ' + tokenText },
        { op: 'noop', then: step.then });
};
OPS['item.origExtendedMag'] = (state, step) => {
    const p = player(state, step.player);
    const w = [...p.items, p.armor].find(i => i && i.uid === step.answer);
    const def = w && ITEMS[w.item];
    if (!def || !def.weapon) { next(state, step.then); return; }
    w.ammoMaxBonus = (w.ammoMaxBonus || 0) + 2;
    w.ammo = Math.min((w.ammo || 0) + 2, def.weapon.max + w.ammoMaxBonus);
    p.items = p.items.filter(i => i.uid !== step.itemUid);
    log(state, pname(p) + ': «Увеличенный магазин» прикреплён к «' + def.name + '» (' + w.ammo + '/' + (def.weapon.max + w.ammoMaxBonus) + ').', 'good');
    next(state, step.then);
};
OPS['item.origCommKey'] = (state, step) => {
    const p = player(state, step.player);
    const t = player(state, Number(step.answer));
    // An undecided Character still holds both Objective cards; the one he kept is the only one left.
    const cards = t.objective ? [t.objective] : (t.objectives || []);
    const txt = cards.map(ob => OBJ(ob.kind, ob.id).name + ': ' + objectiveTextOf(OBJ(ob.kind, ob.id), state.players, state.enemySet)).join('\n');
    ask(state, { kind: 'info', player: p.id, title: 'Ключ связи (только вы это видите)', text: pname(t) + '\n' + (txt || 'цель ещё не выбрана') }, { op: 'noop', then: step.then });
};
OPS['item.origSpaceSuit'] = (state, step) => {
    const p = player(state, step.player);
    for (const c of [...p.hand]) discardCard(state, p, c);
    p.room = step.answer;
    log(state, pname(p) + ' в скафандре перемещается в ' + roomName(state, p.room) + '.', 'action');
    next(state, step.then);
};
// Printed original «Граната»: 2 Wounds to the chosen Intruder, 1 Wound/Serious Wound to everybody
// who shares his Room (the thrower included, wherever he stands).
OPS['item.grenadeOrig'] = (state, step) => {
    const p = player(state, step.player);
    const it = state.intruders[step.answer];
    if (!it) { next(state, step.then); return; }
    log(state, '💣 ' + pname(p) + ' бросает гранату в Чужого (' + roomName(state, it.room) + ').', 'combat');
    const r = it.room;
    applyHitsNoRoll(state, it, 2);
    for (const o of playersInRoom(state, r)) loseHealth(state, o, 1, 'взрыв гранаты');
    next(state, step.then);
};
// Printed original «Энергозаряд»: reload one Energy Weapon to its capacity, or toggle a Door of a
// corridor that leads to your own Room.
OPS['item.energyOrig'] = (state, step) => {
    const p = player(state, step.player);
    const a = String(step.answer);
    if (a.startsWith('door:')) {
        const c = state.ship.corridors[a.slice(5)];
        if (c) { c.door = c.door === 'closed' ? 'open' : 'closed'; log(state, 'Дверь ' + c.id + ' теперь ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'event'); }
        next(state, step.then); return;
    }
    const w = [...p.items, p.armor].find(i => i && 'w:' + i.uid === a);
    if (w && ITEMS[w.item].weapon) {
        w.ammo = ITEMS[w.item].weapon.max + (w.ammoMaxBonus || 0);
        log(state, pname(p) + ': «' + ITEMS[w.item].name + '» заряжено полностью (' + w.ammo + ').', 'good');
    }
    next(state, step.then);
};
OPS['item.molotov'] = (state, step) => {
    const p = player(state, step.player);
    const r = step.answer;
    log(state, '🔥 ' + pname(p) + ' бросает «Коктейль Молотова» в ' + roomName(state, r) + '.', 'combat');
    placeFire(state, r, 'коктейль Молотова');
    for (const it of intrudersIn(state, r)) if (state.intruders[it.uid]) applyHitsNoRoll(state, it, 1);
    for (const o of playersInRoom(state, r)) loseHealth(state, o, 1, 'коктейль Молотова');
    next(state, step.then);
};
OPS['item.energy'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'door') {
        const cors = Object.values(state.ship.corridors).filter(c => c.door !== 'destroyed');
        ask(state, { kind: 'choice', player: p.id, title: 'Какую дверь переключить?', options: cors.map(c => ({ id: c.id, label: c.id + ' (' + (c.door === 'closed' ? 'закрыта' : 'открыта') + ')' })) }, { op: 'item.toggleDoor', player: p.id, then: step.then });
        return;
    }
    const w = [...p.items, p.armor].find(i => i && i.uid === step.answer.slice(2));
    if (w) { const before = w.ammo; w.ammo = Math.min(ITEMS[w.item].weapon ? ITEMS[w.item].weapon.max : ITEMS[w.item].ammoMax, w.ammo + 3); log(state, '«' + ITEMS[w.item].name + '»: патроны ' + before + ' → ' + w.ammo + '.', 'good'); }
    next(state, step.then);
};
OPS['item.toggleDoor'] = (state, step) => { const c = state.ship.corridors[step.answer]; c.door = c.door === 'closed' ? 'open' : 'closed'; log(state, 'Дверь ' + c.id + ': ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'event'); next(state, step.then); };
OPS['item.hatch'] = (state, step) => { const pod = state.pods.find(x => x.num === Number(step.answer)); pod.locked = !pod.locked; log(state, 'Капсула №' + pod.num + ' ' + (pod.locked ? 'заблокирована' : 'разблокирована') + '.', 'event'); next(state, step.then); };
OPS['item.taser'] = (state, step) => {
    const [kind, id] = String(step.answer || '').split(':');
    const targets = taserTargets(state, player(state, step.player));
    if (kind === 'i') {
        const it = targets.intruders.find(i => i.uid === id);
        if (it && step.wound) applyHitsNoRoll(state, it, 1);
        if (it && state.intruders[it.uid]) repelIntruder(state, it);
    } else if (kind === 'p') {
        const o = targets.players.find(p => String(p.id) === id);
        if (o) { for (const c of [...o.hand]) discardCard(state, o, c); log(state, pname(o) + ' сбрасывает все карты (шокер).', 'bad'); }
    }
    next(state, step.then);
};
OPS['item.logCodes'] = (state, step) => {
    const p = player(state, step.player);
    const o = player(state, Number(step.answer));
    next(state, { op: 'item.logCodes.show', player: p.id, target: o.id, then: step.then });
};
OPS['item.logCodes.show'] = (state, step) => {
    const p = player(state, step.player);
    const o = player(state, step.target);
    const txt = o.objectives.map(ob => OBJ(ob.kind, ob.id).name + ': ' + objectiveTextOf(OBJ(ob.kind, ob.id), state.players, state.enemySet)).join('\n');
    ask(state, { kind: 'info', player: p.id, title: 'Цели ' + pname(o) + ' (только вы это видите)', text: txt }, { op: 'noop', then: step.then });
};
import { OBJECTIVES, objectiveTextOf } from '../data/cards.mjs';
function OBJ(kind, id) { return OBJECTIVES[kind][id]; }
OPS['item.detonate'] = (state, step) => {
    const p = player(state, step.player);
    const r = step.answer;
    log(state, '💥 Детонация в ' + roomName(state, r) + '!', 'combat');
    for (const it of intrudersIn(state, r)) {
        if (!state.intruders[it.uid]) continue;
        if (it.type === 'queen') {
            next(state, { op: 'queen.card', player: p.id });
        } else {
            if (state.enemySet === 'voidseeders') {
                if (killVoid(state, it)) log(state, '✔ ' + INTRUDER_NAMES[it.type] + ' уничтожен детонатором!', 'good');
                else log(state, 'Гнетущий защищён логовами и не уничтожен взрывом.', 'combat');
            } else {
                log(state, '✔ ' + INTRUDER_NAMES[it.type] + ' уничтожен детонатором!', 'good');
                if (isReduxCarnomorphs(state) && it.type === 'butcher') { next(state, { op: 'butcher.card', player: p.id }); }
                else if (state.enemySet === 'carnomorphs') killCarnomorph(state, it);
                else if (state.enemySet === 'chytrids') killChytrid(state, it);
                else removeIntruder(state, it.uid, true);
            }
        }
    }
    for (const o of playersInRoom(state, r)) loseHealth(state, o, 3, 'взрыв');
    next(state, step.then);
};
OPS['item.cables'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'fix') { removeMalfunction(state, p.room); next(state, { op: 'computer.start', player: p.id, then: step.then }); return; }
    const w = p.items.find(i => i.uid === step.answer.slice(2));
    if (w) {
        const before = w.ammo;
        w.ammo = Math.min(ITEMS[w.item].weapon.max, (w.ammo || 0) + 3);
        log(state, '«' + ITEMS[w.item].name + '»: патроны ' + before + ' → ' + w.ammo + '.', 'good');
    }
    next(state, step.then);
};
OPS['item.repair'] = (state, step) => {
    const p = player(state, step.player);
    if (String(step.answer).startsWith('door:')) {
        const c = state.ship.corridors[step.answer.slice(5)];
        c.door = c.door === 'closed' ? 'open' : 'closed';
        log(state, 'Дверь ' + c.id + ' теперь ' + (c.door === 'closed' ? 'закрыта' : 'открыта') + '.', 'event');
        next(state, step.then); return;
    }
    if (step.answer === 'malf') { removeMalfunction(state, p.room); next(state, step.then); return; }
    if (step.answer === 'tape') {
        p.ductTaped = (p.ductTaped || 0) + 1;
        log(state, pname(p) + ' использует скотч: связывает 2 тяжёлых предмета (+1 к вместимости рук).', 'good');
        next(state, step.then);
        return;
    }
    if (step.answer === 'quest') {
        const quest = (p.quests || []).find(q => !q.open);
        if (quest) { next(state, { op: 'quest.open', player: p.id, uid: quest.uid, ignore: true, then: step.then }); return; }
        log(state, 'Нет закрытого квестового предмета, который можно открыть.', 'minor');
        next(state, step.then); return;
    }
    next(state, { op: 'engine.toggle', player: p.id, then: step.then });
};
/**
 * quest.open — flip a closed quest item open. It costs one Action, and the card printed on the item
 * says where and what to pay: an "any room" card is free of the room requirement, the others must be
 * activated standing in the named room, and every card but the Survivor's costs 1 marker (discarded
 * from an item that carries markers). Tools does the same thing anywhere, ignoring the requirement.
 */
OPS['quest.open'] = (state, step) => {
    const p = player(state, step.player);
    const back = step.then || { op: 'turn.choose' };
    const q = (p.quests || []).find(x => x.uid === step.uid && !x.open) || (p.quests || []).find(x => !x.open);
    if (!q) { log(state, 'Закрытых квестовых предметов нет.', 'minor'); next(state, back); return; }
    const def = ITEMS[q.item];
    // Redux prints extra activation hoops that the 2018 cards do not have: a Room without Intruders
    // and a marker paid off an item. An original table only owes the condition printed on the shirt.
    const orig = isOriginal(state);
    if (!step.ignore) {
        const tile = tileOf(state, p.room);
        const where = def.questRoom;
        const here = !where || where === 'any' || (where === 'engine' ? (tile === 'engine' || tile === 'engineRoom') : where === tile);
        if (!here) {
            log(state, '«' + def.name + '» открывается только в комнате «' + ((ROOM_TILES[where] || {}).name || where) + '».', 'minor');
            next(state, back); return;
        }
        // «Источник питания» prints a Time division instead of a marker: «деление №5».
        if (def.questTime && state.time !== def.questTime) {
            log(state, '«' + def.name + '» открывается только на делении №' + def.questTime + ' Трека Времени.', 'minor');
            next(state, back); return;
        }
        if (!orig && intrudersIn(state, p.room).length) {
            log(state, '«' + def.name + '» открывается только в комнате без чужих.', 'minor');
            next(state, back); return;
        }
        if (def.questComputer && (!computerHere(state, p) || room(state, p.room).malfunction)) {
            log(state, '«' + def.name + '» открывается только в комнате с компьютером без поломки.', 'minor');
            next(state, back); return;
        }
        if (def.questBlue && state.time > HIBERNATION_TIME) {
            log(state, '«' + def.name + '» открывается только в синей зоне времени.', 'minor');
            next(state, back); return;
        }
        // Printed shirt conditions that name a discarded card instead of a Room («сбросьте Инструменты»,
        // «сбросьте Аптечку», «сбросьте Энергозаряд»).
        if (def.questDiscard) {
            const idx = p.items.findIndex(i => i.item === def.questDiscard);
            if (idx < 0) {
                log(state, 'Чтобы открыть «' + def.name + '», нужен предмет «' + (ITEMS[def.questDiscard] || {}).name + '».', 'minor');
                next(state, back); return;
            }
            const it = p.items.splice(idx, 1)[0];
            const deck = (ITEMS[it.item] || {}).deck || 'yellow';
            state.itemDiscard[deck] = state.itemDiscard[deck] || [];
            state.itemDiscard[deck].push(it.item);
            log(state, pname(p) + ' сбрасывает «' + ITEMS[it.item].name + '».', 'minor');
        }
        if (def.questGreen) {
            const greens = p.items.filter(i => ITEMS[i.item] && ITEMS[i.item].deck === 'green');
            if (!greens.length) {
                log(state, 'Чтобы открыть «' + def.name + '», нужен зелёный предмет.', 'minor');
                next(state, back); return;
            }
            if (greens.length === 1) {
                const it = greens[0];
                p.items.splice(p.items.indexOf(it), 1);
                state.itemDiscard.green = state.itemDiscard.green || [];
                state.itemDiscard.green.push(it.item);
                log(state, pname(p) + ' сбрасывает «' + ITEMS[it.item].name + '».', 'minor');
            } else {
                ask(state, {
                    kind: 'choice', player: p.id,
                    title: 'Сбросьте 1 зелёный предмет для открытия «' + def.name + '»',
                    options: greens.map(g => ({ id: g.uid, label: ITEMS[g.item].name }))
                }, { op: 'quest.payGreen', player: p.id, uid: q.uid, then: back });
                return;
            }
        }
        if (def.questEnergy) {
            const idx = p.items.findIndex(i => i.item === 'energyCharge');
            if (idx < 0) {
                log(state, 'Чтобы открыть «' + def.name + '», нужен предмет «Заряд энергии».', 'minor');
                next(state, back); return;
            }
            const it = p.items.splice(idx, 1)[0];
            state.itemDiscard.yellow = state.itemDiscard.yellow || [];
            state.itemDiscard.yellow.push(it.item);
            log(state, pname(p) + ' сбрасывает «' + ITEMS[it.item].name + '».', 'minor');
        }
    }
    q.open = true;
    const currentCharge = q.charge !== undefined ? q.charge : def.markers;
    const newCharge = q.item === 'ups' ? Math.min(def.markersMax || 5, currentCharge + 2) : currentCharge;
    q.charge = newCharge;
    const inst = { uid: q.uid, item: q.item, ammo: def.weapon ? def.weapon.max : undefined, broken: false, charge: newCharge, start: true, quest: true };
    if (def.kind === 'armor' && !p.armor) p.armor = inst;
    else p.items.push(inst);        // a second armor-slot card is carried in the pack until the slot frees up
    if (q.item === 'shipCodes' && (p.removedCards || []).length) {
        p.discard.push(...p.removedCards);
        log(state, pname(p) + ' возвращает удалённые карты действий (' + p.removedCards.length + ') в сброс.', 'good');
        p.removedCards = [];
    }
    log(state, pname(p) + ' открывает квестовый предмет «' + def.name + '»' + (q.item === 'ups' ? ' (+2 жетона ИБП, всего ' + newCharge + ')' : '') + '.', 'good');
    next(state, back);
};
OPS['quest.payGreen'] = (state, step) => {
    const p = player(state, step.player);
    const idx = p.items.findIndex(i => i.uid === step.answer);
    if (idx >= 0) {
        const it = p.items.splice(idx, 1)[0];
        state.itemDiscard.green = state.itemDiscard.green || [];
        state.itemDiscard.green.push(it.item);
        log(state, pname(p) + ' сбрасывает «' + ITEMS[it.item].name + '».', 'minor');
    }
    next(state, { op: 'quest.open', player: p.id, uid: step.uid, ignore: true, then: step.then });
};
/** engine.toggle — the player secretly sets the engine in their room to working or damaged. */
OPS['engine.toggle'] = (state, step) => {
    const p = player(state, step.player);
    const no = state.ship.rooms[p.room].engineNo;
    const e = state.secret.engines.find(x => x.no === no);
    ask(state, { kind: 'choice', player: p.id, title: 'Двигатель №' + no + ' сейчас ' + (e.working ? 'ИСПРАВЕН' : 'ПОВРЕЖДЁН') + '. Что сделать? (остальные игроки не видят)', secret: true,
        options: [{ id: 'work', label: 'Оставить/сделать исправным' }, { id: 'break', label: 'Оставить/сделать повреждённым' }] },
        { op: 'engine.set', player: p.id, no, then: step.then });
};
OPS['engine.set'] = (state, step) => {
    const p = player(state, step.player);
    const e = state.secret.engines.find(x => x.no === step.no);
    e.working = step.answer === 'work';
    log(state, pname(p) + ' что-то делает с двигателем №' + e.no + '.', 'info');
    // The player who touched the engine may announce the (new) state to the table — or nothing at all.
    askEngineKnown(state, p, e, step.then);
};
OPS['item.engineKey'] = (state, step) => {
    const p = player(state, step.player);
    const [kind, v] = step.answer.split(':');
    if (kind === 'chk') { const e = state.secret.engines.find(x => x.no === Number(v)); askEngineKnown(state, p, e, step.then); return; }
    p.passed = true;
    next(state, { op: 'move.direct', player: p.id, dest: v, then: { op: 'turn.end' } });
};
OPS['item.extinguisher'] = (state, step) => {
    const p = player(state, step.player);
    const ans = String(step.answer || '');
    // Local effect (rules 1.1): the Fire must be in the user's Room.
    if (ans === 'fire') removeFire(state, p.room);
    else if (ans.startsWith('fire:')) log(state, 'Огнетушитель тушит пожар только в вашей комнате.', 'minor');
    else { const it = state.intruders[ans.slice(2)]; if (it) { repelIntruder(state, it); phosphateWound(state, it); } }
    next(state, step.then);
};
OPS['item.glowstick'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'move') next(state, { op: 'move.start', player: p.id, filter: 'unexplored', noNoise: true, then: step.then });
    else next(state, { op: 'melee.start', player: p.id, noContam: true, noRetaliation: true, then: step.then });
};
OPS['item.techMove'] = (state, step) => { next(state, { op: 'move.direct', player: step.player, dest: step.answer, then: step.then }); };
OPS['item.nemesisPlans.first'] = (state, step) => {
    const p = player(state, step.player);
    const r1 = step.answer;
    p.knownTiles = p.knownTiles || {};
    p.knownTiles[r1] = state.secret.tiles[r1];
    const un = Object.keys(state.ship.rooms).filter(r => !room(state, r).explored && r !== r1);
    if (!un.length) {
        ask(state, { kind: 'info', player: p.id, title: 'Чертежи «Немезиды» (только вы это видите)', text: 'Комната ' + r1 + ': ' + ROOM_TILES[state.secret.tiles[r1]].name }, { op: 'noop', then: step.then });
        return;
    }
    ask(state, { kind: 'room', player: p.id, title: 'Чертежи «Немезиды»: выберите вторую неразведанную комнату (2 из 2)', rooms: un },
        { op: 'item.nemesisPlans.second', player: p.id, r1, then: step.then });
};
OPS['item.nemesisPlans.second'] = (state, step) => {
    const p = player(state, step.player);
    const r1 = step.r1;
    const r2 = step.answer;
    p.knownTiles = p.knownTiles || {};
    p.knownTiles[r2] = state.secret.tiles[r2];
    const text = 'Комната ' + r1 + ': ' + ROOM_TILES[state.secret.tiles[r1]].name + '\nКомната ' + r2 + ': ' + ROOM_TILES[state.secret.tiles[r2]].name;
    ask(state, { kind: 'info', player: p.id, title: 'Чертежи «Немезиды» (только вы это видите)', text }, { op: 'noop', then: step.then });
};

export { searchRoom as search };
