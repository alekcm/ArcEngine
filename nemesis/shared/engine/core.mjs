import { KNOWLEDGE_MAX, KNOWLEDGE_THRESHOLDS } from '../knowledge.mjs';
import { giveChySpore } from './chytrids.mjs';
// core.mjs — the rules interpreter. The whole game is a plain JSON object; every procedure is a
// list of steps in state.queue, executed by run(). A step that needs a decision calls ask():
// the prompt is stored in the state and execution stops until answer() is called with the
// player's choice. Because nothing lives outside the state, the server can snapshot it before
// every action and roll back (undo) by restoring a snapshot.

import { rand, randInt, shuffle } from '../rng.mjs';
import { CHARACTERS, FIELD_DATA, ITEMS, WOUNDS, INTRUDER_NAMES, seriousWoundLimit } from '../data/cards.mjs';
import { ORIGINAL_CHARACTERS } from '../data/original-characters.mjs';
import { tileName, ROOM_TILES } from '../ship.mjs';

/** @type {Record<string, (state: any, step: any) => void>} */
export const OPS = {};

export function run(state) {
    let guard = 0;
    while (!state.prompt && state.queue.length && !state.result) {
        const step = state.queue.shift();
        const h = OPS[step.op];
        if (!h) throw new Error('unknown op ' + step.op);
        h(state, step);
        checkLaika(state);
        if (step.op !== 'dice.rolled') { state.pendingRoll = null; state.pendingRollPlayer = null; }
        if (++guard > 20000) throw new Error('runaway queue at ' + step.op);
        // Safety net: a chain can be cut short (e.g. the acting character died mid-action).
        // Fall back to the natural continuation of the current phase.
        if (!state.prompt && !state.queue.length && !state.result) {
            if (state.pendingFleeAttacks && state.pendingFleeAttacks.length) {
                state.queue.push(state.pendingFleeAttacks.shift());
                continue;
            }
            const cont = { player: 'turn.end', intruder: 'phase.event', event: 'event.finish', cleanup: 'phase.player' }[state.phase];
            if (cont && step.op !== cont) state.queue.push({ op: cont });
        }
    }
}

/** Laika is automatically called back when she shares a room with the Bounty Hunter or with an intruder. */
export function checkLaika(state) {
    for (const p of state.players) {
        if (!p.laika || p.laika === 'board') continue;
        if (p.status !== 'active') { p.laika = 'board'; continue; }
        if (p.laika === p.room || intrudersIn(state, p.laika).length) { p.laika = 'board'; log(state, '🐕 Лайка автоматически возвращается к охотнику.', 'minor'); }
    }
}
/** Do these steps next (before anything already queued). */
export function next(state, ...steps) { state.queue.unshift(...steps.filter(Boolean)); }
/** Do these steps after everything already queued. */
export function later(state, ...steps) { state.queue.push(...steps.filter(Boolean)); }

/** The field a prompt lists its options in, per prompt kind. */
const PROMPT_LIST = { choice: 'options', room: 'rooms', cards: 'cards', intruders: 'intruders' };
export function ask(state, prompt, resume) {
    // A prompt with nothing to pick from would freeze the table: the UI has no button to press and
    // the game never continues. Any effect that finds no legal option must therefore end right here;
    // the log keeps the evidence instead of a dead screen.
    const key = PROMPT_LIST[prompt.kind];
    if (key && Array.isArray(prompt[key]) && prompt[key].length === 0) {
        log(state, 'Нет доступных вариантов: «' + (prompt.title || prompt.kind) + '» — эффект пропущен.', 'minor');
        if (resume) next(state, resume);
        return;
    }
    state.promptSeq = (state.promptSeq || 0) + 1;
    state.prompt = Object.assign({ id: state.promptSeq }, prompt);
    state.resume = resume || null;
}

/** Every player still on board (dead and escaped seats cannot press "Ready"). */
export function ackPlayers(state) { return state.players.filter(p => p.status === 'active' || p.status === 'hibernating').map(p => p.id); }

/** Table-wide prompt: shown to every listed player until each of them answers `ok`.
 *  Used for the Event card: it stays on the table until the whole crew has read it. */
export function askAck(state, prompt, resume) {
    const players = prompt.players && prompt.players.length ? prompt.players.slice() : ackPlayers(state);
    if (!players.length) { next(state, resume); return false; }
    state.promptSeq = (state.promptSeq || 0) + 1;
    state.prompt = Object.assign({ id: state.promptSeq, kind: 'ack', player: 'all', acked: [] }, prompt, { players });
    state.resume = resume || null;
    return true;
}

// ---------------------------------------------------------------------------------------------
// Public announcements (destination and engines)
// A player may tell the table what they know — and may just as well lie: the physical game has no
// way to check a spoken claim, so nothing here compares an announcement with the truth. The newest
// announcement wins; the log keeps the whole story.
// ---------------------------------------------------------------------------------------------
export function claims(state) {
    if (!state.claims) state.claims = { destination: null, engines: {} };
    return state.claims;
}
/** Public: «летим в пункт X» says player p. Never verified. */
export function claimDestination(state, p, value) {
    claims(state).destination = { value: String(value), by: p.id, round: state.round };
    log(state, pname(p) + ' отмечает для остальных: «Летим в пункт ' + value + '».', 'event');
}
/** Public: engine `no` is whole/damaged according to player p. Never verified. */
export function claimEngineState(state, p, no, working) {
    claims(state).engines[no] = { working: !!working, by: p.id, round: state.round };
    log(state, pname(p) + ' отмечает для остальных: двигатель №' + no + ' — ' + (working ? 'исправен' : 'повреждён') + '.', 'info');
}
OPS['claim.dest'] = (state, step) => {
    const p = player(state, step.player);
    if (p && ['A', 'B', 'C', 'D'].includes(String(step.answer))) claimDestination(state, p, step.answer);
    next(state, step.then);
};
const ENGINE_CLAIM_OPTIONS = [{ id: 'ok', label: 'Отметить: двигатель исправен' }, { id: 'broken', label: 'Отметить: двигатель повреждён' }, { id: 'no', label: 'Ничего не отмечать' }];
/**
 * The player has just looked at (or changed) an engine: show them its real state and offer to mark it
 * for the others. The offer is optional, and a lie is a legal answer.
 */
export function askEngineKnown(state, p, e, then) {
    p.knownEngines[e.no] = e.working;
    ask(state, { kind: 'choice', player: p.id, secret: true,
        title: 'Двигатель №' + e.no + ': ' + (e.working ? 'ИСПРАВЕН' : 'ПОВРЕЖДЁН'),
        text: 'Это видите только вы. Отметить для остальных? Соврать можно — никто не проверит.',
        options: ENGINE_CLAIM_OPTIONS }, { op: 'engine.claim', player: p.id, no: e.no, then });
}
/** The same offer for several engines at once (the room action that reads all four): one question each. */
export function askEngineClaims(state, p, list, then) {
    const first = list[0];
    p.knownEngines[first.no] = first.working;
    ask(state, { kind: 'choice', player: p.id, secret: true,
        title: 'Двигатель №' + first.no + ': ' + (first.working ? 'ИСПРАВЕН' : 'ПОВРЕЖДЁН'),
        text: 'Это видите только вы. Отметить для остальных? Соврать можно — никто не проверит.',
        options: ENGINE_CLAIM_OPTIONS }, { op: 'engine.claim', player: p.id, no: first.no, rest: list.slice(1), then });
}
/** Reading all engines at once: the whole list in one window, then (only if asked) one question each. */
export function askEngineReading(state, p, list, then) {
    for (const e of list) p.knownEngines[e.no] = e.working;
    ask(state, { kind: 'choice', player: p.id, secret: true,
        title: 'Состояние двигателей (только вы это видите)',
        text: list.map(e => 'Двигатель №' + e.no + ': ' + (e.working ? 'ИСПРАВЕН' : 'ПОВРЕЖДЁН')).join('\n') + '\n\nОтметить для остальных? Соврать можно — никто не проверит.',
        options: [{ id: 'tell', label: 'Отметить для остальных' }, { id: 'no', label: 'Ничего не отмечать' }] },
        { op: 'engine.claims', player: p.id, list, then });
}
OPS['engine.claims'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'tell' && step.list && step.list.length) { askEngineClaims(state, p, step.list, step.then); return; }
    next(state, step.then);
};
OPS['engine.claim'] = (state, step) => {
    const p = player(state, step.player);
    if (step.answer === 'ok' || step.answer === 'broken') claimEngineState(state, p, step.no, step.answer === 'ok');
    if (step.rest && step.rest.length) { askEngineClaims(state, p, step.rest, step.then); return; }
    next(state, step.then);
};

