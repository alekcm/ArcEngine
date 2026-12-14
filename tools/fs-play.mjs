// ============================================================================
//  fs-play.mjs — партии ботов: каждая фракция играет целиком
// ----------------------------------------------------------------------------
//  node tools/fs-play.mjs                      расписание: каждая фракция — три
//                                              дуэли, стол на четверых и стол 2×2
//  node tools/fs-play.mjs --faction=орки       только партии с этой фракцией
//  node tools/fs-play.mjs --seed=7             один сид для всех партий
//  node tools/fs-play.mjs --match=коалиция     только партии, в названии которых есть эта строка
//  node tools/fs-play.mjs --rounds=3           длина партии по правилам (по умолчанию 8; зеркальные дуэли гейта — блиц на 5)
//  node tools/fs-play.mjs --games=2            столько сидов на каждую пару
//  node tools/fs-play.mjs --verbose            журнал каждой партии
//  node tools/fs-play.mjs --vs=эльдары,орки --seed=11   одна конкретная партия
//  node tools/fs-play.mjs --log                при падении — состояние в /tmp
//
//  Зачем это, если есть проверки карт по одной и проход клиента.
//
//  Проверки карт берут карту на подготовленном состоянии; проход (fs-walk)
//  доигрывает партию, ничего не покупая и никуда не двигаясь. Между ними —
//  настоящая игра: случайные покупки, марши в чужие миры, бои на несколько
//  раундов с картами и жетонами, орбитальные удары, улучшения приказов,
//  планы и события, переполнение, отступления — всё в одном состоянии, с
//  перепиской через JSON после каждой команды, как делает сервер.
//
//  Бот не умён: он берёт случайную законную команду. Движок обязан принять её
//  или отказать словами правил. Партия провалена, если
//    * команда или ответ на вопрос падает исключением (TypeError и прочее);
//    * вопрос карты не принимает ни одного законного ответа;
//    * обязательная команда (раскрыть приказ, закончить его, перейти к
//      следующей фазе) отвергнута;
//    * состояние не переживает JSON;
//    * партия стоит на месте: одно и то же состояние много команд подряд;
//    * нарушен инвариант: отрицательная материя, жетонов больше предела,
//      отряд вне доски, корабль на земле, фигурок больше, чем в коробке.
// ============================================================================
import fs from 'node:fs';
import { createEngineContext } from './fs-engine.mjs';

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', yel: '\x1b[33m', cyn: '\x1b[36m' };
const argOf = (name, d) => { const a = process.argv.find(x => x.startsWith('--' + name + '=')); return a ? a.split('=').slice(1).join('=') : d; };
const VERBOSE = process.argv.includes('--verbose');
const LOG = process.argv.includes('--log');
const ONLY = argOf('faction', '');
const SEED = argOf('seed', '');
const ROUNDS = Number(argOf('rounds', '8')) || 8;
const GAMES = Number(argOf('games', '1')) || 1;
const VS = argOf('vs', '');  // --vs=орки,эльдары[,…] — одна конкретная партия (с --seed)
const MATCH = argOf('match', '');  // --match=коалиция — только партии, в названии которых есть эта строка

const ctx = createEngineContext();
const { FS_RULES: R, FS_CATALOG, FS_BOT, PhasePlan, CombatTurn, CombatSides, GameOutcome, Teams } = ctx;

const FACTIONS = FS_CATALOG.factions.map(f => f.id);

// --- случайность партии: свой генератор, чтобы сид повторял партию ----------
function rngOf(seed) {
    let a = 0;
    for (const ch of String(seed)) a = (a * 31 + ch.charCodeAt(0)) >>> 0;
    a = (a || 1) >>> 0;
    return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pick = (rnd, list) => (list && list.length ? list[Math.floor(rnd() * list.length)] : undefined);
const shuffled = (rnd, list) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
};
const chance = (rnd, p) => rnd() < p;

// --- что считается падением, а что — отказом правил --------------------------
const CRASH = /TypeError|ReferenceError|RangeError|SyntaxError|Cannot read|Cannot set|Cannot convert|Cannot destructure|Cannot access|is not a function|is not a constructor|is not defined|is not iterable|is not an object|before initialization|Maximum call stack|too much recursion|of undefined|of null|undefined is not|null is not|Reduce of empty array|Invalid array length|circular structure|Assignment to constant/;

class GameFailure extends Error {
    constructor(message, snapshot) { super(message); this.snapshot = snapshot; }
}

/** Вопросы по видам: сколько раз принят первый (случайный) ответ, сколько — запасной, и чем отказывали. */
const QUESTIONS = {};
function noteQuestion(q, index, errors) {
    const key = (q.kind || '?') + ':' + (q.op || '?');
    const rec = QUESTIONS[key] || (QUESTIONS[key] = { total: 0, first: 0, fallback: 0, errors: {} });
    rec.total++;
    if (index === 0) rec.first++; else rec.fallback++;
    for (const e of errors) rec.errors[e] = (rec.errors[e] || 0) + 1;
}

// --- бот одного места ---------------------------------------------------------
// Бот — тот же FSBot (js/fs/bot/FSBot.js), что играет на сервере: по боту на
// место, каждый видит только свой вид (FS_RULES.view). Прогон лишь считает,
// что боты делали, и проверяет инварианты состояния.
const STAT_BY_LABEL = {
    trimUnit: 'trims', placeOrder: 'orders', orbitalStrike: 'strikes', buyUnit: 'unitsBought', buyStructure: 'structuresBought',
    useUpgrade: 'upgradesUsed', takeProsperity: 'prosperity', moveStorm: 'storms', resolveEvent: 'events',
    playCard: 'cardsPlayed', retreat: 'retreats',
};
function noteStep(stats, step, cmd) {
    const key = STAT_BY_LABEL[step.label];
    if (key) stats[key]++;
    if (step.label === 'moveUnits') { stats.moves += (cmd.moves || []).length; if (step.hostile) stats.marchesIntoEnemy++; }
    if (step.label === 'reinforce') stats.reinforcements += step.count || 0;
    if (step.label === 'resolveOrder' && cmd.toEventDeck) stats.eventTokens++;
    if (step.label === 'buyUpgrade') { if (cmd.kind === 'combat') stats.combatUpgrades++; else stats.orderUpgrades++; }
}

// --- инварианты состояния ----------------------------------------------------
function invariants(st) {
    const problems = [];
    for (const p of st.players) {
        if (!(p.materiel >= 0)) problems.push(p.name + ': материя ' + p.materiel);
        const player = R.player(st, p.seat);
        for (const kind of ['forge', 'cache', 'reinforcement']) {
            const have = p.assets[kind] || 0;
            if (have < 0 || have > player.assetLimit(kind)) problems.push(p.name + ': жетонов ' + kind + ' ' + have + ' при пределе ' + player.assetLimit(kind));
        }
        const faction = R.faction(st, p.seat);
        for (const def of faction.units) {
            const onBoard = st.units.filter(u => u.seat === p.seat && u.unit === def.id && !u.reinforcementCombat).length;
            const supply = p.supply.units[def.id] || 0;
            if (onBoard + supply > (def.max || 0)) problems.push(p.name + ': ' + def.name + ' на доске ' + onBoard + ' + в запасе ' + supply + ' > ' + def.max);
            if (supply < 0) problems.push(p.name + ': запас ' + def.name + ' отрицательный');
        }
    }
    for (const u of st.units) {
        const sys = R.system(st, u.system);
        const area = sys && sys.areas.find(a => a.pos === u.area);
        if (!area) { problems.push('отряд ' + u.id + ' вне доски: ' + u.system + '/' + u.area); continue; }
        const def = R.unitOf(st, u);
        if (def && def.type === 'ship' && area.world) problems.push('корабль ' + u.id + ' стоит на мире ' + u.system + '/' + u.area);
        if (def && def.type !== 'ship' && !area.world) problems.push('наземный отряд ' + u.id + ' стоит в пустоте ' + u.system + '/' + u.area);
    }
    for (const s of st.structures) {
        const sys = R.system(st, s.system);
        const area = sys && sys.areas.find(a => a.pos === s.area);
        if (!area || !area.world) problems.push('постройка ' + s.id + ' не на мире: ' + s.system + '/' + s.area);
    }
    for (const type of Object.keys(R.STRUCTURE_POOL || {})) {
        const used = st.structures.filter(x => x.type === type).length;
        if (used > R.STRUCTURE_POOL[type]) problems.push('построек «' + type + '» на доске ' + used + ' при ' + R.STRUCTURE_POOL[type] + ' в коробке');
    }
    for (const p of st.players) {
        if (R.player(st, p.seat).structureTokensLeft() < 0) problems.push(p.name + ': жетонов контроля построек меньше нуля');
    }
    // The combat deck is ten cards wherever they lie: the pile, the hand of a
    // battle, the table, the cards set aside. The dossier of a faction shows the
    // WHOLE deck — a card that went missing between them would show up there.
    for (const p of st.players) {
        const whole = R.player(st, p.seat).combatDeck.whole();
        if (whole.length !== 10) problems.push(p.name + ': боевая колода из ' + whole.length + ' карт вместо десяти (' + (st.combat ? 'в бою' : 'вне боя') + ')');
    }
    if (!st.combat) {
        for (const u of st.units) if (u.reinforcementCombat) problems.push('жетон подкрепления ' + u.id + ' остался на доске после боя');
    }
    // «Unit Capacity»: an order may overfill an area, but it is not over until the excess is
    // destroyed, and the Event Phase trims too. Between orders every side fits: in a team game
    // the allies share the capacity of the area, so the whole team counts as one side.
    if (!st.order && !st.combat && !(st.trim && st.trim.length) && (st.phase === 'planning' || st.phase === 'operations')) {
        const teamsNow = Teams.of(st), seen = new Map();
        for (const u of st.units) {
            if (u.reinforcementCombat) continue;
            // «Адептус Астрономика»: the Guardsmen over capacity may retreat — the engine leaves them standing.
            const def = R.unitOf(st, u);
            if (def && /Гвардеец/.test(def.name)) continue;
            const key = u.system + '/' + u.area + '/' + teamsNow.key(u.seat);
            seen.set(key, (seen.get(key) || 0) + 1);
        }
        for (const [key, count] of seen) {
            const [system, pos] = key.split('/');
            const cap = R.board(st).capacity(system, pos);
            if (count > cap) problems.push('область ' + system + '/' + pos + ': ' + count + ' отрядов стороны при вместимости ' + cap + ' между приказами');
        }
    }
    // The team game: allies stand in one area and fight on ONE side, but a battle is
    // always between foes, every seat of a side is of the fighter's team, and a side
    // that has two players names the one who lays the cards before any card is laid.
    const teams = Teams.of(st);
    if (teams.active && st.combat) {
        const c = st.combat;
        if (teams.sameTeam(c.attacker, c.defender)) {
            problems.push('бой между союзниками: места ' + c.attacker + ' и ' + c.defender);
        }
        for (const side of ['attacker', 'defender']) {
            for (const seat of CombatSides.seatsOf(c, side)) {
                if (!teams.sameTeam(seat, CombatSides.seatOf(c, side))) {
                    problems.push('на одной стороне боя стоят не союзники: места ' + CombatSides.seatOf(c, side) + ' и ' + seat);
                }
            }
        }
        if (c.step === 'pick-fighter' && !(c.pick && c.pick.length)) problems.push('бой ждёт выбора бойца, а выбирать некому');
        if (c.step !== 'pick-fighter' && c.pick) problems.push('выбор бойца не закрыт, бой идёт дальше: ' + c.step);
    }
    const ids = new Set();
    for (const u of st.units) { if (ids.has(u.id)) problems.push('два отряда с id ' + u.id); ids.add(u.id); }
    for (const x of st.structures) { if (ids.has(x.id)) problems.push('два объекта с id ' + x.id); ids.add(x.id); }
    return problems;
}

/** Строки журнала, в которых проступил код: undefined, NaN, [object Object]. */
let logSeen = 0;
function logSanity(st) {
    const log = st.log || [];
    const bad = [];
    for (let i = Math.max(0, log.length - 50); i < log.length; i++) {
        const text = String(log[i].text);
        if (/undefined|NaN|\[object Object\]|\bnull\b/.test(text)) bad.push(text);
    }
    return bad;
}

// --- партия -------------------------------------------------------------------
function newStats() {
    return { commands: 0, questions: 0, orders: 0, moves: 0, marchesIntoEnemy: 0, battles: 0, combatRounds: 0, cardsPlayed: 0,
        reinforcements: 0, retreats: 0, strikes: 0, unitsBought: 0, structuresBought: 0, combatUpgrades: 0, orderUpgrades: 0,
        upgradesUsed: 0, prosperity: 0, events: 0, storms: 0, trims: 0, eventTokens: 0, refusals: 0, schemes: 0, defenderFirst: 0 };
}

function playGame(players, seed, rounds, run, teams, coalition) {
    const botSeed = seed + '|' + players.map(p => p.faction).join('+');
    const stats = newStats();
    const interactive = ((Number(seed) | 0) % 2) === 1;
    // The length is the real length of the party (state.rounds): the game ends
    // by its own rule, and the loop below only guards against a party that
    // would not end by itself.
    let st = R.newGame({ seed: (Number(seed) | 0) || 1, rounds, players, interactiveSetup: interactive, teams, coalition });
    if (teams && !Teams.of(st).active) throw new Error('newGame не принял команды ' + JSON.stringify(teams));
    if (coalition && !Teams.of(st).coalition) throw new Error('newGame не принял Коалицию ' + JSON.stringify(coalition));
    if (st.rounds !== rounds) throw new Error('newGame не принял длину партии ' + rounds + ': в состоянии ' + st.rounds);
    const bots = st.players.map(p => FS_BOT.create({ seat: p.seat, seed: botSeed, level: 'novice' }));
    const refusals = {};
    const describe = (label, extra) => label + ' · раунд ' + st.round + ' · ' + st.phase + (st.order ? ' · ' + st.order.order + ':' + (st.order.phase || PhasePlan.of(st.order).phase || '') : '')
        + (st.combat ? ' · бой:' + CombatTurn.of(st.combat).step : '') + (extra ? ' · ' + extra : '');
    const fail = (message, snapshot) => {
        const failure = new GameFailure(describe(message), snapshot);
        failure.log = (st.log || []).slice(-30).map(l => (l.seat >= 0 ? l.seat + ': ' : '') + l.text);
        failure.state = st;
        throw failure;
    };
    const roundtrip = () => {
        try { st = JSON.parse(JSON.stringify(st)); } catch (e) { fail('состояние не переживает JSON: ' + (e && e.message), null); }
        if (run) run.st = st;
    };
    if (run) run.st = st;
    const check = last => {
        const problems = invariants(st);
        if (problems.length) fail('инвариант: ' + problems.join('; '), { last });
        const bad = logSanity(st);
        if (bad.length) fail('в журнале проступил код: ' + bad.join(' | '), { last });
    };
    const apply = (seat, cmd) => {
        stats.commands++;
        const res = R.apply(st, seat, cmd);
        if (!res) fail('команда ' + cmd.type + ' не вернула ответа', cmd);
        if (res.ok === false && CRASH.test(String(res.error || ''))) fail('команда ' + cmd.type + ' упала: ' + res.error, cmd);
        return res;
    };
    let lastHash = '', same = 0, steps = 0;
    let inCombat = false, combatRound = 0;
    const MAX = 40000;
    while (steps++ < MAX) {
        if (st.over || GameOutcome.of(st).over) break;
        if (st.round > rounds + 1) fail('партия не кончилась после раунда ' + rounds, { round: st.round, rounds: st.rounds });
        // Застревание: одно и то же состояние много команд подряд.
        const hash = JSON.stringify([st.round, st.phase, st.turn, st.order, st.pending, st.combat && [st.combat.round, st.combat.step, st.combat.dice, st.combat.tokens], st.strike, st.trim, st.event, st.units.length, st.players.map(p => [p.materiel, p.assets])]);
        if (hash === lastHash) { if (++same > 60) fail('партия стоит на месте', { pending: st.pending, order: st.order, combat: st.combat && st.combat.step }); }
        else { lastHash = hash; same = 0; }
        if (st.combat) {
            const r = CombatTurn.of(st.combat).round || 1;
            if (!inCombat) { inCombat = true; combatRound = r; stats.battles++; stats.combatRounds++; }
            else if (r > combatRound) { combatRound = r; stats.combatRounds++; }
        } else inCombat = false;
        // The cards are chosen at the same time: the defender may lay his card down before the
        // attacker does. The parity of the party, the round and the battle round lets him go first
        // in about every second round, so both orders are played in every party.
        const acting = R.actingSeats(st);
        const defenderFirst = acting.length > 1 && st.combat && ((Number(seed) | 0) + st.round + (CombatTurn.of(st.combat).round || 1)) % 2 === 0;
        if (defenderFirst) stats.defenderFirst++;
        // Тот же выбор хода, что и на сервере: союзник, который работает под приказом, ходит первым
        // (в «Коалиции»), а в бою первым может быть и защитник. Бот получает только вид своего места —
        // то же, что уходит клиенту.
        const turn = FS_BOT.turn(st, () => true, s => bots[s], null, defenderFirst ? acting[acting.length - 1] : undefined);
        if (!turn) {
            if (st.over || GameOutcome.of(st).over) break;
            fail('ни один бот не может ходить', { phase: st.phase, pending: st.pending, acting, combat: st.combat && CombatTurn.of(st.combat).step });
        }
        const seat = turn.seat;
        const step = turn.step;
        if (!step) {
            if (st.over || GameOutcome.of(st).over) break;
            fail('боту ' + seat + ' нечего делать', { phase: st.phase, pending: st.pending, combat: st.combat && CombatTurn.of(st.combat).step });
        }
        if (step.advance) {
            const before = st.combat ? st.combat.round + '|' + CombatTurn.of(st.combat).step : '';
            R.advanceCombatSteps(st);
            if (st.combat && st.combat.round + '|' + CombatTurn.of(st.combat).step === before && !st.pending) fail('бой застрял на шаге ' + before, st.combat);
            roundtrip();
            continue;
        }
        const tries = step.tries || [step.cmd];
        if (step.question) step.questionRecord = (st.pending && st.pending.question) || {};
        let done = false, lastError = '', index = 0;
        const errors = [];
        for (const cmd of tries) {
            const res = apply(seat, cmd);
            if (res.ok !== false) { done = true; noteStep(stats, step, cmd); break; }
            lastError = res.error || '';
            errors.push(lastError);
            index++;
        }
        if (step.question) {
            const q = step.questionRecord || {};
            if (!done) fail('вопрос «' + (q.kind || '?') + ':' + (q.op || '?') + '» не принял ни одного ответа: ' + lastError, { question: q, answers: tries.map(t => t.answer) });
            noteQuestion(q, index, errors);
            stats.questions++;
            if (q.kind === 'scheme') stats.schemes++;
            roundtrip();
            check({ type: 'effect', question: q.kind + ':' + q.op });
            continue;
        }
        if (!done) {
            if (step.must) fail('команда «' + (step.label || tries[0].type) + '» отвергнута: ' + lastError, { tries, order: st.order, pending: st.pending, combat: st.combat && CombatTurn.of(st.combat).step });
            stats.refusals++;
            const key = (step.label || tries[0].type) + ': ' + lastError;
            refusals[key] = (refusals[key] || 0) + 1;
        }
        roundtrip();
        check(tries[0]);
    }
    if (steps >= MAX) fail('партия не доходит до конца за ' + MAX + ' шагов', null);
    return { st, stats, steps, refusals, interactive };
}

/** Партия с журналом при любом падении — и бота, и движка. */
function playGameLogged(players, seed, rounds, teams, coalition) {
    const run = { st: null };
    try {
        return playGame(players, seed, rounds, run, teams, coalition);
    } catch (e) {
        if (e && !e.log && run.st) {
            e.log = (run.st.log || []).slice(-30).map(l => (l.seat >= 0 ? l.seat + ': ' : '') + l.text);
            e.state = run.st;
        }
        throw e;
    }
}

// --- расписание ---------------------------------------------------------------
function schedule() {
    const list = FACTIONS.slice();
    const games = [];
    const seeds = SEED ? [SEED] : Array.from({ length: GAMES }, (_, i) => String(i + 1));
    if (VS) {
        const factions = VS.split(',').map(x => x.trim()).filter(Boolean);
        for (const f of factions) if (!list.includes(f)) throw new Error('нет фракции «' + f + '»; есть: ' + list.join(', '));
        return seeds.map(seed => ({ name: factions.join(' против '), factions, seed }));
    }
    // Соперники меняются от сида к сиду: за несколько сидов каждая фракция
    // встречается с каждой, и за столом на четверых соседи тоже разные.
    const n = list.length;
    seeds.forEach((seed, si) => {
        for (let i = 0; i < n; i++) {
            for (const k of [1 + si, 5 + 2 * si, 7 + 3 * si]) {
                const foe = list[(i + k) % n];
                if (foe === list[i]) continue;
                games.push({ name: list[i] + ' против ' + foe, factions: [list[i], foe], seed });
            }
        }
        const turned = list.slice(si % n).concat(list.slice(0, si % n));
        const step = 1 + (si % 3);
        for (let t = 0; t < 3; t++) {
            const four = [0, 1, 2, 3].map(j => turned[(t * 4 + j * step) % n]);
            if (new Set(four).size < 4) continue;
            games.push({ name: 'стол: ' + four.join(', '), factions: four, seed });
        }
        // Командный стол 2×2: места 0 и 2 против мест 1 и 3.
        const pairs = [0, 1, 2, 3].map(j => turned[(5 + j * step + 3 * si) % n]);
        if (new Set(pairs).size === 4) games.push({ name: 'команды 2×2: ' + pairs[0] + ' и ' + pairs[2] + ' против ' + pairs[1] + ' и ' + pairs[3], factions: pairs, seed, teams: [0, 1, 0, 1] });
        // «Коалиция» (docs/forbidden-stars/19-coalition.md): две, три и четыре команды по двое;
        // карта 1 и карта 2 чередуются от сида к сиду. Места идут по кругу команд: А, Б, В, А, Б, В.
        for (const teamsN of [2, 3, 4]) {
            const seatsN = teamsN * 2, map = ((si + teamsN) % 2) + 1;
            const names = Array.from({ length: seatsN }, (_, j) => turned[(3 * teamsN + j * step + si) % n]);
            games.push({ name: 'коалиция ' + teamsN + ' команды, карта ' + map + ': ' + names.join(', '), factions: names, seed,
                teams: Array.from({ length: seatsN }, (_, j) => j % teamsN), coalition: { map } });
        }
        // Одна фракция у нескольких игроков: зеркальная дуэль и стол, где одну
        // расу играют двое, — жетоны целей и цвета различают игроков по местам.
        const mirror = turned[0];
        games.push({ name: 'зеркало (блиц на 5): ' + mirror + ' против ' + mirror, factions: [mirror, mirror], seed, rounds: 5 });
        const twins = [turned[1], turned[2], turned[1], turned[3]];
        games.push({ name: 'стол с двойником: ' + twins.join(', '), factions: twins, seed });
        // Одну расу играют оба союзника: жетоны цели у них общие по фракции, но разные по местам.
        games.push({ name: 'команды 2×2 с двойником: ' + turned[1] + ' + ' + turned[1] + ' против ' + turned[2] + ' и ' + turned[3], factions: twins, seed, teams: [0, 1, 0, 1] });
    });
    const seen = new Set();
    const unique = games.filter(g => { const key = g.factions.join('+') + '|' + g.seed + (g.coalition ? '|coal' + g.coalition.map + g.teams.length : g.teams ? '|2x2' : ''); if (seen.has(key)) return false; seen.add(key); return true; });
    return unique.filter(g => (!ONLY || g.factions.includes(ONLY)) && (!MATCH || g.name.includes(MATCH)));
}

const started = Date.now();
console.log('\n' + C.cyn + C.b + '  Forbidden Stars' + C.r + ' ' + C.dim + '— партии ботов: ' + FACTIONS.length + ' фракций, до ' + ROUNDS + ' раундов' + C.r + '\n');
const failed = [];
const perFaction = {};
for (const f of FACTIONS) perFaction[f] = { games: 0, battles: 0, cards: 0, events: 0, upgradesUsed: 0, strikes: 0, questions: 0 };
const total = newStats();
let played = 0;
for (const game of schedule()) {
    const players = game.factions.map((faction, i) => ({ faction, name: 'P' + i + ' ' + (FS_CATALOG.faction(faction) || {}).name, id: 'p' + i }));
    const tag = game.name + ', сид ' + game.seed;
    try {
        const { st, stats, refusals, interactive } = playGameLogged(players, game.seed, game.rounds || ROUNDS, game.teams, game.coalition);
        played++;
        for (const k of Object.keys(total)) total[k] += stats[k] || 0;
        for (const f of game.factions) {
            const pf = perFaction[f];
            pf.games++; pf.battles += stats.battles; pf.cards += stats.cardsPlayed; pf.events += stats.events;
            pf.upgradesUsed += stats.upgradesUsed; pf.strikes += stats.strikes; pf.questions += stats.questions;
        }
        if (!(st.over || GameOutcome.of(st).over)) throw new Error('партия не окончена: раунд ' + st.round + ' из ' + st.rounds);
        const outcome = GameOutcome.of(st);
        const end = 'партия окончена' + (game.teams ? ', ' + outcome.headline(seat => (st.players[seat] ? st.players[seat].name.split(' ')[0] : '—')).replace(/^Побеждает /, 'победила ')
            : st.winner !== null && st.winner !== undefined ? ', победил ' + (st.players[st.winner] ? st.players[st.winner].name : st.winner) : '')
            + (st.round > st.rounds ? ' после раунда ' + st.rounds : ' в раунде ' + st.round);
        console.log('  ' + C.grn + 'ok  ' + C.r + tag + C.dim + ' — ' + end + '; команд ' + stats.commands + ', боёв ' + stats.battles
            + ' (раундов боя ' + stats.combatRounds + ', карт ' + stats.cardsPlayed + '), ударов ' + stats.strikes + ', покупок ' + (stats.unitsBought + stats.structuresBought)
            + ', улучшений ' + (stats.combatUpgrades + stats.orderUpgrades) + '/' + stats.upgradesUsed + ', событий ' + stats.events + ', вопросов ' + stats.questions + C.r);
        if (VERBOSE) {
            console.log('       ' + C.dim + (interactive ? 'сборка карты вручную; ' : 'карта готовая; ') + JSON.stringify(stats) + C.r);
            for (const l of (st.log || []).filter(l => /выбывает|Игра закончена|собирает маркер цели|цели собраны/.test(l.text)).slice(-6)) console.log('       ' + C.dim + '  журнал: ' + l.text + C.r);
            if (LOG) for (const l of st.log || []) console.log('       ' + C.dim + '  | ' + (l.seat >= 0 ? l.seat + ': ' : '') + l.text + C.r);
            for (const k of Object.keys(refusals).sort((a, b) => refusals[b] - refusals[a])) console.log('       ' + C.dim + '  отказ ×' + refusals[k] + ' ' + k + C.r);
        }
    } catch (e) {
        failed.push({ tag, error: e && e.message, snapshot: e && e.snapshot });
        console.log('  ' + C.red + 'FAIL' + C.r + ' ' + tag + '\n       ' + C.red + (e && e.message) + C.r);
        if (e && e.snapshot !== undefined && e.snapshot !== null) console.log('       ' + C.dim + String(JSON.stringify(e.snapshot)).slice(0, 700) + C.r);
        if (VERBOSE && e && e.stack && !(e instanceof GameFailure)) console.log('       ' + C.dim + e.stack.split('\n').slice(1, 6).join('\n       ') + C.r);
        if (VERBOSE && e && e.log) for (const line of e.log) console.log('       ' + C.dim + '  | ' + line + C.r);
        if (LOG && e && e.state) {
            const dumpPath = '/tmp/fs-play-fail-' + (failed.length) + '.json';
            fs.writeFileSync(dumpPath, JSON.stringify(e.state, null, 1));
            console.log('       ' + C.dim + 'состояние сохранено: ' + dumpPath + C.r);
        }
    }
}

console.log('\n' + C.b + '  Фракции' + C.r);
for (const f of FACTIONS) {
    const pf = perFaction[f];
    if (!pf.games) continue;
    console.log('  ' + C.dim + f.padEnd(20) + C.r + ' партий ' + String(pf.games).padStart(2) + ', боёв ' + String(pf.battles).padStart(3)
        + ', карт боя ' + String(pf.cards).padStart(4) + ', событий ' + String(pf.events).padStart(3) + ', улучшений применено ' + String(pf.upgradesUsed).padStart(3)
        + ', ударов ' + String(pf.strikes).padStart(3) + ', вопросов ' + String(pf.questions).padStart(4));
}
if (VERBOSE) {
    console.log('\n' + C.b + '  Вопросы карт' + C.r + C.dim + ' (вид:операция — всего / принят первый ответ / принят запасной; частые отказы)' + C.r);
    for (const key of Object.keys(QUESTIONS).sort((a, b) => QUESTIONS[b].total - QUESTIONS[a].total)) {
        const r = QUESTIONS[key];
        const errs = Object.keys(r.errors).sort((a, b) => r.errors[b] - r.errors[a]).slice(0, 2).map(e => '«' + e + '»×' + r.errors[e]).join(', ');
        console.log('  ' + (r.fallback > r.first ? C.yel : C.dim) + key.padEnd(34) + C.r + String(r.total).padStart(5) + String(r.first).padStart(6) + String(r.fallback).padStart(6) + (errs ? '  ' + C.dim + errs + C.r : ''));
    }
}
const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log('\n  ' + C.dim + 'Всего: партий ' + played + ', команд ' + total.commands + ', боёв ' + total.battles + ', карт боя ' + total.cardsPlayed
    + ', ударов ' + total.strikes + ', покупок ' + (total.unitsBought + total.structuresBought) + ', событий ' + total.events + ', вопросов ' + total.questions
    + ', отказов правил ' + total.refusals + ', карт первым защитником ' + total.defenderFirst + '; ' + secs + ' с' + C.r);
if (failed.length) {
    console.log('\n' + C.red + C.b + '  Не прошло: ' + failed.length + ' из ' + (played + failed.length) + C.r);
    for (const f of failed) console.log('   — ' + f.tag + ': ' + f.error);
    console.log('');
    process.exit(1);
}
console.log('\n' + C.grn + C.b + '  Все партии сыграны: ' + played + '.' + C.r + '\n');