/** Called by the server with the player's choice. Returns false if the answer is not valid. */
export function answer(state, playerId, promptId, choice) {
    const p = state.prompt;
    if (!p || p.id !== promptId) return false;
    // A table-wide confirmation ("everyone press Ready") is answered by each player in turn,
    // not by the owner of a normal prompt.
    if (p.kind === 'ack') return answerAck(state, p, playerId, choice);
    // "host" is the table host stepping in for an away player: allowed for the bag pull (its token
    // is drawn by whoever clicked) and for prompts that explicitly opt in (`hostMayAnswer`), such as
    // the dead Character deciding whether to take the Intruders — otherwise the table would freeze.
    const hostHelps = playerId === 'host' && (p.kind === 'bag' || p.hostMayAnswer);
    if (p.player !== playerId && p.player !== 'host' && !hostHelps) return false;
    if (!validateAnswer(state, p, choice)) return false;
    const resume = state.resume;
    state.prompt = null; state.resume = null;
    if (resume) { resume.answer = choice; next(state, resume); }
    run(state);
    return true;
}

/** Collect one "Ready" from a player; the resume step runs when everybody has pressed it.
 *  The host may answer `all` once for the whole table (someone is away from the keyboard). */
function answerAck(state, p, playerId, choice) {
    // The event card is dealt face down: nobody confirms a card that has not been turned over yet.
    // The table flips it with the 'flip' message, which sets prompt.flipped for every screen.
    const faceDown = !!p.event && !p.flipped;
    if (faceDown) return false;
    if (choice === 'all' && playerId === 'host') p.acked = p.players.slice();
    else if (choice === 'ok' && p.players.includes(playerId) && !p.acked.includes(playerId)) p.acked.push(playerId);
    else return false;
    if (!p.players.every(id => p.acked.includes(id))) return true;
    const resume = state.resume;
    state.prompt = null; state.resume = null;
    if (resume) next(state, resume);
    run(state);
    return true;
}

function validateAnswer(state, p, choice) {
    switch (p.kind) {
        case 'choice':
            if (p.cancel && choice === 'cancel') return true;
            return p.options.some(o => o.id === choice && !o.disabled);
        case 'room':
            if (p.cancel && choice === 'cancel') return true;
            return p.rooms.includes(choice);
        case 'cards': {
            if (p.cancel && choice === 'cancel') return true;
            if (!Array.isArray(choice)) return false;
            if (choice.length < p.min || choice.length > p.max) return false;
            const set = new Set(choice);
            if (set.size !== choice.length) return false;
            return choice.every(c => p.cards.includes(c));
        }
        case 'info': return true;
        case 'dice': return true;
        case 'bag': return choice === 'draw';
        case 'finalNotice': return choice === 'continue';
        case 'finalScan': return choice === 'flip' ||
            (choice && typeof choice === 'object' && choice.flip === 'flip' &&
             typeof choice.card === 'string' && state.finalScan && state.finalScan.pile.includes(choice.card));
        case 'finalScanResult': return choice === 'continue';
        case 'finalDraw': return choice === 'draw';
        case 'finalReveal': return choice === 'resolve';
        case 'ack': return choice === 'ok' || choice === 'all';
        case 'turn': return choice && typeof choice === 'object' && typeof choice.action === 'string';
        default: return true;
    }
}

// ---------------------------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------------------------
export function log(state, text, kind = 'info') {
    state.logSeq = (state.logSeq || 0) + 1;
    state.log.push({ n: state.logSeq, text, kind, round: state.round });
    if (state.log.length > 400) state.log.splice(0, state.log.length - 400);
}

// ---------------------------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------------------------
// The one Noise die of this table: a plain d10 with no Encounter faces — four pairs of numbers, one
// Danger (claw marks) and one Silence (✕). The twelve-face die printed for the Redux box is gone for
// good: every ruleset rolls this die, and a face that says «Encounter» no longer exists.
export const NOISE_DIE = [1, 1, 2, 2, 3, 3, 4, 4, 'danger', 'silence'];
export const COMBAT_DIE = ['crit', 2, 3, 3, 4, 4, 5, 5, 5, 6];
/** The Battle die of the ORIGINAL game (p. 18 & Dice_Combat(Rounded).png): six faces, five symbols.
 *  1× miss (blank), 2× small (1 Wound to Larva/Creeper), 1× adult (1 Wound to Larva/Creeper/Adult),
 *  1× one (1 Wound to any), 1× two (2 Wounds when Shooting, 1 Wound in Melee). */
export const ORIGINAL_COMBAT_DIE = ['miss', 'small', 'small', 'adult', 'one', 'two'];
export const ORIGINAL_FACE_TEXT = { miss: 'Промах', small: '1 рана (Личинка/Ползун)', adult: '1 рана (Личинка/Ползун/Взрослый)', one: '1 рана', two: '2 раны' };
/** True while the table plays the original rules rather than Redux. */
export function isOriginal(state) { return state.rules === 'original'; }
/** The five intruders of the original game and their token Surprise-Attack values (p. 18, p. 20). */
export const ORIGINAL_INTRUDERS = Object.freeze({
    larva:   Object.freeze({ name: 'Личинка',  wounds: 1, diesOnOneWound: true }),
    crawler: Object.freeze({ name: 'Ползун',   wounds: 1 }),
    adult:   Object.freeze({ name: 'Взрослый', wounds: 3 }),
    drone:   Object.freeze({ name: 'Дрон',     wounds: 4 }),
    queen:   Object.freeze({ name: 'Королева', wounds: 4 }),
});
/** The Battle die a character rolls under the current ruleset. */
export function combatDieFor(state, p) {
    // Under the original rules every expansion keeps the original Battle die and changes only the death check.
    if (isOriginal(state)) return ORIGINAL_COMBAT_DIE;
    return p && p.armor && p.armor.item === 'battleSuit' ? BLUE_DIE : COMBAT_DIE;
}
/** The Noise die: the same ten-face die under every ruleset (there is no other one). */
export function noiseDieFor(state) { return NOISE_DIE; }
/** The Battle Suit's "special Blue Combat die", as printed on its own face sheet: two 2s, three 3s,
 *  two 4s, one 5, one 6 and one Critical. */
export const BLUE_DIE = ['crit', 2, 2, 3, 3, 3, 4, 4, 5, 6];
const DIE_BY_ID = { noise: NOISE_DIE, blue: BLUE_DIE, combat: COMBAT_DIE, combatOriginal: ORIGINAL_COMBAT_DIE };
/** Prompt/log id of a die: 'noise', 'blue', 'combat' or 'combatOriginal'. */
export function dieId(die) { return die === NOISE_DIE ? 'noise' : die === BLUE_DIE ? 'blue' : die === ORIGINAL_COMBAT_DIE ? 'combatOriginal' : 'combat'; }
export const HIBERNATION_TIME = 8;
export const SELF_DESTRUCT_LENGTH = 6;  // 1-3 stoppable, 4-5 yellow (pods unlock), 6 red = boom

export function player(state, id) { return state.players[id]; }
export function pname(p) { return p.name + (p.charId ? ' (' + CHARACTERS[p.charId].name + ')' : ''); }
export function room(state, id) { return state.roomState[id]; }
export function tileOf(state, roomId) {
    const r = state.ship.rooms[roomId];
    if (r.kind === 'cockpit') return 'cockpit';
    if (r.kind === 'hibernatorium') return 'hibernatorium';
    if (r.kind === 'engine') return 'engine';
    return state.roomState[roomId].tile;              // null until explored
}
export function secretTile(state, roomId) { return tileOf(state, roomId) || state.secret.tiles[roomId]; }
export function roomName(state, roomId) {
    const t = tileOf(state, roomId);
    const r = state.ship.rooms[roomId];
    // The name is only spoken once the tile lies face up on the table. A room that has just been
    // flipped stays "???" here as well: the log and the die prompt must never name a room before
    // the players have seen it (the engine-room trio is face up from setup, so it is explored).
    if (!t || !state.roomState[roomId].explored) return '??? [' + roomId + ']';
    let name = tileName(t, state.rules);
    if (r.kind === 'engine') name += ' №' + r.engineNo;
    return name + ' [' + roomId + ']';
}
export function roomHasTile(state, roomId, tile) { return tileOf(state, roomId) === tile; }
/** Is there a Computer in the player's Room? The Scientist's Portable Device (printed passive) lets
 *  its owner treat any Room as a Computer Room for Action cards and Computer Actions. The Room still
 *  has to be free of a malfunction, exactly as a real Computer does. */
export function computerHere(state, p) {
    if (!p) return false;
    const t = tileOf(state, p.room);
    if (t && ROOM_TILES[t].computer) return true;
    return !!findGear(p, PORTABLE_COMPUTER_KEYS);
}
export function findRoomsByTile(state, tile) {
    return Object.keys(state.ship.rooms).filter(id => tileOf(state, id) === tile);
}

export function cardDef(state, cardId) {
    if (cardId.startsWith('contam#')) return { name: 'Заражение', text: 'Не может оплачивать действия. Считается картой в руке.', contamination: true, cost: 0 };
    const [key] = cardId.split('#');
    const [owner, k] = key.split('.');
    if (owner === 'field') return FIELD_DATA[k];
    // The original ruleset deals the 2018 crew decks (data/original-characters.mjs); Redux keeps its own.
    if (state && state.rules === 'original') { const oc = ORIGINAL_CHARACTERS[owner]; if (oc && oc.cards[k]) return oc.cards[k]; }
    const ch = CHARACTERS[owner];
    return ch ? ch.cards[k] : null;
}
export function isContam(cardId) { return cardId.startsWith('contam#'); }
export function isInfected(state, cardId) { return !!state.secret.contamInfected[cardId]; }

/** How many cards of a Character's hand count when an Intruder picks whom to attack.
 *  Original p. 20: «Чужие всегда атакуют Персонажа игрока с наименьшим количеством карт Действия
 *  на руке» — a Contamination card is not an Action card, so it never counts. Redux §3.2/§12.2
 *  counts every card in the hand, Contamination included. */
export function targetingHandCount(state, p) {
    if (!isOriginal(state)) return p.hand.length;
    return p.hand.filter(c => !isContam(c)).length;
}

export function itemDef(uid, p) {
    const it = p.items.find(i => i.uid === uid) || (p.armor && p.armor.uid === uid ? p.armor : null);
    return it ? ITEMS[it.item] : null;
}

export function activePlayers(state) { return state.players.filter(p => p.status === 'active'); }
export function playersInRoom(state, roomId) { return state.players.filter(p => p.status === 'active' && p.room === roomId && !p.pod); }
export function intrudersIn(state, roomId) { return Object.values(state.intruders).filter(i => i.room === roomId); }
/** Record a figure entering a room so active Aftermath Turrets can resolve entrants in the Fire Damage step. */
export function recordTurretEntry(state, kind, id, roomId) {
    if (state.rules !== 'original' || !roomId) return;
    state.turretEntries ||= [];
    if (!state.turretEntries.some(e => e.kind === kind && e.id === id && e.room === roomId))
        state.turretEntries.push({ kind, id, room: roomId });
}
/** The Military Taser can only affect a figure in the user's room. */
export function taserTargets(state, p) {
    return { intruders: intrudersIn(state, p.room), players: playersInRoom(state, p.room).filter(o => o.hand.length) };
}
export function inCombat(state, p) { return intrudersIn(state, p.room).length > 0; }
/** Players in turn order starting from the first player. */
/** Clockwise order (by player number) starting from the First Player. */
export function turnOrder(state) {
    const seat = state.seating || state.players.map(p => p.id);
    const n = seat.length, start = Math.max(0, seat.indexOf(state.firstPlayer)), out = [];
    for (let i = 0; i < n; i++) out.push(state.players[seat[(start + i) % n]]);
    return out;
}
export function orderIndex(state, p) { return turnOrder(state).indexOf(p); }

// ---------------------------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------------------------
// Health track: 10 cells — 3 green (10-8), 3 orange (7-5), 3 red (4-2) and 1 near-death (1).
// The skull follows the last cell: reaching 0 health means the marker is on the skull and the
// character dies immediately (13.1, Dashboard).
export function healthSections() { return [[10, 9, 8], [7, 6, 5], [4, 3, 2], [1]]; }
export function healthState(p) {
    // Original wound model (p. 21): there is no Health track and no «Heavily Injured» section —
    // armour is never shed and may always be put on; only the Serious Wound cards matter.
    if (p.origWounds) return woundTotal(p) ? 'injured' : 'healthy';
    if (p.health >= 8) return 'healthy';
    if (p.health >= 5) return 'injured';
    return 'heavy';
}
/** Does this table play the original (2018) wound model: Light-Wound counter + Serious Wound cards? */
export function origWounds(state) { return isOriginal(state); }
/** Serious Wounds in play on this character — active (`wounds`) plus dressed (`dressed`). Both count
 *  towards the «3 Serious Wounds + any wound = death» limit (original p. 21). */
export function woundTotal(p) { return p.wounds.length + (p.dressed || []).length; }
/** Keep the legacy `health` number meaningful under the original model so previews («would this
 *  attack kill?») and the HUD can still read it: wounds left before death, 12 at full health. */
export function syncOrigHealth(p) {
    if (!p.origWounds) return;
    p.health = p.status === 'dead' ? 0 : Math.max(0, (3 - woundTotal(p)) * 3 + (3 - (p.light || 0)));
}
/** One Light Wound (original p. 21): the third Light Wound clears the counter and draws a Serious Wound. */
export function gainLightWound(state, p, n = 1, reason) {
    for (let i = 0; i < n; i++) {
        if (p.status !== 'active') return;
        // Original p. 21: «Если у Персонажа есть 3 Тяжёлых Травмы и он получает ещё одну Травму
        // (Лёгкую или Тяжёлую), он немедленно умирает» — so even a single Light Wound at the limit
        // kills; the counter is not touched.
        const woundLimit = seriousWoundLimit(p);
        if (woundTotal(p) >= woundLimit) {
            killPlayer(state, p, woundLimit === 4 ? 'пятая травма' : 'четвёртая травма');
            return;
        }
        p.light = (p.light || 0) + 1;
        if (p.light >= 3) {
            p.light = 0;
            log(state, pname(p) + ': третья лёгкая травма' + (reason ? ' (' + reason + ')' : '') + ' — становится тяжёлой!', 'bad');
            gainWound(state, p, 1);
        } else {
            log(state, pname(p) + ' получает лёгкую травму' + (reason ? ' (' + reason + ')' : '') + ' (' + p.light + '/2).', 'bad');
        }
        syncOrigHealth(p);
    }
    if (n > 0) fx(state, { type: 'damage', player: p.id, n });
}
/** «Обработать» a Serious Wound (original p. 21): flip it — its effect is ignored, but it still
 *  counts towards the 3-wound limit until it is healed. */
export function dressWound(state, p, w) {
    const i = p.wounds.indexOf(w);
    if (i < 0) return false;
    p.wounds.splice(i, 1);
    (p.dressed = p.dressed || []).push(w);
    log(state, pname(p) + ': тяжёлая травма «' + WOUNDS[w].name + '» обработана (эффект снят, карта остаётся).', 'good');
    return true;
}
/** «Вылечить» a dressed Serious Wound: the card leaves the character. */
export function cureDressed(state, p, w) {
    const i = (p.dressed || []).indexOf(w);
    if (i < 0) return false;
    p.dressed.splice(i, 1);
    state.woundDiscard.push(w);
    log(state, pname(p) + ': обработанная травма «' + WOUNDS[w].name + '» вылечена.', 'good');
    syncOrigHealth(p);
    return true;
}
/** Choice list for a heal effect. Redux: discard a Serious Wound (`prefix + key`). Original: dress an
 *  active one (`prefix + key`) or cure a dressed one (`prefix + 'd:' + key`). */
export function woundChoiceOptions(state, p, prefix = '', suffix = '') {
    const opts = [];
    if (origWounds(state)) {
        for (const w of new Set(p.wounds)) opts.push({ id: prefix + w, label: 'Обработать травму: ' + WOUNDS[w].name + suffix });
        for (const w of new Set(p.dressed || [])) opts.push({ id: prefix + 'd:' + w, label: 'Вылечить обработанную: ' + WOUNDS[w].name + suffix });
    } else {
        for (const w of new Set(p.wounds)) opts.push({ id: prefix + w, label: 'Вылечить травму: ' + WOUNDS[w].name + suffix });
    }
    return opts;
}
/** Apply a key produced by woundChoiceOptions. */
export function applyWoundChoice(state, p, key) {
    if (String(key).startsWith('d:')) return cureDressed(state, p, String(key).slice(2));
    return removeWound(state, p, key);
}
export const HEALTH_STATE_NAMES = { healthy: 'здоров', injured: 'ранен', heavy: 'тяжело ранен' };
/** Highest HP the marker may stand on given covered sections. */
export function maxAllowedHealth(p) {
    const s = healthSections(p);
    const covered = Math.min(p.wounds.length, 3);
    for (let i = covered; i < 4; i++) return s[i][0];
    return 0;
}
export function handLimit(p) { return (p.wounds.includes('arm') ? 1 : 2) + (p.ductTaped || 0); }
export function heavyCount(p) {
    let freeFood = p.mutationRedux && p.mutationCard === 'gastric' ? 1 : 0;
    let n = p.heavy.filter(h => {
        if (freeFood && (h.type === 'carcass' || h.type === 'egg')) { freeFood--; return false; }
        return true;
    }).length;
    const hasRanged = p.items.some(i => ITEMS[i.item].weapon);
    for (const i of p.items) {
        const d = ITEMS[i.item];
        if (d.kind !== 'heavy') continue;
        if (i.flipped || (i.item === 'cuffs' && ((i.charge ?? ITEMS.cuffs.markers) <= 0 || i.flipped))) continue;
        if (d.bayonet && hasRanged) continue;        // Bayonet shares the slot of a ranged weapon
        n += d.twoSlots ? 2 : 1;                      // Gatling Gun blocks the other hand slot
    }
    return n;
}
/** CEO (Redux): a card with the Robot icon costs 1 Energy marker of the Robot. */
export function robotEnergy(p) {
    const r = (p.items || []).find(i => i.item === 'robot');
    return r ? (r.charge ?? ITEMS.robot.markers) : 0;
}
export function spendRobotEnergy(state, p) {
    const r = (p.items || []).find(i => i.item === 'robot');
    if (!r) return;
    r.charge = Math.max(0, (r.charge ?? ITEMS.robot.markers) - 1);
    log(state, '🤖 Робот тратит 1 жетон энергии (осталось ' + r.charge + ').', 'minor');
}
export function drawLimit(p) {
    // Robot bodyguard (printed): while it still holds markers, the effects of your Body Wounds are ignored.
    const robot = (p.items || []).find(i => i.item === 'robot');
    if (robot && (robot.charge ?? 0) > 0) return 5;
    return p.wounds.includes('body') ? 4 : 5;
}

// ---------------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------------
/** Sequence number of the retained tail, including old saves lacking the counter. */
export function fxSequenceEnd(state) {
    const effects = state.fx || [];
    if (Number.isSafeInteger(state.fxSeq) && state.fxSeq >= effects.length) return state.fxSeq;
    // Legacy `n` is unreliable for count-bearing events. Extrapolate from the latest
    // reliable event (or use the tail length if all of them contain only counts).
    let end = effects.length;
    effects.forEach((f, i) => {
        const id = f.seq ?? (['draw', 'contam', 'damage'].includes(f.type) ? null : f.n);
        if (Number.isSafeInteger(id) && id > 0) end = Math.max(end, id + effects.length - i - 1);
    });
    return end;
}

/** Visual effects feed for the clients (card moves etc.). Only the last few are kept. */
export function fx(state, obj) {
    state.fxSeq = fxSequenceEnd(state) + 1;
    // n is also a payload (drawn cards, contamination or damage); never use it as the event id.
    (state.fx = state.fx || []).push(Object.assign({ n: state.fxSeq }, obj, { seq: state.fxSeq }));
    if (state.fx.length > 256) state.fx.splice(0, state.fx.length - 256);
}
export function drawCards(state, p, n, silent) {
    let drawn = 0, guard = 0;
    while (drawn < n && guard++ < n * 4 + 8) {
        if (!p.deck.length) {
            if (!p.discard.length) break;
            // Android UPS: every reshuffle spends one marker; with no markers left the Android dies.
            const ups = p.charId === 'android' ? (p.items.find(x => x.item === 'ups') || (p.quests || []).find(x => x.item === 'ups')) : null;
            if (ups) {
                const left = (ups.charge ?? ITEMS.ups.markers) - 1;
                ups.charge = Math.max(0, left);
                const q = (p.quests || []).find(x => x.item === 'ups'); if (q) q.charge = ups.charge;
                const it = p.items.find(x => x.item === 'ups'); if (it) it.charge = ups.charge;
                if (left < 0) { killPlayer(state, p, 'ИБП разряжен при перемешивании колоды'); break; }
                log(state, pname(p) + ': ИБП расходует жетон при перемешивании (осталось ' + ups.charge + ').', 'minor');
            }
            p.deck = shuffle(state, p.discard.splice(0));
            log(state, pname(p) + ': колода перемешана заново.', 'minor');
        }
        const card = p.deck.shift();
        if (card === undefined) break;
        // Synthetic (Android): Contamination is scanned as it is drawn, never kept in hand.
        // An infected card leaves the game, costs 1 HP and the Android draws a replacement.
        if (p.charId === 'android' && isContam(card)) {
            const inf = isInfected(state, card);
            removeCardFromGame(state, p, card);
            log(state, pname(p) + ': «Синтетик» сканирует заражение при доборе — ' + (inf ? 'заражено, −1 здоровье' : 'чистое, убрано из игры') + '.', inf ? 'bad' : 'minor');
            if (inf) loseHealth(state, p, 1, 'заражение (Синтетик)');
            if (p.status !== 'active') break;
            n++;
            continue;
        }
        p.hand.push(card);
        drawn++;
    }
    if (drawn) fx(state, { type: 'draw', player: p.id, n: drawn });
    if (!silent && drawn) log(state, pname(p) + ' берёт ' + drawn + ' карт.', 'minor');
    return drawn;
}
export function discardCard(state, p, cardId) {
    const i = p.hand.indexOf(cardId);
    if (i >= 0) p.hand.splice(i, 1);
    p.discard.push(cardId);
    fx(state, { type: 'discard', player: p.id, card: cardId, fromHand: i >= 0 });
}
export function removeCardFromGame(state, p, cardId) {
    const i = p.hand.indexOf(cardId);
    if (i >= 0) p.hand.splice(i, 1);
    const j = p.discard.indexOf(cardId); if (j >= 0) p.discard.splice(j, 1);
    const k = p.deck.indexOf(cardId); if (k >= 0) p.deck.splice(k, 1);
    p.removedCards = p.removedCards || [];
    p.removedCards.push(cardId);
    fx(state, { type: 'remove', player: p.id, card: cardId, fromHand: i >= 0 });
}
export function payableCards(p) { return p.hand.filter(c => !isContam(c)); }
/** Give a Larva to a character. The Android is Synthetic and cannot host one. */
export function infectLarva(state, p, quiet) {
    if (p.charId === 'android') {
        if (!quiet) log(state, pname(p) + ': «Синтетик» — личинка не может заразить Андроида.', 'minor');
        return false;
    }
    if (state.enemySet === 'chytrids') return giveChySpore(state, p);
    // Carnomorphs p. 5: an INFECTED result gives a Mutation marker (or the Mutation card first)
    // instead of a Larva. Voidseeders: the pack has no Larva either — Madness goes to 5.
    if (state.enemySet === 'carnomorphs') { next(state, { op: 'carnomorph.gainMarker', player: p.id }); return true; }
    if (state.enemySet === 'voidseeders') {
        if (p.status === 'dead') return false;
        const before = p.madness; p.madness = 5;
        if (before !== 5) log(state, '🧠 ' + pname(p) + ': заражение устанавливает безумие на 5.', 'bad');
        return true;
    }
    if (p.larva) {
        // Original p. 20: «Если на вашем Планшете Персонажа уже есть Личинка, ваш Персонаж умирает —
        // поместите 1 Крипера в Комнату, в которой он был.»
        if (isOriginal(state)) {
            const r = p.room;
            log(state, pname(p) + ' уже носит личинку — вторая инфекция смертельна!', 'death');
            killPlayer(state, p, 'вторая личинка');
            const c = spawnIntruder(state, 'crawler', r);
            if (!c) log(state, 'Ползун не выставлен: миниатюры закончились.', 'minor');
            return true;
        }
        if (!quiet) log(state, pname(p) + ' уже носит личинку — вторая не добавляется.', 'minor');
        return false;
    }
    p.larva = true;
    log(state, pname(p) + ' заражён личинкой!', 'bad');
    return true;
}
/** Original base game: one physical Contamination deck of 27 cards, ORIG_CONTAM_INFECTED of them
 *  INFECTED (p. 20). The hidden flag of every card dealt is drawn from that finite deck, so the odds
 *  shift as cards leave it; when the deck runs out it is rebuilt (removed cards are gone from the
 *  game — the rulebook gives no other rule, so a fresh deck is the least surprising fallback). */
export const ORIG_CONTAM_DECK = 27;
export const ORIG_CONTAM_INFECTED = 7;
export function buildContamDeck(state) {
    const deck = [];
    for (let i = 0; i < ORIG_CONTAM_DECK; i++) deck.push(i < ORIG_CONTAM_INFECTED);
    state.secret.contamDeck = shuffle(state, deck);
}
function drawContamInfected(state) {
    if (!(isOriginal(state))) return rand(state) < 0.3;
    if (!state.secret.contamDeck || !state.secret.contamDeck.length) {
        if (state.secret.contamDeck) log(state, 'Колода заражения закончилась — собрана заново.', 'minor');
        buildContamDeck(state);
    }
    return state.secret.contamDeck.pop();
}
export function gainContamination(state, p, n = 1) {
    if (p.armor && ITEMS[p.armor.item].contamToHp) {
        log(state, pname(p) + ': биозащитная броня — вместо заражения теряет здоровье.', 'minor');
        loseHealth(state, p, n, 'биозащита');
        return;
    }
    for (let i = 0; i < n; i++) {
        const id = 'contam#' + (++state.contamSeq);
        state.secret.contamInfected[id] = drawContamInfected(state);
        p.discard.push(id);
    }
    fx(state, { type: 'contam', player: p.id, n });
    log(state, pname(p) + ' получает ' + (n === 1 ? 'карту заражения.' : n + ' карты заражения.'), 'bad');
}

/** Ask the player to discard `n` payable cards (not the ones in `exclude`), then continue. */
export function payCost(state, p, n, resume, title) {
    if (n <= 0) { next(state, resume); return; }
    const cards = payableCards(p);
    if (cards.length < n) { log(state, pname(p) + ': недостаточно карт для оплаты.', 'bad'); return; }
    ask(state, { kind: 'cards', player: p.id, title: title || ('Оплатите ' + n + ' карт' + (n === 1 ? 'ой' : 'ами')), cards, min: n, max: n },
        { op: 'pay.done', player: p.id, then: resume });
}
OPS['pay.done'] = (state, step) => {
    const p = player(state, step.player);
    for (const c of step.answer) discardCard(state, p, c);
    log(state, pname(p) + ' сбрасывает ' + step.answer.length + ' карт(ы) для оплаты.', 'minor');
    next(state, step.then);
};

// ---------------------------------------------------------------------------------------------
// Damage, wounds, contamination, death
// ---------------------------------------------------------------------------------------------
export function loseHealth(state, p, n, reason) {
    if (p.status !== 'active') return;
    if (p.origWounds) { gainLightWound(state, p, n, reason); return; }
    for (let i = 0; i < n; i++) {
        p.health--;
        if (p.health < 0) break;
        // armor sits in the heavily injured section: entering it discards the armor
        if (p.armor && !ITEMS[p.armor.item].noDrop && !ITEMS[p.armor.item].quest && healthState(p) === 'heavy') {
            log(state, pname(p) + ': броня «' + ITEMS[p.armor.item].name + '» разрушена.', 'bad');
            p.armor = null;
        }
    }
    if (n > 0) fx(state, { type: 'damage', player: p.id, n });
    log(state, pname(p) + ' теряет ' + n + ' здоровья' + (reason ? ' (' + reason + ')' : '') + ' — ' + HEALTH_STATE_NAMES[healthState(p)] + ', ' + Math.max(0, p.health) + ' HP.', 'bad');
    if (p.health <= 0) killPlayer(state, p, reason || 'ранения');
}
/** Tactical Armor reduces one Health point per Attack, not per damage sub-effect on that card. */
export function loseAttackHealth(state, p, n, reason, attackStep = {}) {
    if (p.status !== 'active') return;
    if (p.armor && ITEMS[p.armor.item].heavyArmor && n > 0 && !attackStep._tacticalArmorApplied) {
        n = Math.max(0, n - 1);
        attackStep._tacticalArmorApplied = true;
    }
    loseHealth(state, p, n, reason);
}
export function restoreHealth(state, p, n) {
    if (p.origWounds) {
        // Original: healing «n Health» of a Redux text means Light Wounds. Every printed original
        // effect heals ALL Light Wounds, so anything of 2+ clears the counter; 1 heals one.
        const before = p.light || 0;
        p.light = n >= 2 ? 0 : Math.max(0, before - n);
        syncOrigHealth(p);
        log(state, pname(p) + ': вылечено лёгких травм — ' + (before - p.light) + ' (осталось ' + p.light + ').', 'good');
        return;
    }
    const cap = maxAllowedHealth(p);
    const before = p.health;
    p.health = Math.min(cap, p.health + n);
    log(state, pname(p) + ' восстанавливает ' + (p.health - before) + ' здоровья (' + p.health + ' HP).', 'good');
}
export function gainWound(state, p, n = 1) {
    for (let i = 0; i < n; i++) {
        if (p.status !== 'active') return;
        if (p.armor && ITEMS[p.armor.item].woundToHp && !ITEMS[p.armor.item].woundToHpOptional && p.health > ITEMS[p.armor.item].woundToHp) {
            log(state, pname(p) + ': усиленная броня — вместо травмы теряет ' + ITEMS[p.armor.item].woundToHp + ' здоровья.', 'minor');
            loseHealth(state, p, ITEMS[p.armor.item].woundToHp, 'усиленная броня');
            continue;
        }
        // «Стойкость» (Уголовник): the fourth Serious Wound kills instead of the third.
        const woundLimit = seriousWoundLimit(p);
        if (woundTotal(p) >= woundLimit) { killPlayer(state, p, woundLimit === 4 ? 'пятая тяжёлая травма' : 'четвёртая тяжёлая травма'); return; }
        if (!state.woundDeck.length) state.woundDeck = shuffle(state, state.woundDiscard.splice(0));
        // A long game can burn through the whole Serious Wound deck and its discard. There is no printed
        // card to draw then, so say so instead of reading a name off `undefined`.
        if (!state.woundDeck.length) { log(state, 'Колода тяжёлых травм пуста — травму взять неоткуда.', 'minor'); return; }
        const w = state.woundDeck.shift();
        // The Wheelchair (printed): a Leg or Knee Serious Wound is discarded, but its Health cost stays.
        if (p.armor && ITEMS[p.armor.item].legWoundFree && (w === 'leg' || w === 'knee')) {
            state.woundDiscard.push(w);
            log(state, pname(p) + ': инвалидное кресло — травма «' + WOUNDS[w].name + '» сброшена, но здоровье за неё теряется.', 'minor');
            loseHealth(state, p, 1, 'травма (сброшена креслом)');
            if (p.status !== 'active') return;
            continue;
        }
        const dup = p.wounds.includes(w);   // 13.2: identical effects do not stack, but the card still covers a section
        p.wounds.push(w);
        log(state, pname(p) + ' получает тяжёлую травму: ' + WOUNDS[w].name + (dup ? ' (повторно — эффект не суммируется)' : '') + '.', 'bad');
        if (w === 'arm') next(state, { op: 'wound.armCheck', player: p.id });
        if (p.origWounds) { syncOrigHealth(p); continue; }
        const cap = maxAllowedHealth(p);
        if (p.health > cap) {
            p.health = cap;
            log(state, pname(p) + ': маркер здоровья сдвинут на ' + p.health + ' HP.', 'bad');
            if (p.armor && healthState(p) === 'heavy') { log(state, pname(p) + ': броня разрушена.', 'bad'); p.armor = null; }
        }
        if (p.health <= 0) { killPlayer(state, p, 'травмы'); return; }
    }
}
export function removeWound(state, p, w) {
    if (p.origWounds) {
        // Original p. 21: a Serious Wound is first dressed, then (by another effect) healed.
        if (p.wounds.includes(w)) return dressWound(state, p, w);
        return cureDressed(state, p, w);
    }
    const i = p.wounds.indexOf(w);
    if (i >= 0) { p.wounds.splice(i, 1); state.woundDiscard.push(w); log(state, pname(p) + ': травма «' + WOUNDS[w].name + '» вылечена.', 'good'); return true; }
    return false;
}
OPS['wound.armCheck'] = (state, step) => {
    const p = player(state, step.player);
    if (heavyCount(p) <= handLimit(p)) return;
    const opts = heavyOptions(p);
    ask(state, { kind: 'choice', player: p.id, title: 'Травма руки: только 1 слот. Что выбросить?', options: opts }, { op: 'drop.heavy', player: p.id });
};
export function heavyOptions(p) {
    const opts = p.items.filter(i => ITEMS[i.item].kind === 'heavy').map(i => ({ id: 'item:' + i.uid, item: i.item, label: ITEMS[i.item].name }));
    p.heavy.forEach((h, idx) => opts.push({ id: 'heavy:' + idx, label: HEAVY_NAMES[h.type] }));
    return opts;
}
export const HEAVY_NAMES = { corpse: 'Человеческий труп', charCorpse: 'Труп персонажа', carcass: 'Туша чужого', egg: 'Яйцо чужого' };

/** Bug Hunt («Охота на жуков») is written against the physical number of Intruder Carcass tokens.
 *  No sheet in this repository prints that number, so the carcass supply is the fixed component table
 *  of the box: four Carcasses. It is not a lobby switch. Everything else about the Objective is
 *  literal: a Carcass counts when it lies on the Ship or is carried by a Character, and a Carcass that
 *  leaves the game in any other way (eaten by a Carnomorph, destroyed together with the Ship) breaks
 *  the condition. */
export const CARCASS_SUPPLY = 4;

/** Intruder Carcasses that are currently on the Ship or carried by a Character. */
export function carcassesInPlay(state) {
    let n = 0;
    for (const rs of Object.values(state.roomState || {})) n += (rs.objects || []).filter(o => o && o.type === 'carcass').length;
    for (const p of state.players || []) n += (p.heavy || []).filter(h => h && h.type === 'carcass').length;
    return n;
}

/** A Carcass that leaves the game not by being discarded (22.2: the Ship takes its contents with it). */
export function loseCarcasses(state, n) {
    if (!n) return;
    state.carcassesLost = (state.carcassesLost || 0) + n;
}
export function breakWeapon(state, p, w) {
    if (w.broken) {
        p.items = p.items.filter(i => i.uid !== w.uid);
        log(state, '«' + ITEMS[w.item].name + '» уже имело жетон поломки и уничтожено (вторая поломка).', 'bad');
        return 'destroyed';
    } else {
        w.broken = true;
        log(state, '«' + ITEMS[w.item].name + '» получает жетон поломки (первая поломка).', 'minor');
        return 'broken';
    }
}
OPS['drop.heavy'] = (state, step) => {
    const p = player(state, step.player);
    dropHeavy(state, p, step.answer);
    if (heavyCount(p) > handLimit(p)) next(state, { op: 'wound.armCheck', player: p.id });
};
/** The two hands of a character: what occupies each slot right now.
 *  Heavy objects (corpse, egg…) hold one slot; a two-handed item holds both.
 *  Used by the pickup prompt, the character sheet and the "hands" popup on the board. */
export function handSlots(state, p) {
    const slots = [];
    const put = (ref, name, kind, two) => {
        slots.push({ ref, name, kind, two: !!two });
        if (two) slots.push({ ref: null, name, kind: 'filler', two: true });
        return slots.length;
    };
    for (const i of p.items) {
        const d = ITEMS[i.item];
        if (d.kind !== 'heavy') continue;
        if (i.flipped || (i.item === 'cuffs' && ((i.charge ?? ITEMS.cuffs.markers) <= 0 || i.flipped))) continue;
        if (d.bayonet && p.items.some(o => ITEMS[o.item].weapon)) continue;   // shares the ranged weapon slot
        put('item:' + i.uid, d.name, 'item', d.twoSlots);
    }
    let freeFood = p.mutationRedux && p.mutationCard === 'gastric' ? 1 : 0;
    p.heavy.forEach((h, idx) => {
        if (freeFood && (h.type === 'carcass' || h.type === 'egg')) { freeFood--; return; }
        put('heavy:' + idx, HEAVY_NAMES[h.type] || h.type, 'object', false);
    });
    const limit = handLimit(p);
    const out = [];
    for (let k = 0; k < limit; k++) out.push(slots[k] || { ref: null, name: '', kind: 'empty' });
    return out;
}

export function dropHeavy(state, p, id) {
    const rs = room(state, p.room);
    if (id.startsWith('item:')) {
        const uid = id.slice(5);
        const i = p.items.findIndex(x => x.uid === uid);
        if (i >= 0) { const it = p.items.splice(i, 1)[0]; log(state, pname(p) + ' выбрасывает ' + ITEMS[it.item].name + '.', 'minor'); state.itemDiscard[ITEMS[it.item].deck] = state.itemDiscard[ITEMS[it.item].deck] || []; state.itemDiscard[ITEMS[it.item].deck].push(it.item); }
    } else {
        const idx = Number(id.slice(6));
        const h = p.heavy.splice(idx, 1)[0];
        if (h) { rs.objects.push(h); log(state, pname(p) + ' оставляет объект «' + HEAVY_NAMES[h.type] + '» в комнате.', 'minor'); }
    }
}

/** Modules may register `(state, p) => void` callbacks that run after a Character dies
 *  (the Intruder-player mode watches the first death). */
export const deathHooks = [];
export function killPlayer(state, p, reason) {
    if (p.status === 'dead') return;
    p.status = 'dead';
    p.health = 0;
    // «Помешательство» (printed Objective): the cause of death is part of the record.
    p.deathReason = reason;
    log(state, '☠ ' + pname(p) + ' погибает (' + reason + ').', 'death');
    const rs = room(state, p.room);
    if (rs) {
        rs.objects.push({ type: 'charCorpse', who: p.id });
        for (const h of p.heavy.splice(0)) rs.objects.push(h);
    }
    p.items = []; p.armor = null; p.pod = null;
    if (!state.podsUnlocked) { state.podsUnlocked = true; for (const pod of state.pods) pod.locked = false; log(state, 'Первая смерть: все спасательные капсулы разблокированы.', 'event'); }
    if (state.prompt && state.prompt.player === p.id) { state.prompt = null; state.resume = null; }
    for (const h of deathHooks) h(state, p);
}

// ---------------------------------------------------------------------------------------------
// Knowledge
// ---------------------------------------------------------------------------------------------
export function gainKnowledge(state, p, n) {
    const before = p.knowledge;
    p.knowledge = Math.min(KNOWLEDGE_MAX, p.knowledge + n);
    log(state, pname(p) + ': знания ' + before + ' → ' + p.knowledge + '.', 'good');
    // Resolve the thresholds in ascending order: next() unshifts, so queue the later ones first.
    for (const t of [...KNOWLEDGE_THRESHOLDS].reverse()) if (before < t && p.knowledge >= t) next(state, { op: 'knowledge.threshold', player: p.id, t });
}
OPS['knowledge.threshold'] = (state, step) => {
    const p = player(state, step.player);
    if (p.status !== 'active') return;
    if (!state.fieldDataDeck.length) return;
    const three = state.fieldDataDeck.splice(0, 3);
    ask(state, { kind: 'choice', player: p.id, title: 'Порог знаний ' + step.t + ': выберите карту полевых данных (ляжет на верх колоды)',
        wide: true,
        options: three.map(c => ({ id: c, label: FIELD_DATA[c.split('#')[0].split('.')[1]].name, desc: FIELD_DATA[c.split('#')[0].split('.')[1]].text,
            art: 'field/' + c.split('#')[0].split('.')[1] })) },
        { op: 'knowledge.pick', player: p.id, three });
};
OPS['knowledge.pick'] = (state, step) => {
    const p = player(state, step.player);
    p.deck.unshift(step.answer);
    for (const c of step.three) if (c !== step.answer) state.fieldDataDeck.push(c);
    shuffle(state, state.fieldDataDeck);
    log(state, pname(p) + ' добавляет в колоду карту полевых данных.', 'good');
};

// ---------------------------------------------------------------------------------------------
// Markers
// ---------------------------------------------------------------------------------------------
export function placeFire(state, roomId, why) {
    const rs = room(state, roomId);
    if (rs.fire) return;
    if (state.fireLeft <= 0) { destroyShip(state, 'девятый маркер огня — корабль сгорел'); return; }
    rs.fire = true; state.fireLeft--;
    log(state, '🔥 Пожар: ' + roomName(state, roomId) + (why ? ' (' + why + ')' : '') + '.', 'event');
}
export function removeFire(state, roomId) {
    const rs = room(state, roomId);
    if (!rs.fire) return;
    rs.fire = false; state.fireLeft++;
    log(state, 'Огонь потушен: ' + roomName(state, roomId) + '.', 'good');
}
/**
 * Rule 19.3: «Do not place Room Malfunction markers in Rooms that cannot malfunction.»
 * A marker only blocks the Room's Action, so the only Rooms that cannot malfunction are those
 * whose sheet has no Room Action at all — in this tile set that is exactly the Contaminated Room
 * («Нет действия. Пассивно: …»). The Nest does have a Room Action (take or destroy an Egg from the
 * Laboratory board), so a Malfunction there is legal and does block it.
 */
export function roomCanMalfunction(state, roomId) {
    // An unexplored Room still has its physical tile face down; the marker is placed on the Room,
    // so the hidden tile decides whether a Malfunction is legal there.
    const t = secretTile(state, roomId);
    // The Hive never breaks, in either edition: original p. 17 names the two Rooms by hand («Маркер
    // Неисправности не может быть выложен в Улей или в Комнату, покрытую Слизью») and the Redux Nest
    // sheet carries the same note, which is what Redux 19.3 means by a Room that «cannot malfunction».
    // This is a rule about the printed tile, so it does not depend on the tile having an Action — the
    // Hive has one and still cannot be broken. The slime-covered Room is an original-only tile.
    if (t === 'nest' || (isOriginal(state) && t === 'contaminated')) return false;
    const tile = t && ROOM_TILES[t];
    if (!tile || !tile.action) return false;
    return !/^Нет действия/.test(tile.action);
}
export function placeMalfunction(state, roomId, why) {
    const rs = room(state, roomId);
    if (!roomCanMalfunction(state, roomId)) return;
    if (rs.malfunction) return;
    if (state.malfLeft <= 0) { destroyShip(state, 'девятая поломка — системы корабля отказали'); return; }
    rs.malfunction = true; state.malfLeft--;
    log(state, '⚙ Поломка: ' + roomName(state, roomId) + (why ? ' (' + why + ')' : '') + '.', 'event');
}
export function removeMalfunction(state, roomId) {
    const rs = room(state, roomId);
    if (!rs.malfunction) return;
    rs.malfunction = false; state.malfLeft++;
    log(state, 'Поломка устранена: ' + roomName(state, roomId) + '.', 'good');
}
export function placeNoise(state, corridorId) {
    if (corridorId === 'tech') {
        if (state.ship.techNoise) return false;
        state.ship.techNoise = true; return true;
    }
    const c = state.ship.corridors[corridorId];
    if (c.noise) return false;
    c.noise = true; return true;
}
export function corridorsOf(state, roomId) {
    const r = state.ship.rooms[roomId];
    const list = r.exits.map(e => ({ id: e.corridor, num: e.num, nums: e.nums || [e.num], to: e.to }));
    if (r.tech) list.push({ id: 'tech', num: 0, nums: r.techNums || [], to: null });
    return list;
}
export function clearNoiseAround(state, roomId) {
    for (const c of corridorsOf(state, roomId)) {
        if (c.id === 'tech') state.ship.techNoise = false; else state.ship.corridors[c.id].noise = false;
    }
}
export function destroyShip(state, why) {
    if (state.shipDestroyed) return;
    // 22.2: everything on the Ship is destroyed with it — including any Intruder Carcass lying there.
    let carcasses = 0;
    for (const rs of Object.values(state.roomState || {})) {
        if (!rs.objects) continue;
        const kept = rs.objects.filter(o => !o || o.type !== 'carcass');
        carcasses += rs.objects.length - kept.length;
        rs.objects = kept;
    }
    loseCarcasses(state, carcasses);
    state.shipDestroyed = true;
    // 22.2: destroying the ship also destroys the Nest for every Objective check.
    state.nestDestroyed = true;
    log(state, '💥 КОРАБЛЬ УНИЧТОЖЕН: ' + why + '.', 'death');
    for (const p of state.players) if (p.status === 'active' || p.status === 'hibernating') { p.status = 'dead'; p.health = 0; }
    state.intruders = {};
    state.queue = []; state.prompt = null; state.resume = null;
    next(state, { op: 'game.end' });
}

// ---------------------------------------------------------------------------------------------
// Intruders
// ---------------------------------------------------------------------------------------------
// Redux effects explicitly naming an Adult map to a Shambler in Carnomorph games.
export function isAdultEquivalent(state, it) { return !!it && it.type === (state.enemySet === 'carnomorphs' ? 'shambler' : state.enemySet === 'voidseeders' ? 'whisperer' : state.enemySet === 'chytrids' ? 'stinkhorn' : 'adult'); }

export function spawnIntruder(state, type, roomId) {
    let onBoard = Object.values(state.intruders).filter(i => i.type === type).length + (type === 'larva' ? state.players.filter(p => p.larva).length : 0);
    const origBase = isOriginal(state) && state.enemySet === 'redux';
    const limit = (origBase
        ? { larva: 8, crawler: 3, adult: 8, drone: 2, queen: 1 }
        : { larva: 8, crawler: 3, adult: 12, drone: 12, queen: 1, metagorger: 8, shambler: 8, breeder: 3, fleshbeast: 3, butcher: 1, lurker: 6, whisperer: 4, creeper: 1, despoiler: 1, lair: 3, stinkhorn: 8, deathcap: 3, chyQueen: 1 })[type];
    if (limit === undefined) throw new RangeError('Unknown intruder type: ' + type);
    // Original p. 15: when placing an Adult and all 8 Adult miniatures are on the board, non-combat Adults retreat into the bag first.
    if (origBase && type === 'adult' && onBoard >= limit) {
        const freeAdults = Object.values(state.intruders).filter(i => i.type === 'adult' && !playersInRoom(state, i.room).length);
        if (freeAdults.length) {
            for (const a of freeAdults) {
                removeIntruder(state, a.uid, false);
                if (state.bag.filter(t => t === 'adult').length < 12) state.bag.push('adult');
            }
            log(state, 'Все миниатюры Взрослых были на поле: Взрослые вне боя отступают в вентиляцию (' + freeAdults.length + ').', 'event');
            onBoard = Object.values(state.intruders).filter(i => i.type === 'adult').length;
        }
    }
    if (onBoard >= limit) { log(state, 'Миниатюры «' + INTRUDER_NAMES[type] + '» закончились — чужой не появляется.', 'minor'); return null; }
    if ((type === 'queen' && state.queenDead) || (type === 'butcher' && state.carnomorphButcherDead) || (type === 'despoiler' && state.voidDespoilerDead) || (type === 'chyQueen' && state.chyQueenDead)) return null;
    const uid = 'i' + (++state.intruderSeq);
    // `value` is the number printed on the bag token: the intruder's toughness under the original
    // rules, and the number the Sneak Attack rule compares a hand of cards against.
    const toughness = origBase && ORIGINAL_INTRUDERS[type] ? ORIGINAL_INTRUDERS[type].wounds : undefined;
    state.intruders[uid] = { uid, type, room: roomId, hits: 0, ...(toughness !== undefined ? { value: toughness } : {}) };
    recordTurretEntry(state, 'intruder', uid, roomId);
    fx(state, { type: 'spawn', intruder: type, room: roomId });
    log(state, '👾 ' + INTRUDER_NAMES[type] + ' появляется: ' + roomName(state, roomId) + '.', 'event');
    // Original p. 12 «Первый контакт»: the first Intruder miniature of any type on the board makes
    // every player keep 1 of their 2 Objectives at once (Eggs are not Intruders). This is a base-game
    // rule, so it also fires when the table plays an expansion pack against the original rules —
    // gating it on the base alien set left those tables holding two Objectives until the very end.
    // A Voidseeder Lair is a marker on the board, not an Intruder miniature, so it does not count.
    if (isOriginal(state) && !state.firstContact && type !== 'lair') {
        state.firstContact = true;
        const undecided = state.players.filter(p => p.objectives && p.objectives.length === 2 && p.status !== 'dead');
        if (undecided.length) {
            log(state, '⚠ Первый контакт: каждый игрок немедленно выбирает 1 из 2 целей.', 'event');
            next(state, ...undecided.map(p => ({ op: 'objective.force', player: p.id })));
        }
    }
    return state.intruders[uid];
}
export function removeIntruder(state, uid, leaveCarcass) {
    const it = state.intruders[uid];
    if (!it) return;
    if (leaveCarcass && (it.type === 'adult' || it.type === 'drone' || it.type === 'crawler' || (isOriginal(state) && it.type === 'queen'))) {
        room(state, it.room).objects.push({ type: 'carcass' });
        state.carcassCount = (state.carcassCount || 0) + 1;
    }
    delete state.intruders[uid];
}
export function intruderLabel(state, it) {
    return INTRUDER_NAMES[it.type] + (!isOriginal(state) && it.type === 'queen' ? ' (ранений ' + state.queenHits + ')' : it.hits ? ' (ранений ' + it.hits + ')' : '');
}
export function giveSlime(state, p) {
    if (!isOriginal(state) || state.enemySet === 'voidseeders' || !p || p.status !== 'active' || p.slime) return;   // Voidseeders p. 5: the Slime slot is never used
    p.slime = true;
    log(state, '🟢 ' + pname(p) + ' получает маркер слизи.', 'bad');
}
export function removeSlime(state, p) {
    if (!isOriginal(state) || state.enemySet === 'voidseeders' || !p || !p.slime) return false;
    delete p.slime;
    log(state, '🟢 ' + pname(p) + ': маркер слизи удалён.', 'good');
    return true;
}
export const INTRUDER_RANK = { queen: 0, drone: 1, adult: 2, crawler: 3, larva: 4, butcher: 0, breeder: 1, fleshbeast: 1, shambler: 2, metagorger: 3, chyQueen: 0, deathcap: 1, stinkhorn: 2 };
/** Is the given intruder Adaptation currently active? */
export function hasAdapt(state, key) { return !!(state.adaptations && state.adaptations.includes(key)); }
/** Is the given intruder Weakness already revealed (weakness variant)? Hidden ones stay inactive. */
export function hasWeak(state, key) { return !!(state.weaknesses && state.weaknesses.includes(key)); }
/** Movement Habits weakness: only the Queen and Drones («Охотники») may destroy closed Doors. */
export function canDestroyDoor(state, it) { return !hasWeak(state, 'movementHabits') || it.type === 'queen' || it.type === 'drone'; }

/** Roll `die`. If the acting player already rolled interactively (state.pendingRoll from the
 *  'dice' prompt) that value is consumed instead. Every roll is recorded in state.lastRoll so
 *  all clients can animate it. */
export function roll(state, die) {
    const id = dieId(die);
    let v;
    if (state.pendingRoll && state.pendingRoll.die === id) { v = state.pendingRoll.value; state.pendingRoll = null; }
    else v = die[randInt(state, die.length)];
    state.rollSeq = (state.rollSeq || 0) + 1;
    state.lastRoll = { n: state.rollSeq, die: id, value: v, player: state.pendingRollPlayer == null ? null : state.pendingRollPlayer };
    return v;
}
/** A growth is an attack target, but is not an Intruder and does not put a player in combat. */
export function hasAttackTarget(state, roomId) {
    return intrudersIn(state, roomId).length > 0 || (state.enemySet === 'chytrids' && !!room(state, roomId).chyGerm);
}
/** Insert an interactive dice prompt before `step` (which is re-queued afterwards).
 *  Returns true when the caller must return and wait; false when the roll is already pending. */
export function needDice(state, step, die, playerId, title, extra) {
    if (state.pendingRoll && state.pendingRoll.die === die) return false;
    const p = state.players[playerId];
    if (!p || p.status !== 'active') return false;
    // `extra` lets a roll carry the room it happens in: the client keeps the name hidden until the
    // tile has actually been turned over on the table (see the dice gate in the client).
    ask(state, Object.assign({ kind: 'dice', player: playerId, die, title }, extra || {}), { op: 'dice.rolled', die, player: playerId, then: step });
    return true;
}
OPS['dice.rolled'] = (state, step) => {
    // There is exactly one Noise die (the ten-face one); combat rolls pick their printed face set.
    const die = step.die === 'noise' ? noiseDieFor(state) : (DIE_BY_ID[step.die] || COMBAT_DIE);
    state.pendingRoll = { die: step.die, value: die[randInt(state, die.length)] };
    state.pendingRollPlayer = step.player;
    next(state, step.then);
};
export function fmtRoll(v) {
    if (v === 'crit') return 'КРИТ';
    if (v === 'silence') return 'Тишина';
    if (v === 'danger') return 'Опасность';
    if (v === 'encounter') return 'Встреча';
    if (ORIGINAL_FACE_TEXT[v] !== undefined) return ORIGINAL_FACE_TEXT[v];
    return String(v);
}

/** Printed meaning of a bag token (p. 9). The Queen token changes once the Queen is dead. */
export const BAG_TOKEN_MEANING = {
    blank: 'Пустой жетон: добавить в мешок 2 взрослых из запаса и вернуть пустой жетон в мешок.',
    larva: 'Личинка: добавить в мешок 1 жетон дрона; жетон личинки вернуть в запас.',
    adult: 'Взрослый: добавить в мешок 1 жетон Королевы; жетон взрослого вернуть в запас.',
    drone: 'Дрон: добавить в мешок 1 жетон Королевы; жетон дрона вернуть в запас.',
    queen: 'Королева: если она на поле — активируется (в её комнате персонажи — атака, иначе шаг к ближайшему). Если Королевы нет — добавить 1 жетон личинки и выставить её в Гибернатории (это не Встреча). Жетон вернуть в запас.',
};
export const BAG_TOKEN_MEANING_DEAD_QUEEN = {
    blank: 'Пустой жетон: добавить в мешок 2 взрослых из запаса и вернуть пустой жетон в мешок.',
    larva: 'Личинка: добавить в мешок 1 жетон дрона; жетон личинки вернуть в запас.',
    adult: 'Взрослый (Королева мертва): добавить в мешок 1 жетон личинки; жетон взрослого вернуть в запас.',
    drone: 'Дрон (Королева мертва): добавить в мешок 1 жетон личинки; жетон дрона вернуть в запас.',
    queen: 'Королева мертва: добавить в мешок 1 жетон дрона и убрать жетон Королевы из игры.',
};
export const ORIGINAL_BAG_MEANING = Object.freeze({
    blank:   'Пустой жетон: добавить в мешок 1 взрослого из запаса и вернуть пустой жетон в мешок.',
    larva:   'Личинка: убрать жетон в запас и добавить в мешок 1 жетон взрослого.',
    crawler: 'Ползун: убрать жетон в запас и добавить в мешок 1 жетон дрона (Охотника).',
    adult:   'Взрослый: каждый персонаж вне боя бросает кубик шума; жетон возвращается в мешок.',
    drone:   'Дрон (Охотник): каждый персонаж вне боя бросает кубик шума; жетон возвращается в мешок.',
    queen:   'Королева: если в Гнезде есть персонаж — выставить туда Королеву (Контакт); иначе +1 яйцо в Гнездо и вернуть жетон в мешок.',
});
export function bagTokenMeaning(state, token) {
    if (state.enemySet === 'voidseeders') {
        if (token === 'blank') return 'Пустой жетон кошмаров: эффект зависит от причины вытягивания.';
        if (token && token.madness !== undefined) return 'Жетон безумия персонажа: эффект зависит от причины вытягивания.';
        if (token && token.value !== undefined) return 'Жетон кошмара со значением ' + token.value + ': эффект зависит от причины вытягивания.';
        return '';
    }
    if (state.enemySet === 'chytrids') {
        if (token === 'blank') return 'Пустой жетон хитридов: эффект зависит от причины вытягивания.';
        if (token && typeof token === 'object') return 'Жетон хитрида со значением ' + token.value + ': эффект зависит от причины вытягивания.';
        return '';
    }
    if (state.enemySet === 'carnomorphs') {
        if (token === 'blank') return 'Пустой жетон карноморфов: эффект зависит от причины вытягивания.';
        if (token && typeof token === 'object') return 'Жетон карноморфа со значением ' + token.value + ': эффект зависит от причины вытягивания.';
        return '';
    }
    if (isOriginal(state)) return ORIGINAL_BAG_MEANING[token] || '';
    const table = state.queenDead ? BAG_TOKEN_MEANING_DEAD_QUEEN : BAG_TOKEN_MEANING;
    return table[token] || '';
}

/** Draw one token. `meta` ({ by, reason }) is kept in state.bagLast so every client can show
 *  what was pulled, why it was pulled and what it means. */
export function drawBagToken(state, meta) {
    if (!state.bag.length) return null;
    const i = randInt(state, state.bag.length);
    const tok = state.bag.splice(i, 1)[0];
    state.bagSeq = (state.bagSeq || 0) + 1;
    state.bagLast = {
        n: state.bagSeq, token: tok, left: state.bag.length,
        by: meta && meta.by != null ? meta.by : null, reason: (meta && meta.reason) || '',
        meaning: bagTokenMeaning(state, tok), effect: '',
    };
    fx(state, { type: 'bag', token: tok, left: state.bag.length, reason: state.bagLast.reason });
    return tok;
}
/** bag.ask { player, reason, then } — let the player pull the token out of the bag themselves.
 *  `then` is re-queued with `token` (null when the bag is empty). */
OPS['bag.ask'] = (state, step) => {
    const p = step.player != null ? state.players[step.player] : null;
    const reason = step.reason || '';
    const interactive = state.ui && state.ui.bagClick && p && p.status === 'active' && state.bag.length > 0;
    if (!interactive) { next(state, Object.assign({}, step.then, { token: drawBagToken(state, { by: p ? p.id : null, reason }) })); return; }
    ask(state, { kind: 'bag', player: p.id, title: 'Вытяните жетон', text: reason, count: state.bag.length, style: /Развитие мешка/i.test(reason) ? 'development' : 'danger' },
        { op: 'bag.drawn', player: p.id, reason, then: step.then });
};
OPS['bag.drawn'] = (state, step) => {
    const token = drawBagToken(state, { by: step.player, reason: step.reason });
    next(state, Object.assign({}, step.then, { token }));
};
export function returnToken(state, token, toBag) {
    if (token === 'blank' || toBag) state.bag.push(token);
}

// ---------------------------------------------------------------------------------------------
// One object, two prints. Under the original rules the six crew members carry the printed 2018
// gear (docs/texts/CARDS_ORIGINAL_CREW_ITEMS_RU.md), so a rule that looks for «the captain's
// revolver» or «the soldier's rifle» has to accept both the Redux and the printed key. These
// lists are the single place that knows the pairs.
export const REVOLVER_KEYS = ['sixShooter', 'origRevolver'];
export const SOLDIER_RIFLE_KEYS = ['soldierGun', 'origCombatRifle'];
export const PLASMA_TORCH_KEYS = ['plasmaTorch', 'origPlasmaBurner'];
export const PORTABLE_COMPUTER_KEYS = ['portableDevice', 'origHoloComputer'];
export const MOTION_SCANNER_KEYS = ['motionScanner', 'origMotionSensor'];
export const INJECTOR_KEYS = ['needleGun', 'origInjector'];
/** First item of `p` whose key is in `keys` (the Redux or the printed print of the same object). */
export function findGear(p, keys) {
    return ((p && p.items) || []).find(i => i && keys.includes(i.item)) || null;
}
